/**
 * sourceHealth.js — la SANTÉ DE CHAQUE SOURCE, lue dans ce qui a été noté.
 * -----------------------------------------------------------------------
 * Étape 14 du plan (07/10/2026). Une ligne par source — FotMob,
 * football-data.co.uk, The Odds API, API-Football, Claude, et les cotes
 * gratuites de référence — avec son état (ok, à surveiller, en panne, coupée,
 * inconnu), la date de son dernier relevé et sa limite (crédits, appels du
 * jour, date d'expiration).
 *
 * RIEN N'EST DEMANDÉ À UNE SOURCE pour savoir si elle va bien : aucun appel
 * réseau ici, jamais. Tout se lit dans ce que l'appli a noté lors de ses
 * vrais appels :
 *   FotMob          le suivi de chaque réponse (data/relevesDesSources.js :
 *                   mémoire du serveur, et data/runtime/sante-fotmob.json à
 *                   la fin de chaque passe) et le bilan des passes
 *                   d'actualisation (data/runtime/refresh-status.json) ; le
 *                   texte minute par minute de la revue d'après-match (autre
 *                   serveur de FotMob : data.fotmob.com) y est noté à part
 *                   (07/10/2026) — une ligne de détail, jamais « en panne » ;
 *   football-data   l'état de chaque fichier (table fd_fichiers, étape 13),
 *                   le résumé de l'historique et l'étape « cotes passées » ;
 *   The Odds API    le bilan du dernier relevé payant (data/runtime/
 *                   releve-payant.json, étape 7 : crédits restants renvoyés
 *                   par la source), sinon la date du fichier du relevé ;
 *   API-Football    le compteur noté à chaque appel réel
 *                   (data/runtime/compteur-api-football.json) ;
 *   Claude          la date d'expiration du jeton, un RÉGLAGE saisi par
 *                   Pierre (data/runtime/jeton-claude.json — jamais
 *                   server/.env), et le journal des appels (étape 4) ;
 *   cotes gratuites le bilan de l'étape « cotes gratuites » des passes.
 * Seule la PRÉSENCE d'une clé dans l'environnement du serveur est regardée
 * (oui ou non), jamais sa valeur.
 *
 * Pour l'étape 46 (prédiction en direct, qui devra s'arrêter si FotMob
 * répond mal) : `etatFotmob()` — dernière réussite, erreurs de suite, panne.
 * -----------------------------------------------------------------------
 */

import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { modeBacASable } from '../config/bacASable.js';
import { openDb } from './db/matchStatsDb.js';
import {
  suiviFotmobEnMemoire,
  lireSuiviFotmobEnregistre,
  lireCompteurApiFootball,
  ERREURS_DE_SUITE_PANNE,
  ERREURS_DE_SUITE_COMMENTAIRE,
  NATURES_ERREUR_FOTMOB,
  TYPES_FOTMOB,
  QUOTA_JOUR_API_FOOTBALL,
  FICHIER_SANTE_FOTMOB,
  FICHIER_COMPTEUR_API_FOOTBALL
} from './relevesDesSources.js';
import { readRefreshStatus, REFRESH_STATUS_FILE } from './repositories/refreshStatusRepository.js';
import { lireDernierRelevePayant } from './repositories/relevePayantRepository.js';
import { getFixturePaths } from './repositories/fixturesRepository.js';
import { lireJetonClaude } from './repositories/jetonClaudeRepository.js';
import { DOSSIER_JOURNAL, lireJour } from './repositories/claudeUsageLedger.js';
import { TRACKED_SPORT_KEYS, CREDITS_PAR_MOIS } from './providers/oddsApiCompetitions.js';
import { lireResume, REQUETES_PAR_PASSE, ECART_MS } from './providers/footballDataHistory.js';
// [365, séance 1 : ajout pur, début]
// Lot C-6 (03/12/2026 ; conception C-E1 § 8.2, annexes E.2, G.2 et H.2 ; décisions 75 et 76) : FotMob fermé par
// l'interrupteur, sa ligne dit « Coupée » ; 365Scores (calendrier, résultats, heures) et ESPN (contrôle) ont la leur.
// Trois modules feuilles, sans base ni réseau : l'interrupteur, le client 365Scores et l'hôte ESPN.
import { fotmobOuvert, FOTMOB_FERME_DEPUIS } from './sources365/interrupteur.js';
import { FICHIER_SANTE_365, etatDeLaSante365 } from './sources365/client365.js';
import { FICHIER_SANTE_ESPN, etatDeLaSanteEspn } from './sources365/hoteEspn.js';
// Lot D-2c (constats G, Q2 et W) : la constante de D et ses plafonds (module pur : ni base, ni réseau, ni fichier ; T82).
import { CLASSEMENTS_365_EN_SERVICE, PLAFONDS_CLASSEMENTS_365 } from './sources365/classements365.js';
// Lot E2b-3 (23/12/2026 ; C-3 R85) : la constante des joueurs de 365Scores et le plafond du jour de leur étape (module pur :
// ni base, ni réseau, ni fichier).
import { JOUEURS_365_EN_SERVICE, REQUETES_PAR_JOUR_JOUEURS_365 } from './sources365/joueurs365.js';
// [Lot E2b-4 (23/12/2026) : ajout, début]
// Lot E2b-4 (23/12/2026 ; C-4 R103) : le plafond du jour des contre-lectures du rattrapage (module pur : ni base, ni
// réseau, ni fichier).
import { CONTRE_LECTURES_PAR_JOUR_JOUEURS_365 } from './sources365/rattrapageJoueurs365.js';
// Lot E2b-4b (R4b-8, m8) : la borne de la dette (module pur : ni base, ni réseau, ni fichier), pour la fin prévue.
import { BORNE_DETTE_JOUEURS_365 } from './sources365/joueurs365.js';
// [Lot E2b-4 (23/12/2026) : ajout, fin]
// [365, séance 1 : ajout pur, fin]

/** Les six lignes, dans l'ordre de la carte « Santé des sources ». */
export const SOURCES = Object.freeze([
  Object.freeze({ cle: 'fotmob', nom: 'FotMob', role: 'Calendrier, résultats, statistiques, compositions et classements', payant: false }),
  // [365, séance 1 : ajout pur, début]
  // Lot C-6 (§ 8.2) : deux lignes de plus, juste sous FotMob qu'elles remplacent (décisions 75 et 76) ; huit en tout.
  // La date de bascule (bascule-365.json) s'ajoute au rôle de 365Scores dans sa ligne : « (depuis le …) ». Lot D-2c
  // (constat G) : la bascule ne date que le calendrier ; « ; classements officiels » s'ajoute APRÈS, seulement D en service.
  Object.freeze({ cle: '365scores', nom: '365Scores', role: 'Calendrier, résultats et heures de coup d’envoi', payant: false }),
  Object.freeze({ cle: 'espn-controle', nom: 'ESPN (contrôle)', role: 'ESPN (contrôle des résultats) : second avis sur le score et la fin de match', payant: false }),
  // [365, séance 1 : ajout pur, fin]
  Object.freeze({ cle: 'football-data', nom: 'football-data.co.uk', role: 'Cotes passées et historique depuis 2000 (fichiers CSV)', payant: false }),
  Object.freeze({ cle: 'odds-api', nom: 'The Odds API', role: 'Cotes de vos bookmakers (relevé fait à la main)', payant: true }),
  Object.freeze({ cle: 'api-football', nom: 'API-Football', role: 'Repli au clic seulement, quand le magasin ne connaît pas une équipe', payant: true }),
  Object.freeze({ cle: 'claude', nom: 'Claude (Claude Code)', role: 'Analyses IA d’avant et d’après-match (abonnement de Pierre)', payant: false }),
  Object.freeze({ cle: 'cotes-gratuites', nom: 'Cotes gratuites de référence', role: 'ESPN, football-data.co.uk, 365Scores, Kalshi, Smarkets — référence, jamais jouables', payant: false })
]);

/** Les états d'une source, leur couleur et leurs mots. */
export const ETATS = Object.freeze({
  ok: Object.freeze({ couleur: 'vert', libelle: 'En bon état' }),
  'a-surveiller': Object.freeze({ couleur: 'orange', libelle: 'À surveiller' }),
  'en-panne': Object.freeze({ couleur: 'rouge', libelle: 'En panne' }),
  coupe: Object.freeze({ couleur: 'gris', libelle: 'Coupée' }),
  inconnu: Object.freeze({ couleur: 'gris', libelle: 'État inconnu' })
});

/** Les étapes de l'actualisation qui interrogent FotMob. */
const ETAPES_FOTMOB = ['calendrier', 'classements', 'nouvelles', 'omissions', 'feuillesTardives', 'feuilles'];
/** Une réponse FotMob de forme inattendue sur une part au moins aussi grande (et 20 réponses au moins) : à surveiller. */
const PART_FORME_INATTENDUE = 0.1;
/** The Odds API : un relevé complet coûte une requête par compétition suivie (1 crédit au plus chacune). */
export const CREDITS_PAR_RELEVE = TRACKED_SPORT_KEYS.length;
/** API-Football : au-delà, la journée est presque épuisée. */
const SEUIL_API_FOOTBALL = 90;
/** Claude : à surveiller dans les 30 derniers jours du jeton. */
const JOURS_AVANT_EXPIRATION = 30;

