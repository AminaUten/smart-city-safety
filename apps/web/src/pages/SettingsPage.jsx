/**
 * Settings: language, theme (moved here from the header), SOS privacy, map filters and about.
 */
import { useState } from 'react';
import { categoryColors } from '@jaryq/design-system';
import {
  useAppState, setThemePreference, setSosShareLocation, MAP_FILTERS, toggleFilter, getConfig, useT,
} from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { Button, SectionTitle } from '../components/ui/primitives.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { LogoMark } from '../components/ui/Logo.jsx';
import { DataSourcesDialog } from '../components/layout/TopBar.jsx';
import { LanguageSelector } from '../components/layout/LanguageSelector.jsx';

function SwitchRow({ icon, iconColor, title, hint, on, onToggle }) {
  return (
    <button type="button" className={`layer-row ${on ? 'is-on' : ''}`} role="switch" aria-checked={on} onClick={onToggle}>
      <span className="layer-row__icon" style={iconColor ? { color: iconColor } : undefined}><Icon name={icon} size={18} /></span>
      <span className="layer-row__text"><strong>{title}</strong>{hint && <small>{hint}</small>}</span>
      <span className="switch" aria-hidden="true"><span /></span>
    </button>
  );
}

export function SettingsPage() {
  const t = useT();
  const pref = useAppState((s) => s.themePreference);
  const visible = useAppState((s) => s.visibleFilters);
  const shareLocation = useAppState((s) => s.sosShareLocation);
  const [about, setAbout] = useState(false);
  const { branding } = getConfig();

  return (
    <PanelPage title={t('settings.title')}>
      <section className="profile-section">
        <SectionTitle>{t('settings.theme')}</SectionTitle>
        <div className="segmented" role="radiogroup" aria-label={t('profile.appearance')}>
          {[['auto', 'clock'], ['light', 'sun'], ['night', 'moon']].map(([id, icon]) => (
            <button key={id} type="button" role="radio" aria-checked={pref === id} className={pref === id ? 'is-active' : ''} onClick={() => setThemePreference(id)}>
              <Icon name={icon} size={15} /> {t(`profile.theme.${id}`)}
            </button>
          ))}
        </div>
        <p className="fine-print">{t(`profile.themeHint.${pref}`)}</p>
      </section>

      <section className="profile-section">
        <SectionTitle>{t('profile.language')}</SectionTitle>
        <LanguageSelector />
      </section>

      <section className="profile-section">
        <SectionTitle>{t('settings.sos')}</SectionTitle>
        <div className="settings-list">
          <SwitchRow icon="locate" title={t('sos.shareLocationSetting')} hint={t('sos.shareLocationHint')}
            on={shareLocation} onToggle={() => setSosShareLocation(!shareLocation)} />
        </div>
      </section>

      <section className="profile-section">
        <SectionTitle>{t('settings.map')}</SectionTitle>
        <div className="settings-list">
          {MAP_FILTERS.map((f) => (
            <SwitchRow key={f.id} icon={f.icon} iconColor={categoryColors[f.colorKey]} title={t(`filters.${f.id}`)} hint={t(`filters.${f.id}Desc`)}
              on={visible.includes(f.id)} onToggle={() => toggleFilter(f.id)} />
          ))}
        </div>
      </section>

      <section className="profile-section">
        <SectionTitle>{t('settings.about')}</SectionTitle>
        <Button variant="secondary" icon="info" block onClick={() => setAbout(true)}>{t('profile.dataSources')}</Button>
        <div className="about-card">
          <div className="about-card__head">
            <span className="about-card__logo"><LogoMark size={30} /></span>
            <h3>{t('profile.about.title')}</h3>
          </div>
          {['p1', 'p2', 'p3', 'p4', 'p5'].map((k) => <p key={k}>{t(`profile.about.${k}`)}</p>)}
          <small>{t('profile.about.version', { version: branding.version })}</small>
        </div>
      </section>
      {about && <DataSourcesDialog onClose={() => setAbout(false)} />}
    </PanelPage>
  );
}
