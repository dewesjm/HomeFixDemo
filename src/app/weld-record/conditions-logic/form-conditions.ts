/* Form conditions: the nested AND/OR condition behind Signoff Type Forms (when a field is shown, disabled
   or required) and Additional Signoffs. Used by the field catalog, per-step activations, and the stage
   renderer. Routing Settings and the other admin tables use joint-conditions.ts instead.
   A condition is a group of terms; each term is a clause (one test) or another group. Evaluating it
   needs a ConditionContext, which the caller builds to say where each source's values come from. */

/* A single condition clause. For "one of" several values within one clause, use anyOf.
   With equals the value must match exactly; with anyOf it must be one of them; with neither, any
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

/* whether one clause passes */
function clausePasses(clause: FormConditionClause, ctx: ConditionContext): boolean {
  /* stepId: the step's id against the pattern */
  if (clause.source === 'stepId') return new RegExp(clause.matches).test(ctx.stageId);

  /* every other source: read its value (a missing value is '') */
  let val: string;
  if (clause.source === 'field') val = ctx.inputs[clause.key] ?? '';
  else if (clause.source === 'jointDetail') val = ctx.jointDetail(clause.key);
  else if (clause.source === 'stageProperty') val = ctx.stageProperty(clause.key);
  else val = ctx.priorInput(clause.stepId, clause.fieldKey);

  /* then compare: exact value, one of a list, or (neither set) not blank */
  if (clause.equals !== undefined) return val === clause.equals;
  if (clause.anyOf !== undefined) return clause.anyOf.includes(val);
  return !!val;
}

/* an empty group passes (always), whether it is all or any */
export function evaluateCondition(condition: FieldCondition, ctx: ConditionContext): boolean {
  /* a term passes as a group (checked the same way, nested) or as a clause */
  const passes = (t: ConditionTerm) => isConditionGroup(t) ? evaluateCondition(t, ctx) : clausePasses(t, ctx);
  const terms = conditionTerms(condition);
  if (!terms.length) return true;
  /* all: every term must pass; any: at least one */
  return conditionOp(condition) === 'all' ? terms.every(passes) : terms.some(passes);
}
