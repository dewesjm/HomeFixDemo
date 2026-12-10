/* A form's own fields: the ones its Signoff Type Form lists, as its rules say right now. */
import { FormField, lookupCatalogField } from '../catalogs/field-catalog';
import { WorkflowStage } from '../model/workflow-types';
import { FormReader, formConditionMatches } from '../conditions-logic/form-conditions';
import { getActivationForStep } from './signoff-type-form-rules';
import { effectiveDisabledIf, effectiveShowIf, isRequiredNow, requiredMessageProp } from './field-rules';
import { drawnByOwnForm } from './signoff-parts';

/* The definition's active fields whose Show when holds, each required and disabled as its rules say right now */
export function definedFields(stage: WorkflowStage, condCtx: FormReader): FormField[] {
  return getActivationForStep(stage).fields.flatMap(act => {
    const cat = lookupCatalogField(act.key);
    if (!cat || cat.inactive || drawnByOwnForm(stage, act.key)) return [];
    const show = effectiveShowIf(act);
    if (show && !formConditionMatches(show, condCtx)) return [];
    const disabledCond = effectiveDisabledIf(act);
    const disabled = !!disabledCond && formConditionMatches(disabledCond, condCtx);
    const method = condCtx('ndtRoot').toUpperCase();
    const inspectionQuestion = cat.key === 'performed5x' && (method === 'VT' || method === '5X') ? {
      label: `Did you perform ${method} inspection and was it successful?`,
      options: [{ label: `No I didn't perform ${method}`, value: 'no' }, { label: `Yes I performed ${method} and it was successful`, value: 'yes' }],
    } : {};
    return [{ ...cat, ...inspectionQuestion, required: isRequiredNow(act, condCtx), ...requiredMessageProp(act), ...(cat.disabled || disabled ? { disabled: true } : {}) }];
  });
}
