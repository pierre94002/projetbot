/**
 * statistiques365.js — LES STATISTIQUES D'ÉQUIPE 365SCORES, TRADUITES POUR LE MAGASIN (lot E2a du branchement sur
 * 365Scores ; conception E2a v2, § 2 et § 3 ; relecture : I1, I3, I4, m3, m5, m7, m8, m9 ; écrit le 07/12/2026).
 * -----------------------------------------------------------------------
 * Pur : aucun fichier, aucune base, aucun réseau ; un seul import, la fin d'un match (finsDeMatch.js, jamais recopiée).
 *
 *   traduireStatistiques365(reponse, { gameId, revision, finDeLaRangee })
 *     → { etat: 'ecrit' | 'vide' | 'refus' | 'attendre', motif, home: { colonne: nombre|null }, away: {…}, illisibles }
 *     Lot CQ-2 : « ecrit » rend aussi `manquantes` et `incoherents` ([{ camp, groupe, total, valeurs }] : les tirs d'un camp
 *     qui ne font pas leur total, laissés NULL, le total gardé) ; son motif vaut alors « tirs-impossibles », sinon null.
 *
 * `reponse` = la réponse de game/stats/?games=<gameId> (client365.js, `statistiques`, champ `donnees`).
 *  - LE CÔTÉ (I4) est pris dans la réponse elle-même : `games[0].id` = gameId, `isHomeAwayInverted` faux, chaque
 *    `statistics[].competitorId` = `games[0].homeCompetitor.id` ou `awayCompetitor.id`. Jamais resultats-365.json
 *    (purgé à 30 jours), jamais la table des clubs (un club du calendrier n'y est pas).
 *  - TOUT OU RIEN par match : les deux camps, sinon « un-seul-camp ».
 *  - LA FIN (m8, m9) : rien tant que `games[0].justEnded` (« attendre » : aucune marque, la rangée reste dans la
 *    liste) ; la fin de la réponse (finDeMatch365) doit être celle de `meta.reason` de la rangée, sinon « fin-differente ».
 *  - LA LECTURE est stricte (m5) : entier /^\d+$/, décimal /^\d+(\.\d+)?$/, pourcentage /^\d{1,3}%$/ de 0 à 100 (en
 *    points : « 52% » → 52, comme `unpercent` du magasin). Une valeur illisible devient NULL et est comptée ; une clé
 *    absente devient NULL, jamais 0 ; un « 0 » publié reste 0 (m7).
 *  - LA TABLE est figée par identifiant 365Scores ET libellé : un libellé renommé (ou un libellé connu sous un autre
 *    identifiant, ou deux fois le même identifiant pour un camp) donne « forme-inconnue ».
 *  - Jamais la boucle `stats[c.key]` d'upsertMatches (m5) : la traduction va de l'identifiant 365Scores à la colonne.
 * Lot E2a-b (07/12/2026, relecture du code E2a) :
 *  - I3 : « Just Ended » (statusText ou shortStatusText) → « attendre », comme `justEnded` ; une des 7 colonnes
 *    toujours publiées (COLONNES_TOUJOURS_365) absente ou illisible pour un camp → « attendre » tant que le match a
 *    moins de 24 h (`ageMs`, donné par l'étape), au-delà « ecrit » avec ce qui existe et la liste `manquantes`.
 *  - m1 : `games` doit compter UN match, sinon « camp-inconnu » ; le score de la réponse égal à celui de la rangée À
 *    L'ENVERS (et non nul) → « camp-inverse » (l'étape ne pose alors aucune marque). Un nul inversé reste indétectable.
 *  - I2 (d) : les essais se comptent par révision ; une marque « vide » / « refus » d'une révision plus ancienne revient.
 *  - I4 : le motif « liste-sans-statistiques » (m12) est retiré : `hasStats` n'est jamais faux dans les listes gardées.
 *
 * LES RÉVISIONS (I1) : une colonne ne s'écrit que si la révision la permet et si la compétition de la rangée (relue en
 * base par l'écrivain) n'est pas dans ses exclusions. Révision 1 = les 9 colonnes mesurées égales à FotMob, et (lot
 * E2a-Q7, décision de Pierre du 07/12, question 7) la famille des tirs entière : tirs, cadrés, hors cadre, contrés, dans
 * et hors de la surface — dans la révision 1 livrée, pas une révision 2, puisqu'aucune rangée n'a encore été écrite en
 * révision 1. Révision 2 (lot Q6, accord de Pierre du 13/12, question 6) : les attendus, famille entière — xG (76), xG
 * cadré (79), passes décisives attendues (78) ; xG et xG cadré exclus pour « Premier League - Russia » et « Primeira
 * Liga - Portugal » (mesure du 05/12 et du 13/12 : rapport à FotMob de 1,11 à 1,23 dans ces deux-là seulement).
 * Jamais : yellow_cards (id 1), errors_leading_to_goal (id 66), ni les définitions différentes (passes, duels, centres,
 * tacles…).
 * Lot Q6 (13/12/2026, synthèse de la relecture E2a, m4, m5, m8 ; décisions D1 à D6 de la consigne) :
 *  - m4 : la marque garde `ecritRevision` (la révision des derniers chiffres écrits) d'une marque à l'autre ; une relecture
 *    sans colonne neuve devient « vide » de la révision en cours (motif rien-de-neuf), relue une fois le lendemain, sans
 *    jamais perdre ce qui est déjà écrit (revisionEcrite365, estRelecture365).
 *  - m5 : les exclusions sont cumulatives (une colonne exclue sous une révision k l'est sous toute révision ≥ k).
 *  - m8 (b, c) : la date d'une marque est l'ISO exacte de toISOString (le SQL la compare en TEXTE) ; une valeur entière
 *    est un entier, 100 au plus ; la possession ne s'écrit que si les deux camps sont lus et que leur somme vaut 99 à 101.
 *  - D5 : relecturePermise365 dit si une compétition reçoit les relectures de la révision 2 (xG permis, jamais exclu).
 * Lot E2a-Q7 — PAS DE FAMILLE DES TIRS À MOITIÉ : pour un camp, aucun autre tir sans « Total Shots » (ANCRE_TIRS_365).
 * L'ancre absente ou illisible, les autres tirs publiés de ce camp restent NULL et `manquantes` le dit ({ camp,
 * colonne: 'total_shots' }) : avant 24 h la réponse attend (comme pour une colonne toujours publiée), après elle s'écrit
 * sans les tirs de ce camp (l'étape le compte « écrit sans tirs »). L'autre camp et les autres familles s'écrivent. Une
 * colonne de tirs non publiée (146 et 147 en Ekstraklasa, en League Two…) reste NULL sans rien couper. Jamais vu sur les
 * 990 camps de novembre : la garde est pour l'imprévu.
 * -----------------------------------------------------------------------
 */

