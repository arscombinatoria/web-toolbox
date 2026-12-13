import { Copy, RefreshCw, RotateCcw } from 'lucide';
import { createIcon } from '../../components/icon';
import { findTool } from '../../registry';
import { defaults, generatePasswords, type Field } from './logic';
import './style.css';

export function mount(container: HTMLElement): () => void {
  const view = document.createElement('div');
  view.className = 'pg';
  view.innerHTML = `
    <h1 tabindex="-1"></h1>
    <p class="tool-description"></p>
    <section aria-label="生成結果">
      <div id="pg-results"></div>
      <div id="pg-strength" hidden><span class="pg-meter" aria-hidden="true"><i></i><i></i><i></i><i></i></span><strong></strong></div>
      <div class="pg-actions">
        <button id="pg-regenerate" class="ui-button ui-button--primary ui-button--large">再生成</button>
        <button id="pg-all" hidden class="ui-button ui-button--secondary">すべてコピー</button>
      </div>
      <div role="status"></div>
      <div role="alert" id="pg-errors"></div>
    </section>
    <form autocomplete="off" novalidate>
      <div class="pg-line">
        <label for="pg-length">文字数</label>
        <input type="range" aria-label="文字数スライダー" min="8" max="128" value="20">
        <input id="pg-length" type="number" min="8" max="128" value="20" class="ui-input">
      </div>
      <fieldset id="pg-characterTypes" class="ui-choice-group">
        <legend>使用する文字（各1文字以上）</legend>
        <div class="ui-choice-list">
          <label><input type="checkbox" id="pg-uppercase" checked> 英大文字（A-Z）</label>
          <label><input type="checkbox" id="pg-lowercase" checked> 英小文字（a-z）</label>
          <label><input type="checkbox" id="pg-digits" checked> 数字（0-9）</label>
          <label><input type="checkbox" id="pg-symbols" checked> 記号</label>
        </div>
      </fieldset>
      <div class="pg-line">
        <label for="pg-customSymbols">使用する記号</label>
        <button type="button" id="pg-restore" class="ui-button ui-button--tertiary">記号を初期化</button>
      </div>
      <input id="pg-customSymbols" type="text" spellcheck="false" autocapitalize="off" class="ui-input">
      <label><input id="pg-excludeAmbiguous" type="checkbox"> 紛らわしい文字を除外する（0 O o 1 I l）</label>
      <details>
        <summary>詳細設定<span class="ui-badge" hidden>変更あり</span></summary>
        <label for="pg-excludedCharacters">除外する文字</label>
        <input id="pg-excludedCharacters" type="text" spellcheck="false" autocapitalize="off" class="ui-input">
        <label>生成件数 <input id="pg-count" type="number" min="1" max="100" value="1" class="ui-input"> 件（最大100件）</label>
      </details>
      <button type="button" id="pg-reset" class="ui-button ui-button--tertiary">設定を初期化</button>
    </form>
    <p>強度は生成条件から計算したランダム性の目安です。サービスごとに異なるパスワードを使ってください。</p>
    <p>このツールはブラウザ内で生成し、結果を送信・保存しません。コピーした内容は端末のクリップボード履歴に残る場合があります。</p>`;
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => view.querySelector<T>(selector)!;
  const field = (name: Field) => get<HTMLInputElement>('#pg-' + name);
  const tool = findTool('password-generator')!;
  get('h1').textContent = tool.name;
  get('.tool-description').textContent = tool.description;
  const form = get<HTMLFormElement>('form');
  const details = get<HTMLDetailsElement>('details');
  const range = get<HTMLInputElement>('[type=range]');
  const length = field('length');
  const symbols = field('customSymbols');
  symbols.defaultValue = defaults.customSymbols;
  const restore = get<HTMLButtonElement>('#pg-restore');
  const regenerate = get<HTMLButtonElement>('#pg-regenerate');
  const all = get<HTMLButtonElement>('#pg-all');
  restore.prepend(createIcon(RotateCcw));
  get('#pg-reset').prepend(createIcon(RotateCcw));
  regenerate.prepend(createIcon(RefreshCw));
  all.prepend(createIcon(Copy));
  const panel = get('section');
  const results = get('#pg-results');
  const strength = get('#pg-strength');
  const status = get('[role=status]');
  const alert = get('[role=alert]');
  const controller = new AbortController();
  const { signal } = controller;
  let version = 0;
  let timer: number | undefined;
  let composing = false;
  let passwords: string[] = [];

  function resize() {
    // 一括生成時に行ごとの再レイアウトを避ける。
    const areas = [...results.querySelectorAll('textarea')];
    for (const area of areas) area.style.height = 'auto';
    const heights = areas.map(area => area.scrollHeight + area.offsetHeight - area.clientHeight);
    areas.forEach((area, i) => { area.style.height = heights[i] + 'px'; });
  }

  function generate() {
    panel.style.minHeight = '';
    const checked = (name: Field) => field(name).checked;
    let result;
    try {
      result = generatePasswords({
        length: length.valueAsNumber, count: field('count').valueAsNumber,
        uppercase: checked('uppercase'), lowercase: checked('lowercase'),
        digits: checked('digits'), symbols: checked('symbols'), customSymbols: symbols.value,
        excludeAmbiguous: checked('excludeAmbiguous'), excludedCharacters: field('excludedCharacters').value,
      });
    } catch {
      alert.textContent = 'この環境では安全なパスワードを生成できません。';
      return;
    }
    if (!result.ok) {
      regenerate.disabled = true;
      for (const error of result.errors) {
        const input = field(error.field);
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', alert.id);
        if (details.contains(input)) details.open = true;
        const message = document.createElement('div');
        message.textContent = error.message;
        alert.append(message);
      }
      return;
    }
    passwords = result.passwords;
    const multiple = passwords.length > 1;
    passwords.forEach((password, index) => {
      const row = document.createElement('div');
      row.className = 'pg-row';
      const area = document.createElement('textarea');
      const prefix = multiple ? (index + 1) + '件目の' : '';
      area.setAttribute('aria-label', prefix + '生成されたパスワード');
      area.readOnly = true;
      area.rows = 1;
      area.spellcheck = false;
      area.autocomplete = 'off';
      area.translate = false;
      area.autocapitalize = 'off';
      area.value = password;
      const button = document.createElement('button');
      button.className = 'ui-button ui-button--secondary';
      button.dataset.index = String(index);
      button.setAttribute('aria-label', prefix + 'パスワードをコピー');
      button.append(createIcon(Copy), 'コピー');
      if (multiple) row.append(String(index + 1));
      row.append(area, button);
      results.append(row);
    });
    all.hidden = !multiple;
    all.disabled = false;
    const { bits, label, level } = result.strength;
    strength.hidden = false;
    strength.dataset.level = String(level);
    get('#pg-strength strong').textContent = label + ' · ' + bits + ' bit';
    strength.querySelectorAll('i').forEach((segment, i) => segment.classList.toggle('filled', i < level));
    if (!bits) alert.textContent = '組み合わせが1通りしかありません。使用する文字を増やしてください。';
    resize();
  }

  function update(delay = false) {
    get('.ui-badge').hidden = field('count').valueAsNumber === defaults.count && !field('excludedCharacters').value;
    version++;
    window.clearTimeout(timer);
    // 旧結果はすぐに破棄し、再生成待ちの間はフォームの位置を保つ。
    if ((delay || composing) && !panel.style.minHeight) {
      panel.style.minHeight = panel.getBoundingClientRect().height + 'px';
    }
    passwords = [];
    results.replaceChildren();
    status.replaceChildren();
    alert.replaceChildren();
    form.querySelectorAll('[aria-invalid]').forEach(input => {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    });
    strength.hidden = all.hidden = true;
    symbols.disabled = restore.disabled = !field('symbols').checked;
    regenerate.disabled = composing;
    if (composing) return;
    if (delay) timer = window.setTimeout(generate, 150);
    else generate();
  }

  async function copy(index?: number) {
    const current = version;
    const text = index === undefined ? passwords.join('\n') : passwords[index];
    if (!text || all.disabled) return;
    const toggle = (disabled: boolean) => {
      all.disabled = disabled;
      results.querySelectorAll('button').forEach(button => button.disabled = disabled);
    };
    toggle(true);
    status.replaceChildren();
    try {
      await navigator.clipboard.writeText(text);
      if (current === version) {
        const prefix = index === undefined ? passwords.length + '件を' :
          passwords.length > 1 ? (index + 1) + '件目を' : '';
        status.textContent = prefix + 'コピーしました。';
      }
    } catch {
      if (current === version) status.textContent = 'コピーできませんでした。手動でコピーしてください。';
    } finally {
      if (current === version) toggle(false);
    }
  }

  results.addEventListener('click', event => {
    const button = (event.target as Element).closest('button');
    if (button) void copy(Number(button.dataset.index));
  }, { signal });
  all.addEventListener('click', () => void copy(), { signal });
  regenerate.addEventListener('click', () => update(), { signal });
  form.addEventListener('submit', e => e.preventDefault(), { signal });
  form.addEventListener('compositionstart', () => { composing = true; update(); }, { signal });
  form.addEventListener('compositionend', () => { composing = false; update(true); }, { signal });
  form.addEventListener('input', event => {
    if (event.target === range) length.value = range.value;
    if (event.target === length && length.value && length.validity.valid) range.value = length.value;
    update((event.target as HTMLInputElement).type !== 'checkbox');
  }, { signal });
  restore.addEventListener('click', () => { symbols.value = defaults.customSymbols; update(); }, { signal });
  get('#pg-reset').addEventListener('click', () => {
    form.reset();
    details.open = false;
    update();
  }, { signal });
  window.addEventListener('resize', resize, { signal });
  container.append(view);
  update();
  return () => {
    version++;
    controller.abort();
    window.clearTimeout(timer);
    passwords = [];
    results.replaceChildren();
    view.remove();
  };
}
