/**
 * reglesR1.test.mjs — le lot A2 de la séance 365Scores (annexe H.4, 03/12/2026) : les modules de cotes à la règle R1.
 * Tout passe par un fetch simulé et une horloge virtuelle : aucune requête réseau, aucune base ouverte (une base
 * « interdite » lève au premier usage), aucun fichier lu ni écrit (client et hôte sans fichier de santé).
 *
 *   T1 TÉMOIN 365Scores : après un 403 sur une feuille, 0 requête de cotes dans la même passe (avant-match, direct,
 *      rattrapage) ; le rattrapage ne compte pas ce jour en échec. Rouge connu : la fermeture non partagée (un client
 *      à part pour scores365Odds.js).
 *   T2 l'inverse : un 403 ou un 429 reçu par une liste de cotes ferme 365Scores pour les autres étapes, sans redemande ;
 *      comptés dans la santé, sorte « cotes ».
 *   T3 R1 sur les cotes 365Scores : Accept seul, une seule file avec le reste du client (1 s), une seule redemande après
 *      5 s sur 5xx ou réseau, aucune sur 401 ; la redemande retenue quand le budget de l'appel n'en laisse pas.
 *   T4 TÉMOIN ESPN : après un 403 sur un tableau lu par l'hôte (la future lectureEspn), 0 requête ESPN de cotes ni de
 *      statistiques dans la même passe. Rouge connu : la fermeture non partagée (un hôte à part pour espnOdds.js).
 *   T5 l'inverse ESPN et le statut rendu en erreur : httpStatus (403, 429, 503) dans le rendu des fetch…, status
 *      toujours null en erreur ; 400 et 404 = « pas de données », pas une panne.
 *   T6 R1 sur ESPN : Accept seul, une seule file pour espnOdds.js et espnMatchStatsProvider.js (1 s), le compteur par
 *      sorte ; un 404 de statistiques n'est plus redemandé (avant : quatre requêtes).
 *   T7 l'hôte ESPN seul : la fermeture sur refus gardée 180 min et reprise au démarrage, les pannes de suite, les
 *      demandes mal formées, un 403 jamais pris pour « pas de données ».
 *   T8 les sources : plus d'en-tête de navigateur ni de fetch direct dans les trois modules ; chacun passe par le
 *      client ou l'hôte partagé.
 *   T9 reprise du 03/12 (décision de l'orchestrateur) : les gros samedis dans scores365Odds.js, sur les réponses
 *      enregistrées du 05/12 — le matin rendu en +13:00 couvre le trou, le jour est lu. Rouge connu n° 1 : l'ancien
 *      contrôle exact (le jour en échec, abandonné après trois passes). Rouge n° 2 : un matin en −01:00 reste refusé ;
 *      un matin en +00:00 aussi.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerClient365, poserClientPartage365 } from '../src/data/sources365/client365.js';
import { creerHoteEspn, poserHotePartageEspn, REGLAGES_ESPN } from '../src/data/sources365/hoteEspn.js';
import * as cotes365 from '../src/data/providers/scores365Odds.js';
import * as cotesEspn from '../src/data/providers/espnOdds.js';
import * as statsEspn from '../src/data/providers/espnMatchStatsProvider.js';

// Aucun réseau : un appel au vrai fetch est noté, et lève.
const appelsInterdits = [];
globalThis.fetch = (url) => {
  appelsInterdits.push(String(url));
  throw new Error('réseau interdit dans reglesR1.test.mjs');
};

/** Une base qu'aucun chemin de ces essais ne doit toucher : le premier usage lève. */
const BASE_INTERDITE = new Proxy(
  {},
  {
    get(_, cle) {
      throw new Error(`base touchée (${String(cle)}) : interdit dans ces essais`);
    }
  }
);

const T0 = Date.parse('2026-12-03T12:00:00Z');
const JOUR_DE_T0 = '2026-12-03';
const ACCEPT_SEUL = { Accept: 'application/json' };
const jourIso = (t) => new Date(t).toISOString().slice(0, 10);
// Les modules de cotes comptent les jours sur la vraie horloge : les rencontres sont donc datées d'aujourd'hui.
const AUJOURDHUI = jourIso(Date.now());
const DEMAIN = jourIso(Date.now() + 86_400_000);

