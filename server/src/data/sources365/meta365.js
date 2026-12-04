/**
 * Étape S2 du branchement 365Scores (02/12/2026) : le contrat de `meta`.
 *
 * Traduit un match 365Scores (l'objet `game` d'une liste ou d'une feuille) en `meta.leagueKey` et `meta.round`
 * au format FotMob. Le but n'est pas la même chaîne à l'octet, mais LE MÊME SENS pour les lecteurs gelés :
 *  1. `leagueKey` suit le motif FOTMOB_LEAGUES de la compétition (fotMobProvider.js:95), sinon la rencontre change
 *     de compétition et dataHealth.js la signale ;
 *  2. countsForTable (matchStatsRead.js:74) rend la même réponse ;
 *  3. le filtre HORS_QUALIFICATION (matchStatsRead.js:100) rend la même réponse.
 * `meta.reason` ne vient pas d'ici : c'est finDeMatch365 (étape S1).
 *
 * La table `meta365-table.json` est APPRISE sur l'historique, avec l'outil du scratchpad
 * `source-365/outils/s2-meta365.mjs`, le 02/12/2026 :
 *  - 15 298 rencontres appariées par les deux clubs (table d'identités de l'étape B, ± 1 jour, candidate unique) ;
 *  - motif 15 298/15 298, hors qualification 15 298/15 298, countsForTable 15 296/15 298 ;
 *  - novembre 2026 : 1 435/1 435 sur les trois ;
 *  - les 2 écarts sont des coupes (aucun classement) où FotMob écrivait lui-même le même tour de deux façons.
 *
 * La clé d'une ligne de la table a trois parties :
 *  - le libellé affiché par 365Scores (`competitionDisplayName`, avec langId=1) ;
 *  - « §r# » si le match a un numéro de journée (`roundNum`), « §r- » sinon ;
 *  - « §g<groupNum> », seulement quand le groupe change le sens : les groupes de la Finlande, les « Grp. X » de la
 *    Copa Chile et de la Türkiye Kupası…
 *
 * La règle du tour prend cinq formes :
 *  - « num » : le numéro de journée ;
 *  - « prefixe » : « <phase> - Round N » ;
 *  - « fixe » : une valeur ;
 *  - « ambigu » : FotMob écrivait plusieurs valeurs pour la même clé, et la plus fréquente l'emporte ;
 *  - « absent » : pas de tour.
 *
 * Les cas inconnus :
 *  - une compétition hors table rend `leagueKey` null, avec `inconnu: 'competition'` ;
 *  - une phase hors table rend la clé par défaut de la compétition, et comme tour le numéro de journée ou, à défaut,
 *    le nom de phase, avec `inconnu: 'phase'`.
 * L'appelant le dit dans la santé des sources. La table se complète à la main, jamais en silence.
 *
 * Fonction pure : aucun réseau, aucune base. Seule la table est lue, une fois, au chargement du module.
 */
import fs from 'node:fs';

const TABLE = JSON.parse(fs.readFileSync(new URL('./meta365-table.json', import.meta.url), 'utf8'));

/** La clé de table d'un match 365Scores (avec ou sans le groupe). */
export function cle365(game, avecGroupe) {
  const journee = game?.roundNum != null ? '#' : '-';
  const groupe = avecGroupe ? ` §g${game?.groupNum ?? '-'}` : '';
  return `${game?.competitionDisplayName ?? ''} §r${journee}${groupe}`;
}

/**
 * Le libellé de compétition sans le pays devant : la FEUILLE de match l'écrit « England, Premier League » ou « Spain, Copa
 * del Rey - 2nd Round », la LISTE du jour « Premier League », et la table est bâtie sur la liste (relevé d'I1, 03/12/2026 :
 * 113 « phase inconnue »). `game` ne porte pas le nom du pays : on ôte ce qui précède la première virgule (aucune des 327
 * clés de la table n'en contient, vérifié le 03/12). Sans virgule : le libellé tel quel.
 */
export function sansPays365(nom) {
  const s = String(nom ?? '');
  const i = s.indexOf(',');
  return i > 0 ? s.slice(i + 1).trim() : s;
}

/**
 * `meta.leagueKey` et `meta.round` au format FotMob, pour la compétition `ligue` du magasin. La clé est cherchée telle
 * quelle (avec, puis sans le groupe), puis avec le libellé sans le pays devant (sansPays365).
 * @returns {{ leagueKey: string|null, round: string|null, inconnu: null|'competition'|'phase', ambigu: boolean }}
 */
export function meta365(game, ligue, table = TABLE) {
  const T = table?.[ligue];
  if (!T) return { leagueKey: null, round: null, inconnu: 'competition', ambigu: false };
  const chercher = (g) => T.cles?.[cle365(g, true)] ?? T.cles?.[cle365(g, false)];
  const court = sansPays365(game?.competitionDisplayName);
  const ligne = chercher(game) ?? (court !== String(game?.competitionDisplayName ?? '') ? chercher({ ...game, competitionDisplayName: court }) : undefined);
  if (!ligne) {
    const round = game?.roundNum != null ? String(game.roundNum) : (game?.stageName || null);
    return { leagueKey: T.defaut ?? null, round, inconnu: 'phase', ambigu: false };
  }
  const tour = ligne.tour ?? {};
  let round = null;
  if (tour.type === 'num') round = game?.roundNum != null ? String(game.roundNum) : null;
  else if (tour.type === 'prefixe') round = game?.roundNum != null ? `${tour.prefixe}${game.roundNum}` : null;
  else if (tour.type === 'fixe' || tour.type === 'ambigu') round = tour.valeur ?? null;
  return { leagueKey: ligne.leagueKey ?? null, round, inconnu: null, ambigu: tour.type === 'ambigu' };
}

/** La table chargée (pour les essais et la santé des sources). */
export const TABLE_META365 = TABLE;
