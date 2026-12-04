/**
 * ÉTAPE A du branchement sur 365Scores (décision 76, plan v2 § 0 R1, § 10, § 2) — le client 365Scores
 * (data/sources365/client365.js). Écrit le 02/12/2026.
 *   node --test server/test/client365.test.mjs        (depuis la racine `code` de la piste)
 *
 * AUCUN réseau : `fetch` global remplacé par une erreur, le client reçoit un faux fetch (`fetchImpl`) et une fausse
 * horloge (`horloge`) ; `fichierSante: null` partout (le fichier n'est jamais écrit). Réponses rejouées :
 * server/data/fixtures/365/ — fins/ (étape S1 : liste du 30/11, feuilles) et client/ (pages de résultats de la Coppa
 * Italia et rangées de statut du relevé de l'étape B ; statistiques, classement et réponse vide de 104 octets de
 * l'étape ESPN ; réponses relevées pour cette étape, voir client/journal-releve-A.jsonl).
 *   T1  R1 : GET simple, le SEUL en-tête Accept, les paramètres de la consigne, rien qui nomme le projet.
 *   T2  la file : jamais deux appels en même temps, dans l'ordre d'arrivée.
 *   T3  la pause : 1 s (ou pauseMs) entre la fin d'une réponse et la requête suivante, jamais avant la première.
 *   T4  401, 403, 429 : une requête, aucune redemande, client FERMÉ, 0 requête ensuite (toutes méthodes), rouvrir().
 *   T5  5xx, délai dépassé, réseau : UNE redemande, après 5 s ; 404, 400, illisible : aucune.
 *   T6  le budget du jour UTC : refus sans requête au-delà, redemandes comprises, jour suivant, reprise du fichier.
 *   T7  les fenêtres de 14 jours au plus ; `attendus` obligatoire ; plafond de fenêtres.
 *   T8  la réponse vide (six mois, 104 octets) rangée en ERREUR là où le calendrier gardé attend des matchs.
 *   T9  les pages (résultats, à venir) : liens de la source vérifiés ; la réponse vide est la FIN NORMALE de la liste.
 *   T10 la grosse journée coupée (réponse simulée) : matin relu dans le fuseau vérifié, fusion, heures remises en UTC.
 *   T11 les autres pièges du jour : hors des deux ans, journée ancienne lente, liste vide, heures hors UTC, statuts.
 *   T12 les compteurs de santé : totaux, par type, par jour UTC, refus à part, états, K pannes de suite.
 *   T13 ce qui est repris de scores365Odds.js : texte identique ; le module n'importe que atomicJson et node.
 *   T14 feuille, statistiques, classement : un match par requête, réponse contrôlée.
 *   T15 les réponses relevées le 02/12 à 22:16 : vraie fenêtre, six mois et trêve (même réponse vide), vraie fin de
 *       liste, vraies pages « à venir », coupe sans classement, match inconnu.
 *   Lot 0 (03/12/2026) : T16 pas de réouverture avant 180 min (fermeture reprise au démarrage) ; T17 « introuvable » et
 *       le classement de coupe vide ne sont pas des pannes ; T18 (ajout de l’orchestrateur) les gros samedis 05/12 et 12/12,
 *       matin Etc/GMT-12 rendu en +13:00, réponses relevées le 03/12 à 04:23 (client/journal-releve-trou.json). Retouchés
 *       pour ces décisions : T4 (passe suivante 180 min plus tard), T6 (fermeture échue), T12 (pannes de suite en 400).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  creerClient365,
  Erreur365,
  urls365,
  fenetres365,
  lienDePage365,
  statutDe365,
  but365,
  heureDeCoupe365,
  fuseauDuMatin365,
  premierJourDisponible365,
  reprendreSante365,
  etatDeLaSante365,
  PARAMETRES_365,
  ENTETES_365,
  ORIGINE_365,
  REGLAGES_365
} from '../src/data/sources365/client365.js';

// Aucun réseau dans les essais : un appel au vrai fetch lèverait.
globalThis.fetch = () => {
  throw new Error('réseau interdit dans client365.test.mjs');
};

const FIXTURES = new URL('../data/fixtures/365/', import.meta.url);
const lireTexte = (chemin) => fs.readFileSync(new URL(chemin, FIXTURES), 'utf8');
const lire = (chemin) => JSON.parse(lireTexte(chemin));
const VIDE_104 = lireTexte('client/vide-104-espn.json');

const T0 = Date.parse('2026-12-02T12:00:00Z');

/** Une horloge virtuelle : attendre(ms) avance le temps aussitôt et note l'attente. */
function fausseHorloge(t = T0) {
  const h = { t, attentes: [] };
  h.maintenant = () => h.t;
  h.attendre = async (ms) => {
    h.attentes.push(ms);
    h.t += ms;
  };
  return h;
}

/**
 * Un faux fetch : `repondre(url, n, init)` rend { status, json | texte } (ou une promesse, ou lève). Chaque appel
 * « dure » `dureeMs` virtuelles et laisse la main (setImmediate) : une file cassée lancerait d'autres appels là.
 */