const JOUR_MS = 86_400_000;
const formatParis = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** « 06/10/2026 à 17:00 » (heure de Paris), ou « date inconnue ». */
export function quand(iso) {
  const t = Date.parse(iso ?? '');
  if (!Number.isFinite(t)) return 'date inconnue';
  return formatParis.format(new Date(t)).replace(' ', ' à ').replace(',', '');
}
const jourFr = (iso) => {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : 'date inconnue';
};
const nombre = (n) => Number(n ?? 0).toLocaleString('fr-FR');
const pluriel = (n, un, plusieurs) => `${nombre(n)} ${Math.abs(Number(n ?? 0)) > 1 ? plusieurs : un}`;
const plusRecent = (...dates) => dates.filter((d) => Number.isFinite(Date.parse(d ?? ''))).sort().at(-1) ?? null;
const jourParis = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date(t));

/**
 * Ce que le serveur sait de lui-même : ses interrupteurs et la PRÉSENCE de ses
 * clés (oui ou non, jamais leur valeur). Les essais passent la leur (`config`) :
 * dans le bac à sable, les clés sont toujours vidées.
 */
export function configDuServeur() {
  return {
    actualisation: Boolean(env.matchStatsRefresh.enabled),
    intervalleMinutes: env.matchStatsRefresh.intervalMinutes,
    cotesGratuites: Boolean(env.freeOdds.enabled),
    cleOddsApi: Boolean(env.oddsApi.apiKey),
    cleApiFootball: Boolean(env.apiFootball.apiKey),
    jetonClaude: Boolean(env.claudeCode.oauthToken),
    bac: modeBacASable()
  };
}
const configAvec = (config) => ({ ...configDuServeur(), ...(config ?? {}) });

function ligne(cle, champs) {
  const s = SOURCES.find((x) => x.cle === cle);
  const etat = champs.etat ?? 'inconnu';
  return {
    cle,
    nom: s.nom,
    role: s.role,
    payant: s.payant,
    etat,
    couleur: ETATS[etat]?.couleur ?? 'gris',
    libelleEtat: ETATS[etat]?.libelle ?? etat,
    // Une source coupée dit pourquoi (bac à sable, clé absente, interrupteur).
    resume: etat === 'coupe' && champs.coupure ? `${champs.resume} ${champs.coupure}` : champs.resume,
    dernierReleve: champs.dernierReleve ?? { le: null, quoi: 'aucun relevé noté' },
    limite: champs.limite ?? { texte: 'aucune limite connue', valeur: null, max: null },
    details: (champs.details ?? []).filter(Boolean),
    provenance: champs.provenance ?? null,
    raison: champs.raison ?? null
  };
}

/** La dernière passe où une étape a vraiment tourné (pas « non due »), et son bilan d'étape. */
function derniereFoisQue(refresh, cle) {
  for (const passe of refresh?.history ?? []) {
    const etape = (passe?.steps ?? []).find((e) => e.key === cle);
    if (etape && etape.status !== 'skipped') return { passe, etape };
  }
  return null;
}

// =================================================================== FotMob

/**
 * L'état de FotMob, tel que les notes le disent. Pour l'étape 46 (la
 * prédiction en direct s'arrêtera si FotMob répond mal) comme pour la carte :
 * { etat, enPanne, derniereReussite, derniereErreur, erreursDeSuite, raison,
 *   requetes, echecs, depuis, formes, commentaire, source }. Aucun appel réseau.
 *
 * `commentaire` : le texte minute par minute de la revue d'après-match (autre
 * serveur de FotMob), noté à part — fichiers lus, langues absentes (le 403
 * attendu : jamais une panne), échecs, et SA série d'échecs. Elle met la ligne
 * « à surveiller » au bout de ERREURS_DE_SUITE_COMMENTAIRE échecs de suite
 * (de moins de 24 h), jamais « en panne » : `enPanne` et `erreursDeSuite` ne
 * parlent que du reste de FotMob, ce que l'étape 46 lit.
 */
export function etatFotmob({ maintenant = Date.now(), refresh = null, config = null } = {}) {
  // [365, séance 1 : ajout pur, début]
  // Lot C-6 (§ 8.2, H.2) : interrupteur fermé, l'état que lisent « à vérifier » (dailyChecks.js), le contrôle quotidien et
  // l'étape 46 est celui de 365Scores : `enPanne` sur l'alerte source365, ou sur un refus (401, 403, 429) plus récent que
  // la dernière réussite — JAMAIS sur erreursDeSuite brut ; `ferme: true`. Même forme qu'avant.
  const ferme365 = etatFotmobFerme365({ maintenant, refresh, config });
  if (ferme365) return ferme365;
  // [365, séance 1 : ajout pur, fin]
  const c = configAvec(config);
  const memoire = suiviFotmobEnMemoire();
  const enregistre = lireSuiviFotmobEnregistre();
  let r = refresh;
  if (!r) {
    try {
      r = readRefreshStatus();
    } catch {
      r = null;
    }
  }
  const succesActualisation = plusRecent(...ETAPES_FOTMOB.map((k) => r?.stepsLastSuccess?.[k] ?? null));
  // Le texte minute par minute est noté à part des totaux : un serveur qui n'en a lu que lui (ou n'en a reçu que des « fichier absent ») a tout de même des notes.
  const aDesNotes = memoire.requetes > 0 || (memoire.parType?.commentaire?.requetes ?? 0) + (memoire.parType?.commentaire?.absentes ?? 0) > 0;
  const base = aDesNotes ? memoire : enregistre;
  const derniereReussite = plusRecent(memoire.derniereReussite, enregistre?.derniereReussite ?? null, succesActualisation);
  const erreursDeSuite = aDesNotes ? memoire.erreursDeSuite : enregistre?.erreursDeSuite ?? 0;
  const derniereErreur = memoire.derniereErreur ?? enregistre?.derniereErreur ?? null;
  // La forme des réponses, sorte par sorte (mémoire du serveur, sinon la fin de la passe précédente).
  const formes = Object.entries(base?.parType ?? {}).map(([type, t]) => {
    // La dernière réponse lue de cette sorte avait-elle une forme inattendue ?
    const recente = t.derniereForme?.attendue === false;
    const part = t.reussites ? t.formeInattendue / t.reussites : 0;
    return {
      type,
      libelle: TYPES_FOTMOB[type] ?? type,
      requetes: t.requetes ?? 0,
      reussites: t.reussites ?? 0,
      echecs: t.echecs ?? 0,
      absentes: t.absentes ?? 0,
      formeInattendue: t.formeInattendue ?? 0,
      manques: Object.entries(t.manques ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([champ, n]) => ({ champ, n })),
      aSurveiller: Boolean(recente) || (t.reussites >= 20 && part >= PART_FORME_INATTENDUE)
    };
  });
  // Le texte minute par minute de la revue d'après-match, noté à part (data.fotmob.com).
  const notesTexte = base?.parType?.commentaire ?? null;
  const commentaire = {
    lus: notesTexte?.reussites ?? 0,
    absentes: notesTexte?.absentes ?? 0,
    echecs: notesTexte?.echecs ?? 0,
    erreursDeSuite: notesTexte?.erreursDeSuite ?? 0,
    derniereReussite: notesTexte?.derniereReussite ?? null,
    derniereAbsence: notesTexte?.derniereAbsence ?? null,
    derniereErreur: notesTexte?.derniereErreur ?? null
  };
  commentaire.notes = commentaire.lus + commentaire.absentes + commentaire.echecs > 0;
  const commentaireEnEchec = Boolean(commentaire.derniereErreur) && commentaire.erreursDeSuite >= ERREURS_DE_SUITE_COMMENTAIRE && maintenant - Date.parse(commentaire.derniereErreur.le) < JOUR_MS;
  // La dernière passe : les étapes FotMob qui ont tourné, toutes en échec ?
  const passe = r?.history?.[0] ?? null;
  const etapes = (passe?.steps ?? []).filter((e) => ETAPES_FOTMOB.includes(e.key) && e.status !== 'skipped');
  const passeEnEchec = etapes.length > 0 && etapes.every((e) => e.status === 'error');
  const intervalle = (c.intervalleMinutes || 180) * 60_000;
  const vieille = derniereReussite && maintenant - Date.parse(derniereReussite) > 2 * intervalle + 3_600_000;
  const accesRefuse = derniereErreur?.nature === 'acces-refuse' && maintenant - Date.parse(derniereErreur.le) < JOUR_MS;

  let etat = 'inconnu';
  let raison = null;
  if (erreursDeSuite >= ERREURS_DE_SUITE_PANNE) {
    etat = 'en-panne';
    raison = `${pluriel(erreursDeSuite, 'réponse en échec', 'réponses en échec')} de suite (${NATURES_ERREUR_FOTMOB[derniereErreur?.nature] ?? 'échec'})`;
  } else if (passeEnEchec) {
    etat = 'en-panne';
    raison = `toutes les étapes FotMob de la dernière passe (${quand(passe.finishedAt)}) sont en échec`;
  } else if (accesRefuse) {
    etat = 'a-surveiller';
    raison = `accès refusé le ${quand(derniereErreur.le)} (${derniereErreur.statut ?? '403'})`;
  } else if (erreursDeSuite > 0) {
    etat = 'a-surveiller';
    raison = `${pluriel(erreursDeSuite, 'réponse en échec', 'réponses en échec')} de suite, la dernière le ${quand(derniereErreur?.le)}`;
  } else if (formes.some((f) => f.aSurveiller)) {
    etat = 'a-surveiller';
    const f = formes.find((x) => x.aSurveiller);
    raison = `forme des réponses inattendue (${f.libelle.toLowerCase()} : ${f.manques.map((m) => m.champ).join(', ') || 'champs absents'})`;
  } else if (commentaireEnEchec) {
    // Le texte minute par minute seul (la revue d'après-match s'en passe) : à surveiller, jamais « en panne ».
    etat = 'a-surveiller';
    raison = `texte minute par minute de la revue (data.fotmob.com) : ${pluriel(commentaire.erreursDeSuite, 'fichier en échec', 'fichiers en échec')} de suite (${NATURES_ERREUR_FOTMOB[commentaire.derniereErreur.nature] ?? 'échec'}), le dernier le ${quand(commentaire.derniereErreur.le)}`;
  } else if (c.actualisation && vieille) {
    etat = 'a-surveiller';
    raison = `aucune réponse réussie depuis le ${quand(derniereReussite)}`;
  } else if (derniereReussite) {
    etat = 'ok';
  }
  return {
    etat,
    enPanne: etat === 'en-panne',
    raison,
    derniereReussite,
    derniereErreur,
    erreursDeSuite,
    requetes: base?.requetes ?? 0,
    reussites: base?.reussites ?? 0,
    echecs: base?.echecs ?? 0,
    depuis: base?.depuis ?? null,
    formes,
    commentaire,
    source: aDesNotes ? 'memoire' : enregistre ? 'fichier' : succesActualisation ? 'actualisation' : 'aucune',
    enregistreLe: enregistre?.enregistreLe ?? null
  };
}

