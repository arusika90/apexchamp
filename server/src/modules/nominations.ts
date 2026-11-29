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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Открытые страницы принимают и номер чемпионата, и его адрес (lash-cup-2027). Возвращает номер. */
export async function championshipId(q: Queryable, idOrSlug: string): Promise<string> {
  const rows = UUID.test(idOrSlug)
    ? await q.query<{ id: string }>('select id from championships where id = $1', [idOrSlug])
    : await q.query<{ id: string }>('select id from championships where slug = $1', [String(idOrSlug).toLowerCase()]);
  if (!rows[0]) throw notFound('Чемпионат');
  return rows[0].id;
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
  const sort = (await db.query<{ next: number }>('select coalesce(max(sort), -1) + 1 as next from disciplines where championship_id = $1', [championshipId]))[0].next;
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

function checkNomination(input: NewNomination) {
  const name = String(input?.name ?? '').trim();
  const prefix = String(input?.codePrefix ?? '').trim();
  if (!name) throw badRequest('name_required', 'Укажите название номинации');
  if (!prefix) throw badRequest('prefix_required', 'Укажите начало номера работы, например «LM-»');
  if (!(Number(input.penaltyMax ?? 0) >= 0)) throw badRequest('penalty_max', 'Максимум штрафа — число от нуля');
  if (!Array.isArray(input.criteria) || !input.criteria.length) throw badRequest('criteria_required', 'Нужен хотя бы один критерий');
  for (const c of input.criteria) {
    if (!String(c.name ?? '').trim()) throw badRequest('criterion_name', 'У критерия должно быть название');
    if (!(Number(c.maxPoints) > 0)) throw badRequest('criterion_max', 'Максимум критерия — положительное число');
  }
  for (const a of input.angles ?? []) {
    if (!String(a.name ?? '').trim()) throw badRequest('angle_name', 'У ракурса должно быть название');
  }
  return { name, prefix };
}

const text = (v: string | undefined | null) => String(v ?? '').trim() || null;

async function writeParts(q: Queryable, nominationId: string, input: NewNomination) {
  for (const [i, c] of input.criteria.entries()) {
    await q.query('insert into criteria (id, nomination_id, group_name, name, hint, max_points, sort) values ($1, $2, $3, $4, $5, $6, $7)',
      [randomUUID(), nominationId, text(c.group), c.name.trim(), text(c.hint), Number(c.maxPoints), i]);
  }
  for (const [i, a] of (input.angles ?? []).entries()) {
    await q.query('insert into nomination_angles (id, nomination_id, name, hint, sort) values ($1, $2, $3, $4, $5)', [randomUUID(), nominationId, String(a.name).trim(), text(a.hint), i]);
  }
}

async function ownDiscipline(q: Queryable, championshipId: string, disciplineId: string) {
  const own = await q.query('select 1 from disciplines where id = $1 and championship_id = $2', [disciplineId, championshipId]);
  if (!own.length) throw badRequest('bad_discipline', 'Направление не из этого чемпионата');
}

/** Номинация со своими критериями, ракурсами и судьями. Максимум номинации — сумма максимумов критериев. */
export async function createNomination(db: Db, actorId: string, championshipId: string, input: NewNomination) {
  const { name, prefix } = checkNomination(input);
  return db.tx(async (q) => {
    await ownDiscipline(q, championshipId, input.disciplineId);
    const id = randomUUID();
    const sort = (await q.query<{ next: number }>('select coalesce(max(sort), -1) + 1 as next from nominations where championship_id = $1', [championshipId]))[0].next;
    await q.query(
      'insert into nominations (id, championship_id, discipline_id, name, code_prefix, penalty_max, penalty_hint, sort) values ($1, $2, $3, $4, $5, $6, $7, $8)',
      [id, championshipId, input.disciplineId, name, prefix, Number(input.penaltyMax ?? 0), text(input.penaltyHint), sort],
    );
    await writeParts(q, id, input);
    await assignJudges(q, championshipId, id, input.judgeIds ?? []);
    await audit(q, championshipId, actorId, 'nomination.created', 'nomination', id);
    return getNomination(q, championshipId, id);
  });
}

const hasEntries = async (q: Queryable, nominationId: string) => (await q.query('select 1 from entries where nomination_id = $1 limit 1', [nominationId])).length > 0;
const IN_USE = 'В номинации уже есть работы: критерии, ракурсы и номер менять нельзя. Удалите работы или заведите новую номинацию.';

/** Правка номинации целиком. Пока в ней нет работ: иначе оценки и фото потеряли бы свои критерии и ракурсы. */
export async function updateNomination(db: Db, actorId: string, championshipId: string, nominationId: string, input: NewNomination) {
  const { name, prefix } = checkNomination(input);
  return db.tx(async (q) => {
    await getNomination(q, championshipId, nominationId);
    if (await hasEntries(q, nominationId)) throw conflict('nomination_in_use', IN_USE);
    await ownDiscipline(q, championshipId, input.disciplineId);
    await q.query('update nominations set discipline_id = $2, name = $3, code_prefix = $4, penalty_max = $5, penalty_hint = $6 where id = $1',
      [nominationId, input.disciplineId, name, prefix, Number(input.penaltyMax ?? 0), text(input.penaltyHint)]);
    await q.query('delete from criteria where nomination_id = $1', [nominationId]);
    await q.query('delete from nomination_angles where nomination_id = $1', [nominationId]);
    await writeParts(q, nominationId, input);
    if (input.judgeIds) await assignJudges(q, championshipId, nominationId, input.judgeIds);
    await audit(q, championshipId, actorId, 'nomination.updated', 'nomination', nominationId);
    return getNomination(q, championshipId, nominationId);
  });
}

export async function deleteNomination(db: Db, actorId: string, championshipId: string, nominationId: string) {
  return db.tx(async (q) => {
    const n = await getNomination(q, championshipId, nominationId);
    if (await hasEntries(q, nominationId)) throw conflict('nomination_in_use', 'В номинации уже есть работы, удалить её нельзя.');
    await q.query('delete from nominations where id = $1', [nominationId]);
    await audit(q, championshipId, actorId, 'nomination.deleted', 'nomination', nominationId, { name: n.name });
    return { ok: true };
  });
}

export async function deleteDiscipline(db: Db, actorId: string, championshipId: string, disciplineId: string) {
  return db.tx(async (q) => {
    await ownDiscipline(q, championshipId, disciplineId);
    if ((await q.query('select 1 from nominations where discipline_id = $1 limit 1', [disciplineId])).length) {
      throw conflict('discipline_in_use', 'В направлении есть номинации: сначала удалите или перенесите их.');
    }
    await q.query('delete from disciplines where id = $1', [disciplineId]);
    await audit(q, championshipId, actorId, 'discipline.deleted', 'discipline', disciplineId);
    return { ok: true };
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
    `select id, slug, name, about, contact, stage, submit_until as "submitUntil", judging_until as "judgingUntil", announce_at as "announceAt", theme, locales,
            self_registration as "selfRegistration"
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

// ---------- настройки чемпионата ----------

const DIVISIONS = ['junior', 'master', 'expert'] as const;
type Thresholds = Record<(typeof DIVISIONS)[number], number[]>;
export interface SettingsPatch {
  name?: string; about?: string | null; contact?: string | null;
  submitUntil?: string | null; judgingUntil?: string | null; announceAt?: string | null;
  tieRule?: 'shift' | 'share'; grandPrixMinContenders?: number; thresholds?: Partial<Thresholds>; selfRegistration?: boolean;
}

/** Настройки, которые видит и меняет организатор: описание, даты, правила мест и пороги по категориям. */
export async function getSettings(q: Queryable, championshipId: string) {
  const rows = await q.query<any>(
    `select id, slug, name, about, contact, stage, plan, access_status as "accessStatus", to_char(access_until, 'YYYY-MM-DD') as "accessUntil",
            submit_until as "submitUntil", judging_until as "judgingUntil", announce_at as "announceAt",
            tie_rule as "tieRule", grand_prix_min_contenders as "grandPrixMinContenders", self_registration as "selfRegistration"
     from championships where id = $1`, [championshipId]);
  if (!rows[0]) throw notFound('Чемпионат');
  const th = await q.query<{ division: (typeof DIVISIONS)[number]; min: number }>(
    'select division, min_percent::float as min from division_thresholds where championship_id = $1 order by division, place', [championshipId]);
  const thresholds = Object.fromEntries(DIVISIONS.map((d) => [d, th.filter((x) => x.division === d).map((x) => x.min)])) as Thresholds;
  return { ...rows[0], thresholds };
}

const dateOrNull = (v: string | null | undefined, what: string) => {
  if (v == null || v === '') return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw badRequest('bad_date', `${what}: дата указана неверно`);
  return d.toISOString();
};

export async function updateSettings(db: Db, actorId: string, championshipId: string, input: SettingsPatch) {
  if (input.name !== undefined && !String(input.name).trim()) throw badRequest('name_required', 'Укажите название чемпионата');
  if (input.tieRule !== undefined && !['shift', 'share'].includes(input.tieRule)) throw badRequest('bad_tie_rule', 'Правило мест: shift или share');
  if (input.grandPrixMinContenders !== undefined && !(Number.isInteger(input.grandPrixMinContenders) && input.grandPrixMinContenders >= 1)) {
    throw badRequest('bad_gp', 'Минимум претендентов на Гран-при — целое число от 1');
  }
  for (const d of DIVISIONS) {
    const v = input.thresholds?.[d];
    if (v === undefined) continue;
    if (!Array.isArray(v) || v.length !== 3 || v.some((x) => !(Number(x) >= 0 && Number(x) <= 100))) throw badRequest('bad_thresholds', 'Пороги: три числа от 0 до 100');
    if (!(v[0] >= v[1] && v[1] >= v[2])) throw badRequest('bad_thresholds', 'Порог первого места не может быть ниже второго, второго — ниже третьего');
  }
  return db.tx(async (q) => {
    const c = await championship(q, championshipId);
    const rules = input.tieRule !== undefined || input.grandPrixMinContenders !== undefined || input.thresholds !== undefined;
    if (rules && c.stage === 'published') throw conflict('published', 'Итоги опубликованы: правила мест менять нельзя. Сначала снимите итоги с публикации.');
    const set: string[] = [];
    const params: unknown[] = [championshipId];
    const put = (column: string, value: unknown) => { params.push(value); set.push(`${column} = $${params.length}`); };
    if (input.name !== undefined) put('name', input.name.trim());
    if (input.about !== undefined) put('about', text(input.about));
    if (input.contact !== undefined) put('contact', text(input.contact));
    if (input.submitUntil !== undefined) put('submit_until', dateOrNull(input.submitUntil, 'Приём работ до'));
    if (input.judgingUntil !== undefined) put('judging_until', dateOrNull(input.judgingUntil, 'Судейство до'));
    if (input.announceAt !== undefined) put('announce_at', dateOrNull(input.announceAt, 'Оглашение'));
    if (input.selfRegistration !== undefined) put('self_registration', !!input.selfRegistration);
    if (input.tieRule !== undefined) put('tie_rule', input.tieRule);
    if (input.grandPrixMinContenders !== undefined) put('grand_prix_min_contenders', input.grandPrixMinContenders);
    if (set.length) await q.query(`update championships set ${set.join(', ')}, updated_at = now() where id = $1`, params);
    for (const d of DIVISIONS) {
      for (const [i, min] of (input.thresholds?.[d] ?? []).entries()) {
        await q.query('update division_thresholds set min_percent = $4 where championship_id = $1 and division = $2 and place = $3', [championshipId, d, i + 1, Number(min)]);
      }
    }
    await audit(q, championshipId, actorId, 'settings.updated', 'championship', championshipId, { fields: Object.keys(input) });
    return getSettings(q, championshipId);
  });
}
