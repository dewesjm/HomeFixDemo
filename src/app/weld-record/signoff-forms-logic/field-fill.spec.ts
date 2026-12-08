import { JOBS, Job } from '../../data/jobs';
import { buildStages } from '../routing-logic/build-stages';
import { WorkflowStage } from '../model/workflow-types';
import { typeValues } from './stage-rules';
import { fillChanges, withFills } from './field-fill';
import { fillSourceText } from './field-rules';

const job = (over: Partial<Job> = {}): Job => ({ ...JOBS[0], ...over });
const buildup = (j: Job, inputs: Record<string, string> = {}): WorkflowStage =>
  ({ ...buildStages(j).find(s => s.id === 'fit')!, ...typeValues('weld-buildup'), inputs });

describe('Prepopulated from the joint', () => {
  it('fills Weld Build-Up\'s Joining Item and Join To Item from the joint when the form opens', () => {
    const j = job({ joiningItem: 'Pipe A', joinToItem: 'Elbow B' });
    const st = buildup(j);
    const filled = withFills(st, st, [st], { job: j, fab: {} });
    expect(filled.inputs['joiningItemName']).toBe('Pipe A');
    expect(filled.inputs['joinToItemName']).toBe('Elbow B');
  });

  it('follows the joint: a stale value is replaced, even when nothing else on the step changed', () => {
    const j = job({ joiningItem: 'Pipe C' });
    const st = buildup(j, { joiningItemName: 'Pipe A' });
    expect(fillChanges(st, st, [st], { job: j, fab: {} }).values['joiningItemName']).toBe('Pipe C');
  });

  it('leaves the field alone without the joint', () => {
    const st = buildup(job({ joiningItem: 'Pipe A' }));
    expect(withFills(st, st, [st]).inputs['joiningItemName']).toBeUndefined();
  });

  it('names the joint as the source', () => {
    expect(fillSourceText({ from: 'joint', fieldKey: 'joiningItem', when: { op: 'all', items: [] } }, id => id)).toBe("the joint's Joining Item");
  });
});