/**
 * La ligne de détail du texte minute par minute (revue d'après-match, data.fotmob.com) : fichiers lus, langues absentes (le 403
 * attendu, jamais une panne), échecs — et le dernier échec, avec sa nature.
 */
function detailCommentaire(t) {
  const debut = 'texte minute par minute (revue d’après-match, data.fotmob.com)';
  if (!t.notes) return `${debut} : aucune lecture notée`;
  const dernier = t.derniereErreur
    ? ` ; dernier échec le ${quand(t.derniereErreur.le)} : ${NATURES_ERREUR_FOTMOB[t.derniereErreur.nature] ?? 'échec'}${t.derniereErreur.message ? ` (${t.derniereErreur.message})` : ''}`
    : '';
  return `${debut} : ${pluriel(t.lus, 'fichier lu', 'fichiers lus')}, ${pluriel(t.absentes, 'langue absente', 'langues absentes')} (403 attendu : le fichier n’existe pas dans cette langue, jamais une panne), ${pluriel(t.echecs, 'échec', 'échecs')}${dernier}`;
}

// [365, séance 1 : ajout pur, début]
// =============================================== 365Scores et ESPN (lot C-6)
// Lot C-6 (03/12/2026) : les aides de la séance 1, interrupteur fermé. Lectures à une tentative, jamais un appel réseau.
// Les essais passent leurs notes par `config` : fotmobOuvert, sante365, santeEspn, santeFotmob, bascule365 (null = aucun
// fichier lu).

/** bascule-365.json (D.4, écrit une fois par la première passe 365Scores) : même dossier que sante-365.json. */
export const FICHIER_BASCULE_365 = path.join(path.dirname(FICHIER_SANTE_365), 'bascule-365.json');
/** Le plafond du jour des lectures 365Scores (calendrier, résultats, feuilles) : PLAFOND_JOUR_365 (etapes365.js:62, non importé : graphe de la passe). */
export const PLAFOND_JOUR_365_SANTE = 1200;
/** Les sortes de requêtes que compte ce plafond : TYPES_C_E1_365 (etapes365.js:65). */
const TYPES_DU_PLAFOND_365 = Object.freeze(['jour', 'calendrier', 'feuille']);
/** Le budget ESPN : BUDGET_ESPN_PAR_PASSE et BUDGET_ESPN_PAR_JOUR (lectureEspn.js:44-45, non importé : il importe espnOdds.js). */
export const BUDGET_ESPN_SANTE = Object.freeze({ passe: 20, jour: 80 });
/**
 * Lot D-2c (constats G, Q2, W) : l'étape D (classements officiels de 365Scores) est-elle en service ? Les essais la disent
 * par `config.classements365EnService` ; sinon la constante CLASSEMENTS_365_EN_SERVICE (classements365.js) décide.
 */
const classementsEnServicePour = (c) => (c && Object.hasOwn(c, 'classements365EnService') ? Boolean(c.classements365EnService) : CLASSEMENTS_365_EN_SERVICE);
/**
 * Lot E2b-3 (23/12/2026 ; C-3 R85) : l'étape des joueurs (joueurs365) est-elle en service ? Les essais la disent par
 * `config.joueurs365EnService` ; sinon la constante JOUEURS_365_EN_SERVICE (joueurs365.js) décide.
 */
const joueursEnServicePour = (c) => (c && Object.hasOwn(c, 'joueurs365EnService') ? Boolean(c.joueurs365EnService) : JOUEURS_365_EN_SERVICE);
/**
 * Lot E2b-3 (R85) : « joueurs : N écritures aujourd’hui, R requêtes (plafond 160) », plus « ; arrêtées jusqu’au … »
 * sous l'arrêt du jour, lus dans la dernière passe de l'historique où l'étape joueurs365 a tourné ; 0 si son `parJour`
 * n'est pas du jour UTC. Lot E2b-3b (R3b-10 e) : « écritures » et non « matchs écrits » (parJour.ecrits compte chaque
 * écriture, un match réécrit compris).
 */
function ligneJoueurs365({ maintenant, refresh }) {
  let d = null;
  let fin = -Infinity;
  for (const passe of refresh?.history ?? []) {
    const e = (passe?.steps ?? []).find((x) => x?.key === 'joueurs365' && x.status !== 'skipped');
    if (!e) continue;
    const t = Date.parse(passe?.finishedAt ?? '');
    const tt = Number.isFinite(t) ? t : -Infinity;
    if (d === null || tt > fin) {
      d = e.details ?? {};
      fin = tt;
    }
  }
  const pj = d?.parJour;
  const duJour = Boolean(pj) && pj.jour === jourUtc365(maintenant);
  const ecrits = duJour ? Number(pj.ecrits) || 0 : 0;
  const requetes = duJour ? Number(pj.requetes) || 0 : 0;
  const a = d?.arretDuJour;
  const arret = a && typeof a.jusqua === 'string' && maintenant < Date.parse(a.jusqua) ? ` ; arrêtées jusqu’au ${jourHeureCourt(a.jusqua)}` : '';
  return `joueurs : ${pluriel(ecrits, 'écriture', 'écritures')} aujourd’hui, ${pluriel(requetes, 'requête', 'requêtes')} (plafond ${nombre(REQUETES_PAR_JOUR_JOUEURS_365)})${arret}`;
}
// [Lot E2b-4 (23/12/2026) : ajout, début]
/**
 * Lot E2b-4 (23/12/2026 ; C-4 R103, amendement A § 4.2) : les lignes du rattrapage, sous celle des joueurs, lues dans la
 * même passe (l'historique relu comme ligneJoueurs365 : la dernière passe où l'étape joueurs365 a tourné) :
 * « rattrapage : N matchs à reprendre, fin prévue le jj/mm » (sinon « fin prévue : inconnue »), puis « contre-lecture :
 * N demandée(s) aujourd’hui (5 au plus) » (Lot E2b-4c, R4c-9 ; N : 0 si son parJour n'est pas du jour UTC) ; après la
 * borne : « rattrapage clos : N matchs non repris ». Aucune ligne si details.rattrapage manque ou n'est pas en service.
 */
