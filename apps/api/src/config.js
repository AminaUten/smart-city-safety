/**
 * Server configuration from environment variables (see apps/api/.env.example).
 * Secrets (Resend, Twilio) live only here — never in the web or mobile bundle.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
export const API_ROOT = path.resolve(here, '..');
export const REPO_ROOT = path.resolve(API_ROOT, '../..');

/** Load apps/api/.env (if present) without overriding variables already set in the environment. */
export function loadEnvFile() {
  const file = path.join(API_ROOT, '.env');
  if (existsSync(file) && typeof process.loadEnvFile === 'function') process.loadEnvFile(file);
}

const str = (v, d = '') => (typeof v === 'string' && v.trim() !== '' ? v.trim() : d);
const int = (v, d) => (Number.isFinite(Number.parseInt(v, 10)) ? Number.parseInt(v, 10) : d);
const bool = (v, d = false) => (v == null || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

export function createServerConfig(env = process.env) {
  const nodeEnv = str(env.NODE_ENV, 'development');
  const isProduction = nodeEnv === 'production';
  const resendKey = str(env.RESEND_API_KEY);
  const twilioSid = str(env.TWILIO_ACCOUNT_SID);
  const twilioToken = str(env.TWILIO_AUTH_TOKEN);
  const twilioFrom = str(env.TWILIO_FROM_NUMBER);
  const twilioService = str(env.TWILIO_MESSAGING_SERVICE_SID);

  const config = {
    nodeEnv,
    isProduction,
    port: int(env.PORT, 8787),
    host: str(env.HOST, '0.0.0.0'),
    databaseFile: str(env.DATABASE_FILE, path.join(API_ROOT, 'data', 'lumiere.db')),
    /** Comma-separated list of browser origins allowed to call the API (CORS). Same-origin needs nothing. */
    corsOrigins: str(env.CORS_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean),
    /** Public URL of this API (https://api.example.kz). Needed for Twilio delivery-status callbacks. */
    publicUrl: str(env.PUBLIC_API_URL).replace(/\/$/, ''),
    /** Trust X-Forwarded-For (set when running behind a reverse proxy such as Render, Fly or Nginx). */
    trustProxy: bool(env.TRUST_PROXY, false),
    /** Serve the built web app (apps/web/dist) from this server — one deployment for everything. */
    serveWeb: bool(env.SERVE_WEB, isProduction),
    webDist: str(env.WEB_DIST, path.join(REPO_ROOT, 'apps', 'web', 'dist')),

    appName: str(env.APP_NAME, 'Lumière'),
    sessionDays: int(env.SESSION_DAYS, 30),
    codeTtlMinutes: int(env.CODE_TTL_MINUTES, 10),
    resendCooldownSeconds: int(env.RESEND_COOLDOWN_SECONDS, 60),
    /**
     * Confirm new accounts with an emailed code. Set REQUIRE_EMAIL_VERIFICATION=false for a demo server:
     * sign-up then signs the user in at once (passwords are still hashed, sessions still checked).
     */
    requireEmailVerification: bool(env.REQUIRE_EMAIL_VERIFICATION, true),

    email: resendKey
      ? { provider: 'resend', apiKey: resendKey, from: str(env.EMAIL_FROM, 'Lumière <onboarding@resend.dev>') }
      : { provider: 'console' },

    sms: twilioSid && twilioToken && (twilioFrom || twilioService)
      ? { provider: 'twilio', accountSid: twilioSid, authToken: twilioToken, from: twilioFrom, messagingServiceSid: twilioService }
      : { provider: 'none' },
  };

  /**
   * Without an email provider, codes are printed to the server log. In development the API
   * also returns them to the client so the flow can be tested — the UI labels them "Development mode".
   * This is never allowed in production.
   */
  config.exposeDevCodes = config.email.provider === 'console' && !isProduction && bool(env.EXPOSE_DEV_CODES, true);
  return config;
}

export function assertProductionReady(config) {
  if (!config.isProduction) return;
  const problems = [];
  if (config.email.provider !== 'resend' && config.requireEmailVerification) {
    problems.push('RESEND_API_KEY is required in production for email verification (or set REQUIRE_EMAIL_VERIFICATION=false for a demo server).');
  }
  if (config.exposeDevCodes) problems.push('EXPOSE_DEV_CODES must be off in production.');
  if (problems.length) {
    throw new Error(`Refusing to start in production:\n - ${problems.join('\n - ')}`);
  }
}