function fausseHorloge(t = T0) {
  const h = { t, attentes: [] };
  h.maintenant = () => h.t;
  h.attendre = async (ms) => {
    h.attentes.push(ms);
    h.t += ms;
  };
  return h;
}

/** Un faux fetch : `repondre(url, n)` rend { status, json | texte } ou lève (réseau coupé). Chaque appel « dure » 50 ms. */
function fauxFetch(horloge, repondre) {
  const appels = [];
  let enVol = 0;
  let max = 0;
  const f = async (url, init = {}) => {
    enVol++;
    max = Math.max(max, enVol);
    const appel = { url: String(url), init, debut: horloge.maintenant() };
    appels.push(appel);
    try {
      await new Promise((resolve) => setImmediate(resolve));
      horloge.t += 50;
      const rep = await repondre(String(url), appels.length);
      const status = rep.status ?? 200;
      const corps = rep.texte ?? JSON.stringify(rep.json ?? {});
      return { ok: status >= 200 && status < 300, status, text: async () => corps };
    } finally {
      appel.fin = horloge.maintenant();
      enVol--;
    }
  };
  f.appels = appels;
  f.max = () => max;
  return f;
}

/** Les écarts entre la fin d'une requête et le départ de la suivante. */
const ecarts = (appels) => appels.slice(1).map((a, i) => a.debut - appels[i].fin);

/** Un client 365Scores à faux fetch posé comme client partagé, le temps de `corps` ; l'ancien est remis ensuite. */
async function avecClient365(repondre, corps) {
  const h = fausseHorloge();
  const f = fauxFetch(h, repondre);
  const client = creerClient365({ fetchImpl: f, horloge: h, fichierSante: null });
  const avant = poserClientPartage365(client);
  try {
    await corps({ h, f, client });
  } finally {
    // Celui qu'on retire est bien le nôtre : aucun client « de l'appli » (et son fichier de santé) créé en douce.
    assert.equal(poserClientPartage365(avant), client);
  }
  assert.deepEqual(appelsInterdits, []);
}

/** Un hôte ESPN à faux fetch posé comme hôte partagé, le temps de `corps`. */
async function avecHoteEspn(repondre, corps, options = {}) {
  const h = fausseHorloge();
  const f = fauxFetch(h, repondre);
  const hote = creerHoteEspn({ fetchImpl: f, horloge: h, fichierSante: null, ...options });
  const avant = poserHotePartageEspn(hote);
  try {
    await corps({ h, f, hote });
  } finally {
    assert.equal(poserHotePartageEspn(avant), hote);
  }
  assert.deepEqual(appelsInterdits, []);
}

const rencontre = (date, extra = {}) => ({ league: 'EPL', date, homeName: 'Arsenal', awayName: 'Chelsea', homeId: 9825, awayId: 8455, ...extra });
const LISTE_VIDE = { json: { games: [], competitions: [], competitors: [] } };
const TABLEAU_VIDE = { json: { events: [] } };

test('T1 TÉMOIN 365Scores : après un 403 sur une feuille, 0 requête de cotes dans la même passe ; le jour du rattrapage n’est pas compté en échec', async () => {
  assert.ok(cotes365.LIGUES.EPL, 'EPL suivie par scores365Odds.js');
  await avecClient365(
    (url, n) => (n === 1 ? { status: 403, texte: 'Forbidden' } : LISTE_VIDE),
    async ({ f, client }) => {
      await assert.rejects(client.feuille(4894137), (e) => e.nature === 'acces-refuse' && e.statut === 403 && e.requetes === 1);
      assert.equal(f.appels.length, 1);
      assert.match(f.appels[0].url, /\/web\/game\/\?.*gameId=4894137/);

      const avantMatch = await cotes365.collectUpcoming({ fixtures: [rencontre(DEMAIN)], database: BASE_INTERDITE });
      const direct = await cotes365.collectLive({ fixtures: [rencontre(AUJOURDHUI)], database: BASE_INTERDITE });
      const rattrapage = await cotes365.backfill({ database: BASE_INTERDITE, budget: 20, state: { cursor: '2026-11-28' }, apply: false });

      assert.equal(f.appels.length, 1, 'aucune requête 365Scores de cotes après le 403');
      assert.deepEqual([avantMatch.requests, direct.requests, rattrapage.requests], [0, 0, 0]);
      for (const sortie of [avantMatch, direct, rattrapage]) assert.match(sortie.errors.join(' | '), /client 365Scores fermé/);
      assert.deepEqual([avantMatch.quotes.length, direct.quotes.length, rattrapage.quotes.length], [0, 0, 0]);
      // Le jour du rattrapage n'y est pour rien : repris à la passe suivante, pas « 2026-11-28#1 ».
      assert.equal(rattrapage.cursor, '2026-11-28');
      assert.deepEqual(rattrapage.bilan.joursEnEchec, ['2026-11-28']);

      const s = client.sante();
      assert.equal(s.parType.cotes, undefined, 'aucune requête de cotes comptée');
      assert.ok(s.refus.ferme >= 3, `refus « ferme » : ${s.refus.ferme}`);
      assert.equal(s.dernierRefus.type, 'cotes');
      assert.equal(client.etat().ferme.nature, 'acces-refuse');
    }
  );
});

