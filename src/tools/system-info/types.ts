export const groups = [
  {
    id: 'system',
    title: 'OS・ブラウザ',
    rows: [
      ['os', 'OS'],
      ['osVersion', 'OSバージョン'],
      ['browser', 'ブラウザ'],
      ['browserVersion', 'ブラウザバージョン'],
      ['deviceType', 'デバイス種別'],
      ['platform', 'プラットフォーム'],
      ['userAgent', 'User Agent'],
    ],
  },
  {
    id: 'hardware',
    title: 'ハードウェア',
    rows: [
      ['logicalProcessors', '論理プロセッサ数'],
      ['deviceMemoryGB', 'デバイスメモリ'],
      ['architecture', 'CPUアーキテクチャ'],
      ['bitness', 'ビット数'],
      ['maxTouchPoints', '最大タッチポイント数'],
    ],
  },
  {
    id: 'display',
    title: 'ディスプレイ',
    rows: [
      ['screen', '画面サイズ'],
      ['available', '利用可能な画面領域'],
      ['viewport', 'ビューポート'],
      ['devicePixelRatio', 'デバイスピクセル比'],
      ['colorDepthBits', '色深度'],
      ['orientation', '画面の向き'],
      ['colorGamut', '色域'],
      ['hdr', 'HDR表示'],
    ],
  },
  {
    id: 'locale',
    title: '言語・地域',
    rows: [
      ['language', '使用言語'],
      ['languages', '優先言語一覧'],
      ['timeZone', 'タイムゾーン'],
      ['utcOffsetMinutes', 'UTCオフセット'],
      ['localDateTime', '端末日時（取得時）'],
    ],
  },
  {
    id: 'network',
    title: 'ネットワーク',
    rows: [
      ['online', '接続状態'],
      ['effectiveType', '推定回線品質'],
      ['downlinkMbps', '推定下り通信速度'],
      ['rttMs', '推定往復遅延'],
      ['saveData', 'データ節約モード'],
    ],
  },
  {
    id: 'preferences',
    title: 'ブラウザ・ユーザー設定',
    rows: [
      ['cookiesEnabled', 'Cookie'],
      ['colorScheme', 'カラースキーム'],
      ['reducedMotion', 'モーション軽減'],
      ['contrast', 'コントラスト設定'],
      ['forcedColors', '強制カラー'],
      ['pointer', '主なポインター'],
      ['hover', 'ホバー操作'],
      ['secureContext', 'セキュアコンテキスト'],
    ],
  },
  {
    id: 'storage',
    title: 'ストレージ',
    rows: [
      ['usageBytes', '使用量'],
      ['quotaBytes', 'ストレージ上限'],
      ['usagePercent', '使用率'],
      ['persisted', '永続ストレージ'],
    ],
  },
] as const;
export type Group = (typeof groups)[number];
export type Key = Group['rows'][number][0];
export type Value = string | number | boolean | readonly string[] | { width: number; height: number };
export const missing = { pending: '取得中…', unknown: '不明', unsupported: '非対応', unavailable: '取得不可' };
export type Field =
  { state: keyof typeof missing; value?: undefined } | { state: 'ok' | 'estimated'; value: Value };
export type Data = Record<Key, Field>;
export function field(value: Value | undefined, estimated = false): Field {
  if (value === undefined) return { state: 'unsupported' };
  if (
    (typeof value === 'string' && !value.trim()) ||
    (Array.isArray(value) && !value.length) ||
    (typeof value === 'number' && !Number.isFinite(value))
  )
    return { state: 'unknown' };
  return { state: estimated ? 'estimated' : 'ok', value };
}
