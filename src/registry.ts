import { ArrowLeftRight, Braces, Database, CalendarDays, Clock, Globe, Image, ImageDown, KeyRound, Monitor, Search, ShieldCheck, Table, Workflow, type IconNode } from 'lucide';

export interface ToolModule {
  mount(container: HTMLElement, input?: string): () => void;
}

// 配列順がカテゴリとカテゴリ内ツールの表示順になる。
export const categories = [
  { id: 'network', name: 'ネットワーク' },
  { id: 'text-data', name: 'テキスト・データ' },
  { id: 'date-time', name: '日時' },
  { id: 'image', name: '画像' },
] as const;

export type ToolLayout = 'compact' | 'standard' | 'wide' | 'workspace';

export interface ToolDefinition {
  readonly layout: ToolLayout;
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: (typeof categories)[number]['id'];
  readonly icon: IconNode;
  readonly load: () => Promise<ToolModule>;
}

export const tools: readonly ToolDefinition[] = [
  {
    id: 'ip-address', layout: 'compact', name: 'IPアドレス確認', category: 'network',
    description: 'グローバルIPv4・IPv6アドレスを確認',
    icon: Globe,
    load: () => import('./tools/ip-address/index'),
  },
  {
    id: 'rdap-lookup', layout: 'standard', name: 'IP登録情報検索', category: 'network',
    description: 'IPアドレスの管理組織・ネットワーク情報を検索',
    icon: Search,
    load: () => import('./tools/rdap-lookup/index'),
  },
  {
    id: 'system-info', layout: 'standard', name: 'システム情報', category: 'network',
    description: 'OS・ブラウザ・ディスプレイなどの利用環境を確認',
    icon: Monitor,
    load: () => import('./tools/system-info/index'),
  },
  {
    id: 'width-converter', layout: 'wide', name: '全角・半角変換', category: 'text-data',
    description: '英数字・記号・カタカナ・スペースの変換',
    icon: ArrowLeftRight,
    load: () => import('./tools/width-converter/index'),
  },
  {
    id: 'markdown-table', layout: 'wide', name: 'Markdown表変換', category: 'text-data',
    description: 'Markdown表とExcelデータの相互変換、XLSX出力',
    icon: Table,
    load: () => import('./tools/markdown-table/index'),
  },
  {
    id: 'sql-formatter', layout: 'wide', name: 'SQL整形', category: 'text-data',
    description: 'SQLの改行・インデント・キーワードの大文字小文字を整形',
    icon: Database,
    load: () => import('./tools/sql-formatter/index'),
  },
  {
    id: 'json-formatter', layout: 'wide', name: 'JSON整形', category: 'text-data',
    description: 'JSONの整形・圧縮・構文チェック',
    icon: Braces,
    load: () => import('./tools/json-formatter/index'),
  },
  {
    id: 'regex-visualizer', layout: 'workspace', name: '正規表現ビジュアライザー', category: 'text-data',
    description: 'JavaScriptの正規表現を図で可視化し、テキストでマッチ確認',
    icon: Workflow,
    load: () => import('./tools/regex-visualizer/index'),
  },
  {
    id: 'jwt-debugger', layout: 'wide', name: 'JWTデバッガー', category: 'text-data',
    description: 'JWTのデコード・Claims確認・署名検証',
    icon: ShieldCheck,
    load: () => import('./tools/jwt-debugger/index'),
  },
  {
    id: 'password-generator', layout: 'standard', name: 'パスワード生成', category: 'text-data',
    description: '文字数や文字種を指定してランダムなパスワードを生成',
    icon: KeyRound,
    load: () => import('./tools/password-generator/index'),
  },
  {
    id: 'datetime', layout: 'standard', name: '日時・UTC変換', category: 'date-time',
    description: 'JST・UTCの24時間対応表と日時変換',
    icon: Clock,
    load: () => import('./tools/datetime/index'),
  },
  {
    id: 'japanese-calendar', layout: 'standard', name: '西暦・和暦早見表', category: 'date-time',
    description: '1900年から今年までの西暦・和暦・年齢を一覧で確認',
    icon: CalendarDays,
    load: () => import('./tools/japanese-calendar/index'),
  },
  {
    id: 'image-converter', layout: 'workspace', name: '画像変換', category: 'image',
    description: 'JPEG・PNG・AVIF・WebP・JPEG 2000への画像変換、画質比較、元ファイル比の確認',
    icon: Image,
    load: () => import('./tools/image-converter/index'),
  },
  {
    id: 'mermaid-image', layout: 'workspace', name: 'Mermaid → 画像', category: 'image',
    description: 'フローチャートやシーケンス図をSVG・PNGで保存',
    icon: ImageDown,
    load: () => import('./tools/mermaid-image/index'),
  },
];

export const toolGroups = categories
  .map(category => ({
    ...category,
    tools: tools.filter(tool => tool.category === category.id),
  }))
  .filter(group => group.tools.length > 0);

export const defaultToolId = 'ip-address';

export function findTool(id: string): ToolDefinition | undefined {
  return tools.find((tool) => tool.id === id);
}
