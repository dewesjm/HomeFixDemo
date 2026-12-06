/* Renders queued toasts (bottom-center), DaisyUI toast + alert. Mounted once in app.component.html. */
import { Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

const ALERT_CLASS: Record<string, string> = {
  success: 'toast-success',
  info: 'toast-info',
  warn: 'toast-warn',
  error: 'toast-error'
};

@Component({
  selector: 'app-toast-host',
  standalone: true,
  template: `
    <div class="toast toast-center toast-bottom z-50 app-toast-host">
      @for (m of toast.messages(); track m.id) {
        <div class="alert" [class]="alertClass(m.severity)">
          <div class="grow">
            <span class="font-semibold">{{ m.summary }}</span>
            @if (m.detail) {
              <div class="opacity-80">{{ m.detail }}</div>
            }
          </div>
          <button type="button" class="btn btn-ghost btn-xs" aria-label="Dismiss" title="Dismiss" (click)="toast.dismiss(m.id)">✕</button>
        </div>
      }
    </div>
  `
})
export class ToastHostComponent {
  toast = inject(ToastService);
  alertClass(severity: string): string {
    return ALERT_CLASS[severity] ?? 'alert-info';
  }
}
