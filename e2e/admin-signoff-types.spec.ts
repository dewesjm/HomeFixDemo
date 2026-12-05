/* Admin > Signoff Types, Signoff Type to Routing and Routing Override, driven through their pages and checked on
   the joint page that reads them. Each test starts from the seed (fresh browser context). Renaming a Type and its
   Groups grant are covered in viewer.spec.ts. A joint keeps the Type list its routing was built with (how a settings
   change reaches joints in progress is undecided, Tasks.md), so the joint checked is opened only after the change. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  FIT_JOINT, ROOT_MTPT_JOINT, openJoint, expectRouting, typeSelect, signoffPanel, openHistory,
} from './support/joint-page';

const toast = (page: Page) => page.locator('.app-toast-host');

/* an icon-only row button by its Lucide icon (Signoff Type to Routing's buttons have no names) */
const iconButton = (scope: Locator, icon: string) => scope.locator(`button:has(svg[${icon}])`);

/* a table row by the exact text of its first cell */
const rowNamed = (page: Page, name: string) =>
  page.locator('tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) });

/* Admin > Routing Override */
/* the page's three identity boxes, in order */
const identity = (page: Page) => page.locator('section.panel input[type="text"]');

async function findJoint(page: Page, hull: string, drawing: string, joint: string) {
  await page.goto('/admin/routing-override');
  await identity(page).nth(0).fill(hull);
  await identity(page).nth(1).fill(drawing);
  await identity(page).nth(2).fill(joint);
}

const setRouting = (page: Page) => page.getByRole('button', { name: 'Set routing' });
const target = (page: Page) => page.locator('section.panel select');
const reason = (page: Page) => identity(page).nth(3);
const current = (page: Page) => page.locator('section.panel .badge');
/* Target routing options read "<n>. <routing>" */
async function pickTarget(page: Page, routing: string) {
  const option = target(page).locator('option').filter({ hasText: new RegExp(`^\\d+\\. ${routing}$`) });
  await target(page).selectOption({ label: (await option.textContent())!.trim() });
}

async function confirmDelete(page: Page) {
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Delete' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dialog).toHaveCount(0);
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

/* FIXME until decided (Tasks.md): a Sign <Type> grant is one permission for every joint type, but deleting the
   Type from Pipe takes it from every group although Structural still has the Type. */
test.fixme('deleting a Pipe Type keeps the grant for a Type Structural still has', async ({ page }) => {
  await page.goto('/admin/signoff-types');
  await rowNamed(page, 'Weld Build-Up').getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await page.goto('/admin/groups');
  const welding = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Welders who handle welding routings.', exact: true }) });
  await expect(welding).toContainText('Sign Weld Build-Up');
});

test.describe('Signoff Type to Routing', () => {
  /* the row being edited (its routing cell is a select then) */
  const editing = (page: Page) => page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Add option' }) });

  test('reordering options and moving the default change the joint\'s Type list and survive a reload', async ({ page }) => {
    await page.goto('/admin/signoff-type-routing');
    const fit = rowNamed(page, 'Fit');
    await expect(fit).toContainText('Fit (default)');
    await iconButton(fit, 'lucidepencil').click();
    /* option 2 (Weld Build-Up) up to first, then made the default */
    const row = editing(page);
    await iconButton(row, 'lucidechevronup').nth(1).click();
    await row.getByRole('radio', { name: 'Default', exact: true }).first().check();
    await iconButton(row, 'lucidecheck').click();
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

    await iconButton(fit, 'lucidepencil').click();
    await iconButton(editing(page), 'lucidetrash2').nth(1).click();   /* remove Weld Build-Up */
    await expect(editing(page).getByRole('radio', { name: 'Default', exact: true })).toHaveCount(1);   /* one option left */
    await iconButton(editing(page), 'lucidex').click();
    await expect(fit).toContainText('Weld Build-Up');

    await iconButton(fit, 'lucidepencil').click();
    await editing(page).getByRole('radio', { name: 'No default' }).check();
    await iconButton(editing(page), 'lucidecheck').click();
    await expect(fit).toContainText('No default');

    await openJoint(page, FIT_JOINT);
    await expect(typeSelect(page).locator('option:checked')).toHaveText('Select the inspection performed…');
    /* signing without a Type is refused */
    await signoffPanel(page).getByRole('button', { name: 'Signoff' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(signoffPanel(page).locator('.field-error')).toHaveText(['Select the inspection performed']);
  });

  test('a new row needs a routing; a deleted row is gone after a reload', async ({ page }) => {
    await page.goto('/admin/signoff-type-routing');
    await page.getByRole('button', { name: 'Add routing' }).click();
    const added = page.locator('tbody tr').first();
    await iconButton(added, 'lucidecheck').click();
    await expect(toast(page)).toContainText('Pick a routing');
    await iconButton(added, 'lucidex').click();

    await iconButton(rowNamed(page, 'Tack'), 'lucidetrash2').click();
    await confirmDelete(page);
    await expect(rowNamed(page, 'Tack')).toHaveCount(0);
    await page.reload();
    await expect(rowNamed(page, 'Tack')).toHaveCount(0);
  });
});

test.describe('Routing Override', () => {
  test('a joint with no XREFID is found by hull, drawing and joint; an unknown one says so', async ({ page }) => {
    await findJoint(page, ROOT_MTPT_JOINT.hull, ROOT_MTPT_JOINT.drawing, 'NO-SUCH');
    await expect(page.getByText('No joint matches that Hull, Drawing and Joint.')).toBeVisible();
    await expect(setRouting(page)).toBeDisabled();

    /* case and surrounding spaces ignored */
    await identity(page).nth(2).fill(` ${ROOT_MTPT_JOINT.joint.toLowerCase()} `);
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
