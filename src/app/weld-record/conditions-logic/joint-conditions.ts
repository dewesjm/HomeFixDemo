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
import { ConditionGroup, GroupClause, GroupItem, ValueReader, groupMatches } from './condition-group';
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

/* a saved clause as condition-group.ts items: "is A or B" = an OR group, "is not A or B" = an AND group.
   An "is" with nothing picked never matches; an "is not" with nothing picked always does, as before. */
export function clauseAsItem(c: ConditionClause): GroupItem {
  if (c.op === 'contains') return { field: c.field, op: 'contains', value: c.values[0] ?? '' };
  const items: GroupClause[] = c.values.map(value => ({ field: c.field, op: c.op, value }));
  if (c.op === 'is') return items.length === 1 ? items[0] : items.length ? { op: 'any', items } : { field: c.field, op: 'is' };
  return items.length === 1 ? items[0] : { op: 'all', items };
}

/* the rules as one condition group: any rule, each rule all of its clauses */
export function rulesAsGroup(rules: ConditionRule[]): ConditionGroup {
  return { op: 'any', items: rules.map(rule => ({ op: 'all', items: rule.map(clauseAsItem) })) };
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

/* one rule: every clause matches */
export function ruleMatches(rule: ConditionRule, job: Job, stages: StageAnswers[], self?: StageAnswers, fab?: Fabrication): boolean {
  return groupMatches({ op: 'all', items: rule.map(clauseAsItem) }, jointReader(job, stages, self, fab));
}

/* no rules = always matches; otherwise any one rule matching is enough */
export function conditionsMatch(rules: ConditionRule[] | undefined, job: Job, stages: StageAnswers[] = [], self?: StageAnswers, fab?: Fabrication): boolean {
  if (!rules?.length) return true;
  return groupMatches(rulesAsGroup(rules), jointReader(job, stages, self, fab));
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
