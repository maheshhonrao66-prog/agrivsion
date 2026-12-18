"""
Train the AgriVision insect-pest classifier.

Approach (CPU-friendly transfer learning, sharing the disease model's backbone):
  1. The ImageNet-pretrained EfficientNet-B0 backbone (frozen; identical to the backbone
     inside app/models/disease_efficientnet_b0.pt) extracts 1280-d features.
  2. A classification head is trained on IP102 (102 crop-pest species) plus one
     "no insect visible" class built from PlantVillage leaf photos.
  3. Head type (linear / MLP) and epoch count are chosen on the official IP102
     validation split; a softmax temperature and an answer threshold are fitted there too.
  4. Everything is reported on the official IP102 TEST split, never used for fitting.

Data:
  IP102 parquet shards (train/validation/test-*.parquet) from
    https://huggingface.co/datasets/EnmmmmOvO/insect-pest-dataset   -> data/raw/ip102/
  PlantVillage parquet shards (already used for the disease model)  -> data/raw/plantvillage/

Usage (from ml-service/):
  python -m app.train.train_pest_classifier

Outputs:
  app/models/pest_head.pt            (classification head state_dict)
  app/models/pest_model_meta.json    (classes, groups, temperature, threshold, test metrics)
"""

import argparse
import glob
import io
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import numpy as np
import pyarrow.parquet as pq
import torch
import torch.nn as nn
import torchvision.models as models
from PIL import Image
from sklearn.metrics import accuracy_score, f1_score
from torchvision import transforms

from app.services.pest_classes import (IP102_CLASSES, NO_PEST_CLASS, PEST_GROUPS,
                                       PEST_MODEL_CLASSES, SPECIES_GROUP)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, 'models')
DATA_ROOT = os.path.abspath(os.path.join(BASE_DIR, '..', '..', 'data', 'raw'))
NUM_SPECIES = len(IP102_CLASSES)
NO_PEST_IDX = PEST_MODEL_CLASSES.index(NO_PEST_CLASS)

TRANSFORM = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])

GROUP_INDEX = {g: i for i, g in enumerate(PEST_GROUPS)}
# group id for every model class; the no-insect class gets its own id after the groups
CLASS_TO_GROUP = np.array([GROUP_INDEX[SPECIES_GROUP[c[0]]] for c in IP102_CLASSES] + [len(PEST_GROUPS)])


def decode(b):
    try:
        return TRANSFORM(Image.open(io.BytesIO(b)).convert('RGB'))
    except Exception:
        return None


