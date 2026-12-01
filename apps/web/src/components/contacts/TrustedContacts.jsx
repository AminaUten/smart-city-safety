/**
 * Trusted contacts: list, add, edit, replace and remove (1 minimum for SOS, 2 maximum).
 * Saved on the user's account through the API — entered once, available on every device.
 */
import { useEffect, useState } from 'react';
import {
  useTrustedContacts, addTrustedContact, editTrustedContact, removeTrustedContact, loadContacts, useAuth,
  validateContactForm, formatE164, initials, useT, errorText,
} from '@jaryq/shared';
import { Button, Notice, Skeleton, TextInput } from '../ui/primitives.jsx';
import { PhoneInput } from '../ui/forms.jsx';
import { Icon } from '../ui/Icon.jsx';
import { useToast } from '../../hooks/useToast.jsx';

const EMPTY = { name: '', phone: '', relationship: '' };

function ContactForm({ initial = EMPTY, onSubmit, onCancel, submitLabel }) {
  const t = useT();
  const { user } = useAuth();
  const [form, setForm] = useState({ ...EMPTY, ...initial, relationship: initial.relationship || '' });
  const [errors, setErrors] = useState({});
  const [general, setGeneral] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors(({ [k]: _, ...rest }) => rest); };

  const submit = async (e) => {
    e.preventDefault();
    const local = validateContactForm(form);
    if (!local.phone && form.phone === user?.phone) local.phone = 'own-phone';
    setErrors(local);
    setGeneral(null);
    if (Object.keys(local).length) return;
    setSaving(true);
    try {
      await onSubmit({ name: form.name.trim(), phone: form.phone, relationship: form.relationship.trim() || null });
    } catch (err) {
      if (err.field && err.code) setErrors({ [err.field]: err.code });
      else setGeneral(errorText(err));
      setSaving(false);
    }
  };

  return (
    <form className="contact-form" onSubmit={submit} noValidate>
      <TextInput label={t('contacts.name')} placeholder={t('contacts.namePlaceholder')} value={form.name} maxLength={60} autoComplete="off"
        onChange={(e) => set('name', e.target.value)} error={errors.name ? t(`errors.${errors.name}`) : null} autoFocus />
      <PhoneInput label={t('contacts.phone')} value={form.phone} onChange={(v) => set('phone', v)} autoComplete="off"
        error={errors.phone ? t(`errors.${errors.phone}`) : null} />
      <TextInput label={t('contacts.relationship')} placeholder={t('contacts.relationshipPlaceholder')} value={form.relationship} maxLength={40}
        onChange={(e) => set('relationship', e.target.value)} />
      {general && <Notice tone="danger">{general}</Notice>}
      <div className="note__actions">
        {onCancel && <Button variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>}
        <Button type="submit" variant="primary" icon="check" loading={saving}>{submitLabel || t('contacts.save')}</Button>
      </div>
    </form>
  );
}

