/**
 * joueurs365Ecrivain.test.mjs — lot E2b-2 (consigne e2b/consignes/C-2-E2b-2.md : T53, T57, T59, T63, T66, T67, parts sans
 * base ; T57b pour R47) : le schéma des joueurs 365Scores dans le DDL, le plan relu avant tout BEGIN, la marque « retire »
 * et la liste du retrait, les deux blocs de matchStatsDb.js et leurs frontières.
 *   node --test test/joueurs365Ecrivain.test.mjs        (depuis server/)
 *
 * Sans base, sans réseau (C-2 § 6.4) : MATCH_STATS_DB vers un chemin absent sous essais-tmp/e2b1 AVANT d'importer
 * matchStatsDb.js, toujours absent à la fin ; la base passée aux fonctions est un faux qui lève sur toute requête qu'il ne
 * connaît pas (aucun BEGIN possible). Chaque essai commence par une assertion qui rougit sur la coquille (C-2 § 6.3).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { finDeMatch365 } from '../src/data/sources365/finsDeMatch.js';
import * as J from '../src/data/sources365/joueurs365.js';
import { blocsRetires365, MARQUE_DEBUT_365, MARQUE_FIN_365, FICHIERS_AJOUTS_365 } from './aides/ajouts365.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.join(ICI, '..');
const SRC = path.join(SERVEUR, 'src');
const ESSAIS = path.join(SERVEUR, '..', '..', 'essais-tmp', 'e2b1');
const FEUILLES = path.join(SERVEUR, 'data', 'fixtures', '365');
const MSDB = path.join(SRC, 'data', 'db', 'matchStatsDb.js');
const SHA1_DEPART_MSDB = '895dce36606c6a0dad85a52df9680b74355791ca';
const LE = '2026-12-22T10:00:00.000Z';
const LUE = '2026-12-22T09:00:00.000Z';

const ABSENT = path.join(ESSAIS, 'absent-e2b2-ecrivain');
assert.equal(fs.existsSync(ABSENT), false, `${ABSENT} existe déjà`);
process.env.MATCH_STATS_DB = path.join(ABSENT, 'match-stats.db');
const M = await import(pathToFileURL(MSDB).href);
const { adresse365 } = await import(pathToFileURL(path.join(SRC, 'data', 'sources365', 'rangee365.js')).href);
after(() => assert.equal(fs.existsSync(ABSENT), false, 'rien créé au chemin de MATCH_STATS_DB'));

const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');
const copie = (v) => JSON.parse(JSON.stringify(v));

// ------------------------------------------------------------------------------------------------- le plan RÉEL 4732616
const feuille = (gameId) => JSON.parse(fs.readFileSync(path.join(FEUILLES, `feuille-${gameId}.json`), 'utf8'));
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
/** L'effectif FotMob FABRIQUÉ (C-2 § 6.5, modèle joueurs365.test.mjs:77-81) : chaque membre sauf l'entraîneur. */
const effectifDe = (rep, side) => camp(rep, side).lineups.members.filter((lm) => lm.statusText !== 'Management')
  .map((lm) => ({ player_id: `fotmob-9${lm.id}`, name: fiche(rep, lm.id)?.name ?? null, shirt_number: fiche(rep, lm.id)?.jerseyNumber ?? null, date: '2026-11-01' }));
function rangeeDe(rep, matchKey) {
  const fin = finDeMatch365(rep.game);
  return { matchKey, gameId: rep.game.id, league: 'essai', date: String(rep.game.startTime).slice(0, 10), score: fin.scoreFinal, reason: fin.reason ?? null, controle: 'espn', events: null, lineups: null };
}
function planDe(gameId = 4732616, matchKey = `essai-${gameId}`) {
  const rep = feuille(gameId);
  const rangee = rangeeDe(rep, matchKey);
  const ex = J.extraireFeuille365(rep);
  const ctx = { rangee, effectifs: { home: effectifDe(rep, 'home'), away: effectifDe(rep, 'away') }, corrections: J.lireCorrections([], new Map()), fusions: new Map(), nomsFotmob: new Map(), le: LE, revision: 1 };
  return { rangee, plan: J.traduireFeuille365(ex.extrait, ctx) };
}
const entreeDe = (plan, rangee, plus = {}) => ({ source_ref: `365:${rangee.gameId}`, match_key: rangee.matchKey, gameId: rangee.gameId, revision: 1, lueLe: LUE, plan, rangee, marqueAvant: null, relance: false, ...plus });

