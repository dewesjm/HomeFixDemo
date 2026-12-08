/* Pipe Welding (built as Advanced Search, still named that in code): the job table (role, keyword
   search, column filters, Release to Welding, History) plus Adapt filters with stacked conditions, a
   column picker and saved variants that keep filters and columns together. Every Job, Fabrication and
   step field can be a filter or a column. */
import { Component, ElementRef, computed, effect, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideSave, LucideX, LucideTrash2, LucideListFilter, LucideSearch,
  LucideFileSpreadsheet, LucideArrowUpRight, LucideCheck, LucideColumns3, LucideHistory, LucideStar, LucideChevronDown, LucideChevronUp
} from '@lucide/angular';

import { TableState, inArray } from '../../shared/table-state';
import { TablePagerComponent } from '../../shared/table-pager.component';
import { SortHeaderComponent } from '../../shared/sort-header.component';
import { OrderedPickListComponent } from '../../shared/ordered-pick-list.component';
import { BannerPillComponent } from '../../shared/banner-pill.component';
import { MenuButtonComponent } from '../../shared/menu-button.component';
import { ConfirmService } from '../../shared/confirm.service';
import { downloadCsv } from '../../shared/export-csv';
import { ConditionBarComponent } from '../../shared/condition-bar/condition-bar.component';
import { ColumnDrag } from '../../shared/column-drag';
import { bannerFor } from '../../data/banner';

import { JOBS } from '../../data/jobs';
import {
  SearchField, SearchRow, SearchLayout,
  searchFields, buildRow, isExtraKey, standardLayout,
  loadVariants, saveVariants, loadSearchState, loadTabSearchState, saveSearchState,
  loadDefaultVariant, saveDefaultVariant
} from './filter-schema';
import { applyFilters } from '../../shared/filter-engine';
import { SavedViewSearch } from '../../shared/saved-view-search';
import { allStepAnswerFields } from '../catalogs/field-choices';
import { WorkflowStore } from '../services/workflow-store.service';
import { JointSignoffService } from '../joint-service/joint-signoff.service';
import { activeStage } from '../routing-logic/current-routing';
import { DEFAULT_DEMO_PERSON } from '../../data/demo-people';
import { ViewerService } from '../access-logic/viewer.service';
import { type Role } from '../../data/roles';
import { formatDate } from '../../shared/date-format';
import { jointHistoryRoute, jointRoute } from '../joint-link-logic/joint-route';

const PAGE_SIZES = [10, 25, 50, 100];

@Component({
  selector: 'app-pipe-welding-page',
  standalone: true,
  imports: [OrderedPickListComponent, BannerPillComponent, MenuButtonComponent,
    CommonModule, FormsModule,
    TablePagerComponent, SortHeaderComponent, ConditionBarComponent,
    LucideSave, LucideX, LucideTrash2, LucideListFilter, LucideSearch,
    LucideFileSpreadsheet, LucideArrowUpRight, LucideCheck, LucideColumns3, LucideHistory, LucideStar, LucideChevronDown, LucideChevronUp
  ],
  templateUrl: './pipe-welding-page.component.html'
})
export class PipeWeldingPageComponent {
  private adaptDlg = viewChild<ElementRef<HTMLDialogElement>>('adaptDlg');

  banner = signal(bannerFor('pipe-welding'));
  readonly viewer = inject(ViewerService);
  private confirm = inject(ConfirmService);
  roleOptions = computed(() => this.viewer.roles().map(role => ({
    label: role === 'View' ? 'View All' : role,
    value: role,
  })));
  private defaultRole = this.viewer.defaultRole;

  fields = searchFields();
  private stepFields = new Map(allStepAnswerFields('pipe').map(f => [f.key, f]));

  /* column header filters: list columns get a multiselect, so they need the in-list predicate */
  table = new TableState<SearchRow>(
    ['xrefid', 'hull', 'drawing', 'joint', 'order', 'sequenceNumber'],
    Object.fromEntries(this.fields.filter(f => f.kind === 'list').map(f => [f.key, inArray]))
  );

