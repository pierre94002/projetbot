// Étape D (lot D-1, 09/12/2026) : le module PUR des classements officiels repris de 365Scores.
//
// Conception : pistes/p-365/d/conception-D-v2.md, corrigée par conception-D-v3-additif.md (qui prime). Les signatures
// sont celles de l'additif, § 3 (« ce que D-2 attend de D-1 »).
//
// Ce module ne fait que CALCULER : aucune base, aucun réseau, aucun fichier, aucune horloge (l'instant `ms` lui est
// toujours donné). Il n'importe que trois modules purs, eux-mêmes sans import (correction B25) : seasonWindows.js,
// leagueCups.js et competitions365.js. Ce qu'il ne peut pas savoir seul lui est PASSÉ par l'étape (lot D-2) :
//  - `clubDe(id365)` → { teamId, nomFotmob } ou null : c'est clubDe365 (clubs365.js lit un fichier au chargement) ;
//  - `compte` de chaque match du magasin : c'est countsForTable (matchStatsRead.js charge la base) ;
//  - le `statut` des matchs du mémo des journées : c'est statutDe365 (client365.js).
//
// Ce qu'il rend est un PLAN : l'écrivain (lot D-2) le pose dans une transaction, après avoir refait la porte et les gardes.
import { seasonOf } from '../providers/seasonWindows.js';
import { hasStandings, isCup } from '../providers/leagueCups.js';
import { competitionDuMagasin } from './competitions365.js';

const HEURE_MS = 3600000;
const JOUR_MS = 24 * HEURE_MS;

// =====================================================================================================================
// Les constantes (additif § 3)
// =====================================================================================================================

/** L'interrupteur de D (retour arrière, niveau 1, A14). L'étape le lit ; la remise refuse tant qu'il est vrai. */
export const CLASSEMENTS_365_EN_SERVICE = true;

// [Lot D-6a (21/12/2026) : ajout] L'interrupteur de la règle (f) (conception D-6 v2 § 2.10). Vrai : quand les tableaux
// domicile et extérieur de 365Scores ne collent pas avec sa générale, la générale est quand même écrite si nos résultats
// donnent les mêmes six nombres pour chaque club (domicile et extérieur pris alors dans nos résultats). Faux : la règle
// est coupée, le refus d'avant revient. L'étape le lit une fois par passe ; la branche de retour le met à faux.
export const ARBITRAGE_365_EN_SERVICE = true;

/**
 * Les plafonds de D (v2 § 1.4 à § 1.6). Lot D-2a-b (14/12/2026) : `echecs` (constat A : 2 essais du jour pour une
 * compétition dont le traitement lève, puis retenue jusqu'à demain) et `enRetard` (constat E : 2 relectures du jour quand
 * 365Scores n'a pas encore compté un match fini, puis retenue jusqu'à demain).
 */
export const PLAFONDS_CLASSEMENTS_365 = Object.freeze({ passe: 60, jour: 210, reserve: 6, enDirect: 2, essaisVides: 2, pannes: 2, introuvables: 3, vides: 3, echecs: 2, enRetard: 2 });

/** Les délais de D. `orphelineMs` doit rester égal à ORPHELINE_MS de la simulation (reglages.js:83) : D-2 le vérifie. */
export const DELAIS_CLASSEMENTS_365 = Object.freeze({
  apresDebutMs: 3 * HEURE_MS,
  avantDebutMs: 15 * 60000,
  arretMinMs: 6 * HEURE_MS,
  pasReluMs: 48 * HEURE_MS,
  horsSaisonJours: 30,
  orphelineMs: 3600000,
  // [Lot D-6a (21/12/2026) : ajout] La règle (f) : un écart de matchs joués est « figé » quand le même écart dure depuis
  // 24 h au moins (compté en heures, jamais en jours de Paris) ; une mémoire d'écart non figée, pas revue depuis plus de
  // 48 h, est oubliée.
  ecartFigeMs: 24 * HEURE_MS,
  ecartOublieMs: 48 * HEURE_MS
});

/** Les motifs des lignes d'alerte (codes figés, v2 § 1.8). */
export const MOTIFS_CLASSEMENTS_365 = Object.freeze([
  'sans-depart',
  'club-inconnu',
  'club-hors-ligue',
  'clubs-changes',
  'nom-deja-pris',
  'moins-de-joues',
  'saut-de-joues',
  'phase-finie-differente',
  'phase-precedente-incomplete',
  'penalite-disparue',
  'saison-inattendue',
  'saison-neuve-noms',
  'vues-incoherentes',
  'forme',
  'introuvable',
  'parametre',
  'vide',
  // Lot D-2a-b (constat A) : le traitement d'une compétition a levé ; rien d'écrit pour elle. Lot D-3b (règle de f-4,
  // reponses-D-3 point 2) : une erreur inconnue du CLIENT (sa cause « pas-relu » : « réponse inattendue de 365Scores pour
  // cette compétition ») ; sinon une erreur de D ou de la base (« erreur de D ou de la base »).
  'echec',
  'pas-relu',
  // [Lot D-6a (21/12/2026) : ajout] Une ligne « pour information » : la générale de 365Scores écrite avec les tableaux
  // domicile et extérieur de nos résultats (règle (f)).
  'vues-du-magasin'
]);

/** Les notes du résumé (codes figés) : elles ne font jamais d'alerte. */
export const NOTES_CLASSEMENTS_365 = Object.freeze([
  'tete-gardee',
  'tete-deplacee',
  'redatee',
  'sans-groupe',
  'penalite-desaccord',
  'penalite-gardee',
  'ecart-sans-penalite',
  'points-au-dessus',
  'zone-inconnue',
  'rang-seul',
  'difference-acceptee',
  'table-neuve',
  'en-retard',
  'saison-a-zero',
  // [Lot D-6a (21/12/2026) : ajout] La note de chaque écriture par la règle (f).
  'vues-du-magasin'
]);

/**
 * Lot D-2d (constat AB) : les issues que le serveur ÉCRIT (codes figés), lues par l'écran (alerteClassements365.js, T80)
 * au lieu de lire le code par des motifs de texte. Celles du plan (planDesClassements365 : en-cours, vues-requises, refusee,
 * en-retard, identique, verifiee, ecrite) et celles de l'étape (etapes365.js, lancerClassements365 : `faites[L].issue` et
 * `lus[L].issue`), dont les quatre arrêts du client (acces-refuse, limite, ferme, budget). Une issue neuve s'ajoute ICI :
 * l'essai d'étape (classements365Etape.test.mjs) vérifie que toute issue écrite par une passe est dans cette liste.
 */
export const ISSUES_ECRITES_CLASSEMENTS_365 = Object.freeze([
  'ecrite',
  'identique',
  'verifiee',
  'refusee',
  'en-retard',
  'vues-requises',
  'en-cours',
  'vide',
  'vide-hors-saison',
  'panne',
  'table-changee',
  'echec',
  'retard-365',
  'sautee',
  'magasin',
  'forme',
  'introuvable',
  'parametre',
  'acces-refuse',
  'limite',
  'ferme',
  'budget',
  // [Lot D-6a (21/12/2026) : ajout] La règle (f) : nos résultats comptent moins de matchs que 365Scores (relue plus tard) ;
  // le plan demande nos résultats (comme « vues-requises », il n'arrive jamais dans `faites`).
  'retard-magasin',
  'magasin-requis'
]);

/**
 * Les mots de zone de 365Scores, traduits vers ceux que les lecteurs de l'appli connaissent (v2 § 2.5).
 * DÉFINITIF (lot D-5, 16/12/2026) : tiré de la sonde du 15/12 (d/zones-1512, sortie de d-zones.mjs : 61 paires, 34 mots),
 * relu mot par mot selon la règle A : zones-365-proposees.txt n'est jamais recopiée telle quelle ; les mots vus hors des
 * paires sont lus d'abord (aucun le 15/12) ; chaque CONFLIT et l'ÉGALITÉ sont vérifiés à la main (lot-D-5.md § 2).
 * - Une cible est un mot que les lecteurs lisent déjà (MOTS_DEJA_LUS, familles de reglages.js:93-101), sans espace en tête
 *   ni en fin. Un mot déjà lu n'a pas d'entrée : il est écrit tel quel (19 des 34 mots du 15/12).
 * - Deux votes faux de sens écartés : « Libertadores Qual » est la qualification à la Copa Libertadores (pas la Copa
 *   Sudamericana) ; « AFC Champions League 2 » est l'ACL Two (pas l'ACL Elite).
 * - SANS cible (écrits tels quels, avec la note `zone-inconnue`) : « Champion » (Russie : le rang 1 est déjà la « 1re
 *   place » de la simulation) ; « Playoffs » hors de MLS et du Pérou (coupes d'Europe : le tour de barrage, qu'aucune famille
 *   ne doit lire, comme le mot de FotMob « Qualification to 1/16 finals »).
 * - Une zone que 365Scores ne donne pas (destinationNum à 0 ou absent : Écosse, Canada, un rang en Chine le 15/12) ne se
 *   crée pas ici : la ZONE reste celle de 365Scores, seuls les MOTS changent.
 * `parCompetition[league]` passe avant `general` (« Playoffs » ne veut pas dire la même chose en C1 et en MLS).
 */
export const ZONES_365 = Object.freeze({
  general: Object.freeze({
    'AFC Champions League 2': 'AFC Champions League Two',
    'Championship Group': 'Championship playoff',
    'Championship Round': 'Championship playoff',
    'Final Series Play-offs': 'Championship playoff',
    'Libertadores Qual': 'Copa Libertadores qualification',
    'Middle Play-off': 'Championship playoff',
    'Promotion Play-off': 'Promotion qualification',
    'Quarter Final': 'Championship playoff',
    'Quarter Finals': 'Qualification next stage',
    Relegated: 'Relegation',
    'Relegation Play-off': 'Relegation qualification',
    'Relegation Round': 'Relegation qualification',
    'Round of 16': 'Qualification to 1/8 finals'
  }),
  parCompetition: Object.freeze({
    'Liga 1 - Peru': Object.freeze({ Playoffs: 'Championship playoff' }),
    MLS: Object.freeze({ Playoffs: 'Championship playoff' })
  })
});

/** Appariements écrits à la main : [{ league, nom365, tableName }]. Vide au départ, rempli sur décision (v2 § 3.3, pas 1). */
export const APPARIEMENTS_FORCES_365 = Object.freeze([]);

/**
 * Différences acceptées à la main (v2 § 4.3) : [{ league, season, tableName, motif, teamId? }], motif
 * `phase-finie-differente` ou `penalite-disparue` (avec le teamId du club). Vide au départ.
 */
export const DIFFERENCES_ACCEPTEES_365 = Object.freeze([]);

// Les mots déjà lus sans traduction : ceux des familles de la simulation (reglages.js:93-101, recopiés), qui couvrent
// « Promotion », « Relegation » et tout nom qui contient Champions League, Europa, Conference League, Copa Libertadores,
// Copa Sudamericana, CONMEBOL ou AFC Champions (v2 § 2.5).
const MOTS_DEJA_LUS = Object.freeze([
  /Champions League|Europa|Conference League|Copa Libertadores|Copa Sudamericana|AFC Champions|CONMEBOL/i,
  /^Promotion$/i,
  /^Promotion qualification$/i,
  /Championship playoff|Qualification next stage|Qualification to 1\/8|Possible qualification|^Play-off$|^Final$/i,
  /^Relegation qualification$/i,
  /^Relegation$/i
]);

// =====================================================================================================================
// L'heure de Paris
// =====================================================================================================================

const FORMAT_PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

/** Le jour (AAAA-MM-JJ), l'heure, la minute et le jour de la semaine (0 = dimanche) à Paris, ou null. */
export function heureDeParis365(ms) {
  const t = Number(ms);
  if (!Number.isFinite(t)) return null;
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  const jour = `${p.year}-${p.month}-${p.day}`;
  return { jour, heure: Number(p.hour) % 24, minute: Number(p.minute), jourSemaine: new Date(`${jour}T00:00:00Z`).getUTCDay() };
}

/** Le jour de Paris d'un instant (millisecondes ou texte ISO), ou null. */
const jourDeParis = (instant) => heureDeParis365(typeof instant === 'string' ? Date.parse(instant) : instant)?.jour ?? null;

/** Un jour AAAA-MM-JJ décalé de n jours. */
const decalerJour = (jour, n) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);

/** « 08/12 à 1 h 30 » : un instant lisible, à l'heure de Paris. */
function dateLisible(instant) {
  const p = heureDeParis365(typeof instant === 'string' ? Date.parse(instant) : instant);
  if (!p) return String(instant);
  return `${p.jour.slice(8, 10)}/${p.jour.slice(5, 7)} à ${p.heure} h ${String(p.minute).padStart(2, '0')}`;
}

/** Le relevé du mardi (A7) : la date de Paris du dernier mardi dont 8 h est passé. */
export function mardiRef365(ms) {
  const p = heureDeParis365(ms);
  if (!p) return null;
  let recul = (p.jourSemaine - 2 + 7) % 7;
  if (recul === 0 && p.heure < 8) recul = 7;
  return decalerJour(p.jour, -recul);
}

/** Minuit de Paris (début du jour donné), en millisecondes : Paris est à UTC + 1 ou UTC + 2, jamais à cheval à minuit. */
function minuitDeParis(jour) {
  const base = Date.parse(`${jour}T00:00:00Z`);
  for (const decalage of [1, 2]) {
    const t = base - decalage * HEURE_MS;
    const p = heureDeParis365(t);
    if (p.jour === jour && p.heure === 0 && p.minute === 0) return t;
  }
  return base - HEURE_MS;
}

/** La fin de l'arrêt du jour (A12) : le plus tard de « minuit de Paris qui suit le refus » et « refus + 6 h ». */
export function finArretDuJour365(leIso) {
  const le = Date.parse(leIso);
  if (!Number.isFinite(le)) return null;
  const minuit = minuitDeParis(decalerJour(heureDeParis365(le).jour, 1));
  return new Date(Math.max(minuit, le + DELAIS_CLASSEMENTS_365.arretMinMs)).toISOString();
}

const NATURES_ARRET_DU_JOUR = new Set(['acces-refuse', 'limite']);

/**
 * L'arrêt du jour relu dans la santé du client (A12, v2 § 1.6) : `derniereErreur` de type `classement`, nature
 * `acces-refuse` ou `limite`, et maintenant avant `finArretDuJour365(le)`. Sinon null.
 */
export function arretParLaSante365(sante, ms) {
  const e = sante?.derniereErreur;
  if (!e || e.type !== 'classement' || !NATURES_ARRET_DU_JOUR.has(e.nature)) return null;
  const jusqua = finArretDuJour365(e.le);
  if (jusqua === null || !(Number(ms) < Date.parse(jusqua))) return null;
  return { nature: e.nature, statut: e.statut ?? null, le: e.le, jusqua };
}

// =====================================================================================================================
// Les compétitions à lire
// =====================================================================================================================

/**
 * Les compétitions suivies (v2 § 1.2) : un classement qui a un sens (hasStandings), un identifiant 365Scores (le premier :
 * jamais 332 ni 596), et au moins une table au magasin. `liste` = [{ league, saisons }] (les saisons qui ont une table).
 * Avec `ms` (facultatif), seules comptent la saison en cours et la précédente.
 */
