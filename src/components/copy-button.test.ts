// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { bindCopyButtons } from './copy-button';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function setup() {
  const status = document.createElement('p');
  const button = document.createElement('button');
  const other = document.createElement('button');
  const writeText = vi.fn<(s: string) => Promise<void>>();
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const controller = bindCopyButtons(status, [
    { button, getText: () => 'first' },
    { button: other, getText: () => 'second', success: '完了' },
  ], '手動でコピーしてください。');
  return { button, other, status, controller, writeText };
}

it('二重実行を防ぎ、後の操作の通知だけを2秒表示する', async () => {
  vi.useFakeTimers();
  const { button, other, status, controller, writeText } = setup();
  let fail!: () => void;
  writeText.mockReturnValueOnce(new Promise<void>((_, reject) => { fail = reject; }))
    .mockResolvedValueOnce(undefined);
  button.click();
  button.click();
  other.click();
  await Promise.resolve();
  fail();
  await Promise.resolve();
  expect(writeText.mock.calls).toEqual([['first'], ['second']]);
  expect(status.textContent).toBe('完了');
  expect(status.dataset.feedback).toBe('success');
  expect(button.disabled).toBe(false);
  vi.advanceTimersByTime(2000);
  expect(status.textContent).toBe('');
  controller.dispose();
});

it('出力変更前の完了が新しいコピーを解除しない。破棄後も通知しない', async () => {
  const { button, status, controller, writeText } = setup();
  const resolve: Array<() => void> = [];
  writeText.mockImplementation(() => new Promise<void>(done => resolve.push(done)));
  button.click();
  controller.invalidate();
  button.click();
  resolve[0]!();
  await Promise.resolve();
  expect(button.disabled).toBe(true);
  expect(status.textContent).toBe('');
  controller.dispose();
  resolve[1]!();
  await Promise.resolve();
  expect(status.textContent).toBe('');
});

it('失敗時の通知にはコピー対象を含めず、再試行できる', async () => {
  const { button, status, controller, writeText } = setup();
  writeText.mockRejectedValueOnce(new Error('first'));
  button.click();
  await Promise.resolve();
  expect(status.textContent).toBe('手動でコピーしてください。');
  expect(status.dataset.feedback).toBe('error');
  expect(button.disabled).toBe(false);
  controller.dispose();
});
