import { TestBed } from '@angular/core/testing';
import { replayRouting } from './replay-routing';
import { withoutLastSignoff } from './routing-record';
import { activeStageId } from './current-routing';
import { addStageTemplate, deleteStageTemplate, getTemplates, reorderStageTemplates, updateStageTemplate } from './routing-settings-rules';
import { all } from '../conditions-logic/condition-builders';
import { RoutingEvent } from '../model/routing-record';
import { SignoffService } from '../services/signoff.service';
import { WorkflowStore } from '../services/workflow-store.service';
import { Job, JOBS } from '../../data/jobs';

/* N Ind 3, no attribute codes: pre-fit, fit, tack, fitup-insp, ... root-weld, ... */
function freshJob(): Job {
  return { ...JOBS[0], id: 'replay-test', _fresh: true, nInd: '3', ndt: '', ndtRoot: '', ndtEach: '', ndtFinal: '', rtRoot: '', rtFinal: '', ut: '',
    jointDesign: 'C-18', sfff: '', dssAaa: '', ss: 'SS', attributeCode1: '', attributeCode2: '', attributeCode3: '', attributeCode4: '', refitNumber: '', repairNumber: '' };
}

describe('replayRouting', () => {
  let signoff: SignoffService;
  let store: WorkflowStore;
  let job: Job;
  const tackThen = getTemplates('pipe').find(t => t.id === 'tack')!.thenRules;
  const replayed = () => { const wf = store.workflowFor(job)(); return replayRouting(job, wf.record!, wf.fabricationData).stages; };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    signoff = TestBed.inject(SignoffService);
    store = TestBed.inject(WorkflowStore);
    job = freshJob();
    for (const id of ['pre-fit', 'fit', 'tack']) signoff.signStage(job, id);
  });
  afterEach(() => {
    updateStageTemplate('pipe', 'tack', { thenRules: tackThen });
    if (getTemplates('pipe').some(t => t.id === 'extra-check')) deleteStageTemplate('pipe', 'extra-check');
    localStorage.clear();
  });

  it('gives the routing the signoffs produced', () => {
    expect(activeStageId(replayed())).toBe('fitup-insp');
    expect(replayed().filter(s => s.signed).map(s => s.id)).toEqual(['pre-fit', 'fit', 'tack']);
  });

  it('keeps the destination a signoff took when its Then go to rule is edited later', () => {
    updateStageTemplate('pipe', 'tack', { thenRules: [{ when: all(), to: 'pre-fit' }] });
    expect(activeStageId(replayed())).toBe('fitup-insp');
  });

  it('skips a required routing the settings added before where the joint is', () => {
    addStageTemplate('pipe', { id: 'extra-check', label: 'Extra Check', persona: 'Inspector' });
    const order = getTemplates('pipe').map(t => t.id).filter(id => id !== 'extra-check');
    order.splice(order.indexOf('fit') + 1, 0, 'extra-check');
    reorderStageTemplates('pipe', order);
    const stages = replayed();
    expect(stages.find(s => s.id === 'extra-check')?.required).toBeFalse();
    expect(activeStageId(stages)).toBe('fitup-insp');
  });
});

describe('withoutLastSignoff', () => {
  const signoff = (id: string) => ({ kind: 'signoff', stage: { id } } as unknown as RoutingEvent);
  const correct: RoutingEvent = { kind: 'correct', stageId: 'fit', inputs: {}, signoffInputs: {} };
  const entry: RoutingEvent = { kind: 'engineering-entry', stageId: 'root-weld', values: { phMin: '50' } };

  it('takes out the last signoff and Engineering Override values typed after it, keeping corrections', () => {
    expect(withoutLastSignoff([signoff('fit'), signoff('tack'), correct, entry])).toEqual([signoff('fit'), correct]);
  });

  it('has nothing to take out after the routing was set by hand', () => {
    expect(withoutLastSignoff([signoff('fit'), { kind: 'move', targetId: 'tack' }])).toBeNull();
    expect(withoutLastSignoff([])).toBeNull();
  });
});
