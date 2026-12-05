/* Admin > Signoff Type Forms, driven through its page and checked on the joint page that draws the form. Each test
   starts from the seed (fresh browser context). The Fit joint's Fit form shows Type, Backing Ring Type and MIC
   (its joint design needs a backing ring), Defer Tack and Comments. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { FIT_JOINT, openJoint, signoffPanel, typeSelect } from './support/joint-page';
import { toast, button, rowNamed, confirmDelete, typeValue } from './support/admin-page';

const FORMS = '/admin/signoff-type-forms';

/* a Type's row (not the rows of its expanded field table) */
const formRow = (page: Page, type: string) =>
  page.locator('tbody tr').filter({ has: page.locator('td.font-semibold', { hasText: new RegExp(`^${type}$`) }) });

const dialog = (page: Page) => page.getByRole('dialog');

async function editForm(page: Page, type: string) {
  await button(formRow(page, type), 'Edit').click();
  await expect(dialog(page).getByRole('heading', { name: type, exact: true })).toBeVisible();
}

/* a field's entry in the edit window's field list, by its label (the Layout list above has no type badge) */
const field = (page: Page, label: string) => dialog(page).locator('div.border-b')
  .filter({ has: page.locator('span.text-sm.flex-1', { hasText: new RegExp(`^${label}\\s+(Text|Checkbox|Droplist)`) }) });

const required = (f: Locator) => f.locator('label', { hasText: 'Required' }).locator('select');
const errorMessage = (f: Locator) => f.locator('label', { hasText: 'Error message' }).locator('input');

async function save(page: Page) {
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(toast(page)).toContainText('Saved');
  await expect(dialog(page)).toHaveCount(0);
}

/* the joint form's Comments box; a required one reads "Comments*" */
const comments = (page: Page) => signoffPanel(page).getByRole('textbox', { name: /^Comments\*?$/ });
const deferTack = (page: Page) => signoffPanel(page).getByRole('checkbox', { name: 'Defer Tack' });

test('a Type\'s field rules table shows only while it is expanded', async ({ page }) => {
  await page.goto(FORMS);
  const rules = page.getByRole('table', { name: 'Fit field rules' });
  await expect(page.getByRole('columnheader', { name: 'Conditions' })).toHaveCount(0);
  await expect(formRow(page, 'Fit')).toContainText('Defer Tack');

  await page.getByRole('button', { name: 'Expand Fit', exact: true }).click();
  await expect(rules.getByRole('columnheader')).toHaveText(['Field', 'Conditions', 'Behaviors']);
  await expect(rules).toContainText('Comments');
  await expect(formRow(page, 'Fit')).toContainText(/\d+ fields/);

  await page.getByRole('button', { name: 'Collapse Fit', exact: true }).click();
  await expect(rules).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Conditions' })).toHaveCount(0);
});

