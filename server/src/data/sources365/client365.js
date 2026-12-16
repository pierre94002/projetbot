/**
 * client365.js — LE CLIENT DE 365SCORES pour toute l'appli (étape A du branchement sur 365Scores, décision 76 ; plan v2,
 * § 0 R1, § 10 et § 2 ; écrit le 02/12/2026).
 * -----------------------------------------------------------------------
 * FotMob a fermé après des milliers de requêtes par jour : ce client est SOBRE par construction.
 *
 *   creerClient365({ fetchImpl, pauseMs = 1000, budgetParJour = 3000, fichierSante = null, horloge, … })
 *   → { jour, calendrier, resultats, aVenir, feuille, statistiques, classement, cotes, etat, sante, rouvrir, enregistrerSante }
 *   clientPartage365() : LE client de l'appli ; poserClientPartage365(client) le remplace (essais) et rend l'ancien.
 *   `cotes(url)` (lot A2, annexe H.4) : les listes de cotes de scores365Odds.js passent par la même file, le même budget
 *   et la même fermeture — un 403 reçu par une feuille arrête les cotes de la passe sans requête, et l'inverse.
 *
 * LES RÈGLES (plan v2, R1 et § 10) :
 *  - UNE SEULE FILE par client : un appel réseau à la fois, et `pauseMs` entre la fin d'une réponse et la requête
 *    suivante. Les méthodes à plusieurs requêtes (fenêtres, pages, matin d'une grosse journée) passent par la même file,
 *    requête par requête. Pour toute l'appli (passe ET boucles), un seul client : `clientPartage365()`.
 *  - Une requête = un `fetch` GET simple, avec le SEUL en-tête `Accept: application/json` : aucun User-Agent imité,
 *    aucun Referer, aucun Origin, rien qui nomme le projet. Paramètres : appTypeId=5&langId=1&timezoneName=UTC
 *    &userCountryId=5 (les pages suivantes sont les liens `paging` que la source donne elle-même, vérifiés).
 *  - 401 ou 403 (« accès refusé ») et 429 (« trop de demandes ») : AUCUNE redemande ; le client se FERME pour le reste de
 *    la passe — chaque appel suivant rend aussitôt une Erreur365 « ferme », sans requête — jusqu'à `rouvrir()`.
 *    [Lot 0, 03/12/2026, G.1 question 3] Pas de réouverture avant `reouvertureMs` (180 min) après un tel refus, passe
 *    manuelle comprise : `rouvrir()` ne lève pas une fermeture plus jeune, et la fermeture (avec son heure, `le`) gardée
 *    dans sante-365.json est REPRISE au démarrage tant qu'elle a moins de 180 min (`pasAvant` dit quand rouvrir).
 *  - 5xx, délai dépassé ou réseau coupé : au plus UNE redemande, après `repriseMs` (5 s). Tout le reste : aucune.
 *  - `pannesAvantArret` (K = 5) pannes de suite (serveur, réseau, illisible, refus, forme) ferment aussi le client
 *    (plan § 10, « arrêt après K erreurs de suite ») ; `rouvrir()` lève cette fermeture-là sans délai. Une réponse « vide »
 *    n'en est pas une : elle dépend de ce que l'appelant attendait, et un calendrier gardé faux ne doit pas couper toute
 *    la passe. « introuvable » (404, match inconnu) n'en est pas une non plus [lot 0, G.1 question 7].
 *  - BUDGET : au-delà de `budgetParJour` requêtes dans le jour UTC (redemandes comprises), chaque appel rend aussitôt une
 *    Erreur365 « budget », sans requête. L'appelant rend alors la journée EN ÉCHEC, jamais sautée. Le compteur du jour
 *    reprend celui de `sante-365.json` à la création (un redémarrage ne remet pas le budget à zéro).
 *  - Aucune méthode ne rend « rien » à la place d'une erreur : une Erreur365 porte `nature` (NATURES_365), `type`
 *    (TYPES_365), `statut`, `url`, `sansRequete`, `requetes` et, pour une lecture à plusieurs requêtes, `partiel` (ce qui
 *    a été lu avant l'erreur, jamais à prendre pour complet).
 *
 * LES PIÈGES DE 365SCORES (mesurés par scores365Odds.js, l. 19-68, puis par les étapes S1 et B du 02/12/2026) :
 *  1. Une GROSSE journée est COUPÉE PAR LE DÉBUT (au-delà de ~850 matchs, seules les dernières heures) : une liste de
 *     500 matchs ou plus sans aucun match avant 1 h UTC est relue pour son matin dans un fuseau à l'est (Etc/GMT-12, ou
 *     Asia/Tokyo si la coupure tombe entre midi et 15 h UTC), le décalage rendu est VÉRIFIÉ, puis les deux sont fusionnées
 *     par identifiant ; les matchs du matin y sont remis à l'heure UTC (`startTime` en +00:00, l'heure lue gardée dans
 *     `startTimeLu`). Si le matin manque, la journée est « incomplet » (erreur, ou `complet: false` sur demande).
 *  2. Une journée ANCIENNE met jusqu'à une minute à venir, puis 0,1 s une fois en cache ; une requête abandonnée à 20 s
 *     ne remplit pas le cache : avant-hier et plus vieux, le délai est `delaiHistoriqueMs` (75 s). Le CDN garde un 504
 *     quelques secondes : la seule redemande peut retomber dessus ; la journée est alors en échec, reprise à la passe
 *     suivante.
 *  3. Au-delà de DEUX ANS, la liste revient vide SANS erreur : une date plus vieille que `premierJourDisponible365` est
 *     refusée sans requête (« hors-archive »), jamais rendue comme une journée sans match.
 *  4. Les REPORTÉS et les ANNULÉS sont rangés dans le groupe « fini » (statusGroup 4), comme « Abandoned », « Suspended »
 *     et « Awarded » : le statut d'une rangée se lit par `statutDe365` (libellé d'abord), jamais par statusGroup seul. Les
 *     rangées de liste n'ont PAS de statusId (17 317 rangées sur 17 317 relevées par B). Deux « Ended » ont un score de
 *     -1 à -1 (Roumanie, 2026) : un score se lit par `but365` (null si absent). La fin d'un match, et donc son score,
 *     ne se décide que sur sa feuille, par finDeMatch365 (étape S1) — jamais sur une rangée de liste.
 *  5. Le calendrier d'une compétition sur SIX MOIS rend 0 match sans erreur : `calendrier` lit par fenêtres de 14 jours
 *     au plus, et une fenêtre VIDE là où le calendrier gardé attend des matchs (`attendus`) est une ERREUR « vide », pas
 *     « rien ». La forme vide est connue : 104 octets, sans tableau `games`.
 *  6. Résultats et matchs à venir se lisent PAR PAGES (`games/results/`, `games/fixtures/`, puis les liens `paging`).
 *     Les listes ne remontent qu'UN AN (rien avant le 02/12/2025 environ, relevé de B) et, au bout, 365Scores rend la
 *     même réponse de 104 octets sans `games` (58 fois sur 900) : là, c'est la FIN NORMALE de la liste, pas une erreur.
 *  7. Une requête à plusieurs matchs (`game/stats/?games=a,b`) ne rend que le premier (essayé le 02/12) : feuille et
 *     statistiques demandent UN match par requête, et la réponse est contrôlée (même identifiant).
 *
 * REPRIS DE scores365Odds.js (recopié, pas importé : ce module tire matchStatsDb.js — node:sqlite —, sourceMatching.js
 * et l'annuaire ; `lireJourComplet` n'est pas exporté et passe par ses en-têtes de navigateur, contraires à R1 ;
 * `statutDe`, `heureDeCoupe` et `fuseauDuMatin` ne sortent que par `__testing`). Recopiés À L'IDENTIQUE (l'essai compare
 * leur texte à celui de scores365Odds.js) : `jourIso`, `decaler`, `jjmmaaaa`, `SEUIL_COUPE`, `heureDeCoupe`,
 * `FUSEAUX_DU_MATIN`, `fuseauDuMatin`, `statutDe`, `but`, `premierJourDisponible`. `lireJourComplet` est RÉÉCRIT ici
 * (`jour`) avec la même logique, sur la file et les règles de ce client. Seul ajout : `statutDe365` range « To Be
 * Resumed » en « reporte » (vu par B, en statusGroup 2) avant d'appeler `statutDe`.
 *
 * LA SANTÉ (`sante-365.json`, écrit par atomicJson, sur le modèle de sante-fotmob.json, relevesDesSources.js) : requêtes,
 * redemandes, réussites, échecs, erreurs de suite, dernière réussite, dernière erreur { le, type, nature, statut,
 * message }, compteurs par type et PAR JOUR UTC (14 jours), refus sans requête, fermeture, et l'état avec les mots de
 * sourceHealth.js (ok, a-surveiller, en-panne, inconnu). Écrit au plus une fois par `ecritureSanteMs` (le dossier
 * runtime est sous OneDrive), tout de suite à une fermeture ou au budget atteint, et sur `enregistrerSante()` (fin de
 * passe). JAMAIS écrit quand `fichierSante` est null (les essais). Une écriture ratée ne fait jamais échouer un appel.
 *
 * Module FEUILLE : il n'importe que node:path, node:url et utils/atomicJson.js. Aucune base, aucun moteur, aucun
 * import de FotMob ni des autres modules 365Scores. Rien ne se fait à l'import (le client partagé naît au premier appel).
 * -----------------------------------------------------------------------
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonFile, writeJsonAtomic } from '../../utils/atomicJson.js';

export const SOURCE_365 = '365scores';
export const ORIGINE_365 = 'https://webws.365scores.com';
const BASE = `${ORIGINE_365}/web`;
/** Les paramètres de chaque requête construite ici (consigne de l'étape A). */
export const PARAMETRES_365 = 'appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5';
/** Le SEUL en-tête envoyé (R1). */
export const ENTETES_365 = Object.freeze({ Accept: 'application/json' });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Le fichier de santé de l'appli (server/data/runtime/sante-365.json). Les essais passent `fichierSante: null`. */
export const FICHIER_SANTE_365 = path.resolve(__dirname, '../../../data/runtime/sante-365.json');
export const VERSION_SANTE_365 = 1;

