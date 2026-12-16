/**
 * Lot D-2a (14/12/2026), conception D v2 § 4 (l'écriture) et § 4.6 (la provenance), additif v3 (B18, B20, B21, § 3) —
 * le magasin des classements officiels de 365Scores (matchStatsDb.js, bloc du lot D-2a) SUR DES BASES SQLITE NEUVES.
 * Essai d'INTÉGRATION : écrit par l'agent du lot D-2a SANS être lancé ; lancé par l'orchestrateur SEUL, depuis le dossier
 * du code de la piste p-365 :
 *   NODE_OPTIONS=--import=file:///C:/Users/PC/CoteMaster/bac-a-sable/pistes/p-365/essais-tmp/cal/garde-paris.mjs node --test server/test/classements365Magasin.test.mjs
 * Les bases sont créées dans <piste>\essais-tmp\classements365-<horodatage>\ (une par cas), puis effacées quand tout est
 * vert (gardées sinon, pour être regardées). L'essai REFUSE DE DÉMARRER si ce dossier n'est pas un
 * essais-tmp\classements365-<horodatage> sous %USERPROFILE%\CoteMaster\bac-a-sable (modèles : statistiques365Magasin.test.mjs,
 * essaiABlancCalBase.test.mjs) ; une base hors de ce dossier est refusée. Aucune fonction du magasin n'est appelée sans
 * `database` (le défaut ouvrirait la base du bac). Aucun réseau (`fetch` lève).
 * La chaîne est la vraie : des tables posées (FABRIQUÉES : la traduction des extraits RÉELS de fixtures/classements365/,
 * comme classements365.test.mjs et classements365Etape.test.mjs ; l'annuaire est FABRIQUÉ) → lireTablesPourClassements365
 * → planDesClassements365 (le module pur du lot D-1) → ecrireClassements365 → la base relue (tablesDeLaPhase de la
 * simulation, provenanceDesClassements). Par l'étape (B18) : creerEtapes365 avec le VRAI magasin (l'adaptateur de
 * dependancesParDefaut365, sur la base de l'essai) et un client 365Scores FABRIQUÉ.
 * Témoins :
 *   T7b (R) — la garde « somme » de gardes365 atteinte PAR L'ÉCRIVAIN (réponse 8 du lot D-1) : un plan retouché à la main
 *         (un club retiré : aucun club ne perd de match, la somme baisse) → refus moins-de-joues, rien d'écrit (jumeau : le
 *         plan tel quel, écrit).
 *   T25 — la provenance en trois pas (B21) : écrite par D → 365Scores, date de D ; réécrite par upsertOfficialStandings
 *         → FotMob (marque périmée), date neuve ; deux tables à dates différentes → chacune la sienne.
 *   T26 (R) — la porte : la table change entre la lecture et l'écriture (relevé, texte ou ord) → refus table-changee,
 *         rien d'écrit (jumeau : écrite) ; par l'étape (B18) : L pas lue, aucune ligne, relue et écrite à la passe suivante.
 *   T27 — tout ou rien : la 2e table de la compétition échoue (panne FABRIQUÉE) → l'erreur remonte, la 1re n'est pas
 *         écrite (jumeau : les deux écrites) ; par l'étape (B18) : échec de L (lot D-2a-b, constat A : une ligne « echec »,
 *         un essai du jour, pas d'arrêt pour une seule compétition), L pas lue, relue et écrite à la passe suivante.
 *   T29 — Liga MX après D : l'Apertura vérifiée passe en tête, tablesDeLaPhase lit l'Apertura (avant D : la Clausura).
 *   T29b — MLS : « Eastern » change, « Western » identique → les deux à la même heure, « Western » à l'octet et gardée
 *         par tablesDeLaPhase ; le Shield intouché (I9).
 *   T41b (R) — la course à l'INSERT : la clé d'une table neuve prise entre la lecture et l'écriture → refus
 *         nom-deja-pris, rien d'écrit, pas même l'autre table neuve (jumeau : les deux écrites, fotmob_league_id des
 *         autres tables de la compétition, fotmob_season NULL).
 * Lot D-2a-b (14/12/2026, corrections de la relecture Fable du lot D-2a), écrits SANS être lancés, comme les autres :
 *   T46 (R) — constat H : une base SANS la table des marques (base d'avant D) → l'écrivain lève une erreur claire avant le
 *         BEGIN, rien d'écrit, la provenance dit FotMob ; par l'étape : échec de L (règle A), pas d'arrêt, rien d'écrit
 *         (jumeau : la même scène avec la table → écrite et marquée).
 *   T122 (R) — constat J : un `maintenant` qui n'est pas l'ISO canonique (sans millisecondes, avec décalage, autre forme)
 *         → TypeError avant toute écriture, rien d'écrit (jumeau : la forme canonique → écrite à cette date exacte).
 *   T123 (R) — constat I e : une marque à source inconnue dans le plan (FABRIQUÉ) → TypeError, ROLLBACK : rien d'écrit, pas
 *         même le passage en tête fait avant les marques (jumeau : la source « fotmob » du plan → vérifiée, en tête, marquée).
 *   T124 — constat L : matchsRecentsPourClassements365 restreint aux compétitions suivies (`ligues` ; [] → aucun match ;
 *         une liste illisible refusée), `meta` réduit aux quatre champs lus ; illisible, pas un objet ou NULL → meta null
 *         (jumeau : sans `ligues`, toutes les compétitions, comme avant).
 * Lot D-2b (14/12/2026, l'écran B20), AJOUTÉS à la fin, écrits SANS être lancés, comme les autres :
 *   T83 — par le contrôleur (provenanceDeLaTableMontree, sur la provenance de la base de l'essai) : deux tables de (MLS,
 *         2026) à deux dates, l'une écrite par D → chacune sa source et SA date ; les phrases de l'écran.
 *   T131 — par le contrôleur, base SANS la table des marques : « FotMob » à la date de CETTE table ; une provenance en
 *         erreur ou une table absente → ni source ni date (le côté base de T46b, classements365Ecran.test.mjs).
 * Règles : le nom de chaque essai commence par son numéro ; un témoin de refus (R) vérifie le motif exact, que rien n'est
 * écrit (les deux tables relues à l'identique) et son jumeau positif.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
// L'horodatage à la milliseconde : deux lancements de suite (les mutants) n'ont jamais le même dossier.
const HORODATAGE = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
const DOSSIER = path.join(path.dirname(CODE), 'essais-tmp', `classements365-${HORODATAGE}`);
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const reelSousLeBac = (() => {
  try {
    return sousLeBac(fs.realpathSync.native(path.dirname(DOSSIER)));
  } catch {
    return false;
  }
})();
const dossierAccepte = () => sousLeBac(DOSSIER) && reelSousLeBac && path.basename(path.dirname(DOSSIER)) === 'essais-tmp'
  && /^classements365-\d{17}$/.test(path.basename(DOSSIER)) && !/onedrive/i.test(DOSSIER);
// LE REFUS DE DÉMARRER, avant tout import du magasin : ailleurs, ce pourrait être la vraie base.
if (!dossierAccepte()) {
  throw new Error(`classements365Magasin refuse de démarrer : ${DOSSIER} n'est pas un dossier essais-tmp\\classements365-<horodatage> sous ${BAC}`);
}
globalThis.fetch = async () => {
  throw new Error('classements365Magasin.test : aucun réseau');
};

const M = await import('../src/data/db/matchStatsDb.js');
const C = await import('../src/data/sources365/classements365.js');
const { competitionDuMagasin } = await import('../src/data/sources365/competitions365.js');
const { tablesDeLaPhase } = await import('../src/data/simulation/saisons.js');
const E = await import('../src/data/sources365/etapes365.js');

const FIXTURES = path.join(ICI, 'fixtures', 'classements365');
const H = 3_600_000;
const iso = (t) => new Date(t).toISOString();
const copie = (x) => (x === undefined ? undefined : structuredClone(x));
const jourUtc = (t) => iso(t).slice(0, 10);
const sha1 = (t) => crypto.createHash('sha1').update(t, 'utf8').digest('hex');

// « Maintenant » des plans : jeudi 10/12/2026 à 0 h 30 de Paris (la passe de nuit), comme les lots D-1 et D-2a.
const T0 = Date.parse('2026-12-09T23:30:00.000Z');
// Le `maintenant` de l'écrivain dans les essais directs : une minute après le début de la passe.
const D1 = '2026-12-09T23:31:00.000Z';
// Le dernier relevé de FotMob : toutes les tables posées datent de là (avant le mardi 08/12).
const LE_30_11 = '2026-11-30T22:30:43.329Z';
const S = 2026;

// ---------------------------------------------------------------------------------------------------------------------
// Les réponses 365Scores (RÉELLES, extraits réduits du lot D-1 ; le contrôle de recopie est refait au chargement)
// ---------------------------------------------------------------------------------------------------------------------

const FIXTURES_LUES = new Map();
function lireFixture(nom) {
  if (!FIXTURES_LUES.has(nom)) {
    const f = JSON.parse(fs.readFileSync(path.join(FIXTURES, `${nom}.json`), 'utf8'));
    const rangees = f.rangees.map((r) => Object.fromEntries(f.cles.map((c, i) => [c, r[i]])));
    const somme = (k) => rangees.reduce((s, r) => s + r[k], 0);
    const c = f.controle;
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

/** FABRIQUÉ : l'EPL (7.json) sans ses matchs en cours (statusGroup 3). */
function epl() {
  const rep = reponse('7');
  rep.games = rep.games.filter((g) => g.statusGroup !== 3);
  return rep;
}

