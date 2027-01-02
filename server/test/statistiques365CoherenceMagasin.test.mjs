/**
 * Lot CQ-2 (contrôle quotidien, « Chiffres d’équipe impossibles », oui de Pierre le 01/01/2027 à 12 h 05) — la garde des
 * tirs jusqu'au magasin, sur des bases NEUVES (jamais la vraie) : <piste>/essais-tmp/cq2-magasin, effacé à la fin.
 * Aucun réseau (un client 365Scores fabriqué), rien d'écrit ailleurs.
 *   node --test test/statistiques365CoherenceMagasin.test.mjs        (depuis server/)
 *
 * EM1 (préparation § 6.2) : la traduction de l'essai E3 (Venezia : 4 cadrés + 7 non cadrés + 5 contrés = 16 pour 15 tirs)
 * passée à l'écrivain : le total 15 gardé, cadrés, non cadrés et contrés NULL, la surface 10 / 5, Udinese intacte.
 * EM2 : un cadré déjà écrit (4) reste 4 — le NULL de la garde n'efface jamais un chiffre du magasin.
 * EM3, le témoin de bout en bout de l'étude (§ 1.4, point 5), par l'écrivain : la marque écrite porte le motif
 * « tirs-impossibles » (état « ecrit ») et la rangée ne revient plus dans la liste ; la lecture du contrôle quotidien
 * (lireTirsVides365) la trouve, pas la rangée propre.
 * EM4 : le même chemin par la VRAIE étape (etapes365.js, inchangée par le lot), son client fabriqué : le motif est compté
 * (« motifs : tirs-impossibles 1 ») et la passe suivante ne redemande rien.
 * EM5 (2e tour, relecture Fable du 02/01/2027, constat 1) : une écriture juste en révision 1, puis une RELECTURE en
 * révision 2 dont la réponse a des tirs impossibles et un xG neuf, la marque d'avant relue dans la base (comme
 * etapes365.js : avant = r.marque) : la marque reste « ecrit », de révision 2, au motif null ; les tirs du magasin ne
 * bougent pas d'un octet (l'écrivain n'écrit que les colonnes neuves) ; la lecture du contrôle quotidien ne rend rien.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
const DOSSIER = path.join(path.dirname(CODE), 'essais-tmp', 'cq2-magasin');
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
// LE REFUS DE DÉMARRER, avant tout import du magasin : sans lui, c'est peut-être la vraie base.
if (!sousLeBac(DOSSIER) || path.basename(path.dirname(DOSSIER)) !== 'essais-tmp' || /onedrive/i.test(DOSSIER)) {
  throw new Error(`CQ-2 (magasin) refuse de démarrer : ${DOSSIER} n'est pas un dossier essais-tmp sous ${BAC}`);
}
// Une ouverture « par défaut » (sans base passée) irait ici, jamais à la vraie base ; le dernier essai vérifie qu'il n'y
// en a eu aucune.
const SENTINELLE = path.join(DOSSIER, 'jamais-ouverte.db');
process.env.MATCH_STATS_DB = SENTINELLE;
const M = await import('../src/data/db/matchStatsDb.js');
const S = await import('../src/data/sources365/statistiques365.js');
const E = await import('../src/data/sources365/etapes365.js');
const D = await import('../src/data/db/dailyChecks.js');

const H = 3_600_000;
const T0 = Date.parse('2026-12-07T10:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
const copie = (x) => JSON.parse(JSON.stringify(x));
const MODELE = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'data', 'fixtures', '365', 'statistiques', 'stats-4732631.json'), 'utf8'));
const VENEZIA = 308;
const TIRS = ['total_shots', 'shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'];

/** La vraie réponse 4732631 rendue pour `gameId` ; `fautive` : celle de l'essai E3 (7 tirs non cadrés pour Venezia). */
function reponse(gameId, { fautive = false } = {}) {
  const r = copie(MODELE);
  r.games[0].id = gameId;
  if (fautive) r.statistics.find((s) => s.id === 5 && s.competitorId === VENEZIA).value = '7';
  return r;
}

