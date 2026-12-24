"""
AgriVision leaf-disease classifier (inference).

- Loads a TRAINED EfficientNet-B0 classifier (see app/train/train_disease_classifier.py).
  If no trained weights are present the service reports MODEL_UNAVAILABLE; it never
  substitutes random weights or colour heuristics for a diagnosis.
- Rejects images that do not look like plant foliage.
- Reports the calibrated softmax probability as confidence. Predictions below the
  confidence threshold are returned as LOW_CONFIDENCE without a treatment plan.
- The lesion-area percentage is a colour-segmentation estimate and is labelled as such.
"""

import io
import json
import os

import numpy as np
from PIL import Image, ImageOps

from app.services.disease_classes import DISEASE_CLASSES, crop_of, resolve_crop
from app.services.vision_runtime import get_runtime, softmax

# Inference runs on the exported ONNX graph (onnxruntime, ~50 MB). PyTorch is only imported
# as a fallback when the ONNX file or onnxruntime is missing (e.g. right after retraining).

# Guard against decompression bombs and excessive memory use.
Image.MAX_IMAGE_PIXELS = 40_000_000
MAX_SIDE = 1024
CONFIDENCE_THRESHOLD = float(os.environ.get('DISEASE_CONFIDENCE_THRESHOLD', '0.55'))

