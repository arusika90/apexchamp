// Работы участников: создать, загрузить фото по ракурсам, подать на судейство, посмотреть свои оценки.
import { randomUUID } from 'node:crypto';
import type { Db, Queryable } from '../db.ts';
import { badRequest, conflict, forbidden, notFound } from '../errors.ts';
import type { Division } from '../domain/scoring.ts';
import type { Storage } from '../storage.ts';
import { audit, championship } from './nominations.ts';
import { computeResults } from './results.ts';

const DIVISIONS: Division[] = ['junior', 'master', 'expert'];
const IMAGE = /^image\/(jpeg|png|webp)$/;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

async function participantOf(q: Queryable, userId: string, championshipId: string) {
  const rows = await q.query<{ id: string; division: Division | null }>('select id, division from participants where user_id = $1 and championship_id = $2', [userId, championshipId]);
  if (!rows[0]) throw forbidden();
  return rows[0];
}

/** Работа участника; чужую работу не отдаём, как будто её нет. */
async function ownEntry(q: Queryable, userId: string, entryId: string) {
  const rows = await q.query<any>(
    `select e.id, e.championship_id as "championshipId", e.nomination_id as "nominationId", e.code, e.status, e.division
     from entries e join participants p on p.id = e.participant_id where e.id = $1 and p.user_id = $2`, [entryId, userId]);
  if (!rows[0]) throw notFound('Работа');
  return rows[0];
}

/** Участник создаёт работу в номинации. Номер присваивается сам: начало номера номинации + порядковый номер. */
export async function createEntry(db: Db, userId: string, championshipId: string, input: { nominationId: string; division?: Division }) {
  return db.tx(async (q) => {
    const c = await championship(q, championshipId);
    if (c.stage !== 'submission') throw conflict('submission_closed', 'Приём работ сейчас закрыт');
    const p = await participantOf(q, userId, championshipId);
    const division = input?.division ?? p.division;
    if (!division || !DIVISIONS.includes(division)) throw badRequest('division_required', 'Укажите категорию: junior, master или expert');
    const nom = await q.query<{ code_prefix: string }>('select code_prefix from nominations where id = $1 and championship_id = $2', [input?.nominationId, championshipId]);
    if (!nom[0]) throw badRequest('bad_nomination', 'Номинация не из этого чемпионата');
    let n = 101 + (await q.query('select 1 from entries where nomination_id = $1', [input.nominationId])).length;
    let code = `${nom[0].code_prefix}${n}`;
    while ((await q.query('select 1 from entries where championship_id = $1 and code = $2', [championshipId, code])).length) code = `${nom[0].code_prefix}${++n}`;
    const id = randomUUID();
    await q.query('insert into entries (id, championship_id, nomination_id, participant_id, code, division) values ($1, $2, $3, $4, $5, $6)',
      [id, championshipId, input.nominationId, p.id, code, division]);
    await audit(q, championshipId, userId, 'entry.created', 'entry', id, { code });
    return { id, code, nominationId: input.nominationId, division, status: 'draft' };
  });
}

/** Фото одного ракурса. Повторная загрузка заменяет прежнее фото. Менять можно, пока идёт приём и работа не подана. */
export async function uploadPhoto(db: Db, storage: Storage, userId: string, entryId: string, angleId: string, file: { mime: string; bytes: Buffer }) {
  if (!IMAGE.test(file.mime)) throw badRequest('bad_image', 'Нужна картинка JPEG, PNG или WebP');
  if (!file.bytes?.length) throw badRequest('empty_file', 'Файл пустой');
  if (file.bytes.length > MAX_PHOTO_BYTES) throw badRequest('file_too_big', 'Фото больше 8 МБ');
  const entry = await ownEntry(db, userId, entryId);
  const c = await championship(db, entry.championshipId);
  if (c.stage !== 'submission' || entry.status !== 'draft') throw conflict('entry_locked', 'Фото можно менять только у черновика, пока идёт приём работ');
  const angle = await db.query('select 1 from nomination_angles where id = $1 and nomination_id = $2', [angleId, entry.nominationId]);
  if (!angle.length) throw badRequest('bad_angle', 'Ракурс не из этой номинации');
  const fileId = randomUUID();
  const key = `entries/${entry.championshipId}/${entry.id}/${fileId}.${file.mime.split('/')[1]}`;
  await storage.put(key, file.bytes, file.mime); // сначала файл, потом запись о нём
  await db.tx(async (q) => {
    await q.query('insert into files (id, storage_key, mime, size_bytes, uploaded_by) values ($1, $2, $3, $4, $5)', [fileId, key, file.mime, file.bytes.length, userId]);
    await q.query(
      `insert into entry_photos (id, entry_id, angle_id, file_id) values ($1, $2, $3, $4)
       on conflict (entry_id, angle_id) do update set file_id = excluded.file_id, created_at = now()`, [randomUUID(), entry.id, angleId, fileId]);
  });
  return { angleId, fileId };
}

