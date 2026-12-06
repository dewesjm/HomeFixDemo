/* Admin > Signoff Types, Signoff Type to Routing (with its Enable when conditions) and Routing Override, driven
   through their pages and checked on the joint page that reads them. Each test starts from the seed (fresh browser
   context). Renaming a Type and its Groups grant are covered in viewer.spec.ts. A joint's routing is calculated
   when the joint page opens, so a settings change shows on the next open. */
import { test, expect, type Page } from '@playwright/test';
import {
  FIT_JOINT, ROOT_MTPT_JOINT, openJoint, expectRouting, typeSelect, signoffPanel, openHistory,
} from './support/joint-page';
import { toast, button, rowNamed, confirmDelete, typeValue } from './support/admin-page';

/* Admin > Routing Override */
/* a box by its label */
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

async function findJoint(page: Page, hull: string, drawing: string, joint: string) {
  await page.goto('/admin/routing-override');
  await box(page, 'Hull').fill(hull);
  await box(page, 'Drawing').fill(drawing);
  await box(page, 'Joint').fill(joint);
}

const setRouting = (page: Page) => page.getByRole('button', { name: 'Set routing' });
const target = (page: Page) => page.getByRole('combobox', { name: 'Target routing' });
const reason = (page: Page) => box(page, 'Reason for change');
const current = (page: Page) => page.locator('section.panel .badge');
/* Target routing options read "<n>. <routing>" */
async function pickTarget(page: Page, routing: string) {
  const option = target(page).locator('option').filter({ hasText: new RegExp(`^\\d+\\. ${routing}$`) });
  await target(page).selectOption({ label: (await option.textContent())!.trim() });
}

