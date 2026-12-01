import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSearch, searchSummary, placeCardModel, useAppState, describeGeocoder, useT, maybeT } from '@jaryq/shared';
import { useTheme, fontFor, shadow } from '../../styles/theme.js';
import { Icon } from '../ui/Icon.jsx';
import { Badge, CategoryIcon, Txt } from '../ui/primitives.jsx';

/**
 * Search field with live suggestions (Astana only). Same behaviour as the web PlaceSearch:
 * suggestions while typing, result count, Demo/Live labels, optional shortcut options.
 */
export function PlaceSearch({ placeholder, onSelect, extraOptions = [], autoFocus, inline, onFocusChange }) {
  const theme = useTheme();
  const t = useT();
  placeholder = placeholder || t('search.placeholder');
  const search = useSearch();
  const location = useAppState((s) => s.location);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);
  const geocoder = describeGeocoder();

  const setFocus = (v) => { setFocused(v); onFocusChange?.(v); };
  const showExtras = focused && search.query.trim().length < 2 && extraOptions.length > 0;
  const showResults = focused && search.query.trim().length >= 2;

  const choose = (item) => {
    if (item.onSelect) item.onSelect();
    else onSelect?.(item);
    search.clear();
    setFocus(false);
    inputRef.current?.blur();
    Keyboard.dismiss();
  };

  return (
    <View style={{ zIndex: 10 }}>
      <View style={[styles.field, inline ? { backgroundColor: 'transparent', borderWidth: 0, paddingLeft: 0 } : {
        backgroundColor: theme.colors.surfaceAlt, borderColor: focused ? theme.colors.accent : theme.colors.border, borderRadius: theme.radii.md,
      }]}>
        <Icon name="search" size={19} color={theme.colors.muted} />
        <TextInput
          ref={inputRef}
          value={search.query}
          onChangeText={search.setQuery}
          onFocus={() => setFocus(true)}
          onBlur={() => setTimeout(() => setFocus(false), 150)}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.muted}
          autoFocus={autoFocus}
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => search.results[0] && choose(search.results[0])}
          accessibilityLabel={placeholder}
          style={[fontFor(theme, 'regular'), { flex: 1, fontSize: 15, color: theme.colors.text, paddingVertical: 0 }]}
        />
        {search.status === 'loading' && <ActivityIndicator size="small" color={theme.colors.accentStrong} />}
        {search.query.length > 0 && (
          <Pressable onPress={search.clear} hitSlop={8} accessibilityLabel={t('search.clear')} style={[styles.clear, { backgroundColor: theme.colors.surfaceSunken }]}>
            <Icon name="close" size={14} color={theme.colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {(showExtras || showResults) && (
        <View style={[styles.dropdown, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radii.lg, ...shadow(theme, 'high') }]}>
          {showResults && (
            <View style={[styles.summary, { borderColor: theme.colors.border }]}>
              <Txt variant="caption" color="textSecondary" style={{ fontSize: 12 }}>{searchSummary(search)}</Txt>
              <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{t(geocoder.labelKey)}</Txt>
            </View>
          )}
          {showResults && search.liveError && <Txt variant="caption" color="warning" style={{ padding: 10, fontSize: 12 }}>{maybeT(search.liveError)}</Txt>}
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 340 }}>
            {showExtras && extraOptions.map((o) => (
              <Pressable key={o.key} onPress={() => choose(o)} style={({ pressed }) => [styles.option, pressed && { backgroundColor: theme.colors.surfaceAlt }]}>
                <View style={[styles.extraIcon, { backgroundColor: theme.colors.primarySoft }]}><Icon name={o.icon} size={18} color={theme.colors.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyStrong" style={{ fontSize: 14 }} numberOfLines={1}>{o.label}</Txt>
                  {o.sublabel && <Txt variant="caption" color="muted" style={{ fontSize: 12 }} numberOfLines={1}>{o.sublabel}</Txt>}
                </View>
              </Pressable>
            ))}
            {showResults && search.results.map((p) => {
              const m = placeCardModel(p, { from: location });
              return (
                <Pressable key={p.id} onPress={() => choose(p)} style={({ pressed }) => [styles.option, pressed && { backgroundColor: theme.colors.surfaceAlt }]}>
                  <CategoryIcon category={p.category} size={36} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="bodyStrong" style={{ fontSize: 14 }} numberOfLines={1}>{m.title}</Txt>
                    <Txt variant="caption" color="muted" style={{ fontSize: 12 }} numberOfLines={1}>{m.categoryLabel}{m.address ? ` · ${m.address}` : ''}</Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Badge tone={m.isLiveResult ? 'info' : 'demo'}>{m.isLiveResult ? t('common.live') : t('common.demo')}</Badge>
                    {m.distanceLabel && <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{m.distanceLabel}</Txt>}
                  </View>
                </Pressable>
              );
            })}
            {showResults && search.status === 'success' && search.count === 0 && (
              <Txt variant="caption" color="muted" style={{ padding: 16, textAlign: 'center' }}>{t('search.noneHint', { query: search.query })}</Txt>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 12, borderWidth: 1.5 },
  clear: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dropdown: { position: 'absolute', top: 54, left: 0, right: 0, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  summary: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 8 },
  extraIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
