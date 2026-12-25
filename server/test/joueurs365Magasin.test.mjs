/**
 * joueurs365Magasin.test.mjs — lot E2b-2 (22/12/2026 ; consigne e2b/consignes/C-2-E2b-2.md § 4, § 6.5, § 13, § 14) :
 * l'écrivain des joueurs 365Scores, son retrait et ses extraits (matchStatsDb.js, bloc B du lot E2b-2) SUR DES BASES
 * SQLITE NEUVES. Essai d'INTÉGRATION : écrit par l'agent du lot E2b-2 SANS être lancé ; lancé par l'orchestrateur SEUL,
 * depuis le dossier du code de la piste p-365 :
 *   NODE_OPTIONS=--import=file:///C:/Users/PC/CoteMaster/bac-a-sable/pistes/p-365/essais-tmp/cal/garde-paris.mjs node --test server/test/joueurs365Magasin.test.mjs
 * Les bases sont créées dans <piste>\essais-tmp\e2b1\base-magasin-<horodatage à la ms>\ (une par cas), puis effacées (chemin
 * absolu vérifié sous essais-tmp\e2b1). L'essai REFUSE DE DÉMARRER si ce dossier n'est pas sous
 * %USERPROFILE%\CoteMaster\bac-a-sable (modèles : classements365Magasin.test.mjs:61-83, statistiques365Magasin.test.mjs:73-98).
 * Aucune fonction du magasin n'est appelée sans `database` ; MATCH_STATS_DB vise un fichier du dossier, jamais créé.
 * Aucun réseau (`fetch` lève). Rangées : ecrireRangees365 (365), upsertMatches (FotMob, meta.rev 6). Plans :
 * traduireFeuille365 sur la feuille RÉELLE 4732616 (data/fixtures/365), effectif FotMob FABRIQUÉ (C-1 § 2).
 * Essais : T9, T10, T11, T12, T19, T20b, T29, T54 (porte nue), T55, T56, T57, T58, T59, T60, T61, T62, T63 (parts M),
 * T69 (§ 13, les fusions), T101 (§ 14, le plan « sans passes »). Mutants : essais-tmp/e2b1/mutants-e2b2-magasin.json.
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
// L'horodatage à la milliseconde : deux lancements de suite (les mutants) n'ont jamais le même dossier.
const HORODATAGE = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
// Lot E2b-2b (R2b-11) : le préfixe « base-magasin- » ; jamais le dossier de joueurs365Outils (« base-outils- »).
const DOSSIER = path.join(ESSAIS, `base-magasin-${HORODATAGE}`);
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
  && /^base-magasin-\d{17}$/.test(path.basename(DOSSIER)) && !/onedrive/i.test(DOSSIER);
// LE REFUS DE DÉMARRER, avant tout import du magasin : ailleurs, ce pourrait être la vraie base.
if (!dossierAccepte()) throw new Error(`joueurs365Magasin refuse de démarrer : ${DOSSIER} n'est pas un dossier base-magasin-<horodatage> d'essais-tmp\\e2b1 sous ${BAC}`);
globalThis.fetch = async () => {
  throw new Error('joueurs365Magasin.test : aucun réseau');
};
const JAMAIS = path.join(DOSSIER, 'jamais-ouverte.db');
process.env.MATCH_STATS_DB = JAMAIS;

const M = await import('../src/data/db/matchStatsDb.js');
const J = await import('../src/data/sources365/joueurs365.js');
const { finDeMatch365 } = await import('../src/data/sources365/finsDeMatch.js');

const FEUILLES = path.join(CODE, 'server', 'data', 'fixtures', '365');
const LE = '2026-12-22T10:00:00.000Z';
const LUE = '2026-12-22T09:00:00.000Z';
const CORRIGE_LE = '2026-12-22T10:30:00.000Z';
const PLUS_TARD = '2026-12-22T12:00:00.000Z';
const ENCORE_PLUS_TARD = '2026-12-22T13:00:00.000Z';
const CAMPS = ['home', 'away'];
const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');
const copie = (v) => JSON.parse(JSON.stringify(v));

// ------------------------------------------------------------------------------------------- la feuille, en mémoire
const feuille = (gameId) => JSON.parse(fs.readFileSync(path.join(FEUILLES, `feuille-${gameId}.json`), 'utf8'));
const REP = feuille(4732616);
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const membresDuCamp = (rep, side) => camp(rep, side).lineups.members;
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
function compo(rep, id) {
  for (const side of CAMPS) {
    const lm = membresDuCamp(rep, side).find((m) => m.id === id);
    if (lm) return lm;
  }
  return undefined;
}
const campDuMembre = (rep, id) => CAMPS.find((side) => membresDuCamp(rep, side).some((m) => m.id === id)) ?? null;
const stat = (rep, id, type) => (compo(rep, id)?.stats ?? []).find((s) => s.type === type);
const idDe = (membreId) => `fotmob-9${membreId}`;
/** L'effectif FotMob FABRIQUÉ (modèle joueurs365.test.mjs:75-82) : chaque membre sauf l'entraîneur ; `sans` : ids ôtés. */
const lignesDuCamp = (rep, side, sans = []) => membresDuCamp(rep, side).filter((lm) => lm.statusText !== 'Management' && !sans.includes(lm.id))
  .map((lm) => ({ player_id: idDe(lm.id), name: fiche(rep, lm.id)?.name ?? null, shirt_number: fiche(rep, lm.id)?.jerseyNumber ?? null, date: '2026-11-01' }));
const effectifsDe = (rep, sans = []) => ({ home: lignesDuCamp(rep, 'home', sans), away: lignesDuCamp(rep, 'away', sans) });
const estCsc = (e) => e.eventType?.subTypeId === 2 || /own\s*goal/i.test(String(e.eventType?.subTypeName ?? ''));
const premierButeur = (rep) => rep.game.events.find((e) => e.eventType?.id === 1 && !estCsc(e) && compo(rep, e.playerId))?.playerId;
// T101 (modèle joueurs365.test.mjs:1233-1290) : passe d'un titulaire home au but home de la 9e, sa statistique « Assists » à « 0 ».
function poserStat(rep, id, type, name, value) {
  const lm = compo(rep, id);
  if (!Array.isArray(lm.stats)) lm.stats = [];
  const s = lm.stats.find((x) => x.type === type);
  if (s) s.value = value;
  else lm.stats.push({ type, name, value });
}
function baisserStat(rep, id, type) {
  const s = stat(rep, id, type);
  if (!s) return;
  assert.match(String(s.value), /^\d+$/, `statistique ${type} de ${id} : ${s.value}`);
  s.value = String(Number(s.value) - 1);
}
const titulaireDeChamp = (rep, side, sans = []) => membresDuCamp(rep, side).find((lm) => lm.statusText === 'Starting' && lm.position?.id !== 1 && !sans.includes(lm.id))?.id;
function passeurAZero(rep) {
  const b = rep.game.events.find((e) => e.order === 3);
  assert.deepEqual([b.eventType.id, b.gameTime, campDuMembre(rep, b.playerId)], [1, 9, 'home']);
  const id = titulaireDeChamp(rep, 'home', [b.playerId]);
  if (Array.isArray(b.extraPlayers) && b.extraPlayers.length) baisserStat(rep, b.extraPlayers[0], 26);
  b.extraPlayers = [id];
  poserStat(rep, id, 26, 'Assists', '0');
  return id;
}

// ------------------------------------------------------------------------------------------------------- les bases
const ouvertes = [];
let numero = 0;
function nouvelleBase(nom) {
  const file = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-${nom.replace(/[<>:"/\\|?*]/g, '_')}.db`);
  assert.ok(path.resolve(file).toLowerCase().startsWith(`${path.resolve(DOSSIER).toLowerCase()}${path.sep}`), file);
  const database = M.openDb({ file });
  ouvertes.push(file);
  return database;
}
before(() => {
  assert.ok(dossierAccepte(), DOSSIER);
  fs.mkdirSync(DOSSIER, { recursive: true });
});
after(() => {
  for (const f of ouvertes) M.closeDb(f);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
  assert.ok(dossierAccepte(), DOSSIER);
  fs.rmSync(DOSSIER, { recursive: true, force: true });
});

/** La rangée « 365: » de la feuille, écrite par l'écrivain d'E1 (ecrireRangees365) : score et fin de la feuille, ni déroulé ni composition. */
function poser365(db, { rep = REP, verdict = 'espn' } = {}) {
  const g = rep.game;
  const fin = finDeMatch365(g);
  const date = String(g.startTime).slice(0, 10);
  const match_key = M.cleParLesNoms365(date, g.homeCompetitor.name, g.awayCompetitor.name);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league: 'Serie A', home_name: g.homeCompetitor.name, away_name: g.awayCompetitor.name,
    home_id: `fotmob-8${g.homeCompetitor.id}`, away_id: `fotmob-8${g.awayCompetitor.id}`, fotmob_id: null,
    home_goals: fin.scoreFinal.home, away_goals: fin.scoreFinal.away, updated_at: '2026-12-04T10:00:00.000Z', events: null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T19:30:00.000Z`, leagueKey: 'ITA|Serie A', round: '14', reason: fin.reason ?? null, noSheet: true, controle: verdict, source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${g.id}`], source_ref: `365:${g.id}`, controle: verdict
  };
  const b = M.ecrireRangees365([{ verdict, rangee }], { database: db });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${g.id}`, gameId: g.id };
}
/** Une rangée « 365: » sans feuille (T54, T62, T63), comme statistiques365Magasin.test.mjs:86-98. */
function poserRangee(db, { gameId, date = '2026-12-03', home, away, verdict = 'espn', reason = null }) {
  const match_key = M.cleParLesNoms365(date, home, away);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league: 'Serie A', home_name: home, away_name: away, home_id: `fotmob-7${gameId}`, away_id: `fotmob-6${gameId}`,
    fotmob_id: null, home_goals: 1, away_goals: 0, updated_at: '2026-12-04T10:00:00.000Z', events: reason ? [{ type: 'goal', minute: 101, side: 'home' }] : null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T19:30:00.000Z`, leagueKey: 'ITA|Serie A', round: '14', reason, noSheet: true, controle: verdict, source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: verdict
  };
  const b = M.ecrireRangees365([{ verdict, rangee }], { database: db });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${gameId}`, gameId };
}
/** Une rangée FotMob (meta.rev 6) et un joueur, par upsertMatches (statistiques365Magasin.test.mjs:73-83). */
function poserFotmob(db, { date = '2026-12-02', home = 'Vicenza', away = 'Padova', fotmobId = '4800001' } = {}) {
  M.upsertMatches([{
    date, league: 'Serie B', homeName: home, awayName: away, homeId: 'fotmob-9877', awayId: 'fotmob-9881', fotmobId, homeGoals: 2, awayGoals: 1,
    meta: { rev: 6, kickoff: `${date}T19:30:00.000Z`, reason: null, leagueKey: 'ITA|Serie B', round: '15' },
    events: [{ type: 'goal', minute: 12, side: 'home' }], sources: [`https://www.fotmob.com/match/${fotmobId}`],
    players: { home: [{ name: 'Joueur Domicile', playerId: 101 }], away: [] }
  }], { database: db });
  return db.prepare('SELECT match_key FROM matches WHERE fotmob_id = ?').get(fotmobId).match_key;
}

// ------------------------------------------------------------------------------------------- lire, écrire, comparer
const LIRE = "SELECT match_key, source_ref, date, league, home_goals, away_goals, controle, events, lineups, updated_at, sources, json_extract(meta, '$.reason') AS reason, json_extract(meta, '$.joueurs365') AS joueurs365 FROM matches WHERE source_ref = ?";
const lire = (db, r) => ({ ...db.prepare(LIRE).get(r.source_ref) });
const marqueDe = (db, r) => {
  const t = lire(db, r).joueurs365;
  return typeof t === 'string' ? JSON.parse(t) : null;
};
/** La rangée lue, puis sa vue après le retrait de ce qu'E2b a écrit (R49) : ce qu'E2b-3 donnera au plan. */
function vueDe(db, r) {
  const row = lire(db, r);
  const rangee = { matchKey: row.match_key, gameId: Number(row.source_ref.slice(4)), league: row.league, date: row.date, score: { home: row.home_goals, away: row.away_goals },
    reason: row.reason ?? null, controle: row.controle, events: row.events ?? null, lineups: row.lineups ?? null };
  return { row, vue: M.rangeeApresRetraitJoueurs365(rangee, typeof row.joueurs365 === 'string' ? JSON.parse(row.joueurs365) : null) };
}
function planSur(vue, { rep = REP, sans = [], corrections = null, fusions = new Map() } = {}) {
  const ex = J.extraireFeuille365(rep);
  return J.traduireFeuille365(ex.extrait, { rangee: vue, effectifs: effectifsDe(rep, sans), corrections: corrections ?? J.lireCorrections([], fusions), fusions, nomsFotmob: new Map(), le: LE, revision: 1 });
}
/** L'entrée de l'écrivain, comme E2b-3 la fera : `plan` (objet ou fonction de la vue), sinon le plan de la feuille sur la vue. */
function entreeDe(db, r, { plan = null, relance = false, revision = 1, ...options } = {}) {
  const { row, vue } = vueDe(db, r);
  const p = typeof plan === 'function' ? plan(vue) : plan ?? planSur(vue, options);
  return { source_ref: row.source_ref, match_key: row.match_key, gameId: Number(row.source_ref.slice(4)), revision, lueLe: LUE, plan: p, rangee: vue, marqueAvant: row.joueurs365 ?? null, relance };
}
const ecrire = (db, entrees, maintenant = LE) => M.ecrireJoueurs365(entrees, { database: db, maintenant });
const tout = (db, sql) => db.prepare(sql).all().map((x) => ({ ...x }));
/** L'empreinte des quatre tables qu'E2b peut toucher. */
const etatDe = (db) => sha1(JSON.stringify([tout(db, 'SELECT * FROM matches ORDER BY match_key'), tout(db, 'SELECT * FROM players ORDER BY match_key, side, player_key'),
  tout(db, 'SELECT * FROM feuilles_joueurs365 ORDER BY match_key, side, membre_id'), tout(db, 'SELECT * FROM extraits_joueurs365 ORDER BY match_key')]));
