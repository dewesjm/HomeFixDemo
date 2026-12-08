/* What each admin screen offers from the field catalog (field-catalog.ts), and the fields generated
   per routing from its Signoff Form rows:
   - Signoff Type to Routing and personas: JOINT_DETAIL_FIELDS, because they are decided as a routing is
     built, before Fabrication values exist
   - Signoff Type Forms and Additional Signoffs clauses: JOINT_AND_FABRICATION_FIELDS and
     allStepAnswerFields (form-condition-sections.ts); its field picker uses formFields() and its own
     form's fields use formFieldValues
   - Routing Settings: ROUTING_CONDITION_FIELDS, stepAnswerFieldsBefore, and This routing on Reject routes
     to and Then go to (stageConditionFields)
   - Qualifications, Attribute Code Exceptions (exceptionConditionFields) and Advanced Search: allStepAnswerFields

   Three kinds of generated field, each with its own key prefix:
   - Routing answers ('step.<routing id>.<field key>'): a field on some routing's form, blank until that
     routing is signed
   - Fixed answers (their own key, e.g. Defer Tack): routing answers built-in rules read by name
   - This routing ('self.<field key>'): the routing being rejected or finished, read by
     joint-conditions.ts from that routing itself */
import { Job, JointType } from '../../data/jobs';
import { getSignoffTypes } from '../../data/signoff-types';
import { isExcavationNdtStageId, isRepairStageId } from '../../data/welding-step-ids';
import { ConditionCatalogField, fieldCatalog, lookupCatalogField, RuleEntry, StageAnswers } from './field-catalog';

const YES_NO = ['Yes', 'No'];
const yesNo = (b: boolean) => b ? 'Yes' : 'No';

/* the catalog's rule rows (Joint Details, Calculated, Fabrication); Signoff Form rows are form inputs,
   not something a rule tests directly */
const RULE_ROWS = fieldCatalog().filter((f): f is RuleEntry => f.source !== 'Signoff Form');

/* a field's name in a droplist, Source first; Fabrication rows, routing answers and This routing already
   start with theirs. Rule text keeps the plain label. */
export function fieldChoiceLabel(f: { label: string; source?: string }): string {
  return f.source === 'Joint Details' || f.source === 'Calculated' ? `${f.source}: ${f.label}` : f.label;
}

/* a Calculated row without stepAnswer is worked out from the joint alone */
export const readsFabrication = (f: ConditionCatalogField | undefined): boolean =>
  f?.source === 'Fabrication' || (f?.source === 'Calculated' && !!f.stepAnswer);

/* fields known before Fabrication: Joint Details and the Calculated rows that read only the joint */
export const JOINT_DETAIL_FIELDS: ConditionCatalogField[] = RULE_ROWS.filter(f => f.source === 'Joint Details' || (f.source === 'Calculated' && !f.stepAnswer));
/* fields that need Fabrication: every Fabrication row and the Calculated rows that read it */
export const FABRICATION_DEPENDENT_FIELDS: ConditionCatalogField[] = RULE_ROWS.filter(readsFabrication);
/* Signoff Type to Routing's Enable when and Type Exceptions: Joint Details, and the Type of the
   inspection a routing goes back to (read from the routing itself) */
export const ENABLE_WHEN_FIELDS: ConditionCatalogField[] = [...JOINT_DETAIL_FIELDS, {
  key: 'self.returningInspectionType', label: 'This routing: Returning inspection Type', source: 'This routing',
  values: ['vt', '5x', 'mt', 'pt', 'ut', 'rt'], get: () => '',
}];
/* all rule rows */
export const JOINT_AND_FABRICATION_FIELDS: ConditionCatalogField[] = RULE_ROWS;
/* a rule row by key */
export const jointOrFabricationField = (key: string) => JOINT_AND_FABRICATION_FIELDS.find(f => f.key === key);

/* everything a Routing Settings rule can test apart from routing answers (step.<routing id>.<key>, below) */
export const ROUTING_CONDITION_FIELDS = JOINT_AND_FABRICATION_FIELDS;

/* a checkbox on a form stores 'yes' or blank, and reads Yes / No in every condition */
const CHECKBOX_VALUES = [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }];
/* the values a condition on a form field can pick: Yes/No for a checkbox, else the field's own choices
   (none = a typed value) */
export function formFieldValues(f: { type: string; options?: { label: string; value: string }[] }): { label: string; value: string }[] {
  return f.type === 'checkbox' ? CHECKBOX_VALUES : (f.options ?? []).map(o => ({ value: o.value, label: o.label }));
}

