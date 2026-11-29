// Вход по одноразовой ссылке из письма. Паролей нет.
// В базе лежат только хэши токенов: если базу украдут, войти по ним нельзя.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Db, Queryable } from '../db.ts';
import { badRequest, unauthorized } from '../errors.ts';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const LINK_MINUTES = 30;
const SESSION_DAYS = 30;

export interface User { id: string; email: string; name: string; locale: string }

export const normalizeEmail = (email: string) => String(email ?? '').trim().toLowerCase();

/** Находит человека по почте или создаёт. Один человек — одна запись, сколько бы ролей у него ни было. */
export async function upsertUser(q: Queryable, input: { email: string; name: string; locale?: string }): Promise<User> {
  const email = normalizeEmail(input.email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest('bad_email', 'Почта указана неверно');
  const name = String(input.name ?? '').trim();
  if (!name) throw badRequest('name_required', 'Укажите имя');
  const found = await q.query<User>('select id, email, name, locale from users where lower(email) = $1', [email]);
  if (found[0]) return found[0];
  const rows = await q.query<User>(
    'insert into users (id, email, name, locale) values ($1, $2, $3, $4) returning id, email, name, locale',
    [randomUUID(), email, name, input.locale ?? 'ru'],
  );
  return rows[0];
}

/** Одноразовый токен входа для человека. minutes — сколько действует: 30 минут для входа, неделя для приглашения. */
export async function createLoginToken(q: Queryable, userId: string, minutes: number = LINK_MINUTES): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await q.query(
    `insert into login_tokens (id, user_id, token_hash, expires_at) values ($1, $2, $3, now() + ($4 || ' minutes')::interval)`,
    [randomUUID(), userId, hash(token), String(minutes)],
  );
  return token;
}

/** Создаёт одноразовый токен входа. Возвращает токен для письма или null, если такой почты нет. */
export async function requestLoginLink(db: Db, emailRaw: string): Promise<string | null> {
  const rows = await db.query<{ id: string }>('select id from users where lower(email) = $1', [normalizeEmail(emailRaw)]);
  if (!rows[0]) return null; // снаружи ответ одинаковый: не раскрываем, есть ли почта в системе
  return createLoginToken(db, rows[0].id);
}

/** Меняет одноразовый токен на сессию. Токен срабатывает один раз. */
export async function verifyLoginToken(db: Db, token: string): Promise<{ sessionToken: string; user: User }> {
  return db.tx(async (q) => {
    const rows = await q.query<{ id: string; user_id: string }>(
      'update login_tokens set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning id, user_id',
      [hash(String(token ?? ''))],
    );
    if (!rows[0]) throw badRequest('bad_token', 'Ссылка устарела или уже использована');
    const sessionToken = randomBytes(32).toString('base64url');
    await q.query(
      `insert into sessions (id, user_id, token_hash, expires_at) values ($1, $2, $3, now() + ($4 || ' days')::interval)`,
      [randomUUID(), rows[0].user_id, hash(sessionToken), String(SESSION_DAYS)],
    );
    // первый вход подтверждает приглашения этого человека
    for (const table of ['organizers', 'judges', 'participants']) {
      await q.query(`update ${table} set confirmed_at = now() where user_id = $1 and confirmed_at is null`, [rows[0].user_id]);
    }
    const user = (await q.query<User>('select id, email, name, locale from users where id = $1', [rows[0].user_id]))[0];
    return { sessionToken, user };
  });
}

/** Кто делает запрос. Токен сессии приходит в заголовке Authorization: Bearer …. */
export async function userBySession(db: Db, sessionToken: string | undefined): Promise<User> {
  if (!sessionToken) throw unauthorized();
  const rows = await db.query<User>(
    `select u.id, u.email, u.name, u.locale from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hash(sessionToken)],
  );
  if (!rows[0]) throw unauthorized();
  return rows[0];
}
