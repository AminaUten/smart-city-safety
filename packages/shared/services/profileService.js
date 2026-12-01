/**
 * User profile — first/last name and phone live on the Lumière API (PATCH /me).
 * Kept as a separate module for backwards compatibility; the logic is in authService.
 */
export { updateProfile, changePassword, deleteAccount } from './authService.js';
