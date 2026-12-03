/* Demo stand-in for the sign-in provider's YubiKey step-up: SecurityKeyPromptComponent shows a
   verification screen, any PIN passes, Cancel or Esc fails. Nothing calls a real key. */
import { Injectable, signal } from '@angular/core';

interface SecurityKeyRequest {
  verified: () => void;
  cancelled?: () => void;
}

@Injectable({ providedIn: 'root' })
export class SecurityKeyService {
  request = signal<SecurityKeyRequest | null>(null);

  verify(req: SecurityKeyRequest) {
    this.request.set(req);
  }

  resolve(verified: boolean) {
    const req = this.request();
    this.request.set(null);
    if (!req) return;
    if (verified) req.verified();
    else req.cancelled?.();
  }
}
