/**
 * AgriVision Agronomic RAG Knowledge Service
 * Ground-truth agricultural repository compiled from:
 * - ICAR (Indian Council of Agricultural Research)
 * - Maharashtra State Agricultural Universities (MPKV Rahuri, VNMKV Parbhani, Dr. PDKV Akola, Dr. BSKKV Dapoli)
 * - Ministry of Agriculture & Farmers Welfare, Govt. of India
 * - FAO (Food and Agriculture Organization)
 */

const CROPS_KNOWLEDGE_BASE = {
  'Tomato': {
    name_mr: 'टोमॅटो',
    name_hi: 'टमाटर',
    scientific_name: 'Solanum lycopersicum',
    season: 'Kharif, Rabi, Summer (Year-round with irrigation)',
    optimal_temperature_c: '18 - 28°C',
    soil_requirement: 'Well-drained loamy to black cotton soil with pH 6.0 - 7.5.',
    major_varieties: 'Abhinav, US 440, Shivam, Arka Rakshak, Arka Vikas, PKM-1',
    nursery_seed_rate: '100 - 150 g/acre for hybrids, 300 - 400 g/acre for open pollinated.',
    transplanting_age_days: '25 - 30 days old seedlings',
    spacing: '60 cm x 45 cm or 90 cm x 45 cm with staking for indeterminate hybrids.',
    npk_recommendation_kg_per_acre: 'N: 60 - 80 kg, P2O5: 40 - 50 kg, K2O: 40 - 60 kg/acre.',
    critical_irrigation_stages: 'Transplanting, flowering, and fruit enlargement stages.',
    harvest_maturity: '60 - 80 days after transplanting (breaker stage for long transit, full red for local market).',
    average_yield_quintals_per_acre: '150 - 250 quintals/acre under drip fertigation and staking.',
    source: 'ICAR-IIHR Bangalore & MPKV Rahuri Package of Practices'
  },
  'Onion': {
    name_mr: 'कांदा',
    name_hi: 'प्याज',
    scientific_name: 'Allium cepa',
    season: 'Kharif (June-Nov), Late Kharif/Rangda (Aug-Jan), Rabi (Oct-May)',
    optimal_temperature_c: '15 - 30°C',
    soil_requirement: 'Deep friable loamy soil rich in organic matter, pH 6.5 - 7.8.',
    major_varieties: 'Bhima Super, Bhima Red, Bhima Dark Red, Agri Found Light Red, N-2-4-1 (Rabi)',
    nursery_seed_rate: '3.5 - 4.5 kg/acre',
    transplanting_age_days: '45 - 50 days (Rabi), 35 - 40 days (Kharif)',
    spacing: '15 cm x 10 cm on flat or broad bed furrow (BBF) layout.',
    npk_recommendation_kg_per_acre: 'N: 40 - 50 kg, P2O5: 25 - 30 kg, K2O: 30 - 40 kg, Sulphur: 15 - 20 kg/acre.',
    critical_irrigation_stages: 'Transplanting, establishment, and bulb enlargement stage. Stop irrigation 10-15 days before harvest.',
    harvest_maturity: 'When 50% of plant tops fall over naturally (neck fall). Cure bulbs in shade for 7-10 days.',
    average_yield_quintals_per_acre: '100 - 160 quintals/acre.',
    source: 'ICAR-DOGR Rajgurunagar (Pune) & MPKV Rahuri'
  },
  'Rice': {
    name_mr: 'भात / धान',
    name_hi: 'धान / चावल',
    scientific_name: 'Oryza sativa',
    season: 'Kharif (June - Nov), Summer (Dec - May in irrigated zones)',
    optimal_temperature_c: '20 - 35°C',
    soil_requirement: 'Heavy clay or clay loams with high water retention capacity, pH 5.5 - 7.0.',
    major_varieties: 'Indrayani, PKV HMT, Karjat-3, Bhogavati, Jaya, MTU 1010, Basmati 1121',
    seed_rate: '8 - 10 kg/acre (transplanted), 25 - 30 kg/acre (direct seeded).',
    transplanting_age_days: '21 - 25 days old seedlings',
    spacing: '20 cm x 15 cm (2-3 seedlings per hill).',
    npk_recommendation_kg_per_acre: 'N: 40 - 50 kg, P2O5: 20 - 25 kg, K2O: 20 - 25 kg, Zinc Sulphate: 10 kg/acre.',
    critical_irrigation_stages: 'Tillering, panicle initiation, flowering, and grain milking stages. Avoid dry soil cracking during flowering.',
    harvest_maturity: 'When 80-85% grains in panicle turn golden yellow (grain moisture ~ 20%).',
    average_yield_quintals_per_acre: '20 - 30 quintals/acre.',
    source: 'ICAR-NRRI Cuttack & Dr. BSKKV Dapoli'
  },
  'Sugarcane': {
    name_mr: 'ऊस',
    name_hi: 'गन्ना',
    scientific_name: 'Saccharum officinarum',
    season: 'Adsali (July-Aug: 16-18 months), Pre-seasonal (Oct-Nov: 14-15 months), Suru (Jan-Feb: 12 months)',
    optimal_temperature_c: '25 - 35°C',
    soil_requirement: 'Deep well-drained fertile medium-to-heavy black soil, depth > 100 cm, pH 6.5 - 8.0.',
    major_varieties: 'Co 86032 (Nira), CoM 0265 (Phule 265), Co 94012 (Phule Savitri), Co 09004',
    seed_rate: '10,000 to 12,000 two-budded setts per acre.',
    spacing: 'Wide furrow 4 to 5 feet (120 - 150 cm) spacing for mechanical intercultivation and drip.',
    npk_recommendation_kg_per_acre: 'Suru: N 100 kg, P2O5 40 kg, K2O 40 kg; Adsali: N 160 kg, P2O5 68 kg, K2O 68 kg/acre in 4 splits.',
    critical_irrigation_stages: 'Formative phase (60-120 days) and grand growth phase. Drip reduces water use by 50%.',
    harvest_maturity: 'Brix reading > 18-20% with hand refractometer; cane leaves turn pale.',
    average_yield_quintals_per_acre: '400 - 650 quintals/acre (40-65 tonnes/acre).',
    source: 'Vasantdada Sugar Institute (VSI) Pune & MPKV Rahuri'
  },
  'Cotton': {
    name_mr: 'कापूस',
    name_hi: 'कपास',
    scientific_name: 'Gossypium hirsutum / arboreum',
    season: 'Kharif (June - Dec/Jan)',
    optimal_temperature_c: '21 - 32°C',
    soil_requirement: 'Deep black cotton soil (Vertisols) with good moisture retention, pH 7.0 - 8.5.',
    major_varieties: 'Bt Cotton Hybrids (Bollgard II), PKV Rajat, AKH-081',
    seed_rate: '800 g - 1.0 kg/acre (hybrids)',
    spacing: '90 cm x 60 cm (irrigated), 90 cm x 45 cm (rainfed).',
    npk_recommendation_kg_per_acre: 'N: 40 - 50 kg, P2O5: 20 - 25 kg, K2O: 20 - 25 kg/acre.',
    critical_irrigation_stages: 'Square formation, flowering, and boll development stages.',
    harvest_maturity: 'Pick clean seed cotton from fully burst bolls during dry afternoon hours.',
    average_yield_quintals_per_acre: '8 - 14 quintals/acre (irrigated), 4 - 7 quintals/acre (rainfed).',
    source: 'ICAR-CICR Nagpur & Dr. PDKV Akola'
  },
  'Soybean': {
    name_mr: 'सोयाबीन',
    name_hi: 'सोयाबीन',
    scientific_name: 'Glycine max',
    season: 'Kharif (June - Oct)',
    optimal_temperature_c: '22 - 30°C',
    soil_requirement: 'Well-drained fertile loam to clay loam, pH 6.5 - 7.5.',
    major_varieties: 'JS 335, JS 9305, JS 20-34, Phule Sangam (KDS 726), Phule Kimaya (KDS 753), DS 228',
    seed_rate: '25 - 30 kg/acre. Seed treatment with Rhizobium + PSB + Trichoderma (5 g/kg seed).',
    spacing: '45 cm row-to-row x 5-7 cm plant-to-plant.',
    npk_recommendation_kg_per_acre: 'N: 12 - 15 kg (starter dose), P2O5: 25 - 30 kg, K2O: 15 - 20 kg, Sulphur: 8 - 10 kg/acre.',
    critical_irrigation_stages: 'Flowering (35-45 DAS) and pod filling (60-70 DAS) stages.',
    harvest_maturity: 'When 90% leaves turn yellow and drop; pods turn brownish grey and rattle.',
    average_yield_quintals_per_acre: '10 - 16 quintals/acre.',
    source: 'ICAR-IISR Indore & MPKV Rahuri'
  },
  'Maize': {
    name_mr: 'मका',
    name_hi: 'मक्का',
    scientific_name: 'Zea mays',
    season: 'Kharif (June-Oct), Rabi (Oct-March), Spring/Summer (Jan-May)',
    optimal_temperature_c: '18 - 32°C',
    soil_requirement: 'Deep rich loamy soils with good drainage, pH 6.5 - 7.5.',
    major_varieties: 'Pioneer 3396, DKC 9108, Rajarshi, African Tall (fodder), Syngenta NK6240',
    seed_rate: '7 - 8 kg/acre (grain), 15 - 20 kg/acre (fodder).',
    spacing: '60 cm x 20 cm.',
    npk_recommendation_kg_per_acre: 'N: 48 - 60 kg, P2O5: 24 - 30 kg, K2O: 20 - 25 kg/acre (apply N in 3 splits).',
    critical_irrigation_stages: 'Knee-high stage, tasseling, silking, and grain-filling (dough) stages.',
    harvest_maturity: 'When husk leaves turn dry and parchment white, and black layer forms at grain base.',
    average_yield_quintals_per_acre: '25 - 35 quintals/acre.',
    source: 'ICAR-IIMR Ludhiana'
  },
  'Wheat': {
    name_mr: 'गहू',
    name_hi: 'गेहूं',
    scientific_name: 'Triticum aestivum / durum',
    season: 'Rabi (Nov - March/April)',
    optimal_temperature_c: '15 - 25°C',
    soil_requirement: 'Well-drained clay loam to loamy soil, pH 6.5 - 8.0.',
    major_varieties: 'GW 496, GW 322, MACS 6222, Trimbak, Phule Samadhan, Lok-1',
    seed_rate: '40 - 50 kg/acre (timely sown), 50 - 60 kg/acre (late sown).',
    spacing: '20 - 22.5 cm row spacing.',
    npk_recommendation_kg_per_acre: 'N: 40 - 50 kg, P2O5: 24 - 30 kg, K2O: 16 - 20 kg/acre.',
    critical_irrigation_stages: 'CRI (Crown Root Initiation @ 21 DAS), Tillering (40 DAS), Jointing (60 DAS), Flowering (80 DAS), Milk stage (100 DAS).',
    harvest_maturity: 'When straw and ears turn golden yellow and grains become hard.',
    average_yield_quintals_per_acre: '18 - 25 quintals/acre.',
    source: 'ICAR-IIWBR Karnal & MPKV Rahuri'
  },
  'Gram / Chickpea': {
    name_mr: 'हरभरा / चणा',
    name_hi: 'चना',
    scientific_name: 'Cicer arietinum',
    season: 'Rabi (Oct - Feb)',
    optimal_temperature_c: '15 - 25°C',
    soil_requirement: 'Medium to heavy black soil with good moisture holding capacity, pH 7.0 - 8.5.',
    major_varieties: 'Digvijay, Vijay, Phule Vikram, JAKI 9218, Vishal (Kabuli: Kripa, Virat)',
    seed_rate: '25 - 30 kg/acre (Desi), 40 - 50 kg/acre (Kabuli).',
    spacing: '30 cm x 10 cm.',
    npk_recommendation_kg_per_acre: 'N: 10 kg, P2O5: 20 kg/acre + Rhizobium & PSB culture.',
    critical_irrigation_stages: 'Pre-flowering (40-45 DAS) and pod development (65-70 DAS). Avoid irrigation at peak flowering.',
    harvest_maturity: 'When leaves turn brownish-red and dry; pods rattle on shaking.',
    average_yield_quintals_per_acre: '8 - 12 quintals/acre.',
    source: 'ICAR-IIPR Kanpur & MPKV Rahuri'
  }
};

