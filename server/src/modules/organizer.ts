// Действия организатора над работами и оценками: просмотр ведомостей, правка оценки, место вручную, спец-призы, оплата.
import { randomUUID } from 'node:crypto';
import type { Db, Queryable } from '../db.ts';
import { badRequest, conflict, notFound } from '../errors.ts';
import { audit, championship } from './nominations.ts';
import { writeSheet, type SheetInput } from './judging.ts';

/** Все работы чемпионата, включая черновики: кто подал, в какую номинацию, сколько фото. */
export const listEntries = (q: Queryable, championshipId: string) => q.query(
  `select e.id, e.code, e.status, e.division, e.nomination_id as "nominationId", n.name as nomination,
          p.id as "participantId", u.name as participant, (p.paid_at is not null or p.free_entry) as paid,
          (select count(*)::int from entry_photos ph where ph.entry_id = e.id) as photos
   from entries e join nominations n on n.id = e.nomination_id
   join participants p on p.id = e.participant_id join users u on u.id = p.user_id
   where e.championship_id = $1 order by n.sort, e.code`, [championshipId]);

/** Работа глазами организатора: участник, все ведомости с именами судей и история правок. */
export async function getEntry(q: Queryable, championshipId: string, entryId: string) {
  const rows = await q.query<any>(
    `select e.id, e.code, e.status, e.division, e.nomination_id as "nominationId", e.manual_place as "manualPlace",
            u.name as participant, p.instagram, p.country
     from entries e join participants p on p.id = e.participant_id join users u on u.id = p.user_id
     where e.id = $1 and e.championship_id = $2`, [entryId, championshipId]);
  if (!rows[0]) throw notFound('Работа');
  const sheets = await q.query<any>(
    `select s.id, s.status, s.penalty::float as penalty, s.comment, s.submitted_at as "submittedAt", j.id as "judgeId", u.name as judge
     from score_sheets s join judges j on j.id = s.judge_id join users u on u.id = j.user_id
     where s.entry_id = $1 order by u.name`, [entryId]);
  for (const s of sheets) {
    const scores = await q.query<{ criterionId: string; points: number }>('select criterion_id as "criterionId", points::float as points from scores where sheet_id = $1', [s.id]);
    s.scores = Object.fromEntries(scores.map((x) => [x.criterionId, x.points]));
    s.changes = await q.query(
      `select c.field, c.criterion_id as "criterionId", c.old_value as "from", c.new_value as "to", c.changed_at as "at", u.name as "by"
       from score_changes c join users u on u.id = c.changed_by where c.sheet_id = $1 order by c.changed_at`, [s.id]);
  }
  const photos = await q.query('select angle_id as "angleId", file_id as "fileId" from entry_photos where entry_id = $1', [entryId]);
  return { ...rows[0], sheets, photos };
}

/**
 * Организатор исправляет отправленную ведомость судьи. Каждая правка пишется в журнал с именем того, кто правил;
 * судья и участник видят уже исправленную оценку.
 */
export async function editSheet(db: Db, actorId: string, championshipId: string, sheetId: string, input: SheetInput) {
  return db.tx(async (q) => {
    const rows = await q.query<any>(
      `select s.id, s.status, s.judge_id as "judgeId", e.id as "entryId", e.code, e.nomination_id as "nominationId", e.championship_id as "championshipId"
       from score_sheets s join entries e on e.id = s.entry_id where s.id = $1 and e.championship_id = $2`, [sheetId, championshipId]);
    if (!rows[0]) throw notFound('Ведомость');
    if (rows[0].status !== 'submitted') throw conflict('sheet_not_submitted', 'Править можно только отправленную ведомость');
    const e = { id: rows[0].entryId, code: rows[0].code, nominationId: rows[0].nominationId, championshipId, judgeId: rows[0].judgeId };
    const sheet = await writeSheet(q, actorId, e, input ?? {}, false);
    await audit(q, championshipId, actorId, 'sheet.edited_by_organizer', 'score_sheet', sheetId, { code: e.code });
    return sheet;
  });
}

