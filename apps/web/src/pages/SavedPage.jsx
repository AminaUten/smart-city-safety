import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFavorites, useNotes, useT } from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { EmptyState } from '../components/ui/primitives.jsx';
import { NoteItem } from '../components/place/NotesSection.jsx';
import { FavoritesList } from '../components/place/FavoritesList.jsx';

export function SavedPage() {
  const t = useT();
  const [tab, setTab] = useState('places');
  const { favorites } = useFavorites();
  const { notes } = useNotes();

  return (
    <PanelPage title={t('saved.title')} subtitle={t('saved.subtitle')}>
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'places'} className={tab === 'places' ? 'is-active' : ''} onClick={() => setTab('places')}>
          {t('saved.places')} <span className="count">{favorites.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'notes'} className={tab === 'notes' ? 'is-active' : ''} onClick={() => setTab('notes')}>
          {t('saved.notes')} <span className="count">{notes.length}</span>
        </button>
      </div>

      {tab === 'places' && (favorites.length === 0 ? (
        <EmptyState icon="heart" title={t('saved.emptyPlaces')} action={<Link to="/" className="btn btn--secondary btn--sm">{t('saved.exploreMap')}</Link>}>
          {t('saved.emptyPlacesText')}
        </EmptyState>
      ) : <FavoritesList />)}

      {tab === 'notes' && (notes.length === 0 ? (
        <EmptyState icon="note" title={t('saved.emptyNotes')}>{t('saved.emptyNotesText')}</EmptyState>
      ) : (
        <div className="notes-list">
          {notes.map((n) => (
            <div key={n.id} className="note-with-link">
              <NoteItem note={n} showPlace />
              <Link to={`/place/${encodeURIComponent(n.placeId)}`} className="link-btn">{t('saved.openPlace')}</Link>
            </div>
          ))}
        </div>
      ))}
    </PanelPage>
  );
}
