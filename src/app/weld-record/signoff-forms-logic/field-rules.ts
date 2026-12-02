/* A field's rules on a step (as its Type's form sets them) and their
   plain-language text for Admin > Signoff Type Forms */
import { FieldCondition, FormConditionClause, ConditionContext, conditionOp, conditionTerms, evaluateCondition, hasClauses, isConditionGroup } from '../conditions-logic/form-conditions';
import { jointOrFabricationField } from '../catalogs/field-choices';
import { FieldActivation } from '../../data/signoff-type-forms';
import { FieldFill, isVerifyRow, lookupCatalogField } from '../catalogs/field-catalog';
import { ENGINEERING_OVERRIDE_KEY, REJECTED_PHASE_NQC_UTRT_KEY, REJECTED_PHASE_UTRT_KEY } from './stage-property-keys';

/* Fields whose visibility is decided in code, not by a condition: Type, which picks the form these
   rules belong to ('' = always shown) */
const BUILT_IN_SHOW_CONDITION: Record<string, string> = {
  type: '',
};

/* never disabled, and required as fixed in code: Type (required when it has no default) */
const FIXED_RULE_KEYS = new Set(['type']);

/* condition keys that aren't catalog fields */
const EXTRA_LABELS: Record<string, string> = {
  inspectionType: 'Type', result: 'Result', nInd: 'N Ind.',
};

/* An empty condition ({ all: [] }) is the same as none: always shown */
export function effectiveShowIf(act: FieldActivation): FieldCondition | undefined {
  return hasClauses(act.showIf) ? act.showIf : undefined;
}

/* An empty condition is the same as none: never disabled */
export function effectiveDisabledIf(act: FieldActivation): FieldCondition | undefined {
  return hasClauses(act.disabledIf) ? act.disabledIf : undefined;
}

/* the field's Prepopulated from rules in the order they're tried (the first that holds fills it) */
export function effectiveFills(act: FieldActivation): FieldFill[] {
  return act.fills ?? [];
}

export function effectiveRequired(act: FieldActivation): boolean {
  return !!act.required;
}

/* An empty condition is the same as none: always required (when Required is on) */
export function effectiveRequiredIf(act: FieldActivation): FieldCondition | undefined {
  return hasClauses(act.requiredIf) ? act.requiredIf : undefined;
}

/* required on this step right now: Required is on and its "only when" condition holds */
export function isRequiredNow(act: FieldActivation, ctx: ConditionContext): boolean {
  const cond = effectiveRequiredIf(act);
  return effectiveRequired(act) && (!cond || evaluateCondition(cond, ctx));
}

/* the condition to store for an edited one: none when it has no clauses */
export function conditionToStore(cond: FieldCondition): FieldCondition | undefined {
  return hasClauses(cond) ? cond : undefined;
}

/* the rules to store: none when the list is empty */
export function fillsToStore(fills: FieldFill[]): FieldFill[] | undefined {
  return fills.length ? fills : undefined;
}

/* the Required droplist: Never, Always, or When a condition holds */
export type RequiredMode = 'never' | 'always' | 'when';

export function requiredMode(act: FieldActivation): RequiredMode {
  if (!effectiveRequired(act)) return 'never';
  return effectiveRequiredIf(act) ? 'when' : 'always';
}

/* the activation with Required set to a mode; When keeps the current condition, and the condition
   editor sets the rest */
export function withRequiredMode(act: FieldActivation, mode: RequiredMode): FieldActivation {
  const { required: _r, requiredIf: _ri, requiredMessage, ...rest } = act;
  const requiredIf = mode === 'when' ? effectiveRequiredIf(act) : undefined;
  return {
    ...rest,
    ...(mode === 'never' ? {} : { required: true }),
    ...(requiredIf === undefined ? {} : { requiredIf }),
    ...(mode === 'never' || !requiredMessage ? {} : { requiredMessage }),
  };
}

/* the activation with its required error message set; blank = the standard wording */
export function withRequiredMessage(act: FieldActivation, message: string): FieldActivation {
  const { requiredMessage: _m, ...rest } = act;
  const text = message.trim();
  return text ? { ...rest, requiredMessage: text } : rest;
}

/* the error a required field left empty shows when its definition sets no message of its own */
export function standardRequiredMessage(key: string, label: string): string {
  return isVerifyRow(key) ? `${label} must be verified` : `${label} is required`;
}

/* the runtime field's own required error, when its definition sets one */
export function requiredMessageProp(act: FieldActivation): { requiredMessage?: string } {
  return act.requiredMessage ? { requiredMessage: act.requiredMessage } : {};
}

/* fields whose Disabled when rule can't be edited: always read-only ones */
export function isAlwaysReadOnly(key: string): boolean {
  return !!lookupCatalogField(key)?.disabled;
}

/* fields whose Disabled when and required settings can't be edited (FIXED_RULE_KEYS) */
export function hasFixedRules(key: string): boolean {
  return FIXED_RULE_KEYS.has(key);
}

function labelOf(key: string): string {
  return lookupCatalogField(key)?.label ?? EXTRA_LABELS[key] ?? key;
}

