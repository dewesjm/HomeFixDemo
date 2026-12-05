/* A joint's numbered routings, recalculated from the current settings (Admin > Routing Settings,
   Signoff Type to Routing, Attribute Code Exceptions) on load and after every signoff, route-back,
   Routing Override, Deprogress and Fabrication change. See docs/ROUTING.md "How routing works".
   - Signed routings stay exactly as recorded.
   - Every unsigned numbered routing gets its name, persona, Types, attribute-code rules, required flag,
     Reject routes to and decision label from the current settings. An unsigned Type no longer offered
     goes back to the routing's default. One the joint has passed (before its last signoff, or before
     where the routing was set by hand) keeps its required flag, so it never becomes current again.
   - A routing the settings no longer put on the joint is dropped while unsigned.
   - A routing the settings now put on the joint is added at its place; one before the current routing
     is passed (not required), since the joint is already past it.
   - An open (unsigned) Repair, Excavation NDT, Engineering Hold or inserted routing gets its name,
     persona, Types, Reject routes to and decision label (an inserted one also its rules) from the current
     settings (inserted-routing/open-added-settings.ts). Its context and required flag stay as saved.
     A signed one keeps what it was signed with. */
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { StageTemplate } from '../model/stage-template';
import { getTemplates } from './routing-settings-rules';
import { routingPersona } from './routing-persona';
import { baseRequired } from './build-stages';
import { activeStage } from './current-routing';
import { conditionsMatch, usesStepAnswers } from '../conditions-logic/joint-conditions';
import { attributeTypeSettings, hasLaterAnswerRows, isJointsTwin, mayBeAddedLater, routingEffect } from '../attribute-codes-logic/exception-effects';
import { initialInspectionType, typeValues } from '../signoff-forms-logic/stage-rules';
import { openAddedSettings } from './inserted-routing/open-added-settings';
import { isEngineeringHoldId, isExcavationNdtStageId, isFitupInspId, isRepairStageId } from '../../data/welding-step-ids';

type Fab = Record<string, string> | undefined;

/* a numbered routing (a Routing Settings row every joint is built from), not one added during work */
export function isNumberedStage(s: Pick<WorkflowStage, 'id' | 'insertion'>): boolean {
  return !s.insertion && !isRepairStageId(s.id) && !isExcavationNdtStageId(s.id) && !isEngineeringHoldId(s.id);
}

/* Routing Settings Included when (Joint Details), then Attribute Code Exceptions: whether the joint gets the
   routing at all. A routing with routing-answer rules, or a code row waiting on a later answer, is always on
   it; its required flag turns on and off as the joint is signed. */
export function onJoint(t: StageTemplate, job: Job): boolean {
  const effect = routingEffect(t.id, job);
  if (effect?.drop) return false;
  return routingIncluded(t, job) || (!!effect?.add && isJointsTwin(t, job)) || (mayBeAddedLater(t.id, job) && isJointsTwin(t, job));
}

function routingIncluded(t: StageTemplate, job: Job): boolean {
  return usesStepAnswers(t.includeWhen, job.jointType) || conditionsMatch(t.includeWhen, job);
}

/* whether the routing is required now, reading the signed answers in `stages` */
export function requiredNow(t: StageTemplate, job: Job, stages: WorkflowStage[], fab: Fab): boolean {
  if (!hasLaterAnswerRows(t.id, job) && usesStepAnswers(t.includeWhen, job.jointType)) {
    return conditionsMatch(t.includeWhen, job, stages, undefined, fab);
  }
  const effect = routingEffect(t.id, job, stages, fab);
  return !effect?.drop && ((!!effect?.add && isJointsTwin(t, job)) || (routingIncluded(t, job) && baseRequired(t, job, stages, fab)));
}

