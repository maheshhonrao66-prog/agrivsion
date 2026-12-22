"""
Torch-free runtime for the shared EfficientNet-B0 vision graph (disease + pest).

The graph is exported by app/train/export_onnx.py. The preprocessing below reproduces
torchvision's Resize(256) -> CenterCrop(224) -> ToTensor -> Normalize exactly, so the
ONNX outputs match the PyTorch models.
"""

import os

import numpy as np
from PIL import Image

MODELS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'models')
ONNX_PATH = os.path.join(MODELS_DIR, 'vision_efficientnet_b0.onnx')
CENTROIDS_NPY = os.path.join(MODELS_DIR, 'pest_centroids.npy')

_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(3, 1, 1)
_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(3, 1, 1)


def preprocess(image: Image.Image, resize: int = 256, crop: int = 224) -> np.ndarray:
    """PIL RGB image -> float32 [1, 3, crop, crop], identical to the torchvision pipeline."""
    w, h = image.size
    if w <= h:
        new_w, new_h = resize, int(resize * h / w)
    else:
        new_w, new_h = int(resize * w / h), resize
    image = image.resize((new_w, new_h), Image.BILINEAR)
    top = int(round((new_h - crop) / 2.0))
    left = int(round((new_w - crop) / 2.0))
    image = image.crop((left, top, left + crop, top + crop))
    arr = np.asarray(image, dtype=np.float32).transpose(2, 0, 1) / 255.0
    return ((arr - _MEAN) / _STD)[None].astype(np.float32)


def softmax(logits: np.ndarray, temperature: float = 1.0) -> np.ndarray:
    z = logits.astype(np.float64) / temperature
    z -= z.max()
    e = np.exp(z)
    return (e / e.sum()).astype(np.float32)


class VisionRuntime:
    def __init__(self):
        self.session = None
        self.centroids = None
        self.load_error = None
        self._load()

    def _load(self):
        if not os.path.exists(ONNX_PATH):
            self.load_error = f'ONNX vision model missing: {ONNX_PATH}'
            return
        try:
            import onnxruntime as ort
            opts = ort.SessionOptions()
            # Keep memory low on small hosting plans: no growing arena, few threads.
            opts.enable_cpu_mem_arena = False
            opts.intra_op_num_threads = int(os.environ.get('ML_THREADS', '2'))
            opts.inter_op_num_threads = 1
            self.session = ort.InferenceSession(ONNX_PATH, sess_options=opts, providers=['CPUExecutionProvider'])
            if os.path.exists(CENTROIDS_NPY):
                self.centroids = np.load(CENTROIDS_NPY).astype(np.float32)
        except Exception as e:  # report per request instead of crashing the service
            self.session = None
            self.load_error = f'Failed to load ONNX vision model: {e}'

    @property
    def is_ready(self) -> bool:
        return self.session is not None

    def run(self, image: Image.Image) -> dict:
        disease_logits, pest_logits, unit = self.session.run(None, {'image': preprocess(image)})
        return {'disease_logits': disease_logits[0], 'pest_logits': pest_logits[0], 'features_unit': unit[0]}


_runtime = None


def get_runtime():
    """The shared runtime, or None if the ONNX model or onnxruntime is unavailable."""
    global _runtime
    if _runtime is None:
        _runtime = VisionRuntime()
        if _runtime.load_error:
            print(f'[VisionRuntime] {_runtime.load_error}')
    return _runtime if _runtime.is_ready else None