/**
 * FABRIQUÉ : les vues domicile et extérieur d'une générale. Domicile = la moitié arrondie au-dessus de chaque chiffre,
 * extérieur = le reste ; domicile + extérieur = générale, champ par champ (comme classements365.test.mjs).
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
// L'annuaire et les lignes du magasin (FABRIQUÉS)
// ---------------------------------------------------------------------------------------------------------------------

/** FABRIQUÉ : l'annuaire (à la place de clubDe365) : tout identifiant entier positif est connu, « fotmob-(id + 900000) ». */
const tid = (id) => `fotmob-${Number(id) + 900000}`;
const clubDe = (id) => (Number.isInteger(Number(id)) && Number(id) > 0 ? { teamId: tid(id), nomFotmob: `Annuaire ${id}` } : null);

/** FABRIQUÉ : la ligne du magasin (forme de mapTable) d'une rangée 365 : mêmes chiffres, zone traduite par zoneDe365. */
function ligneMagasin(r, rep, league, { vues = true } = {}) {
  const s = rep.standings[0];
  const mot = r.destinationNum ? s.destinations.find((d) => d.num === r.destinationNum)?.name ?? null : null;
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
    deduction: null,
    description: C.zoneDe365(mot, league).mot,
    home: vues ? dom : null,
    away: vues ? ext : null
  };
}

/** FABRIQUÉ : les lignes du magasin d'une réponse (un groupe, ou toutes les rangées), retouchables. */
function lignesDe(rep, league, { groupe = 'tous', vues = true, retouche } = {}) {
  const lignes = rep.standings[0].rows.filter((r) => groupe === 'tous' || r.groupNum === groupe).map((r) => ligneMagasin(r, rep, league, { vues }));
  if (retouche) retouche(lignes);
  return lignes;
}

/** FABRIQUÉ : un club de la table gardée a un match de moins (une victoire, 3 points, un but) : une écriture est due. */
const unMatchDeMoins = (i) => (ls) => {
  const l = ls[i];
  l.played -= 1;
  l.won -= 1;
  l.points -= 3;
  l.goalsFor -= 1;
  l.goalDiff -= 1;
};
/** FABRIQUÉ : toutes les lignes à zéro joué (une phase pas commencée). */
const aZero = (ls) => ls.map((l) => ({ ...l, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0, deduction: null, description: null, home: null, away: null }));

// ---------------------------------------------------------------------------------------------------------------------
// Les bases de l'essai
// ---------------------------------------------------------------------------------------------------------------------

const ouvertes = [];
let numero = 0;
// Les essais LANCÉS et ceux finis verts (un filtre --test-name-pattern n'en lance qu'une partie) : le dossier n'est
// effacé que si tous les lancés sont verts.
let lances = 0;
let vertes = 0;

/** Une base neuve, DANS le dossier de l'essai seulement (le schéma complet est posé par openDb, table des marques comprise). */
function nouvelleBase(nom) {
  const file = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-${nom}.db`);
  assert.equal(path.dirname(file), DOSSIER, `base refusée hors du dossier de l'essai : ${file}`);
  assert.ok(dossierAccepte() && sousLeBac(file) && !/onedrive/i.test(file), `base refusée : ${file}`);
  const database = M.openDb({ file });
  ouvertes.push(file);
  return database;
}

