import { expect, test } from './fixtures';

const pages = [
  { id: null, name: 'ツールを選ぶ' },
  { id: 'ip-address', name: 'IPアドレス確認' },
  { id: 'rdap-lookup', name: 'IP登録情報検索' },
  { id: 'system-info', name: 'システム情報' },
  { id: 'width-converter', name: '全角・半角変換' },
  { id: 'markdown-table', name: 'Markdown表変換' },
  { id: 'sql-formatter', name: 'SQL整形' },
  { id: 'json-formatter', name: 'JSON整形' },
  { id: 'regex-visualizer', name: '正規表現ビジュアライザー' },
  { id: 'jwt-debugger', name: 'JWTデバッガー' },
  { id: 'password-generator', name: 'パスワード生成' },
  { id: 'datetime', name: '日時・UTC変換' },
  { id: 'japanese-calendar', name: '西暦・和暦早見表' },
  { id: 'image-converter', name: '画像変換' },
  { id: 'mermaid-image', name: 'Mermaid → 画像' },
] as const;

// 各ツールでは狭幅とサイドバーが出る直後の幅を確認し、共通レイアウトの広幅・テーマ切替は代表ページで確認する。
test('全ページの狭幅とサイドバー境界、および代表ページの広幅・両テーマで横にはみ出さない', async ({ page }) => {
  for (const entry of pages) {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(entry.id === null ? './' : `./?tool=${entry.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(entry.name);
    const representative = entry.id === null || entry.id === 'image-converter';
    const widths = representative ? [320, 768, 1280, 1920] : [320, 768];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const sidebar = page.locator('.sidebar-slot nav');
      if (width > 759) await expect(sidebar).toBeVisible();
      else await expect(sidebar).toBeHidden();
      const themes = representative ? ['light', 'dark'] : ['light'];
      for (const theme of themes) {
        await page.getByRole('combobox', { name: 'テーマ' }).selectOption(theme);
        const geometry = await page.evaluate(() => {
          const content = document.querySelector<HTMLElement>('.tool-content')!;
          const sidebar = document.querySelector<HTMLElement>('.sidebar-slot')!;
          const main = document.querySelector<HTMLElement>('main')!;
          return {
            viewport: document.documentElement.clientWidth,
            document: document.documentElement.scrollWidth,
            content: content.scrollWidth,
            contentClient: content.clientWidth,
            sidebarRight: sidebar.getBoundingClientRect().right,
            mainLeft: main.getBoundingClientRect().left,
            mainRight: main.getBoundingClientRect().right,
            mainWidth: main.getBoundingClientRect().width,
          };
        });
        expect(geometry.document, `${width}px ${theme} ${entry.name} document`).toBeLessThanOrEqual(geometry.viewport);
        expect(geometry.content, `${width}px ${theme} ${entry.name} content`).toBeLessThanOrEqual(geometry.contentClient);
        if (width > 759) {
          expect(geometry.mainLeft, `${width}px ${theme} ${entry.name} sidebar collision`).toBeGreaterThanOrEqual(geometry.sidebarRight);
          const leftGap = geometry.mainLeft - geometry.sidebarRight;
          const rightGap = geometry.viewport - geometry.mainRight;
          expect(Math.abs(leftGap - rightGap), `${width}px ${theme} ${entry.name} centering`).toBeLessThanOrEqual(1);
        }
        if (width === 1920) {
          expect(geometry.mainWidth, `${theme} ${entry.name} wider than previous 75rem cap`).toBeGreaterThan(1200);
        }
        if (entry.id === 'regex-visualizer' && width > 759) {
          const link = page.getByRole('navigation').getByRole('link', { name: entry.name, exact: true });
          await expect(link.locator('.sidebar-label')).toHaveText(entry.name);
          await expect(link).not.toHaveAttribute('aria-label');
        }
      }
    }
  }
});

for (const [tool, name] of [
  ['width-converter', '変換対象'],
  ['regex-visualizer', 'フラグ'],
  ['password-generator', '使用する文字（各1文字以上）'],
] as const) {
  test(`${name}は操作領域を保ち、左詰めで折り返す`, async ({ page }) => {
    await page.goto(`./?tool=${tool}`);
    const list = page.getByRole('group', { name, exact: true }).locator('.ui-choice-list');
    const first = list.getByRole('checkbox').first();
    await expect(first).toBeVisible();
    for (const width of [320, 390, 540, 541, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.getByRole('combobox', { name: 'テーマ' }).selectOption(theme);
        const { left, right, items } = await list.evaluate(element => {
          const rect = element.getBoundingClientRect();
          return {
            left: rect.left, right: rect.right,
            items: Array.from(element.querySelectorAll('label'), label => label.getBoundingClientRect().toJSON()),
          };
        });
        expect(right).toBeLessThanOrEqual(width);
        expect(items.length).toBeGreaterThan(1);
        for (const [i, item] of items.entries()) {
          expect(item.width).toBeGreaterThanOrEqual(44);
          expect(item.height).toBeGreaterThanOrEqual(44);
          expect(item.right).toBeLessThanOrEqual(right);
          const previous = items[i - 1];
          const sameRow = previous && previous.top === item.top;
          expect(item.left - (sameRow ? previous.right : left)).toBeCloseTo(8, 0);
          if (previous && !sameRow) expect(item.top - previous.bottom).toBeCloseTo(8, 0);
        }
      }
    }
    const label = list.locator('label').first();
    await expect(label).toHaveCSS('padding-inline-start', '8px');
    await expect(label).toHaveCSS('padding-inline-end', '8px');
    const before = await label.boundingBox();
    const checked = await first.isChecked();
    await label.click();
    await expect(first).toBeChecked({ checked: !checked });
    expect(await label.boundingBox()).toEqual(before);
    await first.press('Space');
    await expect(first).toBeChecked({ checked });
  });
}