export function suivies365(liste, ms) {
  const sortie = [];
  const dejaVues = new Set();
  for (const entree of Array.isArray(liste) ? liste : []) {
    const league = entree?.league;
    if (typeof league !== 'string' || dejaVues.has(league) || !hasStandings(league)) continue;
    const c = competitionDuMagasin(league);
    if (!c) continue;
    const saisons = (Array.isArray(entree.saisons) ? entree.saisons : []).map(Number).filter(Number.isInteger);
    if (saisons.length === 0) continue;
    if (ms !== undefined) {
      const jour = jourDeParis(ms);
      if (jour) {
        const enCours = seasonOf(league, jour);
        if (!saisons.some((x) => x === enCours || x === enCours - 1)) continue;
      }
    }
    dejaVues.add(league);
    sortie.push({ league, id365: c.id365, coupe: isCup(league) });
  }
  return sortie;
}

/**
 * `lus[L]` reconstruit quand les détails sont perdus (A9) : la date la plus récente des marques de L (`fetched_at` ou
 * `verifie_le`), phase finie si cette marque a `phase_courante_365 = 0` ; sans marque, le plus grand `fetched_at` des
 * tables de (L, S), S = la saison la plus récente, phase en cours.
 */
export function lusReconstruits365({ tables, marques } = {}) {
  let meilleur = null;
  for (const m of Array.isArray(marques) ? marques : []) {
    for (const date of [m?.fetched_at, m?.verifie_le]) {
      const t = typeof date === 'string' ? Date.parse(date) : NaN;
      if (Number.isFinite(t) && (meilleur === null || t > meilleur.t)) meilleur = { t, le: date, phaseFinie: m.phase_courante_365 === 0 };
    }
  }
  if (meilleur) return { le: meilleur.le, issue: 'reconstruit', phaseFinie: meilleur.phaseFinie };
  const liste = (Array.isArray(tables) ? tables : []).filter((x) => x && Number.isInteger(x.season));
  if (liste.length === 0) return { le: null, issue: 'reconstruit', phaseFinie: false };
  const s = Math.max(...liste.map((x) => x.season));
  let le = null;
  for (const x of liste) {
    if (x.season !== s) continue;
    const t = Date.parse(x.fetchedAt);
    if (Number.isFinite(t) && (le === null || t > Date.parse(le))) le = x.fetchedAt;
  }
  return { le, issue: 'reconstruit', phaseFinie: false };
}

/** Le début d'un match du magasin : son coup d'envoi, sinon la fin de son jour (23:59:59 UTC), pour ne jamais le manquer. */
function debutDuMatch(m) {
  if (typeof m?.kickoff === 'string' && m.kickoff !== '') return Date.parse(m.kickoff);
  if (typeof m?.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(m.date)) return Date.parse(`${m.date.slice(0, 10)}T23:59:59.000Z`);
  return NaN;
}

const compareTextes = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Les compétitions à lire à cette passe (v2 § 1.3, A7, A9), dans l'ordre de lecture :
 *  1. la nuit : un match du magasin daté d'avant le jour de Paris, commencé après `lus[L].le` (si la dernière lecture a
 *     rendu une phase finie : seulement un match qui compte) ; championnats d'abord, puis coupes ; plus vieux match, puis nom ;
 *  2. le relevé du mardi : `lus[L].le` d'un jour de Paris avant `mardiRef365`, par nom.
 * Deux « vides » ou deux relectures « match en cours » du jour de Paris retiennent L jusqu'à demain ; de même (lot D-2a-b)
 * deux échecs du jour (constat A, `essaisEnEchec`) et deux relectures « 365Scores en retard » du jour (constat E,
 * `relusEnRetard`).
 */
export function aLire365({ ms, suivies, matchs, lus, essaisVides, relusEnDirect, essaisEnEchec, relusEnRetard } = {}) {
  const jourParis = jourDeParis(ms);
  const mardi = mardiRef365(ms);
  if (!jourParis) return [];
  const nuitChampionnats = [];
  const nuitCoupes = [];
  const mardis = [];
  for (const s of Array.isArray(suivies) ? suivies : []) {
    const league = s?.league;
    const vides = essaisVides?.[league];
    if (vides && vides.jour === jourParis && vides.n >= PLAFONDS_CLASSEMENTS_365.essaisVides) continue;
    const direct = relusEnDirect?.[league];
    if (direct && direct.jour === jourParis && direct.n >= PLAFONDS_CLASSEMENTS_365.enDirect) continue;
    const echecs = essaisEnEchec?.[league];
    if (echecs && echecs.jour === jourParis && echecs.n >= PLAFONDS_CLASSEMENTS_365.echecs) continue;
    const retard = relusEnRetard?.[league];
    if (retard && retard.jour === jourParis && retard.n >= PLAFONDS_CLASSEMENTS_365.enRetard) continue;
    const lu = lus?.[league] ?? null;
    const leMs = typeof lu?.le === 'string' ? Date.parse(lu.le) : NaN;
    let plusVieux = null;
    for (const m of Array.isArray(matchs) ? matchs : []) {
      if (m?.league !== league || typeof m.date !== 'string' || !(m.date.slice(0, 10) < jourParis)) continue;
      const debut = debutDuMatch(m);
      if (!Number.isFinite(debut)) continue;
      if (Number.isFinite(leMs) && !(debut > leMs)) continue;
      if (lu?.phaseFinie === true && m.compte !== true) continue;
      if (plusVieux === null || debut < plusVieux) plusVieux = debut;
    }
    const base = { league, id365: s.id365, coupe: s.coupe };
    if (plusVieux !== null) {
      (s.coupe ? nuitCoupes : nuitChampionnats).push({ ...base, pourquoi: 'nuit', plusVieux: new Date(plusVieux).toISOString() });
    } else if (!Number.isFinite(leMs) || jourDeParis(leMs) < mardi) {
      mardis.push({ ...base, pourquoi: 'mardi', plusVieux: null });
    }
  }
  const parMatch = (a, b) => compareTextes(a.plusVieux, b.plusVieux) || compareTextes(a.league, b.league);
  nuitChampionnats.sort(parMatch);
  nuitCoupes.sort(parMatch);
  mardis.sort((a, b) => compareTextes(a.league, b.league));
  return [...nuitChampionnats, ...nuitCoupes, ...mardis];
}

/**
 * Pas de requête pour L (A10) si un match de L du mémo des journées est en direct, ou ni fini, ni reporté, ni annulé et
 * commencé depuis moins de 3 h, ou qui commence dans moins de 15 minutes. `matchs` = [{ debut, statut }] (statut de statutDe365).
 */
export function sauteParLeMemo365(matchs, ms) {
  const maintenant = Number(ms);
  let pasFini = false;
  let bientot = false;
  for (const m of Array.isArray(matchs) ? matchs : []) {
    if (m?.statut === 'direct') return { raison: 'en-cours' };
    if (m?.statut === 'fini' || m?.statut === 'reporte' || m?.statut === 'annule') continue;
    const debut = Date.parse(m?.debut);
    if (!Number.isFinite(debut)) continue;
    if (debut <= maintenant && maintenant - debut < DELAIS_CLASSEMENTS_365.apresDebutMs) pasFini = true;
    else if (debut > maintenant && debut - maintenant < DELAIS_CLASSEMENTS_365.avantDebutMs) bientot = true;
  }
  if (pasFini) return { raison: 'pas-fini' };
  if (bientot) return { raison: 'bientot' };
  return null;
}

/**
 * Lot D-2a-b (constat E) : 365Scores en retard d'un match. Le plan a rendu « identique » en phase en cours (les joués de
 * 365Scores n'ont pas bougé depuis le relevé gardé), mais un match du magasin qui compte pour la table a commencé APRÈS le
 * plus récent relevé gardé des tables vérifiées (`plan.verifiees[].avant.fetchedAt`), et il y a au moins 3 h (donc fini) :
 * 365Scores ne l'a pas encore compté. Rend le début (ISO) du plus vieux de ces matchs, ou null.
 * Une phase finie n'est jamais « en retard » : ses chiffres sont arrêtés, et les matchs de la phase suivante comptent aussi
 * pour countsForTable (on relirait chaque jour une phase finie). `matchs` = ceux de L ({ date, kickoff, compte }).
 */
export function retardDe365({ resultat, matchs, ms } = {}) {
  if (resultat?.issue !== 'identique' || resultat.phaseFinie === true) return null;
  const verifiees = Array.isArray(resultat.plan?.verifiees) ? resultat.plan.verifiees : [];
  const releves = verifiees.map((v) => Date.parse(v?.avant?.fetchedAt)).filter(Number.isFinite);
  if (releves.length === 0) return null;
  const releve = Math.max(...releves);
  let premier = null;
  for (const m of Array.isArray(matchs) ? matchs : []) {
    if (m?.compte !== true) continue;
    const debut = debutDuMatch(m);
    if (!Number.isFinite(debut) || !(debut > releve) || !(Number(ms) - debut >= DELAIS_CLASSEMENTS_365.apresDebutMs)) continue;
    if (premier === null || debut < premier) premier = debut;
  }
  return premier === null ? null : new Date(premier).toISOString();
}

// =====================================================================================================================
// L'alerte et le statut de l'étape
// =====================================================================================================================

