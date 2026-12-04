import { JOBS, Job } from '../../data/jobs';
import { buildStages } from '../routing-logic/build-stages';
import { formReader, stepOnlyReader } from './condition-context';
import { conditionText } from './field-rules';
import { allStepAnswerFields } from '../catalogs/field-choices';

describe('formReader', () => {
  const job: Job = { ...JOBS[0], ss: 'HI', ndtEach: 'mt', nInd: '1' };
  const ctx = formReader(buildStages(job)[0], job, []);

  it('reads Joint Details fields as Routing Settings shows them', () => {
    expect(ctx('ss')).toBe('HI');
    expect(ctx('ndtEach')).toBe('MT');
    expect(ctx('nInd')).toBe('1');
  });

  it("reads this form's fields, the routing's id and engineering override", () => {
    const stage = { ...buildStages(job)[0], inputs: { color: 'Straw' }, inspectionType: 'vt', result: 'unsat' as const, engineeringEntry: true };
    const read = formReader(stage, job, [stage]);
    expect(read('self.color')).toBe('Straw');
    expect(read('self.inspectionType')).toBe('vt');
    expect(read('self.result')).toBe('unsat');
    expect(read('self.routingId')).toBe(stage.id);
    expect(read('self.engineeringEntry')).toBe('yes');
    expect(stepOnlyReader(stage)('nInd')).toBe('');
    expect(stepOnlyReader(stage)('self.color')).toBe('Straw');
  });

  it("reads another routing's answer as Routing Settings does: blank until signed, a checkbox Yes / No", () => {
    const stages = buildStages(job);
    const field = allStepAnswerFields('pipe').find(f => f.key.startsWith('step.') && f.values.join() === 'Yes,No'
      && stages.some(s => f.key.startsWith(`step.${s.id}.`)))!;
    const [, id, key] = field.key.split('.');
    const other = { ...stages.find(s => s.id === id)!, inputs: { [key]: 'yes' }, signoffInputs: { [key]: 'yes' } };
    expect(formReader(stages[0], job, [stages[0], other])(field.key)).toBe('');
    expect(formReader(stages[0], job, [stages[0], { ...other, signed: true }])(field.key)).toBe('Yes');
    expect(conditionText({ op: 'all' as const, items: [{ field: field.key, op: 'is' as const, value: 'Yes' }] })).toBe(`${field.label} is Yes`);
  });

  it('names a Joint Details field by its label', () => {
    expect(conditionText({ op: 'all' as const, items: [{ field: 'ndtEach', op: 'is' as const, value: 'MT' }] })).toBe('joint NDT Each Layer is MT');
  });
});
