// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from './index';
import type { FormatRequest } from './types';

const workers: FakeWorker[] = [];
class FakeWorker {
  constructor() { workers.push(this); }
  terminate = vi.fn();
  postMessage = vi.fn<(request: FormatRequest) => void>();
  onmessage!: (event: { data: unknown }) => void;
  finish(output: string) {
    const requestId = this.postMessage.mock.calls.at(-1)![0].requestId;
    this.onmessage({ data: { requestId, ok: true, output } });
  }
}

const host = document.createElement('div');
let dispose: () => void;
const input = () => host.querySelector<HTMLTextAreaElement>('#sql-input')!;
const output = () => host.querySelector<HTMLTextAreaElement>('#sql-output')!;
const run = () => host.querySelector<HTMLButtonElement>('[data-run]')!;
function edit(value: string) {
  input().value = value;
  input().dispatchEvent(new Event('input'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Worker', FakeWorker);
  dispose = mount(host);
});
afterEach(() => {
  dispose();
  workers.length = 0;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('IME確定から300ms待ち、変更と破棄で古い要求を無効化する', () => {
  input().dispatchEvent(new Event('compositionstart'));
  edit('あ');
  vi.advanceTimersByTime(400);
  input().dispatchEvent(new Event('compositionend'));
  vi.advanceTimersByTime(299);
  expect(workers).toHaveLength(0);
  vi.advanceTimersByTime(1);
  edit('b');
  expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  run().click();
  workers[1]!.finish('B');
  workers[0]!.finish('A');
  expect(output().value).toBe('B');
  edit('c');
  run().click();
  const field = output();
  dispose();
  workers[1]!.finish('C');
  expect(field.value).toBe('');
  expect(host.childElementCount).toBe(0);
});

it.each([0, 1, 10000, 10001, 100000, 100001])('Unicode文字数の境界 %i', size => {
  edit('🍎'.repeat(size));
  expect(run().disabled).toBe(!size || size > 100000);
  vi.advanceTimersByTime(300);
  expect(workers.length).toBe(size && size <= 10000 ? 1 : 0);
  if (size > 10000) {
    run().click();
    expect(workers.length).toBe(size <= 100000 ? 1 : 0);
  }
});

it('5秒で中止し、再実行時に新しいWorkerを起動する', () => {
  edit('select 1');
  run().click();
  vi.advanceTimersByTime(5000);
  expect(host.querySelector('#sql-error')!.textContent).toContain('中止');
  expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  run().click();
  workers[1]!.finish('SELECT 1');
  expect(output().value).toBe('SELECT 1');
});
