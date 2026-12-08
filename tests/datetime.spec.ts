import { expect, test } from './fixtures';
test.use({ timezoneId: 'America/Los_Angeles' });
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-17T05:35:00Z') });
  await page.goto('./?tool=datetime');
});
test('固定形式の時刻入力・UTC切り替え・ルート再表示', async ({ page }) => {
  await expect(page.locator('[data-now-jst]')).toHaveText('2026-10-17 14:35');
  await page.getByLabel('詳細の日付').fill('2026-10-17');
  await page.getByLabel('詳細の時刻').fill('09:30:45');
  await expect(page.getByLabel('ISO 8601', { exact: true })).toHaveValue('2026-10-17T00:30:45Z');
  await page.getByLabel('入力タイムゾーン').selectOption('UTC');
  await expect(page.getByLabel('JST日時', { exact: true })).toHaveValue('2026-10-17 18:30:45');
  await page.getByRole('link', { name: '全角・半角変換', exact: true }).click();
  await page.clock.fastForward(120000);
  await expect(page.locator('.datetime-tool')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('[data-now-jst]')).toHaveText('2026-10-17 14:37');
});
test('各形式のコピー・失敗時の手動選択', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const label of ['JST日時', 'UTC日時', 'ISO 8601', 'Unix time（秒）', 'Unix time（ミリ秒）']) {
    const value = await page.getByLabel(label, { exact: true }).inputValue();
    await page.getByRole('button', { name: `${label}をコピー`, exact: true }).click();
    await expect(page.getByRole('status')).toContainText('コピーしました');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
  }
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); });
  await page.getByRole('button', { name: 'ISO 8601をコピー' }).click();
  await expect(page.getByRole('status')).toContainText('手動でコピー');
  await expect(page.getByLabel('ISO 8601', { exact: true })).toHaveAttribute('readonly', '');
  const output = page.getByLabel('ISO 8601', { exact: true });
  await output.selectText();
  expect(await output.evaluate((element: HTMLInputElement) => element.value.slice(element.selectionStart!, element.selectionEnd!)))
    .toBe(await output.inputValue());
});
test('モバイルの両テーマで現在時刻の背景色が表示される', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const theme of ['light', 'dark']) {
    await page.getByRole('combobox', { name: 'テーマ' }).selectOption(theme);
    await expect(page.locator('.datetime-tables table').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.locator('.is-current').evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  }
});
