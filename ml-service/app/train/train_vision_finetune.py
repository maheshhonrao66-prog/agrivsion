"""
Fine-tune the shared vision backbone for leaf disease AND insect pests together (GPU).

Why: the v4 disease model and the v1 pest model kept the ImageNet backbone frozen and only
trained small heads (9.5k PlantVillage images for disease). That is fast on a CPU but leaves
accuracy on the table, and the model had never seen a field photograph.

What this does:
  * Fine-tunes the WHOLE EfficientNet backbone with two heads in one network (multi-task),
    so the deployed service still runs one forward pass for both answers (same RAM).
  * Disease data: all of PlantVillage train (43k lab photos) + PlantDoc field photos
    (leaf boxes cropped from real-field pictures, mapped onto the same 38 classes).
  * Pest data: IP102 train (45k) + leaf photos as the "no insect visible" class.
  * Strong augmentation (random crops, flips, colour/blur/erasing) for phone photos.
  * Model selection on validation splits only; temperature, pest answer threshold and
    out-of-domain centroids are re-fitted on validation for the new backbone.
  * Reports on untouched TEST splits: PlantVillage test, PlantDoc test (field photos),
    IP102 test. The currently deployed ONNX model is scored on the same images.

Steps (from ml-service/, with a CUDA PyTorch environment):
  python -m app.train.train_vision_finetune cache      # decode + resize once into a memmap
  python -m app.train.train_vision_finetune train --arch efficientnet_b0 --epochs 12
  python -m app.train.train_vision_finetune install --run <run dir>   # copy into app/models
  python -m app.train.export_onnx
"""

import argparse
import glob
import io
import json
import math
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import numpy as np
import pyarrow.parquet as pq
from PIL import Image

from app.services.disease_classes import DISEASE_CLASSES, crop_of, normalize_plantvillage_label
from app.services.pest_classes import IP102_CLASSES, NO_PEST_CLASS, PEST_MODEL_CLASSES

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, 'models')
DATA_ROOT = os.path.abspath(os.path.join(BASE_DIR, '..', '..', 'data', 'raw'))
CACHE_DIR = os.path.join(DATA_ROOT, '_vision_cache')
RUNS_DIR = os.path.join(DATA_ROOT, '_vision_runs')

# Sources in the cache (7/8: Indian-crop datasets added in v6, split here because they ship without one)
PV_TRAIN, PV_TEST, PD_TRAIN, PD_TEST, IP_TRAIN, IP_VAL, IP_TEST, IN_TRAIN, IN_TEST, FX_TRAIN = range(10)
SOURCE_NAMES = ['pv_train', 'pv_test', 'pd_train', 'pd_test', 'ip_train', 'ip_val', 'ip_test', 'in_train', 'in_test',
                'fx_train']

# v7: extra in-field photos (all CC BY 4.0) for the classes PlantDoc field photos confused most.
# Training only: the field score stays the untouched PlantDoc test split. Keys: (label name, extra column).
FIELD_SOURCES = {
    # Tanzania potato fields (Laizer et al.); integer labels, names verified on contact sheets (see FIELD_INT_NAMES).
    'field_potato_tz': {'files': 'data/*.parquet', 'map': {'earlyblt': 'Potato___Early_blight', 'healthy': 'Potato___healthy',
                                                           'lateblt': 'Potato___Late_blight'}},
    # Indonesia, uncontrolled environment (Shabrina et al. 2024)
    'field_potato_id': {'files': 'data/*.parquet', 'map': {'Phytopthora': 'Potato___Late_blight', 'Healthy': 'Potato___healthy'}},
    # Handheld-camera maize leaves
    'field_maize_inria': {'files': 'data/*.parquet', 'map': {
        'Common Rust': 'Corn___Common_rust', 'Corn Leaf Blight': 'Corn___Northern_Leaf_Blight',
        'Gray Leaf Spot': 'Corn___Cercospora_leaf_spot', 'Healthy': 'Corn___healthy'}},
    # TOM2024 (Cameroon) raw crops; tomato blight/alternaria left out: mostly fruit photos.
    'field_tom2024': {'files': 'raw/*.parquet', 'extra': 'crop_type', 'map': {
        ('healthy-leaf', 'Tomato'): 'Tomato___healthy', ('healthy-leaf', 'Maize'): 'Corn___healthy',
        ('helminthosporiosis-d', 'Maize'): 'Corn___Northern_Leaf_Blight', ('rust-d', 'Maize'): 'Corn___Common_rust'}},
    # Bangladesh vegetable leaves (Hasan et al. 2024), tomato part
    'field_bd_leaf': {'files': 'data/*.parquet', 'map': {
        'Tomato Bacterial spot': 'Tomato___Bacterial_spot', 'Tomato Fresh leaf': 'Tomato___healthy',
        'Tomato leaf curl virus': 'Tomato___Tomato_Yellow_Leaf_Curl_Virus'}},
}
FIELD_INT_NAMES = {'field_potato_tz': ['earlyblt', 'healthy', 'lateblt']}
FIELD_CAP_PER_CLASS = 2500  # per dataset and class, so one big set cannot drown the others

# v6 Indian field-crop datasets -> app classes
LEAFSCAN_DIRS = {  # huggingface.co/datasets/ipartzix/LeafScanAI (CC BY 4.0); rice + wheat folders only
    'Rice___Brown_Spot': 'Rice___Brown_spot', 'Rice___Healthy': 'Rice___healthy', 'Rice___Leaf_Blast': 'Rice___Blast',
    'Wheat___Brown_Rust': 'Wheat___Brown_rust', 'Wheat___Healthy': 'Wheat___healthy', 'Wheat___Yellow_Rust': 'Wheat___Yellow_rust',
}
AGML_LABELS = {  # Project-AgML cotton (CC BY-NC 4.0) and COLD chili (CC BY 4.0), raw images only
    'Alternaria_Leaf': 'Cotton___Alternaria_leaf_spot', 'Bacterial_Blight': 'Cotton___Bacterial_blight',
    'Fusarium_Wilt': 'Cotton___Fusarium_wilt', 'Healthy_Leaf': 'Cotton___healthy',
    'Verticillium_Wilt': 'Cotton___Verticillium_wilt',
    'cercospora': 'Chilli___Cercospora_leaf_spot', 'healthy': 'Chilli___healthy',
    'mites_and_trips': 'Chilli___Mites_and_thrips_damage', 'nutritional': 'Chilli___Nutrient_deficiency',
    'powdery mildew': 'Chilli___Powdery_mildew',
}
# The chili parquet stores plain integer labels; names from its dataset card.
AGML_FALLBACK_NAMES = {'agml_chili': ['cercospora', 'healthy', 'mites_and_trips', 'nutritional', 'powdery mildew']}
IN_TEST_FRAC = 0.15
TASK_DISEASE, TASK_PEST = 0, 1
NO_PEST_IDX = PEST_MODEL_CLASSES.index(NO_PEST_CLASS)
CACHE_SHORT_SIDE = 288

