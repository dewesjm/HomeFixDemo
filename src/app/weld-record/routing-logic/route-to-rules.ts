/* Admin > Routing Settings "Reject routes to" and "Then go to" rules: when a routing is signed UNSAT
   (Reject) or accepted (Then), the first rule whose condition matches picks where the joint goes;
   none matching = the routing's normal target. Besides Joint Details, a clause can test the signed
   routing's own answers ('self.<key>', raw option values). Conditions are joint-conditions.ts. */
import { Job } from '../../data/jobs';
import { Fabrication, StageAnswers } from '../catalogs/field-catalog';
import { conditionsMatch } from '../conditions-logic/joint-conditions';
import { ConditionGroup } from '../conditions-logic/condition-group';

export interface RouteToRule {
  when: ConditionGroup;  /* no clauses = always */
  to: string;             /* stage id; 'repair' on an NDT routing adds a Repair */
}

/* the first rule whose condition matches the signed routing `self`, if any */
export function firstMatchingRule(rules: RouteToRule[] | undefined, job: Job, stages: StageAnswers[], self: StageAnswers, fab?: Fabrication): RouteToRule | undefined {
  return rules?.find(r => conditionsMatch(r.when, job, stages, self, fab));
}
