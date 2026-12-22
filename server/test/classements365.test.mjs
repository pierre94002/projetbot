// Lot D-1 (09/12/2026) : les 66 témoins du module pur `classements365.js` (étape D, les classements officiels repris de
// 365Scores). Conception : d/conception-D-v2.md (§ 7) et d/conception-D-v3-additif.md (§ 4), qui prime.
//
// Règles suivies :
//  - chaque essai porte son numéro suivi d'un point (« T3. … ») : les mutants (essais-tmp/d1/mutants-d1.json) le visent ;
//  - un témoin de refus (R) vérifie le motif EXACT, que le plan n'a ni écriture, ni ordre, ni vérification, que les entrées
//    sont égales avant et après (`lancer`), et son jumeau positif ;
//  - un témoin d'absence a un jumeau qui agit (correction B17) ;
//  - les réponses 365Scores sont les extraits RÉELS de fixtures/classements365/ (recopiés de d/donnees/d-classements/brut/,
//    chacun dit son fichier d'origine et son sha1, et le contrôle de recopie est refait au chargement) ; tout ce que l'essai
//    retouche ou invente est dit « FABRIQUÉ » ; les tables du magasin et les marques sont toutes FABRIQUÉES ;
//  - aucun réseau, aucune base, aucun fichier écrit : l'essai lit seulement ses fixtures et le texte du module (T82).
// Lot D-2a-b (14/12/2026, corrections de la relecture Fable du lot D-2a) : T117 à T121, avant le garde-fou des imports.
// Lot D-2c (14/12/2026, corrections de la relecture Fable du lot D-2b) : T153 à T155 (constats U, X, Y), avant le garde-fou
// des imports.
// Lot D-2d (14/12/2026, corrections de la relecture Fable du lot D-2c) : T172 (constat W), avant le garde-fou des imports.
// Lot D-2e (14-15/12/2026, corrections de la relecture Fable du lot D-2d) : T193 (constat R) et T195 (constat U), après
// T172 ; l'attendu de T172 « sans auMagasin » changé (3 → 4 lignes : la pas-relu d'avant d'une compétition plus suivie y
// est gardée).
// Lot D-2f (15/12/2026, constat V de la relecture Fable du lot D-2d) : T201 (l'arrêt « inattendue » : sérieux, sa cause
// fixe), avant le garde-fou des imports.
// Lot D-2h (15/12/2026, constat g-A de la relecture Fable du lot D-2g) : les deux attendus de la cause fixe de T201 changés
// (« erreurs inattendues, sans réussite entre elles : arrêt de D pour la passe » : le texte de la règle prudente).
// Lot D-3 (15/12/2026, textes de D) : T216 (e-E : la « pas-relu » gardée d'une compétition plus suivie prend un texte fixe)
// et T217 (U : au plus trois textes réunis, puis « (et N de plus) » ; un texte n'est sauté que s'il est ÉGAL à un texte
// réuni), après T201 ; les trois attendus de T193 qui gardaient le texte d'avant de cette « pas-relu » changés (e-E) ; le
// titre de T201 dit la règle prudente (h-C).
// Lot D-5 (16/12/2026, la table ZONES_365 définitive, sonde du 15/12) : T24 réécrit (la table exacte, les quatre lecteurs
// comparés au mot de FotMob, les mots des fixtures lus pour leur compétition) avec ses données (ZONES_ATTENDUES, aussi lue
// par ligneMagasin, PAR_COMPETITION_ATTENDUES, DEJA_LUS_1512, motifsDe, VOTE_1512) ; T220 à T224, avant le garde-fou des
// imports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../src/data/sources365/classements365.js';

const ICI = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(ICI, 'fixtures', 'classements365');
const MODULE = join(ICI, '..', 'src', 'data', 'sources365', 'classements365.js');
const H = 3600000;
const J = 24 * H;
const sha1 = (t) => createHash('sha1').update(t).digest('hex');
const copie = (o) => structuredClone(o);
const iso = (ms) => new Date(ms).toISOString();

// « Maintenant » de la plupart des essais : jeudi 10/12/2026 à 0 h 30 de Paris (la passe de nuit).
const MS = Date.parse('2026-12-09T23:30:00.000Z');
// Le dernier relevé de FotMob (Q4) : toutes les tables du magasin FABRIQUÉ datent de là, sauf mention.
const LE_30_11 = '2026-11-30T22:30:43.329Z';

// Les 17 clés de mapTable (fotMobProvider.js:1752-1771), dans l'ordre.
const CLES_MAPTABLE = ['rank', 'teamId', 'teamName', 'shortName', 'teamLogo', 'played', 'won', 'drawn', 'lost', 'goalsFor',
  'goalsAgainst', 'goalDiff', 'points', 'deduction', 'description', 'home', 'away'];

// ---------------------------------------------------------------------------------------------------------------------
// Les réponses 365Scores (RÉELLES, extraits réduits)
// ---------------------------------------------------------------------------------------------------------------------

const FIXTURES_LUES = new Map();
function lireFixture(nom) {
  if (!FIXTURES_LUES.has(nom)) {
    const f = JSON.parse(readFileSync(join(FIXTURES, `${nom}.json`), 'utf8'));
    const rangees = f.rangees.map((r) => Object.fromEntries(f.cles.map((c, i) => [c, r[i]])));
    const somme = (k) => rangees.reduce((s, r) => s + r[k], 0);
    const c = f.controle;
    // Contrôle de recopie : une faute de recopie dans la fixture rougit ici, pas dans un témoin.
    if (rangees.length !== c.rangees || somme('gamePlayed') !== c.joues || somme('points') !== c.points || somme('for') !== c.buts) {
      throw new Error(`fixture ${nom} : contrôle de recopie rouge`);
    }
    if (!/^[0-9a-f]{40}$/.test(f.sha1) || !String(f.origine).includes(`brut/${nom}.json`)) throw new Error(`fixture ${nom} : origine ou sha1 absent`);
    FIXTURES_LUES.set(nom, f);
  }
  return FIXTURES_LUES.get(nom);
}

const unMatch = (t) => (t ? { competitionId: t[0], seasonNum: t[1], stageNum: t[2], startTime: t[3], statusGroup: t[4] } : null);

/** La réponse 365Scores rebâtie de sa fixture (forme de /web/standings : standings[0] et games[]), neuve à chaque appel. */
function reponse(nom) {
  const f = lireFixture(nom);
  const rows = f.rangees.map((r, i) => {
    const o = Object.fromEntries(f.cles.map((c, j) => [c, r[j]]));
    const m = f.matchs[String(i)];
    return {
      competitor: { id: o['competitor.id'] },
      position: o.position,
      gamePlayed: o.gamePlayed,
      gamesWon: o.gamesWon,
      gamesEven: o.gamesEven,
      gamesLost: o.gamesLost,
      for: o.for,
      against: o.against,
      ratio: o.ratio,
      points: o.points,
      groupNum: o.groupNum,
      destinationNum: o.destinationNum,
      hasPointsDeduction: o.hasPointsDeduction,
      nextMatch: m ? unMatch(m.nextMatch) : null,
      detailedRecentForm: m ? m.detailedRecentForm.map(unMatch) : []
    };
  });
  return {
    standings: [{
      competitionId: f.competitionId,
      seasonNum: f.seasonNum,
      stageNum: f.stageNum,
      isCurrentStage: f.isCurrentStage,
      displayName: f.displayName,
      groups: f.groups.map(([num, name]) => ({ num, name })),
      destinations: f.destinations.map(([num, name]) => ({ num, name })),
      rows,
      pointsDeductions: f.pointsDeductions.map(([competitorId, points]) => ({ competitorId, points }))
    }],
    games: f.games.map(unMatch)
  };
}

/** FABRIQUÉ : retire les matchs en cours (statusGroup 3) de games[]. */
function sansDirect(rep) {
  rep.games = rep.games.filter((g) => g.statusGroup !== 3);
  return rep;
}
const epl = () => sansDirect(reponse('7'));
const rangDe = (rep, id) => rep.standings[0].rows.find((r) => r.competitor.id === id);
const idsDe = (rep, groupe = 'tous') => rep.standings[0].rows.filter((r) => groupe === 'tous' || r.groupNum === groupe).map((r) => r.competitor.id);

/**
 * FABRIQUÉ : les vues domicile et extérieur d'une générale. Domicile = la moitié arrondie au-dessus de chaque chiffre,
 * extérieur = le reste ; domicile + extérieur = générale, champ par champ.
 */
function vuesDe(rep) {
  const vues = {};
  for (const cote of ['domicile', 'exterieur']) {
    const v = copie(rep);
    const s = v.standings[0];
    s.pointsDeductions = [];
    s.rows.forEach((r, i) => {
      const g = rep.standings[0].rows[i];
      const part = (x) => (cote === 'domicile' ? Math.ceil(x / 2) : x - Math.ceil(x / 2));
      r.gamesWon = part(g.gamesWon);
      r.gamesEven = part(g.gamesEven);
      r.gamesLost = part(g.gamesLost);
      r.gamePlayed = r.gamesWon + r.gamesEven + r.gamesLost;
      r.for = part(g.for);
      r.against = part(g.against);
      r.ratio = r.for - r.against;
      r.points = 3 * r.gamesWon + r.gamesEven;
      r.hasPointsDeduction = false;
    });
    vues[cote] = v;
  }
  return vues;
}
const avecVues = (rep) => ({ generale: rep, ...vuesDe(rep) });

// ---------------------------------------------------------------------------------------------------------------------
// L'annuaire et le magasin (FABRIQUÉS)
// ---------------------------------------------------------------------------------------------------------------------

/** FABRIQUÉ : l'annuaire (clubDe365) : tout identifiant entier positif est connu, « fotmob-(id + 900000) ». */
const tid = (id) => `fotmob-${Number(id) + 900000}`;
const clubDe = (id) => (Number.isInteger(Number(id)) && Number(id) > 0 ? { teamId: tid(id), nomFotmob: `Annuaire ${id}` } : null);
const clubDeSauf = (...absents) => (id) => (absents.includes(Number(id)) ? null : clubDe(id));

// Lot D-5 (16/12/2026) : les mots de zone attendus = la table générale DÉFINITIVE de ZONES_365 (sonde du 15/12, d-zones.mjs,
// relue mot par mot : lot-D-5.md § 2). Aussi lue par ligneMagasin (« zone traduite »).
const ZONES_ATTENDUES = {
  'AFC Champions League 2': 'AFC Champions League Two',
  'Championship Group': 'Championship playoff',
  'Championship Round': 'Championship playoff',
  'Final Series Play-offs': 'Championship playoff',
  'Libertadores Qual': 'Copa Libertadores qualification',
  'Middle Play-off': 'Championship playoff',
  'Promotion Play-off': 'Promotion qualification',
  'Quarter Final': 'Championship playoff',
  'Quarter Finals': 'Qualification next stage',
  Relegated: 'Relegation',
  'Relegation Play-off': 'Relegation qualification',
  'Relegation Round': 'Relegation qualification',
  'Round of 16': 'Qualification to 1/8 finals'
};
// Lot D-5 : la table par compétition définitive (« Playoffs » n'a pas de valeur générale).
const PAR_COMPETITION_ATTENDUES = {
  'Liga 1 - Peru': { Playoffs: 'Championship playoff' },
  MLS: { Playoffs: 'Championship playoff' }
};
// Lot D-5 : les mots de la sonde du 15/12 déjà lus sans traduction (MOTS_DEJA_LUS) : aucune entrée, gardés à l'octet.
const DEJA_LUS_1512 = ['AFC Champions League Elite', 'CONMEBOL Libertadores', 'CONMEBOL Libertadores (2nd Phase)',
  'CONMEBOL Libertadores (Group Stage)', 'CONMEBOL Libertadores Play-offs', 'CONMEBOL Libertadores Qualifiers', 'CONMEBOL Sudamericana',
  'CONMEBOL Sudamericana (1st Phase)', 'Copa Libertadores', 'Copa Sudamericana', 'Final', 'Promotion', 'Relegation',
  'UEFA Champions League', 'UEFA Champions League Qualifiers', 'UEFA Conference League Play-offs', 'UEFA Conference League Qualifiers',
  'UEFA Europa League', 'UEFA Europa League Qualifiers'];
// La famille de la simulation attendue pour chaque mot (motifs recopiés de data/simulation/reglages.js:93-101).
const FAMILLES = [
  ['europe', /Champions League|Europa|Conference League|Copa Libertadores|Copa Sudamericana|AFC Champions|CONMEBOL/i],
  ['promotion', /^Promotion$/i],
  ['promotion_barrage', /^Promotion qualification$/i],
  ['playoff', /Championship playoff|Qualification next stage|Qualification to 1\/8|Possible qualification|^Play-off$|^Final$/i],
  ['relegation_barrage', /^Relegation qualification$/i],
  ['relegation', /^Relegation$/i]
];
const familleDe = (mot) => FAMILLES.find(([, motif]) => motif.test(mot ?? ''))?.[0] ?? null;
const FAMILLES_ATTENDUES = {
  'AFC Champions League 2': 'europe',
  'Championship Group': 'playoff',
  'Championship Round': 'playoff',
  'Final Series Play-offs': 'playoff',
  'Libertadores Qual': 'europe',
  'Middle Play-off': 'playoff',
  'Promotion Play-off': 'promotion_barrage',
  'Quarter Final': 'playoff',
  'Quarter Finals': 'playoff',
  Relegated: 'relegation',
  'Relegation Play-off': 'relegation_barrage',
  'Relegation Round': 'relegation_barrage',
  'Round of 16': 'playoff'
};
// Lot D-5 : les quatre lecteurs d'un mot de zone (v2 § 2.5), recopiés : la couleur de l'écran (StandingsTable.vue:45-53,
// zoneClass), la tuile du maintien (LeagueStandingsPanel.vue:241), le banc des débuts (comptesDesDebuts.js:68-69) et les
// familles de la simulation (reglages.js:93-101, lues après trim comme famillesDuLibelle, saisons.js:104-108).
function couleurDe(mot) {
  if (!mot) return '';
  const t = mot.toLowerCase();
  if (t.includes('champions league') || t.includes('libertadores')) return 'ucl';
  if (t.includes('europa') || t.includes('conference') || t.includes('sudamericana')) return 'uel';
  if (t.includes('relegation')) return 'relegation';
  if (t.includes('playoff') || t.includes('promotion') || t.includes('championship')) return 'playoff';
  return '';
}
const motifsDe = (mot) => {
  const d = typeof mot === 'string' ? mot.trim() : '';
  return {
    couleur: couleurDe(mot),
    tuile: /relegation|relégation/i.test(mot ?? ''),
    banc: [/promotion/i.test(mot ?? ''), /relegation/i.test(mot ?? '')],
    familles: d ? FAMILLES.filter(([, motif]) => motif.test(d)).map(([cle]) => cle) : []
  };
};
// Lot D-5 : les 34 mots de 365Scores de la sonde du 15/12 (zones-1512/zones.txt l. 5-97), chacun avec une compétition où il
// est vu et le mot de FotMob aux mêmes rangs (le plus fréquent ; null : FotMob n'y avait rien). Deux votes faux de sens
// remplacés par le mot de FotMob du même sens (« Libertadores Qual », « AFC Champions League 2 »). Le 4e terme : les
// lecteurs voulus quand ils diffèrent de FotMob (deux cas, dits au rapport).
const VOTE_1512 = [
  ['AFC Champions League 2', 'Super League - China', 'AFC Champions League Two'],
  ['AFC Champions League Elite', 'Super League - China', 'AFC Champions League Elite '],
  ['CONMEBOL Libertadores', 'Primera División - Chile', 'Copa Libertadores'],
  ['CONMEBOL Libertadores (2nd Phase)', 'Serie A - Ecuador', 'Copa Libertadores'],
  ['CONMEBOL Libertadores (Group Stage)', 'Serie A - Ecuador', 'Copa Libertadores'],
  ['CONMEBOL Libertadores Play-offs', 'Primera División - Chile', 'CONMEBOL Libertadores Play-offs'],
  ['CONMEBOL Libertadores Qualifiers', 'Primera División - Bolivia', 'Copa Libertadores qualification'],
  ['CONMEBOL Sudamericana', 'Primera División - Bolivia', 'Copa Sudamericana'],
  ['CONMEBOL Sudamericana (1st Phase)', 'Serie A - Ecuador', 'Copa Sudamericana'],
  ['Champion', 'Premier League - Russia', null],
  ['Championship Group', 'Austrian Football Bundesliga', 'Championship playoff'],
  ['Championship Round', "Ligat ha'Al - Israel", 'Championship playoff'],
  ['Copa Libertadores', 'Brazil Série A', 'Copa Libertadores'],
  ['Copa Sudamericana', 'Brazil Série A', 'Copa Sudamericana'],
  ['Final', 'Primera A - Colombia', 'Final'],
  ['Final Series Play-offs', 'MLS', 'Championship playoff'],
  ['Libertadores Qual', 'Brazil Série A', 'Copa Libertadores qualification'],
  ['Middle Play-off', 'First League - Czechia', 'Championship playoff'],
  ['Playoffs', 'MLS', 'Championship playoff'],
  ['Playoffs', 'Liga 1 - Peru', 'Championship playoff'],
  ['Playoffs', 'UEFA Champions League', 'Qualification to 1/16 finals', { couleur: 'playoff', tuile: false, banc: [false, false], familles: [] }],
  ['Promotion', 'Championship', 'Promotion'],
  ['Promotion Play-off', 'Championship', 'Promotion qualification'],
  ['Quarter Final', 'Liga MX', 'Championship playoff'],
  ['Quarter Finals', 'Leagues Cup', null, { couleur: '', tuile: false, banc: [false, false], familles: ['playoff'] }],
  ['Relegated', 'Brazil Série A', 'Relegation'],
  ['Relegation', 'EPL', 'Relegation'],
  ['Relegation Play-off', 'Ligue 1 - France', 'Relegation qualification'],
  ['Relegation Round', 'Austrian Football Bundesliga', 'Relegation qualification'],
  ['Round of 16', 'UEFA Champions League', 'Qualification to 1/8 finals'],
  ['Round of 16', 'Primera División - Argentina', 'Qualification to 1/8 Finals'],
  ['UEFA Champions League', 'EPL', 'Champions League'],
  ['UEFA Champions League Qualifiers', 'Ligue 1 - France', 'Champions League qualification'],
  ['UEFA Conference League Play-offs', 'Dutch Eredivisie', 'Conference League playoff'],
  ['UEFA Conference League Qualifiers', 'Allsvenskan - Sweden', 'Europa Conference League Qualification'],
  ['UEFA Conference League Qualifiers', 'La Liga - Spain', 'Conference League qualification'],
  ['UEFA Europa League', 'EPL', 'Europa League'],
  ['UEFA Europa League Qualifiers', 'Dutch Eredivisie', 'Europa League qualification']
];

/** FABRIQUÉ : la ligne du magasin (forme de mapTable) d'une rangée 365 : mêmes chiffres, noms « FotMob » inventés. */
function ligneMagasin(r, rep, { zone = 'traduite', deduction = null, vues = true } = {}) {
  const s = rep.standings[0];
  const mot = r.destinationNum ? s.destinations.find((d) => d.num === r.destinationNum)?.name ?? null : null;
  const description = mot == null ? null : zone === 'traduite' ? ZONES_ATTENDUES[mot] ?? mot : `${mot} (mot FotMob)`;
  const moitie = (x) => Math.ceil(x / 2);
  const dom = { played: moitie(r.gamesWon) + moitie(r.gamesEven) + moitie(r.gamesLost), won: moitie(r.gamesWon), drawn: moitie(r.gamesEven), lost: moitie(r.gamesLost), goalsFor: moitie(r.for), goalsAgainst: moitie(r.against) };
  const ext = { played: r.gamePlayed - dom.played, won: r.gamesWon - dom.won, drawn: r.gamesEven - dom.drawn, lost: r.gamesLost - dom.lost, goalsFor: r.for - dom.goalsFor, goalsAgainst: r.against - dom.goalsAgainst };
  return {
    rank: r.position,
    teamId: tid(r.competitor.id),
    teamName: `Nom FotMob ${r.competitor.id}`,
    shortName: `NF${r.competitor.id}`,
    teamLogo: null,
    played: r.gamePlayed,
    won: r.gamesWon,
    drawn: r.gamesEven,
    lost: r.gamesLost,
    goalsFor: r.for,
    goalsAgainst: r.against,
    goalDiff: r.for - r.against,
    points: r.points,
    deduction,
    description,
    home: vues ? dom : null,
    away: vues ? ext : null
  };
}

/** FABRIQUÉ : les lignes du magasin d'une réponse (un groupe, ou toutes les rangées), retouchables. */
function lignesDe(rep, { groupe = 'tous', zone = 'traduite', deductions = {}, vues = true, retouche } = {}) {
  const rows = rep.standings[0].rows.filter((r) => groupe === 'tous' || r.groupNum === groupe);
  const lignes = rows.map((r) => ligneMagasin(r, rep, { zone, deduction: deductions[r.competitor.id] ?? null, vues }));
  if (retouche) retouche(lignes);
  return lignes;
}

/** Une table du magasin, forme de lireTablesPourClassements365 : { season, tableName, ord, fetchedAt, rowsTexte, sha1 }. */
function table({ season = 2026, tableName, ord = 0, fetchedAt = LE_30_11, rows }) {
  const rowsTexte = JSON.stringify(rows);
  return { season, tableName, ord, fetchedAt, rowsTexte, sha1: sha1(rowsTexte) };
}
const tableDe = (rep, { tableName, season, ord, fetchedAt, ...o }) => table({ season, tableName, ord, fetchedAt, rows: lignesDe(rep, o) });

/** FABRIQUÉ : une table aux clubs donnés (chiffres sans intérêt pour l'essai). */
function tableClubs({ season, tableName, ord = 0, ids, fetchedAt }) {
  return table({
    season,
    tableName,
    ord,
    fetchedAt,
    rows: ids.map((id, i) => ({ rank: i + 1, teamId: tid(id), teamName: `Nom FotMob ${id}`, shortName: `NF${id}`, teamLogo: null, played: 10, won: 3, drawn: 3, lost: 4, goalsFor: 10, goalsAgainst: 12, goalDiff: -2, points: 12, deduction: null, description: null, home: null, away: null }))
  });
}

/** FABRIQUÉ : une marque de standings_official_sources ; `valide: false` la rend périmée (fetched_at ≠ celui de la table). */
function marque(t, { league, source = '365scores', comp, season365, stage, group = null, nom, phase = 1, valide = true, verifieLe = null }) {
  return {
    league,
    season: t.season,
    table_name: t.tableName,
    source,
    fetched_at: valide ? t.fetchedAt : '2026-11-01T00:00:00.000Z',
    verifie_le: verifieLe,
    competition_365: comp,
    season_365: season365,
    stage_365: stage,
    group_365: group,
    nom_365: nom,
    phase_courante_365: phase
  };
}

/** FABRIQUÉ : un club de la table gardée a un match de moins (une victoire, 3 points, un but). */
const unMatchDeMoins = (i) => (ls) => {
  const l = ls[i];
  l.played -= 1;
  l.won -= 1;
  l.points -= 3;
  l.goalsFor -= 1;
  l.goalDiff -= 1;
};
/** FABRIQUÉ : un club de la table gardée a un match de PLUS. */
const unMatchDePlus = (i) => (ls) => {
  const l = ls[i];
  l.played += 1;
  l.won += 1;
  l.points += 3;
  l.goalsFor += 1;
  l.goalDiff += 1;
};
/** FABRIQUÉ : toutes les lignes à zéro joué (une phase pas commencée). */
const aZero = (ls) => ls.map((l) => ({ ...l, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0, deduction: null, description: null, home: null, away: null }));

// ---------------------------------------------------------------------------------------------------------------------
// Lancer le plan
// ---------------------------------------------------------------------------------------------------------------------

const LIGUES = { 7: 'EPL', 1: 'Championship', 18: 'Serie B - Italy', 150: 'Super League - China', 42: "Ligat ha'Al - Israel", 5062: 'Serie A - Ecuador', 135: 'Primera División - Chile', 84: 'Super League - Greece', 583: 'Liga 1 - Peru', 78: 'Turkey Super League', 634: 'Primera División - Venezuela', 620: 'Primera A - Colombia', 72: 'Primera División - Argentina', 104: 'MLS', 143: 'Besta deildin - Iceland', 113: 'Brazil Série A', 73: 'Primeira Liga - Portugal', 5620: 'Canadian Premier League', 572: 'UEFA Champions League', 7685: 'UEFA Europa Conference League', 141: 'Liga MX' };

/**
 * Lance planDesClassements365 et vérifie que ses entrées n'ont pas bougé (rien de ce qui est gardé ne change, I10).
 * Défauts : la ligue et l'identifiant de la générale, aucune marque, aucun match, l'annuaire FABRIQUÉ, MS.
 */
function lancer(entree) {
  const id = entree.reponses?.generale?.standings?.[0]?.competitionId;
  const e = { league: LIGUES[id], id365: id, matchs: [], marques: [], notesDites: [], ms: MS, clubDe, ...entree };
  const donnees = () => copie({ reponses: e.reponses, tables: e.tables, marques: e.marques, matchs: e.matchs, notesDites: e.notesDites, differencesAcceptees: e.differencesAcceptees, appariementsForces: e.appariementsForces, zones: e.zones });
  const avant = donnees();
  const r = M.planDesClassements365(e);
  assert.deepEqual(donnees(), avant, 'le plan a changé ses entrées');
  return r;
}

const noms = (liste) => (liste ?? []).map((x) => x.tableName);
const ecrites = (r) => noms(r.plan?.ecritures);
const verifiees = (r) => noms(r.plan?.verifiees);
const ordres = (r) => (r.plan?.ordres ?? []).map((o) => [o.tableName, o.ord]);
const lignesEcrites = (r, nom) => JSON.parse(r.plan.ecritures.find((x) => x.tableName === nom).rowsTexte);
const notesDe = (r, code) => (r.notes ?? []).filter((n) => n.code === code);
const lignesDe_ = (r, motif) => (r.lignes ?? []).filter((l) => l.motif === motif);
const sansRien = (r) => !r.plan || (r.plan.ecritures.length === 0 && r.plan.ordres.length === 0 && r.plan.verifiees.length === 0);

/** Un refus (I10) : issue `refusee`, le motif EXACT (et le détail), rien dans le plan, une ligne d'alerte, L lue. */
function refus(r, motif, detail) {
  assert.equal(r.issue, 'refusee', `issue ${r.issue} (motif ${r.motif}, détail ${r.detail})`);
  assert.equal(r.motif, motif, `motif ${r.motif} (détail ${r.detail})`);
  if (detail !== undefined) assert.equal(r.detail, detail);
  assert.ok(sansRien(r), 'un refus ne porte ni écriture, ni ordre, ni vérification');
  assert.equal(lignesDe_(r, motif).length, 1, 'une ligne d’alerte au motif exact');
  assert.equal(r.lue, true);
}
/** Le jumeau positif écrit : issue `ecrite`, la table nommée dans les écritures. */
function ecrite(r, nom) {
  assert.equal(r.issue, 'ecrite', `issue ${r.issue} (motif ${r.motif}, détail ${r.detail})`);
  assert.ok(ecrites(r).includes(nom), `${nom} écrite (${ecrites(r).join(', ')})`);
  assert.equal(r.lue, true);
}

const TABLE_EPL = 'Premier League';
/** Le magasin de l'EPL (FABRIQUÉ) : sa traduction, avec un match de moins pour le 1er club (une écriture est due). */
const magasinEpl = ({ change = true, vues = true, deductions = {} } = {}) => [tableDe(epl(), { tableName: TABLE_EPL, vues, deductions, retouche: change ? unMatchDeMoins(0) : undefined })];
const MARQUE_EPL = { source: '365scores', competition_365: 7, season_365: 132, stage_365: 1, group_365: null, nom_365: 'Premier League', phase_courante_365: 1 };

