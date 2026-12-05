/* What Admin > Attribute Code Exceptions does to one joint's routings. A row counts when its code is
   in any of the joint's four attribute code slots and its Applies when conditions match. Rows whose
   conditions read a later answer (a weld's Weld Process, Fabrication Location once Fit is signed)
   are re-checked as the joint is signed (routing-logic/calculate-routing.ts). */
import { Job, JointType } from '../../data/jobs';
import { StageOption, StageTemplate } from '../model/stage-template';
import { WorkflowStage } from '../model/workflow-types';
import { conditionsMatch, usesFabrication, usesStepAnswers } from '../conditions-logic/joint-conditions';
import { ConditionGroup } from '../conditions-logic/condition-group';
import { withoutClauses } from '../conditions-logic/condition-builders';
import { NQC_SPLIT_STEP_IDS, baseStepId } from '../../data/welding-step-ids';
import { getSignoffTypes } from '../../data/signoff-types';
import { signoffTypeOptions } from '../signoff-forms-logic/signoff-type-routing-rules';
import { jointCodeSlots } from './attribute-context';
import { AccessibleAnswer, AttributeCodeException, getAttributeCodeExceptions } from '../../data/attribute-code-exceptions';

/* what the exceptions left on one routing of a joint, kept on its stage for the form and signoff checks */
export interface AttributeStageRules {
  codes: string[];
  accessible: { type: string; answer: AccessibleAnswer }[];
  askAccessible?: boolean;
  /* a Type change keeps the "ID is accessible" answer */
  keepAccessible?: boolean;
  minRt?: number;
}

/* the codes with a row for a routing, for the other admin tables' notes */
export function codesChangingRouting(routingId: string): string[] {
  return [...new Set(getAttributeCodeExceptions().filter(r => r.routing === routingId).map(r => r.code))];
}

export interface RoutingEffect {
  codes: string[];
  add: boolean;
  drop: boolean;
  only?: string[];
  added: string[];
  accessible: AttributeStageRules['accessible'];
  askAccessible: boolean;
  keepAccessible: boolean;
  minRt?: number;
}

/* the row's own conditions; rowsFor() has already matched its code */
function applies(row: AttributeCodeException, job: Job, stages: WorkflowStage[], fab?: Record<string, string>): boolean {
  return conditionsMatch(row.when, job, stages, undefined, fab);
}

/* conditions known only once something on the joint is signed */
function readsLaterAnswers(when: ConditionGroup | undefined, jointType: JointType): boolean {
  return usesStepAnswers(when, jointType);
}

const rowsFor = (routingId: string, job: Job) => {
  const codes = jointCodeSlots(job);
  return getAttributeCodeExceptions().filter(r => r.routing === routingId && codes.includes(r.code.trim().toUpperCase()));
};

/* whether any of the joint's codes has a row for this routing that waits on a later answer */
export function hasLaterAnswerRows(routingId: string, job: Job): boolean {
  return rowsFor(routingId, job).some(r => readsLaterAnswers(r.when, job.jointType));
}

/* whether any row for one of the joint's codes reads a Fabrication value */
export function hasFabricationRows(job: Job): boolean {
  const codes = jointCodeSlots(job);
  return getAttributeCodeExceptions().some(r => codes.includes(r.code.trim().toUpperCase()) && usesFabrication(r.when, job.jointType));
}

/* a later-answer row that may add this routing, so it is on the joint (not required) from the start */
export function mayBeAddedLater(routingId: string, job: Job): boolean {
  return rowsFor(routingId, job).some(r => r.routingChange === 'add' && readsLaterAnswers(r.when, job.jointType));
}

/* every matching row for one routing, combined; null when none matches */
export function routingEffect(routingId: string, job: Job, stages: WorkflowStage[] = [], fab?: Record<string, string>): RoutingEffect | null {
  const rows = rowsFor(routingId, job).filter(r => applies(r, job, stages, fab));
  if (!rows.length) return null;
  const only = rows.filter(r => r.typesMode === 'only').flatMap(r => r.types ?? []);
  const accessible: RoutingEffect['accessible'] = [];
  for (const rule of rows.flatMap(r => r.accessible ?? [])) if (!accessible.some(a => a.type === rule.type)) accessible.push(rule);
  const minRt = Math.max(0, ...rows.map(r => r.minRt ?? 0));
  return {
    codes: [...new Set(rows.map(r => r.code.trim().toUpperCase()))],
    add: rows.some(r => r.routingChange === 'add'),
    drop: rows.some(r => r.routingChange === 'drop'),
    ...(only.length ? { only: [...new Set(only)] } : {}),
    added: [...new Set(rows.filter(r => r.typesMode === 'add').flatMap(r => r.types ?? []))],
    accessible,
    askAccessible: rows.some(r => r.askAccessible),
    keepAccessible: rows.some(r => r.keepAccessible),
    ...(minRt ? { minRt } : {}),
  };
}

/* An added NQC-split routing goes on only when its own Included when N Ind. clauses match the joint
   (a row with no N Ind. clause matches every joint). The other row of the pair is never consulted. */
export function isJointsTwin(t: Pick<StageTemplate, 'id' | 'includeWhen'>, job: Job): boolean {
  if (!NQC_SPLIT_STEP_IDS.includes(baseStepId(t.id))) return true;
  return !t.includeWhen || conditionsMatch(withoutClauses(t.includeWhen, c => c.field !== 'nInd'), job);
}

/* the routing's Types after the matching rows: only = just those, add = those as well */
function withExceptionTypes(jointType: JointType, options: StageOption[] | undefined, effect: RoutingEffect | null): StageOption[] | undefined {
  if (!effect || (!effect.only && !effect.added.length)) return options;
  const catalog = getSignoffTypes(jointType);
  const option = (value: string): StageOption[] => {
    const own = options?.find(o => o.value === value);
    if (own) return [own];
    const type = catalog.find(t => t.value === value);
    return type ? [{ value: type.value, label: type.label }] : [];
  };
  const result = effect.only ? effect.only.flatMap(option) : [...(options ?? [])];
  for (const value of effect.added) if (!result.some(o => o.value === value)) result.push(...option(value));
  return result;
}

function stageRules(effect: RoutingEffect | null): AttributeStageRules | undefined {
  return effect ? {
    codes: effect.codes, accessible: effect.accessible,
    ...(effect.askAccessible ? { askAccessible: true } : {}), ...(effect.keepAccessible ? { keepAccessible: true } : {}),
    ...(effect.minRt ? { minRt: effect.minRt } : {}),
  } : undefined;
}

/* a routing's Types and frozen rules for this joint, from Signoff Type to Routing then the exceptions */
export function attributeTypeSettings(stageId: string, job: Job, stages: WorkflowStage[] = [], fab?: Record<string, string>,
  inputs: Record<string, string> = {}): { typeOptions: StageOption[] | undefined; attributeRules: AttributeStageRules | undefined } {
  const effect = routingEffect(stageId, job, stages, fab);
  return { typeOptions: withExceptionTypes(job.jointType, signoffTypeOptions(job.jointType, stageId, job, inputs), effect), attributeRules: stageRules(effect) };
}

/* the Types left to pick once "ID is accessible" is answered on the signoff */
export function typesForAccessibleAnswer(stage: Pick<WorkflowStage, 'typeOptions' | 'inputs' | 'attributeRules'>): StageOption[] {
  const answer = stage.inputs['idAccessible'];
  const rules = stage.attributeRules?.accessible ?? [];
  return (stage.typeOptions ?? []).filter(o => !answer || !rules.some(r => r.type === o.value && r.answer !== answer));
}
