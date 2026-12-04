/**
 * hoteEspn.js — L'HÔTE ESPN partagé : une file, une fermeture et un compteur pour TOUT ce que l'appli demande à ESPN
 * (lot A2 de la séance 365Scores, annexe H.4 (d) et (e), écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * espnOdds.js et espnMatchStatsProvider.js passent par lui aujourd'hui ; la future lectureEspn.js (C-3) y passera
 * aussi : un refus reçu par l'un ferme ESPN pour tous, et le compte des requêtes montré à Pierre est le vrai.
 *
 *   creerHoteEspn({ fetchImpl, pauseMs = 1000, fichierSante = null, horloge, santeLue, … })
 *   → { lire, etat, sante, rouvrir, enregistrerSante, reglages }
 *   hotePartageEspn() : L'hôte de l'appli (data/runtime/sante-espn.json), créé au premier appel, jamais à l'import ;
 *   poserHotePartageEspn(hote) : le remplace (essais) et rend l'ancien.
 *
 * LES RÈGLES (R1, les mêmes que client365.js) :
 *  - UNE SEULE FILE : chaque requête part `pauseMs` (1 s) au moins après la fin de la précédente, toutes sortes et tous
 *    modules confondus.
 *  - Un seul en-tête : `Accept: application/json` (ni User-Agent de navigateur, ni Referer, ni Origin, rien qui nomme
 *    le projet).
 *  - 401 ou 403 (« accès refusé ») et 429 (« trop de demandes ») : AUCUNE redemande ; l'hôte se FERME — chaque lecture
 *    suivante, de n'importe quel module, rend aussitôt une ErreurEspn « ferme », sans requête. `rouvrir()` ne lève pas
 *    une telle fermeture avant 180 min, et la fermeture gardée dans sante-espn.json est REPRISE au démarrage tant
 *    qu'elle a moins de 180 min (`pasAvant` dit quand rouvrir).
 *  - 5xx, délai dépassé ou réseau coupé : au plus UNE redemande, après `repriseMs` (5 s). Tout le reste : aucune.
 *  - Les statuts `sansDonnees` d'une lecture (400 et 404 pour espnOdds.js : un slug ou un jour qu'ESPN ne connaît pas)
 *    sont une réponse, pas une panne : { statut, donnees: null }.
 *  - Après `pannesAvantArret` (5) pannes de suite (5xx, réseau, réponse illisible, autre refus), l'hôte se ferme
 *    aussi ; « introuvable » (404) n'est pas une panne. `rouvrir()` lève cette fermeture-là sans délai.
 *  - Aucun budget n'est imposé ici : les cotes ESPN sont « à mesurer » (G.3) ; les compteurs par jour UTC et par sorte
 *    (`parType`, dont « cotes ») le permettront à lectureEspn.js (20 par passe, 80 par jour, D.8).
 *  - Toute erreur est une ErreurEspn : `nature` (NATURES_ESPN), `type` (TYPES_ESPN), `statut` (le statut HTTP, null
 *    sans réponse), `url`, `sansRequete`, `requetes`.
 * -----------------------------------------------------------------------
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonFile, writeJsonAtomic } from '../../utils/atomicJson.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SOURCE_ESPN = 'espn';
/** Le seul en-tête envoyé (R1). */
export const ENTETES_ESPN = Object.freeze({ Accept: 'application/json' });
/** Le fichier de santé de l'appli (D.8) ; les essais passent null ou un fichier à eux. */
export const FICHIER_SANTE_ESPN = path.resolve(__dirname, '../../../data/runtime/sante-espn.json');
export const VERSION_SANTE_ESPN = 1;

/** Les réglages par défaut. */
export const REGLAGES_ESPN = Object.freeze({
  pauseMs: 1_000,
  delaiMs: 20_000,
  repriseMs: 5_000,
  pannesAvantArret: 5,
  ecritureSanteMs: 60_000,
  joursGardes: 14,
  reouvertureMs: 10_800_000
});

/** Les sortes de lecture, comptées à part dans la santé. */
export const TYPES_ESPN = Object.freeze({
  cotes: 'Cotes (espnOdds.js : tableau du jour, tableau d’une compétition, cotes « core » d’une rencontre)',
  'tableau-jour': 'Tableau du jour, toutes compétitions (lectureEspn.js, C-3)',
  'tableau-ligue': 'Tableau d’une compétition (lectureEspn.js, C-3)',
  'stats-tableau': 'Matchs d’une ligue à une date (espnMatchStatsProvider.js)',
  'stats-match': 'Statistiques d’un match (espnMatchStatsProvider.js)',
  'stats-classement': 'Classement d’une ligue (espnMatchStatsProvider.js)'
});

