import { Copy, Trash2 } from 'lucide';
import { createIcon } from '../../components/icon';
import { bindCopyButtons } from '../../components/copy-button';
import { renderFeedback } from '../../components/feedback';
import { findTool } from '../../registry';
import { inputLimit } from './formatter';
import { display } from './highlight';
import type { FormatRequest, FormatResponse, TextStats } from './types';
import './style.css';

function count(stats: TextStats) {
  return stats.characters.toLocaleString('ja-JP') + '文字 / ' + stats.bytes.toLocaleString('ja-JP') + ' B';
}
export function mount(container: HTMLElement): () => void {
  const view = document.createElement('div');
  view.className = 'json-tool';
  view.innerHTML = `
 <h1 tabindex="-1"></h1><p class="tool-description"></p>
 <div class="json-options">
 <fieldset class="ui-segment"><legend>変換モード</legend>
 <div class="ui-segment__options">
 <label><input type="radio" name="json-mode" checked>整形</label>
 <label><input type="radio" name="json-mode" id="json-minify">圧縮</label>
 </div></fieldset>
 <label>インデント <select class="ui-select"><option value="2">スペース2</option><option value="4">スペース4</option><option value="tab">タブ</option></select></label>
 <label><input type="checkbox"> キーを昇順にソート</label>
 </div>
 <div class="layout-split">
 <div>
 <div class="ui-editor__header"><label for="json-input">入力</label>
 <button class="ui-button ui-button--secondary" data-sample>サンプル</button>
 <button class="ui-button ui-button--tertiary" data-clear>クリア</button></div>
 <textarea id="json-input" class="ui-textarea" spellcheck="false" autocomplete="off" aria-describedby="json-error json-privacy" placeholder="JSONを貼り付けてください"></textarea>
 <small data-source></small>
 <div id="json-error" role="alert"></div><div data-validation role="status"></div>
 </div>
 <div>
 <div class="ui-editor__header"><strong id="json-label">変換結果</strong>
 <button class="ui-button ui-button--primary" data-copy>結果をコピー</button></div>
 <pre class="ui-textarea" tabindex="0" role="region" aria-labelledby="json-label"><code></code></pre>
 <small data-result></small><div data-notice role="status"></div>
 </div></div>
 <p id="json-privacy">入力・結果は外部に送信せず、保存もしません。入力は5 MiB、出力は10 MiB、階層は256までです。</p>`;
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => view.querySelector<T>(selector)!;
  const tool = findTool('json-formatter')!;
  get('h1').textContent = tool.name;
  get('p').textContent = tool.description;
  const input = get<HTMLTextAreaElement>('textarea');
  const indent = get<HTMLSelectElement>('select');
  const minify = get<HTMLInputElement>('#json-minify');
  const sort = get<HTMLInputElement>('[type=checkbox]');
  const sample = get<HTMLButtonElement>('[data-sample]');
  const clear = get<HTMLButtonElement>('[data-clear]');
  const button = get<HTMLButtonElement>('[data-copy]');
  button.prepend(createIcon(Copy));
  clear.prepend(createIcon(Trash2));
  const output = get('code'),
    status = get('[data-validation]'),
    error = get('#json-error');
  const controller = new AbortController();
  const { signal } = controller;
  let text = '',
    revision = 0,
    composing = false;
  let timer: number | undefined, worker: Worker | undefined;
  const copy = bindCopyButtons(
    get('[data-notice]'),
    [{ button, getText: () => text }],
    'コピーできませんでした。結果を選択して手動でコピーしてください。',
  );
  function stop() {
    revision++;
    window.clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  }
  function fail(message: string, invalid = true) {
    status.replaceChildren();
    input.setAttribute('aria-invalid', String(invalid));
    renderFeedback(error, 'error', message);
  }
  function update(delay = 0) {
    stop();
    const requestId = revision;
    const length = input.textLength;
    indent.disabled = minify.checked;
    clear.disabled = !length;
    sample.disabled = !!length;
    text = '';
    copy.invalidate();
    output.replaceChildren();
    error.replaceChildren();
    status.replaceChildren();
    input.removeAttribute('aria-invalid');
    get('[data-result]').textContent = '0文字 / 0 B';
    get('[data-source]').textContent = length ? '' : '0文字 / 0 B';
    if (composing || !length) return;
    // UTF-8 never uses fewer bytes than the number of UTF-16 code units.
    if (length > inputLimit) return fail('入力が5 MiBを超えています。');
    timer = window.setTimeout(() => {
      status.textContent = '変換中…';
      function failed() {
        if (requestId !== revision) return;
        stop();
        fail('変換処理に失敗しました。再度お試しください。', false);
      }
      try {
        worker = new Worker(new URL('./formatter.worker.ts', import.meta.url), { type: 'module' });
        worker.onerror = failed;
        worker.onmessageerror = failed;
        worker.onmessage = ({ data }: MessageEvent<FormatResponse>) => {
          if (requestId !== revision || data.requestId !== revision) return;
          stop();
          get('[data-source]').textContent = count(data.inputStats);
          const result = data.result;
          if (!result) {
            status.replaceChildren();
            return;
          }
          const issue = result.ok ? result.warnings[0] : result.error;
          const message = issue ? issue.line + '行目、' + issue.column + '列目　' + issue.message : '';
          if (!result.ok) return fail(message);
          text = result.output;
          display(output, text, result.stats.bytes);
          get('[data-result]').textContent = count(result.stats);
          renderFeedback(status, issue ? 'warning' : 'success', message || '有効なJSONです。');
          copy.invalidate();
        };
        worker.postMessage({
          requestId,
          input: input.value,
          options: {
            mode: minify.checked ? 'minify' : 'pretty',
            indent: indent.value === 'tab' ? 'tab' : indent.value === '4' ? 4 : 2,
            sortKeys: sort.checked,
          },
        } satisfies FormatRequest);
      } catch {
        failed();
      }
    }, delay);
  }
  input.addEventListener('input', () => update(200), { signal });
  input.addEventListener(
    'compositionstart',
    () => {
      composing = true;
      update();
    },
    { signal },
  );
  input.addEventListener(
    'compositionend',
    () => {
      composing = false;
      update(200);
    },
    { signal },
  );
  get('.json-options').addEventListener('change', () => update(), { signal });
  clear.addEventListener(
    'click',
    () => {
      input.value = '';
      update();
      input.focus();
    },
    { signal },
  );
  sample.addEventListener(
    'click',
    () => {
      input.value =
        '{"name":"Alice","age":25,"skills":["JavaScript","TypeScript"],"active":true,"note":null}';
      update();
      input.focus();
    },
    { signal },
  );
  container.replaceChildren(view);
  update();
  return () => {
    stop();
    controller.abort();
    copy.dispose();
    input.value = '';
    text = '';
    output.replaceChildren();
    view.remove();
  };
}
