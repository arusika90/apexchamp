// Запуск сервера: node src/main.ts
// Без DATABASE_URL база хранится в папке server/data (PGlite). ADMIN_EMAIL — почта владельца платформы.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp, type Mailer } from './app.ts';
import { createDb, migrate } from './db.ts';
import { upsertUser } from './modules/auth.ts';
import { localStorage } from './storage.ts';

const here = dirname(fileURLToPath(import.meta.url));
const db = await createDb({ dataDir: join(here, '..', 'data', 'pglite') });
const applied = await migrate(db);
if (applied.length) console.log('Применены миграции:', applied.join(', '));

// Первый владелец платформы: без него некому создать первый чемпионат.
const adminEmail = process.env.ADMIN_EMAIL;
if (adminEmail) {
  const admin = await upsertUser(db, { email: adminEmail, name: process.env.ADMIN_NAME ?? 'Владелец платформы' });
  await db.query('insert into platform_admins (user_id) values ($1) on conflict do nothing', [admin.id]);
}

// Почтового сервиса пока нет: ссылка входа печатается в консоль. Позже здесь будет настоящая отправка.
const consoleMailer: Mailer = {
  async sendLoginLink(email, token) { console.log(`Ссылка входа для ${email}: токен ${token}`); },
};

const port = Number(process.env.PORT ?? 8787);
// DEV_LOGIN=1 — вход без письма, только на своём компьютере. На сервере эту переменную не задавать.
const app = buildApp(db, consoleMailer, localStorage(join(here, '..', 'data', 'files')), { devLogin: process.env.DEV_LOGIN === '1' });
await app.listen({ port, host: '127.0.0.1' });
console.log(`ApexChamp API: http://127.0.0.1:${port}`);