/** Le faux : il ne connaît que la requête des tables (et celle de la liste) ; toute autre requête, et tout exec, lève. */
function fausseBase({ tables = ['extraits_joueurs365', 'feuilles_joueurs365'], liste = [] } = {}) {
  const appels = [];
  return {
    appels,
    exec(sql) {
      appels.push(['exec', sql]);
      throw new Error(`base fausse : exec « ${sql} »`);
    },
    prepare(sql) {
      appels.push(['prepare', sql]);
      const S = M.SQL_JOUEURS_365 ?? {};
      if (S.tables !== undefined && sql === S.tables) return { all: () => tables.map((name) => ({ name })), get: () => null };
      if (S.liste !== undefined && sql === S.liste) return { all: () => liste.map((r) => ({ ...r })) };
      throw new Error(`base fausse : requête « ${sql} »`);
    }
  };
}
const execs = (base) => base.appels.filter(([quoi]) => quoi === 'exec');

/** Écrit sur le faux : un refus attendu avant tout BEGIN. */
function refusAvantBegin(entree, motif) {
  const base = fausseBase();
  const b = M.ecrireJoueurs365([entree], { database: base, maintenant: LE });
  assert.equal(b?.refus?.length, 1, JSON.stringify(b));
  assert.equal(b.refus[0].motif, motif, JSON.stringify(b.refus[0]));
  assert.equal(b.refus[0].marque, false);
  assert.equal(b.refus[0].source_ref, typeof entree.source_ref === 'string' ? entree.source_ref : null);
  assert.deepEqual([b.ecrits, b.retenus, b.marques, b.lignes, b.membres], [0, 0, 0, 0, 0]);
  assert.deepEqual(execs(base), [], 'aucun BEGIN');
  return b.refus[0];
}

// ============================================================================================ T53 (R46) : le schéma
test('T53. témoin : DDL aux noms exacts, aucun « joueurs_ » neuf, quatre index attendus, WITHOUT ROWID aux membres seuls', () => {
  const DDL = M.__testing.DDL.map(String);
  const feuilles = DDL.filter((s) => s.includes('feuilles_joueurs365'));
  const extraits = DDL.filter((s) => s.includes('extraits_joueurs365'));
  assert.equal(feuilles.filter((s) => s.startsWith('CREATE TABLE IF NOT EXISTS feuilles_joueurs365 (')).length, 1, 'la table des membres');
  assert.equal(extraits.filter((s) => s.startsWith('CREATE TABLE IF NOT EXISTS extraits_joueurs365 (')).length, 1, 'la table des extraits');
  const tf = feuilles.find((s) => s.startsWith('CREATE TABLE'));
  const te = extraits.find((s) => s.startsWith('CREATE TABLE'));
  // Les colonnes : match_key, side, membre_id, puis celles de lignesFeuille (v2 § 4.1.3), dans l'ordre du plan.
  const colonnes = (ddl) => [...ddl.matchAll(/^\s+([a-z_0-9]+) (TEXT|INTEGER|REAL)\b/gm)].map((m) => m[1]);
  const { plan } = planDe();
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(colonnes(tf), Object.keys(plan.lignesFeuille[0]));
  assert.deepEqual(colonnes(te), ['match_key', 'game_id', 'lu_le', 'revision', 'sha1', 'extrait']);
  assert.match(tf, /^\s+match_key TEXT NOT NULL REFERENCES matches\(match_key\) ON DELETE CASCADE,$/m);
  assert.match(tf, /^\s+membre_id INTEGER NOT NULL,$/m);
  assert.match(tf, /^\s+note_365 REAL,$/m);
  assert.match(tf, /^\s+ligne_ecrite INTEGER NOT NULL DEFAULT 0,$/m);
  for (const c of ['ord', 'revision', 'ecrit_le']) assert.match(tf, new RegExp(`^\\s+${c} (INTEGER|TEXT) NOT NULL,$`, 'm'), c);
  assert.match(tf, /PRIMARY KEY \(match_key, side, membre_id\)/);
  assert.match(tf, /CHECK \(side IN \('home', 'away'\)\)/);
  assert.match(tf, /CHECK \(statut IN \('titulaire', 'remplacant', 'absent'\)\)/);
  assert.match(tf, /CHECK \(\(ligne_ecrite = 1 AND empreinte IS NOT NULL AND player_id IS NOT NULL\) OR \(ligne_ecrite = 0 AND empreinte IS NULL\)\)/);
  assert.match(tf, /\) WITHOUT ROWID;$/);
  assert.match(te, /^\s+match_key TEXT PRIMARY KEY REFERENCES matches\(match_key\) ON DELETE CASCADE,$/m);
  for (const c of ['lu_le', 'sha1', 'extrait']) assert.match(te, new RegExp(`^\\s+${c} TEXT NOT NULL`, 'm'), c);
  assert.doesNotMatch(te, /WITHOUT ROWID/, 'un extrait pèse 18 Ko : table à rowid');
  // Les index (indexAttendus, l. 2153) : partiels sur player_id et athlete_id, l'unique (match_key, player_id), lu_le.
  const index = ['idx_extraits_joueurs365_lu_le', 'idx_feuilles_joueurs365_athlete', 'idx_feuilles_joueurs365_player', 'idx_feuilles_joueurs365_unique'];
  for (const n of index) assert.ok(M.indexAttendus().includes(n), n);
  assert.ok(DDL.includes('CREATE INDEX IF NOT EXISTS idx_feuilles_joueurs365_player ON feuilles_joueurs365(player_id) WHERE player_id IS NOT NULL;'));
  assert.ok(DDL.includes('CREATE INDEX IF NOT EXISTS idx_feuilles_joueurs365_athlete ON feuilles_joueurs365(athlete_id) WHERE athlete_id IS NOT NULL;'));
  assert.ok(DDL.includes('CREATE UNIQUE INDEX IF NOT EXISTS idx_feuilles_joueurs365_unique ON feuilles_joueurs365(match_key, player_id) WHERE player_id IS NOT NULL;'));
  assert.ok(DDL.includes('CREATE INDEX IF NOT EXISTS idx_extraits_joueurs365_lu_le ON extraits_joueurs365(lu_le);'));
  assert.equal(feuilles.length + extraits.length, 6, 'deux tables et quatre index, rien d’autre');
  // § 9.1 : le préfixe « joueurs_ » reste aux quatre tables du lot 1a (T-X8).
  const avecPrefixe = DDL.filter((s) => /joueurs_/.test(s));
  assert.equal(avecPrefixe.length, 4);
  for (const s of avecPrefixe) assert.match(s, /^CREATE TABLE IF NOT EXISTS joueurs_/);
  assert.deepEqual(M.indexAttendus().filter((n) => /joueurs_/.test(n)), []);
  // WITHOUT ROWID aux membres seuls ; chaque table : une entrée qui commence par CREATE TABLE IF NOT EXISTS (openDb, l. 2306).
  assert.equal([tf, te].filter((s) => /WITHOUT ROWID/.test(s)).length, 1);
});

