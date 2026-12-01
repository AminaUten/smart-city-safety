import { useEffect, useState } from 'react';
import { endpointLabel, useAppState, useFavorites, useT } from '@jaryq/shared';
import { Icon } from '../ui/Icon.jsx';
import { PlaceSearch } from '../search/PlaceSearch.jsx';

/**
 * One end of the route (start or destination). Shows the chosen endpoint;
 * clicking it opens a search with "current location" and saved places as shortcuts.
 */
export function EndpointField({ kind, endpoint, onChange }) {
  const t = useT();
  const [editing, setEditing] = useState(!endpoint);
  const location = useAppState((s) => s.location);
  const { favorites } = useFavorites();

  // An endpoint set from elsewhere (quick picks, "Route here", the assistant) closes the editor.
  const endpointKey = endpoint ? (endpoint.type === 'current' ? 'current' : endpoint.place.id) : null;
  useEffect(() => { setEditing(!endpointKey); }, [endpointKey]);

  const extras = [
    {
      key: 'current',
      icon: 'locate',
      label: location?.isDemo ? t('route.demoLocationOption') : t('route.currentLocation'),
      sublabel: location?.isDemo ? t('route.demoLocationSub') : t('route.useMyPosition'),
      onSelect: () => { onChange({ type: 'current' }); setEditing(false); },
    },
    ...favorites.slice(0, 4).map((f) => ({
      key: f.id,
      icon: 'heart',
      label: f.place.name,
      sublabel: f.place.address,
      onSelect: () => { onChange({ type: 'place', place: f.place }); setEditing(false); },
    })),
  ];

  const dot = <span className={`endpoint__dot endpoint__dot--${kind}`} aria-hidden="true" />;

  if (editing || !endpoint) {
    return (
      <div className="endpoint is-editing">
        {dot}
        <PlaceSearch
          variant="inline"
          autoFocus={!!endpoint}
          placeholder={kind === 'origin' ? t('route.startPlaceholder') : t('route.destPlaceholder')}
          ariaLabel={kind === 'origin' ? t('route.start') : t('route.destination')}
          extraOptions={extras}
          onSelect={(place) => { onChange({ type: 'place', place }); setEditing(false); }}
        />
        {endpoint && (
          <button type="button" className="endpoint__cancel" onClick={() => setEditing(false)} aria-label={t('common.cancel')}>
            <Icon name="close" size={16} />
          </button>
        )}
      </div>
    );
  }

  return (
    <button type="button" className="endpoint" onClick={() => setEditing(true)} aria-label={`${kind === 'origin' ? t('route.start') : t('route.destination')}: ${endpointLabel(endpoint)}. ${t('route.change')}`}>
      {dot}
      <span className="endpoint__text">
        <small>{kind === 'origin' ? t('route.from') : t('route.to')}</small>
        <strong>
          {endpoint.type === 'current' && <Icon name="locate" size={14} />} {endpointLabel(endpoint)}
        </strong>
      </span>
      <Icon name="pencil" size={15} className="endpoint__edit" />
    </button>
  );
}
