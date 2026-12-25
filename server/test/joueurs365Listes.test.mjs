/**
 * joueurs365Listes.test.mjs — lot E2b-3 (23/12/2026 ; consigne e2b/consignes/C-3-E2b-3.md, liste L, T86 ; R89 ; § 6.6) :
 * les lectures de l'étape `joueurs365` (server/src/data/sources365/listesJoueurs365.js) SUR DES BASES SQLITE NEUVES.
 * Essai à base : écrit par l'agent du lot E2b-3 SANS être lancé ; lancé par l'orchestrateur SEUL, depuis le dossier du
 * code de la piste p-365 :
 *   NODE_OPTIONS=--import=file:///C:/Users/PC/CoteMaster/bac-a-sable/pistes/p-365/essais-tmp/cal/garde-paris.mjs node --test server/test/joueurs365Listes.test.mjs
 * Les bases (une par essai) sont créées dans <piste>\essais-tmp\e2b4\base-listes-<horodatage à la ms>\, puis effacées
 * (chemin absolu vérifié sous essais-tmp\e2b4). L'essai REFUSE DE DÉMARRER si ce dossier n'est pas sous
 * %USERPROFILE%\CoteMaster\bac-a-sable (modèle : joueurs365Magasin.test.mjs:24-48). Jamais la vraie base, ni une copie.
 * MATCH_STATS_DB vise un fichier du dossier, jamais créé ; aucun réseau (`fetch` lève).
 * Rangées : ecrireRangees365 (365, à partir de DEBUT_365) et upsertMatches (FotMob, meta.rev 6) ; joueurs par
 * ecrireJoueurs365 sur la feuille RÉELLE 4732616 de data/fixtures/365 (lue seulement ; sa date posée au 19/12 et
 * l'effectif FotMob FABRIQUÉS, comme joueurs365Magasin.test.mjs:80-83 et :666) ; extraits par rangerExtraitJoueurs365.
 * Ce qui est FABRIQUÉ par une instruction SQL sur la base neuve (une garde à la fois : autre source_ref, meta.rev posé,
 * contrôle divergent ; deux lignes `players` sur une rangée 365 ; les fusions) est dit à côté.
 * Mutants (porte nue, correction 25 : chaque garde ôtée seule laisse passer sa rangée) : essais-tmp/e2b3/mutants-e2b3-listes.json.
 * Lot E2b-3b (23/12/2026 ; C-3-amendement-A § 3, mineur 8) : trois `T86. témoin (3b)` à la fin (nonRelies sans refus ni
 * retire, l'athlète affirmé sans `if` ; aEcritDepuis ; l'ordre par coup d'envoi ; un extrait sans rangée), écrits par
 * l'agent sans être lancés ; mutants : essais-tmp/e2b3b/mutants-e2b3b-listes.json.
 * Lot E2b-3c (23/12/2026 ; C-3-amendement-B, décision 6) : le dossier des bases passe d'essais-tmp\e2b3 à essais-tmp\e2b3c
 * (le dossier seul : rien d'autre ne change).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
const ESSAIS = path.join(path.dirname(CODE), 'essais-tmp', 'e2b4'); // Lot E2b-4 (C-4-amendement-A § 4.4) : e2b3c → e2b4
// L'horodatage à la milliseconde : deux lancements de suite (les mutants) n'ont jamais le même dossier.
const HORODATAGE = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
const DOSSIER = path.join(ESSAIS, `base-listes-${HORODATAGE}`);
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
  && /^base-listes-\d{17}$/.test(path.basename(DOSSIER)) && !/onedrive/i.test(DOSSIER);
// LE REFUS DE DÉMARRER, avant tout import du magasin : ailleurs, ce pourrait être la vraie base.
if (!dossierAccepte()) throw new Error(`joueurs365Listes refuse de démarrer : ${DOSSIER} n'est pas un dossier base-listes-<horodatage> d'essais-tmp\\e2b4 sous ${BAC}`);
globalThis.fetch = async () => {
  throw new Error('joueurs365Listes.test : aucun réseau');
};
const JAMAIS = path.join(DOSSIER, 'jamais-ouverte.db');
process.env.MATCH_STATS_DB = JAMAIS;

const M = await import('../src/data/db/matchStatsDb.js');
const J = await import('../src/data/sources365/joueurs365.js');
const LJ = await import('../src/data/sources365/listesJoueurs365.js');
// La référence de R89 pour fusions() (C-3 § 15) : lue par l'essai seulement, jamais par le code de l'étape.
const LD = await import('../src/data/joueurs/lectureDesJoueurs.js');
const { finDeMatch365 } = await import('../src/data/sources365/finsDeMatch.js');

const FEUILLES = path.join(CODE, 'server', 'data', 'fixtures', '365');
const LE = '2026-12-22T10:00:00.000Z';
const LUE = '2026-12-22T09:00:00.000Z';
const DEPUIS = '2026-12-10';
const CAMPS = ['home', 'away'];
const CLUB = 'fotmob-9877';
const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');

// ------------------------------------------------------------------------------------------- la feuille, en mémoire
const REP = JSON.parse(fs.readFileSync(path.join(FEUILLES, 'feuille-4732616.json'), 'utf8'));
// FABRIQUÉ (comme joueurs365Magasin.test.mjs:666) : la feuille réelle posée au 19/12, à la même heure, pour la placer dans la liste.
const HEURE_DU_MATCH = ((Date.parse(REP.game.startTime) % 86_400_000) + 86_400_000) % 86_400_000;
REP.game.startTime = new Date(Date.parse('2026-12-19T00:00:00.000Z') + HEURE_DU_MATCH).toISOString();
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const membresDuCamp = (rep, side) => camp(rep, side).lineups.members;
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
const compo = (rep, id) => CAMPS.flatMap((s) => membresDuCamp(rep, s)).find((m) => m.id === id);
/** L'effectif FotMob FABRIQUÉ (joueurs365Magasin.test.mjs:80-83) : chaque membre sauf l'entraîneur ; `sans` : ids ôtés. */
const lignesDuCamp = (rep, side, sans = []) => membresDuCamp(rep, side).filter((lm) => lm.statusText !== 'Management' && !sans.includes(lm.id))
  .map((lm) => ({ player_id: `fotmob-9${lm.id}`, name: fiche(rep, lm.id)?.name ?? null, shirt_number: fiche(rep, lm.id)?.jerseyNumber ?? null, date: '2026-11-01' }));
