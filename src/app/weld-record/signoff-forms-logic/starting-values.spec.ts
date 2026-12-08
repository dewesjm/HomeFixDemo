import { getSignoffFormFields, setSignoffFormFields } from '../../data/signoff-form-fields';
import { signoffTypeOptions } from './signoff-type-routing-rules';
import { startingInputs } from './starting-values';

describe('Starting values', () => {
  beforeEach(() => localStorage.clear());

  it('starts a checkbox ticked when one of the routing’s Types lists it and it Starts checked', () => {
    expect(startingInputs('pipe', signoffTypeOptions('pipe', 'fitup-insp'))).toEqual({ releaseToWelding: 'yes' });
    expect(startingInputs('pipe', signoffTypeOptions('pipe', 'fit'))).toEqual({});
  });

  it('starts it blank once Starts checked is turned off', () => {
    const before = getSignoffFormFields();
    try {
      setSignoffFormFields(before.map(f => f.key === 'releaseToWelding' ? { ...f, startsChecked: false } : f));
      expect(startingInputs('pipe', signoffTypeOptions('pipe', 'fitup-insp'))).toEqual({});
    } finally {
      setSignoffFormFields(before);
    }
  });
});
