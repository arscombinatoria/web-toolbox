import { Copy, RefreshCw } from 'lucide';
import { createIcon } from '../../components/icon';
import { renderFeedback } from '../../components/feedback';
import { toolUrl } from '../../router';
import { findTool } from '../../registry';
import { groups, type Data, type Key } from './types';
import { collect, live, subscribe } from './collect';
import { category, format, outputs, summary } from './format';
import './style.css';

const notes = {
  system: 'OSやバージョンはブラウザの制限により正確に判定できない場合があります。',
  hardware: 'ブラウザが公開する値です。実際の搭載量と異なる場合があります。',
  display: 'サイズはCSSピクセル単位です。色域とHDRは現在の表示環境の報告値です。',
  network: 'オンラインでも通信できない場合があります。回線品質や速度は推定値です。',
  preferences: 'サイトのテーマ選択とは別に、ブラウザが公開する設定を表示します。',
  storage: '同じオリジン全体の推定値です。端末全体のディスク容量とは異なります。',
  locale: '',
};
function add<T extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: T, text = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  parent.append(el);
  return el;
}
export function mount(container: HTMLElement) {
  const root = add(container, 'div', '', 'system-info');
  const tool = findTool('system-info')!;
  add(root, 'h1', tool.name).tabIndex = -1;
  add(root, 'p', tool.description, 'tool-description');
  const controls = add(root, 'div', '', 'si-actions');
  const refresh = add(controls, 'button', '再取得', 'ui-button ui-button--secondary');
  refresh.prepend(createIcon(RefreshCw));
  const timestamp = add(controls, 'small');
  const status = add(root, 'div', '', 'si-status');
  status.role = 'status';
  const overview = add(root, 'section', '', 'si-overview');
  add(overview, 'h2', '環境情報の概要');
  const highlights = add(overview, 'dl');
  const cards = Array.from({ length: 4 }, () => {
    const card = add(highlights, 'div');
    return { label: add(card, 'dt'), value: add(card, 'dd') };
  });
  const lifetime = new AbortController();
  let request: AbortController;
  let date: Date, data: Data, output: ReturnType<typeof outputs>;
  let timer: number | undefined;
  let copying: AbortSignal | undefined;
  const notice = add(root, 'div', '', 'si-notice');
  const feedback = add(notice, 'div');
  feedback.role = 'status';
  const manual = add(notice, 'textarea');
  manual.readOnly = true;
  manual.hidden = true;
  manual.setAttribute('aria-label', '手動コピー用のテキスト');
  function clear() {
    clearTimeout(timer);
    feedback.replaceChildren();
    manual.hidden = true;
    manual.value = '';
  }
  const renderers: Array<() => void> = [];
  const buttons: Array<() => void> = [];
  function syncButtons() {
    buttons.forEach((fn) => fn());
  }
  function copy(parent: HTMLElement, label: string, get: () => string, primary = false, icon = false) {
    const button = add(
      parent,
      'button',
      icon ? '' : label,
      'ui-button ui-button--' + (primary ? 'primary' : 'secondary'),
    );
    button.prepend(createIcon(Copy));
    if (icon) button.setAttribute('aria-label', label);
    buttons.push(() => {
      button.disabled = copying === request.signal || !get();
    });
    button.addEventListener(
      'click',
      async () => {
        const text = get();
        if (!text || copying === request.signal) return;
        const { signal } = request;
        clear();
        parent.after(notice);
        copying = signal;
        syncButtons();
        try {
          await navigator.clipboard.writeText(text);
          if (signal.aborted) return;
          renderFeedback(feedback, 'success', 'コピーしました。');
          timer = window.setTimeout(clear, 2000);
        } catch {
          if (signal.aborted) return;
          renderFeedback(feedback, 'error', '下の内容を選択して手動でコピーしてください。');
          manual.value = text;
          manual.hidden = false;
          manual.focus();
          manual.select();
        } finally {
          if (copying === signal) copying = undefined;
          if (!lifetime.signal.aborted) syncButtons();
        }
      },
      { signal: lifetime.signal },
    );
  }
  function preview(parent: HTMLElement, label: string, key: keyof typeof output) {
    const details = add(parent, 'details');
    add(details, 'summary', label);
    const pre = add(details, 'pre');
    renderers.push(() => {
      pre.textContent = output[key] || '取得中…';
    });
  }
  copy(add(overview, 'div', '', 'si-actions'), '環境情報をコピー', () => output.brief, true);
  preview(overview, 'コピー内容を確認', 'brief');
  add(root, 'p', '画面サイズや接続状態などは自動更新されます。取得した情報は外部に送信・保存しません。');
  for (const group of groups) {
    const section = add(root, 'section');
    const heading = add(section, 'div', '', 'si-actions');
    add(heading, 'h2', group.title);
    copy(heading, 'カテゴリをコピー', () =>
      group.rows.some(([key]) => data[key].state === 'pending') ? '' : category(data, group),
    );
    heading.querySelector('button')!.setAttribute('aria-label', 'カテゴリをコピー（' + group.title + '）');
    if (notes[group.id]) add(section, 'p', notes[group.id]);
    const list = add(section, 'dl');
    for (const [key, label] of group.rows) {
      const row = add(list, 'div');
      add(row, 'dt', label);
      const dd = add(row, 'dd');
      const value = add(dd, 'span');
      renderers.push(() => {
        const next = format(data, key);
        if (value.textContent !== next) value.textContent = next;
      });
      copy(
        add(dd, 'div'),
        label + 'をコピー',
        () => (data[key].value === undefined ? '' : format(data, key)),
        false,
        true,
      );
    }
    if (group.id === 'network') {
      const link = add(section, 'a', 'IPアドレス確認を開く（移動先でipifyに接続します）');
      link.dataset.toolId = 'ip-address';
      link.href = toolUrl('ip-address').href;
    }
  }
  const all = add(root, 'section');
  add(all, 'h2', '全情報の出力');
  add(all, 'p', '端末の特徴やUser Agentが含まれます。共有前に内容をご確認ください。');
  const actions = add(all, 'div', '', 'si-actions');
  copy(actions, 'テキストをコピー', () => output.text);
  copy(actions, 'JSONをコピー', () => output.json);
  preview(all, 'テキストを表示', 'text');
  preview(all, 'JSONを表示', 'json');
  function render() {
    output = outputs(data, date);
    const pending = (key: Key) => data[key].state === 'pending';
    if (groups.some((g) => g.rows.some(([key]) => pending(key)))) output.json = output.text = '';
    if (pending('osVersion') || pending('browserVersion')) output.brief = '';
    const message = output.json ? '取得完了' : '取得中…';
    if (status.textContent !== message) status.textContent = message;
    Object.entries(summary(data))
      .slice(0, 4)
      .forEach(([label, value], i) => {
        const card = cards[i]!;
        card.label.textContent = label;
        card.value.textContent = value;
      });
    renderers.forEach((fn) => fn());
    syncButtons();
  }
  function load() {
    request?.abort();
    request = new AbortController();
    clear();
    date = new Date();
    data = collect(date, request.signal, (patch) => {
      Object.assign(data, patch);
      render();
    });
    timestamp.textContent = '全項目の取得開始 ' + format(data, 'localDateTime').replace('T', ' ');
    render();
  }
  refresh.addEventListener('click', load, { signal: lifetime.signal });
  load();
  subscribe(() => {
    Object.assign(data, live());
    render();
  }, lifetime.signal);
  return () => {
    lifetime.abort();
    request.abort();
    clear();
    root.remove();
  };
}
