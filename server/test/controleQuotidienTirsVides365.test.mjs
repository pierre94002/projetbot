/**
 * Lot CQ-2 (oui de Pierre le 01/01/2027 à 12 h 05 : « Oui, ajoute-les, en orange ») — sous « Chiffres d’équipe
 * impossibles » du contrôle quotidien, une ligne ORANGE par match de la fenêtre où 365Scores a publié des tirs
 * impossibles (la marque meta.stats365 porte le motif « tirs-impossibles », posé par statistiques365.js à une première
 * écriture). 2e tour (relecture Fable du 02/01/2027) : le texte suit l'état des tirs au magasin (le module pur
 * src/data/sources365/tirsAuMagasin365.js) — « vide » : le total gardé, le détail laissé vide ; « a-nettoyer » : le détail
 * faux écrit avant encore au magasin (à côté du rouge) ; « sans-total » : aucun total des tirs au magasin ; « juste » :
 * aucune ligne. Jamais « à vérifier ». Aucun contrôle neuf (35), aucun temps neuf (14), la définition du contrôle
 * inchangée.
 *   node --test test/controleQuotidienTirsVides365.test.mjs        (depuis server/)
 *
 * 1. Les règles pures (dailyChecks.js, __testing) : la ligne et son texte selon l'état, sa clé (jamais celle d'un rouge du
 *    même contrôle), la lecture des marques sur une base en mémoire (les deux bords de la fenêtre, un meta qui n'est pas
 *    du JSON), une lecture ratée.
 * 2. Le contrôle entier, dans une copie isolée de la base d'essai rangée dans un bac simulé (test/aides/bacSimule.mjs :
 *    réseau coupé, heure figée au 05/10/2026 12 h UTC, jamais la vraie base) : la phase « tirs-vides » de
 *    test/aides/script-tirs-vides-365.mjs y plante onze rencontres de coupe (un cas par état), puis lance le contrôle
 *    trois fois (base normale ; seule la lecture des marques en échec ; un meta illisible dans la fenêtre).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SERVEUR } from './aides/isolement.mjs';
import { preparerCopieDeBac, executerDansLeBac } from './aides/bacSimule.mjs';
import * as D from '../src/data/db/dailyChecks.js';
import { controlesDeRencontre } from '../src/data/db/dataHealth.js';
import { MOTIFS_STATISTIQUES_365 } from '../src/data/sources365/statistiques365.js';

const { MOTIF_TIRS_VIDES_365, lireTirsVides365, tirsVides365, depuisAnomalie, DEPUIS_L_ETAPE_12 } = D.__testing;
const SCRIPT = path.join(SERVEUR, 'test', 'aides', 'script-tirs-vides-365.mjs');

/** Les 35 contrôles, dans l'ordre de l'écran (le lot n'en ajoute aucun). */
const CLES_35 = [
  'score-football-data', 'score-football-data-explique', 'buteurs-score', 'gardiens-score', 'score-calendrier', 'score-futur', 'score-absent',
  'doublon-meme-sens', 'doublon-sens-inverse', 'doublon-meme-identifiant', 'club-deux-fois', 'mauvaise-competition', 'clubs-sans-identifiant',
  'rencontres-sans-identifiant', 'joueurs-sans-identifiant', 'chiffres-equipe', 'chiffres-joueurs', 'classement-officiel', 'jaunes-non-releves',
  'corners-non-releves', 'tirs-non-releves', 'zeros-non-releves', 'rencontres-manquantes', 'feuilles-en-retard', 'magasin-a-jour', 'hors-reperes-buts',
  'hors-reperes-statistiques', 'hors-reperes-cartons', 'match-aberrant', 'source-fotmob', 'source-football-data', 'source-odds-api', 'source-api-football',
  'source-claude', 'source-cotes-gratuites'
];
/** Les quatorze temps du contrôle, dans l'ordre (le lot n'en ajoute aucun). */
const ETAPES = [
  'fenêtre', 'contrôles par rencontre', 'doublons', 'audit des scores', 'scores face à football-data', 'scores des fichiers', 'scores dans le temps',
  'identifiants', 'classements officiels', 'zéros non relevés', 'matchs manquants', 'complétude', 'hors repères', 'matchs hors norme'
];
/** Les trois textes de la ligne orange, selon l'état des tirs au magasin (« juste » : aucune ligne). */
const ligne = (dom, ext, jour) => `${dom} – ${ext} du ${jour} : 365Scores a publié des tirs impossibles ; le total des tirs est gardé, leur détail est laissé vide.`;
const ligneANettoyer = (dom, ext, jour) => `${dom} – ${ext} du ${jour} : 365Scores a publié des tirs impossibles ; le détail faux écrit avant est encore au magasin, à nettoyer.`;
const ligneSansTotal = (dom, ext, jour) => `${dom} – ${ext} du ${jour} : 365Scores a publié des tirs impossibles ; aucun total des tirs n’est au magasin.`;
const NON_LUES = 'Marques des statistiques de 365Scores non lues à cette passe : les matchs où 365Scores a publié des tirs impossibles (total gardé, détail laissé vide) n’ont pas pu être listés.';

