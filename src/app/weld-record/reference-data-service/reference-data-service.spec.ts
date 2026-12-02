import {
  getDefectCodes, getLocations, getQualifications, getRepairCodes, getRoutingSettings,
  getSignoffFormFields, getSignoffForms, getSignoffTypes, saveSignoffFormField,
} from './reference-data-service';

describe('reference data service', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('answers every table as { ok: true, data } with its rows', () => {
    const answers = {
      qualifications: getQualifications().data.qualifications,
      defectCodes: getDefectCodes().data.defectCodes,
      repairCodes: getRepairCodes().data.repairCodes,
      locations: getLocations().data.locations,
      routings: getRoutingSettings('pipe').data.routings,
      types: getSignoffTypes('pipe').data.types,
      forms: getSignoffForms('pipe').data.forms,
      fields: getSignoffFormFields().data.fields,
    };
    for (const [name, rows] of Object.entries(answers)) {
      expect(Array.isArray(rows)).withContext(name).toBeTrue();
      expect(rows.length).withContext(name).toBeGreaterThan(0);
    }
  });

  it('answers a copy of the qualification codes, so a caller can\'t change them', () => {
    const first = getQualifications().data.qualifications;
    first.push('CHANGED');
    expect(getQualifications().data.qualifications).not.toContain('CHANGED');
  });

  it('saves a Signoff Form Field and answers why one is refused', () => {
    const added = saveSignoffFormField({ label: 'Heat Number', type: 'text' });
    if (!added.ok) throw new Error(added.error);
    expect(added.data.added).toBeTrue();
    const key = added.data.field.key;
    expect(key).toMatch(/^customHeatNumber/);
    const field = getSignoffFormFields().data.fields.find(f => f.key === key)!;
    expect(saveSignoffFormField({ ...field, inactive: true }).ok).toBeTrue();
    expect(getSignoffFormFields().data.fields.find(f => f.key === key)!.inactive).toBeTrue();
    expect(saveSignoffFormField({ label: '', type: 'text' })).toEqual({ ok: false, error: 'Label is required', title: 'Field not saved' });
  });
});
