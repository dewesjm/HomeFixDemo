/* per-job workflow state: signals, localStorage persistence (each joint's record, History, Fabrication,
   References and deviations; its routing is calculated from the record when it loads), and history stamping.
   Domain services (RoutingService, SignoffService, ReferenceService, FabricationDataService) build
   their mutations on top of this — it owns no domain logic of its own. */
import { STORAGE } from '../../data/storage-keys';
import { Injectable, WritableSignal, inject, isDevMode, signal } from '@angular/core';
import { SyncService } from '../../shared/sync-status/sync.service';
import { JOBS, Job } from '../../data/jobs';
import { STRUCTURAL_JOINTS } from '../../data/structural-joints';
import { findJointById } from '../joint-link-logic/joint-route';
import { stampWho } from '../../data/people';
import { JobWorkflow } from '../model/workflow-types';
import { HistoryEntry } from '../model/history';
import { seededWorkflow } from '../../data/seeded-workflow';
import { newWorkflow } from '../routing-logic/build-stages';
import { calculateRouting } from '../routing-logic/calculate-routing';
import { loadedRouting } from '../routing-logic/replay-routing';
import { fabricationSnapshot } from '../fabrication-logic/fabrication-fields';
import { currentRoutingLabel } from '../routing-logic/current-routing';
import { checkRecord } from '../routing-logic/replay-check';

const LS_KEY = STORAGE.workflows;

/* a joint's workflow key: type + id (the type says which joint set the saved workflow belongs to) */
const workflowKey = (job: Pick<Job, 'jointType' | 'id'>) => `${job.jointType}|${job.id}`;

/* what is saved for a joint: what happened (the record, History, Fabrication, References, deviations), not the
   routing calculated from it */
type SavedWorkflow = Omit<JobWorkflow, 'stages' | 'refitNumber' | 'repairNumber'>;
function saved(wf: JobWorkflow | SavedWorkflow): SavedWorkflow {
  const { stages: _s, refitNumber: _f, repairNumber: _r, ...rest } = wf as JobWorkflow;
  return rest;
}

/* a saved joint with its routing, Repair # and Refit # calculated from its record and the current settings;
   the job carries Repair # and Refit # too (job records aren't saved) */
function fromSaved(job: Job, wf: SavedWorkflow): JobWorkflow {
  const r = loadedRouting(job, wf);
  if (r.refitNumber !== '00') job.refitNumber = r.refitNumber;
  if (r.repairNumber !== '00') job.repairNumber = r.repairNumber;
  return { ...wf, stages: r.stages, refitNumber: r.refitNumber, repairNumber: r.repairNumber };
}
const isCalculated = (wf: JobWorkflow | SavedWorkflow): wf is JobWorkflow => 'stages' in wf;

/* the workflow with its routing recalculated from the current settings; the same object when nothing changed */
function withCalculatedRouting(job: Job, wf: JobWorkflow): JobWorkflow {
  const stages = calculateRouting(job, wf);
  return stages === wf.stages ? wf : { ...wf, stages };
}

@Injectable({ providedIn: 'root' })
export class WorkflowStore {
  private sync = inject(SyncService);
  private store = new Map<string, WritableSignal<JobWorkflow>>();

  /* saved joints; those whose joint isn't in the joint lists (tests' own) are calculated when first asked for */
  private persisted: Record<string, JobWorkflow | SavedWorkflow> = this.load();
  /* the workflow object each signal started with; a signal whose value differs has been edited */
  private baseline = new Map<string, JobWorkflow>();
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  /* per job (by workflow key): what is saved instead of the live workflow. The joint page sets one so unsigned edits stay
     in memory only and a reload drops them; nothing typed is saved until it is signed. */
  private saveFilters = new Map<string, (wf: JobWorkflow) => JobWorkflow>();

