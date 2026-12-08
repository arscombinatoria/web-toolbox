import { messages, sourceLineCount } from './logic';
import { isRenderReply, isSourceLine, type RenderRequest, type Rendered } from './protocol';

export function createRenderer(container: HTMLElement) {
  const frame = document.createElement('iframe');
  frame.title = 'Mermaid 描画';
  frame.className = 'mermaid-renderer';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.sandbox.add('allow-scripts', 'allow-same-origin');
  frame.src = `${import.meta.env.BASE_URL}mermaid-renderer.html`;
  const origin = new URL(frame.src).origin;
  const lifetime = new AbortController();
  let ready = false;
  let nextId = 0;

  frame.addEventListener('load', () => { ready = true; }, { once: true, signal: lifetime.signal });
  container.append(frame);

  function render(source: string, signal: AbortSignal): Promise<Rendered> {
    signal = AbortSignal.any([signal, lifetime.signal]);
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const request: RenderRequest = { type: 'mermaid-render', id: ++nextId, source };
      const listeners = new AbortController();
      const timeout = window.setTimeout(() => fail(new Error(messages.renderer)), 20_000);

      function cleanup() {
        window.clearTimeout(timeout);
        listeners.abort();
      }

      function fail(error: unknown) {
        cleanup();
        reject(error);
      }

      const options = { signal: listeners.signal };
      signal.addEventListener('abort', () => fail(signal.reason), options);
      window.addEventListener('message', (event: MessageEvent<unknown>) => {
        if (event.origin !== origin || event.source !== frame.contentWindow ||
            !isRenderReply(event.data) || event.data.id !== request.id) return;
        if ('error' in event.data) {
          const { error, line } = event.data;
          const message = error === 'syntax' && isSourceLine(line, sourceLineCount(source))
            ? `${messages.syntax}（${line}行目付近）`
            : messages[error];
          fail(new Error(message));
        } else {
          cleanup();
          resolve(event.data.result);
        }
      }, options);

      function send() {
        frame.contentWindow?.postMessage(request, origin);
      }
      if (ready) send();
      else frame.addEventListener('load', send, { ...options, once: true });
    });
  }

  return {
    render,
    dispose() {
      lifetime.abort();
      frame.remove();
    },
  };
}
