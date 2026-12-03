/* The YubiKey PIN screen sign-off opens after the attestation (SecurityKeyService). Styled after the
   sign-in provider's own verification card, not the app theme, so it reads as that system's screen.
   Any PIN verifies; Cancel or Esc doesn't. */
import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SecurityKeyService } from './security-key.service';

@Component({
  selector: 'app-security-key-prompt',
  standalone: true,
  imports: [FormsModule],
  template: `
    <dialog #dlg class="modal" (close)="onClose()" aria-labelledby="sk-title">
      @if (keys.request()) {
        <div class="sk-card">
          <div class="sk-header">
            <span class="sk-brand">
              <svg class="size-5" viewBox="5 5 22 22" fill="none" stroke="currentColor"
                   stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
                <path d="M16 7 L16 16 M16 16 L23 9.5 M16 16 L9 9.5 M16 16 L21 23 M16 16 L11 23" />
                <circle cx="16" cy="16" r="2.75" fill="currentColor" stroke="none" />
              </svg>
              Weld Record
            </span>
            <span class="sk-beacon" aria-hidden="true">
              <svg viewBox="0 0 40 40" class="size-9">
                <rect x="13" y="4" width="14" height="32" rx="4" fill="#1a1a1a" />
                <rect x="16" y="0" width="8" height="7" rx="1" fill="#c9a227" />
                <circle cx="20" cy="24" r="4" fill="#c9a227" />
              </svg>
            </span>
          </div>
          <form class="sk-body" (ngSubmit)="submit()">
            <h2 id="sk-title" class="sk-title">Verify with YubiKey</h2>
            <p class="sk-subtitle">Insert your YubiKey, enter its PIN, then touch the key.</p>
            <label class="sk-label" for="sk-pin">PIN</label>
            <input #pinInput id="sk-pin" name="pin" type="password" inputmode="numeric" class="sk-input"
                   [class.sk-input-error]="blank()" autocomplete="off" data-lpignore="true" data-1p-ignore="true"
                   [ngModel]="pin()" (ngModelChange)="pin.set($event); blank.set(false)" />
            @if (blank()) {
              <p class="sk-error">This field cannot be left blank</p>
            }
            <button type="submit" class="sk-button">Verify</button>
            <div class="sk-footer">
              <button type="button" class="sk-link" (click)="keys.resolve(false)">Cancel</button>
            </div>
          </form>
        </div>
      }
    </dialog>
  `,
  styles: [`
    /* fixed light colours, like the provider's hosted page, whatever the app theme */
    .sk-card { width: min(400px, calc(100vw - 2rem)); background: #fff; color: #1d1d21; border: 1px solid #ddd;
               border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,.25); font-size: 14px; }
    .sk-header { position: relative; display: flex; justify-content: center; padding: 26px 24px 52px;
                 border-bottom: 1px solid #ddd; }
    .sk-brand { display: inline-flex; align-items: center; gap: 8px; font-size: 18px; font-weight: 600; color: #1d1d21; }
    .sk-beacon { position: absolute; left: 50%; bottom: -36px; transform: translateX(-50%); width: 72px; height: 72px;
                 display: flex; align-items: center; justify-content: center; background: #fff;
                 border: 1px solid #ddd; border-radius: 50%; }
    .sk-body { padding: 52px 42px 24px; display: flex; flex-direction: column; }
    .sk-title { text-align: center; font-size: 16px; font-weight: 600; margin: 0 0 8px; }
    .sk-subtitle { text-align: center; color: #6e6e78; margin: 0 0 20px; }
    .sk-label { font-weight: 600; margin-bottom: 6px; }
    .sk-input { height: 40px; padding: 0 10px; border: 1px solid #8c8c96; border-radius: 4px; background: #fff;
                color: #1d1d21; font-size: 14px; }
    .sk-input:focus { outline: none; border-color: #1662dd; box-shadow: 0 0 0 2px rgba(22,98,221,.3); }
    .sk-input-error { border-color: #d93934; }
    .sk-error { color: #d93934; margin: 6px 0 0; }
    .sk-button { margin-top: 20px; height: 48px; border-radius: 4px; background: #1662dd; color: #fff;
                 font-size: 15px; font-weight: 600; cursor: pointer; }
    .sk-button:hover { background: #124a9f; }
    .sk-footer { margin-top: 20px; padding-top: 16px; border-top: 1px solid #ddd; }
    .sk-link { color: #1662dd; text-decoration: underline; cursor: pointer; background: none; padding: 0; }
  `]
})
export class SecurityKeyPromptComponent {
  keys = inject(SecurityKeyService);
  pin = signal('');
  blank = signal(false);
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private pinInput = viewChild<ElementRef<HTMLInputElement>>('pinInput');

  constructor() {
    effect(() => {
      const open = !!this.keys.request();
      const el = this.dlg().nativeElement;
      if (open && !el.open) { this.pin.set(''); this.blank.set(false); el.showModal(); }
      if (!open && el.open) el.close();
    });
    effect(() => {
      const el = this.pinInput();
      if (el) el.nativeElement.focus();
    });
  }

  /* demo: any PIN verifies; a blank one shows the provider's blank-field message */
  submit() {
    if (!this.pin().trim()) { this.blank.set(true); return; }
    this.keys.resolve(true);
  }

  /* Esc closes the native dialog by itself: count it as Cancel, so nothing is signed */
  onClose() {
    if (this.keys.request()) this.keys.resolve(false);
  }
}
