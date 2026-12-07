/* Admin pages, part 2: Ship Locations and its import, Attribute Codes, Quick Links, Banner, Feature Toggles, Repair
   Codes and Weld Colors, driven through their pages and checked where the app reads them. Each test starts from the
   seed (fresh browser context). */
import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  FIT_JOINT, ROOT_MTPT_JOINT, ROOT_RT_JOINT, openJoint, signoffPanel, fabricationInput, signInspectionOn,
  jointDetail, openHistory,
} from './support/joint-page';
import { toast, confirmDelete } from './support/admin-page';

const rows = (page: Page) => page.locator('tbody tr');
/* a row with a cell reading exactly this text */
const rowWith = (page: Page, text: string) =>
  rows(page).filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s*$`) }) });
/* the row that is open for editing */
const openRow = (page: Page) => rows(page).filter({ has: page.locator('input[type=text], input[type=checkbox], select') });
const cells = (row: Locator) => row.locator('td');
const optionTexts = async (select: Locator) => (await select.locator('option').allInnerTexts()).map(s => s.trim());

test('Ship Locations: a new row is offered in Fabrication on its hull; required values and duplicates refused; Cancel, Delete', async ({ page }) => {
  await page.goto('/admin/ship-locations');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add ship location' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add ship location' }).click();
  const row = openRow(page);
  const [hull, pscl] = [row.locator('select').nth(0), row.locator('select').nth(1)];
  const [deck, frame, usage] = [0, 1, 2].map(i => row.locator('input[type=text]').nth(i));
  await hull.selectOption(FIT_JOINT.hull);
  /* S hulls have no Usage */
  await expect(usage).toBeDisabled();
  await deck.fill('9');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Hull, Level/Deck, Frame and P/S/CL are all required.');
  await frame.fill('999');
  await pscl.selectOption('2');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText(`Saved${FIT_JOINT.hull} 9 999 2`);

  /* the same row again is a duplicate */
  await page.getByRole('button', { name: 'Add ship location' }).click();
  await openRow(page).locator('select').nth(0).selectOption(FIT_JOINT.hull);
  await openRow(page).locator('input[type=text]').nth(0).fill(' 9 ');
  await openRow(page).locator('input[type=text]').nth(1).fill('999');
  await openRow(page).locator('select').nth(1).selectOption('2');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('That location is already on the list.');
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await page.reload();
  await expect(rows(page)).toHaveCount(before + 1);

  /* Fabrication on a joint of that hull offers it once Location is a Shipboard one */
  await openJoint(page, FIT_JOINT);
  await fabricationInput(page, 'Location').selectOption({ label: 'Ship' });
  expect(await optionTexts(fabricationInput(page, 'Level/Deck'))).toContain('9');
  await fabricationInput(page, 'Level/Deck').selectOption('9');
  expect(await optionTexts(fabricationInput(page, 'Frame'))).toEqual(expect.arrayContaining(['999']));

  await page.goto('/admin/ship-locations');
  await page.getByPlaceholder('Search ship locations…').fill('999');
  await page.getByRole('button', { name: `Delete ${FIT_JOINT.hull} 9 999 2` }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rows(page)).toHaveCount(before);
});

test('Ship Locations import: valid rows are saved, a row already on the list or with an unknown hull is not', async ({ page }) => {
  await page.goto('/admin/ship-locations');
  const before = await rows(page).count();
  await page.getByRole('link', { name: 'Import' }).click();
  await expect(page).toHaveURL(/\/admin\/ship-locations\/import$/);

  /* the first seeded row for the hull is already on the list */
  await page.goto('/admin/ship-locations');
  await page.getByPlaceholder('Search ship locations…').fill(FIT_JOINT.hull);
  const seeded = (await cells(rows(page).first()).allInnerTexts()).map(s => s.trim());
  await page.goto('/admin/ship-locations/import');
  const csv = ['Hull,Level/Deck,Frame,P/S/CL,Usage',
    `${FIT_JOINT.hull},9,998,4,`,
    `${seeded[0]},${seeded[1]},${seeded[2]},${seeded[3]},`,
    'ZZ999,9,998,4,'].join('\n');
  await page.locator('input[type=file]').setInputFiles({ name: 'ship-locations.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(toast(page)).toContainText('3 rows loaded from file');
  /* a row's errors are its warning icon's tooltip */
  await expect(page.locator('[title="Already on the list"]')).toHaveCount(1);
  await expect(page.locator('[title^="Hull not found"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Save All (1 valid)' }).click();
  await expect(toast(page).last()).toContainText('1 ship locations');
  /* the two rows left can't be saved yet; Done leaves */
  await expect(page.getByRole('button', { name: 'Save All (0 valid)' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Done' })).toBeVisible();

  await page.goto('/admin/ship-locations');
  await expect(rows(page)).toHaveCount(before + 1);
  await page.getByPlaceholder('Search ship locations…').fill('998');
  await expect(rows(page)).toHaveCount(1);
  await expect(cells(rows(page).first()).nth(0)).toHaveText(FIT_JOINT.hull);
});

test('Attribute Codes: Cancel drops a new row and restores an edited one', async ({ page }) => {
  await page.goto('/admin/attribute-codes');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add code' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await rowWith(page, 'PR').getByRole('button', { name: 'Edit PR' }).click();
  await openRow(page).getByPlaceholder('e.g. PT ROOT IF ID-VT / NO RT').fill('Something else');
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(cells(rowWith(page, 'PR')).nth(1)).toHaveText('PT ROOT IF ID-VT / NO RT');
});

test('Attribute Codes: a changed description is kept and shows beside the code in Joint Details; a saved Code is locked', async ({ page }) => {
  /* the joint's first attribute code, e.g. "IA PT/MT ID IF ACCESS" */
  await openJoint(page, ROOT_MTPT_JOINT);
  const shown = (await (await jointDetail(page, 'Attribute Code 1')).innerText()).trim();
  const code = shown.split(' ')[0];
  expect(shown.length).toBeGreaterThan(code.length);

  await page.goto('/admin/attribute-codes');
  await rowWith(page, code).getByRole('button', { name: `Edit ${code}` }).click();
  await expect(openRow(page).getByPlaceholder('e.g. PR')).toHaveCount(0);
  await openRow(page).getByPlaceholder('e.g. PT ROOT IF ID-VT / NO RT').fill('  CHANGED DESCRIPTION ');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Code saved');
  await page.reload();
  await expect(cells(rowWith(page, code)).nth(1)).toHaveText('CHANGED DESCRIPTION');
  await openJoint(page, ROOT_MTPT_JOINT);
  await expect(await jointDetail(page, 'Attribute Code 1')).toHaveText(`${code} CHANGED DESCRIPTION`);

  /* Delete: the joint shows the bare code */
  await page.goto('/admin/attribute-codes');
  await rowWith(page, code).getByRole('button', { name: `Delete ${code}` }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rowWith(page, code)).toHaveCount(0);
  await openJoint(page, ROOT_MTPT_JOINT);
  await expect(await jointDetail(page, 'Attribute Code 1')).toHaveText(code);
});

test('Attribute Codes: Save refuses a missing Code or Description and a Code already listed (case ignored); a new code is kept', async ({ page }) => {
  await page.goto('/admin/attribute-codes');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add code' }).click();
  const [code, description] = [openRow(page).getByPlaceholder('e.g. PR'), openRow(page).getByPlaceholder('e.g. PT ROOT IF ID-VT / NO RT')];
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Enter a Code and a Description');
  await code.fill('ZZ');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Enter a Code and a Description');
  await code.fill('pr ');
  await description.fill('Test code');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Attribute code already exists');
  await code.fill('ZZ');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Code saved');
  await page.reload();
  await expect(rows(page)).toHaveCount(before + 1);
  await expect(cells(rowWith(page, 'ZZ')).nth(1)).toHaveText('Test code');
});

test('Quick Links: a saved link shows in the Quick Links menu; Cancel restores; Delete removes it', async ({ page }) => {
  await page.goto('/admin/quick-links');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add link' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add link' }).click();
  await openRow(page).getByPlaceholder('e.g. Google').fill('Shift Calendar');
  await openRow(page).getByPlaceholder('https://…').fill('https://example.com/calendar');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');

  /* the menu shows it at once, and after a reload */
  const menu = page.locator('.topnav-right details').filter({ has: page.locator('summary[title="Quick Links"]') });
  await menu.locator('summary').click();
  await expect(menu.getByRole('link', { name: 'Shift Calendar' })).toHaveAttribute('href', 'https://example.com/calendar');
  await menu.locator('summary').click();
  await page.reload();
  await expect(rowWith(page, 'Shift Calendar')).toHaveCount(1);
  await menu.locator('summary').click();
  await expect(menu.getByRole('link', { name: 'Shift Calendar' })).toHaveCount(1);
  await menu.locator('summary').click();

  await rowWith(page, 'Shift Calendar').getByRole('button', { name: 'Edit Shift Calendar' }).click();
  await openRow(page).getByPlaceholder('e.g. Google').fill('Other');
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await page.reload();
  await expect(rowWith(page, 'Shift Calendar')).toHaveCount(1);

  await rowWith(page, 'Shift Calendar').getByRole('button', { name: 'Delete Shift Calendar' }).click();
  await confirmDelete(page);
  await menu.locator('summary').click();
  await expect(menu.getByRole('link', { name: 'Shift Calendar' })).toHaveCount(0);
  await menu.locator('summary').click();
  await page.reload();
  await expect(rows(page)).toHaveCount(before);
});

test('Quick Links: Save refuses a missing Label or URL, a URL that isn\'t a web address, and a Label or URL already listed', async ({ page }) => {
  await page.goto('/admin/quick-links');
  await page.getByRole('button', { name: 'Add link' }).click();
  const [label, url] = [openRow(page).getByPlaceholder('e.g. Google'), openRow(page).getByPlaceholder('https://…')];
  await label.fill('Calendar');
  await url.fill('https://example.com/calendar');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');

  await page.getByRole('button', { name: 'Add link' }).click();
  for (const [l, u, message] of [
    ['', '', 'Enter a Label and a URL'],
    ['Wiki', '   ', 'Enter a Label and a URL'],
    ['Wiki', 'not a url', 'Enter a URL starting with http:// or https://'],
    ['Wiki', 'ftp://example.com', 'Enter a URL starting with http:// or https://'],
    ['calendar ', 'https://example.com/wiki', 'Quick link label already exists'],
    ['Wiki', 'HTTPS://example.com/calendar', 'Quick link URL already exists'],
  ]) {
    await label.fill(l);
    await url.fill(u);
    await openRow(page).getByRole('button', { name: 'Save' }).click();
    await expect(toast(page).last()).toContainText(message);
    await expect(openRow(page)).toHaveCount(1);
  }
  /* the unsaved row isn't stored when another row is deleted meanwhile */
  await rowWith(page, 'Calendar').getByRole('button', { name: 'Delete Calendar' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(page.getByText('No quick links yet.')).toBeVisible();
});

test('Banner: an enabled banner shows on the pages it applies to; disabled or Cleared it shows nowhere', async ({ page }) => {
  /* a page has two banner places (beside its title and, for a long message, under it) */
  const pill = (p: Page) => p.locator('app-banner-pill', { hasText: 'Records locked at 6 PM' });
  await page.goto('/admin/banner');
  await page.getByPlaceholder(/Scheduled maintenance/).fill('Records locked at 6 PM');
  await page.getByLabel('Type').selectOption({ label: 'Warning' });
  await page.getByRole('checkbox', { name: 'Enabled' }).check();
  /* Pipe Welding only */
  await page.getByRole('checkbox', { name: 'All pages' }).uncheck();
  await page.getByRole('checkbox', { name: 'Pipe Welding' }).check();
  await expect(pill(page)).toContainText('Records locked at 6 PM');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Banner saved');

  await page.reload();
  await expect(page.getByPlaceholder(/Scheduled maintenance/)).toHaveValue('Records locked at 6 PM');
  await expect(page.getByLabel('Type')).toHaveValue(/warning/);
  await expect(page.getByRole('checkbox', { name: 'All pages' })).not.toBeChecked();

  await page.goto('/pipe-welding');
  await expect(pill(page)).toContainText('Records locked at 6 PM');
  await page.goto('/weld-planning');
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(pill(page)).toHaveCount(0);

  /* not enabled: nowhere */
  await page.goto('/admin/banner');
  await page.getByRole('checkbox', { name: 'Enabled' }).uncheck();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.goto('/pipe-welding');
  await expect(page.getByPlaceholder('Search XREFID, hull, drawing, joint or order…')).toBeVisible();
  await expect(pill(page)).toHaveCount(0);

  /* Clear empties the form and removes the banner */
  await page.goto('/admin/banner');
  await page.getByRole('checkbox', { name: 'Enabled' }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(toast(page).last()).toContainText('Banner cleared');
  await page.reload();
  await expect(page.getByPlaceholder(/Scheduled maintenance/)).toHaveValue('');
  await expect(page.getByRole('checkbox', { name: 'Enabled' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'All pages' })).toBeChecked();
  await page.goto('/pipe-welding');
  await expect(page.getByPlaceholder('Search XREFID, hull, drawing, joint or order…')).toBeVisible();
  await expect(pill(page)).toHaveCount(0);
});

test('Feature Toggles: a switch shows or hides its menu entry right away and is kept after a reload; Routing preview', async ({ page }) => {
  const nav = page.locator('nav');
  await page.goto('/admin/feature-toggles');
  const assignments = page.getByRole('checkbox', { name: /My Assignments page/ });
  await expect(assignments).not.toBeChecked();
  await expect(nav.getByRole('link', { name: 'My Assignments' })).toHaveCount(0);
  await assignments.check();
  await expect(nav.getByRole('link', { name: 'My Assignments' }).first()).toBeAttached();
  await page.reload();
  await expect(assignments).toBeChecked();
  await expect(nav.getByRole('link', { name: 'My Assignments' }).first()).toBeAttached();
  await assignments.uncheck();
  await expect(nav.getByRole('link', { name: 'My Assignments' })).toHaveCount(0);

  /* Routing preview is on in the seed: the joint page says where Signoff routes to */
  await openJoint(page, FIT_JOINT);
  await expect(signoffPanel(page)).toContainText('this routes to');
  await page.goto('/admin/feature-toggles');
  await page.getByRole('checkbox', { name: /Routing preview/ }).uncheck();
  await openJoint(page, FIT_JOINT);
  await expect(signoffPanel(page)).not.toContainText('this routes to');
});

test('Repair Codes: blank and duplicate names refused; a new code is offered on a Repair; an inactive one is not', async ({ page }) => {
  test.slow(); /* signs an UNSAT NDT to reach Repair */
  await page.goto('/admin/repair-codes');
  await page.getByRole('button', { name: 'Add Repair Code' }).click();
  await page.getByRole('button', { name: 'Save Repair Code' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter a Repair Code name');
  await page.getByRole('textbox', { name: 'Repair Code name' }).fill('grind only ');
  await page.getByRole('button', { name: 'Save Repair Code' }).click();
  await expect(page.getByRole('alert')).toHaveText('A Repair Code with that name already exists');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(rowWith(page, 'grind only')).toHaveCount(0);

  await page.getByRole('button', { name: 'Add Repair Code' }).click();
  await page.getByRole('textbox', { name: 'Repair Code name' }).fill('Blend Out');
  await page.getByRole('button', { name: 'Save Repair Code' }).click();
  await expect(toast(page)).toContainText('Repair Code saved');
  await page.reload();
  await expect(cells(rowWith(page, 'Blend Out')).nth(1)).toHaveText('Active');

  await openJoint(page, ROOT_MTPT_JOINT);
  await signInspectionOn(page, ROOT_MTPT_JOINT, 'PT', 'UNSAT');
  const code = signoffPanel(page).getByRole('combobox', { name: 'Repair Code*' });
  expect(await optionTexts(code)).toContain('Blend Out');

  await page.goto('/admin/repair-codes');
  await rowWith(page, 'Blend Out').getByRole('button', { name: 'Edit Blend Out' }).click();
  await page.getByRole('checkbox', { name: 'Repair Code status' }).uncheck();
  await page.getByRole('button', { name: 'Save Repair Code' }).click();
  await page.reload();
  await expect(cells(rowWith(page, 'Blend Out')).nth(1)).toHaveText('Inactive');
  await openJoint(page, ROOT_MTPT_JOINT);
  expect(await optionTexts(code)).not.toContain('Blend Out');
  expect(await optionTexts(code)).toContain('Grind Only');
});

/* the Weld Color choices in History > Correct of ROOT_RT_JOINT's recorded Root NDT 5X/VT */
async function correctColors(page: Page): Promise<string[]> {
  await openHistory(page, ROOT_RT_JOINT);
  const row = page.locator('main tr').filter({ has: page.getByRole('button', { name: 'Correct' }) }).filter({ hasText: 'Root NDT 5X/VT' });
  await row.first().getByRole('button', { name: 'Correct' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Correct sign-off - Root NDT 5X/VT' })).toBeVisible();
  return optionTexts(dialog.getByRole('combobox', { name: 'Weld Color*', exact: true }));
}

test('Weld Colors: blank and duplicate colors refused; a new color is offered for a VT Weld Color (in Correct); Delete removes it', async ({ page }) => {
  await page.goto('/admin/weld-colors');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add color' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add color' }).click();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Color is required.');
  await openRow(page).getByPlaceholder('e.g. Light Blue').fill('straw');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('That color already exists.');
  await openRow(page).getByPlaceholder('e.g. Light Blue').fill('Bronze');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Saved');
  await page.reload();
  await expect(rowWith(page, 'Bronze')).toHaveCount(1);

  /* Weld Color shows on a titanium joint's VT form: correct the one recorded on this joint's Root NDT 5X/VT */
  expect(await correctColors(page)).toContain('Bronze');

  /* a rename that is cancelled keeps the saved name */
  await page.goto('/admin/weld-colors');
  await rowWith(page, 'Bronze').getByRole('button', { name: 'Edit Bronze' }).click();
  await openRow(page).getByPlaceholder('e.g. Light Blue').fill('Copper');
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rowWith(page, 'Bronze')).toHaveCount(1);

  await rowWith(page, 'Bronze').getByRole('button', { name: 'Delete Bronze' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rows(page)).toHaveCount(before);
  expect(await correctColors(page)).not.toContain('Bronze');
});
