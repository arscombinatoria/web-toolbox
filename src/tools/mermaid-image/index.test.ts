// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from './index';
import { messages } from './logic';
import type { Rendered } from './protocol';

const mocks = vi.hoisted(() => ({
  render: vi.fn(),
  disposeRenderer: vi.fn(),
  makePng: vi.fn(),
  save: vi.fn(),
  disposeDownloads: vi.fn(),
  createUrl: vi.fn(),
  revokeUrl: vi.fn(),
}));
vi.mock('./renderer', () => ({
  createRenderer: () => ({ render: mocks.render, dispose: mocks.disposeRenderer }),
}));
vi.mock('./export', () => ({
  makePng: mocks.makePng,
  createDownloads: () => ({ save: mocks.save, dispose: mocks.disposeDownloads }),
}));

const chart = 'flowchart TD\nA[開始] --> B[完了]';
const drawing = { svg: '<svg />', width: 200, height: 100 };
let dispose: () => void;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal('URL', Object.assign(class extends URL {}, {
    createObjectURL: mocks.createUrl,
    revokeObjectURL: mocks.revokeUrl,
  }));
  mocks.createUrl.mockReturnValue('blob:test');
});
afterEach(() => {
  dispose?.();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function open() {
  const container = document.createElement('div');
  dispose = mount(container);
  const input = container.querySelector('textarea')!;
  return {
    input,
    sample: container.querySelector<HTMLButtonElement>('.mermaid-sample')!,
    edit(value: string) {
      input.value = value;
      input.dispatchEvent(new InputEvent('input'));
    },
    svg: container.querySelector<HTMLButtonElement>('[data-svg]')!,
    png: container.querySelector<HTMLButtonElement>('[data-png]')!,
    scale: container.querySelector<HTMLSelectElement>('.mermaid-actions select')!,
    preview: container.querySelector<HTMLElement>('.mermaid-preview')!,
    previewSize: container.querySelector<HTMLSelectElement>('#mermaid-preview-size')!,
    status: container.querySelector('[role="status"]')!,
    image: container.querySelector('img')!,
  };
}

it('原寸表示の切り替えはプレビューだけに適用し、枠内のスクロールを戻す', async () => {
  mocks.render.mockResolvedValue(drawing);
  mocks.makePng.mockResolvedValue(new Blob());
  const ui = open();
  expect(ui.preview.tabIndex).toBe(0);
  expect(ui.previewSize.value).toBe('fit');
  ui.edit(chart);
  await vi.advanceTimersByTimeAsync(400);
  ui.scale.value = '2';
  ui.scale.dispatchEvent(new Event('change'));
  ui.previewSize.value = 'actual';
  ui.previewSize.dispatchEvent(new Event('change'));
  expect(ui.preview.classList.contains('is-actual-size')).toBe(true);
  expect(ui.image.getAttribute('src')).toBe('blob:test');
  expect(mocks.render).toHaveBeenCalledOnce();
  ui.png.click();
  expect(mocks.makePng.mock.calls[0]?.[1]).toMatchObject({ width: drawing.width, height: drawing.height });
  expect(mocks.makePng.mock.calls[0]?.[2]).toBe(2);
  ui.preview.scrollLeft = 30;
  ui.preview.scrollTop = 40;
  ui.previewSize.value = 'fit';
  ui.previewSize.dispatchEvent(new Event('change'));
  expect(ui.preview.classList.contains('is-actual-size')).toBe(false);
  expect(ui.preview.scrollLeft).toBe(0);
  expect(ui.preview.scrollTop).toBe(0);
  await Promise.resolve();
  expect(mocks.save).toHaveBeenCalledOnce();
});

it('SVG・PNGは保存操作時のローカル日時で命名し、PNGの変換時間は含めない', async () => {
  mocks.render.mockResolvedValue(drawing);
  const encoded = deferred<Blob>();
  mocks.makePng.mockReturnValue(encoded.promise);
  const ui = open();
  vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 55));
  ui.edit(chart);
  await vi.advanceTimersByTimeAsync(400);

  vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59, 500));
  ui.svg.click();
  ui.png.click();
  expect(mocks.save).toHaveBeenCalledExactlyOnceWith(expect.any(Blob), 'mermaid-20261231-235959.svg');

  vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 1));
  const png = new Blob();
  encoded.resolve(png);
  await Promise.resolve();
  expect(mocks.save).toHaveBeenNthCalledWith(2, png, 'mermaid-20261231-235959.png');
  ui.svg.click();
  expect(mocks.save).toHaveBeenNthCalledWith(3, expect.any(Blob), 'mermaid-20270101-000001.svg');
});

