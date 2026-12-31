/**
 * provenanceCalibration.js — lot L3-6 des libellés (31/12/2026) : la vraie source des résultats dans la liste « provenance »
 * du bloc « Calibration du mois » (CalibrationPanel.vue, Historique moteur).
 * -----------------------------------------------------------------------
 * Le texte `resultats` vient du serveur (server/src/data/calibration.js, PROVENANCE), un fichier SCELLÉ par le banc de
 * l'étape 46 : il dit encore « magasin FotMob ». Depuis le 02/12, le magasin local reçoit les rangées de 365Scores
 * (résultats contrôlés par ESPN, statistiques d'équipe depuis le 07/12) : le texte est récrit ICI, à l'affichage, avec
 * les mots du carnet de l'IA (server/src/data/aiScorecard.js). Seul le texte exact d'aujourd'hui est remplacé ; tout
 * autre texte (un serveur déjà corrigé, un texte inconnu) est montré tel quel, et les trois autres lignes
 * (`pronostics`, `cloture`, `paris`) ne sont jamais touchées. Règle pure : aucun import, aucun effet de bord.
 * -----------------------------------------------------------------------
 */

/** Le texte `resultats` du serveur aujourd'hui (calibration.js, PROVENANCE), à l'octet. */
export const RESULTATS_DU_SERVEUR = 'Scores et statistiques du magasin FotMob (tables matches et team_stats), réglés comme au banc d’essai : score de la 90e minute, match attribué écarté, 0-0 de corners ou de tirs = non relevé.';

/** Ce que l'écran en montre : le magasin local, FotMob jusqu'au 01/12, puis 365Scores. */
export const RESULTATS_DITS = 'Scores et statistiques du magasin local (FotMob jusqu’au 01/12, puis 365Scores ; tables matches et team_stats), réglés comme au banc d’essai : score de la 90e minute, match attribué écarté, 0-0 de corners ou de tirs = non relevé.';

/**
 * La provenance d'une réponse de la calibration, telle que l'écran la montre : `resultats` récrit seulement s'il est le
 * texte exact d'aujourd'hui (une copie : la réponse n'est jamais changée), tout le reste tel quel ; rien reçu : null.
 */
export function provenanceDite(provenance) {
  if (provenance === null || provenance === undefined) return null;
  if (typeof provenance !== 'object' || provenance.resultats !== RESULTATS_DU_SERVEUR) return provenance;
  return { ...provenance, resultats: RESULTATS_DITS };
}
