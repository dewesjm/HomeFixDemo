import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConfirmDialogComponent } from './confirm-dialog.component';
import { ConfirmService } from './confirm.service';

describe('ConfirmDialogComponent', () => {
  let fixture: ComponentFixture<ConfirmDialogComponent>;
  let host: HTMLElement;
  let confirm: ConfirmService;
  let calls: string[];

  const render = () => fixture.detectChanges();
  const dialog = () => host.querySelector('dialog') as HTMLDialogElement;
  const button = (name: string) =>
    [...host.querySelectorAll<HTMLButtonElement>('.modal-action button')].find(b => b.textContent!.trim() === name)!;
  const textBox = () => host.querySelector('.modal-box input') as HTMLInputElement | null;
  const type = (text: string) => {
    const box = textBox()!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    render();
  };
  const ask = (extra: Partial<Parameters<ConfirmService['confirm']>[0]> = {}) => {
    confirm.confirm({
      message: 'Delete PT - PO?',
      accept: v => calls.push(`accept:${v ?? ''}`),
      reject: () => calls.push('reject'),
      ...extra,
    });
    render();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ConfirmDialogComponent] });
    fixture = TestBed.createComponent(ConfirmDialogComponent);
    host = fixture.nativeElement;
    document.body.appendChild(host);
    confirm = TestBed.inject(ConfirmService);
    calls = [];
    render();
  });

  afterEach(() => { fixture.destroy(); host.remove(); });

  it('is closed and empty until something asks', () => {
    expect(dialog().open).toBeFalse();
    expect(host.querySelector('.modal-box')).toBeNull();
  });

  it('opens with the message and default Cancel / Confirm buttons, and no heading when none is given', () => {
    ask();
    expect(dialog().open).toBeTrue();
    expect(host.querySelector('.modal-box p')!.textContent!.trim()).toBe('Delete PT - PO?');
    expect(host.querySelector('h3')).toBeNull();
    expect(button('Cancel')).toBeTruthy();
    expect(button('Confirm')).toBeTruthy();
    expect(textBox()).toBeNull();
  });

  it('shows the heading and the caller\'s button labels', () => {
    ask({ header: 'Unsaved changes', acceptLabel: 'Leave', rejectLabel: 'Stay' });
    expect(host.querySelector('h3')!.textContent!.trim()).toBe('Unsaved changes');
    expect(button('Leave')).toBeTruthy();
    expect(button('Stay')).toBeTruthy();
  });

  it('the accept button runs accept and closes', () => {
    ask({ acceptLabel: 'Delete' });
    button('Delete').click();
    render();
    expect(calls).toEqual(['accept:']);
    expect(dialog().open).toBeFalse();
    expect(confirm.request()).toBeNull();
  });

  it('the cancel button runs reject and closes', () => {
    ask();
    button('Cancel').click();
    render();
    expect(calls).toEqual(['reject']);
    expect(dialog().open).toBeFalse();
  });

  it('clicking outside the box (the backdrop) counts as Cancel', () => {
    ask();
    (host.querySelector('.modal-backdrop button') as HTMLButtonElement).click();
    render();
    expect(calls).toEqual(['reject']);
    expect(dialog().open).toBeFalse();
  });

  it('Esc (the dialog closing by itself) counts as Cancel, once', () => {
    ask();
    dialog().close();
    dialog().dispatchEvent(new Event('close'));
    render();
    expect(calls).toEqual(['reject']);
    expect(confirm.request()).toBeNull();
  });

  it('opens again for the next request after an answer', () => {
    ask();
    button('Confirm').click();
    render();
    ask({ message: 'Delete PT - PX?' });
    expect(dialog().open).toBeTrue();
    expect(host.querySelector('.modal-box p')!.textContent!.trim()).toBe('Delete PT - PX?');
  });

  it('a follow-up question asked from accept keeps the dialog open with the new text', () => {
    confirm.confirm({
      message: 'First?',
      accept: () => confirm.confirm({ message: 'Second?', accept: () => calls.push('second') }),
    });
    render();
    button('Confirm').click();
    render();
    expect(dialog().open).toBeTrue();
    expect(host.querySelector('.modal-box p')!.textContent!.trim()).toBe('Second?');
  });

  describe('with a text box', () => {
    beforeEach(() => ask({ header: 'Correct', textInput: { label: 'Reason', placeholder: 'Why?' }, acceptLabel: 'Save' }));

    it('shows the label and placeholder and puts the cursor in the box', () => {
      expect(host.querySelector('.modal-box label')!.textContent!.trim()).toBe('Reason');
      expect(textBox()!.placeholder).toBe('Why?');
      expect(document.activeElement).toBe(textBox());
    });

    it('the accept button stays disabled until something other than spaces is typed', () => {
      expect(button('Save').disabled).toBeTrue();
      type('   ');
      expect(button('Save').disabled).toBeTrue();
      type('Wrong heat');
      expect(button('Save').disabled).toBeFalse();
    });

    it('Enter with a blank box does nothing; Enter with text accepts it', () => {
      textBox()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      render();
      expect(calls).toEqual([]);
      expect(dialog().open).toBeTrue();

      type('Wrong heat');
      textBox()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      render();
      expect(calls).toEqual(['accept:Wrong heat']);
      expect(dialog().open).toBeFalse();
    });

    it('the next text request starts with an empty box', () => {
      type('Wrong heat');
      button('Cancel').click();
      render();
      ask({ textInput: { label: 'Reason' } });
      expect(textBox()!.value).toBe('');
    });
  });
});
