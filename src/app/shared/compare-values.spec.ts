import { compareValues } from './compare-values';

describe('compareValues (every table sort)', () => {
  const sorted = (values: unknown[]) => [...values].sort(compareValues);

  it('ignores case', () => {
    expect(sorted(['Zeta', 'alpha', 'Beta'])).toEqual(['alpha', 'Beta', 'Zeta']);
    expect(compareValues('ABC', 'abc')).toBe(0);
  });

  it('puts numbers in number order, as numbers or inside text', () => {
    expect(sorted([100, 9, 20])).toEqual([9, 20, 100]);
    expect(sorted(['100', '9', '20'])).toEqual(['9', '20', '100']);
    expect(sorted(['J-10', 'J-9', 'J-1'])).toEqual(['J-1', 'J-9', 'J-10']);
  });

  it('keeps ISO dates in date order and puts blanks first', () => {
    expect(sorted(['2026-12-05', '2026-11-30', '2025-12-31'])).toEqual(['2025-12-31', '2026-11-30', '2026-12-05']);
    expect(sorted(['b', null, 'a'])).toEqual([null, 'a', 'b']);
    expect(compareValues(undefined, 'a')).toBeLessThan(0);
  });
});
