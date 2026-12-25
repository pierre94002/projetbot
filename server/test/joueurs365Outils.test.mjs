/**
 * joueurs365Outils.test.mjs — lot E2b-2 (22/12/2026 ; consigne e2b/consignes/C-2-E2b-2.md T65, R60, § 6.5) : l'outil du
 * niveau 2, scripts/sources365/retirer-joueurs-365.mjs, SUR DES BASES SQLITE NEUVES (ouvertures par défaut de l'outil :
 * lecture seule à blanc, écriture pour de vrai). Essai d'INTÉGRATION : écrit par l'agent du lot E2b-2 SANS être lancé ;
 * lancé par l'orchestrateur SEUL, depuis le dossier du code de la piste p-365 :
 *   NODE_OPTIONS=--import=file:///C:/Users/PC/CoteMaster/bac-a-sable/pistes/p-365/essais-tmp/cal/garde-paris.mjs node --test server/test/joueurs365Outils.test.mjs
 * Bases dans <piste>\essais-tmp\e2b1\base-outils-<horodatage à la ms>\, effacées à la fin (chemin vérifié) ; l'essai refuse de
 * démarrer ailleurs. Injectés : la vraie base (un chemin du dossier, jamais créé), la racine du bac (essais-tmp\e2b1), la
 * racine CôteMaster (le dossier : l'export y va), la sonde des ports (fermés), l'horloge. Aucun réseau.
 * « Trio égal » : le .db et le -wal à l'octet (sha1) ; le -shm, index de mémoire partagée que tout lecteur retouche, n'est
 * pas comparé (écart dit au rapport du lot). Mutants : essais-tmp/e2b1/mutants-e2b2-outils.json.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
const ESSAIS = path.join(path.dirname(CODE), 'essais-tmp', 'e2b1');
const HORODATAGE = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
// Lot E2b-2b (R2b-11) : le préfixe « base-outils- » ; jamais le dossier de joueurs365Magasin (« base-magasin- »).
const DOSSIER = path.join(ESSAIS, `base-outils-${HORODATAGE}`);
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const reelSousLeBac = (() => {
  try {
    return sousLeBac(fs.realpathSync.native(ESSAIS));
  } catch {
    return false;
  }
})();
const dossierAccepte = () => sousLeBac(DOSSIER) && reelSousLeBac && path.resolve(path.dirname(DOSSIER)).toLowerCase() === path.resolve(ESSAIS).toLowerCase()
  && /^base-outils-\d{17}$/.test(path.basename(DOSSIER)) && !/onedrive/i.test(DOSSIER);
if (!dossierAccepte()) throw new Error(`joueurs365Outils refuse de démarrer : ${DOSSIER} n'est pas un dossier base-outils-<horodatage> d'essais-tmp\\e2b1 sous ${BAC}`);
globalThis.fetch = async () => {
  throw new Error('joueurs365Outils.test : aucun réseau');
};
const JAMAIS = path.join(DOSSIER, 'jamais-ouverte.db');
process.env.MATCH_STATS_DB = JAMAIS;

const M = await import('../src/data/db/matchStatsDb.js');
const J = await import('../src/data/sources365/joueurs365.js');
const { finDeMatch365 } = await import('../src/data/sources365/finsDeMatch.js');
const OUTIL = await import('../scripts/sources365/retirer-joueurs-365.mjs');

const FEUILLES = path.join(CODE, 'server', 'data', 'fixtures', '365');
const LE = '2026-12-22T10:00:00.000Z';
const LUE = '2026-12-22T09:00:00.000Z';
const PLUS_TARD = '2026-12-22T12:00:00.000Z';
const VRAIE = path.join(DOSSIER, 'vraie', 'match-stats.db');
const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');
const sha1Fichier = (p) => (fs.existsSync(p) ? crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex') : null);
const REP = JSON.parse(fs.readFileSync(path.join(FEUILLES, 'feuille-4732616.json'), 'utf8'));
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
const lignesDuCamp = (rep, side) => camp(rep, side).lineups.members.filter((lm) => lm.statusText !== 'Management')
  .map((lm) => ({ player_id: `fotmob-9${lm.id}`, name: fiche(rep, lm.id)?.name ?? null, shirt_number: fiche(rep, lm.id)?.jerseyNumber ?? null, date: '2026-11-01' }));

const ouvertes = [];
let numero = 0;
function nouvelleBase(nom) {
  const file = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-${nom}.db`);
  assert.ok(path.resolve(file).toLowerCase().startsWith(`${path.resolve(DOSSIER).toLowerCase()}${path.sep}`), file);
  const database = M.openDb({ file });
  ouvertes.push(file);
  return { db: database, file };
}
before(() => {
  assert.ok(dossierAccepte(), DOSSIER);
  fs.mkdirSync(DOSSIER, { recursive: true });
});
after(() => {
  for (const f of ouvertes) M.closeDb(f);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
  assert.equal(fs.existsSync(VRAIE), false, 'la « vraie base » injectée jamais créée');
  assert.ok(dossierAccepte(), DOSSIER);
  fs.rmSync(DOSSIER, { recursive: true, force: true });
});

/** La rangée 365 de la feuille réelle (comme joueurs365Magasin.test.mjs), puis son plan écrit par l'écrivain. */
function poserEtEcrire(db) {
  const g = REP.game;
  const fin = finDeMatch365(g);
  const date = String(g.startTime).slice(0, 10);
  const match_key = M.cleParLesNoms365(date, g.homeCompetitor.name, g.awayCompetitor.name);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league: 'Serie A', home_name: g.homeCompetitor.name, away_name: g.awayCompetitor.name,
    home_id: `fotmob-8${g.homeCompetitor.id}`, away_id: `fotmob-8${g.awayCompetitor.id}`, fotmob_id: null,
    home_goals: fin.scoreFinal.home, away_goals: fin.scoreFinal.away, updated_at: '2026-12-04T10:00:00.000Z', events: null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T19:30:00.000Z`, leagueKey: 'ITA|Serie A', round: '14', reason: fin.reason ?? null, noSheet: true, controle: 'espn', source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${g.id}`], source_ref: `365:${g.id}`, controle: 'espn'
  };
  assert.equal(M.ecrireRangees365([{ verdict: 'espn', rangee }], { database: db }).refus.length, 0);
  const vue = { matchKey: match_key, gameId: g.id, league: 'Serie A', date, score: { home: fin.scoreFinal.home, away: fin.scoreFinal.away }, reason: fin.reason ?? null, controle: 'espn', events: null, lineups: null };
  const plan = J.traduireFeuille365(J.extraireFeuille365(REP).extrait, { rangee: vue, effectifs: { home: lignesDuCamp(REP, 'home'), away: lignesDuCamp(REP, 'away') }, corrections: J.lireCorrections([], new Map()), fusions: new Map(), nomsFotmob: new Map(), le: LE, revision: 1 });
  assert.equal(plan.etat, 'ecrit');
  const b = M.ecrireJoueurs365([{ source_ref: `365:${g.id}`, match_key, gameId: g.id, revision: 1, lueLe: LUE, plan, rangee: vue, marqueAvant: null, relance: false }], { database: db, maintenant: LE });
  assert.equal(b.ecrits, 1, JSON.stringify(b.refus));
  M.rangerExtraitJoueurs365({ source_ref: `365:${g.id}`, match_key, gameId: g.id, revision: 1, lueLe: LUE, texte: '{"e":1}', sha1: sha1('{"e":1}') }, { database: db });
  return { match_key, source_ref: `365:${g.id}`, lignes: b.lignes };
}
/** Une rangée FotMob et son joueur (upsertMatches) : rien de l'outil ne la touche. */
function poserFotmob(db) {
  M.upsertMatches([{
    date: '2026-12-02', league: 'Serie B', homeName: 'Vicenza', awayName: 'Padova', homeId: 'fotmob-9877', awayId: 'fotmob-9881', fotmobId: '4800001', homeGoals: 2, awayGoals: 1,
    meta: { rev: 6, kickoff: '2026-12-02T19:30:00.000Z', reason: null, leagueKey: 'ITA|Serie B', round: '15' },
    events: [{ type: 'goal', minute: 12, side: 'home' }], sources: ['https://www.fotmob.com/match/4800001'],
    players: { home: [{ name: 'Joueur Domicile', playerId: 101 }], away: [] }
  }], { database: db });
  return db.prepare("SELECT match_key FROM matches WHERE fotmob_id = '4800001'").get().match_key;
}
const tout = (db, sql, ...p) => db.prepare(sql).all(...p).map((x) => ({ ...x }));
const lignesFotmob = (db, mk) => sha1(JSON.stringify([tout(db, 'SELECT * FROM players WHERE match_key = ? ORDER BY side, player_key', mk), tout(db, 'SELECT * FROM matches WHERE match_key = ?', mk)]));
const etatDe = (db) => sha1(JSON.stringify([tout(db, 'SELECT * FROM matches ORDER BY match_key'), tout(db, 'SELECT * FROM players ORDER BY match_key, side, player_key'),
  tout(db, 'SELECT * FROM feuilles_joueurs365 ORDER BY match_key, side, membre_id'), tout(db, 'SELECT * FROM extraits_joueurs365 ORDER BY match_key')]));
