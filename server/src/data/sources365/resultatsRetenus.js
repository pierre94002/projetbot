/**
 * resultatsRetenus.js — LA MÉMOIRE DES RÉSULTATS 365Scores d'une passe à l'autre (lot C-4 du branchement 365Scores,
 * conception C-E1 § 1.3, § 4.4 à § 4.8 ; annexes D.1, D.2, D.5, D.6, D.7, D.9, H.1, H.5 ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * Perdre `resultats-365.json`, ou l'écraser par un état vide, bloque des paris ou efface des alertes sans bruit : mieux
 * vaut une passe qui n'écrit rien qu'un fichier effacé. Aucun réseau, aucune base ; ne connaît ni bets.json ni le
 * magasin. Tout lui est donné : les deux chemins, l'horloge `maintenant`, l'identifiant de `passe`, `liensDe`.
 *
 *   const r = ouvrirResultatsRetenus({ chemin, cheminCorrections, maintenant, passe, liensDe })
 *
 * - Fichier absent : état neuf. Présent mais illisible (readJsonFile lève) ou de forme inconnue : `r.disponible` faux,
 *   `r.raison` dit pourquoi, et PLUS AUCUNE écriture de toute la passe (jamais d'état vide écrit par-dessus).
 * - La porte décide (porteEspn.js) ; ce module compte et garde. `noterDecision` recopie `verdict`, `motif`, `controle`,
 *   `apres.*` et `dernierePasse` ; une passe ne compte qu'une fois par entrée ; `passesSansConfirmation` ne monte que
 *   pour une observation absente, ambiguë ou en erreur (jamais pour un essai non fait faute de budget). Le délai des
 *   alertes est celui de la porte (`alerte.due`) : il n'est pas réappliqué ici.
 * - Écriture du fichier (D.6, H.1 point 6) : `noterIntention` avant l'écriture 1, `finDeMatchTraite` (une écriture tous
 *   les 10 matchs), `cloturer` dans le `finally` de l'étape. Une écriture qui échoue est dite ; l'état reste en mémoire.
 * - `liensDe(objet)` → { paris: [...], pronostics: [...] } : l'objet est une entrée (D.1) ou une ligne racine
 *   ({ source_ref?, league, date, home, away }).
 * Champs ajoutés au format D.1 (dits au rapport du lot) : `verdictLe`, `decisionLe`, `dernierePasse`, `controle`,
 * `remarque`, `versions`, `calendrier`, `reporteLe`, `espn.etat`, `ecrit.enCours`, `ecrit.resultatFotmob`, `alerte`
 * { sorte, motif, condition, le, donnees }, `correction`, `reglementsARevoir` ; à la racine `lignes`, `compteDeNuit.taux`.
 * -----------------------------------------------------------------------
 */

import { readJsonFile, writeJsonAtomic } from '../../utils/atomicJson.js';
import { competitionDuMagasin } from './competitions365.js';

export const VERSION_FICHIER = 1;
export const TRANCHE_ECRITURE = 10;
export const JOURS_AVANT_PURGE = 30;
export const JOURS_COMPTE_DE_NUIT = 7;
export const MATCHS_MIN_TAUX = 5;
export const TAUX_ESPN_MIN = 0.8;
export const JOURS_HORS_PERIMETRE = 14;
export const HEURES_ESPN_CHAQUE_PASSE = 24;
export const JOURS_HORIZON_ATTENTE = 7;
export const RELECTURE_DE = 2; // J−2
export const RELECTURE_A = 7; // J−7
export const EXEMPLES_MAX = 10;
export const VERDICTS = Object.freeze(['a-lire', 'en-attente', 'espn', 'non-controle', 'divergent', 'refuse', 'deja-connue', 'corrige', 'ecarte']);
export const VERDICTS_FINAUX = Object.freeze(['espn', 'non-controle', 'refuse', 'deja-connue', 'corrige', 'ecarte']);
export const SORTES_DU_COMPTE = Object.freeze(['espn', 'non-controle', 'divergent', 'en-attente', 'refuse']);
export const FINS_CORRIGEES = Object.freeze([null, 'afterextra', 'afterpenalties', 'awarded_win']);
export const SORTES_RACINE = Object.freeze(['absente-chez-365', 'absente-avant-365', 'phase-inconnue', 'espn-muet', 'controle-en-baisse', 'feuilles-muettes']); // feuilles-muettes : relecture Fable I6
export const REPERES = Object.freeze(['fenetreLointaineLe', 'completudeLe', 'relectureEspnLe']);
export const ECRITURES = Object.freeze(['magasin', 'resultats', 'calendrier']);

const JOUR_MS = 86_400_000;
const RE_REF = /^365:[1-9]\d*$/;
const PURGEABLES = new Set(VERDICTS_FINAUX); // [PURGE] jamais a-lire, en-attente ni divergent
const A_ECRIRE = new Set(['espn', 'non-controle', 'corrige']);
const EN_ATTENTE_DE_PIERRE = new Set(['desaccord-trou', 'ecriture-refusee']); // relecture Fable B1 et I2 : seul un geste de Pierre le fait bouger
const OBS_SANS_CONFIRMATION = new Set(['absente', 'ambigu', 'erreur']);
const ETATS_ESSAYES = new Set(['lu', 'erreur', 'ferme']);
const ABSENT = Object.freeze({});

// ---------------------------------------------------------------------------
// Jours, matchs, textes
// ---------------------------------------------------------------------------