const effectifsDe = (rep, sans = []) => ({ home: lignesDuCamp(rep, 'home', sans), away: lignesDuCamp(rep, 'away', sans) });
const estCsc = (e) => e.eventType?.subTypeId === 2 || /own\s*goal/i.test(String(e.eventType?.subTypeName ?? ''));
const premierButeur = (rep) => rep.game.events.find((e) => e.eventType?.id === 1 && !estCsc(e) && compo(rep, e.playerId))?.playerId;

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

/** La rangée « 365: » de la feuille (joueurs365Magasin.test.mjs:133-148). */
function poser365(db) {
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
  const b = M.ecrireRangees365([{ verdict: 'espn', rangee }], { database: db });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${g.id}`, gameId: Number(g.id), date };
}
/** Une rangée « 365: » sans feuille (joueurs365Magasin.test.mjs:150-161), ids des clubs et verdict au choix. */
function poserRangee(db, { gameId, date, home, away, homeId = `fotmob-7${gameId}`, awayId = `fotmob-6${gameId}`, verdict = 'espn' }) {
  const match_key = M.cleParLesNoms365(date, home, away);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league: 'Serie A', home_name: home, away_name: away, home_id: homeId, away_id: awayId,
    fotmob_id: null, home_goals: 1, away_goals: 0, updated_at: '2026-12-04T10:00:00.000Z', events: null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T19:30:00.000Z`, leagueKey: 'ITA|Serie A', round: '14', reason: null, noSheet: true, controle: verdict, source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: verdict
  };
  const b = M.ecrireRangees365([{ verdict, rangee }], { database: db });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${gameId}`, gameId, date };
}
/** Une rangée FotMob (meta.rev 6) et ses joueurs, par upsertMatches (joueurs365Magasin.test.mjs:163-171). */
function poserFotmob(db, { date, home, away, homeId, awayId, fotmobId, joueursHome = [], joueursAway = [] }) {
  M.upsertMatches([{
    date, league: 'Serie B', homeName: home, awayName: away, homeId, awayId, fotmobId, homeGoals: 2, awayGoals: 1,
    meta: { rev: 6, kickoff: `${date}T19:30:00.000Z`, reason: null, leagueKey: 'ITA|Serie B', round: '15' },
    events: [{ type: 'goal', minute: 12, side: 'home' }], sources: [`https://www.fotmob.com/match/${fotmobId}`],
    players: { home: joueursHome, away: joueursAway }
  }], { database: db });
  return db.prepare('SELECT match_key FROM matches WHERE fotmob_id = ?').get(fotmobId).match_key;
}
/** L'entrée de l'écrivain sur la vue de la rangée (joueurs365Magasin.test.mjs:181-196). */
function entreeDe(db, r, { sans = [] } = {}) {
  const row = { ...db.prepare("SELECT match_key, source_ref, date, league, home_goals, away_goals, controle, events, lineups, json_extract(meta, '$.reason') AS reason, json_extract(meta, '$.joueurs365') AS joueurs365 FROM matches WHERE source_ref = ?").get(r.source_ref) };
  const rangee = { matchKey: row.match_key, gameId: Number(row.source_ref.slice(4)), league: row.league, date: row.date, score: { home: row.home_goals, away: row.away_goals },
    reason: row.reason ?? null, controle: row.controle, events: row.events ?? null, lineups: row.lineups ?? null };
  const vue = M.rangeeApresRetraitJoueurs365(rangee, typeof row.joueurs365 === 'string' ? JSON.parse(row.joueurs365) : null);
  const ex = J.extraireFeuille365(REP);
  const plan = J.traduireFeuille365(ex.extrait, { rangee: vue, effectifs: effectifsDe(REP, sans), corrections: J.lireCorrections([], new Map()), fusions: new Map(), nomsFotmob: new Map(), le: LE, revision: 1 });
  return { source_ref: row.source_ref, match_key: row.match_key, gameId: Number(row.source_ref.slice(4)), revision: 1, lueLe: LUE, plan, rangee: vue, marqueAvant: row.joueurs365 ?? null, relance: false };
}
const extraitDe = (r, lueLe) => ({ source_ref: r.source_ref, match_key: r.match_key, gameId: r.gameId, revision: 1, lueLe, texte: '{"e":1}', sha1: sha1('{"e":1}') });
const tout = (db, sql) => db.prepare(sql).all().map((x) => ({ ...x }));
/** L'empreinte des tables que les lectures pourraient toucher (R89 : lecture seule). */
const etatDe = (db) => sha1(JSON.stringify([tout(db, 'SELECT * FROM matches ORDER BY match_key'), tout(db, 'SELECT * FROM players ORDER BY match_key, side, player_key'),
  tout(db, 'SELECT * FROM feuilles_joueurs365 ORDER BY match_key, side, membre_id'), tout(db, 'SELECT * FROM extraits_joueurs365 ORDER BY match_key'), tout(db, 'SELECT * FROM people_merges ORDER BY from_id')]));