const lignesDe = (db, cle) => db.prepare('SELECT * FROM players WHERE match_key = ? ORDER BY side, player_key').all(cle).map((x) => ({ ...x }));
const membresDe = (db, cle) => db.prepare('SELECT * FROM feuilles_joueurs365 WHERE match_key = ? ORDER BY side, ord, membre_id').all(cle).map((x) => ({ ...x }));
const corriger = (db, r, { home, away, reason, le = CORRIGE_LE }) => db.prepare(M.SQL_365.corrige).run(home, away, le, reason, r.source_ref, r.match_key);
/** Un plan sans contenu (vide ou refus), fabriqué à partir d'un plan réel : la marque seule. */
const planSans = (plan, etat, motif) => ({ ...copie(plan), etat, motif, motifs: [motif], lignesPlayers: [], lignesFeuille: [], deroule: { etat: 'absent', texte: null, sha1: null }, lineups: { etat: 'absent', texte: null, sha1: null }, comptes: { ...copie(plan.comptes), lignes: 0 } });
const motifs = (b) => b.refus.map((x) => x.motif);

// ============================================================================================ T9 (R49, R53, R56)
test('T9. témoin : rangée touchée par FotMob (meta.rev 6) : porte-fermee, rien changé, sans marque ; « divergent » : écriture refusée, retrait fait', () => {
  const db = nouvelleBase('t9-rev');
  const r = poser365(db);
  const e = entreeDe(db, r);
  assert.equal(e.plan.etat, 'ecrit');
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(r.source_ref);
  const avant = etatDe(db);
  const b = ecrire(db, [e]);
  assert.deepEqual(b.refus.map((x) => [x.motif, x.marque]), [['porte-fermee', false]]);
  assert.deepEqual([b.ecrits, b.lignes, b.membres], [0, 0, 0]);
  assert.equal(etatDe(db), avant);
  assert.equal(marqueDe(db, r), null);

  const d = nouvelleBase('t9-divergent');
  const r2 = poser365(d);
  assert.equal(ecrire(d, [entreeDe(d, r2)]).ecrits, 1);
  d.prepare(M.SQL_365.controle).run('divergent', 'divergent', r2.source_ref, r2.match_key);
  const avant2 = etatDe(d);
  assert.deepEqual(motifs(ecrire(d, [entreeDe(d, r2, { relance: true })], PLUS_TARD)), ['porte-fermee']);
  assert.equal(etatDe(d), avant2);
  const liste = M.listeARetirerJoueurs365({ database: d });
  assert.deepEqual(liste.map((x) => [x.match_key, x.motif]), [[r2.match_key, 'divergent']]);
  const rb = M.retirerJoueurs365(liste, { database: d, maintenant: PLUS_TARD });
  assert.equal(rb.retires, 1);
  assert.ok(rb.retirees > 0);
  assert.deepEqual(lignesDe(d, r2.match_key), []);
  assert.deepEqual([lire(d, r2).events, lire(d, r2).lineups], [null, null]);
  assert.deepEqual([marqueDe(d, r2).etat, marqueDe(d, r2).motif], ['retire', 'divergent']);
});

test('T9. jumeau : meta.rev vide : écrite ; « espn » : rien retiré', () => {
  const db = nouvelleBase('t9-jumeau');
  const r = poser365(db);
  const b = ecrire(db, [entreeDe(db, r)]);
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0]);
  assert.ok(b.lignes > 0 && b.membres >= b.lignes);
  assert.equal(marqueDe(db, r).etat, 'ecrit');
  assert.deepEqual(M.listeARetirerJoueurs365({ database: db }), []);
  const avant = etatDe(db);
  const rb = M.retirerJoueurs365([{ source_ref: r.source_ref, match_key: r.match_key }], { database: db, maintenant: PLUS_TARD });
  assert.deepEqual([rb.retires, rb.inchanges], [0, 1]);
  assert.equal(etatDe(db), avant);
});

// ===================================================================================================== T10 (R51)
test('T10. témoin : lignes d’une autre source dans le match : joueurs-deja-la, la marque seule, ces lignes à l’octet', () => {
  const db = nouvelleBase('t10');
  const r = poser365(db);
  db.prepare("INSERT INTO players (match_key, side, player_key, player_id, name, ord) VALUES (?, 'home', 'fotmob-1', 'fotmob-1', 'Autre Source', 0)").run(r.match_key);
  const avantLignes = sha1(JSON.stringify(lignesDe(db, r.match_key)));
  const avant = lire(db, r);
  const b = ecrire(db, [entreeDe(db, r)]);
  assert.deepEqual(b.refus.map((x) => [x.motif, x.marque]), [['joueurs-deja-la', true]]);
  assert.deepEqual([b.ecrits, b.lignes, b.membres], [0, 0, 0]);
  assert.equal(sha1(JSON.stringify(lignesDe(db, r.match_key))), avantLignes);
  assert.deepEqual(membresDe(db, r.match_key), []);
  const apres = lire(db, r);
  assert.deepEqual([apres.events, apres.lineups, apres.updated_at, apres.sources], [avant.events, avant.lineups, avant.updated_at, avant.sources]);
  const m = marqueDe(db, r);
  assert.deepEqual([m.etat, m.motif, m.motifs, m.lignes], ['refus', 'joueurs-deja-la', ['joueurs-deja-la'], 0]);
});

test('T10. jumeau : lignes d’E2b, même score : deja-a-jour ; score changé : retrait puis écriture', () => {
  const db = nouvelleBase('t10-jumeau');
  const r = poser365(db);
  const b1 = ecrire(db, [entreeDe(db, r)]);
  assert.equal(b1.ecrits, 1);
  const avant = etatDe(db);
  assert.deepEqual(motifs(ecrire(db, [entreeDe(db, r)], PLUS_TARD)), ['deja-a-jour']);
  assert.equal(etatDe(db), avant);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals + 1, reason: row.reason });
  const e = entreeDe(db, r);
  assert.deepEqual([e.plan.etat, e.plan.motif], ['refus', 'score-different']);
  const b = ecrire(db, [e], PLUS_TARD);
  assert.deepEqual([b.marques, b.retirees, b.refus.length], [1, b1.lignes, 0]);
  assert.deepEqual(lignesDe(db, r.match_key), []);
  assert.equal(lire(db, r).events, null);
  assert.deepEqual([marqueDe(db, r).etat, marqueDe(db, r).motif], ['refus', 'score-different']);
});

// ===================================================================================================== T11 (R54)
test('T11. témoin : updated_at avance quand des lignes sont écrites, puis quand elles sont retirées', () => {
  const db = nouvelleBase('t11');
  const r = poser365(db);
  const u0 = lire(db, r).updated_at;
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  assert.equal(lire(db, r).updated_at, LE);
  assert.notEqual(u0, LE);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals, reason: row.reason });
  assert.equal(lire(db, r).updated_at, CORRIGE_LE);
  const b = M.retirerJoueurs365(M.listeARetirerJoueurs365({ database: db }), { database: db, maintenant: PLUS_TARD });
  assert.ok(b.retirees > 0);
  assert.equal(lire(db, r).updated_at, PLUS_TARD);
});

test('T11. jumeau : une marque seule (vide, refus, deja-a-jour) laisse updated_at et sources', () => {
  for (const etat of ['vide', 'refus']) {
    const db = nouvelleBase(`t11-${etat}`);
    const r = poser365(db);
    const avant = lire(db, r);
    const b = ecrire(db, [entreeDe(db, r, { plan: (vue) => planSans(planSur(vue), etat, etat === 'vide' ? 'fin-non-sure' : 'hors-champ') })]);
    assert.deepEqual([b.marques, b.refus.length], [1, 0], etat);
    assert.deepEqual([lire(db, r).updated_at, lire(db, r).sources], [avant.updated_at, avant.sources], etat);
    assert.equal(marqueDe(db, r).etat, etat);
  }
  const db = nouvelleBase('t11-deja');
  const r = poser365(db);
  ecrire(db, [entreeDe(db, r)]);
  const avant = lire(db, r);
  assert.deepEqual(motifs(ecrire(db, [entreeDe(db, r)], PLUS_TARD)), ['deja-a-jour']);
  assert.equal(lire(db, r).updated_at, avant.updated_at);
});

// ================================================================================================ T12 (R49, R52)
test('T12. témoin : un TEMP TRIGGER qui lève à la 2e ligne players, puis à la porte : levée, tables égales (sha1), sans marque', () => {
  for (const [nom, sql] of [
    ['players', "CREATE TEMP TRIGGER t12 BEFORE INSERT ON players WHEN (SELECT COUNT(*) FROM players WHERE match_key = NEW.match_key) >= 1 BEGIN SELECT RAISE(ABORT, 'T12 players'); END"],
    ['porte', "CREATE TEMP TRIGGER t12 BEFORE UPDATE OF meta ON matches BEGIN SELECT RAISE(ABORT, 'T12 porte'); END"]
  ]) {
    const db = nouvelleBase(`t12-${nom}`);
    const r = poser365(db);
    const e = entreeDe(db, r);
    db.exec(sql);
    const avant = etatDe(db);
    assert.throws(() => ecrire(db, [e]), /T12/, nom);
    assert.equal(etatDe(db), avant, nom);
    assert.equal(marqueDe(db, r), null, nom);
    db.exec('DROP TRIGGER t12');
  }
});

test('T12. jumeau : sans déclencheur : écrit', () => {
  const db = nouvelleBase('t12-jumeau');
  const r = poser365(db);
  const b = ecrire(db, [entreeDe(db, r)]);
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0]);
  assert.equal(lignesDe(db, r.match_key).length, b.lignes);
});

// ============================================================================================== T19 (R55 à R57)
test('T19. témoin : écrit ; SQL_365.corrige (+1, +1) : retrait complet, updated_at avancé, retire score-corrige ; puis le plan de l’extrait : score-different', () => {
  const db = nouvelleBase('t19');
  const r = poser365(db);
  const avant = { lignes: lignesDe(db, r.match_key), row: lire(db, r) };
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals + 1, reason: row.reason });
  const liste = M.listeARetirerJoueurs365({ database: db });
  assert.deepEqual(liste.map((x) => [x.match_key, x.motif]), [[r.match_key, 'score-corrige']]);
  const b = M.retirerJoueurs365(liste, { database: db, maintenant: PLUS_TARD });
  assert.deepEqual([b.retires, b.gardees, b.refus.length], [1, 0, 0]);
  assert.deepEqual(lignesDe(db, r.match_key), avant.lignes);
  const apres = lire(db, r);
  assert.deepEqual([apres.events, apres.lineups, apres.updated_at], [avant.row.events, avant.row.lineups, PLUS_TARD]);
  assert.ok(membresDe(db, r.match_key).length > 0);
  assert.ok(membresDe(db, r.match_key).every((m) => m.ligne_ecrite === 0 && m.empreinte === null));
  const m = marqueDe(db, r);
  assert.deepEqual([m.etat, m.motif, m.retirees, m.gardees], ['retire', 'score-corrige', b.retirees, 0]);
  const e = entreeDe(db, r);
  assert.deepEqual([e.plan.etat, e.plan.motif], ['refus', 'score-different']);
  const b2 = ecrire(db, [e], ENCORE_PLUS_TARD);
  assert.deepEqual([b2.marques, b2.refus.length], [1, 0]);
  assert.deepEqual([marqueDe(db, r).etat, marqueDe(db, r).motif], ['refus', 'score-different']);
});

test('T19. jumeau : SQL_365.controle de non-controle à espn : rien ; fin changée, même score : retrait complet, events NULL', () => {
  const db = nouvelleBase('t19-jumeau');
  const r = poser365(db, { verdict: 'non-controle' });
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  db.prepare(M.SQL_365.controle).run('espn', 'espn', r.source_ref, r.match_key);
  assert.deepEqual(M.listeARetirerJoueurs365({ database: db }), []);
  const row = lire(db, r);
  assert.notEqual(row.events, null);
  corriger(db, r, { home: row.home_goals, away: row.away_goals, reason: 'afterextra' });
  const liste = M.listeARetirerJoueurs365({ database: db });
  assert.deepEqual(liste.map((x) => x.motif), ['fin-changee']);
  const b = M.retirerJoueurs365(liste, { database: db, maintenant: PLUS_TARD });
  assert.equal(b.retires, 1);
  assert.deepEqual(lignesDe(db, r.match_key), []);
  assert.equal(lire(db, r).events, null);
});

