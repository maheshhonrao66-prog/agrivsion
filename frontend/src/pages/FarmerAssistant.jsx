import React, { useState, useRef, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Bot, Volume2, VolumeX, Send, Paperclip, Image as ImageIcon,
  X, ShieldCheck, Sprout, Trash2, MapPin, FlaskConical,
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { aiService } from '../services/api';
import VoiceButton from '../components/VoiceButton';

// Render the assistant's light markdown (**bold**, *italic*, bullet lines)
// as React elements. No HTML injection.
function renderInline(text, keyPrefix) {
  const parts = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let last = 0;
  let m;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) parts.push(<strong key={`${keyPrefix}-${i++}`} className="font-semibold">{tok.slice(2, -2)}</strong>);
    else parts.push(<em key={`${keyPrefix}-${i++}`}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function FormattedMessage({ content }) {
  const lines = String(content || '').split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        const bullet = /^([-•*]|\d+\.)\s+/.exec(trimmed);
        if (bullet) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-forest-500 shrink-0">{/^\d/.test(bullet[1]) ? bullet[1] : '•'}</span>
              <span>{renderInline(trimmed.slice(bullet[0].length), idx)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line, idx)}</p>;
      })}
    </div>
  );
}

const LANGS = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'mr', label: 'मराठी' },
];

