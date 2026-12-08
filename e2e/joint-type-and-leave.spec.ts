/* Type changes, which forms show References, and leaving the joint page with edits that were never signed. */
import { test, expect } from '@playwright/test';
import {
  FIT_JOINT, ROOT_MTPT_JOINT, ROOT_RT_JOINT, VT5X_JOINT, openJoint, expectRouting, fillAndLeave, signoffPanel, typeSelect,
  fabricationInput, signAndConfirm, openHistory,
} from './support/joint-page';

test('changing Type clears what was entered and loads the new Type\'s form', async ({ page }) => {
  await openJoint(page, FIT_JOINT);
  const panel = signoffPanel(page);
  const mic = panel.getByRole('textbox', { name: 'Backing Ring MIC*' });
  await fillAndLeave(mic, '123A-4567-890-1');

  await typeSelect(page).selectOption({ label: 'Weld Build-Up' });
  await expect(mic).toHaveCount(0);
  await expect(panel.getByText('Affected Item', { exact: true })).toBeVisible();
  /* the joint's Joining Item, filled from the joint and read-only */
  const item = panel.getByRole('textbox', { name: 'Joining Item', exact: true });
  await expect(item).toBeDisabled();
  await expect(item).not.toHaveValue('');
  await expect(panel.getByRole('textbox', { name: 'Actual PH Min*' })).toBeVisible();

  await typeSelect(page).selectOption({ label: 'Fit' });
  await expect(panel.getByRole('textbox', { name: 'Backing Ring MIC*' })).toHaveValue('');
  await expect(panel.getByText('Affected Item', { exact: true })).toHaveCount(0);
});

test('leaving with unsigned edits: Stay keeps them, Leave discards them', async ({ page }) => {
  await openJoint(page, FIT_JOINT);
  const mic = signoffPanel(page).getByRole('textbox', { name: 'Backing Ring MIC*' });
  await fillAndLeave(mic, '123A-4567-890-1');

  await page.getByText('← Back').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Unsaved changes' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/jobs\//);
  await expect(mic).toHaveValue('123A-4567-890-1');

  await page.getByText('← Back').click();
  await dialog.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/pipe-welding$/);

  await openJoint(page, FIT_JOINT);
  await expectRouting(page, 'Fit');
  await expect(signoffPanel(page).getByRole('textbox', { name: 'Backing Ring MIC*' })).toHaveValue('');
});

test('leaving without edits asks nothing', async ({ page }) => {
  await openJoint(page, FIT_JOINT);
  await page.getByText('← Back').click();
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('reloading with unsigned edits shows the browser leave warning and loses them; without edits there is none', async ({ page }) => {
  const warnings: string[] = [];
  page.on('dialog', d => { warnings.push(d.type()); void d.accept(); });

  await openJoint(page, FIT_JOINT);
  await page.reload();
  expect(warnings).toEqual([]);

  await fillAndLeave(signoffPanel(page).getByRole('textbox', { name: 'Backing Ring MIC*' }), '123A-4567-890-1');
  await fillAndLeave(fabricationInput(page, 'Actual Thickness'), '0.5');
  await page.reload();
  expect(warnings).toEqual(['beforeunload']);
  /* going ahead loses the edits: nothing is saved until it is signed */
  await expect(signoffPanel(page).getByRole('textbox', { name: 'Backing Ring MIC*' })).toHaveValue('');
  await expect(fabricationInput(page, 'Actual Thickness')).not.toHaveValue('0.5');
});

/* On this joint code IA asks ID accessible above the Type; its Attribute Code Exceptions row has "Keep the answer when
   the Type changes" ticked, so a Type change keeps the answer and blanks the rest of the form. */
test('changing an NDT Type keeps the ID accessible answer and blanks the rest of the form', async ({ page }) => {
  await openJoint(page, ROOT_MTPT_JOINT);
  const panel = signoffPanel(page);
  const idAccessible = panel.getByRole('combobox', { name: /^Inner surface of the weld \/ ID is accessible\*?$/ });
  const procedure = panel.getByRole('combobox', { name: 'Procedure Used for Inspection*' });
  await idAccessible.selectOption('Yes');
  await typeSelect(page).selectOption({ label: 'PT' });
  await procedure.selectOption({ label: 'ASTM E165' });
  await panel.getByRole('combobox', { name: 'Penetrant Manufacturer' }).selectOption({ label: 'Magnaflux' });

  await typeSelect(page).selectOption({ label: 'MT' });
  await expect(idAccessible.locator('option:checked')).toHaveText('Yes');
  await expect(procedure).toHaveValue('');
  await expect(procedure.getByRole('option', { name: 'ASTM E709' })).toHaveCount(1);
  await expect(panel.getByRole('combobox', { name: 'Penetrant Manufacturer' })).toHaveCount(0);

  await typeSelect(page).selectOption({ label: 'PT' });
  await expect(idAccessible.locator('option:checked')).toHaveText('Yes');
  await expect(panel.getByRole('combobox', { name: 'Penetrant Manufacturer' })).toHaveValue('');
});

test('with Keep the answer when the Type changes unticked on the code row, a Type change clears ID accessible', async ({ page }) => {
  await page.goto('/admin/attribute-code-exceptions');
  /* this joint is on the NQC Root NDT MT/PT routing, which has its own row */
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'IA PT/MT ID IF ACCESS', exact: true }) })
    .filter({ has: page.getByRole('cell', { name: 'NQC Root NDT MT/PT', exact: true }) });
  await expect(row).toContainText('Kept when the Type changes');
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  /* while edited, the row's cells are boxes */
  const editing = page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Save', exact: true }) });
  await editing.getByRole('checkbox', { name: 'Keep the answer when the Type changes' }).uncheck();
  await editing.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row).not.toContainText('Kept when the Type changes');

  await openJoint(page, ROOT_MTPT_JOINT);
  const idAccessible = signoffPanel(page).getByRole('combobox', { name: /^Inner surface of the weld \/ ID is accessible\*?$/ });
  await idAccessible.selectOption('Yes');
  await typeSelect(page).selectOption({ label: 'PT' });
  await expect(idAccessible).toHaveValue('');
});

