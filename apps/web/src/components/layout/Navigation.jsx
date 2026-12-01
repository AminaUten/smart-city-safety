import { NavLink } from 'react-router-dom';
import { NAV_ITEMS, useFavorites, useT } from '@jaryq/shared';
import { Icon } from '../ui/Icon.jsx';

function NavItems({ className }) {
  const t = useT();
  const { favorites } = useFavorites();
  return NAV_ITEMS.map((item) => (
    <NavLink
      key={item.id}
      to={item.webPath}
      end={item.webPath === '/'}
      className={({ isActive }) => `${className} ${isActive ? 'is-active' : ''}`}
    >
      <span className="nav-icon">
        <Icon name={item.icon} size={20} />
        {item.id === 'saved' && favorites.length > 0 && <span className="nav-count">{favorites.length}</span>}
      </span>
      <span>{t(`nav.${item.id}`)}</span>
    </NavLink>
  ));
}

/** Desktop: segmented tabs at the top of the side panel. */
export function NavTabs() {
  const t = useT();
  return (
    <nav className="nav-tabs" aria-label={t('nav.explore')}>
      <NavItems className="nav-tab" />
    </nav>
  );
}

/** Compact screens: fixed bottom navigation, like the mobile app's tab bar. */
export function BottomNav() {
  const t = useT();
  return (
    <nav className="bottom-nav" aria-label={t('nav.explore')}>
      <NavItems className="bottom-nav__item" />
    </nav>
  );
}
