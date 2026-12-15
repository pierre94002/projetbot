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
 * Lot Q6 (13/12, révision 2 : les attendus ; synthèse E2a m4, m6, m7, m8 ; décisions D1, D2, D5, D6) : l'attendu de l'essai 5
 * corrigé (m4 : une relecture sans colonne neuve devient « vide » rien-de-neuf de la révision 2, relue une fois le
 * lendemain) ; essais AJOUTÉS Q20 (m6), Q21 (m7), Q22 (m8 a), Q23 (m8 b, c), Q24 (m4, ecritRevision relu dans la base),
 * Q25 (D5, competitionsAvecXg365), Q26 (D6), Q27 (D1, D2 : deux vraies réponses, puis la table du jour). Les essais 1 à 4,
 * 6 et 7 gardent des entrées de révision 1 (le défaut de `entree`) : ce qu'ils gardent ne dépend pas de la révision en cours.
 * Lot Q6-b (13/12, relecture du lot Q6) : le texte de l'essai 6 suit C8 (sa marque « vide » est de la révision 1, sous la
 * révision 2 : « deux fois au plus ») ; essais AJOUTÉS QB3 (C3, « vide » valeurs-exclues), QB4 (C4, refus « deja-a-jour »),
 * QB5 (C5, `xg` de l'écrivain), QB10 (C10, le retour arrière par la table passée en paramètre). Écrits par l'agent du lot
 * Q6-b SANS être lancés ; mutants nommés dans essais-tmp/q6b/mutants-q6b-magasin.json. Lancé par l'orchestrateur :
 * node --test server/test/statistiques365Magasin.test.mjs (depuis p-q6b\code ; les bases dans p-q6b\essais-tmp\e2a-magasin).
 * Lancé par l'orchestrateur : node --test server/test/statistiques365Magasin.test.mjs (depuis le dossier du code de p-q6).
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
  // xG cadré (Q6) passent en révision 2 (avant le lot Q6, la vraie table les gardait à null ; depuis Q6, elle met les trois
  // attendus en révision 2 elle-même : table2 est alors la vraie table, gardée pour ne rien changer d'autre à l'essai).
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
  // Lot Q6 (m4) : « ecrit, révision 2 » seulement si une colonne neuve de la révision 2 est écrite — sinon « vide »
  // rien-de-neuf de la révision 2, qui garde la révision des chiffres déjà écrits (ecritRevision 1), compté à part ; relue
  // une fois le lendemain (24 h après sa date), jamais nommée parmi les rangées sans chiffres ; les chiffres restent.
  const mb = JSON.parse(lireRangee(db, b.source_ref).meta).stats365;
  assert.deepEqual(mb, { etat: 'vide', motif: 'rien-de-neuf', essais: 1, le: iso(T0), gameId: b.gameId, revision: 2, ecritRevision: 1 });
  assert.equal(r3.rienDeNeuf, 1);
  assert.equal(Object.fromEntries(equipes(db, b.match_key).map((l) => [l.side, l])).home.corner_kicks, 7, 'rien d’écrit n’est perdu');
  assert.ok(!M.rangeesSansStatistiques365({ database: db }).some((r) => r.source_ref === b.source_ref), 'des chiffres sont écrits : jamais nommée « sans statistiques »');
  assert.ok(!M.listeStatistiques365({ revision: 2, maintenant: T0 + 23 * H, database: db }).some((r) => r.source_ref === b.source_ref), 'pas avant 24 h');
  assert.ok(M.listeStatistiques365({ revision: 2, maintenant: T0 + 24 * H, database: db }).some((r) => r.source_ref === b.source_ref), 'relue une fois le lendemain');
  // La relecture du lendemain, toujours sans attendus : 2 essais sous la révision 2, plus jamais relue.
  const r4 = M.completerStatistiques365([entree(b, { revision: 2, avant: mb, le: iso(T0 + 24 * H), colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0 + 24 * H), colonnes: table2 });
  assert.deepEqual([r4.ecrits, r4.marques, r4.rienDeNeuf, r4.refus.length], [0, 1, 1, 0]);
  assert.deepEqual(JSON.parse(lireRangee(db, b.source_ref).meta).stats365, { etat: 'vide', motif: 'rien-de-neuf', essais: 2, le: iso(T0 + 24 * H), gameId: b.gameId, revision: 2, ecritRevision: 1 });
  assert.ok(!M.listeStatistiques365({ revision: 2, maintenant: T0 + 100 * H, database: db }).some((r) => r.source_ref === b.source_ref), 'deux essais sous la révision 2 : plus jamais relue');
  // Jumeau : la rangée a, complétée par ses attendus, est « ecrit » de révision 2, sans ecritRevision.
  assert.equal(Object.hasOwn(JSON.parse(lireRangee(db, a.source_ref).meta).stats365, 'ecritRevision'), false);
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
  // Lot Q6-b (C8) : la marque est de la révision 1 (le défaut de `entree`), la révision en cours est 2 : elle sera
  // redemandée deux fois au plus (une prochaine actualisation, puis le lendemain) — « une fois le lendemain » serait faux.
  assert.equal(texte(corners, marquee), "En attente : 365Scores n'a pas encore publié les statistiques de ce match ; l'appli les redemande encore, deux fois au plus (lors d'une prochaine actualisation, puis le lendemain). Sinon, réglez ce pari à la main.");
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

// ---------------------------------------------------------------------------------------------------------------------------
// Lot Q6 (13/12/2026) : essais AJOUTÉS (m4, m6, m7, m8 de la synthèse E2a ; D1, D2, D5, D6). Écrits par l'agent du lot Q6
// SANS être lancés (ils ouvrent une base) ; chaque garde a son mutant nommé dans essais-tmp/q6/mutants-q6-magasin.json.
// Les entrées sont de la révision 2 (D1), écrite en clair : l'essai garde la règle de la révision 2, quoi que devienne
// REVISION_365 plus tard.
const R2 = 2;
const parCamp = (database, cle) => Object.fromEntries(equipes(database, cle).map((l) => [l.side, l]));
const lueMarque = (database, ref) => JSON.parse(lireRangee(database, ref).meta).stats365;

test('Q20. Lot Q6 (m6) : un nombre n’écrase jamais un nombre — corner_kicks = 5 avant, 5 après, compté « gardées » ; le camp sans valeur reçoit la neuve ; jumeau : sans valeur d’avant, la neuve s’écrit', () => {
  const db = nouvelleBase('m6');
  const a = poser365(db, { gameId: 4736700, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const b = poser365(db, { gameId: 4736701, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  // Une valeur déjà là (un autre écrivain, ou un chiffre d'avant) : corner_kicks = 5 pour le camp qui reçoit.
  db.prepare('INSERT INTO team_stats (match_key, side, corner_kicks) VALUES (?, ?, ?)').run(a.match_key, 'home', 5);
  const bilan = M.completerStatistiques365([entree(a, { revision: R2, colonnes: { home: neuf(), away: neuf({ corner_kicks: 3 }) } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([bilan.ecrits, bilan.colonnes, bilan.gardees, bilan.refus.length], [1, 15, 1, 0]);
  const pa = parCamp(db, a.match_key);
  assert.equal(pa.home.corner_kicks, 5, '5 avant, 5 après : la valeur déjà là reste');
  assert.equal(pa.away.corner_kicks, 3, 'le camp sans valeur reçoit la neuve');
  assert.equal(pa.home.fouls, 11, 'les autres colonnes du même camp s’écrivent');
  assert.deepEqual([lueMarque(db, a.source_ref).etat, lueMarque(db, a.source_ref).revision], ['ecrit', R2]);
  // Jumeau : la même entrée sur une rangée sans valeur d'avant — la neuve s'écrit, rien de « gardé ».
  const jumeau = M.completerStatistiques365([entree(b, { revision: R2, colonnes: { home: neuf(), away: neuf({ corner_kicks: 3 }) } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([jumeau.ecrits, jumeau.colonnes, jumeau.gardees], [1, 16, 0]);
  assert.equal(parCamp(db, b.match_key).home.corner_kicks, 7);
});

test('Q21. Lot Q6 (m7) : « ecrit » sans aucune valeur, sur une rangée jamais écrite — refus « aucun-chiffre », ROLLBACK : ni marque, ni updated_at, ni sources, ni team_stats, la rangée reste à lire ; jumeau : une seule valeur (un vrai zéro) et c’est écrit', () => {
  const db = nouvelleBase('m7');
  const a = poser365(db, { gameId: 4736710, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const avant = lireRangee(db, a.source_ref);
  const r = M.completerStatistiques365([entree(a, { revision: R2, colonnes: { home: {}, away: { corner_kicks: null } } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual(r.refus.map((x) => [x.source_ref, x.motif]), [[a.source_ref, 'aucun-chiffre']]);
  assert.ok(r.refus[0].detail.includes('sans aucune valeur à écrire'), r.refus[0].detail);
  assert.deepEqual([r.ecrits, r.marques, r.colonnes, r.rienDeNeuf], [0, 0, 0, 0]);
  assert.deepEqual(lireRangee(db, a.source_ref), avant, 'rien n’a bougé : ni marque, ni updated_at, ni sources');
  assert.equal(equipes(db, a.match_key).length, 0);
  assert.ok(M.listeStatistiques365({ revision: R2, maintenant: T0, database: db }).some((x) => x.source_ref === a.source_ref), 'la rangée reste à lire');
  // Jumeau : une seule valeur, corner_kicks 0 (un vrai zéro, jamais pris pour une absence) — écrite, marque « ecrit ».
  const j = M.completerStatistiques365([entree(a, { revision: R2, colonnes: { home: { corner_kicks: 0 }, away: {} } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([j.ecrits, j.colonnes, j.refus.length], [1, 1, 0]);
  assert.deepEqual([lueMarque(db, a.source_ref).etat, parCamp(db, a.match_key).home.corner_kicks], ['ecrit', 0]);
});

test('Q22. Lot Q6 (m8 a) : relire et la porte exigent un contrôle lu par l’étape — rangée « divergent » : refus « rangee-absente », rien d’écrit, la porte seule ne la change pas ; jumeaux « espn » : écrite par l’écrivain, changée par la porte', () => {
  const db = nouvelleBase('m8a');
  const a = poser365(db, { gameId: 4736720, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const b = poser365(db, { gameId: 4736721, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  const c = poser365(db, { gameId: 4736722, home: 'Empoli', away: 'Monza', homeId: 'fotmob-8534', awayId: 'fotmob-6504' });
  db.prepare("UPDATE matches SET controle = 'divergent', meta = json_set(meta, '$.controle', 'divergent') WHERE source_ref = ?").run(a.source_ref);
  const avant = lireRangee(db, a.source_ref);
  const r = M.completerStatistiques365([entree(a, { revision: R2, colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual(r.refus.map((x) => x.motif), ['rangee-absente']);
  assert.ok(r.refus[0].detail.includes('espn, non-controle ou corrige'), r.refus[0].detail);
  assert.deepEqual([r.ecrits, r.marques], [0, 0]);
  assert.deepEqual(lireRangee(db, a.source_ref), avant);
  assert.equal(equipes(db, a.match_key).length, 0);
  // La porte seule (sa requête, avec les paramètres de l'écrivain) : 0 rangée changée sur « divergent », 1 sur « espn ».
  const porte = db.prepare(M.SQL_STATS_365.porte);
  const marqueDe = (x) => JSON.stringify(S.marqueStatistiques365({ etat: 'vide', motif: 'sans-statistiques', le: iso(T0), gameId: x.gameId, revision: R2 }));
  assert.equal(porte.run(0, iso(T0), marqueDe(a), 0, avant.sources, a.source_ref, a.match_key).changes, 0, '« divergent » : la porte reste fermée');
  assert.deepEqual(lireRangee(db, a.source_ref), avant);
  assert.equal(porte.run(0, iso(T0), marqueDe(c), 0, lireRangee(db, c.source_ref).sources, c.source_ref, c.match_key).changes, 1, '« espn » : la porte s’ouvre');
  // Jumeau de l'écrivain : la rangée « espn » s'écrit.
  const j = M.completerStatistiques365([entree(b, { revision: R2, colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([j.ecrits, j.refus.length], [1, 0]);
});

test('Q23. Lot Q6 (m8 b, c) : l’écrivain refuse une marque à la date non ISO exacte, un décimal dans une colonne entière, une valeur au-delà de 100, un xG négatif — « entree-mal-formee », faute dite, rien d’écrit ; jumeau : les mêmes entrées corrigées s’écrivent', () => {
  const db = nouvelleBase('m8bc');
  const a = poser365(db, { gameId: 4736730, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const avant = lireRangee(db, a.source_ref);
  const base = (o) => entree(a, { revision: R2, colonnes: { home: neuf(o), away: neuf() } });
  const sansMillis = { ...base(), marque: { ...base().marque, le: '2026-12-07T10:00:00Z' } };
  const r = M.completerStatistiques365([sansMillis, base({ corner_kicks: 7.5 }), base({ fouls: 101 }), base({ expected_goals: 101 }), base({ expected_goals: -0.1 })], { database: db, maintenant: iso(T0) });
  assert.deepEqual(r.refus.map((x) => x.motif), Array(5).fill('entree-mal-formee'));
  const fautes = r.refus.map((x) => x.detail);
  assert.ok(fautes[0].startsWith('marque mal formée : date « 2026-12-07T10:00:00Z »') && fautes[0].includes('ISO exacte'), fautes[0]);
  assert.equal(fautes[1], 'valeur « 7.5 » (corner_kicks) : un entier attendu [home]');
  assert.equal(fautes[2], 'valeur « 101 » (fouls) : plus de 100 [home]');
  assert.equal(fautes[3], 'valeur « 101 » (expected_goals) : plus de 100 [home]');
  assert.equal(fautes[4], 'valeur « -0.1 » (expected_goals) [home]');
  assert.deepEqual([r.ecrits, r.marques], [0, 0]);
  assert.deepEqual(lireRangee(db, a.source_ref), avant);
  assert.equal(equipes(db, a.match_key).length, 0);
  // Jumeau : ISO exacte, un entier, 100 tout juste, un décimal pour le xG — écrit.
  const j = M.completerStatistiques365([base({ corner_kicks: 7, fouls: 100, expected_goals: 1.52 })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([j.ecrits, j.attendus, j.refus.length], [1, 1, 0]);
  assert.deepEqual([parCamp(db, a.match_key).home.fouls, parCamp(db, a.match_key).home.expected_goals], [100, 1.52]);
});

test('Q24. Lot Q6 (m4) : ecritRevision relu dans la BASE — une relecture « refus » le garde même si l’appelant l’omet ou en donne un autre ; la rangée n’est plus nommée « sans statistiques » ; la relecture qui trouve les attendus pose « ecrit » de révision 2 (sans ecritRevision) et les écrit, les chiffres d’avant intacts', () => {
  const db = nouvelleBase('m4-ecrivain');
  const a = poser365(db, { gameId: 4736740, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const jamais = poser365(db, { gameId: 4736741, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  M.completerStatistiques365([entree(a, { revision: 1, colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0) });
  const lue = () => lueMarque(db, a.source_ref);
  assert.deepEqual([lue().etat, lue().revision, Object.hasOwn(lue(), 'ecritRevision')], ['ecrit', 1, false]);
  // Relecture refusée, l'appelant sans ecritRevision (avant: null) : l'écrivain pose celui de la base (1).
  const r1 = M.completerStatistiques365([entree(a, { revision: R2, etat: 'refus', motif: 'un-seul-camp', le: iso(T0 + H) })], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([r1.marques, r1.refus.length], [1, 0]);
  assert.deepEqual(lue(), { etat: 'refus', motif: 'un-seul-camp', essais: 1, le: iso(T0 + H), gameId: a.gameId, revision: R2, ecritRevision: 1 });
  // L'appelant en donne un autre (2, que la garde de forme laisse passer) : celui de la base reste.
  const faux = entree(a, { revision: R2, etat: 'refus', motif: 'un-seul-camp', avant: lue(), le: iso(T0 + 2 * H) });
  const r2 = M.completerStatistiques365([{ ...faux, marque: { ...faux.marque, ecritRevision: 2 } }], { database: db, maintenant: iso(T0 + 2 * H) });
  assert.deepEqual([r2.marques, r2.refus.length], [1, 0]);
  assert.deepEqual([lue().ecritRevision, lue().essais], [1, 2], 'jamais celui de l’appelant');
  // Jamais nommée « sans statistiques » (ses chiffres sont là) ; jumeau : la rangée jamais écrite, marquée « refus », l'est.
  M.completerStatistiques365([entree(jamais, { revision: R2, etat: 'refus', motif: 'un-seul-camp' })], { database: db, maintenant: iso(T0) });
  assert.deepEqual(M.rangeesSansStatistiques365({ database: db }).map((x) => x.source_ref), [jamais.source_ref]);
  assert.equal(Object.hasOwn(lueMarque(db, jamais.source_ref), 'ecritRevision'), false, 'jamais rien d’écrit : pas d’ecritRevision');
  // La relecture qui trouve les attendus : « ecrit » de révision 2, les trois attendus écrits, rien d'autre ne bouge.
  const r3 = M.completerStatistiques365([entree(a, { revision: R2, avant: lue(), le: iso(T0 + 3 * H), colonnes: {
    home: neuf({ corner_kicks: 99, expected_goals: 1.52, xgot: 0.79, expected_assists: 0.53 }),
    away: neuf({ expected_goals: 1.03, xgot: 0.62, expected_assists: 0.65 })
  } })], { database: db, maintenant: iso(T0 + 3 * H) });
  assert.deepEqual([r3.ecrits, r3.colonnes, r3.attendus, r3.gardees, r3.refus.length], [1, 6, 1, 0, 0]);
  assert.deepEqual([lue().etat, lue().revision, Object.hasOwn(lue(), 'ecritRevision')], ['ecrit', R2, false]);
  const pa = parCamp(db, a.match_key);
  assert.deepEqual(['home', 'away'].flatMap((k) => [pa[k].expected_goals, pa[k].xgot, pa[k].expected_assists]), [1.52, 0.79, 0.53, 1.03, 0.62, 0.65]);
  assert.equal(pa.home.corner_kicks, 7, 'une colonne de la révision 1 ne se réécrit pas');
  assert.equal(lireRangee(db, a.source_ref).updated_at, iso(T0 + 3 * H));
});

test('Q25. Lot Q6 (D5) : competitionsAvecXg365 fait exécuter SA requête par SQLite — nos rangées avec un expected_goals écrit sous la révision des attendus (marque « ecrit », sinon ecritRevision) ; jamais FotMob, « divergent », d’avant `depuis`, un match sans xG, ni un xG sous une révision plus ancienne', () => {
  const db = nouvelleBase('avec-xg');
  poserFotmob(db);
  db.prepare('UPDATE team_stats SET expected_goals = 1.1 WHERE match_key IN (SELECT match_key FROM matches WHERE source_ref IS NULL)').run();
  const xg = { home: neuf({ expected_goals: 1.2 }), away: neuf({ expected_goals: 0.8 }) };
  const sansXg = { home: neuf(), away: neuf() };
  const poser = (gameId, league, home, away) => poser365(db, { gameId, league, home, away, homeId: `fotmob-${gameId - 4730000}`, awayId: `fotmob-${gameId - 4720000}` });
  const ecrire = (r, revision, colonnes) => assert.equal(M.completerStatistiques365([entree(r, { revision, colonnes })], { database: db, maintenant: iso(T0) }).ecrits, 1);
  const sa = poser(4736750, 'Serie A', 'Lecce', 'Torino');
  ecrire(sa, R2, xg); // compte
  const l1 = poser(4736751, 'Ligue 1', 'Brest', 'Lorient');
  ecrire(l1, R2, sansXg); // écrite, mais sans xG
  const bu = poser(4736752, 'Bundesliga', 'Mainz', 'Bochum');
  ecrire(bu, 1, sansXg); // « ecrit » de révision 1, puis un xG d'un autre écrivain
  db.prepare('UPDATE team_stats SET expected_goals = 0.9 WHERE match_key = ?').run(bu.match_key);
  const er = poser(4736753, 'Eredivisie', 'Utrecht', 'Twente');
  ecrire(er, R2, xg); // puis « divergent »
  db.prepare("UPDATE matches SET controle = 'divergent', meta = json_set(meta, '$.controle', 'divergent') WHERE source_ref = ?").run(er.source_ref);
  const ll = poser(4736754, 'La Liga', 'Getafe', 'Osasuna');
  ecrire(ll, R2, xg); // puis une relecture d'une révision 3 sans rien de neuf : « vide », ecritRevision 2
  poserMarque(db, ll.source_ref, { etat: 'vide', motif: 'rien-de-neuf', essais: 1, le: iso(T0), gameId: ll.gameId, revision: 3, ecritRevision: 2 });
  const jp = poser(4736755, 'Jupiler Pro League', 'Genk', 'Gent');
  ecrire(jp, 1, sansXg); // révision 1, un xG d'un autre écrivain, puis « vide » de révision 2 qui garde ecritRevision 1
  db.prepare('UPDATE team_stats SET expected_goals = 0.7 WHERE match_key = ?').run(jp.match_key);
  poserMarque(db, jp.source_ref, { etat: 'vide', motif: 'rien-de-neuf', essais: 1, le: iso(T0), gameId: jp.gameId, revision: R2, ecritRevision: 1 });
  assert.deepEqual(M.competitionsAvecXg365({ revision: R2, database: db }), ['La Liga', 'Serie A']);
  assert.deepEqual(M.competitionsAvecXg365({ revision: 1, database: db }), ['Bundesliga', 'Jupiler Pro League', 'La Liga', 'Serie A']);
  assert.deepEqual(M.competitionsAvecXg365({ depuis: '2026-12-04', revision: R2, database: db }), [], 'toutes posées le 03/12');
  assert.throws(() => M.competitionsAvecXg365({ database: db }), /révision entière attendue/);
  assert.throws(() => M.competitionsAvecXg365({ revision: 0, database: db }), /révision entière attendue/);
});

test('Q26. Lot Q6 (D6) : l’écrivain suit la table et les exclusions qu’on lui donne — xgot repassé à null : jamais écrit ; une compétition ajoutée aux exclusions de la révision 2 : xG et xgot NULL (comptés « exclues »), xA écrit ; jumeau : la vraie table écrit les trois', () => {
  const db = nouvelleBase('d6');
  const a = poser365(db, { gameId: 4736760, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const b = poser365(db, { gameId: 4736761, home: 'Brest', away: 'Lorient', homeId: 'fotmob-8521', awayId: 'fotmob-8689', league: 'Ligue 1' });
  const c = poser365(db, { gameId: 4736762, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  const att = { expected_goals: 1.52, xgot: 0.79, expected_assists: 0.53 };
  const colonnes = { home: neuf(att), away: neuf(att) };
  const trois = (cle) => { const p = parCamp(db, cle); return ['home', 'away'].flatMap((k) => [p[k].expected_goals, p[k].xgot, p[k].expected_assists]); };
  const sansXgot = S.COLONNES_365.map((l) => (l.colonne === 'xgot' ? { ...l, revision: null } : l));
  const ra = M.completerStatistiques365([entree(a, { revision: R2, colonnes })], { database: db, maintenant: iso(T0), colonnes: sansXgot });
  assert.deepEqual([ra.ecrits, ra.exclues, ra.refus.length], [1, 0, 0]);
  assert.deepEqual(trois(a.match_key), [1.52, null, 0.53, 1.52, null, 0.53], 'xgot à null dans la table : jamais écrit');
  const plus = { ...S.EXCLUSIONS_365, [R2]: { ...S.EXCLUSIONS_365[R2], expected_goals: [...S.EXCLUSIONS_365[R2].expected_goals, 'Ligue 1'], xgot: [...S.EXCLUSIONS_365[R2].xgot, 'Ligue 1'] } };
  const rb = M.completerStatistiques365([entree(b, { revision: R2, colonnes })], { database: db, maintenant: iso(T0), exclusions: plus });
  assert.deepEqual([rb.ecrits, rb.exclues, rb.refus.length], [1, 2, 0]);
  assert.deepEqual(trois(b.match_key), [null, null, 0.53, null, null, 0.53], 'Ligue 1 ajoutée aux exclusions : xG et xgot NULL, xA écrit');
  // Jumeau : la vraie table et les vraies exclusions — les trois attendus écrits en Serie A.
  const rc = M.completerStatistiques365([entree(c, { revision: R2, colonnes })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([rc.ecrits, rc.exclues, rc.attendus], [1, 0, 1]);
  assert.deepEqual(trois(c.match_key), [1.52, 0.79, 0.53, 1.52, 0.79, 0.53]);
});

test('Q27. Lot Q6 (D1, D2) : les attendus de deux vraies réponses écrits en révision 2 — Serie A : xG 1,52 / 1,03, xGOT 0,79 / 0,62, xA 0,53 / 0,65 ; Russie : xG et xGOT NULL (exclus, comptés), xA écrit ; la table du jour relit la rangée et pose xg_p / xg_c', async () => {
  const FIX = path.join(CODE, 'server', 'data', 'fixtures', '365', 'statistiques');
  const reponse = (id) => JSON.parse(fs.readFileSync(path.join(FIX, `stats-${id}.json`), 'utf8'));
  const db = nouvelleBase('attendus');
  const a = poser365(db, { gameId: 4732631, date: '2026-12-03', home: 'Venezia', away: 'Udinese', homeId: 'fotmob-7881', awayId: 'fotmob-8600' });
  const r = poser365(db, { gameId: 4746054, date: '2026-12-03', home: 'Dom Russie', away: 'Ext Russie', homeId: 'fotmob-7101', awayId: 'fotmob-7102', league: 'Premier League - Russia' });
  const ta = S.traduireStatistiques365(reponse(4732631), { gameId: 4732631, revision: R2 });
  const tr = S.traduireStatistiques365(reponse(4746054), { gameId: 4746054, revision: R2 });
  assert.deepEqual([ta.etat, tr.etat], ['ecrit', 'ecrit']);
  const premiere = await construireTableJourJ({ database: db, controle: null, maintenant: new Date(T0) });
  assert.equal(premiere.erreur, null, String(premiere.erreur));
  const bilan = M.completerStatistiques365([entree(a, { revision: R2, colonnes: { home: ta.home, away: ta.away } }), entree(r, { revision: R2, colonnes: { home: tr.home, away: tr.away } })], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([bilan.ecrits, bilan.attendus, bilan.exclues, bilan.refus.length], [2, 2, 2, 0]);
  const pa = parCamp(db, a.match_key);
  assert.deepEqual([pa.home.expected_goals, pa.away.expected_goals], [1.52, 1.03], 'Venezia – Udinese : xG');
  assert.deepEqual([pa.home.xgot, pa.away.xgot], [0.79, 0.62], 'xG cadré');
  assert.deepEqual([pa.home.expected_assists, pa.away.expected_assists], [0.53, 0.65], 'passes attendues');
  const pr = parCamp(db, r.match_key);
  assert.deepEqual([pr.home.expected_goals, pr.away.expected_goals, pr.home.xgot, pr.away.xgot], [null, null, null, null], 'Russie (D2) : jamais de xG ni de xG cadré');
  assert.deepEqual([pr.home.expected_assists, pr.away.expected_assists], [tr.home.expected_assists, tr.away.expected_assists], 'Russie : les passes attendues écrites');
  assert.deepEqual([pr.home.expected_assists, pr.away.expected_assists].sort(), [0.41, 1.26]);
  assert.deepEqual([lueMarque(db, a.source_ref).etat, lueMarque(db, a.source_ref).revision], ['ecrit', R2]);
  // D5 : la Serie A a désormais un xG de 365Scores ; la Russie non (et elle est exclue de toute façon).
  assert.deepEqual(M.competitionsAvecXg365({ revision: R2, database: db }), ['Serie A']);
  // Les lecteurs (point 5 de la consigne) : la table du jour relit la rangée complétée et pose xg_p / xg_c.
  const nuit = await construireTableJourJ({ database: db, controle: null, maintenant: new Date(T0 + 2 * H) });
  assert.equal(nuit.erreur, null, String(nuit.erreur));
  assert.ok(nuit.rencontres.modifiees >= 1, 'la rangée complétée est relue par la table du jour');
  const xg = db.prepare('SELECT t.camp, t.xg_p, t.xg_c FROM day_matches d JOIN team_day t ON t.rencontre = d.rencontre WHERE d.match_key = ? ORDER BY t.camp DESC').all(a.match_key);
  assert.deepEqual(xg.map((x) => [x.camp, x.xg_p, x.xg_c]), [[1, 1.52, 1.03], [0, 1.03, 1.52]]);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Lot Q6-b (13/12/2026, relecture du lot Q6) : essais AJOUTÉS (C3, C4, C5, C10). Écrits par l'agent du lot Q6-b SANS être
// lancés (ils ouvrent une base) ; chaque garde a son mutant nommé dans essais-tmp/q6b/mutants-q6b-magasin.json.
const RUSSIE = 'Premier League - Russia';
const ATTENDUS = { expected_goals: 1.52, xgot: 0.79, expected_assists: 0.53 };
const troisAttendus = (database, cle) => { const p = parCamp(database, cle); return ['home', 'away'].flatMap((k) => [p[k].expected_goals, p[k].xgot, p[k].expected_assists]); };
const estListee = (database, ref, maintenant) => M.listeStatistiques365({ revision: R2, maintenant, database }).some((x) => x.source_ref === ref);

test('QB3. Lot Q6-b (C3, constat H) : une rangée de Russie jamais écrite dont la réponse n’a que xG et xGOT (exclus, D2) — « vide » valeurs-exclues (essai 1), comptée « exclues », ni updated_at, ni sources, ni team_stats ; le calendrier des « vide » : pas relue à +1 h ni à +23 h, relue à +24 h, puis plus jamais ; jumeaux : les mêmes valeurs avec des corners → « ecrit » ; aucune valeur du tout → « aucun-chiffre » (m7) comme au lot Q6', () => {
  const db = nouvelleBase('c3-valeurs-exclues');
  const a = poser365(db, { gameId: 4736800, home: 'Dom Russie A', away: 'Ext Russie A', homeId: 'fotmob-7111', awayId: 'fotmob-7112', league: RUSSIE });
  const b = poser365(db, { gameId: 4736801, home: 'Dom Russie B', away: 'Ext Russie B', homeId: 'fotmob-7113', awayId: 'fotmob-7114', league: RUSSIE });
  const c = poser365(db, { gameId: 4736802, home: 'Dom Russie C', away: 'Ext Russie C', homeId: 'fotmob-7115', awayId: 'fotmob-7116', league: RUSSIE });
  const xgSeuls = { home: { expected_goals: 1.2, xgot: 0.5 }, away: { expected_goals: 0.8, xgot: 0.3 } };
  const avant = lireRangee(db, a.source_ref);
  const r = M.completerStatistiques365([entree(a, { revision: R2, colonnes: xgSeuls })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([r.ecrits, r.marques, r.colonnes, r.exclues, r.rienDeNeuf, r.refus.length], [0, 1, 0, 2, 0, 0], JSON.stringify(r.refus));
  assert.ok(S.MOTIFS_STATISTIQUES_365.includes('valeurs-exclues'), 'motif figé');
  assert.deepEqual(lueMarque(db, a.source_ref), { etat: 'vide', motif: 'valeurs-exclues', essais: 1, le: iso(T0), gameId: a.gameId, revision: R2 });
  const apres = lireRangee(db, a.source_ref);
  assert.deepEqual([apres.updated_at, apres.sources, apres.controle], [avant.updated_at, avant.sources, avant.controle], 'une marque seule : ni updated_at, ni sources');
  assert.equal(equipes(db, a.match_key).length, 0, 'rien dans team_stats');
  // Le calendrier des « vide » (I3) : plus redemandée à chaque passe — ni à +1 h, ni à +23 h ; une fois le lendemain.
  assert.equal(estListee(db, a.source_ref, T0 + H), false, 'pas à la passe suivante');
  assert.equal(estListee(db, a.source_ref, T0 + 23 * H), false, 'pas avant 24 h');
  assert.equal(estListee(db, a.source_ref, T0 + 24 * H), true, 'relue une fois le lendemain');
  // Le lendemain, la même réponse : 2 essais sous la révision 2, plus jamais relue.
  const r2 = M.completerStatistiques365([entree(a, { revision: R2, avant: lueMarque(db, a.source_ref), le: iso(T0 + 24 * H), colonnes: xgSeuls })], { database: db, maintenant: iso(T0 + 24 * H) });
  assert.deepEqual([r2.ecrits, r2.marques, r2.refus.length], [0, 1, 0]);
  assert.deepEqual(lueMarque(db, a.source_ref), { etat: 'vide', motif: 'valeurs-exclues', essais: 2, le: iso(T0 + 24 * H), gameId: a.gameId, revision: R2 });
  assert.equal(estListee(db, a.source_ref, T0 + 100 * H), false, 'deux essais sous la révision 2 : plus jamais relue');
  assert.equal(S.aReprendre365(lueMarque(db, a.source_ref), { revision: R2, maintenant: T0 + 100 * H }), false, 'la règle en clair dit pareil');
  // Jumeau : les mêmes valeurs avec des corners (une colonne permise) → « ecrit », xG et xGOT NULL (exclus, comptés).
  const j = M.completerStatistiques365([entree(b, { revision: R2, colonnes: { home: { ...xgSeuls.home, corner_kicks: 4 }, away: { ...xgSeuls.away, corner_kicks: 2 } } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([j.ecrits, j.marques, j.colonnes, j.exclues, j.refus.length], [1, 0, 2, 2, 0]);
  const pb = parCamp(db, b.match_key);
  assert.deepEqual([pb.home.corner_kicks, pb.away.corner_kicks, pb.home.expected_goals, pb.away.expected_goals, pb.home.xgot, pb.away.xgot], [4, 2, null, null, null, null]);
  assert.deepEqual([lueMarque(db, b.source_ref).etat, lueMarque(db, b.source_ref).revision], ['ecrit', R2]);
  // Jumeau : aucune valeur du tout (pas même exclue) → m7 comme au lot Q6 : « aucun-chiffre », rien d'écrit, la rangée reste à lire.
  const avantC = lireRangee(db, c.source_ref);
  const k = M.completerStatistiques365([entree(c, { revision: R2, colonnes: { home: { expected_goals: null }, away: {} } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual(k.refus.map((x) => x.motif), ['aucun-chiffre']);
  assert.deepEqual([k.ecrits, k.marques], [0, 0]);
  assert.deepEqual(lireRangee(db, c.source_ref), avantC);
  assert.equal(estListee(db, c.source_ref, T0), true, 'la rangée reste à lire');
});

test('QB4. Lot Q6-b (C4, constat I) : une rangée déjà « ecrit » sous la révision de l’entrée ou une plus récente — refus « deja-a-jour », rien ne change (ni les chiffres, ni la marque, ni updated_at, ni sources) : un second « ecrit » de révision 2, une « vide » de révision 2, une entrée de révision 1 ; jumeau : une rangée « ecrit » de révision 1 relue en révision 2 s’écrit toujours', () => {
  const db = nouvelleBase('c4-deja-a-jour');
  const a = poser365(db, { gameId: 4736810, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const b = poser365(db, { gameId: 4736811, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  const premier = M.completerStatistiques365([entree(a, { revision: R2, colonnes: { home: neuf(ATTENDUS), away: neuf(ATTENDUS) } })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([premier.ecrits, premier.refus.length], [1, 0]);
  const rangee = lireRangee(db, a.source_ref);
  const chiffres = equipes(db, a.match_key);
  const autres = { home: neuf({ corner_kicks: 9, expected_goals: 2.2 }), away: neuf({ corner_kicks: 1 }) };
  const r = M.completerStatistiques365([
    entree(a, { revision: R2, le: iso(T0 + H), colonnes: autres }),
    entree(a, { revision: R2, etat: 'vide', motif: 'sans-statistiques', le: iso(T0 + H) }),
    entree(a, { revision: 1, le: iso(T0 + H), colonnes: autres })
  ], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual(r.refus.map((x) => [x.source_ref, x.motif]), [[a.source_ref, 'deja-a-jour'], [a.source_ref, 'deja-a-jour'], [a.source_ref, 'deja-a-jour']]);
  assert.ok(r.refus[0].detail.includes('révision 2'), r.refus[0].detail);
  assert.deepEqual([r.ecrits, r.marques, r.colonnes, r.exclues, r.gardees, r.rienDeNeuf, r.attendus, r.xg], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(lireRangee(db, a.source_ref), rangee, 'ni la marque, ni updated_at, ni sources');
  assert.deepEqual(equipes(db, a.match_key), chiffres, 'ni les chiffres');
  // Jumeau : « ecrit » de révision 1, relue en révision 2 avec ses attendus — écrite (les attendus seuls), « ecrit » de révision 2.
  M.completerStatistiques365([entree(b, { revision: 1, colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0) });
  const j = M.completerStatistiques365([entree(b, { revision: R2, avant: lueMarque(db, b.source_ref), le: iso(T0 + H), colonnes: { home: neuf(ATTENDUS), away: neuf(ATTENDUS) } })], { database: db, maintenant: iso(T0 + H) });
  assert.deepEqual([j.ecrits, j.colonnes, j.attendus, j.xg, j.refus.length], [1, 6, 1, 1, 0]);
  assert.deepEqual([lueMarque(db, b.source_ref).etat, lueMarque(db, b.source_ref).revision], ['ecrit', R2]);
  assert.deepEqual(troisAttendus(db, b.match_key), [1.52, 0.79, 0.53, 1.52, 0.79, 0.53]);
});

test('QB5. Lot Q6-b (C5, constat O) : l’écrivain compte `xg` — les matchs dont l’expected_goals est ÉCRIT ; un match russe (xG et xGOT exclus, xA seul écrit) compte dans `attendus`, jamais dans `xg` ; un xG déjà là (gardé, m6) non plus ; jumeau : la Serie A compte dans les deux', () => {
  const db = nouvelleBase('c5-xg');
  const ru = poser365(db, { gameId: 4736820, home: 'Dom Russie', away: 'Ext Russie', homeId: 'fotmob-7101', awayId: 'fotmob-7102', league: RUSSIE });
  const sa = poser365(db, { gameId: 4736821, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const ga = poser365(db, { gameId: 4736822, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  const colonnes = { home: neuf(ATTENDUS), away: neuf(ATTENDUS) };
  const r = M.completerStatistiques365([entree(ru, { revision: R2, colonnes })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([r.ecrits, r.attendus, r.xg, r.exclues, r.refus.length], [1, 1, 0, 2, 0]);
  assert.deepEqual(troisAttendus(db, ru.match_key), [null, null, 0.53, null, null, 0.53], 'Russie : le xA seul');
  // Un xG déjà là pour les deux camps (un autre écrivain) : gardé (m6), jamais compté comme écrit par 365Scores.
  for (const side of ['home', 'away']) db.prepare('INSERT INTO team_stats (match_key, side, expected_goals) VALUES (?, ?, ?)').run(ga.match_key, side, 1.1);
  const g = M.completerStatistiques365([entree(ga, { revision: R2, colonnes })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([g.ecrits, g.attendus, g.xg, g.gardees, g.refus.length], [1, 1, 0, 2, 0]);
  assert.deepEqual(troisAttendus(db, ga.match_key), [1.1, 0.79, 0.53, 1.1, 0.79, 0.53], 'le xG d’avant reste');
  // Jumeau : la Serie A — l'expected_goals écrit, compté dans les deux.
  const j = M.completerStatistiques365([entree(sa, { revision: R2, colonnes })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([j.ecrits, j.attendus, j.xg, j.exclues, j.refus.length], [1, 1, 1, 0, 0]);
});

test('QB10. Lot Q6-b (C10, retour arrière par D6) : la famille des attendus remise à null dans la table passée en paramètre (REVISION_365 reste 2) — l’écrivain n’écrit aucun attendu : ni sur une rangée jamais écrite (les autres colonnes s’écrivent), ni sur une relecture d’une « ecrit » de révision 1 (« vide » rien-de-neuf, ecritRevision 1) ; jumeau : la vraie table les écrit', () => {
  const db = nouvelleBase('c10-retour-arriere');
  const sansAttendus = S.COLONNES_365.map((l) => (l.famille === 'attendus' ? { ...l, revision: null } : l));
  assert.equal(S.REVISION_365, R2, 'la révision en cours reste 2');
  assert.ok(sansAttendus.some((l) => l.colonne === 'expected_goals' && l.revision === null));
  const a = poser365(db, { gameId: 4736830, home: 'Lecce', away: 'Torino', homeId: 'fotmob-9888', awayId: 'fotmob-9804' });
  const b = poser365(db, { gameId: 4736831, home: 'Genoa', away: 'Cagliari', homeId: 'fotmob-10233', awayId: 'fotmob-8529' });
  const c = poser365(db, { gameId: 4736832, home: 'Empoli', away: 'Monza', homeId: 'fotmob-8534', awayId: 'fotmob-6504' });
  const colonnes = { home: neuf(ATTENDUS), away: neuf(ATTENDUS) };
  const ra = M.completerStatistiques365([entree(a, { revision: R2, colonnes })], { database: db, maintenant: iso(T0), colonnes: sansAttendus });
  assert.deepEqual([ra.ecrits, ra.colonnes, ra.attendus, ra.xg, ra.exclues, ra.refus.length], [1, 16, 0, 0, 0, 0]);
  assert.deepEqual(troisAttendus(db, a.match_key), [null, null, null, null, null, null], 'aucun attendu écrit');
  assert.equal(parCamp(db, a.match_key).home.corner_kicks, 7, 'les autres colonnes s’écrivent');
  // Une relecture (« ecrit » de révision 1) sous la table du retour arrière : rien de neuf — « vide » rien-de-neuf, ecritRevision 1.
  M.completerStatistiques365([entree(b, { revision: 1, colonnes: { home: neuf(), away: neuf() } })], { database: db, maintenant: iso(T0) });
  const rb = M.completerStatistiques365([entree(b, { revision: R2, avant: lueMarque(db, b.source_ref), le: iso(T0 + H), colonnes })], { database: db, maintenant: iso(T0 + H), colonnes: sansAttendus });
  assert.deepEqual([rb.ecrits, rb.marques, rb.rienDeNeuf, rb.attendus, rb.xg, rb.refus.length], [0, 1, 1, 0, 0, 0]);
  assert.deepEqual(lueMarque(db, b.source_ref), { etat: 'vide', motif: 'rien-de-neuf', essais: 1, le: iso(T0 + H), gameId: b.gameId, revision: R2, ecritRevision: 1 });
  assert.deepEqual(troisAttendus(db, b.match_key), [null, null, null, null, null, null]);
  // Jumeau : la vraie table — les trois attendus écrits.
  const rc = M.completerStatistiques365([entree(c, { revision: R2, colonnes })], { database: db, maintenant: iso(T0) });
  assert.deepEqual([rc.ecrits, rc.colonnes, rc.attendus, rc.xg], [1, 22, 1, 1]);
  assert.deepEqual(troisAttendus(db, c.match_key), [1.52, 0.79, 0.53, 1.52, 0.79, 0.53]);
});
