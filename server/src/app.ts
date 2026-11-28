// HTTP API. Здесь только разбор запроса, проверка «кто это» и «можно ли», вызов сценария и ответ.
// Правила и запросы к базе — в modules/ и domain/.
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import type { Db } from './db.ts';
import { AppError } from './errors.ts';
import { requestLoginLink, userBySession, verifyLoginToken } from './modules/auth.ts';
import { isPlatformAdmin, requireOrganizer, requirePlatformAdmin } from './modules/access.ts';
import * as people from './modules/people.ts';

export interface Mailer { sendLoginLink(email: string, token: string): Promise<void> }

export function buildApp(db: Db, mailer: Mailer): FastifyInstance {
  const app = Fastify({ logger: false });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AppError) return reply.status(err.status).send({ error: err.code, message: err.message });
    if ((err as { validation?: unknown }).validation) return reply.status(400).send({ error: 'bad_request', message: err.message });
    app.log.error(err);
    return reply.status(500).send({ error: 'internal', message: 'Внутренняя ошибка' });
  });

  const me = (req: FastifyRequest) => userBySession(db, req.headers.authorization?.replace(/^Bearer /, ''));
  type Body = Record<string, never>;
  type ChampParams = { id: string };

  app.get('/health', async () => ({ ok: true }));

  // ---------- вход ----------
  app.post<{ Body: { email: string } }>('/auth/request-link', async (req) => {
    const token = await requestLoginLink(db, req.body?.email);
    if (token) await mailer.sendLoginLink(req.body.email, token);
    return { ok: true }; // ответ одинаковый, есть такая почта или нет
  });
  app.post<{ Body: { token: string } }>('/auth/verify', async (req) => verifyLoginToken(db, req.body?.token));
  app.get('/me', async (req) => {
    const user = await me(req);
    return { user, platformAdmin: await isPlatformAdmin(db, user.id), championships: await people.myChampionships(db, user.id) };
  });

  // ---------- владелец платформы ----------
  app.post<{ Body: people.NewChampionship }>('/platform/championships', async (req, reply) => {
    const user = await me(req);
    await requirePlatformAdmin(db, user.id);
    return reply.status(201).send(await people.createChampionship(db, user.id, req.body ?? ({} as never)));
  });

  // ---------- организатор: люди чемпионата ----------
  app.get<{ Params: ChampParams }>('/championships/:id/organizers', async (req) => {
    const user = await me(req);
    await requireOrganizer(db, user.id, req.params.id);
    return people.listOrganizers(db, req.params.id);
  });
  app.get<{ Params: ChampParams }>('/championships/:id/judges', async (req) => {
    const user = await me(req);
    await requireOrganizer(db, user.id, req.params.id);
    return people.listJudges(db, req.params.id);
  });
  app.post<{ Params: ChampParams; Body: people.NewJudge }>('/championships/:id/judges', async (req, reply) => {
    const user = await me(req);
    await requireOrganizer(db, user.id, req.params.id);
    return reply.status(201).send(await people.addJudge(db, user.id, req.params.id, req.body ?? ({} as Body as never)));
  });
  app.get<{ Params: ChampParams }>('/championships/:id/participants', async (req) => {
    const user = await me(req);
    await requireOrganizer(db, user.id, req.params.id);
    return people.listParticipants(db, req.params.id);
  });
  app.post<{ Params: ChampParams; Body: people.NewParticipant }>('/championships/:id/participants', async (req, reply) => {
    const user = await me(req);
    await requireOrganizer(db, user.id, req.params.id);
    return reply.status(201).send(await people.addParticipant(db, user.id, req.params.id, req.body ?? ({} as Body as never)));
  });

  return app;
}
