import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { categoryColors } from '@jaryq/design-system';
import {
  MAP_FILTERS, EMERGENCY_NUMBERS, LANDMARK_CATEGORIES, useAppState, locationsService, greetingForTime,
  describeLocationReason, datasetMeta, useT, getConfig,
} from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { Button, Chip, Notice, SectionTitle, Skeleton, EmptyState } from '../components/ui/primitives.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { PlaceListItem } from '../components/place/PlaceListItem.jsx';
import { SosCard } from '../components/sos/Sos.jsx';
import { locateUser, callNumber } from '../services/platform.js';
import { useToast } from '../hooks/useToast.jsx';

export function ExplorePage() {
  const t = useT();
  const location = useAppState((s) => s.location);
  const locationStatus = useAppState((s) => s.locationStatus);
  const themeMode = useAppState((s) => s.themeMode);
  const [filterId, setFilterId] = useState('safeSpots');
  const [nearby, setNearby] = useState({ status: 'loading', items: [] });
  const [landmarks, setLandmarks] = useState([]);
  const toast = useToast();
  const filter = MAP_FILTERS.find((f) => f.id === filterId);

  useEffect(() => {
    if (!location) return undefined;
    let alive = true;
    setNearby((n) => ({ ...n, status: 'loading' }));
    locationsService
      .getNearbyPlaces(location, { categories: filter.categories, limit: 5, includeBusStops: filterId === 'transport' })
      .then((items) => alive && setNearby({ status: 'ready', items }))
      .catch(() => alive && setNearby({ status: 'error', items: [] }));
    return () => { alive = false; };
  }, [location, filter, filterId]);

  useEffect(() => {
    if (!location) return;
    locationsService.getNearbyPlaces(location, { categories: LANDMARK_CATEGORIES, limit: 6 }).then(setLandmarks);
  }, [location]);

  const useMyLocation = async () => {
    const loc = await locateUser({ prompt: true });
    if (loc.isDemo) toast.show(describeLocationReason(loc), { tone: 'demo', icon: 'info', duration: 5000 });
  };

  return (
    <PanelPage>
      {/* SOS first: on phones it must be visible in the collapsed bottom sheet. */}
      <SosCard />

      <div className="hero">
        <p className="hero__eyebrow"><Icon name={themeMode === 'night' ? 'moon' : 'sun'} size={14} /> {greetingForTime()}</p>
        <h1 className="hero__title">{t('app.tagline')}</h1>
        <p className="hero__text">{t('explore.heroText')}</p>
      </div>

      {location?.isDemo ? (
        <Notice tone="demo" icon="locate" title={t('location.demoLabel')}
          action={<Button size="sm" variant="secondary" icon="locate" loading={locationStatus === 'locating'} onClick={useMyLocation}>{t('explore.useMyLocation')}</Button>}>
          {describeLocationReason(location)}
        </Notice>
      ) : location ? (
        <Notice tone="accent" icon="locate" title={t('explore.usingYourLocation')}>{t('explore.distancesFromYou')}</Notice>
      ) : null}

      <Link to="/route" className="cta-card">
        <span className="cta-card__icon"><Icon name="route" size={22} /></span>
        <span className="cta-card__text">
          <strong>{t('explore.planWalk')}</strong>
          <small>{t('explore.planWalkSub')}</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </Link>

      <SectionTitle>{location?.isDemo ? t('explore.nearDemo') : t('explore.nearYou')}</SectionTitle>
      <div className="chip-row chip-row--scroll" role="toolbar" aria-label={t('filters.title')}>
        {MAP_FILTERS.map((f) => (
          <Chip key={f.id} icon={f.icon} color={categoryColors[f.colorKey]} active={filterId === f.id} onClick={() => setFilterId(f.id)}>{t(`filters.${f.id}`)}</Chip>
        ))}
      </div>
      <div className="place-list">
        {nearby.status === 'loading' && [0, 1, 2].map((i) => <Skeleton key={i} height={52} radius={14} />)}
        {nearby.status === 'error' && <Notice tone="danger">{t('explore.loadFailed')}</Notice>}
        {nearby.status === 'ready' && nearby.items.length === 0 && <EmptyState icon="search" title={t('explore.nothingNearby')} />}
        {nearby.status === 'ready' && nearby.items.map((p) => <PlaceListItem key={p.id} place={p} />)}
      </div>

      {landmarks.length > 0 && (
        <>
          <SectionTitle>{t('explore.landmarks')}</SectionTitle>
          <div className="place-list">
            {landmarks.map((p) => <PlaceListItem key={p.id} place={p} compact />)}
          </div>
        </>
      )}

      <SectionTitle>{t('explore.emergency')}</SectionTitle>
      <div className="emergency-grid">
        {EMERGENCY_NUMBERS.slice(0, 3).map((e) => (
          <button key={e.id} type="button" className="emergency-btn" onClick={() => callNumber(e.number)} aria-label={t('emergency.call', { label: t(`emergency.${e.id}`), number: e.number })}>
            <strong>{e.number}</strong>
            <small>{t(`emergency.${e.id}`)}</small>
          </button>
        ))}
      </div>

      <p className="fine-print">{t('explore.finePrint', { attribution: datasetMeta.attribution })} {getConfig().branding.name}.</p>
    </PanelPage>
  );
}
