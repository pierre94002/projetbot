/**
 * Lot L3-57 des libellés (01/01/2027 ; lot L3-7 du rapport de préparation L3) : quatre cartes disent la vraie source, À
 * L'AFFICHAGE. Le magasin local garde les matchs de FotMob jusqu'au 01/12, puis ceux de 365Scores :
 *   les cartons attendus (trois mentions fixes), les chiffres des joueurs (la mention des tirs), la fin de saison (sa
 *   source) et les repères du championnat (la raison d'une case vide).
 * Rien du serveur ni du moteur ne change : ses phrases d'origine sont relues ici, à l'octet (garde contre la dérive) ; la
 * règle pure de l'écran (ui/src/utils/provenanceDesCartes.js) les récrit, et quatre fichiers de l'écran l'appellent
 * (utils/cartonsABlanc.js, utils/joueursABlanc.js, utils/simulation.js, components/team-stats/LeagueBenchmarksPanel.vue).
 * La partie L3-5 du lot (le texte « erreur » du contrôle des règlements) est vérifiée par controleDesReglements.test.mjs.
 *
 *   node --test test/libellesCartes.test.mjs        (depuis server/)
 *
 * L'apostrophe courbe est écrite par son code (les outils d'écriture la changeaient).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { UI, imp, reglesPures, ouvrirLeRendu, optionsDuRendu } from './aides/rendu.mjs';
import { MOTS as MOTS_C } from '../src/data/cartons/reglagesCartons.js';
import { MOTS as MOTS_J } from '../src/data/joueurs/reglagesJoueurs.js';

const CODE = path.resolve(UI, '..');
const lire = (relatif) => fs.readFileSync(path.join(CODE, relatif), 'utf8');
const fois = (texte, t) => texte.split(t).length - 1;
const car = (n) => String.fromCharCode(n);
const APOS = car(0x2019);
const TIRET = car(0x2014);
const FINE = car(0x202f);
const INSECABLE = car(0xa0);
/** Un objet gelé jusqu'au fond : la règle ne doit jamais écrire dans la réponse du serveur. */
const gele = (x) => {
  if (x && typeof x === 'object') {
    for (const v of Object.values(x)) gele(v);
    Object.freeze(x);
  }
  return x;
};
const copie = (x) => JSON.parse(JSON.stringify(x));

const REGLE = 'ui/src/utils/provenanceDesCartes.js';
const CARTONS_UI = 'ui/src/utils/cartonsABlanc.js';
const JOUEURS_UI = 'ui/src/utils/joueursABlanc.js';
const SIMULATION_UI = 'ui/src/utils/simulation.js';
const LBP = 'ui/src/components/team-stats/LeagueBenchmarksPanel.vue';
const ESSAI = 'server/test/libellesCartes.test.mjs';
const CARTONS = 'server/src/data/cartons/reglagesCartons.js';
const JOUEURS = 'server/src/data/joueurs/reglagesJoueurs.js';
const SIMULATION = 'server/src/data/simulation/simulationRead.js';
const REPERES = 'server/src/data/db/leagueBenchmarks.js';
const CONTROLE = 'server/src/data/sources365/controleDesReglements.js';
const ESSAIS_CHANGES = ['server/test/cartonsEcran.test.mjs', 'server/test/joueursEcran.test.mjs', 'server/test/simulationEcrans.test.mjs', 'server/test/controleDesReglements.test.mjs'];

const U = await imp(path.join(CODE, REGLE));
const C = await imp(path.join(CODE, CARTONS_UI));
const J = await imp(path.join(CODE, JOUEURS_UI));
const S = await imp(path.join(CODE, SIMULATION_UI));

