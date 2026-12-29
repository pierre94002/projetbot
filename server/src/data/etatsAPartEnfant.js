/**
 * etatsAPartEnfant.js — un état du magasin calculé dans un PROCESSUS À PART (lot V1 de la vitesse, 29/12/2026). Lancé par
 * etatsAPart.calculerDansUnEnfant (fork) ; ce n'est pas un script à lancer à la main.
 *
 * Reçoit { nom, chemin, options } par le canal du processus parent, ouvre la base EN LECTURE SEULE (jamais un second
 * écrivain : la base n'est écrite que par le serveur), lit tout dans UNE transaction de lecture — un seul instantané,
 * comme quand le serveur faisait ces lectures d'une traite —, envoie { etat, valeur, provisoire } ou { etat, erreur }, et
 * s'arrête. `etat` (le nom du calcul) : le parent ne prend que la réponse de CE calcul.
 */

import { DatabaseSync } from 'node:sqlite';
import { CALCULS } from './etatsAPart.js';

process.once('message', ({ nom, chemin, options } = {}) => {
  let database = null;
  let reponse;
  try {
    const calcul = CALCULS[nom];
    if (!calcul) throw new Error(`état inconnu : « ${nom} »`);
    database = new DatabaseSync(chemin, { readOnly: true });
    database.exec('PRAGMA busy_timeout = 15000;');
    database.exec('BEGIN');
    try {
      const note = { provisoire: false };
      const valeur = calcul(database, options ?? {}, note);
      reponse = { etat: nom, valeur, provisoire: note.provisoire === true };
    } finally {
      try {
        database.exec('ROLLBACK');
      } catch {
        // rien à défaire
      }
    }
  } catch (error) {
    reponse = { etat: nom, erreur: error?.message || String(error) || 'erreur sans message' };
  } finally {
    try {
      database?.close();
    } catch {
      // déjà fermée
    }
  }
  process.send(reponse, () => process.exit(0));
});
