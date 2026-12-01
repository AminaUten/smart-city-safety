import { useEffect } from 'react';
import { Platform, View, Text } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initializeApp, useAppState, useT } from '@jaryq/shared';
import { env, storage, platformName, initLocation } from '../services/platform.js';
import { fontMap } from '../styles/fonts.js';
import { useTheme } from '../styles/theme.js';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Start shared services once: AsyncStorage + EXPO_PUBLIC_* env vars.
const ready = initializeApp({ env, storage, platform: platformName }).then(() => initLocation());

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  const appReady = useAppState((s) => s.ready);
  const initError = useAppState((s) => s.initError);
  const theme = useTheme();
  const t = useT();

  useEffect(() => { ready.catch(() => {}); }, []);
  useEffect(() => {
    if ((fontsLoaded || fontError) && appReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError, appReady]);
  useEffect(() => { SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {}); }, [theme.colors.background]);

  if ((!fontsLoaded && !fontError) || !appReady) return null;
  if (initError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: theme.colors.background }}>
        <Text style={{ color: theme.colors.danger, textAlign: 'center' }}>{t('errors.startFailed', { error: initError })}</Text>
      </View>
    );
  }

  const sheet = Platform.OS === 'ios'
    ? { presentation: 'formSheet', sheetAllowedDetents: [0.62, 1], sheetGrabberVisible: true, sheetCornerRadius: theme.radii.xl }
    : { presentation: 'modal' };

  return (
    <SafeAreaProvider>
      <StatusBar style={theme.isNight ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="place/[id]" options={{ ...sheet, contentStyle: { backgroundColor: theme.colors.surface } }} />
        <Stack.Screen name="assistant" options={{ presentation: 'modal', contentStyle: { backgroundColor: theme.colors.surface } }} />
        <Stack.Screen name="auth/login" options={{ presentation: 'modal' }} />
        <Stack.Screen name="auth/register" options={{ presentation: 'modal' }} />
        <Stack.Screen name="auth/verify" options={{ presentation: 'modal' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