/* the settings-driven values of an unsigned routing */
function settingsFor(t: StageTemplate, s: Pick<WorkflowStage, 'id' | 'inputs'>, job: Job, stages: WorkflowStage[], fab: Fab) {
  const { typeOptions, attributeRules } = attributeTypeSettings(s.id, job, stages, fab, s.inputs);
  return {
    label: t.displayName || t.label,
    role: routingPersona(t, job),
    required: requiredNow(t, job, stages, fab),
    rejectToStage: t.rejectToStage ?? '',
    decisionLabel: t.decisionLabel ?? '',
    typeOptions: typeOptions ?? t.typeOptions,
    attributeRules,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* the Type to keep: the unsigned Type while still offered, otherwise the routing's default */
function typeAfter(s: WorkflowStage, next: Pick<WorkflowStage, 'typeOptions'>) {
  if (same(s.typeOptions, next.typeOptions)) return {};
  const offered = !!s.inspectionType && (next.typeOptions ?? []).some(o => o.value === s.inspectionType);
  return typeValues(offered ? s.inspectionType : initialInspectionType(next));
}

/* an open added routing with its settings brought up to date; the same object when nothing changed */
function recalculatedAdded(s: WorkflowStage, job: Job, stages: WorkflowStage[]): WorkflowStage {
  const next = openAddedSettings(s, job, stages);
  if (!next) return s;
  const unchanged = s.label === next.label && (s.displayName ?? '') === (next.displayName ?? '') && s.role === next.role
    && (s.rejectToStage ?? '') === next.rejectToStage && (s.decisionLabel ?? '') === (next.decisionLabel ?? '')
    && same(s.typeOptions, next.typeOptions) && (!next.definition || same(s.insertion?.definition, next.definition));
  if (unchanged) return s;
  return {
    ...s, label: next.label, displayName: next.displayName, role: next.role, rejectToStage: next.rejectToStage,
    decisionLabel: next.decisionLabel, typeOptions: next.typeOptions,
    ...(next.definition && s.insertion ? { insertion: { ...s.insertion, definition: next.definition } } : {}),
    ...typeAfter(s, next),
  };
}

/* an unsigned routing with its settings brought up to date; the same object when nothing changed */
function recalculated(s: WorkflowStage, t: StageTemplate, job: Job, stages: WorkflowStage[], fab: Fab, passed: boolean): WorkflowStage {
  const settings = settingsFor(t, s, job, stages, fab);
  const next = passed ? { ...settings, required: s.required } : settings;
  const unchanged = s.label === next.label && s.role === next.role && s.required === next.required
    && s.rejectToStage === next.rejectToStage && (s.decisionLabel ?? '') === next.decisionLabel
    && same(s.typeOptions, next.typeOptions) && same(s.attributeRules, next.attributeRules);
  if (unchanged) return s;
  const { attributeRules: _old, ...rest } = s;
  return {
    ...rest, label: next.label, role: next.role, required: next.required, rejectToStage: next.rejectToStage,
    decisionLabel: next.decisionLabel, typeOptions: next.typeOptions,
    ...(next.attributeRules ? { attributeRules: next.attributeRules } : {}),
    ...typeAfter(s, next),
  };
}

/* a routing the settings added since the joint started, blank as on a new joint */
function addedStage(t: StageTemplate, job: Job, stages: WorkflowStage[], fab: Fab, passed: boolean): WorkflowStage {
  const inputs: Record<string, string> = isFitupInspId(t.id) ? { releaseToWelding: 'yes' } : {};   /* Fit-Up Insp starts released to welding */
  const next = settingsFor(t, { id: t.id, inputs }, job, stages, fab);
  return {
    jointType: job.jointType,
    id: t.id,
    label: next.label,
    required: next.required && !passed,
    role: next.role,
    inputs,
    signoffInputs: {},
    result: null,
    rejectToStage: next.rejectToStage,
    ...typeValues(initialInspectionType(next)),
    decisionLabel: next.decisionLabel,
    typeOptions: next.typeOptions,
    ...(next.attributeRules ? { attributeRules: next.attributeRules } : {}),
    signed: false,
    signedAt: null,
  };
}

/* the joint's stages, its numbered routings recalculated from the current settings; the same array when
   nothing changed */
export function calculateRouting(job: Job, wf: Pick<JobWorkflow, 'stages' | 'fabricationData'>): WorkflowStage[] {
  const fab = wf.fabricationData;
  const templates = getTemplates(job.jointType).filter(t => t.classification !== 'added');
  const templateFor = new Map(templates.map(t => [t.id, t]));
  const kept = templates.filter(t => onJoint(t, job));
  const keptIds = new Set(kept.map(t => t.id));

  /* unsigned routings the settings no longer put on the joint come off; the current routing's start
     point moves to the next routing left */
  let stages: WorkflowStage[] = [];
  let carryFrom = false;
  for (const s of wf.stages) {
    if (s.signed || !isNumberedStage(s) || keptIds.has(s.id)) {
      stages.push(carryFrom && !s.routingFrom ? { ...s, routingFrom: true } : s);
      carryFrom = false;
    } else if (s.routingFrom) carryFrom = true;
  }
  if (carryFrom && stages.length) stages[stages.length - 1] = { ...stages[stages.length - 1], routingFrom: true };

  /* each unsigned numbered routing reads the signed answers as they are */
  const signedView = stages;
  const reached = Math.max(stages.findIndex(s => s.routingFrom), stages.map(s => s.signed).lastIndexOf(true));
  stages = stages.map((s, i) => {
    const t = templateFor.get(s.id);
    if (s.signed) return s;
    if (!isNumberedStage(s)) return recalculatedAdded(s, job, signedView);
    return t ? recalculated(s, t, job, signedView, fab, i < reached) : s;
  });

  /* routings added to the settings go in before the next routing that follows them in Routing Settings */
  const missing = kept.filter(t => !stages.some(s => s.id === t.id));
  if (missing.length) {
    const order = new Map(templates.map((t, i) => [t.id, i]));
    const currentId = activeStage(stages)?.id;
    for (const t of missing) {
      const at = stages.findIndex(s => isNumberedStage(s) && (order.get(s.id) ?? -1) > order.get(t.id)!);
      const idx = at < 0 ? stages.length : at;
      const currentIdx = currentId ? stages.findIndex(s => s.id === currentId) : stages.length;
      stages = [...stages.slice(0, idx), addedStage(t, job, stages, fab, idx <= currentIdx), ...stages.slice(idx)];
    }
  }

  const changed = stages.length !== wf.stages.length || stages.some((s, i) => s !== wf.stages[i]);
  return changed ? stages : wf.stages;
}
