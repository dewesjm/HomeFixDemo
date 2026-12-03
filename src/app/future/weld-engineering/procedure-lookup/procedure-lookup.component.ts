/* Weld Engineering - Procedure Lookup: an advanced search over every procedure (one per GWP+WTN pair), all
   shown at once (no pager). Like Structural's search: a stacked-condition filter bar on any field (header
   fields plus every section field in Admin > Procedure Sections, so added fields can be searched too), keyword
   search, column header filters on the standard columns, a column picker with any field, saved views (with a
   default per browser) and Export. The rows come from the procedure service's searchProcedures call, sent the
   search text, column filters, conditions, extra columns and sort on every change (the table only holds them).
   With no Status picked it asks for every status. Phones show GWP, WTN, Title and Status only. */
import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideSearch, LucideFileText, LucideX, LucideSave, LucideTrash2, LucideListFilter, LucideFileSpreadsheet,
  LucideCheck, LucideColumns3, LucideStar, LucideChevronDown, LucideChevronUp,
} from '@lucide/angular';

import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { TableState } from '../../../shared/table-state';
import { OrderedPickListComponent } from '../../../shared/ordered-pick-list.component';
import { MenuButtonComponent } from '../../../shared/menu-button.component';
import { ConditionBarComponent } from '../../../shared/condition-bar/condition-bar.component';
import { ConfirmService } from '../../../shared/confirm.service';
import { downloadCsv } from '../../../shared/export-csv';
import { SavedViewSearch } from '../../../shared/saved-view-search';
import { formatDate } from '../../../shared/date-format';
import { PROCEDURE_STATUS_OPTIONS } from '../../../data/procedures';
import { procedureTableQuery } from '../procedure-table-query';
import { getProcedureSearchFields, searchProcedures } from '../procedure-service/procedure-service';
import { SEARCH_COLUMNS, type ProcedureSearch, type ProcedureSearchRow, type SearchColumn } from '../procedure-service/procedure-search';
import type { ProcedureSearchField } from '../procedure-service/procedure-search-fields';
import {
  LookupLayout, PHONE_COLUMNS, standardLayout, loadViews, saveViews,
  loadLookupState, saveLookupState, loadDefaultView, saveDefaultView,
} from './rules/procedure-lookup-layout';

const ALL_STATUSES = PROCEDURE_STATUS_OPTIONS.map(o => o.value);
const isColumn = (key: string): key is SearchColumn => (SEARCH_COLUMNS as string[]).includes(key);

@Component({
  selector: 'app-procedure-lookup',
  standalone: true,
  imports: [
    CommonModule, FormsModule, SortHeaderComponent, OrderedPickListComponent, MenuButtonComponent, ConditionBarComponent,
    LucideSearch, LucideFileText, LucideX, LucideSave, LucideTrash2, LucideListFilter, LucideFileSpreadsheet,
    LucideCheck, LucideColumns3, LucideStar, LucideChevronDown, LucideChevronUp,
  ],
  templateUrl: './procedure-lookup.component.html'
})
export class ProcedureLookupComponent {
  private adaptDlg = viewChild<ElementRef<HTMLDialogElement>>('adaptDlg');
  table = new TableState<ProcedureSearchRow>([], {}, true);

  /* every searchable field, from the service (follows Admin > Procedure Sections) */
  fields = computed<(ProcedureSearchField & { group: string })[]>(() => {
    const r = getProcedureSearchFields();
    return r.ok ? r.data.fields : [];
  });

  /* filter bar, columns, saved views (with a default per browser), Customize filters and the column picker */
  search = new SavedViewSearch<ProcedureSearchField, LookupLayout>({
    table: this.table, fields: this.fields, standardLayout,
    loadViews, saveViews, loadDefault: loadDefaultView, saveDefault: saveDefaultView,
    confirm: inject(ConfirmService), adaptDialog: this.adaptDlg,
  });

