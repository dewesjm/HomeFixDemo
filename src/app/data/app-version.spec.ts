import { CURRENT_VERSION, clearStaleCachesOnVersionChange } from './app-version';
import { STORAGE } from './storage-keys';
import { keepLocalStorage } from '../testing/test-job';

describe('clearStaleCachesOnVersionChange', () => {
  keepLocalStorage();

  it('clears the stale caches once when the stored version differs, then keeps later saves', () => {
    localStorage.setItem(STORAGE.appVersion, 'old');
    localStorage.setItem(STORAGE.signoffTypes, '[]');
    clearStaleCachesOnVersionChange();
    expect(localStorage.getItem(STORAGE.signoffTypes)).toBeNull();
    expect(localStorage.getItem(STORAGE.appVersion)).toBe(CURRENT_VERSION);

    /* an admin change saved after start survives the next check */
    localStorage.setItem(STORAGE.signoffTypes, '[]');
    clearStaleCachesOnVersionChange();
    expect(localStorage.getItem(STORAGE.signoffTypes)).toBe('[]');
  });

  it('treats a browser with no stored version as stale', () => {
    localStorage.removeItem(STORAGE.appVersion);
    localStorage.setItem(STORAGE.workflows, '{}');
    clearStaleCachesOnVersionChange();
    expect(localStorage.getItem(STORAGE.workflows)).toBeNull();
  });
});