import { finDeMatch365 } from './finsDeMatch.js';

/** La révision en cours de la table : la seule permise (lot E2a-Q7 : les tirs en révision 1 ; lot Q6, D1 : les attendus en révision 2). */
export const REVISION_365 = 2;

const ligne = (colonne, id, libelle, lecture, famille, revision) => Object.freeze({ colonne, id, libelle, lecture, famille, revision });
/**
 * Une ligne par colonne de team_stats : colonne, identifiant et libellé 365Scores (relevés sur les 495 réponses de
 * novembre, 05/12), lecture, famille, et la PREMIÈRE révision qui la permet (null : famille en attente de Pierre).
 */
export const COLONNES_365 = Object.freeze([
  ligne('corner_kicks', 8, 'Corners', 'entier', 'corners', 1),
  ligne('offsides', 9, 'Offsides', 'entier', 'hors-jeu', 1),
  ligne('red_cards', 2, 'Red Cards', 'entier', 'cartons-rouges', 1),
  ligne('fouls', 12, 'Fouls', 'entier', 'fautes', 1),
  ligne('woodwork', 25, 'Hit Woodwork', 'entier', 'poteaux', 1),
  ligne('throw_ins', 15, 'Throw-Ins', 'entier', 'touches', 1),
  ligne('goalkeeper_saves', 23, 'Goalkeeper Saves', 'entier', 'arrets', 1),
  ligne('ball_possession', 10, 'Possession', 'pourcentage', 'possession', 1),
  ligne('free_kicks', 13, 'Free Kicks', 'entier', 'coups-francs', 1),
  // Q7 (lot E2a-Q7, décision de Pierre du 07/12) : la famille des tirs, entière, en révision 1 (pas de « tirs hors cadre »
  // sans « tirs » : ANCRE_TIRS_365). Identifiants, libellés et lecture revérifiés sur les 20 réponses enregistrées et les 495.
  ligne('total_shots', 3, 'Total Shots', 'entier', 'tirs', 1),
  ligne('shots_on_goal', 4, 'Shots On Target', 'entier', 'tirs', 1),
  ligne('shots_off_goal', 5, 'Shots Off Target', 'entier', 'tirs', 1),
  ligne('blocked_shots', 6, 'Shots Blocked', 'entier', 'tirs', 1),
  ligne('shots_insidebox', 146, 'Shots Inside The Box', 'entier', 'tirs', 1),
  ligne('shots_outsidebox', 147, 'Shots Outside The Box', 'entier', 'tirs', 1),
  // Lot Q6 (D1, D6 ; accord de Pierre du 13/12, question 6) : les attendus, famille entière, en révision 2 (xG et xG cadré
  // exclus de deux compétitions : EXCLUSIONS_365). Repasser une ligne à null la retire sans rien d'autre à changer (D6).
  ligne('expected_goals', 76, 'Expected Goals', 'decimal', 'attendus', 2),
  ligne('xgot', 79, 'Expected Goals On Target', 'decimal', 'attendus', 2),
  ligne('expected_assists', 78, 'Expected Assists', 'decimal', 'attendus', 2)
]);

/** Lot E2a-Q7 : la famille des tirs et son ancre — pour un camp, aucun autre tir ne s'écrit sans « Total Shots ». */
export const FAMILLE_TIRS_365 = 'tirs';
export const ANCRE_TIRS_365 = 'total_shots';

