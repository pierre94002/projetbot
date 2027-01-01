/**
 * controleDesReglements.js — CE QUE PIERRE LIT SOUS CHAQUE SÉLECTION DE « MES PARIS » quand le résultat vient de
 * 365Scores (lot C-7 du branchement 365Scores, conception C-E1 § 6.2 à § 6.4 ; annexes D.9, E.1, E.3, E.4, E.5, H.2 ;
 * écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * Pur : aucun fichier, aucune base, aucun réseau ; un seul import, les mots de fin de resultatsRetenus.js (reprise 1).
 * Tout lecteur est passé en paramètre ; `lecteursDuControle365` fabrique ceux du serveur à partir des modules que le
 * contrôleur lui donne.
 * `PHRASES_DU_REGLEMENT` (settlementService.js, colonne 1) n'est jamais modifié : on récrit des COPIES de ses textes.
 *
 *   const { reglements, controles } = controlePourLaLecture({ bets, reglements, retenus, liens, … })
 *
 * 1. Sélection réglée d'office (`settledBy === 'auto'`) : son entrée de resultats-365.json est celle dont
 *    `ecrit.resultId` égale `leg.settledResultId` (jamais un slug recopié) ; sinon la rangée du rattacheur (identifiants
 *    des clubs, ± 1 jour, même compétition ; une lecture passée en paramètre) : son entrée par `source_ref`, et, l'entrée
 *    purgée, sa colonne `controle`. `controles[id][n] = { etat, texte }` : « non contrôlé », les deux versions d'un
 *    `divergent` venu après coup (E.1), la 90e sur une rangée `espn` ; RIEN pour `espn` (§ 6.2).
 * 2. Sélection en attente, code « pas-de-resultat » : `{ etat: 'en-attente', code: 'controle-365', texte }` quand
 *    l'entrée UNIQUE du match (liensParis365.js : identifiants des clubs, jamais le nom seul) est `en-attente`,
 *    `divergent` ou `refuse` ; texte de D.9, colonne « Mes paris », pour son motif (« texte d'origine » : rien ne change).
 *    365Scores en panne (règle H.2 du lot C-6, passée en paramètre) : le texte de panne, même sans entrée.
 * 3. Textes gelés qui disent « FotMob » (E.5) : récrits code par code quand le résultat de la sélection vient de
 *    365Scores (`fin-inconnue` : quand l'interrupteur est fermé) ; le code ne change jamais.
 * Une sélection sans rien à dire est absente ; un pari sans rien est absent.
 * Reprise 1 du lot C-7 (03/12/2026) : ni entrée ni rangée retrouvée, mais un résultat 365Scores → « non contrôlé »
 * (prudence, d. 78) ; `corrige` (correction de Pierre, D.2) → « Score corrigé par vous » (relecture Fable argent-6,
 * 04/12/2026) ; `marquesDuControle365` : le badge
 * « en attente de contrôle » de la page Matchs (E.4), par le même lien que les paris.
 * Lot E2a (07/12/2026, conception E2a v2 § 8) : un second import, la table des colonnes de statistiques365.js (pur) ;
 * les deux codes des statistiques disent leur cas, lu sur la marque `meta.stats365` de la rangée ; un marché de
 * statistiques réglé sur une rangée `espn` porte TEXTE_STATS_ESPN_365. Sans rangée lue : les textes d'avant.
 * Lot E2a-b (07/12/2026, I6) : une colonne que la révision ne permet pas le dit tout de suite ; une rangée qu'E2a ne lit
 * jamais (contrôle, meta.rev) garde le texte d'avant ; « se réglera tout seul » seulement quand c'est vrai.
 * Lot E2a-Q7 (07/12/2026, décision de Pierre, question 7) : les tirs entrent dans la révision 1 ; un marché de
 * statistiques réglé d'office sur une rangée `corrige` (E2a la lit aussi) porte, comme sur `espn`, TEXTE_STATS_ESPN_365 ;
 * casStatistiques365 et texteStatistiques365 prennent en dernier paramètre { colonnes, exclusions } (par défaut, la
 * table et les exclusions de statistiques365.js ; une table fabriquée pour les essais seulement).
 * Lot Q6 (13/12/2026, révision 2 ; synthèse E2a Q5 et m4) : « definitive » lit la révision de la marque (une marque
 * « vide » ou « refus » d'une révision plus ancienne sera relue : jamais « Réglez ce pari à la main » sans « Sinon ») ;
 * une marque « vide » ou « refus » posée sur des chiffres déjà écrits (`ecritRevision`) dit « releve » pour une colonne
 * permise sous cette révision, comme une marque « ecrit ».
 * -----------------------------------------------------------------------
 */

import { motFin, motFinApres } from './resultatsRetenus.js';
import { COLONNES_365, REVISION_365, ESSAIS_MAX_STATS_365, EXCLUSIONS_365, colonnePermise365 } from './statistiques365.js';
import { revisionEcrite365 } from './statistiques365.js'; // lot Q6 (m4)

// ---------------------------------------------------------------------------
// Les textes, à la lettre (annexes E.1, D.9 colonne « Mes paris », E.5 ; ajout du lot C-3)
// ---------------------------------------------------------------------------

export const TEXTE_NON_CONTROLE = 'Réglé sur le résultat de 365Scores, non contrôlé par ESPN.';
export const TEXTE_PANNE_365 = '365Scores ne répond plus : ce pari attend son retour.';
export const TEXTE_TROU_PROLONGATION = 'Réglé sur le score final ; ce match est allé au-delà de 90 min : vérifiez ce pari.';
/**
 * Relecture Fable argent-6 (04/12/2026) : `corrige` disait « Réglé sur le résultat de 365Scores, non contrôlé par ESPN »,
 * faux quand le pari a été revu sur le score de Pierre. Le pari n'est pas toujours revu (réglé à la 90e, ou prolongation
 * corrigée sans déroulé : essai-5) : ce texte ne dit que ce qui est sûr, dans tous les cas.
 */
