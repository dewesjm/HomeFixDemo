/* The answers a new routing starts with: every Checkbox field set to Starts checked (Admin > Signoff Form
   Fields) that one of the routing's Types lists on its Signoff Type Form starts ticked. */
import { getSignoffFormFields } from '../../data/signoff-form-fields';
import type { JointType } from '../../data/jobs';
import type { StageOption } from '../model/stage-template';
import { definitionHas } from './signoff-type-form-rules';

export function startingInputs(jointType: JointType, typeOptions: StageOption[] | undefined): Record<string, string> {
  const types = (typeOptions ?? []).map(o => o.value);
  const inputs: Record<string, string> = {};
  for (const f of getSignoffFormFields()) {
    if (f.type !== 'checkbox' || !f.startsChecked || f.inactive) continue;
    if (types.some(typeId => definitionHas({ jointType, typeId }, f.key))) inputs[f.key] = 'yes';
  }
  return inputs;
}
