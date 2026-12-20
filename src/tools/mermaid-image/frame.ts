import mermaid, { MermaidError } from 'mermaid';
import { maxEdges, maxInputLength, messages, prepareInputWithLineOffset, sourceLineCount } from './logic';
import { isRenderRequest, renderErrors, type RenderError, type RenderRequest } from './protocol';
import { finalizeSvg } from './svg';
import { syntaxLine } from './syntax-line';

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  // Export literal colors because SVG sanitization removes CSS variables.
  output: { cssVariables: false },
  logLevel: 'fatal',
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
let pending: RenderRequest | undefined;
let rendering = false;

function errorCode(error: unknown): RenderError {
  if (error instanceof MermaidError) {
    if (error.code === 'LIMIT' && error.limit === 'maxEdges') return 'edges';
    if (error.code === 'LIMIT' && error.limit === 'maxSourceLength') return 'long';
    if (error.code === 'UNSUPPORTED_DIAGRAM') return 'type';
    return error.code === 'SYNTAX' ? 'syntax' : 'renderer';
  }
  return renderErrors.find((key) => error instanceof Error && error.message === messages[key]) ?? 'renderer';
}

async function drain() {
  rendering = true;
  try {
    while (isRenderRequest(pending)) {
      const { id, source } = pending;
      pending = undefined;
      const reply = { type: 'mermaid-result', id };
      let input: ReturnType<typeof prepareInputWithLineOffset> | undefined;
      try {
        input = prepareInputWithLineOffset(source);
        const { svg } = await mermaid.render('mermaid-diagram', input.source);
        const result = finalizeSvg(svg);
        window.parent.postMessage({ ...reply, result }, origin);
      } catch (failure) {
        const code = errorCode(failure);
        const line = code === 'syntax' && input && failure instanceof MermaidError
          ? syntaxLine(failure, input, sourceLineCount(source)) : undefined;
        window.parent.postMessage({ ...reply, error: code, ...(line === undefined ? {} : { line }) }, origin);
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
