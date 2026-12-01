import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  selectPlace, clearSelectedPlace, useAppState, useFavorites, toggleFavorite, routeToPlace, placeCardModel,
  locationsService, SAFE_SPOT_CATEGORIES, formatCoordinates, getConfig, useT, reverseGeocode, focusMap,
  externalWalkingUrl, nearestStops, formatDistance,
} from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { Badge, Button, CategoryIcon, EmptyState, IconButton, SectionTitle, Skeleton } from '../components/ui/primitives.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { PlaceListItem } from '../components/place/PlaceListItem.jsx';
import { NotesSection } from '../components/place/NotesSection.jsx';
import { ReviewsSection } from '../components/place/ReviewsSection.jsx';
import { useToast } from '../hooks/useToast.jsx';
import { useLayout } from '../layouts/MapLayout.jsx';

/** Full address: from the data when present, otherwise looked up via OpenStreetMap reverse geocoding. */
function useFullAddress(place) {
  const [state, setState] = useState({ address: null, loading: false, fromLookup: false });
  useEffect(() => {
    if (!place) return undefined;
    const known = place.address && place.address !== 'Astana, Kazakhstan' && place.address.includes(',');
    if (known) { setState({ address: place.address, loading: false, fromLookup: false }); return undefined; }
    const controller = new AbortController();
    setState({ address: place.address || null, loading: true, fromLookup: false });
    reverseGeocode(place, { signal: controller.signal })
      .then((a) => setState({ address: a || place.address || null, loading: false, fromLookup: Boolean(a) }))
      .catch(() => {});
    return () => controller.abort();
  }, [place]);
  return state;
}

