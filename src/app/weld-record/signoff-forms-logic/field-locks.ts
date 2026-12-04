/* Which fields on a step the user can't type into: a field whose Disabled when rule holds, such as
   Weld Process and PH/IP (prepopulated from the WTN) unless an engineering override has the step, or
   an actual while its requirement is NC */
import { formInputFields } from './form-fields';
import { WorkflowStage } from '../model/workflow-types';
import { formConditionMatches, readsSelfOnly } from '../conditions-logic/form-conditions';
import { NEEDS_OTHER_ROUTINGS } from './stage-property-keys';
import { ACTUAL_REQUIREMENT } from './weld-fields';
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
const LIMIT_KEYS = new Set(Object.values(ACTUAL_REQUIREMENT));

/* PH/IP limits shown as plain text: the overrides, and a requirement while it's disabled (prepopulated
   from the WTN; an engineering override types them instead) */
export function isReadonlyLimit(stage: WorkflowStage, key: string): boolean {
  return OVERRIDE_KEYS.has(key) || (LIMIT_KEYS.has(key) && isDisabledByOwnRule(stage, key));
}

/* true when the user can actually type or choose a value for this field */
export function isUserEditable(stage: WorkflowStage, f: { key: string; disabled?: boolean }): boolean {
  return f.key !== 'qualificationCheck' && !isReadonlyLimit(stage, f.key) && !isFieldLocked(stage, f);
}
