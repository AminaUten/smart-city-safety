import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  placeCardModel, useAppState, useNotes, addNote, editNote, deleteNote, useReviews, useAuth, REVIEW_TAGS, formatRelativeTime,
  useT, errorText, useFavorites, removeFavorite, routeToPlace, selectPlace,
} from '@jaryq/shared';
import { useTheme } from '../../styles/theme.js';
import { Icon } from '../ui/Icon.jsx';
import { Badge, Button, CategoryIcon, Chip, EmptyState, Field, IconButton, SectionTitle, Stars, Txt } from '../ui/primitives.jsx';
import { haptic } from '../../services/platform.js';

export function PlaceListItem({ place, trailing, compact }) {
  useT();
  const theme = useTheme();
  const router = useRouter();
  const location = useAppState((s) => s.location);
  const m = placeCardModel(place, { from: location });
  return (
    <View style={styles.item}>
      <Pressable onPress={() => router.push(`/place/${encodeURIComponent(place.id)}`)} style={({ pressed }) => [styles.itemLink, pressed && { opacity: 0.7 }]} accessibilityRole="button">
        <CategoryIcon category={place.category} size={compact ? 34 : 40} />
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong" style={{ fontSize: 14 }} numberOfLines={1}>{m.title}</Txt>
          <Txt variant="caption" color="muted" style={{ fontSize: 12 }} numberOfLines={1}>{m.categoryLabel}{m.distanceLabel ? ` · ${m.distanceLabel}` : ''}</Txt>
        </View>
        {m.isOpen24h && <Badge tone="accent">24/7</Badge>}
        {!trailing && <Icon name="chevronRight" size={16} color={theme.colors.borderStrong} />}
      </Pressable>
      {trailing}
    </View>
  );
}

/** Saved places with Open on map / Route / Remove — used in Profile and Saved. */
export function FavoritesList() {
  const t = useT();
  const router = useRouter();
  const { favorites } = useFavorites();
  if (!favorites.length) return <EmptyState icon="heart" title={t('profile.favoritesEmpty')} />;
  return favorites.map((f) => (
    <PlaceListItem
      key={f.id}
      place={f.place}
      trailing={(
        <View style={{ flexDirection: 'row' }}>
          <IconButton icon="map" label={t('profile.openOnMap')} size="sm" variant="ghost" onPress={() => { selectPlace(f.place); router.navigate('/'); }} />
          <IconButton icon="navigation" label={t('profile.routeTo')} size="sm" variant="ghost" onPress={() => { routeToPlace(f.place); router.navigate('/route'); }} />
          <IconButton icon="trash" label={`${t('common.remove')}: ${f.place.name}`} size="sm" variant="ghost" onPress={() => { removeFavorite(f.placeId); haptic.warning(); }} />
        </View>
      )}
    />
  ));
}