// =====================================================================================================================
// 7.1 Lecture et traduction
// =====================================================================================================================

test('T1. Liga MX : la phase rendue finie (isCurrentStage:false) est lue ; « Apertura » vérifiée et passée en tête, « Clausura » intouchée', () => {
  const rep = reponse('141');
  const apertura = tableDe(rep, { tableName: 'Apertura', ord: 1 });
  const clausura = table({ tableName: 'Clausura', ord: 0, rows: aZero(lignesDe(rep)) }); // FABRIQUÉ : mêmes clubs, 0 joué
  const r = lancer({ reponses: { generale: rep }, tables: [clausura, apertura] });
  assert.equal(r.issue, 'verifiee');
  assert.equal(r.phaseFinie, true);
  assert.deepEqual(verifiees(r), ['Apertura']);
  assert.deepEqual(ordres(r), [['Apertura', -1]]);
  assert.deepEqual(ecrites(r), []);
  assert.deepEqual(r.plan.verifiees[0].marque, { source: 'fotmob', competition_365: 141, season_365: 152, stage_365: 2, group_365: null, nom_365: 'Liga MX - Apertura', phase_courante_365: 0 });
  assert.deepEqual(r.plan.verifiees[0].avant, { fetchedAt: LE_30_11, sha1: apertura.sha1, ord: 1 });
  assert.equal(r.plan.season, 2026);
  assert.deepEqual(r.lignes, []);
  // isCurrentStage:false suffit (FABRIQUÉ : la phase en cours du Portugal, qui a des matchs à venir de la même phase).
  const pt = reponse('73');
  pt.standings[0].isCurrentStage = false;
  assert.equal(lancer({ reponses: { generale: pt }, tables: [tableDe(pt, { tableName: 'Liga Portugal' })] }).phaseFinie, true);
  // Jumeau : la réponse réelle (isCurrentStage:true, matchs à venir de la même phase) n'est pas finie.
  assert.equal(lancer({ reponses: { generale: reponse('73') }, tables: [tableDe(reponse('73'), { tableName: 'Liga Portugal' })] }).phaseFinie, false);
  // Sans isCurrentStage:false, l'absence de match à venir de la même phase suffit aussi (FABRIQUÉ : prochains matchs retirés).
  const fini = reponse('73');
  for (const x of fini.standings[0].rows) x.nextMatch = null;
  fini.games = [];
  assert.equal(lancer({ reponses: { generale: fini }, tables: [tableDe(fini, { tableName: 'Liga Portugal' })] }).phaseFinie, true);
});

