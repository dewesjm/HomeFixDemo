import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { rtDegreeRequired } from './rt-degree-minimum';
import { formReader } from './condition-context';

const rt = (id: string) => ({ jointType: 'pipe', id, signoffType: 'rt', inspectionType: 'rt', inputs: {} }) as unknown as WorkflowStage;
const required = (j: Job, s: WorkflowStage) => rtDegreeRequired(s, formReader(s, j, [s]));

describe('RT degree minimum', () => {
  beforeEach(() => localStorage.clear());

  it("the RT form's seeded checks: Root from RT Degree Root, Final from RT Degree Final, Layer none", () => {
    const j = { rtRoot: '360', rtFinal: '60' } as Job;
    expect(required(j, rt('root-ndt-utrt'))).toBe('360');
    expect(required(j, rt('nqc-final-ndt-utrt'))).toBe('60');
    expect(required(j, rt('layer-ndt-mtpt'))).toBe('');
    expect(required({ rtRoot: 'NA' } as Job, rt('root-ndt-utrt'))).toBe('');
  });
});
