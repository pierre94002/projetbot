/**
 * Lot E2a (07/12/2026), conception E2a v2 § 4, § 5 et § 9 — completerStatistiques365, listeStatistiques365 et
 * rangeesSansStatistiques365 (matchStatsDb.js) SUR UNE VRAIE BASE SQLITE NEUVE. Essai d'INTÉGRATION : écrit par
 * l'agent du lot E2a SANS être lancé ; lancé par l'orchestrateur, jamais par un agent :
 *   node --test server/test/statistiques365Magasin.test.mjs        (depuis le dossier du code de la piste p-365)
 * Les bases sont créées dans <piste>\essais-tmp\e2a-magasin\ (une par cas), puis effacées. L'essai REFUSE DE DÉMARRER
 * si ce dossier n'est pas sous %USERPROFILE%\CoteMaster\bac-a-sable : ailleurs, ce pourrait être la vraie base. Aucune
 * fonction n'est appelée sans `database` (le défaut ouvrirait la base du bac). Aucun réseau.
 * Couvre : B1 (la table du jour relit la rangée quand des chiffres sont écrits, jamais pour une marque seule),
 * l'empreinte sha1 des rangées sans « 365: » inchangée, la garde FotMob (meta.rev), la marque relue en objet JSON,
 * la liste de travail (la règle du § 5 recoupée avec aReprendre365 ; l'ordre), et le passage de révision 1 → 2.
 * Lot E2a-b (07/12, relecture du code E2a) : la liste recoupée aussi en révision 2 (I2 (d)), le score de la rangée lu
 * (m1), les essais comptés par révision (essai 5), et la requête du contrôle des règlements exécutée par SQLite (I7).
 * Lot E2a-Q7 (07/12, décision de Pierre, Q7) : les tirs dans la révision 1 ; l'essai 5 passe le xG (fabriqué) en révision 2
 * au lieu des tirs ; l'essai 7 écrit la famille des tirs de deux vraies réponses (chiffre pour chiffre, NULL pour une clé
 * absente, xG NULL) et fait lire la rangée par le contrôle des règlements (« relevé »).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const CODE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOSSIER = path.join(path.dirname(CODE), 'essais-tmp', 'e2a-magasin');
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
// LE REFUS DE DÉMARRER, avant tout import du magasin : sans lui, c'est peut-être la vraie base.
if (!sousLeBac(DOSSIER) || path.basename(path.dirname(DOSSIER)) !== 'essais-tmp' || /onedrive/i.test(DOSSIER)) {
  throw new Error(`E2a (magasin) refuse de démarrer : ${DOSSIER} n'est pas un dossier essais-tmp sous ${BAC}`);
}
const M = await import('../src/data/db/matchStatsDb.js');
const { TEAM_COLUMNS } = await import('../src/data/db/columns.js');
const { construireTableJourJ } = await import('../src/data/db/dayTable.js');
const S = await import('../src/data/sources365/statistiques365.js');

const sha1 = (t) => crypto.createHash('sha1').update(t).digest('hex');
const H = 3_600_000;
const T0 = Date.parse('2026-12-07T10:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
const ouvertes = [];
let numero = 0;
function nouvelleBase(nom) {
  const file = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-${nom}.db`);
  assert.ok(sousLeBac(file), file);
  const database = M.openDb({ file });
  ouvertes.push(file);
  return database;
}

/** L'empreinte de tout ce qui n'est pas à nous : rangées sans « 365: », leurs joueurs et leurs statistiques d'équipe. */
function empreinteHors365(database) {
  const lignes = database.prepare("SELECT * FROM matches WHERE source_ref IS NULL OR source_ref NOT LIKE '365:%' ORDER BY match_key").all();
  const cles = JSON.stringify(lignes.map((r) => r.match_key));
  const equipes = database.prepare('SELECT * FROM team_stats WHERE match_key IN (SELECT value FROM json_each(?)) ORDER BY match_key, side').all(cles);
  const joueurs = database.prepare('SELECT * FROM players WHERE match_key IN (SELECT value FROM json_each(?)) ORDER BY match_key, side, player_key').all(cles);
  return { lignes: lignes.length, equipes: equipes.length, sha1: sha1(JSON.stringify([lignes, equipes, joueurs])) };
}