test('T2 l’inverse : un 403 ou un 429 sur une liste de cotes ferme 365Scores pour les autres étapes, sans redemande ; compté en « cotes »', async () => {
  for (const [statut, nature] of [
    [403, 'acces-refuse'],
    [429, 'limite']
  ]) {
    await avecClient365(
      () => ({ status: statut, texte: 'non' }),
      async ({ f, client }) => {
        const sortie = await cotes365.collectUpcoming({ fixtures: [rencontre(DEMAIN)], database: BASE_INTERDITE });
        assert.equal(f.appels.length, 1, `${statut} : une seule requête, aucune redemande`);
        assert.equal(sortie.requests, 1);
        assert.match(f.appels[0].url, /^https:\/\/webws\.365scores\.com\/web\/games\/\?appTypeId=1&/);
        assert.match(sortie.errors.join(' | '), new RegExp(`HTTP ${statut}`));
        const ferme = client.etat().ferme;
        assert.equal(ferme.nature, nature);
        assert.equal(ferme.type, 'cotes');
        assert.equal(Date.parse(ferme.pasAvant) - Date.parse(ferme.le), 180 * 60_000);
        // Les étapes 365 de la même passe : refusées sans requête.
        await assert.rejects(client.feuille(4894137), (e) => e.nature === 'ferme' && e.sansRequete && e.requetes === 0);
        await assert.rejects(client.jour(DEMAIN), (e) => e.nature === 'ferme' && e.sansRequete);
        assert.equal(f.appels.length, 1);
        const s = client.sante();
        assert.equal(s.parType.cotes.requetes, 1);
        assert.equal(s.parType.cotes.echecs, 1);
        assert.equal(s.parType.cotes.redemandes, 0);
        assert.equal(s.parJour[JOUR_DE_T0].parType.cotes, 1);
        assert.equal(s.derniereErreur.statut, statut);
      }
    );
  }
});

