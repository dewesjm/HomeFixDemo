/* Moving a joint's routing: going back (never un-sign, see docs/ROUTING.md), Routing Override, and
   discarding unsigned edits. Deprogress is deprogress.ts. */
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { buildStages } from './build-stages';
import { calculateRouting } from './calculate-routing';
import { blankFabricationData } from '../fabrication-logic/fabrication-fields';
import { repairIdForExcavation, isEngineeringHoldId, isExcavationNdtStageId, isRepairStageId } from '../../data/welding-step-ids';
import { activeStageId, setRoutingFrom } from './current-routing';
import { fabricationSigned, goesBackPastFabrication } from '../fabrication-logic/fabrication-steps';
import { initialInspectionType, typeValues } from '../signoff-forms-logic/stage-rules';

/* Repair's own bookkeeping (not fields): kept when a Repair comes up blank */
const REPAIR_BOOKKEEPING_KEYS = ['originPhase', 'originStageId', 'originInspectionType'];

/* a stage with nothing entered and not signed (a Repair keeps its bookkeeping) */
function blankStage(s: WorkflowStage): WorkflowStage {
  const inputs = Object.fromEntries(REPAIR_BOOKKEEPING_KEYS.filter(k => (isRepairStageId(s.id) || isExcavationNdtStageId(s.id)) && s.inputs[k]).map(k => [k, s.inputs[k]]));
  return { ...s, inputs, signoffInputs: {}, outcome: null, signed: false, signedAt: null, ...typeValues(initialInspectionType(s)) };
}

/* Set the current routing back to `targetId`: every stage from there on comes up as on a new joint
   and is signed again. Earlier signoffs are untouched. Other Repair /
   Excavation NDT rounds stay as records (unsigned ones stop being required); the target's own round
   comes up blank, its Excavation NDT waiting for the Repair to choose Weld Repair again. */
export function routeBack(wf: JobWorkflow, job: Job, targetId: string): { wf: JobWorkflow; fabReset: boolean } {
  const targetIdx = wf.stages.findIndex(s => s.id === targetId);
  if (targetIdx < 0) return { wf, fabReset: false };
  const fresh = new Map(buildStages(job).map(s => [s.id, s]));
  const ownRound = isRepairStageId(targetId) ? [targetId, ...wf.stages.filter(s => isExcavationNdtStageId(s.id) && repairIdForExcavation(s.id) === targetId).map(s => s.id)] : [];
  const stages = wf.stages.map((s, i) => {
    if (i < targetIdx) return s;
    if (s.insertion && s.id !== targetId) return s.signed ? s : { ...s, required: false };
    if ((isRepairStageId(s.id) || isExcavationNdtStageId(s.id) || isEngineeringHoldId(s.id)) && !ownRound.includes(s.id)) {
      return s.signed ? s : { ...s, required: false };
    }
    if (isExcavationNdtStageId(s.id)) return { ...blankStage(s), required: false };
    const f = fresh.get(s.id);
    return f ?? blankStage(s);
  });
  const fabReset = goesBackPastFabrication(wf.stages, targetIdx);
  const fabricationData = fabReset ? blankFabricationData() : wf.fabricationData;
  return { wf: { ...wf, stages: calculateRouting(job, { stages: setRoutingFrom(stages, targetId), fabricationData }), fabricationData }, fabReset };
}

/* set the current routing to any step (Admin > Routing Override, Engineering's disposition): going back
   works like any route-back (that step and every step after it come up blank); going forward only
   moves the current routing, and the steps passed stay as they are */
export function moveRouting(wf: JobWorkflow, job: Job, targetId: string): { wf: JobWorkflow; back: boolean; fabReset: boolean } {
  const targetIdx = wf.stages.findIndex(s => s.id === targetId);
  const activeIdx = wf.stages.findIndex(s => s.id === activeStageId(wf.stages));
  if (targetIdx < 0) return { wf, back: false, fabReset: false };
  if (activeIdx < 0 || targetIdx >= activeIdx) {
    return { wf: { ...wf, stages: calculateRouting(job, { ...wf, stages: setRoutingFrom(wf.stages, targetId) }) }, back: false, fabReset: false };
  }
  const r = routeBack(wf, job, targetId);
  return { wf: r.wf, back: true, fabReset: r.fabReset };
}

/* Leaving the joint page without signing discards what was typed this visit: each stage that was
   unsigned when the page opened, and still is, gets back the values it had then. Only the values
   the user edits are put back -- required/signed and the rest belong to the routing, which a
   sign-off this visit may have changed (Defer Tack, Fit-Up Release, a route-back), and are kept. */
export function discardUnsignedEdits(
  wf: JobWorkflow, snapshot: { fabricationData: Record<string, string>; stages: Record<string, WorkflowStage> }
): JobWorkflow {
  const fabricationData = fabricationSigned(wf.stages) ? wf.fabricationData : { ...snapshot.fabricationData };
  const stages = wf.stages.map(s => {
    const snap = snapshot.stages[s.id];
    if (s.signed || !snap || snap.signed) return s;
    return {
      ...s,
      inputs: { ...snap.inputs }, signoffInputs: { ...snap.signoffInputs },
      signoffType: snap.signoffType, outcome: snap.outcome, inspectionType: snap.inspectionType,
    };
  });
  return { ...wf, fabricationData, stages };
}
