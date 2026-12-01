/**
 * Transactional email. Provider "resend" sends real email through the Resend API.
 * Provider "console" (no RESEND_API_KEY) sends nothing and prints the message to the server log —
 * only allowed outside production, and the API tells the client that no email was sent.
 */
const COPY = {
  en: {
    verify_email: { subject: '{app}: your verification code', intro: 'Use this code to confirm your email address:' },
    reset_password: { subject: '{app}: password reset code', intro: 'Use this code to reset your password:' },
    expires: 'The code expires in {minutes} minutes. If you did not request it, ignore this email.',
    hello: 'Hello {name},',
  },
  ru: {
    verify_email: { subject: '{app}: код подтверждения', intro: 'Введите этот код, чтобы подтвердить адрес электронной почты:' },
    reset_password: { subject: '{app}: код для сброса пароля', intro: 'Введите этот код, чтобы задать новый пароль:' },
    expires: 'Код действует {minutes} минут. Если вы его не запрашивали, просто проигнорируйте письмо.',
    hello: 'Здравствуйте, {name}!',
  },
  kk: {
    verify_email: { subject: '{app}: растау коды', intro: 'Электрондық поштаңызды растау үшін осы кодты енгізіңіз:' },
    reset_password: { subject: '{app}: құпиясөзді қалпына келтіру коды', intro: 'Жаңа құпиясөз орнату үшін осы кодты енгізіңіз:' },
    expires: 'Код {minutes} минут жарамды. Егер сіз сұрамаған болсаңыз, бұл хатты елемеңіз.',
    hello: 'Сәлеметсіз бе, {name}!',
  },
};

const fill = (s, p) => s.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? String(p[k]) : m));
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderCodeEmail({ purpose, code, name, language, appName, minutes }) {
  const c = COPY[language] || COPY.en;
  const p = { app: appName, name, minutes };
  const subject = fill(c[purpose].subject, p);
  const text = [fill(c.hello, p), '', c[purpose].intro, '', code, '', fill(c.expires, p), '', `— ${appName}`].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#FDF2F8;font-family:Manrope,Segoe UI,Arial,sans-serif;color:#25213A">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" style="max-width:480px;background:#FFFFFF;border-radius:18px;padding:28px" cellpadding="0" cellspacing="0">
      <tr><td style="font-size:20px;font-weight:800;color:#6D28D9;padding-bottom:16px">${escapeHtml(appName)}</td></tr>
      <tr><td style="font-size:15px;padding-bottom:8px">${escapeHtml(fill(c.hello, p))}</td></tr>
      <tr><td style="font-size:15px;padding-bottom:16px">${escapeHtml(c[purpose].intro)}</td></tr>
      <tr><td style="font-size:34px;font-weight:800;letter-spacing:8px;color:#DB2777;padding:12px 0 20px">${escapeHtml(code)}</td></tr>
      <tr><td style="font-size:13px;color:#77738A">${escapeHtml(fill(c.expires, p))}</td></tr>
    </table>
  </td></tr></table></body></html>`;
  return { subject, text, html };
}

export function createMailer(config, log) {
  const { email } = config;
  return {
    provider: email.provider,
    /** Resolves to { delivered: boolean, id? }. Throws if the provider rejects the message. */
    async send({ to, subject, text, html }) {
      if (email.provider === 'resend') {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${email.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: email.from, to: [to], subject, text, html }),
          signal: AbortSignal.timeout(10_000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`Resend rejected the email (${res.status}): ${data?.message || 'unknown error'}`);
        return { delivered: true, id: data.id };
      }
      log.info(`\n┌─ [email:console] NOT SENT (no RESEND_API_KEY) ─────────────\n│ To: ${to}\n│ Subject: ${subject}\n│ ${text.split('\n').join('\n│ ')}\n└────────────────────────────────────────────────────────────`);
      return { delivered: false };
    },
  };
}
