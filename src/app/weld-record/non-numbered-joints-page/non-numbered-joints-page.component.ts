/* Non-Numbered Joints: Structural Welding's search over the non-numbered joints. Stacked-condition filter bar
   (shared condition bar), keyword search on interim part number and find numbers, column header filters, a column
   picker with draggable headings, saved views (with a default per browser) and Export. */
import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LucideSave, LucideX, LucideTrash2, LucideListFilter, LucideSearch,
  LucideFileSpreadsheet, LucideCheck, LucideColumns3, LucideStar, LucideChevronDown, LucideChevronUp,
  LucideHistory, LucideArrowUpRight
} from '@lucide/angular';

import { TableState, inArray } from '../../shared/table-state';
import { TablePagerComponent } from '../../shared/table-pager.component';
import { SortHeaderComponent } from '../../shared/sort-header.component';
import { OrderedPickListComponent } from '../../shared/ordered-pick-list.component';
import { MenuButtonComponent } from '../../shared/menu-button.component';
import { ConditionBarComponent } from '../../shared/condition-bar/condition-bar.component';
import { ColumnDrag } from '../../shared/column-drag';
import { ConfirmService } from '../../shared/confirm.service';
import { downloadCsv } from '../../shared/export-csv';
import { applyFilters } from '../../shared/filter-engine';
import { SavedViewSearch } from '../../shared/saved-view-search';
import { ViewerService } from '../access-logic/viewer.service';

import { NON_NUMBERED_JOINTS } from '../../data/non-numbered-joints';
import {
  SEARCH_FIELDS, SearchField, SearchRow, SearchLayout,
  buildRow, standardLayout, loadVariants, saveVariants, loadSearchState, loadTabSearchState, saveSearchState,
  loadDefaultVariant, saveDefaultVariant
} from './rules/non-numbered-search-schema';

const PAGE_SIZES = [10, 25, 50, 100];

@Component({
  selector: 'app-non-numbered-joints-page',
  standalone: true,
  imports: [OrderedPickListComponent, MenuButtonComponent, ConditionBarComponent,
    CommonModule, FormsModule,
    TablePagerComponent, SortHeaderComponent,
    LucideSave, LucideX, LucideTrash2, LucideListFilter, LucideSearch,
    LucideFileSpreadsheet, LucideCheck, LucideColumns3, LucideStar, LucideChevronDown, LucideChevronUp,
    LucideHistory, LucideArrowUpRight
  ],
  templateUrl: './non-numbered-joints-page.component.html'
})
export class NonNumberedJointsPageComponent {
  private adaptDlg = viewChild<ElementRef<HTMLDialogElement>>('adaptDlg');

  /* History and Details show for the same roles as on Pipe Welding; they open nothing yet */
  readonly viewer = inject(ViewerService);
  fields = SEARCH_FIELDS;

  /* column header filters: list columns get a multiselect, so they need the in-list predicate;
     List of Hulls matches when the joint has any picked hull */
  table = new TableState<SearchRow>(
    ['interimPartNumber', 'findNumber1', 'findNumber2'],
    {
      ...Object.fromEntries(this.fields.filter(f => f.kind === 'list').map(f => [f.key, inArray])),
      hulls: (cell, picked) => (cell as string[]).some(h => (picked as string[]).includes(h)),
    }
  );

  /* filter bar, columns, saved views (with a default per browser), Customize filters and the column picker */
  search = new SavedViewSearch<SearchField, SearchLayout>({
    table: this.table, fields: () => this.fields, standardLayout,
    loadViews: loadVariants, saveViews: saveVariants,
    loadDefault: loadDefaultVariant, saveDefault: saveDefaultVariant,
    confirm: inject(ConfirmService), adaptDialog: this.adaptDlg,
  });
  colDrag = new ColumnDrag(this.search.columnKeys);

  constructor() {
    /* this tab's state (refresh, coming back), else a new visit: the default view, filter bar hidden;
       page size carries over */
    const saved = loadTabSearchState();
    if (saved) {
      this.search.restore(saved, saved.variant, !!saved.filtersHidden);
      this.table.page.set(saved.page ?? 0);
    } else this.search.openDefault();
    const last = saved ?? loadSearchState();
    if (last) this.table.pageSize.set(PAGE_SIZES.includes(last.pageSize) ? last.pageSize : 10);

    effect(() => this.table.setRows(this.filtered()));
    effect(() => saveSearchState({
      ...this.search.currentLayout(),
      variant: this.search.selectedView(),
      filtersHidden: this.search.filtersHidden(),
      page: this.table.page(),
      pageSize: this.table.pageSize(),
    }));
  }

  // --- Rows ---

  private allRows = NON_NUMBERED_JOINTS.map(buildRow);
  filtered = computed<SearchRow[]>(() => applyFilters(this.allRows, this.fields, this.search.values()));
  totalJoints = NON_NUMBERED_JOINTS.length;

  /* choices for a list field: the values joints actually have */
  private optionCache = new Map(this.fields.filter(f => f.kind === 'list').map(f => [f.key,
    [...new Set(this.allRows.flatMap(r => ([] as string[]).concat(r[f.key])).filter(Boolean))].sort().map(v => ({ label: v, value: v }))]));
  optionsFor(key: string) { return this.optionCache.get(key) ?? []; }
  optionsFn = (key: string) => this.optionsFor(key);

  /* column header filter kind: list = multiselect, text = box; numbers and dates sort only */
  headerFilter(f: SearchField): 'text' | 'select' | 'none' {
    return f.kind === 'list' ? 'select' : f.kind === 'text' ? 'text' : 'none';
  }

  cellText(row: SearchRow, f: SearchField): string {
    const v = row[f.key];
    if (Array.isArray(v)) return v.length ? v.join(', ') : '-';
    return v == null || v === '' ? '-' : String(v);
  }

  exportCsv() {
    downloadCsv('non-numbered-joints', this.search.visibleColumns().map(f => ({
      header: f.label,
      value: (r: SearchRow) => { const t = this.cellText(r, f); return t === '-' ? '' : t; },
    })), this.table.sorted());
  }
}
