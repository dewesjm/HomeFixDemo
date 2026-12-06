import { parseCsvRows, parseXlsxRows, xlsxTemplateBase64 } from './spreadsheet-import';

describe('parseCsvRows', () => {
  it('keys each row by the header line and drops quotes', () => {
    expect(parseCsvRows('"hull",joint\r\n101,"J-1"\n102,J-2')).toEqual([
      { hull: '101', joint: 'J-1' },
      { hull: '102', joint: 'J-2' },
    ]);
  });

  it('leaves blank cells out and skips blank lines', () => {
    expect(parseCsvRows('hull,joint,notes\n101,,x\n\n')).toEqual([{ hull: '101', notes: 'x' }]);
  });

  it('reads quoted cells holding commas, doubled quotes and line breaks', () => {
    expect(parseCsvRows('name,notes,size\n"Smith, J","Say ""hi""\nthen go", 3\n')).toEqual([
      { name: 'Smith, J', notes: 'Say "hi"\nthen go', size: '3' },
    ]);
  });

  it('keeps a quote inside an unquoted cell', () => {
    expect(parseCsvRows('size,joint\n3/4",J-1')).toEqual([{ size: '3/4"', joint: 'J-1' }]);
  });

  it('is empty without a data row', () => {
    expect(parseCsvRows('hull,joint')).toEqual([]);
  });
});

describe('xlsx import template', () => {
  const headers = ['hull', 'joint', 'Level/Deck', 'notes'];
  const workbook = async () => {
    const XLSX = await import('xlsx');
    return { XLSX, wb: XLSX.read(await xlsxTemplateBase64(headers), { type: 'base64' }) };
  };

  it('is one "Import Template" sheet holding just the header row, in order', async () => {
    const { XLSX, wb } = await workbook();
    expect(wb.SheetNames).toEqual(['Import Template']);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Import Template'], { header: 1 })).toEqual([headers]);
  });

  it('filled in, reads back through the import parser keyed by its headers', async () => {
    const { XLSX, wb } = await workbook();
    XLSX.utils.sheet_add_aoa(wb.Sheets['Import Template'], [['101', 'J-1', '5', 'Smith, J']], { origin: 1 });
    const file = new File([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], 'filled.xlsx');
    expect(await parseXlsxRows(file)).toEqual([{ hull: '101', joint: 'J-1', 'Level/Deck': '5', notes: 'Smith, J' }]);
  });
});