const DISEASE_KNOWLEDGE_BASE = {
  'Tomato___Early_blight': {
    crop: 'Tomato',
    pathogen: 'Alternaria solani (Fungus)',
    symptoms: 'Concentric dark target-board rings on older foliage with chlorotic yellow margins, leading to premature defoliation.',
    favorable_weather: 'Warm temperatures (24-30°C) with alternating wet and dry periods.',
    cultural_controls: [
      'Maintain 60cm row spacing to promote air circulation and dry canopy.',
      'Remove and destroy infected bottom foliage within 15 cm of ground.',
      'Apply organic straw mulch around the crop base to prevent fungal soil-splash inoculation.'
    ],
    biological_controls: [
      'Foliar spray of Trichoderma harzianum or Bacillus subtilis (5 g/L) at first symptom onset.',
      'Cold-pressed Neem seed kernel extract (NSKE 5%) or 1500 ppm Azadirachtin (3 ml/L).'
    ],
    chemical_treatments: [
      'Mancozeb 75% WP (2.5 g/L) or Chlorothalonil 75% WP (2 g/L) at first sign of disease.',
      'Alternate with Azoxystrobin 23% SC (1 ml/L) or Difenoconazole 25% EC (0.5 ml/L) at 10-day intervals.'
    ],
    safety_precautions: 'Wear gloves and mask. Maintain 7-day pre-harvest interval (PHI) for chemical sprays.',
    source: 'ICAR-IIHR Bangalore IPM Manual'
  },
  'Tomato___Late_blight': {
    crop: 'Tomato',
    pathogen: 'Phytophthora infestans (Oomycete)',
    symptoms: 'Rapidly expanding water-soaked dark brown to purplish lesions on leaf margins with white downy fungal sporulation underneath during cool humid weather.',
    favorable_weather: 'High humidity (> 90%) and cool temperatures (12-22°C).',
    cultural_controls: [
      'Eradicate volunteer tomato/potato plants and infected cull piles.',
      'Avoid evening irrigation that leaves foliage wet overnight.'
    ],
    biological_controls: [
      'Copper Hydroxide 77% WP (2 g/L) preventative application.',
      'Soil drenching with Pseudomonas fluorescens (10 g/L).'
    ],
    chemical_treatments: [
      'Metalaxyl-M + Mancozeb (Ridomil Gold @ 2.5 g/L) or Cymoxanil + Mancozeb (2 g/L) within 24 hours of infection.',
      'Dimethomorph 50% WP (1 g/L) or Famoxadone + Cymoxanil during active blight outbreaks.'
    ],
    safety_precautions: 'Do not spray during strong winds. Rotate chemical classes to prevent resistance.',
    source: 'ICAR-CPRI Shimla & IIHR Bangalore'
  },
  'Tomato___Bacterial_spot': {
    crop: 'Tomato',
    pathogen: 'Xanthomonas perforans / euvesicatoria',
    symptoms: 'Small, circular, greasy dark brown lesions surrounded by prominent chlorotic yellow halos on leaves and scabby raised spots on green fruits.',
    favorable_weather: 'Warm (25-30°C) with frequent rain or overhead sprinkler splash.',
    cultural_controls: [
      'Never work in fields or cultivate while foliage is wet with morning dew.',
      'Sanitize all pruning tools and stakes with 10% sodium hypochlorite solution.'
    ],
    biological_controls: [
      'Bacillus amyloliquefaciens (5 g/L) preventative spray.',
      'Bacteriophage foliar spray formulation.'
    ],
    chemical_treatments: [
      'Copper Oxychloride 50% WP (2.5 g/L) combined with Streptocycline (1 g per 10 L water).',
      'Kasugamycin 3% SL (2 ml/L) during early vegetative stages.'
    ],
    safety_precautions: 'Streptocycline is an antibiotic; use strictly at recommended dosage only when bacterial spot is confirmed.',
    source: 'ICAR-IARI Division of Plant Pathology'
  },
  'Tomato___Leaf_Curl': {
    crop: 'Tomato',
    pathogen: 'Tomato Leaf Curl Virus (ToLCV, Begomovirus transmitted by Whitefly Bemisia tabaci)',
    symptoms: 'Severe upward curling and crinkling of leaves, reduced leaf size (little leaf), thick leathery texture, yellowing of interveinal areas, and severe plant stunting.',
    cultural_controls: [
      'Install yellow sticky traps (15-20 traps/acre) to trap whitefly vectors.',
      'Plant 3 border rows of maize or bajra 30 days before tomato transplanting as a physical barrier against whitefly migration.',
      'Rogue out and destroy infected viral plants immediately.'
    ],
    biological_controls: [
      'Spray Neem oil (3 ml/L) or cold-pressed NSKE 5% at weekly intervals.',
      'Release predatory mites or Encarsia formosa wasps.'
    ],
    chemical_treatments: [
      'Control whitefly vectors: Diafenthiuron 50% WP (1.2 g/L) or Spiromesifen 22.9% SC (1 ml/L) or Pyriproxyfen 10% EC (1.5 ml/L).'
    ],
    safety_precautions: 'Once virus enters the plant, chemical fungicides cannot cure it; vector control and roguing are the only remedies.',
    source: 'ICAR-IIHR Bangalore'
  },
  'Onion___Purple_blotch': {
    crop: 'Onion',
    pathogen: 'Alternaria porri',
    symptoms: 'Small, water-soaked lesions on leaves that rapidly enlarge, turn brown to purplish with yellow borders, causing leaf tips to wither and collapse.',
    favorable_weather: 'Warm humid weather (25-30°C, RH > 80%).',
    cultural_controls: [
      'Ensure proper drainage and avoid water stagnation on onion beds.',
      'Avoid high density planting; maintain 15cm x 10cm spacing.'
    ],
    biological_controls: [
      'Trichoderma viride (5 g/L) foliar spray combined with organic sticker.',
      'Pseudomonas fluorescens (5 g/L).'
    ],
    chemical_treatments: [
      'Mancozeb 75% WP (2.5 g/L) or Propiconazole 25% EC (1 ml/L) or Tebuconazole 25.9% EC (1 ml/L) with sticker (Sandovit/wetting agent @ 0.5 ml/L).'
    ],
    safety_precautions: 'Always use a non-ionic wetting agent (sticker) on waxy onion leaves for proper fungicide adhesion.',
    source: 'ICAR-DOGR Pune'
  },
  'Rice___Blast': {
    crop: 'Rice',
    pathogen: 'Magnaporthe oryzae (Pyricularia oryzae)',
    symptoms: 'Spindle-shaped elliptical lesions with grey/whitish centers and brown-reddish margins on leaves (Leaf blast), blackish lesions at panicle base causing neck break (Neck blast).',
    favorable_weather: 'High nitrogen application, intermittent rain, cooler night temperatures (18-24°C) with morning dew.',
    cultural_controls: [
      'Avoid excessive split application of nitrogenous fertilizers.',
      'Burn infected crop stubble and eradicate weed hosts on bunds.'
    ],
    biological_controls: [
      'Seed treatment with Pseudomonas fluorescens (10 g/kg seed) and seedling dip before transplanting.'
    ],
    chemical_treatments: [
      'Tricyclazole 75% WP (0.6 g/L) at tillering and boot leaf stage.',
      'Isoprothiolane 40% EC (1.5 ml/L) or Kasugamycin 3% SL (2.5 ml/L).'
    ],
    safety_precautions: 'Do not spray when rain is imminent within 2 hours.',
    source: 'ICAR-NRRI Cuttack'
  },
  'Cotton___Bacterial_blight': {
    crop: 'Cotton',
    pathogen: 'Xanthomonas citri pv. malvacearum',
    symptoms: 'Angular water-soaked spots bounded by veins on leaves (angular leaf spot), black cankers on branches (black arm), water-soaked lesions on bolls.',
    cultural_controls: [
      'Acid delinting of cotton seed with commercial sulfuric acid (100 ml/kg seed).',
      'Crop rotation and balanced potassium nutrition.'
    ],
    biological_controls: ['Foliar spray with Pseudomonas fluorescens (5 g/L).'],
    chemical_treatments: [
      'Copper Oxychloride 50% WP (2.5 g/L) + Streptocycline (1 g in 10 L water).'
    ],
    safety_precautions: 'Spray in early morning or late afternoon.',
    source: 'ICAR-CICR Nagpur'
  },
  'Soybean___Yellow_Mosaic': {
    crop: 'Soybean',
    pathogen: 'Mungbean Yellow Mosaic India Virus (MYMIV, transmitted by Whitefly)',
    symptoms: 'Bright yellow alternating patches on leaves with dark green veins; stunted plant growth, few small pods with shriveled seeds.',
    cultural_controls: [
      'Plant virus resistant varieties like Phule Sangam (KDS 726), Phule Kimaya (KDS 753), JS 20-34.',
      'Rogue out infected plants during early vegetative stage.'
    ],
    biological_controls: ['Install yellow sticky traps (15/acre) and spray NSKE 5%.'],
    chemical_treatments: [
      'Vector control: Thiamethoxam 25% WG (0.3 g/L) or Betacyfluthrin + Imidacloprid (0.75 ml/L).'
    ],
    safety_precautions: 'Preventive whitefly control within first 30 days is vital.',
    source: 'ICAR-IISR Indore'
  }
};

