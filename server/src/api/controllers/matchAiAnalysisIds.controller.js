import { listAll } from '../../data/repositories/matchAiAnalysisRepository.js';

/**
 * Lot V2a de la vitesse (29/12/2026) : les identifiants des matchs qui ont une analyse IA, pour le petit badge « IA » des listes
 * (page Matchs, historique des pronostics). Avant, ces listes demandaient GET /match-ai-analysis : TOUTES les analyses, passées
 * une à une au masque des buts puis envoyées en entier (le fichier fait 167 Mo), à chaque ouverture et à chaque changement de
 * données, pour ce seul oui/non par carte.
 *
 * Rien du contenu d'une analyse n'en sort (ni texte, ni marché, ni pronostic) : le masque des buts n'a rien à y retirer (il ne
 * retire jamais une analyse entière, seulement des marchés). Dans un fichier à lui : matchAiAnalysis.controller.js est épinglé
 * par les essais du masque des buts.
 */

/**
 * Les identifiants, une fois chacun, dans l'ordre du fichier, en texte (la clé que l'écran employait : un objet indexé par
 * matchId). Une analyse sans identifiant (absent, vide) ne donne aucun badge : avant, elle donnait la clé « undefined » ou
 * « », qu'aucune carte ne porte.
 */
export function idsDesAnalyses(entrees) {
  const vus = new Set();
  for (const entree of Array.isArray(entrees) ? entrees : []) {
    if (entree === null || typeof entree !== 'object') continue;
    const id = entree.matchId;
    const lisible = (typeof id === 'string' && id !== '') || (typeof id === 'number' && Number.isFinite(id));
    if (lisible) vus.add(String(id));
  }
  return [...vus];
}

export function getIdsDesAnalyses(req, res) {
  res.json({ matchIds: idsDesAnalyses(listAll()) });
}
