/* Joint conditions: the "any rule, all clauses" condition used by Routing Settings (Included when, Reject
   routes to, Then go to, Persona), Signoff Type to Routing (Enable when, Type Exceptions), Attribute Code
   Exceptions and Qualifications. A list of rules matches when any rule does, and a rule matches when
   every one of its clauses does. No rules = always matches.
   Joint Details clauses are decided once, when the joint's routing is built; a routing whose rules
   leave it out isn't on the joint at all. Routing-answer clauses (any routing's own fields, e.g. Fit's
   Defer Tack or an NDT routing's Weld Color) are blank until that routing is signed, so a routing that
   uses one is always on the joint and turns required on or off as those routings are signed
   (routing-logic/route-changes.ts applySignedFlags). */
import { Job, JointType } from '../../data/jobs';
import { jointAttributeCodes } from '../attribute-codes-logic/attribute-context';
import { Fabrication, StageAnswers } from '../catalogs/field-catalog';
import { catalogField, readsFabrication } from '../catalogs/field-choices';
import { originalInspectionType, performedInspectionType } from './inspection-types';

/* one test, e.g. N Ind. is 1 or 2 */
export interface ConditionClause {
  field: string;          /* a field-catalog.ts or field-choices.ts key */
  op: 'is' | 'isNot' | 'contains';
  values: string[];       /* matches any of these; 'contains' has one typed text, any case */
}
/* one rule: clauses that must all match */
export type ConditionRule = ConditionClause[];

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

/* whether one clause matches this joint. `self` is the routing the rule belongs to (for 'self.' keys);
   `fab` is the joint's Fabrication values. */
function clauseMatches(c: ConditionClause, job: Job, stages: StageAnswers[], self?: StageAnswers, fab?: Fabrication): boolean {
  /* attribute codes: a hit when any picked code is one of the joint's codes (any case); is not = no hit */
  if (c.field === 'attributeCodes') {
    const codes = jointAttributeCodes(job);
    const hit = c.values.some(value => codes.some(code => code.toLowerCase() === value.trim().toLowerCase()));
    return c.op === 'isNot' ? !hit : hit;
  }
  /* read the field's value: from the rule's own routing for 'self.' keys, else from the catalog.
     A field no longer in the catalog never matches. */
  let value: string;
  if (c.field.startsWith('self.')) value = selfValue(self, c.field.slice(5), stages);
  else {
    const f = catalogField(c.field, job.jointType);
    if (!f) return false;
    value = f.get(job, stages, fab);
  }
  /* contains: the typed text appears anywhere in the value, any case; blank text never matches */
  if (c.op === 'contains') {
    const text = (c.values[0] ?? '').trim().toLowerCase();
    return !!text && value.toLowerCase().includes(text);
  }
  /* is / is not: the value equals one of the picked values, ignoring case and outer spaces */
  const norm = (v: string) => v.trim().toLowerCase();
  const hit = c.values.some(v => norm(v) === norm(value));
  return c.op === 'isNot' ? !hit : hit;
}

/* one rule: every clause matches */
export function ruleMatches(rule: ConditionRule, job: Job, stages: StageAnswers[], self?: StageAnswers, fab?: Fabrication): boolean {
  return rule.every(c => clauseMatches(c, job, stages, self, fab));
}

/* no rules = always matches; otherwise any one rule matching is enough */
export function conditionsMatch(rules: ConditionRule[] | undefined, job: Job, stages: StageAnswers[] = [], self?: StageAnswers, fab?: Fabrication): boolean {
  if (!rules?.length) return true;
  return rules.some(rule => ruleMatches(rule, job, stages, self, fab));
}

/* whether any clause tests a value that only exists once routings are signed or Fabrication is filled in
   (so the answer can change as the joint moves) */
export function usesStepAnswers(rules: ConditionRule[] | undefined, jointType: JointType): boolean {
  return !!rules?.some(rule => rule.some(c => catalogField(c.field, jointType)?.stepAnswer));
}

/* whether any clause reads Fabrication */
export function usesFabrication(rules: ConditionRule[] | undefined, jointType: JointType): boolean {
  return !!rules?.some(rule => rule.some(c => readsFabrication(catalogField(c.field, jointType))));
}