const FORMAT_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Le jour de Paris d'un instant (AAAA-MM-JJ) ; en décembre, il change à 23:00Z. */
export function jourParis(instant) {
  const t = instant instanceof Date ? instant.getTime() : typeof instant === 'number' ? instant : Date.parse(instant);
  if (!Number.isFinite(t)) return null;
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const decaler = (jour, n) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);
const ecartJours = (de, a) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / JOUR_MS);
const RE_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const copie = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

/**
 * `<match>` de D.9 : « Domicile – Extérieur du JJ/MM ». Lot C-6 (03/12/2026) : un club hors de la table a `nom` null ;
 * son nom 365Scores (`nom365`) est montré à la place, « ? » seulement si les deux manquent.
 */
export function libelleMatch(e) {
  const [, m, j] = RE_JOUR.test(String(e?.date ?? '')) ? e.date.split('-') : [null, '??', '??'];
  return `${e?.home?.nom ?? e?.home?.nom365 ?? '?'} – ${e?.away?.nom ?? e?.away?.nom365 ?? '?'} du ${j}/${m}`;
}
const sc = (s) => (Array.isArray(s) && s.length === 2 ? `${s[0]}-${s[1]}` : s && typeof s === 'object' && 'home' in s ? `${s.home}-${s.away}` : '?');
const scoreListe = (s) => (Array.isArray(s) ? s : s && typeof s === 'object' ? [s.home, s.away] : null);
export const MOTS_DE_FIN = { null: 'fin normale', afterextra: 'prolongation', afterpenalties: 'tirs au but', awarded_win: 'tapis vert' };
export const motFin = (f) => MOTS_DE_FIN[String(f ?? null)] ?? 'fin inconnue';
/**
 * La même fin APRÈS un score, pour les textes de Mes paris (lot C-7, reprise 1, 03/12/2026) : D.9 « 365Scores donne 2-0
 * après prolongation, ESPN 1-0 en fin normale » et E.1 « ESPN dit : 2-1 après prolongation ». La conception ne donne que
 * ces deux-là ; « aux tirs au but », « sur tapis vert » et « avec une fin inconnue » sont ajoutés par le lot C-7.
 */
export const MOTS_DE_FIN_APRES = { null: 'en fin normale', afterextra: 'après prolongation', afterpenalties: 'aux tirs au but', awarded_win: 'sur tapis vert' };
export const motFinApres = (f) => MOTS_DE_FIN_APRES[String(f ?? null)] ?? 'avec une fin inconnue';

/** Les textes de la colonne « Alerte » de D.9 (et D.7), à la lettre ; `source365` est au lot C-6. */
const TEXTES = {
  'espn-muet': () => 'ESPN illisible depuis 2 actualisations : les résultats passent en « non contrôlé ».',
  // Relecture Fable I6 (04/12/2026) : feuilles de match toutes en échec (etapes365.js, PASSES_FEUILLES_MUETTES).
  'feuilles-muettes': (d) => `Feuilles de match de 365Scores illisibles depuis ${d.passes ?? 2} actualisations : aucun résultat de 365Scores n’est écrit.`,
  incoherent: (d) => `Fin incohérente chez 365Scores : ${d.match}. Rien n'est écrit ; à trancher dans corrections-365.json.`,
  'prolongation-en-championnat': (d) => `Prolongation annoncée en championnat, sans ESPN : ${d.match}.`,
  'au-dela-90-sans-espn': (d) =>
    d.motif === 'au-dela-90-non-controle' ? `Prolongation non confirmée par ESPN : ${d.match}.` : `Prolongation sans contrôle possible (compétition hors ESPN) : ${d.match}.`,
  'statut-inconnu': (d) => `Statut inconnu chez 365Scores depuis 24 h : ${d.match} (« ${d.statut365 ?? '…'} »).`,
  attribue: (d) => `Match attribué sur tapis vert : ${d.match}. Non compté au classement calculé (§ 4.6).`,
  annule: (d) => `Match annulé, visé par un pari : ${d.match}.`,
  abandonne: (d) => `Match arrêté, visé par un pari : ${d.match}.`,
  'espn-non-finie': (d) => `ESPN donne ${d.match} non terminé ; 365Scores, fini.`,
  'fin-espn-non-reconnue': (d) => `Fin ESPN non reconnue (${d.statutEspn ?? '?'}) : ${d.match}.`,
  divergent: (d) => {
    const v = d.versions ?? {};
    if (d.motif === 'fin-differente') return `365Scores ${sc(v.s365?.score)} (${motFin(v.s365?.fin)}) ; ESPN ${sc(v.espn?.score)} (${motFin(v.espn?.fin)}) : ${d.match}.`;
    return `365Scores ${sc(v.s365?.score)} ; ESPN ${sc(v.espn?.score)} : ${d.match}.`;
  },
  'sens-inverse': (d) => `Clubs en sens inverse chez ESPN ou au magasin : ${d.match}.`,
  'hors-perimetre': (d) => `Club inconnu (« ${d.club ?? '…'} ») en ${d.competition}, avec un pari ou un pronostic ce jour-là.`,
  'competition-inconnue': (d) => `Compétition inconnue chez 365Scores (${d.id}) : ${d.n} matchs non lus.`,
  'desaccord-magasin': (d) =>
    d.variante === 'fin-inconnue' ? `Fin inconnue au magasin, prolongation chez 365Scores : ${d.match}.` : `Le magasin dit ${sc(d.magasin)}, 365Scores ${sc(d.s365)} : ${d.match}.`,
  'collision-de-cle': (d) => `Clé déjà prise dans une autre compétition : ${d.match}.`,
  'desaccord-trou': (d) => `Désaccord avec le résultat FotMob du trou : FotMob ${sc(d.fotmob)}, 365Scores ${sc(d.s365)} (${d.match}).`,
  // Relecture Fable I2 (04/12/2026) : écriture refusée après la décision (etapes365.js, enAttenteApresRefus).
  'ecriture-refusee': (d) => `Résultat de 365Scores non enregistré (${d.origine ?? '…'}${d.raison ? ` : ${d.raison}` : ''}) : ${d.match}. Rien n'est écrit ; réglez les paris liés à la main.`,
  // Relecture Fable argent-7 (04/12/2026) : le pari EST revu à la 90e (settlementService, rattachement à la rangée 365Scores
  // et son déroulé) ; il reste sur le score final si le déroulé est incomplet. Le texte disait le contraire.
  'trou-prolongation': (d) =>
    `Match du trou allé au-delà de 90 min : paris réglés d'abord sur le score final, revus sur le score à la 90e si le déroulé 365Scores le donne ; à vérifier : ${d.match}${Array.isArray(d.liste) && d.liste.length ? ` (${d.liste.join(' ; ')})` : ''}`,
  'absente-avant-365': (d) => `Match d'avant le 30/11 absent du magasin : 365Scores ${sc(d.s365)}, ESPN ${d.verdictEspn ?? '?'}. Rien n'est écrit.`,
  'absente-chez-365': (d) => `Rencontre du calendrier introuvable chez 365Scores : ${d.match}.`,
  'phase-inconnue': (d) => `Phase inconnue chez 365Scores : clé par défaut pour ${d.competition}.`,
  'controle-en-baisse': (d) => `Contrôle ESPN en baisse en ${d.competition} : ${Math.floor(Number(d.taux) * 100)} % sur ${JOURS_COMPTE_DE_NUIT} jours.`,
  'correction-a-revoir': (d) => `Correction enregistrée pour ${d.match} : des paris ou pronostics déjà réglés sur ce match sont à revoir.`
};
export const SORTES_AVEC_TEXTE = Object.freeze(Object.keys(TEXTES));

