import { expect, test } from './fixtures';

for (const [width, colorScheme] of [[1360, 'light'], [320, 'dark']] as const) {
  test.describe(`${width}px ${colorScheme}`, () => {
    test.use({ viewport: { width, height: 900 }, colorScheme });
    for (const [id, selector] of [
      ['', '.tool-card'],
      ['width-converter', '#width-input'],
      ['password-generator', '#pg-results textarea'],
    ] as const) {
      test(id || 'home', async ({ page }) => {
        await page.goto(id ? './?tool=' + id : './');
        const content = page.locator(selector).first();
        await expect(content).toBeVisible();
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
