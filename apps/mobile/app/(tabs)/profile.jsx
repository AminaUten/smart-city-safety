import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  useAuth, signOut, updateProfile, useFavorites, useNotes, initials, maskPhone, getConfig, reviewsService,
  useAppState, setThemePreference, MAP_FILTERS, toggleFilter, useT, errorText,
} from '@jaryq/shared';
import { Screen } from '../../components/ui/Screen.jsx';
import { Badge, Button, Field, Notice, SectionTitle, Txt } from '../../components/ui/primitives.jsx';
import { Icon, LogoMark } from '../../components/ui/Icon.jsx';
import { LanguageSelector } from '../../components/ui/Controls.jsx';
import { FavoritesList } from '../../components/place/PlaceComponents.jsx';
import { useTheme, shadow } from '../../styles/theme.js';
import { haptic } from '../../services/platform.js';

function Settings() {
  const t = useT();
  const theme = useTheme();
  const pref = useAppState((s) => s.themePreference);
  const visible = useAppState((s) => s.visibleFilters);
  return (
    <View style={styles.section}>
      <SectionTitle>{t('profile.settings')}</SectionTitle>
      <Txt variant="caption" color="textSecondary">{t('profile.language')}</Txt>
      <LanguageSelector />
      <Txt variant="caption" color="textSecondary">{t('profile.appearance')}</Txt>
      <View style={[styles.segmented, { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radii.md }]}>
        {[['auto', 'clock'], ['light', 'sun'], ['night', 'moon']].map(([id, icon]) => (
          <Pressable key={id} onPress={() => { haptic.tap(); setThemePreference(id); }} accessibilityRole="radio" accessibilityState={{ checked: pref === id }}
            style={[styles.segment, { borderRadius: theme.radii.sm }, pref === id && { backgroundColor: theme.colors.surface, ...shadow(theme, 'low') }]}>
            <Icon name={icon} size={15} color={pref === id ? theme.colors.accentStrong : theme.colors.textSecondary} />
            <Txt variant="caption" color={pref === id ? 'accentStrong' : 'textSecondary'}>{t(`profile.theme.${id}`)}</Txt>
          </Pressable>
        ))}
      </View>
      <Txt variant="caption" color="textSecondary">{t('profile.mapFilters')}</Txt>
      {MAP_FILTERS.map((f) => {
        const on = visible.includes(f.id);
        const color = theme.categoryColors[f.colorKey];
        return (
          <Pressable key={f.id} onPress={() => toggleFilter(f.id)} accessibilityRole="switch" accessibilityState={{ checked: on }} style={styles.layerRow}>
            <View style={[styles.layerIcon, { backgroundColor: `${color}22`, borderRadius: theme.radii.sm }]}><Icon name={f.icon} size={18} color={color} /></View>
            <View style={{ flex: 1 }}>
              <Txt variant="bodyStrong" style={{ fontSize: 14 }}>{t(`filters.${f.id}`)}</Txt>
              <Txt variant="caption" color="muted" style={{ fontSize: 12 }}>{t(`filters.${f.id}Desc`)}</Txt>
            </View>
            <View style={[styles.switch, { backgroundColor: on ? theme.colors.accent : theme.colors.borderStrong }]}>
              <View style={[styles.knob, { backgroundColor: theme.colors.surface, transform: [{ translateX: on ? 16 : 0 }] }]} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function SavedLocations() {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const { notes } = useNotes();
  const places = useMemo(() => {
    const map = new Map();
    for (const n of notes) map.set(n.placeId, { placeId: n.placeId, name: n.placeName, count: (map.get(n.placeId)?.count || 0) + 1 });
    return [...map.values()];
  }, [notes]);
  return (
    <View style={styles.section}>
      <SectionTitle>{t('profile.savedLocations')}</SectionTitle>
      <Txt variant="caption" color="muted" style={{ fontSize: 12, marginTop: -4 }}>{t('profile.savedLocationsHint')}</Txt>
      {places.length === 0 ? <Txt variant="caption" color="muted">{t('profile.savedLocationsEmpty')}</Txt> : places.map((p) => (
        <Pressable key={p.placeId} onPress={() => router.push(`/place/${encodeURIComponent(p.placeId)}`)} style={[styles.stopRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}>
          <View style={[styles.noteIcon, { backgroundColor: theme.colors.primary }]}><Icon name="note" size={13} color="#fff" /></View>
          <Txt variant="caption" style={{ flex: 1 }} numberOfLines={1}>{p.name}</Txt>
          <Txt variant="caption" color="muted">{p.count}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

function AboutLumiere() {
  const t = useT();
  const theme = useTheme();
  const { branding } = getConfig();
  return (
    <View style={[styles.about, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border, borderRadius: theme.radii.xl }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={[styles.aboutLogo, { backgroundColor: theme.colors.surface }]}><LogoMark size={28} colors={theme.colors} /></View>
        <Txt variant="subheading" color="primaryText">{t('profile.about.title')}</Txt>
      </View>
      {['p1', 'p2', 'p3', 'p4', 'p5'].map((k) => <Txt key={k} variant="caption" color="textSecondary" style={{ fontSize: 14, lineHeight: 21 }}>{t(`profile.about.${k}`)}</Txt>)}
      <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{t('profile.about.version', { version: branding.version })}</Txt>
    </View>
  );
}

export default function ProfileScreen() {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const { user, status, isDemo } = useAuth();
  const { favorites } = useFavorites();
  const { notes } = useNotes();
  const [reviewCount, setReviewCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', trustedContact: '' });
  const [error, setError] = useState(null);
  const { features } = getConfig();
  const signedIn = features.authentication && status === 'signedIn';

  useEffect(() => { if (user) reviewsService.listMyReviews(user.id).then((r) => setReviewCount(r.length)); }, [user]);

  const save = async () => {
    try { await updateProfile(form); setEditing(false); setError(null); haptic.success(); } catch (e) { setError(errorText(e)); }
  };

  return (
    <Screen title={t('profile.title')}>
      {signedIn ? (
        <View style={styles.section}>
          <View style={[styles.profileCard, { backgroundColor: theme.colors.primaryDeep, borderRadius: theme.radii.lg }]}>
            <View style={[styles.avatar, { backgroundColor: theme.colors.accent }]}><Txt variant="heading" color="onAccent">{initials(user.name)}</Txt></View>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt variant="subheading" color="onPrimary">{user.name}</Txt>
              <Txt variant="caption" color="onPrimary" style={{ opacity: 0.8 }}>{maskPhone(user.phone)}</Txt>
              {isDemo && <Badge tone="demo">{t('profile.demoAccount')}</Badge>}
            </View>
          </View>
          <View style={styles.stats}>
            {[[favorites.length, t('profile.stats.favorites')], [notes.length, t('profile.stats.notes')], [reviewCount, t('profile.stats.reviews')]].map(([n, l]) => (
              <View key={l} style={[styles.stat, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border, borderRadius: theme.radii.md }]}>
                <Txt variant="heading">{n}</Txt>
                <Txt variant="caption" color="muted" style={{ fontSize: 12 }} numberOfLines={1}>{l}</Txt>
              </View>
            ))}
          </View>
          {editing ? (
            <View style={{ gap: 12 }}>
              <Field label={t('profile.name')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={60} autoFocus />
              <Field label={t('profile.trustedContact')} hint={t('profile.trustedHint')} value={form.trustedContact} onChangeText={(trustedContact) => setForm({ ...form, trustedContact })} maxLength={80} />
              {error && <Txt variant="caption" color="danger">{error}</Txt>}
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                <Button variant="ghost" onPress={() => setEditing(false)}>{t('common.cancel')}</Button>
                <Button onPress={save}>{t('common.save')}</Button>
              </View>
            </View>
          ) : (
            <>
              {user.trustedContact ? <Notice tone="accent" icon="users" title={t('profile.trustedContact')}>{user.trustedContact}</Notice> : null}
              <Button variant="secondary" icon="pencil" block onPress={() => { setForm({ name: user.name, trustedContact: user.trustedContact || '' }); setEditing(true); }}>{t('profile.edit')}</Button>
            </>
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
            <View style={[styles.bigIcon, { backgroundColor: theme.colors.primarySoft }]}><Icon name="user" size={28} color={theme.colors.primaryText} /></View>
            <Txt variant="heading">{t('profile.accountTitle')}</Txt>
            <Txt variant="caption" color="textSecondary" style={{ textAlign: 'center', maxWidth: 300 }}>{t('profile.accountText')}</Txt>
          </View>
          <Button size="lg" block onPress={() => router.push('/auth/login')}>{t('auth.signIn')}</Button>
          <Button size="lg" variant="secondary" block onPress={() => router.push('/auth/register')}>{t('auth.createAccount')}</Button>
          <Txt variant="caption" color="muted" style={{ textAlign: 'center', fontSize: 12 }}>{t('profile.guestNote')}</Txt>
        </View>
      )}

      <View style={styles.section}>
        <SectionTitle>{`${t('profile.favorites')} · ${favorites.length}`}</SectionTitle>
        <FavoritesList />
      </View>
      <SavedLocations />
      <Settings />
      {signedIn && (
        <Button variant="danger" icon="logout" block onPress={() => Alert.alert(t('auth.signOutConfirm'), '', [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('auth.signOut'), style: 'destructive', onPress: () => signOut() },
        ])}>{t('auth.signOut')}</Button>
      )}
      <AboutLumiere />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, paddingTop: 6 },
  segmented: { flexDirection: 'row', padding: 4, gap: 4 },
  segment: { flex: 1, height: 36, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  layerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  layerIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  switch: { width: 40, height: 24, borderRadius: 12, padding: 3 },
  knob: { width: 18, height: 18, borderRadius: 9 },
  bigIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  avatar: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', padding: 12, borderWidth: StyleSheet.hairlineWidth },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  noteIcon: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  about: { padding: 16, gap: 10, borderWidth: StyleSheet.hairlineWidth, marginTop: 8 },
  aboutLogo: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
