/**
 * lectureEspn.js — LA LECTURE DES TABLEAUX ESPN POUR LA PORTE (lot C-3 du branchement 365Scores, conception C-E1 § 4.3,
 * annexes G.3 et G.5 ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * Une lecture par passe : creerLectureEspn({ passe }) → { evenements, evenementsEnMemoire, pourLaPorte, bilan }.
 *
 *  - LE TABLEAU DU JOUR : fetchAllScoreboard(jourNY) d'espnOdds.js, UNE fois par jour de New York et par passe (mémo :
 *    une lecture ratée n'est pas redemandée dans la même passe).
 *  - LE REFUS À 1 000 : une réponse de 1 000 événements ou plus est refusée (elle est peut-être coupée), et rien n'en est
 *    gardé. On lit alors fetchScoreboard(slug, jourNY) pour les SEULES compétitions demandées (mémo par jour et par slug ;
 *    de juin à août, les tours préliminaires européens sous `qualif.slug` en plus).
 *  - LA LISTE PEUT-ÊTRE COUPÉE : l'adresse de fetchScoreboard n'a pas de `limit`. La liste d'une compétition pour un jour,
 *    à 100 événements ou plus, est « peut-être coupée » (`peutEtreCoupee`, comptée dans le bilan) : ses événements sont
 *    gardés, mais un match absent n'y est jamais « absent » pour la porte, seulement « non lu » (décision de
 *    l'orchestrateur du 03/12, question 3 du lot C-3 ; espnOdds.js n'est pas touché).
 *  - L'HÔTE PARTAGÉ : toutes les requêtes passent par sources365/hoteEspn.js (par les deux fonctions d'espnOdds.js) : sa
 *    file d'une seconde, sa fermeture de 180 min reprise au démarrage et son compteur, PARTAGÉS avec les cotes d'ESPN. Un
 *    refus reçu ici ferme ESPN pour les cotes, et l'inverse. Les lectures sont comptées sous les sortes « tableau-jour »
 *    et « tableau-ligue ».
 *  - LE BUDGET (G.3) vit ici, puisque l'hôte ne fait que compter : 20 requêtes par passe (redemandes comprises), 80 par
 *    jour UTC. Le compte du jour est celui de l'hôte (sorties « tableau-jour » et « tableau-ligue » du jour UTC, reprises
 *    de sante-espn.json au démarrage) : les requêtes de cotes n'y entrent pas. Sans budget, rien n'est demandé, et la
 *    lecture est « budget » : la porte ne la compte JAMAIS comme une passe sans confirmation (H.5).
 *  - AUCUN FICHIER : sante-espn.json est écrit par l'hôte seul (son chemin est un paramètre de l'hôte, null aux essais).
 *  - `rouvrir()` lève une fermeture de l'hôte : l'étape C-5 l'appelle au début de chaque passe. Ce module ne l'appelle
 *    jamais lui-même.
 *
 * Les états d'une lecture, pour une compétition et un jour de New York (ETATS_LECTURE_ESPN) :
 *   'lu' (ESPN a répondu ; la rencontre peut être absente), 'erreur' (réponse en échec, illisible, réseau, refus),
 *   'ferme' (hôte fermé : aucune requête), 'budget' (pas lu faute de budget), 'non-lu' (pas en mémoire, sans requête
 *   permise), 'sans-controle' (compétition sans contrôle ESPN : rien à lire).
 *
 * Les événements sont lus par lireEvenementEspn, un analyseur propre recopié d'espnOdds.js (jamais par __testing).
 * -----------------------------------------------------------------------
 */

import { fetchAllScoreboard, fetchScoreboard, jourEspn } from '../providers/espnOdds.js';
import { hotePartageEspn } from './hoteEspn.js';
import { competitionDuMagasin, competitionDeLigueEspn } from './competitions365.js';

/** Le jour ESPN (New York) d'un instant, celui d'espnOdds.js : la clé des tableaux. */
export { jourEspn };

export const BUDGET_ESPN_PAR_PASSE = 20;
export const BUDGET_ESPN_PAR_JOUR = 80;
/** À ce nombre d'événements ou plus, le tableau du jour est refusé (`limit=1000` : il est peut-être coupé). */
export const EVENEMENTS_MAX_TABLEAU_ESPN = 1000;
/** À ce nombre d'événements ou plus, la liste d'UNE compétition pour un jour est « peut-être coupée » (pas de `limit`). */
export const EVENEMENTS_MAX_LISTE_COMPETITION = 100;
export const TYPE_TABLEAU_JOUR = 'tableau-jour';
export const TYPE_TABLEAU_LIGUE = 'tableau-ligue';

