/**
 * liveWatch.js — la boucle du direct (étape E du plan ; l'étape 46 y ajoutera le calcul).
 * -----------------------------------------------------------------------
 * UNE seule boucle du direct pour tout le plan. Pendant les matchs en cours
 * des championnats suivis, elle garde un INSTANTANÉ de chaque match au plus
 * toutes les cinq minutes : score, minute, cartons rouges, et les
 * statistiques du moment (xG compris quand FotMob les donne). Sans Claude,
 * sans appel payant.
 *
 * CE QU'ELLE LIT, et à quel rythme (charge FotMob, correction 18 du plan) :
 *   - la LISTE DU JOUR, au plus une fois par minute, partagée avec les autres
 *     boucles (cache d'une minute dans fetchMatchesByDate) — et seulement
 *     quand un match suivi est en cours ou va commencer ; sinon une fois tous
 *     les dix minutes, pour voir les horaires bouger ;
 *   - le DÉTAIL d'un match (fetchLiveDetail) seulement quand il est utile :
 *     instantané dû, pas à la mi-temps, et pour un championnat sans
 *     statistiques un quart d'heure au moins entre deux lectures ;
 *   - au plus `maxDetailsParMinute` détails par minute (6 par défaut). Un
 *     samedi chargé (30 à 60 matchs en même temps), la ROTATION décide :
 *     favoris d'abord (équipes et championnats), puis les matchs où Pierre a
 *     un pronostic ou un pari, puis ceux que le moteur a pronostiqués (gel),
 *     puis les autres ; à rang égal, le détail le plus ancien d'abord. Un
 *     match qui attend son détail plus de trois minutes reçoit un instantané
 *     de la liste seule (score, minute, rouges) : le rythme de cinq minutes
 *     tient toujours.
 *
 * ARRÊT AUTOMATIQUE : cinq erreurs FotMob d'affilée (liste ou détail)
 * suspendent la boucle trente minutes — aucune requête pendant ce temps — et
 * posent une alerte durable (cf. data/enregistreurs/etat.js), levée au
 * premier succès qui suit.
 *
 * ÉCRITURES : jamais ici. Les instantanés partent en file
 * (data/enregistreurs/file.js), écrite par petites tranches quand personne
 * ne tient le verrou d'actualisation — jamais pendant un import.
 *
 * Même interrupteur que l'actualisation (MATCH_STATS_AUTO_REFRESH), donc
 * coupée dans le bac à sable sauf CM_BAC_ACTUALISATION=1 ; plus
 * ENREGISTREURS=false / ENREGISTREURS_DIRECT=false.
 *
 * Pour l'étape 46 : getLiveState() rend le dernier état connu de chaque match
 * en cours, et chaque instantané est gardé dans live_snapshots.
 * -----------------------------------------------------------------------
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchMatchesByDate, fetchLiveDetail } from '../data/providers/fotMobProvider.js';
import { openDb } from '../data/db/matchStatsDb.js';
import { clubDuMagasin } from '../data/db/oddsProfileRead.js';
import { listPredictions } from '../data/repositories/predictionsRepository.js';
import { listBets } from '../data/repositories/betsRepository.js';
import { readJsonFile } from '../utils/atomicJson.js';
import { mettreEnFile } from '../data/enregistreurs/file.js';
import { iso, jourUtc, libelleSuivi, idRencontreValide, pause, JOUR_MS, MINUTE_MS } from '../data/enregistreurs/communs.js';
// ---- étape 46 (début) : les compteurs du partage de la liste du jour (R4 : une copie n'est pas une lecture) ----
import { sharedDayListStats } from '../data/providers/fotMobProvider.js';
// ---- étape 46 (fin) ----
// ---- étape F (début) : le Direct lit 365Scores quand FotMob est fermé aux programmes (conception F-direct v2, § 2.3) ----
import { fotmobOuvert, FotmobFerme } from '../data/sources365/interrupteur.js';
import { prochainCoupDEnvoi365 } from '../data/sources365/heuresDuCoupDEnvoi365.js';
import { gameIdDuDirect365 } from '../data/sources365/direct365.js';
// ---- étape F (fin) ----

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FAVORIS = path.resolve(__dirname, '../../data/runtime/favorites.json');

export const REGLAGES_PAR_DEFAUT = {
  /** Un instantané par match au plus toutes les… (minutes, jamais moins de 5). */
  pasMinutes: 5,
  /** Lectures du détail d'un match, au plus, par minute glissante. */
  maxDetailsParMinute: 6,
  /** Erreurs FotMob d'affilée avant l'arrêt, et durée de l'arrêt. */
  erreursMax: 5,
  suspensionMinutes: 30
};
/** Sans statistiques chez FotMob (couverture réduite) : le détail n'est relu que tous les quarts d'heure. */
const PAS_DETAIL_SANS_STATS_MS = 15 * MINUTE_MS;
/** Au-delà, un match qui attend son détail reçoit un instantané de la liste seule. */
const ATTENTE_DETAIL_MAX_MS = 3 * MINUTE_MS;
/** Hors direct, la liste n'est relue que pour voir bouger les horaires. */
const RELIRE_LISTE_HORS_DIRECT_MS = 10 * MINUTE_MS;
/** Un match « commencé » depuis plus longtemps n'est plus en cours (liste figée, statut oublié chez la source). */
const DIRECT_MAX_MS = 4 * 3_600_000;
/** Un match suivi qui disparaît de la liste est oublié après… */
const OUBLI_MS = 30 * MINUTE_MS;
const PRIORITES_TTL_MS = 10 * MINUTE_MS;
const PAUSE_ENTRE_DETAILS_MS = 250;

/** Rangs de la rotation : plus petit = servi d'abord. */
export const RANGS = { favori: 0, pronostic: 1, moteur: 2, autre: 3 };

/**
 * Les statistiques gardées à chaque instantané (clés de TEAM_STAT_MAP), au
 * format compact { clé: [domicile, extérieur] }. Toutes les garder (25 à 30
 * par équipe) ferait ~1,2 Ko par instantané, ~600 Mo par an au rythme d'une
 * cinquantaine de matchs par jour ; ces treize-là (~0,4 Ko) disent le match :
 * occasions, tirs, corners, possession, cartons. La feuille complète arrive
 * de toute façon après le match (actualisation).
 */
export const STATS_DU_DIRECT = [
  'expected_goals',
  'xgot',
  'big_chances',
  'Total Shots',
  'Shots on Goal',
  'touches_opponent_box',
  'Corner Kicks',
  'Ball Possession',
  'Fouls',
  'Yellow Cards',
  'Red Cards',
  'Offsides',
  'Goalkeeper Saves'
];

function statsCompactes(stats) {
  if (!stats) return null;
  const out = {};
  for (const cle of STATS_DU_DIRECT) {
    const h = stats.home?.[cle];
    const a = stats.away?.[cle];
    if ((h === undefined || h === null) && (a === undefined || a === null)) continue;
    out[cle] = [h ?? null, a ?? null];
  }
  return Object.keys(out).length ? out : null;
}

