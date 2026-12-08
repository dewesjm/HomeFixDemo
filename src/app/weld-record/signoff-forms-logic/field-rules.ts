/* A field's rules on a step (as its Type's form sets them) and their
   plain-language text for Admin > Signoff Type Forms */
import { ConditionGroup, GroupClause, clauseWords, groupText, hasClauses } from '../conditions-logic/condition-group';
import { FormReader, formConditionMatches, selfField } from '../conditions-logic/form-conditions';
import { ROUTING_PROPERTY_LABELS } from '../catalogs/form-condition-sections';
import { anyJointTypeField, jointOrFabricationField } from '../catalogs/field-choices';
import { FieldActivation } from '../../data/signoff-type-forms';
import { FieldFill, isVerifyRow, lookupCatalogField, lookupRuleField } from '../catalogs/field-catalog';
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
  inspectionType: 'Type', nInd: 'N Ind.',
};

/* An empty condition ({ all: [] }) is the same as none: always shown */
export function effectiveShowIf(act: FieldActivation): ConditionGroup | undefined {
  return hasClauses(act.showIf) ? act.showIf : undefined;
}

/* An empty condition is the same as none: never disabled */
export function effectiveDisabledIf(act: FieldActivation): ConditionGroup | undefined {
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
export function effectiveRequiredIf(act: FieldActivation): ConditionGroup | undefined {
  return hasClauses(act.requiredIf) ? act.requiredIf : undefined;
}

/* required on this step right now: Required is on and its "only when" condition holds */
export function isRequiredNow(act: FieldActivation, ctx: FormReader): boolean {
  const cond = effectiveRequiredIf(act);
  return effectiveRequired(act) && (!cond || formConditionMatches(cond, ctx));
}

/* the condition to store for an edited one: none when it has no clauses */
export function conditionToStore(cond: ConditionGroup): ConditionGroup | undefined {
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

/* a yes-or-blank clause as on (true) or off (false); undefined when it compares something else */
function flagOn(c: GroupClause, yes: string): boolean | undefined {
  const v = c.value?.trim().toLowerCase();
  if (c.op === 'notBlank' || (c.op === 'is' && v === yes)) return true;
  if (c.op === 'blank' || (c.op === 'isNot' && v === yes)) return false;
  return undefined;
}

/* the routing's own flags in words, on and off */
const FLAG_TEXT: Record<string, [string, string]> = {
  [ENGINEERING_OVERRIDE_KEY]: ['Engineering override is on', 'Engineering override is off'],
  [REJECTED_PHASE_UTRT_KEY]: ['the rejected phase has an RT/UT routing', 'the rejected phase has no RT/UT routing'],
  [REJECTED_PHASE_NQC_UTRT_KEY]: ['the rejected phase has an NQC RT/UT routing', 'the rejected phase has no NQC RT/UT routing'],
};

/* a stored value as shown: the Type upper case, a choice by its label */
function shownValue(key: string, v: string): string {
  if (key === 'inspectionType') return v.toUpperCase();
  return lookupCatalogField(key)?.options?.find(o => o.value === v)?.label ?? v;
}

function clauseText(c: GroupClause): string {
  const own = selfField(c.field);
  if (own !== undefined) {
    const flag = FLAG_TEXT[own];
    const on = flagOn(c, 'yes');
    if (flag && on !== undefined) return on ? flag[0] : flag[1];
    const label = ROUTING_PROPERTY_LABELS[own] ?? labelOf(own);
    if (lookupCatalogField(own)?.type === 'checkbox' && on !== undefined) return `${label} is ${on ? 'Yes' : 'No'}`;
    return clauseWords(c, label, v => shownValue(own, v));
  }
  /* a routing's answer, e.g. "Fit: Defer Tack (once Fit is signed) is Yes"; one no longer on any
     routing shows its routing id and field label */
  const answer = anyJointTypeField(c.field);
  if (answer?.source === 'Routing answers') return clauseWords(c, answer.label, v => answer.valueLabel?.(v) ?? v);
  if (c.field.startsWith('step.')) {
    const key = c.field.slice(c.field.indexOf('.', 5) + 1);
    return clauseWords(c, `${c.field.slice(5, c.field.indexOf('.', 5))}: ${labelOf(key)}`, v => shownValue(key, v));
  }
  const listed = jointOrFabricationField(c.field);
  const yes = flagOn(c, 'yes'), no = flagOn(c, 'no');
  if (listed?.yesText && yes === true && c.op === 'is') return listed.yesText;
  if (listed?.noText && no === true && c.op === 'is') return listed.noText;
  return clauseWords(c, `joint ${listed?.label ?? labelOf(c.field)}`);
}

/* e.g. "Type is VT AND (Weld Color is Straw OR Weld Color is Light Blue)"; a nested group of two or
   more gets parentheses */
export function conditionText(cond: ConditionGroup): string {
  return groupText(cond, clauseText);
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

/* e.g. "Fit's Consumable Insert Type", "WTN's PH Min", "EWACC's GWP", "the joint's Joining Item" */
export function fillSourceText(fill: FieldFill, stepLabel: (stepId: string) => string): string {
  if (fill.from === 'joint') return `the joint's ${lookupRuleField(fill.fieldKey)?.label ?? fill.fieldKey}`;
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