// ======================================================================================== T20b (R49, R53, R55 ; A13)
test('T20b. témoin (A13) : retenu (buteur hors effectif) écrit, puis relancé avec l’effectif entier : déroulé d’E2b retiré, réécrit avec ses playerId, lignes écrites aux noms de 365', () => {
  const db = nouvelleBase('t20b');
  const r = poser365(db);
  const buteur = premierButeur(REP);
  assert.ok(buteur, 'un buteur membre');
  const e1 = entreeDe(db, r, { sans: [buteur] });
  assert.deepEqual([e1.plan.etat, e1.plan.motif], ['retenu', 'buteur']);
  const b1 = ecrire(db, [e1]);
  assert.deepEqual([b1.retenus, b1.lignes], [1, 0]);
  const ev1 = JSON.parse(lire(db, r).events);
  assert.ok(ev1.length > 0 && ev1.every((x) => !('playerId' in x)));
  const e2 = entreeDe(db, r, { relance: true });
  assert.equal(e2.rangee.events, null, 'la vue : le déroulé d’E2b ôté');
  assert.equal(e2.plan.etat, 'ecrit');
  const b2 = ecrire(db, [e2], PLUS_TARD);
  assert.deepEqual([b2.ecrits, b2.refus.length], [1, 0]);
  assert.ok(b2.lignes > 0);
  assert.equal(lire(db, r).events, e2.plan.deroule.texte);
  assert.ok(JSON.parse(lire(db, r).events).some((x) => typeof x.playerId === 'string' && /^fotmob-\d+$/.test(x.playerId)));
  // C-2 § 11 : players.name et les noms du déroulé sont ceux de 365Scores.
  const noms365 = new Map(membresDe(db, r.match_key).map((m) => [m.player_id, m.nom]));
  for (const l of lignesDe(db, r.match_key)) assert.equal(l.name, noms365.get(l.player_id), l.player_id);
  const nomsDeLaFeuille = new Set(REP.game.members.map((m) => m.name));
  for (const x of JSON.parse(lire(db, r).events).filter((x) => typeof x.player === 'string')) assert.ok(nomsDeLaFeuille.has(x.player), x.player);
});

test('T20b. jumeau : déroulé changé ailleurs : gardé, gardesDeroule 1, marque « garde », sans playerId ajouté', () => {
  const db = nouvelleBase('t20b-jumeau');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r, { sans: [premierButeur(REP)] })]).retenus, 1);
  const autre = JSON.stringify(JSON.parse(lire(db, r).events), null, 1);
  db.prepare('UPDATE matches SET events = ? WHERE source_ref = ?').run(autre, r.source_ref);
  const e2 = entreeDe(db, r, { relance: true });
  assert.equal(e2.rangee.events, autre, 'la vue garde le déroulé changé');
  const b2 = ecrire(db, [e2], PLUS_TARD);
  assert.equal(b2.refus.length, 0, JSON.stringify(b2.refus));
  assert.equal(b2.gardesDeroule, 1);
  assert.equal(lire(db, r).events, autre);
  assert.equal(marqueDe(db, r).deroule.etat, 'garde');
  assert.ok(JSON.parse(lire(db, r).events).every((x) => !('playerId' in x)));
});

// ================================================================================================ T29 (R55, R51)
test('T29. témoin : ligne d’E2b changée ailleurs (goals + 1) : gardée, gardees 1, ligne_ecrite 0, empreinte NULL ; écriture suivante : joueurs-deja-la, jamais écrasée', () => {
  const db = nouvelleBase('t29');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  const cible = lignesDe(db, r.match_key).find((l) => l.goals !== null);
  assert.ok(cible, 'une ligne jouée');
  db.prepare('UPDATE players SET goals = goals + 1 WHERE match_key = ? AND side = ? AND player_key = ?').run(r.match_key, cible.side, cible.player_key);
  const changee = lignesDe(db, r.match_key).find((l) => l.side === cible.side && l.player_key === cible.player_key);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals, reason: row.reason });
  const b = M.retirerJoueurs365(M.listeARetirerJoueurs365({ database: db }), { database: db, maintenant: PLUS_TARD });
  assert.deepEqual([b.retires, b.gardees], [1, 1]);
  assert.deepEqual(lignesDe(db, r.match_key), [changee]);
  assert.ok(membresDe(db, r.match_key).every((m) => m.ligne_ecrite === 0 && m.empreinte === null));
  corriger(db, r, { home: row.home_goals, away: row.away_goals, reason: row.reason, le: '2026-12-22T12:30:00.000Z' });
  const e = entreeDe(db, r);
  assert.equal(e.plan.etat, 'ecrit');
  const b2 = ecrire(db, [e], ENCORE_PLUS_TARD);
  assert.deepEqual(motifs(b2), ['joueurs-deja-la']);
  assert.deepEqual(lignesDe(db, r.match_key), [changee]);
});

test('T29. jumeau : ligne inchangée : retirée', () => {
  const db = nouvelleBase('t29-jumeau');
  const r = poser365(db);
  const b1 = ecrire(db, [entreeDe(db, r)]);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals, reason: row.reason });
  const b = M.retirerJoueurs365(M.listeARetirerJoueurs365({ database: db }), { database: db, maintenant: PLUS_TARD });
  assert.deepEqual([b.retires, b.retirees, b.gardees], [1, b1.lignes, 0]);
  assert.deepEqual(lignesDe(db, r.match_key), []);
});

// ==================================================================================== T54 (R53, R56, R58, R59) : porte nue
/** La variante : la clause cherchée UNE fois exactement dans le texte figé, remplacée. */
function variante(texte, clause, remplacement) {
  assert.equal(texte.split(clause).length - 1, 1, `« ${clause} » une fois exactement`);
  return texte.replace(clause, () => remplacement);
}
const IN_ECRITURE = "controle IN ('espn', 'non-controle', 'corrige')";
const IN_RETRAIT = "controle IN ('espn', 'non-controle', 'corrige', 'divergent')";
const REV = "json_extract(meta, '$.rev') IS NULL";
const MARQUE_T54 = JSON.stringify({ etat: 'vide' });
/** Une base et une rangée « 365: » à la scène donnée (SQL brut : la scène, pas l'écrivain). */
function scene(nom, { controle = 'espn', rev = false, reason = null, events = null, lineups = null } = {}) {
  const db = nouvelleBase(`t54-${nom}`);
  const r = poserRangee(db, { gameId: 4900001, home: 'Lecce', away: 'Torino', reason });
  db.prepare("UPDATE matches SET controle = ?, events = ?, lineups = ?, meta = json_set(meta, '$.reason', ?) WHERE source_ref = ?").run(controle, events, lineups, reason, r.source_ref);
  if (rev) db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(r.source_ref);
  return { db, r };
}
const ecriture = (r, { sref = r.source_ref, mk = r.match_key } = {}) => [MARQUE_T54, 1, 'E2B', 1, 'L2B', 1, LE, 0, null, sref, mk];
const retrait = (r, { sref = r.source_ref, mk = r.match_key } = {}) => [MARQUE_T54, 'E2B', 'L2B', 1, LE, sref, mk];
const CAS_ECRITURE = [
  ['source_ref', 'source_ref = ?', '? IS NOT NULL', {}, (r) => ecriture(r, { sref: '365:1' }), (x) => x.changes === 1],
  ['match_key', 'match_key = ?', '? IS NOT NULL', {}, (r) => ecriture(r, { mk: 'une-autre-cle' }), (x) => x.changes === 1],
  ['meta.rev', REV, '1', { rev: true }, ecriture, (x) => x.changes === 1],
  ['controle IN', IN_ECRITURE, '1', { controle: 'divergent' }, ecriture, (x) => x.changes === 1],
  ['events IS NULL', 'events IS NULL', '1', { events: '[{"type":"goal"}]' }, ecriture, (x) => x.row.events === 'E2B'],
  ["'afterextra'", "'afterextra', ", '', { reason: 'afterextra' }, ecriture, (x) => x.row.events === 'E2B'],
  ["'afterpenalties'", ", 'afterpenalties'", '', { reason: 'afterpenalties' }, ecriture, (x) => x.row.events === 'E2B'],
  ['lineups IS NULL', 'lineups IS NULL', '1', { lineups: '{"autre":1}' }, ecriture, (x) => x.row.lineups === 'L2B']
];
const CAS_RETRAIT = [
  ['meta.rev', REV, '1', { rev: true, events: 'E2B' }, retrait, (x) => x.changes === 1],
  ['controle IN', IN_RETRAIT, '1', { controle: null, events: 'E2B' }, retrait, (x) => x.changes === 1],
  ['events = ?', 'events = ?', '? IS NOT NULL', { events: 'AUTRE' }, retrait, (x) => x.row.events === null],
  ['lineups = ?', 'lineups = ?', '? IS NOT NULL', { lineups: 'AUTRE' }, retrait, (x) => x.row.lineups === null]
];
function jouer(sql, nom, sceneDe, params) {
  const { db, r } = scene(nom, sceneDe);
  const changes = Number(db.prepare(sql).run(...params(r)).changes);
  return { changes, row: lire(db, r) };
}

test('T54. témoin : porte nue — chaque clause ôtée laisse passer sa rangée interdite (écriture, retrait des deux modes, extraits, purge)', () => {
  for (const [nom, clause, remplacement, s, params, interdit] of CAS_ECRITURE) {
    assert.ok(interdit(jouer(variante(M.SQL_JOUEURS_365.porte, clause, remplacement), `e-${nom}-v`, s, params)), `écriture sans ${nom} : passe`);
  }
  for (const porte of ['porteRetrait', 'porteRetraitNiveau2']) {
    for (const [nom, clause, remplacement, s, params, interdit] of CAS_RETRAIT) {
      const p = porte === 'porteRetrait' ? params : (r) => params(r).slice(1);
      assert.ok(interdit(jouer(variante(M.SQL_JOUEURS_365[porte], clause, remplacement), `${porte}-${nom}-v`, s, p)), `${porte} sans ${nom} : passe`);
    }
  }
  // Extraits : une rangée FotMob (EXISTS), touchée par FotMob (meta.rev), hors contrôles (controle IN).
  const extrait = (db, mk, sref) => [mk, 4900001, LUE, 1, sha1('{}'), '{}', sref, mk];
  {
    const db = nouvelleBase('t54-x-exists-v');
    const mk = poserFotmob(db);
    const sql = variante(M.SQL_JOUEURS_365.rangerExtrait, `EXISTS (SELECT 1 FROM matches WHERE source_ref = ? AND match_key = ? AND ${REV} AND ${IN_RETRAIT})`, '? IS NOT NULL AND ? IS NOT NULL');
    assert.equal(Number(db.prepare(sql).run(...extrait(db, mk, '365:4900001')).changes), 1, 'extraits sans EXISTS : passe');
  }
  for (const [nom, clause, s] of [['meta.rev', REV, { rev: true }], ['controle IN', IN_RETRAIT, { controle: null }]]) {
    const { db, r } = scene(`x-${nom}-v`, s);
    assert.equal(Number(db.prepare(variante(M.SQL_JOUEURS_365.rangerExtrait, clause, '1')).run(...extrait(db, r.match_key, r.source_ref)).changes), 1, `extraits sans ${nom} : passe`);
  }
  // Purge : un extrait récent (lu_le <), un extrait vieux gardé (NOT IN).
  for (const [nom, clause, lu, garder] of [['lu_le', 'lu_le < ?', LE, []], ['NOT IN', 'match_key NOT IN (SELECT value FROM json_each(?))', '2026-10-01T00:00:00.000Z', null]]) {
    const { db, r } = scene(`p-${nom}-v`);
    db.prepare('INSERT INTO extraits_joueurs365 (match_key, game_id, lu_le, revision, sha1, extrait) VALUES (?, ?, ?, 1, ?, ?)').run(r.match_key, r.gameId, lu, sha1('{}'), '{}');
    const g = garder ?? [r.match_key];
    assert.equal(Number(db.prepare(variante(M.SQL_JOUEURS_365.purger, clause, '? IS NOT NULL')).run('2026-11-22T10:00:00.000Z', JSON.stringify(g)).changes), 1, `purge sans ${nom} : efface`);
  }
});

test('T54. jumeau : le texte vrai refuse chaque rangée interdite ; une valeur ôtée d’un IN refuse sa rangée permise', () => {
  for (const [nom, , , s, params, interdit] of CAS_ECRITURE) assert.equal(interdit(jouer(M.SQL_JOUEURS_365.porte, `e-${nom}-vrai`, s, params)), false, `écriture : ${nom}`);
  for (const porte of ['porteRetrait', 'porteRetraitNiveau2']) {
    for (const [nom, , , s, params, interdit] of CAS_RETRAIT) {
      const p = porte === 'porteRetrait' ? params : (r) => params(r).slice(1);
      assert.equal(interdit(jouer(M.SQL_JOUEURS_365[porte], `${porte}-${nom}-vrai`, s, p)), false, `${porte} : ${nom}`);
    }
  }
  for (const v of ['espn', 'non-controle', 'corrige']) {
    const sansV = variante(M.SQL_JOUEURS_365.porte, IN_ECRITURE, `controle IN (${['espn', 'non-controle', 'corrige'].filter((x) => x !== v).map((x) => `'${x}'`).join(', ')})`);
    assert.equal(jouer(M.SQL_JOUEURS_365.porte, `in-e-${v}-vrai`, { controle: v }, ecriture).changes, 1, `écriture : ${v} permis`);
    assert.equal(jouer(sansV, `in-e-${v}-v`, { controle: v }, ecriture).changes, 0, `écriture sans ${v} : refusée`);
  }
  for (const v of ['espn', 'non-controle', 'corrige', 'divergent']) {
    const sansV = variante(M.SQL_JOUEURS_365.porteRetrait, IN_RETRAIT, `controle IN (${['espn', 'non-controle', 'corrige', 'divergent'].filter((x) => x !== v).map((x) => `'${x}'`).join(', ')})`);
    assert.equal(jouer(M.SQL_JOUEURS_365.porteRetrait, `in-r-${v}-vrai`, { controle: v }, retrait).changes, 1, `retrait : ${v} permis`);
    assert.equal(jouer(sansV, `in-r-${v}-v`, { controle: v }, retrait).changes, 0, `retrait sans ${v} : refusé`);
    const { db, r } = scene(`in-x-${v}`, { controle: v });
    assert.equal(Number(db.prepare(M.SQL_JOUEURS_365.rangerExtrait).run(r.match_key, r.gameId, LUE, 1, sha1('{}'), '{}', r.source_ref, r.match_key).changes), 1, `extraits : ${v} permis`);
  }
  const db = nouvelleBase('t54-x-exists-vrai');
  const mk = poserFotmob(db);
  assert.equal(Number(db.prepare(M.SQL_JOUEURS_365.rangerExtrait).run(mk, 4900001, LUE, 1, sha1('{}'), '{}', '365:4900001', mk).changes), 0, 'extraits : rangée FotMob refusée');
});

