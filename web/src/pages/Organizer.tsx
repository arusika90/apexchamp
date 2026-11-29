// Кабинет организатора: этап, судьи, участники, номинации, работы и итоги.
import { useState, type FormEvent } from 'react';
import { Link, NavLink, Route, Routes, useParams } from 'react-router-dom';
import { api, type JudgeProgress, type OrgEntryRow, type Division, type Judge, type Participant, type PublicInfo, type Results, type Stage } from '../api';
import { num, t, type Key } from '../i18n';
import { ErrorNote, Field, Loading, useAction, useData } from '../ui';
import { Nominations, Settings } from './OrganizerSetup';
import { OrganizerEntry } from './OrganizerEntry';

const DIVISIONS: Division[] = ['junior', 'master', 'expert'];

export function Organizer() {
  const { champId = '' } = useParams();
  const info = useData(() => api.get<PublicInfo>(`/championships/${champId}/public`), [champId]);
  if (!info.data) return info.error ? <ErrorNote text={info.error} /> : <Loading />;
  const base = `/c/${champId}/organizer`;
  const tabs: [string, Key][] = [['', 'org.tab.overview'], ['judges', 'org.tab.judges'], ['participants', 'org.tab.participants'], ['nominations', 'org.tab.nominations'], ['entries', 'org.tab.entries'], ['settings', 'org.tab.settings']];
  return (
    <>
      <div className="page-head">
        <div className="col" style={{ gap: 8, alignItems: 'flex-start' }}><h1>{info.data.name}</h1><span className="chip">{t(`stage.${info.data.stage}`)}</span></div>
      </div>
      <nav className="tabs">
        {tabs.map(([path, key]) => <NavLink key={path} end={path !== 'entries'} to={`${base}/${path}`} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>{t(key)}</NavLink>)}
      </nav>
      <Routes>
        <Route index element={<Overview champId={champId} info={info.data} onChange={info.reload} />} />
        <Route path="judges" element={<Judges champId={champId} />} />
        <Route path="participants" element={<Participants champId={champId} />} />
        <Route path="nominations" element={<Nominations champId={champId} />} />
        <Route path="entries" element={<Entries champId={champId} info={info.data} />} />
        <Route path="entries/:entryId" element={<OrganizerEntry stage={info.data.stage} />} />
        <Route path="settings" element={<Settings champId={champId} onChange={info.reload} />} />
      </Routes>
    </>
  );
}

// Какие переходы этапа доступны с каждого этапа и как называется кнопка.
const MOVES: Record<Stage, [Stage, Key, boolean][]> = {
  setup: [['submission', 'org.stage.toSubmission', true]],
  submission: [['judging', 'org.stage.toJudging', true]],
  judging: [['published', 'org.stage.toPublished', true], ['submission', 'org.stage.reopen', false]],
  published: [['judging', 'org.stage.unpublish', false]],
};

function Overview({ champId, info, onChange }: { champId: string; info: PublicInfo; onChange: () => void }) {
  const stage = info.stage;
  const { run, error, busy } = useAction();
  const progress = useData(() => api.get<JudgeProgress[]>(`/championships/${champId}/progress`), [champId, stage]);
  const site = `${window.location.origin}${window.location.pathname}#`;
  const publicUrl = `${site}/results/${info.slug}`;
  const joinUrl = `${site}/join/${info.slug}`;
  return (
    <div className="grid-2">
      <section className="card stack" style={{ gap: 12 }}>
        <h3>{t('org.stage.title')}</h3>
        <p className="muted">{t(`stage.${stage}`)}</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {MOVES[stage].map(([to, key, primary]) => (
            <button key={to} className={`btn ${primary ? 'primary' : ''}`} disabled={busy}
              onClick={() => run(async () => { await api.post(`/championships/${champId}/stage`, { stage: to }); onChange(); })}>{t(key)}</button>
          ))}
        </div>
        <ErrorNote text={error} />
      </section>
      <section className="card stack" style={{ gap: 10 }}>
        <h3>{t('org.progress.title')}</h3>
        {progress.data?.length === 0 && <span className="small muted">{t('org.progress.none')}</span>}
        {progress.data?.map((j) => {
          const need = j.assigned - j.recused;
          return (
            <div key={j.id} className="col" style={{ gap: 4 }}>
              <div className="row-between"><span className="small"><b>{j.name}</b></span>
                <span className="small muted">{j.submitted} {t('org.progress.of')} {need}{j.drafts > 0 && ` · ${j.drafts} ${t('org.progress.drafts')}`}{j.recused > 0 && ` · ${t('org.progress.recused')}: ${j.recused}`}</span></div>
              <div className="bar thin"><i style={{ width: `${need ? Math.round((j.submitted / need) * 100) : 0}%` }} /></div>
            </div>
          );
        })}
      </section>
      <section className="card stack" style={{ gap: 8 }}>
        <h3>{t('org.join.title')}</h3>
        <span className="small muted">{info.selfRegistration ? t('org.join.hint') : t('org.join.off')}</span>
        <a className="small" href={joinUrl} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>{joinUrl}</a>
      </section>
      <section className="card stack" style={{ gap: 8 }}>
        <h3>{t('org.public.title')}</h3>
        <span className="small muted">{t('org.public.hint')}</span>
        <a className="small" href={publicUrl} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>{publicUrl}</a>
      </section>
    </div>
  );
}