test('T3. Un club inconnu de l’annuaire : refus club-inconnu de toute la compétition (jumeau : écrite)', () => {
  const r = lancer({ reponses: avecVues(epl()), tables: magasinEpl(), clubDe: clubDeSauf(117) });
  refus(r, 'club-inconnu');
  assert.match(r.detail, /117/);
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T4. ratio ≠ for − against : refus forme:ratio (jumeau : écrite)', () => {
  const rep = epl();
  rangDe(rep, 104).ratio = 11; // FABRIQUÉ : 20 − 10 = 10
  refus(lancer({ reponses: { generale: rep, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:ratio');
  // Les chiffres illisibles et l'identifiant de club illisible (FABRIQUÉS) : forme:chiffres, forme:club.
  const negatif = epl();
  rangDe(negatif, 104).against = -1;
  refus(lancer({ reponses: { generale: negatif, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:chiffres');
  const sansId = epl();
  rangDe(sansId, 104).competitor.id = 0;
  refus(lancer({ reponses: { generale: sansId, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:club');
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T5. joués ≠ V + N + D : refus forme:joues (jumeau : écrite)', () => {
  const rep = epl();
  rangDe(rep, 104).gamePlayed = 14; // FABRIQUÉ : 9 + 3 + 1 = 13
  refus(lancer({ reponses: { generale: rep, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:joues');
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

const tableChampionship = (opts = {}) => tableDe(reponse('1'), { tableName: 'Championship', deductions: { 21: -4 }, ...opts });

test('T6. Positions (1, 2, 3, 5), (2, 3, 4), (1, 2, 3, 3, 5) à points différents : refus forme:positions (jumeau : la vraie, écrite)', () => {
  const a = reponse('1');
  a.standings[0].rows.forEach((r, i) => { if (i >= 3) r.position = i + 2; }); // FABRIQUÉ : 1, 2, 3, 5, 6…
  const b = reponse('1');
  b.standings[0].rows.forEach((r) => { r.position += 1; }); // FABRIQUÉ : 2, 3, 4…
  const c = reponse('1');
  c.standings[0].rows[3].position = 3; // FABRIQUÉ : deux 3 (38 et 36 points)
  // FABRIQUÉ : 2, 2, 3, 4… avec une vraie égalité en tête (le 2e prend les chiffres du 1er) : seul « de 1 » le refuse.
  const d = reponse('1');
  const [p0, p1] = d.standings[0].rows;
  for (const k of ['gamePlayed', 'gamesWon', 'gamesEven', 'gamesLost', 'for', 'against', 'ratio', 'points']) p1[k] = p0[k];
  p0.position = 2;
  p1.position = 2;
  for (const rep of [a, b, c, d]) {
    refus(lancer({ reponses: { generale: rep, ...vuesDe(reponse('1')) }, tables: [tableChampionship({ retouche: unMatchDeMoins(0) })] }), 'forme', 'forme:positions');
  }
  // Jumeau : la réponse réelle (positions 13 et 14 réelles : 26 points, 22-22, rangs distincts) est écrite.
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [tableChampionship({ retouche: unMatchDeMoins(0) })] }), 'Championship');
});

test('T6b. Deux positions 3 à égalité vraie (points, différence, buts) : acceptées, en (1, 2, 3, 3, 5) comme en (1, 2, 3, 3, 4)', () => {
  for (const dense of [false, true]) {
    const rep = reponse('1');
    const s = rep.standings[0];
    // FABRIQUÉ : le 4e (Ipswich, 115) prend les chiffres du 3e (7) : 12-2-5, 28-20, 38 points, et la position 3.
    Object.assign(s.rows[3], { gamesWon: 12, gamesEven: 2, gamesLost: 5, for: 28, against: 20, ratio: 8, points: 38, position: 3 });
    if (dense) s.rows.forEach((r, i) => { if (i >= 4) r.position = i; });
    const r = lancer({ reponses: { generale: rep }, tables: [tableDe(rep, { tableName: 'Championship', deductions: { 21: -4 } })] });
    assert.equal(r.issue, 'identique', `dense=${dense} : ${r.issue} ${r.detail ?? ''}`);
  }
});

test('T13. Pénalités, cas réels : signe négatif, rangée gardée, liste de contrôle, et les notes', () => {
  const pen = (rep, rangee = () => null) => M.penalites365({ rangees: rep.standings[0].rows, pointsDeductions: rep.standings[0].pointsDeductions, rangee });
  // Chine (150) : 9 drapeaux, 9 écarts exacts.
  const chine = pen(reponse('150'));
  const attendu = { 2182: -5, 2181: -6, 10300: -5, 2179: -10, 10218: -5, 2180: -10, 2185: -6, 56334: -5, 2195: -7 };
  for (const r of reponse('150').standings[0].rows) {
    const p = chine.get(r.competitor.id);
    assert.equal(p.deduction, attendu[r.competitor.id] ?? null, `Chine ${r.competitor.id}`);
    assert.equal(p.note, null, `Chine ${r.competitor.id} : aucune note`);
  }
  // Championship (1) : Southampton, V10 N5, 31 points, drapeau, liste −4 → −4, sans note.
  assert.deepEqual(pen(reponse('1')).get(21), { deduction: -4, note: null });
  // Juve Stabia (18, 326) : drapeau faux, écart 4, FotMob −4 → −4 ; jumeau sans rangée → null et une note.
  assert.deepEqual(pen(reponse('18'), (id) => (id === 326 ? 4 : null)).get(326), { deduction: -4, note: 'penalite-gardee' });
  assert.deepEqual(pen(reponse('18')).get(326), { deduction: null, note: 'ecart-sans-penalite' });
  // Volos (84, 54421 : écart 3) et UTC Cajamarca (583, 10367 : écart 5), drapeau faux, rangée gardée.
  assert.deepEqual(pen(reponse('84'), (id) => (id === 54421 ? 3 : null)).get(54421), { deduction: -3, note: 'penalite-gardee' });
  assert.deepEqual(pen(reponse('583'), (id) => (id === 10367 ? 5 : null)).get(10367), { deduction: -5, note: 'penalite-gardee' });
  // Israël (42, 606) : liste −6 et −3, écart 9 → −9.
  assert.deepEqual(pen(reponse('42')).get(606), { deduction: -9, note: null });
  // Équateur (5062) : −3 et +3, écart 0 → null et une note chacun.
  const equateur = pen(reponse('5062'));
  assert.deepEqual(equateur.get(9140), { deduction: null, note: 'penalite-desaccord' });
  assert.deepEqual(equateur.get(9143), { deduction: null, note: 'penalite-desaccord' });
  // Chili (135, 8409) : liste −6, écart 0 → null et une note : pas de −6 inventé.
  assert.deepEqual(pen(reponse('135')).get(8409), { deduction: null, note: 'penalite-desaccord' });
  // FABRIQUÉ, « Belgique » : drapeau faux, écart 10, rien de rangé → null et une note.
  const belgique = reponse('84');
  rangDe(belgique, 1022).points = 23; // 11 V → 33 − 10
  assert.deepEqual(pen(belgique).get(1022), { deduction: null, note: 'ecart-sans-penalite' });
  // Points au-dessus (FABRIQUÉ) : écart négatif → null et une note.
  const dessus = reponse('84');
  rangDe(dessus, 1023).points = 31; // 9 V 2 N → 29
  assert.deepEqual(pen(dessus).get(1023), { deduction: null, note: 'points-au-dessus' });
  // Jamais un signe positif.
  for (const nom of ['150', '1', '42', '5062', '135', '18', '84', '583']) {
    for (const [, p] of pen(reponse(nom), () => 5)) assert.ok(p.deduction === null || p.deduction < 0, `${nom} : signe`);
  }
});

test('T13b. Southampton, liste −6 (FABRIQUÉ), ligne gardée à null : −4, une note penalite-desaccord, table écrite', () => {
  const rep = reponse('1');
  rep.standings[0].pointsDeductions = [{ competitorId: 21, points: -6 }];
  const r = lancer({ reponses: avecVues(rep), tables: [tableChampionship({ deductions: {} })] });
  ecrite(r, 'Championship');
  assert.equal(lignesEcrites(r, 'Championship').find((l) => l.teamId === tid(21)).deduction, -4);
  assert.equal(notesDe(r, 'penalite-desaccord').length, 1);
});

test('T13c. Southampton, liste −6 (FABRIQUÉ), ligne gardée à −4 : −4, UNE note, aucun refus', () => {
  const rep = reponse('1');
  rep.standings[0].pointsDeductions = [{ competitorId: 21, points: -6 }];
  // La table gardée n'a pas ses vues : une écriture est due (la pénalité, elle, ne change pas).
  const r = lancer({ reponses: avecVues(rep), tables: [tableChampionship({ vues: false })] });
  ecrite(r, 'Championship');
  assert.equal(lignesEcrites(r, 'Championship').find((l) => l.teamId === tid(21)).deduction, -4);
  assert.equal(notesDe(r, 'penalite-desaccord').length, 1);
  assert.deepEqual(r.lignes, []);
});

test('T23. Une ligne écrite : les 17 clés de mapTable, dans l’ordre ; les noms de FotMob, pas ceux de l’annuaire', () => {
  const r = lancer({ reponses: avecVues(epl()), tables: magasinEpl() });
  ecrite(r, TABLE_EPL);
  const lignes = lignesEcrites(r, TABLE_EPL);
  assert.equal(lignes.length, 20);
  for (const l of lignes) assert.deepEqual(Object.keys(l), CLES_MAPTABLE);
  const arsenal = lignes.find((l) => l.teamId === tid(104));
  assert.deepEqual(arsenal, {
    rank: 1, teamId: tid(104), teamName: 'Nom FotMob 104', shortName: 'NF104', teamLogo: null, played: 13, won: 9, drawn: 3, lost: 1,
    goalsFor: 20, goalsAgainst: 10, goalDiff: 10, points: 30, deduction: null, description: 'UEFA Champions League',
    home: { played: 8, won: 5, drawn: 2, lost: 1, goalsFor: 10, goalsAgainst: 5 }, away: { played: 5, won: 4, drawn: 1, lost: 0, goalsFor: 10, goalsAgainst: 5 }
  });
  assert.deepEqual(r.plan.ecritures[0].marque, MARQUE_EPL);
  assert.equal(r.plan.ecritures[0].nouvelle, false);
});

test('T24. ZONES_365 (lot D-5, sonde du 15/12) : la table exacte ; chaque mot vu passe les quatre lecteurs comme le mot de FotMob (deux écarts voulus) ; « Xyz » est écrit tel quel avec une note', () => {
  // La table définitive, exactement (générale et par compétition).
  assert.deepEqual({ ...M.ZONES_365.general }, ZONES_ATTENDUES);
  assert.deepEqual(Object.fromEntries(Object.entries(M.ZONES_365.parCompetition).map(([L, d]) => [L, { ...d }])), PAR_COMPETITION_ATTENDUES);
  for (const [mot, traduit] of Object.entries(ZONES_ATTENDUES)) {
    const z = M.zoneDe365(mot, 'EPL');
    assert.deepEqual(z, { mot: traduit, inconnu: false }, mot);
    assert.equal(familleDe(z.mot), FAMILLES_ATTENDUES[mot], `famille de ${mot}`);
  }
  // Les 34 mots de la sonde du 15/12 : couleur, tuile, banc et familles lisent la traduction comme le mot de FotMob en face.
  assert.equal(new Set(VOTE_1512.map(([m]) => m)).size, 34);
  for (const [mot, league, fotmob, voulu] of VOTE_1512) {
    const z = M.zoneDe365(mot, league);
    assert.deepEqual(motifsDe(z.mot), voulu ?? motifsDe(fotmob), `${mot} (${league}) → ${z.mot}`);
  }
  // Déjà lus sans traduction : aucune entrée, gardés tels quels, sans note.
  assert.equal(DEJA_LUS_1512.length, 19);
  for (const mot of DEJA_LUS_1512) {
    assert.ok(!Object.hasOwn(M.ZONES_365.general, mot), mot);
    assert.deepEqual(M.zoneDe365(mot, 'EPL'), { mot, inconnu: false }, mot);
  }
  // Sans cible : écrits tels quels, avec la note (« Champion » partout, « Playoffs » hors de MLS et du Pérou).
  assert.deepEqual(M.zoneDe365('Champion', 'Premier League - Russia'), { mot: 'Champion', inconnu: true });
  assert.deepEqual(M.zoneDe365('Playoffs', 'UEFA Champions League'), { mot: 'Playoffs', inconnu: true });
  // Les mots des 22 fixtures, chacun pour SA compétition : tous connus, sauf « Playoffs » des coupes d'Europe (sans cible).
  for (const nom of ['7', '7-type2', '141', '1', '18', '150', '42', '5062', '135', '84', '583', '78', '634', '620', '72', '104', '143', '113', '73', '5620', '572', '7685']) {
    const f = lireFixture(nom);
    const league = LIGUES[f.competitionId];
    assert.ok(league, `${nom} : compétition ${f.competitionId}`);
    for (const [, mot] of f.destinations) {
      assert.equal(M.zoneDe365(mot, league).inconnu, mot === 'Playoffs' && !Object.hasOwn(PAR_COMPETITION_ATTENDUES, league), `${nom} (${league}) : ${mot}`);
    }
  }
  assert.deepEqual(M.zoneDe365('Xyz', 'EPL'), { mot: 'Xyz', inconnu: true });
  // Une valeur par compétition passe avant la valeur générale (FABRIQUÉ).
  const zones = { general: { Playoffs: 'Play-off' }, parCompetition: { 'UEFA Champions League': { Playoffs: 'Qualification next stage' } } };
  assert.equal(M.zoneDe365('Playoffs', 'UEFA Champions League', zones).mot, 'Qualification next stage');
  assert.equal(M.zoneDe365('Playoffs', 'MLS', zones).mot, 'Play-off');
  // Dans le plan : « Xyz » (FABRIQUÉ, la zone 3 de l'EPL) est écrit tel quel, une note zone-inconnue, aucune ligne d'alerte.
  const rep = epl();
  rep.standings[0].destinations[2].name = 'Xyz';
  const r = lancer({ reponses: avecVues(rep), tables: magasinEpl() });
  ecrite(r, TABLE_EPL);
  assert.equal(lignesEcrites(r, TABLE_EPL).find((l) => l.teamId === tid(10)).description, 'Xyz');
  const notes = notesDe(r, 'zone-inconnue');
  assert.equal(notes.length, 1);
  assert.deepEqual(r.lignes, []);
  // Lot D-2a (réponse 1 du lot D-1) : la note porte sa clé (compétition + mot), comme sans-groupe.
  assert.equal(notes[0].cle, 'zone-inconnue|EPL|Xyz');
  // Le lendemain (la clé est dans notesDites) : « Xyz » n'est pas redit, la table est toujours écrite.
  const lendemain = lancer({ reponses: avecVues(rep), tables: magasinEpl(), notesDites: [notes[0].cle] });
  ecrite(lendemain, TABLE_EPL);
  assert.equal(notesDe(lendemain, 'zone-inconnue').length, 0);
  // Jumeau : un mot nouveau (« Abc », FABRIQUÉ, la zone 1 de l'EPL, 4 clubs) est dit une fois le même lendemain ; « Xyz » toujours pas.
  const rep2 = epl();
  rep2.standings[0].destinations[2].name = 'Xyz';
  rep2.standings[0].destinations[0].name = 'Abc';
  const neuf = lancer({ reponses: avecVues(rep2), tables: magasinEpl(), notesDites: [notes[0].cle] });
  assert.deepEqual(notesDe(neuf, 'zone-inconnue').map((n) => n.cle), ['zone-inconnue|EPL|Abc']);
  // Jumeau : sans « Xyz », aucune note.
  assert.equal(notesDe(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), 'zone-inconnue').length, 0);
});

test('T30. « Süper Lig », « Niké liga », « Ligat ha’Al », « Brasileirão » : noms gardés à l’octet', () => {
  const cas = [
    ['78', 'Süper Lig'],
    ['84', 'Niké liga'], // FABRIQUÉ : le nom slovaque posé sur la Grèce
    ['42', "Ligat ha'Al"],
    ['113', 'Brasileirão']
  ];
  for (const [nom, tableName] of cas) {
    const rep = sansDirect(reponse(nom));
    const r = lancer({ reponses: avecVues(rep), tables: [tableDe(rep, { tableName, deductions: nom === '42' ? { 606: -9 } : {}, retouche: unMatchDeMoins(0) })] });
    ecrite(r, tableName);
    assert.ok(Buffer.from(r.plan.ecritures[0].tableName, 'utf8').equals(Buffer.from(tableName, 'utf8')), `${tableName} à l'octet`);
    assert.equal(r.plan.ecritures.length, 1);
  }
});

test('T32. Deux entrées dans standings : refus forme:entrees (jumeau : écrite)', () => {
  const rep = epl();
  rep.standings.push(copie(rep.standings[0])); // FABRIQUÉ
  refus(lancer({ reponses: { generale: rep, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:entrees');
  // Les autres défauts de forme (FABRIQUÉS) : aucune rangée, nom absent, groupe sans nom, groupe sans rangée.
  const sansRangee = epl();
  sansRangee.standings[0].rows = [];
  refus(lancer({ reponses: { generale: sansRangee, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:entrees');
  const sansNom = epl();
  delete sansNom.standings[0].displayName;
  refus(lancer({ reponses: { generale: sansNom, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:nom');
  const groupeSansNom = reponse('620');
  groupeSansNom.standings[0].groups[0].name = '';
  refus(lancer({ reponses: { generale: groupeSansNom }, tables: [] }), 'forme', 'forme:groupes');
  const groupeVide = reponse('620');
  groupeVide.standings[0].groups.push({ num: 9, name: 'Group Z' });
  refus(lancer({ reponses: { generale: groupeVide }, tables: [] }), 'forme', 'forme:groupes');
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T33. competitionId ≠ celui demandé : refus forme:competition (jumeau : écrite)', () => {
  refus(lancer({ id365: 8, reponses: avecVues(epl()), tables: magasinEpl() }), 'forme', 'forme:competition');
  const rep = epl();
  rep.standings[0].competitionId = 8; // FABRIQUÉ
  refus(lancer({ league: 'EPL', id365: 7, reponses: { generale: rep, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:competition');
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T34. Deux rangées au même teamId : refus forme:double-club (jumeau : écrite)', () => {
  // FABRIQUÉ : l'annuaire donne au club 117 le teamId du club 10.
  const double = (id) => (Number(id) === 117 ? clubDe(10) : clubDe(id));
  refus(lancer({ reponses: avecVues(epl()), tables: magasinEpl(), clubDe: double }), 'forme', 'forme:double-club');
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T35. Colombie : un des 12 clubs sans groupe inconnu de l’annuaire → pas de refus, note sans-groupe une seule fois', () => {
  const col = reponse('620');
  const tables = [tableDe(col, { tableName: 'Quadrangular Group A', groupe: 1 }), tableDe(col, { tableName: 'Quadrangular Group B', groupe: 2, ord: 1 })];
  const r = lancer({ reponses: { generale: col }, tables, clubDe: clubDeSauf(20841) });
  assert.equal(r.issue, 'identique', `${r.issue} ${r.motif ?? ''} ${r.detail ?? ''}`);
  const notes = notesDe(r, 'sans-groupe');
  assert.equal(notes.length, 1);
  assert.ok(notes[0].cle, 'la note porte sa clé');
  // Le lendemain : la note n'est pas redite.
  const r2 = lancer({ reponses: { generale: reponse('620') }, tables, clubDe: clubDeSauf(20841), notesDites: [notes[0].cle] });
  assert.equal(notesDe(r2, 'sans-groupe').length, 0);
  // Jumeau : un club de groupe inconnu → club-inconnu.
  refus(lancer({ reponses: { generale: reponse('620') }, tables, clubDe: clubDeSauf(8640) }), 'club-inconnu');
});

test('T37. Une table de S + 1 garde les teamName et shortName de S', () => {
  const rep = reponse('1');
  const t2025 = tableDe(rep, { season: 2025, tableName: 'Championship', retouche: (ls) => { ls[5].shortName = null; } });
  const r = lancer({ reponses: avecVues(rep), tables: [t2025] });
  ecrite(r, 'Championship');
  assert.equal(r.plan.season, 2026);
  const lignes = lignesEcrites(r, 'Championship');
  for (const l of lignes) {
    const id = Number(l.teamId.slice(7)) - 900000;
    assert.equal(l.teamName, `Nom FotMob ${id}`);
    assert.equal(l.shortName, id === idsDe(rep)[5] ? null : `NF${id}`);
  }
});

test('T71. Pénalité rangée (−4) que 365Scores n’a plus (écart 0, drapeau faux) : refus penalite-disparue ; trois jumeaux écrits', () => {
  const garde = () => magasinEpl({ change: false, deductions: { 104: -4 } }); // FABRIQUÉ : Arsenal à −4 au magasin
  refus(lancer({ reponses: avecVues(epl()), tables: garde() }), 'penalite-disparue');
  // Jumeau 1 : écart 4 chez 365Scores (FABRIQUÉ : 26 points) → −4, écrite.
  const ecart = epl();
  rangDe(ecart, 104).points = 26;
  const r1 = lancer({ reponses: avecVues(ecart), tables: garde() });
  ecrite(r1, TABLE_EPL);
  assert.equal(lignesEcrites(r1, TABLE_EPL).find((l) => l.teamId === tid(104)).deduction, -4);
  // Jumeau 2 : le même cas inscrit dans DIFFERENCES_ACCEPTEES_365 → écrite, null, note.
  const differencesAcceptees = [{ league: 'EPL', season: 2026, tableName: TABLE_EPL, motif: 'penalite-disparue', teamId: tid(104) }];
  const r2 = lancer({ reponses: avecVues(epl()), tables: garde(), differencesAcceptees });
  ecrite(r2, TABLE_EPL);
  assert.equal(lignesEcrites(r2, TABLE_EPL).find((l) => l.teamId === tid(104)).deduction, null);
  assert.equal(notesDe(r2, 'difference-acceptee').length, 1);
  // Jumeau 3 : une table NEUVE de S (la pénalité d'une autre table ne la refuse pas) → écrite, null.
  const autre = table({ tableName: 'Premier League (ancienne)', rows: [...lignesDe(epl(), { deductions: { 104: -4 } }), { ...lignesDe(epl())[0], teamId: tid(9001), teamName: 'Nom FotMob 9001' }] });
  const r3 = lancer({ reponses: avecVues(epl()), tables: [autre] });
  ecrite(r3, TABLE_EPL);
  assert.equal(r3.plan.ecritures[0].nouvelle, true);
  assert.equal(lignesEcrites(r3, TABLE_EPL).find((l) => l.teamId === tid(104)).deduction, null);
  // Jumeau 4 : table NEUVE, écart 4 chez 365Scores sans drapeau, −4 rangé dans une autre table de S → −4 repris (FABRIQUÉ).
  const r4 = lancer({ reponses: avecVues(ecart), tables: [autre] });
  ecrite(r4, TABLE_EPL);
  assert.equal(lignesEcrites(r4, TABLE_EPL).find((l) => l.teamId === tid(104)).deduction, -4);
});

// =====================================================================================================================
// 7.2 Rapprochement
// =====================================================================================================================

test('T2. Venezuela : « Group A » et « Clausura - Quadrangular Group A », mêmes clubs, sans marque ni orpheline → sans-depart pour tout (jumeau : vérifiées)', () => {
  const ven = reponse('634');
  const A = tableDe(ven, { tableName: 'Group A', groupe: 1, ord: 0 });
  const B = tableDe(ven, { tableName: 'Group B', groupe: 2, ord: 1 });
  const QA = tableDe(ven, { tableName: 'Clausura - Quadrangular Group A', groupe: 1, ord: 2 });
  const r = lancer({ reponses: { generale: ven }, tables: [A, B, QA] });
  refus(r, 'sans-depart');
  assert.equal(r.phaseFinie, true);
  // Jumeau : une seule table par lettre → les deux groupes vérifiés.
  const j = lancer({ reponses: { generale: reponse('634') }, tables: [A, B] });
  assert.equal(j.issue, 'verifiee');
  assert.deepEqual(verifiees(j).sort(), ['Group A', 'Group B']);
  // Pas 1 : l'appariement forcé lève le doute (FABRIQUÉ).
  const force = [{ league: 'Primera División - Venezuela', nom365: 'Liga FUTVE - Quadrangulars — Group A', tableName: 'Clausura - Quadrangular Group A' }];
  const f = lancer({ reponses: { generale: reponse('634') }, tables: [A, B, QA], appariementsForces: force });
  assert.equal(f.issue, 'verifiee');
  assert.deepEqual(verifiees(f).sort(), ['Clausura - Quadrangular Group A', 'Group B']);
  // Pas 3 : « Apertura » sans table du magasin qui porte ce mot (FABRIQUÉ : deux tables aux mêmes clubs) → sans-depart, dit.
  const mx = reponse('141');
  const p3 = lancer({ reponses: { generale: mx }, tables: [tableDe(mx, { tableName: 'Torneo 1' }), tableDe(mx, { tableName: 'Torneo 2', ord: 1 })] });
  refus(p3, 'sans-depart');
  assert.match(p3.detail, /mot de phase/);
  // Pas 6 : deux candidates récentes aux mêmes clubs ; celle qui a plus de matchs que 365Scores est écartée (FABRIQUÉ).
  const p6 = lancer({ reponses: avecVues(epl()), tables: [...magasinEpl(), tableDe(epl(), { tableName: 'Premier League (autre)', ord: 1, retouche: unMatchDePlus(0) })] });
  ecrite(p6, TABLE_EPL);
  assert.deepEqual(ecrites(p6), [TABLE_EPL]);
  // Pas 0 : la table déjà marquée de la même identité l'emporte sur une autre aux mêmes clubs (FABRIQUÉ).
  const pl = magasinEpl()[0];
  const p0 = lancer({ reponses: avecVues(epl()), tables: [pl, tableDe(epl(), { tableName: 'Premier League (autre)', ord: 1 })], marques: [marque(pl, { league: 'EPL', comp: 7, season365: 132, stage: 1, nom: 'Premier League' })] });
  ecrite(p0, TABLE_EPL);
  assert.deepEqual(ecrites(p0), [TABLE_EPL]);
});

test('T9a. S + 1 : seasonNum neuf, dates de S + 1, somme > 0 → table sous S + 1, S intouchée', () => {
  const rep = reponse('1');
  const t2025 = tableChampionship({ season: 2025 });
  const m = marque(t2025, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'Championship' });
  const sans = lancer({ reponses: { generale: rep }, tables: [t2025], marques: [m] });
  assert.equal(sans.issue, 'vues-requises');
  assert.equal(sans.lue, false);
  const r = lancer({ reponses: avecVues(reponse('1')), tables: [t2025], marques: [m] });
  ecrite(r, 'Championship');
  assert.equal(r.plan.season, 2026);
  assert.deepEqual(r.plan.ecritures.map((e) => [e.tableName, e.nouvelle, e.avant, e.ord]), [['Championship', true, null, 0]]);
  assert.deepEqual(r.plan.ordres, []);
  assert.deepEqual(r.plan.verifiees, []);
  assert.deepEqual(r.plan.ecritures[0].marque, { source: '365scores', competition_365: 1, season_365: 124, stage_365: 1, group_365: null, nom_365: 'Championship', phase_courante_365: 1 });
  // Les vues de S + 1 passent les mêmes contrôles (FABRIQUÉ) : incohérentes → refus ; en cours → rien, L pas lue.
  const v = avecVues(reponse('1'));
  rangDe(v.exterieur, 21).for += 1;
  rangDe(v.exterieur, 21).ratio += 1;
  refus(lancer({ reponses: v, tables: [t2025], marques: [m] }), 'vues-incoherentes');
  const direct = avecVues(reponse('1'));
  direct.domicile.games = [{ competitionId: 1, seasonNum: 124, stageNum: 1, startTime: '2026-12-09T22:00:00+00:00', statusGroup: 3 }];
  const d = lancer({ reponses: direct, tables: [t2025], marques: [m] });
  assert.equal(d.issue, 'en-cours');
  assert.equal(d.lue, false);
});

test('T9b. seasonNum neuf, dates dans S : pas de table S + 1 (phase neuve de la même saison)', () => {
  const t = tableChampionship({ tableName: 'EFL Championship' });
  const m = marque(t, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'Championship' });
  const r = lancer({ reponses: avecVues(reponse('1')), tables: [t], marques: [m] });
  assert.equal(r.plan.season, 2026);
  assert.notEqual(r.motif, 'saison-inattendue');
  ecrite(r, 'Championship');
  assert.ok(r.plan.ecritures.every((e) => e.nouvelle === true && e.tableName === 'Championship'));
});

test('T9c. Dates de S + 1, somme des joués = 0 : aucune table S + 1 (jumeau : T9a, créée)', () => {
  const rep = reponse('1');
  const s = rep.standings[0];
  s.rows.forEach((r, i) => Object.assign(r, { gamePlayed: 0, gamesWon: 0, gamesEven: 0, gamesLost: 0, for: 0, against: 0, ratio: 0, points: 0, position: i + 1, hasPointsDeduction: false })); // FABRIQUÉ
  s.pointsDeductions = [];
  const t2025 = tableChampionship({ season: 2025 });
  const m = marque(t2025, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'Championship' });
  const r = lancer({ reponses: avecVues(rep), tables: [t2025], marques: [m] });
  assert.equal(r.issue, 'identique');
  assert.ok(sansRien(r));
  assert.equal(notesDe(r, 'saison-a-zero').length, 1);
  assert.equal(r.lue, true);
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [t2025], marques: [m] }), 'Championship');
});

test('T9d. Dates de S + 1, seasonNum = celui de la marque : refus saison-inattendue (jumeau : T9a)', () => {
  const t2025 = tableChampionship({ season: 2025 });
  const meme = marque(t2025, { league: 'Championship', comp: 1, season365: 124, stage: 1, nom: 'Championship' });
  refus(lancer({ reponses: avecVues(reponse('1')), tables: [t2025], marques: [meme] }), 'saison-inattendue');
  // Les autres saisons inattendues (FABRIQUÉES) : une saison sautée, aucune table, aucune date, des dates de deux saisons.
  refus(lancer({ reponses: avecVues(reponse('1')), tables: [tableChampionship({ season: 2024 })] }), 'saison-inattendue');
  const vide = lancer({ reponses: avecVues(reponse('1')), tables: [] });
  refus(vide, 'saison-inattendue');
  assert.match(vide.detail, /Aucune table/);
  const sansDate = reponse('1');
  for (const r of sansDate.standings[0].rows) {
    r.detailedRecentForm = [];
    r.nextMatch = null;
  }
  sansDate.games = [];
  const nd = lancer({ reponses: { generale: sansDate }, tables: [tableChampionship()] });
  refus(nd, 'saison-inattendue');
  assert.match(nd.detail, /Aucune date/);
  const deux = reponse('1');
  const forme0 = deux.standings[0].rows[0].detailedRecentForm;
  forme0.push({ ...forme0[0], startTime: '2025-12-01T15:00:00+00:00' });
  refus(lancer({ reponses: { generale: deux }, tables: [tableChampionship()] }), 'saison-inattendue');
  const autre = marque(t2025, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'Championship' });
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [t2025], marques: [autre] }), 'Championship');
});

test('T14. Turquie aux dates réelles de Q4 : « Super Lig » (08/11) écrite, « Süper Lig » (30/11) intouchée', () => {
  const tur = sansDirect(reponse('78'));
  // FABRIQUÉ : 18 clubs à 11 joués (198), puis à 13 joués (234).
  const uniformes = (j, v, n, d, bp, bc) => (ls) => ls.forEach((l) => Object.assign(l, { played: j, won: v, drawn: n, lost: d, goalsFor: bp, goalsAgainst: bc, goalDiff: bp - bc, points: 3 * v + n }));
  const superLig = tableDe(tur, { tableName: 'Super Lig', fetchedAt: '2026-11-08T18:52:58.886Z', retouche: uniformes(11, 5, 3, 3, 15, 12) });
  const superLigU = tableDe(tur, { tableName: 'Süper Lig', fetchedAt: '2026-11-30T22:30:43.329Z', retouche: uniformes(13, 6, 4, 3, 18, 14) });
  const r = lancer({ reponses: avecVues(tur), tables: [superLigU, superLig] });
  ecrite(r, 'Super Lig');
  assert.deepEqual(ecrites(r), ['Super Lig']);
  assert.ok(!verifiees(r).includes('Süper Lig') && !ordres(r).some(([n]) => n === 'Süper Lig'));
  assert.deepEqual(r.plan.ecritures[0].avant, { fetchedAt: '2026-11-08T18:52:58.886Z', sha1: superLig.sha1, ord: 0 });
  // Pas 5 : une table sans marque relevée plus d'une heure avant la plus récente est une orpheline de FotMob (FABRIQUÉ).
  const vieille = tableDe(epl(), { tableName: 'Premier League (vieille)', ord: 1, fetchedAt: '2026-11-01T10:00:00.000Z' });
  const o = lancer({ reponses: avecVues(epl()), tables: [...magasinEpl(), vieille] });
  ecrite(o, TABLE_EPL);
  assert.deepEqual(ecrites(o), [TABLE_EPL]);
});

test('T15. MLS : deux Shields, « Eastern », « Western » → les Shields jamais touchés (jumeau : « Eastern » complétée, écrite)', () => {
  const mls = reponse('104');
  const shields = (fetchedAt) => [
    tableDe(mls, { tableName: 'Supporters Shield', ord: 2, fetchedAt }),
    tableDe(mls, { tableName: "Supporters' Shield", ord: 2, fetchedAt: '2026-11-21T11:01:55.614Z' })
  ];
  const r = lancer({ reponses: { generale: mls }, tables: [tableDe(mls, { tableName: 'Eastern', groupe: 1, ord: 0 }), tableDe(mls, { tableName: 'Western', groupe: 2, ord: 1 }), ...shields(LE_30_11)] });
  assert.equal(r.issue, 'verifiee');
  assert.deepEqual(verifiees(r), ['Eastern', 'Western']);
  const touchees = [...ecrites(r), ...verifiees(r), ...ordres(r).map(([n]) => n)];
  assert.ok(!touchees.some((n) => /Shield/.test(n)));
  // Jumeau : « Eastern » a un match de moins (FABRIQUÉ) → complétée, toute la phase écrite ; Shields intacts.
  const j = lancer({ reponses: avecVues(reponse('104')), tables: [tableDe(mls, { tableName: 'Eastern', groupe: 1, ord: 0, retouche: unMatchDeMoins(3) }), tableDe(mls, { tableName: 'Western', groupe: 2, ord: 1 }), ...shields(LE_30_11)] });
  ecrite(j, 'Eastern');
  assert.deepEqual(ecrites(j), ['Eastern', 'Western']);
  assert.ok(![...ecrites(j), ...verifiees(j)].some((n) => /Shield/.test(n)));
});

test('T16. Deux tables 365Scores vers une seule table : refus sans-depart (jumeau : un pour un)', () => {
  const lignes = lignesDe(epl());
  const t = table({ tableName: 'Premier League', rows: lignes });
  const ident = (g) => ({ competition_365: 7, season_365: 132, stage_365: 1, group_365: g });
  const teamIds = lignes.map((l) => l.teamId);
  const entree = { league: 'EPL', saison: 2026, tables365: [{ nom: 'Premier League — A', identite: ident(1), teamIds, joues: 272 }, { nom: 'Premier League — B', identite: ident(2), teamIds, joues: 272 }], tables: [t], marques: [], appariementsForces: [] };
  const avant = copie(entree);
  const r = M.rapprocherTables365(entree);
  assert.deepEqual(entree, avant);
  assert.equal(r.refus?.motif, 'sans-depart');
  assert.equal(r.paires, undefined);
  // Jumeau : deux tables 365 de clubs distincts, deux tables du magasin → un pour un.
  const tA = table({ tableName: 'A', rows: lignes.slice(0, 10) });
  const tB = table({ tableName: 'B', ord: 1, rows: lignes.slice(10) });
  const joues = (ls) => ls.reduce((t, l) => t + l.played, 0);
  const j = M.rapprocherTables365({ ...entree, tables365: [{ nom: 'Premier League — A', identite: ident(1), teamIds: teamIds.slice(0, 10), joues: joues(lignes.slice(0, 10)) }, { nom: 'Premier League — B', identite: ident(2), teamIds: teamIds.slice(10), joues: joues(lignes.slice(10)) }], tables: [tA, tB] });
  assert.equal(j.refus, undefined);
  assert.deepEqual(j.paires.map((p) => [p.nom365, p.tableName]), [['Premier League — A', 'A'], ['Premier League — B', 'B']]);
});

test('T38. Phase neuve de S (poules jamais publiées par FotMob) : tables neuves en tête, l’autre table intouchée', () => {
  const col = reponse('620');
  const saison = tableDe(col, { tableName: 'Liga BetPlay', ord: 0 }); // FABRIQUÉ : les 20 clubs
  const r = lancer({ reponses: avecVues(col), tables: [saison] });
  assert.equal(r.issue, 'ecrite');
  assert.deepEqual(r.plan.ecritures.map((e) => [e.tableName, e.nouvelle, e.avant, e.ord]), [
    ['Liga BetPlay - Quadrangulars — Group A', true, null, -2],
    ['Liga BetPlay - Quadrangulars — Group B', true, null, -1]
  ]);
  assert.deepEqual(r.plan.ordres, []);
  assert.deepEqual(r.plan.verifiees, []);
  assert.equal(notesDe(r, 'table-neuve').length >= 1, true);
  // Les noms viennent de la table de S (pas de l'annuaire).
  assert.equal(lignesEcrites(r, 'Liga BetPlay - Quadrangulars — Group A')[0].teamName, 'Nom FotMob 8640');
  assert.equal(r.plan.ecritures[0].marque.group_365, 1);
  assert.equal(r.plan.ecritures[1].marque.nom_365, 'Liga BetPlay - Quadrangulars — Group B');
});

const LIGA_MX = 'Liga MX';
const MARQUE_APERTURA = { league: LIGA_MX, comp: 141, season365: 152, stage: 2, nom: 'Liga MX - Apertura', phase: 0 };
/** FABRIQUÉ : la Clausura de janvier 2027 rendue en cours (1 journée : 9 victoires 1-0). */
function clausuraDeJanvier() {
  const rep = reponse('141');
  const s = rep.standings[0];
  Object.assign(s, { stageNum: 3, isCurrentStage: true, displayName: 'Liga MX - Clausura' });
  s.destinations = [];
  s.rows.forEach((r, i) => {
    const gagne = i < 9;
    Object.assign(r, { position: i + 1, gamePlayed: 1, gamesWon: gagne ? 1 : 0, gamesEven: 0, gamesLost: gagne ? 0 : 1, for: gagne ? 1 : 0, against: gagne ? 0 : 1, ratio: gagne ? 1 : -1, points: gagne ? 3 : 0, destinationNum: null, nextMatch: null, detailedRecentForm: [] });
  });
  s.rows[0].detailedRecentForm = [{ competitionId: 141, seasonNum: 152, stageNum: 3, startTime: '2027-01-10T02:00:00+00:00', statusGroup: 4 }];
  s.rows[0].nextMatch = { competitionId: 141, seasonNum: 152, stageNum: 3, startTime: '2027-01-17T02:00:00+00:00', statusGroup: 2 };
  return rep;
}

test('T39. Liga MX : l’Apertura rendue passe à −1 ; en janvier, la Clausura rendue (en cours) passe à −2', () => {
  const rep = reponse('141');
  const r = lancer({ reponses: { generale: rep }, tables: [table({ tableName: 'Clausura', ord: 0, rows: aZero(lignesDe(rep)) }), tableDe(rep, { tableName: 'Apertura', ord: 1 })] });
  assert.deepEqual(ordres(r), [['Apertura', -1]]);
  // Janvier : le magasin après D (Apertura à −1, marquée), la Clausura FotMob à 0 joué.
  const aper = tableDe(rep, { tableName: 'Apertura', ord: -1, fetchedAt: '2026-12-14T23:00:00.000Z' });
  const clau = table({ tableName: 'Clausura', ord: 0, rows: aZero(lignesDe(rep)) });
  const jan = lancer({ ms: Date.parse('2027-01-12T12:00:00.000Z'), reponses: avecVues(clausuraDeJanvier()), tables: [aper, clau], marques: [marque(aper, { ...MARQUE_APERTURA, source: 'fotmob' })] });
  ecrite(jan, 'Clausura');
  assert.deepEqual(jan.plan.ecritures.map((e) => [e.tableName, e.ord]), [['Clausura', -2]]);
  assert.deepEqual(jan.plan.ordres, []);
  assert.ok(![...verifiees(jan), ...ecrites(jan)].includes('Apertura'));
  assert.equal(jan.plan.ecritures[0].marque.phase_courante_365, 1);
  // Déjà en tête (FABRIQUÉ : une autre table loin derrière, à 5) : aucun ord ne bouge.
  const tete = lancer({ reponses: avecVues(epl()), tables: [...magasinEpl(), tableClubs({ season: 2026, tableName: 'Autre', ord: 5, ids: [9001, 9002] })] });
  ecrite(tete, TABLE_EPL);
  assert.equal(tete.plan.ecritures[0].ord, 0);
  assert.deepEqual(tete.plan.ordres, []);
});

/** Le magasin de T40 (FABRIQUÉ) : Apertura à −1 (marque fotmob, stage 2, phase 0), Clausura à −2, mêmes clubs. */
function magasinT40({ marqueClausura = 'courante' } = {}) {
  const rep = reponse('141');
  const aper = tableDe(rep, { tableName: 'Apertura', ord: -1 });
  const clau = table({ tableName: 'Clausura', ord: -2, rows: aZero(lignesDe(rep)) });
  const marques = [marque(aper, { ...MARQUE_APERTURA, source: 'fotmob' })];
  if (marqueClausura !== 'aucune') marques.push(marque(clau, { league: LIGA_MX, source: '365scores', comp: 141, season365: 152, stage: 3, nom: 'Liga MX - Clausura', phase: marqueClausura === 'courante' ? 1 : 0 }));
  return { tables: [aper, clau], marques };
}

test('T40. Garde de la tête : Apertura finie derrière une Clausura courante marquée par D → vérifiée, aucun ord changé, note tete-gardee', () => {
  const r = lancer({ reponses: { generale: reponse('141') }, ...magasinT40() });
  assert.equal(r.issue, 'verifiee');
  assert.deepEqual(verifiees(r), ['Apertura']);
  assert.deepEqual(r.plan.ordres, []);
  assert.deepEqual(r.plan.ecritures, []);
  const notes = notesDe(r, 'tete-gardee');
  assert.equal(notes.length, 1);
  assert.match(notes[0].detail, /Clausura/);
  // Jumeau : la Clausura courante marquée vient APRÈS l'Apertura (FABRIQUÉ) : pas de garde, rien ne bouge, pas de note.
  const m = magasinT40();
  const apres = lancer({ reponses: { generale: reponse('141') }, tables: [m.tables[0], { ...m.tables[1], ord: 0 }], marques: m.marques });
  assert.equal(apres.issue, 'verifiee');
  assert.deepEqual(apres.plan.ordres, []);
  assert.equal(notesDe(apres, 'tete-gardee').length, 0);
});

test('T40b. Clausura marquée en phase 0 : pas de garde, Apertura à −3, pas de note', () => {
  const r = lancer({ reponses: { generale: reponse('141') }, ...magasinT40({ marqueClausura: 'finie' }) });
  assert.deepEqual(ordres(r), [['Apertura', -3]]);
  assert.equal(notesDe(r, 'tete-gardee').length, 0);
});

test('T40c. Clausura sans marque : pas de garde, Apertura à −3', () => {
  const r = lancer({ reponses: { generale: reponse('141') }, ...magasinT40({ marqueClausura: 'aucune' }) });
  assert.deepEqual(ordres(r), [['Apertura', -3]]);
  assert.equal(notesDe(r, 'tete-gardee').length, 0);
});

test('T40d. Même réponse à isCurrentStage:true (FABRIQUÉ) : pas de garde, Apertura à −3', () => {
  const rep = reponse('141');
  rep.standings[0].isCurrentStage = true;
  const r = lancer({ reponses: { generale: rep }, ...magasinT40() });
  assert.deepEqual(ordres(r), [['Apertura', -3]]);
  assert.equal(notesDe(r, 'tete-gardee').length, 0);
});

/** FABRIQUÉ : les lignes de 1.json, et trois clubs absents de la réponse (9001 à 9003). */
const lignesChampionship = () => lignesDe(reponse('1'), { deductions: { 21: -4 } });
const autresClubs = (ids) => ids.map((id) => ({ ...lignesChampionship()[0], teamId: tid(id), teamName: `Nom FotMob ${id}`, shortName: null }));

test('T41. Table neuve dont le nom est pris par une autre identité : refus nom-deja-pris (jumeau : nom libre, écrite)', () => {
  const toutes = lignesChampionship();
  const prise = table({ tableName: 'Championship', rows: [...toutes.slice(0, 21), ...autresClubs([9001, 9002, 9003])] });
  const reste = table({ tableName: 'Relegation Group', ord: 1, rows: toutes.slice(21) });
  const marques = [marque(prise, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'Championship' })];
  refus(lancer({ reponses: avecVues(reponse('1')), tables: [prise, reste], marques }), 'nom-deja-pris');
  const libre = table({ tableName: 'EFL Championship', rows: prise.rowsTexte ? JSON.parse(prise.rowsTexte) : [] });
  const j = lancer({ reponses: avecVues(reponse('1')), tables: [libre, reste], marques: [marque(libre, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'Championship' })] });
  ecrite(j, 'Championship');
  assert.equal(j.plan.ecritures[0].nouvelle, true);
});

test('T42. S + 1 du Championship : 6 clubs neufs, histoire 6 (seuil 8) → écrite', () => {
  const R = idsDe(reponse('1'));
  const c2025 = [...R.slice(0, 18), 9001, 9002, 9003, 9004, 9005, 9006];
  const t2025 = tableClubs({ season: 2025, tableName: 'Championship', ids: c2025 });
  const t2024 = tableClubs({ season: 2024, tableName: 'Championship', ids: [...c2025.slice(6), 8001, 8002, 8003, 8004, 8005, 8006] });
  const r = lancer({ reponses: avecVues(reponse('1')), tables: [t2024, t2025] });
  ecrite(r, 'Championship');
  assert.equal(r.plan.season, 2026);
  const note = notesDe(r, 'table-neuve');
  assert.equal(note.length, 1);
  for (const id of R.slice(18)) assert.match(note[0].detail, new RegExp(`Annuaire ${id}\\b`));
});

test('T42b. S + 1 du Championship : 9 clubs neufs, seuil 8 → refus club-hors-ligue, les 9 nommés (jumeau : T42)', () => {
  const R = idsDe(reponse('1'));
  const c2025 = [...R.slice(0, 15), 9001, 9002, 9003, 9004, 9005, 9006, 9007, 9008, 9009];
  const t2025 = tableClubs({ season: 2025, tableName: 'Championship', ids: c2025 });
  const t2024 = tableClubs({ season: 2024, tableName: 'Championship', ids: [...c2025.slice(6), 8001, 8002, 8003, 8004, 8005, 8006] });
  const r = lancer({ reponses: avecVues(reponse('1')), tables: [t2024, t2025] });
  refus(r, 'club-hors-ligue');
  for (const id of R.slice(15)) assert.match(r.detail, new RegExp(`Annuaire ${id}\\b`));
  const c2025b = [...R.slice(0, 18), 9001, 9002, 9003, 9004, 9005, 9006];
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [tableClubs({ season: 2024, tableName: 'Championship', ids: [...c2025b.slice(6), 8001, 8002, 8003, 8004, 8005, 8006] }), tableClubs({ season: 2025, tableName: 'Championship', ids: c2025b })] }), 'Championship');
});

test('T43. Coupe (C1, 36 clubs) : 25 neufs, histoire 19 → écrite, note qui les nomme ; coupe sans histoire → écrite', () => {
  const R = idsDe(reponse('572'));
  const neufs = Array.from({ length: 25 }, (_, i) => 7001 + i);
  const c2025 = [...R.slice(0, 11), ...neufs];
  const t2025 = tableClubs({ season: 2025, tableName: 'Champions League', ids: c2025 });
  const t2024 = tableClubs({ season: 2024, tableName: 'Champions League', ids: [...c2025.slice(19), ...Array.from({ length: 19 }, (_, i) => 6001 + i)] });
  const r = lancer({ reponses: avecVues(reponse('572')), tables: [t2024, t2025] });
  ecrite(r, 'UEFA Champions League');
  const note = notesDe(r, 'table-neuve');
  assert.equal(note.length, 1);
  for (const id of R.slice(11)) assert.match(note[0].detail, new RegExp(`Annuaire ${id}\\b`));
  // Un club neuf : le nom de l'annuaire, sans nom court ; un club de S : son nom de FotMob.
  const lignes = lignesEcrites(r, 'UEFA Champions League');
  const neuf = lignes.find((l) => l.teamId === tid(R[20]));
  assert.equal(neuf.teamName, `Annuaire ${R[20]}`);
  assert.equal(neuf.shortName, null);
  assert.equal(lignes.find((l) => l.teamId === tid(R[0])).teamName, `Nom FotMob ${R[0]}`);
  // Coupe sans histoire (2025 seule).
  ecrite(lancer({ reponses: avecVues(reponse('572')), tables: [t2025] }), 'UEFA Champions League');
});

test('T43b. Championnat sans S − 1 : seuil max(4, ⌈n/3⌉) → 9 neufs sur 24 refusés, 8 écrits ; Canada (8) : 4 écrits, 5 refusés', () => {
  const R = idsDe(reponse('1'));
  const neufs = (n) => Array.from({ length: n }, (_, i) => 9001 + i);
  const r = lancer({ reponses: avecVues(reponse('1')), tables: [tableClubs({ season: 2025, tableName: 'Championship', ids: [...R.slice(0, 15), ...neufs(9)] })] });
  refus(r, 'club-hors-ligue');
  for (const id of R.slice(15)) assert.match(r.detail, new RegExp(`Annuaire ${id}\\b`));
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [tableClubs({ season: 2025, tableName: 'Championship', ids: [...R.slice(0, 16), ...neufs(8)] })] }), 'Championship');
  const C = idsDe(reponse('5620'));
  ecrite(lancer({ reponses: avecVues(reponse('5620')), tables: [tableClubs({ season: 2025, tableName: 'CPL', ids: [...C.slice(0, 4), ...neufs(4)] })] }), 'Canadian Premier League');
  refus(lancer({ reponses: avecVues(reponse('5620')), tables: [tableClubs({ season: 2025, tableName: 'CPL', ids: [...C.slice(0, 3), ...neufs(5)] })] }), 'club-hors-ligue');
});

test('T44. Un club de moins que la table marquée de la même identité : refus clubs-changes ; ordre des refus ; premier jour', () => {
  const toutes = lignesChampionship();
  const MEME = { league: 'Championship', comp: 1, season365: 124, stage: 1, nom: 'Championship' };
  const plusUn = table({ tableName: 'Championship', rows: [...toutes, ...autresClubs([9001])] });
  refus(lancer({ reponses: avecVues(reponse('1')), tables: [plusUn], marques: [marque(plusUn, MEME)] }), 'clubs-changes');
  // Jumeau : la table marquée a les mêmes clubs → écrite.
  const meme = tableChampionship({ retouche: unMatchDeMoins(0) });
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [meme], marques: [marque(meme, MEME)] }), 'Championship');
  // Sous club-hors-ligue ET clubs-changes : club-hors-ligue d'abord (FABRIQUÉ : le club 3 remplacé par 9999, hors de S).
  const rep = reponse('1');
  rangDe(rep, 3).competitor.id = 9999;
  refus(lancer({ reponses: avecVues(rep), tables: [meme], marques: [marque(meme, MEME)] }), 'club-hors-ligue');
  // Premier jour (aucune marque), un club de moins : nom autre → table neuve et note ; même nom → nom-deja-pris.
  const autreNom = table({ tableName: 'EFL Championship', rows: [...toutes, ...autresClubs([9001])] });
  const neuve = lancer({ reponses: avecVues(reponse('1')), tables: [autreNom] });
  ecrite(neuve, 'Championship');
  assert.equal(neuve.plan.ecritures[0].nouvelle, true);
  assert.equal(notesDe(neuve, 'table-neuve').length, 1);
  refus(lancer({ reponses: avecVues(reponse('1')), tables: [plusUn] }), 'nom-deja-pris');
  // Une table marquée d'une AUTRE identité, à un club près : pas clubs-changes, la table neuve est écrite (FABRIQUÉ).
  const autreIdent = table({ tableName: 'EFL Championship', rows: [...toutes, ...autresClubs([9001])] });
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [autreIdent], marques: [marque(autreIdent, { ...MEME, season365: 123 })] }), 'Championship');
});

test('T45. S + 1 : même nom 365 qu’une marque de S → nom de FotMob repris ; sinon nom 365 et ligne saison-neuve-noms, une fois', () => {
  const t2025 = tableChampionship({ season: 2025, tableName: 'Championship (FotMob)' });
  const repris = lancer({ reponses: avecVues(reponse('1')), tables: [t2025], marques: [marque(t2025, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'Championship' })] });
  ecrite(repris, 'Championship (FotMob)');
  assert.equal(lignesDe_(repris, 'saison-neuve-noms').length, 0);
  const marques = [marque(t2025, { league: 'Championship', comp: 1, season365: 123, stage: 1, nom: 'EFL Championship' })];
  const autre = lancer({ reponses: avecVues(reponse('1')), tables: [t2025], marques });
  ecrite(autre, 'Championship');
  const ligne = lignesDe_(autre, 'saison-neuve-noms');
  assert.equal(ligne.length, 1);
  assert.ok(ligne[0].cle);
  const lendemain = lancer({ reponses: avecVues(reponse('1')), tables: [t2025], marques, notesDites: [ligne[0].cle] });
  ecrite(lendemain, 'Championship');
  assert.equal(lignesDe_(lendemain, 'saison-neuve-noms').length, 0);
});

// =====================================================================================================================
// 7.3 Écriture et gardes
// =====================================================================================================================

test('T7. Moins de joués chez 365Scores (somme, ou un club) : refus moins-de-joues (jumeau : écrite)', () => {
  refus(lancer({ reponses: avecVues(epl()), tables: [tableDe(epl(), { tableName: TABLE_EPL, retouche: unMatchDePlus(0) })] }), 'moins-de-joues');
  // Somme égale, mais un club perd un match (FABRIQUÉ).
  const perd = (ls) => { unMatchDePlus(0)(ls); unMatchDeMoins(1)(ls); };
  refus(lancer({ reponses: avecVues(epl()), tables: [tableDe(epl(), { tableName: TABLE_EPL, retouche: perd })] }), 'moins-de-joues');
  // La somme seule (gardes365, que l'écrivain rejoue) : la table gardée a un club de plus (FABRIQUÉ), aucun club commun ne
  // perd de match. Dans le plan, le rapprochement (mêmes clubs) ne laisse jamais ce cas arriver jusqu'aux gardes.
  const lignes = lignesDe(epl());
  const entree = { gardee: table({ tableName: TABLE_EPL, rows: [...lignes, { ...lignes[0], teamId: tid(9001), teamName: 'Nom FotMob 9001' }] }), nouvelle: lignes, ms: MS };
  const avant = copie(entree);
  assert.equal(M.gardes365(entree)?.motif, 'moins-de-joues');
  assert.match(M.gardes365(entree).detail, /en tout/);
  assert.deepEqual(entree, avant);
  assert.equal(M.gardes365({ gardee: table({ tableName: TABLE_EPL, rows: lignes }), nouvelle: lignes, ms: MS }), null);
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T8. Un club passe de 5 à 27 joués en 9 jours : refus saut-de-joues (jumeau : de 26 à 27, écrite)', () => {
  const isl = reponse('143');
  const ilYa9j = iso(MS - 9 * J);
  const magasin = (club) => [
    tableDe(isl, { tableName: 'Championship Round', groupe: 1, fetchedAt: ilYa9j, retouche: (ls) => Object.assign(ls[0], club) }),
    tableDe(isl, { tableName: 'Relegation Round', groupe: 2, ord: 1, fetchedAt: ilYa9j })
  ];
  refus(lancer({ reponses: avecVues(reponse('143')), tables: magasin({ played: 5, won: 5, drawn: 0, lost: 0, goalsFor: 10, goalsAgainst: 2, goalDiff: 8, points: 15 }) }), 'saut-de-joues');
  ecrite(lancer({ reponses: avecVues(reponse('143')), tables: magasin({ played: 26, won: 18, drawn: 7, lost: 1, goalsFor: 78, goalsAgainst: 28, goalDiff: 50, points: 61 }) }), 'Championship Round');
});

test('T12. Argentine : « Apertura Group A/B » sans vis-à-vis jamais touchées (jumeau : un match manque, la phase rendue écrite)', () => {
  const arg = reponse('72');
  const A = (o = {}) => tableDe(arg, { tableName: 'Clausura Group A', groupe: 1, ord: 0, ...o });
  // B garde les mots de zone de FotMob (FABRIQUÉ) : D écrirait un autre texte, donc « gardée à l'octet » se voit.
  const B = tableDe(arg, { tableName: 'Clausura Group B', groupe: 2, ord: 1, zone: 'fotmob' });
  // FABRIQUÉ : l'Apertura, deux groupes d'une autre composition.
  const la = lignesDe(arg, { groupe: 1 });
  const lb = lignesDe(arg, { groupe: 2 });
  const aperA = table({ tableName: 'Apertura Group A', ord: 2, rows: [...la.slice(0, 8), ...lb.slice(0, 7)] });
  const aperB = table({ tableName: 'Apertura Group B', ord: 3, rows: [...la.slice(8), ...lb.slice(7)] });
  const r = lancer({ reponses: { generale: arg }, tables: [A(), B, aperA, aperB] });
  assert.equal(r.issue, 'verifiee');
  assert.deepEqual(verifiees(r), ['Clausura Group A', 'Clausura Group B']);
  const touchees = (x) => [...ecrites(x), ...verifiees(x), ...ordres(x).map(([n]) => n)];
  assert.ok(!touchees(r).some((n) => n.startsWith('Apertura')));
  const j = lancer({ reponses: avecVues(reponse('72')), tables: [A({ retouche: unMatchDeMoins(0) }), B, aperA, aperB] });
  ecrite(j, 'Clausura Group A');
  assert.deepEqual(ecrites(j), ['Clausura Group A', 'Clausura Group B']);
  assert.ok(!touchees(j).some((n) => n.startsWith('Apertura')));
  // La table sans changement de la phase écrite garde son texte à l'octet ; seule sa date changera.
  assert.equal(j.plan.ecritures[1].rowsTexte, B.rowsTexte);
});

test('T67. Vues où domicile + extérieur ≠ générale : refus vues-incoherentes, vues gardées intactes (jumeau : écrite)', () => {
  const gen = epl();
  const dom = sansDirect(reponse('7-type2')); // RÉEL : la vue domicile du 05/12
  // FABRIQUÉ : l'extérieur = générale − domicile.
  const exterieur = () => {
    const ext = copie(dom);
    for (const r of ext.standings[0].rows) {
      const g = rangDe(gen, r.competitor.id);
      const d = rangDe(dom, r.competitor.id);
      Object.assign(r, { gamesWon: g.gamesWon - d.gamesWon, gamesEven: g.gamesEven - d.gamesEven, gamesLost: g.gamesLost - d.gamesLost, for: g.for - d.for, against: g.against - d.against });
      r.gamePlayed = r.gamesWon + r.gamesEven + r.gamesLost;
      r.ratio = r.for - r.against;
      r.points = 3 * r.gamesWon + r.gamesEven;
    }
    return ext;
  };
  const faux = exterieur();
  rangDe(faux, 104).for += 1; // FABRIQUÉ : un but de trop
  rangDe(faux, 104).ratio += 1;
  refus(lancer({ reponses: { generale: gen, domicile: dom, exterieur: faux }, tables: magasinEpl() }), 'vues-incoherentes');
  // Une vue d'une autre saison, ou qui a un club de plus que la générale (FABRIQUÉES) : refus vues-incoherentes.
  const autreSaison = exterieur();
  autreSaison.standings[0].seasonNum += 1;
  refus(lancer({ reponses: { generale: epl(), domicile: dom, exterieur: autreSaison }, tables: magasinEpl() }), 'vues-incoherentes');
  const clubDePlus = exterieur();
  clubDePlus.standings[0].rows.push({ ...copie(clubDePlus.standings[0].rows[0]), competitor: { id: 9001 } });
  refus(lancer({ reponses: { generale: epl(), domicile: dom, exterieur: clubDePlus }, tables: magasinEpl() }), 'vues-incoherentes');
  const j = lancer({ reponses: { generale: epl(), domicile: dom, exterieur: exterieur() }, tables: magasinEpl() });
  ecrite(j, TABLE_EPL);
  const arsenal = lignesEcrites(j, TABLE_EPL).find((l) => l.teamId === tid(104));
  assert.deepEqual(arsenal.home, { played: 6, won: 5, drawn: 1, lost: 0, goalsFor: 12, goalsAgainst: 4 });
  assert.deepEqual(arsenal.away, { played: 7, won: 4, drawn: 2, lost: 1, goalsFor: 8, goalsAgainst: 6 });
});

test('T72. Phase en cours identique, une table de (L, S) plus récente de 2 h : toute G redatée ; 59 min, ou phase finie : vérifiée', () => {
  const col = reponse('620');
  const T = '2026-12-09T10:00:00.000Z';
  const groupes = () => {
    const A = tableDe(col, { tableName: 'Quadrangular Group A', groupe: 1, fetchedAt: T });
    const B = tableDe(col, { tableName: 'Quadrangular Group B', groupe: 2, ord: 1, fetchedAt: T });
    const ident = (t, g) => marque(t, { league: 'Primera A - Colombia', comp: 620, season365: 130, stage: 8, group: g, nom: `Liga BetPlay - Quadrangulars — Group ${g === 1 ? 'A' : 'B'}` });
    return { tables: [A, B], marques: [ident(A, 1), ident(B, 2)] };
  };
  const clausura = (decalage) => tableDe(col, { tableName: 'Clausura', ord: 2, fetchedAt: iso(Date.parse(T) + decalage) }); // FABRIQUÉ : les 20 clubs
  const g = groupes();
  const r = lancer({ reponses: { generale: col }, tables: [...g.tables, clausura(2 * H)], marques: g.marques });
  assert.deepEqual(ecrites(r), ['Quadrangular Group A', 'Quadrangular Group B']);
  assert.deepEqual(r.plan.ecritures.map((e) => e.rowsTexte), g.tables.map((t) => t.rowsTexte));
  assert.ok(r.plan.ecritures.every((e) => e.marque.source === '365scores' && e.nouvelle === false));
  assert.equal(notesDe(r, 'redatee').length, 1);
  // 59 minutes : vérifiées seulement.
  const j = lancer({ reponses: { generale: reponse('620') }, tables: [...g.tables, clausura(59 * 60000)], marques: g.marques });
  assert.equal(j.issue, 'identique');
  assert.deepEqual(ecrites(j), []);
  assert.deepEqual(verifiees(j), ['Quadrangular Group A', 'Quadrangular Group B']);
  // MLS (finie) : Eastern et Western identiques, un Shield 2 h plus récent → vérifiées seulement.
  const mls = reponse('104');
  const E = tableDe(mls, { tableName: 'Eastern', groupe: 1, fetchedAt: T });
  const W = tableDe(mls, { tableName: 'Western', groupe: 2, ord: 1, fetchedAt: T });
  const mm = (t, gr) => marque(t, { league: 'MLS', source: 'fotmob', comp: 104, season365: 32, stage: 1, group: gr, nom: `MLS — ${gr === 1 ? 'Eastern' : 'Western'} Conference`, phase: 0 });
  const f = lancer({ reponses: { generale: mls }, tables: [E, W, tableDe(mls, { tableName: 'Supporters Shield', ord: 2, fetchedAt: iso(Date.parse(T) + 2 * H) })], marques: [mm(E, 1), mm(W, 2)] });
  assert.equal(f.issue, 'verifiee');
  assert.deepEqual(ecrites(f), []);
  assert.deepEqual(verifiees(f), ['Eastern', 'Western']);
});

test('T73. « Identique » : chiffres, zones, pénalité, vues — un seul sens ; phase finie jugée sur les chiffres seuls', () => {
  const port = reponse('73');
  const lignes = lignesDe(port);
  assert.equal(M.identique365([tableDe(port, { tableName: 'Liga Portugal' })], [lignes]), true);
  assert.equal(M.identique365([tableDe(port, { tableName: 'x', vues: false })], [lignes]), false, 'vues absentes');
  assert.equal(M.identique365([tableDe(port, { tableName: 'x', retouche: (ls) => { ls[0].description = 'Autre zone'; } })], [lignes]), false, 'zone seule');
  assert.equal(M.identique365([null], [lignes]), false, 'table neuve');
  // « undefined » lu « null » ; 0 lu « null ».
  assert.equal(M.identique365([tableDe(port, { tableName: 'x', retouche: (ls) => { delete ls[0].deduction; ls[1].deduction = 0; } })], [lignes]), true);
  // Pénalité seule (1.json, Southampton rangé null).
  const champ = reponse('1');
  const lc = lignesDe(champ, { deductions: { 21: -4 } });
  assert.equal(M.identique365([tableChampionship()], [lc]), true);
  assert.equal(M.identique365([tableChampionship({ deductions: {} })], [lc]), false, 'pénalité seule');
  // Un groupe sur deux (620, un chiffre du groupe B).
  const col = reponse('620');
  const la = lignesDe(col, { groupe: 1 });
  const lb = lignesDe(col, { groupe: 2 });
  assert.equal(M.identique365([tableDe(col, { tableName: 'A', groupe: 1 }), tableDe(col, { tableName: 'B', groupe: 2 })], [la, lb]), true);
  assert.equal(M.identique365([tableDe(col, { tableName: 'A', groupe: 1 }), tableDe(col, { tableName: 'B', groupe: 2, retouche: (ls) => { ls[2].goalsFor += 1; } })], [la, lb]), false, 'un groupe sur deux');
  // Dans le plan, phase en cours : identique → une seule requête (pas de vues) ; la zone seule changée → vues requises.
  assert.equal(lancer({ reponses: { generale: reponse('73') }, tables: [tableDe(port, { tableName: 'Liga Portugal' })] }).issue, 'identique');
  assert.equal(lancer({ reponses: { generale: reponse('73') }, tables: [tableDe(port, { tableName: 'Liga Portugal', retouche: (ls) => { ls[0].description = 'Autre zone'; } })] }).issue, 'vues-requises');
  // Phase finie (141), mots de FotMob, mêmes chiffres → vérifiée sans vues ; un club à un joué de moins → vues requises.
  const mx = reponse('141');
  const fin = lancer({ reponses: { generale: mx }, tables: [tableDe(mx, { tableName: 'Apertura', zone: 'fotmob', vues: false })] });
  assert.equal(fin.issue, 'verifiee');
  assert.equal(lancer({ reponses: { generale: reponse('141') }, tables: [tableDe(mx, { tableName: 'Apertura', zone: 'fotmob', retouche: unMatchDeMoins(4) })] }).issue, 'vues-requises');
});

test('T77. Réponse en S − 1 : en-retard, rien d’écrit, aucune ligne, L lue (jumeau : en S, écrite)', () => {
  const tard = reponse('1');
  for (const r of tard.standings[0].rows) {
    for (const m of r.detailedRecentForm) m.startTime = m.startTime.replace('2026-', '2025-'); // FABRIQUÉ
    if (r.nextMatch) r.nextMatch.startTime = r.nextMatch.startTime.replace('2026-', '2025-');
  }
  const r = lancer({ reponses: avecVues(tard), tables: [tableChampionship({ retouche: unMatchDeMoins(0) })] });
  assert.equal(r.issue, 'en-retard');
  assert.ok(sansRien(r));
  assert.deepEqual(r.lignes, []);
  assert.equal(r.lue, true);
  ecrite(lancer({ reponses: avecVues(reponse('1')), tables: [tableChampionship({ retouche: unMatchDeMoins(0) })] }), 'Championship');
});

// =====================================================================================================================
// 7.4 Phases finies
// =====================================================================================================================

test('T10. Phase finie, mêmes chiffres, mots de zone et signe de FotMob : rien de réécrit, aucune ligne (jumeau : un joué de moins, écrite)', () => {
  const per = reponse('583');
  const r = lancer({ reponses: { generale: per }, tables: [tableDe(per, { tableName: 'Clausura', zone: 'fotmob', deductions: { 10367: 5 } })] });
  assert.equal(r.issue, 'verifiee');
  assert.deepEqual(ecrites(r), []);
  assert.deepEqual(verifiees(r), ['Clausura']);
  assert.deepEqual(r.lignes, []);
  const j = lancer({ reponses: avecVues(reponse('583')), tables: [tableDe(per, { tableName: 'Clausura', zone: 'fotmob', deductions: { 10367: 5 }, retouche: unMatchDeMoins(1) })] });
  ecrite(j, 'Clausura');
  assert.equal(lignesEcrites(j, 'Clausura').find((l) => l.teamId === tid(10367)).deduction, -5);
});

test('T11. Phase finie, mêmes joués, un point de moins : refus phase-finie-differente (jumeau : mêmes chiffres, vérifiée)', () => {
  const mx = reponse('141');
  refus(lancer({ reponses: { generale: mx }, tables: [tableDe(mx, { tableName: 'Apertura', retouche: (ls) => { ls[0].points -= 1; } })] }), 'phase-finie-differente');
  // Phase finie, somme égale mais un club du magasin a un match de plus (FABRIQUÉ) : refus moins-de-joues, pas « différente ».
  const perd = (ls) => { unMatchDePlus(0)(ls); unMatchDeMoins(1)(ls); };
  refus(lancer({ reponses: { generale: reponse('141') }, tables: [tableDe(mx, { tableName: 'Apertura', retouche: perd })] }), 'moins-de-joues');
  const j = lancer({ reponses: { generale: reponse('141') }, tables: [tableDe(mx, { tableName: 'Apertura' })] });
  assert.equal(j.issue, 'verifiee');
  assert.deepEqual(verifiees(j), ['Apertura']);
});

test('T48. Phase finie : deux rangs échangés → note rang-seul, aucune ligne ; cas de DIFFERENCES_ACCEPTEES_365 → écrite, note (jumeau : T11)', () => {
  const mx = reponse('141');
  const echange = lancer({ reponses: { generale: mx }, tables: [tableDe(mx, { tableName: 'Apertura', retouche: (ls) => { ls[8].rank = 10; ls[9].rank = 9; } })] });
  assert.equal(echange.issue, 'verifiee');
  assert.equal(notesDe(echange, 'rang-seul').length, 1);
  assert.deepEqual(echange.lignes, []);
  const differencesAcceptees = [{ league: LIGA_MX, season: 2026, tableName: 'Apertura', motif: 'phase-finie-differente' }];
  const acceptee = lancer({ reponses: avecVues(reponse('141')), tables: [tableDe(mx, { tableName: 'Apertura', retouche: (ls) => { ls[0].points -= 1; } })], differencesAcceptees });
  ecrite(acceptee, 'Apertura');
  assert.equal(notesDe(acceptee, 'difference-acceptee').length, 1);
  assert.deepEqual(acceptee.lignes, []);
  // Jumeau : sans l'entrée, la ligne phase-finie-differente (T11).
  const sans = lancer({ reponses: avecVues(reponse('141')), tables: [tableDe(mx, { tableName: 'Apertura', retouche: (ls) => { ls[0].points -= 1; } })] });
  assert.equal(lignesDe_(sans, 'phase-finie-differente').length, 1);
});

test('T49. Phase finie refusée le samedi 12/12 à 0 h 30 (phaseFinie vrai) ; la nuit suivante, un match de Liguilla → pas à lire ; mardi 8 h → à lire', () => {
  const mx = reponse('141');
  const ms1 = Date.parse('2026-12-11T23:30:00.000Z'); // samedi 12/12, 0 h 30 de Paris
  const r = lancer({ ms: ms1, reponses: { generale: mx }, tables: [tableDe(mx, { tableName: 'Apertura', retouche: (ls) => { ls[0].points -= 1; } })] });
  refus(r, 'phase-finie-differente');
  assert.equal(r.phaseFinie, true);
  const suivies = [{ league: LIGA_MX, id365: 141, coupe: false }];
  const lus = { [LIGA_MX]: { le: iso(ms1), issue: r.issue, phaseFinie: r.phaseFinie } };
  const liguilla = (compte) => [{ league: LIGA_MX, date: '2026-12-12', kickoff: '2026-12-12T20:00:00.000Z', compte }];
  const nuit = Date.parse('2026-12-12T23:30:00.000Z'); // dimanche 13/12, 0 h 30
  assert.deepEqual(M.aLire365({ ms: nuit, suivies, matchs: liguilla(false), lus, essaisVides: {}, relusEnDirect: {} }), []);
  // Jumeau : un match qui compte → à lire la nuit.
  assert.deepEqual(M.aLire365({ ms: nuit, suivies, matchs: liguilla(true), lus, essaisVides: {}, relusEnDirect: {} }).map((x) => x.pourquoi), ['nuit']);
  // Mardi 15/12 à 8 h : le relevé.
  assert.deepEqual(M.aLire365({ ms: Date.parse('2026-12-15T07:00:00.000Z'), suivies, matchs: liguilla(false), lus, essaisVides: {}, relusEnDirect: {} }).map((x) => [x.league, x.pourquoi]), [[LIGA_MX, 'mardi']]);
});

test('T50. Phase neuve vue ; la phase marquée d’avant a un match du magasin daté après son relevé → ligne phase-precedente-incomplete (jumeau : aucun)', () => {
  const rep = reponse('141');
  const aper = tableDe(rep, { tableName: 'Apertura', ord: -1, fetchedAt: '2026-12-14T23:00:00.000Z' });
  const clau = table({ tableName: 'Clausura', ord: 0, rows: aZero(lignesDe(rep)) });
  const entree = { ms: Date.parse('2027-01-12T12:00:00.000Z'), reponses: avecVues(clausuraDeJanvier()), tables: [aper, clau], marques: [marque(aper, { ...MARQUE_APERTURA, source: '365scores' })] };
  const tard = [{ league: LIGA_MX, date: '2026-12-15', kickoff: '2026-12-15T02:00:00.000Z', compte: true }];
  const r = lancer({ ...entree, matchs: tard });
  ecrite(r, 'Clausura');
  assert.equal(lignesDe_(r, 'phase-precedente-incomplete').length, 1);
  assert.match(lignesDe_(r, 'phase-precedente-incomplete')[0].detail, /Apertura/);
  const j = lancer({ ...entree, matchs: [] });
  ecrite(j, 'Clausura');
  assert.equal(lignesDe_(j, 'phase-precedente-incomplete').length, 0);
  // La phase d'avant a des clubs à nombres de matchs différents (FABRIQUÉ) → la ligne aussi, sans match tardif.
  const inegale = tableDe(rep, { tableName: 'Apertura', ord: -1, fetchedAt: '2026-12-14T23:00:00.000Z', retouche: unMatchDeMoins(0) });
  const k = lancer({ ...entree, tables: [inegale, clau], matchs: [] });
  ecrite(k, 'Clausura');
  assert.equal(lignesDe_(k, 'phase-precedente-incomplete').length, 1);
});

// =====================================================================================================================
// 7.5 L'étape (ce qui est pur)
// =====================================================================================================================

test('T17. Match en cours dans games[] (RÉEL, 7.json) : rien d’écrit, L pas lue (jumeau : sans match en cours, écrite)', () => {
  const r = lancer({ reponses: avecVues(reponse('7')), tables: magasinEpl() });
  assert.equal(r.issue, 'en-cours');
  assert.equal(r.lue, false);
  assert.ok(sansRien(r));
  assert.deepEqual(r.lignes, []);
  // En cours dans une vue seulement (FABRIQUÉ) : idem.
  const vues = vuesDe(epl());
  vues.domicile.games = [{ competitionId: 7, seasonNum: 132, stageNum: 1, startTime: '2026-12-09T22:00:00+00:00', statusGroup: 3 }];
  assert.equal(lancer({ reponses: { generale: epl(), ...vues }, tables: magasinEpl() }).issue, 'en-cours');
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T17b. En cours seulement dans un nextMatch (FABRIQUÉ) : rien d’écrit, L pas lue', () => {
  const rep = epl();
  rep.standings[0].rows[0].nextMatch.statusGroup = 3;
  const r = lancer({ reponses: { generale: rep, ...vuesDe(epl()) }, tables: magasinEpl() });
  assert.equal(r.issue, 'en-cours');
  assert.equal(r.lue, false);
  assert.ok(sansRien(r));
});

test('T17c. En cours seulement dans un detailedRecentForm (FABRIQUÉ) : rien d’écrit, L pas lue', () => {
  const rep = epl();
  rep.standings[0].rows[0].detailedRecentForm[0].statusGroup = 3;
  const r = lancer({ reponses: { generale: rep, ...vuesDe(epl()) }, tables: magasinEpl() });
  assert.equal(r.issue, 'en-cours');
  assert.equal(r.lue, false);
  assert.ok(sansRien(r));
});

test('T18b. finArretDuJour365 : minuit de Paris ou refus + 6 h, le plus tard ; arretParLaSante365 : type classement seulement', () => {
  assert.equal(M.finArretDuJour365('2026-12-12T22:40:00.000Z'), '2026-12-13T04:40:00.000Z'); // 23 h 40 → 5 h 40
  assert.equal(M.finArretDuJour365('2026-12-11T23:30:00.000Z'), '2026-12-12T23:00:00.000Z'); // 0 h 30 → minuit suivant
  assert.equal(M.finArretDuJour365('2027-07-13T21:40:00.000Z'), '2027-07-14T03:40:00.000Z'); // l'été : 23 h 40 → 5 h 40
  const sante = (type, nature = 'acces-refuse') => ({ derniereErreur: { le: '2026-12-12T22:40:00.000Z', type, nature, statut: 403, message: 'x' } });
  assert.equal(M.arretParLaSante365(sante('statistiques'), Date.parse('2026-12-13T01:00:00.000Z')), null);
  assert.deepEqual(M.arretParLaSante365(sante('classement'), Date.parse('2026-12-13T01:00:00.000Z')), { nature: 'acces-refuse', statut: 403, le: '2026-12-12T22:40:00.000Z', jusqua: '2026-12-13T04:40:00.000Z' });
  assert.equal(M.arretParLaSante365(sante('classement'), Date.parse('2026-12-13T04:45:00.000Z')), null);
  assert.equal(M.arretParLaSante365(sante('classement', 'serveur'), Date.parse('2026-12-13T01:00:00.000Z')), null);
  assert.equal(M.arretParLaSante365(sante('classement', 'limite'), Date.parse('2026-12-13T01:00:00.000Z')).nature, 'limite');
  assert.equal(M.arretParLaSante365({}, MS), null);
});

const SUIVIES_3 = [{ league: 'EPL', id365: 7, coupe: false }, { league: 'Championship', id365: 1, coupe: false }, { league: 'Serie B - Italy', id365: 18, coupe: false }];

test('T21. 1re passe du jour J : L1 (match daté J − 1 après sa lecture) demandée ; L2 (match daté J) et L3 (rien de neuf) non', () => {
  const le = '2026-12-09T03:00:00.000Z'; // mercredi 09/12, 4 h de Paris
  const lus = Object.fromEntries(SUIVIES_3.map((s) => [s.league, { le, issue: 'ecrite', phaseFinie: false }]));
  const matchs = [
    { league: 'EPL', date: '2026-12-09', kickoff: '2026-12-09T19:00:00.000Z', compte: true },
    { league: 'Championship', date: '2026-12-10', kickoff: '2026-12-09T23:15:00.000Z', compte: true },
    { league: 'Serie B - Italy', date: '2026-12-08', kickoff: '2026-12-08T19:00:00.000Z', compte: true }
  ];
  const a = M.aLire365({ ms: MS, suivies: SUIVIES_3, matchs, lus, essaisVides: {}, relusEnDirect: {} });
  assert.deepEqual(a.map((x) => [x.league, x.pourquoi, x.plusVieux]), [['EPL', 'nuit', '2026-12-09T19:00:00.000Z']]);
  assert.deepEqual(a[0], { league: 'EPL', id365: 7, coupe: false, pourquoi: 'nuit', plusVieux: '2026-12-09T19:00:00.000Z' });
  // Deux « vides » aujourd'hui, ou deux relectures « match en cours » : L1 attend.
  assert.deepEqual(M.aLire365({ ms: MS, suivies: SUIVIES_3, matchs, lus, essaisVides: { EPL: { jour: '2026-12-10', n: 2 } }, relusEnDirect: {} }), []);
  assert.deepEqual(M.aLire365({ ms: MS, suivies: SUIVIES_3, matchs, lus, essaisVides: {}, relusEnDirect: { EPL: { jour: '2026-12-10', n: 2 } } }), []);
  // … mais un compte d'hier ne retient rien.
  assert.equal(M.aLire365({ ms: MS, suivies: SUIVIES_3, matchs, lus, essaisVides: { EPL: { jour: '2026-12-09', n: 2 } }, relusEnDirect: {} }).length, 1);
  // Deux matchs neufs pour L1 : le plus vieux est retenu.
  const deux = [...matchs, { league: 'EPL', date: '2026-12-09', kickoff: '2026-12-09T12:30:00.000Z', compte: true }];
  assert.equal(M.aLire365({ ms: MS, suivies: SUIVIES_3, matchs: deux, lus, essaisVides: {}, relusEnDirect: {} })[0].plusVieux, '2026-12-09T12:30:00.000Z');
});

test('T53. mardiRef : le relevé du mardi à partir de 8 h de Paris, repris jusqu’au lundi', () => {
  const suivies = [{ league: 'EPL', id365: 7, coupe: false }];
  const a = (ms, le) => M.aLire365({ ms: Date.parse(ms), suivies, matchs: [], lus: { EPL: { le, issue: 'identique', phaseFinie: false } }, essaisVides: {}, relusEnDirect: {} }).map((x) => x.pourquoi);
  const le0912 = '2026-12-09T10:00:00.000Z';
  assert.deepEqual(a('2026-12-15T06:59:00.000Z', le0912), []); // mardi 7 h 59
  assert.deepEqual(a('2026-12-15T07:00:00.000Z', le0912), ['mardi']); // mardi 8 h 00
  assert.deepEqual(a('2026-12-15T07:05:00.000Z', '2026-12-15T00:00:00.000Z'), []); // lue le 15/12 à 1 h
  assert.deepEqual(a('2026-12-15T23:30:00.000Z', le0912), ['mardi']); // mercredi 16/12 0 h 30 : rattrapage
  assert.deepEqual(a('2026-12-21T10:00:00.000Z', le0912), ['mardi']); // lundi 21/12
  assert.deepEqual(a('2026-12-14T10:00:00.000Z', le0912), []); // lundi 14/12
  assert.equal(M.mardiRef365(Date.parse('2026-12-15T06:59:00.000Z')), '2026-12-08');
  assert.equal(M.mardiRef365(Date.parse('2026-12-15T07:00:00.000Z')), '2026-12-15');
  assert.equal(M.mardiRef365(Date.parse('2026-12-21T10:00:00.000Z')), '2026-12-15');
});

test('T63. sauteParLeMemo365 : selon l’état du match, sur tout le mémo', () => {
  const il = (h) => iso(MS - h * H);
  const dans = (min) => iso(MS + min * 60000);
  const s = (debut, statut) => M.sauteParLeMemo365([{ debut, statut }], MS);
  assert.deepEqual(s(il(1), 'direct'), { raison: 'en-cours' });
  assert.equal(s(il(4), 'fini'), null);
  assert.equal(s(il(2 + 40 / 60), 'fini'), null);
  assert.deepEqual(s(il(2 + 40 / 60), 'avenir'), { raison: 'pas-fini' }); // « Final Result Only »
  assert.equal(s(il(1), 'reporte'), null);
  assert.equal(s(il(1), 'annule'), null);
  assert.deepEqual(s(dans(10), 'avenir'), { raison: 'bientot' });
  assert.equal(s(dans(20), 'avenir'), null);
  assert.equal(s(il(4), 'avenir'), null);
  // Tout le mémo : un seul match en cours suffit.
  assert.deepEqual(M.sauteParLeMemo365([{ debut: il(4), statut: 'fini' }, { debut: il(1), statut: 'direct' }], MS), { raison: 'en-cours' });
  assert.equal(M.sauteParLeMemo365([], MS), null);
});

test('T68. Ligne pas-relu pour L à lire depuis 50 h ; aucune pour une compétition sans match neuf', () => {
  const aLire = [
    { league: 'EPL', id365: 7, coupe: false, pourquoi: 'nuit', plusVieux: iso(MS - 50 * H) },
    { league: 'Championship', id365: 1, coupe: false, pourquoi: 'mardi', plusVieux: null }
  ];
  const lignes = M.lignesPasRelu365({ aLire, faites: {}, ms: MS, cause: '365Scores ne répond plus depuis le 08/12' });
  assert.deepEqual(lignes.map((l) => [l.league, l.motif]), [['EPL', 'pas-relu']]);
  assert.match(lignes[0].detail, /365Scores ne répond plus/);
  // Jumeaux : 47 h → rien ; lue à cette passe → rien.
  assert.deepEqual(M.lignesPasRelu365({ aLire: [{ ...aLire[0], plusVieux: iso(MS - 47 * H) }], faites: {}, ms: MS, cause: 'plafond' }), []);
  assert.deepEqual(M.lignesPasRelu365({ aLire, faites: { EPL: { issue: 'ecrite', lue: true } }, ms: MS, cause: 'plafond' }), []);
  // Une entrée « mardi » ne fait jamais de pas-relu, même datée (FABRIQUÉ).
  assert.deepEqual(M.lignesPasRelu365({ aLire: [{ ...aLire[1], plusVieux: iso(MS - 50 * H) }], faites: {}, ms: MS, cause: 'plafond' }), []);
  // Dans l'alerte : la ligne pas-relu garde son depuis tant qu'elle revient ; elle part quand elle n'est plus recalculée.
  const depuis = iso(MS - 30 * H);
  const avant = { depuis, lignes: [{ league: 'EPL', motif: 'pas-relu', texte: 'x', depuis }], updatedAt: depuis };
  assert.equal(M.alerteClassements365({ avant, faites: {}, pasRelus: lignes, ms: MS }).value.lignes[0].depuis, depuis);
  assert.equal(M.alerteClassements365({ avant, faites: {}, pasRelus: [], ms: MS }).value, null);
});

test('T74. lusReconstruits365 : la marque la plus récente (fetched_at ou verifie_le), sinon le plus grand fetched_at de (L, S)', () => {
  const t26 = table({ season: 2026, tableName: 'A', rows: [] });
  const t25 = table({ season: 2025, tableName: 'A', fetchedAt: '2026-12-05T00:00:00.000Z', rows: [] });
  assert.deepEqual(M.lusReconstruits365({ tables: [t26, t25], marques: [] }), { le: LE_30_11, issue: 'reconstruit', phaseFinie: false });
  const m = { ...marque(t26, { league: 'EPL', comp: 7, season365: 132, stage: 1, nom: 'Premier League', phase: 1 }), verifie_le: '2026-12-08T01:00:00.000Z' };
  assert.deepEqual(M.lusReconstruits365({ tables: [t26], marques: [m] }), { le: '2026-12-08T01:00:00.000Z', issue: 'reconstruit', phaseFinie: false });
  const aper = table({ tableName: 'Apertura', fetchedAt: '2026-12-10T01:00:00.000Z', rows: [] });
  const clau = table({ tableName: 'Clausura', fetchedAt: '2026-12-11T01:00:00.000Z', rows: [] });
  const ma = marque(aper, { ...MARQUE_APERTURA });
  const mc = marque(clau, { league: LIGA_MX, comp: 141, season365: 152, stage: 3, nom: 'Liga MX - Clausura', phase: 1 });
  assert.deepEqual(M.lusReconstruits365({ tables: [aper, clau], marques: [ma, mc] }), { le: '2026-12-11T01:00:00.000Z', issue: 'reconstruit', phaseFinie: false });
  // Jumeau : la plus récente en phase 0 → phase finie.
  const ma2 = marque(table({ tableName: 'Apertura', fetchedAt: '2026-12-12T01:00:00.000Z', rows: [] }), { ...MARQUE_APERTURA });
  assert.deepEqual(M.lusReconstruits365({ tables: [aper, clau], marques: [ma2, mc] }), { le: '2026-12-12T01:00:00.000Z', issue: 'reconstruit', phaseFinie: true });
});

test('T75. Match daté J − 1 sans coup d’envoi : L lue à J − 1 12 h UTC → à lire ; lue à J 0 h 30 UTC → non', () => {
  const suivies = [{ league: 'EPL', id365: 7, coupe: false }];
  const matchs = [{ league: 'EPL', date: '2026-12-09', kickoff: null, compte: true }];
  const ms = Date.parse('2026-12-10T02:00:00.000Z'); // J = 10/12
  const a = (le) => M.aLire365({ ms, suivies, matchs, lus: { EPL: { le, issue: 'ecrite', phaseFinie: false } }, essaisVides: {}, relusEnDirect: {} });
  assert.deepEqual(a('2026-12-09T12:00:00.000Z').map((x) => [x.pourquoi, x.plusVieux]), [['nuit', '2026-12-09T23:59:59.000Z']]);
  assert.deepEqual(a('2026-12-10T00:30:00.000Z'), []);
});

test('T76. heureDeParis365 : l’heure et le jour de Paris, hiver comme été', () => {
  assert.deepEqual(M.heureDeParis365(Date.parse('2026-12-08T22:59:00.000Z')), { jour: '2026-12-08', heure: 23, minute: 59, jourSemaine: 2 });
  assert.deepEqual(M.heureDeParis365(Date.parse('2026-12-08T23:01:00.000Z')), { jour: '2026-12-09', heure: 0, minute: 1, jourSemaine: 3 });
  assert.deepEqual(M.heureDeParis365(Date.parse('2027-07-13T21:59:00.000Z')), { jour: '2027-07-13', heure: 23, minute: 59, jourSemaine: 2 });
  assert.deepEqual(M.heureDeParis365(Date.parse('2027-07-13T22:01:00.000Z')), { jour: '2027-07-14', heure: 0, minute: 1, jourSemaine: 3 });
});

test('T78. 21 à lire, dont Libertadores et Sudamericana : les 19 championnats d’abord (plus vieux match, puis nom), les coupes après', () => {
  const championnats = ['EPL', 'Championship', 'Serie B - Italy', 'Super League - China', "Ligat ha'Al - Israel", 'Serie A - Ecuador', 'Primera División - Chile', 'Super League - Greece', 'Liga 1 - Peru', 'Turkey Super League', 'Primera División - Venezuela', 'Primera A - Colombia', 'Primera División - Argentina', 'MLS', 'Besta deildin - Iceland', 'Brazil Série A', 'Primeira Liga - Portugal', 'Canadian Premier League', 'Liga MX'];
  const coupes = ['Copa Sudamericana', 'Copa Libertadores'];
  const suivies = [...coupes.map((league, i) => ({ league, id365: 900 + i, coupe: true })), ...championnats.map((league, i) => ({ league, id365: 100 + i, coupe: false }))];
  // Les coupes ont les plus vieux matchs ; les championnats, des heures du 09/12 (deux ex aequo : départagés par le nom).
  const heure = (i) => iso(Date.parse('2026-12-09T12:00:00.000Z') + (i % 10) * H);
  const matchs = [
    { league: 'Copa Libertadores', date: '2026-12-08', kickoff: '2026-12-08T10:00:00.000Z', compte: true },
    { league: 'Copa Sudamericana', date: '2026-12-08', kickoff: '2026-12-08T09:00:00.000Z', compte: true },
    ...championnats.map((league, i) => ({ league, date: '2026-12-09', kickoff: heure(i), compte: true }))
  ];
  const lus = Object.fromEntries(suivies.map((s) => [s.league, { le: '2026-12-08T08:00:00.000Z', issue: 'ecrite', phaseFinie: false }]));
  const a = M.aLire365({ ms: MS, suivies, matchs, lus, essaisVides: {}, relusEnDirect: {} });
  assert.equal(a.length, 21);
  const attendu = [...championnats].sort((x, y) => {
    const hx = heure(championnats.indexOf(x));
    const hy = heure(championnats.indexOf(y));
    return hx < hy ? -1 : hx > hy ? 1 : x < y ? -1 : x > y ? 1 : 0;
  });
  assert.deepEqual(a.map((x) => x.league), [...attendu, 'Copa Sudamericana', 'Copa Libertadores']);
  assert.ok(a.every((x) => x.pourquoi === 'nuit'));
  // Les compétitions suivies : un classement qui a un sens, un identifiant 365Scores, au moins une table, une seule fois.
  const s = M.suivies365([
    { league: 'EPL', saisons: [2026] },
    { league: 'Copa Libertadores', saisons: [2026] },
    { league: 'FA Cup - England', saisons: [2026] }, // coupe à élimination directe : pas de classement
    { league: 'Ligue imaginaire', saisons: [2026] }, // FABRIQUÉ : pas d'identifiant 365Scores
    { league: 'Championship', saisons: [] }, // aucune table au magasin
    { league: 'EPL', saisons: [2026] } // doublon
  ]);
  assert.deepEqual(s, [{ league: 'EPL', id365: 7, coupe: false }, { league: 'Copa Libertadores', id365: 102, coupe: true }]);
  // Avec l'instant : seules la saison en cours et la précédente comptent.
  assert.deepEqual(M.suivies365([{ league: 'EPL', saisons: [2023] }], MS), []);
  assert.equal(M.suivies365([{ league: 'EPL', saisons: [2025] }], MS).length, 1);
});

test('T47. Une ligne d’alerte, puis la compétition écrite : la ligne disparaît (jumeau : refusée encore, la ligne reste)', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  const avant = { depuis, lignes: [{ league: 'EPL', motif: 'sans-depart', texte: 'sans-depart', depuis }], updatedAt: depuis };
  for (const issue of ['ecrite', 'identique', 'verifiee']) {
    const { value } = M.alerteClassements365({ avant, faites: { EPL: { issue, lue: true, lignes: [] } }, pasRelus: [], ms: MS });
    assert.equal(value, null, issue);
  }
  const { value } = M.alerteClassements365({ avant, faites: { EPL: { issue: 'refusee', motif: 'sans-depart', detail: 'x', lue: true, lignes: [{ league: 'EPL', motif: 'sans-depart', detail: 'x' }] } }, pasRelus: [], ms: MS });
  assert.deepEqual(value.lignes.map((l) => [l.league, l.motif, l.depuis]), [['EPL', 'sans-depart', depuis]]);
  // Refusée pour un AUTRE motif : l'ancienne ligne part, la nouvelle arrive.
  const autre = M.alerteClassements365({ avant, faites: { EPL: { issue: 'refusee', motif: 'moins-de-joues', detail: 'y', lue: true, lignes: [{ league: 'EPL', motif: 'moins-de-joues', detail: 'y' }] } }, pasRelus: [], ms: MS });
  assert.deepEqual(autre.value.lignes.map((l) => [l.league, l.motif]), [['EPL', 'moins-de-joues']]);
  // Une compétition pas lue (match en cours) garde sa ligne.
  const pasLue = M.alerteClassements365({ avant, faites: { EPL: { issue: 'en-cours', lue: false, lignes: [] } }, pasRelus: [], ms: MS });
  assert.ok(pasLue.value, 'la ligne d’une compétition pas lue reste');
  assert.deepEqual(pasLue.value.lignes.map((l) => [l.league, l.motif, l.depuis]), [['EPL', 'sans-depart', depuis]]);
});

test('T79. Ligne sans-depart de la veille à 23 h 50, passe à 0 h 10 → ok ; ligne neuve du jour → warn', () => {
  const ven = 'Primera División - Venezuela';
  const ms = Date.parse('2026-12-09T23:10:00.000Z'); // jeudi 10/12, 0 h 10 de Paris
  const depuis = '2026-12-09T22:50:00.000Z'; // mercredi 09/12, 23 h 50 de Paris
  const faites = { [ven]: { issue: 'refusee', motif: 'sans-depart', detail: 'x', lue: true, lignes: [{ league: ven, motif: 'sans-depart', detail: 'x' }] } };
  const vieille = M.alerteClassements365({ avant: { depuis, lignes: [{ league: ven, motif: 'sans-depart', texte: 'x', depuis }], updatedAt: depuis }, faites, pasRelus: [], ms });
  assert.deepEqual(vieille.lignesNeuves, []);
  assert.equal(vieille.value.lignes[0].depuis, depuis);
  assert.equal(M.statutClassements365({ lignesNeuves: vieille.lignesNeuves, arret: null }), 'ok');
  const neuve = M.alerteClassements365({ avant: null, faites, pasRelus: [], ms });
  assert.equal(neuve.lignesNeuves.length, 1);
  assert.equal(neuve.value.lignes[0].depuis, iso(ms));
  assert.equal(M.statutClassements365({ lignesNeuves: neuve.lignesNeuves, arret: null }), 'warn');
  // Un arrêt sérieux garde aussi « warn ».
  assert.equal(M.statutClassements365({ lignesNeuves: [], arret: { nature: 'acces-refuse' } }), 'warn');
  assert.equal(M.statutClassements365({ lignesNeuves: [], arret: { nature: 'budget' } }), 'ok');
});

// =====================================================================================================================
// Lot D-2a-b (14/12/2026) : les corrections de la relecture Fable du lot D-2a (constats A, D, E, F) — module pur
// =====================================================================================================================

test('T117. (A.a) (R) Identité non entière (seasonNum, stageNum, competitionId, numéro de groupe) : refus forme, rien dans le plan (jumeau : entiers, écrite)', () => {
  const casses = [
    ['seasonNum absent', (s) => { delete s.seasonNum; }],
    ['stageNum absent', (s) => { delete s.stageNum; }],
    ['stageNum null', (s) => { s.stageNum = null; }],
    ['seasonNum décimal', (s) => { s.seasonNum = 132.5; }],
    ['stageNum en texte', (s) => { s.stageNum = '1'; }]
  ];
  for (const [quoi, casser] of casses) {
    // FABRIQUÉ : la générale et ses deux vues cassées de la même façon (sinon les vues seules diraient « autre phase »).
    const rep = epl();
    casser(rep.standings[0]);
    const vues = vuesDe(epl());
    for (const v of Object.values(vues)) casser(v.standings[0]);
    const r = lancer({ reponses: { generale: rep, ...vues }, tables: magasinEpl() });
    assert.equal(r.detail, 'forme:identite', quoi);
    refus(r, 'forme', 'forme:identite');
  }
  // competitionId absent, compétition demandée inconnue (id365 absent aussi) : refus, pas d'égalité undefined = undefined.
  const sansId = epl();
  delete sansId.standings[0].competitionId;
  refus(lancer({ league: 'EPL', id365: undefined, reponses: { generale: sansId, ...vuesDe(epl()) }, tables: magasinEpl() }), 'forme', 'forme:identite');
  // Un numéro de groupe non entier (620, groupe et rangées à 1,5) : forme:groupes.
  const col = reponse('620');
  const s = col.standings[0];
  const g0 = s.groups[0].num;
  s.groups[0].num = g0 + 0.5; // FABRIQUÉ
  for (const r of s.rows) if (r.groupNum === g0) r.groupNum = g0 + 0.5;
  refus(lancer({ reponses: { generale: col }, tables: [] }), 'forme', 'forme:groupes');
  // Jumeau : entiers → écrite.
  ecrite(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
});

test('T118. (D) Alerte : « vide-hors-saison » et « en-retard » effacent les lignes de lecture (vide, introuvable, parametre, forme, echec), pas les autres (jumeau : « vide » encore → la ligne reste, son depuis aussi)', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  const ligneDe = (motif) => ({ league: 'EPL', motif, texte: motif, depuis });
  const avant = { depuis, lignes: ['echec', 'forme', 'introuvable', 'moins-de-joues', 'parametre', 'vide'].map(ligneDe), updatedAt: depuis };
  const motifs = (r) => (r.value?.lignes ?? []).map((l) => l.motif);
  const apres = (issue, a = avant) => M.alerteClassements365({ avant: a, faites: { EPL: { issue, motif: null, lue: true, lignes: [] } }, pasRelus: [], ms: MS });
  assert.deepEqual(motifs(apres('vide-hors-saison', { ...avant, lignes: [ligneDe('vide')] })), []);
  assert.deepEqual(motifs(apres('vide-hors-saison')), ['moins-de-joues']);
  assert.deepEqual(motifs(apres('en-retard')), ['moins-de-joues']);
  // Jumeaux : encore vide (la compétition joue) → la ligne vide reste avec son depuis ; une issue pas lue garde tout.
  const encore = M.alerteClassements365({ avant: { ...avant, lignes: [ligneDe('vide')] }, faites: { EPL: { issue: 'vide', lue: false, lignes: [{ league: 'EPL', motif: 'vide', detail: 'x' }] } }, pasRelus: [], ms: MS });
  assert.deepEqual(encore.value.lignes.map((l) => [l.motif, l.depuis]), [['vide', depuis]]);
  assert.deepEqual(motifs(M.alerteClassements365({ avant, faites: { EPL: { issue: 'en-cours', lue: false, lignes: [] } }, pasRelus: [], ms: MS })), ['echec', 'forme', 'introuvable', 'moins-de-joues', 'parametre', 'vide']);
});

test('T119. (F) lignesPasRelu365 : une cause par compétition (fonction de l’entrée à lire) ; une cause texte, comme avant (T68)', () => {
  const aLire = [
    { league: 'EPL', id365: 7, coupe: false, pourquoi: 'nuit', plusVieux: iso(MS - 50 * H) },
    { league: 'Championship', id365: 1, coupe: false, pourquoi: 'nuit', plusVieux: iso(MS - 60 * H) }
  ];
  const lignes = M.lignesPasRelu365({ aLire, faites: {}, ms: MS, cause: (a) => `cause de ${a.league}` });
  assert.deepEqual(lignes.map((l) => [l.league, /Cause : (.*)\.$/.exec(l.detail)?.[1]]), [['EPL', 'cause de EPL'], ['Championship', 'cause de Championship']]);
  assert.match(M.lignesPasRelu365({ aLire, faites: {}, ms: MS, cause: 'plafond' })[1].detail, /Cause : plafond\.$/);
});

test('T120. (A, E) aLire365 : 2 échecs du jour, ou 2 relectures « 365Scores en retard » du jour, retiennent L jusqu’à demain (jumeaux : 1 → à lire ; compte d’hier → à lire)', () => {
  const le = '2026-12-09T03:00:00.000Z';
  const lus = Object.fromEntries(SUIVIES_3.map((s) => [s.league, { le, issue: 'ecrite', phaseFinie: false }]));
  const matchs = [{ league: 'EPL', date: '2026-12-09', kickoff: '2026-12-09T19:00:00.000Z', compte: true }];
  const a = (o) => M.aLire365({ ms: MS, suivies: SUIVIES_3, matchs, lus, essaisVides: {}, relusEnDirect: {}, ...o }).map((x) => x.league);
  assert.deepEqual(a({}), ['EPL']);
  assert.deepEqual(a({ essaisEnEchec: { EPL: { jour: '2026-12-10', n: 2 } } }), []);
  assert.deepEqual(a({ relusEnRetard: { EPL: { jour: '2026-12-10', n: 2 } } }), []);
  assert.deepEqual(a({ essaisEnEchec: { EPL: { jour: '2026-12-10', n: 1 } } }), ['EPL']);
  assert.deepEqual(a({ relusEnRetard: { EPL: { jour: '2026-12-10', n: 1 } } }), ['EPL']);
  assert.deepEqual(a({ essaisEnEchec: { EPL: { jour: '2026-12-09', n: 2 } }, relusEnRetard: { EPL: { jour: '2026-12-09', n: 2 } } }), ['EPL']);
  assert.equal(M.PLAFONDS_CLASSEMENTS_365.echecs, 2);
  assert.equal(M.PLAFONDS_CLASSEMENTS_365.enRetard, 2);
});

test('T121. (E) retardDe365 : identique en phase en cours, un match qui compte commencé après le relevé gardé et fini (3 h) → le match ; sinon null', () => {
  const r = lancer({ reponses: { generale: epl() }, tables: magasinEpl({ change: false }) });
  assert.equal(r.issue, 'identique');
  assert.deepEqual(r.plan.verifiees.map((v) => v.avant.fetchedAt), [LE_30_11]);
  const m = (kickoff, compte = true) => ({ league: 'EPL', date: kickoff.slice(0, 10), kickoff, compte });
  assert.equal(M.retardDe365({ resultat: r, matchs: [m('2026-12-08T20:00:00.000Z')], ms: MS }), '2026-12-08T20:00:00.000Z');
  // Le plus ancien des matchs en retard.
  assert.equal(M.retardDe365({ resultat: r, matchs: [m('2026-12-08T20:00:00.000Z'), m('2026-12-05T15:00:00.000Z')], ms: MS }), '2026-12-05T15:00:00.000Z');
  assert.equal(M.retardDe365({ resultat: r, matchs: [m('2026-11-29T20:00:00.000Z')], ms: MS }), null, 'match d’avant le relevé');
  assert.equal(M.retardDe365({ resultat: r, matchs: [m('2026-12-08T20:00:00.000Z', false)], ms: MS }), null, 'match qui ne compte pas');
  assert.equal(M.retardDe365({ resultat: r, matchs: [m(iso(MS - 2 * H))], ms: MS }), null, 'commencé il y a 2 h : peut-être pas fini');
  assert.equal(M.retardDe365({ resultat: r, matchs: [m(iso(MS - 3 * H))], ms: MS }), iso(MS - 3 * H), 'commencé il y a 3 h : fini');
  // Une autre issue, ou une phase finie : jamais « en retard ».
  assert.equal(M.retardDe365({ resultat: { ...r, issue: 'ecrite' }, matchs: [m('2026-12-08T20:00:00.000Z')], ms: MS }), null);
  assert.equal(M.retardDe365({ resultat: { ...r, phaseFinie: true }, matchs: [m('2026-12-08T20:00:00.000Z')], ms: MS }), null);
  assert.equal(M.retardDe365({ resultat: { ...r, issue: 'verifiee', phaseFinie: true }, matchs: [m('2026-12-08T20:00:00.000Z')], ms: MS }), null);
});

// =====================================================================================================================
// Lot D-2c (14/12/2026, corrections de la relecture Fable du lot D-2b) : T153 à T155 (constats U, X, Y)
// =====================================================================================================================

test('T153. (Y b, X) Texte pas-relu sans nombre d’heures (le même d’une passe à l’autre : la signature de la recette ne bouge pas), sans double point, une seule forme d’heure (jumeaux : une cause sans point reçoit le sien ; un autre plus vieux match change le texte)', async () => {
  // La VRAIE signature du journal de la recette (lue, jamais modifiée : classerLesEvenements.js est figé).
  const { signatureDeLAlerte } = await import('../src/data/recette/classerLesEvenements.js');
  const aLire = [{ league: 'EPL', id365: 7, coupe: false, pourquoi: 'nuit', plusVieux: iso(MS - 50 * H) }];
  const cause = 'aucune requête de D avant le 11/12 à 0 h 00.'; // une cause qui finit déjà par un point (l'arrêt du jour)
  const p1 = M.lignesPasRelu365({ aLire, faites: {}, ms: MS, cause });
  const p2 = M.lignesPasRelu365({ aLire, faites: {}, ms: MS + 3 * H, cause });
  assert.equal(p1[0].detail, 'Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 22 h 30. Cause : aucune requête de D avant le 11/12 à 0 h 00.');
  assert.equal(p2[0].detail, p1[0].detail, 'le même texte 3 h plus tard');
  assert.doesNotMatch(p1[0].detail, /\.\./, 'pas de double point');
  assert.doesNotMatch(p1[0].detail, /depuis \d+ h/, 'pas de nombre d’heures qui change à chaque passe');
  // Dans l'alerte : deux passes de suite → la même signature pour la recette (plus d'« alerte changée » à chaque passe).
  const a1 = M.alerteClassements365({ avant: null, faites: {}, pasRelus: p1, ms: MS }).value;
  const a2 = M.alerteClassements365({ avant: a1, faites: {}, pasRelus: p2, ms: MS + 3 * H }).value;
  assert.equal(signatureDeLAlerte(a2), signatureDeLAlerte(a1));
  // Jumeaux : une cause sans point final reçoit le sien ; un autre plus vieux match → un autre texte, une autre signature.
  assert.equal(M.lignesPasRelu365({ aLire, faites: {}, ms: MS, cause: 'plafond' })[0].detail, 'Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 22 h 30. Cause : plafond.');
  const p3 = M.lignesPasRelu365({ aLire: [{ ...aLire[0], plusVieux: iso(MS - 60 * H) }], faites: {}, ms: MS + 3 * H, cause });
  assert.match(p3[0].detail, /plus vieux match non lu le 07\/12 à 12 h 30\. /);
  const a3 = M.alerteClassements365({ avant: a1, faites: {}, pasRelus: p3, ms: MS + 3 * H }).value;
  assert.notEqual(signatureDeLAlerte(a3), signatureDeLAlerte(a1));
});

test('T154. (U) Une ligne du même motif revient : elle garde son depuis et prend le texte neuf (vide, echec) ; jumeau : un motif neuf reçoit le depuis de la passe, une ligne d’avant sans ligne neuve garde son texte', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  const echec1 = 'Erreur pendant l’écriture : a. Rien d’écrit pour elle ; nouvel essai à la passe suivante (2 par jour).';
  const echec2 = 'Erreur pendant l’écriture : b. Rien d’écrit pour elle ; retenue jusqu’à demain (2 échecs aujourd’hui).';
  const avant = { depuis, lignes: [{ league: 'EPL', motif: 'echec', texte: echec1, depuis }, { league: 'EPL', motif: 'vide', texte: 'ancien texte', depuis }], updatedAt: depuis };
  const faites = { EPL: { issue: 'echec', lue: false, lignes: [{ league: 'EPL', motif: 'echec', detail: echec2 }, { league: 'EPL', motif: 'vide', detail: 'texte neuf' }] } };
  const r = M.alerteClassements365({ avant, faites, pasRelus: [], ms: MS });
  assert.deepEqual(r.value.lignes.map((l) => [l.motif, l.texte, l.depuis]), [['echec', echec2, depuis], ['vide', 'texte neuf', depuis]]);
  assert.deepEqual(r.lignesNeuves, [], 'rien de neuf : les deux lignes viennent d’avant');
  // Jumeau : un motif neuf → le depuis de la passe ; les lignes d'avant sans ligne neuve du même motif gardent leur texte.
  const r2 = M.alerteClassements365({ avant, faites: { EPL: { issue: 'en-cours', lue: false, lignes: [{ league: 'EPL', motif: 'introuvable', detail: 'z' }] } }, pasRelus: [], ms: MS });
  assert.deepEqual(r2.value.lignes.map((l) => [l.motif, l.texte, l.depuis]), [['echec', echec1, depuis], ['introuvable', 'z', iso(MS)], ['vide', 'ancien texte', depuis]]);
});

test('T155. (Y a) Les lignes d’une compétition qui n’est plus suivie disparaissent (suivies donné) ; jumeaux : suivie → gardée avec son depuis ; suivies absent → tout gardé, comme avant', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  const avant = { depuis, lignes: [{ league: 'EPL', motif: 'moins-de-joues', texte: 'a', depuis }, { league: 'Serie A - Italy', motif: 'introuvable', texte: 'b', depuis }], updatedAt: depuis };
  const cles = (r) => (r.value?.lignes ?? []).map((l) => [l.league, l.motif, l.depuis]);
  const alerte = (o) => M.alerteClassements365({ avant, faites: {}, pasRelus: [], ms: MS, ...o });
  // Lot D-2d (constat W) : attendus changés — une ligne ne part que si sa compétition n'a plus de table au magasin
  // (`auMagasin` donné, sans Serie A) ; une liste des suivies VIDE ne retire plus rien (avant : plus d'alerte du tout).
  assert.deepEqual(cles(alerte({ suivies: ['EPL'], auMagasin: ['EPL'] })), [['EPL', 'moins-de-joues', depuis]]);
  const toutes = [['EPL', 'moins-de-joues', depuis], ['Serie A - Italy', 'introuvable', depuis]];
  assert.deepEqual(cles(alerte({ suivies: [], auMagasin: ['EPL'] })), toutes, 'liste des suivies vide : rien n’est retiré');
  assert.deepEqual(cles(alerte({ suivies: ['EPL', 'Serie A - Italy'] })), toutes);
  assert.deepEqual(cles(alerte({})), toutes);
});

// =====================================================================================================================
// Lot D-2d (14/12/2026, corrections de la relecture Fable du lot D-2c) : T172 (constat W)
// =====================================================================================================================

test('T172. (W) Une compétition plus suivie garde ses lignes tant qu’elle a une table au magasin ; sans table, elles partent et la compétition est rendue UNE fois ; liste des suivies vide → rien n’est retiré (pas-relu d’avant compris), suiviesManquantes vrai → warn (jumeaux : liste sûre → faux et ok ; alerte d’avant sans ligne → faux ; sans auMagasin → rien de retiré)', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  const avant = {
    depuis,
    lignes: [
      { league: 'EPL', motif: 'moins-de-joues', texte: 'a', depuis },
      { league: 'Serie A - Italy', motif: 'introuvable', texte: 'b', depuis },
      { league: 'Serie A - Italy', motif: 'vide', texte: 'c', depuis },
      { league: 'Eredivisie', motif: 'pas-relu', texte: 'd', depuis }
    ],
    updatedAt: depuis
  };
  const cles = (r) => (r.value?.lignes ?? []).map((l) => [l.league, l.motif, l.depuis]);
  const alerte = (o) => M.alerteClassements365({ avant, faites: {}, pasRelus: [], ms: MS, ...o });
  const statut = (r) => M.statutClassements365({ lignesNeuves: r.lignesNeuves, arret: null, suiviesManquantes: r.suiviesManquantes });
  // 1. Serie A n'est plus suivie mais a encore une table au magasin (une saison d'avant, que l'appli peut montrer) : gardée.
  const garde = alerte({ suivies: ['EPL', 'Eredivisie'], auMagasin: ['EPL', 'Eredivisie', 'Serie A - Italy'] });
  assert.deepEqual(cles(garde), [['EPL', 'moins-de-joues', depuis], ['Serie A - Italy', 'introuvable', depuis], ['Serie A - Italy', 'vide', depuis]]);
  assert.deepEqual([garde.retirees, garde.suiviesManquantes, statut(garde)], [[], false, 'ok']);
  // 2. Plus aucune table au magasin : ses deux lignes partent, la compétition rendue UNE fois (le résumé de l'étape la nomme).
  const part = alerte({ suivies: ['EPL', 'Eredivisie'], auMagasin: ['EPL', 'Eredivisie'] });
  assert.deepEqual(cles(part), [['EPL', 'moins-de-joues', depuis]]);
  assert.deepEqual([part.retirees, part.suiviesManquantes, statut(part)], [['Serie A - Italy'], false, 'ok']);
  // 3. Liste des suivies VIDE alors que l'alerte avait des lignes : rien n'est retiré, la pas-relu d'avant comprise ; warn.
  const vide = alerte({ suivies: [], auMagasin: [] });
  assert.deepEqual(cles(vide), [['EPL', 'moins-de-joues', depuis], ['Eredivisie', 'pas-relu', depuis], ['Serie A - Italy', 'introuvable', depuis], ['Serie A - Italy', 'vide', depuis]]);
  assert.deepEqual([vide.retirees, vide.suiviesManquantes, statut(vide)], [[], true, 'warn']);
  // … une pas-relu neuve de la même compétition remplace celle d'avant (texte neuf, depuis d'avant).
  const neuve = alerte({ suivies: [], auMagasin: [], pasRelus: [{ league: 'Eredivisie', detail: 'e' }] });
  assert.deepEqual(neuve.value.lignes.filter((l) => l.motif === 'pas-relu').map((l) => [l.league, l.texte, l.depuis]), [['Eredivisie', 'e', depuis]]);
  // 4. Jumeaux : suivies absent (appel d'avant D-2d) → rien de retiré, drapeau levé ; alerte d'avant sans ligne → drapeau
  // baissé ; sans auMagasin (rien ne prouve que la table n'est plus montrée) → rien de retiré.
  const absente = alerte({ auMagasin: ['EPL'] });
  assert.deepEqual([absente.retirees, absente.suiviesManquantes], [[], true]);
  const sansAvant = M.alerteClassements365({ avant: null, faites: {}, pasRelus: [], ms: MS, suivies: [] });
  assert.deepEqual([sansAvant.value, sansAvant.suiviesManquantes, statut(sansAvant)], [null, false, 'ok']);
  const sansMagasin = alerte({ suivies: ['EPL'] });
  // Lot D-2e (constat R) : attendu changé (3 → 4) : la « pas-relu » d'avant d'Eredivisie (plus suivie) suit maintenant la
  // règle W des autres motifs : sans auMagasin, rien n'est retiré, elle comprise (avant : partie sans un mot).
  assert.deepEqual([sansMagasin.retirees, cles(sansMagasin).length], [[], 4]);
});

// Lot D-3 (constat e-E) : le texte FIXE d'une ligne « pas-relu » gardée parce que sa compétition n'est plus suivie.
const PAS_RELU_PLUS_SUIVIE = 'Compétition plus suivie : sa table du magasin n\'est plus relue.';

test('T193. (R) Une ligne « pas-relu » d’avant d’une compétition qui n’est plus suivie : gardée (son depuis d’avant ; lot D-3, e-E : le texte fixe de T216) tant qu’une table reste au magasin ; sans table, partie et la compétition rendue UNE fois dans retirees (jumeaux : suivie, relue → partie sans être nommée ; suivie, pas relue → remplacée par la neuve, depuis d’avant ; sans auMagasin → gardée)', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  const avant = {
    depuis,
    lignes: [
      { league: 'Eredivisie', motif: 'pas-relu', texte: 'retenue (texte d’avant)', depuis },
      { league: 'Eredivisie', motif: 'vide', texte: 'v', depuis },
      { league: 'EPL', motif: 'pas-relu', texte: 'p', depuis }
    ],
    updatedAt: depuis
  };
  const cles = (r) => (r.value?.lignes ?? []).map((l) => [l.league, l.motif, l.texte, l.depuis]);
  const alerte = (o) => M.alerteClassements365({ avant, faites: {}, pasRelus: [], ms: MS, ...o });
  // 1. Eredivisie n'est plus suivie, une de ses tables reste au magasin : ses deux lignes gardées, la pas-relu comprise ;
  //    EPL est suivie et relue (aucune pas-relu neuve) : sa pas-relu part, sans être nommée.
  const garde = alerte({ suivies: ['EPL'], auMagasin: ['EPL', 'Eredivisie'] });
  // Lot D-3 (constat e-E) : attendus changés (ici et deux fois plus bas) : la « pas-relu » gardée au titre de « plus suivie »
  // prend le texte fixe (avant : son texte d'avant, une promesse de reprise qui ne viendra jamais) ; son depuis reste.
  assert.deepEqual(cles(garde), [['Eredivisie', 'pas-relu', PAS_RELU_PLUS_SUIVIE, depuis], ['Eredivisie', 'vide', 'v', depuis]]);
  assert.deepEqual([garde.retirees, garde.suiviesManquantes], [[], false]);
  // 2. Plus aucune table d'Eredivisie au magasin : ses deux lignes partent, la compétition rendue UNE fois (le résumé de
  //    l'étape la nomme).
  const part = alerte({ suivies: ['EPL'], auMagasin: ['EPL'] });
  assert.deepEqual(cles(part), []);
  assert.deepEqual(part.retirees, ['Eredivisie']);
  // … la pas-relu seule (sans autre ligne) : nommée aussi (avant le lot D-2e : partie sans un mot).
  const seule = M.alerteClassements365({ avant: { depuis, lignes: [avant.lignes[0]], updatedAt: depuis }, faites: {}, pasRelus: [], ms: MS, suivies: ['EPL'], auMagasin: ['EPL'] });
  assert.deepEqual([seule.value, seule.retirees], [null, ['Eredivisie']]);
  // Jumeaux : EPL suivie et pas relue (une pas-relu neuve) → remplacée, texte neuf, depuis d'avant ; sans auMagasin → la
  // pas-relu d'Eredivisie gardée (rien ne prouve que la table n'est plus montrée), rien de nommé.
  const neuve = alerte({ suivies: ['EPL'], auMagasin: ['EPL', 'Eredivisie'], pasRelus: [{ league: 'EPL', detail: 'neuve' }] });
  assert.deepEqual(cles(neuve), [['EPL', 'pas-relu', 'neuve', depuis], ['Eredivisie', 'pas-relu', PAS_RELU_PLUS_SUIVIE, depuis], ['Eredivisie', 'vide', 'v', depuis]]);
  const sansMagasin = alerte({ suivies: ['EPL'] });
  assert.deepEqual(cles(sansMagasin), [['Eredivisie', 'pas-relu', PAS_RELU_PLUS_SUIVIE, depuis], ['Eredivisie', 'vide', 'v', depuis]]);
  assert.deepEqual(sansMagasin.retirees, []);
});