/** Le texte d'une ligne de l'alerte `controle365` (D.9, colonne « Alerte »). Une sorte inconnue lève. */
export function texteAlerte(sorte, donnees = {}) {
  const f = TEXTES[sorte];
  if (!f) throw new Error(`texteAlerte : sorte inconnue « ${sorte} »`);
  return f(donnees ?? {});
}

/** Les trois écritures (ou le magasin seul, cas (b) de H.1) sont-elles faites ? */
export function ecrituresManquantes(e) {
  const w = e?.ecrit ?? {};
  return w.resultatFotmob === true ? !w.magasinLe : !(w.magasinLe && w.resultatsLe && w.calendrierLe);
}
const dejaEcrite = (e) => Boolean(e?.ecrit && (e.ecrit.magasinLe || e.ecrit.resultatsLe || e.ecrit.calendrierLe));

function etatNeuf() {
  return {
    version: VERSION_FICHIER,
    majLe: null,
    rencontres: {},
    reperes: { fenetreLointaineLe: null, completudeLe: null, relectureEspnLe: null, echecsLointains: {} },
    lignes: {},
    compteDeNuit: null
  };
}
function completer(lu) {
  lu.reperes = lu.reperes && typeof lu.reperes === 'object' ? lu.reperes : {};
  for (const r of REPERES) if (!(r in lu.reperes)) lu.reperes[r] = null;
  if (!lu.reperes.echecsLointains || typeof lu.reperes.echecsLointains !== 'object') lu.reperes.echecsLointains = {};
  if (!lu.lignes || typeof lu.lignes !== 'object') lu.lignes = {};
  if (!('compteDeNuit' in lu)) lu.compteDeNuit = null;
  return lu;
}

// ---------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------

