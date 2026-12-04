/**
 * Préchargé (node --import) par executer() d'isolement.mjs, APRÈS garde.mjs, pour les seuls scripts de
 * SCRIPTS_QUI_SIMULENT_FOTMOB (fotmobOuvertPourEssai.mjs). Ce n'est PAS un fichier de test.
 *
 * Lot C-0b (03/12/2026), décision 75 : FotMob est fermé dans le code (interrupteur.js) ; un essai qui simule FotMob
 * l'ouvre pour lui seul. Ici : __essais.forcer('fotmob') dans l'interrupteur de la COPIE (chemin donné par executer
 * dans CM_ESSAI_INTERRUPTEUR), avant que le script ne charge fotMobProvider.js ; remettre() à la sortie du processus.
 * Refus (code 3, comme garde.mjs) d'un interrupteur hors de la copie de travail ou sans __essais : un essai n'ouvre
 * jamais FotMob ailleurs que dans sa copie. Aucun réseau, aucun fichier écrit, aucune base.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const refus = (raison) => {
  process.stderr.write(`[tests] REFUS (FotMob ouvert pour un essai) : ${raison}\n`);
  process.exit(3);
};
const cle = (p) => path.resolve(p).toLowerCase();

const interrupteur = process.env.CM_ESSAI_INTERRUPTEUR;
const dossierCopie = process.env.CM_TEST_DOSSIER;
if (!interrupteur || !dossierCopie) refus('CM_ESSAI_INTERRUPTEUR et CM_TEST_DOSSIER sont obligatoires.');
if (!cle(interrupteur).startsWith(cle(dossierCopie) + path.sep)) refus(`${interrupteur} n'est pas dans la copie de travail ${dossierCopie}.`);

const { __essais, fotmobOuvert } = await import(pathToFileURL(interrupteur).href);
if (typeof __essais?.forcer !== 'function' || typeof __essais?.remettre !== 'function' || typeof fotmobOuvert !== 'function') {
  refus(`${interrupteur} n'a pas __essais.forcer, __essais.remettre et fotmobOuvert.`);
}
__essais.forcer('fotmob');
if (!fotmobOuvert()) refus('FotMob est resté fermé après __essais.forcer(\'fotmob\').');
process.on('exit', () => __essais.remettre());
