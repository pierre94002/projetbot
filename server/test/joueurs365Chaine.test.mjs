/**
 * joueurs365Chaine.test.mjs — lot E2b-3b (23/12/2026 ; consigne e2b/consignes/C-3-amendement-A.md § 3, R3b-1, et R3b-2 sur
 * base, T98 ; décision 3) : la chaîne RÉELLE de l'étape `joueurs365` (B2 d'etapes365.js : les lectures de
 * listesJoueurs365.js, le retrait, les extraits et l'écrivain d'E2b-2 de matchStatsDb.js), passée par lancerJoueurs365,
 * SUR DES BASES SQLITE NEUVES. Essai à base : écrit par l'agent du lot E2b-3b SANS être lancé ; lancé par l'orchestrateur
 * SEUL, depuis le dossier du code de la piste p-365 :
 *   NODE_OPTIONS=--import=file:///C:/Users/PC/CoteMaster/bac-a-sable/pistes/p-365/essais-tmp/cal/garde-paris.mjs node --test server/test/joueurs365Chaine.test.mjs
 * Les bases (une par essai) sont créées dans <piste>\essais-tmp\e2b4b\base-chaine-<horodatage à la ms>\, puis fermées et
 * effacées (chemin absolu vérifié sous essais-tmp\e2b4b). L'essai REFUSE DE DÉMARRER si ce dossier n'est pas sous
 * %USERPROFILE%\CoteMaster\bac-a-sable (modèle : joueurs365Listes.test.mjs:27-102). Jamais la vraie base, ni une copie.
 * MATCH_STATS_DB vise un fichier du dossier, jamais créé (affirmé à la fin de chaque essai et en after()) ; aucun réseau
 * (`fetch` lève).
 * Le monde : la rangée « 365: » de la feuille RÉELLE 4732616 (data/fixtures/365, lue seulement ; sa date posée au 19/12,
 * FABRIQUÉE comme joueurs365Listes.test.mjs:69-71), écrite par ecrireRangees365 ; l'effectif FotMob FABRIQUÉ par
 * upsertMatches (meta.rev 6 ; joueurs « fotmob-9 » suivi de l'id du membre, noms et numéros de la feuille, rangée du
 * 2026-11-01, comme joueurs365Listes.test.mjs:76-79 et 135-143), sauf X = 51584979, remplaçant du domicile entré à la 32e à
 * la place de 71392451, ni buteur, ni passeur, ni gardien (joueurs365.test.mjs:588-598, 1384-1386), que FotMob connaît dans
 * un autre club (FABRIQUÉ : une rangée FotMob du 2026-10-15). La passe : `passer` de joueurs365Etape.test.mjs:281-299, avec
 * `p.database` = la base et `deps.joueurs365` = E.dependancesParDefaut365().joueurs365 (B2 RÉEL) ; le client brut de
 * joueurs365Etape.test.mjs:241-255 (la feuille réelle, aucun réseau) ; `p.liens` et `lireJson` faux ; en service, mise en
 * service le 2026-12-01 ; T1 = 2026-12-22T16:00Z. Ce qui est FABRIQUÉ par une instruction SQL est dit à côté.
 * Au départ (avant le code d'E2b-3b) : T98 seul rouge, par une assertion (R3b-2 : l'écrivain qui lève n'est jamais borné).
 * Mutants : essais-tmp/e2b3b/mutants-e2b3b-chaine.json (écrite au temps (c), lancée par l'orchestrateur).
 * Lot E2b-3c (23/12/2026 ; consigne e2b/consignes/C-3-amendement-B.md, § 3 : R3c-1 sur base, R3c-6 ; décision 6) : le dossier
 * des bases passe d'essais-tmp\e2b3b à essais-tmp\e2b3c ; `passer` prend `liens` (faux : pas de p.liens, donc pas de purge) ;
 * T97 affirme en plus le résumé de R68, T98 chaque passe sans exception, les pannes [1, 1, 0] et la sorte `ecrivain` de la
 * borne ; `T95. témoin (3c)` (FABRIQUÉ : `PRAGMA query_only = ON` sur la connexion de la passe, l'écrivain réel lève
 * SQLITE_READONLY) : le seul rouge attendu au départ, par une assertion. Mutants : essais-tmp/e2b3c/mutants-e2b3c-chaine.json
 * (écrite au temps (c), lancée par l'orchestrateur).
 * Lot E2b-4 (23/12/2026 ; consigne e2b/consignes/C-4-amendement-A.md § 4.4, R4a-7 à R4a-9, et relecture-lot-E2b-3c/
 * synthese-lot-E2b-3c.md § 7 n° 8, dite R4a-0.8) : le dossier des bases passe d'essais-tmp\e2b3c à essais-tmp\e2b4 ;
 * `monde` prend `rattrapage` (deps.rattrapageEnService, posé seulement quand l'essai le dit), `mise` (la mise en service)
 * et `compter` (B2 RÉEL enveloppé : chaque `liste` notée) ; `passer` prend `liensReels` (un p.liens réel, celui de
 * E.dependancesParDefaut365().liens) ; défauts gardés, aucun essai d'E2b-3 changé. Ajoutés à la fin : R4a-0.8 (dans le
 * monde de T95 (3c) : les comptes de l'arrêt ; un jumeau à contrainte réelle FABRIQUÉE par un déclencheur ; `liens` vrai
 * sous query_only), R4a-7 (T96 bis : le vrai creerLiensParis365, un carnet FABRIQUÉ `[]` et une ligne engine_picks
 * FABRIQUÉE), R4a-8 (un vrai verrou : une 2e connexion node:sqlite tient BEGIN IMMEDIATE ; au moins 15 s), R4a-9 (T109 :
 * la phase 6 réelle sur la feuille réelle, rangée du 19/12 en dette). Au départ : `T109. témoin (4a)` seul rouge, par une
 * assertion ; les autres ajouts sont « sans code » (verts au départ). Mutants : essais-tmp/e2b4/mutants-e2b4-chaine.json
 * (écrite au temps (c), lancée par l'orchestrateur).
 * Lot E2b-4b (24/12/2026 ; consigne e2b/consignes/C-4-amendement-B.md § 4, décisions 5 et 9, R4b-7) : le dossier des bases
 * passe d'essais-tmp\e2b4 à essais-tmp\e2b4b ; la seconde FAUSSE injectée (deps.rattrapageEnService) dans T96 (3b), T95 (4a)
 * c et T96 (4a) (décision 5 : la mise en service de la seconde, M1, ne les change pas) ; ajoutés à la fin (R4b-7) :
 * `T109. témoin (4b) sans code` (la contre-lecture réelle d'une rangée écrite à T1 : rien d'écrit, ses écarts vides) et son
 * jumeau (un but FABRIQUÉ donné à un autre : goals, deroule, raison contre-lecture), `T96. témoin (4b) sans code` (le vrai
 * liensDe, un carnet FABRIQUÉ avec une sélection « Buteur (à tout moment) » du match : l'extrait gardé à la purge, la
 * rangée liée au buteur lue la première) et son jumeau (sans la sélection : l'extrait effacé). L'annuaire des clubs de la
 * base de l'essai est refait (rebuildRegistries, FABRIQUÉ) pour que le vrai liensDe reconnaisse les noms du carnet. Au
 * départ : tout vert (aucun témoin rouge dans K). Mutants : essais-tmp/e2b4b/mutants-e2b4b-chaine.json (écrite au temps
 * (c), lancée par l'orchestrateur).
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
const ESSAIS = path.join(path.dirname(CODE), 'essais-tmp', 'e2b4b'); // Lot E2b-4b (C-4-amendement-B § 4, décision 9) : e2b4 → e2b4b
// L'horodatage à la milliseconde : deux lancements de suite (les mutants) n'ont jamais le même dossier.
const HORODATAGE = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
const DOSSIER = path.join(ESSAIS, `base-chaine-${HORODATAGE}`);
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
  && /^base-chaine-\d{17}$/.test(path.basename(DOSSIER)) && !/onedrive/i.test(DOSSIER);
// LE REFUS DE DÉMARRER, avant tout import du magasin et de l'étape : ailleurs, ce pourrait être la vraie base.
if (!dossierAccepte()) throw new Error(`joueurs365Chaine refuse de démarrer : ${DOSSIER} n'est pas un dossier base-chaine-<horodatage> d'essais-tmp\\e2b4b sous ${BAC}`);
globalThis.fetch = async () => {
  throw new Error('joueurs365Chaine.test : aucun réseau');
};
const JAMAIS = path.join(DOSSIER, 'jamais-ouverte.db');
process.env.MATCH_STATS_DB = JAMAIS;

const M = await import('../src/data/db/matchStatsDb.js');
const J = await import('../src/data/sources365/joueurs365.js');
const E = await import('../src/data/sources365/etapes365.js');
const { finDeMatch365 } = await import('../src/data/sources365/finsDeMatch.js');
// Lot E2b-4 (R4a-7) : la clé gelée d'un match (liensParis365.js:25), pour la ligne engine_picks FABRIQUÉE.
const { cleGelee365 } = await import('../src/data/sources365/liensParis365.js');

const FEUILLES = path.join(CODE, 'server', 'data', 'fixtures', '365');
const H = 3_600_000;
const JOUR = 86_400_000;
const T1 = Date.parse('2026-12-22T16:00:00.000Z'); // mardi 22/12/2026, 17 h à Paris
const iso = (t) => new Date(t).toISOString();
const copie = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');
const MISE = '2026-12-01';
const AUCUN = { paris: [], pronostics: [] };
const CHEMIN = 'C:/essai-e2b3b/jamais-lu/corrections-joueurs-365.json'; // lireJson est FABRIQUÉ : rien n'est lu à ce chemin
const CAMPS = ['home', 'away'];
const X = 51584979;
const ID_X = `fotmob-9${X}`;
// B2 RÉEL (R3b-1) : la fonction que le serveur donne à l'étape, appelée par elle avec p.database.
const B2 = E.dependancesParDefaut365().joueurs365;

// ------------------------------------------------------------------------------------------- la feuille, en mémoire
const REP = JSON.parse(fs.readFileSync(path.join(FEUILLES, 'feuille-4732616.json'), 'utf8'));
// FABRIQUÉ (comme joueurs365Listes.test.mjs:69-71) : la feuille réelle posée au 19/12, à la même heure.
const HEURE_DU_MATCH = ((Date.parse(REP.game.startTime) % 86_400_000) + 86_400_000) % 86_400_000;
REP.game.startTime = new Date(Date.parse('2026-12-19T00:00:00.000Z') + HEURE_DU_MATCH).toISOString();
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const membresDuCamp = (rep, side) => camp(rep, side).lineups.members;
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
const compo = (rep, id) => CAMPS.flatMap((s) => membresDuCamp(rep, s)).find((m) => m.id === id);
const campDuMembre = (rep, id) => CAMPS.find((s) => membresDuCamp(rep, s).some((m) => m.id === id)) ?? null;
const joueursDeLaCompo = (side) => membresDuCamp(REP, side).filter((lm) => lm.statusText !== 'Management');
/** L'effectif FotMob FABRIQUÉ d'un camp (joueurs365Listes.test.mjs:76-79), aux joueurs d'upsertMatches ; `sans` : ids ôtés. */
const joueursDuCamp = (side, sans) => joueursDeLaCompo(side).filter((lm) => !sans.includes(lm.id))
  .map((lm) => ({ name: fiche(REP, lm.id)?.name ?? null, playerId: `fotmob-9${lm.id}`, number: fiche(REP, lm.id)?.jerseyNumber ?? null }));