test('T195. (U) Deux lignes du même motif pour une compétition à la même passe (deux tables de la phase d’avant incomplètes : deux clés, que l’étape note « dites ») : UNE ligne d’alerte qui porte les DEUX textes, dans l’ordre (jumeaux : une seule ligne → son texte seul ; deux textes égaux → dit une fois ; une ligne d’avant du même motif → remplacée, son depuis gardé)', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  const L = 'Liga MX';
  const motif = 'phase-precedente-incomplete';
  // FABRIQUÉ : les textes et les clés ont la forme de lignePhasePrecedente (classements365.js).
  const ta = '« Apertura » (phase d\'avant, stage 1) est incomplète : ses clubs n’ont pas tous le même nombre de matchs joués.';
  const tb = '« Apertura - Groupe B » (phase d\'avant, stage 1) est incomplète : ses clubs n’ont pas tous le même nombre de matchs joués.';
  const la = { league: L, motif, detail: ta, cle: `${motif}|${L}|8|2026|1|Apertura` };
  const lb = { league: L, motif, detail: tb, cle: `${motif}|${L}|8|2026|1|Apertura - Groupe B` };
  const alerte = (lignes, avant = null) => M.alerteClassements365({ avant, faites: { [L]: { issue: 'ecrite', lue: true, lignes } }, pasRelus: [], ms: MS, suivies: [L], auMagasin: [L] });
  const vues = (r) => (r.value?.lignes ?? []).map((l) => [l.league, l.motif, l.texte]);
  const deux = alerte([la, lb]);
  assert.deepEqual(vues(deux), [[L, motif, `${ta} ${tb}`]], 'une ligne, les deux textes');
  assert.equal(deux.lignesNeuves.length, 1);
  // Jumeaux : une seule ligne → son texte seul ; deux textes égaux → dit une fois.
  assert.deepEqual(vues(alerte([la])), [[L, motif, ta]]);
  assert.deepEqual(vues(alerte([la, { ...la, cle: `${la.cle}-bis` }])), [[L, motif, ta]]);
  // La ligne d'avant du même motif (texte d'avant) est remplacée : les deux textes neufs, le depuis d'avant.
  const avant = { depuis, lignes: [{ league: L, motif, texte: 'texte d’avant', depuis }], updatedAt: depuis };
  const r = alerte([la, lb], avant);
  assert.deepEqual(r.value.lignes.map((l) => [l.texte, l.depuis]), [[`${ta} ${tb}`, depuis]]);
});

