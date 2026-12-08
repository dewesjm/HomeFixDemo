import { all, is, isNot, contains } from '../conditions-logic/condition-builders';
import { buildStages } from './build-stages';
import { calculateRouting } from './calculate-routing';
import { WorkflowStage } from '../model/workflow-types';

import { updateStageTemplate, reorderStageTemplates, getTemplates } from './routing-settings-rules';
import { fabricationEditable, activeStageId } from './current-routing';
import { JOBS, Job } from '../../data/jobs';
import { jointAttributeCodes } from '../attribute-codes-logic/attribute-context';
import { getJointDesign } from '../../data/joint-designs';
import { NQC_SPLIT_STEP_IDS, nqcStepId } from '../../data/welding-step-ids';
import { conditionsMatch } from '../conditions-logic/joint-conditions';
import { describeConditions } from '../conditions-logic/condition-text';
import { DEFAULT_STEP_CONDITIONS } from '../../data/welding-steps';
import { catalogField, stepAnswerFieldsBefore } from '../catalogs/field-choices';
import { DEFAULT_TYPE_DEFINITIONS, resetStepFieldConfig, setStepFieldConfig } from '../../data/signoff-type-forms';

/* the stages recalculated with these signed answers and Fabrication values */
const recalculate = (stages: WorkflowStage[], job: Job, fab: Record<string, string> = {}) => calculateRouting(job, { stages, fabricationData: fab });

/* the step list buildStages() produced before the rules moved to Admin > Routing Settings */
function oldStepIds(job: Job, ids: string[]): string[] {

  const hasO63 = !(job.sfff === 'Y' || job.dssAaa === 'F' || ['H', 'S'].includes(job.ss));
  return ids.filter(id => {
    const m = /^(root|layer|final)-ndt-(\w+)$/.exec(id);
    if (m) {
      const phase = m[1];
      const ndt = (phase === 'root' ? job.ndtRoot : phase === 'layer' ? job.ndtEach : job.ndtFinal).trim().toUpperCase();
      const rt = phase === 'root' ? job.rtRoot : phase === 'final' ? job.rtFinal : '';
      if (m[2] === 'vt5x') return phase !== 'layer' || ['VT', '5X'].includes(ndt);
      if (m[2] === 'mtpt') return ['MT', 'PT', 'MT/PT'].includes(ndt);
      return ndt === 'UT' || (!!rt && rt !== 'NA');
    }
    if (id === 'pre-fit') {
      const jd = getJointDesign(job.jointDesign);
      return job.nInd === '1' || job.nInd === '2' || !!jd?.requiresConsumableInsert || !!jd?.requiresBackingRing;
    }
    if (id === 'review-o63') return hasO63;
    if (id === 'review-o04') return !hasO63;
    return true;
  });
}

const ALL_IDS = ['pre-fit', 'fit', 'tack', 'fitup-insp', 'fitup-release', 'deferred-tack', 'root-weld',
  'root-ndt-vt5x', 'root-ndt-mtpt', 'root-ndt-utrt', 'root-layer', 'layer-ndt-vt5x', 'layer-ndt-mtpt',
  'final-weld', 'final-ndt-vt5x', 'final-ndt-mtpt', 'final-ndt-utrt', 'review-o63', 'review-o04', 'sold'];

describe('step conditions', () => {
  afterEach(() => updateStageTemplate('pipe', 'pre-fit', { includeWhen: DEFAULT_STEP_CONDITIONS['pre-fit'] }));

  it('built-in rules preserve the baseline for seeded joints without progression attributes', () => {
    /* every seeded joint now carries attribute codes, so compare each one with its codes taken off */
    const plain = JOBS.map(j => ({ ...j, attributeCode1: '', attributeCode2: '', attributeCode3: '', attributeCode4: '' }));
    expect(plain.filter(j => !jointAttributeCodes(j).length).length).toBe(JOBS.length);
    for (const job of plain) {
      /* N Ind 1 or 2 joints get the NQC row of each split step instead */
      const nuclear = job.nInd === '1' || job.nInd === '2';
      const expected = oldStepIds(job, ALL_IDS).map(id => nuclear && NQC_SPLIT_STEP_IDS.includes(id) ? nqcStepId(id) : id);
      expect(buildStages(job).map(s => s.id)).withContext(job.id).toEqual(expected);
    }
  });

  it('uses an admin-changed rule', () => {
    const job = { ...JOBS[0], nInd: '3', jointDesign: 'C-24' };
    expect(buildStages(job).some(s => s.id === 'pre-fit')).toBeFalse();
    updateStageTemplate('pipe', 'pre-fit', { includeWhen: all(is('nInd', '3')) });
    expect(buildStages(job).some(s => s.id === 'pre-fit')).toBeTrue();
    updateStageTemplate('pipe', 'pre-fit', { includeWhen: undefined });
    expect(buildStages({ ...job, nInd: '1' }).some(s => s.id === 'pre-fit')).toBeTrue();
  });

  it('Defer Tack and Release to welding switch steps on once signed', () => {
    const job = { ...JOBS[0], nInd: '3' };
    let stages = buildStages(job);
    const req = (id: string) => stages.find(s => s.id === id)!.required;
    expect([req('tack'), req('deferred-tack'), req('fitup-release')]).toEqual([true, false, false]);
    stages = recalculate(stages.map(s => s.id === 'fit' ? { ...s, signed: true, signoffInputs: { deferTack: 'yes' } } : s), job);
    expect([req('tack'), req('deferred-tack')]).toEqual([false, true]);
    stages = recalculate(stages.map(s => s.id === 'fitup-insp' ? { ...s, signed: true, inputs: { releaseToWelding: '' } } : s), job);
    expect(req('fitup-release')).toBeTrue();
  });

  it('describes rules in plain words', () => {
    expect(describeConditions(all(), 'pipe')).toBe('Always');
    expect(describeConditions(DEFAULT_STEP_CONDITIONS['root-ndt-utrt'], 'pipe'))
      .toBe('(NDT Root is UT OR RT Degree Root is 10 OR RT Degree Root is 100 OR RT Degree Root is 360 OR RT Degree Root is 60 OR RT Degree Root is 75) AND N Ind. is 3');
  });
});

