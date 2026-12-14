import { detectSystem, type Hints } from './detect';
import { field, type Field, type Value, type Data } from './types';

interface ExtraNavigator extends Navigator {
  userAgentData?: Hints;
  deviceMemory?: number;
  connection?: EventTarget & { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean };
}
const unavailable: Field = { state: 'unavailable' };
const pending: Field = { state: 'pending' };
function read(get: () => Value | undefined, estimate = false): Field {
  try {
    return field(get(), estimate);
  } catch {
    return unavailable;
  }
}
function number(value: number | undefined, min = 0, integer = false) {
  return value === undefined ? undefined : value >= min && (!integer || Number.isInteger(value)) ? value : NaN;
}
export const queries = {
  colorGamut: ['color-gamut', 'rec2020', 'p3', 'srgb'],
  hdr: ['dynamic-range', 'high', 'standard'],
  colorScheme: ['prefers-color-scheme', 'dark', 'light'],
  reducedMotion: ['prefers-reduced-motion', 'reduce', 'no-preference'],
  contrast: ['prefers-contrast', 'more', 'less', 'custom', 'no-preference'],
  forcedColors: ['forced-colors', 'active', 'none'],
  pointer: ['pointer', 'fine', 'coarse', 'none'],
  hover: ['hover', 'hover', 'none'],
};
export function mediaQueries([name, ...options]: string[]) {
  return options.map((option) => '(' + name + ': ' + option + ')');
}
function media(query: string[], boolean = false) {
  return read(() => {
    if (!window.matchMedia) return undefined;
    const index = mediaQueries(query).findIndex((q) => window.matchMedia(q).matches);
    return index < 0 ? '' : boolean ? index === 0 : query[index + 1];
  });
}
function size(get: () => [number, number]) {
  return read(() => {
    const [width, height] = get();
    return [width, height].every((n) => Number.isInteger(n) && n >= 0) ? { width, height } : NaN;
  });
}
export function live() {
  const nav: ExtraNavigator = navigator;
  return {
    screen: size(() => [screen.width, screen.height]),
    available: size(() => [screen.availWidth, screen.availHeight]),
    viewport: size(() => [innerWidth, innerHeight]),
    devicePixelRatio: read(() => number(window.devicePixelRatio, Number.MIN_VALUE)),
    colorDepthBits: read(() => number(screen.colorDepth, 1, true)),
    orientation: read(() => screen.orientation?.type),
    colorGamut: media(queries.colorGamut),
    hdr: media(queries.hdr, true),
    online: read(() => nav.onLine),
    effectiveType: read(() => nav.connection?.effectiveType, true),
    downlinkMbps: read(() => number(nav.connection?.downlink), true),
    rttMs: read(() => number(nav.connection?.rtt), true),
    saveData: read(() => nav.connection?.saveData),
    cookiesEnabled: read(() => nav.cookieEnabled),
    colorScheme: media(queries.colorScheme),
    reducedMotion: media(queries.reducedMotion, true),
    contrast: media(queries.contrast),
    forcedColors: media(queries.forcedColors, true),
    pointer: media(queries.pointer),
    hover: media(queries.hover, true),
    secureContext: read(() => window.isSecureContext),
  };
}
export function offset(minutes: number) {
  return (minutes < 0 ? '-' : '+') + new Date(Math.abs(minutes) * 60000).toISOString().slice(11, 16);
}
export function storageFields({ usage, quota }: StorageEstimate) {
  const used = number(usage),
    limit = number(quota);
  return {
    usageBytes: field(used, true),
    quotaBytes: field(limit, true),
    usagePercent: field(used !== undefined && limit ? (used / limit) * 100 : NaN, true),
  };
}
export function collect(date: Date, signal: AbortSignal, update: (patch: Partial<Data>) => void): Data {
  const nav: ExtraNavigator = navigator;
  const minutes = -date.getTimezoneOffset();
  const userAgent = read(() => nav.userAgent),
    platform = read(() => nav.platform),
    maxTouchPoints = read(() => number(nav.maxTouchPoints, 0, true));
  function detect(hints?: Hints, fallback?: Field) {
    return detectSystem(
      String(userAgent.value ?? ''),
      String(platform.value ?? ''),
      Number(maxTouchPoints.value ?? 0),
      hints,
      fallback,
    );
  }
  const data: Data = {
    ...live(),
    ...detect(),
    userAgent,
    platform,
    maxTouchPoints,
    logicalProcessors: read(() => number(nav.hardwareConcurrency, 1, true)),
    deviceMemoryGB: read(() => number(nav.deviceMemory, Number.MIN_VALUE), true),
    language: read(() => nav.language),
    languages: read(() => nav.languages),
    timeZone: read(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    utcOffsetMinutes: field(minutes),
    localDateTime: field(new Date(date.getTime() + minutes * 60000).toISOString().slice(0, 19) + offset(minutes)),
    usageBytes: field(undefined),
    quotaBytes: field(undefined),
    usagePercent: field(undefined),
    persisted: field(undefined),
  };
  // API自体を中断できないため、期限後・再取得後の結果を破棄する。
  function start(waiting: Partial<Data>, failure: Partial<Data>, task: () => Promise<Partial<Data>>) {
    Object.assign(data, waiting);
    let settled = false;
    function finish(patch: Partial<Data>) {
      if (signal.aborted || settled) return;
      settled = true;
      clearTimeout(timer);
      update(patch);
    }
    const timer = window.setTimeout(() => finish(failure), 3000);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    task().then(finish, () => finish(failure));
  }
  try {
    const hints = nav.userAgentData;
    if (hints) {
      Object.assign(data, detect(hints));
      if (hints.getHighEntropyValues) {
        const low = { platform: hints.platform, mobile: hints.mobile, brands: hints.brands };
        start(
          { osVersion: pending, browserVersion: pending, architecture: pending, bitness: pending },
          detect(low, unavailable),
          async () => {
            const high = await hints.getHighEntropyValues!([
              'architecture',
              'bitness',
              'platformVersion',
              'fullVersionList',
            ]);
            return detect({ ...low, ...high }, unavailable);
          },
        );
      }
    }
  } catch {
    Object.assign(data, detect({}, unavailable));
  }
  const failed = { usageBytes: unavailable, quotaBytes: unavailable, usagePercent: unavailable };
  try {
    if (typeof nav.storage?.estimate === 'function')
      start({ usageBytes: pending, quotaBytes: pending, usagePercent: pending }, failed, async () =>
        storageFields(await nav.storage.estimate()),
      );
  } catch {
    Object.assign(data, failed);
  }
  try {
    if (typeof nav.storage?.persisted === 'function')
      start({ persisted: pending }, { persisted: unavailable }, async () => ({
        persisted: field(await nav.storage.persisted()),
      }));
  } catch {
    data.persisted = unavailable;
  }
  return data;
}
export function subscribe(update: () => void, signal: AbortSignal) {
  let frame = 0;
  signal.addEventListener(
    'abort',
    () => {
      if (frame) cancelAnimationFrame(frame);
    },
    { once: true },
  );
  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  }
  for (const event of ['resize', 'online', 'offline']) window.addEventListener(event, schedule, { signal });
  for (const target of [() => screen.orientation, () => (navigator as ExtraNavigator).connection]) {
    try {
      target()?.addEventListener?.('change', schedule, { signal });
    } catch {
      /* アクセス制限時も他の購読を続ける */
    }
  }
  try {
    if (typeof window.matchMedia !== 'function') return;
    for (const query of Object.values(queries).flatMap(mediaQueries))
      matchMedia(query).addEventListener?.('change', schedule, { signal });
    function watchRatio() {
      matchMedia('(resolution: ' + devicePixelRatio + 'dppx)').addEventListener?.(
        'change',
        () => {
          schedule();
          watchRatio();
        },
        { once: true, signal },
      );
    }
    watchRatio();
  } catch {
    /* 設定へのアクセスが制限されていても画面を維持する */
  }
}
