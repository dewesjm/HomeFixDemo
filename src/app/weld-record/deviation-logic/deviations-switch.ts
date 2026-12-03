/* Deviations are switched off: an out-of-spec value can't be accepted at Signoff, so nothing new puts
   a joint on Engineering Hold that way. Out-of-range values are field Checks instead (Admin > Signoff
   Type Forms), and a failed Qualification Check locks the form (qual-check-lock.ts). The deviation
   code (deviations.ts, the Accept Deviations dialog, DeviationService) is kept so this can be turned
   back on; holds already recorded, such as the seeded ones, still show and release as before. */
export const DEVIATIONS_ON = false;