/** Les phrases d'aujourd'hui (au serveur) et les phrases dites (à l'écran), écrites ici sans passer par la règle. */
const ANCIENS = Object.freeze({
  deroule: 'Comptés sur le déroulé du match : depuis octobre 2026, FotMob publie des cartons jaunes à 0 dans treize championnats, alors que le déroulé les donne.',
  exclus: 'Les matchs prolongés et ceux dont FotMob ne publie pas le déroulé complet ne comptent pas.',
  horsTerrain: `Les cartons du banc et des entraîneurs comptent comme les autres : FotMob ne les distingue pas sur les matchs d${APOS}avant octobre 2026.`,
  tirs: `Tirs (plus de X) : pas calculé. Le magasin ne garde pas les tirs contrés d${APOS}un joueur ; ce sera possible après une correction du relevé FotMob.`,
  saison: 'Simulation CôteMaster, classement FotMob',
  repere: 'aucune feuille FotMob avec ce relevé'
});
const NEUFS = Object.freeze({
  deroule: `Comptés sur le déroulé du match : d${APOS}octobre au 01/12/2026, FotMob publiait des cartons jaunes à 0 dans treize championnats alors que le déroulé les donnait ; depuis, l${APOS}appli n${APOS}écrit plus le total des jaunes d${APOS}une équipe au magasin local.`,
  exclus: `Les matchs prolongés et ceux dont le déroulé complet manque au magasin local (FotMob jusqu${APOS}au 01/12, puis 365Scores) ne comptent pas ; un match lu chez 365Scores sans aucun carton non plus (le total des jaunes, qui confirmait le zéro, n${APOS}est plus écrit).`,
  horsTerrain: `Les cartons du banc comptent comme les autres ; ceux des entraîneurs aussi pour les matchs lus chez FotMob (jusqu${APOS}au 01/12/2026), mais pas pour ceux lus chez 365Scores : son déroulé ne garde que les cartons des joueurs.`,
  tirs: `Tirs (plus de X) : pas calculé. Le magasin local n${APOS}a pas les tirs contrés d${APOS}un joueur (FotMob, jusqu${APOS}au 01/12), et plus aucun tir de joueur depuis (l${APOS}appli n${APOS}écrit pas ceux de 365Scores).`,
  saison: 'Simulation CôteMaster, classement 365Scores depuis le 14/12 (FotMob avant)',
  repere: 'aucune feuille du magasin local avec ce relevé'
});
/** Les textes gardés tels quels (vrais à l'affichage : ils parlent de ce qui ne venait que de FotMob). */
const GARDES = Object.freeze({
  averti: 'Avertissement : un carton jaune ou rouge, deuxième jaune comprise ; un carton reçu sur le banc compte aussi dans ces chiffres (FotMob ne le distingue pas avant octobre 2026).',
  penaltiesAuTireur: `Les penalties vont au tireur que l${APOS}appli reconnaît par son identifiant FotMob.`,
  enjeuSansIdentifiants: 'rencontre sans identifiants FotMob',
  tiresFotMob: 'pas de carte des tirs FotMob pour ces matchs',
  libelleTires: 'Penalties tirés par match (carte des tirs FotMob)',
  footballData: 'non relevé par football-data.co.uk'
});

/** Les phrases d'origine, à l'octet, dans leur fichier (le serveur, et le repli MOTS_PAR_DEFAUT de l'écran). */
const ORIGINES = [
  [CARTONS, `  horsTerrain: '${ANCIENS.horsTerrain}',`],
  [CARTONS, `  deroule: '${ANCIENS.deroule}',`],
  [CARTONS, `  exclus: '${ANCIENS.exclus}'\n});`],
  [CARTONS_UI, `  horsTerrain: '${ANCIENS.horsTerrain}',`],
  [CARTONS_UI, `  deroule: '${ANCIENS.deroule}',`],
  [CARTONS_UI, `  exclus: '${ANCIENS.exclus}'\n});`],
  [JOUEURS, `  tirs: '${ANCIENS.tirs}',`],
  [SIMULATION, `    provenance: { source: '${ANCIENS.saison}', detail: detail.join(`],
  [REPERES, `  if (r.cle === 'penalties_tires') return '${GARDES.tiresFotMob}';\n  return '${ANCIENS.repere}';\n}`]
];
/** Les textes gardés, à l'octet. */
const A_GARDER = [
  [JOUEURS, `  averti: '${GARDES.averti}',`],
  [JOUEURS, `  penaltiesAuTireur: '${GARDES.penaltiesAuTireur}'\n});`],
  [SIMULATION, `raison: '${GARDES.enjeuSansIdentifiants}' }`],
  [REPERES, `  R('penalties_tires', '${GARDES.libelleTires}', `]
];
/** Les champs qui portent ces textes jusqu'à l'écran. */
const CHEMINS = [
  ['server/src/data/cartons/cartonsRead.js', '    mots: { ...MOTS }'],
  ['server/src/data/joueurs/joueursRead.js', '    mots: { ...MOTS }'],
  [REPERES, '...(l.matchs ? {} : { nonReleve: raisonNonReleve(r, source, code) })']
];