export const TEXTE_CORRIGE = 'Score corrigé par vous : vérifiez que ce pari a bien été réglé sur ce score.';
/** Ajout du lot C-3 : la paire `divergent` / `fin-espn-non-reconnue` (hors du tableau D.9). */
export const TEXTE_FIN_ESPN_NON_RECONNUE_APRES =
  "Réglé sur le résultat de 365Scores (non contrôlé), mais ESPN donne ensuite une fin que l'appli ne sait pas lire (prolongation ou autre) : à revoir.";
export const CODE_CONTROLE_365 = 'controle-365';
/** Les verdicts d'entrée qui remplacent « pas-de-resultat » (E.4). */
export const VERDICTS_EN_ATTENTE = Object.freeze(['en-attente', 'divergent', 'refuse']);

const A_LA_90E = /^(\d+)-(\d+) à la 90e \(([^)]+)\)$/; // settlementService.js:243, recopiée
const RE_REF = /^365:[1-9]\d*$/;
const RE_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const JOUR_MS = 86_400_000;

const scoreListe = (s) => (Array.isArray(s) ? s : s && typeof s === 'object' ? [s.home, s.away] : null);
/** « 2-1 » ; « ? » si le score manque (comme les lignes d'alerte de resultatsRetenus.js). */
export function sc(s) {
  const l = scoreListe(s);
  return l && Number.isInteger(l[0]) && Number.isInteger(l[1]) ? `${l[0]}-${l[1]}` : '?';
}
// La fin, nommée (« 2-1, fin normale ») ou après un score (« 2-1 après prolongation », « 1-0 en fin normale » : D.9 et
// E.1) : les mots de resultatsRetenus.js (MOTS_DE_FIN, MOTS_DE_FIN_APRES), importés, jamais recopiés (reprise 1).
export const finNommee = (f) => motFin(f);
export const finApres = (f) => motFinApres(f);

/** E.1 : les textes d'une sélection RÉGLÉE. `v` = `versions` de l'entrée ({ s365: { score, fin }, espn: { score, fin } }). */
export const TEXTES_REGLES = Object.freeze({
  'non-controle': () => TEXTE_NON_CONTROLE,
  corrige: () => TEXTE_CORRIGE,
  'score-different': (v) => `Réglé sur 365Scores (${sc(v?.s365?.score)}). ESPN donne ${sc(v?.espn?.score)} : vérifiez ce match, et corrigez-le si ESPN a raison.`,
  'fin-differente': (v) =>
    `Réglé sur 365Scores (${sc(v?.s365?.score)}, ${finNommee(v?.s365?.fin)}). ESPN dit : ${sc(v?.espn?.score)} ${finApres(v?.espn?.fin)}. Le score à la 90e a pu être différent : vérifiez ce pari et corrigez-le à la main.`,
  'espn-90e': (score90) => `Score final et prolongation confirmés par ESPN. Le score à la 90e (${score90}) est recompté dans le déroulé 365Scores, non contrôlé par ESPN.`,
  'fin-espn-non-reconnue': () => TEXTE_FIN_ESPN_NON_RECONNUE_APRES,
  'trou-prolongation': () => TEXTE_TROU_PROLONGATION
});

/** Le club « … » d'une entrée hors périmètre : le côté sans identifiant (son nom, sinon son nom 365Scores). */
const clubInconnu = (e) => {
  const cote = e?.home && !e.home.teamId ? e.home : e?.away && !e.away.teamId ? e.away : null;
  return cote ? cote.nom ?? cote.nom365 ?? '…' : '…';
};

/**
 * D.9, colonne « Mes paris » : le texte d'une sélection EN ATTENTE, motif par motif. `null` = « texte d'origine » (rien
 * ne change). `e` = l'entrée de resultats-365.json (fin S1, versions, statut365, côtés).
 */
export const TEXTES_MES_PARIS = Object.freeze({
  'attente-espn': (e) =>
    `En attente de contrôle : 365Scores donne ${sc(e?.fin?.scoreFinal)} (${finNommee(e?.fin?.reason)}), ESPN ne l'a pas encore publié. Il se réglera tout seul si ESPN confirme, ou après deux actualisations sans ESPN (environ 6 h).`,
  incoherent: () => 'En attente : la feuille 365Scores de ce match se contredit (score et buts du match). Réglez ce pari à la main.',
  'prolongation-en-championnat': () => 'En attente : 365Scores dit ce match de championnat allé en prolongation, et ESPN ne le confirme pas. Réglez ce pari à la main.',
  'au-dela-90-sans-espn': () =>
    "En attente : match allé en prolongation, et ESPN ne suit pas cette compétition. L'appli ne règle jamais seule une prolongation non contrôlée. Réglez ce pari à la main.",
  'au-dela-90-non-controle': () =>
    "En attente : match allé en prolongation, et ESPN ne le confirme pas. L'appli ne règle jamais seule une prolongation non contrôlée. Réglez ce pari à la main, ou attendez ESPN.",
  'statut-inconnu': (e) => `En attente : 365Scores ne donne pas une fin de match claire (« ${e?.statut365 ?? '…'} »).`,
  attribue: () => 'En attente : match attribué sur tapis vert. Réglez ce pari à la main.',
  annule: () => 'Match annulé chez 365Scores : voyez le remboursement chez votre bookmaker.',
  abandonne: () => 'Match arrêté chez 365Scores : voyez le remboursement chez votre bookmaker.',
  // Relecture Fable argent-6 (04/12/2026) : il SE règle seul si ESPN le donne ensuite fini sur le même score et la même
  // fin (porteEspn P4 puis P6) ; sinon « divergent » (P5) et son alerte, ou l'alerte durable après PASSES_NON_FINIE_MAX passes.
  'espn-non-finie': () => "En attente : ESPN donne encore ce match non terminé. Il se réglera tout seul si ESPN confirme ensuite le résultat de 365Scores ; sinon, une alerte vous le dira.",
  // Lot C-3 : la même fin non lue, mais sur une entrée déjà écrite (`divergent`) : le texte de la paire.
  'fin-espn-non-reconnue': (e) =>
    e?.verdict === 'divergent' ? TEXTE_FIN_ESPN_NON_RECONNUE_APRES : "En attente : ESPN donne une fin de match que l'appli ne sait pas lire. Réglez ce pari à la main.",
  'score-different': (e) => `En attente : 365Scores donne ${sc(e?.versions?.s365?.score)}, ESPN ${sc(e?.versions?.espn?.score)}. Réglez ce pari à la main.`,
  'fin-differente': (e) =>
    `En attente : 365Scores donne ${sc(e?.versions?.s365?.score)} ${finApres(e?.versions?.s365?.fin)}, ESPN ${sc(e?.versions?.espn?.score)} ${finApres(e?.versions?.espn?.fin)}. Réglez ce pari à la main.`,
  'sens-inverse': () => "En attente : 365Scores et ESPN n'ont pas les clubs dans le même sens (terrain neutre ?). Réglez ce pari à la main.",
  'hors-perimetre': (e) => `En attente : l'appli ne reconnaît pas « ${clubInconnu(e)} » chez 365Scores. Ce match est hors de ce qu'elle suit. Réglez ce pari à la main.`,
  'competition-inconnue': () => "En attente : 365Scores range ce match dans une compétition que l'appli ne connaît pas. Réglez ce pari à la main.",
  'desaccord-magasin': null,
  'collision-de-cle': () => "En attente : l'appli n'a pas pu ranger ce match (clé déjà prise). Réglez ce pari à la main.",
  'desaccord-trou': null,
  // Relecture Fable I2 (04/12/2026) : écriture refusée après la décision (etapes365.js, enAttenteApresRefus).
  'ecriture-refusee': () => "En attente : l'appli n'a pas pu enregistrer ce résultat. Réglez ce pari à la main.",
  'trou-prolongation': () => TEXTE_TROU_PROLONGATION,
  'absente-avant-365': null,
  'absente-chez-365': null,
  'phase-inconnue': null,
  'controle-en-baisse': null,
  panne: () => TEXTE_PANNE_365,
  ecarte: null
});

