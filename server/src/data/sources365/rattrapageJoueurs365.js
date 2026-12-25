/**
 * rattrapageJoueurs365.js — lot E2b-4 (23/12/2026 ; consigne e2b/consignes/C-4-E2b-4.md, R91, et son amendement A) : les
 * chiffres et les fonctions pures du rattrapage des joueurs de 365Scores (phase 6 de l'étape `joueurs365`, etapes365.js).
 * Pur : un seul import (le module des joueurs de 365Scores) ; ni base, ni réseau, ni fichier, ni horloge (`t0` est donné
 * par l'appelant) ; aucune constante de C-1 R44 recopiée : ces chiffres-ci sont ceux que C-4 laisse au rattrapage.
 * L'âge de 48 h n'est pas ici : AGE_MIN_STATS_365_MS (etapes365.js) est passé à la fonction qui en a besoin.
 */
import { REVISION_JOUEURS_365, classerRangee365 } from './joueurs365.js';

/** R98 : les contre-lectures d'un jour UTC. */
export const CONTRE_LECTURES_PAR_JOUR_JOUEURS_365 = 5;
/** R94 : les feuilles d'une passe de reprise après un arrêt du jour (phases 5 et 6 ensemble). */
export const FEUILLES_REPRISE_JOUEURS_365 = 5;
/** R101 : les passes de suite d'une dette immobile avant la raison `dette`. */
export const PASSES_DETTE_IMMOBILE_JOUEURS_365 = 2;
/** R101 : les jours UTC du rythme de la dette (`parJourDette`). */
export const JOURS_RYTHME_DETTE_365 = 7;
/** R98 : la garde de la mémoire des contre-lectures, en jours. */
export const GARDE_CONTRE_LECTURE_365_JOURS = 14;
/** R99 : la garde d'une ligne `contre-lecture` de l'alerte, en jours. */
export const GARDE_ALERTE_CONTRE_LECTURE_365_JOURS = 7;
/** R98 : les entrées de la mémoire des contre-lectures (les plus vieilles ôtées). */
export const MEMOIRE_CONTRE_LECTURE_365 = 100;
/** R105 : les matchs nommés aux détails du rattrapage. */
export const NOMMES_MAX_RATTRAPAGE_365 = 20;
/** R100 : le libellé du marché « buteur », recopié de saisiesCotes.js:81 (jamais importé : ce fichier importe le moteur). */
export const MARCHE_BUTEUR_365 = 'Buteur (à tout moment)';
/** R98 : les écarts d'une contre-lecture, dans cet ordre (`fin` et `score` : un refus de la relecture, seuls). */
export const ECARTS_CONTRE_LECTURE_365 = Object.freeze(['starter', 'subbed_in', 'minutes', 'goals', 'assists', 'own_goals', 'deroule', 'etat', 'motif', 'fin', 'score']);
/** R99 : les écarts qui mettent à revoir les paris d'un match lié. */
export const ECARTS_A_REVOIR_365 = Object.freeze(['goals', 'assists', 'own_goals', 'deroule', 'fin', 'score', 'etat']);

const JOUR_MS = 86_400_000;
const objet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const jourUtc = (ms) => new Date(Number(ms)).toISOString().slice(0, 10);

/**
 * R92, R100 : l'ordre d'une file, tri stable : les liées à un pari « buteur » en tête, puis les autres liées, puis les
 * autres ; les rangées en panne à la passe d'avant (R75) en fin de file, dans le même ordre. `lien(x)` : null (aucun
 * lien) ou { buteur } ; `enPanne(x)` : vrai pour une rangée de l'enPanne d'avant. La liste rendue est neuve.
 */
export function ordreDUneFile365(liste, { lien = () => null, enPanne = () => false } = {}) {
  const rang = (x) => {
    const l = lien(x);
    return (enPanne(x) === true ? 3 : 0) + (l ? (l.buteur === true ? 0 : 1) : 2);
  };
  return (Array.isArray(liste) ? liste : []).map((x, i) => ({ x, i, k: rang(x) })).sort((a, b) => a.k - b.k || a.i - b.i).map((y) => y.x);
}

/** R93 : le seuil des feuilles sur le reste du budget de la passe, ⌊restant / coût⌋ ; un reste illisible : null (aucun seuil). */
export function seuilDuBudget365(restant, cout) {
  if (typeof restant !== 'number' || !Number.isFinite(restant) || !(Number(cout) > 0)) return null;
  return Math.max(0, Math.floor(restant / Number(cout)));
}

/**
 * R94 : la reprise après un arrêt du jour : le `jusqua` de l'arrêt d'avant, fini à `t0`, dont la reprise reste à faire ;
 * sans arrêt d'avant, celle qu'une passe sans requête a gardée (`rattrapage.repriseEnAttente`) ; faite (`repriseApres`
 * égal) ou aucune : null.
 */
export function repriseApresArret365({ arretDuJour = null, rattrapage = null, t0 } = {}) {
  let jusqua = null;
  if (objet(arretDuJour)) {
    const fin = typeof arretDuJour.jusqua === 'string' ? Date.parse(arretDuJour.jusqua) : NaN;
    if (Number.isFinite(fin) && fin <= Number(t0)) jusqua = arretDuJour.jusqua;
  } else if (objet(rattrapage) && typeof rattrapage.repriseEnAttente === 'string') jusqua = rattrapage.repriseEnAttente;
  if (jusqua === null) return null;
  return objet(rattrapage) && rattrapage.repriseApres === jusqua ? null : jusqua;
}

