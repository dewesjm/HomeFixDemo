import { defaultTypeDefinitions, FieldActivation } from '../../data/signoff-type-forms';
import { fieldRuleLines } from './field-rule-lines';

/* a field as a starting Pipe form lists it */
const onForm = (typeId: string, key: string): FieldActivation =>
  defaultTypeDefinitions('pipe').find(d => d.typeId === typeId)!.fields.find(f => f.key === key)!;

describe('field rule lines', () => {
  const label = (id: string) => id;

  it('reads "Always | Show" for a field with no conditions', () => {
    expect(fieldRuleLines({ key: 'hasProbationary' }, label)).toEqual([{ condition: 'Always', behaviors: ['Show'] }]);
  });

  it('quotes the error message a Required rule sets', () => {
    expect(fieldRuleLines({ key: 'hasProbationary', required: true, requiredMessage: 'Pick one' }, label))
      .toEqual([{ condition: 'Always', behaviors: ['Show', 'Required: "Pick one"'] }]);
  });

  it('stacks rules that share a condition on one line', () => {
    expect(fieldRuleLines(onForm('vt', 'oversightInspector'), label)).toEqual([
      { condition: 'Has Probationary Inspector is Yes', behaviors: ['Show'] },
      { condition: 'Always', behaviors: ['Required'] },
    ]);
    expect(fieldRuleLines(onForm('root', 'actualPhMin'), label)).toEqual([
      { condition: 'Always', behaviors: ['Show', 'Required', 'Check: between PH Min and PH Max ("Out of Range")'] },
      { condition: 'PH Min is NC', behaviors: ['Prepopulated from this signoff\'s PH Min', 'Disabled'] },
    ]);
  });

  it('follows the step\'s own settings, nothing else', () => {
    expect(fieldRuleLines({ key: 'actualPhMin', required: false, disabledIf: { op: 'all' as const, items: [] }, fills: [] }, label))
      .toEqual([{ condition: 'Always', behaviors: ['Show'] }]);
  });

  it('uses the fixed rules of fields set in code', () => {
    expect(fieldRuleLines({ key: 'deferTack' }, label)).toEqual([{ condition: 'Always', behaviors: ['Show'] }]);
    expect(fieldRuleLines(onForm('weld-buildup', 'affectedItem'), label))
      .toEqual([{ condition: 'Always', behaviors: ['Show', 'Required'] }]);
    for (const key of ['allowableThicknessExceededN1', 'allowableThicknessExceededN23']) {
      const line = fieldRuleLines(onForm('repair', key), label)[0];
      expect(line.condition).toContain('rejected phase has an NQC RT/UT routing');
      expect(line.condition).toContain('N Ind.');
      expect(line.behaviors).toEqual(['Show']);
    }
    /* N Ind 3 joints have the regular RT/UT row */
    expect(fieldRuleLines(onForm('repair', 'allowableThicknessExceededN23'), label)[0].condition).toContain('rejected phase has an RT/UT routing');
  });
});
