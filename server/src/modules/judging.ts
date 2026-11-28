// Ведомости судей. Судья видит работу только по номеру: ни имени участника, ни чужих оценок.
import { randomUUID } from 'node:crypto';
import type { Db, Queryable } from '../db.ts';
import { badRequest, conflict, forbidden, notFound } from '../errors.ts';
import { audit, championship, getNomination } from './nominations.ts';

async function judgeOf(q: Queryable, userId: string, championshipId: string) {
  const rows = await q.query<{ id: string }>('select id from judges where user_id = $1 and championship_id = $2', [userId, championshipId]);
  if (!rows[0]) throw forbidden();
  return rows[0].id;
}

/** Поданная работа из номинации этого судьи. Всё остальное для судьи не существует. */
async function entryForJudge(q: Queryable, userId: string, entryId: string) {
  const rows = await q.query<any>(
    `select e.id, e.code, e.division, e.championship_id as "championshipId", e.nomination_id as "nominationId", j.id as "judgeId"
     from entries e
     join judges j on j.championship_id = e.championship_id and j.user_id = $2
     join nomination_judges nj on nj.nomination_id = e.nomination_id and nj.judge_id = j.id
     where e.id = $1 and e.status = 'submitted'`, [entryId, userId]);
  if (!rows[0]) throw notFound('Работа');
  return rows[0];
}

async function sheetOf(q: Queryable, entryId: string, judgeId: string) {
  const rows = await q.query<any>('select id, status, penalty::float as penalty, comment from score_sheets where entry_id = $1 and judge_id = $2', [entryId, judgeId]);
  if (!rows[0]) return null;
  const scores = await q.query<{ criterionId: string; points: number }>('select criterion_id as "criterionId", points::float as points from scores where sheet_id = $1', [rows[0].id]);
  return { ...rows[0], scores: Object.fromEntries(scores.map((s) => [s.criterionId, s.points])) };
}

/** Список работ судьи: номер, номинация, категория и состояние своей ведомости. До судейства список пуст. */
export async function listForJudge(q: Queryable, userId: string, championshipId: string) {
  const judgeId = await judgeOf(q, userId, championshipId);
  const c = await championship(q, championshipId);
  if (c.stage !== 'judging' && c.stage !== 'published') return [];
  return q.query(
    `select e.id, e.code, e.division, e.nomination_id as "nominationId", n.name as nomination, coalesce(s.status, 'none') as sheet
     from entries e
     join nominations n on n.id = e.nomination_id
     join nomination_judges nj on nj.nomination_id = e.nomination_id and nj.judge_id = $1
     left join score_sheets s on s.entry_id = e.id and s.judge_id = $1
     where e.championship_id = $2 and e.status = 'submitted' order by n.sort, e.code`, [judgeId, championshipId]);
}

/** Работа для оценки: критерии, фото по ракурсам и своя ведомость. */
export async function getForJudge(q: Queryable, userId: string, entryId: string) {
  const e = await entryForJudge(q, userId, entryId);
  const c = await championship(q, e.championshipId);
  if (c.stage !== 'judging' && c.stage !== 'published') throw notFound('Работа');
  const nomination = await getNomination(q, e.championshipId, e.nominationId);
  const photos = await q.query('select angle_id as "angleId", file_id as "fileId" from entry_photos where entry_id = $1', [e.id]);
  return {
    id: e.id, code: e.code, division: e.division,
    nomination: { id: nomination.id, name: nomination.name, max: nomination.max, penaltyMax: nomination.penaltyMax, penaltyHint: nomination.penaltyHint, criteria: nomination.criteria, angles: nomination.angles },
    photos, sheet: await sheetOf(q, e.id, e.judgeId), editable: c.stage === 'judging',
  };
}

export interface SheetInput { scores?: Record<string, number | null>; penalty?: number; comment?: string }

