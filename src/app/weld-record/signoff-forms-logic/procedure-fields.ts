/* The routing's weld procedure: its WTN is the field taking its options from EWACC > WTN, its GWP the
   field that WTN is Filtered by. Code needing the GWP+WTN pair (the WTN fill, weld overrides,
   descriptions, deviations) finds the fields this way, not by key. */
import { formInputFields } from './form-fields';
import { FormField } from '../catalogs/field-catalog';
import { WorkflowStage } from '../model/workflow-types';

export const WTN_SOURCE = 'EWACC > WTN';

export interface ProcedurePair { gwpField?: FormField; wtnField?: FormField; gwp: string; wtn: string }

/* the pair among `fields`, read from `inputs`; blank values when a field is missing */
export function procedurePairOf(fields: FormField[], inputs: Record<string, string>): ProcedurePair {
  const wtnField = fields.find(f => f.optionsFrom === WTN_SOURCE);
  const gwpField = wtnField?.filteredBy ? fields.find(f => f.key === wtnField.filteredBy) : undefined;
  return {
    gwpField, wtnField,
    gwp: gwpField ? inputs[gwpField.key] ?? '' : '',
    wtn: wtnField ? inputs[wtnField.key] ?? '' : '',
  };
}

/* the routing's pair, from its form's fields and values (or `inputs` in their place) */
export const procedurePair = (stage: WorkflowStage, inputs: Record<string, string> = stage.inputs): ProcedurePair =>
  procedurePairOf(formInputFields(stage), inputs);
