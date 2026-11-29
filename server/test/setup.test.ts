// Настройка чемпионата организатором: правка и удаление номинаций, описание, даты, правила мест.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { createDb, migrate, type Db } from '../src/db.ts';
import { upsertUser } from '../src/modules/auth.ts';
import { memoryStorage } from '../src/storage.ts';

let db: Db;
let app: FastifyInstance;
const mail = new Map<string, string>();
let org: { authorization: string };
let champId = '';
let disciplineId = '';

async function login(email: string) {
  await app.inject({ method: 'POST', url: '/auth/request-link', payload: { email } });
  const res = await app.inject({ method: 'POST', url: '/auth/verify', payload: { token: mail.get(email) } });
  return { authorization: `Bearer ${res.json().sessionToken}` };
}
const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object, headers = org) =>
  app.inject({ method, url: `/championships/${champId}${url}`, headers, payload });

before(async () => {
  db = await createDb();
  await migrate(db);
  app = buildApp(db, { async sendLoginLink(email, token) { mail.set(email, token); }, async sendInvite() { /* письма здесь не проверяем */ } }, memoryStorage());
  const owner = await upsertUser(db, { email: 'owner@example.com', name: 'Владелец' });
  await db.query('insert into platform_admins (user_id) values ($1)', [owner.id]);
  const created = await app.inject({ method: 'POST', url: '/platform/championships', headers: await login('owner@example.com'), payload: { name: 'Lash Cup', slug: 'lash-cup', organizer: { name: 'Анна', email: 'org@example.com' } } });
  champId = created.json().id;
  org = await login('org@example.com');
  disciplineId = (await call('POST', '/disciplines', { name: 'Ламинирование' })).json().id;
});
after(async () => { await app.close(); await db.close(); });

const nomination = (over: object = {}) => ({
  disciplineId, name: 'Ламинирование ресниц', codePrefix: 'LM-', penaltyMax: 10,
  criteria: [{ group: 'Техника', name: 'Изгиб', maxPoints: 20 }, { name: 'Чистота', maxPoints: 30 }],
  angles: [{ name: 'До' }, { name: 'После' }], ...over,
});

test('номинацию можно править и удалять, пока в ней нет работ', async () => {
  const created = (await call('POST', '/nominations', nomination())).json();
  assert.equal(created.max, 50);

  const edited = await call('PUT', `/nominations/${created.id}`, nomination({ name: 'Ламинирование', criteria: [{ name: 'Изгиб', maxPoints: 40 }, { name: 'Цвет', hint: 'Равномерно', maxPoints: 40 }, { name: 'Чистота', maxPoints: 20 }], angles: [{ name: 'Анфас' }] }));
  assert.equal(edited.statusCode, 200);
  assert.deepEqual([edited.json().name, edited.json().max, edited.json().criteria.length, edited.json().angles.map((a: any) => a.name)], ['Ламинирование', 100, 3, ['Анфас']]);
  assert.equal((await call('PUT', `/nominations/${created.id}`, nomination({ criteria: [] }))).statusCode, 400);

  // направление с номинацией удалить нельзя
  assert.equal((await call('DELETE', `/disciplines/${disciplineId}`)).json().error, 'discipline_in_use');
  assert.equal((await call('DELETE', `/nominations/${created.id}`)).statusCode, 200);
  assert.equal((await call('GET', '/nominations')).json().length, 0);
  const spare = (await call('POST', '/disciplines', { name: 'Лишнее' })).json().id;
  assert.equal((await call('DELETE', `/disciplines/${spare}`)).statusCode, 200);
});

test('когда в номинации есть работа, критерии закрыты для правки и удаления', async () => {
  const nom = (await call('POST', '/nominations', nomination())).json();
  await call('POST', '/participants', { name: 'Алина', email: 'part@example.com', division: 'junior' });
  await call('POST', '/stage', { stage: 'submission' });
  const part = await login('part@example.com');
  assert.equal((await call('POST', '/entries', { nominationId: nom.id }, part)).statusCode, 201);

  const edit = await call('PUT', `/nominations/${nom.id}`, nomination({ name: 'Другое' }));
  assert.equal(edit.statusCode, 409);
  assert.equal(edit.json().error, 'nomination_in_use');
  assert.equal((await call('DELETE', `/nominations/${nom.id}`)).statusCode, 409);
});

