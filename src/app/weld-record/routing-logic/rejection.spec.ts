import { all, is } from '../conditions-logic/condition-builders';
import { JOBS, Job } from '../../data/jobs';
import { newWorkflow } from './build-stages';
import { activeStageId, setRoutingFrom } from './current-routing';
import { routeSignoff } from './on-signoff/signoff-routing';
import { getTemplates, updateStageTemplate } from './routing-settings-rules';
import { typeValues } from '../signoff-forms-logic/stage-rules';
import { canReject, isRejected, outcomeText, readsRejection, rejectedWhen, rejectionFieldKeys } from './rejection';
import { correctableFields } from '../signoff-validation-logic/correction-checks';
import { JobWorkflow } from '../model/workflow-types';

const job = (): Job => ({ ...JOBS[0], nInd: '3', ndtEach: '', ndtRoot: 'VT', ndtFinal: 'VT' });
/* a joint at `id` with everything before it signed, and `id` answered as `inputs` with Type `type` */
const at = (j: Job, id: string, type: string, inputs: Record<string, string>): JobWorkflow => {
  const wf = newWorkflow(j);
  const i = wf.stages.findIndex(s => s.id === id);
  const stages = wf.stages.map((s, k) => k < i ? { ...s, signed: true, signedAt: '2026-01-01' }
    : k === i ? { ...s, ...typeValues(type), inputs: { ...s.inputs, ...inputs } } : s);
  return { ...wf, stages: setRoutingFrom(stages, id) };
};

describe('Rejected when (Admin > Routing Settings)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectedWhen: all(is('self.result', 'unsat')) });
    localStorage.clear();
  });

  it('starts as "Inspection Results is UNSAT" on the inspecting routings and on nothing else', () => {
    const seeded = getTemplates('pipe').filter(t => t.rejectedWhen).map(t => t.id);
    for (const id of ['fitup-insp', 'nqc-fitup-insp', 'root-ndt-vt5x', 'review-o63', 'review-o04', 'excavation-ndt']) expect(seeded).withContext(id).toContain(id);
    for (const id of ['fit', 'tack', 'root-weld', 'repair', 'engineering-hold', 'sold']) expect(seeded).withContext(id).not.toContain(id);
    const ndt = newWorkflow(job()).stages.find(s => s.id === 'root-ndt-vt5x')!;
    expect(rejectedWhen(ndt)).toEqual(all(is('self.result', 'unsat')));
    expect(rejectionFieldKeys(ndt)).toEqual(['result']);
  });

  it('rejects only when the condition matches the answers, and never without a condition', () => {
    const j = job();
    const ndt = (result: string) => at(j, 'root-ndt-vt5x', 'vt', { result }).stages.find(s => s.id === 'root-ndt-vt5x')!;
    expect(isRejected(ndt('unsat'), j, [], {})).toBeTrue();
    expect(isRejected(ndt('sat'), j, [], {})).toBeFalse();
    updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectedWhen: undefined });
    expect(canReject(ndt('unsat'))).toBeFalse();
    expect(isRejected(ndt('unsat'), j, [], {})).toBeFalse();
  });

  it('any field can reject: a routing set to reject on Partial rejects on it, whatever Inspection Results says', () => {
    const j = job();
    updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectedWhen: all(is('self.partial', 'yes')) });
    const wf = at(j, 'root-ndt-vt5x', 'vt', { result: 'sat', partial: 'yes' });
    const routed = routeSignoff(wf, j, 'root-ndt-vt5x');
    expect(routed.rejected).toBeTrue();
    expect(routed.stages.find(s => s.id === 'root-ndt-vt5x')!.outcome).toBe('rejected');
    expect(activeStageId(routed.stages)).toBe('repair');
    const accepted = routeSignoff(at(j, 'root-ndt-vt5x', 'vt', { result: 'unsat', partial: '' }), j, 'root-ndt-vt5x');
    expect(accepted.rejected).toBeFalse();
    expect(accepted.stages.find(s => s.id === 'root-ndt-vt5x')!.outcome).toBe('accepted');
  });

  it('records the outcome on the route, so a replay repeats it', () => {
    const j = job();
    const routed = routeSignoff(at(j, 'root-ndt-vt5x', 'vt', { result: 'unsat' }), j, 'root-ndt-vt5x');
    expect(routed.route.rejected).toBeTrue();
    updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectedWhen: undefined });
    const replayed = routeSignoff(at(j, 'root-ndt-vt5x', 'vt', { result: 'unsat' }), j, 'root-ndt-vt5x', false, routed.route);
    expect(replayed.rejected).toBeTrue();
  });

  it('History shows Accepted or Rejected only on a routing that can be rejected', () => {
    const stages = newWorkflow(job()).stages;
    const ndt = stages.find(s => s.id === 'root-ndt-vt5x')!;
    expect(outcomeText(ndt, true)).toBe('Rejected');
    expect(outcomeText(ndt, false)).toBe('Accepted');
    expect(outcomeText(stages.find(s => s.id === 'fit')!, false)).toBe('');
  });

  it('Correct cannot change a field the Rejected when reads', () => {
    const j = job();
    updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectedWhen: all(is('self.partial', 'yes')) });
    const wf = at(j, 'root-ndt-vt5x', 'vt', { result: 'sat', partial: '' });
    const signed = { ...wf.stages.find(s => s.id === 'root-ndt-vt5x')!, signed: true };
    expect(readsRejection(signed, 'partial')).toBeTrue();
    expect(readsRejection(signed, 'result')).toBeFalse();
    const keys = correctableFields(signed, j, wf.stages, {}).inputs.map(f => f.key);
    expect(keys).not.toContain('partial');
    expect(keys).toContain('procedureUsed');
  });
});
