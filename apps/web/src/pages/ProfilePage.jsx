/**
 * Profile: the account data entered at sign-up, trusted contacts (required for SOS), security,
 * favourites and saved locations. Appearance, language and map options are in Settings.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  useAuth, getConfig, signOut, updateProfile, changePassword, deleteAccount, useFavorites, useNotes, initials, formatE164,
  getLocale, useT, errorText,
} from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { Badge, Button, Notice, SectionTitle, TextInput } from '../components/ui/primitives.jsx';
import { PasswordInput, PhoneInput } from '../components/ui/forms.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { TrustedContactsManager } from '../components/contacts/TrustedContacts.jsx';
import { FavoritesList } from '../components/place/FavoritesList.jsx';
import { useToast } from '../hooks/useToast.jsx';
import { GuestNotice } from '../components/layout/TopBar.jsx';

/** Server errors with a field go next to it; anything else above the buttons. */
function useErrors() {
  const t = useT();
  const [fields, setFields] = useState({});
  const [general, setGeneral] = useState(null);
  return {
    general,
    field: (k) => (fields[k] ? t(`errors.${fields[k]}`) : null),
    set: (errs) => { setFields(errs); setGeneral(null); },
    fromServer: (err) => { if (err?.field && err.code) { setFields({ [err.field]: err.code }); setGeneral(null); } else { setFields({}); setGeneral(errorText(err)); } },
    clear: (k) => setFields(({ [k]: _, ...rest }) => rest),
  };
}

function AccountCard({ user }) {
  const t = useT();
  const since = new Date(user.createdAt).toLocaleDateString(getLocale(), { year: 'numeric', month: 'long', day: 'numeric' });
  return (
    <div className="account">
      <div className="profile-card">
        <span className="profile-card__avatar">{initials(user.name)}</span>
        <div className="profile-card__text">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
        </div>
      </div>
      <dl className="account__list">
        <div><dt>{t('profile.firstName')}</dt><dd>{user.firstName}</dd></div>
        <div><dt>{t('profile.lastName')}</dt><dd>{user.lastName}</dd></div>
        <div>
          <dt>{t('profile.email')}</dt>
          <dd className="account__email">
            <span>{user.email}</span>
            {user.emailVerified && <Badge tone="success" icon="shieldCheck">{t('profile.emailVerified')}</Badge>}
          </dd>
        </div>
        <div><dt>{t('profile.phone')}</dt><dd>{formatE164(user.phone)}</dd></div>
        <div><dt>{t('profile.memberSince')}</dt><dd>{since}</dd></div>
      </dl>
    </div>
  );
}

function EditProfileForm({ user, onDone }) {
  const t = useT();
  const toast = useToast();
  const errors = useErrors();
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, phone: user.phone });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); errors.clear(k); };

  const submit = async (e) => {
    e.preventDefault();
    const local = {};
    if (!form.firstName.trim()) local.firstName = 'invalid-name';
    if (!form.lastName.trim()) local.lastName = 'invalid-name';
    if (!form.phone) local.phone = 'invalid-phone';
    errors.set(local);
    if (Object.keys(local).length) return;
    setSaving(true);
    try {
      await updateProfile({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone });
      toast.show(t('profile.updated'), { icon: 'check', tone: 'accent' });
      onDone();
    } catch (err) {
      errors.fromServer(err);
      setSaving(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="form-grid">
        <TextInput label={t('profile.firstName')} autoComplete="given-name" value={form.firstName} maxLength={60}
          onChange={(e) => set('firstName', e.target.value)} error={errors.field('firstName')} autoFocus />
        <TextInput label={t('profile.lastName')} autoComplete="family-name" value={form.lastName} maxLength={60}
          onChange={(e) => set('lastName', e.target.value)} error={errors.field('lastName')} />
      </div>
      <PhoneInput label={t('profile.phone')} value={form.phone} onChange={(v) => set('phone', v)} error={errors.field('phone')} autoComplete="tel" />
      {errors.general && <Notice tone="danger">{errors.general}</Notice>}
      <div className="note__actions">
        <Button variant="ghost" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" icon="check" loading={saving}>{t('common.save')}</Button>
      </div>
    </form>
  );
}

function ChangePasswordForm({ onDone }) {
  const t = useT();
  const toast = useToast();
  const errors = useErrors();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const local = {};
    if (!current) local.currentPassword = 'wrong-password';
    if (next.length < 8 || !/\p{L}/u.test(next) || !/\d/.test(next)) local.newPassword = 'weak-password';
    errors.set(local);
    if (Object.keys(local).length) return;
    setSaving(true);
    try {
      await changePassword(current, next);
      toast.show(t('profile.passwordChanged'), { icon: 'check', tone: 'accent' });
      onDone();
    } catch (err) {
      errors.fromServer(err);
      setSaving(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <PasswordInput label={t('profile.currentPassword')} autoComplete="current-password" value={current}
        onChange={(e) => { setCurrent(e.target.value); errors.clear('currentPassword'); }} error={errors.field('currentPassword')} autoFocus />
      <PasswordInput label={t('profile.newPassword')} autoComplete="new-password" value={next} hint={t('auth.passwordHint')}
        onChange={(e) => { setNext(e.target.value); errors.clear('newPassword'); }} error={errors.field('newPassword')} />
      {errors.general && <Notice tone="danger">{errors.general}</Notice>}
      <div className="note__actions">
        <Button variant="ghost" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" icon="check" loading={saving}>{t('profile.changePassword')}</Button>
      </div>
    </form>
  );
}

function DeleteAccountForm({ onDone }) {
  const t = useT();
  const toast = useToast();
  const errors = useErrors();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!password) { errors.set({ password: 'wrong-password' }); return; }
    setBusy(true);
    try {
      await deleteAccount(password);
      toast.show(t('profile.deleted'), { icon: 'trash' });
    } catch (err) {
      errors.fromServer(err);
      setBusy(false);
    }
  };
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Notice tone="danger" icon="alert">{t('profile.deleteConfirm')}</Notice>
      <PasswordInput label={t('auth.password')} autoComplete="current-password" value={password}
        onChange={(e) => { setPassword(e.target.value); errors.clear('password'); }} error={errors.field('password')} autoFocus />
      {errors.general && <Notice tone="danger">{errors.general}</Notice>}
      <div className="note__actions">
        <Button variant="ghost" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" variant="danger" icon="trash" loading={busy}>{t('profile.deleteAccount')}</Button>
      </div>
    </form>
  );
}

