/* The saved-data version. On app start, before any page reads a stored table, a stored version different from
   this one clears the caches listed in clearStaleCaches() (storage-keys.ts), so they are rebuilt from the seeds. */
import { STORAGE, clearStaleCaches } from './storage-keys';

// IMPORTANT: Bump this version whenever you change stage definitions, field names,
// or any data model that is persisted in localStorage. The app auto-clears stale
// caches when this version changes.
export const CURRENT_VERSION = '2.10.93';

/* run once at app start (app.config.ts) */
export function clearStaleCachesOnVersionChange() {
  if (localStorage.getItem(STORAGE.appVersion) === CURRENT_VERSION) return;
  clearStaleCaches();
  localStorage.setItem(STORAGE.appVersion, CURRENT_VERSION);
}
