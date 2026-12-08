/* Signoff routing decisions; SignoffService owns saving and History. */
import { repairCodeRoutingError, isCustomRepairCode } from './repair-code-rules';
import { attributeAccessError } from '../../attribute-codes-logic/attribute-validation';
import { attributeTypeSettings } from '../../attribute-codes-logic/exception-effects';
import { resolveInsertion } from '../inserted-routing/generic-insertion';
import { RoutingConfigurationError } from '../routing-configuration-error';
import { insertionConfigurationErrors } from '../inserted-routing/insertion-validation';
import { insertionDefinitionId } from '../inserted-routing/instance-identity';
import { Job } from '../../../data/jobs';
import { SignoffInput } from '../../model/history';
import { WorkflowStage, JobWorkflow } from '../../model/workflow-types';
import { SignoffRoute } from '../../model/routing-record';
import { setRoutingFrom } from '../current-routing';
import { routeBack, moveRouting } from '../route-changes';
import { calculateRouting } from '../calculate-routing';
import { fabricationSnapshot } from '../../fabrication-logic/fabrication-fields';
import { nextRepairStage, excavationNdtStageFor, stageFromTemplate, insertEngineeringHold, rejectHoldReason } from '../inserted-routing/added-routings';
import {
  isRepairStageId,
  isExcavationNdtStageId,
  baseStepId,
} from '../../../data/welding-step-ids';
import { initialInspectionType, typeValues } from '../../signoff-forms-logic/stage-rules';
import { withoutHiddenAnswers } from '../../signoff-forms-logic/shown-fields';
import { getTemplates } from '../routing-settings-rules';
import { CUT_RESTARTS_AT } from './repair-code-rules';
import { signedAsStep, signAsStep } from './type-routing';
import { describeConditions } from '../../conditions-logic/condition-text';
import { firstMatchingRule } from '../route-to-rules';
import { isRejected, routingDefinition } from '../rejection';
import { stageConditionFields } from '../../catalogs/field-choices';
import { RULE_TARGETS, ENGINEERING_HOLD_TARGET, isAddTarget, resolveRuleTarget } from './rule-targets';
import { usesReturningInspectionType } from '../../signoff-forms-logic/signoff-type-routing-rules';
import { lastingReasons, signedFlagChanges } from '../routing-preview/signed-flag-reasons';

const typeLabel = (s: WorkflowStage) => s.typeOptions?.find(o => o.value === s.signoffType)?.label ?? s.signoffType;

/* The first matching reject rule wins; otherwise use the routing's reject destination. */
function rejectTarget(stages: WorkflowStage[], job: Job, st: WorkflowStage, stageId: string, fab: Record<string, string>) {
  const rule = firstMatchingRule(routingDefinition(st)?.rejectRules, job, stages, st, fab);
  const at = stages.findIndex(s => s.id === stageId);
  const targetId = rule ? resolveRuleTarget(stages, st, rule.to) : '';
  const targetAt = stages.findIndex(s => s.id === targetId);
  const usable = rule && (isAddTarget(rule.to) || (st.insertion && rule.to === 'continue') || (targetAt >= 0 && targetAt <= at));
  return { to: st.insertion && rule ? rule.to : usable ? rule.to : st.rejectToStage ?? '', rule: st.insertion && rule ? rule : usable ? rule : null };
}

interface SignoffRouting {
  stages: WorkflowStage[];
  fabricationData: JobWorkflow['fabricationData'];
  /* the step this signoff is recorded on (a later step's id when the Type signs that step), as signed */
  recordedId: string;
  signed: WorkflowStage;
  /* the signoff was rejected (its routing's Rejected when matched) */
  rejected: boolean;
  /* the step it went back to, and the fit-up data as it was when going back to Fit or earlier blanked it */
  routedBack: { label: string; fabBefore?: SignoffInput[] } | null;
  /* the joint's new Refit # (a Cut) or Repair # (an NDT UNSAT), '' when unchanged */
  refitNumber: string;
  repairNumber: string;
  /* the special routing rules this signoff hit, for the routing preview's "Why" */
  reasons: string[];
  /* the decisions it made, for the joint's record (model/routing-record.ts) */
  route: SignoffRoute;
}

