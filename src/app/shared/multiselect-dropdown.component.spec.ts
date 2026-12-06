import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MultiselectDropdownComponent, SelectOption } from './multiselect-dropdown.component';

@Component({
  standalone: true,
  imports: [MultiselectDropdownComponent],
  template: `<app-multiselect-dropdown [options]="options" [selected]="selected" [columnFilter]="columnFilter"
                                       placeholder="Any group" (selectedChange)="selected = $event; changes = changes + 1" />`,
})
class Harness {
  options: SelectOption[] = [{ label: 'Alpha', value: 'a' }, { label: 'Beta', value: 'b' }, { label: 'Gamma', value: 'g' }];
  selected: string[] = [];
  columnFilter = false;
  changes = 0;
}

describe('MultiselectDropdownComponent', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  let h: Harness;

  const render = () => fixture.detectChanges();
  const summary = () => (host.querySelector('[role="button"] span') as HTMLElement).textContent!.trim();
  const box = (label: string) => Array.from(host.querySelectorAll('label'))
    .find(l => l.textContent!.trim() === label)!.querySelector('input') as HTMLInputElement;
  const tick = (label: string) => { box(label).click(); render(); };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    h = fixture.componentInstance;
    render();
  });

  afterEach(() => fixture.destroy());

  it('lists every option, unchecked, with the placeholder as the summary', () => {
    expect(Array.from(host.querySelectorAll('label')).map(l => l.textContent!.trim())).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(['Alpha', 'Beta', 'Gamma'].some(l => box(l).checked)).toBeFalse();
    expect(summary()).toBe('Any group');
  });

  it('ticking adds in click order, unticking removes, and the summary follows', () => {
    tick('Gamma');
    expect(h.selected).toEqual(['g']);
    expect(summary()).toBe('Gamma');
    tick('Alpha');
    expect(h.selected).toEqual(['g', 'a']);
    expect(summary()).toBe('2 selected');
    expect(box('Alpha').checked && box('Gamma').checked).toBeTrue();
    tick('Gamma');
    expect(h.selected).toEqual(['a']);
    expect(summary()).toBe('Alpha');
    expect(h.changes).toBe(3);
  });

  it('a selected value with no option shows the placeholder', () => {
    h.selected = ['gone'];
    render();
    expect(summary()).toBe('Any group');
  });

  it('column filter look: clear X only with a selection, and it empties the selection', () => {
    h.columnFilter = true;
    render();
    expect(host.querySelector('[aria-label="Clear filter"]')).toBeNull();
    tick('Beta');
    const clear = host.querySelector('[aria-label="Clear filter"]') as HTMLButtonElement;
    const opened = jasmine.createSpy('reached the trigger');
    host.querySelector('[role="button"]')!.addEventListener('click', opened);
    clear.click();
    render();
    expect(h.selected).toEqual([]);
    expect(opened).not.toHaveBeenCalled();
    expect(host.querySelector('[aria-label="Clear filter"]')).toBeNull();
    expect(summary()).toBe('Any group');
  });

  it('works with non-string values', () => {
    const f = TestBed.createComponent(MultiselectDropdownComponent<number>);
    f.componentRef.setInput('options', [{ label: 'One', value: 1 }, { label: 'Two', value: 2 }]);
    f.componentRef.setInput('selected', [2]);
    const emitted: number[][] = [];
    f.componentInstance.selectedChange.subscribe(v => emitted.push(v));
    f.detectChanges();
    expect(f.componentInstance.summary()).toBe('Two');
    f.componentInstance.toggle(1);
    expect(emitted).toEqual([[2, 1]]);
    f.destroy();
  });
});
