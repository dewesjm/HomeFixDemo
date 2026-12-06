/* Admin → Ship Locations → Import: bulk-add rows from a .csv/.xlsx file or a sample set; the shared
   load/validate/save flow is BulkImport, the frame is app-import-grid. Rows already on the list, and a
   second copy of a row in the same file, are errors. */
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft } from '@lucide/angular';

import { BulkImport } from '../../../shared/bulk-import';
import { ImportGridComponent } from '../../../shared/import-grid.component';
import { ShipLocationEntry, PSCL_OPTIONS, PSCL_VALUES, getShipLocations, setShipLocations } from '../../../data/ship-locations';
import { hullHasUsage } from '../../fabrication-logic/ship-location-options';
import { HULLS } from '../../../data/jobs';
import { parseCsvRows, parseXlsxRows } from '../../../shared/spreadsheet-import';
import { downloadCsv } from '../../../shared/export-csv';

type ImportRow = ShipLocationEntry & { _errors: string[]; _saved: boolean };

const keyOf = (e: ShipLocationEntry) => [e.hull, e.deck, e.frame, e.pscl, e.usage].join('|');
/* the row as it's saved: trimmed, and no Usage on S and D hulls (any given is dropped) */
const entryOf = (row: ShipLocationEntry): ShipLocationEntry => ({
  hull: row.hull, deck: row.deck.trim(), frame: row.frame.trim(), pscl: row.pscl, usage: hullHasUsage(row.hull) ? row.usage.trim() : '',
});
const blank = (): ImportRow => ({ _errors: [], _saved: false, hull: '', deck: '', frame: '', pscl: '', usage: '' });

@Component({
  selector: 'app-import-ship-locations',
  standalone: true,
  imports: [FormsModule, RouterLink, ImportGridComponent, LucideArrowLeft],
  templateUrl: './import-ship-locations.component.html'
})
export class ImportShipLocationsComponent extends BulkImport<ImportRow> {
  protected readonly noun = 'ship locations';
  hulls = HULLS;
  psclOptions = PSCL_OPTIONS;
  hasUsage = hullHasUsage;

  protected parseFile(file: File): Promise<Record<string, string>[]> {
    return file.name.endsWith('.xlsx') || file.name.endsWith('.xls') ? parseXlsxRows(file) : file.text().then(parseCsvRows);
  }

  protected fromRaw(raw: Record<string, string>): ImportRow {
    const get = (...keys: string[]) => String(keys.map(k => raw[k]).find(v => v) ?? '').trim();
    return {
      ...blank(),
      hull: get('Hull', 'hull').toUpperCase(),
      deck: get('Level/Deck', 'Deck', 'deck'),
      frame: get('Frame', 'frame'),
      pscl: get('P/S/CL', 'pscl', 'PSCL'),
      usage: get('Usage', 'usage'),
    };
  }

  validateRow(row: ImportRow) {
    const errors: string[] = [];
    if (!HULLS.includes(row.hull)) errors.push('Hull not found');
    if (!row.deck.trim()) errors.push('Level/Deck required');
    if (!row.frame.trim()) errors.push('Frame required');
    if (!PSCL_VALUES.includes(row.pscl)) errors.push('P/S/CL must be a number from 0 to 9');
    if (hullHasUsage(row.hull) && !row.usage.trim()) errors.push('Usage required');
    const key = keyOf(entryOf(row));
    if (getShipLocations().some(e => keyOf(e) === key)) errors.push('Already on the list');
    else {
      const rows = this.rows();
      if (rows.slice(0, rows.indexOf(row)).some(r => keyOf(entryOf(r)) === key)) errors.push('Duplicate in this file');
    }
    row._errors = errors;
  }

  /* re-check the unsaved rows after one is edited in the grid (the edit can make or end a duplicate) */
  revalidate(_row: ImportRow) {
    this.rows().filter(r => !r._saved).forEach(r => this.validateRow(r));
    this.errorCount.set(this.rows().filter(r => !r._saved && r._errors.length > 0).length);
  }

  protected sampleRows(): ImportRow[] {
    /* one hull with Usage and one S or D hull without */
    const hull = HULLS.find(h => hullHasUsage(h)) ?? HULLS[0];
    const noUsageHull = HULLS.find(h => !hullHasUsage(h)) ?? HULLS[0];
    return [
      { ...blank(), hull, deck: '5', frame: '230', pscl: '2', usage: 'L' },
      { ...blank(), hull, deck: '5', frame: '230', pscl: '1', usage: 'L' },
      { ...blank(), hull: noUsageHull, deck: '5', frame: '240', pscl: '0' },
    ];
  }

  downloadTemplate() {
    downloadCsv('ship-locations-template', ['Hull', 'Level/Deck', 'Frame', 'P/S/CL', 'Usage'].map(h => ({ header: h, value: () => '' })), []);
  }

  protected override saveRow(row: ImportRow) {
    const entries = getShipLocations();
    const entry = entryOf(row);
    if (entries.some(e => keyOf(e) === keyOf(entry))) throw new Error('duplicate');
    setShipLocations([...entries, entry]);
  }
}