// ===================================================================================================== T55 (R49)
const CHAMPS_T55 = [
  ['league', "UPDATE matches SET league = 'Autre' WHERE source_ref = ?"],
  ['date', "UPDATE matches SET date = '2026-01-02' WHERE source_ref = ?"],
  ['score', 'UPDATE matches SET home_goals = home_goals + 1 WHERE source_ref = ?'],
  ['reason', "UPDATE matches SET meta = json_set(meta, '$.reason', 'afterextra') WHERE source_ref = ?"],
  ['controle', "UPDATE matches SET controle = 'non-controle' WHERE source_ref = ?"],
  ['events', "UPDATE matches SET events = '[]' WHERE source_ref = ?"],
  ['lineups', "UPDATE matches SET lineups = '{}' WHERE source_ref = ?"],
  ['marque', "UPDATE matches SET meta = json_set(meta, '$.joueurs365', json('{\"etat\":\"vide\"}')) WHERE source_ref = ?"]
];
test('T55. témoin : un champ de la rangée, ou la marque, changé après le plan : rangee-changee, rien d’écrit (un cas par champ)', () => {
  for (const [champ, sql] of CHAMPS_T55) {
    const db = nouvelleBase(`t55-${champ}`);
    const r = poser365(db);
    const e = entreeDe(db, r);
    db.prepare(sql).run(r.source_ref);
    const avant = etatDe(db);
    const b = ecrire(db, [e]);
    assert.deepEqual(b.refus.map((x) => [x.motif, x.marque]), [['rangee-changee', false]], champ);
    assert.equal(etatDe(db), avant, champ);
  }
});

test('T55. jumeau : rangée égale : écrite', () => {
  const db = nouvelleBase('t55-jumeau');
  const r = poser365(db);
  assert.deepEqual([ecrire(db, [entreeDe(db, r)]).ecrits], [1]);
});

// ===================================================================================================== T56 (R50)
test('T56. témoin : marque ecrit sans motif : deja-a-jour, sha1 égaux ; aucune ecrit ou retenu remplacée sans retrait (chaque issue)', () => {
  const db = nouvelleBase('t56-deja');
  const r = poser365(db);
  ecrire(db, [entreeDe(db, r)]);
  const avant = etatDe(db);
  const b = ecrire(db, [entreeDe(db, r)], PLUS_TARD);
  assert.deepEqual(b.refus.map((x) => [x.motif, x.marque]), [['deja-a-jour', false]]);
  assert.equal(etatDe(db), avant);
  for (const premier of ['ecrit', 'retenu']) {
    for (const issue of ['ecrit', 'retenu', 'vide', 'refus']) {
      const d = nouvelleBase(`t56-${premier}-${issue}`);
      const x = poser365(d);
      const b1 = ecrire(d, [entreeDe(d, x, premier === 'retenu' ? { sans: [premierButeur(REP)] } : {})]);
      assert.equal(premier === 'ecrit' ? b1.ecrits : b1.retenus, 1, `${premier}`);
      const plan = (vue) => (issue === 'ecrit' ? planSur(vue) : issue === 'retenu' ? planSur(vue, { sans: [premierButeur(REP)] }) : planSans(planSur(vue), issue, issue === 'vide' ? 'fin-non-sure' : 'hors-champ'));
      const e = entreeDe(d, x, { plan, relance: true });
      assert.equal(e.plan.etat, issue);
      const b2 = ecrire(d, [e], PLUS_TARD);
      assert.equal(b2.refus.length, 0, `${premier} → ${issue} : ${JSON.stringify(b2.refus)}`);
      assert.equal(b2.retirees, b1.lignes, `${premier} → ${issue} : les lignes d'avant retirées`);
      assert.equal(lignesDe(d, x.match_key).length, issue === 'ecrit' ? e.plan.lignesPlayers.length : 0, `${premier} → ${issue}`);
      assert.equal(lire(d, x).events, e.plan.deroule.etat === 'ecrit' ? e.plan.deroule.texte : null, `${premier} → ${issue} : déroulé`);
      assert.equal(lire(d, x).lineups, e.plan.lineups.etat === 'ecrit' ? e.plan.lineups.texte : null, `${premier} → ${issue} : composition`);
      assert.equal(membresDe(d, x.match_key).filter((m) => m.ligne_ecrite === 1).length, issue === 'ecrit' ? e.plan.lignesPlayers.length : 0);
      assert.equal(marqueDe(d, x).etat, issue);
    }
  }
});

test('T56. jumeau : relance, ou révision + 1 : retiré puis réécrit', () => {
  for (const [nom, plus] of [['relance', { relance: true }], ['revision', { revision: 2 }]]) {
    const db = nouvelleBase(`t56-jumeau-${nom}`);
    const r = poser365(db);
    const b1 = ecrire(db, [entreeDe(db, r)]);
    const b2 = ecrire(db, [entreeDe(db, r, plus)], PLUS_TARD);
    assert.deepEqual([b2.ecrits, b2.retirees, b2.lignes, b2.refus.length], [1, b1.lignes, b1.lignes, 0], nom);
    assert.equal(marqueDe(db, r).revision, plus.revision ?? 1, nom);
    assert.equal(lire(db, r).updated_at, PLUS_TARD, nom);
  }
});

// ================================================================================================ T57 (R48, R51)
test('T57. témoin (part M) : deux membres au même player_id forcés contre l’index unique : levée, ROLLBACK, rien d’écrit', () => {
  const db = nouvelleBase('t57');
  const r = poser365(db);
  const e = entreeDe(db, r);
  const p = copie(e.plan);
  const [premier, second] = p.lignesPlayers;
  p.lignesPlayers.splice(1, 1);
  const k = p.lignesFeuille.findIndex((m) => m.side === second.side && m.player_id === second.player_id);
  assert.ok(k >= 0);
  p.lignesFeuille[k].player_id = premier.player_id;
  p.lignesFeuille[k].ligne_ecrite = 0;
  p.lignesFeuille[k].empreinte = null;
  assert.equal(M.fauteDuPlanJoueurs365(p, 1, r.match_key), null, 'le plan passe la relecture : seul l’index refuse');
  const avant = etatDe(db);
  assert.throws(() => ecrire(db, [{ ...e, plan: p }]), /UNIQUE|unique/);
  assert.equal(etatDe(db), avant);
  assert.equal(marqueDe(db, r), null);
});

test('T57. jumeau (part M) : player_id distincts : écrit ; un même fotmob-N dans deux matchs (alias, A11.4) : les deux écrits', () => {
  const db = nouvelleBase('t57-jumeau');
  const a = poser365(db);
  const rep2 = feuille(4732616);
  rep2.game.id = 4732617;
  rep2.game.startTime = new Date(Date.parse(rep2.game.startTime) + 7 * 86_400_000).toISOString();
  const b = poser365(db, { rep: rep2 });
  assert.notEqual(a.match_key, b.match_key);
  assert.equal(ecrire(db, [entreeDe(db, a)]).ecrits, 1);
  assert.equal(ecrire(db, [entreeDe(db, b, { rep: rep2 })]).ecrits, 1);
  const deux = db.prepare('SELECT player_id, COUNT(DISTINCT match_key) AS n FROM feuilles_joueurs365 WHERE player_id IS NOT NULL GROUP BY player_id HAVING n = 2').all();
  assert.ok(deux.length > 0);
});

// ================================================================================================ T58 (R52, R55)
test('T58. témoin : RÉEL 4732616 : empreinte = celle de la ligne relue ; sha1 de events = deroule.sha1 ; écrire puis retirer : players, events, lineups comme avant (sha1)', () => {
  const db = nouvelleBase('t58');
  const r = poser365(db);
  const avant = { lignes: sha1(JSON.stringify(lignesDe(db, r.match_key))), row: lire(db, r) };
  const e = entreeDe(db, r);
  const b = ecrire(db, [e]);
  assert.deepEqual([b.ecrits, b.ecartsEmpreinte], [1, 0]);
  const ecrits = membresDe(db, r.match_key).filter((m) => m.ligne_ecrite === 1);
  assert.equal(ecrits.length, e.plan.lignesPlayers.length);
  for (const m of ecrits) {
    const l = db.prepare('SELECT * FROM players WHERE match_key = ? AND side = ? AND player_key = ?').get(r.match_key, m.side, m.player_id);
    assert.equal(m.empreinte, J.empreinteDeLigne({ ...l }, 1), m.player_id);
    assert.equal(m.revision, 1);
    assert.equal(m.ecrit_le, LE);
  }
  const row = lire(db, r);
  assert.equal(e.plan.deroule.etat, 'ecrit');
  assert.equal(sha1(row.events), e.plan.deroule.sha1);
  if (e.plan.lineups.etat === 'ecrit') assert.equal(sha1(row.lineups), e.plan.lineups.sha1);
  assert.deepEqual(JSON.parse(row.sources), JSON.parse(avant.row.sources), 'adresse365 déjà dans sources : inchangées');
  const rb = M.retirerJoueurs365([{ source_ref: r.source_ref, match_key: r.match_key }], { database: db, maintenant: PLUS_TARD, mode: 'niveau2' });
  assert.deepEqual([rb.retires, rb.retirees, rb.gardees], [1, b.lignes, 0]);
  assert.equal(sha1(JSON.stringify(lignesDe(db, r.match_key))), avant.lignes);
  const apres = lire(db, r);
  assert.deepEqual([apres.events, apres.lineups, apres.joueurs365], [avant.row.events, avant.row.lineups, null]);
});

test('T58. jumeau : une colonne changée : autre empreinte', () => {
  const db = nouvelleBase('t58-jumeau');
  const r = poser365(db);
  ecrire(db, [entreeDe(db, r)]);
  const m = membresDe(db, r.match_key).find((x) => x.ligne_ecrite === 1);
  const l = { ...db.prepare('SELECT * FROM players WHERE match_key = ? AND side = ? AND player_key = ?').get(r.match_key, m.side, m.player_id) };
  assert.equal(J.empreinteDeLigne(l, 1), m.empreinte);
  assert.notEqual(J.empreinteDeLigne({ ...l, minutes: (l.minutes ?? 0) + 1 }, 1), m.empreinte);
});

// ================================================================================================ T59 (R48, R62)
test('T59. témoin (part M) : red_cards NULL (et rating NULL) après écriture, pour chaque ligne', () => {
  const db = nouvelleBase('t59');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  const lignes = lignesDe(db, r.match_key);
  assert.ok(lignes.length > 0);
  assert.deepEqual(lignes.filter((l) => l.red_cards !== null || l.rating !== null).map((l) => l.player_key), []);
});

test('T59. jumeau (part M) : plan conforme : accepté et écrit', () => {
  const db = nouvelleBase('t59-jumeau');
  const r = poser365(db);
  const e = entreeDe(db, r);
  assert.equal(M.fauteDuPlanJoueurs365(e.plan, 1, r.match_key), null);
  assert.equal(ecrire(db, [e]).ecrits, 1);
});

// ================================================================================================ T60 (R52, R53)
test('T60. témoin : plan retenu : membres à ligne_ecrite 0, aucune ligne players, lineups NULL, déroulé sans playerId', () => {
  const db = nouvelleBase('t60');
  const r = poser365(db);
  const e = entreeDe(db, r, { sans: [premierButeur(REP)] });
  assert.equal(e.plan.etat, 'retenu');
  const b = ecrire(db, [e]);
  assert.deepEqual([b.retenus, b.lignes, b.membres], [1, 0, e.plan.lignesFeuille.length]);
  assert.ok(membresDe(db, r.match_key).every((m) => m.ligne_ecrite === 0 && m.empreinte === null));
  assert.deepEqual(lignesDe(db, r.match_key), []);
  assert.equal(lire(db, r).lineups, null);
  assert.ok(JSON.parse(lire(db, r).events).every((x) => !('playerId' in x)));
});

test('T60. jumeau : ecrit : lignes et lineups', () => {
  const db = nouvelleBase('t60-jumeau');
  const r = poser365(db);
  const e = entreeDe(db, r);
  const b = ecrire(db, [e]);
  assert.ok(b.lignes > 0);
  assert.equal(lignesDe(db, r.match_key).length, b.lignes);
  assert.equal(e.plan.lineups.etat, 'ecrit');
  assert.equal(lire(db, r).lineups, e.plan.lineups.texte);
});