const PEST_KNOWLEDGE_BASE = {
  'Aphid': {
    name_mr: 'मावा / तुडतुडे',
    name_hi: 'माहू / एफिड',
    scientific_name: 'Aphis gossypii / Myzus persicae',
    crops_affected: 'Tomato, Cotton, Chilli, Mustard, Pulses, Vegetables',
    damage_type: 'Sap sucking causing severe leaf curling, stunting, and sticky honeydew accumulation leading to black sooty mold.',
    etl_threshold: '10 to 15 aphids per terminal shoot or leaflet',
    cultural_controls: [
      'Install yellow sticky traps (15-20 traps/acre) at crop canopy level.',
      'Use reflective silver plastic mulching to disorient winged flying aphids.'
    ],
    biological_controls: [
      'Conserve and release Ladybird beetles (Coccinella septempunctata) or Green lacewing (Chrysoperla carnea @ 2,000/acre).',
      'Spray Verticillium lecanii (5 g/L) or cold-pressed Neem oil (3-5 ml/L).'
    ],
    chemical_treatments: [
      'Imidacloprid 17.8% SL (0.3 ml/L) or Thiamethoxam 25% WG (0.3 g/L) or Acetamiprid 20% SP (0.4 g/L).'
    ],
    safety_precautions: 'Do not spray neonicotinoids during flowering to protect honeybee pollinators.',
    source: 'ICAR-NCIPM New Delhi'
  },
  'Whitefly': {
    name_mr: 'पांढरी माशी',
    name_hi: 'सफेद मक्खी',
    scientific_name: 'Bemisia tabaci',
    crops_affected: 'Tomato, Cotton, Soybean, Chilli, Brinjal',
    damage_type: 'Vector of devastating viral diseases (ToLCV in tomato, Yellow Mosaic in soybean/cotton); causes yellow mottling and sooty mold.',
    etl_threshold: '5 to 8 adult whiteflies per leaf',
    cultural_controls: [
      'Deploy bright yellow sticky traps along field perimeter and interior (20-25 traps/acre).',
      'Plant border barrier crops of 3 rows of maize, sorghum or pearl millet.'
    ],
    biological_controls: [
      'Spray Beauveria bassiana (5 g/L) during humid late afternoon.',
      'Neem oil 1500 ppm @ 3-4 ml/L with liquid soap surfactant.'
    ],
    chemical_treatments: [
      'Diafenthiuron 50% WP (1.2 g/L) or Spiromesifen 22.9% SC (1 ml/L) or Pyriproxyfen 10% EC (1.5 ml/L).'
    ],
    safety_precautions: 'Thorough coverage on the underside of leaves is necessary where nymphs reside.',
    source: 'ICAR-CICR & IIHR'
  },
  'Fall Armyworm': {
    name_mr: 'लष्करी अळी',
    name_hi: 'फॉल आर्मीवर्म',
    scientific_name: 'Spodoptera frugiperda',
    crops_affected: 'Maize, Sugarcane, Sorghum, Rice',
    damage_type: 'Pinhole leaf damage, elongated window paning, severe whorl defoliation with characteristic saw-dust like fecal frass.',
    etl_threshold: '5% damaged plants in whorl stage or 1 larva per plant',
    cultural_controls: [
      'Install pheromone traps (5 traps/acre) with Spodoptera frugiperda lure for monitoring.',
      'Clean whorl collection and destruction of egg masses.'
    ],
    biological_controls: [
      'Release egg parasitoid Trichogramma pretiosum or Telenomus remus (50,000/acre).',
      'Spray Metarhizium rileyi or Bacillus thuringiensis (Bt @ 2 g/L).'
    ],
    chemical_treatments: [
      'Chlorantraniliprole 18.5% SC (0.4 ml/L) or Spinetoram 11.7% SC (0.5 ml/L) or Emamectin Benzoate 5% SG (0.4 g/L) directed directly into the central plant whorl.'
    ],
    safety_precautions: 'Direct nozzle spray directly into the whorl cup where the caterpillar hides.',
    source: 'ICAR-IIMR & NBAIR Bengaluru'
  },
  'Fruit and Shoot Borer': {
    name_mr: 'फळ व शेंडा पोखरणारी अळी',
    name_hi: 'फल एवं तना छेदक',
    scientific_name: 'Helicoverpa armigera / Leucinodes orbonalis',
    crops_affected: 'Tomato, Gram/Chickpea, Cotton, Brinjal, Okra',
    damage_type: 'Caterpillar bores into flower buds, growing shoots, and developing fruits, leaving clean circular entry holes and ruined produce.',
    etl_threshold: '1 larva per 5 plants or 5% damaged fruits/bolls',
    cultural_controls: [
      'Plant African tall marigold as a trap crop (1 row marigold for every 14 crop rows).',
      'Install bird perches (T-shaped bamboo sticks @ 15-20/acre) to attract insectivorous birds.'
    ],
    biological_controls: [
      'Release Trichogramma chilonis (50,000/acre at weekly intervals).',
      'Spray HaNPV (Helicoverpa nuclear polyhedrosis virus @ 250 LE/acre) mixed with 0.5% jaggery.'
    ],
    chemical_treatments: [
      'Chlorantraniliprole 18.5% SC (0.3 ml/L) or Flubendiamide 39.35% SC (0.3 ml/L) or Indoxacarb 14.5% SC (0.75 ml/L).'
    ],
    safety_precautions: 'Follow minimum 5-day PHI for vegetable harvests.',
    source: 'ICAR-IIPR & IIHR'
  },
  'Thrips': {
    name_mr: 'फुलकिडे (थ्रिप्स)',
    name_hi: 'थ्रिप्स (फूल कीट)',
    scientific_name: 'Scirtothrips dorsalis / Thrips tabaci',
    crops_affected: 'Onion, Chilli, Tomato, Cotton, Pomegranate',
    damage_type: 'Rasping-sucking injury resulting in silvery streaks on onion foliage, upward leaf curling, boat-shaped leaves, and scabby fruit netting.',
    etl_threshold: '5 to 10 thrips per leaf',
    cultural_controls: [
      'Install blue sticky traps (15-20 traps/acre) which attract thrips far more effectively than yellow traps.',
      'Maintain regular irrigation to prevent canopy dryness which favors thrips multiplication.'
    ],
    biological_controls: [
      'Cold-pressed Neem oil (5 ml/L) combined with non-ionic wetting agent.',
      'Spray Lecanicillium lecanii (5 g/L).'
    ],
    chemical_treatments: [
      'Fipronil 5% SC (1.5 ml/L) or Spinetoram 11.7% SC (0.8 ml/L) or Cyantraniliprole 10.26% OD (1.2 ml/L).'
    ],
    safety_precautions: 'Spray in the morning before strong sun; avoid repeated sprays of the same chemical class.',
    source: 'ICAR-DOGR & IIHR'
  }
};

