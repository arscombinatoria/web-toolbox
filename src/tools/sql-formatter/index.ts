import { Copy, Trash2 } from 'lucide';
import { bindCopyButtons } from '../../components/copy-button';
import { createIcon } from '../../components/icon';
import { findTool } from '../../registry';
import { displaySql } from './highlight';
import { defaults, dialects, type FormatSettings, type FormatRequest, type WorkerResponse } from './types';
import './style.css';

const sample = 'select u.id, u.name, o.total from users u left join orders o on u.id = o.user_id where u.active = 1 order by u.id;';
const failure = '整形処理を開始または完了できませんでした。もう一度お試しください。';

function count(text: string, label: Element) {
  let characters = 0;
  let lines = text ? 1 : 0;
  for (const character of text) {
    characters++;
    if (character === '\n') lines++;
  }
  label.textContent = `${lines}行・${characters}文字`;
  return characters;
}

export function mount(container: HTMLElement, initial = ''): () => void {
  const tool = findTool('sql-formatter')!;
  const view = document.createElement('div');
  view.className = 'sql-tool';
  view.innerHTML = `
    <h1 tabindex="-1"></h1>
    <p class="tool-description"></p>
    <form>
      <div class="sql-settings">
        <label>SQL方言<select class="ui-select" name="dialect"></select></label>
        <label>キーワード<select class="ui-select" name="keywordCase"></select></label>
        <label>インデント<select class="ui-select" name="indent"></select></label>
        <label>SQL文間の空行<select class="ui-select" name="linesBetweenQueries"></select></label>
      </div>
      <div class="ui-editor__header">
        <label><input type="checkbox" checked> 自動整形</label>
        <button type="button" class="ui-button ui-button--tertiary">設定をリセット</button>
      </div>
    </form>
    <div class="layout-split">
      <div>
        <div class="ui-editor__header">
          <label for="sql-input">入力SQL</label>
          <button data-sample class="ui-button ui-button--secondary">サンプル</button>
          <button data-clear class="ui-button ui-button--tertiary">クリア</button>
        </div>
        <textarea class="ui-textarea" id="sql-input" rows="12" spellcheck="false" wrap="off"
          aria-describedby="sql-in-count sql-error sql-privacy" placeholder="例：select id, name from users;"></textarea>
        <small id="sql-in-count"></small>
        <button data-run class="ui-button ui-button--primary">整形する</button>
      </div>
      <div>
        <div class="ui-editor__header">
          <strong id="sql-output-label">整形結果</strong>
          <button data-copy class="ui-button ui-button--secondary">コピー</button>
        </div>
        <pre class="ui-textarea" id="sql-output" tabindex="0" role="region"
          aria-labelledby="sql-output-label" aria-describedby="sql-out-count"><code translate="no"></code></pre>
        <small id="sql-out-count"></small>
      </div>
    </div>
    <p role="status" aria-atomic="true"></p>
    <p role="alert" id="sql-error"></p>
    <p id="sql-privacy">SQLはブラウザ内で整形し、外部に送信・保存しません。構文の検証や実行は行いません。</p>`;
  const get = <T extends Element = HTMLElement>(selector: string) => view.querySelector<T>(selector)!;
  get('h1').textContent = tool.name;
  get('.tool-description').textContent = tool.description;
  const form = get<HTMLFormElement>('form');
  const auto = get<HTMLInputElement>('input');
  const input = get<HTMLTextAreaElement>('#sql-input');
  const output = get('#sql-output');
  const code = get('#sql-output code');
  const run = get<HTMLButtonElement>('[data-run]');
  const copy = get<HTMLButtonElement>('[data-copy]');
  const clear = get<HTMLButtonElement>('[data-clear]');
  const status = get('[role=status]');
  const error = get('#sql-error');
  clear.prepend(createIcon(Trash2));
  copy.prepend(createIcon(Copy));
  let formattedSql = '';
  const clipboard = bindCopyButtons(status, [{ button: copy, getText: () => formattedSql }],
    'コピーできませんでした。整形結果を選択して手動でコピーしてください。');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let settings = { ...defaults };
  let composing = false;
  let revision = 0;
  let worker: Worker | undefined;
  let phase: 'idle' | 'format' | 'highlight' = 'idle';
  let timer: number | undefined;

  function select<K extends keyof FormatSettings>(key: K, labels: Record<FormatSettings[K], string>) {
    const field = get<HTMLSelectElement>(`[name="${key}"]`);
    const values = Object.keys(labels).map(value =>
      typeof defaults[key] === 'number' ? Number(value) : value) as FormatSettings[K][];
    for (const value of values) field.add(new Option(labels[value], String(value), value === defaults[key], value === defaults[key]));
    field.addEventListener('change', () => {
      settings[key] = values[field.selectedIndex]!;
      update();
    }, options);
  }
  select('dialect', dialects);
  select('keywordCase', { upper: '大文字', lower: '小文字', preserve: '変更しない' });
  select('indent', { space2: 'スペース2個', space4: 'スペース4個', tab: 'タブ' });
  select('linesBetweenQueries', { 0: '0行', 1: '1行', 2: '2行' });

  function cancel() {
    revision++;
    window.clearTimeout(timer);
    if (phase !== 'idle') {
      worker?.terminate();
      worker = undefined;
      phase = 'idle';
    }
  }

  function fail(message: string) {
    cancel();
    run.disabled = false;
    status.textContent = '';
    error.textContent = message;
  }

  function start() {
    window.clearTimeout(timer);
    const requestId = ++revision;
    phase = 'format';
    run.disabled = true;
    status.textContent = '整形中…';
    try {
      worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        if (data.requestId !== revision || data.type !== phase) return;
        window.clearTimeout(timer);
        phase = 'idle';
        if (data.type === 'highlight') {
          // 後から色を付ける際、手動コピー中の選択範囲を壊さない。
          const selection = window.getSelection();
          if (selection && !selection.isCollapsed && selection.getRangeAt(0).intersectsNode(code)) return;
          if (data.ranges) displaySql(code, formattedSql, data.ranges);
          return;
        }
        run.disabled = false;
        status.textContent = '';
        if (!data.ok) {
          error.textContent = data.error === 'FORMAT_ERROR'
            ? 'SQLを整形できませんでした。SQL方言や引用符、コメントの閉じ忘れを確認してください。' : failure;
          return;
        }
        formattedSql = data.output;
        code.textContent = formattedSql;
        count(formattedSql, get('#sql-out-count'));
        clipboard.invalidate();
        status.textContent = '整形しました。';
        phase = 'highlight';
        timer = window.setTimeout(cancel, 1000);
      };
      worker.onerror = worker.onmessageerror = () => {
        if (revision !== requestId) return;
        if (phase === 'format') fail(failure);
        else cancel();
      };
      timer = window.setTimeout(() => fail('整形に時間がかかりすぎたため処理を中止しました。SQLを分割してお試しください。'), 5000);
      worker.postMessage({ requestId, sql: input.value, settings } satisfies FormatRequest);
    } catch {
      fail(failure);
    }
  }

  function update(mode: 'edit' | 'manual' | 'settings' = 'settings') {
    cancel();
    formattedSql = '';
    code.replaceChildren();
    count('', get('#sql-out-count'));
    clipboard.invalidate();
    error.textContent = status.textContent = '';
    const size = count(input.value, get('#sql-in-count'));
    input.setAttribute('aria-invalid', String(size > 100000));
    run.disabled = composing || !input.value.trim() || size > 100000;
    if (size > 100000) error.textContent = 'SQLは100,000文字以内で入力してください。';
    if (run.disabled) return;
    if (mode === 'manual') start();
    else if (!auto.checked) return;
    else if (size > 10000) status.textContent = '自動整形は10,000文字までです。「整形する」を押してください。';
    else if (mode === 'edit') timer = window.setTimeout(start, 300);
    else start();
  }

  output.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      window.getSelection()?.selectAllChildren(code);
    }
  }, options);
  output.addEventListener('copy', event => {
    const selection = window.getSelection();
    if (!event.clipboardData || !selection || selection.isCollapsed ||
        !output.contains(selection.anchorNode) || !output.contains(selection.focusNode)) return;
    event.clipboardData.setData('text/plain', selection.toString());
    event.preventDefault();
  }, options);
  input.addEventListener('compositionstart', () => { composing = true; update(); }, options);
  input.addEventListener('compositionend', () => { composing = false; update('edit'); }, options);
  input.addEventListener('input', () => update('edit'), options);
  auto.addEventListener('change', () => {
    if (auto.checked || !formattedSql) update();
  }, options);
  form.querySelector('button')!.addEventListener('click', () => {
    form.reset();
    settings = { ...defaults };
    update();
  }, options);
  run.addEventListener('click', () => update('manual'), options);
  clear.addEventListener('click', () => {
    if (input.value && !window.confirm('入力中のSQLと整形結果をクリアしますか？')) return;
    input.value = '';
    update();
    input.focus();
  }, options);
  get('[data-sample]').addEventListener('click', () => {
    if (input.value && !window.confirm('入力中のSQLをサンプルで置き換えますか？')) return;
    input.value = sample;
    update();
  }, options);
  container.replaceChildren(view);
  input.value = initial;
  update();
  return () => {
    cancel();
    worker?.terminate();
    clipboard.dispose();
    listeners.abort();
    view.remove();
  };
}