function SavedLocations() {
  const t = useT();
  const { notes } = useNotes();
  const places = useMemo(() => {
    const map = new Map();
    for (const n of notes) {
      const cur = map.get(n.placeId) || { placeId: n.placeId, name: n.placeName, count: 0 };
      cur.count += 1;
      map.set(n.placeId, cur);
    }
    return [...map.values()];
  }, [notes]);
  return (
    <section className="profile-section">
      <SectionTitle>{t('profile.savedLocations')}</SectionTitle>
      <p className="detail-section__hint">{t('profile.savedLocationsHint')}</p>
      {places.length === 0 ? <p className="muted-text">{t('profile.savedLocationsEmpty')}</p> : (
        <div className="stop-list">
          {places.map((p) => (
            <Link key={p.placeId} to={`/place/${encodeURIComponent(p.placeId)}`} className="stop-row">
              <span className="stop-row__icon stop-row__icon--note"><Icon name="note" size={14} /></span>
              <span className="stop-row__name">{p.name}</span>
              <span className="stop-row__dist">{p.count}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function ProfilePage() {
  const t = useT();
  const { user } = useAuth();
  const { favorites } = useFavorites();
  const { hash } = useLocation();
  const toast = useToast();
  const [panel, setPanel] = useState(null); // null | 'edit' | 'password' | 'delete'

  // /profile#contacts (from the SOS card and the SOS "add contacts" button) scrolls to the contacts.
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }, [hash]);

  if (!user) return null;

  return (
    <PanelPage title={t('profile.title')}>
      {getConfig().guest && <GuestNotice />}
      <section className="profile-section" aria-labelledby="account-title">
        <SectionTitle><span id="account-title">{t('profile.accountInfo')}</span></SectionTitle>
        {panel === 'edit' ? <EditProfileForm user={user} onDone={() => setPanel(null)} /> : (
          <>
            <AccountCard user={user} />
            <Button variant="secondary" icon="pencil" block onClick={() => setPanel('edit')}>{t('profile.editProfile')}</Button>
          </>
        )}
      </section>

      <section className="profile-section" id="contacts" aria-labelledby="contacts-title">
        <SectionTitle><span id="contacts-title">{t('contacts.title')}</span></SectionTitle>
        <TrustedContactsManager />
      </section>

      <section className="profile-section" aria-labelledby="security-title">
        <SectionTitle><span id="security-title">{t('profile.security')}</span></SectionTitle>
        {panel === 'password' && <ChangePasswordForm onDone={() => setPanel(null)} />}
        {panel === 'delete' && <DeleteAccountForm onDone={() => setPanel(null)} />}
        {panel !== 'password' && panel !== 'delete' && (
          <div className="button-stack">
            <Button variant="secondary" icon="lock" block onClick={() => setPanel('password')}>{t('profile.changePassword')}</Button>
            <Button variant="danger" icon="logout" block onClick={async () => { await signOut(); toast.show(t('auth.signedOut'), { icon: 'logout' }); }}>
              {t('auth.signOut')}
            </Button>
            <Button variant="ghost" icon="trash" block onClick={() => setPanel('delete')}>{t('profile.deleteAccount')}</Button>
          </div>
        )}
      </section>

      <section className="profile-section" id="favorites">
        <SectionTitle>{t('profile.favorites')} <span className="count-pill">{favorites.length}</span></SectionTitle>
        <FavoritesList />
      </section>

      <SavedLocations />

      <Link to="/settings" className="cta-card">
        <span className="cta-card__icon"><Icon name="settings" size={22} /></span>
        <span className="cta-card__text"><strong>{t('settings.title')}</strong><small>{t('settings.subtitle')}</small></span>
        <Icon name="chevronRight" size={18} />
      </Link>
    </PanelPage>
  );
}
