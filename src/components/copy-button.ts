import { renderFeedback } from './feedback';

interface CopyTarget {
  button: HTMLButtonElement;
  getText: () => string;
  success?: string;
}

// 同じ通知欄を共有する操作は、最後の操作の結果だけを通知する。
export function bindCopyButtons(status: HTMLElement, targets: CopyTarget[], failure: string) {
  const controller = new AbortController();
  let revision = 0;
  let operation = 0;
  let timer: number | undefined;
  function clear() {
    window.clearTimeout(timer);
    status.replaceChildren();
    delete status.dataset.feedback;
  }
  function invalidate() {
    revision++;
    clear();
    for (const { button, getText } of targets) button.disabled = !getText();
  }
  for (const { button, getText, success } of targets) {
    button.addEventListener('click', async () => {
      const text = getText();
      if (!text || button.disabled) return;
      const current = revision;
      const id = ++operation;
      clear();
      button.disabled = true;
      try {
        await navigator.clipboard.writeText(text);
        if (current !== revision || id !== operation) return;
        renderFeedback(status, 'success', success ?? 'コピーしました。');
        timer = window.setTimeout(clear, 2000);
      } catch {
        if (current === revision && id === operation) renderFeedback(status, 'error', failure);
      } finally {
        if (current === revision) button.disabled = !getText();
      }
    }, { signal: controller.signal });
  }
  return {
    invalidate,
    dispose() {
      revision++;
      window.clearTimeout(timer);
      controller.abort();
    },
  };
}