// ============================================================ 1. les règles pures

const rencontre = (k, date, dom, ext) => ({ matchKey: k, date, league: 'EFL Cup', season: 2026, homeName: dom, awayName: ext, homeId: 'fotmob-11', awayId: 'fotmob-12', homeGoals: 1, awayGoals: 0 });
/** Une rangée team_stats des tirs, comme la rend lireStatsEquipes : [total, cadrés, non cadrés, contrés, dans la surface, hors de la surface]. */
const tirs = (side, [t, c, n, b, d, h]) => ({ match_key: 'k', side, total_shots: t, shots_on_goal: c, shots_off_goal: n, blocked_shots: b, shots_insidebox: d, shots_outsidebox: h });
const VIDEE = [15, null, null, null, 10, 5];
const JUSTES = [13, 5, 4, 4, 9, 4];
const campsVides = () => ({ home: tirs('home', VIDEE), away: tirs('away', JUSTES) });

test('le motif lu par le contrôle est celui que statistiques365.js pose (l’un des motifs figés) ; les 35 contrôles et la définition de « Chiffres d’équipe impossibles » ne bougent pas', () => {
  assert.equal(MOTIF_TIRS_VIDES_365, 'tirs-impossibles');
  assert.ok(MOTIFS_STATISTIQUES_365.includes(MOTIF_TIRS_VIDES_365));
  assert.equal(D.VERSION_CONTROLE, 1);
  assert.deepEqual(D.CONTROLES.map((c) => c.cle), CLES_35);
  const def = D.CONTROLES.find((c) => c.cle === 'chiffres-equipe');
  assert.deepEqual({ ...def }, { cle: 'chiffres-equipe', famille: 'impossibles', libelle: 'Chiffres d’équipe impossibles', classe: 'rouge', quoi: 'tirs cadrés > tirs, possession qui ne fait pas 100 %, passes réussies > passes…' });
  assert.equal(DEPUIS_L_ETAPE_12.equipe.controle, 'chiffres-equipe', 'les rouges des tirs impossibles vont au même contrôle');
});

