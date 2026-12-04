/* Form conditions: the nested AND/OR condition behind Signoff Type Forms (when a field is shown, disabled
   or required) and Additional Signoffs. Used by the field catalog, per-step activations, and the stage
   renderer. Routing Settings and the other admin tables use joint-conditions.ts instead.
   A condition is a group of terms; each term is a clause (one test) or another group. Evaluating it
   needs a ConditionContext, which the caller builds to say where each source's values come from. The
   comparing itself is condition-group.ts's. */
import { ConditionGroup, GroupClause, GroupItem, ValueReader, groupMatches } from './condition-group';

/* A single condition clause. For "one of" several values within one clause, use anyOf.
   With equals the value must match (any case); with anyOf it must be one of them; with neither, any
   non-blank value passes. */
export type FormConditionClause =
  /* A field in this step's inputs, e.g. hasProbationary === 'yes' */
  | { source: 'field'; key: string; equals?: string; anyOf?: string[] }
  /* A property on the Job (joint details), e.g. nInd === '1' or materialType1 === 'Titanium' */
  | { source: 'jointDetail'; key: string; equals?: string; anyOf?: string[] }
  /* The stage's id matches a regex, e.g. matches: '^root-weld$' for root weld only */
  | { source: 'stepId'; matches: string }
  /* A stage-level boolean flag, serialized as 'yes'/''; e.g. engineeringEntry */
  | { source: 'stageProperty'; key: string; equals?: string; anyOf?: string[] }
  /* A field in a prior step's inputs, e.g. consumableInsertOnly on root-weld */
  | { source: 'priorStep'; stepId: string; fieldKey: string; equals?: string; anyOf?: string[] };

/* A group of clauses and nested groups: every one must pass (all, AND) or at least one (any, OR),
   e.g. Type is VT and (Weld Color is Straw or Weld Color is Light Blue). An empty group = always. */
export type FieldCondition = { all: ConditionTerm[] } | { any: ConditionTerm[] };
export type ConditionTerm = FormConditionClause | FieldCondition;

/* a group has no `source`; a clause always does */
export const isConditionGroup = (t: ConditionTerm): t is FieldCondition => !('source' in t);

/* whether a group is any (OR) or all (AND) */
export const conditionOp = (c: FieldCondition): 'all' | 'any' => 'any' in c ? 'any' : 'all';

/* a group's terms, whichever kind it is */
export const conditionTerms = (c: FieldCondition): ConditionTerm[] => 'any' in c ? c.any : c.all;

/* builds a group of the given kind (the admin editor uses it when AND/OR is switched) */
export const conditionGroup = (op: 'all' | 'any', terms: ConditionTerm[]): FieldCondition =>
  op === 'any' ? { any: terms } : { all: terms };

/* whether a condition has any clause (an empty one means always). Groups holding only empty groups
   count as empty. */
export function hasClauses(c: FieldCondition | undefined): c is FieldCondition {
  return !!c && conditionTerms(c).some(t => !isConditionGroup(t) || hasClauses(t));
}

/* every clause in the condition, nested groups included */
export function conditionClauses(c: FieldCondition): FormConditionClause[] {
  return conditionTerms(c).flatMap(t => isConditionGroup(t) ? conditionClauses(t) : [t]);
}

/* what the caller supplies so a condition can read values; one function per clause source */
export interface ConditionContext {
  /* the step being shown, for stepId clauses */
  stageId: string;
  /* this step's current field values, for field clauses */
  inputs: Record<string, string>;
  /* returns the value of a Job property as a string; boolean flags return 'yes' or '' */
  jointDetail: (key: string) => string;
  /* returns 'yes' or '' for boolean stage flags (engineeringEntry, etc.) */
  stageProperty: (key: string) => string;
  /* returns a prior step's recorded input value, or '' if the step or field is absent */
  priorInput: (stepId: string, fieldKey: string) => string;
}

/* a clause as a condition-group.ts item. Its field key says where the value comes from, read by
   formReader: 'field:<key>', 'jointDetail:<key>', 'stageProperty:<key>', 'priorStep:<step id>:<key>', and
   'stepId:<pattern>' ('yes' when the step's id matches the pattern). equals = is; anyOf = an OR group of
   is (nothing listed never matches); neither = is not blank. */
function clauseAsItem(clause: FormConditionClause): GroupItem {
  let field: string;
  if (clause.source === 'stepId') return { field: `stepId:${clause.matches}`, op: 'notBlank' };
  if (clause.source === 'priorStep') field = `priorStep:${clause.stepId}:${clause.fieldKey}`;
  else field = `${clause.source}:${clause.key}`;
  if (clause.equals !== undefined) return { field, op: 'is', value: clause.equals };
  if (clause.anyOf !== undefined) {
    const items: GroupClause[] = clause.anyOf.map(value => ({ field, op: 'is', value }));
    return items.length ? { op: 'any', items } : { field, op: 'is' };
  }
  return { field, op: 'notBlank' };
}

function asGroup(condition: FieldCondition): ConditionGroup {
  return { op: conditionOp(condition), items: conditionTerms(condition).map(t => isConditionGroup(t) ? asGroup(t) : clauseAsItem(t)) };
}

/* reads a clauseAsItem field key from the context (a missing value is '') */
function formReader(ctx: ConditionContext): ValueReader {
  return field => {
    const at = field.indexOf(':');
    const source = field.slice(0, at), key = field.slice(at + 1);
    if (source === 'stepId') return new RegExp(key).test(ctx.stageId) ? 'yes' : '';
    if (source === 'field') return ctx.inputs[key] ?? '';
    if (source === 'jointDetail') return ctx.jointDetail(key);
    if (source === 'stageProperty') return ctx.stageProperty(key);
    const split = key.indexOf(':');
    return ctx.priorInput(key.slice(0, split), key.slice(split + 1));
  };
}

/* compared any case, ignoring outer spaces; an empty group passes (always), whether it is all or any */
export function evaluateCondition(condition: FieldCondition, ctx: ConditionContext): boolean {
  return groupMatches(asGroup(condition), formReader(ctx));
}
