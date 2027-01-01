// controleDesReglements.test.mjs — lot C-7 (03/12/2026) : ce que Pierre lit sous chaque sélection de Mes paris quand le
// résultat vient de 365Scores (conception C-E1 § 6.2 à § 6.4 ; annexes D.9, E.1, E.3, E.4, E.5, F.1, H.2). Pur : paris et
// entrées fabriqués, aucun fichier écrit, aucune base (les lecteurs sont faux), aucun réseau. Chaque essai a son rouge
// connu, vu une fois par un mutant posé à la main puis le module remis à l'octet (voir lot-C7.md).
// Les textes attendus sont recopiés à la lettre de la conception (espaces ordinaires, aucune espace insécable).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  controlePourLaLecture, lecteursDuControle365, avecLesControles, texteMesParis, texteGele365, TEXTES_MES_PARIS, RECRITURES_365,
  CODES_INCHANGES_365, VERDICTS_EN_ATTENTE, marquesDuControle365
} from '../src/data/sources365/controleDesReglements.js';
import { creerLiensParis365 } from '../src/data/sources365/liensParis365.js';
import { MOTS_DE_FIN, MOTS_DE_FIN_APRES } from '../src/data/sources365/resultatsRetenus.js';
import { blocsRetires365, lireSha1Depart365 } from './aides/ajouts365.mjs';
import { ouvrirLeRendu, optionsDuRendu } from './aides/rendu.mjs';
// Lot E2a-b (I7, 07/12) : import AJOUTÉ (aucune ligne d'avant changée) pour les essais E2a-1 à E2a-4 en fin de fichier.
import { casStatistiques365, texteStatistiques365, marqueStats365Lue, TEXTES_STATISTIQUES_365, PARENTHESES_STATISTIQUES_365, TEXTE_STATS_ESPN_365, CAS_STATISTIQUES_365 } from '../src/data/sources365/controleDesReglements.js';
// Lot E2a-Q7 (07/12) : import AJOUTÉ pour les essais E2a-Q7-1 à E2a-Q7-3 en fin de fichier (la table, pour une table fabriquée).
import { COLONNES_365 } from '../src/data/sources365/statistiques365.js';
// Lot Q6 (13/12) : import AJOUTÉ — les marques fabriquées des essais E2a sont de la révision EN COURS (2 depuis Q6) : sous
// une révision plus ancienne, une marque « vide » à 2 essais revient (Q5) et n'est plus « définitive ».
import { REVISION_365 } from '../src/data/sources365/statistiques365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
const CH = 'Championship - England';
const LP = 'Liga Portugal';
const JOUR = '2026-12-01';
const COUP = `${JOUR}T20:00:00Z`;

// --- Les textes de la conception, à la lettre -------------------------------------------------------------------------
const E1 = {
  nonControle: 'Réglé sur le résultat de 365Scores, non contrôlé par ESPN.',
  corrige: 'Score corrigé par vous : vérifiez que ce pari a bien été réglé sur ce score.',
  contredit: 'Réglé sur 365Scores (2-1). ESPN donne 2-2 : vérifiez ce match, et corrigez-le si ESPN a raison.',
  autreFin: 'Réglé sur 365Scores (2-1, fin normale). ESPN dit : 2-1 après prolongation. Le score à la 90e a pu être différent : vérifiez ce pari et corrigez-le à la main.',
  a90: 'Score final et prolongation confirmés par ESPN. Le score à la 90e (1-1) est recompté dans le déroulé 365Scores, non contrôlé par ESPN.'
};
const C3 = "Réglé sur le résultat de 365Scores (non contrôlé), mais ESPN donne ensuite une fin que l'appli ne sait pas lire (prolongation ou autre) : à revoir.";
const PANNE = '365Scores ne répond plus : ce pari attend son retour.';
/** D.9, colonne « Mes paris » : [motif, verdict de l'entrée, champs de l'entrée, texte (null = texte d'origine)]. */
const D9 = [
  ['attente-espn', 'en-attente', { fin: { scoreFinal: [2, 1], reason: null } }, "En attente de contrôle : 365Scores donne 2-1 (fin normale), ESPN ne l'a pas encore publié. Il se réglera tout seul si ESPN confirme, ou après deux actualisations sans ESPN (environ 6 h)."],
  ['incoherent', 'en-attente', {}, 'En attente : la feuille 365Scores de ce match se contredit (score et buts du match). Réglez ce pari à la main.'],
  ['prolongation-en-championnat', 'en-attente', {}, 'En attente : 365Scores dit ce match de championnat allé en prolongation, et ESPN ne le confirme pas. Réglez ce pari à la main.'],
  ['au-dela-90-sans-espn', 'en-attente', {}, "En attente : match allé en prolongation, et ESPN ne suit pas cette compétition. L'appli ne règle jamais seule une prolongation non contrôlée. Réglez ce pari à la main."],
  ['au-dela-90-non-controle', 'en-attente', {}, "En attente : match allé en prolongation, et ESPN ne le confirme pas. L'appli ne règle jamais seule une prolongation non contrôlée. Réglez ce pari à la main, ou attendez ESPN."],
  ['statut-inconnu', 'en-attente', { statut365: 'Suspended' }, 'En attente : 365Scores ne donne pas une fin de match claire (« Suspended »).'],
  ['attribue', 'en-attente', {}, 'En attente : match attribué sur tapis vert. Réglez ce pari à la main.'],
  ['annule', 'refuse', {}, 'Match annulé chez 365Scores : voyez le remboursement chez votre bookmaker.'],
  ['abandonne', 'refuse', {}, 'Match arrêté chez 365Scores : voyez le remboursement chez votre bookmaker.'],
  ['espn-non-finie', 'en-attente', {}, "En attente : ESPN donne encore ce match non terminé. Il se réglera tout seul si ESPN confirme ensuite le résultat de 365Scores ; sinon, une alerte vous le dira."],
  ['fin-espn-non-reconnue', 'en-attente', {}, "En attente : ESPN donne une fin de match que l'appli ne sait pas lire. Réglez ce pari à la main."],
  ['score-different', 'divergent', { versions: { s365: { score: [2, 0], fin: null }, espn: { score: [1, 0], fin: null } } }, 'En attente : 365Scores donne 2-0, ESPN 1-0. Réglez ce pari à la main.'],
  ['fin-differente', 'divergent', { versions: { s365: { score: [2, 0], fin: 'afterextra' }, espn: { score: [1, 0], fin: null } } }, 'En attente : 365Scores donne 2-0 après prolongation, ESPN 1-0 en fin normale. Réglez ce pari à la main.'],
  ['sens-inverse', 'divergent', {}, "En attente : 365Scores et ESPN n'ont pas les clubs dans le même sens (terrain neutre ?). Réglez ce pari à la main."],
  ['hors-perimetre', 'refuse', {}, "En attente : l'appli ne reconnaît pas « … » chez 365Scores. Ce match est hors de ce qu'elle suit. Réglez ce pari à la main."],
  ['competition-inconnue', 'refuse', {}, "En attente : 365Scores range ce match dans une compétition que l'appli ne connaît pas. Réglez ce pari à la main."],
  ['desaccord-magasin', 'deja-connue', {}, null],
  ['collision-de-cle', 'refuse', {}, "En attente : l'appli n'a pas pu ranger ce match (clé déjà prise). Réglez ce pari à la main."],
  ['desaccord-trou', 'en-attente', {}, null],
  ['ecriture-refusee', 'en-attente', {}, "En attente : l'appli n'a pas pu enregistrer ce résultat. Réglez ce pari à la main."],
  ['trou-prolongation', 'non-controle', {}, 'Réglé sur le score final ; ce match est allé au-delà de 90 min : vérifiez ce pari.'],
  ['absente-avant-365', null, {}, null],
  ['absente-chez-365', null, {}, null],
  ['phase-inconnue', 'espn', {}, null],
  ['controle-en-baisse', null, {}, null],
  ['panne', null, {}, PANNE],
  ['ecarte', 'ecarte', {}, null]
];
const PAS_DE_RESULTAT = 'En attente : aucun résultat relevé pour ce match (reporté ? noms écrits autrement ?). Il se réglera tout seul à son arrivée ; sinon, réglez-le à la main.';
/** E.5 : [code, texte gelé (settlementService.js:406-434, avec des détails d'exemple), texte récrit pour 365Scores]. */
const E5 = [
  ['regle-a-la-90e', 'Réglé sur le score à la 90e (prolongation non comptée) : 1-1, recompté but par but dans le déroulé FotMob du match, comme chez les bookmakers.',
    'Réglé sur le score à la 90e (prolongation non comptée) : 1-1, recompté but par but dans le déroulé 365Scores du match, comme chez les bookmakers.'],
  ['prolongation-deroule-incomplet', "En attente : le match est allé en prolongation, et FotMob n'a pas donné la minute de tous les buts. Le score à la 90e n'est pas sûr : réglez ce pari à la main.",
    "En attente : le match est allé en prolongation, et 365Scores n'a pas donné la minute de tous les buts. Le score à la 90e n'est pas sûr : réglez ce pari à la main."],
  ['prolongation-sans-deroule', "En attente : le match est allé en prolongation, et FotMob n'a publié aucun déroulé. Réglez ce pari à la main avec le score à la 90e.",
    "En attente : le match est allé en prolongation, et 365Scores n'a publié aucun déroulé. Réglez ce pari à la main avec le score à la 90e."],
  ['scores-divergents', "En attente : le score du fichier des résultats (2-1) et celui de la page FotMob du match (2-2) ne s'accordent pas. Réglez ce pari à la main.",
    "En attente : le score du fichier des résultats (2-1) et celui de la page 365Scores du match (2-2) ne s'accordent pas. Réglez ce pari à la main."],
  ['match-introuvable', "En attente : ce match n'est pas dans les matchs FotMob relevés (ces deux clubs, à cette date, dans cette compétition). Réglez ce pari à la main.",
    "En attente : ce match n'est pas dans les matchs 365Scores relevés (ces deux clubs, à cette date, dans cette compétition). Réglez ce pari à la main."],
  ['deux-rencontres', 'En attente : FotMob a deux matchs possibles pour ces deux clubs à cette date. Réglez ce pari à la main.',
    'En attente : 365Scores a deux matchs possibles pour ces deux clubs à cette date. Réglez ce pari à la main.'],
  ['equipe-non-reconnue', "En attente : l'appli ne reconnaît pas « Hull » par son numéro FotMob, et ne règle jamais à la ressemblance des noms. Réglez ce pari à la main.",
    "En attente : l'appli ne reconnaît pas « Hull » par son numéro de club, et ne règle jamais à la ressemblance des noms. Réglez ce pari à la main."],
  ['prolongation-non-identifiee', "En attente : le match est allé en prolongation, et l'appli ne le retrouve pas par les numéros FotMob des deux clubs. Réglez ce pari à la main.",
    "En attente : le match est allé en prolongation, et l'appli ne le retrouve pas par les numéros des deux clubs. Réglez ce pari à la main."],
  ['statistiques-non-relevees', "En attente : FotMob n'a pas publié les corners ou les tirs de ce match. Réglez ce pari à la main.",
    "En attente : l'appli n'a pas les chiffres de ce marché pour ce match. Réglez ce pari à la main."],
  ['prolongation-statistiques', "En attente : match allé en prolongation ou aux tirs au but. L'appli ne règle pas toute seule les corners et les tirs de ces matchs (FotMob ne les donne pas minute par minute, et peut compter les tirs de la séance). Réglez ce pari à la main.",
    "En attente : match allé en prolongation ou aux tirs au but. L'appli ne règle pas toute seule les corners et les tirs de ces matchs (365Scores ne les donne pas minute par minute). Réglez ce pari à la main."],
  ['erreur', "En attente : le magasin FotMob n'a pas pu être lu. Nouvel essai à la prochaine actualisation.", "En attente : le magasin n'a pas pu être lu. Nouvel essai à la prochaine actualisation."],
  ['match-attribue', "En attente : match attribué sur tapis vert, le score officiel n'est pas celui du terrain. Réglez ce pari à la main.", null],
  ['pas-de-regle', "En attente : l'appli ne sait pas régler ce marché toute seule. Réglez ce pari à la main.", null],
  ['a-la-prochaine-passe', 'Résultat arrivé : ce pari sera réglé à la prochaine actualisation.', null]
];
const FIN_INCONNUE = "En attente : FotMob n'a pas encore publié la page de ce match ; on ne sait pas s'il est allé en prolongation. Il se réglera tout seul quand elle arrivera.";
const FIN_INCONNUE_FERME = 'Réglez ce pari à la main : la page FotMob de ce match ne viendra plus.';