const brut = (db, mk) => ({ ...db.prepare("SELECT match_key, source_ref, date, league, home_goals, away_goals, controle, home_id, away_id, events, lineups, json_extract(meta, '$.reason') AS reason, json_extract(meta, '$.kickoff') AS kickoff, json_extract(meta, '$.joueurs365') AS joueurs365 FROM matches WHERE match_key = ?").get(mk) });

// ==================================================================================================== T86 (R89)
test('T86. liste : nos rangées seules (ni FotMob, ni autre source, ni meta.rev, ni divergent, ni d’avant depuis), dans l’ordre, marque = le texte, aExtrait ; rangee entière ; nonRelies (le membre sans player_id seul) ; aEcritDepuis ; extraitsVieux ; tables égales avant et après', () => {
  const db = nouvelleBase('t86-liste');
  const a = poserRangee(db, { gameId: 4900101, date: '2026-12-20', home: 'Alfa Uno', away: 'Beta Uno' });
  const b = poserRangee(db, { gameId: 4900102, date: '2026-12-18', home: 'Gamma Due', away: 'Delta Due', verdict: 'non-controle' });
  const c = poserRangee(db, { gameId: 4900103, date: '2026-12-18', home: 'Epsilon Tre', away: 'Zeta Tre', verdict: 'corrige' });
  const w = poser365(db);
  assert.equal(w.date, '2026-12-19');
  // FABRIQUÉ (joueurs365Magasin.test.mjs:424) : le premier buteur hors de l'effectif → plan retenu, membres écrits, lui sans player_id.
  const e = entreeDe(db, w, { sans: [premierButeur(REP)] });
  assert.equal(e.plan.etat, 'retenu');
  assert.equal(M.ecrireJoueurs365([e], { database: db, maintenant: LE }).retenus, 1);
  // Les gardes de la liste, chacune SEULE à écarter sa rangée (porte nue, correction 25).
  const x1 = poserRangee(db, { gameId: 4900104, date: '2026-12-17', home: 'Eta Quattro', away: 'Theta Quattro' });
  db.prepare('UPDATE matches SET source_ref = ? WHERE match_key = ?').run('autre:4900104', x1.match_key); // FABRIQUÉ : une autre source
  const x2 = poserRangee(db, { gameId: 4900105, date: '2026-12-16', home: 'Iota Cinque', away: 'Kappa Cinque' });
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(x2.source_ref); // FABRIQUÉ : touchée par FotMob
  const x3 = poserRangee(db, { gameId: 4900106, date: '2026-12-15', home: 'Lambda Sei', away: 'Mu Sei' });
  db.prepare(M.SQL_365.controle).run('divergent', 'divergent', x3.source_ref, x3.match_key);
  const x4 = poserRangee(db, { gameId: 4900107, date: '2026-12-05', home: 'Nu Sette', away: 'Xi Sette' });
  const f = poserFotmob(db, { date: '2026-12-16', home: 'Omicron', away: 'Pi', homeId: 'fotmob-9001', awayId: 'fotmob-9002', fotmobId: '4800001', joueursHome: [{ name: 'Joueur Domicile', playerId: 'fotmob-101' }] });
  // Les extraits : celui de b (récent), celui de x4 (vieux).
  assert.equal(M.rangerExtraitJoueurs365(extraitDe(b, LUE), { database: db }).range, 1);
  assert.equal(M.rangerExtraitJoueurs365(extraitDe(x4, '2026-12-06T10:00:00.000Z'), { database: db }).range, 1);

  const avant = etatDe(db);
  const L = LJ.listesJoueurs365(db);
  assert.ok(Object.isFrozen(L));
  const liste = L.liste({ depuis: DEPUIS });
  assert.deepEqual(liste.map((r) => r.matchKey), [a.match_key, w.match_key, ...[b.match_key, c.match_key].sort()], 'nos rangées seules, date et coup d’envoi décroissants puis match_key');
  for (const x of [x1, x2, x3, x4]) assert.ok(!liste.some((r) => r.matchKey === x.match_key), x.match_key);
  assert.ok(!liste.some((r) => r.matchKey === f), 'aucune rangée FotMob');
  // La forme de R89 : celle de contexte.rangee sans events ni lineups, plus source_ref, kickoff, ids, marque, aExtrait.
  for (const x of [a, b, c, w]) {
    const row = brut(db, x.match_key);
    assert.deepEqual(liste.find((y) => y.matchKey === x.match_key), {
      matchKey: x.match_key, gameId: x.gameId, league: row.league, date: row.date, score: { home: row.home_goals, away: row.away_goals }, reason: row.reason ?? null,
      controle: row.controle, source_ref: x.source_ref, kickoff: row.kickoff, home_id: row.home_id, away_id: row.away_id, marque: row.joueurs365 ?? null, aExtrait: x === b
    }, x.match_key);
  }
  assert.deepEqual(liste.map((r) => r.controle).sort(), ['corrige', 'espn', 'espn', 'non-controle']);
  const mw = liste.find((r) => r.matchKey === w.match_key).marque;
  assert.equal(typeof mw, 'string', 'marque = le texte de meta.joueurs365');
  assert.deepEqual([JSON.parse(mw).etat, JSON.parse(mw).le], ['retenu', LE]);
  assert.deepEqual(liste.filter((r) => r.matchKey !== w.match_key).map((r) => r.marque), [null, null, null]);
  // rangee : la forme entière, events et lineups compris ; une autre source_ref : null.
  const rw = brut(db, w.match_key);
  assert.notEqual(rw.events, null, 'le plan retenu écrit son déroulé');
  assert.deepEqual(L.rangee({ source_ref: w.source_ref, match_key: w.match_key }), {
    matchKey: w.match_key, gameId: w.gameId, league: rw.league, date: rw.date, score: { home: rw.home_goals, away: rw.away_goals }, reason: rw.reason ?? null,
    controle: rw.controle, events: rw.events, lineups: rw.lineups ?? null
  });
  assert.equal(L.rangee({ source_ref: '365:4900104', match_key: x1.match_key }), null);
  // nonRelies : le membre sans player_id (hors de l'effectif), par sa clé ou par son athlète ; un membre relié : rien.
  const membres = tout(db, `SELECT side, membre_id, athlete_id, player_id FROM feuilles_joueurs365 WHERE match_key = '${w.match_key}' ORDER BY side, ord, membre_id`);
  const nul = membres.find((m) => m.player_id === null);
  const relie = membres.find((m) => m.player_id !== null && Number.isSafeInteger(m.athlete_id));
  assert.ok(nul && relie, `un membre non relié et un relié : ${JSON.stringify(membres.slice(0, 3))}`);
  assert.deepEqual(L.nonRelies({ membres: [`${w.match_key}|${nul.side}|${nul.membre_id}`], athletes: [] }).map((r) => r.matchKey), [w.match_key]);
  if (Number.isSafeInteger(nul.athlete_id)) assert.deepEqual(L.nonRelies({ membres: [], athletes: [nul.athlete_id] }).map((r) => r.matchKey), [w.match_key]);
  assert.deepEqual(L.nonRelies({ membres: [`${w.match_key}|${relie.side}|${relie.membre_id}`], athletes: [] }), [], 'un membre relié, par sa clé : rien');
  assert.deepEqual(L.nonRelies({ membres: [], athletes: [relie.athlete_id] }), [], 'un membre relié, par son athlète : rien');
  assert.deepEqual(L.nonRelies({ membres: [], athletes: [] }), []);
  // aEcritDepuis : la marque posée à LE, bornes comprises.
  assert.deepEqual([L.aEcritDepuis('2026-12-22T00:00:00.000Z'), L.aEcritDepuis(LE), L.aEcritDepuis('2026-12-22T10:00:00.001Z')], [1, 1, 0]);
  // extraitsVieux : celui de x4 seul (lu avant le seuil, strictement), avec ce que objetDuLien365 lit de sa rangée.
  const vx4 = brut(db, x4.match_key);
  assert.deepEqual(L.extraitsVieux('2026-12-15T00:00:00.000Z'), [{ match_key: x4.match_key, lu_le: '2026-12-06T10:00:00.000Z', gameId: x4.gameId, source_ref: x4.source_ref, league: vx4.league, date: vx4.date, home_id: vx4.home_id, away_id: vx4.away_id }]);
  assert.deepEqual(L.extraitsVieux('2026-12-06T10:00:00.000Z'), []);
  assert.equal(etatDe(db), avant, 'les lectures n’écrivent rien');
});

