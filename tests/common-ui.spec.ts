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

for (const colorScheme of ['light', 'dark'] as const) {
  test(`Markdown表変換の主操作・副操作・補助操作を区別できる（${colorScheme}）`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('./?tool=markdown-table');
    const clear = page.locator('[data-clear]');
    const copy = page.locator('[data-copy]');
    const download = page.locator('[data-download]');
    await expect(copy).toBeEnabled();
    const palette = await copy.evaluate(el => {
      const style = getComputedStyle(el);
      const color = (name: string) => {
        const hex = style.getPropertyValue(name).trim();
        return 'rgb(' + hex.slice(1).match(/../g)!.map(pair => parseInt(pair, 16)).join(', ') + ')';
      };
      return { primary: color('--accent'), secondary: color('--button-secondary-bg'),
        border: color('--button-tertiary-border'), surface: color('--surface') };
    });
    expect(new Set(Object.values(palette)).size).toBe(4);
    await expect(copy).toHaveCSS('background-color', palette.primary);
    await expect(download).toHaveCSS('background-color', palette.secondary);
    await expect(clear).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(clear).toHaveCSS('border-top-color', palette.border);
    await expect(clear).toHaveCSS('border-top-width', '1px');
    for (const button of [clear, copy, download]) {
      const background = () => button.evaluate(el => getComputedStyle(el).backgroundColor);
      const normal = await background();
      await button.hover();
      const hover = await background();
      expect(hover).not.toBe(normal);
      await page.mouse.down();
      expect(await background()).not.toBe(hover);
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
    await page.locator('#table-input').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(clear).toBeFocused();
    await expect(clear).toHaveCSS('outline-style', 'solid');
    await clear.press('Space');
    for (const button of [clear, copy, download]) {
      await expect(button).toBeDisabled();
      await expect(button).toHaveCSS('opacity', '0.55');
    }
  });
}
