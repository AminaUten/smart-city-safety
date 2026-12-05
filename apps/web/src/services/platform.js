/**
 * Web platform bindings: storage adapter, geolocation and phone calls.
 * Everything else comes from @jaryq/shared.
 */
import { createWebStorageAdapter, setDeviceLocation, setLocating } from '@jaryq/shared';

/** `kind` "session" keeps data only until the tab is closed (guest demo); "local" keeps it on this device. */
export function createStorage(kind = 'local') {
  try {
    return createWebStorageAdapter(kind === 'session' ? window.sessionStorage : window.localStorage);
  } catch {
    return createWebStorageAdapter({ getItem() { throw new Error(); }, setItem() { throw new Error(); }, removeItem() {} });
  }
}

/** Ask the browser for the current position. Resolves to the location applied in the app store. */
export function locateUser({ prompt = true } = {}) {
  if (!('geolocation' in navigator)) return Promise.resolve(setDeviceLocation(null, { error: 'unsupported' }));
  setLocating();
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(setDeviceLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy })),
      (err) => resolve(setDeviceLocation(null, { error: err.code === 1 ? 'denied' : 'unavailable' })),
      { enableHighAccuracy: true, timeout: prompt ? 12000 : 6000, maximumAge: 60000 },
    );
  });
}

/** On start: use the real position only if permission was already granted (no surprise prompt). */
export async function initLocation() {
  setDeviceLocation(null, { error: 'unavailable' });
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' });
    if (status?.state === 'granted') await locateUser({ prompt: false });
  } catch {
    /* permissions API not supported — keep the demo location until the user taps "locate" */
  }
}

export function callNumber(number) {
  window.location.href = `tel:${number}`;
}

/**
 * Fresh position for an SOS alert — only called when the user chose to share their location.
 * Unlike the map, any real position is used (no Astana bounds, never the demo point). Null if denied.
 */
export function getSosLocation() {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  });
}

/** sms: link with recipients and body pre-filled (works on iOS and Android; ignored on most desktops). */
export function smsLink(phones, body) {
  return `sms:${phones.join(',')}?&body=${encodeURIComponent(body)}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function vibrate(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}