// ===================================================================================================== T61 (R58)
const EX = J.extraireFeuille365(REP);
const entreeExtrait = (r, plus = {}) => ({ source_ref: r.source_ref, match_key: r.match_key, gameId: r.gameId, revision: 1, lueLe: LUE, texte: EX.texte, sha1: EX.sha1, ...plus });
test('T61. témoin : rangé puis lu, sha1 égal ; texte abîmé : null, abime ; rangée FotMob ou absente : rien ; extrait-faux', () => {
  const db = nouvelleBase('t61');
  const r = poser365(db);
  const u0 = lire(db, r).updated_at;
  assert.deepEqual(M.rangerExtraitJoueurs365(entreeExtrait(r), { database: db }), { range: 1, refus: null });
  assert.equal(lire(db, r).updated_at, u0, 'jamais updated_at');
  const lu = M.lireExtraitJoueurs365(r.match_key, { database: db });
  assert.deepEqual([lu.sha1, lu.texte, sha1(lu.texte)], [EX.sha1, EX.texte, EX.sha1]);
  db.prepare("UPDATE extraits_joueurs365 SET extrait = extrait || ' ' WHERE match_key = ?").run(r.match_key);
  const comptes = {};
  assert.equal(M.lireExtraitJoueurs365(r.match_key, { database: db, comptes }), null);
  assert.equal(comptes.abime, 1);
  const mk = poserFotmob(db);
  const avant = etatDe(db);
  assert.equal(M.rangerExtraitJoueurs365({ ...entreeExtrait(r), match_key: mk }, { database: db }).refus.motif, 'porte-fermee');
  assert.equal(M.rangerExtraitJoueurs365({ ...entreeExtrait(r), match_key: 'absente' }, { database: db }).refus.motif, 'porte-fermee');
  assert.equal(M.rangerExtraitJoueurs365(entreeExtrait(r, { sha1: sha1('autre') }), { database: db }).refus.motif, 'extrait-faux');
  assert.equal(etatDe(db), avant);
});

test('T61. jumeau : rangée à nous : rangé ; relu : remplacé', () => {
  const db = nouvelleBase('t61-jumeau');
  const r = poser365(db);
  assert.equal(M.rangerExtraitJoueurs365(entreeExtrait(r), { database: db }).range, 1);
  assert.equal(M.rangerExtraitJoueurs365(entreeExtrait(r, { lueLe: PLUS_TARD }), { database: db }).range, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM extraits_joueurs365').get().n, 1);
  assert.equal(M.lireExtraitJoueurs365(r.match_key, { database: db }).lueLe, PLUS_TARD);
});

// ===================================================================================================== T62 (R59)
function sceneDePurge(nom) {
  const db = nouvelleBase(`t62-${nom}`);
  const cles = {};
  const lus = { vieux: '2026-11-21T10:00:00.000Z', pile: '2026-11-22T10:00:00.000Z', recent: '2026-12-21T10:00:00.000Z', garde: '2026-11-01T10:00:00.000Z' };
  let n = 0;
  for (const [quoi, lu] of Object.entries(lus)) {
    const r = poserRangee(db, { gameId: 4900100 + (++n), date: `2026-12-0${n}`, home: `Domicile ${quoi}`, away: `Exterieur ${quoi}` });
    assert.equal(M.rangerExtraitJoueurs365({ source_ref: r.source_ref, match_key: r.match_key, gameId: r.gameId, revision: 1, lueLe: lu, texte: `{"${quoi}":1}`, sha1: sha1(`{"${quoi}":1}`) }, { database: db }).range, 1);
    cles[quoi] = r.match_key;
  }
  return { db, cles };
}
const autresTables = (db) => sha1(JSON.stringify([tout(db, 'SELECT * FROM matches ORDER BY match_key'), tout(db, 'SELECT * FROM players ORDER BY match_key, side, player_key'), tout(db, 'SELECT * FROM feuilles_joueurs365 ORDER BY match_key, side, membre_id')]));
const restants = (db) => tout(db, 'SELECT match_key FROM extraits_joueurs365 ORDER BY match_key').map((x) => x.match_key);
test('T62. témoin : lu il y a 31 jours : effacé ; 30 jours pile, 1 jour, ou dans garder : gardés ; autres tables égales (sha1)', () => {
  const { db, cles } = sceneDePurge('temoin');
  const avant = autresTables(db);
  const p = M.purgerExtraitsJoueurs365({ garder: [cles.garde], maintenant: '2026-12-22T10:00:00.000Z' }, { database: db });
  assert.deepEqual([p.effaces, p.refus], [1, null]);
  assert.deepEqual(restants(db), [cles.pile, cles.recent, cles.garde].sort());
  assert.equal(autresTables(db), avant);
});

test('T62. jumeau : garder null : liens-indisponibles, rien d’effacé ; [] : effacé', () => {
  const { db, cles } = sceneDePurge('jumeau');
  const tous = restants(db);
  assert.equal(M.purgerExtraitsJoueurs365({ garder: null, maintenant: '2026-12-22T10:00:00.000Z' }, { database: db }).refus.motif, 'liens-indisponibles');
  assert.deepEqual(restants(db), tous);
  assert.equal(M.purgerExtraitsJoueurs365({ garder: [], maintenant: '2026-12-22T10:00:00.000Z' }, { database: db }).effaces, 2);
  assert.deepEqual(restants(db), [cles.pile, cles.recent].sort());
});

// ===================================================================================================== T63 (R57)
test('T63. témoin (part M) : la liste prend ecrit et retenu changés (score, fin, divergent), jamais meta.rev ni une rangée FotMob', () => {
  const db = nouvelleBase('t63');
  const marque = (etat, r) => JSON.stringify({ ...J.marqueJoueurs365({ plan: { etat: 'ecrit', motif: null, motifs: [], comptes: {} }, le: LE, lueLe: LUE, rangee: { gameId: r.gameId, score: { home: 1, away: 0 }, reason: null, controle: 'espn' } }), etat });
  const poser = (n, plus = '') => {
    const r = poserRangee(db, { gameId: 4900200 + n, date: `2026-12-0${n}`, home: `Domicile ${n}`, away: `Exterieur ${n}` });
    return r;
  };
  const score = poser(1);
  const fin = poser(2);
  const divergent = poser(3);
  const rev = poser(4);
  const inchangee = poser(5);
  for (const [r, etat] of [[score, 'ecrit'], [fin, 'retenu'], [divergent, 'ecrit'], [rev, 'ecrit'], [inchangee, 'ecrit']]) {
    db.prepare("UPDATE matches SET meta = json_set(meta, '$.joueurs365', json(?)) WHERE source_ref = ?").run(marque(etat, r), r.source_ref);
  }
  db.prepare('UPDATE matches SET home_goals = 2 WHERE source_ref = ? OR source_ref = ?').run(score.source_ref, rev.source_ref);
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.reason', 'afterextra') WHERE source_ref = ?").run(fin.source_ref);
  db.prepare(M.SQL_365.controle).run('divergent', 'divergent', divergent.source_ref, divergent.match_key);
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(rev.source_ref);
  const fm = poserFotmob(db);
  db.prepare("UPDATE matches SET home_goals = 5, meta = json_set(meta, '$.joueurs365', json(?)) WHERE match_key = ?").run(marque('ecrit', { gameId: 1 }), fm);
  const liste = M.listeARetirerJoueurs365({ database: db });
  assert.deepEqual(liste.map((x) => [x.match_key, x.motif]).sort(), [[score.match_key, 'score-corrige'], [fin.match_key, 'fin-changee'], [divergent.match_key, 'divergent']].sort());
});

test('T63. jumeau (part M) : rangée inchangée : hors liste', () => {
  const db = nouvelleBase('t63-jumeau');
  const r = poser365(db);
  ecrire(db, [entreeDe(db, r)]);
  assert.deepEqual(M.listeARetirerJoueurs365({ database: db }), []);
});

// ========================================================================================== T69 (§ 13) : les fusions
test('T69. témoin (§ 13) : index des corrections lu SANS fusions, fusions non vides : panne fusions-differentes, refus plan-illisible, rien d’écrit', () => {
  const db = nouvelleBase('t69');
  const r = poser365(db);
  const id = REP.game.homeCompetitor.lineups.members.find((lm) => lm.statusText === 'Starting').id;
  const fusions = new Map([[idDe(id), `fotmob-7${id}`]]);
  const e = entreeDe(db, r, { corrections: J.lireCorrections([], new Map()), fusions });
  assert.deepEqual([e.plan.etat, e.plan.motif], ['panne', 'fusions-differentes']);
  const avant = etatDe(db);
  assert.deepEqual(motifs(ecrire(db, [e])), ['plan-illisible']);
  assert.equal(etatDe(db), avant);
});

test('T69. jumeau (§ 13) : index lu AVEC les fusions : écrit, sous l’identifiant final', () => {
  const db = nouvelleBase('t69-jumeau');
  const r = poser365(db);
  const id = REP.game.homeCompetitor.lineups.members.find((lm) => lm.statusText === 'Starting').id;
  const fusions = new Map([[idDe(id), `fotmob-7${id}`]]);
  const e = entreeDe(db, r, { corrections: J.lireCorrections([], fusions), fusions });
  assert.equal(e.plan.etat, 'ecrit');
  assert.equal(ecrire(db, [e]).ecrits, 1);
  const ids = lignesDe(db, r.match_key).map((l) => l.player_id);
  assert.ok(ids.includes(`fotmob-7${id}`));
  assert.equal(ids.includes(idDe(id)), false);
});

// ================================================================================== T101 (§ 14) : le plan « sans passes »
test('T101. témoin FABRIQUÉ 4732616 « sans passes » (passeur de la 9e, « Assists » 0) : écrit, assists et passes_dec NULL pour tous, aucun assist au déroulé, marque [passes-discordantes] et 1 ; puis retiré à l’octet', () => {
  const db = nouvelleBase('t101');
  const rep = feuille(4732616);
  passeurAZero(rep);
  const r = poser365(db, { rep });
  const avant = { lignes: sha1(JSON.stringify(lignesDe(db, r.match_key))), row: lire(db, r) };
  const e = entreeDe(db, r, { rep });
  assert.deepEqual([e.plan.etat, e.plan.motif, e.plan.motifs], ['ecrit', null, ['passes-discordantes']]);
  assert.equal(ecrire(db, [e]).ecrits, 1);
  const lignes = lignesDe(db, r.match_key);
  assert.ok(lignes.length > 0);
  assert.deepEqual(lignes.filter((l) => l.assists !== null).map((l) => l.player_key), []);
  assert.deepEqual(membresDe(db, r.match_key).filter((m) => m.passes_dec !== null).map((m) => m.membre_id), []);
  assert.deepEqual(JSON.parse(lire(db, r).events).filter((x) => 'assist' in x), []);
  const m = marqueDe(db, r);
  assert.deepEqual([m.etat, m.motif, m.motifs, m.passesDiscordantes], ['ecrit', null, ['passes-discordantes'], 1]);
  const rb = M.retirerJoueurs365([{ source_ref: r.source_ref, match_key: r.match_key }], { database: db, maintenant: PLUS_TARD, mode: 'niveau2' });
  assert.equal(rb.retires, 1);
  assert.equal(sha1(JSON.stringify(lignesDe(db, r.match_key))), avant.lignes);
  assert.deepEqual([lire(db, r).events, lire(db, r).lineups, lire(db, r).joueurs365], [avant.row.events, avant.row.lineups, null]);
});

test('T101. jumeau RÉEL 4732616 : écrit avec ses passes décisives', () => {
  const db = nouvelleBase('t101-jumeau');
  const r = poser365(db);
  const e = entreeDe(db, r);
  assert.deepEqual(e.plan.motifs, []);
  assert.equal(ecrire(db, [e]).ecrits, 1);
  assert.ok(lignesDe(db, r.match_key).some((l) => l.assists !== null));
  assert.equal(marqueDe(db, r).passesDiscordantes, 0);
});

// ======================================= Lot E2b-2b (consigne e2b/consignes/C-2-amendement-A.md, 22/12/2026) : part M
// Écrits au temps (a), JAMAIS lancés par l'agent (ils ouvrent des bases : l'orchestrateur, temps (b) et (d)). Rouges au
// départ (MSDB b0453799…, M 8a34096d…) par une ASSERTION, attendus : les témoins (2b) de R2b-1 (T19, T10, T29, T20b),
// R2b-2 (T59), R2b-4 (T11, sources NULL), R2b-5 (T29) et R2b-11. Verts par nature (dits, rougis par leurs mutants) :
// R2b-4 (une autre adresse), I3 (T60), I5 (T20b, T29), I6 (T9), I7 (T58), m3 (T10), m10 (T54), m11 (T63). Jumeaux verts.
// Une levée de la base est prise (sous try/catch) puis affirmée nulle : un rouge est toujours une ASSERTION.
const clone2b = (v) => structuredClone(v);
/** Une 2e rangée « 365: » dans la même base : la feuille réelle 4732616 au gameId 4732617, une semaine plus tard (comme T57 jumeau). */
function autreMatch2b() {
  const rep = feuille(4732616);
  rep.game.id = 4732617;
  rep.game.startTime = new Date(Date.parse(rep.game.startTime) + 7 * 86_400_000).toISOString();
  return rep;
}
function ecrireSousTry2b(db, entrees, maintenant = LE) {
  try {
    return { bilan: ecrire(db, entrees, maintenant), erreur: null };
  } catch (erreur) {
    return { bilan: null, erreur };
  }
}
function retirerSousTry2b(db, liste, options) {
  try {
    return { bilan: M.retirerJoueurs365(liste, { database: db, ...options }), erreur: null };
  } catch (erreur) {
    return { bilan: null, erreur };
  }
}
const levee2b = (erreur) => (erreur === null ? null : String(erreur?.message ?? erreur));
/** La rangée lue, score + 1 au domicile par SQL_365.corrige : la liste du retrait la prend (score-corrige). */
function scoreCorrige2b(db, r) {
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals, reason: row.reason });
}
/** La liste d'un retrait : en passe, celle de listeARetirerJoueurs365 (score corrigé d'abord) ; en niveau 2, la rangée. */
function listePour2b(db, r, mode) {
  if (mode !== 'passe') return [{ source_ref: r.source_ref, match_key: r.match_key }];
  scoreCorrige2b(db, r);
  const liste = M.listeARetirerJoueurs365({ database: db });
  assert.deepEqual(liste.map((x) => [x.match_key, x.motif]), [[r.match_key, 'score-corrige']], mode);
  return liste;
}
const COLONNES_REV1_2B = J.COLONNES_JOUEURS_365.filter((c) => c.revision !== null && c.revision <= 1).map((c) => c.colonne);
const planVide2b = (vue) => planSans(planSur(vue), 'vide', 'fin-non-sure');

