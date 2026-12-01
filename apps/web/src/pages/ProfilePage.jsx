import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { categoryColors } from '@jaryq/design-system';
import {
  useAuth, signOut, updateProfile, useFavorites, useNotes, initials, maskPhone, getConfig, reviewsService,
  useAppState, setThemePreference, MAP_FILTERS, toggleFilter, useT, errorText,
} from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { Badge, Button, Notice, SectionTitle, TextInput } from '../components/ui/primitives.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { LogoMark } from '../components/ui/Logo.jsx';
import { DataSourcesDialog } from '../components/layout/TopBar.jsx';
import { LanguageSelector } from '../components/layout/LanguageSelector.jsx';
import { FavoritesList } from '../components/place/FavoritesList.jsx';
import { useToast } from '../hooks/useToast.jsx';

function Settings() {
  const t = useT();
  const pref = useAppState((s) => s.themePreference);
  const visible = useAppState((s) => s.visibleFilters);
  const [about, setAbout] = useState(false);
  return (
    <section className="profile-section">
      <SectionTitle>{t('profile.settings')}</SectionTitle>
      <p className="field__label"><Icon name="languages" size={14} /> {t('profile.language')}</p>
      <LanguageSelector />
      <p className="field__label">{t('profile.appearance')}</p>
      <div className="segmented" role="radiogroup" aria-label={t('profile.appearance')}>
        {[['auto', 'clock'], ['light', 'sun'], ['night', 'moon']].map(([id, icon]) => (
          <button key={id} type="button" role="radio" aria-checked={pref === id} className={pref === id ? 'is-active' : ''} onClick={() => setThemePreference(id)}>
            <Icon name={icon} size={15} /> {t(`profile.theme.${id}`)}
          </button>
        ))}
      </div>
      <p className="field__label">{t('profile.mapFilters')}</p>
      <div className="settings-list">
        {MAP_FILTERS.map((f) => {
          const on = visible.includes(f.id);
          return (
            <button key={f.id} type="button" className={`layer-row ${on ? 'is-on' : ''}`} role="switch" aria-checked={on} onClick={() => toggleFilter(f.id)}>
              <span className="layer-row__icon" style={{ color: categoryColors[f.colorKey] }}><Icon name={f.icon} size={18} /></span>
              <span className="layer-row__text"><strong>{t(`filters.${f.id}`)}</strong><small>{t(`filters.${f.id}Desc`)}</small></span>
              <span className="switch" aria-hidden="true"><span /></span>
            </button>
          );
        })}
      </div>
      <Button variant="secondary" icon="info" block onClick={() => setAbout(true)}>{t('profile.dataSources')}</Button>
      {about && <DataSourcesDialog onClose={() => setAbout(false)} />}
    </section>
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

function AboutLumiere() {
  const t = useT();
  const { branding } = getConfig();
  return (
    <section className="about-card" aria-labelledby="about-title">
      <div className="about-card__head">
        <span className="about-card__logo"><LogoMark size={30} /></span>
        <h3 id="about-title">{t('profile.about.title')}</h3>
      </div>
      {['p1', 'p2', 'p3', 'p4', 'p5'].map((k) => <p key={k}>{t(`profile.about.${k}`)}</p>)}
      <small>{t('profile.about.version', { version: branding.version })}</small>
    </section>
  );
}

export function ProfilePage() {
  const t = useT();
  const { user, status, isDemo } = useAuth();
  const { favorites } = useFavorites();
  const { notes } = useNotes();
  const [reviewCount, setReviewCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', trustedContact: '' });
  const [error, setError] = useState(null);
  const toast = useToast();
  const { features } = getConfig();
  const signedIn = features.authentication && status === 'signedIn';

  useEffect(() => { if (user) reviewsService.listMyReviews(user.id).then((r) => setReviewCount(r.length)); }, [user]);

  const save = async (e) => {
    e.preventDefault();
    try {
      await updateProfile(form);
      setEditing(false);
      setError(null);
      toast.show(t('profile.updated'), { icon: 'check', tone: 'accent' });
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <PanelPage title={t('profile.title')}>
      {signedIn ? (
        <section className="profile-section">
          <div className="profile-card">
            <span className="profile-card__avatar">{initials(user.name)}</span>
            <div className="profile-card__text">
              <strong>{user.name}</strong>
              <small>{maskPhone(user.phone)}</small>
              {isDemo && <Badge tone="demo">{t('profile.demoAccount')}</Badge>}
            </div>
          </div>
          <div className="stats">
            <a href="#favorites" className="stat"><strong>{favorites.length}</strong><small>{t('profile.stats.favorites')}</small></a>
            <Link to="/saved" className="stat"><strong>{notes.length}</strong><small>{t('profile.stats.notes')}</small></Link>
            <div className="stat"><strong>{reviewCount}</strong><small>{t('profile.stats.reviews')}</small></div>
          </div>
          {editing ? (
            <form className="form" onSubmit={save}>
              <TextInput label={t('profile.name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus maxLength={60} />
              <TextInput label={t('profile.trustedContact')} hint={t('profile.trustedHint')} value={form.trustedContact} onChange={(e) => setForm({ ...form, trustedContact: e.target.value })} maxLength={80} />
              {error && <p className="field__error">{error}</p>}
              <div className="note__actions">
                <Button variant="ghost" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>
                <Button variant="primary" type="submit">{t('common.save')}</Button>
              </div>
            </form>
          ) : (
            <>
              {user.trustedContact && <Notice tone="accent" icon="users" title={t('profile.trustedContact')}>{user.trustedContact}</Notice>}
              <Button variant="secondary" icon="pencil" block onClick={() => { setForm({ name: user.name, trustedContact: user.trustedContact || '' }); setEditing(true); }}>{t('profile.edit')}</Button>
            </>
          )}
        </section>
      ) : (
        <div className="auth-hero">
          <span className="auth-hero__icon"><Icon name="user" size={28} /></span>
          <h2>{t('profile.accountTitle')}</h2>
          <p>{t('profile.accountText')}</p>
          <div className="auth-hero__buttons">
            <Link to="/login" className="btn btn--primary btn--md btn--block">{t('auth.signIn')}</Link>
            <Link to="/register" className="btn btn--secondary btn--md btn--block">{t('auth.createAccount')}</Link>
          </div>
          <p className="fine-print">{t('profile.guestNote')}</p>
        </div>
      )}

      <section className="profile-section" id="favorites">
        <SectionTitle>{t('profile.favorites')} <span className="count-pill">{favorites.length}</span></SectionTitle>
        <FavoritesList />
      </section>

      <SavedLocations />
      <Settings />

      {signedIn && (
        <Button variant="danger" icon="logout" block onClick={async () => { await signOut(); toast.show(t('auth.signedOut'), { icon: 'logout' }); }}>{t('auth.signOut')}</Button>
      )}

      <AboutLumiere />
    </PanelPage>
  );
}
