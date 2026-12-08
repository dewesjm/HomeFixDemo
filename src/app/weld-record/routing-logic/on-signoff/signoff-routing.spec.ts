import { all, is } from '../../conditions-logic/condition-builders';
import { originalInspectionType, performedInspectionType } from '../../conditions-logic/inspection-types';
import { JOBS, Job } from '../../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../../model/workflow-types';
import { routeSignoff } from './signoff-routing';
import { newWorkflow } from '../build-stages';
import { activeStageId } from '../current-routing';
import { updateStageTemplate } from '../routing-settings-rules';
import { getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../../data/signoff-type-routing';
import { typeChange } from '../../signoff-forms-logic/stage-rules';
import { setStepFieldConfig, resetStepFieldConfig } from '../../../data/signoff-type-forms';
import { getActivationForStep } from '../../signoff-forms-logic/signoff-type-form-rules';

describe('Inserted routing table decisions', () => {
  let job: Job;
  let wf: JobWorkflow;
  beforeEach(() => {
    localStorage.clear();
    setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe'));
    job = Object.assign({ ...JOBS[0], id: 'signoff-routing-test', _fresh: true }, { nInd: '3', ndtRoot: 'PT', ndtEach: 'PT', ndtFinal: 'PT', materialType1: '02-CS', materialType2: '02-CS', attributeCode1: '', attributeCode2: '', attributeCode3: '', attributeCode4: '' });
    wf = newWorkflow(job);
  });
  afterEach(() => { localStorage.clear(); setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe')); resetStepFieldConfig('pipe'); });
  const stage = (wf: JobWorkflow, id: string) => wf.stages.find(s => s.id === id)!;
  function sign(id: string, patch: Partial<WorkflowStage> = {}) {
    wf = { ...wf, stages: wf.stages.map(s => s.id === id ? { ...s, ...patch, inputs: { ...s.inputs, ...patch.inputs } } : s) };
    const routed = routeSignoff(wf, job, id);
    wf = { ...wf, stages: routed.stages, fabricationData: routed.fabricationData };
    return routed;
  }
  function repair(ndt = 'root-ndt-mtpt') {
    sign(ndt, { inspectionType: 'pt', signoffType: 'pt', inputs: { result: 'unsat' } });
    expect(activeStageId(wf.stages)).toBe('repair');
  }
  function weldRepair() { sign('repair', { inputs: { ...stage(wf, 'repair').inputs, repairType: 'weld-repair' } }); }
  function selectExcavation(type: string) {
    const exc = stage(wf, 'excavation-ndt');
    Object.assign(exc, typeChange(exc, type));
  }
  it('Defer Tack names the routings it turns on and off by routing name', () => {
    const fit = stage(wf, 'fit');
    const routed = sign('fit', { signoffInputs: { ...fit.signoffInputs, deferTack: 'yes' } });
    expect(routed.reasons.some(r => r.startsWith('Deferred Tack is now required'))).toBeTrue();
    expect(routed.reasons.some(r => r.startsWith('Tack is skipped'))).toBeTrue();
  });
  it('excludes added templates from every new joint', () => {
    expect(wf.stages.some(s => ['repair', 'excavation-ndt', 'engineering-hold'].includes(s.id))).toBeFalse();
  });
  for (const nInd of ['1', '2', '3']) {
    it(`routes the indicator ${nInd} thickness confirmation to UT/RT before the Repair Code`, () => {
      job.nInd = nInd;
      job.rtRoot = '360';
      wf = newWorkflow(job);
      repair(`${nInd === '3' ? '' : 'nqc-'}root-ndt-mtpt`);
      const key = nInd === '1' ? 'allowableThicknessExceededN1' : 'allowableThicknessExceededN23';
      sign('repair', { inputs: { ...stage(wf, 'repair').inputs, repairType: 'cut', [key]: 'yes' } });
      expect(activeStageId(wf.stages)).toBe(`${nInd === '3' ? '' : 'nqc-'}root-ndt-utrt`);
      expect(wf.stages.some(s => s.id === 'excavation-ndt')).toBeFalse();
    });
  }

  it('an edited Repair rule changes the destination for numbered rounds', () => {
    repair();
    updateStageTemplate('pipe', 'repair', { thenRules: [{ when: all(), to: 'tack' }] });
    sign('repair', { inputs: { ...stage(wf, 'repair').inputs, repairType: 'grind' } });
    expect(activeStageId(wf.stages)).toBe('tack');
    expect(stage(wf, 'root-ndt-mtpt').signed).toBeFalse();
  });
  for (const code of ['grind', 'weld-repair', 'cut']) {
    it(`${code} with no matching Repair rule blocks signing, like any Repair Code`, () => {
      repair();
      updateStageTemplate('pipe', 'repair', { thenRules: [] });
      expect(() => sign('repair', { inputs: { ...stage(wf, 'repair').inputs, repairType: code } }))
        .toThrowError(/has no matching Repair destination rule/);
      expect(wf.stages.some(s => s.id === 'excavation-ndt')).toBeFalse();
    });
  }
  for (const phase of ['root', 'layer', 'final']) {
    for (const nInd of ['1', '3']) {
      it(`resolves ${phase} rejecting NDT for Nuclear Indicator ${nInd}`, () => {
        job.nInd = nInd;
        wf = newWorkflow(job);
        const ndt = `${nInd === '1' ? 'nqc-' : ''}${phase}-ndt-mtpt`;
        repair(ndt);
        sign('repair', { inputs: { ...stage(wf, 'repair').inputs, repairType: 'grind' } });
        expect(activeStageId(wf.stages)).toBe(ndt);
      });
    }
  }
  it('preserves the Type exception outcome through picking a Type and routes to phase VT/5X', () => {
    job.materialType2 = '12-SS304';
    repair(); weldRepair();
    expect(stage(wf, 'excavation-ndt').typeOptions?.map(t => t.value)).toEqual(['5x']);
    expect(getActivationForStep(stage(wf, 'excavation-ndt')).fields.map(f => f.key)).toEqual(['type']);
    selectExcavation('5x');
    expect(originalInspectionType(stage(wf, 'excavation-ndt'), wf.stages)).toBe('pt');
    expect(performedInspectionType(stage(wf, 'excavation-ndt'))).toBe('5x');
    sign('excavation-ndt', { inputs: { result: 'sat' } });
    expect(activeStageId(wf.stages)).toBe('root-ndt-vt5x');
    expect(stage(wf, 'root-ndt-vt5x').typeOptions?.map(t => t.value)).toContain('5x');
  });
  it('evaluates the Type actually selected at Excavation rather than an earlier replacement outcome', () => {
    job.materialType2 = '12-SS304';
    setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe').map(r => r.stepId === 'excavation-ndt'
      ? { ...r, typeSource: undefined, types: [{ type: '5x' }, { type: 'pt' }] } : r));
    repair(); weldRepair(); selectExcavation('5x'); selectExcavation('pt');
    expect(originalInspectionType(stage(wf, 'excavation-ndt'), wf.stages)).toBe('pt');
    sign('excavation-ndt', { inputs: { result: 'sat' } });
    expect(activeStageId(wf.stages)).toBe('root-ndt-mtpt');
  });
  it('returning from Excavation cannot restore a Type removed in configuration', () => {
    job.materialType2 = '12-SS304';
    repair(); weldRepair(); selectExcavation('5x');
    setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe').map(r => r.stepId === 'root-ndt-vt5x'
      ? { ...r, types: r.types.filter(t => t.type !== '5x') } : r));
    sign('excavation-ndt', { inputs: { result: 'sat' } });
    expect(stage(wf, 'root-ndt-vt5x').typeOptions?.map(t => t.value)).toEqual(['vt']);
  });
  it('applies enable conditions to added Repair routings', () => {
    setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe').map(r => r.stepId === 'repair'
      ? { ...r, types: r.types.map(t => ({ ...t, enableWhen: all(is('nInd', '1')) })) } : r));
    repair();
    expect(stage(wf, 'repair').typeOptions).toEqual([]);
    expect(stage(wf, 'repair').inspectionType).toBe('');
  });
  it('an edited Excavation rule replaces the default return to rejecting NDT', () => {
    repair(); weldRepair(); selectExcavation('pt');
    updateStageTemplate('pipe', 'excavation-ndt', { thenRules: [{ when: all(), to: 'fit' }] });
    sign('excavation-ndt', { inputs: { result: 'sat' } });
    expect(activeStageId(wf.stages)).toBe('fit');
  });
  it('an Excavation reject rule can add Engineering Hold instead of returning to Repair', () => {
    repair(); weldRepair(); selectExcavation('pt');
    updateStageTemplate('pipe', 'excavation-ndt', { rejectRules: [{ when: all(), to: 'engineering-hold' }], rejectRulesEdited: true });
    sign('excavation-ndt', { inputs: { result: 'unsat' } });
    expect(activeStageId(wf.stages)).toBe('engineering-hold');
  });
  it('an accepted signoff can add Repair or Engineering Hold', () => {
    updateStageTemplate('pipe', 'root-ndt-mtpt', { thenRules: [{ when: all(), to: 'repair' }] });
    sign('root-ndt-mtpt', { inspectionType: 'pt', signoffType: 'pt', inputs: { result: 'sat' } });
    expect(activeStageId(wf.stages)).toBe('repair');
    updateStageTemplate('pipe', 'repair', { thenRules: [{ when: all(), to: 'engineering-hold' }] });
    sign('repair');
    expect(activeStageId(wf.stages)).toBe('engineering-hold');
  });
  it('Excavation reads edits to the shared inspection form', () => {
    repair(); weldRepair(); selectExcavation('pt');
    setStepFieldConfig('pipe', [{ typeId: 'pt', fields: [{ key: 'procedureUsed', line: 1 }] }]);
    expect(getActivationForStep(stage(wf, 'excavation-ndt')).fields.map(f => f.key)).toEqual(['procedureUsed']);
  });
});
