// Итоги: проценты, места и Гран-при. Здесь данные из базы подаются в чистые правила из domain/scoring.ts.
import { randomUUID } from 'node:crypto';
import type { Queryable } from '../db.ts';
import { notFound } from '../errors.ts';
import { assignPlaces, entryFraction, grandPrix, spread, toPercent, type Division, type TieRule } from '../domain/scoring.ts';

export interface EntryResult {
  id: string; code: string; nominationId: string; disciplineId: string; division: Division; participantId: string;
  /** Процент с двумя знаками или null, если отправленных ведомостей нет. */
  percent: number | null;
  /** 1–3, 0 — без места, null — ещё не оценена. */
  place: number | null;
  manual: boolean;
  sheets: number;
  spread: number;
}

/** Считает итоги чемпионата по текущим оценкам. Ничего не записывает. */
export async function computeResults(q: Queryable, championshipId: string) {
  const champ = (await q.query<{ tie_rule: TieRule; grand_prix_min_contenders: number }>(
    'select tie_rule, grand_prix_min_contenders from championships where id = $1', [championshipId]))[0];
  if (!champ) throw notFound('Чемпионат');
  const thresholds: Record<string, number[]> = {};
  for (const t of await q.query<{ division: string; min: number }>(
    'select division, min_percent::float as min from division_thresholds where championship_id = $1 order by division, place', [championshipId])) {
    (thresholds[t.division] ??= []).push(t.min);
  }
  // максимум номинации — сумма максимумов её критериев
  const maxes = new Map((await q.query<{ id: string; max: number }>(
    `select n.id, coalesce(sum(c.max_points), 0)::float as max from nominations n left join criteria c on c.nomination_id = n.id
     where n.championship_id = $1 group by n.id`, [championshipId])).map((r) => [r.id, r.max]));
  // итог ведомости: сумма баллов минус штраф; считаются только отправленные
  const totals = new Map<string, number[]>();
  for (const s of await q.query<{ entryId: string; total: number }>(
    `select s.entry_id as "entryId", (coalesce(sum(sc.points), 0) - s.penalty)::float as total
     from score_sheets s join entries e on e.id = s.entry_id left join scores sc on sc.sheet_id = s.id
     where e.championship_id = $1 and s.status = 'submitted' group by s.id, s.entry_id, s.penalty`, [championshipId])) {
    (totals.get(s.entryId) ?? totals.set(s.entryId, []).get(s.entryId)!).push(s.total);
  }
  const rows = await q.query<any>(
    `select e.id, e.code, e.nomination_id as "nominationId", n.discipline_id as "disciplineId", e.division,
            e.participant_id as "participantId", e.manual_place as "manualPlace"
     from entries e join nominations n on n.id = e.nomination_id
     where e.championship_id = $1 and e.status = 'submitted' order by n.sort, e.code`, [championshipId]);

  const entries: EntryResult[] = rows.map((e: any) => {
    const t = totals.get(e.id) ?? [];
    const max = maxes.get(e.nominationId) ?? 0;
    const fraction = entryFraction(t, max);
    return { id: e.id, code: e.code, nominationId: e.nominationId, disciplineId: e.disciplineId, division: e.division, participantId: e.participantId,
      percent: fraction == null ? null : toPercent(fraction), place: null, manual: e.manualPlace != null, sheets: t.length, spread: spread(t, max) };
  });
  // места — внутри номинации и категории мастеров
  const groups = new Map<string, EntryResult[]>();
  for (const e of entries) (groups.get(`${e.nominationId}|${e.division}`) ?? groups.set(`${e.nominationId}|${e.division}`, []).get(`${e.nominationId}|${e.division}`)!).push(e);
  for (const group of groups.values()) {
    const places = assignPlaces(group, thresholds[group[0].division] ?? [], champ.tie_rule);
    for (const e of group) e.place = places.get(e.id) ?? null;
  }
  // место, назначенное оргкомитетом, важнее рассчитанного
  for (const e of entries) {
    const manual = rows.find((r: any) => r.id === e.id).manualPlace;
    if (manual != null) e.place = manual;
  }
  const disciplines = await q.query<{ id: string; name: string }>('select id, name from disciplines where championship_id = $1 order by sort', [championshipId]);
  const grandPrixByDiscipline = disciplines.map((d) => ({
    disciplineId: d.id, discipline: d.name,
    ...grandPrix(entries.filter((e) => e.disciplineId === d.id && e.percent != null && (e.place ?? 0) >= 1)
      .map((e) => ({ participantId: e.participantId, percent: e.percent!, place: e.place! })), champ.grand_prix_min_contenders),
  }));
  return { entries, grandPrix: grandPrixByDiscipline };
}

/** Снимок итогов в момент публикации: по нему видно, что именно было объявлено. */
export async function publishSnapshot(q: Queryable, championshipId: string, actorId: string) {
  const r = await computeResults(q, championshipId);
  const winners = new Set(r.grandPrix.flatMap((g) => g.rows.filter((x) => x.winner).map((x) => `${g.disciplineId}|${x.participantId}`)));
  for (const e of r.entries) {
    await q.query(
      'insert into result_snapshots (id, championship_id, entry_id, percent, place, grand_prix, published_by) values ($1, $2, $3, $4, $5, $6, $7)',
      [randomUUID(), championshipId, e.id, e.percent, e.place, winners.has(`${e.disciplineId}|${e.participantId}`) && (e.place ?? 0) >= 1, actorId]);
  }
  return r;
}

/** Таблица для организатора: с именами участников. */
export async function organizerResults(q: Queryable, championshipId: string) {
  const r = await computeResults(q, championshipId);
  const names = new Map((await q.query<{ id: string; name: string }>(
    'select p.id, u.name from participants p join users u on u.id = p.user_id where p.championship_id = $1', [championshipId])).map((x) => [x.id, x.name]));
  return {
    entries: r.entries.map((e) => ({ ...e, participant: names.get(e.participantId) })),
    grandPrix: r.grandPrix.map((g) => ({ ...g, rows: g.rows.map((x) => ({ ...x, participant: names.get(x.participantId) })) })),
  };
}

/** Публичная таблица: только номера работ, без имён и без ссылок на участников. Доступна после публикации. */
export async function publicResults(q: Queryable, championshipId: string) {
  const stage = (await q.query<{ stage: string }>('select stage from championships where id = $1', [championshipId]))[0]?.stage;
  if (stage !== 'published') throw notFound('Итоги');
  const r = await computeResults(q, championshipId);
  const specialPrizes = await q.query(
    `select e.code, sp.title, u.name as "from" from special_prizes sp join entries e on e.id = sp.entry_id
     left join judges j on j.id = sp.judge_id left join users u on u.id = j.user_id where sp.championship_id = $1 order by sp.created_at`, [championshipId]);
  // Гран-при: без имени — номера призовых работ победителя в направлении
  const grandPrix = r.grandPrix.flatMap((g) => g.rows.filter((x) => x.winner).map((x) => ({
    disciplineId: g.disciplineId, discipline: g.discipline, sum: x.sum,
    codes: r.entries.filter((e) => e.disciplineId === g.disciplineId && e.participantId === x.participantId && (e.place ?? 0) >= 1).map((e) => e.code),
  })));
  return { entries: r.entries.map(({ code, nominationId, division, percent, place }) => ({ code, nominationId, division, percent, place })), specialPrizes, grandPrix };
}