function ContactCard({ contact, onEdit }) {
  const t = useT();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await removeTrustedContact(contact.id);
      toast.show(t('contacts.removed'), { icon: 'trash' });
    } catch (err) {
      toast.show(errorText(err), { tone: 'demo', icon: 'alert' });
      setBusy(false);
      setConfirming(false);
    }
  };
  return (
    <div className="contact-card">
      <span className="contact-card__avatar" aria-hidden="true">{initials(contact.name)}</span>
      <div className="contact-card__text">
        <strong>{contact.name}</strong>
        <small>{formatE164(contact.phone)}{contact.relationship ? ` · ${contact.relationship}` : ''}</small>
      </div>
      {confirming ? (
        <div className="note__confirm" role="group" aria-label={t('contacts.removeConfirm', { name: contact.name })}>
          <span className="sr-only">{t('contacts.removeConfirm', { name: contact.name })}</span>
          <Button size="sm" variant="danger" loading={busy} onClick={remove}>{t('contacts.remove')}</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>{t('common.cancel')}</Button>
        </div>
      ) : (
        <div className="contact-card__actions">
          <button type="button" className="icon-btn icon-btn--sm icon-btn--ghost" onClick={onEdit} aria-label={`${t('contacts.edit')}: ${contact.name}`} title={t('contacts.edit')}>
            <Icon name="pencil" size={16} />
          </button>
          <button type="button" className="icon-btn icon-btn--sm icon-btn--ghost" onClick={() => setConfirming(true)} aria-label={`${t('contacts.remove')}: ${contact.name}`} title={t('contacts.remove')}>
            <Icon name="trash" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export function TrustedContactsManager({ showHeader = true }) {
  const t = useT();
  const toast = useToast();
  const { items, status, min, max, ready, error } = useTrustedContacts();
  const [editingId, setEditingId] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => { if (status === 'idle') loadContacts().catch(() => {}); }, [status]);
  // Open the form straight away when there is nothing saved yet.
  const showAddForm = adding || (status === 'ready' && items.length === 0);

  return (
    <div className="contacts">
      {showHeader && (
        <div className="contacts__head">
          <p className="detail-section__hint">{t('contacts.hint')}</p>
          <span className={`contacts__status ${ready ? 'is-ready' : ''}`}>
            <Icon name={ready ? 'shieldCheck' : 'alert'} size={14} />
            {ready ? t('contacts.complete') : t('contacts.incomplete')} · {t('contacts.countOf', { count: items.length, max })}
          </span>
        </div>
      )}

      {status === 'loading' && items.length === 0 && <Skeleton height={64} radius={14} />}
      {status === 'error' && (
        <Notice tone="danger" action={<Button size="sm" variant="secondary" icon="refresh" onClick={() => loadContacts().catch(() => {})}>{t('common.tryAgain')}</Button>}>
          {t('contacts.loadFailed')} {errorText(error)}
        </Notice>
      )}

      {items.map((c) => (editingId === c.id ? (
        <ContactForm key={c.id} initial={c} submitLabel={t('common.save')} onCancel={() => setEditingId(null)}
          onSubmit={async (data) => { await editTrustedContact(c.id, data); setEditingId(null); toast.show(t('contacts.updated'), { icon: 'check', tone: 'accent' }); }} />
      ) : (
        <ContactCard key={c.id} contact={c} onEdit={() => { setAdding(false); setEditingId(c.id); }} />
      )))}

      {showAddForm && items.length < max && (
        <ContactForm key={`new-${items.length}`} onCancel={items.length ? () => setAdding(false) : undefined}
          onSubmit={async (data) => { await addTrustedContact(data); setAdding(false); toast.show(t('contacts.added'), { icon: 'check', tone: 'accent' }); }} />
      )}

      {!showAddForm && status === 'ready' && items.length < max && !editingId && (
        <>
          {items.length >= min && <p className="fine-print">{t('contacts.recommendTwo')}</p>}
          <Button variant="secondary" icon="userPlus" block onClick={() => setAdding(true)}>
            {items.length === 0 ? t('contacts.add') : t('contacts.addSecond')}
          </Button>
        </>
      )}
      {items.length >= max && <p className="fine-print">{t('contacts.limit', { max })}</p>}
    </div>
  );
}

/** Shown after sign-up (and on later visits while no contact is saved): set up contacts before using SOS. */
export function ContactsSetupDialog({ onClose }) {
  const t = useT();
  const { ready } = useTrustedContacts();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="dialog-backdrop">
      <div className="dialog setup-dialog" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <header className="setup-dialog__head">
          <span className="setup-dialog__icon"><Icon name="users" size={24} /></span>
          <div>
            <h2 id="setup-title">{t('contacts.setupTitle')}</h2>
            <p className="dialog__lead">{t('contacts.setupText')}</p>
          </div>
        </header>
        <TrustedContactsManager />
        <div className="setup-dialog__foot">
          <Button variant="ghost" onClick={onClose}>{t('contacts.setupLater')}</Button>
          <Button variant="primary" iconRight="arrowRight" disabled={!ready} onClick={onClose}>{t('contacts.setupDone')}</Button>
        </div>
      </div>
    </div>
  );
}
