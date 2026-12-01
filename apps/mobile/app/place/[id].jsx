import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  selectPlace, useAppState, useFavorites, toggleFavorite, routeToPlace, placeCardModel, locationsService,
  SAFE_SPOT_CATEGORIES, formatCoordinates, getConfig, useT, reverseGeocode, focusMap, externalWalkingUrl, nearestStops, formatDistance,
} from '@jaryq/shared';
import { Screen } from '../../components/ui/Screen.jsx';
import { Badge, Button, CategoryIcon, EmptyState, IconButton, SectionTitle, Txt } from '../../components/ui/primitives.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { PlaceListItem, NotesSection, ReviewsSection } from '../../components/place/PlaceComponents.jsx';
import { useTheme } from '../../styles/theme.js';
import { callNumber, openUrl, haptic } from '../../services/platform.js';

function InfoRow({ icon, children, sub, onPress }) {
  const theme = useTheme();
  return (
    <View style={[styles.infoRow, { borderColor: theme.colors.border }]}>
      <Icon name={icon} size={16} color={theme.colors.muted} />
      <View style={{ flex: 1 }}>
        <Txt variant="caption" color={onPress ? 'accentStrong' : 'text'} style={{ fontSize: 14 }} onPress={onPress}>{children}</Txt>
        {sub ? <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{sub}</Txt> : null}
      </View>
    </View>
  );
}

