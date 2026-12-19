import { test, expect } from './fixtures';

test.use({ timezoneId: 'America/Los_Angeles' });

test('日本時間で年を判定し、改元年を検索して履歴から戻れる', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2025-12-31T15:00:00Z'));
  await page.goto('./');
  await page.locator('.tool-card').filter({ hasText: '西暦・和暦早見表' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(127);
  await page.reload();
  const search = page.getByRole('searchbox');
  await search.fill('Ｈ元年');
  await expect(page.locator('tbody tr')).toHaveText(['1989年昭和64年平成元年37歳']);
  await page.getByRole('radio', { name: '昭和' }).check();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: '検索欄をクリア' }).click();
  await expect(search).toBeFocused();
  await expect(page.locator('tbody tr')).toHaveCount(64);
  await page.goBack();
  await expect(page.locator('.home')).toBeVisible();
  await page.goForward();
  await expect(search).toHaveValue('');
  await expect(page.locator('tbody tr')).toHaveCount(127);
});

test('320pxの強制カラーでも選択中の元号に下線を表示する', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('./?tool=japanese-calendar');
  const era = page.getByRole('radio', { name: '平成' });
  await era.check();
  await expect(era).toBeChecked();
  await expect(page.locator('.jp-calendar label:has(:checked)')).toHaveCSS('border-bottom-width', '3px');
  await page.getByRole('searchbox').fill('1900');
  await expect(page.getByRole('button', { name: '検索条件をリセット' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
