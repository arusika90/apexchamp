// Единственное место, где экраны разговаривают с сервером.
// Все запросы идут на /api; токен сессии хранится в браузере и подставляется в заголовок.

const TOKEN_KEY = 'apexchamp.session';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const session = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function request<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const token = session.get();
  const isFile = body instanceof Blob;
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined && !isFile ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.error ?? 'unknown', data.message ?? 'Что-то пошло не так');
  }
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown = {}) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown = {}) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
  /** Загрузка фото: тело запроса — сам файл. */
  upload: <T>(path: string, file: File) => request<T>('PUT', path, file, { 'content-type': file.type }),
  /** Фото отдаются только с токеном, поэтому получаем их как данные и показываем через временную ссылку. */
  async fileUrl(fileId: string): Promise<string> {
    const res = await fetch(`/api/files/${fileId}`, { headers: { authorization: `Bearer ${session.get()}` } });
    if (!res.ok) throw new ApiError(res.status, 'file', 'Не удалось загрузить фото');
    return URL.createObjectURL(await res.blob());
  },
};

// ---------- то, что возвращает сервер ----------

export type Role = 'organizer' | 'judge' | 'participant';
export type Stage = 'setup' | 'submission' | 'judging' | 'published';
export type Division = 'junior' | 'master' | 'expert';

export interface Me {
  user: { id: string; name: string; email: string };
  platformAdmin: boolean;
  championships: { id: string; slug: string; name: string; stage: Stage; role: Role }[];
}
export type Plan = 'trial' | 'judging' | 'full';
export type AccessStatus = 'draft' | 'trial' | 'active' | 'paused' | 'expired';
export interface PlatformChampionship {
  id: string; slug: string; name: string; stage: Stage; plan: Plan; accessStatus: AccessStatus; accessUntil: string | null;
  judges: number; participants: number; entries: number;
  organizers: { id: string; name: string; email: string; invite: 'pending' | 'confirmed' }[];
}
export interface Criterion { id: string; group: string | null; name: string; hint: string | null; maxPoints: number }
export interface Angle { id: string; name: string; hint: string | null }
export interface Nomination {
  id: string; disciplineId: string; name: string; codePrefix: string; max: number;
  penaltyMax: number; penaltyHint: string | null; criteria: Criterion[]; angles: Angle[]; judgeIds: string[];
}
export interface Discipline { id: string; name: string }
export interface Settings {
  id: string; slug: string; name: string; about: string | null; contact: string | null; stage: Stage;
  plan: Plan; accessStatus: AccessStatus; accessUntil: string | null;
  submitUntil: string | null; judgingUntil: string | null; announceAt: string | null;
  tieRule: 'shift' | 'share'; grandPrixMinContenders: number; thresholds: Record<Division, number[]>; selfRegistration: boolean;
}
export interface PublicInfo {
  id: string; slug: string; name: string; stage: Stage; about: string | null; contact: string | null;
  submitUntil: string | null; judgingUntil: string | null; announceAt: string | null; selfRegistration: boolean;
  disciplines: { id: string; name: string }[];
  nominations: { id: string; disciplineId: string; name: string; max: number; angles: Angle[] }[];
}
export interface Person { id: string; name: string; email: string; invite: 'pending' | 'confirmed'; country?: string | null }
export interface Judge extends Person { nominations: number }
export interface Participant extends Person { division: Division | null; paid: boolean; freeEntry: boolean; entries: number; instagram: string | null }
export interface Photo { angleId: string; fileId: string }
export interface Sheet { id: string; status: 'draft' | 'submitted' | 'recused'; penalty: number; comment: string | null; scores: Record<string, number> }
export interface JudgeEntryRow { id: string; code: string; division: Division; nomination: string; sheet: 'none' | 'draft' | 'submitted' | 'recused' }
export interface JudgeEntry {
  id: string; code: string; division: Division; editable: boolean; photos: Photo[]; sheet: Sheet | null;
  nomination: { id: string; name: string; max: number; penaltyMax: number; penaltyHint: string | null; criteria: Criterion[]; angles: Angle[] };
}
export interface MyEntry {
  id: string; code: string; nominationId: string; division: Division; status: 'draft' | 'submitted' | 'withdrawn';
  photos: Photo[]; percent: number | null; place: number | null;
  judges: { label: string; scores: { criterionId: string; points: number }[]; penalty: number; comment: string | null }[];
}
export interface OrgSheet extends Sheet {
  judgeId: string; judge: string;
  changes: { field: 'points' | 'penalty' | 'comment' | 'status'; criterionId: string | null; from: string | null; to: string | null; at: string; by: string }[];
}
export interface OrgEntry {
  id: string; code: string; status: 'draft' | 'submitted' | 'withdrawn'; division: Division; nominationId: string;
  participant: string; sheets: OrgSheet[]; photos: Photo[];
}
export interface OrgEntryRow { id: string; code: string; status: 'draft' | 'submitted' | 'withdrawn'; nomination: string; participant: string; photos: number }
export interface SpecialPrize { id: string; code: string; title: string | null; from: string | null }
export interface JudgeProgress { id: string; name: string; assigned: number; submitted: number; drafts: number; recused: number }
export interface ResultRow { id: string; code: string; nominationId: string; division: Division; percent: number | null; place: number | null; manual: boolean; sheets: number; spread: number; participant?: string }
export interface Results {
  entries: ResultRow[];
  grandPrix: { disciplineId: string; discipline: string; awarded: boolean; rows: { participant?: string; sum: number; winner: boolean }[] }[];
}
