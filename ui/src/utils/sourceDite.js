/**
 * sourceDite.js — la vraie source d'une rencontre du magasin, dite à l'écran (lot L1 des libellés, 30/12/2026).
 * -----------------------------------------------------------------------
 * FotMob est fermé aux programmes depuis le 01/12/2026 (server/src/data/sources365/interrupteur.js) ; depuis le
 * 02/12, les rencontres viennent de 365Scores. Une rangée écrite par 365Scores porte meta.source « 365scores » et
 * meta.rev365, et l'adresse webws.365scores.com dans `sources` (server/src/data/sources365/rangee365.js) ; elle n'a
 * jamais ni stade, ni affluence, ni météo, ni arbitre (CLES_META_ABSENTES_365), ni note de joueur
 * (server/src/data/sources365/joueurs365.js). Une rangée écrite par FotMob porte meta.rev et l'adresse www.fotmob.com
 * (server/src/data/providers/fotMobProvider.js).
 * Sans aucune marque ni adresse, la date décide : avant le 02/12, FotMob ; ensuite, 365Scores. Deux marques qui se
 * contredisent, une autre adresse seulement (ESPN…), ou ni marque ni date lisible : null, jamais une source devinée.
 * Pur, sans Vue ni import.
 * -----------------------------------------------------------------------
 */

/** Le premier jour où les rencontres viennent de 365Scores. */
export const BASCULE_365 = '2026-12-02';

/**
 * La source d'une rencontre du magasin : '365scores', 'fotmob', ou null quand rien ne permet de le dire.
 * @param {{ meta?: object|null, sources?: string[]|null, date?: string|null }|null|undefined} entree
 * @returns {'365scores'|'fotmob'|null}
 */
export function sourceDuMatch(entree) {
  if (!entree || typeof entree !== 'object') return null;
  const meta = entree.meta && typeof entree.meta === 'object' ? entree.meta : {};
  const adresses = Array.isArray(entree.sources) ? entree.sources.map(String) : [];
  const de365 = meta.source === '365scores' || meta.rev365 != null || adresses.some((a) => a.includes('365scores.com'));
  const deFotmob = meta.source === 'fotmob' || meta.rev != null || adresses.some((a) => a.includes('fotmob.com'));
  if (de365 && deFotmob) return null;
  if (de365) return '365scores';
  if (deFotmob) return 'fotmob';
  if (adresses.length) return null;
  const jour = typeof entree.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(entree.date) ? entree.date.slice(0, 10) : null;
  if (!jour) return null;
  return jour < BASCULE_365 ? 'fotmob' : '365scores';
}

/** Le sous-titre de la carte « Rencontre » (stade, affluence, météo, arbitre), selon la source du match. */
export const SOUS_TITRES_RENCONTRE = Object.freeze({
  fotmob: 'Stade, affluence, météo et arbitre publiés par FotMob.',
  '365scores': "Stade, affluence, météo et arbitre : plus de source depuis le 01/12, ce match n'en a pas.",
  inconnue: 'Stade, affluence, météo et arbitre : source non indiquée pour ce match.'
});

/** Le sous-titre de l'onglet « Stats joueurs », selon la source du match. */
export const SOUS_TITRES_JOUEURS = Object.freeze({
  fotmob: 'Les statistiques individuelles de la feuille de match, par famille, comme chez FotMob.',
  '365scores': 'Les statistiques individuelles de la feuille de match, par famille, lues chez 365Scores (sans note de joueur).',
  inconnue: 'Les statistiques individuelles de la feuille de match, par famille.'
});

/** @param {object|null|undefined} entree @returns {string} */
export const sousTitreRencontre = (entree) => SOUS_TITRES_RENCONTRE[sourceDuMatch(entree) ?? 'inconnue'];

/** @param {object|null|undefined} entree @returns {string} */
export const sousTitreJoueurs = (entree) => SOUS_TITRES_JOUEURS[sourceDuMatch(entree) ?? 'inconnue'];
