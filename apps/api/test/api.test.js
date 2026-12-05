/**
 * End-to-end API tests over real HTTP with an in-memory database.
 * Run: npm run test:api   (or: npm test --workspace @jaryq/api)
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { assertProductionReady, createServerConfig } from '../src/config.js';
import { startServer } from '../src/server.js';

function makeFakeSms() {
  const sent = [];
  let mode = 'ok';
  let n = 0;
  return {
    sent,
    setMode: (m) => { mode = m; },
    provider: 'twilio',
    configured: true,
    async send({ to, body }) {
      if (mode === 'fail') throw new Error('Twilio error 21211: invalid To number');
      sent.push({ to, body });
      n += 1;
      return { status: 'accepted', providerMessageId: `SM${String(n).padStart(32, '0')}` };
    },
  };
}

async function boot({ sms, env = {} } = {}) {
  const config = createServerConfig({
    NODE_ENV: 'test', DATABASE_FILE: ':memory:', PORT: '0', HOST: '127.0.0.1', RESEND_COOLDOWN_SECONDS: '60', ...env,
  });
  const srv = await startServer(config, { quiet: true, deps: sms ? { sms } : {} });
  const base = `http://127.0.0.1:${srv.port}`;
  const api = async (method, path, { body, token, headers = {}, form } = {}) => {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : form ? new URLSearchParams(form) : undefined,
    });
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null };
  };
  return { ...srv, api, config };
}

const person = (over = {}) => ({
  firstName: 'Aigerim', lastName: 'Nurlanova', email: 'aigerim@example.kz', phone: '+77011234567',
  password: 'Lumiere2026', confirmPassword: 'Lumiere2026', language: 'en', ...over,
});

/** Register + verify; returns { token, user }. */
async function signUp(api, over = {}) {
  const p = person(over);
  const r = await api('POST', '/auth/register', { body: p });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const v = await api('POST', '/auth/verify-email', { body: { email: p.email, code: r.data.verification.devCode } });
  assert.equal(v.status, 200, JSON.stringify(v.data));
  return v.data;
}

