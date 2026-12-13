import { Download, FileText } from 'lucide';
import { createIcon } from '../../components/icon';
import { findTool } from '../../registry';
import { createDownloads, makePng } from './export';
import { canvasDimensions, messages, prepareInput, scaledDimensions, type Dimensions, type Scale } from './logic';
import { createRenderer } from './renderer';
import './style.css';

const sample = 'flowchart TD\n  A[受付] --> B[内容を確認]\n  B --> C[完了]';

function formatDimensions({ width, height }: Dimensions): string {
  return `${width} × ${height} px`;
}

function downloadFilename(format: 'svg' | 'png'): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const date = String(now.getFullYear()).padStart(4, '0') + pad(now.getMonth() + 1) + pad(now.getDate());
  const time = pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
  return 'mermaid-' + date + '-' + time + '.' + format;
}

export function mount(container: HTMLElement): () => void {
  const view = document.createElement('div');
  view.className = 'mermaid-tool';
  view.innerHTML = `
    <h1 tabindex="-1"></h1>
    <p class="tool-description"></p>
    <div class="mermaid-columns">
      <section>
        <label for="mermaid-source">Mermaid 記法</label>
        <p id="mermaid-help">対応：フローチャート／シーケンス図。フローチャートでは改行と基本の装飾も使えます。</p>
        <textarea id="mermaid-source" aria-describedby="mermaid-help" spellcheck="false"
          autocapitalize="off" autocomplete="off" placeholder="flowchart TD&#10;  A[開始] --> B[完了]"></textarea>
        <button type="button" class="ui-button ui-button--secondary mermaid-sample">サンプルを入れる</button>
        <details class="mermaid-support">
          <summary>対応範囲</summary>
          <p>フローチャート（<code>flowchart</code> / <code>graph</code>）とシーケンス図（<code>sequenceDiagram</code>）に対応します。単独の Markdown Mermaid コードフェンスも貼り付けられます。</p>
          <p>フローチャートでは属性なしの <code>&lt;br&gt;</code> と、行単位の <code>classDef</code> / <code>style</code> による色・線幅（px）を使用できます。</p>
          <p>設定の上書き（frontmatter / init）、改行以外のHTML、クリック・リンク、その他のスタイル、画像・アイコンなどの拡張属性は使用できません。</p>
        </details>
      </section>
      <section>
        <div class="mermaid-preview-heading">
          <h2 id="mermaid-preview-title">プレビュー</h2>
          <label>表示サイズ
            <select id="mermaid-preview-size">
              <option value="fit">全体表示</option>
              <option value="actual">原寸（100%）</option>
            </select>
          </label>
        </div>
        <div class="mermaid-preview" role="region" aria-labelledby="mermaid-preview-title" tabindex="0" aria-busy="false">
          <img alt="Mermaid 図のプレビュー" hidden />
        </div>
        <div class="mermaid-actions">
          <label>PNG 倍率
            <select>
              <option value="1">1×</option>
              <option value="2">2×</option>
            </select>
          </label>
          <button type="button" data-svg disabled class="ui-button ui-button--secondary">SVG を保存</button>
          <button type="button" data-png disabled class="ui-button ui-button--primary">PNG を保存</button>
        </div>
        <p class="mermaid-status" role="status"></p>
      </section>
    </div>
  `;
  const tool = findTool('mermaid-image')!;
  view.querySelector('h1')!.textContent = tool.name;
  view.querySelector('.tool-description')!.textContent = tool.description;
  container.append(view);
  const input = view.querySelector('textarea')!;
  const sampleButton = view.querySelector<HTMLButtonElement>('.mermaid-sample')!;
  const preview = view.querySelector<HTMLDivElement>('.mermaid-preview')!;
  const image = view.querySelector('img')!;
  const previewSize = view.querySelector<HTMLSelectElement>('#mermaid-preview-size')!;
  const scale = view.querySelector<HTMLSelectElement>('.mermaid-actions select')!;
  const svgButton = view.querySelector<HTMLButtonElement>('[data-svg]')!;
  const pngButton = view.querySelector<HTMLButtonElement>('[data-png]')!;
  sampleButton.prepend(createIcon(FileText));
  svgButton.prepend(createIcon(Download));
  pngButton.prepend(createIcon(Download));
  const status = view.querySelector<HTMLParagraphElement>('[role="status"]')!;
  const listeners = new AbortController();
  const renderer = createRenderer(view);
  const downloads = createDownloads(view);
  let composing = false;
  let timer: number | undefined;
  let work = new AbortController();
  let pngWork: AbortController | undefined;
  let current: (Dimensions & { blob: Blob; url: string }) | undefined;

  function clearPreview() {
    svgButton.disabled = pngButton.disabled = true;
    preview.setAttribute('aria-busy', 'false');
    image.hidden = true;
    image.removeAttribute('src');
    if (current) URL.revokeObjectURL(current.url);
    current = undefined;
  }

  function cancel() {
    window.clearTimeout(timer);
    work.abort();
    pngWork?.abort();
    pngWork = undefined;
    clearPreview();
  }

  const selectedScale = (): Scale => scale.value === '2' ? 2 : 1;

  function updateActions() {
    svgButton.disabled = !current;
    pngButton.disabled = true;
    if (!current) return;

    const factor = selectedScale();
    const pngSize = scaledDimensions(current.width, current.height, factor);
    const result = `SVG: ${formatDimensions(current)} / PNG (${factor}×): ${formatDimensions(pngSize)}`;
    try {
      canvasDimensions(current.width, current.height, factor);
      pngButton.disabled = !!pngWork;
      status.textContent = pngWork ? `${result}。PNG を作成中…` : result;
    } catch {
      status.textContent = `${result}。この倍率では PNG の寸法上限を超えます。`;
    }
  }

  async function render(source: string, signal: AbortSignal) {
    try {
      const { svg, width, height } = await renderer.render(source, signal);
      if (signal.aborted) return;
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      current = { blob, url, width, height };
      image.src = url;
      image.hidden = false;
      updateActions();
    } catch (error) {
      if (!signal.aborted) status.textContent = error instanceof Error ? error.message : messages.renderer;
    } finally {
      if (!signal.aborted) preview.setAttribute('aria-busy', 'false');
    }
  }

  function edit() {
    cancel();
    sampleButton.hidden = composing || input.value !== '';
    if (composing) {
      status.textContent = '文字の確定を待っています…';
      return;
    }
    const source = input.value;
    try {
      prepareInput(source);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : messages.renderer;
      return;
    }
    work = new AbortController();
    const { signal } = work;
    status.textContent = '図を描画中…';
    preview.setAttribute('aria-busy', 'true');
    timer = window.setTimeout(() => { void render(source, signal); }, 400);
  }

  async function savePng() {
    if (!current || pngWork || pngButton.disabled) return;
    const filename = downloadFilename('png');
    const job = new AbortController();
    pngWork = job;
    updateActions();
    try {
      const png = await makePng(current.blob, current, selectedScale(), job.signal);
      if (!job.signal.aborted) downloads.save(png, filename);
    } catch {
      if (!job.signal.aborted) {
        pngWork = undefined;
        updateActions();
        status.textContent += `。${messages.png}`;
      }
    } finally {
      if (pngWork === job) {
        pngWork = undefined;
        updateActions();
      }
    }
  }

  const events = { signal: listeners.signal };
  sampleButton.addEventListener('click', () => {
    if (composing || input.value !== '') return;
    input.value = sample;
    input.focus();
    edit();
  }, events);
  input.addEventListener('input', (event) => {
    if (event instanceof InputEvent && event.isComposing) composing = true;
    edit();
  }, events);
  input.addEventListener('compositionstart', () => { composing = true; edit(); }, events);
  input.addEventListener('compositionend', () => { composing = false; edit(); }, events);
  scale.addEventListener('change', () => {
    pngWork?.abort();
    pngWork = undefined;
    updateActions();
  }, events);
  previewSize.addEventListener('change', () => {
    preview.classList.toggle('is-actual-size', previewSize.value === 'actual');
    preview.scrollLeft = 0;
    preview.scrollTop = 0;
  }, events);
  svgButton.addEventListener('click', () => {
    if (current) downloads.save(current.blob, downloadFilename('svg'));
  }, events);
  pngButton.addEventListener('click', () => { void savePng(); }, events);
  edit();

  return () => {
    listeners.abort();
    cancel();
    renderer.dispose();
    downloads.dispose();
    view.remove();
  };
}