/** Une réponse de GET /api/match-stats/benchmarks : une saison du magasin local, une de football-data.co.uk. */
const reponseDesReperes = (raison) => ({
  league: 'EPL',
  etat: 'pret',
  calculeLe: '2026-12-31T03:00:00.000Z',
  definitions: [{ cle: 'penalties_tires', libelle: GARDES.libelleTires }],
  general: null,
  toutes: null,
  saisons: [
    {
      saison: '2026-27',
      source: 'fotmob',
      enCours: true,
      matchs: 10,
      scores: [],
      reperes: { buts: { valeur: 2.5, matchs: 10 }, corners: { valeur: null, matchs: 0, nonReleve: raison }, penalties_tires: { valeur: null, matchs: 0, nonReleve: GARDES.tiresFotMob } }
    },
    {
      saison: '2021-22',
      source: 'football-data',
      fichier: 'mmz4281/2122/E0',
      matchs: 10,
      scores: [],
      reperes: { buts: { valeur: 2.5, matchs: 10 }, penalties: { valeur: null, matchs: 0, nonReleve: GARDES.footballData } }
    }
  ]
});

// ============================================================ d) la garde contre la dérive

test("d) garde contre la dérive : les phrases d'origine sont encore au serveur (et dans MOTS_PAR_DEFAUT), à l'octet et une fois chacune ; la règle vise exactement celles-là", () => {
  for (const [fichier, phrase] of [...ORIGINES, ...A_GARDER, ...CHEMINS]) assert.equal(fois(lire(fichier), phrase), 1, `${fichier} : ${phrase}`);
  for (const [fichier, phrase] of [[CARTONS, ANCIENS.deroule], [CARTONS, ANCIENS.exclus], [CARTONS, ANCIENS.horsTerrain], [CARTONS_UI, ANCIENS.deroule], [CARTONS_UI, ANCIENS.exclus], [CARTONS_UI, ANCIENS.horsTerrain], [JOUEURS, ANCIENS.tirs], [SIMULATION, ANCIENS.saison], [REPERES, ANCIENS.repere]]) {
    assert.equal(fois(lire(fichier), phrase), 1, `${fichier} : une fois, ${phrase}`);
  }
  // Les modules du serveur les donnent (cartonsRead.js et joueursRead.js les envoient tels quels : mots: { ...MOTS }).
  assert.equal(MOTS_C.deroule, ANCIENS.deroule);
  assert.equal(MOTS_C.exclus, ANCIENS.exclus);
  assert.equal(MOTS_C.horsTerrain, ANCIENS.horsTerrain);
  assert.equal(MOTS_J.tirs, ANCIENS.tirs);
  assert.equal(MOTS_J.averti, GARDES.averti);
  assert.equal(MOTS_J.penaltiesAuTireur, GARDES.penaltiesAuTireur);
  const repli = C.__pourLesTests.MOTS_PAR_DEFAUT;
  assert.deepEqual([repli.horsTerrain, repli.deroule, repli.exclus], [ANCIENS.horsTerrain, ANCIENS.deroule, ANCIENS.exclus], 'le repli de l\'écran, inchangé');
  // La règle vise les mêmes mots, rien de plus.
  assert.deepEqual(Object.keys(U).sort(), ['CASE_NON_RELEVEE', 'MOTS_DES_CARTONS', 'MOTS_DES_JOUEURS', 'SOURCE_DE_LA_FIN_DE_SAISON', 'motsDesCartonsDits', 'motsDesJoueursDits', 'reperesDits', 'sourceDeLaFinDeSaisonDite']);
  assert.deepEqual(Object.keys(U.MOTS_DES_CARTONS), ['deroule', 'exclus', 'horsTerrain'], 'trois clés, jamais convention');
  for (const k of ['deroule', 'exclus', 'horsTerrain']) assert.deepEqual([...U.MOTS_DES_CARTONS[k]], [ANCIENS[k], NEUFS[k]], k);
  assert.deepEqual(Object.keys(U.MOTS_DES_JOUEURS), ['tirs'], 'une clé');
  assert.deepEqual([...U.MOTS_DES_JOUEURS.tirs], [ANCIENS.tirs, NEUFS.tirs]);
  assert.deepEqual([...U.SOURCE_DE_LA_FIN_DE_SAISON], [ANCIENS.saison, NEUFS.saison]);
  assert.deepEqual([...U.CASE_NON_RELEVEE], [ANCIENS.repere, NEUFS.repere]);
  // La source dite de la fin de saison est le mot déjà écrit dans l'encadré « Enjeu » des cartons (lot L2c-1).
  assert.equal(fois(lire(CARTONS_UI), `  enjeu: '${NEUFS.saison}'`), 1);
});

