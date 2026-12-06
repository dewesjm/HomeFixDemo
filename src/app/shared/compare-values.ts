/* How every table sorts two cell values: ignoring case, with numbers in number order
   ("alpha" before "Zeta", "9" before "10", "Row 9" before "Row 10"). Blank (null/undefined) comes first. */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function compareValues(a: unknown, b: unknown): number {
  if (a == null || b == null) return a == null ? (b == null ? 0 : -1) : 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a), String(b));
}
