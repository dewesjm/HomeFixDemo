/* Joint conditions (joint-conditions.ts) in plain words, for admin tables, the routing preview and
   attribute code messages. */
import { ConditionCatalogField } from '../catalogs/field-catalog';
import { catalogField } from '../catalogs/field-choices';
import { ConditionClause, ConditionRule } from './joint-conditions';
import type { JointType } from '../../data/jobs';

/* one clause as words, e.g. 'N Ind. is 1 or 2' or 'Joint contains "A"' */
function describeClause(c: ConditionClause, jointType: JointType, extra: ConditionCatalogField[]): string {
  /* the clause's field: from `extra` first (a routing's own fields), else the catalog */
  const f = extra.find(x => x.key === c.field) ?? catalogField(c.field, jointType);
  /* its label without a trailing "(once ...)" note; an unknown field shows its stored key */
  const label = f?.label.replace(/ \(once .*\)$/, '') ?? c.field;
  /* contains: the one typed text, in quotes */
  if (c.op === 'contains') return `${label} contains "${(c.values[0] ?? '').trim()}"`;
  /* is / is not: the picked values by their labels, joined with "or"; none picked shows "(nothing)" */
  const vals = c.values.length ? c.values.map(v => f?.valueLabel?.(v) ?? v).join(' or ') : '(nothing)';
  return `${label} ${c.op === 'isNot' ? 'is not' : 'is'} ${vals}`;
}

/* each clause in plain words, e.g. "Type is PT" (the rejected routing's own fields lose their "This routing: ") */
export function describeClauses(rule: ConditionRule, jointType: JointType, extra: ConditionCatalogField[] = []): string[] {
  return rule.map(c => describeClause(c, jointType, extra).replace(/^This routing: /, ''));
}

/* plain words for the Routing table, e.g. "N Ind. is 1 or 2; or Joint Design needs Backing Ring is Yes";
   `extra` is the routing's own fields (stageConditionFields) for reject rules; routing answers are named
   from the joint type's routings. Clauses join with "and", rules with "; or"; no rules, or a rule with
   no clauses, reads "Always". */
export function describeConditions(rules: ConditionRule[] | undefined, jointType: JointType, extra: ConditionCatalogField[] = []): string {
  if (!rules?.length) return 'Always';
  return rules.map(rule => rule.length ? rule.map(c => describeClause(c, jointType, extra)).join(' and ') : 'Always').join('; or ');
}
