// Общие кирпичики экранов: каркас страницы, загрузка данных, поле формы, фото с проверкой прав.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type Me } from './api';
import { t } from './i18n';

/** Загружает данные и умеет перезагрузить их после действия. */
export function useData<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(() => load().then((d) => { setData(d); setError(null); }).catch((e: ApiError) => setError(e.message)), deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}

/** Выполняет действие и показывает ошибку сервера рядом с кнопкой, а не молча. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await fn(); return true; } catch (e) { setError((e as ApiError).message); return false; } finally { setBusy(false); }
  };
  return { run, error, busy };
}

export function Shell({ me, onLogout, children }: { me: Me | null; onLogout: () => void; children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <Link className="logo" to="/"><span className="wordmark">apex<span>champ</span></span></Link>
          <div className="user">
            {me && <span className="small muted">{me.user.name}</span>}
            {me && <button className="btn s" onClick={onLogout}>{t('app.logout')}</button>}
          </div>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}

export const Loading = () => <p className="muted">{t('app.loading')}</p>;
export const ErrorNote = ({ text }: { text: string | null }) => (text ? <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{text}</p> : null);

export function Field({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">{label}{optional && <span className="opt"> {t('app.optional')}</span>}</span>
      {children}
    </label>
  );
}

/** Фото работы. Сервер отдаёт его только тем, кому положено, поэтому грузим с токеном. */
export function Photo({ fileId, alt }: { fileId: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    api.fileUrl(fileId).then((u) => { made = u; if (alive) setUrl(u); }).catch(() => undefined);
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [fileId]);
  return url ? <img src={url} alt={alt} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 12 }} /> : <div className="photo" aria-label={alt} />;
}