PATHOLOGY_KNOWLEDGE_BASE = {
    'Apple___Apple_scab': {
        'common_name': 'Apple Scab (Venturia inaequalis)',
        'symptoms': 'Olive-green to velvety black lesions with feathery borders on leaf surface and young fruitlets.',
        'organic_treatment': 'Lime sulfur dormant spray. Rake and compost fallen leaves to eliminate overwintering ascospores.',
        'chemical_treatment': 'Captan 50% WP (2.5 g/L) or Difenoconazole 25% EC (0.4 ml/L) at green tip to pink bud stages.'
    },
    'Apple___Black_rot': {
        'common_name': 'Apple Black Rot (Botryosphaeria obtusa)',
        'symptoms': 'Small purple specks expanding into "frog-eye" spots with brown centers and purple borders.',
        'organic_treatment': 'Prune out dead shoots, mummified fruits, and trunk cankers during winter dormancy.',
        'chemical_treatment': 'Thiophanate-methyl 70% WP (1 g/L) or Mancozeb 75% WP (2.5 g/L).'
    },
    'Apple___Cedar_apple_rust': {
        'common_name': 'Cedar Apple Rust (Gymnosporangium juniperi-virginianae)',
        'symptoms': 'Bright yellow-orange circular lesions on upper leaf surface with tiny tubular aecia underneath.',
        'organic_treatment': 'Remove nearby Eastern red cedar alternate hosts within 200m radius; apply wettable sulfur.',
        'chemical_treatment': 'Myclobutanil 10% WP (1 g/L) or Propiconazole 25% EC (1 ml/L).'
    },
    'Apple___healthy': {
        'common_name': 'Healthy Apple Foliage',
        'symptoms': 'Vibrant green canopy, uniform cuticle integrity, zero necrotic or chlorotic lesions.',
        'organic_treatment': 'Maintain balanced calcium and potassium foliar nutrition.',
        'chemical_treatment': 'None required. Continue standard seasonal orchard management.'
    },
    'Blueberry___healthy': {
        'common_name': 'Healthy Blueberry Foliage',
        'symptoms': 'Glossy dark green leaves, vigorous lateral shoot growth, no rust or anthracnose spots.',
        'organic_treatment': 'Maintain acidic soil pH (4.5 - 5.2) with elemental sulfur and pine needle mulch.',
        'chemical_treatment': 'None required. Continue standard vegetative fertigation.'
    },
    'Cherry___Powdery_mildew': {
        'common_name': 'Cherry Powdery Mildew (Podosphaera clandestina)',
        'symptoms': 'White powdery fungal patches on young leaves causing curling and distorted shoot tips.',
        'organic_treatment': 'Potassium bicarbonate (3 g/L) or Neem oil 1500 ppm (3 ml/L) foliar spray.',
        'chemical_treatment': 'Hexaconazole 5% SC (1 ml/L) or Tebuconazole 25.9% EC (1 ml/L).'
    },
    'Cherry___healthy': {
        'common_name': 'Healthy Cherry Foliage',
        'symptoms': 'Even green leaf coloration, intact leaf margins, vigorous terminal buds.',
        'organic_treatment': 'Copper hydroxide spray post-harvest to prevent winter bacterial canker.',
        'chemical_treatment': 'None required. Routine cultural maintenance.'
    },
    'Corn___Cercospora_leaf_spot': {
        'common_name': 'Corn Gray Leaf Spot (Cercospora zeae-maydis)',
        'symptoms': 'Long, narrow rectangular lesions restricted by leaf veins; lesions turn tan to gray.',
        'organic_treatment': 'Rotate crops with legumes or sunflower; deep tillage to bury crop residues.',
        'chemical_treatment': 'Pyraclostrobin 20% WG (1 g/L) or Azoxystrobin 18.2% + Difenoconazole 11.4% SC (1 ml/L).'
    },
    'Corn___Common_rust': {
        'common_name': 'Corn Common Rust (Puccinia sorghi)',
        'symptoms': 'Golden-brown to cinnamon-brown powdery pustules on both upper and lower leaf surfaces.',
        'organic_treatment': 'Plant rust-resistant hybrid varieties. Apply potassium silicate to strengthen cuticle barriers.',
        'chemical_treatment': 'Azoxystrobin 18.2% + Difenoconazole 11.4% SC (1 ml/L) or Mancozeb 75% WP (2.5 g/L).'
    },
    'Corn___Northern_Leaf_Blight': {
        'common_name': 'Corn Northern Leaf Blight (Exserohilum turcicum)',
        'symptoms': 'Large cigar-shaped elliptical grayish-green to tan lesions starting on lower leaves.',
        'organic_treatment': 'Resistant cultivars (Ht genes) and 2-year crop rotation away from corn.',
        'chemical_treatment': 'Propiconazole 25% EC (1 ml/L) or Chlorothalonil 75% WP (2 g/L).'
    },
    'Corn___healthy': {
        'common_name': 'Healthy Corn Canopy',
        'symptoms': 'Uniform dark green broad leaves with intact midrib and vigorous photosynthetic leaf area.',
        'organic_treatment': 'Side-dress with balanced nitrogen and zinc sulfate.',
        'chemical_treatment': 'None required. Standard nutrient management.'
    },
    'Grape___Black_rot': {
        'common_name': 'Grape Black Rot (Guignardia bidwellii)',
        'symptoms': 'Small reddish-brown circular spots on leaves with tiny black pycnidia dots inside.',
        'organic_treatment': 'Prune mummified fruit clusters and infected canes during dormancy; copper fungicide spray.',
        'chemical_treatment': 'Myclobutanil 10% WP (1 g/L) or Kresoxim-methyl 44.3% SC (0.7 ml/L).'
    },
    'Grape___Esca_(Black_Measles)': {
        'common_name': 'Grape Esca / Black Measles (Phaeomoniella chlamydospora)',
        'symptoms': '"Tiger-stripe" pattern of interveinal chlorosis and necrosis on mature vine leaves.',
        'organic_treatment': 'Paint winter pruning wounds with Trichoderma-based bio-protectant pastes.',
        'chemical_treatment': 'Pruning sanitation; application of Fosetyl-Al (2 g/L) systemic protection.'
    },
    'Grape___Leaf_blight': {
        'common_name': 'Grape Isariopsis Leaf Blight (Pseudocercospora cladosporioides)',
        'symptoms': 'Irregular brown spots with subtle yellow halos on older leaves leading to premature leaf drop.',
        'organic_treatment': 'Ensure canopy aeration through shoot thinning and lateral leaf removal.',
        'chemical_treatment': 'Mancozeb 75% WP (2.5 g/L) or Carbendazim 12% + Mancozeb 63% WP (2 g/L).'
    },
    'Grape___healthy': {
        'common_name': 'Healthy Grapevine Canopy',
        'symptoms': 'Robust palmate green leaves, uniform petiole angle, active tendril emergence.',
        'organic_treatment': 'Balanced potassium fertigation to support sugar translocation.',
        'chemical_treatment': 'None required. Continue standard vineyard training.'
    },
    'Orange___Haunglongbing_(Citrus_greening)': {
        'common_name': 'Citrus Greening / Huanglongbing (Candidatus Liberibacter asiaticus)',
        'symptoms': 'Asymmetric blotchy mottle chlorosis across leaf veins, zinc-like deficiency pattern, upright leaves.',
        'organic_treatment': 'Control Asian citrus psyllid vector with predatory lacewings and neem oil sprays. Eradicate infected trees.',
        'chemical_treatment': 'Imidacloprid 17.8% SL (0.5 ml/L) or Thiamethoxam 25% WG (0.3 g/L) for vector suppression.'
    },
    'Peach___Bacterial_spot': {
        'common_name': 'Peach Bacterial Spot (Xanthomonas arboricola pv. pruni)',
        'symptoms': 'Angular, water-soaked purple-brown lesions that drop out leaving a "shot-hole" appearance.',
        'organic_treatment': 'Copper hydroxide dormant and post-bloom micro-sprays.',
        'chemical_treatment': 'Oxytetracycline or Streptocycline (1 g/10 L) combined with Copper Oxychloride.'
    },
    'Peach___healthy': {
        'common_name': 'Healthy Peach Foliage',
        'symptoms': 'Lanceolate green leaves without chlorosis or shot-holes.',
        'organic_treatment': 'Dormant oil spray for overwintering mite control.',
        'chemical_treatment': 'None required. Standard stone-fruit schedule.'
    },
    'Pepper,_bell___Bacterial_spot': {
        'common_name': 'Bell Pepper Bacterial Spot (Xanthomonas euvesicatoria)',
        'symptoms': 'Small, circular to irregular water-soaked spots turning dark brown with yellow halos.',
        'organic_treatment': 'Hot water seed treatment at 50Â°C for 25 min; apply Pseudomonas fluorescens.',
        'chemical_treatment': 'Copper Oxychloride 50% WP (2.5 g/L) + Streptocycline (1 g/10 L).'
    },
    'Pepper,_bell___healthy': {
        'common_name': 'Healthy Bell Pepper Foliage',
        'symptoms': 'Deep green leaves with smooth margins and active floral buds.',
        'organic_treatment': 'Maintain adequate calcium and magnesium fertigation.',
        'chemical_treatment': 'None required. Routine cultural care.'
    },
    'Potato___Early_blight': {
        'common_name': 'Potato Early Blight (Alternaria solani)',
        'symptoms': 'Dark brown concentric target-like rings on leaflets leading to premature defoliation.',
        'organic_treatment': 'Foliar application of Pseudomonas fluorescens (5 g/L). Destroy volunteer potato plants.',
        'chemical_treatment': 'Propineb 70% WP (2.5 g/L) or Difenoconazole 25% EC (0.5 ml/L).'
    },
    'Potato___Late_blight': {
        'common_name': 'Potato Late Blight (Phytophthora infestans)',
        'symptoms': 'Rapidly rotting dark foliage with water-soaked edges and white mildew on undersides during high humidity.',
        'organic_treatment': 'Bordeaux mixture 1% preventative spray. Destroy infected haulms prior to harvesting tubers.',
        'chemical_treatment': 'Dimethomorph 50% WP (1 g/L) + Mancozeb (2 g/L) or Cymoxanil 8% + Mancozeb 64% WP (2 g/L).'
    },
    'Potato___healthy': {
        'common_name': 'Healthy Potato Foliage',
        'symptoms': 'Lush green compound leaves, firm turgor, robust haulm development.',
        'organic_treatment': 'Earthing-up and balanced potassium nutrition.',
        'chemical_treatment': 'None required. Standard tuber bulking management.'
    },
    'Raspberry___healthy': {
        'common_name': 'Healthy Raspberry Foliage',
        'symptoms': 'Compound leaves with serrated margins, clean undersides, vigorous primocane growth.',
        'organic_treatment': 'Trellising for canopy air circulation.',
        'chemical_treatment': 'None required. Standard cane management.'
    },
    'Soybean___healthy': {
        'common_name': 'Healthy Soybean Foliage',
        'symptoms': 'Trifoliate vibrant green leaves, absence of yellow mosaic virus or rust pustules.',
        'organic_treatment': 'Bradyrhizobium seed inoculation and preventative neem spray.',
        'chemical_treatment': 'None required. Standard legume protocol.'
    },
    'Squash___Powdery_mildew': {
        'common_name': 'Squash Powdery Mildew (Podosphaera xanthii)',
        'symptoms': 'Talcum powder-like white fungal colonies spreading over upper and lower leaf surfaces.',
        'organic_treatment': 'Baking soda (5 g/L) + horticultural oil spray or wettable sulfur (3 g/L).',
        'chemical_treatment': 'Penconazole 10% EC (0.5 ml/L) or Kresoxim-methyl 44.3% SC (0.8 ml/L).'
    },
    'Strawberry___Leaf_scorch': {
        'common_name': 'Strawberry Leaf Scorch (Diplocarpon earlianum)',
        'symptoms': 'Numerous small, irregular purple to dark brown spots coalescing into scorched leaf margins.',
        'organic_treatment': 'Remove dead leaves post-harvest; avoid overhead sprinkler watering.',
        'chemical_treatment': 'Captan 50% WP (2 g/L) or Pyraclostrobin + Boscalid (1 g/L).'
    },
    'Strawberry___healthy': {
        'common_name': 'Healthy Strawberry Foliage',
        'symptoms': 'Glossy trifoliate green leaves, crown without necrosis, vigorous stolons.',
        'organic_treatment': 'Straw mulching around crowns to elevate foliage from soil.',
        'chemical_treatment': 'None required. Routine berry care.'
    },
    'Tomato___Bacterial_spot': {
        'common_name': 'Tomato Bacterial Spot (Xanthomonas perforans)',
        'symptoms': 'Small, angular, greasy dark brown spots surrounded by distinct yellow chlorotic haloes.',
        'organic_treatment': 'Copper Oxychloride 50% WP (2.5 g/L) blended with Streptocycline (1 g/10 L water).',
        'chemical_treatment': 'Kasugamycin 3% SL (2 ml/L) or Copper Hydroxide (2 g/L) preventative sprays.'
    },
    'Tomato___Early_blight': {
        'common_name': 'Tomato Early Blight (Alternaria solani)',
        'symptoms': 'Concentric target-board rings on older foliage with prominent yellow chlorotic margins.',
        'organic_treatment': 'Foliar spray of Trichoderma harzianum or Bacillus subtilis (5g/L) + Neem oil (3 ml/L). Remove severely infected bottom foliage.',
        'chemical_treatment': 'Mancozeb 75% WP (2.5 g/L) or Chlorothalonil 75% WP (2 g/L) at first symptom appearance; alternate with Azoxystrobin 23% SC (1 ml/L).'
    },
    'Tomato___Late_blight': {
        'common_name': 'Tomato Late Blight (Phytophthora infestans)',
        'symptoms': 'Rapidly expanding water-soaked dark lesions on leaf tips/margins, with white fungal mildew on underside during high humidity.',
        'organic_treatment': 'Copper Hydroxide (2.5 g/L) preventative spray. Ensure proper plant spacing and eliminate overhead sprinkler wetting.',
        'chemical_treatment': 'Metalaxyl-M + Mancozeb (Ridomil Gold 2.5 g/L) or Cymoxanil + Mancozeb (2 g/L) within 24 hours of symptom onset.'
    },
    'Tomato___Leaf_Mold': {
        'common_name': 'Tomato Leaf Mold (Passalora fulva)',
        'symptoms': 'Pale green to yellow spots on upper surface; olive-green to brown velvety mold on lower surface.',
        'organic_treatment': 'Improve greenhouse ventilation, reduce relative humidity below 85%, space plants.',
        'chemical_treatment': 'Difenoconazole 25% EC (0.5 ml/L) or Mancozeb 75% WP (2 g/L).'
    },
    'Tomato___Septoria_leaf_spot': {
        'common_name': 'Tomato Septoria Leaf Spot (Septoria lycopersici)',
        'symptoms': 'Numerous small circular spots with grey-white centers and dark brown margins on lower canopy leaves.',
        'organic_treatment': 'Mulch around crop base to prevent soil splash; spray Copper sulphate neutral solution.',
        'chemical_treatment': 'Difenoconazole 25% EC (0.5 ml/L) or Carbendazim 50% WP (1 g/L).'
    },
    'Tomato___Spider_mites': {
        'common_name': 'Two-spotted Spider Mite Damage (Tetranychus urticae)',
        'symptoms': 'Fine yellow-white stippling on upper leaf surface with fine silk webbing on undersides.',
        'organic_treatment': 'Release predatory mites (Phytoseiulus persimilis); spray Neem oil 1500 ppm (4 ml/L).',
        'chemical_treatment': 'Spiromesifen 22.9% SC (1 ml/L) or Fenpyroximate 5% EC (1 ml/L).'
    },
    'Tomato___Target_Spot': {
        'common_name': 'Tomato Target Spot (Corynespora cassiicola)',
        'symptoms': 'Small brown pinpoint lesions expanding into circular lesions with light brown centers.',
        'organic_treatment': 'Remove crop debris; ensure wide row spacing for canopy airflow.',
        'chemical_treatment': 'Azoxystrobin 23% SC (1 ml/L) or Fluxapyroxad + Pyraclostrobin (0.6 ml/L).'
    },
    'Tomato___Tomato_Yellow_Leaf_Curl_Virus': {
        'common_name': 'Tomato Yellow Leaf Curl Virus (TYLCV)',
        'symptoms': 'Severe upward curling and cupping of leaflets with yellow margins, stunted bushy growth.',
        'organic_treatment': 'Install yellow sticky traps to manage Bemisia tabaci whitefly vector. Cover nursery beds with 40-mesh insect-proof netting.',
        'chemical_treatment': 'Thiamethoxam 25% WG (0.4 g/L) or Spiromesifen 22.9% SC (1 ml/L) for vector control.'
    },
    'Tomato___Tomato_mosaic_virus': {
        'common_name': 'Tomato Mosaic Virus (ToMV)',
        'symptoms': 'Mottled dark green and light green mosaic on leaves, blistering, and fern-leaf distortion.',
        'organic_treatment': 'Wash hands and tools with 10% trisodium phosphate (TSP); rogue and destroy infected plants.',
        'chemical_treatment': 'No curative chemical. Disinfect pruning shears; control aphid/chewing insect vectors.'
    },
    'Tomato___healthy': {
        'common_name': 'Healthy Tomato Foliage',
        'symptoms': 'Vibrant green canopy, uniform leaf turgor, no observable chlorosis or pathogen lesions.',
        'organic_treatment': 'Maintain balanced micronutrient fertigation and preventative Trichoderma soil drench.',
        'chemical_treatment': 'None required. Continue standard vegetative fertigation protocol.'
    },
    # ---- v6: Indian field crops -------------------------------------------------------------
    'Chilli___Cercospora_leaf_spot': {
        'common_name': 'Chilli Cercospora Leaf Spot (Cercospora capsici)',
        'symptoms': 'Round spots with a pale grey centre and dark brown margin ("frog-eye"); heavily spotted leaves yellow and drop.',
        'organic_treatment': 'Pick and destroy spotted leaves, avoid overhead irrigation, keep wider spacing; neem oil 1500 ppm (3 ml/L) as a protectant.',
        'chemical_treatment': 'Mancozeb 75% WP (2.5 g/L) or Chlorothalonil 75% WP (2 g/L); repeat after 10-15 days if spots keep spreading.'
    },
    'Chilli___healthy': {
        'common_name': 'Healthy Chilli Foliage',
        'symptoms': 'Uniform green leaves without spots, curling or mosaic.',
        'organic_treatment': 'Continue balanced nutrition and scout weekly for thrips, mites and leaf curl.',
        'chemical_treatment': 'None required.'
    },
    'Chilli___Mites_and_thrips_damage': {
        'common_name': 'Chilli Leaf Curl from Mites / Thrips ("Murda" complex)',
        'symptoms': 'Yellow mite: leaves curl downward, become narrow, thick and crinkled. Thrips: leaves curl upward with silvery streaks on the underside. Growth tips stop growing.',
        'organic_treatment': 'Remove badly curled shoots, put up blue sticky traps (thrips), spray neem oil 1500 ppm (3 ml/L) or NSKE 5% at 10-day intervals.',
        'chemical_treatment': 'Mites: Spiromesifen 22.9% SC (1 ml/L) or wettable sulphur 80% WP (3 g/L). Thrips: Fipronil 5% SC (1.5-2 ml/L) or Spinetoram 11.7% SC (0.9 ml/L). Rotate products.'
    },
    'Chilli___Nutrient_deficiency': {
        'common_name': 'Chilli Nutrient Deficiency',
        'symptoms': 'General yellowing of older leaves (nitrogen), yellow between green veins (magnesium / iron / zinc), or small pale new leaves; no spots or insects.',
        'organic_treatment': 'Get a soil test; add well-rotted FYM or vermicompost and keep soil moisture even.',
        'chemical_treatment': 'Foliar NPK 19:19:19 (5 g/L); for yellowing between veins on older leaves magnesium sulphate (10 g/L); a micronutrient mixture (Zn, Fe, B) as per label.'
    },
    'Chilli___Powdery_mildew': {
        'common_name': 'Chilli Powdery Mildew (Leveillula taurica)',
        'symptoms': 'White powdery growth on the lower leaf surface with yellow patches on the upper side; affected leaves drop early.',
        'organic_treatment': 'Wettable sulphur 80% WP (2.5 g/L) or neem oil 1500 ppm (3 ml/L); avoid dense planting.',
        'chemical_treatment': 'Hexaconazole 5% SC (2 ml/L) or Azoxystrobin 23% SC (1 ml/L) at first symptoms; repeat after 15 days if spreading.'
    },
    'Cotton___Alternaria_leaf_spot': {
        'common_name': 'Cotton Alternaria Leaf Spot (Alternaria macrospora)',
        'symptoms': 'Small brown spots that grow into irregular lesions with concentric rings, often on older lower leaves; severe cases cause leaf drop.',
        'organic_treatment': 'Remove crop debris, avoid potassium deficiency (apply recommended K), and avoid dense canopy.',
        'chemical_treatment': 'Mancozeb 75% WP (2.5 g/L) or Propiconazole 25% EC (1 ml/L) at first symptoms; repeat after 15 days if needed.'
    },
    'Cotton___Bacterial_blight': {
        'common_name': 'Cotton Bacterial Blight / Angular Leaf Spot (Xanthomonas citri pv. malvacearum)',
        'symptoms': 'Angular, water-soaked spots bounded by veins that turn brown-black; vein blight and black streaks on stems ("black arm").',
        'organic_treatment': 'Sow acid-delinted, disease-free seed of tolerant varieties; remove and burn infected plant debris; avoid overhead irrigation.',
        'chemical_treatment': 'Copper oxychloride 50% WP (2.5-3 g/L) at first symptoms, repeat after 15 days. (Streptomycin/tetracycline sprays are no longer permitted for crops in India.)'
    },
    'Cotton___Fusarium_wilt': {
        'common_name': 'Cotton Fusarium Wilt (Fusarium oxysporum f. sp. vasinfectum)',
        'symptoms': 'Yellowing and wilting starting from lower leaves, plants stunted; cut stem shows brown streaks in the inner wood.',
        'organic_treatment': 'Soil-borne: grow resistant varieties, rotate with cereals for 2-3 years, apply Trichoderma viride (2.5 kg/ha mixed with 50 kg FYM) before sowing; uproot and destroy wilted plants.',
        'chemical_treatment': 'No spray cures it. Seed treatment with Carbendazim 50% WP (2 g/kg seed); spot drench Carbendazim 50% WP (1 g/L) around plants next to affected ones.'
    },
    'Cotton___Verticillium_wilt': {
        'common_name': 'Cotton Verticillium Wilt (Verticillium dahliae)',
        'symptoms': 'Yellow patches between veins ("tiger stripe") that turn brown, leaf drop; light-brown discolouration inside the stem; worse in cool weather.',
        'organic_treatment': 'Soil-borne: rotate with non-host cereals, use tolerant varieties, avoid excess nitrogen and over-irrigation, destroy infected stalks after harvest.',
        'chemical_treatment': 'No spray cures it. Carbendazim 50% WP seed treatment (2 g/kg seed) reduces early infection; focus on rotation and resistant varieties.'
    },
    'Cotton___healthy': {
        'common_name': 'Healthy Cotton Foliage',
        'symptoms': 'Green, fully expanded leaves without spots, reddening, curling or wilting.',
        'organic_treatment': 'Continue balanced NPK, scout weekly for sucking pests (jassids, whitefly) and pink bollworm.',
        'chemical_treatment': 'None required.'
    },
    'Rice___Blast': {
        'common_name': 'Rice Blast (Magnaporthe oryzae)',
        'symptoms': 'Spindle (eye) shaped spots with grey-white centre and brown margin on leaves; neck blast turns the panicle neck black and grains stay empty.',
        'organic_treatment': 'Avoid excess nitrogen (split doses), treat seed and spray Pseudomonas fluorescens (10 g/L); grow resistant varieties.',
        'chemical_treatment': 'Tricyclazole 75% WP (0.6 g/L) or Isoprothiolane 40% EC (1.5 ml/L) or Azoxystrobin 23% SC (1 ml/L); spray at first leaf spots and again at panicle emergence.'
    },
    'Rice___Brown_spot': {
        'common_name': 'Rice Brown Spot (Bipolaris oryzae)',
        'symptoms': 'Oval brown spots with grey centre and yellow halo scattered over the leaf; common in nutrient-poor or water-stressed fields.',
        'organic_treatment': 'Correct soil nutrition (especially potassium and silicon), use healthy seed; seed treatment with Trichoderma or Pseudomonas fluorescens (10 g/kg).',
        'chemical_treatment': 'Mancozeb 75% WP (2.5 g/L) or Propiconazole 25% EC (1 ml/L); repeat after 15 days if spreading.'
    },
    'Rice___healthy': {
        'common_name': 'Healthy Rice Foliage',
        'symptoms': 'Green leaves without spots, streaks or drying tips.',
        'organic_treatment': 'Keep balanced split nitrogen and good water management; scout for stem borer and planthoppers.',
        'chemical_treatment': 'None required.'
    },
    'Wheat___Brown_rust': {
        'common_name': 'Wheat Brown (Leaf) Rust (Puccinia triticina)',
        'symptoms': 'Small round orange-brown pustules scattered (not in stripes) on the upper leaf surface; rub off as rusty powder.',
        'organic_treatment': 'Grow rust-resistant varieties recommended for your zone, sow on time, avoid excess nitrogen.',
        'chemical_treatment': 'Propiconazole 25% EC (1 ml/L) or Tebuconazole 25.9% EC (1 ml/L) at first pustules; repeat after 15 days if needed.'
    },
    'Wheat___Yellow_rust': {
        'common_name': 'Wheat Yellow (Stripe) Rust (Puccinia striiformis)',
        'symptoms': 'Yellow powdery pustules arranged in stripes along the veins; favoured by cool, humid weather (north India, Jan-Feb).',
        'organic_treatment': 'Grow resistant varieties, sow on time, monitor fields closely during cool humid spells.',
        'chemical_treatment': 'Propiconazole 25% EC (1 ml/L, about 200 ml in 200 L water per acre) at first stripes; repeat after 15 days if needed.'
    },
    'Wheat___healthy': {
        'common_name': 'Healthy Wheat Foliage',
        'symptoms': 'Green leaves without pustules, stripes or blotches.',
        'organic_treatment': 'Continue timely irrigation and nitrogen top-dressing; scout for rust and aphids in cool weather.',
        'chemical_treatment': 'None required.'
    }
}




