/* the routing properties a form condition can read as 'self.<key>' (signoff-forms-logic/condition-context.ts
   answers them); the last three are 'yes' or blank */

/* the routing's id */
export const ROUTING_ID_KEY = 'routingId';
/* an "Engineering override" clause */
export const ENGINEERING_OVERRIDE_KEY = 'engineeringEntry';
/* "Rejected phase has RT/UT" / "Rejected phase has NQC RT/UT" clauses: on a Repair, whether the phase
   whose NDT rejected the joint has that exact RT/UT routing (regular or NQC row) on this joint */
export const REJECTED_PHASE_UTRT_KEY = 'rejectedPhaseHasUtrt';
export const REJECTED_PHASE_NQC_UTRT_KEY = 'rejectedPhaseHasNqcUtrt';
/* these need the joint's other routings, so a step alone can't answer them */
export const NEEDS_OTHER_ROUTINGS = [REJECTED_PHASE_UTRT_KEY, REJECTED_PHASE_NQC_UTRT_KEY];
