import { LANGUAGES, setLanguage, useAppState, useT } from '@jaryq/shared';

/** Kazakh / Russian / English switcher. The choice is saved and applied everywhere instantly. */
export function LanguageSelector() {
  const t = useT();
  const current = useAppState((s) => s.language);
  return (
    <div className="segmented segmented--lang" role="radiogroup" aria-label={t('profile.language')}>
      {LANGUAGES.map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={current === l.id} lang={l.id}
          className={current === l.id ? 'is-active' : ''} onClick={() => setLanguage(l.id)}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
