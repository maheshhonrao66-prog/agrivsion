"""
Export the leaf-disease and insect-pest models to one ONNX file for torch-free serving.

The two models share one EfficientNet feature extractor (since v5 it is fine-tuned for both
tasks together by train_vision_finetune.py), so a single graph computes both from one forward pass:

    input  image             float32 [1, 3, 224, 224]  (ImageNet-normalised RGB)
    output disease_logits    float32 [1, 38]
    output pest_logits       float32 [1, 103]
    output features_unit     float32 [1, 1280]          (L2-normalised pooled features)

Pest out-of-distribution centroids are saved alongside as a .npy file.
onnxruntime needs ~50 MB instead of the ~230 MB that torch + torchvision take, which lets
the ML service fit a 512 MB free hosting plan.

Run after (re)training either model:
    python -m app.train.export_onnx
"""

import json
import os

import numpy as np
import torch
import torch.nn as nn
import torchvision.models as models

MODELS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'models')
ONNX_PATH = os.path.join(MODELS_DIR, 'vision_efficientnet_b0.onnx')
CENTROIDS_NPY = os.path.join(MODELS_DIR, 'pest_centroids.npy')


def load_json(name):
    with open(os.path.join(MODELS_DIR, name)) as f:
        return json.load(f)


class VisionGraph(nn.Module):
    def __init__(self, disease_model, pest_head):
        super().__init__()
        self.disease = disease_model
        self.pest_head = pest_head

    def forward(self, x):
        feats = self.disease.avgpool(self.disease.features(x)).flatten(1)
        disease_logits = self.disease.classifier(feats)
        pest_logits = self.pest_head(feats)
        unit = feats / feats.norm(dim=1, keepdim=True).clamp_min(1e-12)
        return disease_logits, pest_logits, unit


def build():
    dmeta = load_json('disease_model_meta.json')
    pmeta = load_json('pest_model_meta.json')

    # v5 models record their backbone; older ones are EfficientNet-B0.
    arch = dmeta.get('backbone_arch', 'efficientnet_b0')
    disease = getattr(models, arch)(weights=None)
    in_features = disease.classifier[1].in_features
    disease.classifier = nn.Sequential(nn.Dropout(p=0.25), nn.Linear(in_features, len(dmeta['class_order'])))
    disease.load_state_dict(torch.load(os.path.join(MODELS_DIR, 'disease_efficientnet_b0.pt'),
                                       map_location='cpu', weights_only=True))

    n = len(pmeta['class_order'])
    if pmeta.get('head_type') == 'mlp':
        head = nn.Sequential(nn.Dropout(0.3), nn.Linear(in_features, 768), nn.GELU(), nn.Dropout(0.3), nn.Linear(768, n))
    else:
        head = nn.Sequential(nn.Dropout(0.3), nn.Linear(in_features, n))
    head.load_state_dict(torch.load(os.path.join(MODELS_DIR, 'pest_head.pt'), map_location='cpu', weights_only=True))

    centroids = torch.load(os.path.join(MODELS_DIR, pmeta.get('centroids_file', 'pest_centroids.pt')),
                           map_location='cpu', weights_only=True)
    return VisionGraph(disease, head).eval(), centroids.numpy().astype(np.float32)


def main():
    graph, centroids = build()
    dummy = torch.randn(1, 3, 224, 224)
    torch.onnx.export(
        graph, (dummy,), ONNX_PATH,
        input_names=['image'], output_names=['disease_logits', 'pest_logits', 'features_unit'],
        opset_version=17, dynamo=False,
    )
    np.save(CENTROIDS_NPY, centroids)
    print(f'Wrote {ONNX_PATH} ({os.path.getsize(ONNX_PATH) / 2**20:.1f} MB) and {CENTROIDS_NPY}')


if __name__ == '__main__':
    main()
