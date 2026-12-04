/* Up / Down buttons on ordered lists: the list with two items swapped. */

/* a new list with the items at i and j swapped; the same list when either is outside it */
export function swapped<T>(list: T[], i: number, j: number): T[] {
  if (i < 0 || j < 0 || i >= list.length || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
