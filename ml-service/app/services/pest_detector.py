"""
AgriVision insect-pest identification service.

Model: the ImageNet EfficientNet-B0 backbone (shared with the disease model, which keeps it
frozen) + a classification head trained on IP102 (102 crop-pest species) and a
"no insect visible" class (app/train/train_pest_classifier.py). Species probabilities are
summed into IPM management groups; an identification is only given when the group
confidence reaches the threshold chosen on the validation split. Below it, the top
candidates are returned without any spray advice.

The model identifies what is in the photo. It cannot count insects or measure infestation,
so economic-threshold (ETL) decisions remain with the farmer's own field scouting.
"""

import json
import os

import numpy as np

from app.services.pest_classes import NO_PEST_CLASS, SPECIES_DISPLAY, SPECIES_GROUP
from app.services.vision_runtime import get_runtime, softmax

# The pest head runs inside the shared ONNX vision graph; PyTorch is only a fallback.

CHEMICAL_NOTE = ('Spray only when your field count is above the economic threshold. Use a product registered '
                 '(CIB&RC) for this pest on your crop and follow the label dose and pre-harvest interval; '
                 'confirm with your local KVK or agriculture officer.')

PEST_TAXONOMY = {
    'Aphid': {
        'scientific_name': 'Aphididae (e.g. Aphis gossypii, Myzus persicae)',
        'etl_threshold': '10-15 aphids per leaf (Kharif/Rabi benchmark)',
        'damage_type': 'Sap-sucking causing leaf crinkling, stunting, and honeydew sooty mold growth.',
        'organic_treatment': 'Neem Seed Kernel Extract (NSKE 5%) or 1500 ppm Azadirachtin (3 ml/L). Release Chrysoperla carnea predators (20,000/acre).',
        'chemical_treatment': 'Imidacloprid 17.8% SL (0.3 ml/L) or Acetamiprid 20% SP (0.2 g/L) only if above ETL.'
    },
    'Whitefly': {
        'scientific_name': 'Aleyrodidae (e.g. Bemisia tabaci, Trialeurodes vaporariorum)',
        'etl_threshold': '5-8 adults per leaf',
        'damage_type': 'Vector of Leaf Curl and Yellow Mosaic Viruses; severe chlorosis and vigor loss.',
        'organic_treatment': 'Install yellow sticky traps (15-20 traps/acre) at canopy height. Spray Verticillium lecanii (5 g/L).',
        'chemical_treatment': 'Diafenthiuron 50% WP (1.2 g/L) or Spiromesifen 22.9% SC (1 ml/L).'
    },
    'Armyworm': {
        'scientific_name': 'Spodoptera / Mythimna spp.',
        'etl_threshold': '1 egg mass or 2 larvae per plant',
        'damage_type': 'Aggressive foliage skeletonization, whorl feeding, and defoliation.',
        'organic_treatment': 'Pheromone traps (5 traps/acre). Spray Bacillus thuringiensis (Bt var. kurstaki 2 g/L) or Beauveria bassiana.',
        'chemical_treatment': 'Chlorantraniliprole 18.5% SC (0.4 ml/L) or Emamectin Benzoate 5% SG (0.4 g/L).'
    },
    'Bollworm': {
        'scientific_name': 'Helicoverpa / Heliothis spp.',
        'etl_threshold': '1 larva per 5 plants or 5-10% flared squares/fruits',
        'damage_type': 'Bores into flower buds, bolls, and fruits leaving circular entrance holes.',
        'organic_treatment': 'Release Trichogramma chilonis egg parasitoids (50,000/acre). Spray HaNPV 250 LE/acre with jaggery.',
        'chemical_treatment': 'Flubendiamide 39.35% SC (0.3 ml/L) or Indoxacarb 14.5% SC (0.75 ml/L).'
    },
    'Fruit Borer': {
        'scientific_name': 'Conogethes / Leucinodes spp.',
        'etl_threshold': '5% fruit infestation',
        'damage_type': 'Internal tunneling inside fruits and shoots with frass clogging entrance holes.',
        'organic_treatment': 'Collect and destroy bored fruits and wilted shoot tips weekly. Install pheromone lures (12/acre).',
        'chemical_treatment': 'Spinosad 45% SC (0.4 ml/L) or Chlorantraniliprole 18.5% SC (0.5 ml/L).'
    },
    'Leafhopper': {
        'scientific_name': 'Cicadellidae (e.g. Amrasca, Nephotettix, mango hoppers)',
        'etl_threshold': '2-3 nymphs/adults per leaf (cotton/okra); follow crop-specific thresholds',
        'damage_type': 'Hopperburn: downward yellowing and marginal necrosis progressing inward; some species transmit viruses.',
        'organic_treatment': 'Spray 5% neem oil emulsion. Conserve predatory spiders and mirid bugs.',
        'chemical_treatment': 'Thiamethoxam 25% WG (0.3 g/L) or Dinotefuran 20% SG (0.4 g/L).'
    },
    'Stem Borer': {
        'scientific_name': 'Stem / shoot / trunk borers (e.g. Scirpophaga, Chilo, Chlumetia, longhorn beetles)',
        'etl_threshold': 'Rice: 5% dead hearts at vegetative stage or 2% white ears at flowering',
        'damage_type': 'Internal stem tunneling causing "dead hearts", "white ears", shoot wilting or bore holes with frass in trunks.',
        'organic_treatment': 'Release Trichogramma japonicum (40,000/acre) in rice; clip seedling leaf tips before transplanting; cut and destroy infested shoots; plug trunk holes after cleaning.',
        'chemical_treatment': 'Rice: Cartap Hydrochloride 4% G (10 kg/acre) or Fipronil 0.3% G (10 kg/acre) in standing water. Fruit trees: consult KVK.'
    },
    'Thrips': {
        'scientific_name': 'Thysanoptera (e.g. Scirtothrips dorsalis, Thrips spp.)',
        'etl_threshold': '5 thrips per leaf',
        'damage_type': 'Upward curling of leaves and silvery crinkled patches on foliage.',
        'organic_treatment': 'Install blue sticky traps (15 traps/acre). Spray Neem oil 1500 ppm (5 ml/L).',
        'chemical_treatment': 'Fipronil 5% SC (1.5 ml/L) or Spinetoram 11.7% SC (0.8 ml/L).'
    },
    'Mite': {
        'scientific_name': 'Acari (spider mites, broad mite, rust/gall mites)',
        'etl_threshold': 'Spider mites: about 10 mites per square inch of leaf',
        'damage_type': 'Yellow speckling, bronzing or curling of leaves; spider mites leave fine webbing on leaf undersides.',
        'organic_treatment': 'Release predatory mites (Neoseiulus californicus). Spray wettable sulfur (3 g/L) where the crop tolerates it; avoid water stress and dusty conditions.',
        'chemical_treatment': 'Use an acaricide (insecticides do not control mites), e.g. Spiromesifen 22.9% SC (1 ml/L) or Propargite 57% EC (2 ml/L).'
    },
    'Grasshopper': {
        'scientific_name': 'Acrididae / Locustoidea',
        'etl_threshold': '1-2 grasshoppers per square meter',
        'damage_type': 'Irregular serrated margin chewing along leaves, severe defoliation.',
        'organic_treatment': 'Dig field bunds in summer to destroy egg pods. Apply Metarhizium acridum.',
        'chemical_treatment': 'Malathion 50% EC (2 ml/L). Report swarms (locusts) to the agriculture department immediately.'
    },
    'Cutworm': {
        'scientific_name': 'Agrotis spp.',
        'etl_threshold': '2 cut plants per meter row length',
        'damage_type': 'Seedlings cut cleanly at ground level at night.',
        'organic_treatment': 'Deep ploughing to expose larvae; hand-collect larvae near cut plants at dusk; flood irrigation where possible.',
        'chemical_treatment': 'Soil drench or bait with a product registered for cutworm on your crop; follow the label.'
    },
    'Mealybug': {
        'scientific_name': 'Pseudococcidae (e.g. Phenacoccus solenopsis, Nipaecoccus)',
        'etl_threshold': 'White wax clusters on terminal shoots',
        'damage_type': 'Cottony waxy colonies draining sap; severe sooty mold coating leaves.',
        'organic_treatment': 'Release Cryptolaemus montrouzieri ladybird beetles (1,000/acre). Spray soap solution (10 g/L). Remove and burn heavily infested parts.',
        'chemical_treatment': 'Buprofezin 25% SC (1.5 ml/L) or Profenofos 50% EC (2 ml/L).'
    },
    'Planthopper': {
        'scientific_name': 'Delphacidae / Fulgoroidea (e.g. Nilaparvata lugens, Sogatella furcifera)',
        'etl_threshold': 'Rice BPH: about 10 hoppers per hill',
        'damage_type': 'Sap-sucking at the base of the plant; heavy attack causes "hopperburn" (circular patches of dried rice plants).',
        'organic_treatment': 'Avoid excess nitrogen; drain the field for 3-4 days (alternate wetting and drying); leave 30 cm alleys every 2-3 m for aeration; conserve spiders and mirid predators. Avoid synthetic pyrethroids, which cause resurgence.',
        'chemical_treatment': 'Direct the spray to the base of the plants with a product registered for BPH (e.g. pymetrozine, dinotefuran or triflumezopyrim); follow the label dose.'
    },
    'Scale Insect': {
        'scientific_name': 'Coccoidea (armoured and soft scales, cottony cushion scale)',
        'etl_threshold': 'Act when scale colonies are spreading on twigs, leaves or fruits',
        'damage_type': 'Immobile insects under waxy or hard covers suck sap; yellowing, twig dieback and sooty mould.',
        'organic_treatment': 'Prune and destroy heavily infested twigs; conserve ladybird beetles and parasitoids (the vedalia beetle controls cottony cushion scale); spray neem or horticultural mineral oil when crawlers are active.',
        'chemical_treatment': 'Time sprays for the crawler stage; use a product registered for scale on your crop.'
    },
    'Fruit Fly': {
        'scientific_name': 'Tephritidae (e.g. Bactrocera dorsalis)',
        'etl_threshold': 'Monitor with traps; act when trap catches rise during fruit maturity',
        'damage_type': 'Maggots develop inside ripening fruit, causing rotting and premature fruit drop.',
        'organic_treatment': 'Install methyl eugenol traps (about 4-6 per acre) for male flies; collect and destroy fallen fruit daily (bury deep); plough the soil under trees to expose pupae; harvest at the mature-green stage.',
        'chemical_treatment': 'Protein-bait spot sprays with an insecticide registered for fruit flies; follow the label.'
    },
    'Leaf Miner': {
        'scientific_name': 'Agromyzidae / Phyllocnistis citrella and other leaf-mining larvae',
        'etl_threshold': 'Act when many young leaves show fresh mines',
        'damage_type': 'Larvae tunnel inside leaves leaving winding white trails; young citrus flush becomes curled.',
        'organic_treatment': 'Remove and destroy mined leaves; yellow sticky traps for adult flies; neem seed kernel extract (5%) on new flushes.',
        'chemical_treatment': 'Treat only new flushes if damage is heavy, with a product registered for leaf miner on your crop.'
    },
    'Leaf-feeding Caterpillar': {
        'scientific_name': 'Lepidoptera larvae (leaf folders, skippers, loopers, slug caterpillars, swallowtails)',
        'etl_threshold': 'Rice leaf folder: about 2 freshly damaged leaves per hill',
        'damage_type': 'Larvae eat or fold leaves; heavy feeding reduces the photosynthetic area.',
        'organic_treatment': 'Hand-pick larvae and egg masses; release Trichogramma; spray Bacillus thuringiensis (Bt kurstaki) or NPV on young larvae; install bird perches. Avoid touching slug caterpillars (stinging hairs).',
        'chemical_treatment': 'Only if damage exceeds the threshold, with a product registered for the caterpillar on your crop.'
    },
    'Gall Midge & Maggot': {
        'scientific_name': 'Cecidomyiidae and other small flies (e.g. Orseolia oryzae, Hydrellia)',
        'etl_threshold': 'Rice gall midge: about 5% silver shoots (onion leaves)',
        'damage_type': 'Larvae feed inside shoots, flowers or grains: "silver shoots" in rice, galls, or damaged florets.',
        'organic_treatment': 'Grow resistant varieties where available; avoid late planting; remove alternate grass hosts; use light traps to monitor adults.',
        'chemical_treatment': 'Use a granule or spray registered for this pest on your crop at the recommended stage.'
    },
    'Weevil': {
        'scientific_name': 'Curculionidae (snout beetles)',
        'etl_threshold': 'Act on consistent adult or larval damage during scouting',
        'damage_type': 'Adults chew leaves or shoots; larvae feed inside roots, stems, seeds or fruit pulp.',
        'organic_treatment': 'Collect and destroy fallen fruits, seeds and cut leaves; field sanitation after harvest; drain the field for rice water weevil.',
        'chemical_treatment': 'Use a product registered for the weevil on your crop; follow the label.'
    },
    'Beetle': {
        'scientific_name': 'Leaf beetles, flea beetles, blister beetles and chafers',
        'etl_threshold': 'Act when feeding damage is spreading across the field',
        'damage_type': 'Adults chew holes in leaves, flowers or pods; flea beetles leave small shot holes.',
        'organic_treatment': 'Hand-collect beetles into soapy water early in the morning (wear gloves: blister beetles release a fluid that blisters skin); neem seed kernel extract (5%); clean cultivation.',
        'chemical_treatment': 'Use a product registered for the beetle on your crop if damage is heavy.'
    },
    'White Grub & Soil Pest': {
        'scientific_name': 'Scarabaeidae larvae, mole crickets, wireworms',
        'etl_threshold': 'About 1 grub per square meter of soil in susceptible crops',
        'damage_type': 'Larvae feed on roots underground, causing wilting and plants that pull out easily.',
        'organic_treatment': 'Deep summer ploughing to expose grubs to birds; collect adult beetles from host trees at dusk after the first monsoon rains and use light traps; apply Metarhizium anisopliae or Beauveria bassiana with farmyard manure.',
        'chemical_treatment': 'Soil application of a product registered for white grub on your crop; follow the label.'
    },
    'Plant Bug': {
        'scientific_name': 'Miridae and other sap-sucking bugs',
        'etl_threshold': 'Act when bugs are found on many plants during flowering or fruiting',
        'damage_type': 'Sap-sucking on buds, flowers and young fruit causes shedding, spots and deformed fruit.',
        'organic_treatment': 'Remove weed hosts around the field; spray neem oil (1500 ppm); conserve spiders and predatory bugs.',
        'chemical_treatment': 'Use a product registered for plant bugs on your crop if counts are high.'
    },
    'Other Insect': {
        'scientific_name': 'Various',
        'etl_threshold': 'Not defined in AgriVision for this species',
        'damage_type': 'See the species name and confirm the identification with your KVK.',
        'organic_treatment': 'Remove and destroy affected plant parts; keep the field clean of weeds and crop residue.',
        'chemical_treatment': 'Ask your KVK for a registered control measure for this species on your crop.'
    },
}