test('a field made required with its own message stops the Fit signoff; a reload keeps it', async ({ page }) => {
  await page.goto(FORMS);
  await editForm(page, 'Fit');
  const c = field(page, 'Comments');
  await required(c).selectOption('Always');
  await expect(errorMessage(c)).toHaveAttribute('placeholder', /Comments/);
  await typeValue(errorMessage(c), 'Say what was fitted');
  await save(page);

  await page.reload();
  await editForm(page, 'Fit');
  await expect(required(field(page, 'Comments'))).toHaveValue('always');
  await expect(errorMessage(field(page, 'Comments'))).toHaveValue('Say what was fitted');

  await openJoint(page, FIT_JOINT);
  await expect(signoffPanel(page).getByRole('textbox', { name: 'Comments*' })).toBeVisible();
  await signoffPanel(page).getByRole('button', { name: 'Signoff' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(signoffPanel(page).locator('.field-error', { hasText: 'Say what was fitted' })).toHaveCount(1);
});

test('Required when and Show when follow the joint\'s details; a clause needs a value', async ({ page }) => {
  await page.goto(FORMS);
  await editForm(page, 'Fit');
  let c = field(page, 'Comments');

  /* the Fit joint is on hull S4949 */
  await required(c).selectOption('When…');
  const editor = c.locator('app-field-condition-editor');
  await expect(editor).toContainText('Required when');
  await editor.getByRole('button', { name: 'Add clause' }).click();
  await editor.getByRole('combobox', { name: 'Field' }).selectOption({ label: 'Joint Details: Hull' });
  await typeValue(editor.getByRole('textbox', { name: 'Value' }), 'S4949');
  await save(page);

  await openJoint(page, FIT_JOINT);
  await expect(signoffPanel(page).getByRole('textbox', { name: 'Comments*' })).toBeVisible();

  await page.goto(FORMS);
  await editForm(page, 'Fit');
  c = field(page, 'Comments');
  await expect(c.getByRole('button', { name: 'Required when joint Hull is S4949' })).toBeVisible();
  await c.getByRole('button', { name: 'Always shown' }).click();
  await expect(editor).toContainText('Show when');
  await editor.getByRole('button', { name: 'Add clause' }).click();
  await editor.getByRole('combobox', { name: 'Field' }).selectOption({ label: 'Joint Details: Hull' });
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(toast(page)).toContainText('Enter or select a value for every clause');

  await editor.getByRole('combobox', { name: 'Comparison' }).selectOption('is not');
  await typeValue(editor.getByRole('textbox', { name: 'Value' }), 'S4949');
  await save(page);

  await page.getByRole('button', { name: 'Expand Fit', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Fit field rules' })).toContainText('Hull is not S4949');

  await openJoint(page, FIT_JOINT);
  await expect(comments(page)).toHaveCount(0);
  await expect(deferTack(page)).toBeVisible();
});

test('a new Line number moves the field on the joint form; Cancel drops unsaved changes', async ({ page }) => {
  await page.goto(FORMS);
  await editForm(page, 'Fit');
  await field(page, 'Defer Tack').getByRole('checkbox').uncheck();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await editForm(page, 'Fit');
  await expect(field(page, 'Defer Tack').getByRole('checkbox')).toBeChecked();

  /* Comments onto line 1, beside Type */
  await typeValue(dialog(page).getByRole('spinbutton', { name: 'Line of Comments' }), '1');
  await save(page);

  await openJoint(page, FIT_JOINT);
  const type = await typeSelect(page).boundingBox();
  const box = await comments(page).boundingBox();
  const ring = await signoffPanel(page).getByRole('combobox', { name: /^Backing Ring Type/ }).boundingBox();
  expect(box!.x).toBeGreaterThan(type!.x);
  expect(box!.y).toBeLessThan(ring!.y);
});

test('Delete puts a seeded form back to its defaults, as does Reset all', async ({ page }) => {
  await page.goto(FORMS);
  await editForm(page, 'Fit');
  await field(page, 'Defer Tack').getByRole('checkbox').uncheck();
  await save(page);
  await expect(formRow(page, 'Fit')).not.toContainText('Defer Tack');
  await openJoint(page, FIT_JOINT);
  await expect(deferTack(page)).toHaveCount(0);

  await page.goto(FORMS);
  await button(formRow(page, 'Fit'), 'Delete').click();
  await expect(dialog(page)).toContainText('Fit (resets to defaults)');
  await confirmDelete(page);
  await expect(toast(page)).toContainText('Reset to defaults');
  await page.reload();
  await expect(formRow(page, 'Fit')).toContainText('Defer Tack');

  await editForm(page, 'Fit');
  await field(page, 'Defer Tack').getByRole('checkbox').uncheck();
  await save(page);
  await page.getByRole('button', { name: 'Reset all to defaults' }).click();
  await confirmDelete(page);
  await expect(formRow(page, 'Fit')).toContainText('Defer Tack');
  await openJoint(page, FIT_JOINT);
  await expect(deferTack(page)).toBeVisible();
});

test('a new form needs a Type, opens the existing one for a Type that has one, and draws a new Type\'s form', async ({ page }) => {
  /* a new Type, offered on Fit */
  await page.goto('/admin/signoff-types');
  await page.getByRole('button', { name: 'Add type' }).click();
  await page.getByPlaceholder('Name', { exact: true }).fill('Rework');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.goto('/admin/signoff-type-routing');
  await button(rowNamed(page, 'Fit'), 'Edit routing').click();
  const editing = page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Add option' }) });
  await editing.getByRole('button', { name: 'Add option' }).click();
  await editing.getByRole('combobox', { name: 'Type', exact: true }).last().selectOption({ label: 'Rework' });
  await button(editing, 'Save routing').click();
  await expect(toast(page)).toContainText('Saved');

  await page.goto(FORMS);
  await page.getByRole('button', { name: 'Add form' }).click();
  await expect(dialog(page).getByRole('heading', { name: 'New Definition' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(toast(page)).toContainText('Pick a type');

  const pick = dialog(page).getByRole('combobox', { name: 'Type' });
  await pick.selectOption({ label: 'Fit (has a definition)' });
  await expect(dialog(page).getByRole('heading', { name: 'Fit', exact: true })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Add form' }).click();
  await pick.selectOption({ label: 'Rework' });
  await dialog(page).getByRole('searchbox', { name: 'Search fields' }).fill('comments');
  await expect(dialog(page).locator('span.text-sm.flex-1')).toHaveCount(1);
  await field(page, 'Comments').getByRole('checkbox').check();
  await required(field(page, 'Comments')).selectOption('Always');
  await save(page);
  await expect(formRow(page, 'Rework')).toContainText('Comments');

  await openJoint(page, FIT_JOINT);
  await typeSelect(page).selectOption('Rework');
  await expect(signoffPanel(page).getByRole('textbox', { name: 'Comments*' })).toBeVisible();
  await expect(deferTack(page)).toHaveCount(0);
});