/** FABRIQUÉ : une table officielle posée comme FotMob l'a laissée (relevé du 30/11 par défaut). */
function poserTable(db, { league, season = S, tableName, ord = 0, fetchedAt = LE_30_11, rows, fotmobLeagueId = null, fotmobSeason = null }) {
  db.prepare('INSERT INTO standings_official (league, season, table_name, ord, fotmob_league_id, fotmob_season, fetched_at, rows) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(league, season, tableName, ord, fotmobLeagueId, fotmobSeason, fetchedAt, JSON.stringify(rows));
}
/** FABRIQUÉ : une rencontre du magasin (ses colonnes obligatoires, le score s'il y en a un, et son meta). */
function poserMatch(db, { date, league, home, away, homeGoals = null, awayGoals = null, meta }) {
  db.prepare('INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_goals, away_goals, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`${date}-${home}-${away}`, `essai-${date}-${home}`, date, league, home, away, homeGoals, awayGoals, JSON.stringify(meta));
}
const COLONNES = 'league, season, table_name, ord, fotmob_league_id, fotmob_season, fetched_at, rows';
const ligneDe = (db, league, tableName, season = S) => {
  const r = db.prepare(`SELECT ${COLONNES} FROM standings_official WHERE league = ? AND season = ? AND table_name = ?`).get(league, season, tableName);
  return r ? { ...r } : null;
};
/** Tout ce que D peut toucher : les tables officielles et les marques, relues entières. */
const photo = (db) => ({
  tables: db.prepare(`SELECT ${COLONNES} FROM standings_official ORDER BY league, season, table_name`).all().map((r) => ({ ...r })),
  marques: db.prepare('SELECT * FROM standings_official_sources ORDER BY league, season, table_name').all().map((r) => ({ ...r }))
});
const marquesDe = (db, league) => db.prepare('SELECT * FROM standings_official_sources WHERE league = ? ORDER BY season, table_name').all(league).map((r) => ({ ...r }));
/** Les tables d'une (league, saison), comme les lit la simulation (simulationSaisonsEnfant.js:146, sans borne de date). */
const toutesDe = (db, league, season = S) => db.prepare('SELECT table_name, ord, fetched_at, rows FROM standings_official WHERE league = ? AND season = ? ORDER BY ord, table_name').all(league, season).map((r) => ({ ...r }));
const provenance = (db, league, table, season = S) => M.provenanceDesClassements({ league, season, table }, { database: db });
const ecrire = (db, plan, maintenant = D1) => M.ecrireClassements365(plan, { database: db, maintenant });

/** Le plan d'une compétition sur la lecture VRAIE du magasin (comme l'étape : aucun match, aucune note dite). */
function planDuMagasin(db, league, reponses, { ms = T0 } = {}) {
  const lu = M.lireTablesPourClassements365(league, { database: db });
  return C.planDesClassements365({ league, id365: competitionDuMagasin(league).ids365[0], reponses, tables: lu.tables, marques: lu.marques, matchs: [], ms, clubDe, notesDites: [] });
}
/** La marque attendue d'une table : celle du plan, posée par l'écrivain avec sa source et ses dates. */
const marqueAttendue = (league, tableName, marque, { source = '365scores', fetchedAt, verifieLe = null }) => ({
  league, season: S, table_name: tableName, source, fetched_at: fetchedAt, verifie_le: verifieLe,
  competition_365: marque.competition_365, season_365: marque.season_365, stage_365: marque.stage_365,
  group_365: marque.group_365 ?? null, nom_365: marque.nom_365, phase_courante_365: marque.phase_courante_365
});
const lisible = (p) => `issue ${p.issue} (motif ${p.motif}, détail ${p.detail})`;

// ---------------------------------------------------------------------------------------------------------------------
// L'étape, avec le VRAI magasin (B18)
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Le monde d'une suite de passes : le magasin est l'adaptateur VRAI (dependancesParDefaut365().classements365) sur la base
 * de l'essai ; le client 365Scores est FABRIQUÉ (réponses `reponses[id]()`), compte ses requêtes par jour UTC dans sa
 * santé comme le vrai, ne se ferme jamais ; `m.course(appel)`, s'il est posé, agit sur la base AVANT la réponse (la course).
 */
function monde(db, reponses) {
  const m = { t: T0, db, reponses, course: null, details: {}, appels: [], parJour: {} };
  const compter = () => {
    const d = (m.parJour[jourUtc(m.t)] ??= {});
    d.classement = (d.classement ?? 0) + 1;
  };
  const appeler = async (appel) => {
    m.appels.push(appel);
    if (m.course) m.course(appel);
    const rep = m.reponses[appel.id]?.();
    if (!rep) throw new Error(`essai : aucune réponse FABRIQUÉE pour la compétition ${appel.id}`);
    const v = appel.quoi === 'generale' ? rep.generale : appel.type === 2 ? rep.domicile : rep.exterieur;
    compter();
    return { competitionId: appel.id, ...(appel.quoi === 'vue' ? { type: appel.type } : {}), url: `essai/${appel.id}/${appel.type ?? 1}`, requetes: 1, donnees: copie(v) };
  };
  m.client = {
    classement: (id) => appeler({ quoi: 'generale', id: Number(id), type: null }),
    classementVue: (id, type) => appeler({ quoi: 'vue', id: Number(id), type }),
    etat: () => ({ jourUtc: jourUtc(m.t), ferme: null }),
    sante: () => ({ parJour: Object.fromEntries(Object.entries(m.parJour).map(([j, pt]) => [j, { parType: { ...pt } }])), derniereErreur: null })
  };
  m.deps = { maintenant: () => m.t, classements365: (database) => E.dependancesParDefaut365().classements365(database), clubDe365: clubDe };
  return m;
}

/** Une passe : l'étape classements365 seule (due), à l'instant `quand`, état de passe posé à la main (budget et client VRAIS). */
async function passer(m, quand) {
  m.t = quand;
  m.appels = [];
  const budget = E.creerBudget365({ premiere: false, requetesDuJourAuDebut: 0 });
  const p = { id: iso(m.t), brut: m.client, budget, client: E.clientDeLaPasse365(m.client, budget), database: m.db };
  p.pret = Promise.resolve(p);
  const ctx = { reason: 'essai', passe365: p, jours365: new Map(), derniere: () => null, derniersDetails: (k) => (k === 'classements365' && m.details.classements365 ? copie(m.details.classements365) : null) };
  const etape = E.creerEtapes365(m.deps).find((x) => x.key === 'classements365');
  assert.ok(etape, 'l’étape classements365 existe');
  assert.equal(etape.due(ctx), true);
  const r = await etape.run(ctx);
  assert.notEqual(r.status, 'error', `l’étape a levé : ${r.summary}`);
  m.details.classements365 = copie(r.details);
  return r;
}
const appels = (m) => m.appels.map((a) => (a.quoi === 'generale' ? a.id : `${a.id}/${a.type}`));

// ---------------------------------------------------------------------------------------------------------------------
// Les scènes (FABRIQUÉES sur les extraits RÉELS)
// ---------------------------------------------------------------------------------------------------------------------

/** L'EPL au magasin : sa traduction, avec un match de moins pour le 1er club (une écriture est due). */
const poserEpl = (db) => poserTable(db, { league: 'EPL', tableName: 'Premier League', rows: lignesDe(epl(), 'EPL', { retouche: unMatchDeMoins(0) }), fotmobLeagueId: 47 });
const OU_EPL = "league = 'EPL' AND season = 2026 AND table_name = 'Premier League'";

/** La MLS au magasin (comme le jumeau de T15, lot D-1) : « Eastern » à un match de moins, « Western » identique, un Shield. */
function poserMls(db) {
  const mls = reponse('104');
  poserTable(db, { league: 'MLS', tableName: 'Eastern', ord: 0, rows: lignesDe(mls, 'MLS', { groupe: 1, retouche: unMatchDeMoins(3) }), fotmobLeagueId: 130 });
  poserTable(db, { league: 'MLS', tableName: 'Western', ord: 1, rows: lignesDe(mls, 'MLS', { groupe: 2 }), fotmobLeagueId: 130 });
  poserTable(db, { league: 'MLS', tableName: 'Supporters Shield', ord: 2, rows: lignesDe(mls, 'MLS'), fotmobLeagueId: 130 });
}
/** FABRIQUÉ : la panne de T27, sur la 2e table de la MLS seulement (un déclencheur de la base de l'essai). */
const PANNE_T27 = "CREATE TRIGGER essai_t27 BEFORE UPDATE ON standings_official WHEN NEW.table_name = 'Western' BEGIN SELECT RAISE(ABORT, 'T27 : panne FABRIQUÉE sur la 2e table'); END;";

function essai(nom, fn) {
  test(nom, async () => {
    lances += 1;
    await fn();
    vertes += 1;
  });
}

// Le dossier est créé par CE lancement (jamais repris : un dossier déjà là fait échouer l'essai) ; seul celui-là peut
// être effacé.
let cree = false;
before(() => {
  fs.mkdirSync(DOSSIER);
  cree = true;
});
after(() => {
  for (const f of ouvertes) M.closeDb(f);
  if (cree && vertes === lances && dossierAccepte()) fs.rmSync(DOSSIER, { recursive: true, force: true });
  else if (cree) console.log(`classements365Magasin : ${lances - vertes} essai(s) rouge(s) : bases gardées dans ${DOSSIER}`);
});

// =====================================================================================================================
// 7.3 L'écriture, les marques, la provenance
// =====================================================================================================================

essai('T7b. La garde « somme » atteinte par l’écrivain (réponse 8 du lot D-1) : plan retouché (un club retiré, aucun ne perd de match, la somme baisse) → refus moins-de-joues exact, rien d’écrit (jumeau : le plan tel quel, écrit)', () => {
  const db = nouvelleBase('t7b');
  poserEpl(db);
  const gardee = JSON.parse(ligneDe(db, 'EPL', 'Premier League').rows);
  const p = planDuMagasin(db, 'EPL', avecVues(epl()));
  assert.equal(p.issue, 'ecrite', lisible(p));
  // FABRIQUÉ : le plan retouché à la main, la dernière ligne retirée. Le module l'aurait refusé lui-même : l'écrivain
  // rejoue la garde dans sa transaction, sur la table relue.
  const retouche = copie(p.plan);
  const lignes = JSON.parse(retouche.ecritures[0].rowsTexte);
  lignes.pop();
  retouche.ecritures[0].rowsTexte = JSON.stringify(lignes);
  const somme = (ls) => ls.reduce((t, l) => t + l.played, 0);
  assert.ok(somme(lignes) < somme(gardee), 'la somme baisse');
  const parId = new Map(gardee.map((l) => [l.teamId, l]));
  assert.ok(lignes.every((l) => l.played >= parId.get(l.teamId).played), 'aucun club ne perd de match (la garde par club passe)');
  const avant = photo(db);
  assert.deepEqual(ecrire(db, retouche), {
    refus: { motif: 'moins-de-joues', detail: `« Premier League » : ${somme(lignes)} matchs joués en tout chez 365Scores, ${somme(gardee)} au magasin.` },
    ecrites: 0, ordres: 0, verifiees: 0
  });
  assert.deepEqual(photo(db), avant, 'rien d’écrit (ni table, ni marque)');
  // Jumeau : le plan tel quel → écrit (et la transaction refusée n'a rien laissé ouvert).
  assert.deepEqual(ecrire(db, p.plan), { refus: null, ecrites: 1, ordres: 0, verifiees: 0 });
  const t = ligneDe(db, 'EPL', 'Premier League');
  assert.equal(t.rows, p.plan.ecritures[0].rowsTexte);
  assert.equal(t.fetched_at, D1);
});

essai('T25. La provenance d’une table, en trois pas : écrite par D → 365Scores et la date de D ; réécrite par upsertOfficialStandings → FotMob (marque périmée) et sa date neuve ; deux tables à dates différentes → chacune la sienne', () => {
  const db = nouvelleBase('t25');
  poserEpl(db);
  // Avant D : FotMob, relevé du 30/11 ; une table absente n'a pas de provenance.
  assert.deepEqual(provenance(db, 'EPL', 'Premier League'), { source: 'fotmob', libelle: 'FotMob', releveLe: LE_30_11, verifieLe: null });
  assert.equal(provenance(db, 'EPL', 'Inconnue'), null);
  // 1. Écrite par D.
  const p = planDuMagasin(db, 'EPL', avecVues(epl()));
  assert.equal(p.issue, 'ecrite', lisible(p));
  assert.deepEqual(ecrire(db, p.plan), { refus: null, ecrites: 1, ordres: 0, verifiees: 0 });
  assert.deepEqual(provenance(db, 'EPL', 'Premier League'), { source: '365scores', libelle: '365Scores', releveLe: D1, verifieLe: null });
  // 2. Réécrite par FotMob (la VRAIE upsertOfficialStandings : sa date est celle de l'horloge) : la marque est périmée.
  M.upsertOfficialStandings([{ league: 'EPL', season: S, tableName: 'Premier League', ord: 0, fotmobLeagueId: 47, fotmobSeason: '2026/2027', rows: lignesDe(epl(), 'EPL') }], { database: db });
  const neuve = ligneDe(db, 'EPL', 'Premier League').fetched_at;
  assert.notEqual(neuve, D1);
  assert.deepEqual(provenance(db, 'EPL', 'Premier League'), { source: 'fotmob', libelle: 'FotMob', releveLe: neuve, verifieLe: null });
  assert.deepEqual(marquesDe(db, 'EPL').map((x) => [x.table_name, x.source, x.fetched_at]), [['Premier League', '365scores', D1]], 'la marque périmée reste, sans effet');
  // 3. Deux tables de (MLS, 2026) à deux dates : « Eastern » écrite par D, le Shield relevé par FotMob le 30/11 — chacune
  //    sa source et SA date (jamais la plus récente de la compétition, matchStatsRead.js:1147).
  poserMls(db);
  const pm = planDuMagasin(db, 'MLS', avecVues(reponse('104')));
  assert.equal(pm.issue, 'ecrite', lisible(pm));
  assert.deepEqual(ecrire(db, pm.plan), { refus: null, ecrites: 2, ordres: 0, verifiees: 0 });
  assert.deepEqual(provenance(db, 'MLS', 'Eastern'), { source: '365scores', libelle: '365Scores', releveLe: D1, verifieLe: null });
  assert.deepEqual(provenance(db, 'MLS', 'Supporters Shield'), { source: 'fotmob', libelle: 'FotMob', releveLe: LE_30_11, verifieLe: null });
});

essai('T26. La porte : la table change entre la lecture et l’écriture (relevé, texte ou ord) → refus table-changee, rien d’écrit (jumeau : écrite) ; par l’étape : L pas lue, aucune ligne, relue et écrite à la passe suivante', async () => {
  const scene = (nom) => {
    const db = nouvelleBase(nom);
    poserEpl(db);
    const p = planDuMagasin(db, 'EPL', avecVues(epl()));
    assert.equal(p.issue, 'ecrite', lisible(p));
    return { db, plan: p.plan };
  };
  const courses = [
    ['relevé (FotMob la réécrit, mêmes octets)', (db) => M.upsertOfficialStandings([{ league: 'EPL', season: S, tableName: 'Premier League', ord: 0, fotmobLeagueId: 47, fotmobSeason: '2026/2027', rows: JSON.parse(ligneDe(db, 'EPL', 'Premier League').rows) }], { database: db })],
    ['texte (mêmes chiffres, autres octets ; relevé et ord gardés)', (db) => db.prepare(`UPDATE standings_official SET rows = ? WHERE ${OU_EPL}`).run(JSON.stringify(JSON.parse(ligneDe(db, 'EPL', 'Premier League').rows), null, 1))],
    ['ord seul', (db) => db.prepare(`UPDATE standings_official SET ord = 5 WHERE ${OU_EPL}`).run()]
  ];
  for (const [i, [quoi, course]] of courses.entries()) {
    const { db, plan } = scene(`t26-${i}`);
    const lue = ligneDe(db, 'EPL', 'Premier League');
    course(db);
    const apres = ligneDe(db, 'EPL', 'Premier League');
    assert.notDeepEqual(apres, lue, `${quoi} : la course a changé la table`);
    const avant = photo(db);
    const b = ecrire(db, plan);
    assert.equal(b.refus?.motif, 'table-changee', `${quoi} : motif ${b.refus?.motif}`);
    assert.match(b.refus.detail, /^« Premier League » a changé depuis la lecture/);
    assert.deepEqual({ ...b, refus: null }, { refus: null, ecrites: 0, ordres: 0, verifiees: 0 }, quoi);
    assert.deepEqual(photo(db), avant, `${quoi} : rien d’écrit (ni table, ni marque)`);
    assert.deepEqual(avant.marques, []);
  }
  // Jumeau : rien ne change entre la lecture et l'écriture → écrite, à la date de l'écrivain, marquée ; fotmob_league_id gardé.
  const { db, plan } = scene('t26-jumeau');
  // Un `maintenant` illisible est refusé avant toute écriture (la date de toute la phase en dépend).
  assert.throws(() => ecrire(db, plan, 'pas une date'), /`maintenant` attendu/);
  assert.deepEqual(ecrire(db, plan), { refus: null, ecrites: 1, ordres: 0, verifiees: 0 });
  const t = ligneDe(db, 'EPL', 'Premier League');
  assert.equal(t.rows, plan.ecritures[0].rowsTexte);
  assert.equal(t.fetched_at, D1);
  assert.equal(t.ord, 0);
  assert.equal(t.fotmob_league_id, 47);
  assert.deepEqual(marquesDe(db, 'EPL'), [marqueAttendue('EPL', 'Premier League', plan.ecritures[0].marque, { fetchedAt: D1 })]);

  // Par l'étape (B18) : l'EPL relevée le mercredi 09/12 à 6 h de Paris (après le mardi : pas de relevé du mardi) et un
  // match à score joué le soir même → lue « la nuit ». La course arrive pendant la lecture de la vue domicile (la table
  // passe à ord 5, son relevé gardé).
  const dbE = nouvelleBase('t26-etape');
  const RELEVE_MERCREDI = '2026-12-09T05:00:00.000Z';
  poserTable(dbE, { league: 'EPL', tableName: 'Premier League', rows: lignesDe(epl(), 'EPL', { retouche: unMatchDeMoins(0) }), fetchedAt: RELEVE_MERCREDI, fotmobLeagueId: 47 });
  const metaDuSoir = { kickoff: '2026-12-09T20:00:00.000Z', reason: null, leagueKey: 'ENG|Premier League', round: '16' };
  poserMatch(dbE, { date: '2026-12-09', league: 'EPL', home: 'domicile-a', away: 'exterieur-a', homeGoals: 2, awayGoals: 1, meta: metaDuSoir });
  poserMatch(dbE, { date: '2026-12-09', league: 'EPL', home: 'domicile-b', away: 'exterieur-b', meta: { ...metaDuSoir, kickoff: '2026-12-09T22:00:00.000Z' } }); // sans score
  poserMatch(dbE, { date: '2026-11-01', league: 'EPL', home: 'domicile-c', away: 'exterieur-c', homeGoals: 0, awayGoals: 0, meta: { ...metaDuSoir, kickoff: '2026-11-01T15:00:00.000Z' } }); // avant J − 30
  // Le magasin rend les matchs À SCORE de la plage (J − 30 à J, jour de Paris), meta lu en objet : ce qui fait lire L la nuit.
  assert.deepEqual(M.matchsRecentsPourClassements365({ database: dbE, depuis: '2026-11-10', avant: '2026-12-11' }), [{ league: 'EPL', date: '2026-12-09', meta: metaDuSoir }]);
  // Une borne absente est refusée (sinon : aucun match rendu, la règle de la nuit perdue sans bruit).
  assert.throws(() => M.matchsRecentsPourClassements365({ database: dbE, depuis: '2026-11-10' }), /`depuis` et `avant` attendus/);
  const m = monde(dbE, { 7: () => avecVues(epl()) });
  let apresCourse = null;
  m.course = (appel) => {
    if (apresCourse || appel.quoi !== 'vue' || appel.type !== 2) return;
    dbE.prepare(`UPDATE standings_official SET ord = 5 WHERE ${OU_EPL}`).run();
    apresCourse = photo(dbE);
  };
  const r1 = await passer(m, T0);
  assert.deepEqual(r1.details.aLire.map((a) => [a.league, a.pourquoi]), [['EPL', 'nuit']]);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.ok(apresCourse, 'la course a eu lieu');
  assert.deepEqual(r1.details.faites.EPL, { issue: 'table-changee', lue: false, lignes: [] });
  assert.equal(r1.details.lus.EPL, undefined, 'L pas lue : lus[L] n’avance pas');
  assert.deepEqual(r1.details.refus.map((x) => [x.league, x.motif]), [['EPL', 'table-changee']]);
  assert.deepEqual((r1.alert?.value?.lignes ?? []).filter((l) => l.league === 'EPL'), [], 'aucune ligne d’alerte');
  assert.deepEqual(photo(dbE), apresCourse, 'rien d’écrit par D');
  // La passe suivante (3 h plus tard, sans course) : L relue (toujours « la nuit ») et écrite ; seule table de sa saison,
  // son ord 5 est gardé.
  m.course = null;
  const r2 = await passer(m, T0 + 3 * H);
  assert.deepEqual(r2.details.aLire.map((a) => [a.league, a.pourquoi]), [['EPL', 'nuit']]);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.equal(r2.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(r2.details.lus.EPL, { le: iso(T0 + 3 * H), issue: 'ecrite', phaseFinie: false });
  const tE = ligneDe(dbE, 'EPL', 'Premier League');
  assert.equal(tE.fetched_at, iso(T0 + 3 * H));
  assert.equal(tE.ord, 5);
  assert.deepEqual(marquesDe(dbE, 'EPL').map((x) => [x.source, x.fetched_at, x.verifie_le]), [['365scores', iso(T0 + 3 * H), null]]);
});

essai('T27. Tout ou rien : la 2e table de la compétition échoue (panne FABRIQUÉE) → l’erreur remonte, la 1re n’est pas écrite, aucune marque (jumeau : les deux écrites) ; par l’étape : échec de L (ligne « echec », un essai du jour, pas d’arrêt pour une seule compétition), L pas lue, relue et écrite à la passe suivante', async () => {
  const db = nouvelleBase('t27');
  poserMls(db);
  const p = planDuMagasin(db, 'MLS', avecVues(reponse('104')));
  assert.equal(p.issue, 'ecrite', lisible(p));
  assert.deepEqual(p.plan.ecritures.map((e) => e.tableName), ['Eastern', 'Western'], 'la panne frappe la 2e table');
  db.exec(PANNE_T27);
  const avant = photo(db);
  assert.throws(() => ecrire(db, p.plan), /T27 : panne/);
  assert.deepEqual(photo(db), avant, 'la 1re table (Eastern) n’est pas écrite ; aucune marque');
  // Jumeau : sans la panne, les deux écrites à la même heure (et la transaction annulée n'a rien laissé ouvert).
  db.exec('DROP TRIGGER essai_t27');
  assert.deepEqual(ecrire(db, p.plan), { refus: null, ecrites: 2, ordres: 0, verifiees: 0 });
  assert.deepEqual(['Eastern', 'Western'].map((n) => ligneDe(db, 'MLS', n).fetched_at), [D1, D1]);
  assert.equal(marquesDe(db, 'MLS').length, 2);

  // Par l'étape (B18). Lot D-2a-b (constat A) : l'erreur de la base pour UNE compétition (hors verrou) n'arrête plus D :
  // échec de L (une ligne « echec », un essai du jour sur 2), rien d'écrit, L pas lue ; une compétition suivante serait lue.
  const dbE = nouvelleBase('t27-etape');
  poserMls(dbE);
  dbE.exec(PANNE_T27);
  const avantE = photo(dbE);
  const m = monde(dbE, { 104: () => avecVues(reponse('104')) });
  const r1 = await passer(m, T0);
  assert.deepEqual(appels(m), [104, '104/2', '104/3']);
  const f1 = r1.details.faites.MLS;
  assert.deepEqual({ ...f1, lignes: f1.lignes.map((l) => [l.league, l.motif]) }, { issue: 'echec', lue: false, lignes: [['MLS', 'echec']] });
  assert.match(f1.lignes[0].detail, /^Erreur pendant l’écriture : .*T27 : panne.*Rien d'écrit pour elle ; nouvel essai à la passe suivante \(2 par jour\)\.$/);
  assert.equal(r1.details.arret, null, 'une seule compétition en erreur : pas d’arrêt');
  assert.deepEqual(r1.details.essaisEnEchec, { MLS: { jour: '2026-12-10', n: 1 } });
  assert.equal(r1.details.lus.MLS, undefined, 'L pas lue');
  assert.equal(r1.status, 'warn', 'une ligne neuve');
  assert.equal(r1.changed, false);
  assert.deepEqual((r1.alert?.value?.lignes ?? []).map((l) => [l.league, l.motif]), [['MLS', 'echec']]);
  assert.deepEqual(photo(dbE), avantE, 'rien d’écrit par D');
  dbE.exec('DROP TRIGGER essai_t27');
  const r2 = await passer(m, T0 + 3 * H);
  assert.deepEqual(appels(m), [104, '104/2', '104/3']);
  assert.equal(r2.details.faites.MLS.issue, 'ecrite');
  assert.equal(r2.details.arret, null);
  assert.deepEqual(r2.details.essaisEnEchec, { MLS: { jour: '2026-12-10', n: 1 } }, 'l’essai du jour gardé');
  assert.deepEqual((r2.alert?.value?.lignes ?? []).filter((l) => l.league === 'MLS'), [], 'la ligne « echec » effacée par l’écriture');
  assert.deepEqual(['Eastern', 'Western'].map((n) => ligneDe(dbE, 'MLS', n).fetched_at), [iso(T0 + 3 * H), iso(T0 + 3 * H)]);
});

essai('T29. Liga MX après D : l’Apertura (phase finie, identique) vérifiée et passée en tête (ord −1) ; tablesDeLaPhase lit l’Apertura, plus la Clausura à 0 joué ; relevé, texte et Clausura intouchés ; complétée : écrite et passée en tête dans la même transaction', () => {
  const db = nouvelleBase('t29');
  const rep = reponse('141');
  poserTable(db, { league: 'Liga MX', tableName: 'Clausura', ord: 0, rows: aZero(lignesDe(rep, 'Liga MX')), fotmobLeagueId: 230 }); // FABRIQUÉ : mêmes clubs, 0 joué
  poserTable(db, { league: 'Liga MX', tableName: 'Apertura', ord: 1, rows: lignesDe(rep, 'Liga MX'), fotmobLeagueId: 230 });
  const avantD = tablesDeLaPhase(toutesDe(db, 'Liga MX'));
  assert.equal(avantD.phase, 'clausura', 'avant D : la simulation lit la Clausura à 0 joué');
  const apertura = ligneDe(db, 'Liga MX', 'Apertura');
  const clausura = ligneDe(db, 'Liga MX', 'Clausura');
  const p = planDuMagasin(db, 'Liga MX', { generale: reponse('141') });
  assert.equal(p.issue, 'verifiee', lisible(p));
  assert.deepEqual(p.plan.ordres.map((o) => [o.tableName, o.ord]), [['Apertura', -1]]);
  assert.deepEqual(ecrire(db, p.plan), { refus: null, ecrites: 0, ordres: 1, verifiees: 1 });
  const apres = tablesDeLaPhase(toutesDe(db, 'Liga MX'));
  assert.equal(apres.phase, 'apertura');
  assert.deepEqual(apres.tables.map((t) => t.name), ['Apertura']);
  assert.deepEqual(ligneDe(db, 'Liga MX', 'Apertura'), { ...apertura, ord: -1 }, 'seul l’ord change');
  assert.deepEqual(ligneDe(db, 'Liga MX', 'Clausura'), clausura);
  // Ce que relira le plan : les tables dans l'ordre des lecteurs, leur texte tel quel et son sha1, et la marque.
  const relu = M.lireTablesPourClassements365('Liga MX', { database: db });
  assert.deepEqual(relu.tables, [
    { season: S, tableName: 'Apertura', ord: -1, fetchedAt: LE_30_11, rowsTexte: apertura.rows, sha1: sha1(apertura.rows) },
    { season: S, tableName: 'Clausura', ord: 0, fetchedAt: LE_30_11, rowsTexte: clausura.rows, sha1: sha1(clausura.rows) }
  ]);
  assert.deepEqual(relu.marques, marquesDe(db, 'Liga MX'));
  // Les trois saisons les plus récentes au magasin et leurs marques seulement (FABRIQUÉ : une compétition à quatre saisons,
  // une table et une marque par saison).
  const db3 = nouvelleBase('t29-saisons');
  for (const saison of [2023, 2024, 2025, 2026]) {
    poserTable(db3, { league: 'Liga MX', season: saison, tableName: 'Apertura', rows: lignesDe(rep, 'Liga MX'), fotmobLeagueId: 230 });
    db3.prepare("INSERT INTO standings_official_sources (league, season, table_name, source, fetched_at, verifie_le, competition_365, season_365, stage_365, group_365, nom_365, phase_courante_365) VALUES ('Liga MX', ?, 'Apertura', 'fotmob', ?, NULL, 141, ?, 1, NULL, 'Apertura', 0)")
      .run(saison, LE_30_11, saison - 1900);
  }
  const relu3 = M.lireTablesPourClassements365('Liga MX', { database: db3 });
  assert.deepEqual(relu3.tables.map((t) => t.season), [2024, 2025, 2026]);
  assert.deepEqual(relu3.marques.map((x) => x.season), [2024, 2025, 2026]);
  // L'Apertura COMPLÉTÉE (FABRIQUÉ : un match de moins au magasin) : écrite ET passée en tête dans la même transaction ;
  // la simulation lit l'Apertura.
  const db2 = nouvelleBase('t29-completee');
  poserTable(db2, { league: 'Liga MX', tableName: 'Clausura', ord: 0, rows: aZero(lignesDe(rep, 'Liga MX')), fotmobLeagueId: 230 });
  poserTable(db2, { league: 'Liga MX', tableName: 'Apertura', ord: 1, rows: lignesDe(rep, 'Liga MX', { retouche: unMatchDeMoins(4) }), fotmobLeagueId: 230 });
  const p2 = planDuMagasin(db2, 'Liga MX', avecVues(reponse('141')));
  assert.equal(p2.issue, 'ecrite', lisible(p2));
  assert.deepEqual(p2.plan.ecritures.map((e) => [e.tableName, e.ord]), [['Apertura', -1]]);
  assert.deepEqual(ecrire(db2, p2.plan), { refus: null, ecrites: 1, ordres: 0, verifiees: 0 });
  const a2 = ligneDe(db2, 'Liga MX', 'Apertura');
  assert.deepEqual([a2.ord, a2.fetched_at, a2.rows, a2.fotmob_league_id], [-1, D1, p2.plan.ecritures[0].rowsTexte, 230]);
  assert.equal(tablesDeLaPhase(toutesDe(db2, 'Liga MX')).phase, 'apertura');
  assert.deepEqual(marquesDe(db, 'Liga MX'), [marqueAttendue('Liga MX', 'Apertura', p.plan.verifiees[0].marque, { source: 'fotmob', fetchedAt: LE_30_11, verifieLe: D1 })]);
  assert.deepEqual(provenance(db, 'Liga MX', 'Apertura'), { source: 'fotmob', libelle: 'FotMob', releveLe: LE_30_11, verifieLe: D1 });
});

essai('T29b. MLS : « Eastern » change, « Western » identique → les deux écrites à la même heure, « Western » à l’octet, gardée par tablesDeLaPhase ; le Shield intouché (I9)', () => {
  const db = nouvelleBase('t29b');
  poserMls(db);
  const western = ligneDe(db, 'MLS', 'Western');
  const shield = ligneDe(db, 'MLS', 'Supporters Shield');
  const p = planDuMagasin(db, 'MLS', avecVues(reponse('104')));
  assert.equal(p.issue, 'ecrite', lisible(p));
  assert.equal(p.plan.ecritures.find((e) => e.tableName === 'Western').rowsTexte, western.rows, 'le plan redonne Western à l’octet');
  assert.deepEqual(ecrire(db, p.plan), { refus: null, ecrites: 2, ordres: 0, verifiees: 0 });
  const E1 = ligneDe(db, 'MLS', 'Eastern');
  const W1 = ligneDe(db, 'MLS', 'Western');
  assert.equal(E1.fetched_at, D1);
  assert.equal(W1.fetched_at, D1, 'même heure pour toute la phase');
  assert.deepEqual(W1, { ...western, fetched_at: D1 }, 'Western : ses rows à l’octet, son ord gardé ; seule sa date change');
  assert.deepEqual(ligneDe(db, 'MLS', 'Supporters Shield'), shield, 'le Shield intouché');
  const phase = tablesDeLaPhase(toutesDe(db, 'MLS'));
  assert.deepEqual(phase.tables.map((t) => t.name), ['Eastern', 'Western']);
  assert.ok(!phase.ecartees.some((x) => x.name === 'Western'), JSON.stringify(phase.ecartees));
  assert.deepEqual(marquesDe(db, 'MLS'), p.plan.ecritures.map((e) => marqueAttendue('MLS', e.tableName, e.marque, { fetchedAt: D1 })));
});

essai('T41b. La course à l’INSERT : la clé d’une table neuve prise entre la lecture et l’écriture → refus nom-deja-pris exact, rien d’écrit, pas même l’autre table neuve (jumeau : les deux écrites, fotmob_league_id des autres tables, fotmob_season NULL)', () => {
  const db = nouvelleBase('t41b');
  const L = 'Primera A - Colombia';
  poserTable(db, { league: L, tableName: 'Liga BetPlay', ord: 0, rows: lignesDe(reponse('620'), L), fotmobLeagueId: 274 }); // FABRIQUÉ : les 20 clubs
  const saison = ligneDe(db, L, 'Liga BetPlay');
  const p = planDuMagasin(db, L, avecVues(reponse('620')));
  assert.equal(p.issue, 'ecrite', lisible(p));
  assert.deepEqual(p.plan.ecritures.map((e) => [e.nouvelle, e.avant, e.ord]), [[true, null, -2], [true, null, -1]]);
  const [A, B] = p.plan.ecritures.map((e) => e.tableName);
  assert.match(A, /Group A$/);
  assert.match(B, /Group B$/);
  // La course (FABRIQUÉE) : une table au nom de la 2e est posée entre la lecture et l'écriture.
  poserTable(db, { league: L, tableName: B, ord: 3, rows: lignesDe(reponse('620'), L).slice(0, 4), fetchedAt: '2026-12-09T23:30:30.000Z', fotmobLeagueId: 274 });
  const avant = photo(db);
  assert.deepEqual(ecrire(db, p.plan), {
    refus: { motif: 'nom-deja-pris', detail: `« ${B} » existe déjà dans la saison 2026 (posée entre la lecture et l'écriture) : rien d'écrit pour la compétition.` },
    ecrites: 0, ordres: 0, verifiees: 0
  });
  assert.deepEqual(photo(db), avant, 'rien d’écrit : ni la 1re table neuve, ni marque');
  assert.equal(ligneDe(db, L, A), null);
  // Jumeau : sans la course, les deux tables neuves écrites.
  db.prepare('DELETE FROM standings_official WHERE league = ? AND season = ? AND table_name = ?').run(L, S, B);
  assert.deepEqual(ecrire(db, p.plan), { refus: null, ecrites: 2, ordres: 0, verifiees: 0 });
  for (const [i, nom] of [A, B].entries()) {
    assert.deepEqual(ligneDe(db, L, nom), { league: L, season: S, table_name: nom, ord: i - 2, fotmob_league_id: 274, fotmob_season: null, fetched_at: D1, rows: p.plan.ecritures[i].rowsTexte });
  }
  assert.deepEqual(ligneDe(db, L, 'Liga BetPlay'), saison, 'l’autre table intouchée');
  assert.deepEqual(marquesDe(db, L), p.plan.ecritures.map((e) => marqueAttendue(L, e.tableName, e.marque, { fetchedAt: D1 })));
});

// =====================================================================================================================
// Lot D-2a-b (14/12/2026) : les corrections de la relecture Fable du lot D-2a, côté magasin (constats H, J, I e, L)
// =====================================================================================================================

/** Les tables officielles seules, relues entières (une base sans la table des marques ne peut pas passer par `photo`). */
const tablesSeules = (db) => db.prepare(`SELECT ${COLONNES} FROM standings_official ORDER BY league, season, table_name`).all().map((r) => ({ ...r }));
/** Aucune transaction laissée ouverte : une autre s'ouvre (sinon « cannot start a transaction within a transaction »). */
const aucuneTransactionOuverte = (db) => {
  db.exec('BEGIN IMMEDIATE');
  db.exec('ROLLBACK');
};
/** L'erreur claire de l'écrivain sans la table des marques (constat H). */
const erreurSansMarques = (e) => e instanceof Error && e.message.startsWith('ecrireClassements365 : table des marques (standings_official_sources) absente')
  && e.message.includes("rien d'écrit");

essai('T46. (H) Base SANS la table des marques (base d’avant D) : l’écrivain lève une erreur claire avant le BEGIN, rien d’écrit, aucune transaction laissée ouverte, la provenance dit FotMob ; par l’étape : échec de L (règle A), pas d’arrêt, rien d’écrit (jumeau : la même scène avec la table → écrite et marquée)', async () => {
  const db = nouvelleBase('t46');
  poserEpl(db);
  db.exec('DROP TABLE standings_official_sources'); // FABRIQUÉ : la base d'avant D (jamais ouverte en écriture depuis)
  // La lecture le prévoit déjà (marques []) : le plan est fait, et il y a quelque chose à écrire.
  const p = planDuMagasin(db, 'EPL', avecVues(epl()));
  assert.equal(p.issue, 'ecrite', lisible(p));
  const avant = tablesSeules(db);
  assert.throws(() => ecrire(db, p.plan), erreurSansMarques);
  assert.deepEqual(tablesSeules(db), avant, 'rien d’écrit');
  aucuneTransactionOuverte(db);
  assert.deepEqual(provenance(db, 'EPL', 'Premier League'), { source: 'fotmob', libelle: 'FotMob', releveLe: LE_30_11, verifieLe: null });

  // Par l'étape (règle A) : l'erreur de l'écrivain est un échec de L (une ligne « echec », un essai du jour), pas un arrêt ;
  // rien d'écrit, L pas lue.
  const dbE = nouvelleBase('t46-etape');
  poserEpl(dbE);
  dbE.exec('DROP TABLE standings_official_sources');
  const avantE = tablesSeules(dbE);
  const m = monde(dbE, { 7: () => avecVues(epl()) });
  const r = await passer(m, T0);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  const f = r.details.faites.EPL;
  assert.deepEqual({ ...f, lignes: f.lignes.map((l) => [l.league, l.motif]) }, { issue: 'echec', lue: false, lignes: [['EPL', 'echec']] });
  assert.match(f.lignes[0].detail, /^Erreur pendant l’écriture : ecrireClassements365 : table des marques \(standings_official_sources\) absente/);
  assert.equal(r.details.arret, null, 'une seule compétition en erreur : pas d’arrêt');
  assert.deepEqual(r.details.essaisEnEchec, { EPL: { jour: '2026-12-10', n: 1 } });
  assert.equal(r.details.lus.EPL, undefined, 'L pas lue');
  assert.equal(r.status, 'warn');
  assert.equal(r.changed, false);
  assert.deepEqual(tablesSeules(dbE), avantE, 'rien d’écrit par D');

  // Jumeau : la même scène AVEC la table des marques → écrite et marquée.
  const dbJ = nouvelleBase('t46-jumeau');
  poserEpl(dbJ);
  const pj = planDuMagasin(dbJ, 'EPL', avecVues(epl()));
  assert.equal(pj.issue, 'ecrite', lisible(pj));
  assert.deepEqual(ecrire(dbJ, pj.plan), { refus: null, ecrites: 1, ordres: 0, verifiees: 0 });
  assert.equal(ligneDe(dbJ, 'EPL', 'Premier League').fetched_at, D1);
  assert.deepEqual(marquesDe(dbJ, 'EPL').map((x) => [x.table_name, x.source, x.fetched_at]), [['Premier League', '365scores', D1]]);
});

essai('T122. (J) Un `maintenant` qui n’est pas l’ISO canonique (sans millisecondes, avec décalage, autre forme, pas un texte) → TypeError avant toute écriture, rien d’écrit (jumeau : la forme canonique → écrite, relevé et marque à cette date exacte)', () => {
  const db = nouvelleBase('t122');
  poserEpl(db);
  const p = planDuMagasin(db, 'EPL', avecVues(epl()));
  assert.equal(p.issue, 'ecrite', lisible(p));
  const avant = photo(db);
  // Le même instant que D1 (sauf les deux derniers), écrit autrement : la date gardée ne serait plus comparable à l'octet.
  const mauvais = ['2026-12-09T23:31:00Z', '2026-12-10T00:31:00.000+01:00', '2026-12-09 23:31:00', '2026-12-09', 'pas une date', Date.parse(D1), null];
  for (const x of mauvais) {
    assert.throws(() => ecrire(db, p.plan, x), (e) => e instanceof TypeError && e.message.includes('`maintenant` attendu (ISO canonique'), `${x} : TypeError attendue`);
    assert.deepEqual(photo(db), avant, `${x} : rien d’écrit (ni table, ni marque)`);
  }
  aucuneTransactionOuverte(db);
  // Jumeau : la forme canonique (celle de toISOString) → écrite ; le relevé et la marque portent ce texte exact.
  assert.equal(new Date(D1).toISOString(), D1);
  assert.deepEqual(ecrire(db, p.plan, D1), { refus: null, ecrites: 1, ordres: 0, verifiees: 0 });
  assert.equal(ligneDe(db, 'EPL', 'Premier League').fetched_at, D1);
  assert.deepEqual(marquesDe(db, 'EPL').map((x) => [x.source, x.fetched_at, x.verifie_le]), [['365scores', D1, null]]);
});

essai('T123. (I e) Une marque à source inconnue dans le plan (FABRIQUÉ) → TypeError, ROLLBACK : rien d’écrit, pas même le passage en tête fait avant les marques (jumeau : la source « fotmob » du plan → vérifiée, passée en tête, marquée)', () => {
  const db = nouvelleBase('t123');
  const rep = reponse('141');
  // La scène de T29 : l'Apertura (phase finie, identique) vérifiée et passée en tête, la Clausura à 0 joué.
  poserTable(db, { league: 'Liga MX', tableName: 'Clausura', ord: 0, rows: aZero(lignesDe(rep, 'Liga MX')), fotmobLeagueId: 230 });
  poserTable(db, { league: 'Liga MX', tableName: 'Apertura', ord: 1, rows: lignesDe(rep, 'Liga MX'), fotmobLeagueId: 230 });
  const p = planDuMagasin(db, 'Liga MX', { generale: reponse('141') });
  assert.equal(p.issue, 'verifiee', lisible(p));
  assert.deepEqual(p.plan.ordres.map((o) => [o.tableName, o.ord]), [['Apertura', -1]], 'un passage en tête, fait AVANT les marques');
  assert.deepEqual(p.plan.verifiees.map((v) => [v.tableName, v.marque.source]), [['Apertura', 'fotmob']]);
  const retouche = copie(p.plan);
  retouche.verifiees[0].marque.source = 'inconnue';
  const avant = photo(db);
  assert.throws(() => ecrire(db, retouche), (e) => e instanceof TypeError && e.message === 'ecrireClassements365 : source « inconnue » inconnue');
  assert.deepEqual(photo(db), avant, 'ROLLBACK : l’ord de l’Apertura gardé (1), aucune marque');
  aucuneTransactionOuverte(db);
  // Jumeau : le plan tel quel (source « fotmob ») → vérifiée, passée en tête, marquée.
  assert.deepEqual(ecrire(db, p.plan), { refus: null, ecrites: 0, ordres: 1, verifiees: 1 });
  assert.equal(ligneDe(db, 'Liga MX', 'Apertura').ord, -1);
  assert.deepEqual(marquesDe(db, 'Liga MX').map((x) => [x.table_name, x.source, x.fetched_at, x.verifie_le]), [['Apertura', 'fotmob', LE_30_11, D1]]);
});

essai('T124. (L) Les matchs récents du magasin : seulement les compétitions suivies (`ligues` ; [] → aucun ; liste illisible refusée), `meta` réduit aux quatre champs lus (absent → null ; illisible, pas un objet ou NULL → meta null) (jumeau : sans `ligues`, toutes les compétitions, comme avant)', () => {
  const db = nouvelleBase('t124');
  const metaBrut = (cle, texte) => db.prepare('UPDATE matches SET meta = ? WHERE match_key = ?').run(texte, cle);
  // FABRIQUÉ : un meta complet (et deux champs que l'étape ne lit pas), un meta à un seul champ, une journée en nombre.
  const complet = { kickoff: '2026-12-09T20:00:00.000Z', reason: 'AET', leagueKey: 'ENG|Premier League', round: '16', venue: 'Stade FABRIQUÉ', stats: { tirs: 12 } };
  poserMatch(db, { date: '2026-12-09', league: 'EPL', home: 'a', away: 'b', homeGoals: 1, awayGoals: 0, meta: complet });
  poserMatch(db, { date: '2026-12-08', league: 'MLS', home: 'c', away: 'd', homeGoals: 2, awayGoals: 2, meta: { kickoff: '2026-12-08T01:00:00.000Z' } });
  poserMatch(db, { date: '2026-12-07', league: 'Liga MX', home: 'e', away: 'f', homeGoals: 0, awayGoals: 1, meta: { kickoff: '2026-12-07T02:00:00.000Z', round: 3 } });
  // FABRIQUÉ : des meta qui ne se lisent pas en objet : un texte illisible, un tableau, un nombre, NULL.
  for (const [date, home] of [['2026-12-06', 'g'], ['2026-12-05', 'i'], ['2026-12-04', 'k'], ['2026-12-03', 'm']]) {
    poserMatch(db, { date, league: 'EPL', home, away: `${home}2`, homeGoals: 1, awayGoals: 1, meta: {} });
  }
  metaBrut('2026-12-06-g-g2', 'pas du json {');
  metaBrut('2026-12-05-i-i2', '[1,2]');
  metaBrut('2026-12-04-k-k2', '42');
  metaBrut('2026-12-03-m-m2', null);
  // Jamais rendus : un match hors plage (`avant` exclu) et un match sans score.
  poserMatch(db, { date: '2026-12-11', league: 'EPL', home: 'o', away: 'p', homeGoals: 1, awayGoals: 0, meta: complet });
  poserMatch(db, { date: '2026-12-09', league: 'MLS', home: 'q', away: 'r', meta: complet });
  const lire = (ligues) => M.matchsRecentsPourClassements365({ database: db, depuis: '2026-11-10', avant: '2026-12-11', ...(ligues === undefined ? {} : { ligues }) });
  const sansMeta = (date) => ({ league: 'EPL', date, meta: null });
  const epl9 = { league: 'EPL', date: '2026-12-09', meta: { kickoff: complet.kickoff, reason: 'AET', leagueKey: complet.leagueKey, round: '16' } };
  const ligaMx = { league: 'Liga MX', date: '2026-12-07', meta: { kickoff: '2026-12-07T02:00:00.000Z', reason: null, leagueKey: null, round: 3 } };
  const mls = { league: 'MLS', date: '2026-12-08', meta: { kickoff: '2026-12-08T01:00:00.000Z', reason: null, leagueKey: null, round: null } };
  // Les compétitions suivies seulement, dans l'ordre (league, date).
  assert.deepEqual(lire(['EPL', 'Liga MX']), [sansMeta('2026-12-03'), sansMeta('2026-12-04'), sansMeta('2026-12-05'), sansMeta('2026-12-06'), epl9, ligaMx]);
  assert.deepEqual(lire(['MLS']), [mls]);
  assert.deepEqual(lire([]), [], 'aucune compétition suivie → aucun match');
  assert.deepEqual(lire(['Inconnue']), []);
  // Une liste illisible est refusée (sinon : toutes les compétitions lues sans bruit).
  assert.throws(() => lire('EPL'), /`ligues` attendu/);
  assert.throws(() => lire([7]), /`ligues` attendu/);
  // Le meta rendu n'a que les quatre champs lus (venue et stats jamais rendus).
  assert.deepEqual(Object.keys(lire(['EPL']).find((x) => x.date === '2026-12-09').meta).sort(), ['kickoff', 'leagueKey', 'reason', 'round']);
  // Jumeau : sans `ligues` (ou null), toutes les compétitions, comme avant le constat L.
  assert.deepEqual(lire(), [sansMeta('2026-12-03'), sansMeta('2026-12-04'), sansMeta('2026-12-05'), sansMeta('2026-12-06'), epl9, ligaMx, mls]);
  assert.deepEqual(lire(null), lire());
});

// =====================================================================================================================
// Lot D-2b (14/12/2026) : l'écran, par le contrôleur (B20) — AJOUTÉS, écrits sans être lancés, comme les autres.
// Le contrôleur reçoit TOUJOURS la provenance de la base de l'essai (`provenance`) : jamais la base par défaut.
// =====================================================================================================================

/** La réponse de l'écran pour une table : celle de standingsService (« fotmob » en dur, date la plus récente), puis le contrôleur. */
async function reponseDuControleur(db, league, nom) {
  const { officialStandings } = await import('../src/data/db/matchStatsRead.js');
  const { provenanceDeLaTableMontree } = await import('../src/api/controllers/standings.controller.js');
  const off = officialStandings(league, { season: S, database: db });
  // Comme getStandingsByLeagueLabel (standingsService.js) : la table choisie, la date et la source de la compétition.
  const montree = { leagueName: league, season: off.season, seasonLabel: off.seasonLabel, source: 'fotmob', official: true, fetchedAt: off.fetchedAt, table: nom, tables: off.tables.map((t) => t.name), rows: off.tables.find((t) => t.name === nom)?.rows ?? [] };
  const provenance = (cle) => M.provenanceDesClassements(cle, { database: db });
  return { off, reponse: { ...montree, ...provenanceDeLaTableMontree(montree, league, { provenance }) } };
}

essai('T83. La provenance de la table MONTRÉE, par le contrôleur : deux tables de (MLS, 2026) à deux dates, l’une écrite par D → chacune sa source et SA date (jamais « fotmob » partout, jamais la date la plus récente de la compétition)', async () => {
  const { pathToFileURL } = await import('node:url');
  const { phraseDeProvenance } = await import(pathToFileURL(path.join(CODE, 'ui', 'src', 'utils', 'provenanceClassement.js')).href);
  const db = nouvelleBase('t83');
  poserMls(db);
  const pm = planDuMagasin(db, 'MLS', avecVues(reponse('104')));
  assert.equal(pm.issue, 'ecrite', lisible(pm));
  assert.deepEqual(ecrire(db, pm.plan), { refus: null, ecrites: 2, ordres: 0, verifiees: 0 });
  // « Eastern », écrite par D : 365Scores, la date de D.
  const est = await reponseDuControleur(db, 'MLS', 'Eastern');
  assert.equal(est.off.source, 'fotmob', 'la lecture des tables dit « fotmob » en dur (matchStatsRead.js)');
  assert.equal(est.off.fetchedAt, D1, 'la date la plus récente de la compétition : celle de D');
  assert.deepEqual([est.reponse.source, est.reponse.sourceLabel, est.reponse.fetchedAt, est.reponse.verifiedAt], ['365scores', '365Scores', D1, null]);
  // Le Shield, jamais touché par D : FotMob, SA date du 30/11 (pas celle de D, la plus récente de la compétition).
  const shield = await reponseDuControleur(db, 'MLS', 'Supporters Shield');
  assert.deepEqual([shield.reponse.source, shield.reponse.sourceLabel, shield.reponse.fetchedAt, shield.reponse.verifiedAt], ['fotmob', 'FotMob', LE_30_11, null]);
  // Les phrases de l'écran (jour de Paris).
  const phrase = (r) => phraseDeProvenance({ official: r.official, sourceLabel: r.sourceLabel, seasonLabel: r.seasonLabel, fetchedAt: r.fetchedAt, verifiedAt: r.verifiedAt });
  const saison = est.reponse.seasonLabel ? ` — saison ${est.reponse.seasonLabel}` : '';
  assert.equal(phrase(est.reponse), `Classement officiel (365Scores)${saison}, relevé le 10/12/2026`);
  assert.equal(phrase(shield.reponse), `Classement officiel (FotMob)${saison}, relevé le 30/11/2026`);
});

essai('T131. Base SANS la table des marques, par le contrôleur : « FotMob », à la date de CETTE table (deux tables, deux dates) ; une provenance en erreur ou une table absente → ni source ni date', async () => {
  const db = nouvelleBase('t131');
  const LE_29_11 = '2026-11-29T22:00:00.000Z';
  poserTable(db, { league: 'Liga MX', tableName: 'Clausura', ord: 0, fetchedAt: LE_29_11, rows: [{ rank: 1, teamName: 'Toluca' }], fotmobLeagueId: 230 });
  poserTable(db, { league: 'Liga MX', tableName: 'Apertura', ord: 1, rows: [{ rank: 1, teamName: 'Toluca' }], fotmobLeagueId: 230 });
  db.exec('DROP TABLE standings_official_sources'); // FABRIQUÉ : la base d'avant D (jamais ouverte en écriture depuis)
  const cl = await reponseDuControleur(db, 'Liga MX', 'Clausura');
  assert.equal(cl.off.fetchedAt, LE_30_11, 'la date la plus récente de la compétition : celle de l’Apertura');
  assert.deepEqual([cl.reponse.source, cl.reponse.sourceLabel, cl.reponse.fetchedAt, cl.reponse.verifiedAt], ['fotmob', 'FotMob', LE_29_11, null]);
  const ap = await reponseDuControleur(db, 'Liga MX', 'Apertura');
  assert.deepEqual([ap.reponse.source, ap.reponse.fetchedAt], ['fotmob', LE_30_11]);
  // Jumeaux : une provenance qui lève (base verrouillée…) ou une table absente (une course) → ni source ni date.
  const { provenanceDeLaTableMontree } = await import('../src/api/controllers/standings.controller.js');
  const montree = { official: true, season: S, table: 'Clausura' };
  const enErreur = () => {
    throw new Error('SQLITE_BUSY: database is locked');
  };
  const rien = { source: null, sourceLabel: null, fetchedAt: null, verifiedAt: null };
  assert.deepEqual(provenanceDeLaTableMontree(montree, 'Liga MX', { provenance: enErreur }), rien);
  assert.deepEqual(provenanceDeLaTableMontree({ ...montree, table: 'Inconnue' }, 'Liga MX', { provenance: (cle) => M.provenanceDesClassements(cle, { database: db }) }), rien);
});