// --- Fabrication ------------------------------------------------------------------------------------------------------
const cote = (teamId, nom) => ({ teamId, nom, nomFotmob: nom });
/** Une entrée de resultats-365.json (D.1), rangée sous sa clé (le fichier ne porte pas `source_ref` dans l'entrée). */
const entree = (gameId, { league = CH, date = JOUR, home, away, verdict, motif = null, ...reste }) => ({
  gameId, league, date, kickoff: `${date}T20:00:00Z`, home, away, verdict, motif, statut365: null, fin: null, versions: null,
  ecrit: { enCours: null, magasinLe: null, resultatsLe: null, calendrierLe: null, resultId: null }, ...reste
});
const fichier = (...entrees) => ({ version: 1, rencontres: Object.fromEntries(entrees.map((e) => [`365:${e.gameId}`, e])) });
const jambe = (homeName, awayName, extra = {}) => ({ homeName, awayName, league: CH, commenceTime: COUP, market: '1X2', marketId: 'h2h', pick: 'home', odds: 2, status: 'pending', ...extra });
const pari = (id, ...legs) => ({ id, createdAt: '2026-11-30T10:00:00Z', stake: 2, status: legs.every((l) => l.status === 'won') ? 'won' : 'pending', legs });
const reglee = (homeName, awayName, extra = {}) => jambe(homeName, awayName, { status: 'won', settledBy: 'auto', settledScore: '2-1', settledAt: '2026-12-01T23:00:00Z', ...extra });
const attente = (code = 'pas-de-resultat', texte = PAS_DE_RESULTAT) => ({ etat: 'en-attente', code, texte });
/** Les clubs de l'annuaire (clubDuMagasin) : exacts, par compétition. */
const annuaire = (paires) => {
  const m = new Map(paires.map(([league, nom, id]) => [`${league}|${nom}`, id]));
  return (nom, league) => m.get(`${league}|${nom}`) ?? null;
};
const liensSur = (bets, retenus, clubDuMagasin) => {
  const entrees = Object.entries(retenus.rencontres).map(([ref, e]) => ({ ...e, source_ref: ref }));
  return creerLiensParis365({ paris: () => bets, clubDuMagasin, pronosticsGeles: () => [], entrees: () => entrees });
};

// --- 1. § 6.2 et E.1 : chaque verdict donne son texte ; `espn` n'affiche rien ----------------------------------------------
test('§ 6.2 / E.1 : sous une sélection réglée d’office, chaque verdict donne son texte ; espn n’affiche rien', () => {
  const clubs = [];
  const cas = [
    ['nc', { verdict: 'non-controle' }, {}, { etat: 'non-controle', texte: E1.nonControle }],
    ['sd', { verdict: 'divergent', motif: 'score-different', versions: { s365: { score: [2, 1], fin: null }, espn: { score: [2, 2], fin: null } } }, {}, { etat: 'divergent', texte: E1.contredit }],
    ['fd', { verdict: 'divergent', motif: 'fin-differente', versions: { s365: { score: [2, 1], fin: null }, espn: { score: [2, 1], fin: 'afterextra' } } }, {}, { etat: 'divergent', texte: E1.autreFin }],
    ['fr', { verdict: 'divergent', motif: 'fin-espn-non-reconnue', versions: { s365: { score: [2, 1], fin: null }, espn: { score: [2, 1], fin: null, statut: 'OT' } } }, {}, { etat: 'divergent', texte: C3 }],
    ['es', { verdict: 'espn' }, {}, null],
    ['e9', { verdict: 'espn' }, { settledScore: '1-1 à la 90e (prolongation)' }, { etat: 'espn-90e', texte: E1.a90 }],
    ['tr', { verdict: 'non-controle', motif: 'trou-prolongation' }, {}, { etat: 'trou-prolongation', texte: 'Réglé sur le score final ; ce match est allé au-delà de 90 min : vérifiez ce pari.' }],
    ['mn', { verdict: 'non-controle' }, { settledBy: 'manuel' }, null],
    ['fm', { verdict: 'non-controle', ecrit: { resultatsLe: null, magasinLe: '2026-12-02T01:00:00Z', resultId: 'web-2026-12-01-dom-fm-ext-fm', resultatFotmob: true } }, {}, null],
    // Reprise 1, point 5 : `corrige` = la correction de Pierre (D.1, D.2), pas un contrôle d'ESPN → « non contrôlé ».
    ['co', { verdict: 'corrige' }, {}, { etat: 'corrige', texte: E1.corrige }]
  ];
  const entrees = [];
  const bets = [];
  cas.forEach(([k, champs, leg], i) => {
    const resultId = `web-${JOUR}-dom-${k}-ext-${k}`;
    entrees.push(entree(5000 + i, { home: cote(`fotmob-${10 + i}`, `Dom ${k}`), away: cote(`fotmob-${50 + i}`, `Ext ${k}`), ecrit: { resultatsLe: '2026-12-02T01:00:00Z', resultId }, ...champs }));
    bets.push(pari(`b-${k}`, reglee(`Dom ${k}`, `Ext ${k}`, { settledResultId: resultId, ...leg })));
    clubs.push([CH, `Dom ${k}`, `fotmob-${10 + i}`], [CH, `Ext ${k}`, `fotmob-${50 + i}`]);
  });
  const reglements = { 'b-e9': { 0: { etat: 'regle-a-la-90e', code: 'regle-a-la-90e', texte: E5[0][1] } } };
  const { controles, reglements: r } = controlePourLaLecture({ bets, reglements, retenus: fichier(...entrees) });
  for (const [k, , , attendu] of cas) {
    assert.deepEqual(controles[`b-${k}`]?.[0] ?? null, attendu, `cas ${k}`);
  }
  assert.equal(controles['b-es'], undefined, 'espn : rien (aucun bruit pour le cas normal)');
  // La phrase de la 90e (premier texte) est celle du déroulé 365Scores ; son code ne change pas.
  assert.deepEqual(r['b-e9'][0], { etat: 'regle-a-la-90e', code: 'regle-a-la-90e', texte: E5[0][2] });
  // Un pari réglé sans entrée ni rangée, d'un résultat de source inconnue : rien (la prudence de la reprise 1, point 2,
  // ne vaut que pour un résultat 365Scores).
  const seul = controlePourLaLecture({ bets: [pari('x', reglee('A', 'B', { settledResultId: 'web-2026-12-01-a-b' }))], retenus: fichier() });
  assert.deepEqual(seul.controles, {});
});

// --- 2. D.9, colonne « Mes paris », motif par motif ------------------------------------------------------------------------
test('D.9 « Mes paris » motif par motif, à la lettre ; « Il se réglera tout seul » seulement pour attente-espn et espn-non-finie', () => {
  // Chaque motif a sa ligne dans la table du module : un texte, ou null pour « texte d'origine » ; aucun motif sans texte.
  for (const [motif, , , texte] of D9) {
    assert.ok(motif in TEXTES_MES_PARIS, `motif absent de la table : ${motif}`);
    assert.equal(typeof TEXTES_MES_PARIS[motif] === 'function', texte !== null, `motif ${motif} : ${texte === null ? 'texte d’origine attendu' : 'un texte attendu'}`);
  }
  // Le texte de chaque motif, à la lettre (texteMesParis sur une entrée au verdict de D.9).
  const textes = {};
  for (const [motif, verdict, champs, texte] of D9) {
    if (motif === 'panne') continue;
    const e = entree(7000, { home: cote('fotmob-1', 'Dom'), away: motif === 'hors-perimetre' ? cote(null, null) : cote('fotmob-2', 'Ext'), verdict, motif, ...champs });
    textes[motif] = texteMesParis(e);
    assert.equal(textes[motif], texte, `D.9 ${motif}`);
  }
  assert.equal(TEXTES_MES_PARIS.panne(), PANNE);
  // La paire du lot C-3 : divergent / fin-espn-non-reconnue (hors du tableau D.9).
  assert.equal(texteMesParis(entree(7001, { home: cote('fotmob-1', 'Dom'), away: cote('fotmob-2', 'Ext'), verdict: 'divergent', motif: 'fin-espn-non-reconnue' })), C3);
  // « Il se réglera tout seul » : attente-espn, et espn-non-finie depuis la relecture Fable argent-6 (04/12/2026).
  for (const [motif, t] of Object.entries(textes)) {
    if (t === null) continue;
    assert.equal(/se réglera tout seul/i.test(t), ['attente-espn', 'espn-non-finie'].includes(motif), `« se réglera tout seul » sur ${motif}`);
  }
  for (const t of [C3, PANNE]) assert.ok(!/se réglera tout seul/i.test(t));
  // Aucune espace insécable dans les textes du module.
  for (const t of [...Object.values(textes).filter(Boolean), C3, PANNE]) assert.ok(!/[\u00a0\u202f]/.test(t), `espace insécable : ${t}`);

  // Par le module : une sélection en attente, « pas-de-resultat », reçoit le texte de l'entrée de SON match.
  const paires = [];
  const entrees = [];
  const bets = [];
  const reglements = {};
  D9.forEach(([motif, verdict, champs], i) => {
    if (motif === 'panne' || motif === 'hors-perimetre') return;
    const [dom, ext] = [`Dom ${i}`, `Ext ${i}`];
    paires.push([CH, dom, `fotmob-${100 + i}`], [CH, ext, `fotmob-${200 + i}`]);
    entrees.push(entree(8000 + i, { home: cote(`fotmob-${100 + i}`, dom), away: cote(`fotmob-${200 + i}`, ext), verdict, motif, ...champs }));
    bets.push(pari(`p-${motif}`, jambe(dom, ext)));
    reglements[`p-${motif}`] = { 0: attente() };
  });
  const retenus = fichier(...entrees);
  const liens = liensSur(bets, retenus, annuaire(paires));
  const { reglements: r } = controlePourLaLecture({ bets, reglements, retenus, liens });
  for (const [motif, verdict, , texte] of D9) {
    if (motif === 'panne' || motif === 'hors-perimetre') continue;
    const remplace = texte !== null && VERDICTS_EN_ATTENTE.includes(verdict);
    assert.deepEqual(r[`p-${motif}`][0], remplace ? { etat: 'en-attente', code: 'controle-365', texte } : attente(), `sélection ${motif}`);
  }

  // Hors périmètre : un seul club connu ; la sélection (ses deux clubs reconnus) est liée par liensParis365 (le club
  // connu, la compétition, le jour), jamais par le nom de l'autre.
  const hp = entree(8100, { home: cote('fotmob-300', 'Connu FC'), away: { teamId: null, nom: null, nom365: 'Inconnu 365' }, verdict: 'refuse', motif: 'hors-perimetre' });
  const betsHp = [pari('hp', jambe('Connu FC', 'Autre FC')), pari('hp-nc', jambe('Connu FC', 'Pas Reconnu'))];
  const retHp = fichier(hp);
  const clubsHp = annuaire([[CH, 'Connu FC', 'fotmob-300'], [CH, 'Autre FC', 'fotmob-301']]);
  const liensHp = liensSur(betsHp, retHp, clubsHp);
  const sortie = controlePourLaLecture({
    bets: betsHp, reglements: { hp: { 0: attente() }, 'hp-nc': { 0: attente() } }, retenus: retHp, liens: liensHp,
    clubsDeLaSelection: (leg) => ({ homeId: clubsHp(leg.homeName, leg.league), awayId: clubsHp(leg.awayName, leg.league) })
  });
  assert.equal(sortie.reglements.hp[0].texte, "En attente : l'appli ne reconnaît pas « Inconnu 365 » chez 365Scores. Ce match est hors de ce qu'elle suit. Réglez ce pari à la main.");
  assert.equal(sortie.reglements.hp[0].code, 'controle-365');
  assert.deepEqual(sortie.reglements['hp-nc'][0], attente(), 'un club non reconnu : le texte d’origine reste');
});