function fauxFetch(horloge, repondre, { dureeMs = 50 } = {}) {
  const appels = [];
  let enVol = 0;
  let max = 0;
  const f = async (url, init = {}) => {
    enVol++;
    max = Math.max(max, enVol);
    const appel = { url, init, debut: horloge.maintenant() };
    appels.push(appel);
    try {
      await new Promise((resolve) => setImmediate(resolve));
      horloge.t += dureeMs;
      const rep = await repondre(url, appels.length, init);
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

const nouveau = (fetchImpl, horloge, options = {}) => creerClient365({ fetchImpl, horloge, fichierSante: null, ...options });

/** Une rangée de match fabriquée (forme de 365Scores). */
function jeu(id, startTime, extra = {}) {
  return {
    id,
    sportId: 1,
    competitionId: 7,
    startTime,
    statusGroup: 2,
    statusText: 'Scheduled',
    shortStatusText: 'Sched.',
    homeCompetitor: { id: 24, name: 'Coventry', score: -1 },
    awayCompetitor: { id: 40, name: 'Ipswich', score: -1 },
    ...extra
  };
}
/** L'heure `t` (ms UTC) écrite dans le décalage `decalage` (« +09:00 »), comme la source. */
function heureEn(t, decalage = '+00:00') {
  const signe = decalage.startsWith('-') ? -1 : 1;
  const [hh, mm] = decalage.slice(1).split(':').map(Number);
  return `${new Date(t + signe * (hh * 60 + mm) * 60_000).toISOString().slice(0, 19)}${decalage}`;
}
/** `n` matchs à partir de `debut` (ISO UTC), tous les `pasMin` minutes, écrits dans `decalage`. */
function journee(n, debut, { pasMin = 1, decalage = '+00:00', idDe = 1_000_000 } = {}) {
  const t0 = Date.parse(debut);
  return Array.from({ length: n }, (_, i) => jeu(idDe + i, heureEn(t0 + i * pasMin * 60_000, decalage)));
}

/** Les réponses de toutes les adresses, rejouées (pour T1, T2, T3). */
function repondeurGeneral(url) {
  const u = new URL(url);
  if (u.pathname === '/web/game/stats/') return { json: lire('client/stats-4732620.json') };
  if (u.pathname === '/web/game/') return { json: lire('fins/game-4826444.json') };
  if (u.pathname === '/web/standings/') return { json: lire('client/classement-pologne.json') };
  if (u.pathname === '/web/games/results/') return { json: lire('client/resultats-20-p1.json') };
  if (u.pathname === '/web/games/fixtures/') return { texte: VIDE_104 };
  if (u.pathname === '/web/games/' && u.searchParams.get('aftergame') === '4747439') return { json: lire('client/resultats-20-p2.json') };
  if (u.pathname === '/web/games/' && u.searchParams.get('aftergame')) return { texte: VIDE_104 };
  if (u.pathname === '/web/games/' && u.searchParams.get('sports') === '1') return { json: lire('fins/jour-2026-11-30.json') };
  if (u.pathname === '/web/games/' && u.searchParams.get('competitions')) {
    const [j, m, a] = u.searchParams.get('startDate').split('/');
    return { json: { games: [jeu(9_000_000 + Number(j), `${a}-${m}-${j}T15:00:00+00:00`)] } };
  }
  throw new Error(`adresse imprévue : ${url}`);
}

/** Lance une promesse qui doit échouer en Erreur365 ; rend l'erreur. */
async function echoue(promesse, nature) {
  try {
    await promesse;
  } catch (error) {
    assert.ok(error instanceof Erreur365, `Erreur365 attendue, reçu : ${error?.stack ?? error}`);
    if (nature) assert.equal(error.nature, nature, error.message);
    return error;
  }
  assert.fail(`une erreur « ${nature} » était attendue`);
}

// =====================================================================================================================

test('T1 R1 : un GET simple, le seul en-tête Accept, les paramètres de la consigne, rien qui nomme le projet', async () => {
  const h = fausseHorloge();
  const f = fauxFetch(h, repondeurGeneral);
  const c = nouveau(f, h);
  await c.jour('2026-11-30');
  await c.calendrier(7, { depuis: '2026-12-03', jusqua: '2026-12-20', attendus: [] });
  await c.resultats(20);
  await c.aVenir(7);
  await c.feuille(4826444);
  await c.statistiques(4732620);
  await c.classement(153);
  assert.equal(f.appels.length, 10, f.appels.map((a) => a.url).join('\n'));
  assert.deepEqual(ENTETES_365, { Accept: 'application/json' });
  for (const { url, init } of f.appels) {
    assert.equal(init.method, 'GET');
    assert.deepEqual(Object.keys(init.headers), ['Accept'], `en-têtes de ${url}`);
    assert.equal(init.headers.Accept, 'application/json');
    assert.equal(init.body, undefined);
    assert.ok(url.startsWith(`${ORIGINE_365}/web/`), url);
    assert.doesNotMatch(`${url} ${JSON.stringify(init.headers)}`, /cote ?master|projetbot|pierre|mozilla|referer|origin/i);
  }
  // Les adresses construites ici portent exactement les paramètres de la consigne (10 requêtes, dont 2 liens de page).
  const construites = f.appels.filter((a) => !new URL(a.url).searchParams.get('aftergame'));
  assert.equal(construites.length, 8);
  for (const { url } of construites) assert.ok(url.includes(`?${PARAMETRES_365}&`), url);
  assert.equal(PARAMETRES_365, 'appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5');
  assert.equal(urls365.jour('2026-11-30'), 'https://webws.365scores.com/web/games/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5&sports=1&startDate=30/11/2026&endDate=30/11/2026');
  assert.equal(urls365.feuille(4826444), 'https://webws.365scores.com/web/game/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5&gameId=4826444');
  assert.equal(urls365.statistiques(4732620), 'https://webws.365scores.com/web/game/stats/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5&games=4732620');
  assert.equal(urls365.classement(7), 'https://webws.365scores.com/web/standings/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5&competitions=7');
  assert.equal(urls365.resultats(20), 'https://webws.365scores.com/web/games/results/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5&competitions=20');
  assert.equal(urls365.aVenir(7), 'https://webws.365scores.com/web/games/fixtures/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5&competitions=7');
  // La page suivante est le lien de la source, tel quel (jour, 2 fenêtres, puis la page 1 des résultats).
  const p1 = lire('client/resultats-20-p1.json');
  assert.equal(f.appels[3].url, urls365.resultats(20));
  assert.equal(f.appels[4].url, `${ORIGINE_365}${p1.paging.previousPage}`);
});

test('T2 la file : jamais deux appels réseau en même temps, dans l’ordre d’arrivée', async () => {
  const h = fausseHorloge();
  const f = fauxFetch(h, repondeurGeneral);
  const c = nouveau(f, h);
  const resultats = await Promise.allSettled([
    c.feuille(4826444),
    c.statistiques(4732620),
    c.classement(153),
    c.jour('2026-11-30'),
    c.calendrier(7, { depuis: '2026-12-03', jusqua: '2026-12-31', attendus: [] }),
    c.resultats(20),
    c.feuille(4826444),
    c.aVenir(7)
  ]);
  assert.deepEqual(
    resultats.map((x) => x.status),
    Array(8).fill('fulfilled'),
    resultats.map((x) => x.reason?.message).join(' | ')
  );
  assert.equal(f.max(), 1, 'deux requêtes en vol en même temps');
  // Les quatre premières : dans l'ordre des appels (une requête chacune).
  assert.deepEqual(
    f.appels.slice(0, 4).map((a) => new URL(a.url).pathname),
    ['/web/game/', '/web/game/stats/', '/web/standings/', '/web/games/']
  );
  for (let i = 1; i < f.appels.length; i++) assert.ok(f.appels[i].debut >= f.appels[i - 1].fin, `appel ${i} parti avant la fin du précédent`);
});

test('T3 la pause : 1 s entre la fin d’une réponse et la requête suivante (ou pauseMs), aucune avant la première', async () => {
  for (const pauseMs of [undefined, 2_500]) {
    const h = fausseHorloge();
    const f = fauxFetch(h, repondeurGeneral, { dureeMs: 70 });
    const c = nouveau(f, h, pauseMs === undefined ? {} : { pauseMs });
    await Promise.all([c.feuille(4826444), c.statistiques(4732620), c.classement(153), c.resultats(20)]);
    assert.equal(f.appels[0].debut, T0, 'la première requête attend');
    const attendu = pauseMs ?? 1_000;
    for (let i = 1; i < f.appels.length; i++) assert.equal(f.appels[i].debut - f.appels[i - 1].fin, attendu, `écart avant l'appel ${i}`);
    assert.equal(c.reglages.pauseMs, attendu);
  }
  assert.equal(REGLAGES_365.pauseMs, 1_000);
  assert.equal(REGLAGES_365.budgetParJour, 3_000);
});

test('T4 401, 403, 429 : aucune redemande, client fermé, 0 requête ensuite, jusqu’à rouvrir()', async () => {
  for (const [statut, nature] of [
    [401, 'acces-refuse'],
    [403, 'acces-refuse'],
    [429, 'limite']
  ]) {
    const h = fausseHorloge();
    let n = 0;
    const f = fauxFetch(h, (url) => (++n === 1 ? { status: statut, texte: 'x-mas-rejected: missing' } : repondeurGeneral(url)));
    const c = nouveau(f, h);
    const e = await echoue(c.feuille(4826444), nature);
    assert.equal(e.statut, statut);
    assert.equal(e.requetes, 1);
    assert.equal(f.appels.length, 1, `${statut} : une seule requête`);
    assert.equal(c.etat().ferme.raison, nature);
    assert.equal(c.etat().etat, 'en-panne');
    // Chaque méthode rend tout de suite « ferme », sans requête.
    const ensuite = [
      () => c.jour('2026-11-30'),
      () => c.calendrier(7, { depuis: '2026-12-03', jusqua: '2026-12-20', attendus: ['2026-12-05'] }),
      () => c.resultats(20),
      () => c.aVenir(7),
      () => c.feuille(4826444),
      () => c.statistiques(4732620),
      () => c.classement(7)
    ];
    for (const appel of ensuite) {
      const r = await echoue(appel(), 'ferme');
      assert.equal(r.sansRequete, true);
    }
    assert.equal(f.appels.length, 1, `${statut} : aucune requête après la fermeture`);
    assert.equal(c.sante().refus.ferme, 7);
    assert.equal(c.sante().requetes, 1);
    // La passe suivante rouvre : une requête repart. [Lot 0, 03/12/2026, G.1 question 3 : pas avant 180 min après le refus,
    // voir T16 ; seule retouche de T4 : la passe suivante a lieu 180 min plus tard.]
    h.t += REGLAGES_365.reouvertureMs;
    assert.equal(c.rouvrir().nature, nature);
    await c.feuille(4826444);
    assert.equal(f.appels.length, 2);
  }
});

test('T5 5xx, délai dépassé, réseau : UNE redemande après 5 s ; 404, 400, réponse illisible : aucune', async () => {
  // 503 puis 200 : réussi en 2 requêtes, 5 s d'attente avant la redemande.
  {
    const h = fausseHorloge();
    let n = 0;
    const f = fauxFetch(h, (url) => (++n === 1 ? { status: 503 } : repondeurGeneral(url)));
    const c = nouveau(f, h);
    const r = await c.feuille(4826444);
    assert.equal(r.requetes, 2);
    assert.equal(f.appels.length, 2);
    assert.equal(f.appels[1].debut - f.appels[0].fin, 5_000);
    assert.equal(c.sante().redemandes, 1);
    assert.equal(c.sante().reussites, 1);
    assert.equal(c.sante().echecs, 0);
  }
  // 500 puis 504 : échec « serveur » après 2 requêtes, jamais 3.
  {
    const h = fausseHorloge();
    let n = 0;
    const f = fauxFetch(h, () => ({ status: ++n === 1 ? 500 : 504 }));
    const c = nouveau(f, h);
    const e = await echoue(c.jour('2026-11-30'), 'serveur');
    assert.equal(e.statut, 504);
    assert.equal(e.requetes, 2);
    assert.equal(f.appels.length, 2);
  }
  // Réseau coupé : une redemande.
  {
    const h = fausseHorloge();
    const f = fauxFetch(h, () => {
      throw new TypeError('fetch failed');
    });
    const c = nouveau(f, h);
    const e = await echoue(c.classement(7), 'reseau');
    assert.match(e.message, /fetch failed/);
    assert.equal(f.appels.length, 2);
  }
  // Délai dépassé (vraie minuterie, 30 ms) : une redemande, puis « reseau ».
  {
    const h = fausseHorloge();
    const appels = [];
    const fetchLent = (url, init) => {
      appels.push(url);
      return new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(Object.assign(new Error('This operation was aborted'), { name: 'AbortError' })));
      });
    };
    const c = nouveau(fetchLent, h, { delaiMs: 30 });
    const e = await echoue(c.feuille(4826444), 'reseau');
    assert.match(e.message, /délai dépassé/);
    assert.equal(appels.length, 2);
    assert.ok(h.attentes.includes(5_000));
  }
  // 404, 400, 200 illisible : une seule requête chacun.
  for (const [rep, nature] of [
    [{ status: 404 }, 'introuvable'],
    [{ status: 400 }, 'refus'],
    [{ status: 200, texte: '<html>Just a moment…</html>' }, 'illisible']
  ]) {
    const h = fausseHorloge();
    const f = fauxFetch(h, () => rep);
    const c = nouveau(f, h);
    await echoue(c.feuille(4826444), nature);
    assert.equal(f.appels.length, 1, nature);
    assert.equal(c.etat().ferme, null, `${nature} ne ferme pas le client`);
  }
});

