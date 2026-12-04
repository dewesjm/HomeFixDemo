import { TestBed } from '@angular/core/testing';
import { AdditionalSignoffsEditorComponent } from './additional-signoffs-editor.component';
import { AdditionalSignoff } from '../../../data/signoff-types';

describe('Additional Signoffs condition editor', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(AdditionalSignoffsEditorComponent);
    let rules: AdditionalSignoff[] = [{ stepId: 'root-layer', type: 'vt', when: { op: 'all', items: [] } }];
    fixture.componentRef.setInput('rules', rules);
    fixture.componentRef.setInput('routings', []);
    fixture.componentInstance.changed.subscribe(value => {
      rules = value;
      fixture.componentRef.setInput('rules', rules);
    });
    fixture.detectChanges();
    const click = (label: string, last = false) => {
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
      const matches = buttons.filter(b => b.textContent?.trim() === label);
      (last ? matches[matches.length - 1] : matches[0]).click();
      fixture.detectChanges();
    };
    return { fixture, click, rules: () => rules };
  };

  it('keeps new clauses and nested groups, still without values, in the rule while editing', () => {
    const { fixture, click, rules } = setup();
    click('Add clause');
    click('Add group', true);
    expect(fixture.nativeElement.querySelectorAll('[aria-label="Field"]').length).toBe(2);
    expect(rules()[0].when.items.length).toBe(2);
    fixture.componentInstance.patch(0, { type: '5x' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[aria-label="Field"]').length).toBe(2);
  });

  it('offers this form, the routing and the joint, and says Always with no clauses', () => {
    const { fixture } = setup();
    expect(fixture.componentInstance.sections.map(s => s.name).slice(0, 3)).toEqual(['This form', 'This routing', 'Joint Details']);
    expect(fixture.nativeElement.textContent).toContain('Always');
  });
});
