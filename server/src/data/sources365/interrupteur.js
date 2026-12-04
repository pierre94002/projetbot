/**
 * Lot C-0 du branchement 365Scores (03/12/2026) : L'INTERRUPTEUR UNIQUE de la source des rencontres.
 *
 * Décision 75 de Pierre (02/12/2026, 19:20) : FotMob est fermé aux programmes depuis le 01/12/2026 (signature
 * « x-mas » exigée, aucun contournement) ; 365Scores le remplace pour les calendriers et les résultats, ESPN
 * contrôle les résultats (décision 76).
 *
 * La valeur est une CONSTANTE DU CODE : ni engine-config.json, ni .env, ni Réglages. Fermé par défaut.
 *
 * Qui le lit (conception C-E1, § 2.1 et annexe B.1) :
 *  1. fetchJson (data/providers/fotMobProvider.js), en première instruction : lève FotmobFerme avant tout fetch,
 *     sans note de santé (noterReponseFotmob) ni redemande ;
 *  2. lireCommentaire (data/providers/fotMobCommentaire.js), après le contrôle de l'identifiant : rend null ;
 *     commentaireDuMatch rend alors [] ;
 *  3. jobs/matchStatsAutoRefresh.js : le `due` des 6 étapes FotMob (bloc d'ajout pur) ;
 *  4. plus tard : les étapes 365Scores (lot C-5), la santé des sources et la recette (lot C-6).
 *
 * Basculer la seule constante n'est PAS un retour arrière (§ 2.4) : les étapes FotMob se relanceraient contre un
 * FotMob fermé. Le seul retour prévu est complet (§ 13). `__essais.forcer` ne sert qu'aux témoins rouges des essais.
 *
 * Module pur : aucun import, aucun réseau, aucun fichier, aucune base.
 */

/** Décision 75 (02/12/2026) : les rencontres viennent de 365Scores ; FotMob est fermé. Valeurs : '365scores' ou 'fotmob'. */
export const SOURCE_DES_RENCONTRES = '365scores';

/** Le jour où FotMob s'est fermé aux programmes (401 « x-mas-rejected » sur la liste du jour et les feuilles). */
export const FOTMOB_FERME_DEPUIS = '2026-12-01';

const SOURCES = Object.freeze(['365scores', 'fotmob']);

/** La source forcée par un essai (témoin rouge), sinon null : la constante fait foi. */
let forcee = null;

/** Vrai seulement si FotMob est la source des rencontres (jamais aujourd'hui, hors témoin d'essai). */
export function fotmobOuvert() {
  return (forcee ?? SOURCE_DES_RENCONTRES) === 'fotmob';
}

/** L'erreur levée par fetchJson quand l'interrupteur est fermé : AUCUNE requête n'est partie. */
export class FotmobFerme extends Error {
  constructor(url = null) {
    super(`FotMob fermé (interrupteur, décision 75) : fermé aux programmes depuis le ${FOTMOB_FERME_DEPUIS}, aucune requête envoyée${url ? ` (${url})` : ''}.`);
    this.name = 'FotmobFerme';
    this.code = 'fotmob-ferme';
    this.url = url ?? null;
    this.sansRequete = true;
  }
}

/** Pour les témoins rouges des essais SEULEMENT : forcer une source, puis remettre la constante. */
export const __essais = Object.freeze({
  forcer(source) {
    if (!SOURCES.includes(source)) throw new Error(`interrupteur : source inconnue « ${source} » (attendu : ${SOURCES.join(' ou ')})`);
    forcee = source;
  },
  remettre() {
    forcee = null;
  }
});