// ============================================================ a) les textes récrits

test("a) chaque texte d'origine exact est récrit mot pour mot, là où l'écran le lit (cartons, joueurs, fin de saison, repères)", () => {
  // Les cartons : les mentions du serveur, puis le repli de l'écran quand le serveur ne les donne pas.
  assert.deepEqual(C.cartonsDit({ cartons: gele({ etat: 'pas-encore-calcule', mots: { ...MOTS_C } }) }).mentions, [MOTS_C.convention, NEUFS.horsTerrain, NEUFS.deroule, NEUFS.exclus]);
  assert.deepEqual(C.cartonsDit({ cartons: gele({ etat: 'illisible' }) }).mentions, [C.__pourLesTests.MOTS_PAR_DEFAUT.convention, NEUFS.horsTerrain, NEUFS.deroule, NEUFS.exclus]);
  assert.deepEqual(U.motsDesCartonsDits({ deroule: ANCIENS.deroule }), { deroule: NEUFS.deroule });
  assert.deepEqual(U.motsDesCartonsDits({ exclus: ANCIENS.exclus }), { exclus: NEUFS.exclus });
  assert.deepEqual(U.motsDesCartonsDits({ horsTerrain: ANCIENS.horsTerrain }), { horsTerrain: NEUFS.horsTerrain });
  // Les joueurs : la mention des tirs, avec le tireur reconnu ou non.
  assert.deepEqual(J.mentionsFixes(gele({ mots: { ...MOTS_J }, tireur: false })), [MOTS_J.regles, GARDES.averti, NEUFS.tirs, MOTS_J.penaltiesAuPoste]);
  assert.deepEqual(J.mentionsFixes(gele({ mots: { ...MOTS_J }, tireur: true })), [MOTS_J.regles, GARDES.averti, NEUFS.tirs, GARDES.penaltiesAuTireur]);
  assert.deepEqual(U.motsDesJoueursDits({ tirs: ANCIENS.tirs }), { tirs: NEUFS.tirs });
  // La fin de saison : la source de sa provenance ; le détail et l'heure tels quels.
  const saison = S.finDeSaisonDite(gele({ calcule: true, provenance: { source: ANCIENS.saison, detail: 'nuit du 31/12', calculeLe: '2026-12-31T03:00:00.000Z' }, tables: [] }));
  assert.deepEqual(saison.provenance, { source: NEUFS.saison, detail: 'nuit du 31/12', calculeLe: '2026-12-31T03:00:00.000Z' });
  assert.equal(U.sourceDeLaFinDeSaisonDite(ANCIENS.saison), NEUFS.saison);
  // Les repères : la raison de la case vide d'une saison du magasin ; tout le reste de la réponse tel quel.
  const r = reponseDesReperes(ANCIENS.repere);
  const attendu = copie(r);
  attendu.saisons[0].reperes.corners.nonReleve = NEUFS.repere;
  assert.deepEqual(U.reperesDits(gele(r)), attendu);
});