test('T6 le budget du jour UTC : refus sans requête au-delà, redemandes comprises, jour suivant, reprise du fichier', async () => {
  {
    const h = fausseHorloge(Date.parse('2026-12-02T23:59:00Z'));
    const f = fauxFetch(h, repondeurGeneral);
    const c = nouveau(f, h, { budgetParJour: 3 });
    for (let i = 0; i < 3; i++) await c.feuille(4826444);
    const e = await echoue(c.feuille(4826444), 'budget');
    assert.equal(e.sansRequete, true);
    await echoue(c.jour('2026-11-30'), 'budget');
    assert.equal(f.appels.length, 3);
    assert.deepEqual(c.etat().restantDuJour, 0);
    assert.equal(c.etat().etat, 'a-surveiller');
    assert.equal(c.sante().parJour['2026-12-02'].refus.budget, 2);
    // Minuit UTC passé : le budget repart.
    h.t = Date.parse('2026-12-03T00:00:01Z');
    await c.feuille(4826444);
    assert.equal(f.appels.length, 4);
    assert.equal(c.sante().parJour['2026-12-03'].requetes, 1);
    assert.equal(c.sante().parJour['2026-12-02'].requetes, 3);
  }
  // La redemande compte : avec 1 requête restante, un 503 ne peut pas être redemandé.
  {
    const h = fausseHorloge();
    const f = fauxFetch(h, () => ({ status: 503 }));
    const c = nouveau(f, h, { budgetParJour: 1 });
    const e = await echoue(c.feuille(4826444), 'budget');
    assert.match(e.message, /première réponse : HTTP 503/);
    assert.equal(f.appels.length, 1);
    assert.equal(c.sante().echecs, 1, 'l’appel est en échec sur sa première réponse');
    assert.equal(c.sante().derniereErreur.nature, 'serveur');
  }
  // Un redémarrage ne remet pas le budget à zéro : le compteur du jour est repris de sante-365.json.
  {
    const lu = {
      requetes: 2_999,
      derniereReussite: '2026-12-02T11:00:00.000Z',
      // [Lot 0, 03/12/2026, G.1 question 3] une fermeture de 3 h 30 (échue) ; celle de moins de 180 min est reprise : T16.
      ferme: { le: '2026-12-02T08:30:00.000Z', nature: 'limite' },
      parJour: { '2026-12-01': { requetes: 1_200 }, '2026-12-02': { requetes: 2_999, reussites: 2_990, echecs: 9 } }
    };
    const repris = reprendreSante365(lu, { maintenant: T0 });
    assert.equal(repris.parJour['2026-12-02'].requetes, 2_999);
    assert.equal(repris.parJour['2026-12-01'].requetes, 1_200);
    assert.equal(repris.requetes, 0, 'les totaux repartent de zéro (depuis), comme FotMob');
    assert.equal(repris.ferme, null, 'une fermeture de plus de 180 min n’est pas reprise');
    assert.equal(repris.derniereReussite, '2026-12-02T11:00:00.000Z');
    const h = fausseHorloge();
    const f = fauxFetch(h, repondeurGeneral);
    const c = nouveau(f, h, { santeLue: lu });
    await c.feuille(4826444);
    await echoue(c.feuille(4826444), 'budget');
    assert.equal(f.appels.length, 1);
    assert.equal(reprendreSante365(null, { maintenant: T0 }).parJour['2026-12-02'], undefined);
  }
});

test('T7 les fenêtres de 14 jours au plus ; `attendus` obligatoire ; plafond de fenêtres', async () => {
  assert.deepEqual(fenetres365('2026-12-01', '2027-01-09'), [
    { debut: '2026-12-01', fin: '2026-12-14' },
    { debut: '2026-12-15', fin: '2026-12-28' },
    { debut: '2026-12-29', fin: '2027-01-09' }
  ]);
  assert.deepEqual(fenetres365('2026-12-01', '2026-12-01'), [{ debut: '2026-12-01', fin: '2026-12-01' }]);
  assert.equal(fenetres365('2026-12-01', '2026-12-14').length, 1);
  assert.equal(fenetres365('2026-12-01', '2026-12-15').length, 2);
  assert.equal(fenetres365('2026-02-20', '2026-03-10', 7).length, 3);
  assert.throws(() => creerClient365({ fenetreJours: 15, fetchImpl: () => {}, fichierSante: null }), /de 1 à 14 jours/);

  const h = fausseHorloge();
  const f = fauxFetch(h, repondeurGeneral);
  const c = nouveau(f, h);
  const r = await c.calendrier(7, { depuis: '2026-12-01', jusqua: '2027-01-09', attendus: ['2026-12-05', '2026-12-26T20:00:00+00:00', '2027-01-09'] });
  assert.equal(f.appels.length, 3);
  const jours = (s) => Date.parse(`${s.slice(6)}-${s.slice(3, 5)}-${s.slice(0, 2)}T00:00:00Z`);
  for (const { url } of f.appels) {
    const u = new URL(url);
    assert.equal(u.searchParams.get('competitions'), '7');
    const duree = (jours(u.searchParams.get('endDate')) - jours(u.searchParams.get('startDate'))) / 86_400_000 + 1;
    assert.ok(duree >= 1 && duree <= 14, `fenêtre de ${duree} jours : ${url}`);
  }
  assert.deepEqual(
    f.appels.map((a) => [new URL(a.url).searchParams.get('startDate'), new URL(a.url).searchParams.get('endDate')]),
    [
      ['01/12/2026', '14/12/2026'],
      ['15/12/2026', '28/12/2026'],
      ['29/12/2026', '09/01/2027']
    ]
  );
  assert.deepEqual(
    r.fenetres.map((x) => [x.matchs, x.attendus]),
    [
      [1, 1],
      [1, 1],
      [1, 1]
    ]
  );
  assert.equal(r.games.length, 3);
  // `attendus` manquant, plage à l'envers, trop de fenêtres : refus sans requête.
  await echoue(c.calendrier(7, { depuis: '2026-12-01', jusqua: '2026-12-10' }), 'parametre');
  await echoue(c.calendrier(7, { depuis: '2026-12-10', jusqua: '2026-12-01', attendus: [] }), 'parametre');
  await echoue(c.calendrier(7, { depuis: '2026-01-01', jusqua: '2027-12-31', attendus: [] }), 'parametre');
  await echoue(c.calendrier('7; x', { depuis: '2026-12-01', jusqua: '2026-12-10', attendus: [] }), 'parametre');
  assert.equal(f.appels.length, 3);
  assert.equal(c.sante().refus.parametre, 4);
});

test('T8 la réponse vide de six mois (104 octets) : une ERREUR là où le calendrier gardé attend des matchs', async () => {
  assert.equal(Buffer.byteLength(VIDE_104), 104);
  assert.equal(JSON.parse(VIDE_104).games, undefined, 'la forme vide n’a pas de tableau games');
  // Une seule requête de six mois rendrait cette forme : le client ne la fait jamais (fenêtres de 14 jours).
  const h = fausseHorloge();
  const f = fauxFetch(h, (url) => (new URL(url).searchParams.get('startDate') === '15/12/2026' ? { texte: VIDE_104 } : repondeurGeneral(url)));
  const c = nouveau(f, h);
  const e = await echoue(c.calendrier(7, { depuis: '2026-12-01', jusqua: '2027-01-09', attendus: ['2026-12-05', '2026-12-20'] }), 'vide');
  assert.match(e.message, /15\/12|2026-12-15/);
  assert.match(e.message, /attend 1 match/);
  assert.equal(e.sansRequete, false);
  assert.equal(f.appels.length, 2, 'la lecture s’arrête à la fenêtre en échec');
  assert.deepEqual(e.partiel.fenetres, [{ debut: '2026-12-01', fin: '2026-12-14', matchs: 1, attendus: 1 }]);
  assert.deepEqual(e.partiel.fenetreEnEchec, { debut: '2026-12-15', fin: '2026-12-28', attendus: 1 });
  assert.equal(c.sante().echecs, 1);
  assert.equal(c.sante().parType.calendrier.derniereErreur.nature, 'vide');
  assert.equal(c.etat().pannesDeSuite, 0, 'une réponse vide n’est pas une panne de la source');
  // La même réponse vide, sans match attendu dans la fenêtre : rendue telle quelle, la lecture continue.
  const f2 = fauxFetch(h, (url) => (new URL(url).searchParams.get('startDate') === '15/12/2026' ? { texte: VIDE_104 } : repondeurGeneral(url)));
  const c2 = nouveau(f2, h);
  const r = await c2.calendrier(7, { depuis: '2026-12-01', jusqua: '2027-01-09', attendus: ['2026-12-05'] });
  assert.equal(f2.appels.length, 3);
  assert.deepEqual(
    r.fenetres.map((x) => [x.debut, x.matchs, x.attendus]),
    [
      ['2026-12-01', 1, 1],
      ['2026-12-15', 0, 0],
      ['2026-12-29', 1, 0]
    ]
  );
  assert.equal(c2.sante().echecs, 0);
});

