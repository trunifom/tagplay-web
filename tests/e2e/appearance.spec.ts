import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';

/** Accent colour, text size and readable font: live in a real browser, still accessible, survive a reload. */

test('accent colour, text size and readable font apply at once, stay accessible and persist', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await openSettingsGroups(page, 'Aussehen & Sprache');
  const rootStyle = (property: string) =>
    page.evaluate((name) => document.documentElement.style.getPropertyValue(name), property);

  await page.getByRole('combobox', { name: 'Farbwelt' }).selectOption({ label: 'Beere' });
  await expect.poll(() => rootStyle('--tp-primary')).toBe('#C2255C');

  const scale = page.getByRole('spinbutton', { name: 'Schriftgröße' });
  await scale.fill('1.25');
  await scale.press('Tab');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.fontSize))
    .toBe('125%');

  await page.getByRole('checkbox', { name: 'Gut lesbare Schrift' }).check();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.fontFamily))
    .toContain('Verdana');

  // The tinted, enlarged app still passes the automated WCAG checks.
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);

  // Stored on the device: still there after a reload.
  await page.reload();
  await expect.poll(() => rootStyle('--tp-primary')).toBe('#C2255C');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.fontSize))
    .toBe('125%');

  // "Gruppe zurücksetzen" of the appearance group brings everything back.
  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await openSettingsGroups(page, 'Aussehen & Sprache');
  await page.getByRole('button', { name: 'Gruppe zurücksetzen: Aussehen & Sprache' }).click();
  await expect.poll(() => rootStyle('--tp-primary')).not.toBe('#C2255C');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe('');
});
