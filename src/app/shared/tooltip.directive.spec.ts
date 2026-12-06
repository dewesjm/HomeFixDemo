import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TooltipDirective } from './tooltip.directive';

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `
    <button type="button" class="plain" [appTooltip]="text">Edit</button>
    <span class="below" appTooltip="Sync status" tooltipPosition="bottom">x</span>
  `,
})
class Harness {
  text = 'Edit when this routing is included';
}

describe('TooltipDirective', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  const el = (cls: string) => host.querySelector('.' + cls) as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('the element carries the tooltip text, above it by default', () => {
    expect(el('plain').getAttribute('data-tip')).toBe('Edit when this routing is included');
    expect(el('plain').classList).toContain('tooltip');
    expect(el('plain').classList).toContain('tooltip-top');
  });

  it('tooltipPosition places it elsewhere', () => {
    expect(el('below').classList).toContain('tooltip-bottom');
    expect(el('below').getAttribute('data-tip')).toBe('Sync status');
  });

  it('follows a changed text, and a blank text shows no tooltip', () => {
    fixture.componentInstance.text = 'Saved';
    fixture.detectChanges();
    expect(el('plain').getAttribute('data-tip')).toBe('Saved');
    fixture.componentInstance.text = '';
    fixture.detectChanges();
    expect(el('plain').hasAttribute('data-tip')).toBeFalse();
  });

  it('leaves the element\'s own content and name alone', () => {
    expect(el('plain').textContent).toBe('Edit');
  });
});
