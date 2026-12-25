/**
 * listesJoueurs365.js — lot E2b-3 (23/12/2026 ; consigne e2b/consignes/C-3-E2b-3.md, R89 ; § 11 ; § 9.14) : les lectures de
 * l'étape `joueurs365` (etapes365.js, B3) dans le magasin, en LECTURE SEULE. Modèles : identiteDuMatch365.js:375-380
 * (une connexion node:sqlite ouverte par l'appelant, un objet figé) et matchStatsDb.js:3274-3311 (nos rangées 365).
 * Nos rangées : `source_ref LIKE '365:%'`, `meta.rev` nul (jamais une rangée FotMob), contrôle de la liste d'écriture
 * (`espn`, `non-controle`, `corrige`) ; `reason` et `kickoff` lus dans `meta` comme matchStatsDb.js:3276. Aucune règle de
 * reprise en SQL (aReprendreJoueurs365 la tient) ; ni INSERT, ni UPDATE, ni DELETE, ni BEGIN. L'heure n'est jamais lue
 * ici : chaque borne de date est donnée par l'appelant.
 * Lot E2b-3b (23/12/2026 ; C-3-amendement-A, R3b-10 b) : la plage de matchStatsDb.js:3802 (OU_JOUEURS365) devant le LIKE,
 * dans `liste`, `nonRelies` et `aEcritDepuis` : l'index de source_ref sert, les rangées lues restent les mêmes.
 */

const NOS_RANGEES = "m.source_ref >= '365:' AND m.source_ref < '365;' AND m.source_ref LIKE '365:%' AND json_extract(m.meta, '$.rev') IS NULL AND m.controle IN ('espn', 'non-controle', 'corrige')";
const COLONNES_LISTE = [
  'm.match_key AS match_key, m.source_ref AS source_ref, m.date AS date, m.league AS league, m.home_goals AS home_goals, m.away_goals AS away_goals,',
  "m.controle AS controle, m.home_id AS home_id, m.away_id AS away_id, json_extract(m.meta, '$.reason') AS reason, json_extract(m.meta, '$.kickoff') AS kickoff,",
  "json_extract(m.meta, '$.joueurs365') AS joueurs365, EXISTS (SELECT 1 FROM extraits_joueurs365 x WHERE x.match_key = m.match_key) AS a_extrait"
].join(' ');
const ORDRE = "ORDER BY m.date DESC, COALESCE(json_extract(m.meta, '$.kickoff'), '') DESC, m.match_key";
/** Les lignes FotMob (meta.rev posé) d'un camp dont le club est l'un des ids (json), entre deux dates comprises. */
const camp = (side, colonne) => [
  'SELECT p.player_id AS player_id, p.name AS name, p.shirt_number AS shirt_number, m.date AS date FROM players p JOIN matches m ON m.match_key = p.match_key',
  `WHERE json_extract(m.meta, '$.rev') IS NOT NULL AND p.side = '${side}' AND m.${colonne} IN (SELECT value FROM json_each(?)) AND m.date >= ? AND m.date <= ? AND p.player_id IS NOT NULL`
].join(' ');

/** R89 : le SQL des lectures, figé. */
export const SQL_LISTES_JOUEURS_365 = Object.freeze({
  liste: `SELECT ${COLONNES_LISTE} FROM matches m WHERE ${NOS_RANGEES} AND m.date >= ? ${ORDRE}`,
  rangee: "SELECT match_key, source_ref, date, league, home_goals, away_goals, controle, events, lineups, json_extract(meta, '$.reason') AS reason FROM matches WHERE source_ref = ? AND match_key = ?",
  // § 11 (E2b-1b, M-4 point 1) : un ORDER BY fixe, date puis player_id.
  effectif: `${camp('home', 'home_id')} UNION ALL ${camp('away', 'away_id')} ORDER BY date, player_id`,
  nomsFotmob: [
    'SELECT p.player_id AS player_id, p.name AS name FROM players p JOIN matches m ON m.match_key = p.match_key',
    "WHERE json_extract(m.meta, '$.rev') IS NOT NULL AND p.player_id IN (SELECT value FROM json_each(?)) AND p.name IS NOT NULL AND p.name <> ''",
    'ORDER BY m.date DESC, m.match_key DESC'
  ].join(' '),
  fusions: 'SELECT from_id, to_id FROM people_merges',
  nonRelies: [
    `SELECT ${COLONNES_LISTE} FROM matches m WHERE ${NOS_RANGEES} AND json_extract(m.meta, '$.joueurs365.etat') IN ('ecrit', 'retenu')`,
    'AND EXISTS (SELECT 1 FROM feuilles_joueurs365 f WHERE f.match_key = m.match_key AND f.player_id IS NULL',
    "AND ((m.match_key || '|' || f.side || '|' || f.membre_id) IN (SELECT value FROM json_each(?)) OR f.athlete_id IN (SELECT value FROM json_each(?))))",
    ORDRE
  ].join(' '),
  aEcritDepuis: "SELECT COUNT(*) AS n FROM matches WHERE source_ref >= '365:' AND source_ref < '365;' AND source_ref LIKE '365:%' AND json_extract(meta, '$.joueurs365.etat') IN ('ecrit', 'retenu', 'retire') AND json_extract(meta, '$.joueurs365.le') >= ?",
  extraitsVieux: [
    'SELECT x.match_key AS match_key, x.lu_le AS lu_le, x.game_id AS game_id, m.source_ref AS source_ref, m.league AS league, m.date AS date, m.home_id AS home_id, m.away_id AS away_id',
    'FROM extraits_joueurs365 x LEFT JOIN matches m ON m.match_key = x.match_key WHERE x.lu_le < ? ORDER BY x.lu_le, x.match_key'
  ].join(' ')
});

