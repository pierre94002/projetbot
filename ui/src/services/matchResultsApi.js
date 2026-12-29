import { httpClient } from './httpClient.js';

export const matchResultsApi = {
  list: () => httpClient.get('/match-results'),
  // Lot V4 de la vitesse (29/12/2026) : les seuls résultats des pronostics du journal (l'historique), et ceux d'un match
  // (la page d'un pronostic) ; plus les ~38 000 résultats (12,5 Mo) à chaque ouverture.
  desPronostics: () => httpClient.get('/match-results/des-pronostics'),
  duMatch: (matchId) => httpClient.get(`/match-results/match/${encodeURIComponent(matchId)}`),
  record: (result) => httpClient.post('/match-results', result)
};