function lignesRattrapage365({ maintenant, refresh }) {
  let dJ365 = null;
  let finJ365 = -Infinity;
  for (const passeJ365 of refresh?.history ?? []) {
    const eJ365 = (passeJ365?.steps ?? []).find((x) => x?.key === 'joueurs365' && x?.status !== 'skipped');
    if (!eJ365) continue;
    const tJ365 = Date.parse(passeJ365?.finishedAt ?? '');
    const ttJ365 = Number.isFinite(tJ365) ? tJ365 : -Infinity;
    if (dJ365 === null || ttJ365 > finJ365) {
      dJ365 = eJ365.details ?? {};
      finJ365 = ttJ365;
    }
  }
  const rJ365 = dJ365?.rattrapage;
  if (!rJ365 || typeof rJ365 !== 'object' || rJ365.enService !== true) return [];
  // Lot E2b-4b (R4b-8, m7) : la dette absente ou null (pas encore comptée par la phase 6) : « rattrapage : pas encore compté ».
  const compteeJ365 = Boolean(rJ365.dette) && typeof rJ365.dette === 'object';
  const detteJ365 = compteeJ365 ? rJ365.dette : {};
  if (detteJ365.close === true) return [`rattrapage clos : ${pluriel(Number(detteJ365.nonRepris) || 0, 'match non repris', 'matchs non repris')}`];
  const fJ365 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(detteJ365.finPrevue ?? ''));
  // Lot E2b-4b (R4b-8, m8) : une fin prévue après le jour UTC de la borne : « , après la borne du jj/mm » (son jour de Paris).
  // Lot E2b-4c (R4c-7) : la suite devient « , après le dernier jour du rattrapage (jj/mm) : des matchs ne seront pas
  // repris », jj/mm le jour de Paris de la borne moins 1 ms (le 28/01 pour le 28/01 à 23 h UTC) ; la condition ne change pas.
  // Lot E2b-4d (R4d-1) : « … ne seront pas repris » devient « … risquent de ne pas être repris » (la fin prévue n'est
  // qu'une estimation : une passe suivante peut encore tout reprendre) ; la date et la condition ne changent pas.
  const borneJ365 = Date.parse(BORNE_DETTE_JOUEURS_365);
  const jourBorneJ365 = jourParis(borneJ365 - 1);
  const apresJ365 = fJ365 && fJ365[0] > jourUtc365(borneJ365) ? `, après le dernier jour du rattrapage (${jourBorneJ365.slice(8, 10)}/${jourBorneJ365.slice(5, 7)}) : des matchs risquent de ne pas être repris` : '';
  const pjJ365 = rJ365.contreLecture?.parJour;
  const faitesJ365 = pjJ365 && pjJ365.jour === jourUtc365(maintenant) ? Number(pjJ365.faites) || 0 : 0;
  return [
    compteeJ365 ? `rattrapage : ${pluriel(Number(detteJ365.reste) || 0, 'match à reprendre', 'matchs à reprendre')}, ${fJ365 ? `fin prévue le ${fJ365[3]}/${fJ365[2]}${apresJ365}` : 'fin prévue : inconnue'}` : 'rattrapage : pas encore compté',
    // Lot E2b-4c (R4c-9) : « contre-lecture : N demandée(s) aujourd’hui (5 au plus) » (0 et 1 au singulier).
    `contre-lecture : ${pluriel(faitesJ365, 'demandée', 'demandées')} aujourd’hui (${nombre(CONTRE_LECTURES_PAR_JOUR_JOUEURS_365)} au plus)`
  ];
}
// [Lot E2b-4 (23/12/2026) : ajout, fin]
/** Les fermetures sur refus (401/403 et 429) du client 365Scores. */
const REFUS_365 = new Set(['acces-refuse', 'limite']);
/** La nature d'un échec 365Scores, en peu de mots (le texte long : NATURES_365, client365.js). */
const NATURE_COURTE_365 = Object.freeze({
  'acces-refuse': 'accès refusé',
  limite: 'trop de demandes',
  'pannes-de-suite': 'pannes de suite',
  serveur: 'serveur en panne',
  reseau: 'pas de réponse',
  illisible: 'réponse illisible',
  refus: 'requête refusée',
  forme: 'réponse de forme inattendue',
  vide: 'réponse vide',
  ferme: 'client fermé',
  autre: 'échec'
});
/** Le texte de la sorte « espn-muet » (resultatsRetenus.js, D.9), à la lettre. */
const TEXTE_ESPN_MUET = 'ESPN illisible depuis 2 actualisations : les résultats passent en « non contrôlé ».';

const lireNotes365 = (fichier) => {
  try {
    return JSON.parse(fs.readFileSync(fichier, 'utf8'));
  } catch {
    return null;
  }
};
const notesDe365 = (c, cle, fichier) => (c && Object.hasOwn(c, cle) ? c[cle] : lireNotes365(fichier));
/** FotMob ouvert ? `config.fotmobOuvert` (essais) s'il est donné, sinon l'interrupteur. */
export const fotmobOuvertPour = (c) => (typeof c?.fotmobOuvert === 'boolean' ? c.fotmobOuvert : fotmobOuvert());
const jourUtc365 = (t) => new Date(t).toISOString().slice(0, 10);
/** « 03/12 à 20:40 » (heure de Paris), sans l'année. */
const jourHeureCourt = (iso) => quand(iso).replace(/^(\d{2}\/\d{2})\/\d{4}/, '$1');
/** « 01/12 » d'un jour AAAA-MM-JJ. */
const jourCourt = (jour) => jourFr(jour).replace(/\/\d{4}$/, '');
/** « à 21:41 » le jour même (Paris), sinon « le 02/12 à 21:41 ». */
const quandCourt = (iso, maintenant) => {
  const t = Date.parse(iso ?? '');
  if (!Number.isFinite(t)) return 'jamais';
  return jourParis(t) === jourParis(maintenant) ? `à ${jourHeureCourt(iso).replace(/^.* à /, '')}` : `le ${jourHeureCourt(iso)}`;
};
const natureCourte365 = (nature) => NATURE_COURTE_365[nature] ?? nature ?? 'sans réponse';

/**
 * H.2 : 365Scores est-il « en panne » pour l'appli (ce qui met « à vérifier » sur TOUS les pronostics) ? Deux cas
 * seulement : l'alerte source365 est posée (2 passes de suite en refus ou sans réponse, levée après 2 passes réussies),
 * ou le client s'est fermé sur un 401, 403 ou 429 plus récent que sa dernière réussite (sante-365.json). Jamais sur
 * erreursDeSuite : 5 réponses « vide » de suite, ou un 5xx repris, ne suffisent pas. Pure.
 */
export function enPanne365({ sante365 = null, refresh = null } = {}) {
  const alerte = refresh?.alerts?.source365 ?? null;
  if (alerte) return { enPanne: true, pourquoi: 'alerte', alerte, ferme: null };
  const f = sante365?.ferme ?? null;
  const tf = Date.parse(f?.le ?? '');
  const tr = Date.parse(sante365?.derniereReussite ?? '');
  if (f && REFUS_365.has(f.raison) && Number.isFinite(tf) && (!Number.isFinite(tr) || tf > tr)) return { enPanne: true, pourquoi: 'refus', alerte: null, ferme: f };
  return { enPanne: false, pourquoi: null, alerte: null, ferme: null };
}

/** « 365Scores ne répond plus depuis 2 actualisations (accès refusé, 403) » : le texte de l'alerte source365 (E.2). */
export function texteSource365(valeur) {
  if (!valeur) return null;
  const passes = Number(valeur.passes) || 2;
  return `365Scores ne répond plus depuis ${pluriel(passes, 'actualisation', 'actualisations')} (${natureCourte365(valeur.nature)}${valeur.statut ? `, ${valeur.statut}` : ''}). Rien n’est écrit à sa place : les résultats attendent.`;
}

/** etatFotmob(), interrupteur fermé : 365Scores, à la forme d'avant, avec `ferme: true`. null si FotMob est ouvert. */
function etatFotmobFerme365({ maintenant, refresh, config }) {
  const c = configAvec(config);
  if (fotmobOuvertPour(c)) return null;
  let r = refresh;
  if (!r) {
    try {
      r = readRefreshStatus();
    } catch {
      r = null;
    }
  }
  const s = notesDe365(c, 'sante365', FICHIER_SANTE_365);
  const p = enPanne365({ sante365: s, refresh: r });
  const carte = etatDeLaSante365(s, { maintenant });
  const raison =
    p.pourquoi === 'alerte'
      ? `365Scores ne répond plus depuis ${pluriel(Number(p.alerte.passes) || 2, 'actualisation', 'actualisations')} (${natureCourte365(p.alerte.nature)}${p.alerte.statut ? `, ${p.alerte.statut}` : ''})`
      : p.pourquoi === 'refus'
        ? `365Scores a fermé l’accès le ${quand(p.ferme.le)} (${natureCourte365(p.ferme.raison)}${p.ferme.statut ? `, ${p.ferme.statut}` : ''}), sans réussite depuis`
        : carte.raison;
  return {
    etat: carte.etat,
    enPanne: p.enPanne,
    raison,
    derniereReussite: s?.derniereReussite ?? null,
    derniereErreur: s?.derniereErreur ?? null,
    erreursDeSuite: s?.erreursDeSuite ?? 0,
    requetes: s?.requetes ?? 0,
    reussites: s?.reussites ?? 0,
    echecs: s?.echecs ?? 0,
    depuis: s?.depuis ?? null,
    formes: [],
    commentaire: { lus: 0, absentes: 0, echecs: 0, erreursDeSuite: 0, derniereReussite: null, derniereAbsence: null, derniereErreur: null, notes: false },
    source: s ? 'sante-365' : 'aucune',
    enregistreLe: s?.enregistreLe ?? null,
    ferme: true,
    pourquoiEnPanne: p.pourquoi
  };
}

