import { httpClient } from './httpClient.js';
import { actualisationDite } from '@/utils/provenanceActualisation.js';

// Actualisation complète de l'appli (server/src/jobs/matchStatsAutoRefresh.js) :
// état, dernières passes, lancement manuel, correction des statuts anciens
// qui contredisent un score final sûr. Lot L3-13 (01/01/2027) : les noms et les
// résumés des étapes disent la vraie source, à l'affichage seulement
// (utils/provenanceActualisation.js) ; une erreur du serveur passe telle quelle.
export const refreshApi = {
  overview: () => httpClient.get('/refresh').then(actualisationDite),
  run: () => httpClient.post('/refresh', {}),
  resettle: (keys) => httpClient.post('/refresh/resettle', { keys })
};