// ============================================================================== T57b (R47) : l'entrée, avant tout BEGIN
test('T57b. témoin (R47) : `maintenant` hors forme lève TypeError ; table d’E2b absente lève ; entrées mal formées refusées, rien demandé à la base', () => {
  const { plan, rangee } = planDe();
  const e = entreeDe(plan, rangee);
  assert.throws(() => M.ecrireJoueurs365([e], { database: fausseBase(), maintenant: '2026-12-22T10:00:00Z' }), TypeError);
  assert.throws(() => M.ecrireJoueurs365([e], { database: fausseBase(), maintenant: '2026-12-22' }), TypeError);
  assert.throws(() => M.ecrireJoueurs365([e], { database: fausseBase({ tables: ['feuilles_joueurs365'] }), maintenant: LE }), /extraits_joueurs365/);
  assert.throws(() => M.ecrireJoueurs365([e], { database: fausseBase({ tables: ['extraits_joueurs365'] }), maintenant: LE }), /feuilles_joueurs365/);
  for (const plus of [{ source_ref: '365:1' }, { source_ref: `fotmob:${rangee.gameId}` }, { revision: 0 }, { revision: 1.5 }, { revision: '1' },
    { lueLe: '2026-12-22T09:00:00Z' }, { lueLe: null }, { relance: 'oui' }, { relance: undefined }]) {
    const r = refusAvantBegin(entreeDe(plan, rangee, plus), 'entree-mal-formee');
    assert.ok(typeof r.detail === 'string' && r.detail.length > 0, JSON.stringify(plus));
  }
});

test('T57b. jumeau (R47) : une entrée bien formée passe la garde d’entrée (son plan fautif est alors refusé « plan-illisible »)', () => {
  const { plan, rangee } = planDe();
  const p = copie(plan);
  p.etat = 'panne';
  refusAvantBegin(entreeDe(p, rangee), 'plan-illisible');
});

// ====================================================================== T57 (R48, R51) : deux lignes au même player_id
test('T57. témoin (part E) : deux lignes au même player_id → plan-illisible, avant tout BEGIN', () => {
  const { plan, rangee } = planDe();
  const p = copie(plan);
  p.lignesPlayers[1].player_id = p.lignesPlayers[0].player_id;
  p.lignesPlayers[1].player_key = p.lignesPlayers[0].player_id;
  assert.match(String(M.fauteDuPlanJoueurs365(p, 1)), /player_id/);
  const r = refusAvantBegin(entreeDe(p, rangee), 'plan-illisible');
  assert.match(r.detail, /player_id/);
});