// --- 3. E.5, code par code ---------------------------------------------------------------------------------------------------
test('E.5 code par code : textes récrits à la lettre pour une sélection 365Scores, codes inchangés, aucun « FotMob » laissé', () => {
  // Les textes gelés recopiés ici sont bien ceux de settlementService.js (colonne 1, jamais modifié).
  const gele = fs.readFileSync(path.join(CODE, 'server', 'src', 'data', 'providers', 'settlementService.js'), 'utf8');
  for (const morceau of ['recompté but par but dans le déroulé FotMob du match, comme chez les bookmakers.', "et FotMob n'a pas donné la minute de tous les buts", "et FotMob n'a publié aucun déroulé",
    'celui de la page FotMob du match', "n'est pas dans les matchs FotMob relevés", 'FotMob a deux matchs possibles pour ces deux clubs à cette date', 'par son numéro FotMob, et ne règle jamais',
    'par les numéros FotMob des deux clubs', "FotMob n'a pas publié les corners ou les tirs de ce match", '(FotMob ne les donne pas minute par minute, et peut compter les tirs de la séance)',
    "FotMob n'a pas encore publié la page de ce match ; on ne sait pas s'il est allé en prolongation. Il se réglera tout seul quand elle arrivera.", "le magasin FotMob n'a pas pu être lu"]) {
    assert.ok(gele.includes(morceau), `texte gelé introuvable dans settlementService.js : ${morceau}`);
  }
  assert.deepEqual(Object.keys(RECRITURES_365).sort(), E5.filter(([, , apres]) => apres !== null).map(([c]) => c).sort());
  assert.deepEqual([...CODES_INCHANGES_365].sort(), ['a-la-prochaine-passe', 'match-attribue', 'pas-de-regle', 'pas-de-resultat']);

  // Par le module : une sélection par code, résultat 365Scores (s365) ou non (fm).
  const bets = [];
  const reglements = {};
  for (const [code, avant] of E5) {
    for (const s of ['s365', 'fm']) {
      bets.push(pari(`${code}-${s}`, jambe(`Dom ${code}`, `Ext ${code}`, { matchId: s })));
      reglements[`${code}-${s}`] = { 0: { etat: code === 'regle-a-la-90e' ? 'regle-a-la-90e' : 'en-attente', code, texte: avant } };
    }
  }
  bets.push(pari('fi', jambe('Dom fi', 'Ext fi')));
  reglements.fi = { 0: { etat: 'en-attente', code: 'fin-inconnue', texte: FIN_INCONNUE } };
  // `regle-a-la-90e` est une sélection réglée d'office (la seule qui porte ce texte) : la jambe est « won ».
  for (const b of bets.filter((x) => x.id.startsWith('regle-a-la-90e'))) Object.assign(b.legs[0], { status: 'won', settledBy: 'auto', settledScore: '1-1 à la 90e (prolongation)' });
  const sourceDuResultat = ({ leg }) => (leg.matchId === 's365' ? '365scores' : 'fotmob');
  const ferme = controlePourLaLecture({ bets, reglements, sourceDuResultat, interrupteurFerme: true });
  for (const [code, avant, apres] of E5) {
    const lu365 = ferme.reglements[`${code}-s365`][0];
    assert.equal(lu365.code, code, `le code ne change jamais (${code})`);
    assert.equal(lu365.texte, apres ?? avant, `E.5 ${code}, sélection 365Scores`);
    if (apres !== null) assert.ok(!/FotMob/.test(lu365.texte), `« FotMob » laissé dans ${code}`);
    if (code !== 'erreur') assert.deepEqual(ferme.reglements[`${code}-fm`][0], reglements[`${code}-fm`][0], `${code} : résultat d’une autre source, texte inchangé`);
  }
  // Lot L3-5 des libellés (01/01/2027) : « erreur » (le magasin n'a pas pu être lu) est récrit pour toute sélection, même
  // d'une autre source : le texte exact, le code et l'état jamais changés.
  assert.deepEqual(ferme.reglements['erreur-fm'][0], { etat: 'en-attente', code: 'erreur', texte: "En attente : le magasin n'a pas pu être lu. Nouvel essai à la prochaine actualisation." }, "erreur : récrit aussi pour une sélection d'une autre source");
  // fin-inconnue : selon l'interrupteur seulement.
  assert.deepEqual(ferme.reglements.fi[0], { etat: 'en-attente', code: 'fin-inconnue', texte: FIN_INCONNUE_FERME });
  const ouvert = controlePourLaLecture({ bets, reglements, sourceDuResultat, interrupteurFerme: false });
  assert.equal(ouvert.reglements.fi[0].texte, FIN_INCONNUE);
  assert.equal(texteGele365('fin-inconnue', FIN_INCONNUE, { de365: true, interrupteurFerme: false }), FIN_INCONNUE);
  // La provenance par l'entrée écrite (liensParis365) suffit aussi, sans lecteur de résultats.
  const e = entree(9000, { home: cote('fotmob-901', 'Dom e'), away: cote('fotmob-902', 'Ext e'), verdict: 'espn', ecrit: { resultatsLe: '2026-12-02T01:00:00Z', resultId: null } });
  const betsE = [pari('pe', jambe('Dom e', 'Ext e'))];
  const retE = fichier(e);
  const parEntree = controlePourLaLecture({ bets: betsE, reglements: { pe: { 0: attente('prolongation-sans-deroule', E5[2][1]) } }, retenus: retE, liens: liensSur(betsE, retE, annuaire([[CH, 'Dom e', 'fotmob-901'], [CH, 'Ext e', 'fotmob-902']])) });
  assert.equal(parEntree.reglements.pe[0].texte, E5[2][2]);
  // L'objet reçu n'est jamais modifié (une copie est rendue).
  assert.equal(reglements['deux-rencontres-s365'][0].texte, E5[5][1]);
});

// --- 4. L'entrée purgée : la colonne `controle` de la rangée --------------------------------------------------------------
test('entrée purgée : le texte reste, lu dans la colonne controle de la rangée retrouvée par le rattacheur', () => {
  const bets = [
    pari('pu', reglee('Dom pu', 'Ext pu', { settledResultId: `web-${JOUR}-dom-pu-ext-pu` })),
    pari('p9', reglee('Dom p9', 'Ext p9', { settledResultId: `web-${JOUR}-dom-p9-ext-p9`, settledScore: '0-0 à la 90e (tirs au but)' })),
    pari('pf', reglee('Dom pf', 'Ext pf', { settledResultId: `web-${JOUR}-dom-pf-ext-pf` })),
    pari('pe', reglee('Dom pe', 'Ext pe', { settledResultId: `web-${JOUR}-dom-pe-ext-pe` }))
  ];
  const rangees = { 'Dom pu': { source_ref: '365:4001', controle: 'non-controle' }, 'Dom p9': { source_ref: '365:4002', controle: 'espn' }, 'Dom pf': { source_ref: null, controle: null }, 'Dom pe': { source_ref: '365:4004', controle: 'espn' } };
  const vus = [];
  const rangeeDeLaSelection = (leg, jour) => {
    vus.push([leg.homeName, jour]);
    return rangees[leg.homeName] ?? null;
  };
  const { controles } = controlePourLaLecture({ bets, retenus: fichier(), rangeeDeLaSelection });
  assert.deepEqual(controles.pu, { 0: { etat: 'non-controle', texte: E1.nonControle } });
  assert.deepEqual(controles.p9, { 0: { etat: 'espn-90e', texte: 'Score final et prolongation confirmés par ESPN. Le score à la 90e (0-0) est recompté dans le déroulé 365Scores, non contrôlé par ESPN.' } });
  assert.equal(controles.pf, undefined, 'rangée FotMob : rien');
  assert.equal(controles.pe, undefined, 'rangée espn, fin normale : rien');
  assert.deepEqual(vus[0], ['Dom pu', JOUR], 'le jour du résultat (settledResultId), comme le rattacheur');
  // Réglé sur un résultat d'une autre source (cas (b) de H.1) : la rangée seule ne fait pas dire « 365Scores ».
  const autre = controlePourLaLecture({ bets: [bets[0]], retenus: fichier(), rangeeDeLaSelection, sourceDuResultat: () => 'fotmob' });
  assert.deepEqual(autre.controles, {});
  // La rangée mène à l'entrée encore là (par source_ref) : son verdict et ses versions priment.
  const e = entree(4001, { home: cote('fotmob-1', 'Dom pu'), away: cote('fotmob-2', 'Ext pu'), verdict: 'divergent', motif: 'score-different', versions: { s365: { score: [2, 1], fin: null }, espn: { score: [2, 2], fin: null } } });
  const avecEntree = controlePourLaLecture({ bets: [bets[0]], retenus: fichier(e), rangeeDeLaSelection });
  assert.deepEqual(avecEntree.controles.pu, { 0: { etat: 'divergent', texte: E1.contredit } });
});

// --- 5. Port, Portsmouth, Porto : jamais confondus ------------------------------------------------------------------------
test('Port, Portsmouth et Porto ne se confondent jamais (le lien passe par les identifiants des clubs, jamais par le nom)', () => {
  const clubs = annuaire([[CH, 'Portsmouth', 'fotmob-10'], [CH, 'Hull City', 'fotmob-20'], [CH, 'Port', 'fotmob-11'], [CH, 'Hull', 'fotmob-21'], [LP, 'FC Porto', 'fotmob-12'], [LP, 'Porto', 'fotmob-12'], [LP, 'Benfica', 'fotmob-22']]);
  const A = entree(1001, { home: cote('fotmob-10', 'Portsmouth'), away: cote('fotmob-20', 'Hull City'), verdict: 'en-attente', motif: 'attribue' });
  const B = entree(1002, { home: cote('fotmob-11', 'Port'), away: cote('fotmob-21', 'Hull'), verdict: 'divergent', motif: 'score-different', versions: { s365: { score: [2, 0], fin: null }, espn: { score: [1, 0], fin: null } } });
  const C = entree(1003, { league: LP, home: cote('fotmob-12', 'FC Porto'), away: cote('fotmob-22', 'Benfica'), verdict: 'refuse', motif: 'annule' });
  const bets = [
    pari('ps', jambe('Portsmouth', 'Hull City')),
    pari('pt', jambe('Port', 'Hull')),
    pari('po', jambe('Porto', 'Benfica', { league: LP, commenceTime: '2026-11-30T21:00:00Z' })),
    pari('pfc', jambe('Portsmouth FC', 'Hull City')), // club non reconnu : texte d'origine
    pari('px', jambe('Port', 'Hull City')) // deux clubs reconnus, aucune entrée à ces numéros
  ];
  const reglements = Object.fromEntries(bets.map((b) => [b.id, { 0: attente() }]));
  const retenus = fichier(A, B, C);
  const { reglements: r } = controlePourLaLecture({ bets, reglements, retenus, liens: liensSur(bets, retenus, clubs) });
  assert.equal(r.ps[0].texte, 'En attente : match attribué sur tapis vert. Réglez ce pari à la main.');
  assert.equal(r.pt[0].texte, 'En attente : 365Scores donne 2-0, ESPN 1-0. Réglez ce pari à la main.');
  assert.equal(r.po[0].texte, 'Match annulé chez 365Scores : voyez le remboursement chez votre bookmaker.');
  assert.deepEqual(r.pfc[0], attente(), 'Portsmouth FC non reconnu : texte d’origine');
  assert.deepEqual(r.px[0], attente(), 'Port – Hull City : aucune entrée');
  // Deux entrées possibles pour la même sélection : aucun lien, le texte d'origine reste.
  const A2 = entree(1004, { date: '2026-12-02', home: cote('fotmob-10', 'Portsmouth'), away: cote('fotmob-20', 'Hull City'), verdict: 'en-attente', motif: 'incoherent' });
  const deux = fichier(A, A2);
  const r2 = controlePourLaLecture({ bets: [bets[0]], reglements: { ps: { 0: attente() } }, retenus: deux, liens: liensSur([bets[0]], deux, clubs) });
  assert.deepEqual(r2.reglements.ps[0], attente(), 'plusieurs entrées : texte d’origine');
});

