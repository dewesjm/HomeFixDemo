/* The current settings of an open (unsigned) Repair, Excavation NDT, Engineering Hold or inserted
   routing, read the same way as when it was added (added-routings.ts, generic-insertion.ts).
   calculateRouting applies them. Its context (rejecting phase, routing and Type, source, parent
   Repair, continue at, sequence) is what happened on the joint and stays as saved. Undefined when
   the current settings can't give it a persona and Types (definition gone, inactive, or with no
   persona or Type), so it keeps the settings it has. */
import { Job } from '../../../data/jobs';
import { StageTemplate } from '../../model/stage-template';
import { WorkflowStage } from '../../model/workflow-types';
import { getAddedTemplate } from '../routing-settings-rules';
import { routingPersona } from '../routing-persona';
import { excavationTypeOptions, signoffTypeOptions } from '../../signoff-forms-logic/signoff-type-routing-rules';
import { isEngineeringHoldId, isExcavationNdtStageId, isRepairStageId, repairIdForExcavation, roundLabel } from '../../../data/welding-step-ids';

export interface AddedSettings {
  label: string;
  displayName?: string;
  role: string;
  rejectToStage: string;
  decisionLabel?: string;
  typeOptions?: StageTemplate['typeOptions'];
  definition?: StageTemplate;   /* an inserted routing's definition, which its rules are read from */
}

const usable = (t: StageTemplate | undefined): t is StageTemplate => !!t && (t.status ?? 'active') === 'active';
const signs = (role: string) => !!role && role !== 'View';

export function openAddedSettings(s: WorkflowStage, job: Job, stages: WorkflowStage[]): AddedSettings | undefined {
  const jt = job.jointType;
  if (s.insertion) {
    const definition = getAddedTemplate(jt, s.id);
    if (!usable(definition) || definition.classification !== 'added' || definition.lifecycle !== 'ordinary') return undefined;
    const { originPhase, originInspectionType } = s.insertion;
    const typeOptions = signoffTypeOptions(jt, definition.id, job, {}, originPhase ? originInspectionType : undefined);
    const role = routingPersona(definition, job);
    if (!signs(role) || !typeOptions?.length) return undefined;
    return {
      label: `${definition.displayName || definition.label} ${s.insertion.sequence}`, displayName: definition.displayName, role,
      rejectToStage: definition.rejectToStage ?? '', decisionLabel: definition.decisionLabel, typeOptions, definition: structuredClone(definition),
    };
  }
  if (isRepairStageId(s.id)) {
    const t = getAddedTemplate(jt, 'repair');
    if (!usable(t)) return undefined;
    const role = routingPersona(t, job);
    return signs(role) ? {
      label: roundLabel(t.displayName || t.label, s.id), displayName: t.displayName, role,
      rejectToStage: t.rejectToStage ?? '', decisionLabel: t.decisionLabel, typeOptions: signoffTypeOptions(jt, s.id, job),
    } : undefined;
  }
  if (isExcavationNdtStageId(s.id)) {
    const t = getAddedTemplate(jt, s.id);
    if (!usable(t)) return undefined;
    const repair = stages.find(r => r.id === repairIdForExcavation(s.id));
    const typeOptions = excavationTypeOptions(jt, job, repair?.inputs['originInspectionType'] ?? '', t.id);
    const role = routingPersona(t, job);
    if (!signs(role) || !typeOptions?.length) return undefined;
    return {
      label: roundLabel(t.label, s.id), displayName: t.displayName, role,
      rejectToStage: t.rejectToStage ?? '', decisionLabel: 'Inspection Results', typeOptions,
    };
  }
  if (isEngineeringHoldId(s.id)) {
    const t = getAddedTemplate(jt, 'engineering-hold');
    if (!usable(t)) return undefined;
    return {
      label: roundLabel(t.displayName || t.label, s.id), displayName: t.displayName, role: routingPersona(t, job),
      rejectToStage: t.rejectToStage ?? '', decisionLabel: t.decisionLabel, typeOptions: t.typeOptions,
    };
  }
  return undefined;
}