  selectedRole = linkedSignal<{ person: ReturnType<ViewerService['person']>; roles: Role[]; actingStatusId?: string }, Role | null>({
    source: () => ({ person: this.viewer.person(), roles: this.viewer.roles(), actingStatusId: this.viewer.actingStatus()?.id }),
    computation: ({ person, roles, actingStatusId }, previous): Role | null => {
      const prior = previous?.value;
      if (person === previous?.source.person && actingStatusId === previous.source.actingStatusId && prior && roles.includes(prior)) return prior;
      return this.defaultRole();
    },
  });
  /* filter bar, columns, saved views (with a default per browser), Customize filters and the column picker;
     a view also keeps the role (Standard opens on the viewer's default role) */
  search = new SavedViewSearch<SearchField, SearchLayout>({
    table: this.table, fields: () => this.fields, standardLayout,
    loadViews: loadVariants, saveViews: saveVariants,
    loadDefault: loadDefaultVariant, saveDefault: saveDefaultVariant,
    confirm: this.confirm, adaptDialog: this.adaptDlg,
    ownLayout: () => ({ role: this.selectedRole() ?? '' }),
    onApply: (l, standard) => {
      this.setRole(standard ? null : l.role);
      this.selectedIds.set(new Set());
    },
  });
  colDrag = new ColumnDrag(this.search.columnKeys);

  constructor(private router: Router, private store: WorkflowStore, private jointSignoff: JointSignoffService) {
    /* this tab's state (refresh, back from a joint), else a new visit: the default view */
    const saved = loadTabSearchState();
    if (saved) {
      const savedViewer = saved.viewerId ?? DEFAULT_DEMO_PERSON.id;
      this.search.restore(saved, saved.variant, !!saved.filtersHidden);
      this.setRole(!this.viewer.actingStatus() && savedViewer === this.viewer.person().id ? saved.role : null);
      this.table.page.set(saved.page ?? 0);
    } else this.search.openDefault();
    /* a new visit starts with the filter bar hidden; page size carries over */
    const last = saved ?? loadSearchState();
    if (last) this.table.pageSize.set(PAGE_SIZES.includes(last.pageSize) ? last.pageSize : 10);

    effect(() => this.table.setRows(this.filtered()));
    effect(() => {
      this.viewer.person();
      this.selectedIds.set(new Set());
    });
    effect(() => saveSearchState({
      ...this.search.currentLayout(),
      variant: this.search.selectedView(),
      viewerId: this.viewer.person().id,
      filtersHidden: this.search.filtersHidden(),
      page: this.table.page(),
      pageSize: this.table.pageSize(),
    }));
  }

  // --- Rows ---

  /* fabrication / step fields only get worked out when a column, filter or sort uses them */
  private extraKeys = computed(() => [...new Set([
    ...this.search.columnKeys(), ...this.search.filterKeys(), this.table.sortField() ?? '',
  ])].filter(k => k && !!this.search.field(k) && isExtraKey(k)));

  /* every job as a row, before any filter: also what the list fields' choices come from */
  private allRows = computed<SearchRow[]>(() => {
    const extra = this.extraKeys();
    return JOBS.map(j => buildRow(j, this.store.workflowFor(j)(), extra, this.stepFields));
  });

  /* role droplist: jobs whose current step routes to that role (same as Pipe Welding) */
  private roleRows = computed<SearchRow[]>(() => {
    const role = this.selectedRole();
    if (!role || role === 'View') return this.viewer.canSearch() ? this.allRows() : [];
    return this.allRows().filter(r => {
      const current = activeStage(this.store.workflowFor(r)().stages);
      return (current?.role ?? '').split('|').includes(role);
    });
  });

  filtered = computed<SearchRow[]>(() => applyFilters(this.roleRows(), this.fields, this.search.values()));
  totalJobs = JOBS.length;

  /* choices for a list field: the values it actually has */
  private optionCache = computed(() => {
    const rows = this.allRows();
    const out = new Map<string, { label: string; value: string }[]>();
    for (const f of this.fields) {
      if (f.kind !== 'list' || !(f.key in (rows[0] ?? {}))) continue;
      out.set(f.key, [...new Set(rows.map(r => String(r[f.key] ?? '')).filter(Boolean))].sort()
        .map(v => ({ label: v, value: v })));
    }
    return out;
  });
  optionsFor(key: string) { return this.optionCache().get(key) ?? []; }
  optionsFn = (key: string) => this.optionsFor(key);