test('T9 les pages : liens de la source vérifiés ; la réponse vide est la FIN NORMALE de la liste, pas une erreur', async () => {
  const p1 = lire('client/resultats-20-p1.json');
  const p2 = lire('client/resultats-20-p2.json');
  const h = fausseHorloge();
  const f = fauxFetch(h, repondeurGeneral);
  const c = nouveau(f, h);
  const r = await c.resultats(20);
  assert.equal(f.appels.length, 3);
  assert.equal(f.appels[1].url, `${ORIGINE_365}${p1.paging.previousPage}`);
  assert.equal(f.appels[2].url, `${ORIGINE_365}${p2.paging.previousPage}`);
  assert.equal(r.fin, 'fin-de-liste');
  assert.equal(r.complet, true);
  assert.equal(r.pages, 3);
  assert.equal(r.games.length, p1.games.length + p2.games.length);
  assert.equal(new Set(r.games.map((g) => g.id)).size, r.games.length);
  assert.equal(r.plusAncien, '2025-12-02', 'un an d’historique, pas plus');
  assert.equal(c.sante().echecs, 0);
  // `depuis` : arrêt à la page qui le dépasse, les matchs plus anciens écartés.
  const f2 = fauxFetch(h, repondeurGeneral);
  const c2 = nouveau(f2, h);
  const r2 = await c2.resultats(20, { depuis: '2026-05-01' });
  const attendus = [...p1.games, ...p2.games].filter((g) => g.startTime.slice(0, 10) >= '2026-05-01').length;
  assert.equal(r2.fin, 'borne');
  assert.equal(r2.games.length, attendus);
  assert.equal(f2.appels.length, 2);
  // Plafond de pages : rendu INCOMPLET, jamais pris pour la fin.
  const f3 = fauxFetch(h, repondeurGeneral);
  const r3 = await nouveau(f3, h).resultats(20, { pagesMax: 1 });
  assert.equal(r3.fin, 'pages-max');
  assert.equal(r3.complet, false);
  assert.equal(f3.appels.length, 1);
  // Première page déjà vide (saison finie, rien à venir) : fin normale, 0 match.
  const f4 = fauxFetch(h, repondeurGeneral);
  const r4 = await nouveau(f4, h).aVenir(7);
  assert.equal(r4.fin, 'fin-de-liste');
  assert.equal(r4.games.length, 0);
  assert.equal(r4.complet, true);
  // Un lien d'une autre compétition, d'un autre sens ou déjà lu : erreur « forme », avec ce qui a été lu.
  for (const lien of [
    p1.paging.previousPage.replace('competitions=20', 'competitions=21'),
    p1.paging.previousPage.replace('direction=-1', 'direction=1'),
    'https://ailleurs.example/web/games/?competitions=20&aftergame=1&direction=-1'
  ]) {
    const f5 = fauxFetch(h, () => ({ json: { ...p1, paging: { previousPage: lien } } }));
    const e = await echoue(nouveau(f5, h).resultats(20), 'forme');
    assert.equal(f5.appels.length, 1);
    assert.equal(e.partiel.complet, false);
  }
  const boucle = `/web/games/?langId=1&timezoneId=0&userCountryId=5&apptype=5&competitions=20&games=1&aftergame=4747439&direction=-1`;
  const f6 = fauxFetch(h, () => ({ json: { ...p1, paging: { previousPage: boucle } } }));
  const e6 = await echoue(nouveau(f6, h).resultats(20), 'forme');
  assert.match(e6.message, /boucle/);
  assert.equal(f6.appels.length, 2);
  // À venir : nextPage, sens 1, borne `jusqua`.
  const pageA = { games: [jeu(1, '2026-12-05T15:00:00+00:00'), jeu(2, '2026-12-06T15:00:00+00:00')], paging: { nextPage: '/web/games/?langId=1&timezoneId=0&userCountryId=5&apptype=5&competitions=7&games=1&aftergame=2&direction=1' } };
  const pageB = { games: [jeu(3, '2026-12-12T15:00:00+00:00'), jeu(4, '2026-12-20T15:00:00+00:00')], paging: { nextPage: '/web/games/?langId=1&timezoneId=0&userCountryId=5&apptype=5&competitions=7&games=1&aftergame=4&direction=1' } };
  const f7 = fauxFetch(h, (url) => (url.includes('/fixtures/') ? { json: pageA } : { json: pageB }));
  const r7 = await nouveau(f7, h).aVenir(7, { jusqua: '2026-12-15' });
  assert.equal(r7.fin, 'borne');
  assert.deepEqual(r7.games.map((g) => g.id), [1, 2, 3]);
  assert.equal(f7.appels[1].url, `${ORIGINE_365}${pageA.paging.nextPage}`);
  // lienDePage365 seul.
  assert.equal(lienDePage365(p1.paging.previousPage, 20, -1), `${ORIGINE_365}${p1.paging.previousPage}`);
  assert.equal(lienDePage365(p2.paging.previousPage, 20, -1), `${ORIGINE_365}${p2.paging.previousPage}`, 'variante sans apptype');
  assert.equal(lienDePage365(p1.paging.previousPage, 21, -1), null);
  assert.equal(lienDePage365('/web/games/?competitions=20&direction=-1', 20, -1), null, 'sans aftergame');
  assert.equal(lienDePage365('/web/game/?competitions=20&aftergame=1&direction=-1', 20, -1), null);
});