test('T3 R1 sur les cotes 365Scores : Accept seul, la file du client (1 s), une redemande après 5 s sur 5xx ou réseau, aucune sur 401, redemande retenue faute de budget', async () => {
  // a) Avant-match et une feuille en même temps : une seule file, 1 s entre deux requêtes, Accept seul partout.
  await avecClient365(
    (url) => (url.includes('/web/game/') ? { status: 404, texte: 'introuvable' } : LISTE_VIDE),
    async ({ f, client }) => {
      const [sortie] = await Promise.all([
        cotes365.collectUpcoming({ fixtures: [rencontre(AUJOURDHUI), rencontre(DEMAIN, { homeName: 'Leeds United', homeId: 8463 })], database: BASE_INTERDITE }),
        assert.rejects(client.feuille(1), (e) => e.nature === 'introuvable')
      ]);
      assert.equal(sortie.requests, 2);
      assert.equal(f.appels.length, 3);
      assert.equal(f.max(), 1, 'jamais deux requêtes en vol');
      for (const e of ecarts(f.appels)) assert.ok(e >= 1000, `écart de ${e} ms`);
      for (const a of f.appels) assert.deepEqual(a.init.headers, ACCEPT_SEUL);
      const s = client.sante();
      assert.equal(s.parType.cotes.requetes, 2);
      assert.equal(s.parType.cotes.reussites, 2);
      assert.equal(s.parJour[JOUR_DE_T0].parType.cotes, 2);
    }
  );
  // b) 503 puis réponse : une redemande, 5 s après la fin de la première.
  await avecClient365(
    (url, n) => (n === 1 ? { status: 503, texte: 'occupé' } : LISTE_VIDE),
    async ({ f, client }) => {
      const sortie = await cotes365.collectUpcoming({ fixtures: [rencontre(DEMAIN)], database: BASE_INTERDITE });
      assert.equal(f.appels.length, 2);
      assert.equal(sortie.requests, 2);
      assert.ok(f.appels[1].debut - f.appels[0].fin >= 5000);
      assert.deepEqual(sortie.errors, []);
      assert.equal(client.sante().parType.cotes.redemandes, 1);
    }
  );
  // c) Réseau coupé puis réponse : une redemande ; 401 : aucune.
  await avecClient365(
    (url, n) => {
      if (n === 1) throw new Error('ECONNRESET');
      return LISTE_VIDE;
    },
    async ({ f }) => {
      const sortie = await cotes365.collectUpcoming({ fixtures: [rencontre(DEMAIN)], database: BASE_INTERDITE });
      assert.equal(f.appels.length, 2);
      assert.deepEqual(sortie.errors, []);
    }
  );
  await avecClient365(
    () => ({ status: 401, texte: 'non' }),
    async ({ f, client }) => {
      await cotes365.collectUpcoming({ fixtures: [rencontre(DEMAIN)], database: BASE_INTERDITE });
      assert.equal(f.appels.length, 1);
      assert.equal(client.etat().ferme.nature, 'acces-refuse');
    }
  );
  // d) Rattrapage : budget 1 et un 503 → aucune redemande, et le jour n'est pas compté en échec (faute de budget).
  await avecClient365(
    () => ({ status: 503, texte: 'occupé' }),
    async ({ f }) => {
      const sortie = await cotes365.backfill({ database: BASE_INTERDITE, budget: 1, state: { cursor: '2026-11-28' }, apply: false });
      assert.equal(f.appels.length, 1);
      assert.equal(sortie.requests, 1);
      assert.equal(sortie.cursor, '2026-11-28');
    }
  );
  // e) Budget 3 et deux 503 → une redemande, puis le jour compté en échec (la source a failli).
  await avecClient365(
    () => ({ status: 503, texte: 'occupé' }),
    async ({ f }) => {
      const sortie = await cotes365.backfill({ database: BASE_INTERDITE, budget: 3, state: { cursor: '2026-11-28' }, apply: false });
      assert.equal(f.appels.length, 2);
      assert.equal(sortie.requests, 2);
      assert.equal(sortie.cursor, '2026-11-28#1');
    }
  );
});

test('T4 TÉMOIN ESPN : après un 403 sur un tableau (la future lectureEspn), 0 requête ESPN de cotes ni de statistiques dans la même passe', async () => {
  assert.ok(cotesEspn.ESPN_ODDS_SLUGS.EPL, 'EPL suivie par espnOdds.js');
  await avecHoteEspn(
    (url, n) => (n === 1 ? { status: 403, texte: 'Forbidden' } : TABLEAU_VIDE),
    async ({ f, hote }) => {
      await assert.rejects(
        hote.lire('https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=20261205&limit=1000', { type: 'tableau-jour' }),
        (e) => e.nature === 'acces-refuse' && e.statut === 403 && e.requetes === 1
      );
      assert.equal(f.appels.length, 1);

      const avantMatch = await cotesEspn.collectUpcoming({ fixtures: [rencontre(DEMAIN)], database: BASE_INTERDITE });
      const direct = await cotesEspn.collectLive({ fixtures: [rencontre(AUJOURDHUI)], database: BASE_INTERDITE });
      const baseDuRattrapage = { prepare: () => ({ all: () => [{ date: '2026-11-28', kickoff: '2026-11-28T15:00:00Z' }] }) };
      const rattrapage = await cotesEspn.backfill({ league: 'EPL', database: baseDuRattrapage, budget: 40, state: null, apply: false });
      const tableau = await cotesEspn.fetchAllScoreboard('2026-12-05');
      await assert.rejects(statsEspn.fetchMatchStats('704512'), (e) => e.nature === 'ferme' && e.sansRequete);
      await assert.rejects(statsEspn.fetchStandings('eng.1'), (e) => e.nature === 'ferme');

      assert.equal(f.appels.length, 1, 'aucune requête ESPN après le 403');
      assert.deepEqual([avantMatch.requests, direct.requests, rattrapage.requests], [0, 0, 0]);
      for (const sortie of [avantMatch, direct, rattrapage]) assert.match(sortie.errors.join(' | '), /hôte ESPN fermé/);
      assert.equal(rattrapage.done, false);
      assert.equal(tableau.status, null);
      assert.equal(tableau.httpStatus, null, 'aucune réponse : pas de statut HTTP');
      assert.match(tableau.error, /hôte ESPN fermé/);
      const s = hote.sante();
      assert.equal(s.parType.cotes, undefined);
      assert.ok(s.refus.ferme >= 5, `refus « ferme » : ${s.refus.ferme}`);
      assert.equal(hote.etat().ferme.nature, 'acces-refuse');
    }
  );
});

