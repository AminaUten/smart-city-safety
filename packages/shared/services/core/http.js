/**
 * HTTP helpers. All network access goes through here so timeouts, auth headers
 * and error shapes are consistent. UI components never call fetch directly.
 */
import { getConfig, getAuthToken, notifyUnauthorized } from './registry.js';
import { browserApiRequest } from './browserBackend.js';

export class ServiceError extends Error {
  constructor(message, { status, code, cause, field, retryAfter, data } = {}) {
    super(message);
    this.name = 'ServiceError';
    this.status = status;
    this.code = code;
    this.cause = cause;
    /** Form field the error belongs to (API validation errors). */
    this.field = field;
    /** Seconds until the action can be retried (rate limits, resend cooldowns). */
    this.retryAfter = retryAfter;
    /** Full error body from the API. */
    this.data = data;
  }
}

export async function fetchJson(url, { method = 'GET', headers = {}, body, signal, timeoutMs = 12000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  const onAbort = () => controller.abort(signal.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const res = await fetch(url, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    if (looksLikeHtml(res, text)) {
      // A static host (Netlify, GitHub Pages…) answered with its web page: there is no Lumière API here.
      throw new ServiceError('The Lumière server is not available at this address.', { status: res.status, code: 'not-api' });
    }
    const data = text ? safeParse(text) : null;
    if (!res.ok) {
      const retryAfter = data?.retryAfter ?? (Number(res.headers.get('Retry-After')) || undefined);
      throw new ServiceError(data?.message || `Request failed (${res.status})`, {
        status: res.status, code: data?.code || (res.status >= 500 ? 'server' : undefined), field: data?.field, retryAfter, data,
      });
    }
    return data;
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    if (controller.signal.aborted) throw new ServiceError('The service took too long to respond.', { code: 'timeout', cause: e });
    throw new ServiceError('Network error — check your connection.', { code: 'network', cause: e });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
}

function looksLikeHtml(res, text) {
  const type = res.headers?.get?.('Content-Type') || '';
  return type.includes('text/html') || /^\s*<(!doctype|html)/i.test(text || '');
}

function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 200) };
  }
}

/**
 * Call the Lumière API: apiRequest('/contacts', { method: 'POST', body }).
 * A 401 on an authenticated request means the session ended — the auth store signs the user out.
 */
export async function apiRequest(path, opts = {}) {
  const { apiBaseUrl, backend } = getConfig();
  const token = opts.auth === false ? null : getAuthToken();
  if (backend === 'browser') {
    // Public demo without a server: same endpoints and rules, stored in this browser (see browserBackend.js).
    try {
      return await browserApiRequest(path, { method: opts.method, body: opts.body, token });
    } catch (e) {
      if (token && e instanceof ServiceError && e.status === 401) notifyUnauthorized();
      throw e;
    }
  }
  if (!apiBaseUrl) {
    throw new ServiceError('No backend configured. Set VITE_API_BASE_URL / EXPO_PUBLIC_API_BASE_URL.', { code: 'no-backend' });
  }
  try {
    return await fetchJson(`${apiBaseUrl.replace(/\/$/, '')}${path}`, {
      ...opts,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(opts.headers || {}) },
    });
  } catch (e) {
    if (e instanceof ServiceError && e.code === 'not-api') {
      // Deployed as plain static files without the API: switch to the built-in browser backend
      // (the same one the demo build uses) so sign-up, sign-in, contacts and SOS still work.
      getConfig().backend = 'browser';
      return apiRequest(path, opts);
    }
    if (token && e instanceof ServiceError && e.status === 401) notifyUnauthorized();
    throw e;
  }
}

export const isAbortError = (e) => e?.name === 'AbortError';
