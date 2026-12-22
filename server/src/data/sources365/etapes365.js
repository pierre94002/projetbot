/**
 * etapes365.js — LES DEUX ÉTAPES 365Scores DE LA PASSE (lot C-5 du branchement sur 365Scores, décisions 75, 76 et 78 ;
 * conception C-E1 § 1, § 3.6, § 4.4, § 7, § 10 ; annexes B.3, B.4, D.4, D.5, D.7, E.2, E.4, G.3, H.1, H.2, H.5 ;
 * écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * `ETAPES_365` = [calendrier365, resultats365], au contrat des étapes d'ETAPES (matchStatsAutoRefresh.js) : { key,
 * label, due, pourquoiPasDue, run(ctx) → { status, summary, details, resumeFrom?, changed?, alert? } }. Chacune est
 * due quand l'interrupteur est fermé (`!fotmobOuvert()`). Elles partagent UN état de passe, `ctx.passe365`, créé par la
 * première qui tourne : rouvrir() du client 365Scores puis de l'hôte ESPN (une fois par passe, rien avant), le client
 * partagé de la passe (sous les plafonds de la passe), le mémo des journées `ctx.jours365`, la lecture ESPN de la passe,
 * la connexion, les lecteurs du magasin, les liens vers les paris, resultats-365.json ouvert.
 *
 * L'ORDRE RÉEL DES APPELS DANS UNE PASSE (ordre de dépense de H.5) :
 *  calendrier365 : bascule-365.json (une fois) ; les journées proches (le trou à la première passe, puis J−1 à J+3)
 *    → leurs entrées « scheduled » / « postponed » écrites au calendrier ; l'alerte `source365` ;
 *  resultats365 : le compte de nuit ; les corrections de Pierre ; les candidats (groupe fini des journées lues, puis
 *    resultats-365.json, puis nos rangées à écritures manquantes) ; identités, journées voisines (C6), déjà connu AVANT
 *    toute feuille ; les « en attente » et la recomparaison des « non contrôlés » (ESPN seul) et les reprises sans
 *    feuille ; les feuilles des matchs à pari ou à pronostic gelé, puis les autres du plus ancien au plus récent ; le
 *    résultat FotMob du trou (H.1 b, c, d) ; la porte ESPN ; les trois écritures (R8 : magasin, résultats, calendrier
 *    « finished ») ; puis le lointain (J+4 à J+45) et la complétude avec ce qui reste, et leur écriture au calendrier ;
 *    l'alerte `controle365`.
 *
 * Tout chemin de fichier et l'horloge viennent des dépendances (`creerEtapes365(deps)`) : les essais ne touchent jamais
 * server/data/runtime/. Ce module n'écrit lui-même que bascule-365.json ; le reste passe par les modules des lots
 * d'avant (calendrier365, resultatsRetenus, l'écrivain de matchStatsDb.js) et par merge-daily-results.mjs.
 * -----------------------------------------------------------------------
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readJsonFile, writeJsonAtomic } from '../../utils/atomicJson.js';
import { fotmobOuvert } from './interrupteur.js';
import { clientPartage365, Erreur365 } from './client365.js';
import { rouvrir as rouvrirHoteEspn, creerLectureEspn } from './lectureEspn.js';
import { porteEspn } from './porteEspn.js';
import { finDeMatch365 } from './finsDeMatch.js';
import { meta365, cle365, sansPays365 } from './meta365.js';
import { identiteDuMatch365, c8ApresLaPorte365, lecteursDuMagasin365, jourUtc365, IDENTITE_CALENDRIER } from './identiteDuMatch365.js';
import {
  lireLesJourneesProches365, lireLesJourneesLointaines365, controleDeCompletude365, ecrireCalendrier365, lireJour365,
  memoDesJours365, matchs365DuJourDuMemo, DEBUT_365, COMPLETUDE_REQUETES_MAX
} from './calendrier365.js';
import { ouvrirResultatsRetenus, libelleMatch } from './resultatsRetenus.js';
import { rangee365 } from './rangee365.js';
import { clubDe365, LIGNES_NOMMEES_CLUBS_365 } from './clubs365.js';
import { competitionDe365 } from './competitions365.js';
import { creerLiensParis365, lecteursDesLiens365 } from './liensParis365.js';
import { REVISION_365, ESSAIS_MAX_STATS_365, COLONNES_365, traduireStatistiques365, marqueStatistiques365, aReprendre365 } from './statistiques365.js'; // lot E2a (07/12)
// Lot Q6 (13/12, révision 2 : D5, la file des relectures ; m4, les chiffres déjà écrits).
import { estRelecture365, relecturePermise365, revisionEcrite365, revisionDesAttendus365, colonnesAEcrire365 } from './statistiques365.js';
// Lot Q6-b (13/12, relecture du lot Q6 : C1, la garde du client partagé ; C2, les « vide » / « refus » qui reviennent).
import { REGLAGES_365 } from './client365.js';
import { estRevenante365 } from './statistiques365.js';
// [Lot D-2a (14/12/2026) : ajout, début] L'étape D, les classements officiels repris de 365Scores (conception D v2
// § 1 et § 6.2, additif v3) : le module pur (il ne charge rien, B25 : l'étape lui passe l'annuaire, « ce match compte »
// et le statut des matchs du mémo), le statut d'un match de liste, et countsForTable (déjà chargé par porteEspn.js).
import {
  CLASSEMENTS_365_EN_SERVICE, PLAFONDS_CLASSEMENTS_365, DELAIS_CLASSEMENTS_365, heureDeParis365, mardiRef365, finArretDuJour365,
  arretParLaSante365, suivies365, lusReconstruits365, aLire365, sauteParLeMemo365, lignesPasRelu365, alerteClassements365,
  statutClassements365, planDesClassements365, retardDe365,
  // Lot D-2d (constat X) : la cause fixe d'une ligne « pas-relu » laissée par un arrêt.
  causeDeLArret365,
  // Lot D-3b (constat i-C) : celle des compétitions laissées par l'arrêt « magasin » des deux compétitions en erreur.
  CAUSE_DEUX_ERREURS_MAGASIN_365,
  // [Lot D-6a (21/12/2026) : ajout] L'interrupteur de la règle (f) (arbitrer la générale de 365Scores par nos résultats).
  ARBITRAGE_365_EN_SERVICE
} from './classements365.js';
import { statutDe365 } from './client365.js';
// [Lot D-6a (21/12/2026) : ajout de standingsFromStore] Nos résultats d'une saison, club par club (la règle (f)).
import { countsForTable, standingsFromStore } from '../db/matchStatsRead.js';
// Lot D-2a-b (constat A) : reconnaître un verrou de la base (« database is locked », busy) ; module sans import.
import { estVerrouille } from '../db/verrouEcriture.js';
// [Lot D-2a (14/12/2026) : ajout, fin]

// ---------------------------------------------------------------------------
// Constantes (§ 10, G.3, H.5)
// ---------------------------------------------------------------------------
export const PLAFOND_PASSE_365 = 170;
/** Feuilles lues (en nombre de feuilles) : 150 par passe ordinaire, 330 à la première (le trou du 30/11) — § 7 [rel-14]. */
export const FEUILLES_PAR_PASSE_365 = 150;
export const FEUILLES_PREMIERE_PASSE_365 = 330;
/** Première passe : 450 requêtes au plus (§ 7, « 450 au plus » [rel-14]) : 330 feuilles, les journées du trou, la complétude. */
export const PLAFOND_PREMIERE_PASSE_365 = 450;
export const PLAFOND_JOUR_365 = 1200;
/** Ce qu'un appel peut coûter au pire (redemande comprise) : un appel n'est lancé que si le reste le couvre. */
// Lot D-2a (14/12/2026) : + classement (2), le pire coût d'une générale ou d'une vue de l'étape D (une redemande sur 5xx).
export const COUT_MAX_365 = Object.freeze({ jour: 4, feuille: 2, calendrier: 10, statistiques: 2, classement: 2 });
export const TYPES_C_E1_365 = Object.freeze(['jour', 'calendrier', 'feuille']);
export const PASSES_SOURCE_365 = 2;
export const PASSES_ESPN_MUET = 2;
/** Relecture Fable I6 : feuilles de match toutes en échec ce nombre de passes de suite → ligne durable « feuilles-muettes ». */
export const PASSES_FEUILLES_MUETTES = 2;
export const JOURS_PHASE_INCONNUE = 7;
export const RAISON_FOTMOB_OUVERT = 'FotMob ouvert : les étapes 365Scores ne tournent pas (décision 75).';
const FERMANTES = new Set(['acces-refuse', 'limite']);
const PANNES = new Set(['serveur', 'reseau', 'illisible', 'refus', 'forme', 'autre']);
const ECRITS = new Set(['espn', 'non-controle', 'corrige']);
const REFUS_E1 = new Set(['verdict-interdit', 'avant-debut-365', 'rangee-mal-formee', 'source-ref-autre-date']);
const PROLONGATIONS = new Set(['afterextra', 'afterpenalties']);
const LIBELLES_PROLONGATION = new Set(['After ET', 'After Penalties', 'AET', 'Pen.', 'After Pen.']);

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME = path.resolve(ICI, '../../../data/runtime');
export const SCRIPT_FUSION_RESULTATS = path.resolve(ICI, '../../../scripts/merge-daily-results.mjs');
export const CHEMINS_365 = Object.freeze({
  resultats365: path.join(RUNTIME, 'resultats-365.json'),
  corrections365: path.join(RUNTIME, 'corrections-365.json'),
  bascule365: path.join(RUNTIME, 'bascule-365.json'),
  calendrier: path.join(RUNTIME, 'season-calendar.json'),
  resultats: path.join(RUNTIME, 'match-results.json'),
  paris: path.join(RUNTIME, 'bets.json')
});
/** La version des étapes (bascule-365.json, D.4) : le sha1 de ce fichier. */
export const versionDesEtapes365 = () => crypto.createHash('sha1').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex');

// ---------------------------------------------------------------------------
// Petites aides
// ---------------------------------------------------------------------------
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const jjmm = (j) => (/^\d{4}-\d{2}-\d{2}$/.test(String(j)) ? `${j.slice(8, 10)}/${j.slice(5, 7)}` : String(j));
const scoreDeFin = (fin) => (fin?.scoreFinal && Number.isInteger(fin.scoreFinal.home) && Number.isInteger(fin.scoreFinal.away) ? [fin.scoreFinal.home, fin.scoreFinal.away] : null);
/** Relecture Fable I1 : deux fins S1 (finDeMatch365) égales pour l'écriture : état, cohérence, type de fin, scores ; une absente → différentes. */
function memeFin(a, b) {
  if (!a || !b) return false;
  const cle = (f) => JSON.stringify([f.etat ?? null, f.coherent === true, f.reason ?? null, f.scoreFinal ?? null, f.scoreA90 ?? null, f.tirsAuBut ?? null]);
  return cle(a) === cle(b);
}
const finEnMots = (reason) => (reason === 'afterextra' ? 'prolongation' : reason === 'afterpenalties' ? 'tirs au but' : 'fin normale');
const butListe = (x) => {
  const n = Number(x);
  return x === null || x === undefined || x === '' || !Number.isInteger(n) || n < 0 ? null : n;
};
function lireTableau(deps, chemin) {
  const v = deps.lireJson(chemin, []);
  if (!Array.isArray(v)) throw new TypeError(`${path.basename(chemin)} n’est pas une liste`);
  return v;
}

/** node en promesse, à la main (le contrat de promisify(execFile), perdu sous une enveloppe : voir calendrier365.js). */
function lancerNode(args, options) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, args, options, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      } else resolve({ stdout, stderr });
    });
  });
}
function bilanDe(stdout) {
  const ligne = String(stdout ?? '').trim().split('\n').pop();
  try {
    return JSON.parse(ligne);
  } catch {
    return { raw: ligne.slice(0, 500) };
  }
}
let numeroDeTampon = 0;
let fusions365 = 0;
/**
 * Vrai pendant une fusion 365Scores de match-results.json (merge-daily-results.mjs) : la saisie d'un résultat par Pierre
 * attend sa fin (matchResults.controller.js, bloc d'ajout pur), comme pour la fusion FotMob (isResultsMergeRunning).
 */
