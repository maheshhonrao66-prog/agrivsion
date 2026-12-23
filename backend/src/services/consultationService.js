/**
 * AgriVision AI - Intelligent Real-Time Agricultural Assistant (Consultation Service)
 * Implements:
 * 1. Multi-intent question understanding (15 categories + clarification + general)
 * 2. Real-time data integration (Weather from Open-Meteo, Mandi prices from Agmarknet)
 * 3. AgriVision AI module integration (Crop Rec, Fertilizer, Yield, Harvest, Vision, Copilot, Tasks)
 * 4. Grounded RAG knowledge retrieval from ICAR, SAUs, and Govt. Schemes
 * 5. Automatic multi-language support (English, Marathi मराठी, Hindi हिंदी)
 * 6. Configurable LLM provider with zero-latency offline Agronomic Expert Reasoner fallback
 * 7. Multi-turn conversation memory and DB persistence
 */

const farmContextService = require('./farmContextService');
const weatherService = require('./weatherService');
const marketService = require('./marketService');
const aiOrchestrator = require('./aiOrchestrator');
const ragKnowledgeService = require('./ragKnowledgeService');
const decisionEngine = require('./decisionEngine');
const llmService = require('./llmService');
const db = require('../db');
const { v4: uuidv4 } = require('uuid');

// Whole-word match for Devanagari terms (JS \b does not work for Devanagari).
const devWord = (...words) => new RegExp(`(?<![\\u0900-\\u097F])(?:${words.join('|')})(?![\\u0900-\\u097F])`);

/*
 * Crop names in English, Hindi and Marathi. Devanagari entries are word STARTS, because Marathi
 * and Hindi inflect the noun: कांदा -> कांद्याचा, गहू -> गव्हाचा, बटाटा -> बटाट्याचा. Stems that
 * also start unrelated words are matched as whole words instead (मका vs मकान, धान vs धान्य).
 */
const devStart = (...stems) => new RegExp(`(?<![\\u0900-\\u097F])(?:${stems.join('|')})`);
const CROP_PATTERNS = [
  ['Groundnut', /\b(groundnuts?|peanuts?)\b/, devStart('शेंगदाण', 'भुईमूग', 'मूंगफली', 'मुंगफली')],
  ['Moong', /\b(moong|mung|green gram)\b/, devStart('मूग', 'मूंग(?!फली)')],
  ['Urad', /\b(urad|black gram)\b/, devStart('उडीद', 'उड़द', 'उडद')],
  ['Tur (Pigeon pea)', /\b(tur|toor|arhar|pigeon ?peas?|red gram)\b/, devStart('तूर', 'तुरी', 'अरहर')],
  ['Gram / Chickpea', /\b(chickpeas?|chana|gram)\b/, devStart('हरभर', 'चना', 'चने', 'चण')],
  ['Tomato', /\btomato(es)?\b/, devStart('टोमॅट', 'टोमट', 'टमाट')],
  ['Onion', /\bonions?\b/, devStart('कांद', 'प्याज')],
  ['Potato', /\bpotato(es)?\b/, devStart('बटाट', 'आलू')],
  ['Rice', /\b(rice|paddy|dhan)\b/, devStart('भात', 'तांदूळ', 'तांदळ', 'चावल'), devWord('धान')],
  ['Wheat', /\bwheat\b/, devStart('गहू', 'गव्ह', 'गेहू')],
  ['Sugarcane', /\bsugar ?cane\b/, devStart('ऊस', 'उसाच', 'उसाल', 'गन्न')],
  ['Cotton', /\bcotton\b/, devStart('कापूस', 'कापस', 'कपास')],
  ['Soybean', /\b(soya?beans?|soya)\b/, devStart('सोयाबीन', 'सोयाबिन')],
  ['Maize', /\b(maize|corn)\b/, devStart('मक्या', 'मक्का', 'मक्के'), devWord('मका')],
  ['Pomegranate', /\bpomegranates?\b/, devStart('डाळिंब', 'अनार')],
  ['Chilli', /\b(chill?i(es)?|chilly|mirchi)\b/, devStart('मिरची', 'मिरच्या', 'मिर्च')],
  ['Garlic', /\bgarlic\b/, devStart('लसूण', 'लसण', 'लहसुन')],
  ['Grapes', /\bgrapes?\b/, devStart('द्राक्ष', 'अंगूर')],
  ['Banana', /\bbananas?\b/, devStart('केळ')],
  ['Bajra', /\b(bajra|pearl millet)\b/, devStart('बाजरी', 'बाजरा')],
  ['Jowar', /\b(jowar|sorghum)\b/, devStart('ज्वारी', 'ज्वार')],
  ['Mustard', /\bmustard\b/, devStart('मोहरी', 'सरसों', 'सरसो')],
  ['Brinjal', /\b(brinjals?|eggplants?|baingan)\b/, devStart('वांग', 'बैंगन')],
  ['Okra', /\b(okra|bhindi|ladies? fingers?)\b/, devStart('भेंडी', 'भिंडी')],
  ['Turmeric', /\b(turmeric|haldi)\b/, devStart('हळद', 'हल्दी')],
  ['Ginger', /\bginger\b/, devStart('अदरक')],
  ['Cauliflower', /\bcauliflowers?\b/, devStart('फ्लॉवर', 'फूलकोबी', 'फुलकोबी', 'फूलगोभी', 'फूल गोभी')],
  ['Cabbage', /\bcabbages?\b/, devStart('कोबी', 'पत्ता ?गोभी', 'पत्तागोभी')],
];

/** The crop named first in the message (by position), or null. */
function detectCropName(text) {
  let best = null;
  for (const [name, ...patterns] of CROP_PATTERNS) {
    for (const re of patterns) {
      const m = re.exec(text);
      if (m && (!best || m.index < best.index)) best = { name, index: m.index };
    }
  }
  return best ? best.name : null;
}

const CULTIVATION_RE = new RegExp([
  String.raw`\b(seed ?rate|seeding rate|seeds? per (acre|hectare|ha)|how much seeds?|sowing (time|date|window|season|method)|`
    + String.raw`when (should|do|can) i (sow|plant|transplant)|when to (sow|plant|transplant)|best time to (sow|plant|transplant)|`
    + String.raw`spacing|plant population|which variet(y|ies)|best variet(y|ies)|seed treatment)\b`,
  '(बीज दर|बीज की मात्रा|बियाणे किती|बियाण्याचे प्रमाण|पेरणी कधी|पेरणीची वेळ|पेरणीचा कालावधी|लागवड कधी|लागवडीची वेळ|'
    + 'बुवाई कब|बुआई कब|बुवाई का (सही )?समय|बुआई का (सही )?समय|रोपाई कब|कौन सी किस्म|कोणता वाण|कोणते वाण|बीजोपचार|बीज उपचार)',
].join('|'));

const LIVESTOCK_RE = new RegExp([
  String.raw`\b(cows?|cattle|calf|calves|buffalo(es)?|goats?|sheep|poultry|chickens?|hens?|broilers?|layers?|dairy|milk yield|`
    + String.raw`fodder|livestock|animal husbandry|veterinary|fish farming|fisheries|aquaculture|bee ?keeping|honey ?bees?|piggery)\b`,
  '(गाय|गाई|गायी|म्हैस|भैंस|बकरी|शेळी|मेंढी|भेड़|मुर्गी|कोंबडी|दूध उत्पादन|दुग्ध|पशुपालन|पशुधन|जनावर|चारा|मधमाशी|मधुमक्खी|मत्स्य|मछली पालन)',
].join('|'));

const NATURAL_FARMING_RE = /(\b(jee?vamr[iu]t|jivamr[iu]t|beejamr[iu]t|bijamr[iu]t|neemastra|brahmastra|agniastra|dashparni|natural farming|zero budget|zbnf|panchagavya)\b|जीवामृत|जीवामृत|बीजामृत|नीमास्त्र|निमास्त्र|ब्रह्मास्त्र|अग्नीअस्त्र|अग्निअस्त्र|दशपर्णी|पंचगव्य|नैसर्गिक शेती|प्राकृतिक खेती|शून्य बजट)/;

// Curated natural-farming preparations (widely published SPNF/ZBNF recipes, per acre).
const NATURAL_FARMING_GUIDE = {
  jeevamrut: {
    match: /jee?vamr[iu]t|jivamr[iu]t|जीवामृत|जीवामृत/,
    title: 'Jeevamrut (liquid microbial culture)',
    lines: [
      'Ingredients for 1 acre: 200 L water, 10 kg fresh desi cow dung, 5–10 L cow urine, 1–2 kg jaggery, 1–2 kg pulse (gram) flour, a handful of soil from the farm bund.',
      'Mix in a drum kept in shade, cover with a jute bag, and stir clockwise twice a day.',
      'It is ready in 2–4 days (summer) or 5–7 days (winter); use within about a week.',
      'Apply 200 L per acre with irrigation water, or spray filtered Jeevamrut diluted about 1:10 on the crop.',
    ],
  },
  beejamrut: {
    match: /beejamr[iu]t|bijamr[iu]t|बीजामृत/,
    title: 'Beejamrut (seed treatment)',
    lines: [
      'Ingredients: 20 L water, 5 kg cow dung, 5 L cow urine, 50 g lime, a handful of bund soil.',
      'Tie the dung in a cloth and soak it in the water overnight; squeeze it out, then mix in the urine, lime and soil.',
      'Coat the seed (or dip seedling roots) shortly before sowing, dry in shade and sow the same day.',
    ],
  },
  neemastra: {
    match: /neemastra|नीमास्त्र|निमास्त्र/,
    title: 'Neemastra (for sucking pests and small caterpillars)',
    lines: [
      'Ingredients: 100 L water, 5 L cow urine, 1 kg cow dung, 5 kg crushed neem leaves.',
      'Mix, cover, stir twice a day and let it ferment for 24–48 hours; filter before use.',
      'Spray undiluted on the crop in the evening. It works best on early infestations.',
    ],
  },
  dashparni: {
    match: /dashparni|दशपर्णी/,
    title: 'Dashparni ark (broad-spectrum botanical spray)',
    lines: [
      'Ten kinds of bitter/aromatic leaves (e.g. neem, custard apple, castor, papaya, karanj, calotropis, lantana, guava, bel, tulsi), about 2 kg each, crushed.',
      'Add 200 L water, 10 L cow urine, 2 kg cow dung, plus ginger, garlic, chilli and turmeric paste. Ferment for about 30–40 days, stirring twice a day.',
      'Filter and spray at 6–10 L in 200 L water per acre.',
    ],
  },
};

// Words that carry no topic meaning; used to judge whether a knowledge entry really
// matches the question (not just the crop name or a filler word).
const STOP_WORDS = new Set(('what which when where why how does should could would will can the and for with from that this '
  + 'there their about into your have has had are was were been being any some much many more most very also just than then '
  + 'them they you our use used using get give make made need want know tell please help my me is it in on of to do a an or '
  + 'crop crops farm farmer farming field plant plants leaf leaves best good right time today').split(' '));

