/* What happened on a joint, in order: the signoffs (with the destination each one took) and the hand
   moves. The routing list is calculated from these plus the current settings
   (routing-logic/replay-routing.ts). See docs/ROUTING.md "How routing works". */
import type { SignoffAttribution } from './history';
import type { WorkflowStage } from './workflow-types';

/* the routing decisions a signoff made when it was signed; replaying it repeats them instead of
   deciding again under later rule edits */
export interface SignoffRoute {
  /* the Type signed a later step (Layer signed as Final Weld): that step's id, and whether the step
     itself had an earlier signoff (then it shows signed too) */
  asStep?: { id: string; hadSignoff: boolean };
  /* the signoff was rejected (its routing's Rejected when matched) */
  rejected?: boolean;
  /* a rejection whose reject target is the step itself: recorded, not signed, the joint stays there */
  staysOn?: boolean;
  /* the destination taken (a routing id, or a target such as repair, continue, engineering-hold,
     add-excavation-ndt, added:<definition>); '' = none */
  to: string;
  /* why an engineering-hold destination held the joint (the reject rule's wording) */
  holdReason?: string;
  /* an added:<definition> destination: the routing it inserted, as inserted */
  added?: WorkflowStage;
}

export interface SignoffEvent {
  kind: 'signoff';
  /* the step signed, as it stood just before signing: its values and Type */
  stage: WorkflowStage;
  /* its position on the joint then, for a step the settings no longer put on the joint */
  at: number;
  /* required steps before it, from where the routing was counted, still unsigned then (none when signed in
     order); any other unsigned required step before it was added by a settings change since */
  open?: string[];
  fabricationData: Record<string, string>;
  route: SignoffRoute;
  /* accepted deviations sent the joint to Engineering Hold */
  engineeringHold?: boolean;
  /* later steps the same signoff also signed (a Type's Also signs), with the Type each was signed as
     and the answers it took from the signoff (`inputs`, carriedInputs()) */
  also?: { stageId: string; type: string; inputs?: Record<string, string> }[];
  when: string;
  attribution?: SignoffAttribution;
  /* the signoff's History entry */
  historyWhen: string;
}

/* Fit-Up Release by a Foreman */
export interface ReleaseEvent {
  kind: 'release';
  stageId: string;
  open?: string[];
  when: string;
  attribution?: SignoffAttribution;
  historyWhen: string;
}

/* the routing set by hand: Admin > Routing Override, or Engineering's release of its holds (which
   also signs every unsigned Engineering Hold with the comments) */
export interface MoveEvent {
  kind: 'move';
  targetId: string;
  holdRelease?: { comments: string; when: string };
}

/* Correct on a signed step: the values changed */
export interface CorrectEvent {
  kind: 'correct';
  stageId: string;
  inputs: Record<string, string>;
  signoffInputs: Record<string, string>;
}

/* Engineering Override values typed on an unsigned welding step (kept without a signoff) */
export interface EngineeringEntryEvent {
  kind: 'engineering-entry';
  stageId: string;
  values: Record<string, string>;
}

export type RoutingEvent = SignoffEvent | ReleaseEvent | MoveEvent | CorrectEvent | EngineeringEntryEvent;