/** La nature d'un échec, en mots simples. */
export const NATURES_ESPN = Object.freeze({
  'acces-refuse': 'accès refusé (401/403) : ESPN refuse l’appli — hôte fermé, aucune redemande',
  limite: 'trop de demandes (429) — hôte fermé, aucune redemande',
  serveur: 'erreur du serveur (5xx)',
  introuvable: 'introuvable (404)',
  refus: 'demande refusée (autre 4xx)',
  illisible: 'réponse illisible (pas du JSON)',
  reseau: 'pas de réponse (délai dépassé ou réseau coupé)',
  autre: 'réponse inattendue',
  ferme: 'hôte ESPN fermé : aucune requête',
  parametre: 'demande mal formée : aucune requête'
});

const SANS_REQUETE = new Set(['ferme', 'parametre']);
/** Ferment l'hôte, sans redemande. */
const FERMANTES = new Set(['acces-refuse', 'limite']);
/** Seules natures redemandées, une fois. */
const REDEMANDABLES = new Set(['serveur', 'reseau']);
/** Comptent pour l'arrêt après K pannes de suite (« introuvable » n'en est pas une, comme pour 365Scores). */
const PANNES = new Set(['serveur', 'reseau', 'illisible', 'refus', 'autre']);

/** Une erreur de l'hôte : jamais un « rien ». */
export class ErreurEspn extends Error {
  constructor(nature, message, { type = null, statut = null, url = null, requetes = 0 } = {}) {
    super(message);
    this.name = 'ErreurEspn';
    this.nature = nature;
    this.type = type;
    this.statut = statut;
    this.url = url;
    this.sansRequete = SANS_REQUETE.has(nature);
    this.requetes = requetes;
  }
}

const jourIso = (t) => new Date(t).toISOString().slice(0, 10);
const estObjet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Une adresse d'ESPN, en https (site.api, sports.core.api, cdn…). */
function urlEspn(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'espn.com' || u.hostname.endsWith('.espn.com'));
  } catch {
    return false;
  }
}

function natureDuStatut(statut) {
  if (statut === 401 || statut === 403) return 'acces-refuse';
  if (statut === 429) return 'limite';
  if (statut >= 500) return 'serveur';
  if (statut === 404) return 'introuvable';
  if (statut >= 400) return 'refus';
  return 'autre';
}

// ---------------------------------------------------------------------------
// La santé : la forme de sante-365.json (D.8)
// ---------------------------------------------------------------------------

const typeVide = () => ({ requetes: 0, redemandes: 0, reussites: 0, echecs: 0, erreursDeSuite: 0, derniereReussite: null, derniereErreur: null });
const jourVide = () => ({ requetes: 0, redemandes: 0, reussites: 0, echecs: 0, refus: {}, parType: {} });
const plusRecent = (a, b) => (!a ? b ?? null : !b ? a : a > b ? a : b);

function santeNeuve(maintenant) {
  return {
    version: VERSION_SANTE_ESPN,
    source: SOURCE_ESPN,
    depuis: new Date(maintenant).toISOString(),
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
    parJour: {}
  };
}

/** Une fermeture sur refus (401, 403, 429), avec `pasAvant` : l'heure où `rouvrir()` pourra la lever. */
function fermetureSurRefus(f, reouvertureMs) {
  const t = Date.parse(f.le);
  return { le: f.le, raison: f.raison, type: f.type ?? null, nature: f.nature ?? f.raison, statut: f.statut ?? null, message: String(f.message ?? '').slice(0, 200), pasAvant: new Date(t + reouvertureMs).toISOString() };
}

/**
 * La santé d'un hôte neuf qui reprend un sante-espn.json déjà écrit (`lu`, ou null) : les compteurs PAR JOUR UTC, la
 * dernière réussite, la dernière erreur, et une fermeture sur refus de moins de `reouvertureMs` (180 min). Pure.
 */
