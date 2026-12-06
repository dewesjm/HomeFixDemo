import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DateRangeComponent } from './date-range.component';

@Component({
  standalone: true,
  imports: [DateRangeComponent],
  template: `<app-date-range [from]="from" [to]="to" (rangeChange)="from = $event[0]; to = $event[1]" />`,
})
class Harness {
  from: Date | null = null;
  to: Date | null = null;
}

describe('DateRangeComponent', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  let h: Harness;

  const render = () => fixture.detectChanges();
  const summary = () => (host.querySelector('[role="button"] span') as HTMLElement).textContent!.trim();
  const dateBox = (label: 'From' | 'To') => Array.from(host.querySelectorAll('label'))
    .find(l => l.textContent!.trim() === label)!.querySelector('input') as HTMLInputElement;
  const pick = (label: 'From' | 'To', value: string) => {
    const box = dateBox(label);
    box.value = value;
    box.dispatchEvent(new Event('change'));
    render();
  };
  const clearButton = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent!.trim() === 'Clear');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    h = fixture.componentInstance;
    render();
  });

  afterEach(() => fixture.destroy());

  it('starts as Any with empty boxes and no Clear', () => {
    expect(summary()).toBe('Any');
    expect(dateBox('From').value).toBe('');
    expect(dateBox('To').value).toBe('');
    expect(clearButton()).toBeUndefined();
  });

  it('a picked day is that calendar day in local time (not a day early west of UTC)', () => {
    pick('From', '2026-03-05');
    expect([h.from!.getFullYear(), h.from!.getMonth(), h.from!.getDate()]).toEqual([2026, 2, 5]);
    expect(dateBox('From').value).toBe('2026-03-05');
    expect(summary()).toBe('03/05/2026 – …');
  });

  it('From and To each keep the other end', () => {
    pick('To', '2026-03-31');
    expect(h.from).toBeNull();
    expect(summary()).toBe('… – 03/31/2026');
    pick('From', '2026-03-01');
    expect(summary()).toBe('03/01/2026 – 03/31/2026');
    expect(h.to!.getDate()).toBe(31);
  });

  it('emptying a box clears that end only', () => {
    pick('From', '2026-03-01');
    pick('To', '2026-03-31');
    pick('From', '');
    expect(h.from).toBeNull();
    expect(summary()).toBe('… – 03/31/2026');
  });

  it('Clear empties both ends and goes away', () => {
    pick('From', '2026-03-01');
    pick('To', '2026-03-31');
    clearButton()!.click();
    render();
    expect([h.from, h.to]).toEqual([null, null]);
    expect(summary()).toBe('Any');
    expect(clearButton()).toBeUndefined();
  });
});
