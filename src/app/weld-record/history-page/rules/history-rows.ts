/* A joint's History as table rows (History screen, Records Review), and which rows offer
   Deprogress and Correct */
import { JOINT_TYPE_LABELS, Job, JointType } from '../../../data/jobs';
import { HistoryEntry, SignoffInput } from '../../model/history';
import { JobWorkflow } from '../../model/workflow-types';
import { fabricationChanges } from '../../fabrication-logic/fabrication-fields';
import { personById } from '../../../data/people';
import { isInactiveFormField } from '../../catalogs/field-catalog';
import { lastSignoff } from '../../routing-logic/routing-record';

/* one History entry with its joint's identifiers; sign-offs carry inputs (every editable field and its value at that moment) */
export interface HistoryRow extends HistoryEntry {
  key: string;
  /* the joint's type, for finding and opening it, and its shown name (Pipe, Structural) */
  jointType: JointType;
  jointTypeLabel: string;
  /* the joint's internal key, for opening it and deep links; never shown */
  jobId: string;
  /* the joint's XREFID as shown; blank when the source system has none */
  xrefid: string;
  hull: string;
  drawing: string;
  joint: string;
  order: string;
  /* the person's PERNR (from the directory, it doesn't change), and their department at the time
     (the directory's current one for entries saved before departments were recorded) */
  whoPernr: string;
  whoDepartment: string;
  /* searchable text of the sign-off's field values */
  inputsText: string;
  /* sign-offs only: the Fabrication fields that changed since the joint's previous sign-off */
  fabChanges?: { label: string; from: string; to: string }[];
}

/* the entry without the values of fields made Inactive in Admin > Signoff Form Fields (they stay
   saved on the joint, just not shown) */
function withoutInactiveValues(e: HistoryEntry): HistoryEntry {
  const shown = (key?: string) => !key || !isInactiveFormField(key);
  return {
    ...e,
    ...(e.inputs ? { inputs: e.inputs.filter(i => shown(i.key)) } : {}),
    ...(e.changes ? { changes: e.changes.filter(c => shown(c.key)) } : {}),
  };
}

/* the joint's History newest-first; per-field edits (Stages, Fabrication) are left out, since
   History records what was input at each sign-off, and each sign-off lists the Fabrication changes since the last one */
export function historyRows(wf: JobWorkflow, job: Job | undefined): HistoryRow[] {
  const fabChanges = fabricationChangesBySignoff(wf.history, job?.hull ?? '');
  return wf.history
    .filter(e => e.section !== 'Stages' && e.section !== 'Fabrication')
    .map(entry => ({ entry, e: withoutInactiveValues(entry) }))
    .map(({ entry, e }) => ({
      ...e,
      fabChanges: fabChanges.get(entry),
      key: `${wf.jointType}|${wf.jobId}|${e.when}|${e.action}`,
      jointType: wf.jointType,
      jointTypeLabel: JOINT_TYPE_LABELS[wf.jointType] ?? '',
      jobId: wf.jobId,
      xrefid: job?.xrefid ?? '',
      hull: job?.hull ?? `#${wf.jobId}`,
      drawing: job?.drawing ?? '',
      joint: job?.joint ?? '',
      order: job?.order ?? '',
      whoPernr: personById(e.whoId)?.pern ?? '',
      whoDepartment: e.whoDepartment ?? personById(e.whoId)?.department ?? '',
      inputsText: [...(e.inputs ?? []), ...(e.fabInputs ?? [])].map(i => `${i.label} ${i.value}`).join(' '),
    }))
    .sort((a, b) => b.when.localeCompare(a.when));
}

/* each sign-off's Fabrication changes, compared with the snapshot at the sign-off before it (the
   first one against blank). A Refit or Routing entry's snapshot is the data it blanked, so the
   comparison after it starts from blank again. */
function fabricationChangesBySignoff(history: HistoryEntry[], hull: string): Map<HistoryEntry, { label: string; from: string; to: string }[]> {
  const out = new Map<HistoryEntry, { label: string; from: string; to: string }[]>();
  let before: SignoffInput[] = [];
  for (const e of [...history].sort((a, b) => a.when.localeCompare(b.when))) {
    if (!e.fabInputs) continue;
    if (e.section !== 'Sign-off') { before = []; continue; }
    const changes = fabricationChanges(before, e.fabInputs, hull);
    if (changes.length) out.set(e, changes);
    before = e.fabInputs;
  }
  return out;
}

/* whether a History row has anything under it to expand: its recorded fields or a Fabrication snapshot */
export function historyRowHasDetail(r: HistoryRow): boolean {
  return !!(r.inputs?.length || r.fabInputs?.length);
}

/* Deprogress is only offered on the sign-off it would undo: the joint's last recorded signoff (or Fit-Up
   Release), unless the routing was set by hand since (routing-logic/routing-record.ts lastSignoff). */
export function deprogressableKey(wf: JobWorkflow, rows: HistoryRow[]): string | undefined {
  const last = lastSignoff(wf.record);
  if (!last) return undefined;
  return rows.find(r => r.when === last.historyWhen && (r.section === 'Sign-off' || r.section === 'Release'))?.key;
}

/* Correct is offered on a stage's current sign-off: the latest Sign-off entry for that stage, as
   long as it isn't itself a deprogress and the stage is still signed. Unlike Deprogress, Correct
   can fix an earlier stage after later ones have been signed. */
export function correctableKeys(wf: JobWorkflow, rows: HistoryRow[]): string[] {
  const latest = new Map<string, HistoryRow>();
  for (const r of rows) {
    if (r.section !== 'Sign-off' || !r.stageId) continue;
    const cur = latest.get(r.stageId);
    if (!cur || r.when.localeCompare(cur.when) >= 0) latest.set(r.stageId, r);
  }
  return [...latest.entries()]
    .filter(([stageId, r]) => !/deprogressed/i.test(r.action) && wf.stages.find(s => s.id === stageId)?.signed)
    .map(([, r]) => r.key);
}
