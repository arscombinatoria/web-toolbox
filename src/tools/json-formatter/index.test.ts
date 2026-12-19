// @vitest-environment jsdom
import { expect, it, vi, afterEach } from 'vitest';
import { mount } from './index';
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('IME、連続入力、破棄時に古い応答を表示しない', () => {
  vi.useFakeTimers();
  const workers: Fake[] = [];
  class Fake {
    terminate = vi.fn();
    postMessage = vi.fn();
    onmessage!: (e: unknown) => void;
    constructor() {
      workers.push(this);
    }
    complete() {
      this.onmessage({
        data: {
          requestId: this.postMessage.mock.calls[0]![0].requestId,
          inputStats: { characters: 1, bytes: 1 },
          result: { ok: true, output: '1', warnings: [], stats: { characters: 1, bytes: 1 } },
        },
      });
    }
  }
  vi.stubGlobal('Worker', Fake);
  const root = document.createElement('div');
  const dispose = mount(root);
  const input = root.querySelector('textarea')!;
  const output = root.querySelector('code')!;
  const read = vi.spyOn(input, 'value', 'get');
  input.dispatchEvent(new Event('compositionstart'));
  input.value = '1';
  input.dispatchEvent(new Event('input'));
  vi.advanceTimersByTime(300);
  expect(workers).toHaveLength(0);
  input.dispatchEvent(new Event('compositionend'));
  vi.advanceTimersByTime(199);
  expect(read).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(read).toHaveBeenCalledOnce();
  input.value = '2';
  input.dispatchEvent(new Event('input'));
  expect(workers[0]!.terminate).toHaveBeenCalled();
  workers[0]!.complete();
  expect(output.textContent).toBe('');
  vi.advanceTimersByTime(200);
  dispose();
  workers[1]!.complete();
  expect(output.textContent).toBe('');
  expect(root.childElementCount).toBe(0);
});
