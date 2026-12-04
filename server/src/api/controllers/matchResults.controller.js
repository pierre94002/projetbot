import { listMatchResults, recordMatchResult } from '../../data/repositories/matchResultsRepository.js';
import { ApiError } from '../middlewares/errorHandler.js';
import { isResultsMergeRunning } from '../../data/providers/fotMobCalendar.js';
// [365, séance 1 : ajout pur, début]
// Lot C-5, reprise 1 (03/12/2026) : la fusion 365Scores de match-results.json (etapes365.js) a son propre drapeau.
import { fusion365EnCours } from '../../data/sources365/etapes365.js';
// [365, séance 1 : ajout pur, fin]

export function getMatchResults(req, res) {
  res.json({ results: listMatchResults() });
}

export async function postMatchResult(req, res) {
  const { matchId, homeName, awayName, league, homeGoals, awayGoals } = req.body ?? {};
  if (!matchId || !homeName || !awayName) throw new ApiError(400, '"matchId", "homeName" et "awayName" sont requis.');

  const numHomeGoals = Number(homeGoals);
  const numAwayGoals = Number(awayGoals);
  if (!Number.isFinite(numHomeGoals) || numHomeGoals < 0 || !Number.isFinite(numAwayGoals) || numAwayGoals < 0) {
    throw new ApiError(400, 'Le score doit être composé de deux nombres positifs ou nuls.');
  }

  // La fusion automatique des résultats remplace le fichier d'un bloc : un
  // score écrit pendant qu'elle tourne serait perdu. On attend sa fin (quelques
  // secondes) ; la vérification et l'écriture qui suivent sont synchrones,
  // aucune fusion ne peut démarrer entre les deux.
  const limite = Date.now() + 20_000;
  while (isResultsMergeRunning() && Date.now() < limite) await new Promise((r) => setTimeout(r, 250));
  if (isResultsMergeRunning()) throw new ApiError(409, "La fusion automatique des résultats est en cours : réessayez dans un instant.");
  // [365, séance 1 : ajout pur, début]
  // Lot C-5, reprise 1 : la même attente et le même refus pour une fusion 365Scores. FotMob et 365Scores ne fusionnent
  // jamais dans la même passe (l'interrupteur) : un contrôle final de chacune suffit.
  // Lot C-6 (03/12/2026) : le refus final teste AUSSI la fusion FotMob, qui a pu démarrer pendant l'attente de la fusion 365.
  while (fusion365EnCours() && Date.now() < limite) await new Promise((r) => setTimeout(r, 250));
  if (fusion365EnCours() || isResultsMergeRunning()) throw new ApiError(409, "La fusion automatique des résultats est en cours : réessayez dans un instant.");
  // [365, séance 1 : ajout pur, fin]

  const entry = recordMatchResult({ matchId, homeName, awayName, league, homeGoals: numHomeGoals, awayGoals: numAwayGoals });
  res.status(201).json(entry);
}
