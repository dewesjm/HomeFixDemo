/* When a qual condition applies (Admin > Qualifications): a group of clauses joined by AND (all of)
   or OR (any of), where an item can itself be a group, e.g. Type is VT AND (Weld Color is Straw OR
   Weld Color is Light Blue). A clause is Routing Settings's ConditionClause; its field is a
   conditionFields() key (qual-conditions.ts). An empty group matches nothing, so a row with no clauses
   requires nothing. */
import { ConditionGroup, groupMatches } from '../conditions-logic/condition-group';
import { ConditionClause, clauseAsItem } from '../conditions-logic/joint-conditions';

export type WhenClause = ConditionClause;

/* starts on "is" with nothing picked, like a new Routing Settings clause */
export const newWhenClause = (field: string): WhenClause => ({ field, op: 'is', values: [] });

export type WhenTerm = WhenClause | WhenGroup;

export interface WhenGroup {
  op: 'all' | 'any';
  items: WhenTerm[];
}

export const isWhenGroup = (t: WhenTerm): t is WhenGroup => 'items' in t;

/* the When as a condition-group.ts group, checked the same way (any case). Has attribute code reads every
   slot, joined by commas. undefined = the field has no value to test, so no comparison matches, is not
   included. A group with no items matches nothing. */
function asGroup(g: WhenGroup): ConditionGroup {
  return { op: g.op, items: g.items.map(t => isWhenGroup(t) ? asGroup(t) : clauseAsItem(t)) };
}

export function whenMatches(g: WhenGroup, valueOf: (field: string) => string | undefined): boolean {
  const read = (field: string) => {
    const value = valueOf(field);
    return field === 'attributeCodes' && value !== undefined ? value.split(',') : value;
  };
  return groupMatches(asGroup(g), read, false);
}

/* e.g. "Type is VT AND (Weld Color is Straw OR Weld Color is Light Blue)"; nested groups of 2+ get parentheses */
export function whenText(g: WhenGroup, clauseText: (c: WhenClause) => string, nested = false): string {
  const parts = g.items.map(t => isWhenGroup(t) ? whenText(t, clauseText, true) : clauseText(t)).filter(Boolean);
  const s = parts.join(g.op === 'all' ? ' AND ' : ' OR ');
  return nested && parts.length > 1 ? `(${s})` : s;
}

/* nested groups left empty while editing are dropped; the top group is kept even if empty */
export function pruneWhen(g: WhenGroup): WhenGroup {
  const items = g.items
    .map(t => isWhenGroup(t) ? pruneWhen(t) : t)
    .filter(t => !isWhenGroup(t) || t.items.length > 0);
  return { op: g.op, items };
}

export function cloneWhen(g: WhenGroup): WhenGroup {
  return { op: g.op, items: g.items.map(t => isWhenGroup(t) ? cloneWhen(t) : { ...t, values: [...t.values] }) };
}

/* every clause has a value to compare */
export function whenComplete(g: WhenGroup): boolean {
  return g.items.every(t => isWhenGroup(t) ? whenComplete(t) : t.values.length > 0);
}
