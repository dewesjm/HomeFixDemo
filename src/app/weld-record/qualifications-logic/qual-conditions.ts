/* Qual conditions (Admin > Qualifications). Two kinds of row:
   - "when <clauses>, signoff type <type>, require <group>": the clauses are an AND/OR group
     (conditions-logic/condition-group.ts), the requirement an AND/OR group of quals (qual-requirements.ts).
     Each row applies to exactly one Signoff Type, so a requirement on several Types is one row each,
     and nothing applies until the step's Type is picked. Joint Details fields are checked
     on every step of that Type with a Qualification Check; Fabrication and routing answers
     apply once entered or signed, as in Routing Settings; sign-off fields are read from the step
     being checked, so they apply once they're filled in. Only fields on a form with a Qualification
     Check are offered as sign-off fields; a saved clause on any other one never matches.
   - "when User is <person>, holds <quals>" (a When of just that one clause): the quals that person holds. There's no login, so the
     check always runs as SELF, the testing entry: give SELF quals to test with. Named people are
     how it would look with real users.
   This is the only place quals are required or held. The rows, their starting values, load and save
   are in data/qualifications.ts; this file keeps the live rows and the rules that read them. */
import { stepFieldConfigVersion } from '../../data/signoff-type-forms';
import { computed, signal } from '@angular/core';
import { QualCondition, SELF, USER_FIELD, defaultQualConditions, loadQualConditions, saveQualConditions } from '../../data/qualifications';
import { Job } from '../../data/jobs';
import { PEOPLE } from '../../data/people';
import { ConditionCatalogField, StageAnswers } from '../catalogs/field-catalog';
import { JOINT_AND_FABRICATION_FIELDS, allStepAnswerFields, fieldChoiceLabel, routingsInOrder, routingAnswerFields } from '../catalogs/field-choices';
import { ConditionGroup, GroupClause, clauseWords, groupMatches, groupText, isGroup } from '../conditions-logic/condition-group';
import { ConditionOption, EditorSection } from '../conditions-logic/condition-fields';
import { QualGroup, cloneGroup, qualsIn, requirementText } from './qual-requirements';

/* the step being checked; its fields are blank until filled in */
interface ConditionStep {
  id?: string;
  inputs?: Record<string, string>;
  signoffInputs?: Record<string, string>;
  inspectionType?: string;
}

interface ConditionSubject { job: Job; step: ConditionStep; fab?: Record<string, string>; stages?: StageAnswers[]; }

export interface ConditionField {
  key: string;
  label: string;
  group: 'Joint Details' | 'Calculated' | 'Fabrication' | 'Routing answers' | 'Sign-off' | 'User';
  /* read from the joint alone, so a blank value still counts as an answer */
  jointOnly?: boolean;
  /* set in its own Signoff Type column, so not offered in the When (old clauses still match) */
  ownColumn?: boolean;
  /* not on any form with a Qualification Check, so not offered and never matched (old clauses still show) */
  unavailable?: boolean;
  /* the values to offer; none = the value is typed (compared whole, any case) */
  options: () => ConditionOption[];
  valueLabel: (value: string) => string;
  get: (s: ConditionSubject) => string;
}

/* sign-off field keys: 'step:<field key>' ('step:inspectionType' = the step's Type, 'step:id' = the step) */
const STEP_PREFIX = 'step:';
const TYPE_FIELD = `${STEP_PREFIX}inspectionType`;

const plain = (values: string[]): ConditionOption[] => values.map(v => ({ value: v, label: v }));

/* a condition catalog field as a Qualifications field */
function fromCatalog(f: ConditionCatalogField): ConditionField {
  const valueLabel = (v: string) => f.valueLabel?.(v) ?? v;
  return { key: f.key, label: f.label, group: f.source as ConditionField['group'], jointOnly: !f.stepAnswer, valueLabel,
    options: () => f.values.map(value => ({ value, label: valueLabel(value) })), get: s => f.get(s.job, s.stages ?? [], s.fab) };
}

/* the condition catalog: Joint Details, Fabrication and every routing's answers (Fit-Up Insp's Release
   to welding is listed under both its regular and NQC routing, and offered once) */
function catalogFields(): ConditionField[] {
  const answers = new Map(allStepAnswerFields(QUAL_JOINT_TYPE).map(f => [f.key, f]));
  return [...JOINT_AND_FABRICATION_FIELDS, ...answers.values()].map(fromCatalog);
}

