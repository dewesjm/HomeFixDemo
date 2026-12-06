import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MenuButtonComponent } from './menu-button.component';

@Component({
  standalone: true,
  imports: [MenuButtonComponent],
  template: `
    <app-menu-button label="Row actions" [alignEnd]="alignEnd">
      <li><button type="button" (click)="picked = 'Edit'">Edit</button></li>
      <li><span class="note">Not a button</span></li>
    </app-menu-button>
    <p class="outside">elsewhere</p>
  `,
})
class Harness {
  alignEnd = false;
  picked = '';
}

describe('MenuButtonComponent', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;

  const render = () => fixture.detectChanges();
  const trigger = () => host.querySelector('[aria-label="Row actions"]') as HTMLButtonElement;
  const menu = () => host.querySelector('ul.menu') as HTMLElement | null;
  const open = () => { trigger().click(); render(); };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    document.body.appendChild(host);
    render();
  });

  afterEach(() => { fixture.destroy(); host.remove(); });

  it('the button is named, starts closed and toggles open/closed', () => {
    expect(trigger().title).toBe('Row actions');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(menu()).toBeNull();
    open();
    expect(menu()).not.toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    open();
    expect(menu()).toBeNull();
  });

  it('a menu button runs its action and closes the menu', () => {
    open();
    (menu()!.querySelector('button') as HTMLButtonElement).click();
    render();
    expect(fixture.componentInstance.picked).toBe('Edit');
    expect(menu()).toBeNull();
  });

  it('clicking a non-button inside the menu keeps it open', () => {
    open();
    (menu()!.querySelector('.note') as HTMLElement).click();
    render();
    expect(menu()).not.toBeNull();
  });

  it('a click elsewhere or Escape closes it', () => {
    open();
    (host.querySelector('.outside') as HTMLElement).click();
    render();
    expect(menu()).toBeNull();
    open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    render();
    expect(menu()).toBeNull();
  });

  it('alignEnd opens the menu toward the left', () => {
    fixture.componentInstance.alignEnd = true;
    open();
    expect(menu()!.classList).toContain('menu-pop-end');
  });
});
