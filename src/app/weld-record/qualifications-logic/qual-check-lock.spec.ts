import { JOBS, Job } from '../../data/jobs';
import '../routing-logic/routing-settings-rules';
import { QualCondition } from '../../data/qualifications';
import { buildStages } from '../routing-logic/build-stages';
import { WorkflowStage } from '../model/workflow-types';
import { qualConditions, setQualConditions } from './qual-conditions';
import { QUAL_CHECK_FAILED, qualCheckLocked } from './qual-check-lock';
import { signProblems } from '../signoff-validation-logic/sign-validation';

const JOB: Job = { ...JOBS[0], nInd: '1' };
const ALWAYS = { op: 'all' as const, items: [] };

/* the joint's first NDT routing, signed as VT (its form lists the Qualification Check) */
function vtStage(): WorkflowStage {
  const st = buildStages(JOB).find(s => s.id.includes('ndt'))!;
  return { ...st, inspectionType: 'vt', signoffType: 'vt', inputs: { ...st.inputs } };
}

describe('qual check lock (deviations switched off)', () => {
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