test('T10 la grosse journée coupée (réponse simulée) : matin relu dans le fuseau vérifié, fusionné, remis en UTC', async () => {
  const D = '2026-11-28';
  // 600 matchs de 13 h à 23 h UTC : coupée avant 13 h → Asia/Tokyo (couvre jusqu'à 15 h UTC).
  const listeUtc = { games: journee(600, `${D}T13:00:00Z`) };
  // Le matin vu de Tokyo : du 27/11 15 h UTC au 28/11 15 h UTC ; 12 matchs du 28 avant 13 h, 5 de la veille, et 3
  // déjà dans la liste UTC (mêmes identifiants).
  const tokyo = [
    ...Array.from({ length: 5 }, (_, i) => jeu(2_000_000 + i, heureEn(Date.parse(`2026-11-27T16:00:00Z`) + i * 3_600_000, '+09:00'))),
    ...Array.from({ length: 12 }, (_, i) => jeu(3_000_000 + i, heureEn(Date.parse(`${D}T00:00:00Z`) + i * 3_600_000, '+09:00'))),
    ...listeUtc.games.slice(0, 3).map((g) => ({ ...g, startTime: heureEn(Date.parse(g.startTime), '+09:00') }))
  ];
  assert.equal(heureDeCoupe365(listeUtc, D), 13);
  assert.equal(fuseauDuMatin365(13).fuseau, 'Asia/Tokyo');
  assert.equal(fuseauDuMatin365(10).fuseau, 'Etc/GMT-12');
  assert.equal(fuseauDuMatin365(16), null);
  const h = fausseHorloge();
  const f = fauxFetch(h, (url) => (url.includes('timezoneName=UTC') ? { json: listeUtc } : { json: { games: tokyo, competitions: [{ id: 99, name: 'J1' }] } }));
  const c = nouveau(f, h);
  const r = await c.jour(D);
  assert.equal(f.appels.length, 2);
  assert.match(f.appels[1].url, /timezoneName=Asia\/Tokyo&/);
  assert.equal(r.coupe, true);
  assert.equal(r.heureDeCoupe, 13);
  assert.equal(r.complet, true);
  assert.equal(r.ajoutesDuMatin, 12);
  assert.equal(r.games.length, 612);
  assert.equal(new Set(r.games.map((g) => g.id)).size, 612);
  assert.ok(r.games.every((g) => g.startTime.endsWith('+00:00') && g.startTime.slice(0, 10) === D), 'toutes les heures en UTC, toutes du jour');
  const ajoute = r.games.find((g) => g.id === 3_000_005);
  assert.equal(ajoute.startTime, `${D}T05:00:00+00:00`);
  assert.equal(ajoute.startTimeLu, `${D}T14:00:00+09:00`);
  assert.equal(r.competitions.length, 1);
  assert.equal(r.requetes, 2);
  // Etc/GMT-12 quand la coupure tombe avant midi.
  const f2 = fauxFetch(h, (url) =>
    url.includes('timezoneName=UTC') ? { json: { games: journee(600, `${D}T10:00:00Z`) } } : { json: { games: [jeu(5, heureEn(Date.parse(`${D}T02:00:00Z`), '+12:00'))] } }
  );
  const r2 = await nouveau(f2, h).jour(D);
  assert.match(f2.appels[1].url, /timezoneName=Etc\/GMT-12&/);
  assert.equal(r2.ajoutesDuMatin, 1);
  // Fuseau mal compris (la source rend de l'UTC) : journée INCOMPLÈTE, erreur par défaut.
  const malCompris = () => fauxFetch(h, (url) => (url.includes('timezoneName=UTC') ? { json: listeUtc } : { json: { games: journee(20, `${D}T00:00:00Z`) } }));
  const e = await echoue(nouveau(malCompris(), h).jour(D), 'incomplet');
  assert.match(e.message, /mal compris/);
  assert.equal(e.partiel.complet, false);
  assert.equal(e.partiel.games.length, 600);
  const r3 = await nouveau(malCompris(), h).jour(D, { exigerComplet: false });
  assert.equal(r3.complet, false);
  assert.match(r3.erreurMatin, /mal compris/);
  // Un 403 sur la relecture du matin : rendu tel quel (pas « incomplet »), client fermé.
  const f403 = fauxFetch(h, (url) => (url.includes('timezoneName=UTC') ? { json: listeUtc } : { status: 403 }));
  const c403 = nouveau(f403, h);
  const e403 = await echoue(c403.jour(D), 'acces-refuse');
  assert.equal(e403.partiel.complet, false);
  assert.equal(c403.etat().ferme.raison, 'acces-refuse');
  assert.equal(f403.appels.length, 2);
  // Coupée après 15 h UTC : aucun fuseau vérifié, aucune relecture, incomplète.
  const f4 = fauxFetch(h, () => ({ json: { games: journee(600, `${D}T16:00:00Z`) } }));
  const e4 = await echoue(nouveau(f4, h).jour(D), 'incomplet');
  assert.match(e4.message, /aucun fuseau/);
  assert.equal(f4.appels.length, 1);
  // Le matin lui-même coupé : incomplète.
  const f5 = fauxFetch(h, (url) =>
    url.includes('timezoneName=UTC') ? { json: listeUtc } : { json: { games: journee(600, `${D}T02:00:00Z`, { decalage: '+09:00', idDe: 4_000_000 }) } }
  );
  const e5 = await echoue(nouveau(f5, h).jour(D), 'incomplet');
  assert.match(e5.message, /encore coupé/);
  // Pas coupée : moins de 500 matchs, ou un match avant 1 h UTC.
  for (const games of [journee(499, `${D}T13:00:00Z`), journee(600, `${D}T00:30:00Z`)]) {
    const f6 = fauxFetch(h, () => ({ json: { games } }));
    const r6 = await nouveau(f6, h).jour(D);
    assert.equal(r6.coupe, false);
    assert.equal(f6.appels.length, 1);
  }
});

test('T11 les pièges du jour : deux ans, journée ancienne lente, liste vide, heures hors UTC, reportés « finis »', async () => {
  // Au-delà de deux ans : refus sans requête (la source rendrait une liste vide sans erreur).
  {
    const h = fausseHorloge();
    const f = fauxFetch(h, () => ({ json: { games: [jeu(1, '2024-12-03T15:00:00+00:00')] } }));
    const c = nouveau(f, h);
    assert.equal(premierJourDisponible365(T0), '2024-12-03');
    const e = await echoue(c.jour('2024-12-02'), 'hors-archive');
    assert.equal(e.sansRequete, true);
    assert.equal(f.appels.length, 0);
    await c.jour('2024-12-03');
    assert.equal(f.appels.length, 1);
    await echoue(c.jour('2026-02-30'), 'parametre');
    await echoue(c.jour('30/11/2026'), 'parametre');
  }
  // Journée ancienne : le long délai (ici 400 ms) ; récente : le délai court (40 ms). Vraies minuteries.
  {
    const h = fausseHorloge();
    const urls = [];
    const fetchLent = (url, init) => {
      urls.push(url);
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => resolve({ ok: true, status: 200, text: async () => JSON.stringify({ games: [jeu(1, `${new URL(url).searchParams.get('startDate').split('/').reverse().join('-')}T15:00:00+00:00`)] }) }), 120);
        init.signal.addEventListener('abort', () => {
          clearTimeout(t);
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        });
      });
    };
    const c = nouveau(fetchLent, h, { delaiMs: 40, delaiHistoriqueMs: 400 });
    const ancien = await c.jour('2026-11-25');
    assert.equal(ancien.games.length, 1);
    assert.equal(urls.length, 1);
    const e = await echoue(c.jour('2026-12-02'), 'reseau');
    assert.match(e.message, /délai dépassé/);
    assert.equal(urls.length, 3, 'aujourd’hui : délai court, une redemande');
    assert.equal(REGLAGES_365.delaiHistoriqueMs, 75_000);
  }
  // Liste vide (forme de 104 octets ou tableau vide) : erreur « vide », sauf `videPermis`.
  {
    const h = fausseHorloge();
    for (const rep of [{ texte: VIDE_104 }, { json: { games: [] } }]) {
      const f = fauxFetch(h, () => rep);
      await echoue(nouveau(f, h).jour('2026-11-30'), 'vide');
      const r = await nouveau(fauxFetch(h, () => rep), h).jour('2027-01-15', { videPermis: true });
      assert.equal(r.games.length, 0);
    }
    // Heures rendues hors UTC : timezoneName mal compris → « forme ».
    const f = fauxFetch(h, () => ({ json: { games: [jeu(1, '2026-11-30T15:00:00+01:00')] } }));
    await echoue(nouveau(f, h).jour('2026-11-30'), 'forme');
  }
  // La vraie liste du 30/11 (étape S1) : 141 rangées, toutes en statusGroup 4 ; le statut se lit au libellé.
  {
    const h = fausseHorloge();
    const f = fauxFetch(h, repondeurGeneral);
    const r = await nouveau(f, h).jour('2026-11-30');
    const brut = lire('fins/jour-2026-11-30.json').games;
    assert.equal(r.games.length, brut.length);
    assert.ok(brut.every((g) => g.statusGroup === 4));
    const total = Object.values(r.parStatut).reduce((a, b) => a + b, 0);
    assert.equal(total, brut.length);
    assert.equal(r.parStatut.fini, brut.filter((g) => !/postpon|cancel|abandon|suspend|award|resum/i.test(`${g.statusText} ${g.shortStatusText}`)).length);
  }
  // Les rangées du relevé de B : un libellé par statut, et les deux « Ended » à -1 / -1.
  {
    const { rangees } = lire('client/statuts-releve-B.json');
    const par = Object.fromEntries(rangees.map(({ rangee }) => [`${rangee.statusText}#${rangee.id}`, statutDe365(rangee)]));
    const attendu = {
      'Ended#4746008': 'fini',
      'After ET#4709931': 'fini',
      'After Penalties#4866251': 'fini',
      'Awarded#4690157': 'annule',
      'Postponed#4469153': 'reporte',
      'To Be Resumed#4750833': 'reporte',
      'Just Ended#4899378': 'fini',
      'Scheduled#4870800': 'avenir',
      'Ended#4885806': 'fini',
      'Ended#4885805': 'fini',
      'Abandoned#4463850': 'annule',
      'Suspended#4465034': 'annule',
      'Cancelled#4807234': 'annule'
    };
    assert.deepEqual(par, attendu);
    for (const { rangee } of rangees) assert.equal(rangee.statusId, undefined, 'les rangées de liste n’ont pas de statusId');
    const moinsUn = rangees.map((x) => x.rangee).filter((g) => g.id === 4885806 || g.id === 4885805);
    assert.equal(moinsUn.length, 2);
    for (const g of moinsUn) {
      assert.equal(but365(g.homeCompetitor.score), null);
      assert.equal(but365(g.awayCompetitor.score), null);
    }
    const resume = await nouveau(fauxFetch(fausseHorloge(), () => ({ json: { games: moinsUn.map((g) => ({ ...g, startTime: '2026-11-30T15:00:00+00:00' })) } })), fausseHorloge()).jour('2026-11-30');
    assert.equal(resume.finisSansScore, 2);
  }
});

