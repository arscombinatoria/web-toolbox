// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { collect, offset, storageFields } from './collect';
import { detectSystem } from './detect';
import { outputs } from './format';
import { field, type Data } from './types';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('互換UAのブランドと版を対応させ、Windows NTだけで版を決めない', () => {
  const ua = 'Windows NT 10.0 Chrome/130.0 Edg/131.1';
  const system = detectSystem(ua, 'Win32', 0);
  expect(system.browser.value).toBe('Microsoft Edge');
  expect(system.browserVersion.value).toBe('131.1');
  expect(system.osVersion.state).toBe('unknown');
  expect(detectSystem(ua, '', 0, { platformVersion: '13.0' }).osVersion.value).toBe('11以降');
  expect(detectSystem('iPhone OS 17_0 CriOS/124.1 Safari/123', '', 0).browser.value).toBe('Google Chrome');
  expect(detectSystem('Mac OS X', 'MacIntel', 5).deviceType.value).toBe('tablet');
  expect(detectSystem('', '', 0).browser.state).toBe('unknown');
});
it('0、無効、欠損と時差を区別する', () => {
  expect(field(false).value).toBe(false);
  expect(field([]).state).toBe('unknown');
  expect(field(NaN).state).toBe('unknown');
  expect(storageFields({ usage: 0, quota: 20 }).usagePercent.value).toBe(0);
  expect(storageFields({ usage: 0, quota: 0 }).usagePercent.state).toBe('unknown');
  expect(offset(-210)).toBe('-03:30');
  expect(offset(345)).toBe('+05:45');
});
it('取得制限があっても他の値をJSONに保持し、簡易版にUAを出さない', () => {
  vi.stubGlobal('navigator', {
    get deviceMemory() {
      throw Error();
    },
    userAgent: '<test>',
    maxTouchPoints: 0,
    onLine: false,
  });
  const date = new Date();
  const data = collect(date, new AbortController().signal, vi.fn());
  const out = outputs(data, date);
  const json = JSON.parse(out.json);
  expect(json.hardware.maxTouchPoints).toBe(0);
  expect(json.hardware.deviceMemoryGB).toBeNull();
  expect(json.fieldStates['hardware.deviceMemoryGB']).toBe('unavailable');
  expect(json.network.online).toBe(false);
  expect(out.brief.split('\n')).toHaveLength(10);
  expect(out.brief).not.toContain('<test>');
  expect(out.text).toContain('<test>');
});
it('期限切れと破棄後の完了を反映しない', async () => {
  vi.useFakeTimers();
  let resolve!: (s: StorageEstimate) => void;
  const promise = new Promise<StorageEstimate>((r) => {
    resolve = r;
  });
  vi.stubGlobal('navigator', { storage: { estimate: () => promise } });
  const update = vi.fn<(patch: Partial<Data>) => void>();
  const old = new AbortController();
  collect(new Date(), old.signal, update);
  old.abort();
  collect(new Date(), new AbortController().signal, update);
  await vi.advanceTimersByTimeAsync(2999);
  expect(update).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(update.mock.calls[0]?.[0].usageBytes?.state).toBe('unavailable');
  resolve({ usage: 2, quota: 8 });
  await vi.runAllTimersAsync();
  expect(update).toHaveBeenCalledTimes(1);
});

it('再取得後に旧結果を破棄し、追加情報の拒否と成功した容量を独立に扱う', async () => {
  const old = new AbortController();
  const current = new AbortController();
  const estimate = vi
    .fn()
    .mockResolvedValueOnce({ usage: 2, quota: 10 })
    .mockResolvedValueOnce({ usage: 8, quota: 10 });
  vi.stubGlobal('navigator', {
    userAgent: 'Chrome/127.0',
    userAgentData: {
      getHighEntropyValues: async () => {
        throw Error();
      },
    },
    storage: { estimate, persisted: async () => false },
  });
  const stale = vi.fn();
  collect(new Date(), old.signal, stale);
  old.abort();
  const data = collect(new Date(), current.signal, (patch) => Object.assign(data, patch));
  expect(data.usageBytes.state).toBe('pending');
  await vi.waitFor(() => expect(data.usagePercent.value).toBe(80));
  expect(stale).not.toHaveBeenCalled();
  expect(data.browserVersion.value).toBe('127.0');
  expect(data.architecture.state).toBe('unavailable');
  expect(data.persisted.value).toBe(false);
  current.abort();
});