# PlantDoc field categories -> PlantVillage classes used by the app (all 29 map).
PLANTDOC_TO_PV = {
    'Apple Scab Leaf': 'Apple___Apple_scab',
    'Apple leaf': 'Apple___healthy',
    'Apple rust leaf': 'Apple___Cedar_apple_rust',
    'Bell_pepper leaf': 'Pepper,_bell___healthy',
    'Bell_pepper leaf spot': 'Pepper,_bell___Bacterial_spot',
    'Blueberry leaf': 'Blueberry___healthy',
    'Cherry leaf': 'Cherry___healthy',
    'Corn Gray leaf spot': 'Corn___Cercospora_leaf_spot',
    'Corn leaf blight': 'Corn___Northern_Leaf_Blight',
    'Corn rust leaf': 'Corn___Common_rust',
    'Peach leaf': 'Peach___healthy',
    'Potato leaf': 'Potato___healthy',
    'Potato leaf early blight': 'Potato___Early_blight',
    'Potato leaf late blight': 'Potato___Late_blight',
    'Raspberry leaf': 'Raspberry___healthy',
    'Soyabean leaf': 'Soybean___healthy',
    'Squash Powdery mildew leaf': 'Squash___Powdery_mildew',
    'Strawberry leaf': 'Strawberry___healthy',
    'Tomato Early blight leaf': 'Tomato___Early_blight',
    'Tomato Septoria leaf spot': 'Tomato___Septoria_leaf_spot',
    'Tomato leaf': 'Tomato___healthy',
    'Tomato leaf bacterial spot': 'Tomato___Bacterial_spot',
    'Tomato leaf late blight': 'Tomato___Late_blight',
    'Tomato leaf mosaic virus': 'Tomato___Tomato_mosaic_virus',
    'Tomato leaf yellow virus': 'Tomato___Tomato_Yellow_Leaf_Curl_Virus',
    'Tomato mold leaf': 'Tomato___Leaf_Mold',
    'Tomato two spotted spider mites leaf': 'Tomato___Spider_mites',
    'grape leaf': 'Grape___healthy',
    'grape leaf black rot': 'Grape___Black_rot',
}


# --------------------------------------------------------------------------- cache

def _encode(img):
    w, h = img.size
    s = CACHE_SHORT_SIDE / min(w, h)
    if s < 1:
        img = img.resize((max(1, round(w * s)), max(1, round(h * s))), Image.BILINEAR)
    buf = io.BytesIO()
    img.save(buf, format='JPEG', quality=92)
    return buf.getvalue()


def _from_bytes(b):
    try:
        return _encode(Image.open(io.BytesIO(b)).convert('RGB'))
    except Exception:
        return None


def _plantdoc_crops(b, objects):
    """Crops each labelled leaf box (COCO x,y,w,h) with 10% context. Returns [(jpeg, class_idx)]."""
    try:
        img = Image.open(io.BytesIO(b)).convert('RGB')
    except Exception:
        return []
    W, H = img.size
    out = []
    for (x, y, w, h), cat in zip(objects['bbox'], objects['category']):
        cls = PLANTDOC_TO_PV.get(cat)
        if cls is None or w < 32 or h < 32:
            continue
        px, py = 0.1 * w, 0.1 * h
        box = (max(0, int(x - px)), max(0, int(y - py)), min(W, int(x + w + px)), min(H, int(y + h + py)))
        if box[2] - box[0] < 32 or box[3] - box[1] < 32:
            continue
        out.append((_encode(img.crop(box)), DISEASE_CLASSES.index(cls)))
    return out


def _pv_label_names(path):
    info = json.loads((pq.read_schema(path).metadata or {})[b'huggingface'])
    return info['info']['features']['label']['names']


def build_cache(args):
    os.makedirs(CACHE_DIR, exist_ok=True)
    pool = ThreadPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) - 1))
    blobs, label, source, group = [], [], [], []

    def add(enc_list, labels, src, groups=None):
        for i, (b, y) in enumerate(zip(enc_list, labels)):
            if b is None:
                continue
            blobs.append(b); label.append(y); source.append(src)
            group.append(-1 if groups is None else groups[i])

    pv = os.path.join(DATA_ROOT, 'plantvillage')
    for split, src in (('train', PV_TRAIN), ('test', PV_TEST)):
        for path in sorted(glob.glob(os.path.join(pv, f'{split}-*.parquet'))):
            names = _pv_label_names(path)
            t = pq.read_table(path, columns=['image', 'label'])
            raw = [(c['bytes'] if isinstance(c, dict) else c) for c in t.column('image').to_pylist()]
            labs = []
            for lab in t.column('label').to_pylist():
                cls = normalize_plantvillage_label(names[lab] if isinstance(lab, int) else lab)
                labs.append(DISEASE_CLASSES.index(cls) if cls else None)
            keep = [i for i, y in enumerate(labs) if y is not None]
            enc = list(pool.map(_from_bytes, [raw[i] for i in keep]))
            add(enc, [labs[i] for i in keep], src)
            print(f'  {os.path.basename(path)}: {len(keep)} images', flush=True)

    pd_dir = os.path.join(DATA_ROOT, 'plantdoc', 'data')
    for split, src in (('train', PD_TRAIN), ('test', PD_TEST)):
        for path in sorted(glob.glob(os.path.join(pd_dir, f'{split}-*.parquet'))):
            t = pq.read_table(path, columns=['image_id', 'image', 'objects'])
            ids = t.column('image_id').to_pylist()
            imgs = t.column('image').to_pylist()
            objs = t.column('objects').to_pylist()
            results = list(pool.map(lambda a: _plantdoc_crops(*a), [(im['bytes'], o) for im, o in zip(imgs, objs)]))
            n = 0
            for image_id, crops in zip(ids, results):
                for b, y in crops:
                    add([b], [y], src, [image_id]); n += 1
            print(f'  {os.path.basename(path)}: {n} leaf crops', flush=True)

    ip = os.path.join(DATA_ROOT, 'ip102')
    for split, src in (('train', IP_TRAIN), ('validation', IP_VAL), ('test', IP_TEST)):
        for path in sorted(glob.glob(os.path.join(ip, f'{split}-*.parquet'))):
            t = pq.read_table(path, columns=['image', 'label'])
            raw = [(c['bytes'] if isinstance(c, dict) else c) for c in t.column('image').to_pylist()]
            enc = list(pool.map(_from_bytes, raw))
            add(enc, t.column('label').to_pylist(), src)
            print(f'  {os.path.basename(path)}: {len(raw)} images', flush=True)

    lengths = np.array([len(b) for b in blobs], dtype=np.int64)
    offsets = np.concatenate([[0], np.cumsum(lengths)[:-1]]).astype(np.int64)
    with open(os.path.join(CACHE_DIR, 'images.bin'), 'wb') as f:
        for b in blobs:
            f.write(b)
    np.savez(os.path.join(CACHE_DIR, 'index.npz'), offsets=offsets, lengths=lengths,
             label=np.array(label, dtype=np.int16), source=np.array(source, dtype=np.int8),
             group=np.array(group, dtype=np.int64))
    counts = {SOURCE_NAMES[s]: int((np.array(source) == s).sum()) for s in range(7)}
    print('Cache written:', counts, f'{lengths.sum() / 2**30:.2f} GB')


def _dhash(jpeg):
    """64-bit difference hash: near-identical photos (re-saved, resized) get the same value."""
    g = Image.open(io.BytesIO(jpeg)).convert('L').resize((9, 8), Image.BILINEAR)
    a = np.asarray(g, dtype=np.int16)
    bits = (a[:, 1:] > a[:, :-1]).flatten()
    return int(np.packbits(bits).view('>u8')[0])


