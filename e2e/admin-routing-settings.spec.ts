/* Admin > Routing Settings (Pipe), driven through its page and checked on the joint page. Each test starts from the
   seed (fresh browser context). The Fit joint's Routing panel lists its routings by Display Name; a joint's routing
   is calculated when its page opens, so an unsigned routing follows the current settings. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { FIT_JOINT, openJoint, routingPanel, fabricationPanel } from './support/joint-page';
import { toast, confirmDelete, typeValue } from './support/admin-page';

const SETTINGS = '/admin/routing-settings';

/* a routing's row, by its Routing name (shown as the description button while not editing) */
const routingRow = (page: Page, name: string) =>
  page.locator('tbody tr').filter({ has: page.getByRole('button', { name: `View or edit description for ${name}`, exact: true }) });
/* the row being edited (its name is a text box then) */
const editingRow = (page: Page) => page.locator('tbody tr').filter({ has: page.getByRole('textbox', { name: 'Routing name' }) });

const cells = (row: Locator) => row.locator('td');
const order = (row: Locator) => cells(row).nth(0).locator('span.tabular-nums');

async function startEdit(page: Page, name: string) {
  await routingRow(page, name).getByRole('button', { name: `Edit ${name}`, exact: true }).click();
  await expect(editingRow(page)).toHaveCount(1);
}
const saveRow = (page: Page) => editingRow(page).getByRole('button', { name: 'Save routing' }).click();
const cancelRow = (page: Page) => editingRow(page).getByRole('button', { name: 'Cancel routing changes' }).click();
/* the Included when cell's Edit button (its name carries the tooltip) */
const includedWhenEdit = (page: Page, name: string) =>
  cells(routingRow(page, name)).nth(3).getByRole('button', { name: /Edit$/ });

/* the routing names on the joint's Routing panel, in order */
async function panelRoutings(page: Page): Promise<string[]> {
  await expect(routingPanel(page)).toBeVisible();
  const lines = (await routingPanel(page).innerText()).split('\n').map(s => s.trim()).filter(Boolean);
  return lines.filter(s => s !== 'Routing' && !/^\d+$/.test(s));
}

test('a Display Name shows on the joint\'s Routing panel; blank falls back to the Routing name; Cancel restores', async ({ page }) => {
  await page.goto(SETTINGS);
  await startEdit(page, 'Tack');
  await editingRow(page).getByRole('textbox', { name: 'Display Name' }).fill('Tack Weld');
  await saveRow(page);
  await expect(toast(page)).toContainText('Routing saved');
  await expect(cells(routingRow(page, 'Tack')).nth(2)).toHaveText('Tack Weld');

  await page.reload();
  await expect(cells(routingRow(page, 'Tack')).nth(2)).toHaveText('Tack Weld');
  await openJoint(page, FIT_JOINT);
  expect(await panelRoutings(page)).toContain('Tack Weld');

  /* Cancel puts back what the row had */
  await page.goto(SETTINGS);
  await startEdit(page, 'Tack');
  await editingRow(page).getByRole('textbox', { name: 'Display Name' }).fill('Something else');
  await editingRow(page).getByRole('checkbox', { name: 'Fabrication editable' }).uncheck();
  await cancelRow(page);
  await expect(cells(routingRow(page, 'Tack')).nth(2)).toHaveText('Tack Weld');
  await expect(cells(routingRow(page, 'Tack')).nth(6)).toHaveText('Yes');

  /* cleared, it reads as the Routing name again */
  await startEdit(page, 'Tack');
  await editingRow(page).getByRole('textbox', { name: 'Display Name' }).fill('');
  await saveRow(page);
  await expect(cells(routingRow(page, 'Tack')).nth(2)).toHaveText('Tack');
  await openJoint(page, FIT_JOINT);
  const names = await panelRoutings(page);
  expect(names).toContain('Tack');
  expect(names).not.toContain('Tack Weld');
});

test('a routing name must be filled in and not taken (any case); Cancel drops a new row', async ({ page }) => {
  await page.goto(SETTINGS);
  const before = await page.locator('tbody tr').count();
  await page.getByRole('button', { name: 'Add numbered routing' }).click();
  await expect(editingRow(page)).toHaveCount(1);
  await expect(order(editingRow(page))).toHaveText('30');

  await saveRow(page);
  await expect(toast(page)).toContainText('Enter a routing name.');
  await editingRow(page).getByRole('textbox', { name: 'Routing name' }).fill('  fit-up INSP ');
  await saveRow(page);
  await expect(toast(page)).toContainText('A routing with this name already exists.');
  await expect(editingRow(page)).toHaveCount(1);

  await cancelRow(page);
  await expect(editingRow(page)).toHaveCount(0);
  await expect(page.locator('tbody tr')).toHaveCount(before);

  /* renaming an existing routing to another's name is refused too */
  await startEdit(page, 'Tack');
  await editingRow(page).getByRole('textbox', { name: 'Routing name' }).fill('root');
  await saveRow(page);
  await expect(toast(page)).toContainText('A routing with this name already exists.');
  await cancelRow(page);
  await expect(routingRow(page, 'Tack')).toHaveCount(1);
});

test('a new numbered routing is saved at the end of the order and survives a reload', async ({ page }) => {
  await page.goto(SETTINGS);
  await page.getByRole('button', { name: 'Add numbered routing' }).click();
  await editingRow(page).getByRole('textbox', { name: 'Routing name' }).fill('Paint Check');
  await editingRow(page).getByRole('combobox', { name: 'Persona' }).selectOption('Inspector');
  await saveRow(page);
  await expect(toast(page)).toContainText('Routing saved');

  await page.reload();
  const row = routingRow(page, 'Paint Check');
  await expect(order(row)).toHaveText('30');
  await expect(cells(row).nth(7)).toContainText('Inspector');
  await expect(cells(row).nth(3)).toContainText('Always');
});