const absente = (error) => /no such table/i.test(String(error?.message ?? ''));
const gameIdDe = (sourceRef) => Number(String(sourceRef ?? '').slice(4));
const textes = (v) => JSON.stringify((Array.isArray(v) ? v : []).filter((x) => typeof x === 'string'));

/** La forme de contexte.rangee (C-1 § 3) sans events ni lineups, plus source_ref, kickoff, ids des clubs, marque, aExtrait. */
const rangeeDeLaListe = (row) => ({
  matchKey: row.match_key,
  gameId: gameIdDe(row.source_ref),
  league: row.league ?? null,
  date: row.date ?? null,
  score: { home: row.home_goals ?? null, away: row.away_goals ?? null },
  reason: row.reason ?? null,
  controle: row.controle ?? null,
  source_ref: row.source_ref,
  kickoff: row.kickoff ?? null,
  home_id: row.home_id ?? null,
  away_id: row.away_id ?? null,
  marque: typeof row.joueurs365 === 'string' ? row.joueurs365 : null,
  aExtrait: Number(row.a_extrait) === 1
});

/** R89 : les lectures de l'étape, liées à `database` (connexion node:sqlite ouverte par l'appelant) ; un objet figé. */
export function listesJoueurs365(database) {
  if (!database || typeof database.prepare !== 'function') throw new TypeError('listesJoueurs365 : database manquante (une connexion node:sqlite ouverte par l’appelant)');
  const preparees = new Map();
  const requete = (nom) => {
    if (!preparees.has(nom)) preparees.set(nom, database.prepare(SQL_LISTES_JOUEURS_365[nom]));
    return preparees.get(nom);
  };
  return Object.freeze({
    /** Nos rangées depuis `depuis` (AAAA-MM-JJ), dans l'ordre de R72. */
    liste({ depuis } = {}) {
      return requete('liste').all(String(depuis ?? '')).map(rangeeDeLaListe);
    },
    /** La rangée entière (la forme de contexte.rangee, comme rangeeLueJoueurs365 de matchStatsDb.js), ou null. */
    rangee({ source_ref, match_key } = {}) {
      const row = requete('rangee').get(source_ref ?? null, match_key ?? null);
      if (!row) return null;
      return {
        matchKey: row.match_key,
        gameId: gameIdDe(row.source_ref),
        league: row.league ?? null,
        date: row.date ?? null,
        score: { home: row.home_goals ?? null, away: row.away_goals ?? null },
        reason: row.reason ?? null,
        controle: row.controle ?? null,
        events: row.events ?? null,
        lineups: row.lineups ?? null
      };
    },
    /** R71 : les lignes FotMob au camp de ces ids, dans [du, au] ; la fenêtre du match est faite par effectifDuClub. */
    effectif(ids, { du, au } = {}) {
      const liste = textes(ids);
      return requete('effectif').all(liste, String(du ?? ''), String(au ?? ''), liste, String(du ?? ''), String(au ?? ''))
        .map((r) => ({ player_id: r.player_id, name: r.name ?? null, shirt_number: r.shirt_number ?? null, date: r.date }));
    },
    /** R71 : le nom FotMob le plus récent de chaque id donné : Map(player_id → name). */
    nomsFotmob(ids) {
      const noms = new Map();
      for (const r of requete('nomsFotmob').all(textes(ids))) if (!noms.has(r.player_id)) noms.set(r.player_id, r.name);
      return noms;
    },
    /** R89 : RECOPIE de lectureDesJoueurs.js:23-44 (Map(from → to), résolue de proche en proche, boucle gardée ; table absente : vide). */
    fusions() {
      const brut = new Map();
      try {
        for (const r of database.prepare(SQL_LISTES_JOUEURS_365.fusions).all()) brut.set(String(r.from_id), String(r.to_id));
      } catch (error) {
        if (!absente(error)) throw error;
      }
      const out = new Map();
      for (const de of brut.keys()) {
        let vers = brut.get(de);
        const vus = new Set([de]);
        while (brut.has(vers) && !vus.has(vers)) {
          vus.add(vers);
          vers = brut.get(vers);
        }
        out.set(de, vers);
      }
      return out;
    },
    /** R78 : nos rangées `ecrit` ou `retenu` dont un membre de ces clés (match|camp|membre, ou athlète) est sans player_id. */
    nonRelies({ membres = [], athletes = [] } = {}) {
      const a = JSON.stringify((Array.isArray(athletes) ? athletes : []).filter((x) => Number.isSafeInteger(x)));
      return requete('nonRelies').all(textes(membres), a).map(rangeeDeLaListe);
    },
    /** R79 : le nombre de marques `ecrit`, `retenu` ou `retire` posées depuis `depuis` (ISO). */
    aEcritDepuis(depuis) {
      return Number(requete('aEcritDepuis').get(String(depuis ?? ''))?.n) || 0;
    },
    /** R80 : les extraits lus avant `seuil` (ISO), avec ce que objetDuLien365 lit de leur rangée. */
    extraitsVieux(seuil) {
      return requete('extraitsVieux').all(String(seuil ?? '')).map((r) => ({
        match_key: r.match_key,
        lu_le: r.lu_le,
        gameId: Number(r.game_id),
        source_ref: r.source_ref ?? `365:${r.game_id}`,
        league: r.league ?? null,
        date: r.date ?? null,
        home_id: r.home_id ?? null,
        away_id: r.away_id ?? null
      }));
    }
  });
}
