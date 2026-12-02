import { formFields, lookupCatalogField } from '../../../catalogs/field-catalog';
import { getSignoffFormFields } from '../../../../data/signoff-form-fields';
import { signoffFormFieldRow } from './field-rows';

describe('Signoff Form Fields rows', () => {
  it('lists every stored field once', () => {
    const keys = formFields().map(f => f.key);
    expect(keys).toEqual(getSignoffFormFields().map(f => f.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('shows Type, Options from, Format and default rules', () => {
    const row = signoffFormFieldRow(lookupCatalogField('actualPhMin')!);
    expect(row.typeLabel).toBe('Number or NC');
    expect(row.optionsFrom).toBe('');
    expect(row.format).toBe('Between PH Min and PH Max');
    expect(row.rules).toEqual(['Always: Show, Required', "PH Min is NC: Prepopulated from this signoff's PH Min, Disabled"]);

    expect(signoffFormFieldRow(lookupCatalogField('weldPosition')!).optionsFrom).toBe('Navwald');
    expect(signoffFormFieldRow(lookupCatalogField('weldProcess')!).optionsFrom).toBe('Typed list');
    expect(signoffFormFieldRow(lookupCatalogField('oversightInspector')!).typeLabel).toBe('Person');
  });

  it('reads admin-table choices live', () => {
    expect(lookupCatalogField('weldPosition')!.options!.length).toBeGreaterThan(0);
    expect(lookupCatalogField('weldProcess')!.options!.map(o => o.label)).toContain('GTAW');
  });
});
