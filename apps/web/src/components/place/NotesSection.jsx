import { useState } from 'react';
import { useNotes, addNote, editNote, deleteNote, formatRelativeTime, useT, errorText } from '@jaryq/shared';
import { Button, IconButton, SectionTitle, TextArea } from '../ui/primitives.jsx';
import { useToast } from '../../hooks/useToast.jsx';

export function NoteItem({ note, showPlace }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);
  const toast = useToast();

  const save = async () => {
    try {
      await editNote(note.id, text);
      setEditing(false);
      setError(null);
      toast.show(t('notes.updated'), { icon: 'check', tone: 'accent' });
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (editing) {
    return (
      <div className="note note--editing">
        <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={3} autoFocus aria-label={t('notes.editLabel')} maxLength={1000} />
        {error && <p className="field__error">{error}</p>}
        <div className="note__actions">
          <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setText(note.text); setError(null); }}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" icon="check" onClick={save}>{t('common.save')}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="note">
      {showPlace && <p className="note__place">{note.placeName}</p>}
      <p className="note__text">{note.text}</p>
      <div className="note__footer">
        <small>{note.updatedAt !== note.createdAt ? `${t('notes.edited')} · ` : ''}{formatRelativeTime(note.updatedAt)}</small>
        {confirming ? (
          <span className="note__confirm">
            {t('notes.deleteConfirm')}
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>{t('common.no')}</Button>
            <Button size="sm" variant="danger" onClick={() => { deleteNote(note.id); toast.show(t('notes.deleted'), { icon: 'trash' }); }}>{t('common.delete')}</Button>
          </span>
        ) : (
          <span className="note__buttons">
            <IconButton icon="pencil" label={t('notes.editLabel')} size="sm" variant="ghost" onClick={() => setEditing(true)} />
            <IconButton icon="trash" label={t('common.delete')} size="sm" variant="ghost" onClick={() => setConfirming(true)} />
          </span>
        )}
      </div>
    </div>
  );
}

export function NotesSection({ place }) {
  const t = useT();
  const { notes } = useNotes(place.id);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await addNote({ placeId: place.id, placeName: place.name, text });
      setText('');
      setOpen(false);
      setError(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="detail-section">
      <SectionTitle action={!open && <Button size="sm" variant="secondary" icon="plus" onClick={() => setOpen(true)}>{t('notes.add')}</Button>}>
        {t('notes.title')}
      </SectionTitle>
      <p className="detail-section__hint">{t('notes.hint')}</p>
      {open && (
        <form className="note-form" onSubmit={submit}>
          <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={t('notes.placeholder')} autoFocus aria-label={t('notes.newLabel')} maxLength={1000} />
          {error && <p className="field__error">{error}</p>}
          <div className="note__actions">
            <Button size="sm" variant="ghost" onClick={() => { setOpen(false); setText(''); setError(null); }}>{t('common.cancel')}</Button>
            <Button size="sm" variant="primary" type="submit" loading={saving} disabled={!text.trim()}>{t('notes.saveNote')}</Button>
          </div>
        </form>
      )}
      {notes.length === 0 && !open && <p className="muted-text">{t('notes.empty')}</p>}
      <div className="notes-list">
        {notes.map((n) => <NoteItem key={n.id} note={n} />)}
      </div>
    </section>
  );
}
