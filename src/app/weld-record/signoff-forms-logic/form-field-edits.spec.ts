import { getSignoffFormFields, SignoffFormField } from '../../data/signoff-form-fields';
import {
  canSetReadOnly, fieldProblem, hasNumberFormat, hasTextFormat, hasTypedOptions, savedFormFields,
} from './form-field-edits';

/* the starting rows only: the table is cached, so other specs' added fields may be in it */
const rows = () => structuredClone(getSignoffFormFields().filter(f => !f.key.startsWith('custom')));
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
    expect(canSetReadOnly(field('joiningItemName'))).toBe(true);
    expect(canSetReadOnly(field('references'))).toBe(false);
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
    expect(problem({ ...field('references'), disabled: true })).toBe("disabled can't be changed on References");
    expect(saved({ ...field('rtFileNumber'), disabled: true }).field.disabled).toBe(true);
    expect(saved({ ...field('joiningItemName'), disabled: false }).field.disabled).toBeUndefined();
    expect(problem({ ...field('phMin'), decimals: 6 })).toBe('decimals must be a whole number from 0 to 4');
    expect(problem({ key: 'nope', label: 'X', type: 'text' })).toContain('No field has the key nope');
  });

  it('treats the seeded fields like any other: choices removable, Inactive allowed, a stored value for a new choice', () => {
    const f = field('weldProcess');
    expect(saved({ ...f, options: f.options!.slice(1) }).field.options!.map(o => o.value)).not.toContain('smaw');
    expect(saved({ ...f, inactive: true }).field.inactive).toBe(true);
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

  it('changes where a droplist gets its choices: a source, or back to a typed list', () => {
    const toSource = saved({ ...field('weldProcess'), options: undefined, optionsFrom: 'EWACC > Weld Process' }).field;
    expect(toSource.optionsFrom).toBe('EWACC > Weld Process');
    expect(toSource.options).toBeUndefined();
    const { optionsFrom: _f, ...typed } = field('procedureUsed');
    expect(problem(typed)).toBe('Add at least one choice');
    expect(saved({ ...typed, options: [{ label: 'Acme' }] }).field).toEqual(jasmine.objectContaining({ options: [{ label: 'Acme', value: 'acme' }] }));
    expect(problem({ ...field('weldProcess'), optionsFrom: 'Somewhere' })).toContain('optionsFrom must be a source');
    expect(saved({ ...field('weldProcess'), optionsFrom: 'Admin > Repair Codes' }).field.options).toBeUndefined();
    expect(saved({ label: 'Shift Lead Color', type: 'select', optionsFrom: 'Admin > Repair Codes' }).field.optionsFrom).toBe('Admin > Repair Codes');
    expect(problem({ label: 'X', type: 'text', optionsFrom: 'Admin > Repair Codes' })).toBe('optionsFrom can only be set on a select or radio field');
  });

  it('saves a Filtered by only on half of a paired table, by a field with the other half', () => {
    expect(field('penetrantType').filteredBy).toBe('penetrantManufacturer');
    expect(saved({ ...field('penetrantType'), filteredBy: undefined }).field.filteredBy).toBeUndefined();
    expect(problem({ ...field('penetrantManufacturer'), filteredBy: 'penetrantType' })).toBe('Penetrant Type is already filtered by Penetrant Manufacturer');
    expect(problem({ ...field('penetrantType'), filteredBy: 'weldColor' })).toBe("Weld Color doesn't take its options from Admin > Penetrant Types: Manufacturer");
    expect(problem({ ...field('weldColor'), filteredBy: 'penetrantType' })).toContain('Filtered by needs an Options from that is half of a pair');
    expect(problem({ ...field('penetrantType'), filteredBy: 'nothing' })).toBe('No field has the key nothing');
    expect(problem({ ...field('penetrantType'), filteredBy: 3 })).toBe('filteredBy must be a field key, or left out');
    /* the field filtering another can't leave the pair */
    const { optionsFrom: _f, ...typed } = field('penetrantManufacturer');
    expect(problem({ ...typed, options: [{ label: 'Acme' }] })).toBe('Penetrant Type is filtered by this field: change its Filtered by first');
  });

  it('lets any Text field take Number or NC, PH/IP included', () => {
    expect(field('phMin')).toEqual(jasmine.objectContaining({ type: 'text', textFormat: 'numberOrNc' }));
    expect(hasTextFormat(field('phMin'))).toBe(false);
    expect(saved({ ...field('phMin'), textFormat: undefined }).field.textFormat).toBeUndefined();

    const added = saved({ label: 'Preheat Check', type: 'text', textFormat: 'numberOrNc', decimals: 0 });
    expect(added.field).toEqual({ key: 'customPreheatCheck', label: 'Preheat Check', type: 'text', textFormat: 'numberOrNc', decimals: 0 });
    expect(problem({ label: 'X', type: 'text', textFormat: 'numberOrNc', maxLength: 3 })).toBe("maxLength can't be set on a new text field");
    expect(problem({ label: 'X', type: 'number', textFormat: 'numberOrNc' })).toBe('textFormat can only be set on a text field');
    expect(problem({ label: 'X', type: 'text', textFormat: 'other' })).toBe('textFormat must be numberOrNc or left out');

    /* switching an added field back to Any text: its number Format goes with it */
    const back = savedFormFields(added.rows, { key: added.field.key, label: 'Preheat Check', type: 'text', maxLength: 5 });
    expect('problem' in back ? back.problem : back.field).toEqual({ key: 'customPreheatCheck', label: 'Preheat Check', type: 'text', maxLength: 5 });
    const mixed = savedFormFields(added.rows, { ...added.field, maxLength: 5 });
    expect('problem' in mixed ? mixed.problem : '').toBe("maxLength can't be changed on Preheat Check");
  });
});