describe('accounts', () => {
  let ctx;
  before(async () => { ctx = await boot(); });
  after(() => ctx.close());

  it('reports configured providers honestly', async () => {
    const r = await ctx.api('GET', '/health');
    assert.equal(r.data.email, 'console');
    assert.equal(r.data.sms, 'none');
  });

  it('validates registration input', async () => {
    const cases = [
      [{ email: 'not-an-email' }, 'invalid-email', 'email'],
      [{ password: 'short1', confirmPassword: 'short1' }, 'weak-password', 'password'],
      [{ password: 'onlyletters', confirmPassword: 'onlyletters' }, 'weak-password', 'password'],
      [{ confirmPassword: 'Different123' }, 'password-mismatch', 'confirmPassword'],
      [{ phone: '+7123' }, 'invalid-phone', 'phone'],
      [{ firstName: '' }, 'invalid-name', 'firstName'],
    ];
    for (const [over, code, field] of cases) {
      const r = await ctx.api('POST', '/auth/register', { body: person(over) });
      assert.equal(r.status, 400, `${code}: ${JSON.stringify(r.data)}`);
      assert.equal(r.data.code, code);
      assert.equal(r.data.field, field);
    }
  });

  it('registers, blocks login until the email is verified, then verifies', async () => {
    const reg = await ctx.api('POST', '/auth/register', { body: person() });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.verification.emailSent, false, 'console provider must not claim the email was sent');
    assert.match(reg.data.verification.devCode, /^\d{6}$/);

    const early = await ctx.api('POST', '/auth/login', { body: { email: 'aigerim@example.kz', password: 'Lumiere2026' } });
    assert.equal(early.status, 403);
    assert.equal(early.data.code, 'email-unverified');
    assert.equal(early.data.verification.cooldown, true, 'resend cooldown is respected');

    const resend = await ctx.api('POST', '/auth/resend-verification', { body: { email: 'aigerim@example.kz' } });
    assert.equal(resend.status, 429);
    assert.equal(resend.data.code, 'resend-cooldown');
    assert.ok(resend.data.retryAfter > 0);

    const wrong = await ctx.api('POST', '/auth/verify-email', { body: { email: 'aigerim@example.kz', code: '000000' === reg.data.verification.devCode ? '111111' : '000000' } });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.code, 'invalid-code');
    assert.equal(wrong.data.attemptsLeft, 4);

    const ok = await ctx.api('POST', '/auth/verify-email', { body: { email: 'AIGERIM@example.kz', code: reg.data.verification.devCode } });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.token.length > 30);
    assert.equal(ok.data.user.name, 'Aigerim Nurlanova');
    assert.equal(ok.data.user.emailVerified, true);
    assert.equal(ok.data.user.password_hash, undefined);

    const reuse = await ctx.api('POST', '/auth/verify-email', { body: { email: 'aigerim@example.kz', code: reg.data.verification.devCode } });
    assert.equal(reuse.data.code, 'already-verified');
  });

  it('prevents duplicate email and phone', async () => {
    const e = await ctx.api('POST', '/auth/register', { body: person({ phone: '+77019998877' }) });
    assert.equal(e.status, 409);
    assert.equal(e.data.code, 'email-taken');
    const p = await ctx.api('POST', '/auth/register', { body: person({ email: 'other@example.kz' }) });
    assert.equal(p.status, 409);
    assert.equal(p.data.code, 'phone-taken');
  });

  it('logs in, rejects a wrong password, restores the session and logs out', async () => {
    const bad = await ctx.api('POST', '/auth/login', { body: { email: 'aigerim@example.kz', password: 'Wrong12345' } });
    assert.equal(bad.status, 401);
    assert.equal(bad.data.code, 'invalid-credentials');
    const unknown = await ctx.api('POST', '/auth/login', { body: { email: 'nobody@example.kz', password: 'Wrong12345' } });
    assert.equal(unknown.data.code, 'invalid-credentials', 'same error for unknown accounts');

    const login = await ctx.api('POST', '/auth/login', { body: { email: 'aigerim@example.kz', password: 'Lumiere2026' } });
    assert.equal(login.status, 200);
    const me = await ctx.api('GET', '/me', { token: login.data.token });
    assert.equal(me.data.user.email, 'aigerim@example.kz');

    assert.equal((await ctx.api('GET', '/me')).status, 401);
    assert.equal((await ctx.api('GET', '/me', { token: 'forged' })).status, 401);

    assert.equal((await ctx.api('POST', '/auth/logout', { token: login.data.token })).status, 204);
    assert.equal((await ctx.api('GET', '/me', { token: login.data.token })).status, 401);
  });

  it('recovers a password with an emailed code and revokes old sessions', async () => {
    const old = await ctx.api('POST', '/auth/login', { body: { email: 'aigerim@example.kz', password: 'Lumiere2026' } });
    const ghost = await ctx.api('POST', '/auth/password/forgot', { body: { email: 'ghost@example.kz' } });
    assert.equal(ghost.status, 200);
    assert.equal(ghost.data.reset.devCode, undefined);

    const f = await ctx.api('POST', '/auth/password/forgot', { body: { email: 'aigerim@example.kz' } });
    assert.equal(f.status, 200);
    const code = f.data.reset.devCode;
    assert.match(code, /^\d{6}$/);

    const weak = await ctx.api('POST', '/auth/password/reset', { body: { email: 'aigerim@example.kz', code, password: 'weak' } });
    assert.equal(weak.data.code, 'weak-password');
    const r = await ctx.api('POST', '/auth/password/reset', { body: { email: 'aigerim@example.kz', code, password: 'NewPass2026' } });
    assert.equal(r.status, 200);
    assert.ok(r.data.token);

    assert.equal((await ctx.api('GET', '/me', { token: old.data.token })).status, 401, 'old session revoked');
    assert.equal((await ctx.api('POST', '/auth/login', { body: { email: 'aigerim@example.kz', password: 'Lumiere2026' } })).status, 401);
    assert.equal((await ctx.api('POST', '/auth/login', { body: { email: 'aigerim@example.kz', password: 'NewPass2026' } })).status, 200);
  });

  it('updates the profile', async () => {
    const { data } = await ctx.api('POST', '/auth/login', { body: { email: 'aigerim@example.kz', password: 'NewPass2026' } });
    const r = await ctx.api('PATCH', '/me', { token: data.token, body: { firstName: 'Aigerim', lastName: 'Sadykova' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.name, 'Aigerim Sadykova');
  });

  it('rate-limits repeated failed logins', async () => {
    let last;
    for (let i = 0; i < 9; i++) last = await ctx.api('POST', '/auth/login', { body: { email: 'brute@example.kz', password: `Guess${i}xxxx` } });
    assert.equal(last.status, 429);
    assert.equal(last.data.code, 'rate-limited');
  });
});

