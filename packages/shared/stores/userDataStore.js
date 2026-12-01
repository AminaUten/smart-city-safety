/**
 * Favourites and personal notes — loaded once at startup, updated optimistically.
 */
import { createStore } from './createStore.js';
import * as favorites from '../services/favoritesService.js';
import * as notes from '../services/notesService.js';

export const favoritesStore = createStore({ items: [], loaded: false });
export const notesStore = createStore({ items: [], loaded: false });

export async function hydrateUserData() {
  const [favs, allNotes] = await Promise.all([favorites.listFavorites(), notes.listNotes()]);
  favoritesStore.setState({ items: favs, loaded: true });
  notesStore.setState({ items: allNotes, loaded: true });
}

export const isFavorite = (placeId) => favoritesStore.getState().items.some((f) => f.placeId === placeId);

export async function toggleFavorite(place) {
  const prev = favoritesStore.getState().items;
  if (isFavorite(place.id)) {
    favoritesStore.setState({ items: prev.filter((f) => f.placeId !== place.id) });
    try { await favorites.removeFavorite(place.id); } catch (e) { favoritesStore.setState({ items: prev }); throw e; }
    return false;
  }
  try {
    const fav = await favorites.addFavorite(place);
    favoritesStore.setState({ items: [fav, ...favoritesStore.getState().items] });
  } catch (e) {
    favoritesStore.setState({ items: prev });
    throw e;
  }
  return true;
}

export async function removeFavorite(placeId) {
  const prev = favoritesStore.getState().items;
  favoritesStore.setState({ items: prev.filter((f) => f.placeId !== placeId) });
  try { await favorites.removeFavorite(placeId); } catch (e) { favoritesStore.setState({ items: prev }); throw e; }
}

export async function addNote({ placeId, placeName, text }) {
  const note = await notes.createNote({ placeId, placeName, text });
  notesStore.setState({ items: [note, ...notesStore.getState().items] });
  return note;
}

export async function editNote(id, text) {
  const note = await notes.updateNote(id, { text });
  notesStore.setState({ items: [note, ...notesStore.getState().items.filter((n) => n.id !== id)] });
  return note;
}

export async function deleteNote(id) {
  const prev = notesStore.getState().items;
  notesStore.setState({ items: prev.filter((n) => n.id !== id) });
  try { await notes.deleteNote(id); } catch (e) { notesStore.setState({ items: prev }); throw e; }
}