/** Location card (native sheet): name, category, full address, distance, hours + Save, View on map, Navigate, Safe route. */
export default function PlaceScreen() {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const location = useAppState((s) => s.location);
  const { isFavorite } = useFavorites();
  const [place, setPlace] = useState(null);
  const [status, setStatus] = useState('loading');
  const [nearby, setNearby] = useState([]);
  const [stops, setStops] = useState([]);
  const [address, setAddress] = useState({ text: null, loading: false, fromLookup: false });
  const { features } = getConfig();

  useEffect(() => {
    let alive = true;
    selectPlace(decodeURIComponent(String(id))).then((p) => {
      if (!alive) return;
      setPlace(p);
      setStatus(p ? 'ready' : 'missing');
      if (!p) return;
      locationsService.getNearbyPlaces(p, { categories: SAFE_SPOT_CATEGORIES, limit: 4 }).then((l) => alive && setNearby(l.filter((x) => x.id !== p.id).slice(0, 3)));
      setStops([...nearestStops(p, { kind: 'lrt', limit: 1, maxMeters: 1200 }), ...nearestStops(p, { kind: 'bus', limit: 2, maxMeters: 500 })].filter((s) => s.id !== p.id));
      const known = p.address && p.address !== 'Astana, Kazakhstan' && p.address.includes(',');
      if (known) setAddress({ text: p.address, loading: false, fromLookup: false });
      else {
        setAddress({ text: p.address || null, loading: true, fromLookup: false });
        reverseGeocode(p).then((a) => alive && setAddress({ text: a || p.address || null, loading: false, fromLookup: Boolean(a) }));
      }
    });
    return () => { alive = false; };
  }, [id]);

  if (status === 'loading') return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={theme.colors.accentStrong} /></View>;
  if (status === 'missing') {
    return (
      <Screen close inset={false} background="surface">
        <EmptyState icon="pin" title={t('place.notFound')} action={<Button onPress={() => router.back()}>{t('place.backToMap')}</Button>}>{t('place.notFoundText')}</EmptyState>
      </Screen>
    );
  }

  const m = placeCardModel(place, { from: location });
  const fav = isFavorite(place.id);

  return (
    <Screen close inset={false} background="surface"
      actions={<IconButton icon="share" label={t('common.share')} size="sm" variant="ghost" onPress={() => Share.share({ message: `${place.name} — ${address.text || ''}\nhttps://www.openstreetmap.org/?mlat=${place.latitude}&mlon=${place.longitude}#map=17/${place.latitude}/${place.longitude}` })} />}>
      <View style={styles.header}>
        <CategoryIcon category={place.category} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="heading">{m.title}</Txt>
          {m.localName && <Txt variant="caption" color="textSecondary">{m.localName}</Txt>}
          <Txt variant="caption" color="textSecondary">
            {m.categoryLabel}{m.distanceLabel ? ` · ${location?.isDemo ? t('place.distanceFromDemo', { distance: m.distanceLabel }) : t('place.distanceAway', { distance: m.distanceLabel })}` : ''}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            {m.isOpen24h && <Badge tone="accent" icon="clock">{t('common.open247')}</Badge>}
            <Badge tone={m.isLiveResult ? 'info' : 'neutral'}>{m.sourceLabel}</Badge>
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        <Button icon="shieldCheck" style={styles.action} onPress={() => { routeToPlace(place); router.dismissAll?.(); router.navigate('/route'); }}>{t('place.safeRoute')}</Button>
        <Button variant={fav ? 'accent' : 'secondary'} icon="heart" style={styles.action} onPress={async () => { const added = await toggleFavorite({ ...place, address: address.text || place.address }); haptic[added ? 'success' : 'tap'](); }}>{fav ? t('common.saved') : t('common.save')}</Button>
        <Button variant="secondary" icon="map" style={styles.action} onPress={() => { focusMap({ latitude: place.latitude, longitude: place.longitude, zoom: 17 }); router.dismissAll?.(); router.navigate('/'); }}>{t('place.viewOnMap')}</Button>
        <Button variant="secondary" icon="navigation2" style={styles.action} onPress={() => openUrl(externalWalkingUrl(place, location && !location.isDemo ? location : null))}>{t('place.navigate')}</Button>
      </View>

      <View style={[styles.info, { borderColor: theme.colors.border, borderRadius: theme.radii.md }]}>
        <InfoRow icon="pin" sub={address.fromLookup ? t('place.addressFromOsm') : null}>{address.loading ? t('place.addressLookup') : (address.text || formatCoordinates(place))}</InfoRow>
        {m.hoursLabel && <InfoRow icon="clock">{m.hoursLabel}</InfoRow>}
        {place.category === 'bus' && <InfoRow icon="bus">{place.routes?.length ? `${t('place.busRoutes')}: № ${place.routes.join(', ')}` : t('place.busRoutesUnknown')}</InfoRow>}
        {place.category === 'lrt' && <InfoRow icon="tram">{t('place.lrtLine')}</InfoRow>}
        {place.phone && <InfoRow icon="phone" onPress={() => callNumber(place.phone)}>{place.phone}</InfoRow>}
        {place.website && <InfoRow icon="externalLink" onPress={() => openUrl(place.website)}>{place.website.replace(/^https?:\/\//, '')}</InfoRow>}
        <InfoRow icon="crosshair">{formatCoordinates(place)}</InfoRow>
      </View>

      {stops.length > 0 && (
        <View style={{ gap: 6 }}>
          <SectionTitle>{t('place.stopsNearby')}</SectionTitle>
          {stops.map((s) => (
            <Pressable key={s.id} onPress={() => router.push(`/place/${encodeURIComponent(s.id)}`)} style={[styles.stopRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}>
              <View style={[styles.stopIcon, { backgroundColor: theme.categoryColors[s.kind] }]}><Icon name={s.kind === 'lrt' ? 'tram' : 'bus'} size={13} color="#fff" /></View>
              <Txt variant="caption" style={{ flex: 1 }} numberOfLines={1}>{s.name || t(`category.${s.kind}`)}</Txt>
              <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{formatDistance(s.distanceMeters)}</Txt>
            </Pressable>
          ))}
        </View>
      )}
      {nearby.length > 0 && (
        <View style={{ gap: 4 }}>
          <SectionTitle>{t('place.safeSpotsNearby')}</SectionTitle>
          {nearby.map((p) => <PlaceListItem key={p.id} place={p} compact />)}
        </View>
      )}
      {features.notes && <NotesSection place={place} />}
      {features.reviews && !place.isTransitStop && <ReviewsSection place={place} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1, flexBasis: '45%' },
  info: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  infoRow: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  stopIcon: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
});
