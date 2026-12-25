/**
 * -----------------------------------------------------------------------
 * Magasin SQLite des statistiques de match.
 * -----------------------------------------------------------------------
 * Remplace les 41 fichiers <AAAA-MM>.json (482 Mo) par une base unique.
 * Ce qui change, et pourquoi :
 *
 *   - Compléter un seul champ d'un match d'octobre 2024 relisait et
 *     réécrivait les 21 Mo du mois. Ici, une ligne.
 *   - Trois lecteurs relisaient le dossier entier, chacun avec sa propre
 *     politique de cache ; l'un d'eux gardait tout le magasin en mémoire.
 *     Une requête indexée remplace le balayage.
 *   - Deux imports simultanés pouvaient se perdre un mois entier : le
 *     dernier à renommer le fichier gagnait. Les transactions sérialisent
 *     désormais les écrivains — à condition d'ouvrir en BEGIN IMMEDIATE,
 *     voir upsertMatches : le BEGIN différé par défaut fait perdre, mesure
 *     à l'appui, 69 % des transactions dès qu'un second écrivain travaille.
 *
 * Ce que cela ne résout PAS : node:sqlite est synchrone. Un écrivain qui
 * patiente bloque la boucle d'événements exactement comme le faisait
 * l'attente active de writeWithRetry. La granularité change — une ligne au
 * lieu d'un mois de 21 Mo — pas la nature de l'attente.
 *
 * EMPLACEMENT — la base vit HORS du dossier OneDrive. Un fichier SQLite dans
 * un dossier synchronisé est plus risqué que des fichiers JSON : verrous,
 * journal WAL et fichiers annexes se prêtent mal à la synchronisation, et
 * une corruption emporterait tout au lieu d'un seul mois. Elle vit dans le
 * dossier personnel (`C:\Users\<nom>\CoteMaster`), jamais sous AppData :
 * voir resolveDbPath. `MATCH_STATS_DB` permet d'en changer.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { slug, sharesNameToken } from '../../utils/nameIdentity.js';
import { TEAM_COLUMNS, PLAYER_COLUMNS, PERCENT_TEAM_KEYS, POSITIVE_TEAM_KEYS, POSITIONS } from './columns.js';
import { modeBacASable, cheminBaseDuBac, assertFichierDuBac } from '../../config/bacASable.js';

export function resolveDbPath() {
  // Bac à sable (cf. config/bacASable.js) : la copie du bac, jamais la vraie
  // base — même pour un script lancé depuis la copie sans MATCH_STATS_DB, qui
  // aurait sinon pris le chemin par défaut ci-dessous. Lève si la base
  // demandée sort du bac.
  if (modeBacASable()) return cheminBaseDuBac();
  if (process.env.MATCH_STATS_DB) return process.env.MATCH_STATS_DB;
  const home = os.homedir();
  // Une tâche planifiée lancée sous un autre compte (SYSTEM) a un autre
  // dossier personnel — C:\Windows\system32\config\systemprofile — et se
  // créerait SA PROPRE base, à côté, sans que rien ne le signale. Mieux
  // vaut s'arrêter et réclamer un chemin explicite que travailler des
  // semaines sur deux magasins qu'on croit n'en faire qu'un.
  if (/systemprofile|ServiceProfiles/i.test(home)) {
    throw new Error(
      "Le dossier personnel est celui d'un profil de service : la base serait créée à part. " +
      'Définissez MATCH_STATS_DB sur le chemin de la base à utiliser.'
    );
  }
  // Le dossier personnel, et SURTOUT pas %LOCALAPPDATA%. L'appli de bureau
  // Claude est empaquetée (MSIX) : Windows redirige tout ce que ses
  // processus écrivent sous AppData vers un dossier privé
  // (…\Packages\Claude_…\LocalCache\Local). L'appli lancée par
  // demarrer-cotemaster.bat et celle lancée depuis Claude lisaient donc deux
  // bases différentes au même chemin : 6 494 rencontres d'un côté, 60 055 de
  // l'autre, le 23/09/2026. Et déplacer les fichiers -wal/-shm d'un côté
  // faisait apparaître le journal de l'autre base : les « incidents de
  // journal » des 22 et 23/09. Le dossier personnel n'est pas redirigé.
  return path.join(home, 'CoteMaster', 'match-stats.db');
}

/**
 * Copie cohérente de la base, même pendant que l'application écrit. Les 41
 * fichiers JSON vivaient dans OneDrive, donc versionnés et restaurables ;
 * sortir la base de OneDrive était juste, mais la prive de ce filet. Tant
 * que la double écriture dure, le JSON reste ce filet — après, c'est ceci.
 */
export function backupTo(destination, { database = openDb() } = {}) {
  fs.mkdirSync(path.dirname(path.resolve(destination)), { recursive: true });
  fs.rmSync(destination, { force: true });
  database.prepare('VACUUM INTO ?').run(path.resolve(destination));
  return { file: path.resolve(destination), bytes: fs.statSync(destination).size };
}

const quote = (c) => `"${c}"`;

function teamDdl() {
  // Les clauses sont assemblées en liste puis jointes UNE fois : construire
  // le corps par morceaux déjà suffixés de virgules laissait une virgule
  // orpheline dès qu'une liste devenait vide — ce qui est arrivé le jour où
  // les contraintes « > 0 » ont été retirées (voir POSITIVE_TEAM_KEYS).
  const clauses = [
    '  match_key TEXT NOT NULL REFERENCES matches(match_key) ON DELETE CASCADE',
    "  side TEXT NOT NULL CHECK (side IN ('home','away'))",
    ...TEAM_COLUMNS.map((c) => `  ${quote(c.column)} ${c.type}`),
    '  PRIMARY KEY (match_key, side)',
    ...TEAM_COLUMNS.filter((c) => POSITIVE_TEAM_KEYS.has(c.key))
      .map((c) => `  CHECK (${quote(c.column)} IS NULL OR ${quote(c.column)} > 0)`)
  ];
  return `CREATE TABLE IF NOT EXISTS team_stats (\n${clauses.join(',\n')}\n) WITHOUT ROWID;`;
}

function playerDdl() {
  const cols = PLAYER_COLUMNS.map((c) => `  ${quote(c.column)} ${c.type}`);
  const positions = POSITIONS.map((p) => `'${p}'`).join(',');
  return [
    'CREATE TABLE IF NOT EXISTS players (',
    '  match_key TEXT NOT NULL REFERENCES matches(match_key) ON DELETE CASCADE,',
    "  side TEXT NOT NULL CHECK (side IN ('home','away')),",
    '  player_key TEXT NOT NULL,',
    "  -- Rang du joueur sur la feuille. Un tableau JSON porte son ordre",
    "  -- gratuitement ; une table SQL n'en a aucun. Sans cette colonne, la",
    '  -- composition reviendrait triée par clé — titulaires et remplaçants',
    '  -- mélangés — au lieu de l\'ordre publié par la source.',
    '  ord INTEGER NOT NULL DEFAULT 0,',
    cols.join(',\n') + ',',
    '  PRIMARY KEY (match_key, side, player_key),',
    "  CHECK (name IS NOT NULL AND name <> ''),",
    "  -- « Substitute » n'est pas un poste : entrer en jeu se lit dans subbed_in.",
    `  CHECK (position IS NULL OR position IN (${positions})),`,
    '  -- Les buts encaissés ne valent que pour un gardien ; le poste peut être',
    '  -- inconnu, mais jamais contredire. Rien n\'est exigé sur « a joué » : les',
    '  -- drapeaux manquent sur 7,8 % des lignes, et refuser l\'inconnu le',
    '  -- transformerait en « n\'a pas joué », ce qui fausserait les moyennes.',
    "  CHECK (goals_conceded IS NULL OR position IS NULL OR position = 'Goalkeeper')",
    ') WITHOUT ROWID;'
  ].join('\n');
}

const MATCHES_DDL = [
  'CREATE TABLE IF NOT EXISTS matches (',
  '  match_key TEXT PRIMARY KEY,',
  '  match_id TEXT NOT NULL,',
  "  date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),",
  '  league TEXT NOT NULL,',
  "  home_name TEXT NOT NULL CHECK (home_name <> ''),",
  "  away_name TEXT NOT NULL CHECK (away_name <> ''),",
  '  -- Identifiants de la SOURCE, seule identité qui ne bouge pas. Le nom,',
  "  -- lui, s'écrit de plusieurs façons — « Atlético Madrid » et « Atletico",
  '  -- Madrid » désignaient deux clubs, et « Pedrinho » cinq joueurs. Ces',
  '  -- colonnes sont ajoutées aux bases existantes par migrateSchema().',
  '  home_id TEXT,',
  '  away_id TEXT,',
  '  fotmob_id TEXT,',
  '  home_goals INTEGER,',
  '  away_goals INTEGER,',
  '  updated_at TEXT,',
  '  -- Listes ORDONNÉES, publiées entières ou pas du tout : elles sont',
  '  -- remplacées en bloc et toujours relues en entier. Les éclater en tables',
  "  -- coûterait une matérialisation de l'ordre sans rien apporter.",
  '  events TEXT,',
  '  lineups TEXT,',
  '  meta TEXT,',
  '  shotmap TEXT,',
  '  sources TEXT',
  ') WITHOUT ROWID;'
].join('\n');

/**
 * Annuaires d'identités, reconstruits depuis les tables ci-dessus (voir
 * identityRegistry.js). Ce sont des INDEX, pas des sources : tout ce qu'ils
 * contiennent se recalcule à partir de `matches` et `players`.
 *
 * Les tables d'alias ont une clé composite (slug, identifiant), et non le
 * seul slug : « Pedrinho » désigne cinq joueurs distincts, et une clé sur le
 * seul nom aurait imposé d'en oublier quatre.
 */
const REGISTRY_DDL = [
  `CREATE TABLE IF NOT EXISTS teams (
  team_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  league TEXT,
  first_seen TEXT,
  last_seen TEXT,
  played INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS team_aliases (
  slug TEXT NOT NULL,
  team_id TEXT NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (team_id, alias)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS people (
  player_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  position TEXT,
  team_id TEXT,
  team_name TEXT,
  first_seen TEXT,
  last_seen TEXT,
  appearances INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS people_aliases (
  slug TEXT NOT NULL,
  player_id TEXT NOT NULL REFERENCES people(player_id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, alias)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS team_source_names (
  team_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  updated_at TEXT
) WITHOUT ROWID;`,
  // Équivalences de joueurs : FotMob publie parfois le même homme sous DEUX
  // identifiants — l'un dans playerStats, l'autre dans la composition d'une
  // même feuille (Matheus Albino 1461840 / 1204392), ou l'un après l'autre
  // au fil des saisons (Luis Pavez 491925 / 50552, même club, même date de
  // naissance). L'annuaire scindait alors une carrière en deux fiches. Une
  // équivalence s'applique aux lignes existantes (player_id réécrit) et à
  // tout ce qui entre ensuite (upsertMatches). `evidence` dit pourquoi :
  // « meme-feuille » ou « meme-naissance ».
  `CREATE TABLE IF NOT EXISTS people_merges (
  from_id TEXT PRIMARY KEY,
  to_id TEXT NOT NULL,
  evidence TEXT NOT NULL,
  created_at TEXT NOT NULL
) WITHOUT ROWID;`,
  // Classements OFFICIELS, tels que FotMob les publie, par compétition,
  // saison et table — une compétition peut en avoir plusieurs pour une même
  // saison (conférences MLS, Apertura/Clausura). Les lignes sont gardées en
  // JSON : elles se lisent toujours entières, jamais colonne par colonne.
  // Ce n'est PAS un index dérivé des rencontres : c'est une donnée de la
  // source, que le calcul sur les résultats ne sait pas reproduire
  // (pénalités de points, points divisés par deux, départages).
  `CREATE TABLE IF NOT EXISTS standings_official (
  league TEXT NOT NULL,
  season INTEGER NOT NULL,
  table_name TEXT NOT NULL,
  ord INTEGER NOT NULL DEFAULT 0,
  fotmob_league_id INTEGER,
  fotmob_season TEXT,
  fetched_at TEXT NOT NULL,
  rows TEXT NOT NULL,
  PRIMARY KEY (league, season, table_name)
) WITHOUT ROWID;`,
  // [365, séance 1 : ajout pur, début]
  // Lot D-2a (14/12/2026), conception D v2 § 4.4 : la MARQUE DE SOURCE d'un
  // classement officiel. Une ligne par table que l'étape D (classements de
  // 365Scores) a écrite, redatée ou trouvée identique. La table
  // `standings_official` ne change pas de forme : ses lecteurs font des
  // SELECT à colonnes nommées. Une marque ne vaut que si son `fetched_at` est
  // celui de la table : une table réécrite ensuite par FotMob redevient
  // « FotMob » d'elle-même (marque périmée, jamais mensongère).
  `CREATE TABLE IF NOT EXISTS standings_official_sources (
  league TEXT NOT NULL,
  season INTEGER NOT NULL,
  table_name TEXT NOT NULL,
  source TEXT NOT NULL,              -- '365scores' (écrite ou redatée par D) ; 'fotmob' (table FotMob trouvée identique, non réécrite)
  fetched_at TEXT NOT NULL,          -- le fetched_at de la table au moment de la marque
  verifie_le TEXT,                   -- dernière lecture 365Scores qui l'a trouvée identique
  competition_365 INTEGER NOT NULL,
  season_365 INTEGER NOT NULL,
  stage_365 INTEGER NOT NULL,
  group_365 INTEGER,                 -- NULL sans groupe
  nom_365 TEXT NOT NULL,             -- « displayName — groupe »
  phase_courante_365 INTEGER NOT NULL CHECK (phase_courante_365 IN (0, 1)),  -- isCurrentStage de la dernière lecture
  PRIMARY KEY (league, season, table_name)
) WITHOUT ROWID;`,
  // [365, séance 1 : ajout pur, fin]
  // Cotes d'AVANT-MATCH d'une rencontre du magasin (1X2, plus ou moins 2,5
  // buts). FotMob n'en publie pas : elles viennent de football-data.co.uk,
  // rattachées à la rencontre FotMob dont le score fait foi (voir
  // footballDataOdds.js). `basis` dit lesquelles : « moyenne clôture »,
  // « Pinnacle clôture »… Elles servent au profilage de cotes.
  `CREATE TABLE IF NOT EXISTS match_odds (
  match_key TEXT PRIMARY KEY REFERENCES matches(match_key) ON DELETE CASCADE,
  source TEXT NOT NULL,
  basis TEXT NOT NULL,
  home REAL NOT NULL,
  draw REAL,
  away REAL NOT NULL,
  over25 REAL,
  under25 REAL,
  fetched_at TEXT NOT NULL
) WITHOUT ROWID;`,
  'CREATE INDEX IF NOT EXISTS idx_teams_slug ON teams(slug);',
  'CREATE INDEX IF NOT EXISTS idx_team_aliases_slug ON team_aliases(slug);',
  'CREATE INDEX IF NOT EXISTS idx_people_slug ON people(slug);',
  'CREATE INDEX IF NOT EXISTS idx_people_team ON people(team_id) WHERE team_id IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_people_aliases_slug ON people_aliases(slug);'
];

/**
 * Compositions AVANT match, table à part de `matches`. Une rencontre non
 * encore jouée n'y entre JAMAIS : `matches`/`storedEntriesIndex` servent à
 * reconnaître les rencontres déjà en magasin (`known.has(matchKey)` dans
 * fotMobRefresh.js), et une ligne posée là avant le coup d'envoi ferait
 * croire au reste de l'import que la rencontre est déjà connue — elle ne
 * recevrait alors jamais son vrai score. `fotmob_id` seul identifie la
 * ligne : simple à écrire à chaque passage du pré-chargement (cf.
 * lineupPrefetch.js), une ligne remplace l'ancienne, purgée après le match.
 */
const UPCOMING_LINEUPS_DDL = `CREATE TABLE IF NOT EXISTS upcoming_lineups (
  fotmob_id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  kickoff TEXT,
  league TEXT,
  home_id TEXT,
  away_id TEXT,
  home_name TEXT NOT NULL,
  away_name TEXT NOT NULL,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL
) WITHOUT ROWID;`;

/**
 * Dates de naissance des joueurs (01/10/2026, pour leur âge), lues chez
 * FotMob (cf. playerBirthdates.js). Tables À PART : `people` est reconstruite
 * après chaque import et perdrait ce qu'on y ajouterait. `team_squad_reads`
 * date la dernière lecture de l'effectif de chaque club.
 */
const BIRTHDATES_DDL = [
  `CREATE TABLE IF NOT EXISTS player_birthdates (
  player_id TEXT PRIMARY KEY,
  birth_date TEXT,
  country_code TEXT,
  country_name TEXT,
  source TEXT,
  fetched_at TEXT NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS team_squad_reads (
  team_id TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL,
  version INTEGER
) WITHOUT ROWID;`
];

/**
 * Cotes et prix de marché GRATUITS (03/10/2026, Pierre : « récupère les
 * cotes gratuitement, de la même façon que les données de match »). Sources :
 * football-data.co.uk (fichiers de saison et fixtures.csv), ESPN (DraftKings,
 * ESPN BET, Bet 365…), Kalshi (marché de prédiction : probabilité + volume),
 * Smarkets (bourse : carnet + volume), 365Scores (Bet365). Lecture et
 * écriture dans oddsQuotesRepository.js, par le seul processus serveur
 * (étapes de l'actualisation et boucle oddsWatch).
 *
 * DEUX tables, et non une : une rencontre vue par une source
 * (`odds_events` : compétition, jour, noms, identifiants FotMob, provenance)
 * et ses cotes (`odds_quotes` : bookmaker, marché, sélection, ligne, prix).
 * Une table unique répétait la rencontre sur chacune de ses dizaines de
 * cotes : plusieurs centaines de Mo de plus pour l'historique, dans une base
 * qui en fait déjà 1,6 Go.
 *
 * `match_key` se remplit APRÈS coup (rattachement par identifiants et jour
 * ± 1) : une rencontre à venir n'entre jamais dans `matches`, ses cotes
 * doivent pouvoir l'attendre.
 *
 * `kind` : open (première valeur connue, jamais écrasée), preclose (relevé
 * du vendredi/mardi de football-data), close (dernière valeur avant le coup
 * d'envoi, écrasée à chaque relevé), snapshot (série avant match), live
 * (série en match). `seq` porte cette politique dans la clé : vide pour les
 * trois premiers (une ligne par sélection), l'heure du relevé pour les deux
 * séries (une ligne par relevé). `line` vaut 0 quand le marché n'a pas de
 * ligne. `prob` est la probabilité implicite BRUTE d'un prix d'échange (mid
 * Kalshi/Smarkets) : les trois sélections d'un 1x2 ne font pas 100 %, on
 * normalise à la lecture, jamais en base.
 */
const ODDS_QUOTES_DDL = [
  `CREATE TABLE IF NOT EXISTS odds_events (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  source_event TEXT NOT NULL,
  league TEXT NOT NULL,
  date TEXT NOT NULL,
  kickoff TEXT,
  home_name TEXT NOT NULL,
  away_name TEXT NOT NULL,
  home_id TEXT,
  away_id TEXT,
  match_key TEXT,
  provenance TEXT,
  updated_at TEXT NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS odds_quotes (
  event_id INTEGER NOT NULL REFERENCES odds_events(id) ON DELETE CASCADE,
  bookmaker TEXT NOT NULL,
  market TEXT NOT NULL,
  selection TEXT NOT NULL,
  line REAL NOT NULL DEFAULT 0,
  kind TEXT NOT NULL,
  seq TEXT NOT NULL DEFAULT '',
  releve_at TEXT NOT NULL,
  price REAL,
  prob REAL,
  volume REAL,
  open_interest REAL,
  PRIMARY KEY (event_id, bookmaker, market, selection, line, kind, seq)
) WITHOUT ROWID;`,
  // Nom (ou « id:… », « uuid:… ») d'un club chez une source -> identifiant
  // FotMob. Appris par vote (jour ± 1 + score d'une rencontre jouée) ou par
  // l'annuaire strict ; jamais par ressemblance. Sert aux rencontres à
  // venir, qui n'ont pas de score à voter.
  `CREATE TABLE IF NOT EXISTS team_source_aliases (
  source TEXT NOT NULL,
  name TEXT NOT NULL,
  league TEXT NOT NULL,
  team_id TEXT NOT NULL,
  evidence TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (source, name, league)
) WITHOUT ROWID;`,
  // Ce qui MANQUE (04/10/2026, Pierre : « pour toutes les données que tu
  // n'as pas sur les cotes, il faut que tu le notifies, que je le voie dans
  // CôteMaster ») : pour chaque rencontre qu'une source couvre mais n'a pas
  // pu coter, la raison qu'elle a donnée (« match introuvable chez Kalshi »,
  // « nom d'équipe non reconnu : Man United »…) et l'heure de la vérification.
  // Les clubs par identifiant FotMob, sinon « nom:… ». Purgée après 30 jours.
  `CREATE TABLE IF NOT EXISTS odds_fixture_misses (
  source TEXT NOT NULL,
  date TEXT NOT NULL,
  home_key TEXT NOT NULL,
  away_key TEXT NOT NULL,
  league TEXT NOT NULL,
  home_name TEXT NOT NULL,
  away_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  PRIMARY KEY (source, date, home_key, away_key)
) WITHOUT ROWID;`,
  // Curseur des rattrapages historiques (par source et par compétition),
  // pour reprendre où la passe précédente s'est arrêtée.
  `CREATE TABLE IF NOT EXISTS odds_source_state (
  source TEXT NOT NULL,
  scope TEXT NOT NULL,
  cursor TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  detail TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (source, scope)
) WITHOUT ROWID;`
];

/**
 * LES ENREGISTREURS (étape E du plan, 05/10/2026) : ce qui se perd si on ne
 * le note pas sur le moment, gardé sans un token Claude. Tables écrites par le
 * SEUL serveur (data/enregistreurs/), en petites tranches, jamais pendant un
 * import ni quand une autre tâche tient le verrou d'actualisation (cf.
 * data/enregistreurs/file.js). Rencontres, clubs et joueurs par identifiant
 * FotMob — jamais l'identifiant 0, partagé par tous les inconnus d'une feuille.
 *
 *   live_snapshots     l'état d'un match EN COURS, au plus toutes les cinq
 *                      minutes : score, minute, rouges, statistiques du
 *                      moment (xG compris quand FotMob les donne). `stats` :
 *                      JSON compact { clé: [domicile, extérieur] }, treize
 *                      clés de TEAM_STAT_MAP (STATS_DU_DIRECT, liveWatch.js).
 *                      Un champ que la source ne publie pas reste NULL.
 *   unavailable_reads  pour chaque jour (de Paris) et chaque match à venir
 *   unavailable_daily  sous 48 h : la lecture faite (ou reprise du cache des
 *                      compositions), puis un joueur indisponible par ligne
 *                      — blessé, suspendu, en sélection. `upcoming_lineups`
 *                      est purgée deux jours après le match : ceci reste.
 *   engine_picks       les pronostics de marché du moteur (marketPredictions),
 *                      gelés chaque nuit et à chaque analyse automatique.
 *                      Ajout seulement, JAMAIS de mise à jour : la version 1
 *                      est la PREMIÈRE valeur de chaque pronostic, et ne
 *                      change plus ; chaque changement ajoute une version
 *                      datée. Pas dans predictions.json (sous OneDrive,
 *                      alimenté par le seul scan de Mes paris, qui réécrit
 *                      predictedOdds). ATTENTION : `version` est le numéro de
 *                      RÉVISION du pronostic, pas une version du moteur.
 *                      Depuis l'étape 25 du plan (07/10/2026), deux colonnes
 *                      de plus : `engine_version` (le numéro de la VERSION DU
 *                      MOTEUR qui a calculé la valeur, cf.
 *                      core/engine/engineVersions.js) et `distribution`
 *                      (JSON : toutes les issues du marché et leur
 *                      probabilité, à la ligne du pronostic). Les lignes
 *                      gelées avant ne sont jamais réécrites : NULL, « sans
 *                      version ».
 *   engine_candidate_picks  (étape 25) les chiffres de la VERSION CANDIDATE,
 *                      calculée « à blanc » chaque nuit à côté de la version
 *                      en service, seulement pour les marchés qu'elle change :
 *                      les deux distributions (candidate et en service) sur
 *                      la même ligne, pour le juge de l'étape 16. Écrite par
 *                      le seul serveur (data/enregistreurs/moteurABlanc.js),
 *                      ajout seulement (`revision` comme `version` ci-dessus),
 *                      lue par AUCUN écran, aucun pari, aucune analyse IA.
 *   recorder_counts    lignes gardées par enregistreur et par jour de Paris,
 *   recorder_state     et depuis quand chacun tourne : l'état que lit la carte
 *                      « Enregistreurs » de Réglages sans rien recompter.
 *
 * Les cotes payantes (The Odds API) vont dans odds_events/odds_quotes, source
 * « odds-api » (cf. data/enregistreurs/cotesPayantes.js), écartées des
 * lectures des cotes GRATUITES (SOURCES_PAYANTES, oddsQuotesRepository.js).
 */
const ENREGISTREURS_DDL = [
  `CREATE TABLE IF NOT EXISTS live_snapshots (
  fotmob_id TEXT NOT NULL,
  taken_at TEXT NOT NULL,
  kind TEXT NOT NULL,
  date TEXT NOT NULL,
  kickoff TEXT,
  league TEXT,
  league_key TEXT,
  home_id TEXT,
  away_id TEXT,
  home_name TEXT,
  away_name TEXT,
  status TEXT NOT NULL,
  minute INTEGER,
  added_time INTEGER,
  minute_label TEXT,
  home_goals INTEGER,
  away_goals INTEGER,
  home_red INTEGER,
  away_red INTEGER,
  xg_home REAL,
  xg_away REAL,
  stats TEXT,
  coverage TEXT,
  detail_at TEXT,
  source TEXT NOT NULL,
  PRIMARY KEY (fotmob_id, taken_at)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS unavailable_reads (
  day TEXT NOT NULL,
  fotmob_id TEXT NOT NULL,
  date TEXT,
  kickoff TEXT,
  league TEXT,
  home_id TEXT,
  away_id TEXT,
  home_name TEXT,
  away_name TEXT,
  read_at TEXT NOT NULL,
  origin TEXT NOT NULL,
  status TEXT NOT NULL,
  home_count INTEGER,
  away_count INTEGER,
  PRIMARY KEY (day, fotmob_id)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS unavailable_daily (
  day TEXT NOT NULL,
  fotmob_id TEXT NOT NULL,
  side TEXT NOT NULL,
  player_key TEXT NOT NULL,
  player_id TEXT,
  player_name TEXT NOT NULL,
  team_id TEXT,
  reason TEXT,
  expected_return TEXT,
  read_at TEXT NOT NULL,
  PRIMARY KEY (day, fotmob_id, side, player_key)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS engine_picks (
  fixture_key TEXT NOT NULL,
  market_key TEXT NOT NULL,
  version INTEGER NOT NULL,
  recorded_at TEXT NOT NULL,
  origin TEXT NOT NULL,
  match_id TEXT,
  league TEXT,
  date TEXT NOT NULL,
  kickoff TEXT,
  home_name TEXT,
  away_name TEXT,
  home_id TEXT,
  away_id TEXT,
  market_id TEXT NOT NULL,
  market TEXT,
  params TEXT,
  choice TEXT,
  label TEXT,
  probability REAL,
  predicted_odds REAL,
  market_odds REAL,
  min_odds REAL,
  odds_source TEXT,
  odds_at TEXT,
  lineup_state TEXT,
  lineup_at TEXT,
  engine_hash TEXT,
  engine_version INTEGER,
  distribution TEXT,
  confiance TEXT,
  classe_seuil TEXT,
  seuil_applique REAL,
  palier TEXT,
  PRIMARY KEY (fixture_key, market_key, version)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS engine_candidate_picks (
  candidate_id TEXT NOT NULL,
  fixture_key TEXT NOT NULL,
  market_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  recorded_at TEXT NOT NULL,
  candidate_hash TEXT NOT NULL,
  service_version INTEGER,
  match_id TEXT,
  league TEXT,
  date TEXT NOT NULL,
  kickoff TEXT,
  home_name TEXT,
  away_name TEXT,
  home_id TEXT,
  away_id TEXT,
  market_id TEXT NOT NULL,
  market TEXT,
  params TEXT,
  choice TEXT,
  label TEXT,
  probability REAL,
  predicted_odds REAL,
  distribution TEXT,
  service_params TEXT,
  service_choice TEXT,
  service_probability REAL,
  service_predicted_odds REAL,
  service_distribution TEXT,
  odds_source TEXT,
  odds_at TEXT,
  lineup_state TEXT,
  PRIMARY KEY (candidate_id, fixture_key, market_key, revision)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS recorder_counts (
  recorder TEXT NOT NULL,
  day TEXT NOT NULL,
  rows INTEGER NOT NULL DEFAULT 0,
  last_at TEXT,
  PRIMARY KEY (recorder, day)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS recorder_state (
  recorder TEXT PRIMARY KEY,
  first_at TEXT,
  last_at TEXT,
  source_at TEXT,
  detail TEXT,
  updated_at TEXT NOT NULL
) WITHOUT ROWID;`
];

/**
 * L'HISTORIQUE FOOTBALL-DATA (étape 13 du plan, 06/10/2026) : les fichiers
 * gratuits de football-data.co.uk depuis 2000-01 — 22 divisions européennes
 * à fichier saisonnier et 16 fichiers par pays —, une ligne COMPACTE par
 * match (la base pèse déjà 1,8 Go). Écrit par footballDataHistory.js, dans
 * l'actualisation du serveur (ou, dans le bac à sable, par
 * scripts/import-fd-history.mjs) ; jamais dans match_odds.
 *
 *   fd_teams    l'identité d'un club chez football-data : son PAYS (ENG, SCO,
 *               GER… ou le code du fichier par pays) et son nom tel que le
 *               site l'écrit — stable d'une saison à l'autre, jamais
 *               rapproché d'un autre nom. `team_id` : l'identifiant FotMob que
 *               lui donne le VOTE (jour + score, sur les saisons communes avec
 *               le magasin, depuis 2023), quand il existe ; un club disparu
 *               avant 2023 garde sa seule identité football-data.
 *   fd_history  un match : division ou fichier par pays (`code`), saison,
 *               jour UTC du coup d'envoi (`date`) et jour écrit dans le fichier
 *               (`date_fichier`, la clé de la rencontre chez la source), heure
 *               UTC quand le fichier la donne, les deux clubs (fd_teams), la
 *               rencontre FotMob désignée (`match_key`) et l'issue du
 *               rattachement (`lien` : 0 hors de la période du magasin ou
 *               championnat non suivi, 1 même score, 2 score différent — la
 *               rencontre est gardée pour qu'on dise laquelle —, 3 club sans
 *               identifiant, 4 aucune rencontre de ces deux clubs) ; scores
 *               (fin, mi-temps), statistiques (tirs, cadrés, corners, fautes —
 *               ou coups francs concédés quand le fichier n'a qu'eux —,
 *               jaunes, rouges, xG), arbitre ; les COTES en centièmes
 *               (INTEGER : 2,25 -> 225, deux octets au lieu de huit) :
 *               moyenne (moy) et maximum (max) du marché, Pinnacle (pin),
 *               Bet365 (b365), William Hill (wh), d'avant-match (sans c) et de
 *               clôture (avec c) — 1X2 (1, n, 2), plus/moins 2,5 buts (p25,
 *               m25, sauf William Hill que le site ne donne pas) et handicap
 *               asiatique à la ligne du marché (ahd, ahe ; ligne en centièmes
 *               de but, côté domicile). Une case vide = la source ne la donne
 *               pas, jamais 0. Rien d'autre pour les buts : ni 1,5, ni 3,5,
 *               ni « les deux marquent ».
 *   fd_fichiers l'état de chaque fichier (importé, absent chez la source, en
 *               échec avec la raison), sa date de relevé, son empreinte : le
 *               curseur de reprise de l'import, qui s'étale sur plusieurs
 *               passes.
 */