test('T12 les compteurs de santé : totaux, par type, par jour UTC, refus à part, états, K pannes de suite', async () => {
  const h = fausseHorloge(Date.parse('2026-12-02T22:00:00Z'));
  let n = 0;
  const script = [
    repondeurGeneral, // feuille OK
    () => ({ status: 503 }), // statistiques : 503…
    repondeurGeneral, // … puis OK
    () => ({ status: 404 }), // classement : 404
    () => ({ texte: VIDE_104 }), // jour : vide
    repondeurGeneral // le lendemain : feuille OK
  ];
  const f = fauxFetch(h, (url) => script[n++](url));
  const c = nouveau(f, h);
  assert.equal(c.etat().etat, 'inconnu');
  await c.feuille(4826444);
  assert.equal(c.etat().etat, 'ok');
  await c.statistiques(4732620);
  await echoue(c.classement(7), 'introuvable');
  assert.equal(c.etat().etat, 'a-surveiller');
  await echoue(c.jour('2026-11-30'), 'vide');
  await echoue(c.jour('2020-01-01'), 'hors-archive');
  h.t = Date.parse('2026-12-03T08:00:00Z');
  await c.feuille(4826444);
  const s = c.sante();
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'sérialisable tel quel');
  for (const cle of ['version', 'source', 'depuis', 'budgetParJour', 'requetes', 'redemandes', 'reussites', 'echecs', 'erreursDeSuite', 'pannesDeSuite', 'derniereReussite', 'derniereErreur', 'dernierRefus', 'refus', 'ferme', 'parType', 'parJour', 'etat', 'raison']) {
    assert.ok(cle in s, `champ ${cle}`);
  }
  assert.equal(s.source, '365scores');
  assert.equal(s.requetes, 6);
  assert.equal(s.redemandes, 1);
  assert.equal(s.reussites, 3);
  assert.equal(s.echecs, 2);
  assert.equal(s.erreursDeSuite, 0);
  assert.equal(s.derniereReussite, '2026-12-03T08:00:00.050Z');
  assert.deepEqual(Object.keys(s.derniereErreur).sort(), ['le', 'message', 'nature', 'statut', 'type']);
  assert.equal(s.derniereErreur.type, 'jour');
  assert.equal(s.derniereErreur.nature, 'vide');
  assert.equal(s.derniereErreur.statut, 200);
  assert.deepEqual(s.parType.feuille, { requetes: 2, redemandes: 0, reussites: 2, echecs: 0, erreursDeSuite: 0, derniereReussite: '2026-12-03T08:00:00.050Z', derniereErreur: null });
  assert.equal(s.parType.statistiques.requetes, 2);
  assert.equal(s.parType.statistiques.redemandes, 1);
  assert.equal(s.parType.classement.derniereErreur.nature, 'introuvable');
  assert.equal(s.parType.classement.derniereErreur.statut, 404);
  assert.equal(s.parType.jour.echecs, 1);
  assert.deepEqual(Object.keys(s.parJour), ['2026-12-02', '2026-12-03']);
  assert.deepEqual(s.parJour['2026-12-02'], { requetes: 5, redemandes: 1, reussites: 2, echecs: 2, refus: { 'hors-archive': 1 }, parType: { feuille: 1, statistiques: 2, classement: 1, jour: 1 } });
  assert.deepEqual(s.parJour['2026-12-03'], { requetes: 1, redemandes: 0, reussites: 1, echecs: 0, refus: {}, parType: { feuille: 1 } });
  assert.deepEqual(s.refus, { 'hors-archive': 1 });
  assert.equal(s.dernierRefus.nature, 'hors-archive');
  assert.equal(s.etat, 'ok');
  assert.deepEqual(c.enregistrerSante(), { ecrit: false, fichier: null, raison: 'aucun fichier de santé (fichierSante null)' });

  // Cinq « vide » de suite : « en panne » pour la santé, mais le client reste ouvert (ce n'est pas une panne).
  const hv = fausseHorloge();
  const fv = fauxFetch(hv, () => ({ texte: VIDE_104 }));
  const cv = nouveau(fv, hv);
  for (let i = 0; i < 5; i++) await echoue(cv.jour('2026-11-30'), 'vide');
  assert.equal(cv.etat().etat, 'en-panne');
  assert.equal(cv.etat().ferme, null);
  // Cinq pannes de suite (K = 5) : le client se ferme, plus aucune requête. [Lot 0, 03/12/2026, G.1 question 7 :
  // « introuvable » n'est plus une panne (T17) ; les pannes de suite de T12 sont des 400 (« refus ») au lieu de 404.]
  const hp = fausseHorloge();
  const fp = fauxFetch(hp, () => ({ status: 400 }));
  const cp = nouveau(fp, hp);
  for (let i = 0; i < 5; i++) await echoue(cp.feuille(4826444 + i), 'refus');
  assert.equal(cp.etat().ferme.raison, 'pannes-de-suite');
  await echoue(cp.classement(7), 'ferme');
  assert.equal(fp.appels.length, 5);
  assert.match(etatDeLaSante365(cp.sante(), { maintenant: hp.t }).raison, /5 pannes de suite/);
  // Une réussite remet les séries à zéro.
  const hr = fausseHorloge();
  let k = 0;
  const fr = fauxFetch(hr, (url) => (++k <= 4 ? { status: 400 } : repondeurGeneral(url)));
  const cr = nouveau(fr, hr);
  for (let i = 0; i < 4; i++) await echoue(cr.feuille(4826444), 'refus');
  assert.equal(cr.etat().pannesDeSuite, 4); // [lot 0] témoin : la remise à zéro ci-dessous part bien de 4 pannes
  await cr.feuille(4826444);
  assert.equal(cr.etat().pannesDeSuite, 0);
  assert.equal(cr.etat().erreursDeSuite, 0);
  await echoue(cr.feuille('abc'), 'parametre');
  assert.equal(cr.sante().requetes, 5);
});

