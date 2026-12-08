import { includedWhenFieldKeys, includedWhenReaders, readsIncludedWhen } from './included-when-reads';

describe('included when reads', () => {
  afterEach(() => localStorage.clear());

  it('finds the starting rules that read Fit and Fit-Up Insp answers', () => {
    expect(includedWhenReaders('pipe', 'fit', 'deferTack').map(t => t.id)).toEqual(['tack', 'deferred-tack']);
    expect(includedWhenReaders('pipe', 'nqc-fitup-insp', 'releaseToWelding').map(t => t.id)).toEqual(['fitup-release']);
    expect(includedWhenFieldKeys({ id: 'fitup-insp', jointType: 'pipe' })).toEqual(['releaseToWelding']);
  });

  it('counts only fields a rule reads', () => {
    expect(readsIncludedWhen({ id: 'fit', jointType: 'pipe' }, 'deferTack')).toBeTrue();
    expect(readsIncludedWhen({ id: 'fit', jointType: 'pipe' }, 'consumableInsertType')).toBeFalse();
    expect(readsIncludedWhen({ id: 'tack', jointType: 'pipe' }, 'deferTack')).toBeFalse();
  });
});
