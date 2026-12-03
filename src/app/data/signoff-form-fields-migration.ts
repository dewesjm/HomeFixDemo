/* MIGRATION (temporary, Tasks.md Cleanup): converts Signoff Form Fields rows saved in older shapes.
   Called only by getSignoffFormFields() in signoff-form-fields.ts; delete this file and that call
   once tables saved before 2026-12-02 no longer matter. */
import type { SignoffFormField } from './signoff-form-fields';

/* a table saved before PH/IP became Text marks them as Number with allowsNc; read as Text with the
   Number or NC format */
function numberOrNcAsText(row: SignoffFormField): SignoffFormField {
  const { allowsNc, ...rest } = row as SignoffFormField & { allowsNc?: boolean };
  return allowsNc ? { ...rest, type: 'text', textFormat: 'numberOrNc' } : row;
}

/* Options from saved before it named one source ("EWACC", "Navwald", "Admin > Penetrant Types")
   takes the starting row's source */
const OLD_OPTIONS_FROM = new Set(['EWACC', 'Navwald', 'Admin > Penetrant Types']);
function namedSource(row: SignoffFormField, startingRows: SignoffFormField[]): SignoffFormField {
  if (!row.optionsFrom || !OLD_OPTIONS_FROM.has(row.optionsFrom)) return row;
  const start = startingRows.find(f => f.key === row.key)?.optionsFrom;
  const { optionsFrom: _old, ...rest } = row;
  return start ? { ...rest, optionsFrom: start } : rest;
}

/* a saved row in today's shape */
export function migrateSignoffFormField(row: SignoffFormField, startingRows: SignoffFormField[]): SignoffFormField {
  return namedSource(numberOrNcAsText(row), startingRows);
}
