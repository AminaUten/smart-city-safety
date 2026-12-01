import { Link } from 'react-router-dom';
import { placeCardModel, useAppState, useT } from '@jaryq/shared';
import { CategoryIcon, Badge } from '../ui/primitives.jsx';
import { Icon } from '../ui/Icon.jsx';

export function PlaceListItem({ place, trailing, compact }) {
  useT(); // re-render on language change (labels come from the view model)
  const location = useAppState((s) => s.location);
  const m = placeCardModel(place, { from: location });
  return (
    <div className={`place-item ${compact ? 'place-item--compact' : ''}`}>
      <Link to={`/place/${encodeURIComponent(place.id)}`} className="place-item__link">
        <CategoryIcon category={place.category} size={compact ? 34 : 40} />
        <span className="place-item__text">
          <strong>{m.title}</strong>
          <small>{m.categoryLabel}{m.distanceLabel ? ` · ${m.distanceLabel}` : ''}</small>
        </span>
        {m.isOpen24h && <Badge tone="accent">24/7</Badge>}
        {!trailing && <Icon name="chevronRight" size={16} className="place-item__chevron" />}
      </Link>
      {trailing}
    </div>
  );
}
