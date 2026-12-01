import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  usePlanner, setOrigin, setDestination, swapEndpoints, selectRoute, clearPlanner, planRoutes, describeRouter,
  useFavorites, locationsService, useAppState, useT, formatDuration, formatDistance,
} from '@jaryq/shared';
import { SafetyMap } from '../../components/map/SafetyMap.jsx';
import { RouteCard, EndpointField } from '../../components/route/RouteComponents.jsx';
import { Button, Chip, IconButton, Notice, Txt } from '../../components/ui/primitives.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { useTheme, shadow } from '../../styles/theme.js';
import { haptic, openUrl } from '../../services/platform.js';

const SUGGESTED = ['landmark-baiterek', 'landmark-mega-silk-way', 'landmark-expo', 'landmark-khan-shatyr', 'landmark-nurly-zhol', 'landmark-airport'];

function BusInfoCard({ info }) {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const Row = ({ stop, label }) => (
    <Pressable onPress={() => router.push(`/place/${encodeURIComponent(stop.id)}`)} style={[styles.stopRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}>
      <View style={[styles.stopIcon, { backgroundColor: theme.categoryColors.bus }]}><Icon name="bus" size={13} color="#fff" /></View>
      <Txt variant="caption" style={{ flex: 1 }} numberOfLines={1}>{label}</Txt>
      <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{formatDistance(stop.distanceMeters)}</Txt>
    </Pressable>
  );
  return (
    <View style={[styles.busCard, { borderColor: theme.categoryColors.bus, borderRadius: theme.radii.lg, backgroundColor: theme.colors.surface }]}>
      <Txt variant="bodyStrong">{t('route.mode.bus')}</Txt>
      <Row stop={info.fromStop} label={t('route.board', { stop: info.fromStop.name || t('category.bus') })} />
      <Row stop={info.toStop} label={t('route.alight', { stop: info.toStop.name || t('category.bus') })} />
      <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{t('route.transitNote')}</Txt>
      <Button size="sm" variant="secondary" icon="externalLink" onPress={() => openUrl(info.externalUrl)}>{`Google Maps · ${t('route.mode.transit')}`}</Button>
    </View>
  );
}

export default function RouteScreen() {
  const t = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const planner = usePlanner();
  const router = describeRouter();
  const location = useAppState((s) => s.location);
  const { favorites } = useFavorites();
  const [suggestions, setSuggestions] = useState([]);
  const [tab, setTab] = useState('all');

  useEffect(() => {
    Promise.all(SUGGESTED.map((id) => locationsService.getPlaceById(id))).then((l) => setSuggestions(l.filter(Boolean)));
  }, []);
  useEffect(() => {
    if (planner.destination && (planner.origin?.type === 'current' || planner.destination?.type === 'current')) planRoutes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.latitude, location?.longitude]);
  useEffect(() => { setTab('all'); }, [planner.routes]);

  const hasTransit = planner.routes.some((r) => r.kind === 'transit');
  const shown = useMemo(() => planner.routes.filter((r) => tab === 'all' || (tab === 'walk' ? r.kind !== 'transit' : r.kind === 'transit')), [planner.routes, tab]);
  const picks = [...favorites.map((f) => f.place), ...suggestions].filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i).slice(0, 7);
  const usesDemo = location?.isDemo && (planner.origin?.type === 'current' || planner.destination?.type === 'current');

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={{ height: '36%' }}>
        <SafetyMap edgePadding={{ top: insets.top + 30, right: 30, bottom: 40, left: 30 }} onSelectPlace={() => {}} />
      </View>
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radii.xl, borderTopRightRadius: theme.radii.xl, ...shadow(theme, 'high') }]}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Txt variant="heading">{t('route.title')}</Txt>
              <Txt variant="caption" color="muted">{t('route.subtitle')}</Txt>
            </View>
            {planner.destination && <Button size="sm" variant="ghost" onPress={clearPlanner}>{t('common.clear')}</Button>}
          </View>

          <View style={[styles.endpoints, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border, borderRadius: theme.radii.lg }]}>
            <View style={{ flex: 1, gap: 6 }}>
              <EndpointField kind="origin" endpoint={planner.origin} onChange={setOrigin} />
              <EndpointField kind="destination" endpoint={planner.destination} onChange={setDestination} />
            </View>
            <IconButton icon="swap" label={t('route.swap')} size="sm" onPress={() => { haptic.tap(); swapEndpoints(); }} />
          </View>

          {usesDemo && <Notice tone="demo" icon="locate">{t('route.demoStart')}</Notice>}

          {!planner.destination && (
            <View style={{ gap: 8 }}>
              <Txt variant="caption" color="muted">{t('route.popular')}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {picks.map((p) => (
                  <Chip key={p.id} icon={favorites.some((f) => f.placeId === p.id) ? 'heart' : 'pin'} onPress={() => setDestination({ type: 'place', place: p })}>{p.name}</Chip>
                ))}
              </View>
            </View>
          )}

          {planner.status === 'loading' && (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 16 }}>
              <ActivityIndicator color={theme.colors.accentStrong} />
              <Txt variant="caption" color="muted">{t('route.finding')}</Txt>
            </View>
          )}
          {planner.status !== 'loading' && planner.error && (
            <Notice tone="danger" title={t('route.couldntGet')} action={<Button size="sm" variant="secondary" icon="refresh" onPress={planRoutes}>{t('common.tryAgain')}</Button>}>{t(planner.error.key, planner.error.params)}</Notice>
          )}
          {planner.status !== 'loading' && planner.noticeKey && <Notice tone="demo" title={t('route.notRealNav')}>{t(planner.noticeKey)}</Notice>}

          {planner.status === 'ready' && (
            <>
              {planner.longWalk && (
                <Notice tone="info" icon="tram">{t('route.longWalk', { time: formatDuration(planner.walkingSeconds) })}{!hasTransit ? ` ${t('route.noTransit')}` : ''}</Notice>
              )}
              {hasTransit && (
                <View style={[styles.segmented, { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radii.md }]}>
                  {['all', 'walk', 'transit'].map((id) => (
                    <Pressable key={id} onPress={() => setTab(id)} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
                      style={[styles.segment, { borderRadius: theme.radii.sm }, tab === id && { backgroundColor: theme.colors.surface, ...shadow(theme, 'low') }]}>
                      <Txt variant="caption" color={tab === id ? 'accentStrong' : 'textSecondary'}>{t(`route.tab${id[0].toUpperCase()}${id.slice(1)}`)}</Txt>
                    </Pressable>
                  ))}
                </View>
              )}
              {shown.length > 1 && <Txt variant="caption" color="muted">{t('route.options', { count: shown.length })}</Txt>}
              {shown.map((r) => (
                <RouteCard key={r.id} route={r} selected={r.id === planner.selectedRouteId} onPress={() => { haptic.tap(); selectRoute(r.id); }} />
              ))}
              {planner.busInfo && tab !== 'walk' && <BusInfoCard info={planner.busInfo} />}
            </>
          )}

          <Notice tone="info" icon="shield">{t('route.disclaimer')}</Notice>
          <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{t('route.routingBy', { provider: t(router.labelKey) })} · © OpenStreetMap</Txt>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, marginTop: -20 },
  header: { flexDirection: 'row', alignItems: 'center' },
  endpoints: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, borderWidth: StyleSheet.hairlineWidth, zIndex: 30 },
  segmented: { flexDirection: 'row', padding: 4, gap: 4 },
  segment: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center' },
  busCard: { padding: 12, gap: 8, borderWidth: 1.5, borderStyle: 'dashed' },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  stopIcon: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
});
