import { ConditionContext, FieldCondition, evaluateCondition } from '../conditions-logic/form-conditions';
import { defaultTypeDefinitions, FieldActivation } from '../../data/signoff-type-forms';
import { conditionText, effectiveShowIf, showRuleText, disabledRuleText, effectiveRequired, conditionToStore,
  effectiveFills, fillsToStore, fillRuleTexts, requiredRuleText, effectiveRequiredIf,
  requiredMode, withRequiredMode, withRequiredMessage, standardRequiredMessage } from './field-rules';

/* a field as a starting Pipe form lists it */
const onForm = (typeId: string, key: string): FieldActivation =>
  defaultTypeDefinitions('pipe').find(d => d.typeId === typeId)!.fields.find(f => f.key === key)!;

describe('field rules', () => {
  it('reads the rules the form sets, and nothing else', () => {
    expect(showRuleText(onForm('vt', 'probationaryInspector'))).toBe('Shown when Has Probationary Inspector is Yes');
    expect(showRuleText(onForm('vt', 'portionInspected'))).toBe('Shown when Partial is Yes');
    expect(showRuleText(onForm('rt', 'defectCode'))).toBe('Shown when Result is unsat');
    expect(showRuleText(onForm('vt', 'hasProbationary'))).toBe('Always shown');
    expect(showRuleText({ key: 'probationaryInspector' })).toBe('Always shown');
  });

  it('describes the WTN and NC prepopulate and disabled rules, and required rules', () => {
    const label = (id: string) => id;
    expect(fillRuleTexts(onForm('root', 'weldProcess'), label))
      .toEqual(['Prepopulated from WTN\'s Weld Process when Engineering override is off']);
    expect(fillRuleTexts(onForm('root', 'actualPhMin'), label)).toEqual(['Prepopulated from this signoff\'s PH Min when PH Min is NC']);
    expect(fillRuleTexts(onForm('root', 'actualPhMax'), label)).toEqual(['Prepopulated from this signoff\'s PH Max when PH Max is NC']);
    expect(disabledRuleText(onForm('root', 'weldProcess'))).toBe('Disabled when Engineering override is off');
    expect(disabledRuleText(onForm('root', 'actualPhMin'))).toBe('Disabled when PH Min is NC');
    expect(disabledRuleText(onForm('root', 'wtn'))).toBe('Never disabled');
    expect(disabledRuleText({ key: 'weldProcess', disabledIf: { all: [] } })).toBe('Never disabled');
    expect(requiredRuleText(onForm('vt', 'oversightInspector'))).toBe('Always required');
    expect(requiredRuleText(onForm('fit', 'consumableInsertId'))).toBe('Required when either part requires material traceability');
    expect(requiredRuleText(onForm('vt', 'hasProbationary'))).toBe('Never required');
    expect(effectiveRequired(onForm('vt', 'oversightInspector'))).toBeTrue();
    expect(effectiveRequired({ key: 'oversightInspector' })).toBeFalse();
  });

  it('stores a condition only when it has clauses, and Prepopulated from only when there are rules', () => {
    const partial = { all: [{ source: 'field' as const, key: 'partial', equals: 'yes' }] };
    expect(conditionToStore(partial)).toEqual(partial);
    expect(conditionToStore({ all: [] })).toBeUndefined();
    expect(effectiveShowIf({ key: 'portionInspected', showIf: { all: [] } })).toBeUndefined();
    expect(effectiveRequiredIf({ key: 'consumableInsertId', requiredIf: { all: [] } })).toBeUndefined();
    expect(requiredRuleText({ key: 'consumableInsertId', required: true, requiredIf: { all: [] } })).toBe('Always required');
    const always = { stepId: 'fit', fieldKey: 'deferTack', when: { all: [] } };
    expect(fillsToStore([])).toBeUndefined();
    expect(fillsToStore([always])).toEqual([always]);
  });

  it('Required droplist: Never / Always / When', () => {
    const mic = onForm('fit', 'consumableInsertId');
    expect(requiredMode({ key: 'hasProbationary' })).toBe('never');
    expect(requiredMode(onForm('vt', 'oversightInspector'))).toBe('always');
    expect(requiredMode(mic)).toBe('when');
    const always = withRequiredMode(mic, 'always');
    expect(always.required).toBeTrue();
    expect(always.requiredIf).toBeUndefined();
    expect(requiredMode(always)).toBe('always');
    const never = withRequiredMode({ ...mic, width: 160 }, 'never');
    expect(never.required).toBeUndefined();
    expect(never.width).toBe(160);
    expect(requiredRuleText(never)).toBe('Never required');
    expect(withRequiredMode({ key: 'hasProbationary' }, 'always')).toEqual({ key: 'hasProbationary', required: true });
    expect(withRequiredMode({ key: 'hasProbationary', required: true }, 'never')).toEqual({ key: 'hasProbationary' });
  });

  it('Required error message: trimmed, blank removes it, dropped when set to Never', () => {
    expect(withRequiredMessage({ key: 'hasProbationary', required: true }, '  Pick one  '))
      .toEqual({ key: 'hasProbationary', required: true, requiredMessage: 'Pick one' });
    expect(withRequiredMessage({ key: 'hasProbationary', requiredMessage: 'Pick one' }, ' ')).toEqual({ key: 'hasProbationary' });
    expect(withRequiredMode({ key: 'hasProbationary', required: true, requiredMessage: 'Pick one' }, 'never')).toEqual({ key: 'hasProbationary' });
    expect(withRequiredMode({ key: 'consumableInsertId', required: true, requiredMessage: 'Pick one' }, 'always'))
      .toEqual({ key: 'consumableInsertId', required: true, requiredMessage: 'Pick one' });
    expect(standardRequiredMessage('oversightInspector', 'Oversight Inspector')).toBe('Oversight Inspector is required');
  });

  it('prepopulate rules: EWACC on the welding forms, Fit first on Root', () => {
    const label = (id: string) => id === 'fit' ? 'Fit' : id;
    expect(fillRuleTexts(onForm('interim', 'fillerMetalType'), label))
      .toEqual(["Prepopulated from EWACC's Filler Metal Type when Engineering override is off"]);
    expect(fillRuleTexts(onForm('interim', 'weldProcedure'), label)).toEqual(["Prepopulated from EWACC's GWP when Engineering override is off"]);
    expect(fillRuleTexts(onForm('root', 'fillerMetalType'), label)).toEqual([
      "1st: Prepopulated from Fit's Consumable Insert Type when Only Consumable Insert used as filler is Yes",
      "2nd: Prepopulated from EWACC's Filler Metal Type when Engineering override is off",
    ]);
    expect(fillRuleTexts(onForm('interim', 'fillerMetalMic'), label)).toEqual(['Not prepopulated']);
    expect(effectiveFills({ key: 'fillerMetalType' })).toEqual([]);
    const always = { stepId: 'fit', fieldKey: 'deferTack', when: { all: [] } };
    expect(fillRuleTexts({ key: 'wtn', fills: [always] }, label)).toEqual(["Always prepopulated from Fit's Defer Tack"]);
    const onOverride = { ...always, when: { all: [{ source: 'stageProperty' as const, key: 'engineeringEntry', equals: 'yes' }] } };
    expect(fillRuleTexts({ key: 'wtn', fills: [onOverride] }, label)).toEqual(["Prepopulated from Fit's Defer Tack when Engineering override is on"]);
  });

  it('several prepopulate rules are numbered in the order they are tried', () => {
    const label = (id: string) => id === 'fit' ? 'Fit' : id;
    const always = { stepId: 'fit', fieldKey: 'deferTack', when: { all: [] } };
    const wtn = { from: 'wtn' as const, fieldKey: 'phMin', when: { all: [] } };
    expect(fillRuleTexts({ key: 'wtn', fills: [always, wtn] }, label))
      .toEqual(["1st: Always prepopulated from Fit's Defer Tack", "2nd: Always prepopulated from WTN's PH Min"]);
  });

  it('insert and ring fields show by a joint design rule, Weld Position only when N Ind. is 1', () => {
    expect(showRuleText(onForm('fit', 'backingRingType'))).toBe('Shown when the joint design needs a backing ring');
    expect(showRuleText(onForm('fit', 'consumableInsertId'))).toBe('Shown when the joint design needs a consumable insert');
    expect(showRuleText(onForm('root', 'weldPosition'))).toBe('Shown when joint N Ind. is 1');
    expect(showRuleText({ key: 'consumableInsertId', showIf: { all: [] } })).toBe('Always shown');
  });

  it('every starting form keeps its own copy of a rule', () => {
    expect(onForm('root', 'weldProcess').fills).not.toBe(onForm('interim', 'weldProcess').fills);
    expect(onForm('interim', 'weldProcess').fills).toEqual(onForm('final-weld', 'weldProcess').fills);
  });
});

