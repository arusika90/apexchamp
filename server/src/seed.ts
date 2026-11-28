// Наполняет локальную базу учебным чемпионатом, чтобы было на чём открывать рабочие экраны.
// Запуск: npm run seed. Повторный запуск ничего не дублирует.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb, migrate } from './db.ts';
import { upsertUser } from './modules/auth.ts';
import * as people from './modules/people.ts';
import * as nominations from './modules/nominations.ts';

const here = dirname(fileURLToPath(import.meta.url));
const db = await createDb({ dataDir: join(here, '..', 'data', 'pglite') });
await migrate(db);

const owner = await upsertUser(db, { email: 'owner@example.com', name: 'Владелец платформы' });
await db.query('insert into platform_admins (user_id) values ($1) on conflict do nothing', [owner.id]);

if ((await db.query(`select 1 from championships where slug = 'demo-cup'`)).length) {
  console.log('Учебный чемпионат уже есть.');
} else {
  const champ = await people.createChampionship(db, owner.id, { name: 'Demo Cup 2027', slug: 'demo-cup', plan: 'full', organizer: { name: 'Ольга Организатор', email: 'org@example.com' } });
  const org = champ.organizer.userId;
  const judges = [];
  for (const [name, email] of [['Полина Судья', 'judge1@example.com'], ['Тамара Судья', 'judge2@example.com'], ['Оксана Судья', 'judge3@example.com']]) {
    judges.push((await people.addJudge(db, org, champ.id, { name, email, country: 'Россия' })).id);
  }
  for (const [name, email, division] of [['Алина Участница', 'part1@example.com', 'junior'], ['Мира Участница', 'part2@example.com', 'master'], ['Юлия Участница', 'part3@example.com', 'expert']] as const) {
    await people.addParticipant(db, org, champ.id, { name, email, division, country: 'Россия' });
  }
  const lami = await nominations.createDiscipline(db, org, champ.id, { name: 'Ламинирование' });
  const brows = await nominations.createDiscipline(db, org, champ.id, { name: 'Брови' });
  await nominations.createNomination(db, org, champ.id, {
    disciplineId: lami.id, name: 'Ламинирование ресниц', codePrefix: 'LM-', penaltyMax: 10, penaltyHint: 'Остатки состава, склейки',
    criteria: [
      { group: 'Техника', name: 'Изгиб', hint: 'Плавный, равномерный, без заломов', maxPoints: 20 },
      { group: 'Техника', name: 'Разделение ресниц', hint: 'Без склеек и «сосулек»', maxPoints: 20 },
      { group: 'Техника', name: 'Окрашивание', hint: 'Равномерно от корней до кончиков', maxPoints: 20 },
      { group: 'Впечатление', name: 'Чистота работы', maxPoints: 20 },
      { group: 'Впечатление', name: 'Общее впечатление', maxPoints: 20 },
    ],
    angles: [{ name: 'До', hint: 'Тот же свет и ракурс, что и после' }, { name: 'После, анфас' }, { name: 'Профиль' }],
    judgeIds: judges,
  });
  await nominations.createNomination(db, org, champ.id, {
    disciplineId: brows.id, name: 'Брови краска', codePrefix: 'BK-', penaltyMax: 5,
    criteria: [{ name: 'Форма', maxPoints: 40 }, { name: 'Цвет', maxPoints: 30 }, { name: 'Чистота', maxPoints: 30 }],
    angles: [{ name: 'До' }, { name: 'После' }], judgeIds: judges.slice(0, 2),
  });
  await nominations.setStage(db, org, champ.id, 'submission');
  console.log('Создан учебный чемпионат Demo Cup 2027, этап: приём работ.');
}
console.log('Почты для входа: owner@example.com, org@example.com, judge1@example.com, part1@example.com (и далее по номерам).');
await db.close();
