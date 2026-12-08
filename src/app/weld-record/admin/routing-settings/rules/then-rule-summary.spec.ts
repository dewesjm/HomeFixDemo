import { all, is } from '../../../conditions-logic/condition-builders';
import { thenOtherwiseLine, thenRuleSummary } from './then-rule-summary';

describe('Then go to summaries', () => {
  it('separates the thickness condition from its destination without repeating the inspection requirement', () => {
    const text = thenRuleSummary({ when: all(is('self.allowableThicknessExceededN1', 'yes')), to: 'rejecting-utrt' }, 'pipe', [{ source: 'This routing',
      key: 'self.allowableThicknessExceededN1',
      label: 'This routing: Allowable thickness has been exceeded (Nuclear Indicator 1) - Volumetric inspection (UT/RT) is required',
      values: ['yes'], valueLabel: () => 'Yes', get: () => 'yes',
    }], 'Rejecting phase’s UT/RT');
    expect(text).toBe('If Allowable thickness has been exceeded (Nuclear Indicator 1) is Yes → Then go to Rejecting phase’s UT/RT');
  });

  it('describes an unconditional destination without an empty If', () => {
    expect(thenRuleSummary({ when: all(), to: 'fit' }, 'pipe', [], 'Fit')).toBe('Always → Then go to Fit');
  });

  it('words the fall-through line by what the rules leave', () => {
    expect(thenOtherwiseLine([], false)).toBe('Continue in order');
    expect(thenOtherwiseLine([], true)).toBe('Continue after inserted work');
    expect(thenOtherwiseLine([{ when: all(is('self.repairType', 'cut')), to: 'fit' }], false)).toBe('Otherwise: continue in order');
    expect(thenOtherwiseLine([{ when: all(is('self.repairType', 'cut')), to: 'fit' }, { when: all(), to: 'tack' }], false)).toBeNull();
  });
});
