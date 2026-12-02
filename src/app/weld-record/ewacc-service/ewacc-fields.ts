/* The fields the EWACC service returns for a welding step, by key and label. Admin offers each as a
   Prepopulated from EWACC field (Signoff Type Forms) and as an Options from EWACC source (Signoff
   Form Fields). Kept apart from the mock call so the field catalog can list them without importing it. */
/* every field EWACC returns. WTN and Filler Metal Type/Size can come back with several values. */
export const EWACC_FIELDS = [
  { key: 'weldProcedure', label: 'GWP' },
  { key: 'wtn', label: 'WTN' },
  { key: 'weldProcess', label: 'Weld Process' },
  { key: 'phMin', label: 'PH Min' }, { key: 'phMax', label: 'PH Max' },
  { key: 'ipMin', label: 'IP Min' }, { key: 'ipMax', label: 'IP Max' },
  { key: 'fillerMetalType', label: 'Filler Metal Type' },
  { key: 'fillerMetalSize', label: 'Filler Metal Size' },
  { key: 'weldPosition', label: 'Weld Position' },
  { key: 'consumableInsertType', label: 'Consumable Insert Type' },
  { key: 'consumableInsertSize', label: 'Consumable Insert Size' },
  { key: 'backingRingType', label: 'Backing Ring Type' },
] as const;