export function reprendreSanteEspn(lu, { maintenant = Date.now(), joursGardes = REGLAGES_ESPN.joursGardes, reouvertureMs = REGLAGES_ESPN.reouvertureMs } = {}) {
  const s = santeNeuve(maintenant);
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

/** L'état de l'hôte, avec les mots de sourceHealth.js (ok, a-surveiller, en-panne, inconnu). Pure. */
export function etatDeLaSanteEspn(s, { pannesAvantArret = REGLAGES_ESPN.pannesAvantArret } = {}) {
  if (s?.ferme) {
    const pourquoi = s.ferme.raison === 'pannes-de-suite' ? `${pannesAvantArret} pannes de suite, la dernière : ${NATURES_ESPN[s.ferme.nature] ?? s.ferme.nature}` : NATURES_ESPN[s.ferme.nature] ?? s.ferme.nature;
    return { etat: 'en-panne', raison: `hôte ESPN fermé le ${s.ferme.le} : ${pourquoi}${s.ferme.statut ? ` (${s.ferme.statut})` : ''}${s.ferme.pasAvant ? ` ; pas de réouverture avant le ${s.ferme.pasAvant}` : ''}` };
  }
  if ((s?.erreursDeSuite ?? 0) >= pannesAvantArret) return { etat: 'en-panne', raison: `${s.erreursDeSuite} lectures en échec de suite (${NATURES_ESPN[s.derniereErreur?.nature] ?? 'échec'})` };
  if ((s?.erreursDeSuite ?? 0) > 0) return { etat: 'a-surveiller', raison: `${s.erreursDeSuite} lecture(s) en échec de suite, la dernière le ${s.derniereErreur?.le ?? '?'}` };
  if (s?.derniereReussite) return { etat: 'ok', raison: null };
  return { etat: 'inconnu', raison: 'aucune réponse notée' };
}

// ---------------------------------------------------------------------------
// L'hôte
// ---------------------------------------------------------------------------

const HORLOGE_REELLE = Object.freeze({
  maintenant: () => Date.now(),
  attendre: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
});

/**
 * Un hôte ESPN, avec SA file. Options : `fetchImpl` (injecté par les essais), `fichierSante` (null = jamais écrit),
 * `horloge` ({ maintenant(), attendre(ms) }), `santeLue` (un sante-espn.json déjà lu, à la place du fichier : essais),
 * et les clés de REGLAGES_ESPN.
 */
export function creerHoteEspn(options = {}) {
  const r = { ...REGLAGES_ESPN };
  for (const cle of Object.keys(REGLAGES_ESPN)) if (Number.isFinite(options[cle])) r[cle] = options[cle];
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const horloge = options.horloge ?? HORLOGE_REELLE;
  const fichierSante = options.fichierSante ?? null;
  const reprise = () => ({ maintenant: horloge.maintenant(), joursGardes: r.joursGardes, reouvertureMs: r.reouvertureMs });

  let sante = santeNeuve(horloge.maintenant());
  if (options.santeLue !== undefined) sante = reprendreSanteEspn(options.santeLue, reprise());
  else if (fichierSante) {
    try {
      sante = reprendreSanteEspn(readJsonFile(fichierSante, null), reprise());
    } catch (error) {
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
    sante.refus[nature] = (sante.refus[nature] ?? 0) + 1;
    j.refus[nature] = (j.refus[nature] ?? 0) + 1;
    sante.dernierRefus = { le: le(), type, nature, message: String(message).slice(0, 200) };
    return new ErreurEspn(nature, message, { type, ...extra });
  }

  function aEcrire() {
    const { etat, raison } = etatDeLaSanteEspn(sante, { pannesAvantArret: r.pannesAvantArret });
    return JSON.parse(JSON.stringify({ ...sante, etat, raison }));
  }
  /** Écrit sante-espn.json maintenant (fin de passe). Ne lève jamais. */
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
        derniereErreur: etat.derniereErreur ?? avant?.derniereErreur ?? null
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
      const reponse = await fetchImpl(url, { method: 'GET', headers: { ...ENTETES_ESPN }, signal: controle.signal });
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
        return { ok: true, statut, payload: JSON.parse(texte) };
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
   * UNE lecture (une requête, au plus une redemande), dans la file. `type` : une clé de TYPES_ESPN. `sansDonnees` : les
   * statuts qui veulent dire « rien ici » (une réponse, pas une panne). `redemande` faux : aucune redemande (un
   * appelant à qui il ne reste qu'une requête). Rend { url, statut, donnees, requetes, releveLe } ; lève une ErreurEspn.
   */
  function lire(url, { type, delai = r.delaiMs, redemande = true, sansDonnees = [] } = {}) {
    if (!Object.hasOwn(TYPES_ESPN, String(type))) return Promise.reject(refuser('parametre', type ?? null, `sorte de lecture inconnue : ${type}`, { url }));
    if (!urlEspn(url)) return Promise.reject(refuser('parametre', type, `adresse hors d’ESPN : ${String(url).slice(0, 120)}`, { url }));
    const permis = new Set((Array.isArray(sansDonnees) ? sansDonnees : []).filter((x) => Number.isInteger(x) && x >= 400 && x < 500 && ![401, 403, 429].includes(x)));
    const attenteMax = Number.isFinite(delai) && delai > 0 ? delai : r.delaiMs;
    return dansLaFile(async () => {
      let premiere = null;
      let requetes = 0;
      for (let essai = 0; essai < 2; essai++) {
        if (sante.ferme) {
          const message = `hôte ESPN fermé depuis le ${sante.ferme.le} (${NATURES_ESPN[sante.ferme.nature] ?? sante.ferme.nature})${sante.ferme.pasAvant ? `, pas de réouverture avant le ${sante.ferme.pasAvant}` : ''} : aucune requête`;
          if (premiere) {
            // La redemande n'a pas pu partir : la lecture est en échec sur sa première réponse.
            noterEchec(type, premiere);
            throw refuser('ferme', type, `${message} (première réponse : ${premiere.message})`, { url, requetes, statut: premiere.statut });
          }
          throw refuser('ferme', type, message, { url, requetes });
        }
        let attente = finPrecedente === null ? 0 : finPrecedente + r.pauseMs - horloge.maintenant();
        if (premiere) attente = Math.max(attente, premiere.finLe + r.repriseMs - horloge.maintenant());
        if (attente > 0) await horloge.attendre(attente);
        noterRequete(type, essai > 0);
        requetes++;
        let lu;
        try {
          lu = await uneRequete(url, attenteMax);
        } finally {
          finPrecedente = horloge.maintenant();
        }
        if (lu.ok || permis.has(lu.statut)) {
          noterReussite(type);
          ecrireSiDu(false);
          return { url, statut: lu.statut, donnees: lu.ok ? lu.payload : null, requetes, releveLe: le() };
        }
        const erreur = new ErreurEspn(lu.nature, lu.message, { type, statut: lu.statut, url, requetes });
        if (REDEMANDABLES.has(lu.nature) && essai === 0 && redemande !== false) {
          premiere = Object.assign(erreur, { finLe: finPrecedente });
          continue;
        }
        noterEchec(type, erreur);
        ecrireSiDu(false);
        throw erreur;
      }
      throw new ErreurEspn('autre', 'lecture sans issue', { type, url, requetes });
    });
  }

  /** Où en est l'hôte : fermé ou non, requêtes du jour (par sorte), séries d'échecs, état (mots de sourceHealth.js). */
  function etat() {
    const s = etatDeLaSanteEspn(sante, { pannesAvantArret: r.pannesAvantArret });
    const duJour = sante.parJour[aujourdhui()] ?? null;
    return {
      ...s,
      ferme: sante.ferme ? { ...sante.ferme } : null,
      jourUtc: aujourdhui(),
      requetesDuJour: duJour?.requetes ?? 0,
      parTypeDuJour: { ...(duJour?.parType ?? {}) },
      erreursDeSuite: sante.erreursDeSuite,
      pannesDeSuite: sante.pannesDeSuite
    };
  }

  /**
   * Rouvre l'hôte (début d'une nouvelle passe). Rend la fermeture levée, ou null. Une fermeture sur refus (401, 403, 429)
   * de moins de `reouvertureMs` (180 min) n'est PAS levée : null, et l'hôte reste fermé. Après K pannes : levée.
   */
  function rouvrir() {
    const avant = sante.ferme;
    if (avant && FERMANTES.has(avant.raison) && !(horloge.maintenant() - Date.parse(avant.le) >= r.reouvertureMs)) return null;
    sante.ferme = null;
    sante.pannesDeSuite = 0;
    return avant;
  }

  return { lire, etat, sante: aEcrire, rouvrir, enregistrerSante, reglages: Object.freeze({ ...r }) };
}

let partage = null;
/** L'hôte ESPN de l'appli (passe et boucles) : une seule file pour tout ESPN, sante-espn.json dans data/runtime. */
export function hotePartageEspn() {
  partage ??= creerHoteEspn({ fichierSante: FICHIER_SANTE_ESPN });
  return partage;
}

/** Pose L'hôte partagé (les essais : un hôte à faux fetch et sans fichier) et rend l'ancien ; null : il sera recréé. */
export function poserHotePartageEspn(hote) {
  const avant = partage;
  partage = hote ?? null;
  return avant;
}