/** Lot Q6 (D2) : les deux compétitions où le xG et le xG cadré de 365Scores s'écartent de FotMob (clés exactes du magasin). */
export const LIGUES_SANS_XG_365 = Object.freeze(['Premier League - Russia', 'Primeira Liga - Portugal']);
/**
 * Les exclusions par compétition (I1), par révision : { [révision]: { [colonne]: [ligues du magasin] } }. Une colonne
 * exclue reste NULL pour une rangée de ces ligues, et l'écrivain la compte. Révision 1 : aucune. Révision 2 (lot Q6,
 * D2) : expected_goals et xgot pour la Russie et le Portugal ; expected_assists n'est pas exclu. Lot Q6 (m5) : CUMULATIVES
 * — une exclusion posée sous la révision k vaut pour toute révision ≥ k, sans recopie (colonnePermise365).
 */
export const EXCLUSIONS_365 = Object.freeze({
  1: Object.freeze({}),
  2: Object.freeze({ expected_goals: LIGUES_SANS_XG_365, xgot: LIGUES_SANS_XG_365 })
});
/** Lot Q6 (D5) : la colonne qui dit qu'une compétition a des attendus chez 365Scores (relectures de la révision 2). */
export const ANCRE_ATTENDUS_365 = 'expected_goals';

/** Les états d'une traduction, et ceux d'une marque (`attendre` n'en pose jamais). */
export const ETATS_STATISTIQUES_365 = Object.freeze(['ecrit', 'vide', 'refus', 'attendre']);
/**
 * Les motifs, figés. Ceux de la consigne : camp-inconnu, un-seul-camp, fin-differente, forme-inconnue, autre-match.
 * Ajoutés (justifiés) : juste-fini (attendre : `justEnded` ou « Just Ended ») ; sans-statistiques (vide : aucune
 * statistique dans la réponse, ou le « vide » du client) ; aucune-valeur (vide : aucune colonne permise publiée) ;
 * valeurs-illisibles (refus : des colonnes publiées, toutes illisibles) ; introuvable (refus : 404 de game/stats) ;
 * identifiant-illisible (refus : gameId refusé par le client sans requête). Lot E2a-b : colonnes-manquantes (attendre,
 * I3 : une colonne toujours publiée manque, match de moins de 24 h) ; camp-inverse (refus, m1 : score de la réponse
 * égal à celui de la rangée à l'envers). Retiré (I4) : liste-sans-statistiques. Lot Q6 (m4) : rien-de-neuf (vide, posé
 * par l'écrivain : une relecture dont la réponse n'a aucune valeur pour les colonnes neuves de la révision ; les chiffres
 * déjà écrits restent, `ecritRevision` le dit). Lot Q6-b (C3) : valeurs-exclues (vide, posé par l'écrivain : une rangée
 * jamais écrite dont toutes les valeurs de la réponse sont dans des colonnes exclues pour sa compétition, par exemple
 * xG et xGOT seuls en Russie ; elle suit le calendrier des « vide » au lieu d'être redemandée à chaque passe).
 * Lot CQ-2 (oui de Pierre le 01/01/2027) : tirs-impossibles (ecrit, le seul motif qu'une marque « ecrit » garde : 365Scores
 * a publié pour un camp des tirs qui ne font pas leur total ; ce détail reste NULL, le total est gardé, `incoherents` le dit).
 */
export const MOTIFS_STATISTIQUES_365 = Object.freeze([
  'camp-inconnu', 'un-seul-camp', 'fin-differente', 'forme-inconnue', 'autre-match',
  'juste-fini', 'sans-statistiques', 'aucune-valeur', 'valeurs-illisibles', 'introuvable', 'identifiant-illisible',
  'colonnes-manquantes', 'camp-inverse', 'rien-de-neuf', 'valeurs-exclues', 'tirs-impossibles'
]);
/** Une marque « vide » ou « refus » revient au plus une fois par révision, et pas avant 24 h (I3, I2 (d)). */
export const ESSAIS_MAX_STATS_365 = 2;
export const DELAI_REPRISE_STATS_365_MS = 86_400_000;
/**
 * I3 (lot E2a-b) : les 7 colonnes publiées dans les 495 réponses de novembre sur 495 (corners, hors-jeu, fautes,
 * touches, arrêts, possession, coups francs) : leur absence est anormale (réponse partielle, match tout juste fini).
 */
export const COLONNES_TOUJOURS_365 = Object.freeze(['corner_kicks', 'offsides', 'fouls', 'throw_ins', 'goalkeeper_saves', 'ball_possession', 'free_kicks']);
/** I3 : tant que le match a moins de 24 h (depuis son coup d'envoi), une réponse privée d'une de ces 7 colonnes attend. */
export const ATTENTE_COLONNES_365_MS = 86_400_000;

/** L'adresse rangée dans `sources` quand des chiffres sont écrits (sans paramètres, comme adresse365 de rangee365.js). */
export const adresseStatistiques365 = (gameId) => `https://webws.365scores.com/web/game/stats/?games=${gameId}`;

const estObjet = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const entierPositif = (x) => Number.isSafeInteger(Number(x)) && Number(x) > 0 && x !== null && x !== '' && typeof x !== 'boolean';

/**
 * La ligne de la table est-elle permise pour cette révision et cette ligue ? Lot Q6 (m5) : les exclusions sont
 * cumulatives — la colonne est refusée pour la ligue si elle est exclue sous UNE révision k ≤ `revision` (une exclusion
 * posée sous la clé 1 et non recopiée sous la clé 2 vaut toujours) ; jamais une exclusion d'une révision plus récente.
 */