const suivis = new Map();
const lecturesDetail = [];
const etat = {
  reglages: { ...REGLAGES_PAR_DEFAUT },
  startedAt: null,
  derniereListe: 0,
  prochainCoupDEnvoi: null,
  erreursConsecutives: 0,
  suspenduJusqua: 0,
  erreur: null,
  derniereErreur: null,
  dernierTour: null,
  totaux: { tours: 0, listes: 0, details: 0, instantanes: 0, fins: 0, erreurs: 0, horsPlafond: 0 }
};
let enCours = false;
let timer = null;
let priorites = { at: 0, valeur: null };

/** L'état de la boucle, pour Réglages et l'alerte durable. */
export function getLiveWatchStatus(maintenant = Date.now()) {
  return {
    running: Boolean(timer),
    startedAt: etat.startedAt,
    reglages: { ...etat.reglages },
    suspendu: etat.suspenduJusqua > maintenant,
    suspenduJusqua: etat.suspenduJusqua > maintenant ? iso(etat.suspenduJusqua) : null,
    erreur: etat.erreur,
    derniereErreur: etat.derniereErreur,
    erreursConsecutives: etat.erreursConsecutives,
    enDirect: [...suivis.values()].filter((s) => !s.fini).length,
    dernierTour: etat.dernierTour,
    // ---- étape F (début) : la source du Direct, la nature de son arrêt, les compteurs du lecteur 365 ----
    ...champsDuStatutF(maintenant),
    // ---- étape F (fin) ----
    totaux: { ...etat.totaux }
  };
}

/** Le dernier état connu de chaque match suivi (pour l'étape 46 et l'écran du direct). */
export function getLiveState() {
  return [...suivis.values()].map((s) => ({ ...s.dernier, rang: s.rang, dernierDetail: s.dernierDetail ? iso(s.dernierDetail) : null }));
}

// ---- étape 46 (début) : la mémoire du direct, à côté de la boucle de E (conception § 3.1 ; critique R4, R25, R37) ----
/*
 * L'étape 46 (« Prédiction en direct ») LIT ce que la boucle voit, sans rien changer à ce qu'elle écrit ni à son rythme :
 *   - le module de la mémoire (data/direct/memoireDuDirect.js) est chargé UNE fois, au premier tour, par import()
 *     DYNAMIQUE : s'il manque ou casse, la boucle tourne comme avant (`suivi46` : undefined = pas encore essayé, null =
 *     indisponible ; la raison dans `module46`) ;
 *   - à chaque tour, la ligne de la liste et le détail lus pour un match sont notés en COPIES GELÉES (le détail sans ses
 *     statistiques), puis passés à `suivre` UNE fois par match, liste et détail ensemble, juste avant l'oubli des matchs ;
 *     une faute de `suivre` remet la mémoire de ce match à null et se compte (`erreurs46`) : elle n'arrête jamais E ;
 *   - R4 : la liste servie par le partage d'une minute (fetchMatchesByDate) est une COPIE quand le compteur `servies` monte
 *     sans `requetes` pendant la lecture ; une copie n'est pas une observation, sauf si la ligne du match a changé depuis
 *     le tour d'avant (une autre boucle a relu la liste) ; `listeFotmobA` = l'heure de la dernière VRAIE lecture ;
 *   - un match fini est gardé trois heures dans `finis46` (copie profonde de sa ligne, de l'instantané « fin », de sa
 *     mémoire) ; redevenu « en cours », il en sort et reprend sa mémoire (R37 point 9) ;
 *   - getEtatMinute() rend des COPIES PROFONDES : les modifier ne touche jamais la boucle (R25).
 * Aucune requête de plus, aucune écriture, aucun calcul ici. Les heures sont en millisecondes.
 */
const FINIS_GARDES_46_MS = 3 * 3_600_000;
let suivi46;
let module46 = { etat: 'pas-charge', raison: null };
let erreurs46 = { n: 0, derniere: null };
let listeFotmobA = null;
let copies46 = new WeakMap();
const finis46 = new Map();

/** Le module de la mémoire, une fois, par import() dynamique ; ne lève jamais. */
async function charger46() {
  try {
    const module = await import('../data/direct/memoireDuDirect.js');
    if (typeof module?.suivre !== 'function') throw new Error('memoireDuDirect.js ne rend pas suivre()');
    suivi46 = module;
    module46 = { etat: 'charge', raison: null };
  } catch (error) {
    suivi46 = null;
    module46 = { etat: 'indisponible', raison: String(error?.message ?? error).slice(0, 200) };
  }
}

/** Avant une lecture de la liste : combien de lignes déjà reçues, et les compteurs du partage. */
function compteurs46(lus) {
  try {
    return { n: lus.length, stats: sharedDayListStats() };
  } catch {
    return { n: lus.length, stats: null };
  }
}

/** Après la lecture : chaque ligne reçue marquée « copie du partage » ou « lue » (R4). Aucun compteur bougé = lue. */
function noterListe46(avant, lus, maintenant) {
  try {
    const apres = avant?.stats ? sharedDayListStats() : null;
    const copie = Boolean(apres) && apres.servies > avant.stats.servies && apres.requetes === avant.stats.requetes;
    for (let i = avant.n; i < lus.length; i++) if (lus[i] && typeof lus[i] === 'object') copies46.set(lus[i], copie);
    if (!copie) listeFotmobA = maintenant;
  } catch {
    // jamais une faute de la 46 dans le tour de E
  }
}

/** La ligne d'un match, gelée ; une copie dont la ligne a changé depuis le tour d'avant compte comme une lecture (R4). */
function ligne46(s, m) {
  const signature = JSON.stringify(m);
  const listeReelle = copies46.get(m) !== true || signature !== s.signature46;
  s.signature46 = signature;
  return { liste: Object.freeze({ ...m }), listeReelle };
}

/** Juste après `s.liste = m` : la ligne du tour, notée pour le suivi de fin de tour. */
function observerListe46(s, m) {
  try {
    if (finis46.has(s.id)) {
      if (s.memoire46 === undefined) s.memoire46 = finis46.get(s.id).memoire ?? null;
      finis46.delete(s.id);
    }
    s.obs46 = { ...ligne46(s, m), detail: null };
  } catch {
    s.obs46 = null;
  }
}

/** Juste après la lecture du détail d'un match : le détail du même tour, gelé, sans ses statistiques (R25). */
function observerDetail46(s, detail) {
  try {
    if (!s.obs46 || !detail || typeof detail !== 'object') return;
    const { stats, ...sansStats } = detail;
    s.obs46.detail = Object.freeze(sansStats);
  } catch {
    // le détail n'est pas noté : la liste seule ce tour-ci
  }
}

/** UN appel de suivre() pour ce match ; une faute remet sa mémoire à null et se compte (R25 point 2). */
function noter46(s, observation, maintenant) {
  if (!suivi46 || !observation) return;
  try {
    s.memoire46 = suivi46.suivre(s.memoire46 ?? null, { liste: observation.liste, detail: observation.detail, maintenant, listeReelle: observation.listeReelle });
  } catch (error) {
    s.memoire46 = null;
    erreurs46 = { n: erreurs46.n + 1, derniere: { at: iso(maintenant), message: String(error?.message ?? error).slice(0, 200) } };
  }
}

