// HTTP API. Здесь только разбор запроса, проверка «кто это» и «можно ли», вызов сценария и ответ.
// Правила и запросы к базе — в modules/ и domain/.
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import type { Db } from './db.ts';
import { AppError } from './errors.ts';
import type { Storage } from './storage.ts';
import { createLoginToken, requestLoginLink, userBySession, verifyLoginToken } from './modules/auth.ts';
import { isPlatformAdmin, requireOpenAccess, requireOrganizer, requirePlatformAdmin } from './modules/access.ts';
import * as people from './modules/people.ts';
import * as nominations from './modules/nominations.ts';
import * as entries from './modules/entries.ts';
import * as judging from './modules/judging.ts';
import * as results from './modules/results.ts';
import * as org from './modules/organizer.ts';

export interface Invite { token: string; name: string; championship: string; role: people.InviteRole }
export interface Mailer {
  sendLoginLink(email: string, token: string): Promise<void>;
  sendInvite(email: string, invite: Invite): Promise<void>;
}
const INVITE_MINUTES = 7 * 24 * 60;
/** Сколько раз в час можно: запросить ссылку входа на одну почту, запросить ссылки с одного адреса, зарегистрироваться с одного адреса. */
export interface Limits { loginPerEmail: number; loginPerIp: number; registerPerIp: number }
export const DEFAULT_LIMITS: Limits = { loginPerEmail: 6, loginPerIp: 200, registerPerIp: 60 }; // с одного адреса может входить целый зал участников