/** Le texte « Mes paris » d'une entrée (verdict en-attente, divergent ou refuse) ; null = le texte d'origine reste. */
export function texteMesParis(e) {
  const f = e && typeof e.motif === 'string' ? TEXTES_MES_PARIS[e.motif] : undefined;
  return typeof f === 'function' ? f(e) : null;
}

// E.5 : les textes gelés qui disent « FotMob », récrits code par code (une copie ; le code ne change jamais).
const remplacer = (avant, apres) => (t) => t.split(avant).join(apres);
const FOTMOB_EN_365 = remplacer('FotMob', '365Scores');
export const FIN_INCONNUE_FERME = 'Réglez ce pari à la main : la page FotMob de ce match ne viendra plus.';
// Lot des textes (Q-b, 08/12/2026, après la séance 2) : depuis E2a + Q7, l'appli relève les corners et les tirs ; ces deux
// textes ne servent plus que quand casStatistiques365 ne sait rien dire de sûr (marché hors des 3 colonnes, marque
// illisible, rangée sans la clé). Ils disent donc seulement ce qui est toujours vrai.
export const STATISTIQUES_365 = "En attente : l'appli n'a pas les chiffres de ce marché pour ce match. Réglez ce pari à la main.";
const PARENTHESE_STATISTIQUES = '(FotMob ne les donne pas minute par minute, et peut compter les tirs de la séance)';
const PARENTHESE_STATISTIQUES_365 = '(365Scores ne les donne pas minute par minute)';
export const RECRITURES_365 = Object.freeze({
  'regle-a-la-90e': FOTMOB_EN_365,
  'prolongation-deroule-incomplet': FOTMOB_EN_365,
  'prolongation-sans-deroule': FOTMOB_EN_365,
  'scores-divergents': FOTMOB_EN_365,
  'match-introuvable': FOTMOB_EN_365,
  'deux-rencontres': FOTMOB_EN_365,
  'equipe-non-reconnue': (t) => t.split('par son numéro FotMob').join('par son numéro de club').split('par les numéros FotMob des deux clubs').join('par les numéros des deux clubs'),
  'prolongation-non-identifiee': (t) => t.split('par son numéro FotMob').join('par son numéro de club').split('par les numéros FotMob des deux clubs').join('par les numéros des deux clubs'),
  'statistiques-non-relevees': () => STATISTIQUES_365,
  'prolongation-statistiques': remplacer(PARENTHESE_STATISTIQUES, PARENTHESE_STATISTIQUES_365),
  erreur: remplacer('le magasin FotMob', 'le magasin')
});
/** Inchangés (E.5) : `pas-de-resultat` suit E.4. */
export const CODES_INCHANGES_365 = Object.freeze(['match-attribue', 'pas-de-regle', 'pas-de-resultat', 'a-la-prochaine-passe']);

// ---------------------------------------------------------------------------
// Lot E2a (07/12/2026), conception E2a v2 § 8 (m15, m16) : les marchés de statistiques, cas par cas
// ---------------------------------------------------------------------------
/** Un marché de statistiques réglé d'office sur une rangée `espn` : ESPN contrôle le score, jamais les chiffres. */
export const TEXTE_STATS_ESPN_365 = 'Réglé sur les chiffres relevés par 365Scores, non contrôlés par ESPN.';
/** La colonne du magasin que lit chaque marché de statistiques (settlementRules.js:203-212, colonne 1). */
export const COLONNE_DU_MARCHE_365 = Object.freeze({
  'Qui fait le plus de tirs': 'total_shots',
  'Qui fait le plus de tirs cadrés': 'shots_on_goal',
  'Qui fait le plus de corners': 'corner_kicks',
  'Total tirs cadrés': 'shots_on_goal',
  'Total corners': 'corner_kicks',
  'Tirs par équipe': 'total_shots',
  'Tirs cadrés par équipe': 'shots_on_goal'
});
const MOTS_DES_COLONNES_365 = Object.freeze({ corner_kicks: 'les corners', total_shots: 'les tirs', shots_on_goal: 'les tirs cadrés' });
const CODES_STATISTIQUES_365 = new Set(['statistiques-non-relevees', 'prolongation-statistiques']);
/** Les cas (figés) : la marque de la rangée, et la colonne du marché sous la révision en cours. */
export const CAS_STATISTIQUES_365 = Object.freeze(['pas-encore-lu', 'reponse-vide', 'reponse-refusee', 'colonne-en-attente', 'colonne-exclue', 'colonne-absente', 'releve']);
// Lot Q6-b (C8, relecture Q6, constat P) : une marque d'une révision plus ancienne (k.ancienneRevision) revient sous la
// révision en cours (I2 (d)) : redemandée une première fois à une prochaine actualisation, puis, si elle est encore
// « vide » ou « refus », une seconde fois le lendemain — « une fois le lendemain » serait faux pour elle.
const ENCORE_UNE_FOIS = (k, sujet = "l'appli") => (k.definitive ? ''
  : k.ancienneRevision ? ` ; ${sujet} les redemande encore, deux fois au plus (lors d'une prochaine actualisation, puis le lendemain). Sinon,`
  : ` ; ${sujet} les redemande une fois le lendemain. Sinon,`);