// =====================================================================================================================
// Lot D-2f (15/12/2026) : constat V de la relecture Fable du lot D-2d (l'arrêt « inattendue » de l'étape)
// =====================================================================================================================

test('T201. (V) L’arrêt « inattendue » (deux compétitions en erreur, sans réussite entre elles, la dernière du client) est sérieux : « warn » même sans ligne neuve ; la cause « pas-relu » qu’il laisse est un texte fixe (jumeaux : l’arrêt « budget » reste « ok » ; un arrêt inconnu est nommé tel quel)', () => {
  const inattendue = { raison: 'inattendue', nature: 'inattendue', statut: null, detail: 'FABRIQUÉ' };
  assert.equal(M.statutClassements365({ lignesNeuves: [], arret: inattendue }), 'warn');
  // Lot D-2h (constat g-A) : attendus changés (le texte de la règle prudente : « sans réussite entre elles »).
  assert.equal(M.causeDeLArret365(inattendue), 'erreurs inattendues, sans réussite entre elles : arrêt de D pour la passe');
  assert.equal(M.CAUSES_D_ARRET_CLASSEMENTS_365.inattendue, 'erreurs inattendues, sans réussite entre elles : arrêt de D pour la passe');
  // Jumeaux : un arrêt qui n'est pas sérieux reste « ok » ; un arrêt inconnu est nommé tel quel.
  assert.equal(M.statutClassements365({ lignesNeuves: [], arret: { raison: 'budget', nature: 'budget' } }), 'ok');
  assert.equal(M.causeDeLArret365({ raison: 'pas-connu', nature: 'pas-connu' }), 'arrêt de D (« pas-connu »)');
});

