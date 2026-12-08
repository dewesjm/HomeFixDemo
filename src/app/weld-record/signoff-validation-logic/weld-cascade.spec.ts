import { formInputFields } from '../signoff-forms-logic/form-fields';
import { JOBS } from '../../data/jobs';
import { buildStages } from '../routing-logic/build-stages';
import { WorkflowStage } from '../model/workflow-types';
import { fillChanges } from '../signoff-forms-logic/field-fill';
import { isFieldLocked } from '../signoff-forms-logic/field-locks';
import { setStepFieldConfig, resetStepFieldConfig } from '../../data/signoff-type-forms';
import { getActivationForStep } from '../signoff-forms-logic/signoff-type-form-rules';
import { addProcedure, procedures, type Procedure } from '../../data/procedures';
import { SEEDED_SECTION_IDS } from '../../future/weld-engineering/procedure-sections';
import { keepProcedureStores } from '../../future/weld-engineering/testing/procedure-test-state';
import { getWtnFillValue, getFillerMetalTypeOptions } from '../../future/weld-engineering/procedure-service/procedure-usage';
import { selectChangeCascade, typedValue, FieldChange } from './weld-cascade';

const job = JOBS[0];
const stageOf = (id: string, change: Partial<WorkflowStage> = {}): WorkflowStage => ({ ...buildStages(job).find(s => s.id === id)!, ...change });
const field = (s: WorkflowStage, key: string) => formInputFields(s).find(f => f.key === key)!;
const asRecord = (changes: FieldChange[]) => Object.fromEntries(changes.map(c => [c.field.key, c.value]));

const testProcedure = (gwp: string, wtn: string, fillerMetalTypes: string[]): Omit<Procedure, 'createdAt' | 'updatedAt'> => ({
  title: 'Test procedure', status: 'active', wtn, weldProcess: 'GTAW', gwp, revision: '0', effectiveDate: '',
  processType: '', application: '', rules: [], conditions: [], extraFields: { fillerMetalTypes },
  sectionIds: [...SEEDED_SECTION_IDS], revisionHistory: [], createdBy: 'Test',
});