function clauseText(c: FormConditionClause): string {
  if (c.source === 'stepId') return `step ID matches ${c.matches}`;
  if (c.source === 'stageProperty' && c.key === ENGINEERING_OVERRIDE_KEY) return `Engineering override is ${c.equals ? 'on' : 'off'}`;
  if (c.source === 'stageProperty' && c.key === REJECTED_PHASE_UTRT_KEY) return c.equals ? 'the rejected phase has an RT/UT routing' : 'the rejected phase has no RT/UT routing';
  if (c.source === 'stageProperty' && c.key === REJECTED_PHASE_NQC_UTRT_KEY) return c.equals ? 'the rejected phase has an NQC RT/UT routing' : 'the rejected phase has no NQC RT/UT routing';
  const key = c.source === 'priorStep' ? c.fieldKey : c.key;
  const listed = c.source === 'jointDetail' ? jointOrFabricationField(key) : undefined;
  const subject = c.source === 'jointDetail' ? `joint ${listed?.label ?? labelOf(key)}` : labelOf(key);
  const isCheckbox = lookupCatalogField(key)?.type === 'checkbox';
  const show = (v: string) => key === 'inspectionType' ? v.toUpperCase() : key === 'repairType' ? lookupCatalogField(key)?.options?.find(o => o.value === v)?.label ?? v : v;
  if (c.equals !== undefined) {
    if (listed?.yesText && c.equals === 'Yes') return listed.yesText;
    if (listed?.noText && c.equals === 'No') return listed.noText;
    if (isCheckbox && !listed) return `${subject} is ${c.equals === 'yes' ? 'Yes' : 'No'}`;
    return `${subject} is ${show(c.equals)}`;
  }
  if (c.anyOf !== undefined) return `${subject} is ${c.anyOf.map(show).join(' or ')}`;
  return `${subject} is filled in`;
}

/* e.g. "Type is VT and (Weld Color is Straw or Weld Color is Light Blue)"; a nested group of two or
   more gets parentheses */
export function conditionText(cond: FieldCondition, nested = false): string {
  const parts = conditionTerms(cond).map(t => isConditionGroup(t) ? conditionText(t, true) : clauseText(t)).filter(Boolean);
  const text = parts.join(conditionOp(cond) === 'all' ? ' and ' : ' or ');
  return nested && parts.length > 1 ? `(${text})` : text;
}

/* e.g. "Shown when Has Probationary Inspector is Yes" or "Always shown" */
export function showRuleText(act: FieldActivation): string {
  const builtIn = builtInShowCondition(act.key);
  if (builtIn !== undefined) return builtIn ? `Shown when ${builtIn}` : 'Always shown';
  const cond = effectiveShowIf(act);
  return cond ? `Shown when ${conditionText(cond)}` : 'Always shown';
}

export function hasBuiltInShowRule(key: string): boolean {
  return builtInShowCondition(key) !== undefined;
}

/* the condition text of a visibility rule decided in code ('' = always shown), undefined for other fields */
export function builtInShowCondition(key: string): string | undefined {
  return BUILT_IN_SHOW_CONDITION[key];
}

/* e.g. "Fit's Consumable Insert Type", "WTN's PH Min", "EWACC's GWP" */
export function fillSourceText(fill: FieldFill, stepLabel: (stepId: string) => string): string {
  const source = fill.from === 'wtn' ? 'WTN' : fill.from === 'ewacc' ? 'EWACC' : fill.from === 'thisStep' ? 'this signoff' : stepLabel(fill.stepId);
  return `${source}'s ${labelOf(fill.fieldKey)}`;
}

/* "1st", "2nd", ... : a rule's place in the order, shown when a field has more than one */
export function fillOrdinal(index: number): string {
  const n = index + 1;
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

/* one rule, e.g. "Prepopulated from Fit's Consumable Insert Type when Only Consumable Insert used as
   filler is Yes", "Always prepopulated from WTN's PH Min"; with `index` of several, "1st: ..." */
export function oneFillText(fill: FieldFill, stepLabel: (stepId: string) => string, index?: number): string {
  const from = fillSourceText(fill, stepLabel);
  const text = hasClauses(fill.when) ? `Prepopulated from ${from} when ${conditionText(fill.when)}` : `Always prepopulated from ${from}`;
  return index === undefined ? text : `${fillOrdinal(index)}: ${text}`;
}

/* each rule's text in order (numbered when there are several), or "Not prepopulated" */
export function fillRuleTexts(act: FieldActivation, stepLabel: (stepId: string) => string): string[] {
  const fills = effectiveFills(act);
  if (!fills.length) return ['Not prepopulated'];
  return fills.map((f, i) => oneFillText(f, stepLabel, fills.length > 1 ? i : undefined));
}

/* e.g. "Required when either part requires material traceability", "Always required", "Never required" */
export function requiredRuleText(act: FieldActivation): string {
  if (!effectiveRequired(act)) return 'Never required';
  const cond = effectiveRequiredIf(act);
  return cond ? `Required when ${conditionText(cond)}` : 'Always required';
}

/* e.g. "Disabled when PH Min is NC", or "Never disabled" */
export function disabledRuleText(act: FieldActivation): string {
  if (lookupCatalogField(act.key)?.disabled) return 'Always disabled';
  const cond = effectiveDisabledIf(act);
  return cond ? `Disabled when ${conditionText(cond)}` : 'Never disabled';
}