const SOIL_AND_NUTRIENTS_KNOWLEDGE_BASE = {
  'NPK_Concept': {
    title: 'NPK Primary Macronutrients Overview',
    title_mr: 'एन.पी.के. (NPK) खतांची संकल्पना',
    title_hi: 'एनपीके (NPK) उर्वरक की मूल अवधारणा',
    explanation: 'NPK represents the three essential primary nutrients needed for plant life: N (Nitrogen), P (Phosphorus), and K (Potassium). Plants require these in largest quantities.',
    nitrogen: {
      role: 'Drives rapid vegetative growth, chlorophyll synthesis, green foliage, and protein synthesis.',
      deficiency: 'Older lower leaves turn pale yellow (chlorosis) starting from the tip and progressing along the midrib; stunted thin stems.',
      sources: 'Urea (46% N), Ammonium Sulphate (20.5% N), Neem coated urea, FYM, Vermicompost.'
    },
    phosphorus: {
      role: 'Stimulates root elongation, early seedling vigor, flowering, seed formation, and energy transfer (ATP).',
      deficiency: 'Older leaves develop dark purple or bronze coloration along leaf veins and edges; poor root development and delayed flowering.',
      sources: 'Single Super Phosphate (SSP 16% P2O5), DAP (46% P2O5, 18% N), Rock Phosphate.'
    },
    potassium: {
      role: 'Regulates stomatal opening and transpiration, activates 60+ enzymes, enhances drought and cold tolerance, improves pest resistance, and enhances fruit size, color, and sugar content.',
      deficiency: 'Marginal chlorosis followed by scorching and browning of leaf tips and margins (burnt appearance) on older leaves; weak lodging stems.',
      sources: 'Muriate of Potash (MOP 60% K2O), Potassium Sulphate (SOP 50% K2O), Potassium Nitrate (13:0:45).'
    },
    source: 'ICAR-IISS Bhopal Soil Fertility Handbook'
  },
  'Micronutrients': {
    zinc: {
      role: 'Enzyme activation, auxin synthesis, and leaf expansion.',
      deficiency: 'Interveinal chlorosis in younger/middle leaves, bronze necrotic spots, "Khaira" disease in rice, little leaf/rosetting.',
      correction: 'Foliar spray of Zinc Sulphate (ZnSO4 21% @ 2.5 g/L) or Chelated Zinc (EDTA Zn 12% @ 1 g/L).'
    },
    iron: {
      role: 'Chlorophyll formation and electron transport in respiration.',
      deficiency: 'Severe interveinal chlorosis in youngest terminal leaves while veins remain green; in severe cases, leaves turn ivory white (common in alkaline calcareous soils).',
      correction: 'Foliar spray of Ferrous Sulphate (FeSO4 19% @ 5 g/L) + Citric acid (1 g/L) or Fe-EDDHA (6% @ 2 g/L).'
    },
    boron: {
      role: 'Pollen germination, fruit set, cell wall formation, and sugar translocation.',
      deficiency: 'Death of terminal growing tips, brittle stems, poor fruit set, fruit cracking in tomato/pomegranate, hollow stem in cauliflower.',
      correction: 'Foliar spray of Solubor / Borax (20% B @ 1 - 1.5 g/L) at flower initiation stage.'
    },
    calcium: {
      role: 'Cell division, pectin stability, and membrane permeability.',
      deficiency: 'Blossom end rot in tomato/pepper (dark sunken rot at fruit base), tip burn in lettuce/cabbage.',
      correction: 'Foliar spray of Calcium Nitrate (5 g/L) or soil application of gypsum.'
    },
    source: 'ICAR-IISS Bhopal'
  },
  'Soil_pH_Management': {
    ideal_range: 'pH 6.5 to 7.5 provides maximum availability of all plant nutrients.',
    acidic_soil: {
      condition: 'pH < 6.0; causes aluminium and manganese toxicity, fixes phosphorus.',
      management: 'Apply Agricultural Lime (Calcium Carbonate @ 1-2 tonnes/acre based on buffer pH test) 30 days before sowing.'
    },
    alkaline_saline_soil: {
      condition: 'pH > 8.0, high electrical conductivity (EC > 2 dS/m); locks up micronutrients (Fe, Zn, Mn).',
      management: 'Apply Agricultural Gypsum (Calcium Sulphate @ 1.5 - 3 tonnes/acre) followed by heavy leaching irrigation; incorporate organic FYM (5 tonnes/acre) and green manuring (Dhaincha).'
    },
    source: 'ICAR-CSSRI Karnal'
  }
};