// =====================================================================================================================
// Lot D-3 (15/12/2026) : les textes de D (e-E de la relecture D-2e, U du lot D-2e ; décisions du § 1 de la consigne D-3)
// =====================================================================================================================

test('T216. (e-E) Une ligne « pas-relu » GARDÉE parce que sa compétition n’est plus suivie (une table reste au magasin, ou sans auMagasin) prend le texte fixe « Compétition plus suivie : sa table du magasin n\'est plus relue. » et garde son depuis, le même d’une passe à l’autre ; seule la « pas-relu » change ; la règle de sortie ne change pas (jumeaux : liste des suivies VIDE → la « pas-relu » d’avant garde SON texte ; suivie et pas relue → la « pas-relu » neuve ; plus aucune table au magasin → partie, la compétition nommée)', () => {
  const depuis = '2026-12-08T10:00:00.000Z';
  // FABRIQUÉ : une « pas-relu » d'avant qui promet une reprise (« budget épuisé ») et une autre ligne de la même compétition.
  const vieille = { league: 'Eredivisie', motif: 'pas-relu', texte: 'Pas relue depuis plus de 48 h : plus vieux match non lu le 05/12 à 20 h 00. Cause : budget de requêtes de la passe épuisé : reprise à la passe suivante.', depuis };
  const autre = { league: 'Eredivisie', motif: 'vide', texte: 'Classement vide chez 365Scores (générale) alors que la compétition joue.', depuis };
  const avant = { depuis, lignes: [vieille, autre], updatedAt: depuis };
  const alerte = (o, a = avant) => M.alerteClassements365({ avant: a, faites: {}, pasRelus: [], ms: MS, ...o });
  const pasRelu = (r) => (r.value?.lignes ?? []).filter((l) => l.motif === 'pas-relu').map((l) => [l.league, l.texte, l.depuis]);
  // 1. Eredivisie n'est plus suivie, une de ses tables reste au magasin : la « pas-relu » gardée, le texte fixe, le depuis
  //    d'avant ; l'autre ligne garde son texte ; rien de retiré.
  const garde = alerte({ suivies: ['EPL'], auMagasin: ['EPL', 'Eredivisie'] });
  assert.deepEqual(pasRelu(garde), [['Eredivisie', PAS_RELU_PLUS_SUIVIE, depuis]], 'plus suivie, une table au magasin');
  assert.deepEqual(garde.value.lignes.find((l) => l.motif === 'vide'), autre, 'les autres motifs gardent leur texte');
  assert.deepEqual([garde.retirees, garde.suiviesManquantes, garde.lignesNeuves], [[], false, []]);
  // … la passe suivante (la ligne gardée relue comme ligne d'avant, trois heures plus tard) : le même texte, le même depuis.
  const encore = alerte({ suivies: ['EPL'], auMagasin: ['EPL', 'Eredivisie'], ms: MS + 3 * H }, garde.value);
  assert.deepEqual(pasRelu(encore), [['Eredivisie', PAS_RELU_PLUS_SUIVIE, depuis]], 'le même d’une passe à l’autre');
  // 2. Sans auMagasin (rien ne prouve que la table n'est plus montrée) : gardée aussi, au titre de « plus suivie » : le texte fixe.
  assert.deepEqual(pasRelu(alerte({ suivies: ['EPL'] })), [['Eredivisie', PAS_RELU_PLUS_SUIVIE, depuis]], 'sans auMagasin');
  // Jumeaux. Liste des suivies VIDE (W : gardée parce que rien ne peut être recalculé, pas parce que plus suivie) : son texte.
  assert.deepEqual(pasRelu(alerte({ suivies: [], auMagasin: [] })), [['Eredivisie', vieille.texte, depuis]], 'liste vide');
  // Suivie et pas relue à cette passe : la « pas-relu » neuve (texte neuf, depuis d'avant).
  assert.deepEqual(pasRelu(alerte({ suivies: ['Eredivisie'], auMagasin: ['Eredivisie'], pasRelus: [{ league: 'Eredivisie', detail: 'neuve' }] })), [['Eredivisie', 'neuve', depuis]], 'suivie');
  // Plus aucune table au magasin : partie, la compétition nommée une fois (la règle de sortie de R et W, inchangée).
  const part = alerte({ suivies: ['EPL'], auMagasin: ['EPL'] });
  assert.deepEqual([part.value, part.retirees], [null, ['Eredivisie']], 'plus de table');
});

test('T217. (U) Les textes réunis d’une ligne (même compétition, même motif, même passe) : au plus TROIS, puis « (et N de plus) » ; un texte n’est sauté que s’il est ÉGAL à un texte déjà réuni : un texte qui est un MORCEAU d’un autre n’est plus perdu (jumeaux : trois textes → les trois, sans « de plus » ; deux textes égaux → dit une fois ; un texte égal au-delà de trois → pas compté)', () => {
  const L = 'Liga MX';
  const motif = 'phase-precedente-incomplete';
  // FABRIQUÉ : des textes et des clés de la forme de lignePhasePrecedente (classements365.js), comme T195.
  const t = (i) => `« Groupe ${i} » (phase d'avant, stage 1) est incomplète : ses clubs n’ont pas tous le même nombre de matchs joués.`;
  const vues = (textes) => {
    const lignes = textes.map((detail, i) => ({ league: L, motif, detail, cle: `${motif}|${L}|8|2026|1|${i}` }));
    const r = M.alerteClassements365({ avant: null, faites: { [L]: { issue: 'ecrite', lue: true, lignes } }, pasRelus: [], ms: MS, suivies: [L], auMagasin: [L] });
    return (r.value?.lignes ?? []).map((l) => [l.league, l.motif, l.texte]);
  };
  // 1. Quatre textes : les trois premiers, puis « (et 1 de plus) » ; six : « (et 3 de plus) ».
  assert.deepEqual(vues([t(1), t(2), t(3), t(4)]), [[L, motif, `${t(1)} ${t(2)} ${t(3)} (et 1 de plus)`]], 'quatre textes');
  assert.deepEqual(vues([1, 2, 3, 4, 5, 6].map(t)), [[L, motif, `${t(1)} ${t(2)} ${t(3)} (et 3 de plus)`]], 'six textes');
  // 2. Un texte qui est un MORCEAU d'un texte déjà réuni (« Groupe B » dans « Apertura - Groupe B ») : gardé (avant : perdu
  //    par le `includes` sur le texte réuni).
  const long = '« Apertura - Groupe B » (phase d\'avant, stage 1) est incomplète.';
  const morceau = 'Groupe B » (phase d\'avant, stage 1) est incomplète.';
  assert.ok(long.includes(morceau), 'FABRIQUÉ : le second est bien un morceau du premier');
  assert.deepEqual(vues([long, morceau]), [[L, motif, `${long} ${morceau}`]], 'un morceau gardé');
  // Jumeaux : trois textes → les trois, sans « de plus » ; deux égaux → dit une fois ; égaux au-delà de trois → pas comptés.
  assert.deepEqual(vues([t(1), t(2), t(3)]), [[L, motif, `${t(1)} ${t(2)} ${t(3)}`]], 'trois textes');
  assert.deepEqual(vues([t(1), t(1)]), [[L, motif, t(1)]], 'deux égaux');
  assert.deepEqual(vues([t(1), t(2), t(3), t(4), t(2), t(4), t(1)]), [[L, motif, `${t(1)} ${t(2)} ${t(3)} (et 1 de plus)`]], 'égaux au-delà de trois');
});

// =====================================================================================================================
// Lot D-5 (16/12/2026) : la table ZONES_365 définitive (sonde du 15/12, d-zones.mjs, règle A) — T220 à T224
// =====================================================================================================================

test('T220. Les deux votes faux de sens du 15/12 ont leur bonne cible : « Libertadores Qual » → « Copa Libertadores qualification » (pas « Copa Sudamericana ») ; « AFC Champions League 2 » → « AFC Champions League Two » (pas l’ACL Elite) ; aussi dans le plan, sans note', () => {
  assert.deepEqual(M.zoneDe365('Libertadores Qual', 'Brazil Série A'), { mot: 'Copa Libertadores qualification', inconnu: false });
  assert.deepEqual(M.zoneDe365('AFC Champions League 2', 'Super League - China'), { mot: 'AFC Champions League Two', inconnu: false });
  assert.doesNotMatch(M.zoneDe365('AFC Champions League 2', 'Super League - China').mot, /Elite/);
  // Ni la valeur générale ni une valeur par compétition ne recopient le vote.
  for (const [mot, faux] of [['Libertadores Qual', 'Copa Sudamericana'], ['AFC Champions League 2', 'AFC Champions League Elite qualification']]) {
    assert.notEqual(M.ZONES_365.general[mot], faux, mot);
    for (const [L, d] of Object.entries(M.ZONES_365.parCompetition)) assert.ok(!Object.hasOwn(d, mot), `${L} : ${mot}`);
  }
  // Dans le plan (EPL, FABRIQUÉ : la zone 1 renommée « AFC Champions League 2 », la zone 2 « Libertadores Qual ») : les lignes
  // écrites portent les bonnes cibles, aucune note zone-inconnue.
  const rep = epl();
  rep.standings[0].destinations[0].name = 'AFC Champions League 2';
  rep.standings[0].destinations[1].name = 'Libertadores Qual';
  const r = lancer({ reponses: avecVues(rep), tables: magasinEpl() });
  ecrite(r, TABLE_EPL);
  const zones = new Set(lignesEcrites(r, TABLE_EPL).map((l) => l.description));
  assert.ok(zones.has('AFC Champions League Two') && zones.has('Copa Libertadores qualification'), [...zones].join(', '));
  assert.ok(!zones.has('Copa Sudamericana') && !zones.has('AFC Champions League Elite qualification'), [...zones].join(', '));
  assert.equal(notesDe(r, 'zone-inconnue').length, 0);
});

