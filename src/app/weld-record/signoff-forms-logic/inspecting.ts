/* Inspecting: what an inspection routing inspects. Fit-Up Insp inspects Fit; Root, Layer and Final NDT
   inspect their phase's weld routing (Root, Layer, Final Weld); Excavation NDT inspects the excavation,
   which has no routing of its own. The value is that routing's name as Routing Settings shows it
   (Display Name, else its name). '' on any other routing. */
import { baseStepId, isExcavationNdtStageId, isFitupInspId } from '../../data/welding-step-ids';

export const INSPECTING_KEY = 'inspecting';
export const EXCAVATION_INSPECTED = 'Excavation';

const PHASE_WELD_STEP: Record<string, string> = { root: 'root-weld', layer: 'root-layer', final: 'final-weld' };

/* the id of the routing `stageId` inspects; '' for none (Excavation NDT included: no routing) */
export function inspectedStepId(stageId: string): string {
  if (isFitupInspId(stageId)) return 'fit';
  const phase = /^(root|layer|final)-ndt-/.exec(baseStepId(stageId))?.[1];
  return phase ? PHASE_WELD_STEP[phase] : '';
}

interface NamedStage { id: string; label?: string; displayName?: string }

/* the Inspecting value of `stage` among the joint's routings */
export function inspectingValue(stage: { id: string }, stages: readonly NamedStage[]): string {
  if (isExcavationNdtStageId(stage.id)) return EXCAVATION_INSPECTED;
  const id = inspectedStepId(stage.id);
  const inspected = id ? stages.find(s => s.id === id) : undefined;
  return inspected?.displayName || inspected?.label || '';
}
