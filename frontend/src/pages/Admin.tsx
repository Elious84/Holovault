import { Remote } from './Remote';
import { Panel, SectionHeader } from '../components/ui/primitives';
import { dateTime } from '../lib/format';
type Report = { cadence: { covered: number; expected: number; late: boolean }; jobs: { started_at: string; status: string }[]; smtp: boolean; ebay: boolean };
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
        </>
      )}
    </Remote>
  );
}