// ============================================================ b) les textes gardés

test('b) les textes gardés ne changent pas : convention, les autres mentions des joueurs, toute autre source, les autres raisons et les libellés des repères', () => {
  const mots = { convention: MOTS_C.convention, autre: ANCIENS.deroule, encore: ANCIENS.horsTerrain };
  assert.deepEqual(U.motsDesCartonsDits(mots), mots, 'clé par clé : une autre clé garde son texte, même ancien');
  const mj = { regles: MOTS_J.regles, averti: GARDES.averti, penaltiesAuPoste: MOTS_J.penaltiesAuPoste, penaltiesAuTireur: GARDES.penaltiesAuTireur, autre: ANCIENS.tirs };
  assert.deepEqual(U.motsDesJoueursDits(mj), mj);
  assert.deepEqual(U.motsDesCartonsDits({ tirs: ANCIENS.tirs }), { tirs: ANCIENS.tirs }, 'les cartons ne touchent pas aux mots des joueurs');
  assert.deepEqual(U.motsDesJoueursDits({ deroule: ANCIENS.deroule }), { deroule: ANCIENS.deroule }, 'ni les joueurs aux mots des cartons');
  for (const s of [NEUFS.saison, 'source non indiquée', 'Simulation CôteMaster', `${ANCIENS.saison} `, `${ANCIENS.saison} (ancien)`, '']) assert.equal(U.sourceDeLaFinDeSaisonDite(s), s, s);
  assert.equal(S.finDeSaisonDite({ calcule: true, provenance: {} }).provenance.source, 'source non indiquée');
  assert.equal(S.finDeSaisonDite({ calcule: true, provenance: { source: 'une autre source' } }).provenance.source, 'une autre source');
  assert.equal(S.finDeSaisonDite({ calcule: false, raison: 'pas de classement' }).etat, 'non-calcule');
  const r = reponseDesReperes(ANCIENS.repere);
  const d = U.reperesDits(r);
  assert.equal(d.saisons[0].reperes.penalties_tires.nonReleve, GARDES.tiresFotMob);
  assert.equal(d.saisons[1].reperes.penalties.nonReleve, GARDES.footballData);
  assert.equal(d.definitions, r.definitions, 'les libellés des repères : la même liste');
  assert.equal(d.definitions[0].libelle, GARDES.libelleTires);
  assert.equal(d.toutes, r.toutes);
  assert.equal(d.saisons[0].reperes.buts, r.saisons[0].reperes.buts, 'une case relevée : la même');
  for (const raison of [GARDES.tiresFotMob, GARDES.footballData, 'pas dans le fichier par pays de football-data.co.uk (score final seulement)', 'non relevé dans ce fichier football-data.co.uk']) {
    assert.deepEqual(U.reperesDits(reponseDesReperes(raison)), reponseDesReperes(raison), raison);
  }
});

// ============================================================ c) idempotence et textes inconnus