def _agml_label_names(path, sub=None):
    info = json.loads((pq.read_schema(path).metadata or {})[b'huggingface'])
    names = info['info']['features']['label'].get('names')
    return names or AGML_FALLBACK_NAMES[sub]


def add_indian_sources(args):
    """Appends the v6 Indian-crop datasets to the existing cache (sources IN_TRAIN / IN_TEST).

    These datasets have no official test split, so one is made here: exact and near-duplicate
    photos (same dHash) are grouped and a whole group always lands in the same split, so
    copies of a test photo can never be trained on.
    """
    pool = ThreadPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) - 1))
    raw, labels = [], []
    ls_root = os.path.join(DATA_ROOT, 'leafscanai')
    for folder, cls in LEAFSCAN_DIRS.items():
        files = sorted(glob.glob(os.path.join(ls_root, folder, '*')))
        for f in files:
            with open(f, 'rb') as fh:
                raw.append(fh.read())
            labels.append(DISEASE_CLASSES.index(cls))
        print(f'  leafscanai/{folder}: {len(files)}', flush=True)
    for sub in ('agml_cotton', 'agml_chili'):
        for path in sorted(glob.glob(os.path.join(DATA_ROOT, sub, 'raw', '*.parquet'))):
            names = _agml_label_names(path, sub)
            t = pq.read_table(path, columns=['image', 'label'])
            n = 0
            for cell, lab in zip(t.column('image').to_pylist(), t.column('label').to_pylist()):
                cls = AGML_LABELS.get(names[lab] if isinstance(lab, int) else lab)
                if cls is None:
                    continue
                raw.append(cell['bytes'] if isinstance(cell, dict) else cell)
                labels.append(DISEASE_CLASSES.index(cls)); n += 1
            print(f'  {sub}/{os.path.basename(path)}: {n} (labels {names})', flush=True)

    enc = list(pool.map(_from_bytes, raw))
    keep = [i for i, b in enumerate(enc) if b is not None]
    enc = [enc[i] for i in keep]
    labels = np.array([labels[i] for i in keep])
    hashes = np.array(list(pool.map(_dhash, enc)), dtype=np.uint64)
    print(f'  decoded {len(enc)} images; {len(np.unique(hashes))} distinct after near-duplicate grouping', flush=True)

    # One copy per (class, hash): duplicates add nothing and would overweight a photo.
    seen, uniq = set(), []
    for i, (h, y) in enumerate(zip(hashes.tolist(), labels.tolist())):
        if (h, y) not in seen:
            seen.add((h, y)); uniq.append(i)
    rng = np.random.default_rng(args.seed)
    source = np.full(len(enc), -1, dtype=np.int8)
    for c in np.unique(labels):
        idx = np.array([i for i in uniq if labels[i] == c])
        rng.shuffle(idx)
        n_test = max(5, int(round(IN_TEST_FRAC * len(idx))))
        source[idx[:n_test]] = IN_TEST
        source[idx[n_test:]] = IN_TRAIN
    # A hash that ended up in test may not appear in train under another class either.
    test_hashes = set(hashes[source == IN_TEST].tolist())
    source[(source == IN_TRAIN) & np.isin(hashes, list(test_hashes))] = -1
    sel = np.where(source >= 0)[0]

    idx_path = os.path.join(CACHE_DIR, 'index.npz')
    old = dict(np.load(idx_path))
    base = old['source'] < IN_TRAIN  # drop entries from a previous add, keep the original sources
    end = int((old['offsets'][base] + old['lengths'][base]).max())
    bin_path = os.path.join(CACHE_DIR, 'images.bin')
    with open(bin_path, 'r+b') as f:
        f.truncate(end)
        f.seek(end)
        lengths = []
        for i in sel:
            f.write(enc[i]); lengths.append(len(enc[i]))
    lengths = np.array(lengths, dtype=np.int64)
    offsets = end + np.concatenate([[0], np.cumsum(lengths)[:-1]]).astype(np.int64)
    np.savez(idx_path,
             offsets=np.concatenate([old['offsets'][base], offsets]),
             lengths=np.concatenate([old['lengths'][base], lengths]),
             label=np.concatenate([old['label'][base], labels[sel].astype(np.int16)]),
             source=np.concatenate([old['source'][base], source[sel]]),
             group=np.concatenate([old['group'][base], hashes[sel].astype(np.int64)]))
    per = {DISEASE_CLASSES[c]: (int(((labels[sel] == c) & (source[sel] == IN_TRAIN)).sum()),
                                int(((labels[sel] == c) & (source[sel] == IN_TEST)).sum()))
           for c in np.unique(labels)}
    print('Added (train, test) per class:', json.dumps(per, indent=1))
    print('Note: run add-field again; rebuilding the Indian sources drops the extra field photos.')


def _dhash_variants(jpeg):
    """dHash of the 8 rotations/flips: catches rotated or mirrored copies (common in merged datasets)."""
    try:
        img = Image.open(io.BytesIO(jpeg)).convert('L')
    except Exception:
        return []
    out = []
    for flip in (False, True):
        base = img.transpose(Image.FLIP_LEFT_RIGHT) if flip else img
        for rot in (None, Image.ROTATE_90, Image.ROTATE_180, Image.ROTATE_270):
            g = (base.transpose(rot) if rot is not None else base).resize((9, 8), Image.BILINEAR)
            a = np.asarray(g, dtype=np.int16)
            out.append(int(np.packbits((a[:, 1:] > a[:, :-1]).flatten()).view('>u8')[0]))
    return out


def _hamming_min(a, b, chunk=256):
    """For each hash in a, the smallest Hamming distance to any hash in b (uint64 arrays)."""
    if not len(b):
        return np.full(len(a), 64)
    lut = np.array([bin(i).count('1') for i in range(256)], dtype=np.uint8)
    out = np.empty(len(a), dtype=np.int64)
    bb = b.astype(np.uint64)
    for s in range(0, len(a), chunk):
        x = a[s:s + chunk, None].astype(np.uint64) ^ bb[None, :]
        d = lut[x.view(np.uint8).reshape(x.shape[0], x.shape[1], 8)].sum(-1, dtype=np.int64)
        out[s:s + chunk] = d.min(1)
    return out


