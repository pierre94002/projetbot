/**
 * LES AJOUTS DE L'ÉTAPE F (le Direct lu chez 365Scores, phase 2, 30/12/2026 ; conception F-direct v2, § 2.3) à
 * jobs/liveWatch.js — retirés, PUIS les blocs de la 46 retirés (aides/ajouts46.mjs), le fichier redevient celui d'avant la 46
 * À L'OCTET (T-X8 de directFrontiere.test.mjs ; le sha1 de la fixture « avant », fixtures/direct-boucle-avant-46.json).
 * Ce n'est PAS un fichier de test.
 *
 * Chaque ajout est un bloc de lignes ENTIÈRES, de la ligne `// ---- étape F (début) …` à la ligne `// ---- étape F (fin) ----`
 * comprises (indentation libre). Le retrait ne se fait que si TOUS les repères vont par paires bien formées (un début, puis
 * sa fin, sans début entre les deux) : sinon le texte est rendu tel quel et la comparaison à l'octet tombe d'elle-même. Un
 * bloc F peut se trouver DANS un bloc de la 46 (getEtatMinute) : il est retiré le premier, le bloc de la 46 ensuite.
 */

/** La ligne qui ouvre un bloc, et celle qui le ferme. */
export const DEBUT_F = /^[ \t]*\/\/ ---- étape F \(début\).*$/;
export const FIN_F = /^[ \t]*\/\/ ---- étape F \(fin\) ----$/;

/** Les blocs de l'étape F : [{ debut, fin }] en numéros de ligne (0 = la première), ou null si un repère est orphelin. */
export function blocsF(texte) {
  const lignes = texte.split('\n');
  const blocs = [];
  let ouvert = null;
  for (const [i, l] of lignes.entries()) {
    if (DEBUT_F.test(l)) {
      if (ouvert !== null) return null;
      ouvert = i;
    } else if (FIN_F.test(l)) {
      if (ouvert === null) return null;
      blocs.push({ debut: ouvert, fin: i });
      ouvert = null;
    } else if (/étape F \((début|fin)\)/.test(l) && /^[ \t]*\/\/ ----/.test(l)) {
      return null;
    }
  }
  return ouvert === null ? blocs : null;
}

/** Le texte SANS les blocs de l'étape F (lignes entières, fins de ligne comprises) ; tel quel si un repère est orphelin. */
export function sansBlocsF(texte) {
  const blocs = blocsF(texte);
  if (!blocs || !blocs.length) return texte;
  const retirees = new Set();
  for (const b of blocs) for (let i = b.debut; i <= b.fin; i++) retirees.add(i);
  return texte
    .split('\n')
    .filter((_, i) => !retirees.has(i))
    .join('\n');
}
