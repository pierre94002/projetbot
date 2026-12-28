/**
 * aides/ajoutsCloture.mjs — les deux lignes de la CLÔTURE du 29/12/2026 dans server/src/data/roadmap/historique.js :
 * la fin de l'étape 39 (datée du 18/11/2026, entre l'entrée 40 et l'entrée 46, à sa place dans l'ordre des dates) et la fin
 * de l'étape 27 (datée du 13/12/2026, la dernière). Ce fichier était gelé pendant l'essai de la 27 : il ne reçoit qu'un
 * ajout pur, nommé. Retirées ici, le fichier redevient celui d'avant la clôture, À L'OCTET (directFrontiere.test.mjs, T-X3,
 * avant le retrait de l'entrée 46). Les autres essais qui le comparent à un sha1 d'avant retirent déjà tout ce qui suit
 * leur entrée (35 : aides/ajouts35.mjs ; 40 : aides/ajouts40.mjs), les deux lignes comprises.
 * Chaque ligne n'est retirée que si son début est trouvé UNE seule fois et qu'elle finit là où on l'attend ; sinon le texte
 * est rendu tel quel, et l'essai qui compare le sha1 rougit.
 */
export const DEBUT_CLOTURE_39 = "  ligne({\n    etape: '39',\n    fin: '2026-11-18',\n";
export const DEBUT_CLOTURE_27 = "  ligne({\n    etape: '27',\n    fin: '2026-12-13',\n";

/** L'indice de `s` dans `t` s'il y est une seule fois, sinon -1. */
function uneSeuleFois(t, s) {
  const i = t.indexOf(s);
  return i >= 0 && t.indexOf(s, i + 1) < 0 ? i : -1;
}

/** La fin de l'étape 39, au milieu : l'entrée entière et sa fin « }), » retirées (l'entrée 46 reprend sa place). */
function sansLaCloture39(t) {
  const i = uneSeuleFois(t, DEBUT_CLOTURE_39);
  if (i < 0) return t;
  const j = t.indexOf('\n  }', i);
  if (j < 0 || !t.startsWith('\n  }),\n', j)) return t;
  return t.slice(0, i) + t.slice(j + '\n  }),\n'.length);
}

/** La fin de l'étape 27, la dernière : « }), » + l'entrée redevient « }) », juste avant « ]); ». */
function sansLaCloture27(t) {
  const i = uneSeuleFois(t, DEBUT_CLOTURE_27);
  if (i < 0 || !t.slice(0, i).endsWith('  }),\n')) return t;
  const j = t.indexOf('\n  }', i);
  if (j < 0 || !t.startsWith('\n  })\n]);', j)) return t;
  return `${t.slice(0, i - '  }),\n'.length)}  })${t.slice(j + '\n  })'.length)}`;
}

/** historique.js sans les deux lignes de la clôture du 29/12/2026 (les autres textes : tels quels). */
export function sansLesLignesDeCloture(texte) {
  return sansLaCloture39(sansLaCloture27(String(texte)));
}
