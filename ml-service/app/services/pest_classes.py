"""
IP102 insect-pest classes and their mapping to IPM management groups.

IP102 (Wu et al., CVPR 2019) has 102 species/classes; label index i (0-based) in the
dataset corresponds to line i+1 of the official classes.txt
(https://github.com/xpwu95/IP102/blob/master/classes.txt).

Management advice in AgriVision is given per *group* (e.g. all aphid species share aphid
IPM practice), because species-level identification of small insects from a phone photo is
much less reliable than group-level identification, and the control practice is usually
the same within a group.
"""

# (official IP102 name, display name, management group)
IP102_CLASSES = [
    ('rice leaf roller', 'Rice leaf folder (Cnaphalocrocis medinalis)', 'Leaf-feeding Caterpillar'),
    ('rice leaf caterpillar', 'Rice leaf caterpillar', 'Leaf-feeding Caterpillar'),
    ('paddy stem maggot', 'Paddy stem maggot (Hydrellia)', 'Gall Midge & Maggot'),
    ('asiatic rice borer', 'Asiatic rice stem borer (Chilo suppressalis)', 'Stem Borer'),
    ('yellow rice borer', 'Yellow stem borer (Scirpophaga incertulas)', 'Stem Borer'),
    ('rice gall midge', 'Rice gall midge (Orseolia oryzae)', 'Gall Midge & Maggot'),
    ('Rice Stemfly', 'Rice stem fly', 'Gall Midge & Maggot'),
    ('brown plant hopper', 'Brown planthopper (Nilaparvata lugens)', 'Planthopper'),
    ('white backed plant hopper', 'White-backed planthopper (Sogatella furcifera)', 'Planthopper'),
    ('small brown plant hopper', 'Small brown planthopper (Laodelphax striatellus)', 'Planthopper'),
    ('rice water weevil', 'Rice water weevil', 'Weevil'),
    ('rice leafhopper', 'Rice green leafhopper (Nephotettix)', 'Leafhopper'),
    ('grain spreader thrips', 'Rice thrips', 'Thrips'),
    # Sample images show the rice skipper (Parnara guttata) adult and its leaf-rolling larva.
    ('rice shell pest', 'Rice skipper (Parnara guttata)', 'Leaf-feeding Caterpillar'),
    ('grub', 'White grub', 'White Grub & Soil Pest'),
    ('mole cricket', 'Mole cricket', 'White Grub & Soil Pest'),
    ('wireworm', 'Wireworm', 'White Grub & Soil Pest'),
    ('white margined moth', 'White-margined moth', 'Leaf-feeding Caterpillar'),
    ('black cutworm', 'Black cutworm (Agrotis ipsilon)', 'Cutworm'),
    ('large cutworm', 'Large cutworm', 'Cutworm'),
    ('yellow cutworm', 'Yellow cutworm (Agrotis segetum)', 'Cutworm'),
    ('red spider', 'Red spider mite', 'Mite'),
    ('corn borer', 'Maize stem borer', 'Stem Borer'),
    ('army worm', 'Armyworm (Mythimna separata)', 'Armyworm'),
    ('aphids', 'Aphids', 'Aphid'),
    ('Potosiabre vitarsis', 'Flower chafer (Protaetia brevitarsis)', 'Beetle'),
    ('peach borer', 'Peach / castor fruit borer (Conogethes punctiferalis)', 'Fruit Borer'),
    ('english grain aphid', 'English grain aphid', 'Aphid'),
    ('green bug', 'Greenbug aphid', 'Aphid'),
    ('bird cherry-oataphid', 'Bird cherry-oat aphid', 'Aphid'),
    ('wheat blossom midge', 'Wheat blossom midge', 'Gall Midge & Maggot'),
    ('penthaleus major', 'Winter grain mite (Penthaleus major)', 'Mite'),
    ('longlegged spider mite', 'Long-legged spider mite', 'Mite'),
    ('wheat phloeothrips', 'Wheat thrips', 'Thrips'),
    ('wheat sawfly', 'Wheat sawfly', 'Leaf-feeding Caterpillar'),
    ('cerodonta denticornis', 'Cereal leaf miner (Cerodontha denticornis)', 'Leaf Miner'),
    ('beet fly', 'Beet leaf miner fly', 'Leaf Miner'),
    ('flea beetle', 'Flea beetle', 'Beetle'),
    ('cabbage army worm', 'Cabbage armyworm (Mamestra brassicae)', 'Armyworm'),
    ('beet army worm', 'Beet armyworm (Spodoptera exigua)', 'Armyworm'),
    ('Beet spot flies', 'Beet spot fly', 'Leaf Miner'),
    ('meadow moth', 'Beet webworm / meadow moth', 'Leaf-feeding Caterpillar'),
    ('beet weevil', 'Beet weevil', 'Weevil'),
    ('sericaorient alismots chulsky', 'Oriental chafer (Serica orientalis)', 'White Grub & Soil Pest'),
    ('alfalfa weevil', 'Alfalfa weevil', 'Weevil'),
    ('flax budworm', 'Flax budworm (Heliothis)', 'Bollworm'),
    ('alfalfa plant bug', 'Alfalfa plant bug', 'Plant Bug'),
    ('tarnished plant bug', 'Tarnished plant bug', 'Plant Bug'),
    ('Locustoidea', 'Grasshopper / locust', 'Grasshopper'),
    ('lytta polita', 'Blister beetle (Lytta)', 'Beetle'),
    ('legume blister beetle', 'Legume blister beetle', 'Beetle'),
    ('blister beetle', 'Blister beetle', 'Beetle'),
    ('therioaphis maculata Buckton', 'Spotted alfalfa aphid', 'Aphid'),
    ('odontothrips loti', 'Legume thrips (Odontothrips loti)', 'Thrips'),
    ('Thrips', 'Thrips', 'Thrips'),
    ('alfalfa seed chalcid', 'Alfalfa seed chalcid', 'Other Insect'),
    ('Pieris canidia', 'Cabbage white butterfly (Pieris canidia)', 'Leaf-feeding Caterpillar'),
    ('Apolygus lucorum', 'Green plant bug (Apolygus lucorum)', 'Plant Bug'),
    ('Limacodidae', 'Slug caterpillar (Limacodidae)', 'Leaf-feeding Caterpillar'),
    ('Viteus vitifoliae', 'Grape phylloxera', 'Other Insect'),
    ('Colomerus vitis', 'Grape erineum mite', 'Mite'),
    ('Brevipoalpus lewisi McGregor', 'False spider mite (Brevipalpus)', 'Mite'),
    ('oides decempunctata', 'Grape leaf beetle (Oides decempunctata)', 'Beetle'),
    ('Polyphagotars onemus latus', 'Broad mite (Polyphagotarsonemus latus)', 'Mite'),
    ('Pseudococcus comstocki Kuwana', 'Comstock mealybug', 'Mealybug'),
    ('parathrene regalis', 'Grape clearwing borer', 'Stem Borer'),
    ('Ampelophaga', 'Grape hawk moth caterpillar', 'Leaf-feeding Caterpillar'),
    ('Lycorma delicatula', 'Spotted lanternfly', 'Planthopper'),
    ('Xylotrechus', 'Grape trunk borer (Xylotrechus)', 'Stem Borer'),
    ('Cicadella viridis', 'Green leafhopper (Cicadella viridis)', 'Leafhopper'),
    ('Miridae', 'Mirid bug', 'Plant Bug'),
    ('Trialeurodes vaporariorum', 'Greenhouse whitefly', 'Whitefly'),
    ('Erythroneura apicalis', 'Grape leafhopper', 'Leafhopper'),
    ('Papilio xuthus', 'Citrus swallowtail caterpillar', 'Leaf-feeding Caterpillar'),
    ('Panonchus citri McGregor', 'Citrus red mite', 'Mite'),
    ('Phyllocoptes oleiverus ashmead', 'Citrus rust mite', 'Mite'),
    ('Icerya purchasi Maskell', 'Cottony cushion scale', 'Scale Insect'),
    ('Unaspis yanonensis', 'Arrowhead scale', 'Scale Insect'),
    ('Ceroplastes rubens', 'Red wax scale', 'Scale Insect'),
    ('Chrysomphalus aonidum', 'Florida red scale', 'Scale Insect'),
    ('Parlatoria zizyphus Lucus', 'Black parlatoria scale', 'Scale Insect'),
    ('Nipaecoccus vastalor', 'Spherical mealybug (Nipaecoccus)', 'Mealybug'),
    ('Aleurocanthus spiniferus', 'Orange spiny whitefly', 'Whitefly'),
    ('Tetradacus c Bactrocera minax', 'Chinese citrus fly (Bactrocera minax)', 'Fruit Fly'),
    ('Dacus dorsalis(Hendel)', 'Oriental fruit fly (Bactrocera dorsalis)', 'Fruit Fly'),
    ('Bactrocera tsuneonis', 'Japanese orange fly (Bactrocera tsuneonis)', 'Fruit Fly'),
    ('Prodenia litura', 'Tobacco caterpillar (Spodoptera litura)', 'Armyworm'),
    ('Adristyrannus', 'Fruit-piercing moth (Adris tyrannus)', 'Other Insect'),
    ('Phyllocnistis citrella Stainton', 'Citrus leaf miner', 'Leaf Miner'),
    ('Toxoptera citricidus', 'Brown citrus aphid', 'Aphid'),
    ('Toxoptera aurantii', 'Black citrus aphid', 'Aphid'),
    ('Aphis citricola Vander Goot', 'Spirea / green citrus aphid', 'Aphid'),
    ('Scirtothrips dorsalis Hood', 'Chilli thrips (Scirtothrips dorsalis)', 'Thrips'),
    ('Dasineura sp', 'Gall midge (Dasineura)', 'Gall Midge & Maggot'),
    ('Lawana imitata Melichar', 'Flatid planthopper (Lawana)', 'Planthopper'),
    ('Salurnis marginella Guerr', 'Flatid planthopper (Salurnis)', 'Planthopper'),
    ('Deporaus marginatus Pascoe', 'Mango leaf-cutting weevil', 'Weevil'),
    ('Chlumetia transversa', 'Mango shoot borer', 'Stem Borer'),
    ('Mango flat beak leafhopper', 'Mango hopper', 'Leafhopper'),
    ('Rhytidodera bowrinii white', 'Mango stem borer (Rhytidodera)', 'Stem Borer'),
    ('Sternochetus frigidus', 'Mango pulp weevil', 'Weevil'),
    ('Cicadellidae', 'Leafhopper (Cicadellidae)', 'Leafhopper'),
]

assert len(IP102_CLASSES) == 102

# Extra class trained from photos that contain no insect (plant leaves), so that a leaf
# photo is not forced into one of the 102 insect classes.
NO_PEST_CLASS = 'no_insect_visible'

PEST_MODEL_CLASSES = [c[0] for c in IP102_CLASSES] + [NO_PEST_CLASS]
SPECIES_DISPLAY = {c[0]: c[1] for c in IP102_CLASSES}
SPECIES_GROUP = {c[0]: c[2] for c in IP102_CLASSES}
PEST_GROUPS = sorted(set(SPECIES_GROUP.values()))
