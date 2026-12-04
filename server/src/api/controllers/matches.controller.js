import { listAdaptedMatches, findAdaptedMatch, DATA_SOURCE_KEYS } from '../../data/matchSources.js';
import { createResultLookup } from '../../data/repositories/matchResultsRepository.js';
import { ApiError } from '../middlewares/errorHandler.js';
import { capitalDuMomentLu, baseDeCalcul, vueDuCapital } from '../../data/mise/capitalDePierre.js';
import { sansBase } from '../../data/mise/miseRead.js';
// [365, séance 1 : ajout pur, début]
// Lot C-7, reprise 1 (03/12/2026, annexe E.4) : le badge « en attente de contrôle » de la page Matchs, par le même lien
// que Mes paris (les deux clubs par leurs identifiants, jamais par le nom seul).
import { lecteursDuControle365, marquesDuControle365 } from '../../data/sources365/controleDesReglements.js';
import { creerLiensParis365 } from '../../data/sources365/liensParis365.js';
import { CHEMINS_365 } from '../../data/sources365/etapes365.js';
import { openDb, DEBUT_365 } from '../../data/db/matchStatsDb.js';
import { clubDuMagasin } from '../../data/db/oddsProfileRead.js';
import { readJsonFile } from '../../utils/atomicJson.js';
// [365, séance 1 : ajout pur, fin]

/**
 * Marque les matchs dont le score est déjà connu. L'appariement ne peut pas se
 * faire côté navigateur : un résultat importé par recherche web ne partage pas
 * le matchId de The Odds API, et les rapprocher demande le registre de noms
 * d'équipe (src/utils/teamNameMatch.js), qui vit ici. Le front se contente
 * donc de lire `settled`.
 */
function withSettledFlag(matches) {
  // Un fichier de résultats illisible ne doit pas faire tomber la liste des
  // matchs : elle s'affiche alors sans marquer les matchs terminés.
  let findResult;
  try {
    findResult = createResultLookup();
  } catch (error) {
    console.warn(`[matchs] résultats illisibles, matchs non marqués : ${error.message}`);
    findResult = () => null;
  }
  return matches.map((match) => {
    // Même compétition : un match de coupe n'est pas « joué » parce que les
    // deux clubs se sont croisés en championnat la veille.
    const result = findResult(match.matchId, (match.commenceTime ?? '').slice(0, 10), match.home, match.away, { league: match.league ?? null });
    return {
      ...match,
      settled: Boolean(result),
      result: result ? { homeGoals: result.homeGoals, awayGoals: result.awayGoals } : null
    };
  });
}

function resolveSource(req) {
  const source = req.query.source || 'odds-api';
  if (!DATA_SOURCE_KEYS.includes(source)) {
    throw new ApiError(400, `Source de données inconnue : "${source}" (attendu : ${DATA_SOURCE_KEYS.join(', ')}).`);
  }
  return source;
}

// Étape 39 (lot 1a) : la base de la mise vient du capital de Pierre (Réglages › Gestion du risque), JAMAIS de la requête
// (`bankroll` n'y est plus lu) ; sans capital réglé, la base de calcul interne, jamais rendue (sansBase).
export function listMatches(req, res) {
  const source = resolveSource(req);
  const capital = capitalDuMomentLu();
  const bankroll = baseDeCalcul(capital);
  const matches = withSettledFlag(listAdaptedMatches(source, bankroll)).map(sansBase);
  // [365, séance 1 : ajout pur, début]
  // `controle365: 'en-attente'` sur les rencontres dont l'entrée de resultats-365.json est en attente, divergente ou
  // refusée (E.4) ; rien n'est lu au-delà de ce fichier sans entrée en attente ; une erreur laisse la liste telle quelle.
  try {
    const { retenus, liens } = lecteursDuControle365({
      bets: [], openDb, clubDuMagasin, readJsonFile, cheminRetenus: CHEMINS_365.resultats365, creerLiensParis365, debut365: DEBUT_365
    });
    for (const [i, marquee] of marquesDuControle365(matches, { retenus, liens })) matches[i] = marquee;
  } catch {
    // la liste reste telle quelle
  }
  // [365, séance 1 : ajout pur, fin]
  res.json({ source, count: matches.length, matches, capital: vueDuCapital(capital) });
}

export function getMatch(req, res) {
  const source = resolveSource(req);
  const bankroll = baseDeCalcul(capitalDuMomentLu());
  const match = findAdaptedMatch(source, req.params.matchId, bankroll);

  if (!match) throw new ApiError(404, `Match introuvable : ${req.params.matchId}`);
  // Annoté mais jamais filtré ici : ouvrir le détail d'un match terminé reste
  // légitime (relecture d'un pronostic passé).
  res.json(sansBase(withSettledFlag([match])[0]));
}