test('une ligne orange par match tracé de la fenêtre, le texte mot pour mot, jamais « à vérifier » ; un match absent des rencontres lues attend la passe suivante', () => {
  const ctx = {
    rencontres: new Map([
      ['k1', rencontre('k1', '2026-10-02', 'Venezia', 'Udinese')],
      ['k2', rencontre('k2', '2026-09-05', 'Lecce', 'Torino')]
    ]),
    stats: new Map([['k1', campsVides()], ['k2', campsVides()]]),
    tirsVides365: ['k1', 'ecrite-pendant-la-lecture', 'k2'],
    tirsVides365Illisible: false
  };
  const out = tirsVides365(ctx);
  assert.deepEqual(out.map((c) => c.id), ['chiffres-equipe:tirs-vides-365:k1', 'chiffres-equipe:tirs-vides-365:k2']);
  assert.deepEqual(out.map((c) => c.texte), [ligne('Venezia', 'Udinese', '02/10/2026'), ligne('Lecce', 'Torino', '05/09/2026')]);
  for (const c of out) {
    assert.deepEqual([c.controle, c.classe, c.aVerifier, c.familles], ['chiffres-equipe', 'orange', false, ['tirs']]);
  }
  assert.deepEqual(out.map((c) => [c.matchKey, c.label, c.score]), [['k1', 'Venezia – Udinese', '1-0'], ['k2', 'Lecce – Torino', '1-0']]);
  assert.deepEqual(tirsVides365({ rencontres: new Map() }), [], 'aucune marque lue (fenêtre illisible) : rien');
});

test('le texte suit l’état des tirs au magasin (les rangées lues par lireStatsEquipes) : « vide », « a-nettoyer », « sans-total » (aucune rangée, ou des rangées sans total) ; « juste » : aucune ligne', () => {
  const ctx = {
    rencontres: new Map([
      ['v', rencontre('v', '2026-10-04', 'Vidé', 'Dom')],
      ['n', rencontre('n', '2026-10-03', 'Faux', 'Dom')],
      ['s', rencontre('s', '2026-10-02', 'Sans', 'Rangée')],
      ['t', rencontre('t', '2026-10-01', 'Sans', 'Total')],
      ['j', rencontre('j', '2026-09-30', 'Juste', 'Dom')]
    ]),
    stats: new Map([
      ['v', campsVides()],
      ['n', { home: tirs('home', [10, 11, 2, 1, 6, 4]), away: tirs('away', JUSTES) }],
      ['t', { home: tirs('home', [null, 4, 6, 5, 10, 5]), away: tirs('away', [null, 3, 3, 2, 5, 3]) }],
      ['j', { home: tirs('home', [15, 4, 6, 5, 10, 5]), away: tirs('away', JUSTES) }]
    ]),
    tirsVides365: ['v', 'n', 's', 't', 'j'],
    tirsVides365Illisible: false
  };
  const out = tirsVides365(ctx);
  assert.deepEqual(out.map((c) => [c.id, c.texte]), [
    ['chiffres-equipe:tirs-vides-365:v', ligne('Vidé', 'Dom', '04/10/2026')],
    ['chiffres-equipe:tirs-vides-365:n', ligneANettoyer('Faux', 'Dom', '03/10/2026')],
    ['chiffres-equipe:tirs-vides-365:s', ligneSansTotal('Sans', 'Rangée', '02/10/2026')],
    ['chiffres-equipe:tirs-vides-365:t', ligneSansTotal('Sans', 'Total', '01/10/2026')]
  ]);
  for (const c of out) assert.deepEqual([c.controle, c.classe, c.aVerifier, c.familles], ['chiffres-equipe', 'orange', false, ['tirs']]);
  assert.ok(!out.some((c) => c.matchKey === 'j'), '« juste » : aucune ligne');
  // Une seule rangée (le domicile) : lue comme telle.
  const seul = tirsVides365({ ...ctx, stats: new Map([['v', { home: tirs('home', VIDEE) }], ['j', { away: tirs('away', JUSTES) }]]), tirsVides365: ['v', 'j'] });
  assert.deepEqual(seul.map((c) => c.texte), [ligne('Vidé', 'Dom', '04/10/2026')]);
});

test('les marques non lues à cette passe : une ligne orange le dit (jamais « à vérifier »), aucune ligne de match', () => {
  const out = tirsVides365({ rencontres: new Map([['k1', rencontre('k1', '2026-10-02', 'Venezia', 'Udinese')]]), tirsVides365: [], tirsVides365Illisible: true });
  assert.deepEqual(out.map((c) => [c.id, c.classe, c.aVerifier, c.matchKey, c.texte]), [['chiffres-equipe:tirs-vides-365-non-lus', 'orange', false, null, NON_LUES]]);
});