it('IME を待ち、入力確定から 400ms 後に最新の図を描画する', async () => {
  mocks.render.mockResolvedValue(drawing);
  const ui = open();
  expect(ui.status.textContent).toBe(messages.empty);
  ui.input.dispatchEvent(new CompositionEvent('compositionstart'));
  ui.edit(chart);
  await vi.advanceTimersByTimeAsync(500);
  expect(mocks.render).not.toHaveBeenCalled();
  expect(ui.svg.disabled).toBe(true);
  ui.input.dispatchEvent(new CompositionEvent('compositionend'));
  await vi.advanceTimersByTimeAsync(399);
  expect(mocks.render).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(mocks.render).toHaveBeenCalledOnce();
  expect(ui.svg.disabled).toBe(false);
  expect(ui.png.disabled).toBe(false);
});

it('古い描画が遅れて完了しても最新の図・プレビュー URL を置き換えない', async () => {
  const older = deferred<Rendered>();
  mocks.render.mockReturnValueOnce(older.promise).mockResolvedValueOnce(drawing);
  const ui = open();
  ui.edit(chart);
  await vi.advanceTimersByTimeAsync(400);
  ui.edit(chart + '\nB --> C');
  expect(ui.svg.disabled).toBe(true);
  expect(mocks.render.mock.calls[0]?.[1].aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(400);
  older.resolve({ ...drawing, width: 25 });
  await Promise.resolve();
  expect(ui.status.textContent).toBe('SVG: 200 × 100 px / PNG (1×): 200 × 100 px');
  expect(mocks.createUrl).toHaveBeenCalledOnce();
  ui.edit('');
  expect(ui.image.hasAttribute('src')).toBe(false);
  expect(ui.svg.disabled).toBe(true);
  expect(ui.png.disabled).toBe(true);
  expect(mocks.revokeUrl).toHaveBeenCalledExactlyOnceWith('blob:test');
});

it('編集中・倍率変更・離脱の PNG を保存せず、新しい描画の状態を保持する', async () => {
  mocks.render.mockResolvedValue(drawing);
  const attempts = Array.from({ length: 3 }, () => deferred<Blob>());
  for (const attempt of attempts) mocks.makePng.mockReturnValueOnce(attempt.promise);
  const ui = open();
  ui.edit(chart);
  await vi.advanceTimersByTimeAsync(400);
  ui.png.click();
  expect(ui.png.disabled).toBe(true);
  expect(ui.svg.disabled).toBe(false);
  expect(ui.status.textContent).toContain('PNG を作成中…');
  ui.scale.value = '2';
  ui.scale.dispatchEvent(new Event('change'));
  expect(mocks.makePng.mock.calls[0]?.[3].aborted).toBe(true);
  ui.png.click();
  attempts[0]!.resolve(new Blob());
  await Promise.resolve();
  expect(ui.png.disabled).toBe(true);

  ui.edit(chart + '\nB --> C');
  attempts[1]!.resolve(new Blob());
  expect(ui.svg.disabled).toBe(true);
  await vi.advanceTimersByTimeAsync(400);
  expect(ui.png.disabled).toBe(false);
  ui.png.click();
  dispose();
  expect(mocks.makePng.mock.calls[2]?.[3].aborted).toBe(true);
  attempts[2]!.resolve(new Blob());
  await Promise.resolve();
  expect(mocks.save).not.toHaveBeenCalled();
  expect(mocks.disposeRenderer).toHaveBeenCalledOnce();
  expect(mocks.disposeDownloads).toHaveBeenCalledOnce();
  expect(mocks.revokeUrl).toHaveBeenCalledTimes(2);
});

it('2× の寸法上限を超えても SVG の寸法と保存が残る', async () => {
  mocks.render.mockResolvedValue({ ...drawing, width: 2049 });
  const ui = open();
  ui.edit(chart);
  await vi.advanceTimersByTimeAsync(400);
  expect(ui.png.disabled).toBe(false);
  ui.scale.value = '2';
  ui.scale.dispatchEvent(new Event('change'));
  expect(ui.status.textContent).toContain('SVG: 2049 × 100 px / PNG (2×): 4098 × 200 px');
  expect(ui.status.textContent).toContain('寸法上限');
  expect(ui.png.disabled).toBe(true);
  expect(ui.svg.disabled).toBe(false);
  ui.svg.click();
  expect(mocks.save).toHaveBeenCalledOnce();
});

it('空欄をサンプルで描画し、入力済みの内容は保持する', async () => {
  mocks.render.mockResolvedValue(drawing);
  const ui = open();
  expect(ui.sample.hidden).toBe(false);
  ui.sample.click();
  expect(ui.status.textContent).toBe('図を描画中…');
  expect(ui.sample.hidden).toBe(true);
  expect(ui.input.value).toContain('受付');
  await vi.advanceTimersByTimeAsync(400);
  expect(mocks.render.mock.calls[0]?.[0]).toBe(ui.input.value);
  expect(ui.svg.disabled).toBe(false);
  ui.edit(chart);
  ui.sample.click();
  expect(ui.input.value).toBe(chart);
  ui.edit(' ');
  expect(ui.sample.hidden).toBe(true);
  ui.edit('');
  expect(ui.sample.hidden).toBe(false);
});
