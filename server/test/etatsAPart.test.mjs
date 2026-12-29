/**
 * etatsAPart.test.mjs — lot V1 de la vitesse (29/12/2026) : les trois états du magasin qui tenaient le serveur
 * (storeStatus, les comptes des cotes, la couverture) sont calculés dans un PROCESSUS À PART et gardés tant que la base ne
 * change pas (src/data/etatsAPart.js). Sur une COPIE de test/fixtures/echantillon.db, jamais la base de l'appli ; deux
 * cotes y sont écrites et un calendrier en est tiré, pour que les comparaisons portent sur de vraies données.
 *
 *   V1-1  même réponse qu'avant, à l'octet : l'enfant contre l'ancien calcul sur place, les trois en même temps, et la
 *         couverture sur un calendrier fabriqué (le rapprochement avec la base essayé pour de bon) ;
 *   V1-2  les quatre routes : la même réponse qu'avant, plus l'en-tête X-Calcule-Le ; /match-stats/status et /coverage
 *         passent par etatsDuMagasin.controller.js, matchStats.controller.js (gelé à l'octet) n'est pas touché ;
 *   V1-3  la clé : chaque écriture du serveur change data_version (50 sur 50) ; la date et la taille des fichiers, dites
 *         à titre d'information (elles dépendent du disque) ;
 *   V1-4  même clé : gardé, aucun calcul ; une écriture : un calcul neuf ; « magasin » répond par son dernier résultat
 *         pendant qu'il se refait ;
 *   V1-5  deux demandes pendant un calcul : un seul calcul (le vrai enfant : le même objet) ; une écriture pendant un
 *         calcul : la demande d'après en attend un neuf ;
 *   V1-6  un calcul qui échoue : la demande échoue, et « magasin » ne ressert plus l'ancien jusqu'à un calcul réussi,
 *         quelle que soit la clé ; l'enfant sur une base absente : une erreur, pas une réponse vide ;
 *   V1-7  la boucle du serveur tourne pendant chaque calcul de l'enfant et n'est jamais arrêtée plus de la moitié du
 *         calcul — témoin : le même calcul sur place la tient tout du long ;
 *   V1-8  la connexion à part ne garde jamais le journal : le serveur le recopie en entier — témoin : un lecteur qui garde
 *         un instantané l'en empêche ;
 *   V1-9  « magasin » : l'ancien seulement s'il a moins de 10 minutes ; la clé du jour (UTC) ; la version de la base
 *         illisible ; une connexion rouverte change la version ;
 *   V1-10 l'enfant trop long est arrêté ; arrêté sans réponse, son code est dit ; un message étranger est laissé ; une
 *         réponse sans valeur ni erreur est refusée ;
 *   V1-11 un calcul d'avant l'écriture qui échoue : la demande d'après l'écriture en obtient un neuf ;
 *   V1-12 /odds/status : le calcul qui échoue rend les comptes vides, comme avant ; un résultat de repli n'est jamais
 *         gardé ; l'enfant sur une base sans tables rend le repli, marqué ;
 *   V1-13 l'enfant charge ses modules sans ouvrir de base ni lancer de minuterie ;
 *   V1-14 la réponse arrive toujours, même quand le serveur lit lentement chaque message de l'enfant (patron T-CF3 de
 *         calculsAPartFin.test.mjs, qui compte etatsAPart.js parmi les calculs à part qui concluent sur « close »).
 * Pas essayé ici : la part du calendrier dans la clé de la couverture (l'essayer, ce serait écrire le calendrier du code
 * essayé, celui du dépôt quand l'essai tourne sur le dépôt). Les routes lisent data/runtime du code essayé (calendrier,
 * état des passes) : sur le dépôt, jamais pendant une passe.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { RACINE_ESSAIS, ECHANTILLON, nettoyer } from './aides/isolement.mjs';

fs.mkdirSync(RACINE_ESSAIS, { recursive: true });
const DOSSIER = fs.mkdtempSync(path.join(RACINE_ESSAIS, 'etats-a-part-'));
const BASE = path.join(DOSSIER, 'match-stats.db');
fs.copyFileSync(ECHANTILLON, BASE);
process.env.MATCH_STATS_DB = BASE;

const M = await import('../src/data/db/matchStatsDb.js');
const R = await import('../src/data/db/matchStatsRead.js');
const Q = await import('../src/data/db/oddsQuotesRepository.js');
const F = await import('../src/data/providers/freeOdds.js');
const C = await import('../src/data/providers/espnMatchStatsRefresh.js');
const E = await import('../src/data/etatsAPart.js');

assert.equal(M.resolveDbPath(), BASE, 'la copie de l’échantillon, jamais la base de l’appli');
M.openDb().exec('CREATE TABLE IF NOT EXISTS essai_v1 (a INTEGER, b TEXT)');
let ecritures = 0;
/** Une écriture du « serveur » (sa connexion, celle d'openDb). */
const ecrire = () => M.openDb().prepare('INSERT INTO essai_v1 VALUES (?, ?)').run(++ecritures, 'x');
const tour = () => new Promise((r) => setImmediate(r));
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Deux cotes d'une source gratuite : les comptes des cotes ne sont pas vides.
const coteDEssai = (selection, price) => ({
  source: 'smarkets', sourceEvent: 'essai-v1', bookmaker: 'smarkets', market: 'h2h', selection, kind: 'close', price,
  date: '2024-08-17', league: 'Essai V1', homeName: 'Essai A', awayName: 'Essai B', releveAt: '2024-08-17T12:00:00.000Z'
});
Q.upsertQuotes([coteDEssai('home', 2.1), coteDEssai('away', 3.4)], { database: M.openDb() });

