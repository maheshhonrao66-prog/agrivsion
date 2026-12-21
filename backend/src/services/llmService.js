/**
 * Optional LLM used only to rephrase grounded answers (see consultationService).
 * Supports Google Gemini and any OpenAI-compatible endpoint (OpenAI, Groq, Ollama, vLLM).
 * Returns null when not configured or on failure; callers keep their grounded draft.
 */
const axios = require('axios');
const config = require('../config');

class LLMService {
  constructor() {
    const c = config.llm;
    this.geminiApiKey = c.geminiApiKey;
    this.openAiApiKey = c.openAiApiKey;
    this.baseUrl = (c.baseUrl || (this.openAiApiKey ? 'https://api.openai.com/v1' : '')).replace(/\/+$/, '');
    // gemini-2.5-flash is closed to new API keys; 3.5 Flash-Lite is Google's recommended replacement.
    this.model = c.model || (this.geminiApiKey ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini');
    this.timeoutMs = c.timeoutMs;
    // Tried in order when a Gemini model is busy (503), rate-limited (429) or retired (404).
    const extra = (process.env.LLM_FALLBACK_MODELS || 'gemini-flash-lite-latest,gemini-flash-latest')
      .split(',').map((s) => s.trim()).filter(Boolean);
    this.geminiModels = [...new Set([this.model, ...extra])];
  }

  isConfigured() {
    return Boolean(this.geminiApiKey || (this.openAiApiKey && this.baseUrl));
  }

  getProviderName() {
    if (this.geminiApiKey) return `Google Gemini (${this.geminiModels.join(' → ')})`;
    if (this.openAiApiKey) return `OpenAI-compatible (${this.model})`;
    return 'none';
  }

  async generateResponse({ systemPrompt, userPrompt, history = [], temperature = 0.2, maxTokens = 1024, timeoutMs = null }) {
    const timeout = timeoutMs || this.timeoutMs;
    if (this.geminiApiKey) {
      const contents = history.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] }));
      contents.push({ role: 'user', parts: [{ text: userPrompt }] });
      // All attempts share one time budget so a busy model cannot push the reply past the client timeout.
      const deadline = Date.now() + timeout;
      for (const model of this.geminiModels) {
        const remaining = deadline - Date.now();
        if (remaining < 2000) break;
        const generationConfig = { temperature, maxOutputTokens: maxTokens };
        // Gemini 2.5 Flash models "think" by default, which spends the output budget and adds
        // latency; a chat answer does not need it.
        if (/2\.5-flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };
        try {
          const res = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
            {
              ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
              contents,
              generationConfig,
            },
            { headers: { 'x-goog-api-key': this.geminiApiKey, 'Content-Type': 'application/json' }, timeout: remaining }
          );
          const text = res.data?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
          if (text) return { text, provider: 'Google Gemini', model };
          console.warn(`[LLMService] Gemini ${model} returned no text (finishReason: ${res.data?.candidates?.[0]?.finishReason || 'n/a'}).`);
        } catch (err) {
          const status = err.response?.status;
          const reason = err.response?.data?.error?.message || err.message;
          console.warn(`[LLMService] Gemini ${model} failed: ${status || ''} ${reason}`);
          // Only a busy, rate-limited or retired model is worth retrying on another model.
          if (![404, 429, 500, 503].includes(status)) break;
        }
      }
    }

    if (this.openAiApiKey && this.baseUrl) {
      try {
        const messages = [];
        if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
        for (const m of history.slice(-6)) messages.push({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content });
        messages.push({ role: 'user', content: userPrompt });
        const res = await axios.post(`${this.baseUrl}/chat/completions`, {
          model: this.model, messages, temperature, max_tokens: maxTokens,
        }, {
          headers: { Authorization: `Bearer ${this.openAiApiKey}`, 'Content-Type': 'application/json' },
          timeout,
        });
        const text = res.data?.choices?.[0]?.message?.content?.trim();
        if (text) return { text, provider: 'OpenAI-compatible', model: this.model };
      } catch (err) {
        console.warn(`[LLMService] OpenAI-compatible call failed: ${err.response?.status || ''} ${err.message}`);
      }
    }
    return null;
  }
}

module.exports = new LLMService();