describe('trusted contacts and SOS without an SMS provider', () => {
  let ctx;
  let token;
  before(async () => {
    ctx = await boot();
    ({ token } = await signUp(ctx.api));
  });
  after(() => ctx.close());

  it('refuses SOS without trusted contacts', async () => {
    const r = await ctx.api('POST', '/sos', { token, body: { idempotencyKey: 'sos-key-0001' } });
    assert.equal(r.status, 409);
    assert.equal(r.data.code, 'no-contacts');
  });

  it('adds, validates, limits, edits and removes contacts', async () => {
    const bad = await ctx.api('POST', '/contacts', { token, body: { name: 'Mom', phone: '123' } });
    assert.equal(bad.data.code, 'invalid-phone');
    const own = await ctx.api('POST', '/contacts', { token, body: { name: 'Me', phone: '+77011234567' } });
    assert.equal(own.data.code, 'own-phone');

    const a = await ctx.api('POST', '/contacts', { token, body: { name: 'Gulnara', phone: '+77017654321', relationship: 'Mother' } });
    assert.equal(a.status, 201);
    assert.equal(a.data.contacts.length, 1);
    const dup = await ctx.api('POST', '/contacts', { token, body: { name: 'Again', phone: '+77017654321' } });
    assert.equal(dup.data.code, 'contact-duplicate');
    const b = await ctx.api('POST', '/contacts', { token, body: { name: 'Dana', phone: '+77051112233' } });
    assert.equal(b.data.contacts.length, 2);
    const c = await ctx.api('POST', '/contacts', { token, body: { name: 'Third', phone: '+77052223344' } });
    assert.equal(c.status, 409);
    assert.equal(c.data.code, 'contacts-limit');

    const id = b.data.contacts[1].id;
    const e = await ctx.api('PATCH', `/contacts/${id}`, { token, body: { name: 'Dana K.', relationship: 'Friend' } });
    assert.equal(e.data.contacts[1].name, 'Dana K.');
    assert.equal(e.data.contacts[1].relationship, 'Friend');

    const d = await ctx.api('DELETE', `/contacts/${id}`, { token });
    assert.equal(d.data.contacts.length, 1);
    assert.equal((await ctx.api('DELETE', `/contacts/${id}`, { token })).status, 404);
  });

  it("does not let one user touch another user's contacts", async () => {
    const other = await signUp(ctx.api, { email: 'dana@example.kz', phone: '+77059990000' });
    const mine = (await ctx.api('GET', '/contacts', { token })).data.contacts[0];
    assert.equal((await ctx.api('PATCH', `/contacts/${mine.id}`, { token: other.token, body: { name: 'Hacked' } })).status, 404);
    assert.equal((await ctx.api('DELETE', `/contacts/${mine.id}`, { token: other.token })).status, 404);
    assert.equal((await ctx.api('GET', '/contacts', { token: other.token })).data.contacts.length, 0);
  });

  it('records the event but never claims delivery when SMS is not configured', async () => {
    const r = await ctx.api('POST', '/sos', { token, body: { idempotencyKey: 'sos-key-0002', language: 'en' } });
    assert.equal(r.status, 201);
    assert.equal(r.data.event.status, 'failed');
    assert.equal(r.data.event.notificationStatus, 'not_configured');
    assert.equal(r.data.event.notifications[0].status, 'not_sent');
    assert.match(r.data.event.message, /^EMERGENCY ALERT!\n\nAigerim Nurlanova has activated the SOS function\.\n\nPlease contact them as soon as possible\./);
    assert.equal(r.data.event.location, null, 'no location unless the user shared it');
  });
});

