import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { routeCardModel, endpointLabel, useAppState, useFavorites, useT } from '@jaryq/shared';
import { useTheme } from '../../styles/theme.js';
import { Icon } from '../ui/Icon.jsx';
import { Badge, Txt } from '../ui/primitives.jsx';
import { PlaceSearch } from '../search/PlaceSearch.jsx';

const MODE_ICON = { walk: 'footprints', lrt: 'tram', bus: 'bus' };

function ModeStrip({ modes }) {
  const theme = useTheme();
  const color = (m) => (m === 'walk' ? theme.colors.primary : theme.categoryColors[m]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {modes.map((m, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
          {i > 0 && <Icon name="chevronRight" size={12} color={theme.colors.muted} />}
          <View style={[styles.modeChip, { backgroundColor: color(m) }]}><Icon name={MODE_ICON[m]} size={12} color="#fff" /></View>
        </View>
      ))}
    </View>
  );
}

/** Same content as the web RouteCard: totals, walking vs. on-board time, transfers, safety, segments. */
export function RouteCard({ route, selected, onPress }) {
  const t = useT();
  const theme = useTheme();
  const m = routeCardModel(route);
  const [open, setOpen] = useState(false);
  const showSegments = selected && (open || m.kind === 'transit');
  return (
    <View style={[styles.card, {
      borderRadius: theme.radii.lg, backgroundColor: theme.colors.surface,
      borderColor: m.isDemo ? theme.colors.warning : selected ? theme.colors.primary : theme.colors.border,
      borderStyle: m.isDemo ? 'dashed' : 'solid', borderWidth: selected ? 2 : 1.5,
    }]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} style={{ gap: 6 }}>
        <View style={styles.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
            <ModeStrip modes={m.modes} />
            <Txt variant="caption" style={{ fontFamily: theme.typography.fontFamily.native.bold }} numberOfLines={1}>{m.title}</Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
            {m.isDemo && <Badge tone="demo" icon="alert">{t('common.estimate')}</Badge>}
            {m.badges.map((b) => <Badge key={b.id} tone={b.tone} icon={b.icon}>{b.label}</Badge>)}
          </View>
        </View>
        <View style={[styles.row, { justifyContent: 'flex-start', gap: 10, alignItems: 'baseline' }]}>
          <Txt variant="title">{m.duration}</Txt>
          <Txt variant="caption" color="textSecondary">{m.distance}</Txt>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
          <Txt variant="caption" color="textSecondary" style={{ fontSize: 12 }}>{m.walkingLabel} · {m.walkDistanceLabel}</Txt>
          {m.rideLabel && <Txt variant="caption" color="textSecondary" style={{ fontSize: 12 }}>{m.rideLabel}</Txt>}
          {m.transfersLabel && <Txt variant="caption" color="textSecondary" style={{ fontSize: 12 }}>{m.transfersLabel}</Txt>}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name={m.isDemo ? 'info' : 'shieldCheck'} size={15} color={m.safeSpots > 0 ? theme.colors.accentStrong : theme.colors.muted} />
          <Txt variant="caption" color={m.safeSpots > 0 ? 'accentStrong' : 'muted'} style={{ flex: 1, fontSize: 12 }}>
            {m.isDemo ? m.demoLabel : m.safeSpotsLabel}{m.mainStreetsLabel ? ` · ${m.mainStreetsLabel}` : ''}
          </Txt>
        </View>
        {m.isEstimate && !m.isDemo && <Txt variant="caption" color="warning" style={{ fontSize: 11 }}>{t('route.transitNote')}</Txt>}
      </Pressable>

      {selected && m.breakdown.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {m.breakdown.map((b) => (
            <View key={b.category} style={[styles.pill, { backgroundColor: `${theme.categoryColors[b.colorKey]}1f` }]}>
              <Icon name={b.icon} size={12} color={theme.categoryColors[b.colorKey]} />
              <Txt variant="caption" style={{ fontSize: 11 }}>{b.count} {b.label}</Txt>
            </View>
          ))}
        </View>
      )}
      {selected && m.kind === 'walk' && (
        <Pressable onPress={() => setOpen((o) => !o)} hitSlop={6}><Txt variant="caption" color="accentStrong">{open ? t('route.hideSegments') : t('route.showSegments')}</Txt></Pressable>
      )}
      {showSegments && m.segments.map((s, i) => (
        <View key={i} style={styles.segment}>
          <View style={[styles.segIcon, { backgroundColor: s.type === 'ride' ? theme.categoryColors[s.colorKey] : theme.colors.primary, borderRadius: s.type === 'ride' ? 8 : 14 }]}>
            <Icon name={s.icon} size={14} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" style={{ fontFamily: theme.typography.fontFamily.native.bold, fontSize: 13 }}>{s.title}</Txt>
            {s.lines.map((l, j) => <Txt key={j} variant="caption" color="textSecondary" style={{ fontSize: 12 }}>{l}</Txt>)}
          </View>
          <Txt variant="caption" color="textSecondary" style={{ fontSize: 12 }}>{s.duration}{s.isEstimate ? '*' : ''}</Txt>
        </View>
      ))}
    </View>
  );
}

