/**
 * Lot L3-57 des libellés (01/01/2027 ; lot L3-7 du rapport de préparation L3) : la vraie source dans six textes du
 * serveur, dite à l'AFFICHAGE. FotMob est fermé aux programmes depuis le 01/12 : le magasin local garde ses matchs
 * jusqu'au 01/12, puis ceux de 365Scores. Ces textes disent encore « FotMob » seul ; le serveur ne change pas (ses
 * fichiers sont gelés ou épinglés, le moteur n'est pas touché) : l'écran les dit justes, ici et nulle part ailleurs.
 *
 *   cartons       : trois mentions fixes de la carte « Cartons attendus » (server/src/data/cartons/reglagesCartons.js,
 *                   MOTS.deroule, MOTS.exclus et MOTS.horsTerrain), dans utils/cartonsABlanc.js (les mentions, et leur
 *                   repli MOTS_PAR_DEFAUT, qui reste tel quel) ;
 *   joueurs       : la mention des tirs de la carte des joueurs (server/src/data/joueurs/reglagesJoueurs.js, MOTS.tirs),
 *                   dans utils/joueursABlanc.js (mentionsFixes) ;
 *   fin de saison : la source de la provenance du tableau « Fin de saison »
 *                   (server/src/data/simulation/simulationRead.js), dans utils/simulation.js (finDeSaisonDite) ;
 *   repères       : la raison d'une case vide, saison par saison (server/src/data/db/leagueBenchmarks.js,
 *                   raisonNonReleve), dans components/team-stats/LeagueBenchmarksPanel.vue (la réponse lue).
 *
 * Gardés tels quels (vrais) : « FotMob ne le distingue pas avant octobre 2026 » (l'avertissement des joueurs : un
 * remplaçant sur le banc reste un joueur de la feuille 365Scores), « pas de carte des tirs FotMob pour ces matchs » (la
 * carte des tirs ne venait que de FotMob), « identifiant FotMob ».
 *
 * Règles PURES : aucun import, aucune lecture. La réponse du serveur n'est jamais changée (des copies seulement). Seul
 * un texte EXACTEMENT celui d'aujourd'hui est récrit : un texte inconnu, vide ou absent est montré tel quel, et une
 * seconde récriture ne change rien. Les phrases d'origine sont relues dans le serveur par
 * server/test/libellesCartes.test.mjs (garde contre la dérive). L'apostrophe courbe est écrite par son code (les outils
 * d'écriture la changeaient).
 */

const car = (n) => String.fromCharCode(n);
const APOSTROPHE = car(0x2019);

const objet = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

// ------------------------------------------------------------ les cartons et les joueurs : des mentions fixes

/**
 * Les mentions des cartons, par clé : [texte d'aujourd'hui, texte dit].
 *   deroule     : les jaunes publiés à 0 par FotMob, c'était jusqu'au 01/12 ; depuis, l'appli n'écrit plus au magasin
 *                 local le total des jaunes d'une équipe (365Scores le publie, statistiques365.js ne l'écrit jamais) :
 *                 les cartons sont comptés sur le déroulé, un par un.
 *   exclus      : le déroulé complet manque au magasin local, quelle que soit sa source ; un match lu chez 365Scores
 *                 sans aucun carton est écarté aussi (sans le total des jaunes, son zéro n'est pas confirmé).
 *   horsTerrain : le déroulé écrit depuis 365Scores ne garde que les cartons des joueurs de la feuille (un entraîneur
 *                 n'en est pas un membre : joueurs365.js) ; les remplaçants du banc en sont.
 */
export const MOTS_DES_CARTONS = Object.freeze({
  deroule: Object.freeze([
    'Comptés sur le déroulé du match : depuis octobre 2026, FotMob publie des cartons jaunes à 0 dans treize championnats, alors que le déroulé les donne.',
    `Comptés sur le déroulé du match : d${APOSTROPHE}octobre au 01/12/2026, FotMob publiait des cartons jaunes à 0 dans treize championnats alors que le déroulé les donnait ; depuis, l${APOSTROPHE}appli n${APOSTROPHE}écrit plus le total des jaunes d${APOSTROPHE}une équipe au magasin local.`
  ]),
  exclus: Object.freeze([
    'Les matchs prolongés et ceux dont FotMob ne publie pas le déroulé complet ne comptent pas.',
    `Les matchs prolongés et ceux dont le déroulé complet manque au magasin local (FotMob jusqu${APOSTROPHE}au 01/12, puis 365Scores) ne comptent pas ; un match lu chez 365Scores sans aucun carton non plus (le total des jaunes, qui confirmait le zéro, n${APOSTROPHE}est plus écrit).`
  ]),
  horsTerrain: Object.freeze([
    `Les cartons du banc et des entraîneurs comptent comme les autres : FotMob ne les distingue pas sur les matchs d${APOSTROPHE}avant octobre 2026.`,
    `Les cartons du banc comptent comme les autres ; ceux des entraîneurs aussi pour les matchs lus chez FotMob (jusqu${APOSTROPHE}au 01/12/2026), mais pas pour ceux lus chez 365Scores : son déroulé ne garde que les cartons des joueurs.`
  ])
});