// --- 6. 365Scores en panne ---------------------------------------------------------------------------------------------------
test('365Scores en panne (H.2) : le texte de panne, même sans entrée ; rien sinon', () => {
  const bets = [pari('sans', jambe('Dom s', 'Ext s')), pari('alire', jambe('Dom a', 'Ext a')), pari('motif', jambe('Dom m', 'Ext m')), pari('autre', jambe('Dom o', 'Ext o'))];
  const reglements = { sans: { 0: attente() }, alire: { 0: attente() }, motif: { 0: attente() }, autre: { 0: attente('pas-de-regle', "En attente : l'appli ne sait pas régler ce marché toute seule. Réglez ce pari à la main.") } };
  const retenus = fichier(
    entree(6001, { home: cote('fotmob-61', 'Dom a'), away: cote('fotmob-62', 'Ext a'), verdict: 'a-lire' }),
    entree(6002, { home: cote('fotmob-63', 'Dom m'), away: cote('fotmob-64', 'Ext m'), verdict: 'en-attente', motif: 'incoherent' })
  );
  const liens = liensSur(bets, retenus, annuaire([[CH, 'Dom a', 'fotmob-61'], [CH, 'Ext a', 'fotmob-62'], [CH, 'Dom m', 'fotmob-63'], [CH, 'Ext m', 'fotmob-64']]));
  let appels = 0;
  const enPanne365 = () => {
    appels += 1;
    return true;
  };
  const enPanne = controlePourLaLecture({ bets, reglements, retenus, liens, enPanne365 });
  assert.deepEqual(enPanne.reglements.sans[0], { etat: 'en-attente', code: 'controle-365', texte: PANNE }, 'sans entrée');
  assert.deepEqual(enPanne.reglements.alire[0], { etat: 'en-attente', code: 'controle-365', texte: PANNE }, 'entrée « à lire »');
  assert.equal(enPanne.reglements.motif[0].texte, 'En attente : la feuille 365Scores de ce match se contredit (score et buts du match). Réglez ce pari à la main.', 'le motif de l’entrée d’abord');
  assert.deepEqual(enPanne.reglements.autre[0], reglements.autre[0], 'un autre code ne change pas');
  assert.equal(appels, 1, 'la règle H.2 lue une fois par lecture');
  const sansPanne = controlePourLaLecture({ bets, reglements, retenus, liens, enPanne365: false });
  assert.deepEqual(sansPanne.reglements.sans[0], attente());
  // Rien en panne, rien à lire : la règle n'est pas même consultée.
  let jamais = 0;
  controlePourLaLecture({ bets: [pari('rien', jambe('A', 'B'))], reglements: {}, enPanne365: () => (jamais += 1) > 0 });
  assert.equal(jamais, 0);
});

// --- 7. Les lecteurs du serveur, sur de faux modules (aucune base) ---------------------------------------------------------
test('lecteurs du serveur : tout est lu au premier besoin ; panne lue sur etatFotmob() interrupteur fermé ; GET /bets joint controle', () => {
  const journal = [];
  const lignes = [{ league: CH, source_ref: '365:7001', controle: 'non-controle' }, { league: 'FA Cup - England', source_ref: '365:7002', controle: 'espn' }];
  const faux = (bets, { ouvert = false, etat = { ferme: true, enPanne: true } } = {}) => lecteursDuControle365({
    bets,
    openDb: () => (journal.push('openDb'), { prepare: (sql) => (journal.push(`prepare ${/source_ref, controle/.test(sql)}`), { all: (...a) => (journal.push(['all', ...a]), lignes) }) }),
    clubDuMagasin: (nom, league, db) => (journal.push(['club', nom, Boolean(db)]), ({ 'Dom l': 'fotmob-71', 'Ext l': 'fotmob-72' })[nom] ?? null),
    createResultLookup: (res) => (journal.push(['lookup', res.length]), (id) => res.find((r) => r.matchId === id) ?? null),
    listMatchResults: () => (journal.push('listMatchResults'), [{ matchId: `web-${JOUR}-dom-l-ext-l`, source: '365scores' }]),
    readJsonFile: (chemin, defaut) => (journal.push(['readJsonFile', chemin]), defaut === null ? fichier() : defaut),
    cheminRetenus: 'X:/faux/resultats-365.json',
    etatFotmob: () => (journal.push('etatFotmob'), etat),
    fotmobOuvert: () => ouvert,
    creerLiensParis365,
    debut365: '2026-11-30'
  });
  // Rien à dire : ni base, ni fichier, ni etatFotmob.
  const rien = [pari('m', reglee('Dom l', 'Ext l', { settledBy: 'manuel' })), pari('v', jambe('Dom l', 'Ext l'))];
  controlePourLaLecture({ bets: rien, reglements: {}, ...faux(rien) });
  assert.deepEqual(journal, [], 'aucune lecture');
  // Un pari réglé d'office avant DEBUT_365 (± 1 jour) : ni fichier, ni base.
  const avant = [pari('a', reglee('Dom l', 'Ext l', { settledResultId: 'web-2026-11-28-dom-l-ext-l', settledScore: '1-1 à la 90e (prolongation)' }))];
  const ra = controlePourLaLecture({ bets: avant, reglements: { a: { 0: { etat: 'regle-a-la-90e', code: 'regle-a-la-90e', texte: E5[0][1] } } }, ...faux(avant) });
  assert.deepEqual(journal, [], 'match d’avant DEBUT_365 : aucune lecture');
  assert.equal(ra.reglements.a[0].texte, E5[0][1], 'le déroulé d’avant reste celui de FotMob');
  // Un pari réglé d'office le 01/12 : la base une fois, une rangée unique dans la compétition.
  const bets = [pari('l', reglee('Dom l', 'Ext l', { settledResultId: `web-${JOUR}-dom-l-ext-l` })), pari('vieux', reglee('Dom l', 'Ext l', { settledResultId: 'web-2026-11-20-dom-l-ext-l' }))];
  const { controles } = controlePourLaLecture({ bets, reglements: {}, ...faux(bets) });
  assert.deepEqual(controles, { l: { 0: { etat: 'non-controle', texte: E1.nonControle } } });
  assert.equal(journal.filter((x) => x === 'openDb').length, 1, 'la base ouverte une fois');
  assert.deepEqual(journal.find((x) => Array.isArray(x) && x[0] === 'all'), ['all', 'fotmob-71', 'fotmob-72', '2026-11-30', '2026-12-02'], '± 1 jour, dans ce sens');
  assert.equal(journal.filter((x) => Array.isArray(x) && x[0] === 'all').length, 1, 'le 20/11 (avant DEBUT_365) : aucune requête');
  // La panne : etatFotmob() interrupteur fermé ; FotMob ouvert, jamais.
  const p = [pari('pp', jambe('A', 'B'))];
  const reg = { pp: { 0: attente() } };
  assert.equal(controlePourLaLecture({ bets: p, reglements: reg, ...faux(p) }).reglements.pp[0].texte, PANNE);
  assert.deepEqual(controlePourLaLecture({ bets: p, reglements: reg, ...faux(p, { ouvert: true }) }).reglements.pp[0], attente());
  assert.deepEqual(controlePourLaLecture({ bets: p, reglements: reg, ...faux(p, { etat: { ferme: true, enPanne: false } }) }).reglements.pp[0], attente());
  // Un lecteur qui lève ne coûte que sa réponse.
  const casse = { ...faux(p), enPanne365: () => { throw new Error('illisible'); } };
  assert.deepEqual(controlePourLaLecture({ bets: p, reglements: reg, ...casse }).reglements.pp[0], attente());
  // La réponse de GET /bets : `controle` joint aux seuls paris qui en ont un.
  const corps = { bets: [{ id: 'l', stake: 2 }, { id: 'z', stake: 3 }] };
  assert.deepEqual(avecLesControles(corps, controles), { bets: [{ id: 'l', stake: 2, controle: controles.l }, { id: 'z', stake: 3 }] });
  assert.equal(avecLesControles(corps, {}), corps);
});

