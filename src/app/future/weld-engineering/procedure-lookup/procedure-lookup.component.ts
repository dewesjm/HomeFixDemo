/* Weld Engineering - Procedure Lookup: an advanced search over every procedure (one per GWP+WTN pair), all
   shown at once (no pager). Like Structural's search: a stacked-condition filter bar on any field (header
   fields plus every section field in Admin > Procedure Sections, so added fields can be searched too), keyword
   search, column header filters on the standard columns, a column picker with any field, saved views (with a
   default per browser) and Export. The rows come from the procedure service's searchProcedures call, sent the
   search text, column filters, conditions, extra columns and sort on every change (the table only holds them).
   With no Status picked it asks for every status. Phones show GWP, WTN, Title and Status only. */
import { Component, ElementRef, computed, effect, signal, viewChild } from '@angular/core';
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
import { FilterValues, activeConditions, chipLabel } from '../../../shared/filter-engine';
import { formatDate } from '../../../shared/date-format';
import { PROCEDURE_STATUS_OPTIONS } from '../../../data/procedures';
import { procedureTableQuery } from '../procedure-table-query';
import { getProcedureSearchFields, searchProcedures } from '../procedure-service/procedure-service';
import { SEARCH_COLUMNS, type ProcedureSearch, type ProcedureSearchRow, type SearchColumn } from '../procedure-service/procedure-search';
import type { ProcedureSearchField } from '../procedure-service/procedure-search-fields';
import {
  LookupLayout, LookupView, STANDARD_VIEW, PHONE_COLUMNS, standardLayout, loadViews, saveViews,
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
  readonly STANDARD = STANDARD_VIEW;
  table = new TableState<ProcedureSearchRow>([], {}, true);

  /* every searchable field, from the service (follows Admin > Procedure Sections) */
  fields = computed<(ProcedureSearchField & { group: string })[]>(() => {
    const r = getProcedureSearchFields();
    return r.ok ? r.data.fields : [];
  });
  private fieldMap = computed(() => new Map(this.fields().map(f => [f.key, f])));
  field = (key: string) => this.fieldMap().get(key);

  filterKeys = signal<string[]>([]);
  values = signal<FilterValues>({});
  columnKeys = signal<string[]>([]);
  selectedView = signal<string>(STANDARD_VIEW);
  /* filter bar folded away (chips still show what's active); remembered per tab, not part of a view */
  filtersHidden = signal(true);

  constructor(private router: Router, private confirm: ConfirmService) {
    const saved = loadLookupState();
    if (saved) {
      this.applyLayout(saved);
      this.selectedView.set(saved.view || STANDARD_VIEW);
      this.filtersHidden.set(!!saved.filtersHidden);
    } else this.pickView(this.defaultView() || STANDARD_VIEW);

    /* runs again when the query or the procedures change */
    effect(() => {
      const result = searchProcedures(this.query());
      this.table.setRows(result.ok ? result.data.procedures : []);
    });
    effect(() => saveLookupState({ ...this.currentLayout(), view: this.selectedView(), filtersHidden: this.filtersHidden() }));
    effect(() => {
      const open = this.showAdapt();
      const el = this.adaptDlg()?.nativeElement;
      if (!el) return;
      if (open && !el.open) el.showModal();
      if (!open && el.open) el.close();
    });
  }

  // --- The search call ---

  /* the visible columns that aren't standard columns come back as text in row.fields */
  private extraKeys = computed(() => this.columnKeys().filter(k => !isColumn(k)));

  /* the call the table's search, column filters, sort and the filter bar make */
  query(): ProcedureSearch {
    return { ...procedureTableQuery(this.table), conditions: this.values(), fields: this.extraKeys() };
  }

  /* every procedure, any status, for the list fields' choices that aren't fixed (GWP, Application, quals) */
  private everyRow = computed(() => {
    const quals = this.fields().filter(f => f.kind === 'quals').map(f => f.key);
    const r = searchProcedures({ filters: { status: ALL_STATUSES }, fields: quals });
    return r.ok ? r.data.procedures : [];
  });
  totalProcedures = computed(() => this.everyRow().length);

  optionsFor(key: string): { label: string; value: string }[] {
    const f = this.field(key);
    if (!f) return [];
    if (f.options.length) return f.options;
    const values = f.kind === 'quals'
      /* qualification text reads like "WELD412 and (WELD427 or WELD403)"; the codes are the words */
      ? this.everyRow().flatMap(r => (r.fields?.[key] ?? '').match(/[A-Z]+\d+/g) ?? [])
      : this.everyRow().map(r => String((r as unknown as Record<string, unknown>)[key] ?? ''));
    return [...new Set(values.filter(Boolean))].sort().map(v => ({ label: v, value: v }));
  }
  optionsFn = (key: string) => this.optionsFor(key);

  filterFields = computed(() => this.filterKeys().map(k => this.field(k)).filter((f): f is ProcedureSearchField => !!f));
  visibleColumns = computed(() => this.columnKeys().map(k => this.field(k)).filter((f): f is ProcedureSearchField => !!f));

  activeChips = computed(() => this.filterFields()
    .filter(f => activeConditions(f, this.values()[f.key]).length)
    .map(f => ({ key: f.key, label: chipLabel(f, this.values()[f.key]) })));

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
    downloadCsv('procedure-lookup', this.visibleColumns().map(f => ({
      header: f.label,
      value: (r: ProcedureSearchRow) => this.cellText(r, f),
    })), this.table.sorted());
  }

  // --- Layout (what a view saves) ---

  currentLayout(): LookupLayout {
    return {
      filterKeys: this.filterKeys(),
      values: this.values(),
      columnKeys: this.columnKeys(),
      columnFilters: this.table.columnFilters(),
      globalFilter: this.table.globalFilter(),
      sortField: this.table.sortField(),
      sortOrder: this.table.sortOrder(),
    };
  }

  /* fields no longer defined (removed in Admin > Procedure Sections) drop out */
  private applyLayout(l: LookupLayout) {
    const known = (keys: string[]) => (keys ?? []).filter(k => this.fieldMap().has(k));
    const filterKeys = known(l.filterKeys);
    const columnKeys = known(l.columnKeys);
    this.filterKeys.set(filterKeys);
    this.values.set(Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(l.values ?? {}))).filter(([k]) => filterKeys.includes(k))) as FilterValues);
    this.columnKeys.set(columnKeys);
    this.table.columnFilters.set(Object.fromEntries(Object.entries(l.columnFilters ?? {}).filter(([k]) => columnKeys.includes(k))));
    this.table.globalFilter.set(l.globalFilter ?? '');
    this.table.sortField.set(l.sortField && columnKeys.includes(l.sortField) ? l.sortField : null);
    this.table.sortOrder.set(l.sortOrder ?? 1);
  }

  // --- Views ---
  views = signal<LookupView[]>(loadViews());
  viewName = signal<string>('');
  savingView = signal(false);

  pickView(name: string) {
    this.selectedView.set(name);
    if (name === STANDARD_VIEW) { this.applyLayout(standardLayout()); return; }
    const v = this.views().find(x => x.name === name);
    if (v) this.applyLayout(v);
  }

  /* prefill with the chosen view's name, so saving again updates it */
  startSaveView() {
    this.viewName.set(this.selectedView() === STANDARD_VIEW ? '' : this.selectedView());
    this.savingView.set(true);
  }

  canSaveView = computed(() => {
    const n = this.viewName().trim();
    return !!n && n.toLowerCase() !== STANDARD_VIEW.toLowerCase();
  });

  saveCurrentView() {
    if (!this.canSaveView()) return;
    const name = this.viewName().trim();
    const next: LookupView = { name, ...JSON.parse(JSON.stringify(this.currentLayout())) };
    const merged = [...this.views().filter(v => v.name !== name), next];
    this.views.set(merged);
    saveViews(merged);
    this.selectedView.set(name);
    this.savingView.set(false);
  }

  /* this browser's default: what a new visit opens on. '' = none (Standard is the built-in default) */
  defaultView = signal<string>((() => {
    const name = loadDefaultView();
    return name && loadViews().some(v => v.name === name) ? name : '';
  })());

  isDefault = (name: string) => name === STANDARD_VIEW ? !this.defaultView() : this.defaultView() === name;

  toggleDefault() {
    const name = this.selectedView();
    this.setDefault(this.isDefault(name) ? STANDARD_VIEW : name);
  }

  /* the View menu's default item; nothing to offer when Standard is already the default */
  defaultMenuLabel = computed(() => {
    const name = this.selectedView();
    if (!this.isDefault(name)) return 'Make this my default';
    return name === STANDARD_VIEW ? '' : 'Stop using as my default';
  });

  private setDefault(name: string) {
    const next = name === STANDARD_VIEW ? '' : name;
    this.defaultView.set(next);
    saveDefaultView(next);
  }

  deleteView(name: string) {
    this.confirm.confirm({
      header: 'Delete View',
      message: `Delete the view "${name}"?`,
      acceptLabel: 'Delete',
      accept: () => {
        const merged = this.views().filter(v => v.name !== name);
        this.views.set(merged);
        saveViews(merged);
        if (this.defaultView() === name) this.setDefault(STANDARD_VIEW);
        if (this.selectedView() === name) this.selectedView.set(STANDARD_VIEW);
      },
    });
  }

  // --- Customize filters dialog ---
  showAdapt = signal(false);
  draftKeys = signal<string[]>([]);
  adaptFilter = signal<string>('');

  openAdapt() {
    this.draftKeys.set([...this.filterKeys()]);
    this.adaptFilter.set('');
    this.showAdapt.set(true);
  }

  applyAdapt() {
    const keys = this.draftKeys();
    this.filterKeys.set(keys);
    /* show the bar, or the fields just added would be out of sight */
    if (keys.length) this.filtersHidden.set(false);
    /* a field taken out of the bar stops filtering */
    this.values.set(Object.fromEntries(Object.entries(this.values()).filter(([k]) => keys.includes(k))));
    this.showAdapt.set(false);
  }

  /* the x beside a field in the bar: same as unticking it in Add field */
  removeFilterField(key: string) {
    this.filterKeys.update(keys => keys.filter(k => k !== key));
    this.values.update(v => Object.fromEntries(Object.entries(v).filter(([k]) => k !== key)));
  }

  // --- Column picker ---
  showColPicker = signal(false);
  draftColKeys = signal<string[]>([]);
  colFilter = signal<string>('');

  openColPicker() {
    this.draftColKeys.set([...this.columnKeys()]);
    this.colFilter.set('');
    this.showColPicker.set(true);
  }

  applyColPicker() {
    const keys = this.draftColKeys();
    this.columnKeys.set(keys);
    /* a hidden column's header filter and sort would keep acting with nothing on screen to show it */
    this.table.columnFilters.update(f => Object.fromEntries(Object.entries(f).filter(([k]) => keys.includes(k))));
    if (this.table.sortField() && !keys.includes(this.table.sortField()!)) this.table.sortField.set(null);
    this.showColPicker.set(false);
  }

  // --- Filter bar values ---

  setValues(v: FilterValues) { this.values.set(v); }
  clearField(key: string) { this.setValues({ ...this.values(), [key]: [] }); }

  /* anything narrowing the rows: filter bar, heading filters or keyword search */
  isFiltering = computed(() =>
    this.activeChips().length > 0
    || Object.values(this.table.columnFilters()).some(v => Array.isArray(v) ? v.length : !!v)
    || !!this.table.globalFilter());

  clear() {
    this.values.set({});
    this.table.clearFilters();
  }
}