const COTES_FD = [
  ...['moy', 'max', 'pin', 'b365', 'wh'].flatMap((l) => ['1', 'n', '2', 'c1', 'cn', 'c2'].map((s) => `${l}_${s}`)),
  ...['moy', 'max', 'pin', 'b365'].flatMap((l) => ['p25', 'm25', 'cp25', 'cm25'].map((s) => `${l}_${s}`)),
  'ah_ligne',
  'ah_cligne',
  ...['moy', 'max', 'pin', 'b365'].flatMap((l) => ['ahd', 'ahe', 'cahd', 'cahe'].map((s) => `${l}_${s}`))
];
/** Colonnes de cotes de fd_history (centièmes), dans l'ordre de la table. */
export const COLONNES_COTES_FD = Object.freeze(COTES_FD);

const FD_HISTORY_DDL = [
  `CREATE TABLE IF NOT EXISTS fd_teams (
  id INTEGER PRIMARY KEY,
  pays TEXT NOT NULL,
  nom TEXT NOT NULL,
  team_id TEXT,
  votes INTEGER,
  total INTEGER,
  etat TEXT,
  UNIQUE (pays, nom)
);`,
  `CREATE TABLE IF NOT EXISTS fd_history (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL,
  saison TEXT NOT NULL,
  date TEXT NOT NULL,
  date_fichier TEXT NOT NULL,
  heure TEXT,
  dom INTEGER NOT NULL REFERENCES fd_teams(id),
  ext INTEGER NOT NULL REFERENCES fd_teams(id),
  match_key TEXT,
  lien INTEGER NOT NULL DEFAULT 0,
  bd INTEGER NOT NULL,
  be INTEGER NOT NULL,
  mtd INTEGER,
  mte INTEGER,
  tirs_d INTEGER,
  tirs_e INTEGER,
  cadres_d INTEGER,
  cadres_e INTEGER,
  corners_d INTEGER,
  corners_e INTEGER,
  fautes_d INTEGER,
  fautes_e INTEGER,
  cf_d INTEGER,
  cf_e INTEGER,
  jaunes_d INTEGER,
  jaunes_e INTEGER,
  rouges_d INTEGER,
  rouges_e INTEGER,
  xg_d INTEGER,
  xg_e INTEGER,
  arbitre TEXT,
${COTES_FD.map((c) => `  ${c} INTEGER`).join(',\n')}
);`,
  `CREATE TABLE IF NOT EXISTS fd_fichiers (
  fichier TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  saison TEXT,
  statut TEXT NOT NULL,
  lu_le TEXT,
  version TEXT,
  sha1 TEXT,
  octets INTEGER,
  lignes INTEGER,
  ignorees INTEGER,
  encodage TEXT,
  erreur TEXT,
  essais INTEGER NOT NULL DEFAULT 0,
  importe_le TEXT,
  updated_at TEXT NOT NULL
) WITHOUT ROWID;`
];

/**
 * LES REPÈRES DE CHAQUE CHAMPIONNAT (étape 15 du plan, 07/10/2026) : ce
 * qu'est un match « normal » dans un championnat, saison par saison, calculé
 * chaque nuit par l'étape « reperes » de l'actualisation (leagueBenchmarks.js),
 * lu par GET /api/match-stats/benchmarks. Une ligne par championnat, saison
 * et repère : la valeur (moyenne par match, ou part de 0 à 1), le nombre de
 * matchs qui la portent, l'écart-type d'un match, la SOURCE de la saison
 * (« fotmob » ou « football-data » : une seule par saison), le détail (mois
 * par mois, scores, empreinte de ce qui a été lu) et la date du calcul.
 * Lignes spéciales : la saison « toutes » (toutes les saisons d'un
 * championnat réunies, la dispersion et le facteur de terrain mesurés) et le
 * championnat « * » (tous les championnats). Rien ici n'entre dans le moteur.
 * La clé primaire sert toutes les lectures (par championnat) : aucun index de
 * plus.
 */
const LEAGUE_BENCHMARKS_DDL = `CREATE TABLE IF NOT EXISTS league_benchmarks (
  league TEXT NOT NULL,
  saison TEXT NOT NULL,
  repere TEXT NOT NULL,
  debut INTEGER,
  valeur REAL,
  matchs INTEGER NOT NULL DEFAULT 0,
  ecart REAL,
  source TEXT NOT NULL,
  detail TEXT,
  calcule_le TEXT NOT NULL,
  PRIMARY KEY (league, saison, repere)
) WITHOUT ROWID;`;

/**
 * LA TABLE DU JOUR J (étape 17 du plan, 07/10/2026) : pour chaque rencontre
 * et chacun de ses deux camps, ce qui s'est passé (les faits du match) et ce
 * qu'on savait LA VEILLE (les entrées exactes que lit le moteur, calculées
 * avec les seuls matchs d'un jour UTC strictement antérieur) ; la même chose
 * pour chaque joueur identifié sur chaque feuille ; les moyennes de chaque
 * championnat avant chacun de ses jours de match. Calculée chaque nuit par
 * l'étape « tableJourJ » de l'actualisation (dayTable.js), mesurée
 * seulement : le moteur ne la lit pas encore (étape 19).
 *
 * Ce sont des tables DÉRIVÉES, reconstructibles en quelques minutes, comme les
 * annuaires : aucune clé étrangère vers `matches` (une suppression de
 * rencontre balaierait sinon deux millions de lignes joueur sans index) ; la
 * cohérence est refaite chaque nuit par le registre `day_matches`. Clubs et
 * joueurs par le NUMÉRO de leur identifiant FotMob (« fotmob-8456 » → 8456),
 * jamais par leur nom. Notes ×100, xG ×1000 : des entiers, que le lecteur
 * divise. L'état (version, repères de la nuit, contrôle anti-fuite) vit dans
 * la base, dans `day_state` : une base restaurée amène le sien.
 */
const DAY_TABLE_DDL = [
  `CREATE TABLE IF NOT EXISTS day_matches (
  rencontre INTEGER PRIMARY KEY AUTOINCREMENT,
  match_key TEXT NOT NULL UNIQUE,
  fotmob_id TEXT,
  date TEXT NOT NULL,
  league TEXT NOT NULL,
  saison INTEGER NOT NULL,
  home INTEGER NOT NULL,
  away INTEGER NOT NULL,
  updated_at TEXT
);`,
  `CREATE TABLE IF NOT EXISTS team_day (
  rencontre INTEGER NOT NULL,
  camp INTEGER NOT NULL,
  club INTEGER NOT NULL,
  adversaire INTEGER NOT NULL,
  date TEXT NOT NULL,
  league TEXT NOT NULL,
  saison INTEGER NOT NULL,
  attribue INTEGER NOT NULL,
  prolongation INTEGER NOT NULL,
  compte INTEGER NOT NULL,
  coupe INTEGER NOT NULL,
  releve INTEGER NOT NULL,
  bp INTEGER NOT NULL,
  bc INTEGER NOT NULL,
  bp90 INTEGER,
  bc90 INTEGER,
  xg_p REAL,
  xg_c REAL,
  tirs_p INTEGER,
  tirs_c INTEGER,
  cadres_p INTEGER,
  cadres_c INTEGER,
  corners_p INTEGER,
  corners_c INTEGER,
  jaunes_p INTEGER,
  jaunes_c INTEGER,
  rouges_p INTEGER,
  rouges_c INTEGER,
  fautes_p INTEGER,
  fautes_c INTEGER,
  occasions_p INTEGER,
  occasions_c INTEGER,
  possession_p REAL,
  f10_corners_p INTEGER,
  f10_corners_c INTEGER,
  f10_corners_n INTEGER,
  f10_tirs_p INTEGER,
  f10_tirs_c INTEGER,
  f10_tirs_n INTEGER,
  f10_cadres_p INTEGER,
  f10_cadres_c INTEGER,
  f10_cadres_n INTEGER,
  f5_1 INTEGER,
  f5_2 INTEGER,
  f5_3 INTEGER,
  f5_4 INTEGER,
  f5_5 INTEGER,
  s_bp_dom INTEGER,
  s_bc_dom INTEGER,
  s_n_dom INTEGER,
  s_bp_ext INTEGER,
  s_bc_ext INTEGER,
  s_n_ext INTEGER,
  s_en_saison INTEGER,
  g_saison INTEGER,
  g_bp_dom INTEGER,
  g_bc_dom INTEGER,
  g_n_dom INTEGER,
  g_bp_ext INTEGER,
  g_bc_ext INTEGER,
  g_n_ext INTEGER,
  PRIMARY KEY (rencontre, camp)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS league_day (
  league TEXT NOT NULL,
  date TEXT NOT NULL,
  l_source TEXT NOT NULL,
  l_n INTEGER NOT NULL,
  l_bd INTEGER NOT NULL,
  l_be INTEGER NOT NULL,
  l_xg_n INTEGER NOT NULL,
  l_xd REAL NOT NULL,
  l_xe REAL NOT NULL,
  l_cad_n INTEGER NOT NULL,
  l_cd INTEGER NOT NULL,
  l_ce INTEGER NOT NULL,
  c_saison INTEGER,
  c_n INTEGER NOT NULL,
  c_bd INTEGER NOT NULL,
  c_be INTEGER NOT NULL,
  PRIMARY KEY (league, date)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS player_day (
  joueur INTEGER NOT NULL,
  date TEXT NOT NULL,
  rencontre INTEGER NOT NULL,
  club INTEGER NOT NULL,
  camp INTEGER NOT NULL,
  joue INTEGER NOT NULL,
  titulaire INTEGER,
  entre INTEGER,
  poste INTEGER,
  minutes INTEGER,
  note INTEGER,
  buts INTEGER,
  passes_d INTEGER,
  tirs INTEGER,
  cadres INTEGER,
  xg INTEGER,
  xa INTEGER,
  xgnp INTEGER,
  xgot INTEGER,
  pc INTEGER,
  recup INTEGER,
  duels_g INTEGER,
  duels_t INTEGER,
  buts_evites INTEGER,
  buts_concedes INTEGER,
  jaunes INTEGER,
  rouges INTEGER,
  entre_min INTEGER,
  sorti_min INTEGER,
  csc INTEGER,
  a10_n INTEGER,
  a10_min INTEGER,
  a10_note_s INTEGER,
  a10_note_n INTEGER,
  a10_buts INTEGER,
  a10_xg INTEGER,
  PRIMARY KEY (joueur, date, rencontre)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS day_state (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
) WITHOUT ROWID;`,
  // Les faits d'un club dans le temps : la lecture « club par club » de la
  // nuit et de faitsEquipe. Aucun index sur player_day.rencontre (il coûterait
  // ~30 Mo) : la nuit balaie la table par tranches de joueurs quand une
  // rencontre disparaît ou change.
  'CREATE INDEX IF NOT EXISTS idx_team_day_club ON team_day(club, date);'
];

/**
 * LE BANC D'ESSAI (étape 19 du plan, 13/10/2026) : une ligne par rejeu, son
 * RÉSUMÉ seulement (les cases, leurs verdicts, les paris, la carte, la
 * reproduction du 23/09 ; quelques centaines de Ko) — jamais les lignes
 * détaillées (1,4 million par rejeu complet, que rien ne lit à l'écran ; elles
 * se refont en quelques minutes et s'exportent en JSON Lines). Écrite par le
 * banc seul (src/bench/depotBanc.js), sous le verrou d'actualisation : un
 * INSERT au lancement (fini_le, bilan et resume vides — un rejeu interrompu se
 * voit), un UPDATE à la fin, jamais deux, jamais sur une ligne finie.
 *   ou             'bac' (scripts/bench.mjs) ou 'serveur' (le bouton de l'appli) ;
 *   version_moteur le numéro de version du moteur rejoué, ou NULL (sans version) ;
 *   options        JSON : périodes, jeux de prix, marchés, bornes, graine, tirages, réglages, vues ;
 *   bilan          JSON : comptes, écartées, durées par partie, mémoire, plus long blocage, erreur ;
 *   resume         JSON : le résumé (src/bench/resume.js).
 */
const BENCH_DDL = [
  `CREATE TABLE IF NOT EXISTS bench_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lance_le TEXT NOT NULL,
  fini_le TEXT,
  ou TEXT NOT NULL,
  version_banc INTEGER NOT NULL,
  format_lignes INTEGER NOT NULL,
  empreinte_moteur TEXT NOT NULL,
  empreinte_code TEXT NOT NULL,
  version_moteur INTEGER,
  options TEXT NOT NULL,
  bilan TEXT,
  resume TEXT
);`
];

/**
 * LA VALEUR DE CHAQUE STATISTIQUE (étape 18 du plan, 13/10/2026) : fiabilité,
 * stabilisation, pouvoir prédictif, demi-vie et fenêtre conseillée de chaque
 * statistique d'équipe et de joueur, mesurées sur la table du jour J
 * (src/bench/statValue.js). Écrites par ce calcul seul, sous le verrou
 * d'actualisation (nom « valeur-des-stats » ; le script du bac, ou le serveur
 * au clic) : un INSERT dans stat_value_runs au lancement (un calcul
 * interrompu se voit), puis les lignes de stat_value et l'UPDATE du calcul
 * dans UNE transaction, jamais sur un calcul fini. Lues par la route
 * GET /api/bench/stat-value et par les étapes 27, 29, 30
 * (lireParametresStatistique). Quelques dizaines de lignes par calcul.
 *   stat_value_runs  ou : 'bac' | 'serveur' | 'essai' ; options et bilan en JSON ;
 *   stat_value       une ligne par (calcul, statistique, échelle, source) : les
 *                    mesures et leurs fourchettes en colonnes, tout le détail
 *                    (courbes, jugements, étiquettes « déjà vu ») en JSON.
 */
const STAT_VALUE_DDL = [
  `CREATE TABLE IF NOT EXISTS stat_value_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lance_le TEXT NOT NULL,
  fini_le TEXT,
  ou TEXT NOT NULL,
  version INTEGER NOT NULL,
  options TEXT NOT NULL,
  bilan TEXT
);`,
  `CREATE TABLE IF NOT EXISTS stat_value (
  calcul INTEGER NOT NULL,
  statistique TEXT NOT NULL,
  echelle TEXT NOT NULL,
  source TEXT NOT NULL,
  cible TEXT NOT NULL,
  fiabilite REAL,
  fiabilite_bas REAL,
  fiabilite_haut REAL,
  fiabilite_n INTEGER,
  fiabilite_10 REAL,
  stabilisation REAL,
  stabilisation_bas REAL,
  stabilisation_haut REAL,
  pouvoir REAL,
  pouvoir_bas REAL,
  pouvoir_haut REAL,
  pouvoir_n INTEGER,
  demi_vie REAL,
  demi_vie_bas REAL,
  demi_vie_haut REAL,
  fenetre_actuelle INTEGER NOT NULL,
  fenetre_conseillee INTEGER,
  fenetre_bas INTEGER,
  fenetre_haut INTEGER,
  verdict_fenetre TEXT NOT NULL,
  verdict TEXT,
  detail TEXT NOT NULL,
  PRIMARY KEY (calcul, statistique, echelle, source)
) WITHOUT ROWID;`
];

/**
 * LA CALIBRATION MENSUELLE (étape 20 du plan, 13/10/2026) : le bilan FIGÉ de
 * chaque mois écoulé — ce que le moteur avait annoncé (pronostics gelés,
 * engine_picks) face à ce qui s'est passé, tranche par tranche, par marché et
 * par championnat, la valeur de clôture des pronostics et des paris de Pierre
 * (src/data/calibration.js). Une ligne par mois, écrite UNE fois par le
 * serveur seul (étape « calibrationMensuelle » de l'actualisation, sous son
 * verrou), jamais réécrite : le déclencheur refuse tout UPDATE — un mois figé
 * reste comparable aux suivants, même si le calcul change (sa `version` le
 * dit). Le mois en cours n'y est jamais : il se calcule à la demande.
 *   bilan   JSON : le bilan complet (les deux lectures, première valeur et
 *           dernière avant le coup d'envoi ; les juges ; les comptes écartés) ;
 *   resume  JSON : ses chiffres clés, pour la liste des mois (sans relire
 *           chaque bilan).
 */
const CALIBRATION_DDL = [
  `CREATE TABLE IF NOT EXISTS calibration_monthly (
  mois TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  fige_le TEXT NOT NULL,
  du TEXT NOT NULL,
  au TEXT NOT NULL,
  pronostics INTEGER NOT NULL,
  paris INTEGER NOT NULL,
  resume TEXT NOT NULL,
  bilan TEXT NOT NULL
) WITHOUT ROWID;`,
  `CREATE TRIGGER IF NOT EXISTS calibration_monthly_jamais_reecrit BEFORE UPDATE ON calibration_monthly
BEGIN
  SELECT RAISE(ABORT, 'calibration_monthly : un mois figé ne se réécrit jamais');
END;`
];

/**
 * LA CARTE « OÙ PARIER » (étape 23 du plan, 22/10/2026) : championnat × marché, l'avantage du moteur jugé
 * par le juge de l'étape 16 (src/data/bettingMap.js). Une ligne par carte calculée (le 1er du mois, à un
 * nouveau rejeu du banc, à un changement de réglages), écrite UNE fois par le serveur seul (étape
 * « carteOuParier » de l'actualisation, sous son verrou ; le calcul a tourné dans un processus à part en
 * lecture seule), jamais réécrite (la base refuse un UPDATE) ; toutes gardées (~0,3 Mo chacune) : l'évolution
 * se relit, et les REGARDS de la mesure en direct se comptent dessus.
 *   mois             'AAAA-MM' (heure de Paris) du calcul ;
 *   raison           'premiere' | 'nouveau-banc' | 'reglages' | 'mensuelle' ;
 *   empreinte_*      le moteur mesuré (code + réglages ; réglages seuls) : une carte d'autres réglages ne
 *                    colore plus rien ;
 *   banc_*, k_banc   le rejeu du banc relu, son étiquette ('exact' | 'code-precedent' | 'k-insuffisant' |
 *                    'aucun') et son K' (le nombre de cases de SA carte) ;
 *   k_vivant, regards  le K de la mesure en direct (cases jugées) et ses regards (max(24, cartes + 1)) ;
 *   fenetre, resume, contenu   JSON : la fenêtre du direct, les comptes, les championnats et les cases.
 */
const BETTING_MAP_DDL = [
  `CREATE TABLE IF NOT EXISTS betting_map (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mois TEXT NOT NULL,
  calcule_le TEXT NOT NULL,
  raison TEXT NOT NULL,
  version_carte INTEGER NOT NULL,
  moteur_version INTEGER,
  empreinte_moteur TEXT NOT NULL,
  empreinte_reglages TEXT NOT NULL,
  banc_id INTEGER,
  banc_etiquette TEXT,
  k_banc INTEGER,
  k_vivant INTEGER NOT NULL,
  regards INTEGER NOT NULL,
  fenetre TEXT NOT NULL,
  resume TEXT NOT NULL,
  contenu TEXT NOT NULL
);`,
  'CREATE INDEX IF NOT EXISTS idx_betting_map_mois ON betting_map(mois, id);',
  `CREATE TRIGGER IF NOT EXISTS betting_map_jamais_reecrit BEFORE UPDATE ON betting_map
BEGIN
  SELECT RAISE(ABORT, 'betting_map : une carte calculée ne se réécrit jamais');
END;`
];

/**
 * CONNAÎTRE LE MARCHÉ (étape 22 du plan, 13/10/2026) : la justesse, la vitesse, les biais et la marge de
 * chaque bookmaker, et le meilleur moment pour parier de chaque championnat, mesurés sur les cotes
 * archivées (src/data/marketKnowledge.js). Écrites par le serveur seul (étape « connaitreMarche » de
 * l'actualisation, sous son verrou ; scripts/market-knowledge.mjs dans le bac), le calcul ayant tourné
 * dans un processus à part en lecture seule. Lues par les étapes 23 et 31 (lireConnaissanceDuMarche).
 *   market_knowledge_runs  une ligne par calcul : INSERT au lancement (fini_le vide : un calcul
 *                          interrompu se voit), `fini_le` posé dans la dernière transaction du rangement
 *                          — les lecteurs ne lisent que le dernier calcul FINI ; `empreinte` (JSON) : les
 *                          sources lues (rien de neuf : rien recalculé) ; `bilan`, `resume` (JSON) ;
 *   market_knowledge       le résumé chiffré du DERNIER calcul fini (les autres sont retirés par
 *                          tranches après lui) : une ligne par mesure × portée (« * » = tous les
 *                          championnats) × moment × livre × clé, avec son nombre de matchs `n`, sa
 *                          valeur, sa fourchette et le verdict du juge de l'étape 16 ; le détail en JSON.
 *                          Une table à rowid : le ménage retire par tranches (rowid IN … LIMIT).
 */
const MARKET_KNOWLEDGE_DDL = [
  `CREATE TABLE IF NOT EXISTS market_knowledge_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lance_le TEXT NOT NULL,
  fini_le TEXT,
  ou TEXT NOT NULL,
  version INTEGER NOT NULL,
  empreinte TEXT NOT NULL,
  bilan TEXT,
  resume TEXT
);`,
  `CREATE TABLE IF NOT EXISTS market_knowledge (
  calcul INTEGER NOT NULL,
  mesure TEXT NOT NULL,
  portee TEXT NOT NULL,
  moment TEXT NOT NULL,
  livre TEXT NOT NULL,
  cle TEXT NOT NULL,
  n INTEGER NOT NULL,
  valeur REAL,
  bas REAL,
  haut REAL,
  verdict TEXT,
  detail TEXT NOT NULL,
  PRIMARY KEY (calcul, mesure, portee, moment, livre, cle)
);`
];

/**
 * L'INDICE DE FORCE DES ÉQUIPES (étape 29 du plan, 14/10/2026 ; data/db/teamStrength.js) : pour chaque club
 * et chaque jour où il joue, sa force « avant ce jour » (rien du jour même ni d'après), et sa ligne ACTUELLE
 * (actuel = 1 ; jour = le premier jour où elle vaut, le lendemain du dernier jour pris en compte), au total,
 * à domicile et à l'extérieur (lieu). Clubs par le NUMÉRO de leur identifiant FotMob, jamais par leur nom ;
 * league = son championnat ce jour-là. Entiers : valeurs par match ×100, note (force, buts d'écart attendus
 * face à une équipe moyenne du championnat) ×1000, percentiles 0-100 dans le championnat (plus haut = mieux,
 * même pour ce qu'on concède). formule : 'xg', ou 'sans-xg' (le repli sur les buts et les tirs). Table
 * DÉRIVÉE, refaite en quelques minutes ; écrite par le serveur seul (étape « indiceForce » de
 * l'actualisation ; scripts/team-strength.mjs dans le bac), sous le verrou de la passe. L'état (version,
 * réglages, empreinte des rencontres, bilan, mesure au banc) vit dans team_strength_state.
 */
const TEAM_STRENGTH_DDL = [
  `CREATE TABLE IF NOT EXISTS team_strength (
  club INTEGER NOT NULL,
  jour TEXT NOT NULL,
  lieu TEXT NOT NULL,
  actuel INTEGER NOT NULL,
  league TEXT NOT NULL,
  saison INTEGER NOT NULL,
  formule TEXT,
  n INTEGER,
  n_xg INTEGER,
  force INTEGER,
  rang INTEGER,
  equipes INTEGER,
  pct_force INTEGER,
  xg_p INTEGER,
  xg_c INTEGER,
  tirs_p INTEGER,
  tirs_c INTEGER,
  cadres_p INTEGER,
  cadres_c INTEGER,
  occasions_p INTEGER,
  occasions_c INTEGER,
  buts_p INTEGER,
  buts_c INTEGER,
  corners_p INTEGER,
  corners_c INTEGER,
  possession INTEGER,
  pct_xg_p INTEGER,
  pct_xg_c INTEGER,
  pct_tirs_p INTEGER,
  pct_tirs_c INTEGER,
  pct_cadres_p INTEGER,
  pct_cadres_c INTEGER,
  pct_occasions_p INTEGER,
  pct_occasions_c INTEGER,
  pct_buts_p INTEGER,
  pct_buts_c INTEGER,
  pct_corners_p INTEGER,
  pct_corners_c INTEGER,
  pct_possession INTEGER,
  PRIMARY KEY (club, jour, lieu)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS team_strength_state (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
) WITHOUT ROWID;`,
  // Les lignes d'un championnat à partir d'un jour (la nuit les réécrit) ; ses lignes actuelles (l'écran).
  'CREATE INDEX IF NOT EXISTS idx_team_strength_ligue ON team_strength(league, jour);',
  'CREATE INDEX IF NOT EXISTS idx_team_strength_actuel ON team_strength(league, lieu) WHERE actuel = 1;'
];

/**
 * LES FORCES DE BUTS (étape 27 du plan, 21/10/2026) : ce que le modèle de buts unique (core/engine/goalModel.js)
 * lit de chaque club et de chaque championnat, « avant le jour J ». Tables DÉRIVÉES de la table du jour J, refaites
 * en quelques secondes ; écrites par le serveur seul (étape « forcesButs » de l'actualisation ;
 * scripts/forces-buts.mjs dans le bac), sous le verrou de la passe ; calculées dans un processus à part en lecture
 * seule (data/db/forcesButs.js).
 *   forces_buts         l'état d'un club APRÈS ses matchs du jour `jour` (huit sommes pondérées dans le temps, n,
 *                       nx, dernier championnat) : il vaut pour tout jour > `jour` ; `reglages` = empreinteDesForces
 *                       (version des forces, demi-vies, remise à zéro) ; `club` = numéro FotMob ;
 *   forces_buts_ligues  les sommes QUOTIDIENNES d'un championnat à la 90e minute (matchs qui comptent au
 *                       classement, ni attribués ; xG retirés d'un match prolongé) ;
 *   forces_buts_state   version, empreintes servies, empreinte des rencontres, jusqua, calcule_le, bilan, en_cours,
 *                       controle.
 * Tant que `en_cours` est posé (rangement interrompu), le lecteur du moteur les ignore.
 */
const FORCES_BUTS_DDL = [
  `CREATE TABLE IF NOT EXISTS forces_buts (
  reglages TEXT NOT NULL,
  club INTEGER NOT NULL,
  jour TEXT NOT NULL,
  ligue TEXT,
  n INTEGER NOT NULL,
  nx INTEGER NOT NULL,
  sa REAL NOT NULL,
  wa REAL NOT NULL,
  sd REAL NOT NULL,
  wd REAL NOT NULL,
  sga REAL NOT NULL,
  wga REAL NOT NULL,
  sgd REAL NOT NULL,
  wgd REAL NOT NULL,
  PRIMARY KEY (reglages, club, jour)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS forces_buts_ligues (
  league TEXT NOT NULL,
  jour TEXT NOT NULL,
  saison INTEGER NOT NULL,
  n INTEGER NOT NULL,
  bd INTEGER NOT NULL,
  be INTEGER NOT NULL,
  nx INTEGER NOT NULL,
  xd REAL NOT NULL,
  xe REAL NOT NULL,
  PRIMARY KEY (league, jour)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS forces_buts_state (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
) WITHOUT ROWID;`
];

/**
 * LES FICHES DES JOUEURS (étape 30 du plan, 22/10/2026 ; data/db/playerRatings.js) : ce qu'on sait de chaque joueur
 * et de l'équipe habituelle de chaque club « au lendemain du dernier jour de la table du jour J » — rien du jour
 * même ni d'après. Tables DÉRIVÉES de la table du jour J, refaites en ~1 min ; écrites par le serveur seul (étape
 * « fichesJoueurs » de l'actualisation ; scripts/player-ratings.mjs dans le bac), sous le verrou de la passe ;
 * calculées dans un processus à part en lecture seule. JAMAIS lues par le moteur (règle de Pierre) : la page du
 * match (lineupContext.js, force du onze) et l'écran de l'étape 31.
 *   player_ratings        une ligne par joueur (numéro FotMob, jamais 0) : jour (1er jour où la fiche vaut),
 *                         poste dominant (1 gardien … 4 attaquant), minutes, `etablie` (≥ 270 min), `formule`
 *                         ('xg' ou 'tirs', le repli sans xG), `facteur` du championnat (×1000) ; les composantes
 *                         par 90 min rétrécies et corrigées (×1000 ; la note FotMob par apparition) ; les poids de
 *                         leur histoire (matchs de 90 min ×100) ; les APPORTS offensif et défensif (buts par 90 au-
 *                         dessus de la moyenne du poste, ×1000) et leurs percentiles dans championnat × poste ; la
 *                         courbe (JSON, 20 derniers points) ; l'empreinte des réglages ;
 *   player_ratings_teams  une ligne par club : l'équipe habituelle (JSON [[joueur, part ×1000, part gardien ×1000,
 *                         ligne]]), les moyennes offensives de chaque ligne dans son championnat (titulaires
 *                         inconnus), ses apports habituels, son gardien habituel ;
 *   player_ratings_state  version, réglages, empreinte, jusqua, calcule_le, en_cours, bilan, contrôle, mesure à
 *                         blanc, banc.
 */
const PLAYER_RATINGS_DDL = [
  `CREATE TABLE IF NOT EXISTS player_ratings (
  joueur INTEGER PRIMARY KEY,
  jour TEXT NOT NULL,
  dernier_match TEXT,
  club INTEGER,
  league TEXT,
  poste INTEGER,
  part_poste INTEGER,
  apparitions INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  etablie INTEGER NOT NULL,
  formule TEXT NOT NULL,
  facteur INTEGER NOT NULL,
  xgnp INTEGER,
  xa INTEGER,
  xgot INTEGER,
  tirs INTEGER,
  pc INTEGER,
  recup INTEGER,
  duels INTEGER,
  xga INTEGER,
  note INTEGER,
  buts_evites INTEGER,
  w_xg INTEGER,
  w_tirs INTEGER,
  w_def INTEGER,
  w_xga INTEGER,
  w_note INTEGER,
  w_gardien INTEGER,
  apport_off INTEGER NOT NULL,
  apport_def INTEGER,
  pct_off INTEGER,
  pct_def INTEGER,
  courbe TEXT,
  reglages TEXT NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS player_ratings_teams (
  club INTEGER PRIMARY KEY,
  jour TEXT NOT NULL,
  league TEXT,
  feuilles INTEGER NOT NULL,
  habituels TEXT NOT NULL,
  moy_off TEXT NOT NULL,
  hab_off INTEGER,
  hab_def INTEGER,
  gardien INTEGER,
  reglages TEXT NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS player_ratings_state (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
) WITHOUT ROWID;`,
  // Les fiches d'un club (l'écran de l'étape 31) ; celles d'un championnat × poste (percentiles, écran).
  'CREATE INDEX IF NOT EXISTS idx_player_ratings_club ON player_ratings(club);',
  'CREATE INDEX IF NOT EXISTS idx_player_ratings_ligue ON player_ratings(league, poste);'
];

/**
 * LES STYLES DE JEU (étape 37 du plan, 22/10/2026 ; data/db/teamStyle.js) : le style de chaque club au 1er de chaque
 * mois et au lendemain de son dernier match, et celui de chaque entraîneur. Tables DÉRIVÉES de `matches` et
 * `team_stats` (FotMob), refaites en quelques secondes ; écrites par le serveur seul (étape « stylesDeJeu » de
 * l'actualisation ; scripts/team-style.mjs dans le bac), sous le verrou de la passe ; calculées dans un processus à
 * part en lecture seule. JAMAIS lues par le moteur : la page de l'équipe et la page du match (explication seulement).
 *   team_style_matches  le CACHE de la lecture incrémentale : les ingrédients de chaque camp de chaque rencontre
 *                       (possession, passes, longs ballons, centres, passes dans le dernier tiers ; tirs hors
 *                       penalties de la carte des tirs, par situation ; entraîneur, nom et identifiant) et la
 *                       signature de la rencontre (`sig`) : seules les rencontres dont la signature change sont
 *                       relues ;
 *   team_style          un club × un jour (le 1er du mois, ou l'actuel : `actuel` = 1) : son style, sa seconde
 *                       tendance, ses chiffres (taux bruts, z face à son championnat, scores), ceux de son championnat
 *                       (l_*), son entraîneur (clé) et le nombre de ses matchs dans la fenêtre ;
 *   coach_style         un entraîneur (clé : « id:… », « nom:… », ou « nom:…|club:… » pour un homonyme) à l'instantané
 *                       actuel : son style sur ses 20 derniers matchs de championnat, ses clubs (JSON) ;
 *   team_style_state    version, réglages, jusqua, jour_actuel, calcule_le, en_cours, bilan, contrôle.
 */
