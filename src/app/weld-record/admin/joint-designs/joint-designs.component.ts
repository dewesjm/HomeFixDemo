/* Admin > Joint Designs: the Joint Design lookup table (data/joint-designs.ts), one row edited at a time.
   A saved row's Code and Label can't be renamed: Revised Joint Design stores the code, a joint's Joint Design the label. */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { downloadCsv } from '../../../shared/export-csv';
import { JointDesignEntry, jointDesigns, setJointDesigns } from '../../../data/joint-designs';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';

/* case is ignored, so 'Shop A' and 'shop a' count as the same */
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* a row on the page; uid keeps the row open for editing while its Code is typed; isNew until first saved */
interface JdRow extends JointDesignEntry { uid: string; isNew?: boolean; }

@Component({
  selector: 'app-admin-joint-designs',
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent, 
    CommonModule, FormsModule,
    LucidePencil, LucideCheck, LucideX, LucideTrash2
  ],
  templateUrl: './joint-designs.component.html'
})
export class AdminJointDesignsComponent {
  rows = signal<JdRow[]>(jointDesigns().map((j, i) => ({ ...j, uid: `jd-${i}` })));

  table = new TableState<JdRow>(['code', 'label', 'description']);
  visibleRows = computed(() => this.table.sorted());

  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private clonedRows: Record<string, JdRow> = {};
  private seq = 0;

  editingId = signal<string | null>(null);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  addRow() {
    const row: JdRow = { uid: `new-${++this.seq}`, isNew: true, code: '', label: '', description: '', requiresConsumableInsert: false, requiresBackingRing: false };
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingId.set(row.uid);
  }

  deleteRow(row: JdRow) {
    this.confirm.confirmDelete(row.label, () => {
      this.rows.update(r => r.filter(x => x.uid !== row.uid));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Joint design deleted', life: 3000 });
    });
  }

  startEdit(row: JdRow) {
    this.clonedRows[row.uid] = { ...row };
    this.editingId.set(row.uid);
  }

  saveEdit(row: JdRow) {
    const code = row.code.trim(), label = row.label.trim();
    if (!code || !label) {
      this.messages.add({ severity: 'warn', summary: 'Enter a Code and a Label', life: 3000 });
      return;
    }
    const others = this.rows().filter(x => x.uid !== row.uid);
    if (others.some(x => same(x.code, code))) {
      this.messages.add({ severity: 'warn', summary: 'Joint design code already exists', life: 3000 });
      return;
    }
    if (others.some(x => same(x.label, label))) {
      this.messages.add({ severity: 'warn', summary: 'Joint design label already exists', life: 3000 });
      return;
    }
    row = { ...row, code, label, isNew: false };
    this.rows.update(r => r.map(x => (x.uid === row.uid ? row : x)));
    delete this.clonedRows[row.uid];
    this.persist();
    this.editingId.set(null);
    this.messages.add({ severity: 'success', summary: 'Joint design saved', detail: row.label, life: 3000 });
  }

  /* a new row that was never saved goes away */
  cancelEdit(row: JdRow) {
    const original = this.clonedRows[row.uid];
    this.rows.update(r => original ? r.map(x => (x.uid === row.uid ? original : x)) : r.filter(x => x.uid !== row.uid));
    delete this.clonedRows[row.uid];
    this.editingId.set(null);
  }

  updateField(row: JdRow, field: keyof JointDesignEntry, value: string | boolean) {
    this.rows.update(r => r.map(x => (x.uid === row.uid ? { ...x, [field]: value } : x)));
  }

  /* stores every saved row; a row still being edited is stored as it was before the edit, a new one not at all */
  private persist() {
    setJointDesigns(this.rows().map(r => this.clonedRows[r.uid] ?? r).filter(r => !r.isNew)
      .map(({ uid, isNew, ...entry }) => entry));
  }

  exportCsv() {
    downloadCsv('joint-designs', [
      { header: 'Code', value: (r: JdRow) => r.code },
      { header: 'Label', value: (r: JdRow) => r.label },
      { header: 'Description', value: (r: JdRow) => r.description ?? '' },
      { header: 'Consumable Insert Required', value: (r: JdRow) => r.requiresConsumableInsert ? 'Yes' : 'No' },
      { header: 'Backing Ring Required', value: (r: JdRow) => r.requiresBackingRing ? 'Yes' : 'No' },
    ], this.visibleRows());
  }
}
