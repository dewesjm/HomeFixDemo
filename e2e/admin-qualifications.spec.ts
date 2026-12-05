/* Admin > Qualifications, driven through its page and checked on the joint page's Qualification Check. Each test
   starts from the seed (fresh browser context): SELF holds CNTRLMTL1, SSWELD1, VTINSP1 and TIWELD1, and every
   seeded requirement passes. The joint used is at Root NDT MT/PT on hull S8371 (Types PT and MT); with deviations
   off (the seed), a failed check locks the form. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { ROOT_MTPT_JOINT, openJoint, signoffPanel, typeSelect } from './support/joint-page';
import { toast, confirmDelete, typeValue } from './support/admin-page';

const QUALS = '/admin/qualifications';

/* the Add / Edit dialog */
const editingRow = (page: Page) => page.getByRole('dialog');
/* a saved row by its When text */
const rowWhen = (page: Page, when: string) =>
  page.locator('tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^\\s*${when}\\s*$`) }) });
const cells = (row: Locator) => row.locator('td');

/* the joint's Qualification Check value */
const qualCheck = (page: Page) =>
  signoffPanel(page).locator('label.stage-field').filter({ hasText: 'Qualification Check' }).locator('.stage-readonly-value');
const procedure = (page: Page) => signoffPanel(page).getByRole('combobox', { name: 'Procedure Used for Inspection*' });

/* adds a row When Hull is S8371 for this Type; the require list is left to the caller */
async function addHullRow(page: Page, type: string) {
  await page.getByRole('button', { name: 'Add requirement' }).click();
  const row = editingRow(page);
  await row.getByRole('combobox', { name: 'Field' }).selectOption({ label: 'Joint Details: Hull' });
  await typeValue(row.getByRole('textbox', { name: 'Value' }), ROOT_MTPT_JOINT.hull);
  await row.getByRole('combobox', { name: 'Signoff type' }).selectOption({ label: type });
  return row;
}
const addQual = (scope: Locator, qual: string) => scope.getByRole('combobox', { name: 'Add a qualification' }).last().selectOption(qual);

test('a requirement SELF lacks fails the check and locks the form on that Type only; holding it passes', async ({ page }) => {
  await page.goto(QUALS);
  await expect(page.getByText('fails 0 of')).toBeVisible();
  const row = await addHullRow(page, 'PT');
  await addQual(row, 'CNTRLMTL2');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');
  const saved = rowWhen(page, `Hull is ${ROOT_MTPT_JOINT.hull}`);
  await expect(cells(saved).nth(1)).toHaveText('PT');
  await expect(cells(saved).nth(2)).toHaveText('CNTRLMTL2');
  await expect(page.getByText('fails 1 of')).toBeVisible();

  await page.reload();
  await expect(cells(rowWhen(page, `Hull is ${ROOT_MTPT_JOINT.hull}`)).nth(2)).toHaveText('CNTRLMTL2');

  /* PT: failed, red, form locked and Signoff refused; Type stays pickable */
  await openJoint(page, ROOT_MTPT_JOINT);
  await typeSelect(page).selectOption({ label: 'PT' });
  await expect(qualCheck(page)).toHaveText('Failed, qualifications CNTRLMTL2 missing');
  await expect(qualCheck(page)).toHaveClass(/text-error/);
  await expect(procedure(page)).toBeDisabled();
  await signoffPanel(page).getByRole('button', { name: 'Signoff' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(signoffPanel(page)).toContainText('Qualification Check failed');

  /* MT: the row doesn't apply */
  await typeSelect(page).selectOption({ label: 'MT' });
  await expect(qualCheck(page)).toHaveText(/^Passed/);
  await expect(procedure(page)).toBeEnabled();

  /* SELF's row on Held qualifications gets CNTRLMTL2 */
  await page.goto(QUALS);
  await page.getByRole('tab', { name: 'Held qualifications' }).click();
  const user = rowWhen(page, 'SELF');
  await user.getByRole('button', { name: 'Edit' }).click();
  await expect(editingRow(page).getByText('Holds', { exact: true })).toBeVisible();
  await addQual(editingRow(page), 'CNTRLMTL2');
  await editingRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(cells(rowWhen(page, 'SELF')).nth(1)).toContainText('CNTRLMTL2');
  await page.getByRole('tab', { name: 'Requirements' }).click();
  await expect(page.getByText('fails 0 of')).toBeVisible();

  await openJoint(page, ROOT_MTPT_JOINT);
  await typeSelect(page).selectOption({ label: 'PT' });
  await expect(qualCheck(page)).toContainText('CNTRLMTL2');
  await expect(qualCheck(page)).toHaveText(/^Passed, qualifications .*, active$/);
  await expect(procedure(page)).toBeEnabled();
});

test('a row needs a value in every clause and a Signoff Type; Cancel drops a new row and restores an edited one', async ({ page }) => {
  await page.goto(QUALS);
  const before = await page.locator('tbody tr').count();

  await page.getByRole('button', { name: 'Add requirement' }).click();
  const row = editingRow(page);
  await row.getByRole('combobox', { name: 'Field' }).selectOption({ label: 'Joint Details: Hull' });
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Enter or select a value for every clause');
  await typeValue(row.getByRole('textbox', { name: 'Value' }), ROOT_MTPT_JOINT.hull);
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Pick a signoff type');

  await row.getByRole('button', { name: 'Cancel' }).click();
  await expect(editingRow(page)).toHaveCount(0);
  await expect(page.locator('tbody tr')).toHaveCount(before);

  /* the seeded VT row (an empty When reads Always) */
  const vt = rowWhen(page, 'Always').filter({ has: page.locator('td:nth-child(2)', { hasText: /^\s*VT\s*$/ }) });
  await expect(vt).toHaveCount(1);
  await vt.getByRole('button', { name: 'Edit' }).click();
  await expect(editingRow(page).getByText('Always', { exact: true })).toBeVisible();
  await editingRow(page).getByRole('button', { name: 'Remove VTINSP1' }).click();
  await addQual(editingRow(page), 'SSWELD2');
  await editingRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(cells(vt).nth(2)).toHaveText('VTINSP1');

  await page.reload();
  await expect(cells(vt).nth(2)).toHaveText('VTINSP1');
  await expect(page.locator('tbody tr')).toHaveCount(before);
});

test('nested Any of / All of requirements: an unmet OR group is named whole; a held branch passes', async ({ page }) => {
  await page.goto(QUALS);
  const row = await addHullRow(page, 'PT');
  /* Any of (OR): CNTRLMTL2 OR (SSWELD2 AND SSWELD3), none held */
  await row.getByRole('combobox', { name: 'Require all or any of these' }).first().selectOption('any');
  await addQual(row, 'CNTRLMTL2');
  await row.getByRole('button', { name: 'Add group' }).last().click();
  const group = row.locator('app-qual-group-editor app-qual-group-editor');
  await expect(group).toHaveCount(1);
  await group.getByRole('combobox', { name: 'Require all or any of these' }).selectOption('all');
  await addQual(group, 'SSWELD2');
  await addQual(group, 'SSWELD3');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');
  const saved = rowWhen(page, `Hull is ${ROOT_MTPT_JOINT.hull}`);
  await expect(cells(saved).nth(2)).toContainText('CNTRLMTL2');
  await expect(cells(saved).nth(2)).toContainText('SSWELD2');
  await expect(cells(saved).nth(2)).toContainText('SSWELD3');

  await openJoint(page, ROOT_MTPT_JOINT);
  await typeSelect(page).selectOption({ label: 'PT' });
  await expect(qualCheck(page)).toHaveText(/^Failed, qualifications .*CNTRLMTL2.*SSWELD2.*SSWELD3.* missing$/);

  /* the nested group becomes SSWELD1 (held), so the OR passes through it */
  await page.goto(QUALS);
  await rowWhen(page, `Hull is ${ROOT_MTPT_JOINT.hull}`).getByRole('button', { name: 'Edit' }).click();
  const nested = editingRow(page).locator('app-qual-group-editor app-qual-group-editor');
  await nested.getByRole('button', { name: 'Remove SSWELD2' }).click();
  await nested.getByRole('button', { name: 'Remove SSWELD3' }).click();
  await addQual(nested, 'SSWELD1');
  await editingRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');

  await openJoint(page, ROOT_MTPT_JOINT);
  await typeSelect(page).selectOption({ label: 'PT' });
  await expect(qualCheck(page)).toHaveText(/^Passed, qualifications .*SSWELD1.*, active$/);
});

test('deleting a requirement survives a reload and the joint passes again', async ({ page }) => {
  await page.goto(QUALS);
  const row = await addHullRow(page, 'PT');
  await addQual(row, 'CNTRLMTL2');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');

  const saved = rowWhen(page, `Hull is ${ROOT_MTPT_JOINT.hull}`);
  await saved.getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await expect(toast(page)).toContainText('Deleted');
  await expect(saved).toHaveCount(0);
  await expect(page.getByText('fails 0 of')).toBeVisible();

  await page.reload();
  await expect(rowWhen(page, `Hull is ${ROOT_MTPT_JOINT.hull}`)).toHaveCount(0);
  await openJoint(page, ROOT_MTPT_JOINT);
  await typeSelect(page).selectOption({ label: 'PT' });
  await expect(qualCheck(page)).toHaveText(/^Passed/);
  await expect(procedure(page)).toBeEnabled();
});

test('Held qualifications: add a user with quals, survives a reload; User is not offered on a requirement', async ({ page }) => {
  await page.goto(QUALS);
  await page.getByRole('button', { name: 'Add requirement' }).click();
  await expect(editingRow(page).getByRole('combobox', { name: 'Field' }).locator('option', { hasText: /^User$/ })).toHaveCount(0);
  await editingRow(page).getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('tab', { name: 'Held qualifications' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add user' }).click();
  const user = editingRow(page).getByRole('combobox', { name: 'User' });
  const person = (await user.locator('option').nth(1).textContent())!.trim();
  await user.selectOption({ label: person });
  await addQual(editingRow(page), 'SSWELD2');
  await editingRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Saved');
  await expect(cells(rowWhen(page, person)).nth(1)).toHaveText('SSWELD2');

  await page.reload();
  await page.getByRole('tab', { name: 'Held qualifications' }).click();
  await expect(cells(rowWhen(page, person)).nth(1)).toHaveText('SSWELD2');
  await rowWhen(page, person).getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await expect(page.locator('tbody tr')).toHaveCount(1);
});
