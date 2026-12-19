// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from './index';
import type { FormatRequest, WorkerResponse } from './types';

const workers: FakeWorker[] = [];
class FakeWorker {
  constructor() { workers.push(this); }
  terminate = vi.fn();
  postMessage = vi.fn<(request: FormatRequest) => void>();
  onmessage!: (event: { data: WorkerResponse }) => void;
  onerror!: () => void;
  get requestId() { return this.postMessage.mock.calls.at(-1)![0].requestId; }
  highlight() {
    this.onmessage({ data: { type: 'highlight', requestId: this.requestId, ranges: [[0, 6, 'keyword']] } });
  }
  finish(output: string) {
    this.onmessage({ data: { type: 'format', requestId: this.requestId, ok: true, output } });
  }
}

const host = document.createElement('div');
let dispose: () => void;
const input = () => host.querySelector<HTMLTextAreaElement>('#sql-input')!;
const output = () => host.querySelector<HTMLPreElement>('#sql-output')!;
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
  host.remove();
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
  expect(output().textContent).toBe('B');
  edit('c');
  run().click();
  const field = output();
  dispose();
  workers[2]!.finish('C');
  expect(field.textContent).toBe('');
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
  expect(output().textContent).toBe('SELECT 1');
});

it('整形成功時にすぐコピー可能にし、後から着色しても集計と本文を保つ', () => {
  edit('select 1');
  run().click();
  const worker = workers[0]!;
  worker.finish('SELECT\n\t1');
  expect(output().textContent).toBe('SELECT\n\t1');
  expect(host.querySelector<HTMLButtonElement>('[data-copy]')!.disabled).toBe(false);
  expect(run().disabled).toBe(false);
  worker.highlight();
  expect(output().querySelector('[data-token=keyword]')?.textContent).toBe('SELECT');
  expect(output().textContent).toBe('SELECT\n\t1');
  expect(host.querySelector('#sql-out-count')!.textContent).toBe('2行・9文字');
  vi.advanceTimersByTime(5000);
  expect(worker.terminate).not.toHaveBeenCalled();
});

it.each(['timeout', 'error'])('着色の失敗（%s）は整形成功を取り消さない', mode => {
  edit('select 1');
  run().click();
  const worker = workers[0]!;
  vi.advanceTimersByTime(4900);
  worker.finish('SELECT 1');
  vi.advanceTimersByTime(999);
  expect(worker.terminate).not.toHaveBeenCalled();
  if (mode === 'timeout') vi.advanceTimersByTime(1);
  else worker.onerror();
  expect(worker.terminate).toHaveBeenCalledOnce();
  worker.highlight();
  expect(output().querySelector('span')).toBeNull();
  expect(output().textContent).toBe('SELECT 1');
  expect(host.querySelector('#sql-error')!.textContent).toBe('');
  expect(host.querySelector('[role=status]')!.textContent).toBe('整形しました。');
  expect(host.querySelector<HTMLButtonElement>('[data-copy]')!.disabled).toBe(false);
});

it('再入力・画面破棄後の着色結果は反映しない', () => {
  edit('select 1');
  run().click();
  workers[0]!.finish('SELECT 1');
  edit('select 2');
  run().click();
  workers[1]!.finish('SELECT 2');
  workers[0]!.highlight();
  const field = output();
  expect(field.textContent).toBe('SELECT 2');
  expect(field.querySelector('span')).toBeNull();
  dispose();
  workers[1]!.highlight();
  expect(field.querySelector('span')).toBeNull();
});

it('出力内の全選択と手動コピーを着色の完了が妨げない', () => {
  document.body.append(host);
  edit('select 1');
  run().click();
  workers[0]!.finish('SELECT\n\t1');
  output().dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }));
  workers[0]!.highlight();
  expect(window.getSelection()?.toString()).toBe('SELECT\n\t1');
  const setData = vi.fn();
  const event = new Event('copy', { cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { setData } });
  output().dispatchEvent(event);
  expect(setData).toHaveBeenCalledWith('text/plain', 'SELECT\n\t1');
  expect(event.defaultPrevented).toBe(true);
});
