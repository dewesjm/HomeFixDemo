/* Form conditions: how the condition groups (condition-group.ts) of Signoff Type Forms (Show when,
   Disabled when, Required when, Prepopulated from, Checks), Additional Signoffs and Signoff Form Fields'
   default rules read a step. A clause's field key says where its value comes from:
   - 'self.<key>': this form's field; Type is 'self.inspectionType', Inspection Results 'self.result'
   - 'self.routingId': the routing's id; 'self.engineeringEntry', 'self.rejectedPhaseHasUtrt',
     'self.rejectedPhaseHasNqcUtrt': 'yes' or blank (stage-property-keys.ts)
   - 'step.<routing id>.<key>': another routing's field on this joint
   - anything else: a Joint Details, Calculated or Fabrication field (catalog key)
   No clauses = always. The reader is signoff-forms-logic/condition-context.ts's. */
import { ConditionGroup, groupClauses, groupMatches } from './condition-group';

/* a field's value for a form condition ('' when it can't be read) */
export type FormReader = (field: string) => string;

export const SELF = 'self.';
export const selfKey = (key: string) => `${SELF}${key}`;
/* this form's own field key, or undefined for a key that isn't 'self.' */
export const selfField = (field: string): string | undefined => field.startsWith(SELF) ? field.slice(SELF.length) : undefined;

/* no condition, or no clauses = always */
export function formConditionMatches(cond: ConditionGroup | undefined, read: FormReader): boolean {
  return !cond || groupMatches(cond, read);
}

/* whether every clause reads only 'self.' keys (none of `except`) */
export function readsSelfOnly(cond: ConditionGroup, except: string[] = []): boolean {
  return groupClauses(cond).every(c => { const k = selfField(c.field); return k !== undefined && !except.includes(k); });
}