/** `statistiques-non-relevees`, un texte par cas (remplace STATISTIQUES_365 quand la rangée est lue). */
export const TEXTES_STATISTIQUES_365 = Object.freeze({
  'pas-encore-lu': () => "En attente : l'appli n'a pas encore relevé les statistiques de ce match sur 365Scores. Ce pari se réglera tout seul quand elles arriveront.",
  'reponse-vide': (k) => (k.definitive
    ? 'En attente : 365Scores ne publie pas les statistiques de ce match. Réglez ce pari à la main.'
    : `En attente : 365Scores n'a pas encore publié les statistiques de ce match${ENCORE_UNE_FOIS(k)} réglez ce pari à la main.`),
  'reponse-refusee': (k) => (k.definitive
    ? "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores. Réglez ce pari à la main."
    : `En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores${ENCORE_UNE_FOIS(k, 'elle')} réglez ce pari à la main.`),
  'colonne-en-attente': (k) => `En attente : l'appli ne relève pas encore ${k.mots} sur 365Scores (en attente de votre accord). Réglez ce pari à la main.`,
  'colonne-exclue': (k) => `En attente : l'appli ne relève pas ${k.mots} de 365Scores dans cette compétition. Réglez ce pari à la main.`,
  'colonne-absente': (k) => `En attente : 365Scores n'a pas relevé ${k.mots} de ce match. Réglez ce pari à la main.`
});
/** `prolongation-statistiques` : la parenthèse du texte gelé, un texte par cas (remplace PARENTHESE_STATISTIQUES_365). */
export const PARENTHESES_STATISTIQUES_365 = Object.freeze({
  releve: () => '(365Scores ne les donne pas minute par minute : ses chiffres comptent la prolongation)',
  'pas-encore-lu': () => "(365Scores ne les donne pas minute par minute, et l'appli ne les a pas encore relevés pour ce match)",
  'reponse-vide': () => "(365Scores n'a pas publié les statistiques de ce match)",
  'reponse-refusee': () => "(l'appli n'a pas pu lire les statistiques de ce match sur 365Scores)",
  'colonne-en-attente': (k) => `(l'appli ne relève pas encore ${k.mots} sur 365Scores)`,
  'colonne-exclue': (k) => `(l'appli ne relève pas ${k.mots} de 365Scores dans cette compétition)`,
  'colonne-absente': (k) => `(365Scores n'a pas relevé ${k.mots} de ce match)`
});

/** La marque lue en base (json_extract rend le texte JSON de l'objet) : null si aucune ; illisible → 'illisible' (le texte d'avant). */
export function marqueStats365Lue(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') return v;
  try {
    const m = JSON.parse(v);
    return m && typeof m === 'object' && !Array.isArray(m) ? m : 'illisible';
  } catch {
    return 'illisible';
  }
}

/** Lot E2a-b (I6) : les rangées qu'E2a lit (CONTROLES_STATS_365 de matchStatsDb.js, recopiés : ce fichier reste pur). */
const CONTROLES_LUS_STATS_365 = new Set(['espn', 'non-controle', 'corrige']);

/**
 * Le cas d'une sélection de statistiques sur sa rangée `{ source_ref, controle, league, stats365, rev }` (stats365 : la
 * marque lue, null si aucune ; rev : meta.rev, posé par FotMob). null : rien de sûr à dire (rangée sans la clé
 * `stats365`, marque d'une autre forme, marché inconnu sous une marque « ecrit ») → le texte d'avant.
 * Lot E2a-b (I6, les vrais paris de Pierre) : (1) une colonne que la révision en cours ne permet pas, ou que la
 * compétition exclut → « colonne-en-attente » ou « colonne-exclue » TOUT DE SUITE, quelle que soit la marque ; (2) une
 * rangée qu'E2a ne lit jamais (contrôle hors espn / non-controle / corrige, ou `rev` posé par FotMob) → null ; (3) la
 * promesse « se réglera tout seul » (pas-encore-lu) ne reste que pour : colonne permise + rangée lue par E2a + aucune
 * marque. Lot E2a-Q7 : les tirs sont permis en révision 1 comme les corners — « colonne-en-attente » n'arrive plus avec
 * la vraie table (gardé pour une colonne à venir). `options` = { colonnes, exclusions } : la table et les exclusions de
 * statistiques365.js par défaut.
 */
