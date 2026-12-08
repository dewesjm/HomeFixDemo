/* Which fields on a step the user can't type into: a field whose Disabled when rule holds, such as
   Weld Process and PH/IP (prepopulated from the WTN) unless an engineering override has the step, or
   an actual while its requirement is NC (the starting rules, Admin > Signoff Type Forms) */
import { formInputFields } from './form-fields';
import { WorkflowStage } from '../model/workflow-types';
import { formConditionMatches, readsSelfOnly } from '../conditions-logic/form-conditions';
import { NEEDS_OTHER_ROUTINGS } from './stage-property-keys';
import { fieldActivation } from './signoff-type-form-rules';
import { effectiveDisabledIf } from './field-rules';
import { stepOnlyReader } from './condition-context';

/* Disabled by a rule that reads only the step (its fields, its id, the engineering override), so it can be checked from the step alone. A rule
   that reads the joint or another step is checked where the fields are built (definedFields sets
   the field's `disabled`). */
export function isDisabledByOwnRule(stage: WorkflowStage, key: string): boolean {
  if (!formInputFields(stage).some(f => f.key === key)) return false;
  const cond = effectiveDisabledIf(fieldActivation(stage, key));
  return !!cond && readsSelfOnly(cond, NEEDS_OTHER_ROUTINGS) && formConditionMatches(cond, stepOnlyReader(stage));
}

export function isFieldLocked(stage: WorkflowStage, f: { key: string; disabled?: boolean }): boolean {
  return !!f.disabled || isDisabledByOwnRule(stage, f.key);
}

/* the override values (switched off, see SHOW_WELD_OVERRIDES) come from the WTN and are never typed */
const OVERRIDE_KEYS = new Set(['overridePhMin', 'overridePhMax', 'overrideIpMin', 'overrideIpMax', 'overrideNote']);

/* shown as plain text instead of a box: the overrides, and a Text field while its own Disabled when
   rule holds (e.g. PH/IP prepopulated from the WTN, an actual while its requirement is NC) */
export function isReadonlyText(stage: WorkflowStage, key: string): boolean {
  if (OVERRIDE_KEYS.has(key)) return true;
  return formInputFields(stage).find(f => f.key === key)?.type === 'text' && isDisabledByOwnRule(stage, key);
}

/* true when the user can actually type or choose a value for this field */
export function isUserEditable(stage: WorkflowStage, f: { key: string; disabled?: boolean }): boolean {
  return f.key !== 'qualificationCheck' && !isReadonlyText(stage, f.key) && !isFieldLocked(stage, f);
}