const QUAL_CHECK_KEY = 'qualificationCheck';
/* Admin > Qualifications is shared by every joint type; its routing fields are Pipe's for now */
const QUAL_JOINT_TYPE = 'pipe' as const;
/* the step itself, then every field any step has (Type, fields, sign-off fields), once per key with
   the first label. What's offered comes from the steps with a Qualification Check, the only place
   these rows are checked; labels come from every step so old clauses still read properly. */
function signoffFields(): ConditionField[] {
  const steps = routingsInOrder(QUAL_JOINT_TYPE);
  const hasCheck = (t: typeof steps[number]) => routingAnswerFields(QUAL_JOINT_TYPE, t).some(f => f.key === QUAL_CHECK_KEY);
  const toOptions = (m: Map<string, string>) => [...m].map(([value, label]) => ({ value, label }));
  const out: ConditionField[] = [{
    key: `${STEP_PREFIX}id`, label: 'Routing', group: 'Sign-off',
    options: () => steps.filter(hasCheck).map(t => ({ value: t.id, label: t.label })),
    valueLabel: v => steps.find(t => t.id === v)?.label ?? v,
    get: s => s.step.id ?? '',
  }];
  const byKey = new Map<string, { label: string; checkbox: boolean; onForm: boolean; options: Map<string, string>; offered: Map<string, string> }>();
  const add = (key: string, label: string, type: string, onForm: boolean, opts: ConditionOption[] = []) => {
    const e = byKey.get(key) ?? { label, checkbox: type === 'checkbox', onForm: false, options: new Map<string, string>(), offered: new Map<string, string>() };
    byKey.set(key, e);
    e.onForm ||= onForm;
    for (const o of opts) {
      if (!e.options.has(o.value)) e.options.set(o.value, o.label);
      if (onForm && !e.offered.has(o.value)) e.offered.set(o.value, o.label);
    }
  };
  for (const t of steps) {
    const onForm = hasCheck(t);
    if (t.typeOptions?.length) add('inspectionType', 'Type', 'select', onForm, t.typeOptions);
    for (const f of routingAnswerFields(QUAL_JOINT_TYPE, t)) add(f.key, f.label, f.type, onForm, f.options);
  }
  for (const [key, e] of byKey) {
    out.push({
      key: STEP_PREFIX + key, label: e.label, group: 'Sign-off', ownColumn: key === 'inspectionType',
      unavailable: key === QUAL_CHECK_KEY || !e.onForm,
      options: () => e.checkbox ? plain(['Yes', 'No']) : toOptions(e.onForm ? e.offered : e.options),
      valueLabel: v => e.options.get(v) ?? v,
      get: s => {
        if (key === 'inspectionType') return s.step.inspectionType ?? '';
        const v = s.step.inputs?.[key] ?? s.step.signoffInputs?.[key] ?? '';
        return e.checkbox ? (v === 'yes' ? 'Yes' : 'No') : v;
      },
    });
  }
  return out;
}

const userField: ConditionField = {
  key: USER_FIELD, label: 'User', group: 'User',
  options: () => plain([SELF, ...new Set(PEOPLE.map(p => `${p.first} ${p.last}`))]),
  valueLabel: v => v,
  get: () => SELF,
};

/* rebuilt whenever the (admin-editable) step templates change, since sign-off fields come from them */
let cache: { steps: unknown; version: number; fields: ConditionField[] } | null = null;
export function conditionFields(): ConditionField[] {
  const steps = routingsInOrder(QUAL_JOINT_TYPE);
  if (cache?.steps !== steps || cache?.version !== stepFieldConfigVersion()) cache = { steps, version: stepFieldConfigVersion(), fields: [...catalogFields(), ...signoffFields(), userField] };
  return cache.fields;
}

export function conditionField(key: string): ConditionField | undefined {
  return conditionFields().find(f => f.key === key);
}

const FIELD_GROUPS: ConditionField['group'][] = ['Joint Details', 'Calculated', 'Fabrication', 'Routing answers', 'Sign-off', 'User'];

/* the When editor's fields: Type has its own Signoff Type column, and fields off the Qualification Check
   forms can't match, so neither is offered (a clause saved with one still shows it); User only as the
   When's one clause */
export function conditionSections(): EditorSection[] {
  return FIELD_GROUPS.map(name => ({ name, fields: conditionFields().filter(f => f.group === name).map(f => {
    const options = f.options();
    return { key: f.key, label: fieldChoiceLabel({ label: f.label, source: f.group }), ...(options.length ? { options } : {}),
      hidden: !!(f.ownColumn || f.unavailable), alone: f.key === USER_FIELD };
  }) }));
}

