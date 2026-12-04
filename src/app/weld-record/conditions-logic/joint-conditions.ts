/* Joint conditions: how the condition groups (condition-group.ts) of Routing Settings (Included when,
   Reject routes to, Then go to, Persona), Signoff Type to Routing (Enable when, Type Exceptions) and
   Attribute Code Exceptions read a joint. No clauses = always matches.
   Joint Details clauses are decided once, when the joint's routing is built; a routing whose rules
   leave it out isn't on the joint at all. Routing-answer clauses (any routing's own fields, e.g. Fit's
   Defer Tack or an NDT routing's Weld Color) are blank until that routing is signed, so a routing that
   uses one is always on the joint and turns required on or off as those routings are signed
   (routing-logic/route-changes.ts applySignedFlags). */
import { Job, JointType } from '../../data/jobs';
import { jointAttributeCodes } from '../attribute-codes-logic/attribute-context';
import { Fabrication, StageAnswers } from '../catalogs/field-catalog';
import { catalogField, readsFabrication } from '../catalogs/field-choices';
import { ConditionGroup, ValueReader, groupClauses, groupMatches } from './condition-group';
import { originalInspectionType, performedInspectionType } from './inspection-types';

/* a routing's own answer ('self.<key>'): its Type, or a field (checkbox unticked = '') */
function selfValue(self: StageAnswers | undefined, key: string, stages: StageAnswers[]): string {
  /* no routing given (the rule isn't on a reject or finish): blank */
  if (!self) return '';
  if (key === 'originalInspectionType') return originalInspectionType(self, stages);
  if (key === 'performedInspectionType') return performedInspectionType(self);
  if (key === 'inspectionType') return self.inspectionType ?? '';
  /* any other key: the routing's field value, from its ordinary values first, then its sign-off values */
  return self.inputs[key] ?? self.signoffInputs[key] ?? '';
}

/* reads a clause's field for this joint. `self` is the routing the rule belongs to (for 'self.' keys);
   `fab` is the joint's Fabrication values. Attribute codes are every code on the joint; a field no longer
   in the catalog can't be read, so it never matches. */
function jointReader(job: Job, stages: StageAnswers[], self?: StageAnswers, fab?: Fabrication): ValueReader {
  return field => {
    if (field === 'attributeCodes') return jointAttributeCodes(job);
    if (field.startsWith('self.')) return selfValue(self, field.slice(5), stages);
    return catalogField(field, job.jointType)?.get(job, stages, fab);
  };
}

/* no clauses = always matches */
export function conditionsMatch(when: ConditionGroup | undefined, job: Job, stages: StageAnswers[] = [], self?: StageAnswers, fab?: Fabrication): boolean {
  return !when || groupMatches(when, jointReader(job, stages, self, fab));
}

/* whether any clause tests a value that only exists once routings are signed or Fabrication is filled in
   (so the answer can change as the joint moves) */
export function usesStepAnswers(when: ConditionGroup | undefined, jointType: JointType): boolean {
  return !!when && groupClauses(when).some(c => catalogField(c.field, jointType)?.stepAnswer);
}

/* whether any clause reads Fabrication */
export function usesFabrication(when: ConditionGroup | undefined, jointType: JointType): boolean {
  return !!when && groupClauses(when).some(c => readsFabrication(catalogField(c.field, jointType)));
}
