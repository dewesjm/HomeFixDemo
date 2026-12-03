/* Admin > Signoff Type Forms's edits to a field's Checks (FieldActivation.checks, checked by
   signoff-validation-logic/field-checks.ts): the Compared to droplist's entries and ids, a new check,
   and dropping checks left without anything to compare with when the definition is saved. */
import { CheckOperand, FieldActivation, FieldCheck } from '../../../../data/signoff-type-forms';
import type { Choice } from '../choice-select.component';

export const NUMBER_ID = '#number';

/* the Compared to droplist's value for an operand */
export function operandId(o: CheckOperand | undefined): string {
  if (!o) return '';
  if (o.from === 'number') return NUMBER_ID;
  return o.key ? `${o.from}|${o.key}` : '';
}

/* the operand a Compared to pick starts; a number keeps the one typed before */
export function operandFromId(id: string, before?: CheckOperand): CheckOperand | undefined {
  if (id === NUMBER_ID) return { from: 'number', value: before?.from === 'number' ? before.value : '' };
  const [from, key] = id.split('|');
  if (!key) return undefined;
  return from === 'field' ? { from: 'field', key } : from === 'jointDetail' ? { from: 'jointDetail', key } : undefined;
}

/* the Compared to entries: a number, this form's other fields, then Joint Details / Calculated /
   Fabrication; a saved pick the list no longer has stays in it, first */
export function operandChoices(formFields: { key: string; label: string }[], jointFields: { key: string; label: string }[], saved: (CheckOperand | undefined)[]): Choice[] {
  const choices: Choice[] = [
    { id: NUMBER_ID, label: 'A number' },
    ...formFields.map(f => ({ id: `field|${f.key}`, label: `This form: ${f.label}` })),
    ...jointFields.map(f => ({ id: `jointDetail|${f.key}`, label: f.label })),
  ];
  const missing = saved.flatMap(o => {
    const id = operandId(o);
    return id && !choices.some(c => c.id === id) && o && o.from !== 'number' ? [{ id, label: `${o.from === 'field' ? 'This form' : 'Joint Details'}: ${o.key}` }] : [];
  });
  return [...missing, ...choices];
}

export const blankCheck = (): FieldCheck => ({ rule: 'atLeast', value: { from: 'number', value: '' } });

const complete = (o: CheckOperand | undefined): boolean => !!o && (o.from === 'number' ? o.value.trim() !== '' && Number.isFinite(Number(o.value)) : !!o.key);

/* a check with something to compare with (between: both ends) */
export const isCompleteCheck = (c: FieldCheck): boolean => complete(c.value) && (c.rule !== 'between' || complete(c.high));

/* the field with its Checks replaced; none is left off */
export function withChecks(a: FieldActivation, checks: FieldCheck[]): FieldActivation {
  const { checks: _old, ...rest } = a;
  return checks.length ? { ...rest, checks } : rest;
}

/* every field's checks without the incomplete ones, for saving */
export function withoutIncompleteChecks(acts: FieldActivation[]): FieldActivation[] {
  return acts.map(a => a.checks ? withChecks(a, a.checks.filter(isCompleteCheck)) : a);
}
