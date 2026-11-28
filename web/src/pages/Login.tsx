// Вход по ссылке из письма.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, session } from '../api';
import { t } from '../i18n';
import { ErrorNote, Field, Loading, useAction } from '../ui';

export function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { run, error, busy } = useAction();
  const navigate = useNavigate();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const res = await api.post<{ ok: boolean; devToken?: string }>('/auth/request-link', { email });
      // На своём компьютере сервер отдаёт токен сразу (DEV_LOGIN=1), чтобы не настраивать почту.
      if (res.devToken) navigate(`/verify/${res.devToken}`);
      else setSent(true);
    });
  };

  return (
    <form className="card stack" style={{ maxWidth: 440, margin: '40px auto', gap: 16 }} onSubmit={submit}>
      <h1>{t('login.title')}</h1>
      <p className="muted">{t('login.lead')}</p>
      {sent ? <p className="card peach pad-s small">{t('login.sent')}</p> : (
        <>
          <Field label={t('login.email')}>
            <input className="input" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <ErrorNote text={error} />
          <button className="btn primary" disabled={busy}>{t('login.send')}</button>
        </>
      )}
    </form>
  );
}

export function Verify({ onDone }: { onDone: () => Promise<void> }) {
  const { token } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const sent = useRef<string | undefined>(undefined);
  useEffect(() => {
    // ссылка одноразовая: второй запрос с тем же токеном сервер отклонит, поэтому на каждый токен — ровно один запрос
    if (sent.current === token) return;
    sent.current = token;
    api.post<{ sessionToken: string }>('/auth/verify', { token })
      .then(async (res) => { session.set(res.sessionToken); await onDone(); navigate('/', { replace: true }); })
      .catch((e) => setError(e.message));
    // ссылка одноразовая: проверяем один раз при открытии
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  return <div className="card" style={{ maxWidth: 440, margin: '40px auto' }}>{error ? <ErrorNote text={error} /> : <Loading />}</div>;
}
