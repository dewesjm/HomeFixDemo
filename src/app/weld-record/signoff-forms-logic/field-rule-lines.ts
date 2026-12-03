/* A field's rules on a step as Condition | Behaviors lines, for the expanded step rows on
   Admin > Signoff Type Forms. Rules with the same condition share a line; a field with no
   conditions reads "Always | Show"; a Required with its own error message quotes it; several
   Prepopulated from rules say their order; each Check is a line of its own. Never-required, never-disabled and not-prepopulated add no line. */
import { FieldActivation } from '../../data/signoff-type-forms';
import { lookupCatalogField } from '../catalogs/field-catalog';
import { FieldCondition, hasClauses } from '../conditions-logic/form-conditions';
import {
  builtInShowCondition, conditionText, effectiveShowIf, effectiveFills, effectiveDisabledIf, effectiveRequired,
  effectiveRequiredIf, hasFixedRules, isAlwaysReadOnly, fillSourceText, fillOrdinal,
} from './field-rules';
import { checkBehaviorText, checkWhenText } from '../signoff-validation-logic/field-checks';

export interface FieldRuleLine {
  condition: string;
  behaviors: string[];
}

/* the behavior for fields whose required rule is fixed in code (sign-validation.ts) */
const FIXED_REQUIRED_BEHAVIOR: Record<string, string> = {
  type: 'Required when it has no default',
};

const ALWAYS = 'Always';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const whenText = (cond: FieldCondition | undefined) => hasClauses(cond) ? capitalize(conditionText(cond)) : ALWAYS;

export function fieldRuleLines(act: FieldActivation, stepLabel: (stepId: string) => string): FieldRuleLine[] {
  const rules: [string, string][] = [];

  const builtIn = builtInShowCondition(act.key);
  rules.push([builtIn !== undefined ? (builtIn ? capitalize(builtIn) : ALWAYS) : whenText(effectiveShowIf(act)), 'Show']);

  if (hasFixedRules(act.key)) {
    const required = FIXED_REQUIRED_BEHAVIOR[act.key];
    if (required) rules.push([ALWAYS, required]);
  } else {
    /* several Prepopulated from rules say their place in the order (the first that holds wins) */
    const fills = isAlwaysReadOnly(act.key) ? [] : effectiveFills(act);
    fills.forEach((fill, i) => rules.push([whenText(fill.when),
      `Prepopulated from ${fillSourceText(fill, stepLabel)}${fills.length > 1 ? ` (${fillOrdinal(i)} rule)` : ''}`]));
    if (lookupCatalogField(act.key)?.disabled) rules.push([ALWAYS, 'Disabled']);
    else {
      const disabled = effectiveDisabledIf(act);
      if (disabled) rules.push([whenText(disabled), 'Disabled']);
    }
    if (effectiveRequired(act)) {
      rules.push([whenText(effectiveRequiredIf(act)), act.requiredMessage ? `Required: "${act.requiredMessage}"` : 'Required']);
    }
    for (const c of act.checks ?? []) {
      const when = checkWhenText(c);
      rules.push([when ? capitalize(when) : ALWAYS, checkBehaviorText(c)]);
    }
  }

  const lines: FieldRuleLine[] = [];
  for (const [condition, behavior] of rules) {
    const line = lines.find(l => l.condition === condition);
    if (line) line.behaviors.push(behavior);
    else lines.push({ condition, behaviors: [behavior] });
  }
  return lines;
}
