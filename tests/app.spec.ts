import { tools } from '../src/registry';
import { expect, test } from './fixtures';

test('ホームのカード・選択状態・URL・履歴・再読み込みが本番サブパスで動く', async ({ page }) => {
  await page.goto('./?keep=yes');
  const heading = page.getByRole('heading', { level: 1 });
  const cardIcons = page.locator('.tool-card h3 > svg');
  const home = page.getByRole('link', { name: 'ホーム', exact: true });
  const brand = page.getByRole('link', { name: 'Web Toolbox', exact: true });
  await expect(heading).toHaveText('ツールを選ぶ');
  await expect(page).toHaveTitle('Web Toolbox');
  await expect(page.locator('.home h2')).toHaveText(['ネットワーク', 'テキスト・データ', '日時', '画像']);
  await expect(page.locator('.home h2')).toHaveText(await page.locator('.sidebar-slot nav h3').allTextContents());
  await expect(page.locator('.tool-card')).toHaveCount(tools.length);
  await expect(cardIcons).toHaveCount(tools.length);
  await expect(home.locator('svg')).toBeVisible();
  await expect(home).toHaveAttribute('aria-current', 'page');
  const initialHistory = await page.evaluate(() => history.length);
  await home.click();
  expect(await page.evaluate(() => history.length)).toBe(initialHistory);
  for (const name of ['IPアドレス確認', 'IP登録情報検索', 'システム情報', '全角・半角変換', 'Markdown表変換', 'SQL整形', 'JSON整形', '正規表現ビジュアライザー', 'JWTデバッガー', 'パスワード生成', '画像変換', 'Mermaid → 画像', '西暦・和暦早見表', '日時・UTC変換']) {
    const card = page.locator('.tool-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(heading).toHaveText(name);
    await expect(heading).toBeFocused();
    await expect(page).toHaveTitle(`${name} | Web Toolbox`);
    const selected = page.getByRole('navigation').getByRole('link', { name, exact: true });
    await expect(selected).toHaveAttribute('aria-current', 'page');
    await expect(selected.locator('svg')).toBeVisible();
    await expect(home).not.toHaveAttribute('aria-current');
    await expect(page).toHaveURL(/keep=yes&tool=/);
    await brand.click();
    await expect(heading).toHaveText('ツールを選ぶ');
    await expect(heading).toBeFocused();
    await expect(page).toHaveURL(/\/web-toolbox\/\?keep=yes$/);
    await expect(home).toHaveAttribute('aria-current', 'page');
    await expect(cardIcons).toHaveCount(tools.length);
    await expect(page.getByRole('navigation').locator('[aria-current="page"]')).toHaveCount(1);
  }
  await page.goBack();
  await expect(heading).toHaveText('日時・UTC変換');
  const copyIcon = page.getByRole('button', { name: 'JST日時をコピー', exact: true }).locator('svg');
  await expect(copyIcon).toBeVisible();
  await page.goForward();
  await expect(heading).toHaveText('ツールを選ぶ');
  await page.reload();
  await expect(heading).toHaveText('ツールを選ぶ');
  await expect(cardIcons).toHaveCount(tools.length);
  await page.goBack();
  await expect(heading).toHaveText('日時・UTC変換');
  await expect(copyIcon).toBeVisible();
  await home.locator('svg').click();
  await expect(heading).toHaveText('ツールを選ぶ');
});

for (const id of ['ip-address', 'rdap-lookup', 'system-info', 'width-converter', 'markdown-table', 'sql-formatter', 'json-formatter', 'regex-visualizer', 'datetime', 'japanese-calendar']) {
  test(`直接URLと再読み込み: ${id}`, async ({ page }) => {
    await page.goto(`./?tool=${id}`);
    const link = page.getByRole('navigation').locator(`[data-tool-id="${id}"]`);
    await expect(link).toHaveAttribute('aria-current', 'page');
    const name = await link.textContent();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name!);
    if (id === 'regex-visualizer') await expect(page).toHaveTitle('正規表現ビジュアライザー | Web Toolbox');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name!);
    if (id === 'regex-visualizer') await expect(page).toHaveTitle('正規表現ビジュアライザー | Web Toolbox');
  });
}

