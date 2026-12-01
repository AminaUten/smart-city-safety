import { memo, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useNavigate } from 'react-router-dom';
import { routeLineRecipe, markerRecipe } from '@jaryq/design-system';
import {
  getConfig, resolveTileLayer, useAppState, usePlaces, usePlanner, selectRoute, resolveEndpoint, getCategory,
  busStopsInBounds, getLrtLines, useT, MAJOR_LANDMARK_IDS,
} from '@jaryq/shared';
import { useTheme } from '../../hooks/useTheme.js';
import {
  poiIcon, landmarkIcon, stationIcon, busStopIcon, userLocationIcon, destinationIcon, originIcon, transferStopIcon,
} from './markers.js';

function padBounds(b, pad = 0.12) {
  return L.latLngBounds([b.south - pad, b.west - pad], [b.north + pad, b.east + pad]);
}

/** Moves the camera when the shared store asks for it, keeping targets clear of floating panels. */
function FocusController({ padding }) {
  const map = useMap();
  const focus = useAppState((s) => s.mapFocus);
  useEffect(() => {
    if (!focus) return;
    if (focus.bounds) {
      const b = focus.bounds;
      map.flyToBounds([[b.south, b.west], [b.north, b.east]], {
        paddingTopLeft: [padding.left + 24, padding.top + 24],
        paddingBottomRight: [padding.right + 24, padding.bottom + 24],
        duration: 0.8,
        maxZoom: 17,
      });
      return;
    }
    const zoom = focus.zoom ?? Math.max(map.getZoom(), 15);
    const offset = L.point((padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2);
    const target = map.unproject(map.project([focus.latitude, focus.longitude], zoom).subtract(offset), zoom);
    map.flyTo(target, zoom, { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);
  return null;
}

/** Tracks zoom and visible bounds so markers can adapt their detail level. */
function useMapView() {
  const map = useMap();
  const read = () => {
    const b = map.getBounds().pad(0.15);
    return { zoom: map.getZoom(), bounds: { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() } };
  };
  const [view, setView] = useState(read);
  useMapEvents({ zoomend: () => setView(read()), moveend: () => setView(read()) });
  return view;
}

const PlaceMarkers = memo(function PlaceMarkers({ places, selectedId, onSelect, zoom }) {
  const detailed = zoom >= markerRecipe.detailZoom;
  const majorLabels = zoom >= markerRecipe.landmarkLabelZoom;
  const allLabels = zoom >= markerRecipe.allLabelsZoom;
  const stationLabels = zoom >= 15;
  return places.map((p) => {
    const tier = getCategory(p.category).tier;
    const selected = p.id === selectedId;
    let icon;
    const labelled = allLabels || (majorLabels && MAJOR_LANDMARK_IDS.has(p.id));
    if (tier === 'landmark') icon = landmarkIcon(p, { showLabel: labelled || selected, selected });
    else if (tier === 'transit') icon = stationIcon(p, { showLabel: stationLabels || selected, selected });
    else icon = poiIcon(p.category, { detailed, selected });
    return (
      <Marker
        key={p.id}
        position={[p.latitude, p.longitude]}
        icon={icon}
        zIndexOffset={selected ? 1000 : tier === 'landmark' ? 300 : tier === 'transit' ? 200 : 0}
        eventHandlers={{ click: () => onSelect(p) }}
        title={p.name}
        alt={p.name}
      >
        {!(tier === 'landmark' && (allLabels || (majorLabels && MAJOR_LANDMARK_IDS.has(p.id)))) && (
          <Tooltip direction="top" offset={[0, -12]} opacity={1} className="map-tooltip">{p.name}</Tooltip>
        )}
      </Marker>
    );
  });
});

function BusStops({ view, selectedId, onSelect, t }) {
  const stops = useMemo(
    () => (view.zoom >= markerRecipe.busStopZoom ? busStopsInBounds(view.bounds, 500) : []),
    [view],
  );
  const detailed = view.zoom >= markerRecipe.busIconZoom;
  return stops.map((s) => (
    <Marker key={s.id} position={[s.latitude, s.longitude]} icon={busStopIcon({ detailed, selected: s.id === selectedId })}
      eventHandlers={{ click: () => onSelect(s) }} zIndexOffset={-100} title={s.name || t('category.bus')}>
      <Tooltip direction="top" offset={[0, -8]} className="map-tooltip">
        {s.name || t('category.bus')}{s.routes?.length ? ` · № ${s.routes.join(', ')}` : ''}
      </Tooltip>
    </Marker>
  ));
}

function LrtLines({ colors }) {
  const line = getLrtLines()[0];
  if (!line) return null;
  return line.geometry.map((g, i) => (
    <Polyline key={i} positions={g} interactive={false} pathOptions={{ color: colors.routeLrt, weight: 4, opacity: 0.45, lineCap: 'round' }} />
  ));
}

function RouteLines({ colors, t }) {
  const { routes, selectedRouteId, origin, destination } = usePlanner();
  const from = resolveEndpoint(origin);
  const to = resolveEndpoint(destination);
  const selected = routes.find((r) => r.id === selectedRouteId);
  const others = routes.filter((r) => r.id !== selectedRouteId);
  const R = routeLineRecipe;
  return (
    <>
      {others.map((r) => (
        <Polyline key={r.id} positions={r.geometry}
          pathOptions={{ color: colors.routeAlternative, weight: R.alternative.weight, opacity: R.alternative.opacity, dashArray: R.alternative.dash.join(' '), lineCap: 'round' }}
          eventHandlers={{ click: () => selectRoute(r.id) }} />
      ))}
      {selected?.isDemo && (
        <Polyline positions={selected.geometry} interactive={false} pathOptions={{ color: colors.routeDemo, weight: R.demo.weight, opacity: R.demo.opacity, dashArray: R.demo.dash.join(' ') }}>
          <Tooltip permanent direction="center" className="map-tooltip map-tooltip--demo">{t('map.estimateTooltip')}</Tooltip>
        </Polyline>
      )}
      {selected && !selected.isDemo && selected.legs.map((leg, i) => {
        if (leg.type === 'ride') {
          const style = R[leg.mode] || R.lrt;
          return [
            <Polyline key={`c${i}`} positions={leg.geometry} interactive={false} pathOptions={{ color: colors.routeSelectedCasing, weight: style.weight + 4, opacity: 0.9 }} />,
            <Polyline key={`r${i}`} positions={leg.geometry} interactive={false} pathOptions={{ color: colors[style.color], weight: style.weight, opacity: style.opacity, dashArray: style.dash?.join(' ') }} />,
            <Marker key={`a${i}`} position={[leg.fromStop.latitude, leg.fromStop.longitude]} icon={transferStopIcon(leg.mode)} interactive={false} zIndexOffset={950} />,
            <Marker key={`b${i}`} position={[leg.toStop.latitude, leg.toStop.longitude]} icon={transferStopIcon(leg.mode)} interactive={false} zIndexOffset={950} />,
          ];
        }
        const solo = selected.kind === 'walk';
        return [
          <Polyline key={`wc${i}`} positions={leg.geometry} interactive={false} pathOptions={{ color: colors.routeSelectedCasing, weight: solo ? R.selected.casingWeight : 8, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }} />,
          <Polyline key={`w${i}`} positions={leg.geometry} interactive={false}
            pathOptions={{ color: colors.routeWalk, weight: solo ? R.selected.weight : R.walk.weight, opacity: 1, lineCap: 'round', lineJoin: 'round', dashArray: solo ? null : R.walk.dash.join(' ') }} />,
        ];
      })}
      {routes.length > 0 && from && origin?.type === 'place' && <Marker position={[from.latitude, from.longitude]} icon={originIcon} interactive={false} />}
      {routes.length > 0 && to && <Marker position={[to.latitude, to.longitude]} icon={destinationIcon} interactive={false} zIndexOffset={900} />}
    </>
  );
}

function MapContent({ onSelectPlace, colors }) {
  const t = useT();
  const view = useMapView();
  const location = useAppState((s) => s.location);
  const selectedPlace = useAppState((s) => s.selectedPlace);
  const { visiblePlaces, visibleFilters } = usePlaces();
  const showTransport = visibleFilters.includes('transport');

  const markerPlaces = useMemo(() => {
    if (selectedPlace && !selectedPlace.isTransitStop && !visiblePlaces.some((p) => p.id === selectedPlace.id)) return [...visiblePlaces, selectedPlace];
    return visiblePlaces;
  }, [visiblePlaces, selectedPlace]);

  return (
    <>
      {showTransport && <LrtLines colors={colors} />}
      <RouteLines colors={colors} t={t} />
      {showTransport && <BusStops view={view} selectedId={selectedPlace?.id} onSelect={onSelectPlace} t={t} />}
      <PlaceMarkers places={markerPlaces} selectedId={selectedPlace?.id} onSelect={onSelectPlace} zoom={view.zoom} />
      {selectedPlace?.category === 'bus' && !showTransport && (
        <Marker position={[selectedPlace.latitude, selectedPlace.longitude]} icon={busStopIcon({ detailed: true, selected: true })} />
      )}
      {location && (
        <Marker position={[location.latitude, location.longitude]} icon={userLocationIcon(location.isDemo)} zIndexOffset={800} keyboard={false}>
          <Tooltip direction="bottom" offset={[0, 10]} className="map-tooltip">{location.isDemo ? t('location.demoLabel') : t('location.youAreHere')}</Tooltip>
        </Marker>
      )}
    </>
  );
}

export function SafetyMap({ onReady, padding }) {
  const config = getConfig();
  const theme = useTheme();
  const navigate = useNavigate();
  const tile = useMemo(() => resolveTileLayer(config.map, theme.mode), [config.map, theme.mode]);
  const { center, zoom, minZoom, maxZoom, bounds } = config.map;

  return (
    <MapContainer
      ref={onReady}
      className={`map ${tile.hasNightVariant ? '' : 'map--filter-night'}`}
      center={[center.latitude, center.longitude]}
      zoom={zoom}
      minZoom={minZoom}
      maxZoom={Math.min(maxZoom, tile.maxZoom)}
      maxBounds={padBounds(bounds)}
      maxBoundsViscosity={0.8}
      zoomControl={false}
      worldCopyJump={false}
    >
      <TileLayer key={tile.url} url={tile.url} subdomains={tile.subdomains || 'abc'} attribution={tile.attribution} maxZoom={tile.maxZoom} />
      <MapContent colors={theme.colors} onSelectPlace={(p) => navigate(`/place/${encodeURIComponent(p.id)}`)} />
      <FocusController padding={padding} />
    </MapContainer>
  );
}
