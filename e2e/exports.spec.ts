/* CSV exports and import templates, checked by reading the downloaded file: name, BOM, headings, the rows
   on screen, and that an export or a filled-in template loads back on the matching Import page. Each test
   starts from the seed (fresh browser context). */
import { readFile } from 'node:fs/promises';
import { test, expect, type Locator, type Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { parseCsvRows } from '../src/app/shared/spreadsheet-import';

const BOM = '﻿';

/* clicks the control and returns the download's file name and bytes */
async function download(page: Page, control: Locator): Promise<{ name: string; bytes: Buffer }> {
  const [file] = await Promise.all([page.waitForEvent('download'), control.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}
const text = (bytes: Buffer) => bytes.toString('utf8');
const firstLine = (csv: string) => csv.slice(0, csv.indexOf('\r\n'));

test('Ship Locations: the template is the heading line only; an export loads back as "Already on the list"', async ({ page }) => {
  await page.goto('/admin/ship-locations/import');
  const template = await download(page, page.getByRole('button', { name: 'Download Template' }).first());
  expect(template.name).toBe('ship-locations-template.csv');
  expect(text(template.bytes)).toBe(BOM + 'Hull,Level/Deck,Frame,P/S/CL,Usage\r\n');

  await page.goto('/admin/ship-locations');
  const exported = await download(page, page.getByRole('button', { name: 'Export', exact: true }));
  expect(exported.name).toBe('ship-locations.csv');
  const csv = text(exported.bytes);
  expect(firstLine(csv)).toBe(BOM + 'Hull,Level/Deck,Frame,P/S/CL,Usage,Used by joints');
  const count = parseCsvRows(csv).length;
  expect(count).toBeGreaterThan(0);

  await page.goto('/admin/ship-locations/import');
  await page.locator('input[type=file]').setInputFiles({ name: 'ship-locations.csv', mimeType: 'text/csv', buffer: exported.bytes });
  await expect(page.getByText(`${count} rows`, { exact: true })).toBeVisible();
  await expect(page.getByText(`${count} errors`, { exact: true })).toBeVisible();
  /* a row's reasons are its warning icon's tooltip */
  await expect(page.locator('tbody tr [title="Already on the list"]')).toHaveCount(count);
});

test('Weld Planning: Export writes the joints the search leaves, inch marks intact; the xlsx template loads back filled in', async ({ page }) => {
  await page.goto('/weld-planning');
  const exportButton = page.getByRole('button', { name: 'Export', exact: true });

  const all = await download(page, exportButton);
  expect(all.name).toBe('weld-planning-export.csv');
  const csv = text(all.bytes);
  expect(firstLine(csv).startsWith(BOM + 'XREFID,Hull,Joint,Description,Type,Status,Priority,Drawing,Drawing Rev,Joint Design')).toBe(true);
  expect(firstLine(csv).endsWith(',Notes')).toBe(true);
  const allRows = parseCsvRows(csv);
  /* every pipe size reads back whole, inch mark included (4" is written "4""") */
  const sizes = allRows.map(r => r['Pipe Size']).filter(Boolean);
  expect(sizes.length).toBeGreaterThan(0);
  for (const size of sizes) expect(size).toMatch(/"$/);

  const [, hull, joint] = (await page.locator('tbody tr').first().locator('td').allInnerTexts()).map(s => s.trim());
  await page.getByPlaceholder('Search joints…').fill(joint);
  await expect(page.locator('tbody tr').first()).toContainText(joint);
  const found = parseCsvRows(text((await download(page, exportButton)).bytes));
  expect(found.length).toBeLessThan(allRows.length);
  expect(found).toEqual(allRows.filter(r => r.Joint === joint));
  expect(found.map(r => r.Hull)).toContain(hull);

  await page.goto('/weld-planning/import');
  const template = await download(page, page.getByRole('button', { name: 'Download Template' }).first());
  expect(template.name).toBe('weld-planning-import-template.xlsx');
  const wb = XLSX.read(template.bytes, { type: 'buffer' });
  expect(wb.SheetNames).toEqual(['Import Template']);
  const sheet = wb.Sheets['Import Template'];
  const [headers, ...dataRows] = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
  expect(dataRows).toEqual([]);
  expect(headers.slice(0, 4)).toEqual(['XREFID', 'Hull', 'Joint', 'Description']);
  expect(headers).toEqual(expect.arrayContaining(['GWP', 'Notes']));
  expect(headers).not.toContain('Ship');

  /* fill one row under the template's own headings and load it */
  const values: Record<string, string> = { Hull: hull, Joint: 'EXP-T1', Type: 'pipe', 'Pipe Size': '4"', Notes: 'Smith, J' };
  XLSX.utils.sheet_add_aoa(sheet, [headers.map(h => values[h] ?? '')], { origin: 1 });
  const filled = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' }) as Buffer;
  await page.locator('input[type=file]').setInputFiles({
    name: 'filled.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: filled,
  });
  await expect(page.getByText('1 row', { exact: true })).toBeVisible();
  await expect(page.getByText('0 errors', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Save All \(1 valid\)/ }).click();
  await expect(page.getByText('1 saved', { exact: true })).toBeVisible();
  await expect(page.getByText('1 joints created')).toBeVisible();

  /* the saved joint exports with the values typed into the template */
  await page.goto('/weld-planning');
  await page.getByPlaceholder('Search joints…').fill('EXP-T1');
  const saved = parseCsvRows(text((await download(page, page.getByRole('button', { name: 'Export', exact: true }))).bytes));
  expect(saved).toEqual([expect.objectContaining({ Hull: hull, Joint: 'EXP-T1', Type: 'pipe', 'Pipe Size': '4"', Notes: 'Smith, J' })]);
});

test('Weld Planning: an edited export loads back on Import Joints and updates those joints', async ({ page }) => {
  await page.goto('/weld-planning');
  const [, , joint] = (await page.locator('tbody tr').first().locator('td').allInnerTexts()).map(s => s.trim());
  await page.getByPlaceholder('Search joints…').fill(joint);
  await expect(page.locator('tbody tr').first()).toContainText(joint);
  const exported = text((await download(page, page.getByRole('button', { name: 'Export', exact: true }))).bytes);
  const before = parseCsvRows(exported);
  const count = before.length;
  /* the export's rows with a new note, saved as a workbook under the export's own headings */
  const headings = Object.keys(before[0]);
  const editedSheet = XLSX.utils.json_to_sheet(before.map(r => ({ ...r, Notes: 'Edited note' })), { header: headings });
  const editedBook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(editedBook, editedSheet, 'Joints');
  const edited = XLSX.write(editedBook, { bookType: 'xlsx', type: 'buffer' }) as Buffer;

  await page.goto('/weld-planning/import');
  await page.locator('input[type=file]').setInputFiles({ name: 'edited.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: edited });
  await expect(page.getByText('0 errors', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Save All/ }).click();
  await expect(page.getByText(`${count} joints updated`)).toBeVisible();

  await page.goto('/weld-planning');
  await page.getByPlaceholder('Search joints…').fill(joint);
  await expect(page.locator('tbody tr').first()).toContainText(joint);
  const after = parseCsvRows(text((await download(page, page.getByRole('button', { name: 'Export', exact: true }))).bytes));
  expect(after.map(r => r.XREFID)).toEqual(before.map(r => r.XREFID));
  for (const row of after) expect(row.Notes).toBe('Edited note');
});
