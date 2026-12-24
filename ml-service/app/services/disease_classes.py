"""Canonical class list for the leaf-disease classifier (PlantVillage, 38 classes)."""

DISEASE_CLASSES = [
    'Apple___Apple_scab',
    'Apple___Black_rot',
    'Apple___Cedar_apple_rust',
    'Apple___healthy',
    'Blueberry___healthy',
    'Cherry___Powdery_mildew',
    'Cherry___healthy',
    'Corn___Cercospora_leaf_spot',
    'Corn___Common_rust',
    'Corn___Northern_Leaf_Blight',
    'Corn___healthy',
    'Grape___Black_rot',
    'Grape___Esca_(Black_Measles)',
    'Grape___Leaf_blight',
    'Grape___healthy',
    'Orange___Haunglongbing_(Citrus_greening)',
    'Peach___Bacterial_spot',
    'Peach___healthy',
    'Pepper,_bell___Bacterial_spot',
    'Pepper,_bell___healthy',
    'Potato___Early_blight',
    'Potato___Late_blight',
    'Potato___healthy',
    'Raspberry___healthy',
    'Soybean___healthy',
    'Squash___Powdery_mildew',
    'Strawberry___Leaf_scorch',
    'Strawberry___healthy',
    'Tomato___Bacterial_spot',
    'Tomato___Early_blight',
    'Tomato___Late_blight',
    'Tomato___Leaf_Mold',
    'Tomato___Septoria_leaf_spot',
    'Tomato___Spider_mites',
    'Tomato___Target_Spot',
    'Tomato___Tomato_Yellow_Leaf_Curl_Virus',
    'Tomato___Tomato_mosaic_virus',
    'Tomato___healthy',
    # v6: Indian field crops (appended so the first 38 indices keep their meaning).
    # Names match the backend knowledge base keys where one exists (Rice___Blast, Cotton___Bacterial_blight).
    'Chilli___Cercospora_leaf_spot',
    'Chilli___healthy',
    'Chilli___Mites_and_thrips_damage',
    'Chilli___Nutrient_deficiency',
    'Chilli___Powdery_mildew',
    'Cotton___Alternaria_leaf_spot',
    'Cotton___Bacterial_blight',
    'Cotton___Fusarium_wilt',
    'Cotton___Verticillium_wilt',
    'Cotton___healthy',
    'Rice___Blast',
    'Rice___Brown_spot',
    'Rice___healthy',
    'Wheat___Brown_rust',
    'Wheat___Yellow_rust',
    'Wheat___healthy',
]

# Raw PlantVillage folder names that differ from the canonical names above.
_ALIASES = {
    'Cherry_(including_sour)___Powdery_mildew': 'Cherry___Powdery_mildew',
    'Cherry_(including_sour)___healthy': 'Cherry___healthy',
    'Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot': 'Corn___Cercospora_leaf_spot',
    'Corn_(maize)___Common_rust_': 'Corn___Common_rust',
    'Corn_(maize)___Northern_Leaf_Blight': 'Corn___Northern_Leaf_Blight',
    'Corn_(maize)___healthy': 'Corn___healthy',
    'Grape___Leaf_blight_(Isariopsis_Leaf_Spot)': 'Grape___Leaf_blight',
    'Tomato___Spider_mites Two-spotted_spider_mite': 'Tomato___Spider_mites',
}


def crop_of(class_name: str) -> str:
    """'Pepper,_bell___healthy' -> 'Pepper,_bell' (the crop prefix of a class name)."""
    return class_name.split('___', 1)[0]


# Farmer-facing crop names (English, common Indian names, app crop list) -> class-name crop prefix.
_CROP_NAMES = {
    'apple': 'Apple', 'blueberry': 'Blueberry', 'cherry': 'Cherry',
    'corn': 'Corn', 'maize': 'Corn', 'makka': 'Corn', 'makai': 'Corn', 'sweet corn': 'Corn',
    'grape': 'Grape', 'grapes': 'Grape', 'orange': 'Orange', 'citrus': 'Orange', 'mosambi': 'Orange',
    'peach': 'Peach', 'pepper': 'Pepper,_bell', 'bell pepper': 'Pepper,_bell', 'capsicum': 'Pepper,_bell',
    'shimla mirch': 'Pepper,_bell', 'potato': 'Potato', 'aloo': 'Potato', 'raspberry': 'Raspberry',
    'soybean': 'Soybean', 'soyabean': 'Soybean', 'soya': 'Soybean', 'squash': 'Squash', 'pumpkin': 'Squash',
    'strawberry': 'Strawberry', 'tomato': 'Tomato', 'tamatar': 'Tomato',
    'chilli': 'Chilli', 'chili': 'Chilli', 'green chilli': 'Chilli', 'red chilli': 'Chilli', 'mirchi': 'Chilli',
    'cotton': 'Cotton', 'kapas': 'Cotton', 'rice': 'Rice', 'paddy': 'Rice', 'dhan': 'Rice',
    'wheat': 'Wheat', 'gehun': 'Wheat', 'gahu': 'Wheat',
}
# Different crops whose names contain a model crop word.
_OTHER_CROPS = {'black pepper', 'sweet potato', 'wild rice', 'buckwheat', 'tree cotton', 'silk cotton'}


def resolve_crop(name):
    """Maps a crop name typed or chosen by the farmer to the model's crop prefix, or None if the
    model has no classes for that crop (e.g. onion)."""
    if not name:
        return None
    key = ' '.join(str(name).lower().replace('_', ' ').split('(')[0].split())
    if key in _CROP_NAMES:
        return _CROP_NAMES[key]
    if key in _OTHER_CROPS:
        return None
    for word in key.split():  # "Tomato (hybrid)", "Desi cotton", "Kharif paddy"
        if word in _CROP_NAMES:
            return _CROP_NAMES[word]
    return None


def normalize_plantvillage_label(raw: str):
    """Maps a raw PlantVillage label to a canonical class name, or None if unknown."""
    if raw is None:
        return None
    raw = str(raw).strip()
    if raw in DISEASE_CLASSES:
        return raw
    return _ALIASES.get(raw)