export function colonnePermise365(l, { revision = REVISION_365, league = null, exclusions = EXCLUSIONS_365 } = {}) {
  if (!l || !Number.isInteger(l.revision) || !Number.isInteger(revision) || l.revision > revision) return false;
  if (league === null) return true;
  for (const [k, parColonne] of Object.entries(exclusions ?? {})) {
    if (!(Number(k) <= revision)) continue; // une clé illisible ou d'une révision plus récente : ignorée
    const exclues = parColonne?.[l.colonne];
    if (Array.isArray(exclues) && exclues.includes(league)) return false;
  }
  return true;
}

/** Les colonnes permises (noms de colonnes de team_stats), dans l'ordre de la table. */
export function colonnesPermises365({ revision = REVISION_365, league = null, colonnes = COLONNES_365, exclusions = EXCLUSIONS_365 } = {}) {
  return colonnes.filter((l) => colonnePermise365(l, { revision, league, exclusions })).map((l) => l.colonne);
}

/**
 * Les colonnes à écrire pour une rangée (I1) : celles permises à `revision` pour sa ligue, moins celles déjà permises
 * sous la révision de sa marque « ecrit » (`avant`, null si la rangée n'a jamais rien reçu). Rend aussi les colonnes
 * EXCLUES pour cette ligue (permises par la révision, refusées par la compétition), pour le bilan de l'écrivain.
 */
export function colonnesAEcrire365({ revision = REVISION_365, avant = null, league = null, colonnes = COLONNES_365, exclusions = EXCLUSIONS_365 } = {}) {
  const ecrire = [];
  const exclues = [];
  for (const l of colonnes) {
    if (!colonnePermise365(l, { revision, league: null, exclusions })) continue;
    if (!colonnePermise365(l, { revision, league, exclusions })) {
      exclues.push(l.colonne);
      continue;
    }
    if (Number.isInteger(avant) && colonnePermise365(l, { revision: avant, league, exclusions })) continue;
    ecrire.push(l.colonne);
  }
  return { ecrire, exclues };
}

/** Lot Q6 (m8 c) : le plafond large d'une valeur (maxima réels sur 495 réponses : corners 16, fautes 29, touches 44). */
export const PLAFOND_VALEUR_365 = 100;

/** Une valeur publiée, lue strictement : { valeur } (nombre) ou { illisible } (le texte reçu). Lot Q6 (m8 c) : 100 au plus. */
export function lireValeur365(brut, lecture) {
  if (typeof brut !== 'string') return { illisible: brut === undefined ? '(absente)' : String(brut) };
  if (lecture === 'entier' && /^\d+$/.test(brut) && Number(brut) <= PLAFOND_VALEUR_365) return { valeur: Number(brut) };
  if (lecture === 'decimal' && /^\d+(\.\d+)?$/.test(brut) && Number(brut) <= PLAFOND_VALEUR_365) return { valeur: Number(brut) };
  if (lecture === 'pourcentage' && /^\d{1,3}%$/.test(brut)) {
    const n = Number(brut.slice(0, -1));
    if (n >= 0 && n <= 100) return { valeur: n };
  }
  return { illisible: brut };
}

/**
 * Lot Q6 (m8 c) : la garde d'une valeur à l'entrée de l'écrivain (matchStatsDb.js, fauteDEntreeStats365) : null si elle
 * passe, sinon la faute en clair. null passe toujours (rien d'écrit). Un nombre fini ≥ 0 ; pour une colonne de la table :
 * un entier pour une lecture « entier », et PLAFOND_VALEUR_365 au plus. Une colonne hors de la table : la seule règle
 * du nombre (l'écrivain ne l'écrit de toute façon pas).
 */
export function fauteDeValeur365(colonne, x, colonnes = COLONNES_365) {
  if (x === null) return null;
  if (!(typeof x === 'number' && Number.isFinite(x) && x >= 0)) return `valeur « ${x} » (${colonne})`;
  const l = Array.isArray(colonnes) ? colonnes.find((c) => c.colonne === colonne) : null;
  if (!l) return null;
  if (l.lecture === 'entier' && !Number.isInteger(x)) return `valeur « ${x} » (${colonne}) : un entier attendu`;
  if (x > PLAFOND_VALEUR_365) return `valeur « ${x} » (${colonne}) : plus de ${PLAFOND_VALEUR_365}`;
  return null;
}

/**
 * Lot Q6 (m8 b) : la date d'une marque, comparée en TEXTE par la liste de travail (`le` ≤ le seuil des 24 h) : seule
 * l'ISO exacte de toISOString passe (« 2026-12-07T10:00:00Z », sans millièmes, se trierait mal). null si elle passe.
 */
export function fauteDeDate365(le) {
  if (typeof le !== 'string' || !Number.isFinite(Date.parse(le))) return `date « ${le} » illisible`;
  return new Date(Date.parse(le)).toISOString() === le ? null : `date « ${le} » : l’ISO exacte (toISOString) attendue`;
}

const issue = (etat, motif, plus = {}) => ({ etat, motif, home: {}, away: {}, illisibles: [], ...plus });
const POSSESSION_365 = 'ball_possession';
/**
 * Lot Q6-b (C6, relecture Q6, constat G) : chaque attendu et les tirs qui le jugent — un xG (ou un xG cadré) à 0 des DEUX
 * côtés alors que le match a des tirs (ou des tirs cadrés) d'au moins un côté est un « 0 » de remplissage, pas une mesure.
 */
