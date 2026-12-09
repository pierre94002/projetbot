/**
 * alerteStats365.js — le texte de l'alerte durable `stats365` (lot E2a, 07/12/2026 ; conception E2a v2 § 7, I5).
 * -----------------------------------------------------------------------
 * L'étape « Statistiques d’équipe (365Scores) » (server/src/data/sources365/etapes365.js) la pose après 2 passes de
 * suite où des matchs attendent leurs statistiques sans qu'aucun chiffre ne soit écrit ; elle part à la première passe
 * qui écrit des chiffres, ou quand plus rien n'attend. Valeur : { depuis, passes, raison, enAttente, pronosticsJ2,
 * updatedAt }. Fichier NEUF, à part : jamais dans utils/controleQuotidien.js. Pur, sans Vue.
 * Montré dans RefreshStatusPanel.vue et AppTopbar.vue, à côté de l'alerte `source365`.
 * -----------------------------------------------------------------------
 */

/** Les raisons (codes figés côté serveur : RAISONS_STATS_MUETTES_365), en mots simples ; une raison inconnue est dite telle. */
export const RAISONS_STATS_365 = Object.freeze({
  'acces-refuse': '365Scores refuse l’accès, 401 ou 403',
  limite: '365Scores limite les demandes, 429',
  'arret-du-jour': 'arrêtées pour la journée après un refus de 365Scores',
  ferme: 'client 365Scores fermé',
  budget: 'plus de requêtes dans la passe après les résultats',
  pannes: 'pannes de 365Scores',
  'plafond-passe': 'plafond de la passe atteint',
  'plafond-jour': 'plafond du jour atteint',
  // Lot E2a-b (07/12) : « forme » (I2 (a), m1), « sans-chiffres » aussi un arrêt (I2 (b), 5 de suite), « magasin » (m2).
  forme: '365Scores répond sous une forme que l’appli ne sait pas lire : libellé, club ou côté inattendu',
  'sans-chiffres': 'réponses sans chiffres, vides ou refusées',
  magasin: 'le magasin n’a pas pu écrire les statistiques',
  'juste-fini': 'matchs tout juste finis',
  'non-ecrites': 'écritures refusées par le magasin'
});

/** Le libellé court de la puce du haut. */
export const LIBELLE_ALERTE_STATS_365 = 'Statistiques 365Scores muettes';

const compte = (n, un, plusieurs) => `${Number(n ?? 0).toLocaleString('fr-FR')} ${Math.abs(Number(n ?? 0)) > 1 ? plusieurs : un}`;

/**
 * « Statistiques d’équipe de 365Scores muettes depuis 2 actualisations (pannes de 365Scores) : 12 matchs attendent
 * leurs statistiques. Les paris sur les corners et les tirs attendent. », ou null (pas d'alerte). Les tirs depuis Q7
 * (lot des textes, Q-d, 08/12/2026).
 */
export function texteAlerteStats365(valeur) {
  if (!valeur || typeof valeur !== 'object') return null;
  const passes = Number(valeur.passes) || 2;
  const raison = RAISONS_STATS_365[valeur.raison] ?? `raison inconnue : ${valeur.raison ?? '?'}`;
  const attente = Number(valeur.enAttente) || 0;
  const pronostics = Number(valeur.pronosticsJ2) || 0;
  const qui = attente ? compte(attente, 'match attend ses statistiques', 'matchs attendent leurs statistiques') : 'aucun chiffre écrit';
  const j2 = pronostics ? ` ; ${compte(pronostics, 'pronostic gelé encore sans statistiques', 'pronostics gelés encore sans statistiques')} à J+2` : '';
  return `Statistiques d’équipe de 365Scores muettes depuis ${compte(passes, 'actualisation', 'actualisations')} (${raison}) : ${qui}${j2}. Les paris sur les corners et les tirs attendent.`;
}