/** Les réglages par défaut. */
export const REGLAGES_365 = Object.freeze({
  pauseMs: 1_000,
  budgetParJour: 3_000,
  delaiMs: 20_000,
  delaiHistoriqueMs: 75_000,
  repriseMs: 5_000,
  pannesAvantArret: 5,
  fenetreJours: 14,
  fenetresMax: 27,
  pagesMax: 40,
  ecritureSanteMs: 60_000,
  joursGardes: 14,
  reouvertureMs: 10_800_000
});

/** Les sortes d'appel, comptées à part dans la santé. */
export const TYPES_365 = Object.freeze({
  jour: 'Liste du jour (toutes compétitions)',
  calendrier: 'Calendrier d’une compétition (fenêtres de 14 jours)',
  resultats: 'Résultats d’une compétition (pages)',
  aVenir: 'Matchs à venir d’une compétition (pages)',
  feuille: 'Feuille de match',
  statistiques: 'Statistiques d’un match',
  classement: 'Classement',
  cotes: 'Cotes de scores365Odds.js (listes du jour en appTypeId=1 : avant-match, direct, historique ; lot A2)'
});

/** La nature d'un échec, en mots simples (les huit premières sont celles de FotMob, relevesDesSources.js). */
export const NATURES_365 = Object.freeze({
  'acces-refuse': 'accès refusé (401/403) : 365Scores refuse l’appli — client fermé, aucune redemande',
  limite: 'trop de demandes (429) — client fermé, aucune redemande',
  serveur: 'serveur 365Scores en panne (5xx)',
  introuvable: 'page introuvable (404)',
  refus: 'requête refusée',
  illisible: 'réponse illisible (pas du JSON : page de contrôle ou de maintenance ?)',
  reseau: 'pas de réponse (réseau, délai dépassé)',
  autre: 'échec',
  forme: 'réponse de forme inattendue',
  vide: 'réponse vide là où des matchs sont attendus',
  incomplet: 'lecture incomplète (journée coupée dont le matin manque)',
  'hors-archive': 'au-delà des deux ans que sert 365Scores : aucune requête',
  budget: 'budget de requêtes du jour atteint : aucune requête',
  ferme: 'client fermé pour le reste de la passe : aucune requête',
  parametre: 'demande mal formée : aucune requête'
});

/** Refus rendus SANS requête. */
const SANS_REQUETE = new Set(['hors-archive', 'budget', 'ferme', 'parametre']);
/** Ferment le client, sans redemande. */
const FERMANTES = new Set(['acces-refuse', 'limite']);
/** Seules natures redemandées, une fois. */
const REDEMANDABLES = new Set(['serveur', 'reseau']);
/** Comptent pour l'arrêt après K pannes de suite (« introuvable » n'en est pas une : lot 0, G.1 question 7). */
const PANNES = new Set(['serveur', 'reseau', 'illisible', 'refus', 'forme', 'autre']);

/** Une erreur de ce client : jamais un « rien ». */
export class Erreur365 extends Error {
  constructor(nature, message, { type = null, statut = null, url = null, requetes = 0, partiel = null } = {}) {
    super(message);
    this.name = 'Erreur365';
    this.nature = nature;
    this.type = type;
    this.statut = statut;
    this.url = url;
    this.sansRequete = SANS_REQUETE.has(nature);
    this.requetes = requetes;
    if (partiel) this.partiel = partiel;
  }
}

// ---------------------------------------------------------------------------
// Recopié À L'IDENTIQUE de scores365Odds.js (le 02/12/2026 ; l'essai compare les textes)
// ---------------------------------------------------------------------------

const JOUR_MS = 86_400_000;
const jourIso = (t) => new Date(t).toISOString().slice(0, 10);
const decaler = (iso, jours) => jourIso(Date.parse(`${iso}T00:00:00Z`) + jours * JOUR_MS);
/** « 2026-10-04 » -> « 04/10/2026 », le format de la source. */
const jjmmaaaa = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Au-delà, une liste sans match avant 1 h UTC a été coupée par le début (piège 9). */
const SEUIL_COUPE = 500;

/** L'heure UTC (1-23) où commence une liste coupée par le début, ou null si elle est entière. */
function heureDeCoupe(payload, jour) {
  const games = Array.isArray(payload?.games) ? payload.games : [];
  if (games.length < SEUIL_COUPE) return null;
  let premier = Infinity;
  for (const g of games) {
    const t = Date.parse(g?.startTime ?? '');
    if (Number.isFinite(t) && t < premier) premier = t;
  }
  if (!Number.isFinite(premier)) return null;
  const heure = Math.floor((premier - Date.parse(`${jour}T00:00:00Z`)) / 3_600_000);
  return heure >= 1 && heure <= 23 ? heure : null;
}

/**
 * Fuseaux VÉRIFIÉS (04/10/2026) pour relire le matin d'une journée coupée.
 * La source traduit mal la plupart des Etc/GMT-N (Etc/GMT-14 rendu en
 * UTC-12, Etc/GMT-13 en UTC-4) et remplace en silence par UTC un nom qu'elle
 * ne connaît pas (Pacific/Kiritimati). Deux seulement servent : Etc/GMT-12
 * (UTC+12 : le jour local finit à midi UTC) et Asia/Tokyo (UTC+9 : à 15 h
 * UTC). Le décalage rendu est vérifié à chaque lecture.
 */
const FUSEAUX_DU_MATIN = [
  { fuseau: 'Etc/GMT-12', decalage: '+12:00', jusqua: 12 },
  { fuseau: 'Asia/Tokyo', decalage: '+09:00', jusqua: 15 }
];
/** Le fuseau qui couvre de minuit UTC jusqu'à `heure`, ou null. */
const fuseauDuMatin = (heure) => FUSEAUX_DU_MATIN.find((f) => heure <= f.jusqua) ?? null;

/**
 * État d'un match chez 365Scores. statusGroup : 2 à venir (« Scheduled »,
 * « Final Result Only »), 3 en cours, 4 fini — mais 4 range aussi les matchs
 * reportés, annulés, arrêtés, suspendus ou attribués sur tapis vert, qu'on
 * reconnaît à leur libellé.
 */
function statutDe(g) {
  const texte = `${g?.statusText ?? ''} ${g?.shortStatusText ?? ''}`;
  if (/postpon|delay|to be (?:determined|announced)|\bTBD\b|\bTBA\b/i.test(texte)) return 'reporte';
  if (/cancel|abandon|suspend|interrupt|award|walkover/i.test(texte)) return 'annule';
  const groupe = Number(g?.statusGroup);
  if (groupe === 1 || groupe === 2) return 'avenir';
  if (groupe === 3) return 'direct';
  if (groupe === 4) return 'fini';
  return 'inconnu';
}

