"""
Train the AgriVision leaf-disease classifier.

Approach (CPU-friendly transfer learning):
  1. ImageNet-pretrained EfficientNet-B0 backbone (frozen) extracts 1280-d features.
  2. A linear classification head is trained on those features.
  3. A softmax temperature is fitted on a held-out calibration split.
  4. Accuracy / macro-F1 are measured on the dataset's official TEST split, which is
     never used for training or calibration.

Data: PlantVillage (38 classes, lab-photographed single leaves) in Parquet form, e.g.
  https://huggingface.co/datasets/BrandonFors/Plant-Diseases-PlantVillage-Dataset
Download the parquet shards into data/raw/plantvillage/ (train-*.parquet, test-*.parquet).

Usage (from ml-service/):
  pip install -r requirements-train.txt
  python -m app.train.train_disease_classifier --data ../data/raw/plantvillage

Outputs:
  app/models/disease_efficientnet_b0.pt   (full model state_dict: backbone + head)
  app/models/disease_model_meta.json      (class order, temperature, real test metrics)
"""

import argparse
import glob
import io
import json
import os
import time
from datetime import datetime, timezone

import numpy as np
import pyarrow.parquet as pq
import torch
import torch.nn as nn
import torchvision.models as models
from PIL import Image
from sklearn.metrics import accuracy_score, f1_score
from torchvision import transforms

from app.services.disease_classes import DISEASE_CLASSES, normalize_plantvillage_label

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, 'models')

TRANSFORM = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


def load_split(paths, label_names, per_class_cap, seed):
    """Returns (list of image bytes, np.array of class indices)."""
    rng = np.random.default_rng(seed)
    images, labels = [], []
    for path in paths:
        table = pq.read_table(path)
        img_col = table.column('image').to_pylist()
        lab_col = table.column('label').to_pylist()
        for img, lab in zip(img_col, lab_col):
            raw = label_names[lab] if isinstance(lab, int) else lab
            cls = normalize_plantvillage_label(raw)
            if cls is None:
                continue
            images.append(img['bytes'] if isinstance(img, dict) else img)
            labels.append(DISEASE_CLASSES.index(cls))
    labels = np.array(labels)
    if per_class_cap:
        keep = []
        for c in range(len(DISEASE_CLASSES)):
            idx = np.where(labels == c)[0]
            rng.shuffle(idx)
            keep.extend(idx[:per_class_cap].tolist())
        keep = sorted(keep)
        images = [images[i] for i in keep]
        labels = labels[keep]
    return images, labels


def label_names_from_schema(path):
    meta = pq.read_schema(path).metadata or {}
    hf = meta.get(b'huggingface')
    if hf:
        info = json.loads(hf)
        names = info.get('info', {}).get('features', {}).get('label', {}).get('names')
        if names:
            return names
    raise RuntimeError(f'Could not read class names from parquet metadata of {path}')


@torch.no_grad()
def extract_features(backbone, images, batch_size=64):
    feats = []
    t0 = time.time()
    for start in range(0, len(images), batch_size):
        batch = [TRANSFORM(Image.open(io.BytesIO(b)).convert('RGB')) for b in images[start:start + batch_size]]
        x = torch.stack(batch)
        f = backbone.avgpool(backbone.features(x)).flatten(1)
        feats.append(f)
        done = start + len(batch)
        if (start // batch_size) % 20 == 0:
            rate = done / max(1e-6, time.time() - t0)
            print(f'  features {done}/{len(images)}  ({rate:.0f} img/s)', flush=True)
    return torch.cat(feats)


def train_head(x_train, y_train, num_classes, epochs=60, lr=3e-3, weight_decay=1e-3, seed=0):
    torch.manual_seed(seed)
    head = nn.Linear(x_train.shape[1], num_classes)
    opt = torch.optim.AdamW(head.parameters(), lr=lr, weight_decay=weight_decay)
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.05)
    y = torch.as_tensor(y_train)
    n = len(y)
    for epoch in range(epochs):
        perm = torch.randperm(n)
        for start in range(0, n, 256):
            idx = perm[start:start + 256]
            opt.zero_grad()
            loss = loss_fn(head(nn.functional.dropout(x_train[idx], p=0.25)), y[idx])
            loss.backward()
            opt.step()
        if epoch % 10 == 0 or epoch == epochs - 1:
            print(f'  epoch {epoch:3d}  loss {loss.item():.4f}', flush=True)
    return head


def fit_temperature(logits, labels):
    """Fits a single softmax temperature by minimising NLL on held-out data."""
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.1, max_iter=100)
    y = torch.as_tensor(labels)

    def closure():
        opt.zero_grad()
        loss = nn.functional.cross_entropy(logits / log_t.exp(), y)
        loss.backward()
        return loss

    opt.step(closure)
    return float(log_t.exp().item())


