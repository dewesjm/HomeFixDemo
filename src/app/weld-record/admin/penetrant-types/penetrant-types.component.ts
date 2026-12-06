/* Admin → Penetrant: manage penetrant type + manufacturer pairs */
import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { PenetrantEntry, getPenetrants, setPenetrants } from '../../../data/penetrants';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';

/* case is ignored, so 'Shop A' and 'shop a' count as the same */
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

interface PenRow {
  uid: string;
  type: string;
  manufacturer: string;
}

function toRow(e: PenetrantEntry, i: number): PenRow {
  return { uid: `p-${i}`, type: e.type, manufacturer: e.manufacturer };
}

@Component({
  selector: 'app-admin-penetrant-types',
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent, 
    CommonModule, FormsModule,
    LucidePencil, LucideCheck, LucideX, LucideTrash2
  ],
  templateUrl: './penetrant-types.component.html'
})
export class AdminPenetrantTypesComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private seq = 0;

  rows = signal<PenRow[]>(getPenetrants().map((e, i) => toRow(e, i)));
  editingId = signal<string | null>(null);
  private cloned: Record<string, PenRow> = {};
  table = new TableState<PenRow>(['type', 'manufacturer']);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  addRow() {
    const uid = `new-${++this.seq}`;
    const row: PenRow = { uid, type: '', manufacturer: '' };
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingId.set(uid);
  }

  deleteRow(row: PenRow) {
    this.confirm.confirmDelete(`${row.type} - ${row.manufacturer}`, () => {
      this.rows.update(r => r.filter(x => x.uid !== row.uid));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Deleted', life: 3000 });
    });
  }

  startEdit(row: PenRow) {
    this.cloned[row.uid] = { ...row };
    this.editingId.set(row.uid);
  }

  saveEdit(row: PenRow) {
    const type = row.type.trim(), manufacturer = row.manufacturer.trim();
    if (!type || !manufacturer) {
      this.messages.add({ severity: 'warn', summary: 'Enter a Type and a Manufacturer', life: 3000 });
      return;
    }
    if (this.rows().some(x => x.uid !== row.uid && same(x.type, type) && same(x.manufacturer, manufacturer))) {
      this.messages.add({ severity: 'warn', summary: 'Penetrant already exists', life: 3000 });
      return;
    }
    row = { ...row, type, manufacturer };
    this.rows.update(r => r.map(x => x.uid === row.uid ? row : x));
    this.persist();
    delete this.cloned[row.uid];
    this.editingId.set(null);
    this.messages.add({ severity: 'success', summary: 'Saved', detail: `${row.type} - ${row.manufacturer}`, life: 3000 });
  }

  /* a new row that was never saved goes away */
  cancelEdit(row: PenRow) {
    const original = this.cloned[row.uid];
    this.rows.update(r => original ? r.map(x => x.uid === row.uid ? original : x) : r.filter(x => x.uid !== row.uid));
    delete this.cloned[row.uid];
    this.editingId.set(null);
  }

  updateField(row: PenRow, field: 'type' | 'manufacturer', value: string) {
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, [field]: value } : x));
  }

  exportCsv() {
    downloadCsv('penetrants', [
      { header: 'Type', value: (r: PenRow) => r.type },
      { header: 'Manufacturer', value: (r: PenRow) => r.manufacturer },
    ], this.table.sorted());
  }

  private persist() {
    const entries: PenetrantEntry[] = this.rows()
      .filter(r => r.type.trim() && r.manufacturer.trim())
      .map(r => ({ type: r.type.trim(), manufacturer: r.manufacturer.trim() }));
    setPenetrants(entries);
  }
}
