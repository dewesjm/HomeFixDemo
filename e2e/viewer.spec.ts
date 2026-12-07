import { test, expect } from '@playwright/test';
import { STORAGE } from '../src/app/data/storage-keys';
import { FIT_JOINT, TACK_JOINT, historyPath, jointUrl, fabricationInput, fillAndLeave, pipeWeldingRow, signAndConfirm, signoffPanel, typeSelect } from './support/joint-page';

test('View as and saved group personas determine Pipe Welding queues', async ({ page }) => {
  await page.goto('/pipe-welding');
  const role = page.getByRole('combobox', { name: 'Role', exact: true });
  await expect(role.locator('option:checked')).toHaveText('View All');

  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Bob (Fitter)' });
  await expect(role.locator('option')).toHaveText(['Fitting', 'View All']);
  await expect(role.locator('option:checked')).toHaveText('Fitting');

  await page.getByLabel('View as').selectOption({ label: 'Developer' });
  await page.goto('/admin/groups');
  const fitting = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Fitters who handle Fit.', exact: true }) });
  await fitting.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('checkbox', { name: 'Welding', exact: true }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await page.goto('/pipe-welding');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Bob (Fitter)' });
  await expect(role.locator('option')).toHaveText(['Fitting', 'Welding', 'View All']);
  await expect(role.locator('option:checked')).toHaveText('Fitting');
});

test('Developer and Administrator share queues while Services requires Developer', async ({ page }) => {
  await page.goto('/admin/services');
  const tester = page.locator('app-service-tester-panel');
  await expect(tester).toBeVisible();

  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Alex (Administrator)' });
  await expect(tester).toHaveCount(0);
  await page.goto('/admin/services');
  await expect(page).toHaveURL(/\/pipe-welding$/);
  const role = page.getByRole('combobox', { name: 'Role', exact: true });
  await expect(role.locator('option')).toHaveCount(9);
  await expect(role.locator('option:checked')).toHaveText('View All');

  await page.goto('/admin/groups');
  await expect(page.getByRole('heading', { name: 'Groups' })).toBeVisible();
  const group = (name: string) =>
    page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
  await expect(group('Developer').getByText('API access', { exact: true })).toBeVisible();
  await expect(group('Administrators').getByText('API access', { exact: true })).toHaveCount(0);
});

test('View can read joints and use each History permission independently', async ({ page }) => {
  await page.goto('/pipe-welding');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Casey (View)' });
  await page.getByRole('button', { name: 'User menu' }).click();

  await page.getByRole('button', { name: 'Details' }).first().click();
  await expect(page.getByRole('heading', { name: 'Joint details' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Signoff', exact: true })).toHaveCount(0);

  await page.goto('/admin/groups');
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await page.getByRole('button', { name: 'History' }).first().click();
  await expect(page).toHaveURL(/\/history\/jobs\//);
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deprogress', exact: true })).toHaveCount(0);
  const scopedHistory = page.url();

  await page.goto('/history');
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  // Use the same persisted group rows that the in-app editor writes.
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify([
      { id: 'g10', name: 'View', description: '', personas: [], allowed: ['view', 'pipe:joint-details', 'pipe:joint-history'] },
    ]));
  }, STORAGE.adminGroups);
  await page.reload();
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await expect(page.locator('nav.topnav a[href="/history"]')).toHaveCount(0);
  await page.goto(scopedHistory);
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await expect(page.getByPlaceholder(/Search XREFID, drawing, joint or order/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page).toHaveURL(/\/history\/jobs\//);
});

test('Fitter can sign Fit, then Deprogress and Correct it from joint History, with separate Weld Build-Up access', async ({ page }) => {
  await page.goto('/pipe-welding');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Bob (Fitter)' });
  await page.goto('/history');
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await page.goto('/admin/groups');
  await expect(page).toHaveURL(/\/pipe-welding$/);

  const role = page.getByRole('combobox', { name: 'Role', exact: true });
  await role.selectOption({ label: 'View All' });
  const row = await pipeWeldingRow(page, FIT_JOINT);
  await row.getByRole('button', { name: 'Details' }).click();
  await expect(page.getByRole('heading', { name: 'Joint details' })).toBeVisible();
  await expect(typeSelect(page).getByRole('option', { name: 'Weld Build-Up' })).toHaveCount(0);
  await fillAndLeave(fabricationInput(page, 'Actual Thickness'), '0.5');
  const panel = signoffPanel(page);
  await panel.getByRole('combobox', { name: 'Backing Ring Type*' }).selectOption({ label: 'Standard' });
  await fillAndLeave(panel.getByRole('textbox', { name: 'Backing Ring MIC*' }), '123A-4567-890-1');
  await signAndConfirm(page);

  await page.goto(jointUrl(FIT_JOINT));
  await expect(page.locator('.page-header')).toContainText('Routing: Tack');
  await expect(fabricationInput(page, 'Actual Thickness')).toHaveValue('0.5');
  await expect(panel.getByRole('button', { name: 'Signoff', exact: true })).toHaveCount(0);
  await page.goto('/pipe-welding');
  await role.selectOption({ label: 'View All' });
  await (await pipeWeldingRow(page, FIT_JOINT)).getByRole('button', { name: 'History' }).click();
  await expect(page).toHaveURL(/\/history\/jobs\//);
  await expect(page.locator('main')).toContainText('Fit - Signed off');
  /* edit users Deprogress joints that aren't Sold, and Correct what they could sign */
  const fitRow = page.getByRole('row').filter({ hasText: 'Fit - Signed off' });
  await expect(fitRow.getByRole('button', { name: 'Deprogress', exact: true })).toBeEnabled();
  await expect(fitRow.getByRole('button', { name: 'Correct', exact: true })).toBeEnabled();
});

test('Welding can sign Weld Build-Up and Tack, then Deprogress and Correct Tack from History', async ({ page }) => {
  await page.goto('/pipe-welding');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Jordan (Welder)' });
  await expect(page.getByRole('combobox', { name: 'Role', exact: true }).locator('option:checked')).toHaveText('Welding');
  const nav = page.locator('nav.topnav');
  await expect(nav.locator('summary[title="Admin"], a[href="/makeup"]')).toHaveCount(0);
  await expect(nav.locator('a[href="/history"]')).toHaveCount(1);

  await page.goto(jointUrl(FIT_JOINT));
  const panel = signoffPanel(page);
  const signoff = panel.getByRole('button', { name: 'Signoff', exact: true });
  await expect(signoff).toBeDisabled();
  await expect(typeSelect(page).getByRole('option', { name: 'Fit', exact: true })).toHaveCount(0);
  await expect(typeSelect(page).locator('option:checked')).toHaveText('Select a Type…');
  await expect(fabricationInput(page, 'Actual Thickness')).toBeEditable();
  await typeSelect(page).selectOption({ label: 'Weld Build-Up' });
  await expect(signoff).toBeEnabled();

  await page.goto(jointUrl(TACK_JOINT));
  for (const [field, value] of [['Actual PH Min', '100'], ['Actual PH Max', '200'], ['Actual IP Min', '100'], ['Actual IP Max', '200']]) {
    await fillAndLeave(panel.getByRole('textbox', { name: `${field}*` }), value);
  }
  await signAndConfirm(page);
  await page.goto('/pipe-welding');
  await page.getByRole('combobox', { name: 'Role', exact: true }).selectOption({ label: 'View All' });
  await (await pipeWeldingRow(page, TACK_JOINT)).getByRole('button', { name: 'History' }).click();
  const tackRow = page.getByRole('row').filter({ hasText: 'Tack - Signed off' });
  await expect(tackRow.getByRole('button', { name: 'Deprogress', exact: true })).toBeEnabled();
  await expect(tackRow.getByRole('button', { name: 'Correct', exact: true })).toBeEnabled();
  /* Fit was signed as Fit, which welders can't sign: its Correct is greyed out */
  const fitRow = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Fit', exact: true }) });
  await expect(fitRow.getByRole('button', { name: 'Correct', exact: true })).toBeDisabled();
  await expect(page.getByText('Requires Deprogress access.', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Requires correction access.', { exact: true })).toHaveCount(0);

  await page.goto('/admin/groups');
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await page.goto('/makeup');
  await expect(page).toHaveURL(/\/pipe-welding$/);
});

test('Makeup Changes keeps date changes and removals, and View reviews them read-only', async ({ page }) => {
  await page.goto('/pipe-welding');
  const avatar = page.getByRole('button', { name: 'User menu' });
  await avatar.click();
  await page.getByLabel('View as').selectOption('foreman');
  await page.goto('/makeup');
  const upcoming = page.getByRole('row', { name: /142637 · Drew Palmer/ });
  await upcoming.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(upcoming).toHaveCount(0);

  await avatar.click();
  await page.getByLabel('View as').selectOption('view');
  const nav = page.locator('nav.topnav');
  await nav.getByRole('link', { name: 'Makeup', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Makeup' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add makeup' })).toHaveCount(0);
  await expect(page.getByRole('row', { name: /58142 · Casey Merritt/ }).getByRole('button')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Changes' }).click();
  await expect(page.getByRole('tab', { name: 'Changes' })).toHaveAttribute('aria-selected', 'true');
  const removed = page.getByRole('row').filter({ hasText: 'Drew Palmer' }).filter({ hasText: 'Removed' });
  await expect(removed).toHaveCount(1);
  await expect(removed).toContainText('Morgan');
  await expect(page.getByRole('row').filter({ hasText: 'Avery Lin' }).filter({ hasText: 'Removed' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Taylor Bell' }).filter({ hasText: 'Dates changed' })).toHaveCount(1);
});

test('a new Signoff Type generates a grant that can be saved and renamed', async ({ page }) => {
  await page.goto('/admin/signoff-types');
  await page.getByRole('button', { name: 'Add type' }).click();
  await page.getByPlaceholder('Name', { exact: true }).fill('Extra Fit Check');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await page.goto('/admin/groups');
  const fitting = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Fitting', exact: true }) });
  await fitting.getByRole('button', { name: 'Edit' }).click();
  const grant = fitting.getByRole('checkbox', { name: 'Sign Extra Fit Check', exact: true });
  await expect(grant).not.toBeChecked();
  await grant.check();
  await fitting.getByRole('button', { name: 'Save', exact: true }).click();

  await page.goto('/admin/signoff-types');
  await page.getByRole('row').filter({ hasText: 'Extra Fit Check' }).getByRole('button', { name: 'Edit' }).click();
  await page.getByPlaceholder('Name', { exact: true }).fill('Fit Review');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.goto('/admin/groups');
  await expect(fitting.getByText('Sign Fit Review', { exact: true })).toBeVisible();
});

test('Foreman can manage Makeup through Services and Riley can switch capacity', async ({ page }) => {
  await page.goto('/makeup');
  await expect(page.getByRole('heading', { name: 'Makeup' })).toBeVisible();
  const rileyStatus = page.getByRole('row', { name: /10238 · Riley Chen/ });
  await expect(rileyStatus.getByRole('cell', { name: '30511 · Morgan' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add makeup' })).toHaveCount(0);
  const avatar = page.getByRole('button', { name: 'User menu' });
  await avatar.click();
  const viewAs = page.getByLabel('View as');
  await expect(viewAs.locator('option')).toHaveCount(13);
  await viewAs.selectOption('foreman');
  await page.goto('/makeup');
  await expect(page.getByRole('heading', { name: 'Makeup' })).toBeVisible();
  await expect(page.getByRole('row', { name: /58142 · Casey Merritt/ })).toContainText('Active');
  await expect(page.getByRole('row', { name: /Drew Palmer/ })).toContainText('Upcoming');
  const expiredExample = page.getByRole('row', { name: /68319 · Jamie Rowan/ });
  await expect(expiredExample).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Show inactive/ }).check();
  await expect(expiredExample).toContainText('Inactive');
  await expect(expiredExample).not.toContainText('Sample');
  await expect(expiredExample.getByRole('button')).toHaveCount(0);
  const activeExample = page.getByRole('row', { name: /58142 · Casey Merritt/ });
  await expect(activeExample.getByRole('cell', { name: '30511 · Morgan' })).toBeVisible();
  await activeExample.getByRole('button', { name: 'Edit dates' }).click();
  const endInput = activeExample.locator('input[type="date"]').nth(1);
  const oldEnd = await endInput.inputValue();
  const newEnd = new Date(oldEnd + 'T00:00:00Z');
  newEnd.setUTCDate(newEnd.getUTCDate() + 1);
  const savedEnd = newEnd.toISOString().slice(0, 10);
  await endInput.fill(savedEnd);
  await activeExample.getByRole('button', { name: 'Save' }).click();
  await expect(endInput).toHaveCount(0);
  const upcomingExample = page.getByRole('row', { name: /142637 · Drew Palmer/ });
  await upcomingExample.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(upcomingExample).toHaveCount(0);
  await page.reload();
  await expect(upcomingExample).toHaveCount(0);
  await activeExample.getByRole('button', { name: 'Edit dates' }).click();
  await expect(endInput).toHaveValue(savedEnd);
  await activeExample.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Add makeup' }).click();
  await expect(page.getByRole('button', { name: 'From crew' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Services', exact: true })).toHaveCount(0);
  await page.goto('/admin/services');
  const operations = page.getByLabel('Operation');
  await expect(operations.locator('option')).toHaveText([
    'getMakeupStatuses (Read)', 'getMakeupHistory (Read)', 'addMakeupStatus (Write)', 'updateMakeupStatus (Write)', 'removeMakeupStatus (Write)',
  ]);
  await operations.selectOption('removeMakeupStatus');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await operations.selectOption('addMakeupStatus');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await operations.selectOption('getMakeupStatuses');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.locator('pre').filter({ hasText: '"foremanId": "foreman"' })).toContainText('E10238');

  await avatar.click();
  await page.getByLabel('View as').selectOption('E10238');
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await page.getByRole('link', { name: 'Makeup', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Makeup' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Riley Chen/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add makeup' })).toHaveCount(0);
  await page.goto('/pipe-welding');
  const actingAs = page.getByRole('main').getByRole('combobox', { name: /Acting as/ });
  const role = page.getByRole('combobox', { name: 'Role', exact: true });
  await expect(actingAs.locator('option:checked')).toHaveText('Myself');
  await expect(role.locator('option')).toHaveText(['Fitting', 'View All']);
  await role.selectOption({ label: 'View All' });
  await actingAs.selectOption({ index: 1 });
  await expect(role.locator('option:checked')).toHaveText('Foreman');
  await expect(actingAs.locator('option:checked')).toHaveText(/Foreman for Morgan/);
  await actingAs.selectOption('');
  await expect(role.locator('option:checked')).toHaveText('Fitting');
});

test('Joint details has a History icon button for this joint, shown with the Joint History permission', async ({ page }) => {
  await page.goto('/pipe-welding');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Casey (View)' });
  await page.getByRole('button', { name: 'User menu' }).click();
  const viewGroup = (allowed: string[]) => page.evaluate(([key, list]) => {
    localStorage.setItem(key as string, JSON.stringify([{ id: 'g10', name: 'View', description: '', personas: [], allowed: list }]));
  }, [STORAGE.adminGroups, allowed] as const);

  await viewGroup(['view', 'pipe:joint-details', 'pipe:joint-history']);
  await page.goto(jointUrl(FIT_JOINT));
  const historyButton = page.getByRole('button', { name: "Open this joint's History" });
  await expect(historyButton).toHaveAttribute('title', "This joint's History");
  await historyButton.click();
  await expect(page).toHaveURL(historyPath(FIT_JOINT));
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();

  await viewGroup(['view', 'pipe:joint-details']);
  await page.goto(jointUrl(FIT_JOINT));
  await expect(page.getByRole('heading', { name: 'Joint details' })).toBeVisible();
  await expect(page.getByRole('button', { name: "Open this joint's History" })).toHaveCount(0);
});