/** devLogin — только для локальной разработки: токен входа возвращается прямо в ответе, без письма. */
export function buildApp(db: Db, mailer: Mailer, storage: Storage, opts: { devLogin?: boolean; limits?: Limits } = {}): FastifyInstance {
  // trustProxy: на сервере перед приложением стоит веб-сервер, настоящий адрес посетителя приходит в заголовке
  const app = Fastify({ logger: false, bodyLimit: 9 * 1024 * 1024, trustProxy: true });

  // Ограничение частоты для открытых действий (ссылка входа, регистрация). Без opts.limits (тесты) ограничений нет.
  const hits = new Map<string, number[]>();
  const limit = (key: string, max: number | undefined) => {
    if (!max) return;
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((ts) => now - ts < 3600_000);
    if (recent.length >= max) throw new AppError(429, 'too_many', 'Слишком много попыток. Попробуйте через час.');
    recent.push(now);
    hits.set(key, recent);
  };

  // фото приходят телом запроса как есть
  app.addContentTypeParser(/^image\//, { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AppError) return reply.status(err.status).send({ error: err.code, message: err.message });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ error: 'bad_request', message: err.message });
    console.error(err);
    return reply.status(500).send({ error: 'internal', message: 'Внутренняя ошибка' });
  });

  const me = (req: FastifyRequest) => userBySession(db, req.headers.authorization?.replace(/^Bearer /, ''));
  /** Кто делает запрос, и он организатор этого чемпионата. */
  const organizer = async (req: FastifyRequest<{ Params: { id: string } }>) => {
    const user = await me(req);
    await requireOrganizer(db, user.id, req.params.id);
    if (req.method !== 'GET') await requireOpenAccess(db, req.params.id); // приостановленный чемпионат можно смотреть, но не менять
    return user;
  };
  const admin = async (req: FastifyRequest) => {
    const user = await me(req);
    await requirePlatformAdmin(db, user.id);
    return user;
  };
  /** Письмо-приглашение со ссылкой входа на неделю. Если почта не ушла, человек всё равно заведён: invited = false, письмо можно отправить ещё раз. */
  const invite = async (championshipId: string, role: people.InviteRole, to: { userId: string; email: string; name: string }) => {
    try {
      const c = await nominations.championship(db, championshipId);
      const token = await createLoginToken(db, to.userId, INVITE_MINUTES);
      await mailer.sendInvite(to.email, { token, name: to.name, championship: c.name, role });
      return true;
    } catch (e) {
      console.error('Приглашение не отправлено:', e);
      return false;
    }
  };
  type P<T = object> = { Params: { id: string } & T };

  app.get('/health', async () => ({ ok: true }));

  // ---------- вход ----------
  app.post<{ Body: { email: string } }>('/auth/request-link', async (req) => {
    limit(`login|${req.ip}`, opts.limits?.loginPerIp);
    limit(`login|${String(req.body?.email ?? '').trim().toLowerCase()}`, opts.limits?.loginPerEmail);
    const token = await requestLoginLink(db, req.body?.email);
    if (token) await mailer.sendLoginLink(req.body.email, token);
    return opts.devLogin && token ? { ok: true, devToken: token } : { ok: true }; // ответ одинаковый, есть такая почта или нет
  });
  app.post<{ Body: { token: string } }>('/auth/verify', async (req) => verifyLoginToken(db, req.body?.token));
  app.get('/me', async (req) => {
    const user = await me(req);
    return { user, platformAdmin: await isPlatformAdmin(db, user.id), championships: await people.myChampionships(db, user.id) };
  });

  // ---------- владелец платформы ----------
  app.get('/platform/championships', async (req) => { await admin(req); return people.listAllChampionships(db); });
  app.post<{ Body: people.NewChampionship }>('/platform/championships', async (req, reply) => {
    const user = await admin(req);
    const created = await people.createChampionship(db, user.id, req.body ?? ({} as never));
    const invited = await invite(created.id, 'organizer', created.organizer);
    return reply.status(201).send({ ...created, invited });
  });
  app.patch<P & { Body: people.AccessPatch }>('/platform/championships/:id', async (req) => {
    const user = await admin(req);
    return people.updateChampionshipAccess(db, user.id, req.params.id, req.body ?? {});
  });
  app.post<P & { Body: { name: string; email: string } }>('/platform/championships/:id/organizers', async (req, reply) => {
    const user = await admin(req);
    const created = await people.addOrganizer(db, user.id, req.params.id, req.body ?? ({} as never));
    return reply.status(201).send({ ...created, invited: await invite(req.params.id, 'organizer', created) });
  });
  app.post<P<{ personId: string }>>('/platform/championships/:id/organizers/:personId/invite', async (req) => {
    await admin(req);
    return { invited: await invite(req.params.id, 'organizer', await people.inviteTarget(db, req.params.id, 'organizer', req.params.personId)) };
  });

  // ---------- организатор: люди ----------
  app.get<P>('/championships/:id/organizers', async (req) => { await organizer(req); return people.listOrganizers(db, req.params.id); });
  app.get<P>('/championships/:id/judges', async (req) => { await organizer(req); return people.listJudges(db, req.params.id); });
  app.post<P & { Body: people.NewJudge }>('/championships/:id/judges', async (req, reply) => {
    const user = await organizer(req);
    const created = await people.addJudge(db, user.id, req.params.id, req.body ?? ({} as never));
    return reply.status(201).send({ ...created, invited: await invite(req.params.id, 'judge', created) });
  });
  app.get<P>('/championships/:id/participants', async (req) => { await organizer(req); return people.listParticipants(db, req.params.id); });
  app.post<P & { Body: people.NewParticipant }>('/championships/:id/participants', async (req, reply) => {
    const user = await organizer(req);
    const created = await people.addParticipant(db, user.id, req.params.id, req.body ?? ({} as never));
    return reply.status(201).send({ ...created, invited: await invite(req.params.id, 'participant', created) });
  });
  // повторное приглашение: role — judges или participants
  app.post<P<{ role: string; personId: string }>>('/championships/:id/:role/:personId/invite', async (req) => {
    await organizer(req);
    const role = ({ judges: 'judge', participants: 'participant', organizers: 'organizer' } as const)[req.params.role];
    if (!role) throw new AppError(404, 'not_found', 'Не найдено');
    return { invited: await invite(req.params.id, role, await people.inviteTarget(db, req.params.id, role, req.params.personId)) };
  });

  // ---------- организатор: устройство чемпионата ----------
  app.post<P & { Body: { stage: nominations.Stage } }>('/championships/:id/stage', async (req) => {
    const user = await organizer(req);
    return nominations.setStage(db, user.id, req.params.id, req.body?.stage);
  });
  app.get<P>('/championships/:id/disciplines', async (req) => { await organizer(req); return nominations.listDisciplines(db, req.params.id); });
  app.post<P & { Body: { name: string } }>('/championships/:id/disciplines', async (req, reply) => {
    const user = await organizer(req);
    return reply.status(201).send(await nominations.createDiscipline(db, user.id, req.params.id, req.body));
  });
  app.get<P>('/championships/:id/nominations', async (req) => { await organizer(req); return nominations.listNominations(db, req.params.id); });
  app.post<P & { Body: nominations.NewNomination }>('/championships/:id/nominations', async (req, reply) => {
    const user = await organizer(req);
    return reply.status(201).send(await nominations.createNomination(db, user.id, req.params.id, req.body ?? ({} as never)));
  });
  app.put<P<{ nominationId: string }> & { Body: nominations.NewNomination }>('/championships/:id/nominations/:nominationId', async (req) => {
    const user = await organizer(req);
    return nominations.updateNomination(db, user.id, req.params.id, req.params.nominationId, req.body ?? ({} as never));
  });
  app.delete<P<{ nominationId: string }>>('/championships/:id/nominations/:nominationId', async (req) => {
    const user = await organizer(req);
    return nominations.deleteNomination(db, user.id, req.params.id, req.params.nominationId);
  });
  app.delete<P<{ disciplineId: string }>>('/championships/:id/disciplines/:disciplineId', async (req) => {
    const user = await organizer(req);
    return nominations.deleteDiscipline(db, user.id, req.params.id, req.params.disciplineId);
  });
  app.get<P>('/championships/:id/settings', async (req) => { await organizer(req); return nominations.getSettings(db, req.params.id); });
  app.patch<P & { Body: nominations.SettingsPatch }>('/championships/:id/settings', async (req) => {
    const user = await organizer(req);
    return nominations.updateSettings(db, user.id, req.params.id, req.body ?? {});
  });
  app.put<P<{ nominationId: string }> & { Body: { judgeIds: string[] } }>('/championships/:id/nominations/:nominationId/judges', async (req) => {
    const user = await organizer(req);
    return nominations.setNominationJudges(db, user.id, req.params.id, req.params.nominationId, req.body?.judgeIds);
  });

  // ---------- открытое: сведения о чемпионате ----------
  app.get<P>('/championships/:id/public', async (req) => nominations.publicInfo(db, await nominations.championshipId(db, req.params.id)));
  // участник регистрируется сам; ответ одинаковый, новый это человек или уже участник
  app.post<P & { Body: people.Registration }>('/championships/:id/register', async (req) => {
    limit(`register|${req.ip}`, opts.limits?.registerPerIp);
    const id = await nominations.championshipId(db, req.params.id);
    await requireOpenAccess(db, id);
    const person = await people.registerParticipant(db, id, req.body ?? ({} as never));
    if (opts.devLogin) return { ok: true, devToken: await createLoginToken(db, person.userId) };
    await invite(id, 'participant', person);
    return { ok: true };
  });

  // ---------- фото: только тем, кому положено ----------
  app.get<P>('/files/:id', async (req, reply) => {
    const file = await entries.photoFile(db, storage, (await me(req)).id, req.params.id);
    return reply.header('content-type', file.mime).header('cache-control', 'private, max-age=3600').send(file.bytes);
  });

  // ---------- участник: работы ----------
  app.get<P>('/championships/:id/my-entries', async (req) => entries.myEntries(db, (await me(req)).id, req.params.id));
  app.post<P & { Body: { nominationId: string; division?: never } }>('/championships/:id/entries', async (req, reply) =>
    reply.status(201).send(await entries.createEntry(db, (await me(req)).id, req.params.id, req.body ?? ({} as never))));
  app.put<P<{ angleId: string }>>('/entries/:id/photos/:angleId', async (req) =>
    entries.uploadPhoto(db, storage, (await me(req)).id, req.params.id, req.params.angleId, { mime: String(req.headers['content-type'] ?? ''), bytes: req.body as Buffer }));
  app.post<P & { Body: { modelConsent?: boolean } }>('/entries/:id/submit', async (req) => entries.submitEntry(db, (await me(req)).id, req.params.id, req.body ?? {}));
  app.post<P>('/entries/:id/withdraw', async (req) => entries.withdrawEntry(db, (await me(req)).id, req.params.id));

  // ---------- судья: ведомости ----------
  app.get<P>('/championships/:id/judge/entries', async (req) => judging.listForJudge(db, (await me(req)).id, req.params.id));
  app.get<P>('/judge/entries/:id', async (req) => judging.getForJudge(db, (await me(req)).id, req.params.id));
  app.put<P & { Body: judging.SheetInput }>('/judge/entries/:id/sheet', async (req) => judging.saveSheet(db, (await me(req)).id, req.params.id, req.body));
  app.post<P & { Body: judging.SheetInput }>('/judge/entries/:id/sheet/submit', async (req) => judging.submitSheet(db, (await me(req)).id, req.params.id, req.body));
  app.post<P & { Body: { recused: boolean } }>('/judge/entries/:id/recuse', async (req) => judging.recuse(db, (await me(req)).id, req.params.id, req.body?.recused !== false));

  // ---------- организатор: работы, оценки, места, призы ----------
  app.get<P>('/championships/:id/entries', async (req) => { await organizer(req); return org.listEntries(db, req.params.id); });
  app.get<P>('/championships/:id/progress', async (req) => { await organizer(req); return org.judgingProgress(db, req.params.id); });
  app.get<P<{ entryId: string }>>('/championships/:id/entries/:entryId', async (req) => { await organizer(req); return org.getEntry(db, req.params.id, req.params.entryId); });
  app.put<P<{ entryId: string }> & { Body: { place: number | null } }>('/championships/:id/entries/:entryId/place', async (req) => {
    const user = await organizer(req);
    return org.setManualPlace(db, user.id, req.params.id, req.params.entryId, req.body?.place ?? null);
  });
  app.patch<P<{ sheetId: string }> & { Body: judging.SheetInput }>('/championships/:id/sheets/:sheetId', async (req) => {
    const user = await organizer(req);
    return org.editSheet(db, user.id, req.params.id, req.params.sheetId, req.body);
  });
  app.put<P<{ participantId: string }> & { Body: { paid: boolean } }>('/championships/:id/participants/:participantId/paid', async (req) => {
    const user = await organizer(req);
    return org.setPaid(db, user.id, req.params.id, req.params.participantId, req.body?.paid !== false);
  });
  app.get<P>('/championships/:id/special-prizes', async (req) => { await organizer(req); return org.listSpecialPrizes(db, req.params.id); });
  app.post<P & { Body: { entryId: string; judgeId?: string; title?: string } }>('/championships/:id/special-prizes', async (req, reply) => {
    const user = await organizer(req);
    return reply.status(201).send(await org.addSpecialPrize(db, user.id, req.params.id, req.body ?? ({} as never)));
  });
  app.delete<P<{ prizeId: string }>>('/championships/:id/special-prizes/:prizeId', async (req) => {
    const user = await organizer(req);
    return org.removeSpecialPrize(db, user.id, req.params.id, req.params.prizeId);
  });

  // ---------- итоги ----------
  app.get<P>('/championships/:id/results', async (req) => { await organizer(req); return results.organizerResults(db, req.params.id); });
  // публичная таблица: без входа, только после публикации, только номера работ
  app.get<P>('/championships/:id/public-results', async (req) => results.publicResults(db, await nominations.championshipId(db, req.params.id)));

  return app;
}
