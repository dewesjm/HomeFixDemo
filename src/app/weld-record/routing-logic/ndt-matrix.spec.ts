/* The NDT routings a joint gets from its Joint Details, phase by phase (Root, each Layer, Final),
   regular and NQC, and Root's "Did you perform 5X/VT" question and what answering Yes signs with Root.
   A plain test joint (no attribute codes) so only the NDT fields drive it. */
import { buildStages } from './build-stages';
import { testJob } from '../../testing/test-job';
import { visibleStageFields } from '../signoff-validation-logic/stage-form';
import { additionalSignoffs } from '../signoff-forms-logic/additional-signoffs';
import type { Job } from '../../data/jobs';

const NDT = ['5X', 'VT', 'MT', 'MT/PT', 'PT', 'UT', ''];
const DEGREES = ['NA', '60', ''];

/* what a phase's NDT value and required RT degree give, as "routing[types]" */
function expected(phase: 'root' | 'layer' | 'final', ndt: string, degree: string, nqc: boolean): string[] {
  const id = (kind: string) => `${nqc ? 'nqc-' : ''}${phase}-ndt-${kind}`;
  const out: string[] = [];
  /* Layer has an NDT routing only when NDT Each Layer is set; Root and Final always have 5X/VT */
  if (phase !== 'layer' || ndt === '5X' || ndt === 'VT') out.push(`${id('vt5x')}[${ndt === '5X' ? '5x' : 'vt'}]`);
  const mtpt = { MT: 'mt', PT: 'pt', 'MT/PT': 'mt,pt' }[ndt];
  if (mtpt) out.push(`${id('mtpt')}[${mtpt}]`);
  if (phase !== 'layer') {
    if (ndt === 'UT') out.push(`${id('utrt')}[ut]`);
    else if (degree && degree !== 'NA') out.push(`${id('utrt')}[rt]`);
  }
  return out;
}

const routings = (j: Job, phase: string) => buildStages(j)
  .filter(s => s.id.replace(/^nqc-/, '').startsWith(`${phase}-ndt-`))
  .map(s => `${s.id}[${(s.typeOptions ?? []).map(o => o.value).join(',')}]`);

describe('NDT routings per phase (Joint Details NDT and RT Degree)', () => {
  for (const nInd of ['3', '1']) {
    const nqc = nInd === '1';
    it(`Root, N Ind ${nInd}: every NDT Root and RT Degree Root`, () => {
      for (const ndtRoot of NDT) for (const rtRoot of ndtRoot === 'UT' ? [''] : DEGREES) {
        expect(routings(testJob({ nInd, ndtRoot, rtRoot }), 'root'))
          .withContext(`${ndtRoot || 'blank'} / ${rtRoot || 'blank'}`).toEqual(expected('root', ndtRoot, rtRoot, nqc));
      }
    });

    it(`Final, N Ind ${nInd}: every NDT Final and RT Degree Final`, () => {
      for (const ndtFinal of NDT) for (const rtFinal of ndtFinal === 'UT' ? [''] : DEGREES) {
        expect(routings(testJob({ nInd, ndtFinal, rtFinal }), 'final'))
          .withContext(`${ndtFinal || 'blank'} / ${rtFinal || 'blank'}`).toEqual(expected('final', ndtFinal, rtFinal, nqc));
      }
    });
  }

  it('Layer: every NDT Each Layer (no UT); blank gives no Layer NDT', () => {
    for (const ndtEach of NDT.filter(v => v !== 'UT')) {
      expect(routings(testJob({ ndtEach, rtRoot: '60', rtFinal: '60' }), 'layer'))
        .withContext(ndtEach || 'blank').toEqual(expected('layer', ndtEach, '', false));
    }
  });
});

describe("Root's 5X/VT question", () => {
  const rootOf = (j: Job) => {
    const stages = buildStages(j);
    return { stages, root: stages.find(s => s.id === 'root-weld')! };
  };

  for (const nInd of ['3', '1']) {
    it(`N Ind ${nInd}: asked only when NDT Root is 5X or VT, naming that method`, () => {
      for (const ndtRoot of NDT) {
        const j = testJob({ nInd, ndtRoot });
        const { stages, root } = rootOf(j);
        const question = visibleStageFields(root, { job: j, stages, offListUnlocked: false }).find(f => f.key === 'performed5x');
        if (ndtRoot === '5X' || ndtRoot === 'VT') {
          expect(question?.label).withContext(ndtRoot).toBe(`Did you perform ${ndtRoot} inspection and was it successful?`);
        } else {
          expect(question).withContext(ndtRoot || 'blank').toBeUndefined();
        }
      }
    });

    it(`N Ind ${nInd}: Yes signs Root NDT 5X/VT as that method with Root; No signs nothing more`, () => {
      const vt5x = `${nInd === '1' ? 'nqc-' : ''}root-ndt-vt5x`;
      for (const ndtRoot of ['5X', 'VT']) {
        const j = testJob({ nInd, ndtRoot, rtRoot: '60' });
        const { stages, root } = rootOf(j);
        const signed = (answer: string) => additionalSignoffs({ ...root, inputs: { ...root.inputs, performed5x: answer } }, stages, j, {})
          .map(a => `${a.stage.id}:${a.type}`);
        expect(signed('yes')).withContext(ndtRoot).toEqual([`${vt5x}:${ndtRoot.toLowerCase()}`]);
        expect(signed('no')).withContext(ndtRoot).toEqual([]);
      }
    });
  }
});
