import { ViewerService } from '../access-logic/viewer.service';
/* work history screen, activity log across jobs */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideX, LucideSearch, LucideBriefcase, LucideFileSpreadsheet, LucideListFilter, LucideHistory, LucideArrowLeft, LucideChevronsUpDown, LucideChevronsDownUp } from '@lucide/angular';

import { TablePagerComponent } from '../../shared/table-pager.component';
import { PersonSearchInputComponent } from '../../shared/person-search-input.component';

import { JOBS } from '../../data/jobs';
import { STRUCTURAL_JOINTS } from '../../data/structural-joints';
import { DetailsJointType, SEARCH_PAGE, findJointByAnyId, findJointByRoute } from '../joint-link-logic/joint-route';
import { JointRoutingWritesService } from '../joint-service/joint-routing-writes.service';
import { WorkflowStore } from '../services/workflow-store.service';
import { HistoryRow, historyRows } from './rules/history-rows';
import { downloadCsv } from '../../shared/export-csv';
import { PEOPLE, Person, fullName } from '../../data/people';
import { formatDateTime } from '../../shared/date-format';
import { HistoryTableComponent } from './history-table.component';
import { HistoryTableState } from './history-table-state';

@Component({
  selector: 'app-history-page',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    TablePagerComponent, PersonSearchInputComponent, HistoryTableComponent,
    LucideX, LucideSearch, LucideBriefcase, LucideFileSpreadsheet, LucideListFilter, LucideHistory, LucideArrowLeft,
    LucideChevronsUpDown, LucideChevronsDownUp
  ],
  templateUrl: './history-page.component.html'
})
export class HistoryPageComponent {
  readonly viewer = inject(ViewerService);
  readonly jointHistory = signal<string | null>(null);
  /* one joint's History needs the Joint History permission for that joint's type */
  readonly canView = computed(() => this.jointHistory() !== null ? this.viewer.canViewJointHistory(findJointByAnyId(this.jointHistory()!)?.jointType) : this.viewer.canViewHistoryPage());
  private store = inject(WorkflowStore);
  private routingWrites = inject(JointRoutingWritesService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  /* one joint's History goes back to its type's search page */
  back() {
    const id = this.jointHistory();
    const joint = id !== null ? findJointByAnyId(id) : undefined;
    this.router.navigate([joint ? SEARCH_PAGE[joint.jointType] : '/pipe-welding']);
  }

  /* person filter: the chosen person (search assist itself is app-person-search-input) */
  person = signal<Person | null>(null);
  /* job filter: matches XREFID, drawing, joint or order (and the internal key a search page's History link passes) */
  jobQuery = signal<string>('');
  /* dedicated Hull / Drawing / Joint searches, for joints with no XREFID; each matches part of its own field */
  hullQuery = signal<string>('');
  drawingQuery = signal<string>('');
  jointQuery = signal<string>('');

  table = new HistoryTableState();

  constructor() {
    /* one joint's History: /history/jobs|structural/<hull>/<drawing>/<joint> (an unknown joint lists nothing) */
    const path = this.route.snapshot.paramMap;
    if (path.has('hull')) {
      const type = (this.route.snapshot.data['jointType'] ?? 'pipe') as DetailsJointType;
      this.jointHistory.set(findJointByRoute(path.get('hull'), path.get('drawing'), path.get('joint'), type)?.id ?? '');
    }
    /* seed filters from url for deep links (person by name or identifier) */
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(pm => {
      this.jobQuery.set(this.jointHistory() ?? pm.get('job') ?? '');
      this.hullQuery.set(pm.get('hull') ?? '');
      this.drawingQuery.set(pm.get('drawing') ?? '');
      this.jointQuery.set(pm.get('joint') ?? '');
      const p = pm.get('person');
      this.person.set(p ? PEOPLE.find(x => x.id === p || fullName(x) === p) ?? null : null);
      this.table.setGlobalFilter(pm.get('q') ?? '');
    });
    effect(() => this.table.setRows(this.preFiltered()));
  }

  choosePerson(p: Person) {
    this.person.set(p);
    this.saveFiltersToUrl();
  }

  clearPerson() {
    this.person.set(null);
    this.saveFiltersToUrl();
  }

  setJobQuery(value: string) {
    this.jobQuery.set(value);
    this.saveFiltersToUrl();
  }

  readonly fieldSearches = [
    { field: 'hull', label: 'Hull', value: this.hullQuery },
    { field: 'drawing', label: 'Drawing', value: this.drawingQuery },
    { field: 'joint', label: 'Joint', value: this.jointQuery },
  ] as const;

  setFieldQuery(field: 'hull' | 'drawing' | 'joint', value: string) {
    ({ hull: this.hullQuery, drawing: this.drawingQuery, joint: this.jointQuery })[field].set(value);
    this.saveFiltersToUrl();
  }

  setHistoryQuery(value: string) {
    this.table.setGlobalFilter(value);
    this.saveFiltersToUrl();
  }

  private saveFiltersToUrl() {
    this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: {
      job: this.jointHistory() === null && this.jobQuery() || null,
      hull: this.hullQuery() || null,
      drawing: this.drawingQuery() || null,
      joint: this.jointQuery() || null,
      person: this.person()?.id ?? null,
      q: this.table.globalFilter() || null,
    } });
  }

  /* scope label for the header */
  scopeLabel = computed(() => {
    const parts: string[] = [];
    const p = this.person();
    if (p) parts.push(`by ${fullName(p)}`);
    const jq = this.jobQuery().trim();
    if (jq) {
      const exact = [...JOBS, ...STRUCTURAL_JOINTS].find(j => j.id.toLowerCase() === jq.toLowerCase());
      /* a joint with no XREFID is named by hull, drawing and joint */
      parts.push(!exact ? `matching "${jq}"` : exact.xrefid ? `XREFID ${exact.xrefid}` : `${exact.hull} · ${exact.drawing} · ${exact.joint}`);
    }
    for (const [label, q] of [['hull', this.hullQuery()], ['drawing', this.drawingQuery()], ['joint', this.jointQuery()]]) {
      if (q.trim()) parts.push(`${label} "${q.trim()}"`);
    }
    return parts.length ? parts.join(' · ') : '(all people)';
  });

  /* every joint's history (pipe and structural) flattened newest-first */
  private allActivity = computed<HistoryRow[]>(() =>
    this.store.everyWorkflow()
      .flatMap(wf => historyRows(wf, findJointByAnyId(wf.jobId)))
      .sort((a, b) => b.when.localeCompare(a.when)));

  /* person + job (and Hull / Drawing / Joint) pre-filters, applied before TableState's own sort/search/column filters */
  private preFiltered = computed<HistoryRow[]>(() => {
    const p = this.person();
    const jq = this.jobQuery().trim().toLowerCase();
    const hq = this.hullQuery().trim().toLowerCase();
    const dq = this.drawingQuery().trim().toLowerCase();
    const nq = this.jointQuery().trim().toLowerCase();
    if (!this.canView()) return [];
    const jointHistory = this.jointHistory();
    return this.allActivity().filter(r =>
      (jointHistory === null || r.jobId === jointHistory) &&
      (jointHistory !== null || !jq || [r.jobId, r.xrefid, r.drawing, r.joint, r.order].some(v => v.toLowerCase().includes(jq))) &&
      (jointHistory !== null || ((!hq || r.hull.toLowerCase().includes(hq)) &&
        (!dq || r.drawing.toLowerCase().includes(dq)) && (!nq || r.joint.toLowerCase().includes(nq)))) &&
      (!p || r.whoId === p.id || r.who === fullName(p))
    );
  });

  /* undo a job's most recent sign-off */
  deprogress(row: HistoryRow, reason: string) {
    const job = findJointByAnyId(row.jobId);
    if (job) this.routingWrites.deprogress(job, reason);
  }

  clear() {
    this.person.set(null);
    this.jobQuery.set(this.jointHistory() ?? '');
    this.hullQuery.set('');
    this.drawingQuery.set('');
    this.jointQuery.set('');
    this.table.clearFilters();
    this.saveFiltersToUrl();
  }

  /* export filtered rows to csv; a sign-off becomes one line per field it recorded */
  exportCsv() {
    const p = this.person();
    const name = p ? `history-${fullName(p).replace(/[^a-z0-9]+/gi, '-')}` : 'history-all';
    type Line = { row: HistoryRow; field: string; value: string };
    const lines: Line[] = this.table.sorted().flatMap(r =>
      r.inputs?.length
        ? r.inputs.map(i => ({ row: r, field: i.label, value: i.value }))
        : [{ row: r, field: '', value: r.to ?? '' }]);
    downloadCsv(name, [
      { header: 'When',       value: (l: Line) => formatDateTime(l.row.when) },
      { header: 'Name',       value: (l: Line) => l.row.who },
      { header: 'On behalf of', value: (l: Line) => l.row.attribution?.foremanName ?? '' },
      { header: 'PERNR',      value: (l: Line) => l.row.whoPernr },
      { header: 'Department', value: (l: Line) => l.row.whoDepartment },
      { header: 'Identifier', value: (l: Line) => l.row.whoId ?? '' },
      { header: 'Title',      value: (l: Line) => l.row.whoTitle ?? '' },
      { header: 'Action',     value: (l: Line) => l.row.action },
      { header: 'Field',      value: (l: Line) => l.field },
      { header: 'Value',      value: (l: Line) => l.value },
      { header: 'Routing',    value: (l: Line) => l.row.routing },
      { header: 'XREFID',     value: (l: Line) => l.row.xrefid },
      { header: 'Hull',       value: (l: Line) => l.row.hull },
      { header: 'Drawing',    value: (l: Line) => l.row.drawing },
      { header: 'Joint',      value: (l: Line) => l.row.joint },
      { header: 'Order',      value: (l: Line) => l.row.order }
    ], lines);
  }
}