export function casStatistiques365(leg, rangee, options = {}) {
  const { colonnes = COLONNES_365, exclusions = EXCLUSIONS_365 } = options ?? {};
  if (!rangee || typeof rangee !== 'object' || !Object.hasOwn(rangee, 'stats365') || !RE_REF.test(String(rangee.source_ref ?? ''))) return null;
  const colonne = COLONNE_DU_MARCHE_365[leg?.market] ?? null;
  const k = { cas: null, colonne, mots: colonne ? MOTS_DES_COLONNES_365[colonne] : null, definitive: false };
  const ligne = colonne ? colonnes.find((l) => l.colonne === colonne) ?? null : null;
  if (ligne && !colonnePermise365(ligne, { revision: REVISION_365, league: rangee.league ?? null, exclusions })) {
    return { ...k, cas: colonnePermise365(ligne, { revision: REVISION_365, league: null, exclusions }) ? 'colonne-exclue' : 'colonne-en-attente' };
  }
  if (!CONTROLES_LUS_STATS_365.has(rangee.controle) || (rangee.rev !== null && rangee.rev !== undefined)) return null;
  const m = rangee.stats365;
  if (m === null) return ligne ? { ...k, cas: 'pas-encore-lu' } : null;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  // Lot Q6 (m4) : « vide » ou « refus » posé sur des chiffres déjà écrits (ecritRevision, une relecture) : la colonne
  // permise sous la révision de ces chiffres est relevée (elle est dans la base), comme sous une marque « ecrit ».
  const ecrite = revisionEcrite365(m);
  if (m.etat !== 'ecrit' && ecrite !== null && ligne && colonnePermise365(ligne, { revision: ecrite, league: rangee.league ?? null, exclusions })) return { ...k, cas: 'releve' };
  // Lot Q6 (Q5) : définitive = plus jamais relue — 2 essais SOUS LA RÉVISION EN COURS (la règle de la liste,
  // aReprendre365) ; une marque d'une révision plus ancienne revient (I2 (d)) : jamais définitive.
  // Lot Q6-b (C8) : `ancienneRevision` dit au texte qu'elle sera redemandée deux fois au plus (ENCORE_UNE_FOIS).
  if (m.etat === 'vide' || m.etat === 'refus') {
    const ancienneRevision = Number(m.revision ?? 0) < REVISION_365;
    return { ...k, cas: m.etat === 'vide' ? 'reponse-vide' : 'reponse-refusee', definitive: Number(m.essais) >= ESSAIS_MAX_STATS_365 && !ancienneRevision, ancienneRevision };
  }
  if (m.etat !== 'ecrit' || !ligne) return null;
  const parLaMarque = colonnePermise365(ligne, { revision: Number(m.revision), league: rangee.league ?? null, exclusions });
  if (parLaMarque) return { ...k, cas: 'releve' };
  if (colonnePermise365(ligne, { revision: REVISION_365, league: rangee.league ?? null, exclusions })) return { ...k, cas: 'pas-encore-lu' }; // révision neuve : relue à la passe suivante
  if (colonnePermise365(ligne, { revision: REVISION_365, league: null, exclusions })) return { ...k, cas: 'colonne-exclue' };
  return { ...k, cas: 'colonne-en-attente' };
}

/**
 * Le texte d'un des deux codes des statistiques pour une sélection 365Scores dont la rangée est lue ; null : celui d'avant.
 * `options` : celles de casStatistiques365 (lot E2a-Q7).
 */
export function texteStatistiques365(code, texte, leg, rangee, options = {}) {
  if (!CODES_STATISTIQUES_365.has(code) || typeof texte !== 'string') return null;
  const k = casStatistiques365(leg, rangee, options);
  if (!k) return null;
  if (code === 'statistiques-non-relevees') return TEXTES_STATISTIQUES_365[k.cas === 'releve' ? 'colonne-absente' : k.cas]?.(k) ?? null;
  if (!texte.includes(PARENTHESE_STATISTIQUES)) return null;
  return texte.split(PARENTHESE_STATISTIQUES).join(PARENTHESES_STATISTIQUES_365[k.cas](k));
}

/** Le texte d'un code gelé pour une sélection : récrit si le résultat vient de 365Scores (ou interrupteur fermé). */
export function texteGele365(code, texte, { de365 = false, interrupteurFerme = false } = {}) {
  if (typeof texte !== 'string') return texte;
  if (code === 'fin-inconnue') return interrupteurFerme ? FIN_INCONNUE_FERME : texte;
  const f = RECRITURES_365[code];
  return (de365 || code === 'erreur') && f ? f(texte) : texte;
}

// ---------------------------------------------------------------------------
// Les liens : sélection → entrée, sélection → rangée
// ---------------------------------------------------------------------------

const jourDe = (x) => (typeof x === 'string' && RE_JOUR.test(x.slice(0, 10)) ? x.slice(0, 10) : null);
/** Le jour d'une sélection réglée, comme le rattacheur (settlementService.js:377) : celui du résultat, sinon du coup d'envoi. */
export const jourDeLaSelection = (leg) => {
  const m = /^web-(\d{4}-\d{2}-\d{2})-/.exec(String(leg?.settledResultId ?? ''));
  return m ? m[1] : jourDe(leg?.commenceTime);
};
const statutDe = (bet, leg) => leg?.status ?? (bet?.legs?.length === 1 ? bet.status : 'pending');
const appeler = (f, ...a) => (typeof f === 'function' ? f(...a) : f);
/** Un lecteur qui lève ne coûte que SA réponse (la valeur par défaut) : jamais toute la liste. */
const essayer = (f, defaut) => {
  try {
    return f();
  } catch {
    return defaut;
  }
};

/** Les entrées (copiées, avec `source_ref`) d'un resultats-365.json lu ; une forme inconnue → aucune. */
export function entreesDe(retenus) {
  const r = retenus?.rencontres;
  if (!retenus || retenus.version !== 1 || !r || typeof r !== 'object' || Array.isArray(r)) return [];
  return Object.entries(r).filter(([ref, e]) => RE_REF.test(ref) && e && typeof e === 'object').map(([ref, e]) => ({ ...e, source_ref: ref }));
}

/**
 * @param {object} p
 * @param {object[]} p.bets              le carnet
 * @param {object} [p.reglements]        ce que rend reglementPourLaLecture ({ [id]: { [n]: { etat, code, texte } } })
 * @param {object|(() => object)|null} [p.retenus]  resultats-365.json lu (D.1), ou la fonction qui le lit, ou null
 * @param {object|null} [p.liens]        creerLiensParis365(…) : `entreeDeLaSelection(leg)`, `liensDe(entree)`
 * @param {((leg) => {homeId, awayId}|null)|null} [p.clubsDeLaSelection]  les deux clubs par clubDuMagasin (ou null)
 * @param {((leg, jour) => {source_ref, controle}|null)|null} [p.rangeeDeLaSelection]  le rattacheur (une rangée unique)
 * @param {((x) => string|null)|null} [p.sourceDuResultat]  `source` du résultat de la sélection ({ bet, leg, legIndex })
 * @param {boolean|(() => boolean)} [p.enPanne365]       règle H.2 (lot C-6)
 * @param {boolean|(() => boolean)} [p.interrupteurFerme] FotMob fermé (décision 75)
 * @param {string|null} [p.debut365]  DEBUT_365 (matchStatsDb.js) : une sélection réglée d'un match d'avant (± 1 jour) n'a ni
 *                                    entrée ni rangée 365Scores ; elle est passée sans rien lire
 * @returns {{ reglements: object, controles: object }}
 */