// Un calendrier tiré de l'échantillon (60 matchs joués), plus une rencontre jouée absente de la base et une à venir.
const CALENDRIER = path.join(DOSSIER, 'calendrier-essai.json');
const joues = M.openDb()
  .prepare(`SELECT date, league, home_name AS homeName, away_name AS awayName, home_goals AS homeGoals, away_goals AS awayGoals
            FROM matches WHERE home_goals IS NOT NULL AND away_goals IS NOT NULL ORDER BY date, match_key LIMIT 60`)
  .all()
  .map((r) => ({ ...r }));
fs.writeFileSync(CALENDRIER, JSON.stringify([
  ...joues,
  { date: joues[0].date, league: joues[0].league, homeName: 'Essai Absent A', awayName: 'Essai Absent B', homeGoals: 1, awayGoals: 0 },
  { date: '2099-01-01', league: joues[0].league, homeName: 'Essai C', awayName: 'Essai D', homeGoals: null, awayGoals: null }
]));

/** Les trois états calculés comme AVANT le 29/12/2026, sur place (les contrôleurs d'alors). */
function avant() {
  const database = M.openDb();
  let summary = { sources: [] };
  let backfill = [];
  try {
    summary = Q.quotesSummary({ database, withQuotes: true });
    backfill = F.backfillProgress({ database });
  } catch {
    // comme avant
  }
  return { magasin: R.storeStatus(), cotes: { summary, backfill }, couverture: C.getCoverage() };
}

test.after(() => {
  E.calculerAvec(null);
  E.oublierLesEtats();
  M.closeDb(BASE);
  nettoyer(DOSSIER);
});

const NOMS = ['magasin', 'cotes', 'couverture'];

test('V1-1 — même réponse qu’avant, à l’octet : l’enfant contre l’ancien calcul sur place, les trois en même temps', async () => {
  const a = avant();
  assert.ok(a.magasin.count > 2000 && a.magasin.leagues.length > 0 && a.magasin.playersCount > 0, 'un vrai magasin d’essai');
  assert.ok(a.couverture.seasons.length > 0, 'des saisons à la couverture');
  assert.ok(a.cotes.summary.sources.length === 1 && a.cotes.summary.sources[0].quotes === 2, 'des cotes à compter');
  const valeurs = await Promise.all(NOMS.map((nom) => E.calculerDansUnEnfant({ nom, chemin: BASE })));
  for (const [i, nom] of NOMS.entries()) {
    assert.equal(JSON.stringify(valeurs[i]), JSON.stringify(a[nom]), `${nom} : la même réponse, à l’octet`);
    assert.equal(E.estProvisoire(valeurs[i]), false, `${nom} : un vrai résultat, gardé`);
  }
  // La couverture sur le calendrier fabriqué : le rapprochement des rencontres avec la base, essayé pour de bon.
  const surPlace = C.getCoverage({ calendrier: CALENDRIER });
  const t = surPlace.totals;
  assert.ok(surPlace.leagues.length > 0 && t.withStats > 0 && t.finished > t.withStats, `couverture rapprochée (${JSON.stringify(t)})`);
  const enfant = await E.calculerDansUnEnfant({ nom: 'couverture', chemin: BASE, options: { calendrier: CALENDRIER } });
  assert.equal(JSON.stringify(enfant), JSON.stringify(surPlace), 'couverture sur le calendrier fabriqué : la même réponse, à l’octet');
});

