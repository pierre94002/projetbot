/**
 * I2 du branchement 365Scores (lot E1-a, 03/12/2026), conception C-E1 § 5.5, annexe F.2 — ecrireRangees365 contre
 * les cas de R7 et R8, SUR UNE VRAIE BASE SQLITE NEUVE. Essai d'INTÉGRATION : lancé par l'orchestrateur, jamais par
 * un agent.
 *   node --test server/test/i2Rangees365.test.mjs        (depuis le dossier du code de la piste p-365)
 * Les bases sont créées dans <piste>\essais-tmp\i2\ (une par cas), puis effacées. L'essai REFUSE DE DÉMARRER si ce
 * dossier n'est pas sous %USERPROFILE%\CoteMaster\bac-a-sable : ailleurs, ce pourrait être la vraie base. Aucune
 * fonction n'est appelée sans `database` (le défaut ouvrirait la base du bac). Aucun réseau.
 * Pour chaque cas : le nombre de rangées avant et après, l'empreinte des rangées FotMob (matches sans source_ref,
 * players, team_stats) inchangée à l'octet, et ce que rend ecrireRangees365.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const CODE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOSSIER = path.join(path.dirname(CODE), 'essais-tmp', 'i2');
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
// LE REFUS DE DÉMARRER, avant tout import du magasin : sans lui, c'est peut-être la vraie base.
if (!sousLeBac(DOSSIER) || path.basename(path.dirname(DOSSIER)) !== 'essais-tmp' || /onedrive/i.test(DOSSIER)) {
  throw new Error(`I2 refuse de démarrer : ${DOSSIER} n'est pas un dossier essais-tmp sous ${BAC}`);
}
const M = await import('../src/data/db/matchStatsDb.js');
const { slug } = await import('../src/utils/nameIdentity.js');

const sha1 = (t) => crypto.createHash('sha1').update(t).digest('hex');
const ouvertes = [];
let numero = 0;
function nouvelleBase(nom) {
  const file = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-${nom}.db`);
  assert.ok(sousLeBac(file), file);
  const database = M.openDb({ file });
  ouvertes.push(file);
  return database;
}
const compte = (database) => database.prepare('SELECT COUNT(*) n FROM matches').get().n;
/** L'empreinte de tout ce qui n'est pas à nous : rangées sans source_ref, joueurs, statistiques d'équipe. */
function empreinteFotmob(database) {
  const lignes = database.prepare('SELECT * FROM matches WHERE source_ref IS NULL ORDER BY match_key').all();
  const joueurs = database.prepare('SELECT * FROM players ORDER BY match_key, side, player_key').all();
  const equipes = database.prepare('SELECT * FROM team_stats ORDER BY match_key, side').all();
  return { lignes: lignes.length, joueurs: joueurs.length, sha1: sha1(JSON.stringify([lignes, joueurs, equipes])) };
}

/** Une rangée FotMob, écrite par upsertMatches comme le faisait le fournisseur (avec un joueur si `complete`). */
function poserFotmob(database, { date = '2026-12-02', league = 'Serie B', home = 'Vicenza', away = 'Padova', homeId = 'fotmob-9877', awayId = 'fotmob-9881', hg = 2, ag = 1, fotmobId = '4800001', complete = true, meta } = {}) {
  M.upsertMatches([{
    date, league, homeName: home, awayName: away, homeId, awayId, fotmobId, homeGoals: hg, awayGoals: ag,
    meta: meta ?? (complete ? { rev: 6, kickoff: `${date}T19:30:00.000Z`, reason: null, leagueKey: 'ITA|Serie B', round: '15' } : undefined),
    events: complete ? [{ type: 'goal', minute: 12, side: 'home' }] : undefined, sources: [`https://www.fotmob.com/match/${fotmobId}`],
    players: complete ? { home: [{ name: 'Joueur Domicile', playerId: 101 }], away: [] } : undefined
  }], { database });
  const key = `${date}-${slug(home)}-${slug(away)}`;
  if (!complete) M.markNoSheet([key], 6, { database });
  return key;
}