PEST_CLASSES = list(PEST_TAXONOMY.keys())


class PestDetectorService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.meta_path = os.path.join(base_dir, 'models', 'pest_model_meta.json')
        self.head_path = os.path.join(base_dir, 'models', 'pest_head.pt')
        self.classes = PEST_CLASSES
        self.meta = {}
        self.head = None
        self.runtime = None
        self.centroids = None
        self.load_error = None
        self._load()

    def _load(self):
        try:
            if os.path.exists(self.meta_path):
                with open(self.meta_path, 'r') as f:
                    self.meta = json.load(f)
            if not self.meta.get('trained'):
                self.load_error = 'No trained pest model is installed (run app/train/train_pest_classifier.py).'
                return
            if not os.path.exists(self.head_path):
                self.load_error = f'Pest model weights missing: {self.head_path}'
                return
            self.model_classes = self.meta['class_order']
            n = len(self.model_classes)
            self.temperature = float(self.meta.get('softmax_temperature', 1.0))
            self.ood_threshold = self.meta.get('ood_similarity_threshold')
            self.threshold = float(self.meta.get('answer_threshold', 0.6))
            self.runtime = get_runtime()
            if self.runtime is not None:
                self.head = 'onnx'
                self.centroids = self.runtime.centroids if self.ood_threshold is not None else None
                print(f'[PestDetector] Loaded pest classifier via ONNX ({n} classes, T={self.temperature}, threshold={self.threshold}).')
                return

            import torch
            import torch.nn as nn
            fdim = int(self.meta.get('feature_dim', 1280))
            if self.meta.get('head_type') == 'mlp':
                head = nn.Sequential(nn.Dropout(0.3), nn.Linear(fdim, 768), nn.GELU(), nn.Dropout(0.3), nn.Linear(768, n))
            else:
                head = nn.Sequential(nn.Dropout(0.3), nn.Linear(fdim, n))
            head.load_state_dict(torch.load(self.head_path, map_location='cpu', weights_only=True))
            head.eval()
            self.head = head
            self.centroids = None
            centroids_path = os.path.join(os.path.dirname(self.head_path), self.meta.get('centroids_file', 'pest_centroids.pt'))
            if self.ood_threshold is not None and os.path.exists(centroids_path):
                self.centroids = torch.load(centroids_path, map_location='cpu', weights_only=True)
            print(f'[PestDetector] Loaded pest classifier via PyTorch ({n} classes, T={self.temperature}, threshold={self.threshold}).')
        except Exception as e:
            self.head = None
            self.load_error = f'Failed to load pest model: {e}'
            print(f'[PestDetector] {self.load_error}')

    @property
    def backbone(self):
        # Shared with the disease model (identical frozen ImageNet EfficientNet-B0 weights).
        from app.services.disease_detector import disease_detector_service
        return disease_detector_service if disease_detector_service.is_ready else None

    @property
    def is_ready(self) -> bool:
        return self.head is not None and self.backbone is not None

    def guidance(self, pest_name: str):
        info = PEST_TAXONOMY.get(pest_name)
        if not info:
            return None
        return {'pest': pest_name, **info}

    def _metrics(self):
        m = self.meta.get('evaluation_metrics', {})
        return {
            'group_accuracy_when_answered': m.get('group_accuracy_when_answered'),
            'coverage_at_threshold': m.get('coverage_at_threshold'),
            'species_top1_accuracy': m.get('species_top1_accuracy'),
            'species_top3_accuracy': m.get('species_top3_accuracy'),
            'test_images': m.get('insect_test_images'),
        }

    def _infer(self, image):
        """Species probabilities and the max cosine similarity to the training-class centroids."""
        if self.runtime is not None:
            out = self.runtime.run(image)
            probs = softmax(out['pest_logits'], self.temperature)
            similarity = None if self.centroids is None else float((self.centroids @ out['features_unit']).max())
            return probs, similarity
        import torch
        import torch.nn as nn
        dd = self.backbone
        with torch.no_grad():
            x = dd.transform(image).unsqueeze(0)
            feats = dd.model.avgpool(dd.model.features(x)).flatten(1)
            probs = torch.softmax(self.head(feats) / self.temperature, dim=-1).squeeze(0).numpy()
            similarity = None
            if self.centroids is not None:
                similarity = float((nn.functional.normalize(feats, dim=1) @ self.centroids.T).max())
        return probs, similarity

    def detect(self, image_bytes: bytes):
        if not self.is_ready:
            return {
                'status': 'MODEL_UNAVAILABLE',
                'error': ('Automatic pest identification is not available: '
                          + (self.load_error or 'the shared image backbone is not loaded.')
                          + ' You can still look up IPM guidance for a pest you have identified.'),
            }

        from app.services.disease_detector import load_image
        try:
            image = load_image(image_bytes)
        except Exception as e:
            return {'status': 'UNSUPPORTED_INPUT', 'error': f'Could not read image: {e}'}
        if min(image.size) < 80:
            return {'status': 'UNSUPPORTED_INPUT', 'error': 'Image resolution too low. Minimum 80x80 pixels required.'}
        # Brightness variation: np.var over RGB together counted a plain coloured wall as 'varied'.
        if float(np.var(np.asarray(image.convert('L'), dtype=np.float32))) < 28.0:
            return {'status': 'UNSUPPORTED_INPUT', 'error': 'Image is blank or has almost no contrast.'}

        probs, similarity = self._infer(image)

        if similarity is not None and similarity < float(self.ood_threshold):
            return {
                'status': 'UNSUPPORTED_INPUT',
                'image_similarity': round(similarity, 3),
                'error': ('This photo does not look like the crop-insect or plant photos the model was trained on. '
                          'Upload a close-up of the insect (or the affected leaf) taken in the field.'),
            }

        names = self.model_classes
        no_pest_p = float(probs[names.index(NO_PEST_CLASS)]) if NO_PEST_CLASS in names else 0.0
        groups = {}
        for i, name in enumerate(names):
            if name == NO_PEST_CLASS:
                continue
            g = SPECIES_GROUP.get(name, 'Other Insect')
            groups[g] = groups.get(g, 0.0) + float(probs[i])
        ranked_groups = sorted(groups.items(), key=lambda kv: -kv[1])
        order = [i for i in np.argsort(probs)[::-1] if names[i] != NO_PEST_CLASS][:3]
        candidates = [{
            'species': SPECIES_DISPLAY.get(names[i], names[i]),
            'ip102_class': names[i],
            'group': SPECIES_GROUP.get(names[i], 'Other Insect'),
            'probability': round(float(probs[i]), 4),
        } for i in order]
        group_candidates = [{'group': g, 'probability': round(p, 4)} for g, p in ranked_groups[:3]]
        base = {
            'top_candidates': candidates,
            'group_candidates': group_candidates,
            'no_insect_probability': round(no_pest_p, 4),
            'modelVersion': self.meta.get('version'),
            'modelArchitecture': self.meta.get('architecture'),
            'model_metrics': self._metrics(),
            'model_limitations': self.meta.get('limitations'),
            'answer_threshold': self.threshold,
            'can_count_insects': False,
        }

        if no_pest_p >= max(self.threshold, ranked_groups[0][1]):
            return {
                **base,
                'status': 'ANALYSIS_COMPLETE',
                'pest_detected': False,
                'message': ('No insect was recognised in this photo. If you see damage, photograph the insect itself '
                            'close up (check leaf undersides and growing tips), or the damage on a single leaf.'),
            }

        top_group, top_group_p = ranked_groups[0]
        if top_group_p < self.threshold:
            return {
                **base,
                'status': 'LOW_CONFIDENCE',
                'pest_detected': None,
                'error': (f'The model is not confident about this insect (best match: {top_group}, {top_group_p:.0%}). '
                          'Take a sharp close-up of a single insect in good light, or show a sample to your local KVK. '
                          'No spray is recommended from an uncertain identification.'),
            }

        info = self.guidance(top_group) or self.guidance('Other Insect')
        return {
            **base,
            'status': 'ANALYSIS_COMPLETE',
            'pest_detected': True,
            'pest_group': top_group,
            'group_confidence': round(top_group_p, 4),
            'likely_species': candidates[0]['species'] if candidates and candidates[0]['group'] == top_group else None,
            'guidance': info,
            'chemical_note': CHEMICAL_NOTE,
            'next_steps': [
                'Confirm by checking 10-20 plants across the field (leaf undersides and growing tips).',
                f"Compare your counts with the economic threshold: {info['etl_threshold']}.",
                'Start with the cultural and biological measures; use a chemical only above the threshold.',
            ],
        }


pest_detector_service = PestDetectorService()
