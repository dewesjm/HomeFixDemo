import { all, is } from '../../conditions-logic/condition-builders';
import { groupClauses, newClause, withoutItem } from '../../conditions-logic/condition-group';
import { getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../../data/signoff-type-routing';
import { TestBed } from '@angular/core/testing';
import { PersonaRulesComponent } from './persona-rules.component';
import { getAddedTemplate, updateStageTemplate } from '../../routing-logic/routing-settings-rules';
import { JOBS } from '../../../data/jobs';
import { excavationNdtStageFor } from '../../routing-logic/inserted-routing/added-routings';

describe('Persona rules editor', () => {
  beforeEach(() => { localStorage.clear(); setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe')); TestBed.configureTestingModule({ imports: [PersonaRulesComponent] }); });
  afterEach(() => localStorage.clear());
  function editor() {
    updateStageTemplate('pipe', 'nqc-excavation-ndt', { personaRules: [{ when: all(is('nInd', '1', '2')), persona: 'NQC Inspector' }] });
    const fixture = TestBed.createComponent(PersonaRulesComponent);
    fixture.componentRef.setInput('routing', getAddedTemplate('pipe', 'nqc-excavation-ndt'));
    fixture.detectChanges();
    return fixture;
  }
  it('renders the default rule and cancels without saving nested changes', () => {
    const fixture = editor();
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain('Persona: NQC Excavation NDT');
    component.rules[0].when = withoutItem(component.rules[0].when, 0);
    component.rules[0].persona = 'Foreman';
    const cancel = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.trim() === 'Cancel') as HTMLButtonElement;
    const closed = spyOn(component.closed, 'emit');
    cancel.click();
    expect(closed).toHaveBeenCalled();
    expect(groupClauses(getAddedTemplate('pipe', 'nqc-excavation-ndt').personaRules![0].when).map(c => c.value)).toEqual(['1', '2']);
    expect(getAddedTemplate('pipe', 'nqc-excavation-ndt').personaRules![0].persona).toBe('NQC Inspector');
  });
  it('saves through the rendered control and affects newly created Excavation', () => {
    const fixture = editor();
    const component = fixture.componentInstance;
    const select = fixture.nativeElement.querySelector('[aria-label="Rule persona"]') as HTMLSelectElement;
    select.value = 'Foreman'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    const fallback = fixture.nativeElement.querySelector('[aria-label="Otherwise persona"]') as HTMLSelectElement;
    fallback.value = 'Welding'; fallback.dispatchEvent(new Event('change')); fixture.detectChanges();
    const save = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.trim() === 'Save persona') as HTMLButtonElement;
    save.click();
    expect(excavationNdtStageFor({ ...JOBS[0], nInd: '2' }, 'pt', 'repair-2').role).toBe('Foreman');
    component.rules = []; component.save();
    const reopened = TestBed.createComponent(PersonaRulesComponent);
    reopened.componentRef.setInput('routing', getAddedTemplate('pipe', 'nqc-excavation-ndt'));
    reopened.detectChanges();
    expect(reopened.componentInstance.rules).toEqual([]);
    expect(excavationNdtStageFor({ ...JOBS[0], nInd: '2' }, 'pt', 'repair').role).toBe('Welding');
    expect(excavationNdtStageFor({ ...JOBS[0], nInd: '3' }, 'pt', 'repair').role).toBe('Inspector');
  });
  it('validates conditions and supports ordered and unconditional rules', () => {
    const component = editor().componentInstance;
    component.add(); expect(component.valid()).toBeFalse();
    component.rules[1].when = all(is('nInd', '3')); expect(component.valid()).toBeTrue();
    component.move(1, -1); expect(groupClauses(component.rules[0].when).map(c => c.value)).toEqual(['3']);
    component.rules[0].when = all(); expect(component.valid()).toBeTrue();
    component.rules[1].when = all(newClause('nInd')); expect(component.valid()).toBeFalse();
  });
});
