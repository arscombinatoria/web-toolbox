import { groups, missing, type Data, type Group, type Key } from './types';
import { offset } from './collect';
const names: Record<string, string> = {
  desktop: 'デスクトップ',
  mobile: 'スマートフォン',
  tablet: 'タブレット',
  dark: 'ダーク',
  light: 'ライト',
  more: '高い',
  less: '低い',
  custom: 'カスタム',
  'no-preference': '指定なし',
  fine: '高精度',
  coarse: '低精度',
  none: 'なし',
  p3: 'Display P3',
  srgb: 'sRGB',
  rec2020: 'Rec. 2020',
};
const units: Partial<Record<Key, string>> = {
  bitness: ' bit',
  colorDepthBits: ' bit',
  deviceMemoryGB: ' GB',
  downlinkMbps: ' Mbps',
  rttMs: ' ms',
};
export function format(data: Data, key: Key) {
  const { value, state } = data[key];
  if (value === undefined) return missing[state];
  if (typeof value === 'boolean') {
    if (key === 'online') return value ? 'オンライン' : 'オフライン';
    if (key === 'hdr' || key === 'hover') return value ? '対応' : '非対応（報告値）';
    return value ? '有効' : '無効';
  }
  if (typeof value === 'object')
    return 'width' in value ? value.width + ' × ' + value.height + ' CSS px' : value.join(', ');
  if (typeof value === 'number') {
    if (key === 'utcOffsetMinutes') return 'UTC' + offset(value);
    if (key === 'usagePercent') return value > 0 && value < 0.01 ? '0.01%未満' : '約' + value.toFixed(2) + '%';
    if (key === 'usageBytes' || key === 'quotaBytes') {
      const i = Math.min(4, Math.floor(Math.log10(Math.max(1, value)) / 3));
      return '約' + Number((value / 1000 ** i).toFixed(2)) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][i];
    }
    return (state === 'estimated' ? '約' : '') + value + (units[key] ?? '');
  }
  if (key === 'orientation') return value.startsWith('portrait') ? '縦向き' : '横向き';
  if (key === 'effectiveType') return value.toUpperCase() + '相当';
  const text = ['deviceType', 'colorScheme', 'pointer', 'contrast', 'colorGamut'].includes(key)
    ? (names[value] ?? value)
    : value;
  return text + (state === 'estimated' ? '（推定）' : '');
}
function line(label: string, value: string) {
  return label + ': ' + value.replace(/[\r\n]+/g, ' ');
}
export function category(data: Data, group: Group) {
  return ['【' + group.title + '】', ...group.rows.map(([key, label]) => line(label, format(data, key)))].join(
    '\n',
  );
}
export function summary(data: Data) {
  function product(name: 'os' | 'browser', version: 'osVersion' | 'browserVersion') {
    const base = format(data, name);
    if (data[version].value === undefined) return base;
    const guess = data[name].state === 'estimated' || data[version].state === 'estimated';
    return String(data[name].value ?? base) + ' ' + data[version].value + (guess ? '（推定）' : '');
  }
  return {
    OS: product('os', 'osVersion'),
    ブラウザ: product('browser', 'browserVersion'),
    デバイス: format(data, 'deviceType'),
    画面サイズ: format(data, 'screen'),
    ビューポート: format(data, 'viewport'),
    デバイスピクセル比: format(data, 'devicePixelRatio'),
    言語: format(data, 'language'),
    タイムゾーン: format(data, 'timeZone'),
    カラースキーム: format(data, 'colorScheme'),
  };
}
export function outputs(data: Data, date: Date) {
  const fieldStates: Record<string, string> = {};
  const json: Record<string, unknown> = { schemaVersion: 1, collectedAt: date.toISOString() };
  for (const group of groups) {
    const section: Record<string, unknown> = {};
    json[group.id] = section;
    for (const [key] of group.rows) {
      const { state, value } = data[key];
      if (key === 'screen' || key === 'viewport' || key === 'available') {
        for (const axis of ['Width', 'Height'] as const) {
          section[key + axis] =
            value && typeof value === 'object' && 'width' in value
              ? value[axis === 'Width' ? 'width' : 'height']
              : null;
          fieldStates[group.id + '.' + key + axis] = state;
        }
      } else {
        section[key] = value ?? null;
        fieldStates[group.id + '.' + key] = state;
      }
      if (key === 'osVersion') section.osVersionEstimated = value === undefined ? null : state === 'estimated';
    }
  }
  return {
    brief: ['【環境情報】', ...Object.entries(summary(data)).map(([k, v]) => line(k, v))].join('\n'),
    text: ['取得開始日時: ' + format(data, 'localDateTime'), ...groups.map((g) => category(data, g))].join('\n\n'),
    json: JSON.stringify({ ...json, fieldStates }, null, 2),
  };
}