def add_field_sources(args):
    """Appends the v7 in-field photos (FIELD_SOURCES) to the cache as FX_TRAIN, training only.

    Photos that are the same as, or near copies of (dHash within 6 bits), any PlantDoc test or
    validation image, any PlantVillage test image or any Indian-crop test image are dropped, so
    the reported field accuracy cannot be inflated by leaked copies."""
    pool = ThreadPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) - 1))
    rng = np.random.default_rng(args.seed)
    raw, labels, origin = [], [], []
    for sub, spec in FIELD_SOURCES.items():
        files = sorted(glob.glob(os.path.join(DATA_ROOT, sub, spec['files'])))
        if not files:
            print(f'  {sub}: not downloaded, skipped', flush=True)
            continue
        # pass 1: labels only, choose rows (capped per class); pass 2: read just those images
        rows = {}
        for fi, path in enumerate(files):
            info = json.loads((pq.read_schema(path).metadata or {})[b'huggingface'])
            names = info['info']['features']['label'].get('names') or FIELD_INT_NAMES[sub]
            cols = ['label'] + ([spec['extra']] if 'extra' in spec else [])
            t = pq.read_table(path, columns=cols)
            labs = t.column('label').to_pylist()
            ext = t.column(spec['extra']).to_pylist() if 'extra' in spec else [None] * len(labs)
            for i, (l, e) in enumerate(zip(labs, ext)):
                cls = spec['map'].get((names[l], e) if 'extra' in spec else names[l])
                if cls is not None:
                    rows.setdefault(cls, []).append((fi, i))
        chosen = {}
        for cls, rr in rows.items():
            if len(rr) > FIELD_CAP_PER_CLASS:
                rr = [rr[i] for i in sorted(rng.choice(len(rr), FIELD_CAP_PER_CLASS, replace=False))]
            for fi, i in rr:
                chosen.setdefault(fi, []).append((i, cls))
            print(f'  {sub} -> {cls}: {len(rr)} of {len(rows[cls])}', flush=True)
        for fi, items in sorted(chosen.items()):
            items.sort()
            imgs = pq.read_table(files[fi], columns=['image']).column('image').take([i for i, _ in items]).to_pylist()
            for cell, (_, cls) in zip(imgs, items):
                raw.append(cell['bytes'] if isinstance(cell, dict) else cell)
                labels.append(DISEASE_CLASSES.index(cls)); origin.append(sub)

    enc = list(pool.map(_from_bytes, raw))
    ok = [i for i, b in enumerate(enc) if b is not None]
    enc = [enc[i] for i in ok]
    labels = np.array([labels[i] for i in ok]); origin = np.array([origin[i] for i in ok])
    hashes = np.array(list(pool.map(_dhash, enc)), dtype=np.uint64)

    idx_path = os.path.join(CACHE_DIR, 'index.npz')
    old = dict(np.load(idx_path))
    base = old['source'] != FX_TRAIN
    mm = np.memmap(os.path.join(CACHE_DIR, 'images.bin'), dtype=np.uint8, mode='r')
    s = split_indices(args.seed)
    guard = np.concatenate([s['pd_test'], s['pd_val'], s['pv_test'], s['in_test']])
    blobs = [mm[old['offsets'][i]:old['offsets'][i] + old['lengths'][i]].tobytes() for i in guard]
    del mm
    # plus every full PlantDoc photo (train and test): a merged web dataset may hold whole originals
    for path in sorted(glob.glob(os.path.join(DATA_ROOT, 'plantdoc', 'data', '*.parquet'))):
        blobs += [c['bytes'] for c in pq.read_table(path, columns=['image']).column('image').to_pylist()]
    guard_h = np.array([h for hs in pool.map(_dhash_variants, blobs) for h in hs], dtype=np.uint64)
    print(f'  leak guard: {len(blobs)} test/validation/PlantDoc images, {len(guard_h)} hashes incl. rotations/flips', flush=True)
    near = _hamming_min(hashes, guard_h) <= 6
    # one copy per (class, hash) inside the new data
    seen, sel = set(), []
    for i, (h, y) in enumerate(zip(hashes.tolist(), labels.tolist())):
        if not near[i] and (h, y) not in seen:
            seen.add((h, y)); sel.append(i)
    print(f'  decoded {len(enc)}; dropped {int(near.sum())} near copies of test/validation images; '
          f'{len(enc) - int(near.sum()) - len(sel)} internal duplicates; adding {len(sel)}', flush=True)

    end = int((old['offsets'][base] + old['lengths'][base]).max())
    with open(os.path.join(CACHE_DIR, 'images.bin'), 'r+b') as f:
        f.truncate(end)
        f.seek(end)
        lengths = []
        for i in sel:
            f.write(enc[i]); lengths.append(len(enc[i]))
    lengths = np.array(lengths, dtype=np.int64)
    offsets = end + np.concatenate([[0], np.cumsum(lengths)[:-1]]).astype(np.int64)
    sel = np.array(sel)
    np.savez(idx_path,
             offsets=np.concatenate([old['offsets'][base], offsets]),
             lengths=np.concatenate([old['lengths'][base], lengths]),
             label=np.concatenate([old['label'][base], labels[sel].astype(np.int16)]),
             source=np.concatenate([old['source'][base], np.full(len(sel), FX_TRAIN, dtype=np.int8)]),
             group=np.concatenate([old['group'][base], hashes[sel].astype(np.int64)]))
    per = {}
    for y, o in zip(labels[sel].tolist(), origin[sel].tolist()):
        k = f'{o} -> {DISEASE_CLASSES[y]}'
        per[k] = per.get(k, 0) + 1
    print('Added field photos:', json.dumps(per, indent=1))


# --------------------------------------------------------------------------- training

def _torch():
    import torch, torch.nn as nn, torchvision  # noqa: E401
    return torch, nn, torchvision


class CacheDataset:
    """Items are (index, task). Opens the memmap lazily so DataLoader workers can share it."""

    def __init__(self, train):
        from torchvision import transforms as T
        idx = np.load(os.path.join(CACHE_DIR, 'index.npz'))
        self.offsets, self.lengths = idx['offsets'], idx['lengths']
        self.label, self.source = idx['label'], idx['source']
        self.mm = None
        norm = T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
        if train:
            self.tf = T.Compose([
                T.RandomResizedCrop(224, scale=(0.3, 1.0), ratio=(0.75, 1.333)),
                T.RandomHorizontalFlip(),
                T.RandomVerticalFlip(p=0.2),
                T.TrivialAugmentWide(),
                T.RandomApply([T.GaussianBlur(5, sigma=(0.1, 2.0))], p=0.15),
                T.ToTensor(), norm,
                T.RandomErasing(p=0.25, scale=(0.02, 0.15)),
            ])
        else:
            # Identical to the service: Resize(256) shorter side, CenterCrop(224).
            self.tf = T.Compose([T.Resize(256), T.CenterCrop(224), T.ToTensor(), norm])

    def __getitem__(self, item):
        i, task, y = item
        if self.mm is None:
            self.mm = np.memmap(os.path.join(CACHE_DIR, 'images.bin'), dtype=np.uint8, mode='r')
        o, n = self.offsets[i], self.lengths[i]
        img = Image.open(io.BytesIO(self.mm[o:o + n].tobytes())).convert('RGB')
        return self.tf(img), task, y

    def __len__(self):
        return len(self.offsets)


def build_model(arch, n_disease, n_pest):
    torch, nn, tv = _torch()

    class MultiTask(nn.Module):
        def __init__(self):
            super().__init__()
            weights = {'efficientnet_b0': tv.models.EfficientNet_B0_Weights.IMAGENET1K_V1,
                       'efficientnet_b2': tv.models.EfficientNet_B2_Weights.IMAGENET1K_V1}[arch]
            base = getattr(tv.models, arch)(weights=weights)
            self.features, self.avgpool = base.features, base.avgpool
            f = base.classifier[1].in_features
            self.in_features = f
            # Same head shapes the service and export_onnx.py load.
            self.classifier = nn.Sequential(nn.Dropout(p=0.25), nn.Linear(f, n_disease))
            self.pest_head = nn.Sequential(nn.Dropout(0.3), nn.Linear(f, 768), nn.GELU(), nn.Dropout(0.3),
                                           nn.Linear(768, n_pest))

        def embed(self, x):
            return self.avgpool(self.features(x)).flatten(1)

        def forward(self, x):
            f = self.embed(x)
            return self.classifier(f), self.pest_head(f), f

    return MultiTask()


