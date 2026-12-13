// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from './index';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('入力中は旧結果を消し、IME確定・遅延後に再生成する', () => {
  vi.useFakeTimers();
  const root = document.createElement('div');
  const dispose = mount(root);
  const input = root.querySelector<HTMLInputElement>('#pg-customSymbols')!;
  input.dispatchEvent(new Event('compositionstart', { bubbles: true }));
  vi.advanceTimersByTime(500);
  expect(root.querySelector('textarea')).toBeNull();
  input.dispatchEvent(new Event('compositionend', { bubbles: true }));
  vi.advanceTimersByTime(150);
  expect(root.querySelector('textarea')?.value.length).toBe(20);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  dispose();
  expect(vi.getTimerCount()).toBe(0);
});

it('一括コピーは改行区切り、再生成前と破棄後の完了通知は無視する', async () => {
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  let finishNew!: () => void;
  const next = new Promise<void>(resolve => { finishNew = resolve; });
  const writeText = vi.fn().mockReturnValueOnce(pending).mockReturnValueOnce(next);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const root = document.createElement('div');
  const dispose = mount(root);
  root.querySelector<HTMLInputElement>('#pg-count')!.value = '2';
  root.querySelector<HTMLButtonElement>('#pg-regenerate')!.click();
  const status = root.querySelector('[role=status]')!;
  root.querySelector<HTMLButtonElement>('#pg-all')!.click();
  expect(writeText).toHaveBeenCalledWith([...root.querySelectorAll('textarea')].map(a => a.value).join('\n'));
  root.querySelector<HTMLButtonElement>('#pg-regenerate')!.click();
  root.querySelector<HTMLButtonElement>('.pg-row button')!.click();
  expect(writeText).toHaveBeenCalledTimes(2);
  const button = root.querySelector<HTMLButtonElement>('.pg-row button')!;
  finish();
  await pending;
  expect(status.textContent).toBe('');
  expect(button.disabled).toBe(true);
  dispose();
  finishNew();
  await next;
  expect(status.textContent).toBe('');
});

it('コピー拒否時も手動選択でき、乱数失敗時は結果を消す', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) } });
  const root = document.createElement('div');
  const dispose = mount(root);
  root.querySelector<HTMLButtonElement>('.pg-row button')!.click();
  await Promise.resolve();
  expect(root.querySelector('[role=status]')?.textContent).toContain('手動');
  expect(root.querySelector('textarea')?.readOnly).toBe(true);
  vi.stubGlobal('crypto', undefined);
  root.querySelector<HTMLButtonElement>('#pg-regenerate')!.click();
  expect(root.querySelector('textarea')).toBeNull();
  expect(root.querySelector('[role=alert]')?.textContent).toContain('安全');
  dispose();
});
