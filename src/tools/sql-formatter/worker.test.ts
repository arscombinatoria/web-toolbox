import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { defaults, type FormatRequest, type WorkerResponse } from './types';
import { tokenizeSql } from './tokenizer';

vi.mock('./logic', () => ({ formatSql: (sql: string) => sql }));
vi.mock('./tokenizer', () => ({ tokenizeSql: vi.fn(() => []) }));

const worker = {
  onmessage: (_event: { data: FormatRequest }) => {},
  postMessage: vi.fn<(response: WorkerResponse) => void>(),
};

beforeAll(async () => {
  vi.stubGlobal('self', worker);
  await import('./worker');
});
beforeEach(() => { vi.clearAllMocks(); });
afterAll(() => { vi.unstubAllGlobals(); });

function run(sql: string) {
  worker.onmessage({ data: { requestId: 1, sql, settings: defaults } });
  return worker.postMessage.mock.calls.map(([message]) => message);
}

it('applies the 100 KiB limit to formatted UTF-8 bytes', () => {
  const limit = 'あ'.repeat(34133) + 'x';
  expect(run(limit)[1]).toEqual({ type: 'highlight', requestId: 1, ranges: [] });
  expect(run(limit + 'x').at(-1)).toEqual({ type: 'highlight', requestId: 1, ranges: null });
  expect(tokenizeSql).toHaveBeenCalledTimes(1);
});

it('posts the formatted text first and never forwards a tokenizer exception', () => {
  vi.mocked(tokenizeSql).mockImplementationOnce(() => { throw new Error('private'); });
  expect(run('SELECT 1')).toEqual([
    { type: 'format', requestId: 1, ok: true, output: 'SELECT 1' },
    { type: 'highlight', requestId: 1, ranges: null },
  ]);
});