/** Fin du tour (avant l'oubli) : un suivi par match vu, liste et détail ensemble ; les finis de plus de trois heures oubliés. */
function suivreLeTour46(maintenant) {
  try {
    for (const s of suivis.values()) {
      if (!s.obs46) continue;
      noter46(s, s.obs46, maintenant);
      s.obs46 = null;
    }
    for (const [id, f] of finis46) if (maintenant - f.at >= FINIS_GARDES_46_MS) finis46.delete(id);
  } catch {
    // rien : le tour de E continue
  }
}

/** Branche de fin : la dernière ligne suivie, puis le match gardé trois heures (copie profonde de l'instantané « fin »). */
function finir46(s, m, fin, maintenant) {
  try {
    noter46(s, { ...ligne46(s, m), detail: null }, maintenant);
    finis46.set(
      s.id,
      structuredClone({ id: s.id, league: s.league, leagueKey: s.leagueKey, date: s.date, kickoff: s.kickoff, homeId: s.homeId, awayId: s.awayId, homeName: s.homeName, awayName: s.awayName, at: maintenant, liste: m, fin, memoire: s.memoire46 ?? null })
    );
  } catch {
    // le match fini n'est pas gardé pour la 46 : E n'en sait rien
  }
}

/**
 * L'ÉTAT DU DIRECT À CETTE MINUTE, pour l'étape 46 (data/direct/lectureDuDirect.js) : des COPIES PROFONDES, jamais les
 * objets de la boucle. `matchs` : les matchs en cours suivis (leur ligne de liste, leur dernier instantané, leur mémoire) ;
 * `finis` : ceux dont la fin a été relevée il y a moins de trois heures ; `charge.listesFotmob` = les lectures de la liste
 * faites chez FotMob par TOUTES les boucles (le partage), `charge.listes` = les tours de celle-ci qui ont reçu une liste.
 */
export function getEtatMinute(maintenant = Date.now()) {
  let partage = null;
  try {
    partage = sharedDayListStats();
  } catch {
    partage = null;
  }
  const matchs = [];
  for (const s of suivis.values()) {
    if (s.fini || !s.liste) continue;
    matchs.push({
      id: s.id,
      league: s.league,
      leagueKey: s.leagueKey,
      date: s.date,
      kickoff: s.kickoff,
      homeId: s.homeId,
      awayId: s.awayId,
      homeName: s.homeName,
      awayName: s.awayName,
      rang: s.rang ?? null,
      coverage: s.coverage ?? null,
      vuA: s.vuA ?? null,
      premiereVue: s.premiereVue ?? null,
      dernierDetailA: s.dernierDetail ?? null,
      liste: s.liste,
      dernier: s.dernier ?? null,
      memoire: s.memoire46 ?? null
    });
  }
  return structuredClone({
    v: 1,
    at: maintenant,
    module46,
    erreurs46,
    listeFotmobA,
    derniereListe: etat.derniereListe || null,
    prochainCoupDEnvoi: etat.prochainCoupDEnvoi,
    suspenduJusqua: etat.suspenduJusqua > maintenant ? etat.suspenduJusqua : null,
    startedAt: etat.startedAt,
    dernierTour: etat.dernierTour,
    // ---- étape F (début) : la source du Direct et les compteurs du lecteur 365 (charge365), à part de `charge` ----
    ...chargeDuDirectF(),
    // ---- étape F (fin) ----
    charge: {
      listesFotmob: partage?.requetes ?? null,
      listesServies: partage?.servies ?? null,
      listesEnEchec: partage?.echecs ?? null,
      tours: etat.totaux.tours,
      listes: etat.totaux.listes,
      details: etat.totaux.details,
      horsPlafond: etat.totaux.horsPlafond
    },
    matchs,
    finis: [...finis46.values()].filter((f) => maintenant - f.at < FINIS_GARDES_46_MS)
  });
}

/** Pour les tests (appelé par __reglerDirect) : la mémoire du direct oubliée, le module à recharger. */
function reglerLe46() {
  suivi46 = undefined;
  module46 = { etat: 'pas-charge', raison: null };
  erreurs46 = { n: 0, derniere: null };
  listeFotmobA = null;
  copies46 = new WeakMap();
  finis46.clear();
}

// ---- étape 46 (fin) ----
// ---- étape F (début) : la boucle sur 365Scores (lecteurs, cadence, refus, statistiques, source des lignes) ----
/*
 * Étape F, volet Direct, phase 2 (conception F-direct v2 du 30/12/2026, § 2.3 et § 3). FotMob est fermé aux programmes
 * depuis le 01/12 (interrupteur.js). Un tour lancé avec les lecteurs PAR DÉFAUT (ceux de FotMob : le minuteur de
 * startLiveWatch appelle tourDuDirect() sans argument) lit alors 365Scores par le lecteur du Direct 365
 * (data/sources365/lecteurDuDirect365.js, chargé par import() au premier besoin). Les lecteurs injectés (les essais)
 * restent intacts ; FotMob ouvert, rien ici ne joue et la boucle de FotMob est celle d'avant.
 *   - la liste : toutes les 2 minutes au plus tant qu'un match suivi est en cours OU qu'un coup d'envoi est proche ou en
 *     retard ; chaque minute si un match PRIORITAIRE (favori, pronostic ou pari en attente : rang < RANGS.moteur ; le
 *     rang « moteur », toutes les paires du moteur de la veille et du jour, n'en est pas : relecture du 30/12, retenu 2) est en
 *     cours, sauf en « économie » (2e relecture du 30/12, N3 : alors toutes les 2 minutes, prioritaire ou non) ; hors de
 *     cela, la règle d'avant (toutes les 10 minutes) ; avec un match suivi en cours et hors « économie », aussi à chaque
 *     minute ronde de 5 (instantanés toutes les 5 minutes : attendreLaListeF) ;
 *   - le prochain coup d'envoi : aussi celui des journées 365Scores retenues par la passe (heuresDuCoupDEnvoi365.js) ;
 *   - un refus du lecteur n'est pas une erreur comptée : « plafond » → arrêt jusqu'à 00:00 UTC ; « pannes » → jusqu'à
 *     l'essai suivant ; « ferme » avec une heure à venir → jusqu'à cette heure ; « ferme » sans heure → un ÉTAT À PART
 *     (aucune requête : le lecteur refuse sans requête ; aucune erreur), jusqu'à la prochaine liste reçue ; les autres
 *     erreurs comme avant (5 de suite → 30 minutes) ; un FotmobFerme ne compte jamais sur 365 ;
 *   - les statistiques : toutes les 15 minutes pour un match 365 non prioritaire (s.sansStats, sans l'attente de 3
 *     minutes), toutes les 5 pour un prioritaire ; en « économie » (80 % du plafond du jour), les prioritaires seulement, et
 *     toutes les 6 minutes (la liste n'y est lue que toutes les 2 minutes, un tour sans liste ne lit aucune statistique) ;
 *     3 statistiques ratées de suite sans une réussie → aucune pendant 15 minutes (la liste continue) ; au plus 2 par
 *     minute (startLiveWatch) ; un détail 365 illisible (camps pas sûrs, statut illisible) ne vaut pas un détail lu ;
 *   - la colonne `source` des instantanés d'un match 365Scores (son identifiant « 365 » + 10 chiffres) : « 365 : liste »
 *     ou « 365 : liste + détail » (le mot « détail » est gardé : le rejeu reconnaît un détail par /tail/).
 */
