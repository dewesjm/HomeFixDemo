/* Weld switches and the fields typed under an engineering override. Weld Process, PH/IP and NC
   actuals follow by their Prepopulated from rules, and their locks by Disabled when rules (Admin >
   Signoff Type Forms); field-locks.ts decides what's locked */


/* Override Requirements fields are kept in the catalog and welding Type forms.
   SWITCHED OFF: hidden and not filled in from the WTN while SHOW_WELD_OVERRIDES is false, since how an
   override applies is unsettled (likely it replaces the requirement shown). This could be turned back
   on one day, so the code is kept working rather than removed, to avoid a rewrite. */
export const SHOW_WELD_OVERRIDES = false;
/* Foreman Override button on welding steps. SWITCHED OFF: blank values come in as an engineering
   override instead. This could be turned back on one day, so the code is kept working rather than
   removed, to avoid a rewrite. */
export const FOREMAN_OVERRIDE_ENABLED = false;
export const FILLER_KEYS = new Set(['fillerMetalType', 'fillerMetalSize', 'fillerMetalMic']);
/* typed by hand on an engineeringEntry step. Weld Process too, since there's no WTN on file for it to follow */
export const ENGINEERING_ENTRY_KEYS = new Set([
  'weldProcedure', 'wtn', 'weldProcess', 'phMin', 'phMax', 'ipMin', 'ipMax', 'fillerMetalType', 'fillerMetalSize',
]);

