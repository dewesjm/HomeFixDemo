/* The two inspection Types a routing rule can test: the one that originally failed (recorded when its
   Repair was added) and the one performed here (this routing's Type). Read from what was recorded,
   never a separate flag. */
import { isExcavationNdtStageId, repairIdForExcavation } from '../../data/welding-step-ids';

/* the part of a workflow stage these read */
export interface InspectionContextStage {
  id: string;
  inputs: Record<string, string>;
  inspectionType?: string;
  insertion?: { originInspectionType?: string };
}

/* The Type of the inspection that failed and led to this routing. Checked in order: what the routing
   recorded when it was added; for an Excavation NDT, what its Repair recorded; what this routing
   recorded among its own values; else blank. */
export function originalInspectionType(stage: InspectionContextStage, stages: InspectionContextStage[]): string {
  const repair = isExcavationNdtStageId(stage.id)
    ? stages.find(s => s.id === repairIdForExcavation(stage.id)) : undefined;
  return stage.insertion?.originInspectionType ?? repair?.inputs['originInspectionType'] ?? stage.inputs['originInspectionType'] ?? '';
}

/* the Type this routing was performed as (blank when none picked) */
export function performedInspectionType(stage: InspectionContextStage): string {
  return stage.inspectionType ?? '';
}
