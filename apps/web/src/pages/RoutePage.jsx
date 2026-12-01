import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  usePlanner, setOrigin, setDestination, swapEndpoints, selectRoute, clearPlanner, planRoutes, describeRouter,
  useFavorites, locationsService, useAppState, useT, formatDuration, formatDistance,
} from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { Button, Chip, IconButton, Notice, Skeleton } from '../components/ui/primitives.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { EndpointField } from '../components/route/EndpointField.jsx';
import { RouteCard } from '../components/route/RouteCard.jsx';

const SUGGESTED = ['landmark-baiterek', 'landmark-mega-silk-way', 'landmark-expo', 'landmark-khan-shatyr', 'landmark-nurly-zhol', 'landmark-airport'];

/** Nearest real bus stops at both ends. OSM has no Astana bus lines, so we link to an external planner. */
function BusInfoCard({ info }) {
  const t = useT();
  const navigate = useNavigate();
  return (
    <div className="bus-card">
      <div className="bus-card__head">
        <span className="mode-chip mode-chip--bus"><Icon name="bus" size={14} /></span>
        <strong>{t('route.mode.bus')}</strong>
      </div>
      <button type="button" className="stop-row" onClick={() => navigate(`/place/${encodeURIComponent(info.fromStop.id)}`)}>
        <span className="stop-row__icon stop-row__icon--bus"><Icon name="bus" size={13} /></span>
        <span className="stop-row__name">{t('route.board', { stop: info.fromStop.name || t('category.bus') })}</span>
        <span className="stop-row__dist">{formatDistance(info.fromStop.distanceMeters)}</span>
      </button>
      <button type="button" className="stop-row" onClick={() => navigate(`/place/${encodeURIComponent(info.toStop.id)}`)}>
        <span className="stop-row__icon stop-row__icon--bus"><Icon name="bus" size={13} /></span>
        <span className="stop-row__name">{t('route.alight', { stop: info.toStop.name || t('category.bus') })}</span>
        <span className="stop-row__dist">{formatDistance(info.toStop.distanceMeters)}</span>
      </button>
      <p className="fine-print">{t('route.transitNote')}</p>
      <a className="btn btn--secondary btn--sm" href={info.externalUrl} target="_blank" rel="noreferrer">
        <Icon name="externalLink" size={15} /> Google Maps · {t('route.mode.transit')}
      </a>
    </div>
  );
}

export function RoutePage() {
  const t = useT();
  const planner = usePlanner();
  const router = describeRouter();
  const location = useAppState((s) => s.location);
  const { favorites } = useFavorites();
  const [suggestions, setSuggestions] = useState([]);
  const [tab, setTab] = useState('all');

  useEffect(() => {
    Promise.all(SUGGESTED.map((id) => locationsService.getPlaceById(id))).then((list) => setSuggestions(list.filter(Boolean)));
  }, []);

  // Re-plan if the "current location" endpoint moves (e.g. the user tapped "locate").
  useEffect(() => {
    if (planner.destination && (planner.origin?.type === 'current' || planner.destination?.type === 'current')) planRoutes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.latitude, location?.longitude]);

  useEffect(() => { setTab('all'); }, [planner.routes]);

  const hasTransit = planner.routes.some((r) => r.kind === 'transit');
  const shown = useMemo(() => planner.routes.filter((r) => tab === 'all' || (tab === 'walk' ? r.kind !== 'transit' : r.kind === 'transit')), [planner.routes, tab]);
  const quickPicks = [...favorites.map((f) => f.place), ...suggestions].filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i).slice(0, 7);
  const usesDemoLocation = location?.isDemo && (planner.origin?.type === 'current' || planner.destination?.type === 'current');

  return (
    <PanelPage
      title={t('route.title')}
      subtitle={t('route.subtitle')}
      actions={planner.destination && <Button size="sm" variant="ghost" onClick={clearPlanner}>{t('common.clear')}</Button>}
    >
      <div className="endpoints">
        <EndpointField kind="origin" endpoint={planner.origin} onChange={setOrigin} />
        <EndpointField kind="destination" endpoint={planner.destination} onChange={setDestination} />
        <IconButton icon="swap" label={t('route.swap')} size="sm" className="endpoints__swap" onClick={swapEndpoints} disabled={!planner.origin || !planner.destination} />
      </div>

      {usesDemoLocation && <Notice tone="demo" icon="locate">{t('route.demoStart')}</Notice>}

      {!planner.destination && (
        <div className="quick-picks">
          <p className="muted-text">{t('route.popular')}</p>
          <div className="chip-row">
            {quickPicks.map((p) => (
              <Chip key={p.id} icon={favorites.some((f) => f.placeId === p.id) ? 'heart' : 'pin'} onClick={() => setDestination({ type: 'place', place: p })}>{p.name}</Chip>
            ))}
          </div>
        </div>
      )}

      {planner.status === 'loading' && (
        <div className="route-list" aria-busy="true">
          <p className="muted-text">{t('route.finding')}</p>
          {[0, 1].map((i) => <Skeleton key={i} height={120} radius={18} />)}
        </div>
      )}

      {planner.status !== 'loading' && planner.error && (
        <Notice tone="danger" title={t('route.couldntGet')} action={<Button size="sm" variant="secondary" icon="refresh" onClick={planRoutes}>{t('common.tryAgain')}</Button>}>
          {t(planner.error.key, planner.error.params)}
        </Notice>
      )}
      {planner.status !== 'loading' && planner.noticeKey && <Notice tone="demo" title={t('route.notRealNav')}>{t(planner.noticeKey)}</Notice>}

      {planner.status === 'ready' && (
        <>
          {planner.longWalk && (
            <Notice tone="info" icon="tram">
              {t('route.longWalk', { time: formatDuration(planner.walkingSeconds) })}
              {!hasTransit && ` ${t('route.noTransit')}`}
            </Notice>
          )}
          {hasTransit && (
            <div className="segmented" role="tablist">
              {['all', 'walk', 'transit'].map((id) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
                  {t(`route.tab${id[0].toUpperCase()}${id.slice(1)}`)}
                </button>
              ))}
            </div>
          )}
          <div className="route-list">
            {shown.length > 1 && <p className="muted-text">{t('route.options', { count: shown.length })}</p>}
            {shown.map((r) => (
              <RouteCard key={r.id} route={r} selected={r.id === planner.selectedRouteId} onSelect={() => selectRoute(r.id)} />
            ))}
          </div>
          {planner.busInfo && tab !== 'walk' && <BusInfoCard info={planner.busInfo} />}
        </>
      )}

      <Notice tone="info" icon="shield">{t('route.disclaimer')}</Notice>
      <p className="fine-print">{t('route.routingBy', { provider: t(router.labelKey) })} · © OpenStreetMap</p>
    </PanelPage>
  );
}