test('T86. effectif : le club seul, à son camp, dans [du, au] bornes comprises, lignes FotMob à player_id (jamais une rangée 365), date puis player_id ; nomsFotmob : le nom FotMob le plus récent ; tables égales avant et après', () => {
  const db = nouvelleBase('t86-effectif');
  poserFotmob(db, { fotmobId: '4810001', date: '2025-12-01', home: 'Vicenza', away: 'Padova', homeId: CLUB, awayId: 'fotmob-9881',
    joueursHome: [{ name: 'Alpha', playerId: 'fotmob-101', number: 9 }, { name: 'Sans Identite' }], joueursAway: [{ name: 'Beta', playerId: 'fotmob-202', number: 4 }] });
  poserFotmob(db, { fotmobId: '4810002', date: '2026-12-10', home: 'Triestina', away: 'Vicenza', homeId: 'fotmob-6666', awayId: CLUB,
    joueursHome: [{ name: 'Gamma', playerId: 'fotmob-404', number: 7 }], joueursAway: [{ name: 'Alpha Nouveau', playerId: 'fotmob-101', number: 10 }, { name: 'Delta', playerId: 'fotmob-505' }] });
  poserFotmob(db, { fotmobId: '4810003', date: '2025-11-30', home: 'Vicenza', away: 'Lecco', homeId: CLUB, awayId: 'fotmob-5555', joueursHome: [{ name: 'Epsilon', playerId: 'fotmob-606' }] });
  poserFotmob(db, { fotmobId: '4810004', date: '2026-12-11', home: 'Vicenza', away: 'Mantova', homeId: CLUB, awayId: 'fotmob-5556', joueursHome: [{ name: 'Eta', playerId: 'fotmob-707' }] });
  poserFotmob(db, { fotmobId: '4810005', date: '2026-11-10', home: 'Lecco', away: 'Mantova', homeId: 'fotmob-5555', awayId: 'fotmob-5556', joueursHome: [{ name: 'Theta', playerId: 'fotmob-808' }] });
  // FABRIQUÉ : deux lignes `players` sur une rangée 365 du club (meta.rev nul), dans la fenêtre.
  const r = poserRangee(db, { gameId: 4900201, date: '2026-12-03', home: 'Vicenza Calcio', away: 'Arzignano', homeId: CLUB, awayId: 'fotmob-5557' });
  const ligne = db.prepare("INSERT INTO players (match_key, side, player_key, player_id, name, ord) VALUES (?, 'home', ?, ?, ?, ?)");
  ligne.run(r.match_key, 'fotmob-909', 'fotmob-909', 'Iota 365', 0);
  ligne.run(r.match_key, 'fotmob-101', 'fotmob-101', 'Alpha 365', 1);

  const avant = etatDe(db);
  const L = LJ.listesJoueurs365(db);
  assert.deepEqual(L.effectif([CLUB], { du: '2025-12-01', au: '2026-12-10' }), [
    { player_id: 'fotmob-101', name: 'Alpha', shirt_number: 9, date: '2025-12-01' },
    { player_id: 'fotmob-101', name: 'Alpha Nouveau', shirt_number: 10, date: '2026-12-10' },
    { player_id: 'fotmob-505', name: 'Delta', shirt_number: null, date: '2026-12-10' }
  ], 'le club seul (ni Padova, ni Triestina, ni Lecco), à son camp, dans [du, au], à player_id, FotMob seul');
  assert.deepEqual(L.effectif(['fotmob-5555'], { du: '2025-12-01', au: '2026-12-10' }), [{ player_id: 'fotmob-808', name: 'Theta', shirt_number: null, date: '2026-11-10' }]);
  assert.deepEqual(L.effectif([], { du: '2025-12-01', au: '2026-12-10' }), []);
  assert.deepEqual([...L.nomsFotmob(['fotmob-101', 'fotmob-909', 'fotmob-999'])], [['fotmob-101', 'Alpha Nouveau']], 'le plus récent des noms FotMob ; jamais celui d’une rangée 365');
  assert.equal(etatDe(db), avant, 'les lectures n’écrivent rien');
});

