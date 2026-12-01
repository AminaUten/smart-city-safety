import { categoryColors } from '@jaryq/design-system';
import { MAP_FILTERS, toggleFilter, useAppState, focusMap, describeLocationReason, useT } from '@jaryq/shared';
import { IconButton } from '../ui/primitives.jsx';
import { Icon } from '../ui/Icon.jsx';
import { locateUser } from '../../services/platform.js';
import { useToast } from '../../hooks/useToast.jsx';

/** The five map filters as chips. Active chips use the pink accent; each has its own icon and colour. */
export function FilterBar({ className = '' }) {
  const t = useT();
  const visible = useAppState((s) => s.visibleFilters);
  return (
    <div className={`filter-bar ${className}`} role="toolbar" aria-label={t('filters.title')}>
      {MAP_FILTERS.map((f) => {
        const on = visible.includes(f.id);
        const color = categoryColors[f.colorKey];
        return (
          <button
            key={f.id}
            type="button"
            className={`filter-chip ${on ? 'is-on' : ''}`}
            aria-pressed={on}
            title={t(`filters.${f.id}Desc`)}
            onClick={() => toggleFilter(f.id)}
            style={{ '--cat-color': color }}
          >
            <span className="filter-chip__icon"><Icon name={f.icon} size={14} color={on ? '#fff' : color} strokeWidth={2.4} /></span>
            <span>{t(`filters.${f.id}`)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MapControls({ map }) {
  const t = useT();
  const toast = useToast();
  const status = useAppState((s) => s.locationStatus);

  const locate = async () => {
    const loc = await locateUser({ prompt: true });
    focusMap({ latitude: loc.latitude, longitude: loc.longitude, zoom: 16 });
    if (loc.isDemo) toast.show(describeLocationReason(loc), { tone: 'demo', icon: 'info', duration: 5000 });
  };

  return (
    <div className="map-controls" aria-label={t('map.controls')}>
      <div className="map-controls__group">
        <IconButton icon="plus" label={t('map.zoomIn')} onClick={() => map?.zoomIn()} />
        <span className="map-controls__divider" />
        <IconButton icon="minus" label={t('map.zoomOut')} onClick={() => map?.zoomOut()} />
      </div>
      <IconButton
        icon="locate"
        label={t('map.locate')}
        className={status === 'locating' ? 'is-busy' : status === 'real' ? 'is-located' : ''}
        onClick={locate}
      />
    </div>
  );
}
