import { FillSource, OpenCondition, allConditionsComplete, THIS_STEP, WTN, applyOpenCondition, fillChoiceId, fillChoices, fillSourceId, moveFillUp } from './definition-edits';
import { ConditionGroup, NO_CONDITION } from '../../../conditions-logic/condition-group';

const open = (o: Partial<OpenCondition>): OpenCondition =>
  ({ condKey: null, condKind: 'show', condGroup: NO_CONDITION, fillIndex: 0, fillStepId: '', fillFieldKey: '', ...o });

describe('applyOpenCondition', () => {
  const clause = { field: 'self.wtn', op: 'is' as const, value: 'x' };
  const group: ConditionGroup = { op: 'all', items: [clause] };

  it('leaves the fields alone when no editor is open', () => {
    const acts = [{ key: 'wtn' }];
    expect(applyOpenCondition(acts, open({}))).toBe(acts);
  });

  it('writes a Show when to the open field only', () => {
    const out = applyOpenCondition([{ key: 'wtn' }, { key: 'weldProcess' }],
      open({ condKey: 'weldProcess', condGroup: group }));
    expect(out[0]).toEqual({ key: 'wtn' });
    expect(out[1].showIf).toEqual(group);
  });

  it('a fill with no source field removes that rule', () => {
    const out = applyOpenCondition([{ key: 'weldPosition', fills: [{ from: 'wtn', fieldKey: 'weldProcess', when: NO_CONDITION }] }],
      open({ condKey: 'weldPosition', condKind: 'fill', fillStepId: WTN }));
    expect(out[0].fills).toBeUndefined();
    expect(applyOpenCondition([{ key: 'wtn' }], open({ condKey: 'wtn', condKind: 'fill', fillStepId: '' }))[0].fills).toBeUndefined();
  });

  it('adds a rule one past the last, replaces one in place, and moves one up', () => {
    const wtn = { from: 'wtn' as const, fieldKey: 'phMin', when: NO_CONDITION };
    const added = applyOpenCondition([{ key: 'wtn', fills: [wtn] }],
      open({ condKey: 'wtn', condKind: 'fill', fillIndex: 1, fillStepId: 'fit', fillFieldKey: 'deferTack' }));
    expect(added[0].fills?.map(f => f.fieldKey)).toEqual(['phMin', 'deferTack']);
    const replaced = applyOpenCondition(added,
      open({ condKey: 'wtn', condKind: 'fill', fillIndex: 0, fillStepId: THIS_STEP, fillFieldKey: 'weldColor' }));
    expect(replaced[0].fills?.map(f => f.fieldKey)).toEqual(['weldColor', 'deferTack']);
    expect(moveFillUp(replaced, 'wtn', 1)[0].fills?.map(f => f.fieldKey)).toEqual(['deferTack', 'weldColor']);
  });

  it('maps fill sources to the picker and back', () => {
    expect(fillSourceId({ from: 'wtn', fieldKey: 'a', when: NO_CONDITION })).toBe(WTN);
    expect(fillSourceId({ from: 'thisStep', fieldKey: 'a', when: NO_CONDITION })).toBe(THIS_STEP);
    expect(fillSourceId({ stepId: 'fit', fieldKey: 'a', when: NO_CONDITION })).toBe('fit');
    expect(fillSourceId(undefined)).toBe('');
  });
});

describe('Prepopulated from list', () => {
  const sources: FillSource[] = [
    { stepId: THIS_STEP, stepLabel: 'This signoff', fields: [{ key: 'weldColor', label: 'Weld Color' }] },
    { stepId: WTN, stepLabel: 'WTN', fields: [{ key: 'weldProcess', label: 'Weld Process' }] },
    { stepId: 'root-weld', stepLabel: 'Root Weld', fields: [{ key: 'weldProcess', label: 'Weld Process' }] },
  ];
  const none = { stepId: '', key: '' };
  const labels = (list: { label: string }[]) => list.map(c => c.label);

  it('lists every source\'s fields in one list, named by source', () => {
    expect(labels(fillChoices(sources, none, k => k))).toEqual(['This signoff: Weld Color', 'WTN: Weld Process', 'Root Weld: Weld Process']);
  });

  it('keeps a saved pick that no source lists any more', () => {
    expect(labels(fillChoices(sources, { stepId: 'root-weld', key: 'gone' }, () => 'Gone'))[0]).toBe('Root Weld: Gone');
    expect(fillChoices(sources, { stepId: WTN, key: 'weldProcess' }, k => k).length).toBe(3);
  });

  it('gives each entry the id the picker selects it by', () => {
    expect(fillChoices(sources, none, k => k)[1].id).toBe(fillChoiceId(WTN, 'weldProcess'));
  });
});

describe('allConditionsComplete', () => {
  it('is false while a clause still needs a value', () => {
    expect(allConditionsComplete([{ key: 'wtn', showIf: { op: 'all', items: [{ field: 'self.wtn', op: 'is' }] } }])).toBeFalse();
    expect(allConditionsComplete([{ key: 'wtn', showIf: { op: 'all', items: [{ field: 'self.wtn', op: 'notBlank' }] } }])).toBeTrue();
  });
});