test('V1-2 — les quatre routes : la même réponse qu’avant, avec l’en-tête X-Calcule-Le', async () => {
  E.oublierLesEtats();
  const { getEtatDuMagasin, getCouvertureDuMagasin } = await import('../src/api/controllers/etatsDuMagasin.controller.js');
  const { getStandingsLeagues } = await import('../src/api/controllers/standings.controller.js');
  const { getOddsStatus } = await import('../src/api/controllers/odds.controller.js');
  const { hasStandings } = await import('../src/data/providers/leagueCups.js');
  const { readRefreshStatus } = await import('../src/data/repositories/refreshStatusRepository.js');
  const { isRefreshRunning } = await import('../src/data/providers/refreshLock.js');
  const appeler = async (controleur) => {
    const res = {
      entetes: {},
      set(k, v) { this.entetes[k] = v; return this; },
      json(v) { this.texte = JSON.stringify(v); return this; }
    };
    await controleur({ query: {}, params: {} }, res);
    return res;
  };
  const a = avant();
  const heure = (r) => assert.ok(Number.isFinite(Date.parse(r.entetes['X-Calcule-Le'])), 'X-Calcule-Le : une heure');

  const statut = await appeler(getEtatDuMagasin);
  assert.equal(statut.texte, JSON.stringify(a.magasin), '/match-stats/status');
  heure(statut);

  const ligues = await appeler(getStandingsLeagues);
  assert.equal(ligues.texte, JSON.stringify({ leagues: a.magasin.leagues.filter(hasStandings).sort() }), '/standings/leagues');
  heure(ligues);

  const etat = readRefreshStatus();
  const couverture = await appeler(getCouvertureDuMagasin);
  assert.equal(couverture.texte, JSON.stringify({ ...a.couverture, refresh: { running: isRefreshRunning(), last: etat.history?.[0] ?? null } }), '/match-stats/coverage');
  heure(couverture);

  const cotes = await appeler(getOddsStatus);
  const corps = JSON.parse(cotes.texte);
  assert.deepEqual(Object.keys(corps), ['providers', 'watch', 'summary', 'backfill', 'lastManual'], '/odds/status : les mêmes champs, dans le même ordre');
  assert.equal(JSON.stringify(corps.summary), JSON.stringify(a.cotes.summary));
  assert.equal(JSON.stringify(corps.backfill), JSON.stringify(a.cotes.backfill));
  assert.deepEqual(corps.providers, F.FOURNISSEURS.map((f) => ({ key: f.cle, name: f.nom })));
  heure(cotes);
  // Le résultat gardé n'est jamais touché par une route : la liste triée et filtrée est une copie.
  assert.equal(JSON.stringify((await appeler(getEtatDuMagasin)).texte), JSON.stringify(statut.texte));

  // Les routes : les deux d'état du magasin vers le contrôleur à part, avant « /:matchId » qui les attraperait ; le contrôleur
  // gelé n'emploie pas etatsAPart.
  const lire = (...p) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'api', ...p), 'utf8');
  const routes = lire('routes', 'matchStats.routes.js');
  assert.match(routes, /^router\.get\('\/status', asyncHandler\(getEtatDuMagasin\)\);$/m);
  assert.match(routes, /^router\.get\('\/coverage', asyncHandler\(getCouvertureDuMagasin\)\);$/m);
  assert.ok(routes.indexOf("router.get('/coverage'") < routes.indexOf("router.get('/:matchId'"));
  assert.doesNotMatch(lire('controllers', 'matchStats.controller.js'), /etatsAPart|\blireEtat\b/, 'le contrôleur gelé (lireEtatImport n’est pas lireEtat)');
  assert.match(lire('routes', 'standings.routes.js'), /^router\.get\('\/leagues', asyncHandler\(getStandingsLeagues\)\);$/m);
  assert.match(lire('routes', 'odds.routes.js'), /^router\.get\('\/status', asyncHandler\(getOddsStatus\)\);$/m);
});