const TEAM_STYLE_DDL = [
  `CREATE TABLE IF NOT EXISTS team_style_matches (
  match_key TEXT NOT NULL,
  camp INTEGER NOT NULL,
  club INTEGER NOT NULL,
  adversaire INTEGER NOT NULL,
  date TEXT NOT NULL,
  league TEXT NOT NULL,
  coupe INTEGER NOT NULL,
  sig TEXT NOT NULL,
  coach TEXT,
  coach_id INTEGER,
  poss REAL,
  passes INTEGER,
  longs INTEGER,
  centres INTEGER,
  tiers INTEGER,
  carte INTEGER NOT NULL,
  tirs INTEGER,
  contre INTEGER,
  corner INTEGER,
  coup_franc INTEGER,
  touche INTEGER,
  autres INTEGER,
  PRIMARY KEY (match_key, camp)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS team_style (
  club INTEGER NOT NULL,
  jour TEXT NOT NULL,
  actuel INTEGER NOT NULL,
  league TEXT NOT NULL,
  n INTEGER NOT NULL,
  n_carte INTEGER NOT NULL,
  n_saison INTEGER,
  dernier_match TEXT,
  style TEXT NOT NULL,
  second TEXT,
  provisoire INTEGER NOT NULL,
  entraineur TEXT,
  sous_lui INTEGER,
  poss REAL,
  longs REAL,
  longs_match REAL,
  centres REAL,
  tiers REAL,
  contre REAL,
  cpa REAL,
  corner REAL,
  coup_franc REAL,
  tirs INTEGER,
  z_poss REAL,
  z_longs REAL,
  z_centres REAL,
  z_tiers REAL,
  z_contre REAL,
  z_cpa REAL,
  s_possession REAL,
  s_direct REAL,
  s_contre REAL,
  s_cpa REAL,
  l_poss REAL,
  l_longs REAL,
  l_centres REAL,
  l_tiers REAL,
  l_contre REAL,
  l_cpa REAL,
  l_corner REAL,
  l_coup_franc REAL,
  l_equipes INTEGER,
  reglages TEXT NOT NULL,
  PRIMARY KEY (club, jour)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS coach_style (
  entraineur TEXT NOT NULL,
  jour TEXT NOT NULL,
  nom TEXT,
  coach_id INTEGER,
  homonyme INTEGER NOT NULL,
  club INTEGER,
  clubs TEXT,
  n INTEGER NOT NULL,
  n_carte INTEGER NOT NULL,
  style TEXT NOT NULL,
  second TEXT,
  provisoire INTEGER NOT NULL,
  poss REAL,
  longs REAL,
  centres REAL,
  tiers REAL,
  contre REAL,
  cpa REAL,
  z_poss REAL,
  z_longs REAL,
  z_centres REAL,
  z_tiers REAL,
  z_contre REAL,
  z_cpa REAL,
  s_possession REAL,
  s_direct REAL,
  s_contre REAL,
  s_cpa REAL,
  reglages TEXT NOT NULL,
  PRIMARY KEY (entraineur, jour)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS team_style_state (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
) WITHOUT ROWID;`,
  // Le style actuel d'un club (la page de l'équipe, la page du match) ; le cache d'un club (depuis quand l'entraîneur).
  'CREATE INDEX IF NOT EXISTS idx_team_style_actuel ON team_style(club) WHERE actuel = 1;',
  'CREATE INDEX IF NOT EXISTS idx_team_style_matches_club ON team_style_matches(club, date);'
];

/**
 * LA SIMULATION COMPLÈTE (étape 28 du plan, 27/10/2026 ; data/simulation/) : le déroulé simulé des rencontres des 48
 * prochaines heures, les fins de saison des championnats et l'enjeu de chaque rencontre des 14 prochains jours. Tables
 * DÉRIVÉES, écrites par le serveur seul (étapes « simulationSaisons » et « simulationMatchs » de l'actualisation),
 * sous le verrou de la passe, par tranches de 250 ; calculées dans des processus à part (les saisons en lecture seule,
 * les matchs sans aucune base). JAMAIS lues par le moteur : hors de son empreinte, rien dans engine-config.json.
 *   simulation_matchs  une ligne par rencontre, rôle (service | candidate) et nuit : entrées (grille, λ, μ, ρ, 1N2
 *                      affiché), graine, table jointe et marchés de déroulé (NULL = entrées seules : la grille de
 *                      l'ancien modèle n'est jamais tirée) ; apres_coup_d_envoi = 1 : gardée, comptée, ÉCARTÉE du
 *                      jugement ;
 *   saisons_etat       une ligne par championnat et par nuit : calculé ou non, et pourquoi ;
 *   saisons_simulees   la probabilité de chaque famille de zones, par club, table, loi (forces | table) et nuit ;
 *   enjeux_rencontres  l'enjeu d'une rencontre par loi, FIGÉ avant son coup d'envoi (jamais réécrit ensuite) ;
 *   simulation_state   les interrupteurs de l'affichage, les nuits en cours et finies, le jugement, le contrôle.
 * Identifiants : le numéro FotMob en texte (« 8456 »), jamais un nom.
 */
const SIMULATION_DDL = [
  `CREATE TABLE IF NOT EXISTS simulation_matchs (
  fixture_key TEXT NOT NULL, role TEXT NOT NULL, calcule_le TEXT NOT NULL, version INTEGER NOT NULL,
  grille TEXT NOT NULL, engine_version INTEGER, candidate_hash TEXT,
  match_id TEXT, league TEXT, date TEXT NOT NULL, kickoff TEXT, kickoff_connu INTEGER NOT NULL DEFAULT 1,
  home_id TEXT, away_id TEXT, home_name TEXT, away_name TEXT,
  lambda REAL NOT NULL, mu REAL NOT NULL, rho REAL NOT NULL, fair TEXT, odds_source TEXT, odds_at TEXT,
  graine INTEGER, n INTEGER, table_jointe BLOB, marches TEXT, masse_non_couverte REAL,
  apres_coup_d_envoi INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fixture_key, role, calcule_le)) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS saisons_etat (
  league TEXT NOT NULL, calcule_le TEXT NOT NULL, season TEXT, tables TEXT, complet INTEGER NOT NULL, raison TEXT,
  restants INTEGER, a_dater INTEGER, table_relevee_le TEXT, forces_empreinte TEXT, forces_a_jour REAL, version INTEGER NOT NULL,
  graine INTEGER, n INTEGER, duree_ms INTEGER, PRIMARY KEY (league, calcule_le)) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS saisons_simulees (
  league TEXT NOT NULL, season TEXT NOT NULL, table_name TEXT NOT NULL, team_id TEXT NOT NULL, calcule_le TEXT NOT NULL,
  loi TEXT NOT NULL, famille TEXT NOT NULL, probabilite REAL NOT NULL, unanime INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (league, season, table_name, team_id, calcule_le, loi, famille)) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS enjeux_rencontres (
  league TEXT NOT NULL, date TEXT NOT NULL, home_id TEXT NOT NULL, away_id TEXT NOT NULL, loi TEXT NOT NULL,
  match_id TEXT, kickoff TEXT, calcule_le TEXT NOT NULL, enjeu_dom REAL, enjeu_ext REAL, categorie TEXT NOT NULL,
  detail TEXT, version INTEGER NOT NULL, PRIMARY KEY (league, date, home_id, away_id, loi)) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS simulation_state (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;`,
  'CREATE INDEX IF NOT EXISTS idx_simulation_matchs_date ON simulation_matchs(date);',
  'CREATE INDEX IF NOT EXISTS idx_enjeux_rencontres_date ON enjeux_rencontres(date);'
];

/**
 * LA BOUCLE DE CORRECTION (étape 26 du plan, 27/10/2026 ; data/correction/) : le tri mensuel « malchance ou vrai
 * défaut », les propositions de correction, leur journal et le résumé du mois en mots. Écrites par le SERVEUR seul,
 * par un seul module (data/correction/depotCorrections.js), sous le verrou de la passe ou dans une route ; JAMAIS
 * lues par le moteur (hors de son empreinte, rien dans engine-config.json).
 *   correction_tri             le tri figé d'un mois, par FORME du tri (clé mois + version : une forme corrigée
 *                              s'ajoute, la lecture prend la plus haute) : la lignée jugée, le résumé, les 22 cases,
 *                              le détail par régime et les SOMMES PAR MATCH de chaque case (rangées en dernier : la
 *                              fenêtre des mois suivants les relit) — jamais réécrit ni effacé ;
 *   correction_propositions    une proposition et son état (le contenu — réglage, valeurs, déclaration, version
 *                              d'où elle part — ne change jamais ; aucune ne s'efface) ;
 *   correction_journal         le journal, ajout seulement (jamais réécrit, jamais effacé) ;
 *   correction_resumes         le résumé du mois en mots, par mois et forme du tri — jamais réécrit ni effacé ;
 *   correction_resumes_essais  les essais ratés d'un résumé — ajout seulement.
 */
const CORRECTION_DDL = [
  `CREATE TABLE IF NOT EXISTS correction_tri (
  mois TEXT NOT NULL,
  version INTEGER NOT NULL,
  calcule_le TEXT NOT NULL,
  lignee TEXT NOT NULL,
  regards INTEGER NOT NULL,
  resume TEXT NOT NULL,
  cases TEXT NOT NULL,
  regimes TEXT NOT NULL,
  sommes TEXT NOT NULL,
  PRIMARY KEY (mois, version)
);`,
  `CREATE TRIGGER IF NOT EXISTS correction_tri_jamais_reecrit BEFORE UPDATE ON correction_tri
BEGIN
  SELECT RAISE(ABORT, 'correction_tri : un tri figé ne se réécrit jamais');
END;`,
  `CREATE TRIGGER IF NOT EXISTS correction_tri_jamais_efface BEFORE DELETE ON correction_tri
BEGIN
  SELECT RAISE(ABORT, 'correction_tri : un tri figé ne s’efface jamais');
END;`,
  `CREATE TABLE IF NOT EXISTS correction_propositions (
  id TEXT PRIMARY KEY,
  cree_le TEXT NOT NULL,
  source TEXT NOT NULL,
  etat TEXT NOT NULL,
  etat_le TEXT NOT NULL,
  levier TEXT NOT NULL,
  avant TEXT NOT NULL,
  apres TEXT NOT NULL,
  marches TEXT NOT NULL,
  declaration TEXT NOT NULL,
  base TEXT NOT NULL,
  tri_mois TEXT,
  tri_version INTEGER,
  cas TEXT,
  cible TEXT,
  banc TEXT,
  essai TEXT,
  version_adoptee INTEGER,
  rang_file INTEGER,
  maj_le TEXT NOT NULL
) WITHOUT ROWID;`,
  `CREATE TRIGGER IF NOT EXISTS correction_propositions_contenu_fige BEFORE UPDATE OF id, cree_le, source, levier, avant, apres, marches, declaration, base, tri_mois, tri_version, cas, cible ON correction_propositions
BEGIN
  SELECT RAISE(ABORT, 'correction_propositions : le contenu d’une proposition ne change jamais (seuls son état et son suivi avancent)');
END;`,
  `CREATE TRIGGER IF NOT EXISTS correction_propositions_jamais_effacee BEFORE DELETE ON correction_propositions
BEGIN
  SELECT RAISE(ABORT, 'correction_propositions : une proposition ne s’efface jamais');
END;`,
  `CREATE TABLE IF NOT EXISTS correction_journal (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  le TEXT NOT NULL,
  proposition TEXT,
  evenement TEXT NOT NULL,
  source TEXT NOT NULL,
  phrase TEXT NOT NULL,
  details TEXT NOT NULL
);`,
  `CREATE TRIGGER IF NOT EXISTS correction_journal_jamais_reecrit BEFORE UPDATE ON correction_journal
BEGIN
  SELECT RAISE(ABORT, 'correction_journal : le journal ne se réécrit jamais');
END;`,
  `CREATE TRIGGER IF NOT EXISTS correction_journal_jamais_efface BEFORE DELETE ON correction_journal
BEGIN
  SELECT RAISE(ABORT, 'correction_journal : le journal ne s’efface jamais');
END;`,
  `CREATE TABLE IF NOT EXISTS correction_resumes (
  mois TEXT NOT NULL,
  version INTEGER NOT NULL,
  ecrit_le TEXT NOT NULL,
  modele TEXT,
  mode TEXT,
  texte TEXT,
  fiche TEXT NOT NULL,
  garde TEXT,
  usage TEXT,
  cout_usd REAL,
  essai INTEGER NOT NULL,
  sans_appel INTEGER NOT NULL DEFAULT 0,
  raison TEXT,
  PRIMARY KEY (mois, version)
) WITHOUT ROWID;`,
  `CREATE TRIGGER IF NOT EXISTS correction_resumes_jamais_reecrit BEFORE UPDATE ON correction_resumes
BEGIN
  SELECT RAISE(ABORT, 'correction_resumes : un résumé écrit ne se réécrit jamais');
END;`,
  `CREATE TRIGGER IF NOT EXISTS correction_resumes_jamais_efface BEFORE DELETE ON correction_resumes
BEGIN
  SELECT RAISE(ABORT, 'correction_resumes : un résumé écrit ne s’efface jamais');
END;`,
  `CREATE TABLE IF NOT EXISTS correction_resumes_essais (
  mois TEXT NOT NULL,
  version INTEGER NOT NULL,
  le TEXT NOT NULL,
  type TEXT NOT NULL,
  raison TEXT,
  tokens INTEGER,
  PRIMARY KEY (mois, version, le)
) WITHOUT ROWID;`,
  `CREATE TRIGGER IF NOT EXISTS correction_resumes_essais_jamais_reecrit BEFORE UPDATE ON correction_resumes_essais
BEGIN
  SELECT RAISE(ABORT, 'correction_resumes_essais : un essai noté ne se réécrit jamais');
END;`,
  `CREATE TRIGGER IF NOT EXISTS correction_resumes_essais_jamais_efface BEFORE DELETE ON correction_resumes_essais
BEGIN
  SELECT RAISE(ABORT, 'correction_resumes_essais : un essai noté ne s’efface jamais');
END;`,
  'CREATE INDEX IF NOT EXISTS idx_correction_propositions_etat ON correction_propositions(etat);',
  'CREATE INDEX IF NOT EXISTS idx_correction_journal_proposition ON correction_journal(proposition);'
];

/**
 * LE CONTEXTE DU MATCH (étape 32 du plan, lot 1a, 29/10/2026 ; data/contexte/ et data/db/refereeRead.js) : la fiche de
 * contexte de chaque match des 14 prochains jours, l'archive d'avant-match FotMob, les arbitres au jour de la nuit.
 * Écrites par le SERVEUR seul — l'étape « contexteDuMatch » de la passe, sous son verrou, par tranches ; l'archive
 * d'avant-match par upsertUpcomingLineup, au moment où la page est lue —, calculées dans un processus à part en lecture
 * seule ; JAMAIS lues par le moteur (hors de son empreinte). Clubs : le NUMÉRO FotMob (8456), jamais un nom.
 *   contexte_rencontres   le CACHE incrémental de la nuit : pour chaque rencontre du registre du jour J, ce que la page
 *                         d'avant-match publie (coup d'envoi, stade, pelouse, arbitre) et les penalties marqués ; seules
 *                         les rencontres dont la signature change sont relues (constat 11 de la critique) ;
 *   contexte_fiches       la fiche d'un match (date, clubs), réécrite chaque nuit tant que son coup d'envoi n'est pas
 *                         passé (heure inconnue : tant que sa date est après le jour de la nuit), JAMAIS ensuite : c'est
 *                         l'archive de la fiche ; jamais élaguée quand le match a été joué (constat 8 ; match_key : la
 *                         rencontre jouée qui lui correspond, rattachée par la nuit) ; table à rowid ;
 *   contexte_avant_match  l'avant-match FotMob (météo PRÉVUE, stade, pelouse, arbitre désigné : une liste blanche), écrit
 *                         quand la page est lue AVANT le coup d'envoi ; la dernière lecture d'avant gagne ; une lecture
 *                         d'après ou une relecture ne le touche jamais (constat 5) ; jamais élagué ;
 *   contexte_arbitres     les arbitres au jour de la nuit (moyennes recalculées depuis le magasin, indices) ;
 *   contexte_etat         la nuit, ses comptes, les moyennes des championnats, le contrôle anti-fuite.
 * Chaque entrée commence par son ordre (aucun commentaire devant : openDb crée d'abord les « CREATE TABLE »).
 */
const CONTEXTE_DDL = [
  `CREATE TABLE IF NOT EXISTS contexte_rencontres (
  match_key TEXT PRIMARY KEY,
  sig TEXT NOT NULL,
  kickoff TEXT,
  stade TEXT,
  surface TEXT,
  arbitre_nom TEXT,
  arbitre_pays TEXT,
  penalties INTEGER,
  version INTEGER NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS contexte_fiches (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  home_id INTEGER NOT NULL,
  away_id INTEGER NOT NULL,
  league TEXT,
  match_id TEXT,
  home_name TEXT,
  away_name TEXT,
  kickoff TEXT,
  kickoff_connu INTEGER NOT NULL DEFAULT 0,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL,
  apres_coup_d_envoi INTEGER NOT NULL DEFAULT 0,
  facteurs TEXT NOT NULL,
  match_key TEXT,
  UNIQUE (date, home_id, away_id)
);`,
  `CREATE TABLE IF NOT EXISTS contexte_avant_match (
  id INTEGER PRIMARY KEY,
  fotmob_id TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  kickoff TEXT NOT NULL,
  league TEXT,
  home_id INTEGER,
  away_id INTEGER,
  releve_le TEXT NOT NULL,
  avant_match TEXT NOT NULL,
  version INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS contexte_arbitres (
  cle TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  pays TEXT,
  matchs INTEGER NOT NULL,
  matchs_cartons INTEGER NOT NULL,
  jaunes INTEGER,
  rouges INTEGER,
  matchs_fautes INTEGER NOT NULL,
  fautes INTEGER,
  matchs_deroule INTEGER NOT NULL,
  penalties INTEGER,
  matchs_buts INTEGER NOT NULL,
  buts90 INTEGER,
  buts_attendus REAL,
  pen_attendus REAL,
  indice_buts REAL,
  indice_penalties REAL,
  premier TEXT,
  dernier TEXT,
  ligues TEXT,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS contexte_etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;`,
  'CREATE INDEX IF NOT EXISTS idx_contexte_fiches_kickoff ON contexte_fiches(kickoff);',
  'CREATE INDEX IF NOT EXISTS idx_contexte_avant_match_date ON contexte_avant_match(date);'
];

/**
 * Étape 33 du plan (cartons et corners, lot 1a, 02/11/2026) — data/cartons/ ; le serveur seul écrit (la nuit, lot 1b),
 * jamais un JSON sous OneDrive :
 *   cartons_rencontres  le cache incrémental : par rencontre du registre, les cartons de son déroulé (par camp : jaunes,
 *                       deuxièmes jaunes, rouges, inconnus, hors terrain, après la 90e, remplacements, et les comptes
 *                       joueur par joueur — convention C de Pierre, conventions 1 et 3 mesurées), sa ligne d'équipe
 *                       (team_stats ; NULL = absente), son statut (sans la garde du jour J), l'arbitre (nom et pays,
 *                       jamais ses moyennes FotMob), la raison FotMob ; ~140 octets par ligne : sans rowid ;
 *   cartons_equipes     ce que chaque équipe prend et fait prendre au jour de la nuit (rapports ramenés vers 1) ;
 *   cartons_arbitres    les sommes de chaque arbitre au jour de la nuit (cartons réels, attendus par les équipes, indice z ;
 *                       jamais un multiplicateur : critique de l'étape 33, constat 13) ;
 *   cartons_etat        la nuit, les moyennes des compétitions, les couvertures, le contrôle anti-fuite.
 * Aucun index (un DDL bon marché sur la vraie base). Chaque entrée commence par son ordre (aucun commentaire devant).
 */
const CARTONS_DDL = [
  `CREATE TABLE IF NOT EXISTS cartons_rencontres (
  match_key TEXT PRIMARY KEY,
  sig TEXT NOT NULL,
  present INTEGER NOT NULL,
  complet INTEGER NOT NULL,
  j_dom INTEGER, jr_dom INTEGER, r_dom INTEGER, inc_dom INTEGER, hors_dom INTEGER, a90_dom INTEGER, rempl_dom INTEGER, c_dom INTEGER, un_dom INTEGER, trois_dom INTEGER,
  j_ext INTEGER, jr_ext INTEGER, r_ext INTEGER, inc_ext INTEGER, hors_ext INTEGER, a90_ext INTEGER, rempl_ext INTEGER, c_ext INTEGER, un_ext INTEGER, trois_ext INTEGER,
  ligne_j_dom INTEGER, ligne_j_ext INTEGER, ligne_r_dom INTEGER, ligne_r_ext INTEGER,
  statut TEXT NOT NULL,
  arbitre_nom TEXT,
  arbitre_pays TEXT,
  raison TEXT,
  attribue INTEGER NOT NULL,
  version INTEGER NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS cartons_equipes (
  club INTEGER PRIMARY KEY,
  n INTEGER NOT NULL,
  pris REAL,
  provoques REAL,
  rho REAL,
  pi REAL,
  dernier TEXT,
  league TEXT,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS cartons_arbitres (
  cle TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  pays TEXT,
  matchs INTEGER NOT NULL,
  observes INTEGER,
  attendus REAL,
  indice REAL,
  premier TEXT,
  dernier TEXT,
  ligues TEXT,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS cartons_etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;`
];

/**
 * Étape 34 du plan (lot 1a, 03/11/2026) : LES CHIFFRES DES JOUEURS, À BLANC (server/src/data/joueurs/). Ajout pur : des
 * tables neuves, écrites par le serveur seul (la nuit et l'enregistreur d'avant-match, lot 1b), jamais un JSON sous
 * OneDrive ; aucun fichier du moteur ne les lit.
 *   joueurs_fiches       l'état de chaque joueur au lendemain du dernier jour joué (numéro FotMob après people_merges) :
 *                        sommes amorties des cinq signaux, penalties par club, minutes, banc ; réécrites chaque nuit ;
 *   joueurs_matchs       la base de chaque match à venir (buts, tirs cadrés et cartons attendus — « cartes_* » — des deux équipes) et ses
 *                        sources ; sans rowid ;
 *   joueurs_avant_match  l'ARCHIVE d'avant-match : une ligne par match et par état de la compo (« publiee » ou
 *                        « derniere-alignee »), écrite avant le coup d'envoi et jamais après ; ~1,8 Ko par ligne : sans rowid ;
 *   joueurs_etat         la nuit, les repères des postes, le contrôle anti-fuite, les comptes, l'enregistreur.
 * Aucun index. Chaque entrée commence par son ordre (aucun commentaire devant).
 */
const JOUEURS_DDL = [
  `CREATE TABLE IF NOT EXISTS joueurs_fiches (
  joueur INTEGER PRIMARY KEY,
  club INTEGER,
  poste INTEGER,
  derniere TEXT NOT NULL,
  apparitions INTEGER NOT NULL,
  np_x REAL, np_e REAL, pen_x REAL, pen_e REAL, sot_x REAL, sot_e REAL, av_x REAL, av_e REAL, xa_x REAL, xa_e REAL,
  pen_club INTEGER,
  tit_min REAL, tit_n REAL, entre_min REAL, entre_n REAL, banc_n REAL, banc_entrees REAL,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS joueurs_matchs (
  rencontre TEXT PRIMARY KEY,
  jour TEXT NOT NULL,
  kickoff TEXT,
  league TEXT,
  home INTEGER NOT NULL,
  away INTEGER NOT NULL,
  lambda_dom REAL, lambda_ext REAL, cadres_dom REAL, cadres_ext REAL, cartes_dom REAL, cartes_ext REAL,
  sources TEXT NOT NULL,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS joueurs_avant_match (
  rencontre TEXT NOT NULL,
  etat TEXT NOT NULL,
  kickoff TEXT NOT NULL,
  compo_lue_le TEXT,
  ecrit_le TEXT NOT NULL,
  base TEXT NOT NULL,
  joueurs TEXT NOT NULL,
  version INTEGER NOT NULL,
  PRIMARY KEY (rencontre, etat)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS joueurs_etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;`
];

/**
 * Étape 38 (lot 1a, 03-04/11/2026 ; ajout PUR, règle du gel) : la combinaison, la confiance et le seuil de value À BLANC
 * (data/combinaison/), hors de l'empreinte du moteur — rien ici n'est lu par l'empreinte ni par la fermeture des imports :
 *   combinaison_avant_match  une ligne par révision gelée (engine_picks, et la candidate en essai) : ingrédients, degrés,
 *                            étiquette (« sur » / « fragile »), ce qui manque, classe de seuil, régime de l'ancre, P_M et
 *                            P_comb (= P_M tant que la note ne retient aucun β), recopiés et jamais recalculés ; écrite par
 *                            la nuit (lot 1b) en INSERT OR IGNORE, jamais réécrite ; sans rowid ;
 *   combinaison_etat         la nuit, le contrôle anti-fuite, les comptes.
 * Aucun index au lot 1. Chaque entrée commence par son ordre (aucun commentaire devant).
 */
const COMBINAISON_DDL = [
  `CREATE TABLE IF NOT EXISTS combinaison_avant_match (
  source TEXT NOT NULL,
  candidate_id TEXT NOT NULL DEFAULT '',
  fixture_key TEXT NOT NULL,
  market_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  origin TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  calcule_le TEXT NOT NULL,
  calcule_apres INTEGER NOT NULL DEFAULT 0,
  apres_coup_d_envoi INTEGER NOT NULL DEFAULT 0,
  regle_version TEXT NOT NULL,
  note_sha1 TEXT,
  engine_version INTEGER,
  engine_hash TEXT,
  league TEXT,
  date TEXT NOT NULL,
  kickoff TEXT,
  market_id TEXT NOT NULL,
  famille TEXT NOT NULL,
  choice TEXT,
  probability REAL,
  regime TEXT NOT NULL,
  palier TEXT,
  palier_reconstruit INTEGER NOT NULL DEFAULT 1,
  p_marche REAL,
  p_comb REAL,
  odds_source TEXT,
  odds_at TEXT,
  age_min INTEGER,
  avant_compo INTEGER,
  lineup_state TEXT,
  lineup_at TEXT,
  n_min INTEGER,
  part_demarrage REAL,
  releves_dom INTEGER,
  releves_ext INTEGER,
  regime_xg TEXT,
  a_verifier TEXT,
  controle_du TEXT,
  accord REAL,
  tranche_case TEXT,
  tranche_verdict TEXT,
  tranche_matchs INTEGER,
  degres TEXT NOT NULL,
  etiquette TEXT NOT NULL,
  manques TEXT NOT NULL,
  classe_seuil TEXT NOT NULL,
  PRIMARY KEY (source, candidate_id, fixture_key, market_key, revision)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS combinaison_etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;`
];

/**
 * Étape 36 (lot 1, 09/11/2026 ; ajout PUR, règle du gel) : les COUPES ET LES MATCHS À PART (data/coupes/), hors de
 * l'empreinte du moteur — rien ici n'est lu par l'empreinte ni par la fermeture des imports ; écrites par la nuit seule
 * (le serveur, seul écrivain), jamais un JSON sous OneDrive :
 *   coupes_rencontres  chaque rencontre de coupe : son tour normalisé, son bloc et la nature du bloc, son rôle (aller,
 *                      retour, match unique, finale, rejouage), son aller et l'avance au cumul, son issue et l'observation
 *                      de la règle d'après 90 minutes, son lieu ; les coupes-saisons actives réécrites chaque nuit ;
 *   coupes_formats     la règle d'après 90 minutes observée par (coupe, saison, nature) ;
 *   coupes_stades      les stades habituels de chaque club (365 jours, par identifiant FotMob) ;
 *   coupes_lignes      la FICHE FIGÉE de chaque match de coupe des 14 prochains jours (aller, nature présumée, format, lieu,
 *                      grille de la page de l'étape 28) — jamais réécrite après le coup d'envoi, jamais élaguée pour un
 *                      match joué : la preuve après lancement de la chance affichée ;
 *   coupes_etat        la nuit, le calendrier des matchs de coupe, les contrôles.
 * Trois index étroits (les lectures de la page par clé). Chaque entrée commence par son ordre (aucun commentaire devant).
 */
const COUPES_DDL = [
  `CREATE TABLE IF NOT EXISTS coupes_rencontres (
  match_key TEXT PRIMARY KEY,
  league TEXT NOT NULL,
  saison INTEGER NOT NULL,
  date TEXT NOT NULL,
  home_id TEXT,
  away_id TEXT,
  tour_brut TEXT,
  tour TEXT NOT NULL,
  famille TEXT NOT NULL,
  bloc TEXT NOT NULL,
  nature_du_bloc TEXT NOT NULL,
  role TEXT,
  aller_key TEXT,
  avance INTEGER,
  buts_dom INTEGER,
  buts_ext INTEGER,
  bp90 INTEGER,
  bc90 INTEGER,
  fin TEXT,
  observation_format TEXT,
  seance_carte TEXT,
  seance_suite TEXT,
  qualifie TEXT,
  comment TEXT,
  raison TEXT,
  stade TEXT,
  lieu TEXT,
  version INTEGER NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS coupes_formats (
  league TEXT NOT NULL,
  saison INTEGER NOT NULL,
  nature TEXT NOT NULL,
  format TEXT NOT NULL,
  prolongations INTEGER NOT NULL,
  directs INTEGER NOT NULL,
  indetermines INTEGER NOT NULL,
  buts_exterieur INTEGER NOT NULL DEFAULT 0,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL,
  PRIMARY KEY (league, saison, nature)
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS coupes_stades (
  club TEXT PRIMARY KEY,
  stade TEXT NOT NULL,
  receptions INTEGER NOT NULL,
  autres TEXT,
  lat REAL,
  long REAL,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL
) WITHOUT ROWID;`,
  `CREATE TABLE IF NOT EXISTS coupes_lignes (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  home_id TEXT NOT NULL,
  away_id TEXT NOT NULL,
  league TEXT NOT NULL,
  match_id TEXT,
  kickoff TEXT,
  kickoff_connu INTEGER NOT NULL DEFAULT 0,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL,
  apres_coup_d_envoi INTEGER NOT NULL DEFAULT 0,
  faits TEXT NOT NULL,
  grille_page TEXT,
  UNIQUE (date, home_id, away_id)
);`,
  `CREATE TABLE IF NOT EXISTS coupes_etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;`,
  'CREATE INDEX IF NOT EXISTS idx_coupes_rencontres_paire ON coupes_rencontres(league, home_id, away_id, date);',
  'CREATE INDEX IF NOT EXISTS idx_coupes_rencontres_ligue ON coupes_rencontres(league, date);',
  'CREATE INDEX IF NOT EXISTS idx_coupes_lignes_date ON coupes_lignes(date);'
];

/**
 * Étape 35 (lot 1a, 09/11/2026 ; ajout PUR, règle du gel) : les DÉBUTS DE SAISON ET LES CHANGEMENTS D'EFFECTIF
 * (data/debutsDeSaison/), hors de l'empreinte du moteur — rien ici n'est lu par l'empreinte ni par la fermeture des imports ;
 * écrites par la nuit seule (lot 1b ; le serveur, seul écrivain), jamais un JSON sous OneDrive ; aucun nom de club ni de
 * joueur rangé (des numéros FotMob) :
 *   debuts_fiches  la FICHE d'avant-match de chaque match des 14 prochains jours (les entrées de l'étape : les deux états
 *                  scindés, rangs, statuts, continuités, moyennes de ligue ; les buts attendus des bras avec les réglages
 *                  de la note) — réécrite chaque nuit tant que le coup d'envoi n'est pas passé, JAMAIS ensuite ; jamais
 *                  élaguée pour un match joué (la preuve après lancement) ;
 *   debuts_clubs   une ligne par club vu dans les 400 derniers jours : rang, statut, championnat de la saison d'avant,
 *                  continuité, mouvements de l'effectif, force de l'effectif à blanc ;
 *   debuts_etat    la nuit, l'état en cours, les comptes, le contrôle anti-fuite, la preuve.
 * Un index étroit (la date des fiches). Chaque entrée commence par son ordre (aucun commentaire devant).
 */
