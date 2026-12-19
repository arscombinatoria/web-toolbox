// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { mount } from './index';

test('IME確定、条件リセットと破棄', () => {
  const dispose = mount(document.body);
  const input = document.querySelector('input')!;
  const status = document.querySelector('strong')!;
  const initial = status.textContent;
  input.dispatchEvent(new CompositionEvent('compositionstart'));
  input.value = '平成';
  input.dispatchEvent(new Event('input'));
  expect(status.textContent).toBe(initial);
  input.dispatchEvent(new CompositionEvent('compositionend'));
  expect(status.textContent).toBe('31件');
  document.querySelector<HTMLInputElement>('input[value="明治"]')!.click();
  expect(status.textContent).toBe('0件');
  document.querySelector<HTMLButtonElement>('.calendar-empty button')!.click();
  expect(status.textContent).toBe(initial);
  expect(document.activeElement).toBe(input);
  dispose();
  input.value = '2000';
  input.dispatchEvent(new Event('input'));
  expect(status.textContent).toBe(initial);
  expect(document.body.children).toHaveLength(0);
});

test('和暦非対応の環境では表を表示しない', () => {
  const spy = vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(() => {
    return { calendar: 'gregory' } as Intl.ResolvedDateTimeFormatOptions;
  });
  const dispose = mount(document.body);
  spy.mockRestore();
  expect(document.querySelector('[role=alert]')?.textContent).toContain('和暦を取得できません');
  expect(document.querySelector('table')).toBeNull();
  dispose();
});
