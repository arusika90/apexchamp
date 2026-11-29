// Люди чемпионата: организаторы, судьи, участники. Сценарии «завести» и «показать список».
import { randomUUID } from 'node:crypto';
import type { Db, Queryable } from '../db.ts';
import { badRequest, conflict, notFound } from '../errors.ts';
import { DEFAULT_THRESHOLDS, type Division } from '../domain/scoring.ts';
import { upsertUser } from './auth.ts';
import { audit } from './nominations.ts';

const DIVISIONS: Division[] = ['junior', 'master', 'expert'];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface NewChampionship { name: string; slug: string; plan?: 'trial' | 'judging' | 'full'; organizer: { name: string; email: string } }

/** Владелец платформы создаёт чемпионат и приглашает организатора. Пороги мест ставятся по умолчанию. */
export async function createChampionship(db: Db, actorId: string, input: NewChampionship) {
  const name = String(input.name ?? '').trim();
  const slug = String(input.slug ?? '').trim().toLowerCase();
  if (!name) throw badRequest('name_required', 'Укажите название чемпионата');
  if (!SLUG.test(slug)) throw badRequest('bad_slug', 'Адрес: только латинские буквы, цифры и дефис');
  return db.tx(async (q) => {
    if ((await q.query('select 1 from championships where slug = $1', [slug])).length) throw conflict('slug_taken', 'Такой адрес уже занят');
    const id = randomUUID();
    const plan = input.plan ?? 'trial';
    await q.query(
      'insert into championships (id, slug, name, plan, access_status) values ($1, $2, $3, $4, $5)',
      [id, slug, name, plan, plan === 'trial' ? 'trial' : 'draft'],
    );
    for (const division of DIVISIONS) {
      for (const [i, min] of DEFAULT_THRESHOLDS[division].entries()) {
        await q.query('insert into division_thresholds (championship_id, division, place, min_percent) values ($1, $2, $3, $4)', [id, division, i + 1, min]);
      }
    }
    const user = await upsertUser(q, input.organizer);
    const organizerId = randomUUID();
    await q.query('insert into organizers (id, championship_id, user_id) values ($1, $2, $3)', [organizerId, id, user.id]);
    await audit(q, id, actorId, 'championship.created', 'championship', id, { slug, plan });
    return { id, slug, name, plan, organizer: { id: organizerId, userId: user.id, email: user.email, name: user.name } };
  });
}

async function championshipExists(q: Queryable, championshipId: string) {
  if (!(await q.query('select 1 from championships where id = $1', [championshipId])).length) throw notFound('Чемпионат');
}

export interface NewJudge { name: string; email: string; country?: string; nominationIds?: string[] }

/** Организатор заводит судью и назначает ему номинации. Судья увидит только их работы, без имён участников. */
export async function addJudge(db: Db, actorId: string, championshipId: string, input: NewJudge) {
  return db.tx(async (q) => {
    await championshipExists(q, championshipId);
    const user = await upsertUser(q, input);
    if ((await q.query('select 1 from judges where championship_id = $1 and user_id = $2', [championshipId, user.id])).length) {
      throw conflict('already_judge', 'Этот человек уже судья чемпионата');
    }
    const id = randomUUID();
    await q.query('insert into judges (id, championship_id, user_id, country) values ($1, $2, $3, $4)', [id, championshipId, user.id, input.country?.trim() || null]);
    for (const nominationId of input.nominationIds ?? []) {
      const own = await q.query('select 1 from nominations where id = $1 and championship_id = $2', [nominationId, championshipId]);
      if (!own.length) throw badRequest('bad_nomination', 'Номинация не из этого чемпионата');
      await q.query('insert into nomination_judges (nomination_id, judge_id) values ($1, $2)', [nominationId, id]);
    }
    await audit(q, championshipId, actorId, 'judge.added', 'judge', id);
    return { id, userId: user.id, name: user.name, email: user.email, country: input.country?.trim() || null };
  });
}

export interface NewParticipant { name: string; email: string; instagram?: string; country?: string; division?: Division; freeEntry?: boolean }