test('T57. jumeau (part E) : player_id distincts, ou un même fotmob-N dans deux matchs (alias, A11.4) : plan accepté', () => {
  const a = planDe(4732616, 'essai-a');
  const b = planDe(4732616, 'essai-b');
  assert.equal(M.fauteDuPlanJoueurs365(a.plan, 1), null);
  assert.equal(M.fauteDuPlanJoueurs365(b.plan, 1), null);
  assert.ok(a.plan.lignesPlayers.some((l) => b.plan.lignesPlayers.some((x) => x.player_id === l.player_id)));
});

// ============================================================================ T59 (R48, R62) : les colonnes et les identités
test('T59. témoin (part E) : rating, red_cards, shots, xg, player_id « name:x » ou autre que player_key → plan-illisible', () => {
  const { plan, rangee } = planDe();
  const cas = [
    ['rating', (p) => { p.lignesPlayers[0].rating = 7.1; }],
    ['red_cards', (p) => { p.lignesPlayers[0].red_cards = 0; }],
    ['shots', (p) => { p.lignesPlayers[0].shots = 2; }],
    ['xg', (p) => { p.lignesPlayers[0].xg = 0.3; }],
    ['player_id', (p) => { p.lignesPlayers[0].player_id = 'name:x'; p.lignesPlayers[0].player_key = 'name:x'; }],
    ['player_key', (p) => { p.lignesPlayers[0].player_key = 'fotmob-1'; }],
    ['etat', (p) => { p.etat = 'retire'; }],
    // Un état inconnu SANS ligne ni membre : seule la garde de l'état le refuse (sinon : panne sous BEGIN, marqueJoueurs365).
    ['etat-seul', (p) => { p.etat = 'panne'; p.lignesPlayers = []; p.lignesFeuille = []; }],
    ['deroule', (p) => { p.deroule.texte = p.deroule.texte.replace('"goal"', '"card"'); }],
    ['lineups', (p) => { p.lineups.sha1 = sha1('autre'); }],
    ['cle-inconnue', (p) => { p.lignesFeuille[0].poste_fotmob = 1; }]
  ];
  for (const [nom, retoucher] of cas) {
    const p = copie(plan);
    retoucher(p);
    assert.notEqual(M.fauteDuPlanJoueurs365(p, 1), null, nom);
    refusAvantBegin(entreeDe(p, rangee), 'plan-illisible');
  }
  // R62 : la requête des lignes n'écrit jamais red_cards.
  assert.equal(typeof M.SQL_JOUEURS_365?.insererPlayers1, 'string');
  assert.doesNotMatch(M.SQL_JOUEURS_365.insererPlayers1, /red_cards|rating|\bshots\b|\bxg\b/);
});

test('T59. jumeau (part E) : le plan RÉEL 4732616, conforme, est accepté ; les clés des lignes sont celles de la révision 1', () => {
  const { plan } = planDe();
  assert.equal(M.fauteDuPlanJoueurs365(plan, 1), null);
  const permises = new Set([...J.COLONNES_JOUEURS_365.filter((c) => c.revision === 1).map((c) => c.colonne), 'side', 'player_key', 'ord']);
  for (const l of plan.lignesPlayers) for (const k of Object.keys(l)) assert.ok(permises.has(k), k);
  assert.deepEqual([...M.CLES_FEUILLES_JOUEURS365], Object.keys(plan.lignesFeuille[0]));
});

