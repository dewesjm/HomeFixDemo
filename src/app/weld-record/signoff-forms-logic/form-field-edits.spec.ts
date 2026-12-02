import { getSignoffFormFields, isAddedSignoffFormField, SignoffFormField } from '../../data/signoff-form-fields';
import {
  canEditFills, canEditLabel, fieldProblem, hasNumberFormat, hasTextFormat, hasTypedOptions, savedFormFields,
} from './form-field-edits';

/* the starting rows only: the table is cached, so other specs' added fields may be in it */
const rows = () => structuredClone(getSignoffFormFields().filter(f => !isAddedSignoffFormField(f.key)));
const field = (key: string) => rows().find(f => f.key === key)!;
const saved = (sent: unknown) => {
  const r = savedFormFields(rows(), sent);
  if ('problem' in r) throw new Error(r.problem);
  return r;
};
const problem = (sent: unknown) => {
  const r = savedFormFields(rows(), sent);
  return 'problem' in r ? r.problem : '';
};

describe('Signoff Form Fields: what admin may change', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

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

  it('refuses a blank label or a lowest above the highest', () => {
    expect(fieldProblem({ key: 'x', label: ' ', type: 'text' })).toBe('Label is required');
    expect(fieldProblem({ key: 'x', label: 'X', type: 'number', min: 5, max: 1 })).toContain('Lowest');
    expect(fieldProblem({ key: 'x', label: 'X', type: 'number', min: 1, max: 5 })).toBe('');
  });

  it('saves what a field allows, sent whole', () => {
    const r = saved({ ...field('rtFileNumber'), label: ' RT File ', maxLength: 12 });
    expect(r.added).toBe(false);
    expect(r.field).toEqual({ key: 'rtFileNumber', label: 'RT File', type: 'text', maxLength: 12 });
    expect(r.rows.length).toBe(rows().length);
  });

  it('refuses a change the field does not allow', () => {
    expect(problem({ ...field('rtFileNumber'), type: 'number' })).toBe("type can't be changed on RT File Number");
    expect(problem({ ...field('decision'), label: 'Result' })).toContain("label can't be changed");
    expect(problem({ ...field('weldProcess'), inactive: true })).toContain("inactive can't be changed");
    expect(problem({ ...field('phMin'), decimals: 6 })).toBe('decimals must be a whole number from 0 to 4');
    expect(problem({ key: 'nope', label: 'X', type: 'text' })).toContain('No field has the key nope');
  });

  it('keeps starting choices and makes a stored value for a new one', () => {
    const f = field('weldProcess');
    expect(problem({ ...f, options: f.options!.slice(1) })).toBe("SMAW is a starting choice and can't be removed");
    const r = saved({ ...f, options: [...f.options!, { label: 'Submerged Arc' }] });
    expect(r.field.options!.at(-1)).toEqual({ label: 'Submerged Arc', value: 'submerged-arc' });
  });

  it('adds a field with a key made from its label, and only the Types an added field can have', () => {
    const r = saved({ label: 'Heat Number', type: 'text', maxLength: 20, inactive: false });
    expect(r.added).toBe(true);
    expect(r.field).toEqual({ key: 'customHeatNumber', label: 'Heat Number', type: 'text', maxLength: 20 } as SignoffFormField);
    expect(saved({ label: 'Shift', type: 'radio', options: [{ label: 'Day' }] }).field.options).toEqual([{ label: 'Day', value: 'day' }]);
    expect(problem({ label: 'Shift', type: 'radio' })).toBe('Add at least one choice');
    expect(problem({ label: 'X', type: 'special' })).toContain('type must be one of');
    expect(problem({ label: 'X', type: 'number', maxLength: 3 })).toBe("maxLength can't be set on a new number field");
    expect(problem({ label: 'X', type: 'text', ownComponent: true })).toContain("ownComponent can't be set");
  });
});
