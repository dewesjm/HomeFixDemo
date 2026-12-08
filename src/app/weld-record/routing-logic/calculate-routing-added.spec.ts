import { calculateRouting } from './calculate-routing';
import { buildStages } from './build-stages';
import { addStageTemplate, getTemplates, updateStageTemplate } from './routing-settings-rules';
import { excavationNdtStageFor, insertEngineeringHold, nextRepairStage, stageFromTemplate } from './inserted-routing/added-routings';
import { resolveInsertion } from './inserted-routing/generic-insertion';
import { insertionTarget } from './inserted-routing/instance-identity';
import { getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../data/signoff-type-routing';
import { getSignoffTypes, setSignoffTypes } from '../../data/signoff-types';
import { getStepFieldConfig, setStepFieldConfig } from '../../data/signoff-type-forms';
import { WorkflowStage } from '../model/workflow-types';
import { keepLocalStorage, testJob } from '../../testing/test-job';

const job = testJob({ nInd: '3' });
const recalculate = (stages: WorkflowStage[]) => calculateRouting(job, { stages, fabricationData: {} });
const find = (stages: WorkflowStage[], id: string) => stages.find(s => s.id === id)!;
const signed = (s: WorkflowStage): WorkflowStage => ({ ...s, signed: true, signedAt: '2026-01-15T12:00:00.000Z', outcome: 'accepted' });

/* the joint with Root NDT VT/5X failed and a Repair added after it; `weldRepair`: the Repair signed as
   Weld Repair and its Excavation NDT added */
function withRepair(weldRepair = false): WorkflowStage[] {
  const stages = buildStages(job);
  const ndt = stages.find(s => s.id === 'root-ndt-vt5x')!;
  const at = stages.indexOf(ndt);
  let repair = stageFromTemplate(job.jointType, nextRepairStage(stages, job), { originPhase: 'root', originStageId: ndt.id, originInspectionType: ndt.inspectionType });
  repair.role = 'Foreman';
  if (weldRepair) repair = signed(repair);
  const added = weldRepair ? [repair, excavationNdtStageFor(job, ndt.inspectionType, repair.id)] : [repair];
  return [...stages.slice(0, at), { ...signed(ndt), outcome: 'rejected', inputs: { ...ndt.inputs, result: 'unsat' } }, ...added, ...stages.slice(at + 1)];
}

describe('calculateRouting: added routings', () => {
  /* after keepLocalStorage puts the settings back (afterEach runs last-declared first): re-read Routing Settings */
  afterEach(() => setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe')));
  keepLocalStorage();

  it('returns the same stages when the settings have not changed', () => {
    const stages = withRepair(true);
    expect(recalculate(stages)).toBe(stages);
  });

  it('gives an open Repair the current persona and Display Name', () => {
    const stages = withRepair();
    updateStageTemplate('pipe', 'repair', { persona: 'Engineering', displayName: 'Fix' });
    const repair = find(recalculate(stages), 'repair');
    expect([repair.role, repair.label]).toEqual(['Engineering', 'Fix']);
    expect(repair.inputs['originStageId']).toBe('root-ndt-vt5x');
  });

  it('keeps a signed Repair as it was signed', () => {
    const stages = withRepair(true);
    updateStageTemplate('pipe', 'repair', { persona: 'Engineering' });
    const next = recalculate(stages);
    expect(find(next, 'repair')).toBe(find(stages, 'repair'));
  });

  it('gives an open Excavation NDT the current persona and Types; a Type no longer offered goes back to the default', () => {
    const stages = withRepair(true).map(s => s.id === 'excavation-ndt' ? { ...s, inspectionType: 'vt', signoffType: 'vt' } : s);
    updateStageTemplate('pipe', 'excavation-ndt', { persona: 'NQC Inspector' });
    const rows = getSignoffTypeRoutingRows('pipe');
    const row = rows.find(r => r.stepId === 'excavation-ndt')!;
    setSignoffTypeRoutingRows('pipe', rows.map(r => r === row ? { ...r, typeSource: undefined, typeExceptions: [], types: [{ type: 'pt', default: true }] } : r));
    const excavation = find(recalculate(stages), 'excavation-ndt');
    expect(excavation.role).toBe('NQC Inspector');
    expect(excavation.typeOptions?.map(o => o.value)).toEqual(['pt']);
    expect(excavation.inspectionType).toBe('pt');
  });

  it('gives an open Engineering Hold the current persona', () => {
    const stages = insertEngineeringHold(buildStages(job), 'fit', '', job);
    updateStageTemplate('pipe', 'engineering-hold', { persona: 'Foreman' });
    expect(find(recalculate(stages), 'engineering-hold').role).toBe('Foreman');
  });

  it('keeps an open routing as it is when its row is made inactive', () => {
    const stages = withRepair();
    updateStageTemplate('pipe', 'repair', { persona: 'Engineering', status: 'inactive' });
    expect(find(recalculate(stages), 'repair')).toBe(find(stages, 'repair'));
  });

  describe('inserted routings', () => {
    let stages: WorkflowStage[];
    beforeEach(() => {
      addStageTemplate('pipe', { id: 'extra', label: 'Extra', classification: 'added', persona: 'Inspector', required: true });
      setSignoffTypes('pipe', [...getSignoffTypes('pipe'), { value: 'extra-type', label: 'Extra check' }, { value: 'extra-2', label: 'Extra two' }]);
      setStepFieldConfig('pipe', [...getStepFieldConfig('pipe'), { typeId: 'extra-type', fields: [{ key: 'comments' }] }, { typeId: 'extra-2', fields: [{ key: 'comments' }] }]);
      setSignoffTypeRoutingRows('pipe', [...getSignoffTypeRoutingRows('pipe'), { stepId: 'extra', types: [{ type: 'extra-type', default: true }] }]);
      updateStageTemplate('pipe', 'extra', { status: 'active' });
      const built = buildStages(job);
      const source = built.find(s => s.id === 'fit')!;
      const inserted = resolveInsertion(getTemplates('pipe'), built, job, source, insertionTarget('extra'));
      const at = built.indexOf(source);
      stages = [...built.slice(0, at), signed(source), inserted, ...built.slice(at + 1)];
    });

    it('gives an open instance the current name, persona, Types and rules; its context stays', () => {
      const before = stages.find(s => s.insertion)!;
      updateStageTemplate('pipe', 'extra', { displayName: 'Extra Look', persona: 'Foreman', thenRules: [] });
      setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe').map(r => r.stepId === 'extra' ? { ...r, types: [{ type: 'extra-2', default: true }] } : r));
      const after = recalculate(stages).find(s => s.insertion)!;
      expect([after.label, after.role, after.inspectionType]).toEqual(['Extra Look 1', 'Foreman', 'extra-2']);
      expect(after.insertion!.definition.displayName).toBe('Extra Look');
      expect({ ...after.insertion!, definition: undefined }).toEqual({ ...before.insertion!, definition: undefined });
    });

    it('keeps a signed instance and its definition as signed', () => {
      stages = stages.map(s => s.insertion ? signed(s) : s);
      updateStageTemplate('pipe', 'extra', { persona: 'Foreman' });
      const next = recalculate(stages);
      expect(next.find(s => s.insertion)).toBe(stages.find(s => s.insertion));
    });
  });
});
