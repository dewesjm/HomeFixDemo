/* Joint conditions: how the condition groups (condition-group.ts) of Routing Settings (Included when,
   Rejected when, Reject routes to, Then go to, Persona), Signoff Type to Routing (Enable when, Type Exceptions) and
   Attribute Code Exceptions read a joint. No clauses = always matches.
   Joint Details clauses are decided each time the joint's routing is calculated; a routing whose rules
   leave it out isn't on the joint at all. Routing-answer clauses (any routing's own fields, e.g. Fit's
   Defer Tack or an NDT routing's Weld Color) are blank until that routing is signed, so a routing that
   uses one is always on the joint and turns required on or off as those routings are signed
   (routing-logic/calculate-routing.ts). */
import { Job, JointType } from '../../data/jobs';
import { jointAttributeCodes } from '../attribute-codes-logic/attribute-context';
import { Fabrication, StageAnswers } from '../catalogs/field-catalog';
import { catalogField, readsFabrication } from '../catalogs/field-choices';
import { ConditionGroup, ValueReader, groupClauses, groupMatches } from './condition-group';
import { selfValue } from './routing-self';
import { selfField } from './form-conditions';

/* reads a clause's field for this joint. `self` is the routing the rule belongs to (for 'self.' keys);
   `fab` is the joint's Fabrication values. Attribute codes are every code on the joint; a field no longer
   in the catalog can't be read, so it never matches. */
function jointReader(job: Job, stages: StageAnswers[], self?: StageAnswers, fab?: Fabrication): ValueReader {
  return field => {
    if (field === 'attributeCodes') return jointAttributeCodes(job);
    const own = selfField(field);
    if (own !== undefined) return selfValue('routing', self, own, stages);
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
