import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { layout } from '@jaryq/design-system';
import { useAssistant, selectPlace, useT } from '@jaryq/shared';
import { SafetyMap } from '../components/map/SafetyMap.jsx';
import { MapControls, FilterBar } from '../components/map/MapControls.jsx';
import { PlaceSearch } from '../components/search/PlaceSearch.jsx';
import { NavTabs, BottomNav } from '../components/layout/Navigation.jsx';
import { TopBar, DemoBadge, ThemeButton, AvatarButton } from '../components/layout/TopBar.jsx';
import { FlameButton, AssistantPanel } from '../components/assistant/Assistant.jsx';
import { Logo, LogoMark } from '../components/ui/Logo.jsx';
import { useIsCompact } from '../hooks/useMediaQuery.js';

const SNAP = { peek: 0.3, half: 0.55, full: 0.9 };

/** Lets panel pages control the layout, e.g. "View on map" collapses the mobile sheet. */
const LayoutContext = createContext({ showMap: () => {}, compact: false });
export const useLayout = () => useContext(LayoutContext);

/** Bottom sheet for compact screens: tap the handle to cycle, or drag it. */
function useSheet(pathname, compact) {
  const [snap, setSnap] = useState('peek');
  const [dragPx, setDragPx] = useState(null);
  const start = useRef(null);

  useEffect(() => {
    if (compact) setSnap(pathname === '/' ? 'peek' : 'half');
  }, [pathname, compact]);

  const avail = () => window.innerHeight - layout.bottomNavHeight;
  const handlers = {
    onPointerDown: (e) => {
      start.current = { y: e.clientY, h: SNAP[snap] * avail(), moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      if (!start.current) return;
      const dy = start.current.y - e.clientY;
      if (Math.abs(dy) > 4) start.current.moved = true;
      if (start.current.moved) setDragPx(Math.max(120, Math.min(avail() * 0.94, start.current.h + dy)));
    },
    onPointerUp: () => {
      if (!start.current) return;
      if (!start.current.moved) {
        setSnap((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'));
      } else if (dragPx != null) {
        const frac = dragPx / avail();
        const nearest = Object.entries(SNAP).reduce((a, b) => (Math.abs(b[1] - frac) < Math.abs(a[1] - frac) ? b : a))[0];
        setSnap(nearest);
      }
      start.current = null;
      setDragPx(null);
    },
  };
  const heightPx = dragPx ?? SNAP[snap] * (typeof window !== 'undefined' ? avail() : 600);
  return { snap, setSnap, heightPx, dragging: dragPx != null, handlers };
}

export function MapLayout() {
  const t = useT();
  const compact = useIsCompact();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [map, setMap] = useState(null);
  const { open: assistantOpen } = useAssistant();
  const sheet = useSheet(pathname, compact);

  const padding = useMemo(
    () => (compact
      ? { left: 0, right: 0, top: 130, bottom: sheet.heightPx + layout.bottomNavHeight }
      : { left: layout.panelWidth + 32, right: 76, top: 70, bottom: 16 }),
    [compact, sheet.heightPx],
  );

  useEffect(() => { map?.invalidateSize(); }, [map, compact]);

  // Select first so live geocoder results (not in the bundled catalogue) are remembered before the details page loads.
  const onSearchSelect = (place) => {
    selectPlace(place);
    navigate(`/place/${encodeURIComponent(place.id)}`);
  };

  const layoutApi = useMemo(() => ({ compact, showMap: () => compact && sheet.setSnap('peek') }), [compact, sheet]);

  return (
    <LayoutContext.Provider value={layoutApi}>
      <div
        className={`shell ${compact ? 'shell--compact' : 'shell--wide'} ${assistantOpen ? 'assistant-open' : ''} ${compact && sheet.snap === 'full' ? 'sheet-full' : ''}`}
        style={compact ? { '--sheet-h': `${sheet.heightPx}px` } : undefined}
      >
        <SafetyMap onReady={setMap} padding={padding} />

        {compact ? (
          <>
            <div className="compact-top">
              <span className="compact-top__logo"><LogoMark size={26} /></span>
              <PlaceSearch onSelect={onSearchSelect} placeholder={t('search.placeholderShort')} />
              <AvatarButton />
            </div>
            <FilterBar className="filter-bar--compact" />
            <div className="compact-tools">
              <ThemeButton />
            </div>
            <aside className={`sheet sheet--${sheet.snap} ${sheet.dragging ? 'is-dragging' : ''}`} style={{ height: sheet.heightPx }} aria-label={t('map.panel')}>
              <div className="sheet__handle" {...sheet.handlers} role="button" tabIndex={0} aria-label={t('map.resizePanel')}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') sheet.setSnap((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek')); }}>
                <span />
              </div>
              <div className="sheet__content"><Outlet /></div>
            </aside>
            <BottomNav />
          </>
        ) : (
          <>
            <div className="side">
              <div className="search-card">
                <Logo size={28} />
                <PlaceSearch onSelect={onSearchSelect} placeholder={t('search.placeholder')} />
              </div>
              <aside className="panel" aria-label={t('map.panel')}>
                <NavTabs />
                <div className="panel__content"><Outlet /></div>
              </aside>
            </div>
            <FilterBar className="filter-bar--wide" />
            <TopBar />
          </>
        )}

        <MapControls map={map} />
        <DemoBadge />
        <AssistantPanel />
        <FlameButton />
      </div>
    </LayoutContext.Provider>
  );
}
