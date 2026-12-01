import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAppState, useAuth, useTrustedContacts, dismissWelcome, useT, getConfig } from '@jaryq/shared';
import { MapLayout } from './layouts/MapLayout.jsx';
import { ExplorePage } from './pages/ExplorePage.jsx';
import { PlacePage } from './pages/PlacePage.jsx';
import { RoutePage } from './pages/RoutePage.jsx';
import { SavedPage } from './pages/SavedPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import {
  AuthLayout, WelcomePage, LoginPage, RegisterPage, VerifyPage, ForgotPasswordPage, ResetPasswordPage, NotFoundPage,
} from './pages/AuthPages.jsx';
import { SosProvider } from './components/sos/Sos.jsx';
import { ContactsSetupDialog } from './components/contacts/TrustedContacts.jsx';
import { ToastProvider } from './hooks/useToast.jsx';
import { useApplyTheme } from './hooks/useTheme.js';
import { LogoMark } from './components/ui/Logo.jsx';

function Splash({ error }) {
  const t = useT();
  return (
    <div className="splash">
      <span className="splash__flame"><LogoMark size={64} /></span>
      {error ? <p className="splash__error">{error}</p> : <p>{t('splash')}</p>}
    </div>
  );
}

/**
 * Trusted-contacts setup: shown right after a new account is confirmed, and on each later visit while
 * no contact is saved (SOS needs at least one). "Later" hides it until the next visit.
 */
function ContactsSetupGate() {
  const { justRegistered } = useAuth();
  const { items, status } = useTrustedContacts();
  const [dismissed, setDismissed] = useState(false);
  const open = !dismissed && status === 'ready' && (justRegistered || items.length === 0);
  if (!open) return null;
  return <ContactsSetupDialog onClose={() => { dismissWelcome(); setDismissed(true); }} />;
}

/** Signed out: only the authentication screens. */
function SignedOutRoutes() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route index element={<WelcomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="verify" element={<VerifyPage />} />
        <Route path="forgot" element={<ForgotPasswordPage />} />
        <Route path="reset" element={<ResetPasswordPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/** Signed in: the map app, with SOS available on every screen. */
function SignedInRoutes() {
  return (
    <SosProvider>
      <Routes>
        <Route element={<MapLayout />}>
          <Route index element={<ExplorePage />} />
          <Route path="place/:placeId" element={<PlacePage />} />
          <Route path="route" element={<RoutePage />} />
          <Route path="saved" element={<SavedPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
          {['login', 'register', 'verify', 'forgot', 'reset'].map((p) => <Route key={p} path={p} element={<Navigate to="/" replace />} />)}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      <ContactsSetupGate />
    </SosProvider>
  );
}

export default function App() {
  useApplyTheme();
  const t = useT();
  const ready = useAppState((s) => s.ready);
  const initError = useAppState((s) => s.initError);
  const language = useAppState((s) => s.language);
  const { status } = useAuth();

  // Keep <html lang> and the tab title in the chosen language.
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${getConfig().branding.name} · ${t('app.tagline')}`;
  }, [language, t]);

  if (initError) return <Splash error={t('errors.startFailed', { error: initError })} />;
  if (!ready || status === 'loading') return <Splash />;

  // BASE_URL is "/" locally and "/<repo>/" on GitHub Pages.
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';
  return (
    <ToastProvider>
      <BrowserRouter basename={basename}>
        {status === 'signedIn' ? <SignedInRoutes /> : <SignedOutRoutes />}
      </BrowserRouter>
    </ToastProvider>
  );
}
