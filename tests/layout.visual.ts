import { expect, test } from './fixtures';

for (const [width, colorScheme] of [[1360, 'light'], [320, 'dark']] as const) {
  test.describe(`${width}px ${colorScheme}`, () => {
    test.use({ viewport: { width, height: 900 }, colorScheme });
    for (const [id, selector] of [
      ['', '.tool-card'],
      ['width-converter', '#width-input'],
      ['sql-formatter', '#sql-input'],
      ['json-formatter', '#json-input'],
      ['password-generator', '#pg-results textarea'],
    ] as const) {
      test(id || 'home', async ({ page }) => {
        await page.goto(id ? './?tool=' + id : './');
        const content = page.locator(selector).first();
        await expect(content).toBeVisible();
        if (id === 'sql-formatter') {
          await page.getByRole('button', { name: 'サンプル' }).click();
          await expect(page.locator('#sql-output [data-token=keyword]').first()).toHaveText('SELECT');
        }
        if (id === 'json-formatter') {
          await page.getByRole('button', { name: 'サンプル' }).click();
          await expect(page.locator('.json-tool [data-token]').first()).toBeVisible();
        }
        if (id === 'password-generator') {
          await content.evaluate(el => {
            (el as HTMLTextAreaElement).value = 'UI-SAMPLE-0123456789';
          });
        }
        await expect(page).toHaveScreenshot(`${id || 'home'}-${width}.png`, { fullPage: true });
      });
    }
  });
}

for (const width of [320, 768, 1360, 1920]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`Markdown表変換 ${width}px ${colorScheme}`, () => {
      test.use({ viewport: { width, height: 900 }, colorScheme });
      test('入力状態ごとの操作ボタン', async ({ page }) => {
        await page.goto('./?tool=markdown-table');
        const clear = page.getByRole('button', { name: '入力をクリア' });
        const input = page.locator('#table-input');
        const capture = (state: string) => expect(page).toHaveScreenshot(
          `table-${width}-${colorScheme}-${state}.png`, { fullPage: true },
        );
        await expect(page.locator('[data-copy]')).toBeEnabled();
        await capture('sample');
        await input.focus();
        await page.keyboard.press('Shift+Tab');
        await expect(clear).toBeFocused();
        await capture('focus');
        await clear.press('Enter');
        await expect(input).toBeFocused();
        await expect(clear).toBeDisabled();
        await capture('empty');
        await input.fill('"unclosed');
        await expect(page.getByRole('alert')).toContainText('ヘッダー');
        await capture('error');
        await input.fill('品名\t数量\nりんご\t3');
        await page.getByRole('radio', { name: 'Excel → Markdown' }).check();
        await expect(page.locator('[data-download]')).toBeHidden();
        await expect(page.locator('[data-copy]')).toBeEnabled();
        await capture('markdown');
      });
    });
  }
}
