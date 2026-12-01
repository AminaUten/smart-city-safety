import { useEffect, useId, useRef, useState } from 'react';
import { useSearch, searchSummary, placeCardModel, useAppState, describeGeocoder, useT, maybeT } from '@jaryq/shared';
import { Icon } from '../ui/Icon.jsx';
import { Badge, CategoryIcon, Spinner } from '../ui/primitives.jsx';

/**
 * Search input with live suggestions (restricted to Astana).
 * `extraOptions` are shown above results when the field is focused (e.g. "Current location").
 */
export function PlaceSearch({ placeholder, onSelect, extraOptions = [], autoFocus, variant = 'hero', initialQuery = '', ariaLabel }) {
  const t = useT();
  const search = useSearch();
  placeholder = placeholder || t('search.placeholder');
  const location = useAppState((s) => s.location);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const listId = useId();
  const geocoder = describeGeocoder();

  useEffect(() => { if (initialQuery) search.setQuery(initialQuery); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    const onDoc = (e) => { if (!wrapRef.current?.contains(e.target)) setFocused(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  useEffect(() => setActive(-1), [search.results]);

  const showExtras = focused && search.query.trim().length < 2 && extraOptions.length > 0;
  const showResults = focused && search.query.trim().length >= 2;
  const items = showExtras ? extraOptions : showResults ? search.results : [];

  const choose = (item) => {
    if (!item) return;
    if (item.onSelect) item.onSelect();
    else onSelect?.(item);
    search.clear();
    setFocused(false);
    inputRef.current?.blur();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(-1, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(items[active >= 0 ? active : 0]); }
    else if (e.key === 'Escape') { setFocused(false); inputRef.current?.blur(); }
  };

  return (
    <div className={`place-search place-search--${variant} ${focused && (showExtras || showResults) ? 'is-open' : ''}`} ref={wrapRef}>
      <div className="place-search__field">
        <Icon name="search" size={19} className="place-search__icon" />
        <input
          ref={inputRef}
          value={search.query}
          onChange={(e) => search.setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-label={ariaLabel || placeholder}
          role="combobox"
          aria-expanded={showExtras || showResults}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
        />
        {search.status === 'loading' && <Spinner size={16} />}
        {search.query && (
          <button type="button" className="place-search__clear" onClick={() => { search.clear(); inputRef.current?.focus(); }} aria-label={t('search.clear')}>
            <Icon name="close" size={16} />
          </button>
        )}
      </div>

      {(showExtras || showResults) && (
        <div className="place-search__dropdown">
          {showResults && (
            <div className="place-search__summary">
              <span>{searchSummary(search)}</span>
              <span className="place-search__provider">{t(geocoder.labelKey)}</span>
            </div>
          )}
          {showResults && search.liveError && <div className="place-search__warning"><Icon name="info" size={14} />{maybeT(search.liveError)}</div>}
          {showResults && search.status === 'error' && <div className="place-search__warning is-error"><Icon name="alert" size={14} />{maybeT(search.error)}</div>}
          <ul id={listId} role="listbox" className="place-search__list">
            {items.map((item, i) => {
              if (showExtras) {
                return (
                  <li key={item.key} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={`search-option ${i === active ? 'is-active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(item)}>
                    <span className="search-option__icon search-option__icon--extra"><Icon name={item.icon} size={18} /></span>
                    <span className="search-option__text"><strong>{item.label}</strong>{item.sublabel && <small>{item.sublabel}</small>}</span>
                  </li>
                );
              }
              const m = placeCardModel(item, { from: location });
              return (
                <li key={item.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={`search-option ${i === active ? 'is-active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(item)} onMouseEnter={() => setActive(i)}>
                  <CategoryIcon category={item.category} size={36} />
                  <span className="search-option__text">
                    <strong>{m.title}</strong>
                    <small>{m.categoryLabel}{m.address ? ` · ${m.address}` : ''}</small>
                  </span>
                  <span className="search-option__meta">
                    <Badge tone={m.isLiveResult ? 'info' : 'demo'}>{m.isLiveResult ? t('common.live') : t('common.demo')}</Badge>
                    {m.distanceLabel && <small>{m.distanceLabel}</small>}
                  </span>
                </li>
              );
            })}
          </ul>
          {showResults && search.status === 'success' && search.count === 0 && (
            <div className="place-search__empty">{t('search.noneHint', { query: search.query })}</div>
          )}
        </div>
      )}
    </div>
  );
}
