import { expect, test } from './fixtures';

test('条件変更、最大件数、一括コピーとリセット', async ({ page, browserName, context }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./?tool=password-generator');
  const output = page.locator('.pg textarea');
  await expect(output).toHaveValue(/^.{20}$/);
  await expect(page.locator('#pg-strength')).toContainText('128 bit');
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page.getByLabel('文字数', { exact: true }).fill('128');
  await expect(page.getByRole('slider')).toHaveValue('128');
  await expect(output).toHaveValue(/^.{128}$/);
  await page.locator('.pg summary').click();
  await page.getByLabel('生成件数').fill('100');
  await expect(output).toHaveCount(100);
  await expect(output.last()).toHaveValue(/^.{128}$/);
  await page.getByRole('button', { name: 'すべてコピー' }).click();
  await expect(page.locator('.pg [role=status]')).toHaveText('100件をコピーしました。');
  if (browserName === 'chromium') {
    expect(await page.evaluate(async () => (await navigator.clipboard.readText()) ===
      [...document.querySelectorAll<HTMLTextAreaElement>('.pg textarea')].map(a => a.value).join('\n'))).toBe(true);
  }
  await page.getByRole('button', { name: '設定を初期化' }).click();
  await expect(output).toHaveValue(/^.{20}$/);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => {
    const value = document.querySelector<HTMLTextAreaElement>('.pg textarea')!.value;
    return [location.href, JSON.stringify(history.state), JSON.stringify(localStorage),
      JSON.stringify(sessionStorage)].some(text => text.includes(value));
  })).toBe(false);
});

test('320pxの両テーマ、エラーと復帰', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./?tool=password-generator');
  const input = page.getByLabel('使用する記号');
  await input.fill('あ');
  await expect(page.locator('#pg-errors')).toContainText('半角記号');
  await expect(page.locator('.pg textarea')).toHaveCount(0);
  await page.getByText('記号を初期化').click();
  await page.getByLabel('文字数', { exact: true }).fill('128');
  const output = page.locator('.pg textarea');
  await expect(output).toHaveValue(/^.{128}$/);
  for (const theme of ['light', 'dark']) {
    await page.getByRole('combobox', { name: 'テーマ' }).selectOption(theme);
    expect(await output.evaluate(el => el.scrollHeight <= el.clientHeight + 1 &&
      document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('連続入力中も100件の旧結果を消してスライダー位置を維持する', async ({ page }) => {
  await page.goto('./?tool=password-generator');
  await page.locator('.pg summary').click();
  await page.getByLabel('生成件数').fill('100');
  await expect(page.locator('.pg textarea')).toHaveCount(100);
  const positions = await page.getByRole('slider').evaluate((slider: HTMLInputElement) => {
    const top = () => slider.getBoundingClientRect().top;
    const before = top();
    return [21, 22].map(value => {
      slider.valueAsNumber = value;
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      return [top() - before, document.querySelectorAll('.pg textarea').length];
    });
  });
  expect(positions).toEqual([[0, 0], [0, 0]]);
  await expect(page.locator('.pg textarea').last()).toHaveValue(/^.{22}$/);
});
