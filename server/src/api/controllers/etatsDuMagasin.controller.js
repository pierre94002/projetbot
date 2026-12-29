import { lireEtat } from '../../data/etatsAPart.js';
import { readRefreshStatus } from '../../data/repositories/refreshStatusRepository.js';
import { isRefreshRunning } from '../../data/providers/refreshLock.js';

/**
 * Lot V1 de la vitesse (29/12/2026) : les deux routes d'état du magasin, /match-stats/status et /match-stats/coverage,
 * calculées dans un processus à part et gardées tant que la base ne change pas (data/etatsAPart.js). Mêmes réponses
 * qu'avant, plus l'en-tête X-Calcule-Le (l'heure du résultat).
 *
 * Dans un fichier à elles parce que matchStats.controller.js est gelé à l'octet (les essais de frontière) : ses
 * getMatchStatsInfo et getMatchStatsCoverage y restent tels quels, la route ne les appelle plus.
 */

/** L'état du magasin (storeStatus) : les compétitions, les comptes, le badge des statistiques incomplètes. */
export async function getEtatDuMagasin(req, res) {
  const { valeur, calculeLe } = await lireEtat('magasin');
  res.set('X-Calcule-Le', calculeLe);
  res.json(valeur);
}

/**
 * Couverture des statistiques, championnat par championnat. « Dernier passage » : la dernière passe de l'actualisation
 * complète (refresh-status.json), lue à chaque demande comme avant.
 */
export async function getCouvertureDuMagasin(req, res) {
  const { valeur, calculeLe } = await lireEtat('couverture');
  const etat = readRefreshStatus();
  res.set('X-Calcule-Le', calculeLe);
  res.json({ ...valeur, refresh: { running: isRefreshRunning(), last: etat.history?.[0] ?? null } });
}