test('T13 ce qui est repris de scores365Odds.js : texte identique ; le module n’importe que atomicJson et node', () => {
  const lireSource = (chemin) => fs.readFileSync(new URL(chemin, import.meta.url), 'utf8');
  const original = lireSource('../src/data/providers/scores365Odds.js');
  const copie = lireSource('../src/data/sources365/client365.js');
  /** Le texte d'une déclaration : une fonction jusqu'à son accolade fermante, une constante jusqu'à son « ; ». */
  function extraire(source, debut) {
    const i = source.indexOf(debut);
    assert.ok(i >= 0, `${debut} introuvable`);
    assert.equal(source.indexOf(debut, i + 1), -1, `${debut} en double`);
    const fonction = debut.startsWith('function ');
    let profondeur = 0;
    let corps = false;
    for (let k = i; k < source.length; k++) {
      const ch = source[k];
      if ('([{'.includes(ch)) {
        profondeur++;
        if (ch === '{') corps = true;
      } else if (')]}'.includes(ch)) {
        profondeur--;
        if (fonction && corps && profondeur === 0 && ch === '}') return source.slice(i, k + 1);
      } else if (!fonction && ch === ';' && profondeur === 0) return source.slice(i, k + 1);
    }
    throw new Error(`fin de ${debut} introuvable`);
  }
  const reprises = [
    'const JOUR_MS = ',
    'const jourIso = ',
    'const decaler = ',
    'const jjmmaaaa = ',
    'const SEUIL_COUPE = ',
    'function heureDeCoupe(',
    'const FUSEAUX_DU_MATIN = ',
    'const fuseauDuMatin = ',
    'function statutDe(',
    'const but = ',
    'function premierJourDisponible(',
    // Reprise du 03/12/2026 : le contrôle du matin des gros samedis, recopié dans scores365Odds.js.
    'function journeeLocaleEnUtc('
  ];
  for (const debut of reprises) assert.equal(extraire(copie, debut), extraire(original, debut), `${debut} n’est plus identique à scores365Odds.js`);
  // Les imports du client : rien d'autre que node et atomicJson (ni base, ni FotMob, ni scores365Odds).
  const imports = [...copie.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['../../utils/atomicJson.js', 'node:path', 'node:url']);
  assert.doesNotMatch(copie, /\bimport\(|require\(/);
  assert.doesNotMatch(copie, /'User-Agent'|Referer:|Origin:/);
});

test('T14 feuille, statistiques, classement : un match par requête, réponse contrôlée', async () => {
  const h = fausseHorloge();
  const f = fauxFetch(h, repondeurGeneral);
  const c = nouveau(f, h);
  const fe = await c.feuille(4826444);
  assert.equal(fe.donnees.game.id, 4826444);
  assert.equal(fe.requetes, 1);
  const st = await c.statistiques(4732620);
  assert.ok(st.donnees.statistics.length > 0);
  const cl = await c.classement(153);
  assert.ok(cl.donnees.standings[0].rows.length > 0);
  for (const { url } of f.appels) {
    const u = new URL(url);
    for (const p of ['gameId', 'games']) if (u.searchParams.has(p)) assert.match(u.searchParams.get(p), /^\d+$/, 'un seul match par requête');
  }
  // Réponses de forme inattendue ou vides.
  const cas = [
    [() => c.feuille(4826445), 'forme', /autre match/],
    [() => c.statistiques(4826444), 'forme', /autre match/]
  ];
  for (const [appel, nature, motif] of cas) {
    const e = await echoue(appel(), nature);
    assert.match(e.message, motif);
  }
  const vide = fauxFetch(h, () => ({ texte: VIDE_104 }));
  const cv = nouveau(vide, h);
  await echoue(cv.feuille(4826444), 'introuvable');
  await echoue(cv.statistiques(4826444), 'vide');
  await echoue(cv.classement(7), 'vide');
  await echoue(cv.statistiques('4826444,4732620'), 'parametre');
  assert.equal(vide.appels.length, 3);
});

test('T15 réponses relevées le 02/12 à 22:16 : vraie fenêtre, six mois et trêve, fin de liste, à venir, coupe, match inconnu', async () => {
  const h = fausseHorloge();
  // a) Une vraie fenêtre de 14 jours (Premier League, 03/12-16/12/2026) : 21 matchs, une requête.
  const cal = lire('client/calendrier-7-14-jours.json');
  const jours = cal.games.map((g) => g.startTime.slice(0, 10));
  const f1 = fauxFetch(h, () => ({ json: cal }));
  const r1 = await nouveau(f1, h).calendrier(7, { depuis: '2026-12-03', jusqua: '2026-12-16', attendus: jours });
  assert.equal(f1.appels.length, 1);
  assert.equal(r1.games.length, 21);
  assert.deepEqual(r1.fenetres, [{ debut: '2026-12-03', fin: '2026-12-16', matchs: 21, attendus: 21 }]);
  // b) Six mois (03/12/2026-31/05/2027, Premier League) et trêve russe (04/01-17/01/2027, compétition 89) : la MÊME
  //    réponse de 104 octets, sans « games ». Seuls les matchs attendus les distinguent.
  const six = lireTexte('client/calendrier-7-six-mois.json');
  const treve = lireTexte('client/calendrier-89-treve.json');
  for (const t of [six, treve]) {
    assert.equal(Buffer.byteLength(t), 104);
    assert.equal(JSON.parse(t).games, undefined);
  }
  assert.deepEqual(Object.keys(JSON.parse(six)), Object.keys(JSON.parse(treve)));
  const f2 = fauxFetch(h, () => ({ texte: six }));
  const e2 = await echoue(nouveau(f2, h).calendrier(7, { depuis: '2026-12-03', jusqua: '2026-12-16', attendus: jours }), 'vide');
  assert.match(e2.message, /attend 21 match/);
  assert.equal(f2.appels.length, 1);
  const f3 = fauxFetch(h, () => ({ texte: treve }));
  const r3 = await nouveau(f3, h).calendrier(89, { depuis: '2027-01-04', jusqua: '2027-01-17', attendus: [] });
  assert.deepEqual(r3.fenetres, [{ debut: '2027-01-04', fin: '2027-01-17', matchs: 0, attendus: 0 }]);
  // c) La vraie fin de l'historique de la Coppa Italia : la page 3 (lien de la page 2) est vide, fin NORMALE.
  const p1 = lire('client/resultats-20-p1.json');
  const p2 = lire('client/resultats-20-p2.json');
  const p3 = lireTexte('client/fin-de-liste-20-p3.json');
  const f4 = fauxFetch(h, (url) => {
    if (url === urls365.resultats(20)) return { json: p1 };
    if (url === `${ORIGINE_365}${p1.paging.previousPage}`) return { json: p2 };
    if (url === `${ORIGINE_365}${p2.paging.previousPage}`) return { texte: p3 };
    throw new Error(`adresse imprévue : ${url}`);
  });
  const c4 = nouveau(f4, h);
  const r4 = await c4.resultats(20);
  assert.equal(r4.fin, 'fin-de-liste');
  assert.equal(r4.complet, true);
  assert.equal(r4.pages, 3);
  assert.equal(c4.sante().echecs, 0);
  // d) À venir, Premier League : la vraie page 1 commence par les matchs EN COURS ; page 2 par le lien nextPage.
  const a1 = lire('client/a-venir-7-p1.json');
  const a2 = lire('client/a-venir-7-p2.json');
  const f5 = fauxFetch(h, (url) => {
    if (url === urls365.aVenir(7)) return { json: a1 };
    if (url === `${ORIGINE_365}${a1.paging.nextPage}`) return { json: a2 };
    throw new Error(`adresse imprévue : ${url}`);
  });
  const r5 = await nouveau(f5, h).aVenir(7, { jusqua: '2026-12-16' });
  assert.equal(r5.fin, 'borne');
  assert.equal(f5.appels.length, 2);
  assert.equal(r5.games.length, [...a1.games, ...a2.games].filter((g) => g.startTime.slice(0, 10) <= '2026-12-16').length);
  assert.equal(r5.parStatut.direct, 8, 'les matchs en cours sont dans la liste « à venir » : à l’appelant de trier');
  assert.equal(lienDePage365(a2.paging.nextPage, 7, 1), `${ORIGINE_365}${a2.paging.nextPage}`, 'lien réel sans apptype');
  assert.equal(lienDePage365(a1.paging.previousPage, 7, 1), null, 'le lien vers le passé n’est pas suivi');
  // e) US Open Cup (348) : rien à venir, réponse de 603 octets sans « games » : fin normale, 0 match.
  const f6 = fauxFetch(h, () => ({ texte: lireTexte('client/a-venir-348-p1.json') }));
  const r6 = await nouveau(f6, h).aVenir(348);
  assert.equal(r6.fin, 'fin-de-liste');
  assert.equal(r6.games.length, 0);
  // f) Statistiques d'un match fini ; classement d'un championnat (20 rangées) et d'une coupe (Coupe de Belgique,
  //    121 octets sans « standings » : « vide ») ; g) un match inconnu (gameId=1 : 200, 85 octets) : « introuvable ».
  const f7 = fauxFetch(h, (url) => {
    const u = new URL(url);
    if (u.pathname === '/web/game/stats/') return { json: lire('client/stats-4741977.json') };
    if (u.pathname === '/web/standings/') return { texte: lireTexte(`client/classement-${u.searchParams.get('competitions')}.json`) };
    return { texte: lireTexte('client/feuille-inexistante.json') };
  });
  const c7 = nouveau(f7, h);
  assert.equal((await c7.statistiques(4741977)).donnees.statistics.length, 90);
  assert.equal((await c7.classement(7)).donnees.standings[0].rows.length, 20);
  await echoue(c7.classement(100), 'vide');
  const e8 = await echoue(c7.feuille(1), 'introuvable');
  assert.equal(e8.statut, 200);
  assert.equal(f7.appels.length, 4);
  // Le journal du relevé (client/journal-releve-A.jsonl) : 16 requêtes, toutes en 200.
  const journal = lireTexte('client/journal-releve-A.jsonl').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(journal.length, 16);
  assert.ok(journal.every((j) => j.statut === 200));
});

// =====================================================================================================================
// Lot 0 (03/12/2026) : les retouches des questions 3 et 7 d'A (annexe G.1), et l'ajout de l'orchestrateur (gros samedis).

test('T16 lot 0 (G.1 q. 3) : pas de réouverture avant 180 min après 401/403/429, passe manuelle comprise ; la fermeture reprise au démarrage', async () => {
  for (const [statut, nature] of [
    [403, 'acces-refuse'],
    [429, 'limite']
  ]) {
    const h = fausseHorloge();
    let n = 0;
    const f = fauxFetch(h, (url) => (++n === 1 ? { status: statut } : repondeurGeneral(url)));
    const c = nouveau(f, h);
    await echoue(c.feuille(4826444), nature);
    const ferme = c.etat().ferme;
    assert.equal(ferme.raison, nature);
    assert.equal(Date.parse(ferme.pasAvant) - Date.parse(ferme.le), 180 * 60_000);
    assert.equal(REGLAGES_365.reouvertureMs, 180 * 60_000);
    assert.match(c.etat().raison, /pas de réouverture avant/);
    // Une passe (manuelle comprise) 179 min après le refus : rouvrir() ne lève rien ; 0 requête.
    h.t = Date.parse(ferme.le) + 179 * 60_000;
    assert.equal(c.rouvrir(), null);
    await echoue(c.feuille(4826444), 'ferme');
    assert.equal(f.appels.length, 1);
    // Le serveur redémarre 1 h après le refus : la fermeture et son heure, relues dans sante-365.json, sont reprises.
    const lu = JSON.parse(JSON.stringify(c.sante()));
    const h2 = fausseHorloge(Date.parse(ferme.le) + 60 * 60_000);
    const f2 = fauxFetch(h2, repondeurGeneral);
    const c2 = nouveau(f2, h2, { santeLue: lu });
    assert.deepEqual(c2.etat().ferme, ferme);
    assert.equal(c2.rouvrir(), null);
    await echoue(c2.jour('2026-11-30'), 'ferme');
    assert.equal(f2.appels.length, 0, 'aucune requête avant 180 min, même après un redémarrage');
    // 180 min après le refus : rouvrir() lève la fermeture, une requête repart.
    h2.t = Date.parse(ferme.pasAvant);
    assert.equal(c2.rouvrir().nature, nature);
    await c2.feuille(4826444);
    assert.equal(f2.appels.length, 1);
    // Un redémarrage plus de 180 min après le refus : la fermeture échue n'est pas reprise.
    assert.equal(nouveau(fauxFetch(h2, repondeurGeneral), h2, { santeLue: lu }).etat().ferme, null);
  }
  // Après K pannes de suite (pas un refus de la source) : rouvrir() lève sans délai ; pas de reprise au démarrage.
  const h = fausseHorloge();
  const f = fauxFetch(h, () => ({ status: 400 }));
  const c = nouveau(f, h);
  for (let i = 0; i < 5; i++) await echoue(c.feuille(4826444), 'refus');
  assert.equal(c.etat().ferme.raison, 'pannes-de-suite');
  assert.equal(nouveau(f, h, { santeLue: c.sante() }).etat().ferme, null);
  assert.equal(c.rouvrir().raison, 'pannes-de-suite');
  assert.equal(c.etat().ferme, null);
});

test('T17 lot 0 (G.1 q. 7) : « introuvable » n’est pas une panne ; un classement de coupe vide est « vide », pas une panne', async () => {
  const h = fausseHorloge();
  let k = 0;
  const f = fauxFetch(h, (url) => {
    if (new URL(url).pathname === '/web/standings/') return { texte: lireTexte('client/classement-100.json') };
    // Un 404, puis le match inconnu relevé le 02/12 (200, sans « game »), en alternance.
    return ++k % 2 ? { status: 404 } : { texte: lireTexte('client/feuille-inexistante.json') };
  });
  const c = nouveau(f, h);
  for (let i = 0; i < 7; i++) await echoue(c.feuille(4826444 + i), 'introuvable');
  assert.equal(c.etat().ferme, null, '7 « introuvable » de suite ne ferment pas le client');
  assert.equal(c.etat().pannesDeSuite, 0);
  assert.equal(c.sante().echecs, 7, 'un échec quand même (santé)');
  // Le classement d'une coupe (Coupe de Belgique, 121 octets sans « standings ») : « vide », ni panne ni fermeture.
  for (let i = 0; i < 5; i++) await echoue(c.classement(100), 'vide');
  assert.equal(c.etat().pannesDeSuite, 0);
  assert.equal(c.etat().ferme, null);
  assert.equal(f.appels.length, 12, 'chaque appel est parti : rien n’a fermé le client');
  // Une vraie panne compte toujours : K pannes de suite ferment (témoin, T12).
  const fp = fauxFetch(h, () => ({ texte: '<html>Just a moment…</html>' }));
  const cp = nouveau(fp, h);
  for (let i = 0; i < 5; i++) await echoue(cp.feuille(4826444), 'illisible');
  assert.equal(cp.etat().ferme.raison, 'pannes-de-suite');
});

test('T18 ajout de l’orchestrateur (03/12, vers 04:30) : gros samedis 05/12 et 12/12, matin Etc/GMT-12 rendu en +13:00 (réponses relevées à 04:23)', async () => {
  const journal = lire('client/journal-releve-trou.json');
  const cas = [
    { date: '2026-12-05', utc: 'client/jour-2026-12-05-utc.json', matin: 'client/jour-2026-12-05-matin-gmt-12.json', matchs: 595, heure: 1 },
    { date: '2026-12-12', utc: 'client/jour-2026-12-12-utc.json', matin: 'client/jour-2026-12-12-matin-gmt-12.json', matchs: 507, heure: 1 }
  ];
  for (const k of cas) {
    const listeUtc = lire(k.utc);
    const matin = lire(k.matin);
    for (const x of journal.reponses.filter((x) => x.url.includes(`startDate=${k.date.slice(8)}/${k.date.slice(5, 7)}/`))) {
      assert.equal(Buffer.byteLength(lireTexte(`client/${x.fichier}`)), x.octets, `${x.fichier} : la réponse relevée, à l’octet`);
    }
    assert.equal(listeUtc.games.length, k.matchs);
    assert.deepEqual([...new Set(matin.games.map((g) => g.startTime.slice(19)))], ['+13:00'], 'Etc/GMT-12 rendu en +13:00');
    const h = fausseHorloge();
    const f = fauxFetch(h, (url) => {
      if (url.includes('timezoneName=UTC&')) return { json: listeUtc };
      if (url.includes('timezoneName=Etc/GMT-12&')) return { json: matin };
      throw new Error(`adresse imprévue : ${url}`);
    });
    const c = nouveau(f, h);
    const r = await c.jour(k.date);
    assert.deepEqual(
      f.appels.map((a) => a.url),
      journal.reponses.filter((x) => x.url.includes(`startDate=${k.date.slice(8)}/${k.date.slice(5, 7)}/`)).map((x) => x.url),
      'les deux adresses demandées sont celles du relevé'
    );
    assert.equal(r.coupe, true);
    assert.equal(r.heureDeCoupe, k.heure);
    assert.equal(r.fuseauDuMatin, 'Etc/GMT-12');
    assert.equal(r.decalageDuMatin, '+13:00');
    assert.equal(r.erreurMatin, null);
    assert.equal(r.complet, true);
    assert.equal(r.games.length, k.matchs, 'aucun match perdu');
    assert.equal(new Set(r.games.map((g) => g.id)).size, k.matchs);
    assert.ok(listeUtc.games.every((g) => r.games.some((x) => x.id === g.id)));
    assert.equal(r.ajoutesDuMatin, 0, 'le matin relu ne montre aucun match entre minuit UTC et le premier de la liste');
    assert.ok(r.games.every((g) => g.startTime.endsWith('+00:00') && g.startTime.slice(0, 10) === k.date));
    const dm = c.sante().dernierMatin;
    assert.deepEqual({ ...dm, le: null }, {
      le: null,
      date: k.date,
      fuseau: 'Etc/GMT-12',
      attendu: '+12:00',
      rendu: '+13:00',
      accepte: true,
      fenetre: { debut: `${new Date(Date.parse(`${k.date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)}T11:00:00.000Z`, fin: `${k.date}T11:00:00.000Z` }
    });
  }
  // Les heures du matin remises en UTC (heureUtc), vérifiées sur ces réponses : la liste UTC du 05/12 privée de ses
  // matchs que le matin connaît (534 restent : toujours « coupée ») les retrouve tous, à la même heure UTC.
  const listeUtc = lire('client/jour-2026-12-05-utc.json');
  const matin = lire('client/jour-2026-12-05-matin-gmt-12.json');
  const duMatin = new Map(matin.games.filter((g) => new Date(Date.parse(g.startTime)).toISOString().slice(0, 10) === '2026-12-05').map((g) => [g.id, g]));
  assert.equal(duMatin.size, 61);
  const amputee = { ...listeUtc, games: listeUtc.games.filter((g) => !duMatin.has(g.id)) };
  const h = fausseHorloge();
  const rejouer = (m) => fauxFetch(h, (url) => (url.includes('timezoneName=UTC&') ? { json: amputee } : { json: m }));
  const r = await nouveau(rejouer(matin), h).jour('2026-12-05');
  assert.equal(r.complet, true);
  assert.equal(r.ajoutesDuMatin, 61);
  assert.equal(r.games.length, 595);
  for (const g of listeUtc.games.filter((x) => duMatin.has(x.id))) {
    const ajoute = r.games.find((x) => x.id === g.id);
    assert.equal(ajoute.startTime, g.startTime, `${g.id} : remis à l’heure UTC de la liste UTC`);
    assert.equal(ajoute.startTimeLu, duMatin.get(g.id).startTime);
  }
  // Rouge connu n° 2 : un matin fabriqué dont la journée locale ne couvre pas le trou reste une erreur. En -01:00, la
  // journée locale du 05/12 va du 05/12 01:00Z au 06/12 01:00Z : le trou de minuit à 01:30Z n'est pas couvert.
  const faux = { ...matin, games: matin.games.map((g) => ({ ...g, startTime: heureEn(Date.parse(g.startTime), '-01:00') })) };
  const cf = nouveau(rejouer(faux), h);
  const e = await echoue(cf.jour('2026-12-05'), 'incomplet');
  assert.match(e.message, /mal compris par 365Scores \(décalage rendu : -01:00 ; attendu \+12:00\)/);
  assert.match(cf.sante().derniereErreur.message, /décalage rendu : -01:00/);
  assert.equal(cf.sante().dernierMatin.accepte, false);
  const r2 = await nouveau(rejouer(faux), h).jour('2026-12-05', { exigerComplet: false });
  assert.equal(r2.complet, false);
  assert.equal(r2.decalageDuMatin, '-01:00');
  assert.equal(r2.ajoutesDuMatin, 0);
  // Un matin aux heures mêlées (+13:00 et +12:00) : décalage non unique, erreur aussi.
  const mele = { ...matin, games: matin.games.map((g, i) => (i % 2 ? { ...g, startTime: heureEn(Date.parse(g.startTime), '+12:00') } : g)) };
  await echoue(nouveau(rejouer(mele), h).jour('2026-12-05'), 'incomplet');
});