@torch.no_grad()
def features_for(backbone, images, pool, batch_size=64, tag=''):
    feats, ok = [], []
    t0 = time.time()
    for start in range(0, len(images), batch_size):
        tensors = list(pool.map(decode, images[start:start + batch_size]))
        keep = [i for i, t in enumerate(tensors) if t is not None]
        ok.extend(start + i for i in keep)
        if keep:
            x = torch.stack([tensors[i] for i in keep])
            feats.append(backbone.avgpool(backbone.features(x)).flatten(1))
        if (start // batch_size) % 25 == 0:
            done = start + len(tensors)
            print(f'  {tag} {done}/{len(images)}  ({done / max(1e-6, time.time() - t0):.0f} img/s)', flush=True)
    return torch.cat(feats), ok


def image_bytes(cell):
    return cell['bytes'] if isinstance(cell, dict) else cell


def extract_parquet(backbone, paths, pool, tag, cap_rows=None, seed=0):
    """Features + labels for parquet shards, one shard at a time (bounded memory)."""
    xs, ys = [], []
    rng = np.random.default_rng(seed)
    for path in paths:
        table = pq.read_table(path, columns=['image', 'label'])
        labels = np.array(table.column('label').to_pylist())
        idx = np.arange(len(labels))
        if cap_rows is not None:
            rng.shuffle(idx)
            idx = np.sort(idx[:cap_rows])
        imgs = table.column('image')
        images = [image_bytes(imgs[int(i)].as_py()) for i in idx]
        del table, imgs
        x, ok = features_for(backbone, images, pool, tag=f'{tag} {os.path.basename(path)}')
        xs.append(x)
        ys.append(labels[idx][ok])
    return torch.cat(xs), np.concatenate(ys)


def cached(cache_dir, name, fn):
    path = os.path.join(cache_dir, f'{name}.pt')
    if os.path.exists(path):
        d = torch.load(path, weights_only=False)
        print(f'Loaded cached features {name}: {tuple(d["x"].shape)}')
        return d['x'], d['y']
    x, y = fn()
    torch.save({'x': x, 'y': y}, path)
    return x, y


def make_head(kind, in_dim, n_out):
    if kind == 'linear':
        return nn.Sequential(nn.Dropout(0.3), nn.Linear(in_dim, n_out))
    return nn.Sequential(nn.Dropout(0.3), nn.Linear(in_dim, 768), nn.GELU(), nn.Dropout(0.3), nn.Linear(768, n_out))


def train_head(kind, x, y, x_val, y_val, epochs, lr, seed):
    torch.manual_seed(seed)
    head = make_head(kind, x.shape[1], len(PEST_MODEL_CLASSES))
    opt = torch.optim.AdamW(head.parameters(), lr=lr, weight_decay=0.05)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
    # Square-root inverse-frequency class weights: IP102 is very imbalanced.
    counts = np.bincount(y, minlength=len(PEST_MODEL_CLASSES)).astype(float)
    w = torch.tensor(1.0 / np.sqrt(np.maximum(counts, 1.0)), dtype=torch.float32)
    loss_fn = nn.CrossEntropyLoss(weight=w / w.mean(), label_smoothing=0.1)
    yt = torch.as_tensor(y)
    best = (-1.0, None, -1)
    for epoch in range(epochs):
        head.train()
        perm = torch.randperm(len(yt))
        for s in range(0, len(yt), 256):
            i = perm[s:s + 256]
            opt.zero_grad()
            loss_fn(head(x[i]), yt[i]).backward()
            opt.step()
        sched.step()
        head.eval()
        with torch.no_grad():
            val_acc = float((head(x_val).argmax(1).numpy() == y_val).mean())
        if val_acc > best[0]:
            best = (val_acc, {k: v.clone() for k, v in head.state_dict().items()}, epoch)
        if epoch % 5 == 0 or epoch == epochs - 1:
            print(f'  [{kind}] epoch {epoch:3d}  val_acc {val_acc:.4f}', flush=True)
    head.load_state_dict(best[1])
    head.eval()
    print(f'  [{kind}] best val_acc {best[0]:.4f} at epoch {best[2]}')
    return head, best[0], best[2]


def fit_temperature(logits, labels):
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


def group_probs(probs):
    """Sums species probabilities into management groups (+ the no-insect class last)."""
    g = np.zeros((probs.shape[0], len(PEST_GROUPS) + 1))
    for c, gi in enumerate(CLASS_TO_GROUP):
        g[:, gi] += probs[:, c]
    return g


def choose_threshold(gprobs, gtrue, target):
    """Smallest group-confidence threshold whose answered predictions reach `target` accuracy."""
    conf = gprobs.max(1)
    correct = gprobs.argmax(1) == gtrue
    for t in np.arange(0.20, 0.96, 0.01):
        m = conf >= t
        if m.sum() >= 50 and correct[m].mean() >= target:
            return float(round(t, 2))
    return 0.95


def evaluate(probs, y, threshold):
    pred = probs.argmax(1)
    top3 = np.argsort(-probs, axis=1)[:, :3]
    gp = group_probs(probs)
    gtrue, gpred, gconf = CLASS_TO_GROUP[y], gp.argmax(1), gp.max(1)
    answered = gconf >= threshold
    insect = y != NO_PEST_IDX
    return {
        'species_top1_accuracy': round(float(accuracy_score(y[insect], pred[insect])), 4),
        'species_top3_accuracy': round(float((top3[insect] == y[insect, None]).any(1).mean()), 4),
        'species_macro_f1': round(float(f1_score(y[insect], pred[insect], average='macro')), 4),
        'group_top1_accuracy': round(float((gpred[insect] == gtrue[insect]).mean()), 4),
        'answer_threshold': threshold,
        'coverage_at_threshold': round(float(answered[insect].mean()), 4),
        'group_accuracy_when_answered': round(float((gpred[insect & answered] == gtrue[insect & answered]).mean()), 4),
        'insect_photos_wrongly_called_no_insect': round(float((pred[insect] == NO_PEST_IDX).mean()), 4),
        'leaf_photos_correctly_called_no_insect': (
            round(float((pred[~insect] == NO_PEST_IDX).mean()), 4) if (~insect).any() else None),
        'insect_test_images': int(insect.sum()),
        'leaf_test_images': int((~insect).sum()),
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--ip102', default=os.path.join(DATA_ROOT, 'ip102'))
    p.add_argument('--plantvillage', default=os.path.join(DATA_ROOT, 'plantvillage'))
    p.add_argument('--neg-train', type=int, default=2500, help='leaf photos per PlantVillage train shard pool')
    p.add_argument('--neg-test', type=int, default=1000)
    p.add_argument('--target-accuracy', type=float, default=0.85,
                   help='group accuracy the answer threshold must reach on validation')
    p.add_argument('--epochs', type=int, default=40)
    p.add_argument('--seed', type=int, default=42)
    args = p.parse_args()

    torch.set_num_threads(max(1, os.cpu_count() or 1))
    cache_dir = os.path.join(args.ip102, '_features')
    os.makedirs(cache_dir, exist_ok=True)
    def shard_list(root, split):
        files = sorted(glob.glob(os.path.join(root, f'{split}-*.parquet')))
        if not files:
            raise SystemExit(f'No {split}-*.parquet shards found in {root}')
        return files

    shards = {s: (lambda s=s: shard_list(args.ip102, s)) for s in ('train', 'validation', 'test')}
    pv = {s: shard_list(args.plantvillage, s) for s in ('train', 'test')}

    print('Loading ImageNet-pretrained EfficientNet-B0 backbone...')
    backbone = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.IMAGENET1K_V1).eval()

    # The service reuses the disease model's backbone at inference time, so it must be identical.
    disease_weights = os.path.join(MODELS_DIR, 'disease_efficientnet_b0.pt')
    if os.path.exists(disease_weights):
        dstate = torch.load(disease_weights, map_location='cpu', weights_only=True)
        diff = max((dstate[k] - v).abs().max().item()
                   for k, v in backbone.state_dict().items() if k.startswith('features.'))
        print(f'Backbone max |difference| vs disease model: {diff:.2e}')
        if diff > 1e-6:
            raise SystemExit('Disease model backbone differs from ImageNet EfficientNet-B0; cannot share it.')

    pool = ThreadPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) - 2))
    x_tr, y_tr = cached(cache_dir, 'train', lambda: extract_parquet(backbone, shards['train'](), pool, 'train'))
    x_va, y_va = cached(cache_dir, 'validation', lambda: extract_parquet(backbone, shards['validation'](), pool, 'val'))
    x_te, y_te = cached(cache_dir, 'test', lambda: extract_parquet(backbone, shards['test'](), pool, 'test'))

    # "No insect visible" examples: PlantVillage leaf photos. Train-side images are split
    # between head training and validation; test-side images only from PlantVillage's test split.
    per_tr = max(1, args.neg_train // len(pv['train']))
    per_te = max(1, args.neg_test // len(pv['test']))
    xn_tr, _ = cached(cache_dir, f'neg_train_{args.neg_train}',
                      lambda: extract_parquet(backbone, pv['train'], pool, 'leaf-train', cap_rows=per_tr, seed=args.seed))
    xn_te, _ = cached(cache_dir, f'neg_test_{args.neg_test}',
                      lambda: extract_parquet(backbone, pv['test'], pool, 'leaf-test', cap_rows=per_te, seed=args.seed + 1))
    rng = np.random.default_rng(args.seed)
    perm = rng.permutation(len(xn_tr))
    n_val_neg = len(perm) // 5
    xn_va, xn_fit = xn_tr[perm[:n_val_neg]], xn_tr[perm[n_val_neg:]]

    def join(x, y, xn):
        return torch.cat([x, xn]), np.concatenate([y, np.full(len(xn), NO_PEST_IDX)])

    X_tr, Y_tr = join(x_tr, y_tr, xn_fit)
    X_va, Y_va = join(x_va, y_va, xn_va)
    X_te, Y_te = join(x_te, y_te, xn_te)
    print(f'Train {len(Y_tr)}  Val {len(Y_va)}  Test {len(Y_te)} (incl. leaf photos)')

    results = {}
    for kind, lr in (('linear', 2e-3), ('mlp', 1e-3)):
        results[kind] = train_head(kind, X_tr, Y_tr, X_va, Y_va, args.epochs, lr, args.seed)
    kind = max(results, key=lambda k: results[k][1])
    head, val_acc, best_epoch = results[kind]
    print(f'Selected head: {kind} (val acc {val_acc:.4f})')

    with torch.no_grad():
        T = fit_temperature(head(X_va), Y_va)
        val_probs = torch.softmax(head(X_va) / T, 1).numpy()
        test_probs = torch.softmax(head(X_te) / T, 1).numpy()
    insect_va = Y_va != NO_PEST_IDX
    threshold = choose_threshold(group_probs(val_probs)[insect_va], CLASS_TO_GROUP[Y_va[insect_va]], args.target_accuracy)
    metrics = evaluate(test_probs, Y_te, threshold)
    val_metrics = evaluate(val_probs, Y_va, threshold)

    # Out-of-domain gate: cosine similarity of an image's features to the nearest class centroid.
    # Photos unlike any training class (landscapes, documents, objects) are declined instead of
    # being forced into an insect class. Threshold = 2nd percentile of validation insect photos.
    norm = lambda x: nn.functional.normalize(x, dim=1)
    Xn = norm(X_tr)
    centroids = norm(torch.stack([Xn[torch.as_tensor(Y_tr == c)].mean(0) for c in range(len(PEST_MODEL_CLASSES))]))
    max_sim = lambda x: (norm(x) @ centroids.T).max(1).values.numpy()
    ood_threshold = round(float(np.percentile(max_sim(X_va[torch.as_tensor(insect_va)]), 2)), 3)
    te_sim = max_sim(X_te)
    te_insect = Y_te != NO_PEST_IDX
    metrics['ood_similarity_threshold'] = ood_threshold
    metrics['insect_photos_declined_as_unfamiliar'] = round(float((te_sim[te_insect] < ood_threshold).mean()), 4)
    metrics['leaf_photos_declined_as_unfamiliar'] = round(float((te_sim[~te_insect] < ood_threshold).mean()), 4)
    torch.save(centroids, os.path.join(MODELS_DIR, 'pest_centroids.pt'))
    print('VALIDATION', json.dumps(val_metrics))
    print('TEST', json.dumps(metrics, indent=2))

    # per-group test accuracy (insect photos only)
    gp = group_probs(test_probs)
    insect = Y_te != NO_PEST_IDX
    per_group = {}
    for g, gi in GROUP_INDEX.items():
        m = insect & (CLASS_TO_GROUP[Y_te] == gi)
        if m.any():
            per_group[g] = {'test_images': int(m.sum()), 'accuracy': round(float((gp[m].argmax(1) == gi).mean()), 4)}

    os.makedirs(MODELS_DIR, exist_ok=True)
    torch.save(head.state_dict(), os.path.join(MODELS_DIR, 'pest_head.pt'))
    meta = {
        'model_name': 'AgriVision Insect Pest Classifier',
        'version': '1.0.0',
        'trained': True,
        'status': 'available',
        'architecture': f'EfficientNet-B0 (ImageNet-pretrained, frozen, shared with the disease model) + {kind} head, temperature-scaled softmax',
        'head_type': kind,
        'weights_file': 'pest_head.pt',
        'backbone': 'shared:disease_efficientnet_b0',
        'class_order': PEST_MODEL_CLASSES,
        'no_pest_class': NO_PEST_CLASS,
        'input_size': [224, 224],
        'softmax_temperature': round(T, 4),
        'answer_threshold': threshold,
        'ood_similarity_threshold': ood_threshold,
        'centroids_file': 'pest_centroids.pt',
        'answer_threshold_note': (f'Group confidence needed to give an identification; chosen on the IP102 validation '
                                  f'split so that answered predictions reach {args.target_accuracy:.0%} group accuracy.'),
        'dataset': {
            'name': 'IP102 (102 crop insect-pest classes) + PlantVillage leaf photos as a no-insect class',
            'source': 'huggingface.co/datasets/EnmmmmOvO/insect-pest-dataset (IP102, Wu et al. CVPR 2019); PlantVillage',
            'license': 'IP102: academic research use; PlantVillage: CC BY-SA 4.0',
            'train_images': int(len(Y_tr)),
            'validation_images': int(len(Y_va)),
            'test_images': int(len(Y_te)),
            'best_epoch': int(best_epoch),
        },
        'evaluation_metrics': {
            'split': 'official IP102 test split + PlantVillage test leaves (not used for training, calibration or threshold)',
            **metrics,
            'per_group_accuracy': per_group,
            'validation': val_metrics,
        },
        'limitations': (
            'Identifies 102 insect species photographed mostly in East Asian crops (rice, maize, wheat, beet, alfalfa, '
            'grape, citrus, mango); Indian pests outside these classes (e.g. pink bollworm, fall armyworm, whitefly on '
            'cotton) may be mis-grouped. Works best on a clear close-up of one insect. Species-level names are less '
            'reliable than the management group. It cannot count insects or measure infestation level.'
        ),
        'training_date': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    }
    with open(os.path.join(MODELS_DIR, 'pest_model_meta.json'), 'w') as f:
        json.dump(meta, f, indent=2)
    print('Saved pest_head.pt and pest_model_meta.json to', MODELS_DIR)


if __name__ == '__main__':
    main()
