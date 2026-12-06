/* Client-side sort/paginate/filter helper shared by every table screen.
   Sorting, global filter, column filters, paging. Each screen owns one instance,
   feeds it rows via setRows(), and reads paged()/total()/etc in its template.
   remote: a service filters and sorts (e.g. Procedure Lookup); this then only holds the search, filter
   and sort the screen sends, and setRows() gets the rows already filtered and sorted. */
import { computed, signal } from '@angular/core';

type SortOrder = 1 | -1;
/* a column filter is typed text, or the values picked in a multiselect */
type ColumnFilterValue = string | string[];
type FilterPredicate<T> = (rowValue: unknown, filterValue: ColumnFilterValue, row: T) => boolean;

const cell = (row: unknown, field: string) => (row as Record<string, unknown>)[field];

export class TableState<T> {
  private allRows = signal<T[]>([]);
  /* every row given to setRows(), before filtering */
  rows = this.allRows.asReadonly();
  page = signal(0);
  pageSize = signal(10);
  sortField = signal<string | null>(null);
  sortOrder = signal<SortOrder>(1);
  globalFilter = signal('');
  columnFilters = signal<Record<string, ColumnFilterValue>>({});

  constructor(
    private globalFilterFields: (keyof T & string)[] = [],
    private filterPredicates: Record<string, FilterPredicate<T>> = {},
    private remote = false
  ) {}

  setRows(rows: T[]) {
    this.allRows.set(rows);
    /* the current page has no rows left after filtering (e.g. its last row was deleted) */
    if (this.page() > 0 && this.page() * this.pageSize() >= this.total()) this.page.set(0);
  }

  toggleSort(field: string) {
    if (this.sortField() === field) this.sortOrder.update(o => (o === 1 ? -1 : 1));
    else {
      this.sortField.set(field);
      this.sortOrder.set(1);
    }
  }

  setColumnFilter(field: string, value: ColumnFilterValue) {
    this.columnFilters.update(f => ({ ...f, [field]: value }));
    this.page.set(0);
  }

  setGlobalFilter(value: string) {
    this.globalFilter.set(value);
    this.page.set(0);
  }

  clearFilters() {
    this.columnFilters.set({});
    this.globalFilter.set('');
    this.page.set(0);
  }

  private matchesGlobal = (row: T): boolean => {
    const q = this.globalFilter().trim().toLowerCase();
    if (!q) return true;
    return this.globalFilterFields.some(f => {
      const v = cell(row, f);
      if (Array.isArray(v)) return v.join(' ').toLowerCase().includes(q);
      return String(v ?? '').toLowerCase().includes(q);
    });
  };

  private matchesColumnFilters = (row: T): boolean => {
    const filters = this.columnFilters();
    return Object.entries(filters).every(([field, val]) => {
      if (val == null || val === '' || (Array.isArray(val) && val.length === 0)) return true;
      const predicate = this.filterPredicates[field];
      const rowValue = cell(row, field);
      if (predicate) return predicate(rowValue, val, row);
      return String(rowValue ?? '').toLowerCase().includes(String(val).toLowerCase());
    });
  };

  filtered = computed(() => this.remote ? this.allRows() : this.allRows().filter(r => this.matchesGlobal(r) && this.matchesColumnFilters(r)));
  /* any rows at all, before filtering: lets an empty table say "none yet" vs "none match" */
  hasRows = computed(() => this.allRows().length > 0);

  sorted = computed(() => {
    const field = this.sortField();
    const rows = this.filtered();
    if (!field || this.remote) return rows;
    const order = this.sortOrder();
    return [...rows].sort((a, b) => {
      const av = cell(a, field) as string | number | null | undefined;
      const bv = cell(b, field) as string | number | null | undefined;
      if (av == null && bv == null) return 0;
      if (av == null) return -1 * order;
      if (bv == null) return 1 * order;
      if (av < bv) return -1 * order;
      if (av > bv) return 1 * order;
      return 0;
    });
  });

  total = computed(() => this.sorted().length);
  pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  paged = computed(() => {
    const size = this.pageSize();
    const start = this.page() * size;
    return this.sorted().slice(start, start + size);
  });
  rangeStart = computed(() => (this.total() === 0 ? 0 : this.page() * this.pageSize() + 1));
  rangeEnd = computed(() => Math.min(this.total(), (this.page() + 1) * this.pageSize()));

  goToPage(p: number) {
    if (p >= 0 && p < this.pageCount()) this.page.set(p);
  }
  setPageSize(n: number) {
    this.pageSize.set(n);
    this.page.set(0);
  }
}

// --- reusable column filter predicates ---
export const inArray: FilterPredicate<unknown> = (rowValue, filterValue) => (filterValue as readonly unknown[]).includes(rowValue);