// ---------------------------------------------------------------------------- R2b-1 (I1) : essais 1 après ecrit, retenu, retire
test('T19. témoin (2b) : R2b-1 (I1) — écrit, score corrigé, retiré en passe (marque retire), puis le plan de l’extrait (refus score-different) : essais 1 ; aReprendreJoueurs365 vrai 24 h après', () => {
  const db = nouvelleBase('t19-2b-essais');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  assert.equal(marqueDe(db, r).essais, 1);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals + 1, reason: row.reason });
  const b = M.retirerJoueurs365(M.listeARetirerJoueurs365({ database: db }), { database: db, maintenant: PLUS_TARD });
  assert.deepEqual([b.retires, b.refus.length], [1, 0]);
  assert.equal(marqueDe(db, r).etat, 'retire');
  const e = entreeDe(db, r);
  assert.deepEqual([e.plan.etat, e.plan.motif], ['refus', 'score-different']);
  const b2 = ecrire(db, [e], ENCORE_PLUS_TARD);
  assert.deepEqual([b2.marques, b2.refus.length], [1, 0]);
  const m = marqueDe(db, r);
  assert.deepEqual([m.etat, m.motif, m.le], ['refus', 'score-different', ENCORE_PLUS_TARD]);
  assert.equal(m.essais, 1, `essais ${m.essais} : une marque d’avant « retire » ne compte pas (R2b-1)`);
  assert.equal(J.aReprendreJoueurs365(m, vueDe(db, r).vue, { maintenantMs: Date.parse(ENCORE_PLUS_TARD) + 86_400_000 }), true, 'repris 24 h après');
});

test('T10. témoin (2b) : R2b-1 (I1) — écrit, score corrigé, l’écrivain retire (marque d’avant ecrit) puis marque refus score-different : essais 1', () => {
  const db = nouvelleBase('t10-2b-essais');
  const r = poser365(db);
  const b1 = ecrire(db, [entreeDe(db, r)]);
  assert.equal(b1.ecrits, 1);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals + 1, reason: row.reason });
  const e = entreeDe(db, r);
  assert.deepEqual([e.plan.etat, e.plan.motif], ['refus', 'score-different']);
  const b = ecrire(db, [e], PLUS_TARD);
  assert.deepEqual([b.marques, b.retirees, b.refus.length], [1, b1.lignes, 0]);
  const m = marqueDe(db, r);
  assert.deepEqual([m.etat, m.motif], ['refus', 'score-different']);
  assert.equal(m.essais, 1, `essais ${m.essais} : une marque d’avant « ecrit » ne compte pas (R2b-1)`);
});

test('T29. témoin (2b) : R2b-1 (I1) — ligne changée ailleurs, retiré en passe (marque retire), score remis, écriture : joueurs-deja-la, essais 1', () => {
  const db = nouvelleBase('t29-2b-essais');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  const cible = lignesDe(db, r.match_key).find((l) => l.goals !== null);
  assert.ok(cible, 'une ligne jouée');
  db.prepare('UPDATE players SET goals = goals + 1 WHERE match_key = ? AND side = ? AND player_key = ?').run(r.match_key, cible.side, cible.player_key);
  const row = lire(db, r);
  corriger(db, r, { home: row.home_goals + 1, away: row.away_goals, reason: row.reason });
  const b = M.retirerJoueurs365(M.listeARetirerJoueurs365({ database: db }), { database: db, maintenant: PLUS_TARD });
  assert.deepEqual([b.retires, b.gardees], [1, 1]);
  assert.equal(marqueDe(db, r).etat, 'retire');
  corriger(db, r, { home: row.home_goals, away: row.away_goals, reason: row.reason, le: '2026-12-22T12:30:00.000Z' });
  const e = entreeDe(db, r);
  assert.equal(e.plan.etat, 'ecrit');
  const b2 = ecrire(db, [e], ENCORE_PLUS_TARD);
  assert.deepEqual(motifs(b2), ['joueurs-deja-la']);
  const m = marqueDe(db, r);
  assert.deepEqual([m.etat, m.motif], ['refus', 'joueurs-deja-la']);
  assert.equal(m.essais, 1, `essais ${m.essais} : une marque d’avant « retire » ne compte pas (R2b-1, l. 4116)`);
});

test('T20b. témoin (2b) : R2b-1 (I1) — retenu (buteur hors effectif), relancé avec l’effectif entier : écrit, essais 1', () => {
  const db = nouvelleBase('t20b-2b-essais');
  const r = poser365(db);
  const e1 = entreeDe(db, r, { sans: [premierButeur(REP)] });
  assert.deepEqual([e1.plan.etat, e1.plan.motif], ['retenu', 'buteur']);
  assert.equal(ecrire(db, [e1]).retenus, 1);
  assert.equal(marqueDe(db, r).essais, 1);
  const e2 = entreeDe(db, r, { relance: true });
  assert.equal(e2.plan.etat, 'ecrit');
  const b2 = ecrire(db, [e2], PLUS_TARD);
  assert.deepEqual([b2.ecrits, b2.refus.length], [1, 0]);
  const m = marqueDe(db, r);
  assert.equal(m.etat, 'ecrit');
  assert.equal(m.essais, 1, `essais ${m.essais} : une marque d’avant « retenu » ne compte pas (R2b-1)`);
});

test('T11. jumeau (2b) : R2b-1 — deux plans vides de suite : essais 2 ; aReprendreJoueurs365 faux 24 h après', () => {
  const db = nouvelleBase('t11-2b-vides');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r, { plan: planVide2b })]).marques, 1);
  assert.equal(marqueDe(db, r).essais, 1);
  assert.equal(ecrire(db, [entreeDe(db, r, { plan: planVide2b })], PLUS_TARD).marques, 1);
  const m = marqueDe(db, r);
  assert.deepEqual([m.etat, m.essais, m.le], ['vide', 2, PLUS_TARD]);
  assert.equal(J.aReprendreJoueurs365(m, vueDe(db, r).vue, { maintenantMs: Date.parse(PLUS_TARD) + 86_400_000 }), false);
});

// ---------------------------------------------------------------------------------------- R2b-2 (I2) : le nom des lignes
const CAS_NOM_2B = [
  ['null', (l) => { l.name = null; }],
  ['ote', (l) => { delete l.name; }],
  ['vide', (l) => { l.name = ''; }],
  ['nombre', (l) => { l.name = 5; }]
];
test('T59. témoin (2b) : R2b-2 (I2) — [plan à une ligne au name null, ôté, \'\' ou 5 ; plan d’un autre match] en un appel : refus [plan-illisible] sans marque, le 2e écrit, rien du 1er', () => {
  for (const [cas, abimer] of CAS_NOM_2B) {
    const db = nouvelleBase(`t59-2b-nom-${cas}`);
    const a = poser365(db);
    const rep2 = autreMatch2b();
    const c = poser365(db, { rep: rep2 });
    const e1 = entreeDe(db, a);
    assert.equal(e1.plan.etat, 'ecrit', cas);
    const p = clone2b(e1.plan);
    abimer(p.lignesPlayers[0]);
    const avant = { lignes: lignesDe(db, a.match_key), membres: membresDe(db, a.match_key), row: lire(db, a) };
    const { bilan: b, erreur } = ecrireSousTry2b(db, [{ ...e1, plan: p }, entreeDe(db, c, { rep: rep2 })]);
    assert.equal(levee2b(erreur), null, `${cas} : une levée au lieu d’un refus`);
    assert.deepEqual(b.refus.map((x) => [x.source_ref, x.motif, x.marque]), [[a.source_ref, 'plan-illisible', false]], `${cas} : ${JSON.stringify(b.refus)}`);
    assert.match(b.refus[0].detail, /name/, cas);
    assert.equal(b.ecrits, 1, cas);
    assert.deepEqual([lignesDe(db, a.match_key), membresDe(db, a.match_key), lire(db, a)], [avant.lignes, avant.membres, avant.row], `${cas} : rien du 1er`);
    assert.equal(marqueDe(db, a), null, cas);
    assert.equal(marqueDe(db, c).etat, 'ecrit', cas);
  }
});

test('T59. jumeau (2b) : R2b-2 — le nom remis (un texte non vide) : [ce plan, celui d’un autre match] en un appel : les deux écrits', () => {
  const db = nouvelleBase('t59-2b-nom-jumeau');
  const a = poser365(db);
  const rep2 = autreMatch2b();
  const c = poser365(db, { rep: rep2 });
  const e1 = entreeDe(db, a);
  const p = clone2b(e1.plan);
  assert.ok(typeof p.lignesPlayers[0].name === 'string' && p.lignesPlayers[0].name !== '', String(p.lignesPlayers[0].name));
  const { bilan: b, erreur } = ecrireSousTry2b(db, [{ ...e1, plan: p }, entreeDe(db, c, { rep: rep2 })]);
  assert.equal(levee2b(erreur), null);
  assert.deepEqual([b.ecrits, b.refus.length], [2, 0], JSON.stringify(b.refus));
});

// ---------------------------------------------------------------------------------------- R2b-4 (m4) : sources
test('T11. témoin (2b) : R2b-4 (m4) — sources NULL (vaut []) : un écrit pose [adresse]', () => {
  const db = nouvelleBase('t11-2b-sources-null');
  const r = poser365(db);
  db.prepare('UPDATE matches SET sources = NULL WHERE source_ref = ?').run(r.source_ref);
  const b = ecrire(db, [entreeDe(db, r)]);
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0]);
  assert.equal(lire(db, r).sources, JSON.stringify([M.adresseJoueurs365(r.gameId)]));
});

test('T11. témoin (2b) : R2b-4 — sources à une autre adresse : un écrit ajoute la nôtre après elle (vert par nature)', () => {
  const db = nouvelleBase('t11-2b-sources-autre');
  const r = poser365(db);
  const autre = 'https://www.fotmob.com/match/4800001';
  db.prepare('UPDATE matches SET sources = ? WHERE source_ref = ?').run(JSON.stringify([autre]), r.source_ref);
  const b = ecrire(db, [entreeDe(db, r)]);
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0]);
  assert.deepEqual(JSON.parse(lire(db, r).sources), [autre, M.adresseJoueurs365(r.gameId)]);
});

test('T11. jumeau (2b) : R2b-4 — plan vide sur sources NULL : NULL', () => {
  const db = nouvelleBase('t11-2b-sources-vide');
  const r = poser365(db);
  db.prepare('UPDATE matches SET sources = NULL WHERE source_ref = ?').run(r.source_ref);
  const b = ecrire(db, [entreeDe(db, r, { plan: planVide2b })]);
  assert.deepEqual([b.marques, b.refus.length], [1, 0]);
  assert.equal(lire(db, r).sources, null);
});

test('T11. jumeau (2b) : R2b-4 — sources illisible, ou pas une liste : laissé à l’octet par un écrit (amendement A, § 8 n° 3 et § 9)', () => {
  for (const [cas, texte] of [['illisible', 'pas du json'], ['objet', '{"a":1}'], ['texte', '"https://www.fotmob.com/match/4800001"']]) {
    const db = nouvelleBase(`t11-2b-sources-${cas}`);
    const r = poser365(db);
    db.prepare('UPDATE matches SET sources = ? WHERE source_ref = ?').run(texte, r.source_ref);
    const b = ecrire(db, [entreeDe(db, r)]);
    assert.deepEqual([b.ecrits, b.refus.length], [1, 0], cas);
    assert.equal(lire(db, r).sources, texte, cas);
  }
});

// ------------------------------------------------------------------------- R2b-5 (m1) : une colonne hors de la révision
test('T29. témoin (2b) : R2b-5 (m1) — yellow_cards = 1 sur une ligne écrite (colonne hors de la révision 1) : retrait en passe, puis en niveau 2 : gardée à l’octet, gardees 1, retirees = lignes - 1', () => {
  assert.equal(COLONNES_REV1_2B.includes('yellow_cards'), false);
  for (const mode of ['passe', 'niveau2']) {
    const db = nouvelleBase(`t29-2b-jaune-${mode}`);
    const r = poser365(db);
    const b1 = ecrire(db, [entreeDe(db, r)]);
    assert.equal(b1.ecrits, 1, mode);
    const cible = lignesDe(db, r.match_key)[0];
    assert.equal(cible.yellow_cards, null, mode);
    db.prepare('UPDATE players SET yellow_cards = 1 WHERE match_key = ? AND side = ? AND player_key = ?').run(r.match_key, cible.side, cible.player_key);
    const changee = lignesDe(db, r.match_key).find((l) => l.side === cible.side && l.player_key === cible.player_key);
    const b = M.retirerJoueurs365(listePour2b(db, r, mode), { database: db, maintenant: PLUS_TARD, mode });
    assert.deepEqual([b.retires, b.refus.length], [1, 0], mode);
    assert.deepEqual([b.gardees, b.retirees], [1, b1.lignes - 1], `${mode} : la ligne au carton jaune (hors de la révision 1) gardée`);
    assert.deepEqual(lignesDe(db, r.match_key), [changee], mode);
    assert.ok(membresDe(db, r.match_key).every((m) => m.ligne_ecrite === 0 && m.empreinte === null), mode);
  }
});