test('участник регистрируется сам по адресу чемпионата: нужно согласие, повтор не создаёт дубль', async () => {
  const reg = (payload: object) => app.inject({ method: 'POST', url: '/championships/lash-cup/register', payload });
  const form = { name: 'Мира Новая', email: 'mira@example.com', division: 'master', country: 'Россия' };
  assert.equal((await reg(form)).json().error, 'consent_required');
  assert.equal((await reg({ ...form, consent: true, division: 'pro' })).statusCode, 400);
  assert.deepEqual((await reg({ ...form, consent: true })).json(), { ok: true });
  assert.deepEqual((await reg({ ...form, email: 'MIRA@example.com', consent: true })).json(), { ok: true });
  const rows = (await call('GET', '/participants')).json().filter((p: any) => p.email === 'mira@example.com');
  assert.deepEqual(rows.map((p: any) => [p.name, p.division, p.paid, p.invite]), [['Мира Новая', 'master', false, 'pending']]);
  assert.equal((await db.query('select 1 from participants where consent_at is not null')).length, 1);
  // открытые сведения доступны и по адресу, и без входа
  const pub = await app.inject({ method: 'GET', url: '/championships/lash-cup/public' });
  assert.deepEqual([pub.json().name, pub.json().selfRegistration], ['Lash Cup', true]);
  assert.equal((await app.inject({ method: 'GET', url: '/championships/no-such/public' })).statusCode, 404);

  // организатор выключает регистрацию
  await call('PATCH', '/settings', { selfRegistration: false });
  assert.equal((await reg({ ...form, email: 'x@example.com', consent: true })).json().error, 'registration_closed');
  await call('PATCH', '/settings', { selfRegistration: true });
});

test('настройки: описание, даты, правила мест и пороги', async () => {
  const before = (await call('GET', '/settings')).json();
  assert.deepEqual(before.thresholds.expert, [90, 80, 70]);
  assert.equal(before.tieRule, 'shift');

  const res = await call('PATCH', '/settings', {
    name: 'Lash Cup 2027', about: 'Онлайн-чемпионат', contact: '@lashcup', submitUntil: '2027-10-15T23:59', announceAt: '2027-10-30',
    tieRule: 'share', grandPrixMinContenders: 2, thresholds: { junior: [85, 75, 65] },
  });
  assert.equal(res.statusCode, 200);
  const s = res.json();
  assert.deepEqual([s.name, s.about, s.contact, s.tieRule, s.grandPrixMinContenders], ['Lash Cup 2027', 'Онлайн-чемпионат', '@lashcup', 'share', 2]);
  assert.deepEqual(s.thresholds.junior, [85, 75, 65]);
  assert.deepEqual(s.thresholds.expert, [90, 80, 70]); // остальные не тронуты
  assert.ok(String(s.submitUntil).startsWith('2027-10-1'));
  assert.equal(s.judgingUntil, null);
  assert.equal((await call('GET', '/public')).json().name, 'Lash Cup 2027');

  assert.equal((await call('PATCH', '/settings', { thresholds: { junior: [60, 70, 80] } })).statusCode, 400);
  assert.equal((await call('PATCH', '/settings', { thresholds: { junior: [101, 70, 60] } })).statusCode, 400);
  assert.equal((await call('PATCH', '/settings', { submitUntil: 'завтра' })).statusCode, 400);
  assert.equal((await call('PATCH', '/settings', { name: ' ' })).statusCode, 400);
  assert.equal((await call('PATCH', '/settings', { about: '' })).json().about, null);
});

test('настройки не видит и не меняет участник', async () => {
  const part = await login('part@example.com');
  assert.equal((await call('GET', '/settings', undefined, part)).statusCode, 403);
  assert.equal((await call('PATCH', '/settings', { name: 'Взлом' }, part)).statusCode, 403);
});

test('после публикации правила мест закрыты, описание — нет', async () => {
  await call('POST', '/stage', { stage: 'judging' });
  // приём закрыт — регистрация тоже
  assert.equal((await app.inject({ method: 'POST', url: '/championships/lash-cup/register', payload: { name: 'Поздно', email: 'late@example.com', division: 'junior', consent: true } })).json().error, 'registration_closed');
  await call('POST', '/stage', { stage: 'published' });
  assert.equal((await call('PATCH', '/settings', { tieRule: 'shift' })).json().error, 'published');
  assert.equal((await call('PATCH', '/settings', { about: 'Спасибо всем!' })).statusCode, 200);
});
