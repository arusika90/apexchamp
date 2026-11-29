// Чемпионат от начала до конца: номинации → подача работ → судейство → итоги. Плюс проверки, кто чего не видит.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { buildApp, type Invite } from '../src/app.ts';
import { createDb, migrate, type Db } from '../src/db.ts';
import { upsertUser } from '../src/modules/auth.ts';
import { memoryStorage } from '../src/storage.ts';

let db: Db;
let app: FastifyInstance;
const storage = memoryStorage();
const invites = new Map<string, Invite>(); // почта → последнее приглашение
const mail = new Map<string, string>();
const auth = new Map<string, { authorization: string }>();
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

before(async () => {
  db = await createDb();
  await migrate(db);
  app = buildApp(db, { async sendLoginLink(email, token) { mail.set(email, token); }, async sendInvite(email, invite) { invites.set(email, invite); } }, storage);
  const owner = await upsertUser(db, { email: 'owner@example.com', name: 'Владелец' });
  await db.query('insert into platform_admins (user_id) values ($1)', [owner.id]);
});
after(async () => { await app.close(); await db.close(); });

async function as(email: string) {
  if (auth.has(email)) return auth.get(email)!;
  await app.inject({ method: 'POST', url: '/auth/request-link', payload: { email } });
  const res = await app.inject({ method: 'POST', url: '/auth/verify', payload: { token: mail.get(email) } });
  auth.set(email, { authorization: `Bearer ${res.json().sessionToken}` });
  return auth.get(email)!;
}
const call = async (email: string | null, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}) =>
  app.inject({ method: method as 'GET', url, payload: payload as never, headers: { ...(email ? await as(email) : {}), ...headers } });
