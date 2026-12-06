/* Admin → Ship Locations: per hull, the Level/Deck / Frame / P/S/CL / Usage rows Fabrication's droplists
   cascade from (data/ship-locations.ts); S and D hulls' rows have no Usage. A row a joint is using can't be changed or deleted. */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2, LucideUpload } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { ShipLocationEntry, PSCL_OPTIONS, getShipLocations, setShipLocations } from '../../../data/ship-locations';
import { hullHasUsage } from '../../fabrication-logic/ship-location-options';
import { HULLS, JOBS } from '../../../data/jobs';
import { isShipboardLocation } from '../../../data/locations';
import { WorkflowStore } from '../../services/workflow-store.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';

type Field = 'hull' | 'deck' | 'frame' | 'pscl' | 'usage';
interface LocRow extends ShipLocationEntry { uid: string; }

const keyOf = (e: ShipLocationEntry) => [e.hull, e.deck, e.frame, e.pscl, e.usage].join('|');

@Component({
  selector: 'app-admin-ship-locations',
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent, CommonModule, FormsModule, RouterLink,
    LucidePencil, LucideCheck, LucideX, LucideTrash2, LucideUpload],
  templateUrl: './ship-locations.component.html'
})
export class AdminShipLocationsComponent {
  private messages = inject(ToastService);
  private store = inject(WorkflowStore);
  private confirm = inject(ConfirmService);
  private seq = 0;

  hulls = HULLS;
  psclOptions = PSCL_OPTIONS;
  hasUsage = hullHasUsage;
  rows = signal<LocRow[]>(getShipLocations().map((e, i) => ({ ...e, uid: `sl-${i}` })));
  editingId = signal<string | null>(null);
  private cloned: Record<string, LocRow> = {};
  table = new TableState<LocRow>(['hull', 'deck', 'frame', 'pscl', 'usage']);

  /* how many joints on the Ship use each Hull/Level-Deck/Frame/P-S-CL/Usage combination */
  usedBy = computed(() => {
    const counts = new Map<string, number>();
    for (const job of JOBS) {
      const fab = this.store.workflowFor(job)().fabricationData;
      if (!isShipboardLocation(fab['location'])) continue;
      const k = keyOf({ hull: job.hull, deck: fab['deck'] ?? '', frame: fab['frame'] ?? '', pscl: fab['pscl'] ?? '', usage: hullHasUsage(job.hull) ? fab['usage'] ?? '' : '' });
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return counts;
  });
  /* the row as one line, e.g. "S4949 3 190 2", for its button names and the Saved message */
  locationName(row: ShipLocationEntry) {
    return [row.hull, row.deck, row.frame, row.pscl, row.usage].filter(v => v).join(' ');
  }

  useCount(row: LocRow) {
    return this.usedBy().get(keyOf(row)) ?? 0;
  }

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  addRow() {
    const uid = `new-${++this.seq}`;
    this.table.clearFilters();
    this.rows.update(r => [{ uid, hull: '', deck: '', frame: '', pscl: '', usage: '' }, ...r]);
    this.editingId.set(uid);
  }

  deleteRow(row: LocRow) {
    const n = this.useCount(row);
    if (n) {
      this.messages.add({ severity: 'error', summary: 'In use', detail: `Used by ${n} joint${n === 1 ? '' : 's'}, so it can't be deleted.`, life: 4000 });
      return;
    }
    this.confirm.confirmDelete(`Hull ${row.hull}, Level/Deck ${row.deck}, Frame ${row.frame}`, () => {
      this.rows.update(r => r.filter(x => x.uid !== row.uid));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Deleted', life: 3000 });
    });
  }

  startEdit(row: LocRow) {
    const n = this.useCount(row);
    if (n) {
      this.messages.add({ severity: 'error', summary: 'In use', detail: `Used by ${n} joint${n === 1 ? '' : 's'}, so it can't be changed.`, life: 4000 });
      return;
    }
    this.cloned[row.uid] = { ...row };
    this.editingId.set(row.uid);
  }

  saveEdit(row: LocRow) {
    const current = this.rows().find(x => x.uid === row.uid)!;
    const usage = hullHasUsage(current.hull);
    if (!current.hull || !current.deck.trim() || !current.frame.trim() || !current.pscl || (usage && !current.usage.trim())) {
      const detail = usage ? 'Hull, Level/Deck, Frame, P/S/CL and Usage are all required.' : 'Hull, Level/Deck, Frame and P/S/CL are all required.';
      this.messages.add({ severity: 'error', summary: 'Missing values', detail, life: 4000 });
      return;
    }
    const trimmed: LocRow = { ...current, deck: current.deck.trim(), frame: current.frame.trim(), usage: usage ? current.usage.trim() : '' };
    if (this.rows().some(x => x.uid !== row.uid && keyOf(x) === keyOf(trimmed))) {
      this.messages.add({ severity: 'error', summary: 'Duplicate', detail: 'That location is already on the list.', life: 4000 });
      return;
    }
    this.rows.update(r => r.map(x => x.uid === row.uid ? trimmed : x));
    this.persist();
    delete this.cloned[row.uid];
    this.editingId.set(null);
    this.messages.add({ severity: 'success', summary: 'Saved', detail: this.locationName(trimmed), life: 3000 });
  }

  cancelEdit(row: LocRow) {
    const original = this.cloned[row.uid];
    this.rows.update(r => original ? r.map(x => x.uid === row.uid ? original : x) : r.filter(x => x.uid !== row.uid));
    delete this.cloned[row.uid];
    this.editingId.set(null);
  }

  updateField(row: LocRow, field: Field, value: string) {
    /* picking an S or D hull blanks Usage: those hulls have none */
    const blankUsage = field === 'hull' && !hullHasUsage(value);
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, [field]: value, ...(blankUsage ? { usage: '' } : {}) } : x));
  }

  exportCsv() {
    downloadCsv('ship-locations', [
      { header: 'Hull', value: (r: LocRow) => r.hull },
      { header: 'Level/Deck', value: r => r.deck },
      { header: 'Frame', value: r => r.frame },
      { header: 'P/S/CL', value: r => r.pscl },
      { header: 'Usage', value: r => r.usage },
      { header: 'Used by joints', value: r => this.useCount(r) },
    ], this.table.sorted());
  }

  private persist() {
    setShipLocations(this.rows().filter(r => r.hull && r.deck && r.frame && r.pscl && (r.usage || !hullHasUsage(r.hull)))
      .map(({ hull, deck, frame, pscl, usage }) => ({ hull, deck, frame, pscl, usage })));
  }
}
