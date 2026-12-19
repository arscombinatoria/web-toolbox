type JapaneseYear = { era: string; year: number };
export type CalendarRow = { westernYear: number; japaneseYears: JapaneseYear[]; age: number };
type FilterState = { query: string; era: string | null };

const timeZone = 'Asia/Tokyo';
const aliases = new Map(Object.entries({ M: '明治', T: '大正', S: '昭和', H: '平成', R: '令和' }));

export function getCurrentYear(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone }).format(now));
}

function japaneseFormatter() {
  const formatter = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', {
    era: 'long', year: 'numeric', numberingSystem: 'latn', timeZone,
  });
  if (formatter.resolvedOptions().calendar !== 'japanese') throw new Error('Unsupported calendar');
  return formatter;
}

export function getJapaneseYear(date: Date, formatter = japaneseFormatter()): JapaneseYear {
  const parts = formatter.formatToParts(date);
  const era = parts.find(part => part.type === 'era')?.value;
  const value = parts.find(part => part.type === 'year')?.value;
  const year = value === '元' ? 1 : Number(value);
  if (!era || !Number.isInteger(year) || year < 1) throw new Error('Invalid Japanese year');
  return { era, year };
}

export function getJapaneseYears(year: number, formatter = japaneseFormatter()): JapaneseYear[] {
  // 1900年以降、同一年の改元は最大1回。
  const first = getJapaneseYear(new Date(Date.UTC(year, 0, 1)), formatter);
  const last = getJapaneseYear(new Date(Date.UTC(year, 11, 31)), formatter);
  return first.era === last.era ? [first] : [first, last];
}

export function formatJapaneseYear({ era, year }: JapaneseYear): string {
  return era + (year === 1 ? '元' : year) + '年';
}

export function buildCalendarRows(currentYear: number): CalendarRow[] {
  const formatter = japaneseFormatter();
  const rows: CalendarRow[] = [];
  for (let westernYear = currentYear; westernYear >= 1900; westernYear--) {
    rows.push({ westernYear, japaneseYears: getJapaneseYears(westernYear, formatter), age: currentYear - westernYear });
  }
  return rows;
}

export function normalizeQuery(query: string): string {
  const text = query.normalize('NFKC').replace(/\s/g, '').toUpperCase();
  if (!text) return '';
  return text.replace(/^(.+)年$/, '$1')
    .replace(/^[MTSHR](?=元$|\d|$)/, letter => aliases.get(letter)!)
    .replace(/([^0-9])元$/, (_, name: string) => name + '1');
}

export function filterRows(rows: CalendarRow[], { query, era }: FilterState): CalendarRow[] {
  const key = normalizeQuery(query);
  return rows.filter(row => {
    if (era && !row.japaneseYears.some(item => item.era === era)) return false;
    if (!key || String(row.westernYear).startsWith(key)) return true;
    return row.japaneseYears.some(item => key === item.era || key === item.era + item.year);
  });
}