for (const id of ['not-a-tool', '']) {
  test(`不正IDをホームに置き換えない: ${id}`, async ({ page }) => {
    await page.goto(`./?tool=${id}&keep=yes`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('ツールが見つかりません');
    await expect(page).toHaveTitle('ツールが見つかりません | Web Toolbox');
    await expect(page.getByRole('navigation').locator('[aria-current]')).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get('tool')).toBe(id);
    await page.getByRole('link', { name: '既定のツールを開く' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('IPアドレス確認');
    await page.getByRole('link', { name: 'ホーム', exact: true }).click();
    await expect(page).toHaveURL(/\?keep=yes$/);
  });
}

test('テーマのOS追従・手動保存・復元・システムへの復帰', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  const theme = page.getByRole('combobox', { name: 'テーマ' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await theme.selectOption('light');
  await page.reload();
  await expect(theme).toHaveValue('light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await theme.selectOption('system');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('web-toolbox-theme'))).toBeNull();
});

test('ストレージへのアクセスが拒否されても起動できる', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ツールを選ぶ');
  await page.getByRole('combobox', { name: 'テーマ' }).selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('モバイルメニューの開閉・フォーカス・選択・デスクトップ復帰', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const menu = page.getByRole('button', { name: 'ツールメニューを開く' });
  const dialog = page.getByRole('dialog');
  await expect(page.getByRole('navigation')).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'ホーム', exact: true })).toBeFocused();
  await expect(dialog.locator('nav a > svg')).toHaveCount(tools.length + 1);
  const regexLink = dialog.getByRole('link', { name: '正規表現ビジュアライザー', exact: true });
  await expect(regexLink.locator('.sidebar-label')).toHaveText('正規表現ビジュアライザー');
  await expect(regexLink).not.toHaveAttribute('aria-label');
  await expect(regexLink).not.toHaveAttribute('aria-current');
  await expect(regexLink.locator('svg')).toBeVisible();
  // 最後のリンクからTabを押すとダイアログ内に戻る。
  await dialog.getByRole('link', { name: 'Mermaid → 画像', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: '閉じる', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('link', { name: 'Mermaid → 画像', exact: true })).toBeFocused();
  // 境界以外では通常のTab順序を維持する。
  await dialog.getByRole('button', { name: '閉じる', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('link', { name: 'ホーム', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Web Toolbox', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'テーマ' })).toBeFocused();
  await menu.click();
  await dialog.getByRole('link', { name: '日時・UTC変換', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('日時・UTC変換');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await menu.click();
  await expect(dialog.getByRole('link', { name: '日時・UTC変換', exact: true })).toHaveAttribute('aria-current', 'page');
  await dialog.getByRole('link', { name: 'ホーム', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ツールを選ぶ');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await menu.click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(menu).toBeHidden();
  await expect(page.locator('.sidebar .close-menu')).toBeHidden();
});

test('ロード中にホームへ戻っても古いツールが画面・タイトル・フォーカスを奪わない', async ({ page }) => {
  await page.goto('./');
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let requested!: (url: string) => void;
  const pending = new Promise<string>(resolve => { requested = resolve; });
  // ホーム起動後の動的JSだけを保留し、ビルドのハッシュやチャンク名に依存しない。
  await page.route('**/*.js', async route => {
    const response = await route.fetch();
    requested(route.request().url());
    await gate;
    await route.fulfill({ response });
  });
  try {
    await page.locator('.tool-card[data-tool-id="width-converter"]').click();
    const moduleUrl = await pending;
    await expect(page.getByText('読み込み中です…', { exact: true })).toBeVisible();
    await expect(page.locator('.tool-content')).toHaveAttribute('aria-busy', 'true');
    await expect(page).toHaveTitle('全角・半角変換 | Web Toolbox');
    await page.getByRole('link', { name: 'ホーム', exact: true }).click();
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('ツールを選ぶ');
    await expect(heading).toBeFocused();
    const theme = page.getByRole('combobox', { name: 'テーマ' });
    await theme.focus();
    release();
    // 同じモジュールの評価完了を待ち、旧ロードの完了前に検証が終わるのを防ぐ。
    await page.evaluate(url => import(url), moduleUrl);
    await expect(heading).toHaveText('ツールを選ぶ');
    await expect(page).toHaveTitle('Web Toolbox');
    await expect(theme).toBeFocused();
    await expect(page.locator('.tool-content')).not.toHaveAttribute('aria-busy');
    await expect(page).toHaveURL(/\/web-toolbox\/$/);
    await page.locator('.tool-card[data-tool-id="width-converter"]').click();
    await expect(heading).toHaveText('全角・半角変換');
    await expect(heading).toBeFocused();
    await expect(page.getByRole('textbox', { name: '入力', exact: true })).toBeVisible();
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('同じツールの再選択では入力を保持して見出しへフォーカスを戻す', async ({ page }) => {
  await page.goto('./?tool=width-converter');
  const input = page.getByRole('textbox', { name: '入力', exact: true });
  await input.fill('ＡＢＣ');
  const historyLength = await page.evaluate(() => history.length);
  await page.getByRole('navigation').getByRole('link', { name: '全角・半角変換', exact: true }).click();
  await expect(input).toHaveValue('ＡＢＣ');
  await expect(page.getByRole('textbox', { name: '変換結果', exact: true })).toHaveValue('ABC');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test('ホームはアプリと共通の起動コードだけを読み込み、外部通信を行わない', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto('./');
  await expect(page.locator('.tool-card')).toHaveCount(tools.length);
  // load完了までの全通信を確認し、動的チャンクや外部リクエストがないことを検証する。
  await page.waitForLoadState('networkidle');
  expect(requests.every(url => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
  const scripts = requests.filter(url => new URL(url).pathname.endsWith('.js'));
  expect(scripts.map(url => new URL(url).pathname)).toEqual(expect.arrayContaining([
    expect.stringMatching(/^\/web-toolbox\/assets\/index-[\w-]+\.js$/),
    expect.stringMatching(/^\/web-toolbox\/assets\/preload-helper-[\w-]+\.js$/),
  ]));
  expect(scripts).toHaveLength(2);
  await page.locator('.tool-card[data-tool-id="width-converter"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('全角・半角変換');
  // 共通アイコンのチャンクはツールとともに読み込まれ、別ツールのチャンクは読み込まれない。
  const toolScripts = requests.map(url => new URL(url).pathname).filter(path =>
    /\/(ip-address|rdap-lookup|system-info|width-converter|markdown-table|sql-formatter|json-formatter|regex-visualizer|jwt-debugger|password-generator|datetime|japanese-calendar|image-converter|mermaid-image)-[\w-]+\.js$/.test(path),
  );
  expect(toolScripts).toEqual([expect.stringMatching(/\/width-converter-/)]);
});

for (const width of [1280, 390, 320]) {
  for (const theme of ['light', 'dark']) {
    test(`ホームの${width}px・${theme}表示とカード配置`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./');
      await page.getByRole('combobox', { name: 'テーマ' }).selectOption(theme);
      const cards = page.locator('.tool-card');
      for (const card of await cards.all()) {
        const icon = card.locator('h3 > svg');
        await expect(icon).toBeVisible();
        await expect(icon).toHaveCSS('width', '22px');
        expect(await icon.evaluate(element => {
          const style = getComputedStyle(element);
          const range = document.createRange();
          range.selectNode(element.nextSibling!);
          const titleStart = range.getClientRects()[0]!.left;
          return style.stroke === style.color && element.getBoundingClientRect().right < titleStart;
        })).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const first = await cards.nth(0).boundingBox();
      const second = await cards.nth(1).boundingBox();
      if (width >= 760) {
        expect(first!.y).toBe(second!.y);
        expect(second!.x).toBeGreaterThan(first!.x);
      } else {
        expect(first!.x).toBe(second!.x);
        expect(second!.y).toBeGreaterThan(first!.y);
      }
      await cards.first().focus();
      await expect(cards.first()).toHaveCSS('outline-style', 'solid');
    });
  }
}