def split_indices(seed):
    idx = np.load(os.path.join(CACHE_DIR, 'index.npz'))
    label, source, group = idx['label'].astype(np.int64), idx['source'], idx['group']
    rng = np.random.default_rng(seed)
    pv_tr = np.where(source == PV_TRAIN)[0]
    pv_val = []
    for c in range(len(DISEASE_CLASSES)):  # stratified 4% PlantVillage validation
        m = pv_tr[label[pv_tr] == c]
        rng.shuffle(m)
        pv_val.extend(m[:max(5, int(0.04 * len(m)))].tolist())
    pv_val = np.array(sorted(pv_val))
    pv_fit = np.setdiff1d(pv_tr, pv_val)
    pd_tr = np.where(source == PD_TRAIN)[0]
    groups = np.unique(group[pd_tr])
    rng.shuffle(groups)
    val_groups = set(groups[:int(0.12 * len(groups))].tolist())  # by source photo: no leakage
    pd_val = np.array([i for i in pd_tr if group[i] in val_groups])
    pd_fit = np.setdiff1d(pd_tr, pd_val)
    # Indian-crop data: 12% of near-duplicate groups (dHash) of the train part for validation.
    in_tr = np.where(source == IN_TRAIN)[0]
    in_groups = np.unique(group[in_tr])
    rng.shuffle(in_groups)
    in_val_groups = set(in_groups[:int(0.12 * len(in_groups))].tolist())
    in_val = np.array([i for i in in_tr if group[i] in in_val_groups], dtype=np.int64)
    in_fit = np.setdiff1d(in_tr, in_val)
    return dict(label=label, source=source, pv_fit=pv_fit, pv_val=pv_val, pd_fit=pd_fit, pd_val=pd_val,
                in_fit=in_fit, in_val=in_val, in_test=np.where(source == IN_TEST)[0],
                fx_fit=np.where(source == FX_TRAIN)[0],
                ip_fit=np.where(source == IP_TRAIN)[0], ip_val=np.where(source == IP_VAL)[0],
                pv_test=np.where(source == PV_TEST)[0], pd_test=np.where(source == PD_TEST)[0],
                ip_test=np.where(source == IP_TEST)[0])


class MixedBatchSampler:
    """Each batch: bd disease items + bp pest items. Disease mixes PlantVillage with PlantDoc
    field crops (field_frac) and Indian-crop photos (in_frac); pest mixes IP102 with leaf photos as
    'no insect' (neg_frac)."""

    def __init__(self, s, steps, bd, bp, field_frac, neg_frac, seed, in_frac=0.0, fx_frac=0.0):
        self.s, self.steps, self.bd, self.bp = s, steps, bd, bp
        self.field_frac, self.neg_frac, self.seed, self.epoch = field_frac, neg_frac, seed, 0
        self.in_frac = in_frac if len(s.get('in_fit', [])) else 0.0
        self.fx_frac = fx_frac if len(s.get('fx_fit', [])) else 0.0

    def __len__(self):
        return self.steps

    def __iter__(self):
        s = self.s
        rng = np.random.default_rng(self.seed + 1000 * self.epoch)
        self.epoch += 1
        lab = s['label']
        neg_pool = np.concatenate([s['pv_fit'], s['pd_fit'], s.get('in_fit', np.array([], dtype=np.int64))])
        for _ in range(self.steps):
            nf, ni, nx, _ = rng.multinomial(self.bd, [self.field_frac, self.in_frac, self.fx_frac,
                                                      1 - self.field_frac - self.in_frac - self.fx_frac])
            parts = [rng.choice(s['pv_fit'], self.bd - nf - ni - nx), rng.choice(s['pd_fit'], nf)]
            if ni:
                parts.append(rng.choice(s['in_fit'], ni))
            if nx:
                parts.append(rng.choice(s['fx_fit'], nx))
            d = np.concatenate(parts)
            nn_ = rng.binomial(self.bp, self.neg_frac)
            p_ins = rng.choice(s['ip_fit'], self.bp - nn_)
            p_neg = rng.choice(neg_pool, nn_)
            batch = [(int(i), TASK_DISEASE, int(lab[i])) for i in d]
            batch += [(int(i), TASK_PEST, int(lab[i])) for i in p_ins]
            batch += [(int(i), TASK_PEST, NO_PEST_IDX) for i in p_neg]
            yield batch


def make_loader(items, batch_size, workers, persistent=False):
    torch, _, _ = _torch()
    ds = CacheDataset(train=False)
    batches = [items[i:i + batch_size] for i in range(0, len(items), batch_size)]
    return torch.utils.data.DataLoader(ds, batch_sampler=batches, num_workers=workers,
                                       persistent_workers=persistent and workers > 0, pin_memory=True)


def run_inference(model, items, workers, device, batch_size=128, loader=None):
    """Returns (disease_logits, pest_logits, features) for items [(index, task, label)]."""
    torch, _, _ = _torch()
    model.eval()
    outs = [[], [], []]
    with torch.no_grad(), torch.autocast('cuda', dtype=torch.float16):
        for x, _, _ in (loader or make_loader(items, batch_size, workers)):
            d, p, f = model(x.to(device, non_blocking=True))
            outs[0].append(d.float().cpu()); outs[1].append(p.float().cpu()); outs[2].append(f.float().cpu())
    return [torch.cat(o) for o in outs]