test('V1-3 — la clé : chaque écriture change data_version (50 sur 50)', (t) => {
  const db = M.openDb();
  for (let i = 0; i < 200; i++) ecrire();
  // Le journal recopié : les écritures suivantes le réécrivent depuis le début, sans changer sa taille.
  db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
  const fichiers = () => ['', '-wal'].map((x) => {
    try {
      const s = fs.statSync(BASE + x, { bigint: true });
      return `${s.size}:${s.mtimeNs}`;
    } catch {
      return '-';
    }
  }).join('|');
  let v = E.versionDeLaBase(BASE);
  let f = fichiers();
  let versionsChangees = 0;
  let fichiersChanges = 0;
  for (let i = 0; i < 50; i++) {
    ecrire();
    const v2 = E.versionDeLaBase(BASE);
    const f2 = fichiers();
    if (v2 !== v) versionsChangees++;
    if (f2 !== f) fichiersChanges++;
    v = v2;
    f = f2;
  }
  assert.equal(versionsChangees, 50, 'data_version : chaque écriture vue');
  t.diagnostic(`pour information : la date et la taille des fichiers ont changé à ${fichiersChanges} écritures sur 50 (cela dépend du disque)`);
});

test('V1-4 — même clé : gardé ; une écriture : un calcul neuf ; « magasin » répond par son dernier résultat pendant qu’il se refait', async () => {
  E.oublierLesEtats();
  let n = 0;
  const calculer = async ({ nom }) => ({ nom, n: ++n });
  const a = await E.lireEtat('cotes', { calculer });
  const b = await E.lireEtat('cotes', { calculer });
  assert.equal(n, 1, 'même clé : aucun calcul de plus');
  assert.deepEqual(a, b);
  ecrire();
  const c = await E.lireEtat('cotes', { calculer });
  assert.equal(c.valeur.n, 2, 'une écriture : un calcul neuf, attendu');

  const m1 = await E.lireEtat('magasin', { calculer });
  assert.equal(m1.valeur.n, 3, 'rien de gardé : attendu');
  ecrire();
  const m2 = await E.lireEtat('magasin', { calculer });
  assert.deepEqual(m2, m1, '« magasin » : le dernier résultat tout de suite, avec son heure');
  await tour();
  const m3 = await E.lireEtat('magasin', { calculer });
  assert.equal(m3.valeur.n, 4, 'refait en fond, sans attendre une autre demande');
  assert.ok(Date.parse(m3.calculeLe) >= Date.parse(m1.calculeLe));
  assert.equal(n, 4);
});

test('V1-5 — deux demandes pendant un calcul : un seul calcul ; une écriture pendant un calcul : un calcul neuf ensuite', async () => {
  E.oublierLesEtats();
  let n = 0;
  let ouvrir;
  let porte = new Promise((r) => { ouvrir = r; });
  const calculer = async () => {
    const k = ++n;
    await porte;
    return { k };
  };
  const p1 = E.lireEtat('couverture', { calculer });
  const p2 = E.lireEtat('couverture', { calculer });
  await tour();
  ouvrir();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(n, 1, 'un seul calcul');
  assert.deepEqual(r1, r2);

  E.oublierLesEtats();
  n = 0;
  porte = new Promise((r) => { ouvrir = r; });
  const q1 = E.lireEtat('cotes', { calculer });
  await tour();
  ecrire();
  const q2 = E.lireEtat('cotes', { calculer });
  await tour();
  assert.equal(n, 1, 'le calcul d’avant l’écriture finit d’abord');
  ouvrir();
  const [s1, s2] = await Promise.all([q1, q2]);
  assert.deepEqual([s1.valeur.k, s2.valeur.k, n], [1, 2, 2], 'la demande d’après l’écriture attend un calcul neuf');

  // Le vrai enfant : deux demandes en même temps, un seul enfant — le même objet rendu aux deux (deux enfants rendraient
  // deux objets, même égaux).
  E.oublierLesEtats();
  const [e1, e2] = await Promise.all([E.lireEtat('magasin'), E.lireEtat('magasin')]);
  assert.equal(e1.valeur, e2.valeur, 'le même résultat, pas deux calculs');
  assert.equal(JSON.stringify(e1.valeur), JSON.stringify(R.storeStatus()));
});

