import { useState } from 'react';
import { categoryColors } from '@jaryq/design-system';
import { routeCardModel, useT } from '@jaryq/shared';
import { Icon } from '../ui/Icon.jsx';
import { Badge } from '../ui/primitives.jsx';

const MODE_ICON = { walk: 'footprints', lrt: 'tram', bus: 'bus' };

/** Mode sequence chips: 🚶 → 🚊 → 🚶 */
function ModeStrip({ modes }) {
  const t = useT();
  return (
    <span className="mode-strip" aria-label={modes.map((m) => t(`route.mode.${m}`)).join(' → ')}>
      {modes.map((m, i) => (
        <span key={i} className="mode-strip__item">
          {i > 0 && <Icon name="chevronRight" size={12} className="mode-strip__sep" />}
          <span className={`mode-chip mode-chip--${m}`}><Icon name={MODE_ICON[m]} size={13} /></span>
        </span>
      ))}
    </span>
  );
}

/** One route option: totals, walking vs. on-board time, transfers, safety figures and step-by-step segments. */
export function RouteCard({ route, selected, onSelect }) {
  const t = useT();
  const m = routeCardModel(route);
  const [open, setOpen] = useState(false);
  const showSegments = selected && (open || m.kind === 'transit');

  return (
    <div className={`route-card ${selected ? 'is-selected' : ''} ${m.isDemo ? 'is-demo' : ''}`}>
      <button type="button" className="route-card__main" onClick={onSelect} aria-pressed={selected}>
        <div className="route-card__top">
          <span className="route-card__title"><ModeStrip modes={m.modes} /> {m.title}</span>
          <span className="route-card__badges">
            {m.isDemo && <Badge tone="demo" icon="alert">{t('common.estimate')}</Badge>}
            {m.badges.map((b) => <Badge key={b.id} tone={b.tone} icon={b.icon}>{b.label}</Badge>)}
          </span>
        </div>
        <div className="route-card__stats">
          <span className="route-card__time">{m.duration}</span>
          <span className="route-card__dist">{m.distance}</span>
        </div>
        <div className="route-card__facts">
          <span><Icon name="footprints" size={14} /> {m.walkingLabel} · {m.walkDistanceLabel}</span>
          {m.rideLabel && <span><Icon name="tram" size={14} /> {m.rideLabel}</span>}
          {m.transfersLabel && <span><Icon name="transfer" size={14} /> {m.transfersLabel}</span>}
        </div>
        <div className={`route-card__safety ${m.safeSpots > 0 ? 'has-spots' : ''}`}>
          <Icon name={m.isDemo ? 'info' : 'shieldCheck'} size={15} />
          <span>{m.isDemo ? m.demoLabel : m.safeSpotsLabel}{m.mainStreetsLabel ? ` · ${m.mainStreetsLabel}` : ''}</span>
        </div>
        {m.isEstimate && !m.isDemo && <p className="route-card__estimate"><Icon name="clock" size={13} /> {t('route.transitNote')}</p>}
      </button>

      {selected && m.breakdown.length > 0 && (
        <div className="route-card__breakdown">
          {m.breakdown.map((b) => (
            <span key={b.category} className="breakdown-pill" style={{ '--cat-color': categoryColors[b.colorKey] }}>
              <Icon name={b.icon} size={13} color={categoryColors[b.colorKey]} /> {b.count} {b.label}
            </span>
          ))}
        </div>
      )}

      {selected && m.kind === 'walk' && (
        <button type="button" className="link-btn route-card__toggle" onClick={() => setOpen((o) => !o)}>{open ? t('route.hideSegments') : t('route.showSegments')}</button>
      )}

      {showSegments && (
        <ol className="segments">
          {m.segments.map((s, i) => (
            <li key={i} className={`segment segment--${s.type}`} style={{ '--seg-color': s.type === 'ride' ? categoryColors[s.colorKey] : undefined }}>
              <span className="segment__icon"><Icon name={s.icon} size={15} /></span>
              <div className="segment__body">
                <strong>{s.title}</strong>
                {s.lines.map((l, j) => <small key={j}>{l}</small>)}
              </div>
              <span className="segment__time">{s.duration}{s.isEstimate ? '*' : ''}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
