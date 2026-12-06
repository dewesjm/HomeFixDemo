/* Reading an uploaded spreadsheet into rows keyed by header, and writing a blank import template */

/* CSV text to rows keyed by the header line. A cell in double quotes may hold commas, line breaks and
   doubled quotes (""); cells are trimmed, blank cells are left out and blank lines skipped. */
export function parseCsvRows(text: string): Record<string, string>[] {
  const lines = csvCells(text).filter(cells => cells.some(c => c.trim()));
  if (lines.length < 2) return [];
  const headers = lines[0].map(h => h.trim());
  return lines.slice(1).map(cells => {
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { const v = cells[i]?.trim(); if (v) row[h] = v; });
    return row;
  });
}

/* split CSV text into lines of cells; a quote opens a quoted cell only at the start of the cell */
function csvCells(text: string): string[][] {
  const lines: string[][] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (c === ',') {
      cells.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      cells.push(cell);
      lines.push(cells);
      cells = [];
      cell = '';
    } else cell += c;
  }
  cells.push(cell);
  lines.push(cells);
  return lines;
}

/* the first sheet of an .xlsx file to rows */
export async function parseXlsxRows(file: File): Promise<Record<string, string>[]> {
  const XLSX = await import('xlsx');
  const data = await file.arrayBuffer();
  const wb = XLSX.read(data, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<Record<string, string>>(sheet, { defval: '' });
}

/* an .xlsx with one header row, for people to fill in and import */
export async function downloadXlsxTemplate(headers: string[], fileName: string): Promise<void> {
  const XLSX = await import('xlsx');
  XLSX.writeFile(templateWorkbook(XLSX, headers), fileName);
}

export async function xlsxTemplateBase64(headers: string[]): Promise<string> {
  const XLSX = await import('xlsx');
  return XLSX.write(templateWorkbook(XLSX, headers), { bookType: 'xlsx', type: 'base64' });
}

function templateWorkbook(XLSX: typeof import('xlsx'), headers: string[]) {
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Import Template');
  return wb;
}
