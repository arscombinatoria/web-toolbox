import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { tools } from '../src/registry';

for (const tool of [null, ...tools]) {
  test('アクセシビリティ ' + (tool?.name ?? 'ホーム'), async ({ page }) => {
    await page.goto(tool ? './?tool=' + tool.id : './');
    await expect(page.locator('.tool-content')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(tool?.name ?? 'ツールを選ぶ');
    await expect(page.locator('.tool-content')).toHaveAttribute('data-layout', tool?.layout ?? 'wide');
    for (const theme of ['light', 'dark']) {
      await page.getByRole('combobox', { name: 'テーマ' }).selectOption(theme);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const result = await new AxeBuilder({ page }).withTags([
        'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa',
      ]).analyze();
      expect.soft(result.violations.map(v => [v.id, v.nodes.map(n => n.target)]), theme).toEqual([]);
    }
  });
}