const ZEROS_DE_REMPLISSAGE_365 = Object.freeze([['expected_goals', 'total_shots'], ['xgot', 'shots_on_goal']]);
/** Un score publié lisible : entier >= 0 (365Scores écrit -1 quand il n'y en a pas), sinon null. */
const but365 = (x) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x : typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : null);
const JUSTE_FINI_365 = 'Just Ended';

/**
 * La traduction d'une réponse game/stats (contrat en tête du fichier). Ne lève jamais. `revision` choisit les colonnes
 * rendues (toutes celles qu'elle permet, chacune un nombre ou null) ; les exclusions par compétition sont appliquées
 * par l'écrivain, qui relit la ligue en base. `finDeLaRangee` = meta.reason de la rangée (null : fin normale).
 * Lot E2a-b : `ageMs` = l'âge du match depuis son coup d'envoi (null : inconnu, lu comme un match de plus de 24 h) ;
 * `scoreDeLaRangee` = { home, away } de la rangée (null : aucun recoupement ; l'étape n'en donne pas pour une rangée
 * « corrige » ni pour des tirs au but). « ecrit » rend aussi `manquantes` : [{ camp, colonne }] des 7 colonnes toujours
 * publiées restées NULL, et (lot E2a-Q7) { camp, colonne: 'total_shots' } d'un camp dont les autres tirs sont coupés
 * faute de « Total Shots » (pas de famille des tirs à moitié : ANCRE_TIRS_365).
 */
