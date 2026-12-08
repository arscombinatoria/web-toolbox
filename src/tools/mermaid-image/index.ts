import { findTool } from '../../registry';
import { createDownloads, makePng } from './export';
import { canvasDimensions, messages, prepareInput, type Dimensions, type Scale } from './logic';
import { createRenderer } from './renderer';
import './style.css';

export function mount(container: HTMLElement): () => void {
  const view = document.createElement('div');
  view.className = 'mermaid-tool';
  view.innerHTML = `
    <h1 tabindex="-1"></h1>
    <p class="tool-description"></p>
    <div class="mermaid-columns">
      <section>
        <label for="mermaid-source">Mermaid 記法</label>
        <p id="mermaid-help">フローチャートまたはシーケンス図。Markdown の Mermaid コードフェンスも貼り付けられます。</p>
        <textarea id="mermaid-source" aria-describedby="mermaid-help" spellcheck="false"
          autocapitalize="off" autocomplete="off" placeholder="flowchart TD&#10;  A[開始] --> B[完了]"></textarea>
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
          <button type="button" data-svg disabled>SVG を保存</button>
          <button type="button" data-png disabled>PNG を保存</button>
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
  const preview = view.querySelector<HTMLDivElement>('.mermaid-preview')!;
  const image = view.querySelector('img')!;
  const previewSize = view.querySelector<HTMLSelectElement>('#mermaid-preview-size')!;
  const scale = view.querySelector<HTMLSelectElement>('.mermaid-actions select')!;
  const svgButton = view.querySelector<HTMLButtonElement>('[data-svg]')!;
  const pngButton = view.querySelector<HTMLButtonElement>('[data-png]')!;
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

    const result = `${current.width} × ${current.height} px`;
    try {
      canvasDimensions(current.width, current.height, selectedScale());
      pngButton.disabled = !!pngWork;
      status.textContent = pngWork ? 'PNG を作成中…' : result;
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
    if (composing) {
      status.textContent = '文字の確定を待っています…';
      return;
    }
    let source: string;
    try {
      source = prepareInput(input.value);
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
    const job = new AbortController();
    pngWork = job;
    updateActions();
    try {
      const png = await makePng(current.blob, current, selectedScale(), job.signal);
      if (!job.signal.aborted) downloads.save(png, 'mermaid.png');
    } catch {
      if (!job.signal.aborted) {
        pngWork = undefined;
        updateActions();
        status.textContent = messages.png;
      }
    } finally {
      if (pngWork === job) {
        pngWork = undefined;
        updateActions();
      }
    }
  }

  const events = { signal: listeners.signal };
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
    if (current) downloads.save(current.blob, 'mermaid.svg');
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