test("c) idempotence ; un texte inconnu, une valeur vide ou absente restent tels quels ; la réponse n'est jamais changée en place", () => {
  const une = (f, x) => {
    const a = f(x);
    assert.deepEqual(f(a), a);
    assert.deepEqual(f(f(a)), a);
    return a;
  };
  une(U.motsDesCartonsDits, { ...MOTS_C });
  une(U.motsDesCartonsDits, C.__pourLesTests.MOTS_PAR_DEFAUT);
  une(U.motsDesJoueursDits, { ...MOTS_J });
  une(U.sourceDeLaFinDeSaisonDite, ANCIENS.saison);
  une(U.reperesDits, reponseDesReperes(ANCIENS.repere));
  // Le texte dit n'est jamais un texte d'aujourd'hui : rien ne peut se récrire deux fois.
  for (const k of Object.keys(ANCIENS)) assert.ok(!NEUFS[k].includes(ANCIENS[k]) && NEUFS[k] !== ANCIENS[k], k);
  // Des valeurs vides, absentes ou d'un autre type : telles quelles (la même valeur).
  for (const x of [null, undefined, '', 0, true, 'un texte', [ANCIENS.deroule]]) {
    for (const f of [U.motsDesCartonsDits, U.motsDesJoueursDits, U.sourceDeLaFinDeSaisonDite, U.reperesDits]) assert.equal(f(x), x, `${f.name} : ${String(x)}`);
  }
  assert.deepEqual(U.motsDesCartonsDits({}), {});
  assert.deepEqual(U.motsDesJoueursDits({}), {});
  assert.deepEqual(J.mentionsFixes({}), [], 'un bloc sans mots : aucune mention, comme avant');
  // Un texte proche de celui d'aujourd'hui (une espace, un point, la casse, une apostrophe droite) : tel quel.
  const proches = (t) => [`${t} `, ` ${t}`, t.slice(0, -1), t.toUpperCase(), t.split(APOS).join("'"), ''].filter((x) => x !== t);
  assert.ok(proches(ANCIENS.tirs).includes(ANCIENS.tirs.split(APOS).join("'")), "la mention des tirs avec une apostrophe droite");
  for (const k of ['deroule', 'exclus', 'horsTerrain']) for (const t of proches(ANCIENS[k])) assert.deepEqual(U.motsDesCartonsDits({ [k]: t }), { [k]: t }, t);
  for (const t of proches(ANCIENS.tirs)) assert.deepEqual(U.motsDesJoueursDits({ tirs: t }), { tirs: t }, t);
  for (const t of proches(ANCIENS.saison)) assert.equal(U.sourceDeLaFinDeSaisonDite(t), t, t);
  for (const t of proches(ANCIENS.repere)) assert.deepEqual(U.reperesDits(reponseDesReperes(t)), reponseDesReperes(t), t);
  for (const x of [{ deroule: 42 }, { deroule: null }, { exclus: undefined }, { tirs: [ANCIENS.tirs] }]) {
    assert.deepEqual(U.motsDesCartonsDits(x), x);
    assert.deepEqual(U.motsDesJoueursDits(x), x);
  }
  // Des réponses des repères de toutes les formes : telles quelles.
  for (const r of [{ etat: 'jamais' }, { etat: 'coupe', saisons: null }, { saisons: 'x' }, { saisons: [] }, { saisons: [null, 'x', { saison: '2026-27' }, { reperes: null }, { reperes: { corners: null, buts: 3, tirs: { matchs: 0 } } }] }]) {
    assert.deepEqual(U.reperesDits(gele(copie(r))), r);
  }
  // Jamais en place : les entrées sont gelées (une écriture lèverait une erreur) et restent à l'identique.
  const r = gele(reponseDesReperes(ANCIENS.repere));
  const avant = JSON.stringify(r);
  const d = U.reperesDits(r);
  assert.equal(JSON.stringify(r), avant);
  assert.notEqual(d, r);
  assert.notEqual(d.saisons[0], r.saisons[0]);
  assert.equal(r.saisons[0].reperes.corners.nonReleve, ANCIENS.repere);
  const m = gele({ ...MOTS_C });
  assert.notEqual(U.motsDesCartonsDits(m), m);
  assert.equal(m.deroule, ANCIENS.deroule);
  assert.equal(m.horsTerrain, ANCIENS.horsTerrain);
  const j = gele({ ...MOTS_J });
  assert.notEqual(U.motsDesJoueursDits(j), j);
  assert.equal(j.tirs, ANCIENS.tirs);
});

// ============================================================ e) le câblage

