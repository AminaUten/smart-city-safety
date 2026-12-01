/** Google Maps (Android) dark style used by the night theme. iOS uses userInterfaceStyle="dark". */
export const androidNightStyle = [
  { elementType: 'geometry', stylers: [{ color: '#16212f' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a9aae' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0e1621' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#253446' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#34475d' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0b121b' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#1b2838' }] },
];

/** Hide Google's own POIs in the day theme so the app's markers stand out. */
export const androidDayStyle = [{ featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] }];
