import React, { createContext, useContext, useState } from 'react';

const LanguageContext = createContext(null);

export const TRANSLATIONS = {
  en: {
    // Brand & App
    appName: 'AgriVision AI',
    tagline: 'Your Digital Farm Companion',

    // Primary Navigation
    navHome: 'Home',
    navMyFarm: 'My Farm',
    navScanCrop: 'Scan Crop',
    navAssistant: 'Farm Assistant',
    navCalendar: 'Farm Calendar',
    navReports: 'Reports',
    navSettings: 'Settings',

    // Secondary Categories
    categoryPlanning: '🌱 Crop Planning',
    categoryHealth: '🩺 Crop Health',
    categoryMarket: '💰 Market & Profit',

    // Secondary Items (Farmer-friendly titles)
    cropSuitability: 'Which crop to grow?',
    cropSuitabilitySub: 'Find crops best suited for your soil & rainfall',
    harvestTime: 'When can I harvest?',
    harvestTimeSub: 'Expected harvest window and maturity progress',
    checkHealth: 'Check Crop Health',
    checkHealthSub: 'Photograph crop leaves, insects or weeds for quick diagnosis',
    fertilizerGuide: 'Fertilizer Guide',
    fertilizerGuideSub: 'Exact commercial fertilizer dosage for your field area',
    mandiRates: 'Mandi Market Rates',
    mandiRatesSub: 'Current APMC wholesale prices and 14-day forecast',
    profitCalculator: 'Farm Profit & Costs',
    profitCalculatorSub: 'Calculate total production cost, net profit and break-even',
    expectedYield: 'Expected Crop Yield',
    expectedYieldSub: 'Projected production in quintals with weather bounds',

    // Dashboard & Copilot
    greetingMorning: 'Good morning',
    greetingAfternoon: 'Good afternoon',
    greetingEvening: 'Good evening',
    greetingFarmer: 'Farmer',
    whatToDoToday: 'What should I do today?',
    whatToDoSub: 'Personalized daily recommendations based on your soil, weather and crop stage',
    farmStatus: 'Farm Status Overview',
    statusHealthy: 'Healthy',
    statusMonitor: 'Monitor',
    statusAttention: 'Needs Attention',
    cropHealthStatus: 'Crop Health',
    waterStatus: 'Water Status',
    weatherStatus: 'Weather Condition',
    pestRiskStatus: 'Pest & Disease Risk',

    // Weather & Irrigation
    liveWeather: 'Live Farm Weather',
    temperature: 'Temperature',
    humidity: 'Humidity',
    wind: 'Wind',
    rainfall: 'Rainfall',
    waterToday: 'Irrigation Recommended',
    waterNotNeeded: 'No irrigation needed today',
    waterRainAlert: 'Rain forecast soon — avoid excessive watering',

    // Quick Actions
    quickActions: 'Quick Actions',
    actionScan: 'Scan Crop',
    actionVoice: 'Ask AgriVision',
    actionFertilizer: 'Fertilizer Guide',
    actionMarket: 'Check Mandi Prices',

    // Universal Crop Scan
    scanTitle: 'Check Crop Health',
    scanSub: 'Take or upload a clear photo of your plant leaf, insect, or weed. AgriVision identifies the issue and gives verified agronomic solutions.',
    scanBtnTake: 'Take Photo with Camera',
    scanBtnUpload: 'Upload Photo from Device',
    scanBtnAnalyze: 'Check My Crop Now',
    scanAnalyzing: 'Analyzing your crop with agricultural vision...',
    scanReady: 'Ready to check — upload a clear photo of the leaf or pest',
    scanResultHeading: 'Diagnosis Result',
    scanFactorsHeading: 'Important Observations',
    scanActionHeading: 'Recommended Treatment & Action',
    scanActionCultural: 'Field Sanitation & Cultural Action',
    scanActionBiological: 'Organic & Biological Treatment',
    scanActionChemical: 'Targeted Spray & Withholding Safety Period',
    scanPlainExplanation: 'Simple Explanation',
    scanTechDetails: 'View Scientific Details (Model & Data)',

    // Voice & Assistant
    askAssistant: 'Ask AgriVision',
    assistantSub: 'Speak or type your farming questions in English, हिंदी, or मराठी',
    listeningVoice: 'Listening... speak now in English, Hindi, or Marathi',
    tapToSpeak: 'Tap to speak your question',
    stopSpeaking: 'Stop recording',
    voiceExamples: 'Try asking:',
    ex1: 'When should I irrigate my wheat crop?',
    ex2: 'How much urea should I apply for tomato at flowering?',
    ex3: 'What is today’s mandi price for soybean?',

    // Farm & Soil
    myFarmTitle: 'My Farm & Soil Health',
    myFarmSub: 'Your saved farm boundaries, soil test numbers and active crops',
    addCropBtn: 'Add Current Crop',
    addSoilBtn: 'Add Soil Test Record',
    registerFarmBtn: 'Register New Farm',
    activeCrop: 'Current Active Crop',
    soilReport: 'Soil Health Card',
    growthStage: 'Growth Stage',
    daysInField: 'Days in Field',
    fieldArea: 'Field Area',
    acres: 'Acres',
    quintals: 'Quintals',
    kgPerAcre: 'kg/acre',

    // Calendar
    tasksToday: 'Scheduled Farm Tasks',
    allTasks: 'All Operations',
    addTask: 'Schedule Task',
    taskDone: 'Mark Completed',
    taskPending: 'Pending',

    // Reports
    reportsTitle: 'Farm Reports & History',
    reportsSub: 'Review all past scans, recommendations, and post-harvest outcomes',
    recordOutcomeBtn: 'Log Harvest Outcome',

    // Settings
    settingsTitle: 'Farmer Preferences & Settings',
    settingsSub: 'Manage language, notifications, voice assistance and farm location',
    langSelect: 'Preferred Language',
    unitSelect: 'Measurement Units',
    accountInfo: 'Farmer Profile Details',

    // Common labels
    whyThisResult: 'Why am I seeing this?',
    evidenceSource: 'Verified Source',
    evidenceModel: 'Algorithm / Model',
    insufficientData: 'Insufficient information for reliable advice. Please update your farm profile.',
    liveDataUnavailable: 'Live weather station data currently unavailable.',
    saveBtn: 'Save Details',
    cancelBtn: 'Cancel',
    logout: 'Logout',
    login: 'Sign In to Farm',
    register: 'Create Farm Account',
  },

  hi: {
    // Brand & App
    appName: 'एग्रीविज़न एआई',
    tagline: 'आपका डिजिटल कृषि साथी',

    // Primary Navigation
    navHome: 'होम',
    navMyFarm: 'मेरा खेत',
    navScanCrop: 'फसल स्कैन',
    navAssistant: 'किसान सहायक',
    navCalendar: 'कृषि कैलेंडर',
    navReports: 'रिपोर्ट्स',
    navSettings: 'सेटिंग्स',

    // Secondary Categories
    categoryPlanning: '🌱 फसल योजना',
    categoryHealth: '🩺 फसल स्वास्थ्य',
    categoryMarket: '💰 मंडी और लाभ',

    // Secondary Items (Farmer-friendly titles)
    cropSuitability: 'कौन सी फसल लगाएं?',
    cropSuitabilitySub: 'अपनी मिट्टी और मौसम के लिए सबसे उपयुक्त फसलें चुनें',
    harvestTime: 'कटाई कब होगी?',
    harvestTimeSub: 'फसल पकने की अनुमानित तारीख और प्रगति',
    checkHealth: 'फसल स्वास्थ्य जांचें',
    checkHealthSub: 'पत्ती, कीट या खरपतवार का फोटो खींचकर तुरंत समाधान पाएं',
    fertilizerGuide: 'खाद की मात्रा (उर्वरक सलाह)',
    fertilizerGuideSub: 'खेत के आकार के हिसाब से यूरिया, डीएपी और पोटाश की सही मात्रा',
    mandiRates: 'मंडी भाव और रुझान',
    mandiRatesSub: 'निकटतम एपीएमसी मंडियों के वर्तमान भाव और 14 दिनों का अनुमान',
    profitCalculator: 'लाभ और लागत विश्लेषण',
    profitCalculatorSub: 'कुल उत्पादन लागत, शुद्ध मुनाफा और नफा-नुकसान बिंदु',
    expectedYield: 'अपेक्षित पैदावार',
    expectedYieldSub: 'मौसम के आधार पर प्रति एकड़ संभावित उत्पादन (क्विंटल में)',

    // Dashboard & Copilot
    greetingMorning: 'शुभ प्रभात',
    greetingAfternoon: 'शुभ दोपहर',
    greetingEvening: 'शुभ संध्या',
    greetingFarmer: 'किसान मित्र',
    whatToDoToday: 'आज खेत में क्या करें?',
    whatToDoSub: 'आपकी मिट्टी, मौसम और फसल की अवस्था पर आधारित आज की मुख्य सलाह',
    farmStatus: 'खेत की वर्तमान स्थिति',
    statusHealthy: 'स्वस्थ',
    statusMonitor: 'निगरानी करें',
    statusAttention: 'ध्यान देने योग्य',
    cropHealthStatus: 'फसल स्वास्थ्य',
    waterStatus: 'सिंचाई स्थिति',
    weatherStatus: 'मौसम की स्थिति',
    pestRiskStatus: 'कीट व बीमारी का खतरा',

    // Weather & Irrigation
    liveWeather: 'खेत का लाइव मौसम',
    temperature: 'तापमान',
    humidity: 'नमी',
    wind: 'हवा की गति',
    rainfall: 'वर्षा',
    waterToday: 'आज पानी लगाने की सलाह है',
    waterNotNeeded: 'आज पानी लगाने की जरूरत नहीं है',
    waterRainAlert: 'जल्द बारिश की संभावना है — अतिरिक्त सिंचाई से बचें',

    // Quick Actions
    quickActions: 'त्वरित सेवाएं',
    actionScan: 'फसल स्कैन करें',
    actionVoice: 'सवाल पूछें',
    actionFertilizer: 'खाद की मात्रा',
    actionMarket: 'मंडी भाव देखें',

    // Universal Crop Scan
    scanTitle: 'फसल स्वास्थ्य जांच (रोग, कीट व खरपतवार)',
    scanSub: 'पौधे की पत्ती, कीड़ा या खरपतवार का साफ फोटो लें। एग्रीविज़न तुरंत समस्या पहचानकर वैज्ञानिक उपचार बताएगा।',
    scanBtnTake: 'कैमरे से फोटो लें',
    scanBtnUpload: 'गैलरी से फोटो चुनें',
    scanBtnAnalyze: 'फसल की जांच करें',
    scanAnalyzing: 'आपकी फसल की एआई जांच चल रही है...',
    scanReady: 'जांच के लिए तैयार — पत्ती या कीट का स्पष्ट फोटो अपलोड करें',
    scanResultHeading: 'जांच का परिणाम',
    scanFactorsHeading: 'महत्वपूर्ण लक्षण व कारण',
    scanActionHeading: 'उपचार और जरूरी कदम',
    scanActionCultural: 'खेत की स्वच्छता व देशी उपाय',
    scanActionBiological: 'जैविक व नीम आधारित नियंत्रण',
    scanActionChemical: 'रासायनिक छिड़काव व प्रतीक्षा अवधि',
    scanPlainExplanation: 'सरल भाषा में विवरण',
    scanTechDetails: 'वैज्ञानिक साक्ष्य व मॉडल विवरण देखें',

    // Voice & Assistant
    askAssistant: 'एग्रीविज़न से पूछें',
    assistantSub: 'हिंदी, मराठी या अंग्रेजी में बोलकर या लिखकर सवाल पूछें',
    listeningVoice: 'सुन रहे हैं... कृपया अपनी भाषा में बोलें',
    tapToSpeak: 'बोलने के लिए माइक दबाएं',
    stopSpeaking: 'रिकॉर्डिंग रोकें',
    voiceExamples: 'आप ऐसे पूछ सकते हैं:',
    ex1: 'मेरे गेहूं को पानी कब देना चाहिए?',
    ex2: 'टमाटर में फूल आने पर कितनी खाद डालनी चाहिए?',
    ex3: 'आज सोयाबीन का मंडी भाव क्या चल रहा है?',

    // Farm & Soil
    myFarmTitle: 'मेरा खेत और मिट्टी की स्थिति',
    myFarmSub: 'खेत का विवरण, मिट्टी परीक्षण (NPK) और वर्तमान फसल चक्र',
    addCropBtn: 'वर्तमान फसल जोड़ें',
    addSoilBtn: 'मिट्टी परीक्षण जोड़ें',
    registerFarmBtn: 'नया खेत जोड़ें',
    activeCrop: 'वर्तमान फसल',
    soilReport: 'मृदा स्वास्थ्य कार्ड (Soil Card)',
    growthStage: 'फसल की अवस्था',
    daysInField: 'बुवाई के बाद के दिन',
    fieldArea: 'खेत का क्षेत्रफल',
    acres: 'एकड़',
    quintals: 'क्विंटल',
    kgPerAcre: 'किलो/एकड़',

    // Calendar
    tasksToday: 'आज के कृषि कार्य',
    allTasks: 'सभी कार्य',
    addTask: 'नया कार्य जोड़ें',
    taskDone: 'पूरा हुआ',
    taskPending: 'बाकी है',

    // Reports
    reportsTitle: 'कृषि रिपोर्ट और इतिहास',
    reportsSub: 'पिछले सभी स्कैन, फसल सिफारिशें और कटाई के वास्तविक आंकड़े',
    recordOutcomeBtn: 'वास्तविक पैदावार दर्ज करें',

    // Settings
    settingsTitle: 'प्राथमिकताएं और सेटिंग्स',
    settingsSub: 'भाषा, सूचनाएं, आवाज सहायक और खेत का स्थान',
    langSelect: 'पसंदीदा भाषा (Language)',
    unitSelect: 'माप की इकाइयां',
    accountInfo: 'किसान खाता विवरण',

    // Common labels
    whyThisResult: 'यह परिणाम कैसे निकला? (साक्ष्य देखें)',
    evidenceSource: 'सत्यापित स्रोत',
    evidenceModel: 'मॉडल व फॉर्मूला',
    insufficientData: 'सटीक सलाह के लिए पर्याप्त जानकारी नहीं है। कृपया खेत का विवरण पूरा करें।',
    liveDataUnavailable: 'मौसम केंद्र से सीधा डेटा अभी उपलब्ध नहीं है।',
    saveBtn: 'सुरक्षित करें',
    cancelBtn: 'रद्द करें',
    logout: 'लॉगआउट',
    login: 'खेत में लॉगिन करें',
    register: 'नया खाता बनाएं',
  },

  mr: {
    // Brand & App
    appName: 'अ‍ॅग्रीव्हिजन एआय',
    tagline: 'आपला डिजिटल शेती मार्गदर्शक',

    // Primary Navigation
    navHome: 'मुख्यपृष्ठ',
    navMyFarm: 'माझे शेत',
    navScanCrop: 'पीक स्कॅन',
    navAssistant: 'शेती सहाय्यक',
    navCalendar: 'दिनदर्शिका',
    navReports: 'अहवाल',
    navSettings: 'सेटिंग्ज',

    // Secondary Categories
    categoryPlanning: '🌱 पीक नियोजन',
    categoryHealth: '🩺 पीक आरोग्य',
    categoryMarket: '💰 बाजार व नफा',

    // Secondary Items (Farmer-friendly titles)
    cropSuitability: 'कोणते पीक घ्यावे?',
    cropSuitabilitySub: 'आपल्या माती आणि पावसाच्या अंदाजानुसार फायदेशीर पिके निवडा',
    harvestTime: 'कापणी कधी करावी?',
    harvestTimeSub: 'पीक काढणीची अपेक्षित वेळ आणि वाढीचा टप्पा',
    checkHealth: 'पीक आरोग्य तपासा',
    checkHealthSub: 'पाने, कीड किंवा तणांचा फोटो काढून त्वरित अचूक उपाय मिळवा',
    fertilizerGuide: 'खत व्यवस्थापन सल्ला',
    fertilizerGuideSub: 'शेताच्या क्षेत्रफळानुसार युरिया, डीएपी आणि पालाशची योग्य मात्रा',
    mandiRates: 'बाजारभाव व कल',
    mandiRatesSub: 'जवळच्या बाजार समित्यांमधील ताजे भाव आणि पुढील १४ दिवसांचा कल',
    profitCalculator: 'नफा व खर्च विश्लेषण',
    profitCalculatorSub: 'उत्पादन खर्च, अपेक्षित नफा आणि नफा-तोटा तोडगा बिंदू',
    expectedYield: 'अंदाजित पीक उत्पादन',
    expectedYieldSub: 'हवामानाच्या आधारे एकरी किती क्विंटल उत्पादन मिळेल याचा अंदाज',

    // Dashboard & Copilot
    greetingMorning: 'शुभ सकाळ',
    greetingAfternoon: 'शुभ दुपार',
    greetingEvening: 'शुभ संध्याकाळ',
    greetingFarmer: 'शेतकरी मित्र',
    whatToDoToday: 'आज शेतात काय करावे?',
    whatToDoSub: 'आपल्या शेतातील माती, आजचे हवामान व पिकाच्या वाढीवर आधारित महत्त्वाचे काम',
    farmStatus: 'शेताची सद्यस्थिती',
    statusHealthy: 'चांगले',
    statusMonitor: 'लक्ष ठेवा',
    statusAttention: 'तातडीने लक्ष द्या',
    cropHealthStatus: 'पीक आरोग्य',
    waterStatus: 'पाणी नियोजन',
    weatherStatus: 'हवामान स्थिती',
    pestRiskStatus: 'कीड व रोगाचा धोका',

    // Weather & Irrigation
    liveWeather: 'शेतातील थेट हवामान',
    temperature: 'तापमान',
    humidity: 'हवेतील आर्द्रता',
    wind: 'वाऱ्याचा वेग',
    rainfall: 'पाऊस',
    waterToday: 'आज पिकाला पाणी देण्याची गरज आहे',
    waterNotNeeded: 'आज पाणी देण्याची आवश्यकता नाही',
    waterRainAlert: 'लवकरच पाऊस पडण्याची शक्यता आहे — जास्तीचे पाणी टाळा',

    // Quick Actions
    quickActions: 'त्वरित शेती सेवा',
    actionScan: 'पीक तपासा (स्कॅन)',
    actionVoice: 'प्रश्न विचारा',
    actionFertilizer: 'खत सल्ला',
    actionMarket: 'बाजारभाव तपासा',

    // Universal Crop Scan
    scanTitle: 'पीक आरोग्य तपासणी (रोग, कीड व तण)',
    scanSub: 'झाडाचे पान, कीड किंवा तणाचा स्पष्ट फोटो घ्या. अ‍ॅग्रीव्हिजन त्वरित रोग ओळखेल व शास्त्रीय फवारणी सल्ला देईल.',
    scanBtnTake: 'कॅमेऱ्याने फोटो काढा',
    scanBtnUpload: 'गॅलरीतून फोटो निवडा',
    scanBtnAnalyze: 'पीक आरोग्य तपासा',
    scanAnalyzing: 'आपल्या पिकाची एआय तपासणी सुरू आहे...',
    scanReady: 'तपासणीसाठी तयार — पानाचा किंवा किडीचा स्पष्ट फोटो अपलोड करा',
    scanResultHeading: 'निदान व निष्कर्ष',
    scanFactorsHeading: 'महत्त्वाची निरीक्षणे व कारणे',
    scanActionHeading: 'उपाययोजना व शिफारसी',
    scanActionCultural: 'मशागत व शेतीतील प्राथमिक स्वच्छता',
    scanActionBiological: 'जैविक व निंबोळी अर्क उपाय',
    scanActionChemical: 'रासायनिक फवारणी व प्रतीक्षा काळ',
    scanPlainExplanation: 'सोप्या भाषेतील माहिती',
    scanTechDetails: 'वैज्ञानिक पुरावे व मॉडेल तपशील',

    // Voice & Assistant
    askAssistant: 'अ‍ॅग्रीव्हिजन शेती सहाय्यक',
    assistantSub: 'मराठी, हिंदी किंवा इंग्रजीत बोलून किंवा लिहून शेतीविषयक शंका विचारा',
    listeningVoice: 'ऐकत आहे... कृपया मराठी किंवा आपल्या भाषेत बोला',
    tapToSpeak: 'बोलण्यासाठी माइक दाबा',
    stopSpeaking: 'रेकॉर्डिंग थांबवा',
    voiceExamples: 'असे विचारून पहा:',
    ex1: 'माझ्या गव्हाला पाणी कधी द्यायचं?',
    ex2: 'टोमॅटोला फुले लागताना कोणते खत द्यावे?',
    ex3: 'सोयाबीनचा आजचा बाजारभाव काय आहे?',

    // Farm & Soil
    myFarmTitle: 'माझे शेत आणि माती आरोग्य',
    myFarmSub: 'शेताची माहिती, माती परीक्षण अहवाल (NPK) आणि सध्याचे पीक',
    addCropBtn: 'सध्याचे पीक नोंदवा',
    addSoilBtn: 'माती परीक्षण जोडा',
    registerFarmBtn: 'नवीन शेत जोडा',
    activeCrop: 'सध्याचे पीक',
    soilReport: 'माती आरोग्य पत्रिका (Soil Card)',
    growthStage: 'वाढीचा टप्पा',
    daysInField: 'लागवडीनंतरचे दिवस',
    fieldArea: 'क्षेत्रफळ',
    acres: 'एकर',
    quintals: 'क्विंटल',
    kgPerAcre: 'किलो/एकर',

    // Calendar
    tasksToday: 'आजची नियोजित कामे',
    allTasks: 'सर्व कामे',
    addTask: 'नवीन काम नोंदवा',
    taskDone: 'काम पूर्ण झाले',
    taskPending: 'अपूर्ण',

    // Reports
    reportsTitle: 'शेती अहवाल व नोंदी',
    reportsSub: 'मागील सर्व पीक तपासण्या, खत शिफारसी आणि कापणीच्या प्रत्यक्ष नोंदी',
    recordOutcomeBtn: 'प्रत्यक्ष उत्पादन नोंदवा',

    // Settings
    settingsTitle: 'सेटिंग्ज व प्राधान्ये',
    settingsSub: 'भाषा, सूचना, आवाज सहाय्यक आणि शेताचे स्थान',
    langSelect: 'पसंतीची भाषा (Language)',
    unitSelect: 'मापन एकके',
    accountInfo: 'शेतकरी खाते तपशील',

    // Common labels
    whyThisResult: 'हे मार्गदर्शन कशाच्या आधारे आले? (पुरावा पहा)',
    evidenceSource: 'शास्त्रीय संदर्भ',
    evidenceModel: 'अल्गोरिदम व सूत्र',
    insufficientData: 'अचूक मार्गदर्शनासाठी आवश्यक माहिती अपूर्ण आहे. कृपया शेताची माहिती भरा.',
    liveDataUnavailable: 'हवामान केंद्राकडून थेट माहिती सध्या उपलब्ध नाही.',
    saveBtn: 'माहिती जतन करा',
    cancelBtn: 'रद्द करा',
    logout: 'बाहेर पडा',
    login: 'लॉगिन करा',
    register: 'नवीन शेतकरी खाते उघडा',
  }
};

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => localStorage.getItem('agrivision_lang') || 'en');

  const changeLanguage = (lang) => {
    if (['en', 'hi', 'mr'].includes(lang)) {
      setLanguage(lang);
      localStorage.setItem('agrivision_lang', lang);
    }
  };

  const t = (key) => {
    return TRANSLATIONS[language]?.[key] || TRANSLATIONS['en']?.[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage: changeLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

