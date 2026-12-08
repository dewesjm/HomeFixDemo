/* Admin lookup tables that fill joint forms (Inspection Procedures, Defect Codes, Penetrant Types, Locations, Joint
   Designs, Material Traceability, Material Classification), driven through their pages and checked where the joint
   page reads them. Each test starts from the seed (fresh browser context). */
import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  FIT_JOINT, ROOT_MTPT_JOINT, ROOT_RT_JOINT, openJoint, signoffPanel, typeSelect, fabricationPanel, fabricationInput,
} from './support/joint-page';
import { toast, confirmDelete } from './support/admin-page';

const rows = (page: Page) => page.locator('tbody tr');
/* a row with a cell reading exactly this text */
const rowWith = (page: Page, text: string) =>
  rows(page).filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s*$`) }) });
/* the row that is open for editing */
const openRow = (page: Page) => rows(page).filter({ has: page.locator('input[type=text], input[type=checkbox], select') });
const cells = (row: Locator) => row.locator('td');

/* the option texts of a select */
const optionTexts = async (select: Locator) => (await select.locator('option').allInnerTexts()).map(s => s.trim());

const ptForm = async (page: Page) => {
  await openJoint(page, ROOT_MTPT_JOINT);
  await typeSelect(page).selectOption({ label: 'PT' });
};

test('Inspection Procedures: a new procedure is offered on its Type\'s form only; Cancel restores; Delete removes it', async ({ page }) => {
  await page.goto('/admin/inspection-procedures');
  const before = await rows(page).count();

  /* Cancel on a new row drops it */
  await page.getByRole('button', { name: 'Add inspection procedure' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add inspection procedure' }).click();
  await openRow(page).getByRole('combobox').selectOption('PT');
  await openRow(page).getByPlaceholder('e.g. ASME Sec V').fill('ASTM E1417');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');
  await page.reload();
  await expect(cells(rowWith(page, 'ASTM E1417')).nth(0)).toHaveText('PT');

  await ptForm(page);
  const procedure = signoffPanel(page).getByRole('combobox', { name: 'Procedure Used for Inspection*' });
  expect(await optionTexts(procedure)).toContain('ASTM E1417');
  await typeSelect(page).selectOption({ label: 'MT' });
  expect(await optionTexts(procedure)).not.toContain('ASTM E1417');

  /* an edit that is cancelled leaves the saved value */
  await page.goto('/admin/inspection-procedures');
  await rowWith(page, 'ASTM E1417').getByRole('button', { name: 'Edit PT ASTM E1417' }).click();
  await openRow(page).getByPlaceholder('e.g. ASME Sec V').fill('Something else');
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rowWith(page, 'ASTM E1417')).toHaveCount(1);
  await page.reload();
  await expect(rowWith(page, 'ASTM E1417')).toHaveCount(1);

  await rowWith(page, 'ASTM E1417').getByRole('button', { name: 'Delete PT ASTM E1417' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rowWith(page, 'ASTM E1417')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(before);
  await ptForm(page);
  expect(await optionTexts(procedure)).not.toContain('ASTM E1417');
});

test('Defect Codes: Type and a unique code are required; a new code is offered on an UNSAT RT; a retired one is not', async ({ page }) => {
  await page.goto('/admin/defect-codes');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add defect code' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add defect code' }).click();
  await openRow(page).getByPlaceholder('e.g. PO', { exact: true }).fill('WH');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Enter a unique code and inspection Type');
  await openRow(page).getByRole('combobox').selectOption('RT');
  await openRow(page).getByPlaceholder('e.g. PO', { exact: true }).fill('PO');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Enter a unique code and inspection Type');
  await openRow(page).getByPlaceholder('e.g. PO', { exact: true }).fill('WH');
  await openRow(page).getByPlaceholder('e.g. Porosity').fill('Wormhole');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Saved');
  await page.reload();
  await expect(cells(rowWith(page, 'WH')).nth(3)).toHaveText('Active');
  /* codes are retired, not deleted */
  await expect(rowWith(page, 'WH').getByRole('button')).toHaveCount(1);

  await openJoint(page, ROOT_RT_JOINT);
  await typeSelect(page).selectOption({ label: 'RT' });
  await signoffPanel(page).getByRole('radio', { name: 'UNSAT', exact: true }).check();
  const defect = signoffPanel(page).getByRole('combobox', { name: /^Defect Code\*?$/ });
  expect(await optionTexts(defect)).toContain('WH - Wormhole');

  await page.goto('/admin/defect-codes');
  await rowWith(page, 'WH').getByRole('button', { name: 'Edit RT WH' }).click();
  await expect(openRow(page).getByRole('combobox')).toBeDisabled();
  await expect(openRow(page).getByPlaceholder('e.g. PO', { exact: true })).toBeDisabled();
  await openRow(page).getByRole('checkbox', { name: 'Defect Code status' }).uncheck();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(cells(rowWith(page, 'WH')).nth(3)).toHaveText('Inactive');

  await openJoint(page, ROOT_RT_JOINT);
  await typeSelect(page).selectOption({ label: 'RT' });
  await signoffPanel(page).getByRole('radio', { name: 'UNSAT', exact: true }).check();
  expect(await optionTexts(defect)).not.toContain('WH - Wormhole');
  expect(await optionTexts(defect)).toContain('PO - Porosity');
});

test('Penetrant Types: a new pair fills the PT form\'s Penetrant Type and Manufacturer; Delete removes it', async ({ page }) => {
  await page.goto('/admin/penetrant-types');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add penetrant' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add penetrant' }).click();
  await openRow(page).getByPlaceholder('e.g. Type I - Fluorescent').fill('Type V - Test Grade');
  await openRow(page).getByPlaceholder('e.g. Magnaflux').fill('Acme Labs');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');
  await page.reload();
  await expect(rowWith(page, 'Acme Labs')).toHaveCount(1);

  await ptForm(page);
  const type = signoffPanel(page).getByRole('combobox', { name: /^Penetrant Type\*?$/ });
  const maker = signoffPanel(page).getByRole('combobox', { name: /^Penetrant Manufacturer\*?$/ });
  expect(await optionTexts(type)).toContain('Type V - Test Grade');
  expect(await optionTexts(maker)).toContain('Acme Labs');

  await page.goto('/admin/penetrant-types');
  await rowWith(page, 'Acme Labs').getByRole('button', { name: 'Delete Type V - Test Grade Acme Labs' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rowWith(page, 'Acme Labs')).toHaveCount(0);
  await ptForm(page);
  expect(await optionTexts(maker)).not.toContain('Acme Labs');
});

test('Penetrant Type is narrowed by Penetrant Manufacturer: only paired types, a type the new maker lacks is cleared; Not narrowed offers every type', async ({ page }) => {
  await ptForm(page);
  const type = signoffPanel(page).getByRole('combobox', { name: /^Penetrant Type\*?$/ });
  const maker = signoffPanel(page).getByRole('combobox', { name: /^Penetrant Manufacturer\*?$/ });
  expect(await optionTexts(type)).toContain('Type III - Water Washable');
  await maker.selectOption('Magnaflux');
  expect((await optionTexts(type)).filter(t => t.startsWith('Type'))).toEqual(['Type I - Fluorescent', 'Type II - Visible']);
  await type.selectOption('Type I - Fluorescent');
  /* NDT Systems makes Type I too: kept */
  await maker.selectOption('NDT Systems');
  await expect(type.locator('option:checked')).toHaveText('Type I - Fluorescent');
  /* Sherwin-Williams makes only Type II: cleared */
  await maker.selectOption('Sherwin-Williams');
  await expect(type.locator('option:checked')).toHaveCount(0);
  expect((await optionTexts(type)).filter(t => t.startsWith('Type'))).toEqual(['Type II - Visible']);

  await page.goto('/admin/signoff-form-fields');
  const row = rowWith(page, 'Penetrant Type');
  await expect(row).toContainText('Admin > Penetrant Types: Type, narrowed by Penetrant Manufacturer');
  await row.getByRole('button', { name: 'Edit Penetrant Type' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Narrowed by' }).selectOption('Not narrowed');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');
  await expect(row).not.toContainText('narrowed by');

  await ptForm(page);
  await maker.selectOption('Sherwin-Williams');
  expect(await optionTexts(type)).toContain('Type III - Water Washable');
});

test('Locations: a new location fills Fabrication\'s Location; Shipboard decides whether the ship location fields show', async ({ page }) => {
  await page.goto('/admin/locations');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add location' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  for (const [name, shipboard] of [['Dry Dock 2', true], ['Paint Shop', false]] as const) {
    await page.getByRole('button', { name: 'Add location' }).click();
    await openRow(page).getByPlaceholder('e.g. Bay 3').fill(name);
    if (shipboard) await openRow(page).getByRole('checkbox').check();
    await openRow(page).getByRole('button', { name: 'Save' }).click();
    await expect(toast(page).last()).toContainText('Saved');
  }
  await page.reload();
  await expect(cells(rowWith(page, 'Dry Dock 2')).nth(1)).toHaveText('Yes');
  await expect(cells(rowWith(page, 'Paint Shop')).nth(1)).toHaveText('No');

  await openJoint(page, FIT_JOINT);
  const location = fabricationInput(page, 'Location');
  await location.selectOption({ label: 'Paint Shop' });
  await expect(fabricationInput(page, 'Level/Deck')).toHaveCount(0);
  await location.selectOption({ label: 'Dry Dock 2' });
  await expect(fabricationInput(page, 'Level/Deck')).toBeVisible();

  await page.goto('/admin/locations');
  await rowWith(page, 'Paint Shop').getByRole('button', { name: 'Delete Paint Shop' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rowWith(page, 'Paint Shop')).toHaveCount(0);
  await openJoint(page, FIT_JOINT);
  expect(await optionTexts(fabricationInput(page, 'Location'))).not.toContain('Paint Shop');
});

test('Joint Designs: a new design (code typed in full) fills Revised Joint Design; Cancel drops a new row; Delete removes it', async ({ page }) => {
  await page.goto('/admin/joint-designs');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add joint design' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add joint design' }).click();
  const [code, label, description] = [0, 1, 2].map(i => openRow(page).locator('input[type=text]').nth(i));
  await code.pressSequentially('x-90');
  await expect(code).toHaveValue('x-90');
  await label.fill('X-90');
  await description.fill('Test groove');
  await openRow(page).getByRole('checkbox').first().check();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Joint design saved');
  await page.reload();
  const saved = rowWith(page, 'X-90');
  await expect(cells(saved).nth(0)).toHaveText('x-90');
  await expect(cells(saved).nth(3)).toHaveText('Yes');

  /* a saved design's Code and Label can't be renamed; Description still can */
  await saved.getByRole('button', { name: 'Edit X-90' }).click();
  await expect(cells(openRow(page)).nth(0)).toHaveText('x-90');
  await expect(cells(openRow(page)).nth(1)).toHaveText('X-90');
  await expect(openRow(page).locator('input[type=text]')).toHaveCount(1);
  await openRow(page).locator('input[type=text]').fill('Test groove, edited');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(cells(rowWith(page, 'X-90')).nth(2)).toHaveText('Test groove, edited');

  await openJoint(page, FIT_JOINT);
  const revised = fabricationInput(page, 'Revised Joint Design');
  expect((await optionTexts(revised)).some(o => o.startsWith('X-90'))).toBe(true);

  await page.goto('/admin/joint-designs');
  await rowWith(page, 'X-90').getByRole('button', { name: 'Delete X-90' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rowWith(page, 'X-90')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(before);
});

test('Inspection Procedures, Penetrant Types, Locations, Joint Designs: Save refuses a row missing a required value or matching another row (case ignored)', async ({ page }) => {
  /* each page: Add, then [fill one required box (or none), the message Save gives] */
  const pages: { url: string; add: string; steps: [((row: Locator) => Promise<void>) | null, string][] }[] = [
    { url: '/admin/inspection-procedures', add: 'Add inspection procedure', steps: [
      [null, 'Select a Type and enter a Procedure'],
      [row => row.getByRole('combobox').selectOption('PT'), 'Select a Type and enter a Procedure'],
      [async row => { await row.getByRole('combobox').selectOption('RT'); await row.getByPlaceholder('e.g. ASME Sec V').fill('astm e1032'); },
        'Inspection procedure already exists'],
    ] },
    { url: '/admin/penetrant-types', add: 'Add penetrant', steps: [
      [null, 'Enter a Type and a Manufacturer'],
      [row => row.getByPlaceholder('e.g. Magnaflux').fill('Acme Labs'), 'Enter a Type and a Manufacturer'],
      [async row => { await row.getByPlaceholder('e.g. Type I - Fluorescent').fill('type i - fluorescent'); await row.getByPlaceholder('e.g. Magnaflux').fill('Magnaflux '); },
        'Penetrant already exists'],
    ] },
    { url: '/admin/locations', add: 'Add location', steps: [
      [row => row.getByPlaceholder('e.g. Bay 3').fill('   '), 'Enter a location name'],
      [row => row.getByPlaceholder('e.g. Bay 3').fill('ship'), 'Location already exists'],
    ] },
    { url: '/admin/joint-designs', add: 'Add joint design', steps: [
      [null, 'Enter a Code and a Label'],
      [row => row.locator('input[type=text]').nth(2).fill('Test groove'), 'Enter a Code and a Label'],
      [row => row.locator('input[type=text]').nth(0).pressSequentially('C-18'), 'Enter a Code and a Label'],
      [row => row.locator('input[type=text]').nth(1).fill('X-91'), 'Joint design code already exists'],
      [async row => { await row.locator('input[type=text]').nth(0).fill('x-91'); await row.locator('input[type=text]').nth(1).fill('c-18'); },
        'Joint design label already exists'],
    ] },
  ];
  for (const { url, add, steps } of pages) {
    await page.goto(url);
    const before = await rows(page).count();
    await page.getByRole('button', { name: add }).click();
    for (const [fill, message] of steps) {
      if (fill) await fill(openRow(page));
      await openRow(page).getByRole('button', { name: 'Save' }).click();
      await expect(toast(page).last()).toContainText(message);
      await expect(openRow(page)).toHaveCount(1);
    }
    await page.reload();
    await expect(rows(page)).toHaveCount(before);
  }

  /* Joint Designs: a half-filled new row is not stored when another row is deleted meanwhile */
  await page.goto('/admin/joint-designs');
  const before = await rows(page).count();
  const last = rows(page).last();
  const lastLabel = (await cells(last).nth(1).innerText()).trim();
  await page.getByRole('button', { name: 'Add joint design' }).click();
  await openRow(page).locator('input[type=text]').nth(0).pressSequentially('x-92');
  await last.getByRole('button', { name: `Delete ${lastLabel}` }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rows(page)).toHaveCount(before - 1);
  await expect(rowWith(page, 'x-92')).toHaveCount(0);
});

test('Material Traceability: blank and duplicate values refused; an MCL that requires traceability makes its MIC required', async ({ page }) => {
  await page.goto('/admin/material-traceability');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add MCL value' }).click();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Enter an MCL value');
  await openRow(page).getByPlaceholder('e.g. STD').fill('MC-I');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('MCL value already exists');
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  /* the Fit joint: MCL 1 is MC-I (traceability), MCL 2 is STD (none) */
  await openJoint(page, FIT_JOINT);
  await expect(fabricationPanel(page).getByLabel('Joining Item MIC*', { exact: true })).toBeVisible();
  await expect(fabricationPanel(page).getByLabel('Join To Item MIC', { exact: true })).toBeVisible();

  await page.goto('/admin/material-traceability');
  await rowWith(page, 'STD').getByRole('button', { name: 'Edit' }).click();
  await openRow(page).getByRole('checkbox', { name: 'Requires Traceability' }).check();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(cells(rowWith(page, 'STD')).nth(1)).toHaveText('Yes');
  await openJoint(page, FIT_JOINT);
  await expect(fabricationPanel(page).getByLabel('Join To Item MIC*', { exact: true })).toBeVisible();

  /* a new value is kept; Delete removes it */
  await page.goto('/admin/material-traceability');
  await page.getByRole('button', { name: 'Add MCL value' }).click();
  await openRow(page).getByPlaceholder('e.g. STD').fill('MC-II');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(cells(rowWith(page, 'MC-II')).nth(1)).toHaveText('Yes');
  await rowWith(page, 'MC-II').getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rowWith(page, 'MC-II')).toHaveCount(0);
});

test('Material Classification: blank and duplicate codes refused, a saved code can\'t be renamed; Titanium drives the qualification check', async ({ page }) => {
  await page.goto('/admin/material-classification');
  const before = await rows(page).count();
  await page.getByRole('button', { name: 'Add material code' }).click();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Enter a material code');
  await openRow(page).getByPlaceholder('e.g. 02-CS').fill('60-TICP');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Material code already exists');
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(rows(page)).toHaveCount(before);

  /* the joint's Join To material 60-TICP is titanium, so PT needs TIWELD1 (SELF holds it) */
  const qualCheck = (p: Page) =>
    signoffPanel(p).locator('label.stage-field').filter({ hasText: 'Qualification Check' }).locator('.stage-readonly-value');
  await ptForm(page);
  await expect(qualCheck(page)).toContainText('TIWELD1');

  await page.goto('/admin/material-classification');
  await rowWith(page, '60-TICP').getByRole('button', { name: 'Edit' }).click();
  await expect(openRow(page).getByRole('textbox')).toHaveCount(0);
  await openRow(page).getByRole('checkbox', { name: 'Titanium' }).uncheck();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(cells(rowWith(page, '60-TICP')).nth(3)).toHaveText('No');
  await ptForm(page);
  await expect(qualCheck(page)).toHaveText(/^Passed/);
  await expect(qualCheck(page)).not.toContainText('TIWELD1');

  /* a new code is kept; Delete removes it */
  await page.goto('/admin/material-classification');
  await page.getByRole('button', { name: 'Add material code' }).click();
  await openRow(page).getByPlaceholder('e.g. 02-CS').fill('70-TEST');
  await openRow(page).getByRole('checkbox', { name: 'Austenitic' }).check();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(cells(rowWith(page, '70-TEST')).nth(2)).toHaveText('Yes');
  await rowWith(page, '70-TEST').getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(rowWith(page, '70-TEST')).toHaveCount(0);
});
