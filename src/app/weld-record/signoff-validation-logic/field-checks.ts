/* A field's Checks from Admin > Signoff Type Forms (FieldActivation.checks): its value compared with a
   number, another field on the form, or a joint detail. The first check that fails is the field's
   error and blocks signing. Numbers compare as numbers; equals / not equals compare text when either
   side isn't a number. NC or blank on either side skips the comparison (blank is the Required rule's).
   For at least / at most / between, a value that isn't a number (e.g. NA) fails against a number, and
   a side that isn't a number (e.g. a joint's NA) is no limit. A text field's Format error shows first. */
import { CheckOperand, CheckRule, FieldCheck } from '../../data/signoff-type-forms';
import { FormReader, formConditionMatches, selfKey } from '../conditions-logic/form-conditions';
import { hasClauses } from '../conditions-logic/condition-group';
import { fieldChoiceLabel, jointOrFabricationField } from '../catalogs/field-choices';
import { lookupCatalogField } from '../catalogs/field-catalog';
import { conditionText } from '../signoff-forms-logic/field-rules';
import { fieldActivation } from '../signoff-forms-logic/signoff-type-form-rules';
import { WorkflowStage } from '../model/workflow-types';

export const CHECK_RULES: { value: CheckRule; label: string }[] = [
  { value: 'atLeast', label: 'At least' },
  { value: 'atMost', label: 'At most' },
  { value: 'between', label: 'Between' },
  { value: 'equals', label: 'Equals' },
  { value: 'notEquals', label: 'Does not equal' },
];

/* an operand's value right now ('' = nothing to compare with) */
function operandValue(o: CheckOperand | undefined, ctx: FormReader): string {
  if (!o) return '';
  const raw = o.from === 'number' ? o.value : o.from === 'field' ? ctx(selfKey(o.key)) : ctx(o.key);
  const v = String(raw ?? '').trim();
  return v.toUpperCase() === 'NC' ? '' : v;
}

const asNumber = (v: string): number => (v === '' ? NaN : Number(v));

/* the standard wording, with the values compared against */
function standardMessage(rule: CheckRule, label: string, low: string, high: string): string {
  if (rule === 'between') {
    if (low && high) return `${label} must be between ${low} and ${high}`;
    return low ? `${label} must be at least ${low}` : `${label} must be at most ${high}`;
  }
  if (rule === 'atLeast') return `${label} must be at least ${low}`;
  if (rule === 'atMost') return `${label} must be at most ${low}`;
  if (rule === 'equals') return `${label} must be ${low}`;
  return `${label} must not be ${low}`;
}

/* true when the check fails; false when it passes or there is nothing to compare */
function fails(rule: CheckRule, value: string, low: string, high: string): boolean {
  if (rule === 'equals' || rule === 'notEquals') {
    if (!low) return false;
    const n = asNumber(value), m = asNumber(low);
    const same = Number.isFinite(n) && Number.isFinite(m) ? n === m : value === low;
    return rule === 'equals' ? !same : same;
  }
  const lo = asNumber(low), hi = asNumber(high);
  const n = asNumber(value);
  if (!Number.isFinite(n)) return Number.isFinite(lo) || (rule === 'between' && Number.isFinite(hi));
  if (rule === 'atLeast') return Number.isFinite(lo) && n < lo;
  if (rule === 'atMost') return Number.isFinite(lo) && n > lo;
  return (Number.isFinite(lo) && n < lo) || (Number.isFinite(hi) && n > hi);
}

/* the error from the first failing check ('' = none) */
export function checkError(checks: FieldCheck[] | undefined, label: string, raw: string | undefined, ctx: FormReader): string {
  const value = String(raw ?? '').trim();
  if (!value || value.toUpperCase() === 'NC') return '';
  for (const c of checks ?? []) {
    if (!formConditionMatches(c.when, ctx)) continue;
    const low = operandValue(c.value, ctx);
    const high = c.rule === 'between' ? operandValue(c.high, ctx) : '';
    if (fails(c.rule, value, low, high)) return c.message?.trim() || standardMessage(c.rule, label, low, high);
  }
  return '';
}

/* the error for one field of a step ('' = none), naming the field by its catalog label (the drawn
   label may carry a "(Required: ...)" note) */
export function stageCheckError(stage: WorkflowStage, field: { key: string; label: string }, raw: string | undefined, ctx: FormReader): string {
  return checkError(fieldActivation(stage, field.key).checks, lookupCatalogField(field.key)?.label ?? field.label, raw, ctx);
}

/* the highest number the step's At least checks on `key` ask for right now (their When holds); 0 = none */
export function atLeastRequired(stage: WorkflowStage, key: string, ctx: FormReader): number {
  let most = 0;
  for (const c of fieldActivation(stage, key).checks ?? []) {
    if (c.rule !== 'atLeast' || !formConditionMatches(c.when, ctx)) continue;
    const n = asNumber(operandValue(c.value, ctx));
    if (Number.isFinite(n)) most = Math.max(most, n);
  }
  return most;
}

/* the keys of the step's fields whose Checks compare with `key` (another field on the form), so
   their errors can be redone when it changes */
export function fieldsCheckedAgainst(stage: WorkflowStage, key: string, candidates: string[]): string[] {
  const reads = (o: CheckOperand | undefined) => o?.from === 'field' && o.key === key;
  return candidates.filter(k => k !== key && (fieldActivation(stage, k).checks ?? []).some(c => reads(c.value) || reads(c.high)));
}

/* ── Text for Admin > Signoff Type Forms ── */

/* e.g. "12", "PH Min", "Joint Details: Thickness" */
export function operandText(o: CheckOperand | undefined): string {
  if (!o) return '?';
  if (o.from === 'number') return o.value || '?';
  if (o.from === 'field') return lookupCatalogField(o.key)?.label ?? o.key;
  const f = jointOrFabricationField(o.key);
  return f ? fieldChoiceLabel(f) : `Joint Details: ${o.key}`;
}

/* e.g. "Between PH Min and PH Max" */
export function checkRuleText(c: FieldCheck): string {
  const rule = CHECK_RULES.find(r => r.value === c.rule)?.label ?? c.rule;
  return c.rule === 'between' ? `${rule} ${operandText(c.value)} and ${operandText(c.high)}` : `${rule} ${operandText(c.value)}`;
}

/* e.g. "Check: between PH Min and PH Max (\"Out of Range\")" */
export function checkBehaviorText(c: FieldCheck): string {
  const text = checkRuleText(c);
  return `Check: ${text.charAt(0).toLowerCase()}${text.slice(1)}${c.message?.trim() ? ` ("${c.message.trim()}")` : ''}`;
}

/* the standard wording with the operands named, for the empty Error message box */
export function standardCheckMessage(c: FieldCheck, label: string): string {
  return standardMessage(c.rule, label, operandText(c.value), c.rule === 'between' ? operandText(c.high) : '');
}

/* the check's When as text, or '' for always */
export function checkWhenText(c: FieldCheck): string {
  return hasClauses(c.when) ? conditionText(c.when) : '';
}