// ============================================================================= T63 (R57) : la liste et la marque « retire »
test('T63. témoin (part E) : la liste prend ecrit et retenu changés (score, fin, divergent), jamais une rangée inchangée ; marque retire aux clés de R38, plus retirees, gardees', () => {
  const { plan, rangee } = planDe();
  const marque = J.marqueJoueurs365({ plan, le: LE, lueLe: LUE, rangee, revision: 1 });
  const ligne = (cle, plus, m = marque) => ({ match_key: cle, source_ref: `365:${rangee.gameId}`, date: rangee.date, league: 'essai', home_goals: rangee.score.home, away_goals: rangee.score.away, controle: 'espn', reason: rangee.reason, joueurs365: JSON.stringify(m), ...plus });
  const retenue = { ...marque, etat: 'retenu' };
  const base = fausseBase({ liste: [
    ligne('a-score', { home_goals: rangee.score.home + 1 }),
    ligne('b-fin', { reason: 'afterextra' }),
    ligne('c-divergent', { controle: 'divergent' }),
    ligne('d-inchangee', {}),
    ligne('e-retenu', { away_goals: rangee.score.away + 1 }, retenue)
  ] });
  const liste = M.listeARetirerJoueurs365({ database: base });
  assert.deepEqual(liste.map((x) => [x.match_key, x.motif]), [['a-score', 'score-corrige'], ['b-fin', 'fin-changee'], ['c-divergent', 'divergent'], ['e-retenu', 'score-corrige']]);
  assert.match(M.SQL_JOUEURS_365.liste, /source_ref >= '365:' AND source_ref < '365;' AND source_ref LIKE '365:%' AND fotmob_id IS NULL/);
  assert.match(M.SQL_JOUEURS_365.liste, /json_extract\(meta, '\$\.rev'\) IS NULL/);
  assert.deepEqual(execs(base), []);
  const r = M.marqueRetireJoueurs365({ avant: marque, motif: 'score-corrige', le: LE, rangee: { ...rangee, score: { home: 9, away: 9 } }, deroule: 'retire', lineups: 'garde', retirees: 3, gardees: 1 });
  assert.deepEqual(Object.keys(r), [...Object.keys(marque), 'retirees', 'gardees']);
  assert.deepEqual([r.etat, r.motif, r.motifs, r.le, r.score, r.fin, r.controle], ['retire', 'score-corrige', ['score-corrige'], LE, { home: 9, away: 9 }, rangee.reason, 'espn']);
  assert.deepEqual([r.deroule, r.lineups, r.retirees, r.gardees], [{ etat: 'retire', sha1: null }, { etat: 'garde', sha1: null }, 3, 1]);
  assert.throws(() => J.marqueJoueurs365({ plan: { ...plan, etat: 'retire' }, le: LE, lueLe: LUE, rangee }), TypeError, 'C-1 ne construit pas « retire » (§ 9.5)');
});

test('T63. jumeau (part E) : toutes inchangées : liste vide', () => {
  const { plan, rangee } = planDe();
  const marque = J.marqueJoueurs365({ plan, le: LE, lueLe: LUE, rangee, revision: 1 });
  const base = fausseBase({ liste: [{ match_key: 'x', source_ref: `365:${rangee.gameId}`, date: rangee.date, league: 'essai', home_goals: rangee.score.home, away_goals: rangee.score.away, controle: 'espn', reason: rangee.reason, joueurs365: JSON.stringify(marque) }] });
  assert.deepEqual(M.listeARetirerJoueurs365({ database: base }), []);
  assert.ok(base.appels.some(([q, sql]) => q === 'prepare' && sql === M.SQL_JOUEURS_365.liste), 'la liste a bien été lue');
});

// ================================================================================== T66 (R63) : les deux blocs, l'en-tête
/** MSDB sans les blocs d'E2b-2 (ceux qui nomment « Lot E2b-2 ») : les autres blocs restent, marques comprises. */
function sansLesBlocsE2b2(texte) {
  const garde = [];
  let bloc = null;
  let retires = 0;
  for (const l of texte.split('\n')) {
    const nue = l.trim();
    if (nue === MARQUE_DEBUT_365) {
      assert.equal(bloc, null, 'bloc ouvert deux fois');
      bloc = [l];
      continue;
    }
    if (bloc) {
      bloc.push(l);
      if (nue === MARQUE_FIN_365) {
        if (bloc.some((x) => x.includes('Lot E2b-2'))) retires++;
        else garde.push(...bloc);
        bloc = null;
      }
      continue;
    }
    garde.push(l);
  }
  assert.equal(bloc, null, 'bloc jamais fermé');
  return { texte: garde.join('\n'), retires };
}

