/**
 * Lot L3-13 des libellés (01/01/2027 ; lots L3-1 et L3-3 du rapport de préparation L3) : la vraie source dans les
 * textes de l'actualisation complète et de deux cartes de Réglages, dite à l'AFFICHAGE. FotMob est fermé aux
 * programmes depuis le 01/12 : les matchs du magasin local viennent de FotMob jusqu'au 01/12, puis de 365Scores.
 * Quelques textes du serveur disent encore « FotMob » seul ; le serveur ne change pas (ses fichiers sont scellés, le
 * moteur n'est pas touché) : l'écran les dit justes, ici et nulle part ailleurs.
 *
 *   L3-1 : les noms et les résumés des étapes (server/src/jobs/matchStatsAutoRefresh.js), lus par GET /api/refresh
 *          (services/refreshApi.js, overview) : le panneau de l'actualisation et la barre du haut.
 *   L3-3 : la ligne football-data.co.uk de la santé des sources (server/src/data/sourceHealth.js ;
 *          components/settings/SourceHealthPanel.vue) et trois fournisseurs des enregistreurs (server/src/data/
 *          enregistreurs/communs.js et etat.js ; components/settings/RecordersStatusPanel.vue). Jamais la clé
 *          « direct » : son fournisseur est déjà dit par le serveur.
 *
 * Règles PURES : aucun import, aucune lecture. La réponse du serveur n'est jamais changée (des copies seulement). Seuls
 * des mots fixes sont cherchés, jamais des chiffres : les nombres (écrits par toLocaleString('fr-FR'), milliers séparés
 * par une espace fine insécable) restent ceux du serveur. Un texte qui n'est pas exactement celui d'aujourd'hui (une
 * phrase coupée au milieu, un texte changé au serveur) est montré tel quel, et une seconde récriture ne change rien.
 * Les phrases d'origine sont relues dans le serveur par server/test/libellesActualisation.test.mjs (garde contre la
 * dérive). L'apostrophe courbe et le tiret long sont écrits par leur code (les outils d'écriture les changeaient).
 *
 * 2e tour (01/01/2027, après la relecture) : la ligne des absents reçoit une raison sous sa puce « actif » (la passe
 * tourne encore mais ne lit plus rien) ; le nom T4 dit les arbitres à part ; le morceau T3 dit qu'il n'y a plus aucun
 * relevé.
 */

const car = (n) => String.fromCharCode(n);
const APOSTROPHE = car(0x2019);
const TIRET = car(0x2014);

// ------------------------------------------------------------ L3-1 : l'actualisation complète

/**
 * Les morceaux fixes des résumés d'étape : [morceau d'aujourd'hui, morceau dit].
 *   T1, étape « historiqueFd » (l. 392) : l'historique football-data est rattaché au magasin local, pas à FotMob seul.
 *   T3, étape « contexteDuMatch » (l. 1535) : l'avant-match n'a plus de source depuis le 01/12, donc plus aucun relevé
 *       (les comptes qui suivent, gardés, perdus et jamais relevés, restent à zéro) ; les nombres restent ceux du serveur.
 */
export const MORCEAUX_DES_RESUMES = Object.freeze([
  Object.freeze(['des matchs depuis 2023 rattachés à FotMob avec le même score', 'des matchs depuis 2023 rattachés au magasin local avec le même score']),
  Object.freeze([' ; avant-match FotMob des ', ' ; avant-match (plus de source depuis le 01/12, donc plus aucun relevé) des '])
]);

/**
 * T2, étape « reperes » (l. 425) : « (N FotMob, M football-data) : » devient « (N magasin local, M football-data) : ».
 * N et M gardés tels quels (chiffres, et l'espace des milliers quelle qu'elle soit).
 */
const SAISONS_DES_REPERES = /\((\d+(?:\s\d{3})*) FotMob, (\d+(?:\s\d{3})*) football-data\) : /g;
const saisonsDites = (tout, n, m) => `(${n} magasin local, ${m} football-data) : `;

/**
 * T4 : le nom de l'étape « contexteDuMatch » (l. 2451), dans la liste des étapes et pour l'étape en cours. L'avant-match
 * n'a plus de source ; les arbitres sont encore relus dans le magasin, mais ce sont ceux de FotMob, jusqu'au 01/12
 * (365Scores n'en écrit aucun : sources365/rangee365.js).
 */
export const NOM_DU_CONTEXTE = Object.freeze([
  'Contexte du match (fiches des 14 prochains jours, avant-match FotMob, arbitres)',
  `Contexte du match (fiches des 14 prochains jours ; avant-match : plus de source depuis le 01/12 ; arbitres : FotMob, jusqu${APOSTROPHE}au 01/12)`
]);

/** Un résumé d'étape (ou un texte qui en recopie un morceau) dit juste ; tout autre texte, tel quel. */
export function resumeDit(texte) {
  if (typeof texte !== 'string' || !texte) return texte;
  let t = texte;
  for (const [avant, apres] of MORCEAUX_DES_RESUMES) t = t.split(avant).join(apres);
  return t.replace(SAISONS_DES_REPERES, saisonsDites);
}

/** Le nom d'une étape : seul celui du contexte du match, exactement celui d'aujourd'hui, est récrit. */
export function nomDEtapeDit(nom) {
  return nom === NOM_DU_CONTEXTE[0] ? NOM_DU_CONTEXTE[1] : nom;
}

const objet = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

function etapeDite(etape) {
  if (!objet(etape)) return etape;
  const copie = { ...etape };
  if ('label' in etape) copie.label = nomDEtapeDit(etape.label);
  if ('summary' in etape) copie.summary = resumeDit(etape.summary);
  return copie;
}

