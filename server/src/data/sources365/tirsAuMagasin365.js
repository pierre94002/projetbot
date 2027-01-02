/**
 * Lot CQ-2, 2e tour (contrôle quotidien, « Chiffres d’équipe impossibles » ; oui de Pierre le 01/01/2027 à 12 h 05,
 * relecture Fable du 02/01/2027) — l'état des tirs d'un match AU MAGASIN quand 365Scores a publié des tirs impossibles.
 * Un module pur, SANS aucun import, partagé par le contrôle quotidien (db/dailyChecks.js, la ligne orange de chaque
 * match tracé) et par l'outil en lecture seule scripts/sources365/tirs-vides-365.mjs (D1) : les deux disent le même état
 * du même match, par les mêmes règles.
 *
 * - MOTIF_TIRS_IMPOSSIBLES_365 : le motif que statistiques365.js laisse sur une marque meta.stats365 « ecrit » quand sa
 *   garde a vidé le détail des tirs d'un camp (seulement à une première écriture : marqueStatistiques365). C'est l'un
 *   des motifs figés de MOTIFS_STATISTIQUES_365 (un essai le garde ; ce module n'importe rien).
 * - campDeTirsFaux(t) : les règles rouges des tirs de « Chiffres d’équipe impossibles » (db/dataHealth.js,
 *   controlesDeRencontre, partie 2), sur une rangée team_stats : cadrés > tirs ; cadrés + non cadrés + contrés ≠ tirs
 *   (les trois connus) ; dans la surface + hors de la surface ≠ tirs (les deux connus, leur somme > 0 : 0 + 0 ne se juge
 *   pas). Sans total, rien ne se juge ; un terme NULL ne se juge pas. Un essai de concordance le compare au vrai contrôle.
 * - etatDesTirsAuMagasin365(camps) : camps = les rangées team_stats du match (0, 1 ou 2 ; clés = noms de colonnes ; une
 *   valeur qui n'est pas un nombre fini compte comme NULL). Dans cet ordre :
 *   1. « sans-total » : aucun camp n'a de total des tirs (aucune rangée, ou des rangées sans total) ;
 *   2. « a-nettoyer » : un camp est faux (campDeTirsFaux) : le détail faux écrit avant la garde est encore au magasin ;
 *   3. « vide » : un camp qui a un total a au moins une des 5 colonnes du détail à NULL ;
 *   4. « juste » : sinon (le détail au magasin fait son total, rien ne manque).
 *
 * Pourquoi « vide » reste « au moins une des 5 colonnes du détail à NULL », et non la règle plus étroite proposée par la
 * relecture Fable (constat 3 : les cadrés à NULL, ou la surface à NULL d'un seul camp) : l'appli ne pose le motif que si
 * la garde a vidé au moins un groupe d'un camp, et seulement à une première écriture, la seule où ce vide arrive
 * vraiment au magasin ; pour tout motif posé par l'appli, « vide » ⟺ un détail à NULL. La règle étroite lirait
 * « juste » un match dont les DEUX camps ont eu la surface vidée : un vrai manque caché. Une surface que 365Scores ne
 * publie pas ne se distingue pas d'une surface vidée : les deux sont « vide ». Un motif posé à la main sur une mauvaise
 * clé se voit à la liste des clés de D1 (le contrôle du nettoyage compare les clés, pas seulement le Σ).
 */

export const MOTIF_TIRS_IMPOSSIBLES_365 = 'tirs-impossibles';

/** Les 6 colonnes des tirs de team_stats : le total, puis les 5 du détail. */
const TIRS = ['total_shots', 'shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'];
const DETAIL = TIRS.slice(1);
const nombre = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Les règles rouges des tirs (dataHealth.js, controlesDeRencontre, partie 2) sur une rangée team_stats. */
export function campDeTirsFaux(t) {
  const [tirs, cadres, nonCadres, contres, dedans, dehors] = TIRS.map((c) => nombre(t?.[c]));
  if (tirs === null) return false;
  if (cadres !== null && cadres > tirs) return true;
  if (cadres !== null && nonCadres !== null && contres !== null && cadres + nonCadres + contres !== tirs) return true;
  return dedans !== null && dehors !== null && dedans + dehors > 0 && dedans + dehors !== tirs;
}

/** L'état des tirs du match au magasin : « sans-total », « a-nettoyer », « vide » ou « juste » (dans cet ordre). */
export function etatDesTirsAuMagasin365(camps) {
  const lus = (camps ?? []).filter(Boolean);
  const avecTotal = lus.filter((t) => nombre(t.total_shots) !== null);
  if (!avecTotal.length) return 'sans-total';
  if (lus.some(campDeTirsFaux)) return 'a-nettoyer';
  if (avecTotal.some((t) => DETAIL.some((c) => nombre(t[c]) === null))) return 'vide';
  return 'juste';
}
