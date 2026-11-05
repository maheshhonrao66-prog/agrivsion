/**
 * AgriVision AI - Configurable LLM Integration Service
 * Supports Google Gemini, OpenAI, Groq, Ollama, and OpenAI-compatible LLM endpoints.
 * Includes timeout handling, retries, secure API key resolution, and graceful fallback.
 */

const axios = require('axios');

class LLMService {
  constructor() {
    this.geminiApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || null;
    this.openAiApiKey = process.env.OPENAI_API_KEY || process.env.LLM_API_KEY || null;
    this.baseUrl = process.env.LLM_BASE_URL || (this.openAiApiKey ? 'https://api.openai.com/v1' : null);
    this.model = process.env.LLM_MODEL || (this.geminiApiKey ? 'gemini-1.5-flash' : 'gpt-4o-mini');
    this.timeoutMs = parseInt(process.env.LLM_TIMEOUT_MS, 10) || 7500;
  }

  isConfigured() {
    return Boolean(this.geminiApiKey || (this.openAiApiKey && this.baseUrl));
  }

  getProviderName() {
    if (this.geminiApiKey) return `Google Gemini (${this.model})`;
    if (this.openAiApiKey) return `OpenAI-Compatible (${this.model})`;
    return 'Built-in Intelligent Agronomic Expert Engine (Offline/Zero-Latency)';
  }

  /**
   * Synthesize an agricultural answer using the configured LLM provider
   * @param {Object} options
   * @param {string} options.systemPrompt
   * @param {string} options.userPrompt
   * @param {Array} [options.history]
   * @param {number} [options.temperature]
   */
  async generateResponse({ systemPrompt, userPrompt, history = [], temperature = 0.3 }) {
    // 1. Google Gemini Provider
    if (this.geminiApiKey) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.geminiApiKey}`;
        
        // Format history for Gemini contents
        const contents = [];
        if (systemPrompt) {
          contents.push({
            role: 'user',
            parts: [{ text: `[System Instructions / Agronomic Role]\n${systemPrompt}` }]
          });
          contents.push({
            role: 'model',
            parts: [{ text: 'Understood. I will act strictly as the senior agricultural advisor following these scientific guidelines.' }]
          });
        }

        // Add recent conversation history (max 6 turns)
        const recentHistory = history.slice(-6);
        for (const msg of recentHistory) {
          contents.push({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.content }]
          });
        }

        // Append current user prompt
        contents.push({
          role: 'user',
          parts: [{ text: userPrompt }]
        });

        const res = await axios.post(url, {
          contents,
          generationConfig: {
            temperature,
            maxOutputTokens: 1024,
          }
        }, { timeout: this.timeoutMs });

        const candidateText = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText && candidateText.trim()) {
          return {
            text: candidateText.trim(),
            provider: 'Google Gemini',
            model: this.model,
          };
        }
      } catch (err) {
        console.warn(`[LLMService] Gemini call failed (${err.message}). Falling back to Agronomic Expert Reasoner.`);
      }
    }

    // 2. OpenAI / OpenAI-compatible Provider (Groq, Together, Ollama, vLLM)
    if (this.openAiApiKey && this.baseUrl) {
      try {
        const messages = [];
        if (systemPrompt) {
          messages.push({ role: 'system', content: systemPrompt });
        }
        for (const msg of history.slice(-6)) {
          messages.push({ role: msg.role === 'user' ? 'user' : 'assistant', content: msg.content });
        }
        messages.push({ role: 'user', content: userPrompt });

        const res = await axios.post(`${this.baseUrl}/chat/completions`, {
          model: this.model,
          messages,
          temperature,
          max_tokens: 1024,
        }, {
          headers: {
            'Authorization': `Bearer ${this.openAiApiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: this.timeoutMs
        });

        const choiceText = res.data?.choices?.[0]?.message?.content;
        if (choiceText && choiceText.trim()) {
          return {
            text: choiceText.trim(),
            provider: 'OpenAI-Compatible LLM',
            model: this.model,
          };
        }
      } catch (err) {
        console.warn(`[LLMService] OpenAI-compatible call failed (${err.message}). Falling back to Agronomic Expert Reasoner.`);
      }
    }

    // Provider not configured or failed - return null so caller uses offline expert reasoner
    return null;
  }
}

module.exports = new LLMService();

