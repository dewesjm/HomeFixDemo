/* Weld Planning spreadsheets: one layout for the CSV export and the Import Joints template, so an
   export can be edited and loaded back. Import reads each column by its heading or by its field key. */
import { CsvColumn } from '../../shared/export-csv';
import { downloadXlsxTemplate } from '../../shared/spreadsheet-import';
import { WeldJoint, NDT_FIELDS, JOINT_EXTRA_FIELDS } from '../../data/weld-planning';

interface WeldJointColumn {
  header: string;
  key: string;
  value: (r: WeldJoint) => string | undefined;
  /* left out of the template and not read on import (Ship follows the Hull) */
  exportOnly?: boolean;
}

const column = (header: string, key: keyof WeldJoint): WeldJointColumn =>
  ({ header, key, value: r => r[key] as string | undefined });

/* XREFID names the joint a row updates; blank adds a new joint */
export const XREFID_HEADER = 'XREFID';

const WELD_JOINT_COLUMNS: WeldJointColumn[] = [
  { header: XREFID_HEADER, key: 'id', value: r => r.id },
  column('Hull', 'hull'),
  column('Joint', 'joint'),
  column('Description', 'description'),
  column('Type', 'jointType'),
  column('Status', 'status'),
  column('Priority', 'priority'),
  column('Drawing', 'drawing'),
  column('Drawing Rev', 'drawingRev'),
  column('Joint Design', 'jointDesign'),
  column('Weld Type', 'weldType'),
  column('Pipe Size', 'pipeSize'),
  column('Wall Thickness', 'wallThickness'),
  column('Material 1', 'materialType1'),
  column('Material 2', 'materialType2'),
  column('GWP', 'gwp'),
  ...NDT_FIELDS.map(f => column(f.label, f.key)),
  ...JOINT_EXTRA_FIELDS.map(f => ({ ...column(f.label, f.key), exportOnly: f.readonly })),
  column('Notes', 'notes'),
];

/* older spellings an import still accepts */
const KEY_ALIASES: Record<string, string[]> = {
  jointType: ['joint_type'], drawingRev: ['drawing_rev'], jointDesign: ['joint_design'], weldType: ['weld_type'],
  pipeSize: ['pipe_size'], wallThickness: ['wall_thickness'], materialType1: ['material_1'], materialType2: ['material_2'],
};

export const WELD_JOINT_CSV_COLUMNS: CsvColumn<WeldJoint>[] =
  WELD_JOINT_COLUMNS.map(c => ({ header: c.header, value: c.value }));

/* an uploaded row's values by field key ('id' = XREFID), read by heading, key or an older spelling */
export function weldJointValuesFromRow(raw: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of WELD_JOINT_COLUMNS) {
    if (c.exportOnly) continue;
    const names = [c.header, c.key, ...(KEY_ALIASES[c.key] ?? [])];
    out[c.key] = String(names.map(n => raw[n]).find(v => v !== undefined && v !== '') ?? '').trim();
  }
  return out;
}

export function downloadWeldJointXlsxTemplate(): Promise<void> {
  const headers = WELD_JOINT_COLUMNS.filter(c => !c.exportOnly).map(c => c.header);
  return downloadXlsxTemplate(headers, 'weld-planning-import-template.xlsx');
}