/* IR's rows ask ID accessible above the Type and allow PT and MT only with Yes, each by its own condition */
test('Attribute Code Exceptions: a Type allowed when condition is edited per Type and saved with the row', async ({ page }) => {
  await page.goto('/admin/attribute-code-exceptions');
  const search = page.getByPlaceholder('Search codes or routings…');
  await search.fill('IN LIEU OF RT');
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'IR PT/MT ID IN LIEU OF RT IF ACCESSIBLE', exact: true }) })
    .filter({ has: page.getByRole('cell', { name: 'Root NDT RT/UT', exact: true }) });
  await expect(row).toContainText('Inner surface of the weld / ID is accessible; Kept when the Type changes');
  await expect(row).toContainText('PT: This routing: Inner surface of the weld / ID is accessible is Yes');
  await expect(row).toContainText('MT: This routing: Inner surface of the weld / ID is accessible is Yes');
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const editing = page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Save', exact: true }) });
  await expect(editing.getByRole('combobox', { name: 'Asks before the Type' })).toHaveValue('idAccessible');
  /* the first Type's editor is PT's: take its clause out */
  await editing.getByText('PT allowed when', { exact: true }).locator('..').getByRole('button', { name: 'Remove clause' }).click();
  await editing.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row).not.toContainText('PT: This routing');
  await expect(row).toContainText('MT: This routing: Inner surface of the weld / ID is accessible is Yes');
  await page.reload();
  await search.fill('IN LIEU OF RT');
  await expect(row).toContainText('MT: This routing');
  await expect(row).not.toContainText('PT: This routing');
});

test('References show on RT and not on MT, PT or VT/5X forms', async ({ page }) => {
  const references = () => signoffPanel(page).getByText('References', { exact: true });
  await openJoint(page, ROOT_RT_JOINT);
  await typeSelect(page).selectOption({ label: 'RT' });
  await expect(references()).toBeVisible();

  await openJoint(page, ROOT_MTPT_JOINT);
  for (const type of ['PT', 'MT']) {
    await typeSelect(page).selectOption({ label: type });
    await expect(signoffPanel(page).getByRole('combobox', { name: 'Procedure Used for Inspection*' })).toBeVisible();
    await expect(references(), type).toHaveCount(0);
  }

  await openJoint(page, VT5X_JOINT);
  await expectRouting(page, 'Root NDT 5X/VT');
  await typeSelect(page).selectOption({ index: 1 });
  await expect(signoffPanel(page).getByRole('radio', { name: 'SAT', exact: true })).toBeVisible();
  await expect(references()).toHaveCount(0);
});

test('Leave discards only the unsigned edits: an earlier signoff stays signed', async ({ page }) => {
  await openJoint(page, FIT_JOINT);
  await signoffPanel(page).getByRole('combobox', { name: 'Backing Ring Type*' }).selectOption({ label: 'Standard' });
  await fillAndLeave(signoffPanel(page).getByRole('textbox', { name: 'Backing Ring MIC*' }), '123A-4567-890-1');
  await signAndConfirm(page);

  await openJoint(page, FIT_JOINT);
  await expectRouting(page, 'Tack');
  const actual = signoffPanel(page).getByRole('textbox', { name: 'Actual PH Min*' });
  await fillAndLeave(actual, '100');
  await page.getByText('← Back').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/pipe-welding$/);

  await openJoint(page, FIT_JOINT);
  await expectRouting(page, 'Tack');
  await expect(actual).toHaveValue('');
  await openHistory(page, FIT_JOINT);
  await expect(page.locator('main')).toContainText('Fit - Signed off');
  await expect(page.locator('main')).toContainText('123A-4567-890-1');
});
