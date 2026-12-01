import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useAppState, selectPlace, clearSelectedPlace, cycleTheme, placeCardModel, routeToPlace, useFavorites, toggleFavorite,
  locationsService, SAFE_SPOT_CATEGORIES, EMERGENCY_NUMBERS, describeLocationReason, focusMap, getConfig, describeGeocoder,
  describeRouter, describeAssistant, describeAuth, datasetMeta, useT, externalWalkingUrl, t as tr,
} from '@jaryq/shared';
import { SafetyMap } from '../../components/map/SafetyMap.jsx';
import { PlaceSearch } from '../../components/search/PlaceSearch.jsx';
import { FlameButton } from '../../components/assistant/FlameButton.jsx';
import { PlaceListItem } from '../../components/place/PlaceComponents.jsx';
import { FilterBar } from '../../components/ui/Controls.jsx';
import { Icon, LogoMark } from '../../components/ui/Icon.jsx';
import { Badge, Button, CategoryIcon, IconButton, Txt } from '../../components/ui/primitives.jsx';
import { useTheme, shadow } from '../../styles/theme.js';
import { locateUser, callNumber, haptic, openUrl } from '../../services/platform.js';

/** Location card shown over the map: name, category, distance + Safe route, Save, View on map, Navigate. */
function SelectedPlaceCard({ place }) {
  const t = useT();
  const router = useRouter();
  const location = useAppState((s) => s.location);
  const { isFavorite } = useFavorites();
  const m = placeCardModel(place, { from: location });
  const fav = isFavorite(place.id);
  return (
    <View style={{ gap: 10 }}>
      <Pressable style={styles.row} onPress={() => router.push(`/place/${encodeURIComponent(place.id)}`)} accessibilityRole="button">
        <CategoryIcon category={place.category} size={48} />
        <View style={{ flex: 1 }}>
          <Txt variant="subheading" numberOfLines={1}>{m.title}</Txt>
          <Txt variant="caption" color="textSecondary" numberOfLines={1}>{m.categoryLabel}{m.distanceLabel ? ` · ${m.distanceLabel}` : ''}</Txt>
          {m.address && <Txt variant="caption" color="muted" style={{ fontSize: 12 }} numberOfLines={1}>{m.address}</Txt>}
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
            {m.isOpen24h && <Badge tone="accent" icon="clock">{t('common.open247')}</Badge>}
          </View>
        </View>
        <IconButton icon="close" label={t('common.close')} size="sm" variant="ghost" onPress={clearSelectedPlace} />
      </Pressable>
      <View style={styles.row}>
        <Button icon="shieldCheck" style={{ flex: 1.3 }} onPress={() => { routeToPlace(place); router.navigate('/route'); }}>{t('place.safeRoute')}</Button>
        <Button variant={fav ? 'accent' : 'secondary'} icon="heart" style={{ flex: 1 }} onPress={async () => { const added = await toggleFavorite(place); haptic[added ? 'success' : 'tap'](); }}>{fav ? t('common.saved') : t('common.save')}</Button>
      </View>
      <View style={styles.row}>
        <Button variant="secondary" size="sm" icon="map" style={{ flex: 1 }} onPress={() => focusMap({ latitude: place.latitude, longitude: place.longitude, zoom: 17 })}>{t('place.viewOnMap')}</Button>
        <Button variant="secondary" size="sm" icon="navigation2" style={{ flex: 1 }} onPress={() => openUrl(externalWalkingUrl(place, location && !location.isDemo ? location : null))}>{t('place.navigate')}</Button>
        <IconButton icon="info" label={t('common.more')} variant="surface" size="sm" onPress={() => router.push(`/place/${encodeURIComponent(place.id)}`)} />
      </View>
    </View>
  );
}

