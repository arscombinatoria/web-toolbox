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
  const formatted = "SELECT\n  'private_value',\n  MiXeD\nFROM\n  users;";
  await expect(output.locator('code')).toHaveAttribute('translate', 'no');
  await expect(output.locator('[data-token=string]')).toHaveText("'private_value'");
  await expect.poll(() => output.textContent()).toBe(formatted);
  expect(page.workers()).toHaveLength(1);
  expect(requests.join('')).not.toContain('private_value');
  expect(page.url()).not.toContain('private_value');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('private_value');
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.click();
    await expect(page.locator('.sql-tool [role=status]')).toHaveText('コピーしました。');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(formatted);
  }
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await copy.click();
  await expect(page.locator('.sql-tool [role=status]')).toContainText('手動');
  await output.press('ControlOrMeta+a');
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(formatted);
  await input.fill("select 'unterminated");
  await expect(page.locator('#sql-error')).toContainText('SQL方言');
  await expect.poll(() => output.textContent()).toBe('');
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
  await expect.poll(() => output.textContent()).toBe('');
  await page.getByRole('button', { name: '整形する' }).click();
  const keyword = output.locator('[data-token=keyword]').first();
  await expect(keyword).toHaveText('select');
  await expect.poll(() => output.textContent()).toMatch(/^select\n\t/);
  await page.getByRole('button', { name: '設定をリセット' }).click();
  await expect(keyword).toHaveText('SELECT');
  await expect.poll(() => output.textContent()).toMatch(/^SELECT\n  /);
  const clear = page.getByRole('button', { name: 'クリア', exact: true });
  const input = page.locator('#sql-input');
  const before = [await input.inputValue(), await output.textContent()];
  page.once('dialog', dialog => dialog.dismiss());
  await clear.click();
  expect([await input.inputValue(), await output.textContent()]).toEqual(before);
  page.once('dialog', dialog => dialog.accept());
  await clear.click();
  await expect(input).toHaveValue('');
  await expect.poll(() => output.textContent()).toBe('');
  await expect(page.locator('#sql-input')).toBeFocused();
});

test('色分けのテーマ追従とHTMLを含む文字列の安全な表示', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./?tool=sql-formatter');
  await page.locator('#sql-input').fill("select '<img src=x>SELECT', 123");
  const output = page.getByRole('region', { name: '整形結果' });
  const keyword = output.locator('[data-token=keyword]');
  await expect(keyword).toHaveCSS('color', 'rgb(23, 76, 164)');
  await expect(output.locator('[data-token=string]')).toHaveText("'<img src=x>SELECT'");
  await expect(output.locator('[data-token=number]')).toHaveText('123');
  await expect(output.locator('img')).toHaveCount(0);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(keyword).toHaveCSS('color', 'rgb(145, 202, 255)');
});

test('入力上限の長いSQLを狭幅で単色表示し、結果欄内で横スクロールできる', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./?tool=sql-formatter');
  const literal = "'" + 'あ'.repeat(100_000 - "select ''".length) + "'";
  await page.locator('#sql-input').fill('select ' + literal);
  await page.getByRole('button', { name: '整形する' }).click();
  const output = page.locator('#sql-output');
  await expect.poll(() => output.textContent()).toBe('SELECT\n  ' + literal);
  await expect(output.locator('[data-token]')).toHaveCount(0);
  expect(await output.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