test('la clé d’une ligne orange n’est jamais celle d’un rouge du même contrôle, sur le même match (depuisAnomalie)', () => {
  const r = { ...rencontre('k1', '2026-10-01', 'Dom', 'Ext'), leagueKey: null, parentId: null, coverage: null, compo: false, noSheet: true, awarded: false, reason: null };
  const equipe = (x) => ({ total_shots: 10, shots_on_goal: 4, shots_off_goal: 4, blocked_shots: 2, shots_insidebox: 6, shots_outsidebox: 4, ball_possession: 50, total_passes: 400, passes_accurate: 330, tackles: 15, clearances: 20, interceptions: 8, crosses: 12, long_balls: 40, expected_goals: 1.2, corner_kicks: 5, yellow_cards: 1, red_cards: 0, ...x });
  const anomalies = controlesDeRencontre(r, { home: equipe({ shots_on_goal: 11 }), away: equipe() }, null, null);
  const a = anomalies.find((x) => x.type === 'impossible' && x.sorte === 'equipe');
  assert.ok(a, JSON.stringify(anomalies.map((x) => `${x.type}/${x.sorte}`)));
  const rouge = depuisAnomalie(a, { rencontres: new Map([['k1', r]]) });
  const [orange] = tirsVides365({ rencontres: new Map([['k1', r]]), stats: new Map([['k1', { home: equipe({ shots_on_goal: 11 }), away: equipe() }]]), tirsVides365: ['k1'] });
  assert.equal(orange.texte, ligneANettoyer('Dom', 'Ext', '01/10/2026'), 'le détail faux encore au magasin : la ligne « à nettoyer », à côté du rouge');
  assert.equal(rouge.controle, orange.controle);
  assert.equal(rouge.id, 'chiffres-equipe:impossible:equipe:k1');
  assert.equal(orange.id, 'chiffres-equipe:tirs-vides-365:k1');
  assert.notEqual(orange.id, rouge.id);
});

test('la lecture des marques (base en mémoire) : les deux bords de la fenêtre compris, hors fenêtre non ; ni un autre motif, ni une autre forme ; un meta qui n’est pas du JSON est sauté ; une lecture ratée rend « illisible », jamais une panne', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE matches (match_key TEXT PRIMARY KEY, date TEXT NOT NULL, meta TEXT)');
    const poser = db.prepare('INSERT INTO matches (match_key, date, meta) VALUES (?, ?, ?)');
    const marque = (motif, etat = 'ecrit') => JSON.stringify({ noSheet: 1, stats365: { etat, motif, essais: 1, le: '2026-10-05T09:00:00.000Z', gameId: 4100001, revision: 2 } });
    for (const [k, date, meta] of [
      ['a', '2026-10-02', marque('tirs-impossibles')],
      ['b', '2026-09-05', marque('tirs-impossibles')],
      ['c', '2026-10-05', marque('tirs-impossibles')],
      ['d', '2026-09-04', marque('tirs-impossibles')],
      ['e', '2026-10-06', marque('tirs-impossibles')],
      ['f', '2026-10-02', marque(null)],
      ['g', '2026-10-02', '{pas du json'],
      ['h', '2026-10-02', null],
      ['i', '2026-10-02', marque('valeurs-exclues', 'vide')],
      ['j', '2026-10-03', JSON.stringify({ stats365: 'tirs-impossibles' })],
      ['k', '2026-10-03', JSON.stringify({ motif: 'tirs-impossibles' })]
    ]) poser.run(k, date, meta);
    assert.deepEqual(lireTirsVides365(db, '2026-09-05', '2026-10-05'), { cles: ['b', 'a', 'c'], illisible: false });
    assert.deepEqual(lireTirsVides365(db, '2026-10-06', '2026-10-31'), { cles: ['e'], illisible: false });
  } finally {
    db.close();
  }
  assert.deepEqual(lireTirsVides365({ prepare() { throw new Error('base verrouillée (essai)'); } }, '2026-09-05', '2026-10-05'), { cles: [], illisible: true });
  const vide = new DatabaseSync(':memory:');
  try {
    assert.deepEqual(lireTirsVides365(vide, '2026-09-05', '2026-10-05'), { cles: [], illisible: true }, 'sans table : « illisible »');
  } finally {
    vide.close();
  }
});

