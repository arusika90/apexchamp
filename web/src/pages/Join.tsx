// Открытая страница чемпионата: описание, даты, номинации и регистрация участника. Вход не нужен.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Division, type Me, type PublicInfo } from '../api';
import { num, t } from '../i18n';
import { ErrorNote, Field, Loading, useAction, useData } from '../ui';

const DIVISIONS: Division[] = ['junior', 'master', 'expert'];
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null);

export function Join({ me }: { me: Me | null }) {
  const { champ = '' } = useParams();
  const info = useData(() => api.get<PublicInfo>(`/championships/${champ}/public`), [champ]);
  if (!info.data) return info.error ? <div className="empty">{t('join.notFound')}</div> : <Loading />;
  const c = info.data;
  const mine = me?.championships.find((x) => x.id === c.id);
  const dates: [string, string | null][] = [[t('set.submitUntil'), date(c.submitUntil)], [t('set.judgingUntil'), date(c.judgingUntil)], [t('set.announceAt'), date(c.announceAt)]];
  return (
    <>
      <div className="page-head">
        <div className="col" style={{ gap: 8, alignItems: 'flex-start' }}><h1>{c.name}</h1><span className="chip">{t(`stage.${c.stage}`)}</span></div>
      </div>
      <div className="two-col">
        <div className="main stack">
          {(c.about || dates.some(([, v]) => v) || c.contact) && (
            <section className="card stack" style={{ gap: 12 }}>
              {c.about && <p style={{ whiteSpace: 'pre-wrap' }}>{c.about}</p>}
              {dates.filter(([, v]) => v).map(([label, v]) => <div className="row-between" key={label}><span className="muted">{label}</span><b>{v}</b></div>)}
              {c.contact && <div className="row-between"><span className="muted">{t('join.contact')}</span><b>{c.contact}</b></div>}
            </section>
          )}
          <section className="card stack" style={{ gap: 12 }}>
            <h3>{t('org.tab.nominations')}</h3>
            {c.disciplines.map((d) => (
              <div key={d.id} className="col" style={{ gap: 4 }}>
                <b className="small muted">{d.name}</b>
                {c.nominations.filter((n) => n.disciplineId === d.id).map((n) => (
                  <div className="row-between" key={n.id}><span>{n.name}</span><span className="small muted">{t('org.nom.max')} {num(n.max)} · {t('org.entries.photos')}: {n.angles.length}</span></div>
                ))}
              </div>
            ))}
            {c.nominations.length === 0 && <span className="small muted">{t('join.noNominations')}</span>}
          </section>
          {c.stage === 'published' && <Link className="btn primary" style={{ alignSelf: 'flex-start' }} to={`/results/${c.slug}`}>{t('results.title')}</Link>}
        </div>
        <aside className="side">
          {mine ? (
            <section className="card stack" style={{ gap: 12 }}>
              <h3>{t('join.already')}</h3>
              <Link className="btn primary" to={`/c/${c.id}/${mine.role}`}>{t('home.open')}</Link>
            </section>
          ) : c.stage === 'submission' && c.selfRegistration ? <Register champ={c} /> : (
            <section className="card stack" style={{ gap: 12 }}>
              <h3>{t('join.closedTitle')}</h3>
              <p className="small muted">{t('join.closed')}</p>
              {!me && <Link className="btn" to="/login">{t('login.title')}</Link>}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function Register({ champ }: { champ: PublicInfo }) {
  const [f, setF] = useState({ name: '', email: '', division: 'junior' as Division, country: '', instagram: '', consent: false });
  const [sent, setSent] = useState(false);
  const { run, error, busy } = useAction();
  const navigate = useNavigate();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const res = await api.post<{ ok: boolean; devToken?: string }>(`/championships/${champ.id}/register`, f);
      if (res.devToken) navigate(`/verify/${res.devToken}`); else setSent(true);
    });
  };
  if (sent) {
    return <section className="card peach stack" style={{ gap: 8 }}><h3>{t('join.sentTitle')}</h3><p className="small">{t('join.sent')} <b>{f.email}</b></p></section>;
  }
  return (
    <form className="card stack" style={{ gap: 12 }} onSubmit={submit}>
      <h3>{t('join.title')}</h3>
      <Field label={t('org.people.name')}><input className="input" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label={t('org.people.email')}>
        <input className="input" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <span className="xs muted">{t('join.emailHint')}</span>
      </Field>
      <Field label={t('org.people.division')}>
        <select className="input" value={f.division} onChange={(e) => setF({ ...f, division: e.target.value as Division })}>
          {DIVISIONS.map((d) => <option key={d} value={d}>{t(`division.${d}`)}</option>)}
        </select>
      </Field>
      <Field label={t('org.people.country')} optional><input className="input" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} /></Field>
      <Field label="Instagram" optional><input className="input" value={f.instagram} onChange={(e) => setF({ ...f, instagram: e.target.value })} /></Field>
      <label className="check" style={{ alignItems: 'flex-start' }}>
        <input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
        <span className="small">{t('join.consent')}</span>
      </label>
      <ErrorNote text={error} />
      <button className="btn primary" disabled={busy}>{t('join.submit')}</button>
      <Link className="small" to="/login">{t('join.haveAccount')}</Link>
    </form>
  );
}
