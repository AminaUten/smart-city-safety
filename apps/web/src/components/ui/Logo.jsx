import { useId } from 'react';
import { logoPaths, LOGO_VIEWBOX } from '@jaryq/design-system';
import { getConfig } from '@jaryq/shared';

/** The flame mark — same paths as the mobile <Logo />. */
export function LogoMark({ size = 32 }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox={`0 0 ${LOGO_VIEWBOX} ${LOGO_VIEWBOX}`} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-flame-mid)" />
          <stop offset="1" stopColor="var(--color-flame-outer)" />
        </linearGradient>
      </defs>
      <path d={logoPaths.outer} fill={`url(#${id})`} />
      <path d={logoPaths.inner} fill="var(--color-flame-core)" />
    </svg>
  );
}

export function Logo({ size = 30, showName = true }) {
  const { branding } = getConfig();
  return (
    <span className="logo">
      <span className="logo__badge" style={{ width: size + 8, height: size + 8 }}>
        <LogoMark size={size - 4} />
      </span>
      {showName && <span className="logo__name">{branding.name}</span>}
    </span>
  );
}