export function traduireStatistiques365(reponse, { gameId, revision = REVISION_365, finDeLaRangee = null, colonnes = COLONNES_365, ageMs = null, scoreDeLaRangee = null } = {}) {
  if (!estObjet(reponse)) return issue('refus', 'forme-inconnue', { detail: 'la réponse n’est pas un objet' });
  const g = Array.isArray(reponse.games) && reponse.games.length ? reponse.games[0] : null;
  if (!estObjet(g)) return issue('refus', 'camp-inconnu', { detail: 'aucun « games » dans la réponse : le côté ne se lit pas' });
  if (reponse.games.length !== 1) return issue('refus', 'camp-inconnu', { detail: `${reponse.games.length} matchs dans « games », un seul attendu (m1)` });
  if (!entierPositif(gameId) || Number(g.id) !== Number(gameId)) return issue('refus', 'autre-match', { detail: `réponse du match ${g.id ?? '?'}, ${gameId} attendu` });
  if (g.justEnded === true) return issue('attendre', 'juste-fini', { detail: '« justEnded » : relu à la passe suivante' });
  if (g.statusText === JUSTE_FINI_365 || g.shortStatusText === JUSTE_FINI_365) return issue('attendre', 'juste-fini', { detail: '« Just Ended » : relu à la passe suivante (I3)' });
  if (g.isHomeAwayInverted !== false) return issue('refus', 'camp-inconnu', { detail: `isHomeAwayInverted = ${JSON.stringify(g.isHomeAwayInverted ?? null)}` });
  const idDom = g.homeCompetitor?.id;
  const idExt = g.awayCompetitor?.id;
  if (!entierPositif(idDom) || !entierPositif(idExt) || Number(idDom) === Number(idExt)) return issue('refus', 'camp-inconnu', { detail: 'identifiants des deux clubs illisibles' });
  const fin = finDeMatch365(g);
  if (fin.etat !== 'fini' || (fin.reason ?? null) !== (finDeLaRangee ?? null)) {
    return issue('refus', 'fin-differente', { detail: `réponse : ${fin.etat}${fin.reason ? ` (${fin.reason})` : ''} ; rangée : ${finDeLaRangee ?? 'fin normale'}` });
  }
  const stats = Array.isArray(reponse.statistics) ? reponse.statistics : [];
  if (!stats.length) return issue('vide', 'sans-statistiques');

  const camps = new Map([[Number(idDom), 'home'], [Number(idExt), 'away']]);
  const vus = { home: false, away: false };
  for (const s of stats) {
    const camp = estObjet(s) ? camps.get(Number(s.competitorId)) : undefined;
    if (!camp) return issue('refus', 'camp-inconnu', { detail: `statistique d’un autre club (${estObjet(s) ? s.competitorId : '?'})` });
    vus[camp] = true;
  }
  if (!vus.home || !vus.away) return issue('refus', 'un-seul-camp', { detail: `seul le camp ${vus.home ? 'domicile' : 'extérieur'} est publié` });

  const permises = colonnes.filter((l) => Number.isInteger(l.revision) && Number.isInteger(revision) && l.revision <= revision);
  const parId = new Map(permises.map((l) => [l.id, l]));
  const parLibelle = new Map(permises.map((l) => [l.libelle, l]));
  const lues = new Map(); // `${id}|${camp}` → statistique
  for (const s of stats) {
    const l = parId.get(Number(s.id));
    const autre = parLibelle.get(s.name);
    if (l && s.name !== l.libelle) return issue('refus', 'forme-inconnue', { detail: `identifiant ${s.id} : « ${s.name} », « ${l.libelle} » attendu` });
    if (!l && autre) return issue('refus', 'forme-inconnue', { detail: `« ${s.name} » sous l’identifiant ${s.id}, ${autre.id} attendu` });
    if (!l) continue;
    const k = `${l.id}|${camps.get(Number(s.competitorId))}`;
    if (lues.has(k)) return issue('refus', 'forme-inconnue', { detail: `identifiant ${l.id} publié deux fois pour un même camp` });
    lues.set(k, s);
  }

  const sortie = { home: {}, away: {}, illisibles: [] };
  let valeurs = 0;
  for (const l of permises) {
    for (const camp of ['home', 'away']) {
      const s = lues.get(`${l.id}|${camp}`);
      if (!s) {
        sortie[camp][l.colonne] = null; // clé absente : NULL, jamais 0
        continue;
      }
      const lu = lireValeur365(s.value, l.lecture);
      if (Object.hasOwn(lu, 'valeur')) {
        sortie[camp][l.colonne] = lu.valeur;
        valeurs += 1;
      } else {
        sortie[camp][l.colonne] = null;
        sortie.illisibles.push({ camp, colonne: l.colonne, valeur: lu.illisible });
      }
    }
  }
  // Lot Q6 (m8 c) : la possession ne s'écrit que si les deux camps sont lus et que leur somme vaut 99 à 101 (les
  // arrondis) ; sinon NULL des deux côtés, et chaque valeur lue est dite illisible (deux fois « 57% » : rien d'écrit).
  const lPossession = permises.find((l) => l.colonne === POSSESSION_365);
  if (lPossession) {
    const [dom, ext] = [sortie.home[POSSESSION_365], sortie.away[POSSESSION_365]];
    const lues2 = typeof dom === 'number' && typeof ext === 'number';
    if ((typeof dom === 'number' || typeof ext === 'number') && !(lues2 && dom + ext >= 99 && dom + ext <= 101)) {
      for (const camp of ['home', 'away']) {
        if (typeof sortie[camp][POSSESSION_365] !== 'number') continue;
        sortie[camp][POSSESSION_365] = null;
        valeurs -= 1;
        sortie.illisibles.push({ camp, colonne: POSSESSION_365, valeur: lues.get(`${lPossession.id}|${camp}`)?.value ?? '?' });
      }
    }
  }
  // Lot E2a-Q7 : pas de famille des tirs à moitié — l'ancre d'un camp NULL (absente, illisible, ou non permise par la
  // table) : les autres tirs de ce camp restent NULL, jamais écrits seuls, et le camp sera dit dans `manquantes`.
  const coupees = [];
  for (const camp of ['home', 'away']) {
    if (typeof sortie[camp][ANCRE_TIRS_365] === 'number') continue;
    const autres = permises.filter((l) => l.famille === FAMILLE_TIRS_365 && l.colonne !== ANCRE_TIRS_365 && sortie[camp][l.colonne] !== null);
    for (const l of autres) sortie[camp][l.colonne] = null;
    valeurs -= autres.length;
    if (autres.length) coupees.push({ camp, colonne: ANCRE_TIRS_365 });
  }
  // Lot Q6-b (C6, constat G) : le « 0 » de remplissage — un attendu à 0 des deux côtés alors que les tirs qui le jugent
  // sont > 0 d'au moins un côté : NULL des deux côtés, chaque valeur dite illisible (rien ne l'écrira, et m6 ne pourrait
  // jamais la corriger). Des tirs inconnus (NULL, après la coupe ci-dessus) : rien n'est jugé. Un 0 - 0 sans aucun tir, ou
  // un 0 d'un seul côté, reste écrit.
  for (const [colonne, tirs] of ZEROS_DE_REMPLISSAGE_365) {
    const l = permises.find((x) => x.colonne === colonne);
    if (!l || !['home', 'away'].every((camp) => sortie[camp][colonne] === 0)) continue;
    if (!['home', 'away'].some((camp) => typeof sortie[camp][tirs] === 'number' && sortie[camp][tirs] > 0)) continue;
    for (const camp of ['home', 'away']) {
      sortie[camp][colonne] = null;
      valeurs -= 1;
      sortie.illisibles.push({ camp, colonne, valeur: lues.get(`${l.id}|${camp}`)?.value ?? '?' });
    }
  }
  // Lot CQ-2 (contrôle quotidien, « chiffres d'équipe impossibles ») : le détail des tirs d'un camp qui ne fait pas son
  // total — cadrés > tirs, cadrés + non cadrés + contrés ≠ tirs, ou dans + hors de la surface ≠ tirs (leur somme > 0) :
  // les règles de dataHealth.js:532-536, au tir près. Le total (l'ancre) est gardé ; le groupe fautif de ce camp reste
  // NULL (jamais inventé, jamais corrigé) et il est dit dans `incoherents` ; le motif de l'« ecrit » est alors
  // « tirs-impossibles » (la trace gardée par marqueStatistiques365). Un terme NULL : la règle ne se juge pas, comme au
  // contrôle. Placé après le 0 de remplissage : le xG cadré y est jugé sur les tirs cadrés publiés.
  const incoherents = [];
  for (const camp of ['home', 'away']) {
    const x = sortie[camp];
    const tirs = x[ANCRE_TIRS_365];
    if (typeof tirs !== 'number') continue;
    const nb = (colonne) => (typeof x[colonne] === 'number' ? x[colonne] : null);
    const [cadres, nonCadres, contres, dedans, dehors] = ['shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'].map(nb);
    const fautifs = [];
    if (cadres !== null && (cadres > tirs || (nonCadres !== null && contres !== null && cadres + nonCadres + contres !== tirs))) {
      fautifs.push(['cadres', ['shots_on_goal', 'shots_off_goal', 'blocked_shots']]);
    }
    if (dedans !== null && dehors !== null && dedans + dehors > 0 && dedans + dehors !== tirs) fautifs.push(['surface', ['shots_insidebox', 'shots_outsidebox']]);
    for (const [groupe, colonnesDuGroupe] of fautifs) {
      const videes = colonnesDuGroupe.filter((colonne) => typeof x[colonne] === 'number');
      incoherents.push({ camp, groupe, total: tirs, valeurs: Object.fromEntries(videes.map((colonne) => [colonne, x[colonne]])) });
      for (const colonne of videes) x[colonne] = null;
      valeurs -= videes.length;
    }
  }
  if (!valeurs) return issue(sortie.illisibles.length ? 'refus' : 'vide', sortie.illisibles.length ? 'valeurs-illisibles' : 'aucune-valeur', { illisibles: sortie.illisibles });

  // m1 (lot E2a-b) : le côté recoupé par le score — celui de la réponse égal à celui de la rangée À L'ENVERS (et non
  // nul) : les chiffres iraient au mauvais club. Un nul inversé reste indétectable ici.
  const rangee = estObjet(scoreDeLaRangee) ? [but365(scoreDeLaRangee.home), but365(scoreDeLaRangee.away)] : [null, null];
  const publie = [but365(g.homeCompetitor?.score), but365(g.awayCompetitor?.score)];
  if (![...rangee, ...publie].includes(null) && rangee[0] !== rangee[1] && publie[0] === rangee[1] && publie[1] === rangee[0]) {
    return issue('refus', 'camp-inverse', { detail: `score de la réponse ${publie[0]}-${publie[1]}, celui de la rangée à l’envers (${rangee[0]}-${rangee[1]})` });
  }

  // I3 (lot E2a-b) : une des 7 colonnes toujours publiées manque (absente ou illisible) pour un camp.
  const manquantes = [];
  for (const colonne of COLONNES_TOUJOURS_365) {
    if (!permises.some((l) => l.colonne === colonne)) continue;
    for (const camp of ['home', 'away']) if (sortie[camp][colonne] === null) manquantes.push({ camp, colonne });
  }
  // Lot E2a-Q7 : la famille des tirs coupée d'un camp compte comme une colonne manquante (attend avant 24 h, puis dite).
  manquantes.push(...coupees);
  if (manquantes.length && typeof ageMs === 'number' && Number.isFinite(ageMs) && ageMs < ATTENTE_COLONNES_365_MS) {
    return issue('attendre', 'colonnes-manquantes', { detail: `${manquantes.map((x) => `${x.colonne} (${x.camp})`).join(', ')} : relu tant que le match a moins de 24 h`, manquantes });
  }
  return { etat: 'ecrit', motif: incoherents.length ? 'tirs-impossibles' : null, ...sortie, manquantes, incoherents };
}

