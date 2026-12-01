/**
 * AI assistant conversation state. The conversation is persisted locally (last 60 messages).
 */
import { createStore } from './createStore.js';
import { appStore, selectPlace, showFilter } from './appStore.js';
import { routeToPlace } from './plannerStore.js';
import { sendMessage, getWelcomeMessage } from '../services/aiService.js';
import { getPlaceById } from '../services/locationsService.js';
import { getDb } from '../services/core/registry.js';
import { createChatMessage } from '../models/index.js';

export const assistantStore = createStore({
  open: false,
  messages: [],
  status: 'idle', // idle | thinking
  error: null,
});

const persist = () => getDb().setValue('chatHistory', assistantStore.getState().messages.slice(-60));

export async function hydrateAssistant() {
  const saved = await getDb().getValue('chatHistory', []);
  assistantStore.setState({ messages: saved.length ? saved : [getWelcomeMessage()] });
}

export const openAssistant = () => assistantStore.setState({ open: true });
export const closeAssistant = () => assistantStore.setState({ open: false });
export const toggleAssistant = () => assistantStore.setState((s) => ({ open: !s.open }));

export async function sendAssistantMessage(text) {
  const trimmed = text.trim();
  if (!trimmed || assistantStore.getState().status === 'thinking') return;
  const history = assistantStore.getState().messages;
  const userMsg = createChatMessage('user', trimmed);
  assistantStore.setState({ messages: [...history, userMsg], status: 'thinking', error: null });
  try {
    const { location, selectedPlace } = appStore.getState();
    const { language } = appStore.getState();
    const reply = await sendMessage(trimmed, history, { location, selectedPlace, language });
    assistantStore.setState((s) => ({ messages: [...s.messages, reply], status: 'idle' }));
  } catch (e) {
    assistantStore.setState({ status: 'idle', error: e.code ? `errors.${e.code}` : 'assistant.unavailable' });
  }
  persist();
}

export function resetConversation() {
  assistantStore.setState({ messages: [getWelcomeMessage()], error: null, status: 'idle' });
  persist();
}

/**
 * Apply an assistant action's state changes and tell the platform what to show next.
 * @returns {Promise<{ navigate: 'place'|'planner'|null, placeId?: string, call?: string }>}
 */
export async function runAssistantAction(action) {
  switch (action.type) {
    case 'select-place': {
      const place = await selectPlace(action.placeId);
      return { navigate: place ? 'place' : null, placeId: action.placeId };
    }
    case 'route-to': {
      const place = await getPlaceById(action.placeId);
      if (place) routeToPlace(place);
      return { navigate: 'planner' };
    }
    case 'open-planner':
      return { navigate: 'planner' };
    case 'show-layer':
    case 'show-filter':
      showFilter(action.filterId || action.layerId);
      return { navigate: null };
    case 'call':
      return { navigate: null, call: action.number };
    default:
      return { navigate: null };
  }
}
