/* Admin → Locations: manage shop/location list used in Fabrication section; Shipboard ones show Ship Location fields */
import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { LocationEntry, getLocations, setLocations } from '../../../data/locations';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';

/* case is ignored, so 'Shop A' and 'shop a' count as the same */
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

interface LocRow extends LocationEntry {
  uid: string;
}

@Component({
  selector: 'app-admin-locations',
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent, 
    CommonModule, FormsModule,
    LucidePencil, LucideCheck, LucideX, LucideTrash2
  ],
  templateUrl: './locations.component.html'
})
export class AdminLocationsComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private seq = 0;

  rows = signal<LocRow[]>(getLocations().map((s, i) => ({ ...s, uid: `l-${i}` })));
  editingId = signal<string | null>(null);
  private cloned: Record<string, LocRow> = {};
  table = new TableState<LocRow>(['name']);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  addRow() {
    const uid = `new-${++this.seq}`;
    const row: LocRow = { uid, name: '', shipboard: false };
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingId.set(uid);
  }

  deleteRow(row: LocRow) {
    this.confirm.confirmDelete(row.name, () => {
      this.rows.update(r => r.filter(x => x.uid !== row.uid));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Deleted', life: 3000 });
    });
  }

  startEdit(row: LocRow) {
    this.cloned[row.uid] = { ...row };
    this.editingId.set(row.uid);
  }

  saveEdit(row: LocRow) {
    const name = row.name.trim();
    if (!name) {
      this.messages.add({ severity: 'warn', summary: 'Enter a location name', life: 3000 });
      return;
    }
    if (this.rows().some(x => x.uid !== row.uid && same(x.name, name))) {
      this.messages.add({ severity: 'warn', summary: 'Location already exists', life: 3000 });
      return;
    }
    row = { ...row, name };
    this.rows.update(r => r.map(x => x.uid === row.uid ? row : x));
    this.persist();
    delete this.cloned[row.uid];
    this.editingId.set(null);
    this.messages.add({ severity: 'success', summary: 'Saved', detail: row.name, life: 3000 });
  }

  /* a new row that was never saved goes away */
  cancelEdit(row: LocRow) {
    const original = this.cloned[row.uid];
    this.rows.update(r => original ? r.map(x => x.uid === row.uid ? original : x) : r.filter(x => x.uid !== row.uid));
    delete this.cloned[row.uid];
    this.editingId.set(null);
  }

  updateField(row: LocRow, value: string) {
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, name: value } : x));
  }

  updateShipboard(row: LocRow, shipboard: boolean) {
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, shipboard } : x));
  }

  exportCsv() {
    downloadCsv('locations', [
      { header: 'Name', value: (r: LocRow) => r.name },
      { header: 'Shipboard', value: (r: LocRow) => r.shipboard ? 'Yes' : 'No' },
    ], this.table.sorted());
  }

  private persist() {
    setLocations(this.rows()
      .filter(r => r.name.trim())
      .map(r => ({ name: r.name.trim(), shipboard: r.shipboard })));
  }
}
