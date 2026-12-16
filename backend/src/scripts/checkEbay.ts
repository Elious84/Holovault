// Vérifie la configuration eBay France : clés, catégorie, aspect « Langue : Français », analyse des annonces.
// Usage : npm run check:ebay [-- "Dracaufeu-ex" 199]   (3 appels à l'API Browse au maximum)
import { loadConfig } from '../config.ts';
import { EbayClient, findLanguageAspect } from '../providers/ebay.ts';
import { HttpError } from '../providers/http.ts';
import { buildQuery, parseListings, priceStats } from '../providers/ebayParse.ts';

const cfg = loadConfig();
const [name = 'Dracaufeu-ex', localId = '199'] = process.argv.slice(2);
const ok = (m: string) => console.log(`  ✔ ${m}`);
const ko = (m: string) => console.log(`  ✘ ${m}`);

console.log('\nHoloVault — vérification eBay France\n');
if (!cfg.ebayConfigured) {
  ko('EBAY_CLIENT_ID / EBAY_CLIENT_SECRET absents de backend/.env');
  console.log('\n  Créez un jeu de clés « Production » sur https://developer.ebay.com puis renseignez backend/.env.\n');
  process.exit(1);
}

let calls = 0;
const ebay = new EbayClient({
  clientId: cfg.EBAY_CLIENT_ID!,
  clientSecret: cfg.EBAY_CLIENT_SECRET!,
  apiBase: cfg.EBAY_API_BASE,
  categoryId: cfg.EBAY_CATEGORY_ID,
  onCall: () => calls++,
});

try {
  const q = buildQuery({ name, localId });
  console.log(`  Recherche témoin : « ${q} » (catégorie ${cfg.EBAY_CATEGORY_ID}, EBAY_FR, vendeurs en France, €)\n`);

  const first = await ebay.search(q, null);
  ok(`Clés valides — jeton OAuth obtenu`);
  if (first.total === 0) ko(`Aucune annonce : vérifiez EBAY_CATEGORY_ID ou essayez une autre carte`);
  else ok(`${first.total} annonce(s) trouvée(s) dans la catégorie`);

  const lang = findLanguageAspect(first.aspects);
  if (lang) {
    const n = first.aspects.find((a) => a.name === lang.name)?.values.find((v) => v.value === lang.value)?.count;
    ok(`Aspect de langue détecté : « ${lang.name} : ${lang.value} » (${n ?? '?'} annonces)`);
  } else {
    ko(`Aspect de langue introuvable — HoloVault utilisera la détection de langue dans le titre`);
    const names = first.aspects.map((a) => a.name).slice(0, 12);
    if (names.length) console.log(`    Aspects proposés par eBay : ${names.join(', ')}`);
  }

  const res = lang ? await ebay.search(q, lang) : first;
  const listings = parseListings(res.items, { name, localId }, Boolean(lang));
  const raw = listings.filter((l) => l.segments.includes('raw')).map((l) => l.price);
  ok(`${listings.length} annonce(s) retenue(s) après filtres (langue, pertinence, exclusions)`);
  if (raw.length) {
    const s = priceStats(raw);
    console.log(`    Non gradée : médiane ${s.price_median?.toFixed(2)} € · min ${s.price_min?.toFixed(2)} € · max ${s.price_max?.toFixed(2)} € · ${s.offers} annonce(s) après écartement des valeurs aberrantes`);
  }
  for (const l of listings.slice(0, 5)) console.log(`    · ${l.price.toFixed(2)} € [${l.segment}] ${l.title}`);
  console.log(`\n  ${calls} appel(s) API utilisé(s). Tout est prêt : le serveur relèvera les prix toutes les ${cfg.MARKET_REFRESH_MINUTES} min.\n`);
} catch (e) {
  if (e instanceof HttpError) {
    ko(`eBay a répondu ${e.status}${e.status === 401 ? ' : clés refusées (vérifiez qu’il s’agit des clés Production)' : e.status === 403 ? ' : accès refusé à l’API Browse pour cette application' : ''}`);
  } else ko(`Erreur : ${(e as Error).message}`);
  process.exit(1);
}