/** Un score publié : entier >= 0 ; la source écrit -1 quand il n'y en a pas. */
const but = (x) => {
  if (x === null || x === undefined || x === '') return null;
  const n = Number(x);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** Premier jour encore servi : deux ans glissants (piège 5), plus un jour de marge. */
function premierJourDisponible(maintenant = Date.now()) {
  const d = new Date(maintenant);
  d.setUTCFullYear(d.getUTCFullYear() - 2);
  return decaler(jourIso(d), 1);
}

// ---------------------------------------------------------------------------
// Les fonctions pures exportées
// ---------------------------------------------------------------------------

/**
 * Le statut d'une rangée 365Scores : 'avenir' | 'direct' | 'fini' | 'reporte' | 'annule' | 'inconnu'. C'est `statutDe`
 * de scores365Odds.js, plus « To Be Resumed » (match interrompu, à reprendre) rangé en « reporte » : jamais « fini »
 * ni « à venir ». « Just Ended » reste « fini » ici (la liste dit seulement « demander la feuille ») ; finDeMatch365
 * (S1) le dit « inconnu » sur la feuille, et c'est la feuille qui décide d'un score.
 */
export function statutDe365(g) {
  if (/\bto be resumed\b/i.test(`${g?.statusText ?? ''} ${g?.shortStatusText ?? ''}`)) return 'reporte';
  return statutDe(g);
}
/** Un score publié, ou null (la source écrit -1 quand il n'y en a pas). */
export const but365 = but;
/** L'heure UTC où commence une liste coupée par le début, ou null (piège 1). */
export const heureDeCoupe365 = heureDeCoupe;
/** Le fuseau vérifié qui relit le matin jusqu'à `heure` UTC, ou null. */
export const fuseauDuMatin365 = fuseauDuMatin;
/** Le premier jour que 365Scores sert encore (deux ans glissants, un jour de marge). */
export const premierJourDisponible365 = premierJourDisponible;

/** Les adresses construites ici (les pages suivantes viennent des liens `paging` de la source). */
export const urls365 = Object.freeze({
  jour: (date, fuseau = 'UTC') => `${BASE}/games/?appTypeId=5&langId=1&timezoneName=${fuseau}&userCountryId=5&sports=1&startDate=${jjmmaaaa(date)}&endDate=${jjmmaaaa(date)}`,
  calendrier: (competitionId, debut, fin) => `${BASE}/games/?${PARAMETRES_365}&competitions=${competitionId}&startDate=${jjmmaaaa(debut)}&endDate=${jjmmaaaa(fin)}`,
  resultats: (competitionId) => `${BASE}/games/results/?${PARAMETRES_365}&competitions=${competitionId}`,
  aVenir: (competitionId) => `${BASE}/games/fixtures/?${PARAMETRES_365}&competitions=${competitionId}`,
  feuille: (gameId) => `${BASE}/game/?${PARAMETRES_365}&gameId=${gameId}`,
  statistiques: (gameId) => `${BASE}/game/stats/?${PARAMETRES_365}&games=${gameId}`,
  // [365, séance 1 : ajout pur, début]
  // Lot D-2a (14/12/2026, conception D v2 § 2.6) : une vue du classement, 2 = domicile, 3 = extérieur.
  classementVue: (competitionId, type) => `${BASE}/standings/?${PARAMETRES_365}&competitions=${competitionId}&type=${type}`,
  // [365, séance 1 : ajout pur, fin]
  classement: (competitionId) => `${BASE}/standings/?${PARAMETRES_365}&competitions=${competitionId}`
});

/** [depuis, jusqua] (dates UTC comprises) en fenêtres de `taille` jours au plus. */
export function fenetres365(depuis, jusqua, taille = REGLAGES_365.fenetreJours) {
  const sortie = [];
  for (let debut = depuis; debut <= jusqua; debut = decaler(debut, taille)) {
    const fin = decaler(debut, taille - 1);
    sortie.push({ debut, fin: fin < jusqua ? fin : jusqua });
  }
  return sortie;
}

/** Le lien de la page suivante donné par la source, vérifié (même compétition, même sens), ou null. */
export function lienDePage365(lien, competitionId, direction) {
  if (typeof lien !== 'string' || !lien.startsWith('/web/games/')) return null;
  let u;
  try {
    u = new URL(lien, ORIGINE_365);
  } catch {
    return null;
  }
  if (u.origin !== ORIGINE_365 || u.pathname !== '/web/games/') return null;
  if (u.searchParams.get('competitions') !== String(competitionId)) return null;
  if (u.searchParams.get('direction') !== String(direction)) return null;
  if (!/^\d+$/.test(u.searchParams.get('aftergame') ?? '')) return null;
  return `${ORIGINE_365}${lien}`;
}

const estObjet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const dateValide = (iso) => typeof iso === 'string' && DATE_ISO.test(iso) && jourIso(Date.parse(`${iso}T00:00:00Z`)) === iso;
const idValide = (id) => Number.isSafeInteger(Number(id)) && Number(id) > 0 && String(Number(id)) === String(id).trim();
/** « 2026-11-28T07:00:00+00:00 » : l'heure UTC au format de la source. */
const heureUtc = (t) => `${new Date(t).toISOString().slice(0, 19)}+00:00`;
const jourUtcDe = (g) => {
  const t = Date.parse(g?.startTime ?? '');
  return Number.isFinite(t) ? jourIso(t) : null;
};
const decalagesDe = (games) => new Set(games.map((g) => String(g?.startTime ?? '').slice(19)).filter(Boolean));

/** Les heures doivent être en UTC (+00:00) : sinon timezoneName (ou timezoneId=0 des liens) n'a pas été compris. */
function horsUtc(games, quoi) {
  const d = decalagesDe(games);
  if (d.size && (d.size !== 1 || !d.has('+00:00'))) return { nature: 'forme', message: `${quoi} : heures rendues hors UTC (décalage ${[...d].join(', ')})` };
  return null;
}

/**
 * La journée locale `date` dans le décalage « ±HH:MM » RENDU par la source, en UTC : { debut, fin } (ms, fin exclue),
 * ou null si le décalage est illisible. Ajout de l'orchestrateur (03/12/2026 vers 04:30) : Etc/GMT-12 revient en +13:00
 * en décembre (heure d'été de Nouvelle-Zélande) ; on juge le matin sur ce qu'il couvre, pas sur le décalage attendu.
 */
function journeeLocaleEnUtc(date, decalage) {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(String(decalage));
  if (!m) return null;
  const debut = Date.parse(`${date}T00:00:00Z`) - (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60_000;
  return { debut, fin: debut + JOUR_MS };
}

/** Compte les rangées par statut (statutDe365) et les « fini » sans score lisible (-1 à -1). */
function resumeDesStatuts(games) {
  const parStatut = {};
  let finisSansScore = 0;
  for (const g of games) {
    const s = statutDe365(g);
    parStatut[s] = (parStatut[s] ?? 0) + 1;
    if (s === 'fini' && (but(g?.homeCompetitor?.score) === null || but(g?.awayCompetitor?.score) === null)) finisSansScore++;
  }
  return { parStatut, finisSansScore };
}

/** Fusionne des tableaux d'objets à identifiant (compétitions, clubs, pays) sans doublon. */
function fusionnerParId(cible, ajout) {
  const vus = new Set(cible.map((x) => x?.id));
  for (const x of Array.isArray(ajout) ? ajout : []) {
    if (vus.has(x?.id)) continue;
    vus.add(x?.id);
    cible.push(x);
  }
  return cible;
}

/** Les dates attendues (calendrier gardé) en jours UTC « AAAA-MM-JJ ». */
function joursAttendus(attendus) {
  return attendus
    .map((x) => {
      const s = typeof x === 'string' ? x : x?.date ?? x?.kickoff ?? '';
      if (DATE_ISO.test(s)) return s;
      const t = Date.parse(s);
      return Number.isFinite(t) ? jourIso(t) : null;
    })
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// La santé : sur le modèle de sante-fotmob.json (relevesDesSources.js)
// ---------------------------------------------------------------------------

const typeVide = () => ({ requetes: 0, redemandes: 0, reussites: 0, echecs: 0, erreursDeSuite: 0, derniereReussite: null, derniereErreur: null });
const jourVide = () => ({ requetes: 0, redemandes: 0, reussites: 0, echecs: 0, refus: {}, parType: {} });
const plusRecent = (a, b) => (!a ? b ?? null : !b ? a : a > b ? a : b);

function santeNeuve(maintenant, budgetParJour) {
  return {
    version: VERSION_SANTE_365,
    source: SOURCE_365,
    depuis: new Date(maintenant).toISOString(),
    budgetParJour,
    requetes: 0,
    redemandes: 0,
    reussites: 0,
    echecs: 0,
    erreursDeSuite: 0,
    pannesDeSuite: 0,
    derniereReussite: null,
    derniereErreur: null,
    dernierRefus: null,
    refus: {},
    ferme: null,
    parType: {},
    parJour: {},
    dernierMatin: null
  };
}

/** Une fermeture sur refus (401, 403, 429), avec `pasAvant` : l'heure où `rouvrir()` pourra la lever. */
function fermetureSurRefus(f, reouvertureMs) {
  const t = Date.parse(f.le);
  return { le: f.le, raison: f.raison, type: f.type ?? null, nature: f.nature ?? f.raison, statut: f.statut ?? null, message: String(f.message ?? '').slice(0, 200), pasAvant: new Date(t + reouvertureMs).toISOString() };
}

/**
 * La santé d'un client neuf qui reprend un fichier `sante-365.json` déjà écrit (`lu`, ou null) : les compteurs PAR
 * JOUR UTC (le budget du jour continue après un redémarrage), la dernière réussite et la dernière erreur. Les totaux
 * repartent de zéro avec `depuis`, comme FotMob. Une fermeture sur refus (401, 403, 429) de moins de `reouvertureMs`
 * (180 min) est REPRISE, avec son heure (lot 0, G.1 question 3) ; plus vieille, ou après K pannes, elle ne l'est pas. Pure.
 */
export function reprendreSante365(lu, { maintenant = Date.now(), budgetParJour = REGLAGES_365.budgetParJour, joursGardes = REGLAGES_365.joursGardes, reouvertureMs = REGLAGES_365.reouvertureMs } = {}) {
  const s = santeNeuve(maintenant, budgetParJour);
  if (!estObjet(lu)) return s;
  const garder = Object.keys(estObjet(lu.parJour) ? lu.parJour : {})
    .filter((k) => DATE_ISO.test(k) && k <= jourIso(maintenant))
    .sort()
    .slice(-joursGardes);
  for (const k of garder) {
    const j = lu.parJour[k];
    if (!estObjet(j)) continue;
    s.parJour[k] = {
      ...jourVide(),
      requetes: Number(j.requetes) || 0,
      redemandes: Number(j.redemandes) || 0,
      reussites: Number(j.reussites) || 0,
      echecs: Number(j.echecs) || 0,
      refus: estObjet(j.refus) ? { ...j.refus } : {},
      parType: estObjet(j.parType) ? { ...j.parType } : {}
    };
  }
  s.derniereReussite = typeof lu.derniereReussite === 'string' ? lu.derniereReussite : null;
  s.derniereErreur = estObjet(lu.derniereErreur) ? { ...lu.derniereErreur } : null;
  const f = estObjet(lu.ferme) ? { ...lu.ferme, raison: lu.ferme.raison ?? lu.ferme.nature } : null;
  const age = maintenant - Date.parse(f?.le ?? '');
  if (f && FERMANTES.has(f.raison) && Number.isFinite(age) && age < reouvertureMs) s.ferme = fermetureSurRefus(f, reouvertureMs);
  return s;
}

/** L'état d'un client, avec les mots de sourceHealth.js (ok, a-surveiller, en-panne, inconnu). Pure. */
export function etatDeLaSante365(s, { maintenant = Date.now(), pannesAvantArret = REGLAGES_365.pannesAvantArret } = {}) {
  const duJour = s?.parJour?.[jourIso(maintenant)] ?? null;
  if (s?.ferme) {
    const pourquoi = s.ferme.raison === 'pannes-de-suite' ? `${pannesAvantArret} pannes de suite, la dernière : ${NATURES_365[s.ferme.nature] ?? s.ferme.nature}` : NATURES_365[s.ferme.nature] ?? s.ferme.nature;
    return { etat: 'en-panne', raison: `client fermé le ${s.ferme.le} : ${pourquoi}${s.ferme.statut ? ` (${s.ferme.statut})` : ''}${s.ferme.pasAvant ? ` ; pas de réouverture avant le ${s.ferme.pasAvant}` : ''}` };
  }
  if ((s?.erreursDeSuite ?? 0) >= pannesAvantArret) return { etat: 'en-panne', raison: `${s.erreursDeSuite} appels en échec de suite (${NATURES_365[s.derniereErreur?.nature] ?? 'échec'})` };
  if (duJour && (duJour.refus?.budget ?? 0) > 0) return { etat: 'a-surveiller', raison: `budget du jour atteint (${duJour.requetes} requêtes sur ${s.budgetParJour})` };
  if ((s?.erreursDeSuite ?? 0) > 0) return { etat: 'a-surveiller', raison: `${s.erreursDeSuite} appel(s) en échec de suite, le dernier le ${s.derniereErreur?.le ?? '?'}` };
  if (s?.derniereReussite) return { etat: 'ok', raison: null };
  return { etat: 'inconnu', raison: 'aucune réponse notée' };
}

// ---------------------------------------------------------------------------
// Le client
// ---------------------------------------------------------------------------

const HORLOGE_REELLE = Object.freeze({
  maintenant: () => Date.now(),
  attendre: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
});

function natureDuStatut(statut) {
  if (statut === 401 || statut === 403) return 'acces-refuse';
  if (statut === 429) return 'limite';
  if (statut >= 500) return 'serveur';
  if (statut === 404) return 'introuvable';
  if (statut >= 400) return 'refus';
  return 'autre';
}

/**
 * Un client 365Scores, avec SA file. Options : `fetchImpl` (le fetch, injecté par les essais), `pauseMs` (1000),
 * `budgetParJour` (3000), `fichierSante` (chemin de sante-365.json ; null = jamais écrit), `horloge`
 * ({ maintenant(), attendre(ms) }, injectée par les essais), `santeLue` (le contenu d'un sante-365.json déjà lu, à
 * la place du fichier : essais) ; et `delaiMs`, `delaiHistoriqueMs`, `repriseMs`, `pannesAvantArret`, `fenetreJours`,
 * `fenetresMax`, `pagesMax`, `ecritureSanteMs`, `joursGardes` (REGLAGES_365).
 */
export function creerClient365(options = {}) {
  const r = { ...REGLAGES_365 };
  for (const cle of Object.keys(REGLAGES_365)) if (Number.isFinite(options[cle])) r[cle] = options[cle];
  if (!(r.fenetreJours >= 1 && r.fenetreJours <= 14)) throw new Error('fenetreJours : de 1 à 14 jours (six mois rendent 0 match sans erreur)');
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const horloge = options.horloge ?? HORLOGE_REELLE;
  const fichierSante = options.fichierSante ?? null;

  let sante = santeNeuve(horloge.maintenant(), r.budgetParJour);
  if (options.santeLue !== undefined) {
    // Le contenu d'un sante-365.json déjà lu (les essais : aucun fichier lu ni écrit).
    sante = reprendreSante365(options.santeLue, { maintenant: horloge.maintenant(), budgetParJour: r.budgetParJour, joursGardes: r.joursGardes, reouvertureMs: r.reouvertureMs });
  } else if (fichierSante) {
    try {
      sante = reprendreSante365(readJsonFile(fichierSante, null), { maintenant: horloge.maintenant(), budgetParJour: r.budgetParJour, joursGardes: r.joursGardes, reouvertureMs: r.reouvertureMs });
    } catch (error) {
      // Illisible : on repart de zéro, et on le dit (jamais pris pour un fichier vide en silence).
      sante.lectureDuFichier = `illisible au démarrage : ${String(error?.message ?? error).slice(0, 160)}`;
    }
  }

  let file = Promise.resolve();
  let finPrecedente = null;
  let derniereEcriture = -Infinity;

  const le = () => new Date(horloge.maintenant()).toISOString();
  const aujourdhui = () => jourIso(horloge.maintenant());
  const typeDe = (type) => (sante.parType[type] ??= typeVide());
  function jourDe() {
    const j = aujourdhui();
    if (!sante.parJour[j]) {
      sante.parJour[j] = jourVide();
      const garder = Object.keys(sante.parJour).sort().slice(-r.joursGardes);
      sante.parJour = Object.fromEntries(garder.map((k) => [k, sante.parJour[k]]));
    }
    return sante.parJour[j];
  }
  const requetesDuJour = () => sante.parJour[aujourdhui()]?.requetes ?? 0;

  function noterRequete(type, redemande) {
    const t = typeDe(type);
    const j = jourDe();
    sante.requetes++;
    t.requetes++;
    j.requetes++;
    j.parType[type] = (j.parType[type] ?? 0) + 1;
    if (redemande) {
      sante.redemandes++;
      t.redemandes++;
      j.redemandes++;
    }
  }
  function noterReussite(type) {
    const quand = le();
    const t = typeDe(type);
    sante.reussites++;
    sante.erreursDeSuite = 0;
    sante.pannesDeSuite = 0;
    sante.derniereReussite = quand;
    t.reussites++;
    t.erreursDeSuite = 0;
    t.derniereReussite = quand;
    jourDe().reussites++;
  }
  function noterEchec(type, erreur) {
    const e = { le: le(), type, nature: erreur.nature, statut: erreur.statut ?? null, message: String(erreur.message ?? '').slice(0, 200) };
    const t = typeDe(type);
    sante.echecs++;
    sante.erreursDeSuite++;
    sante.derniereErreur = e;
    t.echecs++;
    t.erreursDeSuite++;
    t.derniereErreur = e;
    jourDe().echecs++;
    if (PANNES.has(erreur.nature)) sante.pannesDeSuite++;
    if (FERMANTES.has(erreur.nature)) fermer(e, erreur.nature);
    else if (sante.pannesDeSuite >= r.pannesAvantArret && !sante.ferme) fermer({ ...e, message: `${sante.pannesDeSuite} pannes de suite ; la dernière : ${e.message}` }, 'pannes-de-suite');
  }
  /** `raison` : 'acces-refuse' (401/403), 'limite' (429) ou 'pannes-de-suite' (K pannes). */
  function fermer(e, raison) {
    sante.ferme = FERMANTES.has(raison) ? fermetureSurRefus({ ...e, raison }, r.reouvertureMs) : { le: e.le, raison, type: e.type, nature: e.nature, statut: e.statut ?? null, message: e.message };
    ecrireSiDu(true);
  }
  /** Un refus SANS requête : compté à part, jamais une erreur de la source. */
  function refuser(nature, type, message, extra = {}) {
    const j = jourDe();
    const premierBudget = nature === 'budget' && !(j.refus.budget > 0);
    sante.refus[nature] = (sante.refus[nature] ?? 0) + 1;
    j.refus[nature] = (j.refus[nature] ?? 0) + 1;
    sante.dernierRefus = { le: le(), type, nature, message: String(message).slice(0, 200) };
    if (premierBudget) ecrireSiDu(true);
    return new Erreur365(nature, message, { type, ...extra });
  }

  function aEcrire() {
    const { etat, raison } = etatDeLaSante365(sante, { maintenant: horloge.maintenant(), pannesAvantArret: r.pannesAvantArret });
    return JSON.parse(JSON.stringify({ ...sante, etat, raison }));
  }
  /** Écrit sante-365.json maintenant (fin de passe). Ne lève jamais. */
  function enregistrerSante() {
    if (!fichierSante) return { ecrit: false, fichier: null, raison: 'aucun fichier de santé (fichierSante null)' };
    try {
      let avant = null;
      try {
        avant = readJsonFile(fichierSante, null);
      } catch {
        avant = null;
      }
      const etat = aEcrire();
      writeJsonAtomic(fichierSante, {
        ...etat,
        enregistreLe: le(),
        pid: process.pid,
        derniereReussite: plusRecent(etat.derniereReussite, avant?.derniereReussite ?? null),
        derniereErreur: etat.derniereErreur ?? avant?.derniereErreur ?? null,
        dernierMatin: etat.dernierMatin ?? avant?.dernierMatin ?? null
      });
      derniereEcriture = horloge.maintenant();
      return { ecrit: true, fichier: fichierSante };
    } catch (error) {
      return { ecrit: false, fichier: fichierSante, erreur: String(error?.message ?? error) };
    }
  }
  function ecrireSiDu(forcer) {
    if (!fichierSante) return;
    if (forcer || horloge.maintenant() - derniereEcriture >= r.ecritureSanteMs) enregistrerSante();
  }

  /** La file : chaque tâche commence après la fin de la précédente, réussie ou non. */
  function dansLaFile(tache) {
    const tour = file.then(tache);
    file = tour.then(
      () => undefined,
      () => undefined
    );
    return tour;
  }

  /** UNE requête HTTP. Ne lève jamais : rend { ok, statut, payload | nature, message }. */
  async function uneRequete(url, delai) {
    const controle = new AbortController();
    const minuterie = setTimeout(() => controle.abort(), delai);
    try {
      const reponse = await fetchImpl(url, { method: 'GET', headers: { ...ENTETES_365 }, signal: controle.signal });
      const statut = Number(reponse?.status);
      if (!reponse?.ok) {
        let extrait = '';
        try {
          extrait = String(await reponse.text()).replace(/\s+/g, ' ').slice(0, 120);
        } catch {
          extrait = '';
        }
        return { ok: false, statut, nature: natureDuStatut(statut), message: `HTTP ${statut}${extrait ? ` : ${extrait}` : ''}` };
      }
      const texte = await reponse.text();
      try {
        return { ok: true, statut, payload: JSON.parse(texte), octets: texte.length };
      } catch {
        return { ok: false, statut, nature: 'illisible', message: `réponse illisible (pas du JSON, ${texte.length} caractères)` };
      }
    } catch (error) {
      if (controle.signal.aborted) return { ok: false, statut: null, nature: 'reseau', message: `pas de réponse en ${Math.round(delai / 1000)} s (délai dépassé)` };
      return { ok: false, statut: null, nature: 'reseau', message: `réseau : ${String(error?.message ?? error).slice(0, 160)}` };
    } finally {
      clearTimeout(minuterie);
    }
  }

  /**
   * Un échange complet (une requête, au plus une redemande), dans la file. `valider(payload)` rend null si la réponse
   * convient, sinon { nature, message } : l'échange est alors un échec, sans redemande. `redemande` faux : aucune
   * redemande, même sur 5xx ou réseau (un appelant à qui il ne reste qu'une requête, lot A2). Rend { payload, requetes, url }.
   */
  function echange({ type, url, delai = r.delaiMs, valider = null, redemande = true }) {
    return dansLaFile(async () => {
      let premiere = null;
      let requetes = 0;
      for (let essai = 0; essai < 2; essai++) {
        const refus = sante.ferme ? 'ferme' : requetesDuJour() >= r.budgetParJour ? 'budget' : null;
        if (refus) {
          const message =
            refus === 'ferme'
              ? `client 365Scores fermé depuis le ${sante.ferme.le} (${NATURES_365[sante.ferme.nature] ?? sante.ferme.nature}) : aucune requête jusqu'à la passe suivante`
              : `budget du jour UTC atteint (${requetesDuJour()} requêtes sur ${r.budgetParJour}) : aucune requête ; journée à rendre en échec`;
          if (premiere) {
            // La redemande n'a pas pu partir : l'appel est en échec sur sa première réponse.
            noterEchec(type, premiere);
            throw refuser(refus, type, `${message} (première réponse : ${premiere.message})`, { url, requetes });
          }
          throw refuser(refus, type, message, { url, requetes });
        }
        let attente = finPrecedente === null ? 0 : finPrecedente + r.pauseMs - horloge.maintenant();
        if (premiere) attente = Math.max(attente, premiere.finLe + r.repriseMs - horloge.maintenant());
        if (attente > 0) await horloge.attendre(attente);
        noterRequete(type, essai > 0);
        requetes++;
        let lu;
        try {
          lu = await uneRequete(url, delai);
        } finally {
          finPrecedente = horloge.maintenant();
        }
        if (lu.ok) {
          const probleme = valider ? valider(lu.payload) : null;
          if (!probleme) {
            noterReussite(type);
            ecrireSiDu(false);
            return { payload: lu.payload, requetes, url };
          }
          const erreur = new Erreur365(probleme.nature, probleme.message, { type, statut: lu.statut, url, requetes });
          noterEchec(type, erreur);
          ecrireSiDu(false);
          throw erreur;
        }
        const erreur = new Erreur365(lu.nature, lu.message, { type, statut: lu.statut, url, requetes });
        if (REDEMANDABLES.has(lu.nature) && essai === 0 && redemande) {
          premiere = Object.assign(erreur, { finLe: finPrecedente });
          continue;
        }
        noterEchec(type, erreur);
        ecrireSiDu(false);
        throw erreur;
      }
      throw new Erreur365('autre', 'échange sans issue', { type, url, requetes });
    });
  }

  /** Un refus de paramètre, sans requête. */
  const mauvais = (type, message) => refuser('parametre', type, message);

  // --------------------------------------------------------------- jour

  /**
   * Tous les matchs d'UN jour UTC (`games/?sports=1&startDate=JJ/MM/AAAA&endDate=JJ/MM/AAAA`), journée coupée relue
   * pour son matin (piège 1). Options : `exigerComplet` (vrai : une journée dont le matin manque lève « incomplet » ;
   * faux : rendue avec `complet: false`), `videPermis` (faux : une liste vide lève « vide » — aucun match de football
   * dans le monde un jour donné n'est pas plausible ; vrai pour une journée lointaine). Rend { date, games,
   * competitions, competitors, countries, urls, requetes, coupe, heureDeCoupe, fuseauDuMatin, ajoutesDuMatin,
   * decalageDuMatin (le décalage que la source a rendu pour le matin), complet, erreurMatin, horsDuJour, parStatut,
   * finisSansScore }. Le matin est accepté si son décalage rendu est unique et si sa journée locale couvre le trou de
   * minuit UTC au premier match de la liste UTC (ajout de l'orchestrateur du 03/12/2026 : Etc/GMT-12 rendu en +13:00).
   */
  async function jour(date, { exigerComplet = true, videPermis = false } = {}) {
    if (!dateValide(date)) throw mauvais('jour', `date illisible : ${date} (attendu AAAA-MM-JJ)`);
    const maintenant = horloge.maintenant();
    const premierJour = premierJourDisponible(maintenant);
    if (date < premierJour) throw refuser('hors-archive', 'jour', `${date} : avant le ${premierJour}, 365Scores rend une liste vide sans erreur (deux ans glissants) ; aucune requête`);
    const delai = date < decaler(jourIso(maintenant), -1) ? r.delaiHistoriqueMs : r.delaiMs;
    const url = urls365.jour(date);
    let requetes = 0;
    const lu = await echange({
      type: 'jour',
      url,
      delai,
      valider: (p) => {
        if (!estObjet(p)) return { nature: 'forme', message: `liste du ${date} : la réponse n’est pas un objet JSON` };
        const g = Array.isArray(p.games) ? p.games : [];
        if (!g.length) return videPermis ? null : { nature: 'vide', message: `liste du ${date} vide (aucun match de football ce jour-là : pas plausible ; réponse de ${Array.isArray(p.games) ? 'tableau vide' : 'forme vide, sans « games »'})` };
        return horsUtc(g, `liste du ${date}`);
      }
    });
    requetes += lu.requetes;
    const p = lu.payload;
    const brut = Array.isArray(p.games) ? p.games : [];
    const games = brut.filter((g) => jourUtcDe(g) === date);
    const sortie = {
      date,
      games,
      competitions: fusionnerParId([], p.competitions),
      competitors: fusionnerParId([], p.competitors),
      countries: fusionnerParId([], p.countries),
      urls: [url],
      requetes,
      coupe: false,
      heureDeCoupe: null,
      fuseauDuMatin: null,
      ajoutesDuMatin: 0,
      decalageDuMatin: null,
      complet: true,
      erreurMatin: null,
      horsDuJour: brut.length - games.length
    };
    const heure = heureDeCoupe(p, date);
    if (heure !== null) {
      sortie.coupe = true;
      sortie.heureDeCoupe = heure;
      const choix = fuseauDuMatin(heure);
      if (!choix) sortie.erreurMatin = `journée coupée avant ${heure} h UTC : aucun fuseau vérifié ne couvre ce matin`;
      else {
        sortie.fuseauDuMatin = choix.fuseau;
        const urlMatin = urls365.jour(date, choix.fuseau);
        // Le trou à couvrir : de minuit UTC au premier match de la liste UTC (celui qu'a vu heureDeCoupe).
        const minuit = Date.parse(`${date}T00:00:00Z`);
        const premierUtc = Math.min(...brut.map((x) => Date.parse(x?.startTime ?? '')).filter(Number.isFinite));
        const hm = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
        let vu = null; // ce que le matin a rendu : { rendu, fenetre, accepte }
        try {
          const matin = await echange({
            type: 'jour',
            url: urlMatin,
            delai,
            valider: (m) => {
              if (!estObjet(m) || !Array.isArray(m.games) || !m.games.length) return { nature: 'vide', message: `matin du ${date} (${choix.fuseau}) : réponse vide` };
              const d = decalagesDe(m.games);
              // Ajout de l'orchestrateur (03/12/2026 vers 04:30) : le décalage RENDU est accepté s'il est unique et si sa
              // journée locale couvre, en UTC, le trou [minuit UTC, premier match de la liste UTC). Un matin rendu en
              // +00:00 reste « mal compris » : la source a remplacé le fuseau par UTC (piège connu), c'est la liste coupée.
              const rendu = [...d].join(', ');
              const fenetre = d.size === 1 && !d.has('+00:00') ? journeeLocaleEnUtc(date, rendu) : null;
              const accepte = Boolean(fenetre && fenetre.debut <= minuit && fenetre.fin >= premierUtc);
              vu = { rendu, fenetre, accepte };
              if (!accepte) {
                const pourquoi = fenetre ? ` : sa journée locale (${hm(fenetre.debut)} à ${hm(fenetre.fin)} UTC) ne couvre pas le trou (${hm(minuit)} à ${hm(premierUtc)} UTC)` : '';
                return { nature: 'forme', message: `fuseau ${choix.fuseau} mal compris par 365Scores (décalage rendu : ${rendu || 'aucun'} ; attendu ${choix.decalage})${pourquoi}` };
              }
              const premier = Math.min(...m.games.map((x) => Date.parse(x?.startTime ?? '')).filter(Number.isFinite));
              if (m.games.length >= SEUIL_COUPE && premier >= Date.parse(`${date}T01:00:00Z`)) return { nature: 'incomplet', message: `matin du ${date} encore coupé (rien avant ${new Date(premier).toISOString().slice(11, 16)} UTC)` };
              return null;
            }
          });
          requetes += matin.requetes;
          sortie.urls.push(urlMatin);
          const vus = new Set(games.map((g) => g?.id));
          for (const g of matin.payload.games) {
            if (jourUtcDe(g) !== date || vus.has(g?.id)) continue;
            vus.add(g?.id);
            // Remis à l'heure UTC : l'appelant lit `startTime` comme partout ailleurs (« …+00:00 »).
            games.push({ ...g, startTime: heureUtc(Date.parse(g.startTime)), startTimeLu: g.startTime });
            sortie.ajoutesDuMatin++;
          }
          fusionnerParId(sortie.competitions, matin.payload.competitions);
          fusionnerParId(sortie.competitors, matin.payload.competitors);
          fusionnerParId(sortie.countries, matin.payload.countries);
        } catch (error) {
          if (!(error instanceof Erreur365)) throw error;
          requetes += error.requetes ?? 0;
          // Fermé, budget, accès refusé ou limite : la journée n'est pas lisible, et l'appelant doit le voir tel quel.
          if (error.sansRequete || FERMANTES.has(error.nature)) throw Object.assign(error, { partiel: { ...sortie, requetes, complet: false } });
          sortie.erreurMatin = `matin (avant ${heure} h UTC) non relu : ${error.message}`;
        } finally {
          // Le décalage rendu, gardé dans la sortie et dans la santé (ajout de l'orchestrateur), qu'il soit accepté ou non.
          if (vu) {
            sortie.decalageDuMatin = vu.rendu || null;
            sante.dernierMatin = { le: le(), date, fuseau: choix.fuseau, attendu: choix.decalage, rendu: vu.rendu || null, accepte: vu.accepte, fenetre: vu.fenetre ? { debut: new Date(vu.fenetre.debut).toISOString(), fin: new Date(vu.fenetre.fin).toISOString() } : null };
          }
        }
      }
    }
    sortie.requetes = requetes;
    sortie.complet = !sortie.erreurMatin;
    Object.assign(sortie, resumeDesStatuts(games));
    if (!sortie.complet && exigerComplet) {
      throw new Erreur365('incomplet', `liste du ${date} incomplète : ${sortie.erreurMatin}`, { type: 'jour', url, requetes, partiel: sortie });
    }
    return sortie;
  }

  // --------------------------------------------------------------- calendrier

  /**
   * Le calendrier d'une compétition de `depuis` à `jusqua` (dates UTC comprises), par fenêtres de `fenetreJours` (14)
   * au plus. `attendus` (OBLIGATOIRE, [] permis) : les dates (« AAAA-MM-JJ », ou heures ISO) des rencontres que le
   * calendrier gardé attend dans la plage. Une fenêtre VIDE qui en contient au moins une lève « vide » (piège 5) ; une
   * fenêtre vide sans attendu est rendue telle quelle (`matchs: 0`). La première fenêtre en échec arrête la lecture :
   * l'erreur porte `partiel` (les fenêtres lues). Rend { competitionId, depuis, jusqua, fenetres: [{ debut, fin, matchs,
   * attendus }], games, competitions, competitors, urls, requetes, parStatut, finisSansScore }.
   */
  async function calendrier(competitionId, { depuis, jusqua, attendus } = {}) {
    if (!idValide(competitionId)) throw mauvais('calendrier', `competitionId illisible : ${competitionId}`);
    if (!dateValide(depuis) || !dateValide(jusqua) || depuis > jusqua) throw mauvais('calendrier', `plage illisible : ${depuis} → ${jusqua}`);
    if (!Array.isArray(attendus)) {
      throw mauvais('calendrier', 'attendus manquant : la liste des dates que le calendrier gardé attend (vide si aucune) est obligatoire — sans elle, une fenêtre vide ne se distingue pas d’un refus muet');
    }
    const fenetres = fenetres365(depuis, jusqua, r.fenetreJours);
    if (fenetres.length > r.fenetresMax) throw mauvais('calendrier', `${fenetres.length} fenêtres de ${r.fenetreJours} jours : plus que ${r.fenetresMax}`);
    const jours = joursAttendus(attendus);
    const sortie = { competitionId: Number(competitionId), depuis, jusqua, fenetres: [], games: [], competitions: [], competitors: [], urls: [], requetes: 0 };
    const vus = new Set();
    for (const f of fenetres) {
      const n = jours.filter((d) => d >= f.debut && d <= f.fin).length;
      const url = urls365.calendrier(competitionId, f.debut, f.fin);
      let lu;
      try {
        lu = await echange({
          type: 'calendrier',
          url,
          valider: (p) => {
            if (!estObjet(p)) return { nature: 'forme', message: `fenêtre du ${f.debut} au ${f.fin} : la réponse n’est pas un objet JSON` };
            const g = Array.isArray(p.games) ? p.games : [];
            if (!g.length) {
              return n > 0
                ? { nature: 'vide', message: `fenêtre du ${f.debut} au ${f.fin} (compétition ${competitionId}) : réponse vide là où le calendrier gardé attend ${n} match(s) — une erreur, pas « rien »` }
                : null;
            }
            return horsUtc(g, `fenêtre du ${f.debut} au ${f.fin}`);
          }
        });
      } catch (error) {
        if (error instanceof Erreur365) {
          sortie.requetes += error.requetes ?? 0;
          error.partiel = { ...sortie, ...resumeDesStatuts(sortie.games), fenetreEnEchec: { debut: f.debut, fin: f.fin, attendus: n } };
        }
        throw error;
      }
      sortie.requetes += lu.requetes;
      sortie.urls.push(url);
      const g = Array.isArray(lu.payload.games) ? lu.payload.games : [];
      let matchs = 0;
      for (const x of g) {
        if (vus.has(x?.id)) continue;
        vus.add(x?.id);
        sortie.games.push(x);
        matchs++;
      }
      fusionnerParId(sortie.competitions, lu.payload.competitions);
      fusionnerParId(sortie.competitors, lu.payload.competitors);
      sortie.fenetres.push({ debut: f.debut, fin: f.fin, matchs, attendus: n });
    }
    return Object.assign(sortie, resumeDesStatuts(sortie.games));
  }

  // --------------------------------------------------------------- pages

  /**
   * Une liste par pages : la première adresse, puis les liens `paging` de la source (vérifiés). Une réponse sans match
   * (la forme de 104 octets, sans « games ») est la FIN NORMALE de la liste — au bout de l'historique d'un an, ou d'une
   * saison finie — jamais une erreur. `fin` : 'fin-de-liste' | 'borne' | 'sans-lien' | 'pages-max' ; `complet` est faux
   * seulement pour 'pages-max'.
   */
  async function parPages({ type, competitionId, premiere, cleLien, direction, depasse, pagesMax }) {
    const sortie = { competitionId: Number(competitionId), games: [], competitions: [], competitors: [], pages: 0, fin: null, complet: true, plusAncien: null, plusRecent: null, urls: [], requetes: 0 };
    const vus = new Set();
    const vuesUrls = new Set();
    let url = premiere;
    for (;;) {
      if (sortie.pages >= pagesMax) {
        sortie.fin = 'pages-max';
        sortie.complet = false;
        break;
      }
      vuesUrls.add(url);
      let lu;
      try {
        lu = await echange({
          type,
          url,
          valider: (p) => {
            const n = sortie.pages + 1;
            if (!estObjet(p)) return { nature: 'forme', message: `page ${n} : la réponse n’est pas un objet JSON` };
            if (p.games !== undefined && !Array.isArray(p.games)) return { nature: 'forme', message: `page ${n} : « games » n’est pas un tableau` };
            const g = Array.isArray(p.games) ? p.games : [];
            const utc = horsUtc(g, `page ${n}`);
            if (utc || !g.length) return utc;
            // Le lien de la page suivante n'est lu que si la borne n'est pas atteinte : il doit être celui attendu.
            if (g.some((x) => {
              const d = jourUtcDe(x);
              return d && depasse(d);
            })) return null;
            const lien = p?.paging?.[cleLien];
            if (lien === undefined || lien === null || lien === '') return null;
            const suivante = lienDePage365(lien, competitionId, direction);
            if (!suivante) return { nature: 'forme', message: `page ${n} : lien « ${cleLien} » inattendu : ${String(lien).slice(0, 160)}` };
            if (vuesUrls.has(suivante)) return { nature: 'forme', message: `page ${n} : lien « ${cleLien} » déjà lu (boucle) : ${String(lien).slice(0, 160)}` };
            return null;
          }
        });
      } catch (error) {
        if (error instanceof Erreur365) {
          sortie.requetes += error.requetes ?? 0;
          error.partiel = { ...sortie, complet: false, ...resumeDesStatuts(sortie.games) };
        }
        throw error;
      }
      sortie.requetes += lu.requetes;
      sortie.pages++;
      sortie.urls.push(url);
      const g = Array.isArray(lu.payload.games) ? lu.payload.games : [];
      if (!g.length) {
        sortie.fin = 'fin-de-liste';
        break;
      }
      let horsBorne = false;
      for (const x of g) {
        const d = jourUtcDe(x);
        if (d && depasse(d)) {
          horsBorne = true;
          continue;
        }
        if (vus.has(x?.id)) continue;
        vus.add(x?.id);
        sortie.games.push(x);
        if (d && (!sortie.plusAncien || d < sortie.plusAncien)) sortie.plusAncien = d;
        if (d && (!sortie.plusRecent || d > sortie.plusRecent)) sortie.plusRecent = d;
      }
      fusionnerParId(sortie.competitions, lu.payload.competitions);
      fusionnerParId(sortie.competitors, lu.payload.competitors);
      if (horsBorne) {
        sortie.fin = 'borne';
        break;
      }
      const lien = lu.payload?.paging?.[cleLien];
      if (lien === undefined || lien === null || lien === '') {
        sortie.fin = 'sans-lien';
        break;
      }
      // Déjà vérifié dans `valider` : même compétition, même sens, jamais une page déjà lue.
      url = lienDePage365(lien, competitionId, direction);
    }
    return Object.assign(sortie, resumeDesStatuts(sortie.games));
  }

  /**
   * Les résultats d'une compétition (`games/results/`, puis les pages précédentes), du plus récent au plus ancien,
   * jusqu'à `depuis` (date UTC comprise ; sans `depuis`, jusqu'au bout de ce que sert 365Scores : un an environ).
   */
  async function resultats(competitionId, { depuis = null, pagesMax = r.pagesMax } = {}) {
    if (!idValide(competitionId)) throw mauvais('resultats', `competitionId illisible : ${competitionId}`);
    if (depuis !== null && !dateValide(depuis)) throw mauvais('resultats', `depuis illisible : ${depuis}`);
    return parPages({ type: 'resultats', competitionId, premiere: urls365.resultats(competitionId), cleLien: 'previousPage', direction: -1, depasse: (d) => depuis !== null && d < depuis, pagesMax });
  }

  /** Les matchs à venir d'une compétition (`games/fixtures/`, puis les pages suivantes), jusqu'à `jusqua` si donné. */
  async function aVenir(competitionId, { jusqua = null, pagesMax = r.pagesMax } = {}) {
    if (!idValide(competitionId)) throw mauvais('aVenir', `competitionId illisible : ${competitionId}`);
    if (jusqua !== null && !dateValide(jusqua)) throw mauvais('aVenir', `jusqua illisible : ${jusqua}`);
    return parPages({ type: 'aVenir', competitionId, premiere: urls365.aVenir(competitionId), cleLien: 'nextPage', direction: 1, depasse: (d) => jusqua !== null && d > jusqua, pagesMax });
  }

  // --------------------------------------------------------------- un match, un classement

  /** La feuille d'UN match (`game/?gameId=`). Rend { gameId, url, requetes, donnees } ; donnees.game est contrôlé. */
  async function feuille(gameId) {
    if (!idValide(gameId)) throw mauvais('feuille', `gameId illisible : ${gameId}`);
    const url = urls365.feuille(gameId);
    const lu = await echange({
      type: 'feuille',
      url,
      valider: (p) => {
        if (!estObjet(p)) return { nature: 'forme', message: `feuille ${gameId} : la réponse n’est pas un objet JSON` };
        // Un identifiant inconnu : 365Scores répond 200, 85 octets, sans « game » (relevé du 02/12, gameId=1).
        if (p.game === undefined || p.game === null) return { nature: 'introuvable', message: `feuille ${gameId} : aucun match rendu (réponse 200 sans « game » : identifiant inconnu de 365Scores)` };
        if (!estObjet(p.game)) return { nature: 'forme', message: `feuille ${gameId} : « game » n’est pas un objet` };
        if (Number(p.game.id) !== Number(gameId)) return { nature: 'forme', message: `feuille ${gameId} : réponse d’un autre match (${p.game.id})` };
        return null;
      }
    });
    return { gameId: Number(gameId), url, requetes: lu.requetes, donnees: lu.payload };
  }

  /**
   * Les statistiques d'UN match (`game/stats/?games=`) : une requête à plusieurs matchs ne rend que le premier (piège 7).
   * Rend { gameId, url, requetes, donnees } ; une réponse sans statistique lève « vide ».
   */
  async function statistiques(gameId) {
    if (!idValide(gameId)) throw mauvais('statistiques', `gameId illisible : ${gameId}`);
    const url = urls365.statistiques(gameId);
    const lu = await echange({
      type: 'statistiques',
      url,
      valider: (p) => {
        if (!estObjet(p)) return { nature: 'forme', message: `statistiques ${gameId} : la réponse n’est pas un objet JSON` };
        if (Array.isArray(p.games) && p.games.length && !p.games.some((g) => Number(g?.id) === Number(gameId))) {
          return { nature: 'forme', message: `statistiques ${gameId} : réponse d’un autre match (${p.games.map((g) => g?.id).join(', ')})` };
        }
        if (!Array.isArray(p.statistics) || !p.statistics.length) return { nature: 'vide', message: `statistiques ${gameId} : aucune statistique` };
        return null;
      }
    });
    return { gameId: Number(gameId), url, requetes: lu.requetes, donnees: lu.payload };
  }

  /** Le classement d'une compétition (`standings/?competitions=`). Rend { competitionId, url, requetes, donnees } ; vide → « vide ». */
  async function classement(competitionId) {
    if (!idValide(competitionId)) throw mauvais('classement', `competitionId illisible : ${competitionId}`);
    const url = urls365.classement(competitionId);
    const lu = await echange({
      type: 'classement',
      url,
      valider: (p) => {
        if (!estObjet(p)) return { nature: 'forme', message: `classement ${competitionId} : la réponse n’est pas un objet JSON` };
        const tables = Array.isArray(p.standings) ? p.standings : [];
        if (!tables.some((s) => Array.isArray(s?.rows) && s.rows.length)) return { nature: 'vide', message: `classement ${competitionId} : aucune rangée` };
        return null;
      }
    });
    return { competitionId: Number(competitionId), url, requetes: lu.requetes, donnees: lu.payload };
  }
  // [365, séance 1 : ajout pur, début]

  /**
   * Lot D-2a (14/12/2026, conception D v2 § 2.6) : une VUE du classement (`standings/?competitions=…&type=`), 2 = domicile,
   * 3 = extérieur. Même type de santé (« classement » : le plafond du jour de l'étape D la compte) et même contrôle que la
   * générale. Rend { competitionId, type, url, requetes, donnees } ; vide → « vide ». Un identifiant illisible, ou un type
   * autre que 2 ou 3 : « parametre », SANS requête.
   */
  async function classementVue(competitionId, type) {
    if (!idValide(competitionId)) throw mauvais('classementVue', `competitionId illisible : ${competitionId}`);
    if (type !== 2 && type !== 3) throw mauvais('classementVue', `type de vue illisible : ${type} (2 domicile, 3 extérieur)`);
    const url = urls365.classementVue(competitionId, type);
    const lu = await echange({
      type: 'classement',
      url,
      valider: (p) => {
        if (!estObjet(p)) return { nature: 'forme', message: `classement ${competitionId} (vue ${type}) : la réponse n’est pas un objet JSON` };
        const tables = Array.isArray(p.standings) ? p.standings : [];
        if (!tables.some((s) => Array.isArray(s?.rows) && s.rows.length)) return { nature: 'vide', message: `classement ${competitionId} (vue ${type}) : aucune rangée` };
        return null;
      }
    });
    return { competitionId: Number(competitionId), type, url, requetes: lu.requetes, donnees: lu.payload };
  }
  // [365, séance 1 : ajout pur, fin]

  // --------------------------------------------------------------- cotes (lot A2)

  /**
   * Une liste de COTES demandée par scores365Odds.js (lot A2, annexe H.4) : la même file, le même budget du jour UTC, la
   * même fermeture et les mêmes règles que tout le client — un 401, 403 ou 429 reçu ici ferme 365Scores pour toutes les
   * étapes, et une fermeture posée ailleurs (feuille, liste, classement) rend aussitôt une Erreur365 « ferme », sans
   * requête. `url` : une adresse de webws.365scores.com bâtie par scores365Odds.js (appTypeId=1 : son piège 1).
   * `delai` : 20 s par défaut, 75 s pour une journée passée. `redemande` : faux quand l'appelant n'a plus qu'une requête
   * permise. Rend { url, requetes, donnees } ; une réponse qui n'est pas un objet JSON lève « forme ».
   */
  async function cotes(url, { delai = r.delaiMs, redemande = true } = {}) {
    if (typeof url !== 'string' || !url.startsWith(`${ORIGINE_365}/`)) throw mauvais('cotes', `adresse hors de 365Scores : ${String(url).slice(0, 120)}`);
    const lu = await echange({
      type: 'cotes',
      url,
      delai: Number.isFinite(delai) && delai > 0 ? delai : r.delaiMs,
      redemande: redemande !== false,
      valider: (p) => (estObjet(p) ? null : { nature: 'forme', message: 'cotes : la réponse n’est pas un objet JSON' })
    });
    return { url, requetes: lu.requetes, donnees: lu.payload };
  }

  // --------------------------------------------------------------- état

  /** Où en est le client : fermé ou non, budget du jour, séries d'échecs, état (mots de sourceHealth.js). */
  function etat() {
    const maintenant = horloge.maintenant();
    const s = etatDeLaSante365(sante, { maintenant, pannesAvantArret: r.pannesAvantArret });
    return {
      ...s,
      ferme: sante.ferme ? { ...sante.ferme } : null,
      jourUtc: jourIso(maintenant),
      budgetParJour: r.budgetParJour,
      requetesDuJour: requetesDuJour(),
      restantDuJour: Math.max(0, r.budgetParJour - requetesDuJour()),
      erreursDeSuite: sante.erreursDeSuite,
      pannesDeSuite: sante.pannesDeSuite
    };
  }

  /**
   * Rouvre le client (début d'une nouvelle passe). Rend la fermeture levée, ou null. Une fermeture sur refus (401, 403,
   * 429) de moins de `reouvertureMs` (180 min) n'est PAS levée, passe manuelle comprise (lot 0, G.1 question 3) : null,
   * et le client reste fermé (`etat().ferme.pasAvant` dit jusqu'à quand). Une fermeture après K pannes est levée.
   */
  function rouvrir() {
    const avant = sante.ferme;
    if (avant && FERMANTES.has(avant.raison) && !(horloge.maintenant() - Date.parse(avant.le) >= r.reouvertureMs)) return null;
    sante.ferme = null;
    sante.pannesDeSuite = 0;
    return avant;
  }

  return {
    jour,
    calendrier,
    resultats,
    aVenir,
    feuille,
    statistiques,
    classement,
    // [365, séance 1 : ajout pur, début]
    classementVue,
    // [365, séance 1 : ajout pur, fin]
    cotes,
    etat,
    sante: aEcrire,
    rouvrir,
    enregistrerSante,
    reglages: Object.freeze({ ...r })
  };
}

let partage = null;
/**
 * LE client de l'appli (passe et boucles) : une seule file pour tout 365Scores, et sante-365.json dans data/runtime.
 * Créé au premier appel, jamais à l'import.
 */
export function clientPartage365() {
  partage ??= creerClient365({ fichierSante: FICHIER_SANTE_365 });
  return partage;
}

/**
 * Pose LE client partagé (les essais : un client à faux fetch et sans fichier) et rend l'ancien ; `null` : le prochain
 * clientPartage365() en recrée un. Lot A2 : scores365Odds.js lit et pose l'état de ce client-là.
 */
export function poserClientPartage365(client) {
  const avant = partage;
  partage = client ?? null;
  return avant;
}
