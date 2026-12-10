/* Admin > Inspection Procedures: which procedures an NDT step's "Procedure Used for Inspection"
   offers, per inspection Type. Stored in localStorage. */
import { STORAGE } from './storage-keys';

export interface InspectionProcedureEntry {
  type: string;        /* RT, UT, MT, PT, VT or 5X (INSPECTION_TYPES) */
  procedure: string;
}

/* the NDT steps' Type values, same order as on the steps */
export const INSPECTION_TYPES = ['RT', 'UT', 'MT', 'PT', 'VT', '5X'];

/* each Type has its own procedures; MT and PT share one, as do VT and 5X, and RT and UT share none */
const DEFAULT_INSPECTION_PROCEDURES: InspectionProcedureEntry[] = [
  { type: 'RT', procedure: 'ASME Sec V Art. 2' }, { type: 'RT', procedure: 'ASTM E1032' },
  { type: 'UT', procedure: 'ASME Sec V Art. 4' }, { type: 'UT', procedure: 'ASTM E164' },
  { type: 'MT', procedure: 'ASME Sec V Art. 7' }, { type: 'MT', procedure: 'ASTM E709' }, { type: 'MT', procedure: 'AWS D1.1 MT/PT' },
  { type: 'PT', procedure: 'ASME Sec V Art. 6' }, { type: 'PT', procedure: 'ASTM E165' }, { type: 'PT', procedure: 'AWS D1.1 MT/PT' },
  { type: 'VT', procedure: 'AWS D1.1 Visual' }, { type: 'VT', procedure: 'ASME Sec V Art. 9' },
  { type: '5X', procedure: '5X Magnified Visual' }, { type: '5X', procedure: 'ASME Sec V Art. 9' },
];

export function getInspectionProcedures(): InspectionProcedureEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE.inspectionProcedures);
    return raw ? JSON.parse(raw) : DEFAULT_INSPECTION_PROCEDURES;
  } catch { return DEFAULT_INSPECTION_PROCEDURES; }
}

export function setInspectionProcedures(entries: InspectionProcedureEntry[]) {
  localStorage.setItem(STORAGE.inspectionProcedures, JSON.stringify(entries));
}

/* droplist options for a step's Type (stage.inspectionType, e.g. 'vt') or Types; every procedure when no Type is picked yet */
export function inspectionProcedureOptions(inspectionType: string | string[] = ''): { label: string; value: string }[] {
  const types = [inspectionType].flat().map(t => t.toUpperCase()).filter(Boolean);
  const names = getInspectionProcedures().filter(e => !types.length || types.includes(e.type)).map(e => e.procedure);
  return [...new Set(names)].map(p => ({ label: p, value: p }));
}