export function controlePourLaLecture({
  bets = [],
  reglements = {},
  retenus = null,
  liens = null,
  clubsDeLaSelection = null,
  rangeeDeLaSelection = null,
  sourceDuResultat = null,
  enPanne365 = false,
  interrupteurFerme = false,
  debut365 = null
} = {}) {
  // resultats-365.json (un objet, ou une fonction qui le lit) : lu au premier besoin, une fois.
  let index = null;
  const lesEntrees = () => {
    if (index) return index;
    const entrees = essayer(() => entreesDe(appeler(retenus)), []);
    const parResultId = new Map();
    for (const e of entrees) {
      const id = e.ecrit?.resultId;
      if (typeof id === 'string' && id) parResultId.set(id, parResultId.has(id) ? null : e); // deux entrées : aucune
    }
    index = {
      parRef: new Map(entrees.map((e) => [e.source_ref, e])),
      parResultId,
      horsPerimetre: entrees.filter((e) => e.motif === 'hors-perimetre' && VERDICTS_EN_ATTENTE.includes(e.verdict))
    };
    return index;
  };
  let panne;
  const estEnPanne = () => (panne ??= essayer(() => appeler(enPanne365) === true, false));
  let ferme;
  const estFerme = () => (ferme ??= essayer(() => appeler(interrupteurFerme) === true, false));

  const sortieR = {};
  for (const [id, parLeg] of Object.entries(reglements ?? {})) sortieR[id] = { ...parLeg };
  const controles = {};
  const poserControle = (bet, n, valeur) => {
    controles[bet.id] ??= {};
    controles[bet.id][n] = valeur;
  };

  const rangee = (leg) => {
    if (typeof rangeeDeLaSelection !== 'function') return null;
    const jour = jourDeLaSelection(leg);
    const r = jour ? essayer(() => rangeeDeLaSelection(leg, jour), null) : null;
    return r && typeof r === 'object' ? r : null;
  };
  const sourceDe = (bet, leg, legIndex) => (typeof sourceDuResultat === 'function' ? essayer(() => sourceDuResultat({ bet, leg, legIndex }), null) : null);
  const de365ParLeResultat = (bet, leg, legIndex) => sourceDe(bet, leg, legIndex) === '365scores';
  const entreeDirecte = (leg) => essayer(() => liens?.entreeDeLaSelection?.(leg) ?? null, null);

  /** L'entrée UNIQUE d'une sélection en attente (liensParis365) ; null si aucune, plusieurs, ou un club non reconnu. */
  function entreeEnAttente(bet, leg, legIndex) {
    if (!liens) return null;
    const trouvees = [];
    const directe = entreeDirecte(leg);
    if (directe) trouvees.push(directe);
    const { horsPerimetre, parRef } = lesEntrees();
    if (horsPerimetre.length && typeof liens.liensDe === 'function') {
      const clubs = typeof clubsDeLaSelection === 'function' ? essayer(() => clubsDeLaSelection(leg), null) : null;
      if (clubs?.homeId && clubs?.awayId && clubs.homeId !== clubs.awayId) {
        for (const e of horsPerimetre) {
          const vise = essayer(() => (liens.liensDe(e)?.paris ?? []).some((p) => p.id === bet.id && p.jambe === legIndex), false);
          if (vise && !trouvees.some((x) => x.source_ref === e.source_ref)) trouvees.push(e);
        }
      }
    }
    if (trouvees.length !== 1) return null;
    return parRef.get(trouvees[0].source_ref) ?? trouvees[0];
  }

  for (const bet of bets ?? []) {
    if (!bet || typeof bet !== 'object') continue;
    (Array.isArray(bet.legs) ? bet.legs : []).forEach((leg, n) => {
      if (!leg || typeof leg !== 'object') return;
      const statut = statutDe(bet, leg);
      const lu = sortieR[bet.id]?.[n] ?? null;

      // 1. Réglée d'office : le contrôle du résultat 365Scores (E.3).
      if (statut !== 'pending') {
        if (leg.settledBy !== 'auto') return;
        const jour = jourDeLaSelection(leg);
        if (debut365 && jour && decaler(jour, 1) < debut365) return; // [AVANT 365] rien à lire pour un match d'avant
        const a90 = A_LA_90E.exec(leg.settledScore ?? '');
        const { parRef, parResultId } = lesEntrees();
        let e = typeof leg.settledResultId === 'string' && leg.settledResultId ? parResultId.get(leg.settledResultId) ?? null : null;
        let r = null;
        if (!e) {
          r = rangee(leg);
          if (r && RE_REF.test(String(r.source_ref ?? ''))) e = parRef.get(r.source_ref) ?? null;
        }
        // La provenance du déroulé de la 90e (E.5) : la rangée 365Scores, l'entrée, ou le résultat.
        if (lu?.code === 'regle-a-la-90e') {
          const de365 = Boolean(e) || RE_REF.test(String(r?.source_ref ?? '')) || de365ParLeResultat(bet, leg, n);
          sortieR[bet.id][n] = { ...lu, texte: texteGele365(lu.code, lu.texte, { de365, interrupteurFerme: estFerme() }) };
        }
        const verdict = e ? e.verdict : r?.controle ?? null;
        const motif = e ? e.motif ?? null : null;
        // Reprise 1 (prudence, d. 78) : ni entrée ni contrôle de rangée retrouvés, mais le résultat qui a réglé la
        // sélection vient de 365Scores → « non contrôlé » ; venu de FotMob, d'ailleurs, ou de source inconnue : rien.
        if (!verdict) return sourceDe(bet, leg, n) === '365scores' ? poserControle(bet, n, { etat: 'non-controle', texte: TEXTES_REGLES['non-controle']() }) : undefined;
        // Réglée sur un résultat FotMob (cas (b) de H.1 : même score, rangée seule) : ce n'est pas 365Scores qui a réglé.
        const fotmob = e ? e.ecrit?.resultatFotmob === true : ![null, undefined, '365scores'].includes(sourceDe(bet, leg, n));
        if (motif === 'trou-prolongation' && !a90) return poserControle(bet, n, { etat: 'trou-prolongation', texte: TEXTES_REGLES['trou-prolongation']() });
        if (fotmob) return;
        if (verdict === 'non-controle') return poserControle(bet, n, { etat: 'non-controle', texte: TEXTES_REGLES['non-controle']() });
        // Lot E2a (§ 8) : un marché de statistiques réglé sur une rangée `espn` — ESPN n'a contrôlé que le score. Lot E2a-Q7
        // (décision de Pierre, Q7 : « 365Scores, non contrôlé par ESPN » sous chaque pari réglé sur ces chiffres) : de même
        // sur une rangée `corrige` — E2a la lit, ses chiffres viennent de 365Scores ; Pierre n'a corrigé que le score.
        if ((verdict === 'espn' || verdict === 'corrige') && Object.hasOwn(COLONNE_DU_MARCHE_365, leg.market ?? '')) return poserControle(bet, n, { etat: 'stats-365', texte: TEXTE_STATS_ESPN_365 });
        // Reprise 1 : `corrige` = la correction de Pierre (corrections-365.json, D.2 ; annexe D.1 « correction de Pierre
        // faite »), jamais un contrôle d'ESPN. Relecture Fable argent-6 (04/12) : le texte dit que c'est SA correction
        // (« Réglé sur le résultat de 365Scores » était faux quand le pari a été revu sur son score).
        if (verdict === 'corrige') return poserControle(bet, n, { etat: 'corrige', texte: TEXTES_REGLES.corrige() });
        if (verdict === 'espn') return a90 ? poserControle(bet, n, { etat: 'espn-90e', texte: TEXTES_REGLES['espn-90e'](`${a90[1]}-${a90[2]}`) }) : undefined; // espn : rien
        if (verdict === 'divergent') {
          const f = e ? TEXTES_REGLES[motif] : null;
          const texte = ['score-different', 'fin-differente', 'fin-espn-non-reconnue'].includes(motif) && f ? f(e.versions) : TEXTE_NON_CONTROLE;
          return poserControle(bet, n, { etat: 'divergent', texte });
        }
        return;
      }

      // 2. En attente : « pas-de-resultat » → le contrôle 365Scores, ou la panne (E.4, H.2).
      if (!leg.status && bet.status && bet.status !== 'pending') return;
      if (!lu) return;
      if (lu.code === 'pas-de-resultat') {
        const e = entreeEnAttente(bet, leg, n);
        const texte = e && VERDICTS_EN_ATTENTE.includes(e.verdict) ? texteMesParis(e) : null;
        if (texte) sortieR[bet.id][n] = { etat: 'en-attente', code: CODE_CONTROLE_365, texte };
        else if (estEnPanne()) sortieR[bet.id][n] = { etat: 'en-attente', code: CODE_CONTROLE_365, texte: TEXTE_PANNE_365 };
        return;
      }
      // 3. Les textes gelés qui disent « FotMob » (E.5).
      if (lu.code === 'fin-inconnue') {
        sortieR[bet.id][n] = { ...lu, texte: texteGele365(lu.code, lu.texte, { interrupteurFerme: estFerme() }) };
        return;
      }
      if (!RECRITURES_365[lu.code]) return;
      // Lot E2a (§ 8) : les deux codes des statistiques disent leur cas, lu sur la marque de la rangée 365Scores.
      if (CODES_STATISTIQUES_365.has(lu.code)) {
        const texte = texteStatistiques365(lu.code, lu.texte, leg, rangee(leg));
        if (texte) {
          sortieR[bet.id][n] = { ...lu, texte };
          return;
        }
      }
      const e = entreeDirecte(leg);
      const ecriteParNous = Boolean(e) && Boolean(e.ecrit?.resultatsLe || e.ecrit?.resultId) && e.ecrit?.resultatFotmob !== true;
      const r = ecriteParNous ? null : rangee(leg);
      const de365 = ecriteParNous || RE_REF.test(String(r?.source_ref ?? '')) || de365ParLeResultat(bet, leg, n);
      sortieR[bet.id][n] = { ...lu, texte: texteGele365(lu.code, lu.texte, { de365, interrupteurFerme: estFerme() }) };
    });
  }
  return { reglements: sortieR, controles };
}