function NearbyCard() {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const location = useAppState((s) => s.location);
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (location) locationsService.getNearbyPlaces(location, { categories: SAFE_SPOT_CATEGORIES, limit: 3 }).then(setItems);
  }, [location]);
  return (
    <View style={{ gap: 10 }}>
      <Pressable onPress={() => router.navigate('/route')} style={[styles.cta, { backgroundColor: theme.colors.primaryDeep, borderRadius: theme.radii.lg }]} accessibilityRole="button">
        <View style={[styles.ctaIcon, { backgroundColor: theme.colors.accent }]}><Icon name="route" size={20} color={theme.colors.onAccent} /></View>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong" color="onPrimary">{t('explore.planWalk')}</Txt>
          <Txt variant="caption" color="onPrimary" style={{ opacity: 0.8, fontSize: 12 }}>{t('explore.planWalkSub')}</Txt>
        </View>
        <Icon name="chevronRight" size={18} color={theme.colors.onPrimary} />
      </Pressable>
      <Txt variant="label" color="muted" style={{ textTransform: 'uppercase' }}>{location?.isDemo ? t('explore.nearDemo') : t('explore.nearYou')}</Txt>
      {items.map((p) => <PlaceListItem key={p.id} place={p} compact />)}
      <View style={styles.row}>
        {EMERGENCY_NUMBERS.slice(0, 3).map((e) => (
          <Pressable key={e.id} onPress={() => callNumber(e.number)} accessibilityLabel={t('emergency.call', { label: t(`emergency.${e.id}`), number: e.number })}
            style={[styles.sos, { backgroundColor: theme.colors.dangerSoft, borderRadius: theme.radii.md }]}>
            <Txt variant="heading" color="danger">{e.number}</Txt>
            <Txt variant="caption" color="textSecondary" style={{ fontSize: 10 }} numberOfLines={1}>{t(`emergency.${e.id}`)}</Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function showDataSources() {
  const c = getConfig();
  const lines = [
    `${tr('data.places')}: ${datasetMeta.attribution}`,
    `${tr('data.transit')}: ${tr('data.transitValue')}`,
    `${tr('data.search')}: ${tr(describeGeocoder().labelKey)}`,
    `${tr('data.routes')}: ${tr(describeRouter().labelKey)}`,
    `${tr('data.ai')}: ${tr(describeAssistant().labelKey)}`,
    `${tr('data.auth')}: ${describeAuth().isDemo ? tr('data.authDemo') : tr('data.backend')}`,
    '',
    tr('data.note'),
  ];
  Alert.alert(c.isDemo ? tr('data.titleDemo') : tr('data.title'), lines.join('\n'));
}

export default function MapScreen() {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const selected = useAppState((s) => s.selectedPlace);
  const pref = useAppState((s) => s.themePreference);
  const status = useAppState((s) => s.locationStatus);
  const [searching, setSearching] = useState(false);
  const [cardH, setCardH] = useState(280);
  const { isDemo } = getConfig();

  const locate = async () => {
    const loc = await locateUser();
    focusMap({ latitude: loc.latitude, longitude: loc.longitude, zoom: 16 });
    if (loc.isDemo) Alert.alert(t('location.usingDemoTitle'), describeLocationReason(loc));
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <SafetyMap onSelectPlace={(p) => { haptic.tap(); selectPlace(p); }} edgePadding={{ top: insets.top + 170, right: 40, bottom: cardH + 40, left: 40 }} />

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <View style={[styles.searchCard, { backgroundColor: theme.colors.surface, borderRadius: theme.radii.xl, ...shadow(theme, 'high') }]}>
          <View style={[styles.logo, { backgroundColor: theme.colors.primaryDeep, borderRadius: theme.radii.md }]}>
            <LogoMark size={26} colors={theme.colors} />
          </View>
          <View style={{ flex: 1 }}>
            <PlaceSearch placeholder={t('search.placeholderShort')} onSelect={(p) => selectPlace(p)} onFocusChange={setSearching} />
          </View>
          {/* Profile button stays in the top-right corner */}
          <IconButton icon="user" label={t('nav.profile')} variant="surface" size="md" active onPress={() => router.navigate('/profile')} />
        </View>
      </View>

      {!searching && (
        <>
          <FilterBar style={[styles.filters, { top: insets.top + 74 }]} />
          <View style={[styles.sideButtons, { top: insets.top + 124 }]} pointerEvents="box-none">
            <IconButton icon={pref === 'night' ? 'moon' : pref === 'light' ? 'sun' : 'clock'} label={t(`profile.themeHint.${pref}`)} onPress={() => { haptic.tap(); cycleTheme(); }} />
            <IconButton icon="locate" label={t('map.locate')} active={status === 'real'} onPress={locate} />
          </View>
          {isDemo && (
            <Pressable onPress={showDataSources} style={[styles.demo, { top: insets.top + 128, backgroundColor: theme.colors.scrim, borderColor: theme.colors.warning }]} accessibilityRole="button" accessibilityLabel={t('data.badge')}>
              <View style={[styles.demoDot, { backgroundColor: theme.colors.warning }]} />
              <Txt variant="label">{t('data.badge')}</Txt>
            </Pressable>
          )}
        </>
      )}

      <FlameButton onPress={() => router.push('/assistant')} style={[styles.flame, { bottom: cardH + 26 }]} />

      <View onLayout={(e) => setCardH(e.nativeEvent.layout.height)} style={[styles.bottomCard, { backgroundColor: theme.colors.surface, borderRadius: theme.radii.xl, ...shadow(theme, 'high') }]}>
        {selected ? <SelectedPlaceCard place={selected} /> : <NearbyCard />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 12, right: 12 },
  searchCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6 },
  logo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  filters: { position: 'absolute', left: 0, right: 0, flexGrow: 0 },
  sideButtons: { position: 'absolute', right: 12, gap: 10, alignItems: 'center' },
  demo: { position: 'absolute', left: 12, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, height: 28 },
  demoDot: { width: 7, height: 7, borderRadius: 4 },
  flame: { position: 'absolute', right: 18 },
  bottomCard: { position: 'absolute', left: 10, right: 10, bottom: 10, padding: 14, maxHeight: 300 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  ctaIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sos: { flex: 1, alignItems: 'center', paddingVertical: 6 },
});
