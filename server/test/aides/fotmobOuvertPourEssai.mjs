/**
 * Lot C-0b du branchement 365Scores (03/12/2026) — UN ESSAI QUI SIMULE FOTMOB OUVRE FOTMOB, pour lui seul. Ce n'est
 * PAS un fichier de test.
 *
 * Décision 75 de Pierre (02/12/2026) : FotMob est fermé aux programmes depuis le 01/12 ; au lot C-0,
 * src/data/sources365/interrupteur.js le ferme dans le code (fetchJson lève FotmobFerme avant toute requête,
 * lireCommentaire rend null). Les chemins FotMob restent dans le code, pour un retour arrière : les anciens essais qui
 * les éprouvent en SIMULANT FotMob (fotmobSimule.mjs, installerFauxFetch, un faux fetch ou un fetchImpl aux adresses
 * FotMob) doivent donc ouvrir FotMob, par __essais.forcer('fotmob'), dans le processus qui charge fotMobProvider.js :
 * le script enfant de test/aides/, lancé par executer() (isolement.mjs).
 *
 * Pourquoi ici, et pas dans fotmobSimule.mjs : le sha1 de fotmobSimule.mjs est figé par T-M2 de directBoucle.test.mjs
 * (avec ceux de enregistreurs.test.mjs et de script-enregistreurs-direct.mjs) ; le changer ferait rougir T-M2. Le point
 * d'entrée commun de tous ces scripts est executer() : pour un script de cette liste (et, s'il y en a, pour ses phases
 * seulement), il précharge precharge-fotmob-ouvert.mjs APRÈS garde.mjs, qui force FotMob ouvert dans l'interrupteur
 * de la COPIE (celui que charge le fotMobProvider.js de la copie), puis le remet à la sortie du processus. Tout autre
 * script tourne comme avant, interrupteur fermé (T6a de interrupteur.test.mjs compris).
 *
 * Classe : A = l'essai éprouve un chemin FotMob ; B = FotMob n'est pas son sujet, mais il passe par lui (ce que
 * l'appli fait réellement, FotMob fermé, est dit dans le compte rendu lot-C0b.md).
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));

/** Le préchargement (node --import) qui ouvre FotMob dans la copie. */
export const PRECHARGE_FOTMOB_OUVERT = pathToFileURL(path.join(ICI, 'precharge-fotmob-ouvert.mjs')).href;

/** La variable qui donne au préchargement l'interrupteur de la copie (jamais celui du dépôt). */
export const VARIABLE_INTERRUPTEUR = 'CM_ESSAI_INTERRUPTEUR';

/** Les scripts qui simulent FotMob (nom de fichier → classe, phases ouvertes ou null pour toutes, essais rouges sans). */
export const SCRIPTS_QUI_SIMULENT_FOTMOB = Object.freeze({
  'script-sante-commentaire.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'santeCommentaire, controleQuotidienEcran' }),
  'script-controle-quotidien.mjs': Object.freeze({ classe: 'A', phases: Object.freeze(['fotmob']), essais: 'controleQuotidien' }),
  'script-budget-journal.mjs': Object.freeze({ classe: 'B', phases: null, essais: 'budgetClaude' }),
  'script-budget-journee.mjs': Object.freeze({ classe: 'B', phases: null, essais: 'budgetClaude' }),
  'script-budget-reprise.mjs': Object.freeze({ classe: 'B', phases: null, essais: 'budgetClaude' }),
  'script-budget-favoris.mjs': Object.freeze({ classe: 'B', phases: null, essais: 'budgetClaude' }),
  'script-compo-coup-d-envoi.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'compoCoupDEnvoi' }),
  'script-deroule.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'deroulePourIA' }),
  'script-direct-boucle.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'directBoucle' }),
  'script-enregistreurs-direct.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'enregistreurs, directBoucle' }),
  'script-enregistreurs-liste.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'enregistreurs' }),
  'script-enregistreurs-absents.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'enregistreurs' }),
  'script-enregistreurs-verrou.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'enregistreurs' }),
  'script-fiche-absents.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'ficheCompacte' }),
  'script-fiche-compacte.mjs': Object.freeze({ classe: 'B', phases: null, essais: 'ficheCompacte' }),
  'script-fiche-reglage.mjs': Object.freeze({ classe: 'B', phases: null, essais: 'ficheCompacte' }),
  'script-intitules-fotmob.mjs': Object.freeze({ classe: 'A', phases: null, essais: 'intitulesFotmob' }),
  'script-releve-cible-ia.mjs': Object.freeze({ classe: 'B', phases: null, essais: 'releveCible' })
});

/** Vrai si ce script (chemin quelconque), lancé avec ces arguments (la phase est le premier), simule FotMob. */
export function ouvreFotmob(script, args = []) {
  const nom = path.basename(String(script ?? ''));
  if (!Object.hasOwn(SCRIPTS_QUI_SIMULENT_FOTMOB, nom)) return false;
  const { phases } = SCRIPTS_QUI_SIMULENT_FOTMOB[nom];
  return phases === null || phases.includes(String(args?.[0] ?? ''));
}

/** L'interrupteur de la copie : celui que charge son fotMobProvider.js (même chemin, donc même module). */
export function interrupteurDeLaCopie(serveurDeLaCopie) {
  return path.join(serveurDeLaCopie, 'src', 'data', 'sources365', 'interrupteur.js');
}