/** Une rangée FotMob (avec des statistiques d'équipe et un joueur), écrite par upsertMatches. */
function poserFotmob(database, { date = '2026-12-02', home = 'Vicenza', away = 'Padova', homeId = 'fotmob-9877', awayId = 'fotmob-9881', fotmobId = '4800001' } = {}) {
  const corners = TEAM_COLUMNS.find((c) => c.column === 'corner_kicks').key;
  M.upsertMatches([{
    date, league: 'Serie B', homeName: home, awayName: away, homeId, awayId, fotmobId, homeGoals: 2, awayGoals: 1,
    meta: { rev: 6, kickoff: `${date}T19:30:00.000Z`, reason: null, leagueKey: 'ITA|Serie B', round: '15' },
    events: [{ type: 'goal', minute: 12, side: 'home' }], sources: [`https://www.fotmob.com/match/${fotmobId}`],
    teamStats: { home: { [corners]: 6 }, away: { [corners]: 2 } },
    players: { home: [{ name: 'Joueur Domicile', playerId: 101 }], away: [] }
  }], { database });
}

/** Une rangée « 365: » écrite par l'écrivain d'E1 (ecrireRangees365), comme en service. */
function poser365(database, { gameId, date = '2026-12-03', home, away, homeId, awayId, reason = null, verdict = 'espn', league = 'Serie A', heure = '19:30' }) {
  const match_key = M.cleParLesNoms365(date, home, away);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league, home_name: home, away_name: away, home_id: homeId, away_id: awayId,
    fotmob_id: null, home_goals: 1, away_goals: 0, updated_at: '2026-12-04T10:00:00.000Z',
    events: reason ? [{ type: 'goal', minute: 101, side: 'home' }] : null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T${heure}:00.000Z`, leagueKey: 'ITA|Serie A', round: '14', reason, noSheet: true, controle: verdict, source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: verdict
  };
  const b = M.ecrireRangees365([{ verdict, rangee }], { database });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${gameId}`, gameId };
}
const lireRangee = (database, ref) => database.prepare('SELECT match_key, updated_at, meta, sources, controle FROM matches WHERE source_ref = ?').get(ref);
const equipes = (database, cle) => database.prepare('SELECT * FROM team_stats WHERE match_key = ? ORDER BY side').all(cle);
const poserMarque = (database, ref, marque) => database.prepare("UPDATE matches SET meta = json_set(meta, '$.stats365', json(?)) WHERE source_ref = ?").run(JSON.stringify(marque), ref);

/** Une entrée de l'écrivain, comme la fabrique l'étape (marqueStatistiques365). */
function entree(r, { etat = 'ecrit', motif = null, avant = null, revision = 1, colonnes = null, le = iso(T0) } = {}) {
  return { source_ref: r.source_ref, match_key: r.match_key, gameId: r.gameId, revision, marque: S.marqueStatistiques365({ etat, motif, avant, le, gameId: r.gameId, revision }), ...(colonnes ? { colonnes } : {}) };
}
const neuf = (o = {}) => ({ corner_kicks: 7, offsides: 2, red_cards: 0, fouls: 11, woodwork: null, throw_ins: 20, goalkeeper_saves: 3, ball_possession: 54, free_kicks: 12, ...o });

before(() => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
});
after(() => {
  for (const f of ouvertes) M.closeDb(f);
  fs.rmSync(DOSSIER, { recursive: true, force: true });
});