/** La ligne FotMob, interrupteur fermé (E.2) : « Coupée — fermé aux programmes depuis le 01/12 (décision 75) ; … ». */
function ligneFotmobFermee({ c }) {
  const basculeLe = notesDe365(c, 'bascule365', FICHIER_BASCULE_365)?.basculeLe ?? null;
  let avant = null;
  if (c && Object.hasOwn(c, 'santeFotmob')) avant = c.santeFotmob;
  else {
    try {
      avant = lireSuiviFotmobEnregistre();
    } catch {
      avant = null;
    }
  }
  const depuis = `fermé aux programmes depuis le ${jourCourt(FOTMOB_FERME_DEPUIS)} (décision 75)`;
  const plusRien = basculeLe ? `plus aucune requête depuis le ${jourHeureCourt(basculeLe)}` : 'plus aucune requête (interrupteur fermé ; la bascule vers 365Scores n’est pas encore notée)';
  return ligne('fotmob', {
    etat: 'coupe',
    raison: `${depuis}, aucune requête depuis le ${basculeLe ? jourHeureCourt(basculeLe) : 'démarrage du serveur'}`,
    resume: `${depuis.charAt(0).toUpperCase()}${depuis.slice(1)} ; ${plusRien}.`,
    dernierReleve: { le: avant?.derniereReussite ?? null, quoi: 'dernière réponse réussie, avant la fermeture' },
    limite: { texte: 'aucune requête : interrupteur fermé jusqu’à l’étape F', valeur: 0, max: null },
    details: [
      'interrupteur fermé (data/sources365/interrupteur.js, décision 75) : les 6 étapes FotMob et la boucle du direct ne demandent plus rien',
      // Lot D-2c (question 2 du lot D-2b, constat Q2) : les classements aussi, quand l'étape D est en service.
      classementsEnServicePour(c)
        ? 'calendrier, résultats, heures de coup d’envoi et classements : 365Scores ; contrôle des résultats : ESPN (décision 76)'
        : 'calendrier, résultats et heures de coup d’envoi : 365Scores ; contrôle des résultats : ESPN (décision 76)',
      avant?.derniereErreur ? `dernier échec noté avant la fermeture le ${quand(avant.derniereErreur.le)} : ${NATURES_ERREUR_FOTMOB[avant.derniereErreur.nature] ?? 'échec'}` : null
    ],
    provenance: { quoi: 'l’interrupteur du serveur (décision 75) et la date de bascule écrite par la première passe 365Scores', fichiers: [FICHIER_BASCULE_365, FICHIER_SANTE_FOTMOB] }
  });
}

/** La ligne 365Scores (E.2) : « En bon état — 212 requêtes aujourd’hui (plafond 1 200) ; dernière réussite à 21:41. » */
function ligne365({ maintenant, refresh, c }) {
  const s = notesDe365(c, 'sante365', FICHIER_SANTE_365);
  const basculeLe = notesDe365(c, 'bascule365', FICHIER_BASCULE_365)?.basculeLe ?? null;
  const carte = etatDeLaSante365(s, { maintenant });
  const p = enPanne365({ sante365: s, refresh });
  const duJour = s?.parJour?.[jourUtc365(maintenant)] ?? null;
  const lectures = TYPES_DU_PLAFOND_365.reduce((n, k) => n + (Number(duJour?.parType?.[k]) || 0), 0);
  const toutes = Number(duJour?.requetes) || 0;
  const dEnService = classementsEnServicePour(c);
  const classements = Number(duJour?.parType?.classement) || 0;
  const ouvert = fotmobOuvertPour(c);
  const coupure = ouvert ? 'FotMob ouvert : les étapes 365Scores ne tournent pas (décision 75).' : !c.actualisation ? `Actualisation automatique coupée ${c.bac ? 'dans le bac à sable' : '(MATCH_STATS_AUTO_REFRESH=false)'} : ce serveur n’interroge pas 365Scores.` : null;
  const compte = `${pluriel(lectures, 'requête', 'requêtes')} aujourd’hui (plafond ${nombre(PLAFOND_JOUR_365_SANTE)})`;
  const resume =
    carte.etat === 'en-panne'
      ? `365Scores ne répond plus : ${carte.raison}. Rien n’est écrit à sa place : les résultats attendent.`
      : carte.etat === 'a-surveiller'
        ? `À surveiller : ${carte.raison}. ${compte}.`
        : carte.etat === 'ok'
          ? `${compte} ; dernière réussite ${quandCourt(s?.derniereReussite, maintenant)}.`
          : 'Aucune réponse notée : pas encore de passe 365Scores sur ce serveur.';
  const l = ligne('365scores', {
    etat: carte.etat === 'inconnu' && coupure ? 'coupe' : carte.etat,
    raison: carte.raison,
    resume,
    coupure,
    dernierReleve: { le: s?.derniereReussite ?? null, quoi: 'dernière réponse réussie' },
    limite: { texte: `${compte} ; ${pluriel(toutes, 'requête', 'requêtes')} de toutes sortes (cotes comprises) sur ${nombre(s?.budgetParJour ?? 3000)} pour le client`, valeur: lectures, max: PLAFOND_JOUR_365_SANTE },
    details: [
      s ? `notes enregistrées à la fin de la passe du ${quand(s.enregistreLe)} : ${pluriel(s.requetes ?? 0, 'réponse', 'réponses')}, ${pluriel(s.echecs ?? 0, 'échec', 'échecs')} depuis le ${quand(s.depuis)}` : 'aucune note : sante-365.json pas encore écrit',
      // Lot D-2c (constat W) : les requêtes de classement du jour (étape D), hors du plafond des lectures, avec le plafond de D.
      dEnService ? `classements : ${pluriel(classements, 'requête', 'requêtes')} aujourd’hui (plafond ${nombre(PLAFONDS_CLASSEMENTS_365.jour)})` : null,
      // Lot E2b-3 (R85) : les joueurs des matchs joués (étape joueurs365), seulement en service.
      joueursEnServicePour(c) ? ligneJoueurs365({ maintenant, refresh }) : null,
      // [Lot E2b-4 (23/12/2026) : ajout, début]
      // Lot E2b-4 (R103) : le rattrapage et la contre-lecture, sous la ligne des joueurs, seulement en service.
      ...(joueursEnServicePour(c) ? lignesRattrapage365({ maintenant, refresh }) : []),
      // [Lot E2b-4 (23/12/2026) : ajout, fin]
      s?.derniereErreur ? `dernier échec le ${quand(s.derniereErreur.le)} : ${natureCourte365(s.derniereErreur.nature)}${s.derniereErreur.statut ? ` (${s.derniereErreur.statut})` : ''}` : 'aucun échec noté',
      s?.ferme ? `client fermé le ${quand(s.ferme.le)} (${natureCourte365(s.ferme.raison)})${s.ferme.pasAvant ? ` ; pas de réouverture avant le ${quand(s.ferme.pasAvant)}` : ''}` : null,
      p.alerte ? `${texteSource365(p.alerte)} Levée après 2 passes réussies de suite (${nombre(p.alerte.passesReussies ?? 0)}/2).` : null,
      p.enPanne ? '« à vérifier » sur tous les pronostics tant que 365Scores ne répond plus' : '« à vérifier » : rien de 365Scores (une réponse vide ou un 5xx repris n’y suffisent pas)',
      'gratuit, sans clé ; API interne non documentée : elle peut changer ou se fermer sans préavis'
    ],
    provenance: { quoi: 'chaque réponse que les étapes 365Scores reçoivent, notée par le client (aucune requête de plus)', fichiers: [FICHIER_SANTE_365, FICHIER_BASCULE_365, REFRESH_STATUS_FILE] }
  });
  if (basculeLe) l.role = `${l.role} (depuis le ${jourHeureCourt(basculeLe)})`;
  // Lot D-2c (constat G) : les classements APRÈS la date de bascule (elle ne les date pas), seulement D en service.
  if (dEnService) l.role = `${l.role} ; classements officiels`;
  // Lot E2b-3 (R85) : les joueurs des matchs joués, après les classements, seulement l'étape des joueurs en service.
  if (joueursEnServicePour(c)) l.role = `${l.role} ; joueurs des matchs joués`;
  return l;
}

