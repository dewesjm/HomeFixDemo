import { bannerFor, clearBanner, isLongBanner, loadBanner, saveBanner, BannerData } from './banner';
import { STORAGE } from './storage-keys';

describe('banner data', () => {
  const on = (over: Partial<BannerData> = {}): BannerData =>
    ({ message: 'Records locked at 6 PM', type: 'warning', enabled: true, pages: ['all'], ...over });

  beforeEach(() => localStorage.removeItem(STORAGE.banner));
  afterEach(() => localStorage.removeItem(STORAGE.banner));

  it('nothing saved: an empty, switched-off banner for all pages', () => {
    expect(loadBanner()).toEqual({ message: '', type: 'info', enabled: false, pages: ['all'] });
    expect(bannerFor('pipe-welding')).toBeNull();
  });

  it('saves and loads back; Clear goes back to the empty banner', () => {
    saveBanner(on({ pages: ['weld-planning'] }));
    expect(loadBanner()).toEqual(on({ pages: ['weld-planning'] }));
    clearBanner();
    expect(loadBanner().enabled).toBeFalse();
    expect(loadBanner().message).toBe('');
  });

  it('shows on every page when for All pages, only on its pages otherwise', () => {
    saveBanner(on());
    expect(bannerFor('pipe-welding')?.message).toBe('Records locked at 6 PM');
    expect(bannerFor('weld-planning')).not.toBeNull();
    saveBanner(on({ pages: ['pipe-welding'] }));
    expect(bannerFor('pipe-welding')).not.toBeNull();
    expect(bannerFor('weld-planning')).toBeNull();
  });

  it('switched off or with no message it shows nowhere', () => {
    saveBanner(on({ enabled: false }));
    expect(bannerFor('pipe-welding')).toBeNull();
    saveBanner(on({ message: '' }));
    expect(bannerFor('pipe-welding')).toBeNull();
  });

  it('a banner saved for Advanced Search shows on Pipe Welding, listed once', () => {
    localStorage.setItem(STORAGE.banner, JSON.stringify(on({ pages: ['advanced-search', 'pipe-welding'] as never })));
    expect(loadBanner().pages).toEqual(['pipe-welding']);
    expect(bannerFor('pipe-welding')).not.toBeNull();
  });

  it('missing fields take the defaults; unreadable storage gives the empty banner', () => {
    localStorage.setItem(STORAGE.banner, JSON.stringify({ message: 'Hi', enabled: true }));
    expect(loadBanner()).toEqual({ message: 'Hi', type: 'info', enabled: true, pages: ['all'] });
    localStorage.setItem(STORAGE.banner, '{not json');
    expect(loadBanner().enabled).toBeFalse();
  });

  it('long means more than 60 characters, not counting outer spaces', () => {
    expect(isLongBanner('x'.repeat(60))).toBeFalse();
    expect(isLongBanner('x'.repeat(61))).toBeTrue();
    expect(isLongBanner('   ' + 'x'.repeat(60) + '   ')).toBeFalse();
  });
});