def train(args):
    torch, nn, _ = _torch()
    assert torch.cuda.is_available(), 'CUDA GPU required'
    torch.backends.cudnn.benchmark = True
    torch.manual_seed(args.seed)
    device = 'cuda'
    s = split_indices(args.seed)
    run = os.path.join(RUNS_DIR, f'{args.arch}-{datetime.now().strftime("%Y%m%d-%H%M")}')
    os.makedirs(run, exist_ok=True)
    print('Run dir:', run)
    print({k: len(v) for k, v in s.items() if k not in ('label', 'source')})

    model = build_model(args.arch, len(DISEASE_CLASSES), len(PEST_MODEL_CLASSES)).to(device)
    ema = torch.optim.swa_utils.AveragedModel(model, multi_avg_fn=torch.optim.swa_utils.get_ema_multi_avg_fn(args.ema), use_buffers=True)

    head_params = list(model.classifier.parameters()) + list(model.pest_head.parameters())
    opt = torch.optim.AdamW([
        {'params': model.features.parameters(), 'lr': args.lr},
        {'params': head_params, 'lr': args.lr * 3},
    ], weight_decay=args.wd)
    total = args.epochs * args.steps
    warm = args.steps // 2
    base_lrs = [g['lr'] for g in opt.param_groups]

    def set_lr(step):
        f = step / warm if step < warm else 0.5 * (1 + math.cos(math.pi * (step - warm) / max(1, total - warm)))
        for g, b in zip(opt.param_groups, base_lrs):
            g['lr'] = b * max(f, 0.01)

    lab = s['label']
    counts = np.bincount(lab[s['ip_fit']], minlength=len(PEST_MODEL_CLASSES)).astype(float)
    counts[NO_PEST_IDX] = args.neg_frac * len(s['ip_fit'])
    w = torch.tensor(1.0 / np.sqrt(np.maximum(counts, 1.0)), dtype=torch.float32)
    loss_p = nn.CrossEntropyLoss(weight=(w / w.mean()).to(device), label_smoothing=0.1)
    loss_d = nn.CrossEntropyLoss(label_smoothing=0.1)
    scaler = torch.amp.GradScaler('cuda')

    sampler = MixedBatchSampler(s, args.steps, args.bd, args.bp, args.field_frac, args.neg_frac, args.seed,
                                in_frac=args.in_frac, fx_frac=args.fx_frac)
    loader = torch.utils.data.DataLoader(CacheDataset(train=True), batch_sampler=sampler,
                                         num_workers=args.workers, persistent_workers=True, pin_memory=True,
                                         prefetch_factor=4)

    val_d = [(int(i), 0, int(lab[i])) for i in np.concatenate([s['pv_val'], s['pd_val'], s['in_val']])]
    n_pv_val, n_pd_val = len(s['pv_val']), len(s['pd_val'])
    val_p = [(int(i), 1, int(lab[i])) for i in s['ip_val']]

    # Validation loaders are created once: on Windows, starting worker processes each epoch idles the GPU ~1 min.
    val_d_loader = make_loader(val_d, 128, max(1, args.workers // 2), persistent=True)
    val_p_loader = make_loader(val_p, 128, max(1, args.workers // 2), persistent=True)
    best, history, step = (-1, -1), [], 0
    for epoch in range(args.epochs):
        model.train()
        t0, tl, seen = time.time(), 0.0, 0
        for x, task, y in loader:
            set_lr(step)
            x = x.to(device, non_blocking=True)
            task, y = task.to(device), y.to(device)
            with torch.autocast('cuda', dtype=torch.float16):
                d, p, _ = model(x)
                md, mp = task == TASK_DISEASE, task == TASK_PEST
                loss = loss_d(d[md], y[md]) + loss_p(p[mp], y[mp])
            opt.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            scaler.step(opt)
            scaler.update()
            ema.update_parameters(model)
            tl += loss.item(); seen += len(y); step += 1
            if step % 200 == 0:
                print(f'  epoch {epoch} step {step}/{total} loss {tl / 200:.3f} '
                      f'{seen / (time.time() - t0):.0f} img/s', flush=True)
                tl = 0.0
        em = ema.module
        dl, _, _ = run_inference(em, val_d, args.workers, device, loader=val_d_loader)
        _, pl, _ = run_inference(em, val_p, args.workers, device, loader=val_p_loader)
        yd = np.array([v[2] for v in val_d]); yp = np.array([v[2] for v in val_p])
        dpred = dl.argmax(1).numpy()
        pv_acc = float((dpred[:n_pv_val] == yd[:n_pv_val]).mean())
        e = n_pv_val + n_pd_val
        pd_acc = float((dpred[n_pv_val:e] == yd[n_pv_val:e]).mean())
        in_acc = float((dpred[e:] == yd[e:]).mean()) if len(yd) > e else None
        ip_acc = float((pl.argmax(1).numpy() == yp).mean())
        parts = [pv_acc, pd_acc, ip_acc] + ([in_acc] if in_acc is not None else [])
        score = sum(parts) / len(parts)
        rec = dict(epoch=epoch, pv_val=round(pv_acc, 4), plantdoc_val=round(pd_acc, 4), ip102_val=round(ip_acc, 4),
                   indian_val=None if in_acc is None else round(in_acc, 4),
                   score=round(score, 4), minutes=round((time.time() - t0) / 60, 1))
        history.append(rec)
        print('VAL', json.dumps(rec), flush=True)
        if score > best[0]:
            best = (score, epoch)
            torch.save(em.state_dict(), os.path.join(run, 'best_ema.pt'))
        with open(os.path.join(run, 'history.json'), 'w') as f:
            json.dump(history, f, indent=1)

    print(f'Best epoch {best[1]} (val score {best[0]:.4f})')
    with open(os.path.join(run, 'train_args.json'), 'w') as f:
        json.dump({**vars(args), 'best_epoch': best[1], 'best_val_score': best[0]}, f, indent=1)
    finalize(run, args.arch, s, args.workers, args.target_accuracy, args.seed)


# --------------------------------------------------------------------------- calibration + test

def finalize(run, arch, s, workers, target_accuracy, seed):
    torch, nn, _ = _torch()
    from sklearn.metrics import f1_score
    from app.train.train_pest_classifier import CLASS_TO_GROUP, choose_threshold, evaluate, fit_temperature, group_probs
    from app.train.train_disease_classifier import expected_calibration_error

    device = 'cuda'
    model = build_model(arch, len(DISEASE_CLASSES), len(PEST_MODEL_CLASSES))
    state = torch.load(os.path.join(run, 'best_ema.pt'), map_location='cpu', weights_only=True)
    state = {k[len('module.'):] if k.startswith('module.') else k: v for k, v in state.items() if k != 'n_averaged'}
    model.load_state_dict(state)
    model = model.to(device).eval()
    lab = s['label']
    items = lambda idx, task, fixed=None: [(int(i), task, int(lab[i]) if fixed is None else fixed) for i in idx]
    rng = np.random.default_rng(seed)

    # ---- disease: temperature on validation (PlantVillage + PlantDoc val), test on both test sets
    dv_items = items(np.concatenate([s['pv_val'], s['pd_val'], s['in_val']]), 0)
    dv, _, _ = run_inference(model, dv_items, workers, device)
    yv = torch.tensor([v[2] for v in dv_items])
    T_d = fit_temperature(dv, yv.numpy())
    res = {}
    for name in ('pv_test', 'pd_test', 'in_test'):
        if not len(s[name]):
            continue
        it = items(s[name], 0)
        lg, _, _ = run_inference(model, it, workers, device)
        y = np.array([v[2] for v in it])
        pr = torch.softmax(lg / T_d, 1).numpy()
        pred = pr.argmax(1)
        # What the app answers when the farmer chooses the crop: only that crop's classes compete.
        crops = np.array([crop_of(c) for c in DISEASE_CLASSES])
        pred_ck = np.where(crops[None, :] == crops[y][:, None], pr, 0.0).argmax(1)
        res[name] = {
            'accuracy': round(float((pred == y).mean()), 4),
            'accuracy_crop_known': round(float((pred_ck == y).mean()), 4),
            'per_class_accuracy_crop_known': {DISEASE_CLASSES[c]: round(float((pred_ck[y == c] == c).mean()), 4)
                                              for c in range(len(DISEASE_CLASSES)) if (y == c).any()},
            'macro_f1': round(float(f1_score(y, pred, average='macro')), 4),
            'ece': round(float(expected_calibration_error(pr, y)), 4),
            'images': int(len(y)),
            'per_class_accuracy': {DISEASE_CLASSES[c]: round(float((pred[y == c] == c).mean()), 4)
                                   for c in range(len(DISEASE_CLASSES)) if (y == c).any()},
        }
        print(name, {k: v for k, v in res[name].items() if not k.startswith('per_class')}, flush=True)

    # ---- pest: same protocol as train_pest_classifier (temperature, threshold, OOD centroids)
    neg_tr = rng.choice(np.concatenate([s['pv_fit'], s['pd_fit'], s['in_fit']]), 2500, replace=False)
    neg_va = rng.choice(np.concatenate([s['pv_val'], s['pd_val'], s['in_val']]), 500, replace=False)
    neg_te = rng.choice(s['pv_test'], 1000, replace=False)
    pv_items = items(s['ip_val'], 1) + items(neg_va, 1, NO_PEST_IDX)
    pt_items = items(s['ip_test'], 1) + items(neg_te, 1, NO_PEST_IDX)
    pf_items = items(rng.choice(s['ip_fit'], 20000, replace=False), 1) + items(neg_tr, 1, NO_PEST_IDX)
    _, pv_logits, pv_feats = run_inference(model, pv_items, workers, device)
    _, pt_logits, pt_feats = run_inference(model, pt_items, workers, device)
    _, _, pf_feats = run_inference(model, pf_items, workers, device)
    Y_va = np.array([v[2] for v in pv_items]); Y_te = np.array([v[2] for v in pt_items])
    Y_fit = np.array([v[2] for v in pf_items])
    T_p = fit_temperature(pv_logits, Y_va)
    val_probs = torch.softmax(pv_logits / T_p, 1).numpy()
    test_probs = torch.softmax(pt_logits / T_p, 1).numpy()
    insect_va = Y_va != NO_PEST_IDX
    threshold = choose_threshold(group_probs(val_probs)[insect_va], CLASS_TO_GROUP[Y_va[insect_va]], target_accuracy)
    pest_metrics = evaluate(test_probs, Y_te, threshold)
    norm = lambda x: nn.functional.normalize(x, dim=1)
    Xn = norm(pf_feats)
    centroids = norm(torch.stack([Xn[torch.as_tensor(Y_fit == c)].mean(0) for c in range(len(PEST_MODEL_CLASSES))]))
    max_sim = lambda x: (norm(x) @ centroids.T).max(1).values.numpy()
    ood = round(float(np.percentile(max_sim(pv_feats[torch.as_tensor(insect_va)]), 2)), 3)
    te_sim = max_sim(pt_feats)
    te_ins = Y_te != NO_PEST_IDX
    pest_metrics['ood_similarity_threshold'] = ood
    pest_metrics['insect_photos_declined_as_unfamiliar'] = round(float((te_sim[te_ins] < ood).mean()), 4)
    pest_metrics['leaf_photos_declined_as_unfamiliar'] = round(float((te_sim[~te_ins] < ood).mean()), 4)
    print('pest test', json.dumps(pest_metrics), flush=True)

    # ---- export the artifacts in the formats the service loads
    sd = model.state_dict()
    disease_sd = {k: v.cpu() for k, v in sd.items() if k.startswith(('features.', 'classifier.'))}
    pest_sd = {k[len('pest_head.'):]: v.cpu() for k, v in sd.items() if k.startswith('pest_head.')}
    torch.save(disease_sd, os.path.join(run, 'disease_model.pt'))
    torch.save(pest_sd, os.path.join(run, 'pest_head.pt'))
    torch.save(centroids.cpu(), os.path.join(run, 'pest_centroids.pt'))
    summary = dict(arch=arch, in_features=model.in_features, disease_temperature=round(T_d, 4),
                   pest_temperature=round(T_p, 4), pest_answer_threshold=threshold, disease=res, pest=pest_metrics,
                   counts={k: int(len(v)) for k, v in s.items() if k not in ('label', 'source')})
    with open(os.path.join(run, 'summary.json'), 'w') as f:
        json.dump(summary, f, indent=1)
    print('Saved', run)


def baseline(args):
    """Scores the currently deployed ONNX model on the same test images (CPU, onnxruntime)."""
    import onnxruntime as ort
    from sklearn.metrics import f1_score
    torch, _, _ = _torch()
    s = split_indices(args.seed)
    sess = ort.InferenceSession(os.path.join(MODELS_DIR, 'vision_efficientnet_b0.onnx'), providers=['CPUExecutionProvider'])
    ds = CacheDataset(train=False)
    out = {}
    for name in ('pd_test', 'pv_test'):
        idx = s[name]
        if name == 'pv_test' and args.pv_sample:
            idx = np.random.default_rng(0).choice(idx, args.pv_sample, replace=False)
        preds, ys = [], []
        for i in idx:
            x, _, y = ds[(int(i), 0, int(s['label'][i]))]
            preds.append(int(sess.run(['disease_logits'], {'image': x[None].numpy()})[0].argmax()))
            ys.append(y)
        preds, ys = np.array(preds), np.array(ys)
        out[name] = {'accuracy': round(float((preds == ys).mean()), 4),
                     'macro_f1': round(float(f1_score(ys, preds, average='macro')), 4), 'images': int(len(ys))}
        print('deployed model', name, out[name], flush=True)
    os.makedirs(RUNS_DIR, exist_ok=True)
    with open(os.path.join(RUNS_DIR, 'baseline_deployed.json'), 'w') as f:
        json.dump(out, f, indent=1)


def install(args):
    """Copies a finished run into app/models and updates both metadata files."""
    import shutil
    run = args.run
    with open(os.path.join(run, 'summary.json')) as f:
        sm = json.load(f)
    with open(os.path.join(run, 'train_args.json')) as f:
        ta = json.load(f)
    arch_label = {'efficientnet_b0': 'EfficientNet-B0', 'efficientnet_b2': 'EfficientNet-B2'}[sm['arch']]
    shutil.copy(os.path.join(run, 'disease_model.pt'), os.path.join(MODELS_DIR, 'disease_efficientnet_b0.pt'))
    shutil.copy(os.path.join(run, 'pest_head.pt'), os.path.join(MODELS_DIR, 'pest_head.pt'))
    shutil.copy(os.path.join(run, 'pest_centroids.pt'), os.path.join(MODELS_DIR, 'pest_centroids.pt'))
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

    with open(os.path.join(MODELS_DIR, 'disease_model_meta.json')) as f:
        dm = json.load(f)
    pv, pdt = sm['disease']['pv_test'], sm['disease']['pd_test']
    ind = sm['disease'].get('in_test')
    fx = sm['counts'].get('fx_fit', 0)
    FX_NAME = (' + extra in-field photos: potato blight (Tanzania, Indonesia), maize (Inria handheld, TOM2024 Cameroon), '
               'tomato (TOM2024, Bangladesh)')
    FX_SRC = ('; huggingface.co/datasets/Project-AgML/potato_leaf_blight; huggingface.co/datasets/Project-AgML/potato_leaf_disease_classification; '
              'huggingface.co/datasets/InriaXagriscienceFM/maize_corn_corn_leaf_disease_detection; '
              'huggingface.co/datasets/Project-AgML/TOM2024_disease_classification; huggingface.co/datasets/Project-AgML/plant_leaf_disease_classification')
    dm.update({
        'version': '7.0.0' if fx else ('6.0.0' if ind else '5.0.0'),
        'class_order': DISEASE_CLASSES,
        'classes_count': len(DISEASE_CLASSES),
        'architecture': f'{arch_label} (ImageNet-pretrained, fully fine-tuned multi-task with the pest head) + linear head, temperature-scaled softmax',
        'backbone_arch': sm['arch'],
        'feature_dim': sm['in_features'],
        'softmax_temperature': sm['disease_temperature'],
        'dataset': {
            'name': ('PlantVillage (lab photos) + PlantDoc field photos'
                     + (' + Indian field crops: rice and wheat (LeafScanAI), cotton (AgML), chilli (COLD)' if ind else '')
                     + (FX_NAME if fx else '')),
            'source': ('huggingface.co/datasets/BrandonFors/Plant-Diseases-PlantVillage-Dataset; huggingface.co/datasets/agyaatcoder/PlantDoc (Singh et al., CoDS-COMAD 2020)'
                       + ('; huggingface.co/datasets/ipartzix/LeafScanAI; huggingface.co/datasets/Project-AgML/cotton_leaf_disease_classification; huggingface.co/datasets/Project-AgML/COLD_chili_leaf_disease_classification' if ind else '')
                       + (FX_SRC if fx else '')),
            'license': ('PlantVillage: CC BY-SA 4.0; PlantDoc: CC BY 4.0' + ('; LeafScanAI: CC BY 4.0; AgML cotton: CC BY-NC 4.0 (non-commercial); COLD chili: CC BY 4.0' if ind else '')
                        + ('; extra field photo sets: all CC BY 4.0' if fx else '')),
            'extra_field_train_images': fx,
            'train_images_used': sm['counts']['pv_fit'] + sm['counts']['pd_fit'] + sm['counts'].get('in_fit', 0) + fx,
            'calibration_images': sm['counts']['pv_val'] + sm['counts']['pd_val'] + sm['counts'].get('in_val', 0),
            'indian_crop_test_images': ind['images'] if ind else 0,
            'test_images': pv['images'],
            'field_test_images': pdt['images'],
        },
        'evaluation_metrics': {
            'split': 'official PlantVillage test split (lab photos) and PlantDoc test split (field photos); neither used for training, model selection or calibration',
            'test_accuracy': pv['accuracy'], 'macro_f1': pv['macro_f1'], 'expected_calibration_error': pv['ece'],
            'per_class_accuracy': pv['per_class_accuracy'],
            'field_test_accuracy': pdt['accuracy'], 'field_macro_f1': pdt['macro_f1'],
            'field_per_class_accuracy': pdt['per_class_accuracy'],
            **({'field_test_accuracy_crop_known': pdt['accuracy_crop_known'],
                'field_per_class_accuracy_crop_known': pdt['per_class_accuracy_crop_known'],
                'crop_known_note': 'Accuracy when the farmer chooses the crop in the app, so only that crop\'s classes compete.'}
               if 'accuracy_crop_known' in pdt else {}),
            **({'indian_crops_test_accuracy': ind['accuracy'], 'indian_crops_macro_f1': ind['macro_f1'],
                'indian_crops_per_class_accuracy': ind['per_class_accuracy'],
                'indian_crops_split_note': 'Rice, wheat, cotton and chilli datasets ship without a test split: 15% of photos per class held out, near-duplicates (dHash) kept on one side.'}
               if ind else {}),
        },
        'limitations': ('Trained on PlantVillage lab photos, about 7,000 PlantDoc field leaf crops'
                        + (' and Indian rice, wheat, cotton and chilli photos' if ind else '')
                        + (f', plus {fx:,} extra potato, maize and tomato field photos' if fx else '') + '. Field accuracy '
                        f"({pdt['accuracy']:.0%} on the PlantDoc test set"
                        + (f", {pdt['accuracy_crop_known']:.0%} when the crop is chosen" if 'accuracy_crop_known' in pdt else '')
                        + ') is lower than on lab photos; choose the crop and use a close photo of one '
                        f'leaf. Only the {len(DISEASE_CLASSES)} listed crop/disease classes can be recognised.'
                        + (' Chilli classes come from a small set (about 100 photos each); chilli anthracnose and viral leaf curl are not covered.' if ind else '')),
        'training': {'epochs': ta['epochs'], 'best_epoch': ta['best_epoch'], 'steps_per_epoch': ta['steps'],
                     'augmentation': 'RandomResizedCrop, flips, TrivialAugmentWide, blur, RandomErasing; EMA weights'},
        'training_date': now,
    })
    with open(os.path.join(MODELS_DIR, 'disease_model_meta.json'), 'w') as f:
        json.dump(dm, f, indent=2)

    with open(os.path.join(MODELS_DIR, 'pest_model_meta.json')) as f:
        pm = json.load(f)
    old_val = pm.get('evaluation_metrics', {}).get('validation')
    pm.update({
        'version': '2.1.0' if fx else '2.0.0',
        'architecture': f'{arch_label} (ImageNet-pretrained, fully fine-tuned multi-task, shared with the disease model) + mlp head, temperature-scaled softmax',
        'head_type': 'mlp',
        'backbone_arch': sm['arch'],
        'feature_dim': sm['in_features'],
        'softmax_temperature': sm['pest_temperature'],
        'answer_threshold': sm['pest_answer_threshold'],
        'ood_similarity_threshold': sm['pest']['ood_similarity_threshold'],
        'evaluation_metrics': {
            'split': 'official IP102 test split + PlantVillage test leaves (not used for training, calibration or threshold)',
            **sm['pest'],
        },
        'training_date': now,
    })
    pm['dataset']['train_images'] = sm['counts']['ip_fit']
    pm['dataset']['notes'] = 'Backbone fine-tuned on IP102 train jointly with leaf-disease data; leaf photos (lab + field) as the no-insect class.'
    pm['dataset'].pop('best_epoch', None)
    _ = old_val
    with open(os.path.join(MODELS_DIR, 'pest_model_meta.json'), 'w') as f:
        json.dump(pm, f, indent=2)
    print('Installed', run, '-> now run: python -m app.train.export_onnx')


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest='cmd', required=True)
    sub.add_parser('cache')
    ad = sub.add_parser('add-indian')
    ad.add_argument('--seed', type=int, default=42)
    af = sub.add_parser('add-field')
    af.add_argument('--seed', type=int, default=42)
    t = sub.add_parser('train')
    t.add_argument('--arch', default='efficientnet_b0', choices=['efficientnet_b0', 'efficientnet_b2'])
    t.add_argument('--epochs', type=int, default=12)
    t.add_argument('--steps', type=int, default=1200, help='steps per epoch')
    t.add_argument('--bd', type=int, default=24, help='disease images per step')
    t.add_argument('--bp', type=int, default=24, help='pest images per step')
    t.add_argument('--lr', type=float, default=4e-4)
    t.add_argument('--wd', type=float, default=0.02)
    t.add_argument('--ema', type=float, default=0.999)
    t.add_argument('--field-frac', type=float, default=0.3)
    t.add_argument('--neg-frac', type=float, default=0.06)
    t.add_argument('--in-frac', type=float, default=0.25, help='share of disease items from the Indian-crop datasets')
    t.add_argument('--fx-frac', type=float, default=0.0, help='share of disease items from the extra field photos (add-field)')
    t.add_argument('--target-accuracy', type=float, default=0.85)
    t.add_argument('--workers', type=int, default=8)
    t.add_argument('--seed', type=int, default=42)
    b = sub.add_parser('baseline')
    b.add_argument('--seed', type=int, default=42)
    b.add_argument('--pv-sample', type=int, default=2000)
    f = sub.add_parser('finalize')
    f.add_argument('--run', required=True)
    f.add_argument('--arch', default='efficientnet_b0')
    f.add_argument('--workers', type=int, default=8)
    f.add_argument('--target-accuracy', type=float, default=0.85)
    f.add_argument('--seed', type=int, default=42)
    i = sub.add_parser('install')
    i.add_argument('--run', required=True)
    a = p.parse_args()
    if a.cmd == 'cache':
        build_cache(a)
    elif a.cmd == 'add-indian':
        add_indian_sources(a)
    elif a.cmd == 'add-field':
        add_field_sources(a)
    elif a.cmd == 'train':
        train(a)
    elif a.cmd == 'baseline':
        baseline(a)
    elif a.cmd == 'finalize':
        finalize(a.run, a.arch, split_indices(a.seed), a.workers, a.target_accuracy, a.seed)
    elif a.cmd == 'install':
        install(a)


if __name__ == '__main__':
    main()
