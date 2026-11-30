/* Procedure Lookup's layouts: what a saved view holds (filter bar fields and conditions, columns, column
   filters, search text, sort), the Standard view, and the page as it was left. Same model as Structural
   (weld-record/structural-welding-page/rules/structural-search-schema.ts). */
import { STORAGE } from '../../../../data/storage-keys';
import type { FilterValues } from '../../../../shared/filter-engine';

export interface LookupLayout {
  filterKeys: string[];   /* fields in the filter bar, in order */
  values: FilterValues;
  columnKeys: string[];   /* results columns, in order */
  columnFilters: Record<string, any>;   /* the filter boxes in the column headers */
  globalFilter: string;
  sortField: string | null;
  sortOrder: 1 | -1;
}

export interface LookupView extends LookupLayout { name: string }

/* "Standard": the columns Procedure Lookup always had */
export const STANDARD_VIEW = 'Standard';
export const STANDARD_COLUMNS = [
  'gwp', 'wtn', 'revision', 'effectiveDate', 'title', 'status', 'weldProcess', 'processType',
  'baseMetal1Type', 'baseMetal2Type', 'fillerMetalTypes',
];
export function standardLayout(): LookupLayout {
  return { filterKeys: [], values: {}, columnKeys: [...STANDARD_COLUMNS], columnFilters: {}, globalFilter: '', sortField: null, sortOrder: 1 };
}

/* the columns a phone shows; a row opens the whole procedure */
export const PHONE_COLUMNS = ['gwp', 'wtn', 'title', 'status'];

function read<T>(store: Storage, key: string): T | null {
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch { return null; }
}
function write(store: Storage, key: string, value: unknown) {
  try { store.setItem(key, JSON.stringify(value)); } catch { /* */ }
}

export const loadViews = () => read<LookupView[]>(localStorage, STORAGE.procedureLookupViews) ?? [];
export const saveViews = (views: LookupView[]) => write(localStorage, STORAGE.procedureLookupViews, views);

/* the page as it was left, per tab (a refresh or coming back keeps it) */
export interface SavedLookupState extends LookupLayout { view: string; filtersHidden: boolean }
export const loadLookupState = () => read<SavedLookupState>(sessionStorage, STORAGE.procedureLookupState);
export const saveLookupState = (s: SavedLookupState) => write(sessionStorage, STORAGE.procedureLookupState, s);

/* this browser's default view ('' = Standard) */
export function loadDefaultView(): string {
  try { return localStorage.getItem(STORAGE.procedureLookupDefault) ?? ''; } catch { return ''; }
}
export function saveDefaultView(name: string) {
  try {
    if (name) localStorage.setItem(STORAGE.procedureLookupDefault, name);
    else localStorage.removeItem(STORAGE.procedureLookupDefault);
  } catch { /* */ }
}
