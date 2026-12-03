import { COMMENTS_KEY, DECISION_KEY, DEFAULT_TYPE_DEFINITIONS, TYPE_KEY } from '../../data/signoff-type-forms';
import { definitionFields, definitionId, getActivationForStep, hasStepActivation } from './signoff-type-form-rules';
describe('signoff section fields (Type, Inspection Results, Comments)', () => {
  it('Inspection Results is one of the definition fields', () => {
    expect(definitionFields([{ key: 'a' }, { key: DECISION_KEY }])).toEqual([{ key: 'a' }, { key: DECISION_KEY }]);
  });

  it('are seeded: Type on every Type, Inspection Results only on Types with a reject target, Comments on every Type but Sold', () => {
    const keys = (id: string) => DEFAULT_TYPE_DEFINITIONS.find(a => a.typeId === id)!.fields.map(f => f.key);
    for (const id of ['vt', '5x', 'mt', 'pt', 'ut', 'rt', 'fitup-insp', 'review-o63']) expect(keys(id)).withContext(id).toContain(DECISION_KEY);
    expect(keys('root')).not.toContain(DECISION_KEY);
    expect(keys('root')[0]).toBe(TYPE_KEY);
    for (const id of ['pre-fit', 'fitup-insp', 'review-o63', 'review-o04']) expect(keys(id)[0]).withContext(id).toBe(TYPE_KEY);
    expect(keys('weld-buildup')[0]).toBe(TYPE_KEY);
    expect(keys('fitup-release')).toEqual([TYPE_KEY, COMMENTS_KEY]);
    expect(keys('sold')).toEqual([TYPE_KEY]);
  });
});

describe('definition lookup by Type', () => {
  it('every step offering a Type reads its one definition; NQC rows and phases share it', () => {
    for (const id of ['root-ndt-vt5x', 'nqc-layer-ndt-vt5x', 'final-ndt-vt5x']) expect(definitionId({ jointType: 'pipe', id, signoffType: 'vt' })).withContext(id).toBe('vt');
    expect(definitionId({ jointType: 'pipe', id: 'deferred-tack', signoffType: 'deferred-tack' })).toBe('deferred-tack');
    expect(definitionId({ jointType: 'pipe', id: 'repair-3', signoffType: 'repair' })).toBe('repair');
  });

  it('a step whose Type is not picked yet shows only Type; Excavation NDT shares its inspection Type; a step with no Types has none', () => {
    expect(getActivationForStep({ jointType: 'pipe', id: 'root-ndt-utrt', signoffType: 'standard' }).fields.map(f => f.key)).toEqual([TYPE_KEY]);
    expect(definitionId({ jointType: 'pipe', id: 'excavation-ndt-2', signoffType: 'rt' })).toBe('rt');
    expect(definitionId({ jointType: 'pipe', id: 'engineering-hold', signoffType: 'standard' })).toBeUndefined();
    expect(hasStepActivation({ jointType: 'pipe', id: 'engineering-hold', signoffType: 'standard' })).toBeFalse();
  });
});
