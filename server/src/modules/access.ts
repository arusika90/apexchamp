// Права. Единственное место, где решается, кто что может.
// Экраны могут прятать кнопки, но правда — здесь: каждое действие сервера сначала спрашивает эти функции.
import type { Queryable } from '../db.ts';
import { AppError, forbidden } from '../errors.ts';

export type Role = 'organizer' | 'judge' | 'participant';
const TABLE: Record<Role, string> = { organizer: 'organizers', judge: 'judges', participant: 'participants' };

export async function isPlatformAdmin(q: Queryable, userId: string): Promise<boolean> {
  return (await q.query('select 1 from platform_admins where user_id = $1', [userId])).length > 0;
}

/** Роли человека в конкретном чемпионате. В другом чемпионате у него могут быть другие роли или никаких. */
export async function rolesIn(q: Queryable, userId: string, championshipId: string): Promise<Role[]> {
  const out: Role[] = [];
  for (const role of Object.keys(TABLE) as Role[]) {
    const rows = await q.query(`select 1 from ${TABLE[role]} where user_id = $1 and championship_id = $2`, [userId, championshipId]);
    if (rows.length) out.push(role);
  }
  return out;
}

export async function requirePlatformAdmin(q: Queryable, userId: string): Promise<void> {
  if (!(await isPlatformAdmin(q, userId))) throw forbidden();
}

/** Организатор этого чемпионата. Владелец платформы сюда не проходит: внутрь чемпионата он заходит отдельным действием с записью в журнал. */
export async function requireOrganizer(q: Queryable, userId: string, championshipId: string): Promise<void> {
  if (!(await rolesIn(q, userId, championshipId)).includes('organizer')) throw forbidden();
}

/** Доступ к чемпионату открыт: не приостановлен владельцем платформы и срок не вышел. Проверяется перед любым изменением. */
export async function requireOpenAccess(q: Queryable, championshipId: string): Promise<void> {
  const rows = await q.query<{ closed: boolean }>(
    `select (access_status in ('paused', 'expired') or (access_until is not null and access_until < current_date)) as closed
     from championships where id = $1`, [championshipId]);
  if (rows[0]?.closed) throw new AppError(403, 'access_closed', 'Доступ к чемпионату приостановлен. Напишите владельцу платформы.');
}
