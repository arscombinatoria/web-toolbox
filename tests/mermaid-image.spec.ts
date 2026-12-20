import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';

const flowchart = 'flowchart LR\n  A[開始地点] --> B[確認済み]';
const sequence = 'sequenceDiagram\n  participant A as 送信側\n  participant B as 受信側\n  A->>B: 確認メッセージ';

async function download(page: Page, button: Locator, format: 'svg' | 'png') {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(file.suggestedFilename()).toMatch(new RegExp('^mermaid-\\d{8}-\\d{6}\\.' + format + '$'));
  expect(await file.failure()).toBeNull();
  return readFile(await file.path());
}

async function pngPixels(page: Page, png: Buffer) {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let nonWhite = 0;
    let opaque = true;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255) nonWhite++;
      if (data[i + 3] !== 255) opaque = false;
    }
    return { width: canvas.width, height: canvas.height, nonWhite, opaque };
  }, png.toString('base64'));
}

async function checkTextFits(page: Page, svg: string, labels: string[]) {
  const measured = await page.evaluate(async ({ svg, labels }) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const frame = document.createElement('iframe');
    try {
      const loaded = new Promise<void>((resolve) => { frame.onload = () => resolve(); });
      frame.src = url;
      document.body.append(frame);
      await loaded;
      const doc = frame.contentDocument!;
      const bounds = doc.documentElement.getBoundingClientRect();
      return labels.map((label) => {
        const text = Array.from(doc.querySelectorAll('text')).find((item) => item.textContent?.includes(label));
        const box = text?.getBoundingClientRect();
        return !!box && box.width > 0 && box.height > 0 &&
          box.left >= bounds.left - 1 && box.right <= bounds.right + 1 &&
          box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1;
      });
    } finally {
      frame.remove();
      URL.revokeObjectURL(url);
    }
  }, { svg, labels });
  expect(measured).toEqual(labels.map(() => true));
}

for (const viewportWidth of [1280, 320]) {
  for (const direction of ['LR', 'TD']) {
    test(`${viewportWidth}px で ${direction} の図を原寸表示し、枠内でスクロールする`, async ({ page }) => {
      await page.setViewportSize({ width: viewportWidth, height: 850 });
      await page.goto('./?tool=mermaid-image');
      const input = page.getByRole('textbox', { name: 'Mermaid 記法' });
      const previewSize = page.getByRole('combobox', { name: '表示サイズ' });
      const scale = page.getByRole('combobox', { name: 'PNG 倍率' });
      const preview = page.getByRole('region', { name: 'プレビュー' });
      const image = preview.getByRole('img', { name: 'Mermaid 図のプレビュー' });
      const svgButton = page.getByRole('button', { name: 'SVG を保存' });
      const pngButton = page.getByRole('button', { name: 'PNG を保存' });

      await expect(previewSize).toHaveValue('fit');
      const chart = `flowchart ${direction}\n` + Array.from({ length: 10 }, (_, i) => `N${i}`).join(' --> ');
      await input.fill(chart);
      await expect(image).toBeVisible();
      const natural = await image.evaluate(async (img: HTMLImageElement) => {
        await img.decode();
        return { width: img.naturalWidth, height: img.naturalHeight };
      });
      if (direction === 'LR') expect((await image.boundingBox())!.width).toBeLessThan(natural.width);

      await scale.selectOption('2');
      const fitSvg = await download(page, svgButton, 'svg');
      const fitPng = await pngPixels(page, await download(page, pngButton, 'png'));
      expect(fitPng).toMatchObject({ width: natural.width * 2, height: natural.height * 2 });

      await previewSize.selectOption('actual');
      await expect(previewSize.locator('option:checked')).toHaveText('原寸（100%）');
      await expect(scale).toHaveValue('2');
      const actualBox = (await image.boundingBox())!;
      expect(actualBox.width).toBeCloseTo(natural.width);
      expect(actualBox.height).toBeCloseTo(natural.height);
      const geometry = () => preview.evaluate((box) => {
        const image = box.querySelector('img')!;
        const rect = box.getBoundingClientRect();
        const drawing = image.getBoundingClientRect();
        return {
          left: box.scrollLeft, top: box.scrollTop,
          maxLeft: box.scrollWidth - box.clientWidth, maxTop: box.scrollHeight - box.clientHeight,
          startX: drawing.left - rect.left - box.clientLeft,
          startY: drawing.top - rect.top - box.clientTop,
          endX: drawing.right - rect.left - box.clientLeft - box.clientWidth,
          endY: drawing.bottom - rect.top - box.clientTop - box.clientHeight,
        };
      });
      const start = await geometry();
      expect(start).toMatchObject({ left: 0, top: 0, startX: 0, startY: 0 });
      const horizontal = direction === 'LR';
      expect(horizontal ? start.maxLeft : start.maxTop).toBeGreaterThan(0);
      expect(horizontal ? start.maxTop : start.maxLeft).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewportWidth);
      await preview.focus();
      await expect(preview).toBeFocused();
      await preview.press(horizontal ? 'ArrowRight' : 'ArrowDown');
      await expect.poll(async () => {
        const { left, top } = await geometry();
        return horizontal ? left : top;
      }).toBeGreaterThan(0);

      await preview.evaluate((box) => { box.scrollTo(box.scrollWidth, box.scrollHeight); });
      const end = await geometry();
      // scrollWidth and clientWidth round to integers, while offsets can be fractional.
      expect(Math.abs(end.left - start.maxLeft)).toBeLessThanOrEqual(1);
      expect(Math.abs(end.top - start.maxTop)).toBeLessThanOrEqual(1);
      expect(Math.abs(horizontal ? end.endX : end.endY)).toBeLessThanOrEqual(1);

      expect(await download(page, svgButton, 'svg')).toEqual(fitSvg);
      expect(await pngPixels(page, await download(page, pngButton, 'png'))).toEqual(fitPng);
      await previewSize.selectOption('fit');
      const fit = await geometry();
      expect(fit.left).toBe(0);
      expect(fit.top).toBe(0);
      if (horizontal) expect((await image.boundingBox())!.width).toBeLessThan(natural.width);
    });
  }
}

