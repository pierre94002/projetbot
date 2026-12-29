// Lot V4 de la vitesse (29/12/2026) : les seuls résultats dont l'historique des pronostics a besoin.
// L'historique (PredictionsHistoryView) et la page d'un pronostic (PredictionMatchDetailView) ne lisent un résultat que
// par l'identifiant du match d'un pronostic ; ils téléchargeaient pourtant les ~38 000 résultats (12,5 Mo) à chaque
// ouverture. Ces deux routes renvoient les MÊMES objets que GET /match-results, dans le même ordre (le plus récent
// d'abord), filtrés : ceux dont l'identifiant est celui d'un pronostic du journal complet (avant le masque des buts :
// jamais moins que ce que l'écran montre), ou celui du match demandé. Les identifiants sont comparés en texte, comme les
// clés d'un objet JavaScript (l'historique range les scores dans un objet) : jamais moins que ce que l'écran retrouvait.
// matchResults.controller.js n'est pas touché (contrôlé à l'octet par les essais du lot C-5).
import { listMatchResults } from '../../data/repositories/matchResultsRepository.js';
import { listPredictions } from '../../data/repositories/predictionsRepository.js';

const enTexte = (id) => String(id);

/** Les résultats (même ordre, mêmes objets) dont l'identifiant est celui d'un des pronostics. */
export function resultatsDesPronostics(results, predictions) {
  const ids = new Set(predictions.map((e) => enTexte(e?.matchId)));
  return results.filter((r) => ids.has(enTexte(r?.matchId)));
}

/** Les résultats (même ordre, mêmes objets) d'un match. */
export function resultatsDuMatch(results, matchId) {
  const id = enTexte(matchId);
  return results.filter((r) => enTexte(r?.matchId) === id);
}

export function getResultatsDesPronostics(req, res) {
  res.json({ results: resultatsDesPronostics(listMatchResults(), listPredictions()) });
}

export function getResultatsDuMatch(req, res) {
  res.json({ results: resultatsDuMatch(listMatchResults(), req.params.matchId) });
}