const LISTE_365_MS = 2 * MINUTE_MS;
const LISTE_365_PRIORITAIRE_MS = MINUTE_MS;
/** Les tours partent toutes les 60 s, à quelques millisecondes près : la règle des 2 minutes garde 5 s de marge. */
const MARGE_LISTE_365_MS = 5_000;
export const MAX_DETAILS_365_PAR_MINUTE = 2;
const DETAILS_RATES_365_MAX = 3;
const PAUSE_DETAILS_365_MS = 15 * MINUTE_MS;
const NATURES_DES_REFUS_365 = Object.freeze(['ferme', 'plafond', 'pannes']);
let lecteurF = null;
const etatVideF = () => ({ tour365: false, source: null, detailsRates: 0, detailsEnPauseJusqua: 0, arret: null, ferme: null });
let etatF = etatVideF();

/** Le lecteur du Direct 365, créé une fois, au premier besoin (import() : rien n'est chargé tant que FotMob est ouvert). */
async function lecteurDuDirectF() {
  if (!lecteurF) {
    const { creerLecteurDuDirect365 } = await import('../data/sources365/lecteurDuDirect365.js');
    lecteurF = creerLecteurDuDirect365();
  }
  return lecteurF;
}

/** Pour les essais : un lecteur du Direct 365 fabriqué ({ lireListe, lireDetail, etat }), ou null (le vrai, au besoin). */
export function __lecteurDuDirect365PourEssais(lecteur = null) {
  lecteurF = lecteur ?? null;
}

/**
 * Un match PRIORITAIRE sur 365 : favori, pronostic ou pari en attente (rang < RANGS.moteur). Relecture du 30/12/2026
 * (retenu 2, bloquant ; écart à la conception § 2.3, qui disait « < autre ») : le rang « moteur » contient toutes les paires
 * du moteur de la veille et du jour, soit presque tous les matchs ; prioritaires, un gros samedi aurait la liste chaque
 * minute et les statistiques toutes les 5 minutes pour tous, et le plafond de 1 800 sauterait dans la soirée.
 */
const estPrioritaireF = (s) => Number.isFinite(s?.rang) && s.rang < RANGS.moteur;
const estUnMatch365F = (id) => gameIdDuDirect365(id) !== null;
/** Un détail 365 sans rien de lisible (detailDuDirect365 : camps pas sûrs, ou games[0] absent ou illisible). */
const detailIllisibleF = (d) => Boolean(d) && d.coverage === '365' && d.started === null && d.finished === null && !d.stats;

/** Les compteurs du lecteur 365, ou null (pas encore créé, ou illisibles). */
function etatDuLecteurF() {
  try {
    return lecteurF && typeof lecteurF.etat === 'function' ? lecteurF.etat() ?? null : null;
  } catch {
    return null;
  }
}

/** La source du Direct : celle du dernier tour ; avant le premier, celle que prendra le minuteur. */
const sourceDuDirectF = () => etatF.source ?? (fotmobOuvert() ? 'FotMob' : '365Scores');

/** La source d'un instantané d'un match 365Scores (modifiée sur place, rendue) : « 365 : liste » ou « 365 : liste + détail ». */
function sourceF(ligne) {
  if (ligne && estUnMatch365F(ligne.fotmobId) && !String(ligne.source ?? '').startsWith('365 : ')) ligne.source = `365 : ${ligne.source}`;
  return ligne;
}

/**
 * Sur 365 : pas de liste ce tour-ci si la dernière a moins de 2 minutes (1 pour un match prioritaire en cours) ; la règle
 * des 2 minutes vaut aussi pour un coup d'envoi proche seul (R7). Avec un match suivi en cours, la MINUTE RONDE de 5
 * (…:00, :05, :10…) lit aussi la liste si la dernière a au moins une minute : les listes se calent sur les minutes 0, 2
 * et 4 de chaque tranche de 5 (3 en 5 minutes au lieu de 2,5), et les instantanés restent toutes les 5 minutes
 * (pasMinutes ; des listes toutes les 2 minutes tout juste les mettraient toutes les 6, les statistiques d'un match non
 * prioritaire toutes les 18, et le rejeu, qui reprend un match vu dans les 6 dernières minutes, à la milliseconde près).
 * En « économie » (80 % du plafond du jour, le lecteur 365) : ni la minute ronde ni la minute d'un prioritaire (2e relecture
 * du 30/12, N3) : les 2 minutes tout juste, 30 listes par heure. Les 360 requêtes qui restent sous le plafond font alors au
 * plus 12 heures de listes seules ; moins quand des statistiques de matchs prioritaires en prennent : une toutes les 6 minutes
 * par prioritaire en cours, 10 par heure (un tour sans liste n'en lit aucune) ; aucune à la mi-temps ni pour un non prioritaire.
 */
function attendreLaListeF(maintenant, directConnu, coupProche) {
  if (!etatF.tour365 || (!directConnu && !coupProche) || !etat.derniereListe) return null;
  const prioritaire = [...suivis.values()].some((s) => !s.fini && estPrioritaireF(s));
  const intervalle = prioritaire && !etatDuLecteurF()?.economie ? LISTE_365_PRIORITAIRE_MS : LISTE_365_MS;
  const depuis = maintenant - etat.derniereListe;
  if (depuis >= intervalle - MARGE_LISTE_365_MS) return null;
  const minuteRonde = Math.floor(maintenant / MINUTE_MS) % 5 === 0;
  if (directConnu && minuteRonde && depuis >= MINUTE_MS - MARGE_LISTE_365_MS && !etatDuLecteurF()?.economie) return null;
  return iso(etat.derniereListe + intervalle);
}

/**
 * Un refus du lecteur du Direct 365 (ErreurDuDirect365 : ferme, plafond, pannes), ou un FotmobFerme pendant un tour sur
 * 365 : jamais une erreur comptée. Rend true quand le tour (la liste) ou ses statistiques doivent s'arrêter là.
 */
function refusDuDirectF(error, maintenant, bilan) {
  if (!etatF.tour365) return false;
  if (error instanceof FotmobFerme || error?.name === 'FotmobFerme') return true;
  const nature = error?.type === 'direct' && NATURES_DES_REFUS_365.includes(error?.nature) ? error.nature : null;
  if (!nature) return false;
  const message = String(error?.message ?? error).slice(0, 200);
  const jusqua = typeof error.pasAvant === 'string' ? Date.parse(error.pasAvant) : Number.NaN;
  const lecteur = etatDuLecteurF();
  if (Number.isFinite(jusqua) && jusqua > maintenant) {
    etat.suspenduJusqua = jusqua;
    etatF.arret = {
      nature,
      depuis: etatF.arret?.nature === nature ? etatF.arret.depuis : iso(maintenant),
      jusqua: iso(jusqua),
      raison: error.raison ?? null,
      fermeLe: error.fermeLe ?? null,
      message,
      requetesDuJour: Number.isSafeInteger(lecteur?.requetesDuJour) ? lecteur.requetesDuJour : null,
      plafondParJour: Number.isSafeInteger(lecteur?.plafondParJour) ? lecteur.plafondParJour : null
    };
    etatF.ferme = null;
    bilan.suspendu = iso(jusqua);
    bilan.arret365 = nature;
    return true;
  }
  if (nature === 'ferme') {
    etatF.ferme = { depuis: etatF.ferme?.depuis ?? error.fermeLe ?? iso(maintenant), raison: error.raison ?? null, message };
    bilan.ferme365 = etatF.ferme.depuis;
    return true;
  }
  // « plafond » ou « pannes » sans heure à venir (le lecteur en donne toujours une) : le tour s'arrête, sans erreur.
  bilan.arret365 = nature;
  return true;
}

