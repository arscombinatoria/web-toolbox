import { expect, test } from './fixtures';
test('JSONの変換・修正・ソート・コピー・破棄', async ({ page, context, browserName }) => {
  await page.goto('./?tool=json-formatter');
  const input = page.locator('#json-input'),
    result = page.locator('.json-tool code'),
    copy = page.getByRole('button', { name: '結果をコピー' });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByRole('button', { name: 'サンプル' }).click();
  await expect(result.locator('[data-token=key]').first()).toHaveText('"name"');
  await input.fill('   ');
  await expect(page.locator('[data-source]')).toHaveText('3文字 / 3 B');
  await expect(page.locator('[data-validation]')).toBeEmpty();
  await expect(page.locator('#json-error')).toBeEmpty();
  await expect(result).toBeEmpty();
  await input.fill('{"b":1,}');
  await expect(copy).toBeDisabled();
  await expect(page.locator('#json-error')).toContainText('1行目、7列目');
  await expect(result).toBeEmpty();
  const raw = '{"b":9007199254740993,"a":"<img src=x>🤗"}';
  await input.fill(raw);
  await expect(page.locator('[data-source]')).toHaveText(
    Array.from(raw).length + '文字 / ' + Buffer.byteLength(raw) + ' B',
  );
  await expect(result).toHaveText('{\n  "b": 9007199254740993,\n  "a": "<img src=x>🤗"\n}');
  await expect(result.locator('img')).toHaveCount(0);
  await page.getByText('圧縮', { exact: true }).click();
  await expect(result).toHaveText(raw);
  await page.getByText('キーを昇順にソート').click();
  const sorted = '{"a":"<img src=x>🤗","b":9007199254740993}';
  await expect(result).toHaveText(sorted);
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.click();
    await expect(page.locator('[data-notice]')).toContainText('コピーしました。');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sorted);
  }
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await copy.click();
  await expect(page.locator('[data-notice]')).toContainText('手動');
  await expect(result).toHaveText(sorted);
  expect(
    requests.every((url) => url.startsWith('http://127.0.0.1:4173/') && !url.includes('9007199')),
  ).toBeTruthy();
  expect(
    await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage])),
  ).not.toContain('9007199');
  await page.getByRole('link', { name: 'ホーム', exact: true }).click();
  await page.goBack();
  await expect(input).toHaveValue('');
});
for (const colorScheme of ['dark', 'light'] as const)
  test('長文と狭幅 ' + colorScheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./?tool=json-formatter');
    await page.locator('#json-input').fill('"' + 'x'.repeat(102401) + '"');
    const output = page.locator('.json-tool code');
    await expect(output).not.toBeEmpty();
    await expect(output.locator('span')).toHaveCount(0);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole('button', { name: 'クリア' }).click();
    await expect(output).toBeEmpty();
  });
