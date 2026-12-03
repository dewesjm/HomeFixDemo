import { checkError, checkRuleText, standardCheckMessage } from './field-checks';
import { ConditionContext } from '../conditions-logic/form-conditions';
import { FieldCheck } from '../../data/signoff-type-forms';
import { operandChoices, withoutIncompleteChecks } from '../admin/signoff-type-forms/rules/check-edits';

const ctx = (inputs: Record<string, string>, joint: Record<string, string> = {}): ConditionContext => ({
  stageId: 'root-weld',
  inputs,
  jointDetail: k => joint[k] ?? '',
  stageProperty: () => '',
  priorInput: () => '',
});

const between: FieldCheck = { rule: 'between', value: { from: 'field', key: 'phMin' }, high: { from: 'field', key: 'phMax' } };

describe('field checks', () => {
  it('between two fields: inside passes, outside fails with the standard wording', () => {
    const c = ctx({ phMin: '50', phMax: '300' });
    expect(checkError([between], 'Actual PH Min', '100', c)).toBe('');
    expect(checkError([between], 'Actual PH Min', '40', c)).toBe('Actual PH Min must be between 50 and 300');
    expect(checkError([between], 'Actual PH Min', '301', c)).toBe('Actual PH Min must be between 50 and 300');
  });

  it('uses the check\'s own message', () => {
    expect(checkError([{ ...between, message: 'Out of Range' }], 'Actual PH Min', '10', ctx({ phMin: '50', phMax: '300' }))).toBe('Out of Range');
  });

  it('NC or blank on either side skips that side', () => {
    expect(checkError([between], 'X', 'NC', ctx({ phMin: '50', phMax: '300' }))).toBe('');
    expect(checkError([between], 'X', '', ctx({ phMin: '50', phMax: '300' }))).toBe('');
    expect(checkError([between], 'X', '10', ctx({ phMin: 'NC', phMax: '300' }))).toBe('');
    expect(checkError([between], 'X', '400', ctx({ phMin: 'NC', phMax: '300' }))).toBe('X must be at most 300');
    expect(checkError([between], 'X', '400', ctx({}))).toBe('');
  });

  it('at least / at most a number, and against a joint detail', () => {
    const atLeast: FieldCheck = { rule: 'atLeast', value: { from: 'number', value: '10' } };
    expect(checkError([atLeast], 'X', '9', ctx({}))).toBe('X must be at least 10');
    expect(checkError([atLeast], 'X', '10', ctx({}))).toBe('');
    const atMost: FieldCheck = { rule: 'atMost', value: { from: 'jointDetail', key: 'thk' } };
    expect(checkError([atMost], 'X', '3', ctx({}, { thk: '2.5' }))).toBe('X must be at most 2.5');
  });

  it('equals / not equals compare numbers as numbers', () => {
    const eq: FieldCheck = { rule: 'equals', value: { from: 'number', value: '2' } };
    expect(checkError([eq], 'X', '2.0', ctx({}))).toBe('');
    expect(checkError([eq], 'X', '3', ctx({}))).toBe('X must be 2');
    expect(checkError([{ ...eq, rule: 'notEquals' }], 'X', '2', ctx({}))).toBe('X must not be 2');
  });

  it('a check runs only while its When holds', () => {
    const c: FieldCheck = { rule: 'atLeast', value: { from: 'number', value: '10' }, when: { all: [{ source: 'field', key: 'mode', equals: 'hot' }] } };
    expect(checkError([c], 'X', '5', ctx({ mode: 'cold' }))).toBe('');
    expect(checkError([c], 'X', '5', ctx({ mode: 'hot' }))).toBe('X must be at least 10');
  });

  it('admin text names the operands', () => {
    expect(checkRuleText({ rule: 'atLeast', value: { from: 'number', value: '10' } })).toBe('At least 10');
    expect(standardCheckMessage({ rule: 'atMost', value: { from: 'number', value: '5' } }, 'X')).toBe('X must be at most 5');
  });

  it('saving drops checks with nothing to compare with', () => {
    const acts = withoutIncompleteChecks([{ key: 'a', checks: [{ rule: 'atLeast', value: { from: 'number', value: '' } }, between] }]);
    expect(acts[0].checks).toEqual([between]);
    expect(withoutIncompleteChecks([{ key: 'a', checks: [{ rule: 'atLeast', value: { from: 'number', value: 'x' } }] }])[0].checks).toBeUndefined();
  });

  it('Compared to keeps a saved field the list no longer has', () => {
    const choices = operandChoices([{ key: 'b', label: 'B' }], [], [{ from: 'field', key: 'gone' }]);
    expect(choices.map(c => c.id)).toEqual(['field|gone', '#number', 'field|b']);
  });
});
