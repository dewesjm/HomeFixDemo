import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToastHostComponent } from './toast-host.component';
import { ToastService } from './toast.service';

describe('ToastHostComponent', () => {
  let fixture: ComponentFixture<ToastHostComponent>;
  let host: HTMLElement;
  let toast: ToastService;

  const render = () => fixture.detectChanges();
  const alerts = () => Array.from(host.querySelectorAll<HTMLElement>('.alert'));
  /* summary, then " / detail" when there is one */
  const texts = () => alerts().map(a => {
    const detail = a.querySelector('.opacity-80')?.textContent!.trim();
    return a.querySelector('.font-semibold')!.textContent!.trim() + (detail ? ' / ' + detail : '');
  });

  beforeEach(() => {
    jasmine.clock().install();
    TestBed.configureTestingModule({ imports: [ToastHostComponent] });
    fixture = TestBed.createComponent(ToastHostComponent);
    host = fixture.nativeElement;
    toast = TestBed.inject(ToastService);
    render();
  });

  afterEach(() => { fixture.destroy(); jasmine.clock().uninstall(); });

  it('shows nothing with no toasts', () => {
    expect(alerts().length).toBe(0);
  });

  it('shows each toast, newest last, with its detail only when it has one', () => {
    toast.add({ severity: 'success', summary: 'Code saved' });
    toast.add({ severity: 'error', summary: 'Not saved', detail: 'Code required' });
    render();
    expect(texts()).toEqual(['Code saved', 'Not saved / Code required']);
    expect(alerts()[0].querySelector('.opacity-80')).toBeNull();
  });

  it('each toast has a named Dismiss button that closes just that toast', () => {
    toast.add({ severity: 'info', summary: 'One' });
    toast.add({ severity: 'info', summary: 'Two' });
    render();
    const buttons = host.querySelectorAll<HTMLButtonElement>('button[aria-label="Dismiss"]');
    expect(buttons.length).toBe(2);
    expect(buttons[0].title).toBe('Dismiss');
    buttons[0].click();
    render();
    expect(texts()).toEqual(['Two']);
  });

  it('a toast leaves the screen when its time is up', () => {
    toast.add({ severity: 'info', summary: 'Saved' });
    render();
    expect(alerts().length).toBe(1);
    jasmine.clock().tick(6000);
    render();
    expect(alerts().length).toBe(0);
  });
});