  constructor() {
    /* a save may still be pending when the tab is hidden or closed */
    window.addEventListener('pagehide', () => this.flushPersist());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flushPersist(); });
  }

  /* reactive workflow for a job: a saved one (its routing calculated on load), else a seeded or new one */
  workflowFor(job: Job): WritableSignal<JobWorkflow> {
    const key = workflowKey(job);
    let sig = this.store.get(key);
    if (!sig) {
      const kept = this.persisted[key];
      sig = signal(kept ? (isCalculated(kept) ? kept : fromSaved(job, kept))
        : withCalculatedRouting(job, job._fresh ? newWorkflow(job) : seededWorkflow(job)));
      /* a seeded Repair's Repair #, copied onto the job like a saved workflow's is on load */
      if (!this.persisted[key] && sig().repairNumber) job.repairNumber = sig().repairNumber!;
      this.store.set(key, sig);
      this.baseline.set(key, sig());
    }
    return sig;
  }

  /* the joint's routing recalculated from the current settings (calculateRouting), for when the joint is
     opened: settings may have changed since its workflow was loaded. Saved only when something changed. */
  refreshRouting(job: Job) {
    const sig = this.workflowFor(job);
    const next = withCalculatedRouting(job, sig());
    if (next === sig()) return;
    sig.set(next);
    this.persist();
  }

  /* all known workflows, persisted + live */
  allWorkflows(): JobWorkflow[] {
    const merged = new Map<string, JobWorkflow>();
    for (const [id, wf] of Object.entries(this.persisted)) if (isCalculated(wf)) merged.set(id, wf);
    for (const [id, sig] of this.store) merged.set(id, sig());   // live overrides persisted
    return [...merged.values()];
  }

  /* every joint's workflow (pipe and structural), seeded ones included, not just the ones opened or saved so far */
  everyWorkflow(): JobWorkflow[] {
    for (const job of [...JOBS, ...STRUCTURAL_JOINTS]) this.workflowFor(job);
    return this.allWorkflows();
  }

  /* set (or clear, with null) what is saved for a job in place of its live workflow; see saveFilters */
  setSaveFilter(job: Job, filter: ((wf: JobWorkflow) => JobWorkflow) | null) {
    if (filter) this.saveFilters.set(workflowKey(job), filter);
    else this.saveFilters.delete(workflowKey(job));
  }

  /* apply a mutation to a job's workflow signal and schedule a save */
  update(job: Job, mutator: (wf: JobWorkflow) => JobWorkflow) {
    const sig = this.workflowFor(job);
    const prev = sig();
    sig.update(mutator);
    if (isDevMode()) checkRecord(job, prev, sig());
    this.persist();
  }

  /* build the next workflow state with a history entry appended; callers pass the result to update()'s mutator */
  /* `routing` overrides the routing recorded, for a second entry of the same action */
  withHistory(prev: JobWorkflow, next: JobWorkflow, e: Omit<HistoryEntry, 'when' | 'routing'>, routing = currentRoutingLabel(prev.stages)): JobWorkflow {
    const entry: HistoryEntry = {
      ...e,
      ...stampWho(e.who),
      ...(e.whoId ? { whoId: e.whoId } : {}),
      when: new Date().toISOString(),
      /* the routing active when this action happened, not what it moved to afterward
         (e.g. a stage's own "Signed off" entry records that stage, not the next one) */
      routing,
      /* sign-offs also capture fabrication data as it stood at that moment, not just the stage's own fields */
      fabInputs: e.section === 'Sign-off' ? fabricationSnapshot(next.fabricationData, findJointById(next.jointType, next.jobId)?.hull ?? '') : e.fabInputs
    };
    return { ...next, history: [...prev.history, entry] };
  }

  /* debounced; writes only edited workflows (saving all of them per field edit made WTN take seconds) */
  private persist() {
    this.sync.markDirty();   // a local change is now waiting to sync to a backend
    if (this.persistTimer === null) this.persistTimer = setTimeout(() => this.flushPersist(), 250);
  }

  private flushPersist() {
    if (this.persistTimer !== null) { clearTimeout(this.persistTimer); this.persistTimer = null; }
    const out: Record<string, SavedWorkflow> = Object.fromEntries(Object.entries(this.persisted).map(([id, wf]) => [id, saved(wf)]));
    for (const [id, sig] of this.store) {
      if (sig() === this.baseline.get(id)) continue;
      const filter = this.saveFilters.get(id);
      out[id] = saved(filter ? filter(sig()) : sig());
    }
    try { localStorage.setItem(LS_KEY, JSON.stringify(out)); } catch { /* ignore */ }
  }

  private load(): Record<string, JobWorkflow | SavedWorkflow> {
    try {
      const raw = localStorage.getItem(LS_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, SavedWorkflow>) : {};
      return Object.fromEntries(Object.entries(parsed).map(([id, wf]) => {
        const job = findJointById(wf.jointType, wf.jobId);
        return [id, job ? fromSaved(job, wf) : wf];
      }));
    } catch {
      return {};
    }
  }
}