describe('joint-form weld-cascade', () => {
  keepProcedureStores();
  /* the cascade's changes on the step, then its fill rules, as the joint page applies them */
  const afterChange = (before: WorkflowStage, changes: FieldChange[]): Record<string, string> => {
    const after = { ...before, inputs: { ...before.inputs, ...asRecord(changes) } };
    return { ...after.inputs, ...fillChanges(before, after, [after]).values };
  };

  it('a new GWP clears a WTN it does not have and everything WTN drove, but leaves filler alone while Consumable Insert fills it', () => {
    const tack = stageOf('tack', { inputs: { wtn: '1', weldProcess: 'gtaw', phMin: 'NC', actualPhMin: 'NC', actualIpMin: '75', fillerMetalType: 'mil-70s-3' } });
    const changes = selectChangeCascade(tack, field(tack, 'weldProcedure'), 'W-102', false);
    expect(afterChange(tack, changes)).toEqual(jasmine.objectContaining(
      { weldProcedure: 'W-102', wtn: '', weldProcess: '', phMin: '', actualPhMin: '', actualIpMin: '75', fillerMetalType: '' }));
    const root = stageOf('root-weld', { inputs: { consumableInsertOnly: 'yes', fillerMetalType: 'mil-70s-3' } });
    expect('fillerMetalType' in asRecord(selectChangeCascade(root, field(root, 'weldProcedure'), 'W-102', false))).toBeFalse();
  });

  it('a new GWP keeps a WTN it also has, and its filler while the new procedure allows it', () => {
    addProcedure(testProcedure('TEST-GWP-ONE', '30.1-1', ['mil-70s-3']));
    addProcedure(testProcedure('TEST-GWP-TWO', '30.1-1', ['mil-70s-3', 'mil-80s-50']));
    addProcedure(testProcedure('TEST-GWP-THREE', '30.1-1', ['mil-80s-50']));
    const tack = stageOf('tack', { inputs: { weldProcedure: 'TEST-GWP-ONE', wtn: '30.1-1', fillerMetalType: 'mil-70s-3' } });
    const kept = asRecord(selectChangeCascade(tack, field(tack, 'weldProcedure'), 'TEST-GWP-TWO', false));
    expect('wtn' in kept).toBeFalse();
    expect('fillerMetalType' in kept).toBeFalse();
    /* the WTN stays, but the new GWP+WTN doesn't allow the filler: cleared down the chain */
    const chained = asRecord(selectChangeCascade(tack, field(tack, 'weldProcedure'), 'TEST-GWP-THREE', false));
    expect('wtn' in chained).toBeFalse();
    expect(chained['fillerMetalType']).toBe('');
  });

  it('a WTN fills in its process and PH/IP requirements, and NC requirements lock their actuals', () => {
    const proc = procedures().find(p => getWtnFillValue(p.gwp, p.wtn, 'phMin') === 'NC')!;
    const tack = stageOf('tack', { inputs: { weldProcedure: proc.gwp } });
    const set = afterChange(tack, selectChangeCascade(tack, field(tack, 'wtn'), proc.wtn, false));
    expect(set['weldProcess']).toBe(proc.weldProcess.toLowerCase());
    expect(set['phMax']).toBe(getWtnFillValue(proc.gwp, proc.wtn, 'phMax'));
    expect(set['actualPhMin']).toBe('NC');
    const filled = { ...tack, inputs: set };
    expect(isFieldLocked(filled, { key: 'actualPhMin' })).toBeTrue();
    expect(isFieldLocked(filled, { key: 'weldProcess' })).toBeTrue();
    expect(isFieldLocked({ ...filled, engineeringEntry: true }, { key: 'weldProcess' })).toBeFalse();
  });

  it('a WTN clears a filler choice it does not allow, unless a Foreman Override opened the list', () => {
    const proc = procedures().find(p => !getFillerMetalTypeOptions(p.gwp, p.wtn).some(o => o.value === 'mil-100s-1'))!;
    const tack = stageOf('tack', { inputs: { weldProcedure: proc.gwp, fillerMetalType: 'mil-100s-1' } });
    expect(asRecord(selectChangeCascade(tack, field(tack, 'wtn'), proc.wtn, false))['fillerMetalType']).toBe('');
    expect('fillerMetalType' in asRecord(selectChangeCascade(tack, field(tack, 'wtn'), proc.wtn, true))).toBeFalse();
  });

  it('a typed requirement: NC normalized and copied to its actuals, a number frees an NC actual', () => {
    const typed = stageOf('tack', { engineeringEntry: true, inputs: { phMin: '50', actualPhMin: '70' } });
    const typedChange = (st: typeof typed, raw: string): FieldChange[] => [{ field: field(st, 'phMin'), value: typedValue(field(st, 'phMin'), raw) }];
    const nc = afterChange(typed, typedChange(typed, ' nc '));
    expect(nc).toEqual(jasmine.objectContaining({ phMin: 'NC', actualPhMin: 'NC' }));
    const ncStage = { ...typed, inputs: nc };
    expect(afterChange(ncStage, typedChange(ncStage, '60')))
      .toEqual(jasmine.objectContaining({ phMin: '60', actualPhMin: '' }));
    expect(typedValue(field(typed, 'fillerMetalMic'), ' nc ')).toBe(' nc ');
  });

  it('Only Consumable Insert fills Root\'s filler from Fit (only the values Fit has) and unchecking blanks it', () => {
    const fit = stageOf('fit', { signoffInputs: { consumableInsertType: 'mil-70s-6', consumableInsertSize: '1/8' } });
    const off = stageOf('root-weld', { inputs: { fillerMetalType: 'mil-70s-3', fillerMetalMic: 'M1' } });
    const on = { ...off, inputs: { ...off.inputs, consumableInsertOnly: 'yes' } };
    expect(fillChanges(off, on, [fit, on])).toEqual({ values: { fillerMetalType: 'mil-70s-6', fillerMetalSize: '1/8' }, released: [] });
    expect(fillChanges(on, on, [on]).values).toEqual({});
    const filled = { ...on, inputs: { ...on.inputs, fillerMetalType: 'mil-70s-6', fillerMetalSize: '1/8' } };
    const unchecked = { ...filled, inputs: { ...filled.inputs, consumableInsertOnly: '' } };
    const result = fillChanges(filled, unchecked, [fit, unchecked]);
    expect(result.released).toEqual(['fillerMetalType', 'fillerMetalSize', 'fillerMetalMic']);
    expect(result.values).toEqual({ fillerMetalType: '', fillerMetalSize: '', fillerMetalMic: '' });
  });

  it("with EWACC asked, unchecking Only Consumable Insert gives Root's filler EWACC's values, its next rule", () => {
    const fit = stageOf('fit', { signoffInputs: { consumableInsertType: 'mil-70s-6', consumableInsertSize: '1/8' } });
    const ewacc = { ewaccNumber: '1234', values: { fillerMetalType: ['mil-70s-3'], fillerMetalSize: ['3/32'] } };
    const on = stageOf('root-weld', { ewacc, inputs: { consumableInsertOnly: 'yes', fillerMetalType: 'mil-70s-6', fillerMetalSize: '1/8' } });
    const unchecked = { ...on, inputs: { ...on.inputs, consumableInsertOnly: '' } };
    const result = fillChanges(on, unchecked, [fit, unchecked]);
    expect(result.released).toEqual(['fillerMetalMic']);
    expect(result.values).toEqual({ fillerMetalType: 'mil-70s-3', fillerMetalSize: '3/32' });
  });

  describe('a prepopulated field that is never disabled', () => {
    afterEach(() => resetStepFieldConfig('pipe'));

    it('is copied in when its rule starts holding, then keeps a value typed over it', () => {
      const tack = getActivationForStep({ jointType: 'pipe', typeId: 'tack' });
      setStepFieldConfig('pipe', [{ ...tack, fields: tack.fields.map(f => f.key === 'actualPhMin' ? { ...f, disabledIf: { op: 'all' as const, items: [] } } : f) }]);
      /* an engineering override, so PH Min is typed rather than prepopulated from the WTN */
      const before = stageOf('tack', { engineeringEntry: true, inputs: { phMin: '50', actualPhMin: '70' } });
      const nc = { ...before, inputs: { ...before.inputs, phMin: 'NC' } };
      expect(fillChanges(before, nc, [nc]).values).toEqual({ actualPhMin: 'NC' });
      const typedOver = { ...nc, inputs: { ...nc.inputs, actualPhMin: '80' } };
      expect(isFieldLocked(typedOver, { key: 'actualPhMin' })).toBeFalse();
      expect(fillChanges(typedOver, { ...typedOver, inputs: { ...typedOver.inputs, ipMin: '60' } }, [typedOver]).values).toEqual({});
    });
  });
});
