import { inspectedStepId, inspectingValue } from './inspecting';

describe('Inspecting', () => {
  const stages = [
    { id: 'fit', label: 'Fit' },
    { id: 'root-weld', label: 'Root' },
    { id: 'root-layer', label: 'Layer' },
    { id: 'final-weld', label: 'Final Weld', displayName: 'Final' },
  ];

  it('names the routing each inspection routing inspects', () => {
    expect(inspectedStepId('fitup-insp')).toBe('fit');
    expect(inspectedStepId('nqc-fitup-insp')).toBe('fit');
    expect(inspectedStepId('root-ndt-utrt')).toBe('root-weld');
    expect(inspectedStepId('nqc-layer-ndt-vt5x')).toBe('root-layer');
    expect(inspectedStepId('final-ndt-mtpt')).toBe('final-weld');
    expect(inspectedStepId('root-weld')).toBe('');
  });

  it("shows the inspected routing's Display Name, else its name", () => {
    expect(inspectingValue({ id: 'fitup-insp' }, stages)).toBe('Fit');
    expect(inspectingValue({ id: 'root-ndt-vt5x' }, stages)).toBe('Root');
    expect(inspectingValue({ id: 'layer-ndt-mtpt' }, stages)).toBe('Layer');
    expect(inspectingValue({ id: 'final-ndt-utrt' }, stages)).toBe('Final');
  });

  it('shows Excavation on Excavation NDT, and nothing on other routings', () => {
    expect(inspectingValue({ id: 'excavation-ndt-2' }, stages)).toBe('Excavation');
    expect(inspectingValue({ id: 'nqc-excavation-ndt' }, stages)).toBe('Excavation');
    expect(inspectingValue({ id: 'root-weld' }, stages)).toBe('');
    expect(inspectingValue({ id: 'root-ndt-vt5x' }, [])).toBe('');
  });
});