test("e) câblage : les quatre fichiers de l'écran importent la règle une fois et l'appellent à la ligne exacte ; aucune ancienne phrase de plus ni aucun texte neuf n'y est recopié ; la règle est pure et employée là seulement", () => {
  assert.deepEqual([...reglesPures('provenanceDesCartes.js')], ['provenanceDesCartes.js']);
  assert.doesNotMatch(lire(REGLE), /^import /m, 'aucun import');
  const CABLAGE = [
    [CARTONS_UI, "import { motsDesCartonsDits } from './provenanceDesCartes.js';", 'motsDesCartonsDits', '  const mots = motsDesCartonsDits({ ...MOTS_PAR_DEFAUT, ...(cartons?.mots ?? {}) });', 'const mots = { ...MOTS_PAR_DEFAUT, ...(cartons?.mots ?? {}) };'],
    [JOUEURS_UI, "import { motsDesJoueursDits } from './provenanceDesCartes.js';", 'motsDesJoueursDits', '  const m = motsDesJoueursDits(bloc?.mots ?? {});', 'const m = bloc?.mots ?? {};'],
    [SIMULATION_UI, "import { sourceDeLaFinDeSaisonDite } from './provenanceDesCartes.js';", 'sourceDeLaFinDeSaisonDite', "      source: sourceDeLaFinDeSaisonDite(reponse.provenance?.source) ?? 'source non indiquée',", "source: reponse.provenance?.source ?? 'source non indiquée',"],
    [LBP, "import { reperesDits } from '@/utils/provenanceDesCartes.js';", 'reperesDits', '    const data = reperesDits(await matchStatsApi.benchmarks(ligue));', 'const data = await matchStatsApi.benchmarks(ligue);']
  ];
  const anciens = [ANCIENS.tirs, ANCIENS.saison, ANCIENS.repere, 'correction du relevé FotMob', 'classement FotMob', 'aucune feuille FotMob'];
  // deroule, exclus et horsTerrain : une fois, dans le repli MOTS_PAR_DEFAUT de cartonsABlanc.js (gardé), nulle part ailleurs.
  const anciensDuRepli = [ANCIENS.deroule, ANCIENS.exclus, ANCIENS.horsTerrain, 'FotMob publie des cartons jaunes', 'dont FotMob ne publie pas', 'FotMob ne les distingue pas sur les matchs'];
  const neufs = [NEUFS.deroule, NEUFS.exclus, NEUFS.horsTerrain, NEUFS.tirs, NEUFS.repere, `d${APOS}octobre au 01/12/2026`, 'le total des jaunes d', 'manque au magasin local', 'sans aucun carton non plus', 'ne garde que les cartons des joueurs', 'plus aucun tir de joueur', `n${APOS}écrit pas ceux de 365Scores`, 'aucune feuille du magasin local'];
  // La source dite de la fin de saison : une fois dans cartonsABlanc.js (l'encadré « Enjeu », déjà là), nulle part ailleurs.
  const neufsDeLEnjeu = [NEUFS.saison, '365Scores depuis le 14/12'];
  for (const [fichier, ligneDImport, fonction, appel, ancienAppel] of CABLAGE) {
    const texte = lire(fichier);
    assert.equal(fois(texte, "provenanceDesCartes.js';"), 1, `${fichier} : un import`);
    assert.equal(fois(texte, ligneDImport), 1, `${fichier} : ${ligneDImport}`);
    assert.equal(fois(texte, fonction), 2, `${fichier} : ${fonction} importée, puis appelée une fois`);
    assert.equal(fois(texte, `${appel}\n`), 1, `${fichier} : ${appel}`);
    assert.equal(fois(texte, ancienAppel), 0, `${fichier} : plus de lecture sans la règle`);
    for (const a of anciens) assert.equal(fois(texte, a), 0, `${fichier} : ancienne phrase recopiée : ${a}`);
    for (const a of anciensDuRepli) assert.equal(fois(texte, a), fichier === CARTONS_UI ? 1 : 0, `${fichier} : ${a}`);
    for (const n of neufs) assert.equal(fois(texte, n), 0, `${fichier} : texte neuf hors de la règle : ${n}`);
    for (const n of neufsDeLEnjeu) assert.equal(fois(texte, n), fichier === CARTONS_UI ? 1 : 0, `${fichier} : ${n}`);
  }
  // Employée par ces quatre fichiers seulement (dans tout ui/src).
  const src = path.join(UI, 'src');
  const emplois = fs
    .readdirSync(src, { recursive: true })
    .map((f) => String(f).split(path.sep).join('/'))
    .filter((f) => /\.(vue|js)$/.test(f) && f !== 'utils/provenanceDesCartes.js' && /provenanceDesCartes/.test(fs.readFileSync(path.join(src, f), 'utf8')))
    .sort();
  assert.deepEqual(emplois, ['components/team-stats/LeagueBenchmarksPanel.vue', 'utils/cartonsABlanc.js', 'utils/joueursABlanc.js', 'utils/simulation.js']);
  // Le panneau des repères est la seule lecture de la route dans l'interface (par le service) : la réponse lue ailleurs
  // ne passerait pas par la règle.
  const lecteurs = fs
    .readdirSync(src, { recursive: true })
    .map((f) => String(f).split(path.sep).join('/'))
    .filter((f) => /\.(vue|js)$/.test(f) && /matchStatsApi\.benchmarks\(|httpClient\.get\(`\/match-stats\/benchmarks/.test(fs.readFileSync(path.join(src, f), 'utf8')))
    .sort();
  assert.deepEqual(lecteurs, ['components/team-stats/LeagueBenchmarksPanel.vue', 'services/matchStatsApi.js']);
});

// ============================================================ f) les octets

test("f) les fichiers du lot et les essais changés : LF seulement, UTF-8 sans BOM ; la règle et cet essai n'écrivent ni l'apostrophe courbe, ni le tiret long, ni les espaces insécables tels quels", () => {
  for (const f of [REGLE, ESSAI, CARTONS_UI, JOUEURS_UI, SIMULATION_UI, LBP, CONTROLE, ...ESSAIS_CHANGES]) {
    const octets = fs.readFileSync(path.join(CODE, f));
    assert.ok(!octets.includes(13), `${f} : CR`);
    assert.ok(!(octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf), `${f} : BOM`);
    assert.doesNotThrow(() => new TextDecoder('utf-8', { fatal: true }).decode(octets), `${f} : UTF-8`);
  }
  for (const f of [REGLE, ESSAI]) {
    const texte = lire(f);
    for (const c of [APOS, TIRET, FINE, INSECABLE]) assert.ok(!texte.includes(c), `${f} : le caractère ${c.charCodeAt(0).toString(16)} écrit tel quel`);
  }
  assert.ok(lire(REGLE).includes('String.fromCharCode('));
});

// ============================================================ à l'écran

let rendu = null;
before(async () => {
  if (optionsDuRendu.skip) return;
  rendu = await ouvrirLeRendu({ cibles: /components[\\/]team-stats[\\/]LeagueBenchmarksPanel\.vue$/, heure: '2026-12-31T23:40:00.000Z' });
});
after(async () => {
  if (rendu) await rendu.fermer();
});

test("à l'écran : le bloc « Repères du championnat » montre la raison dite d'une case vide (la case et son survol) ; les raisons gardées telles quelles ; une seule lecture", optionsDuRendu, async () => {
  const Bloc = (await rendu.charger('/src/components/team-stats/LeagueBenchmarksPanel.vue')).default;
  const { html, avertissements, appels } = await rendu.rendre(Bloc, { league: 'EPL' }, [[/\/match-stats\/benchmarks\?league=EPL$/, { code: 200, corps: reponseDesReperes(ANCIENS.repere) }]]);
  assert.deepEqual(avertissements, []);
  assert.equal(appels.length, 1, appels.join(' ; '));
  assert.match(appels[0], /^GET .*\/match-stats\/benchmarks\?league=EPL$/);
  assert.deepEqual(rendu.interdits, []);
  assert.equal(fois(html, NEUFS.repere), 2, 'la case et son survol');
  assert.equal(fois(html, ANCIENS.repere), 0, "l'ancien texte n'est plus à l'écran");
  assert.equal(fois(html, 'aucune feuille FotMob'), 0);
  assert.equal(fois(html, GARDES.tiresFotMob), 2, 'gardé : la case et son survol');
  assert.equal(fois(html, GARDES.libelleTires), 2, 'gardé : le libellé du serveur, au survol de la petite ligne de chaque saison');
  assert.equal(fois(html, GARDES.footballData), 2, 'gardé : la saison de football-data.co.uk');
});
