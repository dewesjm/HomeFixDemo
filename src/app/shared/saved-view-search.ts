/* The saved-view search behind every advanced search page (Pipe Welding, Structural Welding, Non-Numbered
   Joints, Weld Planning Advanced Search, Procedure Lookup): the filter bar's fields and values, the result
   columns, saved views with a default per browser, the Customize filters dialog and the column picker.
   Each page owns one instance next to its TableState, as it does the table, and keeps its own rows, cells,
   Export and anything only it has (Pipe Welding's role). A view saves the layout: filter fields and values,
   columns, the table's header filters, keyword search and sort. */
import { Signal, WritableSignal, computed, effect, signal } from '@angular/core';
import type { ElementRef } from '@angular/core';

import type { TableState } from './table-state';
import type { ConfirmService } from './confirm.service';
import { FilterValues, MatchField, activeConditions, chipLabel } from './filter-engine';

/* the built-in view: the page's standard layout, always there, can't be saved over or deleted */
export const STANDARD_VIEW = 'Standard';

export interface SearchLayout {
  filterKeys: string[];   /* fields in the filter bar, in order */
  values: FilterValues;
  columnKeys: string[];   /* results columns, in order */
  columnFilters: Record<string, any>;   /* the filter boxes in the column headers */
  globalFilter: string;
  sortField: string | null;
  sortOrder: 1 | -1;
}

export type SavedView<L extends SearchLayout> = L & { name: string };

export interface SavedViewSearchOptions<F extends MatchField, L extends SearchLayout> {
  table: TableState<any>;
  /* every field a filter or column can use; a saved key no longer here drops out */
  fields: () => F[];
  standardLayout: () => L;
  loadViews: () => SavedView<L>[];
  saveViews: (views: SavedView<L>[]) => void;
  /* this browser's default view ('' = Standard); leave out where the page has no default */
  loadDefault?: () => string;
  saveDefault?: (name: string) => void;
  confirm: ConfirmService;
  /* the Customize filters <dialog>, opened and closed with showAdapt */
  adaptDialog: Signal<ElementRef<HTMLDialogElement> | undefined>;
  /* the page's own parts of a layout: added to what a view saves, and told when a layout is applied */
  ownLayout?: () => Omit<L, keyof SearchLayout>;
  onApply?: (layout: L, standard: boolean) => void;
}

export class SavedViewSearch<F extends MatchField, L extends SearchLayout = SearchLayout> {
  readonly STANDARD = STANDARD_VIEW;
  private fieldMap = computed(() => new Map(this.o.fields().map(f => [f.key, f])));
  field = (key: string) => this.fieldMap().get(key);

  filterKeys = signal<string[]>([]);
  values = signal<FilterValues>({});
  columnKeys = signal<string[]>([]);
  /* the view picked in the droplist */
  selectedView = signal<string>(STANDARD_VIEW);
  /* filter bar folded away (chips still show what's active); not part of a view */
  filtersHidden = signal(true);

  filterFields = computed(() => this.filterKeys().map(k => this.field(k)).filter((f): f is F => !!f));
  visibleColumns = computed(() => this.columnKeys().map(k => this.field(k)).filter((f): f is F => !!f));

  activeChips = computed(() => this.filterFields()
    .filter(f => activeConditions(f, this.values()[f.key]).length)
    .map(f => ({ key: f.key, label: chipLabel(f, this.values()[f.key]) })));

  constructor(private o: SavedViewSearchOptions<F, L>) {
    this.views = signal(o.loadViews());
    const name = o.loadDefault?.() ?? '';
    this.defaultView = signal(name && this.views().some(v => v.name === name) ? name : '');
    effect(() => {
      const open = this.showAdapt();
      const el = this.o.adaptDialog()?.nativeElement;
      if (!el) return;
      if (open && !el.open) el.showModal();
      if (!open && el.open) el.close();
    });
  }

  // --- Layout (what a view saves) ---

  currentLayout(): L {
    const t = this.o.table;
    return {
      ...(this.o.ownLayout?.() ?? {}),
      filterKeys: this.filterKeys(),
      values: this.values(),
      columnKeys: this.columnKeys(),
      columnFilters: t.columnFilters(),
      globalFilter: t.globalFilter(),
      sortField: t.sortField(),
      sortOrder: t.sortOrder(),
    } as L;
  }