test('公開パスの直リンクから日本語ラベルの SVG と 1×・2× PNG を保存する', async ({ page }) => {
  await page.goto('./?tool=mermaid-image');
  await expect(page).toHaveURL(/\/web-toolbox\/\?tool=mermaid-image$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mermaid → 画像');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Mermaid → 画像' })).toHaveAttribute('aria-current', 'page');
  const input = page.getByRole('textbox', { name: 'Mermaid 記法' });
  const preview = page.getByRole('img', { name: 'Mermaid 図のプレビュー' });
  const svgButton = page.getByRole('button', { name: 'SVG を保存' });
  const pngButton = page.getByRole('button', { name: 'PNG を保存' });
  const scale = page.getByRole('combobox', { name: 'PNG 倍率' });
  await expect(scale).toHaveValue('1');
  await expect(svgButton).toBeDisabled();
  await input.fill(flowchart);
  await expect(preview).toBeVisible();
  const natural = await preview.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight, src: img.src };
  });
  const columns = page.locator('.mermaid-columns > section');
  const editorBox = (await columns.first().boundingBox())!;
  const resultBox = (await columns.last().boundingBox())!;
  expect(resultBox.x).toBeGreaterThanOrEqual(editorBox.x + editorBox.width);
  expect(resultBox.y).toBe(editorBox.y);

  const svg = (await download(page, svgButton, 'svg')).toString('utf8');
  expect(svg).toBe(await page.evaluate(async (url) => (await fetch(url)).text(), natural.src));
  expect(svg).toMatch(/^<svg [\s\S]+<\/svg>$/);
  expect(svg).toContain('開始地点');
  expect(svg).toContain('確認済み');
  expect(svg).not.toMatch(/<(?:script|foreignObject|image|a)\b|\son\w+=|(?:xlink:)?href=|url\((?!["']?#)/i);
  await checkTextFits(page, svg, ['開始地点', '確認済み']);

  const png1 = await pngPixels(page, await download(page, pngButton, 'png'));
  expect(png1).toMatchObject({ width: natural.width, height: natural.height, opaque: true });
  expect(png1.nonWhite).toBeGreaterThan(100);
  await scale.selectOption('2');
  const png2 = await pngPixels(page, await download(page, pngButton, 'png'));
  expect(png2).toMatchObject({ width: png1.width * 2, height: png1.height * 2, opaque: true });
  expect(png2.nonWhite).toBeGreaterThan(png1.nonWhite * 3);
});

test('入れ子のフローチャートで改行・基本装飾を保ってSVGとPNGを出力する', async ({ page }) => {
  await page.goto('./?tool=mermaid-image');
  const source = [
    'flowchart TD',
    '  subgraph All["全体"]',
    '    subgraph Group["グループ"]',
    '      A["一行目<br/>二行目"]',
    '    end',
    '    B["完了"]',
    '    Group --> B',
    '  end',
    '  classDef accent fill:#3b6cb7,stroke:#284b82,stroke-width:1.5px,color:#ffffff',
    '  class A accent',
    '  style Group fill:#dce6f7,stroke:#4a6fa5,stroke-width:1px',
  ].join('\n');
  await page.getByRole('textbox', { name: 'Mermaid 記法' }).fill(source);
  const svgButton = page.getByRole('button', { name: 'SVG を保存' });
  await expect(svgButton).toBeEnabled();
  const svg = (await download(page, svgButton, 'svg')).toString('utf8');
  expect(svg).not.toMatch(/<foreignObject|<br\b/i);
  const lines = await page.evaluate((markup: string) => {
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const matching = [...doc.querySelectorAll('tspan')].filter(el => el.children.length === 0);
    return matching.map(el => el.textContent?.trim());
  }, svg);
  expect(lines).toEqual(expect.arrayContaining(['一行目', '二行目']));
  expect(svg).toMatch(/#3b6cb7|rgb\(59,\s*108,\s*183\)/i);
  expect(svg).toMatch(/#dce6f7|rgb\(220,\s*230,\s*247\)/i);
  const png = await pngPixels(page, await download(page, page.getByRole('button', { name: 'PNG を保存' }), 'png'));
  expect(png.nonWhite).toBeGreaterThan(100);
});

test('320px のダーク表示で Markdown 内のシーケンス図を開き、編集時に保存を無効化する', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./?tool=mermaid-image');
  const input = page.getByRole('textbox', { name: 'Mermaid 記法' });
  const svgButton = page.getByRole('button', { name: 'SVG を保存' });
  const pngButton = page.getByRole('button', { name: 'PNG を保存' });
  const sample = page.getByRole('button', { name: 'サンプルを入れる', exact: true });
  await expect(sample.locator('svg.icon[aria-hidden="true"]')).toBeVisible();
  await input.fill('~~~mermaid\n' + sequence + '\n~~~');
  const svg = (await download(page, svgButton, 'svg')).toString('utf8');
  await checkTextFits(page, svg, ['送信側', '受信側', '確認メッセージ']);
  const sections = page.locator('.mermaid-columns > section');
  const editor = (await sections.first().boundingBox())!;
  const result = (await sections.last().boundingBox())!;
  expect(result.y).toBeGreaterThan(editor.y + editor.height);
  const preview = (await page.getByRole('img', { name: 'Mermaid 図のプレビュー' }).boundingBox())!;
  const button = (await pngButton.boundingBox())!;
  expect(button.y).toBeGreaterThanOrEqual(preview.y + preview.height);
  for (const button of [svgButton, pngButton]) {
    await expect(button.locator('svg.icon[aria-hidden="true"]')).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await input.fill('flowchart TD\n A[ラベルが閉じていない');
  await expect(svgButton).toBeDisabled();
  await expect(pngButton).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText('Mermaid の構文を確認してください。（2行目付近）');
  await expect(page.locator('.mermaid-preview img')).not.toHaveAttribute('src');
  await input.fill('flowchart TD\n' + Array.from({ length: 151 }, (_, i) => `A${i} --> A${i + 1}`).join('\n'));
  await expect(page.getByRole('status')).toContainText('接続数は 150');
  await expect(svgButton).toBeDisabled();
  await input.fill(' '.repeat(12_001));
  await expect(page.getByRole('status')).toContainText('12,000');
  await input.fill('');
  await expect(page.getByRole('status')).toHaveText('Mermaid 記法を入力してください。');
});

test('実際の構文エラーは確認できた入力行だけを表示する', async ({ page }) => {
  const probes = {
    flow: 'flowchart TD\n A --> B\n C @@@ secretProbe\n B --> E',
    sequence: 'sequenceDiagram\n A->>B: test\n secretProbe\n B->>A: reply',
  };
  const consoleMessages: string[] = [];
  page.on('console', (message) => consoleMessages.push(message.text()));
  page.on('pageerror', (error) => consoleMessages.push(error.message));
  await page.addInitScript(() => {
    const replies: Array<{ keys: string[]; error: unknown; line: unknown }> = [];
    Object.assign(window, { mermaidErrorReplies: replies });
    window.addEventListener('message', ({ data }) => {
      if (data?.type === 'mermaid-result' && data.error) {
        replies.push({ keys: Object.keys(data).sort(), error: data.error, line: data.line });
      }
    });
  });
  await page.goto('./?tool=mermaid-image');
  const input = page.getByRole('textbox', { name: 'Mermaid 記法' });
  const status = page.getByRole('status');
  const fallback = 'Mermaid の構文を確認してください。';
  const fenced = ('\n```mermaid\n\n' + probes.flow + '\n```').replaceAll('\n', '\r\n');

  const cases = [
    { source: probes.flow, line: 3 },
    { source: '\n' + probes.sequence, line: 4 },
    { source: fenced, line: 6 },
    { source: 'sequenceDiagram\n A->>B: test\n participant' },
    { source: 'flowchart TD\n A --> B\n C[secretProbe', line: 3 },
    { source: 'sequenceDiagram\n A->>B: test\n loop example\n B->>A: reply', line: 3 },
  ];
  for (const { source, line } of cases) {
    await input.fill(source);
    await expect(status).toHaveText(line ? `${fallback}（${line}行目付近）` : fallback);
    await expect(page.getByRole('button', { name: 'SVG を保存' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'PNG を保存' })).toBeDisabled();
  }
  const replies = await page.evaluate(() => Reflect.get(window, 'mermaidErrorReplies'));
  expect(replies).toEqual(cases.map(({ line }) => ({
    keys: line ? ['error', 'id', 'line', 'type'] : ['error', 'id', 'type'],
    error: 'syntax',
    line,
  })));
  expect(consoleMessages.join('\n')).not.toMatch(/secretProbe|Parse error on line|Lexical error on line/);
});

test('描画は遅延読み込みし、入力の外部リソース・設定と iframe の外部通信を遮断する', async ({ page }) => {
  const requests: string[] = [];
  const outside = 'https://mermaid-resource.example.test';
  page.on('request', (request) => requests.push(request.url()));
  const attemptedNetwork: string[] = [];
  await page.route(outside + '/**', (route) => {
    attemptedNetwork.push(route.request().url());
    return route.abort();
  });
  await page.goto('./');
  expect(requests.every((url) => !url.includes('mermaid'))).toBe(true);
  await page.locator('.tool-card[data-tool-id="mermaid-image"]').click();
  const input = page.getByRole('textbox', { name: 'Mermaid 記法' });
  const status = page.getByRole('status');
  for (const source of [
    `flowchart TD\nA@{ img: "${outside}/shape.png" }`,
    `flowchart TD\nA["<img src='${outside}/label.png'>"]`,
    `flowchart TD\nA --> B\nclick A "${outside}/link"`,
    `sequenceDiagram\nlinks A: {"docs": "${outside}/link"}`,
    '---\nconfig:\n  htmlLabels: true\n---\n' + flowchart,
    '%%{init: {"securityLevel":"loose"}}%%\n' + flowchart,
    `flowchart TD\nclassDef custom fill:url(${outside}/style.svg)`,
  ]) {
    await input.fill(source);
    await expect(status).toContainText('使用できません');
    await expect(page.getByRole('button', { name: 'SVG を保存' })).toBeDisabled();
  }

  await input.fill(flowchart);
  await expect(page.getByRole('img', { name: 'Mermaid 図のプレビュー' })).toBeVisible();
  expect(requests.filter((url) => /^https?:/.test(url) && new URL(url).origin !== new URL(page.url()).origin)).toEqual([]);
  const frame = page.frames().find((item) => item.url().endsWith('/web-toolbox/mermaid-renderer.html'))!;
  const violations = await frame.evaluate(async (site) => {
    const blocked = new Set<string>();
    const observed = new Promise<string[]>((resolve) => {
      document.addEventListener('securitypolicyviolation', (event) => {
        blocked.add(event.effectiveDirective);
        if (blocked.size === 3) resolve([...blocked].sort());
      });
    });
    const image = document.createElement('img');
    image.src = site + '/csp-image.png';
    document.body.append(image);
    void fetch(site + '/csp-connect').catch(() => {});
    void new FontFace('CspProbe', `url(${site}/csp-font.woff2)`).load().catch(() => {});
    return observed;
  }, outside);
  expect(violations).toEqual(['connect-src', 'font-src', 'img-src']);
  // ChromiumではCSPによる遮断もrequestイベントに出るため、ネットワークへの到達はrouteで確認する。
  expect(attemptedNetwork).toEqual([]);

  await page.getByRole('link', { name: 'ホーム', exact: true }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('空欄にサンプルを入れ、倍率別の表示寸法とダウンロードを確認する', async ({ page }) => {
  await page.goto('./?tool=mermaid-image');
  const input = page.getByRole('textbox', { name: 'Mermaid 記法' });
  const sample = page.getByRole('button', { name: 'サンプルを入れる' });
  const status = page.getByRole('status');
  const svgButton = page.getByRole('button', { name: 'SVG を保存' });
  const pngButton = page.getByRole('button', { name: 'PNG を保存' });
  await expect(input).toBeEmpty();
  await page.getByText('対応範囲', { exact: true }).click();
  await expect(page.getByText('sequenceDiagram', { exact: true })).toBeVisible();
  await page.getByText('対応範囲', { exact: true }).click();
  await sample.focus();
  await sample.press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(/flowchart TD.*受付/s);
  await expect(sample).toHaveCount(0);
  const svg = (await download(page, svgButton, 'svg')).toString('utf8');
  expect(svg).toContain('内容を確認');
  expect(svg).not.toContain('var(');
  // Sample only: inspect the middle label and the gap above it, away from the node borders.
  const colors = await page.locator('.mermaid-preview img').evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const canvas = document.createElement('canvas');
    const width = canvas.width = image.naturalWidth;
    const height = canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    const middle = ctx.getImageData(width / 2 - 30, height / 2 - 8, 60, 16).data;
    const gap = ctx.getImageData(width / 2 - 8, height * 0.25, 16, height * 0.15).data;
    const darkPixels = (data: Uint8ClampedArray) =>
      data.filter((value, i) => i % 4 === 0 && value < 160).length;
    return { ink: darkPixels(middle), connector: darkPixels(gap), background: ctx.getImageData(20, height / 2, 1, 1).data[0] };
  });
  expect(colors.background).toBeGreaterThan(180);
  expect(colors.background).toBeLessThan(255);
  expect(colors.ink).toBeGreaterThan(20);
  expect(colors.connector).toBeGreaterThan(20);
  const { width, height } = await pngPixels(page, await download(page, pngButton, 'png'));
  await expect(status).toHaveText(`SVG: ${width} × ${height} px / PNG (1×): ${width} × ${height} px`);
  await page.getByRole('combobox', { name: 'PNG 倍率' }).selectOption('2');
  await expect(status).toHaveText(`SVG: ${width} × ${height} px / PNG (2×): ${width * 2} × ${height * 2} px`);
  expect(await pngPixels(page, await download(page, pngButton, 'png')))
    .toMatchObject({ width: width * 2, height: height * 2 });
  await input.clear();
  await expect(sample).toBeVisible();
});

test('2× PNG の寸法上限を超えても SVG をダウンロードできる', async ({ page }) => {
  await page.goto('./?tool=mermaid-image');
  const chart = 'flowchart LR\n' + Array.from({ length: 14 }, (_, i) => `N${i}`).join(' --> ');
  await page.getByRole('textbox', { name: 'Mermaid 記法' }).fill(chart);
  const svgButton = page.getByRole('button', { name: 'SVG を保存' });
  const pngButton = page.getByRole('button', { name: 'PNG を保存' });
  await expect(pngButton).toBeEnabled();
  const preview = page.getByRole('img', { name: 'Mermaid 図のプレビュー' });
  const { width, height } = await preview.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  });
  expect(width).toBeGreaterThan(2048);
  await page.getByRole('combobox', { name: 'PNG 倍率' }).selectOption('2');
  await expect(pngButton).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText(
    `SVG: ${width} × ${height} px / PNG (2×): ${width * 2} × ${height * 2} px。この倍率では PNG の寸法上限を超えます。`,
  );
  const svg = (await download(page, svgButton, 'svg')).toString('utf8');
  expect(svg).toContain(`width="${width}"`);
  await page.getByRole('combobox', { name: 'PNG 倍率' }).selectOption('1');
  await expect(pngButton).toBeEnabled();
});
