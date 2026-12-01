/**
 * Mobile UI primitives — built from the same design-system recipes as the web
 * components in apps/web/src/components/ui, so both apps look alike.
 */
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { forwardRef } from 'react';
import { getCategory, parseRichText } from '@jaryq/shared';
import { useTheme, textStyle, fontFor, shadow } from '../../styles/theme.js';
import { Icon } from './Icon.jsx';

export function Txt({ variant = 'body', color, style, children, ...rest }) {
  const theme = useTheme();
  return <Text style={[textStyle(theme, variant), color && { color: theme.colors[color] || color }, style]} {...rest}>{children}</Text>;
}

export function Button({ variant = 'primary', size = 'md', icon, loading, disabled, block, onPress, children, style }) {
  const theme = useTheme();
  const s = theme.components.button.sizes[size];
  const v = theme.components.button.variants[variant];
  const bg = v.background === 'transparent' ? 'transparent' : theme.colors[v.background];
  const fg = theme.colors[v.foreground];
  const border = v.border === 'transparent' ? 'transparent' : theme.colors[v.border];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        { height: s.height, paddingHorizontal: s.paddingX, borderRadius: s.radius, backgroundColor: bg, borderColor: border, borderWidth: 1 },
        styles.btn, block && { alignSelf: 'stretch' }, (disabled || loading) && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.98 }] }, style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : icon && <Icon name={icon} size={s.iconSize} color={fg} />}
      {children ? <Text style={[fontFor(theme, 'bold'), { color: fg, fontSize: s.fontSize }]}>{children}</Text> : null}
    </Pressable>
  );
}

export function IconButton({ icon, label, size = 'md', variant = 'surface', active, onPress, style, color }) {
  const theme = useTheme();
  const dim = theme.components.iconButton.sizes[size];
  const surface = variant === 'surface';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        { width: dim, height: dim, borderRadius: dim / 2, alignItems: 'center', justifyContent: 'center' },
        surface && { backgroundColor: active ? theme.colors.accent : theme.colors.surface, ...shadow(theme, 'medium') },
        pressed && { opacity: 0.75 },
        style,
      ]}
    >
      <Icon name={icon} size={size === 'sm' ? 17 : 21} color={color || (active ? theme.colors.onAccent : surface ? theme.colors.text : theme.colors.textSecondary)} />
    </Pressable>
  );
}

export function Badge({ tone = 'neutral', icon, children }) {
  const theme = useTheme();
  const t = theme.components.badge.tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: theme.colors[t.background] }]}>
      {icon && <Icon name={icon} size={11} color={theme.colors[t.foreground]} strokeWidth={2.5} />}
      <Text style={[fontFor(theme, 'bold'), { fontSize: 11, color: theme.colors[t.foreground] }]}>{children}</Text>
    </View>
  );
}

export function Chip({ active, icon, iconColor, onPress, children }) {
  const theme = useTheme();
  const c = theme.components.chip;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[styles.chip, {
        height: c.height, borderRadius: c.radius, paddingHorizontal: c.paddingX,
        backgroundColor: active ? theme.colors[c.activeBackground] : theme.colors[c.background],
        borderColor: active ? theme.colors[c.activeBorder] : theme.colors[c.border],
      }]}
    >
      {icon && <Icon name={icon} size={c.iconSize} color={active ? theme.colors[c.activeForeground] : iconColor || theme.colors.text} />}
      <Text style={[fontFor(theme, 'semibold'), { fontSize: c.fontSize, color: active ? theme.colors[c.activeForeground] : theme.colors.text }]}>{children}</Text>
    </Pressable>
  );
}

