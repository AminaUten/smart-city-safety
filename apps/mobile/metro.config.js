// Expo's default Metro config detects the npm workspace automatically,
// so packages/shared and packages/design-system resolve from the monorepo root.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
