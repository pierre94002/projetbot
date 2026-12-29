/**
 * vitesseV2a.test.mjs — lot V2a de la vitesse (29/12/2026) : le badge « IA » des listes (page Matchs, historique des
 * pronostics) vient de GET /match-ai-analysis/ids — les seuls identifiants —, plus de GET /match-ai-analysis (toutes les
 * analyses ; le fichier fait 167 Mo), ni à l'ouverture des listes, ni à chaque changement de données. Jamais le vrai fichier
 * des analyses, ni par l'API : des analyses fabriquées, et l'interface rendue par Vite avec un réseau qui refuse tout le reste.
 *
 *   V2a-1 les identifiants : une fois chacun, en texte, dans l'ordre ; les analyses sans identifiant écartées ; pour chaque
 *         carte, le même badge qu'avant (l'objet que fetchAll bâtissait sur la réponse de getAll, masque des buts compris) ;
 *   V2a-2 la route et son contrôleur : GET /ids lit listAll et ne rend que les identifiants ; GET / et
 *         matchAiAnalysis.controller.js inchangés ; rien du moteur ;
 *   V2a-3 le magasin de l'écran : fetchIds remplit avecAnalyse, jamais byMatchId ; une analyse ouverte garde son badge ; une
 *         page sans analyse n'en donne pas ; plus de fetchAll ;
 *   V2a-4 le rafraîchissement : après un changement de données, la liste des identifiants (si elle a été lue) et les seules
 *         analyses ouvertes, une par une ; rien quand rien n'est chargé ; jamais GET /match-ai-analysis ;
 *   V2a-5 les écrans : la page Matchs et l'historique lisent avecAnalyse et demandent la liste des identifiants ; plus aucun
 *         appel de toutes les analyses dans l'interface ; MatchesTable.vue inchangé ;
 *   V2a-6 une lecture ratée de la liste (ancien serveur pas relancé, serveur pas prêt, réponse sans liste) : aucun badge
 *         inventé, ceux déjà lus restent, la liste est redemandée au rafraîchissement ;
 *   V2a-7 le lancement d'une analyse attend la lecture de la page du match et ne relance jamais par-dessus une analyse déjà
 *         faite (quota Claude, et l'analyse de la passe serait remplacée) ;
 *   V2a-8 GET /api/match-ai-analysis/ids servi par la vraie application (createApp), dans une copie isolée, sur des analyses
 *         fabriquées : 200 et les seuls identifiants ; /match/ids reste la page d'un match.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SERVEUR, executerIsole } from './aides/isolement.mjs';
import { UI, imp, optionsDuRendu, ouvrirLeRendu } from './aides/rendu.mjs';
import { idsDesAnalyses } from '../src/api/controllers/matchAiAnalysisIds.controller.js';
import { entreeIaSansLesButs } from '../src/data/masqueDesButs.js';

const lireSrc = (...c) => fs.readFileSync(path.join(SERVEUR, 'src', ...c), 'utf8');
const lireUi = (...c) => fs.readFileSync(path.join(UI, 'src', ...c), 'utf8');
const API = 'http://localhost:4000/api';
const sansProxy = (x) => JSON.parse(JSON.stringify(x));

const MASQUE = { depuis: '2026-12-10T00:00:00.000Z' };
const MARCHES = [{ marketId: 'totalGoals', market: 'Plus de 2,5 buts' }, { marketId: 'h2h', market: '1N2' }];
const ANALYSES = [
  { matchId: 'evt-abc', commenceTime: '2026-11-20T15:00:00.000Z', analysis: { marketViews: MARCHES } },
  { matchId: 4501, commenceTime: '2026-12-20T15:00:00.000Z', analysis: { marketViews: MARCHES } },
  { matchId: 'evt-abc', commenceTime: '2026-11-27T15:00:00.000Z', analysis: { marketViews: [] } },
  { matchId: 'cal-2026-12-21-ville-a-ville-b', commenceTime: '2026-12-21T15:00:00.000Z' },
  { matchId: '' },
  { matchId: null },
  { commenceTime: '2026-12-21T15:00:00.000Z' },
  { matchId: Number.NaN }
];
// Les fichiers du lot (ceux de la branche) : aucun n'est du moteur (V2a-2).
const FICHIERS_DU_LOT = [
  'server/src/api/controllers/matchAiAnalysisIds.controller.js',
  'server/src/api/routes/matchAiAnalysis.routes.js',
  'server/test/vitesseV2a.test.mjs',
  'server/test/aides/script-vitesse-v2a.mjs',
  'ui/src/services/matchAiAnalysisApi.js',
  'ui/src/stores/matchAiAnalysisStore.js',
  'ui/src/composables/useDataAutoRefresh.js',
  'ui/src/views/MatchesView.vue',
  'ui/src/views/PredictionsHistoryView.vue'
];

test('V2a-1 — les identifiants : une fois chacun, en texte ; pour chaque carte, le même badge qu’avant', () => {
  assert.deepEqual(idsDesAnalyses(ANALYSES), ['evt-abc', '4501', 'cal-2026-12-21-ville-a-ville-b']);
  assert.deepEqual(idsDesAnalyses([]), []);
  assert.deepEqual(idsDesAnalyses(null), []);
  assert.deepEqual(idsDesAnalyses([null, 7, 'x', ['evt'], { matchId: { id: 1 } }, { matchId: Infinity }]), []);
  // L'ancien badge : l'objet que fetchAll bâtissait sur la réponse de getAll (chaque analyse passée au masque des buts).
  const reponse = { entries: ANALYSES.map((e) => entreeIaSansLesButs(e, MASQUE)) };
  assert.deepEqual(reponse.entries[1].analysis.marketViews, [MARCHES[1]], 'témoin : le masque a retiré les buts de l’analyse d’après sa date');
  assert.deepEqual(reponse.entries.map((e) => e.matchId), ANALYSES.map((e) => e.matchId), 'le masque ne retire ni ne change aucun identifiant');
  const ancien = Object.fromEntries(reponse.entries.map((e) => [e.matchId, e]));
  const nouveau = Object.fromEntries(idsDesAnalyses(ANALYSES).map((id) => [id, true]));
  const cartes = ['evt-abc', 4501, '4501', 'cal-2026-12-21-ville-a-ville-b', 'evt-xyz', 4502, 'cal-2026-12-22-ville-c-ville-d'];
  for (const id of cartes) assert.equal(Boolean(nouveau[id]), Boolean(ancien[id]), `la carte ${JSON.stringify(id)} : le même badge`);
  // La seule différence : les clés des analyses sans identifiant, qu'aucune carte ne porte.
  assert.deepEqual(Object.keys(ancien).filter((k) => !(k in nouveau)).sort(), ['', 'NaN', 'null', 'undefined']);
});

test('V2a-2 — la route GET /ids et son contrôleur : listAll, les seuls identifiants ; GET / et l’ancien contrôleur inchangés ; rien du moteur', async () => {
  const routes = lireSrc('api', 'routes', 'matchAiAnalysis.routes.js');
  assert.match(routes, /^import \{ getIdsDesAnalyses \} from '\.\.\/controllers\/matchAiAnalysisIds\.controller\.js';$/m);
  assert.match(routes, /^router\.get\('\/ids', asyncHandler\(getIdsDesAnalyses\)\);$/m);
  assert.match(routes, /^router\.get\('\/', asyncHandler\(getAll\)\);$/m, 'la route de toutes les analyses reste (épinglée par le masque des buts)');
  const ctrl = lireSrc('api', 'controllers', 'matchAiAnalysisIds.controller.js');
  assert.match(ctrl.slice(ctrl.indexOf('export function getIdsDesAnalyses')), /^export function getIdsDesAnalyses\(req, res\) \{\n {2}res\.json\(\{ matchIds: idsDesAnalyses\(listAll\(\)\) \}\);\n\}\n$/);
  assert.deepEqual([...ctrl.matchAll(/^import .*$/gm)].map((m) => m[0]), ["import { listAll } from '../../data/repositories/matchAiAnalysisRepository.js';"]);
  assert.doesNotMatch(ctrl, /writeFile|writeJson|fetch\(|callClaude/);
  assert.match(lireSrc('api', 'controllers', 'matchAiAnalysis.controller.js'), /export function getAll\(req, res\) \{\n {2}res\.json\(\{ entries: listAll\(\)\.map\(\(e\) => entreeIaSansLesButs\(e\)\) \}\);\n\}/);
  const V = await imp(path.join(SERVEUR, 'src', 'core', 'engine', 'engineVersions.js'));
  const { fichiers, dossiers } = V.MODULES_DU_MOTEUR;
  assert.ok(fichiers.length + dossiers.length > 5, 'la liste du moteur est lue');
  const duMoteur = (rel) => [...fichiers, ...dossiers].some((m) => rel === `server/src/${m}` || rel.startsWith(`server/src/${m}/`));
  assert.ok(duMoteur(`server/src/${fichiers[0]}`) && duMoteur(`server/src/${dossiers[0]}/x.js`), 'témoins : la règle reconnaît un fichier et un dossier du moteur');
  for (const rel of FICHIERS_DU_LOT) {
    assert.ok(fs.existsSync(path.join(SERVEUR, '..', ...rel.split('/'))), `${rel} existe`);
    assert.ok(!duMoteur(rel), `${rel} n’est pas un fichier du moteur`);
  }
});

let rendu = null;
test.before(async () => {
  if (!optionsDuRendu.skip) rendu = await ouvrirLeRendu({ cibles: /^$/ });
});
test.after(async () => {
  await rendu?.fermer();
});
const Vide = { render: () => null };

test('V2a-3 — le magasin : fetchIds remplit avecAnalyse, jamais byMatchId ; une analyse ouverte garde son badge', optionsDuRendu, async () => {
  const { useMatchAiAnalysisStore } = await rendu.charger('/src/stores/matchAiAnalysisStore.js');
  let m = null;
  const r = await rendu.rendre(Vide, {}, [
    [/\/match-ai-analysis\/ids$/, { code: 200, corps: { matchIds: ['evt-abc', '4501'] } }],
    [/\/match-ai-analysis\/match\/ouverte$/, { code: 200, corps: { entry: { matchId: 'ouverte', analysis: { summary: 'essai' } } } }],
    [/\/match-ai-analysis\/match\/sans$/, { code: 200, corps: { entry: null } }]
  ], {
    avant: async (pinia) => {
      m = useMatchAiAnalysisStore(pinia);
      assert.deepEqual(sansProxy([m.idsDemandes, m.avecAnalyse, m.byMatchId]), [false, {}, {}]);
      await m.fetchForMatch('ouverte');
      await m.fetchForMatch('sans');
      assert.deepEqual(sansProxy(m.avecAnalyse), { ouverte: true }, 'une vraie analyse ouverte : son badge ; une page sans analyse : aucun');
      assert.deepEqual(sansProxy(await m.fetchIds()), ['evt-abc', '4501']);
    }
  });
  assert.deepEqual(r.appels, [`GET ${API}/match-ai-analysis/match/ouverte`, `GET ${API}/match-ai-analysis/match/sans`, `GET ${API}/match-ai-analysis/ids`]);
  assert.deepEqual(rendu.interdits, []);
  assert.deepEqual(sansProxy(m.avecAnalyse), { 'evt-abc': true, 4501: true, ouverte: true }, 'les identifiants, plus l’analyse ouverte ; jamais la page sans analyse');
  assert.deepEqual(Object.keys(m.byMatchId).sort(), ['ouverte', 'sans'], 'byMatchId : les seules pages ouvertes');
  assert.equal(m.byMatchId.sans, null);
  assert.deepEqual(sansProxy(m.byMatchId.ouverte), { matchId: 'ouverte', analysis: { summary: 'essai' } });
  assert.equal(m.idsDemandes, true);
  assert.equal(m.loading, false);
  assert.equal(typeof m.fetchAll, 'undefined', 'plus de fetchAll : toutes les analyses ne se chargent plus');
});

test('V2a-4 — le rafraîchissement : les identifiants (s’ils ont été demandés) et les seules analyses ouvertes ; jamais toutes les analyses', optionsDuRendu, async () => {
  const { useMatchAiAnalysisStore } = await rendu.charger('/src/stores/matchAiAnalysisStore.js');
  const { useDataAutoRefresh } = await rendu.charger('/src/composables/useDataAutoRefresh.js');
  const { h, onServerPrefetch } = await imp(path.join(UI, 'node_modules', 'vue', 'index.mjs'));
  // Deux contrôles de la version des données : le premier la retient, le second la voit changer et rafraîchit.
  const Sonde = {
    setup() {
      const { check } = useDataAutoRefresh();
      onServerPrefetch(async () => {
        await check();
        await check();
      });
      return () => h('div');
    }
  };
  const reponses = () => {
    let n = 0;
    return [
      [/\/data-version$/, () => ({ code: 200, corps: { version: `v${++n}`, updatedAt: null } })],
      [/\/match-ai-analysis\/ids$/, { code: 200, corps: { matchIds: ['evt-abc', 'evt-neuve'] } }],
      [/\/match-ai-analysis\/match\/ouverte$/, { code: 200, corps: { entry: { matchId: 'ouverte', analysis: { summary: 'relue' } } } }],
      [/\/match-ai-analysis\/match\/sans$/, { code: 200, corps: { entry: { matchId: 'sans', analysis: { summary: 'écrite par la passe' } } } }]
    ];
  };
  const desAnalyses = (appels) => appels.filter((a) => a.includes('/match-ai-analysis')).sort();
  const versions = (appels) => appels.filter((a) => a.endsWith('/data-version')).length;

  let m = null;
  const r = await rendu.rendre(Sonde, {}, reponses(), {
    avant: (pinia) => {
      m = useMatchAiAnalysisStore(pinia);
      m.idsDemandes = true;
      m.avecAnalyse = { 'evt-abc': true };
      m.byMatchId = { ouverte: { matchId: 'ouverte', analysis: { summary: 'ancienne' } }, sans: null };
    }
  });
  assert.equal(versions(r.appels), 2, 'deux contrôles, la version a changé au second');
  assert.deepEqual(desAnalyses(r.appels), [`GET ${API}/match-ai-analysis/ids`, `GET ${API}/match-ai-analysis/match/ouverte`, `GET ${API}/match-ai-analysis/match/sans`]);
  assert.ok(!r.appels.some((a) => /\/match-ai-analysis(\?|$)/.test(a)), 'jamais toutes les analyses');
  assert.deepEqual(rendu.interdits, []);
  assert.equal(m.byMatchId.ouverte.analysis.summary, 'relue', 'l’analyse ouverte relue');
  assert.equal(m.byMatchId.sans.analysis.summary, 'écrite par la passe', 'une analyse écrite depuis l’ouverture de sa page arrive');
  assert.deepEqual(sansProxy(m.avecAnalyse), { 'evt-abc': true, 'evt-neuve': true, ouverte: true, sans: true });

  // Rien de chargé : aucune demande d'analyse.
  const r2 = await rendu.rendre(Sonde, {}, reponses());
  assert.equal(versions(r2.appels), 2);
  assert.deepEqual(desAnalyses(r2.appels), [], 'rien de chargé : rien de relu');

  // Une page ouverte seulement, la liste jamais demandée : cette analyse, pas la liste (avant le 29/12 : toutes les analyses).
  const r3 = await rendu.rendre(Sonde, {}, reponses(), {
    avant: (pinia) => {
      useMatchAiAnalysisStore(pinia).byMatchId = { ouverte: null };
    }
  });
  assert.deepEqual(desAnalyses(r3.appels), [`GET ${API}/match-ai-analysis/match/ouverte`]);
  assert.deepEqual(rendu.interdits, []);
});

test('V2a-5 — les écrans : la page Matchs et l’historique lisent avecAnalyse et demandent les identifiants ; plus aucun appel de toutes les analyses', () => {
  const matchs = lireUi('views', 'MatchesView.vue');
  assert.match(matchs, /^ {2}matchAiAnalysisStore\.fetchIds\(\)\.catch\(\(\) => \{\}\);$/m);
  assert.match(matchs, /:ai-analysis-by-match-id="matchAiAnalysisStore\.avecAnalyse"/);
  const historique = lireUi('views', 'PredictionsHistoryView.vue');
  assert.match(historique, /^ {2}matchAiAnalysisStore\.fetchIds\(\)\.catch\(\(\) => \{\}\);$/m);
  assert.match(historique, /<span v-if="matchAiAnalysisStore\.avecAnalyse\[group\.matchId\]" class="hist-ai-badge"/);
  const rafraichir = lireUi('composables', 'useDataAutoRefresh.js');
  assert.match(rafraichir, /^ {4}if \(matchAiAnalysis\.idsDemandes\) jobs\.push\(matchAiAnalysis\.fetchIds\(\)\);$/m);
  assert.match(rafraichir, /^ {4}for \(const matchId of Object\.keys\(matchAiAnalysis\.byMatchId\)\) jobs\.push\(matchAiAnalysis\.fetchForMatch\(matchId\)\);$/m);
  // Toute l'interface : plus personne ne demande toutes les analyses ni n'emploie fetchAll du magasin des analyses.
  const fichiers = [];
  const parcourir = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) parcourir(p);
      else if (/\.(vue|js)$/.test(e.name)) fichiers.push(p);
    }
  };
  parcourir(path.join(UI, 'src'));
  assert.ok(fichiers.length > 200, `${fichiers.length} fichiers de l’interface lus`);
  const adressesNues = [];
  const appelantsFetchAll = [];
  for (const f of fichiers) {
    const t = fs.readFileSync(f, 'utf8');
    const nom = path.relative(UI, f).split(path.sep).join('/');
    assert.doesNotMatch(t, /\{[^}]*\bgetAll\b[^}]*\}\s*=\s*matchAiAnalysisApi\b/, `${nom} : getAll des analyses sorti de son service`);
    for (const _ of t.matchAll(/['"`]\/match-ai-analysis['"`?]/g)) adressesNues.push(nom);
    if (/\.fetchAll\(/.test(t)) appelantsFetchAll.push(nom);
    assert.doesNotMatch(t, /matchAiAnalysisApi\.getAll\(/, `${nom} : toutes les analyses`);
    assert.doesNotMatch(t, /(matchAiAnalysisStore|matchAiAnalysis|aiStore)\.fetchAll\(/, `${nom} : fetchAll du magasin des analyses`);
    assert.doesNotMatch(t, /byMatchId\[[^\]]+\]\s*=\s*true/, `${nom} : byMatchId n’a que de vraies analyses`);
  }
  // L'adresse de toutes les analyses : une seule fois, dans son service (getAll, que plus personne n'appelle) ; le seul
  // fetchAll de l'interface est celui des réglages (configStore).
  assert.deepEqual(adressesNues, ['src/services/matchAiAnalysisApi.js']);
  assert.deepEqual(appelantsFetchAll, ['src/views/SettingsView.vue']);
  // MatchesTable.vue n'a pas bougé (son empreinte est gardée par controleDesReglements) : le badge y est toujours lu ainsi.
  const table = lireUi('components', 'matches', 'MatchesTable.vue');
  assert.equal((table.match(/:has-ai="Boolean\(aiAnalysisByMatchId\[match\.matchId\]\)"/g) ?? []).length, 2);
});

test('V2a-6 — une lecture ratée de la liste : aucun badge inventé, ceux déjà lus restent, la liste est redemandée au rafraîchissement', optionsDuRendu, async () => {
  const { useMatchAiAnalysisStore } = await rendu.charger('/src/stores/matchAiAnalysisStore.js');
  const { useDataAutoRefresh } = await rendu.charger('/src/composables/useDataAutoRefresh.js');
  const { h, onServerPrefetch } = await imp(path.join(UI, 'node_modules', 'vue', 'index.mjs'));
  const Sonde = {
    setup() {
      const { check } = useDataAutoRefresh();
      onServerPrefetch(async () => {
        await check();
        await check();
      });
      return () => h('div');
    }
  };
  // Un ancien serveur (pas relancé, sans /ids), un serveur pas prêt, une réponse sans liste, puis la bonne liste.
  const LISTES = [
    { code: 404, corps: { error: 'Route introuvable : GET /api/match-ai-analysis/ids' } },
    { code: 500, corps: { error: 'serveur pas prêt' } },
    { code: 200, corps: { matchIds: 'evt-abc' } },
    { code: 200, corps: { matchIds: ['evt-abc'] } }
  ];
  let lectures = 0;
  let version = 0;
  let m = null;
  const r = await rendu.rendre(Sonde, {}, [
    [/\/data-version$/, () => ({ code: 200, corps: { version: `v${++version}`, updatedAt: null } })],
    [/\/match-ai-analysis\/ids$/, () => LISTES[lectures++]]
  ], {
    avant: async (pinia) => {
      m = useMatchAiAnalysisStore(pinia);
      await assert.rejects(m.fetchIds(), /Le serveur n'est pas à jour/);
      assert.deepEqual(sansProxy([m.idsDemandes, m.avecAnalyse, m.loading]), [true, {}, false], 'une première lecture ratée : aucun badge inventé, la liste reste à redemander');
      m.avecAnalyse = { 'evt-vieux': true };
      await assert.rejects(m.fetchIds(), /serveur pas prêt/);
      await assert.rejects(m.fetchIds(), /liste des analyses illisible/);
      assert.deepEqual(sansProxy(m.avecAnalyse), { 'evt-vieux': true }, 'une lecture ratée ou sans liste : les badges déjà lus restent');
    }
  });
  assert.equal(lectures, 4, 'trois lectures ratées, puis celle du rafraîchissement');
  assert.equal(r.appels.filter((a) => a.endsWith('/match-ai-analysis/ids')).length, 4, 'les trois lectures ratées, puis celle du rafraîchissement');
  assert.deepEqual(sansProxy(m.avecAnalyse), { 'evt-abc': true }, 'au rafraîchissement : la liste relue remplace les anciens badges');
  assert.deepEqual(rendu.interdits, []);
});

test('V2a-7 — le lancement d’une analyse attend la lecture de la page et ne relance jamais par-dessus une analyse déjà faite', optionsDuRendu, async () => {
  const { useMatchAiAnalysisStore } = await rendu.charger('/src/stores/matchAiAnalysisStore.js');
  const DEMANDE = { home: 'Ville A', away: 'Ville B', league: 'essai', engineResult: {} };
  const faite = { matchId: 'faite', analysis: { summary: 'écrite par la passe' } };
  // Ce faux réseau ne sert que des GET : un lancement (POST) y est refusé et compté dans rendu.interdits.
  const scenario = [
    [/\/match-ai-analysis\/match\/faite$/, { code: 200, corps: { entry: faite } }],
    [/\/match-ai-analysis\/match\/neuve$/, { code: 200, corps: { entry: null } }],
    [/\/match-ai-analysis\/match\/ratee$/, { code: 500, corps: { error: 'lecture impossible' } }]
  ];
  const deja = rendu.interdits.length;
  const lances = () => rendu.interdits.slice(deja);
  // (a) La page n'a pas encore lu son analyse et il y en a une : elle est rendue, rien n'est lancé.
  let m = null;
  const a = await rendu.rendre(Vide, {}, scenario, {
    avant: async (pinia) => {
      m = useMatchAiAnalysisStore(pinia);
      assert.deepEqual(sansProxy(await m.runPreMatch('faite', DEMANDE)), faite);
      assert.equal(m.running, false);
    }
  });
  assert.deepEqual(a.appels, [`GET ${API}/match-ai-analysis/match/faite`], 'la lecture seule');
  assert.deepEqual(lances(), [], 'aucun lancement par-dessus une analyse faite');
  assert.deepEqual(sansProxy([m.byMatchId.faite, m.avecAnalyse]), [faite, { faite: true }]);
  // (b) Pas encore lue, et aucune analyse : la lecture, puis le lancement.
  const b = await rendu.rendre(Vide, {}, scenario, {
    avant: async (pinia) => {
      await assert.rejects(useMatchAiAnalysisStore(pinia).runPreMatch('neuve', DEMANDE), /fetch interdit/);
    }
  });
  assert.deepEqual(b.appels, [`GET ${API}/match-ai-analysis/match/neuve`, `POST ${API}/match-ai-analysis/match/neuve`]);
  // (c) Déjà lue (sans analyse) : le lancement tout de suite, sans relire.
  const c = await rendu.rendre(Vide, {}, scenario, {
    avant: async (pinia) => {
      const s = useMatchAiAnalysisStore(pinia);
      s.byMatchId = { lue: null };
      await assert.rejects(s.runPreMatch('lue', DEMANDE), /fetch interdit/);
    }
  });
  assert.deepEqual(c.appels, [`POST ${API}/match-ai-analysis/match/lue`]);
  // (d) La lecture échoue : rien n'est lancé, l'erreur remonte (la page l'affiche).
  const d = await rendu.rendre(Vide, {}, scenario, {
    avant: async (pinia) => {
      const s = useMatchAiAnalysisStore(pinia);
      await assert.rejects(s.runPreMatch('ratee', DEMANDE), /lecture impossible/);
      assert.equal(s.running, false);
    }
  });
  assert.deepEqual(d.appels, [`GET ${API}/match-ai-analysis/match/ratee`]);
  assert.deepEqual(lances(), [`POST ${API}/match-ai-analysis/match/neuve`, `POST ${API}/match-ai-analysis/match/lue`], 'les deux seuls lancements : (b) et (c)');
  rendu.interdits.splice(deja);
});

test('V2a-8 — GET /api/match-ai-analysis/ids servi par la vraie application, copie isolée et analyses fabriquées : 200 et les seuls identifiants', () => {
  const PHRASE = 'PHRASE-TEMOIN-V2A';
  const fabriquees = [
    { matchId: 'evt-abc', commenceTime: '2026-11-20T15:00:00.000Z', analysis: { summary: PHRASE, marketViews: [{ marketId: 'totalGoals', market: 'Plus de 2,5 buts', why: PHRASE }] } },
    { matchId: 'cal-2026-12-21-ville-a-ville-b', commenceTime: '2026-12-21T15:00:00.000Z', analysis: { summary: PHRASE } },
    { matchId: 'evt-abc', commenceTime: '2026-11-27T15:00:00.000Z', analysis: { summary: PHRASE } },
    { commenceTime: '2026-12-21T15:00:00.000Z', analysis: { summary: PHRASE } }
  ];
  const r = executerIsole(path.join(SERVEUR, 'test', 'aides', 'script-vitesse-v2a.mjs'), { runtime: { 'match-ai-analyses.json': fabriquees } });
  assert.equal(r.reseau, false, 'aucun appel réseau');
  assert.ok(r.json, `le script n’a pas rendu sa ligne : ${r.sortie.slice(-400)} ${r.erreurs.slice(-800)}`);
  // Témoin : l'application lit bien le fichier fabriqué (la liste complète porte la phrase).
  assert.equal(r.json.tout.code, 200);
  assert.equal(r.json.tout.corps.entries.length, 4);
  assert.match(r.json.tout.brut, new RegExp(PHRASE));
  // La liste des identifiants : 200, exactement { matchIds }, rien du contenu.
  assert.equal(r.json.ids.code, 200);
  assert.deepEqual(r.json.ids.corps, { matchIds: ['evt-abc', 'cal-2026-12-21-ville-a-ville-b'] });
  assert.doesNotMatch(r.json.ids.brut, new RegExp(`${PHRASE}|marketViews|totalGoals|summary|commenceTime`));
  // /match/ids : la page d'un match nommé « ids », jamais la liste.
  assert.equal(r.json.match.code, 200);
  assert.equal(r.json.match.corps.entry, null);
  assert.ok(!('matchIds' in r.json.match.corps));
});