test('T5 l’inverse ESPN et le statut en erreur : httpStatus 403, 429, 503 ; 400 et 404 = pas de données, pas une panne', async () => {
  // 403 sur un tableau de cotes : une requête, l'hôte fermé pour les statistiques et la lecture des tableaux.
  for (const [statut, nature] of [
    [403, 'acces-refuse'],
    [429, 'limite']
  ]) {
    await avecHoteEspn(
      () => ({ status: statut, texte: 'non' }),
      async ({ f, hote }) => {
        const r = await cotesEspn.fetchAllScoreboard('2026-12-05');
        assert.deepEqual(
          { status: r.status, data: r.data, releveAt: r.releveAt, httpStatus: r.httpStatus },
          { status: null, data: null, releveAt: null, httpStatus: statut }
        );
        assert.match(r.error, new RegExp(`HTTP ${statut}`));
        assert.equal(f.appels.length, 1, 'aucune redemande');
        assert.equal(hote.etat().ferme.nature, nature);
        assert.equal(hote.etat().ferme.type, 'cotes');
        await assert.rejects(statsEspn.fetchMatchStats('704512'), (e) => e.nature === 'ferme');
        await assert.rejects(hote.lire('https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=20261205', { type: 'tableau-ligue' }), (e) => e.nature === 'ferme');
        assert.equal(f.appels.length, 1);
      }
    );
  }
  // 503 deux fois : une redemande après 5 s, puis l'erreur avec son statut.
  await avecHoteEspn(
    () => ({ status: 503, texte: 'occupé' }),
    async ({ f, hote }) => {
      const r = await cotesEspn.fetchEventOdds('eng.1', '704512');
      assert.equal(r.httpStatus, 503);
      assert.equal(r.status, null);
      assert.equal(f.appels.length, 2);
      assert.ok(f.appels[1].debut - f.appels[0].fin >= 5000);
      assert.equal(hote.etat().ferme, null, 'un 503 ne ferme pas l’hôte');
    }
  );
  // 400 et 404 : « ESPN ne connaît pas ce slug ou ce jour » — une réponse, pas une panne.
  for (const statut of [400, 404]) {
    await avecHoteEspn(
      () => ({ status: statut, texte: 'inconnu' }),
      async ({ f, hote }) => {
        const r = await cotesEspn.fetchScoreboard('eng.9', '2026-12-05');
        assert.equal(r.status, statut);
        assert.equal(r.httpStatus, statut);
        assert.equal(r.data, null);
        assert.equal(r.error, null);
        assert.equal(f.appels.length, 1);
        const s = hote.sante();
        assert.deepEqual([s.reussites, s.echecs, s.pannesDeSuite], [1, 0, 0]);
        assert.equal(hote.etat().ferme, null);
      }
    );
  }
});