const ok = async (email: string | null, method: string, url: string, payload?: unknown) => {
  const res = await call(email, method, url, payload);
  assert.ok(res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
  return res.json();
};

const ORG = 'org@example.com';
const JUDGES = ['j1@example.com', 'j2@example.com', 'j3@example.com'];
const ids: Record<string, any> = {};

test('организатор собирает чемпионат: направление, номинация с критериями и ракурсами, судьи', async () => {
  ids.champ = (await ok('owner@example.com', 'POST', '/platform/championships', { name: 'Кубок', slug: 'kubok', plan: 'full', organizer: { name: 'Орг', email: ORG } })).id;
  const c = `/championships/${ids.champ}`;
  // без номинаций приём открыть нельзя
  assert.equal((await call(ORG, 'POST', `${c}/stage`, { stage: 'submission' })).json().error, 'no_nominations');

  ids.judges = [];
  for (const [i, email] of JUDGES.entries()) ids.judges.push((await ok(ORG, 'POST', `${c}/judges`, { name: `Судья ${i + 1}`, email })).id);
  for (const [name, email] of [['Алина', 'p1@example.com'], ['Мира', 'p2@example.com'], ['Юлия', 'p3@example.com'], ['Чужая', 'p4@example.com']]) {
    await ok(ORG, 'POST', `${c}/participants`, { name, email, division: 'expert' });
  }
  ids.discipline = (await ok(ORG, 'POST', `${c}/disciplines`, { name: 'Ламинирование' })).id;
  const nom = await ok(ORG, 'POST', `${c}/nominations`, {
    disciplineId: ids.discipline, name: 'Ламинирование ресниц', codePrefix: 'LM-', penaltyMax: 10,
    criteria: [{ group: 'Техника', name: 'Изгиб', maxPoints: 40 }, { group: 'Техника', name: 'Чистота', maxPoints: 30 }, { name: 'Общее впечатление', maxPoints: 30 }],
    angles: [{ name: 'До' }, { name: 'После' }], judgeIds: ids.judges,
  });
  assert.equal(nom.max, 100);
  assert.equal(nom.criteria.length, 3);
  ids.nom = nom;
  // вторая номинация того же направления, её судит только первый судья
  ids.nom2 = await ok(ORG, 'POST', `${c}/nominations`, { disciplineId: ids.discipline, name: 'Цветное лами', codePrefix: 'CL-', criteria: [{ name: 'Цвет', maxPoints: 50 }], angles: [{ name: 'После' }], judgeIds: [ids.judges[0]] });
  assert.equal((await call(ORG, 'POST', `${c}/nominations`, { disciplineId: ids.discipline, name: 'Пустая', codePrefix: 'X-', criteria: [] })).statusCode, 400);
});

test('участник подаёт работу: до открытия приёма нельзя, без всех фото нельзя', async () => {
  const c = `/championships/${ids.champ}`;
  assert.equal((await call('p1@example.com', 'POST', `${c}/entries`, { nominationId: ids.nom.id })).json().error, 'submission_closed');
  await ok(ORG, 'POST', `${c}/stage`, { stage: 'submission' });

  ids.entries = {};
  for (const email of ['p1@example.com', 'p2@example.com', 'p3@example.com']) {
    const e = await ok(email, 'POST', `${c}/entries`, { nominationId: ids.nom.id });
    ids.entries[email] = e;
  }
  assert.deepEqual(Object.values(ids.entries).map((e: any) => e.code), ['LM-101', 'LM-102', 'LM-103']);
  assert.equal((await call(ORG, 'POST', `${c}/entries`, { nominationId: ids.nom.id })).statusCode, 403); // организатор не участник

  const e1 = ids.entries['p1@example.com'];
  assert.equal((await call('p1@example.com', 'POST', `/entries/${e1.id}/submit`)).json().error, 'model_consent_required');
  assert.equal((await call('p1@example.com', 'POST', `/entries/${e1.id}/submit`, { modelConsent: true })).json().error, 'photos_missing');
  const [before, afterAngle] = ids.nom.angles;
  // чужую работу трогать нельзя
  assert.equal((await call('p2@example.com', 'PUT', `/entries/${e1.id}/photos/${before.id}`, PNG, { 'content-type': 'image/png' })).statusCode, 404);
  assert.equal((await call('p1@example.com', 'PUT', `/entries/${e1.id}/photos/${before.id}`, Buffer.from('x'), { 'content-type': 'text/plain' })).statusCode, 400);
  for (const email of Object.keys(ids.entries)) {
    for (const angle of [before, afterAngle]) {
      const res = await call(email, 'PUT', `/entries/${ids.entries[email].id}/photos/${angle.id}`, PNG, { 'content-type': 'image/png' });
      assert.equal(res.statusCode, 200, res.body);
    }
    await ok(email, 'POST', `/entries/${ids.entries[email].id}/submit`, { modelConsent: true });
  }
  assert.equal(storage.files.size, 6);
  // повторная загрузка заменяет фото только у черновика
  assert.equal((await call('p1@example.com', 'PUT', `/entries/${e1.id}/photos/${before.id}`, PNG, { 'content-type': 'image/png' })).json().error, 'entry_locked');
});

test('судья не видит работ до судейства, а потом видит только номера', async () => {
  const c = `/championships/${ids.champ}`;
  assert.deepEqual(await ok(JUDGES[0], 'GET', `${c}/judge/entries`), []);
  await ok(ORG, 'POST', `${c}/stage`, { stage: 'judging' });
  // приём закрыт: новая работа и возврат в черновик невозможны
  assert.equal((await call('p4@example.com', 'POST', `${c}/entries`, { nominationId: ids.nom.id })).json().error, 'submission_closed');
  assert.equal((await call('p1@example.com', 'POST', `/entries/${ids.entries['p1@example.com'].id}/withdraw`)).statusCode, 409);

  const list = await ok(JUDGES[0], 'GET', `${c}/judge/entries`);
  assert.deepEqual(list.map((e: any) => [e.code, e.sheet]), [['LM-101', 'none'], ['LM-102', 'none'], ['LM-103', 'none']]);
  const text = JSON.stringify(list) + JSON.stringify(await ok(JUDGES[0], 'GET', `/judge/entries/${list[0].id}`));
  for (const secret of ['Алина', 'Мира', 'Юлия', 'p1@example.com', 'participant']) assert.ok(!text.includes(secret), `судья видит «${secret}»`);
  // участник и посторонний ведомость судьи не открывают
  assert.equal((await call('p1@example.com', 'GET', `/judge/entries/${list[0].id}`)).statusCode, 404);
  assert.equal((await call('p1@example.com', 'GET', `${c}/judge/entries`)).statusCode, 403);
});

const sheet = (points: number[], comment = 'Хорошая работа, следите за чистотой.') => ({
  scores: Object.fromEntries(ids.nom.criteria.map((c: any, i: number) => [c.id, points[i]])), comment,
});

test('фото отдаются автору, судье номинации и организатору, но не постороннему', async () => {
  const e1 = ids.entries['p1@example.com'].id;
  const judgeView = await ok(JUDGES[0], 'GET', `/judge/entries/${e1}`);
  const fileId = judgeView.photos[0].fileId;
  for (const who of [JUDGES[0], 'p1@example.com', ORG]) {
    const res = await call(who, 'GET', `/files/${fileId}`);
    assert.equal(res.statusCode, 200, who);
    assert.equal(res.headers['content-type'], 'image/png');
  }
  assert.equal((await call('p2@example.com', 'GET', `/files/${fileId}`)).statusCode, 404);
  assert.equal((await call(null, 'GET', `/files/${fileId}`)).statusCode, 401);
  // открытые сведения: номинации и ракурсы без людей
  const info = await ok(null, 'GET', `/championships/${ids.champ}/public`);
  assert.deepEqual([info.name, info.stage, info.nominations.length], ['Кубок', 'judging', 2]);
  assert.ok(!/example\.com|Судья 1|Алина/.test(JSON.stringify(info)));
});

test('ведомость: черновик, проверка баллов, отправка, правка с записью в журнал', async () => {
  const e1 = ids.entries['p1@example.com'].id;
  const [c1, c2] = ids.nom.criteria;
  // черновик с одним баллом
  assert.equal((await ok(JUDGES[0], 'PUT', `/judge/entries/${e1}/sheet`, { scores: { [c1.id]: 35 } })).status, 'draft');
  assert.equal((await call(JUDGES[0], 'PUT', `/judge/entries/${e1}/sheet`, { scores: { [c2.id]: 31 } })).json().error, 'bad_points');
  assert.equal((await call(JUDGES[0], 'PUT', `/judge/entries/${e1}/sheet`, { penalty: 11 })).json().error, 'bad_penalty');
  assert.equal((await call(JUDGES[0], 'POST', `/judge/entries/${e1}/sheet/submit`, {})).json().error, 'sheet_incomplete');
  // без комментария отправить нельзя
  assert.equal((await call(JUDGES[0], 'POST', `/judge/entries/${e1}/sheet/submit`, sheet([35, 28, 27], ''))).json().error, 'sheet_incomplete');
  assert.equal((await ok(JUDGES[0], 'POST', `/judge/entries/${e1}/sheet/submit`, sheet([35, 28, 27]))).status, 'submitted');

  // правка отправленной ведомости во время судейства разрешена и попадает в журнал
  await ok(JUDGES[0], 'PUT', `/judge/entries/${e1}/sheet`, { scores: { [c1.id]: 36 }, penalty: 1 });
  const changes = await db.query<{ field: string; old_value: string; new_value: string }>('select field, old_value, new_value from score_changes order by field');
  assert.deepEqual(changes.map((x) => [x.field, x.old_value, x.new_value]), [['penalty', '0', '1'], ['points', '35', '36']]);
  // нельзя обнулить критерий в отправленной ведомости
  assert.equal((await call(JUDGES[0], 'PUT', `/judge/entries/${e1}/sheet`, { scores: { [c1.id]: null } })).json().error, 'sheet_incomplete');
});

test('итоги считаются по отправленным ведомостям; отвод исключает судью', async () => {
  const c = `/championships/${ids.champ}`;
  const [e1, e2, e3] = ['p1@example.com', 'p2@example.com', 'p3@example.com'].map((x) => ids.entries[x].id);
  // LM-101: судьи 1 (36+28+27−1 = 90), 2 (92), 3 берёт отвод → (90 + 92) / 200 = 91 %
  await ok(JUDGES[1], 'POST', `/judge/entries/${e1}/sheet/submit`, sheet([38, 28, 26]));
  await ok(JUDGES[2], 'POST', `/judge/entries/${e1}/recuse`, { recused: true });
  assert.equal((await call(JUDGES[2], 'PUT', `/judge/entries/${e1}/sheet`, sheet([1, 1, 1]))).json().error, 'recused');
  // LM-102: 85, 86, 87 → 86 %; LM-103: 70, 72, 74 → 72 %
  for (const [i, j] of JUDGES.entries()) {
    await ok(j, 'POST', `/judge/entries/${e2}/sheet/submit`, sheet([35 + i, 25, 25]));
    await ok(j, 'POST', `/judge/entries/${e3}/sheet/submit`, sheet([30 + i * 2, 20, 20]));
  }
  const res = await ok(ORG, 'GET', `${c}/results`);
  assert.deepEqual(res.entries.map((e: any) => [e.code, e.percent, e.place, e.sheets, e.participant]),
    [['LM-101', 91, 1, 2, 'Алина'], ['LM-102', 86, 2, 3, 'Мира'], ['LM-103', 72, 3, 3, 'Юлия']]);
  // три претендента с призовыми местами → Гран-при направления определён
  assert.equal(res.grandPrix[0].awarded, true);
  assert.deepEqual(res.grandPrix[0].rows.map((r: any) => [r.participant, r.sum, r.winner]), [['Алина', 91, true], ['Мира', 86, false], ['Юлия', 72, false]]);

  // ход судейства: у каждого судьи три работы; третий взял отвод по одной
  const progress = await ok(ORG, 'GET', `${c}/progress`);
  assert.deepEqual(progress.map((j: any) => [j.assigned, j.submitted, j.recused]), [[3, 3, 0], [3, 3, 0], [3, 2, 1]]);
  assert.equal((await call(JUDGES[0], 'GET', `${c}/progress`)).statusCode, 403);

  // до публикации: публичной таблицы нет, участник видит оценки судей без имён, но не процент и место
  assert.equal((await call(null, 'GET', `${c}/public-results`)).statusCode, 404);
  assert.equal((await call('p1@example.com', 'GET', `${c}/results`)).statusCode, 403);
  const mine = await ok('p1@example.com', 'GET', `${c}/my-entries`);
  assert.equal(mine.length, 1);
  assert.deepEqual(mine[0].judges.map((j: any) => j.label), ['Судья 1', 'Судья 2']);
  assert.equal(mine[0].percent, null);
  assert.ok(!JSON.stringify(mine).includes('j1@example.com') && !JSON.stringify(mine).includes('judgeId'));
});

test('организатор: видит ведомости с именами, правит оценку, назначает место, даёт спец-приз, отмечает оплату', async () => {
  const c = `/championships/${ids.champ}`;
  const list = await ok(ORG, 'GET', `${c}/entries`);
  assert.deepEqual(list.map((e: any) => [e.code, e.participant, e.status, e.photos, e.paid]),
    [['LM-101', 'Алина', 'submitted', 2, false], ['LM-102', 'Мира', 'submitted', 2, false], ['LM-103', 'Юлия', 'submitted', 2, false]]);
  await ok(ORG, 'PUT', `${c}/participants/${list[0].participantId}/paid`, { paid: true });
  assert.equal((await ok(ORG, 'GET', `${c}/entries`))[0].paid, true);

  const e3 = ids.entries['p3@example.com'].id;
  const entry = await ok(ORG, 'GET', `${c}/entries/${e3}`);
  assert.equal(entry.participant, 'Юлия');
  assert.deepEqual(entry.sheets.map((s: any) => [s.judge, s.status]), [['Судья 1', 'submitted'], ['Судья 2', 'submitted'], ['Судья 3', 'submitted']]);
  // правка оценки организатором: LM-103 была 70 + 72 + 74; поднимаем первую ведомость с 30 до 36 по первому критерию → 76
  const first = entry.sheets[0];
  const crit = ids.nom.criteria[0].id;
  assert.equal(first.scores[crit], 30);
  await ok(ORG, 'PATCH', `${c}/sheets/${first.id}`, { scores: { [crit]: 36 } });
  const after = await ok(ORG, 'GET', `${c}/entries/${e3}`);
  assert.deepEqual(after.sheets[0].changes.map((x: any) => [x.field, x.from, x.to, x.by]), [['points', '30', '36', 'Орг']]);
  assert.equal((await ok(ORG, 'GET', `${c}/results`)).entries.find((e: any) => e.code === 'LM-103').percent, 74);
  // судья и участник править чужие ведомости не могут
  assert.equal((await call(JUDGES[1], 'PATCH', `${c}/sheets/${first.id}`, { scores: { [crit]: 1 } })).statusCode, 403);
  assert.equal((await call('p3@example.com', 'GET', `${c}/entries/${e3}`)).statusCode, 403);
  // черновик или отвод организатор не правит
  const recused = (await ok(ORG, 'GET', `${c}/entries/${ids.entries['p1@example.com'].id}`)).sheets.find((s: any) => s.status === 'recused');
  assert.equal((await call(ORG, 'PATCH', `${c}/sheets/${recused.id}`, { penalty: 1 })).json().error, 'sheet_not_submitted');

  // место вручную важнее расчёта; null возвращает расчёт
  await ok(ORG, 'PUT', `${c}/entries/${e3}/place`, { place: 0 });
  let r = (await ok(ORG, 'GET', `${c}/results`)).entries.find((e: any) => e.code === 'LM-103');
  assert.deepEqual([r.place, r.manual], [0, true]);
  assert.equal((await call(ORG, 'PUT', `${c}/entries/${e3}/place`, { place: 7 })).json().error, 'bad_place');
  await ok(ORG, 'PUT', `${c}/entries/${e3}/place`, { place: null });
  r = (await ok(ORG, 'GET', `${c}/results`)).entries.find((e: any) => e.code === 'LM-103');
  assert.deepEqual([r.place, r.manual], [3, false]);
  // возвращаем оценку, чтобы итоги дальше были прежними
  await ok(ORG, 'PATCH', `${c}/sheets/${first.id}`, { scores: { [crit]: 30 } });

  // спец-приз от судьи и от организатора
  const prize = await ok(ORG, 'POST', `${c}/special-prizes`, { entryId: e3, judgeId: ids.judges[1], title: 'За чистоту' });
  const own = await ok(ORG, 'POST', `${c}/special-prizes`, { entryId: ids.entries['p2@example.com'].id });
  assert.deepEqual((await ok(ORG, 'GET', `${c}/special-prizes`)).map((p: any) => [p.code, p.from, p.title]), [['LM-103', 'Судья 2', 'За чистоту'], ['LM-102', null, null]]);
  await ok(ORG, 'DELETE', `${c}/special-prizes/${own.id}`);
  assert.equal((await call(ORG, 'DELETE', `${c}/special-prizes/${own.id}`)).statusCode, 404);
  assert.ok(prize.id);
});

test('публикация: снимок итогов, открытая таблица без имён, оценки закрыты', async () => {
  const c = `/championships/${ids.champ}`;
  await ok(ORG, 'POST', `${c}/stage`, { stage: 'published' });
  const snap = await db.query<{ percent: number; place: number; gp: boolean }>(
    'select percent::float as percent, place, grand_prix as gp from result_snapshots where championship_id = $1 order by percent desc', [ids.champ]);
  assert.deepEqual(snap.map((s) => [s.percent, s.place, s.gp]), [[91, 1, true], [86, 2, false], [72, 3, false]]);

  const pub = await ok(null, 'GET', `${c}/public-results`);
  assert.deepEqual(pub.entries.map((e: any) => [e.code, e.percent, e.place]), [['LM-101', 91, 1], ['LM-102', 86, 2], ['LM-103', 72, 3]]);
  assert.deepEqual(pub.specialPrizes, [{ code: 'LM-103', title: 'За чистоту', from: 'Судья 2' }]);
  assert.deepEqual(pub.grandPrix.map((g: any) => [g.discipline, g.codes, g.sum]), [['Ламинирование', ['LM-101'], 91]]);
  assert.ok(!/Алина|Юлия|participant|example\.com/.test(JSON.stringify(pub)));
  // после публикации место вручную не меняется
  assert.equal((await call(ORG, 'PUT', `${c}/entries/${ids.entries['p3@example.com'].id}/place`, { place: 1 })).json().error, 'published');

  const mine = await ok('p2@example.com', 'GET', `${c}/my-entries`);
  assert.deepEqual([mine[0].percent, mine[0].place, mine[0].judges.length], [86, 2, 3]);
  assert.ok(mine[0].judges[0].comment.length > 0);

  const e2 = ids.entries['p2@example.com'].id;
  assert.equal((await call(JUDGES[0], 'PUT', `/judge/entries/${e2}/sheet`, sheet([1, 1, 1]))).json().error, 'judging_closed');
  assert.equal((await ok(JUDGES[0], 'GET', `/judge/entries/${e2}`)).editable, false);
  // назад через этап нельзя: с опубликованного — только обратно в судейство
  assert.equal((await call(ORG, 'POST', `${c}/stage`, { stage: 'setup' })).json().error, 'bad_stage');
});

test('чужой организатор не управляет этим чемпионатом', async () => {
  const other = (await ok('owner@example.com', 'POST', '/platform/championships', { name: 'Другой', slug: 'drugoy', organizer: { name: 'Чужой орг', email: 'org2@example.com' } })).id;
  for (const [method, url, body] of [
    ['GET', `/championships/${ids.champ}/results`], ['GET', `/championships/${ids.champ}/nominations`],
    ['POST', `/championships/${ids.champ}/stage`, { stage: 'judging' }], ['POST', `/championships/${ids.champ}/disciplines`, { name: 'X' }],
  ] as [string, string, unknown?][]) {
    assert.equal((await call('org2@example.com', method, url, body)).statusCode, 403, `${method} ${url}`);
  }
  // судью из чужого чемпионата на свою номинацию не назначить
  const d = (await ok('org2@example.com', 'POST', `/championships/${other}/disciplines`, { name: 'Брови' })).id;
  const res = await call('org2@example.com', 'POST', `/championships/${other}/nominations`, { disciplineId: d, name: 'Брови', codePrefix: 'B-', criteria: [{ name: 'Форма', maxPoints: 10 }], judgeIds: [ids.judges[0]] });
  assert.equal(res.json().error, 'bad_judge');
});
