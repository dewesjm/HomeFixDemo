/* One condition shape for every admin condition: a group of items joined by AND (all of) or OR (any of),
   where an item is a clause (one test) or another group, e.g. Type is VT AND (Weld Color is Straw OR
   Weld Color is Light Blue). A clause holds one value; several values are several clauses in an OR group.
   Every comparison ignores case and outer spaces.
   The checker doesn't know where values come from: each place passes a reader that returns a field's
   value (a list for many-valued fields such as attribute codes), or undefined when the field can't be
   read there, in which case no comparison on it matches. What an empty group means is the place's call
   (most places: always; Qualifications: nothing). */

export type ClauseOp = 'is' | 'isNot' | 'contains' | 'notContains' | 'blank' | 'notBlank';

export interface GroupClause {
  field: string;
  op: ClauseOp;
  /* the one value to compare; absent for is blank / is not blank */
  value?: string;
}

export type GroupItem = GroupClause | ConditionGroup;

export interface ConditionGroup {
  op: 'all' | 'any';
  items: GroupItem[];
}

/* a field's value: one text, several (any one can match), or undefined when it can't be read here */
export type FieldValue = string | string[] | undefined;
export type ValueReader = (field: string) => FieldValue;

/* the comparisons in the order the editor lists them */
export const CLAUSE_OPS: { op: ClauseOp; label: string }[] = [
  { op: 'is', label: 'is' },
  { op: 'isNot', label: 'is not' },
  { op: 'contains', label: 'contains' },
  { op: 'notContains', label: 'does not contain' },
  { op: 'blank', label: 'is blank' },
  { op: 'notBlank', label: 'is not blank' },
];

export const opLabel = (op: ClauseOp) => CLAUSE_OPS.find(o => o.op === op)?.label ?? op;

/* is blank / is not blank compare nothing */
export const takesValue = (op: ClauseOp) => op !== 'blank' && op !== 'notBlank';

/* contains / does not contain always take typed text */
export const takesText = (op: ClauseOp) => op === 'contains' || op === 'notContains';

export const isGroup = (t: GroupItem): t is ConditionGroup => 'items' in t;

const norm = (v: string) => v.trim().toLowerCase();

/* whether one clause matches the field's value */
export function clauseMatches(c: GroupClause, value: FieldValue): boolean {
  if (value === undefined) return false;
  const values = (Array.isArray(value) ? value : [value]).map(norm);
  if (c.op === 'blank') return values.every(v => !v);
  if (c.op === 'notBlank') return values.some(v => !!v);
  /* a clause with no value yet never matches */
  if (c.value === undefined) return false;
  const want = norm(c.value);
  if (takesText(c.op)) {
    /* blank text never matches */
    if (!want) return false;
    const hit = values.some(v => v.includes(want));
    return c.op === 'contains' ? hit : !hit;
  }
  const hit = values.some(v => v === want);
  return c.op === 'is' ? hit : !hit;
}

/* whether the group matches; `ifEmpty` is what a group with no items means at this place */
export function groupMatches(g: ConditionGroup, read: ValueReader, ifEmpty = true): boolean {
  if (!g.items.length) return ifEmpty;
  const m = (t: GroupItem): boolean => isGroup(t) ? groupMatches(t, read, ifEmpty) : clauseMatches(t, read(t.field));
  return g.op === 'all' ? g.items.every(m) : g.items.some(m);
}

/* one clause in words, given the field's label and how to show a stored value, e.g. 'Weld Color is Straw',
   'Joint contains "A"', 'Remarks is blank' */
export function clauseWords(c: GroupClause, label: string, valueLabel: (v: string) => string = v => v): string {
  if (!takesValue(c.op)) return `${label} ${opLabel(c.op)}`;
  const v = (c.value ?? '').trim();
  if (takesText(c.op)) return `${label} ${opLabel(c.op)} "${v}"`;
  return `${label} ${opLabel(c.op)} ${v ? valueLabel(v) : '(nothing)'}`;
}

/* e.g. "Type is VT AND (Weld Color is Straw OR Weld Color is Light Blue)"; nested groups of 2+ get parentheses */
export function groupText(g: ConditionGroup, clauseText: (c: GroupClause) => string, nested = false): string {
  const parts = g.items.map(t => isGroup(t) ? groupText(t, clauseText, true) : clauseText(t)).filter(Boolean);
  const s = parts.join(g.op === 'all' ? ' AND ' : ' OR ');
  return nested && parts.length > 1 ? `(${s})` : s;
}

/* every clause, nested groups included */
export function groupClauses(g: ConditionGroup): GroupClause[] {
  return g.items.flatMap(t => isGroup(t) ? groupClauses(t) : [t]);
}

/* whether the group has any clause; groups holding only empty groups count as empty */
export function hasClauses(g: ConditionGroup | undefined): g is ConditionGroup {
  return !!g && g.items.some(t => !isGroup(t) || hasClauses(t));
}

/* nested groups left empty while editing are dropped; the top group is kept even if empty */
export function pruneConditionGroup(g: ConditionGroup): ConditionGroup {
  const items = g.items
    .map(t => isGroup(t) ? pruneConditionGroup(t) : t)
    .filter(t => !isGroup(t) || t.items.length > 0);
  return { op: g.op, items };
}

export function cloneConditionGroup(g: ConditionGroup): ConditionGroup {
  return { op: g.op, items: g.items.map(t => isGroup(t) ? cloneConditionGroup(t) : { ...t }) };
}

/* every clause that compares a value has one */
export function groupComplete(g: ConditionGroup): boolean {
  return g.items.every(t => isGroup(t) ? groupComplete(t) : clauseComplete(t));
}

export function clauseComplete(c: GroupClause): boolean {
  return !takesValue(c.op) || !!c.value?.trim();
}

/* what an editor shows for a condition not set yet; never changed, since every edit returns a new group */
export const NO_CONDITION: ConditionGroup = { op: 'all', items: [] };

/* edits, each returning a new group */

export const newClause = (field: string): GroupClause => ({ field, op: 'is' });

/* a new nested group is the opposite of its parent, since a group of the same kind adds nothing */
export const newNestedGroup = (parent: ConditionGroup, field: string): ConditionGroup =>
  ({ op: parent.op === 'all' ? 'any' : 'all', items: [newClause(field)] });

export const withOp = (g: ConditionGroup, op: 'all' | 'any'): ConditionGroup => ({ ...g, op });

export const withItem = (g: ConditionGroup, i: number, t: GroupItem): ConditionGroup =>
  ({ ...g, items: g.items.map((x, j) => j === i ? t : x) });

export const withoutItem = (g: ConditionGroup, i: number): ConditionGroup =>
  ({ ...g, items: g.items.filter((_, j) => j !== i) });

export const withAdded = (g: ConditionGroup, t: GroupItem): ConditionGroup => ({ ...g, items: [...g.items, t] });

/* a new comparison keeps the value only while it still takes one of the same kind (picked or typed) */
export function clauseWithOp(c: GroupClause, op: ClauseOp, typedField: boolean): GroupClause {
  const kind = (o: ClauseOp) => !takesValue(o) ? 'none' : takesText(o) || typedField ? 'typed' : 'picked';
  return kind(op) === kind(c.op) && takesValue(op) ? { ...c, op } : { field: c.field, op };
}

export const clauseWithValue = (c: GroupClause, value: string): GroupClause => {
  const v = value.trim();
  return v ? { ...c, value: v } : { field: c.field, op: c.op };
};