/** Место, назначенное оргкомитетом: 1–3, 0 — «без места», null — вернуть расчёт по правилу. */
export async function setManualPlace(db: Db, actorId: string, championshipId: string, entryId: string, place: number | null) {
  if (place !== null && ![0, 1, 2, 3].includes(place)) throw badRequest('bad_place', 'Место: 1, 2, 3, 0 («без места») или пусто');
  return db.tx(async (q) => {
    const c = await championship(q, championshipId);
    if (c.stage === 'published') throw conflict('published', 'Итоги опубликованы. Сначала снимите их с публикации');
    const rows = await q.query('update entries set manual_place = $3, manual_place_by = $4 where id = $1 and championship_id = $2 returning id',
      [entryId, championshipId, place, place === null ? null : actorId]);
    if (!rows.length) throw notFound('Работа');
    await audit(q, championshipId, actorId, 'entry.manual_place', 'entry', entryId, { place });
    return { id: entryId, manualPlace: place };
  });
}

/** Спец-приз: судья (или организатор, если judgeId не указан) отмечает работу. */
export async function addSpecialPrize(db: Db, actorId: string, championshipId: string, input: { entryId: string; judgeId?: string | null; title?: string }) {
  return db.tx(async (q) => {
    const entry = await q.query('select 1 from entries where id = $1 and championship_id = $2', [input?.entryId, championshipId]);
    if (!entry.length) throw badRequest('bad_entry', 'Работа не из этого чемпионата');
    if (input.judgeId) {
      const judge = await q.query('select 1 from judges where id = $1 and championship_id = $2', [input.judgeId, championshipId]);
      if (!judge.length) throw badRequest('bad_judge', 'Судья не из этого чемпионата');
    }
    const id = randomUUID();
    await q.query('insert into special_prizes (id, championship_id, entry_id, judge_id, title) values ($1, $2, $3, $4, $5)',
      [id, championshipId, input.entryId, input.judgeId ?? null, input.title?.trim() || null]);
    await audit(q, championshipId, actorId, 'special_prize.added', 'special_prize', id);
    return { id };
  });
}

export async function removeSpecialPrize(db: Db, actorId: string, championshipId: string, prizeId: string) {
  const rows = await db.query('delete from special_prizes where id = $1 and championship_id = $2 returning id', [prizeId, championshipId]);
  if (!rows.length) throw notFound('Спец-приз');
  await audit(db, championshipId, actorId, 'special_prize.removed', 'special_prize', prizeId);
  return { ok: true };
}

/** Спец-призы: номер работы, от кого и за что. Имени участника здесь нет — список годится и для публичной страницы. */
export const listSpecialPrizes = (q: Queryable, championshipId: string) => q.query(
  `select sp.id, e.code, sp.title, u.name as "from"
   from special_prizes sp join entries e on e.id = sp.entry_id
   left join judges j on j.id = sp.judge_id left join users u on u.id = j.user_id
   where sp.championship_id = $1 order by sp.created_at`, [championshipId]);

/** Отметить или снять оплату участника. */
export async function setPaid(db: Db, actorId: string, championshipId: string, participantId: string, paid: boolean) {
  const rows = await db.query('update participants set paid_at = $3 where id = $1 and championship_id = $2 returning id',
    [participantId, championshipId, paid ? new Date() : null]);
  if (!rows.length) throw notFound('Участник');
  await audit(db, championshipId, actorId, paid ? 'participant.paid' : 'participant.unpaid', 'participant', participantId);
  return { id: participantId, paid };
}

/** Ход судейства: сколько работ у каждого судьи и сколько из них он уже оценил. Видно, кого поторопить. */
export const judgingProgress = (q: Queryable, championshipId: string) => q.query(
  `select j.id, u.name,
          count(e.id)::int as assigned,
          count(*) filter (where s.status = 'submitted')::int as submitted,
          count(*) filter (where s.status = 'draft')::int as drafts,
          count(*) filter (where s.status = 'recused')::int as recused
   from judges j join users u on u.id = j.user_id
   left join nomination_judges nj on nj.judge_id = j.id
   left join entries e on e.nomination_id = nj.nomination_id and e.status = 'submitted'
   left join score_sheets s on s.entry_id = e.id and s.judge_id = j.id
   where j.championship_id = $1 group by j.id, u.name order by u.name`, [championshipId]);
