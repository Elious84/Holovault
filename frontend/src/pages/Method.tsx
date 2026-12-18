// Méthode : sources, règles du marché français, score, prévisions.
import { useMeta } from '../api/queries';
import type { Factor } from '../api/types';
import { Panel, SectionHeader, SignalChip } from '../components/ui/primitives';
import { FACTORS, SEGMENTS } from '../lib/labels';
import type { Segment } from '../api/types';

export default function Method() {
  const meta = useMeta();
  const w = meta.data?.weights;
  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <SectionHeader icon="🧪" title="Méthode" sub="D'où viennent les chiffres, comment ils sont filtrés et ce qu'ils signifient." />

      <Panel>
        <h2 className="mb-3 text-lg font-bold">🇫🇷 Uniquement le marché français</h2>
        <ul className="grid gap-2 text-[15px] leading-relaxed text-muted">
          <li>
            • <b className="text-ink">Cartes en français</b> : le catalogue (noms, extensions, numéros, raretés, visuels officiels) vient de TCGdex en langue française.
          </li>
          <li>
            • <b className="text-ink">Prix français</b> : annonces à prix fixe d'<b className="text-ink">eBay.fr</b>, articles situés en France, prix en euros, via l'API officielle d'eBay. Les annonces
            sont filtrées sur la langue « Français » (filtre d'eBay quand il existe, sinon détection dans le titre) ; toute annonce mentionnant une autre langue est écartée.
          </li>
          <li>
            • <b className="text-ink">Aucun prix étranger</b> : les cotes Cardmarket (toutes langues confondues) et TCGplayer (États-Unis) ne sont jamais utilisées.
          </li>
          <li>
            • <b className="text-ink">Pas de prix inventé</b> : sans annonce française exploitable, la carte est marquée « Sans cote FR ».
          </li>
          <li>
            • <b className="text-ink">Limite assumée</b> : ce sont des prix <i>demandés</i>. Les ventes conclues d'eBay (API Marketplace Insights) sont réservées aux partenaires agréés. Chaque fiche
            donne un lien vers les ventes réussies eBay.fr pour vérifier.
          </li>
        </ul>
      </Panel>

      <Panel className="mt-5">
        <h2 className="mb-3 text-lg font-bold">🏷️ États de conservation</h2>
        <div className="grid gap-2 md:grid-cols-2">
          {(Object.keys(SEGMENTS) as Segment[]).map((s) => (
            <div key={s} className="rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-sm">
              <b>{SEGMENTS[s].label}</b>
              <p className="text-muted">{SEGMENTS[s].hint}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">
          Chaque état a ses propres statistiques : minimum, moyenne, médiane, maximum et nombre d'annonces. À partir de 5 annonces, les prix aberrants sont écartés (règle de Tukey sur les log-prix).
        </p>
      </Panel>

      <Panel className="mt-5">
        <h2 className="mb-3 text-lg font-bold">⏱️ Actualisation</h2>
        <p className="text-[15px] leading-relaxed text-muted">
          Un cycle de relevé tourne toutes les 5 minutes. Chaque cycle relève un lot de cartes, en commençant par les cartes suivies par des utilisateurs, puis les plus anciennes. La taille du lot
          répartit le quota quotidien de l'API eBay sur la journée : aucun appel inutile, et chaque carte est relevée plusieurs fois par jour. Si eBay ne répond plus, les derniers prix valides restent
          affichés, et les relevés reprennent automatiquement. L'interface se met à jour seule à la fin de chaque cycle, sans toucher aux comptes ni aux collections.
        </p>
      </Panel>

      <Panel className="mt-5">
        <h2 className="mb-3 text-lg font-bold">🧮 Score d'investissement</h2>
        <p className="mb-4 text-sm text-muted">
          Signaux : <SignalChip signal="strong" /> dès 74 avec au moins 15 offres, une confiance ≥ 80/100, une cote de moins de 24 h et une variation à 30 jours disponible. Sinon le signal reste à surveiller. · <SignalChip signal="buy" /> dès 63 · <SignalChip signal="watch" /> dès 50 · <SignalChip signal="avoid" /> en dessous · <SignalChip signal="hot" /> si
          la hausse est anormale.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {(Object.keys(FACTORS) as Factor[]).map((k) => (
            <div key={k} className="rounded-xl border border-line bg-white/[0.03] px-4 py-3">
              <p className="flex items-center justify-between font-bold">
                <span>
                  {FACTORS[k].icon} {FACTORS[k].label}
                </span>
                {w && <span className="font-mono text-sm text-volt">{Math.round(w[k] * 100)} %</span>}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{FACTORS[k].text}</p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="mt-5">
        <h2 className="mb-3 text-lg font-bold">🔮 Prévisions</h2>
        <ul className="grid gap-2 text-[15px] leading-relaxed text-muted">
          <li>• Modèle : marche aléatoire géométrique avec tendance amortie, calculée sur l'historique réel enregistré en base.</li>
          <li>• Tendance : régression pondérée du log-prix (les relevés récents comptent plus), rapprochée de la tendance du marché tant que l'historique est court.</li>
          <li>• Volatilité : écart robuste des variations quotidiennes ; il donne la largeur de la fourchette à 80 % (scénarios baissier et haussier).</li>
          <li>• Horizons : 7 jours (dès 14 jours d'historique), 30 jours (dès 30 jours), 90 jours (dès 90 jours). En dessous, aucun chiffre n'est affiché.</li>
          <li>• Validation : le modèle est testé sur le passé de chaque carte (erreur moyenne, part des prix réels tombés dans la fourchette).</li>
          <li>• Non mesurables aujourd'hui : volumes de ventes (non publiés par eBay) et saisonnalité (plusieurs années d'historique nécessaires).</li>
        </ul>
      </Panel>
      <p className="mt-5 text-center text-sm text-dim">Le marché des cartes est spéculatif et peu liquide. Les scores et prévisions sont des aides à la décision, pas des conseils financiers.</p>
    </div>
  );
}