const DEBUTS_DDL = [
  `CREATE TABLE IF NOT EXISTS debuts_fiches (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  home_id INTEGER NOT NULL,
  away_id INTEGER NOT NULL,
  league TEXT,
  match_id TEXT,
  kickoff TEXT,
  kickoff_connu INTEGER NOT NULL DEFAULT 0,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL,
  note TEXT,
  apres_coup_d_envoi INTEGER NOT NULL DEFAULT 0,
  entrees TEXT NOT NULL,
  bras TEXT,
  match_key TEXT,
  UNIQUE (date, home_id, away_id)
);`,
  `CREATE TABLE IF NOT EXISTS debuts_clubs (
  club INTEGER PRIMARY KEY,
  league TEXT,
  saison INTEGER,
  rang INTEGER,
  statut TEXT,
  ligue_avant TEXT,
  continuite REAL,
  cont_moy_ligue REAL,
  mouvements TEXT,
  force_effectif TEXT,
  sans_identifiant REAL,
  calcule_le TEXT NOT NULL,
  version INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS debuts_etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;`,
  'CREATE INDEX IF NOT EXISTS idx_debuts_fiches_date ON debuts_fiches(date);'
];

const FD_HISTORY_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_fd_history_code_date ON fd_history(code, date);',
  'CREATE INDEX IF NOT EXISTS idx_fd_history_dom ON fd_history(dom);',
  'CREATE INDEX IF NOT EXISTS idx_fd_history_ext ON fd_history(ext);',
  'CREATE INDEX IF NOT EXISTS idx_fd_history_match ON fd_history(match_key) WHERE match_key IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_fd_teams_team ON fd_teams(team_id) WHERE team_id IS NOT NULL;'
];

const ENREGISTREURS_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_live_snapshots_date ON live_snapshots(date);',
  'CREATE INDEX IF NOT EXISTS idx_unavailable_daily_match ON unavailable_daily(fotmob_id);',
  'CREATE INDEX IF NOT EXISTS idx_unavailable_daily_player ON unavailable_daily(player_id) WHERE player_id IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_engine_picks_date ON engine_picks(date);',
  'CREATE INDEX IF NOT EXISTS idx_engine_picks_match ON engine_picks(match_id) WHERE match_id IS NOT NULL;'
];

const ODDS_QUOTES_INDEXES = [
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_oe_source_event ON odds_events(source, source_event);',
  'CREATE INDEX IF NOT EXISTS idx_oe_match ON odds_events(match_key) WHERE match_key IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_oe_fixture ON odds_events(home_id, away_id, date);',
  'CREATE INDEX IF NOT EXISTS idx_oe_league_date ON odds_events(league, date);',
  'CREATE INDEX IF NOT EXISTS idx_oe_date ON odds_events(date);',
  'CREATE INDEX IF NOT EXISTS idx_ofm_fixture ON odds_fixture_misses(home_key, away_key, date);'
];

const DDL = [
  MATCHES_DDL,
  teamDdl(),
  playerDdl(),
  UPCOMING_LINEUPS_DDL,
  ...BIRTHDATES_DDL,
  ...REGISTRY_DDL,
  ...ODDS_QUOTES_DDL,
  ...ODDS_QUOTES_INDEXES,
  ...ENREGISTREURS_DDL,
  ...ENREGISTREURS_INDEXES,
  ...FD_HISTORY_DDL,
  ...FD_HISTORY_INDEXES,
  LEAGUE_BENCHMARKS_DDL,
  ...DAY_TABLE_DDL,
  ...BENCH_DDL,
  ...STAT_VALUE_DDL,
  ...CALIBRATION_DDL,
  ...BETTING_MAP_DDL,
  ...MARKET_KNOWLEDGE_DDL,
  ...TEAM_STRENGTH_DDL,
  ...FORCES_BUTS_DDL,
  ...PLAYER_RATINGS_DDL,
  ...TEAM_STYLE_DDL,
  ...SIMULATION_DDL,
  ...CORRECTION_DDL,
  ...CONTEXTE_DDL,
  ...CARTONS_DDL,
  ...JOUEURS_DDL,
  ...COMBINAISON_DDL,
  ...COUPES_DDL,
  ...DEBUTS_DDL,
  'CREATE INDEX IF NOT EXISTS idx_matches_date ON matches(date);',
  'CREATE INDEX IF NOT EXISTS idx_matches_league_date ON matches(league, date);',
  'CREATE INDEX IF NOT EXISTS idx_matches_home ON matches(home_name);',
  'CREATE INDEX IF NOT EXISTS idx_matches_away ON matches(away_name);',
  // Index ÉTROIT pour compter les joueurs par rencontre : la table est
  // WITHOUT ROWID, donc la parcourir lit ses 72 colonnes. Compter depuis
  // cet index a ramené le calcul de couverture de 6 s à moins d'une.
  'CREATE INDEX IF NOT EXISTS idx_players_match_side ON players(match_key, side);',
  'CREATE INDEX IF NOT EXISTS idx_players_name ON players(name);',
  'CREATE INDEX IF NOT EXISTS idx_players_id ON players(player_id) WHERE player_id IS NOT NULL;',
  // Index COUVRANT pour le poste d'un joueur (cf. playerSeasonStats) : le
  // poste n'étant tagué que sur la moitié des lignes, on le déduit de tout
  // l'historique du joueur, ce qui balayait les 810 000 lignes à chaque
  // classement — 12 s par écran. Avec cet index, SQLite lit l'index seul.
  'CREATE INDEX IF NOT EXISTS idx_players_name_position ON players(name, position) WHERE position IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_matches_home_id ON matches(home_id) WHERE home_id IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_matches_away_id ON matches(away_id) WHERE away_id IS NOT NULL;',
  // L'identifiant FotMob est la PREMIÈRE clé consultée par resolveMatchKey,
  // pour chaque rencontre de chaque lot. Sans cet index, chaque consultation
  // balayait la table entière — 55 000 lignes dont les colonnes JSON
  // (déroulé, composition, carte des tirs) font 1,3 Go — et l'import
  // plafonnait à une rencontre toutes les trois secondes au lieu de dix par
  // seconde. Mesuré le 2026-09-22 ; c'était aussi ce qui faisait durer
  // quatre minutes vingt recherches de doublons.
  'CREATE INDEX IF NOT EXISTS idx_matches_fotmob_id ON matches(fotmob_id) WHERE fotmob_id IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_upcoming_lineups_date ON upcoming_lineups(date);',
  // [365, séance 1 : ajout pur, début]
  // La reprise et le report des rangées 365Scores (lot E1-a, § 5.5) : partiel, seules elles ont un source_ref. Pas
  // un CREATE TABLE : openDb l'exécute APRÈS migrateSchema, donc une base ancienne a déjà reçu la colonne.
  'CREATE INDEX IF NOT EXISTS idx_matches_source_ref ON matches(source_ref) WHERE source_ref IS NOT NULL;',
  // [365, séance 1 : ajout pur, fin]
  // [365, séance 1 : ajout pur, début]
  // Lot E2b-2 (22/12/2026, consigne e2b/consignes/C-2-E2b-2.md § 3.1, R46) : les membres d'une feuille 365Scores (un par
  // membre, l'entraîneur excepté) et les extraits gardés 30 jours. Noms sans le préfixe du lot 1a (§ 10.1, T-X8). Chaque
  // table est une entrée qui commence par CREATE TABLE IF NOT EXISTS (openDb les crée d'abord) ; les index suivent.
  [
    'CREATE TABLE IF NOT EXISTS feuilles_joueurs365 (',
    '  match_key TEXT NOT NULL REFERENCES matches(match_key) ON DELETE CASCADE,',
    '  side TEXT NOT NULL,',
    '  membre_id INTEGER NOT NULL,',
    '  athlete_id INTEGER,',
    '  nom TEXT,',
    '  numero INTEGER,',
    '  statut TEXT NOT NULL,',
    '  poste_365 INTEGER,',
    '  ord INTEGER NOT NULL,',
    '  minutes_365 INTEGER,',
    '  minutes INTEGER,',
    '  buts INTEGER,',
    '  passes_dec INTEGER,',
    '  csc INTEGER,',
    '  rouge INTEGER,',
    '  note_365 REAL,',
    '  entre_a INTEGER,',
    '  sorti_a INTEGER,',
    '  national_id INTEGER,',
    '  player_id TEXT,',
    '  voie TEXT,',
    '  ligne_ecrite INTEGER NOT NULL DEFAULT 0,',
    '  empreinte TEXT,',
    '  stats_365 TEXT,',
    '  revision INTEGER NOT NULL,',
    '  ecrit_le TEXT NOT NULL,',
    '  PRIMARY KEY (match_key, side, membre_id),',
    "  CHECK (side IN ('home', 'away')),",
    "  CHECK (statut IN ('titulaire', 'remplacant', 'absent')),",
    '  CHECK ((ligne_ecrite = 1 AND empreinte IS NOT NULL AND player_id IS NOT NULL) OR (ligne_ecrite = 0 AND empreinte IS NULL))',
    ') WITHOUT ROWID;'
  ].join('\n'),
  [
    'CREATE TABLE IF NOT EXISTS extraits_joueurs365 (',
    '  match_key TEXT PRIMARY KEY REFERENCES matches(match_key) ON DELETE CASCADE,',
    '  game_id INTEGER NOT NULL,',
    '  lu_le TEXT NOT NULL,',
    '  revision INTEGER NOT NULL,',
    '  sha1 TEXT NOT NULL,',
    '  extrait TEXT NOT NULL',
    ');'
  ].join('\n'),
  'CREATE INDEX IF NOT EXISTS idx_feuilles_joueurs365_player ON feuilles_joueurs365(player_id) WHERE player_id IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_feuilles_joueurs365_athlete ON feuilles_joueurs365(athlete_id) WHERE athlete_id IS NOT NULL;',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_feuilles_joueurs365_unique ON feuilles_joueurs365(match_key, player_id) WHERE player_id IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_extraits_joueurs365_lu_le ON extraits_joueurs365(lu_le);',
  // [365, séance 1 : ajout pur, fin]
  'CREATE INDEX IF NOT EXISTS idx_upcoming_lineups_home ON upcoming_lineups(home_id, date);'
];

/**
 * Noms des index que ce code crée à chaque ouverture en écriture. La
 * restauration d'essai (scripts/restore-test-db.mjs) vérifie qu'une copie les
 * a tous : un index absent ne fausse rien, mais rend une requête lente.
 */
export function indexAttendus() {
  return [...new Set(DDL.flatMap((sql) => [...String(sql).matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS\s+(\w+)/gi)].map((m) => m[1])))].sort();
}

/**
 * Colonnes ajoutées après coup. `CREATE TABLE IF NOT EXISTS` ne voit rien
 * d'une table déjà créée : sans ceci, une base existante garderait à jamais
 * l'ancienne forme, et le DDL ci-dessus ne vaudrait que pour une base neuve.
 *
 * Élargir seulement, jamais rétrécir : une colonne ajoutée ne casse aucun
 * lecteur en place, et une base plus récente que le code reste lisible.
 */
const ADDED_COLUMNS = [
  ['matches', 'home_id', 'TEXT'],
  ['matches', 'away_id', 'TEXT'],
  ['matches', 'fotmob_id', 'TEXT'],
  // Dribbles tentés (01/10/2026), à côté des réussis (dribbles_won).
  ['players', 'dribbles_attempted', 'INTEGER'],
  // Nationalité des joueurs (01/10/2026), à côté de leur date de naissance.
  ['player_birthdates', 'country_code', 'TEXT'],
  ['player_birthdates', 'country_name', 'TEXT'],
  ['team_squad_reads', 'version', 'INTEGER'],
  // Étape 25 du plan (07/10/2026) : la version du moteur et la distribution
  // complète de chaque pronostic gelé ; NULL pour les lignes d'avant.
  ['engine_picks', 'engine_version', 'INTEGER'],
  ['engine_picks', 'distribution', 'TEXT'],
  // Étape 38 du plan (lot 2a, 16/11/2026) : les traces gelées avec chaque pronostic — ce que le moteur sait de sa
  // confiance (texte JSON), sa classe de seuil, le seuil appliqué et le palier de la cote juste (core/engine/
  // confidence.js) ; NULL pour les lignes d'avant (« palier reconstruit »), jamais réécrites.
  ['engine_picks', 'confiance', 'TEXT'],
  ['engine_picks', 'classe_seuil', 'TEXT'],
  ['engine_picks', 'seuil_applique', 'REAL'],
  // [365, séance 1 : ajout pur, début]
  // Branchement 365Scores (lot E1-a, 03/12/2026, conception C-E1 § 5.5) : la référence de la source (« 365:<gameId> »)
  // et le contrôle du résultat (espn, non-controle, divergent, corrige) des rangées écrites par ecrireRangees365 ;
  // NULL pour toutes les autres. Index partiel idx_matches_source_ref : avec les autres index, donc après la migration.
  ['matches', 'source_ref', 'TEXT'],
  ['matches', 'controle', 'TEXT'],
  // [365, séance 1 : ajout pur, fin]
  ['engine_picks', 'palier', 'TEXT']
];

function migrateSchema(db) {
  for (const [table, column, type] of ADDED_COLUMNS) {
    const existe = db.prepare(`SELECT COUNT(*) n FROM pragma_table_info(?) WHERE name = ?`).get(table, column).n;
    if (existe) continue;
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type};`);
    } catch (error) {
      // Un autre processus (serveur, import) l'a ajoutée entre-temps.
      if (!/duplicate column name/i.test(error.message)) throw error;
    }
  }
  dropPositiveChecks(db);
  migrateOddsQuotes(db);
}

/**
 * La table des cotes a changé de forme pendant sa construction (04/10/2026) :
 * une première version, à plat (une ligne par cote avec la rencontre
 * répétée), a été créée dans la base de Pierre par un serveur lancé entre
 * deux étapes. `CREATE TABLE IF NOT EXISTS` la laissait en place et chaque
 * écriture de la nouvelle forme échouait (« no column named event_id ») :
 * plus aucune cote gratuite. Vide, elle est recréée ; non vide (jamais vu),
 * elle est mise de côté sous un autre nom, jamais supprimée.
 */
function migrateOddsQuotes(db) {
  const colonnes = db.prepare('SELECT name FROM pragma_table_info(?)').all('odds_quotes').map((r) => r.name);
  if (!colonnes.length || colonnes.includes('event_id')) return;
  const ddl = ODDS_QUOTES_DDL.find((sql) => sql.startsWith('CREATE TABLE IF NOT EXISTS odds_quotes'));
  const lignes = db.prepare('SELECT COUNT(*) n FROM odds_quotes').get().n;
  db.exec('BEGIN IMMEDIATE');
  try {
    if (lignes === 0) db.exec('DROP TABLE odds_quotes;');
    else db.exec(`ALTER TABLE odds_quotes RENAME TO odds_quotes_ancienne_forme_${new Date().toISOString().slice(0, 10).replace(/-/g, '')};`);
    db.exec(ddl);
    db.exec('COMMIT');
    console.error(`[base] table odds_quotes remise à la forme actuelle (${lignes === 0 ? 'ancienne table vide supprimée' : `${lignes} ligne(s) de l'ancienne forme mises de côté`}).`);
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
}

/**
 * Retire les contraintes « > 0 » des bases créées avant qu'on sache qu'elles
 * étaient fausses (voir POSITIVE_TEAM_KEYS). SQLite ne sait pas supprimer un
 * CHECK : il faut reconstruire la table. Sans cela, corriger le DDL ne change
 * rien aux bases existantes — et c'est précisément là que 334 rencontres
 * lettones continuaient d'être refusées.
 */
function dropPositiveChecks(db) {
  const ligne = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'team_stats'").get();
  if (!ligne?.sql || !/IS NULL OR "[a-z_]+" > 0/.test(ligne.sql)) return;

  const colonnes = db.prepare('SELECT name FROM pragma_table_info(?)').all('team_stats').map((r) => `"${r.name}"`).join(', ');
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(teamDdl().replace('CREATE TABLE IF NOT EXISTS team_stats', 'CREATE TABLE team_stats_migr'));
    db.exec(`INSERT INTO team_stats_migr (${colonnes}) SELECT ${colonnes} FROM team_stats;`);
    db.exec('DROP TABLE team_stats;');
    db.exec('ALTER TABLE team_stats_migr RENAME TO team_stats;');
    db.exec('COMMIT');
    console.error('[base] contraintes « > 0 » retirées de team_stats : un zéro authentique ne fait plus rejeter son lot.');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

/**
 * Une connexion par fichier. Un simple `let db` renvoyait la connexion déjà
 * ouverte SANS regarder le fichier demandé : `openDb({file: B})` après un
 * `openDb({file: A})` rendait A, B n'était jamais créé, et tout ce qu'on
 * croyait écrire dans B atterrissait dans A. L'option `--db` du script de
 * migration était donc un piège silencieux.
 */
const connexions = new Map();

export function openDb({ file = resolveDbPath(), readonly = false } = {}) {
  const chemin = path.resolve(file);
  const ouverte = connexions.get(chemin);
  if (ouverte) return ouverte;
  // Bac à sable : un fichier passé explicitement (option --db d'un script)
  // passe le même contrôle que resolveDbPath, avant tout accès au disque.
  if (modeBacASable()) assertFichierDuBac(chemin);
  fs.mkdirSync(path.dirname(chemin), { recursive: true });
  // Avant toute ouverture : ouvrir puis fermer une base masquée suffit à la
  // vider pour de bon.
  assertNotMasked(chemin);
  const db = new DatabaseSync(chemin, { readOnly: readonly });
  // WAL : un lecteur n'attend plus un écrivain. busy_timeout : deux imports
  // simultanés patientent au lieu d'échouer.
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 15000;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');
  // Un lecteur qui tient une transaction empêche la troncature du journal,
  // et /api/match-stats/coverage est réinterrogé toutes les 5 secondes : sans
  // plafond, le -wal grossit sans jamais redescendre. La limite le fait
  // retailler à chaque occasion où la troncature devient possible.
  db.exec('PRAGMA journal_size_limit = 67108864;');
  // AVANT le DDL, impérativement : sur une base masquée, `CREATE TABLE IF
  // NOT EXISTS` ne voit aucune table, recrée le schéma vide, et la fermeture
  // du processus reporte ce schéma dans le fichier. Le garde-fou arriverait
  // alors après la destruction qu'il est censé empêcher.
  // Tables, PUIS colonnes ajoutées après coup, PUIS index. L'ordre compte :
  // `idx_matches_home_id` porte sur une colonne que migrateSchema vient
  // d'ajouter, et le créer avant l'aurait fait échouer sur une base existante.
  if (!readonly) {
    for (const sql of DDL) if (sql.startsWith('CREATE TABLE')) db.exec(sql);
    migrateSchema(db);
    for (const sql of DDL) if (!sql.startsWith('CREATE TABLE')) db.exec(sql);
  }
  connexions.set(chemin, db);
  return db;
}

/**
 * Refuse d'ouvrir une base que son journal masque.
 *
 * Un `-wal` périmé peut se retrouver à côté d'un fichier plein et décrire
 * une base BEAUCOUP plus petite. Tout lecteur voit alors une base vide
 * pendant que les données dorment intactes dans le fichier. C'est arrivé :
 * l'API a servi `count: 0` sans un mot pendant que 366 Mo de statistiques
 * attendaient à côté.
 *
 * Le contrôle se fait sur les OCTETS, sans jamais ouvrir la base — parce
 * qu'ouvrir en écriture puis fermer suffit à reporter le journal dans le
 * fichier, c'est-à-dire à consommer pour de bon la destruction qu'on veut
 * empêcher. Mesuré : une base de 15 737 rencontres tombe à 0 par la seule
 * ouverture-fermeture.
 *
 * L'en-tête d'une base SQLite annonce son nombre de pages (octets 28-31) ;
 * la dernière trame de validation d'un journal annonce la taille de base
 * après ce commit. Quand les deux divergent d'un ordre de grandeur, le
 * journal ne décrit pas cette base-là.
 */
function assertNotMasked(chemin) {
  let entete;
  try {
    const fd = fs.openSync(chemin, 'r');
    entete = Buffer.alloc(100);
    const lus = fs.readSync(fd, entete, 0, 100, 0);
    fs.closeSync(fd);
    if (lus < 100) return; // base neuve : rien à masquer
  } catch { return; } // fichier absent : openDb va le créer
  if (entete.toString('latin1', 0, 15) !== 'SQLite format 3') return;
  const taillePage = entete.readUInt16BE(16) || 65536;
  const pagesBase = entete.readUInt32BE(28);
  if (pagesBase < 256) return; // base petite : rien qui vaille d'être masqué

  const journal = `${chemin}-wal`;
  let wal;
  try { wal = fs.readFileSync(journal); } catch { return; }
  if (wal.length < 32 || (wal.readUInt32BE(0) !== 0x377f0682 && wal.readUInt32BE(0) !== 0x377f0683)) return;
  const taillePageWal = wal.readUInt32BE(8) || taillePage;
  // Les deux sels de l'en-tête signent les trames VALIDES du journal. Après
  // un point de reprise, SQLite réécrit l'en-tête avec de nouveaux sels et
  // repart du début du fichier, sans le tronquer : au-delà de la dernière
  // trame valide restent des trames PÉRIMÉES d'une vie antérieure du
  // journal, aux anciens sels. Les lire comme si elles comptaient donnait un
  // faux positif — « le journal ne décrit que 29 pages » sur une base de
  // 1,7 Go — qui a refusé d'ouvrir une base parfaitement saine pendant que
  // le serveur, connecté avant, la servait sans peine.
  const sel1 = wal.readUInt32BE(16);
  const sel2 = wal.readUInt32BE(20);

  // Dernière trame de validation VALIDE : celle qui fixe la taille vue par un
  // lecteur. Une trame aux sels étrangers clôt la lecture.
  let pagesJournal = null;
  for (let pos = 32; pos + 24 + taillePageWal <= wal.length; pos += 24 + taillePageWal) {
    if (wal.readUInt32BE(pos + 8) !== sel1 || wal.readUInt32BE(pos + 12) !== sel2) break;
    const apres = wal.readUInt32BE(pos + 4);
    if (apres > 0) pagesJournal = apres;
  }
  if (pagesJournal === null || pagesJournal * 8 >= pagesBase) return;

  throw new Error(
    `Base masquée par son journal : ${chemin} contient ${pagesBase} pages ` +
    `(${((pagesBase * taillePage) / 1048576).toFixed(0)} Mo), mais ${journal} n'en décrit que ${pagesJournal}. ` +
    "Les données sont intactes dans le fichier. Arrêtez ce qui utilise la base, DÉPLACEZ " +
    `${journal} et ${chemin}-shm ailleurs (ne les laissez pas en place), puis rouvrez : le contenu réapparaît. ` +
    "N'ouvrez surtout pas la base en écriture avant de les avoir écartés."
  );
}

export function closeDb(file = null) {
  const cibles = file ? [path.resolve(file)] : [...connexions.keys()];
  for (const chemin of cibles) {
    const db = connexions.get(chemin);
    if (!db) continue;
    statements.delete(db);
    db.close();
    connexions.delete(chemin);
  }
}

/** `55%` -> 55. Le pourcentage est un nombre ; le signe relève de l'affichage. */
function unpercent(value) {
  if (value === null || value === undefined) return null;
  const n = Number(String(value).replace('%', '').trim());
  return Number.isFinite(n) ? n : null;
}

const toBit = (value) => (typeof value === 'boolean' ? (value ? 1 : 0) : null);

/** Identité d'un joueur dans une feuille : l'identifiant de la source, sinon le nom. */
/**
 * Les mots du nom, sans diacritiques ni ordre : « Zhang Hui » (ESPN) et
 * « Hui Zhang » (FotMob), « Alvaro Valles » et « Álvaro Vallés » — le même
 * homme, que le slug seul ne rapprochait pas.
 */
function jetonsDuNom(name) {
  return String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).sort().join(' ');
}

export function playerKeyOf(player) {
  return player.playerId != null ? String(player.playerId) : `name:${slug(player.name)}`;
}

/**
 * Reproduit mergePlayers() : l'identifiant de la source d'abord, puis le
 * numéro de maillot corroboré par un mot du nom, puis le nom seul. Le numéro
 * seul ne suffit pas — en League 1 et League 2 la source attribue parfois le
 * même numéro à deux joueurs d'une même feuille.
 */
function resolvePlayerKey(player, existing) {
  if (player.playerId != null) {
    const id = String(player.playerId);
    // La ligne qui porte cet identifiant pour CLÉ d'abord : c'est son
    // identité d'origine. Puis une ligne identifiée ensuite sous cet
    // identifiant à partir d'une clé sans identité (ligne ESPN « name: »).
    // Jamais une ligne dont la clé est un AUTRE identifiant FotMob : deux
    // homonymes d'une même équipe s'écrivaient l'un sur l'autre.
    const byKey = existing.find((e) => String(e.player_key) === id);
    if (byKey) return byKey.player_key;
    const byId = existing.find((e) => e.player_id != null && String(e.player_id) === id && !/^fotmob-/.test(String(e.player_key)));
    if (byId) return byId.player_key;
  }
  // Les rapprochements par numéro ou par nom ne valent que pour une ligne
  // qui n'a pas encore d'identité, ou qui porte déjà celle-ci.
  const memeIdentite = (e) => e.player_id == null || player.playerId == null || String(e.player_id) === String(player.playerId);
  if (player.number != null) {
    const byNumber = existing.find((e) => memeIdentite(e) && e.shirt_number === player.number && sharesNameToken(e.name, player.name));
    if (byNumber) return byNumber.player_key;
  }
  const jetons = jetonsDuNom(player.name);
  const byTokens = existing.find((e) => memeIdentite(e) && jetonsDuNom(e.name) === jetons);
  if (byTokens) return byTokens.player_key;
  const wanted = slug(player.name);
  const byName = existing.find((e) => memeIdentite(e) && slug(e.name) === wanted);
  if (byName) return byName.player_key;
  return playerKeyOf(player);
}

/**
 * `insertOnly` désigne les colonnes posées à la création et jamais rejouées :
 * le rang sur la feuille en fait partie, un joueur déjà connu gardant sa
 * place même si une seconde source le republie ailleurs dans sa liste.
 */
function buildUpsert(table, columns, keyColumns, insertOnly = []) {
  const all = [...keyColumns, ...insertOnly, ...columns.map((c) => c.column)];
  const set = columns.map((c) => {
    // Le nom déjà stocké fait foi : c'est celui auquel le reste des données
    // fait référence, et l'orthographe varie d'une source à l'autre
    // (Wu Xi / Xi Wu, Pepe Carmona / José Ángel Carmona). Partout ailleurs,
    // un chiffre n'est remplacé que par un chiffre, jamais par une absence.
    if (c.column === 'name') return `${quote(c.column)} = COALESCE(${quote(c.column)}, excluded.${quote(c.column)})`;
    // EXCEPTION aux buts encaissés : ils ne valent que pour un gardien (CHECK
    // de la table). Quand la source dit d'un homme qu'il est milieu là où
    // une lecture antérieure l'avait pris pour un gardien — ESPN tenait onze
    // joueurs de Derby pour des gardiens à deux buts encaissés — garder
    // l'ancien chiffre violait la contrainte, et le lot ENTIER était refusé :
    // 384 feuilles sont restées à la révision précédente pour cette raison.
    if (c.column === 'goals_conceded') {
      return `"goals_conceded" = CASE WHEN excluded."position" IS NOT NULL AND excluded."position" <> 'Goalkeeper' THEN NULL ELSE COALESCE(excluded."goals_conceded", "goals_conceded") END`;
    }
    return `${quote(c.column)} = COALESCE(excluded.${quote(c.column)}, ${quote(c.column)})`;
  });
  return [
    `INSERT INTO ${table} (${all.map(quote).join(', ')})`,
    `VALUES (${all.map(() => '?').join(', ')})`,
    `ON CONFLICT (${keyColumns.map(quote).join(', ')}) DO UPDATE SET`,
    set.join(',\n')
  ].join('\n');
}

const MATCH_UPSERT = [
  'INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_id, away_id, fotmob_id, home_goals, away_goals, updated_at, events, lineups, meta, shotmap, sources)',
  'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  'ON CONFLICT (match_key) DO UPDATE SET',
  '  home_id   = COALESCE(excluded.home_id, home_id),',
  '  away_id   = COALESCE(excluded.away_id, away_id),',
  '  fotmob_id = COALESCE(excluded.fotmob_id, fotmob_id),',
  '  home_goals = COALESCE(excluded.home_goals, home_goals),',
  '  away_goals = COALESCE(excluded.away_goals, away_goals),',
  '  updated_at = excluded.updated_at,',
  '  events   = COALESCE(excluded.events, events),',
  '  lineups  = COALESCE(excluded.lineups, lineups),',
  '  meta     = COALESCE(excluded.meta, meta),',
  '  shotmap  = COALESCE(excluded.shotmap, shotmap),',
  '  sources  = excluded.sources'
].join('\n');

// Les requêtes préparées appartiennent à UNE connexion : les garder dans une
// variable unique les aurait rejouées contre la mauvaise base dès qu'une
// seconde s'ouvre (migration avec --db, tests en bac à sable).
const statements = new Map();
function prepared(database) {
  const connu = statements.get(database);
  if (connu) return connu;
  const jeu = {
    match: database.prepare(MATCH_UPSERT),
    team: database.prepare(buildUpsert('team_stats', TEAM_COLUMNS, ['match_key', 'side'])),
    player: database.prepare(buildUpsert('players', PLAYER_COLUMNS, ['match_key', 'side', 'player_key'], ['ord'])),
    existingPlayers: database.prepare('SELECT player_key, player_id, name, shirt_number, ord FROM players WHERE match_key = ? AND side = ?'),
    existingSources: database.prepare('SELECT sources FROM matches WHERE match_key = ?'),
    // Une rencontre déjà connue, retrouvée par l'IDENTITÉ de ses deux clubs
    // plutôt que par l'orthographe de leur nom. Voir resolveMatchKey.
    byIdentity: database.prepare('SELECT match_key FROM matches WHERE date = ? AND home_id = ? AND away_id = ? LIMIT 1'),
    byFotmobId: database.prepare('SELECT match_key, date FROM matches WHERE fotmob_id = ? LIMIT 1'),
    deleteMatch: database.prepare('DELETE FROM matches WHERE match_key = ?'),
    // Les lignes joueur d'un camp que la feuille relue ne porte plus (cf.
    // `replacePlayers`, fotMobRefresh.js).
    prunePlayers: database.prepare('DELETE FROM players WHERE match_key = ? AND side = ? AND player_key NOT IN (SELECT value FROM json_each(?))'),
    // Un poste que la feuille relue ne confirme plus. COALESCE ne remplace
    // jamais une valeur par une absence — juste pour une statistique, faux
    // pour un poste que la lecture précédente avait inventé : seize
    // « gardiens » de Copa Chile 2023 restaient gardiens, avec leurs buts
    // encaissés, alors que la relecture ne leur trouvait plus de poste.
    clearPosition: database.prepare('UPDATE players SET position = NULL, goals_conceded = NULL WHERE match_key = ? AND side = ? AND player_key = ? AND position IS NOT NULL'),
    standings: database.prepare(
      `INSERT INTO standings_official (league, season, table_name, ord, fotmob_league_id, fotmob_season, fetched_at, rows)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (league, season, table_name) DO UPDATE SET
         ord = excluded.ord, fotmob_league_id = excluded.fotmob_league_id, fotmob_season = excluded.fotmob_season,
         fetched_at = excluded.fetched_at, rows = excluded.rows`
    )
  };
  statements.set(database, jeu);
  return jeu;
}