// ============================================================ 2. le contrôle entier, dans un bac simulé

/** Une phase du script d'essai, dans une copie neuve rangée dans un bac simulé (scripts du serveur compris). */
function lancer(phase) {
  const copie = preparerCopieDeBac({});
  try {
    fs.cpSync(path.join(SERVEUR, 'scripts'), path.join(copie.serveur, 'scripts'), { recursive: true });
    const r = executerDansLeBac(copie, SCRIPT, { args: [phase], timeout: 300_000 });
    assert.equal(r.code, 0, `phase ${phase} : ${r.erreurs.slice(-3000)}`);
    assert.equal(r.reseau, false, 'aucun appel réseau');
    assert.ok(r.json, `phase ${phase} : sortie illisible ${r.sortie.slice(-500)}`);
    return r.json;
  } finally {
    copie.nettoyer();
  }
}
let sortie;
const tirsVides = () => (sortie ??= lancer('tirs-vides'));
const orangesDe = (v, s) => v.chiffres.constats.filter((c) => c.classe === 'orange' && Object.values(s.plantes).includes(c.matchKey));

test('le contrôle entier : une ligne orange pour chaque match tracé de la fenêtre (les deux bords compris), son texte selon l’état des tirs au magasin, mot pour mot, jamais « à vérifier » ; rien hors de la fenêtre, rien pour les rangées propres ni pour le match tracé « juste »', () => {
  const s = tirsVides();
  const v = s.normal;
  assert.deepEqual(v.temps, ETAPES, 'aucun temps neuf');
  assert.deepEqual(v.cles, CLES_35, 'aucun contrôle neuf');
  assert.deepEqual(Object.entries(v.statuts).filter(([, st]) => st === 'erreur'), [], 'aucun contrôle en panne');
  assert.equal(v.chiffres.statut, 'fait');
  assert.deepEqual([v.chiffres.libelle, v.chiffres.classe, v.chiffres.famille], ['Chiffres d’équipe impossibles', 'rouge', 'impossibles']);
  const oranges = orangesDe(v, s);
  // Rangées par date, la plus récente d'abord (l'ordre du contrôle) : t4 (05/10), t1 (02/10), t2 (01/10), t5 (20/09),
  // t6 (12/09), t3 (05/09) ; j1 (25/09), tracé mais « juste », n'a aucune ligne.
  assert.deepEqual(oranges.map((c) => c.matchKey), ['t4', 't1', 't2', 't5', 't6', 't3'].map((k) => s.plantes[k]));
  const attendus = {
    t4: ligne(...s.noms.t4, '05/10/2026'),
    t1: ligne(...s.noms.t1, '02/10/2026'),
    t2: ligneANettoyer(...s.noms.t2, '01/10/2026'),
    t5: ligneSansTotal(...s.noms.t5, '20/09/2026'),
    t6: ligneSansTotal(...s.noms.t6, '12/09/2026'),
    t3: ligne(...s.noms.t3, '05/09/2026')
  };
  for (const [k, texte] of Object.entries(attendus)) {
    const c = oranges.find((x) => x.matchKey === s.plantes[k]);
    assert.equal(c.texte, texte, k);
    assert.equal(c.id, `chiffres-equipe:tirs-vides-365:${s.plantes[k]}`, k);
    assert.deepEqual([c.aVerifier, c.familles], [false, ['tirs']], k);
  }
  for (const k of ['h1', 'h2', 'p1', 'p2', 'j1']) assert.ok(!v.chiffres.constats.some((c) => c.matchKey === s.plantes[k]), `${k} : rien`);
  assert.ok(!v.chiffres.constats.some((c) => c.id === 'chiffres-equipe:tirs-vides-365-non-lus'), 'les marques sont lues : aucune ligne « non lues »');
  assert.equal(v.chiffres.parClasse.orange, v.chiffres.constats.filter((c) => c.classe === 'orange').length);
});

