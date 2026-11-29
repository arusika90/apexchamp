// Сквозные сценарии через HTTP на встроенной базе: вход, создание чемпионата, заведение судей и участников, права.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { buildApp, type Invite } from '../src/app.ts';
import { createDb, migrate, type Db } from '../src/db.ts';
import { upsertUser } from '../src/modules/auth.ts';
import { memoryStorage } from '../src/storage.ts';

let db: Db;
let app: FastifyInstance;
const invites = new Map<string, Invite>(); // почта → последнее приглашение
const mail = new Map<string, string>(); // почта → последний токен входа

before(async () => {
  db = await createDb(); // база в памяти
  await migrate(db);
  app = buildApp(db, { async sendLoginLink(email, token) { mail.set(email, token); }, async sendInvite(email, invite) { invites.set(email, invite); } }, memoryStorage());
  const owner = await upsertUser(db, { email: 'owner@example.com', name: 'Владелец' });
  await db.query('insert into platform_admins (user_id) values ($1)', [owner.id]);
});
after(async () => { await app.close(); await db.close(); });

/** Входит по ссылке из «письма» и возвращает заголовок авторизации. */
async function login(email: string) {
  await app.inject({ method: 'POST', url: '/auth/request-link', payload: { email } });
  const token = mail.get(email);
  assert.ok(token, `письмо для ${email} не отправлено`);
  const res = await app.inject({ method: 'POST', url: '/auth/verify', payload: { token } });
  assert.equal(res.statusCode, 200);
  return { authorization: `Bearer ${res.json().sessionToken}` };
}

let champId = '';

test('миграции применяются один раз', async () => {
  assert.deepEqual(await migrate(db), []);
});

test('без входа доступа нет', async () => {
  const res = await app.inject({ method: 'GET', url: '/me' });
  assert.equal(res.statusCode, 401);
});

test('владелец создаёт чемпионат и приглашает организатора', async () => {
  const owner = await login('owner@example.com');
  const res = await app.inject({
    method: 'POST', url: '/platform/championships', headers: owner,
    payload: { name: 'Lash & Brow Cup 2027', slug: 'lashbrowcup-2027', plan: 'full', organizer: { name: 'Анна Организатор', email: 'Org@Example.com' } },
  });
  assert.equal(res.statusCode, 201);
  champId = res.json().id;
  const thresholds = await db.query('select division, place, min_percent::float as min from division_thresholds where championship_id = $1 order by division, place', [champId]);
  assert.equal(thresholds.length, 9);
  assert.deepEqual(thresholds.filter((t: any) => t.division === 'expert').map((t: any) => t.min), [90, 80, 70]);

  const dup = await app.inject({ method: 'POST', url: '/platform/championships', headers: owner, payload: { name: 'Другой', slug: 'lashbrowcup-2027', organizer: { name: 'Б', email: 'b@example.com' } } });
  assert.equal(dup.statusCode, 409);
  assert.equal(dup.json().error, 'slug_taken');
});

test('ссылка входа срабатывает один раз', async () => {
  await app.inject({ method: 'POST', url: '/auth/request-link', payload: { email: 'org@example.com' } });
  const token = mail.get('org@example.com');
  assert.equal((await app.inject({ method: 'POST', url: '/auth/verify', payload: { token } })).statusCode, 200);
  assert.equal((await app.inject({ method: 'POST', url: '/auth/verify', payload: { token } })).statusCode, 400);
});

test('организатор заводит судью и участника; первый вход подтверждает приглашение', async () => {
  const org = await login('org@example.com');
  const judge = await app.inject({ method: 'POST', url: `/championships/${champId}/judges`, headers: org, payload: { name: 'Полина Судья', email: 'judge@example.com', country: 'Россия' } });
  assert.equal(judge.statusCode, 201);
  const part = await app.inject({ method: 'POST', url: `/championships/${champId}/participants`, headers: org, payload: { name: 'Алина Участница', email: 'part@example.com', division: 'junior', instagram: '@alina' } });
  assert.equal(part.statusCode, 201);

  const again = await app.inject({ method: 'POST', url: `/championships/${champId}/judges`, headers: org, payload: { name: 'Полина Судья', email: 'JUDGE@example.com' } });
  assert.equal(again.statusCode, 409);
  const bad = await app.inject({ method: 'POST', url: `/championships/${champId}/participants`, headers: org, payload: { name: '', email: 'x@example.com' } });
  assert.equal(bad.statusCode, 400);

  let judges = (await app.inject({ method: 'GET', url: `/championships/${champId}/judges`, headers: org })).json();
  assert.deepEqual(judges.map((j: any) => [j.name, j.invite]), [['Полина Судья', 'pending']]);
  await login('judge@example.com');
  judges = (await app.inject({ method: 'GET', url: `/championships/${champId}/judges`, headers: org })).json();
  assert.equal(judges[0].invite, 'confirmed');

  const parts = (await app.inject({ method: 'GET', url: `/championships/${champId}/participants`, headers: org })).json();
  assert.deepEqual(parts.map((p: any) => [p.name, p.division, p.paid, p.entries]), [['Алина Участница', 'junior', false, 0]]);
});

test('судья и участник не видят списки людей, владелец платформы — тоже', async () => {
  for (const email of ['judge@example.com', 'part@example.com', 'owner@example.com']) {
    const h = await login(email);
    const res = await app.inject({ method: 'GET', url: `/championships/${champId}/participants`, headers: h });
    assert.equal(res.statusCode, 403, email);
  }
});

test('один человек может быть судьёй в одном чемпионате и участником в другом', async () => {
  const owner = await login('owner@example.com');
  const second = await app.inject({ method: 'POST', url: '/platform/championships', headers: owner, payload: { name: 'Brow Battle', slug: 'brow-battle', organizer: { name: 'Анна Организатор', email: 'org@example.com' } } });
  const org = await login('org@example.com');
  const res = await app.inject({ method: 'POST', url: `/championships/${second.json().id}/participants`, headers: org, payload: { name: 'Полина Судья', email: 'judge@example.com' } });
  assert.equal(res.statusCode, 201);
  const me = (await app.inject({ method: 'GET', url: '/me', headers: await login('judge@example.com') })).json();
  assert.deepEqual(me.championships.map((c: any) => c.role).sort(), ['judge', 'participant']);
  assert.equal((await db.query('select 1 from users')).length, 4); // владелец, организатор, судья, участница — без дублей
});

test('действия пишутся в журнал', async () => {
  const rows = await db.query<{ action: string }>('select action from audit_log where championship_id = $1 order by created_at', [champId]);
  assert.deepEqual(rows.map((r) => r.action), ['championship.created', 'judge.added', 'participant.added']);
});