test('V1-6 — un calcul qui échoue : la demande échoue ; « magasin » ne ressert plus l’ancien jusqu’à un calcul réussi', async () => {
  E.oublierLesEtats();
  await assert.rejects(E.lireEtat('cotes', { calculer: async () => { throw new Error('panne voulue'); } }), /panne voulue/);
  let panne = false;
  let n = 0;
  const calculer = async () => {
    if (panne) throw new Error('panne voulue');
    return { ok: ++n };
  };
  await E.lireEtat('magasin', { calculer });
  ecrire();
  panne = true;
  const ancien = await E.lireEtat('magasin', { calculer });
  assert.deepEqual(ancien.valeur, { ok: 1 }, 'le dernier résultat, pendant le calcul en fond');
  await tour();
  await assert.rejects(E.lireEtat('magasin', { calculer }), /panne voulue/, 'la clé a échoué : plus d’ancien, la demande échoue');
  panne = false;
  assert.deepEqual((await E.lireEtat('magasin', { calculer })).valeur, { ok: 2 }, 'puis un calcul qui réussit');

  // Un échec sur une clé, puis une écriture : toujours pas d'ancien (avant la relecture du 29/12, il était resservi).
  ecrire();
  panne = true;
  assert.deepEqual((await E.lireEtat('magasin', { calculer })).valeur, { ok: 2 }, 'aucun échec encore : l’ancien');
  await tour();
  ecrire();
  await assert.rejects(E.lireEtat('magasin', { calculer }), /panne voulue/, 'un échec, puis une autre clé : la demande attend, et échoue');
  panne = false;
  assert.deepEqual((await E.lireEtat('magasin', { calculer })).valeur, { ok: 3 }, 'un calcul réussi');
  ecrire();
  assert.deepEqual((await E.lireEtat('magasin', { calculer })).valeur, { ok: 3 }, 'et l’ancien de nouveau permis');
  await tour();

  await assert.rejects(E.calculerDansUnEnfant({ nom: 'magasin', chemin: path.join(DOSSIER, 'absente.db') }), /open/i, 'base absente : une erreur');
  await assert.rejects(E.calculerDansUnEnfant({ nom: 'inconnu', chemin: BASE }), /état inconnu/);
  await assert.rejects(E.lireEtat('inconnu'), /état inconnu/);
});

/** La boucle surveillée : son plus long arrêt et ses tours, du lancement à l'arrêt de la surveillance. */
function surveillerLaBoucle() {
  let dernier = performance.now();
  let plusLong = 0;
  let tours = 0;
  const minuterie = setInterval(() => {
    const t = performance.now();
    plusLong = Math.max(plusLong, t - dernier);
    dernier = t;
    tours++;
  }, 1);
  return () => {
    clearInterval(minuterie);
    return { plusLong: Math.max(plusLong, performance.now() - dernier), tours };
  };
}

