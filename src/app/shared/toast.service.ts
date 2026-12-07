/* Signal-based toast queue. Every toast stays the same time, whatever its severity. */
import { Injectable, signal } from '@angular/core';

const TOAST_MS = 6000;

type ToastSeverity = 'success' | 'info' | 'warn' | 'error';

interface ToastMessage {
  id: number;
  severity: ToastSeverity;
  summary: string;
  detail?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  messages = signal<ToastMessage[]>([]);

  add(opts: { severity: ToastSeverity; summary: string; detail?: string }) {
    const id = ++this.seq;
    this.messages.update(m => [...m, { id, severity: opts.severity, summary: opts.summary, detail: opts.detail }]);
    setTimeout(() => this.dismiss(id), TOAST_MS);
  }

  dismiss(id: number) {
    this.messages.update(m => m.filter(x => x.id !== id));
  }
}
