/**
 * Minimal HTTP layer on node:http: routing, JSON bodies, errors, CORS, security headers
 * and static hosting of the built web app.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';

export class HttpError extends Error {
  constructor(status, message, { code, field, retryAfter, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
    this.retryAfter = retryAfter;
    this.details = details;
  }
}

const MAX_BODY_BYTES = 32 * 1024;

export function createRouter() {
  const routes = [];
  const add = (method, pattern, handler) => {
    const keys = [];
    const regex = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}/?$`);
    routes.push({ method, regex, keys, handler });
  };
  return {
    get: (p, h) => add('GET', p, h),
    post: (p, h) => add('POST', p, h),
    patch: (p, h) => add('PATCH', p, h),
    delete: (p, h) => add('DELETE', p, h),
    match(method, pathname) {
      let pathMatched = false;
      for (const r of routes) {
        const m = r.regex.exec(pathname);
        if (!m) continue;
        pathMatched = true;
        if (r.method !== method) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        return { handler: r.handler, params };
      }
      return pathMatched ? { methodNotAllowed: true } : null;
    },
  };
}

export async function readBody(req) {
  const type = String(req.headers['content-type'] || '');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Request body is too large.', { code: 'too-large' });
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return { body: {}, raw };
  if (type.includes('application/json')) {
    try {
      const body = JSON.parse(raw);
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object');
      return { body, raw };
    } catch {
      throw new HttpError(400, 'Invalid JSON body.', { code: 'bad-request' });
    }
  }
  if (type.includes('application/x-www-form-urlencoded')) {
    return { body: Object.fromEntries(new URLSearchParams(raw)), raw };
  }
  throw new HttpError(415, 'Send JSON (Content-Type: application/json).', { code: 'bad-request' });
}

export function sendJson(res, status, data, headers = {}) {
  const body = status === 204 ? '' : JSON.stringify(data ?? {});
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}

export function sendError(res, err, log) {
  if (err instanceof HttpError) {
    const headers = err.retryAfter ? { 'Retry-After': String(err.retryAfter) } : {};
    return sendJson(res, err.status, { message: err.message, code: err.code, field: err.field, retryAfter: err.retryAfter, ...err.details }, headers);
  }
  log?.error?.(err);
  return sendJson(res, 500, { message: 'Something went wrong on the server.', code: 'server-error' });
}

export function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
}

/** CORS for an explicit allow-list only. Returns true if the request was a handled preflight. */
export function applyCors(req, res, allowed) {
  const origin = req.headers.origin;
  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(origin && allowed.includes(origin) ? 204 : 403);
    res.end();
    return true;
  }
  return false;
}

export function clientIp(req, trustProxy) {
  if (trustProxy) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (fwd) return fwd;
  }
  return req.socket.remoteAddress || 'unknown';
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

/** Serve apps/web/dist with SPA fallback to index.html. Returns false if the folder is missing. */
export function serveStatic(req, res, root) {
  if (!root || !existsSync(root)) return false;
  const url = new URL(req.url, 'http://x');
  let rel = decodeURIComponent(url.pathname);
  const file = path.resolve(root, `.${rel}`);
  if (!file.startsWith(path.resolve(root))) return false;
  let target = file;
  if (!existsSync(target) || statSync(target).isDirectory()) {
    target = path.join(root, 'index.html');
    rel = '/index.html';
    if (!existsSync(target)) return false;
  }
  const ext = path.extname(target);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(target).pipe(res);
  return true;
}
