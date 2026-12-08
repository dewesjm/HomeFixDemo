import { calculateRouting } from './calculate-routing';
import { buildStages } from './build-stages';
import { activeStageId } from './current-routing';
import { addStageTemplate, deleteStageTemplate, getTemplates, reorderStageTemplates, updateStageTemplate } from './routing-settings-rules';
import { getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../data/signoff-type-routing';
import { all, is } from '../conditions-logic/condition-builders';
import { WorkflowStage } from '../model/workflow-types';
import { testJob } from '../../testing/test-job';
import { typeValues } from '../signoff-forms-logic/stage-rules';

const job = testJob();
const recalculate = (stages: WorkflowStage[]) => calculateRouting(job, { stages, fabricationData: {} });
const ids = (stages: WorkflowStage[]) => stages.map(s => s.id);
const find = (stages: WorkflowStage[], id: string) => stages.find(s => s.id === id)!;

/* every stage up to and including `lastId` signed SAT */
function signedThrough(lastId: string): WorkflowStage[] {
  const stages = buildStages(job);
  const last = stages.findIndex(s => s.id === lastId);
  return stages.map((s, i) => i <= last && s.required ? { ...s, signed: true, signedAt: '2026-01-15T12:00:00.000Z', outcome: 'accepted' } : s);
}

describe('calculateRouting', () => {
  let templates: ReturnType<typeof getTemplates>;
  let typeRows: ReturnType<typeof getSignoffTypeRoutingRows>;
  beforeEach(() => {
    templates = getTemplates('pipe').map(t => ({ ...t }));
    typeRows = getSignoffTypeRoutingRows('pipe');
  });
  afterEach(() => {
    if (getTemplates('pipe').some(t => t.id === 'extra-check')) deleteStageTemplate('pipe', 'extra-check');
    for (const id of ['root-weld', 'final-weld']) {
      const t = templates.find(x => x.id === id)!;
      updateStageTemplate('pipe', id, { includeWhen: t.includeWhen, persona: t.persona, displayName: t.displayName });
    }
    setSignoffTypeRoutingRows('pipe', typeRows);
  });

  it('returns the same stages when the settings have not changed', () => {
    const stages = signedThrough('root-weld');
    expect(recalculate(stages)).toBe(stages);
  });

  it('keeps a signed routing the settings no longer include, exactly as recorded, and drops an unsigned one', () => {
    const stages = signedThrough('root-weld');
    updateStageTemplate('pipe', 'root-weld', { includeWhen: all(is('nInd', '1')) });
    updateStageTemplate('pipe', 'final-weld', { includeWhen: all(is('nInd', '1')) });
    const next = recalculate(stages);
    expect(find(next, 'root-weld')).toBe(find(stages, 'root-weld'));
    expect(ids(next)).not.toContain('final-weld');
  });

  it('gives unsigned routings the current persona and Display Name; signed ones keep theirs', () => {
    const stages = signedThrough('root-weld');
    updateStageTemplate('pipe', 'root-weld', { persona: 'Foreman', displayName: 'Root Pass' });
    updateStageTemplate('pipe', 'final-weld', { persona: 'Foreman', displayName: 'Cap' });
    const next = recalculate(stages);
    expect([find(next, 'root-weld').role, find(next, 'root-weld').label]).toEqual(['Welding', 'Root']);
    expect([find(next, 'final-weld').role, find(next, 'final-weld').label]).toEqual(['Foreman', 'Cap']);
  });

  describe('a routing added to Routing Settings after the joint started', () => {
    function addExtraCheck() {
      addStageTemplate('pipe', { id: 'extra-check', label: 'Extra Check', persona: 'Inspector' });
      const order = getTemplates('pipe').map(t => t.id).filter(id => id !== 'extra-check');
      order.splice(order.indexOf('root-weld') + 1, 0, 'extra-check');
      reorderStageTemplates('pipe', order);
    }

    it('goes in at its place, required, on a joint that has not reached it', () => {
      const stages = signedThrough('fit');
      addExtraCheck();
      const next = recalculate(stages);
      expect(ids(next)[ids(next).indexOf('root-weld') + 1]).toBe('extra-check');
      expect(find(next, 'extra-check').required).toBeTrue();
      expect(find(next, 'extra-check').role).toBe('Inspector');
    });

    it('is passed, not required, on a joint already past it', () => {
      const stages = signedThrough('root-ndt-vt5x');
      addExtraCheck();
      const next = recalculate(stages);
      expect(ids(next)).toContain('extra-check');
      expect(find(next, 'extra-check').required).toBeFalse();
      expect(activeStageId(next)).toBe(activeStageId(stages));
    });
  });

  describe("an unsigned routing's Type", () => {
    const fitRow = () => getSignoffTypeRoutingRows('pipe').find(r => r.stepId === 'fit')!;
    const withFitTypes = (types: typeof typeRows[number]['types']) =>
      setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe').map(r => r.stepId === 'fit' ? { ...r, types } : r));
    const pickedBuildUp = () => buildStages(job).map(s => s.id === 'fit' ? { ...s, ...typeValues('weld-buildup') } : s);

    it('goes back to the default when the settings no longer offer it', () => {
      const stages = pickedBuildUp();
      withFitTypes(fitRow().types.filter(t => t.type !== 'weld-buildup'));
      expect(find(recalculate(stages), 'fit').inspectionType).toBe('fit');
    });

    it('stays when it is still offered', () => {
      const stages = pickedBuildUp();
      withFitTypes([...fitRow().types, { type: 'tack' }]);
      const fit = find(recalculate(stages), 'fit');
      expect(fit.typeOptions!.map(o => o.value)).toContain('tack');
      expect(fit.inspectionType).toBe('weld-buildup');
    });
  });
});