/** Location card: name, category, full address, distance, hours + Save, View on map, Navigate, Safe route. */
export function PlacePage() {
  const t = useT();
  const { placeId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const layoutApi = useLayout();
  const location = useAppState((s) => s.location);
  const selected = useAppState((s) => s.selectedPlace);
  const { isFavorite } = useFavorites();
  const [status, setStatus] = useState('loading');
  const [nearby, setNearby] = useState([]);
  const [stops, setStops] = useState([]);
  const { features } = getConfig();
  const address = useFullAddress(status === 'ready' ? selected : null);

  useEffect(() => {
    let alive = true;
    setStatus('loading');
    const id = decodeURIComponent(placeId);
    const known = selected?.id === id ? selected : null;
    (known ? Promise.resolve(selectPlace(known)) : selectPlace(id)).then((p) => {
      if (!alive) return;
      setStatus(p ? 'ready' : 'missing');
      if (p) {
        locationsService.getNearbyPlaces(p, { categories: SAFE_SPOT_CATEGORIES, limit: 4 })
          .then((list) => alive && setNearby(list.filter((x) => x.id !== p.id).slice(0, 3)));
        const lrt = nearestStops(p, { kind: 'lrt', limit: 1, maxMeters: 1200 });
        const bus = nearestStops(p, { kind: 'bus', limit: 2, maxMeters: 500 });
        setStops([...lrt, ...bus].filter((s) => s.id !== p.id));
      }
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId]);

  useEffect(() => () => clearSelectedPlace(), []);

  if (status === 'loading' || (status === 'ready' && !selected)) {
    return (
      <PanelPage back="/">
        <Skeleton height={28} width="70%" /><Skeleton height={16} width="50%" /><Skeleton height={44} />
      </PanelPage>
    );
  }
  if (status === 'missing') {
    return (
      <PanelPage back="/" title={t('place.notFound')}>
        <EmptyState icon="pin" title={t('place.notFound')} action={<Button onClick={() => navigate('/')}>{t('place.backToMap')}</Button>}>
          {t('place.notFoundText')}
        </EmptyState>
      </PanelPage>
    );
  }

  const place = selected;
  const m = placeCardModel(place, { from: location });
  const fav = isFavorite(place.id);

  const share = async () => {
    const url = `${window.location.origin}/place/${encodeURIComponent(place.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: place.name, text: address.address || '', url });
      else { await navigator.clipboard.writeText(url); toast.show(t('common.linkCopied'), { icon: 'check', tone: 'accent' }); }
    } catch { /* cancelled */ }
  };

  const onFavorite = async () => {
    const added = await toggleFavorite({ ...place, address: address.address || place.address });
    toast.show(added ? t('place.addedToSaved') : t('place.removedFromSaved'), { icon: added ? 'heart' : 'trash', tone: added ? 'accent' : 'neutral' });
  };

  const viewOnMap = () => {
    focusMap({ latitude: place.latitude, longitude: place.longitude, zoom: 17 });
    layoutApi.showMap();
  };

  const openNavigation = () => {
    window.open(externalWalkingUrl(place, location && !location.isDemo ? location : null), '_blank', 'noopener');
  };

  return (
    <PanelPage back actions={<IconButton icon="share" label={t('common.share')} size="sm" variant="ghost" onClick={share} />}>
      <div className="place-header">
        <CategoryIcon category={place.category} size={52} />
        <div>
          <h1 className="place-header__title">{m.title}</h1>
          {m.localName && <p className="place-header__local">{m.localName}</p>}
          <p className="place-header__meta">
            {m.categoryLabel}
            {m.distanceLabel ? ` · ${location?.isDemo ? t('place.distanceFromDemo', { distance: m.distanceLabel }) : t('place.distanceAway', { distance: m.distanceLabel })}` : ''}
          </p>
          <div className="badge-row">
            {m.isOpen24h && <Badge tone="accent" icon="clock">{t('common.open247')}</Badge>}
            <Badge tone={m.isLiveResult ? 'info' : 'neutral'}>{m.sourceLabel}</Badge>
          </div>
        </div>
      </div>

      <div className="card-actions">
        <Button variant="primary" icon="shieldCheck" onClick={() => { routeToPlace(place); navigate('/route'); }}>{t('place.safeRoute')}</Button>
        <Button variant={fav ? 'accent' : 'secondary'} icon="heart" onClick={onFavorite} aria-pressed={fav}>{fav ? t('common.saved') : t('common.save')}</Button>
        <Button variant="secondary" icon="map" onClick={viewOnMap}>{t('place.viewOnMap')}</Button>
        <Button variant="secondary" icon="navigation2" onClick={openNavigation} title={t('place.navigateHint')}>{t('place.navigate')}</Button>
      </div>

      <dl className="info-list">
        <div>
          <dt><Icon name="pin" size={16} /></dt>
          <dd>
            {address.loading ? <span className="muted-text">{t('place.addressLookup')}</span> : (address.address || formatCoordinates(place))}
            {address.fromLookup && <small className="info-list__sub">{t('place.addressFromOsm')}</small>}
          </dd>
        </div>
        {m.hoursLabel && <div><dt><Icon name="clock" size={16} /></dt><dd>{m.hoursLabel}</dd></div>}
        {place.category === 'bus' && (
          <div><dt><Icon name="bus" size={16} /></dt>
            <dd>{place.routes?.length ? <><strong>{t('place.busRoutes')}:</strong> № {place.routes.join(', ')}</> : <span className="muted-text">{t('place.busRoutesUnknown')}</span>}</dd>
          </div>
        )}
        {place.category === 'lrt' && <div><dt><Icon name="tram" size={16} /></dt><dd>{t('place.lrtLine')}</dd></div>}
        {place.phone && <div><dt><Icon name="phone" size={16} /></dt><dd><a href={`tel:${place.phone}`}>{place.phone}</a></dd></div>}
        {place.website && <div><dt><Icon name="externalLink" size={16} /></dt><dd><a href={place.website} target="_blank" rel="noreferrer">{place.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></dd></div>}
        <div><dt><Icon name="crosshair" size={16} /></dt><dd className="mono">{formatCoordinates(place)}</dd></div>
      </dl>

      {stops.length > 0 && (
        <section className="detail-section">
          <SectionTitle>{t('place.stopsNearby')}</SectionTitle>
          <div className="stop-list">
            {stops.map((s) => (
              <button key={s.id} type="button" className="stop-row" onClick={() => navigate(`/place/${encodeURIComponent(s.id)}`)}>
                <span className={`stop-row__icon stop-row__icon--${s.kind}`}><Icon name={s.kind === 'lrt' ? 'tram' : 'bus'} size={14} /></span>
                <span className="stop-row__name">{s.name || t(`category.${s.kind}`)}{s.routes?.length ? ` · № ${s.routes.join(', ')}` : ''}</span>
                <span className="stop-row__dist">{formatDistance(s.distanceMeters)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {nearby.length > 0 && (
        <section className="detail-section">
          <SectionTitle>{t('place.safeSpotsNearby')}</SectionTitle>
          <div className="place-list">
            {nearby.map((p) => <PlaceListItem key={p.id} place={p} compact />)}
          </div>
        </section>
      )}

      {features.notes && <NotesSection place={place} />}
      {features.reviews && !place.isTransitStop && <ReviewsSection place={place} />}
    </PanelPage>
  );
}
