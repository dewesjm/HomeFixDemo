import { SelfStage, selfValue } from './routing-self';

const stage = (over: Partial<SelfStage> = {}): SelfStage =>
  ({ id: 'repair', inputs: {}, signoffInputs: {}, ...over });

describe('selfValue', () => {
  it('form rules read Inspecting: the inspected routing by its Display Name', () => {
    const stages = [stage({ id: 'final-weld', label: 'Final Weld', displayName: 'Final' }), stage({ id: 'final-ndt-vt5x' })];
    expect(selfValue('form', stages[1], 'inspecting', stages)).toBe('Final');
    expect(selfValue('form', stage({ id: 'excavation-ndt' }), 'inspecting', [])).toBe('Excavation');
  });

  it('reads blank with no routing', () => {
    expect(selfValue('routing', undefined, 'inspectionType', [])).toBe('');
    expect(selfValue('form', undefined, 'inspectionType', [])).toBe('');
  });

  it('reads the Type and field values the same for both rules', () => {
    const s = stage({ inspectionType: 'PT', inputs: { weldColor: 'straw' } });
    for (const rule of ['routing', 'form'] as const) {
      expect(selfValue(rule, s, 'inspectionType', [])).toBe('PT');
      expect(selfValue(rule, s, 'weldColor', [])).toBe('straw');
      expect(selfValue(rule, s, 'missing', [])).toBe('');
    }
  });

  it('routing rules fall back to sign-off values; form rules do not', () => {
    const s = stage({ signoffInputs: { fitDeferTack: 'yes' } });
    expect(selfValue('routing', s, 'fitDeferTack', [])).toBe('yes');
    expect(selfValue('form', s, 'fitDeferTack', [])).toBe('');
  });

  it('only routing rules read the original and performed inspection Types', () => {
    const s = stage({ inspectionType: 'MT', insertion: { originInspectionType: 'RT' } });
    expect(selfValue('routing', s, 'originalInspectionType', [])).toBe('RT');
    expect(selfValue('routing', s, 'performedInspectionType', [])).toBe('MT');
    expect(selfValue('form', s, 'originalInspectionType', [])).toBe('');
    expect(selfValue('form', s, 'performedInspectionType', [])).toBe('');
  });

  it('only form rules read the routing id, engineering override, rejected-phase flags and result', () => {
    const s = stage({ engineeringEntry: true, result: 'UNSAT', inputs: { originPhase: 'root' } });
    const stages = [s, stage({ id: 'root-ndt-utrt' }), stage({ id: 'nqc-root-ndt-utrt' })];
    expect(selfValue('form', s, 'routingId', stages)).toBe('repair');
    expect(selfValue('form', s, 'engineeringEntry', stages)).toBe('yes');
    expect(selfValue('form', s, 'rejectedPhaseHasUtrt', stages)).toBe('yes');
    expect(selfValue('form', s, 'rejectedPhaseHasNqcUtrt', stages)).toBe('yes');
    expect(selfValue('form', s, 'result', stages)).toBe('UNSAT');
    expect(selfValue('form', s, 'rejectedPhaseHasUtrt', [s])).toBe('');
    for (const key of ['routingId', 'engineeringEntry', 'rejectedPhaseHasUtrt', 'rejectedPhaseHasNqcUtrt', 'result']) {
      expect(selfValue('routing', s, key, stages)).toBe('');
    }
  });
});
