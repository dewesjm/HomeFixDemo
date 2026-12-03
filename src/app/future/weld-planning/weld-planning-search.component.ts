/* Weld Planning's Advanced Search, laid out like Pipe Welding: stacked-condition filter bar (shared
   condition bar), keyword search, column header filters, a column picker with draggable headings,
   and saved views that keep filters and columns together. */
import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  LucideSave, LucideX, LucideTrash2, LucideListFilter, LucideSearch,
  LucideFileSpreadsheet, LucideArrowUpRight, LucideCheck, LucideColumns3, LucideArrowLeft, LucideChevronDown, LucideChevronUp
} from '@lucide/angular';

import { TableState } from '../../shared/table-state';
import { TablePagerComponent } from '../../shared/table-pager.component';
import { SortHeaderComponent } from '../../shared/sort-header.component';
import { OrderedPickListComponent } from '../../shared/ordered-pick-list.component';
import { MenuButtonComponent } from '../../shared/menu-button.component';
import { ConditionBarComponent } from '../../shared/condition-bar/condition-bar.component';
import { ColumnDrag } from '../../shared/column-drag';
import { ConfirmService } from '../../shared/confirm.service';
import { downloadCsv } from '../../shared/export-csv';
import { formatDate } from '../../shared/date-format';
import { applyFilters } from '../../shared/filter-engine';
import { SavedViewSearch } from '../../shared/saved-view-search';

import { weldJoints } from '../../data/weld-planning';
import {
  SEARCH_FIELDS, SearchField, SearchRow, SearchLayout,
  buildRow, standardLayout, loadVariants, saveVariants, loadSearchState, saveSearchState
} from './weld-planning-filter-schema';

const PAGE_SIZES = [10, 25, 50, 100];

/* a header filter's picks match a joint when any of the cell's values is picked (Filler Metal Type holds several) */
const anyPicked = (cell: unknown, picked: string | string[]) =>
  (Array.isArray(cell) ? cell : [cell]).some(v => (picked as string[]).includes(String(v ?? '')));

@Component({
  selector: 'app-weld-planning-search',
  standalone: true,
  imports: [OrderedPickListComponent, MenuButtonComponent, ConditionBarComponent,
    CommonModule, FormsModule, RouterLink,
    TablePagerComponent, SortHeaderComponent,
    LucideSave, LucideX, LucideTrash2, LucideListFilter, LucideSearch,
    LucideFileSpreadsheet, LucideArrowUpRight, LucideCheck, LucideColumns3, LucideArrowLeft, LucideChevronDown, LucideChevronUp
  ],
  templateUrl: './weld-planning-search.component.html'
})
export class WeldPlanningSearchComponent {
  private adaptDlg = viewChild<ElementRef<HTMLDialogElement>>('adaptDlg');

  fields = SEARCH_FIELDS;

  table = new TableState<SearchRow>(
    ['id', 'hull', 'drawing', 'joint', 'gwp'],
    Object.fromEntries(this.fields.filter(f => f.kind === 'list').map(f => [f.key, anyPicked]))
  );

  /* filter bar, columns, saved views, Customize filters and the column picker (no default view here) */
  search = new SavedViewSearch<SearchField, SearchLayout>({
    table: this.table, fields: () => this.fields, standardLayout,
    loadViews: loadVariants, saveViews: saveVariants,
    confirm: inject(ConfirmService), adaptDialog: this.adaptDlg,
  });
  colDrag = new ColumnDrag(this.search.columnKeys);

  constructor(private router: Router) {
    const saved = loadSearchState();
    if (saved) {
      this.search.restore(saved, saved.variant, !!saved.filtersHidden);
      this.table.pageSize.set(PAGE_SIZES.includes(saved.pageSize) ? saved.pageSize : 10);
    } else {
      this.search.openDefault();
      this.search.filtersHidden.set(false);
    }

    effect(() => this.table.setRows(this.filtered()));
    effect(() => saveSearchState({
      ...this.search.currentLayout(),
      variant: this.search.selectedView(),
      filtersHidden: this.search.filtersHidden(),
      pageSize: this.table.pageSize(),
    }));
  }

  // --- Rows ---

  private allRows = computed<SearchRow[]>(() => weldJoints().map(buildRow));
  filtered = computed<SearchRow[]>(() => applyFilters(this.allRows(), this.fields, this.search.values()));
  totalJoints = computed(() => weldJoints().length);

  /* choices for a list field: the values joints actually have */
  private optionCache = computed(() => {
    const rows = this.allRows();
    const out = new Map<string, { label: string; value: string }[]>();
    for (const f of this.fields) {
      if (f.kind !== 'list') continue;
      const vals = rows.flatMap(r => { const v = (r as Record<string, unknown>)[f.key]; return Array.isArray(v) ? v : [v]; });
      out.set(f.key, [...new Set(vals.map(v => String(v ?? '')).filter(Boolean))].sort().map(v => ({ label: v, value: v })));
    }
    return out;
  });
  optionsFor(key: string) { return this.optionCache().get(key) ?? []; }
  optionsFn = (key: string) => this.optionsFor(key);

  openDetails(row: SearchRow) { this.router.navigate(['/weld-planning', row.id]); }

  /* column header filter kind: list = multiselect, text = box; dates sort only */
  headerFilter(f: SearchField): 'text' | 'select' | 'none' {
    return f.kind === 'list' ? 'select' : f.kind === 'text' ? 'text' : 'none';
  }

  cellText(row: SearchRow, f: SearchField): string {
    const v = (row as Record<string, any>)[f.key];
    if (f.kind === 'date') return v ? formatDate(v) : '';
    if (Array.isArray(v)) return v.length ? v.join(', ') : '-';
    /* a missing XREFID stays blank, as on every list */
    return v == null || v === '' ? (f.key === 'id' ? '' : '-') : String(v);
  }

  exportCsv() {
    downloadCsv('weld-planning-advanced-search', this.search.visibleColumns().map(f => ({
      header: f.label,
      value: (r: SearchRow) => { const t = this.cellText(r, f); return t === '-' ? '' : t; },
    })), this.table.sorted());
  }
}