export const ETATS_LECTURE_ESPN = Object.freeze({
  lu: 'ESPN a répondu : ses événements sont là (la rencontre peut être absente)',
  erreur: 'ESPN en erreur ou refus (réponse en échec, illisible, réseau coupé)',
  ferme: 'hôte ESPN fermé (refus 401, 403 ou 429, ou pannes de suite) : aucune requête',
  budget: 'pas lu faute de budget (20 par passe, 80 par jour UTC) : ne compte pas',
  'non-lu': 'pas en mémoire, et aucune requête permise (recomparaison)',
  'sans-controle': 'compétition sans contrôle ESPN : rien à lire'
});

const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const JOUR_MS = 86_400_000;
const decaler = (jour, n) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// L'analyseur, recopié d'espnOdds.js (lireEvenement, l. 652-672 au sha1 21813d34) : mêmes champs, mêmes règles. Ni
// `slug`, ni `cotes`, ni `etat` ; en plus, la séance de tirs au but (`tab`, shootoutScore), lue pour l'affichage et
// JAMAIS comparée (conception § 4.4).
// ---------------------------------------------------------------------------

const entier = (v) => {
  const brut = v && typeof v === 'object' ? (v.value ?? v.displayValue) : v;
  if (brut === null || brut === undefined || String(brut).trim() === '') return null;
  const n = Number(brut);
  return Number.isInteger(n) && n >= 0 ? n : null;
};
const nomEquipe = (team) => String(team?.displayName ?? team?.name ?? team?.shortDisplayName ?? '').trim();
const isoOuNull = (x) => {
  if (!x) return null;
  const t = Date.parse(x);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

/**
 * Une rencontre d'un tableau ESPN, en forme compacte ; null si elle n'a pas ses deux équipes.
 * { id, ligueId (uid « ~l: »), kickoff, statut (type.name), termine (type.completed === true),
 *   dom: { id, nom, score, tab }, ext: { id, nom, score, tab } }
 */
export function lireEvenementEspn(e) {
  const c = e?.competitions?.[0];
  const dom = c?.competitors?.find((x) => x?.homeAway === 'home');
  const ext = c?.competitors?.find((x) => x?.homeAway === 'away');
  if (!e?.id || !dom?.team || !ext?.team) return null;
  const type = c?.status?.type ?? e?.status?.type ?? {};
  return {
    id: String(e.id),
    ligueId: String(e.uid ?? '').match(/~l:(\d+)/)?.[1] ?? null,
    kickoff: isoOuNull(e.date ?? c?.date),
    statut: type.name ?? null,
    termine: type.completed === true,
    dom: { id: String(dom.team.id ?? dom.id ?? ''), nom: nomEquipe(dom.team), score: entier(dom.score), tab: entier(dom.shootoutScore) },
    ext: { id: String(ext.team.id ?? ext.id ?? ''), nom: nomEquipe(ext.team), score: entier(ext.score), tab: entier(ext.shootoutScore) }
  };
}

/**
 * Les slugs du repli d'une compétition pour un jour : de juin à août, les tours préliminaires européens vivent sous
 * `qualif.slug` (règle recopiée de slugsDuJour, espnOdds.js:633-637).
 */
export function slugsDuRepli(competition, jourNY) {
  const mois = Number(String(jourNY).slice(5, 7));
  if (competition?.qualif?.slug && mois >= 6 && mois <= 8) return [competition.qualif.slug, competition.slugEspn];
  return [competition.slugEspn];
}

function verifierJour(jourNY) {
  if (typeof jourNY !== 'string' || !DATE_ISO.test(jourNY) || !Number.isFinite(Date.parse(`${jourNY}T00:00:00Z`))) {
    throw new TypeError(`lectureEspn : jour de New York mal formé (${String(jourNY)})`);
  }
}

function competitionControlee(league) {
  const c = competitionDuMagasin(league);
  if (!c) throw new TypeError(`lectureEspn : compétition inconnue (${String(league)})`);
  return c;
}

const copieDe = (x) => JSON.parse(JSON.stringify(x));

/**
 * Rouvre l'hôte ESPN partagé (début d'une passe) : une fermeture sur refus de moins de 180 min n'est pas levée (règle de
 * l'hôte). Rend la fermeture levée, ou null. C'est l'étape C-5 qui l'appelle ; ce module ne l'appelle jamais lui-même.
 */
export function rouvrir() {
  return hotePartageEspn().rouvrir();
}

/**
 * Une lecture ESPN pour UNE passe. Options : `passe` (l'identifiant de la passe, pour le bilan), `budgetParPasse` (20),
 * `budgetParJour` (80). Rien n'est lu à la création.
 */
export function creerLectureEspn({ passe = null, budgetParPasse = BUDGET_ESPN_PAR_PASSE, budgetParJour = BUDGET_ESPN_PAR_JOUR } = {}) {
  const jours = new Map();
  const ligues = new Map();
  const journal = [];
  let requetes = 0;
  let file = Promise.resolve();

  /** Les lectures de CE module passent une à une : le budget est jugé sur un compte à jour. */
  function enFile(tache) {
    const tour = file.then(tache);
    file = tour.then(
      () => undefined,
      () => undefined
    );
    return tour;
  }

  function requetesDuJour(etat) {
    const t = etat?.parTypeDuJour ?? {};
    return (Number(t[TYPE_TABLEAU_JOUR]) || 0) + (Number(t[TYPE_TABLEAU_LIGUE]) || 0);
  }

  /** UNE lecture (le tableau du jour, ou celui d'une compétition) : jamais d'exception. */
  async function lireUne(jourNY, slug) {
    const type = slug ? TYPE_TABLEAU_LIGUE : TYPE_TABLEAU_JOUR;
    const ligne = { jourNY, slug: slug ?? null, type, etat: null, nombre: null, requetes: 0, httpStatus: null, erreur: null, releveLe: null, peutEtreCoupee: false };
    const fin = (extra) => {
      Object.assign(ligne, extra);
      journal.push({ ...ligne });
      return { ...ligne, evenements: extra.evenements ?? [] };
    };
    const avant = hotePartageEspn().etat();
    if (avant.ferme) return fin({ etat: 'ferme', erreur: `hôte ESPN fermé depuis le ${avant.ferme.le} : aucune requête` });
    const restePasse = budgetParPasse - requetes;
    const resteJour = budgetParJour - requetesDuJour(avant);
    const permis = Math.min(restePasse, resteJour);
    if (permis <= 0) {
      return fin({ etat: 'budget', erreur: restePasse <= 0 ? `budget de la passe atteint (${budgetParPasse} requêtes)` : `budget du jour UTC atteint (${budgetParJour} requêtes)` });
    }
    const client = { requests: 0, budget: permis };
    const lu = slug ? await fetchScoreboard(slug, jourNY, { client, type }) : await fetchAllScoreboard(jourNY, { client, type });
    requetes += client.requests;
    const base = { requetes: client.requests, httpStatus: lu.httpStatus ?? null, releveLe: lu.releveAt ?? null };
    if (lu.error) {
      const ferme = client.requests === 0 && hotePartageEspn().etat().ferme;
      return fin({ ...base, etat: ferme ? 'ferme' : 'erreur', erreur: String(lu.error).slice(0, 200) });
    }
    // 400 ou 404 : ESPN ne connaît pas ce slug ou ce jour. C'est une réponse : aucune rencontre.
    if (lu.data === null) return fin({ ...base, etat: 'lu', nombre: 0, evenements: [] });
    const bruts = lu.data?.events;
    if (!Array.isArray(bruts)) return fin({ ...base, etat: 'erreur', erreur: 'réponse sans tableau « events »' });
    if (!slug && bruts.length >= EVENEMENTS_MAX_TABLEAU_ESPN) {
      return fin({ ...base, etat: 'refuse-mille', nombre: bruts.length, erreur: `${bruts.length} événements : réponse refusée (peut-être coupée), repli par compétition` });
    }
    // La liste d'UNE compétition n'a pas de `limit` : à 100 événements ou plus, elle est peut-être coupée.
    const peutEtreCoupee = Boolean(slug) && bruts.length >= EVENEMENTS_MAX_LISTE_COMPETITION; // [LISTE COUPEE]
    return fin({ ...base, etat: 'lu', nombre: bruts.length, peutEtreCoupee, evenements: bruts.map(lireEvenementEspn).filter(Boolean) });
  }

  const lireJour = (jourNY) => {
    if (!jours.has(jourNY)) jours.set(jourNY, enFile(() => lireUne(jourNY, null)));
    return jours.get(jourNY);
  };
  const lireLigue = (jourNY, slug) => {
    const cle = `${jourNY}|${slug}`;
    if (!ligues.has(cle)) ligues.set(cle, enFile(() => lireUne(jourNY, slug)));
    return ligues.get(cle);
  };

  const pourLaCompetition = (league) => (ev) => competitionDeLigueEspn(ev?.ligueId)?.league === league;
  const rendu = (league, jourNY, mode, etat, evenements, lectures, peutEtreCoupee = false) => ({
    league,
    jourNY,
    mode,
    etat,
    peutEtreCoupee,
    evenements: copieDe(evenements),
    lectures: lectures.map(({ evenements: _e, ...l }) => ({ ...l }))
  });

  /** Ce qu'on rend d'un repli : les événements des slugs lus ; l'état le plus grave (erreur > budget > lu). */
  function duRepli(league, jourNY, lus, jour) {
    const evenements = lus.filter((l) => l.etat === 'lu').flatMap((l) => l.evenements.filter(pourLaCompetition(league)));
    const etats = lus.map((l) => l.etat);
    const etat = etats.find((x) => x === 'erreur' || x === 'ferme') ?? etats.find((x) => x === 'budget' || x === 'non-lu') ?? 'lu';
    const peutEtreCoupee = lus.some((l) => l.etat === 'lu' && l.peutEtreCoupee === true);
    return rendu(league, jourNY, 'ligue', etat, evenements, [jour, ...lus], peutEtreCoupee);
  }

  /**
   * Les événements d'une compétition un jour de New York, en lisant ce qu'il faut (dans le budget) : le tableau du jour,
   * ou le repli par compétition si celui-ci est refusé. Rend { league, jourNY, mode ('tous' | 'ligue' | null), etat,
   * evenements, lectures }. Ne rejette que sur une demande mal formée (TypeError).
   */
  async function evenements(league, jourNY) {
    const c = competitionControlee(league);
    verifierJour(jourNY);
    if (!c.controleEspn) return rendu(league, jourNY, null, 'sans-controle', [], []);
    const jour = await lireJour(jourNY);
    if (jour.etat !== 'refuse-mille') return rendu(league, jourNY, 'tous', jour.etat, jour.etat === 'lu' ? jour.evenements.filter(pourLaCompetition(league)) : [], [jour]);
    const lus = [];
    for (const slug of slugsDuRepli(c, jourNY)) lus.push(await lireLigue(jourNY, slug));
    return duRepli(league, jourNY, lus, jour);
  }

  /** Les mêmes événements, SANS aucune requête : seulement ce que la passe a déjà lu ; sinon l'état « non-lu ». */
  async function evenementsEnMemoire(league, jourNY) {
    const c = competitionControlee(league);
    verifierJour(jourNY);
    if (!c.controleEspn) return rendu(league, jourNY, null, 'sans-controle', [], []);
    if (!jours.has(jourNY)) return rendu(league, jourNY, null, 'non-lu', [], []);
    const jour = await jours.get(jourNY);
    if (jour.etat !== 'refuse-mille') return rendu(league, jourNY, 'tous', jour.etat, jour.etat === 'lu' ? jour.evenements.filter(pourLaCompetition(league)) : [], [jour]);
    const lus = [];
    for (const slug of slugsDuRepli(c, jourNY)) {
      const cle = `${jourNY}|${slug}`;
      lus.push(ligues.has(cle) ? await ligues.get(cle) : { jourNY, slug, etat: 'non-lu', evenements: [] });
    }
    return duRepli(league, jourNY, lus, jour);
  }

  /**
   * L'entrée `espn` de la porte pour un match : { jourNY, etat, evenements, voisins }. Le jour de New York vient du coup
   * d'envoi. `sansRequete` : la recomparaison de chaque passe (rien n'est demandé). `voisins` : les tableaux J−1 et J+1,
   * SEULEMENT s'ils sont déjà en mémoire (recomparaison d'un « non contrôlé », conception § 4.4).
   */
  async function pourLaPorte({ league, kickoff }, { sansRequete = false, voisins = false } = {}) {
    const jourNY = jourEspn(kickoff);
    if (!jourNY) throw new TypeError(`lectureEspn : coup d'envoi illisible (${String(kickoff)})`);
    const principal = sansRequete ? await evenementsEnMemoire(league, jourNY) : await evenements(league, jourNY);
    const autour = [];
    if (voisins && principal.etat !== 'sans-controle') {
      for (const n of [-1, 1]) {
        const v = await evenementsEnMemoire(league, decaler(jourNY, n));
        if (v.etat === 'lu') autour.push({ jourNY: v.jourNY, etat: v.etat, peutEtreCoupee: v.peutEtreCoupee, evenements: v.evenements });
      }
    }
    return { league, jourNY, etat: principal.etat, mode: principal.mode, peutEtreCoupee: principal.peutEtreCoupee, evenements: principal.evenements, voisins: autour };
  }

  /** Le bilan de la passe : requêtes faites, budget, une ligne par lecture (sans les événements). */
  function bilan() {
    const etat = hotePartageEspn().etat();
    return {
      passe,
      requetes,
      budget: { parPasse: budgetParPasse, parJour: budgetParJour, restePasse: Math.max(0, budgetParPasse - requetes), requetesDuJour: requetesDuJour(etat) },
      listesPeutEtreCoupees: journal.filter((l) => l.peutEtreCoupee === true).length,
      lectures: journal.map((l) => ({ ...l }))
    };
  }

  return { evenements, evenementsEnMemoire, pourLaPorte, bilan };
}