const passeDite = (passe) => (objet(passe) && Array.isArray(passe.steps) ? { ...passe, steps: passe.steps.map(etapeDite) } : passe);

/**
 * La réponse de GET /api/refresh, dite juste : steps[] (nom et résumé), lastPass.steps, history[].steps et
 * running.stepLabel. Tout le reste est repris tel quel (running.steps est un NOMBRE d'étapes : jamais touché) ; un
 * champ absent reste absent ; une réponse vide (null) est rendue telle quelle.
 */
export function actualisationDite(reponse) {
  if (!objet(reponse)) return reponse;
  const copie = { ...reponse };
  if (Array.isArray(reponse.steps)) copie.steps = reponse.steps.map(etapeDite);
  if (objet(reponse.lastPass)) copie.lastPass = passeDite(reponse.lastPass);
  if (Array.isArray(reponse.history)) copie.history = reponse.history.map(passeDite);
  if (objet(reponse.running) && typeof reponse.running.stepLabel === 'string') copie.running = { ...reponse.running, stepLabel: nomDEtapeDit(reponse.running.stepLabel) };
  return copie;
}

// ------------------------------------------------------------ L3-3 : la santé des sources

/** T1, ligne football-data (sourceHealth.js, l. 772) : les écarts de score de l'historique, comptés contre le magasin local. */
export const ECARTS_DE_L_HISTORIQUE = Object.freeze(['de score avec FotMob (contrôle quotidien)', 'de score avec le magasin local (contrôle quotidien)']);

const texteDeSanteDit = (t) => (typeof t === 'string' && t ? resumeDit(t.split(ECARTS_DE_L_HISTORIQUE[0]).join(ECARTS_DE_L_HISTORIQUE[1])) : t);

/**
 * Les lignes de la santé des sources : seule celle de football-data (clé « football-data ») est relue : ses détails,
 * sa raison et son résumé. La raison recopie le résumé d'une étape en échec coupé à 160 caractères (sourceHealth.js,
 * l. 755) : une phrase coupée au milieu n'est plus celle d'aujourd'hui et reste telle quelle.
 */
export function sourcesDites(lignes) {
  if (!Array.isArray(lignes)) return lignes;
  return lignes.map((ligne) => {
    if (!objet(ligne) || ligne.cle !== 'football-data') return ligne;
    const copie = { ...ligne };
    if (Array.isArray(ligne.details)) copie.details = ligne.details.map(texteDeSanteDit);
    if ('raison' in ligne) copie.raison = texteDeSanteDit(ligne.raison);
    if ('resume' in ligne) copie.resume = texteDeSanteDit(ligne.resume);
    return copie;
  });
}

// ------------------------------------------------------------ L3-3 : les enregistreurs

/**
 * Trois fournisseurs, par clé : [texte d'aujourd'hui, texte dit]. « absents » et « gel » : communs.js (l. 26 et 47) ;
 * « deroule » : etat.js (l. 117), parmi les relevés déjà gardés. Aucune autre clé, jamais « direct ».
 */
export const FOURNISSEURS = Object.freeze({
  absents: Object.freeze([`FotMob ${TIRET} page de chaque match (la même lecture que les compositions)`, `FotMob ${TIRET} page de chaque match, jusqu${APOSTROPHE}au 01/12 ; plus de source depuis le 01/12`]),
  gel: Object.freeze([`Moteur CôteMaster ${TIRET} magasin FotMob et cotes du moment, sans repli payant`, `Moteur CôteMaster ${TIRET} magasin local et cotes du moment, sans repli payant`]),
  deroule: Object.freeze([`FotMob ${TIRET} feuilles de match (actualisation complète)`, `FotMob jusqu${APOSTROPHE}au 01/12, puis 365Scores ${TIRET} feuilles de match (actualisation complète)`])
});
const FOURNISSEURS_PAR_CLE = new Map(Object.entries(FOURNISSEURS));

/**
 * La raison de la ligne des absents (2e tour). Depuis le 01/12, la passe tourne encore, mais sa première lecture (la
 * liste du jour FotMob) est refusée avant tout envoi (providers/fotMobProvider.js) ; absents.js range l'erreur et
 * continue, sans échec compté : le serveur garde l'état « actif » et aucune raison (enregistreurs/etat.js). L'état ne
 * change pas (il fait la couleur, l'icône et le compte « Relevés actifs ») : seule cette raison est posée dans la copie,
 * et la carte l'affiche sous la puce.
 */
export const RAISON_DES_ABSENTS = 'La passe tourne encore, mais ne lit plus rien : FotMob est fermé aux programmes depuis le 01/12';

/** Pas de raison : null, absente ou vide. */
const sansRaison = (ligne) => ligne.raison === undefined || ligne.raison === null || ligne.raison === '';

/**
 * Les lignes des enregistreurs (ou des relevés déjà gardés) : le fournisseur des trois clés, s'il est exactement celui
 * d'aujourd'hui ; et, pour la seule ligne des absents « actif » sans raison, la raison ci-dessus. Une raison du serveur
 * n'est jamais remplacée ; les autres clés ne reçoivent jamais de raison ; « direct » est rendue telle quelle.
 */
export function fournisseursDits(lignes) {
  if (!Array.isArray(lignes)) return lignes;
  return lignes.map((ligne) => {
    const regle = objet(ligne) ? FOURNISSEURS_PAR_CLE.get(ligne.cle) : null;
    if (!regle || ligne.fournisseur !== regle[0]) return ligne;
    const copie = { ...ligne, fournisseur: regle[1] };
    if (ligne.cle === 'absents' && ligne.etat === 'actif' && sansRaison(ligne)) copie.raison = RAISON_DES_ABSENTS;
    return copie;
  });
}
