import { swapped } from './swap-items';

describe('swapped', () => {
  it('swaps two items in a new list', () => {
    const list = ['a', 'b', 'c'];
    expect(swapped(list, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('returns the same list when an index is outside it', () => {
    const list = ['a', 'b'];
    expect(swapped(list, 1, 2)).toBe(list);
    expect(swapped(list, -1, 0)).toBe(list);
  });
});
