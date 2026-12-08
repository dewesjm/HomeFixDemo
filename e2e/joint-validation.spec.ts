/* Signoff validation on the joint page beyond the required fields: required checkboxes, the RT degree
   minimum and a PH/IP requirement typed as a number or NC on a joint engineering fills in. */
import { test, expect } from '@playwright/test';
import {
  FITUP_INSP_JOINT, ROOT_RT_JOINT, ENGINEERING_ENTRY_JOINT, openJoint, expectRouting, signoffPanel, typeSelect,
  signAndConfirm, answerConfirm, fillAndLeave,
} from './support/joint-page';

test('Fit-Up Insp: unticked required Verification checkboxes show an error and block Signoff; ticked, it signs and moves on', async ({ page }) => {
  await openJoint(page, FITUP_INSP_JOINT);
  await expectRouting(page, 'Fit-Up Insp');
  const panel = signoffPanel(page);
  const box = (label: string) => panel.getByRole('checkbox', { name: new RegExp(`^${label}`) });
  const error = (label: string) => panel.getByText(`${label} is required`, { exact: true });
  /* each value read-only beside its checkbox */
  await expect(panel.getByText('Verification', { exact: true })).toBeVisible();
  await expect(panel.getByRole('textbox', { name: 'Actual Thickness', exact: true })).toBeDisabled();
  /* Inspecting, under Type: Fit-Up Insp inspects Fit */
  await expect(panel.locator('.stage-field').filter({ hasText: 'Inspecting' })).toContainText('Fit');
  await panel.getByRole('radio', { name: 'SAT', exact: true }).check();

  await panel.getByRole('button', { name: 'Signoff' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(error('Drawing Rev Execution verified')).toBeVisible();
  await expect(error('Actual Thickness verified')).toBeVisible();

  await box('Drawing Rev Execution verified').check();
  await expect(error('Drawing Rev Execution verified')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Signoff' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(error('Actual Thickness verified')).toBeVisible();

  await box('Actual Thickness verified').check();
  await signAndConfirm(page);
  await openJoint(page, FITUP_INSP_JOINT);
  await expectRouting(page, 'Root');
});

test('RT: Degree of RT Performed below the required degree blocks Signoff until it is enough', async ({ page }) => {
  await openJoint(page, ROOT_RT_JOINT);
  await expectRouting(page, 'Root NDT RT/UT');
  const panel = signoffPanel(page);
  await typeSelect(page).selectOption({ label: 'RT' });
  await panel.getByRole('combobox', { name: 'Procedure Used for Inspection*' }).selectOption({ label: 'ASTM E1032' });
  const degree = panel.getByRole('combobox', { name: 'Degree of RT Performed (Required: 60)*' });
  await degree.selectOption({ label: '10' });
  await panel.getByRole('radio', { name: 'SAT', exact: true }).check();

  await panel.getByRole('button', { name: 'Signoff' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(panel.locator('.field-error')).toHaveText(['Degree of RT Performed must be at least 60']);

  await degree.selectOption({ label: '75' });
  await expect(panel.locator('.field-error')).toHaveCount(0);
  await signAndConfirm(page);
  await openJoint(page, ROOT_RT_JOINT);
  await expectRouting(page, 'Layer');
});

test('Engineering entry: a PH requirement takes a number or NC; NC makes its Actual NC', async ({ page }) => {
  await openJoint(page, ENGINEERING_ENTRY_JOINT);
  const panel = signoffPanel(page);
  await panel.getByRole('button', { name: 'Engineering Override' }).click();
  await answerConfirm(page, 'Engineering Override - Tack', 'Procedure not yet loaded', 'Continue');

  const phMin = panel.getByRole('textbox', { name: /^PH Min\*?$/ });
  await fillAndLeave(phMin, 'abc');
  await expect(panel.locator('.field-error')).toContainText(['PH Min must be a number or NC']);
  await fillAndLeave(phMin, 'NC');
  await expect(panel.locator('.field-error').filter({ hasText: 'PH Min must be' })).toHaveCount(0);
  /* the Actual then shows NC instead of a box to type in */
  await expect(panel.getByRole('textbox', { name: /^Actual PH Min\*?$/ })).toHaveCount(0);
  await expect(panel).toContainText(/Actual PH Min\*\s*NC/);
  await expect(panel.getByRole('textbox', { name: /^Actual PH Max\*?$/ })).toBeVisible();
});
