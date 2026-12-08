/* Admin > Signoff Type Forms's edits to a definition's field list that aren't layout: the
   condition editor's group written back to the field it's open on (Show when, Disabled when,
   Required when, one of its Prepopulated from rules, one of its Checks' When), the fill source picker's values, and moving a
   Prepopulated from rule up the order. */
import { FieldActivation } from '../../../../data/signoff-type-forms';
import { conditionToStore, effectiveFills, fillsToStore } from '../../../signoff-forms-logic/field-rules';
import { ConditionGroup, groupComplete, pruneConditionGroup } from '../../../conditions-logic/condition-group';
import type { FieldFill } from '../../../catalogs/field-catalog';
import type { Choice } from '../choice-select.component';
import { swapped } from '../../../../shared/swap-items';

/* which of a field's conditions the editor is changing */
export type CondKind = 'show' | 'disabled' | 'fill' | 'required' | 'check';

/* the condition editor open on one field: its group as edited, for Prepopulated from which rule
   (its place in the order; one past the last = a new rule) and its source, and for a Check's When
   which check (checkIndex) */
export interface OpenCondition {
  condKey: string | null;
  condKind: CondKind;
  condGroup: ConditionGroup;
  fillIndex: number;
  fillStepId: string;     /* a step id, THIS_STEP, WTN or EWACC; '' = no source, the rule is removed */
  fillFieldKey: string;
  checkIndex?: number;
}

/* the fill source picker's entries for this same step, the WTN, EWACC and the joint (its Joint Details
   and its Fabrication, both stored as a joint rule), beside the other steps' ids */
export const THIS_STEP = '@this-step';
export const WTN = '@wtn';
export const EWACC = '@ewacc';
export const JOINT_DETAILS = '@joint-details';
export const FABRICATION = '@fabrication';

const copyCondition = (c?: ConditionGroup): ConditionGroup | undefined => c ? structuredClone(c) : undefined;
const copyFill = (f: FieldFill): FieldFill => ({ ...f, when: copyCondition(f.when)! });
export const copyActivation = (f: FieldActivation): FieldActivation =>
  ({ ...f, showIf: copyCondition(f.showIf), disabledIf: copyCondition(f.disabledIf), requiredIf: copyCondition(f.requiredIf), fills: f.fills?.map(copyFill),
    ...(f.checks ? { checks: structuredClone(f.checks) } : {}) });

/* a fill's source as the picker's value, and back */
export function fillSourceId(f: FieldFill | undefined): string {
  if (!f) return '';
  if (f.from === 'joint') return f.fieldKey.startsWith('fab.') ? FABRICATION : JOINT_DETAILS;
  return f.from === 'wtn' ? WTN : f.from === 'ewacc' ? EWACC : f.from === 'thisStep' ? THIS_STEP : f.stepId;
}
function fillFromSource(sourceId: string, fieldKey: string, when: ConditionGroup): FieldFill {
  if (sourceId === JOINT_DETAILS || sourceId === FABRICATION) return { from: 'joint', fieldKey, when };
  if (sourceId === WTN) return { from: 'wtn', fieldKey, when };
  if (sourceId === EWACC) return { from: 'ewacc', fieldKey, when };
  if (sourceId === THIS_STEP) return { from: 'thisStep', fieldKey, when };
  return { stepId: sourceId, fieldKey, when };
}

/* one source and the fields it offers */
export interface FillSource {
  stepId: string;
  stepLabel: string;
  fields: { key: string; label: string }[];
}

/* one entry of the Prepopulated from list, e.g. "Root Weld: Weld Process" */
export interface FillChoice extends Choice {
  stepId: string;
  key: string;
}

export const fillChoiceId = (stepId: string, key: string) => `${stepId}|${key}`;

/* every source's fields as one list; a saved pick no source lists any more stays in it, first */
export function fillChoices(sources: FillSource[], selected: { stepId: string; key: string }, fieldLabel: (key: string) => string): FillChoice[] {
  const entry = (stepId: string, key: string, label: string) => ({ id: fillChoiceId(stepId, key), stepId, key, label });
  const choices = sources.flatMap(s => s.fields.map(f => entry(s.stepId, f.key, `${s.stepLabel}: ${f.label}`)));
  if (!selected.stepId || !selected.key || choices.some(c => c.stepId === selected.stepId && c.key === selected.key)) return choices;
  const source = sources.find(s => s.stepId === selected.stepId)?.stepLabel ?? selected.stepId;
  return [entry(selected.stepId, selected.key, `${source}: ${fieldLabel(selected.key)}`), ...choices];
}

/* the field with its Prepopulated from rules replaced; an empty list is left off */
function withFills(a: FieldActivation, fills: FieldFill[]): FieldActivation {
  const stored = fillsToStore(fills);
  const { fills: _old, ...rest } = a;
  return stored === undefined ? rest : { ...rest, fills: stored };
}

/* the fields with the open editor's condition written to its field (nested groups left empty dropped);
   an empty condition is left off. A clause still without a value is kept (it never holds; Save refuses it). A Prepopulated from rule with no source or field is removed (a new
   one isn't added). */
export function applyOpenCondition(acts: FieldActivation[], o: OpenCondition): FieldActivation[] {
  const key = o.condKey;
  if (!key) return acts;
  const cond = pruneConditionGroup(o.condGroup);
  if (o.condKind === 'check') {
    const when = conditionToStore(cond);
    return acts.map(a => a.key !== key || !a.checks ? a : {
      ...a,
      checks: a.checks.map((c, i) => {
        if (i !== o.checkIndex) return c;
        const { when: _old, ...rest } = c;
        return when ? { ...rest, when } : rest;
      }),
    });
  }
  if (o.condKind === 'fill') {
    const fill = o.fillStepId && o.fillFieldKey ? fillFromSource(o.fillStepId, o.fillFieldKey, cond) : undefined;
    return acts.map(a => {
      if (a.key !== key) return a;
      const fills = [...effectiveFills(a)];
      const at = Math.min(o.fillIndex, fills.length);
      if (fill) fills[at] = fill;
      else fills.splice(at, 1);
      return withFills(a, fills);
    });
  }
  const prop = o.condKind === 'show' ? 'showIf' : o.condKind === 'disabled' ? 'disabledIf' : 'requiredIf';
  const condition = conditionToStore(cond);
  return acts.map(a => {
    if (a.key !== key) return a;
    const { [prop]: _old, ...rest } = a;
    return condition ? { ...rest, [prop]: condition } : rest;
  });
}

/* every condition on the fields has a value in every clause that compares one */
export function allConditionsComplete(acts: FieldActivation[]): boolean {
  return acts.every(a => [a.showIf, a.disabledIf, a.requiredIf, ...(a.fills ?? []).map(f => f.when), ...(a.checks ?? []).map(c => c.when)]
    .every(c => !c || groupComplete(c)));
}

/* the field's Prepopulated from rule at `index` swapped with the one before it */
export function moveFillUp(acts: FieldActivation[], key: string, index: number): FieldActivation[] {
  return acts.map(a => {
    const fills = effectiveFills(a);
    if (a.key !== key || index < 1 || index >= fills.length) return a;
    return withFills(a, swapped(fills, index - 1, index));
  });
}
