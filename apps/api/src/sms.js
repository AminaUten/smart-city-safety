/**
 * SMS delivery for SOS alerts.
 *   twilio → Twilio Programmable Messaging REST API. "Accepted" means Twilio queued the message;
 *            "delivered" is only reported after Twilio's status callback confirms it.
 *   none   → no provider configured. Nothing is sent and the API says so; the apps then offer a
 *            clearly labelled fallback (send the same text from the user's own phone).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Twilio message status → our notification status. */
export function mapTwilioStatus(status) {
  switch (status) {
    case 'delivered':
    case 'read':
      return 'delivered';
    case 'sent':
      return 'sent';
    case 'failed':
    case 'undelivered':
    case 'canceled':
      return 'failed';
    default:
      return 'accepted'; // accepted, scheduled, queued, sending
  }
}

export function createSmsSender(config) {
  const { sms } = config;
  return {
    provider: sms.provider,
    configured: sms.provider !== 'none',
    /** Resolves to { status, providerMessageId } or throws with a readable message. */
    async send({ to, body }) {
      if (sms.provider !== 'twilio') throw new Error('No SMS provider configured.');
      const form = new URLSearchParams({ To: to, Body: body });
      if (sms.messagingServiceSid) form.set('MessagingServiceSid', sms.messagingServiceSid);
      else form.set('From', sms.from);
      if (config.publicUrl) form.set('StatusCallback', `${config.publicUrl}/api/webhooks/twilio/status`);
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sms.accountSid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sms.accountSid}:${sms.authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form,
        signal: AbortSignal.timeout(12_000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Twilio error ${data?.code || res.status}: ${data?.message || 'request rejected'}`);
      return { status: mapTwilioStatus(data.status), providerMessageId: data.sid };
    },
  };
}

/** Validate X-Twilio-Signature: base64(HMAC-SHA1(authToken, url + sorted key/value pairs)). */
export function isValidTwilioSignature({ authToken, url, params, signature }) {
  if (!authToken || !signature) return false;
  const data = Object.keys(params).sort().reduce((acc, k) => acc + k + params[k], url);
  const expected = createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && timingSafeEqual(a, b);
}