const IRRIGATION_KNOWLEDGE_BASE = {
  overview: 'Irrigation scheduling must balance crop phenological water requirements with soil water holding capacity and real-time precipitation forecast.',
  drip_benefits: 'Drip irrigation saves 40% to 60% water compared to flood irrigation, reduces weed growth by 50%, allows precise fertilizer delivery through fertigation, and increases crop yields by 20% to 40%.',
  general_rules: [
    'Always defer irrigation if real-time forecast shows > 60% probability of rain (> 5 mm) within the next 24-36 hours.',
    'Irrigate during early morning or evening hours to minimize evaporation losses.',
    'Heavy black soils (Vertisols) require longer intervals between irrigations (8-12 days) due to high clay water retention, while sandy/light soils require frequent light irrigations (3-5 days).'
  ],
  source: 'FAO-56 Crop Evapotranspiration Guidelines & ICAR-CRIDA'
};

const GOVT_SCHEMES_KNOWLEDGE_BASE = {
  'PM_KISAN': {
    title: 'Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)',
    title_mr: 'प्रधानमंत्री किसान सन्मान निधी (PM-KISAN)',
    title_hi: 'प्रधानमंत्री किसान सम्मान निधि (पीएम-किसान)',
    beneficiaries: 'All landholding farmer families across India.',
    financial_benefit: '₹6,000 per year provided in three equal tranches of ₹2,000 every 4 months directly into Aadhaar-seeded bank accounts via DBT.',
    eligibility_criteria: 'All farmer families with cultivable land in their names. Institutional landholders and high-income/tax-paying individuals are excluded.',
    documents_required: 'Aadhaar Card, Land ownership papers (7/12 & 8A in Maharashtra), Bank passbook, Aadhaar-linked mobile number.',
    how_to_apply: 'Self-registration through the PM-KISAN official portal (pmkisan.gov.in) or nearby CSC (Common Service Centre) / Aaple Sarkar Seva Kendra.',
    official_portal: 'https://pmkisan.gov.in'
  },
  'Namo_Shetkari_Yojana': {
    title: 'Namo Shetkari Mahasanman Nidhi Yojana (Maharashtra State)',
    title_mr: 'नमो शेतकरी महासन्मान निधी योजना (महाराष्ट्र शासन)',
    title_hi: 'नमो शेतकारी महासम्मान निधि योजना (महाराष्ट्र)',
    beneficiaries: 'All farmers of Maharashtra registered under PM-KISAN.',
    financial_benefit: 'Additional ₹6,000 per year from the Government of Maharashtra, disbursed in three tranches of ₹2,000, bringing total support to ₹12,000/year (PM-KISAN + Namo Shetkari).',
    how_to_apply: 'Automatic entitlement for farmers whose Aadhaar and e-KYC are validated on PM-KISAN portal with Maharashtra land records.',
    official_portal: 'https://mahadbt.maharashtra.gov.in'
  },
  'PMFBY': {
    title: 'Pradhan Mantri Fasal Bima Yojana (PMFBY) - Crop Insurance',
    title_mr: 'प्रधानमंत्री पीक विमा योजना (१ रुपयात पीक विमा - महाराष्ट्र)',
    title_hi: 'प्रधानमंत्री फसल बीमा योजना (पीएमएफबीवाई)',
    coverage: 'Comprehensive crop insurance against drought, unseasonal rain, flood, pest outbreaks, and post-harvest localized losses.',
    maharashtra_special: 'In Maharashtra, farmers pay only a token ₹1 premium per application, with the state government subsidizing the remaining farmer premium share.',
    claim_process: 'In case of localized disaster (hailstorm, unseasonal heavy rain, flood), intimation must be submitted within 72 hours via the Crop Insurance App or toll-free helpline 14447.',
    official_portal: 'https://pmfby.gov.in'
  },
  'PMKSY_Micro_Irrigation': {
    title: 'Pradhan Mantri Krishi Sinchayee Yojana (Per Drop More Crop - Drip & Sprinkler)',
    title_mr: 'ठिबक व तुषार सिंचन अनुदान योजना (प्रति थेंब अधिक पीक)',
    title_hi: 'प्रधानमंत्री कृषि सिंचाई योजना (ड्रिप एवं स्प्रिंकलर सब्सिडी)',
    benefit: 'Subsidy up to 70% to 80% for small and marginal farmers (< 5 acres) and 55% for other farmers on certified drip and sprinkler irrigation installations.',
    how_to_apply: 'Online application via Maharashtra MahaDBT Farmer Portal (mahadbt.maharashtra.gov.in) under Agriculture > Irrigation Schemes.',
    official_portal: 'https://mahadbt.maharashtra.gov.in'
  },
  'Kisan_Credit_Card': {
    title: 'Kisan Credit Card (KCC) Low-Interest Crop Loan',
    title_mr: 'किसान क्रेडिट कार्ड (कमी व्याजदरात पीक कर्ज)',
    title_hi: 'किसान क्रेडिट कार्ड (केसीसी)',
    benefit: 'Short-term credit for crop cultivation and post-harvest expenses up to ₹3 lakh at a concessional effective interest rate of 4% per annum (with prompt repayment 3% interest subvention).',
    how_to_apply: 'Apply through your local nationalized, cooperative, or rural bank with 7/12 land extract, 8A, Aadhaar, and crop declaration.',
    official_portal: 'https://www.myscheme.gov.in/schemes/kcc'
  }
};

