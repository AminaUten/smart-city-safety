/**
 * Mobile platform bindings: environment, storage (AsyncStorage), location (expo-location),
 * phone calls and haptics. Everything else comes from @jaryq/shared.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { Linking, Platform } from 'react-native';
import { setDeviceLocation, setLocating } from '@jaryq/shared';

/**
 * Expo inlines EXPO_PUBLIC_* variables only when they are read as
 * `process.env.EXPO_PUBLIC_NAME`, so each one is listed here explicitly.
 */
export const env = {
  EXPO_PUBLIC_APP_MODE: process.env.EXPO_PUBLIC_APP_MODE,
  EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
  EXPO_PUBLIC_APP_NAME: process.env.EXPO_PUBLIC_APP_NAME,
  EXPO_PUBLIC_MAP_PROVIDER: process.env.EXPO_PUBLIC_MAP_PROVIDER,
  EXPO_PUBLIC_MAPTILER_KEY: process.env.EXPO_PUBLIC_MAPTILER_KEY,
  EXPO_PUBLIC_MOBILE_MAP_RENDERER: process.env.EXPO_PUBLIC_MOBILE_MAP_RENDERER,
  EXPO_PUBLIC_GEOCODING_PROVIDER: process.env.EXPO_PUBLIC_GEOCODING_PROVIDER,
  EXPO_PUBLIC_ROUTING_PROVIDER: process.env.EXPO_PUBLIC_ROUTING_PROVIDER,
  EXPO_PUBLIC_OSRM_URL: process.env.EXPO_PUBLIC_OSRM_URL,
  EXPO_PUBLIC_ORS_KEY: process.env.EXPO_PUBLIC_ORS_KEY,
  EXPO_PUBLIC_AI_PROVIDER: process.env.EXPO_PUBLIC_AI_PROVIDER,
  EXPO_PUBLIC_AUTH_PROVIDER: process.env.EXPO_PUBLIC_AUTH_PROVIDER,
  EXPO_PUBLIC_DATA_PROVIDER: process.env.EXPO_PUBLIC_DATA_PROVIDER,
};

/** AsyncStorage already matches the shared adapter interface (getItem / setItem / removeItem). */
export const storage = Object.assign(AsyncStorage, { kind: 'AsyncStorage' });

export const platformName = Platform.OS;

async function readPosition() {
  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return setDeviceLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy });
  } catch {
    return setDeviceLocation(null, { error: 'unavailable' });
  }
}

/** Ask for permission (if needed) and read the position. */
export async function locateUser() {
  setLocating();
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return setDeviceLocation(null, { error: 'denied' });
  return readPosition();
}

/** On start: use the real position only if permission was already granted. */
export async function initLocation() {
  setDeviceLocation(null, { error: 'unavailable' });
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === 'granted') await readPosition();
  } catch {
    /* keep demo location */
  }
}

export function callNumber(number) {
  Linking.openURL(`tel:${number}`).catch(() => {});
}

export function openUrl(url) {
  Linking.openURL(url).catch(() => {});
}

export const haptic = {
  tap: () => Haptics.selectionAsync().catch(() => {}),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
};
