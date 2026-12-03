import { formFields, lookupCatalogField } from '../../../catalogs/field-catalog';
import { getSignoffFormFields } from '../../../../data/signoff-form-fields';
import { signoffFormFieldRow } from './field-rows';

describe('Signoff Form Fields rows', () => {
  it('lists every stored field once', () => {
    const keys = formFields().map(f => f.key);
    expect(keys).toEqual(getSignoffFormFields().map(f => f.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('shows Type, Options from and Format', () => {
    const row = signoffFormFieldRow(lookupCatalogField('actualPhMin')!);
    expect(row.typeLabel).toBe('Text');
    expect(row.optionsFrom).toBe('');
    /* the PH/IP pair isn't shown while deviations are switched off: the range is a Check on Signoff Type Forms */
    expect(row.format).toBe('Number or NC');

    expect(signoffFormFieldRow(lookupCatalogField('weldPosition')!).optionsFrom).toBe('Navwald > Weld Positions');
    expect(signoffFormFieldRow(lookupCatalogField('weldProcess')!).optionsFrom).toBe('Typed list');
    expect(signoffFormFieldRow(lookupCatalogField('oversightInspector')!).typeLabel).toBe('Person');
  });

  it('reads admin-table choices live', () => {
    expect(lookupCatalogField('weldPosition')!.options!.length).toBeGreaterThan(0);
    expect(lookupCatalogField('weldProcess')!.options!.map(o => o.label)).toContain('GTAW');
  });
});
