import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CompactNavDirective } from './compact-nav.directive';

/* a bar whose one row holds three fixed-width items (300px in all); the host width decides whether they fit */
@Component({
  standalone: true,
  imports: [CompactNavDirective],
  template: `
    <nav appCompactNav [style.width.px]="width" style="display: block">
      <div data-fit-row style="display: flex; overflow: hidden">
        @for (i of items; track i) {
          <span style="flex: none; width: 100px">{{ i }}</span>
        }
      </div>
    </nav>
  `,
})
class Harness {
  width = 400;
  items = ['One', 'Two', 'Three'];
}

describe('CompactNavDirective', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;

  const nav = () => host.querySelector('nav') as HTMLElement;
  const compact = () => nav().classList.contains('nav-compact');
  /* the directive re-checks on the next animation frame after a resize or a change of items */
  const frames = () => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  const set = async (change: Partial<Harness>) => {
    Object.assign(fixture.componentInstance, change);
    fixture.detectChanges();
    await frames();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    document.body.appendChild(host);
  });

  afterEach(() => { fixture.destroy(); host.remove(); });

  it('items that fit: full labels', () => {
    fixture.detectChanges();
    expect(compact()).toBeFalse();
  });

  it('items that would not fit: compact from the first look', () => {
    fixture.componentInstance.width = 250;
    fixture.detectChanges();
    expect(compact()).toBeTrue();
  });

  it('narrowing the bar goes compact; widening it again goes back to full labels', async () => {
    fixture.detectChanges();
    await set({ width: 250 });
    expect(compact()).toBeTrue();
    await set({ width: 500 });
    expect(compact()).toBeFalse();
  });

  it('more items than fit (another system or nav mode) goes compact; fewer goes back', async () => {
    fixture.detectChanges();
    await set({ items: ['One', 'Two', 'Three', 'Four', 'Five'] });
    expect(compact()).toBeTrue();
    await set({ items: ['One'] });
    expect(compact()).toBeFalse();
  });
});