export function NoteItem({ note, showPlace }) {
  const t = useT();
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);
  const [error, setError] = useState(null);

  const confirmDelete = () => Alert.alert(t('notes.deleteConfirm'), '', [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.delete'), style: 'destructive', onPress: () => { deleteNote(note.id); haptic.warning(); } },
  ]);

  return (
    <View style={[styles.note, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border, borderRadius: theme.radii.md }]}>
      {showPlace && <Txt variant="label" color="accentStrong">{note.placeName}</Txt>}
      {editing ? (
        <>
          <Field value={text} onChangeText={setText} multiline autoFocus maxLength={1000} error={error} />
          <View style={styles.actions}>
            <Button size="sm" variant="ghost" onPress={() => { setEditing(false); setText(note.text); setError(null); }}>{t('common.cancel')}</Button>
            <Button size="sm" icon="check" onPress={async () => { try { await editNote(note.id, text); setEditing(false); haptic.success(); } catch (e) { setError(errorText(e)); } }}>{t('common.save')}</Button>
          </View>
        </>
      ) : (
        <>
          <Txt variant="caption" color="text" style={{ fontSize: 14 }}>{note.text}</Txt>
          <View style={[styles.actions, { justifyContent: 'space-between', alignItems: 'center' }]}>
            <Txt variant="caption" color="muted" style={{ fontSize: 11 }}>{note.updatedAt !== note.createdAt ? `${t('notes.edited')} · ` : ''}{formatRelativeTime(note.updatedAt)}</Txt>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <IconButton icon="pencil" label={t('notes.editLabel')} size="sm" variant="ghost" onPress={() => setEditing(true)} />
              <IconButton icon="trash" label={t('common.delete')} size="sm" variant="ghost" onPress={confirmDelete} />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

export function NotesSection({ place }) {
  const t = useT();
  const { notes } = useNotes(place.id);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const save = async () => {
    try {
      await addNote({ placeId: place.id, placeName: place.name, text });
      setText(''); setOpen(false); setError(null); haptic.success();
    } catch (e) { setError(errorText(e)); }
  };
  return (
    <View style={styles.section}>
      <SectionTitle action={!open && <Button size="sm" variant="secondary" icon="plus" onPress={() => setOpen(true)}>{t('notes.add')}</Button>}>{t('notes.title')}</SectionTitle>
      <Txt variant="caption" color="muted" style={{ fontSize: 12, marginTop: -4 }}>{t('notes.hint')}</Txt>
      {open && (
        <View style={{ gap: 8 }}>
          <Field value={text} onChangeText={setText} multiline autoFocus placeholder={t('notes.placeholder')} maxLength={1000} error={error} />
          <View style={styles.actions}>
            <Button size="sm" variant="ghost" onPress={() => { setOpen(false); setText(''); setError(null); }}>{t('common.cancel')}</Button>
            <Button size="sm" onPress={save} disabled={!text.trim()}>{t('notes.saveNote')}</Button>
          </View>
        </View>
      )}
      {notes.length === 0 && !open && <Txt variant="caption" color="muted">{t('notes.empty')}</Txt>}
      {notes.map((n) => <NoteItem key={n.id} note={n} />)}
    </View>
  );
}

export function ReviewsSection({ place }) {
  const t = useT();
  const theme = useTheme();
  const { reviews, summary, add, remove } = useReviews(place.id);
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [tags, setTags] = useState([]);
  const [error, setError] = useState(null);
  const tagLabel = (id) => t(`reviews.tags.${id}`);

  const submit = async () => {
    try {
      await add({ rating, text, tags, placeName: place.name });
      setOpen(false); setRating(0); setText(''); setTags([]); setError(null); haptic.success();
    } catch (e) { setError(errorText(e)); }
  };

  return (
    <View style={styles.section}>
      <SectionTitle action={!open && <Button size="sm" variant="secondary" icon="star" onPress={() => setOpen(true)}>{t('reviews.write')}</Button>}>{t('reviews.title')}</SectionTitle>
      {summary.count > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Txt variant="title">{summary.average.toFixed(1)}</Txt>
          <View style={{ gap: 2 }}>
            <Stars value={summary.average} />
            <Txt variant="caption" color="muted" style={{ fontSize: 12 }}>{t('reviews.count', { count: summary.count })}{summary.topTags.length ? ` · ${summary.topTags.map(tagLabel).join(', ')}` : ''}</Txt>
          </View>
        </View>
      )}
      {open && (
        <View style={[styles.note, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border, borderRadius: theme.radii.md }]}>
          <Txt variant="caption" color="warning" style={{ fontSize: 12 }}>{t('reviews.demoNotice')}</Txt>
          <Txt variant="caption">{t('reviews.question')}</Txt>
          <Stars value={rating} onChange={(n) => { setRating(n); haptic.tap(); }} size={28} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {REVIEW_TAGS.map((tag) => (
              <Chip key={tag.id} active={tags.includes(tag.id)} onPress={() => setTags((c) => (c.includes(tag.id) ? c.filter((x) => x !== tag.id) : [...c, tag.id]))}>{tagLabel(tag.id)}</Chip>
            ))}
          </View>
          <Field value={text} onChangeText={setText} multiline placeholder={t('reviews.placeholder')} maxLength={600} />
          <Txt variant="caption" color="muted" style={{ fontSize: 12 }}>{t('reviews.postingAs', { name: user?.name || t('reviews.guest') })}</Txt>
          {error && <Txt variant="caption" color="danger">{error}</Txt>}
          <View style={styles.actions}>
            <Button size="sm" variant="ghost" onPress={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button size="sm" onPress={submit} disabled={!rating}>{t('reviews.submit')}</Button>
          </View>
        </View>
      )}
      {reviews.length === 0 && !open && <Txt variant="caption" color="muted">{t('reviews.empty')}</Txt>}
      {reviews.map((r) => (
        <View key={r.id} style={[styles.review, { borderColor: theme.colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Txt variant="bodyStrong" style={{ fontSize: 14 }}>{r.authorName}</Txt>
            <Stars value={r.rating} size={13} />
            {r.isDemo && <Badge tone="demo">{t('reviews.demoReview')}</Badge>}
            {r.isOwn && <Badge tone="info">{t('common.you')}</Badge>}
          </View>
          {r.text ? <Txt variant="caption" color="textSecondary">{r.text}</Txt> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {r.tags?.map((tg) => (
              <View key={tg} style={{ backgroundColor: theme.colors.surfaceSunken, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Txt variant="caption" color="textSecondary" style={{ fontSize: 11 }}>{tagLabel(tg)}</Txt>
              </View>
            ))}
            <Txt variant="caption" color="muted" style={{ fontSize: 11, marginLeft: 'auto' }}>{formatRelativeTime(r.createdAt)}</Txt>
            {r.isOwn && <Pressable onPress={() => remove(r.id)} hitSlop={6}><Txt variant="caption" color="accentStrong">{t('common.delete')}</Txt></Pressable>}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  itemLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  note: { padding: 12, gap: 8, borderWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  section: { gap: 10, paddingTop: 12 },
  review: { gap: 6, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
