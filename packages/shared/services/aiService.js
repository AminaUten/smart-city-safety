/**
 * AI chat service — the only thing the chat UI talks to.
 *
 *   demo    → local prepared answers (services/ai/demoAssistant.js)
 *   backend → POST {apiBaseUrl}/ai/chat
 *             body:     { message, history: [{ role, content }], context: { location, selectedPlace } }
 *             response: { text, actions?: Action[], quickReplies?: string[] }
 *
 * Keep model keys on the server; never call an LLM provider directly from the client.
 *
 * Messages may carry `i18n: { en, ru, kk }` — the UI shows the variant for the current language.
 * Action labels are i18n keys (labelKey + labelParams); a backend may send a plain `label` instead.
 *
 * Action types the UI understands:
 *   { type: 'select-place', placeId }   { type: 'route-to', placeId }   { type: 'open-planner' }
 *   { type: 'call', number }            { type: 'show-filter', filterId }
 */
import { getConfig } from './core/registry.js';
import { apiRequest } from './core/http.js';
import { createChatMessage } from '../models/index.js';
import { sleep } from '../utils/time.js';
import { demoReply, welcomeTexts } from './ai/demoAssistant.js';

export function describeAssistant() {
  const p = getConfig().ai.provider;
  return { provider: p, isDemo: p !== 'backend', labelKey: p === 'backend' ? 'assistant.liveLabel' : 'assistant.demoLabel' };
}

export function getWelcomeMessage() {
  return createChatMessage('assistant', welcomeTexts.en, { source: 'demo', i18n: welcomeTexts, quickReplies: [], isWelcome: true });
}

/**
 * @param {string} message
 * @param {Array} conversationHistory  previous ChatMessage objects
 * @param {{ location?: object, selectedPlace?: object }} context
 * @returns {Promise<ChatMessage>}
 */
export async function sendMessage(message, conversationHistory = [], context = {}) {
  const cfg = getConfig();
  if (cfg.ai.provider === 'backend') {
    const res = await apiRequest('/ai/chat', {
      method: 'POST',
      timeoutMs: 30000,
      body: {
        message,
        history: conversationHistory.filter((m) => !m.isWelcome).map((m) => ({ role: m.role, content: m.text })),
        context: {
          language: context.language || 'en',
          location: context.location ? { latitude: context.location.latitude, longitude: context.location.longitude } : null,
          selectedPlace: context.selectedPlace ? { id: context.selectedPlace.id, name: context.selectedPlace.name } : null,
        },
      },
    });
    return createChatMessage('assistant', res.text, { source: 'backend', actions: res.actions || [], quickReplies: res.quickReplies || [] });
  }

  const [reply] = await Promise.all([demoReply(message, conversationHistory, context), sleep(cfg.ai.typingDelayMs)]);
  return createChatMessage('assistant', reply.text, {
    source: 'demo',
    i18n: reply.i18n,
    actions: reply.actions,
    quickReplies: reply.quickReplies,
    intent: reply.intent,
  });
}