/** La réponse de GET /bets avec `controle` joint aux paris qui en ont un (les autres rendus comme avant). */
export function avecLesControles(corps, controles) {
  if (!corps || !Array.isArray(corps.bets) || !controles || !Object.keys(controles).length) return corps;
  return { ...corps, bets: corps.bets.map((b) => (b && controles[b.id] && Object.keys(controles[b.id]).length ? { ...b, controle: controles[b.id] } : b)) };
}

/**
 * E.4, page Matchs (reprise 1 du lot C-7) : le badge « en attente de contrôle » de MatchCard. Une rencontre de la liste
 * est marquée quand son entrée UNIQUE de resultats-365.json est `en-attente`, `divergent` ou `refuse`, par le lien des
 * paris (liensParis365 : ses deux clubs par clubDuMagasin, mêmes `teamId`, même compétition, ± 1 jour), jamais par le
 * nom seul. Sans entrée en attente, rien d'autre n'est lu (ni clubs, ni base) ; seules les rencontres de la même
 * compétition, à ± 1 jour d'une entrée en attente, sont essayées.
 * @param {object[]} matches  la liste de GET /api/matches (`league`, `commenceTime`, `home`, `away`)
 * @param {{ retenus, liens }} lecteurs  ceux de `lecteursDuControle365` (valeurs ou fonctions)
 * @returns {Array<[number, object]>} [indice, copie de la rencontre avec `controle365: 'en-attente'`] ; la liste reçue
 *   n'est pas modifiée
 */
