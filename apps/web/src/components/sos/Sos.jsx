/**
 * SOS — the central safety feature.
 *
 *   <SosProvider>     one shared controller (useSosController) + the full-screen overlay
 *   <SosHeaderButton> compact red SOS button in the top-right corner
 *   <SosCard>         large round SOS button on the main dashboard
 *
 * States: idle → countdown (confirmation, 5 s, cancellable) → sending → submitted | failed; cancelled; blocked.
 * "Sent" is shown only after the API accepted the alert; delivery per contact comes from the SMS provider.
 */
import { createContext, useContext, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  useSosController, useTrustedContacts, useAuth, useAppState, useT, errorText, formatE164, buildSosMessage, getConfig,
} from '@jaryq/shared';
import { Icon } from '../ui/Icon.jsx';
import { Button, Spinner } from '../ui/primitives.jsx';
import { getSosLocation, smsLink, copyText, callNumber, vibrate } from '../../services/platform.js';
import { useToast } from '../../hooks/useToast.jsx';

const SosContext = createContext(null);
export const useSos = () => useContext(SosContext);

const joinNames = (contacts) => contacts.map((c) => c.name).join(', ');

export function SosProvider({ children }) {
  const sos = useSosController({
    getLocation: getSosLocation,
    onPhase: (phase) => {
      if (phase === 'countdown') vibrate(60);
      if (phase === 'submitted') vibrate([80, 60, 80]);
      if (phase === 'failed') vibrate([200, 100, 200]);
    },
  });
  return (
    <SosContext.Provider value={sos}>
      {children}
      {sos.phase !== 'idle' && <SosOverlay sos={sos} />}
    </SosContext.Provider>
  );
}

/* ── Buttons ──────────────────────────────────────────────────────────── */

export function SosHeaderButton({ className = '' }) {
  const t = useT();
  const sos = useSos();
  const { ready } = useTrustedContacts();
  return (
    <button type="button" className={`sos-header ${ready ? '' : 'is-not-ready'} ${className}`} onClick={sos.start}
      aria-label={ready ? t('sos.label') : t('sos.notReadyLabel')} title={ready ? t('sos.label') : t('sos.notReadyLabel')} aria-haspopup="dialog">
      <Icon name="siren" size={18} strokeWidth={2.4} />
      <span>{t('sos.button')}</span>
      {!ready && <span className="sos-header__dot" aria-hidden="true" />}
    </button>
  );
}

export function SosCard() {
  const t = useT();
  const sos = useSos();
  const navigate = useNavigate();
  const { items, ready, status } = useTrustedContacts();
  return (
    <section className={`sos-card ${ready ? '' : 'is-not-ready'}`} aria-labelledby="sos-card-title">
      <button type="button" className="sos-big" onClick={sos.start} aria-label={ready ? t('sos.label') : t('sos.notReadyLabel')} aria-haspopup="dialog">
        <span className="sos-big__ring" aria-hidden="true" />
        <span className="sos-big__label">{t('sos.button')}</span>
      </button>
      <div className="sos-card__text">
        <h2 id="sos-card-title">{t('sos.cardTitle')}</h2>
        {status === 'loading' && !items.length ? (
          <p>{t('common.loading')}</p>
        ) : ready ? (
          <p>{t('sos.cardReady', { names: joinNames(items) })}</p>
        ) : (
          <>
            <p>{t('sos.cardNotReady')}</p>
            <Button size="sm" variant="secondary" icon="userPlus" onClick={() => navigate('/profile#contacts')}>{t('sos.setup')}</Button>
          </>
        )}
      </div>
    </section>
  );
}

/* ── Overlay ──────────────────────────────────────────────────────────── */

function CountdownRing({ seconds, total }) {
  const r = 54;
  const c = 2 * Math.PI * r;
  return (
    <div className="sos-ring" role="timer" aria-live="assertive" aria-atomic="true">
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <circle cx="64" cy="64" r={r} className="sos-ring__track" />
        <circle cx="64" cy="64" r={r} className="sos-ring__progress" strokeDasharray={c} strokeDashoffset={c * (1 - seconds / total)} />
      </svg>
      <span className="sos-ring__value">{seconds}</span>
    </div>
  );
}