/** La ligne ESPN (contrôle) (E.2) : « En bon état — 18 requêtes ; 41 résultats confirmés sur 43 aujourd’hui. » */
function ligneEspnControle({ maintenant, refresh, c }) {
  const s = notesDe365(c, 'santeEspn', FICHIER_SANTE_ESPN);
  const carte = etatDeLaSanteEspn(s);
  const requetes = Number(s?.parJour?.[jourUtc365(maintenant)]?.requetes) || 0;
  // Les résultats écrits aujourd'hui (jour de Paris) par les passes du jour (étape resultats365, son compte).
  const jour = jourParis(maintenant);
  let controles = 0;
  let nonControles = 0;
  let confirmes = 0;
  for (const passe of refresh?.history ?? []) {
    const t = Date.parse(passe?.finishedAt ?? '');
    if (!Number.isFinite(t) || jourParis(t) !== jour) continue;
    const k = (passe.steps ?? []).find((e) => e?.key === 'resultats365' && e.status !== 'skipped')?.details?.compte;
    if (!k) continue;
    controles += Number(k.ecrits?.espn) || 0;
    nonControles += Number(k.ecrits?.['non-controle']) || 0;
    confirmes += Number(k.confirmes) || 0;
  }
  const muet = Number(refresh?.alerts?.controle365?.parSorte?.['espn-muet']) || 0;
  const ouvert = fotmobOuvertPour(c);
  const coupure = ouvert ? 'FotMob ouvert : le contrôle ESPN des résultats 365Scores ne tourne pas (décision 75).' : !c.actualisation ? `Actualisation automatique coupée ${c.bac ? 'dans le bac à sable' : '(MATCH_STATS_AUTO_REFRESH=false)'} : ce serveur n’interroge pas ESPN pour le contrôle.` : null;
  let etat = carte.etat;
  let raison = carte.raison;
  if (muet && etat !== 'en-panne') {
    etat = 'a-surveiller';
    raison = TEXTE_ESPN_MUET;
  }
  const bilan = `${pluriel(requetes, 'requête', 'requêtes')} ; ${pluriel(controles, 'résultat confirmé', 'résultats confirmés')} sur ${nombre(controles + nonControles)} aujourd’hui`;
  const resume =
    etat === 'en-panne'
      ? `ESPN ne répond plus : ${raison}. Les résultats s’écrivent « non contrôlés » (décision 78). ${bilan}.`
      : etat === 'a-surveiller'
        ? `À surveiller : ${raison.replace(/\.$/, '')}. ${bilan}.`
        : etat === 'ok'
          ? `${bilan}.`
          : 'Aucune lecture notée : pas encore de contrôle ESPN sur ce serveur.';
  return ligne('espn-controle', {
    etat: etat === 'inconnu' && coupure ? 'coupe' : etat,
    raison,
    resume,
    coupure,
    dernierReleve: { le: s?.derniereReussite ?? null, quoi: 'dernière lecture réussie' },
    limite: { texte: `${pluriel(requetes, 'requête', 'requêtes')} aujourd’hui sur ${nombre(BUDGET_ESPN_SANTE.jour)} (${nombre(BUDGET_ESPN_SANTE.passe)} par passe)`, valeur: requetes, max: BUDGET_ESPN_SANTE.jour },
    details: [
      `aujourd’hui : ${pluriel(controles, 'résultat contrôlé', 'résultats contrôlés')} par ESPN, ${pluriel(nonControles, 'non contrôlé', 'non contrôlés')}${confirmes ? `, et ${pluriel(confirmes, 'non contrôlé confirmé', 'non contrôlés confirmés')} ensuite` : ''}`,
      s?.derniereErreur ? `dernier échec le ${quand(s.derniereErreur.le)} : ${s.derniereErreur.nature ?? 'échec'}${s.derniereErreur.statut ? ` (${s.derniereErreur.statut})` : ''}` : 'aucun échec noté',
      muet ? `${TEXTE_ESPN_MUET} (alerte « contrôle des résultats »)` : null,
      'gratuit, sans clé ; second avis seulement : ESPN n’écrit jamais un résultat à lui seul'
    ],
    provenance: { quoi: 'chaque lecture du contrôle ESPN, notée par l’hôte ESPN, et le compte de l’étape « résultats 365Scores » des passes du jour', fichiers: [FICHIER_SANTE_ESPN, REFRESH_STATUS_FILE] }
  });
}

/** Les trois lignes de la séance 1 (FotMob coupée, 365Scores, ESPN), pour les essais : aucune autre source lue. */
export function lignesDe365({ maintenant = Date.now(), refresh = null, config = null } = {}) {
  const c = configAvec(config);
  const t = typeof maintenant === 'number' ? maintenant : Date.parse(maintenant);
  return {
    fotmob: fotmobOuvertPour(c) ? null : ligneFotmob({ maintenant: t, refresh, c }),
    s365: ligne365({ maintenant: t, refresh, c }),
    espn: ligneEspnControle({ maintenant: t, refresh, c })
  };
}

// [365, séance 1 : ajout pur, fin]
function ligneFotmob({ maintenant, refresh, c }) {
  // [365, séance 1 : ajout pur, début]
  // Lot C-6 (§ 8.2, E.2) : interrupteur fermé, la ligne FotMob dit « Coupée », avec la date de la bascule.
  if (!fotmobOuvertPour(c)) return ligneFotmobFermee({ c });
  // [365, séance 1 : ajout pur, fin]
  const f = etatFotmob({ maintenant, refresh, config: c });
  const notes =
    f.source === 'memoire'
      ? `notes de ce serveur depuis le ${quand(f.depuis)} : ${pluriel(f.requetes, 'réponse', 'réponses')}, ${pluriel(f.echecs, 'échec', 'échecs')}`
      : f.source === 'fichier'
        ? `notes enregistrées à la fin de la passe du ${quand(f.enregistreLe)} : ${pluriel(f.requetes, 'réponse', 'réponses')}, ${pluriel(f.echecs, 'échec', 'échecs')}`
        : f.source === 'actualisation'
          ? 'aucune réponse notée encore par ce serveur : la dernière réussite vient du bilan des passes d’actualisation'
          : 'aucune réponse notée';
  const formes = f.formes.filter((x) => x.reussites);
  const coupe = !c.actualisation;
  const resume =
    f.etat === 'en-panne'
      ? `FotMob ne répond plus : ${f.raison}. Les résultats et les compositions ne se mettent plus à jour — plan de secours : docs/plan-secours-fotmob.md (rien ne bascule sans votre accord).`
      : f.etat === 'a-surveiller'
        ? `À surveiller : ${f.raison}.`
        : f.etat === 'ok'
          ? `Répond normalement ; dernière réponse réussie le ${quand(f.derniereReussite)}.`
          : 'Aucune réponse notée : pas encore d’actualisation depuis que l’appli note les réponses.';
  return ligne('fotmob', {
    etat: f.etat === 'inconnu' && coupe ? 'coupe' : f.etat,
    raison: f.raison,
    resume: coupe && f.etat !== 'en-panne' ? `${resume} Actualisation automatique coupée ${c.bac ? 'dans le bac à sable' : '(MATCH_STATS_AUTO_REFRESH=false)'} : ce serveur n’interroge pas FotMob.` : resume,
    dernierReleve: { le: f.derniereReussite, quoi: 'dernière réponse réussie' },
    limite: { texte: 'gratuite, sans clé ni limite publiée (API interne non documentée : elle peut changer ou se fermer sans préavis)', valeur: null, max: null },
    details: [
      notes,
      f.derniereErreur ? `dernier échec le ${quand(f.derniereErreur.le)} : ${NATURES_ERREUR_FOTMOB[f.derniereErreur.nature] ?? 'échec'}${f.derniereErreur.message ? ` (${f.derniereErreur.message})` : ''}` : 'aucun échec noté',
      formes.length
        ? `forme des réponses : ${formes.map((x) => `${x.libelle.toLowerCase()} ${nombre(x.reussites - x.formeInattendue)}/${nombre(x.reussites)} attendues`).join(', ')}`
        : 'forme des réponses : rien de lu encore',
      detailCommentaire(f.commentaire),
      'si FotMob coupe l’accès : docs/plan-secours-fotmob.md'
    ],
    provenance: { quoi: 'chaque réponse que l’actualisation reçoit déjà, notée par le serveur (aucune requête de plus) — le texte minute par minute que lit la revue d’après-match aussi, noté à part', fichiers: [FICHIER_SANTE_FOTMOB, REFRESH_STATUS_FILE] }
  });
}

// ============================================================ football-data

