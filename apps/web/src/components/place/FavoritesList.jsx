import { useNavigate } from 'react-router-dom';
import { useFavorites, removeFavorite, routeToPlace, selectPlace, useT } from '@jaryq/shared';
import { EmptyState, IconButton } from '../ui/primitives.jsx';
import { PlaceListItem } from './PlaceListItem.jsx';
import { useToast } from '../../hooks/useToast.jsx';

/**
 * Saved places with actions: open on the map, start a safe route, remove.
 * Used on the Profile page and the Saved tab.
 */
export function FavoritesList({ emptyText, limit }) {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const { favorites } = useFavorites();
  const items = limit ? favorites.slice(0, limit) : favorites;

  if (!favorites.length) return <EmptyState icon="heart" title={emptyText || t('profile.favoritesEmpty')} />;

  return (
    <div className="place-list">
      {items.map((f) => (
        <PlaceListItem
          key={f.id}
          place={f.place}
          trailing={(
            <span className="row-actions">
              <IconButton icon="map" label={t('profile.openOnMap')} size="sm" variant="ghost"
                onClick={() => { selectPlace(f.place); navigate(`/place/${encodeURIComponent(f.placeId)}`); }} />
              <IconButton icon="navigation" label={t('profile.routeTo')} size="sm" variant="ghost"
                onClick={() => { routeToPlace(f.place); navigate('/route'); }} />
              <IconButton icon="trash" label={`${t('common.remove')}: ${f.place.name}`} size="sm" variant="ghost"
                onClick={async () => { await removeFavorite(f.placeId); toast.show(t('saved.removed'), { icon: 'trash' }); }} />
            </span>
          )}
        />
      ))}
    </div>
  );
}
