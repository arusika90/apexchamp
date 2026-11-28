// Правила подсчёта чемпионата. Чистые функции: без базы, без HTTP, без дат.
// Перенесены из демо (app/js/scoring.js) и проверяются тестами в test/scoring.test.ts.

export type Division = 'junior' | 'master' | 'expert';
export type TieRule = 'shift' | 'share';

/** Пороги мест в процентах: [1 место, 2 место, 3 место]. */
export type Thresholds = Record<Division, number[]>;

/** Значения по умолчанию — ответ эксперта от 28.11.2026. Организатор может их изменить. */
export const DEFAULT_THRESHOLDS: Thresholds = {
  junior: [70, 60, 55],
  master: [80, 70, 60],
  expert: [90, 80, 70],
};

/** Округление процента до сотых: 0.71375 → 71.38. */
export const toPercent = (fraction: number): number => Math.round(fraction * 10000) / 100;

/**
 * Процент работы = сумма итогов отправленных ведомостей ÷ (число ведомостей × максимум номинации).
 * Итог ведомости — сумма баллов по критериям минус штраф. Возвращает долю 0..1 или null, если оценок нет.
 */
export function entryFraction(sheetTotals: number[], nominationMax: number): number | null {
  if (!sheetTotals.length || nominationMax <= 0) return null;
  const sum = sheetTotals.reduce((a, b) => a + b, 0);
  return sum / (sheetTotals.length * nominationMax);
}

/** Разброс оценок судей в долях максимума: по нему организатор видит спорные работы. */
export function spread(sheetTotals: number[], nominationMax: number): number {
  if (sheetTotals.length < 2 || nominationMax <= 0) return 0;
  return (Math.max(...sheetTotals) - Math.min(...sheetTotals)) / nominationMax;
}

export interface RankedEntry { id: string; percent: number | null }

/**
 * Места внутри одной номинации и одной категории мастеров.
 * Порог даёт право на место. Если на одно место претендуют несколько работ:
 *  - 'shift': лучшая берёт место, следующие сдвигаются ниже; равные проценты делят место;
 *  - 'share': все, кто прошёл порог, получают это место.
 * Возвращает место 1..3 или 0 («без места») для каждой работы с оценками.
 */
export function assignPlaces(entries: RankedEntry[], thresholds: number[], tieRule: TieRule): Map<string, number> {
  const rows = entries
    .filter((e): e is { id: string; percent: number } => e.percent != null)
    .sort((a, b) => b.percent - a.percent);
  const out = new Map<string, number>();
  let prevPlace = 0;
  let prevPercent: number | null = null;
  for (const r of rows) {
    const base = thresholds.findIndex((min) => r.percent >= min) + 1; // 0 — порог не пройден
    if (!base) { out.set(r.id, 0); continue; }
    let place = base;
    if (tieRule === 'shift' && prevPlace) {
      place = r.percent === prevPercent ? prevPlace : Math.max(base, prevPlace + 1);
    }
    if (place > thresholds.length) place = 0;
    out.set(r.id, place);
    if (place) { prevPlace = place; prevPercent = r.percent; }
  }
  return out;
}

export interface PrizeEntry { participantId: string; percent: number; place: number }
export interface GrandPrixRow { participantId: string; sum: number; entries: number; winner: boolean }

/**
 * Гран-при одного направления. Претендент — участник с призовыми местами в направлении,
 * счёт — сумма процентов его призовых работ. Определяется, если претендентов не меньше minContenders.
 */
export function grandPrix(prizeEntries: PrizeEntry[], minContenders: number): { rows: GrandPrixRow[]; awarded: boolean } {
  const by = new Map<string, { sum: number; entries: number }>();
  for (const e of prizeEntries) {
    if (e.place < 1) continue;
    const row = by.get(e.participantId) ?? { sum: 0, entries: 0 };
    row.sum += e.percent;
    row.entries += 1;
    by.set(e.participantId, row);
  }
  const rows = [...by.entries()]
    .map(([participantId, x]) => ({ participantId, sum: Math.round(x.sum * 100) / 100, entries: x.entries, winner: false }))
    .sort((a, b) => b.sum - a.sum);
  const awarded = rows.length >= minContenders;
  if (awarded) rows[0].winner = true;
  return { rows, awarded };
}
