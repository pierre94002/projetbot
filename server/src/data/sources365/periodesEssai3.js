/**
 * periodesEssai3.js — LA PÉRIODE d'un match de l'essai n° 3 (lot C-8 du branchement 365Scores, 03/12/2026).
 * -----------------------------------------------------------------------
 * Décision 77 de Pierre : l'essai n° 3 garde TOUS ses matchs, et son bilan se fait aussi par période. Trois
 * périodes, plus une case à part (conception C-E1, § 9) :
 *   - 'fotmob' : coup d'envoi AVANT BORNE_FOTMOB, le 30/11/2026 à 22:30 UTC (23:30 à Paris, Q7) ;
 *   - 'trou'   : de BORNE_FOTMOB (comprise) jusqu'à la bascule vers 365Scores (`basculeLe` de bascule-365.json,
 *                annexe D.4), exclue ; sans `basculeLe` (fichier absent : pas encore basculé), le trou court
 *                jusqu'à maintenant ;
 *   - '365'    : à partir de `basculeLe` (compris) ;
 *   - 'heure-inconnue' : une rencontre SANS heure datée d'un JOUR COUPÉ par une borne : le 30/11 (midi UTC la
 *                rangerait « fotmob », à tort : un match de 23:45 à Paris est dans le trou) [rel-10] et, de même, le
 *                jour UTC de `basculeLe` (reprise 1 du lot C-8, réponse 1 de l'orchestrateur) ; de même aussi, sans
 *                heure ni date lisible.
 * L'instant d'un match est `meta.kickoff` (`coupDEnvoi`), sinon midi UTC de son jour (`date`, AAAA-MM-JJ) : hors des
 * jours coupés, tout le jour tombe du même côté des deux bornes.
 * LA PÉRIODE EST CELLE DU MATCH, jamais celle de la source qui a écrit sa rencontre : un match du 01/12 écrit par la
 * goutte FotMob est dans le « trou » (d. 77). Ce module ne reçoit donc aucune source.
 *
 * Pur : ne lit ni base, ni fichier, ni horloge ; aucun réseau.
 * -----------------------------------------------------------------------
 */

/** Fin de la période FotMob : le 30/11/2026 à 23:30 à Paris (Q7). Un coup d'envoi à cet instant est dans le trou. */
export const BORNE_FOTMOB = '2026-11-30T22:30:00.000Z';
/** Le jour UTC de la borne, premier des jours coupés : une rencontre de ce jour sans heure ne se range pas (« heure inconnue »). */
export const JOUR_DE_LA_BORNE = '2026-11-30';
/** Les périodes, dans l'ordre du bilan. */
export const PERIODES = Object.freeze(['fotmob', 'trou', '365', 'heure-inconnue']);

const BORNE_MS = Date.parse(BORNE_FOTMOB);

/** Un instant lisible (texte ISO) en millisecondes, sinon null. */
const instantDe = (x) => {
  if (typeof x !== 'string' || !x.trim()) return null;
  const t = Date.parse(x);
  return Number.isFinite(t) ? t : null;
};

/** Un jour AAAA-MM-JJ qui existe vraiment (le 31/11 n'existe pas), sinon null. */
const jourDe = (d) => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const midi = Date.parse(`${d}T12:00:00.000Z`);
  return Number.isFinite(midi) && new Date(midi).toISOString().slice(0, 10) === d ? d : null;
};

/**
 * Les JOURS COUPÉS (UTC, AAAA-MM-JJ) : le 30/11 (BORNE_FOTMOB) et, si la bascule est notée, le jour UTC de
 * `basculeLe`. Une rencontre sans heure de l'un de ces jours ne se range pas : midi la mettrait au hasard d'un côté.
 */
export function joursCoupes({ basculeLe = null } = {}) {
  const jours = [JOUR_DE_LA_BORNE];
  const bascule = instantDe(basculeLe);
  if (bascule !== null) jours.push(new Date(bascule).toISOString().slice(0, 10));
  return jours;
}

/**
 * La période d'un match : `coupDEnvoi` = `meta.kickoff` de sa rencontre (ou null), `date` = son jour (AAAA-MM-JJ) ;
 * `basculeLe` = l'instant de la bascule (bascule-365.json), absent ou illisible = pas encore basculé.
 * Rend 'fotmob', 'trou', '365' ou 'heure-inconnue'.
 */
export function periodeDe({ coupDEnvoi = null, date = null } = {}, { basculeLe = null } = {}) {
  let t = instantDe(coupDEnvoi);
  if (t === null) {
    const jour = jourDe(date);
    if (jour === null || joursCoupes({ basculeLe }).includes(jour)) return 'heure-inconnue';
    t = Date.parse(`${jour}T12:00:00.000Z`);
  }
  if (t < BORNE_MS) return 'fotmob';
  const bascule = instantDe(basculeLe);
  if (bascule === null || t < bascule) return 'trou';
  return '365';
}