/** Общая запись ведомости: её вызывает и судья, и организатор (modules/organizer.ts). e — работа вместе с judgeId владельца ведомости. */
export async function writeSheet(q: Queryable, actorId: string, e: any, input: SheetInput, submit: boolean) {
  const c = await championship(q, e.championshipId);
  if (c.stage !== 'judging') throw conflict('judging_closed', 'Менять оценки можно только во время судейства');
  const nomination = await getNomination(q, e.championshipId, e.nominationId);
  let sheet = await sheetOf(q, e.id, e.judgeId);
  if (sheet?.status === 'recused') throw conflict('recused', 'Вы взяли отвод от этой работы');
  if (!sheet) {
    const id = randomUUID();
    await q.query('insert into score_sheets (id, entry_id, judge_id) values ($1, $2, $3)', [id, e.id, e.judgeId]);
    sheet = { id, status: 'draft', penalty: 0, comment: null, scores: {} };
  }
  const wasSubmitted = sheet.status === 'submitted';
  const log = (criterionId: string | null, field: string, from: unknown, to: unknown) => q.query(
    'insert into score_changes (id, sheet_id, criterion_id, field, old_value, new_value, changed_by) values ($1, $2, $3, $4, $5, $6, $7)',
    [randomUUID(), sheet.id, criterionId, field, from == null ? null : String(from), to == null ? null : String(to), actorId]);

  for (const [criterionId, raw] of Object.entries(input.scores ?? {})) {
    const criterion = nomination.criteria.find((x: any) => x.id === criterionId);
    if (!criterion) throw badRequest('bad_criterion', 'Критерий не из этой номинации');
    const before = sheet.scores[criterionId] ?? null;
    if (raw == null) {
      await q.query('delete from scores where sheet_id = $1 and criterion_id = $2', [sheet.id, criterionId]);
      delete sheet.scores[criterionId];
    } else {
      const points = Number(raw);
      if (!Number.isFinite(points) || points < 0 || points > criterion.maxPoints) throw badRequest('bad_points', `«${criterion.name}»: балл от 0 до ${criterion.maxPoints}`);
      await q.query(
        `insert into scores (sheet_id, criterion_id, points) values ($1, $2, $3)
         on conflict (sheet_id, criterion_id) do update set points = excluded.points`, [sheet.id, criterionId, points]);
      sheet.scores[criterionId] = points;
    }
    // правки уже отправленной ведомости пишутся в журнал
    if (wasSubmitted && before !== (sheet.scores[criterionId] ?? null)) await log(criterionId, 'points', before, sheet.scores[criterionId] ?? null);
  }
  if (input.penalty != null) {
    const penalty = Number(input.penalty);
    if (!Number.isFinite(penalty) || penalty < 0 || penalty > nomination.penaltyMax) throw badRequest('bad_penalty', `Штраф от 0 до ${nomination.penaltyMax}`);
    if (wasSubmitted && penalty !== sheet.penalty) await log(null, 'penalty', sheet.penalty, penalty);
    sheet.penalty = penalty;
  }
  if (input.comment != null) {
    const comment = String(input.comment).trim();
    if (wasSubmitted && comment !== (sheet.comment ?? '')) await log(null, 'comment', sheet.comment, comment);
    sheet.comment = comment;
  }
  const complete = nomination.criteria.every((x: any) => sheet.scores[x.id] != null) && !!sheet.comment;
  if ((submit || wasSubmitted) && !complete) throw conflict('sheet_incomplete', 'Заполните все критерии и комментарий');
  const status = submit || wasSubmitted ? 'submitted' : 'draft';
  await q.query(
    `update score_sheets set penalty = $2, comment = $3, status = $4, updated_at = now(),
       submitted_at = case when $4 = 'submitted' then coalesce(submitted_at, now()) else null end where id = $1`,
    [sheet.id, sheet.penalty, sheet.comment, status]);
  if (submit && !wasSubmitted) await audit(q, e.championshipId, actorId, 'sheet.submitted', 'score_sheet', sheet.id, { code: e.code });
  return { ...sheet, status };
}

/** Сохранить черновик или правку своей ведомости. Отправленная ведомость остаётся отправленной. */
export const saveSheet = (db: Db, userId: string, entryId: string, input: SheetInput) =>
  db.tx(async (q) => writeSheet(q, userId, await entryForJudge(q, userId, entryId), input ?? {}, false));

/** Отправить оценку: все критерии и комментарий обязательны. */
export const submitSheet = (db: Db, userId: string, entryId: string, input: SheetInput = {}) =>
  db.tx(async (q) => writeSheet(q, userId, await entryForJudge(q, userId, entryId), input ?? {}, true));

/** Отвод: судья не оценивает работу (например, это работа его ученицы). on = false возвращает работу. */
export async function recuse(db: Db, userId: string, entryId: string, on: boolean) {
  return db.tx(async (q) => {
    const e = await entryForJudge(q, userId, entryId);
    const c = await championship(q, e.championshipId);
    if (c.stage !== 'judging') throw conflict('judging_closed', 'Отвод можно взять только во время судейства');
    const sheet = await sheetOf(q, e.id, e.judgeId);
    if (on) {
      if (sheet) await q.query(`update score_sheets set status = 'recused', submitted_at = null, updated_at = now() where id = $1`, [sheet.id]);
      else await q.query(`insert into score_sheets (id, entry_id, judge_id, status) values ($1, $2, $3, 'recused')`, [randomUUID(), e.id, e.judgeId]);
    } else if (sheet?.status === 'recused') {
      await q.query(`update score_sheets set status = 'draft', updated_at = now() where id = $1`, [sheet.id]);
    }
    await audit(q, e.championshipId, userId, on ? 'sheet.recused' : 'sheet.unrecused', 'entry', e.id, { code: e.code });
    return { entryId: e.id, recused: on };
  });
}