/** Lot D-2c (constat X) : un texte qui finit par UN point (pas de « .. » quand il en a déjà un). */
function avecPointFinal(texte) {
  const t = String(texte).trim();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

/**
 * Les lignes `pas-relu` (v2 § 1.7) : L à lire la nuit, pas lue à cette passe, dont le plus vieux match a plus de 48 h.
 * `cause` : un texte pour toutes, ou (lot D-2a-b, constat F) une fonction de l'entrée à lire qui rend la cause de CETTE
 * compétition. Lot D-2c (constats X et Y b) : le texte dit la DATE du plus vieux match non lu (fixe d'une passe à l'autre),
 * plus un nombre d'heures qui change à chaque passe (le journal de la recette notait « alerte changée » à chaque passe) ;
 * une seule forme d'heure (« 07/12 à 22 h 30 ») ; un seul point final, même quand la cause en a déjà un.
 */
export function lignesPasRelu365({ aLire, faites, ms, cause } = {}) {
  const lignes = [];
  const seuil = Math.round(DELAIS_CLASSEMENTS_365.pasReluMs / HEURE_MS);
  for (const a of Array.isArray(aLire) ? aLire : []) {
    if (faites?.[a?.league]?.lue === true) continue;
    if (a?.pourquoi !== 'nuit' || typeof a.plusVieux !== 'string') continue;
    const t = Date.parse(a.plusVieux);
    if (!Number.isFinite(t) || !(Number(ms) - t > DELAIS_CLASSEMENTS_365.pasReluMs)) continue;
    const laCause = typeof cause === 'function' ? cause(a) : cause;
    lignes.push({
      league: a.league,
      motif: 'pas-relu',
      detail: `Pas relue depuis plus de ${seuil} h : plus vieux match non lu le ${dateLisible(t)}. Cause : ${avecPointFinal(laCause ?? 'inconnue')}`
    });
  }
  return lignes;
}

// Les issues qui disent tout de L : ses lignes d'avant sont remplacées par celles de cette lecture.
const ISSUES_QUI_REMPLACENT = new Set(['ecrite', 'identique', 'verifiee', 'refusee']);
// Lot D-2a-b (constat D) : une bonne lecture sans écriture (générale vide hors saison, réponse de la saison d'avant) dit
// que 365Scores répond comme il faut : elle efface les lignes de LECTURE de L (pas celles d'un refus de la table).
const ISSUES_QUI_EFFACENT_LA_LECTURE = new Set(['vide-hors-saison', 'en-retard']);
const MOTIFS_DE_LECTURE = new Set(['vide', 'introuvable', 'parametre', 'forme', 'echec']);
// Les arrêts sérieux qui gardent l'étape en « warn » (v2 § 1.8). Lot D-2f (constat V) : + « inattendue » (deux compétitions
// en erreur, sans réussite entre elles, la dernière du client 365Scores : etapes365.js, enEchec ; lot D-3, h-C).
const ARRETS_SERIEUX = new Set(['acces-refuse', 'limite', 'pannes', 'panne', 'magasin', 'inattendue']);
// Lot D-3 (constat e-E) : le texte fixe d'une ligne « pas-relu » gardée parce que sa compétition n'est plus suivie.
const TEXTE_PAS_RELU_PLUS_SUIVIE = 'Compétition plus suivie : sa table du magasin n\'est plus relue.';
// Lot D-3 (constat U) : au plus trois textes réunis dans une ligne, puis « (et N de plus) ».
const TEXTES_REUNIS_AU_PLUS = 3;
const texteReuni = (textes) => (textes.length <= TEXTES_REUNIS_AU_PLUS
  ? textes.join(' ')
  : `${textes.slice(0, TEXTES_REUNIS_AU_PLUS).join(' ')} (et ${textes.length - TEXTES_REUNIS_AU_PLUS} de plus)`);

/**
 * L'alerte `classements365` (v2 § 1.8) : `{ value, lignesNeuves }`. Une ligne disparaît quand L est écrite, trouvée
 * identique ou vérifiée ; une ligne reprise garde son `depuis` ; les lignes `pas-relu` sont recalculées à chaque passe.
 * Une ligne est « neuve » si le jour de Paris de son `depuis` est celui de la passe. Lot D-2a-b (constat D) : une issue
 * « vide-hors-saison » ou « en-retard » efface les lignes de lecture de L (vide, introuvable, parametre, forme, echec).
 * Lot D-2c : une ligne neuve du même motif qu'une ligne d'avant garde le `depuis` d'avant et prend le texte NEUF (constat U) ;
 * `suivies` (les noms des compétitions suivies, quand il est donné) retire les lignes d'une compétition qui ne l'est plus
 * (constat Y a) ; sans `suivies`, tout est gardé, comme avant.
 * Lot D-2d (constat W) : une ligne d'une compétition qui n'est plus suivie n'est retirée que si la compétition n'a plus
 * AUCUNE table au magasin (`auMagasin` : les noms de magasin.liste(), toutes saisons) : tant qu'elle en a une, l'appli peut
 * encore la montrer (standingsService prend la saison des matchs, pas celle de D), et la ligne reste. Les compétitions
 * dont les lignes partent sont rendues (`retirees`, chacune une fois) pour le résumé de l'étape. Si `suivies` est vide ou
 * absent alors que l'alerte d'avant avait des lignes, RIEN n'est retiré à ce titre et `suiviesManquantes` est vrai
 * (l'étape passe en « warn ») ; une liste VIDE garde aussi les lignes « pas-relu » d'avant (sans compétition à lire, elles
 * ne peuvent pas être recalculées). Sans `auMagasin`, aucune ligne n'est retirée à ce titre (rien ne prouve que la table
 * n'est plus montrée). Lot D-2e (constat R) : une ligne « pas-relu » d'avant d'une compétition qui n'est plus suivie suit
 * la même règle que les autres motifs : gardée, son `depuis` d'avant (texte fixe depuis le lot D-3, constat e-E, plus
 * bas), tant qu'une table reste au magasin, ou sans `auMagasin` ; sinon partie, et la compétition rendue une fois dans
 * `retirees`. Lot D-2e (constat U) : toujours UNE ligne par compétition et motif ; deux lignes ou plus du même motif à la
 * même passe (des tables de la phase d'avant incomplètes) y mettent leurs textes, l'un après l'autre, au plus trois
 * (lot D-3, plus bas ; lot D-3b, constat i-I) (un texte égal n'est pas redit). Rend `{ value, lignesNeuves, retirees,
 * suiviesManquantes }`. Lot D-3 (constat e-E) : la « pas-relu » gardée d'une compétition plus suivie prend un texte fixe
 * (« Compétition plus suivie : sa table du magasin n'est plus relue. »), son `depuis` d'avant ; (constat U) au plus trois
 * textes réunis, puis « (et N de plus) », et seul un texte ÉGAL à un texte réuni est sauté.
 */
export function alerteClassements365({ avant, faites, pasRelus, ms, suivies, auMagasin } = {}) {
  const maintenant = new Date(Number(ms)).toISOString();
  const anciennes = Array.isArray(avant?.lignes) ? avant.lignes : [];
  const depuisDe = (league, motif) => anciennes.find((l) => l?.league === league && l?.motif === motif)?.depuis ?? null;
  const lignes = [];
  const present = (league, motif) => lignes.some((l) => l.league === league && l.motif === motif);
  // W : la liste des suivies n'est crue que si elle a au moins un nom ; vide ou absente, rien n'est retiré à son titre.
  const listeSure = Array.isArray(suivies) && suivies.length > 0;
  const listeVide = Array.isArray(suivies) && suivies.length === 0;
  const suiviesManquantes = !listeSure && anciennes.some((l) => l && typeof l.league === 'string');
  const toujoursSuivies = listeSure ? new Set(suivies) : null;
  const encoreAuMagasin = Array.isArray(auMagasin) ? new Set(auMagasin) : null;
  const pasReluNeuf = new Set((Array.isArray(pasRelus) ? pasRelus : []).filter(Boolean).map((l) => l.league));
  const retirees = [];
  for (const l of anciennes) {
    if (!l) continue;
    // Y a, W : plus suivie ET plus aucune table au magasin → la ligne part (la compétition dite une fois) ; sinon elle reste.
    // Lot D-2e (constat R) : cette règle passe AVANT celle des « pas-relu » : une ligne « pas-relu » d'une compétition plus
    // suivie la suit aussi (avant, elle partait sans un mot, même quand l'appli montrait encore la table).
    const plusSuivie = toujoursSuivies !== null && !toujoursSuivies.has(l.league);
    if (plusSuivie && encoreAuMagasin && !encoreAuMagasin.has(l.league)) {
      if (!retirees.includes(l.league)) retirees.push(l.league);
      continue;
    }
    // Les lignes « pas-relu » sont recalculées à chaque passe, sauf (et toujours remplacées par une pas-relu neuve) : W, une
    // liste VIDE garde celles d'avant (rien à recalculer) ; R, celles d'une compétition plus suivie mais dont une table reste
    // montrable (elle n'est plus lue : rien ne la recalcule, et la table n'est plus relue : la ligne le dit encore).
    if (l.motif === 'pas-relu' && (pasReluNeuf.has(l.league) || !(listeVide || plusSuivie))) continue;
    const f = faites?.[l.league];
    if (f && ISSUES_QUI_REMPLACENT.has(f.issue)) continue;
    if (f && ISSUES_QUI_EFFACENT_LA_LECTURE.has(f.issue) && MOTIFS_DE_LECTURE.has(l.motif)) continue;
    // U : la ligne neuve du même motif la remplace (texte neuf) ; la boucle suivante lui redonne le `depuis` d'avant.
    if (f && Array.isArray(f.lignes) && f.lignes.some((x) => x?.motif === l.motif)) continue;
    // Lot D-3 (constat e-E) : une « pas-relu » gardée parce que sa compétition n'est plus suivie (R : une table reste au
    // magasin, ou sans `auMagasin`) prend un texte fixe : sa cause d'avant (« reprise à la passe suivante »…) promettait une
    // relecture qui ne viendra plus. Elle garde son `depuis` ; la règle de sortie (plus haut) ne change pas. Une liste VIDE
    // (W : `plusSuivie` faux) garde la ligne d'avant telle quelle.
    if (l.motif === 'pas-relu' && plusSuivie) {
      lignes.push({ ...l, texte: TEXTE_PAS_RELU_PLUS_SUIVIE });
      continue;
    }
    lignes.push({ ...l });
  }
  // Lot D-3 (constat U) : les textes réunis de chaque ligne neuve de cette passe (la ligne → ses textes, dans l'ordre ; le
  // premier est le texte de la ligne, noté quand un deuxième arrive).
  const reunis = new Map();
  for (const [league, f] of Object.entries(faites ?? {})) {
    for (const l of Array.isArray(f?.lignes) ? f.lignes : []) {
      if (!l) continue;
      const texte = l.precision ? `${l.detail ?? l.motif} (${l.precision})` : l.detail ?? l.motif;
      // Lot D-2e (constat U) : toujours UNE ligne par compétition et motif ; une autre ligne du même motif, de cette passe
      // (deux tables de la phase d'avant incomplètes : deux clés, deux textes), AJOUTE son texte à la première au lieu
      // d'être sautée. Une ligne d'avant du même motif n'est jamais là : la ligne neuve la remplace (constat U du lot
      // D-2c, plus haut).
      // Lot D-3 (constat U) : un texte n'est sauté que s'il est ÉGAL à un texte déjà réuni (plus de `includes` sur le texte
      // réuni : un texte qui est un morceau d'un autre n'est plus perdu) ; au plus trois textes, puis « (et N de plus) ».
      // Lot D-3b (constat i-D, comportement gardé) : jusqu'à trois textes, aucun n'est perdu dans l'alerte. Au-delà, les
      // autres ne sont pas montrés dans l'alerte : ils sont comptés dans « (et N de plus) » et restent dans les détails de
      // la passe (faites[L].lignes) ; leurs clés sont quand même notées « dites » par l'étape (etapes365.js, dire) : une
      // table au-delà de la 3e n'est donc nommée dans l'alerte ni à cette passe ni aux suivantes.
      const premiere = lignes.find((x) => x.league === league && x.motif === l.motif);
      if (premiere) {
        const textes = reunis.get(premiere) ?? [premiere.texte];
        reunis.set(premiere, textes);
        if (!textes.includes(texte)) {
          textes.push(texte);
          premiere.texte = texteReuni(textes);
        }
        continue;
      }
      lignes.push({ league, motif: l.motif, texte, depuis: depuisDe(league, l.motif) ?? maintenant });
    }
  }
  for (const l of Array.isArray(pasRelus) ? pasRelus : []) {
    if (!l || present(l.league, 'pas-relu')) continue;
    lignes.push({ league: l.league, motif: 'pas-relu', texte: l.detail ?? 'pas-relu', depuis: depuisDe(l.league, 'pas-relu') ?? maintenant });
  }
  lignes.sort((a, b) => compareTextes(a.league, b.league) || compareTextes(a.motif, b.motif));
  const jourPasse = jourDeParis(Number(ms));
  const lignesNeuves = lignes.filter((l) => jourDeParis(l.depuis) === jourPasse);
  retirees.sort(compareTextes);
  if (lignes.length === 0) return { value: null, lignesNeuves, retirees, suiviesManquantes };
  let depuis = lignes[0].depuis;
  for (const l of lignes) if (Date.parse(l.depuis) < Date.parse(depuis)) depuis = l.depuis;
  return { value: { depuis, lignes, updatedAt: maintenant }, lignesNeuves, retirees, suiviesManquantes };
}

/**
 * Le statut de l'étape : `warn` s'il y a une ligne NEUVE du jour ou un arrêt sérieux, sinon `ok` (m4). Lot D-2d (constat W) :
 * `warn` aussi quand la liste des compétitions suivies est vide ou absente alors que l'alerte avait des lignes.
 */
export function statutClassements365({ lignesNeuves, arret, suiviesManquantes } = {}) {
  if (Array.isArray(lignesNeuves) && lignesNeuves.length > 0) return 'warn';
  if (arret && ARRETS_SERIEUX.has(arret.nature)) return 'warn';
  if (suiviesManquantes === true) return 'warn';
  return 'ok';
}

/**
 * Lot D-2d (constat X) : la cause d'une ligne « pas-relu » laissée par un arrêt de D, un texte FIXE par nature d'arrêt
 * (aucun nombre de requêtes, aucune heure) : la signature de l'alerte (classerLesEvenements.js) ne bouge plus d'une passe
 * à l'autre pour une même cause. Les chiffres de l'arrêt restent dans le résumé de l'étape (`arret.detail`). L'arrêt du
 * jour relu d'une passe d'avant (`arret-du-jour`) dit le même texte que la passe qui l'a posé (sa nature).
 */
export const CAUSES_D_ARRET_CLASSEMENTS_365 = Object.freeze({
  'acces-refuse': '365Scores a refusé l’accès aux classements : plus aucune requête de D jusqu’à la fin de l’arrêt du jour',
  limite: 'trop de requêtes pour 365Scores : plus aucune requête de D jusqu’à la fin de l’arrêt du jour',
  ferme: 'client 365Scores fermé : reprise à la passe suivante',
  budget: 'budget de requêtes de la passe épuisé : reprise à la passe suivante',
  'plafond-passe': 'plafond de requêtes de D pour la passe atteint : reprise à la passe suivante',
  'plafond-jour': 'plafond de requêtes de classement du jour atteint : reprise le lendemain',
  introuvables: 'trop de classements introuvables de suite : arrêt de D pour la passe',
  vides: 'trop de classements vides de suite : arrêt de D pour la passe',
  pannes: 'pannes de 365Scores de suite : arrêt de D pour la passe',
  magasin: 'base occupée ou en erreur : arrêt de D pour la passe',
  // Lot D-2f (constat V) : deux compétitions en erreur, sans réussite entre elles, la dernière du client 365Scores
  // (etapes365.js, enEchec ; la règle prudente du lot D-2h, commentaire du lot D-3, h-C).
  inattendue: 'erreurs inattendues, sans réussite entre elles : arrêt de D pour la passe'
});

/**
 * Lot D-3b (constat i-C) : la cause des compétitions laissées par l'arrêt « magasin » de DEUX compétitions en erreur, sans
 * réussite entre elles, la dernière venue de D ou de la base (la lecture des tables, le plan ou l'écriture :
 * etapes365.js, enEchec). L'arrêt « magasin » d'un VERROU garde `CAUSES_D_ARRET_CLASSEMENTS_365.magasin` (« base occupée ou
 * en erreur ») : les deux arrêts ont la même raison et la même nature, l'étape choisit le texte.
 */
export const CAUSE_DEUX_ERREURS_MAGASIN_365 = 'base occupée ou en erreur, ou erreur de D : arrêt de D pour la passe';

/** Lot D-2d (constat X) : le texte fixe de la cause d'un arrêt `{ raison, nature }` ; un arrêt inconnu est nommé tel quel. */
export function causeDeLArret365(arret) {
  if (!arret || typeof arret !== 'object') return 'arrêt de D';
  const cle = arret.raison === 'arret-du-jour' ? arret.nature : arret.raison;
  return Object.hasOwn(CAUSES_D_ARRET_CLASSEMENTS_365, String(cle)) ? CAUSES_D_ARRET_CLASSEMENTS_365[cle] : `arrêt de D (« ${cle ?? '?'} »)`;
}

// =====================================================================================================================
// La traduction : zones, pénalités, « identique », gardes
// =====================================================================================================================

/** Un mot de zone (`destinations[].name`) vers celui des lecteurs (v2 § 2.5) : { mot, inconnu }. */
export function zoneDe365(mot, league, zones = ZONES_365) {
  if (mot === null || mot === undefined) return { mot: null, inconnu: false };
  const propre = zones?.parCompetition?.[league];
  if (propre && Object.hasOwn(propre, mot)) return { mot: propre[mot], inconnu: false };
  if (zones?.general && Object.hasOwn(zones.general, mot)) return { mot: zones.general[mot], inconnu: false };
  if (MOTS_DEJA_LUS.some((motif) => motif.test(mot))) return { mot, inconnu: false };
  return { mot, inconnu: true };
}

/**
 * La pénalité de points de chaque club (v2 § 2.4 corrigé par A2) : Map(competitor.id → { deduction, note }).
 * écart = 3 V + N − points ; drapeau = hasPointsDeduction ; liste = somme des pointsDeductions du club ;
 * `rangee(id)` = |deduction| gardée au magasin pour ce club, ou null. Le signe écrit est toujours négatif.
 */
export function penalites365({ rangees, pointsDeductions, rangee } = {}) {
  const listes = new Map();
  for (const p of Array.isArray(pointsDeductions) ? pointsDeductions : []) {
    if (!p || p.competitorId === undefined || typeof p.points !== 'number') continue;
    listes.set(p.competitorId, (listes.get(p.competitorId) ?? 0) + p.points);
  }
  const sortie = new Map();
  for (const r of Array.isArray(rangees) ? rangees : []) {
    const id = r?.competitor?.id;
    const ecart = 3 * r.gamesWon + r.gamesEven - r.points;
    const drapeau = r.hasPointsDeduction === true;
    const liste = listes.has(id) ? listes.get(id) : undefined;
    let deduction = null;
    let note = null;
    if (ecart > 0 && drapeau) {
      deduction = -ecart;
      if (liste !== undefined && liste !== -ecart) note = 'penalite-desaccord';
    } else if (ecart > 0) {
      const gardee = typeof rangee === 'function' ? rangee(id) : null;
      if (gardee === ecart) {
        deduction = -ecart;
        note = 'penalite-gardee';
      } else note = 'ecart-sans-penalite';
    } else if (ecart === 0) {
      if (drapeau || (liste !== undefined && liste !== 0)) note = 'penalite-desaccord';
    } else note = 'points-au-dessus';
    sortie.set(id, { deduction, note });
  }
  return sortie;
}

// Les chiffres comparés (A6 et v2 § 4.3) : ni `description` ni `deduction` pour une phase finie.
const CHIFFRES = ['rank', 'played', 'won', 'drawn', 'lost', 'goalsFor', 'goalsAgainst', 'points'];
// `undefined` et 0 se lisent `null` (A6).
const dedNorm = (d) => (d === undefined || d === null || d === 0 ? null : d);
const estUneVue = (v) => v !== null && typeof v === 'object';

/** Les lignes d'une table du magasin (`rowsTexte`), ou null si le texte est illisible. */
function lireLignes(table) {
  if (!table || typeof table.rowsTexte !== 'string') return null;
  try {
    const v = JSON.parse(table.rowsTexte);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * « Identique », un seul sens (A6) : pour CHAQUE table de G, par teamId, mêmes clubs, mêmes chiffres, même zone, même
 * pénalité (undefined et 0 lus null), et la table gardée a ses vues. Une table neuve (null) n'est jamais identique.
 */
export function identique365(G, lignes) {
  if (!Array.isArray(G) || !Array.isArray(lignes) || G.length === 0 || G.length !== lignes.length) return false;
  return G.every((table, i) => {
    const gardees = lireLignes(table);
    const neuves = lignes[i];
    if (!gardees || !Array.isArray(neuves) || gardees.length !== neuves.length) return false;
    const parId = new Map(gardees.map((l) => [l?.teamId, l]));
    if (parId.size !== gardees.length) return false;
    return neuves.every((n) => {
      const g = parId.get(n?.teamId);
      return Boolean(g)
        && CHIFFRES.every((k) => g[k] === n[k])
        && (g.description ?? null) === (n.description ?? null)
        && dedNorm(g.deduction) === dedNorm(n.deduction)
        && estUneVue(g.home)
        && estUneVue(g.away);
    });
  });
}

/** Les gardes d'une table existante (v2 § 4.2), avec les pénalités levées acceptées à la main. */
function gardesDetaillees({ gardee, nouvelle, ms, league, season, tableName, differencesAcceptees = DIFFERENCES_ACCEPTEES_365 } = {}) {
  const anciennes = lireLignes(gardee) ?? [];
  const neuves = typeof nouvelle === 'string' ? JSON.parse(nouvelle) : nouvelle;
  if (!Array.isArray(neuves)) throw new TypeError('gardes365 : les lignes neuves sont illisibles');
  const nom = tableName ?? gardee?.tableName;
  const parId = new Map(anciennes.map((l) => [l?.teamId, l]));
  const nomDuClub = (n) => n.teamName ?? n.teamId;
  // 1. Moins de joués : un club, ou la somme.
  for (const n of neuves) {
    const a = parId.get(n?.teamId);
    if (a && n.played < a.played) {
      return { refus: { motif: 'moins-de-joues', detail: `« ${nom} » : ${nomDuClub(n)} passerait de ${a.played} à ${n.played} matchs joués.` }, acceptees: [] };
    }
  }
  const somme = (ls) => ls.reduce((t, l) => t + (Number(l?.played) || 0), 0);
  if (somme(neuves) < somme(anciennes)) {
    return { refus: { motif: 'moins-de-joues', detail: `« ${nom} » : ${somme(neuves)} matchs joués en tout chez 365Scores, ${somme(anciennes)} au magasin.` }, acceptees: [] };
  }
  // 2. Saut de joués : plus de (jours depuis le relevé gardé + 3) matchs gagnés par un club.
  const releve = Date.parse(gardee?.fetchedAt);
  const maintenant = Number(ms);
  const jours = Number.isFinite(releve) && Number.isFinite(maintenant) ? Math.max(0, (maintenant - releve) / JOUR_MS) : 0;
  for (const n of neuves) {
    const a = parId.get(n?.teamId);
    if (a && n.played - a.played > jours + 3) {
      return { refus: { motif: 'saut-de-joues', detail: `« ${nom} » : ${nomDuClub(n)} passerait de ${a.played} à ${n.played} matchs joués en ${Math.round(jours)} jours.` }, acceptees: [] };
    }
  }
  // 3. Pénalité disparue : une pénalité rangée ne s'efface jamais en silence.
  const acceptees = [];
  for (const n of neuves) {
    const a = parId.get(n?.teamId);
    if (!a || dedNorm(a.deduction) === null || dedNorm(n.deduction) !== null) continue;
    const acceptee = (Array.isArray(differencesAcceptees) ? differencesAcceptees : []).some((d) => d && d.motif === 'penalite-disparue'
      && d.league === league && d.season === season && d.tableName === nom && d.teamId === n.teamId);
    if (!acceptee) {
      return { refus: { motif: 'penalite-disparue', detail: `« ${nom} » : la pénalité ${a.deduction} de ${nomDuClub(n)} n'est plus chez 365Scores.` }, acceptees: [] };
    }
    acceptees.push(`« ${nom} » : pénalité ${a.deduction} de ${nomDuClub(n)} levée (DIFFERENCES_ACCEPTEES_365).`);
  }
  return { refus: null, acceptees };
}

/**
 * Les gardes d'une table existante (v2 § 4.2) : null, ou { motif, detail }. L'écrivain la rejoue dans sa transaction.
 * Entrée : { gardee: table du magasin, nouvelle: lignes (ou leur texte), ms, league?, season?, tableName?, differencesAcceptees? }.
 */
export function gardes365(entree) {
  return gardesDetaillees(entree ?? {}).refus;
}

// =====================================================================================================================
// Les contrôles d'une réponse (v2 § 2.2) et des vues (v2 § 2.6)
// =====================================================================================================================

const estObjet = (x) => x !== null && typeof x === 'object';
const ENTIERS_POSITIFS = ['gamePlayed', 'gamesWon', 'gamesEven', 'gamesLost', 'for', 'against'];

/** Un match en cours (statusGroup 3) de la compétition, dans games[], un nextMatch ou un detailedRecentForm. */
function enDirect365(rep) {
  const s = rep?.standings?.[0];
  if (!estObjet(s)) return false;
  const enCours = (m) => estObjet(m) && m.statusGroup === 3 && (m.competitionId === undefined || m.competitionId === null || m.competitionId === s.competitionId);
  if ((Array.isArray(rep.games) ? rep.games : []).some(enCours)) return true;
  return (Array.isArray(s.rows) ? s.rows : []).some((r) => enCours(r?.nextMatch) || (Array.isArray(r?.detailedRecentForm) ? r.detailedRecentForm : []).some(enCours));
}

/** Les positions d'un groupe (contrôle 5) : de 1, chacune la précédente (égalité vraie), son rang, ou la précédente + 1 après une égalité. */
function positionsValides(rangees) {
  if (!rangees.every((r) => Number.isInteger(r.position))) return false;
  const triees = [...rangees].sort((a, b) => a.position - b.position);
  let egalite = false;
  for (let i = 0; i < triees.length; i += 1) {
    const r = triees[i];
    if (i === 0) {
      if (r.position !== 1) return false;
      continue;
    }
    const p = triees[i - 1];
    if (r.position === p.position) {
      if (r.points !== p.points || r.for - r.against !== p.for - p.against || r.for !== p.for) return false;
      egalite = true;
    } else if (r.position !== i + 1 && !(egalite && r.position === p.position + 1)) return false;
  }
  return true;
}

/**
 * Les contrôles d'une réponse, dans l'ordre du § 2.2 (une vue saute le contrôle 5). Rend { forme, precision }, ou
 * { enCours }, ou { inconnus }, ou { s, blocs, gardees, sansGroupe, clubs } ; `s` dès que l'entrée est lisible.
 */
// [Lot D-6a (21/12/2026) : exportée pour les essais (T246, avec controlerVues) ; rien d'autre ne change]
export function controlerReponse365(rep, { id365, clubDe, vue = false }) {
  // 1. Une seule entrée, avec des rangées.
  if (!estObjet(rep) || !Array.isArray(rep.standings) || rep.standings.length !== 1) {
    return { forme: 'forme:entrees', precision: `${Array.isArray(rep?.standings) ? rep.standings.length : 0} entrée(s) dans standings` };
  }
  const s = rep.standings[0];
  if (!estObjet(s) || !Array.isArray(s.rows) || s.rows.length === 0) return { forme: 'forme:entrees', precision: 'aucune rangée' };
  // 2. La bonne compétition.
  if (s.competitionId !== id365) return { forme: 'forme:competition', precision: `compétition ${s.competitionId} au lieu de ${id365}`, s };
  // 2 bis (lot D-2a-b, constat A) : l'identité de la réponse en entiers ; elle va dans la marque (colonnes NOT NULL) : une
  // réponse sans seasonNum ou stageNum ferait lever l'écriture à chaque passe. Refus « forme », rien d'écrit, L lue.
  if (!Number.isSafeInteger(s.competitionId) || !Number.isSafeInteger(s.seasonNum) || !Number.isSafeInteger(s.stageNum)) {
    return { forme: 'forme:identite', precision: `competitionId ${s.competitionId}, seasonNum ${s.seasonNum}, stageNum ${s.stageNum}`, s };
  }
  // 3. Un match en cours : rien d'écrit, L pas lue.
  if (enDirect365(rep)) return { enCours: true, s };
  if (typeof s.displayName !== 'string' || s.displayName.trim() === '') return { forme: 'forme:nom', precision: 'displayName absent', s };
  // 4. Les rangées gardées : celles des groupes, s'il y en a.
  const groupes = Array.isArray(s.groups) ? s.groups : [];
  let blocs;
  const sansGroupe = [];
  if (groupes.length > 0) {
    if (!groupes.every((g) => estObjet(g) && g.num !== undefined && g.num !== null && typeof g.name === 'string' && g.name !== '')) {
      return { forme: 'forme:groupes', precision: 'groupe sans numéro ou sans nom', s };
    }
    // Lot D-2a-b (constat A) : le numéro de groupe va dans la marque (group_365) : un entier, sinon refus « forme ».
    if (!groupes.every((g) => Number.isSafeInteger(g.num))) return { forme: 'forme:groupes', precision: 'numéro de groupe non entier', s };
    blocs = groupes.map((g) => ({ groupe: { num: g.num, name: g.name }, rangees: s.rows.filter((r) => r?.groupNum === g.num) }));
    for (const r of s.rows) if (!groupes.some((g) => g.num === r?.groupNum)) sansGroupe.push(r?.competitor?.id);
    if (blocs.some((b) => b.rangees.length === 0)) return { forme: 'forme:groupes', precision: 'un groupe sans rangée', s };
  } else {
    blocs = [{ groupe: null, rangees: s.rows }];
  }
  const gardees = blocs.flatMap((b) => b.rangees);
  if (!gardees.every(estObjet)) return { forme: 'forme:entrees', precision: 'rangée illisible', s };
  // 5. Les positions, par groupe.
  if (!vue) {
    for (const b of blocs) {
      if (!positionsValides(b.rangees)) return { forme: 'forme:positions', precision: b.groupe ? `groupe ${b.groupe.name}` : 'table', s };
    }
  }
  // 6. Les chiffres de chaque rangée.
  for (const r of gardees) {
    const id = r.competitor?.id;
    if (!Number.isSafeInteger(id) || id <= 0) return { forme: 'forme:club', precision: `identifiant de club illisible : ${id}`, s };
    if (!ENTIERS_POSITIFS.every((k) => Number.isInteger(r[k]) && r[k] >= 0) || !Number.isInteger(r.points)) {
      return { forme: 'forme:chiffres', precision: `club 365Scores ${id}`, s };
    }
    if (r.gamePlayed !== r.gamesWon + r.gamesEven + r.gamesLost) {
      return { forme: 'forme:joues', precision: `club 365Scores ${id} : ${r.gamePlayed} joués pour ${r.gamesWon} + ${r.gamesEven} + ${r.gamesLost}`, s };
    }
    if (r.ratio !== r.for - r.against) return { forme: 'forme:ratio', precision: `club 365Scores ${id} : ratio ${r.ratio} pour ${r.for} − ${r.against}`, s };
  }
  // 7. Les clubs connus de l'annuaire.
  const clubs = new Map();
  const inconnus = [];
  for (const r of gardees) {
    const c = typeof clubDe === 'function' ? clubDe(r.competitor.id) : null;
    if (!estObjet(c) || typeof c.teamId !== 'string' || c.teamId === '') inconnus.push(r.competitor.id);
    else clubs.set(r.competitor.id, c);
  }
  if (inconnus.length > 0) return { inconnus, s };
  // 8. Un club, une rangée.
  const teamIds = new Set();
  for (const r of gardees) {
    const t = clubs.get(r.competitor.id).teamId;
    if (teamIds.has(t)) return { forme: 'forme:double-club', precision: `${t} sur deux rangées`, s };
    teamIds.add(t);
  }
  return { s, blocs, gardees, sansGroupe, clubs };
}

const CHAMPS_SOMMES = ['gamePlayed', 'gamesWon', 'gamesEven', 'gamesLost', 'for', 'against'];

/**
 * Les vues domicile et extérieur (v2 § 2.6) : d'abord un match en cours dans l'une d'elles ; puis les contrôles 1 à 4 et
 * 6 à 8 ; même compétition, saison, phase, groupes et clubs que la générale ; domicile + extérieur = générale, champ par champ.
 * [Lot D-6a (21/12/2026) : M-3] Un contrôle de forme raté rend aussi `etape: 'forme'` (les vues sont inutilisables) ; les
 * sommes passent TOUS les clubs et rendent `{ incoherente, etape: 'sommes', dom, ext, ecarts }` : `incoherente` est le
 * texte du premier écart, à l'octet d'avant ; `ecarts` donne chaque écart `{ id365, champ, dom, ext, generale }`.
 * Exportée pour les essais (T246).
 */
export function controlerVues(cg, reponses, { id365, clubDe }) {
  const vues = { domicile: reponses?.domicile, exterieur: reponses?.exterieur };
  if (enDirect365(vues.domicile) || enDirect365(vues.exterieur)) return { enCours: true };
  const parCote = {};
  for (const cote of ['domicile', 'exterieur']) {
    const c = controlerReponse365(vues[cote], { id365, clubDe, vue: true });
    if (c.enCours) return { enCours: true };
    if (c.forme) return { incoherente: `vue ${cote} : ${c.forme}${c.precision ? ` (${c.precision})` : ''}`, etape: 'forme' };
    if (c.inconnus) return { incoherente: `vue ${cote} : clubs inconnus ${c.inconnus.join(', ')}`, etape: 'forme' };
    if (c.s.seasonNum !== cg.s.seasonNum || c.s.stageNum !== cg.s.stageNum) return { incoherente: `vue ${cote} : autre saison ou autre phase que la générale`, etape: 'forme' };
    const numeros = (blocs) => JSON.stringify(blocs.map((b) => b.groupe?.num ?? null).sort());
    if (numeros(c.blocs) !== numeros(cg.blocs)) return { incoherente: `vue ${cote} : autres groupes que la générale`, etape: 'forme' };
    const parId = new Map(c.gardees.map((r) => [r.competitor.id, r]));
    if (parId.size !== cg.gardees.length || cg.gardees.some((r) => !parId.has(r.competitor.id) || parId.get(r.competitor.id).groupNum !== r.groupNum)) {
      return { incoherente: `vue ${cote} : autres clubs que la générale`, etape: 'forme' };
    }
    parCote[cote] = parId;
  }
  const ecarts = [];
  for (const r of cg.gardees) {
    const d = parCote.domicile.get(r.competitor.id);
    const e = parCote.exterieur.get(r.competitor.id);
    for (const k of CHAMPS_SOMMES) {
      if (d[k] + e[k] !== r[k]) ecarts.push({ id365: r.competitor.id, champ: k, dom: d[k], ext: e[k], generale: r[k] });
    }
  }
  if (ecarts.length > 0) {
    const x = ecarts[0];
    return { incoherente: `club 365Scores ${x.id365} : ${x.champ} domicile ${x.dom} + extérieur ${x.ext} ≠ générale ${x.generale}`, etape: 'sommes', dom: parCote.domicile, ext: parCote.exterieur, ecarts };
  }
  return { dom: parCote.domicile, ext: parCote.exterieur };
}

/**
 * Phase finie chez 365Scores (v2 § 4.3) : isCurrentStage === false, OU aucune rangée n'a de nextMatch de la même phase et
 * games[] n'a aucun match de cette phase à venir ou en cours.
 */
function phaseFinie365(rep) {
  const s = rep.standings[0];
  if (s.isCurrentStage === false) return true;
  const memePhase = (m) => estObjet(m) && m.competitionId === s.competitionId && m.seasonNum === s.seasonNum && m.stageNum === s.stageNum;
  const aVenir = s.rows.some((r) => memePhase(r?.nextMatch))
    || (Array.isArray(rep.games) ? rep.games : []).some((g) => memePhase(g) && [1, 2, 3].includes(g.statusGroup));
  return !aVenir;
}

/**
 * La saison de la réponse (v2 § 3.1) : les dates des matchs de la même compétition et du même seasonNum, dans les
 * detailedRecentForm des rangées gardées, sinon leurs nextMatch, sinon games[] ; toutes par seasonOf, toutes égales.
 */
function saisonDuClassement365(rep, league, cg) {
  const s = cg.s;
  const memeSaison = (m) => estObjet(m) && m.competitionId === s.competitionId && m.seasonNum === s.seasonNum && typeof m.startTime === 'string' && /^\d{4}-\d{2}-\d{2}/.test(m.startTime);
  let dates = cg.gardees.flatMap((r) => (Array.isArray(r.detailedRecentForm) ? r.detailedRecentForm : []).filter(memeSaison).map((m) => m.startTime));
  if (dates.length === 0) dates = cg.gardees.map((r) => r.nextMatch).filter(memeSaison).map((m) => m.startTime);
  if (dates.length === 0) dates = (Array.isArray(rep.games) ? rep.games : []).filter(memeSaison).map((m) => m.startTime);
  if (dates.length === 0) return { refus: 'Aucune date de match lisible dans la réponse : la saison est inconnue.' };
  const saisons = [...new Set(dates.map((d) => seasonOf(league, d.slice(0, 10))))].sort((a, b) => a - b);
  if (saisons.length !== 1) return { refus: `Les dates de la réponse tombent dans plusieurs saisons (${saisons.join(', ')}).` };
  return { saison: saisons[0] };
}

// =====================================================================================================================
// Le rapprochement des tables (v2 § 3.2 à § 3.4)
// =====================================================================================================================

/** L'ordre des lecteurs : `ord`, puis `table_name` en binaire (matchStatsRead.js:1138). */
const ordreDesLecteurs = (tables) => [...tables].sort((a, b) => (a.ord - b.ord) || compareTextes(a.tableName, b.tableName));
const cleTable = (saison, nom) => JSON.stringify([saison, nom]);
const identiteDe = (m) => ({ competition_365: m.competition_365, season_365: m.season_365, stage_365: m.stage_365, group_365: m.group_365 ?? null });
const cleIdentite = (i) => JSON.stringify([i.competition_365, i.season_365, i.stage_365, i.group_365 ?? null]);

/** Les tables lisibles (saison entière, nom texte). */
const tablesLisibles = (tables) => (Array.isArray(tables) ? tables : []).filter((t) => estObjet(t) && Number.isInteger(t.season) && typeof t.tableName === 'string');

/** Les marques VALIDES de L (marque.fetched_at = table.fetchedAt, A4), par table : Map(cleTable → marque). */
function marquesValides(league, tables, marques) {
  const parCle = new Map(tables.map((t) => [cleTable(t.season, t.tableName), t]));
  const valides = new Map();
  for (const m of Array.isArray(marques) ? marques : []) {
    if (!estObjet(m) || m.league !== league) continue;
    const cle = cleTable(m.season, m.table_name);
    const t = parCle.get(cle);
    if (t && m.fetched_at === t.fetchedAt && !valides.has(cle)) valides.set(cle, m);
  }
  return valides;
}

/** Le nom normalisé des doublons (accents, apostrophes, casse, espaces). */
const nomNormalise365 = (nom) => String(nom ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/['’‘`´]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const MOTS_DE_PHASE = [/\bapertura\b/i, /\bclausura\b/i];
/** La lettre de groupe d'un nom : à la fin pour un nom 365Scores, n'importe où pour une table du magasin. */
const lettreDeGroupe = (nom, aLaFin) => (aLaFin ? /\bgroup ([a-z])$/i : /\bgroup ([a-z])\b/i).exec(String(nom ?? ''))?.[1]?.toUpperCase() ?? null;
const sommeDesJoues = (lignes) => (lignes ?? []).reduce((t, l) => t + (Number(l?.played) || 0), 0);

/**
 * Le rapprochement (v2 § 3.2 à § 3.4, corrigé I5) : chaque table 365Scores { nom, identite, teamIds, joues } vers une
 * table de (L, saison) aux MÊMES clubs, par les pas 0 à 7 ; un pour un.
 * Rend { paires: [{ nom365, identite, tableName }], neuves: [nom365] } ou { refus: { motif: 'sans-depart', detail } }.
 */
export function rapprocherTables365({ league, saison, tables365, tables, marques, appariementsForces = APPARIEMENTS_FORCES_365 } = {}) {
  const toutes = tablesLisibles(tables);
  const tablesS = ordreDesLecteurs(toutes.filter((t) => t.season === saison));
  const valides = marquesValides(league, toutes, marques);
  const marqueDe = (t) => valides.get(cleTable(t.season, t.tableName)) ?? null;
  const lignesDe = new Map(tablesS.map((t) => [t.tableName, lireLignes(t)]));
  const clubsDe = new Map(tablesS.map((t) => [t.tableName, lignesDe.get(t.tableName) ? new Set(lignesDe.get(t.tableName).map((l) => l?.teamId)) : null]));
  const memesClubs = (a, b) => Boolean(a) && a.size === b.size && [...b].every((x) => a.has(x));

  // Les candidates (§ 3.2) : mêmes clubs exactement ; jamais une table marquée d'une AUTRE identité.
  const etats = (Array.isArray(tables365) ? tables365 : []).map((T) => {
    const ids = new Set(T.teamIds);
    const cle = cleIdentite(T.identite);
    const candidates = tablesS.filter((t) => {
      if (!memesClubs(clubsDe.get(t.tableName), ids)) return false;
      const m = marqueDe(t);
      return !m || cleIdentite(identiteDe(m)) === cle;
    });
    return { T, cle, candidates };
  });
  // Pas 2, pour toutes : les doublons (même nom normalisé) ; on garde le premier des lecteurs. Les écartés ne comptent
  // pas pour « la plus récente » du pas 5.
  const ecartees = new Set();
  for (const e of etats) {
    const premiers = new Set();
    e.sansDoublon = [];
    for (const t of e.candidates) {
      const n = nomNormalise365(t.tableName);
      if (premiers.has(n)) {
        ecartees.add(t.tableName);
        continue;
      }
      premiers.add(n);
      e.sansDoublon.push(t);
    }
  }
  let reference = null;
  for (const t of tablesS) {
    if (marqueDe(t) || ecartees.has(t.tableName)) continue;
    const f = Date.parse(t.fetchedAt);
    if (Number.isFinite(f) && (reference === null || f > reference)) reference = f;
  }
  const refus = (detail) => ({ refus: { motif: 'sans-depart', detail } });
  const paires = [];
  const neuves = [];
  for (const e of etats) {
    const { T } = e;
    const paire = (t) => paires.push({ nom365: T.nom, identite: T.identite, tableName: t.tableName });
    if (e.candidates.length === 0) {
      neuves.push(T.nom);
      continue;
    }
    // Pas 0 : la table déjà marquée de la même identité.
    const deja = e.candidates.find((t) => marqueDe(t) && cleIdentite(identiteDe(marqueDe(t))) === e.cle);
    if (deja) {
      paire(deja);
      continue;
    }
    // Pas 1 : l'appariement forcé.
    const force = (Array.isArray(appariementsForces) ? appariementsForces : []).find((a) => a && a.league === league && a.nom365 === T.nom);
    const forcee = force ? e.candidates.find((t) => t.tableName === force.tableName) : null;
    if (forcee) {
      paire(forcee);
      continue;
    }
    let restantes = e.sansDoublon;
    // Pas 3 : le mot de phase.
    for (const mot of MOTS_DE_PHASE) {
      if (mot.test(T.nom)) restantes = restantes.filter((t) => mot.test(t.tableName));
    }
    if (restantes.length === 0) return refus(`« ${T.nom} » : aucune table du magasin n'a son mot de phase (Apertura, Clausura).`);
    // Pas 4 : la lettre de groupe, quand au moins une candidate en a une.
    const lettre = lettreDeGroupe(T.nom, true);
    if (lettre && restantes.some((t) => lettreDeGroupe(t.tableName, false))) restantes = restantes.filter((t) => lettreDeGroupe(t.tableName, false) === lettre);
    // Pas 5 : les orphelines de FotMob (sans marque, relevées plus d'une heure avant la plus récente).
    if (reference !== null) restantes = restantes.filter((t) => marqueDe(t) || !(Date.parse(t.fetchedAt) < reference - DELAIS_CLASSEMENTS_365.orphelineMs));
    // Pas 6 : une phase ne perd pas de matchs. Il départage PLUSIEURS candidates ; une candidate seule passe à la garde
    // moins-de-joues (§ 4.2), qui refuse avec son motif exact (T7, v2 :887).
    if (restantes.length > 1) restantes = restantes.filter((t) => sommeDesJoues(lignesDe.get(t.tableName)) <= T.joues);
    // Pas 7 : une seule, sinon refus pour toute la compétition.
    if (restantes.length !== 1) {
      const noms = (restantes.length ? restantes : e.candidates).map((t) => `« ${t.tableName} »`).join(', ');
      return refus(`« ${T.nom} » : ${restantes.length} table(s) possible(s) au magasin parmi ${noms}.`);
    }
    paire(restantes[0]);
  }
  // Un pour un (§ 3.4).
  const prises = new Map();
  for (const p of paires) {
    if (prises.has(p.tableName)) return refus(`« ${p.tableName} » serait la table de deux tables 365Scores (« ${prises.get(p.tableName)} » et « ${p.nom365} »).`);
    prises.set(p.tableName, p.nom365);
  }
  return { paires, neuves };
}

// =====================================================================================================================
// Le plan
// =====================================================================================================================

/** Les tables 365Scores d'une réponse contrôlée : une par groupe, nommées « displayName » ou « displayName — groupe ». */
function tables365De(cg) {
  const s = cg.s;
  return cg.blocs.map((b) => ({
    nom: b.groupe ? `${s.displayName} — ${b.groupe.name}` : s.displayName,
    identite: { competition_365: s.competitionId, season_365: s.seasonNum, stage_365: s.stageNum, group_365: b.groupe ? b.groupe.num : null },
    teamIds: b.rangees.map((r) => cg.clubs.get(r.competitor.id).teamId),
    joues: b.rangees.reduce((t, r) => t + r.gamePlayed, 0),
    rangees: b.rangees
  }));
}

/**
 * Les noms de FotMob (v2 § 2.3, m9), pour teamName ET shortName, par teamId : l'ancienne ligne de la même table, une table
 * de (L, S), de (L, S − 1), de toute autre saison de L ; sinon l'annuaire (teamName seulement).
 */
function chercheurDeNoms(tables, saison) {
  const autresSaisons = [...new Set(tables.map((t) => t.season))].filter((x) => x !== saison && x !== saison - 1).sort((a, b) => b - a);
  const ordre = [saison, saison - 1, ...autresSaisons].flatMap((x) => ordreDesLecteurs(tables.filter((t) => t.season === x)));
  const cache = new Map();
  const lignesDe = (t) => {
    if (!cache.has(t)) cache.set(t, lireLignes(t) ?? []);
    return cache.get(t);
  };
  return (teamId, club, tableGardee) => {
    for (const t of tableGardee ? [tableGardee, ...ordre] : ordre) {
      const l = lignesDe(t).find((x) => estObjet(x) && x.teamId === teamId && typeof x.teamName === 'string' && x.teamName !== '');
      if (l) return { teamName: l.teamName, shortName: typeof l.shortName === 'string' ? l.shortName : null };
    }
    return { teamName: typeof club?.nomFotmob === 'string' ? club.nomFotmob : null, shortName: null };
  };
}

const CHAMPS_VUE = [['played', 'gamePlayed'], ['won', 'gamesWon'], ['drawn', 'gamesEven'], ['lost', 'gamesLost'], ['goalsFor', 'for'], ['goalsAgainst', 'against']];
/** Une vue (home ou away) comme camp() de FotMob. */
const vueDe = (r) => (r ? Object.fromEntries(CHAMPS_VUE.map(([cle, champ]) => [cle, r[champ]])) : null);

/**
 * Les lignes (forme de mapTable, 17 clés dans l'ordre) de chaque table de G, sans les vues. Les notes de pénalité et de
 * zone sont posées ici. `tablesS` sert aux pénalités d'une table neuve (une table de (L, S)).
 */
function traduireG(ctx, cg, G, saison, tablesS) {
  const s = cg.s;
  const destinations = new Map((Array.isArray(s.destinations) ? s.destinations : []).filter(estObjet).map((d) => [d.num, d.name]));
  const nomDe = chercheurDeNoms(ctx.tables, saison);
  for (const g of G) {
    const gardees = g.table ? lireLignes(g.table) ?? [] : [];
    const parId = new Map(gardees.filter(estObjet).map((l) => [l.teamId, l]));
    const rangee = (id365) => {
      const teamId = cg.clubs.get(id365)?.teamId;
      let l = parId.get(teamId);
      if (!g.table) {
        for (const t of tablesS) {
          const x = (lireLignes(t) ?? []).find((y) => estObjet(y) && y.teamId === teamId && dedNorm(y.deduction) !== null);
          if (x) {
            l = x;
            break;
          }
        }
      }
      const d = dedNorm(l?.deduction);
      return typeof d === 'number' ? Math.abs(d) : null;
    };
    const penalites = penalites365({ rangees: g.t365.rangees, pointsDeductions: s.pointsDeductions, rangee });
    g.lignes = g.t365.rangees.map((r) => {
      const club = cg.clubs.get(r.competitor.id);
      const nom = nomDe(club.teamId, club, g.table);
      const p = penalites.get(r.competitor.id);
      if (p.note) noter(ctx, p.note, `« ${nom.teamName ?? club.teamId} » (365Scores ${r.competitor.id}) : écart ${3 * r.gamesWon + r.gamesEven - r.points}, pénalité écrite ${p.deduction ?? 'aucune'}.`);
      const mot = r.destinationNum ? destinations.get(r.destinationNum) ?? null : null;
      const z = zoneDe365(mot, ctx.league, ctx.zones);
      // Lot D-2a (réponse 1 du lot D-1) : dite une seule fois par mot, avec sa clé (compétition + mot), comme sans-groupe ;
      // elle revient seulement pour un mot nouveau.
      if (z.inconnu) noter(ctx, 'zone-inconnue', `Mot de zone inconnu, écrit tel quel : « ${z.mot} ».`, `zone-inconnue|${ctx.league}|${z.mot}`);
      return {
        rank: r.position,
        teamId: club.teamId,
        teamName: nom.teamName,
        shortName: nom.shortName,
        teamLogo: null,
        played: r.gamePlayed,
        won: r.gamesWon,
        drawn: r.gamesEven,
        lost: r.gamesLost,
        goalsFor: r.for,
        goalsAgainst: r.against,
        goalDiff: r.for - r.against,
        points: r.points,
        deduction: p.deduction,
        description: z.mot,
        home: null,
        away: null
      };
    });
  }
}

/** Les lignes d'une table de G avec ses vues, en texte (les clés gardent leur ordre). */
function texteAvecVues(g, cv) {
  return JSON.stringify(g.lignes.map((l, i) => {
    const id = g.t365.rangees[i].competitor.id;
    return { ...l, home: vueDe(cv.dom.get(id)), away: vueDe(cv.ext.get(id)) };
  }));
}

const avantDe = (t) => ({ fetchedAt: t.fetchedAt, sha1: t.sha1, ord: t.ord });
const marque365 = (g, phaseFinie) => ({
  source: '365scores',
  competition_365: g.t365.identite.competition_365,
  season_365: g.t365.identite.season_365,
  stage_365: g.t365.identite.stage_365,
  group_365: g.t365.identite.group_365,
  nom_365: g.t365.nom,
  phase_courante_365: phaseFinie ? 0 : 1
});

function noter(ctx, code, detail, cle = null) {
  if (cle && (ctx.dites.has(cle) || ctx.notes.some((n) => n.cle === cle))) return;
  ctx.notes.push(cle ? { code, detail, cle } : { code, detail });
}
function ligner(ctx, motif, detail, cle = null) {
  if (cle && (ctx.dites.has(cle) || ctx.lignes.some((l) => l.cle === cle))) return;
  ctx.lignes.push(cle ? { league: ctx.league, motif, detail, cle } : { league: ctx.league, motif, detail });
}
function resultat(ctx, issue, { motif = null, detail = null, precision = null, phaseFinie = null, plan = null, lue }) {
  return { issue, motif, detail, precision, phaseFinie, plan, notes: ctx.notes, lignes: ctx.lignes, lue };
}
/** Un refus (I10) : rien dans le plan, une ligne d'alerte au motif exact, L lue. */
function refuser(ctx, motif, detail, phaseFinie, precision = null) {
  ctx.lignes.push(precision ? { league: ctx.league, motif, detail, precision } : { league: ctx.league, motif, detail });
  return resultat(ctx, 'refusee', { motif, detail, precision, phaseFinie, lue: true });
}
const differenceAcceptee = (ctx, saison, tableName, motif) => ctx.differencesAcceptees.some((d) => d && d.motif === motif
  && d.league === ctx.league && d.season === saison && d.tableName === tableName && d.teamId === undefined);

/**
 * Le plan d'une compétition (additif § 3). Entrée : { league, id365, reponses: { generale, domicile, exterieur }, tables,
 * marques, matchs, ms, clubDe, notesDites } (+ differencesAcceptees, appariementsForces, zones pour les essais).
 * Rend { issue, motif, detail, precision, phaseFinie, plan, notes, lignes, lue } ; issue : en-cours, vues-requises,
 * refusee, en-retard, identique, verifiee, ecrite. Les entrées ne sont jamais modifiées.
 */
export function planDesClassements365(entree) {
  const e = entree ?? {};
  const ctx = {
    league: e.league,
    id365: e.id365,
    reponses: estObjet(e.reponses) ? e.reponses : {},
    tables: tablesLisibles(e.tables),
    marques: Array.isArray(e.marques) ? e.marques : [],
    matchs: Array.isArray(e.matchs) ? e.matchs : [],
    ms: Number(e.ms),
    clubDe: e.clubDe,
    dites: new Set(Array.isArray(e.notesDites) ? e.notesDites : []),
    differencesAcceptees: Array.isArray(e.differencesAcceptees) ? e.differencesAcceptees : DIFFERENCES_ACCEPTEES_365,
    appariementsForces: Array.isArray(e.appariementsForces) ? e.appariementsForces : APPARIEMENTS_FORCES_365,
    zones: estObjet(e.zones) ? e.zones : ZONES_365,
    notes: [],
    lignes: [],
    // [Lot D-6a (21/12/2026) : ajout] La règle (f) : l'interrupteur (vrai seulement s'il est donné vrai) ; nos résultats
    // (`aMagasin` faux : pas encore demandés ; `undefined` lu `null`) ; la vue vide (« domicile » ou « exterieur ») ; la
    // mémoire de l'écart de matchs joués de L (ou null).
    arbitrage: e.arbitrage === true,
    aMagasin: Object.hasOwn(e, 'magasin'),
    magasin: e.magasin === undefined ? null : e.magasin,
    vueVide: e.vueVide === 'domicile' || e.vueVide === 'exterieur' ? e.vueVide : null,
    ecartAvant: estObjet(e.ecartAvant) ? e.ecartAvant : null
  };
  const gen = ctx.reponses.generale;
  const cg = controlerReponse365(gen, ctx);
  const phaseFinie = cg.s && !cg.forme ? phaseFinie365(gen) : null;
  if (cg.forme) return refuser(ctx, 'forme', cg.forme, null, cg.precision ?? null);
  if (cg.enCours) return resultat(ctx, 'en-cours', { phaseFinie, lue: false });
  if (cg.inconnus) return refuser(ctx, 'club-inconnu', `Clubs inconnus de l'annuaire 365Scores : ${cg.inconnus.join(', ')}.`, phaseFinie);
  const s = cg.s;
  if (cg.sansGroupe.length > 0) {
    noter(ctx, 'sans-groupe', `${cg.sansGroupe.length} rangée(s) hors des groupes ignorée(s) (365Scores ${cg.sansGroupe.join(', ')}).`,
      `sans-groupe|${ctx.league}|${s.competitionId}|${s.seasonNum}|${s.stageNum}`);
  }
  // La saison (v2 § 3.1).
  const saisonLue = saisonDuClassement365(gen, ctx.league, cg);
  if (saisonLue.refus) return refuser(ctx, 'saison-inattendue', saisonLue.refus, phaseFinie);
  if (ctx.tables.length === 0) return refuser(ctx, 'saison-inattendue', 'Aucune table de la compétition au magasin.', phaseFinie);
  const sMagasin = Math.max(...ctx.tables.map((t) => t.season));
  const s365 = saisonLue.saison;
  if (s365 < sMagasin) {
    noter(ctx, 'en-retard', `La réponse de 365Scores est de la saison ${s365}, le magasin en est à ${sMagasin} : rien d'écrit.`);
    return resultat(ctx, 'en-retard', { phaseFinie, lue: true });
  }
  if (s365 > sMagasin + 1) return refuser(ctx, 'saison-inattendue', `La réponse est de la saison ${s365}, le magasin en est à ${sMagasin}.`, phaseFinie);
  if (s365 === sMagasin + 1) return planSaisonNeuve(ctx, cg, phaseFinie, s365, sMagasin);
  return planSaison(ctx, cg, phaseFinie, s365);
}

/**
 * La tête (v2 § 3.6, A1) : les `ord` de G. Garde de la tête si la réponse a isCurrentStage === false et qu'une table hors
 * de G, marquée valide en phase courante d'une autre identité, vient avant G : rien ne bouge, les neuves après tout.
 * Sinon G passe en tête, sauf si elle y est déjà.
 */
function ordreDeTete(G, tablesS, valides, s) {
  const nomsG = new Set(G.filter((g) => g.table).map((g) => g.table.tableName));
  const identitesG = new Set(G.map((g) => cleIdentite(g.t365.identite)));
  const neuves = G.filter((g) => !g.table);
  const autres = tablesS.filter((t) => !nomsG.has(t.tableName));
  const M = tablesS.length ? Math.max(...tablesS.map((t) => t.ord)) : -1;
  const ords = new Map();
  const garderLesOrds = () => {
    let suivant = M + 1;
    for (const g of G) ords.set(g, g.table ? g.table.ord : suivant++);
  };
  if (s.isCurrentStage === false) {
    let dernierG = -1;
    tablesS.forEach((t, i) => {
      if (nomsG.has(t.tableName)) dernierG = i;
    });
    const gardee = tablesS.find((t, i) => {
      if (nomsG.has(t.tableName) || !(neuves.length > 0 || i < dernierG)) return false;
      const m = valides.get(cleTable(t.season, t.tableName));
      return Boolean(m) && m.phase_courante_365 === 1 && !identitesG.has(cleIdentite(identiteDe(m)));
    });
    if (gardee) {
      garderLesOrds();
      return { ords, gardee, deplacees: [] };
    }
  }
  if (neuves.length === 0) {
    const premieres = new Set(tablesS.slice(0, G.length).map((t) => t.tableName));
    if ([...nomsG].every((n) => premieres.has(n))) {
      garderLesOrds();
      return { ords, gardee: null, deplacees: [] };
    }
  }
  if (autres.length > 0) {
    const m = Math.min(...autres.map((t) => t.ord));
    G.forEach((g, i) => ords.set(g, m - G.length + i));
    return { ords, gardee: null, deplacees: G.filter((g) => g.table && g.table.ord !== ords.get(g)) };
  }
  garderLesOrds();
  return { ords, gardee: null, deplacees: [] };
}

/** Les gardes des tables neuves de S (A13), dans l'ordre : club-hors-ligue, clubs-changes, nom-deja-pris. */
function gardesDesNeuves(ctx, cg, neuves, tablesS, valides) {
  const clubsDeS = new Set();
  for (const t of tablesS) for (const l of lireLignes(t) ?? []) if (estObjet(l)) clubsDeS.add(l.teamId);
  const hors = [];
  for (const T of neuves) {
    for (const r of T.rangees) {
      const c = cg.clubs.get(r.competitor.id);
      const nom = `${c.nomFotmob ?? c.teamId} (${r.competitor.id})`;
      if (!clubsDeS.has(c.teamId) && !hors.includes(nom)) hors.push(nom);
    }
  }
  if (hors.length > 0) return { motif: 'club-hors-ligue', detail: `Clubs absents de toutes les tables de la saison : ${hors.join(', ')}.` };
  for (const T of neuves) {
    const ids = new Set(T.teamIds);
    const cle = cleIdentite(T.identite);
    for (const t of tablesS) {
      const m = valides.get(cleTable(t.season, t.tableName));
      if (!m || cleIdentite(identiteDe(m)) !== cle) continue;
      const leurs = new Set((lireLignes(t) ?? []).filter(estObjet).map((l) => l.teamId));
      const enMoins = [...leurs].filter((x) => !ids.has(x)).length;
      const enPlus = [...ids].filter((x) => !leurs.has(x)).length;
      const ecart = Math.max(enMoins, enPlus);
      if (ecart >= 1 && ecart <= 2) {
        return { motif: 'clubs-changes', detail: `« ${T.nom} » : ${enMoins} club(s) en moins et ${enPlus} en plus que « ${t.tableName} », marquée de la même identité.` };
      }
    }
  }
  const nomsS = new Set(tablesS.map((t) => t.tableName));
  const pris = new Set();
  for (const T of neuves) {
    if (nomsS.has(T.nom) || pris.has(T.nom)) return { motif: 'nom-deja-pris', detail: `Le nom « ${T.nom} » est déjà pris dans la saison par une autre table.` };
    pris.add(T.nom);
  }
  return null;
}

/** La ligne `phase-precedente-incomplete` (v2 § 4.3, m12), quand une nouvelle identité de phase arrive. */
function lignePhasePrecedente(ctx, cg, G, tablesS, valides) {
  const s = cg.s;
  const memePhase = (m) => m && m.competition_365 === s.competitionId && m.season_365 === s.seasonNum && m.stage_365 === s.stageNum;
  if (G.some((g) => g.table && memePhase(valides.get(cleTable(g.table.season, g.table.tableName))))) return;
  const debuts = cg.gardees.flatMap((r) => (Array.isArray(r.detailedRecentForm) ? r.detailedRecentForm : []))
    .filter((m) => estObjet(m) && m.competitionId === s.competitionId && m.seasonNum === s.seasonNum && m.stageNum === s.stageNum)
    .map((m) => Date.parse(m.startTime)).filter(Number.isFinite);
  const premier = debuts.length ? Math.min(...debuts) : ctx.ms;
  const nomsG = new Set(G.filter((g) => g.table).map((g) => g.table.tableName));
  for (const t of tablesS) {
    if (nomsG.has(t.tableName)) continue;
    const m = valides.get(cleTable(t.season, t.tableName));
    if (!m || m.competition_365 !== s.competitionId || m.season_365 !== s.seasonNum || m.stage_365 === s.stageNum) continue;
    const joues = new Set((lireLignes(t) ?? []).filter(estObjet).map((l) => l.played));
    const releve = Date.parse(t.fetchedAt);
    const tard = ctx.matchs.find((x) => estObjet(x) && x.league === ctx.league && x.compte === true && debutDuMatch(x) > releve && debutDuMatch(x) < premier);
    if (joues.size > 1 || tard) {
      const pourquoi = joues.size > 1 ? 'ses clubs n’ont pas tous le même nombre de matchs joués' : `un match du ${dateLisible(debutDuMatch(tard))} compte, joué après son relevé du ${dateLisible(t.fetchedAt)}`;
      ligner(ctx, 'phase-precedente-incomplete', `« ${t.tableName} » (phase d'avant, stage ${m.stage_365}) est incomplète : ${pourquoi}.`,
        `phase-precedente-incomplete|${ctx.league}|${s.competitionId}|${s.seasonNum}|${s.stageNum}|${t.tableName}`);
    }
  }
}

/** Le plan dans la saison S du magasin (v2 § 3.2 à § 4.5). */
function planSaison(ctx, cg, phaseFinie, saison) {
  const s = cg.s;
  const tablesS = ordreDesLecteurs(ctx.tables.filter((t) => t.season === saison));
  const valides = marquesValides(ctx.league, ctx.tables, ctx.marques);
  const t365 = tables365De(cg);
  const rap = rapprocherTables365({ league: ctx.league, saison, tables365: t365, tables: ctx.tables, marques: ctx.marques, appariementsForces: ctx.appariementsForces });
  if (rap.refus) return refuser(ctx, rap.refus.motif, rap.refus.detail, phaseFinie);
  const parNom365 = new Map(rap.paires.map((p) => [p.nom365, tablesS.find((t) => t.tableName === p.tableName)]));
  const neuves = t365.filter((T) => !parNom365.has(T.nom));
  if (neuves.length > 0) {
    const r = gardesDesNeuves(ctx, cg, neuves, tablesS, valides);
    if (r) return refuser(ctx, r.motif, r.detail, phaseFinie);
  }
  const G = t365.map((T) => {
    const table = parNom365.get(T.nom) ?? null;
    return { t365: T, table, nom: table ? table.tableName : T.nom, change: !table };
  });
  traduireG(ctx, cg, G, saison, tablesS);
  const gardeesG = G.filter((g) => g.table);
  const plan = { league: ctx.league, season: saison, ecritures: [], ordres: [], verifiees: [] };
  const tete = ordreDeTete(G, tablesS, valides, s);
  const poserLaTete = () => {
    if (tete.gardee) noter(ctx, 'tete-gardee', `« ${tete.gardee.tableName} » (phase courante marquée par D) reste en tête : aucun ord ne bouge.`);
    if (tete.deplacees.length > 0) noter(ctx, 'tete-deplacee', `Passée(s) en tête : ${tete.deplacees.map((g) => `« ${g.nom} » (${g.table.ord} → ${tete.ords.get(g)})`).join(', ')}.`);
  };
  const verifier = (issue) => {
    for (const g of G) {
      const m = valides.get(cleTable(g.table.season, g.table.tableName));
      plan.verifiees.push({ tableName: g.nom, avant: avantDe(g.table), marque: { ...marque365(g, phaseFinie), source: m ? m.source : 'fotmob' } });
      const ord = tete.ords.get(g);
      if (ord !== g.table.ord) plan.ordres.push({ tableName: g.nom, avant: avantDe(g.table), ord });
    }
    poserLaTete();
    lignePhasePrecedente(ctx, cg, G, tablesS, valides);
    return resultat(ctx, issue, { phaseFinie, plan, lue: true });
  };

  if (phaseFinie) {
    // Phase finie (v2 § 4.3) : jugée sur les chiffres seuls.
    for (const g of gardeesG) {
      const v = comparerPhaseFinie(lireLignes(g.table) ?? [], g.lignes);
      if (v.verdict === 'moins') return refuser(ctx, 'moins-de-joues', `« ${g.nom} » : 365Scores a moins de matchs joués que le magasin.`, phaseFinie);
      if (v.verdict === 'completer') g.change = true;
      else if (v.verdict === 'rang-seul') noter(ctx, 'rang-seul', `« ${g.nom} » : seuls les rangs de ${v.clubs.map((l) => l.teamName ?? l.teamId).join(' et ')} sont échangés.`);
      else if (v.verdict === 'differente') {
        if (!differenceAcceptee(ctx, saison, g.table.tableName, 'phase-finie-differente')) {
          return refuser(ctx, 'phase-finie-differente', `« ${g.nom} » : phase finie, mêmes matchs joués, chiffres différents (${v.clubs.map((l) => l.teamName ?? l.teamId).join(', ')}).`, phaseFinie);
        }
        noter(ctx, 'difference-acceptee', `« ${g.nom} » : phase finie différente, écrite (DIFFERENCES_ACCEPTEES_365).`);
        g.change = true;
      }
    }
    if (!G.some((g) => g.change)) return verifier('verifiee');
  } else {
    // Phase en cours (A6) : identique → rien d'écrit, sauf la redatation (A8).
    if (neuves.length === 0 && identique365(gardeesG.map((g) => g.table), gardeesG.map((g) => g.lignes))) {
      const plusRecente = Math.max(...tablesS.map((t) => Date.parse(t.fetchedAt)).filter(Number.isFinite));
      const plusVieilleG = Math.min(...gardeesG.map((g) => Date.parse(g.table.fetchedAt)).filter(Number.isFinite));
      if (plusRecente - plusVieilleG > DELAIS_CLASSEMENTS_365.orphelineMs) {
        for (const g of G) plan.ecritures.push({ tableName: g.nom, rowsTexte: g.table.rowsTexte, nouvelle: false, avant: avantDe(g.table), ord: tete.ords.get(g), marque: marque365(g, phaseFinie) });
        noter(ctx, 'redatee', `Phase identique, redatée : une table de la saison est plus récente d'au moins une heure (${G.map((g) => `« ${g.nom} »`).join(', ')}).`);
        poserLaTete();
        lignePhasePrecedente(ctx, cg, G, tablesS, valides);
        return resultat(ctx, 'ecrite', { phaseFinie, plan, lue: true });
      }
      return verifier('identique');
    }
    for (const g of gardeesG) if (!identique365([g.table], [g.lignes])) g.change = true;
  }
  // Les gardes des tables gardées qui changent (v2 § 4.2).
  for (const g of gardeesG.filter((x) => x.change)) {
    const r = gardesDetaillees({ gardee: g.table, nouvelle: g.lignes, ms: ctx.ms, league: ctx.league, season: saison, tableName: g.table.tableName, differencesAcceptees: ctx.differencesAcceptees });
    if (r.refus) return refuser(ctx, r.refus.motif, r.refus.detail, phaseFinie);
    for (const a of r.acceptees) noter(ctx, 'difference-acceptee', a);
  }
  // [Lot D-6a (21/12/2026) : déplacé, sans changement de ce qu'il rend] L'écriture de toute G, en une fonction : le chemin
  // d'aujourd'hui l'appelle avec les vues de 365Scores (texteAvecVues), la règle (f) avec les tableaux de nos résultats.
  // Toute G est écrite, à la même heure (I9) ; une table sans changement garde son texte à l'octet.
  const ecrireG = (texteDe) => {
    for (const g of G) {
      plan.ecritures.push({
        tableName: g.nom,
        rowsTexte: g.change ? texteDe(g) : g.table.rowsTexte,
        nouvelle: !g.table,
        avant: g.table ? avantDe(g.table) : null,
        ord: tete.ords.get(g),
        marque: marque365(g, phaseFinie)
      });
    }
    if (neuves.length > 0) {
      const detail = neuves.map((T) => `« ${T.nom} » (${T.rangees.map((r) => G.find((g) => g.t365 === T).lignes.find((l) => l.teamId === cg.clubs.get(r.competitor.id).teamId)?.teamName ?? r.competitor.id).join(', ')})`).join(' ; ');
      noter(ctx, 'table-neuve', `Table(s) neuve(s) de la saison ${saison} : ${detail}.`);
    }
    poserLaTete();
    lignePhasePrecedente(ctx, cg, G, tablesS, valides);
    return resultat(ctx, 'ecrite', { phaseFinie, plan, lue: true });
  };
  // [Lot D-6a (21/12/2026) : ajout] La règle (f), sous l'interrupteur seulement. La portée (P1 à P4) est jugée avant de
  // demander nos résultats : une phase en cours, une seule table chez 365Scores (sans groupe), une seule table de la
  // saison au magasin, appariée, aucune table neuve. Hors portée : le refus d'avant, qui dit pourquoi rien n'est comparé.
  // Aucun raccourci du « figé » ici : les vues sont toujours redemandées (décision du 21/12, consigne D-6a § 10).
  const horsPortee = ctx.arbitrage ? horsPorteeDe365(phaseFinie, t365, tablesS, neuves, G) : null;
  const arbitrer = (cv) => {
    if (!ctx.aMagasin) return { ...resultat(ctx, 'magasin-requis', { phaseFinie, lue: false }), season: saison };
    const a = arbitrageDuMagasin365({ g: G[0], cv, vueVide: ctx.vueVide, magasin: ctx.magasin, saison, ecartAvant: ctx.ecartAvant, ms: ctx.ms });
    if (a.cas === 1) {
      const parClub = new Map(ctx.magasin.rows.map((r) => [r.teamId, r]));
      const mots = motsDeLaRegleF365(a, G[0], cv, ctx.vueVide, ctx.league, saison);
      ligner(ctx, 'vues-du-magasin', mots.texte, mots.cle);
      noter(ctx, 'vues-du-magasin', mots.note);
      return { ...ecrireG((g) => texteAvecVuesDuMagasin(g, parClub)), arbitrage: a };
    }
    if (a.cas === 3) return { ...resultat(ctx, 'retard-365', { phaseFinie, lue: false }), arbitrage: a };
    if (a.cas === 4) return { ...resultat(ctx, 'retard-magasin', { phaseFinie, lue: false }), arbitrage: a };
    const debut = cv ? cv.incoherente : `vue ${ctx.vueVide === 'exterieur' ? 'extérieur' : 'domicile'} : vide alors que la générale est remplie`;
    const suite = a.cas === 'hors-portee' || a.cas === 'clubs-differents' ? `pas comparé à nos résultats : ${a.raison}` : a.raison;
    return { ...refuser(ctx, 'vues-incoherentes', `${debut} ; ${suite}`, phaseFinie), arbitrage: a };
  };
  if (ctx.arbitrage && ctx.vueVide && horsPortee === null) return arbitrer(null);
  // Les vues : jamais d'écriture sans elles (R2-3).
  if (!estObjet(ctx.reponses.domicile) || !estObjet(ctx.reponses.exterieur)) return resultat(ctx, 'vues-requises', { phaseFinie, lue: false });
  const cv = controlerVues(cg, ctx.reponses, ctx);
  if (cv.enCours) return resultat(ctx, 'en-cours', { phaseFinie, lue: false });
  if (cv.incoherente && !ctx.arbitrage) return refuser(ctx, 'vues-incoherentes', cv.incoherente, phaseFinie);
  // [Lot D-6a (21/12/2026) : ajout] Sous l'interrupteur : hors portée, le refus dit pourquoi ; sinon, la règle (f).
  if (cv.incoherente && horsPortee !== null) return refuser(ctx, 'vues-incoherentes', `${cv.incoherente} ; pas comparé à nos résultats : ${horsPortee}`, phaseFinie);
  if (cv.incoherente) return arbitrer(cv);
  return ecrireG((g) => texteAvecVues(g, cv));
}

// =====================================================================================================================
// [Lot D-6a (21/12/2026) : ajout, début] La règle (f) : arbitrer la générale de 365Scores par nos résultats
// (conception D-6 v2 § 2, additif v3 A1 à A3, consigne D-6a § 2.2)
// =====================================================================================================================

const SIX_ZEROS_365 = Object.freeze({ played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 });
/** Les six nombres comparés, dans l'ordre de CHAMPS_VUE, en mots. */
const MOTS_DES_CHAMPS_365 = Object.freeze({ played: 'joués', won: 'victoires', drawn: 'nuls', lost: 'défaites', goalsFor: 'buts pour', goalsAgainst: 'buts contre' });
const MOTS_DES_SOMMES_365 = Object.freeze({ gamePlayed: 'joués', gamesWon: 'victoires', gamesEven: 'nuls', gamesLost: 'défaites', for: 'buts pour', against: 'buts contre' });
/** Une liste de clubs dans un texte : 3 au plus, puis « ; et N de plus » (la liste complète est dans `arbitrage`). */
const CLUBS_NOMMES_AU_PLUS_365 = 3;
const borneeDe365 = (textes, sep = ' ; ') => (textes.length > CLUBS_NOMMES_AU_PLUS_365
  ? `${textes.slice(0, CLUBS_NOMMES_AU_PLUS_365).join(sep)} ; et ${textes.length - CLUBS_NOMMES_AU_PLUS_365} de plus`
  : textes.join(sep));
const clubsEnMots365 = (n) => `${n} ${n > 1 ? 'clubs' : 'club'}`;
/** Les six nombres d'une rangée (forme de mapTable ou de nos résultats), clés dans l'ordre de CHAMPS_VUE. */
const sixDe365 = (o) => Object.fromEntries(CHAMPS_VUE.map(([k]) => [k, o?.[k]]));
const memesSix365 = (a, b) => CHAMPS_VUE.every(([k]) => a?.[k] === b?.[k]);

/** La portée de la règle (P2 à P4 ; P1 est le chemin planSaison) : null dans la portée, sinon la raison en mots. */
function horsPorteeDe365(phaseFinie, t365, tablesS, neuves, G) {
  if (phaseFinie) return 'phase finie';
  if (t365.some((T) => T.identite.group_365 !== null)) return 'groupes';
  if (t365.length !== 1 || tablesS.length !== 1) return 'plusieurs tables';
  if (neuves.length > 0 || !G[0].table) return 'table neuve';
  return null;
}

/**
 * La règle (f), pure (exportée pour les essais). `g` : la table unique de G (lignes de la générale, rangées de 365Scores) ;
 * `cv` : ce que rend controlerVues (null pour une vue vide) ; `magasin` : nos résultats (standingsFromStore, ou null) ;
 * `ecartAvant` : la mémoire de L. Compare, club par club (`teamId`), les six nombres de la générale à ceux de nos
 * résultats. Rend `{ cas, raison, clubs, forme, m2, empreinte, ecart, vues }` :
 *  - cas 1 : aucun club à écart (la table s'écrit) ; m2 = les clubs aux vues cohérentes dont le domicile ou l'extérieur
 *    diffère du nôtre (sommes fausses seulement, sinon null) ;
 *  - cas 2 : vues passées aux sommes, et pour chaque club à écart, domicile + extérieur de 365Scores = nos résultats ;
 *  - cas 3 (`retard-365`) : chaque club à écart diffère par les joués, et nous en avons PLUS pour tous ; cas 4
 *    (`retard-magasin`) : MOINS pour tous ; 'fige' : le même écart (même saison, même empreinte) depuis 24 h au moins ;
 *  - cas 5 : le reste ; 'clubs-differents' ; 'hors-portee' (aucun match compté, autre saison, club sans identifiant).
 * `empreinte` : un texte pour 3, 4 et figé ; null pour 1, 2, 5 et clubs différents ; absente sans comparaison.
 * `forme` : 'sommes', 'vues-egales' (domicile = extérieur = générale), 'forme' ou 'vue-vide'. `vues` : les clubs aux
 * sommes fausses (la liste complète de la ligne d'information).
 */
export function arbitrageDuMagasin365({ g, cv = null, vueVide = null, magasin, saison, ecartAvant = null, ms } = {}) {
  const ids365 = g.t365.rangees.map((r) => r.competitor.id);
  const nomDe = (x) => x.teamName ?? x.teamId;
  const forme = vueVide ? 'vue-vide'
    : cv?.etape === 'sommes' ? (ids365.every((id, i) => memesSix365(vueDe(cv.dom.get(id)), sixDe365(g.lignes[i])) && memesSix365(vueDe(cv.ext.get(id)), sixDe365(g.lignes[i]))) ? 'vues-egales' : 'sommes')
      : 'forme';
  const vues = [];
  if (forme === 'sommes') {
    for (const x of cv.ecarts) {
      let v = vues.find((y) => y.id365 === x.id365);
      if (!v) {
        const i = ids365.indexOf(x.id365);
        vues.push((v = { id365: x.id365, teamId: g.lignes[i].teamId, nom: nomDe(g.lignes[i]), ecarts: [] }));
      }
      v.ecarts.push({ champ: x.champ, dom: x.dom, ext: x.ext, generale: x.generale });
    }
  }
  const issue = (cas, raison, clubs, { m2 = null, empreinte, ecart = null } = {}) => ({ cas, raison, clubs, forme, m2, ...(empreinte === undefined ? {} : { empreinte }), ecart, vues });
  // P5 et P6 : nos résultats de la saison S, chaque club avec son identifiant, les mêmes clubs.
  if (!estObjet(magasin) || !Array.isArray(magasin.rows)) return issue('hors-portee', 'aucun match compté', []);
  if (magasin.season !== saison) return issue('hors-portee', 'autre saison', []);
  if (magasin.rows.some((r) => !estObjet(r) || r.teamId === null || r.teamId === undefined)) return issue('hors-portee', 'club sans identifiant', []);
  const nous = new Map(magasin.rows.map((r) => [r.teamId, r]));
  const chez365 = new Set(g.lignes.map((l) => l.teamId));
  // Un club à 0 match chez 365Scores (six zéros) et absent de nos résultats compte comme égal.
  const absentsDeNous = g.lignes.filter((l) => !nous.has(l.teamId) && !memesSix365(sixDe365(l), SIX_ZEROS_365));
  const absentsDe365 = magasin.rows.filter((r) => !chez365.has(r.teamId));
  if (absentsDeNous.length > 0 || absentsDe365.length > 0) {
    const parties = [
      absentsDeNous.length > 0 ? `absents de nos résultats : ${borneeDe365(absentsDeNous.map(nomDe), ', ')}` : null,
      absentsDe365.length > 0 ? `absents de 365Scores : ${borneeDe365(absentsDe365.map(nomDe), ', ')}` : null
    ].filter(Boolean);
    const clubs = [...absentsDeNous.map((l) => ({ teamId: l.teamId, nom: nomDe(l), absentDe: 'nos résultats' })), ...absentsDe365.map((r) => ({ teamId: r.teamId, nom: nomDe(r), absentDe: '365Scores' }))];
    return issue('clubs-differents', `clubs différents (${parties.join(' ; ')})`, clubs, { empreinte: null });
  }
  // La comparaison : les six nombres de CHAQUE club.
  const clubs = [];
  g.lignes.forEach((l, i) => {
    const n = sixDe365(nous.get(l.teamId) ?? SIX_ZEROS_365);
    const champs = CHAMPS_VUE.map(([k]) => k).filter((k) => l[k] !== n[k]);
    if (champs.length > 0) clubs.push({ teamId: l.teamId, id365: ids365[i], nom: nomDe(l), champs, generale: sixDe365(l), nous: n });
  });
  if (clubs.length === 0) return issue(1, null, [], { m2: forme === 'sommes' ? m2De365(g, cv, nous) : null, empreinte: null });
  // Cas 2 (avant les retards) : 365Scores se contredit ; ses vues disent nos résultats.
  if (cv?.etape === 'sommes') {
    const sommes = (id) => Object.fromEntries(CHAMPS_VUE.map(([k, champ]) => [k, cv.dom.get(id)[champ] + cv.ext.get(id)[champ]]));
    if (clubs.every((x) => memesSix365(sommes(x.id365), x.nous))) {
      const textes = clubs.map((x) => `${x.nom} (générale : ${x.champs.map((k) => `${MOTS_DES_CHAMPS_365[k]} ${x.generale[k]}`).join(', ')} ; domicile + extérieur et nos résultats : ${x.champs.map((k) => `${MOTS_DES_CHAMPS_365[k]} ${x.nous[k]}`).join(', ')})`);
      return issue(2, `365Scores se contredit pour ${clubsEnMots365(clubs.length)} : ${borneeDe365(textes)}`, clubs, { empreinte: null });
    }
  }
  // Cas 3 et 4 : un écart de matchs joués, du même côté pour tous les clubs à écart ; figé s'il dure depuis 24 h.
  const parLesJoues = clubs.every((x) => x.champs.includes('played'));
  const plus = parLesJoues && clubs.every((x) => x.nous.played > x.generale.played);
  const moins = parLesJoues && clubs.every((x) => x.nous.played < x.generale.played);
  if (plus || moins) {
    const signe = (d) => `${d > 0 ? '+' : ''}${d}`;
    const empreinte = [...clubs].sort((a, b) => compareTextes(a.teamId, b.teamId)).map((x) => `${x.teamId}:${signe(x.generale.played - x.nous.played)}`).join(',');
    const ecart = borneeDe365(clubs.map((x) => `${x.nom} : joués ${x.generale.played} chez 365Scores, ${x.nous.played} chez nous`));
    const fige = estObjet(ecartAvant) && ecartAvant.season === saison && ecartAvant.empreinte === empreinte
      && (ecartAvant.fige === true || Number(ms) - Date.parse(ecartAvant.depuis) >= DELAIS_CLASSEMENTS_365.ecartFigeMs);
    if (fige) return issue('fige', `écart de matchs joués figé depuis le ${dateLisible(ecartAvant.depuis)} : ${ecart}`, clubs, { empreinte, ecart });
    return issue(plus ? 3 : 4, null, clubs, { empreinte, ecart });
  }
  // Cas 5 : le reste.
  const textes = clubs.map((x) => `${x.nom} (${x.champs.map((k) => `${MOTS_DES_CHAMPS_365[k]} ${x.generale[k]} / ${x.nous[k]}`).join(', ')})`);
  return issue(5, `nos résultats diffèrent pour ${clubsEnMots365(clubs.length)} (365Scores / nous) : ${borneeDe365(textes)}`, clubs, { empreinte: null });
}

/**
 * Le compte M-2 (sommes fausses seulement) : les clubs aux vues cohérentes dont le domicile ou l'extérieur de 365Scores
 * diffère du nôtre, avec leur côté : celui où 365Scores compte plus de matchs que nous (« domicile » ou « extérieur ») ;
 * mêmes matchs joués des deux côtés : « domicile et extérieur ». Jamais un refus.
 */
function m2De365(g, cv, nous) {
  const fausses = new Set(cv.ecarts.map((x) => x.id365));
  const m2 = [];
  g.t365.rangees.forEach((r, i) => {
    const id = r.competitor.id;
    if (fausses.has(id)) return;
    const l = g.lignes[i];
    const n = nous.get(l.teamId);
    const home = sixDe365(n?.home ?? SIX_ZEROS_365);
    const away = sixDe365(n?.away ?? SIX_ZEROS_365);
    const d = vueDe(cv.dom.get(id));
    const e = vueDe(cv.ext.get(id));
    if (memesSix365(d, home) && memesSix365(e, away)) return;
    const cote = d.played > home.played ? 'domicile' : e.played > away.played ? 'extérieur' : 'domicile et extérieur';
    m2.push({ teamId: l.teamId, nom: l.teamName ?? l.teamId, cote });
  });
  return m2;
}

/** Les mots d'une écriture par la règle (f) : le texte de la ligne « pour information », sa clé, la note (additif A3). */
function motsDeLaRegleF365(a, g, cv, vueVide, league, saison) {
  const n = g.lignes.length;
  let debut;
  if (a.forme === 'sommes') {
    const textes = a.vues.map((v) => `${v.nom} : ${v.ecarts.map((x) => `${MOTS_DES_SOMMES_365[x.champ]} ${x.dom} + ${x.ext} ≠ ${x.generale}`).join(', ')}`);
    debut = `Tableaux domicile et extérieur de 365Scores incohérents pour ${clubsEnMots365(a.vues.length)} (${borneeDe365(textes)}).`;
  } else if (a.forme === 'vues-egales') debut = `Tableaux domicile et extérieur de 365Scores égaux au classement général pour les ${n} clubs.`;
  else if (a.forme === 'forme') debut = `Tableaux de 365Scores refusés (${cv.incoherente}).`;
  else debut = `Vue ${vueVide === 'exterieur' ? 'extérieur' : 'domicile'} de 365Scores vide alors que la générale est remplie.`;
  const ecrite = `Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats (mêmes six nombres pour les ${n} clubs).`;
  const m2 = a.m2 === null ? 'Vues non comparées : tableaux refusés.'
    : `Vues cohérentes mais différentes de nos résultats : ${a.m2.length === 0 ? 'aucun club' : `${clubsEnMots365(a.m2.length)} (${borneeDe365(a.m2.map((x) => `${x.nom}, ${x.cote}`))})`}.`;
  const liste = a.m2 === null ? 'non-comparees' : a.m2.length === 0 ? 'aucun' : a.m2.map((x) => x.teamId).sort(compareTextes).join(',');
  const note = `Générale de 365Scores écrite avec les tableaux de nos résultats (${n} clubs) ; ${a.m2 === null ? 'vues non comparées' : `vues différentes des nôtres : ${a.m2.length === 0 ? 'aucun club' : clubsEnMots365(a.m2.length)}`}.`;
  return { texte: `${debut} ${ecrite} ${m2}`, cle: `vues-du-magasin|${league}|${saison}|${liste}`, note };
}

/** Les lignes d'une table de G avec les tableaux domicile et extérieur de nos résultats (un club à 0 match : six zéros). */
function texteAvecVuesDuMagasin(g, parClub) {
  return JSON.stringify(g.lignes.map((l) => {
    const r = parClub.get(l.teamId);
    return { ...l, home: sixDe365(r ? r.home : SIX_ZEROS_365), away: sixDe365(r ? r.away : SIX_ZEROS_365) };
  }));
}
// [Lot D-6a (21/12/2026) : ajout, fin]

/** Phase finie, une table gardée : moins, completer, memes, rang-seul (deux rangs échangés) ou differente. */
function comparerPhaseFinie(gardees, neuves) {
  const parId = new Map(gardees.filter(estObjet).map((l) => [l.teamId, l]));
  for (const n of neuves) {
    const g = parId.get(n.teamId);
    if (g && n.played < g.played) return { verdict: 'moins' };
  }
  const sommeG = sommeDesJoues(gardees);
  const sommeN = sommeDesJoues(neuves);
  if (sommeN < sommeG) return { verdict: 'moins' };
  if (sommeN > sommeG) return { verdict: 'completer' };
  const differents = neuves.filter((n) => {
    const g = parId.get(n.teamId);
    return !g || CHIFFRES.some((k) => g[k] !== n[k]);
  });
  if (differents.length === 0) return { verdict: 'memes' };
  if (differents.length === 2) {
    const [a, b] = differents;
    const ga = parId.get(a.teamId);
    const gb = parId.get(b.teamId);
    const horsRang = CHIFFRES.filter((k) => k !== 'rank');
    if (ga && gb && horsRang.every((k) => ga[k] === a[k] && gb[k] === b[k]) && ga.rank === b.rank && gb.rank === a.rank) return { verdict: 'rang-seul', clubs: differents };
  }
  return { verdict: 'differente', clubs: differents };
}

/** Le plan au changement de saison, sous (L, S + 1) (v2 § 3.7, A3). Les tables de S ne sont jamais touchées. */
function planSaisonNeuve(ctx, cg, phaseFinie, saison, sMagasin) {
  const s = cg.s;
  const valides = marquesValides(ctx.league, ctx.tables, ctx.marques);
  const tablesS = ordreDesLecteurs(ctx.tables.filter((t) => t.season === sMagasin));
  const marquesS = tablesS.map((t) => valides.get(cleTable(t.season, t.tableName))).filter(Boolean);
  // Le seasonNum doit différer de celui de la marque (T9d).
  if (marquesS.some((m) => m.competition_365 === s.competitionId && m.season_365 === s.seasonNum)) {
    return refuser(ctx, 'saison-inattendue', `Les dates disent ${saison}, mais le seasonNum ${s.seasonNum} est celui de la saison ${sMagasin} au magasin.`, phaseFinie);
  }
  // Pas de table « tout à zéro » avant le premier match (T9c).
  if (cg.gardees.reduce((t, r) => t + r.gamePlayed, 0) === 0) {
    noter(ctx, 'saison-a-zero', `Saison ${saison} vue chez 365Scores, aucun match joué : rien d'écrit.`);
    return resultat(ctx, 'identique', { phaseFinie, lue: true });
  }
  // Les clubs neufs (A3) : absents de toutes les tables de (L, S).
  const clubsDe = (tables) => {
    const ids = new Set();
    for (const t of tables) for (const l of lireLignes(t) ?? []) if (estObjet(l)) ids.add(l.teamId);
    return ids;
  };
  const clubsS = clubsDe(tablesS);
  const neufs = [];
  for (const r of cg.gardees) {
    const c = cg.clubs.get(r.competitor.id);
    if (!clubsS.has(c.teamId) && !neufs.some((x) => x.club === c)) neufs.push({ club: c, id: r.competitor.id });
  }
  const nommer = (liste) => liste.map((x) => `${x.club.nomFotmob ?? x.club.teamId} (${x.id})`).join(', ');
  if (!isCup(ctx.league)) {
    const tablesAvant = ctx.tables.filter((t) => t.season === sMagasin - 1);
    let seuil;
    if (tablesAvant.length > 0) {
      const avant = clubsDe(tablesAvant);
      seuil = [...clubsS].filter((x) => !avant.has(x)).length + 2;
    } else {
      seuil = Math.max(4, Math.ceil(new Set(s.rows.map((r) => r?.competitor?.id)).size / 3));
    }
    if (neufs.length > seuil) return refuser(ctx, 'club-hors-ligue', `${neufs.length} clubs neufs pour un seuil de ${seuil} : ${nommer(neufs)}.`, phaseFinie);
  }
  // Les noms (R1-7) : celui de la table de S dont la marque a le même nom 365Scores, sinon celui de 365Scores.
  const t365 = tables365De(cg);
  const G = t365.map((T) => {
    const source = tablesS.find((t) => valides.get(cleTable(t.season, t.tableName))?.nom_365 === T.nom);
    return { t365: T, table: null, nom: source ? source.tableName : T.nom, repris: Boolean(source), change: true };
  });
  const noms = new Set();
  for (const g of G) {
    if (noms.has(g.nom)) return refuser(ctx, 'nom-deja-pris', `Deux tables de la saison ${saison} auraient le nom « ${g.nom} ».`, phaseFinie);
    noms.add(g.nom);
  }
  const nonRepris = G.filter((g) => !g.repris);
  if (nonRepris.length > 0) {
    ligner(ctx, 'saison-neuve-noms', `Saison ${saison} : table(s) nommée(s) comme chez 365Scores (${nonRepris.map((g) => `« ${g.nom} »`).join(', ')}), aucune marque de ${sMagasin} n'a ce nom.`,
      `saison-neuve-noms|${ctx.league}|${saison}`);
  }
  traduireG(ctx, cg, G, saison, []);
  // Les vues, puis toutes les tables, neuves, à la suite (ord 0, 1, …).
  if (!estObjet(ctx.reponses.domicile) || !estObjet(ctx.reponses.exterieur)) return resultat(ctx, 'vues-requises', { phaseFinie, lue: false });
  const cv = controlerVues(cg, ctx.reponses, ctx);
  if (cv.enCours) return resultat(ctx, 'en-cours', { phaseFinie, lue: false });
  // [Lot D-6a (21/12/2026) : ajout] Sous l'interrupteur, le refus dit que nos résultats ne sont pas comparés (P1) ; la
  // vue vide est ignorée ici (sans vues : « vues-requises » plus haut).
  if (cv.incoherente) return refuser(ctx, 'vues-incoherentes', ctx.arbitrage ? `${cv.incoherente} ; pas comparé à nos résultats : saison neuve` : cv.incoherente, phaseFinie);
  const plan = { league: ctx.league, season: saison, ecritures: [], ordres: [], verifiees: [] };
  G.forEach((g, i) => plan.ecritures.push({ tableName: g.nom, rowsTexte: texteAvecVues(g, cv), nouvelle: true, avant: null, ord: i, marque: marque365(g, phaseFinie) }));
  noter(ctx, 'table-neuve', `Saison ${saison} : ${G.map((g) => `« ${g.nom} »`).join(', ')} ; ${neufs.length} club(s) neuf(s)${neufs.length ? ` : ${nommer(neufs)}` : ''}.`);
  return resultat(ctx, 'ecrite', { phaseFinie, plan, lue: true });
}
