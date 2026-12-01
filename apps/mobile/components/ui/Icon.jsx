import { createElement } from 'react';
import Svg, { Path, Circle, Rect, Line, Polyline, Polygon, Ellipse, Defs, LinearGradient, Stop } from 'react-native-svg';
import { icons, ICON_VIEWBOX, ICON_STROKE_WIDTH, logoPaths, LOGO_VIEWBOX } from '@jaryq/design-system';

const TAGS = { path: Path, circle: Circle, rect: Rect, line: Line, polyline: Polyline, polygon: Polygon, ellipse: Ellipse };
const ATTR = { 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin', 'fill-rule': 'fillRule' };

/** Same icon data as the web <Icon />, rendered with react-native-svg. */
export function Icon({ name, size = 20, color = '#000', strokeWidth = ICON_STROKE_WIDTH, fill = 'none' }) {
  const nodes = icons[name];
  if (!nodes) return null;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`} fill={fill} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {nodes.map(([tag, attrs], i) => {
        const props = { key: i };
        for (const [k, v] of Object.entries(attrs)) props[ATTR[k] || k] = v;
        return createElement(TAGS[tag], props);
      })}
    </Svg>
  );
}

/** The flame logo — same paths as the web <LogoMark />. */
export function LogoMark({ size = 32, colors }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${LOGO_VIEWBOX} ${LOGO_VIEWBOX}`}>
      <Defs>
        <LinearGradient id="flame" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.flameMid} />
          <Stop offset="1" stopColor={colors.flameOuter} />
        </LinearGradient>
      </Defs>
      <Path d={logoPaths.outer} fill="url(#flame)" />
      <Path d={logoPaths.inner} fill={colors.flameCore} />
    </Svg>
  );
}
