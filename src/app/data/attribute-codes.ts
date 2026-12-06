import { STORAGE } from './storage-keys';

/* Provisional source-system identifiers and their supplied messages. */
export const PROGRESSION_ATTRIBUTE_CODES = [
  { code: 'PR', description: 'PT ROOT IF ID-VT / NO RT' },
  { code: 'PM', description: 'FINAL PT MAY BE SUBSTITUTED FOR MT' },
  { code: 'FC', description: 'FINAL PT NOT REQUIRED "VT" ONLY ON FINAL' },
  { code: 'BJ', description: '[material type] BRAZED JOINT (OPTO) "VT" ONLY ON FINAL' },
  { code: 'PU', description: 'PT & UT REQUIRED ON FINAL' },
  { code: 'SI', description: 'SHOP JTS ONLY-ID INSP-LIEU RT' },
  { code: 'RX', description: 'ROOT PT AND FINAL XRAY REQD' },
  { code: 'IA', description: 'PT/MT ID IF ACCESS' },
  { code: 'IR', description: 'PT/MT ID IN LIEU OF RT IF ACCESSIBLE' },
  { code: 'LR', description: 'ALLOW 60 DEG RT IN LIEU OF INTERMEDIATE LAYER PT' },
  { code: 'GV', description: 'GTA WELDS:VT ONLY ROOT & FINAL (5XROOT/1XFINAL)' },
  { code: 'RI', description: '60 RT AND/OR PT OF ID REQUIRED' },
  { code: 'BP', description: "BOTH 5X AND PT/MT ROOT REQ'D" },
] as const;

export type ProgressionAttributeCode = typeof PROGRESSION_ATTRIBUTE_CODES[number]['code'];

/* Attribute code lookup (Admin > Attribute Codes, stored in localStorage); a joint carries up to four codes.
   The descriptions show beside the codes in Joint Details and Weld Planning. The routing rules read the codes
   in PROGRESSION_ATTRIBUTE_CODES above, whatever this table holds. */
export interface AttributeCode {
  code: string;
  description: string;   /* its message, e.g. PT ROOT IF ID-VT / NO RT */
}

const DEFAULT_ATTRIBUTE_CODES: AttributeCode[] = PROGRESSION_ATTRIBUTE_CODES.map(c => ({ ...c }));

export function getAttributeCodes(): AttributeCode[] {
  try {
    const raw = localStorage.getItem(STORAGE.attributeCodes);
    if (raw) return JSON.parse(raw);
  } catch { /* fall through to the starting rows */ }
  return DEFAULT_ATTRIBUTE_CODES.map(c => ({ ...c }));
}

export function setAttributeCodes(codes: AttributeCode[]) {
  localStorage.setItem(STORAGE.attributeCodes, JSON.stringify(codes));
}

/* description for a code, '' if unknown */
export function attributeCodeLabel(code: string): string {
  if (!code) return '';
  return getAttributeCodes().find(c => c.code === code)?.description ?? '';
}

/* droplist choices for an Attribute Code field, e.g. "PR PT ROOT IF ID-VT / NO RT" */
export function attributeCodeOptions(): { label: string; value: string }[] {
  return getAttributeCodes().map(c => ({ label: `${c.code} ${c.description}`, value: c.code }));
}
