/* What a 'self.<key>' clause reads: the routing the rule belongs to. One reader for both kinds of rule,
   which read slightly different things:
   - routing rules (Routing Settings Included when / Reject / Then / Persona, Signoff Type to Routing,
     Attribute Code Exceptions; joint-conditions.ts): the Type, the original and performed inspection
     Types, then the routing's field values, then its sign-off values (Comments, Defer Tack, ...)
   - form rules (Signoff Type Forms, Additional Signoffs; signoff-forms-logic/condition-context.ts): the
     routing's id, engineering override, rejected-phase RT/UT flags, Inspecting, Inspection Results, the Type, then
     the routing's field values only
   Anything not found reads as blank. The two lists differ on purpose (AGENTS.md "Decided: don't flag in
   reviews"); making them the same would change which saved rules match. */
import { nqcStepId } from '../../data/welding-step-ids';
import {
  ENGINEERING_OVERRIDE_KEY, INSPECTING_PROPERTY_KEY, REJECTED_PHASE_NQC_UTRT_KEY, REJECTED_PHASE_UTRT_KEY, ROUTING_ID_KEY,
} from '../signoff-forms-logic/stage-property-keys';
import { inspectingValue } from '../signoff-forms-logic/inspecting';
import { InspectionContextStage, originalInspectionType, performedInspectionType } from './inspection-types';

export type SelfRule = 'routing' | 'form';

/* the part of a routing a 'self.' clause reads */
export interface SelfStage extends InspectionContextStage {
  /* its name, read by Inspecting on the routing it inspects */
  label?: string;
  displayName?: string;
  signoffInputs: Record<string, string>;
  result?: string | null;
  engineeringEntry?: boolean;
}

/* the routing's own properties a form rule reads ('yes' or blank for the flags); undefined for other keys */
function formProperty(stage: SelfStage, key: string, stages: SelfStage[]): string | undefined {
  if (key === ROUTING_ID_KEY) return stage.id;
  if (key === ENGINEERING_OVERRIDE_KEY) return stage.engineeringEntry ? 'yes' : '';
  const utrt = `${stage.inputs['originPhase'] ?? ''}-ndt-utrt`;
  if (key === REJECTED_PHASE_UTRT_KEY) return stages.some(s => s.id === utrt) ? 'yes' : '';
  if (key === REJECTED_PHASE_NQC_UTRT_KEY) return stages.some(s => s.id === nqcStepId(utrt)) ? 'yes' : '';
  if (key === 'result') return stage.result ?? '';
  if (key === INSPECTING_PROPERTY_KEY) return inspectingValue(stage, stages);
  return undefined;
}

/* the inspection Types a routing rule reads; undefined for other keys */
function routingInspectionType(stage: SelfStage, key: string, stages: SelfStage[]): string | undefined {
  if (key === 'originalInspectionType') return originalInspectionType(stage, stages);
  if (key === 'performedInspectionType') return performedInspectionType(stage);
  return undefined;
}

/* the value of 'self.<key>' on `stage`; no stage (a rule not on a reject or finish) reads blank */
export function selfValue(rule: SelfRule, stage: SelfStage | undefined, key: string, stages: SelfStage[]): string {
  if (!stage) return '';
  const special = rule === 'form' ? formProperty(stage, key, stages) : routingInspectionType(stage, key, stages);
  if (special !== undefined) return special;
  if (key === 'inspectionType') return stage.inspectionType ?? '';
  return stage.inputs[key] ?? (rule === 'routing' ? stage.signoffInputs[key] : undefined) ?? '';
}
