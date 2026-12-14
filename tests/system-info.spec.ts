import { test, expect } from './fixtures';
test('環境情報を外部通信なしで取得し、5種類のコピーと再取得を行う', async ({ page }) => {
  const external: string[] = [];
  await page.route(/^https:\/\//, (route) => {
    external.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copy = text;
        },
      },
    });
    Object.defineProperty(navigator, 'userAgent', { value: '<img src=x> ' + '長'.repeat(200) });
  });
  await page.goto('./?tool=system-info');
  const root = page.locator('.system-info');
  await expect(root.locator('.si-status')).toHaveText('取得完了');
  await expect(root.locator('dt')).toHaveCount(46);
  await expect(root.locator('img')).toHaveCount(0);
  async function copy(name: string) {
    await root.getByRole('button', { name, exact: true }).click();
    await expect(root.getByText('コピーしました。')).toBeVisible();
    return (await page.locator('body').getAttribute('data-copy'))!;
  }
  expect(await copy('環境情報をコピー')).not.toContain('<img');
  expect(await copy('User Agentをコピー')).toContain('<img');
  expect(await copy('カテゴリをコピー（ディスプレイ）')).toContain('ビューポート');
  expect(await copy('テキストをコピー')).toContain('【ストレージ】');
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(root.getByText('320 × 720 CSS px', { exact: true }).first()).toBeVisible();
  const json = JSON.parse(await copy('JSONをコピー'));
  expect(json.display.viewportWidth).toBe(320);
  expect(Object.keys(json.fieldStates)).toHaveLength(45);
  await root.getByText('JSONを表示', { exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await root.getByRole('button', { name: '再取得' }).click();
  await expect(root.locator('.si-status')).toHaveText('取得完了');
  expect(external).toEqual([]);
});
test('コピー拒否時は手動選択できる', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('./?tool=system-info');
  await page.getByRole('button', { name: '環境情報をコピー' }).click();
  await expect(page.getByLabel('手動コピー用のテキスト')).toHaveValue(/【環境情報】/);
});
