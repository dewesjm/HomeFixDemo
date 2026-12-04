/* History > Correct: the Checks (field-checks.ts) on a signed step's values as corrected. A changed
   field is checked, and so is a field whose Checks compare with a changed field (e.g. Actual PH Max
   when Actual PH Min changes). Fields nobody touched keep the values they were signed with, so a
   Check added since then does not stop an unrelated correction. Used by the Correct dialog and by
   JointRecordEditsService.correctRouting. */
import { FormField } from '../catalogs/field-catalog';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { buildConditionContext } from '../signoff-forms-logic/condition-context';
import { fieldsCheckedAgainst, stageCheckError } from './field-checks';

export interface CorrectionEdits { inputs: Record<string, string>; signoffInputs: Record<string, string> }

/* each field's Check error on the corrected step, keyed by field key; empty = none */
export function correctionCheckErrors(stage: WorkflowStage, job: Job | undefined, stages: WorkflowStage[], fab: Record<string, string>,
    fields: { inputs: FormField[]; signoffInputs: FormField[] }, edits: CorrectionEdits): Record<string, string> {
  const corrected: WorkflowStage = {
    ...stage,
    inputs: { ...stage.inputs, ...edits.inputs },
    signoffInputs: { ...stage.signoffInputs, ...edits.signoffInputs },
  };
  const changed = [...Object.keys(edits.inputs), ...Object.keys(edits.signoffInputs)];
  const allKeys = [...fields.inputs, ...fields.signoffInputs].map(f => f.key);
  const toCheck = new Set([...changed, ...changed.flatMap(k => fieldsCheckedAgainst(corrected, k, allKeys))]);
  const ctx = buildConditionContext(corrected, job, stages.map(s => (s.id === stage.id ? corrected : s)), fab);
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
