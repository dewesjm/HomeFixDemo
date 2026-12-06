/* Admin → Quick Links: manage the shortcut links shown in the top nav */
import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { getQuickLinks, setQuickLinks, QuickLink } from '../../../data/quick-links';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { quickLinkError } from './rules/quick-link-validation';

@Component({
  selector: 'app-admin-quick-links',
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent, 
    CommonModule, FormsModule,
    LucidePencil, LucideCheck, LucideX, LucideTrash2
  ],
  templateUrl: './quick-links.component.html'
})
export class AdminQuickLinksComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);

  rows = signal<QuickLink[]>(getQuickLinks());
  editingId = signal<string | null>(null);
  private cloned: Record<string, QuickLink> = {};
  table = new TableState<QuickLink>(['label', 'url']);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  addRow() {
    const id = `ql-${crypto.randomUUID()}`;
    const row: QuickLink = { id, label: '', url: '' };
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingId.set(id);
  }

  deleteRow(row: QuickLink) {
    this.confirm.confirmDelete(row.label, () => {
      this.rows.update(r => r.filter(x => x.id !== row.id));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Deleted', life: 3000 });
    });
  }

  startEdit(row: QuickLink) {
    this.cloned[row.id] = { ...row };
    this.editingId.set(row.id);
  }

  saveEdit(row: QuickLink) {
    row = this.rows().find(x => x.id === row.id)!;
    const error = quickLinkError(row, this.rows().filter(x => x.id !== row.id && !this.isUnsaved(x)));
    if (error) {
      this.messages.add({ severity: 'warn', summary: error, life: 3000 });
      return;
    }
    row = { ...row, label: row.label.trim(), url: row.url.trim() };
    this.rows.update(r => r.map(x => x.id === row.id ? row : x));
    delete this.cloned[row.id];
    this.editingId.set(null);
    this.persist();
    this.messages.add({ severity: 'success', summary: 'Saved', detail: row.label, life: 3000 });
  }

  /* the new row being typed in, not saved yet */
  private isUnsaved(row: QuickLink) {
    return row.id === this.editingId() && !this.cloned[row.id];
  }

  cancelEdit(row: QuickLink) {
    const original = this.cloned[row.id];
    if (original) {
      this.rows.update(r => r.map(x => x.id === row.id ? original : x));
      delete this.cloned[row.id];
    } else {
      /* was a brand-new, never-saved row */
      this.rows.update(r => r.filter(x => x.id !== row.id));
    }
    this.editingId.set(null);
  }

  updateField(row: QuickLink, field: 'label' | 'url', value: string) {
    this.rows.update(r => r.map(x => x.id === row.id ? { ...x, [field]: value } : x));
  }

  exportCsv() {
    downloadCsv('quick-links', [
      { header: 'Label', value: (r: QuickLink) => r.label },
      { header: 'URL', value: (r: QuickLink) => r.url },
    ], this.table.sorted());
  }

  /* stores the saved links: a row open for editing is stored as it was before the edit, a new one not at all */
  private persist() {
    setQuickLinks(this.rows().filter(r => !this.isUnsaved(r)).map(r => this.cloned[r.id] ?? r));
  }
}