function ligneFootballData({ database, refresh }) {
  let fichiers = null;
  let probleme = null;
  try {
    fichiers = database
      .prepare(
        `SELECT COUNT(*) n, SUM(statut = 'importe') importes, SUM(statut = 'echec') echecs, SUM(statut = 'importe' AND erreur IS NOT NULL) relectures,
                SUM(statut = 'absent') absents, MAX(lu_le) dernier FROM fd_fichiers`
      )
      .get();
  } catch (error) {
    probleme = /no such table/i.test(error.message) ? 'historique pas encore importé (étape 13)' : error.message;
  }
  let resume = null;
  try {
    resume = lireResume({ database });
  } catch {
    resume = null;
  }
  const cotes = derniereFoisQue(refresh, 'cotesPassees');
  const historique = derniereFoisQue(refresh, 'historiqueFd');
  const dernier = plusRecent(fichiers?.dernier ?? null, refresh?.stepsLastSuccess?.cotesPassees ?? null, refresh?.stepsLastSuccess?.historiqueFd ?? null);
  const enEchec = (fichiers?.echecs ?? 0) + (fichiers?.relectures ?? 0);
  const etapeKo = [cotes, historique].filter((x) => x && (x.etape.status === 'error' || x.etape.status === 'warn'));
  let etat = 'inconnu';
  let raison = null;
  if (enEchec) {
    etat = 'a-surveiller';
    raison = `${pluriel(enEchec, 'fichier en échec', 'fichiers en échec')} (repris à la passe suivante)`;
  } else if (etapeKo.length) {
    etat = 'a-surveiller';
    raison = `${etapeKo.map((x) => x.etape.label).join(' et ')} : ${String(etapeKo[0].etape.summary ?? '').slice(0, 160)}`;
  } else if (dernier) {
    etat = 'ok';
  }
  return ligne('football-data', {
    etat,
    raison,
    resume:
      etat === 'ok'
        ? `Fichiers lus normalement ; dernier relevé le ${quand(dernier)}.`
        : etat === 'a-surveiller'
          ? `À surveiller : ${raison}.`
          : `Aucun relevé noté${probleme ? ` (${probleme})` : ''}.`,
    dernierReleve: { le: dernier, quoi: 'dernier fichier lu' },
    limite: { texte: `gratuit, sans clé ; au plus ${REQUETES_PAR_PASSE} requêtes par passe, ${String(ECART_MS / 1000).replace('.', ',')} s entre deux`, valeur: null, max: null },
    details: [
      fichiers ? `${pluriel(fichiers.importes ?? 0, 'fichier importé', 'fichiers importés')}, ${nombre(fichiers.absents ?? 0)} absent(s) chez le site, ${nombre(fichiers.echecs ?? 0)} en échec, ${nombre(fichiers.relectures ?? 0)} relecture(s) manquée(s)` : null,
      resume?.totaux ? `historique : ${pluriel(resume.totaux.matchs, 'match', 'matchs')}, ${pluriel(resume.totaux.ecarts, 'écart de score', 'écarts de score')} avec FotMob (contrôle quotidien)` : null,
      cotes ? `cotes passées : ${String(cotes.etape.summary ?? '').slice(0, 160)} (${quand(cotes.passe.finishedAt)})` : 'cotes passées : pas de passe notée'
    ],
    provenance: { quoi: 'état de chaque fichier (table fd_fichiers) et bilan des passes d’actualisation', fichiers: [REFRESH_STATUS_FILE] }
  });
}

// ============================================================= The Odds API

function ligneOddsApi({ maintenant, c }) {
  const lu = lireDernierRelevePayant();
  let snapshot = null;
  try {
    snapshot = fs.statSync(getFixturePaths().odds).mtime.toISOString();
  } catch {
    snapshot = null;
  }
  const cle = c.cleOddsApi;
  let etat = 'inconnu';
  let raison = null;
  let dernier = snapshot;
  let restants = null;
  let utilises = null;
  const details = [];
  if (lu.source === 'enregistre') {
    dernier = lu.bilan.at;
    restants = lu.bilan.quota.restants;
    utilises = lu.bilan.quota.utilises;
    const memeMois = String(jourParis(Date.parse(lu.bilan.at))).slice(0, 7) === String(jourParis(maintenant)).slice(0, 7);
    if (restants === null) {
      raison = 'la source n’a pas renvoyé ses crédits au dernier relevé';
    } else if (restants < CREDITS_PAR_RELEVE && !memeMois) {
      raison = `${pluriel(restants, 'crédit restant', 'crédits restants')} au relevé du ${quand(lu.bilan.at)}, d’un mois précédent : le compte a pu repartir depuis`;
    } else if (restants < CREDITS_PAR_RELEVE) {
      etat = 'a-surveiller';
      raison = restants === 0 ? 'crédits épuisés' : `${pluriel(restants, 'crédit restant', 'crédits restants')} : moins qu’un relevé complet (${CREDITS_PAR_RELEVE})`;
    } else {
      etat = 'ok';
    }
    details.push(`dernier relevé : ${pluriel(lu.bilan.clesRelevees.length, 'compétition relevée', 'compétitions relevées')} sur ${nombre(lu.bilan.clesDemandees)}, ${pluriel(lu.bilan.matchs, 'match', 'matchs')}${lu.bilan.cout !== null ? `, ${pluriel(lu.bilan.cout, 'crédit consommé', 'crédits consommés')}` : ''}`);
  } else if (lu.source === 'illisible') {
    raison = `bilan du dernier relevé illisible (${lu.probleme})`;
  } else if (snapshot) {
    raison = 'crédits restants pas notés à ce relevé : ils le sont depuis l’étape 7, à chaque relevé';
  } else {
    raison = 'jamais relevé sur ce PC';
  }
  details.push(`un relevé complet : ${pluriel(CREDITS_PAR_RELEVE, 'requête', 'requêtes')} (1 crédit au plus chacune), sur ${nombre(CREDITS_PAR_MOIS)} crédits par mois`);
  details.push(cle ? 'clé présente sur le serveur' : c.bac ? 'clé vidée par le bac à sable : aucun relevé possible ici' : 'clé absente (ODDS_API_KEY) : aucun relevé possible');
  details.push('jamais appelé pour lire ses crédits : ils viennent de la réponse au dernier relevé que vous avez lancé');
  return ligne('odds-api', {
    etat: !cle && etat !== 'a-surveiller' ? 'coupe' : etat,
    raison,
    coupure: c.bac ? 'Clé vidée par le bac à sable : aucun relevé possible ici.' : 'Clé absente (ODDS_API_KEY) : aucun relevé possible.',
    resume:
      restants !== null
        ? `${pluriel(restants, 'crédit restant', 'crédits restants')}${utilises !== null ? ` (${nombre(utilises)} consommés)` : ''} au relevé du ${quand(dernier)}.${raison && etat !== 'ok' ? ` ${raison.charAt(0).toUpperCase()}${raison.slice(1)}.` : ''}`
        : `Dernier relevé ${dernier ? `le ${quand(dernier)}` : 'inconnu'} ; ${raison ?? 'crédits restants inconnus'}.`,
    dernierReleve: { le: dernier, quoi: lu.source === 'enregistre' ? 'dernier relevé payant (bilan noté)' : 'dernier relevé payant (date du fichier des cotes)' },
    limite: {
      texte: restants !== null ? `${pluriel(restants, 'crédit restant', 'crédits restants')} sur ${nombre(CREDITS_PAR_MOIS)} par mois` : 'crédits restants inconnus',
      valeur: restants,
      max: CREDITS_PAR_MOIS
    },
    details,
    provenance: { quoi: 'bilan du dernier relevé que vous avez lancé (Réglages › Données › Actualiser)', fichiers: [lu.fichier, getFixturePaths().odds] }
  });
}

// ============================================================= API-Football

function ligneApiFootball({ maintenant, c }) {
  let compteur = null;
  let probleme = null;
  try {
    compteur = lireCompteurApiFootball();
  } catch (error) {
    probleme = error.message;
  }
  const cle = c.cleApiFootball;
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const aujourdhui = compteur?.jours?.[jour]?.appels ?? 0;
  const d = compteur?.dernier ?? null;
  const memeJour = d?.jour === jour;
  const restant = memeJour ? d.restantJour : null;
  const max = (memeJour ? d.limiteJour : null) ?? QUOTA_JOUR_API_FOOTBALL;
  let etat = 'inconnu';
  let raison = null;
  if (probleme) {
    raison = `compteur illisible (${probleme})`;
  } else if (memeJour && d.statut === 429) {
    etat = 'a-surveiller';
    raison = `limite atteinte au dernier appel (${quand(d.le)})`;
  } else if (aujourdhui >= SEUIL_API_FOOTBALL || (restant !== null && restant <= max - SEUIL_API_FOOTBALL)) {
    etat = 'a-surveiller';
    raison = `${pluriel(aujourdhui, 'appel', 'appels')} aujourd’hui sur ${nombre(max)}${restant !== null ? ` (${nombre(restant)} restants selon la source)` : ''}`;
  } else if (compteur?.existe) {
    etat = 'ok';
  } else {
    raison = 'aucun appel noté depuis que l’appli compte ses appels (07/10/2026) : elle ne l’appelle qu’au clic';
  }
  return ligne('api-football', {
    etat: !cle && etat !== 'a-surveiller' ? 'coupe' : etat,
    raison,
    coupure: c.bac ? 'Clé vidée par le bac à sable : aucun appel possible ici.' : 'Clé absente (API_FOOTBALL_KEY) : aucun appel possible.',
    resume: compteur?.existe
      ? `${pluriel(aujourdhui, 'appel', 'appels')} aujourd’hui (jour UTC) sur ${nombre(max)}${restant !== null ? ` ; ${nombre(restant)} restants selon API-Football à son dernier appel` : ''} ; dernier appel le ${quand(d?.le)}${d && !d.ok ? ` (en échec : ${d.statut ?? d.erreur ?? 'sans réponse'})` : ''}.`
      : `${raison ?? 'Aucun appel noté'}.`,
    dernierReleve: { le: d?.le ?? null, quoi: 'dernier appel réel' },
    limite: { texte: `${pluriel(aujourdhui, 'appel', 'appels')} aujourd’hui sur ${nombre(max)} (plan gratuit : 100 par jour)`, valeur: aujourdhui, max, restant },
    details: [
      cle ? 'clé présente sur le serveur' : c.bac ? 'clé vidée par le bac à sable : aucun appel possible ici' : 'clé absente (API_FOOTBALL_KEY) : aucun appel possible',
      'jamais appelé pour lire son compteur : il vient des en-têtes de la réponse au dernier vrai appel',
      'jamais appelé par les boucles automatiques : seulement au clic, quand le magasin ne connaît pas une équipe'
    ],
    provenance: { quoi: 'chaque appel réel noté par le serveur', fichiers: [FICHIER_COMPTEUR_API_FOOTBALL] }
  });
}