const GENERAL_AGRI_CONCEPTS_KNOWLEDGE_BASE = {
  'NPK': {
    concept: 'NPK stands for Nitrogen (N), Phosphorus (P), and Potassium (K) — the three primary macronutrients that plants require in large amounts for healthy vegetative growth, root establishment, and reproductive yield.',
    source: 'ICAR Agronomic Principles'
  },
  'Organic_Composting': {
    concept: 'Composting transforms organic crop residues, dry leaves, and cattle dung into humus-rich compost. Aerate the compost pit every 15-20 days and maintain 50-60% moisture. Vermicomposting using Eisenia fetida earthworms accelerates breakdown and produces nutrient-dense vermicast in 45-60 days.',
    source: 'KVK Agronomy Handbook'
  },
  'Crop_Rotation': {
    concept: 'Crop rotation is the practice of growing a series of dissimilar or different types of crops in the same area across sequential seasons. Rotating cereals (wheat, maize) with nitrogen-fixing legumes (gram, soybean) replenishes soil nitrogen, disrupts pest/pathogen lifecycles, and improves soil structure.',
    source: 'ICAR-CRIDA Hyderabad'
  },
  'Mulching': {
    concept: 'Mulching involves covering the soil surface around plants with organic material (straw, sugarcane trash) or reflective plastic film (silver/black polyethylene). It reduces soil water evaporation by 30-50%, suppresses weed germination, stabilizes soil temperature, and prevents soil-borne fungal spores from splashing onto crop leaves.',
    source: 'ICAR-CIAE Bhopal'
  },
  'Integrated_Pest_Management': {
    concept: 'IPM is an ecosystem-based strategy that focuses on long-term pest prevention through a combination of cultural practices, biological controls (predators, parasitoids, neem extracts), physical barriers (sticky and pheromone traps), and chemical controls only when pest populations cross the Economic Threshold Level (ETL).',
    source: 'ICAR-NCIPM New Delhi'
  }
};