/** Ce que l'essai suppose de la feuille (joueurs365.test.mjs:619, 1384-1386) : X entré, ni buteur, ni passeur, ni gardien ; des noms partout. */
function verifierLaFeuille() {
  const lx = compo(REP, X);
  assert.ok(lx, 'X est un membre de la feuille');
  assert.equal(campDuMembre(REP, X), 'home');
  assert.equal(lx.statusText, 'Substitute');
  assert.equal(lx.substitution?.playerId, 71392451, 'X entre à la place du titulaire 71392451');
  assert.notEqual(lx.position?.id, 1, 'X n’est pas gardien');
  assert.equal(REP.game.events.some((e) => e.eventType?.id === 1 && (e.playerId === X || e.extraPlayers?.[0] === X)), false, 'X n’est ni buteur ni passeur');
  // upsertMatches saute un joueur sans nom : chaque joueur de la composition en a un, sinon l'effectif FABRIQUÉ serait troué.
  for (const side of CAMPS) {
    for (const lm of joueursDeLaCompo(side)) assert.ok(typeof fiche(REP, lm.id)?.name === 'string' && fiche(REP, lm.id).name.length > 0, `le membre ${lm.id} (${side}) a un nom`);
  }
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
// Lot E2b-3b (temps c) : toutes les connexions fermées (celle qu'un mutant de mutants-e2b3b-chaine.json ouvrirait au chemin
// de MATCH_STATS_DB comprise : `database` ôté de B2), le dossier effacé, PUIS l'affirmation : aucun dossier base-chaine-* ne
// reste, même quand un essai a créé ce fichier.
after(() => {
  const cree = fs.existsSync(JAMAIS);
  for (const f of ouvertes) M.closeDb(f);
  M.closeDb();
  assert.ok(dossierAccepte(), DOSSIER);
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  assert.equal(cree, false, 'rien créé au chemin de MATCH_STATS_DB');
});

/** La rangée « 365: » de la feuille (joueurs365Listes.test.mjs:104-120). */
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
/** Une rangée FotMob (meta.rev 6) et ses joueurs, par upsertMatches (joueurs365Listes.test.mjs:135-143). */
function poserFotmob(db, { date, league = 'Serie B', home, away, homeId, awayId, fotmobId, joueursHome = [], joueursAway = [] }) {
  M.upsertMatches([{
    date, league, homeName: home, awayName: away, homeId, awayId, fotmobId, homeGoals: 1, awayGoals: 0,
    meta: { rev: 6, kickoff: `${date}T19:30:00.000Z`, reason: null, leagueKey: `ITA|${league}`, round: '10' },
    events: [{ type: 'goal', minute: 12, side: 'home' }], sources: [`https://www.fotmob.com/match/${fotmobId}`],
    players: { home: joueursHome, away: joueursAway }
  }], { database: db });
  return db.prepare('SELECT match_key FROM matches WHERE fotmob_id = ?').get(fotmobId).match_key;
}
/** L'effectif FotMob FABRIQUÉ des deux clubs de la feuille (2026-11-01), X ôté du domicile. */
function poserEffectif(db) {
  const g = REP.game;
  const mk = poserFotmob(db, { date: '2026-11-01', league: 'Serie A', home: 'Effectif Domicile', away: 'Effectif Exterieur', homeId: `fotmob-8${g.homeCompetitor.id}`, awayId: `fotmob-8${g.awayCompetitor.id}`,
    fotmobId: '4890001', joueursHome: joueursDuCamp('home', [X]), joueursAway: joueursDuCamp('away', [X]) });
  const n = Number(db.prepare('SELECT COUNT(*) AS n FROM players WHERE match_key = ?').get(mk).n);
  assert.equal(n, joueursDeLaCompo('home').length - 1 + joueursDeLaCompo('away').length, 'l’effectif FABRIQUÉ est écrit entier, X ôté');
  assert.equal(Number(db.prepare('SELECT COUNT(*) AS n FROM players WHERE player_id = ?').get(ID_X).n), 0, 'X hors de l’effectif');
}
/** FABRIQUÉ : X connu de FotMob dans un autre club (une rangée FotMob du 2026-10-15), pour le nom de son lien (R16). */
function poserXAilleurs(db) {
  poserFotmob(db, { date: '2026-10-15', home: 'Autre Club', away: 'Autre Adversaire', homeId: 'fotmob-9001', awayId: 'fotmob-9002', fotmobId: '4890002',
    joueursHome: [{ name: fiche(REP, X).name, playerId: ID_X, number: fiche(REP, X).jerseyNumber ?? null }] });
}

// ------------------------------------------------------------------------------------------- lire et comparer
const tout = (db, sql, ...args) => db.prepare(sql).all(...args).map((x) => ({ ...x }));
/** L'empreinte des tables que la chaîne pourrait toucher (joueurs365Listes.test.mjs:157-158). */
const etatDe = (db) => sha1(JSON.stringify([tout(db, 'SELECT * FROM matches ORDER BY match_key'), tout(db, 'SELECT * FROM players ORDER BY match_key, side, player_key'),
  tout(db, 'SELECT * FROM feuilles_joueurs365 ORDER BY match_key, side, membre_id'), tout(db, 'SELECT * FROM extraits_joueurs365 ORDER BY match_key'), tout(db, 'SELECT * FROM people_merges ORDER BY from_id')]));
const marqueDe = (db, mk) => {
  const t = db.prepare("SELECT json_extract(meta, '$.joueurs365') AS j FROM matches WHERE match_key = ?").get(mk)?.j;
  return typeof t === 'string' ? JSON.parse(t) : null;
};
const lignesDe = (db, mk) => tout(db, 'SELECT * FROM players WHERE match_key = ? ORDER BY side, player_key', mk);
const membresDe = (db, mk) => tout(db, 'SELECT * FROM feuilles_joueurs365 WHERE match_key = ? ORDER BY side, ord, membre_id', mk);
const extraitDe = (db, mk) => {
  const x = db.prepare('SELECT match_key, game_id, lu_le, revision FROM extraits_joueurs365 WHERE match_key = ?').get(mk);
  return x ? { ...x } : null;
};
const sansException = (s, quoi) => assert.equal(Object.hasOwn(s.details, 'exceptions'), false, `${quoi} : ${JSON.stringify(s.details.exceptions)}`);

// ------------------------------------------------------------------------------------------- le monde, la passe
/** Lot E2b-4 (R4a-9) : B2 RÉEL enveloppé ; chaque `liste` notée (son `depuis`, les match_key rendus), rien d'autre changé. */
const listesNotees = (m) => async (database) => {
  const mg = await B2(database);
  return {
    ...mg,
    liste: async (x) => {
      const rangees = await mg.liste(x);
      m.listes.push({ depuis: x?.depuis ?? null, cles: (Array.isArray(rangees) ? rangees : []).map((r) => r?.matchKey ?? null) });
      return rangees;
    }
  };
};
/** Le client brut (joueurs365Etape.test.mjs:241-255) : la feuille réelle, comptée par jour UTC ; `lireJson` et les liens, faux. */
function monde(db, o = {}) {
  const m = { db, t: T1, details: {}, enService: true, corrections: undefined, liens: o.liens ?? (() => AUCUN), parJourClient: {}, feuilles: [], lus: [], ctx: null };
  // Lot E2b-4 (C-4-amendement-A § 4.4) : `mise` (la mise en service, MISE par défaut), `rattrapage` (la seconde constante,
  // deps.rattrapageEnService posé seulement quand l'essai la donne), `compter` (les `liste` notées) ; défauts gardés.
  m.mise = o.mise ?? MISE;
  m.rattrapage = o.rattrapage;
  m.listes = [];
  const jourUtc = () => iso(m.t).slice(0, 10);
  m.client = {
    async feuille(gameId) {
      m.feuilles.push(gameId);
      const d = (m.parJourClient[jourUtc()] ??= { feuille: 0 });
      d.feuille += 1;
      return { gameId, url: `essai/${gameId}`, requetes: 1, donnees: copie(REP) };
    },
    etat: () => ({ jourUtc: jourUtc(), ferme: null }),
    sante: () => ({ parJour: Object.fromEntries(Object.entries(m.parJourClient).map(([j, pt]) => [j, { parType: { ...pt } }])), derniereErreur: null })
  };
  m.deps = {
    maintenant: () => m.t,
    joueurs365: o.compter ? listesNotees(m) : B2,
    lireJson: (chemin, defaut) => {
      m.lus.push(chemin);
      return m.corrections === undefined ? defaut : copie(m.corrections);
    },
    cheminCorrectionsJoueurs365: () => CHEMIN,
    joueursEnService: () => m.enService,
    miseEnServiceJoueurs365: () => m.mise
  };
  if (o.rattrapage !== undefined) m.deps.rattrapageEnService = () => m.rattrapage;
  return m;
}
/** Une passe (joueurs365Etape.test.mjs:281-299) : l'état de la passe posé à la main, `p.database` = la base, l'étape seule. */
async function passer(m, { t = m.t, enService = m.enService, liens = true, liensReels = null } = {}) {
  m.t = t;
  m.enService = enService;
  m.feuilles = [];
  m.lus = [];
  const budget = E.creerBudget365({ premiere: false, requetesDuJourAuDebut: 0 });
  const p = { id: iso(m.t), brut: m.client, budget, client: E.clientDeLaPasse365(m.client, budget), database: m.db };
  // Lot E2b-3c (R3c-1 sur base) : `liens` faux, pas de p.liens : la purge attend (E:3077), aucune écriture de la nuit.
  // Lot E2b-4 (R4a-7, R4a-0.8 c) : `liensReels`, le p.liens réel (E.dependancesParDefaut365().liens) ; sinon comme avant.
  if (liensReels) p.liens = liensReels;
  else if (liens) p.liens = { liensDe: (x) => m.liens(x) };
  p.pret = Promise.resolve(p);
  const ctx = { reason: 'essai', passe365: p, derniere: () => null, derniersDetails: (k) => m.details[k] ?? null, annuairesDus: false };
  const etape = E.creerEtapes365(m.deps).find((e) => e.key === 'joueurs365');
  assert.ok(etape, 'l’étape joueurs365 est listée (deps.joueurs365 donné)');
  assert.equal(etape.due(ctx), true);
  const r = await etape.run(ctx);
  assert.notEqual(r.status, 'error', `l’étape a levé : ${r.summary}`);
  m.details.joueurs365 = r.details;
  m.ctx = ctx;
  return r;
}
/** T95 a (et le jumeau de T98) : la base, la rangée, l'effectif, X ailleurs ; une passe à T1 qui écrit. */
async function ecrireAT1(nom) {
  verifierLaFeuille();
  const db = nouvelleBase(nom);
  const w = poser365(db);
  assert.equal(w.date, '2026-12-19');
  poserEffectif(db);
  poserXAilleurs(db);
  const m = monde(db);
  const s = await passer(m);
  sansException(s, `${nom} à T1`);
  assert.deepEqual(m.feuilles, [w.gameId], `${nom} : une feuille`);
  const mk = marqueDe(db, w.match_key);
  assert.deepEqual([mk?.etat, mk?.le, mk?.lue_le], ['ecrit', iso(T1), iso(T1)], `${nom} : ${JSON.stringify(s.details.issues)}`);
  return { db, w, m, s };
}

// ==================================================================================================== T95 (R3b-1)
test('T95. témoin (3b) sans code, FABRIQUÉ (effectif FotMob, X connu ailleurs, score corrigé par SQL_365.corrige) : la chaîne réelle de B2 sur base ; a. T1 : 1 feuille, écrite au le de T1, des lignes players, X sans ligne, extrait lu à T1, annuaires dus ; b. + 3 h : 0 feuille, tables égales ; c. + 6 h, le fichier relie X : 0 feuille, une relance écrite, la ligne de X, le membre relié, ni ecrivain ni rangee-changee ; d1. score corrigé, débranchée à + 9 h : 0 ligne, marque retire ; d2. en service à + 12 h : refait depuis l’extrait, refus score-different, 0 feuille', async () => {
  // a. T1 : la feuille demandée, rangée, traduite, écrite.
  const { db, w, m, s: sa } = await ecrireAT1('t95');
  assert.equal(sa.details.courant.ecrits, 1);
  assert.equal(sa.status, 'ok', sa.summary);
  const lignesA = lignesDe(db, w.match_key);
  assert.ok(lignesA.length > 0, 'a : des lignes players');
  const membresA = membresDe(db, w.match_key);
  assert.equal(lignesA.length, membresA.filter((x) => x.ligne_ecrite === 1).length, 'a : une ligne par membre relié');
  const xa = membresA.find((x) => x.membre_id === X);
  assert.ok(xa, 'a : X est un membre écrit');
  assert.deepEqual([xa.side, xa.player_id, xa.ligne_ecrite], ['home', null, 0], 'a : X sans player_id');
  assert.equal(lignesA.some((l) => l.player_id === ID_X), false, 'a : X sans ligne');
  assert.deepEqual([extraitDe(db, w.match_key)?.lu_le, extraitDe(db, w.match_key)?.game_id], [iso(T1), w.gameId], 'a : l’extrait lu à T1');
  assert.equal(m.ctx.annuairesDus, true, 'a : annuaires dus');

  // b. + 3 h : rien à demander, rien d'écrit.
  const avantB = etatDe(db);
  const sb = await passer(m, { t: T1 + 3 * H });
  sansException(sb, 'b');
  assert.deepEqual(m.feuilles, [], 'b : 0 feuille');
  assert.equal(etatDe(db), avantB, 'b : tables égales');

  // c. + 6 h : le fichier fait à la main relie X (forme membre, comme T20 de joueurs365Etape.test.mjs).
  m.corrections = [{ matchKey: w.match_key, side: 'home', membreId: X, playerId: ID_X, raison: 'essai : X relié à la main', le: '2026-12-21T10:00:00.000Z' }];
  const sc = await passer(m, { t: T1 + 6 * H });
  sansException(sc, 'c');
  assert.deepEqual(m.feuilles, [], 'c : 0 feuille');
  assert.deepEqual(m.lus, [CHEMIN]);
  assert.deepEqual([sc.details.relances.relancees, sc.details.relances.ecrits], [1, 1], `c : ${JSON.stringify(sc.details.issues)}`);
  assert.deepEqual(sc.details.issues.filter((x) => x.issue === 'ecrivain' || x.motif === 'rangee-changee'), [], 'c : ni ecrivain ni rangee-changee');
  assert.deepEqual(sc.details.refusEcrivain, {}, 'c : aucun refus de l’écrivain');
  const xc = membresDe(db, w.match_key).find((x) => x.membre_id === X);
  assert.deepEqual([xc?.player_id, xc?.ligne_ecrite], [ID_X, 1], 'c : X relié');
  assert.equal(lignesDe(db, w.match_key).filter((l) => l.player_id === ID_X).length, 1, 'c : la ligne de X écrite');
  assert.equal(marqueDe(db, w.match_key)?.etat, 'ecrit');
  assert.equal(sc.details.corrections.empreinte, J.empreinteDesCorrections(m.corrections, new Map()), 'c : la relance faite pour ce fichier');

  // d1. Score corrigé (SQL_365.corrige, domicile + 1 : joueurs365Magasin.test.mjs:204, 943-946), passe DÉBRANCHÉE à + 9 h.
  const row = db.prepare("SELECT home_goals, away_goals, json_extract(meta, '$.reason') AS reason FROM matches WHERE match_key = ?").get(w.match_key);
  assert.equal(Number(db.prepare(M.SQL_365.corrige).run(row.home_goals + 1, row.away_goals, iso(T1 + 8 * H), row.reason ?? null, w.source_ref, w.match_key).changes), 1);
  const sd1 = await passer(m, { t: T1 + 9 * H, enService: false });
  sansException(sd1, 'd1');
  assert.equal(sd1.details.enService, false);
  assert.deepEqual(m.feuilles, [], 'd1 : 0 feuille');
  assert.equal(sd1.details.retrait.retires, 1, `d1 : ${JSON.stringify(sd1.details.retrait)}`);
  assert.deepEqual(lignesDe(db, w.match_key), [], 'd1 : 0 ligne');
  const md1 = marqueDe(db, w.match_key);
  assert.deepEqual([md1?.etat, md1?.le], ['retire', iso(T1 + 9 * H)], 'd1 : marque retire');

  // d2. En service à + 12 h : refait depuis l'extrait rangé, sans requête ; le score n'est plus celui de la feuille.
  const sd2 = await passer(m, { t: T1 + 12 * H, enService: true });
  sansException(sd2, 'd2');
  assert.deepEqual(m.feuilles, [], 'd2 : 0 feuille');
  assert.equal(sd2.details.extraits.relus, 1, `d2 : ${JSON.stringify(sd2.details.issues)}`);
  const md2 = marqueDe(db, w.match_key);
  assert.deepEqual([md2?.etat, md2?.motif], ['refus', 'score-different'], 'd2 : refus score-different');
  assert.deepEqual(lignesDe(db, w.match_key), []);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== T96 (R3b-1, R80)
/** T96 : écrit à T1, puis une passe à T1 + 31 jours (la purge, une fois par jour de Paris) ; `lie` : liensDe rend un pari. */
async function purgerA31Jours(nom, lie) {
  const { db, w, m } = await ecrireAT1(nom);
  m.deps.rattrapageEnService = () => false; // Lot E2b-4b (décision 5) : la seconde fausse, injectée
  m.liens =(x) => (lie && x.source_ref === w.source_ref ? { paris: [{ id: 'p1' }], pronostics: [] } : AUCUN);
  assert.equal(extraitDe(db, w.match_key)?.lu_le, iso(T1), `${nom} : extrait rangé à T1`);
  const s = await passer(m, { t: T1 + 31 * JOUR });
  sansException(s, `${nom} à T1 + 31 jours`);
  assert.deepEqual(m.feuilles, [], `${nom} : 0 feuille`);
  assert.equal(s.details.nuit.jour, '2027-01-22', `${nom} : ${JSON.stringify(s.details.nuit)}`);
  return { db, w, s };
}
test('T96. témoin (3b) sans code, FABRIQUÉ (effectif FotMob, pari lié) : la purge réelle à T1 + 31 jours, le match lié à un pari : extrait gardé, nuit.gardes 1, rien effacé', async () => {
  const { db, w, s } = await purgerA31Jours('t96-lie', true);
  assert.ok(extraitDe(db, w.match_key), 'lié : extrait gardé');
  assert.deepEqual([s.details.nuit.gardes, s.details.nuit.effaces], [1, 0]);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});
test('T96. jumeau (3b) sans code, FABRIQUÉ (effectif FotMob) : le même match non lié (autre base) : extrait effacé, nuit.effaces 1', async () => {
  const { db, w, s } = await purgerA31Jours('t96-non-lie', false);
  assert.equal(extraitDe(db, w.match_key), null, 'non lié : extrait effacé');
  assert.deepEqual([s.details.nuit.gardes, s.details.nuit.effaces], [0, 1]);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== T97 (R3b-1, R68)
test('T97. témoin (3b) sans code, FABRIQUÉ (effectif FotMob) : après une écriture (T95 a), une passe débranchée : 0 feuille, tables égales', async () => {
  const { db, m } = await ecrireAT1('t97');
  const avant = etatDe(db);
  const s = await passer(m, { t: T1 + 3 * H, enService: false });
  sansException(s, 'débranchée');
  assert.equal(s.details.enService, false);
  // Lot E2b-3c (R3c-6, mineur 8) : le résumé de R68, celui d'une passe débranchée (le mode, pas seulement la constante).
  assert.match(s.summary, /^Débranchée : retrait seul/, s.summary);
  assert.deepEqual(m.feuilles, [], '0 feuille');
  assert.equal(etatDe(db), avant, 'tables égales');
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== T98 (R3b-2 sur base)
test('T98. témoin (3b) FABRIQUÉ en SQL (marque vide reprenable, essais 1, posée il y a 30 h ; un membre à ligne_ecrite 1 sans ligne) : l’écrivain réel lève à chaque passe ; T1, + 3 h, + 6 h : 1, 1, puis 0 feuille ; raison mis-de-cote, le match nommé (jumeau : T95 a, écrit)', async () => {
  verifierLaFeuille();
  const db = nouvelleBase('t98');
  const w = poser365(db);
  poserEffectif(db);
  const row = db.prepare("SELECT home_goals, away_goals, controle, json_extract(meta, '$.reason') AS reason FROM matches WHERE match_key = ?").get(w.match_key);
  const plan = { etat: 'vide', motif: 'fin-non-sure', motifs: ['fin-non-sure'], comptes: {} };
  const vide = J.marqueJoueurs365({ plan, avant: null, le: iso(T1 - 30 * H), lueLe: iso(T1 - 31 * H), rangee: { gameId: w.gameId, score: { home: row.home_goals, away: row.away_goals }, reason: row.reason ?? null, controle: row.controle }, revision: J.REVISION_JOUEURS_365 });
  assert.deepEqual([vide.etat, vide.essais], ['vide', 1]);
  // FABRIQUÉ : la marque vide posée par SQL ; un membre à ligne_ecrite 1, sans ligne players (MSDB:4150-4151 : l'écrivain lève).
  assert.equal(Number(db.prepare("UPDATE matches SET meta = json_set(meta, '$.joueurs365', json(?)) WHERE source_ref = ? AND match_key = ?").run(JSON.stringify(vide), w.source_ref, w.match_key).changes), 1);
  db.prepare('INSERT INTO feuilles_joueurs365 (match_key, side, membre_id, statut, ord, player_id, ligne_ecrite, empreinte, revision, ecrit_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(w.match_key, 'home', 99999901, 'titulaire', 0, 'fotmob-999999', 1, 'empreinte-fabriquee', 1, iso(T1 - 30 * H));
  assert.equal(J.aReprendreJoueurs365(vide, { score: { home: row.home_goals, away: row.away_goals }, reason: row.reason ?? null }, { revision: J.REVISION_JOUEURS_365, maintenantMs: T1 }), true, 'la marque vide est reprenable à T1');
  const m = monde(db);
  const feuilles = [];
  const pannes = [];
  let s = null;
  for (const t of [T1, T1 + 3 * H, T1 + 6 * H]) {
    s = await passer(m, { t });
    sansException(s, `T98 à ${iso(t)}`); // Lot E2b-3c (R3c-6, mineur 9) : chaque passe, sans exception
    feuilles.push(m.feuilles.length);
    pannes.push(s.details.courant.pannesEcrivain);
  }
  assert.equal(pannes[0], 1, `l’écrivain réel lève à la 1re passe : ${JSON.stringify(s.details.issues)}`);
  assert.equal(marqueDe(db, w.match_key)?.etat, 'vide', 'rien n’est écrit');
  assert.deepEqual(feuilles, [1, 1, 0], `une feuille, une, puis 0 (pannes de l’écrivain : ${pannes.join(', ')})`);
  // Lot E2b-3c (R3c-6, mineur 9) : une panne de l'écrivain à chacune des deux premières passes, aucune à la 3e ; la borne
  // est de la sorte `ecrivain` (l'écrivain réel lève une Error sans errcode : bornée, R3c-1).
  assert.deepEqual(pannes, [1, 1, 0], `pannes de l’écrivain : ${pannes.join(', ')}`);
  assert.equal(s.details.bornes[w.match_key]?.sorte, 'ecrivain', JSON.stringify(s.details.bornes));
  assert.ok(s.alert?.value?.raisons?.includes('mis-de-cote'), JSON.stringify(s.alert));
  assert.ok(s.alert.value.misDeCote.some((x) => x.match_key === w.match_key), JSON.stringify(s.alert.value.misDeCote));
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== Lot E2b-3c
// Lot E2b-3c (23/12/2026 ; consigne e2b/consignes/C-3-amendement-B.md, § 3, R3c-1 sur base) : l'erreur RÉELLE de la base
// (node:sqlite, errcode entier) qui n'est ni un verrou ni une contrainte arrête la phase (arrêt `magasin`), jamais bornée.
// Rouge attendu au départ, par une assertion (au départ : l'issue `ecrivain` bornée à + 15 h, rien à + 18 h).

// ==================================================================================================== T95 (3c) : R3c-1 sur base
test('T95. témoin (3c) FABRIQUÉ (effectif FotMob, X connu ailleurs, score corrigé par SQL_365.corrige ; `PRAGMA query_only = ON` sur la connexion de la passe à + 12 h et + 15 h) : T95 a, puis d1 ; en service à + 12 h et + 15 h, sans p.liens, l’écrivain réel lève SQLITE_READONLY (errcode 8) : 0 feuille, arrêt magasin, bornes vides, rien d’écrit ; query_only ôté, + 18 h : refait depuis l’extrait, refus score-different (comme d2)', async () => {
  // T95 a : à T1, la feuille demandée, rangée, traduite, écrite.
  const { db, w, m } = await ecrireAT1('t95-3c');
  // d1 (comme T95) : score corrigé (SQL_365.corrige, domicile + 1), passe DÉBRANCHÉE à + 9 h : 0 ligne, marque retire.
  const row = db.prepare("SELECT home_goals, away_goals, json_extract(meta, '$.reason') AS reason FROM matches WHERE match_key = ?").get(w.match_key);
  assert.equal(Number(db.prepare(M.SQL_365.corrige).run(row.home_goals + 1, row.away_goals, iso(T1 + 8 * H), row.reason ?? null, w.source_ref, w.match_key).changes), 1);
  const sd1 = await passer(m, { t: T1 + 9 * H, enService: false });
  sansException(sd1, 'd1');
  assert.equal(sd1.details.retrait.retires, 1, `d1 : ${JSON.stringify(sd1.details.retrait)}`);
  assert.equal(marqueDe(db, w.match_key)?.etat, 'retire', 'd1 : marque retire');
  assert.ok(extraitDe(db, w.match_key), 'd1 : l’extrait reste');
  // FABRIQUÉ : la connexion de la passe (celle que B2 reçoit en p.database) en lecture seule, ôtée en finally.
  db.exec('PRAGMA query_only = ON');
  try {
    let leve = null;
    try {
      db.prepare('UPDATE matches SET updated_at = updated_at WHERE match_key = ?').run(w.match_key);
    } catch (error) {
      leve = error;
    }
    assert.equal(Number(leve?.errcode) & 0xff, 8, `TÉMOIN : une écriture sur cette connexion lève SQLITE_READONLY, errcode réel (${leve?.message} ; errcode ${leve?.errcode})`);
    const avant = etatDe(db);
    for (const t of [T1 + 12 * H, T1 + 15 * H]) {
      const quand = `+ ${(t - T1) / H} h`;
      const s = await passer(m, { t, enService: true, liens: false });
      sansException(s, quand);
      assert.deepEqual(m.feuilles, [], `${quand} : 0 feuille`);
      assert.equal(s.details.courant.arret?.raison, 'magasin', `${quand} : arrêt magasin (${JSON.stringify(s.details.issues)})`);
      assert.deepEqual(s.details.bornes, {}, `${quand} : jamais bornée`);
      assert.equal(etatDe(db), avant, `${quand} : rien d’écrit`);
    }
  } finally {
    db.exec('PRAGMA query_only = OFF');
  }
  // + 18 h, query_only ôté : refait depuis l'extrait rangé, sans requête ; le score n'est plus celui de la feuille.
  const s18 = await passer(m, { t: T1 + 18 * H, enService: true });
  sansException(s18, '+ 18 h');
  assert.deepEqual(m.feuilles, [], '+ 18 h : 0 feuille');
  assert.equal(s18.details.extraits.relus, 1, `+ 18 h : ${JSON.stringify(s18.details.issues)}`);
  const md = marqueDe(db, w.match_key);
  assert.deepEqual([md?.etat, md?.motif], ['refus', 'score-different'], '+ 18 h : refus score-different');
  assert.deepEqual(lignesDe(db, w.match_key), []);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== Lot E2b-4
// Lot E2b-4 (23/12/2026 ; consigne e2b/consignes/C-4-amendement-A.md § 3, § 4.4, R4a-7 à R4a-9 ; relecture-lot-E2b-3c/
// synthese-lot-E2b-3c.md § 7 n° 8, dite R4a-0.8) : la chaîne réelle de B2 sur base, en plus. Au départ, `T109. témoin (4a)`
// seul rouge, par une assertion (la phase 6 est vide) ; les autres ajouts sont « sans code » : verts au départ, rougis par
// leurs mutants (mutants-e2b4-chaine.json, temps (c)).

/** d1 de T95 (K:316-326) : score corrigé (SQL_365.corrige, domicile + 1), passe DÉBRANCHÉE à + 9 h : 0 ligne, marque retire. */
async function corrigerEtDebrancher(db, w, m) {
  const row = db.prepare("SELECT home_goals, away_goals, json_extract(meta, '$.reason') AS reason FROM matches WHERE match_key = ?").get(w.match_key);
  assert.equal(Number(db.prepare(M.SQL_365.corrige).run(row.home_goals + 1, row.away_goals, iso(T1 + 8 * H), row.reason ?? null, w.source_ref, w.match_key).changes), 1);
  const sd1 = await passer(m, { t: T1 + 9 * H, enService: false });
  sansException(sd1, 'd1');
  assert.equal(sd1.details.retrait.retires, 1, `d1 : ${JSON.stringify(sd1.details.retrait)}`);
  assert.equal(marqueDe(db, w.match_key)?.etat, 'retire', 'd1 : marque retire');
  assert.ok(extraitDe(db, w.match_key), 'd1 : l’extrait reste');
  return sd1;
}
/** R4a-7 : le carnet FABRIQUÉ (`[]`, bets.json du dossier base-*) et les liens réels d'une passe (E:324, le vrai creerLiensParis365). */
async function liensReelsDe(db) {
  const cheminParis = path.join(DOSSIER, 'bets.json');
  fs.writeFileSync(cheminParis, '[]', 'utf8');
  const liens = await E.dependancesParDefaut365().liens({ database: db, cheminParis, entrees: () => [] });
  assert.equal(typeof liens?.liensDe, 'function', 'TÉMOIN : les liens réels (creerLiensParis365)');
  return liens;
}
/** R4a-7 : un pronostic gelé FABRIQUÉ du match (une ligne engine_picks), à la clé gelée du jour `jour` (liensParis365.js:25). */
function poserPronostic(db, jour) {
  const g = REP.game;
  const homeId = `fotmob-8${g.homeCompetitor.id}`;
  const awayId = `fotmob-8${g.awayCompetitor.id}`;
  const cle = cleGelee365(homeId, awayId, jour);
  db.prepare('INSERT INTO engine_picks (fixture_key, market_key, version, recorded_at, origin, league, date, home_id, away_id, market_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(cle, 'essai-1x2', 1, '2026-12-19T12:00:00.000Z', 'essai', 'Serie A', jour, homeId, awayId, '1x2');
  assert.equal(Number(db.prepare('SELECT COUNT(*) AS n FROM engine_picks WHERE fixture_key = ?').get(cle).n), 1, `TÉMOIN : le pronostic gelé ${cle} posé`);
}

// ==================================================================================================== R4a-0.8 (§ 7 n° 8)
test('T95. témoin (4a) sans code (R4a-0.8) a. FABRIQUÉ (comme T95 (3c) : effectif FotMob, X connu ailleurs, score corrigé par SQL_365.corrige ; `PRAGMA query_only = ON` à + 12 h et + 15 h) : à + 12 h, l’issue ecrivain de la phase 3 (extraits.pannesEcrivain 1), passesArretees 1, pas encore la raison arret ; à + 15 h, passesArretees 2 et la raison arret ; query_only ôté, + 18 h : passesArretees 0, dernierArretGrave null, plus de raison arret', async () => {
  const { db, w, m } = await ecrireAT1('t95-4a-a');
  await corrigerEtDebrancher(db, w, m);
  db.exec('PRAGMA query_only = ON');
  try {
    const s12 = await passer(m, { t: T1 + 12 * H, enService: true, liens: false });
    sansException(s12, '+ 12 h');
    assert.deepEqual(m.feuilles, [], '+ 12 h : 0 feuille');
    assert.equal(s12.details.courant.arret?.raison, 'magasin', `TÉMOIN : + 12 h, arrêt magasin (T95 (3c)) ${JSON.stringify(s12.details.issues)}`);
    assert.equal(s12.details.extraits.pannesEcrivain, 1, `+ 12 h : une panne de l’écrivain en phase 3 (${JSON.stringify(s12.details.extraits)})`);
    assert.ok(s12.details.issues.some((x) => x.match_key === w.match_key && x.phase === 'extraits' && x.issue === 'ecrivain'), `+ 12 h : l’issue ecrivain au journal (${JSON.stringify(s12.details.issues)})`);
    assert.deepEqual([s12.details.passesArretees, s12.details.dernierArretGrave], [1, 'magasin'], '+ 12 h : une passe arrêtée');
    assert.equal((s12.alert?.value?.raisons ?? []).includes('arret'), false, `+ 12 h : pas encore la raison arret (${JSON.stringify(s12.alert)})`);
    const s15 = await passer(m, { t: T1 + 15 * H, enService: true, liens: false });
    sansException(s15, '+ 15 h');
    assert.deepEqual(m.feuilles, [], '+ 15 h : 0 feuille');
    assert.equal(s15.details.extraits.pannesEcrivain, 1, '+ 15 h : une panne de l’écrivain en phase 3');
    assert.deepEqual([s15.details.passesArretees, s15.details.dernierArretGrave], [2, 'magasin'], '+ 15 h : deux passes arrêtées');
    assert.ok(s15.alert?.value?.raisons?.includes('arret'), `+ 15 h : la raison arret (${JSON.stringify(s15.alert)})`);
    assert.equal(s15.alert.value.passesArretees, 2);
  } finally {
    db.exec('PRAGMA query_only = OFF');
  }
  const s18 = await passer(m, { t: T1 + 18 * H, enService: true });
  sansException(s18, '+ 18 h');
  assert.deepEqual(m.feuilles, [], '+ 18 h : 0 feuille');
  assert.equal(s18.details.extraits.relus, 1, `+ 18 h : ${JSON.stringify(s18.details.issues)}`);
  assert.equal(s18.details.extraits.pannesEcrivain, 0, '+ 18 h : aucune panne de l’écrivain');
  assert.deepEqual([s18.details.passesArretees, s18.details.dernierArretGrave], [0, null], '+ 18 h : remis à zéro (R3c-8)');
  assert.equal((s18.alert?.value?.raisons ?? []).includes('arret'), false, `+ 18 h : plus de raison arret (${JSON.stringify(s18.alert)})`);
  const md = marqueDe(db, w.match_key);
  assert.deepEqual([md?.etat, md?.motif], ['refus', 'score-different'], '+ 18 h : refus score-different');
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

test('T95. jumeau (4a) sans code (R4a-0.8) b. FABRIQUÉ en SQL (comme T98 : marque vide reprenable, essais 1, posée il y a 30 h ; un déclencheur RAISE(ABORT) sur feuilles_joueurs365 : une vraie contrainte à code étendu, octet bas 19, code > 255) : l’écrivain réel lève à chaque passe ; T1, + 3 h, + 6 h : 1, 1, puis 0 feuille ; bornée, sorte ecrivain ; jamais d’arrêt', async () => {
  verifierLaFeuille();
  const db = nouvelleBase('t95-4a-contrainte');
  const w = poser365(db);
  poserEffectif(db);
  const row = db.prepare("SELECT home_goals, away_goals, controle, json_extract(meta, '$.reason') AS reason FROM matches WHERE match_key = ?").get(w.match_key);
  const plan = { etat: 'vide', motif: 'fin-non-sure', motifs: ['fin-non-sure'], comptes: {} };
  const vide = J.marqueJoueurs365({ plan, avant: null, le: iso(T1 - 30 * H), lueLe: iso(T1 - 31 * H), rangee: { gameId: w.gameId, score: { home: row.home_goals, away: row.away_goals }, reason: row.reason ?? null, controle: row.controle }, revision: J.REVISION_JOUEURS_365 });
  assert.deepEqual([vide.etat, vide.essais], ['vide', 1]);
  // FABRIQUÉ : la marque vide posée par SQL (comme T98, K:389), sans membre fabriqué.
  assert.equal(Number(db.prepare("UPDATE matches SET meta = json_set(meta, '$.joueurs365', json(?)) WHERE source_ref = ? AND match_key = ?").run(JSON.stringify(vide), w.source_ref, w.match_key).changes), 1);
  // FABRIQUÉ : la contrainte réelle, un déclencheur qui refuse toute ligne de feuilles_joueurs365 (SQLITE_CONSTRAINT_TRIGGER).
  db.exec("CREATE TRIGGER essai_contrainte_fabriquee BEFORE INSERT ON feuilles_joueurs365 BEGIN SELECT RAISE(ABORT, 'essai : contrainte fabriquée'); END;");
  let leve = null;
  try {
    db.prepare('INSERT INTO feuilles_joueurs365 (match_key, side, membre_id, statut, ord, player_id, ligne_ecrite, empreinte, revision, ecrit_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(w.match_key, 'home', 99999902, 'titulaire', 0, 'fotmob-999998', 0, 'empreinte-fabriquee', 1, iso(T1 - 30 * H));
  } catch (error) {
    leve = error;
  }
  const code = Number(leve?.errcode);
  assert.ok(Number.isInteger(code) && code > 255 && (code & 0xff) === 19 && /essai : contrainte fabriquée/.test(String(leve?.message)), `TÉMOIN : le déclencheur lève une contrainte à code étendu (${leve?.message} ; errcode ${leve?.errcode})`);
  assert.deepEqual(membresDe(db, w.match_key), [], 'TÉMOIN : rien d’inséré');
  assert.equal(J.aReprendreJoueurs365(vide, { score: { home: row.home_goals, away: row.away_goals }, reason: row.reason ?? null }, { revision: J.REVISION_JOUEURS_365, maintenantMs: T1 }), true, 'la marque vide est reprenable à T1');
  const m = monde(db);
  const feuilles = [];
  const pannes = [];
  const arrets = [];
  let s = null;
  for (const t of [T1, T1 + 3 * H, T1 + 6 * H]) {
    s = await passer(m, { t });
    sansException(s, `b à ${iso(t)}`);
    feuilles.push(m.feuilles.length);
    pannes.push(s.details.courant.pannesEcrivain);
    arrets.push(s.details.courant.arret);
  }
  assert.deepEqual(pannes, [1, 1, 0], `pannes de l’écrivain : ${pannes.join(', ')} (${JSON.stringify(s.details.issues)})`);
  assert.deepEqual(feuilles, [1, 1, 0], `une feuille, une, puis 0 (pannes de l’écrivain : ${pannes.join(', ')})`);
  assert.deepEqual(arrets, [null, null, null], `jamais d’arrêt : ${JSON.stringify(arrets)}`);
  assert.equal(s.details.bornes[w.match_key]?.sorte, 'ecrivain', JSON.stringify(s.details.bornes));
  assert.equal(marqueDe(db, w.match_key)?.etat, 'vide', 'rien n’est écrit');
  assert.deepEqual(lignesDe(db, w.match_key), []);
  assert.deepEqual(membresDe(db, w.match_key), []);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

test('T95. témoin (4a) sans code (R4a-0.8) c. FABRIQUÉ (le monde de T96 (4a) : bets.json `[]`, la ligne engine_picks au 21/12, liens réels ; `PRAGMA query_only = ON` sur la connexion de la passe à T1 + 31 jours) : liens vrais sous une base qui refuse d’écrire : la purge lève (exceptions.purge), nuit.jour inchangé (2026-12-22), l’extrait reste ; query_only ôté, 3 h plus tard : la purge refaite (nuit.jour 2027-01-22, l’extrait effacé)', async () => {
  const { db, w, m } = await ecrireAT1('t95-4a-c');
  m.deps.rattrapageEnService = () => false; // Lot E2b-4b (décision 5) : la seconde fausse, injectée
  assert.equal(m.details.joueurs365?.nuit?.jour, '2026-12-22', `TÉMOIN : la purge de T1 faite (${JSON.stringify(m.details.joueurs365?.nuit)})`);
  poserPronostic(db, '2026-12-21');
  const liensReels = await liensReelsDe(db);
  const t31 = T1 + 31 * JOUR;
  db.exec('PRAGMA query_only = ON');
  try {
    let leve = null;
    try {
      db.prepare('DELETE FROM extraits_joueurs365 WHERE match_key = ?').run('aucun-match');
    } catch (error) {
      leve = error;
    }
    assert.equal(Number(leve?.errcode) & 0xff, 8, `TÉMOIN : un effacement sur cette connexion lève SQLITE_READONLY (${leve?.message} ; errcode ${leve?.errcode})`);
    const avant = etatDe(db);
    const s = await passer(m, { t: t31, liensReels });
    assert.deepEqual(m.feuilles, [], 'sous query_only : 0 feuille');
    assert.equal(typeof s.details.exceptions?.purge, 'string', `sous query_only : la purge lève (${JSON.stringify(s.details.exceptions)})`);
    assert.equal(s.details.nuit?.jour, '2026-12-22', `sous query_only : nuit.jour inchangé (${JSON.stringify(s.details.nuit)})`);
    assert.ok(extraitDe(db, w.match_key), 'sous query_only : l’extrait reste');
    assert.equal(etatDe(db), avant, 'sous query_only : rien d’écrit');
  } finally {
    db.exec('PRAGMA query_only = OFF');
  }
  const s3 = await passer(m, { t: t31 + 3 * H, liensReels });
  sansException(s3, 'query_only ôté');
  assert.deepEqual(m.feuilles, [], 'query_only ôté : 0 feuille');
  assert.deepEqual([s3.details.nuit?.jour, s3.details.nuit?.le, s3.details.nuit?.effaces, s3.details.nuit?.gardes], ['2027-01-22', iso(t31 + 3 * H), 1, 0], `la purge refaite : ${JSON.stringify(s3.details.nuit)}`);
  assert.equal(extraitDe(db, w.match_key), null, 'la purge refaite : l’extrait effacé');
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== R4a-7 (T96 bis)
/** T96 (4a) : écrit à T1, un pronostic gelé du match au jour `jourDuPronostic`, puis une passe à T1 + 31 jours aux liens réels. */
async function purgerA31JoursReels(nom, jourDuPronostic) {
  const { db, w, m } = await ecrireAT1(nom);
  m.deps.rattrapageEnService = () => false; // Lot E2b-4b (décision 5) : la seconde fausse, injectée
  poserPronostic(db, jourDuPronostic);
  const liensReels = await liensReelsDe(db);
  assert.equal(extraitDe(db, w.match_key)?.lu_le, iso(T1), `${nom} : extrait rangé à T1`);
  const s = await passer(m, { t: T1 + 31 * JOUR, liensReels });
  sansException(s, `${nom} à T1 + 31 jours`);
  assert.deepEqual(m.feuilles, [], `${nom} : 0 feuille`);
  assert.equal(s.details.nuit.jour, '2027-01-22', `${nom} : ${JSON.stringify(s.details.nuit)}`);
  return { db, w, s };
}
test('T96. témoin (4a) sans code (R4a-7) FABRIQUÉ (effectif FotMob ; bets.json `[]` dans le dossier base-* ; une ligne engine_picks du match, clé gelée du 19/12, ligue Serie A) : la purge réelle à T1 + 31 jours, p.liens = E.dependancesParDefaut365().liens (le vrai creerLiensParis365) : le match lié à son pronostic gelé, extrait gardé, nuit.gardes 1', async () => {
  const { db, w, s } = await purgerA31JoursReels('t96-4a-lie', '2026-12-19');
  assert.ok(extraitDe(db, w.match_key), 'lié : extrait gardé');
  assert.deepEqual([s.details.nuit.gardes, s.details.nuit.effaces], [1, 0]);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});
test('T96. jumeau (4a) sans code (R4a-7) FABRIQUÉ (le même monde, la ligne engine_picks au 21/12 : hors du jour ± 1, liensParis365.js:145) : extrait effacé, nuit.effaces 1', async () => {
  const { db, w, s } = await purgerA31JoursReels('t96-4a-non-lie', '2026-12-21');
  assert.equal(extraitDe(db, w.match_key), null, 'non lié : extrait effacé');
  assert.deepEqual([s.details.nuit.gardes, s.details.nuit.effaces], [0, 1]);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== R4a-8 (le vrai verrou)
test('T95. témoin (4a) sans code (R4a-8) FABRIQUÉ (effectif FotMob, X connu ailleurs, score corrigé par SQL_365.corrige ; une 2e connexion node:sqlite au même fichier tient BEGIN IMMEDIATE à + 12 h) : T95 a, puis d1 ; en service à + 12 h, liens faux : refait depuis l’extrait par B2, l’écrivain réel attend le busy_timeout (15 s, MSDB:2343) et lève SQLITE_BUSY : 0 feuille, arrêt magasin, bornes et suivis vides, marque retire, sans exception ; ROLLBACK et fermeture en finally ; + 15 h : refus score-different (comme d2) ; au moins 15 s', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { db, w, m } = await ecrireAT1('t95-4a-verrou');
  const fichier = ouvertes.at(-1);
  assert.ok(fs.existsSync(fichier), `TÉMOIN : le fichier de la base (${fichier})`);
  await corrigerEtDebrancher(db, w, m);
  const avant = etatDe(db);
  const autre = new DatabaseSync(fichier);
  let tenu = false;
  try {
    autre.exec('BEGIN IMMEDIATE');
    tenu = true;
    // TÉMOIN : une 3e connexion, sans attente, trouve le verrou d'écriture pris.
    let pris = null;
    const sonde = new DatabaseSync(fichier);
    try {
      sonde.exec('PRAGMA busy_timeout = 0;');
      try {
        sonde.exec('BEGIN IMMEDIATE');
        sonde.exec('ROLLBACK');
      } catch (error) {
        pris = error;
      }
    } finally {
      sonde.close();
    }
    assert.equal(Number(pris?.errcode) & 0xff, 5, `TÉMOIN : le verrou d’écriture tenu par la 2e connexion (${pris?.message} ; errcode ${pris?.errcode})`);
    const debut = performance.now();
    const s = await passer(m, { t: T1 + 12 * H, enService: true, liens: false });
    const duree = performance.now() - debut;
    sansException(s, '+ 12 h');
    assert.deepEqual(m.feuilles, [], '+ 12 h : 0 feuille');
    assert.equal(s.details.extraits.relus, 1, `+ 12 h : refait depuis l’extrait (${JSON.stringify(s.details.issues)})`);
    assert.ok(s.details.issues.some((x) => x.match_key === w.match_key && x.phase === 'extraits' && x.issue === 'ecrivain'), `+ 12 h : l’écrivain a levé (${JSON.stringify(s.details.issues)})`);
    assert.equal(s.details.courant.arret?.raison, 'magasin', `+ 12 h : arrêt magasin (${JSON.stringify(s.details.courant.arret)})`);
    assert.deepEqual([s.details.bornes, s.details.suivis], [{}, {}], '+ 12 h : ni borne ni suivi');
    assert.equal(marqueDe(db, w.match_key)?.etat, 'retire', '+ 12 h : marque retire');
    assert.equal(etatDe(db), avant, '+ 12 h : rien d’écrit');
    assert.ok(duree >= 14_000, `+ 12 h : l’écrivain a attendu le busy_timeout (${Math.round(duree)} ms)`);
  } finally {
    if (tenu) autre.exec('ROLLBACK');
    autre.close();
  }
  // + 15 h, le verrou rendu : refait depuis l'extrait rangé, sans requête ; le score n'est plus celui de la feuille.
  const s15 = await passer(m, { t: T1 + 15 * H, enService: true });
  sansException(s15, '+ 15 h');
  assert.deepEqual(m.feuilles, [], '+ 15 h : 0 feuille');
  assert.equal(s15.details.extraits.relus, 1, `+ 15 h : ${JSON.stringify(s15.details.issues)}`);
  const md = marqueDe(db, w.match_key);
  assert.deepEqual([md?.etat, md?.motif], ['refus', 'score-different'], '+ 15 h : refus score-different');
  assert.deepEqual(lignesDe(db, w.match_key), []);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== R4a-9 (T109)
const MISE_M = '2026-12-23'; // FABRIQUÉ : la mise en service (le jour M) au mercredi 23/12/2026
const T_DETTE = Date.parse('2026-12-24T16:00:00.000Z'); // jeudi 24/12/2026, 17 h à Paris : le lendemain de M
/** R4a-9 : la rangée de la feuille réelle au 19/12 (dette sous M = 23/12), l'effectif et X comme T95 a ; `liste` notée. */
function detteAuMagasin(nom, o = {}) {
  verifierLaFeuille();
  const db = nouvelleBase(nom);
  const w = poser365(db);
  assert.equal(w.date, '2026-12-19');
  poserEffectif(db);
  poserXAilleurs(db);
  const m = monde(db, { mise: MISE_M, compter: true, ...o });
  return { db, w, m };
}
test('T109. témoin (4a) (R4a-9) FABRIQUÉ (effectif FotMob, X connu ailleurs ; mise en service au 23/12/2026, seconde vraie par deps.rattrapageEnService) : la rangée de la feuille réelle posée au 19/12 est dette, hors de la liste de la phase 3 (depuis le 20/12) ; une passe en service le 24/12 à 16 h UTC, liens faux : la phase 6 réelle la demande (1 feuille), B2 l’écrit (marque ecrit, des lignes players, X sans ligne), details.rattrapage la compte (lus 1, ecrits 1) ; + 3 h : 0 feuille (départ : 0 feuille, pas de marque)', async () => {
  const { db, w, m } = detteAuMagasin('t109', { rattrapage: true });
  assert.equal(J.classerRangee365(w.date, { miseEnService: MISE_M, maintenantMs: T_DETTE }), 'dette', 'TÉMOIN : la rangée du 19/12 est dette');
  const s = await passer(m, { t: T_DETTE });
  sansException(s, 'T109 le 24/12');
  assert.equal(s.details.rattrapageEnService, true, 'TÉMOIN : seconde vraie');
  const p3 = m.listes.find((x) => x.depuis === '2026-12-20');
  assert.ok(p3, `TÉMOIN : la liste de la phase 3, depuis le 20/12 (${JSON.stringify(m.listes)})`);
  assert.equal(p3.cles.includes(w.match_key), false, 'TÉMOIN : la rangée du 19/12 hors de la liste de la phase 3');
  assert.deepEqual(m.feuilles, [w.gameId], `la phase 6 demande la feuille de la dette (${JSON.stringify(s.details.issues)})`);
  const mk = marqueDe(db, w.match_key);
  assert.deepEqual([mk?.etat, mk?.le, mk?.lue_le], ['ecrit', iso(T_DETTE), iso(T_DETTE)], `B2 l’écrit : ${JSON.stringify(s.details.issues)}`);
  const lignes = lignesDe(db, w.match_key);
  assert.ok(lignes.length > 0, 'des lignes players');
  assert.equal(lignes.some((l) => l.player_id === ID_X), false, 'X sans ligne');
  const xm = membresDe(db, w.match_key).find((x) => x.membre_id === X);
  assert.deepEqual([xm?.side, xm?.player_id, xm?.ligne_ecrite], ['home', null, 0], 'X membre écrit, sans player_id');
  assert.deepEqual([s.details.rattrapage?.lus, s.details.rattrapage?.ecrits], [1, 1], `details.rattrapage la compte : ${JSON.stringify(s.details.rattrapage)}`);
  const s3 = await passer(m, { t: T_DETTE + 3 * H });
  sansException(s3, 'T109 + 3 h');
  assert.deepEqual(m.feuilles, [], '+ 3 h : 0 feuille');
  assert.equal(marqueDe(db, w.match_key)?.etat, 'ecrit');
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});
test('T109. jumeau (4a) (R4a-9) FABRIQUÉ (le même monde) : seconde fausse, le 24/12 : 0 feuille, aucune liste depuis le 30/11, rien d’écrit ; seconde vraie, une passe le 23/12 (jour M) : 0 feuille', async () => {
  const a = detteAuMagasin('t109-seconde-fausse', { rattrapage: false });
  const sa = await passer(a.m, { t: T_DETTE });
  sansException(sa, 'seconde fausse');
  assert.equal(sa.details.rattrapageEnService, false, 'TÉMOIN : seconde fausse');
  assert.ok(a.m.listes.some((x) => x.depuis === '2026-12-20'), `TÉMOIN : la liste de la phase 3 notée (${JSON.stringify(a.m.listes)})`);
  assert.deepEqual(a.m.feuilles, [], 'seconde fausse : 0 feuille');
  assert.equal(a.m.listes.filter((x) => x.depuis === J.DEBUT_JOUEURS_365).length, 0, `seconde fausse : aucune liste depuis le 30/11 (${JSON.stringify(a.m.listes)})`);
  assert.equal(marqueDe(a.db, a.w.match_key), null, 'seconde fausse : rien d’écrit');
  const b = detteAuMagasin('t109-jour-m', { rattrapage: true });
  const sb = await passer(b.m, { t: Date.parse('2026-12-23T16:00:00.000Z') }); // mercredi 23/12/2026, 17 h à Paris : le jour M
  sansException(sb, 'jour M');
  assert.deepEqual(b.m.feuilles, [], 'le jour M : 0 feuille');
  assert.equal(marqueDe(b.db, b.w.match_key), null, 'le jour M : rien d’écrit');
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

// ==================================================================================================== Lot E2b-4b (R4b-7)
// Lot E2b-4b (24/12/2026 ; consigne e2b/consignes/C-4-amendement-B.md § 3, R4b-7) : la contre-lecture et le lien buteur sur
// la chaîne réelle de B2. Essais « sans code » : verts au départ, rougis par leurs mutants (mutants-e2b4b-chaine.json :
// E:3539 `if (true) {`, E:3608 `if (false &&`, RJ:151 `return false;`). Écrits par l'agent, lancés par l'orchestrateur seul.

/** FABRIQUÉ (joueurs365Rattrapage.test.mjs:90-113, recopiés) : la statistique d'un membre, posée ou baissée ; le but de la 9e
 * (ordre 3, home) donné à un autre titulaire de champ home, sa statistique « Goals » posée. */
const statK = (rep, id, type) => (compo(rep, id)?.stats ?? []).find((s) => s.type === type);
function poserStatK(rep, id, type, name, value) {
  const lm = compo(rep, id);
  if (!Array.isArray(lm.stats)) lm.stats = [];
  const s = lm.stats.find((x) => x.type === type);
  if (s) s.value = value;
  else lm.stats.push({ type, name, value });
}
function butDonneAUnAutreK(rep) {
  const b = rep.game.events.find((e) => e.order === 3);
  assert.deepEqual([b?.eventType?.id, b?.gameTime], [1, 9], 'le but de la 9e de 4732616');
  const buteurs = rep.game.events.filter((e) => e.eventType?.id === 1).map((e) => e.playerId);
  const autre = camp(rep, 'home').lineups.members.find((lm) => lm.statusText === 'Starting' && lm.position?.id !== 1 && !buteurs.includes(lm.id))?.id;
  assert.ok(autre, 'un titulaire de champ home qui n’a pas marqué');
  const s = statK(rep, b.playerId, 27);
  if (s) s.value = String(Number(s.value) - 1);
  b.playerId = autre;
  poserStatK(rep, autre, 27, 'Goals', '1');
}
const BUTEUR_K = 'Buteur (à tout moment)'; // saisiesCotes.js:81 (RJ.MARCHE_BUTEUR_365)
/** Une sélection FABRIQUÉE d'un match de la base : ses noms, Serie A, son coup d'envoi ; `market` au choix. */
const selectionDu = (homeName, awayName, commenceTime, market) => ({ homeName, awayName, league: 'Serie A', commenceTime, status: 'pending', market, pick: 'essai', odds: 2.5 });
/** L'objet du lien d'une rangée (etapes365.js:1250, objetDuLien365, recopié). */
const objetDuLienK = ({ date, homeId, awayId, source_ref, gameId }) => ({ league: 'Serie A', date, home: { teamId: homeId }, away: { teamId: awayId }, source_ref, gameId });
/** Les identifiants des clubs de la feuille, comme poser365 les écrit. */
const clubsDeLaFeuille = () => ({ homeId: `fotmob-8${REP.game.homeCompetitor.id}`, awayId: `fotmob-8${REP.game.awayCompetitor.id}` });
/**
 * Lot E2b-4b (R4b-7) : un carnet FABRIQUÉ (bets-4b-<nom>.json, dans le dossier base-* de l'essai), l'annuaire des clubs de la
 * base de l'essai refait (FABRIQUÉ : rebuildRegistries, pour que clubDuMagasin reconnaisse les noms du carnet ; ensureRegistries
 * ne le refait qu'une fois par processus), puis les liens réels d'une passe (E:324, le vrai creerLiensParis365).
 */
async function liensDuCarnet(db, nom, paris) {
  const { rebuildRegistries } = await import('../src/data/db/identityRegistry.js');
  rebuildRegistries({ database: db });
  const cheminParis = path.join(DOSSIER, `bets-4b-${nom}.json`);
  fs.writeFileSync(cheminParis, JSON.stringify(paris), 'utf8');
  const liens = await E.dependancesParDefaut365().liens({ database: db, cheminParis, entrees: () => [] });
  assert.equal(typeof liens?.liensDe, 'function', 'TÉMOIN : les liens réels (creerLiensParis365)');
  return liens;
}
/** FABRIQUÉ : une 2e rangée « 365: » du 20/12 à 12 h UTC (autres clubs, autres noms, gameId 4900001), écrite par ecrireRangees365. */
function poserAutre365(db) {
  const fin = finDeMatch365(REP.game);
  const date = '2026-12-20';
  const home = 'Essai Domicile Deux';
  const away = 'Essai Exterieur Deux';
  const gameId = 4900001;
  const match_key = M.cleParLesNoms365(date, home, away);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league: 'Serie A', home_name: home, away_name: away,
    home_id: 'fotmob-8000001', away_id: 'fotmob-8000002', fotmob_id: null,
    home_goals: fin.scoreFinal.home, away_goals: fin.scoreFinal.away, updated_at: '2026-12-04T10:00:00.000Z', events: null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T12:00:00.000Z`, leagueKey: 'ITA|Serie A', round: '15', reason: fin.reason ?? null, noSheet: true, controle: 'espn', source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: 'espn'
  };
  const b = M.ecrireRangees365([{ verdict: 'espn', rangee }], { database: db });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${gameId}`, gameId, date, home, away, homeId: 'fotmob-8000001', awayId: 'fotmob-8000002' };
}

test('T109. témoin (4b) sans code (R4b-7) FABRIQUÉ (effectif FotMob, X connu ailleurs) : la feuille réelle écrite à T1 (ecrireAT1), puis la seconde vraie injectée ; à T1 + 50 h, liens faux : la contre-lecture réelle relit la feuille (1 feuille), rien d’écrit (etatDe égal avant et après), ses écarts vides en mémoire', async () => {
  const { db, w, m } = await ecrireAT1('t109-4b');
  m.deps.rattrapageEnService = () => true;
  const avant = etatDe(db);
  const s = await passer(m, { t: T1 + 50 * H });
  sansException(s, 'T109 (4b) à T1 + 50 h');
  assert.equal(s.details.rattrapageEnService, true, 'TÉMOIN : seconde vraie');
  assert.deepEqual(m.feuilles, [w.gameId], `la contre-lecture relit la feuille (${JSON.stringify(s.details.issues)})`);
  assert.equal(etatDe(db), avant, 'rien d’écrit');
  const memoire = s.details.rattrapage?.contreLecture?.memoire ?? [];
  assert.deepEqual(memoire.filter((x) => x?.source_ref === w.source_ref).map((x) => x.ecarts), [[]], `écarts vides en mémoire (${JSON.stringify(s.details.rattrapage?.contreLecture)})`);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});
test('T109. jumeau (4b) sans code (R4b-7) FABRIQUÉ (le même monde ; la feuille relue changée EN MÉMOIRE : le but de la 9e donné à un autre ; un lien faux à un pari buteur) : écarts goals, deroule ; raison contre-lecture ; rien d’écrit', async () => {
  const { db, w, m } = await ecrireAT1('t109-4b-ecart');
  m.deps.rattrapageEnService = () => true;
  m.liens = (x) => (x?.source_ref === w.source_ref ? { paris: [{ id: 'p-buteur', jambe: 0, statut: 'pending', marche: BUTEUR_K, choix: 'essai', cote: 2.5, match: 'dom – ext', coupDEnvoi: REP.game.startTime }], pronostics: [] } : AUCUN);
  const feuille = m.client.feuille;
  m.client.feuille = async (gameId) => {
    const lu = await feuille(gameId);
    butDonneAUnAutreK(lu.donnees);
    return lu;
  };
  const avant = etatDe(db);
  const s = await passer(m, { t: T1 + 50 * H });
  sansException(s, 'T109 jumeau (4b) à T1 + 50 h');
  assert.deepEqual(m.feuilles, [w.gameId], 'TÉMOIN : la feuille relue');
  const memoire = s.details.rattrapage?.contreLecture?.memoire ?? [];
  assert.deepEqual(memoire.filter((x) => x?.source_ref === w.source_ref).map((x) => x.ecarts), [['goals', 'deroule']], JSON.stringify(s.details.rattrapage?.contreLecture));
  assert.ok(s.alert?.value?.raisons?.includes('contre-lecture'), JSON.stringify(s.alert));
  assert.equal(etatDe(db), avant, 'rien d’écrit');
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});

test('T96. témoin (4b) sans code (R4b-7) FABRIQUÉ (le monde de T96 (4a) ; un carnet FABRIQUÉ avec une sélection « Buteur (à tout moment) » du match ; l’annuaire refait ; seconde fausse injectée) : le vrai liensDe rend ce pari ; la purge réelle à T1 + 31 jours : extrait gardé, nuit.gardes 1 ; une autre base, à T1, une 2e rangée FABRIQUÉE plus récente liée à un pari 1N2 : la rangée liée au buteur lue la première', async () => {
  const { db, w, m } = await ecrireAT1('t96-4b-buteur');
  m.deps.rattrapageEnService = () => false;
  const g = REP.game;
  const { homeId, awayId } = clubsDeLaFeuille();
  const buteur = { id: 'k-buteur', createdAt: '2026-12-18T10:00:00.000Z', status: 'pending', legs: [selectionDu(g.homeCompetitor.name, g.awayCompetitor.name, `${w.date}T19:30:00.000Z`, BUTEUR_K)] };
  const liensReels = await liensDuCarnet(db, 't96-4b-buteur', [buteur]);
  const lie = liensReels.liensDe(objetDuLienK({ date: w.date, homeId, awayId, source_ref: w.source_ref, gameId: w.gameId }));
  assert.deepEqual(lie.paris.map((p) => [p.id, p.marche]), [['k-buteur', BUTEUR_K]], `TÉMOIN : le vrai liensDe rend le pari buteur (${JSON.stringify(lie)})`);
  assert.equal(extraitDe(db, w.match_key)?.lu_le, iso(T1), 'TÉMOIN : extrait rangé à T1');
  const s = await passer(m, { t: T1 + 31 * JOUR, liensReels });
  sansException(s, 'T96 (4b) à T1 + 31 jours');
  assert.deepEqual(m.feuilles, [], '0 feuille');
  assert.equal(s.details.nuit?.jour, '2027-01-22', JSON.stringify(s.details.nuit));
  assert.ok(extraitDe(db, w.match_key), 'lié au pari buteur : extrait gardé');
  assert.deepEqual([s.details.nuit.gardes, s.details.nuit.effaces], [1, 0]);
  verifierLaFeuille();
  const db2 = nouvelleBase('t96-4b-ordre');
  const w2 = poser365(db2);
  poserEffectif(db2);
  poserXAilleurs(db2);
  const autre = poserAutre365(db2);
  const unN2 = { id: 'k-1n2', createdAt: '2026-12-18T10:00:00.000Z', status: 'pending', legs: [selectionDu(autre.home, autre.away, `${autre.date}T12:00:00.000Z`, '1N2')] };
  const liens2 = await liensDuCarnet(db2, 't96-4b-ordre', [unN2, buteur]);
  assert.deepEqual(liens2.liensDe(objetDuLienK(autre)).paris.map((p) => p.id), ['k-1n2'], 'TÉMOIN : la 2e rangée liée au pari 1N2');
  assert.deepEqual(liens2.liensDe(objetDuLienK({ date: w2.date, homeId, awayId, source_ref: w2.source_ref, gameId: w2.gameId })).paris.map((p) => p.id), ['k-buteur'], 'TÉMOIN : la rangée de la feuille liée au pari buteur');
  const m2 = monde(db2, { rattrapage: false });
  const s2 = await passer(m2, { liensReels: liens2 });
  assert.equal(s2.details.liens, undefined, `TÉMOIN : les liens réels disponibles (${s2.details.liens})`);
  assert.deepEqual(m2.feuilles, [w2.gameId, autre.gameId], `la rangée liée au buteur lue la première, puis la plus récente (${JSON.stringify(s2.details.issues)})`);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});
test('T96. jumeau (4b) sans code (R4b-7) FABRIQUÉ (le même monde, le carnet sans la sélection buteur : `[]`) : extrait effacé, nuit.effaces 1', async () => {
  const { db, w, m } = await ecrireAT1('t96-4b-sans');
  m.deps.rattrapageEnService = () => false;
  const liensReels = await liensDuCarnet(db, 't96-4b-sans', []);
  const s = await passer(m, { t: T1 + 31 * JOUR, liensReels });
  sansException(s, 'T96 jumeau (4b) à T1 + 31 jours');
  assert.deepEqual(m.feuilles, [], '0 feuille');
  assert.equal(extraitDe(db, w.match_key), null, 'sans lien : extrait effacé');
  assert.deepEqual([s.details.nuit.gardes, s.details.nuit.effaces], [0, 1]);
  assert.equal(fs.existsSync(JAMAIS), false, 'rien créé au chemin de MATCH_STATS_DB');
});
