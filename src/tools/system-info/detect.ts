import { field, type Field } from './types';
interface Brand {
  brand: string;
  version: string;
}
export interface Hints {
  brands?: Brand[];
  mobile?: boolean;
  platform?: string;
  platformVersion?: string;
  architecture?: string;
  bitness?: string;
  fullVersionList?: Brand[];
  getHighEntropyValues?: (keys: string[]) => Promise<Hints>;
}
const products = [
  ['Microsoft Edge', /(?:EdgiOS|EdgA|Edg)\/([\d.]+)/],
  ['Opera', /(?:OPiOS|OPR)\/([\d.]+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
  ['Google Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
  ['Chromium', /Chromium\/([\d.]+)/],
  ['Safari', /Version\/([\d.]+).*Safari\//],
] as const;
export function detectSystem(
  ua: string,
  platform: string,
  touch: number,
  hints: Hints = {},
  fallback: Field = { state: 'unsupported' },
) {
  const ipad = /iPad/.test(ua) || (platform === 'MacIntel' && touch > 1);
  const os = ipad
    ? 'iPadOS'
    : hints.platform ||
      (/iPhone|iPod/.test(ua)
        ? 'iOS'
        : /Android/.test(ua)
          ? 'Android'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Windows/.test(ua)
              ? 'Windows'
              : /Mac OS X/.test(ua)
                ? 'macOS'
                : /Linux/.test(ua)
                  ? 'Linux'
                  : '');
  let version = hints.platformVersion;
  if (os === 'Windows') {
    const major = Number(version?.split('.')[0]);
    version = major >= 13 ? '11以降' : major >= 1 ? '10' : undefined;
  } else if (!version) {
    if (os === 'iOS' || os === 'iPadOS') version = /OS ([\d_]+)/.exec(ua)?.[1]?.replaceAll('_', '.');
    if (os === 'Android' && !/Android 10; K\)/.test(ua)) version = /Android ([\d.]+)/.exec(ua)?.[1];
    if (os === 'macOS' && !ua.includes('10_15_7'))
      version = /Mac OS X ([\d_]+)/.exec(ua)?.[1]?.replaceAll('_', '.');
  }
  const tablet = ipad || (os === 'Android' && !/Mobile/.test(ua) && !hints.mobile);
  const device = tablet
    ? 'tablet'
    : hints.mobile || /Mobile|iPhone/.test(ua)
      ? 'mobile'
      : /^(Windows|macOS|Chrome OS|ChromeOS|Linux)$/.test(os)
        ? 'desktop'
        : '';
  const brand = products.find(([name]) => hints.brands?.some((b) => b.brand === name));
  const product = brand ?? products.find(([, pattern]) => pattern.test(ua));
  const webview = /; wv\)/.test(ua);
  const full = hints.fullVersionList?.find((b) => b.brand === product?.[0]);
  const browserVersion =
    full?.version || product?.[1].exec(ua)?.[1] || hints.brands?.find((b) => b.brand === product?.[0])?.version;
  return {
    os: field(os, !hints.platform || ipad),
    osVersion: field(version ?? '', true),
    browser: field(webview ? 'Android WebView' : (product?.[0] ?? ''), !brand || webview),
    browserVersion: field(webview ? '' : (browserVersion ?? ''), !full),
    deviceType: field(device, true),
    architecture: hints.architecture ? field(hints.architecture) : fallback,
    bitness: hints.bitness ? field(['32', '64'].includes(hints.bitness) ? Number(hints.bitness) : NaN) : fallback,
  };
}