// ------------------------------------------------------------------------------------- I3 (T60) : les matchs prolongés
// Décision 1 : les lignes d'un match prolongé sont écrites, son seul déroulé interdit.
const REP_4888750 = () => feuille(4888750);
test('T60. témoin (2b) : I3 a — RÉEL 4888750 (After ET), rangée afterextra, plan de la feuille : écrit, lignes, events NULL, déroulé « interdit » (décision 1 ; vert par nature)', () => {
  const db = nouvelleBase('t60-2b-prolonge');
  const rep = REP_4888750();
  const r = poser365(db, { rep });
  assert.equal(lire(db, r).reason, 'afterextra');
  const e = entreeDe(db, r, { rep });
  assert.equal(e.plan.etat, 'ecrit');
  assert.equal(e.plan.deroule.etat, 'interdit');
  const b = ecrire(db, [e]);
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0], JSON.stringify(b.refus));
  assert.ok(b.lignes > 0 && lignesDe(db, r.match_key).length === b.lignes);
  assert.equal(lire(db, r).events, null);
  assert.equal(marqueDe(db, r).deroule.etat, 'interdit');
});

/** I3 b : le plan de 4888750, au déroulé fabriqué « ecrit » (sha1 juste) : la porte n'écrit pas le déroulé d'un prolongé. */
const DEROULE_2B = '[{"type":"goal","minute":17,"side":"home"}]';
const auDerouleEcrit2b = (plan) => ({ ...clone2b(plan), deroule: { etat: 'ecrit', texte: DEROULE_2B, sha1: sha1(DEROULE_2B) } });
test('T60. témoin (2b) : I3 b — même rangée afterextra, plan fabriqué au déroulé « ecrit » (sha1 juste) : levée porte-incoherente, tables égales, sans marque (vert par nature)', () => {
  const db = nouvelleBase('t60-2b-incoherente');
  const rep = REP_4888750();
  const r = poser365(db, { rep });
  const e = entreeDe(db, r, { rep });
  const p = auDerouleEcrit2b(e.plan);
  assert.equal(M.fauteDuPlanJoueurs365(p, 1, r.match_key), null, 'le plan passe la relecture : seule la porte refuse');
  const avant = etatDe(db);
  assert.throws(() => ecrire(db, [{ ...e, plan: p }]), /porte-incoherente/);
  assert.equal(etatDe(db), avant);
  assert.equal(marqueDe(db, r), null);
});

test('T60. jumeau (2b) : I3 — ce plan, la rangée remise à reason null (corriger) : écrit, le déroulé posé', () => {
  const db = nouvelleBase('t60-2b-jumeau');
  const rep = REP_4888750();
  const r = poser365(db, { rep });
  const row = lire(db, r);
  const p = auDerouleEcrit2b(entreeDe(db, r, { rep }).plan);
  corriger(db, r, { home: row.home_goals, away: row.away_goals, reason: null });
  assert.equal(lire(db, r).reason, null);
  const b = ecrire(db, [entreeDe(db, r, { plan: p })]);
  assert.deepEqual([b.ecrits, b.refus.length], [1, 0], JSON.stringify(b.refus));
  assert.equal(lire(db, r).events, DEROULE_2B);
});

// ------------------------------------------------------------------------ I5 (T20b, T29) : composition et lignes changées
test('T20b. témoin (2b) : I5 — écrit avec composition, lineups changé ailleurs : retrait en passe, en niveau 2, puis relance : lineups à l’octet, gardesLineups 1, lineups.etat « garde » (passe, relance) (vert par nature)', () => {
  for (const mode of ['passe', 'niveau2', 'relance']) {
    const db = nouvelleBase(`t20b-2b-lineups-${mode}`);
    const r = poser365(db);
    const e1 = entreeDe(db, r);
    assert.equal(e1.plan.lineups.etat, 'ecrit', mode);
    assert.equal(ecrire(db, [e1]).ecrits, 1, mode);
    const ecrite = lire(db, r).lineups;
    const autre = JSON.stringify(JSON.parse(ecrite), null, 1);
    assert.notEqual(autre, ecrite, mode);
    db.prepare('UPDATE matches SET lineups = ? WHERE source_ref = ?').run(autre, r.source_ref);
    let b;
    if (mode === 'relance') {
      const e2 = entreeDe(db, r, { relance: true });
      assert.equal(e2.rangee.lineups, autre, 'la vue garde la composition changée');
      assert.equal(e2.plan.etat, 'ecrit');
      b = ecrire(db, [e2], PLUS_TARD);
      assert.deepEqual([b.ecrits, b.refus.length], [1, 0], `${mode} : ${JSON.stringify(b.refus)}`);
    } else {
      b = M.retirerJoueurs365(listePour2b(db, r, mode), { database: db, maintenant: PLUS_TARD, mode });
      assert.deepEqual([b.retires, b.refus.length], [1, 0], mode);
    }
    assert.equal(lire(db, r).lineups, autre, `${mode} : la composition changée ailleurs, à l’octet`);
    assert.equal(b.gardesLineups, 1, mode);
    if (mode === 'niveau2') assert.equal(marqueDe(db, r), null, mode);
    else assert.equal(marqueDe(db, r).lineups.etat, 'garde', mode);
  }
});

test('T20b. jumeau (2b) : I5 — composition inchangée : retrait en passe, puis en niveau 2 : lineups NULL, gardesLineups 0', () => {
  for (const mode of ['passe', 'niveau2']) {
    const db = nouvelleBase(`t20b-2b-lineups-jumeau-${mode}`);
    const r = poser365(db);
    assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1, mode);
    assert.notEqual(lire(db, r).lineups, null, mode);
    const b = M.retirerJoueurs365(listePour2b(db, r, mode), { database: db, maintenant: PLUS_TARD, mode });
    assert.deepEqual([b.retires, b.gardesLineups, b.refus.length], [1, 0, 0], mode);
    assert.equal(lire(db, r).lineups, null, mode);
    if (mode === 'passe') assert.equal(marqueDe(db, r).lineups.etat, 'retire', mode);
  }
});

test('T29. témoin (2b) : I5 — une ligne d’E2b effacée ailleurs : retrait en passe : absentes 1, retirees = lignes - 1, gardees 0 (vert par nature)', () => {
  const db = nouvelleBase('t29-2b-absente');
  const r = poser365(db);
  const b1 = ecrire(db, [entreeDe(db, r)]);
  assert.equal(b1.ecrits, 1);
  const cible = lignesDe(db, r.match_key)[0];
  db.prepare('DELETE FROM players WHERE match_key = ? AND side = ? AND player_key = ?').run(r.match_key, cible.side, cible.player_key);
  const b = M.retirerJoueurs365(listePour2b(db, r, 'passe'), { database: db, maintenant: PLUS_TARD });
  assert.deepEqual([b.retires, b.absentes, b.retirees, b.gardees, b.refus.length], [1, 1, b1.lignes - 1, 0, 0]);
  assert.deepEqual(lignesDe(db, r.match_key), []);
});

// ------------------------------------------------------------------------------------- I6 (T9) : les annulations du retrait
test('T9. témoin (2b) : I6 — écrit, score corrigé, meta.rev 6 : retrait en passe, puis en niveau 2 : porte-fermee, tables égales ; idem sous enTransaction (BEGIN IMMEDIATE de l’essai, puis COMMIT) (vert par nature)', () => {
  const db = nouvelleBase('t9-2b-rev');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  scoreCorrige2b(db, r);
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(r.source_ref);
  const x = [{ source_ref: r.source_ref, match_key: r.match_key }];
  const avant = etatDe(db);
  for (const mode of ['passe', 'niveau2']) {
    for (const enTransaction of [false, true]) {
      const quoi = `${mode}${enTransaction ? ', sous enTransaction' : ''}`;
      if (enTransaction) db.exec('BEGIN IMMEDIATE');
      const { bilan: b, erreur } = retirerSousTry2b(db, x, { maintenant: PLUS_TARD, mode, enTransaction });
      if (enTransaction) {
        try {
          db.exec(erreur ? 'ROLLBACK' : 'COMMIT');
        } catch {
          /* déjà close */
        }
      }
      assert.equal(levee2b(erreur), null, quoi);
      assert.deepEqual(b.refus.map((y) => y.motif), ['porte-fermee'], quoi);
      assert.deepEqual([b.retires, b.retirees], [0, 0], quoi);
      assert.equal(etatDe(db), avant, `${quoi} : tables égales`);
    }
  }
});

test('T9. témoin (2b) : I6 — [rangée absente, rangée valide] en un appel (passe, puis niveau 2) : rangee-absente, la 2e retirée (vert par nature)', () => {
  for (const mode of ['passe', 'niveau2']) {
    const db = nouvelleBase(`t9-2b-absente-${mode}`);
    const r = poser365(db);
    assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1, mode);
    scoreCorrige2b(db, r);
    const liste = [{ source_ref: '365:4732699', match_key: 'absente' }, { source_ref: r.source_ref, match_key: r.match_key }];
    const { bilan: b, erreur } = retirerSousTry2b(db, liste, { maintenant: PLUS_TARD, mode });
    assert.equal(levee2b(erreur), null, mode);
    assert.deepEqual(b.refus.map((y) => [y.source_ref, y.motif]), [['365:4732699', 'rangee-absente']], mode);
    assert.equal(b.retires, 1, mode);
    assert.deepEqual(lignesDe(db, r.match_key), [], mode);
  }
});

test('T9. jumeau (2b) : I6 — sans meta.rev : retiré (passe, niveau 2, chacun seul puis sous enTransaction)', () => {
  for (const mode of ['passe', 'niveau2']) {
    for (const enTransaction of [false, true]) {
      const quoi = `${mode}${enTransaction ? ', sous enTransaction' : ''}`;
      const db = nouvelleBase(`t9-2b-jumeau-${mode}-${enTransaction ? 'tx' : 'seul'}`);
      const r = poser365(db);
      assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1, quoi);
      scoreCorrige2b(db, r);
      if (enTransaction) db.exec('BEGIN IMMEDIATE');
      const { bilan: b, erreur } = retirerSousTry2b(db, [{ source_ref: r.source_ref, match_key: r.match_key }], { maintenant: PLUS_TARD, mode, enTransaction });
      if (enTransaction) {
        try {
          db.exec(erreur ? 'ROLLBACK' : 'COMMIT');
        } catch {
          /* déjà close */
        }
      }
      assert.equal(levee2b(erreur), null, quoi);
      assert.deepEqual([b.retires, b.refus.length], [1, 0], quoi);
      assert.deepEqual(lignesDe(db, r.match_key), [], quoi);
    }
  }
});

// ------------------------------------------------------------------------------------- I7 (T58) : la ligne écrite, relue
test('T58. témoin (2b) : I7 — plan réel au le LE, écrit à PLUS_TARD : chaque ligne relue égale à sa ligne du plan, colonne par colonne (side et les 17 de la révision 1) ; ecrit_le des membres PLUS_TARD (vert par nature)', () => {
  assert.equal(COLONNES_REV1_2B.length, 17, COLONNES_REV1_2B.join(', '));
  const db = nouvelleBase('t58-2b-colonnes');
  const r = poser365(db);
  const e = entreeDe(db, r);
  assert.ok(e.plan.lignesFeuille.every((m) => m.ecrit_le === LE), 'le plan est au le LE');
  const b = ecrire(db, [e], PLUS_TARD);
  assert.deepEqual([b.ecrits, b.lignes], [1, e.plan.lignesPlayers.length]);
  for (const l of e.plan.lignesPlayers) {
    const relue = db.prepare('SELECT * FROM players WHERE match_key = ? AND side = ? AND player_key = ?').get(r.match_key, l.side, l.player_key);
    assert.ok(relue, l.player_id);
    for (const c of ['side', ...COLONNES_REV1_2B]) assert.equal(relue[c], l[c] ?? null, `${l.player_id} : ${c}`);
  }
  const membres = membresDe(db, r.match_key);
  assert.equal(membres.length, e.plan.lignesFeuille.length);
  assert.ok(membres.every((m) => m.ecrit_le === PLUS_TARD), JSON.stringify([...new Set(membres.map((m) => m.ecrit_le))]));
});

test('T58. témoin (2b) : I7 — un membre à empreinte fausse dans le plan : écrit, ecartsEmpreinte 1, l’empreinte relue posée (vert par nature)', () => {
  const db = nouvelleBase('t58-2b-ecart');
  const r = poser365(db);
  const e = entreeDe(db, r);
  const p = clone2b(e.plan);
  const k = p.lignesFeuille.findIndex((m) => m.empreinte !== null);
  assert.ok(k >= 0);
  const juste = p.lignesFeuille[k].empreinte;
  p.lignesFeuille[k].empreinte = sha1('empreinte fausse');
  assert.equal(M.fauteDuPlanJoueurs365(p, 1, r.match_key), null);
  const b = ecrire(db, [{ ...e, plan: p }]);
  assert.deepEqual([b.ecrits, b.ecartsEmpreinte, b.refus.length], [1, 1, 0]);
  const m = membresDe(db, r.match_key).find((x) => x.side === p.lignesFeuille[k].side && x.membre_id === p.lignesFeuille[k].membre_id);
  assert.deepEqual([m.ligne_ecrite, m.empreinte], [1, juste]);
});

test('T58. jumeau (2b) : I7 — le plan réel tel quel : ecartsEmpreinte 0', () => {
  const db = nouvelleBase('t58-2b-jumeau');
  const r = poser365(db);
  const b = ecrire(db, [entreeDe(db, r)], PLUS_TARD);
  assert.deepEqual([b.ecrits, b.ecartsEmpreinte], [1, 0]);
});

