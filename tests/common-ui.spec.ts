import { expect, test } from './fixtures';

test('変換方向を矢印キーで選択でき、作業領域に応じて入出力を並べる', async ({ page }) => {
  await page.goto('./?tool=width-converter');
  await page.getByRole('radio', { name: '全角 → 半角' }).press('ArrowRight');
  await expect(page.getByRole('radio', { name: '半角 → 全角' })).toBeChecked();
  for (const width of [320, 375, 390, 759, 760, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const split = page.locator('.layout-split');
    const geometry = await split.evaluate(el => ({
      available: el.clientWidth,
      columns: getComputedStyle(el).gridTemplateColumns.split(' ').length,
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    expect(geometry.overflow).toBe(false);
    expect(geometry.columns).toBe(geometry.available > 672 ? 2 : 1);
  }
});

test('詳細設定を閉じても変更を表示し、初期化で解除する', async ({ page }) => {
  await page.goto('./?tool=password-generator');
  const summary = page.locator('.pg summary');
  await summary.click();
  await page.getByLabel('生成件数').fill('2');
  await summary.click();
  await expect(summary).toContainText('変更あり');
  await expect(summary.locator('.ui-badge')).toBeVisible();
  await page.getByText('設定を初期化').click();
  await expect(summary.locator('.ui-badge')).toBeHidden();
});