export function EndpointField({ kind, endpoint, onChange }) {
  const t = useT();
  const theme = useTheme();
  const [editing, setEditing] = useState(!endpoint);
  const location = useAppState((s) => s.location);
  const { favorites } = useFavorites();
  const endpointKey = endpoint ? (endpoint.type === 'current' ? 'current' : endpoint.place.id) : null;
  useEffect(() => { setEditing(!endpointKey); }, [endpointKey]);

  const extras = [
    {
      key: 'current', icon: 'locate',
      label: location?.isDemo ? t('route.demoLocationOption') : t('route.currentLocation'),
      sublabel: location?.isDemo ? t('route.demoLocationSub') : t('route.useMyPosition'),
      onSelect: () => onChange({ type: 'current' }),
    },
    ...favorites.slice(0, 4).map((f) => ({ key: f.id, icon: 'heart', label: f.place.name, sublabel: f.place.address, onSelect: () => onChange({ type: 'place', place: f.place }) })),
  ];

  const dot = (
    <View style={[styles.dot, kind === 'origin'
      ? { borderWidth: 3, borderColor: theme.colors.userLocation, backgroundColor: theme.colors.surface }
      : { backgroundColor: theme.colors.primary }]} />
  );

  if (editing || !endpoint) {
    return (
      <View style={[styles.endpoint, { backgroundColor: theme.colors.surface, borderRadius: theme.radii.md, zIndex: kind === 'origin' ? 20 : 10 }]}>
        {dot}
        <View style={{ flex: 1 }}>
          <PlaceSearch inline autoFocus={!!endpoint} placeholder={kind === 'origin' ? t('route.startPlaceholder') : t('route.destPlaceholder')}
            extraOptions={extras} onSelect={(place) => onChange({ type: 'place', place })} />
        </View>
        {endpoint && <Pressable onPress={() => setEditing(false)} hitSlop={8} accessibilityLabel={t('common.cancel')}><Icon name="close" size={16} color={theme.colors.muted} /></Pressable>}
      </View>
    );
  }

  return (
    <Pressable onPress={() => setEditing(true)} accessibilityLabel={`${kind === 'origin' ? t('route.start') : t('route.destination')}: ${endpointLabel(endpoint)}. ${t('route.change')}`}
      style={[styles.endpoint, { backgroundColor: theme.colors.surface, borderRadius: theme.radii.md }]}>
      {dot}
      <View style={{ flex: 1 }}>
        <Txt variant="label" color="muted" style={{ textTransform: 'uppercase' }}>{kind === 'origin' ? t('route.from') : t('route.to')}</Txt>
        <Txt variant="bodyStrong" style={{ fontSize: 14 }} numberOfLines={1}>{endpointLabel(endpoint)}</Txt>
      </View>
      <Icon name="pencil" size={15} color={theme.colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  modeChip: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  segment: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 },
  segIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  endpoint: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 12 },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
