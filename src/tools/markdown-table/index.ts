import { Check, ChevronLeft, ChevronRight, CircleAlert, Copy, Download, Trash2 } from 'lucide';
import { createIcon, setIconMessage } from '../../components/icon';
import { findTool } from '../../registry';
import { parseMarkdownWithAlignments, parseTsv, toMarkdown, toTsv, type ColumnAlignment, type TableData } from './logic';
import './style.css';

const INITIAL_SAMPLE = '| 品名 | 数量 | 備考 |\n| --- | --- | --- |\n| りんご | 3 | 青森県産 |\n| みかん | 5 | 愛媛県産 |';
const ALIGNMENT_PAGE_SIZE = 50;

export function mount(container: HTMLElement): () => void {
  const view = document.createElement('div');
  view.className = 'table-tool';
  // 固定HTMLのみ。入力と結果はvalueで扱い、HTMLとして描画しない。
  view.innerHTML = `
    <h1 tabindex="-1"></h1><p class="tool-description"></p>
    <fieldset class="ui-segment"><legend>変換方向</legend><div class="ui-segment__options">
      <label><input type="radio" name="table-direction" value="excel" checked> Markdown → Excel</label>
      <label><input type="radio" name="table-direction" value="markdown"> Excel → Markdown</label>
    </div></fieldset>
    <fieldset class="table-format-options" data-format-options hidden><legend>Markdownの配置と列幅</legend>
      <p data-alignment-range hidden></p>
      <div data-alignments class="table-alignments"></div>
      <nav data-alignment-pagination class="table-alignment-pagination" aria-label="配置設定の列ページ" hidden>
        <button type="button" data-previous-page class="ui-button ui-button--secondary">前の50列</button>
        <button type="button" data-next-page class="ui-button ui-button--secondary">次の50列</button>
      </nav>
      <label class="table-padding-option"><input type="checkbox" data-padding> 列幅を揃える</label>
      <p data-padding-warning hidden>列幅調整用の空白が追加されます。Excelへ再変換する際に、追加された空白がセルの内容として残る場合があります。</p>
    </fieldset>
    <div class="table-editors layout-split">
      <div>
        <div class="table-editor-heading ui-editor__header">
          <label for="table-input">入力</label>
          <button type="button" data-clear class="ui-button ui-button--tertiary">入力をクリア</button>
        </div>
        <p id="table-input-help"></p>
        <textarea id="table-input" rows="8" spellcheck="false" aria-describedby="table-input-help table-error" class="ui-textarea"></textarea>
      </div>
      <div>
        <div class="table-editor-heading ui-editor__header">
          <label for="table-output">変換結果</label>
          <div class="table-actions">
            <button type="button" data-copy class="ui-button ui-button--primary">結果をコピー</button>
            <button type="button" data-download class="ui-button ui-button--secondary">Excelをダウンロード</button>
          </div>
        </div>
        <p id="table-output-help"></p>
        <textarea id="table-output" rows="8" readonly spellcheck="false" aria-describedby="table-output-help" class="ui-textarea"></textarea>
      </div>
    </div>
    <section class="table-preview-section" aria-labelledby="table-preview-heading" hidden>
      <h2 id="table-preview-heading">Markdown表プレビュー</h2>
      <p data-preview-source></p>
      <div data-preview></div>
      <p data-preview-reason aria-live="polite" aria-atomic="true"></p>
    </section>
    <p id="table-error" role="alert" aria-atomic="true"></p>
    <p class="table-status" role="status" aria-atomic="true"></p>
    <p>入力・結果は外部送信せず、保存もしません。結果は選択して手動でもコピーできます。</p>
    <p>TSVの貼り付けではExcelの自動型判定（数値・日付・数式）を完全には制御できません。
    00123や長い数字、数式風の文字列を確実に文字列として保持するには、Excelをダウンロードしてください。</p>
    <details><summary>対応範囲と制約</summary>
      <p>単一の表を扱い、先頭行をヘッダーとします。Markdownは2行目に --- などの区切り行が必要です。
      外側のパイプは省略可能です。セル内のパイプはコードスパン内でもバックスラッシュでエスケープしてください。
      セル両端のASCIIスペース1文字は構文の余白として除去し、それ以上の空白は保持します。</p>
      <p>&lt;br&gt;、&lt;br/&gt;、&lt;br /&gt;（大小文字不問）はセル内改行に変換します。
      同じ数のバッククォートで閉じたコードスパン内と、バックスラッシュでエスケープしたタグは文字列として保持します。
      変換処理はMarkdown装飾を解釈しませんが、プレビューでは太字・斜体・取り消し線・インラインコードと安全な改行を表示します。
      列配置はツール内で変換方向を切り替えると引き継ぎますが、Excelのセル書式としては保持しません。配置設定は一度に50列ずつ表示します。</p>
      <p>Excelからは引用符付きTSVの貼り付けに対応します。セル内のタブ・改行・引用符を保持し、改行はMarkdownで &lt;br&gt; に統一します。
      列幅調整を有効にすると空白が追加され、MarkdownからExcelへ再変換したときセル内容として残る場合があります。
      XLSXのアップロード、複数表、結合セルには対応しません。列数の不一致と不正な引用符はエラーになります。</p>
    </details>`;
  const tool = findTool('markdown-table')!;
  view.querySelector('h1')!.textContent = tool.name;
  view.querySelector('.tool-description')!.textContent = tool.description;
  const input = view.querySelector<HTMLTextAreaElement>('#table-input')!;
  const output = view.querySelector<HTMLTextAreaElement>('#table-output')!;
  const copy = view.querySelector<HTMLButtonElement>('[data-copy]')!;
  const download = view.querySelector<HTMLButtonElement>('[data-download]')!;
  const clear = view.querySelector<HTMLButtonElement>('[data-clear]')!;
  clear.prepend(createIcon(Trash2));
  copy.prepend(createIcon(Copy));
  download.prepend(createIcon(Download));
  const status = view.querySelector<HTMLElement>('[role="status"]')!;
  const error = view.querySelector<HTMLElement>('[role="alert"]')!;
  const formatOptions = view.querySelector<HTMLElement>('[data-format-options]')!;
  const alignmentControls = view.querySelector<HTMLElement>('[data-alignments]')!;
  const alignmentRange = view.querySelector<HTMLElement>('[data-alignment-range]')!;
  const alignmentPagination = view.querySelector<HTMLElement>('[data-alignment-pagination]')!;
  const previousPage = view.querySelector<HTMLButtonElement>('[data-previous-page]')!;
  const nextPage = view.querySelector<HTMLButtonElement>('[data-next-page]')!;
  previousPage.prepend(createIcon(ChevronLeft));
  nextPage.prepend(createIcon(ChevronRight));
  const paddingControl = view.querySelector<HTMLInputElement>('[data-padding]')!;
  const paddingWarning = view.querySelector<HTMLElement>('[data-padding-warning]')!;
  const preview = view.querySelector<HTMLElement>('[data-preview]')!;
  const previewSection = view.querySelector<HTMLElement>('.table-preview-section')!;
  const previewSource = view.querySelector<HTMLElement>('[data-preview-source]')!;
  const previewReason = view.querySelector<HTMLElement>('[data-preview-reason]')!;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const urls = new Map<string, ReturnType<typeof setTimeout>>();
  let disposed = false;
  let revision = 0;
  let copying = false;
  let downloading = false;
  let table: TableData = { rows: [] };
  let alignments: ColumnAlignment[] = [];
  let alignmentPage = 0;
  let hasOutput = false;
  let copyText = '';
  let currentTableValid = false;
  const toExcel = () => view.querySelector<HTMLInputElement>('[value="excel"]')!.checked;
  const buttons = () => {
    copy.disabled = copying || !hasOutput || !table.rows.length;
    download.disabled = downloading || !table.rows.length;
    download.hidden = !toExcel();
  };
  const resizeAlignments = (columns: number) => Array.from({ length: columns }, (_, index) => alignments[index] ?? 'none');
  const renderAlignmentControls = (headers: readonly string[]) => {
    alignmentControls.replaceChildren();
    formatOptions.hidden = toExcel();
    if (toExcel()) return;
    const pageCount = Math.max(1, Math.ceil(headers.length / ALIGNMENT_PAGE_SIZE));
    alignmentPage = Math.min(alignmentPage, pageCount - 1);
    const start = alignmentPage * ALIGNMENT_PAGE_SIZE;
    const end = Math.min(start + ALIGNMENT_PAGE_SIZE, headers.length);
    alignmentRange.hidden = headers.length <= ALIGNMENT_PAGE_SIZE;
    alignmentRange.textContent = headers.length > ALIGNMENT_PAGE_SIZE
      ? `列 ${(start + 1).toLocaleString('en-US')}〜${end.toLocaleString('en-US')} を表示中（全 ${headers.length.toLocaleString('en-US')} 列）` : '';
    alignmentPagination.hidden = headers.length <= ALIGNMENT_PAGE_SIZE;
    previousPage.disabled = alignmentPage === 0;
    nextPage.disabled = alignmentPage >= pageCount - 1;
    headers.slice(start, end).forEach((header, pageIndex) => {
      const index = start + pageIndex;
      const label = document.createElement('label');
      label.className = 'table-alignment-control';
      const heading = document.createElement('span');
      const headerLabel = header || '空のヘッダー';
      const shortHeader = headerLabel.length > 80 ? `${headerLabel.slice(0, 77)}…` : headerLabel;
      heading.textContent = `列${index + 1}（${shortHeader}）`;
      const select = document.createElement('select');
      select.dataset.column = String(index);
      select.setAttribute('aria-label', `列${index + 1}（${shortHeader}）の配置`);
      for (const [value, text] of [
        ['none', '指定なし'], ['left', '左寄せ'], ['center', '中央揃え'], ['right', '右寄せ'],
      ] as const) {
        const option = document.createElement('option');
        option.value = value; option.textContent = text;
        select.append(option);
      }
      select.value = alignments[index] ?? 'none';
      label.append(heading, select);
      alignmentControls.append(label);
    });
  };
  const renderPreview = (markdown: string, expected: TableData, current: number) => {
    preview.replaceChildren(); previewReason.textContent = '';
    previewSource.textContent = toExcel() ? '入力Markdownのプレビュー' : '変換結果Markdownのプレビュー';
    if (!markdown || !expected.rows.length) { previewSource.textContent = ''; previewSection.hidden = true; return; }
    previewSection.hidden = false;
    void import('./preview').then(({ buildMarkdownPreview }) => {
      if (disposed || current !== revision) return;
      const result = buildMarkdownPreview(markdown, expected);
      if (result.element) preview.append(result.element);
      else previewReason.textContent = result.reason ?? 'プレビューを表示できません。変換結果とコピーは利用できます。';
    }).catch(() => {
      if (!disposed && current === revision) previewReason.textContent = 'プレビューを読み込めませんでした。変換結果とコピーは利用できます。';
    });
  };
  const clearPreview = () => {
    preview.replaceChildren(); previewSource.textContent = ''; previewReason.textContent = '';
    previewSection.hidden = true;
  };
  const renderOutput = (current: number) => {
    output.value = ''; copyText = ''; hasOutput = false; clearPreview(); error.textContent = '';
    try {
      copyText = toExcel() ? toTsv(table) : toMarkdown(table, { alignments, padding: paddingControl.checked });
      output.value = copyText;
      hasOutput = true;
      renderPreview(toExcel() ? input.value : copyText, table, current);
    } catch (cause) {
      setIconMessage(error, CircleAlert, cause instanceof Error ? cause.message : '変換できませんでした。');
    }
    input.setAttribute('aria-invalid', String(Boolean(error.textContent)));
    buttons();
  };
  const updateSettings = () => {
    revision++;
    status.textContent = '';
    if (!currentTableValid) return;
    renderOutput(revision);
  };
  const updateInput = () => {
    clear.disabled = input.value === '';
    revision++;
    const current = revision;
    status.textContent = '';
    error.textContent = '';
    view.querySelector('#table-input-help')!.textContent = toExcel() ? 'Markdown表を貼り付けてください。' : 'Excelでコピーしたセル範囲を貼り付けてください。';
    view.querySelector('#table-output-help')!.textContent = toExcel() ? 'Excel貼り付け用TSV' : 'Markdown表';
    table = { rows: [] };
    currentTableValid = false;
    hasOutput = false;
    output.value = ''; copyText = '';
    clearPreview();
    formatOptions.hidden = toExcel();
    try {
      if (toExcel()) {
        const parsed = parseMarkdownWithAlignments(input.value);
        table = parsed.table;
        alignments = parsed.alignments;
      } else {
        table = parseTsv(input.value);
        alignments = resizeAlignments(table.rows[0]?.length ?? 0);
      }
      currentTableValid = true;
      renderAlignmentControls(table.rows[0] ?? []);
      renderOutput(current);
    } catch (cause) {
      setIconMessage(error, CircleAlert, cause instanceof Error ? cause.message : '変換できませんでした。');
    }
    input.setAttribute('aria-invalid', String(Boolean(error.textContent)));
    buttons();
  };
  const updateDirection = () => {
    // 直前の変換に成功した場合のみ、その結果を次の入力として渡す。
    // 失敗時は入力を残し、新しい方向で再検証してエラー表示を更新する。
    if (!error.textContent) input.value = output.value;
    updateInput();
  };
  input.value = INITIAL_SAMPLE;
  input.addEventListener('input', updateInput, options);
  previousPage.addEventListener('click', () => {
    if (alignmentPage === 0) return;
    alignmentPage--;
    renderAlignmentControls(table.rows[0] ?? []);
    alignmentControls.querySelector('select')?.focus();
  }, options);
  nextPage.addEventListener('click', () => {
    if ((alignmentPage + 1) * ALIGNMENT_PAGE_SIZE >= (table.rows[0]?.length ?? 0)) return;
    alignmentPage++;
    renderAlignmentControls(table.rows[0] ?? []);
    alignmentControls.querySelector('select')?.focus();
  }, options);
  alignmentControls.addEventListener('change', event => {
    const select = (event.target as HTMLElement).closest<HTMLSelectElement>('select[data-column]');
    if (!select) return;
    alignments[Number(select.dataset.column)] = select.value as ColumnAlignment;
    updateSettings();
  }, options);
  paddingControl.addEventListener('change', () => {
    paddingWarning.hidden = !paddingControl.checked;
    updateSettings();
  }, options);
  view.querySelectorAll<HTMLInputElement>('input[name="table-direction"]').forEach(radio => {
    radio.addEventListener('change', updateDirection, options);
  });
  clear.addEventListener('click', () => {
    alignmentPage = 0;
    input.value = ''; updateInput(); input.focus();
  }, options);
  copy.addEventListener('click', async () => {
    if (copying || !hasOutput || !table.rows.length) return;
    const current = revision;
    copying = true; buttons();
    try {
      // textareaはCRLFをLFへ正規化するため、共通データからコピー用に生成する。
      await navigator.clipboard.writeText(copyText);
      if (!disposed && current === revision) setIconMessage(status, Check, 'コピーしました。');
    } catch {
      if (!disposed && current === revision) setIconMessage(status, CircleAlert, 'コピーできませんでした。変換結果を選択して手動でコピーしてください。');
    } finally {
      copying = false;
      if (!disposed) buttons();
    }
  }, options);
  download.addEventListener('click', async () => {
    if (downloading || !table.rows.length || !toExcel()) return;
    const current = revision;
    const snapshot = table;
    downloading = true; buttons(); status.textContent = 'Excelファイルを生成しています。';
    try {
      const { generateXlsx } = await import('./xlsx');
      if (disposed || current !== revision) return;
      const bytes = await generateXlsx(snapshot);
      if (disposed || current !== revision) return;
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = 'table.xlsx';
      view.append(anchor);
      try { anchor.click(); } finally {
        anchor.remove();
        // ブラウザがダウンロードを開始してから解放。破棄時も必ず解放する。
        urls.set(url, setTimeout(() => { URL.revokeObjectURL(url); urls.delete(url); }, 1000));
      }
      setIconMessage(status, Check, 'Excelファイルをダウンロードしました。');
    } catch (cause) {
      if (!disposed && current === revision) setIconMessage(status, CircleAlert, `Excelを生成できませんでした。${cause instanceof Error ? cause.message : ''}`);
    } finally {
      downloading = false;
      if (!disposed) buttons();
    }
  }, options);
  container.append(view);
  updateInput();
  return () => {
    disposed = true;
    listeners.abort();
    for (const [url, timer] of urls) { clearTimeout(timer); URL.revokeObjectURL(url); }
    urls.clear(); view.remove();
  };
}
