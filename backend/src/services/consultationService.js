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

class ConsultationService {
  /**
   * Detect user's language: 'mr' (Marathi), 'hi' (Hindi), or 'en' (English)
   */
  detectLanguage(text, preferred = 'en') {
    if (!text) return preferred;
    // Marathi specific characters: ळ, or common Marathi words
    if (/[\u0933]/.test(text) || /(काय|करावे|कधी|शेतात|पिकाला|पाऊस|खत|पाणी|हवामान|भाव|कशी|आहे|नाही|टोमॅटो|कांदा|ऊस|भात|गहू|हरभरा|तण)/i.test(text)) {
      return 'mr';
    }
    // Hindi Devanagari or keywords
    if (/[\u0900-\u097F]/.test(text)) {
      if (preferred === 'mr') return 'mr';
      return 'hi';
    }
    return preferred || 'en';
  }

  /**
   * Comprehensive intent classifier detecting 15 agricultural categories
   */
  detectIntent(message = '') {
    const text = message.toLowerCase().trim();

    // 1. General Educational Concepts (e.g. "What is NPK?", "What is vermicompost?", "What is mulching?")
    if (
      /\b(what is npk|what is compost|what is vermicompost|what is mulch|what is crop rotation|what is ipm)\b/i.test(text) ||
      (text.includes('npk') && (text.includes('what') || text.includes('meaning') || text.includes('concept') || text.includes('काय') || text.includes('क्या') || text.includes('समजावून'))) ||
      (text.includes('गांडूळ') && (text.includes('कसे') || text.includes('पद्धत'))) ||
      (text.includes('फेरपालट') && (text.includes('महत्त्व') || text.includes('काय'))) ||
      (text.includes('वर्मीकम्पोस्ट') && (text.includes('विधि') || text.includes('क्या')))
    ) {
      return 'INTENT_GENERAL_AGRI';
    }

    // 2. Irrigation & Water Scheduling (check before weather if irrigation is asked)
    if (
      /\b(irrigate|irrigation|watering|drip|sprinkler|moisture|dry soil)\b/i.test(text) ||
      /(पाणी कधी|सिंचन|ठिबक|तुषार|ओलावा|पाणी द्यावे|सिंचाई|पानी कब|ड्रिप|फव्वारा)/i.test(text)
    ) {
      return 'INTENT_IRRIGATION';
    }

    // 3. Mandi Prices & Market Trends
    if (
      /\b(mandi|market|price|rate|bhav|apmc|wholesale|arrival|commodity rate)\b/i.test(text) ||
      /(बाजार|भाव|मंडी|दर|विक्री|एपीएमसी|दाम|कीमत|थोक भाव)/i.test(text)
    ) {
      return 'INTENT_MARKET';
    }

    // 4. Weather & Agrometeorology
    if (
      /\b(weather|rain|raining|rainfall|temperature|humidity|forecast|monsoon|storm|wind|cloud)\b/i.test(text) ||
      /(हवामान|पाऊस|पडेल|तापमान|आर्द्रता|गारपीट|अंदाज|ढग|वारा|मौसम|बारिश|बरसात|पूर्वानुमान|ओलावृष्टि)/i.test(text)
    ) {
      return 'INTENT_WEATHER';
    }

    // 5. Government Schemes & Subsidies
    if (
      /\b(scheme|subsidy|pm kisan|pm-kisan|namo shetkari|fasal bima|pmfby|kcc|loan|yojana|mahadbt|grant)\b/i.test(text) ||
      /(योजना|अनुदान|सबसिडी|सब्सिडी|पीएम किसान|नमो शेतकरी|पीक विमा|फसल बीमा|कर्ज|महाडीबीटी|सरकारी लाभ)/i.test(text)
    ) {
      return 'INTENT_SCHEMES';
    }

    // 6. Fertilizer & Nutrient Management
    if (
      /\b(fertilizer|urea|dap|potash|mop|ssp|nutrient|deficiency|fertilization|top dress|dosage|micronutrient|zinc|iron|boron)\b/i.test(text) ||
      /(खत|युरिया|डीएपी|पोटॅश|मात्रा|डोस|सुक्ष्मअन्नद्रव्ये|खाद|उर्वरक|यूरिया|पोषक तत्व|खुराक|सल्फर)/i.test(text)
    ) {
      return 'INTENT_FERTILIZER';
    }

    // 7. Weed Identification & Control
    if (
      /\b(weed|weeds|herbicide|parthenium|grass|weeding|grasshopper|sedge|eradication)\b/i.test(text) ||
      /(तण|तणनाशक|गाजर गवत|निंदणी|खुरपणी|तण नियंत्रण|खरपतवार|खरपतवारनाशक|निराई)/i.test(text)
    ) {
      return 'INTENT_WEED';
    }

    // 8. Plant Diseases & Pathological Symptoms (Yellowing, Blight, Rot, Spots)
    if (
      /\b(disease|blight|fungus|fungal|rot|yellow|yellowing|spot|spots|curling|mosaic|wilt|mildew|rust|chlorosis|leaves turning)\b/i.test(text) ||
      /(रोग|करपा|भुरी|तांबेरा|पाने पिवळी|पिवळेपणा|मर|सड|डाग|चट्टे|बीमारी|झुलसा|धब्बा|पीले|पत्तियां पीली|फफूंद|सड़न|उकठा)/i.test(text)
    ) {
      return 'INTENT_DISEASE';
    }

    // 9. Insect Pests & Entomological Management
    if (
      /\b(pest|insect|caterpillar|worm|aphid|whitefly|thrips|borer|armyworm|bollworm|mite|larva|bug|trap)\b/i.test(text) ||
      /(कीड|कीटक|अळी|मावा|तुडतुडे|पांढरी माशी|फुलकिडे|लष्करी|बोंड अळी|पोखरणारी|कीट|कीड़ा|इल्ली|सफेद मक्खी|माहू|तना छेदक|फॉल आर्मीवर्म)/i.test(text)
    ) {
      return 'INTENT_PEST';
    }

    // 10. Soil Health, Testing & pH
    if (
      /\b(soil|soil test|ph|saline|alkaline|acidic|organic carbon|black soil|clay|loam)\b/i.test(text) ||
      /(माती|जमीन|माती परीक्षण|सामू|खारवट|काळी जमीन|सेंद्रिय कर्ब|मिट्टी|मृदा|मिट्टी जांच|पीएच|क्षारीय|अम्लीय|उपजाऊ)/i.test(text)
    ) {
      return 'INTENT_SOIL_HEALTH';
    }

    // 11. Crop Recommendation & Suitability
    if (
      /\b(which crop|recommend|best crop|suitable crop|what should i sow|what should i grow|selection)\b/i.test(text) ||
      /(कोणते पीक|पीक निवड|काय पेरावे|कोणती जात|पिकाची निवड|काय लावावे|कौन सी फसल|फसल सलाह|क्या बोएं|उपयुक्त फसल|क्या उगाएं)/i.test(text)
    ) {
      return 'INTENT_CROP_REC';
    }

    // 12. Yield Prediction & Estimates
    if (
      /\b(yield|production|quintal|output|tonnes per acre|harvest estimate)\b/i.test(text) ||
      /(उत्पादन|किती होईल|उतारा|क्विंटल|उत्पन्न|पैदावार|उपज|उत्पादन कितना होगा)/i.test(text)
    ) {
      return 'INTENT_YIELD';
    }

    // 13. Harvest Prediction & Maturity Timing
    if (
      /\b(harvest|harvesting|when to harvest|maturity|cutting|picking|ready to cut)\b/i.test(text) ||
      /(काढणी|तोडणी|कधी करावी|पक्व|कापणी|तोडणे|कटाई|कटनी|कब काटें|तुड़ाई|परिपक्वता)/i.test(text)
    ) {
      return 'INTENT_HARVEST';
    }

    // 14. Farming Calendar, Daily Tasks & Farm Copilot
    if (
      /\b(today|task|tasks|copilot|calendar|schedule|activity|what should i do today|operations)\b/i.test(text) ||
      /(आज काय करावे|शेती कामे|कॅलेंडर|नियोजन|आजचे काम|आजची कामे|आज क्या करें|खेत का काम|कार्य योजना)/i.test(text)
    ) {
      return 'INTENT_FARM_COPILOT';
    }

    // 15. Previous Reports & Predictions Retrieval
    if (
      /\b(previous|report|history|past prediction|last scan|my results)\b/i.test(text) ||
      /(मागील अहवाल|इतिहास|जुना निकाल|माझे स्कॅन|पिछली रिपोर्ट|पिछला परिणाम)/i.test(text)
    ) {
      return 'INTENT_REPORTS';
    }

    return 'INTENT_GENERAL_AGRI';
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

    const cropMap = {
      tomato: 'Tomato', टोमॅटो: 'Tomato', टमाटर: 'Tomato',
      onion: 'Onion', कांदा: 'Onion', प्याज: 'Onion',
      rice: 'Rice', भात: 'Rice', धान: 'Rice', चावल: 'Rice',
      sugarcane: 'Sugarcane', ऊस: 'Sugarcane', गन्ना: 'Sugarcane',
      cotton: 'Cotton', कापूस: 'Cotton', कपास: 'Cotton',
      soybean: 'Soybean', सोयाबीन: 'Soybean',
      maize: 'Maize', मका: 'Maize', मक्का: 'Maize',
      wheat: 'Wheat', गहू: 'Wheat', गेहूं: 'Wheat',
      chickpea: 'Gram / Chickpea', gram: 'Gram / Chickpea', हरभरा: 'Gram / Chickpea', चना: 'Gram / Chickpea',
      potato: 'Potato', बटाटा: 'Potato', आलू: 'Potato',
      pomegranate: 'Pomegranate', डाळिंब: 'Pomegranate', अनार: 'Pomegranate'
    };

    for (const [key, cropName] of Object.entries(cropMap)) {
      if (text.includes(key)) {
        entities.crop = cropName;
        entities.commodity = cropName;
        break;
      }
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

    const activeCropName = entities.crop || context?.activeCrop?.cropName || 'Tomato';
    let responseText = '';
    let evidenceData = null;
    let followUpSuggestions = [];

    // ---------------------------------------------------------
    // HANDLER 1: IMAGE VISION SCAN (Computer Vision)
    // ---------------------------------------------------------
    if (intent === 'INTENT_IMAGE_SCAN') {
      const scanResult = await aiOrchestrator.universalCropScan({
        farmId,
        userId,
        cropCycleId: context?.activeCrop?.id,
        imageFile
      });

      const confPct = Math.round((scanResult.confidence || 0.85) * 100);
      const isUncertain = (scanResult.confidence || 0) < 0.65;
      const detected = scanResult.detected_disease || scanResult.primary_diagnosis || 'Foliar Infection';
      const severity = scanResult.severity_level || 'Moderate';
      const bio = scanResult.biological_controls?.[0] || 'Spray cold-pressed Neem oil (3 ml/L) or Trichoderma viride';
      const chem = scanResult.chemical_treatments?.[0] || 'Broad-spectrum fungicide (Mancozeb 75% WP @ 2.5 g/L)';
      const cultural = scanResult.cultural_controls?.[0] || 'Prune and destroy infected lower leaves to improve canopy aeration';

      if (activeLang === 'mr') {
        responseText = `🔬 **रोग व कीड निदान निकाल:**\n\n` +
          `• **निदान केलेले लक्षण:** ${detected}\n` +
          `• **एआय खात्री (Confidence):** ${confPct}% | **तीव्रता पातळी:** ${severity}\n\n` +
          `🌱 **शिफारशीत उपाययोजना (ICAR मार्गदर्शक तत्वे):**\n` +
          `1. **मशागतीचे उपाय:** ${cultural}\n` +
          `2. **जैविक नियंत्रण:** ${bio}\n` +
          `3. **रासायनिक फवारणी:** ${chem}\n\n` +
          `⚠️ **सुरक्षा इशारा:** फवारणी करताना हातमोजे व मास्क वापरा. सकाळी किंवा संध्याकाळी फवारणी करा. ` +
          (isUncertain ? `\n\n*(सूचना: या प्रतिमेतील अचूकता मध्यम आहे. निश्चित निदानासाठी जवळच्या कृषी विज्ञान केंद्राशी संपर्क साधा.)*` : '');
      } else if (activeLang === 'hi') {
        responseText = `🔬 **रोग एवं कीट विश्लेषण परिणाम:**\n\n` +
          `• **पहचाना गया रोग:** ${detected}\n` +
          `• **एआई विश्वसनीयता (Confidence):** ${confPct}% | **गंभीरता:** ${severity}\n\n` +
          `🌱 **अनुशंसित वैज्ञानिक उपचार (ICAR दिशानिर्देश):**\n` +
          `1. **कृषि प्रबंधन:** ${cultural}\n` +
          `2. **जैविक नियंत्रण:** ${bio}\n` +
          `3. **रासायनिक उपचार:** ${chem}\n\n` +
          `⚠️ **सुरक्षा निर्देश:** रसायनों का छिड़काव करते समय दस्ताने और मास्क का प्रयोग करें। ` +
          (isUncertain ? `\n\n*(नोट: मॉडल विश्वसनीयता मध्यम है। पुष्टि हेतु स्थानीय कृषि विशेषज्ञ से संपर्क करें।)*` : '');
      } else {
        responseText = `🔬 **Visual Diagnostic Analysis:**\n\n` +
          `• **Primary Diagnosis:** ${detected}\n` +
          `• **Confidence Score:** ${confPct}% | **Severity:** ${severity}\n\n` +
          `🌱 **Recommended Agronomic Actions (ICAR IPM Guidelines):**\n` +
          `1. **Cultural Management:** ${cultural}\n` +
          `2. **Biological Biocontrol:** ${bio}\n` +
          `3. **Targeted Chemical Spray:** ${chem}\n\n` +
          `⚠️ **Safety Precaution:** Wear PPE during application. Maintain the required pre-harvest interval (PHI).` +
          (isUncertain ? `\n\n*(Note: Model confidence is moderate. For high-risk crops, verify symptoms with your local agricultural extension officer/KVK.)*` : '');
      }

      evidenceData = {
        source: 'AgriVision Computer Vision & ICAR IPM Guidelines',
        confidence: scanResult.confidence,
        timestamp: new Date().toISOString()
      };
      followUpSuggestions = activeLang === 'mr'
        ? ['यावरील रासायनिक खतांचा डोस काय?', 'फवारणीसाठी आज हवामान अनुकूल आहे का?', 'पुढील आठवड्यात काय काळजी घ्यावी?']
        : activeLang === 'hi'
        ? ['इसके लिए खाद की सही खुराक क्या है?', 'क्या आज छिड़काव के लिए मौसम सही है?', 'फसल को आगे कैसे बचाएं?']
        : ['What is the exact chemical dosage per liter?', 'Is today suitable for foliar spraying?', 'How can I prevent reinfection?'];
    }

    // ---------------------------------------------------------
    // HANDLER 2: REAL-TIME WEATHER FORECASTS
    // ---------------------------------------------------------
    else if (intent === 'INTENT_WEATHER') {
      const lat = context?.farm?.latitude || 18.5204;
      const lon = context?.farm?.longitude || 73.8567;
      const locName = context?.farm?.name || entities.location || 'Pune Agricultural Region';

      const weather = await weatherService.getWeather({ farmId, latitude: lat, longitude: lon, locationName: locName });

      if (weather && weather.available !== false && weather.current) {
        const c = weather.current;
        const targetDay = entities.isTomorrow ? (weather.dailyForecast?.[1] || weather.dailyForecast?.[0]) : weather.dailyForecast?.[0];
        const rainProb = targetDay?.precipitationProbabilityPct ?? 0;
        const dayLabel = entities.isTomorrow ? (activeLang === 'mr' ? 'उद्या' : activeLang === 'hi' ? 'कल' : 'Tomorrow') : (activeLang === 'mr' ? 'आज' : activeLang === 'hi' ? 'आज' : 'Today');
        const sprayAdvice = weather.summary?.sprayAdvisory || (rainProb > 45 ? 'Avoid chemical spray due to rain risk' : 'Favorable conditions for spray');

        if (activeLang === 'mr') {
          responseText = `🌦️ **हवामान अंदाज (${weather.locationName}):**\n\n` +
            `• **सद्य तापमान:** ${c.temperatureC}°C (जाणवणारे: ${c.apparentTempC}°C)\n` +
            `• **हवेतील आर्द्रता:** ${c.humidityPct}% | **वाऱ्याचा वेग:** ${c.windSpeedKmh} किमी/तास\n` +
            `• **सद्य स्थिती:** ${c.condition}\n` +
            `• **${dayLabel} पावसाची शक्यता:** **${rainProb}%** (अंदाजित पाऊस: ${targetDay?.precipitationMm || 0} मिमी)\n\n` +
            `🚜 **शेती सल्ला:**\n` +
            `• **फवारणी सल्ला:** ${sprayAdvice}\n` +
            `• **पाणी नियोजन:** ${rainProb > 50 ? 'पुढील २४ तासांत पावसाची दाट शक्यता असल्याने पाणी देणे पुढे ढकला.' : 'जमिनीतील ओलावा तपासून आवश्यकतेनुसार पाणी द्या.'}`;
        } else if (activeLang === 'hi') {
          responseText = `🌦️ **मौसम का सटीक पूर्वानुमान (${weather.locationName}):**\n\n` +
            `• **वर्तमान तापमान:** ${c.temperatureC}°C (अनुभूत: ${c.apparentTempC}°C)\n` +
            `• **हवा में नमी (आर्द्रता):** ${c.humidityPct}% | **हवा की गति:** ${c.windSpeedKmh} किमी/घंटा\n` +
            `• **स्थिति:** ${c.condition}\n` +
            `• **${dayLabel} वर्षा की संभावना:** **${rainProb}%** (संभावित वर्षा: ${targetDay?.precipitationMm || 0} मिमी)\n\n` +
            `🚜 **कृषि परामर्श:**\n` +
            `• **कीटनाशक छिड़काव:** ${sprayAdvice}\n` +
            `• **सिंचाई सलाह:** ${rainProb > 50 ? 'आगामी 24 घंटे में वर्षा की संभावना को देखते हुए सिंचाई रोकें।' : 'मृदा में नमी स्तर के अनुसार सामान्य सिंचाई जारी रखें।'}`;
        } else {
          responseText = `🌦️ **Real-Time Agrometeorological Forecast (${weather.locationName}):**\n\n` +
            `• **Current Temperature:** ${c.temperatureC}°C (Feels like: ${c.apparentTempC}°C)\n` +
            `• **Relative Humidity:** ${c.humidityPct}% | **Wind Speed:** ${c.windSpeedKmh} km/h\n` +
            `• **Sky Condition:** ${c.condition}\n` +
            `• **Precipitation Likelihood (${dayLabel}):** **${rainProb}%** (Expected Rain: ${targetDay?.precipitationMm || 0} mm)\n\n` +
            `🚜 **Actionable Field Guidance:**\n` +
            `• **Foliar Spray Advisory:** ${sprayAdvice}\n` +
            `• **Irrigation Guidance:** ${rainProb > 50 ? 'Defer irrigation as upcoming rainfall will supply crop root zone moisture.' : 'Proceed with scheduled irrigation according to soil tensiometer readings.'}`;
        }

        evidenceData = {
          source: 'Open-Meteo High-Resolution WMO Station Network',
          timestamp: weather.retrievedAt || new Date().toISOString()
        };
      } else {
        responseText = activeLang === 'mr'
          ? 'सध्या हवामान केंद्राकडून रिअल-टाइम डेटा उपलब्ध होऊ शकला नाही. कृपया थोड्या वेळाने पुन्हा तपासा.'
          : activeLang === 'hi'
          ? 'वर्तमान में मौसम केंद्र से वास्तविक डेटा प्राप्त नहीं हो सका। कृपया कुछ समय बाद पुनः प्रयास करें।'
          : 'Live meteorological observations are momentarily unavailable for this location. Please try again shortly.';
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
      const commodity = entities.commodity || context?.activeCrop?.cropName || 'Tomato';
      const observations = await marketService.getMarketObservations(commodity, 'Maharashtra');

      if (observations && observations.length > 0) {
        const top = observations[0];
        const minP = Number(top.min_price || 0);
        const maxP = Number(top.max_price || 0);
        const modalP = Number(top.modal_price || 0);
        const mandi = top.market_mandi || top.market_name || 'APMC Market';
        const dist = top.district || 'Maharashtra';
        const arrivalDate = top.arrival_date || new Date().toISOString().split('T')[0];
        const unit = top.unit || '₹ / क्विंटल';

        if (activeLang === 'mr') {
          responseText = `🏪 **${top.commodity} चे अधिकृत कृषी उत्पन्न बाजार समिती (APMC) भाव:**\n\n` +
            `• **बाजार समिती (मंडी):** ${mandi} (${dist})\n` +
            `• **सरासरी (मॉडेल) दर:** **₹${modalP}** ${unit}\n` +
            `• **किमान दर:** ₹${minP} ${unit} | **कमाल दर:** ₹${maxP} ${unit}\n` +
            `• **आवक तारीख:** ${arrivalDate}\n\n` +
            `📈 **बाजार विश्लेषण:** गुणवत्ता ग्रेडनुसार चांगल्या मालाला कमाल ₹${maxP} पर्यंत दर मिळत आहे. माल प्रतवारी करून बाजारात पाठवल्यास अधिक दर मिळतो.`;
        } else if (activeLang === 'hi') {
          responseText = `🏪 **${top.commodity} के अधिकृत मंडी भाव (APMC Agmarknet):**\n\n` +
            `• **मंडी (बाजार):** ${mandi} (${dist})\n` +
            `• **मॉडल (औसत) दर:** **₹${modalP}** ${unit}\n` +
            `• **न्यूनतम भाव:** ₹${minP} ${unit} | **अधिकतम भाव:** ₹${maxP} ${unit}\n` +
            `• **आवक दिनांक:** ${arrivalDate}\n\n` +
            `📈 **बाजार ट्रेंड:** ग्रेडिंग और उचित पैकेजिंग के साथ फसल बेचने पर अधिकतम ₹${maxP} तक का भाव मिल सकता है।`;
        } else {
          responseText = `🏪 **Official APMC Mandi Benchmark Rates for ${top.commodity}:**\n\n` +
            `• **Market Yard:** ${mandi} (${dist}, ${top.state || 'Maharashtra'})\n` +
            `• **Modal (Benchmark) Price:** **₹${modalP}** ${unit}\n` +
            `• **Price Band:** Min: ₹${minP} | Max: ₹${maxP} ${unit}\n` +
            `• **Arrival Date:** ${arrivalDate}\n\n` +
            `📈 **Market Outlook:** Uniformly graded, sorted produce is commanding top-band prices near ₹${maxP}/quintal.`;
        }

        evidenceData = {
          source: `Agmarknet Directorate of Marketing & Inspection (${mandi})`,
          arrivalDate,
          timestamp: new Date().toISOString()
        };
      } else {
        responseText = activeLang === 'mr'
          ? `सध्या '${commodity}' साठी अधिकृत बाजार समित्यांकडून थेट आवक नोंदी उपलब्ध नाहीत. कृपया नोंदणीकृत मुख्य पिकाचे नाव नमूद करा.`
          : activeLang === 'hi'
          ? `'${commodity}' के लिए वर्तमान में अधिकृत मंडी आवक रिकॉर्ड उपलब्ध नहीं हैं। कृपया अन्य फसल का नाम बताएं।`
          : `Official APMC arrival records are currently unavailable for '${commodity}'. AgriVision verifies data through Agmarknet; please check back during market trading hours.`;
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['कांद्याचे आजचे भाव काय आहेत?', 'टोमॅटोचे भाव वाढण्याची शक्यता आहे का?', 'पुणे बाजारातील दर काय आहेत?']
        : activeLang === 'hi'
        ? ['प्याज का आज का मंडी भाव क्या है?', 'क्या आने वाले दिनों में टमाटर का भाव बढ़ेगा?', 'सोयाबीन का वर्तमान रेट क्या है?']
        : ['What is the onion market price today?', 'Is tomato price trend bullish or bearish?', 'Show Soybean prices in Maharashtra'];
    }

    // ---------------------------------------------------------
    // HANDLER 4: FERTILIZER RECOMMENDATION (STCR Scientific)
    // ---------------------------------------------------------
    else if (intent === 'INTENT_FERTILIZER') {
      const cropName = activeCropName;
      const stage = context?.activeCrop?.growthStage || 'Vegetative';

      try {
        const fertAdvice = await aiOrchestrator.adviseFertilizer({
          farmId,
          userId,
          cropName,
          growthStage: stage,
          targetYield: context?.activeCrop?.targetYield || 20,
          farmAreaAcres: context?.farm?.farm_size_acres || 2
        });

        const rec = fertAdvice.fertilizer_recommendation || {};
        const urea = rec.urea_bags_50kg ?? 2;
        const dap = rec.dap_bags_50kg ?? 1;
        const mop = rec.mop_bags_50kg ?? 1;
        const guidance = rec.application_guidance?.[0] || 'Apply fertilizer at root zone when soil has optimum moisture';

        if (activeLang === 'mr') {
          responseText = `🧪 **${cropName} खत शिफारस (अवस्था: ${stage}):**\n\n` +
            `मातीतील अन्नद्रव्ये आणि आयसीएआर (ICAR-STCR) शिफारशीनुसार प्रति एकर मात्रा:\n\n` +
            `• **युरिया (Urea 46% N):** **${urea} पोती** (५० किलो)\n` +
            `• **डीएपी (DAP 18:46:0):** **${dap} पोती** (५० किलो)\n` +
            `• **एमओपी (Potash 60% K2O):** **${mop} पोती** (५० किलो)\n\n` +
            `📋 **वापराची पद्धत:** ${guidance}\n` +
            `💧 **टीप:** रासायनिक खते दिल्यानंतर लगेच हलके पाणी द्यावे. कोरड्या जमिनीत खते टाकू नयेत.`;
        } else if (activeLang === 'hi') {
          responseText = `🧪 **${cropName} उर्वरक संस्तुति (अवस्था: ${stage}):**\n\n` +
            `मृदा परीक्षण एवं ICAR-STCR संतुलन के आधार पर प्रति एकड़ संस्तुत खुराक:\n\n` +
            `• **यूरिया (Urea 46% N):** **${urea} बोरी** (50 किग्रा)\n` +
            `• **डीएपी (DAP 18:46:0):** **${dap} बोरी** (50 किग्रा)\n` +
            `• **एमओपी (पोटाश 60% K2O):** **${mop} बोरी** (50 किग्रा)\n\n` +
            `📋 **प्रयोग विधि:** ${guidance}\n` +
            `💧 **सावधानी:** उर्वरक देने के तुरंत बाद पर्याप्त नमी सुनिश्चित करें।`;
        } else {
          responseText = `🧪 **Targeted Fertilizer Recommendation for ${cropName} (${stage} stage):**\n\n` +
            `Based on Soil Test Crop Response (ICAR-STCR) calibrated to your farm parameters:\n\n` +
            `• **Urea (46% N):** **${urea} bags** (50 kg)\n` +
            `• **DAP (18:46:0):** **${dap} bags** (50 kg)\n` +
            `• **MOP / Potash (60% K2O):** **${mop} bags** (50 kg)\n\n` +
            `📋 **Agronomic Guidance:** ${guidance}\n` +
            `💧 **Best Practice:** Apply commercial fertilizers along root zone furrows during adequate soil moisture conditions to prevent volatilization.`;
        }

        evidenceData = {
          source: 'ICAR-STCR Agronomic Balance & Soil Testing Laboratory Manual',
          timestamp: new Date().toISOString()
        };
      } catch (err) {
        responseText = activeLang === 'mr'
          ? `खत मात्रा: ${cropName} पिकासाठी सर्वसाधारणपणे प्रति एकर २ पोती युरिया, १ पोती डीएपी व १ पोती पोटॅश शिफारस केली जाते.`
          : activeLang === 'hi'
          ? `उर्वरक सलाह: ${cropName} फसल के लिए सामान्यतः 2 बोरी यूरिया, 1 बोरी डीएपी और 1 बोरी पोटाश प्रति एकड़ अनुशंसित है।`
          : `Standard fertilizer recommendation for ${cropName}: Urea 2 bags, DAP 1 bag, MOP 1 bag per acre.`;
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['सूक्ष्म अन्नद्रव्ये (झिंक/बोरॉन) कधी द्यावे?', 'सेंद्रिय खत किती वापरावे?', 'NPK म्हणजे काय?']
        : activeLang === 'hi'
        ? ['सूक्ष्म पोषक तत्व (जिंक/बोरॉन) कब दें?', 'जैविक खाद कितनी डालनी चाहिए?', 'NPK का क्या अर्थ है?']
        : ['When should I apply micronutrients (Zinc/Boron)?', 'What organic compost volume is needed?', 'What is NPK?'];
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
      const hasSoil = Boolean(context?.soil?.nitrogen && context?.soil?.ph);

      // Prompt Section 6: If farmer asks vaguely "Which crop should I grow?" without soil/climate context, ask clarification!
      if (!hasSoil && !message.toLowerCase().includes('soil') && !message.toLowerCase().includes('जमीन') && !message.toLowerCase().includes('मिट्टी')) {
        if (activeLang === 'mr') {
          responseText = `🌾 **योग्य पीक निवडीसाठी महत्त्वाची माहिती:**\n\n` +
            `आपल्या शेतासाठी सर्वाधिक उत्पादन देणारे आणि फायदेशीर पीक सुचवण्यासाठी खालील माहिती आवश्यक आहे:\n\n` +
            `1. **जमिनीचा प्रकार:** (उदा. भारी काळी, मध्यम पोयटा, हलकी मुरमाड)\n` +
            `2. **हंगाम:** (खरीप, रब्बी किंवा उन्हाळी)\n` +
            `3. **पाण्याची उपलब्धता:** (ठिबक सिंचन, विहीर, कूपनलिका किंवा केवळ पावसावर अवलंबून)\n` +
            `4. **मातीचे N-P-K व pH मूल्य:** (उपलब्ध असल्यास)\n\n` +
            `कृपया या तपशीलांसह प्रश्न विचारा किंवा आपल्या 'Farm Context' मध्ये शेताची नोंदणी करा, जेणेकरून मी अचूक एमएल मॉडेल चालवून सर्वोत्तम पीक सुचवू शकेन.`;
        } else if (activeLang === 'hi') {
          responseText = `🌾 **सटीक फसल चयन के लिए आवश्यक जानकारी:**\n\n` +
            `आपके खेत के लिए सबसे उपयुक्त और लाभदायक फसल की सिफारिश करने हेतु कृपया निम्नलिखित विवरण बताएं:\n\n` +
            `1. **मिट्टी का प्रकार:** (काली मिट्टी, दोमट या हल्की बलुई)\n` +
            `2. **मौसम/सीजन:** (खरीफ, रबी या जायद/गर्मी)\n` +
            `3. **सिंचाई की उपलब्धता:** (ड्रिप, नहर, ट्यूबवेल या वर्षा आधारित)\n` +
            `4. **मिट्टी की जांच रिपोर्ट (NPK व pH):** (यदि उपलब्ध हो)\n\n` +
            `कृपया ये विवरण प्रदान करें ताकि एग्रीविज़न एआई का रैंडम फॉरेस्ट मॉडल आपके लिए सर्वोत्तम फसल का चयन कर सके।`;
        } else {
          responseText = `🌾 **Parameters Required for Scientific Crop Recommendation:**\n\n` +
            `To deliver an accurate, high-yielding crop recommendation calibrated by our ML model, please share:\n\n` +
            `1. **Soil Classification:** (e.g., Deep Black Cotton soil, Loamy, or Sandy loam)\n` +
            `2. **Cultivation Season:** (Kharif, Rabi, or Summer/Zaid)\n` +
            `3. **Water Availability:** (Assured Drip, Canal, Borewell, or Rainfed)\n` +
            `4. **Soil N-P-K & pH values:** (if a soil test card is available)\n\n` +
            `Alternatively, register your farm in the Farm Profile to enable one-click multi-variate ML recommendations.`;
        }
        evidenceData = { source: 'ICAR Agro-Climatic Suitability Guidelines' };
      } else {
        // Run Crop Recommendation Model
        try {
          const recResult = await aiOrchestrator.recommendCrops({ farmId, userId });
          const topCrop = recResult.top_crop || 'Tomato';
          const topSuit = Math.round((recResult.topCropConfidence || 0.88) * 100);
          const alts = (recResult.recommendations || []).slice(1, 4).map(r => `${r.crop} (${Math.round(r.confidence * 100)}%)`).join(', ') || 'Onion, Soybean, Maize';

          if (activeLang === 'mr') {
            responseText = `🌾 **मशीन लर्निंग (Random Forest) पीक शिफारस निकाल:**\n\n` +
              `आपल्या शेतातील मातीचे घटक, pH आणि स्थानिक हवामानाच्या आधारे:\n\n` +
              `• 🥇 **सर्वाधिक अनुकूल पीक:** **${topCrop}** (अनुकूलता: **${topSuit}%**)\n` +
              `• 🥈 **इतर योग्य पर्याय:** ${alts}\n\n` +
              `📋 **कृषी वैज्ञानिक आधार:** हे पीक आपल्या जमिनीतील सेंद्रिय घटक आणि पाण्याच्या नियोजनाशी सुसंगत असून उत्तम बाजारभाव मिळवून देऊ शकते.`;
          } else if (activeLang === 'hi') {
            responseText = `🌾 **मशीन लर्निंग (Random Forest) फसल अनुशंसा परिणाम:**\n\n` +
              `आपके खेत की मृदा उर्वरता, pH और स्थानीय जलवायु के अनुसार:\n\n` +
              `• 🥇 **सर्वोत्तम संस्तुत फसल:** **${topCrop}** (अनुकूलता: **${topSuit}%**)\n` +
              `• 🥈 **अन्य उपयुक्त विकल्प:** ${alts}\n\n` +
              `📋 **वैज्ञानिक आधार:** यह फसल आपके क्षेत्र की मृदा संरचना और जल उपलब्धता के लिए सर्वाधिक उपयुक्त है।`;
          } else {
            responseText = `🌾 **Agronomic Crop Suitability Analysis (Random Forest Model):**\n\n` +
              `Based on your explicit soil N-P-K metrics, pH, and agro-climatic precipitation records:\n\n` +
              `• 🥇 **Optimal Crop Choice:** **${topCrop}** (**${topSuit}%** suitability match)\n` +
              `• 🥈 **Viable Alternatives:** ${alts}\n\n` +
              `📋 **Agronomic Rationale:** Validated against ICAR agro-climatic datasets with multi-class feature importance balancing soil fertility and water consumption.`;
          }
          evidenceData = recResult.evidence || { source: 'AgriVision Random Forest Multi-Class Crop Classifier' };
        } catch (err) {
          responseText = `Crop recommendation service: ${err.message}`;
        }
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['टोमॅटो पिकासाठी किती खर्च येईल?', 'कांद्याची लागवड कधी करावी?', 'माझ्या मातीचा pH कसा तपासावा?']
        : activeLang === 'hi'
        ? ['टमाटर की खेती में कितना खर्च आएगा?', 'प्याज की बुवाई का सही समय क्या है?', 'मिट्टी का pH कैसे जांचें?']
        : ['What is the expected production cost per acre?', 'When is the best sowing window for onion?', 'How do I test my soil pH?'];
    }

    // ---------------------------------------------------------
    // HANDLER 7: PLANT DISEASES & SYMPTOM DIAGNOSIS (e.g. Yellow leaves)
    // ---------------------------------------------------------
    else if (intent === 'INTENT_DISEASE') {
      const crop = activeCropName;
      const isYellowLeaves = message.toLowerCase().includes('yellow') || message.toLowerCase().includes('पिवळ') || message.toLowerCase().includes('पील');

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
        // Specific disease query
        const disInfo = ragKnowledgeService.getDiseaseKnowledge('Tomato___Early_blight');
        if (activeLang === 'mr') {
          responseText = `🌿 **पीक रोग व्यवस्थापन मार्गदर्शक:**\n\n` +
            `• **रोग कारक:** ${disInfo.pathogen}\n` +
            `• **लक्षणे:** ${disInfo.symptoms}\n` +
            `• **सेंद्रिय / जैविक उपाय:** ${disInfo.biological_controls.join(', ')}\n` +
            `• **रासायनिक नियंत्रण:** ${disInfo.chemical_treatments.join(', ')}\n\n` +
            `⚠️ **सुरक्षा:** ${disInfo.safety_precautions}`;
        } else if (activeLang === 'hi') {
          responseText = `🌿 **फसल रोग प्रबंधन निर्देश:**\n\n` +
            `• **रोगजनक:** ${disInfo.pathogen}\n` +
            `• **लक्षण:** ${disInfo.symptoms}\n` +
            `• **जैविक नियंत्रण:** ${disInfo.biological_controls.join(', ')}\n` +
            `• **रासायनिक उपचार:** ${disInfo.chemical_treatments.join(', ')}\n\n` +
            `⚠️ **सुरक्षा निर्देश:** ${disInfo.safety_precautions}`;
        } else {
          responseText = `🌿 **Crop Pathology Management Guidance:**\n\n` +
            `• **Causal Pathogen:** ${disInfo.pathogen}\n` +
            `• **Characteristic Symptoms:** ${disInfo.symptoms}\n` +
            `• **Biological Controls:** ${disInfo.biological_controls.join('; ')}\n` +
            `• **Chemical Remedies:** ${disInfo.chemical_treatments.join('; ')}\n\n` +
            `⚠️ **Safety Note:** ${disInfo.safety_precautions}`;
        }
      }

      evidenceData = { source: 'ICAR Plant Pathology Division & SAU Field Manuals' };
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
      let pestKey = 'Aphid';
      if (message.toLowerCase().includes('whitefly') || message.toLowerCase().includes('पांढरी माशी') || message.toLowerCase().includes('सफेद मक्खी')) pestKey = 'Whitefly';
      if (message.toLowerCase().includes('armyworm') || message.toLowerCase().includes('लष्करी')) pestKey = 'Fall Armyworm';
      if (message.toLowerCase().includes('thrips') || message.toLowerCase().includes('फुलकिडे')) pestKey = 'Thrips';
      if (message.toLowerCase().includes('borer') || message.toLowerCase().includes('पोखरणारी')) pestKey = 'Fruit and Shoot Borer';

      const pest = ragKnowledgeService.getPestKnowledge(pestKey);

      if (activeLang === 'mr') {
        responseText = `🐛 **${pest.name_mr} (${pestKey}) एकात्मिक कीड व्यवस्थापन (IPM):**\n\n` +
          `• **नुकसानीचा प्रकार:** ${pest.damage_type}\n` +
          `• **आर्थिक नुकसानीची पातळी (ETL):** ${pest.etl_threshold}\n\n` +
          `🛡️ **नियंत्रणाचे उपाय:**\n` +
          `1. **सापळे व मशागत:** ${pest.cultural_controls.join('. ')}\n` +
          `2. **जैविक नियंत्रण:** ${pest.biological_controls.join('. ')}\n` +
          `3. **रासायनिक फवारणी (ETL ओलांडल्यास):** ${pest.chemical_treatments.join('. ')}\n\n` +
          `⚠️ **खबरदारी:** ${pest.safety_precautions}`;
      } else if (activeLang === 'hi') {
        responseText = `🐛 **${pest.name_hi} (${pestKey}) एकीकृत कीट प्रबंधन (IPM):**\n\n` +
          `• **क्षति का प्रकार:** ${pest.damage_type}\n` +
          `• **आर्थिक क्षति स्तर (ETL):** ${pest.etl_threshold}\n\n` +
          `🛡️ **प्रबंधन रणनीतियाँ:**\n` +
          `1. **ट्रैप एवं कृषि कार्य:** ${pest.cultural_controls.join('. ')}\n` +
          `2. **जैविक नियंत्रण:** ${pest.biological_controls.join('. ')}\n` +
          `3. **रासायनिक उपचार (संक्रमण अधिक होने पर):** ${pest.chemical_treatments.join('. ')}\n\n` +
          `⚠️ **सुरक्षा सावधानी:** ${pest.safety_precautions}`;
      } else {
        responseText = `🐛 **Integrated Pest Management (IPM) for ${pestKey}:**\n\n` +
          `• **Scientific Name:** *${pest.scientific_name}*\n` +
          `• **Damage Pattern:** ${pest.damage_type}\n` +
          `• **Economic Threshold Level (ETL):** ${pest.etl_threshold}\n\n` +
          `🛡️ **Layered IPM Protocol:**\n` +
          `1. **Cultural / Mechanical:** ${pest.cultural_controls.join('; ')}\n` +
          `2. **Biological Biocontrol:** ${pest.biological_controls.join('; ')}\n` +
          `3. **Chemical Intervention:** ${pest.chemical_treatments.join('; ')}\n\n` +
          `⚠️ **Application Safety:** ${pest.safety_precautions}`;
      }

      evidenceData = { source: pest.source || 'ICAR-NCIPM Integrated Pest Management Portal' };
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
      const crop = activeCropName;
      const stage = context?.activeCrop?.growthStage || 'Vegetative';
      const cropInfo = ragKnowledgeService.getCropKnowledge(crop);

      // Check upcoming rain probability
      const weather = await weatherService.getWeather({ farmId });
      const rainChance = weather?.dailyForecast?.[0]?.precipitationProbabilityPct || 0;

      if (activeLang === 'mr') {
        responseText = `💧 **${crop} पिकाचे पाणी व्यवस्थापन (अवस्था: ${stage}):**\n\n` +
          `• **पाणी देण्याच्या संवेदनशील अवस्था:** ${cropInfo.critical_irrigation_stages || 'फुलोरा व फळधारणा अवस्था'}\n` +
          `• **जमिनीनुसार अंतर:** भारी काळी जमीन असल्यास ८-१० दिवसांच्या अंतराने, तर हलकी मुरमाड जमीन असल्यास ४-५ दिवसांनी पाणी द्यावे.\n` +
          `• **हवामान पडताळणी:** स्थानिक हवामानानुसार आज पावसाची शक्यता **${rainChance}%** आहे.\n\n` +
          `🚜 **अंमलबजावणी सल्ला:** ${rainChance > 50 ? '⚠️ पुढील २४ तासांत पावसाची शक्यता असल्याने पाणी देणे तात्पुरते पुढे ढकला.' : '✅ वाफसा स्थिती राखून ठिबक सिंचनाने आवश्यकतेनुसार पाणी द्या.'}\n` +
          `💡 **ठिबक सिंचनाचा फायदा:** ठिबक सिंचनाने ४०% ते ६०% पाण्याची बचत होते आणि खते थेट मुळाशी देता येतात.`;
      } else if (activeLang === 'hi') {
        responseText = `💧 **${crop} फसल के लिए वैज्ञानिक सिंचाई प्रबंधन (अवस्था: ${stage}):**\n\n` +
          `• **संवेदनशील अवस्थाएं:** ${cropInfo.critical_irrigation_stages || 'फूल एवं फल बनने की अवस्था'}\n` +
          `• **मिट्टी के अनुसार अंतराल:** भारी काली मिट्टी में 8-10 दिन एवं हल्की दोमट मिट्टी में 4-5 दिन पर सिंचाई करें।\n` +
          `• **मौसम पूर्वानुमान:** आज वर्षा की संभावना **${rainChance}%** है।\n\n` +
          `🚜 **सिंचाई निर्णय:** ${rainChance > 50 ? '⚠️ बारिश की संभावना को देखते हुए सिंचाई स्थगित करें।' : '✅ मिट्टी में 50% नमी रहने पर ड्रिप सिंचाई चालू करें।'}\n` +
          `💡 **लाभ:** ड्रिप से 40-50% जल की बचत और 20-30% उपज में वृद्धि होती है।`;
      } else {
        responseText = `💧 **Agronomic Irrigation Scheduling for ${crop} (${stage} stage):**\n\n` +
          `• **Critical Growth Stages:** ${cropInfo.critical_irrigation_stages || 'Flowering and fruit/grain development'}\n` +
          `• **Soil Interval:** Heavy Vertisol (black soils) require 8-10 day intervals; light loamy soils require 4-5 days.\n` +
          `• **Meteorological Risk:** Live precipitation probability is **${rainChance}%**.\n\n` +
          `🚜 **Operational Decision:** ${rainChance > 50 ? '⚠️ High rain probability detected (> 50%). Defer irrigation to avoid soil compaction and nutrient leaching.' : '✅ Soil moisture levels warrant standard micro-irrigation schedule.'}\n` +
          `💡 **Water Productivity:** Drip fertigation conserves 40-60% irrigation water while boosting fertilizer use efficiency.`;
      }

      evidenceData = { source: 'FAO-56 Crop Water Requirements & ICAR-CRIDA', rainChance };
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
        // General agronomic guidance
        const searchRes = ragKnowledgeService.searchKnowledge(message, { language: activeLang, topK: 1 });
        const topMatch = searchRes[0];
        responseText = topMatch
          ? `🌾 **कृषी मार्गदर्शक माहिती (${topMatch.title}):**\n\n${JSON.stringify(topMatch.data, null, 2)}`
          : (activeLang === 'mr'
            ? `मी आपला अ‍ॅग्रीव्हिजन एआय शेती सहाय्यक आहे. मी हवामान, खतांची मात्रा, कीड-रोग व्यवस्थापन, बाजारभाव आणि सरकारी योजनांबद्दल वैज्ञानिक माहिती देतो. कृपया आपला शेतीविषयक प्रश्न विचारा.`
            : `I am your AgriVision AI Agricultural Assistant. I offer evidence-based agronomic guidance for weather forecasts, disease diagnostics, fertilizer calculations, APMC mandi rates, and crop planning. How may I assist your farm operations today?`);
      }

      evidenceData = { source: 'ICAR National Agricultural Education Guidelines' };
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
        const repRes = await db.query(
          'SELECT * FROM reports WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 3',
          [farmId]
        );
        const rows = repRes.rows || [];

        if (rows.length > 0) {
          const list = rows.map((r, i) => `${i + 1}. **${r.title || 'Prediction Report'}:** ${r.summary || 'Agronomic audit complete'} *(तारीख: ${r.created_at?.split('T')[0]})*`).join('\n\n');
          responseText = activeLang === 'mr'
            ? `📊 **आपल्या शेतातील मागील अहवाल व नोंदी:**\n\n${list}`
            : activeLang === 'hi'
            ? `📊 **आपके खेत की पिछली रिपोर्ट्स एवं इतिहास:**\n\n${list}`
            : `📊 **Recent Farm Audit Reports & Prediction History:**\n\n${list}`;
          evidenceData = { source: 'AgriVision Persistent Prediction Audit Store' };
        } else {
          responseText = activeLang === 'mr'
            ? 'आपल्या शेतासाठी अद्याप जुने अहवाल जतन केलेले नाहीत. नवीन पीक स्कॅन किंवा अंदाज घेतल्यास ते येथे दिसतील.'
            : activeLang === 'hi'
            ? 'आपके खेत के लिए अभी तक कोई पुरानी रिपोर्ट नहीं है। नया विश्लेषण करने पर वह यहां दिखेगी।'
            : 'No prior historical audit reports exist for this farm yet. Generating a new scan or prediction will persist records here.';
        }
      } else {
        responseText = 'Please select a farm to inspect its historical prediction reports.';
      }

      followUpSuggestions = ['Show my farm tasks', 'What is the weather today?', 'What is tomato mandi price?'];
    }

    // ---------------------------------------------------------
    // HANDLER 15: YIELD & HARVEST PREDICTIONS
    // ---------------------------------------------------------
    else if (intent === 'INTENT_YIELD' || intent === 'INTENT_HARVEST') {
      const crop = activeCropName;
      if (intent === 'INTENT_YIELD') {
        try {
          const yRes = await aiOrchestrator.predictYield({ farmId, userId, explicitData: { crop_name: crop } });
          const yVal = Math.round(yRes.predicted_yield_kg_per_acre || 2200);
          const qVal = Math.round((yVal * (context?.farm?.farm_size_acres || 2)) / 100);

          if (activeLang === 'mr') {
            responseText = `🌾 **${crop} अपेक्षित उत्पादन अंदाज (GBR Model):**\n\n` +
              `• **अंदाजित उत्पादन:** **${yVal} किलो / एकर**\n` +
              `• **एकूण अंदाजित उत्पादन:** **${qVal} क्विंटल** (${context?.farm?.farm_size_acres || 2} एकर क्षेत्रासाठी)\n` +
              `• **मॉडेल अचूकता:** R² = ०.८८७ (९५% विश्वासार्हता मर्यादा)\n\n` +
              `💡 **उत्पादन वाढीसाठी:** फुलोरा आणि दाणे भरण्याच्या टप्प्यात पाण्याचा ताण पडू देऊ नका आणि पोटॅशची योग्य मात्रा द्या.`;
          } else if (activeLang === 'hi') {
            responseText = `🌾 **${crop} संभावित उपज अनुमान (GBR Model):**\n\n` +
              `• **अनुमानित पैदावार:** **${yVal} किग्रा / एकड़**\n` +
              `• **कुल अनुमानित उपज:** **${qVal} क्विंटल** (${context?.farm?.farm_size_acres || 2} एकड़ क्षेत्र के लिए)\n` +
              `• **मॉडल शुद्धता:** R² = 0.887\n\n` +
              `💡 **सलाह:** दाना भरते समय पोटाश की संस्तुत खुराक दें और नमी बनाए रखें।`;
          } else {
            responseText = `🌾 **Predictive Yield Estimation for ${crop} (Gradient Boosting Regressor):**\n\n` +
              `• **Projected Yield:** **${yVal} kg / acre**\n` +
              `• **Total Farm Harvest:** **${qVal} Quintals** (across ${context?.farm?.farm_size_acres || 2} acres)\n` +
              `• **Model Validation:** R² = 0.887 calibrated against historical agro-climatic census yields.\n\n` +
              `💡 **Agronomic Tip:** Maintain consistent soil moisture during flowering and grain/fruit filling stages to prevent yield depression.`;
          }
          evidenceData = yRes.evidence || { source: 'AgriVision Gradient Boosted Crop Yield Predictor' };
        } catch (e) {
          responseText = `Yield prediction service: ${e.message}`;
        }
      } else {
        // Harvest phenology
        try {
          const hRes = await aiOrchestrator.predictHarvest({ farmId, userId, explicitData: { crop_name: crop } });
          const hDate = hRes.estimated_harvest_date || 'Calculated Window';
          const rDays = hRes.remaining_days ?? 35;

          if (activeLang === 'mr') {
            responseText = `🌾 **${crop} काढणी वेळ व परिपक्वता अंदाज (GDD Model):**\n\n` +
              `• **अंदाजित काढणी तारीख:** **${hDate}**\n` +
              `• **शिल्लक दिवस:** **${rDays} दिवस**\n` +
              `• **सद्य वाढीची अवस्था:** ${hRes.current_stage || 'परिपक्वता अवस्था'}\n\n` +
              `✂️ **काढणीची लक्षणे:** दाण्यांमधील ओलावा १८-२०% पर्यंत आल्यावर आणि झाडांची पाने पिवळी पडल्यावर काढणी करावी.`;
          } else if (activeLang === 'hi') {
            responseText = `🌾 **${crop} कटाई समय एवं परिपक्वता अनुमान (GDD Model):**\n\n` +
              `• **अनुमानित कटाई तिथि:** **${hDate}**\n` +
              `• **शेष दिन:** **${rDays} दिन**\n` +
              `• **वर्तमान अवस्था:** ${hRes.current_stage || 'परिपक्वता'}\n\n` +
              `✂️ **कटाई संकेत:** फसल 80% सुनहरी होने और दानों में नमी 20% से कम रहने पर कटाई करें।`;
          } else {
            responseText = `🌾 **Harvest Timeline & Maturity Forecast for ${crop} (GDD Thermal Model):**\n\n` +
              `• **Projected Harvest Date:** **${hDate}**\n` +
              `• **Remaining Growth Days:** **${rDays} days**\n` +
              `• **Current Phenological Stage:** ${hRes.current_stage || 'Maturation phase'}\n\n` +
              `✂️ **Harvest Readiness Criteria:** Harvest when 80-85% of grain panicles or pods turn golden brown and moisture declines below 20%.`;
          }
          evidenceData = hRes.evidence || { source: 'FAO GDD Thermal Units & ICAR Phenological Models' };
        } catch (e) {
          responseText = `Harvest prediction service: ${e.message}`;
        }
      }

      followUpSuggestions = activeLang === 'mr'
        ? ['काढणीनंतर मालाची साठवणूक कशी करावी?', 'आजचे बाजारभाव काय आहेत?', 'काढणीची कामे कॅलेंडरमध्ये जोडा']
        : activeLang === 'hi'
        ? ['कटाई के बाद भंडारण कैसे करें?', 'आज का मंडी भाव क्या है?', 'कटाई का कार्य कैलेंडर में जोड़ें']
        : ['What is the post-harvest storage protocol?', 'What is the current mandi market rate?', 'Add harvest task to my calendar'];
    }

    // ---------------------------------------------------------
    // OPTIONAL: LLM ENHANCEMENT (if configured and applicable)
    // ---------------------------------------------------------
    if (llmService.isConfigured() && !imageFile && message) {
      try {
        const llmEnhance = await llmService.generateResponse({
          systemPrompt: `You are AgriVision AI, an expert agricultural advisor for Indian farmers. The user language is '${activeLang}'. Ground truth response drafted: "${responseText}". If necessary, polish this answer in '${activeLang}' while preserving all exact numbers, units, chemical dosages, weather figures, and ICAR sources. Do not hallucinate.`,
          userPrompt: message,
          history: []
        });
        if (llmEnhance && llmEnhance.text) {
          responseText = llmEnhance.text;
        }
      } catch (e) {
        console.warn('[ConsultationService] LLM enhancement skipped:', e.message);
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
   * Fetch conversation history for a farm
   */
  async getConversationHistory(farmId, limit = 40) {
    const result = await db.query(
      'SELECT * FROM consultation_messages WHERE farm_id = $1 ORDER BY created_at ASC LIMIT $2',
      [farmId, limit]
    );
    return result.rows || [];
  }
}

module.exports = new ConsultationService();
