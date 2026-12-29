/**
 * Lot V4 de la vitesse (29/12/2026) — l'historique des pronostics ne télécharge plus tout : les seuls résultats des
 * pronostics (au lieu des ~38 000, 12,5 Mo, à chaque ouverture), une réponse courte au scan de Mes paris (au lieu du
 * journal entier, 6,8 Mo, à chaque paquet de 100), et le journal oublié plutôt que re-téléchargé quand aucune page ne le
 * montre. Les mêmes écrans ; rien du moteur.
 *   node --test test/vitesseV4.test.mjs        (depuis server/)
 *   V4-1 les résultats des pronostics et ceux d'un match : mêmes objets, même ordre, identifiants comparés en texte ; pour
 *        chaque identifiant, l'historique et la page d'un pronostic retrouvent le même score qu'avec tous les résultats ;
 *   V4-2 la vraie application (createApp), copie isolée, fichiers fabriqués : GET /api/match-results (témoin), les deux
 *        routes légères ; POST /api/predictions?reponse=courte (le nombre), sans elle ou autre (le journal, comme avant) ;
 *        la réponse courte écrit exactement ce qu'écrit la longue, validation comprise, et refuse ce qu'elle refuse ;
 *   V4-3 l'historique rendu : /match-results/des-pronostics, jamais /match-results ; les autres demandes d'avant ;
 *   V4-4 la page d'un pronostic rendue : /match-results/match/<id> (encodé), jamais /match-results ;
 *   V4-5 le scan de Mes paris : paquets de 100 en réponse courte ; journal oublié sans page ouverte, relu une fois avec une ;
 *        un échec garde le journal et dit l'erreur ;
 *   V4-6 le rafraîchissement : le journal relu si une page le montre, sinon oublié ; les pages se signalent ;
 *   V4-7 les fichiers du lot : hors du moteur ; la réception des résultats et le traitement des réponses inchangés ;
 *   V4-8 journal vide : « Lecture du journal… » pendant la lecture, l'échec et « Réessayer » s'il a échoué ; le message
 *        d'avant (« Aucun match scanné », « Match introuvable ») seulement une fois la lecture finie.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SERVEUR, executerIsole } from './aides/isolement.mjs';
import { UI, imp, optionsDuRendu, ouvrirLeRendu } from './aides/rendu.mjs';
import { resultatsDesPronostics, resultatsDuMatch } from '../src/api/controllers/matchResultsDesPronostics.controller.js';

const lireSrc = (...c) => fs.readFileSync(path.join(SERVEUR, 'src', ...c), 'utf8');
const lireUi = (...c) => fs.readFileSync(path.join(UI, 'src', ...c), 'utf8');
const API = 'http://localhost:4000/api';
const sansProxy = (x) => JSON.parse(JSON.stringify(x));

// Dans l'ordre de listMatchResults (le plus récent d'abord) : un doublon plus ancien, un identifiant en nombre, un
// résultat importé (« web-… », jamais celui d'un pronostic), un identifiant à encoder, un sans identifiant.
const RESULTATS = [
  { matchId: 'evt-a', homeName: 'Ville A', awayName: 'Ville B', homeGoals: 2, awayGoals: 1, settledAt: '2026-12-20T18:00:00.000Z' },
  { matchId: 'web-2026-12-19-ville-c-ville-d', homeName: 'Ville C', awayName: 'Ville D', homeGoals: 0, awayGoals: 0, settledAt: '2026-12-19T18:00:00.000Z' },
  { matchId: 4501, homeName: 'Ville E', awayName: 'Ville F', homeGoals: 3, awayGoals: 3, settledAt: '2026-12-18T18:00:00.000Z' },
  { matchId: 'evt-b', homeName: 'Ville G', awayName: 'Ville H', homeGoals: 1, awayGoals: 4, settledAt: '2026-12-17T18:00:00.000Z' },
  { matchId: 'web 2026/12/19', homeName: 'Ville I', awayName: 'Ville J', homeGoals: 2, awayGoals: 2, settledAt: '2026-12-16T18:00:00.000Z' },
  { matchId: 'evt-a', homeName: 'Ville A', awayName: 'Ville B', homeGoals: 9, awayGoals: 9, settledAt: '2026-12-01T18:00:00.000Z' },
  { homeName: 'Ville K', awayName: 'Ville L', homeGoals: 5, awayGoals: 5, settledAt: '2026-11-30T18:00:00.000Z' }
];
const PRONOSTICS = [
  { matchId: 'evt-a', market: 'Résultat', status: 'correct' },
  { matchId: 'evt-a', market: 'Les 2 équipes marquent', status: 'pending' },
  { matchId: '4501', market: 'Résultat', status: 'pending' },
  { matchId: 'evt-b', market: 'Résultat', status: 'incorrect' },
  { matchId: 'web 2026/12/19', market: 'Résultat', status: 'pending' },
  { matchId: 'evt-sans-resultat', market: 'Résultat', status: 'pending' }
];
// L'écran d'avant, à l'identique : l'historique range tous les résultats reçus dans un objet (le dernier écrit gagne) ;
// la page d'un pronostic prend le premier dont l'identifiant est exactement celui de la page.
const carteDeLHistorique = (results) => {
  const scores = {};
  for (const result of results) scores[result.matchId] = { home: result.homeGoals, away: result.awayGoals };
  return scores;
};
const scoreDeLaPage = (results, matchId) => {
  const result = results.find((r) => r.matchId === matchId);
  return result ? { home: result.homeGoals, away: result.awayGoals } : undefined;
};
const IDS_LUS = ['evt-a', 'evt-b', '4501', 4501, 'web 2026/12/19', 'evt-sans-resultat', 'web-2026-12-19-ville-c-ville-d', 'undefined', 'evt-absent'];

test('V4-1 — les résultats des pronostics et ceux d’un match : mêmes objets, même ordre ; le même score à l’écran qu’avec tous les résultats', () => {
  const filtres = resultatsDesPronostics(RESULTATS, PRONOSTICS);
  assert.deepEqual(filtres.map((r) => RESULTATS.indexOf(r)), [0, 2, 3, 4, 5], 'les mêmes objets, dans le même ordre (doublon gardé, 4501 retrouvé par « 4501 »)');
  assert.ok(filtres.length < RESULTATS.length, 'témoin : le filtre retire des résultats');
  const avant = carteDeLHistorique(RESULTATS);
  const apres = carteDeLHistorique(filtres);
  for (const pronostic of PRONOSTICS) assert.deepEqual(apres[pronostic.matchId], avant[pronostic.matchId], `historique : ${pronostic.matchId}`);
  assert.deepEqual(avant['evt-a'], { home: 9, away: 9 }, 'témoin : l’historique d’avant gardait le doublon le plus ancien, et le garde encore');
  assert.notEqual(avant['web-2026-12-19-ville-c-ville-d'], undefined, 'témoin : un résultat sans pronostic était chargé (jamais lu par l’écran)');
  for (const id of IDS_LUS) {
    const duMatch = resultatsDuMatch(RESULTATS, id);
    assert.ok(duMatch.every((r) => RESULTATS.includes(r)), `${id} : les mêmes objets`);
    assert.deepEqual(duMatch, RESULTATS.filter((r) => String(r.matchId) === String(id)), `${id} : le même ordre`);
    assert.deepEqual(scoreDeLaPage(duMatch, id), scoreDeLaPage(RESULTATS, id), `page d’un pronostic : ${id}`);
  }
  assert.deepEqual(scoreDeLaPage(resultatsDuMatch(RESULTATS, 'evt-a'), 'evt-a'), { home: 2, away: 1 }, 'témoin : la page prend le plus récent');
  assert.deepEqual(resultatsDesPronostics(RESULTATS, []), []);
  assert.deepEqual(resultatsDesPronostics([], PRONOSTICS), []);
  assert.deepEqual(resultatsDuMatch(RESULTATS, 'evt-absent'), []);
});

test('V4-2 — la vraie application, copie isolée, fichiers fabriqués : les routes légères des résultats ; la réponse courte du scan', () => {
  const fichierDesPronostics = PRONOSTICS.map((p, i) => ({ id: `p-${i}`, day: '2026-12-15', homeName: 'Ville A', awayName: 'Ville B', league: 'Essai', predictedOutcome: 'home', predictedLabel: 'Ville A', predictedOdds: 1.8, lastSeenAt: `2026-12-15T1${i}:00:00.000Z`, firstSeenAt: '2026-12-15T10:00:00.000Z', ...p }));
  const r = executerIsole(path.join(SERVEUR, 'test', 'aides', 'script-vitesse-v4.mjs'), { runtime: { 'match-results.json': RESULTATS, 'predictions.json': fichierDesPronostics } });
  assert.equal(r.reseau, false, 'aucun appel réseau');
  assert.ok(r.json, `le script n’a pas rendu sa ligne : ${r.sortie.slice(-400)} ${r.erreurs.slice(-800)}`);
  const s = r.json;
  // Témoin : la liste entière lit bien le fichier fabriqué (avec les champs neutres ajoutés à la lecture).
  assert.equal(s.tout.code, 200);
  assert.equal(s.tout.corps.results.length, RESULTATS.length);
  assert.equal(s.tout.corps.results[0].homeScore, 2);
  const tout = s.tout.corps.results;
  const ids = new Set(fichierDesPronostics.map((p) => String(p.matchId)));
  assert.equal(s.desPronostics.code, 200);
  assert.deepEqual(s.desPronostics.corps, { results: tout.filter((x) => ids.has(String(x.matchId))) });
  assert.equal(s.desPronostics.corps.results.length, 5);
  assert.equal(s.duMatch.code, 200);
  assert.deepEqual(s.duMatch.corps, { results: tout.filter((x) => x.matchId === 'evt-a') });
  assert.equal(s.duMatch.corps.results.length, 2);
  assert.deepEqual(s.duMatchCode.corps, { results: tout.filter((x) => x.matchId === 'web 2026/12/19') });
  assert.equal(s.duMatchCode.corps.results.length, 1, 'un identifiant encodé (espace, barres) retrouvé');
  assert.deepEqual(s.absent, { code: 200, corps: { results: [] }, brut: '{"results":[]}' });
  // Le scan : la réponse courte, le nombre seulement ; sans elle (ou avec une autre valeur), le journal entier comme avant.
  assert.equal(s.courte.code, 201);
  assert.deepEqual(s.courte.corps, { enregistres: 2 });
  assert.equal(s.longue.code, 201);
  assert.deepEqual(s.longue.corps.entries.map((e) => e.matchId).sort(), [...fichierDesPronostics.map((p) => String(p.matchId)), 'evt-neuf-1', 'evt-neuf-2', 'evt-neuf-3'].sort(), 'le journal entier, avec les deux entrées de la réponse courte : elles ont bien été écrites');
  assert.equal(s.autre.code, 201);
  assert.equal(s.autre.corps.entries.length, fichierDesPronostics.length + 4);
  assert.equal(s.refus.code, 400, 'une demande vide reste refusée, réponse courte ou non');
  // Relecture du lot : la réponse courte écrit exactement ce qu'écrit la réponse longue, validation comprise.
  assert.deepEqual(s.courteSale, { code: 201, corps: { enregistres: 1 }, brut: '{"enregistres":1}' });
  assert.equal(s.refusCourt.code, 400, 'une entrée sans équipe à domicile reste refusée en réponse courte');
  assert.equal(s.longueSale.code, 201);
  const journal = s.longueSale.corps.entries;
  assert.equal(journal.length, fichierDesPronostics.length + 6, 'les 6 du fichier, les 4 du début, les deux « sales » ; rien du refus');
  assert.ok(!journal.some((e) => e.matchId === 'evt-sans-nom'), 'le refus n’a rien écrit');
  const ecrite = (id) => {
    const e = journal.find((x) => x.matchId === id);
    assert.ok(e, id);
    const { id: _id, matchId: _m, firstSeenAt: _f, lastSeenAt: _l, ...reste } = e;
    return reste;
  };
  assert.deepEqual(ecrite('evt-sale-c'), ecrite('evt-sale-l'), 'la même entrée écrite, réponse courte ou longue');
  // Témoin : la validation a bien eu lieu (cote en nombre, avantage à 0, coup d'envoi illisible écarté).
  const c = ecrite('evt-sale-c');
  assert.deepEqual([c.predictedOdds, c.edgePercent, c.commenceTime], [1.8, 0, null]);
});

let rendu = null;
test.before(async () => {
  if (!optionsDuRendu.skip) rendu = await ouvrirLeRendu({ cibles: /[\\/]Prediction(sHistory|MatchDetail)View\.vue$/ });
});
test.after(async () => {
  if (rendu) await rendu.fermer();
});

const reponsesDesPages = (matchId = null) => [
  [/\/predictions$/, { code: 200, corps: { entries: [] } }],
  [/\/bets$/, { code: 200, corps: { bets: [] } }],
  [/\/match-ai-analysis\/ids$/, { code: 200, corps: { matchIds: [] } }],
  [/\/matches\?source=odds-api$/, { code: 200, corps: { matches: [] } }],
  [/\/ai-analysis\/status$/, { code: 200, corps: { connected: false } }],
  [/\/match-ai-analysis\/match\/.+$/, { code: 200, corps: { entry: null } }],
  [/\/match-results\/des-pronostics$/, { code: 200, corps: { results: RESULTATS } }],
  [/\/odds\/closing-value\?scope=predictions$/, { code: 503, corps: { error: 'indisponible (essai)' } }],
  ...(matchId ? [[new RegExp(`/match-results/match/${encodeURIComponent(matchId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), { code: 200, corps: { results: RESULTATS } }]] : [])
];
const pageDesResultats = (appels) => appels.filter((a) => a.includes('/match-results'));

test('V4-3 — l’historique rendu : les seuls résultats des pronostics, jamais tous ; les mêmes autres demandes ; la page se signale', optionsDuRendu, async () => {
  const { default: Historique } = await rendu.charger('/src/views/PredictionsHistoryView.vue');
  const { usePredictionsStore } = await rendu.charger('/src/stores/predictionsStore.js');
  let p = null;
  const refusAvant = rendu.interdits.length;
  const r = await rendu.rendre(Historique, {}, reponsesDesPages(), { avant: (pinia) => { p = usePredictionsStore(pinia); } });
  assert.deepEqual(rendu.interdits.slice(refusAvant), []);
  assert.deepEqual(pageDesResultats(r.appels), [`GET ${API}/match-results/des-pronostics`]);
  assert.deepEqual(r.appels.filter((a) => !a.includes('/match-results')).sort(), [`GET ${API}/bets`, `GET ${API}/match-ai-analysis/ids`, `GET ${API}/matches?source=odds-api`, `GET ${API}/odds/closing-value?scope=predictions`, `GET ${API}/predictions`].sort(), 'les demandes d’avant, sans rien de plus');
  assert.equal(p.pagesOuvertes, 1, 'l’historique se signale à son montage');
});

test('V4-4 — la page d’un pronostic rendue : les seuls résultats de son match (identifiant encodé), jamais tous', optionsDuRendu, async () => {
  const { default: Page } = await rendu.charger('/src/views/PredictionMatchDetailView.vue');
  const { usePredictionsStore } = await rendu.charger('/src/stores/predictionsStore.js');
  for (const matchId of ['evt-a', 'web 2026/12/19']) {
    let p = null;
    const refusAvant = rendu.interdits.length;
    const r = await rendu.rendre(Page, { matchId }, reponsesDesPages(matchId), { avant: (pinia) => { p = usePredictionsStore(pinia); } });
    assert.deepEqual(rendu.interdits.slice(refusAvant), [], matchId);
    assert.deepEqual(pageDesResultats(r.appels), [`GET ${API}/match-results/match/${encodeURIComponent(matchId)}`], matchId);
    assert.ok(r.appels.includes(`GET ${API}/predictions`), `${matchId} : le journal vide est lu, comme avant`);
    assert.equal(p.pagesOuvertes, 1, `${matchId} : la page se signale à son montage`);
  }
});

// Une sonde : le scan de Mes paris (recordFindings) ou deux contrôles de la version des données, attendus par le rendu.
async function sonde(geste, { entries = [], pagesOuvertes = 0, reponses = [], posts = null } = {}) {
  const { usePredictionsStore } = await rendu.charger('/src/stores/predictionsStore.js');
  const { useDataAutoRefresh } = await rendu.charger('/src/composables/useDataAutoRefresh.js');
  const { h, onServerPrefetch } = await imp(path.join(UI, 'node_modules', 'vue', 'index.mjs'));
  let p = null;
  const Sonde = {
    setup() {
      const { check } = useDataAutoRefresh();
      onServerPrefetch(async () => {
        if (geste === 'scan') await p.recordFindings(Array.from({ length: 230 }, (_, i) => ({ matchId: `evt-${i}` })));
        else {
          await check();
          await check();
        }
      });
      return () => h('div');
    }
  };
  const fetchDuRendu = globalThis.fetch;
  const envois = [];
  globalThis.fetch = async (url, opts = {}) => {
    if ((opts.method ?? 'GET') !== 'POST' || !posts) return fetchDuRendu(url, opts);
    envois.push({ url: String(url), n: JSON.parse(opts.body).entries.length });
    const rep = posts(envois.length);
    return { ok: rep.code < 400, status: rep.code, headers: { get: () => 'application/json' }, json: async () => rep.corps };
  };
  try {
    const r = await rendu.rendre(Sonde, {}, reponses, { avant: (pinia) => { p = usePredictionsStore(pinia); p.entries = entries; p.pagesOuvertes = pagesOuvertes; } });
    return { r, p, envois };
  } finally {
    globalThis.fetch = fetchDuRendu;
  }
}
const JOURNAL = [{ id: 'j1', matchId: 'evt-j' }];
const RELU = [{ id: 'j1', matchId: 'evt-j' }, { id: 'j2', matchId: 'evt-k' }];
const versions = () => {
  let n = 0;
  return [[/\/data-version$/, () => ({ code: 200, corps: { version: `v${++n}`, updatedAt: null } })], [/\/predictions$/, { code: 200, corps: { entries: RELU } }]];
};

test('V4-5 — le scan de Mes paris : paquets de 100 en réponse courte ; journal oublié sans page ouverte, relu avec une ; un échec le garde', optionsDuRendu, async () => {
  const courte = () => ({ code: 201, corps: { enregistres: 100 } });
  const a = await sonde('scan', { entries: JOURNAL, posts: courte, reponses: versions() });
  assert.deepEqual(a.envois, [100, 100, 30].map((n) => ({ url: `${API}/predictions?reponse=courte`, n })));
  assert.deepEqual(sansProxy(a.p.entries), [], 'sans page ouverte : le journal est oublié');
  assert.equal(a.p.recordError, null);
  assert.ok(!a.r.appels.includes(`GET ${API}/predictions`), 'et pas relu');
  const b = await sonde('scan', { entries: JOURNAL, pagesOuvertes: 1, posts: courte, reponses: versions() });
  assert.deepEqual(sansProxy(b.p.entries), RELU, 'une page ouverte : le journal est relu par GET (masque des buts et « à vérifier »)');
  assert.equal(b.r.appels.filter((x) => x === `GET ${API}/predictions`).length, 1, 'relu une seule fois, après le dernier paquet');
  const c = await sonde('scan', { entries: JOURNAL, posts: (n) => (n === 2 ? { code: 400, corps: { error: 'refusé' } } : courte()), reponses: versions() });
  assert.equal(c.envois.length, 2, 'arrêt au paquet refusé');
  assert.equal(c.p.recordError, 'refusé');
  assert.deepEqual(sansProxy(c.p.entries), JOURNAL, 'un échec garde le journal, comme avant');
});

test('V4-6 — le rafraîchissement : le journal relu si une page le montre, sinon oublié ; jamais relu s’il est vide', optionsDuRendu, async () => {
  const a = await sonde('controle', { entries: JOURNAL, pagesOuvertes: 0, reponses: versions() });
  assert.ok(!a.r.appels.includes(`GET ${API}/predictions`), 'sans page ouverte : pas de téléchargement');
  assert.deepEqual(sansProxy(a.p.entries), [], 'oublié');
  const b = await sonde('controle', { entries: JOURNAL, pagesOuvertes: 1, reponses: versions() });
  assert.ok(b.r.appels.includes(`GET ${API}/predictions`), 'une page ouverte : relu');
  assert.deepEqual(sansProxy(b.p.entries), RELU);
  const c = await sonde('controle', { entries: [], pagesOuvertes: 1, reponses: versions() });
  assert.ok(!c.r.appels.includes(`GET ${API}/predictions`), 'vide : jamais relu, comme avant');
  assert.equal(c.r.appels.filter((x) => x.endsWith('/data-version')).length, 2, 'témoin : deux contrôles, la version a changé');
  const { usePredictionsStore } = await rendu.charger('/src/stores/predictionsStore.js');
  const { createPinia } = await imp(path.join(UI, 'node_modules', 'pinia', 'dist', 'pinia.mjs'));
  const p = usePredictionsStore(createPinia());
  p.ouvrirUnePage();
  p.ouvrirUnePage();
  p.fermerUnePage();
  assert.equal(p.pagesOuvertes, 1);
  p.fermerUnePage();
  p.fermerUnePage();
  assert.equal(p.pagesOuvertes, 0, 'jamais sous zéro');
  for (const vue of ['PredictionsHistoryView.vue', 'PredictionMatchDetailView.vue']) {
    const texte = lireUi('views', vue);
    assert.equal(texte.split('predictionsStore.ouvrirUnePage();').length - 1, 1, `${vue} : se signale une fois au montage`);
    assert.match(texte, /^onUnmounted\(\(\) => predictionsStore\.fermerUnePage\(\)\);$/m, `${vue} : et au démontage`);
  }
});

const FICHIERS_DU_LOT = [
  'server/src/api/controllers/matchResultsDesPronostics.controller.js',
  'server/src/api/routes/matchResults.routes.js',
  'server/src/api/controllers/predictions.controller.js',
  'server/test/vitesseV4.test.mjs',
  'server/test/aides/script-vitesse-v4.mjs',
  'ui/src/services/matchResultsApi.js',
  'ui/src/services/predictionsApi.js',
  'ui/src/stores/predictionsStore.js',
  'ui/src/composables/useDataAutoRefresh.js',
  'ui/src/views/PredictionsHistoryView.vue',
  'ui/src/views/PredictionMatchDetailView.vue'
];

test('V4-8 — journal vide : « Lecture du journal… » pendant la lecture, l’échec et « Réessayer » s’il a échoué, le message d’avant une fois finie', optionsDuRendu, async () => {
  const { usePredictionsStore } = await rendu.charger('/src/stores/predictionsStore.js');
  const espaces = (t) => t.replace(/\s+/g, ' ');
  const PAGES = [
    ['PredictionsHistoryView.vue', {}, /Aucun match scanné/, /La lecture du journal a échoué \(indisponible \(essai\)\) — clique sur « Actualiser »/],
    ['PredictionMatchDetailView.vue', { matchId: 'evt-a' }, /Match introuvable/, null]
  ];
  for (const [vue, props, fini, bandeau] of PAGES) {
    const { default: Page } = await rendu.charger(`/src/views/${vue}`);
    // Le journal vide, la lecture remplacée par un compteur : l’état de la lecture est posé par l’essai.
    const etat = async (loading, error) => {
      let lectures = 0;
      const refusAvant = rendu.interdits.length;
      const r = await rendu.rendre(Page, props, reponsesDesPages(props.matchId ?? null), {
        avant: (pinia) => {
          const p = usePredictionsStore(pinia);
          p.fetchPredictions = async () => {
            lectures += 1;
          };
          p.loading = loading;
          p.error = error;
        }
      });
      assert.deepEqual(rendu.interdits.slice(refusAvant), [], vue);
      assert.equal(lectures, 1, `${vue} : le journal vide est demandé à l’ouverture`);
      return espaces(r.texte);
    };
    const enCours = await etat(true, null);
    assert.match(enCours, /Lecture du journal…/, vue);
    assert.doesNotMatch(enCours, fini, `${vue} : pas de « vide » pendant la lecture`);
    assert.doesNotMatch(enCours, /La lecture a échoué|Réessayer/, vue);
    const echec = await etat(false, 'indisponible (essai)');
    assert.match(echec, /Journal des pronostics illisible/, vue);
    assert.match(echec, /La lecture a échoué : indisponible \(essai\)/, vue);
    assert.match(echec, /Réessayer/, vue);
    if (bandeau) assert.match(echec, bandeau, `${vue} : le bandeau dit l’échec`);
    assert.doesNotMatch(echec, fini, `${vue} : pas de « vide » après un échec`);
    assert.doesNotMatch(echec, /Lecture du journal…/, vue);
    const fin = await etat(false, null);
    assert.match(fin, fini, `${vue} : témoin, le message d’avant une fois la lecture finie`);
    assert.doesNotMatch(fin, /Lecture du journal…|La lecture a échoué|Réessayer/, vue);
    // « Réessayer » relit le journal (le même geste que « Actualiser »).
    assert.match(lireUi('views', vue), /<AppButton variant="secondary" size="sm" @click="predictionsStore\.fetchPredictions">\s*<template #icon><AppIcon name="refresh" :size="14" \/><\/template>\s*Réessayer\s*<\/AppButton>/, vue);
  }
});

test('V4-7 — les fichiers du lot : hors du moteur ; les routes et le traitement des résultats d’avant inchangés', async () => {
  const V = await imp(path.join(SERVEUR, 'src', 'core', 'engine', 'engineVersions.js'));
  const { fichiers, dossiers } = V.MODULES_DU_MOTEUR;
  assert.ok(fichiers.length + dossiers.length > 5, 'la liste du moteur est lue');
  const duMoteur = (rel) => [...fichiers, ...dossiers].some((m) => rel === `server/src/${m}` || rel.startsWith(`server/src/${m}/`));
  assert.ok(duMoteur(`server/src/${fichiers[0]}`) && duMoteur(`server/src/${dossiers[0]}/x.js`), 'témoins : la règle reconnaît un fichier et un dossier du moteur');
  for (const rel of FICHIERS_DU_LOT) {
    assert.ok(fs.existsSync(path.join(SERVEUR, '..', ...rel.split('/'))), `${rel} existe`);
    assert.ok(!duMoteur(rel), `${rel} : hors du moteur`);
  }
  const routes = lireSrc('api', 'routes', 'matchResults.routes.js');
  assert.match(routes, /^router\.get\('\/', asyncHandler\(getMatchResults\)\);$/m, 'la liste entière reste');
  assert.match(routes, /^router\.post\('\/', asyncHandler\(postMatchResult\)\);$/m);
  assert.match(routes, /^router\.get\('\/des-pronostics', asyncHandler\(getResultatsDesPronostics\)\);$/m);
  assert.match(routes, /^router\.get\('\/match\/:matchId', asyncHandler\(getResultatsDuMatch\)\);$/m);
  const ctrl = lireSrc('api', 'controllers', 'matchResultsDesPronostics.controller.js');
  assert.deepEqual([...ctrl.matchAll(/^import .*$/gm)].map((m) => m[0]), ["import { listMatchResults } from '../../data/repositories/matchResultsRepository.js';", "import { listPredictions } from '../../data/repositories/predictionsRepository.js';"]);
  assert.doesNotMatch(ctrl, /writeFile|writeJson|upsert|record|fetch\(/);
  assert.match(lireSrc('api', 'controllers', 'predictions.controller.js'), /export function getPredictions\(req, res\) \{\n {2}res\.json\(\{ entries: avecAVerifier\(listPredictions\(\), regleAVerifier\(\)\) \}\);\n\}/, 'la lecture du journal inchangée');
  // Le traitement des réponses, à l'octet : seule la demande change (les résultats reçus sont rangés comme avant).
  assert.match(lireUi('views', 'PredictionsHistoryView.vue'), /matchResultsApi\n {4}\.desPronostics\(\)\n {4}\.then\(\(\{ results \}\) => \{\n {6}for \(const result of results\) \{\n {8}scores\[result\.matchId\] = \{ home: result\.homeGoals, away: result\.awayGoals \};\n {8}resultatsConnus\[result\.matchId\] = \{ home: result\.homeGoals, away: result\.awayGoals \};\n {6}\}\n {4}\}\)\n {4}\.catch\(\(\) => \{\}\);/);
  assert.match(lireUi('views', 'PredictionMatchDetailView.vue'), /matchResultsApi\n {4}\.duMatch\(props\.matchId\)\n {4}\.then\(\(\{ results \}\) => \{\n {6}const result = results\.find\(\(r\) => r\.matchId === props\.matchId\);\n {6}if \(result\) scores\[props\.matchId\] = \{ home: result\.homeGoals, away: result\.awayGoals \};\n {4}\}\)\n {4}\.catch\(\(\) => \{\}\);/);
  for (const vue of ['PredictionsHistoryView.vue', 'PredictionMatchDetailView.vue']) assert.doesNotMatch(lireUi('views', vue), /matchResultsApi\s*\.list\(\)/, `${vue} : plus jamais tous les résultats`);
  assert.doesNotMatch(lireUi('stores', 'predictionsStore.js'), /predictionsApi\.record\(/, 'le scan ne demande plus le journal entier');
});
