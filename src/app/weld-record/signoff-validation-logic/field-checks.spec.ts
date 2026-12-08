import { checkBehaviorText, checkError, checkRuleText, checkWhenText, operandText, stageCheckError, standardCheckMessage } from './field-checks';
import { FormReader } from '../conditions-logic/form-conditions';
import { FieldCheck } from '../../data/signoff-type-forms';
import { NUMBER_ID, blankCheck, isCompleteCheck, operandChoices, operandFromId, operandId, withChecks, withoutIncompleteChecks } from '../admin/signoff-type-forms/rules/check-edits';
import { WorkflowStage } from '../model/workflow-types';

const ctx = (inputs: Record<string, string>, joint: Record<string, string> = {}): FormReader =>
  f => (f.startsWith('self.') ? inputs[f.slice(5)] : joint[f]) ?? '';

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
    const c: FieldCheck = { rule: 'atLeast', value: { from: 'number', value: '10' }, when: { op: 'all' as const, items: [{ field: 'self.mode', op: 'is' as const, value: 'hot' }] } };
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

  it('equals / not equals compare text when either side is not a number; no value to compare passes', () => {
    const eq: FieldCheck = { rule: 'equals', value: { from: 'jointDetail', key: 'grade' } };
    expect(checkError([eq], 'X', 'A', ctx({}, { grade: 'A' }))).toBe('');
    expect(checkError([eq], 'X', 'B', ctx({}, { grade: 'A' }))).toBe('X must be A');
    expect(checkError([eq], 'X', 'B', ctx({}))).toBe('');
    expect(checkError([{ ...eq, rule: 'notEquals' }], 'X', 'B', ctx({}, { grade: 'A' }))).toBe('');
  });

  it('at least / at most skip a limit that is not a number and a missing operand; a value that is not a number fails a number', () => {
    const atMost: FieldCheck = { rule: 'atMost', value: { from: 'number', value: 'x' } };
    expect(checkError([atMost], 'X', '5', ctx({}))).toBe('');
    expect(checkError([{ rule: 'atLeast', value: { from: 'number', value: '10' } }], 'X', 'NA', ctx({}))).toBe('X must be at least 10');
    expect(checkError([{ rule: 'atLeast', value: { from: 'number', value: 'NA' } }], 'X', 'NA', ctx({}))).toBe('');
    expect(checkError([{ rule: 'atLeast', value: undefined as never }], 'X', '5', ctx({}))).toBe('');
    expect(checkError(undefined, 'X', '5', ctx({}))).toBe('');
    expect(checkError([between], 'X', '10', ctx({ phMin: '50' }))).toBe('X must be at least 50');
  });

  it('a step\'s field with no checks has no error', () => {
    const stage = { id: 'root-weld', definition: {} } as unknown as WorkflowStage;
    expect(stageCheckError(stage, { key: 'none', label: 'None' }, '5', ctx({}))).toBe('');
  });

  it('admin text for each rule, operand and When', () => {
    expect(operandText(undefined)).toBe('?');
    expect(operandText({ from: 'number', value: '' })).toBe('?');
    expect(operandText({ from: 'field', key: 'notInCatalog' })).toBe('notInCatalog');
    expect(operandText({ from: 'jointDetail', key: 'notAJointField' })).toBe('Joint Details: notAJointField');
    expect(checkRuleText({ rule: 'between', value: { from: 'number', value: '1' }, high: { from: 'number', value: '2' } })).toBe('Between 1 and 2');
    expect(checkRuleText({ rule: 'notEquals', value: { from: 'number', value: '3' } })).toBe('Does not equal 3');
    expect(checkBehaviorText({ rule: 'atLeast', value: { from: 'number', value: '1' } })).toBe('Check: at least 1');
    expect(checkBehaviorText({ rule: 'atMost', value: { from: 'number', value: '9' }, message: ' Too big ' })).toBe('Check: at most 9 ("Too big")');
    expect(standardCheckMessage({ rule: 'equals', value: { from: 'number', value: '4' } }, 'X')).toBe('X must be 4');
    expect(standardCheckMessage({ rule: 'notEquals', value: { from: 'number', value: '4' } }, 'X')).toBe('X must not be 4');
    expect(standardCheckMessage({ rule: 'atLeast', value: { from: 'number', value: '4' } }, 'X')).toBe('X must be at least 4');
    expect(standardCheckMessage({ rule: 'between', value: { from: 'number', value: '1' }, high: { from: 'number', value: '2' } }, 'X')).toBe('X must be between 1 and 2');
    expect(checkWhenText({ rule: 'atLeast', value: { from: 'number', value: '1' } })).toBe('');
    expect(checkWhenText({ rule: 'atLeast', value: { from: 'number', value: '1' }, when: { op: 'all' as const, items: [{ field: 'self.mode', op: 'is' as const, value: 'hot' }] } })).not.toBe('');
  });

  it('Compared to ids go both ways; a number keeps the one typed before', () => {
    expect(operandId(undefined)).toBe('');
    expect(operandId({ from: 'number', value: '5' })).toBe(NUMBER_ID);
    expect(operandId({ from: 'field', key: '' })).toBe('');
    expect(operandId({ from: 'jointDetail', key: 'thk' })).toBe('jointDetail|thk');
    expect(operandFromId(NUMBER_ID, { from: 'number', value: '5' })).toEqual({ from: 'number', value: '5' });
    expect(operandFromId(NUMBER_ID, { from: 'field', key: 'a' })).toEqual({ from: 'number', value: '' });
    expect(operandFromId(NUMBER_ID)).toEqual({ from: 'number', value: '' });
    expect(operandFromId('field|a')).toEqual({ from: 'field', key: 'a' });
    expect(operandFromId('jointDetail|thk')).toEqual({ from: 'jointDetail', key: 'thk' });
    expect(operandFromId('other|x')).toBeUndefined();
    expect(operandFromId('')).toBeUndefined();
  });

  it('Compared to lists a number, form fields and joint fields; saved numbers and listed picks are not repeated', () => {
    const choices = operandChoices([], [{ key: 'thk', label: 'Thickness' }], [undefined, { from: 'number', value: '1' }, { from: 'jointDetail', key: 'thk' }, { from: 'jointDetail', key: 'gone' }]);
    expect(choices.map(c => c.label)).toEqual(['Joint Details: gone', 'A number', 'Thickness']);
  });

  it('complete checks, and setting a field\'s checks', () => {
    expect(isCompleteCheck(blankCheck())).toBeFalse();
    expect(isCompleteCheck({ rule: 'between', value: { from: 'number', value: '1' } })).toBeFalse();
    expect(isCompleteCheck({ rule: 'atLeast', value: { from: 'field', key: '' } })).toBeFalse();
    expect(isCompleteCheck(between)).toBeTrue();
    expect(withChecks({ key: 'a', checks: [between] }, [])).toEqual({ key: 'a' });
    expect(withChecks({ key: 'a' }, [between])).toEqual({ key: 'a', checks: [between] });
    expect(withoutIncompleteChecks([{ key: 'b' }])).toEqual([{ key: 'b' }]);
  });
});
