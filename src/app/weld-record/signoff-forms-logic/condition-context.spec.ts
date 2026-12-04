import { JOBS, Job } from '../../data/jobs';
import { buildStages } from '../routing-logic/build-stages';
import { formReader, stepOnlyReader } from './condition-context';
import { conditionText } from './field-rules';

describe('formReader', () => {
  const job: Job = { ...JOBS[0], ss: 'HI', ndtEach: 'mt', nInd: '1' };
  const ctx = formReader(buildStages(job)[0], job, []);

  it('reads Joint Details fields as Routing Settings shows them', () => {
    expect(ctx('ss')).toBe('HI');
    expect(ctx('ndtEach')).toBe('MT');
    expect(ctx('nInd')).toBe('1');
  });

  it("reads this form's fields, the routing's id and engineering override, and another routing's field", () => {
    const stage = { ...buildStages(job)[0], inputs: { color: 'Straw' }, inspectionType: 'vt', result: 'unsat' as const, engineeringEntry: true };
    const other = { ...buildStages(job)[1], inputs: { gwp: 'G1' } };
    const read = formReader(stage, job, [stage, other]);
    expect(read('self.color')).toBe('Straw');
    expect(read('self.inspectionType')).toBe('vt');
    expect(read('self.result')).toBe('unsat');
    expect(read('self.routingId')).toBe(stage.id);
    expect(read('self.engineeringEntry')).toBe('yes');
    expect(read(`step.${other.id}.gwp`)).toBe('G1');
    expect(stepOnlyReader(stage)('nInd')).toBe('');
    expect(stepOnlyReader(stage)('self.color')).toBe('Straw');
  });

  it('names a Joint Details field by its label', () => {
    expect(conditionText({ op: 'all' as const, items: [{ field: 'ndtEach', op: 'is' as const, value: 'MT' }] })).toBe('joint NDT Each Layer is MT');
  });
});