test('T6 R1 sur ESPN : Accept seul, une seule file pour les cotes et les statistiques, le compteur par sorte ; un 404 de statistiques n’est plus redemandé', async () => {
  await avecHoteEspn(
    (url) => {
      if (url.includes('cdn.espn.com/core/soccer/match')) return { json: { gamepackageJSON: { boxscore: { teams: [] } } } };
      if (url.includes('cdn.espn.com/core/soccer/table')) return { json: { content: { standings: { groups: [{ standings: { entries: [] } }] } } } };
      return TABLEAU_VIDE;
    },
    async ({ f, hote }) => {
      const [avantMatch, stats, classement] = await Promise.all([
        cotesEspn.collectUpcoming({ fixtures: [rencontre(DEMAIN)], database: BASE_INTERDITE }),
        statsEspn.fetchMatchStats('704512'),
        statsEspn.fetchStandings('eng.1')
      ]);
      // Le jour ESPN de la rencontre, puis la veille (heure inconnue) : deux tableaux.
      assert.equal(avantMatch.requests, 2);
      assert.equal(stats, null);
      assert.equal(classement, null);
      assert.equal(f.appels.length, 4);
      assert.equal(f.max(), 1, 'jamais deux requêtes ESPN en vol');
      for (const e of ecarts(f.appels)) assert.ok(e >= REGLAGES_ESPN.pauseMs, `écart de ${e} ms`);
      for (const a of f.appels) assert.deepEqual(a.init.headers, ACCEPT_SEUL);
      const s = hote.sante();
      assert.deepEqual(
        Object.fromEntries(Object.entries(s.parType).map(([k, v]) => [k, v.requetes])),
        { cotes: 2, 'stats-match': 1, 'stats-classement': 1 }
      );
      assert.deepEqual(s.parJour[JOUR_DE_T0].parType, { cotes: 2, 'stats-match': 1, 'stats-classement': 1 });
    }
  );
  await avecHoteEspn(
    () => ({ status: 404, texte: 'introuvable' }),
    async ({ f, hote }) => {
      await assert.rejects(statsEspn.fetchMatchStats('1'), (e) => e.name === 'ErreurEspn' && e.nature === 'introuvable' && e.statut === 404);
      assert.equal(f.appels.length, 1);
      assert.equal(hote.etat().pannesDeSuite, 0);
    }
  );
});

test('T7 l’hôte ESPN seul : fermeture de 180 min reprise au démarrage, pannes de suite, demandes mal formées, un 403 jamais « sans données »', async () => {
  const URL_JOUR = 'https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=20261205&limit=1000';
  // a) 403 : fermé 180 min, même pour rouvrir() ; reprise par un hôte neuf ; levée à 180 min.
  {
    const h = fausseHorloge();
    const f = fauxFetch(h, () => ({ status: 403, texte: 'non' }));
    const hote = creerHoteEspn({ fetchImpl: f, horloge: h, fichierSante: null });
    // Même en se disant « sans données », un 403 reste un refus qui ferme.
    await assert.rejects(hote.lire(URL_JOUR, { type: 'tableau-jour', sansDonnees: [400, 403, 404] }), (e) => e.nature === 'acces-refuse');
    const ferme = hote.etat().ferme;
    assert.equal(Date.parse(ferme.pasAvant) - Date.parse(ferme.le), REGLAGES_ESPN.reouvertureMs);
    h.t += 179 * 60_000;
    assert.equal(hote.rouvrir(), null);
    await assert.rejects(hote.lire(URL_JOUR, { type: 'tableau-jour' }), (e) => e.nature === 'ferme');
    assert.equal(f.appels.length, 1);
    const h2 = fausseHorloge(h.t);
    const f2 = fauxFetch(h2, () => TABLEAU_VIDE);
    const relance = creerHoteEspn({ fetchImpl: f2, horloge: h2, fichierSante: null, santeLue: hote.sante() });
    assert.deepEqual(relance.etat().ferme, ferme);
    await assert.rejects(relance.lire(URL_JOUR, { type: 'cotes' }), (e) => e.nature === 'ferme');
    assert.equal(f2.appels.length, 0);
    h2.t += 60_000;
    assert.deepEqual(relance.rouvrir(), ferme);
    const lu = await relance.lire(URL_JOUR, { type: 'cotes' });
    assert.deepEqual(lu.donnees, { events: [] });
    const tard = creerHoteEspn({ fetchImpl: f2, horloge: fausseHorloge(Date.parse(ferme.le) + REGLAGES_ESPN.reouvertureMs), fichierSante: null, santeLue: hote.sante() });
    assert.equal(tard.etat().ferme, null, 'une fermeture de 180 min ou plus n’est pas reprise');
  }
  // b) Cinq pannes de suite : fermé ; rouvrir() lève cette fermeture-là sans délai. Sept 404 : rien.
  {
    const h = fausseHorloge();
    const f = fauxFetch(h, (url) => (url.includes('dates=404') ? { status: 404, texte: '' } : { status: 500, texte: 'panne' }));
    const hote = creerHoteEspn({ fetchImpl: f, horloge: h, fichierSante: null });
    for (let i = 0; i < 7; i++) await assert.rejects(hote.lire(URL_JOUR.replace('20261205', '404'), { type: 'cotes' }), (e) => e.nature === 'introuvable');
    assert.equal(hote.etat().ferme, null);
    assert.equal(hote.etat().pannesDeSuite, 0);
    for (let i = 0; i < 5; i++) await assert.rejects(hote.lire(URL_JOUR, { type: 'cotes', redemande: false }), (e) => e.nature === 'serveur' && e.statut === 500);
    assert.equal(hote.etat().ferme.raison, 'pannes-de-suite');
    assert.equal(f.appels.length, 12);
    assert.equal(hote.rouvrir().raison, 'pannes-de-suite');
    assert.equal(hote.etat().ferme, null);
  }
  // c) Demandes mal formées : refusées sans requête.
  {
    const h = fausseHorloge();
    const f = fauxFetch(h, () => TABLEAU_VIDE);
    const hote = creerHoteEspn({ fetchImpl: f, horloge: h, fichierSante: null });
    await assert.rejects(hote.lire(URL_JOUR, { type: 'inconnue' }), (e) => e.nature === 'parametre' && e.sansRequete);
    await assert.rejects(hote.lire('https://example.com/espn.com/x', { type: 'cotes' }), (e) => e.nature === 'parametre');
    await assert.rejects(hote.lire(URL_JOUR.replace('https:', 'http:'), { type: 'cotes' }), (e) => e.nature === 'parametre');
    assert.equal(f.appels.length, 0);
  }
  assert.deepEqual(appelsInterdits, []);
});