describe('SOS with an SMS provider', () => {
  const sms = makeFakeSms();
  let ctx;
  let token;
  before(async () => {
    ctx = await boot({ sms, env: { PUBLIC_API_URL: 'https://api.example.kz', TWILIO_AUTH_TOKEN: 'test-token', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_FROM_NUMBER: '+15550001111' } });
    ({ token } = await signUp(ctx.api));
    await ctx.api('POST', '/contacts', { token, body: { name: 'Gulnara', phone: '+77017654321' } });
    await ctx.api('POST', '/contacts', { token, body: { name: 'Dana', phone: '+77051112233' } });
  });
  after(() => ctx.close());

  it('fails cleanly when the provider rejects every message', async () => {
    sms.setMode('fail');
    const r = await ctx.api('POST', '/sos', { token, body: { idempotencyKey: 'sos-fail-0001' } });
    assert.equal(r.status, 201);
    assert.equal(r.data.event.status, 'failed');
    assert.equal(r.data.event.notificationStatus, 'failed');
    assert.match(r.data.event.notifications[0].error, /21211/);
  });

  it('sends to every saved contact, with location only when provided', async () => {
    sms.setMode('ok');
    const r = await ctx.api('POST', '/sos', {
      token, body: { idempotencyKey: 'sos-ok-0001', language: 'ru', location: { latitude: 51.1282, longitude: 71.4306, accuracy: 18 } },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.event.status, 'submitted');
    assert.equal(r.data.event.notificationStatus, 'accepted', 'accepted by provider — not "delivered"');
    assert.deepEqual(sms.sent.map((s) => s.to).sort(), ['+77017654321', '+77051112233']);
    assert.match(sms.sent[0].body, /ЭКСТРЕННОЕ ОПОВЕЩЕНИЕ!/);
    assert.match(sms.sent[0].body, /maps\.google\.com\/\?q=51\.128200,71\.430600/);
  });

  it('never sends twice for the same activation, and enforces a cooldown', async () => {
    const before = sms.sent.length;
    const again = await ctx.api('POST', '/sos', { token, body: { idempotencyKey: 'sos-ok-0001' } });
    assert.equal(again.status, 200);
    assert.equal(again.data.duplicate, true);
    assert.equal(sms.sent.length, before);

    const quick = await ctx.api('POST', '/sos', { token, body: { idempotencyKey: 'sos-ok-0002' } });
    assert.equal(quick.status, 429);
    assert.equal(quick.data.code, 'sos-cooldown');
    assert.ok(quick.data.event.id);
    assert.equal(sms.sent.length, before);
  });

  it('updates delivery status only from signed Twilio callbacks', async () => {
    const list = await ctx.api('GET', '/sos', { token });
    const event = list.data.events.find((e) => e.status === 'submitted');
    const sid = 'SM00000000000000000000000000000001';
    const params = { MessageSid: sid, MessageStatus: 'delivered' };

    const forged = await ctx.api('POST', '/webhooks/twilio/status', { form: params, headers: { 'X-Twilio-Signature': 'nope' } });
    assert.equal(forged.status, 403);

    const url = 'https://api.example.kz/api/webhooks/twilio/status';
    const sig = createHmac('sha1', 'test-token').update(Object.keys(params).sort().reduce((a, k) => a + k + params[k], url)).digest('base64');
    const ok = await ctx.api('POST', '/webhooks/twilio/status', { form: params, headers: { 'X-Twilio-Signature': sig } });
    assert.equal(ok.status, 204);

    const updated = await ctx.api('GET', `/sos/${event.id}`, { token });
    const statuses = updated.data.event.notifications.map((n) => n.status).sort();
    assert.deepEqual(statuses, ['accepted', 'delivered']);
  });
});

describe('demo server: email verification switched off', () => {
  let ctx;
  before(async () => { ctx = await boot({ env: { REQUIRE_EMAIL_VERIFICATION: 'false' } }); });
  after(() => ctx.close());

  it('signs a new account in at once, still hashing the password', async () => {
    const r = await ctx.api('POST', '/auth/register', { body: person({ email: 'demo@example.kz', phone: '+77015550001' }) });
    assert.equal(r.status, 201);
    assert.ok(r.data.token);
    assert.equal(r.data.verification, undefined);
    assert.equal(r.data.user.emailVerified, true);
    const me = await ctx.api('GET', '/me', { token: r.data.token });
    assert.equal(me.status, 200);
    const row = ctx.db.prepare('SELECT password_hash FROM users WHERE email = ?').get('demo@example.kz');
    assert.ok(!row.password_hash.includes('Lumiere2026'));
  });

  it('logs in and out with email and password; protected routes still need a session', async () => {
    const login = await ctx.api('POST', '/auth/login', { body: { email: 'demo@example.kz', password: 'Lumiere2026' } });
    assert.equal(login.status, 200);
    assert.equal((await ctx.api('POST', '/auth/logout', { token: login.data.token })).status, 204);
    assert.equal((await ctx.api('GET', '/me', { token: login.data.token })).status, 401);
    assert.equal((await ctx.api('GET', '/contacts')).status, 401);
    const wrong = await ctx.api('POST', '/auth/login', { body: { email: 'demo@example.kz', password: 'wrongPass1' } });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.code, 'invalid-credentials');
  });

  it('may start in production without an email provider, but then refuses password recovery by email', async () => {
    const config = createServerConfig({ NODE_ENV: 'production', REQUIRE_EMAIL_VERIFICATION: 'false', DATABASE_FILE: ':memory:', PORT: '0', HOST: '127.0.0.1' });
    assert.doesNotThrow(() => assertProductionReady(config));
    assert.throws(() => assertProductionReady(createServerConfig({ NODE_ENV: 'production' })), /RESEND_API_KEY/);
    const srv = await startServer({ ...config, serveWeb: false }, { quiet: true });
    try {
      const res = await fetch(`http://127.0.0.1:${srv.port}/api/auth/password/forgot`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'x@example.kz' }),
      });
      assert.equal(res.status, 503);
      assert.equal((await res.json()).code, 'email-unavailable');
    } finally {
      await srv.close();
    }
  });
});