export const fusion365EnCours = () => fusions365 > 0;
const MARQUES_365 = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, 'g');
/** L'identifiant que scripts/merge-daily-results.mjs donne à une entrée : `web-<date>-<slug>-<slug>` (sa fonction slug, recopiée). */
export function idDeFusionResultats365(date, homeName, awayName) {
  const slug = (t) => (t ?? '').toString().toLowerCase().normalize('NFD').replace(MARQUES_365, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `web-${date ?? 'inconnu'}-${slug(homeName)}-${slug(awayName)}`;
}
/** L'écriture 2 (§ 1.3.5) : un tampon, puis scripts/merge-daily-results.mjs (jamais modifié), comme fotMobCalendar.js. */
export async function ecrireResultats365(entrees, { cheminResultats, script = SCRIPT_FUSION_RESULTATS, dossierTampon = os.tmpdir() } = {}) {
  if (!cheminResultats) throw new TypeError('etapes365 : chemin de match-results.json manquant');
  const tampon = path.join(dossierTampon, `cotemaster-resultats-365-${process.pid}-${Date.now()}-${(numeroDeTampon += 1)}.json`);
  try {
    fs.writeFileSync(tampon, JSON.stringify(entrees));
    fusions365 += 1; // le drapeau : levé juste avant l'execFile de merge-daily-results…
    try {
      const { stdout } = await lancerNode([script, cheminResultats, tampon], { maxBuffer: 64 * 1024 * 1024 });
      return { bilan: bilanDe(stdout), erreur: null };
    } finally {
      fusions365 -= 1; // … et baissé à la fin, même en erreur
    }
  } catch (error) {
    return { bilan: null, erreur: `${error.stdout ?? ''}${error.stderr ?? error.message}`.trim().slice(-2000) };
  } finally {
    try {
      fs.rmSync(tampon, { force: true });
    } catch {
      // nom unique, hors du projet
    }
  }
}

// ---------------------------------------------------------------------------
// Le budget de la passe (§ 10, G.3, H.5) et le client de la passe
// ---------------------------------------------------------------------------
/** Les requêtes C + E1 du jour UTC, lues dans la santé du client (les cotes d'A2 n'y comptent pas). */
export function requetesCE1DuJour(client) {
  try {
    const jour = client.etat?.().jourUtc;
    const pt = client.sante?.()?.parJour?.[jour]?.parType ?? {};
    return TYPES_C_E1_365.reduce((n, t) => n + (Number(pt[t]) || 0), 0);
  } catch {
    return 0;
  }
}

export function creerBudget365({ premiere = false, requetesDuJourAuDebut = 0 } = {}) {
  const plafonds = premiere
    ? { total: PLAFOND_PREMIERE_PASSE_365, feuilles: FEUILLES_PREMIERE_PASSE_365, jour: PLAFOND_JOUR_365 }
    : { total: PLAFOND_PASSE_365, feuilles: FEUILLES_PAR_PASSE_365, jour: PLAFOND_JOUR_365 };
  const depense = { total: 0, jour: 0, feuille: 0, calendrier: 0, feuillesLues: 0 };
  const refus = { jour: 0, feuille: 0, calendrier: 0 };
  const restant = () => Math.min(plafonds.total - depense.total, plafonds.jour - requetesDuJourAuDebut - depense.total);
  return {
    premiere,
    plafonds,
    depense,
    refus,
    requetesDuJourAuDebut,
    restant,
    peut: (type) => restant() >= (COUT_MAX_365[type] ?? 1) && (type !== 'feuille' || depense.feuillesLues < plafonds.feuilles),
    noter(type, n) {
      const k = Number(n) || 0;
      depense.total += k;
      depense[type] = (depense[type] ?? 0) + k;
      if (type === 'feuille') depense.feuillesLues += 1;
    },
    refuser(type) {
      refus[type] = (refus[type] ?? 0) + 1;
    }
  };
}

/** Le client vu par la passe : chaque appel est refusé SANS requête (Erreur365 « budget ») si le reste ne couvre pas son pire coût. */
export function clientDeLaPasse365(client, budget) {
  const garde = (type, appel) => async (...args) => {
    if (!budget.peut(type)) {
      budget.refuser(type);
      throw new Erreur365('budget', `plafond de la passe atteint (${type} : ${budget.restant()} requête(s) restante(s), il en faut ${COUT_MAX_365[type]}) : aucune requête, reprise à la passe suivante`, { type });
    }
    try {
      const r = await appel(...args);
      budget.noter(type, r?.requetes);
      return r;
    } catch (error) {
      budget.noter(type, error?.requetes);
      throw error;
    }
  };
  // Lot D-2a (14/12/2026) : + classement et classementVue (l'étape D), sous le même type de coût « classement ».
  return { jour: garde('jour', client.jour), feuille: garde('feuille', client.feuille), calendrier: garde('calendrier', client.calendrier), statistiques: garde('statistiques', client.statistiques), classement: garde('classement', client.classement), classementVue: garde('classement', client.classementVue), etat: () => client.etat(), sante: () => client.sante?.() };
}

// ---------------------------------------------------------------------------
// L'alerte source365 (D.5, D.7, H.2)
// ---------------------------------------------------------------------------
/** L'issue de la passe pour 365Scores, vue sur les journées proches : refus, sans-reponse, reussie ou neutre (vide, budget). */
export function issueDeLaPasse365(lectures, etatClient) {
  const ferme = etatClient?.ferme ?? null;
  const refus = lectures.find((l) => !l.ok && FERMANTES.has(l.nature));
  if (ferme && FERMANTES.has(ferme.raison)) return { issue: 'refus', nature: ferme.raison, statut: ferme.statut ?? null };
  if (refus) return { issue: 'refus', nature: refus.nature, statut: refus.erreur?.statut ?? null };
  if (lectures.some((l) => l.ok && !l.enEchec)) return { issue: 'reussie', nature: null, statut: null }; // une journée « vide » n'est pas une réussite
  if (ferme) return { issue: 'sans-reponse', nature: ferme.raison ?? 'ferme', statut: null };
  const pannes = lectures.filter((l) => !l.ok && PANNES.has(l.nature));
  if (lectures.length > 0 && pannes.length === lectures.length) return { issue: 'sans-reponse', nature: pannes[0].nature, statut: pannes[0].erreur?.statut ?? null };
  return { issue: 'neutre', nature: null, statut: null };
}

/** Le compteur gardé dans les détails de l'étape, et la valeur de l'alerte (null : pas d'alerte). */
export function suiteSource365(avant, { issue, nature = null, statut = null }, maintenantIso) {
  const c = { echecs: Number(avant?.echecs) || 0, reussites: Number(avant?.reussites) || 0, depuis: avant?.depuis ?? null, nature: avant?.nature ?? null, statut: avant?.statut ?? null, posee: Boolean(avant?.posee) };
  const remettre = () => Object.assign(c, { echecs: 0, depuis: null, nature: null, statut: null, posee: false });
  if (issue === 'refus' || issue === 'sans-reponse') {
    c.echecs += 1;
    c.reussites = 0;
    c.depuis ??= maintenantIso;
    c.nature = nature;
    c.statut = statut;
    if (c.echecs >= PASSES_SOURCE_365) c.posee = true;
  } else if (issue === 'reussie') {
    c.reussites += 1;
    if (!c.posee || c.reussites >= PASSES_SOURCE_365) remettre();
  }
  const valeur = c.posee ? { depuis: c.depuis, passes: c.echecs, passesReussies: c.reussites, nature: c.nature, statut: c.statut, updatedAt: maintenantIso } : null;
  return { compteur: c, valeur };
}

// ---------------------------------------------------------------------------
// Les dépendances (le serveur) et l'état de la passe
// ---------------------------------------------------------------------------
export function dependancesParDefaut365() {
  return {
    maintenant: () => Date.now(),
    client: () => clientPartage365(),
    rouvrirEspn: () => rouvrirHoteEspn(),
    creerLectureEspn: (o) => creerLectureEspn(o),
    porte: porteEspn,
    identite: identiteDuMatch365,
    chemins: () => CHEMINS_365,
    ouvrirBase: async () => (await import('../db/matchStatsDb.js')).openDb(),
    magasin: async (database) => {
      const m = await import('../db/matchStatsDb.js');
      return { ecrire: (e) => m.ecrireRangees365(e, { database }), voisins: (cle) => m.voisinsAuMagasin(cle, { database }), aNous: (o) => m.rangeesDeSource365({ ...o, database }) };
    },
    lecteursDuMagasin: (database) => lecteursDuMagasin365(database),
    liens: async ({ database, cheminParis, entrees }) => creerLiensParis365(await lecteursDesLiens365({ database, cheminParis, entrees })),
    creerLookup: async (resultats) => (await import('../repositories/matchResultsRepository.js')).createResultLookup(resultats),
    ouvrirRetenus: (o) => ouvrirResultatsRetenus(o),
    lireJson: readJsonFile,
    ecrireJson: writeJsonAtomic,
    existe: (f) => fs.existsSync(f),
    fusionCalendrier: (entrees, { chemin, refuserFini }) => ecrireCalendrier365(entrees, { cheminCalendrier: chemin, refuserFini }),
    fusionResultats: (entrees, { chemin }) => ecrireResultats365(entrees, { cheminResultats: chemin }),
    // Lot E2a (07/12) : le magasin des statistiques d'équipe (liste de travail, écrivain, bilan) ; absent → étape non due.
    statistiques365: async (database) => {
      const m = await import('../db/matchStatsDb.js');
      // Lot Q6 (D5) : + avecXg, les compétitions où l'étape a déjà écrit un expected_goals (une requête par passe au plus).
      return { liste: (o) => m.listeStatistiques365({ ...o, database }), completer: (entrees, o = {}) => m.completerStatistiques365(entrees, { ...o, database }), sans: (o) => m.rangeesSansStatistiques365({ ...o, database }), avecXg: (o) => m.competitionsAvecXg365({ ...o, database }) };
    },
    // [Lot D-2a (14/12/2026) : ajout, début] Le magasin des classements officiels (étape D) : les compétitions qui ont une
    // table, les tables récentes d'une compétition avec leurs marques, les matchs à score des 30 derniers jours, l'écrivain
    // (une transaction par compétition, gardes rejouées). Absent → étape non due (T56).
    classements365: async (database) => {
      const m = await import('../db/matchStatsDb.js');
      // [Lot D-6a (21/12/2026) : ajout de `bilans`] Nos résultats de L pour la saison S (standingsFromStore, lecture seule).
      return { liste: () => m.listeDesClassements365({ database }), tables: (league) => m.lireTablesPourClassements365(league, { database }), matchs: (o) => m.matchsRecentsPourClassements365({ ...o, database }), ecrire: (plan, o = {}) => m.ecrireClassements365(plan, { ...o, database }), bilans: (L, S) => standingsFromStore(L, { season: S, database }) };
    },
    // [Lot D-2a (14/12/2026) : ajout, fin]
    version: versionDesEtapes365
  };
}

/** L'état partagé de la passe : créé une fois, par la première étape 365 qui tourne (rouvrir() ici, et nulle part ailleurs). */
export async function etatDeLaPasse365(ctx, deps) {
  if (!ctx.passe365) {
    const p = {};
    ctx.passe365 = p;
    p.pret = (async () => {
      p.id = new Date(deps.maintenant()).toISOString();
      const brut = deps.client();
      p.brut = brut;
      p.leve365 = brut.rouvrir(); // début de passe : 365Scores, puis ESPN (lot 0b)
      p.leveEspn = deps.rouvrirEspn();
      p.lecture = deps.creerLectureEspn({ passe: p.id });
      memoDesJours365(ctx);
      p.premiere = !ctx.derniere?.('resultats365');
      p.budget = creerBudget365({ premiere: p.premiere, requetesDuJourAuDebut: requetesCE1DuJour(brut) });
      p.client = clientDeLaPasse365(brut, p.budget);
      p.chemins = deps.chemins();
      p.database = await deps.ouvrirBase();
      p.lecteurs = await deps.lecteursDuMagasin(p.database);
      p.magasin = await deps.magasin(p.database);
      let retenus = null;
      p.liens = await deps.liens({ database: p.database, cheminParis: p.chemins.paris, entrees: () => Object.values(retenus?.etat?.rencontres ?? {}) });
      retenus = deps.ouvrirRetenus({ chemin: p.chemins.resultats365, cheminCorrections: p.chemins.corrections365, maintenant: deps.maintenant, passe: p.id, liensDe: p.liens.liensDe });
      p.retenus = retenus;
      return p;
    })();
  }
  await ctx.passe365.pret;
  return ctx.passe365;
}

/** bascule-365.json (D.4) : écrit une fois, à la première passe ; jamais réécrit s'il existe. */
export function poserLaBascule365(deps, chemin, maintenantIso) {
  if (deps.existe(chemin)) return { ecrit: false, raison: 'déjà là : jamais réécrit' };
  const valeur = { basculeLe: maintenantIso, etape: 'calendrier365', version: deps.version() };
  deps.ecrireJson(chemin, valeur);
  return { ecrit: true, valeur };
}

// ---------------------------------------------------------------------------
// L'étape calendrier365 (§ 1.2, § 3.6)
// ---------------------------------------------------------------------------
async function lancerCalendrier365(ctx, deps) {
  const p = await etatDeLaPasse365(ctx, deps);
  const t = deps.maintenant();
  const iso = new Date(t).toISOString();
  const bascule = poserLaBascule365(deps, p.chemins.bascule365, iso);
  const calendrierGarde = lireTableau(deps, p.chemins.calendrier);
  const derniere = ctx.derniere?.('calendrier365') ?? null;
  const proches = await lireLesJourneesProches365({ client: p.client, calendrierGarde, derniere, reperes: p.retenus.reperes(), maintenant: t, ctx, lecteurs: p.lecteurs });
  p.proches = proches;
  const memo = memoDesJours365(ctx);
  const lectures = await Promise.all(proches.plan.proches.map((d) => memo.get(d)).filter(Boolean));
  const ecriture = proches.entrees.length
    ? await deps.fusionCalendrier(proches.entrees, { chemin: p.chemins.calendrier, refuserFini: true })
    : { envoyees: 0, refusees: 0, merge: null, mergeError: null };
  const issue = issueDeLaPasse365(lectures, p.brut.etat());
  const { compteur, valeur } = suiteSource365(ctx.derniersDetails?.('calendrier365')?.source365 ?? null, issue, iso);
  const m = ecriture.merge ?? {};
  const echecs = proches.failedDates;
  const finalResultOnly = lectures.filter((l) => l.ok).flatMap((l) => l.games).filter((g) => g?.statusText === 'Final Result Only').length;
  const rapproches = proches.bilan?.clubNonResolu?.['rapproche-sans-porte'] ?? 0;
  const points = [];
  if (echecs.length) points.push(`journées en échec : ${echecs.map(jjmm).join(', ')} (relues à la prochaine actualisation)`);
  if (rapproches) points.push(`${pluriel(rapproches, 'match rapproché par le calendrier attend', 'matchs rapprochés par le calendrier attendent')} la porte ESPN (non écrit au calendrier)`);
  if (finalResultOnly) points.push(`${pluriel(finalResultOnly, 'match « Final Result Only » compté', 'matchs « Final Result Only » comptés')} à venir`);
  if (ecriture.mergeError) points.push(`calendrier non fusionné (rien n'est écrit) : ${String(ecriture.mergeError).slice(0, 200)}`);
  if (bascule.ecrit) points.push('bascule-365.json écrit (première passe)');
  if (valeur) points.push(`365Scores ne répond plus depuis ${pluriel(valeur.passes, 'actualisation', 'actualisations')} (${valeur.nature ?? 'sans réponse'})`);
  const toutEnEchec = lectures.length > 0 && echecs.length === lectures.length;
  return {
    status: toutEnEchec || ecriture.mergeError ? 'error' : echecs.length || valeur ? 'warn' : 'ok',
    summary: `Du ${jjmm(proches.plan.debut)} à J+3 : ${pluriel(m.created ?? 0, 'rencontre ajoutée', 'rencontres ajoutées')}, ${pluriel(m.postponed ?? 0, 'reportée', 'reportées')} au calendrier (365Scores) ; ${pluriel(echecs.length, 'journée en échec', 'journées en échec')}.` + (points.length ? ` ${points.join(' ; ')}.` : ''),
    details: {
      passe: p.id, premiere: !derniere, debut: proches.plan.debut, jours: proches.jours, bilan: proches.bilan, failedDates: echecs, merge: ecriture.merge ?? null,
      mergeError: ecriture.mergeError ?? null, envoyees: ecriture.envoyees ?? 0, source365: compteur, issue365: issue, finalResultOnly, requetes: { ...p.budget.depense },
      rouvert: { client365: Boolean(p.leve365), espn: Boolean(p.leveEspn) }, bascule
    },
    resumeFrom: proches.resumeFrom ?? undefined,
    changed: Boolean(m.created || m.updated || m.moved || m.removed || m.postponed),
    alert: { key: 'source365', value: valeur }
  };
}

// ---------------------------------------------------------------------------
// L'étape resultats365 (§ 1.3, H.1, H.5)
// ---------------------------------------------------------------------------
/** Les identifiants FotMob d'un club pour l'écrivain : le sien, plus le jumeau écarté d'une ligne nommée (Vicenza). */
export function idsDuClub365(teamId) {
  if (!teamId) return [];
  const jumeaux = LIGNES_NOMMEES_CLUBS_365.filter((l) => l?.team_id === teamId && l?.nommee?.jumeau_ecarte).map((l) => l.nommee.jumeau_ecarte);
  return [teamId, ...jumeaux];
}

/** Une décision fabriquée par l'étape (motifs de C-5, D.9) : même forme que celle de la porte, rien compté. */
function decisionDe(verdict, motif, { sorte = motif, action = 'aucune', condition = null, controle = null } = {}) {
  return {
    verdict, motif, regle: 'C-5', action, controle, alerte: sorte ? { sorte, due: true, condition } : null, observation: null, appariement: null, espn: null,
    apres: {}, dernierePasse: null, versions: null, calendrier: null, remarque: null
  };
}

/** Une rangée à nous, relue du magasin, remise à la forme de rangee365 (contrôle après coup, sans feuille). */
function rangeeDepuisLaLigne(row, verdict) {
  const meta = { ...(row.meta ?? {}), controle: verdict };
  return { ...row, meta, controle: verdict };
}

/**
 * Les lignes racine « phase-inconnue » (annexe D.7 ; reprise 1 du lot C-5) : UNE par compétition et par clé de table, avec
 * le nombre de matchs des 7 derniers jours (`limite` : le premier jour gardé). `anciennes` : les lignes des passes d'avant
 * (leurs matchs dans `matchs`, { source_ref: jour }) ; une ligne de l'ancienne forme (un match, sans `matchs`) compte pour
 * son match. `nouvelles` : { source_ref, league, date, cle } de la passe. Pur.
 */
export function lignesPhaseInconnue365(anciennes, nouvelles, limite) {
  const groupes = new Map();
  const ajouter = (league, cle, ref, date) => {
    if (!league || !ref || !date || String(date) < String(limite)) return;
    const k = JSON.stringify([league, cle ?? null]);
    if (!groupes.has(k)) groupes.set(k, { league, cle: cle ?? null, matchs: {} });
    const g = groupes.get(k);
    if (!g.matchs[ref] || String(g.matchs[ref]) < String(date)) g.matchs[ref] = String(date);
  };
  for (const l of anciennes ?? []) {
    if (l?.matchs && typeof l.matchs === 'object') for (const [ref, d] of Object.entries(l.matchs)) ajouter(l.league ?? l.competition, l.cle, ref, d);
    else ajouter(l?.league ?? l?.competition, l?.cle, l?.source_ref, l?.date);
  }
  for (const l of nouvelles ?? []) ajouter(l?.league ?? l?.competition, l?.cle, l?.source_ref, l?.date);
  return [...groupes.values()]
    .map((g) => {
      const n = Object.keys(g.matchs).length;
      const cle = g.cle ? ` ; clé « ${g.cle} »` : '';
      return {
        league: g.league, competition: g.league, cle: g.cle, n, date: Object.values(g.matchs).sort().at(-1), matchs: g.matchs,
        texte: `Phase inconnue chez 365Scores : clé par défaut pour ${g.league} (${n > 1 ? `${n} matchs` : '1 match'} sur 7 jours${cle}).`
      };
    })
    .sort((a, b) => String(a.league).localeCompare(String(b.league)) || String(a.cle ?? '').localeCompare(String(b.cle ?? '')));
}

function compteNeuf() {
  return {
    candidats: 0, feuilles: 0, resteALire: 0, ecrits: { espn: 0, 'non-controle': 0, corrige: 0 }, rangeeSeule: 0, enAttente: 0, dejaConnus: 0, refuses: 0,
    divergents: 0, confirmes: 0, reportes: 0, voisinesManquantes: 0, c8: 0, remarques: { 'liste-espn-peut-etre-coupee': 0, 'autre-adversaire-chez-espn': 0 },
    finDifferente: [], sansMeta: 0, sansJournee: 0, refusE1: {}, refusRangee: [], erreursFeuille: 0, erreursPorte: [], conflitsResultats: 0, correctionsRefusees: [], reprises: 0, nonEcrits: 0, reprisesRejugees: 0, ecrituresRefusees: 0, feuillesFermees: 0
  };
}

async function lancerResultats365(ctx, deps) {
  const p = await etatDeLaPasse365(ctx, deps);
  const r = p.retenus;
  if (!r.disponible) {
    return { status: 'error', summary: `resultats-365.json illisible (${r.raison}) : rien n'est écrit dans cette passe ; l'alerte d'avant reste.`, details: { passe: p.id, raison: r.raison } };
  }
  const c = compteNeuf();
  const memo = memoDesJours365(ctx);
  const lignesEnPlus = [];
  const phasesInconnues = [];
  const tampon = [];
  let traites = 0;
  let resultatEnregistre = () => null; // posé dès que match-results.json est lu (H.1, pour toute écriture)
  let nuit = null;
  let corrections = null;
  let lointain = null;
  let completude = null;
  let ecritureLointain = null;
  let erreurFatale = null;
  const maintenant = () => new Date(deps.maintenant());

  // --- les écritures 2 et 3, UNE fois par passe, après la dernière feuille (l'écriture 1 est faite match par match) ;
  //     reprise 1 du lot C-5 : chaque fusion réécrit un fichier de 15 à 19 Mo sous OneDrive, une seule de chaque par passe ---
  const cleNoms = (x) => JSON.stringify([x.homeName, x.awayName]);
  async function viderLeTampon() {
    if (!tampon.length) return;
    const lot = tampon.splice(0);
    // H.1 pour TOUTE écriture (reprises comprises) : un résultat déjà enregistré AU MÊME SCORE, et pas par nous, n'est jamais
    // réécrit (sa vraie provenance reste) ; la rangée reste seule, comme au cas (b) du trou. Une correction garde ses écritures.
    for (const x of lot) {
      if (x.sansResultats || x.correctsScore) continue;
      const deja = resultatEnregistre(x);
      const memeScore = Boolean(deja) && deja.source !== '365scores' && Number.isInteger(deja.homeGoals) && Number.isInteger(deja.awayGoals) && deja.homeGoals === x.homeGoals && deja.awayGoals === x.awayGoals;
      if (!memeScore) continue;
      x.dejaEnregistre = true;
      r.noterEcriture(x.ref, 'magasin', { resultatFotmob: true });
      c.rangeeSeule += 1;
    }
    const res = lot.filter((x) => !x.sansResultats && !x.dejaEnregistre).map((x) => ({ date: x.date, league: x.league, homeName: x.homeName, awayName: x.awayName, homeGoals: x.homeGoals, awayGoals: x.awayGoals, source: '365scores', ...(x.correctsScore ? { correctsScore: true } : {}) }));
    const conflits = new Set();
    if (res.length) {
      const w2 = await deps.fusionResultats(res, { chemin: p.chemins.resultats });
      if (w2.erreur) {
        c.nonEcrits += res.length;
        return; // rien noté : écritures 2 et 3 reprises à la passe suivante (écriture-manquante)
      }
      const liste = Array.isArray(w2.bilan?.conflictsList) ? w2.bilan.conflictsList : [];
      const connus = new Map(); // clé des noms → le score déjà enregistré (« x-y »)
      for (const k of liste) {
        conflits.add(cleNoms(k));
        connus.set(cleNoms(k), k.known ?? null);
      }
      // La liste du script s'arrête à 50 : au-delà, les conflits se retrouvent en relisant le fichier (même identifiant, autre score).
      if ((Number(w2.bilan?.conflicts) || 0) > liste.length) {
        const apres = new Map(lireTableau(deps, p.chemins.resultats).filter((e) => typeof e?.matchId === 'string').map((e) => [e.matchId, e]));
        for (const x of res) {
          const e = apres.get(idDeFusionResultats365(x.date, x.homeName, x.awayName));
          if (e && !(e.homeGoals === x.homeGoals && e.awayGoals === x.awayGoals) && !conflits.has(cleNoms(x))) {
            conflits.add(cleNoms(x));
            connus.set(cleNoms(x), `${e.homeGoals}-${e.awayGoals}`);
          }
        }
      }
      c.conflitsResultats += conflits.size;
      // Une ligne `conflit-resultat` par match en conflit, SEULEMENT s'il est lié à un vrai pari ou à un pronostic gelé (comme
      // fin-differente-fotmob) ; recalculée à chaque passe, elle part d'elle-même quand le conflit disparaît.
      for (const x of lot) {
        if (x.sansResultats || x.dejaEnregistre || !conflits.has(cleNoms(x))) continue;
        const e = r.entree(x.ref);
        const liens = e ? p.liens.liensDe(e) : { paris: [], pronostics: [] };
        if (liens.paris.length + liens.pronostics.length === 0) continue;
        const match = e ? libelleMatch(e) : `${x.homeName} – ${x.awayName}`;
        const connu = connus.get(cleNoms(x)) ?? 'inconnu';
        lignesEnPlus.push({ source_ref: x.ref, league: x.league, date: x.date, match, sorte: 'conflit-resultat', texte: `${match} : le score déjà enregistré (${connu}) n'est pas celui de 365Scores (${x.homeGoals}-${x.awayGoals}) ; rien n'a été remplacé. Les paris réglés sur ce match sont à revoir.`, pari: liens.paris });
      }
    }
    const cal = [];
    for (const x of lot) {
      if (x.sansResultats || x.dejaEnregistre) continue;
      if (conflits.has(cleNoms(x))) continue;
      // Lot C-7, reprise 1 : l'identifiant que la fusion donne au résultat écrit (Mes paris relie la sélection réglée à son
      // entrée par `ecrit.resultId` = `leg.settledResultId`).
      r.noterEcriture(x.ref, 'resultats', { resultId: idDeFusionResultats365(x.date, x.homeName, x.awayName) });
      // Enquête des témoins (03/12/2026 soir) : `round: null`, comme FotMob (fotMobCalendar.js) et comme la conception (§ 1.3
      // point 5, G.4). Avant, `round: x.round ?? null` faisait écrire le tour 365Scores sur l'entrée FotMob par la fusion
      // (`existing.round = round ?? existing.round`), que retirer-365 ne défait pas (51 entrées sur la copie du 02/12).
      // Le magasin garde son `meta.round` : rien ne change pour lui.
      cal.push({ date: x.date, league: x.league, homeName: x.homeName, awayName: x.awayName, status: 'finished', homeGoals: x.homeGoals, awayGoals: x.awayGoals, round: null, source: '365scores', ...(x.correctsScore ? { correctsScore: true } : {}), ref: x.ref });
    }
    if (cal.length) {
      const w3 = await deps.fusionCalendrier(cal.map(({ ref: _r, ...e }) => e), { chemin: p.chemins.calendrier, refuserFini: false });
      if (!w3.mergeError) for (const x of cal) r.noterEcriture(x.ref, 'calendrier');
      else c.nonEcrits += cal.length;
    }
  }
  async function finDuMatch() {
    traites += 1;
    r.finDeMatchTraite();
  }

  /** Les trois écritures d'un match (R8) : la 1 tout de suite, les 2 et 3 au tampon. Rend vrai si la rangée est écrite. */
  async function ecrire(x) {
    const perm = r.noterIntention(x.ref);
    if (!perm.permis) {
      c.nonEcrits += 1;
      return false;
    }
    let rangee;
    try {
      rangee = rangee365({ entree: x.entree, fin: x.fin, meta: x.meta, identites: x.identites ?? null, verdict: x.verdict, correction: x.correction ?? null, maintenant: maintenant() });
    } catch (error) {
      const raison = String(error?.message ?? error).slice(0, 200);
      c.refusRangee.push({ source_ref: x.ref, raison });
      enAttenteApresRefus(x, 'rangee365', raison);
      return false;
    }
    const w1 = p.magasin.ecrire([{ verdict: x.verdict, rangee, idsDomicile: idsDuClub365(rangee.home_id), idsExterieur: idsDuClub365(rangee.away_id) }]);
    const refus = w1?.refus?.[0] ?? null;
    if (refus) {
      traiterRefusE1(x, refus);
      if (REFUS_E1.has(refus.motif)) enAttenteApresRefus(x, refus.motif, refus.detail ?? null);
      return false;
    }
    if ((w1?.dejaConnues ?? 0) > 0) {
      r.noterDecision(x.ref, decisionDe('deja-connue', null, { sorte: null }));
      c.dejaConnus += 1;
      return false;
    }
    r.noterEcriture(x.ref, 'magasin', { resultatFotmob: Boolean(x.casB) });
    if (x.verdict in c.ecrits) c.ecrits[x.verdict] += 1;
    if (x.casB) {
      c.rangeeSeule += 1;
      return true;
    }
    tampon.push({ ref: x.ref, date: rangee.date, league: rangee.league, homeName: rangee.home_name, awayName: rangee.away_name, homeGoals: rangee.home_goals, awayGoals: rangee.away_goals, round: rangee.meta?.round ?? null, correctsScore: x.verdict === 'corrige' });
    return true;
  }

  /**
   * Relecture Fable I2 (04/12/2026) : une écriture refusée APRÈS la décision (rangee365 lève, ou l'écrivain refuse pour un
   * motif de REFUS_E1) ne reste plus « à écrire » (une feuille redemandée à chaque passe, sans fin, le pari bloqué sous
   * le texte d'origine, aucune alerte : contraire à d. 78). L'entrée passe « en-attente / ecriture-refusee » : une ligne
   * d'alerte durable si un pari ou un pronostic gelé vise le match, le texte « Réglez ce pari à la main » sous le pari, et
   * elle n'en sort que par un geste de Pierre (EN_ATTENTE_DE_PIERRE). Un geste de Pierre (corrige, ecarte) n'est jamais repris.
   */
  function enAttenteApresRefus(x, origine, raison) {
    const e = r.entree(x.ref);
    if (!e || e.verdict === 'corrige' || e.verdict === 'ecarte') return;
    r.noterDecision(x.ref, decisionDe('en-attente', 'ecriture-refusee', { condition: 'pari-ou-pronostic' }), { donnees: { origine, raison: raison ?? null, verdict: x.verdict ?? null } });
    c.ecrituresRefusees += 1;
  }

  function traiterRefusE1(x, refus) {
    const m = refus.motif;
    if (REFUS_E1.has(m)) {
      c.refusE1[m] = (c.refusE1[m] ?? 0) + 1; // fautes de code : comptées, jamais une alerte
      return;
    }
    if (m === 'desaccord-magasin') {
      r.noterDecision(x.ref, decisionDe('deja-connue', 'desaccord-magasin'), { donnees: { magasin: refus.magasin ?? null, s365: refus.s365 ?? null, ...(refus.variante === 'fin-inconnue' ? { variante: 'fin-inconnue' } : {}) } });
      c.dejaConnus += 1;
    } else if (m === 'sens-inverse') {
      r.noterDecision(x.ref, decisionDe('divergent', 'sens-inverse'));
      c.divergents += 1;
    } else if (m === 'collision-de-cle') {
      r.noterDecision(x.ref, decisionDe('refuse', 'collision-de-cle'));
      c.refuses += 1;
      c.refusE1['collision-de-cle'] = (c.refusE1['collision-de-cle'] ?? 0) + 1;
    } else c.refusE1[m ?? 'inconnu'] = (c.refusE1[m ?? 'inconnu'] ?? 0) + 1;
  }

  /** La porte, puis C-4, puis les écritures si la porte le dit (C8 pour une identité « calendrier »). */
  async function decider(x, { fin, meta, game, sansRequete = false }) {
    let espn = null;
    try {
      espn = sansRequete
        ? await p.lecture.pourLaPorte({ league: x.league, kickoff: x.kickoff }, { sansRequete: true, voisins: true })
        : await p.lecture.pourLaPorte({ league: x.league, kickoff: x.kickoff });
    } catch {
      espn = null;
    }
    const identite = { ...x.identite, kickoff: x.kickoff, meta };
    let d;
    try {
      d = deps.porte({ fin, identite, espn, entree: r.entree(x.ref), passe: p.id });
    } catch (error) {
      const raison = String(error?.message ?? error);
      if (raison.includes('meta (meta365) manquante')) c.sansMeta += 1; // ligne de liste absente de la passe : réessayé plus tard
      else c.erreursPorte.push({ source_ref: x.ref, raison: raison.slice(0, 200) });
      return 'rien';
    }
    if (d.remarque && d.remarque in c.remarques) c.remarques[d.remarque] += 1;
    let donnees = null;
    if (x.casD && ECRITS.has(d.verdict)) {
      const liens = p.liens.liensDe(r.entree(x.ref));
      d = { ...d, motif: 'trou-prolongation', alerte: { sorte: 'trou-prolongation', due: true, condition: 'pari-ou-pronostic' } };
      donnees = { liste: [...liens.paris.map((l) => `pari ${l.id}`), ...liens.pronostics.map((l) => `pronostic ${l.marketKey}`)] };
    }
    const suite = r.noterDecision(x.ref, d, donnees ? { donnees } : {});
    if (d.verdict === 'en-attente') c.enAttente += 1;
    else if (d.verdict === 'divergent') c.divergents += 1;
    else if (d.verdict === 'refuse') c.refuses += 1;
    else if (d.verdict === null && d.calendrier === 'postponed') c.reportes += 1;
    if (suite.confirmer || (d.verdict === 'divergent' && x.ligneANous)) {
      const v = suite.confirmer ? 'espn' : 'divergent';
      if (x.ligneANous) {
        const w = p.magasin.ecrire([{ verdict: v, rangee: rangeeDepuisLaLigne(x.ligneANous, v) }]);
        if (w?.refus?.length) traiterRefusE1(x, w.refus[0]);
        else if (suite.confirmer) c.confirmes += 1;
      }
      return 'rien';
    }
    if (!suite.ecrire) return 'rien';
    if (x.identite?.identite === IDENTITE_CALENDRIER) {
      const c8 = c8ApresLaPorte365(x.identite, d.verdict);
      if (!c8.ok) {
        c.c8 += 1;
        return 'rien';
      }
    }
    if (!fin || !meta) return 'a-lire'; // une écriture exige la feuille de la passe (S1, S2) : lue dans cette passe
    await ecrire({ ...x, fin, meta, verdict: d.verdict, entree: r.entree(x.ref), identites: x.identite, game });
    return 'ecrit';
  }

  try {
    nuit = r.compteDeNuit();
    corrections = r.appliquerCorrections();
    const calendrierGarde = lireTableau(deps, p.chemins.calendrier);
    // Nos rangées des 29 derniers jours (en deçà de la purge de resultats-365.json, 30 jours) : reprises et confirmations.
    const depuisANous = [DEBUT_365, new Date(deps.maintenant() - 29 * 86_400_000).toISOString().slice(0, 10)].sort().at(-1);
    const aNous = new Map((p.magasin.aNous({ depuis: depuisANous }) ?? []).map((row) => [row.source_ref, row]));
    const resultatsConnus = lireTableau(deps, p.chemins.resultats);
    const lookup = await deps.creerLookup(resultatsConnus);
    // Le résultat déjà enregistré pour un match (H.1, pour toute écriture) : l'identifiant de merge-daily-results (celui
    // qu'elle mettrait à jour), sinon le rapprocheur de H.1 (± 1 jour, noms FotMob, même compétition).
    const connusParId = new Map(resultatsConnus.filter((e) => typeof e?.matchId === 'string').map((e) => [e.matchId, e]));
    resultatEnregistre = (x) => connusParId.get(idDeFusionResultats365(x.date, x.homeName, x.awayName)) ?? lookup('', x.date, x.homeName, x.awayName, { league: x.league }) ?? null;
    let matchs365DuJour = await matchs365DuJourDuMemo(ctx);
    const jeuxDuMemo = new Map();
    for (const [, prom] of memo) {
      const l = await prom;
      if (l.ok && !l.enEchec) for (const g of l.games) jeuxDuMemo.set(`365:${g?.id}`, g);
    }

    // --- 1. Les candidats ---
    const aLire = []; // { ref, game?, identite, league, date, kickoff, prioritaire, ... }
    const sansFeuille = [];
    const vus = new Set();
    const correctionsAEcrire = new Map((corrections?.aEcrire ?? []).map((a) => [a.source_ref, a]));

    async function assurerVoisines(d) {
      for (const v of [-1, 1].map((n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10))) {
        if (memo.has(v)) continue;
        if (!p.budget.peut('jour')) return false;
        await lireJour365({ client: p.client, ctx, date: v });
      }
      matchs365DuJour = await matchs365DuJourDuMemo(ctx);
      return true;
    }
    /** Le match `ref` dans la liste de son jour (par le mémo ; une lecture au plus, sous le plafond), s'il est fini. */
    async function jeuDuJour(d, ref) {
      if (!d || (!memo.has(d) && !p.budget.peut('jour'))) return null;
      const l = await lireJour365({ client: p.client, ctx, date: d });
      if (!l.ok || l.enEchec) return null;
      return l.games.find((g) => `365:${g?.id}` === ref && Number(g?.statusGroup) === 4) ?? null;
    }

    /** Identité (C-2), déjà connu AVANT la feuille (H.1 a), puis la file des feuilles. */
    async function examinerJeu(ref, g) {
      const comp = competitionDe365(g?.competitionId);
      const jour = jourUtc365(g?.startTime);
      if (!comp || !jour) return;
      const inconnu = !clubDe365(g?.homeCompetitor?.id) || !clubDe365(g?.awayCompetitor?.id);
      if (inconnu && !(await assurerVoisines(jour))) {
        c.voisinesManquantes += 1; // réessayé à la passe suivante, jamais un refus définitif
        r.voir(ref, { gameId: Number(g.id), league: comp.league, date: jour, kickoff: g.startTime });
        return;
      }
      const id = deps.identite(g, { lecteurs: p.lecteurs, calendrierGarde, matchs365DuJour });
      const league = id.league ?? comp.league;
      r.voir(ref, { gameId: Number(g.id), league, date: id.jour ?? jour, kickoff: g.startTime, home: id.home, away: id.away, identite: id.identite });
      const x = { ref, gameId: Number(g.id), league, date: id.jour ?? jour, kickoff: g.startTime, identite: id, game: g };
      if (id.verdict === 'refuse') {
        let meta = null;
        try {
          meta = meta365(g, league);
        } catch {
          meta = null;
        }
        await decider(x, { fin: null, meta, game: g, sansRequete: true });
        await finDuMatch();
        return;
      }
      const cle = { league, date: x.date, homeId: id.home.teamId, awayId: id.away.teamId, idsDomicile: idsDuClub365(id.home.teamId), idsExterieur: idsDuClub365(id.away.teamId), homeName: id.home.nom, awayName: id.away.nom, sourceRef: ref };
      const voisins = p.magasin.voisins(cle) ?? [];
      const meme = voisins.find((v) => v.sens === 'meme');
      if (meme) {
        dejaConnu(x, meme, g);
        await finDuMatch();
        return;
      }
      if (voisins.some((v) => v.sens === 'inverse')) {
        r.noterDecision(ref, decisionDe('divergent', 'sens-inverse'));
        c.divergents += 1;
        await finDuMatch();
        return;
      }
      aLire.push(x);
    }

    /** Une rangée voisine dans le même sens : déjà connue, sans feuille ; l'écart de fin ou de score est dit (R7). */
    function dejaConnu(x, row, g) {
      const s365 = [butListe(g?.homeCompetitor?.score), butListe(g?.awayCompetitor?.score)];
      const magasin = [row.home_goals, row.away_goals];
      const prolongee = LIBELLES_PROLONGATION.has(g?.statusText) || LIBELLES_PROLONGATION.has(g?.shortStatusText);
      const raison365 = g?.statusText === 'After Penalties' || g?.shortStatusText === 'Pen.' || g?.shortStatusText === 'After Pen.' ? 'afterpenalties' : prolongee ? 'afterextra' : null;
      const sansFin = row.meta?.noSheet && row.meta?.kickoff == null && row.meta?.reason == null;
      const memeScore = s365.every((n) => n !== null) && s365[0] === magasin[0] && s365[1] === magasin[1];
      if (s365.every((n) => n !== null) && !memeScore) {
        r.noterDecision(x.ref, decisionDe('deja-connue', 'desaccord-magasin'), { donnees: { magasin, s365 } });
      } else if (sansFin && prolongee) {
        r.noterDecision(x.ref, decisionDe('deja-connue', 'desaccord-magasin'), { donnees: { magasin, s365, variante: 'fin-inconnue' } });
      } else {
        r.noterDecision(x.ref, decisionDe('deja-connue', null, { sorte: null }));
        const finFotmob = row.meta?.reason ?? null;
        if (memeScore && !sansFin && finFotmob !== raison365) {
          const e = r.entree(x.ref);
          const ligne = { source_ref: x.ref, match: libelleMatch(e), fotmob: finEnMots(finFotmob), s365: finEnMots(raison365) };
          c.finDifferente.push(ligne);
          const liens = p.liens.liensDe(e);
          if (liens.paris.length + liens.pronostics.length > 0) {
            lignesEnPlus.push({ source_ref: x.ref, league: e.league, date: e.date, match: ligne.match, sorte: 'fin-differente-fotmob', texte: `${ligne.match} : FotMob et 365Scores ne donnent pas la même fin (${ligne.fotmob} / ${ligne.s365}). Les paris réglés sur ce match sont à revoir.`, pari: liens.paris });
          }
        }
      }
      c.dejaConnus += 1;
    }

    // 1 a. Les matchs du groupe fini des journées lues dans la passe (une entrée déjà décidée passe par 1 b).
    for (const [ref, g] of jeuxDuMemo) {
      if (Number(g?.statusGroup) !== 4 || !competitionDe365(g?.competitionId)) continue;
      if (correctionsAEcrire.has(ref)) continue; // traité avec les corrections
      const e = r.entree(ref);
      if (e && e.calendrier === 'postponed' && g.statusText === 'Postponed') {
        vus.add(ref);
        c.reportes += 1;
        continue;
      }
      if (e && e.verdict !== 'a-lire' && !(e.verdict === 'refuse' && e.motif === 'hors-perimetre')) continue; // déjà décidé : 1 b
      if (aNous.has(ref)) continue; // notre rangée : une reprise (H.1 point 5), jamais « déjà connue »
      vus.add(ref);
      c.candidats += 1;
      await examinerJeu(ref, g);
    }

    // 1 b. Les candidats de resultats-365.json.
    for (const k of r.candidats()) {
      if (vus.has(k.source_ref) || correctionsAEcrire.has(k.source_ref)) continue;
      vus.add(k.source_ref);
      const e = r.entree(k.source_ref);
      if (!e) continue;
      c.candidats += 1;
      const x = { ref: k.source_ref, gameId: e.gameId, league: e.league, date: e.date, kickoff: e.kickoff, identite: { gameId: e.gameId, league: e.league, jour: e.date, identite: e.identite, verdict: null, home: e.home, away: e.away }, espnDu: k.espn, relecturePayee: Boolean(k.relecturePayee), ligneANous: aNous.get(k.source_ref) ?? null, pourquoi: k.pourquoi };
      if (k.pourquoi === 'hors-perimetre' || (k.pourquoi === 'a-lire' && !(e.home?.teamId && e.away?.teamId))) {
        const g = await jeuDuJour(e.date, k.source_ref); // sa journée, par le mémo (une lecture « jour » au plus)
        if (g) await examinerJeu(k.source_ref, g);
        else c.sansJournee += 1;
        continue;
      }
      if (k.pourquoi === 'ecriture-manquante' || k.ecritureManquante) {
        if (e.verdict === 'corrige' && (e.correction?.attribue || e.correction?.fin === 'awarded_win')) continue; // dit plus bas
        const correction = e.verdict === 'corrige' ? { score: e.correction?.score, fin: e.correction?.fin ?? null } : null;
        const row = x.ligneANous;
        // Passe coupée après l'écriture 1 : notre rangée est au magasin, l'entrée ne le sait pas encore ; aucune feuille.
        if (!e.ecrit?.magasinLe && row && row.controle === e.verdict) r.noterEcriture(k.source_ref, 'magasin', { resultatFotmob: e.ecrit?.resultatFotmob === true });
        if (!r.entree(k.source_ref).ecrit?.magasinLe) aLire.push({ ...x, reprise: true, verdict: e.verdict, correction });
        else sansFeuille.push({ ...x, reprise: true, verdict: e.verdict });
        continue;
      }
      if (k.pourquoi === 'a-lire') {
        aLire.push(x);
        continue;
      }
      sansFeuille.push(x); // en-attente, non-controle
    }

    // 1 c. Nos rangées dont l'entrée manque (fichier perdu) : écritures 2 et 3 reprises si elles manquent vraiment.
    for (const [ref, row] of aNous) {
      if (vus.has(ref) || r.entree(ref)) continue;
      if (!ECRITS.has(row.controle) && row.controle !== 'divergent') continue;
      const fotmob = lookup('', row.date, row.home_name, row.away_name, { league: row.league });
      const resultatLa = fotmob && fotmob.homeGoals === row.home_goals && fotmob.awayGoals === row.away_goals;
      const calendrierFini = calendrierGarde.some((ce) => ce?.league === row.league && ce?.date === row.date && ce?.homeName === row.home_name && ce?.awayName === row.away_name && ce?.status === 'finished');
      if (resultatLa && calendrierFini) continue;
      r.voir(ref, { gameId: Number(String(ref).slice(4)), league: row.league, date: row.date, kickoff: row.meta?.kickoff ?? null, home: { teamId: row.home_id, nom: row.home_name }, away: { teamId: row.away_id, nom: row.away_name } });
      if (ECRITS.has(row.controle)) r.noterDecision(ref, decisionDe(row.controle, null, { sorte: null }));
      r.noterEcriture(ref, 'magasin', { resultatFotmob: Boolean(fotmob && fotmob.source !== '365scores' && resultatLa && !calendrierFini) });
      if (!r.entree(ref).ecrit.resultatFotmob) {
        tampon.push({ ref, date: row.date, league: row.league, homeName: row.home_name, awayName: row.away_name, homeGoals: row.home_goals, awayGoals: row.away_goals, round: row.meta?.round ?? null, correctsScore: row.controle === 'corrige', sansResultats: false });
        c.reprises += 1;
      }
    }

    // 1 d. Les corrections de Pierre : « corriger » refait les trois écritures (correctsScore) ; « attribué » : jamais écrit.
    for (const [ref, a] of correctionsAEcrire) {
      const e = r.entree(ref);
      if (!e) continue;
      if (a.attribue || a.fin === 'awarded_win') continue;
      aLire.push({ ref, gameId: e.gameId, league: e.league, date: e.date, kickoff: e.kickoff, identite: { gameId: e.gameId, league: e.league, jour: e.date, identite: e.identite, verdict: null, home: e.home, away: e.away }, correction: { score: a.score, fin: a.fin }, prioritaire: true });
    }
    for (const [ref, e] of Object.entries(r.etat?.rencontres ?? {})) {
      if (e.verdict !== 'corrige' || !(e.correction?.attribue || e.correction?.fin === 'awarded_win')) continue; // à chaque passe, jusqu'au geste de Pierre
      const liens = p.liens.liensDe(e);
      const ligne = { source_ref: ref, league: e.league, date: e.date, match: libelleMatch(e), sorte: 'correction-refusee', texte: `Correction refusée pour ${libelleMatch(e)} : match attribué, à régler à la main.`, pari: liens.paris };
      c.correctionsRefusees.push(ligne);
      lignesEnPlus.push(ligne);
    }

    // --- 2. Sans feuille, d'abord (ESPN seul) : en attente, non contrôlés (recomparaison ; relecture payée J−2 à J−7), reprises ;
    //     un « en attente » que la porte fait écrire rejoint la file des feuilles (S1 et S2 de la passe) ---
    let relectureFaite = false;
    for (const x of sansFeuille) {
      const e = r.entree(x.ref);
      if (x.reprise) {
        const row = x.ligneANous;
        if (row && ECRITS.has(e.verdict) && !e.ecrit?.resultatFotmob) {
          tampon.push({ ref: x.ref, date: row.date, league: row.league, homeName: row.home_name, awayName: row.away_name, homeGoals: row.home_goals, awayGoals: row.away_goals, round: row.meta?.round ?? null, correctsScore: e.verdict === 'corrige' });
          c.reprises += 1;
          await finDuMatch();
        }
        continue;
      }
      const g = jeuxDuMemo.get(x.ref);
      let meta = null;
      try {
        meta = g ? meta365(g, x.league) : null;
      } catch {
        meta = null;
      }
      let issue = 'rien';
      if (x.pourquoi === 'en-attente') {
        if (!x.espnDu) continue; // ESPN pas à relire cette passe (horizon) : rien ne change
        issue = await decider(x, { fin: null, meta, game: g ?? null });
      } else if (x.pourquoi === 'non-controle') {
        if (x.relecturePayee) relectureFaite = true;
        issue = await decider(x, { fin: null, meta, game: g ?? null, sansRequete: !x.relecturePayee });
      }
      if (issue === 'a-lire') aLire.push({ ...x, reprise: true, verdict: r.entree(x.ref).verdict }); // la porte fait écrire : feuille de la passe
      else await finDuMatch();
    }
    if (relectureFaite) r.poserRepere('relectureEspnLe');

    // --- 3. Les feuilles : les matchs à pari ou à pronostic gelé d'abord, puis du plus ancien au plus récent (H.5) ---
    for (const x of aLire) {
      if (x.prioritaire === undefined) {
        const e = r.entree(x.ref);
        const l = e ? p.liens.liensDe(e) : { paris: [], pronostics: [] };
        x.prioritaire = l.paris.length + l.pronostics.length > 0;
      }
    }
    aLire.sort((a, b) => Number(b.prioritaire) - Number(a.prioritaire) || String(a.date).localeCompare(String(b.date)) || a.ref.localeCompare(b.ref));
    for (const x of aLire) {
      if (!p.budget.peut('feuille')) {
        c.resteALire += 1;
        continue;
      }
      let sheet;
      try {
        sheet = await p.client.feuille(x.gameId);
      } catch (error) {
        if (error?.nature === 'budget') c.resteALire += 1;
        else if (error?.nature === 'ferme' || FERMANTES.has(error?.nature)) {
          c.resteALire += 1;
          c.feuillesFermees += 1; // relecture Fable I6 : 365Scores fermé pendant la passe, pas le plafond
        } else c.erreursFeuille += 1;
        continue;
      }
      c.feuilles += 1;
      const game = sheet?.donnees?.game ?? null;
      const fin = finDeMatch365(game);
      let meta = null;
      try {
        meta = meta365(game, x.league);
      } catch {
        meta = null;
      }
      if (meta?.inconnu === 'phase') phasesInconnues.push({ source_ref: x.ref, league: x.league, date: x.date, competition: x.league, cle: cle365({ ...game, competitionDisplayName: sansPays365(game?.competitionDisplayName) }, false) });
      const finJugee = r.entree(x.ref)?.fin ?? null; // relecture Fable I1 : la fin que la porte a jugée (avant la relecture)
      r.noterLecture365(x.ref, { statut365: game?.statusText ?? null, fin });
      if (x.correction) {
        await ecrire({ ...x, fin, meta, verdict: 'corrige', entree: r.entree(x.ref), identites: null, correction: x.correction });
        await finDuMatch();
        continue;
      }
      if (x.reprise) {
        if (!ECRITS.has(x.verdict)) {
          await finDuMatch();
          continue;
        }
        // Relecture Fable I1 (04/12/2026) : la porte a jugé la fin gardée (`finJugee`) ; si la feuille relue a changé
        // (score, type de fin, état, cohérence), son verdict ne vaut pas pour elle : rejugée ci-dessous comme une
        // première lecture (résultat FotMob du trou, puis la porte), jamais écrite avec le verdict d'avant (faux
        // « contrôlé par ESPN », ou fin après 90 min écrite « non contrôlé », interdit par P2).
        if (memeFin(finJugee, fin)) {
          await ecrire({ ...x, fin, meta, verdict: x.verdict, entree: r.entree(x.ref), identites: x.identite, correction: x.correction ?? null });
          await finDuMatch();
          continue;
        }
        c.reprisesRejugees += 1;
      }
      // Le résultat FotMob du trou (H.1 point 4).
      const fotmob = lookup('', x.date, x.identite.home?.nom, x.identite.away?.nom, { league: x.league });
      const s = scoreDeFin(fin);
      if (fotmob && fotmob.source !== '365scores' && s && fin?.etat === 'fini') {
        if (fotmob.homeGoals !== s[0] || fotmob.awayGoals !== s[1]) {
          r.noterDecision(x.ref, decisionDe('en-attente', 'desaccord-trou'), { donnees: { fotmob: [fotmob.homeGoals, fotmob.awayGoals], s365: s } });
          c.enAttente += 1;
          await finDuMatch();
          continue;
        }
        x.casB = true;
        x.casD = PROLONGATIONS.has(fin.reason);
      }
      await decider(x, { fin, meta, game });
      await finDuMatch();
    }

    await viderLeTampon();

    // --- 4. Le lointain, puis la complétude, avec ce qui reste ---
    const t = deps.maintenant();
    lointain = await lireLesJourneesLointaines365({ client: p.client, calendrierGarde, derniere: ctx.derniere?.('calendrier365') ?? null, reperes: r.reperes(), maintenant: t, ctx, lecteurs: p.lecteurs });
    const budgetCompletude = Math.min(COMPLETUDE_REQUETES_MAX, p.budget.restant('calendrier'));
    if (p.budget.peut('calendrier')) {
      completude = await controleDeCompletude365({ client: p.client, calendrierGarde, resultats365: r.etat, reperes: lointain.reperes, maintenant: t, ctx, lecteurs: p.lecteurs, budget: budgetCompletude });
      r.poserReperes(completude.reperes);
    } else {
      completude = { fait: false, raison: 'plafond de la passe atteint : complétude reprise à la passe suivante', candidats: [], entrees: [], introuvables: [], avantDebut: [], alertes: [] };
      r.poserReperes(lointain.reperes);
    }
    for (const g of completude.candidats ?? []) {
      const ref = `365:${g?.id}`;
      const comp = competitionDe365(g?.competitionId);
      if (!comp || r.entree(ref)) continue;
      let id = null;
      try {
        id = deps.identite(g, { lecteurs: p.lecteurs, calendrierGarde, matchs365DuJour });
      } catch {
        id = null;
      }
      const sur = id && id.verdict !== 'refuse';
      r.voir(ref, { gameId: Number(g.id), league: id?.league ?? comp.league, date: id?.jour ?? jourUtc365(g.startTime), kickoff: g.startTime, ...(sur ? { home: id.home, away: id.away, identite: id.identite } : {}) }); // lu à la passe suivante
    }
    const aEcrireAuCalendrier = [...(lointain.entrees ?? []), ...(completude.entrees ?? [])];
    if (aEcrireAuCalendrier.length) ecritureLointain = await deps.fusionCalendrier(aEcrireAuCalendrier, { chemin: p.chemins.calendrier, refuserFini: true });

    // Les lignes racine de l'alerte : absente chez 365Scores (lointain + complétude), avant le 30/11, phase inconnue, ESPN muet.
    const jp = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(d);
    const anciennes = r.etat?.lignes?.['absente-chez-365']?.lignes ?? [];
    const duLointain = Object.entries(r.reperes()?.echecsLointains ?? {}).filter(([, e]) => e?.alerte).map(([d, e]) => ({ origine: 'lointain', date: d, texte: `Journée du ${d} absente chez 365Scores : ${e.essais} lectures en échec aujourd’hui (${e.message})` }));
    const nomme = (a) => ({ date: a.date, league: a.league, home: a.homeName, away: a.awayName, match: `${a.homeName} – ${a.awayName} du ${jjmm(a.date)}` });
    const deLaCompletude = completude.fait
      ? (completude.alertes ?? []).map((a) => ({ origine: 'completude', ...nomme(a), texte: a.message }))
      : anciennes.filter((l) => l.origine === 'completude');
    r.poserLignes('absente-chez-365', [...duLointain, ...deLaCompletude]);
    if (completude.fait) r.poserLignes('absente-avant-365', (completude.avantDebut ?? []).map((a) => ({ ...nomme(a), s365: a.trouve?.score ?? null, trouve: a.trouve ?? null })));
    const limite = new Date(t - JOURS_PHASE_INCONNUE * 86_400_000).toISOString().slice(0, 10);
    r.poserLignes('phase-inconnue', lignesPhaseInconnue365(r.etat?.lignes?.['phase-inconnue']?.lignes ?? [], phasesInconnues, limite));
    const bilanEspn = p.lecture.bilan();
    const essais = (bilanEspn.lectures ?? []).filter((l) => ['lu', 'erreur', 'ferme'].includes(l.etat));
    const avantMuet = Number(ctx.derniersDetails?.('resultats365')?.espnMuet) || 0;
    const espnMuet = essais.length === 0 ? avantMuet : essais.some((l) => l.etat === 'lu') ? 0 : avantMuet + 1;
    r.poserLignes('espn-muet', espnMuet >= PASSES_ESPN_MUET ? [{ date: jp(new Date(t)), passes: espnMuet }] : []);
    // Relecture Fable I6 (04/12/2026) : l'issue de source365 ne juge que les listes (calendrier365) ; des feuilles de match
    // toutes en échec (erreur, ou 365Scores fermé pendant l'étape) passe après passe ne posaient aucune alerte durable.
    // Comme espn-muet : compté d'une passe à l'autre (details), gardé tel quel quand aucune feuille n'a été tentée.
    const essaisFeuilles = c.feuilles + c.erreursFeuille + c.feuillesFermees;
    const avantFeuilles = Number(ctx.derniersDetails?.('resultats365')?.feuillesMuettes) || 0;
    const feuillesMuettes = essaisFeuilles === 0 ? avantFeuilles : c.feuilles > 0 ? 0 : avantFeuilles + 1;
    r.poserLignes('feuilles-muettes', feuillesMuettes >= PASSES_FEUILLES_MUETTES ? [{ date: jp(new Date(t)), passes: feuillesMuettes }] : []);
    p.feuillesMuettes = feuillesMuettes;
    r.purger();
    p.espnMuet = espnMuet;
    p.bilanEspn = bilanEspn;
  } catch (error) {
    erreurFatale = error;
  } finally {
    try {
      await viderLeTampon();
    } catch (error) {
      erreurFatale ??= error;
    }
    p.clos = r.cloturer();
    try {
      p.brut.enregistrerSante?.();
    } catch {
      // jamais une panne de la passe
    }
  }

  // --- L'alerte controle365 (D.5) : la valeur de C-4 avec les lignes de C-5 (correction refusée, fin différente liée,
  //     conflit de résultat lié) ; les lignes des rencontres passent avant celles de la racine (reprise 1 du lot C-5) ---
  const valeur = r.valeurAlerte(lignesEnPlus);

  const ecrits = c.ecrits.espn + c.ecrits['non-controle'] + c.ecrits.corrige;
  const phrases = [
    `${pluriel(ecrits, 'résultat écrit', 'résultats écrits')} (${c.ecrits.espn} contrôlé${c.ecrits.espn > 1 ? 's' : ''} par ESPN, ${c.ecrits['non-controle']} non contrôlé${c.ecrits['non-controle'] > 1 ? 's' : ''}${c.ecrits.corrige ? `, ${c.ecrits.corrige} corrigé${c.ecrits.corrige > 1 ? 's' : ''} par Pierre` : ''}), ${c.enAttente} en attente de contrôle, ${pluriel(c.dejaConnus, 'déjà connu', 'déjà connus')} ; ${pluriel(c.feuilles, 'feuille lue', 'feuilles lues')}`
  ];
  // Relecture Fable I6 : « plafond de la passe » n'est vrai que si 365Scores n'a pas été fermé pendant l'étape.
  const pourquoiReste = c.feuillesFermees ? (c.feuillesFermees === c.resteALire ? '365Scores fermé pendant la passe' : 'plafond de la passe, ou 365Scores fermé pendant la passe') : 'plafond de la passe';
  if (c.resteALire) phrases.push(`${pluriel(c.resteALire, 'résultat reste', 'résultats restent')} à lire (${pourquoiReste}), lus à la prochaine actualisation`);
  const autres = [];
  if (c.rangeeSeule) autres.push(`${pluriel(c.rangeeSeule, 'rangée écrite seule', 'rangées écrites seules')} (résultat déjà enregistré au même score : gardé tel quel)`);
  if (c.confirmes) autres.push(`${pluriel(c.confirmes, 'non contrôlé confirmé', 'non contrôlés confirmés')} par ESPN`);
  if (c.divergents) autres.push(`${pluriel(c.divergents, 'désaccord', 'désaccords')}`);
  if (c.reprises) autres.push(`${pluriel(c.reprises, 'écriture reprise', 'écritures reprises')} sans feuille`);
  if (c.voisinesManquantes) autres.push(`${pluriel(c.voisinesManquantes, 'match attend', 'matchs attendent')} ses journées voisines (journees-voisines-manquantes)`);
  if (c.remarques['liste-espn-peut-etre-coupee']) autres.push(`liste-espn-peut-etre-coupee : ${c.remarques['liste-espn-peut-etre-coupee']}`);
  if (c.remarques['autre-adversaire-chez-espn']) autres.push(`autre-adversaire-chez-espn : ${c.remarques['autre-adversaire-chez-espn']}`);
  if (c.finDifferente.length) autres.push(`fin-differente-fotmob : ${c.finDifferente.map((f) => `${f.match} (${f.fotmob} / ${f.s365})`).join(', ')}`);
  const refusE1 = Object.entries(c.refusE1);
  if (refusE1.length) autres.push(`refus de l'écrivain : ${refusE1.map(([m, n]) => `${m} ${n}`).join(', ')}`);
  if (c.refusRangee.length) autres.push(`${pluriel(c.refusRangee.length, 'rangée refusée', 'rangées refusées')} par rangee365`);
  if (c.correctionsRefusees.length) autres.push(`${pluriel(c.correctionsRefusees.length, 'correction refusée', 'corrections refusées')} (match attribué)`);
  if (c.sansMeta) autres.push(`${pluriel(c.sansMeta, 'contrôle ESPN remis', 'contrôles ESPN remis')} (meta de la liste absente de la passe)`);
  if (c.sansJournee) autres.push(`${pluriel(c.sansJournee, 'match attend', 'matchs attendent')} la lecture de sa journée`);
  if (c.c8) autres.push(`C8 : ${pluriel(c.c8, 'identité « calendrier » non écrite', 'identités « calendrier » non écrites')}`);
  if (c.erreursFeuille) autres.push(`${pluriel(c.erreursFeuille, 'feuille en échec', 'feuilles en échec')}`);
  if (c.erreursPorte.length) autres.push(`${pluriel(c.erreursPorte.length, 'porte en erreur', 'portes en erreur')}`);
  if (c.conflitsResultats) autres.push(`${pluriel(c.conflitsResultats, 'score refusé', 'scores refusés')} par la fusion des résultats`);
  if (c.ecrituresRefusees) autres.push(`${pluriel(c.ecrituresRefusees, 'résultat mis en attente', 'résultats mis en attente')} après une écriture refusée`);
  if (c.reprisesRejugees) autres.push(`${pluriel(c.reprisesRejugees, 'feuille relue a changé depuis le jugement : rejugée', 'feuilles relues ont changé depuis le jugement : rejugées')}`);
  if (c.nonEcrits) autres.push(`${pluriel(c.nonEcrits, 'écriture non faite', 'écritures non faites')}, reprise${c.nonEcrits > 1 ? 's' : ''} à la passe suivante`);
  if (lointain) autres.push(`lointain : ${lointain.plan?.lointainesDues ? 'J+4 à J+45 lus' : `${lointain.jours?.length ?? 0} journée(s) relue(s)`}${lointain.enEchec?.length ? `, ${lointain.enEchec.length} en échec` : ''}`);
  if (completude) autres.push(completude.fait ? `complétude faite (${completude.appels ?? 0} appel(s))` : `complétude : ${completude.raison ?? 'pas faite'}`);
  if (erreurFatale) autres.push(`passe coupée : ${String(erreurFatale?.message ?? erreurFatale).slice(0, 200)}`);
  const summary = `${phrases.join(' ; ')}.` + (autres.length ? ` ${autres.join(' ; ')}.` : '');
  return {
    status: erreurFatale ? 'error' : c.resteALire || c.enAttente || c.divergents || c.erreursFeuille || c.nonEcrits || refusE1.length || c.refusRangee.length || c.erreursPorte.length || c.ecrituresRefusees ? 'warn' : 'ok', // + refusRangee, erreursPorte, ecrituresRefusees : relecture Fable I2
    summary,
    details: {
      passe: p.id, premiere: p.premiere, compte: c, requetes: { ...p.budget.depense }, plafonds: { ...p.budget.plafonds }, refusBudget: { ...p.budget.refus }, nuit, corrections: corrections ? { lues: corrections.lues, aEcrire: corrections.aEcrire?.length ?? 0, ecartees: corrections.ecartees?.length ?? 0, refusees: corrections.refusees ?? [] } : null,
      lointain: lointain ? { jours: lointain.jours, enEchec: lointain.enEchec } : null, completude: completude ? { fait: completude.fait, raison: completude.raison ?? null, appels: completude.appels ?? 0, introuvables: completude.introuvables?.length ?? 0 } : null,
      ecritureLointain: ecritureLointain ? { merge: ecritureLointain.merge ?? null, mergeError: ecritureLointain.mergeError ?? null } : null, espn: p.bilanEspn ?? null, espnMuet: p.espnMuet ?? 0, feuillesMuettes: p.feuillesMuettes ?? 0, fichier: p.clos ?? null,
      erreur: erreurFatale ? String(erreurFatale?.message ?? erreurFatale).slice(0, 500) : null
    },
    changed: ecrits > 0 || c.reprises > 0 || c.confirmes > 0,
    alert: { key: 'controle365', value: valeur }
  };
}

// ---------------------------------------------------------------------------
// L'étape statistiques365 (lot E2a, 07/12/2026 ; conception E2a v2 § 5, § 6, § 7 ; mesures du 06/12)
// ---------------------------------------------------------------------------
/**
 * Plafonds PROVISOIRES d'E2a (réglés plus tard d'après sante-365.json) : requêtes game/stats par passe, et par jour UTC
 * — le compte du jour se relit dans la santé du client (`parJour[jour].parType.statistiques`). Jamais dans
 * TYPES_C_E1_365 : E2a prend ce qui reste du budget de la passe APRÈS resultats365 (le même budget, `p.budget`).
 * Lot E2a-b (I5) : 20 par passe au départ (au lieu de 60) — un 401, 403 ou 429 reçu sur game/stats ferme le client
 * PARTAGÉ 180 min (client365.js, gelé), résultats et cotes de référence compris ; on montera d'après sante-365.json.
 */
export const STATS_PAR_PASSE_365 = 20;
export const STATS_PAR_JOUR_365 = 300;
/** I5 (lot E2a-b) : la passe a déjà dépensé plus que ce nombre de requêtes de son budget → E2a ne demande rien (« plafond-passe », neutre). */
export const PASSE_CHARGEE_STATS_365 = 100;
/**
 * I3 (lot E2a-b) : âge minimal d'un match, depuis son coup d'envoi, avant toute requête game/stats. Lot E2a-Q7 : 24 h
 * (mesure du 07/12 : sur 45 matchs du 05/12 lus 3 à 5 h après le coup d'envoi puis relus deux jours plus tard, 13 ont
 * une des 9 colonnes retouchée et 12 un tir). Lot E2a-48h : 48 h (mesure du 09/12 : 3 matchs du 06/12 sur 50 changés
 * à 72 h, dont 1 lu à 24 h 20). Seul porteur de ce chiffre : le résumé de l'étape le lit. À 48 h, une réponse n'attend
 * plus ses colonnes manquantes (ATTENTE_COLONNES_365_MS, 24 h, statistiques365.js) : elle s'écrit et le dit.
 */
export const AGE_MIN_STATS_365_MS = 48 * 3_600_000;
/** I2 (b) (lot E2a-b) : marques « vide » / « refus » de suite, sans un seul match écrit dans la passe → arrêt « sans-chiffres ». */
export const MARQUES_SANS_CHIFFRES_365 = 5;
/** § 7 (I5) : passes de suite où E2a se tait (des rangées attendent, aucun chiffre écrit) → alerte durable `stats365`. */
export const PASSES_STATS_MUETTES = 2;
/**
 * § 6 : l'étape s'arrête après ce nombre de pannes de suite, ce qui garde le client partagé de SES 5 pannes de suite.
 * Lot E2a-b (I5) : cela ne vaut que pour les pannes ; un 401, 403 ou 429 ferme le client partagé dès la première.
 * Lot Q6-b (C1, relecture Q6, constat B) : des pannes NEUVES — une rangée déjà en panne à la passe d'avant n'y compte
 * jamais, quel que soit son rang ; la garde du client partagé passe alors aussi par PANNES_CLIENT_STATS_365.
 */
export const PANNES_STATS_DE_SUITE_365 = 2;
/**
 * Lot Q6-b (C1) : la garde du client partagé. Il se ferme à sa `pannesAvantArret`-ième panne de suite (5, client365.js)
 * pour toutes les étapes et les cotes de 365Scores ; les rangées déjà en panne ne comptant plus dans
 * PANNES_STATS_DE_SUITE_365, l'étape s'arrête aussi après ce nombre de pannes du client de suite, durables comprises (une
 * de moins que le client ; seule une réponse lue remet ce compte à zéro, comme pour le client).
 */
export const PANNES_CLIENT_STATS_365 = REGLAGES_365.pannesAvantArret - 1;
/** § 5 : la liste de travail commence au 30/11. */
export const DEBUT_STATS_365 = '2026-11-30';
/** § 7 : une rangée sortie de la liste, ou un pronostic à J+2, est nommée 7 jours ; 20 noms au plus par sorte. */
export const JOURS_NOMMES_STATS_365 = 7;
export const NOMMES_MAX_STATS_365 = 20;
/**
 * § 6 : ce qui arrête l'étape avant la fin de sa liste (codes figés ; textes de l'alerte : ui/src/utils/alerteStats365.js).
 * Lot E2a-b : forme (I2 (a), m1 : des réponses que l'appli ne sait pas lire, sans marque), sans-chiffres (I2 (b)),
 * magasin (m2 : une écriture du magasin a levé).
 */
export const ARRETS_STATS_365 = Object.freeze(['acces-refuse', 'limite', 'arret-du-jour', 'ferme', 'budget', 'pannes', 'plafond-passe', 'plafond-jour', 'forme', 'sans-chiffres', 'magasin']);
/** § 7 : pourquoi une passe s'est tue (`raison` de l'alerte stats365 ; codes figés ; « sans-chiffres » est aussi un arrêt). */
export const RAISONS_STATS_MUETTES_365 = Object.freeze([...ARRETS_STATS_365, 'juste-fini', 'non-ecrites']);

const JOUR_STATS_MS = 86_400_000;
const PLAFONDS_PROPRES_STATS = new Set(['plafond-passe', 'plafond-jour']); // nos plafonds : avant toute requête, jamais une passe « muette »
const ARRETS_SERIEUX_STATS = new Set(['acces-refuse', 'limite', 'arret-du-jour', 'ferme', 'pannes', 'forme', 'sans-chiffres', 'magasin']);
/** I2 (a), m1 (lot E2a-b) : refus de la traduction dont la cause est chez nous (table, côté) : une PANNE, jamais une marque. */
const PANNES_DE_TRADUCTION_365 = new Set(['forme-inconnue', 'camp-inconnu', 'camp-inverse']);
const ARRETS_EN_MOTS_365 = Object.freeze({
  'acces-refuse': '365Scores refuse l’accès (401/403) : plus de statistiques aujourd’hui',
  limite: '365Scores limite les demandes (429) : plus de statistiques aujourd’hui',
  'arret-du-jour': 'statistiques arrêtées pour la journée après un refus de 365Scores',
  ferme: 'client 365Scores fermé',
  budget: 'budget de la passe épuisé après les résultats',
  pannes: `${PANNES_STATS_DE_SUITE_365} pannes de suite`,
  'plafond-passe': `plafond de ${STATS_PAR_PASSE_365} requêtes par passe`,
  'plafond-jour': `plafond de ${STATS_PAR_JOUR_365} requêtes par jour`,
  forme: `${PANNES_STATS_DE_SUITE_365} réponses de suite que l’appli ne sait pas lire (libellé, club ou côté inattendu) : aucune marque posée`,
  'sans-chiffres': `${MARQUES_SANS_CHIFFRES_365} réponses de suite sans chiffres (vides ou refusées), aucun match écrit : relevé arrêté pour cette passe`,
  magasin: 'le magasin n’a pas pu écrire (base occupée ?) : arrêt propre, rien d’écrit à moitié'
});
/** Les mots d'un arrêt ; « plafond-passe » posé avant toute requête parce que la passe est déjà chargée (I5) a les siens. */
const arretEnMots365 = (arret) => (arret?.nature === 'passe-chargee'
  ? `passe déjà chargée : ${arret.depense} requêtes avant les statistiques, plus de ${PASSE_CHARGEE_STATS_365}`
  : ARRETS_EN_MOTS_365[arret?.raison] ?? null);
const FAMILLES_365 = new Map(COLONNES_365.map((l) => [l.colonne, l.famille]));
const libelleStats365 = (r) => `${r.home_name ?? '?'} – ${r.away_name ?? '?'} (${r.league ?? '?'}, ${jjmm(r.date)})`;
const objetDuLien365 = (r) => ({ league: r.league, date: r.date, home: { teamId: r.home_id ?? null }, away: { teamId: r.away_id ?? null }, source_ref: r.source_ref, gameId: r.gameId });
const instantDuMatch365 = (r) => {
  const k = Date.parse(r.kickoff);
  return Number.isFinite(k) ? k : Date.parse(`${r.date}T00:00:00Z`);
};
const nommer365 = (rangees) => rangees.slice(0, NOMMES_MAX_STATS_365).map((r) => ({ match: libelleStats365(r), source_ref: r.source_ref, date: r.date, marque: r.marque ? { etat: r.marque.etat ?? null, motif: r.marque.motif ?? null, essais: r.marque.essais ?? null } : null }));
const nomsEnClair365 = (rangees) => rangees.slice(0, 5).map(libelleStats365).join(', ') + (rangees.length > 5 ? ` et ${rangees.length - 5} autre${rangees.length - 5 > 1 ? 's' : ''}` : '');

/** Le compteur « statistiques muettes » (§ 7) : 'ecrit' ou 'rien-a-faire' → remis à zéro ; 'muette' → +1 ; 'neutre' → tel quel. */
export function suiteStats365(avant, issue, raison, maintenantIso) {
  if (issue === 'ecrit' || issue === 'rien-a-faire') return { passes: 0, depuis: null, raison: null };
  const c = { passes: Number(avant?.passes) || 0, depuis: avant?.depuis ?? null, raison: avant?.raison ?? null };
  if (issue === 'muette') {
    c.passes += 1;
    c.depuis ??= maintenantIso;
    c.raison = raison;
  }
  return c;
}

/**
 * L'étape (§ 6) : la liste de travail lue en base (§ 5), les rangées liées à un pari ou à un pronostic gelé d'abord ;
 * une requête game/stats par match, par le client DE LA PASSE (jamais p.brut) ; chaque issue écrite tout de suite
 * (completerStatistiques365, un match à la fois). L'étape n'appelle jamais enregistrerSante() (le client écrit sa santé).
 * Pannes : aucune marque ; arrêt au premier « ferme », « budget », 401, 403, 429 (ces trois-là : plus d'E2a ce jour
 * UTC), ou après 2 pannes de suite (seule une réponse lue remet ce compte à zéro, comme pour le client). Lot Q6-b (C1) :
 * 2 pannes NEUVES de suite (une rangée déjà en panne à la passe d'avant n'y compte jamais), ou 4 pannes du client de
 * suite, durables comprises (PANNES_CLIENT_STATS_365 : la garde du client partagé, qui se ferme à sa 5e).
 * Lot E2a-b (relecture du code E2a, 07/12) :
 *  - I2 : un refus de la traduction dont la cause est chez nous (forme-inconnue, camp-inconnu, camp-inverse) est une
 *    PANNE (aucune marque, arrêt « forme » à 2 de suite) ; 5 marques « vide » / « refus » de suite sans un seul match
 *    écrit dans la passe → arrêt « sans-chiffres », la suite sans marque ; une liste vide ne remet le compteur des
 *    passes muettes à zéro que si plus rien n'attend (ou s'il était déjà à zéro) : sinon « neutre ».
 *  - I3 : aucune requête pour un match de moins de AGE_MIN_STATS_365_MS depuis son coup d'envoi (« attendre », aucune
 *    marque) ; une passe dont tous les candidats sont trop jeunes est « neutre ».
 *  - I4 : m12 retiré (`hasStats` n'est jamais faux dans les listes gardées : mesure du 07/12, lot-E2a-b.md).
 *  - I5 : rien n'est demandé si la passe a déjà dépensé plus de PASSE_CHARGEE_STATS_365 requêtes (« plafond-passe »).
 *  - I8 : les pronostics gelés à J+2 restent nommés, mais ne mettent l'étape en « warn » que pour des rangées déjà
 *    essayées sans succès et encore récupérables.
 *  - m2 : une erreur du magasin à l'écriture arrête l'étape proprement (« magasin »), compteurs gardés.
 *  - m3 : « budget » sans aucune requête d'E2a → « neutre ».
 * Lot Q6 (13/12/2026, révision 2 : les attendus de 365Scores ; décisions D5, D6 de la consigne) :
 *  - D5, la file : rang 1, les rangées sans chiffres liées à un pari ou à un pronostic gelé ; rang 2, les autres rangées
 *    sans chiffres ; rang 3, les relectures (des chiffres d'une révision plus ancienne : estRelecture365), du plus récent
 *    au plus ancien, seulement dans les compétitions où l'étape a déjà écrit un expected_goals de 365Scores (magasin.avecXg,
 *    UNE requête par passe, et seulement s'il y a des relectures à ranger) et jamais dans une compétition exclue
 *    (relecturePermise365). Une relecture n'est jamais liée ni prioritaire. Les rangées en panne à la passe d'avant vont
 *    en fin de LEUR rang (une rangée sans chiffres ne passe jamais derrière les relectures). Lot Q6-b (C1) : elles ne
 *    comptent plus dans les pannes de suite (deux d'entre elles bloquaient toutes les relectures, à chaque passe).
 *  - Une relecture n'écrit que les colonnes neuves (l'écrivain) : ses colonnes manquantes ou illisibles d'une révision
 *    déjà écrite ne sont ni comptées ni dites. Une relecture sans valeur neuve devient « vide » rien-de-neuf (l'écrivain,
 *    m4) : ni « vide » compté, ni marque de suite.
 *  - Les relectures seules (aucune rangée sans chiffres demandée) ne rendent jamais une passe « muette » ni « ecrit » :
 *    les chiffres des paris sont déjà là ; seuls un arrêt sérieux ou un refus de l'écrivain comptent. Inversement, des
 *    xG relus et écrits ne cachent jamais des rangées neuves restées sans chiffres (« ecrit » = une rangée neuve écrite).
 */
async function lancerStatistiques365(ctx, deps) {
  const p = await etatDeLaPasse365(ctx, deps);
  const t0 = deps.maintenant();
  const maintenantIso = new Date(t0).toISOString();
  const avant = ctx.derniersDetails?.('statistiques365') ?? null;
  const magasin = await deps.statistiques365(p.database);
  const revision = REVISION_365;
  const jourDuClient = () => {
    try {
      return p.client.etat?.()?.jourUtc ?? maintenantIso.slice(0, 10);
    } catch {
      return maintenantIso.slice(0, 10);
    }
  };
  const jourUtc = jourDuClient();
  const faitsDuJour = () => {
    try {
      return Number(p.client.sante?.()?.parJour?.[jourDuClient()]?.parType?.statistiques) || 0;
    } catch {
      return 0;
    }
  };
  const faitsAuDebut = faitsDuJour();
  const c = {
    candidats: 0, prioritaires: 0, traites: 0, reste: 0, ecrits: 0, colonnes: 0, exclues: 0, marquesSansChiffre: 0, vides: 0, refus: 0, attendre: 0,
    tropJeunes: 0, incompletes: 0, ecritsIncomplets: 0, pannes: 0, formes: 0, nonRelues: 0, identifiantsIllisibles: 0, refusEcrivain: 0, illisibles: 0,
    // Lot Q6 : la file des relectures (D5) et ce que l'écrivain rend en plus (m4, m6, attendus).
    relectures: 0, relecturesHorsFile: 0, relecturesLues: 0, ecritsNeufs: 0, rienDeNeuf: 0, gardees: 0, attendus: 0,
    // Lot Q6-b : les revenantes (C2 : en file, demandées) ; les matchs dont l'expected_goals est écrit (C5).
    revenantes: 0, revenantesLues: 0, xg: 0
  };
  const motifs = {};
  const formes = {}; // I2 (a) : les refus de la traduction comptés en panne, par motif
  const manquantesParFamille = {}; // I3 : les colonnes toujours publiées restées NULL dans un match écrit
  const refusEcrivain = [];
  const illisibles = [];
  const enPanne = [];
  let erreurLiens = null;
  let erreurBilan = null;
  let erreurMagasin = null;
  let erreurAvecXg = null; // lot Q6 (D5) : la liste des compétitions avec xG illisible → aucune relecture à cette passe
  let avecXg = null; // lot Q6 (D5) : les compétitions lues (null : pas demandées, aucune relecture à ranger)
  let demandesNeuves = 0; // lot Q6 : requêtes pour des rangées sans chiffres (rangs 1 et 2)
  // I5 (lot E2a-b) : ce que la passe a déjà dépensé de son budget (calendrier, résultats) avant cette étape.
  const depenseAvant = Number(p.budget?.depense?.total) || 0;

  // --- 1. La liste de travail (§ 5) ; ses prioritaires : les rangées liées à un pari ou à un pronostic gelé ---
  const liens = new Map(); // source_ref → { paris, pronostics }
  const lier = async (rangees) => {
    let n = 0;
    for (const r of rangees) {
      if (liens.has(r.source_ref)) continue;
      let l = { paris: [], pronostics: [] };
      try {
        l = p.liens?.liensDe?.(objetDuLien365(r)) ?? l;
      } catch (error) {
        erreurLiens ??= String(error?.message ?? error).slice(0, 200);
      }
      liens.set(r.source_ref, l);
      if (++n % 25 === 0) await new Promise((fin) => setImmediate(fin)); // la passe ne bloque pas le serveur
    }
  };
  const lie = (r) => {
    const l = liens.get(r.source_ref);
    return Boolean(l && (l.paris?.length || l.pronostics?.length));
  };
  // Lot Q6 (D5) : une relecture (des chiffres d'une révision plus ancienne) n'est jamais liée ni prioritaire.
  const relecture = (r) => estRelecture365(r.marque, { revision });
  const tous = magasin.liste({ revision, depuis: DEBUT_STATS_365, maintenant: t0, limite: null, prioritaires: [] });
  await lier(tous.filter((r) => !relecture(r)));
  const prioritaires = tous.filter((r) => !relecture(r) && lie(r)).map((r) => r.match_key);
  const lue = prioritaires.length ? magasin.liste({ revision, depuis: DEBUT_STATS_365, maintenant: t0, limite: null, prioritaires }) : tous;
  const neuves = lue.filter((r) => !relecture(r)); // rangs 1 et 2, dans l'ordre de la liste (prioritaires d'abord)
  let relectures = lue.filter(relecture); // rang 3, du plus récent au plus ancien (l'ordre de la liste)
  if (relectures.length) {
    // D5 : UNE requête par passe, et seulement ici. Illisible ou absente → aucune relecture à cette passe, et c'est dit.
    const revisionAttendus = revisionDesAttendus365({ revision });
    let competitions = [];
    if (revisionAttendus !== null) {
      try {
        if (typeof magasin.avecXg !== 'function') throw new Error('magasin sans liste des compétitions avec xG');
        const l = magasin.avecXg({ depuis: DEBUT_STATS_365, revision: revisionAttendus });
        if (!Array.isArray(l)) throw new Error('liste des compétitions avec xG illisible');
        competitions = l.filter((x) => typeof x === 'string');
      } catch (error) {
        erreurAvecXg = String(error?.message ?? error).slice(0, 200);
      }
    }
    avecXg = competitions;
    const enFile = new Set(competitions.filter((league) => relecturePermise365(league, { revision })));
    const gardees = relectures.filter((r) => enFile.has(r.league));
    c.relecturesHorsFile = relectures.length - gardees.length;
    relectures = gardees;
  }
  // Une rangée en panne à la passe d'avant passe en fin de SON groupe (rangs 1 et 2, puis rang 3) : une rangée sans
  // chiffres ne passe jamais derrière les relectures (lot Q6, D5). Lot Q6-b (C1, constat B) : rangées ainsi, deux matchs
  // en panne durable venaient juste avant les relectures et arrêtaient l'étape à chaque passe ; une rangée déjà en panne
  // à la passe d'avant ne compte donc plus dans les pannes de suite (`panneNeuve`, la boucle plus bas).
  const panneAvant = new Set(Array.isArray(avant?.enPanne) ? avant.enPanne : []);
  const panneEnFin = (l) => (panneAvant.size ? [...l.filter((r) => !panneAvant.has(r.source_ref)), ...l.filter((r) => panneAvant.has(r.source_ref))] : l);
  // Lot Q6-b (C2 a, constat C) : dans son rang (1 : liée à un pari ou à un pronostic gelé ; 2 : les autres), une
  // « vide » / « refus » d'une révision plus ancienne qui revient (I2 (d), estRevenante365) passe après les autres
  // rangées sans chiffres (sans marque, ou marquées sous la révision en cours) ; les pannes restent en fin de groupe.
  const revenante = (r) => estRevenante365(r.marque, { revision });
  const rangUn = new Set(prioritaires);
  const revenantesEnFin = (l) => [...l.filter((r) => !revenante(r)), ...l.filter(revenante)];
  const sansChiffres = [...revenantesEnFin(neuves.filter((r) => rangUn.has(r.match_key))), ...revenantesEnFin(neuves.filter((r) => !rangUn.has(r.match_key)))];
  const liste = [...panneEnFin(sansChiffres), ...panneEnFin(relectures)];
  c.candidats = liste.length;
  c.prioritaires = prioritaires.length;
  c.relectures = relectures.length;
  c.revenantes = sansChiffres.filter(revenante).length;

  // --- 2. Une requête par match ; chaque issue écrite tout de suite (lot E2a-b, I4 : m12 retiré) ---
  let arret = avant?.arretDuJour?.jour === jourUtc ? { raison: 'arret-du-jour', nature: avant.arretDuJour.nature ?? null, statut: avant.arretDuJour.statut ?? null } : null;
  let arretDuJour = arret ? avant.arretDuJour : null;
  // I5 : une passe déjà chargée (plus de PASSE_CHARGEE_STATS_365 requêtes avant cette étape) ne demande rien.
  if (!arret && depenseAvant > PASSE_CHARGEE_STATS_365) arret = { raison: 'plafond-passe', nature: 'passe-chargee', statut: null, depense: depenseAvant };
  let pannesDeSuite = 0;
  // Lot Q6-b (C1) : seule une panne NEUVE compte dans `pannesDeSuite` (une rangée déjà en panne à la passe d'avant,
  // quel que soit son rang, n'y compte jamais) ; toute panne du client compte dans `pannesClientDeSuite` (la garde du
  // client partagé, PANNES_CLIENT_STATS_365), remis à zéro par une réponse lue.
  const panneNeuve = (r) => !panneAvant.has(r.source_ref);
  let pannesClientDeSuite = 0;
  let marquesDeSuite = 0; // I2 (b) : marques « vide » / « refus » de suite
  let requetes = 0;
  /**
   * Une issue marquée tout de suite (un match à la fois). m2 : une erreur du magasin (verrou tenu plus de 15 s, base
   * illisible) ne sort plus de l'étape : aucune marque, le message gardé, rend false (l'appelant s'arrête proprement).
   */
  const marquer = (r, { etat, motif, colonnes = null, illis = [], manquantes = [] }) => {
    const le = new Date(deps.maintenant()).toISOString();
    const marque = marqueStatistiques365({ etat, motif, avant: r.marque, le, gameId: r.gameId, revision });
    let b;
    try {
      b = magasin.completer([{ source_ref: r.source_ref, match_key: r.match_key, gameId: r.gameId, revision, marque, ...(colonnes ? { colonnes } : {}) }], { maintenant: le });
    } catch (error) {
      erreurMagasin = { match: libelleStats365(r), source_ref: r.source_ref, message: String(error?.message ?? error).slice(0, 200) };
      return false;
    }
    c.ecrits += Number(b?.ecrits) || 0;
    if (!relecture(r)) c.ecritsNeufs += Number(b?.ecrits) || 0; // lot Q6 : « ecrit » = une rangée sans chiffres écrite
    c.colonnes += Number(b?.colonnes) || 0;
    c.exclues += Number(b?.exclues) || 0;
    c.marquesSansChiffre += Number(b?.marques) || 0;
    // Lot Q6 : m4 (relecture sans valeur neuve : « vide » rien-de-neuf posé par l'écrivain, jamais compté « vide »),
    // m6 (valeurs déjà écrites gardées), matchs dont un attendu est écrit.
    c.rienDeNeuf += Number(b?.rienDeNeuf) || 0;
    c.gardees += Number(b?.gardees) || 0;
    c.attendus += Number(b?.attendus) || 0;
    c.xg += Number(b?.xg) || 0; // lot Q6-b (C5) : les matchs dont l'expected_goals est écrit (l'xA seul n'y compte pas)
    const refuse = Array.isArray(b?.refus) ? b.refus : [];
    for (const x of refuse) {
      c.refusEcrivain += 1;
      if (refusEcrivain.length < NOMMES_MAX_STATS_365) refusEcrivain.push({ match: libelleStats365(r), source_ref: r.source_ref, motif: x?.motif ?? null, detail: x?.detail ?? null });
    }
    if (!refuse.length) {
      if (etat === 'vide') c.vides += 1;
      if (etat === 'refus') c.refus += 1;
      if (motif) motifs[motif] = (motifs[motif] ?? 0) + 1;
      // Lot Q6-b (C2 b) : la nouvelle marque d'une revenante ne compte pas dans l'arrêt « sans-chiffres ».
      if ((etat === 'vide' || etat === 'refus') && !revenante(r)) marquesDeSuite += 1;
    }
    if (Number(b?.ecrits) > 0) {
      marquesDeSuite = 0;
      // I3 : écrit malgré des colonnes toujours publiées restées NULL (match de plus de 24 h) : compté et dit.
      if (manquantes.length) {
        c.ecritsIncomplets += 1;
        for (const colonne of new Set(manquantes.map((x) => x.colonne))) {
          const f = FAMILLES_365.get(colonne) ?? colonne;
          manquantesParFamille[f] = (manquantesParFamille[f] ?? 0) + 1;
        }
      }
    }
    for (const x of illis) {
      c.illisibles += 1;
      if (illisibles.length < NOMMES_MAX_STATS_365) illisibles.push({ match: libelleStats365(r), ...x });
    }
    return true;
  };
  let i = 0;
  for (; i < liste.length && !arret; i++) {
    const r = liste[i];
    if (!aReprendre365(r.marque, { revision, maintenant: t0 })) {
      c.nonRelues += 1; // la marque côté étape : jamais de redemande avant 24 h, jamais après 2 essais
      continue;
    }
    if (!Number.isInteger(r.gameId) || r.gameId <= 0) {
      c.identifiantsIllisibles += 1;
      continue;
    }
    // I3 : trop jeune (moins de AGE_MIN_STATS_365_MS depuis le coup d'envoi) : aucune requête, aucune marque.
    const age = t0 - instantDuMatch365(r);
    if (age < AGE_MIN_STATS_365_MS) {
      c.attendre += 1;
      c.tropJeunes += 1;
      continue;
    }
    if (requetes + COUT_MAX_365.statistiques > STATS_PAR_PASSE_365) {
      arret = { raison: 'plafond-passe', nature: null, statut: null };
      break;
    }
    if (faitsDuJour() + COUT_MAX_365.statistiques > STATS_PAR_JOUR_365) {
      arret = { raison: 'plafond-jour', nature: null, statut: null };
      break;
    }
    let lu;
    let aMarquer = null;
    if (relecture(r)) c.relecturesLues += 1;
    else if (revenante(r)) c.revenantesLues += 1; // lot Q6-b (C2 c) : ni une rangée neuve, ni une relecture
    else demandesNeuves += 1;
    try {
      lu = await p.client.statistiques(r.gameId);
      requetes += Number(lu?.requetes) || 0;
      pannesClientDeSuite = 0; // lot Q6-b (C1) : une réponse lue, comme le client (noterReussite)
    } catch (error) {
      requetes += Number(error?.requetes) || 0;
      if (!(error instanceof Erreur365)) throw error; // un bogue : sansPerteSurException365 garde les détails d'avant
      const nature = error.nature;
      if (FERMANTES.has(nature)) {
        arret = { raison: nature, nature, statut: error.statut ?? null };
        arretDuJour = { jour: jourUtc, nature, statut: error.statut ?? null, le: maintenantIso };
        break;
      }
      if (nature === 'ferme' || nature === 'budget') {
        arret = { raison: nature, nature, statut: null };
        break;
      }
      if (nature === 'vide') aMarquer = { etat: 'vide', motif: 'sans-statistiques' };
      else if (nature === 'introuvable') aMarquer = { etat: 'refus', motif: 'introuvable' };
      else if (nature === 'parametre') aMarquer = { etat: 'refus', motif: 'identifiant-illisible' };
      else {
        c.pannes += 1; // serveur, reseau, illisible, refus, forme, autre : aucune marque
        if (panneNeuve(r)) pannesDeSuite += 1; // lot Q6-b (C1)
        pannesClientDeSuite += 1;
        if (enPanne.length < 50) enPanne.push(r.source_ref);
        if (pannesDeSuite >= PANNES_STATS_DE_SUITE_365 || pannesClientDeSuite >= PANNES_CLIENT_STATS_365) {
          arret = { raison: 'pannes', nature, statut: error.statut ?? null };
          i += 1;
          break;
        }
        continue;
      }
    }
    if (!aMarquer) {
      // m1 : le score de la rangée recoupe le côté, sauf « corrige » (score de Pierre) et tirs au but.
      const scoreDeLaRangee = r.controle === 'corrige' || r.reason === 'afterpenalties' ? null : { home: r.home_goals ?? null, away: r.away_goals ?? null };
      const t = traduireStatistiques365(lu?.donnees, { gameId: r.gameId, revision, finDeLaRangee: r.reason ?? null, ageMs: age, scoreDeLaRangee });
      if (t.etat === 'refus' && PANNES_DE_TRADUCTION_365.has(t.motif)) {
        // I2 (a) : la cause est chez nous (table, côté) : une PANNE, jamais une marque (rien de fermé pour toujours).
        c.pannes += 1;
        c.formes += 1;
        formes[t.motif] = (formes[t.motif] ?? 0) + 1;
        if (panneNeuve(r)) pannesDeSuite += 1; // lot Q6-b (C1)
        if (enPanne.length < 50) enPanne.push(r.source_ref);
        if (pannesDeSuite >= PANNES_STATS_DE_SUITE_365) {
          arret = { raison: 'forme', nature: t.motif, statut: null, detail: String(t.detail ?? '').slice(0, 200) };
          i += 1;
          break;
        }
        continue;
      }
      pannesDeSuite = 0;
      if (t.etat === 'attendre') {
        c.attendre += 1; // « justEnded », « Just Ended », colonnes manquantes avant 24 h : relu plus tard, sans marque
        if (t.motif === 'colonnes-manquantes') c.incompletes += 1;
        continue;
      }
      // Lot Q6 : une relecture n'écrit que ses colonnes neuves (colonnesAEcrire365, la règle de l'écrivain) : les colonnes
      // manquantes ou illisibles d'une révision déjà écrite ne sont ni comptées ni dites.
      const neuvesIci = relecture(r) ? new Set(colonnesAEcrire365({ revision, avant: revisionEcrite365(r.marque), league: r.league ?? null }).ecrire) : null;
      const utile = (x) => !neuvesIci || neuvesIci.has(x?.colonne);
      aMarquer = {
        etat: t.etat, motif: t.motif, colonnes: t.etat === 'ecrit' ? { home: t.home, away: t.away } : null,
        illis: (Array.isArray(t.illisibles) ? t.illisibles : []).filter(utile), manquantes: (Array.isArray(t.manquantes) ? t.manquantes : []).filter(utile)
      };
    }
    if (!marquer(r, aMarquer)) {
      arret = { raison: 'magasin', nature: null, statut: null }; // m2 : cette rangée sans marque, relue à la passe suivante
      break;
    }
    if (marquesDeSuite >= MARQUES_SANS_CHIFFRES_365 && c.ecrits === 0) {
      arret = { raison: 'sans-chiffres', nature: null, statut: null }; // I2 (b) : la suite reste sans marque
      i += 1;
      break;
    }
  }
  c.traites = i;
  c.reste = liste.length - i;

  // --- 4. Le bilan nomme les rangées (§ 7) ---
  let sans = [];
  try {
    sans = magasin.sans({ depuis: DEBUT_STATS_365 });
  } catch (error) {
    erreurBilan = String(error?.message ?? error).slice(0, 200);
  }
  const depuisNommes = t0 - JOURS_NOMMES_STATS_365 * JOUR_STATS_MS;
  const jourJ2 = new Date(t0 - 2 * JOUR_STATS_MS).toISOString().slice(0, 10);
  const jourJ2Debut = new Date(t0 - (2 + JOURS_NOMMES_STATS_365) * JOUR_STATS_MS).toISOString().slice(0, 10);
  // Définitive : « vide » ou « refus » qui ne reviendra plus (2 essais sous la révision en cours ; I2 (d) : une marque
  // d'une révision plus ancienne revient, elle n'est donc pas définitive).
  const definitive = (m) => Boolean(m) && (m.etat === 'vide' || m.etat === 'refus') && Number(m.essais) >= ESSAIS_MAX_STATS_365 && !aReprendre365(m, { revision, maintenant: t0 });
  // Lot E2a-48b (09/12) : « due » = l'âge où la boucle la demande (AGE_MIN_STATS_365_MS, comme « trop jeune » plus haut).
  // Le bilan ne nomme que des rangées dues : avec l'ancien seuil de 24 h (JOUR_STATS_MS), chaque passe aurait nommé
  // environ un jour de matchs qui attendent seulement leur âge.
  const due = (r) => t0 - instantDuMatch365(r) >= AGE_MIN_STATS_365_MS;
  const sansMarque = sans.filter((r) => !r.marque && due(r));
  const sorties = sans.filter((r) => definitive(r.marque) && Date.parse(r.marque.le) >= depuisNommes);
  const aJ2 = sans.filter((r) => typeof r.date === 'string' && r.date <= jourJ2 && r.date > jourJ2Debut && due(r));
  await lier(aJ2);
  const pronosticsJ2 = aJ2.filter((r) => (liens.get(r.source_ref)?.pronostics?.length ?? 0) > 0);
  // I8 (lot E2a-b) : tous restent nommés, mais seuls pèsent sur le statut ceux déjà essayés sans succès et encore
  // récupérables (ni sans marque — pas encore atteints, l'arriéré —, ni définitifs — déjà dans « sorties »).
  const pronosticsJ2Pesants = pronosticsJ2.filter((r) => Boolean(r.marque) && !definitive(r.marque));
  const enAttente = sans.filter((r) => !definitive(r.marque)).length;

  // --- 5. Le compteur « statistiques muettes » et l'alerte stats365 (§ 7) ---
  const compteurAvant = Number(avant?.muettes?.passes) || 0;
  // Lot Q6 : « ecrit » = une rangée SANS chiffres écrite (des xG relus et écrits ne cachent jamais des rangées neuves
  // restées sans chiffres).
  const issue = c.ecritsNeufs > 0 ? 'ecrit'
    // I2 (c) : une liste vide ne remet à zéro que si plus rien n'attend, ou si le compteur l'était déjà ; sinon « neutre »
    // (compteur et alerte gardés : des rangées marquées pendant un incident attendent leurs 24 h).
    : liste.length === 0 ? ((enAttente === 0 && !erreurBilan) || compteurAvant === 0 ? 'rien-a-faire' : 'neutre')
    // Lot Q6-b (C9, constat M) : des relectures seules (aucune rangée sans chiffres dans la liste) quand plus rien n'attend
    // (enAttente 0, bilan lu), sans arrêt sérieux ni refus de l'écrivain : « rien-a-faire », comme la liste vide d'avant le
    // lot Q6 (l'alerte part « quand plus rien n'attend », alerteStats365.js). Un arrêt sérieux reste « muette » (Q14 c).
    : sansChiffres.length === 0 && enAttente === 0 && !erreurBilan && !(arret && ARRETS_SERIEUX_STATS.has(arret.raison)) && !c.refusEcrivain ? 'rien-a-faire'
    // Nos plafonds, et le budget de la passe pris par les résultats (m3), sans aucune requête d'E2a : ni +1 ni remise à zéro.
    : arret && (PLAFONDS_PROPRES_STATS.has(arret.raison) || arret.raison === 'budget') && requetes === 0 ? 'neutre'
    // I3 (et m9 pour ce cas seul) : tous les candidats trop jeunes, sans arrêt : « neutre », jamais « muette ».
    : !arret && c.tropJeunes > 0 && c.tropJeunes === liste.length ? 'neutre'
    // Lot Q6 (D5) : des relectures seules (aucune rangée sans chiffres demandée) : « neutre » (les chiffres des paris sont
    // déjà là), sauf rien d'écrit ET un arrêt sérieux ou un refus de l'écrivain (une panne qui toucherait aussi les neuves).
    // Lot Q6-b (C2 c) : de même des revenantes (« vide » / « refus » d'une révision plus ancienne, I2 (d)), seules ou avec
    // des relectures : lues sans rien d'écrit, elles ne font jamais une passe « muette ».
    : demandesNeuves === 0 && (c.relecturesLues > 0 || c.revenantesLues > 0) && (c.ecrits > 0 || (!(arret && ARRETS_SERIEUX_STATS.has(arret.raison)) && !c.refusEcrivain)) ? 'neutre'
    : 'muette';
  const raison = arret && !PLAFONDS_PROPRES_STATS.has(arret.raison) ? arret.raison
    : c.refusEcrivain && !c.vides && !c.refus ? 'non-ecrites'
    // Lot Q6-b (C1) : les pannes durables ne font plus d'arrêt ; une passe qui se tait sans arrêt et dont les seuls échecs
    // sont des pannes se tait pour ces pannes (« forme » si toutes viennent de la traduction), jamais « sans-chiffres ».
    : c.pannes && !c.vides && !c.refus ? (c.formes === c.pannes ? 'forme' : 'pannes')
    : c.attendre && !c.vides && !c.refus ? 'juste-fini'
    : 'sans-chiffres';
  const muettes = suiteStats365(avant?.muettes, issue, raison, maintenantIso);
  const valeur = muettes.passes >= PASSES_STATS_MUETTES
    ? { depuis: muettes.depuis, passes: muettes.passes, raison: muettes.raison, enAttente, pronosticsJ2: pronosticsJ2.length, updatedAt: maintenantIso }
    : null;

  // --- 6. Le résumé ---
  const phrases = [`${pluriel(c.ecrits, 'match complété', 'matchs complétés')} (${pluriel(c.colonnes, 'chiffre écrit', 'chiffres écrits')})`];
  // Lot Q6 ; lot Q6-b (C5, constat O) : seuls les matchs dont l'expected_goals est écrit (un xA seul n'est pas « ses xG »).
  if (c.xg) phrases.push(`${pluriel(c.xg, 'match avec ses xG', 'matchs avec leurs xG')} de 365Scores`);
  if (c.vides) phrases.push(`${pluriel(c.vides, 'match sans statistiques', 'matchs sans statistiques')} chez 365Scores`);
  if (c.refus) phrases.push(`${pluriel(c.refus, 'réponse refusée', 'réponses refusées')}`);
  phrases.push(`${pluriel(requetes, 'requête', 'requêtes')} (${STATS_PAR_PASSE_365} au plus par passe ; ${faitsDuJour()} sur ${STATS_PAR_JOUR_365} aujourd’hui)`);
  const autres = [];
  const motsDeLArret = arretEnMots365(arret);
  if (c.reste) autres.push(`${pluriel(c.reste, 'match reste', 'matchs restent')} à lire (${motsDeLArret ?? 'fin de liste'}), lus aux passes suivantes`);
  else if (arret && ARRETS_SERIEUX_STATS.has(arret.raison)) autres.push(motsDeLArret);
  if (erreurMagasin) autres.push(`magasin : ${erreurMagasin.message} (${erreurMagasin.match})`);
  if (c.prioritaires) autres.push(`${pluriel(c.prioritaires, 'match lié', 'matchs liés')} à un pari ou à un pronostic gelé, lu${c.prioritaires > 1 ? 's' : ''} d’abord`);
  const justeFinis = c.attendre - c.tropJeunes - c.incompletes;
  if (c.tropJeunes) autres.push(`${pluriel(c.tropJeunes, 'match commencé', 'matchs commencés')} il y a moins de ${AGE_MIN_STATS_365_MS / 3_600_000} h : aucune requête, lu${c.tropJeunes > 1 ? 's' : ''} plus tard`);
  if (justeFinis > 0) autres.push(`${pluriel(justeFinis, 'match tout juste fini', 'matchs tout juste finis')}, relu${justeFinis > 1 ? 's' : ''} à la passe suivante`);
  if (c.incompletes) autres.push(`${pluriel(c.incompletes, 'réponse sans toutes ses statistiques', 'réponses sans toutes leurs statistiques')} (match de moins de 24 h), relue${c.incompletes > 1 ? 's' : ''} plus tard`);
  if (c.pannes) autres.push(`${pluriel(c.pannes, 'panne', 'pannes')} (aucune marque : relu${c.pannes > 1 ? 's' : ''} à la passe suivante)`);
  const lesFormes = Object.entries(formes);
  if (lesFormes.length) autres.push(`dont ${pluriel(c.formes, 'réponse que l’appli ne sait pas lire', 'réponses que l’appli ne sait pas lire')} (${lesFormes.map(([m, n]) => `${m} ${n}`).join(', ')})`);
  const lesMotifs = Object.entries(motifs);
  if (lesMotifs.length) autres.push(`motifs : ${lesMotifs.map(([m, n]) => `${m} ${n}`).join(', ')}`);
  const lesManquantes = Object.entries(manquantesParFamille);
  if (c.ecritsIncomplets) autres.push(`${pluriel(c.ecritsIncomplets, 'match écrit', 'matchs écrits')} sans ${lesManquantes.map(([f, n]) => `${f} (${n})`).join(', ')}`);
  if (c.illisibles) autres.push(`${pluriel(c.illisibles, 'valeur illisible laissée vide', 'valeurs illisibles laissées vides')}`);
  if (c.exclues) autres.push(`${pluriel(c.exclues, 'colonne exclue', 'colonnes exclues')} pour leur compétition`);
  // Lot Q6 : la file des relectures (D5), les relectures sans xG neuf (m4), les valeurs déjà écrites gardées (m6).
  const relusEcrits = c.ecrits - c.ecritsNeufs;
  if (c.relectures) autres.push(`relecture des xG : ${pluriel(c.relecturesLues, 'match relu', 'matchs relus')} sur ${c.relectures} en file${relusEcrits > 0 ? `, ${pluriel(relusEcrits, 'complété', 'complétés')}` : ''}`);
  if (c.rienDeNeuf) autres.push(`${pluriel(c.rienDeNeuf, 'relecture sans xG neuf', 'relectures sans xG neuf')} (chiffres déjà écrits gardés ; relu${c.rienDeNeuf > 1 ? 's' : ''} une fois le lendemain)`);
  if (c.gardees) autres.push(`${pluriel(c.gardees, 'valeur déjà écrite gardée', 'valeurs déjà écrites gardées')} (un chiffre n’en remplace jamais un autre)`);
  if (erreurAvecXg) autres.push(`relecture des xG sautée : ${erreurAvecXg}`);
  if (c.refusEcrivain) autres.push(`${pluriel(c.refusEcrivain, 'écriture refusée', 'écritures refusées')} par le magasin (${refusEcrivain.map((x) => x.motif).filter(Boolean).slice(0, 3).join(', ')})`);
  if (sansMarque.length) autres.push(`${pluriel(sansMarque.length, 'match sans statistiques ni marque', 'matchs sans statistiques ni marque')} depuis plus de ${AGE_MIN_STATS_365_MS / 3_600_000} h : ${nomsEnClair365(sansMarque)}`);
  if (pronosticsJ2.length) autres.push(`${pluriel(pronosticsJ2.length, 'pronostic gelé encore sans statistiques', 'pronostics gelés encore sans statistiques')} à J+2 : ${nomsEnClair365(pronosticsJ2)}`);
  if (sorties.length) autres.push(`${pluriel(sorties.length, 'match sorti', 'matchs sortis')} de la liste sans statistiques (${ESSAIS_MAX_STATS_365} essais) : ${nomsEnClair365(sorties)}`);
  if (muettes.passes) autres.push(`statistiques muettes depuis ${pluriel(muettes.passes, 'passe', 'passes')} (${muettes.raison})`);
  if (erreurLiens) autres.push(`liens vers les paris illisibles, ordre sans priorité : ${erreurLiens}`);
  if (erreurBilan) autres.push(`bilan des rangées impossible : ${erreurBilan}`);
  const summary = `${phrases.join(' ; ')}.` + (autres.length ? ` ${autres.join(' ; ')}.` : '');
  return {
    status: muettes.passes > 0 || ARRETS_SERIEUX_STATS.has(arret?.raison) || c.refusEcrivain || pronosticsJ2Pesants.length || erreurBilan || erreurAvecXg ? 'warn' : 'ok',
    summary,
    details: {
      passe: p.id, revision, compte: c, motifs, formes, requetes, faitsAuDebut, faitsDuJour: faitsDuJour(), depenseAvant,
      plafonds: { passe: STATS_PAR_PASSE_365, jour: STATS_PAR_JOUR_365, passeChargee: PASSE_CHARGEE_STATS_365, ageMinMs: AGE_MIN_STATS_365_MS, marquesSansChiffres: MARQUES_SANS_CHIFFRES_365 },
      arret, arretDuJour, muettes, enPanne, enAttente, manquantes: manquantesParFamille,
      nommees: { sansMarque: nommer365(sansMarque), pronosticsJ2: nommer365(pronosticsJ2), sorties: nommer365(sorties), totaux: { sansMarque: sansMarque.length, pronosticsJ2: pronosticsJ2.length, pronosticsJ2Pesants: pronosticsJ2Pesants.length, sorties: sorties.length } },
      illisibles, refusEcrivain, erreurLiens, erreurBilan, erreurMagasin,
      competitionsAvecXg: avecXg, erreurAvecXg // lot Q6 (D5)
    },
    changed: c.ecrits > 0,
    alert: { key: 'stats365', value: valeur }
  };
}

// =====================================================================================================================
// [Lot D-2a (14/12/2026) : ajout, début] L'étape classements365 (D) : les classements officiels repris de 365Scores
// (conception D v2 § 1, § 2.6, § 4 et § 6.2 ; additif v3 A6, A9, A10, A12, A14, B17, B18, B25). Le module pur
// (classements365.js) décide de tout ; l'étape lit (client de la passe, magasin `deps.classements365`), écrit par
// l'écrivain du magasin (une transaction par compétition), et tient ses compteurs dans ses détails.
// =====================================================================================================================

/** Un jour AAAA-MM-JJ décalé de n jours. */
const jourDecale365 = (jour, n) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const deuxChiffres365 = (n) => String(n).padStart(2, '0');
/** « 13/12 à 5 h 40 » : un instant ISO à l'heure de Paris, pour les phrases. */
function aLHeureDeParis365(instant) {
  const h = heureDeParis365(Date.parse(instant));
  return h ? `${h.jour.slice(8, 10)}/${h.jour.slice(5, 7)} à ${h.heure} h ${deuxChiffres365(h.minute)}` : String(instant);
}
/** Lot D-2d (constat Y) : « 11/12 » : un jour de Paris AAAA-MM-JJ en JJ/MM, pour les phrases qui restent affichées. */
const jjmm365 = (jour) => `${String(jour).slice(8, 10)}/${String(jour).slice(5, 7)}`;
/** Les compteurs « du jour de Paris » des détails d'avant ({ [league]: { jour, n } }) : seuls ceux du jour sont gardés. */
function compteursDuJour365(o, jourParis) {
  const sortie = {};
  for (const [league, v] of Object.entries(o && typeof o === 'object' ? o : {})) {
    if (v && v.jour === jourParis && Number.isInteger(v.n) && v.n > 0) sortie[league] = { jour: v.jour, n: v.n };
  }
  return sortie;
}

async function lancerClassements365(ctx, deps) {
  // Le débranchement (A14, R2-11) : AVANT l'état de la passe ; aucune lecture, détails vidés, alerte effacée (T57).
  if (!(deps.classementsEnService?.() ?? CLASSEMENTS_365_EN_SERVICE)) {
    return { status: 'ok', summary: 'Débranchée (CLASSEMENTS_365_EN_SERVICE) : aucune lecture, alerte effacée.', details: {}, changed: false, alert: { key: 'classements365', value: null } };
  }
  const p = await etatDeLaPasse365(ctx, deps);
  // L'heure est jugée UNE fois, quand D commence, à l'heure de Paris (m4, T54) : tout ce qui décide lit t0.
  const t0 = deps.maintenant();
  const maintenantIso = new Date(t0).toISOString();
  const paris = heureDeParis365(t0);
  const jourParis = paris.jour;
  const mardiRef = mardiRef365(t0);
  const avant = ctx.derniersDetails?.('classements365') ?? null;
  const magasin = await deps.classements365(p.database);
  // [Lot D-6a (21/12/2026) : ajout] La règle (f) : l'interrupteur, lu une fois par passe (celui des essais d'abord). Coupé,
  // ou sans `bilans` au magasin : nos résultats ne sont jamais lus (la mémoire des écarts est recopiée quand même).
  const arbitrage = (deps.arbitrage365?.() ?? ARBITRAGE_365_EN_SERVICE) === true && typeof magasin.bilans === 'function';
  const clubDe = typeof deps.clubDe365 === 'function' ? deps.clubDe365 : clubDe365; // l'annuaire (B25) ; FABRIQUÉ dans les essais
  const P = PLAFONDS_CLASSEMENTS_365;
  const jourDuClient = () => {
    try {
      return p.client.etat?.()?.jourUtc ?? maintenantIso.slice(0, 10);
    } catch {
      return maintenantIso.slice(0, 10);
    }
  };
  // Le plafond du jour (jour UTC) est lu dans la santé du client : il survit aux détails perdus (T20c). Lot D-2g (constat
  // f-L) : `faitsLe(jour)`, le compteur « classement » d'un jour UTC DONNÉ (la santé garde les jours un par un), pour un
  // appel à cheval sur minuit UTC (demander, plus bas).
  const faitsLe = (jour) => {
    try {
      return Number(p.client.sante?.()?.parJour?.[jour]?.parType?.classement) || 0;
    } catch {
      return 0;
    }
  };
  const faitsDuJour = () => faitsLe(jourDuClient());
  const faitsAuDebut = faitsDuJour();

  // --- 1. L'arrêt du jour (A12, m2) : celui des détails d'avant s'il court encore, sinon celui de la santé du client ---
  let arretDuJour = null;
  const adAvant = avant?.arretDuJour;
  if (adAvant && typeof adAvant.jusqua === 'string' && t0 < Date.parse(adAvant.jusqua)) arretDuJour = { ...adAvant };
  else {
    let s = null;
    try {
      s = arretParLaSante365(p.client.sante?.(), t0);
    } catch {
      s = null;
    }
    if (s) arretDuJour = { jour: heureDeParis365(Date.parse(s.le))?.jour ?? jourParis, nature: s.nature, statut: s.statut ?? null, le: s.le, jusqua: s.jusqua };
  }

  // --- 2. Les compétitions suivies, les matchs à score du magasin (J − 30 à J, jour de Paris), et les compteurs ---
  // Lot D-2d (constat W) : la liste du magasin est gardée : une ligne d'alerte d'une compétition qui n'est plus suivie ne
  // part que si la compétition n'a plus aucune table au magasin (sinon l'appli peut encore la montrer).
  const listeDuMagasin = await magasin.liste();
  const auMagasin = (Array.isArray(listeDuMagasin) ? listeDuMagasin : []).map((x) => x?.league).filter((x) => typeof x === 'string');
  const suivies = suivies365(listeDuMagasin, t0);
  // Lot D-2a-b (constat L) : seulement les compétitions suivies (la requête ne lit plus que les champs utiles de `meta`).
  const bruts = await magasin.matchs({ depuis: jourDecale365(jourParis, -DELAIS_CLASSEMENTS_365.horsSaisonJours), avant: jourDecale365(jourParis, 1), ligues: suivies.map((s) => s.league) });
  const matchs = (Array.isArray(bruts) ? bruts : []).filter((x) => x && typeof x.league === 'string')
    .map((x) => ({ league: x.league, date: x.date, kickoff: x.meta?.kickoff ?? null, compte: countsForTable(x.meta ?? {}) }));
  const lus = {};
  for (const s of suivies) {
    const v = avant?.lus?.[s.league];
    if (v && typeof v === 'object') lus[s.league] = { le: v.le ?? null, issue: v.issue ?? null, phaseFinie: v.phaseFinie === true };
  }
  // [Lot D-6a (21/12/2026) : ajout] La mémoire des écarts de matchs joués (I2-1, additif A1) : `{ season, empreinte,
  // depuis, vu, fige }` par compétition, recopiée des détails d'avant pour CHAQUE compétition suivie, comme `lus` (jamais
  // filtrée au jour de Paris). Une entrée mal formée part ; une entrée non figée pas revue depuis plus de 48 h part ; une
  // entrée figée reste toujours.
  const ecartsDeJoues = {};
  const dateLue = (x) => typeof x === 'string' && Number.isFinite(Date.parse(x));
  for (const s of suivies) {
    const v = avant?.ecartsDeJoues?.[s.league];
    const bienFormee = Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Number.isInteger(v.season) && typeof v.empreinte === 'string'
      && v.empreinte !== '' && dateLue(v.depuis) && dateLue(v.vu) && typeof v.fige === 'boolean';
    if (!bienFormee) continue;
    if (!v.fige && t0 - Date.parse(v.vu) > DELAIS_CLASSEMENTS_365.ecartOublieMs) continue;
    ecartsDeJoues[s.league] = { season: v.season, empreinte: v.empreinte, depuis: v.depuis, vu: v.vu, fige: v.fige };
  }
  const lusPourLire = {};
  for (const s of suivies) lusPourLire[s.league] = lus[s.league] ?? lusReconstruits365(await magasin.tables(s.league)); // A9 : détails perdus
  const essaisVides = compteursDuJour365(avant?.essaisVides, jourParis);
  const relusEnDirect = compteursDuJour365(avant?.relusEnDirect, jourParis);
  // Lot D-2a-b : les échecs du jour (constat A) et les relectures « 365Scores en retard » du jour (constat E), par compétition.
  const essaisEnEchec = compteursDuJour365(avant?.essaisEnEchec, jourParis);
  const relusEnRetard = compteursDuJour365(avant?.relusEnRetard, jourParis);
  const notesDites = new Set(Array.isArray(avant?.notesDites) ? avant.notesDites.filter((x) => typeof x === 'string') : []);
  const aLire = aLire365({ ms: t0, suivies, matchs, lus: lusPourLire, essaisVides, relusEnDirect, essaisEnEchec, relusEnRetard });
  // Lot D-2a-b (constat D) : les compétitions retenues jusqu'à demain (2 essais du jour) restent dans le calcul de
  // « pas-relu » : leur ligne ne disparaît pas pendant la retenue et garde son `depuis` (elle ne renaît pas chaque jour).
  const retenues = aLire365({ ms: t0, suivies, matchs, lus: lusPourLire }).filter((x) => !aLire.some((y) => y.league === x.league));

  // --- 3. Le mémo des journées de la passe (A10) : TOUTES les listes lues (J − 1 comprise), par compétition ---
  const memo = new Map();
  for (const [, promesse] of memoDesJours365(ctx)) {
    let l = null;
    try {
      l = await promesse;
    } catch {
      l = null;
    }
    if (!l?.ok || !Array.isArray(l.games)) continue;
    for (const g of l.games) {
      const comp = competitionDe365(g?.competitionId);
      if (!comp) continue;
      if (!memo.has(comp.league)) memo.set(comp.league, []);
      memo.get(comp.league).push({ debut: g.startTime, statut: statutDe365(g) });
    }
  }

  // --- 4. La lecture, compétition par compétition, dans l'ordre d'aLire365 ---
  const faites = {};
  const notes = [];
  const refus = [];
  const reste = [];
  let requetes = 0;
  let arret = arretDuJour
    ? { raison: 'arret-du-jour', nature: arretDuJour.nature, statut: arretDuJour.statut ?? null, detail: `365Scores a refusé une requête de classement (${arretDuJour.nature}${arretDuJour.statut ? `, HTTP ${arretDuJour.statut}` : ''}) le ${aLHeureDeParis365(arretDuJour.le)} : aucune requête de D avant le ${aLHeureDeParis365(arretDuJour.jusqua)}.` }
    : null;
  let deSuite = { famille: null, n: 0 };
  // [Lot D-6a (21/12/2026) : ajout de `ecritesAvecNosTableaux`] Les écritures par la règle (f), comptées aussi dans `ecrites`.
  const c = { lues: 0, ecrites: 0, identiques: 0, verifiees: 0, refusees: 0, tablesEcrites: 0, tablesNeuves: 0, tetesDeplacees: 0, zonesInconnues: 0, ecritesAvecNosTableaux: 0 };
  const compter = (famille) => {
    deSuite = deSuite.famille === famille ? { famille, n: deSuite.n + 1 } : { famille, n: 1 };
    return deSuite.n;
  };
  // L lue : lus[L] avance (A9 : la phase d'avant est gardée quand la lecture n'en dit rien).
  const lue = (L, issue, phaseFinie = null) => {
    c.lues += 1;
    lus[L] = { le: maintenantIso, issue, phaseFinie: typeof phaseFinie === 'boolean' ? phaseFinie : lusPourLire[L]?.phaseFinie === true };
  };
  // Les notes et les lignes à clé d'une compétition lue sont dites une fois (notesDites : jamais redites).
  // Lot D-2d (constat AC) : une clé n'est notée « dite » que si le plan FINIT écrit, identique ou vérifié (`reussie`) ;
  // sur un refus, les notes restent au résumé de la passe, mais rien n'est noté : elles seront dites quand la table passera.
  const dire = (L, ns, ls, reussie) => {
    for (const n of ns) {
      notes.push({ league: L, code: n.code, detail: n.detail });
      if (n.code === 'zone-inconnue') c.zonesInconnues += 1;
      if (reussie === true && n.cle) notesDites.add(n.cle);
    }
    if (reussie === true) for (const l of ls) if (l?.cle) notesDites.add(l.cle);
  };
  // Lot D-2d (constat AC) : sur un refus, les lignes « pour information » (posées par `ligner`, les seules qui ont une clé :
  // « table mise à jour, à vérifier une fois ») ne sont pas gardées : la table n'a pas été écrite.
  const sansLesLignesDInformation = (ls) => ls.filter((l) => !l?.cle);
  const ligne = (L, motif, detail) => ({ league: L, motif, detail });
  // Une erreur du client (§ 1.6) : la conduite de sa nature ; vrai si D s'arrête.
  const erreurDuClient = (a, e, quoi) => {
    const L = a.league;
    const nature = e.nature;
    const ou = `${L}, ${quoi}`;
    if (nature === 'acces-refuse' || nature === 'limite') {
      const le = new Date(deps.maintenant()).toISOString();
      arretDuJour = { jour: heureDeParis365(Date.parse(le)).jour, nature, statut: e.statut ?? null, le, jusqua: finArretDuJour365(le) };
      arret = { raison: nature, nature, statut: e.statut ?? null, detail: `${nature === 'limite' ? 'Trop de requêtes' : 'Accès refusé'}${e.statut ? ` (HTTP ${e.statut})` : ''} (${ou}) : rien d'écrit pour elle, aucune requête de D avant le ${aLHeureDeParis365(arretDuJour.jusqua)}.` };
      faites[L] = { issue: nature, lue: false, lignes: [] };
      return true;
    }
    if (nature === 'ferme' || nature === 'budget') {
      arret = { raison: nature, nature, statut: null, detail: `${nature === 'ferme' ? 'Client 365Scores fermé' : 'Budget du client 365Scores épuisé'} (${ou}) : reprise à la passe suivante.` };
      faites[L] = { issue: nature, lue: false, lignes: [] };
      return true;
    }
    if (nature === 'introuvable') {
      const n = compter('introuvables');
      faites[L] = { issue: 'introuvable', lue: true, lignes: [ligne(L, 'introuvable', `Classement introuvable chez 365Scores (${quoi}, compétition ${a.id365}).`)] };
      lue(L, 'introuvable');
      if (n >= P.introuvables) {
        arret = { raison: 'introuvables', nature: 'introuvables', statut: e.statut ?? null, detail: `${n} classements introuvables de suite : arrêt de D pour la passe.` };
        return true;
      }
      return false;
    }
    if (nature === 'parametre') {
      faites[L] = { issue: 'parametre', lue: true, lignes: [ligne(L, 'parametre', `Demande mal formée par D (${quoi}) : ${String(e.message ?? '').slice(0, 200)}`)] };
      lue(L, 'parametre');
      return false;
    }
    if (nature === 'vide') {
      if (quoi !== 'générale' && !matchs.some((x) => x.league === L)) {
        // Lot D-2a-b (constat G) : une VUE vide quand la générale est remplie n'est jamais « hors saison » : c'est une vue
        // qui ne passe pas les contrôles (v2 § 2.6) : refus « vues-incoherentes », une ligne, L lue, rien d'écrit.
        const lr = [ligne(L, 'vues-incoherentes', `Classement vide chez 365Scores (${quoi}) alors que la générale est remplie : rien d'écrit.`)];
        c.refusees += 1;
        faites[L] = { issue: 'refusee', motif: 'vues-incoherentes', lue: true, lignes: lr };
        lue(L, 'refusee');
        return false;
      }
      if (!matchs.some((x) => x.league === L)) {
        // Hors saison (R2-9) : aucun match de L au magasin depuis 30 jours ; rien à écrire, aucune ligne, L lue.
        faites[L] = { issue: 'vide-hors-saison', lue: true, lignes: [] };
        lue(L, 'vide-hors-saison');
        return false;
      }
      // Une compétition qui joue (A9) : une ligne, 2 essais par jour de Paris, lus[L] n'avance jamais.
      essaisVides[L] = { jour: jourParis, n: (essaisVides[L]?.n ?? 0) + 1 };
      faites[L] = { issue: 'vide', lue: false, lignes: [ligne(L, 'vide', `Classement vide chez 365Scores (${quoi}) alors que la compétition joue.`)] };
      const n = compter('vides');
      if (n >= P.vides) {
        arret = { raison: 'vides', nature: 'vides', statut: null, detail: `${n} classements vides de suite : arrêt de D pour la passe.` };
        return true;
      }
      return false;
    }
    // Les pannes (serveur, reseau, illisible, refus, autre, forme ; une nature inconnue aussi) : 2 de suite → arrêt.
    const n = compter('pannes');
    if (nature === 'forme') {
      // T81 : une ligne « forme », L lue, et une panne, comme pour le client (client365.js:154, :554).
      faites[L] = { issue: 'forme', lue: true, lignes: [ligne(L, 'forme', `Réponse illisible de 365Scores (${quoi}) : ${String(e.message ?? '').slice(0, 200)}`)] };
      lue(L, 'forme');
    } else faites[L] = { issue: 'panne', nature, lue: false, lignes: [] };
    if (n >= P.pannes) {
      arret = { raison: 'pannes', nature: 'pannes', statut: e.statut ?? null, detail: `${n} pannes de suite (la dernière : ${nature}${e.statut ? `, HTTP ${e.statut}` : ''}, ${ou}) : arrêt de D pour la passe.` };
      return true;
    }
    return false;
  };
  // Un appel du client de la passe : { ok: true, donnees } ou { ok: false, erreur } (une Erreur365 : erreurDuClient).
  // Lot D-2f (constat V, décision du § 1 de la consigne D-2f) : une erreur HORS Erreur365 (un bogue du client, une écriture
  // de sa santé qui lève…) n'est plus levée : { ok: false, erreur, inattendue: true }, un ÉCHEC de LA compétition (enEchec,
  // plus bas), et l'étape rend son alerte et les détails des compétitions déjà traitées. Les requêtes parties avant elle
  // COMPTENT, pour D et pour le budget de la passe : celles que la santé du client a notées pendant l'appel (il note chaque
  // requête AVANT de l'envoyer), au moins une (si sa santé ne se lit pas, on ne sait pas : elle est comptée) ; le budget de
  // la passe ne reçoit que ce que clientDeLaPasse365 n'y a pas déjà mis (les `requetes` portées par l'erreur).
  // Lot D-2g (constat f-L) : le jour UTC du client noté avec son compteur au début de l'appel ; si le jour a changé pendant
  // l'appel (une redemande après minuit UTC), les requêtes notées sont la somme des deux jours : celles du jour d'avant
  // depuis le début de l'appel, et tout le compteur du jour neuf (il commençait à zéro). Avant, seul le jour neuf était lu
  // (une requête sous-comptée au plus, ramenée à une par le « au moins une »).
  const demander = async (appel) => {
    const jourAvant = jourDuClient();
    const faitsAvant = faitsLe(jourAvant);
    try {
      const r = await appel();
      requetes += Number(r?.requetes) || 0;
      return { ok: true, donnees: r?.donnees };
    } catch (error) {
      if (error instanceof Erreur365) {
        requetes += Number(error.requetes) || 0;
        return { ok: false, erreur: error };
      }
      const dejaNotees = Number(error?.requetes) || 0;
      const jourApres = jourDuClient();
      const notees = faitsLe(jourAvant) - faitsAvant + (jourApres !== jourAvant ? faitsLe(jourApres) : 0);
      const parties = Math.max(dejaNotees, notees, 1);
      requetes += parties;
      p.budget.noter('classement', parties - dejaNotees);
      return { ok: false, erreur: error, inattendue: true };
    }
  };
  // Lot D-2a-b (constat A) : une exception pendant le traitement de L (tables, plan, écriture). Un verrou de la base arrête D
  // tout de suite pour la passe (comme avant) ; une autre erreur est un ÉCHEC de L : une ligne « echec », un essai du jour de
  // plus (2 par jour de Paris, puis retenue jusqu'à demain), et D passe à la suivante ; deux compétitions en erreur, sans
  // réussite entre elles (lot D-2h, plus bas), arrêtent D pour la passe. Rien n'est écrit pour L.
  // Lot D-2f (constat V) : `duClient` vrai pour une erreur inconnue du client (demander) : le même échec de L ; deux
  // compétitions en erreur, sans réussite entre elles, la dernière du client, arrêtent D pour la passe sous la raison
  // « inattendue » (CAUSES_D_ARRET_CLASSEMENTS_365, sérieuse : « warn »), le client nommé au lieu de la base.
  // Lot D-3 (h-C : ces commentaires disent la règle prudente du lot D-2h ; f-4 : les textes) : l'arrêt « magasin » ne dit
  // plus « la base est sans doute en cause » : « la dernière des deux erreurs venait de la base », et « la première venait
  // de 365Scores » quand c'est le cas (`echecPrecedent` garde d'où venait l'erreur : 'client' ou 'base') ; la cause
  // « pas-relu » d'une ligne « echec » venue du client dit « réponse inattendue de 365Scores » (`echecsDuClient`, causeDe).
  // Lot D-2h (constat g-A, règle prudente de la consigne D-2h ; elle remplace le « de suite » des lots D-2a-b et D-2f et la
  // remise à zéro du lot D-2g, f-B) : DEUX compétitions en erreur, SANS RÉUSSITE entre elles, arrêtent D pour la passe. `echecPrecedent` prend sur un ÉCHEC
  // (enEchec) la valeur 'client' (une erreur inconnue du client) ou 'base' (une erreur de la base hors verrou, ou de D :
  // lot D-3, f-4 ; lot D-3b, constat i-I) ; il ne repasse à faux (false) que sur une RÉUSSITE : toutes les
  // demandes faites au client ont répondu (la générale, et les deux vues si elles sont demandées) ET le passage au magasin
  // (tables, plan, écriture s'il y en a une) a fini sans lever, quelle qu'en soit l'issue (écrite, identique, vérifiée,
  // refusée, forme, en cours, en retard, retard-365, table changée, refus de l'écrivain). Une Erreur365 connue (sur la
  // générale ou sur une vue) et une compétition sautée sans appel (mémo, retenue) ne la changent pas. La raison de l'arrêt
  // suit la DERNIÈRE des deux erreurs : du client → « inattendue », de D ou de la base → « magasin ».
  // Lot D-3 (f-4) : vrai = 'client' ou 'base' (d'où venait l'erreur), faux = false.
  let echecPrecedent = false;
  // Lot D-3 (f-4) : les compétitions dont l'échec de cette passe vient du client (pour leur cause « pas-relu »). À part de
  // `faites[L]`, dont la forme d'un échec ne change pas.
  const echecsDuClient = new Set();
  // Lot D-3b (constat i-C) : vrai quand l'arrêt de la passe est l'arrêt « magasin » des deux compétitions en erreur (la
  // dernière venue de D ou de la base) : les compétitions qu'il laisse disent CAUSE_DEUX_ERREURS_MAGASIN_365 (causeDe,
  // plus bas). L'arrêt « magasin » d'un verrou (même raison, même nature) garde « base occupée ou en erreur ».
  let arretDesDeuxErreurs = false;
  const enEchec = (L, error, ou, echecJusteAvant, duClient = false) => {
    // Lot D-2c (constat X) : le point final du message retiré (le texte en ajoute un : plus de « .. »).
    const message = String(error?.message ?? error).slice(0, 200).trim().replace(/\.+$/, '');
    if (estVerrouille(error)) {
      arret = { raison: 'magasin', nature: 'magasin', statut: null, detail: `Base verrouillée pendant ${ou} (${L}) : ${message}. Arrêt de D pour la passe.` };
      faites[L] = { issue: 'magasin', lue: false, lignes: [] };
      return;
    }
    echecPrecedent = duClient ? 'client' : 'base';
    if (duClient) echecsDuClient.add(L);
    const n = (essaisEnEchec[L]?.n ?? 0) + 1;
    essaisEnEchec[L] = { jour: jourParis, n };
    // Lot D-2c (constat U) : au dernier essai du jour, le texte dit la retenue, plus « nouvel essai à la passe suivante ».
    // Lot D-2d (constat Y) : des DATES de Paris, plus « demain » ni « aujourd’hui » (la ligne peut rester affichée le
    // lendemain, tant que la compétition n'est pas relue) : « retenue jusqu’au 11/12 (2 échecs le 10/12) ».
    const suite = n >= P.echecs ? `retenue jusqu’au ${jjmm365(jourDecale365(jourParis, 1))} (${pluriel(n, 'échec', 'échecs')} le ${jjmm365(jourParis)})` : `nouvel essai à la passe suivante (${P.echecs} par jour)`;
    faites[L] = { issue: 'echec', lue: false, lignes: [ligne(L, 'echec', `Erreur pendant ${ou} : ${message}. Rien d'écrit pour elle ; ${suite}.`)] };
    if (echecJusteAvant && duClient) {
      arret = { raison: 'inattendue', nature: 'inattendue', statut: null, detail: `Deux compétitions en erreur, sans réussite entre elles (la dernière : ${L}, pendant ${ou} : ${message}) : le client 365Scores est sans doute en cause. Arrêt de D pour la passe.` };
    } else if (echecJusteAvant) {
      // Lot D-3 (f-4) : la dernière erreur venait de la base (ou de D) ; la première est nommée si elle venait du client.
      // Lot D-3b (constat i-C) : le texte dit « de D ou de la base » (la lecture des tables, le plan ou l'écriture : une
      // erreur du plan vient de D, pas de la base), et les compétitions laissées le disent aussi (arretDesDeuxErreurs).
      const premiere = echecJusteAvant === 'client' ? ' ; la première venait de 365Scores' : '';
      arretDesDeuxErreurs = true;
      arret = { raison: 'magasin', nature: 'magasin', statut: null, detail: `Deux compétitions en erreur, sans réussite entre elles (la dernière : ${L}, pendant ${ou} : ${message}) : la dernière des deux erreurs venait de D ou de la base${premiere}. Arrêt de D pour la passe.` };
    }
  };
  // Lot D-2f (constat V) : une erreur inconnue du client pendant la demande de `quoi` (générale, vue domicile, vue extérieur).
  const echecDuClient = (L, erreur, quoi, echecJusteAvant) => enEchec(L, erreur, `la demande de la ${quoi} au client 365Scores`, echecJusteAvant, true);

  // [Lot D-6a (21/12/2026) : ajout, début] La règle (f) dans la boucle (consigne D-6a § 2.3, additif A1).
  // Nos résultats de L pour la saison S : une lecture au plus par compétition et par passe, gardée pour les plans suivants
  // de L ; `undefined` est lu `null` ; chaque lecture est chronométrée (M2-5). Une erreur est un échec de L (enEchec) : rend
  // { ok: false }, et la boucle passe à la suivante.
  const bilansMs = {};
  const nosResultatsLus = new Map();
  const saisonsLues = {};
  const nosResultats = async (L, S, echecJusteAvant) => {
    if (nosResultatsLus.has(L)) return { ok: true, magasin: nosResultatsLus.get(L) };
    saisonsLues[L] = S;
    const debut = deps.chrono?.() ?? performance.now();
    try {
      const r = await magasin.bilans(L, S);
      nosResultatsLus.set(L, r === undefined ? null : r);
      return { ok: true, magasin: nosResultatsLus.get(L) };
    } catch (error) {
      enEchec(L, error, 'la lecture de nos résultats', echecJusteAvant);
      return { ok: false };
    } finally {
      bilansMs[L] = Math.round((deps.chrono?.() ?? performance.now()) - debut);
    }
  };
  // Le plan de L, sous try ; s'il demande nos résultats (« magasin-requis »), ils sont lus, puis le plan est refait avec
  // eux. Rend le plan, ou null après un échec de L (enEchec déjà fait). Un second « magasin-requis » tombe plus bas dans
  // l'issue inattendue.
  const planAvecNosResultats = async (L, entreeDuPlan, echecJusteAvant) => {
    let plan;
    try {
      plan = planDesClassements365(entreeDuPlan);
    } catch (error) {
      enEchec(L, error, 'le plan avec les vues', echecJusteAvant);
      return null;
    }
    if (plan.issue !== 'magasin-requis') return plan;
    const nos = await nosResultats(L, plan.season, echecJusteAvant);
    if (!nos.ok) return null;
    try {
      return planDesClassements365({ ...entreeDuPlan, magasin: nos.magasin });
    } catch (error) {
      enEchec(L, error, 'le plan avec les vues', echecJusteAvant);
      return null;
    }
  };
  // Une vue VIDE (une Erreur365 « vide », pas inattendue), sous l'interrupteur : le plan est refait avec `vueVide` (et nos
  // résultats s'il les demande). Rend { plan } s'il écrit (la seule issue gardée), { fin: true } après un échec de L, et
  // null sinon : la conduite d'aujourd'hui (erreurDuClient), textes compris.
  const planSurVueVide = async (L, reponse, cote, entreeDuPlan, echecJusteAvant) => {
    if (!arbitrage || reponse.ok || reponse.inattendue || reponse.erreur?.nature !== 'vide') return null;
    const plan = await planAvecNosResultats(L, { ...entreeDuPlan, vueVide: cote }, echecJusteAvant);
    if (!plan) return { fin: true };
    return plan.issue === 'ecrite' ? { plan } : null;
  };
  // La clé `arbitrage` de `faites[L]`, seulement quand le plan en rend une.
  const avecArbitrage = (plan) => (plan?.arbitrage ? { arbitrage: plan.arbitrage } : {});
  // La mémoire de L après son plan final (additif A1), selon `arbitrage.empreinte` : un texte (cas 3, 4, figé) égal à
  // celui de l'entrée, même saison → `depuis` gardé, `vu` = t0, `fige` vrai après un refus figé ; un autre texte → entrée
  // neuve ; `null` (comparaison sans écart de joués), ou une issue finale écrite, identique ou vérifiée → effacée ; sans
  // comparaison → inchangée.
  const memoriser = (L, plan, issueFinale) => {
    // Interrupteur coupé (ou sans `bilans`) : la mémoire est recopiée telle quelle (consigne D-6a § 2.3 c), jamais effacée.
    if (!arbitrage) return;
    const empreinte = plan?.arbitrage?.empreinte;
    const v = ecartsDeJoues[L];
    const S = saisonsLues[L];
    if (typeof empreinte === 'string' && Number.isInteger(S)) {
      if (v && v.season === S && v.empreinte === empreinte) ecartsDeJoues[L] = { ...v, vu: maintenantIso, fige: plan.arbitrage.cas === 'fige' || v.fige };
      else ecartsDeJoues[L] = { season: S, empreinte, depuis: maintenantIso, vu: maintenantIso, fige: false };
    } else if (empreinte === null || issueFinale === 'ecrite' || issueFinale === 'identique' || issueFinale === 'verifiee') delete ecartsDeJoues[L];
  };
  // [Lot D-6a (21/12/2026) : ajout, fin]

  for (const a of aLire) {
    const L = a.league;
    if (arret) {
      reste.push(L);
      continue;
    }
    // Les plafonds, AVANT toute requête de L : 6 réservées (la générale et ses deux vues, 2 au pire chacune : T65).
    const restant = p.budget.restant();
    if (restant < P.reserve) {
      arret = { raison: 'budget', nature: 'budget', statut: null, detail: `Budget de la passe : ${restant} requête(s) restante(s), il en faut ${P.reserve} pour une compétition : reprise à la passe suivante.` };
      reste.push(L);
      continue;
    }
    if (requetes + P.reserve > P.passe) {
      arret = { raison: 'plafond-passe', nature: 'plafond-passe', statut: null, detail: `Plafond de D pour la passe : ${requetes} requêtes faites, ${P.passe} au plus : la suite à la passe suivante.` };
      reste.push(L);
      continue;
    }
    const faits = faitsDuJour();
    if (faits + P.reserve > P.jour) {
      arret = { raison: 'plafond-jour', nature: 'plafond-jour', statut: null, detail: `Plafond du jour : ${faits} requêtes de classement ce jour (UTC), ${P.jour} au plus : la suite demain.` };
      reste.push(L);
      continue;
    }
    // Un match de L en cours, commencé depuis moins de 3 h, ou qui commence dans 15 min, sur TOUT le mémo (A10, T63b).
    const saut = sauteParLeMemo365(memo.get(L) ?? [], t0);
    if (saut) {
      faites[L] = { issue: 'sautee', raison: saut.raison, lue: false, lignes: [] };
      continue;
    }
    const gen = await demander(() => p.client.classement(a.id365));
    if (!gen.ok) {
      // Lot D-2f (constat V) : L n'est pas arrivée au magasin : « juste avant » = un échec d'avant, sans réussite depuis.
      // Lot D-2h (constat g-A) : une Erreur365 connue de la générale (introuvable, vide hors saison, panne seule…) n'est pas
      // une réussite : la série ne change pas (la remise à zéro du lot D-2g, f-B, est ôtée), comme pour une compétition
      // SAUTÉE sans appel (mémo du jour, plus haut ; retenue, hors de la liste).
      if (gen.inattendue) echecDuClient(L, gen.erreur, 'générale', echecPrecedent);
      else erreurDuClient(a, gen.erreur, 'générale');
      continue;
    }
    // Lot D-2a-b (constat A) : L arrive au magasin. Ses tables, son plan et son écriture sont sous try : une exception devient
    // un échec de L (enEchec). Lot D-2h (constat g-A) : `echecJusteAvant` = un échec avant L, sans réussite depuis ; la
    // générale seule lue n'est pas une réussite (la remise « dès la générale lue » est ôtée) : la série ne repart de zéro
    // que plus bas, une fois les vues répondues (la seule remise à zéro).
    const echecJusteAvant = echecPrecedent;
    let entree;
    let plan;
    try {
      const lu = await magasin.tables(L);
      // [Lot D-6a (21/12/2026) : ajout de `arbitrage` et `ecartAvant`] L'interrupteur de la passe et la mémoire de L.
      entree = { league: L, id365: a.id365, reponses: { generale: gen.donnees }, tables: lu?.tables ?? [], marques: lu?.marques ?? [], matchs: matchs.filter((x) => x.league === L), ms: t0, clubDe, notesDites: [...notesDites], arbitrage, ecartAvant: ecartsDeJoues[L] ?? null };
      plan = planDesClassements365(entree);
    } catch (error) {
      enEchec(L, error, 'la lecture des tables ou le plan', echecJusteAvant);
      continue;
    }
    if (plan.issue === 'vues-requises') {
      // Une vue manque (R2-3, I4) : rien d'écrit pour L ; un refus sur une vue arrête D pour le jour (T66).
      const dom = await demander(() => p.client.classementVue(a.id365, 2));
      // [Lot D-6a (21/12/2026) : ajout] Sous l'interrupteur, une vue domicile vide : le plan refait avec `vueVide` ; s'il
      // écrit, l'extérieur n'est pas demandé ; sinon, la conduite d'aujourd'hui.
      const domVide = await planSurVueVide(L, dom, 'domicile', entree, echecJusteAvant);
      if (domVide?.fin) continue;
      if (!dom.ok && !domVide) {
        if (dom.inattendue) echecDuClient(L, dom.erreur, 'vue domicile', echecJusteAvant); // lot D-2f (constat V)
        else erreurDuClient(a, dom.erreur, 'vue domicile');
        continue;
      }
      if (domVide) plan = domVide.plan;
      else {
        const ext = await demander(() => p.client.classementVue(a.id365, 3));
        // [Lot D-6a (21/12/2026) : ajout] Une vue extérieur vide : de même.
        const extVide = await planSurVueVide(L, ext, 'exterieur', entree, echecJusteAvant);
        if (extVide?.fin) continue;
        if (!ext.ok && !extVide) {
          if (ext.inattendue) echecDuClient(L, ext.erreur, 'vue extérieur', echecJusteAvant); // lot D-2f (constat V)
          else erreurDuClient(a, ext.erreur, 'vue extérieur');
          continue;
        }
        if (extVide) plan = extVide.plan;
        else {
          // [Lot D-6a (21/12/2026) : changé] Le plan avec les vues, sous try comme avant ; s'il demande nos résultats, ils
          // sont lus puis le plan est refait avec eux (planAvecNosResultats).
          plan = await planAvecNosResultats(L, { ...entree, reponses: { generale: gen.donnees, domicile: dom.donnees, exterieur: ext.donnees } }, echecJusteAvant);
          if (!plan) continue;
        }
      }
    }
    // Lot D-2a-b (constat B) : la générale ET les vues ont répondu : les « de suite » repartent de zéro ici, pas après la
    // seule générale (une panne de vue compte avec celles d'avant : 2 de suite → arrêt « pannes »).
    deSuite = { famille: null, n: 0 }; // la générale et les vues ont répondu
    // Lot D-2h (constat g-A) : la SEULE remise à zéro de la série « deux en erreur » : toutes les demandes ont répondu, les
    // tables et le plan n'ont pas levé : une réussite, quelle que soit l'issue qui suit (en cours, refusée, en retard,
    // retard-365, table changée, refus de l'écrivain, écrite…). Si l'écriture lève plus bas, enEchec remet la série à
    // 'base' (lot D-3b, constat i-I : la série vaut 'client' ou 'base', pas « vrai »)
    // et juge avec `echecJusteAvant` (la série d'avant L).
    echecPrecedent = false;
    const ns = Array.isArray(plan.notes) ? plan.notes : [];
    const ls = Array.isArray(plan.lignes) ? plan.lignes : [];
    if (plan.issue === 'en-cours') {
      // Un match en cours dans l'une des trois réponses : L pas lue, une relecture « en direct » de plus (2 par jour, T64).
      relusEnDirect[L] = { jour: jourParis, n: (relusEnDirect[L]?.n ?? 0) + 1 };
      faites[L] = { issue: 'en-cours', lue: false, lignes: [] };
      continue;
    }
    if (plan.issue === 'refusee' || plan.issue === 'en-retard') {
      if (plan.issue === 'refusee') c.refusees += 1;
      // Lot D-2d (constat AC) : rien d'écrit → ni ligne « pour information » gardée, ni clé notée « dite ».
      const lr = sansLesLignesDInformation(ls);
      // [Lot D-6a (21/12/2026) : ajout de `arbitrage` (seulement si le plan en rend un) et de la mémoire]
      faites[L] = { issue: plan.issue, motif: plan.motif ?? null, lue: true, lignes: lr, ...avecArbitrage(plan) };
      lue(L, plan.issue, plan.phaseFinie);
      dire(L, ns, lr, false);
      memoriser(L, plan, plan.issue);
      continue;
    }
    // [Lot D-6a (21/12/2026) : ajout] Un écart de matchs joués (règle (f), cas 3 et 4) : rien d'écrit, L pas lue, une
    // relecture en retard de plus (2 par jour de Paris, puis retenue, comme le retard d'aujourd'hui plus bas).
    if (plan.issue === 'retard-365' || plan.issue === 'retard-magasin') {
      relusEnRetard[L] = { jour: jourParis, n: (relusEnRetard[L]?.n ?? 0) + 1 };
      faites[L] = { issue: plan.issue, ecart: plan.arbitrage?.ecart ?? null, lue: false, lignes: [], ...avecArbitrage(plan) };
      memoriser(L, plan, plan.issue);
      continue;
    }
    if (plan.issue !== 'identique' && plan.issue !== 'verifiee' && plan.issue !== 'ecrite') {
      // Une issue inattendue (des vues qui ne suffisent pas) : rien d'écrit, une ligne « forme », L lue.
      const lf = [...sansLesLignesDInformation(ls), ligne(L, 'forme', `Lecture inattendue (issue « ${plan.issue} ») : rien d'écrit.`)];
      c.refusees += 1;
      faites[L] = { issue: 'refusee', motif: 'forme', lue: true, lignes: lf };
      lue(L, 'refusee', plan.phaseFinie);
      dire(L, ns, lf, false);
      continue;
    }
    // Lot D-2a-b (constat E) : « identique » alors qu'un match fini du magasin, qui compte, a commencé après le relevé gardé :
    // 365Scores ne l'a pas encore compté. Rien d'écrit (pas même la vérification), L pas lue (lus[L] n'avance pas), une
    // relecture « en retard » de plus : 2 par jour de Paris, puis retenue jusqu'à demain.
    const enRetard = retardDe365({ resultat: plan, matchs: entree.matchs, ms: t0 });
    if (enRetard) {
      relusEnRetard[L] = { jour: jourParis, n: (relusEnRetard[L]?.n ?? 0) + 1 };
      faites[L] = { issue: 'retard-365', match: enRetard, lue: false, lignes: [] };
      continue;
    }
    const lePlan = plan.plan;
    const aEcrire = Boolean(lePlan) && (lePlan.ecritures?.length ?? 0) + (lePlan.ordres?.length ?? 0) + (lePlan.verifiees?.length ?? 0) > 0;
    let bilan = { refus: null, ecrites: 0, ordres: 0, verifiees: 0 };
    if (aEcrire) {
      try {
        bilan = (await magasin.ecrire(lePlan, { maintenant: new Date(deps.maintenant()).toISOString() })) ?? bilan;
      } catch (error) {
        // Erreur de base : rien d'écrit à moitié (une transaction, T27). Lot D-2a-b (constat A) : un verrou arrête D pour la
        // passe ; une autre erreur (table des marques absente, H ; source inconnue, I e) est un échec de L.
        enEchec(L, error, 'l’écriture', echecJusteAvant);
        continue;
      }
    }
    if (bilan.refus) {
      refus.push({ league: L, motif: bilan.refus.motif, detail: bilan.refus.detail ?? null });
      if (bilan.refus.motif === 'table-changee') {
        // La porte (T26) : une table a bougé depuis la lecture ; rien d'écrit, L relue à la passe suivante.
        faites[L] = { issue: 'table-changee', lue: false, lignes: [] };
        memoriser(L, plan, 'table-changee'); // [Lot D-6a (21/12/2026) : ajout] la règle A1 (une comparaison faite compte)
        continue;
      }
      // Lot D-2d (constat AC) : l'écrivain a refusé : ni ligne « pour information » gardée, ni clé notée « dite ».
      const lr = [...sansLesLignesDInformation(ls), ligne(L, bilan.refus.motif, bilan.refus.detail ?? bilan.refus.motif)];
      c.refusees += 1;
      // [Lot D-6a (21/12/2026) : ajout de `arbitrage` (seulement si le plan en rend un) et de la mémoire]
      faites[L] = { issue: 'refusee', motif: bilan.refus.motif, lue: true, lignes: lr, ...avecArbitrage(plan) };
      lue(L, 'refusee', plan.phaseFinie);
      dire(L, ns, lr, false);
      memoriser(L, plan, 'refusee');
      continue;
    }
    if (plan.issue === 'ecrite') c.ecrites += 1;
    else if (plan.issue === 'identique') c.identiques += 1;
    else c.verifiees += 1;
    if (plan.issue === 'ecrite' && plan.arbitrage?.cas === 1) c.ecritesAvecNosTableaux += 1; // [Lot D-6a (21/12/2026) : ajout]
    c.tablesEcrites += Number(bilan.ecrites) || 0;
    c.tablesNeuves += (lePlan?.ecritures ?? []).filter((x) => x?.nouvelle === true).length;
    c.tetesDeplacees += Number(bilan.ordres) || 0;
    // [Lot D-6a (21/12/2026) : ajout de `arbitrage` (seulement si le plan en rend un) et de la mémoire (effacée)]
    faites[L] = { issue: plan.issue, lue: true, lignes: ls, ...avecArbitrage(plan) };
    lue(L, plan.issue, plan.phaseFinie);
    dire(L, ns, ls, true); // Lot D-2d (constat AC) : écrite, identique ou vérifiée : les clés sont notées « dites »
    memoriser(L, plan, plan.issue);
  }

  // --- 5. L'alerte (§ 1.8), le statut et le résumé ---
  // Lot D-2a-b (constat F) : la cause de chaque ligne « pas-relu » est celle de SA compétition (faites[L].issue) ; une
  // compétition laissée par un arrêt reçoit le texte de l'arrêt ; une compétition retenue (constat D), ses essais du jour.
  const retenueEnMots = (L) => {
    const raisons = [
      (essaisVides[L]?.n ?? 0) >= P.essaisVides ? `${essaisVides[L].n} classements vides` : null,
      (relusEnDirect[L]?.n ?? 0) >= P.enDirect ? `${relusEnDirect[L].n} relectures « match en cours »` : null,
      (essaisEnEchec[L]?.n ?? 0) >= P.echecs ? `${essaisEnEchec[L].n} échecs` : null,
      // [Lot D-6a (21/12/2026) : changé (avant : « relectures « 365Scores en retard » »)] Neutre : le retard peut être chez nous.
      (relusEnRetard[L]?.n ?? 0) >= P.enRetard ? `${relusEnRetard[L].n} relectures en retard` : null
    ].filter(Boolean);
    // Lot D-2d (constat Y) : des dates de Paris, plus « demain » ni « aujourd’hui » : « retenue jusqu’au 11/12 (2 échecs le 10/12) ».
    const le = jjmm365(jourParis);
    return `retenue jusqu’au ${jjmm365(jourDecale365(jourParis, 1))} (${raisons.length ? `${raisons.join(', ')} le ${le}` : `essais épuisés le ${le}`})`;
  };
  const SAUTS = { 'en-cours': 'match en cours (liste du jour de 365Scores)', 'pas-fini': 'match commencé depuis moins de 3 h', bientot: 'match sur le point de commencer' };
  // Lot D-2d (constat X) : la cause d'une compétition laissée par un arrêt est un texte FIXE par nature d'arrêt
  // (causeDeLArret365, sans nombre de requêtes) ; les chiffres de l'arrêt restent dans le résumé de l'étape (arret.detail).
  // Lot D-3b (constat i-C) : l'arrêt « magasin » des deux compétitions en erreur a son texte fixe à lui
  // (CAUSE_DEUX_ERREURS_MAGASIN_365 : « …, ou erreur de D ») ; celui d'un verrou garde « base occupée ou en erreur ».
  const causeDeCetArret = () => (arretDesDeuxErreurs ? CAUSE_DEUX_ERREURS_MAGASIN_365 : causeDeLArret365(arret));
  const causeDe = (x) => {
    const L = x.league;
    const f = faites[L];
    if (!f) return reste.includes(L) && arret ? causeDeCetArret() : retenueEnMots(L);
    if (f.issue === 'sautee') return SAUTS[f.raison] ?? `compétition sautée (${f.raison})`;
    if (f.issue === 'en-cours') return 'match en cours dans la réponse de 365Scores';
    if (f.issue === 'vide') return 'classement vide chez 365Scores alors que la compétition joue';
    if (f.issue === 'panne') return `panne de 365Scores (${f.nature})`;
    if (f.issue === 'table-changee') return 'table changée pendant la lecture';
    // Lot D-3 (f-4) : l'échec venu du client (une erreur inconnue de sa demande) n'est plus dit « de D ou de la base ».
    if (f.issue === 'echec') return echecsDuClient.has(L) ? 'réponse inattendue de 365Scores pour cette compétition (ligne « echec »)' : 'erreur de D ou de la base pour cette compétition (ligne « echec »)';
    // [Lot D-6a (21/12/2026) : changé] Le retard d'aujourd'hui (avec son match) garde son texte daté ; celui de la règle (f)
    // (sans match), et « retard-magasin », disent l'écart de matchs joués.
    if (f.issue === 'retard-365' && f.match) return `365Scores n’a pas encore compté le match commencé le ${aLHeureDeParis365(f.match)}`;
    if (f.issue === 'retard-365' || f.issue === 'retard-magasin') return `matchs joués différents entre 365Scores et nos résultats${f.ecart ? ` (${f.ecart})` : ''}`;
    return arret ? causeDeCetArret() : `issue « ${f.issue} »`; // accès refusé, limite, client fermé, budget, verrou : l'arrêt
  };
  const pasRelus = lignesPasRelu365({ aLire: [...aLire, ...retenues], faites, ms: t0, cause: causeDe });
  // Lot D-2c (constat Y a) : les compétitions suivies, pour retirer les lignes de celles qui ne le sont plus. Lot D-2d
  // (constat W) : + la liste du magasin (une ligne ne part que si sa compétition n'y a plus aucune table) ; les compétitions
  // dont les lignes partent, et une liste des suivies vide alors que l'alerte avait des lignes, sont dites au résumé.
  const { value: valeur, lignesNeuves, retirees, suiviesManquantes } = alerteClassements365({ avant: avant?.alerte ?? null, faites, pasRelus, ms: t0, suivies: suivies.map((s) => s.league), auMagasin });
  const bilanEnMots = [
    // [Lot D-6a (21/12/2026) : ajout de « (dont N avec les tableaux de nos résultats) »]
    c.ecrites ? `${pluriel(c.ecrites, 'écrite', 'écrites')}${c.ecritesAvecNosTableaux ? ` (dont ${c.ecritesAvecNosTableaux} avec les tableaux de nos résultats)` : ''}` : null,
    c.identiques ? pluriel(c.identiques, 'identique', 'identiques') : null,
    c.verifiees ? pluriel(c.verifiees, 'vérifiée', 'vérifiées') : null,
    c.refusees ? pluriel(c.refusees, 'refusée', 'refusées') : null
  ].filter(Boolean).join(', ');
  // Lot D-2d (constat W) : la compétition dont les lignes d'alerte partent est nommée une fois, à la passe qui les retire ;
  // une liste des suivies vide alors que l'alerte avait des lignes : rien n'est retiré, et c'est dit (l'étape en « warn »).
  // Lot D-2e (constat T, décision du § 1 de la consigne) : aucune compétition suivie MÊME SANS ligne d'avant (magasin des
  // classements vide, ou aucune table assez récente) : rien n'est lu, et c'est dit, l'étape en « warn » (avant : « ok » et
  // « 0 compétition lue sur 0 à lire », à chaque passe, sans un mot).
  const aucuneSuivie = suivies.length === 0;
  const ditW = [
    retirees.length ? ` Ligne(s) d’alerte retirée(s), compétition plus suivie et sans table au magasin : ${retirees.join(', ')}.` : '',
    suiviesManquantes ? ' Aucune compétition suivie alors que l’alerte avait des lignes : rien n’est retiré de l’alerte, à regarder (la liste du magasin des classements a-t-elle été lue ?).'
      : aucuneSuivie ? ' Aucune compétition suivie : rien lu, à regarder (la liste du magasin des classements a-t-elle été lue ?).' : ''
  ].join('');
  const summary = `${pluriel(c.lues, 'compétition lue', 'compétitions lues')} sur ${aLire.length} à lire${bilanEnMots ? ` (${bilanEnMots})` : ''}, ${pluriel(requetes, 'requête', 'requêtes')}`
    + `${reste.length ? `, ${reste.length} pour la passe suivante` : ''}${arret ? `. ${arret.detail}` : '.'}${ditW}`;
  return {
    status: statutClassements365({ lignesNeuves, arret, suiviesManquantes: suiviesManquantes || aucuneSuivie }),
    summary,
    details: {
      passe: p.id, jourParis, heureParis: `${deuxChiffres365(paris.heure)}:${deuxChiffres365(paris.minute)}`, mardiRef, aLire, faites, lus, arret, arretDuJour,
      requetes, faitsAuDebut, faitsDuJour: faitsDuJour(), plafonds: { ...P }, relusEnDirect, essaisVides, essaisEnEchec, relusEnRetard,
      retenues: retenues.map((x) => x.league), refus, notes, notesDites: [...notesDites],
      compte: c, tablesNeuves: c.tablesNeuves, tetesDeplacees: c.tetesDeplacees, zonesInconnues: c.zonesInconnues, reste, alerte: valeur,
      // [Lot D-6a (21/12/2026) : ajout] La mémoire des écarts de matchs joués ; le temps de chaque lecture de nos résultats.
      ecartsDeJoues, bilansMs, bilansMsTotal: Object.values(bilansMs).reduce((s, x) => s + x, 0)
    },
    changed: c.tablesEcrites > 0 || c.tetesDeplacees > 0,
    alert: { key: 'classements365', value: valeur }
  };
}
// [Lot D-2a (14/12/2026) : ajout, fin]

// ---------------------------------------------------------------------------
// Les étapes
// ---------------------------------------------------------------------------
/**
 * Relecture Fable I7 (04/12/2026) : une étape 365 qui lève (verrou OneDrive, bogue) ne remet plus ses compteurs à zéro
 * et n'efface plus son alerte. Sans ce filet, runOnce (matchStatsAutoRefresh.js, gelé) la note « error » SANS details :
 * à la passe suivante, derniersDetails rend null (compteur source365 et espnMuet repartis de zéro) et l'alerte source365
 * est effacée alors que 365Scores refuse toujours. Ici : « error », les details d'avant recopiés (+ exception,
 * exceptionsDeSuite), aucune clé `alert` (recordPass laisse l'alerte telle quelle), aucun repère (ni ok ni warn).
 */
export function sansPerteSurException365(key, run) {
  return async (ctx) => {
    try {
      return await run(ctx);
    } catch (error) {
      const avant = ctx?.derniersDetails?.(key) ?? null;
      const message = String(error?.message ?? error).slice(0, 300);
      const n = (Number(avant?.exceptionsDeSuite) || 0) + 1;
      console.error(`[365] ${key} en échec (${n} de suite) : ${message}`);
      return {
        status: 'error',
        summary: `En échec : ${message}${n > 1 ? ` (${n} actualisations de suite)` : ''}. Compteurs et alerte d'avant gardés.`,
        details: { ...(avant && typeof avant === 'object' ? avant : {}), exception: message, exceptionsDeSuite: n },
        changed: false
      };
    }
  };
}

export function creerEtapes365(deps = dependancesParDefaut365()) {
  const due = () => !fotmobOuvert();
  const pourquoiPasDue = () => (fotmobOuvert() ? RAISON_FOTMOB_OUVERT : 'Pas due à cette passe.');
  return [
    { key: 'calendrier365', label: 'Calendrier (365Scores)', due, pourquoiPasDue, run: sansPerteSurException365('calendrier365', (ctx) => lancerCalendrier365(ctx, deps)) },
    { key: 'resultats365', label: 'Résultats (365Scores, contrôlés par ESPN)', due, pourquoiPasDue, run: sansPerteSurException365('resultats365', (ctx) => lancerResultats365(ctx, deps)) },
    // Lot E2a (07/12) : due seulement si le magasin des statistiques est branché (les essais d'avant ne le fabriquent pas).
    { key: 'statistiques365', label: 'Statistiques d’équipe (365Scores)', due: () => due() && typeof deps.statistiques365 === 'function', pourquoiPasDue: () => (fotmobOuvert() ? RAISON_FOTMOB_OUVERT : typeof deps.statistiques365 !== 'function' ? 'Magasin des statistiques non branché : étape sautée.' : 'Pas due à cette passe.'), run: sansPerteSurException365('statistiques365', (ctx) => lancerStatistiques365(ctx, deps)) },
    // [Lot D-2a (14/12/2026) : ajout, début] L'étape D, APRÈS les résultats et les statistiques (R2-1 : E2a ne voit pas
    // ses requêtes, T55) ; due seulement si le magasin des classements est branché (T56).
    { key: 'classements365', label: 'Classements officiels (365Scores)', due: () => due() && typeof deps.classements365 === 'function', pourquoiPasDue: () => (fotmobOuvert() ? RAISON_FOTMOB_OUVERT : typeof deps.classements365 !== 'function' ? 'Magasin des classements non branché : étape sautée.' : 'Pas due à cette passe.'), run: sansPerteSurException365('classements365', (ctx) => lancerClassements365(ctx, deps)) }
    // [Lot D-2a (14/12/2026) : ajout, fin]
  ];
}

export const ETAPES_365 = creerEtapes365();
