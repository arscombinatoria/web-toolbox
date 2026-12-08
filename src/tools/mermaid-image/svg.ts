import { maxSvgLength, messages, readViewBox } from './logic';

const namespace = 'http://www.w3.org/2000/svg';
const elements = new Set([
  'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'title', 'desc', 'style', 'defs', 'marker',
]);
const attributes = new Set([
  'id', 'class', 'role', 'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-roledescription',
  'viewBox', 'preserveAspectRatio', 'transform', 'x', 'y', 'dx', 'dy', 'x1', 'x2', 'y1', 'y2',
  'rx', 'ry', 'cx', 'cy', 'r', 'd', 'points', 'width', 'height', 'refX', 'refY',
  'markerWidth', 'markerHeight', 'markerUnits', 'orient', 'textLength', 'lengthAdjust',
]);
const presentation = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-opacity', 'stroke-width', 'stroke-dasharray',
  'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'opacity',
  'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing',
  'text-anchor', 'dominant-baseline', 'alignment-baseline', 'white-space', 'text-decoration',
  'marker-start', 'marker-mid', 'marker-end',
]);

function safePresentation(value: string): boolean {
  return /^url\(\s*["']?#[\w.-]+["']?\s*\)$/i.test(value) ||
    /^(?:rgba?|hsla?)\([-\d.% ,/]+\)$/i.test(value) ||
    /^[\w.%#', " -]+$/.test(value);
}

function cleanDeclarations(declarations: CSSStyleDeclaration): string {
  return Array.from(declarations).flatMap((name) => {
    const value = declarations.getPropertyValue(name).trim();
    if (!presentation.has(name) || !safePresentation(value)) return [];
    const priority = declarations.getPropertyPriority(name);
    return [`${name}: ${value}${priority ? ' !important' : ''};`];
  }).join(' ');
}

function cleanStylesheet(css: string): string {
  // Constructed sheets parse CSS without applying it or loading imports.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return Array.from(sheet.cssRules).flatMap((rule) => {
    if (!(rule instanceof CSSStyleRule)) return [];
    const declarations = cleanDeclarations(rule.style);
    return declarations ? [`${rule.selectorText} { ${declarations} }`] : [];
  }).join('\n');
}

export function finalizeSvg(raw: string) {
  if (raw.length > maxSvgLength) throw new Error(messages.svg);
  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
  const root = doc.documentElement;
  if (doc.doctype || root.namespaceURI !== namespace || root.localName !== 'svg') {
    throw new Error(messages.renderer);
  }
  const { x, y, width, height } = readViewBox(root.getAttribute('viewBox'));
  const inline = new CSSStyleSheet();

  function clean(element: Element) {
    for (const attr of Array.from(element.attributes)) {
      const { name, value, namespaceURI } = attr;
      if (name === 'xmlns' && element === root) continue;
      if (!namespaceURI && (attributes.has(name) || (presentation.has(name) && safePresentation(value)))) {
        continue;
      }
      element.removeAttributeNode(attr);
      if (!namespaceURI && name === 'style' && element !== root) {
        // Only parse declarations. A closing brace cannot introduce a new rule.
        if (/[{}]/.test(value)) continue;
        inline.replaceSync(`* { ${value} }`);
        const rule = inline.cssRules[0];
        if (rule instanceof CSSStyleRule) {
          const declarations = cleanDeclarations(rule.style);
          if (declarations) element.setAttribute('style', declarations);
        }
      }
    }
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) continue;
      if (!(node instanceof Element) || node.namespaceURI !== namespace || !elements.has(node.localName)) {
        node.remove();
      } else if (node.localName === 'style') {
        node.textContent = cleanStylesheet(node.textContent ?? '');
        for (const attr of Array.from(node.attributes)) node.removeAttributeNode(attr);
      } else {
        clean(node);
      }
    }
  }
  clean(root);
  root.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));

  const white = doc.createElementNS(namespace, 'rect');
  for (const [name, value] of Object.entries({ x, y, width, height, fill: '#fff' })) {
    white.setAttribute(name, String(value));
  }
  white.setAttribute('style', 'fill: #fff !important; stroke: none !important; opacity: 1 !important;');
  root.prepend(white);

  const svg = new XMLSerializer().serializeToString(root);
  if (svg.length > maxSvgLength) throw new Error(messages.svg);
  return { svg, width, height };
}