test('V1-7 — la boucle du serveur tourne pendant chaque calcul de l’enfant ; témoin : sur place, elle est tenue tout du long', async () => {
  const database = M.openDb();
  let arreter = surveillerLaBoucle();
  await dormir(20);
  const t0 = performance.now();
  let calculs = 0;
  while (performance.now() - t0 < 300) {
    E.CALCULS.couverture(database);
    calculs++;
  }
  const surPlace = performance.now() - t0;
  await dormir(20);
  const temoin = arreter();
  assert.ok(temoin.plusLong >= surPlace * 0.9, `témoin : sur place (${calculs} calculs, ${Math.round(surPlace)} ms), la boucle arrêtée ${Math.round(temoin.plusLong)} ms`);

  // Une preuve relative, pas un seuil fixe : un calcul fait sur place, même court, tiendrait la boucle tout du long.
  for (const nom of NOMS) {
    arreter = surveillerLaBoucle();
    const t1 = performance.now();
    await E.calculerDansUnEnfant({ nom, chemin: BASE });
    const duree = performance.now() - t1;
    const { plusLong, tours } = arreter();
    assert.ok(tours >= 5, `${nom} : la boucle a tourné ${tours} fois pendant les ${Math.round(duree)} ms du calcul`);
    assert.ok(plusLong < duree * 0.5 && plusLong < 1000, `${nom} : la boucle arrêtée au plus ${Math.round(plusLong)} ms sur ${Math.round(duree)} ms`);
  }
});

test('V1-8 — la connexion à part ne garde jamais le journal ; témoin : un lecteur qui garde un instantané l’en empêche', async () => {
  E.oublierLesEtats();
  const db = M.openDb();
  for (let i = 0; i < 20; i++) {
    ecrire();
    E.versionDeLaBase(BASE);
  }
  await E.lireEtat('cotes');
  const libre = db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
  assert.equal(libre.checkpointed, libre.log, `tout le journal recopié (${libre.checkpointed}/${libre.log})`);

  const lecteur = new DatabaseSync(BASE, { readOnly: true });
  try {
    lecteur.exec('BEGIN');
    lecteur.prepare('SELECT COUNT(*) AS n FROM matches').get();
    for (let i = 0; i < 5; i++) ecrire();
    const tenu = db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
    assert.ok(tenu.checkpointed < tenu.log, `témoin : un instantané gardé, le journal recopié en partie (${tenu.checkpointed}/${tenu.log})`);
  } finally {
    try {
      lecteur.exec('ROLLBACK');
    } catch {
      // rien à défaire
    }
    lecteur.close();
  }
});

test('V1-9 — « magasin » : l’ancien seulement s’il a moins de 10 minutes ; la clé du jour (UTC) ; la version illisible', async () => {
  E.oublierLesEtats();
  let n = 0;
  const calculer = async () => ({ n: ++n });
  let horloge = Date.parse('2026-12-30T12:00:00.000Z');
  const maintenant = () => horloge;

  await E.lireEtat('magasin', { calculer, maintenant });
  ecrire();
  horloge += E.AGE_MAX_DE_L_ANCIEN_MS + 60_000;
  const vieux = await E.lireEtat('magasin', { calculer, maintenant });
  assert.equal(vieux.valeur.n, 2, 'l’ancien a 11 minutes : la demande attend le calcul neuf');
  ecrire();
  horloge += 5 * 60_000;
  const recent = await E.lireEtat('magasin', { calculer, maintenant });
  assert.deepEqual(recent, vieux, 'l’ancien a 5 minutes : il est rendu tout de suite');
  await tour();
  assert.equal(n, 3, 'et refait en fond');

  // La clé du jour (UTC) : même base, deux minutes plus tard mais le lendemain.
  E.oublierLesEtats();
  n = 0;
  horloge = Date.parse('2026-12-30T23:59:00.000Z');
  await E.lireEtat('magasin', { calculer, maintenant });
  await E.lireEtat('magasin', { calculer, maintenant });
  assert.equal(n, 1, 'même jour, même base : gardé');
  horloge += 2 * 60_000;
  await E.lireEtat('magasin', { calculer, maintenant });
  await tour();
  assert.equal(n, 2, 'le lendemain (UTC) : un calcul neuf');

  // La version de la base illisible (même après la réouverture) : « magasin » ressert son ancien récent, « cotes » échoue.
  const enPanne = () => { throw new Error('version illisible voulue'); };
  assert.equal((await E.lireEtat('magasin', { calculer, maintenant, lireVersion: enPanne })).valeur.n, 2, 'l’ancien récent');
  await assert.rejects(E.lireEtat('cotes', { calculer, lireVersion: enPanne }), /version illisible voulue/);

  // data_version ne se compare que sur une même connexion : une connexion rouverte change la version.
  const v1 = E.versionDeLaBase(BASE);
  assert.equal(E.versionDeLaBase(BASE), v1, 'sans écriture : la même version');
  E.fermerLeLecteur();
  assert.notEqual(E.versionDeLaBase(BASE), v1, 'une connexion rouverte : une autre version');
});