test('T221. Toutes les cibles de ZONES_365 (générales et par compétition) : une chaîne sans espace en tête ni en fin, et un mot que les lecteurs lisent déjà (MOTS_DEJA_LUS, une famille de la simulation)', () => {
  const cibles = [
    ...Object.entries(M.ZONES_365.general).map(([m, c]) => ['général', m, c]),
    ...Object.entries(M.ZONES_365.parCompetition).flatMap(([L, d]) => Object.entries(d).map(([m, c]) => [L, m, c]))
  ];
  assert.ok(cibles.length > 0);
  const vide = { general: {}, parCompetition: {} };
  for (const [ou, mot, cible] of cibles) {
    assert.equal(typeof cible, 'string', `${ou} : ${mot}`);
    assert.equal(cible, cible.trim(), `${ou} : ${mot} → « ${cible} » : une espace en tête ou en fin`);
    assert.equal(mot, mot.trim(), `${ou} : la clé « ${mot} » a une espace en tête ou en fin`);
    assert.equal(M.zoneDe365(cible, null, vide).inconnu, false, `${ou} : ${mot} → « ${cible} » : aucun lecteur ne le lit`);
    assert.notEqual(familleDe(cible), null, `${ou} : ${mot} → « ${cible} » : aucune famille`);
  }
});

test('T222. Zones perdues du 15/12 : la Chine retrouve « AFC Champions League Two » (RÉEL 150.json, au 2e rang, celui de 365Scores) ; un rang sans zone chez 365Scores (le 3e chinois, tout le Canada 5620.json) reste sans zone : ZONES_365 n’en crée pas', () => {
  // La zone de chaque rang, comme la ligne écrite (classements365.js l. 1146-1147) : destinationNum → nom → ZONES_365.
  const zonesDe = (nom) => {
    const s = reponse(nom).standings[0];
    const league = LIGUES[s.competitionId];
    const nomsDes = new Map(s.destinations.map((d) => [d.num, d.name]));
    return new Map(s.rows.map((r) => [r.position, M.zoneDe365(r.destinationNum ? nomsDes.get(r.destinationNum) ?? null : null, league).mot]));
  };
  const chine = zonesDe('150');
  assert.equal(chine.get(1), 'AFC Champions League Elite');
  assert.equal(chine.get(2), 'AFC Champions League Two');
  assert.equal(chine.get(3), null, 'FotMob : « AFC Champions League Two » ; 365Scores : aucune zone à ce rang');
  assert.deepEqual([...chine.values()].filter((z) => z !== null), ['AFC Champions League Elite', 'AFC Champions League Two', 'Relegation', 'Relegation']);
  const canada = zonesDe('5620');
  assert.equal(canada.size, 8);
  assert.deepEqual([...canada.values()].filter((z) => z !== null), [], 'Canada : 365Scores ne donne aucune zone');
});

test('T223. « Playoffs » par compétition : « Championship playoff » pour MLS et Liga 1 - Peru ; aucune valeur générale (coupes d’Europe et toute autre compétition : écrit tel quel, note) ; la valeur de la compétition passe avant la générale quand le mot est dans les deux ; dans le plan (RÉEL 104.json, MLS)', () => {
  assert.deepEqual(M.zoneDe365('Playoffs', 'MLS'), { mot: 'Championship playoff', inconnu: false });
  assert.deepEqual(M.zoneDe365('Playoffs', 'Liga 1 - Peru'), { mot: 'Championship playoff', inconnu: false });
  assert.ok(!Object.hasOwn(M.ZONES_365.general, 'Playoffs'));
  for (const L of ['UEFA Champions League', 'UEFA Europa League', 'UEFA Europa Conference League', 'EPL', null]) {
    assert.deepEqual(M.zoneDe365('Playoffs', L), { mot: 'Playoffs', inconnu: true }, String(L));
  }
  // Le mot dans les deux (FABRIQUÉ : la table définitive + une valeur générale « Playoffs ») : la valeur de la compétition
  // l'emporte pour MLS et le Pérou, la générale vaut ailleurs.
  const deux = { general: { ...M.ZONES_365.general, Playoffs: 'Qualification next stage' }, parCompetition: M.ZONES_365.parCompetition };
  assert.equal(M.zoneDe365('Playoffs', 'MLS', deux).mot, 'Championship playoff');
  assert.equal(M.zoneDe365('Playoffs', 'Liga 1 - Peru', deux).mot, 'Championship playoff');
  assert.equal(M.zoneDe365('Playoffs', 'UEFA Champions League', deux).mot, 'Qualification next stage');
  // Dans le plan (RÉEL 104.json, MLS, phase finie ; « Eastern » a un match de moins, FABRIQUÉ, donc réécrite avec les lignes
  // de 365Scores ; « Western », sans changement, garde son texte à l'octet, l. 1467) : « Playoffs » et « Final Series
  // Play-offs » d'« Eastern » écrits « Championship playoff », aucune note zone-inconnue.
  const mls = reponse('104');
  const r = lancer({ reponses: avecVues(reponse('104')), tables: [tableDe(mls, { tableName: 'Eastern', groupe: 1, ord: 0, retouche: unMatchDeMoins(3) }), tableDe(mls, { tableName: 'Western', groupe: 2, ord: 1 })] });
  ecrite(r, 'Eastern');
  const zones = lignesEcrites(r, 'Eastern').map((l) => l.description);
  assert.deepEqual([...new Set(zones.filter((z) => z !== null))], ['Championship playoff'], zones.join(', '));
  assert.equal(zones.filter((z) => z !== null).length, 9, 'les 9 rangs de « Playoffs » et « Final Series Play-offs » de l’Est');
  assert.equal(notesDe(r, 'zone-inconnue').length, 0);
});

test('T224. Les deux « à décider » du 15/12 : « Champion » (Russie) SANS cible, écrit tel quel avec une note ; « Quarter Finals » (Leagues Cup) → « Qualification next stage » (famille « Phase finale », sans couleur : FotMob n’y avait rien)', () => {
  assert.ok(!Object.hasOwn(M.ZONES_365.general, 'Champion'));
  for (const [L, d] of Object.entries(M.ZONES_365.parCompetition)) assert.ok(!Object.hasOwn(d, 'Champion'), L);
  assert.deepEqual(M.zoneDe365('Champion', 'Premier League - Russia'), { mot: 'Champion', inconnu: true });
  assert.deepEqual(motifsDe('Champion'), motifsDe(null), 'aucun des quatre lecteurs ne lit « Champion »');
  assert.deepEqual(M.zoneDe365('Quarter Finals', 'Leagues Cup'), { mot: 'Qualification next stage', inconnu: false });
  assert.deepEqual(motifsDe('Qualification next stage'), { couleur: '', tuile: false, banc: [false, false], familles: ['playoff'] });
  // Dans le plan (EPL, FABRIQUÉ : la zone 1 renommée « Champion ») : écrit tel quel, une note zone-inconnue, aucune ligne d'alerte.
  const rep = epl();
  rep.standings[0].destinations[0].name = 'Champion';
  const r = lancer({ reponses: avecVues(rep), tables: magasinEpl() });
  ecrite(r, TABLE_EPL);
  assert.equal(lignesEcrites(r, TABLE_EPL).find((l) => l.rank === 1).description, 'Champion');
  assert.deepEqual(notesDe(r, 'zone-inconnue').map((n) => n.cle), ['zone-inconnue|EPL|Champion']);
  assert.deepEqual(r.lignes, []);
});

// =====================================================================================================================
// [Lot D-6a (21/12/2026) : ajout, début] La règle (f) : la générale de 365Scores arbitrée par nos résultats (consigne
// D-6a § 3, le plan : T230 à T250). Les générales sont RÉELLES (fixtures) ; leurs vues sont FABRIQUÉES (vuesDe) puis
// faussées à la main ; nos résultats (forme de standingsFromStore, matchStatsRead.js:879) sont FABRIQUÉS.
// =====================================================================================================================

const SIX = ['played', 'won', 'drawn', 'lost', 'goalsFor', 'goalsAgainst'];
/** Les six nombres d'une rangée de vue de 365Scores, aux clés de nos résultats. */
const sixDeVue = (r) => ({ played: r.gamePlayed, won: r.gamesWon, drawn: r.gamesEven, lost: r.gamesLost, goalsFor: r.for, goalsAgainst: r.against });
const id365De = (teamId) => Number(String(teamId).replace('fotmob-', '')) - 900000;

/**
 * FABRIQUÉ : nos résultats d'une générale (forme de standingsFromStore) : pour chaque club, home = sa vue domicile, away =
 * sa vue extérieur (par défaut celles de vuesDe, justes), le total = home + away ; noms du magasin (« Nom FotMob id »).
 */
function bilansFabriques(rep, { vues = vuesDe(rep), season = 2026, retouche } = {}) {
  const parId = (v) => new Map(v.standings[0].rows.map((r) => [r.competitor.id, r]));
  const dom = parId(vues.domicile);
  const ext = parId(vues.exterieur);
  const rows = rep.standings[0].rows.map((r, i) => {
    const home = sixDeVue(dom.get(r.competitor.id));
    const away = sixDeVue(ext.get(r.competitor.id));
    const t = Object.fromEntries(SIX.map((k) => [k, home[k] + away[k]]));
    return { rank: i + 1, teamId: tid(r.competitor.id), teamName: `Nom FotMob ${r.competitor.id}`, teamLogo: null, ...t, goalDiff: t.goalsFor - t.goalsAgainst, points: 3 * t.won + t.drawn, description: null, home, away };
  });
  if (retouche) retouche(rows);
  return { leagueName: LIGUES[rep.standings[0].competitionId], season, source: 'fotmob', rows };
}
/** FABRIQUÉ : change les totaux de nos résultats pour un club (`ecarts` : { champ: ±n }). */
const nousPour = (id, ecarts) => (rows) => {
  const r = rows.find((x) => x.teamId === tid(id));
  for (const [k, d] of Object.entries(ecarts)) r[k] += d;
};
const enchainer = (...fs) => (rows) => fs.forEach((f) => f(rows));
/** FABRIQUÉ : les vues de vuesDe, faussées pour les clubs donnés : un but pour de trop à domicile, un but contre de trop à l'extérieur. */
function vuesFausses(rep, ids = idsDe(rep)) {
  const v = vuesDe(rep);
  for (const id of ids) {
    const d = rangDe(v.domicile, id);
    d.for += 1;
    d.ratio += 1;
    const e = rangDe(v.exterieur, id);
    e.against += 1;
    e.ratio -= 1;
  }
  return v;
}
/** Le plan sous l'interrupteur (arbitrage vrai, sauf mention) ; nos résultats et la mémoire ne bougent pas non plus. */
function lancerF(entree) {
  const garde = () => copie({ magasin: entree.magasin, ecartAvant: entree.ecartAvant });
  const avant = garde();
  const r = lancer({ arbitrage: true, ...entree });
  assert.deepEqual(garde(), avant, 'le plan a changé nos résultats ou la mémoire');
  return r;
}
// Le premier écart des vues faussées de toute l'EPL (vuesFausses(epl())) : le début d'aujourd'hui, à l'octet.
const DEBUT_EPL = 'club 365Scores 104 : for domicile 11 + extérieur 10 ≠ générale 20';
// T230 : les sommes fausses des trois premiers clubs, écrites à la main (7.json : 104 = 9-3-1, 20-10 ; 110 = 8-2-3, 26-16 ;
// 108 = 7-4-3, 21-15 ; domicile = moitié au-dessus, extérieur = le reste, puis +1 but pour à domicile, +1 contre dehors).
const LIGNE_T230 = 'Tableaux domicile et extérieur de 365Scores incohérents pour 20 clubs (Nom FotMob 104 : buts pour 11 + 10 ≠ 20, buts contre 5 + 6 ≠ 10 ; '
  + 'Nom FotMob 110 : buts pour 14 + 13 ≠ 26, buts contre 8 + 9 ≠ 16 ; Nom FotMob 108 : buts pour 12 + 10 ≠ 21, buts contre 8 + 8 ≠ 15 ; et 17 de plus). '
  + 'Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats (mêmes six nombres pour les 20 clubs). '
  + 'Vues cohérentes mais différentes de nos résultats : aucun club.';
/** L'entrée de T230 (FABRIQUÉE) : toute l'EPL aux sommes fausses, nos résultats justes ; `retouche` change les nôtres. */
const entreeT230 = ({ retouche, ...o } = {}) => {
  const gen = epl();
  return { reponses: { generale: gen, ...vuesFausses(gen) }, tables: magasinEpl(), magasin: bilansFabriques(gen, { retouche }), ...o };
};

test('T230. (f) sur 20 clubs (v2 T1) : vues aux sommes fausses, nos résultats égaux à la générale → écrite ; pour CHAQUE club, les autres clés comme l’écriture d’aujourd’hui (rang, points, zone, pénalité de 365Scores), home et away = nos rangées (clés dans l’ordre de CHAMPS_VUE), home + away = la générale ; une ligne « vues-du-magasin » à la clé « aucun », une note (jumeau : T231)', () => {
  const e = entreeT230();
  const r = lancerF(e);
  ecrite(r, TABLE_EPL);
  assert.equal(r.arbitrage.cas, 1);
  assert.deepEqual(r.arbitrage.m2, []);
  const lignes = lignesEcrites(r, TABLE_EPL);
  const aujourdhui = lignesEcrites(lancer({ reponses: avecVues(epl()), tables: magasinEpl() }), TABLE_EPL);
  assert.equal(lignes.length, 20);
  lignes.forEach((l, i) => {
    const n = e.magasin.rows.find((x) => x.teamId === l.teamId);
    assert.deepEqual(Object.keys(l), CLES_MAPTABLE);
    assert.deepEqual({ ...l, home: null, away: null }, { ...aujourdhui[i], home: null, away: null }, `${l.teamId} : les autres clés`);
    assert.deepEqual(Object.keys(l.home), SIX);
    assert.deepEqual(Object.keys(l.away), SIX);
    assert.deepEqual(l.home, n.home, `${l.teamId} : home`);
    assert.deepEqual(l.away, n.away, `${l.teamId} : away`);
    for (const k of SIX) assert.equal(l.home[k] + l.away[k], l[k], `${l.teamId} : ${k}`);
    // Les vues de 365Scores (faussées) ne sont PAS écrites.
    assert.notDeepEqual(l.home, sixDeVue(rangDe(e.reponses.domicile, id365De(l.teamId))));
    assert.notDeepEqual(l.away, sixDeVue(rangDe(e.reponses.exterieur, id365De(l.teamId))));
  });
  assert.deepEqual(r.lignes, [{ league: 'EPL', motif: 'vues-du-magasin', detail: LIGNE_T230, cle: 'vues-du-magasin|EPL|2026|aucun' }]);
  assert.deepEqual(notesDe(r, 'vues-du-magasin'), [{ code: 'vues-du-magasin', detail: 'Générale de 365Scores écrite avec les tableaux de nos résultats (20 clubs) ; vues différentes des nôtres : aucun club.' }]);
  // La ligne est dite une fois par clé : déjà dite (notesDites), elle n'est pas redite ; la note, si.
  const redite = lancerF({ ...entreeT230(), notesDites: ['vues-du-magasin|EPL|2026|aucun'] });
  ecrite(redite, TABLE_EPL);
  assert.deepEqual(redite.lignes, []);
  assert.equal(notesDe(redite, 'vues-du-magasin').length, 1);
});

test('T231. Un nombre faussé de ±1 chez nous, clubs 1, 10 et 20 (v2 T2) : 36 cas, jamais écrite ; joués → retard-365 (+1) ou retard-magasin (−1) avec l’écart et l’empreinte, sinon un refus qui nomme le club, le nombre et ses deux valeurs ; l’essai rassemble les 36 cas et échoue UNE fois, avec la liste des cas faux (jumeau : T230)', () => {
  const gen = epl();
  const MOTS = { played: 'joués', won: 'victoires', drawn: 'nuls', lost: 'défaites', goalsFor: 'buts pour', goalsAgainst: 'buts contre' };
  const faux = [];
  let n = 0;
  for (const id of [104, 114, 10]) {
    const g = sixDeVue(rangDe(gen, id));
    for (const k of SIX) {
      for (const d of [1, -1]) {
        n += 1;
        const r = lancerF(entreeT230({ retouche: nousPour(id, { [k]: d }) }));
        const nom = `Nom FotMob ${id}`;
        let bon;
        if (k === 'played') {
          bon = r.issue === (d > 0 ? 'retard-365' : 'retard-magasin') && r.lue === false && sansRien(r) && r.lignes.length === 0
            && r.arbitrage?.ecart === `${nom} : joués ${g.played} chez 365Scores, ${g.played + d} chez nous`
            && r.arbitrage?.empreinte === `${tid(id)}:${d > 0 ? '-1' : '+1'}`;
        } else {
          bon = r.issue === 'refusee' && r.motif === 'vues-incoherentes' && sansRien(r)
            && r.detail === `${DEBUT_EPL} ; nos résultats diffèrent pour 1 club (365Scores / nous) : ${nom} (${MOTS[k]} ${g[k]} / ${g[k] + d})`;
        }
        if (!bon) faux.push(`${id} ${k} ${d > 0 ? '+1' : '−1'} → ${r.issue}${r.detail ? ` (${r.detail})` : ''}`);
      }
    }
  }
  assert.equal(n, 36);
  assert.equal(faux.length, 0, `${faux.length} cas faux sur 36 : ${faux.join(' ; ')}`);
});

test('T232. Trois cas croisés (M2-11 a) : victoires +1 et défaites −1 ; nuls +1 et défaites −1 ; buts pour +1 et buts contre +1 → cas 5, les deux nombres nommés (jumeau : égaux → écrite)', () => {
  // Les vues du seul 20e club (10) sont faussées : celles de 104 disent la générale, jamais nos résultats (pas de cas 2).
  const gen = epl();
  const e = (retouche) => ({ reponses: { generale: gen, ...vuesFausses(gen, [10]) }, tables: magasinEpl(), magasin: bilansFabriques(gen, { retouche }) });
  const cas = [
    [{ won: 1, lost: -1 }, 'victoires 9 / 10, défaites 1 / 0'],
    [{ drawn: 1, lost: -1 }, 'nuls 3 / 4, défaites 1 / 0'],
    [{ goalsFor: 1, goalsAgainst: 1 }, 'buts pour 20 / 21, buts contre 10 / 11']
  ];
  for (const [ecarts, mots] of cas) {
    const r = lancerF(e(nousPour(104, ecarts)));
    refus(r, 'vues-incoherentes', `club 365Scores 10 : for domicile 10 + extérieur 9 ≠ générale 18 ; nos résultats diffèrent pour 1 club (365Scores / nous) : Nom FotMob 104 (${mots})`);
    assert.equal(r.arbitrage.cas, 5);
    assert.equal(r.arbitrage.empreinte, null);
  }
  ecrite(lancerF(e()), TABLE_EPL);
});

test('T233. Clubs différents (v2 T3) : un club de plus chez nous, un de moins → refus « pas comparé » (jumeau M2-7 : un club à 0 match chez 365Scores et absent chez nous → écrite, six zéros des deux côtés)', () => {
  const enPlus = lancerF(entreeT230({ retouche: (rows) => rows.push({ ...copie(rows[0]), teamId: 'fotmob-999999', teamName: 'Club en plus' }) }));
  refus(enPlus, 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : clubs différents (absents de 365Scores : Club en plus)`);
  assert.equal(enPlus.arbitrage.cas, 'clubs-differents');
  assert.equal(enPlus.arbitrage.empreinte, null);
  const enMoins = lancerF(entreeT230({ retouche: (rows) => rows.splice(rows.findIndex((x) => x.teamId === tid(10)), 1) }));
  refus(enMoins, 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : clubs différents (absents de nos résultats : Nom FotMob 10)`);
  // Jumeau (M2-7) : FABRIQUÉ, le 20e club à 0 match chez 365Scores (ses vues aussi), absent de nos résultats.
  const gen = epl();
  Object.assign(rangDe(gen, 10), { gamePlayed: 0, gamesWon: 0, gamesEven: 0, gamesLost: 0, for: 0, against: 0, ratio: 0, points: 0 });
  const zero = lancerF({
    reponses: { generale: gen, ...vuesFausses(gen, idsDe(gen).filter((id) => id !== 10)) },
    tables: [tableDe(gen, { tableName: TABLE_EPL, retouche: unMatchDeMoins(0) })],
    magasin: bilansFabriques(gen, { retouche: (rows) => rows.splice(rows.findIndex((x) => x.teamId === tid(10)), 1) })
  });
  ecrite(zero, TABLE_EPL);
  const l10 = lignesEcrites(zero, TABLE_EPL).find((l) => l.teamId === tid(10));
  const ZEROS = { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 };
  assert.deepEqual(l10.home, ZEROS);
  assert.deepEqual(l10.away, ZEROS);
  assert.deepEqual(Object.keys(l10.home), SIX);
  // Le même club, s'il a joué chez 365Scores (un match nul 0-0, FABRIQUÉ) et reste absent chez nous : clubs différents.
  const joue = epl();
  Object.assign(rangDe(joue, 10), { gamePlayed: 1, gamesWon: 0, gamesEven: 1, gamesLost: 0, for: 0, against: 0, ratio: 0, points: 1 });
  const r = lancerF({
    reponses: { generale: joue, ...vuesFausses(joue, idsDe(joue).filter((id) => id !== 10)) },
    tables: [tableDe(joue, { tableName: TABLE_EPL, retouche: unMatchDeMoins(0) })],
    magasin: bilansFabriques(joue, { retouche: (rows) => rows.splice(rows.findIndex((x) => x.teamId === tid(10)), 1) })
  });
  refus(r, 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : clubs différents (absents de nos résultats : Nom FotMob 10)`);
});

/** Le refus d'aujourd'hui (sans l'interrupteur) pour une entrée : son texte est le début de celui de la règle (f). */
const debutDAujourdhui = (entree) => {
  const r = lancer(entree);
  assert.equal(r.issue, 'refusee');
  assert.equal(r.motif, 'vues-incoherentes');
  return r.detail;
};

test('T234. Hors portée, des groupes (v2 T4, 620.json RÉEL) : refus « pas comparé à nos résultats : groupes », jamais « magasin-requis » (jumeau : une table → écrite)', () => {
  const col = reponse('620');
  // FABRIQUÉ : un club du groupe A (les rangées gardées sont celles des groupes).
  const e = { reponses: { generale: col, ...vuesFausses(col, [idsDe(col, 1)[0]]) }, tables: [tableDe(col, { tableName: 'Liga BetPlay', ord: 0 })] };
  const r = lancerF(e);
  refus(r, 'vues-incoherentes', `${debutDAujourdhui(e)} ; pas comparé à nos résultats : groupes`);
  assert.ok(!Object.hasOwn(r, 'arbitrage'));
  // Avec nos résultats : le même refus.
  refus(lancerF({ ...e, magasin: bilansFabriques(col) }), 'vues-incoherentes', `${debutDAujourdhui(e)} ; pas comparé à nos résultats : groupes`);
  ecrite(lancerF(entreeT230()), TABLE_EPL);
});

test('T235. Hors portée : deux tables dans la saison (T4b) ; une table neuve → refus « pas comparé » (jumeau : une table appariée → écrite)', () => {
  const autre = tableClubs({ season: 2026, tableName: 'Autre', ord: 5, ids: [9001, 9002] }); // FABRIQUÉ
  const e = entreeT230();
  const deux = { ...e, tables: [...e.tables, autre] };
  refus(lancerF(deux), 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : plusieurs tables`);
  // Une table neuve : la Clausura de janvier (FABRIQUÉE) quand le magasin n'a que l'Apertura de la saison.
  const rep = reponse('141');
  const aper = tableDe(rep, { tableName: 'Apertura', ord: -1, fetchedAt: '2026-12-14T23:00:00.000Z' });
  const clau = clausuraDeJanvier();
  const neuve = { ms: Date.parse('2027-01-12T12:00:00.000Z'), reponses: { generale: clau, ...vuesFausses(clau, [idsDe(clau)[0]]) }, tables: [aper], marques: [marque(aper, { ...MARQUE_APERTURA, source: 'fotmob' })] };
  refus(lancerF({ ...neuve, magasin: bilansFabriques(clau) }), 'vues-incoherentes', `${debutDAujourdhui(neuve)} ; pas comparé à nos résultats : table neuve`);
  ecrite(lancerF(e), TABLE_EPL);
});

test('T236. Hors portée, phase finie à compléter (T4c, 141.json RÉEL) : refus « pas comparé à nos résultats : phase finie » (jumeau : phase en cours → écrite)', () => {
  const rep = reponse('141');
  const e = { reponses: { generale: rep, ...vuesFausses(rep, [idsDe(rep)[0]]) }, tables: [tableDe(rep, { tableName: 'Apertura', ord: 0, retouche: unMatchDeMoins(0) })] };
  const r = lancerF({ ...e, magasin: bilansFabriques(rep) });
  refus(r, 'vues-incoherentes', `${debutDAujourdhui(e)} ; pas comparé à nos résultats : phase finie`);
  assert.equal(r.phaseFinie, true);
  ecrite(lancerF(entreeT230()), TABLE_EPL);
});

test('T237. Hors portée, saison neuve (T4d, 5620.json RÉEL) : refus « pas comparé à nos résultats : saison neuve » (jumeau : saison connue → écrite)', () => {
  const C = idsDe(reponse('5620'));
  const neufs = (n) => Array.from({ length: n }, (_, i) => 9001 + i);
  const can = reponse('5620');
  const e = { reponses: { generale: can, ...vuesFausses(can, [C[0]]) }, tables: [tableClubs({ season: 2025, tableName: 'CPL', ids: [...C.slice(0, 4), ...neufs(4)] })] };
  refus(lancerF({ ...e, magasin: bilansFabriques(can) }), 'vues-incoherentes', `${debutDAujourdhui(e)} ; pas comparé à nos résultats : saison neuve`);
  ecrite(lancerF(entreeT230()), TABLE_EPL);
});

/** FABRIQUÉ : la générale de l'EPL avec un match de plus (une victoire 1-0) pour les clubs donnés. */
function eplAvecUnMatchDePlus(...ids) {
  const gen = epl();
  for (const id of ids) {
    const c = rangDe(gen, id);
    c.gamePlayed += 1;
    c.gamesWon += 1;
    c.points += 3;
    c.for += 1;
    c.ratio += 1;
  }
  return gen;
}

test('T238. Cas 2 (v2 T9) : la générale a un match de plus que ses vues, et nos résultats disent ses vues → refus tout de suite, L lue (jumeaux : forme ratée → retard-magasin ; deux clubs à écart, un seul égal aux vues → pas de cas 2 ; nous à la générale → écrite)', () => {
  const base = epl();
  const gen = eplAvecUnMatchDePlus(104);
  const e = { reponses: { generale: gen, ...vuesDe(base) }, tables: magasinEpl({ change: false }), magasin: bilansFabriques(base) };
  const r = lancerF(e);
  refus(r, 'vues-incoherentes', 'club 365Scores 104 : gamePlayed domicile 8 + extérieur 5 ≠ générale 14 ; 365Scores se contredit pour 1 club : Nom FotMob 104 (générale : joués 14, victoires 10, buts pour 21 ; domicile + extérieur et nos résultats : joués 13, victoires 9, buts pour 20)');
  assert.equal(r.arbitrage.cas, 2);
  assert.equal(r.arbitrage.empreinte, null);
  // Jumeau : une vue de forme ratée (un club de moins à domicile) : pas de cas 2 ; nous avons un match de moins → retard-magasin.
  const sansUn = vuesDe(base);
  sansUn.domicile.standings[0].rows.pop();
  const forme = lancerF({ ...e, reponses: { generale: gen, ...sansUn } });
  assert.equal(forme.issue, 'retard-magasin');
  assert.equal(forme.arbitrage.forme, 'forme');
  // Jumeau (M2-11 b) : un 2e club à écart (un match de moins chez nous) dont les vues ne disent pas nos résultats → pas de cas 2.
  const deux = lancerF({ ...e, magasin: bilansFabriques(base, { retouche: nousPour(110, { played: -1, won: -1 }) }) });
  assert.equal(deux.issue, 'retard-magasin');
  assert.equal(deux.arbitrage.cas, 4);
  // Jumeau : nos résultats à la générale → écrite.
  ecrite(lancerF({ ...e, magasin: bilansFabriques(gen) }), TABLE_EPL);
});