/** Une liste reçue : fin de l'état « 365Scores fermé » et de l'arrêt d'un refus. */
function finDuRefusF() {
  etatF.ferme = null;
  etatF.arret = null;
}

/** Une statistique 365 ratée (hors refus) : à la 3e de suite sans une réussie, plus aucune pendant 15 minutes. */
function statistiqueRateeF(maintenant) {
  if (!etatF.tour365) return;
  etatF.detailsRates++;
  if (etatF.detailsRates >= DETAILS_RATES_365_MAX) {
    etatF.detailsRates = 0;
    etatF.detailsEnPauseJusqua = maintenant + PAUSE_DETAILS_365_MS;
  }
}

/**
 * Sur 365, les candidats aux statistiques ÉCARTÉS ce tour-ci (retirés de `candidats`, sur place) : tous pendant la pause
 * de 15 minutes, les non prioritaires en « économie ». Ils ont leur instantané de la liste seule tout de suite.
 */
function ecarterLesStatistiquesF(candidats, maintenant) {
  if (!etatF.tour365) return [];
  const pause = etatF.detailsEnPauseJusqua > maintenant;
  const economie = !pause && Boolean(etatDuLecteurF()?.economie);
  if (!pause && !economie) return [];
  const ecartes = [];
  for (let i = candidats.length - 1; i >= 0; i--) if (pause || !estPrioritaireF(candidats[i])) ecartes.unshift(...candidats.splice(i, 1));
  return ecartes;
}

/** Sur 365, le prochain coup d'envoi : le plus tôt de celui des rangées et de celui des journées 365Scores retenues. */
function prochainCoupDEnvoiF(prochain, maintenant) {
  if (!etatF.tour365) return prochain;
  let h = null;
  try {
    h = prochainCoupDEnvoi365(maintenant);
  } catch {
    h = null;
  }
  return Number.isFinite(h) && (prochain === null || h < prochain) ? h : prochain;
}

/**
 * La nature de l'arrêt de la boucle (erreurs, ferme, plafond, pannes), son heure, ou null quand elle tourne. Relecture du
 * 30/12/2026 (retenu 12) : un arrêt « pannes » reste dit après son heure, jusqu'à la prochaine liste reçue (finDuRefusF) ;
 * sinon, entre l'essai raté et le tour suivant, la ligne « direct » repassait « actif » et le journal notait un faux
 * « Direct repris ». Seulement s'il est le DERNIER arrêt de la boucle (son heure = etat.suspenduJusqua, jamais remis à
 * zéro) : après un arrêt « erreurs » venu ensuite, il n'est plus dit.
 */
function arretDuDirectF(maintenant) {
  if (etatF.ferme) return { nature: 'ferme', depuis: etatF.ferme.depuis, jusqua: null, raison: etatF.ferme.raison, message: etatF.ferme.message };
  if (!(etat.suspenduJusqua > maintenant)) return etatF.arret?.nature === 'pannes' && etatF.arret.jusqua === iso(etat.suspenduJusqua) ? { ...etatF.arret } : null;
  if (etatF.arret && etatF.arret.jusqua === iso(etat.suspenduJusqua)) return { ...etatF.arret };
  return { nature: 'erreurs', depuis: etat.erreur?.depuis ?? null, jusqua: iso(etat.suspenduJusqua), raison: null, message: etat.erreur?.message ?? etat.derniereErreur?.message ?? null, erreurs: etat.erreur?.erreurs ?? etat.erreursConsecutives };
}

/** Les champs F du statut (getLiveWatchStatus) : source, arrêt, compteurs du lecteur 365, pause des statistiques. */
function champsDuStatutF(maintenant) {
  const source = sourceDuDirectF();
  return {
    source,
    arret: arretDuDirectF(maintenant),
    charge365: source === '365Scores' ? etatDuLecteurF() : null,
    statistiques365: source === '365Scores' ? { rateesDeSuite: etatF.detailsRates, enPauseJusqua: etatF.detailsEnPauseJusqua > maintenant ? iso(etatF.detailsEnPauseJusqua) : null } : null
  };
}

/** Les champs F de getEtatMinute : la source et les compteurs du lecteur 365 (charge365). */
function chargeDuDirectF() {
  const source = sourceDuDirectF();
  return { source, charge365: source === '365Scores' ? etatDuLecteurF() : null };
}

/** Pour les essais (__reglerDirect) : l'état 365 oublié ; le lecteur posé par un essai est gardé. */
function oublierF() {
  etatF = etatVideF();
}
// ---- étape F (fin) ----
// ----------------------------------------------------------- priorités
/**
 * Les rangs de la rotation (relus toutes les dix minutes au plus) : favoris,
 * matchs avec un pronostic ou un pari en attente (Mes paris), matchs que le
 * moteur a pronostiqués (gel). Les noms des journaux viennent des bookmakers :
 * ils sont rapprochés des clubs FotMob par l'annuaire strict, jamais par
 * ressemblance. Une lecture ratée rend tout « autre » : la rotation continue.
 */
export async function prioritesParDefaut({ maintenant = Date.now(), database = openDb() } = {}) {
  if (priorites.valeur && maintenant - priorites.at < PRIORITES_TTL_MS) return priorites.valeur;
  const valeur = { equipesFavorites: new Set(), liguesFavorites: new Set(), paires: new Set(), moteur: new Set() };
  try {
    const f = readJsonFile(FAVORIS, null);
    for (const t of f?.teams ?? []) if (t?.id) valeur.equipesFavorites.add(String(t.id));
    for (const l of f?.leagues ?? []) if (l?.name) valeur.liguesFavorites.add(String(l.name));
  } catch {
    // favoris illisibles : personne n'est favori ce tour-ci
  }
  const proche = (t) => Number.isFinite(t) && Math.abs(t - maintenant) <= 1.5 * JOUR_MS;
  const club = (nom, league) => {
    try {
      return clubDuMagasin(nom, league, database);
    } catch {
      return null;
    }
  };
  const ajouter = (home, away, league) => {
    const h = club(home, league);
    const a = club(away, league);
    if (h && a) valeur.paires.add(`${h}|${a}`);
  };
  try {
    for (const p of listPredictions()) if (p?.status === 'pending' && proche(Date.parse(p.commenceTime ?? ''))) ajouter(p.homeName, p.awayName, p.league);
  } catch {
    // journal illisible
  }
  try {
    for (const b of listBets()) for (const l of b?.legs ?? []) if (l?.status === 'pending' && proche(Date.parse(l.commenceTime ?? ''))) ajouter(l.homeName, l.awayName, l.league);
  } catch {
    // paris illisibles
  }
  try {
    const jours = [jourUtc(maintenant - JOUR_MS), jourUtc(maintenant)];
    for (const r of database.prepare('SELECT DISTINCT home_id AS h, away_id AS a FROM engine_picks WHERE date IN (?, ?) AND home_id IS NOT NULL AND away_id IS NOT NULL').all(...jours)) {
      valeur.moteur.add(`${r.h}|${r.a}`);
    }
  } catch {
    // table absente (base d'avant l'étape E)
  }
  priorites = { at: maintenant, valeur };
  return valeur;
}

