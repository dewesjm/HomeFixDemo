/* a joint's workflow: its steps and what's recorded on them. History is history.ts, deviations
   deviation.ts, Routing Settings rows stage-template.ts; the persona list is data/roles.ts */
import type { HistoryEntry } from './history';
import type { Deviation } from './deviation';
import type { RoutingEvent } from './routing-record';
import type { JointType } from '../../data/jobs';
import type { StageTemplate, StageOption } from './stage-template';
import type { AttributeStageRules } from '../attribute-codes-logic/exception-effects';

/* how a signoff ended: rejected when its routing's Rejected when matched (routing-logic/rejection.ts),
   accepted otherwise */
export type StageOutcome = 'accepted' | 'rejected';

export interface WorkflowStage {
  /* the joint's type: which joint type's settings tables (Routing Settings, Signoff Types, Signoff Type
     to Routing, Signoff Type Forms) the stage reads */
  jointType: JointType;
  attribution?: import('./history').SignoffAttribution;
  /* what Admin > Attribute Code Exceptions left on this routing for the joint (accessible rules, minimum RT) */
  attributeRules?: AttributeStageRules;
  /* Inserted routing context (what happened: source, sequence, continue at, rejecting inspection), and the
     definition its rules are read from: the current one while unsigned (calculateRouting), as signed after. */
  insertion?: {
    definition: StageTemplate;
    sequence: number;
    sourceId: string;
    continueAt: string;
    originStageId?: string;
    originPhase?: string;
    originInspectionType?: string;
    parentRepairId?: string;
  };
  id: string;
  label: string;
  displayName?: string;  /* override label shown on routing table */
  required: boolean;
  inputs: Record<string, string>; /* recorded values, keyed by catalog field key */
  /* Values recorded by fields stored with the signoff, including Comments. */
  signoffInputs: Record<string, string>;
  // --- per-stage sign-off ---
  outcome: StageOutcome | null;   /* set when signed; null while unsigned */
  rejectToStage: string;          /* stage id to route back to on reject (empty = no routing) */
  signoffType: string;            /* the Type picked at signoff (a typeOptions value), 'standard' when the step has none */
  inspectionType: string;         /* admin-managed sub-type (e.g. MT/PT on NDT MT/PT stage) */
  typeOptions?: StageOption[];    /* admin-managed options for this stage */
  signed: boolean;
  signedAt: string | null;        /* ISO string, set when signed */
  role: string;                   /* role this stage routes to (e.g. 'Fitting', 'Welding') */
  /* the current routing was set to this stage (a route-back, or Admin > Routing Override): the joint
     proceeds from here, and unsigned stages before it no longer hold it. At most one stage has it. */
  routingFrom?: boolean;
  /* Count of this routing's own rule returning it to itself. */
  repeats?: number;
  /* EWACC sent no GWP/WTN/filler/PH/IP for this welding step, so they're typed in by hand
     (engineering override, ENGINEERING_ENTRY_KEYS). Set by WeldAssignmentService. */
  engineeringEntry?: boolean;
  /* what EWACC sent for this step when the joint page last opened it (WeldAssignmentService); its
     Prepopulated from EWACC rules read it */
  ewacc?: EwaccAssignment;
}

/* what EWACC sends for one welding step (ewacc-service/): its assignment number, and each field's
   values, one or a few the person picks from */
export interface EwaccAssignment {
  ewaccNumber: string;
  values: Record<string, string[]>;
}

export interface Reference {
  id: string;
  name: string;           /* filename, files not actually uploaded here */
  addedBy: string;
  addedAt: string;        /* ISO string */
  /* where it was added: a routing's signoff form or the Correct window for a routing; unset when added
     through the Joint Record Edits service */
  source?: ReferenceSource;
}

export interface ReferenceSource {
  kind: 'signoff' | 'correction';
  routing: string;        /* the routing's label */
}

export interface JobWorkflow {
  jointType: JointType;   /* which joint set jobId belongs to */
  jobId: string;
  technician: string;
  stages: WorkflowStage[];   /* calculated from the record and the current settings (replay-routing.ts) */
  references: Reference[];
  history: HistoryEntry[];
  fabricationData: Record<string, string>; /* cross-stage fields (Welding fabrication section) */
  /* Refit # (Cuts) and Repair # (Repair rounds added), counted from the record when the joint loads and
     after Deprogress, set by a signoff that adds one; not saved. WorkflowStore copies them onto the job. */
  refitNumber?: string;
  repairNumber?: string;
  deviations?: Deviation[];  /* accepted at sign-off */
  /* what happened, in order (routing-record.ts): the signoffs and hand moves `stages` is calculated from.
     Saved; `stages` is not (WorkflowStore). */
  record?: RoutingEvent[];
}