// --- 8. Le contrôleur : deux blocs d'ajout pur ; sans eux, l'octet de départ -------------------------------------------------
test('bets.controller.js : l’ajout est en deux blocs marqués ; sans eux, le fichier de départ à l’octet', () => {
  const chemin = 'server/src/api/controllers/bets.controller.js';
  const texte = fs.readFileSync(path.join(CODE, ...chemin.split('/')), 'utf8');
  const { texte: sans, blocs, faute } = blocsRetires365(texte);
  assert.equal(faute, undefined);
  assert.equal(blocs, 2);
  const depart = lireSha1Depart365(fs.readFileSync(path.join(CODE, 'sha1-depart-365.txt'), 'utf8')).get(chemin);
  assert.equal(crypto.createHash('sha1').update(Buffer.from(sans, 'utf8')).digest('hex'), depart);
  assert.match(texte, /\(\{ reglements, controles \} = controlePourLaLecture\(\{ bets, reglements, \.\.\.lecteurs \}\)\);/);
  assert.match(texte, /res = \{ json: \(corps\) => reponse\.json\(avecLesControles\(corps, controles\)\) \};/);
  assert.ok(!/settlementService\.js'/.test(texte.split('\n').filter((l) => l.includes('controleDesReglements')).join('\n')));
});

// --- 9. L'écran : la 2e ligne de ReglementDeLaSelection, passée par MyBetsView (rendu côté serveur, sans navigateur) ------
// Comme reglementEcran.test.mjs : vite en mode intergiciel, `fetch` interdit, un cache jetable sous essais-tests.
test('écran : ReglementDeLaSelection montre controle.texte en 2e ligne (is-non-controle, icône info) ; MyBetsView la passe', async (t) => {
  const { SERVEUR, RACINE_ESSAIS } = await import('./aides/isolement.mjs');
  const UI = path.resolve(SERVEUR, '..', 'ui');
  if (!['vite', '@vitejs/plugin-vue', 'vue'].every((p) => fs.existsSync(path.join(UI, 'node_modules', p)))) return t.skip('ui/node_modules (vite, plugin-vue, vue) manque');
  const { pathToFileURL } = await import('node:url');
  const imp = (chemin) => import(pathToFileURL(chemin).href);
  const fetchOriginal = globalThis.fetch;
  const appels = [];
  globalThis.fetch = async (url) => {
    appels.push(String(url));
    throw new Error(`fetch interdit : ${url}`);
  };
  fs.mkdirSync(RACINE_ESSAIS, { recursive: true });
  const cache = fs.mkdtempSync(path.join(RACINE_ESSAIS, 'cm-c7-'));
  const { createServer } = await imp(path.join(UI, 'node_modules', 'vite', 'dist', 'node', 'index.js'));
  const vuePlugin = (await imp(path.join(UI, 'node_modules', '@vitejs', 'plugin-vue', 'dist', 'index.mjs'))).default;
  const { renderToString } = await imp(path.join(UI, 'node_modules', 'vue', 'server-renderer', 'index.mjs'));
  const { createSSRApp, h } = await imp(path.join(UI, 'node_modules', 'vue', 'index.mjs'));
  const vite = await createServer({
    configFile: false, root: UI, logLevel: 'error', appType: 'custom', cacheDir: cache,
    server: { middlewareMode: true, watch: null, hmr: false }, plugins: [vuePlugin()], resolve: { alias: { '@': path.join(UI, 'src') } }
  });
  try {
    const Composant = (await vite.ssrLoadModule('/src/components/betting/ReglementDeLaSelection.vue')).default;
    const rendre = async (props) => (await renderToString(createSSRApp({ render: () => h(Composant, props) }))).replace(/ data-v-[a-z0-9]+(?==|\s|>)/g, '');
    const texteDe = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const nc = { etat: 'non-controle', texte: E1.nonControle };
    const seul = await rendre({ controle: nc });
    assert.equal(texteDe(seul), E1.nonControle, 'la 2e ligne seule (aucune phrase de règlement)');
    assert.match(seul, /<p class="reglement-selection is-non-controle" data-controle="non-controle">/);
    assert.equal((seul.match(/<svg/g) ?? []).length, 1, 'une icône');
    const a90 = { etat: 'regle-a-la-90e', code: 'regle-a-la-90e', texte: E5[0][2] };
    const deux = await rendre({ reglement: a90, controle: { etat: 'espn-90e', texte: E1.a90 } });
    assert.equal(texteDe(deux), `${E5[0][2]} ${E1.a90}`, 'la phrase du règlement, puis le contrôle');
    assert.ok(deux.indexOf('is-regle-a-la-90e') < deux.indexOf('is-non-controle'));
    for (const rien of [null, undefined, {}, { etat: 'espn' }]) {
      assert.equal(texteDe(await rendre({ reglement: null, controle: rien })), '', `rien : ${JSON.stringify(rien)}`);
    }
    // L'icône « info » est connue d'AppIcon (un tracé non vide).
    assert.equal(/<path(?![^>]*\bd=)[^>]*>/.exec(seul + deux), null);
    assert.deepEqual(appels, []);
  } finally {
    await vite.close();
    globalThis.fetch = fetchOriginal;
    fs.rmSync(cache, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  // MyBetsView : le pari simple passe controle[0], le combiné controle[i] dans la boucle de ses sélections.
  const page = fs.readFileSync(path.join(UI, 'src', 'views', 'MyBetsView.vue'), 'utf8');
  assert.ok(page.includes('<ReglementDeLaSelection :reglement="bet.reglement?.[0]" :controle="bet.controle?.[0]" />'));
  const boucle = page.indexOf('<div v-for="(leg, i) in bet.legs" :key="i" class="bet-leg"');
  assert.ok(boucle > 0 && page.slice(boucle, page.indexOf('<span class="bet-status is-sm"', boucle)).includes('<ReglementDeLaSelection :reglement="bet.reglement?.[i]" :controle="bet.controle?.[i]" />'));
  assert.equal(page.split('<ReglementDeLaSelection').length - 1, 2);
});

// --- 10 à 16. Reprise 1 du lot C-7 (03/12/2026, décisions de l'orchestrateur) ---------------------------------------------
const RES_ID = (k) => `web-${JOUR}-dom-${k}-ext-${k}`;
const sha1 = (t) => crypto.createHash('sha1').update(Buffer.from(t, 'utf8')).digest('hex');
const versionsContredites = { s365: { score: [2, 1], fin: null }, espn: { score: [2, 2], fin: null } };

test('reprise 1, point 1 : le lien par ecrit.resultId (posé par etapes365) passe avant la rangée ; sans identifiant, le repli par la rangée', () => {
  // Chemin de l'identifiant : l'entrée porte resultId ; la rangée (ici périmée, « espn ») n'est même pas lue.
  const e = entree(6001, { home: cote('fotmob-61', 'Dom id'), away: cote('fotmob-62', 'Ext id'), verdict: 'divergent', motif: 'score-different',
    versions: versionsContredites, ecrit: { resultatsLe: '2026-12-02T01:00:00Z', resultId: RES_ID('id') } });
  const lues = [];
  const rangeePerimee = (leg) => {
    lues.push(leg.homeName);
    return { source_ref: null, controle: 'espn' };
  };
  const parId = controlePourLaLecture({ bets: [pari('pid', reglee('Dom id', 'Ext id', { settledResultId: RES_ID('id') }))], retenus: fichier(e), rangeeDeLaSelection: rangeePerimee });
  assert.deepEqual(parId.controles.pid, { 0: { etat: 'divergent', texte: E1.contredit } });
  assert.deepEqual(lues, [], 'la rangée n’est pas lue quand l’identifiant suffit');
  // Chemin du repli : une entrée écrite avant la reprise 1 (resultId nul) ; la rangée du rattacheur mène à elle par
  // source_ref, et son verdict prime sur la colonne controle de la rangée (restée « non-controle »).
  const f = entree(6002, { home: cote('fotmob-63', 'Dom re'), away: cote('fotmob-64', 'Ext re'), verdict: 'divergent', motif: 'score-different',
    versions: versionsContredites, ecrit: { resultatsLe: '2026-12-02T01:00:00Z', resultId: null } });
  const repli = controlePourLaLecture({ bets: [pari('pre', reglee('Dom re', 'Ext re', { settledResultId: RES_ID('re') }))], retenus: fichier(f), rangeeDeLaSelection: () => ({ source_ref: '365:6002', controle: 'non-controle' }) });
  assert.deepEqual(repli.controles.pre, { 0: { etat: 'divergent', texte: E1.contredit } });
});

test('reprise 1, point 2 : ni entrée ni rangée — résultat 365Scores : « non contrôlé » (prudence, d. 78) ; FotMob, autre ou inconnu : rien', () => {
  const bets = [pari('pn', reglee('Dom pn', 'Ext pn', { settledResultId: RES_ID('pn') }))];
  const lire = (sourceDuResultat, rangeeDeLaSelection = () => null) => controlePourLaLecture({ bets, retenus: fichier(), rangeeDeLaSelection, sourceDuResultat }).controles;
  const nc = { pn: { 0: { etat: 'non-controle', texte: E1.nonControle } } };
  assert.deepEqual(lire(() => '365scores'), nc);
  for (const autre of ['fotmob', 'web', 'manuel', null, undefined]) assert.deepEqual(lire(() => autre), {}, `source ${autre} : rien`);
  assert.deepEqual(controlePourLaLecture({ bets, retenus: fichier() }).controles, {}, 'aucun lecteur de source : rien');
  // Une rangée sans contrôle (une rangée FotMob) ne dit rien d'un contrôle : la même prudence, selon la source.
  assert.deepEqual(lire(() => '365scores', () => ({ source_ref: null, controle: null })), nc);
  assert.deepEqual(lire(() => 'fotmob', () => ({ source_ref: null, controle: null })), {});
  // Un match d'avant DEBUT_365 ne dit toujours rien, même « 365scores ».
  const ancien = [pari('pa', reglee('Dom pa', 'Ext pa', { settledResultId: 'web-2026-11-20-dom-pa-ext-pa', commenceTime: '2026-11-20T20:00:00Z' }))];
  assert.deepEqual(controlePourLaLecture({ bets: ancien, retenus: fichier(), sourceDuResultat: () => '365scores', debut365: '2026-11-30' }).controles, {});
});

test('reprise 1, point 4 : les mots de fin viennent de resultatsRetenus.js (MOTS_DE_FIN, MOTS_DE_FIN_APRES), importés, jamais recopiés', () => {
  // Les mots que donne la conception (D.9, E.1).
  assert.equal(MOTS_DE_FIN.null, 'fin normale');
  assert.equal(MOTS_DE_FIN.afterextra, 'prolongation');
  assert.equal(MOTS_DE_FIN_APRES.null, 'en fin normale');
  assert.equal(MOTS_DE_FIN_APRES.afterextra, 'après prolongation');
  // Un mot changé dans resultatsRetenus.js change le texte de Mes paris : le même objet, pas une copie.
  const avant = { nom: MOTS_DE_FIN.afterpenalties, apres: MOTS_DE_FIN_APRES.afterpenalties };
  try {
    MOTS_DE_FIN.afterpenalties = 'TEMOIN-NOM';
    MOTS_DE_FIN_APRES.afterpenalties = 'TEMOIN-APRES';
    assert.ok(texteMesParis({ motif: 'attente-espn', verdict: 'en-attente', fin: { scoreFinal: [1, 1], reason: 'afterpenalties' } }).includes('1-1 (TEMOIN-NOM)'));
    assert.ok(texteMesParis({ motif: 'fin-differente', verdict: 'divergent', versions: { s365: { score: [1, 1], fin: 'afterpenalties' }, espn: { score: [1, 1], fin: null } } }).includes('1-1 TEMOIN-APRES, ESPN 1-1 en fin normale'));
  } finally {
    MOTS_DE_FIN.afterpenalties = avant.nom;
    MOTS_DE_FIN_APRES.afterpenalties = avant.apres;
  }
  // Aucun mot de fin écrit en dur dans le module.
  const source = fs.readFileSync(path.join(CODE, 'server', 'src', 'data', 'sources365', 'controleDesReglements.js'), 'utf8');
  for (const mot of ["'fin normale'", "'tirs au but'", "'tapis vert'", "'en fin normale'", "'après prolongation'", "'aux tirs au but'", "'sur tapis vert'"]) {
    assert.ok(!source.includes(mot), `mot de fin recopié dans le module : ${mot}`);
  }
});

test('reprise 1, point 5 : corrige (correction de Pierre, annexe D.1 et D.2, jamais un contrôle d’ESPN) → « non contrôlé », entrée présente ou purgée', () => {
  const e = entree(6101, { home: cote('fotmob-71', 'Dom co'), away: cote('fotmob-72', 'Ext co'), verdict: 'corrige', ecrit: { resultatsLe: '2026-12-02T01:00:00Z', resultId: RES_ID('co') } });
  const bets = [pari('pco', reglee('Dom co', 'Ext co', { settledResultId: RES_ID('co') }))];
  const attendu = { pco: { 0: { etat: 'corrige', texte: E1.corrige } } };
  assert.deepEqual(controlePourLaLecture({ bets, retenus: fichier(e) }).controles, attendu);
  // Entrée purgée : la colonne controle de la rangée dit « corrige ».
  assert.deepEqual(controlePourLaLecture({ bets, retenus: fichier(), rangeeDeLaSelection: () => ({ source_ref: '365:6101', controle: 'corrige' }) }).controles, attendu);
});

test('reprise 1, point 7 : le badge « en attente de contrôle » (marquesDuControle365) — lien des paris par identifiants, jamais par le nom', () => {
  const clubs = annuaire([[CH, 'Port', 'fotmob-11'], [CH, 'Portsmouth', 'fotmob-10'], [CH, 'Hull', 'fotmob-21'], [LP, 'Porto', 'fotmob-12'], [LP, 'Benfica', 'fotmob-22']]);
  const enAttente = entree(7001, { home: cote('fotmob-11', 'Port'), away: cote('fotmob-21', 'Hull'), verdict: 'en-attente', motif: 'attente-espn' });
  const controlee = entree(7002, { league: LP, home: cote('fotmob-12', 'Porto'), away: cote('fotmob-22', 'Benfica'), verdict: 'espn' });
  // Le même jour, dans le même championnat : Portsmouth – Hull, contrôlé par ESPN (aucun badge).
  const voisine = entree(7004, { home: cote('fotmob-10', 'Portsmouth'), away: cote('fotmob-21', 'Hull'), verdict: 'espn' });
  const retenus = fichier(enAttente, controlee, voisine);
  const match = (home, away, league = CH, commenceTime = COUP) => ({ matchId: `${home}-${away}-${league}-${commenceTime}`, home, away, league, commenceTime });
  const matches = [match('Portsmouth', 'Hull'), match('Port', 'Hull'), match('Porto', 'Benfica', LP), match('Port', 'Hull', LP), match('Port', 'Hull', CH, '2026-12-05T20:00:00Z')];
  const marques = marquesDuControle365(matches, { retenus, liens: liensSur([], retenus, clubs) });
  assert.deepEqual(marques.map(([i]) => i), [1], 'seul Port – Hull, même championnat, à ± 1 jour (Portsmouth n’est pas Port, et son entrée est contrôlée)');
  assert.deepEqual(marques[0][1], { ...matches[1], controle365: 'en-attente' });
  assert.equal(matches[1].controle365, undefined, 'la liste reçue n’est pas modifiée');
  // Les verdicts du badge (E.4) : en-attente, divergent, refuse ; rien pour les autres.
  for (const [verdict, attendu] of [['divergent', [0]], ['refuse', [0]], ['espn', []], ['non-controle', []], ['corrige', []], ['a-lire', []], ['ecarte', []]]) {
    const r = fichier({ ...enAttente, verdict });
    assert.deepEqual(marquesDuControle365([match('Port', 'Hull')], { retenus: r, liens: liensSur([], r, clubs) }).map(([i]) => i), attendu, verdict);
  }
  // Deux entrées possibles pour le même match : pas de badge.
  const double = fichier(enAttente, { ...enAttente, gameId: 7003 });
  assert.deepEqual(marquesDuControle365([match('Port', 'Hull')], { retenus: double, liens: liensSur([], double, clubs) }), []);
  // Fichier absent ou illisible : rien.
  for (const r of [null, undefined, () => { throw new Error('illisible'); }]) assert.deepEqual(marquesDuControle365(matches, { retenus: r, liens: liensSur([], retenus, clubs) }), []);
  // Avec les lecteurs du serveur (modules factices) : sans entrée en attente, le fichier seul ; avec, la base une fois.
  const journal = [];
  const lecteurs = (contenu) => lecteursDuControle365({
    bets: [], openDb: () => (journal.push('openDb'), {}), clubDuMagasin: (nom, league) => (journal.push(['club', nom]), clubs(nom, league)),
    readJsonFile: () => (journal.push('readJsonFile'), contenu), cheminRetenus: 'X:/faux/resultats-365.json', creerLiensParis365, debut365: '2026-11-30'
  });
  assert.deepEqual(marquesDuControle365(matches, lecteurs(fichier(controlee))), []);
  assert.deepEqual(journal, ['readJsonFile'], 'sans entrée en attente : ni clubs ni base');
  journal.length = 0;
  assert.deepEqual(marquesDuControle365(matches, lecteurs(retenus)).map(([i]) => i), [1]);
  assert.equal(journal.filter((x) => x === 'openDb').length, 1, 'la base ouverte une fois');
  assert.deepEqual(journal.filter((x) => Array.isArray(x)).map((x) => x[1]).sort(), ['Hull', 'Port', 'Portsmouth'], 'les seuls clubs des rencontres proches');
});

test('reprise 1, point 7 : matches.controller.js — deux blocs marqués dans listMatches ; sans eux, le fichier d’avant à l’octet', () => {
  const texte = fs.readFileSync(path.join(CODE, 'server', 'src', 'api', 'controllers', 'matches.controller.js'), 'utf8');
  const { texte: sans, blocs, faute } = blocsRetires365(texte);
  assert.equal(faute, undefined);
  assert.equal(blocs, 2);
  assert.equal(sha1(sans), 'a245766cc4400d958569684612cdb57c619ba241', 'matches.controller.js d’avant le lot');
  const debut = texte.indexOf('export function listMatches(');
  const corps = texte.slice(debut, texte.indexOf('\n}\n', debut));
  const ici = corps.indexOf('for (const [i, marquee] of marquesDuControle365(matches, { retenus, liens })) matches[i] = marquee;');
  assert.ok(ici > corps.indexOf('.map(sansBase)') && ici < corps.indexOf('res.json('), 'après la liste, avant la réponse');
  assert.match(corps, /bets: \[\], openDb, clubDuMagasin, readJsonFile, cheminRetenus: CHEMINS_365\.resultats365, creerLiensParis365, debut365: DEBUT_365/);
});

test('reprise 1, point 7 : l’écran — versCarte passe controle365 ; MatchCard montre la puce « en attente de contrôle » (cm-chip is-warning)', optionsDuRendu, async () => {
  // MatchesTable.vue : une ligne dans versCarte, en bloc marqué ; sans lui, le fichier d'avant à l'octet.
  const table = fs.readFileSync(path.join(CODE, 'ui', 'src', 'components', 'matches', 'MatchesTable.vue'), 'utf8');
  const t1 = blocsRetires365(table);
  assert.equal(t1.faute, undefined);
  assert.equal(t1.blocs, 1);
  assert.equal(sha1(t1.texte), '738889a2211f8c4dfea3749f86315803a156244d', 'MatchesTable.vue d’avant le lot');
  assert.ok(table.slice(table.indexOf('function versCarte(match) {'), table.indexOf('function formatDayHeader')).includes('    controle365: match.controle365 ?? null,\n'));
  // MatchCard.vue : un bloc marqué dans le gabarit (commentaires HTML) ; sans lui, le fichier de DÉPART à l'octet.
  const chemin = 'ui/src/components/matches/MatchCard.vue';
  const vue = fs.readFileSync(path.join(CODE, ...chemin.split('/')), 'utf8');
  const t2 = blocsRetires365(vue.replace(/^(\s*)<!-- (\[365, séance 1 : ajout pur, (?:début|fin)\]) -->$/gm, '$1// $2'));
  assert.equal(t2.faute, undefined);
  assert.equal(t2.blocs, 1);
  assert.equal(sha1(t2.texte), lireSha1Depart365(fs.readFileSync(path.join(CODE, 'sha1-depart-365.txt'), 'utf8')).get(chemin), 'MatchCard.vue de départ');
  // Le rendu côté serveur (vite, sans navigateur ; tout appel réseau refusé).
  const r = await ouvrirLeRendu({ cibles: /^$/, heure: '2026-12-02T12:00:00.000Z' });
  try {
    const Carte = (await r.charger('/src/components/matches/MatchCard.vue')).default;
    const carte = { matchId: 'm-1', commenceTime: COUP, date: JOUR, league: CH, round: null, homeName: 'Port', awayName: 'Hull', homeId: 'fotmob-11', awayId: 'fotmob-21', homeGoals: null, awayGoals: null, status: 'finished', hasOdds: false, postponedFrom: null };
    const reponses = [[/\/api\/simulation\/enjeux/, { code: 200, corps: { affichage: null, enjeux: [] } }]];
    const net = (h) => h.replace(/ data-v-[a-z0-9]+(?==|\s|>)/g, '');
    const avec = net((await r.rendre(Carte, { match: { ...carte, controle365: 'en-attente' } }, reponses)).html);
    assert.match(avec, /<span class="cm-chip is-warning" data-controle365(?:="")?>en attente de contrôle<\/span>/);
    for (const sans of [null, undefined, 'espn']) {
      const html = (await r.rendre(Carte, { match: { ...carte, controle365: sans } }, reponses)).html;
      assert.doesNotMatch(html, /data-controle365|en attente de contrôle/, `controle365 = ${sans}`);
    }
  } finally {
    await r.fermer();
  }
});

// --- Lot E2a-b (I6, I7) : les statistiques de Mes paris cas par cas, à la lettre ; le texte ESPN ; la marque lue -------------
const S365 = '365:4900001';
const rangeeStats = (stats365, extra = {}) => ({ source_ref: S365, controle: 'espn', league: 'Serie A', stats365, rev: null, ...extra });
const marqueStats = (etat, essais) => ({ etat, motif: etat === 'vide' ? 'sans-statistiques' : etat === 'refus' ? 'un-seul-camp' : null, essais, le: '2026-12-06T12:00:00.000Z', gameId: 4900001, revision: REVISION_365 });
const CORNERS = { market: 'Total corners' };
const TIRS = { market: 'Tirs par équipe' };
const TIRS_CADRES = { market: 'Tirs cadrés par équipe' };
const GELE_NON_RELEVEES = E5.find(([c]) => c === 'statistiques-non-relevees')[1];
const GELE_PROLONGATION = E5.find(([c]) => c === 'prolongation-statistiques')[1];

test('E2a-1. Statistiques cas par cas (I7) : les 7 cas × 2 codes, textes à la lettre ; « definitive » à 2 essais, pas à 1', () => {
  assert.deepEqual([...CAS_STATISTIQUES_365], ['pas-encore-lu', 'reponse-vide', 'reponse-refusee', 'colonne-en-attente', 'colonne-exclue', 'colonne-absente', 'releve']);
  const nonRelevees = (leg, rangee) => texteStatistiques365('statistiques-non-relevees', GELE_NON_RELEVEES, leg, rangee);
  const prolongation = (leg, rangee) => texteStatistiques365('prolongation-statistiques', GELE_PROLONGATION, leg, rangee);
  const avecParenthese = (p) => `En attente : match allé en prolongation ou aux tirs au but. L'appli ne règle pas toute seule les corners et les tirs de ces matchs ${p}. Réglez ce pari à la main.`;
  // [nom, sélection, rangée, cas, definitive, texte « statistiques-non-relevees », parenthèse « prolongation-statistiques »]
  const cas = [
    ['pas encore lu', CORNERS, rangeeStats(null), 'pas-encore-lu', false,
      "En attente : l'appli n'a pas encore relevé les statistiques de ce match sur 365Scores. Ce pari se réglera tout seul quand elles arriveront.",
      "(365Scores ne les donne pas minute par minute, et l'appli ne les a pas encore relevés pour ce match)"],
    ['vide, 1 essai', CORNERS, rangeeStats(marqueStats('vide', 1)), 'reponse-vide', false,
      "En attente : 365Scores n'a pas encore publié les statistiques de ce match ; l'appli les redemande une fois le lendemain. Sinon, réglez ce pari à la main.",
      "(365Scores n'a pas publié les statistiques de ce match)"],
    ['vide, 2 essais', CORNERS, rangeeStats(marqueStats('vide', 2)), 'reponse-vide', true,
      'En attente : 365Scores ne publie pas les statistiques de ce match. Réglez ce pari à la main.',
      "(365Scores n'a pas publié les statistiques de ce match)"],
    ['refus, 1 essai', CORNERS, rangeeStats(marqueStats('refus', 1)), 'reponse-refusee', false,
      "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores ; elle les redemande une fois le lendemain. Sinon, réglez ce pari à la main.",
      "(l'appli n'a pas pu lire les statistiques de ce match sur 365Scores)"],
    ['refus, 2 essais', CORNERS, rangeeStats(marqueStats('refus', 2)), 'reponse-refusee', true,
      "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores. Réglez ce pari à la main.",
      "(l'appli n'a pas pu lire les statistiques de ce match sur 365Scores)"],
    ['tirs relevés (lot E2a-Q7)', TIRS, rangeeStats(marqueStats('ecrit', 1)), 'releve', false,
      "En attente : 365Scores n'a pas relevé les tirs de ce match. Réglez ce pari à la main.",
      '(365Scores ne les donne pas minute par minute : ses chiffres comptent la prolongation)'],
    ['relevé', CORNERS, rangeeStats(marqueStats('ecrit', 1)), 'releve', false,
      "En attente : 365Scores n'a pas relevé les corners de ce match. Réglez ce pari à la main.",
      '(365Scores ne les donne pas minute par minute : ses chiffres comptent la prolongation)']
  ];
  for (const [nom, leg, rangee, k, definitive, texte, parenthese] of cas) {
    const c = casStatistiques365(leg, rangee);
    assert.deepEqual([c?.cas, c?.definitive], [k, definitive], nom);
    assert.equal(nonRelevees(leg, rangee), texte, nom);
    assert.equal(prolongation(leg, rangee), avecParenthese(parenthese), nom);
  }
  // « colonne-exclue » (aucune exclusion en révision 1 : EXCLUSIONS_365 vide) et « colonne-absente » : les textes seuls.
  const k = { mots: 'les corners', definitive: false };
  assert.equal(TEXTES_STATISTIQUES_365['colonne-exclue'](k), "En attente : l'appli ne relève pas les corners de 365Scores dans cette compétition. Réglez ce pari à la main.");
  assert.equal(PARENTHESES_STATISTIQUES_365['colonne-exclue'](k), "(l'appli ne relève pas les corners de 365Scores dans cette compétition)");
  assert.equal(TEXTES_STATISTIQUES_365['colonne-absente'](k), "En attente : 365Scores n'a pas relevé les corners de ce match. Réglez ce pari à la main.");
  assert.equal(PARENTHESES_STATISTIQUES_365['colonne-absente'](k), "(365Scores n'a pas relevé les corners de ce match)");
  // Hors des deux codes, ou sans la parenthèse gelée : rien (le texte d'avant).
  assert.equal(texteStatistiques365('pas-de-regle', 'x', CORNERS, rangeeStats(null)), null);
  assert.equal(texteStatistiques365('prolongation-statistiques', 'sans la parenthèse', CORNERS, rangeeStats(null)), null);
});

test('E2a-2. Texte ESPN (I7) : un marché de statistiques réglé d’office sur une rangée « espn » porte « non contrôlés par ESPN » ; un marché de buts : rien ; « non-controle » : le texte d’avant', () => {
  assert.equal(TEXTE_STATS_ESPN_365, 'Réglé sur les chiffres relevés par 365Scores, non contrôlés par ESPN.');
  const cas = [
    ['co', 'espn', 'Total corners', { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 }],
    ['ti', 'espn', 'Tirs cadrés par équipe', { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 }],
    ['bu', 'espn', '1X2', null],
    ['nc', 'non-controle', 'Total corners', { etat: 'non-controle', texte: E1.nonControle }]
  ];
  const entrees = [];
  const bets = [];
  cas.forEach(([k, verdict, market], i) => {
    const resultId = `web-${JOUR}-dom-${k}-ext-${k}`;
    entrees.push(entree(6000 + i, { home: cote(`fotmob-${20 + i}`, `Dom ${k}`), away: cote(`fotmob-${60 + i}`, `Ext ${k}`), verdict, ecrit: { resultatsLe: '2026-12-02T01:00:00Z', resultId } }));
    bets.push(pari(`s-${k}`, reglee(`Dom ${k}`, `Ext ${k}`, { settledResultId: resultId, market })));
  });
  const { controles } = controlePourLaLecture({ bets, retenus: fichier(...entrees) });
  for (const [k, , , attendu] of cas) assert.deepEqual(controles[`s-${k}`]?.[0] ?? null, attendu, `cas ${k}`);
});

test('E2a-3. La marque lue (I7) : absente → null ; objet → tel quel ; texte JSON d’un objet → l’objet ; texte cassé, tableau ou texte simple → « illisible » (le texte d’avant)', () => {
  const m = marqueStats('vide', 1);
  assert.equal(marqueStats365Lue(null), null);
  assert.equal(marqueStats365Lue(undefined), null);
  assert.equal(marqueStats365Lue(m), m);
  assert.deepEqual(marqueStats365Lue(JSON.stringify(m)), m);
  assert.equal(marqueStats365Lue('{"etat":'), 'illisible');
  assert.equal(marqueStats365Lue('[1,2]'), 'illisible');
  assert.equal(marqueStats365Lue('"ecrit"'), 'illisible');
  assert.equal(casStatistiques365(CORNERS, rangeeStats('illisible')), null, 'marque illisible : le texte d’avant');
  assert.equal(casStatistiques365(CORNERS, { source_ref: S365, controle: 'espn', league: 'Serie A' }), null, 'rangée sans la clé stats365 : le texte d’avant');
});

test('E2a-4. La promesse « se réglera tout seul » (I6, les vrais paris de Pierre) : tirs (lot E2a-Q7 : permis en révision 1) → comme les corners ; rangée qu’E2a ne lit jamais (divergent, meta.rev) → le texte d’avant ; la promesse seulement pour colonne permise + rangée lue + aucune marque', () => {
  const cas = [
    ['tirs sans marque', TIRS_CADRES, rangeeStats(null), 'pas-encore-lu'],
    ['tirs, rangée divergente', TIRS, rangeeStats(null, { controle: 'divergent' }), null],
    ['tirs, marque vide à 1 essai', TIRS, rangeeStats(marqueStats('vide', 1)), 'reponse-vide'],
    ['tirs, rangée touchée par FotMob', TIRS_CADRES, rangeeStats(null, { rev: 6 }), null],
    ['corners, divergente', CORNERS, rangeeStats(null, { controle: 'divergent' }), null],
    ['corners, en attente de contrôle', CORNERS, rangeeStats(null, { controle: 'en-attente' }), null],
    ['corners, contrôle absent', CORNERS, rangeeStats(null, { controle: null }), null],
    ['corners, meta.rev', CORNERS, rangeeStats(null, { rev: 6 }), null],
    ['corners, meta.rev et marque vide', CORNERS, rangeeStats(marqueStats('vide', 1), { rev: 6 }), null],
    ['corners, espn', CORNERS, rangeeStats(null), 'pas-encore-lu'],
    ['corners, non-controle', CORNERS, rangeeStats(null, { controle: 'non-controle' }), 'pas-encore-lu'],
    ['corners, corrige', CORNERS, rangeeStats(null, { controle: 'corrige' }), 'pas-encore-lu'],
    ['marché de buts, sans marque', { market: '1X2' }, rangeeStats(null), null]
  ];
  for (const [nom, leg, rangee, attendu] of cas) assert.equal(casStatistiques365(leg, rangee)?.cas ?? null, attendu, nom);
  // Par le chemin de Mes paris : une sélection « Tirs cadrés par équipe » en attente sur une rangée pas encore lue (lot E2a-Q7 :
  // la promesse, vraie maintenant que les tirs sont relevés).
  const vus = [];
  const tirs = controlePourLaLecture({
    bets: [pari('t', jambe('Dom t', 'Ext t', { market: 'Tirs cadrés par équipe' }))],
    reglements: { t: { 0: { etat: 'en-attente', code: 'statistiques-non-relevees', texte: GELE_NON_RELEVEES } } },
    retenus: fichier(),
    rangeeDeLaSelection: (leg, jour) => (vus.push(jour), rangeeStats(null, { league: CH }))
  });
  assert.equal(tirs.reglements.t[0].texte, "En attente : l'appli n'a pas encore relevé les statistiques de ce match sur 365Scores. Ce pari se réglera tout seul quand elles arriveront.");
  assert.deepEqual(vus, [JOUR]);
  // Une rangée divergente : jamais la promesse, le texte d'avant (récrit pour 365Scores).
  const divergente = controlePourLaLecture({
    bets: [pari('c', jambe('Dom c', 'Ext c', { market: 'Total corners' }))],
    reglements: { c: { 0: { etat: 'en-attente', code: 'statistiques-non-relevees', texte: GELE_NON_RELEVEES } } },
    retenus: fichier(),
    rangeeDeLaSelection: () => rangeeStats(null, { league: CH, controle: 'divergent' })
  });
  assert.equal(divergente.reglements.c[0].texte, E5.find(([c]) => c === 'statistiques-non-relevees')[2]);
});

// --- Lot E2a-Q7 (07/12, décision de Pierre, Q7) : les paris de tirs sur une rangée 365Scores -------------------------------
const MARCHES_TIRS = ['Qui fait le plus de tirs', 'Qui fait le plus de tirs cadrés', 'Total tirs cadrés', 'Tirs par équipe', 'Tirs cadrés par équipe'];
const COLONNE_DES_TIRS = { 'Qui fait le plus de tirs': 'total_shots', 'Qui fait le plus de tirs cadrés': 'shots_on_goal', 'Total tirs cadrés': 'shots_on_goal', 'Tirs par équipe': 'total_shots', 'Tirs cadrés par équipe': 'shots_on_goal' };
const MOTS_DES_TIRS = { total_shots: 'les tirs', shots_on_goal: 'les tirs cadrés' };
/** La promesse de la question 7 : « 365Scores, non contrôlé par ESPN » (accordé à « chiffres » dans TEXTE_STATS_ESPN_365). */
const PROMESSE_Q7 = /365Scores, non contrôlés? par ESPN/;

test('E2a-Q7-1. Un pari de tirs réglé d’office sur une rangée 365Scores porte « 365Scores, non contrôlé par ESPN » : espn et corrige → le texte des chiffres, non-controle → le texte d’avant ; un marché de buts sur « corrige » garde « Score corrigé par vous »', () => {
  const cas = [];
  MARCHES_TIRS.forEach((market, j) => {
    cas.push([`e${j}`, 'espn', market, { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 }]);
    cas.push([`c${j}`, 'corrige', market, { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 }]);
    cas.push([`n${j}`, 'non-controle', market, { etat: 'non-controle', texte: E1.nonControle }]);
  });
  cas.push(['cco', 'corrige', 'Total corners', { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 }]);
  cas.push(['cbu', 'corrige', '1X2', { etat: 'corrige', texte: E1.corrige }]);
  cas.push(['ebu', 'espn', '1X2', null]);
  const entrees = [];
  const bets = [];
  cas.forEach(([k, verdict, market], i) => {
    const resultId = RES_ID(`q${k}`);
    entrees.push(entree(7000 + i, { home: cote(`fotmob-${300 + i}`, `Dom q${k}`), away: cote(`fotmob-${400 + i}`, `Ext q${k}`), verdict, ecrit: { resultatsLe: '2026-12-02T01:00:00Z', resultId } }));
    bets.push(pari(`q-${k}`, reglee(`Dom q${k}`, `Ext q${k}`, { settledResultId: resultId, market })));
  });
  const { controles } = controlePourLaLecture({ bets, retenus: fichier(...entrees) });
  for (const [k, verdict, market, attendu] of cas) {
    const vu = controles[`q-${k}`]?.[0] ?? null;
    assert.deepEqual(vu, attendu, `cas ${k} (${verdict}, ${market})`);
    if (MARCHES_TIRS.includes(market)) assert.match(vu.texte, PROMESSE_Q7, `cas ${k} : la promesse de la question 7`);
  }
  // Entrée purgée : la colonne controle de la rangée dit « corrige » — le même texte des chiffres.
  const purgee = controlePourLaLecture({
    bets: [pari('qp', reglee('Dom qp', 'Ext qp', { settledResultId: RES_ID('qp'), market: 'Tirs par équipe' }))],
    retenus: fichier(),
    rangeeDeLaSelection: () => ({ source_ref: '365:7999', controle: 'corrige' })
  });
  assert.deepEqual(purgee.controles, { qp: { 0: { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 } } });
});

test('E2a-Q7-2. Un pari de tirs en attente : la promesse « se réglera tout seul » seulement sur une rangée lue sans marque ; marque « ecrit » (tirs NULL ou 0-0 au magasin) → « 365Scores n’a pas relevé … » ; vide / refus → leur texte ; rangée qu’E2a ne lit jamais → le texte d’avant, jamais la promesse', () => {
  const PROMESSE = "En attente : l'appli n'a pas encore relevé les statistiques de ce match sur 365Scores. Ce pari se réglera tout seul quand elles arriveront.";
  for (const market of MARCHES_TIRS) {
    const leg = { market };
    const colonne = COLONNE_DES_TIRS[market];
    const mots = MOTS_DES_TIRS[colonne];
    const nonRelevees = (rangee) => texteStatistiques365('statistiques-non-relevees', GELE_NON_RELEVEES, leg, rangee);
    for (const controle of ['espn', 'non-controle', 'corrige']) {
      assert.equal(casStatistiques365(leg, rangeeStats(null, { controle }))?.cas, 'pas-encore-lu', `${market}, ${controle}, sans marque`);
      assert.equal(nonRelevees(rangeeStats(null, { controle })), PROMESSE, `${market}, ${controle}`);
    }
    const ecrite = rangeeStats(marqueStats('ecrit', 1));
    assert.deepEqual([casStatistiques365(leg, ecrite)?.cas, casStatistiques365(leg, ecrite)?.colonne], ['releve', colonne], market);
    assert.equal(nonRelevees(ecrite), `En attente : 365Scores n'a pas relevé ${mots} de ce match. Réglez ce pari à la main.`, market);
    assert.equal(nonRelevees(rangeeStats(marqueStats('vide', 1))), "En attente : 365Scores n'a pas encore publié les statistiques de ce match ; l'appli les redemande une fois le lendemain. Sinon, réglez ce pari à la main.");
    assert.equal(nonRelevees(rangeeStats(marqueStats('refus', 2))), "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores. Réglez ce pari à la main.");
    for (const rangee of [rangeeStats(null, { controle: 'divergent' }), rangeeStats(null, { controle: 'en-attente' }), rangeeStats(null, { rev: 6 }), rangeeStats(marqueStats('ecrit', 1), { rev: 6 })]) {
      assert.equal(casStatistiques365(leg, rangee), null, `${market} : rangée qu’E2a ne lit jamais`);
      assert.equal(nonRelevees(rangee), null, `${market} : le texte d’avant`);
    }
    for (const [k, f] of Object.entries(TEXTES_STATISTIQUES_365)) if (k !== 'pas-encore-lu') assert.doesNotMatch(f({ mots, definitive: false }), /tout seul/, `${k} : aucune promesse`);
  }
  // Par le chemin de Mes paris : « Tirs par équipe » en attente sur une rangée marquée « ecrit » (tirs NULL au magasin).
  const ecrite = controlePourLaLecture({
    bets: [pari('qt', jambe('Dom qt', 'Ext qt', { market: 'Tirs par équipe' }))],
    reglements: { qt: { 0: { etat: 'en-attente', code: 'statistiques-non-relevees', texte: GELE_NON_RELEVEES } } },
    retenus: fichier(),
    rangeeDeLaSelection: () => rangeeStats(marqueStats('ecrit', 1), { league: CH })
  });
  assert.equal(ecrite.reglements.qt[0].texte, "En attente : 365Scores n'a pas relevé les tirs de ce match. Réglez ce pari à la main.");
  // Une rangée divergente : le texte d'avant (récrit pour 365Scores), « Réglez ce pari à la main », jamais la promesse.
  const divergente = controlePourLaLecture({
    bets: [pari('qd', jambe('Dom qd', 'Ext qd', { market: 'Tirs cadrés par équipe' }))],
    reglements: { qd: { 0: { etat: 'en-attente', code: 'statistiques-non-relevees', texte: GELE_NON_RELEVEES } } },
    retenus: fichier(),
    rangeeDeLaSelection: () => rangeeStats(null, { league: CH, controle: 'divergent' })
  });
  assert.equal(divergente.reglements.qd[0].texte, E5.find(([c]) => c === 'statistiques-non-relevees')[2]);
  assert.doesNotMatch(divergente.reglements.qd[0].texte, /tout seul/);
});

test('E2a-Q7-3. Colonne de tirs exclue d’une compétition, ou pas encore permise (table et exclusions fabriquées, passées en paramètre) : le texte d’attente juste tout de suite, quelle que soit la marque ou la rangée — jamais « se réglera tout seul »', () => {
  const exclusions = { 1: { total_shots: ['Serie A'], shots_on_goal: ['Serie A'] } };
  const sansTirs = COLONNES_365.map((l) => (l.famille === 'tirs' ? { ...l, revision: null } : l));
  const nonRelevees = (leg, rangee, o) => texteStatistiques365('statistiques-non-relevees', GELE_NON_RELEVEES, leg, rangee, o);
  const prolongation = (leg, rangee, o) => texteStatistiques365('prolongation-statistiques', GELE_PROLONGATION, leg, rangee, o);
  for (const [leg, mots] of [[TIRS, 'les tirs'], [TIRS_CADRES, 'les tirs cadrés']]) {
    for (const rangee of [rangeeStats(null), rangeeStats(marqueStats('ecrit', 1)), rangeeStats(marqueStats('vide', 1)), rangeeStats(null, { controle: 'divergent' })]) {
      const nom = `${leg.market}, marque ${rangee.stats365?.etat ?? 'aucune'}, ${rangee.controle}`;
      assert.equal(casStatistiques365(leg, rangee, { exclusions })?.cas, 'colonne-exclue', `${nom} : exclue`);
      assert.equal(nonRelevees(leg, rangee, { exclusions }), `En attente : l'appli ne relève pas ${mots} de 365Scores dans cette compétition. Réglez ce pari à la main.`, nom);
      assert.ok(prolongation(leg, rangee, { exclusions }).includes(`(l'appli ne relève pas ${mots} de 365Scores dans cette compétition)`), nom);
      assert.equal(casStatistiques365(leg, rangee, { colonnes: sansTirs })?.cas, 'colonne-en-attente', `${nom} : pas encore permise`);
      assert.equal(nonRelevees(leg, rangee, { colonnes: sansTirs }), `En attente : l'appli ne relève pas encore ${mots} sur 365Scores (en attente de votre accord). Réglez ce pari à la main.`, nom);
    }
    assert.equal(casStatistiques365(leg, rangeeStats(null, { league: 'Ligue 1' }), { exclusions })?.cas, 'pas-encore-lu', `${leg.market} : une autre compétition n’est pas exclue`);
  }
  // Sans paramètre : la vraie table et EXCLUSIONS_365 (aucune exclusion en révision 1) — les tirs se relèvent.
  assert.equal(casStatistiques365(TIRS, rangeeStats(null))?.cas, 'pas-encore-lu');
  assert.equal(casStatistiques365(TIRS_CADRES, rangeeStats(marqueStats('ecrit', 1)))?.cas, 'releve');
});

// --- Lot Q6-b (13/12/2026, relecture du lot Q6, constat S, C7) : les jumeaux du règlement sous une marque de révision 1 -----
// Écrits par l'agent du lot Q6-b SANS être lancés (la consigne : l'orchestrateur lance ce fichier) ; mutants nommés dans
// essais-tmp/q6b/mutants-q6b-reglements.json. Les marques fabriquées portent leur révision EN CLAIR (1 ou 2), jamais
// REVISION_365 : l'essai garde la règle de la révision 2.
const marqueDeRevision = (etat, essais, revision) => ({ ...marqueStats(etat, essais), revision });
const SINON_VIDE_ANCIENNE = "En attente : 365Scores n'a pas encore publié les statistiques de ce match ; l'appli les redemande encore, deux fois au plus (lors d'une prochaine actualisation, puis le lendemain). Sinon, réglez ce pari à la main.";
const SINON_REFUS_ANCIENNE = "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores ; elle les redemande encore, deux fois au plus (lors d'une prochaine actualisation, puis le lendemain). Sinon, réglez ce pari à la main.";

test('QB7. Lot Q6-b (C7, constat S) : sous la révision 2, une marque de révision 1 — « ecrit » de révision 1 + un pari « Total corners » : les corners sont relevés, comme sous la révision 2 (réglé d’office : « Réglé sur les chiffres relevés par 365Scores… » ; en attente : « 365Scores n’a pas relevé les corners… », jamais la promesse « se réglera tout seul ») ; « vide » de révision 1 à 2 essais : pas définitive, le texte « Sinon … » des deux essais à venir ; jumeau : la même « vide » de révision 2 est définitive', () => {
  assert.equal(REVISION_365, 2, 'essai écrit pour la révision 2');
  const RELEVES = "En attente : 365Scores n'a pas relevé les corners de ce match. Réglez ce pari à la main.";
  const nonRelevees = (rangee) => texteStatistiques365('statistiques-non-relevees', GELE_NON_RELEVEES, CORNERS, rangee);
  // (a) « ecrit » de révision 1 : les corners (permis en révision 1) sont dans la base — « releve », comme une « ecrit » de révision 2.
  for (const revision of [1, 2]) {
    const rangee = rangeeStats(marqueDeRevision('ecrit', 1, revision));
    const k = casStatistiques365(CORNERS, rangee);
    assert.deepEqual([k?.cas, k?.colonne, k?.definitive], ['releve', 'corner_kicks', false], `ecrit de révision ${revision}`);
    assert.equal(nonRelevees(rangee), RELEVES, `ecrit de révision ${revision}`);
    assert.doesNotMatch(nonRelevees(rangee), /tout seul/, `ecrit de révision ${revision} : jamais la promesse`);
  }
  // Par le chemin de Mes paris : une sélection « Total corners » en attente sur la rangée « ecrit » de révision 1.
  const enAttente = controlePourLaLecture({
    bets: [pari('qb7a', jambe('Dom qb7a', 'Ext qb7a', { market: 'Total corners' }))],
    reglements: { qb7a: { 0: { etat: 'en-attente', code: 'statistiques-non-relevees', texte: GELE_NON_RELEVEES } } },
    retenus: fichier(),
    rangeeDeLaSelection: () => rangeeStats(marqueDeRevision('ecrit', 1, 1), { league: CH })
  });
  assert.equal(enAttente.reglements.qb7a[0].texte, RELEVES);
  // (b) Réglée d'office sur ces chiffres (entrée purgée, la rangée « espn » de révision 1 retrouvée) : le texte des chiffres.
  const reglees = controlePourLaLecture({
    bets: [pari('qb7', reglee('Dom qb7', 'Ext qb7', { settledResultId: RES_ID('qb7'), market: 'Total corners' }))],
    retenus: fichier(),
    rangeeDeLaSelection: () => rangeeStats(marqueDeRevision('ecrit', 1, 1))
  });
  assert.deepEqual(reglees.controles, { qb7: { 0: { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 } } });
  // (c) « vide » / « refus » de révision 1 à 2 essais : redemandées sous la révision 2 (I2 (d)) — pas définitives, le texte « Sinon … ».
  for (const [etat, cas, texte] of [['vide', 'reponse-vide', SINON_VIDE_ANCIENNE], ['refus', 'reponse-refusee', SINON_REFUS_ANCIENNE]]) {
    const rangee = rangeeStats(marqueDeRevision(etat, 2, 1));
    const k = casStatistiques365(CORNERS, rangee);
    assert.deepEqual([k?.cas, k?.definitive, k?.ancienneRevision], [cas, false, true], `${etat} de révision 1, 2 essais`);
    assert.equal(nonRelevees(rangee), texte, `${etat} de révision 1, 2 essais`);
  }
  const vide1 = controlePourLaLecture({
    bets: [pari('qb7v', jambe('Dom qb7v', 'Ext qb7v', { market: 'Total corners' }))],
    reglements: { qb7v: { 0: { etat: 'en-attente', code: 'statistiques-non-relevees', texte: GELE_NON_RELEVEES } } },
    retenus: fichier(),
    rangeeDeLaSelection: () => rangeeStats(marqueDeRevision('vide', 2, 1), { league: CH })
  });
  assert.equal(vide1.reglements.qb7v[0].texte, SINON_VIDE_ANCIENNE);
  // Jumeau : la même « vide » à 2 essais, de révision 2 — plus jamais relue : définitive, « Réglez ce pari à la main. ».
  const vide2 = rangeeStats(marqueDeRevision('vide', 2, 2));
  assert.deepEqual([casStatistiques365(CORNERS, vide2)?.cas, casStatistiques365(CORNERS, vide2)?.definitive], ['reponse-vide', true]);
  assert.equal(nonRelevees(vide2), 'En attente : 365Scores ne publie pas les statistiques de ce match. Réglez ce pari à la main.');
});