  /* fields no longer defined drop out, with their values, header filters and sort */
  private applyLayout(l: L, standard = false) {
    const known = (keys: string[]) => (keys ?? []).filter(k => this.fieldMap().has(k));
    const filterKeys = known(l.filterKeys);
    const columnKeys = known(l.columnKeys);
    const t = this.o.table;
    this.filterKeys.set(filterKeys);
    this.values.set(Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(l.values ?? {})))
      .filter(([k]) => filterKeys.includes(k))) as FilterValues);
    this.columnKeys.set(columnKeys);
    t.columnFilters.set(Object.fromEntries(Object.entries(l.columnFilters ?? {}).filter(([k]) => columnKeys.includes(k))));
    t.globalFilter.set(l.globalFilter ?? '');
    t.sortField.set(l.sortField && columnKeys.includes(l.sortField) ? l.sortField : null);
    t.sortOrder.set(l.sortOrder ?? 1);
    t.page.set(0);
    this.o.onApply?.(l, standard);
  }

  /* the page as this tab left it (a refresh, or coming back) */
  restore(l: L, view: string, filtersHidden: boolean) {
    this.applyLayout(l);
    this.selectedView.set(view || STANDARD_VIEW);
    this.filtersHidden.set(filtersHidden);
  }

  /* a new visit: this browser's default view, else Standard */
  openDefault() { this.pickView(this.defaultView() || STANDARD_VIEW); }

  // --- Views ---
  views: WritableSignal<SavedView<L>[]>;
  viewName = signal<string>('');
  savingView = signal(false);

  pickView(name: string) {
    this.selectedView.set(name);
    if (name === STANDARD_VIEW) { this.applyLayout(this.o.standardLayout(), true); return; }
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
    const next = { name, ...JSON.parse(JSON.stringify(this.currentLayout())) } as SavedView<L>;
    this.setViews([...this.views().filter(v => v.name !== name), next]);
    this.selectedView.set(name);
    this.savingView.set(false);
  }

  deleteView(name: string) {
    this.o.confirm.confirm({
      header: 'Delete View',
      message: `Delete the view "${name}"?`,
      acceptLabel: 'Delete',
      accept: () => {
        this.setViews(this.views().filter(v => v.name !== name));
        if (this.defaultView() === name) this.setDefault(STANDARD_VIEW);
        if (this.selectedView() === name) this.selectedView.set(STANDARD_VIEW);
      },
    });
  }

  private setViews(views: SavedView<L>[]) {
    this.views.set(views);
    this.o.saveViews(views);
  }

  // --- Default view ---

  /* this browser's default: what a new visit opens on. '' = none (Standard is the built-in default) */
  defaultView: WritableSignal<string>;

  isDefault = (name: string) => name === STANDARD_VIEW ? !this.defaultView() : this.defaultView() === name;

  /* the star: makes the chosen view the default, or (already the default) goes back to Standard */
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
    this.o.saveDefault?.(next);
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
    const t = this.o.table;
    this.columnKeys.set(keys);
    /* a hidden column's header filter and sort would keep acting with nothing on screen to show it */
    t.columnFilters.update(f => Object.fromEntries(Object.entries(f).filter(([k]) => keys.includes(k))));
    if (t.sortField() && !keys.includes(t.sortField()!)) t.sortField.set(null);
    this.showColPicker.set(false);
  }

  // --- Filter bar values ---

  setValues(v: FilterValues) {
    this.values.set(v);
    this.o.table.page.set(0);
  }

  clearField(key: string) { this.setValues({ ...this.values(), [key]: [] }); }

  /* anything narrowing the rows: filter bar, heading filters or keyword search */
  isFiltering = computed(() =>
    this.activeChips().length > 0
    || Object.values(this.o.table.columnFilters()).some(v => Array.isArray(v) ? v.length : !!v)
    || !!this.o.table.globalFilter());

  clear() {
    this.values.set({});
    this.o.table.clearFilters();
  }
}
