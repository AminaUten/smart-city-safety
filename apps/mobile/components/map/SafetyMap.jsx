import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps';
import {
  getConfig, resolveTileLayer, useAppState, usePlaces, usePlanner, selectRoute, resolveEndpoint, getCategory,
  busStopsInBounds, getLrtLines, MAJOR_LANDMARK_IDS, useT, stopToPlace,
} from '@jaryq/shared';
import { useTheme, deltaForZoom, fontFor } from '../../styles/theme.js';
import { androidNightStyle, androidDayStyle } from '../../styles/mapStyles.js';
import { Icon } from '../ui/Icon.jsx';

const zoomFromDelta = (lngDelta) => Math.log2(360 / Math.max(lngDelta, 1e-6));

/**
 * Custom marker views must render once after mount to show on Android,
 * then stop tracking view changes for performance.
 */
function useTracks(deps) {
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    setTracks(true);
    const tm = setTimeout(() => setTracks(false), 600);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return tracks;
}

/** Same marker styles as the web (packages/design-system markerRecipe): dot → icon → labelled landmark. */
const PlaceMarker = memo(function PlaceMarker({ place, selected, onPress, theme, detailed, showLabel }) {
  const r = theme.components.marker;
  const cat = getCategory(place.category);
  const color = theme.categoryColors[cat.colorKey] || theme.categoryColors.default;
  const tracks = useTracks([selected, detailed, showLabel, theme.mode]);
  const coordinate = { latitude: place.latitude, longitude: place.longitude };

  let body;
  if (cat.tier === 'landmark' || cat.tier === 'transit') {
    const square = cat.tier === 'landmark' ? 9 : 7;
    const size = cat.tier === 'landmark' ? 28 : 24;
    body = (
      <View style={styles.row}>
        <View style={[styles.badge, { width: size, height: size, borderRadius: square, backgroundColor: color, borderColor: r.borderColor }, selected && styles.selectedRing]}>
          <Icon name={cat.icon} size={cat.tier === 'landmark' ? 16 : 14} color="#fff" strokeWidth={2.25} />
        </View>
        {showLabel && (
          <View style={[styles.label, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text numberOfLines={1} style={[fontFor(theme, 'bold'), { fontSize: 11, color: cat.tier === 'transit' ? color : theme.colors.text, maxWidth: 150 }]}>{place.name}</Text>
          </View>
        )}
      </View>
    );
  } else if (!detailed && !selected) {
    body = <View style={[styles.dot, { width: r.dotSize, height: r.dotSize, borderRadius: r.dotSize / 2, backgroundColor: color, borderColor: r.borderColor }]} />;
  } else {
    const size = selected ? r.selectedSize : r.size;
    body = (
      <View style={{ padding: selected ? 6 : 2 }}>
        <View style={[styles.marker, { width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: r.borderWidth, borderColor: r.borderColor }, selected && styles.selectedRing]}>
          <Icon name={cat.icon} size={selected ? r.selectedIconSize : r.iconSize} color="#fff" strokeWidth={2.25} />
        </View>
      </View>
    );
  }
  const centred = cat.tier === 'landmark' || cat.tier === 'transit' ? { x: 0, y: 0.5 } : { x: 0.5, y: 0.5 };
  return (
    <Marker coordinate={coordinate} onPress={() => onPress(place)} tracksViewChanges={tracks} anchor={centred}
      zIndex={selected ? 100 : cat.tier === 'landmark' ? 30 : cat.tier === 'transit' ? 20 : 1} accessibilityLabel={place.name}>
      {body}
    </Marker>
  );
});

const BusStopMarker = memo(function BusStopMarker({ stop, detailed, selected, onPress, theme }) {
  const tracks = useTracks([detailed, selected]);
  const color = theme.categoryColors.bus;
  return (
    <Marker coordinate={stop} onPress={() => onPress(stopToPlace(stop))} tracksViewChanges={tracks} anchor={{ x: 0.5, y: 0.5 }} zIndex={0}>
      {detailed || selected
        ? <View style={[styles.busIcon, { backgroundColor: color }, selected && styles.selectedRing]}><Icon name="bus" size={11} color="#fff" /></View>
        : <View style={[styles.busDot, { backgroundColor: color }]} />}
    </Marker>
  );
});

function RouteLines({ theme }) {
  const { routes, selectedRouteId, origin, destination } = usePlanner();
  const R = theme.components.routeLine;
  const to = resolveEndpoint(destination);
  const from = resolveEndpoint(origin);
  const toCoords = (g) => g.map(([latitude, longitude]) => ({ latitude, longitude }));
  const selected = routes.find((r) => r.id === selectedRouteId);
  return (
    <>
      {routes.filter((r) => r.id !== selectedRouteId).map((r) => (
        <Polyline key={r.id} coordinates={toCoords(r.geometry)} strokeColor={theme.colors[R.alternative.color]} strokeWidth={R.alternative.weight}
          lineDashPattern={[2, 8]} tappable onPress={() => selectRoute(r.id)} />
      ))}
      {selected?.isDemo && (
        <Polyline coordinates={toCoords(selected.geometry)} strokeColor={theme.colors[R.demo.color]} strokeWidth={R.demo.weight} lineDashPattern={R.demo.dash} />
      )}
      {selected && !selected.isDemo && selected.legs.map((leg, i) => {
        if (leg.type === 'ride') {
          const style = R[leg.mode] || R.lrt;
          return (
            <Fragment key={`r${i}`}>
              <Polyline coordinates={toCoords(leg.geometry)} strokeColor={theme.colors.routeSelectedCasing} strokeWidth={style.weight + 4} zIndex={4} />
              <Polyline coordinates={toCoords(leg.geometry)} strokeColor={theme.colors[style.color]} strokeWidth={style.weight} zIndex={5} />
            </Fragment>
          );
        }
        const solo = selected.kind === 'walk';
        return (
          <Fragment key={`w${i}`}>
            <Polyline coordinates={toCoords(leg.geometry)} strokeColor={theme.colors.routeSelectedCasing} strokeWidth={solo ? R.selected.casingWeight : 8} lineCap="round" lineJoin="round" zIndex={4} />
            <Polyline coordinates={toCoords(leg.geometry)} strokeColor={theme.colors.routeWalk} strokeWidth={solo ? R.selected.weight : R.walk.weight}
              lineCap="round" lineJoin="round" lineDashPattern={solo ? undefined : [2, 8]} zIndex={5} />
          </Fragment>
        );
      })}
      {routes.length > 0 && from && origin?.type === 'place' && (
        <Marker coordinate={from} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <View style={[styles.originDot, { borderColor: theme.colors.userLocation, backgroundColor: theme.colors.surface }]} />
        </Marker>
      )}
      {routes.length > 0 && to && (
        <Marker coordinate={to} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false} zIndex={90}>
          <View style={[styles.destPin, { backgroundColor: theme.colors.accent }]}>
            <View style={{ transform: [{ rotate: '45deg' }] }}><Icon name="flag" size={15} color="#fff" /></View>
          </View>
        </Marker>
      )}
    </>
  );
}

export function SafetyMap({ onSelectPlace, edgePadding = { top: 160, right: 40, bottom: 260, left: 40 }, style }) {
  const t = useT();
  const theme = useTheme();
  const config = getConfig();
  const mapRef = useRef(null);
  const location = useAppState((s) => s.location);
  const selectedPlace = useAppState((s) => s.selectedPlace);
  const focus = useAppState((s) => s.mapFocus);
  const { visiblePlaces, visibleFilters } = usePlaces();
  const useTiles = config.map.mobileRenderer === 'tiles';
  const tile = useMemo(() => resolveTileLayer(config.map, theme.mode, { expandForNative: true }), [config.map, theme.mode]);
  const { center, zoom: startZoom } = config.map;
  const [region, setRegion] = useState({ latitude: center.latitude, longitude: center.longitude, latitudeDelta: deltaForZoom(startZoom) * 0.6, longitudeDelta: deltaForZoom(startZoom) });
  const zoom = zoomFromDelta(region.longitudeDelta);
  const R = theme.components.marker;
  const showTransport = visibleFilters.includes('transport');

  const markers = useMemo(() => {
    if (selectedPlace && !selectedPlace.isTransitStop && !visiblePlaces.some((p) => p.id === selectedPlace.id)) return [...visiblePlaces, selectedPlace];
    return visiblePlaces;
  }, [visiblePlaces, selectedPlace]);

  const busStops = useMemo(() => {
    if (!showTransport || zoom < R.busStopZoom) return [];
    return busStopsInBounds({
      south: region.latitude - region.latitudeDelta / 2, north: region.latitude + region.latitudeDelta / 2,
      west: region.longitude - region.longitudeDelta / 2, east: region.longitude + region.longitudeDelta / 2,
    }, 250);
  }, [showTransport, zoom, region, R.busStopZoom]);

  useEffect(() => {
    if (!focus || !mapRef.current) return;
    if (focus.bounds) {
      const b = focus.bounds;
      mapRef.current.fitToCoordinates([{ latitude: b.south, longitude: b.west }, { latitude: b.north, longitude: b.east }], { edgePadding, animated: true });
    } else {
      const d = deltaForZoom(focus.zoom ?? 15);
      mapRef.current.animateToRegion({ latitude: focus.latitude - d * 0.18, longitude: focus.longitude, latitudeDelta: d * 0.6, longitudeDelta: d }, 600);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  const lrtLine = getLrtLines()[0];
  const detailed = zoom >= R.detailZoom;
  const majorLabels = zoom >= R.landmarkLabelZoom;
  const allLabels = zoom >= R.allLabelsZoom;

  return (
    <View style={[StyleSheet.absoluteFill, style]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={region}
        onRegionChangeComplete={setRegion}
        mapType={useTiles && Platform.OS === 'android' ? 'none' : 'standard'}
        userInterfaceStyle={theme.isNight ? 'dark' : 'light'}
        customMapStyle={Platform.OS === 'android' && !useTiles ? (theme.isNight ? androidNightStyle : androidDayStyle) : undefined}
        showsPointsOfInterests={false}
        showsUserLocation={location ? !location.isDemo : false}
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        minZoomLevel={config.map.minZoom}
      >
        {useTiles && <UrlTile key={tile.url} urlTemplate={tile.url} maximumZ={tile.maxZoom} tileSize={256} shouldReplaceMapContent zIndex={-1} />}
        {showTransport && lrtLine?.geometry.map((g, i) => (
          <Polyline key={`lrt${i}`} coordinates={g.map(([latitude, longitude]) => ({ latitude, longitude }))} strokeColor={`${theme.colors.routeLrt}88`} strokeWidth={4} />
        ))}
        <RouteLines theme={theme} />
        {busStops.map((s) => (
          <BusStopMarker key={s.id} stop={s} detailed={zoom >= R.busIconZoom} selected={s.id === selectedPlace?.id} onPress={onSelectPlace} theme={theme} />
        ))}
        {markers.map((p) => {
          const tier = getCategory(p.category).tier;
          const label = tier === 'landmark' ? allLabels || (majorLabels && MAJOR_LANDMARK_IDS.has(p.id)) : tier === 'transit' ? allLabels : false;
          return (
            <PlaceMarker key={p.id} place={p} selected={p.id === selectedPlace?.id} onPress={onSelectPlace} theme={theme} detailed={detailed} showLabel={label} />
          );
        })}
        {location?.isDemo && (
          <Marker coordinate={location} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} title={t('location.demoLabel')} zIndex={80}>
            <View style={[styles.userHalo, { backgroundColor: theme.colors.userLocationHalo }]}>
              <View style={[styles.userDot, { backgroundColor: theme.colors.warning }]} />
            </View>
          </Marker>
        )}
      </MapView>
      {useTiles && (
        <View style={[styles.attribution, { backgroundColor: theme.colors.scrim }]} pointerEvents="none">
          <Text style={[fontFor(theme, 'medium'), { fontSize: 9, color: theme.colors.textSecondary }]}>{tile.attribution}</Text>
        </View>
      )}
    </View>
  );
}

const shadowBase = { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 4 };
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  marker: { alignItems: 'center', justifyContent: 'center', ...shadowBase },
  badge: { alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, ...shadowBase },
  label: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, ...shadowBase, shadowOpacity: 0.12 },
  dot: { borderWidth: 2, ...shadowBase, shadowOpacity: 0.3, shadowRadius: 2 },
  selectedRing: { shadowColor: '#EC4899', shadowOpacity: 0.7, shadowRadius: 8 },
  busDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: '#fff' },
  busIcon: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  userHalo: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  userDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: '#fff' },
  originDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 4 },
  destPin: { width: 32, height: 32, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 3, transform: [{ rotate: '-45deg' }], alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
  attribution: { position: 'absolute', right: 0, bottom: 0, paddingHorizontal: 5, paddingVertical: 1, borderTopLeftRadius: 4 },
});