/* ── Routing answers: every routing's own fields, keyed 'step.<stageId>.<fieldKey>' ── */

/* the shape of a stage template these read */
interface StageShape {
  id?: string;
  classification?: 'numbered' | 'added';          /* added = put on the joint later (e.g. by a reject) */
  lifecycle?: string;                             /* 'ordinary', 'excavation', ... */
  insertion?: { originInspectionType?: string };  /* set on a routing added by an inspection's reject */
  typeOptions?: { label: string; value: string }[];   /* the Types this routing can be signed as */
}
/* a Routing Settings row: a stage template with its id and name */
interface StepTemplateShape extends StageShape { id: string; label: string }

/* One field on a routing's form, as the signoff form setup describes it. The functions below are
   registered with the templates to keep condition evaluation independent of form initialization. */
interface RoutingField { key: string; label: string; type: string; options?: { label: string; value: string }[]; ownFormSteps?: string[]; }
/* a routing's form fields for a joint type, and a number that changes whenever any form's setup changes
   (so cached lookups below know to rebuild); empty until registered */
let routingFields: (jointType: JointType, stageId: string, options?: StageShape['typeOptions']) => RoutingField[] = () => [];
let fieldsVersion: () => number = () => 0;
/* called once by routing-logic/routing-settings-rules.ts at load */
export function registerRoutingFields(fn: typeof routingFields, version: () => number) { routingFields = fn; fieldsVersion = version; }
/* a routing's form fields, for that routing's id and Types */
export const routingAnswerFields = (jointType: JointType, stage: StageShape) => routingFields(jointType, stage.id ?? '', stage.typeOptions);

/* routing-settings-rules.ts registers its templates at load (it imports this file, so it can't be imported
   back): a joint type's Routing Settings rows */
let stepTemplates: (jointType: JointType) => StepTemplateShape[] = () => [];
export function registerStepTemplates(fn: (jointType: JointType) => StepTemplateShape[]) { stepTemplates = fn; }

/* a routing's answer to one field as a condition field; blank until that routing is signed */
function answerField(t: StepTemplateShape, key: string, label: string, type: string,
    opts?: { label: string; value: string }[], signoff = false): ConditionCatalogField {
  const labels = new Map((opts ?? []).map(o => [o.value, o.label]));   /* stored value -> shown label */
  const checkbox = type === 'checkbox';
  return {
    key: `step.${t.id}.${key}`, label: `${t.label}: ${label}`, source: 'Routing answers', stepAnswer: true,
    values: checkbox ? YES_NO : (opts ?? []).map(o => o.value),
    valueLabel: checkbox ? undefined : v => labels.get(v) ?? v,
    get: (_: Job, stages: StageAnswers[]) => {
      /* only a signed copy of this routing counts */
      const s = stages.find(st => st.signed && st.id === t.id);
      if (!s) return '';
      /* the Type is kept on the stage, not among its field values */
      if (key === 'inspectionType') return s.inspectionType ?? '';
      /* look where the field is normally saved first, then the other place */
      const v = (signoff ? s.signoffInputs : s.inputs)[key] ?? (signoff ? s.inputs : s.signoffInputs)[key] ?? '';
      return checkbox ? yesNo(v === 'yes') : v;
    },
  };
}

/* one routing's answers as condition fields */
function answersOf(jointType: JointType, t: StepTemplateShape): ConditionCatalogField[] {
  const out: ConditionCatalogField[] = [];
  /* adds one field unless already added (a field can appear under several Types) */
  const add = (key: string, label: string, type: string, opts?: { label: string; value: string }[], signoff = false) => {
    if (!out.some(f => f.key === `step.${t.id}.${key}`)) out.push(answerField(t, key, label, type, opts, signoff));
  };
  /* the routing's Type, when it has more than one to pick from */
  if ((t.typeOptions?.length ?? 0) > 1) add('inspectionType', 'Type', 'select', t.typeOptions);
  /* then every field on its form */
  for (const f of routingAnswerFields(jointType, t)) add(f.key, f.label, f.type, f.options, !!f.ownFormSteps?.includes(t.id));
  return out;
}

/* a joint type's routings (id, label, fields), in routing order (Admin > Qualifications builds its sign-off fields from these) */
export const routingsInOrder = (jointType: JointType): StepTemplateShape[] => stepTemplates(jointType);

/* the answers of the routings before `stageId`, in routing order (what a rule on that routing can use);
   an unknown id gets every routing's answers */
