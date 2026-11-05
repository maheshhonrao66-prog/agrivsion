import React, { useState, useRef, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  Bot, Mic, Square, Volume2, VolumeX, Send, 
  Paperclip, Image as ImageIcon, Sparkles, User, 
  CheckCircle2, AlertCircle, RefreshCw, X, ArrowRight,
  Database, ShieldCheck, Thermometer, Droplets, Sprout,
  HelpCircle, Trash2, Languages, Radio
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { aiService } from '../services/api';
import VoiceButton from '../components/VoiceButton';

export default function FarmerAssistant() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { language: globalLanguage, setLanguage: setGlobalLanguage, t } = useLanguage();
  const queryClient = useQueryClient();

  const [chatLanguage, setChatLanguage] = useState(globalLanguage || 'en');
  const [inputMessage, setInputMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [dynamicSuggestions, setDynamicSuggestions] = useState([]);

  // Localized Welcome Message
  const getInitialWelcome = (lang) => {
    if (lang === 'mr') {
      return {
        id: 'init-mr',
        role: 'assistant',
        content: `🙏 **नमस्ते! अ‍ॅग्रीव्हिजन एआय (AgriVision AI) मध्ये आपले स्वागत आहे.**\n\nमी आपला डिजिटल शेती सहाय्यक आहे. आपण मला पिके, रोग, कीड नियंत्रण, खतांची मात्रा, हवामान अंदाज, सिंचन नियोजन, बाजारभाव (APMC दर) किंवा सरकारी योजनांबद्दल कोणताही प्रश्न विचारू शकता.\n\n📷 *रोग निदानासाठी आपण झाडाच्या पानाचा फोटो देखील जोडू शकता.*`,
        timestamp: new Date().toISOString(),
        evidence: { source: 'ICAR & महाराष्ट्र कृषी विभाग मार्गदर्शक तत्वे' }
      };
    }
    if (lang === 'hi') {
      return {
        id: 'init-hi',
        role: 'assistant',
        content: `🙏 **नमस्ते! एग्रीविज़न एआई (AgriVision AI) में आपका स्वागत है।**\n\nमैं आपका स्मार्ट कृषि सहायक हूँ। आप मुझसे फसलों, रोगों, कीट प्रबंधन, उर्वरक की खुराक, मौसम पूर्वानुमान, सिंचाई, मंडी भाव (APMC दर) या किसी भी कृषि विषय पर सवाल पूछ सकते हैं।\n\n📷 *रोग निदान के लिए आप पौधे या पत्ती की फोटो भी अपलोड कर सकते हैं।*`,
        timestamp: new Date().toISOString(),
        evidence: { source: 'ICAR एवं कृषि विश्वविद्यालय संस्तुतियां' }
      };
    }
    return {
      id: 'init-en',
      role: 'assistant',
      content: `🙏 **Namaste! Welcome to AgriVision AI.**\n\nI am your smart farming assistant. Ask me about crops, diseases, fertilizers, weather, irrigation, mandi prices, government schemes, or any farming-related question.\n\n📷 *You can also attach crop leaf or specimen photos for immediate AI computer vision diagnosis.*`,
      timestamp: new Date().toISOString(),
      evidence: { source: 'ICAR Agronomic Knowledge & Agrometeorology Network' }
    };
  };

  const [messages, setMessages] = useState([getInitialWelcome(chatLanguage)]);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);

  const activeCrop = farmContext?.activeCrop;
  const soil = farmContext?.soil;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Sync language with global if changed externally
  useEffect(() => {
    if (globalLanguage && globalLanguage !== chatLanguage) {
      setChatLanguage(globalLanguage);
    }
  }, [globalLanguage]);

  // STT Voice Recognition Setup
  const startVoiceRecording = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = chatLanguage === 'mr' ? 'mr-IN' : chatLanguage === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsRecording(true);
    recognition.onend = () => setIsRecording(false);
    recognition.onerror = () => setIsRecording(false);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInputMessage(transcript);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopVoiceRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }
  };

  // TTS Readout
  const speakMessage = (text) => {
    if (!ttsEnabled || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    // Strip markdown formatting for cleaner speech synthesis
    const cleanText = text.replace(/[*_#`~[\]()]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = chatLanguage === 'mr' ? 'mr-IN' : chatLanguage === 'hi' ? 'hi-IN' : 'en-US';
    utterance.rate = 0.95;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  // Consultation Mutation
  const mutation = useMutation({
    mutationFn: (formData) => aiService.consultAssistant(formData),
    onSuccess: (res) => {
      if (res.success && res.consultation) {
        const consult = res.consultation;
        setMessages((prev) => [
          ...prev,
          {
            id: consult.assistantMessageId || `ast-${Date.now()}`,
            role: 'assistant',
            content: consult.content,
            intentDetected: consult.intentDetected,
            evidence: consult.evidence,
            timestamp: consult.timestamp || new Date().toISOString(),
          },
        ]);

        if (consult.followUpSuggestions && consult.followUpSuggestions.length > 0) {
          setDynamicSuggestions(consult.followUpSuggestions);
        }

        if (ttsEnabled) {
          speakMessage(consult.content);
        }
      }
      setSelectedFile(null);
      setPreviewUrl('');
    },
    onError: (err) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: chatLanguage === 'mr'
            ? 'क्षमस्व, संदेश प्रक्रिया करताना अडचण आली. कृपया पुन्हा प्रयत्न करा.'
            : chatLanguage === 'hi'
            ? 'क्षमा करें, संदेश संसाधित करते समय त्रुटि हुई। कृपया पुनः प्रयास करें।'
            : 'Apologies, an error occurred while processing your query. Please try again.',
          isError: true,
          timestamp: new Date().toISOString(),
        }
      ]);
    }
  });

  const handleSendMessage = (e, customText = null) => {
    if (e && e.preventDefault) e.preventDefault();
    const textToSend = customText !== null ? customText : inputMessage;
    if (!textToSend.trim() && !selectedFile) return;

    setInputMessage('');

    setMessages((prev) => [
      ...prev,
      {
        id: `usr-${Date.now()}`,
        role: 'user',
        content: textToSend || (chatLanguage === 'mr' ? '[पिकाचे छायाचित्र जोडले]' : '[Attached crop specimen photo]'),
        imageUrl: previewUrl,
        timestamp: new Date().toISOString(),
      },
    ]);

    const formData = new FormData();
    formData.append('farm_id', selectedFarmId || '');
    formData.append('message', textToSend);
    formData.append('language', chatLanguage);
    if (selectedFile) {
      formData.append('image', selectedFile);
    }

    mutation.mutate(formData);
  };

  const handleClearChat = () => {
    if (window.confirm(chatLanguage === 'mr' ? 'चॅट इतिहास साफ करायचा का?' : 'Clear conversation history?')) {
      setMessages([getInitialWelcome(chatLanguage)]);
      setDynamicSuggestions([]);
    }
  };

  const handleLanguageChange = (newLang) => {
    setChatLanguage(newLang);
    if (setGlobalLanguage) setGlobalLanguage(newLang);
    // If chat only contains the welcome message, update it to the new language
    if (messages.length <= 1) {
      setMessages([getInitialWelcome(newLang)]);
    }
  };

  // Preset Prompts based on Language & Context
  const defaultPrompts = chatLanguage === 'mr' ? [
    { label: '💧 पाणी कधी द्यायचे?', text: 'माझ्या पिकाला आज पाणी देणे आवश्यक आहे का?' },
    { label: '🏪 टोमॅटोचे आजचे बाजारभाव?', text: 'टोमॅटोचे आजचे बाजारभाव काय आहेत?' },
    { label: '🍃 पाने पिवळी का पडत आहेत?', text: 'माझ्या टोमॅटोची पाने पिवळी पडत आहेत, काय करावे?' },
    { label: '🏛️ पीएम किसान व नमो शेतकरी योजना?', text: 'पीएम किसान आणि नमो शेतकरी योजनेची माहिती काय आहे?' },
    { label: '🧪 NPK म्हणजे काय?', text: 'खतांमध्ये NPK म्हणजे काय?' },
    { label: '🌦️ उद्या पाऊस पडेल का?', text: 'उद्या हवामान कसे राहील आणि पाऊस पडेल का?' },
  ] : chatLanguage === 'hi' ? [
    { label: '💧 पानी कब देना चाहिए?', text: 'क्या मेरी फसल को आज सिंचाई की आवश्यकता है?' },
    { label: '🏪 टमाटर का आज का मंडी भाव?', text: 'टमाटर का आज का मंडी भाव क्या है?' },
    { label: '🍃 पत्तियां पीली क्यों पड़ रही हैं?', text: 'टमाटर की पत्तियां पीली हो रही हैं, क्या उपचार करें?' },
    { label: '🏛️ पीएम किसान योजना?', text: 'पीएम किसान सम्मान निधि योजना के क्या लाभ हैं?' },
    { label: '🧪 NPK क्या है?', text: 'उर्वरकों में NPK का क्या अर्थ है?' },
    { label: '🌦️ कल बारिश होगी কি?', text: 'कल मौसम कैसा रहेगा, क्या बारिश होगी?' },
  ] : [
    { label: '💧 Should I irrigate today?', text: 'Should I irrigate my crop today based on weather and soil moisture?' },
    { label: '🏪 Today\'s Tomato Mandi Price?', text: 'What is today\'s tomato mandi price?' },
    { label: '🍃 Why are my tomato leaves turning yellow?', text: 'My tomato leaves are turning yellow, what should I do?' },
    { label: '🏛️ PM-KISAN & Subsidy Schemes?', text: 'What are the benefits and application steps for PM-KISAN?' },
    { label: '🧪 What is NPK?', text: 'What is NPK in fertilizer?' },
    { label: '🌦️ Will it rain tomorrow?', text: 'Will it rain tomorrow in my farm area?' },
  ];

  const activePromptChips = dynamicSuggestions.length > 0
    ? dynamicSuggestions.map(text => ({ label: text, text }))
    : defaultPrompts;

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-10 h-[calc(100vh-8.5rem)] flex flex-col">
      {/* 1. Header with Farm Context Bar & Language Switcher */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 shadow-sm shrink-0 space-y-3 transition-colors">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shadow-xs">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>AgriVision AI Assistant</span>
                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                  Real-Time ICAR RAG
                </span>
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ground-truth intelligence connected to farm soil records, live Open-Meteo weather, and APMC mandi rates.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Selector Pills */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold">
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  chatLanguage === 'en'
                    ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-300 shadow-2xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('hi')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  chatLanguage === 'hi'
                    ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-300 shadow-2xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                हिंदी
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('mr')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  chatLanguage === 'mr'
                    ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-300 shadow-2xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                मराठी
              </button>
            </div>

            {/* TTS Audio Speech Toggle */}
            <button
              type="button"
              onClick={() => {
                setTtsEnabled(!ttsEnabled);
                if (isSpeaking && window.speechSynthesis) window.speechSynthesis.cancel();
              }}
              className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors ${
                ttsEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
              }`}
              title={ttsEnabled ? 'Voice readout enabled' : 'Voice readout muted'}
            >
              {ttsEnabled ? <Volume2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Clear Chat */}
            <button
              type="button"
              onClick={handleClearChat}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              title="Clear conversation"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Persistent Farm Context Pill Strip */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 overflow-x-auto gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
              <Database className="w-3.5 h-3.5 text-slate-400" />
              <span>Farm:</span>
            </span>
            <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-mono text-slate-800 dark:text-slate-200">
              {selectedFarm?.name || 'Baramati Agro Farm'}
            </span>
            {activeCrop && (
              <span className="bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded font-medium flex items-center gap-1">
                <Sprout className="w-3 h-3" />
                <span>{activeCrop.cropName} ({activeCrop.growthStage || 'Vegetative'})</span>
              </span>
            )}
            {soil && (
              <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300">
                NPK: {soil.nitrogen}/{soil.phosphorus}/{soil.potassium}
              </span>
            )}
          </div>

          <span className="text-slate-400 dark:text-slate-500 shrink-0 font-mono text-[10px]">
            Mode: {chatLanguage.toUpperCase()} • Live Data Connected
          </span>
        </div>
      </div>

      {/* 2. Chat Conversation View */}
      <div className="flex-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-4 overflow-y-auto space-y-4 transition-colors">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                  isUser
                    ? 'bg-slate-900 dark:bg-slate-700 text-white'
                    : 'bg-emerald-700 text-white shadow-xs'
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div className={`max-w-xl space-y-1.5 ${isUser ? 'items-end text-right' : ''}`}>
                <div
                  className={`p-4 rounded-xl text-xs leading-relaxed ${
                    isUser
                      ? 'bg-slate-900 text-white rounded-tr-none'
                      : msg.isError
                      ? 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 rounded-tl-none'
                      : 'bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 rounded-tl-none space-y-2'
                  }`}
                >
                  {msg.imageUrl && (
                    <div className="mb-2 rounded-lg overflow-hidden border border-slate-700 max-h-48">
                      <img src={msg.imageUrl} alt="Attached crop" className="max-h-48 w-full object-cover" />
                    </div>
                  )}

                  {/* Render content with clean markdown formatting */}
                  <div className="whitespace-pre-wrap font-medium">
                    {msg.content}
                  </div>

                  {/* Evidence tag if assistant response */}
                  {!isUser && msg.evidence && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <span>Source: {msg.evidence.source || 'ICAR Agricultural Knowledge Base'}</span>
                    </div>
                  )}
                </div>

                <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono px-1">
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>
          );
        })}

        {mutation.isPending && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl rounded-tl-none flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700 dark:text-emerald-400" />
              <span>Analyzing question, live weather & agronomic models...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 3. Suggested Prompt Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0 scrollbar-none">
        {activePromptChips.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendMessage(null, p.text)}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shadow-2xs flex items-center gap-1"
          >
            <span>{p.label}</span>
          </button>
        ))}
      </div>

      {/* 4. Input Bar with Voice & Image Attachment */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-3 shadow-sm shrink-0 space-y-2 transition-colors">
        {previewUrl && (
          <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span className="text-slate-700 dark:text-slate-200 font-semibold truncate max-w-xs">
                Specimen photo attached for diagnosis
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                setPreviewUrl('');
              }}
              className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSendMessage} className="flex items-center gap-2">
          {/* File Attachment */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files[0];
              if (file) {
                setSelectedFile(file);
                setPreviewUrl(URL.createObjectURL(file));
              }
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            title="Attach crop leaf or insect photo for vision diagnosis"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          {/* Voice Input Button */}
          <VoiceButton
            isRecording={isRecording}
            onStart={startVoiceRecording}
            onStop={stopVoiceRecording}
          />

          {/* Text Input */}
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder={
              isRecording
                ? 'Listening to voice... speak now'
                : chatLanguage === 'mr'
                ? 'आपला शेतीविषयक प्रश्न विचारा (उदा. टोमॅटोचे आजचे बाजारभाव, खत मात्रा)...'
                : chatLanguage === 'hi'
                ? 'अपना कृषि प्रश्न पूछें (उदा. टमाटर का आज का मंडी भाव, खाद की खुराक)...'
                : 'Ask your farming question (e.g. Will it rain tomorrow? What is NPK?)...'
            }
            className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />

          {/* Send Button */}
          <button
            type="submit"
            disabled={(!inputMessage.trim() && !selectedFile) || mutation.isPending}
            className="p-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white rounded-lg shadow-xs transition-colors"
            title="Send query"
          >
            {mutation.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}