function rangDe(m, p) {
  if (!p) return RANGS.autre;
  if (p.liguesFavorites.has(m.league) || (m.homeId && p.equipesFavorites.has(m.homeId)) || (m.awayId && p.equipesFavorites.has(m.awayId))) return RANGS.favori;
  const paire = `${m.homeId}|${m.awayId}`;
  if (p.paires.has(paire)) return RANGS.pronostic;
  if (p.moteur.has(paire)) return RANGS.moteur;
  return RANGS.autre;
}

// -------------------------------------------------------------- le tour
function noterErreur(maintenant, message) {
  etat.erreursConsecutives++;
  etat.totaux.erreurs++;
  etat.derniereErreur = { at: iso(maintenant), message: String(message).slice(0, 200) };
  if (etat.erreursConsecutives >= etat.reglages.erreursMax) {
    etat.suspenduJusqua = maintenant + etat.reglages.suspensionMinutes * MINUTE_MS;
    etat.erreur = {
      depuis: etat.erreur?.depuis ?? iso(maintenant),
      jusqua: iso(etat.suspenduJusqua),
      erreurs: etat.erreursConsecutives,
      message: etat.derniereErreur.message
    };
    console.error(`[direct] ${etat.erreursConsecutives} erreurs FotMob d'affilée : boucle du direct arrêtée jusqu'à ${etat.erreur.jusqua} (${etat.derniereErreur.message}).`);
    // ---- étape F (début) : la console dit la vraie source (relecture du 30/12, retenu 14 ; la ligne d'avant reste) ----
    if (etatF.tour365) console.error('[direct] source : 365Scores (ces erreurs sont celles de 365Scores, pas de FotMob).');
    // ---- étape F (fin) ----
    return true;
  }
  return false;
}

function noterSucces() {
  etat.erreursConsecutives = 0;
  etat.erreur = null;
}

const statutDe = (m) => (m.cancelled ? 'annulé' : m.finished ? 'terminé' : m.halfTime ? 'mi-temps' : 'en cours');

/** L'instantané d'un match : la liste, et le détail s'il vient d'être lu (plus frais, il prime). */
function instantane(s, liste, detail, maintenant, kind = 'direct') {
  const d = detail ?? null;
  const prendre = (champ) => (d && d[champ] !== null && d[champ] !== undefined ? d[champ] : liste[champ] ?? null);
  // Le statut vient de la liste (terminé, annulé) ; la mi-temps, de la liste ou du détail.
  const statut = statutDe({ cancelled: liste.cancelled, finished: liste.finished, halfTime: Boolean(liste.halfTime || d?.halfTime) });
  return {
    fotmobId: s.id,
    takenAt: iso(maintenant),
    kind,
    date: s.date,
    kickoff: s.kickoff,
    league: s.league,
    leagueKey: s.leagueKey,
    homeId: s.homeId,
    awayId: s.awayId,
    homeName: s.homeName,
    awayName: s.awayName,
    status: statut,
    minute: prendre('liveMinute'),
    addedTime: prendre('liveAddedTime'),
    minuteLabel: prendre('liveLabel'),
    homeGoals: prendre('homeGoals'),
    awayGoals: prendre('awayGoals'),
    homeRed: prendre('homeRedCards'),
    awayRed: prendre('awayRedCards'),
    xgHome: d?.xgHome ?? null,
    xgAway: d?.xgAway ?? null,
    stats: statsCompactes(d?.stats),
    coverage: d?.coverage ?? s.coverage ?? null,
    detailAt: d ? iso(maintenant) : null,
    source: d ? 'liste + détail' : 'liste'
  };
}

/** Détails lus dans la dernière minute (fenêtre glissante). */
function detailsDeLaMinute(maintenant) {
  while (lecturesDetail.length && maintenant - lecturesDetail[0] >= MINUTE_MS) lecturesDetail.shift();
  return lecturesDetail.length;
}

/**
 * UN TOUR (toutes les minutes). `lireListe`, `lireDetail`, `rangs` et
 * `maintenant` sont remplaçables pour les tests (aucun réseau dans les tests).
 * Rend le bilan du tour ; ne lève jamais.
 */