// =================================================================== Claude

/** Le dernier appel noté au journal des appels Claude (étape 4), et le dernier réussi. */
function derniersAppelsClaude() {
  let noms = [];
  try {
    noms = fs.readdirSync(DOSSIER_JOURNAL).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse();
  } catch {
    noms = [];
  }
  let dernier = null;
  let dernierOk = null;
  for (const nom of noms.slice(0, 14)) {
    const appels = lireJour(nom.slice(0, 10)).appels ?? [];
    for (const a of [...appels].reverse()) {
      dernier ??= a;
      if (a.statut === 'ok') {
        dernierOk = a;
        break;
      }
    }
    if (dernierOk) break;
  }
  return { dernier, dernierOk };
}

function ligneClaude({ maintenant, c }) {
  const jeton = lireJetonClaude();
  const jours = Math.floor((Date.parse(`${jeton.expireLe}T23:59:59Z`) - maintenant) / JOUR_MS);
  const present = c.jetonClaude;
  const { dernier, dernierOk } = derniersAppelsClaude();
  let etat = 'ok';
  let raison = null;
  if (jours < 0) {
    etat = 'en-panne';
    raison = `jeton expiré le ${jourFr(jeton.expireLe)}${jeton.aConfirmer ? ' (date à confirmer)' : ''} : les analyses IA échouent jusqu’au renouvellement (claude setup-token)`;
  } else if (jours <= JOURS_AVANT_EXPIRATION) {
    etat = 'a-surveiller';
    raison = `jeton à renouveler : il expire le ${jourFr(jeton.expireLe)}, dans ${pluriel(jours, 'jour', 'jours')}${jeton.aConfirmer ? ' (date à confirmer)' : ''}`;
  } else if (!present && !c.bac) {
    etat = 'a-surveiller';
    raison = 'jeton absent (CLAUDE_CODE_OAUTH_TOKEN) : aucune analyse IA possible';
  } else if (!present) {
    etat = 'coupe';
    raison = 'jeton vidé et analyses coupées dans le bac à sable';
  }
  return ligne('claude', {
    etat,
    raison,
    resume:
      (jours < 0
        ? `Jeton expiré le ${jourFr(jeton.expireLe)}${jeton.aConfirmer ? ' (date à confirmer)' : ''}`
        : `Jeton valable jusqu’au ${jourFr(jeton.expireLe)} (dans ${pluriel(jours, 'jour', 'jours')})${jeton.aConfirmer ? ', date à confirmer' : ''}`) +
      (dernierOk ? ` ; dernier appel réussi le ${quand(dernierOk.at)}` : ' ; aucun appel réussi noté') +
      (dernier && dernier.statut !== 'ok' ? ` ; dernier appel en échec le ${quand(dernier.at)}` : '') +
      (jours < 0
        ? '. Les analyses IA échouent jusqu’au renouvellement du jeton (claude setup-token)'
        : raison && etat !== 'ok'
          ? `. ${raison.charAt(0).toUpperCase()}${raison.slice(1)}`
          : '') +
      '.',
    dernierReleve: { le: dernierOk?.at ?? null, quoi: 'dernier appel réussi (journal des appels Claude)' },
    limite: {
      texte: `expire le ${jourFr(jeton.expireLe)}${jeton.aConfirmer ? ' — à confirmer' : ''}`,
      valeur: jours,
      max: null,
      expireLe: jeton.expireLe,
      aConfirmer: jeton.aConfirmer,
      reglage: jeton.source
    },
    details: [
      jeton.source === 'enregistre'
        ? `date saisie le ${quand(jeton.majLe)}`
        : jeton.source === 'illisible'
          ? `réglage illisible (${jeton.probleme}) : date par défaut gardée, à confirmer`
          : 'date notée à la création du jeton (un an après le 30/09/2026), pas encore confirmée par Pierre',
      present ? 'jeton présent sur le serveur' : c.bac ? 'jeton vidé par le bac à sable' : 'jeton absent du serveur',
      'le budget de tokens se lit dans la carte « Budget Claude »'
    ],
    provenance: { quoi: 'réglage saisi par Pierre et journal des appels Claude', fichiers: [jeton.fichier, DOSSIER_JOURNAL] }
  });
}

// =========================================================== cotes gratuites

function ligneCotesGratuites({ refresh, c }) {
  const fois = derniereFoisQue(refresh, 'cotesGratuites');
  const sources = Array.isArray(fois?.etape?.details?.sources) ? fois.etape.details.sources : [];
  const enEchec = refresh?.alerts?.cotes?.sources ?? [];
  const actif = c.cotesGratuites;
  let etat = 'inconnu';
  let raison = null;
  if (enEchec.length) {
    etat = 'a-surveiller';
    raison = `${enEchec.map((s) => s.name ?? s.source).join(', ')} : ${String(enEchec[0].error ?? 'en échec').slice(0, 120)}`;
  } else if (fois) {
    etat = fois.etape.status === 'error' ? 'a-surveiller' : 'ok';
    if (etat !== 'ok') raison = String(fois.etape.summary ?? '').slice(0, 160);
  }
  return ligne('cotes-gratuites', {
    etat: !actif && etat !== 'a-surveiller' ? 'coupe' : etat,
    raison,
    coupure: c.bac ? 'Coupées dans le bac à sable : ce serveur ne les relève pas.' : 'Coupées (FREE_ODDS=false) : ce serveur ne les relève pas.',
    resume:
      etat === 'ok'
        ? `${sources.length ? sources.map((s) => `${s.nom ?? s.source} ${s.error ? 'en échec' : s.status === 'absent' ? 'absent' : `${nombre(s.written ?? 0)} cote(s)`}`).join(', ') : 'relevées'} à la passe du ${quand(fois.passe.finishedAt)}.`
        : etat === 'a-surveiller'
          ? `À surveiller : ${raison}.`
          : 'Aucune passe des cotes gratuites notée.',
    dernierReleve: { le: refresh?.stepsLastSuccess?.cotesGratuites ?? null, quoi: 'dernière passe des cotes gratuites' },
    limite: { texte: 'gratuites ; des cotes de RÉFÉRENCE, jamais jouables', valeur: null, max: null },
    details: [actif ? 'relevées à chaque passe d’actualisation (et par la boucle des cotes)' : c.bac ? 'coupées dans le bac à sable (CM_BAC_COTES_GRATUITES=1 pour un essai)' : 'coupées (FREE_ODDS=false)'],
    provenance: { quoi: 'bilan de l’étape « cotes gratuites » des passes d’actualisation', fichiers: [REFRESH_STATUS_FILE] }
  });
}

/**
 * Les six lignes de la carte « Santé des sources », lues dans les notes.
 * Jamais un appel réseau. Une ligne qui ne se lit pas est dite « état
 * inconnu » avec sa raison : la carte garde ses six lignes.
 */
export function etatDesSources({ database = null, maintenant = Date.now(), refresh = null, config = null } = {}) {
  const c = configAvec(config);
  let r = refresh;
  if (!r) {
    try {
      r = readRefreshStatus();
    } catch {
      r = null;
    }
  }
  const t = typeof maintenant === 'number' ? maintenant : Date.parse(maintenant);
  const lignes = [];
  const essayer = (cle, f) => {
    try {
      lignes.push(f());
    } catch (error) {
      lignes.push(ligne(cle, { etat: 'inconnu', raison: error.message, resume: `État illisible : ${String(error.message).slice(0, 160)}.` }));
    }
  };
  essayer('fotmob', () => ligneFotmob({ maintenant: t, refresh: r, c }));
  // [365, séance 1 : ajout pur, début]
  // Lot C-6 (§ 8.2, E.2) : 365Scores et ESPN (contrôle), juste sous FotMob ; huit lignes en tout.
  essayer('365scores', () => ligne365({ maintenant: t, refresh: r, c }));
  essayer('espn-controle', () => ligneEspnControle({ maintenant: t, refresh: r, c }));
  // [365, séance 1 : ajout pur, fin]
  essayer('football-data', () => ligneFootballData({ database: database ?? openDb(), refresh: r }));
  essayer('odds-api', () => ligneOddsApi({ maintenant: t, c }));
  essayer('api-football', () => ligneApiFootball({ maintenant: t, c }));
  essayer('claude', () => ligneClaude({ maintenant: t, c }));
  essayer('cotes-gratuites', () => ligneCotesGratuites({ refresh: r, c }));
  return { le: new Date(t).toISOString(), sources: lignes, bac: c.bac };
}

/** Pour les écrans : le nom de fichier seul (le chemin complet reste au survol). */
export const nomDeFichier = (f) => (f ? path.basename(f) : null);