/** Организатор заводит участника. Работы участник подаёт сам после входа. */
export async function addParticipant(db: Db, actorId: string, championshipId: string, input: NewParticipant) {
  if (input.division && !DIVISIONS.includes(input.division)) throw badRequest('bad_division', 'Категория: junior, master или expert');
  return db.tx(async (q) => {
    await championshipExists(q, championshipId);
    const user = await upsertUser(q, input);
    if ((await q.query('select 1 from participants where championship_id = $1 and user_id = $2', [championshipId, user.id])).length) {
      throw conflict('already_participant', 'Этот человек уже участник чемпионата');
    }
    const id = randomUUID();
    await q.query(
      'insert into participants (id, championship_id, user_id, instagram, country, division, free_entry) values ($1, $2, $3, $4, $5, $6, $7)',
      [id, championshipId, user.id, input.instagram?.trim() || null, input.country?.trim() || null, input.division ?? null, !!input.freeEntry],
    );
    await audit(q, championshipId, actorId, 'participant.added', 'participant', id);
    return { id, userId: user.id, name: user.name, email: user.email, division: input.division ?? null, freeEntry: !!input.freeEntry };
  });
}

const INVITE = `case when x.confirmed_at is not null then 'confirmed' else 'pending' end as invite`;

export const listOrganizers = (q: Queryable, championshipId: string) => q.query(
  `select x.id, u.name, u.email, ${INVITE} from organizers x join users u on u.id = x.user_id where x.championship_id = $1 order by u.name`, [championshipId]);

export const listJudges = (q: Queryable, championshipId: string) => q.query(
  `select x.id, u.name, u.email, x.country, ${INVITE},
          (select count(*)::int from nomination_judges nj where nj.judge_id = x.id) as nominations
   from judges x join users u on u.id = x.user_id where x.championship_id = $1 order by u.name`, [championshipId]);

export const listParticipants = (q: Queryable, championshipId: string) => q.query(
  `select x.id, u.name, u.email, x.instagram, x.country, x.division, x.free_entry as "freeEntry",
          (x.paid_at is not null) as paid, ${INVITE},
          (select count(*)::int from entries e where e.participant_id = x.id) as entries
   from participants x join users u on u.id = x.user_id where x.championship_id = $1 order by u.name`, [championshipId]);

/** Чемпионаты, в которых у человека есть роль: с этого начинается его кабинет. */
export const myChampionships = (q: Queryable, userId: string) => q.query(
  `select c.id, c.slug, c.name, c.stage, r.role from championships c join (
     select championship_id, 'organizer' as role from organizers where user_id = $1
     union all select championship_id, 'judge' from judges where user_id = $1
     union all select championship_id, 'participant' from participants where user_id = $1
   ) r on r.championship_id = c.id order by c.created_at desc`, [userId]);

// ---------- владелец платформы ----------

const PLANS = ['trial', 'judging', 'full'];
const ACCESS = ['draft', 'trial', 'active', 'paused', 'expired'];

/** Все чемпионаты платформы: тариф, доступ, организаторы и сколько в них людей и работ. Без имён участников и оценок. */
export const listAllChampionships = (q: Queryable) => q.query(
  `select c.id, c.slug, c.name, c.stage, c.plan, c.access_status as "accessStatus",
          to_char(c.access_until, 'YYYY-MM-DD') as "accessUntil", c.created_at as "createdAt",
          (select count(*)::int from judges x where x.championship_id = c.id) as judges,
          (select count(*)::int from participants x where x.championship_id = c.id) as participants,
          (select count(*)::int from entries x where x.championship_id = c.id and x.status = 'submitted') as entries,
          coalesce((select json_agg(json_build_object('id', x.id, 'name', u.name, 'email', u.email, 'invite',
                      case when x.confirmed_at is not null then 'confirmed' else 'pending' end) order by u.name)
                    from organizers x join users u on u.id = x.user_id where x.championship_id = c.id), '[]'::json) as organizers
   from championships c order by c.created_at desc`);

export interface AccessPatch { name?: string; plan?: string; accessStatus?: string; accessUntil?: string | null }

