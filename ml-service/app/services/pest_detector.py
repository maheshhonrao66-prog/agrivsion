"""
AgriVision insect-pest identification service.

There is currently no trained pest detection model in this repository. Earlier versions
returned bounding boxes produced by edge/colour heuristics with fixed confidence values,
which produced false pest counts (e.g. "pests" found in random noise) and therefore
unjustified insecticide advice. This service now reports MODEL_UNAVAILABLE until a real,
evaluated model is installed.

To enable it, train a detector/classifier on a labelled pest dataset (e.g. IP102), save it
under app/models/, and set "trained": true with real evaluation metrics in
app/models/pest_model_meta.json. The ICAR IPM taxonomy below is used for advice once a
pest has been identified (by the model or by the farmer).
"""

import json
import os
PEST_TAXONOMY = {
    'Aphid': {
        'scientific_name': 'Aphis gossypii / Myzus persicae',
        'etl_threshold': '10-15 aphids per leaf (Kharif/Rabi benchmark)',
        'damage_type': 'Sap-sucking causing leaf crinkling, stunting, and honeydew sooty mold growth.',
        'organic_treatment': 'Neem Seed Kernel Extract (NSKE 5%) or 1500 ppm Azadirachtin (3 ml/L). Release Chrysoperla carnea predators (20,000/acre).',
        'chemical_treatment': 'Imidacloprid 17.8% SL (0.3 ml/L) or Acetamiprid 20% SP (0.2 g/L) only if above ETL.'
    },
    'Whitefly': {
        'scientific_name': 'Bemisia tabaci',
        'etl_threshold': '5-8 adults per leaf',
        'damage_type': 'Vector of Leaf Curl and Yellow Mosaic Viruses; severe chlorosis and vigor loss.',
        'organic_treatment': 'Install yellow sticky traps (15-20 traps/acre) at canopy height. Spray Verticillium lecanii (5 g/L).',
        'chemical_treatment': 'Diafenthiuron 50% WP (1.2 g/L) or Spiromesifen 22.9% SC (1 ml/L).'
    },
    'Armyworm': {
        'scientific_name': 'Spodoptera frugiperda / Spodoptera litura',
        'etl_threshold': '1 egg mass or 2 larvae per plant',
        'damage_type': 'Aggressive foliage skeletonization, whorl feeding, and defoliation.',
        'organic_treatment': 'Pheromone traps (5 traps/acre). Spray Bacillus thuringiensis (Bt var. kurstaki 2 g/L) or Beauveria bassiana.',
        'chemical_treatment': 'Chlorantraniliprole 18.5% SC (0.4 ml/L) or Emamectin Benzoate 5% SG (0.4 g/L).'
    },
    'Bollworm': {
        'scientific_name': 'Helicoverpa armigera',
        'etl_threshold': '1 larva per 5 plants or 5-10% flared squares/fruits',
        'damage_type': 'Bores into flower buds, bolls, and tomato fruits leaving circular entrance holes.',
        'organic_treatment': 'Release Trichogramma chilonis egg parasitoids (50,000/acre). Spray HaNPV 250 LE/acre with jaggery.',
        'chemical_treatment': 'Flubendiamide 39.35% SC (0.3 ml/L) or Indoxacarb 14.5% SC (0.75 ml/L).'
    },
    'Fruit Borer': {
        'scientific_name': 'Leucinodes orbonalis / Helicoverpa armigera',
        'etl_threshold': '5% fruit infestation at harvest stage',
        'damage_type': 'Internal tunneling inside fruits and shoots with frass clogging entrance holes.',
        'organic_treatment': 'Clip and destroy wilted shoot tips weekly. Install Leucinodes pheromone lures (12/acre).',
        'chemical_treatment': 'Spinosad 45% SC (0.4 ml/L) or Chlorantraniliprole 18.5% SC (0.5 ml/L).'
    },
    'Leafhopper': {
        'scientific_name': 'Amrasca biguttula biguttula',
        'etl_threshold': '2-3 nymphs/adults per leaf',
        'damage_type': 'Hopperburn: downward yellowing and marginal necrosis progressing inward.',
        'organic_treatment': 'Spray 5% neem oil emulsion. Conserve predatory spiders and mirid bugs.',
        'chemical_treatment': 'Thiamethoxam 25% WG (0.3 g/L) or Dinotefuran 20% SG (0.4 g/L).'
    },
    'Stem Borer': {
        'scientific_name': 'Scirpophaga incertulas / Chilo partellus',
        'etl_threshold': '5% dead hearts at vegetative stage or 2% white ears at flowering',
        'damage_type': 'Internal stem tunneling causing "dead hearts" in seedlings and "white ears" at panicle emergence.',
        'organic_treatment': 'Release Trichogramma japonicum (40,000/acre). Clip seedling leaf tips prior to transplanting.',
        'chemical_treatment': 'Cartap Hydrochloride 4% G (10 kg/acre) or Fipronil 0.3% G (10 kg/acre) in standing water.'
    },
    'Thrips': {
        'scientific_name': 'Scirtothrips dorsalis',
        'etl_threshold': '5 thrips per leaf',
        'damage_type': 'Upward curling of leaves and silvery crinkled patches on foliage.',
        'organic_treatment': 'Install blue sticky traps (15 traps/acre). Spray Neem oil 1500 ppm (5 ml/L).',
        'chemical_treatment': 'Fipronil 5% SC (1.5 ml/L) or Spinetoram 11.7% SC (0.8 ml/L).'
    },
    'Spider Mite': {
        'scientific_name': 'Tetranychus urticae',
        'etl_threshold': '10 mites per leaf square inch',
        'damage_type': 'Dense silken webbing on leaf undersides with yellow speckling.',
        'organic_treatment': 'Release predatory mites (Neoseiulus californicus). Spray wettable sulfur (3 g/L).',
        'chemical_treatment': 'Spiromesifen 22.9% SC (1 ml/L) or Propargite 57% EC (2 ml/L).'
    },
    'Grasshopper': {
        'scientific_name': 'Hieroglyphus banian / Oxya nitidula',
        'etl_threshold': '1-2 grasshoppers per square meter',
        'damage_type': 'Irregular serrated margin chewing along leaves, severe defoliation.',
        'organic_treatment': 'Dig field bunds in summer to destroy egg pods. Apply Metarhizium acridum.',
        'chemical_treatment': 'Malathion 50% EC (2 ml/L) or Chlorpyrifos 20% EC (2.5 ml/L).'
    },
    'Cutworm': {
        'scientific_name': 'Agrotis ipsilon',
        'etl_threshold': '2 cut plants per meter row length',
        'damage_type': 'Nocturnal seedling severed cleanly at ground level.',
        'organic_treatment': 'Poison baiting (Rice bran 10 kg + Jaggery 1 kg + Carbaryl 100g scattered at dusk).',
        'chemical_treatment': 'Soil drench around stems with Chlorpyrifos 20% EC (2.5 ml/L).'
    },
    'Mealybug': {
        'scientific_name': 'Phenacoccus solenopsis',
        'etl_threshold': 'White wax clusters on terminal shoots',
        'damage_type': 'Cottony waxy colonies draining sap; severe sooty mold coating leaves.',
        'organic_treatment': 'Release Cryptolaemus montrouzieri ladybird beetles (1,000/acre). Spray soap solution (10 g/L).',
        'chemical_treatment': 'Buprofezin 25% SC (1.5 ml/L) or Profenofos 50% EC (2 ml/L).'
    }
}

PEST_CLASSES = list(PEST_TAXONOMY.keys())


class PestDetectorService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.meta_path = os.path.join(base_dir, 'models', 'pest_model_meta.json')
        self.classes = PEST_CLASSES
        self.meta = {}
        if os.path.exists(self.meta_path):
            with open(self.meta_path, 'r') as f:
                self.meta = json.load(f)

    @property
    def is_ready(self) -> bool:
        return False

    def detect(self, image_bytes: bytes):
        return {
            'status': 'MODEL_UNAVAILABLE',
            'error': ('Automatic pest identification is not available yet: no trained pest model is installed. '
                      'You can still look up IPM guidance for a pest you have identified.'),
        }

    def guidance(self, pest_name: str):
        info = PEST_TAXONOMY.get(pest_name)
        if not info:
            return None
        return {'pest': pest_name, **info}


pest_detector_service = PestDetectorService()