export default function FarmerAssistant() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { language: globalLanguage, setLanguage: setGlobalLanguage } = useLanguage();

  const [chatLanguage, setChatLanguage] = useState(globalLanguage || 'en');
  const [inputMessage, setInputMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [dynamicSuggestions, setDynamicSuggestions] = useState([]);

  // Localized welcome message
  const getInitialWelcome = (lang) => {
    if (lang === 'mr') {
      return {
        id: 'init-mr',
        role: 'assistant',
        content: `🙏 **नमस्ते! अ‍ॅग्रीव्हिजन एआय (AgriVision AI) मध्ये आपले स्वागत आहे.**\n\nमी आपला डिजिटल शेती सहाय्यक आहे. आपण मला पिके, रोग, कीड नियंत्रण, खतांची मात्रा, हवामान अंदाज, सिंचन नियोजन, बाजारभाव (APMC दर) किंवा सरकारी योजनांबद्दल कोणताही प्रश्न विचारू शकता.\n\n📷 *रोग निदानासाठी आपण झाडाच्या पानाचा फोटो देखील जोडू शकता.*`,
        timestamp: new Date().toISOString(),
      };
    }
    if (lang === 'hi') {
      return {
        id: 'init-hi',
        role: 'assistant',
        content: `🙏 **नमस्ते! एग्रीविज़न एआई (AgriVision AI) में आपका स्वागत है।**\n\nमैं आपका स्मार्ट कृषि सहायक हूँ। आप मुझसे फसलों, रोगों, कीट प्रबंधन, उर्वरक की खुराक, मौसम पूर्वानुमान, सिंचाई, मंडी भाव (APMC दर) या किसी भी कृषि विषय पर सवाल पूछ सकते हैं।\n\n📷 *रोग निदान के लिए आप पौधे या पत्ती की फोटो भी अपलोड कर सकते हैं।*`,
        timestamp: new Date().toISOString(),
      };
    }
    return {
      id: 'init-en',
      role: 'assistant',
      content: `🙏 **Namaste! Welcome to AgriVision AI.**\n\nI am your farming assistant. Ask me about crops, diseases, pests, fertilizers, weather, irrigation, mandi prices, government schemes, or any farming question.\n\n📷 *You can also attach a photo of a leaf or insect to have it checked.*`,
      timestamp: new Date().toISOString(),
    };
  };

  const [messages, setMessages] = useState([getInitialWelcome(chatLanguage)]);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const textInputRef = useRef(null);

  const activeCrop = farmContext?.activeCrop;
  const soil = farmContext?.soil;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  // Follow the app language if it changes elsewhere.
  useEffect(() => {
    if (globalLanguage && globalLanguage !== chatLanguage) setChatLanguage(globalLanguage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalLanguage]);

  // Speech-to-text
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
    recognition.onresult = (event) => setInputMessage(event.results[0][0].transcript);
    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopVoiceRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }
  };

  // Text-to-speech
  const speakMessage = (text) => {
    if (!ttsEnabled || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*_#`~[\]()]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = chatLanguage === 'mr' ? 'mr-IN' : chatLanguage === 'hi' ? 'hi-IN' : 'en-US';
    utterance.rate = 0.95;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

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
        if (ttsEnabled) speakMessage(consult.content);
      }
      setSelectedFile(null);
      setPreviewUrl('');
    },
    onError: (err) => {
      const generic = chatLanguage === 'mr'
        ? 'क्षमस्व, संदेश प्रक्रिया करताना अडचण आली. कृपया पुन्हा प्रयत्न करा.'
        : chatLanguage === 'hi'
        ? 'क्षमा करें, संदेश संसाधित करते समय त्रुटि हुई। कृपया पुनः प्रयास करें।'
        : 'Sorry, something went wrong while answering. Please try again.';
      // Show the server's reason (e.g. "Cannot reach the AgriVision server") so the cause is visible.
      const reason = err?.message && err.message !== 'Request failed' ? `\n\n_${err.message}_` : '';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: generic + reason,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    },
  });

  const handleSendMessage = (e, customText = null) => {
    if (e && e.preventDefault) e.preventDefault();
    const textToSend = customText !== null ? customText : inputMessage;
    if (!textToSend.trim() && !selectedFile) return;
    if (mutation.isPending) return;

    setInputMessage('');
    setMessages((prev) => [
      ...prev,
      {
        id: `usr-${Date.now()}`,
        role: 'user',
        content: textToSend || (chatLanguage === 'mr' ? '[पिकाचे छायाचित्र जोडले]' : '[Attached crop photo]'),
        imageUrl: previewUrl,
        timestamp: new Date().toISOString(),
      },
    ]);

    const formData = new FormData();
    formData.append('farm_id', selectedFarmId || '');
    formData.append('message', textToSend);
    formData.append('language', chatLanguage);
    if (selectedFile) formData.append('image', selectedFile);
    mutation.mutate(formData);
    textInputRef.current?.focus();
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
    if (messages.length <= 1) setMessages([getInitialWelcome(newLang)]);
  };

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
    { label: '🌦️ कल बारिश होगी क्या?', text: 'कल मौसम कैसा रहेगा, क्या बारिश होगी?' },
  ] : [
    { label: '💧 Should I irrigate today?', text: 'Should I irrigate my crop today based on weather and soil moisture?' },
    { label: "🏪 Today's tomato mandi price?", text: "What is today's tomato mandi price?" },
    { label: '🍃 Why are my tomato leaves yellow?', text: 'My tomato leaves are turning yellow, what should I do?' },
    { label: '🏛️ PM-KISAN & subsidy schemes?', text: 'What are the benefits and application steps for PM-KISAN?' },
    { label: '🧪 What is NPK?', text: 'What is NPK in fertilizer?' },
    { label: '🌦️ Will it rain tomorrow?', text: 'Will it rain tomorrow in my farm area?' },
  ];

  const activePromptChips = dynamicSuggestions.length > 0
    ? dynamicSuggestions.map((text) => ({ label: text, text }))
    : defaultPrompts;

  const onlyWelcome = messages.length <= 1;

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100dvh-12.5rem)] lg:h-[calc(100dvh-7.5rem)] min-h-[480px]">
      <div className="surface flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-white to-sage-50/70 dark:from-slate-900 dark:to-forest-950/50">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-forest-500 to-forest-800 text-white flex items-center justify-center shadow-md">
                  <Bot className="w-5 h-5" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-forest-400 ring-2 ring-white dark:ring-slate-900" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-slate-900 dark:text-white leading-tight">AI Farmer Assistant</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Uses your farm's soil records, Open-Meteo weather and APMC mandi rates when available
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold" role="group" aria-label="Chat language">
                {LANGS.map(({ code, label }) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleLanguageChange(code)}
                    aria-pressed={chatLanguage === code}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      chatLanguage === code
                        ? 'bg-white dark:bg-slate-700 text-forest-800 dark:text-forest-200 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setTtsEnabled(!ttsEnabled);
                  if (isSpeaking && window.speechSynthesis) window.speechSynthesis.cancel();
                }}
                aria-pressed={ttsEnabled}
                className={`p-2 rounded-xl transition-colors ${
                  ttsEnabled
                    ? 'bg-forest-100 dark:bg-forest-900/60 text-forest-800 dark:text-forest-200'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={ttsEnabled ? 'Read replies aloud: on' : 'Read replies aloud: off'}
              >
                {ttsEnabled ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" />}
              </button>

              <button
                type="button"
                onClick={handleClearChat}
                className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                title="Clear conversation"
              >
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>

          {/* Farm context (real data only) */}
          <div className="mt-3 flex items-center gap-2 overflow-x-auto text-[11px] -mb-0.5 pb-0.5">
            {selectedFarm ? (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                <MapPin className="w-3 h-3 text-forest-600" /> {selectedFarm.name}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 shrink-0">
                No farm selected: answers will be general
              </span>
            )}
            {activeCrop && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-forest-50 dark:bg-forest-950/60 border border-forest-200 dark:border-forest-800 text-forest-800 dark:text-forest-200 shrink-0">
                <Sprout className="w-3 h-3" />
                {activeCrop.cropName}{activeCrop.growthStage ? ` · ${activeCrop.growthStage}` : ''}
              </span>
            )}
            {soil && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shrink-0 font-mono">
                <FlaskConical className="w-3 h-3 text-forest-600" />
                N-P-K {soil.nitrogen ?? '—'}/{soil.phosphorus ?? '—'}/{soil.potassium ?? '—'}
              </span>
            )}
          </div>
        </div>

        {/* Conversation */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 bg-[radial-gradient(circle_at_1px_1px,rgb(197_208_200/0.35)_1px,transparent_0)] dark:bg-[radial-gradient(circle_at_1px_1px,rgb(60_74_65/0.35)_1px,transparent_0)] [background-size:22px_22px]" aria-live="polite">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex items-end gap-2.5 animate-fade-up ${isUser ? 'flex-row-reverse' : ''}`}>
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-forest-500 to-forest-800 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div className={`max-w-[85%] sm:max-w-[75%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`px-4 py-3 text-sm leading-relaxed shadow-xs ${
                      isUser
                        ? 'bg-gradient-to-br from-forest-600 to-forest-800 text-white rounded-2xl rounded-br-md'
                        : msg.isError
                        ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 rounded-2xl rounded-bl-md'
                        : 'bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-2xl rounded-bl-md'
                    }`}
                  >
                    {msg.imageUrl && (
                      <div className="mb-2 -mx-1 -mt-1 rounded-xl overflow-hidden max-h-56">
                        <img src={msg.imageUrl} alt="Attached crop" className="max-h-56 w-full object-cover" />
                      </div>
                    )}
                    {isUser ? (
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    ) : (
                      <FormattedMessage content={msg.content} />
                    )}
                    {!isUser && msg.evidence?.source && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-forest-600 dark:text-forest-400 shrink-0 mt-px" />
                        <span>Source: {msg.evidence.source}</span>
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 px-1">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            );
          })}

          {mutation.isPending && (
            <div className="flex items-end gap-2.5 animate-fade-in">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-forest-500 to-forest-800 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="px-4 py-3.5 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-2xl rounded-bl-md flex items-center gap-1.5" aria-label="Assistant is typing">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="w-2 h-2 rounded-full bg-forest-500 animate-bounce-dot" style={{ animationDelay: `${d * 0.16}s` }} />
                ))}
              </div>
            </div>
          )}

          {/* Starter prompts shown as cards on a fresh chat */}
          {onlyWelcome && !mutation.isPending && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 sm:pl-10">
              {defaultPrompts.map((p) => (
                <button
                  key={p.text}
                  type="button"
                  onClick={() => handleSendMessage(null, p.text)}
                  className="text-left px-3.5 py-3 rounded-xl bg-white/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-forest-300 dark:hover:border-forest-700 hover:shadow-card text-sm text-slate-700 dark:text-slate-200 transition-all"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Follow-up chips */}
        {!onlyWelcome && (
          <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto px-4 sm:px-5 pt-2.5">
            {activePromptChips.map((p, idx) => (
              <button
                key={idx}
                type="button"
                disabled={mutation.isPending}
                onClick={() => handleSendMessage(null, p.text)}
                className="px-3 py-1.5 rounded-full bg-forest-50 dark:bg-forest-950/50 hover:bg-forest-100 dark:hover:bg-forest-900/60 border border-forest-200/70 dark:border-forest-800 text-forest-800 dark:text-forest-200 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-50"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <div className="shrink-0 p-3 sm:p-4">
          {previewUrl && (
            <div className="mb-2 p-2 pr-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 animate-fade-up">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src={previewUrl} alt="" className="w-10 h-10 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700" />
                <span className="text-xs text-slate-700 dark:text-slate-200 font-medium truncate flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-forest-600" /> Photo attached
                </span>
              </div>
              <button
                type="button"
                onClick={() => { setSelectedFile(null); setPreviewUrl(''); }}
                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                aria-label="Remove photo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleSendMessage}
            className="flex items-center gap-1.5 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 focus-within:border-forest-400 focus-within:bg-white dark:focus-within:bg-slate-900 focus-within:shadow-glow transition-all"
          >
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
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-forest-700 dark:hover:text-forest-300 hover:bg-white dark:hover:bg-slate-800 transition-colors"
              title="Attach a leaf or insect photo"
            >
              <Paperclip className="w-[18px] h-[18px]" />
            </button>

            <VoiceButton isRecording={isRecording} onStart={startVoiceRecording} onStop={stopVoiceRecording} />

            <input
              ref={textInputRef}
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              aria-label="Your question"
              placeholder={
                isRecording
                  ? 'Listening... speak now'
                  : chatLanguage === 'mr'
                  ? 'आपला शेतीविषयक प्रश्न विचारा...'
                  : chatLanguage === 'hi'
                  ? 'अपना कृषि प्रश्न पूछें...'
                  : 'Ask a farming question...'
              }
              className="flex-1 min-w-0 px-2 py-2 bg-transparent border-0 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:!shadow-none focus:!border-0"
            />

            <button
              type="submit"
              disabled={(!inputMessage.trim() && !selectedFile) || mutation.isPending}
              className="w-10 h-10 rounded-xl bg-gradient-to-br from-forest-600 to-forest-800 text-white flex items-center justify-center shadow-sm hover:brightness-110 disabled:from-slate-200 disabled:to-slate-200 dark:disabled:from-slate-700 dark:disabled:to-slate-700 disabled:text-slate-400 disabled:shadow-none transition-all active:scale-95"
              title="Send"
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          <p className="text-[10px] text-center text-slate-400 mt-2">
            Advice is guidance only. Check pesticide and dose decisions with your local agriculture officer.
          </p>
        </div>
      </div>
    </div>
  );
}
