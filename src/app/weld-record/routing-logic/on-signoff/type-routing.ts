/* A Type can sign a later routing. */
import { WorkflowStage } from '../../model/workflow-types';
import { typeSignsStep } from '../../signoff-forms-logic/signoff-type-routing-rules';
import { typeValues } from '../../signoff-forms-logic/stage-rules';

/* the later step a stage's Type signs (the Type's Signs step), or '' */
export function signedAsStep(stages: WorkflowStage[], stage: WorkflowStage): string {
  const target = typeSignsStep(stage.jointType, stage.id, stage.signoffType);
  if (!target) return '';
  const idx = stages.findIndex(s => s.id === stage.id);
  return stages.find((s, i) => i > idx && s.id === target)?.id ?? '';
}

/* sign `stageId` as the later step `targetId`: the target takes the values and is signed, and the
   steps between are passed. The step itself shows signed when it had an earlier signoff,
   else it's passed too (left off the Routing panel). */
export function signAsStep(stages: WorkflowStage[], stageId: string, targetId: string, signedAt: string, hadSignoff = false): WorkflowStage[] {
  const from = stages.findIndex(s => s.id === stageId);
  const to = stages.findIndex(s => s.id === targetId);
  const st = stages[from];
  const ownDefault = typeValues(st.typeOptions?.find(o => o.default)?.value ?? st.inspectionType);
  return stages.map((s, i) => {
    if (i === from) return hadSignoff
      ? { ...s, inputs: {}, signoffInputs: {}, ...ownDefault, outcome: s.outcome ?? 'accepted', signed: true, signedAt }
      : { ...s, inputs: {}, signoffInputs: {}, ...ownDefault, required: false };
    if (i > from && i < to) return s.signed ? s : { ...s, required: false };
    if (i === to) return { ...s, inputs: { ...st.inputs }, signoffInputs: { ...st.signoffInputs }, engineeringEntry: st.engineeringEntry, outcome: 'accepted', signed: true, signedAt };
    return s;
  });
}

/* a later step the same signoff also signs (the Type's Also signs), as `type`, SAT */
export function signAlso(stages: WorkflowStage[], stageId: string, type: string, signedAt: string | null,
  attribution?: WorkflowStage['attribution'], carried: Record<string, string> = {}): WorkflowStage[] {
  return stages.map(s => s.id === stageId
    ? { ...s, ...typeValues(type), inputs: { ...s.inputs, ...carried }, outcome: 'accepted' as const, signed: true, signedAt, attribution } : s);
}
