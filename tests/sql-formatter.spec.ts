import { expect, test } from './fixtures';

test('実Workerの遅延起動・整形・コピー・入力破棄', async ({ page, context, browserName }) => {
  await page.goto('./?tool=sql-formatter');
  const input = page.locator('#sql-input');
  const output = page.locator('#sql-output');
  const copy = page.locator('[data-copy]');
  await expect(input).toBeVisible();
  expect(page.workers()).toHaveLength(0);
  const requests: string[] = [];
  page.on('request', req => requests.push(req.url() + (req.postData() ?? '')));
  await input.fill("select 'private_value', MiXeD from users;");
  await expect(output).toHaveValue("SELECT\n  'private_value',\n  MiXeD\nFROM\n  users;");
  expect(page.workers()).toHaveLength(1);
  expect(requests.join('')).not.toContain('private_value');
  expect(page.url()).not.toContain('private_value');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('private_value');
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.click();
    await expect(page.locator('.sql-tool [role=status]')).toHaveText('コピーしました。');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await output.inputValue());
  }
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await copy.click();
  await expect(page.locator('.sql-tool [role=status]')).toContainText('手動');
  await expect(output).toHaveValue(/private_value/);
  await input.fill("select 'unterminated");
  await expect(page.locator('#sql-error')).toContainText('SQL方言');
  await expect(output).toHaveValue('');
  await expect(copy).toBeDisabled();
  await page.getByRole('link', { name: 'Web Toolbox', exact: true }).click();
  await page.goBack();
  await expect(input).toHaveValue('');
});

test('手動整形・設定変更・リセット・クリア', async ({ page }) => {
  await page.goto('./?tool=sql-formatter');
  await page.getByLabel('自動整形').uncheck();
  await page.getByRole('button', { name: 'サンプル' }).click();
  await page.locator('[name=keywordCase]').selectOption('lower');
  await page.locator('[name=indent]').selectOption('tab');
  const output = page.locator('#sql-output');
  await expect(output).toHaveValue('');
  await page.getByRole('button', { name: '整形する' }).click();
  await expect(output).toHaveValue(/^select\n\t/);
  await page.getByRole('button', { name: '設定をリセット' }).click();
  await expect(output).toHaveValue(/^SELECT\n  /);
  const clear = page.getByRole('button', { name: 'クリア', exact: true });
  const input = page.locator('#sql-input');
  const before = [await input.inputValue(), await output.inputValue()];
  page.once('dialog', dialog => dialog.dismiss());
  await clear.click();
  expect([await input.inputValue(), await output.inputValue()]).toEqual(before);
  page.once('dialog', dialog => dialog.accept());
  await clear.click();
  await expect(input).toHaveValue('');
  await expect(output).toHaveValue('');
  await expect(page.locator('#sql-input')).toBeFocused();
});
