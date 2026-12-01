import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { useEffect } from 'react';
import { useAppState, useT, getConfig } from '@jaryq/shared';
import { MapLayout } from './layouts/MapLayout.jsx';
import { ExplorePage } from './pages/ExplorePage.jsx';
import { PlacePage } from './pages/PlacePage.jsx';
import { RoutePage } from './pages/RoutePage.jsx';
import { SavedPage } from './pages/SavedPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { LoginPage, RegisterPage, VerifyPage, NotFoundPage } from './pages/AuthPages.jsx';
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

export default function App() {
  useApplyTheme();
  const t = useT();
  const ready = useAppState((s) => s.ready);
  const initError = useAppState((s) => s.initError);
  const language = useAppState((s) => s.language);

  // Keep <html lang> and the tab title in the chosen language.
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${getConfig().branding.name} · ${t('app.tagline')}`;
  }, [language, t]);

  if (!ready) return <Splash />;
  if (initError) return <Splash error={t('errors.startFailed', { error: initError })} />;

  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<MapLayout />}>
            <Route index element={<ExplorePage />} />
            <Route path="place/:placeId" element={<PlacePage />} />
            <Route path="route" element={<RoutePage />} />
            <Route path="saved" element={<SavedPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="verify" element={<VerifyPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