/**
 * La mention des tirs d'un joueur : le relevé FotMob ne sera plus corrigé, et l'appli n'écrit aucun tir de joueur lu chez
 * 365Scores (joueurs365.js : FAUX_ZEROS_JOUEURS_365, colonnes jamais écrites).
 */
export const MOTS_DES_JOUEURS = Object.freeze({
  tirs: Object.freeze([
    `Tirs (plus de X) : pas calculé. Le magasin ne garde pas les tirs contrés d${APOSTROPHE}un joueur ; ce sera possible après une correction du relevé FotMob.`,
    `Tirs (plus de X) : pas calculé. Le magasin local n${APOSTROPHE}a pas les tirs contrés d${APOSTROPHE}un joueur (FotMob, jusqu${APOSTROPHE}au 01/12), et plus aucun tir de joueur depuis (l${APOSTROPHE}appli n${APOSTROPHE}écrit pas ceux de 365Scores).`
  ])
});

/** Un objet de mentions ({ clé: texte }), en copie : chaque clé de la règle dont le texte est exactement celui d'aujourd'hui est dite. */
function motsDits(regles, mots) {
  if (!objet(mots)) return mots;
  const copie = { ...mots };
  for (const [cle, [avant, apres]] of Object.entries(regles)) if (copie[cle] === avant) copie[cle] = apres;
  return copie;
}

/** Les mentions de la carte des cartons (toutes ses clés : seules « deroule », « exclus » et « horsTerrain » peuvent changer). */
export const motsDesCartonsDits = (mots) => motsDits(MOTS_DES_CARTONS, mots);

/** Les mentions de la carte des joueurs (toutes ses clés : seule « tirs » peut changer). */
export const motsDesJoueursDits = (mots) => motsDits(MOTS_DES_JOUEURS, mots);

// ------------------------------------------------------------ la fin de saison

/** La source de la fin de saison : le classement lu au magasin vient de 365Scores depuis le 14/12 (le mot de l'encadré « Enjeu »). */
export const SOURCE_DE_LA_FIN_DE_SAISON = Object.freeze(['Simulation CôteMaster, classement FotMob', 'Simulation CôteMaster, classement 365Scores depuis le 14/12 (FotMob avant)']);

export function sourceDeLaFinDeSaisonDite(source) {
  return source === SOURCE_DE_LA_FIN_DE_SAISON[0] ? SOURCE_DE_LA_FIN_DE_SAISON[1] : source;
}

// ------------------------------------------------------------ les repères du championnat

/** La raison d'une case vide d'une saison du magasin : ses feuilles viennent de FotMob jusqu'au 01/12, puis de 365Scores. */
export const CASE_NON_RELEVEE = Object.freeze(['aucune feuille FotMob avec ce relevé', 'aucune feuille du magasin local avec ce relevé']);

const caseDite = (c) => (objet(c) && c.nonReleve === CASE_NON_RELEVEE[0] ? { ...c, nonReleve: CASE_NON_RELEVEE[1] } : c);

function saisonDite(s) {
  if (!objet(s) || !objet(s.reperes)) return s;
  return { ...s, reperes: Object.fromEntries(Object.entries(s.reperes).map(([cle, c]) => [cle, caseDite(c)])) };
}

/**
 * La réponse de GET /api/match-stats/benchmarks, dite juste : la raison d'une case vide (`nonReleve`) de chaque saison
 * (saisons[].reperes, là seulement où le serveur la met). Tout le reste est repris tel quel ; une réponse vide (null)
 * ou sans saisons est rendue telle quelle.
 */
export function reperesDits(reponse) {
  if (!objet(reponse) || !Array.isArray(reponse.saisons)) return reponse;
  return { ...reponse, saisons: reponse.saisons.map(saisonDite) };
}
