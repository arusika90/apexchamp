// Устройство чемпионата: направления, номинации, критерии, ракурсы фото, судьи номинаций и этапы.
import { randomUUID } from 'node:crypto';
import type { Db, Queryable } from '../db.ts';
import { badRequest, conflict, notFound } from '../errors.ts';
import { publishSnapshot } from './results.ts';

export type Stage = 'setup' | 'submission' | 'judging' | 'published';
// Куда можно перейти с каждого этапа. Итоги можно снять с публикации, приём — открыть заново.
const NEXT: Record<Stage, Stage[]> = {
  setup: ['submission'],
  submission: ['judging', 'setup'],
  judging: ['published', 'submission'],
  published: ['judging'],
};

export async function audit(q: Queryable, championshipId: string | null, actorId: string, action: string, entity: string, entityId: string, data: object = {}) {
  await q.query(
    'insert into audit_log (id, championship_id, actor_user_id, action, entity, entity_id, data) values ($1, $2, $3, $4, $5, $6, $7)',
    [randomUUID(), championshipId, actorId, action, entity, entityId, JSON.stringify(data)],
  );
}

export async function championship(q: Queryable, championshipId: string) {
  const rows = await q.query<{ id: string; stage: Stage; tie_rule: 'shift' | 'share'; grand_prix_min_contenders: number; name: string }>(
    'select id, name, stage, tie_rule, grand_prix_min_contenders from championships where id = $1', [championshipId]);
  if (!rows[0]) throw notFound('Чемпионат');
  return rows[0];
}

/** Перевод этапа. При публикации итоги фиксируются снимком. */
export async function setStage(db: Db, actorId: string, championshipId: string, stage: Stage) {
  return db.tx(async (q) => {
    const c = await championship(q, championshipId);
    if (!NEXT[c.stage]?.includes(stage)) throw conflict('bad_stage', `С этапа «${c.stage}» нельзя перейти на «${stage}»`);
    if (stage === 'submission' && c.stage === 'setup') {
      const n = await q.query('select 1 from nominations where championship_id = $1 limit 1', [championshipId]);
      if (!n.length) throw conflict('no_nominations', 'Нужна хотя бы одна номинация');
    }
    await q.query('update championships set stage = $2, updated_at = now() where id = $1', [championshipId, stage]);
    if (stage === 'published') await publishSnapshot(q, championshipId, actorId);
    await audit(q, championshipId, actorId, 'stage.changed', 'championship', championshipId, { from: c.stage, to: stage });
    return { id: championshipId, stage };
  });
}

export async function createDiscipline(db: Db, actorId: string, championshipId: string, input: { name: string }) {
  const name = String(input?.name ?? '').trim();
  if (!name) throw badRequest('name_required', 'Укажите название направления');
  const id = randomUUID();
  const sort = (await db.query('select 1 from disciplines where championship_id = $1', [championshipId])).length;
  await db.query('insert into disciplines (id, championship_id, name, sort) values ($1, $2, $3, $4)', [id, championshipId, name, sort]);
  await audit(db, championshipId, actorId, 'discipline.created', 'discipline', id);
  return { id, name };
}

export const listDisciplines = (q: Queryable, championshipId: string) =>
  q.query('select id, name from disciplines where championship_id = $1 order by sort, name', [championshipId]);

export interface NewNomination {
  disciplineId: string; name: string; codePrefix: string;
  penaltyMax?: number; penaltyHint?: string;
  criteria: { group?: string; name: string; hint?: string; maxPoints: number }[];
  angles?: { name: string; hint?: string }[];
  judgeIds?: string[];
}