test('T66. témoin : MSDB sans ses blocs d’E2b-2 = départ à l’octet ; deux blocs de plus, aux places du § 2 ; l’en-tête d’ajouts365.mjs nomme E2b-2', () => {
  const texte = fs.readFileSync(MSDB, 'utf8');
  assert.equal(texte.includes('\r'), false, 'fins de ligne LF');
  const s = sansLesBlocsE2b2(texte);
  assert.equal(s.retires, 2, 'deux blocs d’E2b-2');
  assert.equal(sha1(s.texte), SHA1_DEPART_MSDB, 'MSDB sans les blocs d’E2b-2 = départ');
  const avant = blocsRetires365(s.texte);
  const apres = blocsRetires365(texte);
  assert.equal(apres.faute, undefined);
  assert.equal(apres.blocs, avant.blocs + 2);
  assert.equal(apres.texte, avant.texte, 'aucune ligne hors des blocs');
  // Bloc A : juste après la fin du bloc E1-a du DDL, juste avant idx_upcoming_lineups_home.
  const lignes = texte.split('\n');
  const iHome = lignes.findIndex((l) => l.includes("'CREATE INDEX IF NOT EXISTS idx_upcoming_lineups_home ON upcoming_lineups(home_id, date);'"));
  assert.equal(lignes[iHome - 1].trim(), MARQUE_FIN_365);
  const debutA = lignes.slice(0, iHome).map((l) => l.trim()).lastIndexOf(MARQUE_DEBUT_365);
  assert.ok(lignes.slice(debutA, iHome).some((l) => l.includes('Lot E2b-2')), 'le bloc A est celui d’E2b-2');
  assert.equal(lignes[debutA - 1].trim(), MARQUE_FIN_365, 'le bloc A suit la fin du bloc E1-a');
  assert.ok(lignes[debutA - 2].includes('idx_matches_source_ref'));
  // Bloc B : à la fin, le fichier finit par la marque de fin et un saut de ligne.
  assert.ok(texte.endsWith(`${MARQUE_FIN_365}\n`));
  const debutB = lignes.map((l) => l.trim()).lastIndexOf(MARQUE_DEBUT_365);
  assert.ok(lignes.slice(debutB).some((l) => l.includes('Lot E2b-2')), 'le bloc B est le dernier');
  assert.ok(lignes.slice(debutB).some((l) => l.startsWith('export function ecrireJoueurs365(')));
  assert.equal(lignes[debutB - 1].trim(), MARQUE_FIN_365, 'le bloc B suit la fin du bloc de D');
  // L'en-tête R7 d'ajouts365.mjs : la ligne d'E2b-2 avant la première fin de commentaire ; la liste ne change pas.
  const aide = fs.readFileSync(path.join(ICI, 'aides', 'ajouts365.mjs'), 'utf8').split('\n');
  const fin = aide.indexOf(' */');
  assert.equal(aide[fin - 1], " * Lot E2b-2 (22/12/2026) : deux blocs de plus dans data/db/matchStatsDb.js (le schéma des joueurs 365Scores dans DDL ; l'écrivain, le retrait et les extraits à la fin). La liste ne change pas.");
  assert.equal(FICHIERS_AJOUTS_365.length, 9);
  assert.ok(FICHIERS_AJOUTS_365.includes('data/db/matchStatsDb.js'));
});

// =================================================================================== T67 (R61) : les frontières du bloc B
const blocB = () => {
  const lignes = fs.readFileSync(MSDB, 'utf8').split('\n');
  const debut = lignes.map((l) => l.trim()).lastIndexOf(MARQUE_DEBUT_365);
  return lignes.slice(debut);
};

