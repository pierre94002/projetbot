/**
 * statistiques365.js — LES STATISTIQUES D'ÉQUIPE 365SCORES, TRADUITES POUR LE MAGASIN (lot E2a du branchement sur
 * 365Scores ; conception E2a v2, § 2 et § 3 ; relecture : I1, I3, I4, m3, m5, m7, m8, m9 ; écrit le 07/12/2026).
 * -----------------------------------------------------------------------
 * Pur : aucun fichier, aucune base, aucun réseau ; un seul import, la fin d'un match (finsDeMatch.js, jamais recopiée).
 *
 *   traduireStatistiques365(reponse, { gameId, revision, finDeLaRangee })
 *     → { etat: 'ecrit' | 'vide' | 'refus' | 'attendre', motif, home: { colonne: nombre|null }, away: {…}, illisibles }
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
 * révision 1. Les attendus (Q6) attendent la réponse de Pierre, famille entière : m4 et m5 restent à faire avant toute
 * révision 2. Jamais : yellow_cards (id 1), errors_leading_to_goal (id 66), ni les définitions différentes (passes,
 * duels, centres, tacles…).
 * Lot E2a-Q7 — PAS DE FAMILLE DES TIRS À MOITIÉ : pour un camp, aucun autre tir sans « Total Shots » (ANCRE_TIRS_365).
 * L'ancre absente ou illisible, les autres tirs publiés de ce camp restent NULL et `manquantes` le dit ({ camp,
 * colonne: 'total_shots' }) : avant 24 h la réponse attend (comme pour une colonne toujours publiée), après elle s'écrit
 * sans les tirs de ce camp (l'étape le compte « écrit sans tirs »). L'autre camp et les autres familles s'écrivent. Une
 * colonne de tirs non publiée (146 et 147 en Ekstraklasa, en League Two…) reste NULL sans rien couper. Jamais vu sur les
 * 990 camps de novembre : la garde est pour l'imprévu.
 * -----------------------------------------------------------------------
 */

import { finDeMatch365 } from './finsDeMatch.js';

/** La révision en cours de la table : la seule permise (lot E2a-Q7 : les tirs y entrent ; Q6, les attendus, reste ouverte). */
export const REVISION_365 = 1;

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
  // Q6 : les attendus, entiers.
  ligne('expected_goals', 76, 'Expected Goals', 'decimal', 'attendus', null),
  ligne('xgot', 79, 'Expected Goals On Target', 'decimal', 'attendus', null),
  ligne('expected_assists', 78, 'Expected Assists', 'decimal', 'attendus', null)
]);

/** Lot E2a-Q7 : la famille des tirs et son ancre — pour un camp, aucun autre tir ne s'écrit sans « Total Shots ». */
export const FAMILLE_TIRS_365 = 'tirs';
export const ANCRE_TIRS_365 = 'total_shots';

/**
 * Les exclusions par compétition (I1), par révision : { [révision]: { [colonne]: [ligues du magasin] } }. Une colonne
 * exclue reste NULL pour une rangée de ces ligues, et l'écrivain la compte. Révision 1 : aucune.
 */
export const EXCLUSIONS_365 = Object.freeze({ 1: Object.freeze({}) });

/** Les états d'une traduction, et ceux d'une marque (`attendre` n'en pose jamais). */
export const ETATS_STATISTIQUES_365 = Object.freeze(['ecrit', 'vide', 'refus', 'attendre']);
/**
 * Les motifs, figés. Ceux de la consigne : camp-inconnu, un-seul-camp, fin-differente, forme-inconnue, autre-match.
 * Ajoutés (justifiés) : juste-fini (attendre : `justEnded` ou « Just Ended ») ; sans-statistiques (vide : aucune
 * statistique dans la réponse, ou le « vide » du client) ; aucune-valeur (vide : aucune colonne permise publiée) ;
 * valeurs-illisibles (refus : des colonnes publiées, toutes illisibles) ; introuvable (refus : 404 de game/stats) ;
 * identifiant-illisible (refus : gameId refusé par le client sans requête). Lot E2a-b : colonnes-manquantes (attendre,
 * I3 : une colonne toujours publiée manque, match de moins de 24 h) ; camp-inverse (refus, m1 : score de la réponse
 * égal à celui de la rangée à l'envers). Retiré (I4) : liste-sans-statistiques.
 */
export const MOTIFS_STATISTIQUES_365 = Object.freeze([
  'camp-inconnu', 'un-seul-camp', 'fin-differente', 'forme-inconnue', 'autre-match',
  'juste-fini', 'sans-statistiques', 'aucune-valeur', 'valeurs-illisibles', 'introuvable', 'identifiant-illisible',
  'colonnes-manquantes', 'camp-inverse'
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

/** La ligne de la table est-elle permise pour cette révision et cette ligue ? */
export function colonnePermise365(l, { revision = REVISION_365, league = null, exclusions = EXCLUSIONS_365 } = {}) {
  if (!l || !Number.isInteger(l.revision) || !Number.isInteger(revision) || l.revision > revision) return false;
  const exclues = exclusions?.[revision]?.[l.colonne];
  return !(Array.isArray(exclues) && league !== null && exclues.includes(league));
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

/** Une valeur publiée, lue strictement : { valeur } (nombre) ou { illisible } (le texte reçu). */
export function lireValeur365(brut, lecture) {
  if (typeof brut !== 'string') return { illisible: brut === undefined ? '(absente)' : String(brut) };
  if (lecture === 'entier' && /^\d+$/.test(brut)) return { valeur: Number(brut) };
  if (lecture === 'decimal' && /^\d+(\.\d+)?$/.test(brut)) return { valeur: Number(brut) };
  if (lecture === 'pourcentage' && /^\d{1,3}%$/.test(brut)) {
    const n = Number(brut.slice(0, -1));
    if (n >= 0 && n <= 100) return { valeur: n };
  }
  return { illisible: brut };
}

const issue = (etat, motif, plus = {}) => ({ etat, motif, home: {}, away: {}, illisibles: [], ...plus });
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
  return { etat: 'ecrit', motif: null, ...sortie, manquantes };
}

/**
 * La marque `meta.stats365` (I3) : { etat, motif, essais, le, gameId, revision }. `avant` = la marque déjà posée (ou
 * null) : `essais` compte chaque issue marquée (ecrit, vide, refus) SOUS LA MÊME RÉVISION (I2 (d), lot E2a-b : une
 * marque d'une autre révision repart de 1), jamais une panne ni un « attendre ».
 */
export function marqueStatistiques365({ etat, motif = null, avant = null, le, gameId, revision = REVISION_365 }) {
  if (!['ecrit', 'vide', 'refus'].includes(etat)) throw new TypeError(`statistiques365 : marque « ${etat} » impossible`);
  const memeRevision = estObjet(avant) && Number.isInteger(avant.revision) && avant.revision === revision;
  const essais = (memeRevision && Number.isInteger(avant.essais) && avant.essais > 0 ? avant.essais : 0) + 1;
  return { etat, motif: etat === 'ecrit' ? null : motif, essais, le, gameId: Number(gameId), revision };
}

/**
 * La règle de la liste de travail (I3, conception § 5), en clair : la même que la requête de listeStatistiques365
 * (matchStatsDb.js), recoupée par l'essai du magasin. Sans marque : oui. « ecrit » : seulement sous une révision plus
 * ancienne. « vide » ou « refus » : sous une révision plus ancienne (I2 (d), lot E2a-b : les essais se comptent par
 * révision), sinon moins de 2 essais ET posée il y a 24 h au moins. Une marque d'une autre forme : non.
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