const INTENT_RULES = [
  {
    intent: 'INTENT_IRRIGATION',
    strong: [
      /\b(irrigate|irrigation|watering|water requirement|how much water|when (should i|to) water|dry soil|soil moisture)\b/,
      /(सिंचन|सिंचाई|पाणी कधी|पाणी द्यावे|पाण्याची गरज|पानी कब|पानी की (जरूरत|आवश्यकता)|ओलावा)/,
    ],
    weak: [/\b(drip|sprinkler|moisture|water)\b/, /(ठिबक|तुषार|ड्रिप|फव्वारा|पाणी|पानी)/],
  },
  {
    intent: 'INTENT_MARKET',
    strong: [
      /\b(mandi|apmc|bhav|market price|mandi price|market rate)\b/,
      /(बाजारभाव|बाजार भाव|मंडी|एपीएमसी|थोक भाव)/,
    ],
    weak: [
      /\b(market|price|prices|rate|rates|wholesale|arrivals?|sell)\b/,
      /(बाजार|विक्री|एपीएमसी)/,
      devWord('भाव', 'दर', 'दाम', 'कीमत', 'भावात', 'दराने'),
    ],
  },
  {
    intent: 'INTENT_WEATHER',
    strong: [
      /\b(weather|forecast|will it rain|rainfall|safe for (foliar )?spray(ing)?)\b/,
      /(हवामान|पाऊस|पडेल|मौसम|बारिश|बरसात|पूर्वानुमान|गारपीट|ओलावृष्टि|फवारणीसाठी)/,
    ],
    weak: [
      /\b(rain|raining|temperature|humidity|monsoon|storm|wind|cloud)\b/,
      /(तापमान|आर्द्रता|अंदाज|ढग|वारा|नमी)/,
    ],
  },
  {
    intent: 'INTENT_SCHEMES',
    w: 5,
    strong: [
      /\b(scheme|schemes|subsidy|subsidies|pm kisan|pm-kisan|namo shetkari|fasal bima|pmfby|pmksy|kcc|yojana|mahadbt)\b/,
      /(योजना|अनुदान|सबसिडी|सब्सिडी|पीएम किसान|नमो शेतकरी|पीक विमा|फसल बीमा|महाडीबीटी|सरकारी लाभ)/,
    ],
    weak: [/\b(loan|grant|insurance)\b/, /(कर्ज|विमा|बीमा|शासन|सरकार)/],
  },
  {
    intent: 'INTENT_FERTILIZER',
    strong: [
      /\b(fertili[sz]ers?|fertili[sz]ation|urea|dap|potash|mop|ssp|top dress(ing)?|npk dose)\b/,
      /(खत|युरिया|डीएपी|पोटॅश|खाद|उर्वरक|यूरिया)/,
    ],
    weak: [
      /\b(nutrients?|dosage|dose|micronutrients?|zinc|iron|boron|sulphur|sulfur)\b/,
      /(मात्रा|डोस|सुक्ष्मअन्नद्रव्ये|पोषक तत्व|खुराक|सल्फर|झिंक|जिंक|लोह)/,
    ],
  },
  {
    intent: 'INTENT_WEED',
    strong: [
      /\b(weeds?|herbicides?|parthenium|weeding|sedge)\b/,
      /(तण|तणनाशक|गाजर गवत|निंदणी|खुरपणी|खरपतवार|खरपतवारनाशक|निराई)/,
    ],
    weak: [/\b(grass|eradication)\b/],
  },
  {
    intent: 'INTENT_DISEASE',
    strong: [
      /\b(disease|diseases|blight|fung(us|al|i)|rot|mosaic|wilt|mildew|rust|lesions?|concentric rings?|leaf spot)\b/,
      /(रोग|करपा|भुरी|तांबेरा|बीमारी|झुलसा|फफूंद|सड़न|उकठा|रतुआ|गेरुआ|कंडुआ|पाने पिवळी|पत्तियां पीली)/,
    ],
    weak: [
      /\b(yellow|yellowing|spots?|curling|leaves turning|rings?)\b/,
      /(पिवळेपणा|सड|डाग|चट्टे|धब्बा|पीले)/,
      devWord('मर'),
    ],
  },
  {
    intent: 'INTENT_PEST',
    strong: [
      /\b(pests?|insects?|caterpillars?|worms?|aphids?|whitefly|whiteflies|thrips|borers?|armyworms?|bollworms?|mites?|larvae?|grasshoppers?|locusts?)\b/,
      /(कीड|कीटक|अळी|मावा|तुडतुडे|पांढरी माशी|फुलकिडे|लष्करी|पोखरणारी|कीड़ा|इल्ली|सफेद मक्खी|माहू|तना छेदक|आर्मीवर्म|प्रादुर्भाव)/,
    ],
    weak: [/\b(bugs?|traps?|infestation)\b/, /(कीट)/],
  },
  {
    intent: 'INTENT_SOIL_HEALTH',
    strong: [
      /\b(soil test(ing)?|soil health|organic carbon|saline|salinity|alkaline|acidic|deficiency|deficiencies|chloro(sis|tic))\b/,
      /(माती परीक्षण|सामू|खारवट|सेंद्रिय कर्ब|मृदा|मिट्टी जांच|कमतरता|क्षारीय|अम्लीय|कमी के( क्या)? लक्षण)/,
    ],
    weak: [/\b(soil|ph|clay|loam|black soil|fertility)\b/, /(माती|जमीन|मिट्टी|पीएच|उपजाऊ)/],
  },
  {
    intent: 'INTENT_CROP_REC',
    w: 5,
    strong: [
      /\b(which crops?|best crops?|suitable crops?|crop recommendation|recommend (a )?crops?|what (should|can) i (sow|grow|plant|cultivate))\b/,
      /(कोणते पीक|कोणती पिके|पीक निवड|पिकाची निवड|काय पेरावे|काय लावावे|पीक योग्य|कौन सी फसल|फसल सलाह|क्या (बोएं|बोना|बोयें|उगाएं)|उपयुक्त फसल)/,
    ],
    weak: [/\b(recommend|selection|profitable)\b/, /(लाभदायक|फायदेशीर)/],
  },
  {
    intent: 'INTENT_YIELD',
    strong: [
      /\b(yield|how many quintals|how much (production|produce)|expected production|tonnes per acre)\b/,
      /(पैदावार|उपज|किती उत्पादन|उत्पादन किती|उत्पादन कितना|उतारा)/,
    ],
    weak: [/\b(production|quintals?|output)\b/, /(उत्पादन|क्विंटल|उत्पन्न|किती होईल)/],
  },
  {
    intent: 'INTENT_HARVEST',
    strong: [
      /\b(when (should i|to) (harvest|pick|cut)|harvest(ing)? time|ready to (harvest|cut|pick)|harvest date)\b/,
      /(काढणी|तोडणी|कापणी|कटाई|कटनी|कब काटें|तुड़ाई|परिपक्वता|खुदाई)/,
    ],
    weak: [/\b(harvest|harvesting|maturity|mature|picking|cutting)\b/, /(पक्व|सही समय|कधी करावी)/],
  },
  {
    intent: 'INTENT_FARM_COPILOT',
    strong: [
      /\b(what should i do today|today'?s (tasks|work|operations)|copilot|farm tasks|priority (tasks|operations))\b/,
      /(आज काय करावे|काय काम|आजचे काम|आजची कामे|शेती कामे|आज शेतात|आज क्या करें|खेत का काम|मुख्य कार्य|आज खेत में|कार्य योजना)/,
    ],
    weak: [/\b(today|tasks?|calendar|schedule|activity|operations)\b/, /(कॅलेंडर|नियोजन|आज)/],
  },
  {
    intent: 'INTENT_REPORTS',
    strong: [
      /\b(previous (report|scan|prediction)s?|reports?|history|past predictions?|last scan|my results)\b/,
      /(मागील अहवाल|इतिहास|जुना निकाल|माझे स्कॅन|पिछली रिपोर्ट|पिछला परिणाम|अहवाल)/,
    ],
  },
];

class ConsultationService {
  /**
   * Detect user's language: 'mr' (Marathi), 'hi' (Hindi), or 'en' (English)
   */
  detectLanguage(text, preferred = 'en') {
    if (!text) return preferred;
    // Words only one of the two languages uses ("भाव" is in both, so it decides nothing).
    // Counted, so one shared-looking word cannot outvote a sentence's grammar.
    const count = (re) => (text.match(re) || []).length;
    const mr = count(/[\u0933]/g) + count(/(काय|करावे|कधी|शेतात|पिकाला|पाऊस|खत|पाणी|हवामान|कशी|आहे|आहेत|नाही|किती|टोमॅटो|कांद|ऊस|भात|गहू|गव्ह|हरभरा|तण|बटाट|आजचा|दर किती|साठी|मध्ये)/g);
    const hi = count(/(क्या|है|हैं|कैसे|बताएं|बताइए|बताओ|करें|करना|चाहिए|कब|मेरी|मेरा|मेरे|में|गेहूं|गेहूँ|प्याज|कपास|टमाटर|आलू|पानी|खेत|बारिश|फसल)/g);
    if (mr || hi) {
      if (mr > hi) return 'mr';
      if (hi > mr) return 'hi';
      return preferred === 'mr' || preferred === 'hi' ? preferred : 'mr';
    }
    // Hindi Devanagari or keywords
    if (/[\u0900-\u097F]/.test(text)) {
      if (preferred === 'mr') return 'mr';
      return 'hi';
    }
    return preferred || 'en';
  }

  /**
   * Intent classifier for 15 agricultural categories (English, Hindi, Marathi).
   *
   * Every intent has "strong" phrases (unambiguous, weight `w`, default 3) and
   * "weak" words (weight 1). The highest total wins; ties go to the earlier rule.
   * Short Devanagari words that occur inside unrelated words (भाव in प्रादुर्भाव,
   * दर, मर) are matched only as whole words via devWord().
   */
  detectIntent(message = '') {
    const text = message.toLowerCase().trim();
    if (!text) return 'INTENT_GENERAL_AGRI';

    // Concept questions ("What is NPK?") are educational, whatever keywords they contain.
    if (
      /\b(what is npk|what is compost|what is vermicompost|what is mulch|what is crop rotation|what is ipm)\b/i.test(text) ||
      (text.includes('npk') && (text.includes('what') || text.includes('meaning') || text.includes('concept') || text.includes('काय') || text.includes('क्या') || text.includes('समजावून'))) ||
      (text.includes('गांडूळ') && (text.includes('कसे') || text.includes('पद्धत'))) ||
      (text.includes('फेरपालट') && (text.includes('महत्त्व') || text.includes('काय'))) ||
      (text.includes('वर्मीकम्पोस्ट') && (text.includes('विधि') || text.includes('क्या')))
    ) {
      return 'INTENT_GENERAL_AGRI';
    }

    // Cultivation-practice questions ("seed rate", "when to sow", "spacing") are not price
    // or yield-model questions, even though they contain words like "rate".
    if (CULTIVATION_RE.test(text)) return 'INTENT_GENERAL_AGRI';
    // Livestock, dairy, poultry, fisheries and natural-farming preparations have no
    // dedicated handler; never route them to the crop yield model or mandi prices.
    if (LIVESTOCK_RE.test(text) || NATURAL_FARMING_RE.test(text)) return 'INTENT_GENERAL_AGRI';

    let best = null;
    let bestScore = 0;
    for (const rule of INTENT_RULES) {
      let score = 0;
      for (const re of rule.strong) if (re.test(text)) score += rule.w || 3;
      for (const re of rule.weak || []) if (re.test(text)) score += 1;
      if (score > bestScore) { best = rule.intent; bestScore = score; }
    }
    return best || 'INTENT_GENERAL_AGRI';
  }

  /**
   * Extract key agricultural entities from message
   */
  extractEntities(message = '') {
    const text = message.toLowerCase();
    const entities = {
      crop: null,
      commodity: null,
      location: null,
      isTomorrow: text.includes('tomorrow') || text.includes('उद्या') || text.includes('कल'),
      isNextWeek: text.includes('week') || text.includes('आठवडा') || text.includes('हफ्ता'),
    };

    const crop = detectCropName(text);
    if (crop) {
      entities.crop = crop;
      entities.commodity = crop;
    }

    const locations = ['pune', 'nashik', 'baramati', 'nagpur', 'solapur', 'kolhapur', 'aurangabad', 'sambhajinagar', 'amravati', 'mumbai', 'sangli', 'satara'];
    for (const loc of locations) {
      if (text.includes(loc)) {
        entities.location = loc.charAt(0).toUpperCase() + loc.slice(1);
        break;
      }
    }

    return entities;
  }

  /**
   * Main entrypoint for processing any farmer query
   */
  async processFarmerMessage({ farmId, userId, message, language = 'en', imageFile = null }) {
    if (!message && !imageFile) {
      throw new Error('Message or image is required for consultation');
    }

    // 1. Detect language automatically if user wrote in native script
    const activeLang = this.detectLanguage(message, language);
    const intent = imageFile ? 'INTENT_IMAGE_SCAN' : this.detectIntent(message || '');
    const entities = this.extractEntities(message || '');

    // 2. Fetch authenticated Farm Context
    let context = null;
    if (farmId) {
      try {
        context = await farmContextService.getFullFarmContext(farmId, userId);
      } catch (e) {
        console.warn('[ConsultationService] Context fetch error:', e.message);
      }
    }

    const L = (en, hi, mr) => this.L(activeLang, en, hi, mr);
    // Never assume a crop: use the one named in the message or the farm's active crop.
    const knownCrop = entities.crop || context?.activeCrop?.cropName || null;
    const activeCropName = knownCrop || L('your crop', 'आपकी फसल', 'आपले पीक');
    let responseText = '';
    let evidenceData = null;
    let followUpSuggestions = [];
    // Set when the rule-based handler has no grounded answer for this question.
    let unanswered = false;

    // ---------------------------------------------------------
    // HANDLER 1: IMAGE VISION SCAN (Computer Vision)
    // ---------------------------------------------------------
    if (intent === 'INTENT_IMAGE_SCAN') {
      const scan = await aiOrchestrator.universalCropScan({
        farmId,
        userId,
        cropCycleId: context?.activeCrop?.id,
        imageFile,
      });

      if (scan.status === 'success') {
        const ra = scan.recommendedAction || {};
        const lines = [
          `🔬 **${L('Leaf scan result', 'पत्ती स्कैन परिणाम', 'पान स्कॅन निकाल')}:** ${scan.title}`,
          `• ${L('Model confidence', 'मॉडल विश्वसनीयता', 'मॉडेल खात्री')}: ${scan.confidencePct}%`
            + (scan.hasDisease ? ` | ${L('Severity (estimate)', 'गंभीरता (अनुमान)', 'तीव्रता (अंदाज)')}: ${scan.severity}` : ''),
        ];
        if (scan.hasDisease) {
          if (ra.cultural?.length) lines.push(`\n**${L('Field management', 'कृषि प्रबंधन', 'मशागतीचे उपाय')}:** ${ra.cultural.join('; ')}`);
          if (ra.biological?.length) lines.push(`**${L('Biological control', 'जैविक नियंत्रण', 'जैविक नियंत्रण')}:** ${ra.biological.join('; ')}`);
          if (ra.chemical?.length) lines.push(`**${L('Chemical control', 'रासायनिक नियंत्रण', 'रासायनिक नियंत्रण')}:** ${ra.chemical.join('; ')}`);
          lines.push(`\n⚠️ ${L(
            'Confirm with your local KVK or agriculture officer before spraying, and follow the product label.',
            'छिड़काव से पहले स्थानीय KVK/कृषि अधिकारी से पुष्टि करें और उत्पाद लेबल के निर्देशों का पालन करें।',
            'फवारणीपूर्वी जवळच्या KVK/कृषी अधिकाऱ्याकडून खात्री करा आणि उत्पादनाच्या लेबलवरील सूचना पाळा.'
          )}`);
        } else {
          lines.push(L('No disease was detected on this leaf. Keep scouting regularly.', 'इस पत्ती पर कोई रोग नहीं मिला। नियमित निगरानी जारी रखें।', 'या पानावर रोग आढळला नाही. नियमित पाहणी सुरू ठेवा.'));
        }
        lines.push(`\n_${L('To identify an insect, upload a close-up of it on the Pest Identification page.', 'कीट पहचानने के लिए उसकी नज़दीकी फोटो कीट पहचान पेज पर अपलोड करें।', 'कीड ओळखण्यासाठी तिचा जवळून काढलेला फोटो कीड ओळख पानावर अपलोड करा.')}_`);
        responseText = lines.join('\n');
        evidenceData = scan.evidence || null;
      } else {
        const cands = (scan.topCandidates || []).slice(0, 2)
          .map((c) => `${c.common_name} (${Math.round(c.probability * 100)}%)`).join(', ');
        responseText = `🔬 ${scan.message || L('The image could not be analysed.', 'छवि का विश्लेषण नहीं हो सका।', 'प्रतिमेचे विश्लेषण होऊ शकले नाही.')}`
          + (cands ? `\n\n${L('Closest matches (not reliable)', 'निकटतम मिलान (विश्वसनीय नहीं)', 'जवळचे पर्याय (विश्वसनीय नाहीत)')}: ${cands}` : '')
          + `\n\n📷 ${L(
            'Tip: photograph one affected leaf in daylight so it fills the frame.',
            'सुझाव: दिन के उजाले में एक प्रभावित पत्ती का नज़दीक से फोटो लें।',
            'टीप: दिवसाच्या प्रकाशात एका बाधित पानाचा जवळून फोटो घ्या.'
          )}`;
        evidenceData = { status: scan.status };
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['फवारणीसाठी आज हवामान अनुकूल आहे का?', 'पुढील आठवड्यात काय काळजी घ्यावी?', 'माझ्या पिकाला कोणते खत द्यावे?']
        : activeLang === 'hi'
        ? ['क्या आज छिड़काव के लिए मौसम सही है?', 'फसल को आगे कैसे बचाएं?', 'मेरी फसल के लिए कौन सी खाद सही है?']
        : ['Is today suitable for spraying?', 'How can I prevent reinfection?', 'What fertilizer does my crop need?'];
    }

    // ---------------------------------------------------------
    // HANDLER 2: REAL-TIME WEATHER FORECASTS
    // ---------------------------------------------------------
    else if (intent === 'INTENT_WEATHER') {
      const weather = farmId
        ? await weatherService.getWeather({ farmId })
        : weatherService.getUnavailableWeather(L('No farm selected.', 'कोई खेत नहीं चुना गया।', 'शेत निवडलेले नाही.'));

      if (weather.status === 'ANALYSIS_COMPLETE') {
        const c = weather.current;
        const day = entities.isTomorrow ? (weather.dailyForecast[1] || weather.dailyForecast[0]) : weather.dailyForecast[0];
        const dayLabel = entities.isTomorrow ? L('Tomorrow', 'कल', 'उद्या') : L('Today', 'आज', 'आज');
        responseText = `🌦️ **${L('Weather', 'मौसम', 'हवामान')}: ${c.locationName}**\n\n`
          + `• ${L('Now', 'अभी', 'सध्या')}: ${c.temperatureC}°C, ${c.condition}, ${L('humidity', 'आर्द्रता', 'आर्द्रता')} ${c.humidityPct}%, ${L('wind', 'हवा', 'वारा')} ${c.windSpeedKmh} km/h\n`
          + (day ? `• ${dayLabel}: ${day.tempMinC}–${day.tempMaxC}°C, ${L('chance of rain', 'वर्षा की संभावना', 'पावसाची शक्यता')} ${day.rainProbPct ?? 0}%, ${L('expected rain', 'संभावित वर्षा', 'अपेक्षित पाऊस')} ${day.rainfallMm ?? 0} mm\n` : '')
          + `\n🚜 ${L('Spraying', 'छिड़काव', 'फवारणी')}: ${weather.agronomicAdvisory.sprayingWindow.advice}\n`
          + `💧 ${L('Irrigation', 'सिंचाई', 'पाणी')}: ${weather.agronomicAdvisory.irrigationPlan.advice}`;
        evidenceData = { source: weather.source, timestamp: weather.timestamp };
      } else {
        responseText = L(
          `Live weather is not available right now (${weather.message}).`,
          `अभी लाइव मौसम उपलब्ध नहीं है (${weather.message})।`,
          `सध्या थेट हवामान उपलब्ध नाही (${weather.message}).`
        );
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['उद्या पाऊस पडेल का?', 'माझ्या पिकाला आज पाणी द्यावे का?', 'आज फवारणी करता येईल का?']
        : activeLang === 'hi'
        ? ['कल बारिश होगी क्या?', 'क्या आज खेत में पानी देना चाहिए?', 'क्या आज कीटनाशक का छिड़काव सुरक्षित है?']
        : ['Will it rain tomorrow?', 'Should I irrigate my crops today?', 'Is wind speed safe for spraying?'];
    }

    // ---------------------------------------------------------
    // HANDLER 3: REAL-TIME MANDI RATES & MARKET TRENDS
    // ---------------------------------------------------------
    else if (intent === 'INTENT_MARKET') {
      const commodity = knownCrop;
      if (!commodity) {
        responseText = L(
          'Which crop price would you like? For example: "onion price" or "soybean rate".',
          'किस फसल का भाव चाहिए? उदाहरण: "प्याज का भाव" या "सोयाबीन रेट"।',
          'कोणत्या पिकाचा भाव हवा आहे? उदा. "कांद्याचा भाव" किंवा "सोयाबीन दर".'
        );
      } else {
        const state = context?.location?.state || null;
        const sum = await marketService.priceSummary(commodity, state, 5);
        if (sum) {
          const inr = (v) => `₹${Number(v).toLocaleString('en-IN')}`;
          const perKg = (v) => `₹${(Number(v) / 100).toFixed(1)}/kg`;
          const lines = [
            `🏪 **${sum.commodity}: ${L('mandi prices', 'मंडी भाव', 'बाजारभाव')} (${sum.date})**`,
            '',
            `• ${L('Typical price across India', 'पूरे भारत में सामान्य भाव', 'संपूर्ण भारतातील सर्वसाधारण भाव')}: **${inr(sum.median)}/${L('quintal', 'क्विंटल', 'क्विंटल')}** (${perKg(sum.median)}), `
              + L(`median of ${sum.mandis} mandis`, `${sum.mandis} मंडियों का माध्यिका भाव`, `${sum.mandis} बाजार समित्यांचा मध्य भाव`),
            `• ${L('Most mandis were between', 'अधिकतर मंडियों में भाव', 'बहुतेक बाजारांत भाव')} ${inr(sum.p10)} – ${inr(sum.p90)}`,
          ];
          if (sum.local.length) {
            lines.push('', `**${L(`Mandis in ${state}`, `${state} की मंडियाँ`, `${state} मधील बाजार`)}:**`);
            for (const o of sum.local) {
              lines.push(`• ${o.market_mandi} (${o.district}): ${inr(o.modal_price)} (${L('min', 'न्यूनतम', 'किमान')} ${inr(o.min_price)}, `
                + `${L('max', 'अधिकतम', 'कमाल')} ${inr(o.max_price)}), ${String(o.day).slice(0, 10)}`);
            }
          } else if (state) {
            lines.push('', L(`No mandi in ${state} reported ${sum.commodity} in the last week.`,
              `पिछले सप्ताह ${state} की किसी मंडी ने ${sum.commodity} का भाव नहीं भेजा।`,
              `गेल्या आठवड्यात ${state} मधील कोणत्याही बाजाराने ${sum.commodity} चा भाव नोंदवला नाही.`));
          }
          lines.push('', L('See Market Prices for the 14-day likely price range.', '14 दिनों की संभावित भाव सीमा के लिए "मंडी भाव" पेज देखें।',
            '14 दिवसांच्या संभाव्य भावासाठी "बाजारभाव" पान पहा.'), `${L('Source', 'स्रोत', 'स्रोत')}: Agmarknet (data.gov.in)`);
          responseText = lines.join('\n');
          evidenceData = { source: 'Agmarknet (data.gov.in)', latestDate: sum.date, mandis: sum.mandis };
        } else if (marketService.isConfigured) {
          responseText = L(
            `No mandi price records for ${commodity} have been collected yet.`,
            `${commodity} के लिए अभी तक कोई मंडी भाव दर्ज नहीं है।`,
            `${commodity} साठी अद्याप बाजारभाव नोंदी उपलब्ध नाहीत.`
          );
        } else {
          responseText = L(
            'Live mandi prices are not configured on this server yet.',
            'इस सर्वर पर लाइव मंडी भाव अभी सक्षम नहीं हैं।',
            'या सर्व्हरवर थेट बाजारभाव अद्याप सुरू केलेले नाहीत.'
          );
        }
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['कांद्याचे आजचे भाव काय आहेत?', 'सोयाबीनचा दर काय आहे?', 'टोमॅटोचे भाव काय आहेत?']
        : activeLang === 'hi'
        ? ['प्याज का आज का मंडी भाव क्या है?', 'सोयाबीन का वर्तमान रेट क्या है?', 'टमाटर का भाव क्या है?']
        : ['What is the onion market price today?', 'Show soybean prices', 'What is the tomato price?'];
    }

    // ---------------------------------------------------------
    // HANDLER 4: FERTILIZER RECOMMENDATION (STCR Scientific)
    // ---------------------------------------------------------
    else if (intent === 'INTENT_FERTILIZER') {
      const r = farmId
        ? await aiOrchestrator.adviseFertilizer({ farmId, userId, cropName: knownCrop || undefined })
        : { status: 'insufficient_data', message: L('Select a farm first.', 'पहले खेत चुनें।', 'आधी शेत निवडा.') };

      if (r.status === 'success') {
        const rec = r.fertilizer_recommendation || {};
        const st = rec.stage_application || {};
        const s = r.soil_inputs_used || {};
        responseText = `🧪 **${L('Fertilizer plan', 'उर्वरक योजना', 'खत नियोजन')}: ${r.crop} (${r.growth_stage}), ${r.farm_area_acres} ${L('acres', 'एकड़', 'एकर')}**\n\n`
          + `• ${L('Season total', 'पूरे मौसम की मात्रा', 'संपूर्ण हंगामाची मात्रा')}: Urea ${rec.urea_kg} kg, DAP ${rec.dap_kg} kg, MOP ${rec.mop_kg} kg\n`
          + (st.action_note ? `• ${L('This stage', 'इस अवस्था में', 'या अवस्थेत')}: ${st.action_note}\n` : '')
          + `\n${L('Based on your soil test', 'आपकी मिट्टी जांच के आधार पर', 'आपल्या माती परीक्षणावर आधारित')}: N ${s.soil_n_kg_ha}, P ${s.soil_p_kg_ha}, K ${s.soil_k_kg_ha} kg/ha, pH ${s.soil_ph}; `
          + `${L('target yield', 'लक्ष्य उपज', 'लक्ष्य उत्पादन')} ${r.target_yield_q_per_acre} q/acre.`
          + (r.rule_note ? `\n⚠️ ${r.rule_note}` : '')
          + (Array.isArray(r.warnings) && r.warnings.length ? `\n⚠️ ${r.warnings.join('\n⚠️ ')}` : '');
        evidenceData = r.evidence || null;
      } else {
        // No farm-specific dose. Still give the general recommendation for the crop when we
        // have one, and let the language model (if configured) answer the question fully.
        const general = knownCrop ? ragKnowledgeService.getCropKnowledge(knownCrop) : null;
        unanswered = !general;
        responseText = (general ? `🧪 **${knownCrop}: ${L('general fertilizer recommendation', 'सामान्य उर्वरक अनुशंसा', 'सर्वसाधारण खत शिफारस')}**\n`
          + `• ${general.npk_recommendation_kg_per_acre}\n`
          + `_${L('Package-of-practices value, not adjusted to your soil test.', 'सामान्य अनुशंसा; आपकी मिट्टी जांच के अनुसार समायोजित नहीं।', 'सर्वसाधारण शिफारस; आपल्या माती परीक्षणानुसार बदललेली नाही.')}_\n\n` : '')
          + `${L('For a dose calculated for your field:', 'आपके खेत के लिए गणना की गई मात्रा के लिए:', 'आपल्या शेतासाठी अचूक मात्रेसाठी:')} `
          + L(
            'Add a soil test (N, P, K, pH) and your crop with a target yield in My Farms, or use the Fertilizer Advisor page.',
            'My Farms में मिट्टी जांच (N, P, K, pH) और लक्ष्य उपज सहित फसल जोड़ें, या Fertilizer Advisor पेज का उपयोग करें।',
            'My Farms मध्ये माती परीक्षण (N, P, K, pH) आणि लक्ष्य उत्पादनासह पीक जोडा, किंवा Fertilizer Advisor पान वापरा.'
          );
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['सूक्ष्म अन्नद्रव्ये (झिंक/बोरॉन) कधी द्यावे?', 'सेंद्रिय खत किती वापरावे?', 'NPK म्हणजे काय?']
        : activeLang === 'hi'
        ? ['सूक्ष्म पोषक तत्व (जिंक/बोरॉन) कब दें?', 'जैविक खाद कितनी डालनी चाहिए?', 'NPK का क्या अर्थ है?']
        : ['When should I apply micronutrients (Zinc/Boron)?', 'How much organic manure is needed?', 'What is NPK?'];
    }

    // ---------------------------------------------------------
    // HANDLER 5: WEED IDENTIFICATION & MANAGEMENT
    // ---------------------------------------------------------
    else if (intent === 'INTENT_WEED') {
      const crop = activeCropName;

      if (activeLang === 'mr') {
        responseText = `🌿 **${crop} शेतातील एकात्मिक तण व्यवस्थापन (Integrated Weed Management):**\n\n` +
          `• **तण-पीक स्पर्धा काळ:** पेरणीनंतरचे पहिले १५ ते ३० दिवस पिकासाठी अत्यंत संवेदनशील असतात. या काळात शेत तणमुक्त ठेवणे अनिवार्य आहे.\n\n` +
          `🌾 **व्यवस्थापन पद्धती:**\n` +
          `1. **मशागतीचे उपाय (Cultural):**\n` +
          `   - पेरणीनंतर २०-२५ दिवसांनी खुरपणी किंवा कोळपणी करावी.\n` +
          `   - उन्हाळ्यात जमिनीची खोल नांगरट केल्याने लव्हाळा आणि हरळीच्या गाठी उन्हाने नष्ट होतात.\n` +
          `   - सेंद्रिय पालापाचोळा किंवा काळ्या प्लास्टिकचे मल्चिंग (Mulching) वापरल्यास तणांचे प्रमाण ८०% कमी होते.\n\n` +
          `2. **रासायनिक तणनाशक (Chemical Herbicides):**\n` +
          `   - **उगवणीपूर्वी (Pre-emergence):** पेंडीमेथॅलिन ३०% EC (Pendimethalin @ १ ते १.२५ लिटर प्रति एकर) पेरणीनंतर ४८ तासांच्या आत ओलसर जमिनीत फवारावे.\n` +
          `   - **सोयाबीन/कडधान्य उगवणीनंतर:** इमाझेथापायर १०% SL (Imazethapyr @ ३००-४०० मिली प्रति एकर) १५-२० दिवसांनी तणे २-४ पानांवर असताना फवारावे.\n` +
          `   - **गाजर गवत (Parthenium):** बांधावरील गाजर गवतावर ग्लायफोसेट ४१% SL (Glyphosate @ १०-१५ मिली/लिटर) फुलोऱ्यापूर्वी फवारावे.\n\n` +
          `⚠️ **खबरदारी:** तणनाशक फवारताना फ्लॅट फॅन (कट नोजल) वापरावा. फवारणीच्या वेळी जमिनीत पुरेसा ओलावा असावा. मुख्य पिकावर फवारा उडणार नाही याची काळजी घ्या.`;
      } else if (activeLang === 'hi') {
        responseText = `🌿 **${crop} में एकीकृत खरपतवार प्रबंधन (IWM Protocol):**\n\n` +
          `• **क्रांतिक स्पर्धा अवधि:** बुवाई के बाद प्रथम 15 से 30 दिन फसल के लिए अति संवेदनशील होते हैं।\n\n` +
          `🌾 **नियंत्रण के प्रमुख उपाय:**\n` +
          `1. **यांत्रिक एवं जैविक नियंत्रण:**\n` +
          `   - बुवाई के 20-25 दिन बाद खुरपी या व्हील हो से निराई-गुड़ाई करें।\n` +
          `   - खरपतवारों को रोकने के लिए प्लास्टिक मल्चिंग या पुआल की मल्च का प्रयोग करें।\n\n` +
          `2. **रासायनिक शाकनाशी (Herbicides):**\n` +
          `   - **जमाव पूर्व (Pre-emergence):** पेंडीमेथालिन 30% EC (1.0 - 1.25 लीटर/एकड़) बुवाई के तुरंत बाद 48 घंटे के भीतर नमी वाली मिट्टी में स्प्रे करें।\n` +
          `   - **जमाव पश्चात (Post-emergence):** सोयाबीन व दलहन में इमाजेथापायर 10% SL (350-400 मिली/एकड़) 15-20 दिन बाद 2-3 पत्ती अवस्था पर डालें।\n` +
          `   - **गाजर घास (Parthenium):** गैर-कृषि भूमि व मेड़ों पर ग्लाइफोसेट 41% SL (10-15 मिली/लीटर) फूल आने से पहले स्प्रे करें।\n\n` +
          `⚠️ **सावधानी:** शाकनाशी का छिड़काव हमेशा फ्लैट फैन नोजल से करें और पर्याप्त मृदा नमी सुनिश्चित करें।`;
      } else {
        responseText = `🌿 **Integrated Weed Management (IWM) Protocol for ${crop}:**\n\n` +
          `• **Critical Period of Weed Competition:** First 15 to 35 days after sowing (DAS). Uncontrolled weeds can depress final yield by 30-50%.\n\n` +
          `🌾 **Recommended Layered Intervention:**\n` +
          `1. **Cultural & Mechanical:**\n` +
          `   - Wheel hoe intercultivation or manual weeding at 20-25 DAS.\n` +
          `   - Organic straw mulching or silver-black plastic mulch (reduces weed emergence by 85%).\n\n` +
          `2. **Selective Herbicide Prescription:**\n` +
          `   - **Pre-Emergence:** Pendimethalin 30% EC (@ 1.0 - 1.25 L/acre in 200 L water) applied within 48 hours of sowing on moist soil.\n` +
          `   - **Post-Emergence (Broadleaf & Grassy in Soybean/Pulses):** Imazethapyr 10% SL (@ 350-400 ml/acre) at 15-20 DAS when weeds are in 2-3 leaf stage.\n` +
          `   - **Parthenium Hysterophorus:** Apply Glyphosate 41% SL (@ 10-15 ml/L) or 2,4-D Ethyl Ester 38% EC on non-cropped bunds before flowering.\n\n` +
          `⚠️ **Spray Drift Precaution:** Always use a flood-jet or flat-fan nozzle with a protective hood to prevent herbicide drift onto non-target foliage.`;
      }

      evidenceData = { source: 'ICAR-DWR Directorate of Weed Research Jabalpur' };
      followUpSuggestions = activeLang === 'mr'
        ? ['तणनाशकाचा एकरी डोस काय आहे?', 'गाजर गवत नष्ट कसे करावे?', 'मल्चिंगचे काय फायदे आहेत?']
        : activeLang === 'hi'
        ? ['खरपतवारनाशक की सही खुराक क्या है?', 'गाजर घास कैसे नष्ट करें?', 'मल्चिंग के क्या लाभ हैं?']
        : ['What is the exact herbicide dose per acre?', 'How to eradicate Parthenium weed?', 'What are the benefits of plastic mulching?'];
    }

    // ---------------------------------------------------------
    // HANDLER 6: CROP RECOMMENDATION & SUITABILITY
    // ---------------------------------------------------------
    else if (intent === 'INTENT_CROP_REC') {
      // Rainfall must come from the farmer (e.g. "which crop for 120 mm rainfall").
      const rainMatch = (message || '').match(/(\d{2,4}(?:\.\d+)?)\s*(mm|मिमी|मि\.मी\.)/i);
      const r = await aiOrchestrator.recommendCrops({
        farmId,
        userId,
        explicitInputs: { rainfall: rainMatch ? Number(rainMatch[1]) : undefined },
      });

      if (r.status === 'success') {
        const alts = (r.recommendations || []).slice(1, 4)
          .map((x) => `${x.crop} (${Math.round((x.probability ?? 0) * 100)}%)`).join(', ');
        const i = r.evidence?.inputsUsed || {};
        responseText = `🌾 **${L('Crop suggestion', 'फसल सुझाव', 'पीक सूचना')}:** ${r.top_crop} (${Math.round(r.topCropConfidence * 100)}% ${L('model probability', 'मॉडल संभावना', 'मॉडेल संभाव्यता')})`
          + (alts ? `\n• ${L('Alternatives', 'अन्य विकल्प', 'इतर पर्याय')}: ${alts}` : '')
          + `\n\n${L('Inputs used', 'प्रयुक्त जानकारी', 'वापरलेली माहिती')}: N ${i.nitrogen}, P ${i.phosphorus}, K ${i.potassium} kg/ha, pH ${i.ph}, ${i.temperature}°C, ${i.humidity}%, ${i.rainfall} mm.`
          + `\n_${L('This is a statistical suggestion; also consider market, water and local advice.', 'यह एक सांख्यिकीय सुझाव है; बाजार, पानी और स्थानीय सलाह भी देखें।', 'ही सांख्यिकीय सूचना आहे; बाजार, पाणी आणि स्थानिक सल्लाही विचारात घ्या.')}_`;
        evidenceData = r.evidence || null;
      } else if (r.status === 'insufficient_data') {
        responseText = `🌾 ${L('To suggest a crop I still need', 'फसल सुझाव के लिए अभी यह जानकारी चाहिए', 'पीक सुचवण्यासाठी अजून ही माहिती हवी')}: **${(r.missing_fields || []).join(', ')}**.\n\n`
          + L(
            'Soil N, P, K and pH come from your soil test in My Farms. Tell me the expected rainfall, for example: "which crop for 120 mm rainfall" (model range 15–300 mm).',
            'मिट्टी के N, P, K और pH My Farms की मिट्टी जांच से लिए जाते हैं। अपेक्षित वर्षा बताएं, जैसे: "120 mm बारिश में कौन सी फसल" (मॉडल सीमा 15–300 mm)।',
            'मातीचे N, P, K आणि pH My Farms मधील माती परीक्षणातून घेतले जातात. अपेक्षित पाऊस सांगा, उदा. "120 mm पावसात कोणते पीक" (मॉडेल मर्यादा 15–300 mm).'
          );
      } else {
        responseText = `🌾 ${r.message}`;
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['120 mm पावसात कोणते पीक घ्यावे?', 'माझ्या मातीचा pH कसा तपासावा?', 'NPK म्हणजे काय?']
        : activeLang === 'hi'
        ? ['120 mm बारिश में कौन सी फसल लगाएं?', 'मिट्टी का pH कैसे जांचें?', 'NPK का क्या अर्थ है?']
        : ['Which crop for 120 mm rainfall?', 'How do I test my soil pH?', 'What is NPK?'];
    }

    // ---------------------------------------------------------
    // HANDLER 7: PLANT DISEASES & SYMPTOM DIAGNOSIS (e.g. Yellow leaves)
    // ---------------------------------------------------------
    else if (intent === 'INTENT_DISEASE') {
      const crop = activeCropName;
      // "Yellow rust" is a specific disease, not general leaf yellowing.
      const isRust = /(rust|रतुआ|गेरुआ|तांबेरा)/i.test(message);
      const isYellowLeaves = !isRust && (message.toLowerCase().includes('yellow') || message.toLowerCase().includes('पिवळ') || message.toLowerCase().includes('पील'));

      if (isYellowLeaves) {
        if (activeLang === 'mr') {
          responseText = `🍃 **${crop} पिकाची पाने पिवळी पडण्याची प्रमुख कारणे व उपाय:**\n\n` +
            `पाने पिवळी पडण्यामागे खालीलपैकी एक कारण असू शकते:\n\n` +
            `1. **नत्र (Nitrogen) ची कमतरता:** जर झाडाची **खालची जुनी पाने** प्रथम पिवळी पडत असतील, तर नत्राची कमतरता असते. *(उपाय: युरिया खताचा डोस द्यावा किंवा १९:१९:१९ @ ५ ग्रॅम/लिटर फवारावे)*.\n` +
            `2. **अतिरिक्त पाणी / मुळे कुजणे (Root Rot):** जमिनीत सतत ओलावा किंवा पाणी साचल्यास मुळांना ऑक्सिजन न मिळून पाने पिवळी होतात. *(उपाय: पाणी देणे थांबवा, वाफसा ठेवा)*.\n` +
            `3. **करपा रोग (Early/Late Blight):** पानांवर पिवळ्या कडा असलेले तपकिरी किंवा काळे डाग असल्यास हा बुरशीजन्य रोग आहे. *(उपाय: मॅन्कोझेब ७५% WP @ २.५ ग्रॅम/लिटर फवारावे)*.\n` +
            `4. **व्हायरस / पर्णकुंचन (Leaf Curl Virus):** पाने वरच्या बाजूला गोळा होऊन पिवळी होत असल्यास पांढऱ्या माशीमुळे व्हायरस पसरतो.\n\n` +
            `📷 **अचूक निदानासाठी:** कृपया आपल्या पिकाच्या पानाचा स्पष्ट फोटो चॅटमध्ये जोडा (📎 आयकॉन वापरा), आमचे व्हिजन मॉडेल त्वरित अचूक रोग ओळखेल!`;
        } else if (activeLang === 'hi') {
          responseText = `🍃 **${crop} की पत्तियां पीली पड़ने के मुख्य कारण एवं वैज्ञानिक उपाय:**\n\n` +
            `पत्तियों में पीलापन आने के निम्नलिखित संभावित कारण होते हैं:\n\n` +
            `1. **नाइट्रोजन की कमी:** यदि **निचली पुरानी पत्तियां** पहले पीली हो रही हैं, तो यह नत्रजन की कमी है। *(उपाय: यूरिया की संतुलित खुराक दें या 19:19:19 @ 5 ग्राम/लीटर का छिड़काव करें)*।\n` +
            `2. **अधिक नमी / जलभराव (जड़ सड़न):** खेत में पानी रुकने से जड़ें सड़ने लगती हैं और पत्तियां पीली पड़ती हैं। *(उपाय: खेत से अतिरिक्त पानी निकालें)*।\n` +
            `3. **झुलसा रोग (Blight):** पत्तियों पर पीले घेरे वाले भूरे चकत्ते फफूंद जन्य रोग का संकेत हैं। *(उपाय: मैंकोजेब 75% WP @ 2.5 ग्राम/लीटर का छिड़काव करें)*।\n` +
            `4. **पत्ती मरोड़ वायरस (Leaf Curl):** सफेद मक्खी द्वारा फैलाए जाने वाला वायरस पत्तियों को पीला और सिकोड़ देता है।\n\n` +
            `📷 **सटीक जांच के लिए:** कृपया प्रभावित पत्ती का स्पष्ट फोटो अपलोड करें (📎 बटन दबाएं), हमारा विज़न एआई तुरंत सही रोग की पहचान करेगा!`;
        } else {
          responseText = `🍃 **Diagnostic Evaluation: Yellowing Foliage in ${crop}:**\n\n` +
            `Foliar chlorosis (yellowing) typically arises from one of four agronomic factors:\n\n` +
            `1. **Nitrogen (N) Deficiency:** Symptoms initiate on **older bottom leaves**, yellowing progressing from leaf tips along the midrib. *(Correction: Apply Urea split or foliar spray of NPK 19-19-19 @ 5 g/L)*.\n` +
            `2. **Soil Waterlogging / Root Hypoxia:** Poor drainage suffocates root respiration, leading to general yellow wilt. *(Correction: Improve bed drainage and withhold irrigation until soil breathes)*.\n` +
            `3. **Fungal Blight (Alternaria / Phytophthora):** Water-soaked brown spots surrounded by chlorotic yellow halos. *(Treatment: Mancozeb 75% WP @ 2.5 g/L or Azoxystrobin @ 1 ml/L)*.\n` +
            `4. **Viral Infection (Leaf Curl):** Upward leaf cupping accompanied by interveinal yellowing transmitted by whiteflies.\n\n` +
            `📷 **Next Step:** Upload a close-up photograph of the affected leaf using the 📎 paperclip button for instantaneous AI Vision pathology confirmation!`;
        }
      } else {
        // Match the question against curated disease entries; never substitute an unrelated disease.
        const hits = ragKnowledgeService.searchKnowledge(message, { category: 'disease', crop: knownCrop, topK: 1 });
        const hit = hits[0] && hits[0].score >= 6 ? hits[0] : null;
        const d = hit?.data;
        if (d) {
          responseText = `🌿 **${hit.title}**\n\n`
            + `• ${L('Pathogen', 'रोगजनक', 'रोगकारक')}: ${d.pathogen}\n`
            + `• ${L('Symptoms', 'लक्षण', 'लक्षणे')}: ${d.symptoms}\n`
            + ((d.cultural_controls || []).length ? `• ${L('Field management', 'कृषि प्रबंधन', 'मशागतीचे उपाय')}: ${d.cultural_controls.join('; ')}\n` : '')
            + ((d.biological_controls || []).length ? `• ${L('Biological control', 'जैविक नियंत्रण', 'जैविक नियंत्रण')}: ${d.biological_controls.join('; ')}\n` : '')
            + ((d.chemical_treatments || []).length ? `• ${L('Chemical control', 'रासायनिक नियंत्रण', 'रासायनिक नियंत्रण')}: ${d.chemical_treatments.join('; ')}\n` : '')
            + (d.safety_precautions ? `\n⚠️ ${d.safety_precautions}` : '');
          evidenceData = { source: hit.source || 'Curated disease knowledge base' };
        } else {
          unanswered = true;
          responseText = `🌿 ${L(
            'I could not match this to a specific disease. Upload a clear photo of the affected leaf (📎) for an AI scan, or tell me the crop and the symptoms (spots, colour, wilting, which leaves).',
            'मैं इसे किसी विशेष रोग से नहीं मिला सका। AI जांच के लिए प्रभावित पत्ती का साफ़ फोटो (📎) भेजें, या फसल और लक्षण (धब्बे, रंग, मुरझाना, कौन सी पत्तियां) बताएं।',
            'हे कोणत्याही विशिष्ट रोगाशी जुळले नाही. AI तपासणीसाठी बाधित पानाचा स्पष्ट फोटो (📎) पाठवा, किंवा पीक आणि लक्षणे (ठिपके, रंग, मर, कोणती पाने) सांगा.'
          )}`;
        }
      }

      if (!evidenceData) evidenceData = { source: 'General plant-health guidance' };
      followUpSuggestions = activeLang === 'mr'
        ? ['फोटो जोडून तपासणी कशी करावी?', 'रासायनिक फवारणीची योग्य वेळ कोणती?', 'जमिनीची सुपीकता कशी सुधारावी?']
        : activeLang === 'hi'
        ? ['पत्ती की फोटो अपलोड करके जांच कैसे करें?', 'छिड़काव के लिए सबसे अच्छा समय कौन सा है?', 'मिट्टी की उर्वरता कैसे बढ़ाएं?']
        : ['How do I upload a photo for AI scan?', 'What is the best spraying time?', 'How can I test soil fertility?'];
    }

    // ---------------------------------------------------------
    // HANDLER 8: INSECT PEST MANAGEMENT (IPM)
    // ---------------------------------------------------------
    else if (intent === 'INTENT_PEST') {
      const t = (message || '').toLowerCase();
      let pestKey = null;
      if (/aphid|मावा|माहू|चेपा/.test(t)) pestKey = 'Aphid';
      if (/whitefly|पांढरी माशी|सफेद मक्खी/.test(t)) pestKey = 'Whitefly';
      if (/armyworm|लष्करी|आर्मीवर्म/.test(t)) pestKey = 'Fall Armyworm';
      if (/thrips|फुलकिडे|थ्रिप्स/.test(t)) pestKey = 'Thrips';
      if (/borer|पोखरणारी|छेदक|बेधक/.test(t)) pestKey = 'Fruit and Shoot Borer';
      const pest = pestKey ? ragKnowledgeService.getPestKnowledge(pestKey) : null;

      if (pest) {
        const name = activeLang === 'mr' ? `${pest.name_mr} (${pestKey})` : activeLang === 'hi' ? `${pest.name_hi} (${pestKey})` : pestKey;
        responseText = `🐛 **${L('Integrated pest management', 'एकीकृत कीट प्रबंधन', 'एकात्मिक कीड व्यवस्थापन')}: ${name}**\n\n`
          + `• ${L('Scientific name', 'वैज्ञानिक नाम', 'शास्त्रीय नाव')}: *${pest.scientific_name}*\n`
          + `• ${L('Damage', 'क्षति', 'नुकसान')}: ${pest.damage_type}\n`
          + `• ${L('Economic threshold (ETL)', 'आर्थिक क्षति स्तर (ETL)', 'आर्थिक नुकसान पातळी (ETL)')}: ${pest.etl_threshold}\n\n`
          + `1. ${L('Cultural / mechanical', 'कृषि / यांत्रिक', 'मशागत / यांत्रिक')}: ${pest.cultural_controls.join('; ')}\n`
          + `2. ${L('Biological', 'जैविक', 'जैविक')}: ${pest.biological_controls.join('; ')}\n`
          + `3. ${L('Chemical (only above ETL)', 'रासायनिक (केवल ETL से ऊपर)', 'रासायनिक (फक्त ETL ओलांडल्यास)')}: ${pest.chemical_treatments.join('; ')}\n\n`
          + `⚠️ ${pest.safety_precautions}`;
        evidenceData = { source: pest.source || 'IPM knowledge base' };
      } else {
        unanswered = true;
        responseText = `🐛 ${L(
          'Which pest are you seeing? Name it (aphid, whitefly, thrips, fall armyworm, fruit/shoot borer) or describe the insect and the damage. You can also upload a close-up photo of the insect on the Pest Identification page; your local KVK can confirm from a sample.',
          'कौन सा कीट दिख रहा है? नाम बताएं (माहू, सफेद मक्खी, थ्रिप्स, फॉल आर्मीवर्म, फल/तना छेदक) या कीट और नुकसान का वर्णन करें। आप कीट पहचान पेज पर कीट की नज़दीकी फोटो भी अपलोड कर सकते हैं; नमूने से स्थानीय KVK पुष्टि कर सकता है।',
          'कोणती कीड दिसत आहे? नाव सांगा (मावा, पांढरी माशी, फुलकिडे, लष्करी अळी, फळ/शेंडा पोखरणारी अळी) किंवा कीड व नुकसानाचे वर्णन करा. कीड ओळख पानावर किडीचा जवळून काढलेला फोटोही अपलोड करू शकता; नमुन्यावरून जवळचे KVK खात्री करू शकते.'
        )}`;
      }
      followUpSuggestions = activeLang === 'mr'
        ? ['पिवळे व निळे चिकट सापळे कसे लावावे?', 'निंबोळी अर्क कसा तयार करावा?', 'फवारणीसाठी आज हवामान सुरक्षित आहे का?']
        : activeLang === 'hi'
        ? ['पीले और नीले स्टिकी ट्रैप कैसे लगाएं?', 'नीम तेल का घोल कैसे बनाएं?', 'क्या आज कीटनाशक छिड़कने का सही मौसम है?']
        : ['How many sticky traps per acre are recommended?', 'How do I prepare cold-pressed neem extract?', 'Is weather suitable for spraying today?'];
    }

    // ---------------------------------------------------------
    // HANDLER 9: IRRIGATION REQUIREMENTS & WATER SCHEDULING
    // ---------------------------------------------------------
    else if (intent === 'INTENT_IRRIGATION') {
      const stage = context?.activeCrop?.growthStage || null;
      const cropInfo = knownCrop ? ragKnowledgeService.getCropKnowledge(knownCrop) : null;
      const weather = farmId ? await weatherService.getWeather({ farmId }) : null;
      const wxOk = weather && weather.status === 'ANALYSIS_COMPLETE';
      const today = wxOk ? weather.dailyForecast[0] : null;
      const rainChance = today?.rainProbPct ?? null;

      const lines = [`💧 **${L('Irrigation guidance', 'सिंचाई सलाह', 'पाणी व्यवस्थापन')}: ${activeCropName}${stage ? ` (${stage})` : ''}**\n`];
      if (cropInfo?.critical_irrigation_stages) {
        lines.push(`• ${L('Critical stages', 'संवेदनशील अवस्थाएं', 'संवेदनशील अवस्था')}: ${cropInfo.critical_irrigation_stages}`);
      }
      if (wxOk) {
        lines.push(`• ${L('Today', 'आज', 'आज')}: ${L('chance of rain', 'वर्षा की संभावना', 'पावसाची शक्यता')} ${rainChance ?? 0}%, ${L('expected rain', 'संभावित वर्षा', 'अपेक्षित पाऊस')} ${today.rainfallMm ?? 0} mm, ET0 ${today.et0Mm ?? 'n/a'} mm`);
        lines.push(`• ${weather.agronomicAdvisory.irrigationPlan.advice}`);
      } else {
        lines.push(`• ${L('Live weather is unavailable, so check soil moisture by hand before irrigating.', 'लाइव मौसम उपलब्ध नहीं है, इसलिए सिंचाई से पहले हाथ से मिट्टी की नमी जांचें।', 'थेट हवामान उपलब्ध नाही, त्यामुळे पाणी देण्यापूर्वी हाताने ओलावा तपासा.')}`);
      }
      lines.push(`• ${L(
        'Rule of thumb: irrigate when the top 5–10 cm of soil is dry; heavy black soils need less frequent irrigation than light soils.',
        'सामान्य नियम: ऊपरी 5–10 सेमी मिट्टी सूखने पर सिंचाई करें; भारी काली मिट्टी में हल्की मिट्टी की तुलना में कम बार सिंचाई चाहिए।',
        'सर्वसाधारण नियम: वरची 5–10 सेमी माती कोरडी झाल्यावर पाणी द्या; भारी काळ्या जमिनीत हलक्या जमिनीपेक्षा कमी वेळा पाणी लागते.'
      )}`);
      responseText = lines.join('\n');
      evidenceData = wxOk ? { source: weather.source, rainChance, timestamp: weather.timestamp } : { source: 'General irrigation guidance' };

      followUpSuggestions = activeLang === 'mr'
        ? ['ठिबक सिंचनावर सरकारी अनुदान कसे मिळवायचे?', 'उद्याचे हवामान कसे राहील?', 'खतांची मात्रा ठिबकमधून कशी द्यावी?']
        : activeLang === 'hi'
        ? ['ड्रिप सिंचाई पर सरकारी सब्सिडी कैसे मिलेगी?', 'कल का मौसम कैसा रहेगा?', 'ड्रिप से खाद देने का सही तरीका क्या है?']
        : ['How do I claim drip irrigation subsidy?', 'What is tomorrow\'s weather forecast?', 'How to run fertigation through drip?'];
    }

    // ---------------------------------------------------------
    // HANDLER 10: GOVERNMENT AGRICULTURAL SCHEMES
    // ---------------------------------------------------------
    else if (intent === 'INTENT_SCHEMES') {
      let schemeKey = 'PM_KISAN';
      if (message.toLowerCase().includes('namo') || message.toLowerCase().includes('नमो शेतकरी')) schemeKey = 'Namo_Shetkari_Yojana';
      if (message.toLowerCase().includes('bima') || message.toLowerCase().includes('विमा') || message.toLowerCase().includes('pmfby') || message.toLowerCase().includes('insurance')) schemeKey = 'PMFBY';
      if (message.toLowerCase().includes('drip') || message.toLowerCase().includes('ठिबक') || message.toLowerCase().includes('subsidy') || message.toLowerCase().includes('अनुदान')) schemeKey = 'PMKSY_Micro_Irrigation';
      if (message.toLowerCase().includes('kcc') || message.toLowerCase().includes('कर्ज') || message.toLowerCase().includes('loan')) schemeKey = 'Kisan_Credit_Card';

      const sc = ragKnowledgeService.getSchemeKnowledge(schemeKey) || ragKnowledgeService.getSchemeKnowledge('PM_KISAN');

      if (activeLang === 'mr') {
        responseText = `🏛️ **${sc.title_mr || sc.title}:**\n\n` +
          `• **लाभाचे स्वरूप:** ${sc.financial_benefit || sc.benefit || sc.coverage}\n` +
          (sc.maharashtra_special ? `• **महाराष्ट्रातील विशेष लाभ:** ${sc.maharashtra_special}\n` : '') +
          `• **पात्रता निकष:** ${sc.eligibility_criteria || sc.beneficiaries || 'सर्व खातेदार शेतकरी'}\n` +
          `• **आवश्यक कागदपत्रे:** ${sc.documents_required || '७/१२ उतारा, ८-अ, आधार कार्ड, बँक पासबुक'}\n` +
          `• **अर्ज कसा करावा:** ${sc.how_to_apply}\n` +
          `• **अधिकृत पोर्टल:** [${sc.official_portal}](${sc.official_portal})`;
      } else if (activeLang === 'hi') {
        responseText = `🏛️ **${sc.title_hi || sc.title}:**\n\n` +
          `• **योजना लाभ:** ${sc.financial_benefit || sc.benefit || sc.coverage}\n` +
          (sc.maharashtra_special ? `• **विशेष प्रावधान:** ${sc.maharashtra_special}\n` : '') +
          `• **पात्रता:** ${sc.eligibility_criteria || sc.beneficiaries || 'सभी भूमिधारक किसान'}\n` +
          `• **आवश्यक दस्तावेज:** ${sc.documents_required || 'आधार कार्ड, खतौनी/जमीन दस्तावेज, बैंक पासबुक'}\n` +
          `• **आवेदन प्रक्रिया:** ${sc.how_to_apply}\n` +
          `• **आधिकारिक वेबसाइट:** [${sc.official_portal}](${sc.official_portal})`;
      } else {
        responseText = `🏛️ **${sc.title}:**\n\n` +
          `• **Key Benefits:** ${sc.financial_benefit || sc.benefit || sc.coverage}\n` +
          (sc.maharashtra_special ? `• **State Provision (Maharashtra):** ${sc.maharashtra_special}\n` : '') +
          `• **Eligibility Criteria:** ${sc.eligibility_criteria || sc.beneficiaries || 'All landholding agricultural producers'}\n` +
          `• **Required Documentation:** ${sc.documents_required || 'Aadhaar, Land records (7/12 & 8A), Bank passbook'}\n` +
          `• **Application Pathway:** ${sc.how_to_apply}\n` +
          `• **Official Portal:** [${sc.official_portal}](${sc.official_portal})`;
      }

      evidenceData = { source: `Ministry of Agriculture & Farmers Welfare (${sc.official_portal})` };
      followUpSuggestions = activeLang === 'mr'
        ? ['नमो शेतकरी योजनेचे पैसे कधी मिळतील?', '१ रुपयात पीक विम्याचा दावा कसा करावा?', 'महाडीबीटीवर ट्रॅक्टर अनुदान कसे मिळवावे?']
        : activeLang === 'hi'
        ? ['पीएम किसान की अगली किस्त कब आएगी?', 'फसल बीमा का क्लेम कैसे करें?', 'ड्रिप सिंचाई पर कितनी सब्सिडी मिलती है?']
        : ['When is the next PM-KISAN installment?', 'How do I file a crop insurance claim on PMFBY?', 'How to apply on MahaDBT for farm implements?'];
    }

    // ---------------------------------------------------------
    // HANDLER 11: SOIL HEALTH, PH & NUTRIENT DEFICIENCIES
    // ---------------------------------------------------------
    else if (intent === 'INTENT_SOIL_HEALTH') {
      const isPhQuery = message.toLowerCase().includes('ph') || message.toLowerCase().includes('सामू');

      if (isPhQuery) {
        if (activeLang === 'mr') {
          responseText = `🧪 **मातीचा सामू (Soil pH) व्यवस्थापन:**\n\n` +
            `पिकांच्या निरोगी वाढीसाठी **pH ६.५ ते ७.५** हा सर्वात आदर्श मानला जातो.\n\n` +
            `• **सामू ८.० पेक्षा जास्त असल्यास (खारवट / चोपण जमीन):**\n` +
            `  - एकरी १.५ ते २.५ टन कृषी जिप्सम (Gypsum) जमिनीत मिसळावे.\n` +
            `  - सेंद्रिय शेणखत (FYM) किंवा गांडूळ खत ५ टन प्रति एकर वापरावे.\n` +
            `  - ताग किंवा धैंचा सारखे हिरवळीचे खत जमिनीत गाडावे.\n\n` +
            `• **सामू ६.० पेक्षा कमी असल्यास (आम्लधर्मी जमीन):**\n` +
            `  - एकरी १ ते १.५ टन कृषी चुना (Agricultural Lime) पेरणीपूर्वी महिनाभर जमिनीत मिसळावा.`;
        } else if (activeLang === 'hi') {
          responseText = `🧪 **मृदा पीएच (Soil pH) संतुलन एवं सुधार:**\n\n` +
            `फसलों के लिए आदर्श मिट्टी का **pH मान 6.5 से 7.5** होता है।\n\n` +
            `• **यदि pH 8.0 से अधिक है (क्षारीय मिट्टी):**\n` +
            `  - खेत में 1.5 - 2.5 टन कृषि जिप्सम प्रति एकड़ मिलाएं।\n` +
            `  - 5 टन गोबर की सड़ी खाद (FYM) का उपयोग करें।\n` +
            `  - ढैंचा की हरी खाद बनाकर मिट्टी में पलटें।\n\n` +
            `• **यदि pH 6.0 से कम है (अम्लीय मिट्टी):**\n` +
            `  - 1 - 1.5 टन कृषि चूना बुवाई से 30 दिन पहले खेत में मिलाएं।`;
        } else {
          responseText = `🧪 **Soil Reaction (pH) Management Protocol:**\n\n` +
            `Optimal agricultural productivity occurs within the **pH 6.5 to 7.5** neutral range.\n\n` +
            `• **Alkaline Soil (pH > 8.0):**\n` +
            `  - Broadcast Agricultural Gypsum (Calcium Sulphate @ 1.5 - 2.5 tonnes/acre) based on exchangeable sodium percentage (ESP).\n` +
            `  - Incorporate FYM (5 tonnes/acre) or vermicompost to buffer soil alkalinity.\n` +
            `  - Practice green manuring with Sesbania (Dhaincha).\n\n` +
            `• **Acidic Soil (pH < 6.0):**\n` +
            `  - Broadcast Agricultural Lime (Calcium Carbonate @ 1.0 - 1.5 tonnes/acre) 30 days prior to sowing.`;
        }
      } else {
        if (activeLang === 'mr') {
          responseText = `🌱 **मातीचे आरोग्य व सूक्ष्मअन्नद्रव्ये (Micronutrients):**\n\n` +
            `• **झिंक (Zinc) ची कमतरता:** कोवळ्या पानांवर शिरांमधील पिवळेपणा येतो व पिकाची वाढ खुंटते. *(उपाय: झिंक सल्फेट २१% @ २.५ ग्रॅम/लिटर फवारावे)*.\n` +
            `• **लोह (Iron) ची कमतरता:** शेंड्याची नवीन पाने पांढरट पिवळी पडतात. *(उपाय: फेरस सल्फेट १९% @ ५ ग्रॅम/लिटर + लिंबू सत्व १ ग्रॅम फवारावे)*.\n` +
            `• **बोरॉन (Boron) ची कमतरता:** फुलोऱ्यात फळधारणा न होणे किंवा फळांना तडे जाणे. *(उपाय: बोरॉन २०% @ १.५ ग्रॅम/लिटर फवारावे)*.`;
        } else if (activeLang === 'hi') {
          responseText = `🌱 **मृदा स्वास्थ्य एवं सूक्ष्म पोषक तत्व:**\n\n` +
            `• **जिंक की कमी:** पत्तियों के बीच में पीलापन और पौधे का बौनापन। *(उपाय: जिंक सल्फेट 21% @ 2.5 ग्राम/लीटर)*।\n` +
            `• **आयरन (लोहा) की कमी:** नई पत्तियों का सफ़ेद-पीला पड़ना। *(उपाय: फेरस सल्फेट 19% @ 5 ग्राम/लीटर)*।\n` +
            `• **बोरॉन की कमी:** फूल झड़ना और फलों का फटना। *(उपाय: बोरॉन 20% @ 1.5 ग्राम/लीटर)*।`;
        } else {
          responseText = `🌱 **Soil Micronutrient Deficiencies and Remediation:**\n\n` +
            `• **Zinc (Zn):** Causes interveinal chlorosis and rosetting. *(Remedy: Foliar spray of Zinc Sulphate 21% @ 2.5 g/L or EDTA-Zn @ 1 g/L)*.\n` +
            `• **Iron (Fe):** Whitening of upper young foliage under calcareous conditions. *(Remedy: Ferrous Sulphate 19% @ 5 g/L + Citric acid 1 g/L)*.\n` +
            `• **Boron (B):** Flower drop and fruit cracking in tomato/pomegranate. *(Remedy: Solubor 20% @ 1.5 g/L at flower initiation)*.`;
        }
      }

      evidenceData = { source: 'ICAR-IISS Indian Institute of Soil Science Bhopal' };
      followUpSuggestions = activeLang === 'mr'
        ? ['माती परीक्षण कसे करावे?', 'सेंद्रिय कर्ब कसा वाढवावा?', 'जिप्सम किती प्रमाणात टाकावे?']
        : activeLang === 'hi'
        ? ['मिट्टी की जांच कैसे कराएं?', 'जैविक कार्बन कैसे बढ़ाएं?', 'जिप्सम की सही मात्रा क्या है?']
        : ['How do I send soil for testing?', 'How to increase soil organic carbon?', 'What gypsum rate is required?'];
    }

    // ---------------------------------------------------------
    // HANDLER 12: GENERAL EDUCATIONAL QUESTIONS (e.g. "What is NPK?")
    // ---------------------------------------------------------
    else if (intent === 'INTENT_GENERAL_AGRI') {
      const isNpk = message.toLowerCase().includes('npk');
      const isCompost = message.toLowerCase().includes('compost') || message.toLowerCase().includes('गांडूळ') || message.toLowerCase().includes('खाद');

      if (isNpk) {
        if (activeLang === 'mr') {
          responseText = `🧪 **एन.पी.के. (NPK) खतांची संकल्पना व कार्य:**\n\n` +
            `एन.पी.के. म्हणजे वनस्पतींच्या वाढीसाठी आवश्यक असणारी तीन प्रमुख अन्नद्रव्ये:\n\n` +
            `1. **N (नायट्रोजन / नत्र):**\n` +
            `   - **कार्य:** झाडांची शाकीय वाढ, हिरवेगार पाने तयार करणे व प्रथिनांची निर्मिती.\n` +
            `   - **मुख्य स्त्रोत:** युरिया (४६% N), अमोनियम सल्फेट, शेणखत.\n\n` +
            `2. **P (फॉस्फरस / स्फुरद):**\n` +
            `   - **कार्य:** मुळांचा मजबूत विकास, लवकर फुलोरा येणे व दाणे भरणे.\n` +
            `   - **मुख्य स्त्रोत:** सिंगल सुपर फॉस्फेट (SSP), डीएपी (DAP).\n\n` +
            `3. **K (पोटॅशियम / पालाश):**\n` +
            `   - **कार्य:** पिकांची रोग व दुष्काळ प्रतिकारशक्ती वाढवणे, खोड मजबूत करणे आणि फळांचा आकार, चमक व वजन वाढवणे.\n` +
            `   - **मुख्य स्त्रोत:** म्युरेट ऑफ पोटॅश (MOP 60%), पोटॅशियम सल्फेट (SOP).\n\n` +
            `💡 **संतुलन नियम:** माती परीक्षणानुसार या तिन्ही खतांचे संतुलित प्रमाण वापरल्यास उत्पादन २०-३०% वाढते.`;
        } else if (activeLang === 'hi') {
          responseText = `🧪 **एनपीके (NPK) उर्वरकों की मूल अवधारणा एवं महत्व:**\n\n` +
            `NPK पौधों के स्वस्थ विकास के लिए आवश्यक 3 मुख्य प्राथमिक पोषक तत्व हैं:\n\n` +
            `1. **N (नाइट्रोजन):**\n` +
            `   - **कार्य:** वानस्पतिक वृद्धि, पत्तियों का हरा रंग और क्लोरोफिल निर्माण।\n` +
            `   - **स्त्रोत:** यूरिया (46% N), जैविक खाद।\n\n` +
            `2. **P (फास्फोरस):**\n` +
            `   - **कार्य:** जड़ों का गहरा फैलाव, कल्ले फूटना, समय पर फूल आना और बीज बनना।\n` +
            `   - **स्त्रोत:** डीएपी (DAP 18:46:0), सिंगल सुपर फास्फेट (SSP)।\n\n` +
            `3. **K (पोटेशियम / पोटाश):**\n` +
            `   - **कार्य:** रोगों व कीटों से लड़ने की शक्ति, सूखा सहने की क्षमता, और दानों/फलों की चमक व वजन बढ़ाना।\n` +
            `   - **स्त्रोत:** एमओपी (MOP 60% K2O)।\n\n` +
            `💡 **महत्वपूर्ण:** हमेशा मिट्टी की जांच के आधार पर ही NPK का संतुलित प्रयोग करें।`;
        } else {
          responseText = `🧪 **Understanding NPK: Primary Agricultural Plant Nutrition:**\n\n` +
            `NPK denotes the three primary macronutrients required by crops in substantial quantities:\n\n` +
            `1. **Nitrogen (N):**\n` +
            `   - **Agronomic Function:** Drives vegetative growth, protein synthesis, and chlorophyll formation for healthy dark-green leaf canopies.\n` +
            `   - **Primary Carriers:** Urea (46% N), Ammonium Sulphate (20.5% N), Well-rotted Farmyard Manure.\n\n` +
            `2. **Phosphorus (P):**\n` +
            `   - **Agronomic Function:** Promotes deep root architecture, energy transfer (ATP), uniform early flowering, and robust seed set.\n` +
            `   - **Primary Carriers:** Di-Ammonium Phosphate (DAP 18:46:0), Single Super Phosphate (SSP 16% P2O5).\n\n` +
            `3. **Potassium (K):**\n` +
            `   - **Agronomic Function:** Regulates plant water balance and stomata, boosts systemic resistance against fungal pathogens and drought, and maximizes fruit size, sugar brix, and shelf-life.\n` +
            `   - **Primary Carriers:** Muriate of Potash (MOP 60% K2O), Potassium Sulphate (SOP 50% K2O).\n\n` +
            `💡 **Key Takeaway:** Unbalanced excessive Nitrogen application without adequate P and K leads to lodging and pest susceptibility.`;
        }
      } else if (isCompost) {
        if (activeLang === 'mr') {
          responseText = `🌱 **सेंद्रिय व गांडूळ खत (Vermicompost) तयार करण्याची शास्त्रीय पद्धत:**\n\n` +
            `१. **खताचा खड्डा:** ३ फूट रुंद, २.५ फूट खोल खड्डा तयार करा.\n` +
            `२. **थरांची रचना:** तळाशी कोरडा काडीकचरा (३ इंच), त्यावर शेणखताचा थर (३ इंच) व त्यावर पुन्हा ओला कचरा टाकावा.\n` +
            `३. **गांडूळ सोडणे:** 'आयसेनिया फेटिडा' (Eisenia fetida) प्रजातीची १ किलो गांडुळे प्रति टन कचऱ्यासाठी सोडावीत.\n` +
            `४. **ओलावा व सावली:** ५०% ओलावा ठेवावा व खड्ड्यावर गोणपाटाचे आच्छादन देऊन सावली ठेवावी.\n` +
            `५. **कालावधी:** ५० ते ६० दिवसांत चहाच्या भुकटीसारखे उत्तम गांडूळ खत तयार होते.`;
        } else {
          responseText = `🌱 **Scientific Vermicomposting Preparation:**\n\n` +
            `1. **Bed Dimension:** 10 ft length x 3 ft width x 2.5 ft depth under thatch shade.\n` +
            `2. **Bedding Layer:** 3-inch layer of dry crop residues/straw at base, followed by semi-decomposed cattle dung.\n` +
            `3. **Earthworm Species:** Inoculate *Eisenia fetida* earthworms (@ 1 kg worms per ton of biomass).\n` +
            `4. **Moisture & Aeration:** Maintain 50-60% moisture by sprinkling water every 3 days.\n` +
            `5. **Harvest:** Produces high-grade, odorless vermicast rich in beneficial microorganisms within 45 to 60 days.`;
        }
      } else {
        const offline = this.offlineGeneralAnswer(message, knownCrop, L, entities.crop);
        responseText = offline.text;
        unanswered = !offline.answered;
        if (offline.source) evidenceData = { source: offline.source };
      }

      if (!evidenceData) evidenceData = { source: 'AgriVision knowledge base' };
      followUpSuggestions = activeLang === 'mr'
        ? ['माझ्या पिकाला कोणती खते द्यावीत?', 'आजचे हवामान कसे आहे?', 'ठिबक सिंचनाचे काय फायदे आहेत?']
        : activeLang === 'hi'
        ? ['मेरी फसल के लिए कौन सी खाद सही है?', 'आज का मौसम कैसा रहेगा?', 'ड्रिप सिंचाई के क्या फायदे हैं?']
        : ['What fertilizer dose is needed for my crop?', 'What is today\'s weather forecast?', 'What are the benefits of drip irrigation?'];
    }

    // ---------------------------------------------------------
    // HANDLER 13: FARM COPILOT & DAILY TASKS
    // ---------------------------------------------------------
    else if (intent === 'INTENT_FARM_COPILOT') {
      if (farmId) {
        try {
          const copilot = await decisionEngine.getDailyFarmCopilot(farmId, userId);
          const top3 = (copilot.recommendations || []).slice(0, 3);
          const recText = top3.map((r, i) => `${i + 1}. **[${r.type.toUpperCase()}] ${r.title}:** ${r.action}`).join('\n\n');

          if (activeLang === 'mr') {
            responseText = `📋 **आपल्या शेताची आजची मुख्य कार्ययोजना (Farm Copilot):**\n\n${recText}\n\n` +
              `💡 **सल्ला:** ही कामे हवामान अंदाज आणि पिकाच्या वाढीच्या अवस्थेनुसार प्राधान्याने पूर्ण करा.`;
          } else if (activeLang === 'hi') {
            responseText = `📋 **आपके खेत की आज की प्राथमिकता कार्ययोजना (Farm Copilot):**\n\n${recText}\n\n` +
              `💡 **सुझाव:** इन कार्यों को मौसम और फसल की वृद्धि अवस्था के अनुसार समय पर पूरा करें।`;
          } else {
            responseText = `📋 **Today's Prioritized Farm Copilot Action Plan:**\n\n${recText}\n\n` +
              `💡 **Field Advisory:** Activities are dynamically scheduled based on live meteorological parameters and your active crop growth stage.`;
          }
          evidenceData = { source: 'AgriVision Decision Engine & ICAR Phenological Calendars', timestamp: copilot.generatedAt };
        } catch (e) {
          responseText = `Daily Copilot advisory: ${e.message}`;
        }
      } else {
        responseText = activeLang === 'mr'
          ? 'आपल्या शेताची वैयक्तिकृत कार्ययोजना मिळवण्यासाठी कृपया वरील मेनूमधून आपले शेत निवडा.'
          : activeLang === 'hi'
          ? 'व्यक्तिगत दैनिक कार्य योजना के लिए कृपया अपना पंजीकृत खेत चुनें।'
          : 'Please select a registered farm from the header to view your personalized daily agronomic operations.';
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['आज पाणी देणे आवश्यक आहे का?', 'पुढील आठवड्याचे नियोजन काय आहे?', 'शेती कॅलेंडरमध्ये नवीन कामे जोडा']
        : activeLang === 'hi'
        ? ['क्या आज सिंचाई की आवश्यकता है?', 'अगले सप्ताह की क्या योजना है?', 'कैलेंडर में नया कार्य जोड़ें']
        : ['Do I need to irrigate today?', 'What are next week\'s tasks?', 'Generate AI calendar operations'];
    }

    // ---------------------------------------------------------
    // HANDLER 14: PREVIOUS REPORTS & PREDICTION HISTORY
    // ---------------------------------------------------------
    else if (intent === 'INTENT_REPORTS') {
      if (farmId) {
        const preds = await db.query(
          `SELECT rq.module_type, rq.created_at FROM prediction_requests rq WHERE rq.farm_id = $1 ORDER BY rq.created_at DESC LIMIT 5`,
          [farmId]
        );
        const reps = await db.query('SELECT title, summary_markdown, created_at FROM reports WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 3', [farmId]);
        const day = (v) => (v instanceof Date ? v.toISOString() : String(v || '')).slice(0, 10);
        const lines = [];
        if (reps.rows.length) {
          lines.push(`**${L('Saved reports', 'सहेजी गई रिपोर्ट', 'जतन केलेले अहवाल')}:**`);
          reps.rows.forEach((r, i) => lines.push(`${i + 1}. ${r.title} (${day(r.created_at)})${r.summary_markdown ? `: ${String(r.summary_markdown).slice(0, 160)}` : ''}`));
        }
        if (preds.rows.length) {
          lines.push(`\n**${L('Recent analyses', 'हाल के विश्लेषण', 'अलीकडील विश्लेषणे')}:**`);
          preds.rows.forEach((p) => lines.push(`• ${p.module_type.replace(/_/g, ' ')} (${day(p.created_at)})`));
        }
        responseText = lines.length
          ? `📊 ${lines.join('\n')}\n\n${L('Open the Reports page for details.', 'विवरण के लिए Reports पेज खोलें।', 'तपशीलासाठी Reports पान उघडा.')}`
          : L('No reports or analyses have been saved for this farm yet.', 'इस खेत के लिए अभी कोई रिपोर्ट या विश्लेषण सहेजा नहीं गया है।', 'या शेतासाठी अद्याप कोणतेही अहवाल किंवा विश्लेषण जतन केलेले नाही.');
        evidenceData = { source: 'Farm prediction history' };
      } else {
        responseText = L('Please select a farm first.', 'कृपया पहले खेत चुनें।', 'कृपया आधी शेत निवडा.');
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['आज काय करावे?', 'आजचे हवामान कसे आहे?', 'कांद्याचा भाव काय आहे?']
        : activeLang === 'hi'
        ? ['आज क्या करें?', 'आज का मौसम कैसा है?', 'प्याज का भाव क्या है?']
        : ['Show my farm tasks', 'What is the weather today?', 'What is the onion mandi price?'];
    }

    // ---------------------------------------------------------
    // HANDLER 15: YIELD & HARVEST PREDICTIONS
    // ---------------------------------------------------------
    else if (intent === 'INTENT_YIELD' || intent === 'INTENT_HARVEST') {
      const notReady = (r) => `${r.message || ''}`
        + (r.missing_fields?.length ? `\n${L('Missing', 'कमी जानकारी', 'उणी माहिती')}: ${r.missing_fields.join(', ')}` : '')
        + `\n\n${L('Add your active crop (sowing date, area) and fertilizer applications in My Farms, or use the prediction page to enter values.', 'My Farms में अपनी फसल (बुवाई तिथि, क्षेत्र) और खाद प्रयोग दर्ज करें, या भविष्यवाणी पेज पर मान भरें।', 'My Farms मध्ये आपले पीक (पेरणी तारीख, क्षेत्र) आणि खत वापर नोंदवा, किंवा अंदाज पानावर माहिती भरा.')}`;

      if (!farmId) {
        responseText = L('Please select a farm first.', 'कृपया पहले खेत चुनें।', 'कृपया आधी शेत निवडा.');
      } else if (intent === 'INTENT_YIELD') {
        const y = await aiOrchestrator.predictYield({ farmId, userId, explicitData: knownCrop ? { crop_name: knownCrop } : {} });
        if (y.status === 'success') {
          const range = y.lower_bound != null ? ` (${L('range', 'सीमा', 'मर्यादा')} ${Math.round(y.lower_bound)}–${Math.round(y.upper_bound)})` : '';
          responseText = `🌾 **${L('Yield estimate', 'उपज अनुमान', 'उत्पादन अंदाज')}: ${y.crop}**\n\n`
            + `• ${Math.round(y.predicted_yield_kg_per_acre)} kg/${L('acre', 'एकड़', 'एकर')}${range}\n`
            + `• ${L('Total for', 'कुल', 'एकूण')} ${y.area_acres} ${L('acres', 'एकड़', 'एकर')}: ${y.total_projected_production_quintals} ${L('quintals', 'क्विंटल', 'क्विंटल')}\n`
            + (y.r2_score != null ? `• ${L('Model holdout R²', 'मॉडल R²', 'मॉडेल R²')}: ${y.r2_score}\n` : '')
            + ((y.warnings || []).length ? `\n⚠️ ${y.warnings.join(' ')}` : '');
          evidenceData = y.evidence || null;
        } else {
          responseText = `🌾 ${L('A yield estimate is not possible yet.', 'अभी उपज अनुमान संभव नहीं है।', 'सध्या उत्पादन अंदाज शक्य नाही.')} ${notReady(y)}`;
        }
      } else {
        const h = await aiOrchestrator.predictHarvest({ farmId, userId, explicitData: knownCrop ? { crop_name: knownCrop } : {} });
        if (h.status === 'success') {
          responseText = `🌾 **${L('Harvest estimate', 'कटाई अनुमान', 'काढणी अंदाज')}: ${h.crop}**\n\n`
            + `• ${L('Estimated date', 'अनुमानित तिथि', 'अंदाजित तारीख')}: **${h.estimated_harvest_date}** (${h.maturity_window?.start_date} – ${h.maturity_window?.end_date})\n`
            + `• ${L('Days remaining', 'शेष दिन', 'शिल्लक दिवस')}: ${h.remaining_days}\n`
            + `• ${L('Current stage', 'वर्तमान अवस्था', 'सद्य अवस्था')}: ${h.current_stage} (${h.maturity_percentage}%)\n`
            + `• GDD: ${h.accumulated_gdd} / ${h.target_gdd} (${h.gdd_method})`;
          evidenceData = h.evidence || null;
        } else {
          responseText = `🌾 ${L('A harvest estimate is not possible yet.', 'अभी कटाई अनुमान संभव नहीं है।', 'सध्या काढणी अंदाज शक्य नाही.')} ${notReady(h)}`;
        }
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['काढणीनंतर मालाची साठवणूक कशी करावी?', 'आजचे बाजारभाव काय आहेत?', 'आज काय करावे?']
        : activeLang === 'hi'
        ? ['कटाई के बाद भंडारण कैसे करें?', 'आज का मंडी भाव क्या है?', 'आज क्या करें?']
        : ['What is the post-harvest storage protocol?', 'What is the current mandi price?', 'What should I do today?'];
    }

    // ---------------------------------------------------------
    // OPEN QUESTIONS: answer with the language model when one is configured.
    // Used for general farming questions and whenever the rule-based handler had
    // no grounded answer. The model gets the farm's agronomic context and the most
    // relevant curated knowledge entries; personal details are never sent.
    // ---------------------------------------------------------
    let generated = false;
    const isCuratedConcept = intent === 'INTENT_GENERAL_AGRI' && /(npk|compost|vermicompost|गांडूळ|वर्मीकम्पोस्ट)/i.test(message || '');
    if (llmService.isConfigured() && !imageFile && message && (unanswered || (intent === 'INTENT_GENERAL_AGRI' && !isCuratedConcept))) {
      try {
        const answer = await this.answerWithLlm({ message, activeLang, context, knownCrop, farmId, draft: unanswered ? null : responseText });
        if (answer) {
          responseText = answer.text;
          evidenceData = {
            source: `AI-generated answer (${answer.provider}, ${answer.model}), grounded on your farm data and the AgriVision knowledge base where available. Verify spray and dose decisions with your local KVK.`,
            generated: true,
          };
          generated = true;
          unanswered = false;
        }
      } catch (e) {
        console.warn('[ConsultationService] LLM answer failed:', e.message);
      }
    }

    // Still no answer: say so plainly and point to free expert help.
    if (unanswered && !generated) {
      responseText += `\n\n📞 ${L(
        'For any farming question you can also call the free Kisan Call Centre: 1800-180-1551 (6 am to 10 pm, in your language), or contact your nearest Krishi Vigyan Kendra (KVK).',
        'किसी भी कृषि प्रश्न के लिए आप निःशुल्क किसान कॉल सेंटर पर भी कॉल कर सकते हैं: 1800-180-1551 (सुबह 6 से रात 10 बजे, आपकी भाषा में), या नजदीकी कृषि विज्ञान केंद्र (KVK) से संपर्क करें।',
        'कोणत्याही शेती प्रश्नासाठी मोफत किसान कॉल सेंटरला कॉल करा: 1800-180-1551 (सकाळी 6 ते रात्री 10, आपल्या भाषेत), किंवा जवळच्या कृषी विज्ञान केंद्राशी (KVK) संपर्क साधा.'
      )}`;
    }

    // ---------------------------------------------------------
    // OPTIONAL: LLM rephrasing. The grounded draft is kept unless the rewrite preserves every number.
    // ---------------------------------------------------------
    // Doses, spray rates and mandi prices are shown exactly as the engines produced them.
    const exactAnswer = ['INTENT_FERTILIZER', 'INTENT_PEST', 'INTENT_DISEASE', 'INTENT_MARKET'].includes(intent);
    if (!generated && !exactAnswer && llmService.isConfigured() && !imageFile && message && responseText) {
      try {
        const history = farmId ? (await this.getConversationHistory(farmId, 6)).map((m) => ({ role: m.role, content: m.content })) : [];
        const llm = await llmService.generateResponse({
          systemPrompt: 'You are AgriVision, an agricultural assistant for Indian farmers. Rewrite the DRAFT answer so it reads naturally '
            + `in language '${activeLang}' and directly answers the farmer's question. Use only facts from the DRAFT. Keep every number, unit, `
            + 'date, product name and dose exactly as written. Do not add new numbers, products or claims. Keep markdown formatting.',
          userPrompt: `Farmer question: ${message}\n\nDRAFT:\n${responseText}`,
          history,
          temperature: 0.2,
        });
        if (llm && llm.text && this.preservesNumbers(responseText, llm.text)) {
          responseText = llm.text;
          evidenceData = { ...(evidenceData || {}), phrasing: `${llm.provider} (${llm.model})` };
        }
      } catch (e) {
        console.warn('[ConsultationService] LLM rephrasing skipped:', e.message);
      }
    }

    // ---------------------------------------------------------
    // PERSISTENCE: Save messages in DB consultation_messages
    // ---------------------------------------------------------
    const userMsgId = `cmsg-${uuidv4()}`;
    const assistantMsgId = `cmsg-${uuidv4()}`;

    if (farmId && userId) {
      await db.query(
        `INSERT INTO consultation_messages (id, farm_id, user_id, role, content, language, intent_detected)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [userMsgId, farmId, userId, 'user', message || '[Uploaded Image for Vision Scan]', activeLang, intent]
      ).catch(e => console.warn('Could not save user message:', e.message));

      await db.query(
        `INSERT INTO consultation_messages (id, farm_id, user_id, role, content, language, intent_detected, evidence_data_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [assistantMsgId, farmId, userId, 'assistant', responseText, activeLang, intent, JSON.stringify(evidenceData || {})]
      ).catch(e => console.warn('Could not save assistant message:', e.message));
    }

    return {
      userMessageId: userMsgId,
      assistantMessageId: assistantMsgId,
      role: 'assistant',
      content: responseText,
      intentDetected: intent,
      language: activeLang,
      evidence: evidenceData,
      followUpSuggestions: followUpSuggestions.slice(0, 3),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Answer an open farming question with the configured language model.
   * Returns { text, provider, model } or null.
   */
  async answerWithLlm({ message, activeLang, context, knownCrop, farmId, draft }) {
    const langName = { en: 'English', hi: 'Hindi (Devanagari script)', mr: 'Marathi (Devanagari script)' }[activeLang] || 'English';

    // Agronomic context only. No name, email or phone.
    const farmLines = [];
    if (context) {
      const loc = [context.location?.district, context.location?.state].filter(Boolean).join(', ') || context.locationName;
      if (loc) farmLines.push(`Location: ${loc}, India`);
      if (context.location?.agroClimaticZone) farmLines.push(`Agro-climatic zone: ${context.location.agroClimaticZone}`);
      if (context.farmSizeAcres) farmLines.push(`Farm size: ${context.farmSizeAcres} acres`);
      if (context.soilType) farmLines.push(`Soil type: ${context.soilType}`);
      if (context.irrigationType) farmLines.push(`Irrigation: ${context.irrigationType}`);
      const c = context.activeCrop;
      if (c) {
        farmLines.push(`Current crop: ${c.cropName}${c.variety ? ` (${c.variety})` : ''}`
          + `${c.growthStage ? `, stage: ${c.growthStage}` : ''}`
          + `${c.daysSinceSowing != null ? `, ${c.daysSinceSowing} days after sowing` : ''}`);
      }
      const s = context.soil;
      if (s) {
        const parts = [
          s.pH != null && `pH ${s.pH}`,
          s.nitrogen != null && `N ${s.nitrogen} kg/ha`,
          s.phosphorus != null && `P ${s.phosphorus} kg/ha`,
          s.potassium != null && `K ${s.potassium} kg/ha`,
          s.organicCarbon != null && `OC ${s.organicCarbon}%`,
        ].filter(Boolean);
        if (parts.length) farmLines.push(`Latest soil test: ${parts.join(', ')}`);
      }
    }

    // Curated reference entries (may be empty or only partly relevant).
    const refs = ragKnowledgeService.searchKnowledge(message, { crop: knownCrop, topK: 3 })
      .map((r) => {
        const d = r.data || {};
        const body = Object.entries(d)
          .filter(([k]) => !/^(name_mr|name_hi|title_mr|title_hi)$/.test(k))
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join('; ') : v}`)
          .join(' | ');
        return `[${r.title}] ${body}`.slice(0, 1500);
      });
    const nf = Object.values(NATURAL_FARMING_GUIDE).find((g) => g.match.test((message || '').toLowerCase()));
    if (nf) refs.unshift(`[${nf.title}] ${nf.lines.join(' ')}`);

    const systemPrompt = [
      'You are AgriVision Krishi Sahayak, an experienced agronomist and extension officer helping small and medium farmers in India.',
      'Answer any question about agriculture and allied activities: crops, sowing, varieties, seed, soil, fertilizer and manure,',
      'irrigation, plant diseases, insect pests, weeds, organic and natural farming, horticulture, livestock, dairy, poultry,',
      'fisheries, beekeeping, farm machinery, post-harvest storage, marketing, farm finance and government schemes.',
      '',
      'Rules:',
      `- Reply only in ${langName}, in simple words a farmer understands. Use short paragraphs or bullet points with markdown bold for key terms.`,
      '- Be practical and specific: give steps, quantities per acre or per litre, timing and signs to watch, suited to Indian conditions.',
      '- Use the FARM CONTEXT when it is relevant (location, season, crop stage, soil test). Do not invent farm details that are not given.',
      '- Prefer the REFERENCE entries when they apply; ignore entries that do not match the question.',
      '- For pesticides: start with cultural, mechanical and biological control; name chemical options by active ingredient with a typical label dose,',
      '  never recommend products banned in India, and remind the farmer to follow the label, wear protection and respect the waiting period.',
      '- For animal health emergencies or anything that may need a vet, say clearly to contact the local veterinary officer.',
      '- If a precise answer depends on missing information (crop, stage, symptoms, location), give the most likely answer and ask one short follow-up question.',
      '- If you are not sure, say so. Never make up scheme amounts, prices or dates; for live mandi prices refer to the Mandi Prices page or agmarknet.gov.in.',
      '- If the question is not about farming, reply politely that you can help only with agriculture.',
      '- Keep the answer under about 250 words unless the farmer asks for detail.',
    ].join('\n');

    const userPrompt = [
      farmLines.length ? `FARM CONTEXT:\n${farmLines.join('\n')}` : 'FARM CONTEXT: not available',
      refs.length ? `REFERENCE:\n${refs.join('\n')}` : '',
      draft ? `RULE-BASED NOTES (use if relevant):\n${draft}` : '',
      `FARMER'S QUESTION:\n${message}`,
    ].filter(Boolean).join('\n\n');

    let history = [];
    if (farmId) {
      try {
        history = (await this.getConversationHistory(farmId, 6)).map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 1200) }));
      } catch { history = []; }
    }

    const llm = await llmService.generateResponse({
      systemPrompt, userPrompt, history, temperature: 0.3, maxTokens: 1200, timeoutMs: 24000, // the browser gives up at 30 s
    });
    if (!llm || !llm.text) return null;
    return llm;
  }

  /**
   * Offline answer for an open question, without a language model.
   * Returns { text, answered, source }. Never shows an entry that does not match the topic.
   */
  offlineGeneralAnswer(message, knownCrop, L, namedCrop = null) {
    const text = String(message || '').toLowerCase();
    const isLivestock = LIVESTOCK_RE.test(text);

    // 1. Natural-farming preparations.
    const nf = Object.values(NATURAL_FARMING_GUIDE).find((g) => g.match.test(text));
    if (nf) {
      return {
        text: `🌱 **${nf.title}**\n\n${nf.lines.map((l) => `• ${l}`).join('\n')}\n\n_${L(
          'These are the commonly published natural-farming recipes; local practice varies.',
          'ये प्राकृतिक खेती के प्रचलित नुस्खे हैं; स्थानीय तरीके अलग हो सकते हैं।',
          'ही नैसर्गिक शेतीतील प्रचलित पद्धत आहे; स्थानिक पद्धती वेगळ्या असू शकतात.'
        )}_`,
        answered: true,
        source: 'Natural farming (SPNF/ZBNF) published practice',
      };
    }

    // 2. Crop cultivation guide, focused on what was asked. Only when the crop is named
    //    in the question, or it is a cultivation question about the farm's own crop.
    const useCrop = !isLivestock && (namedCrop || (knownCrop && CULTIVATION_RE.test(text)));
    const crop = useCrop ? ragKnowledgeService.getCropKnowledge(namedCrop || knownCrop) : null;
    knownCrop = namedCrop || knownCrop;
    if (crop) {
      const topics = [
        [/(sow|sowing|season|when to plant|planting time|transplant|पेरणी|लागवड|बुवाई|बुआई|रोपाई|हंगाम|मौसम)/, ['season', 'optimal_temperature_c', 'transplanting_age_days']],
        [/(seed|बीज|बियाणे|बियाण्या)/, ['seed_rate', 'nursery_seed_rate', 'transplanting_age_days']],
        [/(spacing|distance|population|अंतर|दूरी)/, ['spacing']],
        [/(variet|किस्म|वाण|जात)/, ['major_varieties']],
        [/(fertili|npk|manure|खत|खाद|उर्वरक)/, ['npk_recommendation_kg_per_acre']],
        [/(irrigat|water|सिंच|पाणी|पानी)/, ['critical_irrigation_stages']],
        [/(harvest|matur|काढणी|कापणी|कटाई|तोडणी)/, ['harvest_maturity']],
        [/(yield|production|उत्पादन|उपज|पैदावार)/, ['average_yield_quintals_per_acre']],
        [/(soil|माती|मिट्टी|जमीन)/, ['soil_requirement']],
        [/(temperature|climate|तापमान|हवामान)/, ['optimal_temperature_c']],
      ];
      const wanted = new Set();
      for (const [re, keys] of topics) if (re.test(text)) keys.forEach((k) => wanted.add(k));
      const label = (k) => k.replace(/_kg_per_acre|_quintals_per_acre|_c$|_days$/g, '').replace(/_/g, ' ');
      // A full guide only answers "how do I grow X"-type questions, not problems like
      // "why are my onion bulbs small".
      const asksForGuide = /(how (to|do i|can i) (grow|cultivate|farm)|cultivation|package of practice|guide|खेती कैसे|लागवड कशी|शेती कशी)/.test(text)
        || text.split(/\s+/).length <= 3;
      const keys = wanted.size
        ? [...wanted]
        : asksForGuide
        ? ['season', 'soil_requirement', 'major_varieties', 'seed_rate', 'nursery_seed_rate', 'spacing', 'npk_recommendation_kg_per_acre', 'harvest_maturity']
        : [];
      const lines = keys.filter((k) => crop[k]).map((k) => `• **${label(k)}:** ${crop[k]}`);
      if (lines.length) {
        return {
          text: `🌾 **${knownCrop}: ${L('cultivation guide', 'खेती मार्गदर्शिका', 'लागवड मार्गदर्शक')}**\n\n${lines.join('\n')}\n\n_${L(
            'General package-of-practices values; adjust for your variety and district.',
            'सामान्य अनुशंसित मान; अपनी किस्म और जिले के अनुसार बदलें।',
            'सर्वसाधारण शिफारस; आपल्या वाण व जिल्ह्यानुसार बदल करा.'
          )}_`,
          answered: true,
          source: crop.source || 'Crop package of practices',
        };
      }
    }

    // 3. Curated entry whose title shares a real topic word with the question.
    const cropWords = new Set(['tomato', 'onion', 'rice', 'paddy', 'sugarcane', 'cotton', 'soybean', 'maize', 'wheat', 'gram', 'chickpea', 'potato', 'pomegranate']);
    const content = text.split(/[\s,?.!;:()/'"-]+/).filter((t) => t.length > 3 && !STOP_WORDS.has(t) && !cropWords.has(t));
    const hit = isLivestock ? null : ragKnowledgeService.searchKnowledge(message, { crop: namedCrop, topK: 5 })
      .find((r) => {
        const title = String(r.title || '').toLowerCase().replace(/_/g, ' ');
        return content.some((t) => title.includes(t) || title.includes(t.replace(/s$/, '')));
      });
    if (hit) {
      const d = hit.data || {};
      const fields = Object.entries(d)
        .filter(([k, v]) => typeof v === 'string' && v.length < 600 && !/^(source|name_mr|name_hi|title_mr|title_hi|official_portal|crop)$/.test(k))
        .slice(0, 6)
        .map(([k, v]) => `• **${k.replace(/_/g, ' ')}:** ${v}`);
      const lists = Object.entries(d)
        .filter(([, v]) => Array.isArray(v) && v.length)
        .slice(0, 3)
        .map(([k, v]) => `• **${k.replace(/_/g, ' ')}:** ${v.join('; ')}`);
      return {
        text: `🌾 **${String(hit.title).replace(/_/g, ' ')}**\n\n${[...fields, ...lists].join('\n')}`,
        answered: true,
        source: hit.source || 'AgriVision knowledge base',
      };
    }

    // 4. Nothing reliable: say so instead of showing an unrelated entry.
    return {
      text: `🤔 ${L(
        "I don't have a verified answer to this question in my offline knowledge base yet, and I would rather not guess. I can answer from my own data on: weather, irrigation, fertilizer doses, crop choice, crop guides (sowing time, seed rate, spacing, varieties) for major crops, common diseases and pests, natural-farming preparations, mandi prices and government schemes.",
        'इस प्रश्न का सत्यापित उत्तर अभी मेरे ऑफ़लाइन ज्ञान-भंडार में नहीं है, और मैं अनुमान नहीं लगाना चाहता। मैं इन विषयों पर जवाब दे सकता हूं: मौसम, सिंचाई, खाद की मात्रा, फसल चयन, प्रमुख फसलों की खेती (बुवाई का समय, बीज दर, दूरी, किस्में), आम रोग व कीट, प्राकृतिक खेती, मंडी भाव और सरकारी योजनाएं।',
        'या प्रश्नाचे खात्रीशीर उत्तर अजून माझ्या ऑफलाइन माहितीत नाही, आणि मी अंदाज करू इच्छित नाही. मी या विषयांवर उत्तर देऊ शकतो: हवामान, पाणी, खताची मात्रा, पीक निवड, प्रमुख पिकांची लागवड (पेरणीची वेळ, बियाणे दर, अंतर, वाण), सामान्य रोग व कीड, नैसर्गिक शेती, बाजारभाव आणि सरकारी योजना.'
      )}`,
      answered: false,
      source: null,
    };
  }

  /** Latest `limit` messages for a farm, oldest first. */
  async getConversationHistory(farmId, limit = 40) {
    const result = await db.query(
      `SELECT * FROM (
         SELECT * FROM consultation_messages WHERE farm_id = $1 ORDER BY created_at DESC LIMIT $2
       ) recent ORDER BY created_at ASC`,
      [farmId, limit]
    );
    return result.rows;
  }

  /** True when every number in the grounded draft also appears in the rewritten text, and no new numbers appear. */
  preservesNumbers(draft, rewritten) {
    const nums = (s) => (String(s).match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(',', '.'));
    const a = nums(draft);
    const b = new Set(nums(rewritten));
    const draftSet = new Set(a);
    return a.every((n) => b.has(n)) && [...b].every((n) => draftSet.has(n));
  }

  L(lang, en, hi, mr) {
    if (lang === 'mr') return mr ?? en;
    if (lang === 'hi') return hi ?? en;
    return en;
  }
}

module.exports = new ConsultationService();
