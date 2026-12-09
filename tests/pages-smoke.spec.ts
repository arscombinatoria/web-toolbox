import { expect, test } from '@playwright/test';

test('配布用のサブパスでホーム・直リンク・代表ツールの描画が動く', async ({ page }) => {
  await page.goto('./');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Web Toolbox');
  const card = page.locator('.tool-card[data-tool-id="mermaid-image"]');
  await expect(card).toBeVisible();

  await page.goto('./?tool=mermaid-image');
  await expect(page).toHaveURL(/\/web-toolbox\/\?tool=mermaid-image$/);
  await expect(heading).toHaveText('Mermaid → 画像');
  await page.getByRole('button', { name: 'サンプルを入れる' }).click();
  const preview = page.getByRole('img', { name: 'Mermaid 図のプレビュー' });
  await expect(preview).toBeVisible();
  await preview.evaluate((img: HTMLImageElement) => img.decode());
});