/* the person a User row is for; null on a requirement row */
export function userOf(c: QualCondition): string | null {
  const [t] = c.when.items;
  return c.when.items.length === 1 && !isGroup(t) && t.field === USER_FIELD ? t.value ?? '' : null;
}

/* e.g. "Type is VT", "Weld Color is not Straw" */
function clauseText(c: GroupClause): string {
  const f = conditionField(c.field);
  return clauseWords(c, f?.label ?? c.field, v => f?.valueLabel(v) ?? v);
}

/* an empty When applies to every joint of the row's Type */
export const conditionWhenText = (c: QualCondition) =>
  c.when.items.length ? groupText(c.when, clauseText) : c.type ? 'Always' : '';

/* every Signoff Type a row can apply to */
export const signoffTypeChoices = (): ConditionOption[] => conditionField(TYPE_FIELD)?.options() ?? [];

export const signoffTypeLabel = (value: string) => conditionField(TYPE_FIELD)?.valueLabel(value) ?? value;

export const conditionTypeText = (c: QualCondition) => c.type ? signoffTypeLabel(c.type) : '';

/* what a saved row uses that no form with a Qualification Check has, so that part can never match */
export function notOnCheckForm(c: QualCondition): string[] {
  if (userOf(c) !== null) return [];
  const fields = (g: ConditionGroup): string[] => g.items.flatMap(t => {
    if (isGroup(t)) return fields(t);
    const f = conditionField(t.field);
    return !f || f.unavailable ? [f?.label ?? t.field] : [];
  });
  const offered = signoffTypeChoices().some(o => o.value === c.type);
  return [...new Set([...fields(c.when), ...(c.type && !offered ? [signoffTypeLabel(c.type)] : [])])];
}

/* the step's Type must be the row's, and the When must match (an empty one always does; an empty
   nested group matches nothing). Has attribute code reads every slot, joined by commas. */
function applies(c: QualCondition, valueOf: (field: string) => string | undefined): boolean {
  if (!c.type || c.type !== valueOf(TYPE_FIELD)) return false;
  const read = (field: string) => {
    const value = valueOf(field);
    return field === 'attributeCodes' && value !== undefined ? value.split(',') : value;
  };
  return !c.when.items.length || groupMatches(c.when, read, false);
}

/* the saved rows; null until the rows are first saved */
const savedConditions = signal<QualCondition[] | null>(loadQualConditions());

/* the saved rows, else the starting rows for every Type with a Qualification Check. The starting rows
   are built when read, not when this file loads: the Types come from the routing templates, which may
   not be registered yet at load time. */
export function qualConditions(): QualCondition[] {
  return savedConditions() ?? defaultQualConditions(signoffTypeChoices().map(o => o.value));
}

export function setQualConditions(conditions: QualCondition[]) {
  savedConditions.set(conditions);
  saveQualConditions(conditions);
}

/* the requirement rows, counting rows with the same When and Require once, however many Types they're on */
export function distinctRequirements(conditions: QualCondition[] = qualConditions()): QualCondition[] {
  const rows = conditions.filter(c => userOf(c) === null);
  return [...new Map(rows.map(c => [`${conditionWhenText({ ...c, type: 'any' })}|${requirementText(c.require)}`, c])).values()];
}

/* every qual the User rows give this person */
export function heldBy(user: string, conditions: QualCondition[] = qualConditions()): string[] {
  return qualsIn({ op: 'all', items: conditions.filter(c => userOf(c) === user).map(c => c.require) });
}

/* the quals the Qualification Check compares against: SELF's, since there's no login */
export const heldQuals = computed(() => heldBy(SELF));

/* what a clause compares: nothing for a field off the Qualification Check forms, or anything not filled in or signed yet */
function clauseValue(f: ConditionField | undefined, subject: ConditionSubject): string | undefined {
  if (!f || f.unavailable) return undefined;
  const value = f.get(subject);
  return !f.jointOnly && !value ? undefined : value;
}

/* the requirements of every condition the joint and step match, in table order (User rows aren't requirements) */
export function conditionRequirements(job: Job | undefined | null, step: ConditionStep = {}, fab: Record<string, string> = {}, stages: StageAnswers[] = []): QualGroup[] {
  if (!job) return [];
  const subject: ConditionSubject = { job, step, fab, stages };
  const fields = new Map(conditionFields().map(f => [f.key, f]));
  const valueOf = (key: string) => clauseValue(fields.get(key), subject);
  return qualConditions()
    .filter(c => userOf(c) === null && applies(c, valueOf))
    .map(c => cloneGroup(c.require));
}