test('1. B1 : des chiffres écrits font avancer updated_at et la table du jour relit la rangée ; une marque seule ne touche ni updated_at, ni sources, ni la table', async () => {
  const db = nouvelleBase('b1');
  poserFotmob(db);
  const a = poser365(db, { gameId: 4736332, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const b = poser365(db, { gameId: 4736333, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  const premiere = await construireTableJourJ({ database: db, controle: null, maintenant: new Date(T0) });
  assert.equal(premiere.erreur, null, String(premiere.erreur));
  assert.equal(premiere.mode, 'construction');
  assert.equal(premiere.rencontres.refusees.length, 0, JSON.stringify(premiere.rencontres.refusees));
  const avantA = lireRangee(db, a.source_ref);
  const avantB = lireRangee(db, b.source_ref);

  const bilan = M.completerStatistiques365([entree(a, { colonnes: { home: neuf(), away: neuf({ corner_kicks: 3, ball_possession: 46 }) } })], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([bilan.ecrits, bilan.marques, bilan.colonnes, bilan.refus.length], [1, 0, 16, 0]);
  const apresA = lireRangee(db, a.source_ref);
  assert.equal(apresA.updated_at, iso(T0 + H), 'des chiffres : updated_at avance');
  assert.deepEqual(JSON.parse(apresA.sources), [...JSON.parse(avantA.sources), S.adresseStatistiques365(4736332)]);
  assert.equal(apresA.controle, avantA.controle);
  assert.equal(JSON.parse(apresA.meta).reason, JSON.parse(avantA.meta).reason);
  const parCote = Object.fromEntries(equipes(db, a.match_key).map((l) => [l.side, l]));
  assert.deepEqual([parCote.home.corner_kicks, parCote.home.ball_possession, parCote.home.woodwork, parCote.away.corner_kicks, parCote.away.ball_possession], [7, 54, null, 3, 46]);
  for (const c of TEAM_COLUMNS) if (!S.colonnesPermises365({ revision: 1 }).includes(c.column)) assert.equal(parCote.home[c.column], null, `${c.column} : jamais écrite en révision 1`);
  const nuit1 = await construireTableJourJ({ database: db, controle: null, maintenant: new Date(T0 + 2 * H) });
  assert.equal(nuit1.erreur, null, String(nuit1.erreur));
  assert.equal(nuit1.mode, 'nuit');
  assert.equal(nuit1.rencontres.modifiees, 1, 'la rangée complétée est relue par la table du jour (B1)');

  const marque = M.completerStatistiques365([entree(b, { etat: 'vide', motif: 'sans-statistiques' })], { database: db, maintenant: iso(T0 + 3 * H) });
  assert.deepEqual([marque.ecrits, marque.marques], [0, 1]);
  const apresB = lireRangee(db, b.source_ref);
  assert.equal(apresB.updated_at, avantB.updated_at, 'une marque seule : updated_at ne bouge pas');
  assert.equal(apresB.sources, avantB.sources);
  assert.equal(equipes(db, b.match_key).length, 0, 'aucune ligne de team_stats pour une marque seule');
  const nuit2 = await construireTableJourJ({ database: db, controle: null, maintenant: new Date(T0 + 4 * H) });
  assert.equal(nuit2.erreur, null, String(nuit2.erreur));
  assert.equal(nuit2.rencontres.modifiees, 0, 'une marque seule ne fait rien relire');
  assert.equal(nuit2.mode, 'rien', 'rien à relire : la table du jour ne fait rien');
});

test('2. Empreinte : les rangées sans « 365: » (FotMob), leurs statistiques et leurs joueurs restent à l’octet, quoi que fassent l’écrivain et la liste', () => {
  const db = nouvelleBase('empreinte');
  poserFotmob(db);
  poserFotmob(db, { date: '2026-12-04', home: 'Bari', away: 'Pisa', homeId: 'fotmob-7943', awayId: 'fotmob-6479', fotmobId: '4800002' });
  const a = poser365(db, { gameId: 4736340, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const avant = empreinteHors365(db);
  assert.deepEqual([avant.lignes, avant.equipes], [2, 4]);
  M.listeStatistiques365({ revision: 1, maintenant: T0, database: db });
  M.completerStatistiques365([entree(a, { colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0) });
  // Une entrée qui viserait une rangée FotMob par sa clé : refusée (aucune rangée « 365: » sous ce source_ref).
  const fotmobCle = db.prepare('SELECT match_key FROM matches WHERE source_ref IS NULL LIMIT 1').get().match_key;
  const piege = M.completerStatistiques365([{ ...entree(a, { colonnes: { home: neuf(), away: neuf() } }), match_key: fotmobCle }], { database: db, maintenant: iso(T0) });
  assert.deepEqual(piege.refus.map((r) => r.motif), ['rangee-absente']);
  M.rangeesSansStatistiques365({ database: db });
  assert.deepEqual(empreinteHors365(db), avant);
});

test('3. Garde FotMob : une rangée « 365: » que FotMob a touchée (meta.rev) n’est jamais écrite, ni listée, ni nommée', () => {
  const db = nouvelleBase('garde');
  const a = poser365(db, { gameId: 4736350, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(a.source_ref);
  const avant = lireRangee(db, a.source_ref);
  assert.deepEqual(M.listeStatistiques365({ revision: 1, maintenant: T0, database: db }), []);
  assert.deepEqual(M.rangeesSansStatistiques365({ database: db }), []);
  const b = M.completerStatistiques365([entree(a, { colonnes: { home: neuf(), away: neuf() } }), entree(a, { etat: 'vide', motif: 'sans-statistiques' })], { database: db, maintenant: iso(T0) });
  assert.deepEqual(b.refus.map((r) => r.motif), ['porte-fermee', 'porte-fermee']);
  assert.deepEqual([b.ecrits, b.marques], [0, 0]);
  assert.deepEqual(lireRangee(db, a.source_ref), avant, 'rien n’a bougé (ni marque, ni updated_at, ni sources)');
  assert.equal(equipes(db, a.match_key).length, 0);
  // Les entrées mal formées : refusées en clair, jamais une exception, rien d'écrit.
  const mal = M.completerStatistiques365([null, { ...entree(a), source_ref: '365:abc' }, { ...entree(a), gameId: 1 }, { ...entree(a), marque: { etat: 'attendre' } }, { ...entree(a, { colonnes: { home: { corner_kicks: -1 }, away: {} } }) }, { ...entree(a, { colonnes: { home: { inconnue: 1 }, away: {} } }) }], { database: db });
  assert.deepEqual(mal.refus.map((r) => r.motif), Array(6).fill('entree-mal-formee'));
});

test('4. Marque : relue en objet JSON (json(?)), essais comptés, jamais une chaîne ; listée selon la règle du § 5, la même qu’aReprendre365 ; l’ordre et la limite', () => {
  const db = nouvelleBase('marque');
  const cas = [
    ['sans', null, '2026-12-05', 'espn'],
    ['vide-25h', { etat: 'vide', motif: 'sans-statistiques', essais: 1, le: iso(T0 - 25 * H), revision: 1 }, '2026-12-04', 'espn'],
    ['vide-23h', { etat: 'vide', motif: 'sans-statistiques', essais: 1, le: iso(T0 - 23 * H), revision: 1 }, '2026-12-04', 'non-controle'],
    ['vide-2', { etat: 'vide', motif: 'sans-statistiques', essais: 2, le: iso(T0 - 50 * H), revision: 1 }, '2026-12-03', 'espn'],
    ['refus-30h', { etat: 'refus', motif: 'camp-inconnu', essais: 1, le: iso(T0 - 30 * H), revision: 1 }, '2026-12-02', 'corrige'],
    ['ecrit-1', { etat: 'ecrit', motif: null, essais: 1, le: iso(T0 - 30 * H), revision: 1 }, '2026-12-02', 'espn'],
    ['divergent', null, '2026-12-05', 'divergent'],
    ['avant-30-11', null, '2026-11-29', 'espn'],
    ['soiree', null, '2026-12-05', 'espn']
  ];
  const rangees = cas.map(([nom, marque, date, verdict], i) => {
    // L'écrivain d'E1 refuse tout jour avant le 30/11 (DEBUT_365) : la rangée d'avant est posée au 30/11, puis reculée à la main.
    const r = poser365(db, { gameId: 4736400 + i, date: date < '2026-11-30' ? '2026-11-30' : date, home: `Dom ${nom}`, away: `Ext ${nom}`, homeId: `fotmob-${7000 + i}`, awayId: `fotmob-${8000 + i}`, verdict: verdict === 'divergent' ? 'espn' : verdict, heure: nom === 'soiree' ? '20:45' : '15:00' });
    if (date < '2026-11-30') db.prepare('UPDATE matches SET date = ? WHERE source_ref = ?').run(date, r.source_ref);
    if (verdict === 'divergent') db.prepare("UPDATE matches SET controle = 'divergent', meta = json_set(meta, '$.controle', 'divergent') WHERE source_ref = ?").run(r.source_ref);
    if (marque) poserMarque(db, r.source_ref, { ...marque, gameId: r.gameId });
    return { ...r, nom, marque: marque ? { ...marque, gameId: r.gameId } : null, date, verdict };
  });
  const json = db.prepare("SELECT json_type(meta, '$.stats365') t FROM matches WHERE source_ref = ?").get(rangees[1].source_ref);
  assert.equal(json.t, 'object', 'la marque est un objet JSON dans meta, jamais une chaîne');
  const liste = M.listeStatistiques365({ revision: 1, maintenant: T0, database: db });
  const attendus = rangees.filter((r) => r.date >= '2026-11-30' && r.verdict !== 'divergent' && S.aReprendre365(r.marque, { revision: 1, maintenant: T0 }));
  assert.deepEqual(liste.map((r) => r.source_ref).sort(), attendus.map((r) => r.source_ref).sort(), 'la requête et aReprendre365 disent la même chose');
  const nomDe = (ref) => rangees.find((x) => x.source_ref === ref)?.nom ?? ref;
  assert.deepEqual(liste.map((r) => nomDe(r.source_ref)), ['soiree', 'sans', 'vide-25h', 'refus-30h'], 'du plus récent au plus ancien, le coup d’envoi départage');
  assert.deepEqual(liste[2].marque, rangees[1].marque, 'la marque relue en objet');
  assert.equal(liste[0].gameId, rangees[8].gameId);
  // Les prioritaires d'abord ; la limite.
  const prio = M.listeStatistiques365({ revision: 1, maintenant: T0, prioritaires: [rangees[4].match_key], limite: 2, database: db });
  assert.deepEqual(prio.map((r) => r.source_ref), [rangees[4].source_ref, rangees[8].source_ref]);
  // Révision 2 : l'écrite en révision 1 revient.
  assert.ok(M.listeStatistiques365({ revision: 2, maintenant: T0, database: db }).some((r) => r.source_ref === rangees[5].source_ref));
  // Lot E2a-b (I2 (d)) : en révision 2, les « vide » / « refus » de la révision 1 reviennent aussi (essais comptés par
  // révision) ; la requête et aReprendre365 toujours d'accord.
  const liste2 = M.listeStatistiques365({ revision: 2, maintenant: T0, database: db });
  const attendus2 = rangees.filter((r) => r.date >= '2026-11-30' && r.verdict !== 'divergent' && S.aReprendre365(r.marque, { revision: 2, maintenant: T0 }));
  assert.deepEqual(liste2.map((r) => r.source_ref).sort(), attendus2.map((r) => r.source_ref).sort(), 'révision 2 : la requête et aReprendre365 disent la même chose');
  assert.ok(['vide-23h', 'vide-2', 'ecrit-1'].every((nom) => liste2.some((r) => nomDe(r.source_ref) === nom)), 'révision 2 : vide-23h, vide-2 et ecrit-1 reviennent');
  // m1 : le score de la rangée est lu avec elle (poser365 : 1-0).
  assert.deepEqual([liste[0].home_goals, liste[0].away_goals], [1, 0]);
  // Le bilan : toutes nos rangées sans marque « ecrit » depuis le 30/11, jamais « divergent ».
  assert.deepEqual(M.rangeesSansStatistiques365({ database: db }).map((r) => nomDe(r.source_ref)).sort(),['refus-30h', 'sans', 'soiree', 'vide-23h', 'vide-25h', 'vide-2'].sort());
  // Une marque posée par l'écrivain : relue en objet, essais + 1.
  const r = rangees[1];
  M.completerStatistiques365([entree(r, { etat: 'vide', motif: 'sans-statistiques', avant: r.marque, le: iso(T0) })], { database: db });
  const meta = JSON.parse(lireRangee(db, r.source_ref).meta);
  assert.deepEqual(meta.stats365, { etat: 'vide', motif: 'sans-statistiques', essais: 2, le: iso(T0), gameId: r.gameId, revision: 1 });
  assert.equal(meta.controle, 'espn', 'meta.controle intact');
  assert.ok(!M.listeStatistiques365({ revision: 1, maintenant: T0 + 48 * H, database: db }).some((x) => x.source_ref === r.source_ref), 'deux essais : sortie de la liste');
});

test('5. Révision 1 → 2 : seules les colonnes neuves s’écrivent (les anciennes ne bougent pas, même si la réponse a changé) ; puis la rangée sort de la liste', () => {
  const db = nouvelleBase('revision');
  const a = poser365(db, { gameId: 4736500, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  // Lot E2a-Q7 : les tirs sont dans la révision 1 livrée ; la révision 2 s'essaie sur une table FABRIQUÉE où le xG et le
  // xG cadré (Q6) passent en révision 2 (la vraie table les garde à null).
  const table2 = S.COLONNES_365.map((l) => (l.colonne === 'expected_goals' || l.colonne === 'xgot' ? { ...l, revision: 2 } : l));
  const r1 = M.completerStatistiques365([entree(a, { colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0), colonnes: table2 });
  assert.equal(r1.colonnes, 16);
  assert.equal(equipes(db, a.match_key)[0].expected_goals, null, 'révision 1 : pas d’attendus, même si la table les connaît');
  assert.ok(!M.listeStatistiques365({ revision: 1, maintenant: T0 + H, database: db }).length);
  const listee = M.listeStatistiques365({ revision: 2, maintenant: T0 + H, database: db });
  assert.deepEqual(listee.map((r) => r.source_ref), [a.source_ref]);
  const avant = JSON.parse(lireRangee(db, a.source_ref).meta).stats365;
  const r2 = M.completerStatistiques365([entree(a, { revision: 2, avant, le: iso(T0 + 2 * H), colonnes: { home: { ...neuf({ corner_kicks: 99 }), expected_goals: 1.52, xgot: 0.9 }, away: { ...neuf(), expected_goals: 1.03, xgot: null } } })], { database: db, maintenant: iso(T0 + 2 * H), colonnes: table2 });
  assert.deepEqual([r2.ecrits, r2.colonnes], [1, 3]);
  const parCote = Object.fromEntries(equipes(db, a.match_key).map((l) => [l.side, l]));
  assert.deepEqual([parCote.home.expected_goals, parCote.home.xgot, parCote.away.expected_goals, parCote.away.xgot], [1.52, 0.9, 1.03, null]);
  assert.equal(parCote.home.corner_kicks, 7, 'une colonne de la révision 1 ne se réécrit pas en révision 2');
  const meta = JSON.parse(lireRangee(db, a.source_ref).meta);
  // Lot E2a-b (I2 (d)) : les essais se comptent par révision — la première marque de la révision 2 a 1 essai.
  assert.deepEqual([meta.stats365.etat, meta.stats365.revision, meta.stats365.essais], ['ecrit', 2, 1]);
  assert.equal(lireRangee(db, a.source_ref).updated_at, iso(T0 + 2 * H));
  assert.deepEqual(M.listeStatistiques365({ revision: 2, maintenant: T0 + 3 * H, database: db }), []);
  // Une révision 2 sans chiffre neuf : la marque change, updated_at non.
  const b = poser365(db, { gameId: 4736501, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  M.completerStatistiques365([entree(b, { colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0), colonnes: table2 });
  const avantB = lireRangee(db, b.source_ref);
  const r3 = M.completerStatistiques365([entree(b, { revision: 2, avant: JSON.parse(avantB.meta).stats365, colonnes: { home: { ...neuf(), expected_goals: null, xgot: null }, away: { ...neuf(), expected_goals: null, xgot: null } } })], { database: db, maintenant: iso(T0 + 5 * H), colonnes: table2 });
  assert.deepEqual([r3.ecrits, r3.marques], [0, 1]);
  assert.equal(lireRangee(db, b.source_ref).updated_at, avantB.updated_at);
  assert.equal(JSON.parse(lireRangee(db, b.source_ref).meta).stats365.revision, 2);
});

test('6. Lot E2a-b (I6, I7) : lecteursDuControle365().rangeeDeLaSelection fait exécuter SA requête par SQLite — rangée sans marque, marquée par l’écrivain, puis touchée par FotMob (meta.rev) — et le texte du pari suit', async () => {
  const C = await import('../src/data/sources365/controleDesReglements.js');
  const db = nouvelleBase('controle');
  const a = poser365(db, { gameId: 4736600, date: '2026-12-03', home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const ids = { Lecce: 'fotmob-9888', Torino: 'fotmob-9804' };
  const lecteurs = C.lecteursDuControle365({
    openDb: () => db, bets: [], readJsonFile: () => null, cheminRetenus: null, debut365: '2026-11-30',
    clubDuMagasin: (nom) => ids[nom] ?? null, creerLiensParis365: () => ({})
  });
  const corners = { homeName: 'Lecce', awayName: 'Torino', league: 'Serie A', market: 'Total corners' };
  const tirs = { ...corners, market: 'Tirs cadrés par équipe' };
  const texte = (leg, rangee) => C.texteStatistiques365('statistiques-non-relevees', 'le texte d’avant', leg, rangee);
  const sans = lecteurs.rangeeDeLaSelection(corners, '2026-12-03');
  assert.deepEqual(sans, { source_ref: a.source_ref, controle: 'espn', league: 'Serie A', stats365: null, rev: null });
  assert.equal(texte(corners, sans), C.TEXTES_STATISTIQUES_365['pas-encore-lu']());
  assert.equal(texte(tirs, sans), C.TEXTES_STATISTIQUES_365['pas-encore-lu'](), 'Q7 : les tirs permis en révision 1, comme les corners');
  M.completerStatistiques365([entree(a, { etat: 'vide', motif: 'sans-statistiques' })], { database: db, maintenant: iso(T0) });
  const marquee = lecteurs.rangeeDeLaSelection(corners, '2026-12-03');
  assert.deepEqual(marquee.stats365, { etat: 'vide', motif: 'sans-statistiques', essais: 1, le: iso(T0), gameId: 4736600, revision: 1 });
  assert.equal(texte(corners, marquee), "En attente : 365Scores n'a pas encore publié les statistiques de ce match ; l'appli les redemande une fois le lendemain. Sinon, réglez ce pari à la main.");
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.rev', 6) WHERE source_ref = ?").run(a.source_ref);
  const touchee = lecteurs.rangeeDeLaSelection(corners, '2026-12-03');
  assert.equal(touchee.rev, 6);
  assert.equal(texte(corners, touchee), null, 'touchée par FotMob : le texte d’avant, aucune promesse');
  assert.equal(lecteurs.rangeeDeLaSelection({ ...corners, homeName: 'Inconnu' }, '2026-12-03'), null);
});

test('7. Lot E2a-Q7 (décision de Pierre, Q7) : la famille des tirs écrite en révision 1 sur une vraie base — chiffre pour chiffre, NULL pour une clé absente (jamais 0), le xG NULL ; la rangée relue par le contrôle des règlements : un pari de tirs est « relevé »', async () => {
  const C = await import('../src/data/sources365/controleDesReglements.js');
  const FIX = path.join(CODE, 'server', 'data', 'fixtures', '365', 'statistiques');
  const reponse = (id) => JSON.parse(fs.readFileSync(path.join(FIX, `stats-${id}.json`), 'utf8'));
  const TIRS = ['total_shots', 'shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'];
  const db = nouvelleBase('tirs');
  const a = poser365(db, { gameId: 4732631, date: '2026-12-03', home: 'Venezia', away: 'Udinese', homeId: 'fotmob-7881', awayId: 'fotmob-8600' });
  const b = poser365(db, { gameId: 4736353, date: '2026-12-03', home: 'Dom Ekstraklasa', away: 'Ext Ekstraklasa', homeId: 'fotmob-7001', awayId: 'fotmob-7002', league: 'Ekstraklasa' });
  const ta = S.traduireStatistiques365(reponse(4732631), { gameId: 4732631 });
  const tb = S.traduireStatistiques365(reponse(4736353), { gameId: 4736353 });
  assert.deepEqual([ta.etat, tb.etat], ['ecrit', 'ecrit']);
  const bilan = M.completerStatistiques365([entree(a, { colonnes: { home: ta.home, away: ta.away } }), entree(b, { colonnes: { home: tb.home, away: tb.away } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([bilan.ecrits, bilan.marques, bilan.exclues, bilan.refus.length], [2, 0, 0, 0]);
  const pa = Object.fromEntries(equipes(db, a.match_key).map((l) => [l.side, l]));
  assert.deepEqual(TIRS.map((c) => pa.home[c]), [15, 4, 6, 5, 10, 5], 'Venezia (308)');
  assert.deepEqual(TIRS.map((c) => pa.away[c]), [13, 5, 4, 4, 9, 4], 'Udinese (229)');
  for (const c of ['expected_goals', 'xgot', 'expected_assists', 'yellow_cards']) assert.deepEqual([pa.home[c], pa.away[c]], [null, null], `${c} : NULL`);
  const pb = Object.fromEntries(equipes(db, b.match_key).map((l) => [l.side, l]));
  assert.deepEqual([pb.home.shots_insidebox, pb.home.shots_outsidebox, pb.away.shots_insidebox, pb.away.shots_outsidebox], [null, null, null, null], 'non publiés en Ekstraklasa → NULL, jamais 0');
  assert.deepEqual([pb.home.total_shots, pb.away.total_shots, pb.home.shots_on_goal, pb.away.shots_on_goal], [11, 17, 1, 4]);
  // La rangée relue par le contrôle des règlements (sa vraie requête) : la marque « ecrit » de révision 1 couvre les tirs.
  const ids = { Venezia: 'fotmob-7881', Udinese: 'fotmob-8600' };
  const lecteurs = C.lecteursDuControle365({
    openDb: () => db, bets: [], readJsonFile: () => null, cheminRetenus: null, debut365: '2026-11-30',
    clubDuMagasin: (nom) => ids[nom] ?? null, creerLiensParis365: () => ({})
  });
  const tirs = { homeName: 'Venezia', awayName: 'Udinese', league: 'Serie A', market: 'Tirs par équipe' };
  const rangee = lecteurs.rangeeDeLaSelection(tirs, '2026-12-03');
  assert.deepEqual([rangee.source_ref, rangee.stats365.etat, rangee.stats365.revision], [a.source_ref, 'ecrit', 1]);
  assert.equal(C.casStatistiques365(tirs, rangee).cas, 'releve');
  assert.equal(C.casStatistiques365({ ...tirs, market: 'Tirs cadrés par équipe' }, rangee).cas, 'releve');
});
