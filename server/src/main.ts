// Запуск сервера: node src/main.ts
// Настройки — переменные окружения (на сервере их задаёт deploy/.env):
//   DATABASE_URL  адрес PostgreSQL; без него база хранится в папке server/data (PGlite) — так удобно на своём компьютере
//   FILES_DIR     папка для фото работ
//   ADMIN_EMAIL   почта владельца платформы
//   SMTP_URL, MAIL_FROM, APP_URL  почта для ссылок входа (см. mailer.ts); без SMTP_URL ссылки пишутся в консоль
//   HOST, PORT    где слушать; по умолчанию 127.0.0.1:8787
//   DEV_LOGIN=1   вход без письма. Только на своём компьютере, на сервере не задавать.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp, DEFAULT_LIMITS } from './app.ts';
import { createDb, migrate } from './db.ts';
import { createMailer } from './mailer.ts';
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

const devLogin = process.env.DEV_LOGIN === '1';
if (devLogin && process.env.NODE_ENV === 'production') throw new Error('DEV_LOGIN нельзя включать на боевом сервере');

const storage = localStorage(process.env.FILES_DIR ?? join(here, '..', 'data', 'files'));
const app = buildApp(db, await createMailer(), storage, { devLogin, limits: devLogin ? undefined : DEFAULT_LIMITS });
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';
await app.listen({ port, host });
console.log(`ApexChamp API: http://${host}:${port}`);

// Аккуратная остановка: дообслужить запросы и закрыть базу.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => { await app.close(); await db.close(); process.exit(0); });
}
