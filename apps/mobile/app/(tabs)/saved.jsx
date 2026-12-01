import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFavorites, useNotes, useT } from '@jaryq/shared';
import { Screen } from '../../components/ui/Screen.jsx';
import { Button, EmptyState, Txt } from '../../components/ui/primitives.jsx';
import { NoteItem, FavoritesList } from '../../components/place/PlaceComponents.jsx';
import { useTheme, shadow } from '../../styles/theme.js';

export default function SavedScreen() {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const [tab, setTab] = useState('places');
  const { favorites } = useFavorites();
  const { notes } = useNotes();

  return (
    <Screen title={t('saved.title')} subtitle={t('saved.subtitle')}>
      <View style={[styles.segmented, { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radii.md }]} accessibilityRole="tablist">
        {[['places', `${t('saved.places')} · ${favorites.length}`], ['notes', `${t('saved.notes')} · ${notes.length}`]].map(([id, label]) => (
          <Pressable key={id} onPress={() => setTab(id)} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
            style={[styles.segment, { borderRadius: theme.radii.sm }, tab === id && { backgroundColor: theme.colors.surface, ...shadow(theme, 'low') }]}>
            <Txt variant="caption" color={tab === id ? 'accentStrong' : 'textSecondary'}>{label}</Txt>
          </Pressable>
        ))}
      </View>

      {tab === 'places' && (favorites.length === 0 ? (
        <EmptyState icon="heart" title={t('saved.emptyPlaces')} action={<Button size="sm" variant="secondary" onPress={() => router.navigate('/')}>{t('saved.exploreMap')}</Button>}>
          {t('saved.emptyPlacesText')}
        </EmptyState>
      ) : <FavoritesList />)}

      {tab === 'notes' && (notes.length === 0 ? (
        <EmptyState icon="note" title={t('saved.emptyNotes')}>{t('saved.emptyNotesText')}</EmptyState>
      ) : notes.map((n) => (
        <View key={n.id} style={{ gap: 4 }}>
          <NoteItem note={n} showPlace />
          <Pressable onPress={() => router.push(`/place/${encodeURIComponent(n.placeId)}`)} style={{ alignSelf: 'flex-end' }}>
            <Txt variant="caption" color="accentStrong">{t('saved.openPlace')}</Txt>
          </Pressable>
        </View>
      )))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', padding: 4, gap: 4 },
  segment: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center' },
});
