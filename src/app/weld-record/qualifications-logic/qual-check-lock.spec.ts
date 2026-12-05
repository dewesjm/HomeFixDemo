import { JOBS, Job } from '../../data/jobs';
import '../routing-logic/routing-settings-rules';
import { QualCondition } from '../../data/qualifications';
import { buildStages } from '../routing-logic/build-stages';
import { WorkflowStage } from '../model/workflow-types';
import { qualConditions, setQualConditions } from './qual-conditions';
import { QUAL_CHECK_FAILED, qualCheckLocked } from './qual-check-lock';
import { signProblems } from '../signoff-validation-logic/sign-validation';
import { featureToggles, setFeatureToggle } from '../../data/feature-toggles';
import { fieldCodeUses } from '../signoff-forms-logic/field-code-uses';

const JOB: Job = { ...JOBS[0], nInd: '1' };
const ALWAYS = { op: 'all' as const, items: [] };

/* the joint's first NDT routing, signed as VT (its form lists the Qualification Check) */
function vtStage(): WorkflowStage {
  const st = buildStages(JOB).find(s => s.id.includes('ndt'))!;
  return { ...st, inspectionType: 'vt', signoffType: 'vt', inputs: { ...st.inputs } };
}

describe('qual check lock (deviations switched off, the default)', () => {
  it('starts with Deviations off on Admin > Feature Toggles', () => {
    expect(featureToggles().deviations).toBeFalse();
  });

  let saved: QualCondition[];
  beforeEach(() => { saved = qualConditions(); });
  afterEach(() => setQualConditions(saved));

  it('locks the form and blocks signing while the person lacks a required qual', () => {
    setQualConditions([{ when: ALWAYS, type: 'vt', require: { op: 'all', items: ['TIWELD1'] } }]);
    const st = vtStage();
    expect(qualCheckLocked(st, JOB, [st])).toBeTrue();
    const problems = signProblems(st, { job: JOB, fab: {}, fabErrors: {}, visibleFields: [], stages: [st] });
    expect(problems.map(p => p.message)).toContain(QUAL_CHECK_FAILED);
  });

  it('is unlocked when nothing is required, and once signed', () => {
    setQualConditions([]);
    const st = vtStage();
    expect(qualCheckLocked(st, JOB, [st])).toBeFalse();
    setQualConditions([{ when: ALWAYS, type: 'vt', require: { op: 'all', items: ['TIWELD1'] } }]);
    expect(qualCheckLocked({ ...st, signed: true }, JOB, [st])).toBeFalse();
  });
});

describe('qual check with Deviations switched on (Admin > Feature Toggles)', () => {
  let saved: QualCondition[];
  beforeEach(() => { saved = qualConditions(); setFeatureToggle('deviations', true); });
  afterEach(() => { setQualConditions(saved); setFeatureToggle('deviations', false); localStorage.clear(); });

  it('leaves a failed check unlocked (it is signed as a deviation instead), and back to locked when off again', () => {
    setQualConditions([{ when: ALWAYS, type: 'vt', require: { op: 'all', items: ['TIWELD1'] } }]);
    const st = vtStage();
    expect(qualCheckLocked(st, JOB, [st])).toBeFalse();
    setFeatureToggle('deviations', false);
    expect(qualCheckLocked(st, JOB, [st])).toBeTrue();
  });

  it('switches the field descriptions on Admin > Signoff Form Fields with it', () => {
    expect(fieldCodeUses('qualificationCheck')).toContain('a failed check is a deviation');
    setFeatureToggle('deviations', false);
    expect(fieldCodeUses('qualificationCheck')).toContain('locks the form');
  });
});