export function ouvrirResultatsRetenus({ chemin, cheminCorrections = null, maintenant, passe, liensDe, lireJson = readJsonFile, ecrireJson = writeJsonAtomic } = {}) {
  if (typeof chemin !== 'string' || chemin === '') throw new TypeError('resultatsRetenus : chemin de resultats-365.json manquant');
  if (typeof passe !== 'string' || passe.trim() === '') throw new TypeError('resultatsRetenus : identifiant de passe manquant');
  if (typeof maintenant !== 'function') throw new TypeError('resultatsRetenus : horloge `maintenant` manquante');
  if (typeof liensDe !== 'function') throw new TypeError('resultatsRetenus : fonction `liensDe` manquante');
  const t = () => new Date(maintenant()).getTime();
  const iso = () => new Date(t()).toISOString();

  let etat = etatNeuf();
  let disponible = true;
  let raison = null;
  try {
    const lu = lireJson(chemin, ABSENT);
    if (lu !== ABSENT) {
      if (!lu || typeof lu !== 'object' || Array.isArray(lu) || lu.version !== VERSION_FICHIER || !lu.rencontres || typeof lu.rencontres !== 'object' || Array.isArray(lu.rencontres)) {
        throw new Error('resultats-365.json de forme inconnue (version ou rencontres) : rien n’est écrit tant qu’il ne l’est pas.');
      }
      etat = completer(lu);
    }
  } catch (err) {
    disponible = false; // [ILLISIBLE] plus aucune écriture de toute la passe ; jamais d'état vide écrit par-dessus
    raison = err?.message ?? String(err);
  }

  const compteurs = { ecritures: 0, echecs: [], traites: 0, enAttenteHorsHorizon: 0, anomalies: [] };
  let dernierBilan = { purge: null, compteDeNuit: null, corrections: null };

  function enregistrer(pourquoi = 'demande') {
    if (!disponible) return { ecrit: false, raison };
    etat.majLe = iso();
    try {
      ecrireJson(chemin, etat);
      compteurs.ecritures += 1;
      return { ecrit: true, pourquoi };
    } catch (err) {
      const message = err?.message ?? String(err);
      compteurs.echecs.push({ le: iso(), pourquoi, message });
      return { ecrit: false, pourquoi, erreur: message };
    }
  }

  const entree = (ref) => etat.rencontres[ref] ?? null;
  const exiger = (ref) => {
    const e = etat.rencontres[ref];
    if (!e) throw new Error(`resultatsRetenus : entrée inconnue « ${ref} »`);
    return e;
  };

  /** Crée l'entrée au premier vu (verdict « à lire »), ou complète ses champs d'identité. */
  function voir(ref, infos = {}) {
    if (!RE_REF.test(String(ref))) throw new TypeError(`resultatsRetenus : source_ref invalide « ${ref} »`);
    let e = etat.rencontres[ref];
    if (!e) {
      const now = iso();
      e = etat.rencontres[ref] = {
        gameId: infos.gameId ?? Number(String(ref).slice(4)), league: infos.league ?? null, date: infos.date ?? null, kickoff: infos.kickoff ?? null,
        home: copie(infos.home) ?? null, away: copie(infos.away) ?? null, identite: infos.identite ?? null,
        statut365: null, lectures365: 0, premierVuLe: now, derniereLectureLe: null, fin: null,
        espn: { slug: null, jourNY: null, passesSansConfirmation: 0, passesNonFinie: 0, dernierEssaiLe: null, etat: null, evenement: null },
        verdict: 'a-lire', motif: null, controle: null, verdictLe: now, decisionLe: null, dernierePasse: null, remarque: null, versions: null,
        calendrier: null, ecrit: { enCours: null, magasinLe: null, resultatsLe: null, calendrierLe: null, resultId: null },
        alerte: null, correction: null, reglementsARevoir: false
      };
    } else {
      for (const k of ['gameId', 'league', 'date', 'kickoff', 'home', 'away', 'identite']) if (infos[k] !== undefined && infos[k] !== null) e[k] = copie(infos[k]);
    }
    return e;
  }

  /** Une lecture de la feuille 365Scores : statut et fin S1 (le compte des lectures est celui de la porte). */
  function noterLecture365(ref, { statut365 = null, fin = null } = {}) {
    const e = exiger(ref);
    e.derniereLectureLe = iso();
    if (statut365 !== null) e.statut365 = statut365;
    if (fin) e.fin = copie(fin);
    return e;
  }

  /** Recopie la décision de la porte (forme de porteEspn.js) ; `extra.donnees` complète le texte d'alerte. */
  function noterDecision(ref, d, { donnees = null } = {}) {
    const e = exiger(ref);
    if (!d || typeof d !== 'object') throw new TypeError('resultatsRetenus : décision mal formée');
    const now = iso();
    if ((e.verdict === 'corrige' || e.verdict === 'ecarte') && d.verdict !== e.verdict) {
      return { action: 'aucune', ecrire: false, confirmer: false, ignoree: 'geste de Pierre : jamais repris' };
    }
    // Les passes comptées : une seule fois par entrée et par passe ; seulement ce que la porte a compté pour CETTE passe.
    const dejaComptee = e.dernierePasse === passe;
    const porteACompte = d.dernierePasse === passe;
    const prendre = (ancien, propose, permis) => {
      if (dejaComptee || !porteACompte || !permis) return ancien; // [UNE PASSE]
      return propose === ancien + 1 ? propose : ancien;
    };
    const a = d.apres ?? {};
    e.espn.passesSansConfirmation = prendre(e.espn.passesSansConfirmation, a.passesSansConfirmation, OBS_SANS_CONFIRMATION.has(d.observation)); // [BUDGET]
    e.espn.passesNonFinie = prendre(e.espn.passesNonFinie, a.passesNonFinie, d.observation === 'trouvee');
    e.lectures365 = prendre(e.lectures365, a.lectures365, d.regle === 'S1');
    for (const [champ, v, w] of [['passesSansConfirmation', a.passesSansConfirmation, e.espn.passesSansConfirmation], ['passesNonFinie', a.passesNonFinie, e.espn.passesNonFinie], ['lectures365', a.lectures365, e.lectures365]]) {
      if (Number.isInteger(v) && v !== w) compteurs.anomalies.push({ source_ref: ref, champ, porte: v, garde: w });
    }
    if (porteACompte) e.dernierePasse = passe;
    // Le dernier essai ESPN (seulement s'il a été fait : lu, erreur ou fermé).
    if (d.espn && ETATS_ESSAYES.has(d.espn.etat)) {
      e.espn.slug = d.espn.slug ?? e.espn.slug;
      e.espn.jourNY = d.espn.jourNY ?? e.espn.jourNY;
      e.espn.etat = d.espn.etat;
      e.espn.evenement = copie(d.espn.evenement) ?? null;
      e.espn.dernierEssaiLe = now;
    }
    // Sans verdict (un report) : rien ne change, ni le verdict ni son alerte.
    const memeSituation = d.verdict === null || d.verdict === undefined || (d.verdict === e.verdict && (d.motif ?? null) === e.motif); // [SANS VERDICT]
    if (d.verdict !== null && d.verdict !== undefined) {
      if (!VERDICTS.includes(d.verdict)) throw new TypeError(`resultatsRetenus : verdict inconnu « ${d.verdict} »`);
      if (d.verdict !== e.verdict) e.verdictLe = now;
      e.verdict = d.verdict;
      e.motif = d.motif ?? null;
      e.calendrier = null;
    } else if (d.calendrier === 'postponed') {
      e.calendrier = 'postponed';
      e.reporteLe = now;
    }
    if (d.controle) e.controle = d.controle;
    if (d.versions !== undefined && d.versions !== null) e.versions = copie(d.versions);
    else if (!memeSituation) e.versions = null;
    e.remarque = d.remarque ?? null;
    e.decisionLe = now;
    // L'alerte : montrée si la porte la dit due ; gardée telle quelle quand rien n'a changé (recomparaison muette).
    if (d.alerte && d.alerte.due === true) {
      const meme = e.alerte && e.alerte.sorte === d.alerte.sorte && e.alerte.motif === e.motif;
      e.alerte = { sorte: d.alerte.sorte, motif: e.motif, condition: d.alerte.condition ?? null, le: meme ? e.alerte.le : now, donnees: copie(donnees) ?? (meme ? e.alerte.donnees ?? null : null) };
    } else if (!(memeSituation && !d.alerte)) {
      e.alerte = null; // [DUE] pas encore due, ou plus de motif d'alerte
    }
    return { action: d.action ?? 'aucune', ecrire: d.action === 'ecrire', confirmer: d.action === 'confirmer', calendrier: d.calendrier ?? null, alerte: e.alerte };
  }

  /** L'intention, écrite AVANT l'écriture 1. `permis: false` : ne rien écrire (fichier indisponible). */
  function noterIntention(ref, quoi = ECRITURES) {
    if (!disponible) return { permis: false, ecrit: false, raison };
    const e = exiger(ref);
    e.ecrit.enCours = { le: iso(), quoi: [...quoi] };
    return { permis: true, ...enregistrer('intention') };
  }

  /** Une écriture faite : 'magasin', 'resultats' ou 'calendrier' ; `resultId` = le matchId rendu par la fusion. */
  function noterEcriture(ref, quoi, { resultId = null, resultatFotmob = false } = {}) {
    if (!ECRITURES.includes(quoi)) throw new TypeError(`resultatsRetenus : écriture inconnue « ${quoi} »`);
    const e = exiger(ref);
    e.ecrit[`${quoi}Le`] = iso();
    if (resultId) e.ecrit.resultId = resultId;
    if (resultatFotmob) e.ecrit.resultatFotmob = true;
    if (!ecrituresManquantes(e)) e.ecrit.enCours = null;
    return e.ecrit;
  }

  /** Un match traité : le fichier est écrit après chaque tranche de 10. */
  function finDeMatchTraite() {
    compteurs.traites += 1;
    return compteurs.traites % TRANCHE_ECRITURE === 0 ? enregistrer('tranche') : { ecrit: false, pourquoi: 'tranche-en-cours' };
  }

  /** Pour le `finally` de l'étape : écrit, et rend le bilan. */
  function cloturer() {
    return { ...enregistrer('fin'), bilan: bilan() };
  }

  /** L'horizon d'un « en attente » : ESPN à chaque passe 24 h, puis une fois par jour jusqu'à J+7, puis plus du tout. */
  function horizon(e, jour) {
    const vu = Date.parse(e.premierVuLe ?? '');
    if (Number.isFinite(vu) && t() - vu < HEURES_ESPN_CHAQUE_PASSE * 3_600_000) return 'chaque-passe';
    if (RE_JOUR.test(String(e.date)) && ecartJours(e.date, jour) <= JOURS_HORIZON_ATTENTE) return 'une-fois-par-jour';
    return 'fini';
  }

  /** Les candidats de la passe (§ 1.3 point 1), du plus ancien au plus récent ; `espn` : relire ESPN cette passe. */
  function candidats() {
    const jour = jourParis(t());
    const relecture = etat.reperes.relectureEspnLe !== jour;
    const out = [];
    compteurs.enAttenteHorsHorizon = 0;
    for (const [ref, e] of Object.entries(etat.rencontres)) {
      const manque = A_ECRIRE.has(e.verdict) && ecrituresManquantes(e);
      let c = null;
      if (e.verdict === 'a-lire' && e.calendrier !== 'postponed') c = { pourquoi: 'a-lire', espn: true };
      // Relecture Fable B1 (04/12/2026) : « desaccord-trou » (365Scores contre le résultat FotMob du trou, H.1 point 4 c)
      // attend le geste de Pierre (corrections-365.json) ; jamais candidat, sinon la porte le rejuge à la passe suivante,
      // efface l'alerte et fait écrire le score contesté.
      else if (e.verdict === 'en-attente' && EN_ATTENTE_DE_PIERRE.has(e.motif)) c = null;
      else if (e.verdict === 'en-attente') {
        const h = horizon(e, jour);
        if (h === 'fini') compteurs.enAttenteHorsHorizon += 1;
        else c = { pourquoi: 'en-attente', espn: h === 'chaque-passe' || !(e.espn.dernierEssaiLe && jourParis(e.espn.dernierEssaiLe) === jour) };
      } else if (e.verdict === 'non-controle' && RE_JOUR.test(String(e.date))) {
        const age = ecartJours(e.date, jour);
        if (age >= 0 && age <= RELECTURE_A) c = { pourquoi: 'non-controle', espn: relecture && age >= RELECTURE_DE, relecturePayee: relecture && age >= RELECTURE_DE };
      } else if (e.verdict === 'refuse' && e.motif === 'hors-perimetre') {
        const depuis = Date.parse(e.verdictLe ?? '');
        const essayeAujourdhui = e.decisionLe && jourParis(e.decisionLe) === jour;
        if (Number.isFinite(depuis) && t() - depuis <= JOURS_HORS_PERIMETRE * JOUR_MS && !essayeAujourdhui) c = { pourquoi: 'hors-perimetre', espn: false };
      }
      if (!c && manque) c = { pourquoi: 'ecriture-manquante', espn: false };
      if (c) out.push({ source_ref: ref, date: e.date, ...c, ecritureManquante: manque });
    }
    return out.sort((x, y) => String(x.date).localeCompare(String(y.date)) || x.source_ref.localeCompare(y.source_ref));
  }

  // --- Les lignes de l'alerte controle365 ------------------------------------------------------------------------

  function donneesDe(e) {
    // Lot C-6 (03/12/2026) : le club hors de la table n'a que son nom 365Scores (`nom365`, `nom` null).
    const club = e.home && !e.home.teamId ? e.home.nom ?? e.home.nom365 ?? null : e.away && !e.away.teamId ? e.away.nom ?? e.away.nom365 ?? null : null;
    const n = e.motif === 'competition-inconnue' ? Object.values(etat.rencontres).filter((x) => x.motif === 'competition-inconnue' && x.league === e.league).length : 1;
    return {
      match: libelleMatch(e), motif: e.motif, versions: e.versions, statutEspn: e.espn?.evenement?.statut ?? null, statut365: e.statut365, club,
      competition: e.league, id: e.league, n, s365: e.fin?.scoreFinal ?? null, ...(e.alerte?.donnees ?? {})
    };
  }
  const normLiens = (l) => ({ paris: Array.isArray(l?.paris) ? l.paris : [], pronostics: Array.isArray(l?.pronostics) ? l.pronostics : [] });

  /**
   * Toutes les lignes à montrer, chacune avec ses paris : celles des RENCONTRES d'abord (les plus récentes en tête), puis
   * celles de la racine (reprise 1 du lot C-5 : 113 lignes racine posées à la passe même ne cachent plus les rencontres).
   * `enPlus` : des lignes de rencontre calculées par la passe (lot C-5 : correction refusée, fin différente, conflit), datées
   * de maintenant.
   */
  function lignesAMontrer(enPlus = []) {
    const out = [];
    const racine = [];
    for (const [ref, e] of Object.entries(etat.rencontres)) {
      if (e.verdict === 'ecarte') continue;
      const sortes = [];
      if (e.alerte) sortes.push({ sorte: e.alerte.sorte, condition: e.alerte.condition, le: e.alerte.le });
      if (e.reglementsARevoir) sortes.push({ sorte: 'correction-a-revoir', condition: null, le: e.correction?.appliqueeLe ?? null });
      if (!sortes.length) continue;
      const liens = normLiens(liensDe(e));
      const d = donneesDe(e);
      for (const s of sortes) {
        if (s.condition === 'pari-ou-pronostic' && liens.paris.length + liens.pronostics.length === 0) continue;
        out.push({ source_ref: ref, league: e.league, date: e.date, match: d.match, sorte: s.sorte, texte: texteAlerte(s.sorte, d), le: s.le, pari: liens.paris });
      }
    }
    for (const [sorte, bloc] of Object.entries(etat.lignes)) {
      for (const l of bloc?.lignes ?? []) {
        const liens = l.home || l.away ? normLiens(liensDe(l)) : { paris: [], pronostics: [] };
        racine.push({ source_ref: l.source_ref ?? null, league: l.league ?? null, date: l.date ?? null, match: l.match ?? null, sorte, texte: l.texte, le: bloc.le, pari: liens.paris });
      }
    }
    const quand = iso();
    for (const l of enPlus ?? []) if (l && typeof l === 'object') out.push({ ...l, le: l.le ?? quand, pari: Array.isArray(l.pari) ? l.pari : [] });
    const recentesDAbord = (x, y) => String(y.le ?? '').localeCompare(String(x.le ?? ''));
    return [...out.sort(recentesDAbord), ...racine.sort(recentesDAbord)];
  }

  /** La valeur de l'alerte `controle365` (D.5) ; null : rien à montrer (l'alerte s'efface). `enPlus` : voir lignesAMontrer. */
  function valeurAlerte(enPlus = []) {
    const toutes = lignesAMontrer(enPlus);
    if (toutes.length === 0) return null;
    const parSorte = {};
    for (const l of toutes) parSorte[l.sorte] = (parSorte[l.sorte] ?? 0) + 1;
    const paris = toutes.filter((l) => l.pari.length > 0); // [TOUTES LES LIGNES] jamais limité aux 10 exemples
    const reste = toutes.filter((l) => l.pari.length === 0);
    const samples = reste.slice(0, EXEMPLES_MAX).map(({ pari: _p, le: _l, ...l }) => l);
    return { count: toutes.length, parSorte, paris: paris.map(({ le: _l, ...l }) => l), samples, autres: reste.length - samples.length, updatedAt: iso() };
  }

  /** Les lignes qui ne viennent pas d'une entrée : remplacées à chaque nouveau calcul de leur origine. */
  function poserLignes(sorte, lignes = []) {
    if (!SORTES_RACINE.includes(sorte)) throw new TypeError(`resultatsRetenus : sorte racine inconnue « ${sorte} »`);
    if (!disponible) return false;
    const now = iso();
    etat.lignes[sorte] = {
      le: now,
      lignes: (lignes ?? []).map((l) => {
        const match = l.match ?? (l.home || l.away ? libelleMatch(l) : null);
        return { ...copie(l), sorte, match, texte: l.texte ?? texteAlerte(sorte, { ...l, match }) };
      })
    };
    if (etat.lignes[sorte].lignes.length === 0) delete etat.lignes[sorte];
    return true;
  }

  // --- Purge, compte de nuit, repères ----------------------------------------------------------------------------

  /** Purge 30 jours après un verdict final ; jamais une entrée encore dans l'alerte ni une écriture manquante. */
  function purger() {
    const bilanPurge = { purgees: 0, dontReportees: 0, gardeesAlerte: 0, gardeesEcritureManquante: 0 };
    if (!disponible) return { ...bilanPurge, raison };
    const dansAlerte = new Set(lignesAMontrer().map((l) => l.source_ref).filter(Boolean));
    for (const [ref, e] of Object.entries(etat.rencontres)) {
      const reporte = e.calendrier === 'postponed'; // [REPORT] purgée 30 jours après reporteLe, sauf dans l'alerte
      if (!PURGEABLES.has(e.verdict) && !reporte) continue;
      const le = Date.parse((reporte ? e.reporteLe : e.verdictLe) ?? '');
      if (!Number.isFinite(le) || t() - le < JOURS_AVANT_PURGE * JOUR_MS) continue;
      if (dansAlerte.has(ref)) bilanPurge.gardeesAlerte += 1;
      else if (A_ECRIRE.has(e.verdict) && ecrituresManquantes(e)) bilanPurge.gardeesEcritureManquante += 1;
      else {
        delete etat.rencontres[ref];
        bilanPurge.purgees += 1;
        if (reporte) bilanPurge.dontReportees += 1;
      }
    }
    dernierBilan.purge = bilanPurge;
    return bilanPurge;
  }

  /** Le compte de nuit (§ 4.8) : une fois par jour de Paris, à la première passe ; J−7 à J−1 par compétition. */
  function compteDeNuit() {
    if (!disponible) return { fait: false, raison };
    const jour = jourParis(t());
    if (etat.compteDeNuit?.le === jour) return { fait: false, deja: true, le: jour }; // [UNE FOIS PAR JOUR]
    const debut = decaler(jour, -JOURS_COMPTE_DE_NUIT);
    const fin = decaler(jour, -1);
    const par = {};
    for (const e of Object.values(etat.rencontres)) {
      if (!RE_JOUR.test(String(e.date)) || e.date < debut || e.date > fin || !SORTES_DU_COMPTE.includes(e.verdict)) continue;
      par[e.league] ??= { espn: 0, 'non-controle': 0, divergent: 0, 'en-attente': 0, refuse: 0 };
      par[e.league][e.verdict] += 1;
    }
    const lignes = [];
    for (const [league, c] of Object.entries(par)) {
      const base = c.espn + c['non-controle'] + c.divergent + c['en-attente']; // [TAUX] refuse compté, hors du taux
      c.taux = base > 0 ? c.espn / base : null;
      if (competitionDuMagasin(league)?.controleEspn === true && base >= MATCHS_MIN_TAUX && c.taux < TAUX_ESPN_MIN) {
        lignes.push({ league, competition: league, taux: c.taux, matchs: base });
      }
    }
    etat.compteDeNuit = { le: jour, calculeLe: iso(), de: debut, a: fin, parCompetition: par };
    poserLignes('controle-en-baisse', lignes);
    dernierBilan.compteDeNuit = { le: jour, parCompetition: par, lignes: lignes.length };
    return { fait: true, le: jour, parCompetition: par, lignes };
  }

  const repereDuJour = (nom) => {
    if (!REPERES.includes(nom)) throw new TypeError(`resultatsRetenus : repère inconnu « ${nom} »`);
    return etat.reperes[nom] === jourParis(t());
  };
  function poserRepere(nom) {
    if (!REPERES.includes(nom)) throw new TypeError(`resultatsRetenus : repère inconnu « ${nom} »`);
    if (!disponible) return false;
    etat.reperes[nom] = jourParis(t());
    return true;
  }
  /** Les repères (copie), pour calendrier365.js (lot C-2), qui tient `echecsLointains` à son propre format. */
  const reperes = () => copie(etat.reperes);
  /** Les repères rendus par calendrier365.js : fusionnés ; les champs qu'il ne connaît pas (relectureEspnLe) restent. */
  function poserReperes(nouveaux) {
    if (!disponible || !nouveaux || typeof nouveaux !== 'object') return false;
    etat.reperes = completer({ reperes: { ...etat.reperes, ...copie(nouveaux) } }).reperes;
    return true;
  }

  // --- Les corrections de Pierre (D.2), lecture seule -----------------------------------------------------------

  function valider(l) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) return 'ligne qui n’est pas un objet';
    if (!RE_REF.test(String(l.source_ref ?? ''))) return 'source_ref absent ou mal formé';
    const e = etat.rencontres[l.source_ref];
    if (!e) return 'source_ref inconnu de resultats-365.json';
    if (typeof l.par !== 'string' || l.par.trim() === '') return '`par` manquant';
    if (typeof l.le !== 'string' || !Number.isFinite(Date.parse(l.le))) return '`le` manquant ou pas une date';
    if ('geste' in l) return l.geste === 'ecarter' ? null : `geste inconnu « ${l.geste} »`;
    if (!Array.isArray(l.score) || l.score.length !== 2 || !l.score.every((x) => Number.isSafeInteger(x) && x >= 0)) return '`score` doit être deux entiers';
    if (!('fin' in l) || !FINS_CORRIGEES.includes(l.fin)) return `\`fin\` inconnue « ${String(l.fin)} » (null, afterextra, afterpenalties, awarded_win)`;
    if ('attribue' in l && typeof l.attribue !== 'boolean') return '`attribue` doit être vrai ou faux';
    if (e.verdict === 'deja-connue') return 'rangée FotMob au magasin : R7 ne cède jamais';
    return null;
  }

  /** Lit corrections-365.json (jamais écrit), valide chaque ligne, applique une seule fois la plus récente par match. */
  function appliquerCorrections() {
    const b = { lues: 0, aEcrire: [], ecartees: [], refusees: [], dejaAppliquees: 0, indisponible: null };
    if (!disponible) return { ...b, indisponible: raison };
    if (!cheminCorrections) return b;
    let lignes;
    try {
      lignes = lireJson(cheminCorrections, []);
    } catch (err) {
      return { ...b, indisponible: err?.message ?? String(err) };
    }
    if (!Array.isArray(lignes)) return { ...b, indisponible: 'corrections-365.json n’est pas une liste' };
    const retenues = new Map();
    lignes.forEach((l, index) => {
      b.lues += 1;
      const r = valider(l);
      if (r) return void b.refusees.push({ index, source_ref: typeof l?.source_ref === 'string' ? l.source_ref : null, raison: r });
      const prec = retenues.get(l.source_ref);
      if (!prec || Date.parse(l.le) > Date.parse(prec.le)) retenues.set(l.source_ref, l);
    });
    const now = iso();
    for (const [ref, l] of retenues) {
      const e = etat.rencontres[ref];
      if (e.correction && Date.parse(e.correction.le) >= Date.parse(l.le)) { // [UNE FOIS]
        b.dejaAppliquees += 1;
        continue;
      }
      if (l.geste === 'ecarter') {
        e.correction = { le: l.le, par: l.par, motif: l.motif ?? null, geste: 'ecarter', appliqueeLe: now };
        if (e.verdict !== 'ecarte') e.verdictLe = now;
        e.verdict = 'ecarte';
        e.alerte = null;
        e.reglementsARevoir = false;
        b.ecartees.push(ref);
        continue;
      }
      // Réglements à revoir : sur une entrée déjà écrite, la correction change le score, le type de fin ou `attribue`.
      const avant = e.correction && !e.correction.geste ? e.correction : { score: scoreListe(e.fin?.scoreFinal), fin: e.fin?.reason ?? null, attribue: e.fin?.etat === 'attribue' };
      const attribue = l.attribue === true || l.fin === 'awarded_win';
      const ecriteAvant = dejaEcrite(e) || e.ecrit?.resultatFotmob === true || dejaEcrite({ ecrit: e.correction?.ecritAvant });
      const finChange = ecriteAvant &&
        (String(avant.score) !== String(l.score) || (avant.fin ?? null) !== l.fin || Boolean(avant.attribue) !== attribue); // [A REVOIR]
      e.correction = { le: l.le, par: l.par, motif: l.motif ?? null, score: [...l.score], fin: l.fin, attribue, appliqueeLe: now, ecritAvant: dejaEcrite(e) ? copie(e.ecrit) : e.correction?.ecritAvant ?? copie(e.ecrit) };
      if (e.verdict !== 'corrige') e.verdictLe = now;
      e.verdict = 'corrige';
      e.controle = 'corrige';
      e.alerte = null;
      e.ecrit = { enCours: null, magasinLe: null, resultatsLe: null, calendrierLe: null, resultId: e.ecrit?.resultId ?? null };
      if (finChange) e.reglementsARevoir = true;
      b.aEcrire.push({ source_ref: ref, score: [...l.score], fin: l.fin, attribue: e.correction.attribue, correctsScore: true, controle: 'corrige', reglementsARevoir: finChange });
    }
    dernierBilan.corrections = { lues: b.lues, aEcrire: b.aEcrire.length, ecartees: b.ecartees.length, refusees: b.refusees.length, dejaAppliquees: b.dejaAppliquees };
    return b;
  }

  function bilan() {
    const parVerdict = {};
    for (const e of Object.values(etat.rencontres)) parVerdict[e.verdict] = (parVerdict[e.verdict] ?? 0) + 1;
    return {
      disponible, raison, passe, entrees: Object.keys(etat.rencontres).length, parVerdict, ecritures: compteurs.ecritures, echecsEcriture: compteurs.echecs.length,
      echecs: compteurs.echecs, traites: compteurs.traites, enAttenteHorsHorizon: compteurs.enAttenteHorsHorizon, anomaliesDeCompte: compteurs.anomalies.length, ...dernierBilan
    };
  }

  return {
    get disponible() { return disponible; },
    get raison() { return raison; },
    get etat() { return etat; },
    passe, entree, voir, noterLecture365, noterDecision, noterIntention, noterEcriture, finDeMatchTraite, cloturer, enregistrer,
    candidats, valeurAlerte, poserLignes, purger, compteDeNuit, repereDuJour, poserRepere, reperes, poserReperes,
    appliquerCorrections, bilan
  };
}