class RagKnowledgeService {
  /**
   * Search agronomic knowledge base using weighted multi-attribute keyword matching
   * @param {string} query
   * @param {Object} [options]
   * @param {string} [options.crop]
   * @param {string} [options.category]
   * @param {string} [options.language]
   * @param {number} [options.topK]
   */
  searchKnowledge(query = '', { crop = null, category = null, language = 'en', topK = 3 } = {}) {
    const qLower = query.toLowerCase();
    const tokens = qLower.split(/[\s,?.!;:()/-]+/).filter(t => t.length > 2);
    const results = [];

    // Helper to score a text string against search tokens
    const scoreText = (text, weight = 1.0) => {
      if (!text) return 0;
      const lower = text.toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (lower.includes(t)) {
          score += weight * (t.length > 4 ? 2.0 : 1.0);
        }
      }
      return score;
    };

    // 1. Search Crops Knowledge
    if (!category || category === 'crop' || category === 'cultivation') {
      for (const [cropKey, info] of Object.entries(CROPS_KNOWLEDGE_BASE)) {
        let score = 0;
        if (crop && crop.toLowerCase().includes(cropKey.toLowerCase())) score += 10.0;
        if (qLower.includes(cropKey.toLowerCase()) || qLower.includes(info.name_mr.toLowerCase()) || qLower.includes(info.name_hi.toLowerCase())) {
          score += 8.0;
        }
        score += scoreText(info.soil_requirement, 1.2);
        score += scoreText(info.critical_irrigation_stages, 1.5);
        score += scoreText(info.npk_recommendation_kg_per_acre, 1.5);
        score += scoreText(info.major_varieties, 1.0);

        if (score > 1.5) {
          results.push({
            type: 'crop_cultivation',
            title: `${cropKey} Package of Practices`,
            crop: cropKey,
            data: info,
            source: info.source,
            score
          });
        }
      }
    }