def expected_calibration_error(probs, labels, bins=15):
    conf = probs.max(1)
    pred = probs.argmax(1)
    correct = (pred == labels).astype(float)
    ece = 0.0
    edges = np.linspace(0, 1, bins + 1)
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (conf > lo) & (conf <= hi)
        if m.any():
            ece += m.mean() * abs(correct[m].mean() - conf[m].mean())
    return float(ece)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--data', default=os.path.join(BASE_DIR, '..', '..', 'data', 'raw', 'plantvillage'))
    parser.add_argument('--train-per-class', type=int, default=300)
    parser.add_argument('--test-per-class', type=int, default=0, help='0 = use the full test split')
    parser.add_argument('--seed', type=int, default=42)
    args = parser.parse_args()

    train_paths = sorted(glob.glob(os.path.join(args.data, 'train-*.parquet')))
    test_paths = sorted(glob.glob(os.path.join(args.data, 'test-*.parquet')))
    if not train_paths or not test_paths:
        raise SystemExit(f'Expected train-*.parquet and test-*.parquet in {args.data}')

    torch.set_num_threads(max(1, os.cpu_count() or 1))
    label_names = label_names_from_schema(train_paths[0])

    print('Loading data...')
    train_imgs, train_y = load_split(train_paths, label_names, args.train_per_class, args.seed)
    test_imgs, test_y = load_split(test_paths, label_names, args.test_per_class, args.seed)
    missing = [DISEASE_CLASSES[c] for c in range(len(DISEASE_CLASSES)) if c not in set(train_y.tolist())]
    if missing:
        raise SystemExit(f'Training data is missing classes: {missing}')
    print(f'  train images: {len(train_imgs)}   test images: {len(test_imgs)}')

    print('Loading ImageNet-pretrained EfficientNet-B0 backbone...')
    model = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.IMAGENET1K_V1)
    model.eval()

    print('Extracting training features...')
    x_all = extract_features(model, train_imgs)
    print('Extracting test features...')
    x_test = extract_features(model, test_imgs)

    # Hold out 15% of the training subset for temperature calibration.
    rng = np.random.default_rng(args.seed)
    perm = rng.permutation(len(train_y))
    n_cal = int(0.15 * len(perm))
    cal_idx, fit_idx = perm[:n_cal], perm[n_cal:]

    print('Training classification head...')
    head = train_head(x_all[fit_idx], train_y[fit_idx], len(DISEASE_CLASSES), seed=args.seed)
    head.eval()
    with torch.no_grad():
        temperature = fit_temperature(head(x_all[cal_idx]), train_y[cal_idx])
        test_logits = head(x_test)
    test_probs = torch.softmax(test_logits / temperature, dim=1).numpy()
    test_pred = test_probs.argmax(1)

    acc = accuracy_score(test_y, test_pred)
    macro_f1 = f1_score(test_y, test_pred, average='macro')
    ece = expected_calibration_error(test_probs, test_y)
    per_class = {
        DISEASE_CLASSES[c]: round(float((test_pred[test_y == c] == c).mean()), 4)
        for c in range(len(DISEASE_CLASSES)) if (test_y == c).any()
    }
    print(f'TEST accuracy={acc:.4f}  macro_f1={macro_f1:.4f}  ECE={ece:.4f}  T={temperature:.3f}')

    # Assemble the deployable model: backbone + (Dropout, Linear) classifier.
    in_features = model.classifier[1].in_features
    model.classifier = nn.Sequential(nn.Dropout(p=0.25, inplace=True), nn.Linear(in_features, len(DISEASE_CLASSES)))
    model.classifier[1].load_state_dict(head.state_dict())
    os.makedirs(MODELS_DIR, exist_ok=True)
    torch.save(model.state_dict(), os.path.join(MODELS_DIR, 'disease_efficientnet_b0.pt'))

    meta = {
        'model_name': 'AgriVision Leaf Disease Classifier',
        'version': '4.0.0',
        'trained': True,
        'architecture': 'EfficientNet-B0 (ImageNet-pretrained, frozen) + linear head, temperature-scaled softmax',
        'classes_count': len(DISEASE_CLASSES),
        'class_order': DISEASE_CLASSES,
        'input_size': [224, 224],
        'normalization': {'mean': [0.485, 0.456, 0.406], 'std': [0.229, 0.224, 0.225]},
        'softmax_temperature': round(temperature, 4),
        'weights_file': 'disease_efficientnet_b0.pt',
        'dataset': {
            'name': 'PlantVillage (38 classes, color)',
            'source': 'huggingface.co/datasets/BrandonFors/Plant-Diseases-PlantVillage-Dataset',
            'license': 'CC BY-SA 4.0 (PlantVillage)',
            'train_images_used': int(len(fit_idx)),
            'calibration_images': int(n_cal),
            'test_images': int(len(test_y)),
        },
        'evaluation_metrics': {
            'split': 'official dataset test split (not used for training or calibration)',
            'test_accuracy': round(float(acc), 4),
            'macro_f1': round(float(macro_f1), 4),
            'expected_calibration_error': round(ece, 4),
            'per_class_accuracy': per_class,
        },
        'limitations': (
            'Trained on lab photographs of single detached leaves on plain backgrounds. Accuracy on '
            'field photos (complex backgrounds, multiple leaves, other crops or diseases) will be lower. '
            'Only the 38 listed crop/disease classes can be recognised.'
        ),
        'training_date': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    }
    with open(os.path.join(MODELS_DIR, 'disease_model_meta.json'), 'w') as f:
        json.dump(meta, f, indent=2)
    print('Saved model and metadata to', MODELS_DIR)


if __name__ == '__main__':
    main()
