"""
AgriVision field vegetation-cover estimator.

There is no trained weed-segmentation model in this repository. Colour indices such as
Excess Green (ExG = 2G - R - B) can separate green vegetation from soil, but they cannot
tell weeds apart from the crop. This service therefore reports what colour analysis can
actually support:

  * vegetation_cover_pct  - share of the image classified as green vegetation
  * bare_soil_pct         - remaining share
  * a 4x4 grid of per-cell vegetation cover, useful for spotting patchy areas

It does NOT identify weed species, estimate weed density, or prescribe herbicides.
Results are explicitly labelled as a heuristic estimate.
"""

import io
import json
import os

import numpy as np
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = 40_000_000

GENERAL_WEED_GUIDANCE = [
    'Keep the field weed-free during the critical period of crop-weed competition (roughly the first 15-45 days after sowing for most field crops).',
    'Use inter-row cultivation, hand weeding or mulching as the first line of control.',
    'Herbicide choice depends on the crop, the weed species and the crop stage. Confirm the weed species and get a crop-specific, CIBRC-registered recommendation from your local KVK or agriculture officer before spraying.',
]


class WeedDetectorService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.meta_path = os.path.join(base_dir, 'models', 'weed_model_meta.json')
        self.meta = {}
        if os.path.exists(self.meta_path):
            with open(self.meta_path, 'r') as f:
                self.meta = json.load(f)

    @property
    def is_ready(self) -> bool:
        return True

    def detect(self, image_bytes: bytes):
        try:
            image = ImageOps.exif_transpose(Image.open(io.BytesIO(image_bytes))).convert('RGB')
        except Exception as e:
            return {'status': 'UNSUPPORTED_INPUT', 'error': f'Could not read image: {e}'}

        w, h = image.size
        if w < 60 or h < 60:
            return {'status': 'UNSUPPORTED_INPUT', 'error': 'Image resolution too low (minimum 60x60 pixels).'}

        small = image.resize((512, 512))
        rgb = np.asarray(small, dtype=np.float32)
        hsv = np.asarray(small.convert('HSV'))
        if float(np.var(rgb)) < 28.0:
            return {'status': 'UNSUPPORTED_INPUT', 'error': 'Image is blank or has almost no contrast.'}

        r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
        hue, sat, val = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
        exg = 2.0 * g - r - b
        # Green vegetation: positive excess-green AND a green hue with some saturation.
        veg = (exg > 10.0) & (hue >= 35) & (hue <= 115) & (sat > 35) & (val > 30)
        cover = round(float(veg.mean() * 100.0), 1)

        grid = []
        cell = 128
        for gy in range(4):
            for gx in range(4):
                sub = veg[gy * cell:(gy + 1) * cell, gx * cell:(gx + 1) * cell]
                pct = round(float(sub.mean() * 100.0), 1)
                grid.append({
                    'cell': f'R{gy + 1}C{gx + 1}',
                    'vegetation_cover_pct': pct,
                    'box_2d': [int(gy * cell / 512 * 1000), int(gx * cell / 512 * 1000),
                               int((gy + 1) * cell / 512 * 1000), int((gx + 1) * cell / 512 * 1000)],
                })

        values = [c['vegetation_cover_pct'] for c in grid]
        uniformity = 'Patchy' if (max(values) - min(values)) > 40 else 'Even'

        return {
            'status': 'ANALYSIS_COMPLETE',
            'mode': 'HEURISTIC_ESTIMATE',
            'vegetation_cover_pct': cover,
            'bare_soil_pct': round(100.0 - cover, 1),
            'cover_uniformity': uniformity,
            'grid_cells': grid,
            'can_identify_weeds': False,
            'limitations': ('Colour-index estimate (ExG + HSV). It measures green cover only and cannot distinguish '
                            'weeds from the crop, identify weed species, or measure infestation.'),
            'general_guidance': GENERAL_WEED_GUIDANCE,
            'method': 'Excess Green (2G-R-B) + HSV threshold segmentation',
            'modelVersion': self.meta.get('version', '4.0.0-heuristic'),
        }


weed_detector_service = WeedDetectorService()