describe('step order (Admin > Routing Settings)', () => {
  it('a saved order is what new joints get, and it survives a reload', () => {
    const original = getTemplates('pipe').map(t => t.id);
    const moved = original.filter(id => id !== 'fit');
    moved.splice(moved.indexOf('tack') + 1, 0, 'fit');
    reorderStageTemplates('pipe', moved);
    try {
      const ids = buildStages({ ...JOBS[0], nInd: '3' }).map(s => s.id);
      expect(ids.indexOf('fit')).toBe(ids.indexOf('tack') + 1);
      /* written to storage: a second read (cache cleared by the save) still has it */
      expect(getTemplates('pipe').map(t => t.id)).toEqual(moved);
    } finally {
      reorderStageTemplates('pipe', original);
    }
  });
});

describe('contains conditions', () => {
  const job = { ...JOBS[0], nInd: '3', weldType: 'Fillet' };
  it('matches typed text anywhere in the value, any case', () => {
    expect(conditionsMatch(all(contains('weldType', 'ILL')), job)).toBeTrue();
    expect(conditionsMatch(all(contains('weldType', 'groove')), job)).toBeFalse();
    expect(conditionsMatch(all(contains('weldType', '  ')), job)).toBeFalse();
    expect(describeConditions(all(contains('weldType', 'ill')), 'pipe')).toBe('Weld Type contains "ill"');
  });
});

describe('Fabrication editable (Admin > Routing Settings)', () => {
  const job = { ...JOBS[0], nInd: '3' };
  const signThrough = (id: string) => {
    const stages = buildStages(job);
    const upTo = stages.findIndex(s => s.id === id);
    return stages.map((s, i) => i <= upTo ? { ...s, signed: true } : s);
  };
  afterEach(() => updateStageTemplate('pipe', 'root-weld', { fabricationEditable: false }));

  it('built in: editable through Fit-Up Insp, locked once it is signed', () => {
    expect(fabricationEditable(buildStages(job))).toBeTrue();
    expect(fabricationEditable(signThrough('fit'))).toBeTrue();
    expect(fabricationEditable(signThrough('fitup-insp'))).toBeFalse();
  });

  it('uses an admin change on a joint already in progress', () => {
    const stages = signThrough('fitup-insp');
    updateStageTemplate('pipe', 'root-weld', { fabricationEditable: true });
    expect(activeStageId(stages)).toBe('root-weld');
    expect(fabricationEditable(stages)).toBeTrue();
  });
});

describe('every field as a condition (Admin > Routing Settings)', () => {
  const job = JOBS.find(j => buildStages(j).some(s => s.id === 'root-ndt-vt5x'))!;
  afterEach(() => updateStageTemplate('pipe', 'root-layer', { includeWhen: undefined }));

  it('offers Joint Details text fields, matched as typed (any case)', () => {
    const j = { ...job, engineeringNotes: 'Check Alignment' };
    expect(conditionsMatch(all(is('engineeringNotes', 'check alignment ')), j)).toBeTrue();
    expect(conditionsMatch(all(contains('engineeringNotes', 'ALIGN')), j)).toBeTrue();
    expect(conditionsMatch(all(isNot('engineeringNotes', 'Check Alignment')), j)).toBeFalse();
  });

  it('only offers the answers of steps before this one', () => {
    const keys = stepAnswerFieldsBefore('pipe', 'root-layer').map(f => f.key);
    expect(keys).toContain('step.root-ndt-vt5x.weldColor');
    expect(keys).toContain('step.root-weld.weldPosition');
    expect(keys.some(k => k.startsWith('step.root-layer.'))).toBeFalse();
    expect(keys).toContain('step.fit.deferTack');
  });

  it("still reads Fit's Defer Tack when Fit's form no longer lists it", () => {
    const fit = DEFAULT_TYPE_DEFINITIONS.find(d => d.typeId === 'fit')!;
    try {
      setStepFieldConfig('pipe', [{ ...fit, fields: fit.fields.filter(f => f.key !== 'deferTack') }]);
      const field = catalogField('step.fit.deferTack', 'pipe');
      expect(field?.stepAnswer).toBeTrue();
      expect(field?.get(job, [{ id: 'fit', signed: true, inputs: {}, signoffInputs: { deferTack: 'yes' } }])).toBe('Yes');
      expect(field?.get(job, [{ id: 'fit', signed: true, inputs: {}, signoffInputs: {} }])).toBe('No');
    } finally { resetStepFieldConfig('pipe'); }
  });

  it('a step answer (Root NDT Weld Color is Straw) turns a later step on once signed', () => {
    updateStageTemplate('pipe', 'root-layer', { includeWhen: all(is('step.root-ndt-vt5x.weldColor', 'straw')) });
    let stages = buildStages(job);
    const req = () => stages.find(s => s.id === 'root-layer')!.required;
    expect(req()).toBeFalse();
    stages = recalculate(stages.map(s => s.id === 'root-ndt-vt5x' ? { ...s, signed: true, inputs: { ...s.inputs, weldColor: 'straw' } } : s), job);
    expect(req()).toBeTrue();
    expect(describeConditions(getTemplates('pipe').find(t => t.id === 'root-layer')!.includeWhen, 'pipe'))
      .toBe('Root NDT 5X/VT: Weld Color is Straw');
  });
});
