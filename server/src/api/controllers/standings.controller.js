import { getStandingsByLeagueLabel } from '../../data/providers/standingsService.js';
import { lireEtat } from '../../data/etatsAPart.js';
import { provenanceDesClassements } from '../../data/db/matchStatsDb.js';
import { hasStandings } from '../../data/providers/leagueCups.js';
import { seasonLabel, seasonBounds, currentSeason } from '../../data/providers/seasonWindows.js';
import { listPendingPostponements } from '../../data/repositories/seasonCalendarRepository.js';
import { teamNamesLikelyMatch } from '../../utils/teamNameMatch.js';
import { ApiError, requireStringParam, optionalPositiveInt } from '../middlewares/errorHandler.js';

/**
 * Compétitions dont un classement est réellement disponible en local.
 *
 * Sert de source à la liste déroulante de "Statistiques ligue". Les
 * libellés renvoyés sont les clés du magasin lui-même, donc résolubles par
 * `getStandings` par construction. Le magasin est la seule source : le
 * fichier de recherche web qui s'y ajoutait ne venait pas de FotMob.
 */
export async function getStandingsLeagues(req, res) {
  // Lot V1 de la vitesse (29/12/2026) : l'état du magasin, calculé dans un processus à part (etatsAPart.js).
  const { valeur, calculeLe } = await lireEtat('magasin');
  const leagues = valeur.leagues
    // Une coupe à élimination directe n'a pas de classement. Sans ce filtre,
    // la FA Cup en produisait un de 124 équipes, Port Vale troisième — une
    // table qui n'existe pas. Elle se consulte par son tableau, dans
    // l'onglet Coupes. Les compétitions à phase de groupes, elles, restent.
    .filter(hasStandings)
    .sort();
  res.set('X-Calcule-Le', calculeLe);
  res.json({ leagues });
}

// Lot D-2b : une provenance qu'on ne sait pas lire ne dit ni source, ni date (jamais « FotMob » ni une date fausse).
const PROVENANCE_INCONNUE = Object.freeze({ source: null, sourceLabel: null, fetchedAt: null, verifiedAt: null });
// Lot D-2c (constat S) : les clés (compétition, saison, table) dont l'erreur de provenance est déjà au journal du serveur :
// une trace par clé tant que le serveur tourne, pas une par requête de l'écran.
const provenancesEnErreurDites = new Set();

/**
 * Lot D-2b (14/12/2026), conception D v2 § 4.6 et additif v3 B20 — la provenance de la table MONTRÉE : sa source (« fotmob »
 * ou « 365scores ») et son libellé, SA date de relevé et le jour où 365Scores l'a vérifiée. Elle remplace dans la réponse le
 * « fotmob » écrit en dur par la lecture des tables officielles et leur date la plus récente (celle de la compétition entière).
 *  - Table calculée sur le magasin : rien (aucune provenance demandée).
 *  - Base sans la table des marques : provenanceDesClassements dit « fotmob », à la date de CETTE table (T46b).
 *  - Table introuvable (une écriture entre les deux lectures) ou toute autre erreur : ni source, ni date (T46b, T130).
 *    Lot D-2c (constat S) : une erreur laisse une trace au journal du serveur (compétition, saison, table, message), une
 *    fois par clé (T161).
 * `provenance` et `avertir` se remplacent dans les essais (aucune base ouverte) ; par défaut, la provenance du magasin et
 * console.warn.
 * @returns {{}|{ source: string|null, sourceLabel: string|null, fetchedAt: string|null, verifiedAt: string|null }}
 */
export function provenanceDeLaTableMontree(standings, league, { provenance = provenanceDesClassements, avertir = (m) => console.warn(m) } = {}) {
  if (!standings?.official) return {};
  try {
    const p = provenance({ league, season: standings.season, table: standings.table });
    if (!p) return { ...PROVENANCE_INCONNUE };
    return { source: p.source ?? null, sourceLabel: p.libelle ?? null, fetchedAt: p.releveLe ?? null, verifiedAt: p.verifieLe ?? null };
  } catch (error) {
    const cle = `${league}|${standings.season}|${standings.table}`;
    if (!provenancesEnErreurDites.has(cle)) {
      provenancesEnErreurDites.add(cle);
      try {
        avertir(`[classements] provenance illisible pour ${league}, saison ${standings.season}, table « ${standings.table} » : ${String(error?.message ?? error)} (ni source ni date montrées ; dit une fois par table)`);
      } catch {
        /* le journal ne doit jamais casser la réponse */
      }
    }
    return { ...PROVENANCE_INCONNUE };
  }
}

/**
 * `season` est une année de DÉBUT de saison — 2023 désigne 2023-24 en
 * Europe, l'année civile 2023 dans les Amériques et les pays nordiques.
 * Absente, c'est la saison la plus récente du magasin. `table` choisit une
 * table quand la compétition en publie plusieurs (conférences, Apertura /
 * Clausura) ; la réponse les liste toutes.
 */
export async function getStandings(req, res) {
  const league = requireStringParam(req.query.league, 'league');
  const season = optionalPositiveInt(req.query.season, 'season');
  const table = typeof req.query.table === 'string' && req.query.table.trim() ? req.query.table.trim() : null;

  const standings = await getStandingsByLeagueLabel(league, { season: season ?? null, table });
  if (!standings) {
    throw new ApiError(404, season
      ? `Aucun classement pour "${league}" en ${seasonLabel(league, season)}.`
      : `Compétition introuvable pour "${league}".`);
  }

  // Matchs reportés de la saison affichée, encore à jouer : les équipes
  // concernées ont un match de moins, le tableau le dit.
  const [from, to] = seasonBounds(league, standings.season ?? season ?? currentSeason(league));
  const postponed = listPendingPostponements(league, { from, to });
  const concerne = (row) => (p) => teamNamesLikelyMatch(row.teamName, p.homeName) || teamNamesLikelyMatch(row.teamName, p.awayName);
  // Lot D-2b (B20) : la source, la date et la vérification de la table MONTRÉE remplacent celles de la compétition.
  res.json({
    ...standings,
    ...provenanceDeLaTableMontree(standings, league),
    rows: (standings.rows ?? []).map((row) => ({ ...row, postponedMatches: postponed.filter(concerne(row)).length })),
    postponed
  });
}