test('le contrôle entier : le match tracé dont le détail faux est encore écrit garde son rouge, et sa ligne orange « à nettoyer » a une autre clé ; les rouges d’abord ; aucune clé en double', () => {
  const s = tirsVides();
  const v = s.normal;
  const t2 = v.chiffres.constats.filter((c) => c.matchKey === s.plantes.t2);
  assert.deepEqual(t2.map((c) => [c.classe, c.id]).sort(), [['orange', `chiffres-equipe:tirs-vides-365:${s.plantes.t2}`], ['rouge', `chiffres-equipe:impossible:equipe:${s.plantes.t2}`]]);
  assert.equal(t2.find((c) => c.classe === 'orange').texte, ligneANettoyer(...s.noms.t2, '01/10/2026'), 'à côté du rouge : le texte « à nettoyer »');
  const ids = v.chiffres.constats.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'aucune clé en double');
  const premierOrange = v.chiffres.constats.findIndex((c) => c.classe !== 'rouge');
  assert.ok(premierOrange > 0, 'au moins un rouge, avant les lignes orange');
  assert.ok(v.chiffres.constats.slice(premierOrange).every((c) => c.classe !== 'rouge'), 'les rouges d’abord');
  assert.equal(v.chiffres.parClasse.rouge, premierOrange);
  for (const k of ['t1', 't3', 't4']) assert.ok(!v.chiffres.constats.some((c) => c.classe === 'rouge' && c.matchKey === s.plantes[k]), `${k} : le détail vide ne rougit pas`);
  for (const k of ['t5', 't6', 'j1']) assert.ok(!v.chiffres.constats.some((c) => c.classe === 'rouge' && c.matchKey === s.plantes[k]), `${k} : sans total, ou juste : aucun rouge`);
});

test('le contrôle entier, la lecture des marques en échec : aucune ligne de match, une ligne orange le dit ; les 35 statuts et les rouges inchangés, le contrôle fini', () => {
  const s = tirsVides();
  const n = s.normal;
  const r = s.lectureRatee;
  assert.equal(r.refus, 1, 'seule la lecture des marques a échoué, une fois');
  assert.deepEqual(r.temps, ETAPES);
  assert.deepEqual(r.cles, CLES_35);
  assert.deepEqual(r.statuts, n.statuts, 'les mêmes statuts, contrôle par contrôle');
  assert.deepEqual(orangesDe(r, s), [], 'aucune ligne de match');
  const nonLues = r.chiffres.constats.filter((c) => c.id === 'chiffres-equipe:tirs-vides-365-non-lus');
  assert.deepEqual(nonLues.map((c) => [c.classe, c.aVerifier, c.matchKey, c.texte]), [['orange', false, null, NON_LUES]]);
  assert.deepEqual(r.chiffres.constats.filter((c) => c.classe === 'rouge'), n.chiffres.constats.filter((c) => c.classe === 'rouge'));
  assert.equal(r.chiffres.total, n.chiffres.total - 6 + 1);
});

test('le contrôle entier, un meta illisible dans la fenêtre : le contrôle finit, ses 35 contrôles sont là, « Chiffres d’équipe impossibles » dit « en panne » (comme avant le lot), aucune ligne', () => {
  const s = tirsVides();
  const m = s.metaIllisible;
  assert.deepEqual(m.cles, CLES_35);
  assert.equal(m.temps[0], 'fenêtre');
  assert.equal(m.statuts['chiffres-equipe'], 'erreur');
  assert.match(String(m.chiffres.raisonNonFait), /json/i);
  assert.deepEqual(m.chiffres.constats, []);
});
