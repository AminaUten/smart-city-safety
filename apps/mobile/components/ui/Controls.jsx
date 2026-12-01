/**
 * Reusable mobile controls that mirror the web: map filter bar and language selector.
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MAP_FILTERS, toggleFilter, useAppState, useT, LANGUAGES, setLanguage } from '@jaryq/shared';
import { useTheme, fontFor, shadow } from '../../styles/theme.js';
import { Icon } from './Icon.jsx';
import { haptic } from '../../services/platform.js';

/** The five map filters. Active chips use the pink accent; each category keeps its own icon colour. */
export function FilterBar({ style }) {
  const t = useT();
  const theme = useTheme();
  const visible = useAppState((s) => s.visibleFilters);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bar} style={style} accessibilityRole="toolbar">
      {MAP_FILTERS.map((f) => {
        const on = visible.includes(f.id);
        const color = theme.categoryColors[f.colorKey];
        return (
          <Pressable
            key={f.id}
            onPress={() => { haptic.tap(); toggleFilter(f.id); }}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t(`filters.${f.id}`)}
            style={[styles.chip, {
              backgroundColor: on ? theme.colors.accentSoft : theme.colors.surface,
              borderColor: on ? theme.colors.accent : theme.colors.border,
              ...shadow(theme, 'medium'),
            }]}
          >
            <View style={[styles.chipIcon, { backgroundColor: on ? color : `${color}22` }]}>
              <Icon name={f.icon} size={13} color={on ? '#fff' : color} strokeWidth={2.4} />
            </View>
            <Text style={[fontFor(theme, 'semibold'), { fontSize: 13, color: on ? theme.colors.accentStrong : theme.colors.textSecondary }]}>{t(`filters.${f.id}`)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function LanguageSelector() {
  const t = useT();
  const theme = useTheme();
  const current = useAppState((s) => s.language);
  return (
    <View style={[styles.segmented, { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radii.md }]} accessibilityRole="radiogroup" accessibilityLabel={t('profile.language')}>
      {LANGUAGES.map((l) => {
        const on = current === l.id;
        return (
          <Pressable key={l.id} onPress={() => { haptic.tap(); setLanguage(l.id); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={[styles.segment, { borderRadius: theme.radii.sm }, on && { backgroundColor: theme.colors.surface, ...shadow(theme, 'low') }]}>
            <Text style={[fontFor(theme, 'bold'), { fontSize: 13, color: on ? theme.colors.accentStrong : theme.colors.textSecondary }]}>{l.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 8, paddingHorizontal: 12, paddingVertical: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingLeft: 5, paddingRight: 13, borderRadius: 999, borderWidth: 1.5 },
  chipIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', padding: 4, gap: 4 },
  segment: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center' },
});
