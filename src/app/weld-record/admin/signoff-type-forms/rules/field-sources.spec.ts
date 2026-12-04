import { canCheck, ewaccMismatchWarning, fillSourceFields, ownTypedFields } from './field-sources';
import { EWACC, THIS_STEP, WTN } from './definition-edits';

describe('Signoff Type Forms field sources', () => {
  it('lists the form\'s own fields other than the one being edited', () => {
    const keys = ownTypedFields([{ key: 'actualPhMin' }, { key: 'partial' }, { key: 'gone-from-catalog' }], 'pipe', 'root', 'partial').map(f => f.key);
    expect(keys).toEqual(['actualPhMin']);
  });

  it('gives each Prepopulated from source its fields', () => {
    const thisStep = { acts: [{ key: 'actualPhMin' }, { key: 'partial' }], except: 'partial' };
    const none = () => [];
    expect(fillSourceFields(WTN, thisStep, 'pipe', none).map(f => f.key)).toContain('weldProcess');
    expect(fillSourceFields(EWACC, thisStep, 'pipe', none).map(f => f.key)).toContain('wtn');
    expect(fillSourceFields(THIS_STEP, thisStep, 'pipe', none)).toEqual([{ key: 'actualPhMin', label: 'Actual PH Min' }]);
  });

  it('allows Checks on typed-in Text and Number fields only', () => {
    expect(canCheck('actualPhMin')).toBeTrue();
    expect(canCheck('partial')).toBeFalse();
  });

  it('warns when Options from and Prepopulated from EWACC name different EWACC fields', () => {
    const when = { op: 'all' as const, items: [] };
    expect(ewaccMismatchWarning({ key: 'wtn', fills: [{ from: 'ewacc', fieldKey: 'wtn', when }] })).toBe('');
    expect(ewaccMismatchWarning({ key: 'wtn', fills: [{ from: 'ewacc', fieldKey: 'weldProcess', when }] }))
      .toBe('Options from is EWACC > WTN, but Prepopulated from EWACC fills from Weld Process.');
  });
});