/** Состояние приглашения и кнопка «отправить ещё раз», пока человек не вошёл. */
function Invite({ champId, role, person }: { champId: string; role: 'judges' | 'participants'; person: { id: string; invite: 'pending' | 'confirmed' } }) {
  const { run, error, busy } = useAction();
  const [sent, setSent] = useState<boolean | null>(null);
  const resend = () => run(async () => setSent((await api.post<{ invited: boolean }>(`/championships/${champId}/${role}/${person.id}/invite`)).invited));
  return (
    <span className="col" style={{ gap: 4, alignItems: 'flex-start' }}>
      <span className={`chip ${person.invite === 'confirmed' ? 'ok' : 'warn'}`}>{t(`invite.${person.invite}`)}</span>
      {person.invite === 'pending' && sent === null && <button className="btn xs" disabled={busy} onClick={resend}>{t('invite.resend')}</button>}
      {sent !== null && <span className="xs muted" role="status">{sent ? t('invite.sent') : t('invite.failed')}</span>}
      <ErrorNote text={error} />
    </span>
  );
}

function Judges({ champId }: { champId: string }) {
  const list = useData(() => api.get<Judge[]>(`/championships/${champId}/judges`), [champId]);
  const [form, setForm] = useState({ name: '', email: '', country: '' });
  const { run, error, busy } = useAction();
  const add = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await api.post(`/championships/${champId}/judges`, form); setForm({ name: '', email: '', country: '' }); await list.reload(); });
  };
  if (!list.data) return list.error ? <ErrorNote text={list.error} /> : <Loading />;
  return (
    <div className="two-col">
      <section className="main card flat">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t('org.people.name')}</th><th>{t('org.people.email')}</th><th>{t('org.tab.nominations')}</th><th>{t('org.people.invite')}</th></tr></thead>
          <tbody>{list.data.map((j) => (
            <tr key={j.id}><td><b>{j.name}</b></td><td className="small">{j.email}</td><td>{j.nominations}</td>
              <td><Invite champId={champId} role="judges" person={j} /></td></tr>
          ))}</tbody>
        </table></div>
        {list.data.length === 0 && <div className="empty">{t('app.empty')}</div>}
      </section>
      <aside className="side">
        <form className="card stack" style={{ gap: 12 }} onSubmit={add}>
          <h3>{t('org.people.addJudge')}</h3>
          <Field label={t('org.people.name')}><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t('org.people.email')}><input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={t('org.people.country')} optional><input className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></Field>
          <ErrorNote text={error} />
          <button className="btn primary" disabled={busy}>{t('app.add')}</button>
        </form>
      </aside>
    </div>
  );
}

function Participants({ champId }: { champId: string }) {
  const list = useData(() => api.get<Participant[]>(`/championships/${champId}/participants`), [champId]);
  const [form, setForm] = useState({ name: '', email: '', country: '', division: 'junior' as Division });
  const { run, error, busy } = useAction();
  const add = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await api.post(`/championships/${champId}/participants`, form); setForm({ name: '', email: '', country: '', division: 'junior' }); await list.reload(); });
  };
  const setPaid = (p: Participant) => run(async () => { await api.put(`/championships/${champId}/participants/${p.id}/paid`, { paid: !p.paid }); await list.reload(); });
  if (!list.data) return list.error ? <ErrorNote text={list.error} /> : <Loading />;
  return (
    <div className="two-col">
      <section className="main card flat">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t('org.people.name')}</th><th>{t('org.people.division')}</th><th>{t('org.tab.entries')}</th><th>{t('org.people.invite')}</th><th>{t('org.people.paid')}</th></tr></thead>
          <tbody>{list.data.map((p) => (
            <tr key={p.id}>
              <td><b>{p.name}</b><div className="xs muted">{p.email}</div></td>
              <td>{p.division ? t(`division.${p.division}`) : '—'}</td><td>{p.entries}</td>
              <td><Invite champId={champId} role="participants" person={p} /></td>
              <td><button className="btn xs" disabled={busy} onClick={() => setPaid(p)}>{p.paid ? t('org.people.unmarkPaid') : t('org.people.markPaid')}</button></td>
            </tr>
          ))}</tbody>
        </table></div>
        {list.data.length === 0 && <div className="empty">{t('app.empty')}</div>}
      </section>
      <aside className="side">
        <form className="card stack" style={{ gap: 12 }} onSubmit={add}>
          <h3>{t('org.people.addParticipant')}</h3>
          <Field label={t('org.people.name')}><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t('org.people.email')}><input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={t('org.people.division')}>
            <select className="input" value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value as Division })}>
              {DIVISIONS.map((d) => <option key={d} value={d}>{t(`division.${d}`)}</option>)}
            </select>
          </Field>
          <Field label={t('org.people.country')} optional><input className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></Field>
          <ErrorNote text={error} />
          <button className="btn primary" disabled={busy}>{t('app.add')}</button>
        </form>
      </aside>
    </div>
  );
}