let exports = 0;
async function lancer(argv, plus = {}) {
  const journal = [];
  const r = await OUTIL.executerRetraitJoueurs365({
    argv, enService: false, rattrapageEnService: false, vraieBase: VRAIE, racineBac: ESSAIS, racineCoteMaster: DOSSIER,
    sonder: async () => 'ferme', maintenant: () => PLUS_TARD, journal: (l) => journal.push(l), ...plus
  });
  return { ...r, journal };
}
const nouvelExport = () => path.join(DOSSIER, 'exports', `retrait-${++exports}.json`);

test('T65. témoin : à blanc, le .db et le -wal à l’octet, code 0 ; constante vraie à blanc : avertissement, code 0', async () => {
  const { db, file } = nouvelleBase('t65-blanc');
  poserEtEcrire(db);
  const avant = [sha1Fichier(file), sha1Fichier(`${file}-wal`)];
  const r = await lancer(['--base', file]);
  assert.equal(r.code, 0, r.journal.join('\n'));
  assert.equal(r.refus, null);
  assert.equal(r.plan.rangees.length, 1);
  assert.ok(r.plan.lignesEcrites > 0);
  assert.deepEqual([sha1Fichier(file), sha1Fichier(`${file}-wal`)], avant);
  assert.equal(fs.existsSync(path.join(DOSSIER, 'exports')), false, 'rien exporté à blanc');
  const v = await lancer(['--base', file], { enService: true });
  assert.equal(v.code, 0, v.journal.join('\n'));
  assert.ok(v.journal.some((l) => /Attention/.test(l) && /JOUEURS_365_EN_SERVICE/.test(l)), v.journal.join('\n'));
  assert.deepEqual([sha1Fichier(file), sha1Fichier(`${file}-wal`)], avant);
});