const ouvertes = [];
let numero = 0;
function nouvelleBase(nom) {
  const file = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-${nom}.db`);
  assert.ok(sousLeBac(file), file);
  const database = M.openDb({ file });
  ouvertes.push(file);
  return database;
}

/** Une rangée « 365: » écrite par l'écrivain d'E1 (ecrireRangees365), comme en service (modèle : statistiques365Magasin). */
function poser365(database, { gameId, date = '2026-12-03', home, away, homeId, awayId, verdict = 'espn', league = 'Serie A', heure = '19:30' }) {
  const match_key = M.cleParLesNoms365(date, home, away);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league, home_name: home, away_name: away, home_id: homeId, away_id: awayId,
    fotmob_id: null, home_goals: 1, away_goals: 0, updated_at: '2026-12-04T10:00:00.000Z', events: null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T${heure}:00.000Z`, leagueKey: 'ITA|Serie A', round: '14', reason: null, noSheet: true, controle: verdict, source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: verdict
  };
  const b = M.ecrireRangees365([{ verdict, rangee }], { database });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${gameId}`, gameId };
}
const VENISE = { gameId: 4732631, home: 'Venezia', away: 'Udinese', homeId: 'fotmob-7881', awayId: 'fotmob-8600' };
const LECCE = { gameId: 4736332, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' };

const marqueDe = (database, ref) => JSON.parse(database.prepare('SELECT meta FROM matches WHERE source_ref = ?').get(ref).meta).stats365 ?? null;
const camps = (database, cle) => Object.fromEntries(database.prepare('SELECT * FROM team_stats WHERE match_key = ? ORDER BY side').all(cle).map((l) => [l.side, l]));
const tirsDe = (l) => TIRS.map((c) => l?.[c] ?? null);
const liste = (database, heures) => M.listeStatistiques365({ revision: S.REVISION_365, maintenant: T0 + heures * H, database }).map((r) => r.source_ref);

/** L'entrée de l'écrivain, comme la fabrique l'étape (etapes365.js, `marquer`) : le motif de la traduction passé à la marque. */
function entreeDe(r, t, { le = iso(T0) } = {}) {
  const marque = S.marqueStatistiques365({ etat: t.etat, motif: t.motif, avant: null, le, gameId: r.gameId, revision: S.REVISION_365 });
  return { source_ref: r.source_ref, match_key: r.match_key, gameId: r.gameId, revision: S.REVISION_365, marque, colonnes: { home: t.home, away: t.away } };
}

before(() => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
});
after(() => {
  for (const f of ouvertes) M.closeDb(f);
  fs.rmSync(DOSSIER, { recursive: true, force: true });
});

test('EM1 : la traduction E3 au magasin — le total 15 gardé, le détail fautif de Venezia NULL, sa surface 10 / 5, Udinese intacte', () => {
  const db = nouvelleBase('em1');
  const r = poser365(db, VENISE);
  const t = S.traduireStatistiques365(reponse(VENISE.gameId, { fautive: true }), { gameId: VENISE.gameId });
  assert.deepEqual([t.etat, t.motif], ['ecrit', 'tirs-impossibles']);
  const b = M.completerStatistiques365([entreeDe(r, t)], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0], JSON.stringify(b.refus));
  const c = camps(db, r.match_key);
  assert.deepEqual(tirsDe(c.home), [15, null, null, null, 10, 5]);
  assert.deepEqual(tirsDe(c.away), [13, 5, 4, 4, 9, 4]);
  assert.equal(c.home.corner_kicks, 3, 'le reste de la réponse est écrit');
});

test('EM2 : un tir cadré déjà écrit (4) reste 4 — le NULL de la garde n’efface jamais un chiffre du magasin', () => {
  const db = nouvelleBase('em2');
  const r = poser365(db, VENISE);
  db.prepare("INSERT INTO team_stats (match_key, side, shots_on_goal) VALUES (?, 'home', 4)").run(r.match_key);
  const t = S.traduireStatistiques365(reponse(VENISE.gameId, { fautive: true }), { gameId: VENISE.gameId });
  assert.equal(t.home.shots_on_goal, null, 'la garde l’a vidé dans la traduction');
  const b = M.completerStatistiques365([entreeDe(r, t)], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0], JSON.stringify(b.refus));
  const c = camps(db, r.match_key);
  assert.deepEqual(tirsDe(c.home), [15, 4, null, null, 10, 5]);
  assert.deepEqual(tirsDe(c.away), [13, 5, 4, 4, 9, 4]);
});

test('EM3 (étude § 1.4, point 5) : par l’écrivain, la marque écrite porte « tirs-impossibles » et la rangée ne revient plus dans la liste ; le contrôle quotidien la lit, pas la rangée propre', () => {
  const db = nouvelleBase('em3');
  const faux = poser365(db, VENISE);
  const propre = poser365(db, LECCE);
  assert.deepEqual(liste(db, 0).sort(), [faux.source_ref, propre.source_ref].sort(), 'avant : les deux rangées sont à lire (la suite n’est pas vide d’avance)');
  const tFaux = S.traduireStatistiques365(reponse(VENISE.gameId, { fautive: true }), { gameId: VENISE.gameId });
  const tPropre = S.traduireStatistiques365(reponse(LECCE.gameId), { gameId: LECCE.gameId });
  assert.deepEqual([tPropre.etat, tPropre.motif], ['ecrit', null]);
  const b = M.completerStatistiques365([entreeDe(faux, tFaux), entreeDe(propre, tPropre)], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([b.ecrits, b.refus.length], [2, 0], JSON.stringify(b.refus));
  const m = marqueDe(db, faux.source_ref);
  assert.deepEqual({ etat: m.etat, motif: m.motif, revision: m.revision, gameId: m.gameId }, { etat: 'ecrit', motif: 'tirs-impossibles', revision: S.REVISION_365, gameId: VENISE.gameId });
  assert.equal(marqueDe(db, propre.source_ref).motif, null, 'une rangée propre ne porte aucun motif');
  for (const heures of [1, 30, 24 * 30]) assert.deepEqual(liste(db, heures), [], `${heures} h après : plus rien à relire`);
  assert.equal(S.aReprendre365(m, { revision: S.REVISION_365, maintenant: T0 + 24 * 30 * H }), false);
  assert.deepEqual(D.__testing.lireTirsVides365(db, '2026-12-01', '2026-12-31'), { cles: [faux.match_key], illisible: false });
  assert.deepEqual(D.__testing.lireTirsVides365(db, '2026-12-04', '2026-12-31'), { cles: [], illisible: false }, 'hors de la fenêtre : rien');
});

test('EM4 : par la VRAIE étape (etapes365.js) et son client fabriqué — « motifs : tirs-impossibles 1 », la marque et les chiffres au magasin, puis plus aucune requête', async () => {
  const db = nouvelleBase('em4');
  const faux = poser365(db, VENISE);
  const propre = poser365(db, LECCE);
  const magasin = {
    liste: (o) => M.listeStatistiques365({ ...o, database: db }),
    completer: (entrees, o = {}) => M.completerStatistiques365(entrees, { ...o, database: db }),
    sans: (o) => M.rangeesSansStatistiques365({ ...o, database: db }),
    avecXg: (o) => M.competitionsAvecXg365({ ...o, database: db })
  };
  let t = T0;
  const appels = [];
  const brut = {
    async statistiques(gameId) {
      appels.push(gameId);
      return { gameId, url: `essai/${gameId}`, requetes: 1, donnees: reponse(gameId, { fautive: gameId === VENISE.gameId }) };
    },
    etat: () => ({ jourUtc: iso(t).slice(0, 10), ferme: null }),
    sante: () => ({ parJour: {} })
  };
  const deps = { maintenant: () => t, statistiques365: async () => magasin };
  let details = null;
  const passer = async () => {
    const budget = E.creerBudget365({ premiere: false, requetesDuJourAuDebut: 0 });
    const p = { id: iso(t), brut, budget, client: E.clientDeLaPasse365(brut, budget), database: db, liens: { liensDe: () => ({ paris: [], pronostics: [] }) } };
    p.pret = Promise.resolve(p);
    const ctx = { reason: 'essai', passe365: p, jours365: new Map(), derniere: () => null, derniersDetails: (k) => (k === 'statistiques365' ? details : null) };
    const etape = E.creerEtapes365(deps).find((e) => e.key === 'statistiques365');
    assert.equal(etape.due(ctx), true);
    const r = await etape.run(ctx);
    details = r.details;
    return r;
  };
  const r = await passer();
  assert.deepEqual([...appels].sort(), [VENISE.gameId, LECCE.gameId].sort());
  assert.deepEqual(r.details.motifs, { 'tirs-impossibles': 1 }, r.summary);
  assert.ok(r.summary.includes('motifs : tirs-impossibles 1'), r.summary);
  assert.equal(r.details.compte.ecrits, 2, r.summary);
  assert.deepEqual(r.details.illisibles, [], 'rien de « illisible » (étude § 1.9)');
  assert.equal(r.details.compte.ecritsIncomplets, 0, 'ni « écrit sans tirs » (étude § 1.9)');
  const m = marqueDe(db, faux.source_ref);
  assert.deepEqual([m.etat, m.motif, m.revision], ['ecrit', 'tirs-impossibles', S.REVISION_365]);
  assert.equal(marqueDe(db, propre.source_ref).motif, null);
  assert.deepEqual(tirsDe(camps(db, faux.match_key).home), [15, null, null, null, 10, 5]);
  assert.deepEqual(tirsDe(camps(db, propre.match_key).home), [15, 4, 6, 5, 10, 5]);
  appels.length = 0;
  t = T0 + 30 * H;
  await passer();
  assert.deepEqual(appels, [], 'la passe suivante ne redemande aucun des deux matchs');
});

test('EM5 : une relecture (révision 2) aux tirs impossibles ne vide rien au magasin — la marque « ecrit » de révision 2 n’a aucun motif, les tirs restent à l’octet, le contrôle quotidien ne lit rien', () => {
  const db = nouvelleBase('em5');
  const r = poser365(db, VENISE);
  // 1. L'écriture juste, en révision 1 : les tirs publiés, aucun motif ; le xG (révision 2) pas encore écrit.
  const t1 = S.traduireStatistiques365(reponse(VENISE.gameId), { gameId: VENISE.gameId, revision: 1 });
  assert.deepEqual([t1.etat, t1.motif], ['ecrit', null]);
  const m1 = S.marqueStatistiques365({ etat: t1.etat, motif: t1.motif, avant: null, le: iso(T0), gameId: VENISE.gameId, revision: 1 });
  const b1 = M.completerStatistiques365([{ source_ref: r.source_ref, match_key: r.match_key, gameId: VENISE.gameId, revision: 1, marque: m1, colonnes: { home: t1.home, away: t1.away } }], { database: db, maintenant: iso(T0) });
  assert.deepEqual([b1.ecrits, b1.refus.length], [1, 0], JSON.stringify(b1.refus));
  const tirsALOctet = () => db.prepare(`SELECT side, ${TIRS.map((c) => `quote(${c}) AS ${c}`).join(', ')} FROM team_stats WHERE match_key = ? ORDER BY side`).all(r.match_key).map((l) => ({ ...l }));
  const avantTirs = tirsALOctet();
  assert.deepEqual(Object.fromEntries(avantTirs.map((l) => [l.side, TIRS.map((c) => l[c])])), { home: ['15', '4', '6', '5', '10', '5'], away: ['13', '5', '4', '4', '9', '4'] }, 'les tirs publiés, écrits en révision 1');
  assert.equal(camps(db, r.match_key).home.expected_goals, null, 'le xG de la révision 2 n’est pas encore écrit');
  // 2. La relecture, en révision 2 : des tirs impossibles pour Venezia ET un xG neuf ; la marque d'avant relue dans la base.
  const t2 = S.traduireStatistiques365(reponse(VENISE.gameId, { fautive: true }), { gameId: VENISE.gameId });
  assert.deepEqual([t2.etat, t2.motif], ['ecrit', 'tirs-impossibles'], 'la traduction voit bien les tirs impossibles');
  assert.equal(t2.home.shots_off_goal, null, 'la garde a vidé le détail dans la traduction');
  const avant = marqueDe(db, r.source_ref);
  assert.deepEqual([avant.etat, avant.revision, S.revisionEcrite365(avant)], ['ecrit', 1, 1]);
  const m2 = S.marqueStatistiques365({ etat: t2.etat, motif: t2.motif, avant, le: iso(T0 + H), gameId: VENISE.gameId, revision: S.REVISION_365 });
  assert.equal(m2.motif, null, 'une relecture : aucun motif');
  assert.equal(S.marqueStatistiques365({ etat: t2.etat, motif: t2.motif, avant: null, le: iso(T0 + H), gameId: VENISE.gameId, revision: S.REVISION_365 }).motif, 'tirs-impossibles', 'le même appel sans marque d’avant (une première écriture) garde le motif : l’essai n’est pas « libre »');
  const b2 = M.completerStatistiques365([{ source_ref: r.source_ref, match_key: r.match_key, gameId: VENISE.gameId, revision: S.REVISION_365, marque: m2, colonnes: { home: t2.home, away: t2.away } }], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([b2.ecrits, b2.refus.length], [1, 0], JSON.stringify(b2.refus));
  // 3. Au magasin : la marque « ecrit » de révision 2 sans motif, les tirs à l'octet, le xG neuf écrit.
  const m = marqueDe(db, r.source_ref);
  assert.deepEqual({ etat: m.etat, motif: m.motif, revision: m.revision }, { etat: 'ecrit', motif: null, revision: S.REVISION_365 });
  assert.deepEqual(tirsALOctet(), avantTirs, 'les tirs de team_stats inchangés à l’octet');
  assert.equal(typeof camps(db, r.match_key).home.expected_goals, 'number', 'le xG neuf est écrit (la marque reste « ecrit »)');
  assert.deepEqual(D.__testing.lireTirsVides365(db, '2026-12-01', '2026-12-31'), { cles: [], illisible: false }, 'le contrôle quotidien ne lit aucune trace');
});

test('aucune ouverture de base « par défaut » pendant ces essais (chaque appel au magasin a reçu sa base neuve)', () => {
  assert.equal(fs.existsSync(SENTINELLE), false, SENTINELLE);
});