/** Подать работу на судейство: нужны фото всех ракурсов номинации и подтверждение согласия модели. */
export async function submitEntry(db: Db, userId: string, entryId: string, input: { modelConsent?: boolean } = {}) {
  if (input?.modelConsent !== true) throw badRequest('model_consent_required', 'Подтвердите, что модель согласна на публикацию фото');
  return db.tx(async (q) => {
    const entry = await ownEntry(q, userId, entryId);
    const c = await championship(q, entry.championshipId);
    if (c.stage !== 'submission') throw conflict('submission_closed', 'Приём работ сейчас закрыт');
    if (entry.status !== 'draft') throw conflict('already_submitted', 'Работа уже подана');
    const missing = await q.query<{ name: string }>(
      `select a.name from nomination_angles a where a.nomination_id = $1
       and not exists (select 1 from entry_photos p where p.entry_id = $2 and p.angle_id = a.id) order by a.sort`, [entry.nominationId, entry.id]);
    if (missing.length) throw conflict('photos_missing', `Не хватает фото: ${missing.map((m) => m.name).join(', ')}`);
    await q.query(`update entries set status = 'submitted', submitted_at = now(), model_consent_at = now() where id = $1`, [entry.id]);
    await audit(q, entry.championshipId, userId, 'entry.submitted', 'entry', entry.id, { code: entry.code });
    return { id: entry.id, code: entry.code, status: 'submitted' };
  });
}

/** Вернуть поданную работу в черновик, пока идёт приём. */
export async function withdrawEntry(db: Db, userId: string, entryId: string) {
  return db.tx(async (q) => {
    const entry = await ownEntry(q, userId, entryId);
    const c = await championship(q, entry.championshipId);
    if (c.stage !== 'submission') throw conflict('submission_closed', 'Приём работ закрыт, работу уже нельзя вернуть в черновик');
    await q.query(`update entries set status = 'draft', submitted_at = null where id = $1`, [entry.id]);
    return { id: entry.id, code: entry.code, status: 'draft' };
  });
}

/**
 * Фото работы. Его получают: организатор чемпионата, автор работы и судьи этой номинации.
 * Остальным отвечаем «не найдено», как будто файла нет.
 */
export async function photoFile(q: Queryable, storage: Storage, userId: string, fileId: string) {
  const rows = await q.query<{ key: string; mime: string }>(
    `select f.storage_key as key, f.mime
     from files f join entry_photos ph on ph.file_id = f.id join entries e on e.id = ph.entry_id
     where f.id = $1 and (
       exists (select 1 from organizers o where o.championship_id = e.championship_id and o.user_id = $2)
       or exists (select 1 from participants p where p.id = e.participant_id and p.user_id = $2)
       or exists (select 1 from judges j join nomination_judges nj on nj.judge_id = j.id
                  where j.user_id = $2 and nj.nomination_id = e.nomination_id and e.status = 'submitted'))`, [fileId, userId]);
  if (!rows[0]) throw notFound('Файл');
  return { mime: rows[0].mime, bytes: await storage.get(rows[0].key) };
}

/**
 * Работы участника с оценками. Правило эксперта: оценки и комментарии судей видны по мере судейства,
 * судьи обезличены («Судья 1»), процент и место — только после публикации итогов.
 */
export async function myEntries(q: Queryable, userId: string, championshipId: string) {
  const p = await participantOf(q, userId, championshipId);
  const c = await championship(q, championshipId);
  const entries = await q.query<any>(
    `select e.id, e.code, e.nomination_id as "nominationId", e.division, e.status from entries e where e.participant_id = $1 order by e.created_at`, [p.id]);
  const results = c.stage === 'published' ? await computeResults(q, championshipId) : null;
  const out = [];
  for (const e of entries) {
    const photos = await q.query('select angle_id as "angleId", file_id as "fileId" from entry_photos where entry_id = $1', [e.id]);
    const sheets = c.stage === 'judging' || c.stage === 'published'
      ? await q.query<any>(`select id, penalty::float as penalty, comment from score_sheets where entry_id = $1 and status = 'submitted' order by judge_id`, [e.id])
      : [];
    const judges = [];
    for (const [i, s] of sheets.entries()) {
      const scores = await q.query('select criterion_id as "criterionId", points::float as points from scores where sheet_id = $1', [s.id]);
      judges.push({ label: `Судья ${i + 1}`, scores, penalty: s.penalty, comment: s.comment });
    }
    const r = results?.entries.find((x) => x.id === e.id);
    out.push({ ...e, photos, judges, percent: r?.percent ?? null, place: r?.place ?? null });
  }
  return out;
}