/* engineeringHold: the signoff accepted deviations, so the joint goes to Engineering Hold.
   recorded: replaying a recorded signoff (replay-routing.ts): its decisions are taken as recorded, not
   decided again, and nothing is checked; `now` is when it was signed.
   tryOutcome: the routing preview's "If accepted" / "If rejected", in place of what the answers decide. */
export function routeSignoff(wf: JobWorkflow, job: Job, stageId: string, engineeringHold = false,
  recorded?: SignoffRoute, now = new Date().toISOString(), tryOutcome?: WorkflowStage['outcome']): SignoffRouting {
  let refitNumber = '';
  let repairNumber = '';
  const reasons: string[] = [];
  /* a field hidden on the form can't steer the route */
  wf = { ...wf, stages: wf.stages.map(s => s.id === stageId ? withoutHiddenAnswers(s, job, wf.stages, wf.fabricationData) : s) };
  const signing = wf.stages.find(s => s.id === stageId)!;
  const accessError = recorded ? '' : attributeAccessError(signing);
  if (accessError) throw new RoutingConfigurationError(accessError);
  /* a Type that loads a later step's definition (Layer's Final Weld) is that step's signoff */
  const asStepId = recorded ? recorded.asStep?.id ?? '' : signedAsStep(wf.stages, signing);
  /* rejected as Rejected when says; a Type that signs a later step is that step's accepted signoff */
  const rejected = recorded ? !!recorded.rejected
    : !asStepId && (tryOutcome ? tryOutcome === 'rejected' : isRejected(signing, job, wf.stages, wf.fabricationData));
  if (!recorded && isRepairStageId(stageId) && !rejected) {
    const error = repairCodeRoutingError(signing, job, wf.stages, getTemplates(job.jointType).find(t => t.id === 'repair'), wf.fabricationData);
    if (error) throw new RoutingConfigurationError(error);
  }
  /* a rejection whose reject target is this step (Records Review's default): the signoff is recorded, but
     the step isn't signed, so the joint stays there */
  const rejectsToItself = recorded ? !!recorded.staysOn : rejected
    && resolveRuleTarget(wf.stages, signing, rejectTarget(wf.stages, job, signing, stageId, wf.fabricationData).to) === stageId;
  const hadSignoff = recorded ? !!recorded.asStep?.hadSignoff : wf.history.some(h => h.stageId === stageId && h.section === 'Sign-off');
  const route: SignoffRoute = { to: '', ...(asStepId ? { asStep: { id: asStepId, hadSignoff } } : {}),
    ...(rejected ? { rejected: true } : {}), ...(rejectsToItself ? { staysOn: true } : {}) };
  let stages: WorkflowStage[] = asStepId ? signAsStep(wf.stages, stageId, asStepId, now, hadSignoff) : wf.stages.map(s => {
    if (s.id !== stageId) return s;
    return {
      ...s,
      outcome: rejectsToItself ? null : rejected ? 'rejected' : 'accepted',
      signed: !rejectsToItself,
      signedAt: rejectsToItself ? null : now,
    };
  });
  /* the History entry and the stage this signoff is recorded on */
  const recordedId = asStepId || stageId;
  const st = stages.find(s => s.id === recordedId)!;
  if (asStepId) reasons.push(`${typeLabel(signing)} is ${st.label}'s signoff, so ${st.label} is signed`);
  if (rejectsToItself) reasons.push(`rejected, and ${st.label}'s reject goes to itself, so the joint stays on ${st.label}`);

  /* go back (never un-sign): the current routing is set back to the target and every stage from
     there on comes up blank (routeBack). One History entry names where it went. */
  let fabricationData = wf.fabricationData;
  let routedBack: { label: string; fabBefore?: SignoffInput[] } | null = null;
  /* the target is the exact routing the rule names; a routing not on this joint is no target */
  const routeBackTo = (id: string) => {
    const target = stages.find(s => s.id === id);
    if (!target) return;
    const r = routeBack({ ...wf, stages, fabricationData }, job, target.id);
    stages = r.wf.stages;
    fabricationData = r.wf.fabricationData;
    routedBack = { label: target.label, fabBefore: r.fabReset ? fabricationSnapshot(wf.fabricationData, job.hull) : undefined };
  };

  /* the routings are recalculated with this signoff's answers: steps whose Admin > Routing Settings conditions
     use a signed answer (Defer Tack, Release to welding) turn on or off, named by their routing name
     (Deferred Tack, not its Display Name Tack) */
  const before = stages;
  stages = calculateRouting(job, { stages, fabricationData });
  const flagChanges = signedFlagChanges(before, stages, job, fabricationData);

  /* Table targets share one executor for accepted and rejected signoffs. Counters and
     insertion bookkeeping belong here; the choice of destination belongs to the tables. */
  const executeTarget = (destination: string, reason = '') => {
    route.to = destination;
    if (destination === ENGINEERING_HOLD_TARGET && reason) route.holdReason = reason;
    const currentIdx = stages.findIndex(s => s.id === stageId);
    if (insertionDefinitionId(destination)) {
      let inserted = recorded?.added;
      if (!inserted) {
        const templates = getTemplates(job.jointType).map(t => t.id === st.insertion?.definition.id ? st.insertion.definition : t);
        const errors = insertionConfigurationErrors(templates);
        if (errors.length) throw new RoutingConfigurationError(errors.join(' '));
        inserted = resolveInsertion(templates, stages, job, st, destination, wf.history.flatMap(h => h.stageId ? [h.stageId] : []), fabricationData);
      }
      route.added = inserted;
      stages = setRoutingFrom([...stages.slice(0, currentIdx + 1), inserted, ...stages.slice(currentIdx + 1)], inserted.id);
      reasons.push(`Insert ${inserted.label} (${inserted.role}; Types: ${inserted.typeOptions!.map(t => t.label).join(', ')})`);
      return;
    }
    if (destination === 'continue') {
      const id = st.insertion?.continueAt;
      if (!st.insertion && !recorded) throw new RoutingConfigurationError('Continue requires an inserted routing.');
      if (id && !stages.some(s => s.id === id)) {
        if (!recorded) throw new RoutingConfigurationError('Continuation routing is missing.');
      } else if (id) stages = setRoutingFrom(stages, id);
      reasons.push('continue after the inserted work');
      return;
    }
    if (destination === ENGINEERING_HOLD_TARGET) {
      stages = insertEngineeringHold(stages, stageId, reason, job);
      reasons.push('an Engineering Hold is added');
      return;
    }
    if (destination === 'repair') {
      const repairStage = stageFromTemplate(job.jointType, nextRepairStage(stages, job), {
        originPhase: st.insertion?.originPhase || st.inputs['originPhase'] || baseStepId(stageId).split('-ndt-')[0],
        originStageId: st.insertion?.originStageId || st.inputs['originStageId'] || stageId,
        originInspectionType: st.insertion?.originInspectionType || st.inputs['originInspectionType'] || st.inspectionType,
      });
      const next = stages.slice(currentIdx + 1).find(s => !isRepairStageId(s.id) && !isExcavationNdtStageId(s.id));
      if (next) stages = routeBack({ ...wf, stages }, job, next.id).wf.stages;
      stages = setRoutingFrom([...stages.slice(0, currentIdx + 1), repairStage, ...stages.slice(currentIdx + 1)], repairStage.id);
      repairNumber = String(Number(job.repairNumber || '0') + 1).padStart(2, '0');
      reasons.push('a Repair is added');
      return;
    }
    if (destination === 'add-excavation-ndt') {
      if (!isRepairStageId(stageId)) return;
      const excavation = excavationNdtStageFor(job, st.inputs['originInspectionType'] ?? '', stageId);
      const id = excavation.id;
      if (!recorded && (!excavation.role || !excavation.typeOptions?.length)) throw new RoutingConfigurationError('Cannot insert Excavation NDT: configure a persona and available inspection Types.');
      if (stages.some(s => s.id === id)) stages = stages.map(s => s.id === id ? excavation : s);
      else stages = [...stages.slice(0, currentIdx + 1), excavation, ...stages.slice(currentIdx + 1)];
      stages = setRoutingFrom(stages, id);
      reasons.push('Excavation NDT is added with the rejecting inspection’s Type and its Type exceptions');
      return;
    }
    const target = stages.find(s => s.id === resolveRuleTarget(stages, st, destination));
    if (!target) {
      if (!recorded && (st.insertion || (isRepairStageId(stageId) && isCustomRepairCode(st.inputs['repairType'])))) throw new RoutingConfigurationError(`Destination ${destination} has no routing context.`);
      return;
    }
    const to = stages.findIndex(s => s.id === target.id);
    const cut = isRepairStageId(stageId) && st.inputs['repairType'] === 'cut' && target.id === CUT_RESTARTS_AT;
    if (to <= currentIdx) {
      routeBackTo(target.id);
      stages = stages.map(s => s.id === target.id ? { ...s, repeats: to === currentIdx ? (signing.repeats ?? 0) + 1 : target.repeats } : s);
      if (cut) {
        refitNumber = String(Number(job.refitNumber || '0') + 1).padStart(2, '0');
        routedBack = null;
      }
    } else {
      const moved = moveRouting({ ...wf, stages, fabricationData }, job, target.id);
      stages = moved.wf.stages;
      fabricationData = moved.wf.fabricationData;
    }
    /* Returned inspection context is data; the target's saved Type rules decide availability. */
    stages = stages.map(s => {
      if (s.id !== target.id) return s;
      const inputs = usesReturningInspectionType(s.jointType, s.id) ? { ...s.inputs, returningInspectionType: st.inspectionType } : s.inputs;
      const settings = attributeTypeSettings(s.id, job, stages, fabricationData, inputs);
      const typeOptions = s.insertion ? s.typeOptions : settings.typeOptions;
      const { attributeRules: _old, ...rest } = s;
      return { ...rest, inputs, typeOptions, ...(settings.attributeRules ? { attributeRules: settings.attributeRules } : {}), ...typeValues(initialInspectionType({ typeOptions })) };
    });
  };

  if (recorded) {
    if (recorded.to) executeTarget(recorded.to, recorded.holdReason ?? '');
  } else if (rejected && !rejectsToItself) {
    const { to, rule } = rejectTarget(stages, job, st, stageId, fabricationData);
    if (to) {
      reasons.push(rule ? `Reject rule ${describeConditions(rule.when, job.jointType, stageConditionFields(job.jointType, st))} -> ${to}` : `Rejected -> ${to}`);
      executeTarget(to, rule ? rejectHoldReason(st, rule) : `${st.label} was rejected`);
    }
  }
  if (!recorded && !rejected) {
    const rule = firstMatchingRule(routingDefinition(st)?.thenRules, job, stages, signing, fabricationData);
    if (rule && (st.insertion || (isRepairStageId(stageId) && isCustomRepairCode(st.inputs['repairType'])) || isAddTarget(rule.to) || stages.some(s => s.id === resolveRuleTarget(stages, st, rule.to)))) {
      executeTarget(rule.to);
      reasons.push(`Then go to rule ${describeConditions(rule.when, job.jointType, stageConditionFields(job.jointType, signing))} -> ${RULE_TARGETS.find(t => t.id === rule.to)?.label ?? stages.find(s => s.id === rule.to)?.label ?? rule.to}`);
    }
  }

  if (!recorded && st.insertion) {
    const definition = st.insertion.definition;
    const matched = rejected
      ? firstMatchingRule(definition.rejectRules, job, stages, signing, fabricationData)
      : firstMatchingRule(definition.thenRules, job, stages, signing, fabricationData);
    if (!matched && !(rejected && st.rejectToStage)) executeTarget('continue');
  }

  reasons.push(...lastingReasons(flagChanges, stages));

  /* accepted deviations: the joint waits on Engineering Hold, whatever else this sign-off did */
  if (engineeringHold) {
    stages = insertEngineeringHold(stages, recordedId, '', job);
    reasons.push('a deviation was accepted, so the joint goes to Engineering Hold');
  }

  stages = calculateRouting(job, { stages, fabricationData });
  return { stages, fabricationData, recordedId, signed: st, rejected, routedBack, refitNumber, repairNumber, reasons, route };
}
