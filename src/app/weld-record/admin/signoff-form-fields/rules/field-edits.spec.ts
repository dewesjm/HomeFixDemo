import { getSignoffFormFields, SignoffFormField } from '../../../../data/signoff-form-fields';
import { conditionToWork } from '../../signoff-type-forms/rules/condition-work';
import { OpenCondition, WTN } from '../../signoff-type-forms/rules/definition-edits';
import {
  applyOpenRule, canEditFills, canEditLabel, canSetActive, defaultRequiredMode, fieldProblem, hasNumberFormat, hasTextFormat, hasTypedOptions,
  isStartingOption, moveDefaultFillUp, newField, newFieldKey, newFieldType, optionValue, withDefaultRequiredMode, withNewOption,
} from './field-edits';

const field = (key: string) => structuredClone(getSignoffFormFields().find(f => f.key === key)!);
const open = (o: Partial<OpenCondition>): OpenCondition =>
  ({ condKey: null, condKind: 'show', condGroup: conditionToWork(undefined), fillIndex: 0, fillStepId: '', fillFieldKey: '', ...o });

describe('Signoff Form Fields edits', () => {
  it('says what each kind of field lets admin change', () => {
    expect(hasTypedOptions(field('weldProcess'))).toBe(true);
    expect(hasTypedOptions(field('weldPosition'))).toBe(false);
    expect(hasTypedOptions(field('type'))).toBe(false);
    expect(hasNumberFormat(field('phMin'))).toBe(true);
    expect(hasTextFormat(field('rtFileNumber'))).toBe(true);
    expect(hasTextFormat(field('oversightInspector'))).toBe(false);
    expect(canEditLabel(field('decision'))).toBe(false);
    expect(canEditLabel(field('references'))).toBe(true);
    expect(canEditFills(field('references'))).toBe(false);
    expect(canEditFills(field('phMin'))).toBe(true);
  });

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

  it('refuses a blank label or a lowest above the highest', () => {
    expect(fieldProblem({ key: 'x', label: ' ', type: 'text' })).toBe('Label is required');
    expect(fieldProblem({ key: 'x', label: 'X', type: 'number', min: 5, max: 1 })).toContain('Lowest');
    expect(fieldProblem({ key: 'x', label: 'X', type: 'number', min: 1, max: 5 })).toBe('');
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
