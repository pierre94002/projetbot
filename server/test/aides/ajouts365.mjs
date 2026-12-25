/**
 * LES AJOUTS PURS DE LA SÉANCE 1 DU BRANCHEMENT 365SCORES (lot C-0, 03/12/2026 ; puis E1-a, C-5 et C-6) aux fichiers gelés
 * (listes L147 et L17/11, annexe C.1 de la conception C-E1) — retirés, chaque fichier redevient celui de DÉPART À L'OCTET :
 * le sha1 BRUT noté dans sha1-depart-365.txt (racine du dossier du code, une ligne « sha1 chemin » par fichier, chemin depuis
 * le dossier du code). Ce n'est PAS un fichier de test ; l'essai est ajouts365.test.mjs.
 *
 * Un ajout de la séance 1 est TOUJOURS un bloc de lignes entières, ouvert et fermé par une ligne de commentaire seule :
 *     // [365, séance 1 : ajout pur, début]
 *     …
 *     // [365, séance 1 : ajout pur, fin]
 * (indentation libre). Le retrait ne se fait que si les marques sont bien formées : une marque ouverte deux fois, une fin
 * sans début ou un bloc jamais fermé laissent le texte TEL QUEL, et la comparaison à l'octet tombe d'elle-même. Une ligne
 * qui porte la marque avec autre chose (du code, une autre marque) n'est pas une marque : elle reste, et la comparaison tombe.
 *
 * Les fichiers couverts (conception, annexe B.4) : jobs/matchStatsAutoRefresh.js, data/db/matchStatsDb.js,
 * data/providers/fotMobProvider.js et data/sourceHealth.js. data/providers/fotMobCommentaire.js, hors des listes de gel,
 * porte des blocs marqués de la même façon : sansBlocs365 sert aussi pour lui.
 * Lot C-6 (03/12/2026) : quatre fichiers de plus, retouchés par blocs de la même façon (hors des listes de gel, mais
 * contrôlés à l'octet comme les autres) : api/controllers/matchResults.controller.js (reprise 1 du lot C-5, puis C-6),
 * data/enregistreurs/etat.js, data/recette/classerLesEvenements.js et data/recette/journalDeLaRecette.js.
 * Lot E2b-2 (22/12/2026) : deux blocs de plus dans data/db/matchStatsDb.js (le schéma des joueurs 365Scores dans DDL ; l'écrivain, le retrait et les extraits à la fin). La liste ne change pas.
 */

/**
 * Les fichiers que la séance 1 retouche par blocs d'ajout pur (chemins depuis server/src/, « / ») : 4 gelés, puis 4 du lot
 * C-6, puis (9) client365.js, gelé, pour les trois blocs de `classementVue` de l'étape D (lot D-2a, 14/12/2026, additif B19).
 */
export const FICHIERS_AJOUTS_365 = Object.freeze([
  'data/providers/fotMobProvider.js',
  'jobs/matchStatsAutoRefresh.js',
  'data/db/matchStatsDb.js',
  'data/sourceHealth.js',
  'api/controllers/matchResults.controller.js',
  'data/enregistreurs/etat.js',
  'data/recette/classerLesEvenements.js',
  'data/recette/journalDeLaRecette.js',
  'data/sources365/client365.js' // 9 : lot D-2a (classementVue, conception D v2 § 2.6)
]);

export const MARQUE_DEBUT_365 = '// [365, séance 1 : ajout pur, début]';
export const MARQUE_FIN_365 = '// [365, séance 1 : ajout pur, fin]';

/** Le chemin depuis server/src/ (« / ») ; accepte aussi « server/src/… » (le chemin de sha1-depart-365.txt). */
export function cheminDepuisSrc(f) {
  const c = String(f).split('\\').join('/');
  return c.startsWith('server/src/') ? c.slice('server/src/'.length) : c;
}

/**
 * Les blocs « [365, séance 1 : ajout pur] » retirés, lignes des marques comprises : { texte, blocs }. Marques mal formées :
 * { texte: <le texte reçu, tel quel>, blocs: 0, faute: '…' }.
 */
export function blocsRetires365(texte) {
  const garde = [];
  let dans = false;
  let blocs = 0;
  const lignes = String(texte).split('\n');
  for (const [i, l] of lignes.entries()) {
    const nue = l.trim();
    if (nue === MARQUE_DEBUT_365) {
      if (dans) return { texte, blocs: 0, faute: `ligne ${i + 1} : début dans un bloc déjà ouvert` };
      dans = true;
      continue;
    }
    if (nue === MARQUE_FIN_365) {
      if (!dans) return { texte, blocs: 0, faute: `ligne ${i + 1} : fin sans début` };
      dans = false;
      blocs++;
      continue;
    }
    if (!dans) garde.push(l);
  }
  if (dans) return { texte, blocs: 0, faute: 'bloc jamais fermé' };
  return { texte: garde.join('\n'), blocs };
}

/** Le texte sans les blocs de la séance 1 (le texte tel quel si les marques sont mal formées). */
export const sansBlocs365 = (texte) => blocsRetires365(texte).texte;

/** Un fichier gelé (chemin depuis server/src/, ou « server/src/… ») SANS les ajouts de la séance 1 ; les autres : tels quels. */
export function sansLesAjoutsDe365(f, texte) {
  return FICHIERS_AJOUTS_365.includes(cheminDepuisSrc(f)) ? sansBlocs365(texte) : texte;
}

/** Les octets d'un fichier gelé sans les ajouts de la séance 1 (les autres fichiers : tels quels). */
export const octetsSansLesAjoutsDe365 = (f, octets) =>
  FICHIERS_AJOUTS_365.includes(cheminDepuisSrc(f)) ? Buffer.from(sansLesAjoutsDe365(f, Buffer.isBuffer(octets) ? octets.toString('utf8') : String(octets)), 'utf8') : octets;

/** Le contenu de sha1-depart-365.txt : Map chemin (depuis le dossier du code) → sha1. Lève sur une ligne mal formée. */
export function lireSha1Depart365(texte) {
  const m = new Map();
  for (const [i, l] of String(texte).split(/\r?\n/).entries()) {
    if (!l.trim()) continue;
    const r = /^([0-9a-f]{40}) +(\S+)$/.exec(l.trim());
    if (!r) throw new Error(`sha1-depart-365.txt, ligne ${i + 1} : « sha1 chemin » attendu`);
    if (m.has(r[2])) throw new Error(`sha1-depart-365.txt, ligne ${i + 1} : ${r[2]} en double`);
    m.set(r[2], r[1]);
  }
  return m;
}
