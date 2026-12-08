/* Routing preview: run the real routing rules without saving and explain their outcome. */
import { Job } from '../../../data/jobs';
import { WorkflowStage } from '../../model/workflow-types';
import { rejectionFieldKeys } from '../rejection';
import { formReader } from '../../signoff-forms-logic/condition-context';
import { drawnFieldRule } from '../../signoff-forms-logic/shown-fields';
import { isEngineeringHoldId } from '../../../data/welding-step-ids';
import { closesJoint } from '../current-routing';

export type SignoffPreview = (outcome?: WorkflowStage['outcome']) => { target: WorkflowStage | undefined; reasons: string[] };

/* whether a field the routing's Rejected when reads is on the form and still blank, so whether the
   signoff will be rejected isn't known yet */
function rejectionUndecided(job: Job, stages: WorkflowStage[], stage: WorkflowStage, fab: Record<string, string>): boolean {
  const ctx = formReader(stage, job, stages, fab);
  return rejectionFieldKeys(stage).some(k => drawnFieldRule(stage, ctx, k).shown && !(stage.inputs[k] ?? stage.signoffInputs[k] ?? '').trim());
}

/* The preview for `stage`, '' when there's nothing to say. While rejection is undecided it shows both outcomes. */
export function routePreviewLabel(job: Job, stages: WorkflowStage[], stage: WorkflowStage, activeId: string | null, preview: SignoffPreview, fab: Record<string, string> = {}): string {
  if (stage.signed || stage.id !== activeId || closesJoint(stage.id) || isEngineeringHoldId(stage.id)) return '';
  const from = stages.findIndex(s => s.id === stage.id);
  const phrase = (when: string, outcome?: WorkflowStage['outcome']) => {
    const { target, reasons } = preview(outcome);
    const why = `Why: ${reasons.length ? reasons.join('; ') : 'no special conditions'}.`;
    if (!target) return `${when}, the joint is complete. ${why}`;
    if (target.id === stage.id) return `${when}, the joint stays at ${stage.label}. ${why}`;
    if (target.label === stage.label) return `${when}, this routes to another ${stage.label}. ${why}`;
    const back = stages.findIndex(s => s.id === target.id);
    return `${when}, this routes ${back >= 0 && back < from ? 'back ' : ''}to ${target.label}. ${why}`;
  };
  if (rejectionUndecided(job, stages, stage, fab)) return `${phrase('If accepted', 'accepted')} ${phrase('If rejected', 'rejected')}`;
  return phrase('On signoff');
}
