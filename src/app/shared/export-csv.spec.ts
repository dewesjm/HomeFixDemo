import { csvText, downloadCsv, CsvColumn } from './export-csv';
import { parseCsvRows } from './spreadsheet-import';

type Row = { name: string; notes?: string | null; size?: number };
const COLUMNS: CsvColumn<Row>[] = [
  { header: 'Name', value: r => r.name },
  { header: 'Notes', value: r => r.notes },
  { header: 'Size', value: r => r.size },
];
const BOM = '﻿';

describe('csvText', () => {
  it('starts with the Excel BOM, then the header line, rows joined by CRLF', () => {
    expect(csvText(COLUMNS, [{ name: 'A', notes: 'x', size: 1 }, { name: 'B', notes: 'y', size: 2 }]))
      .toBe(BOM + 'Name,Notes,Size\r\nA,x,1\r\nB,y,2');
  });

  it('quotes cells holding a comma, a quote or a line break, and doubles the quotes', () => {
    const text = csvText(COLUMNS, [
      { name: 'Smith, J', notes: 'Say "hi"' },
      { name: 'two\nlines', notes: 'cr\rhere' },
    ]);
    expect(text.split('\r\n').slice(1, 2)).toEqual(['"Smith, J","Say ""hi""",']);
    expect(text).toContain('"two\nlines","cr\rhere",');
  });

  it('writes null and undefined as blank cells and keeps 0', () => {
    expect(csvText(COLUMNS, [{ name: '', notes: null, size: 0 }, { name: 'A' }]))
      .toBe(BOM + 'Name,Notes,Size\r\n,,0\r\nA,,');
  });

  it('quotes a header that needs it', () => {
    const cols: CsvColumn<Row>[] = [{ header: 'Size, in', value: r => r.size }];
    expect(csvText(cols, [{ name: 'A', size: 3 }])).toBe(BOM + '"Size, in"\r\n3');
  });

  it('with no rows is the header line and an empty line (a blank template)', () => {
    expect(csvText(COLUMNS, [])).toBe(BOM + 'Name,Notes,Size\r\n');
    expect(parseCsvRows(csvText(COLUMNS, []))).toEqual([]);
  });

  it('reads back through the import parser unchanged (BOM, quotes, commas and line breaks)', () => {
    const rows: Row[] = [
      { name: 'Smith, J', notes: 'Say "hi"\nthen go', size: 3 },
      { name: '3/4"', notes: 'plain', size: 10 },
    ];
    expect(parseCsvRows(csvText(COLUMNS, rows))).toEqual([
      { Name: 'Smith, J', Notes: 'Say "hi"\nthen go', Size: '3' },
      { Name: '3/4"', Notes: 'plain', Size: '10' },
    ]);
  });
});

describe('downloadCsv', () => {
  let blobs: Blob[];
  let clicked: { href: string; download: string }[];

  beforeEach(() => {
    blobs = [];
    clicked = [];
    spyOn(URL, 'createObjectURL').and.callFake((b: Blob | MediaSource) => { blobs.push(b as Blob); return 'blob:test'; });
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download });
    });
  });

  it('downloads the CSV text as a UTF-8 text/csv file and frees the link', async () => {
    const rows: Row[] = [{ name: 'Smith, J', notes: null, size: 2 }];
    downloadCsv('people', COLUMNS, rows);

    expect(clicked).toEqual([{ href: 'blob:test', download: 'people.csv' }]);
    expect(blobs[0].type).toBe('text/csv;charset=utf-8;');
    /* compare bytes: Blob.text() drops a leading BOM */
    const bytes = new Uint8Array(await blobs[0].arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)).toBe(csvText(COLUMNS, rows));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });

  it('adds .csv only when the name lacks it', () => {
    downloadCsv('report.csv', COLUMNS, []);
    expect(clicked[0].download).toBe('report.csv');
  });
});