/**
 * Lot Q6 (m4) : la révision sous laquelle la rangée a reçu ses derniers chiffres — celle d'une marque « ecrit », sinon
 * le champ `ecritRevision` (gardé d'une marque à l'autre), sinon null (jamais rien d'écrit). Une marque « ecrit » d'avant
 * le lot Q6 n'a pas ce champ : sa révision suffit.
 */
export function revisionEcrite365(marque) {
  if (!estObjet(marque)) return null;
  if (marque.etat === 'ecrit' && Number.isInteger(marque.revision) && marque.revision >= 1) return marque.revision;
  return Number.isInteger(marque.ecritRevision) && marque.ecritRevision >= 1 ? marque.ecritRevision : null;
}

/**
 * Lot Q6 (D5) : une RELECTURE — la rangée a déjà ses chiffres, écrits sous une révision plus ancienne que `revision`
 * (« ecrit » de la révision 1, ou « vide » / « refus » d'une relecture qui garde `ecritRevision`). Rang 3 de la file :
 * jamais prioritaire, seulement dans une compétition qui a des attendus (relecturePermise365 et la liste du magasin).
 */
export function estRelecture365(marque, { revision = REVISION_365 } = {}) {
  const ecrite = revisionEcrite365(marque);
  return ecrite !== null && ecrite < revision;
}

/**
 * Lot Q6-b (C2, relecture Q6, constat C) : une REVENANTE — une marque « vide » ou « refus » d'une révision plus ancienne
 * que `revision` (sans révision : 0, comme aReprendre365), sur une rangée qui n'a jamais rien reçu (sinon c'est une
 * relecture) : elle revient une fois sous la révision en cours (I2 (d)), avec peu de chances d'y trouver des chiffres.
 * L'étape la range, dans son rang, après les autres rangées sans chiffres, et sa nouvelle marque ne compte pas dans
 * l'arrêt « sans-chiffres ».
 */
export function estRevenante365(marque, { revision = REVISION_365 } = {}) {
  if (!estObjet(marque) || (marque.etat !== 'vide' && marque.etat !== 'refus') || revisionEcrite365(marque) !== null) return false;
  const deLaMarque = Number(marque.revision ?? 0);
  return Number.isFinite(deLaMarque) && deLaMarque < revision;
}

