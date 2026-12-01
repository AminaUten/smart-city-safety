import { createElement } from 'react';
import { icons, ICON_VIEWBOX, ICON_STROKE_WIDTH } from '@jaryq/design-system';

const ATTR_MAP = { 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin', 'fill-rule': 'fillRule', 'clip-rule': 'clipRule' };

/** Renders an icon from the shared icon set (same data as mobile). */
export function Icon({ name, size = 20, color = 'currentColor', strokeWidth = ICON_STROKE_WIDTH, className, style, title }) {
  const nodes = icons[name];
  if (!nodes) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flexShrink: 0, ...style }}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {nodes.map(([tag, attrs], i) => {
        const props = { key: i };
        for (const [k, v] of Object.entries(attrs)) props[ATTR_MAP[k] || k] = v;
        return createElement(tag, props);
      })}
    </svg>
  );
}

/** SVG markup string for an icon — used inside Leaflet divIcons (map markers). */
export function iconSvgString(name, { size = 16, color = '#fff', strokeWidth = 2.25 } = {}) {
  const nodes = icons[name] || icons.pin;
  const inner = nodes
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}