export function marquesDuControle365(matches, { retenus, liens } = {}) {
  if (!Array.isArray(matches) || !matches.length) return [];
  const enAttente = essayer(() => entreesDe(appeler(retenus)), []).filter((e) => VERDICTS_EN_ATTENTE.includes(e?.verdict) && typeof e.league === 'string' && jourDe(e.date));
  if (!enAttente.length) return [];
  const proche = (m) => {
    const jour = jourDe(m?.commenceTime);
    return Boolean(jour) && enAttente.some((e) => e.league === m.league && Math.abs(Date.parse(`${e.date}T00:00:00Z`) - Date.parse(`${jour}T00:00:00Z`)) <= JOUR_MS);
  };
  let l;
  const marques = [];
  matches.forEach((m, i) => {
    if (!m || typeof m !== 'object' || !proche(m)) return;
    l ??= essayer(() => appeler(liens), null);
    const e = essayer(() => l?.entreeDeLaSelection?.({ league: m.league, commenceTime: m.commenceTime, homeName: m.home, awayName: m.away }) ?? null, null);
    if (e && VERDICTS_EN_ATTENTE.includes(e.verdict)) marques.push([i, { ...m, controle365: 'en-attente' }]);
  });
  return marques;
}

// ---------------------------------------------------------------------------
// Les lecteurs du serveur (le contrôleur donne les modules : ce fichier n'importe que les mots de fin)
// ---------------------------------------------------------------------------

const decaler = (j, n) => new Date(Date.parse(`${j}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);

/**
 * Les lecteurs de `controlePourLaLecture`, pour UNE lecture de Mes paris. Tout est paresseux : la base n'est ouverte, le
 * fichier des résultats lu et `etatFotmob()` appelé que si une sélection en a besoin.
 * @param {object} d  { bets, openDb, clubDuMagasin, createResultLookup, listMatchResults, readJsonFile, cheminRetenus,
 *                      etatFotmob, fotmobOuvert, creerLiensParis365, debut365 }
 */
export function lecteursDuControle365(d) {
  let base = null;
  const db = () => (base ??= d.openDb());
  let lu;
  const retenus = () => {
    if (lu === undefined) {
      try {
        lu = d.readJsonFile(d.cheminRetenus, null);
      } catch {
        lu = null; // illisible : aucune entrée, les textes d'origine restent
      }
    }
    return lu;
  };
  let entrees = null;
  // Les clubs comme le rattacheur (settlementService.js:316-336) : clubDuMagasin, une erreur vaut « non reconnu ».
  const clubs = new Map();
  const club = (nom, league) => {
    const k = `${league ?? ''}\u0000${nom ?? ''}`;
    if (!clubs.has(k)) {
      let id = null;
      try {
        id = nom ? d.clubDuMagasin(nom, league, db()) : null;
      } catch {
        id = null;
      }
      clubs.set(k, typeof id === 'string' && id ? id : null);
    }
    return clubs.get(k);
  };
  const liens = d.creerLiensParis365({ paris: () => d.bets, clubDuMagasin: (nom, league) => club(nom, league), pronosticsGeles: () => [], entrees: () => (entrees ??= entreesDe(retenus())) });
  let requete = null;
  /** LA rangée du magasin entre ces deux numéros, dans ce sens, à un jour près, dans cette compétition (sinon null). */
  const rangeeDeLaSelection = (leg, jour) => {
    if (!jour || (d.debut365 && decaler(jour, 1) < d.debut365)) return null; // aucune rangée 365Scores avant DEBUT_365
    const idDom = club(leg.homeName, leg.league ?? null);
    const idExt = club(leg.awayName, leg.league ?? null);
    if (!idDom || !idExt || idDom === idExt) return null;
    // Lot E2a (§ 8) : + la marque des statistiques (meta.stats365, null si aucune) et la compétition de la rangée.
    // Lot E2a-b (I6) : + meta.rev (une rangée touchée par FotMob n'est jamais lue par E2a : aucune promesse).
    requete ??= db().prepare("SELECT league, source_ref, controle, json_extract(meta, '$.stats365') AS stats365, json_extract(meta, '$.rev') AS rev FROM matches WHERE home_id = ? AND away_id = ? AND date BETWEEN ? AND ?");
    const lignes = requete.all(idDom, idExt, decaler(jour, -1), decaler(jour, 1)).filter((r) => !leg.league || r.league === leg.league);
    return lignes.length === 1 ? { source_ref: lignes[0].source_ref ?? null, controle: lignes[0].controle ?? null, league: lignes[0].league ?? null, stats365: marqueStats365Lue(lignes[0].stats365), rev: lignes[0].rev ?? null } : null;
  };
  let trouver = null;
  /** La `source` du résultat de la sélection : celui qui l'a réglée (settledResultId), sinon celui du règlement (par
   *  son identifiant, puis le jour du coup d'envoi, comme chercherResultat, settlementService.js:203-214). */
  const sourceDuResultat = ({ leg }) => {
    trouver ??= d.createResultLookup(d.listMatchResults());
    const parId = (id) => (typeof id === 'string' && id ? trouver(id, null, leg.homeName, leg.awayName) : null);
    const r = parId(leg.settledResultId) ?? parId(leg.matchId) ?? (jourDe(leg.commenceTime) ? trouver(leg.matchId, jourDe(leg.commenceTime), leg.homeName, leg.awayName, { league: leg.league ?? null }) : null);
    return r?.source ?? null;
  };
  return {
    retenus,
    liens,
    clubsDeLaSelection: (leg) => ({ homeId: club(leg?.homeName, leg?.league ?? null), awayId: club(leg?.awayName, leg?.league ?? null) }),
    rangeeDeLaSelection,
    sourceDuResultat,
    // H.2, posée par le lot C-6 : `etatFotmob()`, interrupteur fermé, rend l'état de 365Scores (`ferme: true`, `enPanne`).
    enPanne365: () => {
      if (d.fotmobOuvert()) return false;
      const etat = d.etatFotmob();
      return etat?.ferme === true && etat.enPanne === true;
    },
    interrupteurFerme: () => !d.fotmobOuvert(),
    debut365: d.debut365 ?? null
  };
}
