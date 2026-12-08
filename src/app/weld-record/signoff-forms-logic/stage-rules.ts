/* Per-step rules about what the joint page shows and what can be changed afterwards */
import { WorkflowStage } from '../model/workflow-types';
import { baseStepId, isRepairStageId, isExcavationNdtStageId } from '../../data/welding-step-ids';
import { TYPE_KEY } from '../../data/signoff-type-forms';
import { definitionHas, hasStepActivation } from './signoff-type-form-rules';

/* whether the Type droplist shows: the step has Type options (Admin > Signoff Type to Routing) and
   the definition of the Type it's on lists Type (a step with no definition, or whose Type isn't picked
   yet, always shows it) */
export function showsType(stage: Pick<WorkflowStage, 'jointType' | 'id' | 'typeOptions' | 'signoffType'>): boolean {
  if (!stage.typeOptions?.length) return false;
  return !hasStepActivation(stage) || definitionHas(stage, TYPE_KEY);
}

/* a step whose Type options have no default (Admin > Signoff Type to Routing) starts blank
   ("Select the type of work performed…") and can't be signed until one is picked, even when there is
   only one option */
export function inspectionTypeRequired(stage: Pick<WorkflowStage, 'typeOptions'>): boolean {
  return stage.typeOptions !== undefined && !stage.typeOptions.some(o => o.default);
}

/* a step's Type is stored twice: inspectionType (what the joint page shows and NDT rules read) and
   signoffType (what the step's definition and its Type's settings are looked up by, 'standard' when
   blank); both always hold the same pick */
export function typeValues(value: string): Pick<WorkflowStage, 'inspectionType' | 'signoffType'> {
  return { inspectionType: value, signoffType: value || 'standard' };
}

/* Picking a Type updates both stored Type values and clears the form's entered values.
   Repair-round origin survives the change; inspection facts use the selected Type. "ID is accessible" is
   kept too when an Attribute Code Exceptions row for the routing says to (Keep the answer when the Type changes). */
export function typeChange(stage: WorkflowStage, value: string): Partial<WorkflowStage> {
  const kept = isRepairStageId(stage.id) || isExcavationNdtStageId(stage.id)
    ? ['originPhase', 'originStageId', 'originInspectionType']
    : ['returningInspectionType', ...(stage.attributeRules?.keepAccessible ? ['idAccessible'] : [])];
  return {
    ...typeValues(value),
    inputs: Object.fromEntries(kept.filter(k => k in stage.inputs).map(k => [k, stage.inputs[k]])),
    signoffInputs: {},
  };
}

/* the Type a step starts with and keeps until someone changes it: its default option, or blank when
   it has none. The stored value is what the joint page shows and what History records. */
export function initialInspectionType(stage: Pick<WorkflowStage, 'typeOptions'>): string {
  if (inspectionTypeRequired(stage)) return '';
  return stage.typeOptions?.find(o => o.default)?.value ?? stage.typeOptions?.[0]?.value ?? '';
}


/* Fields the "Correct" action (History — edit a signed stage's recorded values in place,
   distinct from Deprogress) must never touch: SignoffService.signStage() reads these once, at the
   moment a stage is signed, to decide what to insert or route back to. Changing the stored value afterward
   doesn't re-run that decision, so the record and the actual stage list would silently diverge.
   Keyed by stage id since these are only special on the stage that actually branches on them.
   The fields a routing's Rejected when or a Routing Settings Included when reads are locked too
   (routing-logic/rejection.ts readsRejection, routing-logic/included-when-reads.ts readsIncludedWhen).
   Type isn't in here because Correct never touches `inspectionType`/`signoffType` -- only `inputs`/`signoffInputs`. */
const ROUTING_LOCKED_FIELD_KEYS: Record<string, string[]> = {
  repair: ['repairType', 'allowableThicknessExceededN1', 'allowableThicknessExceededN23'],
};

export function isRoutingLockedField(stageId: string, key: string): boolean {
  return (ROUTING_LOCKED_FIELD_KEYS[isRepairStageId(stageId) ? 'repair' : baseStepId(stageId)] ?? []).includes(key);
}

/* what the signoff section's fields and the joint's References show */
const OWN_SPOT_NOTES: Record<string, string> = {
  type: "Shown when Admin > Signoff Type to Routing gives the routing options. No default there means it must be picked; picking another Type clears the form and loads that Type's definition.",
  references: "The joint's References (attached file names), drawn the width of the form.",
  signoffHistory: "The joint's History table, where the Layout list places it.",
};

/* where the panel draws a field drawn by its own code ('' for any other field) */
export function definitionFieldNote(key: string): string {
  return OWN_SPOT_NOTES[key] ?? '';
}

/* routing-read fields that can't be taken off a Type's definition. The Types named after a step have
   that step's id as their value. */
export function isDefinitionLockedField(typeId: string, key: string): boolean {
  return isRoutingLockedField(typeId, key);
}
