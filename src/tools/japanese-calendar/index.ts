import { findTool } from '../../registry';
import { buildCalendarRows, filterRows, formatJapaneseYear, getCurrentYear, type CalendarRow } from './logic';
import './style.css';

export function mount(container: HTMLElement): () => void {
  const view = document.createElement('div');
  view.className = 'jp-calendar';
  view.innerHTML = `
    <h1 tabindex="-1"></h1>
    <label for="calendar-query">西暦・和暦で検索</label>
    <div class="calendar-search">
      <input id="calendar-query" type="search" placeholder="例：1990、平成2年、H2" autocomplete="off">
      <button class="ui-button ui-button--tertiary" type="button" aria-label="検索欄をクリア" hidden>×</button>
    </div>
    <fieldset class="ui-segment"><legend>元号</legend><div class="ui-segment__options"></div></fieldset>
    <div class="calendar-info">
      <strong role="status"></strong>
      <span>年齢は今年の誕生日を迎えた時点の満年齢です。</span>
    </div>
    <table aria-label="西暦・和暦早見表">
      <thead><tr><th scope="col">西暦</th><th scope="col">和暦</th>
      <th scope="col"><span>今年迎える</span>年齢</th></tr></thead>
      <tbody></tbody>
    </table>
    <div class="calendar-empty" hidden>
      <p>該当する年がありません。</p>
      <button class="ui-button ui-button--tertiary" type="button">検索条件をリセット</button>
    </div>`;
  const heading = view.querySelector('h1')!;
  heading.textContent = findTool('japanese-calendar')!.name;
  container.append(view);
  let rows: CalendarRow[];
  try {
    rows = buildCalendarRows(getCurrentYear(new Date()));
  } catch {
    const error = document.createElement('p');
    error.setAttribute('role', 'alert');
    error.textContent = 'このブラウザでは和暦を取得できません。最新版のブラウザでお試しください。';
    view.replaceChildren(heading, error);
    return () => view.remove();
  }

  const input = view.querySelector('input')!;
  const clear = view.querySelector('button')!;
  const field = view.querySelector('.ui-segment__options')!;
  const status = view.querySelector('strong')!;
  const table = view.querySelector('table')!;
  const body = view.querySelector('tbody')!;
  const empty = view.querySelector<HTMLElement>('.calendar-empty')!;
  const eras = new Set(rows.flatMap(row => row.japaneseYears.map(item => item.era).reverse()));
  for (const era of ['', ...eras]) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'calendar-era';
    radio.value = era;
    radio.checked = !era;
    label.append(radio, era || 'すべて');
    field.append(label);
  }

  function render() {
    const era = field.querySelector<HTMLInputElement>(':checked')!.value || null;
    const matches = filterRows(rows, { query: input.value, era });
    clear.hidden = !input.value;
    status.textContent = matches.length + '件';
    table.hidden = matches.length === 0;
    empty.hidden = !table.hidden;
    body.replaceChildren(...matches.map(row => {
      const tr = document.createElement('tr');
      const year = document.createElement('th');
      year.scope = 'row';
      year.textContent = row.westernYear + '年';
      if (row.age === 0) {
        tr.className = 'calendar-current';
        year.setAttribute('aria-label', year.textContent + '（今年）');
      }
      tr.append(year);
      const cell = tr.insertCell();
      for (const item of row.japaneseYears) {
        const span = document.createElement('span');
        span.textContent = formatJapaneseYear(item);
        cell.append(span);
      }
      tr.insertCell().textContent = row.age + '歳';
      return tr;
    }));
  }

  function clearSearch() {
    input.value = '';
    render();
    input.focus();
  }

  const controller = new AbortController();
  const options = { signal: controller.signal };
  let composing = false;
  input.addEventListener('compositionstart', () => { composing = true; }, options);
  input.addEventListener('compositionend', () => { composing = false; render(); }, options);
  input.addEventListener('input', () => { if (!composing) render(); }, options);
  clear.addEventListener('click', clearSearch, options);
  field.addEventListener('change', render, options);
  empty.querySelector('button')!.addEventListener('click', () => {
    field.querySelector('input')!.checked = true;
    clearSearch();
  }, options);
  render();
  return () => {
    controller.abort();
    view.remove();
  };
}