export function stepAnswerFieldsBefore(jointType: JointType, stageId: string): ConditionCatalogField[] {
  const list = stepTemplates(jointType);
  const at = list.findIndex(t => t.id === stageId);
  return (at < 0 ? list : list.slice(0, at)).flatMap(t => answersOf(jointType, t));
}

/* every routing's answers, in routing order (Advanced Search) */
export function allStepAnswerFields(jointType: JointType): ConditionCatalogField[] {
  return stepTemplates(jointType).flatMap(t => answersOf(jointType, t));
}

/* a joint type's routings' answers, for looking a saved clause's field up by key. Cached per joint type
   and rebuilt when the Routing Settings rows or any form's setup change. */
const cache = new Map<JointType, { src: StepTemplateShape[]; fields: Map<string, ConditionCatalogField>; version: number }>();
function stepAnswerField(jointType: JointType, key: string): ConditionCatalogField | undefined {
  const src = stepTemplates(jointType);
  let entry = cache.get(jointType);
  if (entry?.src !== src || entry?.version !== fieldsVersion()) {
    const fields = new Map<string, ConditionCatalogField>();
    /* the first routing to have a key keeps it */
    for (const f of src.flatMap(t => answersOf(jointType, t))) if (!fields.has(f.key)) fields.set(f.key, f);
    entry = { src, fields, version: fieldsVersion() };
    cache.set(jointType, entry);
  }
  return entry.fields.get(key) ?? offFormAnswer(src, key);
}

/* A saved rule can read a routing's answer to a field no form of that routing lists any more (taken off
   on Signoff Type Forms): it still reads, as that field's Signoff Form Fields row describes it, so the
   rule keeps meaning what it did (a checkbox never answered reads No). */
function offFormAnswer(templates: StepTemplateShape[], key: string): ConditionCatalogField | undefined {
  const m = /^step\.(.+)\.([^.]+)$/.exec(key);
  const t = m && templates.find(r => r.id === m[1]);
  const row = m && lookupCatalogField(m[2]);
  return t && row ? answerField(t, row.key, row.label, row.type, row.options, !!row.ownFormSteps?.includes(t.id)) : undefined;
}

/* a saved clause's field, wherever in the catalog it lives; routing answers come from the joint type's routings */
export const catalogField = (key: string, jointType: JointType) =>
  ROUTING_CONDITION_FIELDS.find(f => f.key === key) ?? (key.startsWith('step.') ? stepAnswerField(jointType, key) : undefined);

/* a saved clause's field for rule text that isn't tied to a joint type (Signoff Type Forms, Checks,
   Additional Signoffs): Pipe's, else Structural's */
export const anyJointTypeField = (key: string) => catalogField(key, 'pipe') ?? catalogField(key, 'structural');

/* a routing's own answers a Reject routes to or Then go to rule can test: its Type, and every field.
   `get` returns blank here: joint-conditions.ts reads 'self.' keys from the routing itself. */
export function stageConditionFields(jointType: JointType, stage: StageShape): ConditionCatalogField[] {
  const out: ConditionCatalogField[] = [];
  /* adds one field unless already added */
  const add = (key: string, label: string, opts: { label: string; value: string }[]) => {
    if (out.some(f => f.key === `self.${key}`)) return;
    const labels = new Map(opts.map(o => [o.value, o.label]));
    out.push({ key: `self.${key}`, label: `This routing: ${label}`, source: 'This routing', values: opts.map(o => o.value),
      valueLabel: v => labels.get(v) ?? v, get: () => '' });
  };
  if (stage.typeOptions?.length) add('inspectionType', 'Type', stage.typeOptions);
  for (const f of routingAnswerFields(jointType, stage)) add(f.key, f.label, formFieldValues(f));   /* no options = a typed value */
  /* Repairs, Excavation NDT, routings added by a reject, and ordinary added routings also offer the
     Type of the inspection that failed (inspection-types.ts); all but Repairs also offer the Type
     performed here. Their choices are Blank plus the joint type's Signoff Types. */
  const repair = isRepairStageId(stage.id ?? '');
  if (repair || isExcavationNdtStageId(stage.id ?? '') || stage.insertion || (stage.classification === 'added' && stage.lifecycle === 'ordinary')) {
    const types = [{ label: 'Blank', value: '' }, ...getSignoffTypes(jointType).map(t => ({ label: t.label, value: t.value }))];
    add('originalInspectionType', 'Original rejecting inspection Type', types);
    if (!repair) add('performedInspectionType', 'Performed inspection Type', types);
  }
  return out;
}