/**
 * Insère ou complète un lot de rencontres. Même contrat que mergeMatchStats :
 * un chiffre déjà confirmé n'est jamais remplacé par une absence, et une
 * rencontre déjà connue est complétée, jamais dupliquée.
 */
/**
 * Clé d'une rencontre : l'identité de ses deux clubs d'abord, leur nom
 * seulement à défaut.
 *
 * LA CAUSE DES DOUBLONS ÉTAIT ICI. La clé se fabriquait à partir du NOM des
 * équipes, si bien qu'une source écrivant « Alavés » là où une autre écrit
 * « Deportivo Alavés » créait une SECONDE rencontre, même date, même score,
 * même adversaire. Toute la saison 2026-27 d'Alavés existait ainsi en
 * double : quatorze matchs joués au classement au lieu de sept.
 *
 * Ce n'était pas un incident : le nom change d'un import à l'autre, donc les
 * doublons revenaient à chaque passe. Les 311 déjà fusionnés n'étaient que
 * la récolte du moment.
 *
 * L'identifiant de la rencontre chez la source tranche en premier ; à
 * défaut, le triplet date + club à domicile + club à l'extérieur, qui
 * désigne une rencontre sans ambiguïté. Le repli sur les noms ne sert plus
 * qu'aux entrées sans identité — celles qu'aucune source moderne ne produit.
 */
function resolveMatchKey(st, entry, date, homeName, awayName, report) {
  if (entry.fotmobId) {
    const parId = st.byFotmobId.get(String(entry.fotmobId));
    // Même rencontre, autre DATE : un match reporté ou interrompu puis
    // rejoué. La clé porte la date, donc la ligne existante est fausse dans
    // sa clé même, et la garder en créant la nouvelle à côté comptait la
    // rencontre deux fois — parfois avec deux scores, Fiorentina - Inter
    // valant 0-0 en décembre et 3-0 en février. La ligne périmée s'efface
    // (ses joueurs et relevés suivent, par cascade) et la rencontre
    // reprend sa place à sa vraie date.
    if (parId && parId.date === date) return parId.match_key;
    if (parId) {
      st.deleteMatch.run(parId.match_key);
      if (report) report.rekeyed++;
    }
  }
  if (entry.homeId && entry.awayId) {
    const parClubs = st.byIdentity.get(date, entry.homeId, entry.awayId);
    if (parClubs) return parClubs.match_key;
  }
  return `${date}-${slug(homeName)}-${slug(awayName)}`;
}

/**
 * Enregistre des classements officiels (cf. fotMobStandingsRefresh.js).
 * Chaque entrée : { league, season, tableName, ord, fotmobLeagueId,
 * fotmobSeason, rows }. Une table déjà connue est remplacée entière : un
 * classement n'a pas de « cases vides » à préserver, il est vrai ou périmé.
 */
export function upsertOfficialStandings(entries, { database = openDb() } = {}) {
  const st = prepared(database);
  const now = new Date().toISOString();
  let count = 0;
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const e of entries) {
      if (!e?.league || !Number.isInteger(Number(e.season)) || !Array.isArray(e.rows)) continue;
      st.standings.run(e.league, Number(e.season), String(e.tableName ?? ''), Number(e.ord ?? 0),
        e.fotmobLeagueId ?? null, e.fotmobSeason ?? null, now, JSON.stringify(e.rows));
      count++;
    }
    database.exec('COMMIT');
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
  return { tables: count };
}

/**
 * Marque des rencontres comme SANS FEUILLE chez la source, à la révision de
 * lecture courante. Sans cette marque, une rencontre que FotMob publie sans
 * relevé — 5 462 au 2026-09-22, Israël et Serbie 2023-25, tours préliminaires
 * de coupes — restait « à compléter » pour toujours, et chaque passe
 * automatique dépensait son budget de 300 feuilles à les redemander. Le
 * reste de `meta` est conservé (json_set), et la marque tombe d'elle-même
 * à la prochaine révision de la table de correspondance.
 */
/**
 * Retire des rencontres du magasin (les lignes joueur et les statistiques
 * d'équipe suivent, par la clé étrangère en cascade) : ce que FotMob a
 * ANNULÉ après coup — résultats effacés par une fédération — n'est plus un
 * résultat.
 */
export function deleteMatches(matchKeys, { database = openDb() } = {}) {
  const st = prepared(database);
  let retirees = 0;
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const key of matchKeys) retirees += st.deleteMatch.run(key).changes;
    database.exec('COMMIT');
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
  return retirees;
}

export function markNoSheet(matchKeys, rev, { database = openDb() } = {}) {
  if (!matchKeys.length) return 0;
  const st = database.prepare("UPDATE matches SET meta = json_set(COALESCE(meta, '{}'), '$.rev', ?, '$.noSheet', 1) WHERE match_key = ?");
  let n = 0;
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const key of matchKeys) n += st.run(rev, key).changes;
    database.exec('COMMIT');
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
  return n;
}

/**
 * Rencontres récentes marquées « sans feuille » qu'on peut redemander à la
 * source par leur identifiant : une feuille publiée par FotMob quelques
 * heures APRÈS notre relevé n'était jamais relue (39 rencontres de septembre
 * 2026 dans ce cas). L'identifiant 0, partagé par plusieurs rencontres chez
 * FotMob, n'identifie rien : exclu.
 *
 * @returns {{ fotmobId: string, league: string }[]}
 */
export function recentNoSheet({ since, database = openDb() }) {
  return database
    .prepare(`SELECT fotmob_id AS fotmobId, league FROM matches
              WHERE date >= ? AND json_extract(meta, '$.noSheet') = 1
                AND fotmob_id IS NOT NULL AND fotmob_id <> '' AND fotmob_id <> '0'`)
    .all(since)
    .map((r) => ({ fotmobId: String(r.fotmobId), league: r.league }));
}

/**
 * Rencontres terminées récemment (score connu), pour l'analyse IA après-match
 * automatique (cf. autoMatchAiTrigger.js) — équipes, championnat, jour et
 * score : de quoi retrouver l'analyse avant-match par équipes (jamais par
 * matchId, cf. matchAiAnalysisRepository.findPreMatchAnalysisByTeams) et
 * construire la revue sans passer par match-results.json.
 */
export function recentlyFinished({ since, database = openDb() }) {
  return database
    .prepare(
      `SELECT date, league, home_name AS homeName, away_name AS awayName, home_goals AS homeGoals, away_goals AS awayGoals
       FROM matches
       WHERE date >= ? AND home_goals IS NOT NULL AND away_goals IS NOT NULL
       ORDER BY date ASC`
    )
    .all(since);
}

/**
 * Enregistre la composition d'un match à venir (cf. lineupPrefetch.js).
 * Une ligne par match, remplacée entière à chaque passage — jamais fusionnée
 * avec l'ancienne : une composition qui change avant le coup d'envoi doit
 * effacer la précédente, pas s'y mélanger.
 */
export function upsertUpcomingLineup(entry, { database = openDb() } = {}) {
  database
    .prepare(`INSERT INTO upcoming_lineups (fotmob_id, date, kickoff, league, home_id, away_id, home_name, away_name, payload, fetched_at)
              VALUES (@fotmobId, @date, @kickoff, @league, @homeId, @awayId, @homeName, @awayName, @payload, @fetchedAt)
              ON CONFLICT(fotmob_id) DO UPDATE SET
                date = excluded.date, kickoff = excluded.kickoff, league = excluded.league,
                home_id = excluded.home_id, away_id = excluded.away_id,
                home_name = excluded.home_name, away_name = excluded.away_name,
                payload = excluded.payload, fetched_at = excluded.fetched_at`)
    .run({
      fotmobId: String(entry.fotmobId),
      date: entry.date,
      kickoff: entry.kickoff ?? null,
      league: entry.league ?? null,
      homeId: entry.homeId ?? null,
      awayId: entry.awayId ?? null,
      homeName: entry.homeName,
      awayName: entry.awayName,
      payload: JSON.stringify(entry.payload),
      fetchedAt: entry.fetchedAt ?? new Date().toISOString()
    });
  // Étape 32 (lot 1a) : l'ARCHIVE d'avant-match, au moment de l'écriture (cf. archiverLAvantMatch) ; une panne de
  // l'archive n'empêche jamais la composition, déjà écrite.
  try {
    archiverLAvantMatch({ ...entry, fetchedAt: entry.fetchedAt ?? new Date().toISOString() }, { database });
  } catch (error) {
    console.warn(`[contexte] avant-match non archivé : ${String(error?.message ?? error).slice(0, 160)}`);
  }
}

/**
 * Étape 32 (lot 1a, 29/10/2026) : CE QUE L'ON GARDE DE LA PAGE FOTMOB D'AVANT-MATCH — la LISTE BLANCHE de l'archive
 * (le vent tel quel, en m/s : la conversion en km/h est celle de l'écran ; de l'arbitre, le nom et le pays SEULEMENT,
 * jamais les moyennes que FotMob affiche ; jamais l'affluence). La règle vit ICI, dans le module de la base, et nulle
 * part dans data/contexte/ : matchStatsDb.js est atteint par les fichiers du moteur, et rien de l'étape 32 ne doit
 * l'être (test contexteFrontiere, T-X2).
 */
export const CHAMPS_AVANT_MATCH = Object.freeze(['temperature', 'windSpeed', 'precipitation', 'weather', 'surface', 'stadium', 'lat', 'long']);
/** La forme des lignes de l'archive d'avant-match. */
export const VERSION_AVANT_MATCH = 1;

const instantAvantMatch = (x) => (typeof x === 'string' && Number.isFinite(Date.parse(x)) ? Date.parse(x) : null);
const texteAvantMatch = (t) => {
  if (typeof t !== 'string') return null;
  const s = t.normalize('NFC').trim().replace(/\s+/g, ' ');
  return s ? s : null;
};
/** « fotmob-8456 », « 8456 » ou 8456 → 8456 ; sinon null (la règle de data/contexte/formulesDuContexte.numeroDuClub : un test les compare). */
const numeroAvantMatch = (id) => {
  const m = /^(?:fotmob-)?([1-9]\d*)$/.exec(String(id ?? '').trim());
  return m && Number.isSafeInteger(Number(m[1])) ? Number(m[1]) : null;
};

/**
 * La ligne de `contexte_avant_match` d'une écriture de `upcoming_lineups` (`entry` : { fotmobId, date, kickoff, league,
 * homeId, awayId, payload, fetchedAt }), ou la raison de ne rien archiver : sans identifiant, sans cadre (aucun champ
 * de la liste blanche), coup d'envoi inconnu, ou lecture faite AU coup d'envoi ou après. Le coup d'envoi de FotMob
 * (payload.meta.kickoff) passe avant celui de l'appelant. Pur. Rend { ligne, raison }.
 */
export function ligneDAvantMatch(entry) {
  const fotmobId = texteAvantMatch(entry?.fotmobId === null || entry?.fotmobId === undefined ? '' : String(entry.fotmobId));
  if (!fotmobId) return { ligne: null, raison: 'sans-identifiant' };
  const meta = entry?.payload?.meta ?? null;
  const champs = {};
  if (meta && typeof meta === 'object') {
    for (const k of CHAMPS_AVANT_MATCH) if (meta[k] !== null && meta[k] !== undefined && meta[k] !== '') champs[k] = meta[k];
    const nom = texteAvantMatch(meta.referee?.name);
    if (nom) champs.referee = { name: nom, country: texteAvantMatch(meta.referee?.country) };
  }
  if (!Object.keys(champs).length) return { ligne: null, raison: 'sans-cadre' };
  const ko = instantAvantMatch(meta?.kickoff) ?? instantAvantMatch(entry?.kickoff);
  if (ko === null) return { ligne: null, raison: 'coup-d-envoi-inconnu' };
  const releve = instantAvantMatch(entry?.fetchedAt);
  if (releve === null || !(releve < ko)) return { ligne: null, raison: 'apres-le-coup-d-envoi' };
  const kickoff = new Date(ko).toISOString();
  const jour = String(entry?.date ?? '').slice(0, 10);
  return {
    ligne: {
      fotmob_id: fotmobId,
      date: /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : kickoff.slice(0, 10),
      kickoff,
      league: texteAvantMatch(entry?.league ?? null),
      home_id: numeroAvantMatch(entry?.homeId ?? entry?.payload?.home?.teamId),
      away_id: numeroAvantMatch(entry?.awayId ?? entry?.payload?.away?.teamId),
      releve_le: new Date(releve).toISOString(),
      avant_match: JSON.stringify(champs),
      version: VERSION_AVANT_MATCH
    },
    raison: null
  };
}

/**
 * Étape 32 (lot 1a, 29/10/2026 ; constat 5 de la critique) : L'ARCHIVE D'AVANT-MATCH, écrite au moment où la page
 * FotMob d'un match à venir est lue (upsertUpcomingLineup) — la météo PRÉVUE, le stade, la pelouse, l'arbitre désigné
 * (ligneDAvantMatch, la liste blanche). Seulement si la lecture précède le coup d'envoi ; champ par champ, la
 * DERNIÈRE lecture d'avant gagne (un champ absent d'une lecture plus récente garde sa valeur : une page relue qui ne
 * redit pas l'arbitre ne l'efface pas) ; une lecture faite après le coup d'envoi ne la touche jamais (la condition est
 * aussi dans l'ordre SQL) ; jamais élaguée. Rend { archive, raison }.
 */
export function archiverLAvantMatch(entry, { database = openDb() } = {}) {
  const { ligne: lue, raison } = ligneDAvantMatch(entry);
  if (!lue) return { archive: false, raison };
  const deja = database.prepare('SELECT releve_le, avant_match FROM contexte_avant_match WHERE fotmob_id = ?').get(lue.fotmob_id);
  if (deja && !(lue.releve_le > deja.releve_le)) return { archive: false, raison: 'plus-ancienne-que-l-archive' };
  let ligne = lue;
  if (deja) {
    let avant = {};
    try {
      avant = JSON.parse(deja.avant_match) ?? {};
    } catch {
      avant = {};
    }
    ligne = { ...lue, avant_match: JSON.stringify({ ...avant, ...JSON.parse(lue.avant_match) }) };
  }
  const r = database
    .prepare(`INSERT INTO contexte_avant_match (fotmob_id, date, kickoff, league, home_id, away_id, releve_le, avant_match, version)
              VALUES (@fotmob_id, @date, @kickoff, @league, @home_id, @away_id, @releve_le, @avant_match, @version)
              ON CONFLICT(fotmob_id) DO UPDATE SET
                date = excluded.date, kickoff = excluded.kickoff, league = COALESCE(excluded.league, contexte_avant_match.league),
                home_id = COALESCE(excluded.home_id, contexte_avant_match.home_id), away_id = COALESCE(excluded.away_id, contexte_avant_match.away_id),
                releve_le = excluded.releve_le, avant_match = excluded.avant_match, version = excluded.version
              WHERE excluded.releve_le > contexte_avant_match.releve_le AND excluded.releve_le < excluded.kickoff`)
    .run(ligne);
  return { archive: Number(r.changes) > 0, raison: Number(r.changes) > 0 ? null : 'plus-ancienne-que-l-archive' };
}

/** La composition déjà enregistrée pour ce match, `null` si aucune. */
export function upcomingLineupByFotmobId(fotmobId, { database = openDb() } = {}) {
  const row = database.prepare('SELECT payload, fetched_at AS fetchedAt FROM upcoming_lineups WHERE fotmob_id = ?').get(String(fotmobId));
  return row ? { ...JSON.parse(row.payload), fetchedAt: row.fetchedAt } : null;
}

/** La composition déjà enregistrée pour l'équipe qui reçoit, à cette date (jour). */
export function upcomingLineupByHome(homeId, date, { database = openDb() } = {}) {
  const row = database
    .prepare('SELECT payload, fetched_at AS fetchedAt FROM upcoming_lineups WHERE home_id = ? AND date = ?')
    .get(homeId, date);
  return row ? { ...JSON.parse(row.payload), fetchedAt: row.fetchedAt } : null;
}

/** Retire les lignes dont le jour est trop ancien pour compter encore. */
export function pruneUpcomingLineups(before, { database = openDb() } = {}) {
  return database.prepare('DELETE FROM upcoming_lineups WHERE date < ?').run(before).changes;
}

export function upsertMatches(entries, { database = openDb() } = {}) {
  const st = prepared(database);
  const report = { created: 0, updated: 0, skipped: 0, rekeyed: 0, playersMerged: 0, playersPruned: 0, warnings: [] };
  // Un identifiant fusionné (people_merges) est remplacé à l'entrée : une
  // équivalence décidée une fois vaut pour toutes les lectures suivantes.
  const fusions = new Map(database.prepare('SELECT from_id, to_id FROM people_merges').all().map((r) => [r.from_id, r.to_id]));
  const now = new Date().toISOString();

  // IMMEDIATE, et non le BEGIN différé par défaut. upsertMatches lit
  // l'existant avant d'écrire ; une transaction différée prend d'abord un
  // instantané de lecture, et si un autre écrivain valide entre-temps, le
  // passage en écriture échoue AUSSITÔT sur SQLITE_BUSY_SNAPSHOT (517) —
  // erreur sur laquelle busy_timeout n'a, par construction, aucun effet.
  // Mesuré à trois processus concurrents : 249 transactions perdues sur 360
  // en différé, aucune en IMMEDIATE. IMMEDIATE prend le verrou d'écriture
  // dès le départ, ce qui rend l'attente réellement gouvernée par
  // busy_timeout. Contrepartie assumée : node:sqlite étant synchrone, cette
  // attente bloque la boucle d'événements, comme le faisait writeWithRetry.
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const entry of entries) {
      const { date, homeName, awayName } = entry;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || !homeName || !awayName) { report.skipped++; continue; }
      const matchKey = entry.matchKey ?? resolveMatchKey(st, entry, date, homeName, awayName, report);

      const before = st.existingSources.get(matchKey);
      if (before) report.updated++; else report.created++;
      const previous = before?.sources ? JSON.parse(before.sources) : [];
      const sources = [...new Set([...previous, ...(entry.sources ?? [])])];

      const json = (value) => {
        if (!value) return null;
        const size = Array.isArray(value) ? value.length : Object.keys(value).length;
        return size ? JSON.stringify(value) : null;
      };
      st.match.run(matchKey, entry.matchId ?? `stats-${matchKey}`, date, entry.league ?? '', homeName, awayName,
        entry.homeId ?? null, entry.awayId ?? null, entry.fotmobId ?? null,
        entry.homeGoals ?? null, entry.awayGoals ?? null, entry.updatedAt ?? now,
        json(entry.events), json(entry.lineups), json(entry.meta), json(entry.shotmap), JSON.stringify(sources));

      for (const side of ['home', 'away']) {
        const stats = entry.teamStats?.[side];
        if (stats && Object.keys(stats).length) {
          const values = TEAM_COLUMNS.map((c) => {
            const raw = stats[c.key];
            if (raw === undefined || raw === null) return null;
            if (PERCENT_TEAM_KEYS.has(c.key)) return unpercent(raw);
            return Number.isFinite(Number(raw)) ? Number(raw) : null;
          });
          st.team.run(matchKey, side, ...values);
        }

        const incoming = entry.players?.[side] ?? [];
        if (!incoming.length) continue;
        const existing = st.existingPlayers.all(matchKey, side);
        const used = new Set(existing.map((e) => e.player_key));
        const ecrits = new Set();
        // Un joueur déjà présent garde son rang ; un nouveau venu se range à
        // la suite, comme mergePlayers ajoutait en fin de tableau.
        let prochainRang = existing.reduce((max, e) => Math.max(max, e.ord ?? 0), -1) + 1;
        for (const player of incoming) {
          if (!player?.name) continue;
          if (player.playerId != null && fusions.has(String(player.playerId))) player.playerId = fusions.get(String(player.playerId));
          let key = resolvePlayerKey(player, existing);
          // Deux inconnus d'une même feuille ne doivent pas se confondre : si
          // la clé est déjà prise par un autre homme du même lot, on la suffixe.
          const known = existing.some((e) => e.player_key === key);
          if (!known && used.has(key)) {
            let n = 2;
            while (used.has(`${key}#${n}`)) n++;
            key = `${key}#${n}`;
          }
          used.add(key);
          const rang = existing.find((e) => e.player_key === key)?.ord ?? prochainRang++;
          const values = PLAYER_COLUMNS.map((c) => {
            const raw = player[c.key];
            if (raw === undefined || raw === null) return null;
            if (c.key === 'starter' || c.key === 'subbedIn') return toBit(raw);
            if (c.type === 'TEXT') return String(raw);
            return Number.isFinite(Number(raw)) ? Number(raw) : null;
          });
          st.player.run(matchKey, side, key, rang, ...values);
          report.playersMerged++;
          ecrits.add(key);
          if (entry.replacePlayers && player.position == null) st.clearPosition.run(matchKey, side, key);
        }
        // Une feuille qui fait foi retire ce qu'elle ne porte plus.
        if (entry.replacePlayers && ecrits.size) report.playersPruned += st.prunePlayers.run(matchKey, side, JSON.stringify([...ecrits])).changes;
      }
    }
    database.exec('COMMIT');
  } catch (error) {
    // Sur disque plein ou erreur d'E/S, SQLite a déjà annulé la transaction
    // tout seul : le ROLLBACK explicite échoue alors à son tour et
    // remplacerait la vraie cause par un « cannot rollback » sans intérêt.
    try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
  return report;
}

// [365, séance 1 : ajout pur, début]
/**
 * -----------------------------------------------------------------------
 * Les rangées 365Scores (lot E1-a du branchement, 03/12/2026 ; conception
 * C-E1 § 5.5 et annexe H.1). FotMob est fermé aux programmes depuis le 01/12
 * (décision 75) : une rencontre finie que le magasin n'a pas entre par
 * ecrireRangees365, et par elle seule. Deux règles priment sur tout :
 *   R7 — jamais d'UPDATE d'une rangée qui n'est pas à nous (une rangée à nous
 *        porte un source_ref « 365:<gameId> » : les deux UPDATE l'exigent dans
 *        leur WHERE même), jamais de suppression ;
 *   R8 — rien n'est écrit sans un verdict `espn`, `non-controle` ou `corrige`,
 *        ni pour un jour d'avant DEBUT_365.
 * Une entrée : { verdict, rangee, idsDomicile?, idsExterieur? }. `rangee`
 * porte les colonnes du § 5.1 (rangee365.js ; meta, events et sources en
 * objets). Les identifiants de chaque club arrivent en LISTE (l'appelant y
 * met le jumeau de Vicenza, fotmob-9877 et fotmob-145007) ; la colonne de la
 * rangée y est toujours ajoutée. Ces fonctions ne connaissent aucun club.
 * Rien n'est écrit dans team_stats ni dans players.
 * -----------------------------------------------------------------------
 */
export const DEBUT_365 = '2026-11-30';
/** R8 : les seuls verdicts qui écrivent une rangée. */
export const VERDICTS_ECRITS_365 = Object.freeze(['espn', 'non-controle', 'corrige']);
/** Les contrôles qu'une rangée à nous peut prendre après coup (§ 5.5, point 2) ; `divergent` n'écrit jamais de rangée. */
export const CONTROLES_APRES_COUP_365 = Object.freeze(['espn', 'divergent', 'corrige']);
/** Les motifs de refus : ceux de D.9, puis ceux de la garde d'appel. Un refus n'écrit rien et ne lève jamais. */
export const MOTIFS_REFUS_365 = Object.freeze(['desaccord-magasin', 'sens-inverse', 'collision-de-cle', 'verdict-interdit', 'avant-debut-365', 'rangee-mal-formee', 'source-ref-autre-date']);
const PROLONGATIONS_365 = new Set(['afterextra', 'afterpenalties']);

/** La clé de repli de resolveMatchKey (le jour et les noms, sans identité) : la même fonction, jamais recopiée. */
export const cleParLesNoms365 = (date, homeName, awayName) => resolveMatchKey(null, {}, date, homeName, awayName);

const texte365 = (v) => typeof v === 'string' && v.trim() !== '';
const buts365 = (v) => Number.isInteger(v) && v >= 0;
const json365 = (v) => { try { return v == null ? null : JSON.parse(v); } catch { return null; } };
const listeDIds365 = (liste, id) => [...new Set([id, ...(Array.isArray(liste) ? liste : [])].filter(texte365))];

/** Le jour `date` (AAAA-MM-JJ) décalé de `n` jours, en UTC. */
export function jourDecale365(date, n) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** La forme d'une rangée E1 (§ 5.1, § 5.2) : null si elle est bonne, sinon le texte de la faute. */
export function fauteDeRangee365(r, verdict) {
  if (typeof r.source_ref !== 'string' || !/^365:[1-9]\d*$/.test(r.source_ref)) return `source_ref « ${r.source_ref} »`;
  for (const c of ['league', 'home_name', 'away_name', 'home_id', 'away_id', 'updated_at']) if (!texte365(r[c])) return `${c} vide`;
  if (r.match_key !== cleParLesNoms365(r.date, r.home_name, r.away_name)) return `match_key « ${r.match_key} » : la clé de repli est attendue`;
  if (r.match_id !== `stats-${r.match_key}`) return `match_id « ${r.match_id} »`;
  if (r.fotmob_id != null) return 'fotmob_id reste NULL (R5)';
  if (!buts365(r.home_goals) || !buts365(r.away_goals)) return `score « ${r.home_goals}-${r.away_goals} »`;
  if (r.events != null && !Array.isArray(r.events)) return 'events : une liste, ou NULL';
  if (r.lineups != null || r.shotmap != null) return 'lineups et shotmap restent NULL (E2)';
  if (!Array.isArray(r.sources) || !r.sources.length || !r.sources.every(texte365)) return 'sources : les adresses 365Scores';
  if (!r.meta || typeof r.meta !== 'object' || Array.isArray(r.meta)) return 'meta : un objet';
  if (Object.hasOwn(r.meta, 'rev')) return 'meta.rev est la marque FotMob : jamais écrite';
  if (r.events != null && !PROLONGATIONS_365.has(r.meta.reason)) return 'events : les buts, seulement après une prolongation';
  if (r.controle !== verdict || r.meta.controle !== verdict) return `controle « ${r.controle} », meta.controle « ${r.meta.controle} » : le verdict « ${verdict} » est attendu`;
  return null;
}

/**
 * La garde d'appel (§ 5.5, point 1 ; R8), puis la forme : null si l'entrée passe, sinon { motif, detail }. Jamais
 * d'exception. `divergent` ne passe que pour le point 2 (une rangée à nous) : il n'écrit jamais de rangée.
 */
export function gardeDAppel365(entree) {
  const v = entree?.verdict;
  const r = entree?.rangee;
  if (!VERDICTS_ECRITS_365.includes(v) && v !== 'divergent') return { motif: 'verdict-interdit', detail: `verdict « ${v ?? 'absent'} »` };
  if (!r || typeof r !== 'object') return { motif: 'rangee-mal-formee', detail: 'rangée absente' };
  const jourValide = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(Date.parse(`${r.date}T00:00:00Z`)) && jourDecale365(r.date, 0) === r.date;
  if (!jourValide) return { motif: 'rangee-mal-formee', detail: `date « ${r.date} »` };
  if (r.date < DEBUT_365) return { motif: 'avant-debut-365', detail: `${r.date} précède ${DEBUT_365}` };
  const faute = fauteDeRangee365(r, v);
  return faute ? { motif: 'rangee-mal-formee', detail: faute } : null;
}

/** La clé du voisinage d'une entrée : la compétition, le jour, les deux listes d'identifiants, les noms, la référence. */
export function cleDeVoisinage365(entree) {
  const r = entree.rangee;
  return { league: r.league, date: r.date, idsDomicile: listeDIds365(entree.idsDomicile, r.home_id), idsExterieur: listeDIds365(entree.idsExterieur, r.away_id), homeName: r.home_name, awayName: r.away_name, sourceRef: r.source_ref };
}

/**
 * Les paramètres de SQL_365.voisinage (§ 5.5, point 3), dans l'ordre : la compétition, le jour ± 1, la référence à
 * écarter (une rangée retrouvée par son propre source_ref n'est pas une voisine), les identifiants dans les deux sens,
 * puis les noms exacts dans les deux sens (les vieilles rangées sans identifiant).
 */
export function parametresDuVoisinage365(cle) {
  const dom = JSON.stringify(listeDIds365(cle.idsDomicile, cle.homeId));
  const ext = JSON.stringify(listeDIds365(cle.idsExterieur, cle.awayId));
  return [cle.league, jourDecale365(cle.date, -1), jourDecale365(cle.date, 1), cle.sourceRef ?? '', dom, ext, ext, dom, cle.homeName, cle.awayName, cle.awayName, cle.homeName];
}

/** Le sens d'une voisine : 'meme', 'inverse', ou null (par identifiants si elle a les deux, sinon par noms exacts). */
export function sensDuVoisin365(v, cle) {
  const dom = new Set(listeDIds365(cle.idsDomicile, cle.homeId));
  const ext = new Set(listeDIds365(cle.idsExterieur, cle.awayId));
  if (v.home_id && v.away_id) return dom.has(v.home_id) && ext.has(v.away_id) ? 'meme' : ext.has(v.home_id) && dom.has(v.away_id) ? 'inverse' : null;
  if (v.home_name === cle.homeName && v.away_name === cle.awayName) return 'meme';
  return v.home_name === cle.awayName && v.away_name === cle.homeName ? 'inverse' : null;
}

/**
 * Ce que décident les voisines (§ 5.5, point 3 ; § 1.3, point 2) : null (aucune), { dejaConnue } (même sens, même
 * score), ou un refus : `desaccord-magasin` (score différent, variante 'score' ; ou fin inconnue au magasin face à une
 * prolongation chez 365Scores, variante 'fin-inconnue'), `sens-inverse`. Jamais rien d'écrit sur une voisine.
 */
export function issueDuVoisinage365(voisins, r) {
  if (!voisins.length) return null;
  const memes = voisins.filter((v) => v.sens === 'meme');
  if (!memes.length) return { motif: 'sens-inverse', voisin: voisins[0].match_key };
  const s365 = [r.home_goals, r.away_goals];
  const autre = memes.find((v) => v.home_goals !== r.home_goals || v.away_goals !== r.away_goals);
  if (autre) return { motif: 'desaccord-magasin', variante: 'score', voisin: autre.match_key, magasin: [autre.home_goals, autre.away_goals], s365 };
  const sansFin = memes.find((v) => v.meta?.noSheet && v.meta.kickoff == null && v.meta.reason == null);
  if (sansFin && PROLONGATIONS_365.has(r.meta?.reason)) return { motif: 'desaccord-magasin', variante: 'fin-inconnue', voisin: sansFin.match_key, magasin: s365, s365 };
  return { dejaConnue: true, voisin: memes[0].match_key };
}

/**
 * Une rangée à nous retrouvée par son source_ref (§ 5.5, point 2) : { motif } si le jour diffère (un match fini ne
 * change pas de date), sinon { maj } — null (rien à changer), { controle } (vers espn ou divergent : controle et
 * meta.controle seuls) ou { controle: 'corrige' } (le score et meta.reason aussi). Une correction de Pierre n'est
 * changée que par une autre ; `non-controle` ne remplace jamais rien.
 */
export function suiteParSourceRef365(trouvee, entree) {
  const r = entree.rangee;
  if (trouvee.date !== r.date) return { motif: 'source-ref-autre-date', detail: `rangée du ${trouvee.date}, entrée du ${r.date}` };
  const v = entree.verdict;
  if (v === 'corrige') {
    const meta = typeof trouvee.meta === 'string' ? json365(trouvee.meta) : trouvee.meta;
    const pareil = trouvee.controle === 'corrige' && meta?.controle === 'corrige' && trouvee.home_goals === r.home_goals && trouvee.away_goals === r.away_goals && (meta?.reason ?? null) === (r.meta.reason ?? null);
    return { maj: pareil ? null : { controle: 'corrige' } };
  }
  if (trouvee.controle === 'corrige' || !CONTROLES_APRES_COUP_365.includes(v) || trouvee.controle === v) return { maj: null };
  return { maj: { controle: v } };
}