/** Владелец платформы меняет тариф и доступ: открыл после оплаты, приостановил, продлил. */
export async function updateChampionshipAccess(db: Db, actorId: string, championshipId: string, input: AccessPatch) {
  if (input.plan !== undefined && !PLANS.includes(input.plan)) throw badRequest('bad_plan', 'Тариф: trial, judging или full');
  if (input.accessStatus !== undefined && !ACCESS.includes(input.accessStatus)) throw badRequest('bad_access', 'Неизвестное состояние доступа');
  if (input.accessUntil != null && input.accessUntil !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(input.accessUntil)) throw badRequest('bad_date', 'Дата: ГГГГ-ММ-ДД');
  if (input.name !== undefined && !String(input.name).trim()) throw badRequest('name_required', 'Укажите название чемпионата');
  return db.tx(async (q) => {
    await championshipExists(q, championshipId);
    await q.query(
      `update championships set name = coalesce($2, name), plan = coalesce($3, plan), access_status = coalesce($4, access_status),
              access_until = case when $5::boolean then $6::date else access_until end, updated_at = now() where id = $1`,
      [championshipId, input.name?.trim() ?? null, input.plan ?? null, input.accessStatus ?? null, input.accessUntil !== undefined, input.accessUntil || null],
    );
    await audit(q, championshipId, actorId, 'championship.access', 'championship', championshipId, { ...input });
    return (await listAllChampionships(q)).find((c: any) => c.id === championshipId);
  });
}

/** Ещё один организатор чемпионата. Добавляет владелец платформы или действующий организатор. */
export async function addOrganizer(db: Db, actorId: string, championshipId: string, input: { name: string; email: string }) {
  return db.tx(async (q) => {
    await championshipExists(q, championshipId);
    const user = await upsertUser(q, input);
    if ((await q.query('select 1 from organizers where championship_id = $1 and user_id = $2', [championshipId, user.id])).length) {
      throw conflict('already_organizer', 'Этот человек уже организатор чемпионата');
    }
    const id = randomUUID();
    await q.query('insert into organizers (id, championship_id, user_id) values ($1, $2, $3)', [id, championshipId, user.id]);
    await audit(q, championshipId, actorId, 'organizer.added', 'organizer', id);
    return { id, userId: user.id, name: user.name, email: user.email };
  });
}

const ROLE_TABLE = { organizer: 'organizers', judge: 'judges', participant: 'participants' } as const;
export type InviteRole = keyof typeof ROLE_TABLE;

/** Кому отправить приглашение повторно. Считает повторные отправки. */
export async function inviteTarget(q: Queryable, championshipId: string, role: InviteRole, personId: string) {
  const rows = await q.query<{ userId: string; email: string; name: string }>(
    `update ${ROLE_TABLE[role]} x set invite_resent = invite_resent + 1, invited_at = now() from users u
     where u.id = x.user_id and x.id = $1 and x.championship_id = $2 returning u.id as "userId", u.email, u.name`, [personId, championshipId]);
  if (!rows[0]) throw notFound('Человек');
  return rows[0];
}

export interface Registration { name: string; email: string; division: Division; country?: string; instagram?: string; consent: boolean }

/**
 * Участник регистрируется сам по открытой ссылке. Нужно согласие на обработку данных — без него заявку не принимаем.
 * Если человек уже участник, ничего не меняем и просто возвращаем его: снаружи ответ одинаковый, письмо со ссылкой уйдёт заново.
 */
export async function registerParticipant(db: Db, championshipId: string, input: Registration) {
  if (!input?.consent) throw badRequest('consent_required', 'Нужно согласие на обработку персональных данных');
  if (!DIVISIONS.includes(input.division)) throw badRequest('bad_division', 'Выберите категорию');
  return db.tx(async (q) => {
    const c = (await q.query<{ stage: string; open: boolean }>('select stage, self_registration as open from championships where id = $1', [championshipId]))[0];
    if (!c) throw notFound('Чемпионат');
    if (!c.open || c.stage !== 'submission') throw conflict('registration_closed', 'Регистрация сейчас закрыта');
    const user = await upsertUser(q, input);
    const existing = await q.query<{ id: string }>('select id from participants where championship_id = $1 and user_id = $2', [championshipId, user.id]);
    if (existing[0]) return { id: existing[0].id, userId: user.id, name: user.name, email: user.email };
    const id = randomUUID();
    await q.query(
      'insert into participants (id, championship_id, user_id, instagram, country, division, consent_at) values ($1, $2, $3, $4, $5, $6, now())',
      [id, championshipId, user.id, input.instagram?.trim() || null, input.country?.trim() || null, input.division],
    );
    await audit(q, championshipId, user.id, 'participant.registered', 'participant', id);
    return { id, userId: user.id, name: user.name, email: user.email };
  });
}
