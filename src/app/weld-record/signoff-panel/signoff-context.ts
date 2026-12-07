/* What a page hands the sign-off form and its parts: the joint, its workflow, and the page's rules
   and actions for the step. The joint page hands the live step; History > Correct hands a copy of a
   signed step (history-page/rules/correction-context.ts). */
import { FormField } from '../catalogs/field-catalog';
import { Job } from '../../data/jobs';
import { Reference, WorkflowStage, StageResult, STAGE_RESULT_OPTIONS } from '../model/workflow-types';
import { HistoryRow } from '../history-page/rules/history-rows';

export interface SignoffContext {
  job: Job;
  wf: () => { stages: WorkflowStage[]; fabricationData: Record<string, string> };
  /* the joint's History, as the History screen shows it (Records Review) */
  history: () => HistoryRow[];
  /* the joint's References (file names), drawn where a step's Layout list places References */
  references: () => Reference[];
  selectedRouting: () => number;
  jobComplete: () => boolean;
  rejectedCount: () => number;
  resultOptions: typeof STAGE_RESULT_OPTIONS;
  /* History > Correct: the form leaves out References (the Correct window has its own) and Signoff
     History offers no Deprogress or Correct */
  correcting: boolean;

  // Methods
  canSign: (stage: WorkflowStage) => boolean;
  canSignType: (stage: WorkflowStage, type: string) => boolean;
  showRestrictedWorkflowActions: () => boolean;
  canChooseType: (stage: WorkflowStage, type: string) => boolean;
  canEditReferences: () => boolean;
  canUseForemanOverride: () => boolean;
  canReleaseEngineeringHold: () => boolean;
  canEnterEngineeringValues: () => boolean;
  /* the viewer can't sign this routing but may type its engineering values (Engineering) */
  engineeringEntryOnly: (stage: WorkflowStage) => boolean;
  editable: (stage: WorkflowStage) => boolean;
  inputsEditable: (stage: WorkflowStage, idx: number) => boolean;
  /* a failed Qualification Check locks the form (qual-check-lock.ts); the Type stays pickable */
  qualLocked: (stage: WorkflowStage) => boolean;
  /* a value the form shows but can't change here, by key (Type, Inspection Results (DECISION_KEY),
     Affected Item or a field): in Correct, everything that isn't correctable; never on the joint page */
  fixed: (stage: WorkflowStage, key: string) => boolean;
  visibleFields: (stage: WorkflowStage) => FormField[];
  visibleSignoffFields: (stage: WorkflowStage) => FormField[];
  fieldError: (stageId: string, fieldKey: string) => string | undefined;
  clearFieldError: (stageId: string, fieldKey: string) => void;
  inspectionTypeRequired: (stage: WorkflowStage) => boolean;
  routePreviewLabel: (stage: WorkflowStage) => string;
  holdNote: () => string;
  /* back to the list the joint was opened from, as after any signoff */
  leaveAfterSignoff: () => void;
  fieldWarning: (stage: WorkflowStage, fieldKey: string) => string;
  reportedDeviations: (stage: WorkflowStage) => string[];
  foremanOverride: (stage: WorkflowStage) => void;
  engineeringOverrideAvailable: (stage: WorkflowStage) => boolean;
  engineeringOverride: (stage: WorkflowStage) => void;
  removeForemanOverride: (stage: WorkflowStage, index: number) => void;
  /* a value saved on an earlier visit to an engineering override step, locked until a reason is given again */
  engineeringLocked: (stage: WorkflowStage, fieldKey: string) => boolean;
  /* a Foreman Override has the step: EWACC's fields offer their full lists */
  offListUnlocked: (stage: WorkflowStage) => boolean;

  // Actions
  stageInputBlur: (stage: WorkflowStage, field: FormField, value: string) => void;
  stageSelectChange: (stage: WorkflowStage, field: FormField, value: string | null) => void;
  blurSignoffField: (stage: WorkflowStage, field: FormField, value: string) => void;
  signoffSelectChange: (stage: WorkflowStage, field: FormField, value: string | null) => void;
  signoffCheckboxChange: (stage: WorkflowStage, field: FormField, checked: boolean) => void;
  toggleAffectedItem: (stage: WorkflowStage, item: string, event: Event) => void;
  onConsumableInsertChange: (stage: WorkflowStage, value: string) => void;
  setType: (stage: WorkflowStage, value: string) => void;
  setStageResult: (stage: WorkflowStage, result: StageResult) => void;
  signStage: (stage: WorkflowStage) => void;
  /* what stops Signoff that has no field on the form, once Signoff has been pressed */
  signBlockers: (stage: WorkflowStage) => string[];
  addReferences: (files: FileList) => void;
  removeReference: (id: string) => void;
  /* undo the joint's most recent sign-off (Records Review's Deprogress) */
  deprogress: (reason: string) => void;
}