/** Une rangée E1 (§ 5.1), à la main : I2 ne dépend pas de rangee365.js. */
function rangee({ gameId = 4736332, date = '2026-12-02', league = 'Serie B', home = 'Vicenza', away = 'Padova', homeId = 'fotmob-9877', awayId = 'fotmob-9881', hg = 2, ag = 1, reason = null, verdict = 'espn' } = {}) {
  const match_key = M.cleParLesNoms365(date, home, away);
  return {
    match_key, match_id: `stats-${match_key}`, date, league, home_name: home, away_name: away, home_id: homeId, away_id: awayId,
    fotmob_id: null, home_goals: hg, away_goals: ag, updated_at: '2026-12-03T10:00:00.000Z',
    events: reason ? [{ type: 'goal', minute: 101, side: 'home' }] : null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T19:30:00.000Z`, leagueKey: 'ITA|Serie B', round: '15', reason, noSheet: true, controle: verdict, source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: verdict
  };
}
const entree = (o = {}, plus = {}) => ({ verdict: o.verdict ?? 'espn', rangee: rangee(o), ...plus });

/** Un cas : avant, l'écriture, après ; l'empreinte FotMob ne bouge jamais. */
function cas(database, entrees, attendu, nom) {
  const avant = { n: compte(database), fotmob: empreinteFotmob(database) };
  const b = M.ecrireRangees365(entrees, { database });
  const apres = { n: compte(database), fotmob: empreinteFotmob(database) };
  assert.deepEqual(apres.fotmob, avant.fotmob, `${nom} : une rangée FotMob a changé`);
  assert.deepEqual({ avant: avant.n, apres: apres.n, crees: b.crees, misAJour: b.misAJour, dejaConnues: b.dejaConnues, aNous: b.aNous.length, refus: b.refus.map((r) => r.motif) }, attendu, nom);
  return b;
}

before(() => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
});
after(() => {
  for (const f of ouvertes) M.closeDb(f);
  fs.rmSync(DOSSIER, { recursive: true, force: true });
});

test('I2-1 rangée FotMob complète : même sens et même score → déjà connue ; score différent → désaccord ; rien d’écrit', () => {
  const db = nouvelleBase('fotmob-complete');
  poserFotmob(db);
  cas(db, [entree()], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [] }, 'même score');
  const b = cas(db, [entree({ hg: 3 })], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['desaccord-magasin'] }, 'score différent');
  assert.deepEqual([b.refus[0].variante, b.refus[0].magasin, b.refus[0].s365], ['score', [2, 1], [3, 1]]);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM players').get().n, 1, 'le joueur FotMob est là, rien d’ajouté');
});

test('I2-2 rangée FotMob sans feuille (markNoSheet) : fin normale → déjà connue ; prolongation chez 365Scores → désaccord « fin inconnue »', () => {
  const db = nouvelleBase('fotmob-sans-feuille');
  poserFotmob(db, { complete: false });
  cas(db, [entree()], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [] }, 'fin normale');
  const b = cas(db, [entree({ reason: 'afterextra' })], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['desaccord-magasin'] }, 'prolongation');
  assert.equal(b.refus[0].variante, 'fin-inconnue');
});

test('I2-3 sens inverse : rien d’écrit, refus « sens-inverse »', () => {
  const db = nouvelleBase('sens-inverse');
  poserFotmob(db, { home: 'Padova', away: 'Vicenza', homeId: 'fotmob-9881', awayId: 'fotmob-9877' });
  cas(db, [entree()], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['sens-inverse'] }, 'sens inverse');
});

test('I2-4 ± 1 jour : la veille et le lendemain sont des voisines ; à 2 jours, une rangée est créée', () => {
  const db = nouvelleBase('plus-moins-un-jour');
  poserFotmob(db, { date: '2026-12-01' });
  cas(db, [entree()], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [] }, 'la veille');
  const db2 = nouvelleBase('lendemain');
  poserFotmob(db2, { date: '2026-12-03' });
  cas(db2, [entree()], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [] }, 'le lendemain');
  const db3 = nouvelleBase('deux-jours');
  poserFotmob(db3, { date: '2026-12-04' });
  cas(db3, [entree()], { avant: 1, apres: 2, crees: 1, misAJour: 0, dejaConnues: 0, aNous: 0, refus: [] }, 'à deux jours');
});

test('I2-5 collision de clé : la même clé dans une autre compétition → refus « collision-de-cle »', () => {
  const db = nouvelleBase('collision');
  poserFotmob(db, { league: 'Coppa Italia' });
  const b = cas(db, [entree()], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['collision-de-cle'] }, 'collision');
  assert.match(b.refus[0].detail, /Coppa Italia/);
});

test('I2-6 création, puis source_ref à une autre date → refus ; la reprise → aNous ; contrôle après coup ; correction', () => {
  const db = nouvelleBase('a-nous');
  poserFotmob(db, { home: 'Bari', away: 'Pisa', homeId: 'fotmob-1', awayId: 'fotmob-2' });
  cas(db, [entree({ verdict: 'non-controle' })], { avant: 1, apres: 2, crees: 1, misAJour: 0, dejaConnues: 0, aNous: 0, refus: [] }, 'création');
  const ecrite = db.prepare('SELECT * FROM matches WHERE source_ref = ?').get('365:4736332');
  const r = rangee({ verdict: 'non-controle' });
  assert.deepEqual({ ...ecrite }, { ...r, fotmob_id: null, events: null, lineups: null, shotmap: null, meta: JSON.stringify(r.meta), sources: JSON.stringify(r.sources) }, 'toutes les colonnes du § 5.1');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM players WHERE match_key = ?').get(ecrite.match_key).n, 0, 'rien dans players');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM team_stats WHERE match_key = ?').get(ecrite.match_key).n, 0, 'rien dans team_stats');
  cas(db, [entree({ date: '2026-12-03' })], { avant: 2, apres: 2, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['source-ref-autre-date'] }, 'autre date');
  const reprise = cas(db, [entree({ verdict: 'non-controle' })], { avant: 2, apres: 2, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 1, refus: [] }, 'la reprise');
  assert.deepEqual(reprise.aNous[0], { source_ref: '365:4736332', match_key: ecrite.match_key, date: '2026-12-02', league: 'Serie B', home_name: 'Vicenza', away_name: 'Padova', home_goals: 2, away_goals: 1, reason: null, controle: 'non-controle', misAJour: false });
  cas(db, [entree()], { avant: 2, apres: 2, crees: 0, misAJour: 1, dejaConnues: 0, aNous: 1, refus: [] }, 'non-controle → espn');
  const espn = db.prepare('SELECT controle, meta, updated_at, home_goals FROM matches WHERE source_ref = ?').get('365:4736332');
  assert.deepEqual([espn.controle, JSON.parse(espn.meta).controle, espn.updated_at, espn.home_goals], ['espn', 'espn', ecrite.updated_at, 2], 'controle et meta.controle seuls');
  cas(db, [entree({ verdict: 'divergent' })], { avant: 2, apres: 2, crees: 0, misAJour: 1, dejaConnues: 0, aNous: 1, refus: [] }, 'espn → divergent');
  const corr = cas(db, [entree({ verdict: 'corrige', hg: 3, reason: 'afterextra' })], { avant: 2, apres: 2, crees: 0, misAJour: 1, dejaConnues: 0, aNous: 1, refus: [] }, 'correction de Pierre');
  assert.deepEqual([corr.aNous[0].home_goals, corr.aNous[0].reason, corr.aNous[0].controle], [3, 'afterextra', 'corrige']);
  cas(db, [entree()], { avant: 2, apres: 2, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 1, refus: [] }, 'espn après une correction : gardée');
  assert.equal(db.prepare('SELECT controle FROM matches WHERE source_ref = ?').get('365:4736332').controle, 'corrige');
  assert.deepEqual(M.rangeesDeSource365({ database: db }).map((x) => [x.source_ref, x.controle, x.meta.reason]), [['365:4736332', 'corrige', 'afterextra']]);
  // En lecture seule : sa propre rangée n'est pas une voisine ; la rangée FotMob de Bari - Pisa n'en est pas une.
  const total = db.prepare('SELECT total_changes() n').get().n;
  assert.deepEqual(M.voisinsAuMagasin({ league: 'Serie B', date: '2026-12-02', homeId: 'fotmob-9877', awayId: 'fotmob-9881', homeName: 'Vicenza', awayName: 'Padova', sourceRef: '365:4736332' }, { database: db }), []);
  assert.equal(M.voisinsAuMagasin({ league: 'Serie B', date: '2026-12-02', homeId: 'fotmob-9877', awayId: 'fotmob-9881', homeName: 'Vicenza', awayName: 'Padova' }, { database: db })[0].sens, 'meme');
  assert.equal(db.prepare('SELECT total_changes() n').get().n, total, 'voisinsAuMagasin n’écrit rien');
});

test('I2-7 avant DEBUT_365, verdict hors de la liste, divergent sans rangée : refus comptés, jamais d’exception, rien d’écrit', () => {
  const db = nouvelleBase('garde');
  poserFotmob(db, { home: 'Bari', away: 'Pisa', homeId: 'fotmob-1', awayId: 'fotmob-2' });
  const hors = entree(); hors.verdict = 'en-attente'; hors.rangee.controle = 'en-attente'; hors.rangee.meta.controle = 'en-attente';
  cas(db, [entree({ date: '2026-11-29' }), hors, entree({ verdict: 'divergent' }), null, { verdict: 'espn', rangee: { date: 'x' } }],
    { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['avant-debut-365', 'verdict-interdit', 'verdict-interdit', 'verdict-interdit', 'rangee-mal-formee'] }, 'garde');
  assert.deepEqual(M.rangeesDeSource365({ database: db }), []);
});

test('I2-8 un « corrige » sur une rangée FotMob : refusé (R7), la rangée FotMob intacte', () => {
  const db = nouvelleBase('corrige-fotmob');
  poserFotmob(db);
  cas(db, [entree({ verdict: 'corrige', hg: 3 })], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['desaccord-magasin'] }, 'corrige sur FotMob');
  assert.deepEqual(M.rangeesDeSource365({ database: db }), []);
});

test('I2-9 le jumeau de Vicenza : rangée FotMob sous fotmob-145007 ; avec la liste de l’appelant → déjà connue ; sans elle → collision, jamais un doublon', () => {
  const db = nouvelleBase('jumeau');
  poserFotmob(db, { homeId: 'fotmob-145007' });
  cas(db, [entree({}, { idsDomicile: ['fotmob-9877', 'fotmob-145007'] })], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [] }, 'avec le jumeau');
  cas(db, [entree()], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['collision-de-cle'] }, 'sans le jumeau');
  const db2 = nouvelleBase('jumeau-veille');
  poserFotmob(db2, { date: '2026-12-01', awayId: 'fotmob-9881', homeId: 'fotmob-145007' });
  cas(db2, [entree({}, { idsDomicile: ['fotmob-9877', 'fotmob-145007'] })], { avant: 1, apres: 1, crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [] }, 'jumeau, la veille');
});

test('I2-10 un lot de plusieurs entrées, puis une vieille rangée sans identifiant retrouvée par ses noms', () => {
  const db = nouvelleBase('lot');
  poserFotmob(db);
  poserFotmob(db, { home: 'Cesena', away: 'Modena', homeId: null, awayId: null, fotmobId: '4800002' });
  const zero = entree({ gameId: 9, home: 'Lecce', away: 'Como', homeId: 'fotmob-5', awayId: 'fotmob-6', hg: 0, ag: 0, reason: 'afterpenalties' });
  zero.rangee.events = [];
  cas(db, [entree(), entree({ gameId: 7, home: 'Cesena', away: 'Modena', homeId: 'fotmob-3', awayId: 'fotmob-4' }), entree({ gameId: 8, home: 'Bari', away: 'Pisa', homeId: 'fotmob-1', awayId: 'fotmob-2' }), zero],
    { avant: 2, apres: 4, crees: 2, misAJour: 0, dejaConnues: 2, aNous: 0, refus: [] }, 'lot');
  assert.equal(db.prepare('SELECT events FROM matches WHERE source_ref = ?').get('365:9').events, '[]', 'prolongation sans but : « [] », 0-0 à la 90e pour butsA90');
  assert.equal(db.prepare('SELECT events FROM matches WHERE source_ref = ?').get('365:8').events, null, 'fin normale : NULL');
});

test('I2-11 une base ANCIENNE, sans source_ref ni controle : openDb les ajoute, PUIS crée l’index ; indexAttendus() complet ; la rangée d’avant intacte', () => {
  const file = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-ancienne.db`);
  let db = M.openDb({ file });
  ouvertes.push(file);
  const cleFotmob = poserFotmob(db);
  // La forme d'avant la séance : l'index et les deux colonnes retirés de cette base d'essai.
  db.exec('DROP INDEX idx_matches_source_ref; ALTER TABLE matches DROP COLUMN controle; ALTER TABLE matches DROP COLUMN source_ref;');
  const colonnes = (d) => d.prepare("SELECT name FROM pragma_table_info('matches')").all().map((c) => c.name);
  assert.ok(!colonnes(db).includes('source_ref') && !colonnes(db).includes('controle'));
  const avant = { ...db.prepare('SELECT * FROM matches WHERE match_key = ?').get(cleFotmob) };
  M.closeDb(file);
  db = M.openDb({ file });
  assert.deepEqual(colonnes(db).slice(-2), ['source_ref', 'controle'], 'ajoutées par migrateSchema, en fin de table');
  const index = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'idx_matches_source_ref'").get();
  assert.ok(index, 'l’index est là');
  assert.match(index.sql, /ON matches\(source_ref\) WHERE source_ref IS NOT NULL/);
  assert.ok(M.indexAttendus().includes('idx_matches_source_ref'));
  assert.deepEqual(M.indexAttendus().filter((n) => !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = ?").get(n)), [], 'tous les index attendus');
  assert.deepEqual({ ...db.prepare('SELECT * FROM matches WHERE match_key = ?').get(cleFotmob) }, { ...avant, source_ref: null, controle: null }, 'la rangée d’avant : les deux colonnes nulles, rien d’autre');
  const schema = () => db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY type, name').all().map((r) => `${r.type}|${r.name}|${r.sql}`).join('\n');
  const premier = schema();
  M.closeDb(file);
  db = M.openDb({ file });
  assert.equal(schema(), premier, 'une seconde ouverture ne change rien');
  cas(db, [entree({ gameId: 9, home: 'Bari', away: 'Pisa', homeId: 'fotmob-1', awayId: 'fotmob-2' })], { avant: 1, apres: 2, crees: 1, misAJour: 0, dejaConnues: 0, aNous: 0, refus: [] }, 'écriture sur la base migrée');
});