test('T67. témoin : le bloc B n’importe que joueurs365.js et node:crypto ; joueurs365.js sans MSDB ; T-X2 muette ; adresseJoueurs365(7) = adresse365(7)', () => {
  const b = blocB();
  assert.ok(b.some((l) => l.includes('Lot E2b-2')), 'le bloc B d’E2b-2');
  const imports = b.filter((l) => /^import\b/.test(l));
  assert.equal(imports.length, 2, imports.join('\n'));
  assert.equal(imports[0], "import { createHash as createHashJoueurs365 } from 'node:crypto';");
  const m = /^import \{ ([^}]+) \} from '\.\.\/sources365\/joueurs365\.js';$/.exec(imports[1]);
  assert.ok(m, imports[1]);
  for (const nom of m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).at(-1))) assert.match(nom, /(Joueurs365|JOUEURS_365|JOUEURS365)$/, nom);
  // Les noms exportés du bloc : au suffixe.
  const exportes = b.map((l) => /^export (?:const|function|async function) ([A-Za-z0-9_]+)/.exec(l)?.[1]).filter(Boolean);
  assert.ok(exportes.length >= 10, exportes.join(', '));
  for (const nom of exportes) assert.match(nom, /(Joueurs365|JOUEURS_365|JOUEURS365)$/, nom);
  // joueurs365.js n'importe pas MSDB (ses trois imports, C-1 § 3).
  const module = fs.readFileSync(path.join(SRC, 'data', 'sources365', 'joueurs365.js'), 'utf8');
  assert.deepEqual([...module.matchAll(/^import .* from '([^']+)';$/gm)].map((x) => x[1]), ['./finsDeMatch.js', './competitions365.js', 'node:crypto']);
  // T-X2 (joueursFrontiere.test.mjs:316) muette sur MSDB ; jamais « 'data/joueurs/ » ni « "joueurs/ ».
  const texte = fs.readFileSync(MSDB, 'utf8');
  assert.doesNotMatch(texte, /['"][./]*(data\/)?joueurs\//);
  assert.equal(texte.includes("'data/joueurs/"), false);
  assert.equal(texte.includes('"joueurs/'), false);
  assert.equal(M.adresseJoueurs365(7), adresse365(7));
  assert.equal(M.adresseJoueurs365(4732616), adresse365(4732616));
  assert.equal(fs.existsSync(ABSENT), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ======================================= Lot E2b-2b (consigne e2b/consignes/C-2-amendement-A.md, 22/12/2026) : part E
// Rouges au départ (MSDB b0453799…) par une ASSERTION : les témoins de R2b-2, R2b-3 et R2b-6. Verts par nature (dits,
// rougis par leurs mutants au temps (c)) : m12 (T57b, T59, T62) et les jumeaux. Copie par structuredClone :
// JSON.parse(JSON.stringify(…)) perdrait une clé de valeur undefined, et le plan serait refusé pour une autre faute.
const clone2b = (v) => structuredClone(v);
const absent2b = () => ({ etat: 'absent', texte: null, sha1: null });

/** m12 : l'écrivain appelé sous try/catch ; une levée (celle du faux, garde ôtée) devient une assertion rouge. */
function refusSousTry2b(entree, motif) {
  const base = fausseBase();
  let b = null;
  let erreur = null;
  try {
    b = M.ecrireJoueurs365([entree], { database: base, maintenant: LE });
  } catch (x) {
    erreur = x;
  }
  assert.equal(erreur, null, `l’écrivain a levé : ${erreur?.message}`);
  assert.equal(b?.refus?.length, 1, JSON.stringify(b));
  assert.equal(b.refus[0].motif, motif, JSON.stringify(b.refus[0]));
  assert.equal(b.refus[0].marque, false);
  assert.deepEqual([b.ecrits, b.retenus, b.marques, b.lignes, b.membres], [0, 0, 0, 0, 0]);
  assert.deepEqual(execs(base), [], 'aucun BEGIN');
  return b.refus[0];
}

test('T59. témoin (2b) : R2b-2 (I2) — une ligne players au name null, ôté, vide ou 5 → plan-illisible, avant tout BEGIN', () => {
  const { plan, rangee } = planDe();
  assert.equal(M.fauteDuPlanJoueurs365(clone2b(plan), 1), null, 'le plan réel, copié, est accepté');
  assert.ok(plan.lignesPlayers.length > 0);
  const cas = [
    ['null', (l) => { l.name = null; }],
    ['ôté', (l) => { delete l.name; }],
    ['vide', (l) => { l.name = ''; }],
    ['5', (l) => { l.name = 5; }]
  ];
  for (const [nom, retoucher] of cas) {
    const p = clone2b(plan);
    retoucher(p.lignesPlayers[0]);
    const faute = M.fauteDuPlanJoueurs365(p, 1);
    assert.notEqual(faute, null, `name ${nom} : plan accepté`);
    assert.match(String(faute), /name/, nom);
    const r = refusAvantBegin(entreeDe(p, rangee), 'plan-illisible');
    assert.match(r.detail, /name/, nom);
  }
});

test('T59. jumeau (2b) : R2b-2 — name remis, ou fait d’espaces (amendement A § 9, n° 3 : accepté, comme par le CHECK de players) : plan accepté', () => {
  const { plan } = planDe();
  const p = clone2b(plan);
  assert.equal(typeof p.lignesPlayers[0].name, 'string');
  assert.notEqual(p.lignesPlayers[0].name, '');
  assert.equal(M.fauteDuPlanJoueurs365(p, 1), null);
  p.lignesPlayers[0].name = '   ';
  assert.equal(M.fauteDuPlanJoueurs365(p, 1), null);
});

test('T59. témoin (2b) : R2b-3 (m5) — plan « vide » ou « refus » au déroulé, puis à la composition « ecrit » (textes du plan réel) → plan-illisible, avant tout BEGIN', () => {
  const { plan, rangee } = planDe();
  assert.deepEqual([plan.deroule.etat, plan.lineups.etat], ['ecrit', 'ecrit']);
  for (const etat of ['vide', 'refus']) {
    for (const part of ['deroule', 'lineups']) {
      const p = clone2b(plan);
      p.etat = etat;
      p.lignesPlayers = [];
      p.lignesFeuille = [];
      p.deroule = part === 'deroule' ? clone2b(plan.deroule) : absent2b();
      p.lineups = part === 'lineups' ? clone2b(plan.lineups) : absent2b();
      const faute = M.fauteDuPlanJoueurs365(p, 1);
      assert.notEqual(faute, null, `${etat}, ${part} « ecrit » : plan accepté`);
      assert.match(String(faute), new RegExp(part), `${etat}, ${part}`);
      refusAvantBegin(entreeDe(p, rangee), 'plan-illisible');
    }
  }
});

test('T59. jumeau (2b) : R2b-3 — le déroulé du plan réel dans un plan « retenu » sans ligne players : accepté', () => {
  const { plan } = planDe();
  const p = clone2b(plan);
  p.etat = 'retenu';
  p.lignesPlayers = [];
  p.lineups = absent2b();
  assert.equal(p.deroule.etat, 'ecrit');
  assert.equal(M.fauteDuPlanJoueurs365(p, 1), null);
});

test('T63. témoin (2b) : R2b-6 (m6 b) — enTransaction sur une base hors transaction (isTransaction false) → TypeError, aucun appel au faux', () => {
  const { rangee } = planDe();
  const x = [{ source_ref: `365:${rangee.gameId}`, match_key: rangee.matchKey }];
  for (const mode of ['passe', 'niveau2']) {
    const base = fausseBase();
    base.isTransaction = false;
    assert.throws(() => M.retirerJoueurs365(x, { database: base, maintenant: LE, mode, enTransaction: true }), TypeError);
    assert.deepEqual(base.appels, [], `${mode} : aucun appel au faux`);
  }
});

test('T63. jumeau (2b) : R2b-6 — isTransaction true, ou absent (un faux d’avant) : la garde passe, le faux lève sur le SAVEPOINT ; sans enTransaction : sur le BEGIN', () => {
  const { rangee } = planDe();
  const x = [{ source_ref: `365:${rangee.gameId}`, match_key: rangee.matchKey }];
  const tenue = fausseBase();
  tenue.isTransaction = true;
  assert.throws(() => M.retirerJoueurs365(x, { database: tenue, maintenant: LE, mode: 'niveau2', enTransaction: true }), /SAVEPOINT retrait_joueurs365/);
  assert.throws(() => M.retirerJoueurs365(x, { database: fausseBase(), maintenant: LE, mode: 'niveau2', enTransaction: true }), /SAVEPOINT retrait_joueurs365/);
  const hors = fausseBase();
  hors.isTransaction = false;
  assert.throws(() => M.retirerJoueurs365(x, { database: hors, maintenant: LE, mode: 'passe' }), /BEGIN IMMEDIATE/);
});

test('T57b. témoin (2b) : m12 — match_key vide, marqueAvant 5, rangee null → entree-mal-formee, appel sous try/catch, rien demandé à la base (vert par nature)', () => {
  const { plan, rangee } = planDe();
  for (const [plus, mot] of [[{ match_key: '' }, /match_key/], [{ marqueAvant: 5 }, /marqueAvant/], [{ rangee: null }, /rangee/]]) {
    const r = refusSousTry2b(entreeDe(plan, rangee, plus), 'entree-mal-formee');
    assert.match(r.detail, mot, JSON.stringify(plus));
  }
});

test('T59. témoin (2b) : m12 — fauteDuPlanJoueurs365(p, 1, mk), une faute par garde (l. 3949, 3950, 3958, 3965, 3966, 3973), une regex chacune (vert par nature)', () => {
  const { plan, rangee } = planDe();
  const mk = rangee.matchKey;
  assert.equal(M.fauteDuPlanJoueurs365(clone2b(plan), 1, mk), null, 'le plan réel, copié, est accepté');
  const cas = [
    ['l. 3949', /^lignes players dans un plan «\sretenu\s»$/, (p) => { p.etat = 'retenu'; }],
    ['l. 3950', /^membres dans un plan «\svide\s»$/, (p) => { p.etat = 'vide'; p.lignesPlayers = []; p.deroule = absent2b(); p.lineups = absent2b(); }],
    ['l. 3958', /^side «\sgauche\s»$/, (p) => { p.lignesPlayers[0].side = 'gauche'; }],
    ['l. 3965', /^clé «\sstatut\s» manquante à un membre$/, (p) => { delete p.lignesFeuille[0].statut; }],
    ['l. 3966', new RegExp(`^membre de «\\sautre\\s» dans le plan de «\\s${mk}\\s»$`), (p) => { p.lignesFeuille[0].match_key = 'autre'; }],
    ['l. 3973, texte', /^deroule «\sgarde\s» avec un texte ou un sha1$/, (p) => { p.deroule = { etat: 'garde', texte: 'x', sha1: null }; }],
    ['l. 3973, sha1', /^lineups «\sabsent\s» avec un texte ou un sha1$/, (p) => { p.lineups = { etat: 'absent', texte: null, sha1: sha1('x') }; }]
  ];
  for (const [ou, motif, retoucher] of cas) {
    const p = clone2b(plan);
    retoucher(p);
    assert.match(String(M.fauteDuPlanJoueurs365(p, 1, mk)), motif, ou);
  }
});

test('T62. témoin (2b) : m12 — purge à `maintenant` hors forme → TypeError, aucun appel au faux (vert par nature)', () => {
  for (const maintenant of ['2026-12-22T10:00:00Z', '2026-12-22', 'x', null, undefined]) {
    const base = fausseBase();
    assert.throws(() => M.purgerExtraitsJoueurs365({ garder: [], maintenant }, { database: base }), TypeError);
    assert.deepEqual(base.appels, [], String(maintenant));
  }
});