/**
 * R98 : les candidates de la contre-lecture, dans leur ordre : rangées `courant` (classerRangee365), à extrait, marque
 * `ecrit` de la révision du jour lue (`lue_le`, sinon `le`) au moins `ageMinMs` avant `t0`, absentes d'`exclues`
 * (source_ref de la mémoire, match_key déjà faits) ; liées à un pari « buteur », puis autres liées, puis les autres ; la
 * plus récente d'abord (`comparer` : l'ordre de R72). `marqueDe(r)` : la marque lue, ou null.
 */
export function candidatesContreLecture365(rangees, { t0, ageMinMs, miseEnService, marqueDe = () => null, exclues = new Set(), lien = () => null, comparer = null } = {}) {
  const t = Number(t0);
  const prises = [];
  for (const r of Array.isArray(rangees) ? rangees : []) {
    if (!objet(r) || r.aExtrait !== true || exclues.has(r.source_ref) || exclues.has(r.matchKey)) continue;
    if (classerRangee365(r.date, { miseEnService, maintenantMs: t }) !== 'courant') continue;
    const m = marqueDe(r);
    if (!objet(m) || m.etat !== 'ecrit' || Number(m.revision) !== REVISION_JOUEURS_365) continue;
    const lue = Date.parse(typeof m.lue_le === 'string' ? m.lue_le : m.le);
    if (!Number.isFinite(lue) || t - lue < Number(ageMinMs)) continue;
    prises.push(r);
  }
  if (typeof comparer === 'function') prises.sort(comparer);
  return ordreDUneFile365(prises, { lien });
}

/** R98 : les lignes d'un plan, par camp et par membre (`side|membre_id`). */
const parMembre = (plan) => new Map((Array.isArray(plan?.lignesFeuille) ? plan.lignesFeuille : []).filter(objet).map((l) => [`${l.side}|${l.membre_id}`, l]));
const CHAMPS = Object.freeze([
  ['starter', (l) => l.statut === 'titulaire'],
  ['subbed_in', (l) => l.entre_a !== null && l.entre_a !== undefined],
  ['minutes', (l) => l.minutes ?? null],
  ['goals', (l) => l.buts ?? null],
  ['assists', (l) => l.passes_dec ?? null],
  ['own_goals', (l) => l.csc ?? null]
]);

/**
 * R98 : les écarts de deux traductions d'une feuille sous le même contexte (`ancien` : l'extrait rangé ; `neuf` : la
 * feuille relue), dans l'ordre d'ECARTS_CONTRE_LECTURE_365. Par camp et par membre : starter, subbed_in, minutes, goals,
 * assists, own_goals ; puis deroule (sha1), etat, motif. Un refus `fin-differente` ou `score-different` de la relecture
 * donne `fin` ou `score`, seul ; rien quand le contrôle de la rangée est `corrige` (correction 29).
 */
export function ecartsContreLecture365(ancien, neuf, { controle = null } = {}) {
  if (objet(neuf) && neuf.etat === 'refus' && (neuf.motif === 'fin-differente' || neuf.motif === 'score-different')) {
    return controle === 'corrige' ? [] : [neuf.motif === 'fin-differente' ? 'fin' : 'score'];
  }
  const vus = new Set();
  const a = parMembre(ancien);
  const b = parMembre(neuf);
  for (const cle of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(cle);
    const y = b.get(cle);
    for (const [nom, lire] of CHAMPS) if ((x ? lire(x) : null) !== (y ? lire(y) : null)) vus.add(nom);
  }
  if ((ancien?.deroule?.sha1 ?? null) !== (neuf?.deroule?.sha1 ?? null)) vus.add('deroule');
  if ((ancien?.etat ?? null) !== (neuf?.etat ?? null)) vus.add('etat');
  if ((ancien?.motif ?? null) !== (neuf?.motif ?? null)) vus.add('motif');
  return ECARTS_CONTRE_LECTURE_365.filter((e) => vus.has(e));
}

/**
 * R101 : le rythme et la fin prévue de la dette à `t0`. `reste` : les rangées que R96 prendrait encore ; `parJourDette` :
 * { jour UTC: lus }, gardé sur les JOURS_RYTHME_DETTE_365 derniers jours (celui de t0 compris), un jour noté seulement
 * s'il a lu (`lusAujourdhui` : ce que la passe ajoute au jour de t0) ; `finPrevue` : le jour UTC de t0 plus
 * ⌈reste / rythme⌉ jours (rythme : la moyenne des jours notés ; aucun : null).
 */
export function etatDeLaDette365({ t0, reste = 0, parJourDette = null, lusAujourdhui = 0 } = {}) {
  const t = Number(t0);
  const aujourdhui = jourUtc(t);
  const premier = jourUtc(t - (JOURS_RYTHME_DETTE_365 - 1) * JOUR_MS);
  const jours = {};
  for (const [jour, n] of Object.entries(objet(parJourDette) ? parJourDette : {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(jour) && jour >= premier && jour <= aujourdhui && Number.isInteger(n) && n > 0) jours[jour] = n;
  }
  if (Number.isInteger(lusAujourdhui) && lusAujourdhui > 0) jours[aujourdhui] = (jours[aujourdhui] ?? 0) + lusAujourdhui;
  const notes = Object.values(jours);
  const rythme = notes.length ? notes.reduce((s, n) => s + n, 0) / notes.length : null;
  const finPrevue = rythme ? jourUtc(Date.parse(`${aujourdhui}T00:00:00.000Z`) + Math.ceil(Math.max(0, Number(reste) || 0) / rythme) * JOUR_MS) : null;
  return { parJourDette: jours, lusAujourdhui: jours[aujourdhui] ?? 0, rythme, finPrevue };
}

/** R100 : un pari « buteur » (un résumé de pari à la forme de liensParis365.js:128-131). */
export function estPariButeur365(resume) {
  return resume?.marche === MARCHE_BUTEUR_365;
}
