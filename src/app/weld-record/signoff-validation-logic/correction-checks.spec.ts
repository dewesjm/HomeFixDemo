import { correctableFields, correctionCheckErrors } from './correction-checks';
import { typeValues } from '../signoff-forms-logic/stage-rules';
import { buildStages } from '../routing-logic/build-stages';
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { testJob } from '../../testing/test-job';

describe('correction checks', () => {
  const j = testJob();
  const signed = { ...buildStages(j).find(s => s.id === 'tack')!, signed: true,
    inputs: { phMin: '50', phMax: '300', actualPhMin: '100', actualPhMax: '200' } };
  const fields = { inputs: formInputFields(signed), signoffInputs: [] };
  const run = (inputs: Record<string, string>) => correctionCheckErrors(signed, j, [signed], {}, fields, { inputs, signoffInputs: {} });

  it('a changed value is checked', () => {
    expect(run({ actualPhMin: '20' })['actualPhMin']).toBe('Out of Range');
    expect(run({ actualPhMin: '120' })).toEqual({});
  });

  it('a field whose Check compares with the changed one is checked too', () => {
    expect(run({ actualPhMin: '250' })['actualPhMax']).toBe('Actual PH Max is below Actual PH Min');
  });

  it('fields nobody touched are left alone', () => {
    const old = { ...signed, inputs: { ...signed.inputs, actualIpMin: '5', ipMin: '10', ipMax: '20' } };
    const errors = correctionCheckErrors(old, j, [old], {}, { inputs: formInputFields(old), signoffInputs: [] },
      { inputs: { actualPhMin: '120' }, signoffInputs: {} });
    expect(errors).toEqual({});
  });

  it('Weld Build-Up: which items were affected can be corrected; the read-only item names cannot', () => {
    const job = { ...j, joiningItem: 'Pipe A', joinToItem: 'Pipe B' };
    const fit = { ...buildStages(job).find(s => s.id === 'fit')!, ...typeValues('weld-buildup'), signed: true,
      inputs: { joiningItemName: 'Pipe A', joinToItemName: 'Pipe B', joiningItemAffected: 'yes' } };
    const keys = correctableFields(fit, job, [fit], {}).inputs.map(f => f.key);
    expect(keys).toContain('joiningItemAffected');
    expect(keys).toContain('joinToItemAffected');
    expect(keys).not.toContain('joiningItemName');
  });
});