test('T86. fusions() = celles de lectureDesJoueurs.js (chaîne résolue, boucle gardée, table absente : vide) ; sans connexion : TypeError', () => {
  const db = nouvelleBase('t86-fusions');
  // FABRIQUÉ : une chaîne, une boucle, une fusion simple.
  const ins = db.prepare('INSERT INTO people_merges (from_id, to_id, evidence, created_at) VALUES (?, ?, ?, ?)');
  for (const [de, vers] of [['fotmob-1', 'fotmob-2'], ['fotmob-2', 'fotmob-3'], ['fotmob-7', 'fotmob-8'], ['fotmob-8', 'fotmob-7'], ['fotmob-5', 'fotmob-6']]) ins.run(de, vers, 'essai', LE);
  const avant = etatDe(db);
  const f = LJ.listesJoueurs365(db).fusions();
  assert.ok(f instanceof Map);
  assert.deepEqual(f, LD.fusions(db));
  assert.deepEqual([...f].sort(), [['fotmob-1', 'fotmob-3'], ['fotmob-2', 'fotmob-3'], ['fotmob-5', 'fotmob-6'], ['fotmob-7', 'fotmob-7'], ['fotmob-8', 'fotmob-8']]);
  assert.equal(etatDe(db), avant);
  // Table absente : une base node:sqlite vide du dossier (aucune table).
  const vide = new DatabaseSync(path.join(DOSSIER, 'vide-sans-table.db'));
  try {
    let sansTable = null;
    assert.doesNotThrow(() => {
      sansTable = LJ.listesJoueurs365(vide).fusions();
    }, 'table absente : une liste vide, sans lever');
    assert.deepEqual(sansTable, new Map());
    assert.deepEqual(LD.fusions(vide), new Map());
  } finally {
    vide.close();
  }
  assert.throws(() => LJ.listesJoueurs365(null), TypeError);
  assert.throws(() => LJ.listesJoueurs365({}), TypeError);
});