export async function tourDuDirect({
  maintenant = Date.now(),
  lireListe = fetchMatchesByDate,
  lireDetail = fetchLiveDetail,
  rangs = null,
  enFile = (lignes) => mettreEnFile('direct', lignes),
  pauseMs = PAUSE_ENTRE_DETAILS_MS
} = {}) {
  if (enCours) return { skipped: 'tour précédent encore en cours' };
  enCours = true;
  const bilan = { at: iso(maintenant), listeLue: false, enDirect: 0, details: 0, horsPlafond: 0, instantanes: 0, fins: 0, erreurs: 0 };
  try {
    // ---- étape F (début) : FotMob fermé et lecteurs par défaut → ceux du Direct 365 (les lecteurs des essais sont gardés) ----
    etatF.tour365 = lireListe === fetchMatchesByDate && lireDetail === fetchLiveDetail && !fotmobOuvert();
    etatF.source = etatF.tour365 ? '365Scores' : 'FotMob';
    if (etatF.tour365) {
      const lecteur = await lecteurDuDirectF();
      lireListe = lecteur.lireListe;
      lireDetail = lecteur.lireDetail;
    }
    // ---- étape F (fin) ----
    // ---- étape 46 (début) : le module de la mémoire, une fois, par import() dynamique (ne lève jamais) ----
    if (suivi46 === undefined) await charger46();
    // ---- étape 46 (fin) ----
    if (etat.suspenduJusqua > maintenant) {
      bilan.suspendu = iso(etat.suspenduJusqua);
      return bilan;
    }
    const pas = Math.max(5, etat.reglages.pasMinutes) * MINUTE_MS;

    // 1. Faut-il lire la liste ? Oui si un match suivi est en cours ou va
    //    commencer, sinon tous les dix minutes seulement.
    const directConnu = [...suivis.values()].some((s) => !s.fini);
    const coupProche = etat.prochainCoupDEnvoi !== null && etat.prochainCoupDEnvoi <= maintenant + MINUTE_MS;
    // ---- étape F (début) : sur 365, la liste toutes les 2 minutes au plus (chaque minute pour un prioritaire en cours) ----
    const listeAttendueF = attendreLaListeF(maintenant, directConnu, coupProche);
    if (listeAttendueF) {
      bilan.listeAttendue365 = listeAttendueF;
      return bilan;
    }
    // ---- étape F (fin) ----
    if (!directConnu && !coupProche && maintenant - etat.derniereListe < RELIRE_LISTE_HORS_DIRECT_MS) {
      bilan.attente = etat.prochainCoupDEnvoi ? iso(etat.prochainCoupDEnvoi) : null;
      return bilan;
    }

    // Après minuit UTC, les matchs du soir américains sont encore sur la liste de la veille.
    const dates = [jourUtc(maintenant)];
    if (new Date(maintenant).getUTCHours() < 6) dates.unshift(jourUtc(maintenant - JOUR_MS));
    const lus = [];
    let reussies = 0;
    for (const date of dates) {
      try {
        // ---- étape 46 (début) : les compteurs du partage avant la lecture (R4) ----
        const avant46 = compteurs46(lus);
        // ---- étape 46 (fin) ----
        lus.push(...(await lireListe(date)));
        // ---- étape 46 (début) : copie du partage ou vraie lecture, ligne par ligne (R4) ----
        noterListe46(avant46, lus, maintenant);
        // ---- étape 46 (fin) ----
        reussies++;
      } catch (error) {
        // ---- étape F (début) : un refus du lecteur 365 (ferme, plafond, pannes) arrête le tour, sans erreur comptée ----
        if (refusDuDirectF(error, maintenant, bilan)) return bilan;
        // ---- étape F (fin) ----
        bilan.erreurs++;
        if (noterErreur(maintenant, `liste du ${date} : ${error?.message ?? error}`)) {
          bilan.suspendu = iso(etat.suspenduJusqua);
          return bilan;
        }
      }
    }
    if (!reussies) return bilan;
    noterSucces();
    // ---- étape F (début) : une liste reçue met fin à l'état « 365Scores fermé » et à l'arrêt d'un refus ----
    finDuRefusF();
    // ---- étape F (fin) ----
    etat.derniereListe = maintenant;
    etat.totaux.listes++;
    bilan.listeLue = true;

    // 2. Les matchs suivis : en cours, et ceux qui viennent de finir.
    const priorite = rangs ?? (await prioritesParDefaut({ maintenant }).catch(() => null));
    const vusCeTour = new Set();
    let prochain = null;
    const lignes = [];
    for (const m of lus) {
      const league = libelleSuivi(m.leagueKey);
      if (!league || !idRencontreValide(m.matchId)) continue;
      const coup = Date.parse(m.kickoff ?? '');
      // Le prochain coup d'envoi — un match en retard (heure passée, pas
      // encore commencé chez la source) compte encore une demi-heure : la
      // liste reste lue chaque minute pour le voir démarrer.
      if (!m.started && !m.finished && !m.cancelled && Number.isFinite(coup) && coup >= maintenant - 30 * MINUTE_MS && (prochain === null || coup < prochain)) prochain = coup;
      const connu = suivis.get(m.matchId);
      const enDirect = m.started && !m.finished && !m.cancelled && (!Number.isFinite(coup) || maintenant - coup <= DIRECT_MAX_MS);
      if (!enDirect && !connu) continue;
      vusCeTour.add(m.matchId);
      const s = connu ?? {
        id: m.matchId,
        league,
        leagueKey: m.leagueKey,
        date: Number.isFinite(coup) ? jourUtc(coup) : m.date,
        kickoff: m.kickoff ?? null,
        homeId: m.homeId,
        awayId: m.awayId,
        homeName: m.homeName,
        awayName: m.awayName,
        premiereVue: maintenant,
        dernierInstantane: null,
        dernierDetail: null,
        sansStats: false,
        fini: false,
        dernier: null
      };
      s.vuA = maintenant;
      s.rang = rangDe({ ...s, league }, priorite);
      suivis.set(m.matchId, s);
      if (!enDirect) {
        // Terminé (ou annulé) depuis le tour précédent : un dernier instantané, puis on l'oublie.
        if (!s.fini) {
          const fin = instantane(s, m, null, maintenant, 'fin');
          // ---- étape F (début) : la source d'un match 365Scores (avant la copie de finir46) ----
          sourceF(fin);
          // ---- étape F (fin) ----
          lignes.push(fin);
          s.dernier = fin;
          s.fini = true;
          bilan.fins++;
          // ---- étape 46 (début) : la dernière ligne suivie, et le match gardé trois heures (copie profonde) ----
          finir46(s, m, fin, maintenant);
          // ---- étape 46 (fin) ----
        }
        continue;
      }
      s.liste = m;
      // ---- étape 46 (début) : la ligne du tour, gelée, notée pour le suivi de fin de tour ----
      observerListe46(s, m);
      // ---- étape 46 (fin) ----
      bilan.enDirect++;
    }
    // ---- étape F (début) : sur 365, aussi le prochain coup d'envoi des journées 365Scores retenues par la passe ----
    prochain = prochainCoupDEnvoiF(prochain, maintenant);
    // ---- étape F (fin) ----
    etat.prochainCoupDEnvoi = prochain;

    // 3. Qui a besoin d'un instantané, et qui d'un détail (plafond, rotation).
    const dus = [...suivis.values()].filter((s) => !s.fini && vusCeTour.has(s.id) && (!s.dernierInstantane || maintenant - s.dernierInstantane >= pas));
    const veutDetail = (s) => !s.liste?.halfTime && (!s.sansStats || !s.dernierDetail || maintenant - s.dernierDetail >= PAS_DETAIL_SANS_STATS_MS);
    const candidats = dus.filter(veutDetail).sort((a, b) => a.rang - b.rang || (a.dernierDetail ?? 0) - (b.dernierDetail ?? 0) || String(a.kickoff).localeCompare(String(b.kickoff)));
    // ---- étape F (début) : sur 365, les statistiques écartées (pause après 3 ratées, économie hors prioritaires) ----
    const ecartesF = ecarterLesStatistiquesF(candidats, maintenant);
    // ---- étape F (fin) ----
    const permis = Math.max(0, etat.reglages.maxDetailsParMinute - detailsDeLaMinute(maintenant));
    const choisis = candidats.slice(0, permis);
    bilan.horsPlafond = candidats.length - choisis.length;
    etat.totaux.horsPlafond += bilan.horsPlafond;

    const servis = new Set();
    // ---- étape F (début) : les écartés ont leur instantané de la liste seule tout de suite (pas 3 minutes d'attente) ----
    for (const s of ecartesF) {
      const ligne = sourceF(instantane(s, s.liste, null, maintenant));
      lignes.push(ligne);
      s.dernier = ligne;
      s.dernierInstantane = maintenant;
      servis.add(s.id);
    }
    // ---- étape F (fin) ----
    for (const [i, s] of choisis.entries()) {
      // ---- étape F (début) : la pause de 15 minutes commencée dans ce tour arrête ses statistiques ----
      if (etatF.tour365 && etatF.detailsEnPauseJusqua > maintenant) break;
      // ---- étape F (fin) ----
      if (i > 0) await pause(pauseMs);
      lecturesDetail.push(maintenant);
      let detail = null;
      try {
        detail = await lireDetail(s.id);
        noterSucces();
        // ---- étape F (début) : une statistique reçue remet à zéro les ratées de suite ----
        etatF.detailsRates = 0;
        // ---- étape F (fin) ----
      } catch (error) {
        // ---- étape F (début) : un refus du lecteur 365 arrête les statistiques du tour (sans erreur) ; les ratées comptées ----
        if (refusDuDirectF(error, maintenant, bilan)) break;
        statistiqueRateeF(maintenant);
        // ---- étape F (fin) ----
        bilan.erreurs++;
        if (noterErreur(maintenant, `détail ${s.homeName} - ${s.awayName} : ${error?.message ?? error}`)) {
          bilan.suspendu = iso(etat.suspenduJusqua);
          break;
        }
        continue;
      }
      etat.totaux.details++;
      bilan.details++;
      s.dernierDetail = maintenant;
      // ---- étape F (début) : un détail 365 illisible (camps pas sûrs, statut illisible) ne vaut pas un détail lu ----
      if (detailIllisibleF(detail)) detail = null;
      // ---- étape F (fin) ----
      // ---- étape 46 (début) : le détail du même tour, gelé, sans ses statistiques ----
      observerDetail46(s, detail);
      // ---- étape 46 (fin) ----
      if (detail && !detail.stats) s.sansStats = true;
      if (detail?.stats) s.sansStats = false;
      // ---- étape F (début) : un match 365 non prioritaire a ses statistiques toutes les 15 minutes (PAS_DETAIL_SANS_STATS_MS) ----
      if (etatF.tour365 && estUnMatch365F(s.id) && !estPrioritaireF(s)) s.sansStats = true;
      // ---- étape F (fin) ----
      // La couverture du championnat (« xG », « lower »…) reste connue pour les instantanés de la liste seule.
      if (detail?.coverage) s.coverage = detail.coverage;
      const ligne = instantane(s, s.liste, detail, maintenant);
      // ---- étape F (début) : la source d'un match 365Scores ----
      sourceF(ligne);
      // ---- étape F (fin) ----
      lignes.push(ligne);
      s.dernier = ligne;
      s.dernierInstantane = maintenant;
      servis.add(s.id);
    }
    // ---- étape F (début) : un refus SANS heure pendant les statistiques (365Scores fermé) : les instantanés dus, de la liste seule, tout de suite ----
    // Relecture du 30/12/2026 (retenu 8, essai D6) : sans heure de reprise, les tours suivants s'arrêtent à la liste (le
    // lecteur refuse sans requête) ; attendre le détail (règle 4 ci-dessous) perdrait l'instantané de la liste de ce tour.
    // Avec une heure (bilan.suspendu), la règle 4 le fait déjà, comme avant.
    if (etatF.tour365 && !bilan.suspendu && (bilan.ferme365 || bilan.arret365)) {
      for (const s of dus) {
        if (servis.has(s.id)) continue;
        const ligne = instantane(s, s.liste, null, maintenant);
        sourceF(ligne);
        lignes.push(ligne);
        s.dernier = ligne;
        s.dernierInstantane = maintenant;
        servis.add(s.id);
      }
    }
    // ---- étape F (fin) ----

    // 4. Les instantanés dus sans détail : mi-temps, sans statistiques, ou
    //    détail attendu trop longtemps (plafond) — la liste seule.
    for (const s of dus) {
      if (servis.has(s.id)) continue;
      const attendDepuis = s.dernierInstantane ? maintenant - s.dernierInstantane - pas : maintenant - s.premiereVue;
      if (veutDetail(s) && attendDepuis < ATTENTE_DETAIL_MAX_MS && !bilan.suspendu) continue;
      const ligne = instantane(s, s.liste, null, maintenant);
      // ---- étape F (début) : la source d'un match 365Scores ----
      sourceF(ligne);
      // ---- étape F (fin) ----
      lignes.push(ligne);
      s.dernier = ligne;
      s.dernierInstantane = maintenant;
    }

    // ---- étape 46 (début) : un seul suivi par match et par tour, liste et détail ensemble (R4, R25) ----
    suivreLeTour46(maintenant);
    // ---- étape 46 (fin) ----
    // 5. Oublier les matchs finis et ceux disparus de la liste.
    for (const [id, s] of suivis) {
      if (s.fini || maintenant - (s.vuA ?? 0) > OUBLI_MS) suivis.delete(id);
    }

    if (lignes.length) enFile(lignes);
    bilan.instantanes = lignes.length;
    etat.totaux.instantanes += lignes.length;
    etat.totaux.fins += bilan.fins;
    return bilan;
  } catch (error) {
    bilan.erreur = String(error?.message ?? error).slice(0, 200);
    return bilan;
  } finally {
    etat.totaux.tours++;
    etat.dernierTour = bilan;
    enCours = false;
  }
}