  /* anything narrowing the rows: filter bar, heading filters, keyword search or role */
  isFiltering = computed(() => this.search.isFiltering() || this.selectedRole() !== this.defaultRole());

  clear() {
    this.search.clear();
    this.selectedRole.set(this.defaultRole());
  }

  /* a role the viewer has, else their default */
  private setRole(role: string | null) {
    this.selectedRole.set(this.viewer.roles().find(option => option === role) ?? this.defaultRole());
  }

  onRoleChange(role: Role) {
    if (!this.viewer.roles().includes(role)) return;
    this.selectedRole.set(role);
    this.table.columnFilters.update(f => ({ ...f, currentRouting: [] }));
  }

  // --- Row selection + Release to Welding (same as Pipe Welding) ---
  selectedIds = signal<Set<string>>(new Set());

  allSelected(): boolean {
    const page = this.table.paged();
    return page.length > 0 && page.every(r => this.selectedIds().has(r.id));
  }

  toggleSelectAll() {
    const page = this.table.paged();
    const next = new Set(this.selectedIds());
    if (this.allSelected()) page.forEach(r => next.delete(r.id));
    else page.forEach(r => next.add(r.id));
    this.selectedIds.set(next);
  }

  toggleSelect(id: string) {
    const next = new Set(this.selectedIds());
    if (next.has(id)) next.delete(id); else next.add(id);
    this.selectedIds.set(next);
  }

  /* the button shows for anyone who can sign Fit-Up Release at all (Foreman, Developer, Administrators),
     whatever is selected; canReleaseSelected only enables it */
  readonly canRelease = computed(() => this.viewer.canSignType('pipe', 'fitup-release'));

  /* every selected joint is at Fit-Up Release, the role picked is its Persona (any role for Developer
     and Administrators) and the viewer may sign it */
  canReleaseSelected = computed(() => {
    const role = this.selectedRole();
    const ids = this.selectedIds();
    if (!role || ids.size === 0) return false;
    const anyRole = this.viewer.hasFullWorkflowAccess();
    return this.table.paged().filter(r => ids.has(r.id)).every(r => {
      const stage = activeStage(this.store.workflowFor(r)().stages);
      return stage?.id === 'fitup-release' && (anyRole || (stage.role ?? '').split('|').includes(role))
        && this.viewer.canSignRouting(stage, 'fitup-release');
    });
  });

  /* asks first, naming how many joints are released */
  releaseSelected() {
    if (!this.canReleaseSelected()) return;
    const count = this.selectedIds().size;
    this.confirm.confirm({
      header: 'Release to Welding',
      message: `Release ${count} ${count === 1 ? 'joint' : 'joints'} to welding?`,
      acceptLabel: 'Release',
      accept: () => this.releaseConfirmed(),
    });
  }

  private releaseConfirmed() {
    if (!this.canReleaseSelected()) return;
    const ids = this.selectedIds();
    for (const row of this.table.paged()) {
      const { id, hull, drawing, joint } = row;
      if (ids.has(id)) this.jointSignoff.releaseToWelding({ hull, drawing, joint });
    }
    this.selectedIds.set(new Set());
  }

  openDetails(row: SearchRow) { this.router.navigate(jointRoute(row)); }
  openHistory(row: SearchRow) { this.router.navigate(jointHistoryRoute(row)); }

  /* column header filter kind: list = multiselect, text = box; numbers and dates sort only */
  headerFilter(f: SearchField): 'text' | 'select' | 'none' {
    return f.kind === 'list' ? 'select' : f.kind === 'text' ? 'text' : 'none';
  }

  cellText(row: SearchRow, f: SearchField): string {
    const v = row[f.key];
    if (f.kind === 'date') return v ? formatDate(v) : '';
    /* a missing XREFID stays blank, as on every list */
    return v == null || v === '' ? (f.key === 'xrefid' ? '' : '-') : String(v);
  }

  exportCsv() {
    downloadCsv('pipe-welding', this.search.visibleColumns().map(f => ({
      header: f.label,
      value: (r: SearchRow) => f.kind === 'date' ? (r[f.key] ? formatDate(r[f.key]) : '') : String(r[f.key] ?? ''),
    })), this.table.sorted());
  }
}
