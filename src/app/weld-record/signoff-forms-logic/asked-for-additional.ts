/* Fields a form asks for the routings its Additional Signoffs sign with it (Root's Yes signs Root NDT
   5X/VT): each field required right now on that routing's form, as the Type the rule records. Left out:
   fields this form's own definition lists, fields the rule's Records set, and read-only fields. The
   answers are saved on this routing and copied to the other one when it is signed (carried-inputs.ts). */
import { FormField } from '../catalogs/field-catalog';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { groupClauses } from '../conditions-logic/condition-group';
import { selfField } from '../conditions-logic/form-conditions';
import { additionalSignoffs } from './additional-signoffs';
import { formReader } from './condition-context';
import { definedFields } from './defined-fields';
import { drawnByOwnForm } from './signoff-parts';
import { getActivationForStep } from './signoff-type-form-rules';
import { typeValues } from './stage-rules';
import { FieldActivation } from '../../data/signoff-type-forms';
import { nextLine } from './definition-layout';

export interface AskedField {
  field: FormField;
  /* the width the other routing's form gives it */
  width?: number;
  /* this form's field it goes under: the last one the rule's When reads ('' = the end of the form) */
  after: string;
}

export function askedForAdditionalSignoffs(stage: WorkflowStage, job: Job | undefined, stages: WorkflowStage[], fab: Record<string, string>): AskedField[] {
  if (!job) return [];
  const ownKeys = getActivationForStep(stage).fields.map(a => a.key);
  const asked = new Map<string, AskedField>();
  for (const match of additionalSignoffs(stage, stages, job, fab)) {
    const asSigned = { ...match.stage, ...typeValues(match.type), inputs: { ...match.stage.inputs, ...match.records } };
    const read = groupClauses(match.when).map(c => selfField(c.field)).filter((k): k is string => !!k && ownKeys.includes(k));
    const after = ownKeys.filter(k => read.includes(k)).at(-1) ?? '';
    const widths = new Map(getActivationForStep(asSigned).fields.map(a => [a.key, a.width]));
    for (const field of definedFields(asSigned, formReader(asSigned, job, stages, fab))) {
      if (!field.required || field.disabled || ownKeys.includes(field.key) || field.key in match.records
        || drawnByOwnForm(stage, field.key) || asked.has(field.key)) continue;
      asked.set(field.key, { field, width: widths.get(field.key), after });
    }
  }
  return [...asked.values()];
}

/* the form's layout list with the asked fields placed: each on its own line under the field its rule
   reads (line numbers between that field's and the next), in the order asked, or at the end */
export function withAskedFields(items: FieldActivation[], asked: AskedField[]): FieldActivation[] {
  const entry = (a: AskedField, line: number): FieldActivation => ({ key: a.field.key, line, ...(a.width ? { width: a.width } : {}) });
  const placed = items.flatMap(item => {
    const under = asked.filter(a => a.after === item.key);
    const base = item.line ?? 0;
    return [item, ...under.map((a, i) => entry(a, base + (i + 1) / (under.length + 1)))];
  });
  const end = nextLine(items);
  const atEnd = asked.filter(a => !items.some(item => item.key === a.after)).map((a, i) => entry(a, end + i));
  return [...placed, ...atEnd];
}