const COLONNES_LUES_365 = 'match_key, match_id, date, league, home_name, away_name, home_id, away_id, fotmob_id, home_goals, away_goals, updated_at, events, meta, sources, source_ref, controle';
/** Les requêtes (préparées à chaque appel : une requête préparée appartient à une connexion). */
export const SQL_365 = Object.freeze({
  parSourceRef: `SELECT ${COLONNES_LUES_365} FROM matches WHERE source_ref = ?`,
  voisinage: [
    `SELECT ${COLONNES_LUES_365} FROM matches`,
    'WHERE league = ? AND date BETWEEN ? AND ? AND (source_ref IS NULL OR source_ref <> ?)',
    '  AND ((home_id IN (SELECT value FROM json_each(?)) AND away_id IN (SELECT value FROM json_each(?)))',
    '    OR (home_id IN (SELECT value FROM json_each(?)) AND away_id IN (SELECT value FROM json_each(?)))',
    '    OR ((home_id IS NULL OR away_id IS NULL) AND ((home_name = ? AND away_name = ?) OR (home_name = ? AND away_name = ?))))',
    'ORDER BY date, match_key'
  ].join('\n'),
  parCle: 'SELECT match_key, league, source_ref FROM matches WHERE match_key = ?',
  inserer: 'INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_id, away_id, fotmob_id, home_goals, away_goals, updated_at, events, lineups, meta, shotmap, sources, source_ref, controle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, ?)',
  controle: "UPDATE matches SET controle = ?, meta = json_set(COALESCE(meta, '{}'), '$.controle', ?) WHERE source_ref = ? AND match_key = ?",
  corrige: "UPDATE matches SET controle = 'corrige', home_goals = ?, away_goals = ?, updated_at = ?, meta = json_set(COALESCE(meta, '{}'), '$.controle', 'corrige', '$.reason', ?) WHERE source_ref = ? AND match_key = ?",
  deSource: `SELECT ${COLONNES_LUES_365} FROM matches WHERE source_ref LIKE '365:%' AND date >= ? ORDER BY date, match_key`
});

/**
 * Les valeurs de SQL_365.inserer, dans l'ordre (fotmob_id, lineups et shotmap y sont NULL en dur). Une prolongation
 * sans but garde « [] » : butsA90 (dayTable.js) en tire 0-0 à la 90e, là où NULL laisserait le pari en attente.
 */
export function valeursAInserer365(r) {
  return [r.match_key, r.match_id, r.date, r.league, r.home_name, r.away_name, r.home_id, r.away_id, r.home_goals, r.away_goals, r.updated_at,
    Array.isArray(r.events) ? JSON.stringify(r.events) : null, JSON.stringify(r.meta), JSON.stringify(r.sources), r.source_ref, r.controle];
}

const lue365 = (row) => (row ? { ...row, events: json365(row.events), meta: json365(row.meta), sources: json365(row.sources) } : null);

/** En lecture seule : les voisines d'une rencontre (§ 5.5, point 3), chacune avec son `sens`, pour resultats365 avant feuille() (H.1). */
export function voisinsAuMagasin(cle, { database = openDb() } = {}) {
  return database.prepare(SQL_365.voisinage).all(...parametresDuVoisinage365(cle)).map((row) => ({ ...lue365(row), sens: sensDuVoisin365(row, cle) }));
}

/** Pour les témoins : les rangées `source_ref LIKE '365:%'` depuis le jour `depuis` (toutes par défaut). */
export function rangeesDeSource365({ depuis = '0000-01-01', database = openDb() } = {}) {
  return database.prepare(SQL_365.deSource).all(depuis).map(lue365);
}

/**
 * Écrit les rangées 365Scores (§ 5.5, points 1 à 6), en BEGIN IMMEDIATE comme upsertMatches. Rend
 * { crees, misAJour, dejaConnues, aNous, refus: [{ source_ref, motif, … }] } : chaque entrée compte une seule fois,
 * dans crees, dejaConnues, aNous (retrouvée par son source_ref, changée ou non ; misAJour compte les changées) ou refus.
 */
export function ecrireRangees365(entrees, { database = openDb() } = {}) {
  const bilan = { crees: 0, misAJour: 0, dejaConnues: 0, aNous: [], refus: [] };
  const refuser = (entree, motif, plus = {}) => bilan.refus.push({ source_ref: typeof entree?.rangee?.source_ref === 'string' ? entree.rangee.source_ref : null, motif, ...plus });
  const st = Object.fromEntries(Object.entries(SQL_365).map(([k, sql]) => [k, database.prepare(sql)]));
  const maintenant = new Date().toISOString();
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const entree of Array.isArray(entrees) ? entrees : []) {
      const garde = gardeDAppel365(entree);
      if (garde) { refuser(entree, garde.motif, { detail: garde.detail }); continue; }
      const r = entree.rangee;
      const trouvee = st.parSourceRef.get(r.source_ref);
      if (trouvee) {
        const suite = suiteParSourceRef365(trouvee, entree);
        if (suite.motif) { refuser(entree, suite.motif, { detail: suite.detail }); continue; }
        let change = false;
        if (suite.maj?.controle === 'corrige') change = st.corrige.run(r.home_goals, r.away_goals, maintenant, r.meta.reason ?? null, r.source_ref, trouvee.match_key).changes > 0;
        else if (suite.maj) change = st.controle.run(suite.maj.controle, suite.maj.controle, r.source_ref, trouvee.match_key).changes > 0;
        if (change) bilan.misAJour++;
        const lue = lue365(st.parSourceRef.get(r.source_ref));
        bilan.aNous.push({ source_ref: lue.source_ref, match_key: lue.match_key, date: lue.date, league: lue.league, home_name: lue.home_name, away_name: lue.away_name, home_goals: lue.home_goals, away_goals: lue.away_goals, reason: lue.meta?.reason ?? null, controle: lue.controle, misAJour: change });
        continue;
      }
      if (entree.verdict === 'divergent') { refuser(entree, 'verdict-interdit', { detail: '« divergent » ne change que le contrôle d’une rangée à nous ; il n’en écrit jamais' }); continue; }
      const cle = cleDeVoisinage365(entree);
      const voisins = st.voisinage.all(...parametresDuVoisinage365(cle)).map((row) => ({ ...lue365(row), sens: sensDuVoisin365(row, cle) }));
      const issue = issueDuVoisinage365(voisins, r);
      if (issue?.dejaConnue) { bilan.dejaConnues++; continue; }
      if (issue) { const { motif, ...plus } = issue; refuser(entree, motif, plus); continue; }
      const prise = st.parCle.get(r.match_key);
      if (prise) { refuser(entree, 'collision-de-cle', { detail: `« ${r.match_key} » déjà pris (${prise.league})`, voisin: prise.match_key }); continue; }
      st.inserer.run(...valeursAInserer365(r));
      bilan.crees++;
    }
    database.exec('COMMIT');
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
  return bilan;
}

// [365, séance 1 : ajout pur, fin]
export const __testing = { resolvePlayerKey, unpercent, teamDdl, playerDdl, DDL };
// [365, séance 1 : ajout pur, début]
/**
 * -----------------------------------------------------------------------
 * LOT E2a (07/12/2026) : les statistiques d'équipe 365Scores au magasin
 * (conception E2a v2, § 4 et § 5 ; relecture B1, I1, I3, m6, m14). Bloc
 * marqué comme ceux de la séance 1 : le témoin d'ajout pur
 * (ajouts365.test.mjs) ne connaît que cette marque.
 *   completerStatistiques365 — UNE porte : l'UPDATE de la rangée par son
 *     source_ref ET sa match_key, jamais une rangée que FotMob a écrite
 *     (meta.rev) ; team_stats seulement si cet UPDATE a changé UNE rangée ;
 *     updated_at et sources n'avancent que si des chiffres sont écrits
 *     (B1 : sinon la table du jour ne relit jamais la rangée) ; la marque
 *     meta.stats365 passe par json(?) ; une transaction courte par match.
 *   listeStatistiques365 — la liste de travail, lue en base, sans repère.
 *   rangeesSansStatistiques365 — les rangées sans chiffres, pour le bilan.
 * Rien n'est jamais supprimé ; ni controle ni meta.reason ne sont touchés.
 * La traduction (statistiques365.js) est pure : jamais `stats[c.key]`.
 * Lot Q6 (13/12/2026, révision 2 : les attendus ; synthèse E2a m4, m6, m7, m8) :
 *   m4 — `dejaEcrite` lit revisionEcrite365 (ecritRevision gardé d'une marque
 *     à l'autre) ; une marque « ecrit » dont l'entrée n'a aucune valeur pour
 *     les colonnes neuves de la révision devient « vide » (rien-de-neuf) de
 *     cette révision, relue une fois le lendemain ; rien d'écrit n'est perdu.
 *   m6 — un nombre n'écrase jamais un nombre dans team_stats : la valeur
 *     déjà là reste, la neuve est comptée « gardees ».
 *   m7 — « ecrit » sans aucune valeur proposée, sur une rangée jamais écrite :
 *     ROLLBACK, refus « aucun-chiffre ».
 *   m8 — relire et la porte exigent un contrôle espn, non-controle ou corrige ;
 *     date de la marque en ISO exacte, entiers et plafond (fauteDEntreeStats365).
 *   D5 — competitionsAvecXg365 : les compétitions où un expected_goals de
 *     365Scores est déjà écrit (une requête par passe, pour les relectures).
 * Lot Q6-b (13/12/2026, relecture du lot Q6) :
 *   C3 — « ecrit » dont toutes les valeurs sont dans des colonnes exclues
 *     pour la compétition (Russie, Portugal : xG et xGOT seuls), sur une
 *     rangée jamais écrite : « vide » valeurs-exclues, le calendrier des
 *     « vide » (plus redemandée à chaque passe) ; m7 reste pour une entrée
 *     sans aucune valeur.
 *   C4 — une rangée déjà « ecrit » sous la révision de l'entrée ou une plus
 *     récente : refus « deja-a-jour », rien ne change.
 *   C5 — `xg` : les matchs dont l'expected_goals (l'ancre) est écrit.
 * -----------------------------------------------------------------------
 */
import { COLONNES_365 as COLONNES_STATS_365, EXCLUSIONS_365 as EXCLUSIONS_STATS_365, colonnesAEcrire365, adresseStatistiques365, ESSAIS_MAX_STATS_365, DELAI_REPRISE_STATS_365_MS, revisionEcrite365, marqueStatistiques365, fauteDeValeur365, fauteDeDate365 } from '../sources365/statistiques365.js';
import { ANCRE_ATTENDUS_365 as ANCRE_ATTENDUS_STATS_365 } from '../sources365/statistiques365.js'; // lot Q6-b (C5)

/** Les rangées que lit E2a : les nôtres, écrites (jamais « divergent »), du 30/11 au plus tôt, jamais touchées par FotMob. */
export const CONTROLES_STATS_365 = Object.freeze(['espn', 'non-controle', 'corrige']);
const ETATS_MARQUE_STATS_365 = new Set(['ecrit', 'vide', 'refus']);
const COLONNES_TEAM_STATS_365 = new Set(TEAM_COLUMNS.map((c) => c.column));
const BASE_STATS_365 = "source_ref LIKE '365:%' AND controle IN ('espn', 'non-controle', 'corrige') AND date >= ? AND json_extract(meta, '$.rev') IS NULL";
// Lot E2a-b (m1) : + home_goals, away_goals (le côté recoupé par le score de la réponse game/stats).
const LUES_STATS_365 = "match_key, date, league, home_name, away_name, home_id, away_id, home_goals, away_goals, source_ref, controle, json_extract(meta, '$.reason') AS reason, json_extract(meta, '$.kickoff') AS kickoff, json_extract(meta, '$.stats365') AS stats365";
export const SQL_STATS_365 = Object.freeze({
  // Lot Q6 (m8 a) : relire et la porte exigent un contrôle lu par E2a (jamais « divergent ») ; protection du magasin
  // lui-même, plus seulement de l'appelant (la liste).
  relire: "SELECT match_key, league, sources, json_extract(meta, '$.stats365') AS stats365 FROM matches WHERE source_ref = ? AND match_key = ? AND controle IN ('espn', 'non-controle', 'corrige')",
  // LA porte (m6) : drapeau « chiffres », instant, marque, drapeau « chiffres », sources, source_ref, match_key.
  porte: [
    'UPDATE matches SET',
    '  updated_at = CASE WHEN ? = 1 THEN ? ELSE updated_at END,',
    "  meta = json_set(COALESCE(meta, '{}'), '$.stats365', json(?)),",
    '  sources = CASE WHEN ? = 1 THEN ? ELSE sources END',
    "WHERE source_ref = ? AND match_key = ? AND json_extract(meta, '$.rev') IS NULL AND controle IN ('espn', 'non-controle', 'corrige')"
  ].join('\n'),
  // Lot Q6 (m6) : les deux lignes de team_stats du match, lues dans la transaction (un nombre n'écrase jamais un nombre).
  equipes: 'SELECT * FROM team_stats WHERE match_key = ?',
  // Lot Q6 (D5) : les compétitions où l'étape a déjà écrit au moins un expected_goals de 365Scores — nos rangées (jamais
  // FotMob : meta.rev), écrites sous une révision qui permet les attendus (revisionEcrite365 en SQL : la révision d'une
  // marque « ecrit », sinon ecritRevision). Paramètres : depuis, la révision des attendus. Une requête par passe au plus.
  avecXg: [
    'SELECT DISTINCT m.league AS league FROM matches m',
    'JOIN team_stats t ON t.match_key = m.match_key',
    "WHERE m.source_ref LIKE '365:%' AND m.controle IN ('espn', 'non-controle', 'corrige') AND m.date >= ? AND json_extract(m.meta, '$.rev') IS NULL",
    '  AND t.expected_goals IS NOT NULL',
    "  AND COALESCE(CASE WHEN json_extract(m.meta, '$.stats365.etat') = 'ecrit' THEN json_extract(m.meta, '$.stats365.revision') ELSE json_extract(m.meta, '$.stats365.ecritRevision') END, 0) >= ?",
    'ORDER BY m.league'
  ].join('\n'),
  // La liste (I3) : depuis, révision, essais au plus, seuil des 24 h, prioritaires (JSON), limite (-1 : aucune).
  // Lot E2a-b (I2 (d)) : une marque « vide » / « refus » d'une révision plus ancienne revient, comme « ecrit »
  // (les essais se comptent par révision) ; même nombre de paramètres, dans le même ordre.
  liste: [
    `SELECT ${LUES_STATS_365} FROM matches`,
    `WHERE ${BASE_STATS_365}`,
    "  AND (json_extract(meta, '$.stats365') IS NULL",
    "    OR (json_extract(meta, '$.stats365.etat') IN ('ecrit', 'vide', 'refus') AND COALESCE(json_extract(meta, '$.stats365.revision'), 0) < ?)",
    "    OR (json_extract(meta, '$.stats365.etat') IN ('vide', 'refus') AND COALESCE(json_extract(meta, '$.stats365.essais'), 0) < ? AND json_extract(meta, '$.stats365.le') <= ?))",
    "ORDER BY CASE WHEN match_key IN (SELECT value FROM json_each(?)) THEN 0 ELSE 1 END, date DESC, COALESCE(json_extract(meta, '$.kickoff'), '') DESC, match_key",
    'LIMIT ?'
  ].join('\n'),
  // Lot Q6 (m4) : une rangée qui a déjà ses chiffres (ecritRevision : relecture sans colonne neuve) n'est pas « sans ».
  sans: [
    `SELECT ${LUES_STATS_365} FROM matches`,
    `WHERE ${BASE_STATS_365}`,
    "  AND COALESCE(json_extract(meta, '$.stats365.etat'), '') <> 'ecrit'",
    "  AND json_extract(meta, '$.stats365.ecritRevision') IS NULL",
    'ORDER BY date DESC, match_key'
  ].join('\n')
});

/**
 * Une entrée de completerStatistiques365 : null si elle passe, sinon la faute en clair (refus, jamais d'exception).
 * Lot Q6 (m8 b, c) : la date de la marque en ISO exacte (fauteDeDate365 : la liste la compare en TEXTE) ; chaque valeur
 * gardée par fauteDeValeur365 (entier pour une colonne entière, 100 au plus) ; `ecritRevision`, s'il est là, un entier
 * de 1 à la révision de l'entrée (m4). L'écrivain ne le recopie jamais : il pose celui qu'il relit dans la base.
 */
export function fauteDEntreeStats365(e, colonnes = COLONNES_STATS_365) {
  if (!e || typeof e !== 'object') return 'entrée absente';
  if (typeof e.source_ref !== 'string' || !/^365:[1-9]\d*$/.test(e.source_ref)) return `source_ref « ${e.source_ref} »`;
  if (typeof e.match_key !== 'string' || e.match_key === '') return 'match_key vide';
  if (Number(e.gameId) !== Number(e.source_ref.slice(4))) return `gameId ${e.gameId} : ${e.source_ref} attendu`;
  if (!Number.isInteger(e.revision) || e.revision < 1) return `révision « ${e.revision} »`;
  const m = e.marque;
  if (!m || typeof m !== 'object' || Array.isArray(m) || !ETATS_MARQUE_STATS_365.has(m.etat)) return 'marque : ecrit, vide ou refus';
  if (!Number.isInteger(m.essais) || m.essais < 1 || typeof m.le !== 'string' || !Number.isFinite(Date.parse(m.le)) || m.revision !== e.revision || Number(m.gameId) !== Number(e.gameId)) return 'marque mal formée';
  const date = fauteDeDate365(m.le);
  if (date) return `marque mal formée : ${date}`;
  if (m.ecritRevision !== undefined && !(Number.isInteger(m.ecritRevision) && m.ecritRevision >= 1 && m.ecritRevision <= e.revision)) return `marque mal formée : ecritRevision « ${m.ecritRevision} »`;
  if (m.etat !== 'ecrit') return null;
  for (const camp of ['home', 'away']) {
    const v = e.colonnes?.[camp];
    if (!v || typeof v !== 'object' || Array.isArray(v)) return `colonnes du camp ${camp} absentes`;
    for (const [col, x] of Object.entries(v)) {
      if (!COLONNES_TEAM_STATS_365.has(col)) return `colonne inconnue « ${col} »`;
      const faute = fauteDeValeur365(col, x, colonnes);
      if (faute) return `${faute} [${camp}]`;
    }
  }
  return null;
}

/**
 * Complète nos rangées (§ 4). Une entrée : { source_ref, match_key, gameId, revision, marque, colonnes?: { home, away } }
 * (colonnes : celles de traduireStatistiques365, pour une marque « ecrit »). Rend { ecrits, marques, colonnes, exclues,
 * refus: [{ source_ref, motif, detail }] } : `ecrits` = matchs dont des chiffres sont écrits, `marques` = marques
 * posées sans chiffre, `colonnes` = valeurs écrites, `exclues` = colonnes refusées par la compétition (I1). Seules les
 * colonnes que la révision permet pour la ligue relue en base, et que la marque d'avant n'avait pas, sont écrites ;
 * toutes les autres passent à NULL, donc ne changent rien (COALESCE). Une erreur de la base : ROLLBACK, puis levée.
 * Lot Q6 : + `gardees` (m6 : valeurs neuves non écrites parce qu'un nombre était déjà là), `rienDeNeuf` (m4 : marques
 * « ecrit » devenues « vide » rien-de-neuf), `attendus` (matchs dont au moins un attendu est écrit) ; refus
 * « aucun-chiffre » (m7). La marque posée garde `ecritRevision` relu dans la base (jamais celui de l'appelant).
 * `exclusions` : celles de statistiques365.js par défaut (une table d'exclusions fabriquée pour les essais seulement).
 * Lot Q6-b : + `xg` (C5 : matchs dont l'expected_goals est écrit ; un xA seul n'y compte pas) ; « vide » valeurs-exclues
 * (C3) ; refus « deja-a-jour » (C4).
 */
export function completerStatistiques365(entrees, { database = openDb(), maintenant = null, colonnes = COLONNES_STATS_365, exclusions = EXCLUSIONS_STATS_365 } = {}) {
  const bilan = { ecrits: 0, marques: 0, colonnes: 0, exclues: 0, gardees: 0, rienDeNeuf: 0, attendus: 0, xg: 0, refus: [] };
  const relire = database.prepare(SQL_STATS_365.relire);
  const porte = database.prepare(SQL_STATS_365.porte);
  const equipes = database.prepare(SQL_STATS_365.equipes);
  const team = prepared(database).team;
  const attendus = new Set(colonnes.filter((l) => l.famille === 'attendus').map((l) => l.colonne));
  const quand = typeof maintenant === 'string' && Number.isFinite(Date.parse(maintenant)) ? maintenant : new Date().toISOString();
  for (const e of Array.isArray(entrees) ? entrees : []) {
    const faute = fauteDEntreeStats365(e, colonnes);
    if (faute) {
      bilan.refus.push({ source_ref: typeof e?.source_ref === 'string' ? e.source_ref : null, motif: 'entree-mal-formee', detail: faute });
      continue;
    }
    database.exec('BEGIN IMMEDIATE');
    try {
      const row = relire.get(e.source_ref, e.match_key);
      if (!row) {
        database.exec('ROLLBACK');
        bilan.refus.push({ source_ref: e.source_ref, motif: 'rangee-absente', detail: `aucune rangée ${e.source_ref} sous « ${e.match_key} » que l’étape lit (contrôle espn, non-controle ou corrige)` });
        continue;
      }
      const avant = json365(row.stats365);
      // Lot Q6-b (C4, relecture Q6, constat I) : déjà « ecrit » sous la révision de l'entrée, ou une plus récente (deux
      // passes qui se chevauchent, un outil) : rien ne change — ni chiffre, ni marque, ni updated_at, ni sources.
      if (avant?.etat === 'ecrit' && Number.isInteger(avant.revision) && avant.revision >= e.revision) {
        database.exec('ROLLBACK');
        bilan.refus.push({ source_ref: e.source_ref, motif: 'deja-a-jour', detail: `rangée déjà « ecrit » sous la révision ${avant.revision} (entrée de révision ${e.revision}) : rien n’est changé` });
        continue;
      }
      // m4 (lot Q6) : la révision des chiffres déjà écrits, gardée d'une marque à l'autre (ecritRevision).
      const dejaEcrite = revisionEcrite365(avant);
      const choix = e.marque.etat === 'ecrit' ? colonnesAEcrire365({ revision: e.revision, avant: dejaEcrite, league: row.league, colonnes, exclusions }) : { ecrire: [], exclues: [] };
      const aEcrire = new Set(choix.ecrire);
      // m6 (lot Q6) : les valeurs déjà dans team_stats, par camp ; un nombre n'en remplace jamais un autre.
      const deja = Object.fromEntries((choix.ecrire.length ? equipes.all(e.match_key) : []).map((l) => [l.side, l]));
      const valeurs = {};
      let n = 0;
      let proposees = 0;
      let gardees = 0;
      let attendusEcrits = 0;
      let xgEcrit = false; // lot Q6-b (C5) : l'expected_goals (l'ancre des attendus) écrit pour au moins un camp
      for (const camp of ['home', 'away']) {
        valeurs[camp] = TEAM_COLUMNS.map((c) => {
          const x = aEcrire.has(c.column) ? e.colonnes[camp][c.column] ?? null : null;
          if (x === null) return null;
          proposees += 1;
          const ancien = deja[camp]?.[c.column];
          if (ancien !== null && ancien !== undefined) {
            gardees += 1;
            return null;
          }
          n += 1;
          if (attendus.has(c.column)) attendusEcrits += 1;
          if (c.column === ANCRE_ATTENDUS_STATS_365) xgEcrit = true;
          return x;
        });
      }
      let marque = e.marque;
      if (marque.etat === 'ecrit' && proposees === 0 && dejaEcrite === null) {
        // Lot Q6-b (C3, relecture Q6, constat H) : toutes les valeurs de la réponse sont dans des colonnes exclues pour la
        // compétition (une rangée de Russie ou du Portugal qui n'a que xG et xGOT) : « vide » valeurs-exclues, qui suit le
        // calendrier des « vide » (relue une fois le lendemain, puis plus jamais sous cette révision).
        const exclueAvecValeur = choix.exclues.some((c) => ['home', 'away'].some((camp) => (e.colonnes[camp][c] ?? null) !== null));
        if (!exclueAvecValeur) {
          // m7 (lot Q6) : « ecrit » sans aucune valeur, sur une rangée jamais écrite : rien, la rangée reste à lire.
          database.exec('ROLLBACK');
          bilan.refus.push({ source_ref: e.source_ref, motif: 'aucun-chiffre', detail: 'marque « ecrit » sans aucune valeur à écrire : rien n’est écrit' });
          continue;
        }
        marque = marqueStatistiques365({ etat: 'vide', motif: 'valeurs-exclues', avant, le: marque.le, gameId: e.gameId, revision: e.revision });
      } else if (marque.etat === 'ecrit' && proposees === 0) {
        // m4 (lot Q6) : une relecture sans valeur pour les colonnes neuves : « vide » de la révision, relue le lendemain.
        marque = marqueStatistiques365({ etat: 'vide', motif: 'rien-de-neuf', avant, le: marque.le, gameId: e.gameId, revision: e.revision });
        bilan.rienDeNeuf += 1;
      } else {
        // m4 : ecritRevision relu dans la base (une marque « ecrit » ne le porte pas, sa révision le dit).
        const { ecritRevision: _appelant, ...reste } = marque;
        marque = marque.etat === 'ecrit' || dejaEcrite === null ? reste : { ...reste, ecritRevision: dejaEcrite };
      }
      const chiffres = n > 0;
      let sources = row.sources;
      if (chiffres) {
        const liste = json365(row.sources);
        const adresse = adresseStatistiques365(e.gameId);
        if (Array.isArray(liste)) sources = JSON.stringify(liste.includes(adresse) ? liste : [...liste, adresse]);
      }
      const changes = porte.run(chiffres ? 1 : 0, quand, JSON.stringify(marque), chiffres ? 1 : 0, sources, e.source_ref, e.match_key).changes;
      if (changes !== 1) {
        database.exec('ROLLBACK');
        bilan.refus.push({ source_ref: e.source_ref, motif: 'porte-fermee', detail: 'rangée touchée par FotMob (meta.rev), ou contrôle que l’étape ne lit pas : rien n’est écrit' });
        continue;
      }
      if (chiffres) {
        for (const camp of ['home', 'away']) team.run(e.match_key, camp, ...valeurs[camp]);
        bilan.ecrits += 1;
        bilan.colonnes += n;
        if (attendusEcrits) bilan.attendus += 1;
        if (xgEcrit) bilan.xg += 1; // lot Q6-b (C5)
      } else bilan.marques += 1;
      bilan.exclues += choix.exclues.length;
      bilan.gardees += gardees;
      database.exec('COMMIT');
    } catch (error) {
      try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
      throw error;
    }
  }
  return bilan;
}

const lueStats365 = (row) => ({
  source_ref: row.source_ref, match_key: row.match_key, gameId: Number(String(row.source_ref).slice(4)), date: row.date, league: row.league,
  home_name: row.home_name, away_name: row.away_name, home_id: row.home_id, away_id: row.away_id, controle: row.controle,
  home_goals: row.home_goals ?? null, away_goals: row.away_goals ?? null,
  reason: row.reason ?? null, kickoff: row.kickoff ?? null, marque: json365(row.stats365)
});

/**
 * La liste de travail (§ 5, I3), lue en base : nos rangées écrites depuis `depuis`, jamais touchées par FotMob, sans
 * marque, ou « vide »/« refus » à moins de 2 essais et posée il y a 24 h au moins, ou « ecrit », « vide » ou « refus »
 * sous une révision plus ancienne que `revision` (lot E2a-b, I2 (d)). D'abord les `prioritaires` (match_key liées à un pari ou à un pronostic gelé, données par
 * l'étape), puis du plus récent au plus ancien. Aucun fichier lu. La même règle, en clair : aReprendre365.
 */
export function listeStatistiques365({ revision, depuis = '2026-11-30', maintenant, limite = null, prioritaires = [], database = openDb() } = {}) {
  if (!Number.isInteger(revision) || revision < 1) throw new TypeError('listeStatistiques365 : révision entière attendue');
  const t = typeof maintenant === 'number' ? maintenant : Date.parse(maintenant);
  if (!Number.isFinite(t)) throw new TypeError('listeStatistiques365 : `maintenant` attendu (ms ou ISO)');
  const seuil = new Date(t - DELAI_REPRISE_STATS_365_MS).toISOString();
  const cles = JSON.stringify((Array.isArray(prioritaires) ? prioritaires : []).filter((k) => typeof k === 'string'));
  const lim = Number.isInteger(limite) && limite >= 0 ? limite : -1;
  return database.prepare(SQL_STATS_365.liste).all(depuis, revision, ESSAIS_MAX_STATS_365, seuil, cles, lim).map(lueStats365);
}

/** Le bilan de l'étape (I5) : nos rangées écrites depuis `depuis`, jamais touchées par FotMob, sans marque « ecrit ». */
export function rangeesSansStatistiques365({ depuis = '2026-11-30', database = openDb() } = {}) {
  return database.prepare(SQL_STATS_365.sans).all(depuis).map(lueStats365);
}

/**
 * Lot Q6 (D5) : les compétitions où l'étape a déjà écrit au moins un expected_goals de 365Scores — nos rangées depuis
 * `depuis`, jamais touchées par FotMob, dont la marque dit des chiffres écrits sous une révision ≥ `revision` (la
 * révision des attendus, revisionDesAttendus365). UNE requête, petite (une jointure sur nos rangées depuis le 30/11) :
 * l'étape l'appelle au plus une fois par passe, et seulement quand elle a des relectures à ranger. Rend les noms, triés.
 */
export function competitionsAvecXg365({ depuis = '2026-11-30', revision, database = openDb() } = {}) {
  if (!Number.isInteger(revision) || revision < 1) throw new TypeError('competitionsAvecXg365 : révision entière attendue');
  return database.prepare(SQL_STATS_365.avecXg).all(depuis, revision).map((r) => r.league);
}
// [365, séance 1 : ajout pur, fin]
// [365, séance 1 : ajout pur, début]

/**
 * -----------------------------------------------------------------------
 * LOT D-2a (14/12/2026) : les classements officiels de 365Scores au magasin
 * (conception D v2, § 4 ; additif v3, § 3 et B18). Bloc marqué comme ceux
 * de la séance 1 : le témoin d'ajout pur (ajouts365.test.mjs) ne connaît
 * que cette marque. La table des marques, `standings_official_sources`,
 * est créée plus haut (bloc du DDL, juste après `standings_official`).
 *   listeDesClassements365 — les compétitions qui ont une table, et leurs
 *     saisons : l'étape D en tire les compétitions suivies.
 *   lireTablesPourClassements365 — les tables des trois saisons les plus
 *     récentes d'une compétition (texte `rows` tel quel, son sha1, `ord`,
 *     `fetched_at`) et leurs marques : ce que lit le plan, et ce que la
 *     porte de l'écrivain revérifie.
 *   matchsRecentsPourClassements365 — les matchs à score d'une plage de
 *     jours (la nuit, le hors-saison, la phase d'avant incomplète) ; lot
 *     D-2a-b (constat L) : les quatre champs lus de `meta` seulement, et
 *     les compétitions suivies seulement quand l'étape les donne.
 *   ecrireClassements365 — UNE transaction par compétition, dans l'ordre :
 *     la porte (le `fetched_at`, le sha1 de `rows` et l'`ord` de la lecture,
 *     sinon refus « table-changee »), les gardes rejouées (gardes365), les
 *     réécritures (UPDATE à une ligne, jamais l'INSERT … ON CONFLICT de
 *     upsertOfficialStandings, qui réécrirait fotmob_league_id et
 *     fotmob_season), le passage en tête, les tables neuves (clé déjà
 *     prise : refus « nom-deja-pris »), puis les marques, toutes au même
 *     `maintenant`. Toute autre erreur : ROLLBACK, rien d'écrit, l'erreur
 *     remonte. Lot D-2a-b (constat A) : l'étape en fait un échec de LA
 *     compétition ; un verrou, ou deux compétitions en erreur, sans réussite entre elles (lot D-2h),
 *     l'arrêtent pour la passe (« magasin »). Avant le BEGIN : TypeError
 *     sur un `maintenant` qui n'est pas l'ISO canonique (constat J), erreur
 *     claire sans la table des marques (constat H).
 *   provenanceDesClassements — la source et la date d'UNE table, pour
 *     l'écran : celles de sa marque si la marque est de ce relevé, sinon
 *     « FotMob » (et toujours « FotMob » sur une base sans la table des
 *     marques).
 * Aucune autre table n'est touchée ; rien n'est jamais supprimé.
 * -----------------------------------------------------------------------
 */