/** Démarre la boucle (une minute). Sans effet si elle tourne déjà. */
export function startLiveWatch({ pasMinutes, maxDetailsParMinute, erreursMax, suspensionMinutes, startupDelayMinutes = 2 } = {}) {
  if (timer) return false;
  etat.reglages = {
    pasMinutes: Math.max(5, Number(pasMinutes) || REGLAGES_PAR_DEFAUT.pasMinutes),
    maxDetailsParMinute: Math.max(1, Number(maxDetailsParMinute) || REGLAGES_PAR_DEFAUT.maxDetailsParMinute),
    erreursMax: Math.max(2, Number(erreursMax) || REGLAGES_PAR_DEFAUT.erreursMax),
    suspensionMinutes: Math.max(5, Number(suspensionMinutes) || REGLAGES_PAR_DEFAUT.suspensionMinutes)
  };
  // ---- étape F (début) : sur 365Scores (FotMob fermé), 2 statistiques par minute au plus (au lieu de 6) ----
  if (!fotmobOuvert()) etat.reglages.maxDetailsParMinute = Math.min(etat.reglages.maxDetailsParMinute, MAX_DETAILS_365_PAR_MINUTE);
  // ---- étape F (fin) ----
  etat.startedAt = iso();
  const lancer = () => tourDuDirect().catch(() => {});
  timer = setTimeout(() => {
    lancer();
    timer = setInterval(lancer, MINUTE_MS);
    timer.unref?.();
  }, startupDelayMinutes * MINUTE_MS);
  timer.unref?.();
  return true;
}

export function stopLiveWatch() {
  clearTimeout(timer);
  clearInterval(timer);
  timer = null;
}

/** Pour les tests : tout oublier et régler la boucle. */
export function __reglerDirect(reglages = {}) {
  suivis.clear();
  lecturesDetail.length = 0;
  priorites = { at: 0, valeur: null };
  enCours = false;
  Object.assign(etat, {
    reglages: { ...REGLAGES_PAR_DEFAUT, ...reglages },
    startedAt: null,
    derniereListe: 0,
    prochainCoupDEnvoi: null,
    erreursConsecutives: 0,
    suspenduJusqua: 0,
    erreur: null,
    derniereErreur: null,
    dernierTour: null,
    totaux: { tours: 0, listes: 0, details: 0, instantanes: 0, fins: 0, erreurs: 0, horsPlafond: 0 }
  });
  // ---- étape 46 (début) : la mémoire du direct oubliée aussi ----
  reglerLe46();
  // ---- étape 46 (fin) ----
  // ---- étape F (début) : l'état 365 oublié aussi (le lecteur posé par un essai est gardé) ----
  oublierF();
  // ---- étape F (fin) ----
}
