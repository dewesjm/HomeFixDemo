import { getSignoffFormFields, SignoffFormField } from '../../../../data/signoff-form-fields';
import { conditionToWork } from '../../signoff-type-forms/rules/condition-work';
import { OpenCondition, WTN } from '../../signoff-type-forms/rules/definition-edits';
import {
  applyOpenRule, canSetActive, defaultRequiredMode, moveDefaultFillUp, newField, newFieldType, withDefaultRequiredMode, withNewOption,
} from './field-edits';
import { fieldProblem, isStartingOption, newFieldKey, optionValue } from '../../../signoff-forms-logic/form-field-edits';

const field = (key: string) => structuredClone(getSignoffFormFields().find(f => f.key === key)!);
const open = (o: Partial<OpenCondition>): OpenCondition =>
  ({ condKey: null, condKind: 'show', condGroup: conditionToWork(undefined), fillIndex: 0, fillStepId: '', fillFieldKey: '', ...o });

describe('Signoff Form Fields edits', () => {
  it('writes a cleared Show when as no default rule', () => {
    const f = field('weldPosition');
    expect(f.defaultShowIf).toBeDefined();
    const saved = applyOpenRule(f, open({ condKey: 'weldPosition', condKind: 'show' }));
    expect(saved.defaultShowIf).toBeUndefined();
  });

  it('adds, replaces and removes Prepopulated from rules', () => {
    const f: SignoffFormField = { key: 'x', label: 'X', type: 'number' };
    const one = applyOpenRule({ ...f }, open({ condKey: 'x', condKind: 'fill', fillIndex: 0, fillStepId: WTN, fillFieldKey: 'phMin' }));
    expect(one.defaultFills).toEqual([{ from: 'wtn', fieldKey: 'phMin', when: { all: [] } }]);
    const two = applyOpenRule(one, open({ condKey: 'x', condKind: 'fill', fillIndex: 1, fillStepId: WTN, fillFieldKey: 'phMax' }));
    expect(moveDefaultFillUp(two, 1).defaultFills!.map(r => r.fieldKey)).toEqual(['phMax', 'phMin']);
    expect(applyOpenRule(one, open({ condKey: 'x', condKind: 'fill', fillIndex: 0 })).defaultFills).toBeUndefined();
  });

  it('sets Required as Never, Always or When', () => {
    const mic = field('consumableInsertId');
    expect(defaultRequiredMode(mic)).toBe('when');
    const always = withDefaultRequiredMode(mic, 'always');
    expect(defaultRequiredMode(always)).toBe('always');
    expect(always.defaultRequiredIf).toBeUndefined();
    expect(defaultRequiredMode(withDefaultRequiredMode(mic, 'never'))).toBe('never');
  });

  it('makes a new choice value from its label once, unique in the list', () => {
    expect(optionValue('Heavy Duty', [])).toBe('heavy-duty');
    expect(optionValue('Heavy Duty', ['heavy-duty'])).toBe('heavy-duty-2');
    expect(withNewOption([{ label: 'SMAW', value: 'smaw' }], 'SAW').map(o => o.value)).toEqual(['smaw', 'saw']);
    expect(isStartingOption('weldProcess', 'smaw')).toBe(true);
    expect(isStartingOption('weldProcess', 'saw')).toBe(false);
  });

  it('makes a new field of the picked Type, with a key made from its label once', () => {
    expect(newField('Heat', 'Person')).toEqual({ key: '__new', label: 'Heat', type: 'text', personSearch: true });
    expect(newFieldType(newField('Heat', 'Droplist'))).toBe('Droplist');
    expect(newFieldKey('Heat number (main)', [])).toBe('customHeatNumberMain');
    expect(newFieldKey('Heat Number', ['customHeatNumber', 'customHeatNumber2'])).toBe('customHeatNumber3');
    expect(newFieldKey('  ', [])).toBe('customField');
  });

  it('asks for a choice on a new droplist, and lets only added fields be made Inactive', () => {
    expect(fieldProblem(newField('Shift', 'Radio'))).toBe('Add at least one choice');
    expect(fieldProblem({ ...newField('Shift', 'Radio'), options: [{ label: 'Day', value: 'day' }] })).toBe('');
    expect(fieldProblem(field('decision'))).toBe('');
    expect(canSetActive(field('weldProcess'))).toBe(false);
    expect(canSetActive(newField('Shift', 'Text'))).toBe(false);
    expect(canSetActive({ ...newField('Shift', 'Text'), key: 'customShift' })).toBe(true);
  });
});
