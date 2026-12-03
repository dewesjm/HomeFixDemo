/* Signal-based confirm dialog request queue. */
import { Injectable, inject, signal } from '@angular/core';
import { SecurityKeyService } from './security-key.service';

interface ConfirmRequest {
  header?: string;
  message: string;
  acceptLabel?: string;
  rejectLabel?: string;
  /* sign-off: after this attestation, the YubiKey PIN screen; accept runs only once it verifies,
     reject if it's cancelled */
  securityKey?: boolean;
  /* a plain text field, e.g. capturing a reason */
  textInput?: { label: string; placeholder?: string };
  accept: (value?: string) => void;
  reject?: () => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  request = signal<ConfirmRequest | null>(null);
  private keys = inject(SecurityKeyService);
  /* captured value for textInput requests */
  inputValue = signal('');

  confirm(req: ConfirmRequest) {
    this.inputValue.set('');
    this.request.set(req);
  }

  /* every admin delete asks first; `what` names the row, e.g. "PT - PO" */
  confirmDelete(what: string, accept: () => void) {
    this.confirm({ header: 'Delete', message: `Delete ${what}?`, acceptLabel: 'Delete', accept });
  }

  resolve(accepted: boolean) {
    const req = this.request();
    const value = this.inputValue();
    this.request.set(null);
    this.inputValue.set('');
    if (!req) return;
    if (!accepted) req.reject?.();
    else if (req.securityKey) this.keys.verify({ verified: () => req.accept(), cancelled: () => req.reject?.() });
    else req.accept(value);
  }
}