function StatusIcon({ tone, icon }) {
  return <span className={`sos-state-icon sos-state-icon--${tone}`}><Icon name={icon} size={34} strokeWidth={2.4} /></span>;
}

function NotificationList({ event }) {
  const t = useT();
  return (
    <ul className="sos-notifs">
      {event.notifications.map((n) => (
        <li key={n.id}>
          <span className="sos-notifs__who"><strong>{n.contactName}</strong><small>{formatE164(n.contactPhone)}</small></span>
          <span className={`sos-pill sos-pill--${n.status}`}>{t(`sos.status.${n.status}`)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Clearly labelled alternative when the server could not send SMS: the user's own phone sends it. */
function PhoneFallback({ message, phones }) {
  const t = useT();
  const toast = useToast();
  return (
    <div className="sos-fallback">
      {getConfig().guest ? (
        // Guest demo: the sample contacts are fictional, so no message app is opened.
        <p className="sos-fallback__label"><Icon name="info" size={14} /> {t('guest.sosNote')}</p>
      ) : (
        <>
          <p className="sos-fallback__label"><Icon name="info" size={14} /> {t('sos.fallbackLabel')}</p>
          <a className="btn btn--accent btn--lg btn--block" href={smsLink(phones, message)}><Icon name="message" size={18} /><span>{t('sos.sendFromPhone')}</span></a>
        </>
      )}
      <details className="sos-message">
        <summary>{t('sos.message')}</summary>
        <pre>{message}</pre>
        <Button size="sm" variant="ghost" icon="copy" onClick={async () => { if (await copyText(message)) toast.show(t('sos.copied'), { icon: 'check' }); }}>
          {t('sos.copy')}
        </Button>
      </details>
    </div>
  );
}

function SosOverlay({ sos }) {
  const t = useT();
  const navigate = useNavigate();
  const { user } = useAuth();
  const language = useAppState((s) => s.language);
  const cancelRef = useRef(null);
  const primaryRef = useRef(null);
  const { phase } = sos;

  // Focus: CANCEL during the countdown, the main action otherwise. Esc cancels / closes.
  useEffect(() => {
    (phase === 'countdown' ? cancelRef : primaryRef).current?.focus();
  }, [phase]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') sos.close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sos]);
  useEffect(() => { if (phase === 'countdown' && sos.secondsLeft < sos.total) vibrate(30); }, [phase, sos.secondsLeft, sos.total]);

  const names = joinNames(sos.contacts);
  const phones = sos.contacts.map((c) => c.phone);
  // Same text the server would send (the server's copy when it has one; location is not added client-side).
  const fallbackMessage = sos.event?.message || buildSosMessage({ name: user?.name || '', language, appName: getConfig().branding.name });

  let body;
  if (phase === 'countdown') {
    body = (
      <>
        <h2 id="sos-title" className="sos-title">{t('sos.confirmTitle')}</h2>
        <CountdownRing seconds={sos.secondsLeft} total={sos.total} />
        <p className="sos-text">{t('sos.countdownText', { names, seconds: sos.secondsLeft })}</p>
        <button type="button" className={`layer-row sos-loc ${sos.includeLocation ? 'is-on' : ''}`} role="switch" aria-checked={sos.includeLocation}
          onClick={() => sos.setIncludeLocation(!sos.includeLocation)}>
          <span className="layer-row__icon"><Icon name="locate" size={18} /></span>
          <span className="layer-row__text"><strong>{t('sos.includeLocation')}</strong><small>{t('sos.locationHint')}</small></span>
          <span className="switch" aria-hidden="true"><span /></span>
        </button>
        <div className="sos-actions">
          <button ref={cancelRef} type="button" className="sos-cancel" onClick={sos.cancel}>{t('sos.cancel')}</button>
          <Button variant="ghost" onClick={sos.sendNow} className="sos-send-now">{t('sos.sendNow')}</Button>
        </div>
      </>
    );
  } else if (phase === 'sending') {
    body = (
      <>
        <span className="sos-state-icon sos-state-icon--sending"><Spinner size={40} /></span>
        <h2 id="sos-title" className="sos-title">{t('sos.sendingTitle')}</h2>
        <p className="sos-text">{t('sos.sendingText')}</p>
      </>
    );
  } else if (phase === 'submitted') {
    body = (
      <>
        <StatusIcon tone="ok" icon="check" />
        <h2 id="sos-title" className="sos-title">{sos.recent ? t('sos.recentTitle') : t('sos.submittedTitle')}</h2>
        <p className="sos-text">{sos.recent ? t('sos.recentText') : t('sos.submittedText')}</p>
        <NotificationList event={sos.event} />
        {sos.event.location && <p className="sos-note"><Icon name="locate" size={14} /> {t('sos.locationIncluded')}</p>}
        {sos.locationMissing && <p className="sos-note sos-note--warn"><Icon name="alert" size={14} /> {t('sos.locationMissing')}</p>}
        <div className="sos-actions sos-actions--row">
          <Button variant="secondary" icon="phone" onClick={() => callNumber('112')}>{t('sos.call112')}</Button>
          <Button ref={primaryRef} variant="primary" onClick={sos.close}>{t('sos.close')}</Button>
        </div>
      </>
    );
  } else if (phase === 'failed') {
    const notConfigured = sos.event?.notificationStatus === 'not_configured';
    const browserDemo = notConfigured && getConfig().backend === 'browser';
    const title = browserDemo ? t('sos.demoTitle') : notConfigured ? t('sos.notConfiguredTitle') : t('sos.failedTitle');
    const text = browserDemo ? t('sos.demoText') : notConfigured ? t('sos.notConfiguredText') : t('sos.failedText');
    body = (
      <>
        <StatusIcon tone={browserDemo ? 'warn' : 'bad'} icon="alert" />
        <h2 id="sos-title" className="sos-title">{title}</h2>
        <p className="sos-text">{text}</p>
        {!notConfigured && sos.error && <p className="sos-error" role="alert">{errorText(sos.error)}</p>}
        {sos.event && !notConfigured && <NotificationList event={sos.event} />}
        <PhoneFallback message={fallbackMessage} phones={phones} />
        <div className="sos-actions sos-actions--row">
          <Button variant="danger" icon="phone" onClick={() => callNumber('112')}>{t('sos.call112')}</Button>
          {!notConfigured && <Button ref={primaryRef} variant="primary" icon="refresh" onClick={sos.retry}>{t('sos.retry')}</Button>}
          <Button ref={notConfigured ? primaryRef : undefined} variant="ghost" onClick={sos.close}>{t('sos.close')}</Button>
        </div>
      </>
    );
  } else if (phase === 'cancelled') {
    body = (
      <>
        <StatusIcon tone="neutral" icon="close" />
        <h2 id="sos-title" className="sos-title">{t('sos.cancelledTitle')}</h2>
        <p className="sos-text">{t('sos.cancelledText')}</p>
        <Button ref={primaryRef} variant="secondary" onClick={sos.close}>{t('sos.close')}</Button>
      </>
    );
  } else if (phase === 'blocked') {
    body = (
      <>
        <StatusIcon tone="warn" icon="users" />
        <h2 id="sos-title" className="sos-title">{t('sos.blockedTitle')}</h2>
        <p className="sos-text">{t('sos.blockedText')}</p>
        <div className="sos-actions">
          <Button ref={primaryRef} variant="primary" size="lg" block icon="userPlus" onClick={() => { sos.close(); navigate('/profile#contacts'); }}>{t('sos.addContacts')}</Button>
          <Button variant="secondary" block icon="phone" onClick={() => callNumber('112')}>{t('sos.call112')}</Button>
          <Button variant="ghost" block onClick={sos.close}>{t('sos.close')}</Button>
        </div>
      </>
    );
  }

  return (
    <div className={`sos-overlay sos-overlay--${phase}`} role="alertdialog" aria-modal="true" aria-labelledby="sos-title">
      <div className="sos-panel">
        <span className="sos-panel__badge"><Icon name="siren" size={16} /> {t('sos.cardTitle')}</span>
        {body}
        {phase !== 'countdown' && phase !== 'cancelled' && <p className="sos-footnote">{t('sos.danger112')}</p>}
      </div>
    </div>
  );
}
