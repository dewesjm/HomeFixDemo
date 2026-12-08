/* History > Correct: which fields a correction may change (correctableFields), and the Checks
   (field-checks.ts) on a signed step's values as corrected. A changed
   field is checked, and so is a field whose Checks compare with a changed field (e.g. Actual PH Max
   when Actual PH Min changes). Fields nobody touched keep the values they were signed with, so a
   Check added since then does not stop an unrelated correction. Used by the Correct dialog and by
   JointRecordEditsService.correctRouting. */
import { FormField } from '../catalogs/field-catalog';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { formReader } from '../signoff-forms-logic/condition-context';
import { fieldsCheckedAgainst, stageCheckError } from './field-checks';
import { fieldsShown, visibleSignoffFields } from '../signoff-forms-logic/shown-fields';
import { isUserEditable } from '../signoff-forms-logic/field-locks';
import { isRoutingLockedField } from '../signoff-forms-logic/stage-rules';
import { readsRejection } from '../routing-logic/rejection';
import { readsIncludedWhen } from '../routing-logic/included-when-reads';

export interface CorrectionEdits { inputs: Record<string, string>; signoffInputs: Record<string, string> }

/* The fields a correction may change on the step as it reads now (pass the step as corrected, so a
   field another correction shows counts): shown, typed or chosen by the user, and not one that drove
   routing when the step was signed (a routing-read field, or one its Rejected when or an Included when reads) */
export function correctableFields(stage: WorkflowStage, job: Job, stages: WorkflowStage[], fab: Record<string, string>):
    { inputs: FormField[]; signoffInputs: FormField[] } {
  const open = (f: FormField) => !isRoutingLockedField(stage.id, f.key) && !readsRejection(stage, f.key) && !readsIncludedWhen(stage, f.key);
  return {
    inputs: fieldsShown(stage, job, stages, fab).filter(f => isUserEditable(stage, f) && open(f)),
    signoffInputs: visibleSignoffFields(stage, job, fab, stages).filter(f => !f.disabled && open(f)),
  };
}

/* the step with the corrected values in place, in the joint's routings */
export function correctedStage(stage: WorkflowStage, stages: WorkflowStage[], edits: Partial<CorrectionEdits>):
    { stage: WorkflowStage; stages: WorkflowStage[] } {
  const corrected: WorkflowStage = {
    ...stage,
    inputs: { ...stage.inputs, ...edits.inputs },
    signoffInputs: { ...stage.signoffInputs, ...edits.signoffInputs },
  };
  return { stage: corrected, stages: stages.map(s => (s.id === stage.id ? corrected : s)) };
}

/* each field's Check error on the corrected step, keyed by field key; empty = none */
export function correctionCheckErrors(stage: WorkflowStage, job: Job | undefined, stages: WorkflowStage[], fab: Record<string, string>,
    fields: { inputs: FormField[]; signoffInputs: FormField[] }, edits: CorrectionEdits): Record<string, string> {
  const { stage: corrected, stages: correctedStages } = correctedStage(stage, stages, edits);
  const changed = [...Object.keys(edits.inputs), ...Object.keys(edits.signoffInputs)];
  const allKeys = [...fields.inputs, ...fields.signoffInputs].map(f => f.key);
  const toCheck = new Set([...changed, ...changed.flatMap(k => fieldsCheckedAgainst(corrected, k, allKeys))]);
  const ctx = formReader(corrected, job, correctedStages, fab);
  const errors: Record<string, string> = {};
  for (const group of ['inputs', 'signoffInputs'] as const) {
    for (const f of fields[group]) {
      if (!toCheck.has(f.key)) continue;
      const err = stageCheckError(corrected, f, corrected[group][f.key], ctx);
      if (err) errors[f.key] = err;
    }
  }
  return errors;
}