test('V1-10 — l’enfant trop long est arrêté ; arrêté sans réponse, son code est dit ; un message étranger est laissé', async () => {
  const faux = (nom, code) => {
    const f = path.join(DOSSIER, nom);
    fs.writeFileSync(f, code);
    return f;
  };
  let lance = null;
  const endormi = faux('enfant-endormi.mjs', "process.once('message', () => setInterval(() => {}, 1000));");
  await assert.rejects(
    E.calculerDansUnEnfant({ nom: 'magasin', chemin: BASE, delaiMs: 300, module: endormi, auLancement: (e) => { lance = e; } }),
    /aucune réponse du calcul à part en 300 ms/
  );
  const ferme = await Promise.race([
    new Promise((r) => (lance.exitCode !== null || lance.signalCode !== null ? r(true) : lance.once('close', () => r(true)))),
    new Promise((r) => setTimeout(() => r(false), 10_000).unref())
  ]);
  assert.equal(ferme, true, 'l’enfant trop long est arrêté (fermé en moins de 10 s)');
  assert.equal(lance.killed, true);

  const muet = faux('enfant-muet.mjs', "process.once('message', () => process.exit(3));");
  await assert.rejects(E.calculerDansUnEnfant({ nom: 'magasin', chemin: BASE, module: muet }), /arrêté sans réponse \(code 3\)/);

  const bavard = faux('enfant-bavard.mjs', "process.once('message', ({ nom }) => { process.send({ type: 'watch:import', url: 'x' }); process.send({ etat: 'autre', valeur: 1 }); process.send({ etat: nom, valeur: { ok: 2 } }, () => process.exit(0)); });");
  assert.deepEqual(await E.calculerDansUnEnfant({ nom: 'magasin', chemin: BASE, module: bavard }), { ok: 2 }, 'seule la réponse de ce calcul compte');

  const vide = faux('enfant-vide.mjs', "process.once('message', ({ nom }) => process.send({ etat: nom }, () => process.exit(0)));");
  await assert.rejects(E.calculerDansUnEnfant({ nom: 'magasin', chemin: BASE, module: vide }), /sans valeur ni erreur/);
  const sansMessage = faux('enfant-erreur-vide.mjs', "process.once('message', ({ nom }) => process.send({ etat: nom, erreur: '' }, () => process.exit(0)));");
  await assert.rejects(E.calculerDansUnEnfant({ nom: 'magasin', chemin: BASE, module: sansMessage }), /erreur sans message/);
});

test('V1-11 — un calcul d’avant l’écriture qui échoue : la demande d’après l’écriture en obtient un neuf', async () => {
  E.oublierLesEtats();
  let n = 0;
  let ouvrir;
  const porte = new Promise((r) => { ouvrir = r; });
  const calculer = async () => {
    const k = ++n;
    if (k === 1) {
      await porte;
      throw new Error('panne voulue du premier calcul');
    }
    return { k };
  };
  const q1 = E.lireEtat('cotes', { calculer });
  await tour();
  ecrire();
  const q2 = E.lireEtat('cotes', { calculer });
  await tour();
  assert.equal(n, 1, 'le calcul d’avant l’écriture d’abord');
  ouvrir();
  await assert.rejects(q1, /panne voulue du premier calcul/);
  assert.deepEqual((await q2).valeur, { k: 2 }, 'la demande d’après l’écriture : un calcul neuf, réussi');
});

