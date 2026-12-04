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
export const COUT_MAX_365 = Object.freeze({ jour: 4, feuille: 2, calendrier: 10 });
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
  return { jour: garde('jour', client.jour), feuille: garde('feuille', client.feuille), calendrier: garde('calendrier', client.calendrier), etat: () => client.etat(), sante: () => client.sante?.() };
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
    { key: 'resultats365', label: 'Résultats (365Scores, contrôlés par ESPN)', due, pourquoiPasDue, run: sansPerteSurException365('resultats365', (ctx) => lancerResultats365(ctx, deps)) }
  ];
}

export const ETAPES_365 = creerEtapes365();