import { createHash as createHashClassements365 } from 'node:crypto';
import { gardes365 as gardesClassements365 } from '../sources365/classements365.js';

/** Les sources d'un classement officiel et leur libellé (provenance, écran). */
const LIBELLES_CLASSEMENTS_365 = Object.freeze({ '365scores': '365Scores', fotmob: 'FotMob' });
/** Les colonnes d'une marque, dans l'ordre de la table `standings_official_sources`. */
const COLONNES_MARQUES_365 = 'league, season, table_name, source, fetched_at, verifie_le, competition_365, season_365, stage_365, group_365, nom_365, phase_courante_365';

/** Le sha1 du texte `rows` d'une table, tel que la base le garde : la lecture le donne au plan, la porte le recalcule. */
const sha1Classement365 = (texte) => createHashClassements365('sha1').update(String(texte), 'utf8').digest('hex');

/** La table des marques existe-t-elle ? Une base d'avant D (ou jamais ouverte en écriture depuis) ne l'a pas (T46). */
const tableDesMarques365 = (database) => Boolean(database.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'standings_official_sources'").get());

/** Le `meta` d'une rencontre, lu en objet (null s'il est absent ou illisible). */
function metaDuClassement365(texte) {
  if (typeof texte !== 'string' || texte === '') return null;
  try {
    const v = JSON.parse(texte);
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

/** Les compétitions qui ont au moins une table officielle : [{ league, saisons }], saisons croissantes. */
export function listeDesClassements365({ database = openDb() } = {}) {
  const parLigue = new Map();
  for (const r of database.prepare('SELECT league, season FROM standings_official GROUP BY league, season ORDER BY league, season').all()) {
    if (!parLigue.has(r.league)) parLigue.set(r.league, []);
    parLigue.get(r.league).push(Number(r.season));
  }
  return [...parLigue].map(([league, saisons]) => ({ league, saisons }));
}

/**
 * Les tables d'une compétition pour le plan (v2 § 4.1) : celles de ses trois saisons les plus récentes au magasin (S − 1,
 * S et S + 1 quand D a déjà ouvert S + 1 ; sinon S − 2, S − 1 et S), avec leurs marques. Rend { tables: [{ season,
 * tableName, ord, fetchedAt, rowsTexte, sha1 }], marques: [lignes de standings_official_sources] } ; marques [] sans la
 * table des marques.
 */
export function lireTablesPourClassements365(league, { database = openDb() } = {}) {
  const L = String(league ?? '');
  const saisons = database.prepare('SELECT DISTINCT season FROM standings_official WHERE league = ? ORDER BY season DESC LIMIT 3').all(L).map((r) => Number(r.season));
  if (saisons.length === 0) return { tables: [], marques: [] };
  const liste = JSON.stringify(saisons);
  const tables = database
    .prepare('SELECT season, table_name, ord, fetched_at, rows FROM standings_official WHERE league = ? AND season IN (SELECT value FROM json_each(?)) ORDER BY season, ord, table_name')
    .all(L, liste)
    .map((r) => ({ season: Number(r.season), tableName: r.table_name, ord: Number(r.ord), fetchedAt: r.fetched_at, rowsTexte: r.rows, sha1: sha1Classement365(r.rows) }));
  const marques = tableDesMarques365(database)
    ? database.prepare(`SELECT ${COLONNES_MARQUES_365} FROM standings_official_sources WHERE league = ? AND season IN (SELECT value FROM json_each(?)) ORDER BY season, table_name`).all(L, liste).map((r) => ({ ...r }))
    : [];
  return { tables, marques };
}

/**
 * Les matchs à score du magasin datés de `depuis` (compris) à `avant` (exclu), en jours AAAA-MM-JJ : [{ league, date, meta }].
 * Lot D-2a-b (constat L) : `meta` ne porte plus que les quatre champs que l'étape lit (kickoff, reason, leagueKey, round :
 * le coup d'envoi et countsForTable), tirés par json_extract dans la base (un champ absent → null ; un `meta` absent,
 * illisible ou qui n'est pas un objet → meta null) ; `ligues` (facultatif, la liste des compétitions suivies) restreint la
 * lecture à ces compétitions ([] → aucune).
 */
export function matchsRecentsPourClassements365({ depuis, avant, ligues, database = openDb() } = {}) {
  const jour = /^\d{4}-\d{2}-\d{2}$/;
  if (!jour.test(String(depuis)) || !jour.test(String(avant))) throw new TypeError('matchsRecentsPourClassements365 : `depuis` et `avant` attendus (AAAA-MM-JJ)');
  if (ligues !== undefined && ligues !== null && (!Array.isArray(ligues) || !ligues.every((x) => typeof x === 'string'))) {
    throw new TypeError('matchsRecentsPourClassements365 : `ligues` attendu (liste de noms de compétition)');
  }
  const parLigue = Array.isArray(ligues);
  if (parLigue && ligues.length === 0) return [];
  // Un CASE imbriqué : json_type n'est jamais appelé sur un texte illisible (il lèverait « malformed JSON »).
  const champs = "CASE WHEN json_valid(meta) THEN CASE WHEN json_type(meta) = 'object' THEN json_extract(meta, '$.kickoff', '$.reason', '$.leagueKey', '$.round') END END AS champs";
  const filtre = parLigue ? ' AND league IN (SELECT value FROM json_each(?))' : '';
  const parametres = parLigue ? [depuis, avant, JSON.stringify(ligues)] : [depuis, avant];
  return database
    .prepare(`SELECT league, date, ${champs} FROM matches WHERE date >= ? AND date < ? AND home_goals IS NOT NULL AND away_goals IS NOT NULL${filtre} ORDER BY league, date`)
    .all(...parametres)
    .map((r) => {
      // json_extract à plusieurs chemins rend un tableau JSON, dans l'ordre des chemins (null pour un champ absent).
      const v = metaDuClassement365(r.champs);
      const meta = Array.isArray(v) && v.length === 4 ? { kickoff: v[0], reason: v[1], leagueKey: v[2], round: v[3] } : null;
      return { league: r.league, date: r.date, meta };
    });
}

/**
 * L'écrivain de l'étape D (v2 § 4.1, § 4.4, § 4.5) : le plan d'UNE compétition (planDesClassements365), en UNE transaction.
 * `plan` = { league, season, ecritures: [{ tableName, rowsTexte, nouvelle, avant: { fetchedAt, sha1, ord } | null, ord,
 * marque }], ordres: [{ tableName, avant, ord }], verifiees: [{ tableName, avant, marque }] } ; `maintenant` (ISO) : la
 * même heure pour toute la phase (I9) et pour les marques. Rend { refus, ecrites, ordres, verifiees } ; `refus` = null,
 * ou { motif, detail } : « table-changee » (la porte, T26), un motif de gardes365 (moins-de-joues, saut-de-joues,
 * penalite-disparue) ou « nom-deja-pris » (la course à l'INSERT, T41b) — ROLLBACK, rien d'écrit. Toute autre erreur :
 * ROLLBACK, rien d'écrit, l'erreur remonte (T27 ; une source de marque inconnue : TypeError, T123). Lot D-2a-b : AVANT le
 * BEGIN, TypeError si `maintenant` n'est pas l'ISO canonique (constat J, T122) et erreur claire si la table des marques
 * manque (constat H, T46).
 */
export function ecrireClassements365(plan, { maintenant = new Date().toISOString(), database = openDb() } = {}) {
  if (!plan || typeof plan !== 'object' || typeof plan.league !== 'string' || plan.league === '' || !Number.isInteger(plan.season)) {
    throw new TypeError('ecrireClassements365 : plan illisible (league et season attendus)');
  }
  // Lot D-2a-b (constat J) : `maintenant` est écrit tel quel (relevé, vérification) : seule la forme canonique de
  // toISOString est acceptée (« 2026-12-10T00:30:00.000Z »), sinon TypeError avant le BEGIN.
  const ms = typeof maintenant === 'string' ? Date.parse(maintenant) : NaN;
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== maintenant) throw new TypeError('ecrireClassements365 : `maintenant` attendu (ISO canonique, celui de toISOString)');
  const { league, season } = plan;
  const ecritures = Array.isArray(plan.ecritures) ? plan.ecritures : [];
  const ordres = Array.isArray(plan.ordres) ? plan.ordres : [];
  const verifiees = Array.isArray(plan.verifiees) ? plan.verifiees : [];
  const bilan = { refus: null, ecrites: 0, ordres: 0, verifiees: 0 };
  if (ecritures.length + ordres.length + verifiees.length === 0) return bilan;
  // Lot D-2a-b (constat H) : sans la table des marques (base d'avant D, ou jamais ouverte en écriture depuis), rien ne
  // pourrait être marqué : une erreur claire AVANT le BEGIN, rien d'écrit (l'étape en fait un échec de la compétition, A).
  if (!tableDesMarques365(database)) {
    throw new Error("ecrireClassements365 : table des marques (standings_official_sources) absente : base d'avant D ou jamais ouverte en écriture depuis ; rien d'écrit");
  }
  const lire = database.prepare('SELECT ord, fetched_at, rows FROM standings_official WHERE league = ? AND season = ? AND table_name = ?');
  const refuser = (motif, detail) => {
    database.exec('ROLLBACK');
    return { ...bilan, refus: { motif, detail } };
  };
  database.exec('BEGIN IMMEDIATE');
  try {
    // 1. La porte (T26) : chaque table touchée est encore celle de la lecture qui a servi au plan. Une table neuve n'a pas
    //    de lecture : l'INSERT dira si sa clé a été prise entre-temps (5.).
    for (const e of [...ecritures, ...ordres, ...verifiees]) {
      if (!e?.avant) continue;
      const t = lire.get(league, season, String(e.tableName));
      if (!t || t.fetched_at !== e.avant.fetchedAt || Number(t.ord) !== e.avant.ord || sha1Classement365(t.rows) !== e.avant.sha1) {
        const vu = t ? `relevé ${t.fetched_at}, ord ${t.ord}` : 'table disparue';
        return refuser('table-changee', `« ${e.tableName} » a changé depuis la lecture (${vu}) : rien d'écrit, la compétition est relue à la passe suivante.`);
      }
    }
    // 2. Les gardes (v2 § 4.2), rejouées sur la table lue DANS la transaction.
    for (const e of ecritures) {
      if (!e.avant) continue;
      const t = lire.get(league, season, String(e.tableName));
      const r = gardesClassements365({ gardee: { tableName: e.tableName, fetchedAt: t.fetched_at, rowsTexte: t.rows }, nouvelle: e.rowsTexte, ms, league, season, tableName: e.tableName });
      if (r) return refuser(r.motif, r.detail);
    }
    // 3. Les réécritures : une ligne exactement chacune, toutes au même `maintenant` (I9) ; une table sans changement
    //    reçoit son texte lu, à l'octet : seule sa date change.
    const reecrire = database.prepare('UPDATE standings_official SET rows = ?, fetched_at = ?, ord = ? WHERE league = ? AND season = ? AND table_name = ? AND fetched_at = ? AND ord = ?');
    for (const e of ecritures) {
      if (!e.avant) continue;
      const r = reecrire.run(String(e.rowsTexte), maintenant, e.ord, league, season, String(e.tableName), e.avant.fetchedAt, e.avant.ord);
      if (Number(r.changes) !== 1) throw new Error(`ecrireClassements365 : « ${e.tableName} » : ${r.changes} ligne(s) réécrite(s) au lieu d'une`);
    }
    // 4. Le passage en tête sans réécriture (v2 § 4.5) : l'`ord` seul, une ligne exactement.
    const ordonner = database.prepare('UPDATE standings_official SET ord = ? WHERE league = ? AND season = ? AND table_name = ? AND fetched_at = ? AND ord = ?');
    for (const o of ordres) {
      const r = ordonner.run(o.ord, league, season, String(o.tableName), o.avant.fetchedAt, o.avant.ord);
      if (Number(r.changes) !== 1) throw new Error(`ecrireClassements365 : « ${o.tableName} » : ${r.changes} ligne(s) passée(s) en tête au lieu d'une`);
    }
    // 5. Les tables neuves (v2 § 3.6) : le fotmob_league_id des autres tables de la compétition, fotmob_season NULL.
    const neuves = ecritures.filter((e) => !e.avant);
    if (neuves.length > 0) {
      const idFotmob = database.prepare('SELECT fotmob_league_id AS id FROM standings_official WHERE league = ? AND fotmob_league_id IS NOT NULL ORDER BY season DESC, ord, table_name LIMIT 1').get(league)?.id ?? null;
      const inserer = database.prepare('INSERT INTO standings_official (league, season, table_name, ord, fotmob_league_id, fotmob_season, fetched_at, rows) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)');
      for (const e of neuves) {
        try {
          inserer.run(league, season, String(e.tableName), e.ord, idFotmob, maintenant, String(e.rowsTexte));
        } catch (error) {
          // La course (I7, T41b) : la clé a été prise entre la lecture et l'écriture. Rien d'écrit pour la compétition.
          if (lire.get(league, season, String(e.tableName))) {
            return refuser('nom-deja-pris', `« ${e.tableName} » existe déjà dans la saison ${season} (posée entre la lecture et l'écriture) : rien d'écrit pour la compétition.`);
          }
          throw error;
        }
      }
    }
    // 6. Les marques (v2 § 4.4), au même `maintenant` : une table écrite → « 365scores », relevée maintenant ; une table
    //    vérifiée → la source de sa marque valide (sinon « fotmob »), son relevé inchangé, vérifiée maintenant.
    const marquer = database.prepare(`INSERT INTO standings_official_sources (${COLONNES_MARQUES_365}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (league, season, table_name) DO UPDATE SET source = excluded.source, fetched_at = excluded.fetched_at,
        verifie_le = excluded.verifie_le, competition_365 = excluded.competition_365, season_365 = excluded.season_365,
        stage_365 = excluded.stage_365, group_365 = excluded.group_365, nom_365 = excluded.nom_365,
        phase_courante_365 = excluded.phase_courante_365`);
    const poser = (tableName, source, m, fetchedAt, verifieLe) => {
      if (!Object.hasOwn(LIBELLES_CLASSEMENTS_365, String(source))) throw new TypeError(`ecrireClassements365 : source « ${source} » inconnue`);
      marquer.run(league, season, String(tableName), source, fetchedAt, verifieLe, m.competition_365, m.season_365, m.stage_365, m.group_365 ?? null, m.nom_365, m.phase_courante_365);
    };
    for (const e of ecritures) poser(e.tableName, '365scores', e.marque, maintenant, null);
    for (const v of verifiees) poser(v.tableName, v.marque?.source, v.marque, v.avant.fetchedAt, maintenant);
    database.exec('COMMIT');
    return { refus: null, ecrites: ecritures.length, ordres: ordres.length, verifiees: verifiees.length };
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
}

/**
 * La provenance d'UNE table officielle, pour l'écran (v2 § 4.6, B20) : { source, libelle, releveLe, verifieLe }, ou null
 * si la table n'existe pas. La source est celle de la marque si la marque est de CE relevé (marque.fetched_at =
 * table.fetched_at) ; sinon « fotmob » (marque périmée ou absente, base sans la table des marques : T46). `releveLe` est
 * le relevé de CETTE table, jamais la date la plus récente de la compétition (T25, T83).
 */
export function provenanceDesClassements({ league, season, table } = {}, { database = openDb() } = {}) {
  const cle = [String(league ?? ''), Number(season), String(table ?? '')];
  const t = database.prepare('SELECT fetched_at FROM standings_official WHERE league = ? AND season = ? AND table_name = ?').get(...cle);
  if (!t) return null;
  const fotmob = { source: 'fotmob', libelle: LIBELLES_CLASSEMENTS_365.fotmob, releveLe: t.fetched_at, verifieLe: null };
  if (!tableDesMarques365(database)) return fotmob;
  const m = database.prepare('SELECT source, fetched_at, verifie_le FROM standings_official_sources WHERE league = ? AND season = ? AND table_name = ?').get(...cle);
  if (!m || m.fetched_at !== t.fetched_at || !Object.hasOwn(LIBELLES_CLASSEMENTS_365, String(m.source))) return fotmob;
  return { source: m.source, libelle: LIBELLES_CLASSEMENTS_365[m.source], releveLe: t.fetched_at, verifieLe: m.verifie_le ?? null };
}
// [365, séance 1 : ajout pur, fin]
// [365, séance 1 : ajout pur, début]
// Lot E2b-2 (22/12/2026, consigne e2b/consignes/C-2-E2b-2.md § 3, R47 à R62) : le magasin des joueurs 365Scores. Le plan
// d'E2b-1 (traduireFeuille365) s'écrit un match à la fois, tout ou rien, par une porte ; rien d'une autre source n'est
// touché ; ce qu'écrit E2b se retire à l'octet (empreinte, sha1), par la passe ou par l'outil du niveau 2
// (scripts/sources365/retirer-joueurs-365.mjs) ; les extraits sont gardés 30 jours. Rien ne l'appelle en révision 1
// (E2b-3). Deux imports seuls (R61) ; requêtes dans SQL_JOUEURS_365, préparées à chaque appel.
// Lot E2b-2b (23/12/2026, consigne e2b/consignes/C-2-amendement-A.md, R2b-1 à R2b-6) : après une marque ecrit, retenu
// ou retire, un essai neuf (essais 1) ; le nom des lignes, et le déroulé ou la composition d'un plan vide ou refus,
// relus avant BEGIN ; sources NULL vaut [] ; une ligne à une colonne d'une autre source gardée au retrait ; enTransaction
// sur une base hors transaction : TypeError, rien demandé à la base.
import { createHash as createHashJoueurs365 } from 'node:crypto';
import { COLONNES_JOUEURS_365, REVISION_JOUEURS_365, GARDE_EXTRAITS_365_JOURS as GARDE_EXTRAITS_JOUEURS_365, marqueJoueurs365, motifDeRetrait as motifDeRetraitJoueurs365, empreinteDeLigne as empreinteDeLigneJoueurs365 } from '../sources365/joueurs365.js';

const sha1Joueurs365 = (texte) => createHashJoueurs365('sha1').update(String(texte)).digest('hex');
const estObjetJoueurs365 = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** La forme exacte de toISOString (R47, modèle D l. 3606-3609). */
const isoJoueurs365 = (s) => typeof s === 'string' && Number.isFinite(Date.parse(s)) && new Date(Date.parse(s)).toISOString() === s;
const jsonJoueurs365 = (texte) => {
  if (typeof texte !== 'string') return null;
  try {
    return JSON.parse(texte);
  } catch {
    return {};
  }
};
const TABLES_JOUEURS365 = Object.freeze(['extraits_joueurs365', 'feuilles_joueurs365']);
const ETATS_PLAN_JOUEURS365 = Object.freeze(['ecrit', 'retenu', 'vide', 'refus']);
const CONTROLES_ECRITURE_JOUEURS365 = Object.freeze(['espn', 'non-controle', 'corrige']);
const CONTROLES_RETRAIT_JOUEURS365 = Object.freeze(['espn', 'non-controle', 'corrige', 'divergent']);
const PROLONGES_JOUEURS365 = Object.freeze(['afterextra', 'afterpenalties']);
/** R2b-1 (I1) : une marque d'avant à l'un de ces états ne compte pas dans `essais` (`avant: null` : essais 1). */
const ETATS_SANS_ESSAIS_JOUEURS365 = Object.freeze(['ecrit', 'retenu', 'retire']);
const ID_FOTMOB_JOUEURS365 = /^fotmob-\d+$/;
const JOUR_MS_JOUEURS365 = 86_400_000;
/** R57 : nos rangées, la condition OU_365 de scripts/sources365/retirer-365.mjs:71, recopiée. */
const OU_JOUEURS365 = "source_ref >= '365:' AND source_ref < '365;' AND source_ref LIKE '365:%' AND fotmob_id IS NULL";

/** R48 : les colonnes d'un membre, celles de lignesFeuille (v2 § 4.1.3) ; le module les nomme comme la table. */
export const CLES_FEUILLES_JOUEURS365 = Object.freeze(['match_key', 'side', 'membre_id', 'athlete_id', 'nom', 'numero', 'statut', 'poste_365', 'ord', 'minutes_365',
  'minutes', 'buts', 'passes_dec', 'csc', 'rouge', 'note_365', 'entre_a', 'sorti_a', 'national_id', 'player_id', 'voie', 'ligne_ecrite', 'empreinte',
  'stats_365', 'revision', 'ecrit_le']);
/** R48 : les colonnes de `players` qu'une révision écrit (COLONNES_JOUEURS_365), dans l'ordre de la table. */
const colonnesPlayersJoueurs365 = (revision) => COLONNES_JOUEURS_365.filter((c) => c.revision !== null && c.revision <= revision).map((c) => c.colonne);
/** R52 : l'INSERT simple d'une ligne `players` (jamais OR REPLACE ni ON CONFLICT) : match_key, side, puis la révision. */
const sqlInsererPlayersJoueurs365 = (revision) => {
  const colonnes = ['match_key', 'side', ...colonnesPlayersJoueurs365(revision)];
  return `INSERT INTO players (${colonnes.join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`;
};
/** Les clés de la marque, TELLES QUE CODÉES par marqueJoueurs365 (C-1 R38, après E2b-1d), dans son ordre. */
const CLES_MARQUE_JOUEURS365 = Object.freeze(Object.keys(marqueJoueurs365({ plan: { etat: 'vide', motif: null, motifs: [], comptes: {} }, le: null, lueLe: null, rangee: {} })));

export const SQL_JOUEURS_365 = Object.freeze({
  tables: "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('extraits_joueurs365', 'feuilles_joueurs365') ORDER BY name",
  // R49 : la rangée relue par source_ref ET match_key, sans filtre.
  relire: "SELECT match_key, source_ref, date, league, home_goals, away_goals, controle, events, lineups, sources, json_extract(meta, '$.rev') AS rev, json_extract(meta, '$.reason') AS reason, json_extract(meta, '$.joueurs365') AS joueurs365 FROM matches WHERE source_ref = ? AND match_key = ?",
  // R51 : après le retrait, une ligne `players` restée dans CE match vient d'une autre source.
  autresLignes: 'SELECT COUNT(*) AS n FROM players WHERE match_key = ?',
  compterEcrits: 'SELECT COUNT(*) AS n FROM feuilles_joueurs365 WHERE match_key = ? AND ligne_ecrite = 1',
  membresEcrits: 'SELECT side, membre_id, player_id, empreinte, revision FROM feuilles_joueurs365 WHERE match_key = ? AND ligne_ecrite = 1 ORDER BY side, ord, membre_id',
  lignePlayers: 'SELECT * FROM players WHERE match_key = ? AND side = ? AND player_key = ?',
  effacerLigne: 'DELETE FROM players WHERE match_key = ? AND side = ? AND player_key = ?',
  oublierMembres: 'UPDATE feuilles_joueurs365 SET ligne_ecrite = 0, empreinte = NULL WHERE match_key = ? AND ligne_ecrite = 1',
  effacerMembres: 'DELETE FROM feuilles_joueurs365 WHERE match_key = ?',
  insererMembre: `INSERT INTO feuilles_joueurs365 (${CLES_FEUILLES_JOUEURS365.join(', ')}) VALUES (${CLES_FEUILLES_JOUEURS365.map(() => '?').join(', ')})`,
  insererPlayers1: sqlInsererPlayersJoueurs365(1),
  marquerMembre: 'UPDATE feuilles_joueurs365 SET ligne_ecrite = 1, empreinte = ? WHERE match_key = ? AND side = ? AND player_id = ? AND ligne_ecrite = 0',
  // R53 : LA porte d'écriture — marque, drapeau et texte du déroulé, drapeau et texte de la composition, drapeau et instant,
  // drapeau et sources, source_ref, match_key.
  porte: [
    'UPDATE matches SET',
    "  meta = json_set(COALESCE(meta, '{}'), '$.joueurs365', json(?)),",
    "  events = CASE WHEN ? = 1 AND events IS NULL AND COALESCE(json_extract(meta, '$.reason'), '') NOT IN ('afterextra', 'afterpenalties') THEN ? ELSE events END,",
    '  lineups = CASE WHEN ? = 1 AND lineups IS NULL THEN ? ELSE lineups END,',
    '  updated_at = CASE WHEN ? = 1 THEN ? ELSE updated_at END,',
    '  sources = CASE WHEN ? = 1 THEN ? ELSE sources END',
    "WHERE source_ref = ? AND match_key = ? AND json_extract(meta, '$.rev') IS NULL AND controle IN ('espn', 'non-controle', 'corrige')"
  ].join('\n'),
  // R56 : la porte de retrait, mode « passe » — marque, texte vérifié du déroulé (ou NULL : gardé), de la composition,
  // drapeau et instant, source_ref, match_key. « divergent » n'est que dans cette porte.
  porteRetrait: [
    'UPDATE matches SET',
    "  meta = json_set(COALESCE(meta, '{}'), '$.joueurs365', json(?)),",
    '  events = CASE WHEN events = ? THEN NULL ELSE events END,',
    '  lineups = CASE WHEN lineups = ? THEN NULL ELSE lineups END,',
    '  updated_at = CASE WHEN ? = 1 THEN ? ELSE updated_at END',
    "WHERE source_ref = ? AND match_key = ? AND json_extract(meta, '$.rev') IS NULL AND controle IN ('espn', 'non-controle', 'corrige', 'divergent')"
  ].join('\n'),
  // R56, mode « niveau2 » (v2 § 14.2) : la marque ôtée ; mêmes paramètres, sans la marque.
  porteRetraitNiveau2: [
    'UPDATE matches SET',
    "  meta = json_remove(meta, '$.joueurs365'),",
    '  events = CASE WHEN events = ? THEN NULL ELSE events END,',
    '  lineups = CASE WHEN lineups = ? THEN NULL ELSE lineups END,',
    '  updated_at = CASE WHEN ? = 1 THEN ? ELSE updated_at END',
    "WHERE source_ref = ? AND match_key = ? AND json_extract(meta, '$.rev') IS NULL AND controle IN ('espn', 'non-controle', 'corrige', 'divergent')"
  ].join('\n'),
  relireDeroule: 'SELECT events, lineups FROM matches WHERE source_ref = ? AND match_key = ?',
  // R57 : nos rangées, jamais meta.rev, marque ecrit ou retenu ; la décision (motifDeRetrait) n'est jamais recopiée en SQL.
  liste: [
    "SELECT match_key, source_ref, date, league, home_goals, away_goals, controle, json_extract(meta, '$.reason') AS reason, json_extract(meta, '$.joueurs365') AS joueurs365 FROM matches",
    `WHERE ${OU_JOUEURS365} AND json_extract(meta, '$.rev') IS NULL AND json_extract(meta, '$.joueurs365.etat') IN ('ecrit', 'retenu')`,
    'ORDER BY date, match_key'
  ].join('\n'),
  // R57, niveau 2 : toute rangée marquée, ou qui garde une ligne écrite par E2b (dans la porte ou hors porte).
  marquees: [
    "SELECT m.match_key, m.source_ref, m.date, m.league, m.home_goals, m.away_goals, m.controle, json_extract(m.meta, '$.rev') AS rev, json_extract(m.meta, '$.reason') AS reason, json_extract(m.meta, '$.joueurs365') AS joueurs365 FROM matches m",
    "WHERE json_extract(m.meta, '$.joueurs365') IS NOT NULL OR EXISTS (SELECT 1 FROM feuilles_joueurs365 f WHERE f.match_key = m.match_key AND f.ligne_ecrite = 1)",
    'ORDER BY m.date, m.match_key'
  ].join('\n'),
  compterExtraits: 'SELECT COUNT(*) AS n FROM extraits_joueurs365',
  // R58 : un seul INSERT … SELECT … WHERE EXISTS (rangée à nous, meta.rev NULL, les quatre contrôles de R56).
  rangerExtrait: [
    'INSERT INTO extraits_joueurs365 (match_key, game_id, lu_le, revision, sha1, extrait)',
    "SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM matches WHERE source_ref = ? AND match_key = ? AND json_extract(meta, '$.rev') IS NULL AND controle IN ('espn', 'non-controle', 'corrige', 'divergent'))",
    'ON CONFLICT(match_key) DO UPDATE SET game_id = excluded.game_id, lu_le = excluded.lu_le, revision = excluded.revision, sha1 = excluded.sha1, extrait = excluded.extrait'
  ].join('\n'),
  lireExtrait: 'SELECT match_key, game_id, lu_le, revision, sha1, extrait FROM extraits_joueurs365 WHERE match_key = ?',
  // R59 : un seul DELETE ; seuil, puis les match_key gardés (JSON).
  purger: 'DELETE FROM extraits_joueurs365 WHERE lu_le < ? AND match_key NOT IN (SELECT value FROM json_each(?))'
});

/** R53 (§ 9.9) : l'adresse de la feuille, copie d'adresse365 (rangee365.js:38, qui importe ce fichier : un cycle). */
export const adresseJoueurs365 = (gameId) => `https://webws.365scores.com/web/game/?gameId=${gameId}`;

/** Les deux tables d'E2b sont-elles là ? { feuilles, extraits }. */
export function tablesJoueurs365(database) {
  const noms = database.prepare(SQL_JOUEURS_365.tables).all().map((r) => r.name);
  return { feuilles: noms.includes('feuilles_joueurs365'), extraits: noms.includes('extraits_joueurs365') };
}
function exigerTablesJoueurs365(database, qui) {
  const noms = database.prepare(SQL_JOUEURS_365.tables).all().map((r) => r.name);
  const manquent = TABLES_JOUEURS365.filter((t) => !noms.includes(t));
  if (manquent.length) throw new Error(`${qui} : table ${manquent.join(' et ')} absente (base jamais ouverte en écriture depuis E2b-2) ; rien d'écrit`);
}

/** La rangée relue, à la forme de contexte.rangee (C-1 § 3). */
const rangeeLueJoueurs365 = (row) => ({
  matchKey: row.match_key,
  gameId: Number(String(row.source_ref ?? '').slice(4)),
  league: row.league ?? null,
  date: row.date ?? null,
  score: { home: row.home_goals ?? null, away: row.away_goals ?? null },
  reason: row.reason ?? null,
  controle: row.controle ?? null,
  events: row.events ?? null,
  lineups: row.lineups ?? null
});
/** Le déroulé (ou la composition) en base est-il celui qu'E2b a écrit (marque `ecrit`, même sha1) ? */
const sienJoueurs365 = (texte, marque, part) => typeof texte === 'string' && estObjetJoueurs365(marque) && marque[part]?.etat === 'ecrit' && typeof marque[part].sha1 === 'string' && sha1Joueurs365(texte) === marque[part].sha1;

/**
 * R49 (§ 9.12) : la rangée vue après le retrait de ce qu'E2b a écrit : `events` à null si la marque dit `deroule.etat`
 * `ecrit` avec le sha1 de ce texte, `lineups` de même. Pure. E2b-3 en fait le contexte.rangee du plan.
 */
export function rangeeApresRetraitJoueurs365(rangee, marque) {
  if (!estObjetJoueurs365(rangee)) return rangee;
  return {
    ...rangee,
    events: sienJoueurs365(rangee.events, marque, 'deroule') ? null : rangee.events ?? null,
    lineups: sienJoueurs365(rangee.lineups, marque, 'lineups') ? null : rangee.lineups ?? null
  };
}
/** R49 : le premier champ de `entree.rangee` qui n'est pas celui de la vue, ou null. */
function champChangeJoueurs365(rangee, vue) {
  if (!estObjetJoueurs365(rangee)) return 'rangee';
  for (const k of ['matchKey', 'gameId', 'league', 'date', 'reason', 'controle', 'events', 'lineups']) if ((rangee[k] ?? null) !== (vue[k] ?? null)) return k;
  if ((rangee.score?.home ?? null) !== vue.score.home || (rangee.score?.away ?? null) !== vue.score.away) return 'score';
  return null;
}

/** R47 : une entrée bien formée : null, sinon la faute en clair. */
function fauteDEntreeJoueurs365(e) {
  if (!estObjetJoueurs365(e)) return 'entrée absente';
  if (typeof e.source_ref !== 'string' || !/^365:[1-9]\d*$/.test(e.source_ref) || e.source_ref !== `365:${e.gameId}`) return `source_ref « ${e.source_ref} » : 365:${e.gameId} attendu`;
  if (typeof e.match_key !== 'string' || e.match_key === '') return 'match_key vide';
  if (!Number.isInteger(e.revision) || e.revision < 1) return `révision « ${e.revision} »`;
  if (!isoJoueurs365(e.lueLe)) return `lueLe « ${e.lueLe} » : ISO exacte attendue`;
  if (typeof e.relance !== 'boolean') return `relance « ${e.relance} » : booléen attendu`;
  if (e.marqueAvant !== null && typeof e.marqueAvant !== 'string') return 'marqueAvant : texte ou null attendu';
  if (!estObjetJoueurs365(e.rangee)) return 'rangee absente';
  return null;
}

/** R48 (A5.2 ; C-1 R31, R32, R41, R42 ; § 14) : le plan relu avant tout BEGIN ; null, ou la faute en clair. */
export function fauteDuPlanJoueurs365(plan, revision = REVISION_JOUEURS_365, matchKey = null) {
  if (!estObjetJoueurs365(plan)) return 'plan absent';
  if (!ETATS_PLAN_JOUEURS365.includes(plan.etat)) return `etat « ${plan.etat} »`;
  if (!Array.isArray(plan.lignesPlayers) || !Array.isArray(plan.lignesFeuille)) return 'lignesPlayers ou lignesFeuille absentes';
  if (plan.etat !== 'ecrit' && plan.lignesPlayers.length) return `lignes players dans un plan « ${plan.etat} »`;
  if ((plan.etat === 'vide' || plan.etat === 'refus') && plan.lignesFeuille.length) return `membres dans un plan « ${plan.etat} »`;
  const permises = new Set([...colonnesPlayersJoueurs365(revision), 'side', 'player_key', 'ord']);
  const vus = new Set();
  for (const l of plan.lignesPlayers) {
    if (!estObjetJoueurs365(l)) return 'ligne players illisible';
    for (const k of Object.keys(l)) if (!permises.has(k)) return `colonne « ${k} » hors de la révision ${revision}`;
    if (typeof l.player_id !== 'string' || !ID_FOTMOB_JOUEURS365.test(l.player_id)) return `player_id « ${l.player_id} »`;
    if (l.player_key !== l.player_id) return `player_key « ${l.player_key} » autre que player_id « ${l.player_id} »`;
    if (l.side !== 'home' && l.side !== 'away') return `side « ${l.side} »`;
    // R2b-2 (I2) : le CHECK de players (l. 117), relu avant BEGIN ; un nom fait d'espaces le passe (amendement A, § 9).
    if (typeof l.name !== 'string' || l.name === '') return `name « ${l.name} » : un texte non vide attendu (CHECK de players)`;
    if (vus.has(l.player_id)) return `player_id « ${l.player_id} » en double`;
    vus.add(l.player_id);
  }
  for (const m of plan.lignesFeuille) {
    if (!estObjetJoueurs365(m)) return 'membre illisible';
    for (const k of Object.keys(m)) if (!CLES_FEUILLES_JOUEURS365.includes(k)) return `clé inconnue « ${k} » d'un membre`;
    for (const k of CLES_FEUILLES_JOUEURS365) if (!Object.hasOwn(m, k)) return `clé « ${k} » manquante à un membre`;
    if (matchKey !== null && m.match_key !== matchKey) return `membre de « ${m.match_key} » dans le plan de « ${matchKey} »`;
  }
  for (const part of ['deroule', 'lineups']) {
    const d = plan[part];
    if (!estObjetJoueurs365(d)) return `${part} absent`;
    if (d.etat === 'ecrit') {
      // R2b-3 (m5) : un plan vide ou refus n'écrit ni déroulé ni composition.
      if (plan.etat === 'vide' || plan.etat === 'refus') return `${part} « ecrit » dans un plan « ${plan.etat} »`;
      if (typeof d.texte !== 'string' || sha1Joueurs365(d.texte) !== d.sha1) return `${part} : sha1 du texte autre que celui du plan`;
    } else if ((d.texte ?? null) !== null || (d.sha1 ?? null) !== null) return `${part} « ${d.etat} » avec un texte ou un sha1`;
  }
  return null;
}

/**
 * R57 (§ 9.5) : la marque `retire`, constructeur pur (marqueJoueurs365 refuse cet état) : les clés de C-1 R38 telles que
 * codées (celles d'avant gardées), `etat` retire, `motif`, `motifs`, `le`, score, fin et contrôle de la rangée,
 * `deroule` et `lineups` = { etat, sha1: null } ; plus `retirees`, `gardees`.
 */
export function marqueRetireJoueurs365({ avant = null, motif = null, motifs = motif === null ? [] : [motif], le = null, rangee = null, deroule = 'absent', lineups = 'absent', retirees = 0, gardees = 0 } = {}) {
  const a = estObjetJoueurs365(avant) ? avant : {};
  const m = Object.fromEntries(CLES_MARQUE_JOUEURS365.map((k) => [k, Object.hasOwn(a, k) ? a[k] : null]));
  m.etat = 'retire';
  m.motif = motif;
  m.motifs = [...motifs];
  m.le = le;
  if (m.gameId === null) m.gameId = Number.isFinite(Number(rangee?.gameId)) ? Number(rangee.gameId) : null;
  m.score = { home: rangee?.score?.home ?? null, away: rangee?.score?.away ?? null };
  m.fin = rangee?.reason ?? null;
  m.controle = rangee?.controle ?? null;
  m.deroule = { etat: deroule, sha1: null };
  m.lineups = { etat: lineups, sha1: null };
  return { ...m, retirees, gardees };
}

/** R2b-5 (m1) : hors de match_key, side et des colonnes de sa révision, la ligne n'a que des NULL (rien d'une autre source). */
const sansAutreColonneJoueurs365 = (ligne, revision) => {
  const siennes = new Set(['match_key', 'side', ...colonnesPlayersJoueurs365(revision)]);
  return Object.keys(ligne).every((k) => siennes.has(k) || ligne[k] === null);
};

/**
 * R55 puis R56, dans la transaction ouverte : le contenu d'E2b d'un match, et rien d'autre. Une ligne `players` d'un membre
 * écrit, égale à son empreinte : effacée ; changée ailleurs : gardée (elle devient « autre source », R51) ; absente :
 * comptée. Puis tous les membres à ligne_ecrite 0. Le déroulé et la composition : remis à NULL si c'est le texte de la
 * marque, sinon gardés à l'octet. La porte de retrait pose la marque `retire` (passe) ou l'ôte (niveau2).
 */
function retirerLeContenuJoueurs365(database, row, marque, { maintenant, mode, motif }) {
  const S = SQL_JOUEURS_365;
  const relire = database.prepare(S.lignePlayers);
  const effacer = database.prepare(S.effacerLigne);
  let retirees = 0;
  let gardees = 0;
  let absentes = 0;
  for (const m of database.prepare(S.membresEcrits).all(row.match_key)) {
    const l = relire.get(row.match_key, m.side, m.player_id);
    if (!l) absentes += 1;
    else if (!sansAutreColonneJoueurs365(l, Number(m.revision))) gardees += 1;
    else if (empreinteDeLigneJoueurs365(l, Number(m.revision)) === m.empreinte) {
      if (Number(effacer.run(row.match_key, m.side, m.player_id).changes) !== 1) throw new Error(`retrait : la ligne ${m.player_id} de ${row.match_key} n'a pas été effacée`);
      retirees += 1;
    } else gardees += 1;
  }
  database.prepare(S.oublierMembres).run(row.match_key);
  const a = estObjetJoueurs365(marque) ? marque : {};
  const derouleRetire = sienJoueurs365(row.events, a, 'deroule');
  const lineupsRetire = sienJoueurs365(row.lineups, a, 'lineups');
  const gardeDeroule = a.deroule?.etat === 'ecrit' && typeof row.events === 'string' && !derouleRetire;
  const gardeLineups = a.lineups?.etat === 'ecrit' && typeof row.lineups === 'string' && !lineupsRetire;
  const etatDe = (part, garde) => (a[part]?.etat === 'ecrit' ? (garde ? 'garde' : 'retire') : a[part]?.etat ?? 'absent');
  const avance = retirees > 0 || derouleRetire || lineupsRetire;
  const vues = [derouleRetire ? row.events : null, lineupsRetire ? row.lineups : null, avance ? 1 : 0, maintenant, row.source_ref, row.match_key];
  const nouvelle = marqueRetireJoueurs365({ avant: a, motif, le: maintenant, rangee: rangeeLueJoueurs365(row), deroule: etatDe('deroule', gardeDeroule), lineups: etatDe('lineups', gardeLineups), retirees, gardees });
  const r = mode === 'niveau2' ? database.prepare(S.porteRetraitNiveau2).run(...vues) : database.prepare(S.porteRetrait).run(JSON.stringify(nouvelle), ...vues);
  return { changes: Number(r.changes), retirees, gardees, absentes, gardesDeroule: gardeDeroule ? 1 : 0, gardesLineups: gardeLineups ? 1 : 0, avance };
}

/** Une valeur liée à une requête : undefined devient NULL. */
const valeurJoueurs365 = (v) => (v === undefined ? null : v);
/** Le déroulé (ou la composition) d'une marque sans écriture : gardé, interdit (prolongation) ou absent. */
const sansEcritureJoueurs365 = (texte, prolonge) => ({ etat: texte !== null && texte !== undefined ? 'garde' : prolonge ? 'interdit' : 'absent', texte: null, sha1: null });

/**
 * L'écrivain (§ 3.2). Une entrée : { source_ref, match_key, gameId, revision, lueLe, plan, rangee, marqueAvant, relance }.
 * Rend { ecrits, retenus, marques, lignes, membres, retirees, gardees, absentes, gardesDeroule, gardesLineups,
 * ecartsEmpreinte, refus: [{ source_ref, motif, detail, marque }] }. Avant tout BEGIN (R47, R48) : `maintenant` hors
 * forme → TypeError ; une table d'E2b absente → Error ; `entree-mal-formee`, `plan-illisible`. Puis, par match, une
 * transaction : R49, décision de R50, retrait (R55), R51, R52, porte (R53), relecture, COMMIT. Une erreur de la base :
 * ROLLBACK, puis levée (panne, sans marque).
 */
export function ecrireJoueurs365(entrees, { database = openDb(), maintenant = new Date().toISOString() } = {}) {
  if (!isoJoueurs365(maintenant)) throw new TypeError('ecrireJoueurs365 : `maintenant` attendu (ISO canonique, celui de toISOString)');
  exigerTablesJoueurs365(database, 'ecrireJoueurs365');
  const bilan = { ecrits: 0, retenus: 0, marques: 0, lignes: 0, membres: 0, retirees: 0, gardees: 0, absentes: 0, gardesDeroule: 0, gardesLineups: 0, ecartsEmpreinte: 0, refus: [] };
  const refuser = (e, motif, detail, marque = false) => bilan.refus.push({ source_ref: typeof e?.source_ref === 'string' ? e.source_ref : null, motif, detail, marque });
  for (const e of Array.isArray(entrees) ? entrees : []) {
    const faute = fauteDEntreeJoueurs365(e);
    if (faute) {
      refuser(e, 'entree-mal-formee', faute);
      continue;
    }
    const fautePlan = fauteDuPlanJoueurs365(e.plan, e.revision, e.match_key);
    if (fautePlan) {
      refuser(e, 'plan-illisible', fautePlan);
      continue;
    }
    ecrireUnMatchJoueurs365(database, e, maintenant, bilan, refuser);
  }
  return bilan;
}

function ecrireUnMatchJoueurs365(database, e, maintenant, bilan, refuser) {
  const S = SQL_JOUEURS_365;
  const plan = e.plan;
  const annuler = (motif, detail) => {
    database.exec('ROLLBACK');
    refuser(e, motif, detail);
  };
  database.exec('BEGIN IMMEDIATE');
  try {
    // R49 : la rangée relue, sans filtre.
    const row = database.prepare(S.relire).get(e.source_ref, e.match_key);
    if (!row) return annuler('rangee-absente', `aucune rangée ${e.source_ref} sous « ${e.match_key} »`);
    if ((row.rev ?? null) !== null || !CONTROLES_ECRITURE_JOUEURS365.includes(row.controle)) {
      return annuler('porte-fermee', `rangée touchée par FotMob (meta.rev) ou contrôle « ${row.controle} » : rien n'est écrit`);
    }
    const marque = jsonJoueurs365(row.joueurs365);
    // R2b-1 (I1) : une seule décision, pour les deux marques (joueurs-deja-la et la porte) : essais 1 après ecrit, retenu, retire.
    const avantDesEssais = estObjetJoueurs365(marque) && ETATS_SANS_ESSAIS_JOUEURS365.includes(marque.etat) ? null : marque;
    const lue = rangeeLueJoueurs365(row);
    const vue = rangeeApresRetraitJoueurs365(lue, marque);
    if ((e.marqueAvant ?? null) !== (row.joueurs365 ?? null)) return annuler('rangee-changee', 'la marque a changé depuis la lecture qui a servi au plan');
    const champ = champChangeJoueurs365(e.rangee, vue);
    if (champ) return annuler('rangee-changee', `« ${champ} » a changé depuis la lecture qui a servi au plan`);
    // R50 : une marque ecrit ou retenu n'est jamais remplacée sans le retrait de son contenu, dans la même transaction.
    const compte = { retirees: 0, gardees: 0, absentes: 0, gardesDeroule: 0, gardesLineups: 0, avance: false };
    if (estObjetJoueurs365(marque) && (marque.etat === 'ecrit' || marque.etat === 'retenu')) {
      const motif = motifDeRetraitJoueurs365(marque, lue);
      const plusNeuve = e.revision > Number(marque.revision ?? 0);
      if (motif === null && !e.relance && !plusNeuve) return annuler('deja-a-jour', `marque « ${marque.etat} » sous la révision ${marque.revision} : rien n'est changé`);
      const r = retirerLeContenuJoueurs365(database, row, marque, { maintenant, mode: 'passe', motif: motif ?? (e.relance ? 'relance' : 'revision') });
      if (r.changes !== 1) throw new Error(`ecrireJoueurs365 : porte de retrait de ${e.match_key} : ${r.changes} rangée(s) au lieu d'une`);
      Object.assign(compte, r);
    }
    const prolonge = PROLONGES_JOUEURS365.includes(lue.reason);
    const relireEtVerifier = (attendu) => {
      const apres = database.prepare(S.relireDeroule).get(e.source_ref, e.match_key);
      if ((apres?.events ?? null) !== (attendu.events ?? null) || (apres?.lineups ?? null) !== (attendu.lineups ?? null)) {
        const erreur = new Error(`porte-incoherente : ${e.match_key} : déroulé ou composition relus autres que ceux attendus ; rien n'est écrit`);
        erreur.motif = 'porte-incoherente';
        throw erreur;
      }
    };
    const ajouterRetrait = () => {
      for (const k of ['retirees', 'gardees', 'absentes', 'gardesDeroule', 'gardesLineups']) bilan[k] += compte[k];
    };
    // R51 : une ligne `players` restée dans ce match vient d'une autre source : la marque seule, le retrait reste fait.
    if (plan.etat === 'ecrit' || plan.etat === 'retenu') {
      const n = Number(database.prepare(S.autresLignes).get(e.match_key).n);
      if (n > 0) {
        const copie = { ...plan, etat: 'refus', motif: 'joueurs-deja-la', motifs: ['joueurs-deja-la'], lignesPlayers: [], lignesFeuille: [], deroule: sansEcritureJoueurs365(vue.events, prolonge), lineups: sansEcritureJoueurs365(vue.lineups, false), comptes: { ...(plan.comptes ?? {}), lignes: 0 } };
        const m = marqueJoueurs365({ plan: copie, avant: avantDesEssais, le: maintenant, lueLe: e.lueLe, rangee: lue, revision: e.revision });
        const r = database.prepare(S.porte).run(JSON.stringify(m), 0, null, 0, null, compte.avance ? 1 : 0, maintenant, 0, row.sources, e.source_ref, e.match_key);
        if (Number(r.changes) !== 1) return annuler('porte-fermee', 'la porte d’écriture n’a pas changé une rangée exactement : rien n’est écrit');
        relireEtVerifier(vue);
        database.exec('COMMIT');
        ajouterRetrait();
        refuser(e, 'joueurs-deja-la', `${n} ligne(s) players d'une autre source dans ce match : la marque seule est posée, ces lignes restent`, true);
        return;
      }
    }
    // R52 : les membres, puis les lignes `players` d'un écrit, chacune relue et empreinte.
    let lignes = 0;
    let membres = 0;
    let ecarts = 0;
    if (plan.etat === 'ecrit' || plan.etat === 'retenu') {
      const restes = Number(database.prepare(S.compterEcrits).get(e.match_key).n);
      if (restes > 0) throw new Error(`ecrireJoueurs365 : ${restes} membre(s) de ${e.match_key} encore à ligne_ecrite 1 : panne, rien n'est écrit`);
      database.prepare(S.effacerMembres).run(e.match_key);
      const inserer = database.prepare(S.insererMembre);
      const valeur = (m, k) => (k === 'match_key' ? e.match_key : k === 'ligne_ecrite' ? 0 : k === 'empreinte' ? null : k === 'revision' ? e.revision : k === 'ecrit_le' ? maintenant : valeurJoueurs365(m[k]));
      for (const m of plan.lignesFeuille) {
        inserer.run(...CLES_FEUILLES_JOUEURS365.map((k) => valeur(m, k)));
        membres += 1;
      }
      if (plan.etat === 'ecrit') {
        const colonnes = ['match_key', 'side', ...colonnesPlayersJoueurs365(e.revision)];
        const ecrire = database.prepare(e.revision === 1 ? S.insererPlayers1 : sqlInsererPlayersJoueurs365(e.revision));
        const relire = database.prepare(S.lignePlayers);
        const marquer = database.prepare(S.marquerMembre);
        for (const l of plan.lignesPlayers) {
          ecrire.run(...colonnes.map((c) => (c === 'match_key' ? e.match_key : valeurJoueurs365(l[c]))));
          const relue = relire.get(e.match_key, l.side, l.player_key);
          if (!relue) throw new Error(`ecrireJoueurs365 : la ligne ${l.player_id} de ${e.match_key} n'est pas relue`);
          const empreinte = empreinteDeLigneJoueurs365(relue, e.revision);
          const membre = plan.lignesFeuille.find((m) => m.side === l.side && m.player_id === l.player_id);
          if ((membre?.empreinte ?? null) !== empreinte) ecarts += 1;
          if (Number(marquer.run(empreinte, e.match_key, l.side, l.player_id).changes) !== 1) throw new Error(`ecrireJoueurs365 : aucun membre de ${e.match_key} pour la ligne ${l.player_id}`);
          lignes += 1;
        }
      }
    }
    // R53, R54 : la porte ; updated_at avance si des lignes, un déroulé ou une composition sont écrits ou retirés.
    const marqueNeuve = marqueJoueurs365({ plan, avant: avantDesEssais, le: maintenant, lueLe: e.lueLe, rangee: lue, revision: e.revision });
    const deroule = plan.deroule.etat === 'ecrit';
    const composition = plan.lineups.etat === 'ecrit';
    const ecrit = lignes > 0 || deroule || composition;
    let sources = row.sources;
    let changerSources = false;
    if (ecrit) {
      // R2b-4 (m4) : sources NULL vaut [] ; illisible, ou pas une liste : laissé.
      const liste = (row.sources ?? null) === null ? [] : jsonJoueurs365(row.sources);
      const adresse = adresseJoueurs365(e.gameId);
      if (Array.isArray(liste) && !liste.includes(adresse)) {
        sources = JSON.stringify([...liste, adresse]);
        changerSources = true;
      }
    }
    const r = database.prepare(S.porte).run(JSON.stringify(marqueNeuve), deroule ? 1 : 0, deroule ? plan.deroule.texte : null, composition ? 1 : 0, composition ? plan.lineups.texte : null,
      ecrit || compte.avance ? 1 : 0, maintenant, changerSources ? 1 : 0, sources, e.source_ref, e.match_key);
    if (Number(r.changes) !== 1) return annuler('porte-fermee', 'la porte d’écriture n’a pas changé une rangée exactement : rien n’est écrit');
    relireEtVerifier({ events: deroule ? plan.deroule.texte : vue.events, lineups: composition ? plan.lineups.texte : vue.lineups });
    database.exec('COMMIT');
    ajouterRetrait();
    if (plan.etat === 'ecrit') bilan.ecrits += 1;
    else if (plan.etat === 'retenu') bilan.retenus += 1;
    else bilan.marques += 1;
    bilan.lignes += lignes;
    bilan.membres += membres;
    bilan.ecartsEmpreinte += ecarts;
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw error;
  }
}

/** R57 : la liste du retrait — nos rangées, jamais meta.rev, marque ecrit ou retenu, dont motifDeRetrait n'est pas nul. */
export function listeARetirerJoueurs365({ database = openDb() } = {}) {
  return database.prepare(SQL_JOUEURS_365.liste).all().flatMap((row) => {
    const motif = motifDeRetraitJoueurs365(jsonJoueurs365(row.joueurs365), rangeeLueJoueurs365(row));
    return motif === null ? [] : [{ source_ref: row.source_ref, match_key: row.match_key, motif }];
  });
}

/**
 * R57 : le retrait, une transaction par rangée ; rangée et marque relues, motifDeRetrait refait sous le verrou ; nul :
 * `inchange` (sauf en niveau2 : toute rangée marquée). Puis R55, R56. Rend { retires, inchanges, retirees, gardees,
 * absentes, gardesDeroule, gardesLineups, refus: [{ source_ref, match_key, motif, detail }] }. `enTransaction` (l'outil du
 * niveau 2, R60) : l'appelant tient la transaction ; chaque rangée a alors son SAVEPOINT.
 */
export function retirerJoueurs365(rangees, { database = openDb(), maintenant = new Date().toISOString(), mode = 'passe', enTransaction = false } = {}) {
  if (!isoJoueurs365(maintenant)) throw new TypeError('retirerJoueurs365 : `maintenant` attendu (ISO canonique, celui de toISOString)');
  if (mode !== 'passe' && mode !== 'niveau2') throw new TypeError(`retirerJoueurs365 : mode « ${mode} » (passe ou niveau2)`);
  // R2b-6 (m6 b) : enTransaction suppose la transaction de l'appelant ouverte ; une base qui dit le contraire : rien demandé.
  if (enTransaction && database?.isTransaction === false) throw new TypeError('retirerJoueurs365 : enTransaction sur une base hors transaction (isTransaction faux) : rien n’est demandé à la base');
  exigerTablesJoueurs365(database, 'retirerJoueurs365');
  const commencer = () => database.exec(enTransaction ? 'SAVEPOINT retrait_joueurs365' : 'BEGIN IMMEDIATE');
  const annuler = () => database.exec(enTransaction ? 'ROLLBACK TO retrait_joueurs365; RELEASE retrait_joueurs365' : 'ROLLBACK');
  const valider = () => database.exec(enTransaction ? 'RELEASE retrait_joueurs365' : 'COMMIT');
  const bilan = { retires: 0, inchanges: 0, retirees: 0, gardees: 0, absentes: 0, gardesDeroule: 0, gardesLineups: 0, refus: [] };
  for (const x of Array.isArray(rangees) ? rangees : []) {
    if (!estObjetJoueurs365(x) || typeof x.source_ref !== 'string' || typeof x.match_key !== 'string') {
      bilan.refus.push({ source_ref: null, match_key: null, motif: 'entree-mal-formee', detail: 'source_ref et match_key attendus' });
      continue;
    }
    commencer();
    try {
      const row = database.prepare(SQL_JOUEURS_365.relire).get(x.source_ref, x.match_key);
      if (!row) {
        annuler();
        bilan.refus.push({ source_ref: x.source_ref, match_key: x.match_key, motif: 'rangee-absente', detail: 'aucune rangée' });
        continue;
      }
      const marque = jsonJoueurs365(row.joueurs365);
      const motif = motifDeRetraitJoueurs365(marque, rangeeLueJoueurs365(row));
      if (motif === null && mode !== 'niveau2') {
        annuler();
        bilan.inchanges += 1;
        continue;
      }
      const r = retirerLeContenuJoueurs365(database, row, marque, { maintenant, mode, motif: motif ?? 'niveau2' });
      if (r.changes !== 1) {
        annuler();
        bilan.refus.push({ source_ref: x.source_ref, match_key: x.match_key, motif: 'porte-fermee', detail: 'rangée touchée par FotMob (meta.rev), ou contrôle hors de la porte de retrait : rien n’est retiré' });
        continue;
      }
      valider();
      bilan.retires += 1;
      for (const k of ['retirees', 'gardees', 'absentes', 'gardesDeroule', 'gardesLineups']) bilan[k] += r[k];
    } catch (error) {
      try { annuler(); } catch { /* déjà annulée */ }
      throw error;
    }
  }
  return bilan;
}

/**
 * R57 : le plan du retrait, en lecture seule, par la même décision pure. En `passe` : la liste ; en `niveau2` : toute
 * rangée marquée, ou qui garde une ligne écrite, rangée dans la porte de retrait (`rangees`) ou hors porte (`horsPorte`).
 * Tables d'E2b absentes : rien à faire.
 */
export function planDuRetraitJoueurs365({ database = openDb(), mode = 'passe' } = {}) {
  if (mode !== 'passe' && mode !== 'niveau2') throw new TypeError(`planDuRetraitJoueurs365 : mode « ${mode} » (passe ou niveau2)`);
  const tables = tablesJoueurs365(database);
  const plan = { mode, tables, rangees: [], horsPorte: [], lignesEcrites: 0, extraits: 0 };
  if (!tables.feuilles || !tables.extraits) return plan;
  const compter = database.prepare(SQL_JOUEURS_365.compterEcrits);
  for (const row of database.prepare(mode === 'niveau2' ? SQL_JOUEURS_365.marquees : SQL_JOUEURS_365.liste).all()) {
    const marque = jsonJoueurs365(row.joueurs365);
    const motif = motifDeRetraitJoueurs365(marque, rangeeLueJoueurs365(row));
    if (mode === 'passe' && motif === null) continue;
    const x = { source_ref: row.source_ref, match_key: row.match_key, date: row.date, etat: marque?.etat ?? null, motif, lignesEcrites: Number(compter.get(row.match_key).n) };
    const dansLaPorte = (row.rev ?? null) === null && CONTROLES_RETRAIT_JOUEURS365.includes(row.controle) && /^365:[1-9]\d*$/.test(String(row.source_ref ?? ''));
    if (dansLaPorte) {
      plan.rangees.push(x);
      plan.lignesEcrites += x.lignesEcrites;
    } else plan.horsPorte.push(x);
  }
  plan.extraits = Number(database.prepare(SQL_JOUEURS_365.compterExtraits).get().n);
  return plan;
}

/**
 * R58 (A13 ; A5.1) : ranger l'extrait d'une feuille, appelé par E2b-3 avant la traduction. Rend { range: 1, refus: null }
 * ou { range: 0, refus: { motif, detail } } : `entree-mal-formee`, `extrait-faux`, `porte-fermee`. Jamais updated_at.
 */
export function rangerExtraitJoueurs365(e, { database = openDb() } = {}) {
  const refus = (motif, detail) => ({ range: 0, refus: { motif, detail } });
  if (!estObjetJoueurs365(e)) return refus('entree-mal-formee', 'entrée absente');
  if (typeof e.source_ref !== 'string' || !/^365:[1-9]\d*$/.test(e.source_ref) || e.source_ref !== `365:${e.gameId}`) return refus('entree-mal-formee', `source_ref « ${e.source_ref} »`);
  if (typeof e.match_key !== 'string' || e.match_key === '') return refus('entree-mal-formee', 'match_key vide');
  if (!Number.isInteger(e.revision) || e.revision < 1) return refus('entree-mal-formee', `révision « ${e.revision} »`);
  if (!isoJoueurs365(e.lueLe)) return refus('entree-mal-formee', `lueLe « ${e.lueLe} » : ISO exacte attendue`);
  if (typeof e.texte !== 'string' || typeof e.sha1 !== 'string') return refus('entree-mal-formee', 'texte et sha1 attendus');
  if (sha1Joueurs365(e.texte) !== e.sha1) return refus('extrait-faux', 'le sha1 du texte n’est pas celui donné');
  exigerTablesJoueurs365(database, 'rangerExtraitJoueurs365');
  const r = database.prepare(SQL_JOUEURS_365.rangerExtrait).run(e.match_key, Number(e.gameId), e.lueLe, e.revision, e.sha1, e.texte, e.source_ref, e.match_key);
  if (Number(r.changes) !== 1) return refus('porte-fermee', 'rangée absente, touchée par FotMob (meta.rev) ou hors des contrôles : rien n’est rangé');
  return { range: 1, refus: null };
}

/** R58 : l'extrait rangé d'un match, sha1 recalculé ; faux ou illisible : null, compté `abime` (dans `comptes`, s'il est donné). */
export function lireExtraitJoueurs365(matchKey, { database = openDb(), comptes = null } = {}) {
  const row = database.prepare(SQL_JOUEURS_365.lireExtrait).get(matchKey);
  if (!row) return null;
  const abime = () => {
    if (estObjetJoueurs365(comptes)) comptes.abime = (Number(comptes.abime) || 0) + 1;
    return null;
  };
  if (sha1Joueurs365(row.extrait) !== row.sha1) return abime();
  let extrait;
  try {
    extrait = JSON.parse(row.extrait);
  } catch {
    return abime();
  }
  return { match_key: row.match_key, gameId: Number(row.game_id), lueLe: row.lu_le, revision: Number(row.revision), sha1: row.sha1, texte: row.extrait, extrait };
}

/**
 * R59 (D § 2.3 ; C-1 § 9.3) : un seul DELETE des extraits lus avant `maintenant` moins GARDE_EXTRAITS_365_JOURS jours,
 * hors des match_key de `garder` (liés à un pari ou à un pronostic gelé). `garder` pas une liste de textes :
 * `liens-indisponibles`, rien d'effacé. Aucune autre table. Rend { effaces, seuil, refus }.
 */
export function purgerExtraitsJoueurs365({ garder, maintenant } = {}, { database = openDb() } = {}) {
  if (!isoJoueurs365(maintenant)) throw new TypeError('purgerExtraitsJoueurs365 : `maintenant` attendu (ISO canonique, celui de toISOString)');
  if (!Array.isArray(garder) || !garder.every((x) => typeof x === 'string')) return { effaces: 0, seuil: null, refus: { motif: 'liens-indisponibles', detail: 'les liens aux paris et aux pronostics gelés manquent : rien n’est effacé' } };
  exigerTablesJoueurs365(database, 'purgerExtraitsJoueurs365');
  const seuil = new Date(Date.parse(maintenant) - GARDE_EXTRAITS_JOUEURS_365 * JOUR_MS_JOUEURS365).toISOString();
  const r = database.prepare(SQL_JOUEURS_365.purger).run(seuil, JSON.stringify(garder));
  return { effaces: Number(r.changes), seuil, refus: null };
}
// [365, séance 1 : ajout pur, fin]