// ------------------------------------------------------------------------------------------ m3 (T10) : R51 après retrait
test('T10. témoin (2b) : m3 — écrit, goals + 1 sur une ligne ailleurs, relance : joueurs-deja-la (la marque seule), retirees = lignes - 1, gardees 1, updated_at = maintenant (vert par nature)', () => {
  const db = nouvelleBase('t10-2b-m3');
  const r = poser365(db);
  const b1 = ecrire(db, [entreeDe(db, r)]);
  assert.equal(b1.ecrits, 1);
  const cible = lignesDe(db, r.match_key).find((l) => l.goals !== null);
  assert.ok(cible, 'une ligne jouée');
  db.prepare('UPDATE players SET goals = goals + 1 WHERE match_key = ? AND side = ? AND player_key = ?').run(r.match_key, cible.side, cible.player_key);
  const changee = lignesDe(db, r.match_key).find((l) => l.side === cible.side && l.player_key === cible.player_key);
  const e = entreeDe(db, r, { relance: true });
  assert.equal(e.plan.etat, 'ecrit');
  const b = ecrire(db, [e], PLUS_TARD);
  assert.deepEqual(b.refus.map((x) => [x.motif, x.marque]), [['joueurs-deja-la', true]]);
  assert.deepEqual([b.ecrits, b.lignes, b.membres], [0, 0, 0]);
  assert.deepEqual([b.retirees, b.gardees], [b1.lignes - 1, 1]);
  assert.deepEqual(lignesDe(db, r.match_key), [changee]);
  assert.equal(lire(db, r).updated_at, PLUS_TARD);
  assert.deepEqual([marqueDe(db, r).etat, marqueDe(db, r).motif], ['refus', 'joueurs-deja-la']);
});

// ---------------------------------------------------------------------------------------- m10 (T54) : le vrai texte
test('T54. témoin (2b) : m10 — le vrai texte, sur une base : porteRetraitNiveau2 passe chacun des quatre contrôles ; rangerExtrait refuse meta.rev, un contrôle NULL, un autre source_ref, un autre match_key (vert par nature)', () => {
  for (const v of ['espn', 'non-controle', 'corrige', 'divergent']) {
    assert.equal(jouer(M.SQL_JOUEURS_365.porteRetraitNiveau2, `2b-n2-${v}`, { controle: v, events: 'E2B' }, (r) => retrait(r).slice(1)).changes, 1, `porteRetraitNiveau2 : ${v} permis`);
  }
  const extrait = (r, sref, mk) => [r.match_key, r.gameId, LUE, 1, sha1('{}'), '{}', sref, mk];
  for (const [nom, s, params] of [
    ['meta-rev', { rev: true }, (r) => extrait(r, r.source_ref, r.match_key)],
    ['controle-null', { controle: null }, (r) => extrait(r, r.source_ref, r.match_key)],
    ['source-ref', {}, (r) => extrait(r, '365:1', r.match_key)],
    ['match-key', {}, (r) => extrait(r, r.source_ref, 'une-autre-cle')]
  ]) {
    const { db, r } = scene(`2b-x-${nom}`, s);
    assert.equal(Number(db.prepare(M.SQL_JOUEURS_365.rangerExtrait).run(...params(r)).changes), 0, `rangerExtrait : ${nom} refusé`);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM extraits_joueurs365').get().n, 0, nom);
  }
});

// ---------------------------------------------------------------------------------------- m11 (T63) : fotmob_id
test('T63. témoin (2b) : m11 — écrite, fotmob_id posé, score corrigé : hors de la liste du retrait (vert par nature)', () => {
  const db = nouvelleBase('t63-2b-fotmob');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  db.prepare("UPDATE matches SET fotmob_id = '4800999' WHERE source_ref = ?").run(r.source_ref);
  scoreCorrige2b(db, r);
  assert.deepEqual(M.listeARetirerJoueurs365({ database: db }), []);
});

test('T63. jumeau (2b) : m11 — sans fotmob_id : dans la liste (score-corrige)', () => {
  const db = nouvelleBase('t63-2b-fotmob-jumeau');
  const r = poser365(db);
  assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
  scoreCorrige2b(db, r);
  assert.deepEqual(M.listeARetirerJoueurs365({ database: db }).map((x) => [x.match_key, x.motif]), [[r.match_key, 'score-corrige']]);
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
test('R2b-11. témoin (2b) : m13 — les bases de cet essai dans un dossier base-magasin-<17 chiffres> d’essais-tmp\\e2b1 (le préfixe)', () => {
  assert.match(path.basename(DOSSIER), /^base-magasin-\d{17}$/);
});

test('R2b-11. jumeau (2b) : m13 — la regex du dossier (dossierAccepte) accepte le nom de cet essai, refuse celui de joueurs365Outils (base-outils-<17 chiffres>)', () => {
  const re = regexDuDossier2b(TEXTE_DE_L_ESSAI_2B);
  assert.equal(re.test(path.basename(DOSSIER)), true, String(re));
  assert.equal(re.test(`base-outils-${HORODATAGE}`), false, String(re));
});

// ======================================= Lot E2b-2c (consigne e2b/consignes/C-2-amendement-B.md, 24/12/2026) : part M
// Écrits au temps (a), JAMAIS lancés par l'agent (ils ouvrent des bases : l'orchestrateur, temps (b) et (d)). Aucun rouge
// attendu au départ (MSDB 76b6eebc…, M 5100cd63…) : n° 1 (T63), n° 7 (T19) et n° 10 (T9) sont verts par nature, rougis
// par leurs mutants (la garde de R2b-6, l. 4228, à if (false) ; 'refus' ajouté à ETATS_SANS_ESSAIS_JOUEURS365, l. 3798 ;
// annuler() ôté de la rangée absente, l. 4243). n° 1 rouge par isTransaction (le Node de l'essai) : question 1 de
// l'amendement B (§ 7). n° 8 : un mutant seul (T10, l. 1375). § 1 : tout appel du magasin est sous try/catch, la levée
// affirmée nulle : un rouge est toujours une ASSERTION.
/** Un appel du magasin (ou une mise en place qui l'appelle) sous try/catch, la levée affirmée nulle ; rend sa valeur. */
function sansLevee2c(quoi, f) {
  let valeur;
  let erreur = null;
  try {
    valeur = f();
  } catch (e) {
    erreur = e;
  }
  assert.equal(levee2b(erreur), null, `${quoi} : une levée au lieu d’un résultat`);
  return valeur;
}
/** Une base neuve, la rangée de la feuille réelle écrite, puis son score corrigé (la liste du retrait la prend). */
function ecriteEtCorrigee2c(nom) {
  return sansLevee2c(`${nom} : mise en place`, () => {
    const db = nouvelleBase(nom);
    const r = poser365(db);
    const b = ecrire(db, [entreeDe(db, r)]);
    assert.equal(b.ecrits, 1, JSON.stringify(b.refus));
    scoreCorrige2b(db, r);
    return { db, r };
  });
}

// ---------------------------------------------------------------------------- n° 1 (m5) : R2b-6 sur une vraie base (T63)
test('T63. témoin (2c) : n° 1 (m5) — base neuve, écrite, score corrigé ; retrait en niveau 2 sous enTransaction SANS BEGIN : TypeError « enTransaction sur une base hors transaction », tables égales ; isTransaction booléen sur ce Node (vert par nature)', (t) => {
  const { db, r } = ecriteEtCorrigee2c('t63-2c-hors-transaction');
  t.diagnostic(`process.version ${process.version}`);
  t.diagnostic(`typeof db.isTransaction ${typeof db.isTransaction}`);
  assert.equal(typeof db.isTransaction, 'boolean', `isTransaction « ${typeof db.isTransaction} » sur Node ${process.version} : R2b-6 y est muette (amendement B, § 7, question 1)`);
  const avant = etatDe(db);
  const { bilan, erreur } = retirerSousTry2b(db, [{ source_ref: r.source_ref, match_key: r.match_key }], { maintenant: PLUS_TARD, mode: 'niveau2', enTransaction: true });
  assert.equal(bilan, null, `un retrait fait hors transaction : ${JSON.stringify(bilan)}`);
  assert.ok(erreur instanceof TypeError, `TypeError attendue : ${levee2b(erreur)}`);
  assert.match(erreur.message, /enTransaction sur une base hors transaction/);
  assert.equal(etatDe(db), avant, 'tables égales');
});

// ------------------------------------------------------------- n° 7 (m11) : l'arrêt de la reprise après deux refus (T19)
const UN_JOUR_APRES_2C = new Date(Date.parse(ENCORE_PLUS_TARD) + 86_400_000).toISOString();
test('T19. témoin (2c) : n° 7 (m11) — le chemin de T19 (2b) jusqu’au refus essais 1 (ENCORE_PLUS_TARD), puis le même plan (entreeDe) écrit 24 h après : refus, essais 2 ; aReprendreJoueurs365 faux 24 h plus tard (vert par nature)', () => {
  const { db, r } = sansLevee2c('mise en place', () => {
    const db = nouvelleBase('t19-2c-deux-refus');
    const r = poser365(db);
    assert.equal(ecrire(db, [entreeDe(db, r)]).ecrits, 1);
    const row = lire(db, r);
    corriger(db, r, { home: row.home_goals + 1, away: row.away_goals + 1, reason: row.reason });
    const b = M.retirerJoueurs365(M.listeARetirerJoueurs365({ database: db }), { database: db, maintenant: PLUS_TARD });
    assert.deepEqual([b.retires, b.refus.length], [1, 0]);
    return { db, r };
  });
  assert.equal(marqueDe(db, r).etat, 'retire');
  const e1 = sansLevee2c('entrée 1', () => entreeDe(db, r));
  assert.deepEqual([e1.plan.etat, e1.plan.motif], ['refus', 'score-different']);
  const b1 = sansLevee2c('écriture 1', () => ecrire(db, [e1], ENCORE_PLUS_TARD));
  assert.deepEqual([b1.marques, b1.refus.length], [1, 0]);
  const m1 = marqueDe(db, r);
  assert.deepEqual([m1.etat, m1.motif, m1.essais, m1.le], ['refus', 'score-different', 1, ENCORE_PLUS_TARD]);
  // Le même plan, écrit 24 h après : la marque d'avant « refus » compte (elle n'est pas dans ETATS_SANS_ESSAIS_JOUEURS365).
  const e2 = sansLevee2c('entrée 2', () => entreeDe(db, r));
  assert.deepEqual([e2.plan.etat, e2.plan.motif], ['refus', 'score-different']);
  const b2 = sansLevee2c('écriture 2', () => ecrire(db, [e2], UN_JOUR_APRES_2C));
  assert.deepEqual([b2.marques, b2.refus.length], [1, 0]);
  const m2 = marqueDe(db, r);
  assert.deepEqual([m2.etat, m2.motif, m2.le], ['refus', 'score-different', UN_JOUR_APRES_2C]);
  assert.equal(m2.essais, 2, `essais ${m2.essais} : une marque d’avant « refus » compte (n° 7, l. 3798)`);
  const vue = sansLevee2c('vue', () => vueDe(db, r).vue);
  const reprise = sansLevee2c('reprise', () => J.aReprendreJoueurs365(m2, vue, { maintenantMs: Date.parse(UN_JOUR_APRES_2C) + 86_400_000 }));
  assert.equal(reprise, false, 'plus reprise après deux refus');
});

// -------------------------------------------------------------- n° 10 (m14) : aucune transaction laissée ouverte (T9)
/** BEGIN IMMEDIATE puis ROLLBACK sur la base, sous try : null, ou la levée (une transaction restée ouverte). */
function transactionLibre2c(db) {
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('ROLLBACK');
    return null;
  } catch (erreur) {
    return levee2b(erreur);
  }
}
const ABSENTE_2C = Object.freeze({ source_ref: '365:4732699', match_key: 'absente' });
test('T9. témoin (2c) : n° 10 (m14) — [rangée valide, rangée absente] en un appel (passe, puis niveau 2) : la 1re retirée, rangee-absente ; puis BEGIN IMMEDIATE et ROLLBACK sans levée (vert par nature)', () => {
  for (const mode of ['passe', 'niveau2']) {
    const { db, r } = ecriteEtCorrigee2c(`t9-2c-valide-absente-${mode}`);
    const { bilan: b, erreur } = retirerSousTry2b(db, [{ source_ref: r.source_ref, match_key: r.match_key }, { ...ABSENTE_2C }], { maintenant: PLUS_TARD, mode });
    assert.equal(levee2b(erreur), null, mode);
    assert.equal(b.retires, 1, mode);
    assert.deepEqual(b.refus.map((y) => [y.source_ref, y.motif]), [[ABSENTE_2C.source_ref, 'rangee-absente']], mode);
    assert.deepEqual(lignesDe(db, r.match_key), [], `${mode} : la 1re retirée`);
    assert.equal(transactionLibre2c(db), null, `${mode} : une transaction restée ouverte après la rangée absente`);
  }
});

test('T9. jumeau (2c) : n° 10 — [rangée valide] seule (passe, puis niveau 2) : retirée ; BEGIN IMMEDIATE et ROLLBACK sans levée', () => {
  for (const mode of ['passe', 'niveau2']) {
    const { db, r } = ecriteEtCorrigee2c(`t9-2c-valide-seule-${mode}`);
    const { bilan: b, erreur } = retirerSousTry2b(db, [{ source_ref: r.source_ref, match_key: r.match_key }], { maintenant: PLUS_TARD, mode });
    assert.equal(levee2b(erreur), null, mode);
    assert.deepEqual([b.retires, b.refus.length], [1, 0], mode);
    assert.deepEqual(lignesDe(db, r.match_key), [], mode);
    assert.equal(transactionLibre2c(db), null, mode);
  }
});