test('T8 les sources : plus d’en-tête de navigateur ni de fetch direct ; chacun passe par le client ou l’hôte partagé', () => {
  const lire = (chemin) => fs.readFileSync(new URL(chemin, import.meta.url), 'utf8');
  const sources = {
    scores365Odds: lire('../src/data/providers/scores365Odds.js'),
    espnOdds: lire('../src/data/providers/espnOdds.js'),
    espnMatchStatsProvider: lire('../src/data/providers/espnMatchStatsProvider.js'),
    hoteEspn: lire('../src/data/sources365/hoteEspn.js')
  };
  for (const [nom, texte] of Object.entries(sources)) {
    assert.doesNotMatch(texte, /'User-Agent'|Referer:|Origin:|Mozilla\/|Accept-Language/, `${nom} : un en-tête de navigateur`);
    if (nom !== 'hoteEspn') assert.doesNotMatch(texte, /(^|[^.\w])fetch\(/m, `${nom} : un fetch direct`);
  }
  assert.match(sources.scores365Odds, /^import \{ clientPartage365 \} from '\.\.\/sources365\/client365\.js';$/m);
  assert.match(sources.espnOdds, /^import \{ hotePartageEspn \} from '\.\.\/sources365\/hoteEspn\.js';$/m);
  assert.match(sources.espnMatchStatsProvider, /^import \{ hotePartageEspn \} from '\.\.\/sources365\/hoteEspn\.js';$/m);
  // La ligne que carnetSante.test.mjs exige reste là.
  assert.match(sources.espnMatchStatsProvider, /import \{ ZERO_MEANS_ABSENT \} from '\.\.\/db\/columns\.js'/);
  // L'hôte n'importe que node et atomicJson.
  const imports = [...sources.hoteEspn.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['../../utils/atomicJson.js', 'node:path', 'node:url']);
});

test('T9 reprise du 03/12 — gros samedi dans scores365Odds.js : le matin rendu en +13:00 couvre le trou et le jour est lu ; un matin en −01:00 ou en +00:00 reste refusé', async () => {
  const fixture = (nom) => fs.readFileSync(new URL(`../data/fixtures/365/client/${nom}`, import.meta.url), 'utf8');
  const UTC = fixture('jour-2026-12-05-utc.json');
  const MATIN = fixture('jour-2026-12-05-matin-gmt-12.json');
  const { heureDeCoupe, fuseauDuMatin, lireJeux } = cotes365.__testing;
  const utc = JSON.parse(UTC);
  const matin = JSON.parse(MATIN);
  // Les réponses enregistrées : 595 matchs, le premier à 01:30 UTC (« coupée » au sens du piège 9), le matin en +13:00.
  assert.equal(utc.games.length, 595);
  assert.equal(heureDeCoupe(utc, '2026-12-05'), 1);
  assert.equal(fuseauDuMatin(1).fuseau, 'Etc/GMT-12');
  assert.deepEqual([...new Set(matin.games.map((g) => g.startTime.slice(19)))], ['+13:00']);
  // Les heures du matin remises en UTC par lireJeux ; aucun match suivi du 05/12 que la liste UTC n'ait déjà.
  const jeuxUtc = lireJeux(utc, { url: 'utc', releveAt: null });
  const jeuxMatin = lireJeux(matin, { url: 'matin', releveAt: null });
  assert.equal(jeuxUtc.length, 115);
  assert.equal(jeuxMatin.length, 29);
  for (const j of jeuxMatin) {
    const g = matin.games.find((x) => String(x.id) === j.sourceEvent);
    assert.equal(j.kickoff, new Date(Date.parse(g.startTime)).toISOString());
    assert.equal(j.date, j.kickoff.slice(0, 10));
  }
  const dejaLus = new Set(jeuxUtc.map((j) => j.sourceEvent));
  assert.deepEqual(jeuxMatin.filter((j) => j.date === '2026-12-05' && !dejaLus.has(j.sourceEvent)), []);

  /** Le rattrapage du 05/12 (Date.now posé au 07/12), les réponses rejouées par adresse ; `matinLu` : le corps du matin. */
  async function rattraper(matinLu, budget) {
    const vraiNow = Date.now;
    Date.now = () => Date.parse('2026-12-07T12:00:00Z');
    try {
      let sortie;
      await avecClient365(
        (url) => (url.includes('startDate=05/12/2026') ? { texte: /timezoneName=UTC&/.test(url) ? UTC : matinLu } : LISTE_VIDE),
        async ({ f }) => {
          sortie = await cotes365.backfill({ database: BASE_INTERDITE, budget, state: { cursor: '2026-12-05' }, apply: false });
          sortie.urls = f.appels.map((a) => a.url);
        }
      );
      return sortie;
    } finally {
      Date.now = vraiNow;
    }
  }

  // Le matin en +13:00 : accepté, le 05/12 est lu, le curseur passe au 04/12.
  const lu = await rattraper(MATIN, 2);
  assert.deepEqual(lu.errors, []);
  assert.equal(lu.requests, 2);
  assert.match(lu.urls[0], /timezoneName=UTC&.*startDate=05\/12\/2026/);
  assert.match(lu.urls[1], /timezoneName=Etc\/GMT-12&.*startDate=05\/12\/2026/);
  assert.deepEqual(lu.bilan.joursLus, ['2026-12-05']);
  assert.deepEqual(lu.bilan.joursCoupes, ['2026-12-05']);
  assert.deepEqual(lu.bilan.joursEnEchec, []);
  assert.equal(lu.cursor, '2026-12-04');

  // Un matin fabriqué en −01:00 : sa journée locale ne couvre pas le trou — refusé, le jour compté en échec.
  const moinsUn = JSON.stringify({ ...matin, games: matin.games.map((g) => ({ ...g, startTime: g.startTime.replace('+13:00', '-01:00') })) });
  const refuse = await rattraper(moinsUn, 20);
  assert.equal(refuse.requests, 2);
  assert.deepEqual(refuse.bilan.joursLus, []);
  assert.deepEqual(refuse.bilan.joursEnEchec, ['2026-12-05']);
  assert.equal(refuse.cursor, '2026-12-05#1');
  assert.match(
    refuse.errors.join(' | '),
    /fuseau Etc\/GMT-12 mal compris par 365Scores \(décalage rendu : -01:00 ; attendu \+12:00\) : sa journée locale \(2026-12-05 01:00 à 2026-12-06 01:00 UTC\) ne couvre pas le trou \(2026-12-05 00:00 à 2026-12-05 01:30 UTC\)/
  );

  // Un matin rendu en +00:00 (la source a remplacé le fuseau par UTC) : jamais accepté.
  const enUtc = JSON.stringify({ ...matin, games: matin.games.map((g) => ({ ...g, startTime: g.startTime.replace('+13:00', '+00:00') })) });
  const remplace = await rattraper(enUtc, 20);
  assert.deepEqual(remplace.bilan.joursEnEchec, ['2026-12-05']);
  assert.match(remplace.errors.join(' | '), /décalage rendu : \+00:00 ; attendu \+12:00\)/);
});