/**
 * Lot Q6 (D5, D6) : une compétition peut-elle recevoir les relectures ? Seulement si la révision en cours permet
 * l'ancre des attendus (expected_goals) pour elle : jamais une compétition exclue (D2, et toute exclusion ajoutée plus
 * tard, cumulative), jamais si la ligne de l'ancre repasse à null. L'autre condition (au moins un expected_goals déjà
 * écrit dans cette compétition) se lit en base (competitionsAvecXg365, matchStatsDb.js).
 */
export function relecturePermise365(league, { revision = REVISION_365, colonnes = COLONNES_365, exclusions = EXCLUSIONS_365 } = {}) {
  if (typeof league !== 'string' || league === '') return false;
  const ancre = Array.isArray(colonnes) ? colonnes.find((l) => l.colonne === ANCRE_ATTENDUS_365) : null;
  return Boolean(ancre) && colonnePermise365(ancre, { revision, league, exclusions });
}

/** Lot Q6 (D5) : la révision qui permet l'ancre des attendus pour la première fois (null : aucune, pas de relecture). */
export function revisionDesAttendus365({ revision = REVISION_365, colonnes = COLONNES_365 } = {}) {
  const ancre = Array.isArray(colonnes) ? colonnes.find((l) => l.colonne === ANCRE_ATTENDUS_365) : null;
  return ancre && Number.isInteger(ancre.revision) && ancre.revision <= revision ? ancre.revision : null;
}

/**
 * La marque `meta.stats365` (I3) : { etat, motif, essais, le, gameId, revision }. `avant` = la marque déjà posée (ou
 * null) : `essais` compte chaque issue marquée (ecrit, vide, refus) SOUS LA MÊME RÉVISION (I2 (d), lot E2a-b : une
 * marque d'une autre révision repart de 1), jamais une panne ni un « attendre ».
 * Lot Q6 (m4) : une marque « vide » ou « refus » posée sur une rangée qui a déjà des chiffres garde `ecritRevision` (la
 * révision de ces chiffres, revisionEcrite365 de `avant`) ; une marque « ecrit » ne le porte pas (sa révision le dit).
 * Lot CQ-2 : une marque « ecrit » garde le seul motif « tirs-impossibles » (la trace des tirs laissés vides, lue par le
 * contrôle quotidien et par scripts/sources365/tirs-vides-365.mjs), et seulement à une PREMIÈRE écriture
 * (revisionEcrite365(avant) null) : la seule où la garde vide vraiment le détail au magasin. À une relecture, l'écrivain
 * n'écrit que les colonnes neuves et ne remplace jamais un nombre : rien n'est vidé, le motif devient null (2e tour,
 * relecture Fable du 02/01/2027). Tout autre motif d'une marque « ecrit » y devient null.
 */
export function marqueStatistiques365({ etat, motif = null, avant = null, le, gameId, revision = REVISION_365 }) {
  if (!['ecrit', 'vide', 'refus'].includes(etat)) throw new TypeError(`statistiques365 : marque « ${etat} » impossible`);
  const memeRevision = estObjet(avant) && Number.isInteger(avant.revision) && avant.revision === revision;
  const essais = (memeRevision && Number.isInteger(avant.essais) && avant.essais > 0 ? avant.essais : 0) + 1;
  const marque = { etat, motif: etat === 'ecrit' ? (motif === 'tirs-impossibles' && revisionEcrite365(avant) === null ? motif : null) : motif, essais, le, gameId: Number(gameId), revision };
  const ecrite = etat === 'ecrit' ? null : revisionEcrite365(avant);
  if (ecrite !== null) marque.ecritRevision = ecrite;
  return marque;
}

/**
 * La règle de la liste de travail (I3, conception § 5), en clair : la même que la requête de listeStatistiques365
 * (matchStatsDb.js), recoupée par l'essai du magasin. Sans marque : oui. « ecrit » : seulement sous une révision plus
 * ancienne. « vide » ou « refus » : sous une révision plus ancienne (I2 (d), lot E2a-b : les essais se comptent par
 * révision), sinon moins de 2 essais ET posée il y a 24 h au moins. Une marque d'une autre forme : non.
 * Lot Q6 (m4) : une relecture sans colonne neuve (« vide » rien-de-neuf de la révision en cours, avec `ecritRevision`)
 * suit la règle des « vide » : relue une fois le lendemain, puis plus jamais sous cette révision. La FILE (rangs 1 à 3,
 * D5) est faite par l'étape, jamais ici.
 */
export function aReprendre365(marque, { revision = REVISION_365, maintenant = Date.now() } = {}) {
  if (marque === null || marque === undefined) return true;
  if (!estObjet(marque)) return false;
  const revisionDeLaMarque = Number.isFinite(Number(marque.revision ?? 0)) ? Number(marque.revision ?? 0) : Infinity;
  if (marque.etat === 'ecrit') return revisionDeLaMarque < revision;
  if (marque.etat === 'vide' || marque.etat === 'refus') {
    if (revisionDeLaMarque < revision) return true;
    const essais = marque.essais === undefined || marque.essais === null ? 0 : Number(marque.essais);
    return essais < ESSAIS_MAX_STATS_365 && Date.parse(marque.le) <= new Date(maintenant).getTime() - DELAI_REPRISE_STATS_365_MS;
  }
  return false;
}