test('T239. Retards (v2 T10) : un match de plus chez nous pour deux clubs → retard-365 avec l’écart et l’empreinte ; de moins → retard-magasin ; +1 et −1 → cas 5 (jumeau : égaux → écrite)', () => {
  const unDePlus = (id, d) => nousPour(id, { played: d, won: d, goalsFor: d });
  const plus = lancerF(entreeT230({ retouche: enchainer(unDePlus(104, 1), unDePlus(110, 1)) }));
  assert.equal(plus.issue, 'retard-365');
  assert.equal(plus.lue, false);
  assert.ok(sansRien(plus));
  assert.deepEqual(plus.lignes, []);
  assert.equal(plus.arbitrage.cas, 3);
  assert.equal(plus.arbitrage.ecart, 'Nom FotMob 104 : joués 13 chez 365Scores, 14 chez nous ; Nom FotMob 110 : joués 13 chez 365Scores, 14 chez nous');
  assert.equal(plus.arbitrage.empreinte, 'fotmob-900104:-1,fotmob-900110:-1');
  const moins = lancerF(entreeT230({ retouche: enchainer(unDePlus(104, -1), unDePlus(110, -1)) }));
  assert.equal(moins.issue, 'retard-magasin');
  assert.equal(moins.arbitrage.cas, 4);
  assert.equal(moins.arbitrage.ecart, 'Nom FotMob 104 : joués 13 chez 365Scores, 12 chez nous ; Nom FotMob 110 : joués 13 chez 365Scores, 12 chez nous');
  assert.equal(moins.arbitrage.empreinte, 'fotmob-900104:+1,fotmob-900110:+1');
  const mele = lancerF(entreeT230({ retouche: enchainer(unDePlus(104, 1), unDePlus(110, -1)) }));
  refus(mele, 'vues-incoherentes', `${DEBUT_EPL} ; nos résultats diffèrent pour 2 clubs (365Scores / nous) : Nom FotMob 104 (joués 13 / 14, victoires 9 / 10, buts pour 20 / 21) ; Nom FotMob 110 (joués 13 / 12, victoires 8 / 7, buts pour 26 / 25)`);
  ecrite(lancerF(entreeT230()), TABLE_EPL);
});

test('T240. Le figé (Q1, point 12 : aucun raccourci) : même empreinte depuis 24 h → refus figé, texte A3 ; figée relue : sans les vues → « vues-requises » (elles sont redemandées), vues encore fausses → refus figé ; vues redevenues cohérentes → écrite comme aujourd’hui, à l’octet (jumeaux : 23 h 59 ; autre empreinte ; autre saison ; fige faux → retard)', () => {
  const unDePlus = (id) => nousPour(id, { played: 1, won: 1, goalsFor: 1 });
  const E = 'fotmob-900104:-1,fotmob-900110:-1';
  const ECART = 'Nom FotMob 104 : joués 13 chez 365Scores, 14 chez nous ; Nom FotMob 110 : joués 13 chez 365Scores, 14 chez nous';
  const memoire = (o = {}) => ({ season: 2026, empreinte: E, depuis: iso(MS - 24 * H), vu: iso(MS - 3 * H), fige: false, ...o });
  const e = (o) => entreeT230({ retouche: enchainer(unDePlus(104), unDePlus(110)), ...o });
  const fige = lancerF(e({ ecartAvant: memoire() }));
  refus(fige, 'vues-incoherentes', `${DEBUT_EPL} ; écart de matchs joués figé depuis le 09/12 à 0 h 30 : ${ECART}`);
  assert.equal(fige.arbitrage.cas, 'fige');
  assert.equal(fige.arbitrage.empreinte, E);
  // Figée (fige vrai, depuis 30 h), relue sans les vues : elles sont redemandées (aucun raccourci).
  const tout = e({ ecartAvant: memoire({ fige: true, depuis: iso(MS - 30 * H) }) });
  const sansVues = lancerF({ ...tout, reponses: { generale: tout.reponses.generale } });
  assert.equal(sansVues.issue, 'vues-requises');
  assert.ok(sansRien(sansVues));
  assert.ok(!Object.hasOwn(sansVues, 'arbitrage'));
  refus(lancerF(tout), 'vues-incoherentes', `${DEBUT_EPL} ; écart de matchs joués figé depuis le 08/12 à 18 h 30 : ${ECART}`);
  // Figée, vues redevenues cohérentes : la suite d'aujourd'hui, à l'octet.
  const coherentes = { reponses: avecVues(epl()), tables: magasinEpl() };
  assert.deepEqual(lancerF({ ...coherentes, magasin: tout.magasin, ecartAvant: tout.ecartAvant }), lancer(coherentes));
  // Jumeaux : retard-365.
  for (const m of [memoire({ depuis: iso(MS - 24 * H + 60000) }), memoire({ empreinte: 'fotmob-900104:-1' }), memoire({ season: 2025 }), memoire({ depuis: iso(MS - H) }), memoire({ fige: true, empreinte: 'fotmob-900110:-1' })]) {
    const r = lancerF(e({ ecartAvant: m }));
    assert.equal(r.issue, 'retard-365', JSON.stringify(m));
    assert.equal(r.arbitrage.cas, 3);
  }
});

test('T241. Sans nos résultats (v2 T11) → « magasin-requis » avec la saison, rien d’écrit ; `magasin: null` → refus « aucun match compté » (jumeau : nos résultats égaux → écrite)', () => {
  const { magasin, ...sans } = entreeT230();
  const r = lancerF(sans);
  assert.equal(r.issue, 'magasin-requis');
  assert.equal(r.season, 2026);
  assert.equal(r.lue, false);
  assert.ok(sansRien(r));
  assert.deepEqual(r.lignes, []);
  assert.ok(!Object.hasOwn(r, 'arbitrage'));
  refus(lancerF({ ...sans, magasin: null }), 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : aucun match compté`);
  refus(lancerF({ ...sans, magasin: undefined }), 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : aucun match compté`);
  ecrite(lancerF({ ...sans, magasin }), TABLE_EPL);
});

test('T242. Nos résultats d’une autre saison (T11b) → refus « autre saison » (jumeau : même saison → écrite)', () => {
  const e = entreeT230();
  refus(lancerF({ ...e, magasin: { ...e.magasin, season: 2025 } }), 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : autre saison`);
  ecrite(lancerF(e), TABLE_EPL);
});

test('T243. Vue vide (T12, M2-11 c) : domicile, puis extérieur, nos résultats égaux → écrite, la ligne dit la vue vide, clé « non-comparees » (jumeau : nos résultats différents → refus)', () => {
  for (const [vueVide, mot] of [['domicile', 'domicile'], ['exterieur', 'extérieur']]) {
    const r = lancerF({ reponses: { generale: epl() }, vueVide, tables: magasinEpl(), magasin: bilansFabriques(epl()) });
    ecrite(r, TABLE_EPL);
    assert.equal(r.arbitrage.forme, 'vue-vide');
    assert.equal(r.arbitrage.m2, null);
    assert.deepEqual(r.lignes, [{
      league: 'EPL',
      motif: 'vues-du-magasin',
      detail: `Vue ${mot} de 365Scores vide alors que la générale est remplie. Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats (mêmes six nombres pour les 20 clubs). Vues non comparées : tableaux refusés.`,
      cle: 'vues-du-magasin|EPL|2026|non-comparees'
    }]);
    assert.deepEqual(notesDe(r, 'vues-du-magasin').map((n) => n.detail), ['Générale de 365Scores écrite avec les tableaux de nos résultats (20 clubs) ; vues non comparées.']);
    const j = lancerF({ reponses: { generale: epl() }, vueVide, tables: magasinEpl(), magasin: bilansFabriques(epl(), { retouche: nousPour(104, { won: 1 }) }) });
    refus(j, 'vues-incoherentes', `vue ${mot} : vide alors que la générale est remplie ; nos résultats diffèrent pour 1 club (365Scores / nous) : Nom FotMob 104 (victoires 9 / 10)`);
  }
  // Sans l'interrupteur, une vue vide n'est pas lue par le plan : il demande les vues.
  assert.equal(lancer({ reponses: { generale: epl() }, vueVide: 'domicile', tables: magasinEpl(), magasin: bilansFabriques(epl()) }).issue, 'vues-requises');
});

test('T244. Un club sans identifiant chez nous (T13) → refus « club sans identifiant » (jumeau : avec identifiant → écrite)', () => {
  refus(lancerF(entreeT230({ retouche: (rows) => { rows[3].teamId = null; } })), 'vues-incoherentes', `${DEBUT_EPL} ; pas comparé à nos résultats : club sans identifiant`);
  ecrite(lancerF(entreeT230()), TABLE_EPL);
});

test('T245. M-2 (T21, M2-2) : un match rangé à l’envers chez nous, totaux égaux → écrite ; la ligne nomme les deux clubs et leur côté ; clé des deux identifiants triés ; la note dit « 2 clubs » (jumeau : aucun → « aucun club », clé « aucun »)', () => {
  const gen = epl();
  const v = vuesFausses(gen, [10]);
  // FABRIQUÉ : 104 bat 110 2-1 chez lui ; nos résultats l'ont rangé à l'envers (110 à domicile).
  const aLEnvers = (rows) => {
    const a = rows.find((x) => x.teamId === tid(104));
    Object.assign(a.home, { played: a.home.played - 1, won: a.home.won - 1, goalsFor: a.home.goalsFor - 2, goalsAgainst: a.home.goalsAgainst - 1 });
    Object.assign(a.away, { played: a.away.played + 1, won: a.away.won + 1, goalsFor: a.away.goalsFor + 2, goalsAgainst: a.away.goalsAgainst + 1 });
    const b = rows.find((x) => x.teamId === tid(110));
    Object.assign(b.away, { played: b.away.played - 1, lost: b.away.lost - 1, goalsFor: b.away.goalsFor - 1, goalsAgainst: b.away.goalsAgainst - 2 });
    Object.assign(b.home, { played: b.home.played + 1, lost: b.home.lost + 1, goalsFor: b.home.goalsFor + 1, goalsAgainst: b.home.goalsAgainst + 2 });
  };
  const nous = bilansFabriques(gen, { retouche: aLEnvers });
  const r = lancerF({ reponses: { generale: gen, ...v }, tables: magasinEpl(), magasin: nous });
  ecrite(r, TABLE_EPL);
  const debut = 'Tableaux domicile et extérieur de 365Scores incohérents pour 1 club (Nom FotMob 10 : buts pour 10 + 9 ≠ 18, buts contre 18 + 18 ≠ 35). Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats (mêmes six nombres pour les 20 clubs).';
  assert.deepEqual(r.lignes, [{ league: 'EPL', motif: 'vues-du-magasin', detail: `${debut} Vues cohérentes mais différentes de nos résultats : 2 clubs (Nom FotMob 104, domicile ; Nom FotMob 110, extérieur).`, cle: 'vues-du-magasin|EPL|2026|fotmob-900104,fotmob-900110' }]);
  assert.deepEqual(notesDe(r, 'vues-du-magasin').map((n) => n.detail), ['Générale de 365Scores écrite avec les tableaux de nos résultats (20 clubs) ; vues différentes des nôtres : 2 clubs.']);
  assert.deepEqual(r.arbitrage.m2, [{ teamId: tid(104), nom: 'Nom FotMob 104', cote: 'domicile' }, { teamId: tid(110), nom: 'Nom FotMob 110', cote: 'extérieur' }]);
  // Les tableaux écrits sont les nôtres (le match à l'envers compris).
  assert.deepEqual(lignesEcrites(r, TABLE_EPL).find((l) => l.teamId === tid(104)).home, nous.rows.find((x) => x.teamId === tid(104)).home);
  const j = lancerF({ reponses: { generale: gen, ...v }, tables: magasinEpl(), magasin: bilansFabriques(gen) });
  ecrite(j, TABLE_EPL);
  assert.deepEqual(j.lignes, [{ league: 'EPL', motif: 'vues-du-magasin', detail: `${debut} Vues cohérentes mais différentes de nos résultats : aucun club.`, cle: 'vues-du-magasin|EPL|2026|aucun' }]);
  assert.deepEqual(notesDe(j, 'vues-du-magasin').map((n) => n.detail), ['Générale de 365Scores écrite avec les tableaux de nos résultats (20 clubs) ; vues différentes des nôtres : aucun club.']);
});

test('T246. M-3 (T22) : deux clubs aux sommes fausses → controlerVues rend dom, ext, les deux écarts, etape « sommes » ; le texte = le premier écart, à l’octet d’aujourd’hui (jumeau : forme ratée → etape « forme », sans dom)', () => {
  const gen = epl();
  const v = vuesDe(gen);
  rangDe(v.exterieur, 104).for += 1; // FABRIQUÉ
  rangDe(v.exterieur, 104).ratio += 1;
  rangDe(v.domicile, 108).against += 1; // FABRIQUÉ
  rangDe(v.domicile, 108).ratio -= 1;
  const o = { id365: 7, clubDe };
  const cv = M.controlerVues(M.controlerReponse365(gen, o), v, o);
  assert.equal(cv.etape, 'sommes');
  assert.equal(cv.incoherente, 'club 365Scores 104 : for domicile 10 + extérieur 11 ≠ générale 20');
  assert.deepEqual(cv.ecarts, [{ id365: 104, champ: 'for', dom: 10, ext: 11, generale: 20 }, { id365: 108, champ: 'against', dom: 9, ext: 7, generale: 15 }]);
  assert.ok(cv.dom instanceof Map && cv.ext instanceof Map);
  assert.equal(cv.dom.size, 20);
  assert.equal(cv.ext.get(104).for, 11);
  // Le refus d'aujourd'hui garde ce texte.
  refus(lancer({ reponses: { generale: gen, ...v }, tables: magasinEpl() }), 'vues-incoherentes', 'club 365Scores 104 : for domicile 10 + extérieur 11 ≠ générale 20');
  const sansUn = vuesDe(gen);
  sansUn.domicile.standings[0].rows.pop();
  assert.deepEqual(M.controlerVues(M.controlerReponse365(gen, o), sansUn, o), { incoherente: 'vue domicile : autres clubs que la générale', etape: 'forme' });
  assert.deepEqual(M.controlerVues(M.controlerReponse365(gen, o), vuesDe(gen), o).ecarts, undefined);
});

test('T247. Garde (T14) : l’interrupteur absent ou faux, entrées de T230 → le refus d’aujourd’hui à l’octet, sans « arbitrage » (jumeau : T230)', () => {
  const e = entreeT230();
  const { magasin, ...sans } = e;
  const aujourdhui = lancer(sans);
  refus(aujourdhui, 'vues-incoherentes', DEBUT_EPL);
  for (const arbitrage of [undefined, false, 'vrai', 1]) {
    const r = lancer({ ...e, ecartAvant: { season: 2026, empreinte: 'x', depuis: iso(MS - 30 * H), vu: iso(MS), fige: true }, ...(arbitrage === undefined ? {} : { arbitrage }) });
    assert.deepEqual(r, aujourdhui, String(arbitrage));
    assert.ok(!Object.hasOwn(r, 'arbitrage'));
  }
  // Sans l'interrupteur, la saison neuve garde aussi le refus d'aujourd'hui (sans « pas comparé »).
  const C = idsDe(reponse('5620'));
  const can = { reponses: { generale: reponse('5620'), ...vuesFausses(reponse('5620'), [C[0]]) }, tables: [tableClubs({ season: 2025, tableName: 'CPL', ids: [...C.slice(0, 4), 9001, 9002, 9003, 9004] })] };
  assert.equal(lancer(can).detail, debutDAujourdhui(can));
  assert.ok(!lancer(can).detail.includes('pas comparé'));
});

test('T248. Un texte par forme des vues (M2-3) : sommes, vues égales, forme ratée, vue vide ; 5 clubs aux sommes fausses → 3 nommés et « ; et 2 de plus », les 5 dans `arbitrage` (jumeau : 3 clubs → sans « et N de plus »)', () => {
  const FIN = 'Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats (mêmes six nombres pour les 20 clubs).';
  const texte = (r) => r.lignes.find((l) => l.motif === 'vues-du-magasin').detail;
  // Vues égales à la générale (FABRIQUÉES : domicile = extérieur = générale).
  const gen = epl();
  const egales = lancerF({ reponses: { generale: gen, domicile: copie(gen), exterieur: copie(gen) }, tables: magasinEpl(), magasin: bilansFabriques(gen) });
  ecrite(egales, TABLE_EPL);
  assert.equal(texte(egales), `Tableaux domicile et extérieur de 365Scores égaux au classement général pour les 20 clubs. ${FIN} Vues non comparées : tableaux refusés.`);
  assert.equal(egales.lignes[0].cle, 'vues-du-magasin|EPL|2026|non-comparees');
  // Forme ratée : un club de moins à domicile.
  const sansUn = vuesDe(gen);
  sansUn.domicile.standings[0].rows.pop();
  const forme = lancerF({ reponses: { generale: gen, ...sansUn }, tables: magasinEpl(), magasin: bilansFabriques(gen) });
  ecrite(forme, TABLE_EPL);
  assert.equal(texte(forme), `Tableaux de 365Scores refusés (vue domicile : autres clubs que la générale). ${FIN} Vues non comparées : tableaux refusés.`);
  // Vue vide.
  const vide = lancerF({ reponses: { generale: gen }, vueVide: 'domicile', tables: magasinEpl(), magasin: bilansFabriques(gen) });
  assert.equal(texte(vide), `Vue domicile de 365Scores vide alors que la générale est remplie. ${FIN} Vues non comparées : tableaux refusés.`);
  // Sommes fausses : 5 clubs → 3 nommés, « ; et 2 de plus » ; les 5 dans arbitrage.vues.
  const cinq = idsDe(gen).slice(0, 5);
  const r5 = lancerF({ reponses: { generale: gen, ...vuesFausses(gen, cinq) }, tables: magasinEpl(), magasin: bilansFabriques(gen) });
  ecrite(r5, TABLE_EPL);
  assert.match(texte(r5), /^Tableaux domicile et extérieur de 365Scores incohérents pour 5 clubs \(Nom FotMob 104 : [^;]+ ; Nom FotMob 110 : [^;]+ ; Nom FotMob 108 : [^;]+ ; et 2 de plus\)\. /);
  assert.deepEqual(r5.arbitrage.vues.map((x) => x.id365), cinq);
  assert.deepEqual(r5.arbitrage.vues[4], { id365: cinq[4], teamId: tid(cinq[4]), nom: `Nom FotMob ${cinq[4]}`, ecarts: [{ champ: 'for', dom: rangDe(vuesFausses(gen, cinq).domicile, cinq[4]).for, ext: rangDe(vuesDe(gen).exterieur, cinq[4]).for, generale: rangDe(gen, cinq[4]).for }, { champ: 'against', dom: rangDe(vuesDe(gen).domicile, cinq[4]).against, ext: rangDe(vuesFausses(gen, cinq).exterieur, cinq[4]).against, generale: rangDe(gen, cinq[4]).against }] });
  // Jumeau : 3 clubs → sans « et N de plus ».
  const r3 = lancerF({ reponses: { generale: gen, ...vuesFausses(gen, cinq.slice(0, 3)) }, tables: magasinEpl(), magasin: bilansFabriques(gen) });
  assert.match(texte(r3), /^Tableaux domicile et extérieur de 365Scores incohérents pour 3 clubs \(Nom FotMob 104 : [^;]+ ; Nom FotMob 110 : [^;]+ ; Nom FotMob 108 : [^;)]+\)\. /);
  assert.ok(!texte(r3).includes('de plus'));
});

test('T249. Israël (M2-11 b, 42.json RÉEL, vues incohérentes FABRIQUÉES) : nos résultats avec les écarts du 21/12 (Maccabi Netanya, Hapoel Petah Tikva) → cas 5, texte entier écrit à la main (jumeaux : un seul club faussé → le texte ne nomme que lui ; aucun → écrite)', () => {
  const isr = sansDirect(reponse('42'));
  const NOMS = { 560: 'Maccabi Netanya', 571: 'Hapoel Petah Tikva' };
  const nommer = (ls) => { for (const l of ls) if (NOMS[id365De(l.teamId)]) l.teamName = NOMS[id365De(l.teamId)]; };
  const tableIsr = tableDe(isr, { tableName: "Ligat ha'Al", deductions: { 606: -9 }, retouche: (ls) => { unMatchDeMoins(0)(ls); nommer(ls); } });
  const e = (retouche) => ({ reponses: { generale: isr, ...vuesFausses(isr, [566]) }, tables: [tableIsr], magasin: bilansFabriques(isr, { retouche: enchainer(nommer, retouche ?? (() => {})) }) });
  const ecarts21 = enchainer(nousPour(560, { won: -1, drawn: 1, goalsFor: -2, goalsAgainst: 1 }), nousPour(571, { drawn: 1, lost: -1, goalsFor: 1, goalsAgainst: -2 }));
  const r = lancerF(e(ecarts21));
  refus(r, 'vues-incoherentes', 'club 365Scores 566 : for domicile 21 + extérieur 19 ≠ générale 39 ; nos résultats diffèrent pour 2 clubs (365Scores / nous) : Maccabi Netanya (victoires 5 / 4, nuls 4 / 5, buts pour 21 / 19, buts contre 13 / 14) ; Hapoel Petah Tikva (nuls 2 / 3, défaites 9 / 8, buts pour 7 / 8, buts contre 21 / 19)');
  assert.equal(r.arbitrage.cas, 5);
  const un = lancerF(e(nousPour(560, { won: -1, drawn: 1, goalsFor: -2, goalsAgainst: 1 })));
  refus(un, 'vues-incoherentes', 'club 365Scores 566 : for domicile 21 + extérieur 19 ≠ générale 39 ; nos résultats diffèrent pour 1 club (365Scores / nous) : Maccabi Netanya (victoires 5 / 4, nuls 4 / 5, buts pour 21 / 19, buts contre 13 / 14)');
  ecrite(lancerF(e()), "Ligat ha'Al");
});

test('T250. Listes égales : chaque `noter(ctx, …)` du plan est dans NOTES, chaque `ligner(ctx, …)` et `refuser(ctx, …)` dans MOTIFS (jumeau : le même juge voit un code inventé dans un texte FABRIQUÉ)', () => {
  const juger = (texte) => {
    const manque = [];
    for (const [re, liste] of [[/\bnoter\(ctx, '([a-z0-9-]+)'/g, M.NOTES_CLASSEMENTS_365], [/\bligner\(ctx, '([a-z0-9-]+)'/g, M.MOTIFS_CLASSEMENTS_365], [/\brefuser\(ctx, '([a-z0-9-]+)'/g, M.MOTIFS_CLASSEMENTS_365]]) {
      for (const m of texte.matchAll(re)) if (!liste.includes(m[1])) manque.push(m[1]);
    }
    return manque;
  };
  const texte = readFileSync(MODULE, 'utf8');
  assert.deepEqual(juger(texte), []);
  assert.ok([...texte.matchAll(/\bnoter\(ctx, 'vues-du-magasin'/g)].length === 1 && [...texte.matchAll(/\bligner\(ctx, 'vues-du-magasin'/g)].length === 1);
  assert.deepEqual(juger(`${texte}\nnoter(ctx, 'code-invente', 'x');\nligner(ctx, 'motif-invente', 'y');\n`), ['code-invente', 'motif-invente']);
});
// [Lot D-6a (21/12/2026) : ajout, fin]

// =====================================================================================================================
// Garde-fou des imports (B25)
// =====================================================================================================================

const PERMIS = new Map([
  ['seasonWindows.js', join('providers', 'seasonWindows.js')],
  ['leagueCups.js', join('providers', 'leagueCups.js')],
  ['competitions365.js', join('sources365', 'competitions365.js')]
]);

/** Les imports d'un texte de module (commentaires retirés) : statiques, `export … from`, dynamiques, `require`. */
function importsDe(texte) {
  const sans = texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
  const specs = [];
  const re = /\bimport\s+(?:[\w$*{}\s,]+?\s+from\s+)?['"]([^'"]+)['"]|\bexport\s+[\w$*{}\s,]*?\s*from\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)|\brequire\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g;
  for (const m of sans.matchAll(re)) specs.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
  return {
    specs,
    dynamique: /\bimport\s*\(\s*[^'"`\s]/.test(sans) || /\brequire\s*\(\s*[^'"`\s]/.test(sans) || /\bcreateRequire\b|\bprocess\.binding\b/.test(sans),
    reseau: /\bfetch\s*\(/.test(sans)
  };
}

/**
 * Le juge : suit les imports de proche en proche depuis `chemin` (texte donné, ou lu sur le disque) ; seuls les trois
 * modules permis, à leur place, passent ; tout le reste est « refusé », avec la raison.
 */
function jugerImports(chemin, texte, vus = new Set()) {
  const refus = [];
  const suivis = [];
  vus.add(chemin);
  const { specs, dynamique, reseau } = importsDe(texte ?? readFileSync(chemin, 'utf8'));
  if (dynamique) refus.push(`${basename(chemin)} : import calculé`);
  if (reseau) refus.push(`${basename(chemin)} : fetch(`);
  for (const spec of specs) {
    if (!spec.startsWith('.')) {
      refus.push(`${basename(chemin)} : ${spec}`);
      continue;
    }
    const cible = resolve(dirname(chemin), spec);
    const permis = PERMIS.get(basename(cible));
    if (!permis || !cible.endsWith(permis)) {
      refus.push(`${basename(chemin)} : ${spec}`);
      continue;
    }
    if (vus.has(cible)) continue;
    suivis.push(basename(cible));
    const dessous = jugerImports(cible, undefined, vus);
    refus.push(...dessous.refus);
    suivis.push(...dessous.suivis);
  }
  return { refus, suivis };
}

test('T82. Le module pur ne charge ni base, ni réseau, ni fichier : imports suivis de proche en proche (jumeau : texte FABRIQUÉ refusé)', () => {
  const texte = readFileSync(MODULE, 'utf8');
  const j = jugerImports(MODULE, texte);
  assert.deepEqual(j.refus, [], j.refus.join(' ; '));
  assert.ok(j.suivis.every((n) => PERMIS.has(n)));
  // Jumeaux : le même juge refuse un texte FABRIQUÉ qui importe un module interdit.
  const ajouts = [
    "import { officialStandings } from '../db/matchStatsRead.js';",
    "import fs from 'node:fs';",
    "import { DatabaseSync } from 'node:sqlite';",
    "import { clubDe365 } from './clubs365.js';",
    "export { x } from '../db/matchStatsDb.js';",
    "const c = await import('./client365.js');",
    'const r = await fetch(adresse);'
  ];
  for (const ajout of ajouts) {
    const jumeau = jugerImports(MODULE, `${texte}\n${ajout}\n`);
    assert.ok(jumeau.refus.length > 0, `refusé : ${ajout}`);
  }
  // Un import interdit caché derrière un module permis serait vu aussi (le juge descend dans chaque module suivi).
  assert.ok(j.suivis.length >= 1, 'au moins un module permis suivi');
});
