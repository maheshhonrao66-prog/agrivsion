import React from 'react';
import { Mic, Square, Volume2, Loader2 } from 'lucide-react';

/**
 * VoiceButton - Professional Multilingual AgTech Audio Action Button
 */
export default function VoiceButton({
  isRecording = false,
  isSpeaking = false,
  onStart,
  onStop,
  size = 'md',
  showLabel = false,
  label = 'Voice Input',
  className = '',
}) {
  const isBusy = isRecording || isSpeaking;

  const handleClick = (e) => {
    e.preventDefault();
    if (isRecording) {
      if (onStop) onStop();
    } else {
      if (onStart) onStart();
    }
  };

  const sizeClasses = {
    sm: 'p-1.5 text-xs',
    md: 'p-2 text-sm',
    lg: 'px-4 py-2.5 text-sm gap-2',
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`relative inline-flex items-center justify-center rounded-xl font-medium transition-all focus:outline-none ${
        isRecording
          ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30 animate-pulse'
          : isSpeaking
          ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-xs'
      } ${sizeClasses[size] || sizeClasses.md} ${className}`}
      title={isRecording ? 'Stop voice recording' : 'Speak your question (EN / HI / MR)'}
      aria-label={label}
    >
      {/* Pulse ring for recording */}
      {isRecording && (
        <span className="absolute -inset-1 rounded-xl bg-rose-500/20 animate-ping pointer-events-none" />
      )}

      {isRecording ? (
        <Square className="w-4 h-4 fill-current" />
      ) : isSpeaking ? (
        <Volume2 className="w-4 h-4 animate-bounce" />
      ) : (
        <Mic className="w-4 h-4 text-emerald-700" />
      )}

      {showLabel && (
        <span className="font-semibold truncate">
          {isRecording ? 'Listening...' : isSpeaking ? 'Speaking...' : label}
        </span>
      )}
    </button>
  );
}