// ==================================================================================================== T86 (3b) (mineur 8)
// Lot E2b-3b (C-3-amendement-A § 3, mineur 8) : les gardes de nonRelies, d'aEcritDepuis, de l'ordre de la liste et
// d'extraitsVieux, chacune affirmée seule ; sans code (vertes au départ), rougies par mutants-e2b3b-listes.json.
const ATHLETE_69601 = 35341115; // le défenseur du domicile à l'athleteId 69601 (joueurs365Identite.test.mjs:203-209)
const etatJ365 = (db, r, etat) => db.prepare("UPDATE matches SET meta = json_set(meta, '$.joueurs365.etat', ?) WHERE source_ref = ? AND match_key = ?").run(etat, r.source_ref, r.match_key);

test('T86. témoin (3b) FABRIQUÉ en SQL (marque refus, puis retire ; une rangée FotMob à marque) : nonRelies ne rend ni refus ni retire, l’athlète affirmé entier sans if (l. 220) ; aEcritDepuis ne compte ni le refus ni la rangée FotMob ; la marque remise : rendue et comptée', () => {
  const db = nouvelleBase('t86-3b-gardes');
  const w = poser365(db);
  // FABRIQUÉ (comme le premier buteur de la liste, plus haut) : le membre 35341115 hors de l'effectif → écrit sans
  // player_id, à son athleteId 69601.
  const e = entreeDe(db, w, { sans: [ATHLETE_69601] });
  assert.ok(['ecrit', 'retenu'].includes(e.plan.etat), e.plan.etat);
  const b = M.ecrireJoueurs365([e], { database: db, maintenant: LE });
  assert.equal(b.ecrits + b.retenus, 1, JSON.stringify(b.refus));
  const nul = { ...db.prepare('SELECT side, membre_id, athlete_id, player_id FROM feuilles_joueurs365 WHERE match_key = ? AND membre_id = ?').get(w.match_key, ATHLETE_69601) };
  assert.equal(nul.player_id, null, 'le membre hors de l’effectif est sans player_id');
  assert.ok(Number.isSafeInteger(nul.athlete_id), `athlete_id entier : ${nul.athlete_id}`); // l. 220 : affirmé, sans if
  assert.equal(nul.athlete_id, 69601);
  const etatEcrit = JSON.parse(brut(db, w.match_key).joueurs365).etat;
  // FABRIQUÉ : une rangée FotMob (meta.rev 6, sans source_ref) à marque ecrit posée à LE.
  const f = poserFotmob(db, { date: '2026-12-16', home: 'Omicron', away: 'Pi', homeId: 'fotmob-9001', awayId: 'fotmob-9002', fotmobId: '4800002', joueursHome: [{ name: 'Joueur Domicile', playerId: 'fotmob-101' }] });
  assert.equal(Number(db.prepare("UPDATE matches SET meta = json_set(meta, '$.joueurs365', json(?)) WHERE match_key = ? AND source_ref IS NULL").run(JSON.stringify({ etat: 'ecrit', le: LE }), f).changes), 1);
  const L = LJ.listesJoueurs365(db);
  const parCle = { membres: [`${w.match_key}|${nul.side}|${nul.membre_id}`], athletes: [] };
  const parAthlete = { membres: [], athletes: [nul.athlete_id] };
  const lire = () => {
    const avant = etatDe(db);
    const r = [L.nonRelies(parCle).map((x) => x.matchKey), L.nonRelies(parAthlete).map((x) => x.matchKey), L.aEcritDepuis(LE)];
    assert.equal(etatDe(db), avant, 'les lectures n’écrivent rien');
    return r;
  };
  assert.deepEqual(lire(), [[w.match_key], [w.match_key], 1], `marque ${etatEcrit} : rendue par sa clé et par son athlète, comptée seule (la rangée FotMob, non)`);
  for (const etat of ['refus', 'retire']) {
    assert.equal(Number(etatJ365(db, w, etat).changes), 1);
    assert.deepEqual(lire().slice(0, 2), [[], []], `marque ${etat} : nonRelies ne la rend pas`);
  }
  assert.equal(Number(etatJ365(db, w, 'refus').changes), 1);
  assert.equal(L.aEcritDepuis(LE), 0, 'aEcritDepuis : ni le refus, ni la rangée FotMob à marque');
  assert.equal(Number(etatJ365(db, w, etatEcrit).changes), 1);
  assert.deepEqual(lire(), [[w.match_key], [w.match_key], 1], 'la marque remise : rendue et comptée');
});

