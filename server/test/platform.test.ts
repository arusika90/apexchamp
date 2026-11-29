// Владелец платформы: список чемпионатов, тариф и доступ, приглашения.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { buildApp, type Invite } from '../src/app.ts';
import { createDb, migrate, type Db } from '../src/db.ts';
import { upsertUser } from '../src/modules/auth.ts';
import { memoryStorage } from '../src/storage.ts';

let db: Db;
let app: FastifyInstance;
const mail = new Map<string, string>();
const invites = new Map<string, Invite>();
let mailBroken = false;

before(async () => {
  db = await createDb();
  await migrate(db);
  app = buildApp(db, {
    async sendLoginLink(email, token) { mail.set(email, token); },
    async sendInvite(email, invite) { if (mailBroken) throw new Error('почта недоступна'); invites.set(email, invite); },
  }, memoryStorage());
  const owner = await upsertUser(db, { email: 'owner@example.com', name: 'Владелец' });
  await db.query('insert into platform_admins (user_id) values ($1)', [owner.id]);
});
after(async () => { await app.close(); await db.close(); });

async function login(email: string) {
  await app.inject({ method: 'POST', url: '/auth/request-link', payload: { email } });
  const res = await app.inject({ method: 'POST', url: '/auth/verify', payload: { token: mail.get(email) } });
  assert.equal(res.statusCode, 200);
  return { authorization: `Bearer ${res.json().sessionToken}` };
}

let champId = '';
let organizerId = '';

test('при создании чемпионата организатор получает приглашение и входит по нему', async () => {
  const owner = await login('owner@example.com');
  const res = await app.inject({ method: 'POST', url: '/platform/championships', headers: owner, payload: { name: 'Lash Cup', slug: 'lash-cup', plan: 'judging', organizer: { name: 'Анна Организатор', email: 'org@example.com' } } });
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().invited, true);
  champId = res.json().id;
  organizerId = res.json().organizer.id;
  const invite = invites.get('org@example.com')!;
  assert.deepEqual([invite.championship, invite.role, invite.name], ['Lash Cup', 'organizer', 'Анна Организатор']);
  const verify = await app.inject({ method: 'POST', url: '/auth/verify', payload: { token: invite.token } });
  assert.equal(verify.statusCode, 200);
  assert.equal(verify.json().user.email, 'org@example.com');
});

test('список чемпионатов видит только владелец платформы', async () => {
  const org = await login('org@example.com');
  assert.equal((await app.inject({ method: 'GET', url: '/platform/championships', headers: org })).statusCode, 403);
  const list = (await app.inject({ method: 'GET', url: '/platform/championships', headers: await login('owner@example.com') })).json();
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].name, list[0].plan, list[0].accessStatus, list[0].accessUntil, list[0].judges, list[0].entries], ['Lash Cup', 'judging', 'draft', null, 0, 0]);
  assert.deepEqual(list[0].organizers.map((o: any) => [o.name, o.invite]), [['Анна Организатор', 'confirmed']]);
});

test('владелец открывает доступ, продлевает и приостанавливает; приостановленный чемпионат нельзя менять', async () => {
  const owner = await login('owner@example.com');
  const org = await login('org@example.com');
  const patch = (payload: object) => app.inject({ method: 'PATCH', url: `/platform/championships/${champId}`, headers: owner, payload });
  const active = await patch({ plan: 'full', accessStatus: 'active', accessUntil: '2099-12-31' });
  assert.deepEqual([active.json().plan, active.json().accessStatus, active.json().accessUntil], ['full', 'active', '2099-12-31']);
  assert.equal((await patch({ plan: 'gold' })).statusCode, 400);
  assert.equal((await patch({ accessUntil: '31.12.2099' })).statusCode, 400);
  assert.equal((await app.inject({ method: 'PATCH', url: `/platform/championships/${champId}`, headers: org, payload: { plan: 'full' } })).statusCode, 403);

  const addJudge = (email: string) => app.inject({ method: 'POST', url: `/championships/${champId}/judges`, headers: org, payload: { name: 'Полина Судья', email } });
  assert.equal((await addJudge('j1@example.com')).statusCode, 201);

  await patch({ accessStatus: 'paused' });
  const closed = await addJudge('j2@example.com');
  assert.equal(closed.statusCode, 403);
  assert.equal(closed.json().error, 'access_closed');
  assert.equal((await app.inject({ method: 'GET', url: `/championships/${champId}/judges`, headers: org })).statusCode, 200); // смотреть можно

  await patch({ accessStatus: 'active', accessUntil: '2020-01-01' }); // срок вышел
  assert.equal((await addJudge('j2@example.com')).statusCode, 403);
  await patch({ accessUntil: null }); // без срока
  assert.equal((await addJudge('j2@example.com')).statusCode, 201);
});

test('второй организатор и повторное приглашение', async () => {
  const owner = await login('owner@example.com');
  const second = await app.inject({ method: 'POST', url: `/platform/championships/${champId}/organizers`, headers: owner, payload: { name: 'Вера Помощница', email: 'vera@example.com' } });
  assert.equal(second.statusCode, 201);
  assert.equal(invites.get('vera@example.com')!.role, 'organizer');
  assert.equal((await app.inject({ method: 'POST', url: `/platform/championships/${champId}/organizers`, headers: owner, payload: { name: 'Вера', email: 'VERA@example.com' } })).statusCode, 409);

  invites.clear();
  const again = await app.inject({ method: 'POST', url: `/platform/championships/${champId}/organizers/${organizerId}/invite`, headers: owner });
  assert.deepEqual(again.json(), { invited: true });
  assert.ok(invites.get('org@example.com'));

  // организатор сам повторяет приглашение судье
  const org = await login('org@example.com');
  const judges = (await app.inject({ method: 'GET', url: `/championships/${champId}/judges`, headers: org })).json();
  const res = await app.inject({ method: 'POST', url: `/championships/${champId}/judges/${judges[0].id}/invite`, headers: org });
  assert.deepEqual(res.json(), { invited: true });
  assert.equal(invites.get(judges[0].email)!.role, 'judge');
  assert.equal((await app.inject({ method: 'POST', url: `/championships/${champId}/judges/${organizerId}/invite`, headers: org })).statusCode, 404);
});

test('если почта не работает, человек всё равно заведён, а ответ говорит, что письмо не ушло', async () => {
  mailBroken = true;
  const org = await login('org@example.com');
  const res = await app.inject({ method: 'POST', url: `/championships/${champId}/participants`, headers: org, payload: { name: 'Алина Участница', email: 'part@example.com', division: 'junior' } });
  mailBroken = false;
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().invited, false);
});

test('ссылку входа на одну почту нельзя запрашивать бесконечно', async () => {
  const limited = buildApp(db, { async sendLoginLink() { /* не нужно */ }, async sendInvite() { /* не нужно */ } }, memoryStorage(), { limits: { loginPerEmail: 2, loginPerIp: 100, registerPerIp: 100 } });
  const ask = (email: string) => limited.inject({ method: 'POST', url: '/auth/request-link', payload: { email } });
  assert.equal((await ask('org@example.com')).statusCode, 200);
  assert.equal((await ask('ORG@example.com')).statusCode, 200);
  const third = await ask('org@example.com');
  assert.equal(third.statusCode, 429);
  assert.equal(third.json().error, 'too_many');
  assert.equal((await ask('vera@example.com')).statusCode, 200); // другая почта — свой счёт
  await limited.close();
});