test.describe('Signoff Types', () => {
  test('a blank or duplicate name is refused, Cancel drops an unsaved Type and restores an edited one', async ({ page }) => {
    await page.goto('/admin/signoff-types');
    await page.getByRole('button', { name: 'Add type' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(toast(page)).toContainText('Enter a name');

    await page.getByPlaceholder('Name', { exact: true }).fill(' fit ');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(toast(page)).toContainText('A type with that name already exists');

    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByPlaceholder('Name', { exact: true })).toHaveCount(0);
    await expect(rowNamed(page, 'Fit')).toHaveCount(1);

    await rowNamed(page, 'Weld Build-Up').getByRole('button', { name: 'Edit' }).click();
    await page.getByPlaceholder('Name', { exact: true }).fill('Something Else');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(rowNamed(page, 'Weld Build-Up')).toHaveCount(1);
    await expect(rowNamed(page, 'Something Else')).toHaveCount(0);

    /* nothing was stored */
    await page.reload();
    await expect(rowNamed(page, 'Weld Build-Up')).toHaveCount(1);
    await expect(rowNamed(page, 'Something Else')).toHaveCount(0);
  });

  test('deleting a Type removes it from the routings that offered it', async ({ page }) => {
    await page.goto('/admin/signoff-types');
    await rowNamed(page, 'Weld Build-Up').getByRole('button', { name: 'Delete' }).click();
    await confirmDelete(page);
    await expect(rowNamed(page, 'Weld Build-Up')).toHaveCount(0);
    await page.reload();
    await expect(rowNamed(page, 'Weld Build-Up')).toHaveCount(0);

    await page.goto('/admin/signoff-type-routing');
    await expect(rowNamed(page, 'Fit')).not.toContainText('Weld Build-Up');

    await openJoint(page, FIT_JOINT);
    await expect(typeSelect(page).locator('option', { hasText: 'Weld Build-Up' })).toHaveCount(0);
    await expect(typeSelect(page).locator('option:checked')).toHaveText('Fit');
  });
});

/* a Sign permission is kept per joint type, so deleting a Pipe Type leaves Structural's grant alone */
test('deleting a Pipe Type keeps the grant for a Type Structural still has', async ({ page }) => {
  await page.goto('/admin/signoff-types');
  await rowNamed(page, 'Weld Build-Up').getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  const welding = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Welders who handle welding routings.', exact: true }) });
  await page.goto('/admin/groups');
  await expect(welding).toContainText('Sign Root');
  await expect(welding).not.toContainText('Sign Weld Build-Up');
  await page.goto('/admin/groups?type=structural');
  await expect(welding).toContainText('Sign Weld Build-Up');
});

test.describe('Signoff Type to Routing', () => {
  /* the row being edited (its routing cell is a select then) */
  const editing = (page: Page) => page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Add option' }) });

  test('reordering options and moving the default change the joint\'s Type list and survive a reload', async ({ page }) => {
    await page.goto('/admin/signoff-type-routing');
    const fit = rowNamed(page, 'Fit');
    await expect(fit).toContainText('Fit (default)');
    await button(fit, 'Edit routing').click();
    /* option 2 (Weld Build-Up) up to first, then made the default */
    const row = editing(page);
    await button(row, 'Move option up').nth(1).click();
    await row.getByRole('radio', { name: 'Default', exact: true }).first().check();
    await button(row, 'Save routing').click();
    await expect(toast(page)).toContainText('Saved');
    await expect(fit.locator('td').nth(1).locator('div.text-sm')).toHaveText([
      /^Weld Build-Up \(default\)/, /^Fit — /,
    ]);

    await page.reload();
    await expect(rowNamed(page, 'Fit')).toContainText('Weld Build-Up (default)');

    await openJoint(page, FIT_JOINT);
    await expect(typeSelect(page).locator('option:checked')).toHaveText('Weld Build-Up');
    await expect(typeSelect(page).locator('option:not([disabled])')).toHaveText(['Weld Build-Up', 'Fit']);
  });

  test('No default leaves the joint\'s Type unpicked; Cancel restores a removed option', async ({ page }) => {
    await page.goto('/admin/signoff-type-routing');
    const fit = rowNamed(page, 'Fit');

    await button(fit, 'Edit routing').click();
    await button(editing(page), 'Remove option').nth(1).click();   /* remove Weld Build-Up */
    await expect(editing(page).getByRole('radio', { name: 'Default', exact: true })).toHaveCount(1);   /* one option left */
    await button(editing(page), 'Cancel edit').click();
    await expect(fit).toContainText('Weld Build-Up');

    await button(fit, 'Edit routing').click();
    await editing(page).getByRole('radio', { name: 'No default' }).check();
    await button(editing(page), 'Save routing').click();
    await expect(fit).toContainText('No default');

    await openJoint(page, FIT_JOINT);
    await expect(typeSelect(page).locator('option:checked')).toHaveText('Select the type of work performed…');
    /* signing without a Type is refused */
    await signoffPanel(page).getByRole('button', { name: 'Signoff' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(signoffPanel(page).locator('.field-error')).toHaveText(['Select the type of work performed']);
  });

  test('a new row needs a routing; a deleted row is gone after a reload', async ({ page }) => {
    await page.goto('/admin/signoff-type-routing');
    await page.getByRole('button', { name: 'Add routing' }).click();
    const added = page.locator('tbody tr').first();
    await button(added, 'Save routing').click();
    await expect(toast(page)).toContainText('Pick a routing');
    await button(added, 'Cancel edit').click();

    await button(rowNamed(page, 'Tack'), 'Delete routing').click();
    await confirmDelete(page);
    await expect(rowNamed(page, 'Tack')).toHaveCount(0);
    await page.reload();
    await expect(rowNamed(page, 'Tack')).toHaveCount(0);
  });
  /* the Enable when box under the row's nth option (Fit: 0 = Fit, 1 = Weld Build-Up) */
  const enableWhen = (page: Page, option: number) =>
    editing(page).locator('div.rounded-box').filter({ has: page.getByText('Enable when', { exact: true }) }).nth(option);
  /* Fit's row text for Weld Build-Up */
  const buildUpText = (page: Page) => rowNamed(page, 'Fit').locator('div.text-sm', { hasText: /^Weld Build-Up/ });
  /* the joint's Type list; a Type whose Enable when doesn't hold isn't listed */
  const expectTypes = (page: Page, types: string[]) => expect(typeSelect(page).locator('option:not([disabled])')).toHaveText(types);

  test('Enable when clauses joined by AND or OR decide whether the joint offers the Type', async ({ page }) => {
    test.slow(); /* a long journey: three times the usual time limit when tests run at once */
    await page.goto('/admin/signoff-type-routing');
    await expect(buildUpText(page)).toHaveText('Weld Build-Up — Enable when: Always');
    await button(rowNamed(page, 'Fit'), 'Edit routing').click();
    const when = enableWhen(page, 1);
    await expect(when).toContainText('Always enabled');

    /* the Fit joint is on hull S4949: both clauses can't hold */
    await when.getByRole('button', { name: 'Add clause' }).click();
    await when.getByRole('combobox', { name: 'Field' }).selectOption({ label: 'Joint Details: Hull' });
    await typeValue(when.getByRole('textbox', { name: 'Value' }), 'S4949');
    await when.getByRole('button', { name: 'Add clause' }).click();
    await when.getByRole('combobox', { name: 'Field' }).nth(1).selectOption({ label: 'Joint Details: Hull' });
    await typeValue(when.getByRole('textbox', { name: 'Value' }).nth(1), 'S0000');
    await button(editing(page), 'Save routing').click();
    await expect(buildUpText(page)).toHaveText('Weld Build-Up — Enable when: Hull is S4949 AND Hull is S0000');

    await openJoint(page, FIT_JOINT);
    await expectTypes(page, ['Fit']);

    /* Any of (OR): the first clause holds */
    await page.goto('/admin/signoff-type-routing');
    await button(rowNamed(page, 'Fit'), 'Edit routing').click();
    await enableWhen(page, 1).getByRole('combobox', { name: 'Match all or any of these' }).selectOption('Any of (OR)');
    await button(editing(page), 'Save routing').click();
    await page.reload();
    await expect(buildUpText(page)).toHaveText('Weld Build-Up — Enable when: Hull is S4949 OR Hull is S0000');

    await openJoint(page, FIT_JOINT);
    await expectTypes(page, ['Fit', 'Weld Build-Up']);
  });

  test('a clause needs a value; a nested group reads in brackets; Cancel undoes edits inside a saved group', async ({ page }) => {
    test.slow(); /* a long journey: three times the usual time limit when tests run at once */
    await page.goto('/admin/signoff-type-routing');
    await button(rowNamed(page, 'Fit'), 'Edit routing').click();
    const when = enableWhen(page, 1);
    const fields = when.getByRole('combobox', { name: 'Field' });
    const values = when.getByRole('textbox', { name: 'Value' });

    await when.getByRole('button', { name: 'Add clause' }).click();
    await fields.first().selectOption({ label: 'Joint Details: Hull' });
    await expect(when.getByText('Enter or select a value.')).toBeVisible();
    await button(editing(page), 'Save routing').click();
    await expect(toast(page)).toContainText('Enter or select a value for every clause');

    /* is not blank takes no value */
    await when.getByRole('combobox', { name: 'Comparison' }).first().selectOption('is not blank');
    await expect(values).toHaveCount(0);
    await expect(when.getByText('Enter or select a value.')).toHaveCount(0);

    /* a group under an AND starts as an OR */
    await when.getByRole('button', { name: 'Add group' }).first().click();
    const group = when.locator('app-condition-editor app-condition-editor');
    await expect(group.getByRole('combobox', { name: 'Match all or any of these' })).toHaveValue('any');
    await group.getByRole('combobox', { name: 'Field' }).selectOption({ label: 'Joint Details: Hull' });
    await typeValue(group.getByRole('textbox', { name: 'Value' }), 'S1111');
    await group.getByRole('button', { name: 'Add clause' }).click();
    await group.getByRole('combobox', { name: 'Field' }).nth(1).selectOption({ label: 'Joint Details: Hull' });
    await typeValue(group.getByRole('textbox', { name: 'Value' }).nth(1), 'S4949');
    await button(editing(page), 'Save routing').click();
    const saved = 'Weld Build-Up — Enable when: Hull is not blank AND (Hull is S1111 OR Hull is S4949)';
    await expect(buildUpText(page)).toHaveText(saved);

    await openJoint(page, FIT_JOINT);
    await expectTypes(page, ['Fit', 'Weld Build-Up']);

    /* edits inside the saved group are undone by Cancel */
    await page.goto('/admin/signoff-type-routing');
    await button(rowNamed(page, 'Fit'), 'Edit routing').click();
    await typeValue(group.getByRole('textbox', { name: 'Value' }).first(), 'S2222');
    await group.getByRole('button', { name: 'Remove clause' }).nth(1).click();
    await expect(group.getByRole('textbox', { name: 'Value' })).toHaveValue('S2222');
    await button(editing(page), 'Cancel edit').click();
    await expect(buildUpText(page)).toHaveText(saved);
    await button(rowNamed(page, 'Fit'), 'Edit routing').click();
    await expect(group.getByRole('textbox', { name: 'Value' }).first()).toHaveValue('S1111');
    await expect(group.getByRole('textbox', { name: 'Value' }).nth(1)).toHaveValue('S4949');

    /* removing the group leaves the one clause; the joint no longer qualifies once it's "is blank" */
    await group.getByRole('button', { name: 'Remove group' }).click();
    await expect(group).toHaveCount(0);
    await when.getByRole('combobox', { name: 'Comparison' }).selectOption('is blank');
    await button(editing(page), 'Save routing').click();
    await page.reload();
    await expect(buildUpText(page)).toHaveText('Weld Build-Up — Enable when: Hull is blank');
    await openJoint(page, FIT_JOINT);
    await expectTypes(page, ['Fit']);
  });
});

test.describe('Routing Override', () => {
  test('a joint with no XREFID is found by hull, drawing and joint; an unknown one says so', async ({ page }) => {
    await findJoint(page, ROOT_MTPT_JOINT.hull, ROOT_MTPT_JOINT.drawing, 'NO-SUCH');
    await expect(page.getByText('No joint matches that Hull, Drawing and Joint.')).toBeVisible();
    await expect(setRouting(page)).toBeDisabled();

    /* case and surrounding spaces ignored */
    await box(page, 'Joint').fill(` ${ROOT_MTPT_JOINT.joint.toLowerCase()} `);
    await expect(current(page)).toHaveText('Root NDT MT/PT');
    /* the current routing isn't offered as a target */
    await expect(target(page).locator('option', { hasText: /\. Root NDT MT\/PT$/ })).toHaveCount(0);
  });

  test('going back needs a target and a reason, can be cancelled, and starts that routing fresh with a History entry', async ({ page }) => {
    await findJoint(page, ROOT_MTPT_JOINT.hull, ROOT_MTPT_JOINT.drawing, ROOT_MTPT_JOINT.joint);
    await pickTarget(page, 'Root');
    await expect(setRouting(page)).toBeDisabled();
    await reason(page).fill('Root was signed on the wrong joint');
    await expect(setRouting(page)).toBeEnabled();

    await setRouting(page).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('back to');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(current(page)).toHaveText('Root NDT MT/PT');

    await setRouting(page).click();
    await dialog.getByRole('button', { name: 'Set routing' }).click();
    await expect(toast(page)).toContainText('Routing updated');
    await expect(current(page)).toHaveText('Root');
    await expect(reason(page)).toHaveValue('');

    await openJoint(page, ROOT_MTPT_JOINT);
    await expectRouting(page, 'Root');
    await openHistory(page, ROOT_MTPT_JOINT);
    await expect(page.locator('main')).toContainText('Routed back to Root (admin)');
    await expect(page.locator('main')).toContainText('Root was signed on the wrong joint');
  });

  test('going forward moves only the current routing', async ({ page }) => {
    await findJoint(page, FIT_JOINT.hull, FIT_JOINT.drawing, FIT_JOINT.joint);
    await expect(current(page)).toHaveText('Fit');
    await pickTarget(page, 'Tack');
    await reason(page).fill('Fit recorded on paper');
    await setRouting(page).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Nothing is signed');
    await dialog.getByRole('button', { name: 'Set routing' }).click();
    await expect(current(page)).toHaveText('Tack');

    await openJoint(page, FIT_JOINT);
    await expectRouting(page, 'Tack');
    await openHistory(page, FIT_JOINT);
    await expect(page.locator('main')).toContainText('Routing set to Tack (admin)');
  });
});