test('T86. témoin (3b) FABRIQUÉ en SQL (coups d’envoi posés, un ôté) : à date égale, la liste suit le coup d’envoi décroissant, pas match_key ; sans coup d’envoi : après', () => {
  const db = nouvelleBase('t86-3b-ordre');
  const tot = poserRangee(db, { gameId: 4900301, date: '2026-12-21', home: 'Aaa Uno', away: 'Bbb Uno' });
  const tard = poserRangee(db, { gameId: 4900302, date: '2026-12-21', home: 'Zzz Due', away: 'Yyy Due' });
  const sans = poserRangee(db, { gameId: 4900303, date: '2026-12-21', home: 'Mmm Tre', away: 'Nnn Tre' });
  const kickoff = db.prepare("UPDATE matches SET meta = json_set(meta, '$.kickoff', ?) WHERE source_ref = ? AND match_key = ?");
  assert.equal(Number(kickoff.run('2026-12-21T18:00:00.000Z', tot.source_ref, tot.match_key).changes), 1);
  assert.equal(Number(kickoff.run('2026-12-21T20:00:00.000Z', tard.source_ref, tard.match_key).changes), 1);
  assert.equal(Number(db.prepare("UPDATE matches SET meta = json_remove(meta, '$.kickoff') WHERE source_ref = ? AND match_key = ?").run(sans.source_ref, sans.match_key).changes), 1);
  assert.deepEqual([tot.match_key, sans.match_key, tard.match_key].sort(), [tot.match_key, sans.match_key, tard.match_key], 'par match_key seul : tot, sans, tard');
  const avant = etatDe(db);
  assert.deepEqual(LJ.listesJoueurs365(db).liste({ depuis: DEPUIS }).map((r) => r.matchKey), [tard.match_key, tot.match_key, sans.match_key], 'le coup d’envoi d’abord');
  assert.equal(etatDe(db), avant, 'les lectures n’écrivent rien');
});

