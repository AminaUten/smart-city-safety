/**
 * @jaryq/shared — business logic shared by the web and mobile apps.
 *
 *   config/      runtime configuration (createAppConfig)
 *   constants/   categories, map layers, tile providers, AI quick actions, emergency numbers
 *   data/        JSON demo datasets (real OSM places, streets, demo reviews, assistant answers)
 *   models/      data model shapes and factories
 *   services/    service layer — the only code that talks to storage or the network
 *   stores/      shared observable state + actions
 *   hooks/       React hooks (platform-neutral), incl. useT() for translations
 *   i18n/        Kazakh, Russian and English strings + t()
 *   components/  view models used by both apps' UI components
 *   utils/       geo maths, text search, phone formatting, time
 */
export * from './config/appConfig.js';
export * from './constants/index.js';
export * from './models/index.js';
export * from './utils/index.js';
export * from './stores/index.js';
export * from './hooks/index.js';
export * from './components/viewModels.js';
export * from './init.js';
export * from './i18n/index.js';

export { configureServices, getConfig, getDb } from './services/core/registry.js';
export { createMemoryAdapter, createWebStorageAdapter } from './services/storage/adapters.js';
export { createLocalDb } from './services/storage/localDb.js';
export { ServiceError } from './services/core/http.js';
export * as locationsService from './services/locationsService.js';
export * as geocodingService from './services/geocodingService.js';
export * as routingService from './services/routingService.js';
export * as aiService from './services/aiService.js';
export * as authService from './services/authService.js';
export * as profileService from './services/profileService.js';
export * as favoritesService from './services/favoritesService.js';
export * as notesService from './services/notesService.js';
export * as reviewsService from './services/reviewsService.js';
export * as transitService from './services/transitService.js';
export * as contactsService from './services/contactsService.js';
export * as sosService from './services/sosService.js';
export { datasetMeta } from './services/locationsService.js';
export { describeGeocoder, reverseGeocode } from './services/geocodingService.js';
export { describeRouter } from './services/routingService.js';
export { transitMeta, externalWalkingUrl, externalTransitUrl, busStopsInBounds, getLrtLines, getLrtStations, stopToPlace, nearestStops } from './services/transitService.js';
export { describeAssistant } from './services/aiService.js';
export { describeAuth, getServerInfo } from './services/authService.js';
export { isFinalSosStatus } from './services/sosService.js';