/** Номинация со своими критериями, ракурсами и судьями. Максимум номинации — сумма максимумов критериев. */
export async function createNomination(db: Db, actorId: string, championshipId: string, input: NewNomination) {
  const name = String(input?.name ?? '').trim();
  const prefix = String(input?.codePrefix ?? '').trim();
  if (!name) throw badRequest('name_required', 'Укажите название номинации');
  if (!prefix) throw badRequest('prefix_required', 'Укажите начало номера работы, например «LM-»');
  if (!Array.isArray(input.criteria) || !input.criteria.length) throw badRequest('criteria_required', 'Нужен хотя бы один критерий');
  for (const c of input.criteria) {
    if (!String(c.name ?? '').trim()) throw badRequest('criterion_name', 'У критерия должно быть название');
    if (!(Number(c.maxPoints) > 0)) throw badRequest('criterion_max', 'Максимум критерия — положительное число');
  }
  return db.tx(async (q) => {
    const own = await q.query('select 1 from disciplines where id = $1 and championship_id = $2', [input.disciplineId, championshipId]);
    if (!own.length) throw badRequest('bad_discipline', 'Направление не из этого чемпионата');
    const id = randomUUID();
    const sort = (await q.query('select 1 from nominations where championship_id = $1', [championshipId])).length;
    await q.query(
      'insert into nominations (id, championship_id, discipline_id, name, code_prefix, penalty_max, penalty_hint, sort) values ($1, $2, $3, $4, $5, $6, $7, $8)',
      [id, championshipId, input.disciplineId, name, prefix, Number(input.penaltyMax ?? 0), input.penaltyHint ?? null, sort],
    );
    for (const [i, c] of input.criteria.entries()) {
      await q.query('insert into criteria (id, nomination_id, group_name, name, hint, max_points, sort) values ($1, $2, $3, $4, $5, $6, $7)',
        [randomUUID(), id, c.group ?? null, c.name.trim(), c.hint ?? null, Number(c.maxPoints), i]);
    }
    for (const [i, a] of (input.angles ?? []).entries()) {
      await q.query('insert into nomination_angles (id, nomination_id, name, hint, sort) values ($1, $2, $3, $4, $5)', [randomUUID(), id, String(a.name).trim(), a.hint ?? null, i]);
    }
    await assignJudges(q, championshipId, id, input.judgeIds ?? []);
    await audit(q, championshipId, actorId, 'nomination.created', 'nomination', id);
    return getNomination(q, championshipId, id);
  });
}

async function assignJudges(q: Queryable, championshipId: string, nominationId: string, judgeIds: string[]) {
  await q.query('delete from nomination_judges where nomination_id = $1', [nominationId]);
  for (const judgeId of new Set(judgeIds)) {
    const own = await q.query('select 1 from judges where id = $1 and championship_id = $2', [judgeId, championshipId]);
    if (!own.length) throw badRequest('bad_judge', 'Судья не из этого чемпионата');
    await q.query('insert into nomination_judges (nomination_id, judge_id) values ($1, $2)', [nominationId, judgeId]);
  }
}

export async function setNominationJudges(db: Db, actorId: string, championshipId: string, nominationId: string, judgeIds: string[]) {
  return db.tx(async (q) => {
    await getNomination(q, championshipId, nominationId);
    await assignJudges(q, championshipId, nominationId, judgeIds ?? []);
    await audit(q, championshipId, actorId, 'nomination.judges', 'nomination', nominationId, { count: (judgeIds ?? []).length });
    return getNomination(q, championshipId, nominationId);
  });
}

export async function getNomination(q: Queryable, championshipId: string, nominationId: string) {
  const rows = await q.query<any>(
    `select id, discipline_id as "disciplineId", name, code_prefix as "codePrefix", penalty_max::float as "penaltyMax", penalty_hint as "penaltyHint"
     from nominations where id = $1 and championship_id = $2`, [nominationId, championshipId]);
  if (!rows[0]) throw notFound('Номинация');
  const criteria = await q.query<any>(
    'select id, group_name as "group", name, hint, max_points::float as "maxPoints" from criteria where nomination_id = $1 order by sort', [nominationId]);
  const angles = await q.query('select id, name, hint from nomination_angles where nomination_id = $1 order by sort', [nominationId]);
  const judges = await q.query<{ judgeId: string }>('select judge_id as "judgeId" from nomination_judges where nomination_id = $1', [nominationId]);
  return { ...rows[0], max: criteria.reduce((a: number, c: any) => a + c.maxPoints, 0), criteria, angles, judgeIds: judges.map((j) => j.judgeId) };
}

/** Открытые сведения о чемпионате: название, этап, направления и номинации с ракурсами. Без людей и оценок. */
export async function publicInfo(q: Queryable, championshipId: string) {
  const rows = await q.query<any>(
    `select id, slug, name, about, contact, stage, submit_until as "submitUntil", judging_until as "judgingUntil", announce_at as "announceAt", theme, locales
     from championships where id = $1`, [championshipId]);
  if (!rows[0]) throw notFound('Чемпионат');
  const all = await listNominations(q, championshipId);
  return {
    ...rows[0], disciplines: await listDisciplines(q, championshipId),
    nominations: all.map((n: any) => ({ id: n.id, disciplineId: n.disciplineId, name: n.name, max: n.max, angles: n.angles })),
  };
}

export async function listNominations(q: Queryable, championshipId: string) {
  const rows = await q.query<{ id: string }>('select id from nominations where championship_id = $1 order by sort', [championshipId]);
  return Promise.all(rows.map((r) => getNomination(q, championshipId, r.id)));
}