test('V1-12 — /odds/status : le calcul qui échoue rend les comptes vides comme avant ; un repli n’est jamais gardé', async () => {
  E.oublierLesEtats();
  const { getOddsStatus } = await import('../src/api/controllers/odds.controller.js');
  const appeler = async () => {
    const res = {
      entetes: {},
      set(k, v) { this.entetes[k] = v; return this; },
      json(v) { this.corps = v; return this; }
    };
    await getOddsStatus({ query: {}, params: {} }, res);
    return res;
  };
  try {
    E.calculerAvec(async () => { throw new Error('enfant en panne voulue'); });
    const r = await appeler();
    assert.deepEqual([r.corps.summary, r.corps.backfill], [{ sources: [] }, []], 'les comptes vides, comme avant');
    assert.equal(r.entetes['X-Calcule-Le'], undefined, 'pas d’heure : rien n’a été calculé');
    let n = 0;
    E.calculerAvec(async () => E.marquerProvisoire({ summary: { sources: [] }, backfill: [], n: ++n }));
    await appeler();
    await appeler();
    assert.equal(n, 2, 'un résultat de repli : refait à chaque demande, comme avant');
  } finally {
    E.calculerAvec(null);
  }
  // L'enfant sur une base sans tables (d'avant les cotes gratuites) : le repli, marqué, et pas une erreur.
  const sansTables = path.join(DOSSIER, 'sans-tables.db');
  new DatabaseSync(sansTables).close();
  const repli = await E.calculerDansUnEnfant({ nom: 'cotes', chemin: sansTables });
  assert.equal(JSON.stringify(repli), '{"summary":{"sources":[]},"backfill":[]}', 'le repli d’avant ; la marque ne sort pas en JSON');
  assert.equal(E.estProvisoire(repli), true, 'marqué : rendu, jamais gardé');
});

test('V1-13 — l’enfant charge ses modules sans ouvrir de base ni lancer de minuterie', (t) => {
  const jamais = path.join(DOSSIER, 'jamais-ouverte.db');
  const url = new URL('../src/data/etatsAPartEnfant.js', import.meta.url).href;
  const script = `const t0 = performance.now(); await import(${JSON.stringify(url)}); await new Promise((r) => setImmediate(r)); console.log(JSON.stringify({ ms: Math.round(performance.now() - t0), ressources: process.getActiveResourcesInfo() }));`;
  const sortie = execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, MATCH_STATS_DB: jamais }, encoding: 'utf8' });
  const { ms, ressources } = JSON.parse(sortie.trim().split('\n').pop());
  t.diagnostic(`les modules de l’enfant chargés en ${ms} ms`);
  assert.equal(fs.existsSync(jamais), false, 'aucune base ouverte au chargement');
  assert.deepEqual(ressources.filter((r) => /Timeout|Interval|Immediate/.test(r)), [], `aucune minuterie au chargement (${ressources.join(', ')})`);
});

test('V1-14 — la réponse arrive toujours, même quand le serveur lit lentement chaque message de l’enfant (« close », jamais « exit »)', async () => {
  // Patron T-CF3 de calculsAPartFin.test.mjs (piège du 09/11/2026) : un faux enfant envoie dix gros messages étrangers puis sa
  // réponse, et s'arrête aussitôt ; le serveur met 150 ms à lire chaque message. Conclure sur « exit » pourrait perdre la réponse
  // (elle est lue après l'arrêt de l'enfant) ; « close » n'arrive qu'une fois le canal vidé.
  const rafale = path.join(DOSSIER, 'enfant-rafale.mjs');
  fs.writeFileSync(
    rafale,
    `process.once('message', ({ nom }) => {
  const lignes = Array.from({ length: 200 }, (_, i) => ({ i, grille: new Float64Array(441).fill(i / 7) }));
  for (let k = 0; k < 10; k++) process.send({ etat: 'autre', morceau: { type: 'lignes', lignes } });
  process.send({ etat: nom, valeur: { n: 10 } }, () => process.exit(0));
});
`
  );
  for (let essai = 1; essai <= 3; essai++) {
    let lus = 0;
    const lent = (enfant) =>
      enfant.on('message', (m) => {
        if (m?.etat !== 'autre') return;
        lus++;
        const t = Date.now();
        while (Date.now() - t < 150); // le serveur occupé à autre chose
      });
    const valeur = await E.calculerDansUnEnfant({ nom: 'magasin', chemin: BASE, module: rafale, auLancement: lent, delaiMs: 60_000 });
    assert.deepEqual(valeur, { n: 10 }, `essai ${essai} : la réponse manque`);
    assert.equal(lus, 10, `essai ${essai} : ${lus} messages étrangers lus sur 10`);
  }
});