def load_image(image_bytes: bytes) -> Image.Image:
    image = Image.open(io.BytesIO(image_bytes))
    image = ImageOps.exif_transpose(image).convert('RGB')
    if max(image.size) > MAX_SIDE:
        image.thumbnail((MAX_SIDE, MAX_SIDE))
    return image


def validate_foliage(image: Image.Image):
    """Cheap gate that rejects images with too little plant-coloured content."""
    width, height = image.size
    # Area, not each side: rice/wheat leaves are often long thin strips (e.g. 594x72).
    if min(width, height) < 32 or width * height < 80 * 80:
        return False, 'Image resolution too low. Please use a larger, closer photo of the leaf.'

    img_np = np.asarray(image, dtype=np.float32)
    # Brightness variation: np.var over RGB together counted a plain coloured wall as 'varied'.
    if float(np.var(np.asarray(image.convert('L'), dtype=np.float32))) < 28.0:
        return False, 'Image lacks contrast or is blank/monochrome.'

    r, g, b = img_np[:, :, 0], img_np[:, :, 1], img_np[:, :, 2]
    foliage_ratio = float(np.mean((2.0 * g - r - b) > 6.0))
    hsv = np.asarray(image.convert('HSV'))
    hue, sat = hsv[:, :, 0], hsv[:, :, 1]
    plant_ratio = float(np.mean((hue >= 20) & (hue <= 125) & (sat > 30)))
    # Low on purpose: a thin rice/wheat leaf against the sky covers only ~4% of the frame.
    # Unclear photos that pass are still stopped by the model's confidence threshold.
    if plant_ratio < 0.03 and foliage_ratio < 0.06:
        return False, 'Very little plant foliage detected. Please upload a close-up photo of a single affected leaf.'
    return True, 'Foliage detected'