export const Field = forwardRef(function Field({ label, prefix, icon, error, hint, multiline, style, ...rest }, ref) {
  const theme = useTheme();
  const r = theme.components.input;
  return (
    <View style={{ gap: 6 }}>
      {label && <Txt variant="caption" color="textSecondary">{label}</Txt>}
      <View style={[styles.field, {
        minHeight: multiline ? 90 : r.height, borderRadius: r.radius, paddingHorizontal: r.paddingX,
        backgroundColor: theme.colors[r.background], borderColor: error ? theme.colors.danger : theme.colors[r.border],
        alignItems: multiline ? 'flex-start' : 'center',
      }]}>
        {icon && <Icon name={icon} size={18} color={theme.colors.muted} />}
        {prefix && <Text style={[fontFor(theme, 'bold'), { color: theme.colors.textSecondary, fontSize: 15 }]}>{prefix}</Text>}
        <TextInput
          ref={ref}
          placeholderTextColor={theme.colors.muted}
          multiline={multiline}
          style={[fontFor(theme, 'regular'), { flex: 1, fontSize: r.fontSize, color: theme.colors.text, paddingVertical: multiline ? 10 : 0, textAlignVertical: multiline ? 'top' : 'center' }, style]}
          {...rest}
        />
      </View>
      {error ? <Txt variant="caption" color="danger">{error}</Txt> : hint ? <Txt variant="caption" color="muted">{hint}</Txt> : null}
    </View>
  );
});

export function CategoryIcon({ category, size = 40 }) {
  const theme = useTheme();
  const cat = getCategory(category);
  const color = theme.categoryColors[cat.colorKey] || theme.categoryColors.default;
  return (
    <View style={{ width: size, height: size, borderRadius: theme.radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: `${color}22` }}>
      <Icon name={cat.icon} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}

export function Notice({ tone = 'demo', icon, title, children, action }) {
  const theme = useTheme();
  const map = {
    demo: { bg: theme.colors.warningSoft, fg: theme.colors.warning, icon: 'info' },
    danger: { bg: theme.colors.dangerSoft, fg: theme.colors.danger, icon: 'alert' },
    accent: { bg: theme.colors.accentSoft, fg: theme.colors.accentStrong, icon: 'shieldCheck' },
    info: { bg: theme.colors.primarySoft, fg: theme.colors.primary, icon: 'info' },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: map.bg, borderRadius: theme.radii.md }]}>
      <Icon name={icon || map.icon} size={18} color={map.fg} />
      <View style={{ flex: 1, gap: 3 }}>
        {title && <Txt variant="bodyStrong" style={{ fontSize: 14 }}>{title}</Txt>}
        {children ? <Txt variant="caption" color="text">{children}</Txt> : null}
        {action}
      </View>
    </View>
  );
}

export function EmptyState({ icon = 'compass', title, children, action }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 16 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: theme.colors.surfaceSunken, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color={theme.colors.muted} />
      </View>
      <Txt variant="bodyStrong">{title}</Txt>
      {children ? <Txt variant="caption" color="textSecondary" style={{ textAlign: 'center', maxWidth: 300 }}>{children}</Txt> : null}
      {action}
    </View>
  );
}

export function SectionTitle({ children, action }) {
  return (
    <View style={styles.sectionTitle}>
      <Txt variant="subheading" style={{ fontSize: 15 }}>{children}</Txt>
      {action}
    </View>
  );
}

export function RichText({ text, color }) {
  const theme = useTheme();
  return (
    <View>
      {parseRichText(text).map((line, i) => (
        <Text key={i} style={[textStyle(theme, 'caption'), { fontSize: 14, lineHeight: 20, color: color || theme.colors.text }]}>
          {line.length ? line.map((s, j) => <Text key={j} style={s.bold ? fontFor(theme, 'bold') : undefined}>{s.text}</Text>) : ' '}
        </Text>
      ))}
    </View>
  );
}

export function Stars({ value = 0, size = 16, onChange }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= Math.round(value);
        const star = <Icon name="star" size={size} color={filled ? theme.colors.flameMid : theme.colors.borderStrong} fill={filled ? theme.colors.flameMid : 'none'} />;
        return onChange
          ? <Pressable key={n} onPress={() => onChange(n)} hitSlop={4} accessibilityLabel={`${n} stars`}>{star}</Pressable>
          : <View key={n}>{star}</View>;
      })}
    </View>
  );
}

export function Card({ children, style }) {
  const theme = useTheme();
  const c = theme.components.card;
  return (
    <View style={[{ backgroundColor: theme.colors[c.background], borderRadius: c.radius, padding: c.padding, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors[c.border], ...shadow(theme, c.elevation) }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: 8, borderRadius: 999, alignSelf: 'flex-start' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1 },
  field: { flexDirection: 'row', gap: 8, borderWidth: 1.5 },
  notice: { flexDirection: 'row', gap: 12, padding: 12, alignItems: 'flex-start' },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
});