test('Included when leaves a routing off a joint it doesn\'t match', async ({ page }) => {
  await page.goto(SETTINGS);
  await includedWhenEdit(page, 'Layer').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Included when: Layer' })).toBeVisible();
  await expect(cells(routingRow(page, 'Layer')).nth(3)).toContainText('Always');

  /* Cancel drops an added clause */
  await dialog.getByRole('button', { name: 'Add clause' }).first().click();
  await expect(dialog.getByRole('combobox', { name: 'Field' })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await includedWhenEdit(page, 'Layer').click();
  await expect(dialog.getByRole('combobox', { name: 'Field' })).toHaveCount(0);

  /* the Fit joint is on hull S4949 */
  await dialog.getByRole('button', { name: 'Add clause' }).first().click();
  await dialog.getByRole('combobox', { name: 'Field' }).selectOption({ label: 'Joint Details: Hull' });
  await dialog.getByRole('combobox', { name: 'Comparison' }).selectOption('is not');
  await typeValue(dialog.getByRole('textbox', { name: 'Value' }), 'S4949');
  await dialog.getByRole('button', { name: 'Save conditions' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(cells(routingRow(page, 'Layer')).nth(3)).toContainText('Hull is not S4949');

  await openJoint(page, FIT_JOINT);
  const names = await panelRoutings(page);
  expect(names).not.toContain('Layer');
  expect(names).toContain('Layer NDT 5X/VT');
});

test('Fabrication editable off locks the joint\'s Fabrication fields at that routing', async ({ page }) => {
  await openJoint(page, FIT_JOINT);
  const fields = fabricationPanel(page).locator('input, select');
  const total = await fields.count();
  await expect(fabricationPanel(page).locator('input:disabled, select:disabled')).toHaveCount(1);

  await page.goto(SETTINGS);
  await startEdit(page, 'Fit');
  await editingRow(page).getByRole('checkbox', { name: 'Fabrication editable' }).uncheck();
  await saveRow(page);
  await expect(cells(routingRow(page, 'Fit')).nth(6)).toHaveText('No');

  await openJoint(page, FIT_JOINT);
  await expect(fabricationPanel(page).locator('input:disabled, select:disabled')).toHaveCount(total);
});

test('Rejected when starts as Inspection Results is UNSAT; cleared in the reject dialog, the routing is never rejected', async ({ page }) => {
  await page.goto(SETTINGS);
  const reject = cells(routingRow(page, 'Root NDT 5X/VT')).nth(5);
  await expect(reject).toContainText('Rejected when: This routing: Inspection Results is UNSAT');
  await reject.getByRole('button', { name: /Edit when this routing is rejected/ }).click();
  const dialog = page.locator('dialog.modal-open').filter({ hasText: 'Reject rules: Root NDT 5X/VT' });
  await dialog.getByRole('button', { name: 'Remove clause' }).first().click();
  await expect(dialog).toContainText('Never rejected');
  await dialog.getByRole('button', { name: 'Save reject rules' }).click();
  await expect(toast(page)).toContainText('Reject rules saved');
  await expect(reject).toContainText('Never rejected');
  await page.reload();
  await expect(cells(routingRow(page, 'Root NDT 5X/VT')).nth(5)).toContainText('Never rejected');
});

test('the arrows swap a routing with its neighbor; the order survives a reload', async ({ page }) => {
  await page.goto(SETTINGS);
  await expect(order(routingRow(page, 'Tack'))).toHaveText('3');
  await expect(order(routingRow(page, 'Fit-Up Insp'))).toHaveText('4');

  await routingRow(page, 'Tack').getByRole('button', { name: 'Move Tack down' }).click();
  await expect(order(routingRow(page, 'Tack'))).toHaveText('4');
  await expect(order(routingRow(page, 'Fit-Up Insp'))).toHaveText('3');

  await page.reload();
  await expect(order(routingRow(page, 'Tack'))).toHaveText('4');
  await expect(order(routingRow(page, 'Fit-Up Insp'))).toHaveText('3');

  /* the first routing can't go up, the last numbered one can't go down */
  await expect(routingRow(page, 'Pre-Fit').getByRole('button', { name: 'Move Pre-Fit up' })).toBeDisabled();
  await expect(routingRow(page, 'Sold').getByRole('button', { name: 'Move Sold down' })).toBeDisabled();
});

test('a deleted numbered routing stays gone after a reload and leaves the joint; inserted ones can\'t be deleted', async ({ page }) => {
  await page.goto(SETTINGS);
  await expect(routingRow(page, 'Repair').getByRole('button', { name: 'Delete Repair' })).toBeDisabled();

  await routingRow(page, 'Layer').getByRole('button', { name: 'Delete Layer' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete Layer?');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(toast(page)).toContainText('Routing deleted');
  /* the rows after it move up one */
  await expect(order(routingRow(page, 'Layer NDT 5X/VT'))).toHaveText('15');

  await page.reload();
  await expect(routingRow(page, 'Layer')).toHaveCount(0);
  await expect(order(routingRow(page, 'Layer NDT 5X/VT'))).toHaveText('15');

  await openJoint(page, FIT_JOINT);
  const names = await panelRoutings(page);
  expect(names).not.toContain('Layer');
  expect(names).toContain('Layer NDT 5X/VT');
});