    // 2. Search Diseases Knowledge
    if (!category || category === 'disease' || category === 'pathology') {
      for (const [disKey, info] of Object.entries(DISEASE_KNOWLEDGE_BASE)) {
        let score = 0;
        const cleanName = disKey.replace(/___/g, ' ').replace(/_/g, ' ');
        if (qLower.includes(info.crop.toLowerCase())) score += 3.0;
        score += scoreText(cleanName, 4.0);
        score += scoreText(info.pathogen, 2.0);
        score += scoreText(info.symptoms, 3.0);
        score += scoreText(info.cultural_controls.join(' '), 1.5);
        score += scoreText(info.biological_controls.join(' '), 1.8);
        score += scoreText(info.chemical_treatments.join(' '), 2.0);

        if (score > 2.0) {
          results.push({
            type: 'crop_disease',
            title: cleanName,
            crop: info.crop,
            data: info,
            source: info.source,
            score
          });
        }
      }
    }

    // 3. Search Pest Knowledge
    if (!category || category === 'pest' || category === 'entomology') {
      for (const [pestKey, info] of Object.entries(PEST_KNOWLEDGE_BASE)) {
        let score = 0;
        score += scoreText(pestKey, 4.0);
        score += scoreText(info.name_mr, 4.0);
        score += scoreText(info.name_hi, 4.0);
        score += scoreText(info.damage_type, 2.5);
        score += scoreText(info.crops_affected, 2.0);
        score += scoreText(info.chemical_treatments.join(' '), 2.0);

        if (score > 2.0) {
          results.push({
            type: 'crop_pest',
            title: `${pestKey} Management`,
            data: info,
            source: info.source,
            score
          });
        }
      }
    }

    // 4. Search Soil & Nutrients Knowledge
    if (!category || category === 'soil' || category === 'fertilizer' || category === 'nutrient') {
      for (const [key, info] of Object.entries(SOIL_AND_NUTRIENTS_KNOWLEDGE_BASE)) {
        let score = 0;
        score += scoreText(key, 3.0);
        score += scoreText(JSON.stringify(info), 1.2);
        if (score > 2.0) {
          results.push({
            type: 'soil_nutrient',
            title: info.title || key,
            data: info,
            source: info.source || 'ICAR-IISS Bhopal',
            score
          });
        }
      }
    }

    // 5. Search Government Schemes
    if (!category || category === 'schemes' || category === 'subsidy') {
      for (const [schemeKey, info] of Object.entries(GOVT_SCHEMES_KNOWLEDGE_BASE)) {
        let score = 0;
        score += scoreText(schemeKey, 4.0);
        score += scoreText(info.title, 3.0);
        score += scoreText(info.title_mr, 3.0);
        score += scoreText(info.title_hi, 3.0);
        score += scoreText(info.financial_benefit || info.benefit, 2.0);

        if (score > 2.0) {
          results.push({
            type: 'government_scheme',
            title: info.title,
            data: info,
            source: info.official_portal,
            score
          });
        }
      }
    }

    // 6. Search General Agri Concepts
    for (const [cKey, info] of Object.entries(GENERAL_AGRI_CONCEPTS_KNOWLEDGE_BASE)) {
      let score = scoreText(cKey, 4.0) + scoreText(info.concept, 1.5);
      if (score > 2.0) {
        results.push({
          type: 'general_concept',
          title: cKey,
          data: info,
          source: info.source,
          score
        });
      }
    }

    // Sort by score descending and take topK
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  // Getters for specific keys
  getCropKnowledge(cropName) {
    if (!cropName) return CROPS_KNOWLEDGE_BASE['Tomato'];
    const cleanKey = Object.keys(CROPS_KNOWLEDGE_BASE).find(
      k => k.toLowerCase() === cropName.toLowerCase() ||
           cropName.toLowerCase().includes(k.toLowerCase())
    );
    return CROPS_KNOWLEDGE_BASE[cleanKey] || CROPS_KNOWLEDGE_BASE['Tomato'];
  }

  getDiseaseKnowledge(diseaseKey) {
    if (!diseaseKey) return DISEASE_KNOWLEDGE_BASE['Tomato___Early_blight'];
    const cleanKey = Object.keys(DISEASE_KNOWLEDGE_BASE).find(
      k => k.toLowerCase() === diseaseKey.toLowerCase() ||
           diseaseKey.toLowerCase().includes(k.toLowerCase())
    );
    return DISEASE_KNOWLEDGE_BASE[cleanKey] || {
      pathogen: 'Identified Crop Phytopathogen',
      symptoms: 'Observed foliar chlorotic or necrotic lesion pattern.',
      cultural_controls: ['Isolate affected plants and maintain strict canopy aeration.'],
      biological_controls: ['Apply biological biocontrol Trichoderma harzianum or Neem oil.'],
      chemical_treatments: ['Apply broad-spectrum protective fungicide (Mancozeb 75% WP @ 2.5 g/L).'],
      safety_precautions: 'Use protective gear and follow pre-harvest intervals.',
      source: 'ICAR Agronomic IPM Manual'
    };
  }

  getPestKnowledge(pestKey) {
    if (!pestKey) return PEST_KNOWLEDGE_BASE['Aphid'];
    const cleanKey = Object.keys(PEST_KNOWLEDGE_BASE).find(
      k => k.toLowerCase() === pestKey.toLowerCase() ||
           pestKey.toLowerCase().includes(k.toLowerCase())
    );
    return PEST_KNOWLEDGE_BASE[cleanKey] || PEST_KNOWLEDGE_BASE['Aphid'];
  }

  getSchemeKnowledge(schemeKey) {
    if (!schemeKey) return GOVT_SCHEMES_KNOWLEDGE_BASE['PM_KISAN'];
    const cleanKey = Object.keys(GOVT_SCHEMES_KNOWLEDGE_BASE).find(
      k => k.toLowerCase() === schemeKey.toLowerCase() ||
           schemeKey.toLowerCase().includes(k.toLowerCase())
    );
    return GOVT_SCHEMES_KNOWLEDGE_BASE[cleanKey] || null;
  }
}

module.exports = new RagKnowledgeService();
