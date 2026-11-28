// Публичная таблица результатов: без входа, только номера работ. Открывается после публикации итогов.
import { useParams } from 'react-router-dom';
import { api, type Division, type PublicInfo } from '../api';
import { num, t } from '../i18n';
import { Loading, useData } from '../ui';

interface PublicResults { entries: { code: string; nominationId: string; division: Division; percent: number | null; place: number | null }[] }

export function PublicResults() {
  const { champId = '' } = useParams();
  const info = useData(() => api.get<PublicInfo>(`/championships/${champId}/public`), [champId]);
  const res = useData(() => api.get<PublicResults>(`/championships/${champId}/public-results`), [champId]);
  if (!info.data) return <Loading />;
  return (
    <>
      <div className="page-head"><div className="col" style={{ gap: 8 }}><h1>{info.data.name}</h1><span className="muted">{t('results.title')}</span></div></div>
      {!res.data ? <div className="empty">{t('results.notYet')}</div> : info.data.nominations.map((n) => {
        const rows = res.data!.entries.filter((e) => e.nominationId === n.id);
        if (!rows.length) return null;
        return (
          <section className="card flat" key={n.id}>
            <div style={{ padding: '18px 24px 6px' }}><h3>{n.name}</h3></div>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>{t('org.entries.code')}</th><th>{t('org.people.division')}</th><th>{t('org.entries.percent')}</th><th>{t('org.entries.place')}</th></tr></thead>
              <tbody>{rows.map((e) => (
                <tr key={e.code}><td><b>{e.code}</b></td><td>{t(`division.${e.division}`)}</td><td>{e.percent == null ? '—' : `${num(e.percent)} %`}</td>
                  <td><span className={`place p${e.place && e.place <= 3 ? e.place : 0}`}>{e.place ? e.place : t('org.entries.noPlace')}</span></td></tr>
              ))}</tbody>
            </table></div>
          </section>
        );
      })}
    </>
  );
}