function Entries({ champId, info }: { champId: string; info: PublicInfo }) {
  const res = useData(() => api.get<Results>(`/championships/${champId}/results`), [champId]);
  const all = useData(() => api.get<OrgEntryRow[]>(`/championships/${champId}/entries`), [champId]);
  const { run, error, busy } = useAction();
  if (!res.data) return res.error ? <ErrorNote text={res.error} /> : <Loading />;
  const drafts = (all.data ?? []).filter((d) => d.status !== 'submitted');
  const nomName = (id: string) => info.nominations.find((n) => n.id === id)?.name ?? '';
  const place = (p: number | null) => (p == null ? t('org.entries.notScored') : p === 0 ? t('org.entries.noPlace') : String(p));
  const setPlace = (id: string, value: string) => run(async () => {
    await api.put(`/championships/${champId}/entries/${id}/place`, { place: value === '' ? null : Number(value) });
    await res.reload();
  });
  return (
    <div className="two-col">
      <section className="main card flat">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t('org.entries.code')}</th><th>{t('org.entries.participant')}</th><th>{t('org.entries.nomination')}</th><th>{t('org.entries.sheets')}</th><th>{t('org.entries.percent')}</th><th>{t('org.entries.place')}</th></tr></thead>
          <tbody>{res.data.entries.map((e) => (
            <tr key={e.id}>
              <td><Link to={e.id}><b>{e.code}</b></Link></td><td>{e.participant}</td>
              <td className="small">{nomName(e.nominationId)} · {t(`division.${e.division}`)}</td>
              <td>{e.sheets}</td><td><b>{e.percent == null ? '—' : `${num(e.percent)} %`}</b></td>
              <td>
                <span className={`place p${e.place && e.place <= 3 ? e.place : 0}`}>{place(e.place)}</span>{' '}
                <select className="input s" style={{ width: 'auto' }} aria-label={t('org.entries.place')} disabled={busy || info.stage === 'published'}
                  value={e.manual ? String(e.place) : ''} onChange={(ev) => setPlace(e.id, ev.target.value)}>
                  <option value="">{t('org.entries.auto')}</option>
                  {[1, 2, 3, 0].map((p) => <option key={p} value={p}>{t('org.entries.manual')}: {p === 0 ? t('org.entries.noPlace') : p}</option>)}
                </select>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
        {res.data.entries.length === 0 && <div className="empty">{t('app.empty')}</div>}
        {drafts.length > 0 && (
          <div className="stack" style={{ gap: 6, padding: '12px 24px 18px' }}>
            <b className="small">{t('org.entries.drafts')}: {drafts.length}</b>
            {drafts.map((d) => <span className="small muted" key={d.id}><Link to={d.id}>{d.code}</Link> · {d.participant} · {d.nomination} · {t(`part.status.${d.status}`)} · {t('org.entries.photos')}: {d.photos}</span>)}
          </div>
        )}
        <div style={{ padding: '0 24px 12px' }}><ErrorNote text={error} /></div>
      </section>
      <aside className="side">
        <section className="card dark stack" style={{ gap: 10 }}>
          <h3 style={{ color: '#fff' }}>{t('org.gp.title')}</h3>
          {res.data.grandPrix.map((g) => {
            const win = g.rows.find((r) => r.winner);
            return <div key={g.disciplineId} className="col" style={{ gap: 2 }}><b>{g.discipline}</b><span className="small muted">{win ? `${win.participant} · ${num(win.sum)}` : t('org.gp.none')}</span></div>;
          })}
        </section>
      </aside>
    </div>
  );
}
