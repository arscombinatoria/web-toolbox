import mermaid from 'mermaid';
import { maxEdges, maxInputLength, messages, prepareInput } from './logic';
import { isRenderRequest, renderErrors, type RenderError, type RenderRequest } from './protocol';
import { finalizeSvg } from './svg';

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
  logLevel: 'fatal',
  htmlLabels: false,
  fontFamily: 'system-ui, sans-serif',
  maxTextSize: maxInputLength,
  maxEdges,
  theme: 'default',
  sequence: {
    useMaxWidth: false,
    actorFontFamily: 'system-ui, sans-serif',
    noteFontFamily: 'system-ui, sans-serif',
    messageFontFamily: 'system-ui, sans-serif',
  },
  flowchart: { useMaxWidth: false },
});

const origin = window.location.origin;
const stage = document.createElement('div');
document.body.append(stage);
let pending: RenderRequest | undefined;
let rendering = false;

function errorCode(error: unknown, fallback: RenderError): RenderError {
  return renderErrors.find((key) => error instanceof Error && error.message === messages[key]) ?? fallback;
}

async function drain() {
  rendering = true;
  try {
    while (isRenderRequest(pending)) {
      const { id, source } = pending;
      pending = undefined;
      const reply = { type: 'mermaid-result', id };
      let error: RenderError = 'syntax';
      try {
        const input = prepareInput(source);
        const { svg } = await mermaid.render('mermaid-diagram', input, stage);
        error = 'renderer';
        const result = finalizeSvg(svg);
        window.parent.postMessage({ ...reply, result }, origin);
      } catch (failure) {
        if (failure instanceof Error && failure.message.startsWith('Edge limit exceeded')) error = 'edges';
        window.parent.postMessage({ ...reply, error: errorCode(failure, error) }, origin);
      } finally {
        stage.replaceChildren();
      }
    }
  } finally {
    rendering = false;
  }
}

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (window.parent === window || event.origin !== origin || event.source !== window.parent ||
      !isRenderRequest(event.data)) return;
  pending = event.data;
  if (!rendering) void drain();
});
