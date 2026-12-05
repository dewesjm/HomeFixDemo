/* Deviations, switched on or off on Admin > Feature Toggles (off to start). Read when it's needed,
   so a change applies from the next Signoff; nothing signed is touched.
   Off: an out-of-spec value can't be accepted at Signoff, so nothing new puts a joint on Engineering
   Hold that way, and a failed Qualification Check locks the form (qual-check-lock.ts).
   On: a failed Qualification Check, and any out-of-spec value no field Check blocks, can be signed as an
   accepted deviation (Accept Deviations dialog, DeviationService), which adds an Engineering Hold.
   Field Checks (Admin > Signoff Type Forms) apply either way. Holds already recorded, such as the
   seeded ones, still show and release as before. */
import { featureToggles } from '../../data/feature-toggles';

export const deviationsOn = (): boolean => featureToggles().deviations;
