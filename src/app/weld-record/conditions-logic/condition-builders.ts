/* Short ways to write condition groups (condition-group.ts) in starting rows and tests, e.g.
   all(is('nInd', '1', '2'), is('jdRing', 'Yes')) = N Ind. is 1 OR 2, AND Joint Design needs Backing Ring is Yes.
   A blank value means blank: is(f, '') = "f is blank", isNot(f, '') = "f is not blank". */
import { ConditionGroup, GroupClause, GroupItem, isGroup } from './condition-group';

const one = (field: string, op: 'is' | 'isNot', value: string): GroupClause =>
  value ? { field, op, value } : { field, op: op === 'is' ? 'blank' : 'notBlank' };

/* the field is any of the values: one clause, or an OR group of one clause per value */
export function is(field: string, ...values: string[]): GroupItem {
  const items = values.map(v => one(field, 'is', v));
  return items.length === 1 ? items[0] : { op: 'any', items };
}

/* the field is none of the values: one clause, or an AND group of one clause per value */
export function isNot(field: string, ...values: string[]): GroupItem {
  const items = values.map(v => one(field, 'isNot', v));
  return items.length === 1 ? items[0] : { op: 'all', items };
}

export const contains = (field: string, value: string): GroupClause => ({ field, op: 'contains', value });

/* a group of the given kind; a nested group of the same kind (or of one item) is merged into it, and a
   group of just one nested group is that group, since neither adds anything */
function group(op: 'all' | 'any', items: GroupItem[]): ConditionGroup {
  const flat = items.flatMap(t => isGroup(t) && (t.op === op || t.items.length === 1) ? t.items : [t]);
  return flat.length === 1 && isGroup(flat[0]) ? flat[0] : { op, items: flat };
}

export const all = (...items: GroupItem[]): ConditionGroup => group('all', items);
export const any = (...items: GroupItem[]): ConditionGroup => group('any', items);

/* the group with every clause passed through `fn` (e.g. to point it at another routing's field) */
export function mapClauses(g: ConditionGroup, fn: (c: GroupClause) => GroupClause): ConditionGroup {
  return { op: g.op, items: g.items.map(t => isGroup(t) ? mapClauses(t, fn) : fn(t)) };
}

/* the group without the clauses `drop` picks; nested groups left empty go too */
export function withoutClauses(g: ConditionGroup, drop: (c: GroupClause) => boolean): ConditionGroup {
  const items = g.items
    .map(t => isGroup(t) ? withoutClauses(t, drop) : t)
    .filter(t => isGroup(t) ? t.items.length > 0 : !drop(t));
  return { op: g.op, items };
}
