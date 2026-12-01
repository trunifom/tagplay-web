import type { Page } from '@playwright/test';

/**
 * Opens groups of the settings tab by their title, in order (e.g. `'Für Fortgeschrittene', 'Sicherheit'` for a
 * group inside the expert area). A closed group hides its controls, so a test opens the group first, exactly like
 * a user. Clicking an open group closes it again: call this once per page load.
 */
export async function openSettingsGroups(page: Page, ...titles: string[]): Promise<void> {
  for (const title of titles) {
    const exact = new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
    await page.locator('summary > span > span', { hasText: exact }).click();
  }
}
