/* What else changes on a routing when one of its droplists changes: a field Filtered by it loses a
   value the new value isn't paired with (down the chain: GWP, WTN, Filler Metal Type/Size,
   filtered-by.ts), and the weld override values follow the GWP+WTN pair (procedure-fields.ts). Weld
   Process, PH/IP and NC actuals follow by their Prepopulated from rules (field-fill.ts, applied after
   the change). */
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { FormField } from '../catalogs/field-catalog';
import { WorkflowStage } from '../model/workflow-types';
import { Job } from '../../data/jobs';
import { isNumberOrNc } from '../../data/signoff-form-fields';
import { SHOW_WELD_OVERRIDES } from '../signoff-forms-logic/weld-fields';
import { isCopiedByRule } from '../signoff-forms-logic/field-fill';
import { filteredFieldsToClear } from '../signoff-forms-logic/filtered-by';
import { procedurePairOf } from '../signoff-forms-logic/procedure-fields';
import { keepsFilteredValue } from './stage-form';
import { getProcedureOverride } from '../../future/weld-engineering/procedure-service/procedure-usage';

export interface FieldChange { field: FormField; value: string }

const OVERRIDE_KEYS = ['overridePhMin', 'overridePhMax', 'overrideIpMin', 'overrideIpMax', 'overrideNote'] as const;

/* A select's new value plus everything it drives. A Filtered by field a rule copies into, or whose
   full list a Foreman Override opened, keeps its value. */
export function selectChangeCascade(stage: WorkflowStage, field: FormField, value: string, offListUnlocked: boolean, job?: Job): FieldChange[] {
  const fields = formInputFields(stage);
  const inputs = { ...stage.inputs, [field.key]: value };
  const cleared = filteredFieldsToClear(fields, inputs, field.key, job, keepsFilteredValue(stage, offListUnlocked));
  for (const f of cleared) inputs[f.key] = '';
  const changes: FieldChange[] = [{ field, value }, ...cleared.map(f => ({ field: f, value: '' }))];
  /* GWP+WTN identifies one Weld Engineering procedure; it sets the override values, never typed */
  const pair = procedurePairOf(fields, inputs);
  if (field.key === pair.gwpField?.key || field.key === pair.wtnField?.key) {
    const ov = SHOW_WELD_OVERRIDES ? getProcedureOverride(pair.gwp, pair.wtn) : undefined;
    for (const key of OVERRIDE_KEYS) {
      const f = fields.find(ff => ff.key === key);
      if (f && !isCopiedByRule(stage, key)) changes.push({ field: f, value: ov?.[key] ?? '' });
    }
  }
  return changes;
}

/* A typed value as saved: a Number or NC field's value trimmed, with nc as NC (a PH/IP requirement
   typed under an engineering override; its actuals follow by their fill rules) */
export function typedValue(field: FormField, raw: string): string {
  if (!isNumberOrNc(field)) return raw;
  return raw.trim().toUpperCase() === 'NC' ? 'NC' : raw.trim();
}
