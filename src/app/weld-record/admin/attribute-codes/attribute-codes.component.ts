/* Admin → Attribute Codes: the code → description list (data/attribute-codes.ts) shown in Joint Details and
   Weld Planning, edited one row at a time. A saved row's Code can't be changed: joints store the code. */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { downloadCsv } from '../../../shared/export-csv';
import { getAttributeCodes, setAttributeCodes } from '../../../data/attribute-codes';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { attributeCodeError } from './rules/attribute-code-validation';

interface CodeRow {
  id: string;
  code: string;
  description: string;
}

@Component({
  selector: 'app-admin-attribute-codes',
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent,
    CommonModule, FormsModule,
    LucidePencil, LucideCheck, LucideX, LucideTrash2
  ],
  templateUrl: './attribute-codes.component.html'
})
export class AdminAttributeCodesComponent {
  rows = signal<CodeRow[]>(getAttributeCodes().map((c, i) => ({ id: `ac-${i}`, code: c.code, description: c.description })));

  table = new TableState<CodeRow>(['code', 'description']);
  visibleRows = computed(() => this.table.sorted());

  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private clonedRows: Record<string, CodeRow> = {};
  private seq = 0;

  editingId = signal<string | null>(null);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  /* the new row being typed in, not saved yet (its Code can be typed) */
  isUnsaved(row: CodeRow) {
    return row.id === this.editingId() && !this.clonedRows[row.id];
  }

  addRow() {
    const row: CodeRow = { id: `new-${++this.seq}`, code: '', description: '' };
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingId.set(row.id);
  }

  deleteRow(row: CodeRow) {
    this.confirm.confirmDelete(row.code, () => {
      this.rows.update(r => r.filter(x => x.id !== row.id));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Code deleted', life: 3000 });
    });
  }

  startEdit(row: CodeRow) {
    this.clonedRows[row.id] = { ...row };
    this.editingId.set(row.id);
  }

  saveEdit(row: CodeRow) {
    row = this.rows().find(x => x.id === row.id)!;
    const error = attributeCodeError(row, this.rows().filter(x => x.id !== row.id && !this.isUnsaved(x)));
    if (error) {
      this.messages.add({ severity: 'warn', summary: error, life: 3000 });
      return;
    }
    row = { ...row, code: row.code.trim(), description: row.description.trim() };
    this.rows.update(r => r.map(x => (x.id === row.id ? row : x)));
    delete this.clonedRows[row.id];
    this.editingId.set(null);
    this.persist();
    this.messages.add({ severity: 'success', summary: 'Code saved', detail: row.code, life: 3000 });
  }

  cancelEdit(row: CodeRow) {
    const original = this.clonedRows[row.id];
    if (original) {
      this.rows.update(r => r.map(x => (x.id === row.id ? original : x)));
      delete this.clonedRows[row.id];
    } else {
      /* a new row that was never saved */
      this.rows.update(r => r.filter(x => x.id !== row.id));
    }
    this.editingId.set(null);
  }

  updateField(row: CodeRow, field: 'code' | 'description', value: string) {
    this.rows.update(r => r.map(x => (x.id === row.id ? { ...x, [field]: value } : x)));
  }

  exportCsv() {
    downloadCsv('attribute-codes', [
      { header: 'Code', value: (r: CodeRow) => r.code },
      { header: 'Description', value: (r: CodeRow) => r.description }
    ], this.visibleRows());
  }

  /* stores the saved rows: a row open for editing as it was before the edit, a new one not at all */
  private persist() {
    setAttributeCodes(this.rows().filter(r => !this.isUnsaved(r))
      .map(r => this.clonedRows[r.id] ?? r).map(({ code, description }) => ({ code, description })));
  }
}
