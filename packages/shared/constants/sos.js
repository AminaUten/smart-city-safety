/**
 * SOS rules and the emergency message text. Shared by the API (SMS body) and the apps
 * (preview, and the "send from my phone" fallback), so every channel says exactly the same thing.
 */
export const SOS_COUNTDOWN_SECONDS = 5;
export const MIN_TRUSTED_CONTACTS = 1;
export const MAX_TRUSTED_CONTACTS = 2;

const TEMPLATES = {
  en: {
    title: 'EMERGENCY ALERT!',
    body: '{name} has activated the SOS function.',
    ask: 'Please contact them as soon as possible.',
    location: 'Location',
    accuracy: '±{meters} m',
  },
  ru: {
    title: 'ЭКСТРЕННОЕ ОПОВЕЩЕНИЕ!',
    body: '{name} активировал(а) функцию SOS.',
    ask: 'Пожалуйста, свяжитесь с этим человеком как можно скорее.',
    location: 'Местоположение',
    accuracy: '±{meters} м',
  },
  kk: {
    title: 'ШҰҒЫЛ ХАБАРЛАМА!',
    body: '{name} SOS функциясын іске қосты.',
    ask: 'Онымен мүмкіндігінше тезірек байланысыңыз.',
    location: 'Орналасқан жері',
    accuracy: '±{meters} м',
  },
};

export const mapLink = ({ latitude, longitude }) =>
  `https://maps.google.com/?q=${Number(latitude).toFixed(6)},${Number(longitude).toFixed(6)}`;

/**
 * "EMERGENCY ALERT!\n\n<First Last> has activated the SOS function.\n\nPlease contact them as soon as possible."
 * plus a map link only when the user chose to share their location.
 */
export function buildSosMessage({ name, location = null, language = 'en', appName = 'Lumière' }) {
  const tpl = TEMPLATES[language] || TEMPLATES.en;
  const lines = [tpl.title, '', tpl.body.replace('{name}', name), '', tpl.ask];
  if (location) {
    const acc = location.accuracy ? ` (${tpl.accuracy.replace('{meters}', Math.round(location.accuracy))})` : '';
    lines.push('', `${tpl.location}: ${mapLink(location)}${acc}`);
  }
  lines.push('', `— ${appName}`);
  return lines.join('\n');
}
