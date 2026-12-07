/* History > Correct: the sign-off form's context (signoff-panel/signoff-context.ts) for a draft copy
   of a signed step. Edits change only the draft; the fields a correction may change
   (correctableFields, on the draft) stay open and everything else shows disabled. Nothing here signs,
   routes or records: the Correct window saves the draft's changes through correctRouting. */
import { FormField } from '../../catalogs/field-catalog';
import { Job } from '../../../data/jobs';
import { JobWorkflow, Reference, STAGE_RESULT_OPTIONS, WorkflowStage } from '../../model/workflow-types';
import { SignoffContext } from '../../signoff-panel/signoff-context';
import { visibleSignoffFields } from '../../signoff-forms-logic/shown-fields';
import { visibleStageFields } from '../../signoff-validation-logic/stage-form';
import { formatError } from '../../signoff-validation-logic/field-format';
import { CorrectionEdits, correctableFields, correctionCheckErrors } from '../../signoff-validation-logic/correction-checks';
import { historyRows } from './history-rows';

export interface CorrectionSource {
  job: Job;
  /* the joint as stored */
  wf: () => JobWorkflow;
  /* the step as signed */
  original: () => WorkflowStage;
  /* the copy being corrected; set replaces it */
  draft: () => WorkflowStage;
  setDraft: (stage: WorkflowStage) => void;
}

/* the joint's routings with the draft in place of the signed step */
function stagesWithDraft(src: CorrectionSource): WorkflowStage[] {
  const d = src.draft();
  return src.wf().stages.map(s => (s.id === d.id ? d : s));
}

/* the correctable fields on the draft, by where they are stored */
export function draftCorrectable(src: CorrectionSource): { inputs: FormField[]; signoffInputs: FormField[] } {
  return correctableFields(src.draft(), src.job, stagesWithDraft(src), src.wf().fabricationData);
}

/* the draft's values that differ from the signed step, on correctable fields only */
export function draftChanges(src: CorrectionSource): CorrectionEdits {
  const fields = draftCorrectable(src), d = src.draft(), o = src.original();
  const pick = (list: FormField[], group: 'inputs' | 'signoffInputs') => Object.fromEntries(list
    .filter(f => (d[group][f.key] ?? '') !== (o[group][f.key] ?? ''))
    .map(f => [f.key, d[group][f.key] ?? '']));
  return { inputs: pick(fields.inputs, 'inputs'), signoffInputs: pick(fields.signoffInputs, 'signoffInputs') };
}

/* each changed field's problem: its Format, else its first failing Check; keyed by field key */
export function draftProblems(src: CorrectionSource): Record<string, string> {
  const fields = draftCorrectable(src), d = src.draft();
  const checks = correctionCheckErrors(src.original(), src.job, src.wf().stages, src.wf().fabricationData, fields, draftChanges(src));
  const out: Record<string, string> = {};
  for (const group of ['inputs', 'signoffInputs'] as const) {
    for (const f of fields[group]) {
      const err = formatError(f, d[group][f.key] ?? '') || checks[f.key];
      if (err) out[f.key] = err;
    }
  }
  return out;
}

export function correctionContext(src: CorrectionSource, references: () => Reference[]): SignoffContext {
  const fab = () => src.wf().fabricationData;
  const setValue = (group: 'inputs' | 'signoffInputs', key: string, value: string) => {
    const d = src.draft();
    src.setDraft({ ...d, [group]: { ...d[group], [key]: value } });
  };
  const correctable = (key: string) => {
    const f = draftCorrectable(src);
    return [...f.inputs, ...f.signoffInputs].some(field => field.key === key);
  };
  const none = () => { /* nothing to do in Correct */ };
  return {
    job: src.job,
    wf: () => ({ stages: stagesWithDraft(src), fabricationData: fab() }),
    history: () => historyRows(src.wf(), src.job),
    references,
    selectedRouting: () => -1,
    jobComplete: () => false,
    rejectedCount: () => 0,
    resultOptions: STAGE_RESULT_OPTIONS,
    correcting: true,
    canSign: () => false,
    canSignType: () => false,
    showRestrictedWorkflowActions: () => false,
    canChooseType: () => false,
    canEditReferences: () => false,
    canUseForemanOverride: () => false,
    canReleaseEngineeringHold: () => false,
    canEnterEngineeringValues: () => false,
    engineeringEntryOnly: () => false,
    editable: () => true,
    inputsEditable: () => true,
    qualLocked: () => false,
    fixed: (_s, key) => !correctable(key),
    visibleFields: (s) => visibleStageFields(s, { job: src.job, stages: stagesWithDraft(src), offListUnlocked: false, fab: fab() }),
    visibleSignoffFields: (s) => visibleSignoffFields(s, src.job, fab(), stagesWithDraft(src)),
    fieldError: (_sid, key) => draftProblems(src)[key],
    clearFieldError: none,
    inspectionTypeRequired: () => false,
    routePreviewLabel: () => '',
    holdNote: () => '',
    leaveAfterSignoff: none,
    fieldWarning: () => '',
    reportedDeviations: () => [],
    foremanOverride: none,
    engineeringOverrideAvailable: () => false,
    engineeringOverride: none,
    removeForemanOverride: none,
    engineeringLocked: () => false,
    offListUnlocked: () => false,
    stageInputBlur: (_s, f, v) => setValue('inputs', f.key, v),
    stageSelectChange: (_s, f, v) => setValue('inputs', f.key, v ?? ''),
    blurSignoffField: (_s, f, v) => setValue('signoffInputs', f.key, v),
    signoffSelectChange: (_s, f, v) => setValue('signoffInputs', f.key, v ?? ''),
    signoffCheckboxChange: (_s, f, c) => setValue('signoffInputs', f.key, c ? 'yes' : ''),
    toggleAffectedItem: none,
    onConsumableInsertChange: (_s, v) => setValue('inputs', 'consumableInsertOnly', v),
    setType: none,
    setStageResult: none,
    signStage: none,
    signBlockers: () => [],
    addReferences: none,
    removeReference: none,
    deprogress: none,
  };
}