describe('field rules: Tack filler wording', () => {
  it('words the virtual joint facts', () => {
    const text = showRuleText({ key: 'fillerMetalType', showIf: { all: [
      { source: 'jointDetail', key: 'consumableInsertRequired', equals: 'No' },
      { source: 'jointDetail', key: 'controlledMaterial', equals: 'Yes' },
    ] } });
    expect(text).toBe('Shown when the joint design doesn\'t need a consumable insert and either part requires material traceability');
  });
});

describe('AND/OR conditions', () => {
  const ctx: ConditionContext = {
    stageId: 'root-ndt-vt5x', inputs: { inspectionType: 'vt', weldColor: 'straw' },
    jointDetail: () => '', stageProperty: () => '', priorInput: () => '',
  };
  const vt = { source: 'field' as const, key: 'inspectionType', equals: 'vt' };
  const color = (equals: string) => ({ source: 'field' as const, key: 'weldColor', equals });
  const nested: FieldCondition = { all: [vt, { any: [color('straw'), color('light-blue')] }] };

  it('any passes when one clause holds, and groups nest', () => {
    expect(evaluateCondition({ any: [color('dark-blue'), vt] }, ctx)).toBeTrue();
    expect(evaluateCondition({ any: [color('dark-blue'), color('light-blue')] }, ctx)).toBeFalse();
    expect(evaluateCondition(nested, ctx)).toBeTrue();
    expect(evaluateCondition({ any: [] }, ctx)).toBeTrue();
  });

  it('reads with parentheses around a nested group', () => {
    expect(conditionText(nested)).toBe('Type is VT and (Weld Color is straw or Weld Color is light-blue)');
  });

  it('an any group with no clauses counts as always', () => {
    expect(effectiveShowIf({ key: 'weldColor', showIf: { any: [{ all: [] }] } })).toBeUndefined();
  });
});