test('T86. témoin (3b) FABRIQUÉ en SQL (un extrait sans rangée, clés étrangères coupées le temps de l’INSERT) : extraitsVieux le rend, source_ref 365:<game_id>, les champs de la rangée nuls', () => {
  const db = nouvelleBase('t86-3b-orphelin');
  const cles = Number(db.prepare('PRAGMA foreign_keys').get().foreign_keys);
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.prepare('INSERT INTO extraits_joueurs365 (match_key, game_id, lu_le, revision, sha1, extrait) VALUES (?, ?, ?, ?, ?, ?)')
      .run('2026-12-01-orphelin-sans-rangee', 4900399, '2026-12-01T10:00:00.000Z', 1, sha1('{"e":1}'), '{"e":1}');
  } finally {
    db.exec(`PRAGMA foreign_keys = ${cles === 1 ? 'ON' : 'OFF'}`);
  }
  assert.equal(Number(db.prepare('SELECT COUNT(*) AS n FROM matches').get().n), 0, 'aucune rangée');
  const avant = etatDe(db);
  assert.deepEqual(LJ.listesJoueurs365(db).extraitsVieux('2026-12-15T00:00:00.000Z'), [
    { match_key: '2026-12-01-orphelin-sans-rangee', lu_le: '2026-12-01T10:00:00.000Z', gameId: 4900399, source_ref: '365:4900399', league: null, date: null, home_id: null, away_id: null }
  ]);
  assert.equal(etatDe(db), avant, 'les lectures n’écrivent rien');
});
