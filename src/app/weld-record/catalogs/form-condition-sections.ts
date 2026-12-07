/* The fields a form condition (conditions-logic/form-conditions.ts) offers in the condition editor, for
   Admin > Signoff Type Forms and Additional Signoffs: this form's fields, the routing itself, then
   Joint Details, Calculated, Fabrication and every routing's answers (blank until that routing is
   signed). A Prepopulated from rule reads only the step itself (`stepOnly`), so it offers this form
   and the routing's id and engineering override. */
import { EditorField, EditorSection } from '../conditions-logic/condition-fields';
import { selfKey } from '../conditions-logic/form-conditions';
import { ENGINEERING_OVERRIDE_KEY, INSPECTING_PROPERTY_KEY, REJECTED_PHASE_NQC_UTRT_KEY, REJECTED_PHASE_UTRT_KEY, ROUTING_ID_KEY } from '../signoff-forms-logic/stage-property-keys';
import { catalogSections } from './editor-sections';
import { JointType } from '../../data/jobs';
import { JOINT_AND_FABRICATION_FIELDS, allStepAnswerFields, formFieldValues } from './field-choices';

const YES = [{ value: 'yes', label: 'Yes' }];

/* the routing's own properties, each with its label in the field droplist and in rule text */
export const ROUTING_PROPERTY_LABELS: Record<string, string> = {
  [ROUTING_ID_KEY]: 'Routing ID',
  [ENGINEERING_OVERRIDE_KEY]: 'Engineering override',
  [REJECTED_PHASE_UTRT_KEY]: 'Rejected phase has RT/UT',
  [REJECTED_PHASE_NQC_UTRT_KEY]: 'Rejected phase has NQC RT/UT',
  [INSPECTING_PROPERTY_KEY]: 'Inspecting',
};

/* one of this form's fields as an editor field: Yes for a checkbox (unticked = is blank), else its
   own choices (none = a typed value) */
export function formEditorField(f: { key: string; label: string; type: string; options?: { label: string; value: string }[] }): EditorField {
  const options = formFieldValues(f).filter(o => o.value !== '');
  return { key: selfKey(f.key), label: f.label, ...(options.length ? { options } : {}) };
}

export function formConditionSections(formFields: EditorField[], stepOnly: boolean, jointType: JointType): EditorSection[] {
  const prop = (key: string, options?: typeof YES): EditorField =>
    ({ key: selfKey(key), label: ROUTING_PROPERTY_LABELS[key], ...(options ? { options } : {}) });
  const routing = [prop(ROUTING_ID_KEY), prop(ENGINEERING_OVERRIDE_KEY, YES)];
  if (stepOnly) return [{ name: 'This form', fields: formFields }, { name: 'This routing', fields: routing }].filter(s => s.fields.length);
  return [
    { name: 'This form', fields: formFields },
    { name: 'This routing', fields: [...routing, prop(INSPECTING_PROPERTY_KEY), prop(REJECTED_PHASE_UTRT_KEY, YES), prop(REJECTED_PHASE_NQC_UTRT_KEY, YES)] },
    ...catalogSections([...JOINT_AND_FABRICATION_FIELDS, ...allStepAnswerFields(jointType)]),
  ].filter(s => s.fields.length);
}
