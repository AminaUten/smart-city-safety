/**
 * Leaflet divIcons for every marker style. Sizes and zoom thresholds come from
 * packages/design-system markerRecipe; the mobile app draws the same styles natively.
 *
 *   poi       → coloured dot when zoomed out, round icon badge when zoomed in
 *   landmark  → rounded-square badge, plus a name label from landmarkLabelZoom
 *   lrt       → square tram badge (transit style)
 *   bus       → tiny dot from busStopZoom, small bus badge from busIconZoom
 */
import L from 'leaflet';
import { categoryColors, markerRecipe } from '@jaryq/design-system';
import { getCategory } from '@jaryq/shared';
import { iconSvgString } from '../ui/Icon.jsx';

const cache = new Map();
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colorOf = (category) => categoryColors[getCategory(category).colorKey] || categoryColors.default;

function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** Point of interest (police, hospital, pharmacy, safe spot): dot or icon depending on zoom. */
export function poiIcon(category, { detailed, selected }) {
  if (!detailed && !selected) {
    const s = markerRecipe.dotSize;
    return cached(`dot:${category}`, () => L.divIcon({
      className: 'map-marker-wrap',
      html: `<div class="map-dot" style="--marker-color:${colorOf(category)}"></div>`,
      iconSize: [s, s],
      iconAnchor: [s / 2, s / 2],
    }));
  }
  const size = selected ? markerRecipe.selectedSize : markerRecipe.size;
  const iconSize = selected ? markerRecipe.selectedIconSize : markerRecipe.iconSize;
  return cached(`poi:${category}:${selected}`, () => L.divIcon({
    className: 'map-marker-wrap',
    html: `<div class="map-marker${selected ? ' is-selected' : ''}" style="--marker-color:${colorOf(category)}">${iconSvgString(getCategory(category).icon, { size: iconSize })}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  }));
}

/** Landmarks are always shown and visually distinct: square badge + label pill. */
export function landmarkIcon(place, { showLabel, selected }) {
  const cat = getCategory(place.category);
  const isStreet = place.category === 'street';
  return cached(`lm:${place.id}:${showLabel}:${selected}`, () => L.divIcon({
    className: 'map-marker-wrap',
    html: `<div class="landmark-marker${selected ? ' is-selected' : ''}${isStreet ? ' is-street' : ''}" style="--marker-color:${colorOf(place.category)}">
        <span class="landmark-marker__badge">${iconSvgString(cat.icon, { size: isStreet ? 13 : 16 })}</span>
        ${showLabel ? `<span class="landmark-marker__label">${esc(place.name)}</span>` : ''}
      </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  }));
}

/** LRT stations and railway/bus stations. */
export function stationIcon(place, { showLabel, selected }) {
  const cat = getCategory(place.category);
  return cached(`st:${place.id}:${showLabel}:${selected}`, () => L.divIcon({
    className: 'map-marker-wrap',
    html: `<div class="station-marker${selected ? ' is-selected' : ''}" style="--marker-color:${colorOf(place.category)}">
        <span class="station-marker__badge">${iconSvgString(cat.icon, { size: 14 })}</span>
        ${showLabel ? `<span class="station-marker__label">${esc(place.name)}</span>` : ''}
      </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  }));
}

export function busStopIcon({ detailed, selected }) {
  if (!detailed && !selected) {
    return cached('bus:dot', () => L.divIcon({ className: 'map-marker-wrap', html: '<div class="bus-dot"></div>', iconSize: [9, 9], iconAnchor: [4.5, 4.5] }));
  }
  return cached(`bus:icon:${selected}`, () => L.divIcon({
    className: 'map-marker-wrap',
    html: `<div class="bus-marker${selected ? ' is-selected' : ''}">${iconSvgString('bus', { size: 12 })}</div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  }));
}

export function userLocationIcon(isDemo) {
  return cached(`user:${isDemo}`, () => L.divIcon({
    className: 'map-marker-wrap',
    html: `<div class="user-dot${isDemo ? ' is-demo' : ''}"><span></span></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  }));
}

export const destinationIcon = L.divIcon({
  className: 'map-marker-wrap',
  html: `<div class="dest-pin">${iconSvgString('flag', { size: 16 })}</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

export const originIcon = L.divIcon({
  className: 'map-marker-wrap',
  html: '<div class="origin-dot"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

export function transferStopIcon(mode) {
  return cached(`transfer:${mode}`, () => L.divIcon({
    className: 'map-marker-wrap',
    html: `<div class="transfer-stop" style="--marker-color:${categoryColors[mode] || categoryColors.lrt}">${iconSvgString(mode === 'lrt' ? 'tram' : 'bus', { size: 12 })}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  }));
}
