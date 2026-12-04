/* Joint conditions (joint-conditions.ts) in plain words, for admin tables, the routing preview and
   attribute code messages. */
import { ConditionCatalogField } from '../catalogs/field-catalog';
import { catalogField } from '../catalogs/field-choices';
import { ConditionGroup, GroupClause, clauseWords, groupText, hasClauses } from './condition-group';
import type { JointType } from '../../data/jobs';

/* one clause as words, e.g. 'N Ind. is 1' or 'Joint contains "A"'; the field comes from `extra` first
   (a routing's own fields), else the catalog. `plainSelf` drops the "This routing: " in front of the
   routing's own fields. */
function describeClause(c: GroupClause, jointType: JointType, extra: ConditionCatalogField[], plainSelf: boolean): string {
  const f = extra.find(x => x.key === c.field) ?? catalogField(c.field, jointType);
  /* its label without a trailing "(once ...)" note; an unknown field shows its stored key */
  let label = f?.label.replace(/ \(once .*\)$/, '') ?? c.field;
  if (plainSelf) label = label.replace(/^This routing: /, '');
  return clauseWords(c, label, v => f?.valueLabel?.(v) ?? v);
}

/* plain words for the Routing table, e.g. "N Ind. is 1 OR Joint Design needs Backing Ring is Yes";
   `extra` is the routing's own fields (stageConditionFields) for reject and Then go to rules; routing
   answers are named from the joint type's routings. No clauses reads "Always". */
export function describeConditions(when: ConditionGroup | undefined, jointType: JointType, extra: ConditionCatalogField[] = [], plainSelf = false): string {
  return hasClauses(when) ? groupText(when, c => describeClause(c, jointType, extra, plainSelf)) : 'Always';
}