def estimate_lesion_area(image: Image.Image):
    """Colour-segmentation estimate of discoloured leaf area (heuristic, not a measurement)."""
    small = image.copy()
    small.thumbnail((384, 384))
    rgb = np.asarray(small, dtype=np.float32)
    hsv = np.asarray(small.convert('HSV'))
    h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    exg = 2.0 * rgb[:, :, 1] - rgb[:, :, 0] - rgb[:, :, 2]
    leaf = (exg > 4.0) | ((h >= 10) & (h <= 118) & (s > 20) & (v > 20))
    healthy = leaf & (h >= 35) & (h <= 98) & (s > 25) & (v > 25)
    lesion = leaf & ~healthy & (((h >= 8) & (h < 35) & (s > 30)) | ((v < 60) & (s < 175)))
    total = int(healthy.sum() + lesion.sum())
    if total < 80:
        return 0.0
    return float(round(lesion.sum() / total * 100.0, 1))


def severity_from_area(pct: float) -> str:
    if pct < 5:
        return 'Low'
    if pct < 15:
        return 'Mild'
    if pct < 32:
        return 'Moderate'
    if pct < 55:
        return 'Severe'
    return 'Critical'


class DiseaseDetectorService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.meta_path = os.path.join(base_dir, 'models', 'disease_model_meta.json')
        self.weights_path = os.path.join(base_dir, 'models', 'disease_efficientnet_b0.pt')
        self.meta = {}
        self.classes = list(DISEASE_CLASSES)
        self.temperature = 1.0
        self.model = None      # PyTorch fallback
        self.runtime = None    # ONNX runtime (preferred)
        self.transform = None
        self.load_error = None
        self.load_model()

    @property
    def is_ready(self) -> bool:
        return self.runtime is not None or self.model is not None

    def load_model(self):
        try:
            if os.path.exists(self.meta_path):
                with open(self.meta_path, 'r') as f:
                    self.meta = json.load(f)
            if not self.meta.get('trained'):
                self.load_error = 'No trained disease model is installed (run app/train/train_disease_classifier.py).'
                print(f'[DiseaseDetector] {self.load_error}')
                return
            if not os.path.exists(self.weights_path):
                self.load_error = f'Weights file missing: {self.weights_path}'
                print(f'[DiseaseDetector] {self.load_error}')
                return

            self.classes = self.meta.get('class_order', DISEASE_CLASSES)
            self.temperature = float(self.meta.get('softmax_temperature', 1.0))
            self.runtime = get_runtime()
            if self.runtime is not None:
                print(f'[DiseaseDetector] Loaded trained classifier via ONNX ({len(self.classes)} classes, T={self.temperature}).')
                return

            import torch
            import torch.nn as nn
            import torchvision.models as models
            from torchvision import transforms
            self.transform = transforms.Compose([
                transforms.Resize(256),
                transforms.CenterCrop(224),
                transforms.ToTensor(),
                transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
            ])
            model = getattr(models, self.meta.get('backbone_arch', 'efficientnet_b0'))(weights=None)
            in_features = model.classifier[1].in_features
            model.classifier = nn.Sequential(nn.Dropout(p=0.25, inplace=True), nn.Linear(in_features, len(self.classes)))
            state = torch.load(self.weights_path, map_location='cpu', weights_only=True)
            model.load_state_dict(state)
            model.eval()
            self.model = model
            print(f'[DiseaseDetector] Loaded trained classifier via PyTorch ({len(self.classes)} classes, T={self.temperature}).')
        except Exception as e:  # keep the service up; report unavailability per request
            self.model = None
            self.runtime = None
            self.load_error = f'Failed to load disease model: {e}'
            print(f'[DiseaseDetector] {self.load_error}')

    def probabilities(self, image) -> np.ndarray:
        if self.runtime is not None:
            return softmax(self.runtime.run(image)['disease_logits'], self.temperature)
        import torch
        with torch.no_grad():
            logits = self.model(self.transform(image).unsqueeze(0))
            return torch.softmax(logits / self.temperature, dim=-1).squeeze(0).numpy()

    def restrict_to_crop(self, probs: np.ndarray, crop):
        """Renormalises the probabilities over the classes of the crop the farmer says this is.

        On PlantDoc field photos about 40% of the model's mistakes name the wrong crop, so
        knowing the crop removes most of them. Returns (probs, crop_info)."""
        if not crop:
            return probs, None
        prefix = resolve_crop(crop)
        if prefix is None:
            return probs, {'requested': str(crop)[:60], 'applied': False,
                           'note': 'This crop is not covered by the disease model, so all crops were considered.'}
        mask = np.array([crop_of(c) == prefix for c in self.classes])
        mass = float(probs[mask].sum())
        out = np.where(mask, probs, 0.0)
        out = (out / out.sum()).astype(np.float32) if out.sum() > 0 else probs
        info = {'requested': str(crop)[:60], 'applied': True, 'crop': prefix.replace(',_', ' ').replace('_', ' '),
                'model_probability_for_crop': round(mass, 4)}
        crops = {}
        for c, p in zip(self.classes, probs):
            crops[crop_of(c)] = crops.get(crop_of(c), 0.0) + float(p)
        likely, likely_p = max(crops.items(), key=lambda kv: kv[1])
        if likely != prefix and mass < 0.15 and likely_p > 0.6:
            info['looks_like'] = likely.replace(',_', ' ').replace('_', ' ')
            info['note'] = (f'The photo looks more like a {info["looks_like"].lower()} leaf. '
                            'If the crop chosen is wrong, scan again with the right crop.')
        return out, info

    def detect(self, image_bytes: bytes, crop=None):
        if not self.is_ready:
            return {'status': 'MODEL_UNAVAILABLE', 'error': self.load_error or 'Disease model not loaded.'}

        try:
            image = load_image(image_bytes)
        except Exception as e:
            return {'status': 'UNSUPPORTED_INPUT', 'is_valid_leaf': False, 'confidence': 0.0,
                    'error': f'Could not read image: {e}', 'imageValidation': 'Unreadable image file'}

        ok, msg = validate_foliage(image)
        if not ok:
            return {'status': 'UNSUPPORTED_INPUT', 'is_valid_leaf': False, 'confidence': 0.0,
                    'error': msg, 'imageValidation': msg}

        probs, crop_info = self.restrict_to_crop(self.probabilities(image), crop)

        order = np.argsort(probs)[::-1][:3]
        top_candidates = [{
            'class_name': self.classes[i],
            'probability': round(float(probs[i]), 4),
            'common_name': PATHOLOGY_KNOWLEDGE_BASE.get(self.classes[i], {}).get('common_name', self.classes[i]),
        } for i in order]
        predicted = self.classes[int(order[0])]
        confidence = round(float(probs[int(order[0])]), 4)
        lesion_pct = estimate_lesion_area(image)
        metrics = self.meta.get('evaluation_metrics', {})
        base = {
            'is_valid_leaf': True,
            'imageValidation': msg,
            'confidence': confidence,
            'confidence_score': confidence,
            'top_candidates': top_candidates,
            'estimated_lesion_area_pct': lesion_pct,
            'lesion_area_method': 'colour segmentation estimate (heuristic)',
            'modelVersion': self.meta.get('version', 'unknown'),
            'modelArchitecture': self.meta.get('architecture'),
            'model_test_accuracy': metrics.get('test_accuracy'),
            'model_field_accuracy': metrics.get('field_test_accuracy'),
            'model_field_accuracy_crop_known': metrics.get('field_test_accuracy_crop_known'),
            'model_limitations': self.meta.get('limitations'),
            'crop_hint': crop_info,
        }

        if confidence < CONFIDENCE_THRESHOLD:
            return {
                **base,
                'status': 'LOW_CONFIDENCE',
                'error': (f'The model is not confident about this image (top match {confidence:.0%}). '
                          'Use a close, well-lit photo of a single affected leaf, or consult your local KVK.'),
            }

        info = PATHOLOGY_KNOWLEDGE_BASE.get(predicted, {})
        healthy = 'healthy' in predicted.lower()
        severity = 'Healthy' if healthy else severity_from_area(lesion_pct)
        organic = info.get('organic_treatment')
        chemical = info.get('chemical_treatment')
        return {
            **base,
            'status': 'ANALYSIS_COMPLETE',
            'detected_disease': predicted,
            'predicted_disease': predicted,
            'is_healthy': healthy,
            'common_name': info.get('common_name', predicted),
            'severity_level': severity,
            'severity': severity,
            'affected_area_pct': lesion_pct,
            'symptoms_observed': info.get('symptoms'),
            'treatment_recommendations': None if healthy else {'organic': organic, 'chemical': chemical},
            'cultural_controls': [],
            'biological_controls': [] if healthy or not organic else [organic],
            'chemical_treatments': [] if healthy or not chemical else [chemical],
            'ipm_prescriptions': None if healthy else {'organic': organic, 'chemical': chemical},
        }


disease_detector_service = DiseaseDetectorService()
disease_detector = disease_detector_service
