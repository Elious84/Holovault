import { useMutation } from '@tanstack/react-query';
import { api } from '../api/client';
import { Button } from '../components/ui/primitives';
import { Remote } from './Remote';
import { Panel, SectionHeader } from '../components/ui/primitives';
import { dateTime } from '../lib/format';
type Report = { cadence: { covered: number; expected: number; late: boolean }; jobs: { started_at: string; status: string }[]; smtp: boolean; ebay: boolean };
function Audit() {
  const m = useMutation({ mutationFn: (body: { key: string; verdict: string }) => api('/api/admin/audit', { method: 'POST', body }) });
  return (
    <Remote<{ pending: { key: string; name: string; title: string; url: string }[]; count: number }> path="/api/admin/audit">
      {({ pending, count }, reload) => (
        <Panel className="p-5">
          <h2>Revue des annonces · {count} examinées</h2>
          <p>Un rejet masque cette offre et exclut ce titre au prochain calcul. Une validation ne confirme pas le stock.</p>
          {m.error && <p role="alert">{m.error.message}</p>}
          {pending.length ? (
            pending.map((d) => (
              <article key={d.key} className="border-t border-line py-4">
                <b>{d.name}</b> ·{' '}
                <a className="underline" href={d.url} target="_blank" rel="noreferrer">
                  {d.title}
                </a>
                <div className="flex flex-wrap gap-2 mt-2">
                  {Object.entries({ ok: 'Conforme', identity: 'Mauvaise carte', condition: 'État douteux', other: 'Autre rejet' }).map(([verdict, label]) => (
                    <Button key={verdict} disabled={m.isPending} onClick={() => m.mutate({ key: d.key, verdict }, { onSuccess: reload })}>
                      {label}
                    </Button>
                  ))}
                </div>
              </article>
            ))
          ) : (
            <p>Aucune annonce à examiner</p>
          )}
        </Panel>
      )}
    </Remote>
  );
}
export default function Admin() {
  return (
    <Remote<Report> path="/api/admin">
      {(r) => (
        <>
          <SectionHeader title="Administration" sub="Collectes des dernières 24 heures" />
          <Panel className="p-5">
            <strong>
              {r.cadence.late ? 'Collecte en retard' : 'Collecte à jour'} · {r.cadence.covered} / {r.cadence.expected} créneaux
            </strong>
            <p>
              eBay {r.ebay ? 'configuré' : 'absent'} · SMTP {r.smtp ? 'configuré' : 'absent'}
            </p>
          </Panel>
          <Panel className="p-5">
            {r.jobs.length
              ? r.jobs.map((j, i) => (
                  <div className="flex justify-between border-b border-line py-2" key={i}>
                    {dateTime(j.started_at)}{' '}
                    <span>{{ ok: 'Succès', partial: 'Partiel', error: 'Échec', running: 'En cours', skipped: 'Ignoré' }[j.status] ?? j.status}</span>
                  </div>
                ))
              : 'Aucune collecte'}
          </Panel>
          <Audit />
        </>
      )}
    </Remote>
  );
}