  constructor(private router: Router) {
    const saved = loadLookupState();
    if (saved) this.search.restore(saved, saved.view, !!saved.filtersHidden);
    else this.search.openDefault();

    /* runs again when the query or the procedures change */
    effect(() => {
      const result = searchProcedures(this.query());
      this.table.setRows(result.ok ? result.data.procedures : []);
    });
    effect(() => saveLookupState({
      ...this.search.currentLayout(), view: this.search.selectedView(), filtersHidden: this.search.filtersHidden(),
    }));
  }

  // --- The search call ---

  /* the visible columns that aren't standard columns come back as text in row.fields */
  private extraKeys = computed(() => this.search.columnKeys().filter(k => !isColumn(k)));

  /* the call the table's search, column filters, sort and the filter bar make */
  query(): ProcedureSearch {
    return { ...procedureTableQuery(this.table), conditions: this.search.values(), fields: this.extraKeys() };
  }

  /* every procedure, any status, for the list fields' choices that aren't fixed (GWP, Application, quals) */
  private everyRow = computed(() => {
    const quals = this.fields().filter(f => f.kind === 'quals').map(f => f.key);
    const r = searchProcedures({ filters: { status: ALL_STATUSES }, fields: quals });
    return r.ok ? r.data.procedures : [];
  });
  totalProcedures = computed(() => this.everyRow().length);

  optionsFor(key: string): { label: string; value: string }[] {
    const f = this.search.field(key);
    if (!f) return [];
    if (f.options.length) return f.options;
    const values = f.kind === 'quals'
      /* qualification text reads like "WELD412 and (WELD427 or WELD403)"; the codes are the words */
      ? this.everyRow().flatMap(r => (r.fields?.[key] ?? '').match(/[A-Z]+\d+/g) ?? [])
      : this.everyRow().map(r => String((r as unknown as Record<string, unknown>)[key] ?? ''));
    return [...new Set(values.filter(Boolean))].sort().map(v => ({ label: v, value: v }));
  }
  optionsFn = (key: string) => this.optionsFor(key);

  // --- Cells ---

  /* standard columns keep their header filters; other fields filter in the bar and only sort here */
  headerFilter(f: ProcedureSearchField): 'text' | 'select' | 'none' {
    if (!isColumn(f.key)) return 'none';
    return f.kind === 'list' ? 'select' : 'text';
  }
  headerOptions(f: ProcedureSearchField) {
    return f.key === 'baseMetal1Type' || f.key === 'baseMetal2Type' || f.key === 'fillerMetalTypes' || f.options.length
      ? f.options : this.optionsFor(f.key);
  }

  /* column min width from the phone breakpoint up (a phone fits its four columns to the screen) */
  colWidth(f: ProcedureSearchField): string {
    return f.key === 'title' ? 'sm:min-w-48' : f.key === 'revision' || f.key === 'status' ? 'sm:min-w-20' : 'sm:min-w-28';
  }

  phoneHidden(f: ProcedureSearchField): boolean { return !PHONE_COLUMNS.includes(f.key); }

  cellText(row: ProcedureSearchRow, f: ProcedureSearchField): string {
    if (!isColumn(f.key)) return row.fields?.[f.key] ?? '';
    const v = row[f.key];
    if (f.key === 'effectiveDate') return v ? formatDate(String(v)) : '';
    if (f.key === 'status') return PROCEDURE_STATUS_OPTIONS.find(o => o.value === v)?.label ?? String(v);
    /* filler types are stored as option values ('mil-70s-3'); show their labels */
    if (Array.isArray(v)) return v.map(x => f.options.find(o => o.value === x)?.label ?? x).join(', ');
    return String(v ?? '');
  }

  openProcedure(row: ProcedureSearchRow) {
    this.router.navigate(['/weld-engineering/procedures', row.gwp, row.wtn]);
  }

  exportCsv() {
    downloadCsv('procedure-lookup', this.search.visibleColumns().map(f => ({
      header: f.label,
      value: (r: ProcedureSearchRow) => this.cellText(r, f),
    })), this.table.sorted());
  }
}
