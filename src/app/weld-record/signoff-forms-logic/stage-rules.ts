/* Per-step rules about what the joint page shows and what can be changed afterwards */
import { WorkflowStage } from '../model/workflow-types';
import { baseStepId, isRepairStageId, isExcavationNdtStageId } from '../../data/welding-step-ids';
import { DECISION_KEY, TYPE_KEY } from '../../data/signoff-type-forms';
import { definitionHas, hasStepActivation } from './signoff-type-form-rules';
import { WELD_BUILDUP_TYPE } from '../../data/signoff-types';

/* SAT/UNSAT is offered only when the selected Type form lists Inspection Results. */
export function hasDecision(stage: Pick<WorkflowStage, 'jointType' | 'id' | 'signoffType' | 'rejectToStage'>): boolean {
  return definitionHas(stage, DECISION_KEY);
}

/* UNSAT has nowhere to go on a step with no reject target, so it can't be signed */
export function unsatWithoutRejectTarget(stage: Pick<WorkflowStage, 'result' | 'rejectToStage'>): boolean {
  return stage.result === 'unsat' && !stage.rejectToStage;
}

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
   Decision/Type aren't in here because Correct never touches
   `result`/`inspectionType`/`signoffType` at all -- only `inputs`/`signoffInputs`. */
const ROUTING_LOCKED_FIELD_KEYS: Record<string, string[]> = {
  repair: ['repairType', 'allowableThicknessExceededN1', 'allowableThicknessExceededN23'],
  'fitup-insp': ['releaseToWelding'],
  fit: ['deferTack'],
};

export function isRoutingLockedField(stageId: string, key: string): boolean {
  return (ROUTING_LOCKED_FIELD_KEYS[isRepairStageId(stageId) ? 'repair' : baseStepId(stageId)] ?? []).includes(key);
}

/* routing-read fields an admin may still take off a Signoff Type Form, with what that does;
   the stored value then stays at the one the step starts with */
export const DEFINITION_REMOVAL_NOTES: Record<string, string> = {
  releaseToWelding: 'Unticked: every joint is released to welding and Fit-Up Release never comes up.',
  deferTack: 'Unticked: Tack is never deferred; Tack always follows Fit and Deferred Tack never comes up.',
};

/* routing-read fields on any other step: shown and saved there, but routing reads only the home step's */
const OTHER_STEP_NOTES: Record<string, string> = {
  releaseToWelding: "Only Fit-Up Insp's Release to welding decides Fit-Up Release; on this signoff type it's saved but routing ignores it.",
  deferTack: "Only Fit's Defer Tack decides whether Tack is deferred; on this signoff type it's saved but routing ignores it.",
};

/* fields drawn inside Affected Item */
const AFFECTED_ITEM_PART_NOTES: Record<string, string> = {
  affectedMicVerified1: 'Shown under Affected Item, beside the Joining Item while it is picked.',
  affectedMicVerified2: 'Shown under Affected Item, beside the Join To Item while it is picked.',
};

/* what the signoff section's fields and the joint's References show, and Inspection Results' routing */
const OWN_SPOT_NOTES: Record<string, string> = {
  type: "Shown when Admin > Signoff Type to Routing gives the routing options. No default there means it must be picked; picking another Type clears the form and loads that Type's definition.",
  decision: 'UNSAT can be signed only on a routing with a Reject routes to target (Admin > Routing Settings). While hidden, the signoff is accepted with no result.',
  references: "The joint's References (attached file names), drawn the width of the form.",
  signoffHistory: "The joint's History table, where the Layout list places it.",
};

/* what a field means on a Type's definition: where the panel draws it, or for a routing-read field,
   what taking it off does on its home step's Type or that routing ignores it on any other Type. The
   Types named after a step have that step's id as their value. Weld Build-Up is signed on the Fit
   step, so routing reads a Defer Tack there too: no note. */
export function definitionFieldNote(typeId: string, key: string): string {
  if (key in OWN_SPOT_NOTES) return OWN_SPOT_NOTES[key];
  if (key in AFFECTED_ITEM_PART_NOTES) return AFFECTED_ITEM_PART_NOTES[key];
  if (typeId === WELD_BUILDUP_TYPE) return '';
  if (isRoutingLockedField(typeId, key)) return DEFINITION_REMOVAL_NOTES[key] ?? '';
  return OTHER_STEP_NOTES[key] ?? '';
}

/* routing-read fields that can't be taken off a Type's definition */
export function isDefinitionLockedField(typeId: string, key: string): boolean {
  return isRoutingLockedField(typeId, key) && !(key in DEFINITION_REMOVAL_NOTES);
}
