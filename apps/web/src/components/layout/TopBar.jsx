import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  useAppState, useAuth, cycleTheme, getConfig, initials, describeGeocoder, describeRouter, describeAssistant, describeAuth,
  datasetMeta, getDb, describeLocationReason, useT, getLocale,
} from '@jaryq/shared';
import { Icon } from '../ui/Icon.jsx';
import { Badge, Button, IconButton } from '../ui/primitives.jsx';

const THEME_ICON = { auto: 'clock', night: 'moon', light: 'sun' };

export function ThemeButton() {
  const t = useT();
  const pref = useAppState((s) => s.themePreference);
  return <IconButton icon={THEME_ICON[pref]} label={t(`profile.themeHint.${pref}`)} onClick={cycleTheme} />;
}

/** Profile button — always in the top-right corner. */
export function AvatarButton() {
  const t = useT();
  const { user } = useAuth();
  return (
    <Link to="/profile" className="avatar-btn" aria-label={user ? `${t('nav.profile')}: ${user.name}` : t('nav.profile')} title={user ? user.name : t('nav.profile')}>
      {user ? initials(user.name) : <Icon name="user" size={20} />}
    </Link>
  );
}

/** Top-right cluster on desktop: theme + profile. */
export function TopBar() {
  return (
    <div className="top-bar">
      <ThemeButton />
      <AvatarButton />
    </div>
  );
}

function SourceRow({ label, value, live }) {
  const t = useT();
  return (
    <div className="source-row">
      <span>{label}</span>
      <span className="source-row__value">{value}</span>
      <Badge tone={live ? 'info' : 'demo'}>{live ? t('common.live') : t('common.demo')}</Badge>
    </div>
  );
}

/** Explains exactly what is demo and what is real. */
export function DataSourcesDialog({ onClose }) {
  const t = useT();
  const config = getConfig();
  const geo = describeGeocoder();
  const router = describeRouter();
  const ai = describeAssistant();
  const auth = describeAuth();
  const location = useAppState((s) => s.location);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={t('data.title')} onClick={(e) => e.stopPropagation()}>
        <header className="dialog__header">
          <h2>{config.isDemo ? t('data.titleDemo') : t('data.title')}</h2>
          <IconButton icon="close" label={t('common.close')} size="sm" variant="ghost" onClick={onClose} />
        </header>
        <p className="dialog__lead">{t('data.lead', { name: config.branding.name })}</p>
        <div className="source-list">
          <SourceRow label={t('data.places')} value={t('data.placesValue', { date: new Date(datasetMeta.generatedAt).toLocaleDateString(getLocale()) })} live={false} />
          <SourceRow label={t('data.transit')} value={t('data.transitValue')} live={false} />
          <SourceRow label={t('data.search')} value={t(geo.labelKey)} live={geo.isLive} />
          <SourceRow label={t('data.routes')} value={t(router.labelKey)} live={router.isLive} />
          <SourceRow label={t('data.ai')} value={t(ai.labelKey)} live={!ai.isDemo} />
          <SourceRow label={t('data.auth')} value={auth.isDemo ? t('data.authDemo') : t('data.backend')} live={!auth.isDemo} />
          <SourceRow label={t('data.userData')} value={config.data.provider === 'backend' ? t('data.backend') : t('data.onDevice', { kind: getDb().adapterKind })} live={config.data.provider === 'backend'} />
          <SourceRow label={t('data.location')} value={location?.isDemo ? t('data.locationDemo') : t('data.locationGps')} live={!location?.isDemo} />
        </div>
        {location?.isDemo && <p className="dialog__note"><Icon name="info" size={14} /> {describeLocationReason(location)}</p>}
        <p className="dialog__note">{t('data.note')}</p>
        <Button variant="primary" block onClick={onClose}>{t('common.gotIt')}</Button>
      </div>
    </div>
  );
}

export function DemoBadge() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { isDemo } = getConfig();
  return (
    <>
      <button type="button" className="demo-badge" onClick={() => setOpen(true)}>
        <span className="demo-badge__dot" />
        {isDemo ? t('data.badge') : t('data.badgeLive')}
        <Icon name="info" size={14} />
      </button>
      {open && <DataSourcesDialog onClose={() => setOpen(false)} />}
    </>
  );
}
