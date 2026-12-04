import { TestBed } from '@angular/core/testing';
import { AdminSignoffTypeFormsComponent } from './signoff-type-forms.component';
import { resetStepFieldConfig } from '../../../data/signoff-type-forms';

describe('Shared inspection Type forms admin', () => {
  afterEach(() => resetStepFieldConfig('pipe'));
  it('shows immutable catalog field types in the field choices and saved form rows', () => {
    const component = TestBed.runInInjectionContext(() => new AdminSignoffTypeFormsComponent());
    expect(component.fieldChoices.find(f => f.key === 'deferTack')?.typeLabel).toBe('Checkbox');
    expect(component.fieldChoices.find(f => f.key === 'wtn')?.typeLabel).toBe('Droplist');
    expect(component.rows().find(r => r.typeId === 'fit')?.fieldRules.find(f => f.key === 'deferTack')?.typeLabel).toBe('Checkbox');
  });
  it('shows where each droplist’s choices come from', () => {
    const component = TestBed.runInInjectionContext(() => new AdminSignoffTypeFormsComponent());
    const from = (key: string) => component.fieldChoices.find(f => f.key === key)?.optionsFrom;
    expect(from('weldPosition')).toBe('Navwald > Weld Positions');
    expect(from('wtn')).toBe('EWACC > WTN');
    expect(from('repairType')).toBe('Admin > Repair Codes');
    expect(from('backingRingType')).toBe('Typed list');
    expect(from('deferTack')).toBe('');
  });
  it('shows PH/IP requirements, actuals and overrides as Text (their Format takes a number or NC)', () => {
    const component = TestBed.runInInjectionContext(() => new AdminSignoffTypeFormsComponent());
    const keys = ['phMin', 'phMax', 'ipMin', 'ipMax', 'actualPhMin', 'actualPhMax', 'actualIpMin', 'actualIpMax',
      'overridePhMin', 'overridePhMax', 'overrideIpMin', 'overrideIpMax'];
    const form = component.rows().find(r => r.typeId === 'root')!;
    for (const key of keys) {
      expect(component.fieldChoices.find(f => f.key === key)?.typeLabel).withContext(key).toBe('Text');
      expect(form.fieldRules.find(f => f.key === key)?.typeLabel).withContext(key).toBe('Text');
    }
  });
  it('offers the shared inspection forms without a separate Excavation NDT form', () => {
    const component = TestBed.runInInjectionContext(() => new AdminSignoffTypeFormsComponent());
    const ids = component.rows().map(r => r.typeId);
    expect(ids).toContain('pt');
    expect(ids).toContain('rt');
    expect(ids).not.toContain('excavation-ndt');
  });
  it('exports one line per field rule line, with its conditions and behaviors', async () => {
    const component = TestBed.runInInjectionContext(() => new AdminSignoffTypeFormsComponent());
    let blob: Blob | undefined;
    spyOn(URL, 'createObjectURL').and.callFake((b: Blob | MediaSource) => { blob = b as Blob; return 'blob:test'; });
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    TestBed.flushEffects();
    component.exportCsv();
    const text = await blob!.text();
    const lines = text.replace(/^\uFEFF/, '').split('\r\n');
    expect(lines[0]).toBe('Type,Field,Field Type,Conditions,Behaviors');
    expect(lines.some(l => l.includes('Actual PH Max') && l.includes('Check: at least Actual PH Min'))).toBeTrue();
  });
});
