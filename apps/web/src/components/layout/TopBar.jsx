import { useEffect, useState } from 'react';
import {
  useAppState, getConfig, describeGeocoder, describeRouter, describeAssistant, describeAuth,
  datasetMeta, getDb, describeLocationReason, useT, getLocale,
} from '@jaryq/shared';
import { Icon } from '../ui/Icon.jsx';
import { Badge, Button, IconButton } from '../ui/primitives.jsx';
import { SosHeaderButton } from '../sos/Sos.jsx';
import { exitGuest } from '../../services/guest.js';

/**
 * Top-right corner on desktop: only the SOS action. Profile and theme live in the navigation
 * (Profile, Settings) so nothing competes with SOS here.
 */
export function TopBar() {
  return (
    <div className="top-bar">
      <SosHeaderButton />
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

/** Guest demo (/guest): what is simulated, and the way to a real account. */
export function GuestNotice() {
  const t = useT();
  return (
    <div className="guest-notice">
      <p className="guest-notice__title"><Icon name="info" size={16} /> {t('guest.title')}</p>
      <p>{t('guest.text')}</p>
      <div className="guest-notice__actions">
        <Button variant="primary" size="sm" onClick={() => exitGuest('register')}>{t('auth.createAccount')}</Button>
        <Button variant="secondary" size="sm" onClick={() => exitGuest('login')}>{t('auth.logIn')}</Button>
      </div>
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
        {config.guest && <GuestNotice />}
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
  const { isDemo, guest } = getConfig();
  return (
    <>
      <button type="button" className="demo-badge" onClick={() => setOpen(true)}>
        <span className="demo-badge__dot" />
        {guest ? t('guest.badge') : isDemo ? t('data.badge') : t('data.badgeLive')}
        <Icon name="info" size={14} />
      </button>
      {open && <DataSourcesDialog onClose={() => setOpen(false)} />}
    </>
  );
}
