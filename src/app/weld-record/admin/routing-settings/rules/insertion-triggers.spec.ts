import { all } from '../../../conditions-logic/condition-builders';
import { insertionTriggers } from './insertion-triggers';
import { StageTemplate } from '../../../model/stage-template';

describe('insertion condition sources', () => {
  const source: StageTemplate = { id: 'inspection', label: 'Inspection', required: true, rejectToStage: 'repair', thenRules: [{ when: all(), to: 'insert:extra' }] };
  it('identifies default rejects, accepted insertions and their editable source', () => {
    expect(insertionTriggers('pipe', [source], 'repair')).toEqual([{ sourceId: 'inspection', mode: 'reject', label: 'Inspection: Rejected' }]);
    expect(insertionTriggers('pipe', [source], 'extra')[0]).toEqual(jasmine.objectContaining({ sourceId: 'inspection', mode: 'then' }));
    /* deviations are switched off (Admin > Feature Toggles, off by default), so nothing adds an Engineering Hold at signoff */
    expect(insertionTriggers('pipe', [source], 'engineering-hold').some(t => t.label === 'Accepted deviation at signoff (automatic)')).toBeFalse();
  });
  it('omits unreachable rules and a default shadowed by an unconditional reject', () => {
    const rules = [{ when: all(), to: 'engineering-hold' }, { when: all(), to: 'repair' }];
    expect(insertionTriggers('pipe', [{ ...source, rejectRules: rules }], 'repair')).toEqual([]);
  });
});