test('T65. témoin : pour de vrai : 0 ligne_ecrite 1, 0 marque, lignes FotMob égales, ligne changée gardée et dite ; l’export d’abord', async () => {
  const { db, file } = nouvelleBase('t65-vrai');
  const r365 = poserEtEcrire(db);
  const fm = poserFotmob(db);
  const fotmobAvant = lignesFotmob(db, fm);
  const cible = tout(db, 'SELECT side, player_key FROM players WHERE match_key = ? AND goals IS NOT NULL ORDER BY side, player_key LIMIT 1', r365.match_key)[0];
  db.prepare('UPDATE players SET goals = goals + 1 WHERE match_key = ? AND side = ? AND player_key = ?').run(r365.match_key, cible.side, cible.player_key);
  const exp = nouvelExport();
  const r = await lancer(['--base', file, '--export', exp, '--pour-de-vrai']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  assert.equal(r.bilan.retires, 1);
  assert.equal(r.bilan.gardees, 1);
  assert.equal(r.bilan.retirees, r365.lignes - 1);
  assert.ok(r.journal.some((l) => /^Gardées \(changées ailleurs\) : /.test(l)), r.journal.join('\n'));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feuilles_joueurs365 WHERE ligne_ecrite = 1').get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM matches WHERE json_extract(meta, '$.joueurs365') IS NOT NULL").get().n, 0);
  assert.equal(lignesFotmob(db, fm), fotmobAvant);
  assert.deepEqual(tout(db, 'SELECT side, player_key FROM players WHERE match_key = ?', r365.match_key), [cible]);
  const ex = JSON.parse(fs.readFileSync(exp, 'utf8'));
  const { sha1: s, ...corps } = ex;
  assert.equal(s, sha1(JSON.stringify(corps)));
  assert.equal(ex.rangees.length, 1);
  assert.equal(ex.rangees[0].lignes.length, r365.lignes);
  assert.equal(ex.rangees[0].lignes.filter((l) => !l.egale).length, 1);
});

test('T65. témoin : --tables-e2b : membres et extraits vidés', async () => {
  const { db, file } = nouvelleBase('t65-tables');
  poserEtEcrire(db);
  const r = await lancer(['--base', file, '--export', nouvelExport(), '--pour-de-vrai', '--tables-e2b']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  assert.deepEqual([db.prepare('SELECT COUNT(*) AS n FROM feuilles_joueurs365').get().n, db.prepare('SELECT COUNT(*) AS n FROM extraits_joueurs365').get().n], [0, 0]);
});

test('T65. jumeau : une rangée hors porte avec du contenu d’E2b et --tables-e2b : code 2, rien écrit ; une erreur forcée : ROLLBACK, code 1', async () => {
  const { db, file } = nouvelleBase('t65-hors');
  const r365 = poserEtEcrire(db);
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(r365.source_ref);
  const avant = etatDe(db);
  const exp = nouvelExport();
  const r = await lancer(['--base', file, '--export', exp, '--pour-de-vrai', '--tables-e2b']);
  assert.deepEqual([r.code, r.refus], [2, 'retrait-joueurs:hors-porte'], r.journal.join('\n'));
  assert.equal(etatDe(db), avant);
  assert.equal(fs.existsSync(exp), false);

  const b = nouvelleBase('t65-erreur');
  poserEtEcrire(b.db);
  const avant2 = etatDe(b.db);
  const e = await lancer(['--base', b.file, '--export', nouvelExport(), '--pour-de-vrai'], { retoucher: () => { throw new Error('erreur forcée T65'); } });
  assert.deepEqual([e.code, e.refus], [1, 'retrait-joueurs:erreur'], e.journal.join('\n'));
  assert.ok(e.journal.some((l) => /ROLLBACK/.test(l) && /erreur forcée T65/.test(l)), e.journal.join('\n'));
  assert.equal(etatDe(b.db), avant2);
});

// ======================================= Lot E2b-2b (consigne e2b/consignes/C-2-amendement-A.md, 22/12/2026) : part O
// Écrits au temps (a), JAMAIS lancés par l'agent (ils ouvrent des bases : l'orchestrateur, temps (b) et (d)). Rouges au
// départ (outil 6d188dc2…, O 567f1fbc…) par une ASSERTION, attendus : les témoins (2b) de R2b-8 (deux), R2b-9 (deux) et
// R2b-11. Verts par nature (dits, rougis par leurs mutants « if (false) » et 'wx' → 'w') : les trois cas d'I4 en O ; le
// jumeau d'I4 (vraie base = base de l'essai, trio recopié) et celui de R2b-11, verts.
const marques2b = (db) => db.prepare("SELECT COUNT(*) AS n FROM matches WHERE json_extract(meta, '$.joueurs365') IS NOT NULL").get().n;
const ecritesUn2b = (db) => db.prepare('SELECT COUNT(*) AS n FROM feuilles_joueurs365 WHERE ligne_ecrite = 1').get().n;
/** L'export relu, son sha1 vérifié (le corps sans `sha1`, comme T65 l. 165-167). */
function lireExport2b(exp) {
  const ex = JSON.parse(fs.readFileSync(exp, 'utf8'));
  const { sha1: s, ...corps } = ex;
  assert.equal(s, sha1(JSON.stringify(corps)), 'le sha1 de l’export');
  return ex;
}
/** La ligne du refus (REFUS) ou de l'échec (ÉCHEC) de ce motif. */
const ligneDe2b = (r, refus) => r.journal.find((l) => l.startsWith(`REFUS ${refus}`) || l.startsWith(`ÉCHEC ${refus}`)) ?? '';
/** Un export déjà là au chemin donné à l'outil (I4, R2b-9) : écrit par l'essai, avant le lancement. */
async function exportDejaLa2b(nom) {
  const { db, file } = nouvelleBase(nom);
  poserEtEcrire(db);
  const exp = nouvelExport();
  fs.mkdirSync(path.dirname(exp), { recursive: true });
  fs.writeFileSync(exp, 'un export d’un lancement d’avant\n');
  const avantExport = sha1Fichier(exp);
  const avant = etatDe(db);
  const r = await lancer(['--base', file, '--export', exp, '--pour-de-vrai']);
  return { db, exp, avantExport, avant, r };
}
/** La base changée APRÈS la lecture du plan, AVANT le verrou : un membre écrit oublié (lignesEcrites du plan autre). */
function changerAvantLeVerrou2b(db, matchKey, vu) {
  return async (chemin) => {
    const { ouvrirEcritureParDefaut } = await import('../scripts/classements365-remise.mjs');
    const m = db.prepare('SELECT side, membre_id FROM feuilles_joueurs365 WHERE match_key = ? AND ligne_ecrite = 1 ORDER BY side, ord, membre_id LIMIT 1').get(matchKey);
    db.prepare('UPDATE feuilles_joueurs365 SET ligne_ecrite = 0, empreinte = NULL WHERE match_key = ? AND side = ? AND membre_id = ?').run(matchKey, m.side, m.membre_id);
    vu.etat = etatDe(db);
    return ouvrirEcritureParDefaut(chemin);
  };
}
const reposerUneMarque2b = (mk) => (w) => w.prepare("UPDATE matches SET meta = json_set(meta, '$.joueurs365', json('{\"etat\":\"vide\"}')) WHERE match_key = ?").run(mk);
const remettreLigneEcrite2b = (mk) => (w) => w.prepare("UPDATE feuilles_joueurs365 SET ligne_ecrite = 1, empreinte = 'retouche-2b' WHERE match_key = ? AND player_id IS NOT NULL").run(mk);

// ------------------------------------------------------------------------------------------------- R2b-8 (m7) : l'export
test('T65. témoin (2b) : R2b-8 (m7) — pour de vrai : l’export porte l’updated_at de chaque rangée, celui d’avant le retrait', async () => {
  const { db, file } = nouvelleBase('t65-2b-updated');
  const r365 = poserEtEcrire(db);
  const avant = db.prepare('SELECT updated_at FROM matches WHERE match_key = ?').get(r365.match_key).updated_at;
  assert.equal(avant, LE);
  const exp = nouvelExport();
  const r = await lancer(['--base', file, '--export', exp, '--pour-de-vrai']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  assert.equal(db.prepare('SELECT updated_at FROM matches WHERE match_key = ?').get(r365.match_key).updated_at, PLUS_TARD, 'le retrait l’a avancé');
  const ex = lireExport2b(exp);
  assert.equal(ex.rangees.length, 1);
  assert.equal(ex.rangees[0].updated_at, avant, 'updated_at de la rangée, dans l’export');
});

test('T65. témoin (2b) : R2b-8 (m7) — --tables-e2b : l’export porte le texte de chaque extrait', async () => {
  const { db, file } = nouvelleBase('t65-2b-extrait');
  poserEtEcrire(db);
  const exp = nouvelExport();
  const r = await lancer(['--base', file, '--export', exp, '--pour-de-vrai', '--tables-e2b']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  const ex = lireExport2b(exp);
  assert.equal(ex.tables.extraits.length, 1);
  assert.equal(ex.tables.extraits[0].sha1, sha1('{"e":1}'));
  assert.equal(ex.tables.extraits[0].extrait, '{"e":1}', 'le texte de l’extrait, dans l’export');
});

// ------------------------------------------------------------------------------------------ R2b-9 (m8) : après l'export
test('T65. témoin (2b) : R2b-9 (m8) — l’export déjà là : code 2, export-impossible qui dit « existe déjà ; aucun retrait fait ; un autre --export », le fichier à l’octet, rien écrit', async () => {
  const { db, exp, avantExport, avant, r } = await exportDejaLa2b('t65-2b-eexist');
  assert.deepEqual([r.code, r.refus], [2, 'retrait-joueurs:export-impossible'], r.journal.join('\n'));
  const l = ligneDe2b(r, 'retrait-joueurs:export-impossible');
  assert.match(l, /existe déjà/, l);
  assert.match(l, /aucun retrait fait/, l);
  assert.match(l, /un autre --export/, l);
  assert.equal(sha1Fichier(exp), avantExport);
  assert.equal(etatDe(db), avant);
});

test('T65. témoin (2b) : R2b-9 (m8) — après l’export, base-changee (l. 320), controle-rouge (l. 331) et erreur (l. 352) nomment l’export, qui reste tel qu’écrit, et disent qu’aucun retrait n’est fait', async () => {
  const vu = {};
  for (const [cas, plus, attendu] of [
    ['base-changee', (db, mk) => ({ ouvrirEcriture: changerAvantLeVerrou2b(db, mk, vu) }), [2, 'retrait-joueurs:base-changee']],
    ['controle-rouge', (db, mk) => ({ retoucher: reposerUneMarque2b(mk) }), [1, 'retrait-joueurs:controle-rouge']],
    ['erreur', () => ({ retoucher: () => { throw new Error('erreur forcée (2b)'); } }), [1, 'retrait-joueurs:erreur']]
  ]) {
    const { db, file } = nouvelleBase(`t65-2b-apres-${cas}`);
    const r365 = poserEtEcrire(db);
    const exp = nouvelExport();
    const r = await lancer(['--base', file, '--export', exp, '--pour-de-vrai'], plus(db, r365.match_key));
    assert.deepEqual([r.code, r.refus], attendu, `${cas} : ${r.journal.join('\n')}`);
    assert.ok(fs.existsSync(exp), `${cas} : l’export reste`);
    lireExport2b(exp);
    const l = ligneDe2b(r, attendu[1]);
    assert.ok(l.includes(path.resolve(exp)), `${cas} : la ligne ne nomme pas l’export : ${l}`);
    assert.match(l, /aucun retrait/, `${cas} : ${l}`);
    assert.equal(marques2b(db), 1, `${cas} : la marque reste (rien de retiré)`);
  }
});

// --------------------------------------------------------------------------------------- I4 (O) : les gardes, sur une base
test('T65. témoin (2b) : I4 — l’export déjà là (l. 154, 296) : code 2, export-impossible, le fichier à l’octet, rien écrit, la marque reste (vert par nature)', async () => {
  const { db, exp, avantExport, avant, r } = await exportDejaLa2b('t65-2b-deja-la');
  assert.deepEqual([r.code, r.refus], [2, 'retrait-joueurs:export-impossible'], r.journal.join('\n'));
  assert.equal(sha1Fichier(exp), avantExport);
  assert.equal(etatDe(db), avant);
  assert.equal(marques2b(db), 1);
  assert.ok(ecritesUn2b(db) > 0);
});

test('T65. témoin (2b) : I4 — la base changée entre le plan et le verrou (ouvrirEcriture injecté, l. 318) : code 2, base-changee, rien écrit par l’outil (vert par nature)', async () => {
  const { db, file } = nouvelleBase('t65-2b-changee');
  const r365 = poserEtEcrire(db);
  const vu = { etat: null };
  const r = await lancer(['--base', file, '--export', nouvelExport(), '--pour-de-vrai'], { ouvrirEcriture: changerAvantLeVerrou2b(db, r365.match_key, vu) });
  assert.deepEqual([r.code, r.refus], [2, 'retrait-joueurs:base-changee'], r.journal.join('\n'));
  assert.notEqual(vu.etat, null, 'la base changée par l’ouverture injectée');
  assert.equal(etatDe(db), vu.etat, 'rien écrit par l’outil après le changement');
  assert.equal(marques2b(db), 1);
});

test('T65. témoin (2b) : I4 — retoucher qui repose une marque, puis qui remet un ligne_ecrite 1 (l. 329) : code 1, controle-rouge, ROLLBACK, tables égales (vert par nature)', async () => {
  for (const [cas, retoucher] of [['marque', reposerUneMarque2b], ['ligne_ecrite', remettreLigneEcrite2b]]) {
    const { db, file } = nouvelleBase(`t65-2b-retouche-${cas}`);
    const r365 = poserEtEcrire(db);
    const avant = etatDe(db);
    const r = await lancer(['--base', file, '--export', nouvelExport(), '--pour-de-vrai'], { retoucher: retoucher(r365.match_key) });
    assert.deepEqual([r.code, r.refus], [1, 'retrait-joueurs:controle-rouge'], `${cas} : ${r.journal.join('\n')}`);
    assert.ok(r.journal.some((l) => l.startsWith('ÉCHEC retrait-joueurs:controle-rouge') && /ROLLBACK/.test(l)), `${cas} : ${r.journal.join('\n')}`);
    assert.equal(etatDe(db), avant, cas);
  }
});

test('T65. jumeau (2b) : I4 — la vraie base = la base de l’essai, son trio recopié juste avant : les contrôles de la copie passent, retrait fait (code 0)', async () => {
  const { db, file } = nouvelleBase('t65-2b-vraie');
  poserEtEcrire(db);
  const trio = path.join(DOSSIER, 'copie-trio-2b');
  fs.mkdirSync(trio, { recursive: true });
  for (const s of ['', '-wal', '-shm']) if (fs.existsSync(`${file}${s}`)) fs.copyFileSync(`${file}${s}`, path.join(trio, `${path.basename(file)}${s}`));
  const r = await lancer(['--base', file, '--copie', trio, '--export', nouvelExport(), '--pour-de-vrai'], { vraieBase: file });
  assert.equal(r.code, 0, r.journal.join('\n'));
  assert.ok(r.journal.some((l) => /^Base : la vraie base de l'appli/.test(l)), r.journal.join('\n'));
  assert.ok(r.journal.some((l) => /^Copie : identique à la base, octet pour octet/.test(l)), r.journal.join('\n'));
  assert.equal(r.bilan.retires, 1);
  assert.deepEqual([marques2b(db), ecritesUn2b(db)], [0, 0]);
});

// ------------------------------------------------------------------------- R2b-11 (m13) : le dossier des bases de l'essai
// Sans essai d'E2b-2 dont il prendrait le chemin (sans mutant : l'essai est sa cible, vu en (d)) : nommé « R2b-11. ».
const TEXTE_DE_L_ESSAI_2B = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
/** La regex du nom du dossier, lue dans dossierAccepte (une fois exactement). */
function regexDuDossier2b(texte) {
  const vus = [...texte.matchAll(/&& \/(\^base-[^/\n]*\$)\/\.test\(path\.basename\(DOSSIER\)\)/g)];
  assert.equal(vus.length, 1, 'la regex du dossier, une fois, dans dossierAccepte');
  return new RegExp(vus[0][1]);
}
test('R2b-11. témoin (2b) : m13 — les bases de cet essai dans un dossier base-outils-<17 chiffres> d’essais-tmp\\e2b1 (le préfixe)', () => {
  assert.match(path.basename(DOSSIER), /^base-outils-\d{17}$/);
});

test('R2b-11. jumeau (2b) : m13 — la regex du dossier (dossierAccepte) accepte le nom de cet essai, refuse celui de joueurs365Magasin (base-magasin-<17 chiffres>)', () => {
  const re = regexDuDossier2b(TEXTE_DE_L_ESSAI_2B);
  assert.equal(re.test(path.basename(DOSSIER)), true, String(re));
  assert.equal(re.test(`base-magasin-${HORODATAGE}`), false, String(re));
});

// ======================================= Lot E2b-2c (consigne e2b/consignes/C-2-amendement-B.md, 24/12/2026) : part O
// Écrits au temps (a), JAMAIS lancés par l'agent (ils ouvrent des bases : l'orchestrateur, temps (b) et (d)). Rouge au
// départ (outil c2395154…, O ab878e83…) par une ASSERTION, attendu : le témoin (2c) de R2c-2, seul. Verts par nature
// (dits, rougis par leurs mutants) : n° 3 e (la sonde d'après le COMMIT, l. 348-353) et n° 9 (events et lineups dans
// l'export, l. 91, 104-105) ; jumeaux verts. § 1 : tout appel de l'outil ou du magasin est sous try/catch, la levée affirmée
// nulle : un rouge est toujours une ASSERTION. Les numéros de ligne des noms sont ceux de l'outil c2395154.
const levee2c = (erreur) => (erreur === null ? null : String(erreur?.message ?? erreur));
/** Une mise en place qui appelle le magasin, sous try/catch, la levée affirmée nulle ; rend sa valeur. */
function sansLevee2c(quoi, f) {
  let valeur;
  let erreur = null;
  try {
    valeur = f();
  } catch (e) {
    erreur = e;
  }
  assert.equal(levee2c(erreur), null, `${quoi} : une levée au lieu d’un résultat`);
  return valeur;
}
/** Le lancement de l'outil (lancer), sous try/catch, la levée affirmée nulle. */
async function lancerSansLevee2c(quoi, argv, plus = {}) {
  let r = null;
  let erreur = null;
  try {
    r = await lancer(argv, plus);
  } catch (e) {
    erreur = e;
  }
  assert.equal(levee2c(erreur), null, `${quoi} : une levée de l’outil au lieu d’un résultat`);
  return r;
}
/** Une base neuve, la rangée de la feuille réelle et son plan écrits (poserEtEcrire), sous try/catch. */
const baseEcrite2c = (nom) => sansLevee2c(`${nom} : mise en place`, () => {
  const b = nouvelleBase(nom);
  return { ...b, r365: poserEtEcrire(b.db) };
});
/** Une sonde qui compte : les `fermees` premières « ferme », puis `apres(n)` (« repond », ou une levée). */
function sondeComptee2c(fermees, apres) {
  let n = 0;
  return async () => {
    n += 1;
    return n <= fermees ? 'ferme' : apres(n);
  };
}

// ---------------------------------------------------------- R2c-2 (n° 5, m9) : « relancer avec un autre --export » (part O)
test('T65. témoin (2c) : R2c-2 (n° 5, m9) — après l’export, serveur-ouvert (l. 309 : sondes 1 à 4 « ferme », puis « repond »), base-changee (l. 329), controle-rouge (l. 340) et erreur (l. 361) : « un autre --export » partout, « dans la base » aux l. 309 et 329, « ROLLBACK : rien n’est changé » aux l. 340 et 361', async () => {
  const vu = {};
  for (const [cas, plus, attendu, fin] of [
    ['serveur-ouvert', () => ({ sonder: sondeComptee2c(4, () => 'repond') }), [2, 'retrait-joueurs:serveur-ouvert'], /dans la base/],
    ['base-changee', (db, mk) => ({ ouvrirEcriture: changerAvantLeVerrou2b(db, mk, vu) }), [2, 'retrait-joueurs:base-changee'], /dans la base/],
    ['controle-rouge', (db, mk) => ({ retoucher: reposerUneMarque2b(mk) }), [1, 'retrait-joueurs:controle-rouge'], /ROLLBACK : rien n.est changé/],
    ['erreur', () => ({ retoucher: () => { throw new Error('erreur forcée (2c)'); } }), [1, 'retrait-joueurs:erreur'], /ROLLBACK : rien n.est changé/]
  ]) {
    const { db, file, r365 } = baseEcrite2c(`t65-2c-relancer-${cas}`);
    const exp = nouvelExport();
    const r = await lancerSansLevee2c(cas, ['--base', file, '--export', exp, '--pour-de-vrai'], plus(db, r365.match_key));
    assert.deepEqual([r.code, r.refus], attendu, `${cas} : ${r.journal.join('\n')}`);
    const l = ligneDe2b(r, attendu[1]);
    assert.ok(l.includes(path.resolve(exp)), `${cas} : la ligne ne nomme pas l’export : ${l}`);
    assert.match(l, /autre --export/, `${cas} : ${l}`);
    assert.match(l, fin, `${cas} : ${l}`);
    assert.equal(marques2b(db), 1, `${cas} : la marque reste (rien de retiré)`);
  }
});

// ------------------------------------------------------------------- n° 3 e (m7) : la sonde d'après le COMMIT (l. 348-353)
test('T65. témoin (2c) : n° 3 e (m7) — sondes 1 à 8 « ferme », puis « repond » ; sur une autre base, la 9e lève : code 0, retrait fait, « Fait : » porte « Attention : quelque chose répond après le COMMIT » (et « sonde impossible ») (vert par nature)', async () => {
  for (const [cas, apres, raison] of [
    ['repond', () => 'repond', /4000 repond/],
    ['leve', () => { throw new Error('sonde forcée (2c)'); }, /sonde impossible : sonde forcée \(2c\)/]
  ]) {
    const { db, file } = baseEcrite2c(`t65-2c-apres-commit-${cas}`);
    const r = await lancerSansLevee2c(cas, ['--base', file, '--export', nouvelExport(), '--pour-de-vrai'], { sonder: sondeComptee2c(8, apres) });
    assert.equal(r.code, 0, `${cas} : ${r.journal.join('\n')}`);
    assert.equal(r.bilan?.retires, 1, `${cas} : ${r.journal.join('\n')}`);
    assert.deepEqual([marques2b(db), ecritesUn2b(db)], [0, 0], `${cas} : retrait fait`);
    const fait = r.journal.find((l) => l.startsWith('Fait : ')) ?? '';
    assert.match(fait, /Attention : quelque chose répond après le COMMIT/, `${cas} : ${r.journal.join('\n')}`);
    assert.match(fait, raison, `${cas} : ${fait}`);
  }
});

test('T65. jumeau (2c) : n° 3 e — toutes les sondes « ferme » : code 0, « Fait : » sans « Attention »', async () => {
  const { db, file } = baseEcrite2c('t65-2c-apres-commit-ferme');
  const r = await lancerSansLevee2c('jumeau', ['--base', file, '--export', nouvelExport(), '--pour-de-vrai']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  const fait = r.journal.find((l) => l.startsWith('Fait : ')) ?? '';
  assert.match(fait, /^Fait : 1 rangée retirée/, r.journal.join('\n'));
  assert.doesNotMatch(fait, /Attention/, fait);
  assert.deepEqual([marques2b(db), ecritesUn2b(db)], [0, 0]);
});

// ---------------------------------------------------------------- n° 9 (m13) : events et lineups dans l'export (l. 91, 104-105)
const LIRE_TEXTES_2C = "SELECT events, lineups, json_extract(meta, '$.joueurs365') AS joueurs365 FROM matches WHERE match_key = ?";
test('T65. témoin (2c) : n° 9 (m13) — pour de vrai : l’export porte la composition écrite ({ texte, sha1 }) et le déroulé s’il est « ecrit » (sinon null), lus avant le lancement (vert par nature)', async () => {
  const { db, file, r365 } = baseEcrite2c('t65-2c-export-textes');
  const avant = { ...db.prepare(LIRE_TEXTES_2C).get(r365.match_key) };
  const marque = JSON.parse(avant.joueurs365);
  assert.equal(typeof avant.lineups, 'string', 'la composition écrite par poserEtEcrire (mise en place)');
  assert.equal(marque.lineups?.etat, 'ecrit', 'lineups.etat « ecrit » (mise en place)');
  const exp = nouvelExport();
  const r = await lancerSansLevee2c('n° 9', ['--base', file, '--export', exp, '--pour-de-vrai']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  const ex = lireExport2b(exp);
  assert.equal(ex.rangees.length, 1);
  assert.deepEqual(ex.rangees[0].lineups, { texte: avant.lineups, sha1: sha1(avant.lineups) }, 'la composition, dans l’export');
  assert.deepEqual(ex.rangees[0].events, marque.deroule?.etat === 'ecrit' ? { texte: avant.events, sha1: sha1(avant.events) } : null, `le déroulé (« ${marque.deroule?.etat} »), dans l’export`);
});

test('T65. jumeau (2c) : n° 9 — la composition changée par un UPDATE (une autre source) : null dans l’export, composition gardée à l’octet', async () => {
  const { db, file, r365 } = baseEcrite2c('t65-2c-export-lineups-changee');
  const ecrite = db.prepare(LIRE_TEXTES_2C).get(r365.match_key).lineups;
  assert.equal(typeof ecrite, 'string', 'la composition écrite (mise en place)');
  const autre = JSON.stringify(JSON.parse(ecrite), null, 1);
  assert.notEqual(autre, ecrite);
  db.prepare('UPDATE matches SET lineups = ? WHERE match_key = ?').run(autre, r365.match_key);
  const exp = nouvelExport();
  const r = await lancerSansLevee2c('n° 9, jumeau', ['--base', file, '--export', exp, '--pour-de-vrai']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  assert.equal(lireExport2b(exp).rangees[0].lineups, null, 'une composition changée ailleurs : hors de l’export');
  assert.equal(db.prepare(LIRE_TEXTES_2C).get(r365.match_key).lineups, autre, 'la composition changée, gardée à l’octet');
});

// ======================================= Lot E2b-2d (consigne e2b/consignes/C-2-amendement-C.md, 24/12/2026) : part O
// Écrits au temps (a), JAMAIS lancés par l'agent (ils ouvrent des bases : l'orchestrateur, temps (b)). Essais seuls
// (décision 1). Verts par nature sur l'outil d165230f (les numéros de ligne des noms sont les siens), rougis par leurs
// mutants (ESSAIS/mutants-e2b2d-outils.json) par une ASSERTION ; le témoin (2c) n° 9 laissé tel quel. Tout appel de l'outil
// ou du magasin, toute lecture de la base ou de l'export : sous try/catch, la levée affirmée nulle.

// ------------------------------------------------------ n° 6 (m8) : le déroulé dans l'export, sans condition (l. 110-111)
/** Les textes de la rangée (events, lineups, la marque en texte), puis la marque lue ; sous try/catch. */
function textesEtMarque2d(quoi, db, matchKey) {
  const avant = sansLevee2c(`${quoi} : lecture des textes`, () => ({ ...db.prepare(LIRE_TEXTES_2C).get(matchKey) }));
  const marque = sansLevee2c(`${quoi} : lecture de la marque`, () => JSON.parse(avant.joueurs365));
  return { avant, marque };
}
/** La mise en place affirmée (amendement C, n° 6) : le déroulé et la composition écrits, marqués « ecrit ». */
function derouleEcrit2d(quoi, avant, marque) {
  assert.equal(marque?.deroule?.etat, 'ecrit', `${quoi} : marque.deroule.etat « ecrit » (mise en place)`);
  assert.equal(typeof avant.events, 'string', `${quoi} : le déroulé écrit par poserEtEcrire (mise en place)`);
  assert.equal(marque?.lineups?.etat, 'ecrit', `${quoi} : marque.lineups.etat « ecrit » (mise en place)`);
  assert.equal(typeof avant.lineups, 'string', `${quoi} : la composition écrite par poserEtEcrire (mise en place)`);
}

test('T65. témoin (2d) : n° 6 (m8) — pour de vrai : la mise en place affirme le déroulé « ecrit » (marque) et son texte, la composition de même ; l’export porte events et lineups ({ texte, sha1 }), sans condition (vert par nature)', async (t) => {
  const { db, file, r365 } = baseEcrite2c('t65-2d-export-deroule');
  const { avant, marque } = textesEtMarque2d('n° 6', db, r365.match_key);
  t.diagnostic(`n° 6 (m8) : marque.deroule.etat = ${marque?.deroule?.etat} ; typeof events = ${typeof avant.events} ; marque.lineups.etat = ${marque?.lineups?.etat} ; typeof lineups = ${typeof avant.lineups}`);
  derouleEcrit2d('n° 6', avant, marque);
  const exp = nouvelExport();
  const r = await lancerSansLevee2c('n° 6', ['--base', file, '--export', exp, '--pour-de-vrai']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  const ex = sansLevee2c('n° 6 : lecture de l’export', () => lireExport2b(exp));
  assert.equal(ex.rangees.length, 1);
  assert.deepEqual(ex.rangees[0].events, { texte: avant.events, sha1: sha1(avant.events) }, 'le déroulé, dans l’export');
  assert.deepEqual(ex.rangees[0].lineups, { texte: avant.lineups, sha1: sha1(avant.lineups) }, 'la composition, dans l’export');
});

test('T65. jumeau (2d) : n° 6 — le déroulé changé par un UPDATE (une autre source) avant le lancement : events null dans l’export, le déroulé gardé à l’octet ; la composition inchangée, dans l’export', async () => {
  const { db, file, r365 } = baseEcrite2c('t65-2d-export-deroule-change');
  const { avant, marque } = textesEtMarque2d('n° 6, jumeau', db, r365.match_key);
  derouleEcrit2d('n° 6, jumeau', avant, marque);
  const autre = sansLevee2c('n° 6, jumeau : un autre déroulé', () => JSON.stringify(JSON.parse(avant.events), null, 1));
  assert.notEqual(autre, avant.events);
  sansLevee2c('n° 6, jumeau : UPDATE', () => db.prepare('UPDATE matches SET events = ? WHERE match_key = ?').run(autre, r365.match_key));
  const exp = nouvelExport();
  const r = await lancerSansLevee2c('n° 6, jumeau', ['--base', file, '--export', exp, '--pour-de-vrai']);
  assert.equal(r.code, 0, r.journal.join('\n'));
  const ex = sansLevee2c('n° 6, jumeau : lecture de l’export', () => lireExport2b(exp));
  assert.equal(ex.rangees.length, 1);
  assert.equal(ex.rangees[0].events, null, 'un déroulé changé ailleurs : hors de l’export');
  assert.deepEqual(ex.rangees[0].lineups, { texte: avant.lineups, sha1: sha1(avant.lineups) }, 'la composition inchangée, dans l’export');
  assert.equal(sansLevee2c('n° 6, jumeau : relecture', () => db.prepare(LIRE_TEXTES_2C).get(r365.match_key).events), autre, 'le déroulé changé, gardé à l’octet');
  assert.equal(r.bilan?.gardesDeroule, 1, r.journal.join('\n'));
});
