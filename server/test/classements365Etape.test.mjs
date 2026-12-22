/**
 * Lot D-2a (14/12/2026), conception D v2 § 1 et § 6.2, additif v3 (A6, A9, A10, A12, A14, B17, B18) — l'étape
 * « Classements officiels (365Scores) » (lancerClassements365, etapes365.js), SANS BASE : client 365Scores et magasin des
 * classements FABRIQUÉS (`deps.classements365`, `deps.clubDe365`) ; l'état de la passe (`ctx.passe365`) est posé à la
 * main avec le VRAI budget et le VRAI client de la passe (creerBudget365, clientDeLaPasse365), comme
 * statistiques365Etape.test.mjs. Aucun fichier écrit, aucun réseau, aucune base.
 *   node --test server/test/classements365Etape.test.mjs        (depuis le dossier du code de la piste p-365)
 * Les réponses 365Scores sont les extraits RÉELS de fixtures/classements365/ (lot D-1 ; le contrôle de recopie est refait
 * au chargement) ; tout ce que l'essai retouche ou invente est dit « FABRIQUÉ » : les tables du magasin (la traduction de
 * la réponse, avec ou sans retouche), l'annuaire, les vues domicile et extérieur, les erreurs du client, les matchs.
 * Témoins : T17d, T18, T19, T20a (avec l'égalité orphelineMs = ORPHELINE_MS demandée par l'additif § 3), T20b, T20c, T22,
 * T28, T51, T52, T54, T55, T56, T57, T58, T59, T60, T62, T63b, T64, T65 (R), T66 (R), T69, T70, T81.
 * Lot D-2a-b (corrections de la relecture Fable) : T101 à T116 (constats A, B, D, E, F, G, I, L), à la fin du fichier.
 * Lot D-2c (corrections de la relecture Fable du lot D-2b) : T156 (constats U et X), T157 (constat Y a), à la fin du fichier.
 * Lot D-2d (corrections de la relecture Fable du lot D-2c) : T173 (W), T174 (X), T175 (Y), T176 (AB), T177 (AC), à la fin
 * du fichier ; `passer` note en plus les issues écrites par chaque passe (ISSUES_VUES, pour T176).
 * Lot D-2e (corrections de la relecture Fable du lot D-2d) : T194 (constat T), à la fin du fichier ; attendus du jumeau de
 * T173 changés (magasin vide sans alerte d'avant : « warn » et la phrase « Aucune compétition suivie : rien lu »).
 * Lot D-2f (constat V de la relecture Fable du lot D-2d, constat I de celle du lot D-2e) : T199 et T200 (V : une erreur
 * inconnue du client = échec de LA compétition, ses requêtes comptées), à la fin du fichier ; T62 RÉÉCRIT (le filet
 * sansPerteSurException365 vu par une exception HORS du client : la liste du magasin qui lève) ; titre de T173 mis à jour
 * (constat I : son jumeau attend « warn » et la phrase de T).
 * Lot D-2g (constats f-B, f-L et f-M de la relecture Fable du lot D-2f) : T206 (f-B : une Erreur365 connue remet « deux de
 * suite » à zéro, une compétition sautée sans appel non), T207 (f-L : un appel à cheval sur minuit UTC compté sur les deux
 * jours), T208 (f-M : jumeau de T62, l'exception hors du client APRÈS une compétition écrite ; `passerEnRetouchant`),
 * T209 (f-M : les deux cas mêlés, base puis client, client puis base), à la fin du fichier. Aucun attendu existant changé.
 * Lot D-2h (constats g-A et g-E de la relecture Fable du lot D-2g ; règle prudente du § 1 de la consigne D-2h, à la place
 * de f-B) : « deux compétitions en erreur, SANS RÉUSSITE entre elles » arrêtent D pour la passe ; une Erreur365 connue (de
 * la générale ou d'une vue) ne remet plus la série à zéro, seule une réussite le fait (toutes les demandes ont répondu, le
 * passage au magasin a fini sans lever, quelle qu'en soit l'issue, refusée comprise). T206 RÉÉCRIT (bogue, Erreur365 connue
 * dont la panne seule, bogue → arrêt « inattendue » à la 3e, la 4e laissée avec la cause de l'arrêt ; son jumeau du mémo
 * gardé) ; T210 (base, introuvable, base → « magasin »), T211 (bogue, vue domicile en Erreur365 connue, bogue →
 * « inattendue »), T212 (base, refusée, base → aucun arrêt), à la fin du fichier. Attendus changés (textes de la règle) :
 * le détail des arrêts de T200, T206 (jumeau du mémo) et T209 (« Deux compétitions en erreur, sans réussite entre elles
 * (la dernière : … ») et la cause de la ligne « pas-relu » de T200 (« erreurs inattendues, sans réussite entre elles »).
 * Lot D-3 (constats h-A, h-B, h-C de la relecture Fable du lot D-2h ; textes f-4 du § 1 de la consigne D-3) : T214 (h-A :
 * base, X, base → aucun arrêt, pour X = en cours, table changée, retard-365 : toute réussite remet la série à zéro) et T215
 * (f-4 : la cause « pas-relu » d'une ligne « echec » venue du client, « réponse inattendue de 365Scores pour cette
 * compétition » ; l'arrêt « magasin » dit « la dernière des deux erreurs venait de la base », et « la première venait de
 * 365Scores » quand c'est le cas), à la fin du fichier ; trois jumeaux de plus dans T211 (h-B : une VUE en bogue, puis le
 * plan avec les vues qui lève, comme SECOND échec de la série) et son titre complété. Attendus changés (f-4) : le détail
 * de l'arrêt « magasin » (`detailDeuxEnErreur`, donc T210 et le jumeau de T212 ; le second cas de T209). Titre de T200 : la
 * règle prudente (h-C).
 * Règles : le nom de chaque essai commence par son numéro ; un témoin de refus (R) vérifie le motif exact, que rien n'est
 * écrit (le magasin FABRIQUÉ égal à l'octet) et son jumeau positif ; un témoin d'absence a un jumeau qui agit (B17).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creerEtapes365, creerBudget365, clientDeLaPasse365, COUT_MAX_365, TYPES_C_E1_365, RAISON_FOTMOB_OUVERT } from '../src/data/sources365/etapes365.js';
import { Erreur365 } from '../src/data/sources365/client365.js';
import { CLASSEMENTS_365_EN_SERVICE, PLAFONDS_CLASSEMENTS_365, DELAIS_CLASSEMENTS_365, zoneDe365 } from '../src/data/sources365/classements365.js';
// [Lot D-6a (21/12/2026) : ajout] L'interrupteur de la règle (f), pour T270 (jamais comparé à une valeur fixe).
import { ARBITRAGE_365_EN_SERVICE } from '../src/data/sources365/classements365.js';
import { COMPETITIONS_365, competitionDuMagasin } from '../src/data/sources365/competitions365.js';
import { hasStandings, isCup } from '../src/data/providers/leagueCups.js';
import { ORPHELINE_MS } from '../src/data/simulation/reglages.js';
import { __essais as interrupteur } from '../src/data/sources365/interrupteur.js';

const ICI = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(ICI, 'fixtures', 'classements365');
const H = 3_600_000;
const iso = (t) => new Date(t).toISOString();
const copie = (x) => (x === undefined ? undefined : structuredClone(x));
const sha1 = (t) => createHash('sha1').update(t).digest('hex');
const jourUtc = (t) => iso(t).slice(0, 10);
const instant = (q) => (typeof q === 'string' ? Date.parse(q) : q);

// « Maintenant » de la plupart des essais : jeudi 10/12/2026 à 0 h 30 de Paris (la passe de nuit), comme le lot D-1.
const T0 = Date.parse('2026-12-09T23:30:00.000Z');
// Le dernier relevé de FotMob : toutes les tables du magasin FABRIQUÉ datent de là (avant le mardi 08/12 : sans détails,
// la première passe les relit toutes au titre du relevé du mardi).
const LE_30_11 = '2026-11-30T22:30:43.329Z';

// ---------------------------------------------------------------------------------------------------------------------
// Les réponses 365Scores (RÉELLES, extraits réduits du lot D-1)
// ---------------------------------------------------------------------------------------------------------------------

const FIXTURES_LUES = new Map();
function lireFixture(nom) {
  if (!FIXTURES_LUES.has(nom)) {
    const f = JSON.parse(readFileSync(join(FIXTURES, `${nom}.json`), 'utf8'));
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

/** FABRIQUÉ : une réponse rendue pour une autre compétition (tous ses competitionId remplacés par `id`). */
function pourLaLigue(rep, id) {
  const r = copie(rep);
  const s = r.standings[0];
  const ancien = s.competitionId;
  const changer = (x) => {
    if (x && x.competitionId === ancien) x.competitionId = id;
  };
  s.competitionId = id;
  for (const row of s.rows) {
    changer(row.nextMatch);
    for (const m of row.detailedRecentForm ?? []) changer(m);
  }
  for (const g of r.games ?? []) changer(g);
  return r;
}
const eplPour = (id) => pourLaLigue(epl(), id);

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
// L'annuaire et le magasin (FABRIQUÉS)
// ---------------------------------------------------------------------------------------------------------------------

/** FABRIQUÉ : l'annuaire (à la place de clubDe365) : tout identifiant entier positif est connu, « fotmob-(id + 900000) ». */
const tid = (id) => `fotmob-${Number(id) + 900000}`;
const clubDe = (id) => (Number.isInteger(Number(id)) && Number(id) > 0 ? { teamId: tid(id), nomFotmob: `Annuaire ${id}` } : null);

/** FABRIQUÉ : la ligne du magasin (forme de mapTable) d'une rangée 365 : mêmes chiffres, zone traduite par zoneDe365. */
function ligneMagasin(r, rep, league, { deduction = null, vues = true } = {}) {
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
    deduction,
    description: zoneDe365(mot, league).mot,
    home: vues ? dom : null,
    away: vues ? ext : null
  };
}

/** FABRIQUÉ : une table du magasin, forme de lireTablesPourClassements365 : { season, tableName, ord, fetchedAt, rowsTexte, sha1 }. */
function tableDe(rep, { league, tableName, season = 2026, ord = 0, fetchedAt = LE_30_11, groupe = 'tous', deductions = {}, vues = true, retouche } = {}) {
  const lignes = rep.standings[0].rows
    .filter((r) => groupe === 'tous' || r.groupNum === groupe)
    .map((r) => ligneMagasin(r, rep, league, { deduction: deductions[r.competitor.id] ?? null, vues }));
  if (retouche) retouche(lignes);
  const rowsTexte = JSON.stringify(lignes);
  return { season, tableName, ord, fetchedAt, rowsTexte, sha1: sha1(rowsTexte) };
}

/** FABRIQUÉ : le premier club de la table gardée a un match de moins (une victoire, 3 points, un but) : une écriture est due. */
const unMatchDeMoins = (i) => (ls) => {
  const l = ls[i];
  l.played -= 1;
  l.won -= 1;
  l.points -= 3;
  l.goalsFor -= 1;
  l.goalDiff -= 1;
};

const id365De = (league) => competitionDuMagasin(league).ids365[0];
/** FABRIQUÉ : la table « Premier League » d'une compétition (l'EPL rendue pour elle), avec un match de moins par défaut. */
const tableEplPour = (league, { change = true, fetchedAt = LE_30_11 } = {}) => tableDe(eplPour(id365De(league)), { league, tableName: 'Premier League', fetchedAt, retouche: change ? unMatchDeMoins(0) : undefined });
const ligueEpl = (league, o) => ({ tables: [tableEplPour(league, o)], marques: [] });
const liguesEpl = (noms, o) => Object.fromEntries(noms.map((L) => [L, ligueEpl(L, o)]));

/** FABRIQUÉ : un match à score du magasin (forme de matchsRecentsPourClassements365 : { league, date, meta }). */
const matchDe = (league, kickoff, date = kickoff.slice(0, 10)) => ({ league, date, meta: { kickoff, round: '16', leagueKey: `${league}|essai` } });

/** FABRIQUÉ : une erreur du client (une Erreur365 « avec requête » compte dans la santé du jour, comme le vrai client). */
const erreur = (nature, statut = null) => new Erreur365(nature, `essai : ${nature}${statut ? ` (HTTP ${statut})` : ''}`, { type: 'classement', statut });

/**
 * Le monde d'une suite de passes. `ligues` = { [league]: { tables, marques } } (le magasin des classements) ; `matchs` =
 * les matchs à score du magasin ; `repondre(appel, m)` rend la réponse d'un appel { quoi: 'generale' | 'vue', id, type }
 * (un objet), une erreur (levée telle quelle), ou undefined (la réponse par défaut : `reponses[id]()`, sinon l'EPL rendue
 * pour la compétition, avec ses deux vues). Le client compte ses requêtes par jour UTC dans sa santé
 * (parJour[jour].parType.classement), comme le vrai ; il ne se ferme JAMAIS seul et ne note pas `derniereErreur` (posée à
 * la main par T58). Le magasin applique le plan comme l'écrivain (porte, tables, ordres, marques).
 */
function monde({ ligues = {}, matchs = [], reponses = {}, details = null, faitsDuJour = 0, requetesDuJourAuDebut = 0, derniereErreur = null, jours = {} } = {}) {
  const m = {
    t: T0, debutPasse: null, horloge: null, ligues: copie(ligues), matchs: copie(matchs), reponses, repondre: null,
    details: details ? { classements365: copie(details) } : {}, alertes: {}, appels: [], tousLesAppels: [], ecritures: [],
    parJour: { [jourUtc(T0)]: { classement: faitsDuJour } }, derniereErreur, jours, requetesDuJourAuDebut
  };
  const compter = () => {
    const d = (m.parJour[jourUtc(m.t)] ??= {});
    d.classement = (d.classement ?? 0) + 1;
  };
  const appeler = async (appel) => {
    m.appels.push(appel);
    m.tousLesAppels.push({ ...appel, le: iso(m.t) });
    let v = m.repondre ? m.repondre(appel, m) : undefined;
    if (v === undefined) {
      const rep = m.reponses[appel.id] ? m.reponses[appel.id]() : avecVues(eplPour(appel.id));
      v = appel.quoi === 'generale' ? rep.generale : appel.type === 2 ? rep.domicile : rep.exterieur;
    }
    if (v instanceof Erreur365) {
      if (!v.sansRequete) compter();
      v.requetes = v.sansRequete ? 0 : 1;
      throw v;
    }
    if (v instanceof Error) throw v;
    compter();
    return { competitionId: appel.id, ...(appel.quoi === 'vue' ? { type: appel.type } : {}), url: `essai/${appel.id}/${appel.type ?? 1}`, requetes: 1, donnees: copie(v) };
  };
  m.client = {
    classement: (id) => appeler({ quoi: 'generale', id: Number(id), type: null }),
    classementVue: (id, type) => appeler({ quoi: 'vue', id: Number(id), type }),
    etat: () => ({ jourUtc: jourUtc(m.t), ferme: null }),
    sante: () => ({ parJour: Object.fromEntries(Object.entries(m.parJour).map(([j, pt]) => [j, { parType: { ...pt } }])), derniereErreur: m.derniereErreur })
  };
  const marquer = (L, saison, tableName, marque, fetchedAt, verifieLe) => {
    L.marques = (L.marques ?? []).filter((x) => !(x.season === saison && x.table_name === tableName));
    L.marques.push({ league: marque.league ?? null, season: saison, table_name: tableName, ...marque, fetched_at: fetchedAt, verifie_le: verifieLe });
  };
  m.magasin = {
    liste: () => Object.entries(m.ligues).map(([league, L]) => ({ league, saisons: [...new Set(L.tables.map((t) => t.season))].sort((a, b) => a - b) })),
    tables: (league) => ({ tables: copie(m.ligues[league]?.tables ?? []), marques: copie(m.ligues[league]?.marques ?? []) }),
    // D-2a-b (L) : `ligues` (les compétitions suivies), quand l'étape les donne, restreint la lecture comme la vraie requête.
    matchs: ({ depuis, avant, ligues }) => m.matchs.filter((x) => x.date >= depuis && x.date < avant && (!Array.isArray(ligues) || ligues.includes(x.league))).map(copie),
    ecrire(plan, { maintenant } = {}) {
      m.ecritures.push({ plan: copie(plan), maintenant });
      const L = m.ligues[plan.league];
      const trouver = (nom) => L.tables.find((t) => t.season === plan.season && t.tableName === nom);
      for (const e of [...plan.ecritures, ...plan.ordres, ...plan.verifiees]) {
        const t = trouver(e.tableName);
        if (e.avant && (!t || t.fetchedAt !== e.avant.fetchedAt || (e.avant.sha1 && t.sha1 !== e.avant.sha1) || t.ord !== e.avant.ord)) {
          return { refus: { motif: 'table-changee', detail: `« ${e.tableName} » a changé depuis la lecture (essai)` }, ecrites: 0, ordres: 0, verifiees: 0 };
        }
      }
      for (const e of plan.ecritures) {
        const t = trouver(e.tableName);
        const neuve = { season: plan.season, tableName: e.tableName, ord: e.ord, fetchedAt: maintenant, rowsTexte: e.rowsTexte, sha1: sha1(e.rowsTexte) };
        if (t) Object.assign(t, neuve);
        else L.tables.push(neuve);
        marquer(L, plan.season, e.tableName, { ...e.marque, league: plan.league }, maintenant, null);
      }
      for (const o of plan.ordres) trouver(o.tableName).ord = o.ord;
      for (const v of plan.verifiees) marquer(L, plan.season, v.tableName, { ...v.marque, league: plan.league }, trouver(v.tableName).fetchedAt, maintenant);
      return { refus: null, ecrites: plan.ecritures.length, ordres: plan.ordres.length, verifiees: plan.verifiees.length };
    }
  };
  m.deps = { maintenant: () => (m.horloge ? m.horloge() : m.t), classements365: async () => m.magasin, clubDe365: clubDe };
  return m;
}

/** L'état de la passe posé à la main (budget et client de la passe RÉELS), et le contexte de runOnce. */
function contexteDePasse(m) {
  const budget = creerBudget365({ premiere: false, requetesDuJourAuDebut: m.requetesDuJourAuDebut });
  const p = { id: iso(m.debutPasse ?? m.t), brut: m.client, budget, client: clientDeLaPasse365(m.client, budget), database: { essai: true } };
  p.pret = Promise.resolve(p);
  const jours365 = new Map(Object.entries(m.jours).map(([d, games]) => [d, Promise.resolve({ date: d, ok: true, games, enEchec: null })]));
  const ctx = { reason: 'essai', passe365: p, jours365, derniere: () => null, derniersDetails: (k) => (m.details[k] === undefined ? null : copie(m.details[k])) };
  return { ctx, p };
}

/**
 * Lot D-2d (constat AB) : toutes les issues ÉCRITES par l'étape dans les passes de ce fichier (`faites[L].issue` et
 * `lus[L].issue`) ; T176 vérifie qu'elles sont toutes dans la liste figée du serveur (ISSUES_ECRITES_CLASSEMENTS_365).
 * Ajout à `passer` sans effet sur les essais (une lecture des détails rendus).
 */
const ISSUES_VUES = new Set();
function noterLesIssues(details) {
  for (const f of Object.values(details?.faites ?? {})) if (f && typeof f.issue === 'string') ISSUES_VUES.add(f.issue);
  for (const v of Object.values(details?.lus ?? {})) if (v && typeof v.issue === 'string') ISSUES_VUES.add(v.issue);
}

/** Une passe : l'étape classements365 seule (due), à l'instant `quand` ; ses détails et son alerte gardés comme runOnce. */
async function passer(m, quand = m.t) {
  m.t = instant(quand);
  m.appels = [];
  const { ctx } = contexteDePasse(m);
  m.debutPasse = null;
  const etape = creerEtapes365(m.deps).find((e) => e.key === 'classements365');
  assert.ok(etape, 'l’étape classements365 existe');
  assert.equal(etape.due(ctx), true);
  const r = await etape.run(ctx);
  noterLesIssues(r.details); // lot D-2d (constat AB)
  m.details.classements365 = copie(r.details);
  if (r.alert !== undefined) m.alertes[r.alert.key] = copie(r.alert.value);
  return r;
}

/** Les appels de la passe : 7 pour une générale, « 7/2 » et « 7/3 » pour les vues. */
const appels = (m) => m.appels.map((a) => (a.quoi === 'generale' ? a.id : `${a.id}/${a.type}`));
const generales = (m) => m.appels.filter((a) => a.quoi === 'generale').map((a) => a.id);
const ecritesDe = (m) => m.ecritures.filter((e) => e.plan.ecritures.length > 0).map((e) => e.plan.league);
const lignesDeLAlerte = (r) => (r.alert?.value?.lignes ?? []).map((l) => [l.league, l.motif]);

const TROIS = ['Championship', 'EPL', 'Serie B - Italy']; // 1, 7, 18 : l'ordre de lecture du relevé du mardi (par nom)
const QUATRE = ['Championship', 'EPL', 'Serie A - Italy', 'Serie B - Italy']; // 1, 7, 17, 18

// =====================================================================================================================
// 7.5 L'étape
// =====================================================================================================================

test('T17d. Générale propre, match en cours dans la vue type=2 seulement : 3 appels, rien d’écrit, L pas lue, une relecture « en direct » comptée (jumeau : sans match en cours, écrite)', async () => {
  const m = monde({ ligues: liguesEpl(['EPL']) });
  m.repondre = (a) => {
    if (a.quoi !== 'vue' || a.type !== 2) return undefined;
    const v = vuesDe(epl()).domicile;
    v.games = [{ competitionId: 7, seasonNum: 132, stageNum: 1, startTime: '2026-12-09T22:00:00+00:00', statusGroup: 3 }]; // FABRIQUÉ
    return v;
  };
  const avant = copie(m.ligues);
  const r = await passer(m);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.equal(m.ecritures.length, 0, 'rien d’écrit');
  assert.deepEqual(m.ligues, avant);
  assert.equal(r.details.faites.EPL.issue, 'en-cours');
  assert.equal(r.details.faites.EPL.lue, false);
  assert.equal(r.details.lus.EPL, undefined, 'L pas lue : lus[L] n’avance pas');
  assert.deepEqual(r.details.relusEnDirect.EPL, { jour: '2026-12-10', n: 1 });
  // Jumeau : sans match en cours, écrite.
  const j = monde({ ligues: liguesEpl(['EPL']) });
  const rj = await passer(j);
  assert.deepEqual(appels(j), [7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(j), ['EPL']);
  assert.equal(rj.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(rj.details.lus.EPL, { le: iso(T0), issue: 'ecrite', phaseFinie: false });
});

test('T18. 401, 403, 429 sur la 3e compétition (faux client qui ne se ferme pas seul) : plus aucun appel avant la fin de l’arrêt du jour (refus à 23 h 40 → 5 h 40 ; refus à 0 h 30 → minuit), rien d’écrit pour elle', async () => {
  for (const [statut, nature] of [[401, 'acces-refuse'], [403, 'acces-refuse'], [429, 'limite']]) {
    const m = monde({ ligues: liguesEpl(TROIS) });
    m.repondre = (a) => (a.id === 18 ? erreur(nature, statut) : undefined);
    const r = await passer(m, '2026-12-12T22:40:00.000Z'); // samedi 12/12, 23 h 40 à Paris
    assert.deepEqual(appels(m), [1, '1/2', '1/3', 7, '7/2', '7/3', 18], `${statut} : plus aucun appel après le refus`);
    assert.deepEqual(ecritesDe(m), ['Championship', 'EPL'], `${statut} : rien d’écrit pour la compétition du refus`);
    assert.equal(r.details.faites['Serie B - Italy'].lue, false);
    assert.deepEqual(r.details.arretDuJour, { jour: '2026-12-12', nature, statut, le: '2026-12-12T22:40:00.000Z', jusqua: '2026-12-13T04:40:00.000Z' });
    assert.equal(r.status, 'warn');
    for (const quand of ['2026-12-12T23:10:00.000Z', '2026-12-13T01:50:00.000Z', '2026-12-13T04:30:00.000Z']) {
      const rq = await passer(m, quand); // 0 h 10, 2 h 50 (le vrai client serait rouvert), 5 h 30 à Paris
      assert.deepEqual(appels(m), [], `${statut} : aucun appel à ${quand}`);
      assert.equal(rq.details.arret?.raison, 'arret-du-jour');
    }
    await passer(m, '2026-12-13T04:45:00.000Z'); // 5 h 45 à Paris : après jusqua
    assert.deepEqual(generales(m), [18], `${statut} : la compétition du refus est relue après 5 h 40`);
  }
  // Refus à 0 h 30 de Paris : rien jusqu'à minuit (pas seulement 6 h).
  const m = monde({ ligues: liguesEpl(TROIS) });
  let refuser = true;
  m.repondre = (a) => (refuser && a.id === 1 ? erreur('acces-refuse', 403) : undefined);
  const r = await passer(m, '2026-12-12T23:30:00.000Z'); // dimanche 13/12, 0 h 30 à Paris
  assert.deepEqual(appels(m), [1]);
  assert.equal(r.details.arretDuJour.jusqua, '2026-12-13T23:00:00.000Z');
  refuser = false;
  for (const quand of ['2026-12-13T05:40:00.000Z', '2026-12-13T22:50:00.000Z']) {
    await passer(m, quand); // 6 h 40 et 23 h 50 à Paris
    assert.deepEqual(appels(m), [], `aucun appel à ${quand}`);
  }
  await passer(m, '2026-12-13T23:10:00.000Z'); // lundi 14/12, 0 h 10 à Paris
  assert.deepEqual(generales(m), [1, 7, 18]);
});

test('T19. Deux pannes (5xx) de suite : arrêt de D pour la passe, pas de 3e requête (jumeaux : les 2 requêtes faites ; panne, réponse, panne → D continue)', async () => {
  const m = monde({ ligues: liguesEpl(TROIS) });
  m.repondre = (a) => (a.id === 1 || a.id === 7 ? erreur('serveur', 503) : undefined);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, 7], 'les 2 requêtes faites, pas de 3e');
  assert.equal(r.details.arret?.raison, 'pannes');
  assert.equal(r.details.arret?.nature, 'pannes');
  assert.equal(m.ecritures.length, 0);
  assert.equal(r.status, 'warn');
  assert.equal(r.details.arretDuJour, null, 'une panne n’arrête pas D pour le jour');
  // Jumeau : panne, réponse, panne → la 4e compétition est demandée.
  const j = monde({ ligues: liguesEpl(QUATRE) });
  j.repondre = (a) => (a.quoi === 'generale' && (a.id === 1 || a.id === 17) ? erreur('serveur', 500) : undefined);
  const rj = await passer(j);
  assert.deepEqual(generales(j), [1, 7, 17, 18]);
  assert.deepEqual(ecritesDe(j), ['EPL', 'Serie B - Italy']);
  assert.equal(rj.details.arret, null);
});

test('T20a. Réserve de 6 au budget partagé : 5 restantes → aucun appel (arrêt « budget ») ; 6 → la compétition lue avec ses vues ; coût « classement » 2 et garde du client de la passe ; orphelineMs = ORPHELINE_MS', async () => {
  assert.deepEqual({ ...COUT_MAX_365 }, { jour: 4, feuille: 2, calendrier: 10, statistiques: 2, classement: 2 });
  assert.deepEqual([...TYPES_C_E1_365], ['jour', 'calendrier', 'feuille'], 'les classements ne comptent pas dans C + E1');
  assert.equal(PLAFONDS_CLASSEMENTS_365.reserve, 6);
  assert.equal(DELAIS_CLASSEMENTS_365.orphelineMs, ORPHELINE_MS, 'le seuil de D est celui de la simulation (reglages.js)');
  // La garde du client de la passe : 1 requête restante < 2 → « budget », sans appel ; 4 restantes → les deux passent.
  const vus = [];
  const faux = {
    classement: async (id) => (vus.push(id), { requetes: 1 }),
    classementVue: async (id, type) => (vus.push(`${id}/${type}`), { requetes: 1 }),
    etat: () => ({}),
    sante: () => ({})
  };
  const serre = clientDeLaPasse365(faux, creerBudget365({ requetesDuJourAuDebut: 1199 }));
  await assert.rejects(serre.classement(7), (e) => e instanceof Erreur365 && e.nature === 'budget');
  await assert.rejects(serre.classementVue(7, 2), (e) => e instanceof Erreur365 && e.nature === 'budget');
  assert.deepEqual(vus, []);
  const large = clientDeLaPasse365(faux, creerBudget365({ requetesDuJourAuDebut: 1196 }));
  await large.classement(7);
  await large.classementVue(7, 3);
  assert.deepEqual(vus, [7, '7/3']);
  // 5 restantes (1 200 − 1 195) : aucun appel.
  const cinq = monde({ ligues: liguesEpl(['EPL']), requetesDuJourAuDebut: 1195 });
  const r5 = await passer(cinq);
  assert.deepEqual(appels(cinq), []);
  assert.equal(r5.details.arret?.raison, 'budget');
  // 6 restantes : la générale et ses deux vues.
  const six = monde({ ligues: liguesEpl(['EPL']), requetesDuJourAuDebut: 1194 });
  const r6 = await passer(six);
  assert.deepEqual(appels(six), [7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(six), ['EPL']);
  assert.equal(r6.details.requetes, 3);
});

test('T20b. Plafond de passe de D (60, réserve 6) : 21 compétitions à lire → 19 lues, 57 requêtes, les 2 dernières laissées (jumeau : les 19 premières écrites)', async () => {
  const noms = COMPETITIONS_365.filter((c) => hasStandings(c.league) && !isCup(c.league)).slice(0, 21).map((c) => c.league);
  assert.equal(noms.length, 21);
  const m = monde({ ligues: liguesEpl(noms) });
  const r = await passer(m);
  const ordre = [...noms].sort();
  assert.equal(r.details.aLire.length, 21);
  assert.deepEqual(r.details.aLire.map((a) => a.league), ordre, 'le relevé du mardi, par nom');
  assert.equal(m.appels.length, 57);
  assert.equal(r.details.requetes, 57);
  assert.deepEqual(ecritesDe(m), ordre.slice(0, 19));
  assert.equal(r.details.arret?.raison, 'plafond-passe');
  assert.deepEqual(r.details.reste, ordre.slice(19));
});

test('T20c. Plafond du jour (210, réserve 6, lu dans la santé du client, détails perdus) : 204 → une compétition ; 205 → rien (T61 fondu)', async () => {
  const a = monde({ ligues: liguesEpl(TROIS), faitsDuJour: 204 });
  const ra = await passer(a);
  assert.deepEqual(appels(a), [1, '1/2', '1/3']);
  assert.equal(ra.details.arret?.raison, 'plafond-jour');
  assert.equal(ra.details.faitsAuDebut, 204);
  assert.equal(ra.details.faitsDuJour, 207);
  const b = monde({ ligues: liguesEpl(TROIS), faitsDuJour: 205 });
  const rb = await passer(b);
  assert.deepEqual(appels(b), []);
  assert.equal(rb.details.arret?.raison, 'plafond-jour');
});

test('T22. FotMob ouvert (interrupteur forcé) : l’étape n’est pas due, raison dite (jumeau : FotMob fermé, dépendance présente → due)', () => {
  const m = monde({ ligues: liguesEpl(['EPL']) });
  const etape = () => creerEtapes365(m.deps).find((e) => e.key === 'classements365');
  assert.equal(etape().due({}), true);
  interrupteur.forcer('fotmob');
  try {
    assert.equal(etape().due({}), false);
    assert.equal(etape().pourquoiPasDue({}), RAISON_FOTMOB_OUVERT);
  } finally {
    interrupteur.remettre();
  }
  assert.equal(etape().due({}), true);
});

test('T28. C1 et C3 : seuls 572 et 573 (le premier identifiant) sont demandés, jamais 332 ni 596 (jumeau : 572 et 573 demandées)', async () => {
  const m = monde({ ligues: liguesEpl(['UEFA Champions League', 'UEFA Europa League']) });
  await passer(m);
  const ids = new Set(m.appels.map((a) => a.id));
  assert.ok(ids.has(572) && ids.has(573), `demandées : ${[...ids].join(', ')}`);
  assert.ok(!ids.has(332) && !ids.has(596), `demandées : ${[...ids].join(', ')}`);
});

test('T51. L lue à la passe de nuit, rien de neuf ensuite : aucune requête pour L à la passe suivante', async () => {
  const m = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-12-09T20:00:00.000Z')], details: { lus: { EPL: { le: '2026-12-08T12:00:00.000Z', issue: 'ecrite', phaseFinie: false } } } });
  const r1 = await passer(m);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.equal(r1.details.aLire[0].pourquoi, 'nuit');
  assert.deepEqual(ecritesDe(m), ['EPL']);
  await passer(m, T0 + 3 * H);
  assert.deepEqual(appels(m), [], 'rien de neuf : aucune requête');
});

test('T52. Le lendemain, L a un nouveau match : une requête (jumeau de T51)', async () => {
  const m = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-12-09T20:00:00.000Z')], details: { lus: { EPL: { le: '2026-12-08T12:00:00.000Z', issue: 'ecrite', phaseFinie: false } } } });
  await passer(m);
  await passer(m, T0 + 3 * H);
  assert.deepEqual(appels(m), []);
  m.matchs.push(matchDe('EPL', '2026-12-10T19:45:00.000Z')); // FABRIQUÉ
  const r = await passer(m, '2026-12-10T23:30:00.000Z'); // vendredi 11/12, 0 h 30 à Paris
  assert.deepEqual(generales(m), [7]);
  assert.equal(r.details.aLire[0].plusVieux, '2026-12-10T19:45:00.000Z');
});

test('T54. Le relevé du mardi jugé UNE fois, quand D commence, à l’heure de Paris : passe partie à 7 h 55, D à 8 h 05 → relevé ; D à 7 h 59 → rien, même si l’horloge passe 8 h pendant D', async () => {
  const details = { lus: { EPL: { le: '2026-12-10T12:00:00.000Z', issue: 'identique', phaseFinie: false } } };
  const a = monde({ ligues: liguesEpl(['EPL']), details });
  a.debutPasse = Date.parse('2026-12-15T06:55:00.000Z'); // mardi 15/12, 7 h 55 à Paris
  const ra = await passer(a, '2026-12-15T07:05:00.000Z'); // D commence à 8 h 05
  assert.equal(ra.details.mardiRef, '2026-12-15');
  assert.equal(ra.details.aLire[0]?.pourquoi, 'mardi');
  assert.deepEqual(generales(a), [7]);
  const b = monde({ ligues: liguesEpl(['EPL']), details });
  let n = 0;
  b.horloge = () => (n++ === 0 ? Date.parse('2026-12-15T06:59:00.000Z') : Date.parse('2026-12-15T07:05:00.000Z'));
  const rb = await passer(b, '2026-12-15T06:59:00.000Z'); // D commence à 7 h 59 (passe à la main)
  assert.equal(rb.details.mardiRef, '2026-12-08');
  assert.equal(rb.details.heureParis, '07:59');
  assert.deepEqual(appels(b), []);
});

test('T55. Ordre : statistiques365 avant classements365 (4e et dernière) ; E2a ne voit pas les requêtes de D (depenseAvant 0) ; D dépense après', async () => {
  const m = monde({ ligues: liguesEpl(['EPL']) });
  const vide = () => ({ ecrits: 0, marques: 0, colonnes: 0, exclues: 0, gardees: 0, rienDeNeuf: 0, attendus: 0, xg: 0, refus: [] });
  m.deps.statistiques365 = async () => ({ liste: () => [], completer: vide, sans: () => [] }); // FABRIQUÉ : rien à lire
  const etapes = creerEtapes365(m.deps);
  assert.deepEqual(etapes.map((e) => e.key), ['calendrier365', 'resultats365', 'statistiques365', 'classements365']);
  const { ctx, p } = contexteDePasse(m);
  const sortie = {};
  for (const e of etapes.filter((x) => x.key === 'statistiques365' || x.key === 'classements365')) {
    assert.equal(e.due(ctx), true, e.key);
    sortie[e.key] = await e.run(ctx);
  }
  assert.equal(sortie.statistiques365.details.depenseAvant, 0, 'E2a passe avant D : il ne voit aucune requête de D');
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.equal(p.budget.depense.total, 3);
  assert.equal(p.budget.depense.classement, 3);
});

test('T56. deps.classements365 absent : l’étape n’est pas due, raison dite (jumeau : présent → due)', () => {
  const m = monde({ ligues: liguesEpl(['EPL']) });
  const sans = { ...m.deps };
  delete sans.classements365;
  const e = creerEtapes365(sans).find((x) => x.key === 'classements365');
  assert.equal(e.due({}), false);
  assert.equal(e.pourquoiPasDue({}), 'Magasin des classements non branché : étape sautée.');
  assert.equal(creerEtapes365(m.deps).find((x) => x.key === 'classements365').due({}), true);
});

test('T57. Débranchée (classementsEnService faux), une alerte posée avant : aucune requête, rien d’écrit, détails {} et alerte effacée (jumeau : branchée → requêtes)', async () => {
  assert.equal(CLASSEMENTS_365_EN_SERVICE, true);
  const alerte = { depuis: '2026-12-08T23:30:00.000Z', lignes: [{ league: 'EPL', motif: 'introuvable', texte: 'essai', depuis: '2026-12-08T23:30:00.000Z' }], updatedAt: '2026-12-08T23:30:00.000Z' };
  const m = monde({ ligues: liguesEpl(['EPL']), details: { lus: { EPL: { le: '2026-12-01T00:00:00.000Z', issue: 'ecrite', phaseFinie: false } }, alerte } });
  m.alertes.classements365 = alerte;
  m.deps.classementsEnService = () => false;
  const r = await passer(m);
  assert.deepEqual(appels(m), []);
  assert.equal(m.ecritures.length, 0);
  assert.deepEqual(r.details, {}, 'aucun lus gardé');
  assert.deepEqual(r.alert, { key: 'classements365', value: null });
  assert.equal(r.changed, false);
  assert.equal(r.status, 'ok');
  assert.equal(m.alertes.classements365, null);
  // Jumeau : branchée → requêtes.
  m.deps.classementsEnService = () => true;
  await passer(m, T0 + 3 * H);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
});

test('T58. Détails perdus, arrêt du jour relu dans la santé du client : refus du jour à 10 h, passe à 14 h → rien ; refus de la veille à 23 h 40, passe à 2 h 50 → rien (jumeau : refus de la veille à 14 h → requêtes)', async () => {
  const cas = [
    ['2026-12-14T09:00:00.000Z', '2026-12-14T13:00:00.000Z', []],
    ['2026-12-13T22:40:00.000Z', '2026-12-14T01:50:00.000Z', []],
    ['2026-12-13T13:00:00.000Z', '2026-12-14T01:50:00.000Z', [7, '7/2', '7/3']]
  ];
  for (const [le, quand, attendus] of cas) {
    const m = monde({ ligues: liguesEpl(['EPL']), derniereErreur: { le, type: 'classement', nature: 'acces-refuse', statut: 403, message: 'essai' } });
    const r = await passer(m, quand);
    assert.deepEqual(appels(m), attendus, `refus le ${le}, passe le ${quand}`);
    if (attendus.length === 0) {
      assert.equal(r.details.arret?.raison, 'arret-du-jour');
      assert.equal(r.details.arretDuJour?.nature, 'acces-refuse');
      assert.equal(r.details.arretDuJour?.le, le);
    } else assert.equal(r.details.arretDuJour, null);
  }
});

test('T59. Une conduite par nature (§ 1.6, A9) : illisible, refus, autre = pannes (arrêt à 2) ; introuvable = ligne, L lue (arrêt à 3) ; parametre = ligne, L lue ; vide hors saison = rien ; vide qui joue = ligne, 2 essais par jour de Paris, une requête le lendemain ; 3 « vides » de suite = arrêt', async () => {
  // a. Les pannes : arrêt à 2, L pas lue, aucune ligne.
  for (const nature of ['illisible', 'refus', 'autre']) {
    const m = monde({ ligues: liguesEpl(TROIS) });
    m.repondre = (a) => (a.id !== 18 ? erreur(nature) : undefined);
    const r = await passer(m);
    assert.deepEqual(appels(m), [1, 7], nature);
    assert.equal(r.details.arret?.raison, 'pannes', nature);
    assert.equal(r.details.faites.Championship.lue, false, nature);
    assert.deepEqual(lignesDeLAlerte(r), [], nature);
  }
  // b. introuvable : une ligne chacune, L lue ; 3 de suite → arrêt.
  const b = monde({ ligues: liguesEpl(QUATRE) });
  b.repondre = () => erreur('introuvable', 404);
  const rb = await passer(b);
  assert.deepEqual(appels(b), [1, 7, 17]);
  assert.equal(rb.details.arret?.raison, 'introuvables');
  assert.deepEqual(lignesDeLAlerte(rb), [['Championship', 'introuvable'], ['EPL', 'introuvable'], ['Serie A - Italy', 'introuvable']]);
  for (const L of ['Championship', 'EPL', 'Serie A - Italy']) {
    assert.equal(rb.details.faites[L].lue, true, L);
    assert.equal(rb.details.lus[L].le, iso(T0), L);
  }
  // c. parametre : une ligne, L lue, D continue.
  const c = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  c.repondre = (a) => (a.id === 1 ? erreur('parametre') : undefined);
  const rc = await passer(c);
  assert.deepEqual(appels(c), [1, 7, '7/2', '7/3']);
  assert.deepEqual(lignesDeLAlerte(rc), [['Championship', 'parametre']]);
  assert.equal(rc.details.faites.Championship.lue, true);
  // d. vide hors saison (aucun match de L au magasin depuis 30 jours) : rien, aucune ligne, L lue.
  const d = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-11-05T15:00:00.000Z')] });
  d.repondre = () => erreur('vide');
  const rd = await passer(d);
  assert.deepEqual(appels(d), [7]);
  assert.deepEqual(lignesDeLAlerte(rd), []);
  assert.equal(rd.details.faites.EPL.lue, true);
  assert.equal(rd.details.lus.EPL.le, iso(T0));
  assert.equal(rd.details.essaisVides.EPL, undefined);
  // e. vide qui joue : jour 1, deux essais (ligne vide, L pas lue, lus[L] n'avance pas), pas de 3e ; jour 2, une requête.
  // (match FABRIQUÉ à moins de 48 h : sinon une ligne « pas-relu » s'ajoute, à bon droit, à la ligne « vide »)
  const e = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-12-08T15:00:00.000Z')] });
  e.repondre = () => erreur('vide');
  const re1 = await passer(e);
  assert.deepEqual(appels(e), [7]);
  assert.equal(re1.details.faites.EPL.lue, false);
  assert.equal(re1.details.lus.EPL, undefined);
  assert.deepEqual(re1.details.essaisVides.EPL, { jour: '2026-12-10', n: 1 });
  assert.deepEqual(lignesDeLAlerte(re1), [['EPL', 'vide']]);
  await passer(e, T0 + 3 * H);
  assert.deepEqual(appels(e), [7], '2e essai du jour');
  await passer(e, T0 + 6 * H);
  assert.deepEqual(appels(e), [], 'pas de 3e essai le même jour de Paris');
  const re4 = await passer(e, '2026-12-10T23:30:00.000Z');
  assert.deepEqual(appels(e), [7], 'le lendemain : une requête');
  assert.deepEqual(re4.details.essaisVides.EPL, { jour: '2026-12-11', n: 1 }, 'le compte d’hier ne passe pas au lendemain');
  // f. 3 « vides » de suite (compétitions qui jouent) → arrêt.
  const f = monde({ ligues: liguesEpl(QUATRE), matchs: QUATRE.map((L) => matchDe(L, '2026-12-05T15:00:00.000Z')) });
  f.repondre = () => erreur('vide');
  const rf = await passer(f);
  assert.deepEqual(appels(f), [1, 7, 17]);
  assert.equal(rf.details.arret?.raison, 'vides');
});

test('T60. Client fermé par une autre étape, puis budget du client épuisé : arrêt sans arrêt du jour, reprise à la passe suivante', async () => {
  for (const nature of ['ferme', 'budget']) {
    const m = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
    let fermer = true;
    m.repondre = () => (fermer ? erreur(nature) : undefined);
    const r = await passer(m);
    assert.deepEqual(appels(m), [1], `${nature} : plus aucun appel dans la passe`);
    assert.equal(r.details.arret?.raison, nature);
    assert.equal(r.details.arretDuJour, null, `${nature} : pas d’arrêt du jour`);
    assert.equal(r.details.faites.Championship.lue, false);
    fermer = false;
    await passer(m, T0 + 3 * H);
    assert.deepEqual(generales(m), [1, 7], `${nature} : reprise à la passe suivante`);
  }
});

// Lot D-2f (constat V) : T62 RÉÉCRIT. Avant, l'exception venait du client (TypeError de `classement`) ; depuis V, une erreur
// inconnue du client est un ÉCHEC de la compétition (T199, T200) et n'arrive plus jusqu'au filet. Le filet reste pour une
// exception HORS du client (ici, la liste du magasin des classements qui lève) : T62 le garde ainsi, mêmes attendus.
test('T62. Une exception dans D HORS du client (la liste du magasin qui lève) : « error », détails et alerte d’avant gardés (sansPerteSurException365) ; lot D-2f (V) : une erreur inconnue DU CLIENT n’arrive plus jusqu’ici (T199)', async () => {
  const m = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  m.repondre = (a) => (a.id === 1 ? erreur('introuvable', 404) : undefined);
  const r1 = await passer(m);
  assert.deepEqual(lignesDeLAlerte(r1), [['Championship', 'introuvable']]);
  const alerteAvant = copie(m.alertes.classements365);
  m.matchs.push(matchDe('EPL', '2026-12-10T19:00:00.000Z')); // FABRIQUÉ : un nouveau match, L à lire
  m.magasin.liste = () => {
    throw new TypeError('essai : bogue du magasin des classements'); // FABRIQUÉ
  };
  const r2 = await passer(m, '2026-12-10T23:30:00.000Z');
  assert.deepEqual(appels(m), [], 'D a levé avant toute requête');
  assert.equal(r2.status, 'error');
  assert.ok(!('alert' in r2), 'aucune clé alert : l’alerte d’avant reste');
  assert.deepEqual(m.alertes.classements365, alerteAvant);
  assert.deepEqual(r2.details.lus, r1.details.lus);
  assert.deepEqual(r2.details.alerte, r1.details.alerte);
  assert.equal(r2.details.exceptionsDeSuite, 1);
  assert.match(r2.details.exception, /bogue du magasin des classements/);
});

test('T63b. Passe à 0 h 40 UTC : le match de L commencé à 23 h 30 UTC la veille, seulement dans la liste de J − 1, « direct » → aucune requête (jumeau : « fini » → requête)', async () => {
  for (const [statusGroup, attendus] of [[3, []], [4, [7, '7/2', '7/3']]]) {
    const m = monde({
      ligues: liguesEpl(['EPL']),
      matchs: [matchDe('EPL', '2026-12-09T23:30:00.000Z')],
      details: { lus: { EPL: { le: '2026-12-08T12:00:00.000Z', issue: 'ecrite', phaseFinie: false } } },
      jours: { '2026-12-09': [{ id: 4999001, competitionId: 7, startTime: '2026-12-09T23:30:00+00:00', statusGroup }], '2026-12-10': [] } // FABRIQUÉ
    });
    const r = await passer(m, '2026-12-10T00:40:00.000Z');
    assert.deepEqual(appels(m), attendus, `statusGroup ${statusGroup}`);
    if (statusGroup === 3) {
      assert.equal(r.details.faites.EPL.issue, 'sautee');
      assert.equal(r.details.faites.EPL.raison, 'en-cours');
      assert.equal(r.details.faites.EPL.lue, false);
    }
  }
});

test('T64. Relectures « match en cours » : 2 du jour pour L → plus de requête jusqu’à demain (jumeau : 1 → la 2e relecture faite)', async () => {
  for (const [n, attendus] of [[2, []], [1, [7, '7/2', '7/3']]]) {
    const m = monde({ ligues: liguesEpl(['EPL']), details: { relusEnDirect: { EPL: { jour: '2026-12-10', n } } } });
    await passer(m);
    assert.deepEqual(appels(m), attendus, `n = ${n}`);
  }
  // Le lendemain, le compte d'hier ne retient plus L.
  const m = monde({ ligues: liguesEpl(['EPL']), details: { relusEnDirect: { EPL: { jour: '2026-12-09', n: 2 } } } });
  const r = await passer(m);
  assert.deepEqual(generales(m), [7]);
  assert.deepEqual(r.details.relusEnDirect, {}, 'le compte d’hier est oublié');
});

test('T65. (R) 5 requêtes restantes avant une compétition qui change : aucune générale, rien d’écrit, arrêt « budget », table gardée à l’octet (jumeau : 6 → écrite avec ses vues)', async () => {
  const m = monde({ ligues: liguesEpl(['EPL']), requetesDuJourAuDebut: 1195 });
  const avant = copie(m.ligues);
  const r = await passer(m);
  assert.deepEqual(appels(m), [], 'aucune générale demandée');
  assert.equal(m.ecritures.length, 0, 'rien d’écrit');
  assert.deepEqual(m.ligues, avant, 'table gardée à l’octet');
  assert.equal(r.details.arret?.raison, 'budget');
  assert.equal(r.details.arret?.nature, 'budget');
  assert.match(r.details.arret?.detail ?? '', /5 requête\(s\) restante\(s\), il en faut 6/);
  assert.equal(r.details.faites.EPL, undefined, 'compétition jamais commencée');
  // Jumeau : 6 restantes → écrite avec ses vues.
  const j = monde({ ligues: liguesEpl(['EPL']), requetesDuJourAuDebut: 1194 });
  await passer(j);
  assert.deepEqual(appels(j), [7, '7/2', '7/3']);
  const ecrite = j.ecritures[0].plan.ecritures[0];
  assert.ok(JSON.parse(ecrite.rowsTexte).every((l) => l.home && l.away), 'écrite avec ses vues');
});

test('T66. (R) 403 sur la vue type=2 : rien d’écrit, pas de vue type=3, arrêt du jour ; plus aucune requête ce jour-là (jumeau : sans refus, écrite)', async () => {
  const m = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  m.repondre = (a) => (a.quoi === 'vue' && a.type === 2 && a.id === 1 ? erreur('acces-refuse', 403) : undefined);
  const avant = copie(m.ligues);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, '1/2']);
  assert.equal(m.ecritures.length, 0, 'rien d’écrit');
  assert.deepEqual(m.ligues, avant, 'tables gardées à l’octet');
  assert.equal(r.details.faites.Championship.lue, false);
  assert.equal(r.details.arretDuJour?.nature, 'acces-refuse');
  assert.equal(r.details.arretDuJour?.statut, 403);
  assert.equal(r.details.arretDuJour?.jusqua, '2026-12-10T23:00:00.000Z');
  m.repondre = null;
  await passer(m, T0 + 3 * H);
  assert.deepEqual(appels(m), [], 'même jour de Paris : aucune requête');
  // Jumeau : sans refus, les deux écrites.
  const j = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  await passer(j);
  assert.deepEqual(ecritesDe(j), ['Championship', 'EPL']);
});

test('T69. Une compétition hasStandings sans table officielle au magasin n’est jamais demandée (jumeau : sa voisine avec table, demandée)', async () => {
  assert.equal(hasStandings('Ligue 1 - France'), true);
  const m = monde({
    ligues: { ...liguesEpl(['EPL']), 'Ligue 1 - France': { tables: [], marques: [] } },
    matchs: [matchDe('Ligue 1 - France', '2026-12-09T20:00:00.000Z'), matchDe('EPL', '2026-12-09T20:00:00.000Z')]
  });
  await passer(m);
  assert.ok(!m.appels.some((a) => a.id === 35), 'Ligue 1 (35), sans table, jamais demandée');
  assert.deepEqual(generales(m), [7], 'la voisine avec table est demandée');
});

test('T70. Générale identique (73.json), table gardée avec vues : une requête, aucune vue, issue identique (jumeaux A6, 3 appels et toute G écrite : zone seule changée ; pénalité seule, 1.json ; un groupe sur deux, 620.json)', async () => {
  const PORT = 'Primeira Liga - Portugal';
  const port = () => tableDe(reponse('73'), { league: PORT, tableName: 'Liga Portugal' });
  const m = monde({ ligues: { [PORT]: { tables: [port()], marques: [] } }, reponses: { 73: () => avecVues(reponse('73')) } });
  const r = await passer(m);
  assert.deepEqual(appels(m), [73]);
  assert.equal(r.details.faites[PORT].issue, 'identique');
  assert.deepEqual(ecritesDe(m), []);
  // Jumeau 1 : zone seule changée → 3 appels, écrite.
  const zone = monde({ ligues: { [PORT]: { tables: [tableDe(reponse('73'), { league: PORT, tableName: 'Liga Portugal', retouche: (ls) => { ls[0].description = 'Autre zone'; } })], marques: [] } }, reponses: { 73: () => avecVues(reponse('73')) } });
  await passer(zone);
  assert.deepEqual(appels(zone), [73, '73/2', '73/3']);
  assert.deepEqual(zone.ecritures[0].plan.ecritures.map((e) => e.tableName), ['Liga Portugal']);
  // Jumeau 2 : pénalité seule (Southampton, 21, rangé null au magasin, −4 chez 365Scores) → 3 appels, écrite.
  const champ = monde({ ligues: { Championship: { tables: [tableDe(reponse('1'), { league: 'Championship', tableName: 'Championship', deductions: {} })], marques: [] } }, reponses: { 1: () => avecVues(reponse('1')) } });
  await passer(champ);
  assert.deepEqual(appels(champ), [1, '1/2', '1/3']);
  assert.deepEqual(champ.ecritures[0].plan.ecritures.map((e) => e.tableName), ['Championship']);
  // Témoin du jumeau 2 : la pénalité rangée −4 → identique, une requête.
  const champOk = monde({ ligues: { Championship: { tables: [tableDe(reponse('1'), { league: 'Championship', tableName: 'Championship', deductions: { 21: -4 } })], marques: [] } }, reponses: { 1: () => avecVues(reponse('1')) } });
  await passer(champOk);
  assert.deepEqual(appels(champOk), [1]);
  // Jumeau 3 : un groupe sur deux (620, un chiffre du groupe B) → 3 appels, les deux groupes écrits.
  const COL = 'Primera A - Colombia';
  const groupes = (retoucheB) => [
    tableDe(reponse('620'), { league: COL, tableName: 'Quadrangular Group A', groupe: 1 }),
    tableDe(reponse('620'), { league: COL, tableName: 'Quadrangular Group B', groupe: 2, ord: 1, retouche: retoucheB })
  ];
  const colOk = monde({ ligues: { [COL]: { tables: groupes(), marques: [] } }, reponses: { 620: () => avecVues(reponse('620')) } });
  await passer(colOk);
  assert.deepEqual(appels(colOk), [620], 'les deux groupes identiques : une requête');
  const col = monde({ ligues: { [COL]: { tables: groupes((ls) => { ls[2].goalsFor += 1; ls[2].goalDiff += 1; }), marques: [] } }, reponses: { 620: () => avecVues(reponse('620')) } });
  await passer(col);
  assert.deepEqual(appels(col), [620, '620/2', '620/3']);
  assert.deepEqual(col.ecritures[0].plan.ecritures.map((e) => e.tableName).sort(), ['Quadrangular Group A', 'Quadrangular Group B']);
});

test('T81. Deux « forme » du client : une ligne forme chacune, L lue, puis arrêt de D (comptées en panne) ; pas de 3e requête (jumeau : forme puis bonne réponse → D continue)', async () => {
  const m = monde({ ligues: liguesEpl(TROIS) });
  m.repondre = (a) => (a.id !== 18 ? erreur('forme') : undefined);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, 7]);
  assert.equal(r.details.arret?.raison, 'pannes');
  assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'forme'], ['EPL', 'forme']]);
  assert.equal(r.details.faites.Championship.lue, true);
  assert.equal(r.details.faites.EPL.lue, true);
  // Jumeau : forme, puis une bonne réponse → D continue jusqu'à la 3e.
  const j = monde({ ligues: liguesEpl(TROIS) });
  j.repondre = (a) => (a.id === 1 ? erreur('forme') : undefined);
  const rj = await passer(j);
  assert.deepEqual(generales(j), [1, 7, 18]);
  assert.equal(rj.details.arret, null);
});

// =====================================================================================================================
// Lot D-2a-b (14/12/2026) : les corrections de la relecture Fable du lot D-2a (constats A, B, D, E, F, G, I, L)
// =====================================================================================================================

/** FABRIQUÉ : l'erreur de verrou de SQLite (SQLITE_BUSY, code 5), comme node:sqlite la lève. */
const verrou = () => Object.assign(new Error('database is locked'), { errcode: 5 });
/** FABRIQUÉ : l'écriture du magasin lève pour les compétitions où `lever(league)` rend une erreur (rien n'est appliqué). */
function ecritureQuiLeve(m, lever) {
  const ecrire = m.magasin.ecrire.bind(m.magasin);
  m.magasin.ecrire = (plan, o) => {
    const e = lever(plan.league);
    if (e) throw e;
    return ecrire(plan, o);
  };
}
/** FABRIQUÉ : la lecture des tables lève pour les compétitions où `lever(league)` rend une erreur. */
function tablesQuiLevent(m, lever) {
  const tables = m.magasin.tables;
  m.magasin.tables = (L) => {
    const e = lever(L);
    if (e) throw e;
    return tables(L);
  };
}
/** Des `lus` d'avant (lus le 01/12, avant le mardi 08/12 : relevé du mardi) : tables() n'est alors appelé que dans la boucle. */
const detailsLus = (noms, le = '2026-12-01T00:00:00.000Z') => ({ lus: Object.fromEntries(noms.map((L) => [L, { le, issue: 'ecrite', phaseFinie: false }])) });
/** FABRIQUÉ : 365Scores a compté un match de plus pour le club de la rangée i (une victoire 1-0 : 3 points, un but). */
function unMatchDePlus365(rep, i) {
  const r = rep.standings[0].rows[i];
  r.gamePlayed += 1;
  r.gamesWon += 1;
  r.points += 3;
  r.for += 1;
  r.ratio += 1;
  return rep;
}
const texteDe = (r, L, motif) => (r.alert?.value?.lignes ?? []).find((l) => l.league === L && l.motif === motif)?.texte ?? '';

test('T101. (A) L’écriture de la 1re compétition lève (hors verrou) : échec pour elle (ligne, compteur du jour, rien d’écrit), la 2e quand même écrite ; 2 essais du jour puis retenue jusqu’à demain (jumeau : aucune ne lève, les deux écrites)', async () => {
  const m = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  ecritureQuiLeve(m, (L) => (L === 'Championship' ? new Error('NOT NULL constraint failed: standings_official_sources.stage_365') : null));
  const avant = copie(m.ligues.Championship);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, '1/2', '1/3', 7, '7/2', '7/3'], 'la 2e compétition est demandée');
  assert.deepEqual(ecritesDe(m), ['EPL'], 'la 2e est écrite');
  assert.deepEqual(m.ligues.Championship, avant, 'rien d’écrit pour la 1re');
  assert.equal(r.details.arret, null, 'une exception seule n’arrête pas D');
  assert.equal(r.details.faites.Championship.issue, 'echec');
  assert.equal(r.details.faites.Championship.lue, false);
  assert.equal(r.details.lus.Championship, undefined, 'lus[L] n’avance pas');
  assert.deepEqual(r.details.essaisEnEchec, { Championship: { jour: '2026-12-10', n: 1 } });
  assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec']]);
  assert.match(texteDe(r, 'Championship', 'echec'), /NOT NULL constraint failed/);
  assert.equal(r.status, 'warn');
  assert.equal(r.changed, true, 'une table écrite');
  // 2e essai du jour, puis retenue jusqu'à demain ; le lendemain, un nouvel essai.
  await passer(m, T0 + 3 * H);
  assert.deepEqual(generales(m), [1], '2e essai du jour');
  const r3 = await passer(m, T0 + 6 * H);
  assert.deepEqual(appels(m), [], 'retenue jusqu’à demain');
  assert.deepEqual(r3.details.essaisEnEchec, { Championship: { jour: '2026-12-10', n: 2 } });
  const r4 = await passer(m, '2026-12-10T23:30:00.000Z');
  assert.deepEqual(generales(m), [1], 'le lendemain : un nouvel essai');
  assert.deepEqual(r4.details.essaisEnEchec, { Championship: { jour: '2026-12-11', n: 1 } });
  // Jumeau : aucune ne lève, les deux écrites.
  const j = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  const rj = await passer(j);
  assert.deepEqual(ecritesDe(j), ['Championship', 'EPL']);
  assert.deepEqual(rj.details.essaisEnEchec, {});
});

test('T102. (A) La lecture des tables, puis le plan (annuaire qui lève), lèvent pour la 1re compétition : échec pour elle, la 2e écrite (jumeau : T101)', async () => {
  // a. magasin.tables lève dans la boucle pour Championship.
  const a = monde({ ligues: liguesEpl(['Championship', 'EPL']), details: detailsLus(['Championship', 'EPL']) });
  tablesQuiLevent(a, (L) => (L === 'Championship' ? new Error('essai : lecture des tables') : null));
  const ra = await passer(a);
  assert.deepEqual(appels(a), [1, 7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(a), ['EPL']);
  assert.equal(ra.details.faites.Championship.issue, 'echec');
  assert.equal(ra.details.lus.Championship.le, '2026-12-01T00:00:00.000Z', 'lus[L] d’avant gardé');
  assert.deepEqual(lignesDeLAlerte(ra), [['Championship', 'echec']]);
  assert.equal(ra.details.arret, null);
  // b. Le plan lève : l'annuaire lève pendant le plan de Championship seulement (posé par sa générale).
  const b = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  let lever = false;
  b.repondre = (x) => {
    if (x.quoi === 'generale') lever = x.id === 1;
    return undefined;
  };
  b.deps.clubDe365 = (id) => {
    if (lever) throw new TypeError('essai : annuaire illisible');
    return clubDe(id);
  };
  const rb = await passer(b);
  assert.deepEqual(appels(b), [1, 7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(b), ['EPL']);
  assert.equal(rb.details.faites.Championship.issue, 'echec');
  assert.match(texteDe(rb, 'Championship', 'echec'), /annuaire illisible/);
  assert.equal(rb.details.arret, null);
  // c. Le plan AVEC les vues lève (l'annuaire lève une fois la vue extérieur de Championship rendue).
  const c = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  let leverC = false;
  c.repondre = (x) => {
    leverC = x.quoi === 'vue' && x.type === 3 && x.id === 1;
    return undefined;
  };
  c.deps.clubDe365 = (id) => {
    if (leverC) throw new TypeError('essai : annuaire illisible avec les vues');
    return clubDe(id);
  };
  const rc = await passer(c);
  assert.deepEqual(appels(c), [1, '1/2', '1/3', 7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(c), ['EPL']);
  assert.equal(rc.details.faites.Championship.issue, 'echec');
  assert.match(texteDe(rc, 'Championship', 'echec'), /le plan avec les vues : essai : annuaire illisible avec les vues/);
  assert.equal(rc.details.arret, null);
});

test('T103. (A) Deux compétitions en exception, sans réussite entre elles (règle prudente du lot D-2h) : arrêt « magasin » pour la passe (warn), la 3e laissée (jumeau : exception, écrite, exception → une réussite entre les deux, pas d’arrêt, les trois demandées)', async () => {
  const m = monde({ ligues: liguesEpl(TROIS) });
  ecritureQuiLeve(m, (L) => (L !== 'Serie B - Italy' ? new Error('essai : no such table: standings_official_sources') : null));
  const r = await passer(m);
  assert.deepEqual(generales(m), [1, 7]);
  assert.equal(r.details.arret?.raison, 'magasin');
  assert.equal(r.details.arret?.nature, 'magasin');
  assert.deepEqual(r.details.reste, ['Serie B - Italy']);
  assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec'], ['EPL', 'echec']]);
  assert.equal(m.ecritures.length, 0);
  assert.equal(r.status, 'warn');
  // Jumeau : Championship lève, EPL écrite, Serie B lève : une réussite entre les deux erreurs (règle prudente : deux
  // compétitions en erreur, sans réussite entre elles), aucun arrêt.
  const j = monde({ ligues: liguesEpl(TROIS) });
  ecritureQuiLeve(j, (L) => (L !== 'EPL' ? new Error('essai : erreur de base') : null));
  const rj = await passer(j);
  assert.deepEqual(generales(j), [1, 7, 18]);
  assert.deepEqual(ecritesDe(j), ['EPL']);
  assert.equal(rj.details.arret, null);
  assert.deepEqual(lignesDeLAlerte(rj), [['Championship', 'echec'], ['Serie B - Italy', 'echec']]);
});

test('T104. (A) Erreur de verrou (database is locked) : arrêt « magasin » tout de suite, rien d’autre demandé, aucun compteur d’échec ; reconnue aussi par son seul message, dans la lecture des tables (jumeau : hors verrou → la 2e lue, T101)', async () => {
  const m = monde({ ligues: liguesEpl(TROIS) });
  ecritureQuiLeve(m, (L) => (L === 'Championship' ? verrou() : null));
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, '1/2', '1/3']);
  assert.equal(r.details.arret?.raison, 'magasin');
  assert.deepEqual(r.details.faites.Championship, { issue: 'magasin', lue: false, lignes: [] });
  assert.deepEqual(r.details.reste, ['EPL', 'Serie B - Italy']);
  assert.deepEqual(r.details.essaisEnEchec, {});
  assert.equal(r.status, 'warn');
  const b = monde({ ligues: liguesEpl(TROIS), details: detailsLus(TROIS) });
  tablesQuiLevent(b, (L) => (L === 'Championship' ? new Error('database table is locked') : null));
  const rb = await passer(b);
  assert.deepEqual(appels(b), [1]);
  assert.equal(rb.details.arret?.raison, 'magasin');
  assert.deepEqual(rb.details.reste, ['EPL', 'Serie B - Italy']);
});

test('T105. (A.d) Exception tardive (verrou à la lecture des tables de la 3e, les 2 premières écrites) : changed vrai, lus des 2 premières gardés, warn, alerte posée (jumeau : sans exception, les 3 lues)', async () => {
  const m = monde({ ligues: liguesEpl(TROIS), details: detailsLus(TROIS) });
  tablesQuiLevent(m, (L) => (L === 'Serie B - Italy' ? verrou() : null));
  const r = await passer(m);
  assert.deepEqual(ecritesDe(m), ['Championship', 'EPL']);
  assert.equal(r.changed, true);
  assert.equal(r.details.lus.Championship.le, iso(T0));
  assert.equal(r.details.lus.EPL.le, iso(T0));
  assert.equal(r.details.lus['Serie B - Italy'].le, '2026-12-01T00:00:00.000Z', 'Serie B pas lue : son lus d’avant');
  assert.equal(r.details.arret?.raison, 'magasin');
  assert.equal(r.status, 'warn');
  assert.ok('alert' in r, 'l’alerte est posée (pas de sortie par le filet)');
  const j = monde({ ligues: liguesEpl(TROIS), details: detailsLus(TROIS) });
  const rj = await passer(j);
  assert.deepEqual(ecritesDe(j), TROIS);
  assert.equal(rj.changed, true);
});

test('T106. (A.a) (R) Générale et vues sans stageNum : refus « forme » (forme:identite), rien d’écrit pour elle, L lue, la suivante écrite (jumeau : avec stageNum, écrite, stage_365 = 1)', async () => {
  const sansStage = () => {
    const r = avecVues(eplPour(1));
    for (const v of Object.values(r)) delete v.standings[0].stageNum; // FABRIQUÉ
    return r;
  };
  const m = monde({ ligues: liguesEpl(['Championship', 'EPL']), reponses: { 1: sansStage } });
  const avant = copie(m.ligues.Championship);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, 7, '7/2', '7/3']);
  assert.deepEqual(m.ligues.Championship, avant, 'rien d’écrit pour elle');
  assert.deepEqual(ecritesDe(m), ['EPL']);
  assert.equal(r.details.faites.Championship.issue, 'refusee');
  assert.equal(r.details.faites.Championship.motif, 'forme');
  assert.equal(r.details.faites.Championship.lue, true);
  assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'forme']]);
  assert.match(texteDe(r, 'Championship', 'forme'), /forme:identite/);
  // Jumeau : avec stageNum → écrite, la marque porte stage_365 = 1.
  const j = monde({ ligues: liguesEpl(['Championship', 'EPL']), reponses: { 1: () => avecVues(eplPour(1)) } });
  await passer(j);
  assert.deepEqual(ecritesDe(j), ['Championship', 'EPL']);
  assert.equal(j.ecritures[0].plan.ecritures[0].marque.stage_365, 1);
});

test('T107. (B) Générale bonne et vue domicile en panne (503) sur deux compétitions de suite : arrêt « pannes » (warn), 4 requêtes (6 au plus), la 3e laissée (jumeau : une seule vue en panne → les suivantes lues)', async () => {
  const m = monde({ ligues: liguesEpl(TROIS) });
  m.repondre = (a) => (a.quoi === 'vue' && a.type === 2 && a.id !== 18 ? erreur('serveur', 503) : undefined);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, '1/2', 7, '7/2']);
  assert.ok(r.details.requetes <= 6, `${r.details.requetes} requêtes`);
  assert.equal(r.details.arret?.raison, 'pannes');
  assert.deepEqual(r.details.reste, ['Serie B - Italy']);
  assert.equal(m.ecritures.length, 0);
  assert.equal(r.status, 'warn');
  // Jumeau : la vue de Championship seule en panne → EPL et Serie B lues et écrites.
  const j = monde({ ligues: liguesEpl(TROIS) });
  j.repondre = (a) => (a.quoi === 'vue' && a.type === 2 && a.id === 1 ? erreur('serveur', 503) : undefined);
  const rj = await passer(j);
  assert.deepEqual(generales(j), [1, 7, 18]);
  assert.deepEqual(ecritesDe(j), ['EPL', 'Serie B - Italy']);
  assert.equal(rj.details.arret, null);
});

test('T108. (D) Trois jours : la compétition retenue (2 « vides » du jour) garde sa ligne pas-relu et son depuis ; le lendemain, rien de neuf (ok) ; hors saison, la ligne « vide » s’efface', async () => {
  // Match FABRIQUÉ du 07/12 : plus de 48 h à la passe du 10/12 (0 h 30) ; dans les 30 jours jusqu'au 06/01.
  const e = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-12-07T15:00:00.000Z')] });
  e.repondre = () => erreur('vide');
  // Jour 1 (jeudi 10/12) : deux essais, puis retenue.
  const r1 = await passer(e);
  assert.deepEqual(lignesDeLAlerte(r1), [['EPL', 'pas-relu'], ['EPL', 'vide']]);
  assert.equal(r1.status, 'warn');
  await passer(e, T0 + 3 * H);
  const r3 = await passer(e, T0 + 6 * H);
  assert.deepEqual(appels(e), [], 'retenue jusqu’à demain');
  assert.deepEqual(lignesDeLAlerte(r3), [['EPL', 'pas-relu'], ['EPL', 'vide']], 'la ligne pas-relu reste pendant la retenue');
  assert.ok(r3.alert.value.lignes.every((l) => l.depuis === iso(T0)), 'les depuis du 1er essai');
  // Lot D-2d (constat Y) : des dates de Paris, plus « jusqu’à demain » (attendu changé).
  assert.match(texteDe(r3, 'EPL', 'pas-relu'), /Cause : retenue jusqu’au 11\/12 \(2 classements vides le 10\/12\)\.$/);
  // Jour 2 (vendredi 11/12) : un essai, encore vide ; aucun depuis neuf : « ok ».
  const r4 = await passer(e, '2026-12-10T23:30:00.000Z');
  assert.deepEqual(appels(e), [7]);
  assert.deepEqual(lignesDeLAlerte(r4), [['EPL', 'pas-relu'], ['EPL', 'vide']]);
  assert.ok(r4.alert.value.lignes.every((l) => l.depuis === iso(T0)), 'aucun depuis neuf');
  assert.equal(r4.status, 'ok');
  // Jour 3 (vendredi 08/01/2027) : aucun match depuis 30 jours, générale vide → hors saison : la ligne « vide » s'efface.
  const r5 = await passer(e, '2027-01-07T23:30:00.000Z');
  assert.deepEqual(appels(e), [7]);
  assert.equal(r5.details.faites.EPL.issue, 'vide-hors-saison');
  assert.deepEqual(lignesDeLAlerte(r5), []);
  assert.equal(r5.alert.value, null);
});

test('T109. (E) 365Scores en retard d’un match (générale identique au relevé du 30/11, match du 08/12 qui compte) : rien d’écrit, L pas lue, relue à la passe suivante, écrite quand 365Scores compte le match (jumeau : match d’avant le relevé → identique, lue)', async () => {
  const lusAvant = { le: '2026-12-07T12:00:00.000Z', issue: 'ecrite', phaseFinie: false };
  const m = monde({ ligues: liguesEpl(['EPL'], { change: false }), matchs: [matchDe('EPL', '2026-12-08T20:00:00.000Z')], details: { lus: { EPL: lusAvant } } });
  const r1 = await passer(m);
  assert.deepEqual(appels(m), [7], 'la générale seule : identique');
  assert.equal(m.ecritures.length, 0, 'rien d’écrit, pas même la vérification');
  assert.equal(r1.details.faites.EPL.issue, 'retard-365');
  assert.equal(r1.details.faites.EPL.lue, false);
  assert.deepEqual(r1.details.lus.EPL, lusAvant, 'lus[L] n’avance pas');
  assert.deepEqual(r1.details.relusEnRetard, { EPL: { jour: '2026-12-10', n: 1 } });
  // 365Scores compte le match (le 1er club a un match de plus) : relue à la passe suivante, écrite.
  m.reponses[7] = () => avecVues(unMatchDePlus365(eplPour(7), 0));
  const r2 = await passer(m, T0 + 3 * H);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(m), ['EPL']);
  assert.equal(r2.details.lus.EPL.le, iso(T0 + 3 * H));
  // Jumeau : le match est d'avant le relevé gardé → identique, L lue.
  const j = monde({ ligues: liguesEpl(['EPL'], { change: false }), matchs: [matchDe('EPL', '2026-11-29T20:00:00.000Z')], details: { lus: { EPL: { ...lusAvant, le: '2026-11-28T12:00:00.000Z' } } } });
  const rj = await passer(j);
  assert.deepEqual(appels(j), [7]);
  assert.equal(rj.details.faites.EPL.issue, 'identique');
  assert.equal(rj.details.lus.EPL.issue, 'identique');
  // Deux relectures « en retard » du jour : retenue jusqu'à demain, sa ligne pas-relu dit pourquoi (jumeau : une seule → relue).
  for (const [n, attendus] of [[2, []], [1, [7]]]) {
    const h = monde({ ligues: liguesEpl(['EPL'], { change: false }), matchs: [matchDe('EPL', '2026-12-07T15:00:00.000Z')], details: { lus: { EPL: { ...lusAvant, le: '2026-12-06T12:00:00.000Z' } }, relusEnRetard: { EPL: { jour: '2026-12-10', n } } } });
    const rh = await passer(h);
    assert.deepEqual(appels(h), attendus, `n = ${n}`);
    if (n === 2) {
      assert.deepEqual(rh.details.retenues, ['EPL']);
      // Lot D-2d (constat Y) : des dates de Paris, plus « jusqu’à demain … aujourd’hui » (attendu changé).
      // Lot D-6a : attendu changé (avant : « 2 relectures « 365Scores en retard » le 10/12 ») : le texte neutre (M2-4).
      assert.match(texteDe(rh, 'EPL', 'pas-relu'), /Cause : retenue jusqu’au 11\/12 \(2 relectures en retard le 10\/12\)/);
    } else assert.match(texteDe(rh, 'EPL', 'pas-relu'), /Cause : 365Scores n’a pas encore compté le match commencé le 07\/12 à 16 h 00/);
  }
});

test('T110. (F) Une cause par compétition pour « pas-relu » : sautée (match en cours) → « match en cours », en panne → « panne » ; sous un arrêt, la cause de l’arrêt pour les autres, pas pour la sautée', async () => {
  const jours = { '2026-12-09': [{ id: 4999002, competitionId: 1, startTime: '2026-12-09T22:00:00+00:00', statusGroup: 3 }] }; // FABRIQUÉ
  const m = monde({ ligues: liguesEpl(['Championship', 'EPL']), matchs: ['Championship', 'EPL'].map((L) => matchDe(L, '2026-12-07T15:00:00.000Z')), jours });
  m.repondre = (a) => (a.id === 7 ? erreur('serveur', 503) : undefined);
  const r = await passer(m);
  assert.deepEqual(appels(m), [7]);
  assert.equal(r.details.faites.Championship.issue, 'sautee');
  assert.equal(r.details.faites.EPL.issue, 'panne');
  assert.match(texteDe(r, 'Championship', 'pas-relu'), /Cause : match en cours/);
  assert.match(texteDe(r, 'EPL', 'pas-relu'), /Cause : panne de 365Scores/);
  assert.doesNotMatch(texteDe(r, 'EPL', 'pas-relu'), /match en cours/);
  // Sous un arrêt (403 sur EPL) : Serie B, laissée, reçoit la cause de l'arrêt ; Championship garde la sienne.
  const a = monde({ ligues: liguesEpl(TROIS), matchs: TROIS.map((L) => matchDe(L, '2026-12-07T15:00:00.000Z')), jours });
  a.repondre = (x) => (x.id === 7 ? erreur('acces-refuse', 403) : undefined);
  const ra = await passer(a);
  assert.deepEqual(appels(a), [7]);
  assert.match(texteDe(ra, 'Championship', 'pas-relu'), /Cause : match en cours/);
  // Lot D-2d (constat X) : la cause d'un arrêt est un texte fixe par nature d'arrêt (attendus changés : plus « Accès
  // refusé (HTTP 403) (EPL, générale) … », qui portait le nom de la compétition et l'heure).
  assert.match(texteDe(ra, 'EPL', 'pas-relu'), /Cause : 365Scores a refusé l’accès aux classements : plus aucune requête de D jusqu’à la fin de l’arrêt du jour\.$/);
  assert.match(texteDe(ra, 'Serie B - Italy', 'pas-relu'), /Cause : 365Scores a refusé l’accès aux classements : plus aucune requête de D jusqu’à la fin de l’arrêt du jour\.$/);
});

test('T111. (G) (R) Vue domicile vide, compétition sans match depuis 30 jours : jamais la branche « hors saison » ; refus vues-incoherentes (ligne, L lue), rien d’écrit (jumeau : générale vide hors saison → hors saison, aucune ligne)', async () => {
  const m = monde({ ligues: liguesEpl(['EPL']) });
  m.repondre = (a) => (a.quoi === 'vue' && a.type === 2 ? erreur('vide') : undefined);
  const avant = copie(m.ligues);
  const r = await passer(m);
  assert.deepEqual(appels(m), [7, '7/2']);
  assert.equal(m.ecritures.length, 0);
  assert.deepEqual(m.ligues, avant);
  assert.equal(r.details.faites.EPL.issue, 'refusee');
  assert.equal(r.details.faites.EPL.motif, 'vues-incoherentes');
  assert.equal(r.details.faites.EPL.lue, true);
  assert.equal(r.details.lus.EPL.issue, 'refusee');
  assert.deepEqual(lignesDeLAlerte(r), [['EPL', 'vues-incoherentes']]);
  assert.match(texteDe(r, 'EPL', 'vues-incoherentes'), /vue domicile/);
  assert.equal(r.details.compte.refusees, 1);
  // Jumeau : la générale vide, hors saison → branche hors saison, aucune ligne, L lue.
  const j = monde({ ligues: liguesEpl(['EPL']) });
  j.repondre = () => erreur('vide');
  const rj = await passer(j);
  assert.deepEqual(appels(j), [7]);
  assert.equal(rj.details.faites.EPL.issue, 'vide-hors-saison');
  assert.deepEqual(lignesDeLAlerte(rj), []);
  assert.equal(rj.details.lus.EPL.issue, 'vide-hors-saison');
});

test('T112. (I a) (R) L’écrivain refuse « moins-de-joues » (autre que table-changee) : ligne au motif exact, refusée comptée, L lue, rien d’écrit (jumeau : la voisine écrite ; table-changee → aucune ligne, L pas lue)', async () => {
  const REFUS = { motif: 'moins-de-joues', detail: 'essai : refus de l’écrivain' };
  const m = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  const ecrire = m.magasin.ecrire.bind(m.magasin);
  m.magasin.ecrire = (plan, o) => (plan.league === 'Championship' ? { refus: { ...REFUS }, ecrites: 0, ordres: 0, verifiees: 0 } : ecrire(plan, o));
  const avant = copie(m.ligues.Championship);
  const r = await passer(m);
  assert.deepEqual(m.ligues.Championship, avant);
  assert.deepEqual(ecritesDe(m), ['EPL']);
  assert.deepEqual(r.details.faites.Championship, { issue: 'refusee', motif: 'moins-de-joues', lue: true, lignes: [{ league: 'Championship', ...REFUS }] });
  assert.deepEqual(r.details.refus, [{ league: 'Championship', ...REFUS }]);
  assert.equal(r.details.compte.refusees, 1);
  assert.equal(r.details.lus.Championship?.issue, 'refusee', 'L lue : lus[L] avance');
  assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'moins-de-joues']]);
  // table-changee : aucune ligne, L pas lue.
  const t = monde({ ligues: liguesEpl(['EPL']) });
  t.magasin.ecrire = () => ({ refus: { motif: 'table-changee', detail: 'essai' }, ecrites: 0, ordres: 0, verifiees: 0 });
  const rt = await passer(t);
  assert.deepEqual(rt.details.faites.EPL, { issue: 'table-changee', lue: false, lignes: [] });
  assert.deepEqual(lignesDeLAlerte(rt), []);
  assert.equal(rt.details.compte.refusees, 0);
});

test('T113. (I b) (R) Issue inattendue du plan (vue extérieur rendue sans données : « vues-requises » encore) : ligne forme, refusée, L lue, rien d’écrit (jumeau : vues rendues, écrite)', async () => {
  const m = monde({ ligues: liguesEpl(['EPL']) });
  m.repondre = (a) => (a.quoi === 'vue' && a.type === 3 ? null : undefined); // FABRIQUÉ : donnees null
  const avant = copie(m.ligues);
  const r = await passer(m);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.equal(m.ecritures.length, 0);
  assert.deepEqual(m.ligues, avant);
  assert.equal(r.details.faites.EPL.issue, 'refusee');
  assert.equal(r.details.faites.EPL.motif, 'forme');
  assert.equal(r.details.faites.EPL.lue, true);
  assert.deepEqual(lignesDeLAlerte(r), [['EPL', 'forme']]);
  assert.match(texteDe(r, 'EPL', 'forme'), /Lecture inattendue \(issue « vues-requises »\)/);
  assert.equal(r.details.compte.refusees, 1);
  const j = monde({ ligues: liguesEpl(['EPL']) });
  await passer(j);
  assert.deepEqual(ecritesDe(j), ['EPL']);
});

test('T114. (I c) Sur une vue : introuvable → ligne introuvable, L lue ; vide (compétition qui joue) → ligne vide, L pas lue, un essai du jour ; panne → L pas lue, aucune ligne ; la voisine écrite à chaque fois', async () => {
  const a = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  a.repondre = (x) => (x.quoi === 'vue' && x.type === 3 && x.id === 1 ? erreur('introuvable', 404) : undefined);
  const ra = await passer(a);
  assert.deepEqual(appels(a), [1, '1/2', '1/3', 7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(a), ['EPL']);
  assert.deepEqual(lignesDeLAlerte(ra), [['Championship', 'introuvable']]);
  assert.match(texteDe(ra, 'Championship', 'introuvable'), /vue extérieur/);
  assert.equal(ra.details.faites.Championship.lue, true);
  const b = monde({ ligues: liguesEpl(['Championship', 'EPL']), matchs: [matchDe('Championship', '2026-12-08T15:00:00.000Z')] });
  b.repondre = (x) => (x.quoi === 'vue' && x.type === 2 && x.id === 1 ? erreur('vide') : undefined);
  const rb = await passer(b);
  assert.deepEqual(appels(b), [1, '1/2', 7, '7/2', '7/3']);
  assert.deepEqual(ecritesDe(b), ['EPL']);
  assert.deepEqual(lignesDeLAlerte(rb), [['Championship', 'vide']]);
  assert.match(texteDe(rb, 'Championship', 'vide'), /vue domicile/);
  assert.equal(rb.details.faites.Championship.lue, false);
  assert.deepEqual(rb.details.essaisVides.Championship, { jour: '2026-12-10', n: 1 });
  const c = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  c.repondre = (x) => (x.quoi === 'vue' && x.type === 3 && x.id === 1 ? erreur('reseau') : undefined);
  const rc = await passer(c);
  assert.deepEqual(appels(c), [1, '1/2', '1/3', 7, '7/2', '7/3']);
  assert.deepEqual(rc.details.faites.Championship, { issue: 'panne', nature: 'reseau', lue: false, lignes: [] });
  assert.deepEqual(lignesDeLAlerte(rc), []);
  assert.deepEqual(ecritesDe(c), ['EPL']);
});

test('T115. (I d) Réponse de la saison d’avant (magasin en 2027) : en-retard, rien d’écrit, aucune ligne, L lue, une note (jumeau : magasin en 2026, écrite)', async () => {
  const m = monde({ ligues: { EPL: { tables: [tableEplPour('EPL'), { ...tableEplPour('EPL'), season: 2027 }], marques: [] } } });
  const avant = copie(m.ligues);
  const r = await passer(m);
  assert.deepEqual(appels(m), [7]);
  assert.equal(m.ecritures.length, 0);
  assert.deepEqual(m.ligues, avant);
  assert.deepEqual(r.details.faites.EPL, { issue: 'en-retard', motif: null, lue: true, lignes: [] });
  assert.equal(r.details.lus.EPL.issue, 'en-retard');
  assert.deepEqual(lignesDeLAlerte(r), []);
  assert.deepEqual(r.details.notes.map((n) => [n.league, n.code]), [['EPL', 'en-retard']]);
  assert.equal(r.details.compte.refusees, 0);
  const j = monde({ ligues: liguesEpl(['EPL']) });
  await passer(j);
  assert.deepEqual(ecritesDe(j), ['EPL']);
});

test('T116. (L) Les matchs récents sont demandés une fois, pour les seules compétitions suivies (jumeau : une compétition sans table n’y est pas)', async () => {
  const m = monde({ ligues: { ...liguesEpl(TROIS), 'Ligue 1 - France': { tables: [], marques: [] } } });
  const demandes = [];
  const matchs = m.magasin.matchs;
  m.magasin.matchs = (o) => {
    demandes.push(copie(o));
    return matchs(o);
  };
  await passer(m);
  assert.deepEqual(demandes, [{ depuis: '2026-11-10', avant: '2026-12-11', ligues: TROIS }]);
});

// =====================================================================================================================
// Lot D-2c (14/12/2026, corrections de la relecture Fable du lot D-2b) : T156 (constats U et X), T157 (constat Y a)
// =====================================================================================================================

test('T156. (U, X) Le 2e échec du jour : la ligne « echec » garde son depuis et prend le texte neuf, « retenue jusqu’au JJ/MM » (lot D-2d, constat Y), sans double point (jumeau : au 1er échec, « nouvel essai à la passe suivante »)', async () => {
  const m = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
  let n = 0;
  // FABRIQUÉ : un message d'erreur qui finit par un point, et qui change d'un essai à l'autre.
  ecritureQuiLeve(m, (L) => (L === 'Championship' ? new Error(`contrainte refusée, essai ${++n}.`) : null));
  const r1 = await passer(m);
  const l1 = r1.alert.value.lignes.find((l) => l.league === 'Championship' && l.motif === 'echec');
  assert.equal(l1.texte, "Erreur pendant l’écriture : contrainte refusée, essai 1. Rien d'écrit pour elle ; nouvel essai à la passe suivante (2 par jour).");
  const r2 = await passer(m, T0 + 3 * H);
  assert.deepEqual(r2.details.essaisEnEchec, { Championship: { jour: '2026-12-10', n: 2 } });
  const l2 = r2.alert.value.lignes.find((l) => l.league === 'Championship' && l.motif === 'echec');
  // Lot D-2d (constat Y) : des dates de Paris, plus « jusqu’à demain … aujourd’hui » (attendu changé).
  assert.equal(l2.texte, "Erreur pendant l’écriture : contrainte refusée, essai 2. Rien d'écrit pour elle ; retenue jusqu’au 11/12 (2 échecs le 10/12).");
  assert.equal(l2.depuis, l1.depuis, 'le depuis de la 1re fois');
  assert.doesNotMatch(l2.texte, /\.\./);
});

test('T157. (Y a) La ligne d’alerte d’une compétition qui n’est plus suivie (plus au magasin) disparaît (jumeau : suivie, pas lue à cette passe → sa ligne reste, avec son depuis)', async () => {
  const D = '2026-12-08T10:00:00.000Z';
  const lu = '2026-12-09T22:00:00.000Z'; // après le relevé du mardi 08/12, aucun match neuf : rien à lire
  const alerte = { depuis: D, lignes: [{ league: 'Serie A - Italy', motif: 'introuvable', texte: 'x', depuis: D }], updatedAt: D };
  const m = monde({ ligues: liguesEpl(['EPL']), details: { ...detailsLus(['EPL'], lu), alerte } });
  const r = await passer(m);
  assert.deepEqual(appels(m), [], 'rien à lire');
  assert.equal(r.alert.value, null, 'la ligne de la compétition qui n’est plus suivie est partie');
  // Jumeau : Serie A suivie (au magasin), rien à lire pour elle → sa ligne reste, avec son depuis.
  const j = monde({ ligues: liguesEpl(['EPL', 'Serie A - Italy']), details: { ...detailsLus(['EPL', 'Serie A - Italy'], lu), alerte } });
  const rj = await passer(j);
  assert.deepEqual(appels(j), []);
  assert.deepEqual(rj.alert.value.lignes.map((l) => [l.league, l.motif, l.depuis]), [['Serie A - Italy', 'introuvable', D]]);
});

// =====================================================================================================================
// Lot D-2d (14/12/2026, corrections de la relecture Fable du lot D-2c) : T173 (W), T174 (X), T175 (Y), T176 (AB), T177 (AC)
// =====================================================================================================================

test('T173. (W) Une compétition plus suivie mais dont une table (vieille saison) reste au magasin garde sa ligne ; sans table, la ligne part et le résumé la nomme UNE fois ; un magasin sans compétition suivie alors que l’alerte avait des lignes → rien de retiré, « warn », une phrase claire (jumeau : sans alerte d’avant → « warn », la phrase de T, pas celle de W)', async () => {
  const D = '2026-12-08T10:00:00.000Z';
  const lu = '2026-12-09T22:00:00.000Z'; // après le relevé du mardi 08/12, aucun match neuf : rien à lire
  const alerte = { depuis: D, lignes: [{ league: 'Serie A - Italy', motif: 'introuvable', texte: 'x', depuis: D }], updatedAt: D };
  const lignes = (r) => (r.alert.value?.lignes ?? []).map((l) => [l.league, l.motif, l.depuis]);
  // 1. Serie A n'a plus qu'une table de 2023 (FABRIQUÉE) : plus suivie, mais l'appli peut encore la montrer → la ligne reste.
  const vieille = { tables: [{ ...tableEplPour('Serie A - Italy'), season: 2023 }], marques: [] };
  const m = monde({ ligues: { ...liguesEpl(['EPL']), 'Serie A - Italy': vieille }, details: { ...detailsLus(['EPL'], lu), alerte } });
  const r1 = await passer(m);
  assert.deepEqual(appels(m), [], 'rien à lire (Serie A n’est plus suivie)');
  assert.deepEqual(lignes(r1), [['Serie A - Italy', 'introuvable', D]]);
  assert.doesNotMatch(r1.summary, /retirée/);
  assert.equal(r1.status, 'ok');
  // 2. Plus aucune table de Serie A au magasin : la ligne part, le résumé la nomme ; à la passe suivante, plus rien n'est dit.
  delete m.ligues['Serie A - Italy'];
  const r2 = await passer(m, T0 + 3 * H);
  assert.equal(r2.alert.value, null);
  assert.match(r2.summary, / Ligne\(s\) d’alerte retirée\(s\), compétition plus suivie et sans table au magasin : Serie A - Italy\.$/);
  const r3 = await passer(m, T0 + 6 * H);
  assert.doesNotMatch(r3.summary, /retirée/, 'dite une fois');
  // 3. Aucune compétition suivie au magasin alors que l'alerte avait des lignes : rien de retiré, « warn », la phrase.
  const v = monde({ ligues: {}, details: { alerte } });
  const rv = await passer(v);
  assert.deepEqual(lignes(rv), [['Serie A - Italy', 'introuvable', D]]);
  assert.equal(rv.status, 'warn');
  assert.match(rv.summary, / Aucune compétition suivie alors que l’alerte avait des lignes : rien n’est retiré de l’alerte, à regarder/);
  // Jumeau : le même magasin vide, sans alerte d'avant → pas la phrase de W (aucune ligne d'avant). Lot D-2e (constat T) :
  // attendus changés : « warn » (avant : « ok ») et la phrase « Aucune compétition suivie : rien lu » (avant : aucune
  // phrase) ; T194 les regarde en entier.
  const j = monde({ ligues: {} });
  const rj = await passer(j);
  assert.equal(rj.status, 'warn');
  assert.doesNotMatch(rj.summary, /alors que l’alerte avait des lignes/);
  assert.match(rj.summary, / Aucune compétition suivie : rien lu/);
});

test('T174. (X) La cause « pas-relu » d’un arrêt est un texte fixe par nature : plafond du jour à 205 puis 207 requêtes → le même texte (aucun nombre), la même signature de l’alerte, les chiffres dans le résumé seulement (jumeau : un refus 403 puis l’arrêt du jour relu à la passe suivante → un autre texte, le même aux deux passes)', async () => {
  // La VRAIE signature du journal de la recette (lue, jamais modifiée : classerLesEvenements.js est figé).
  const { signatureDeLAlerte } = await import('../src/data/recette/classerLesEvenements.js');
  const UN = Date.parse('2026-12-10T08:00:00.000Z'); // 9 h de Paris
  const DEUX = Date.parse('2026-12-10T11:00:00.000Z'); // 12 h de Paris, le même jour UTC (le plafond du jour se lit en UTC)
  const plusVieux = 'Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 16 h 00. Cause : ';
  const m = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-12-07T15:00:00.000Z')] });
  m.parJour['2026-12-10'] = { classement: 205 };
  const r1 = await passer(m, UN);
  assert.deepEqual(appels(m), []);
  assert.equal(r1.details.arret.raison, 'plafond-jour');
  const attendu = `${plusVieux}plafond de requêtes de classement du jour atteint : reprise le lendemain.`;
  assert.equal(texteDe(r1, 'EPL', 'pas-relu'), attendu);
  assert.match(r1.summary, /Plafond du jour : 205 requêtes de classement ce jour \(UTC\), 210 au plus/);
  m.parJour['2026-12-10'] = { classement: 207 };
  const r2 = await passer(m, DEUX);
  assert.equal(r2.details.arret.raison, 'plafond-jour');
  assert.equal(texteDe(r2, 'EPL', 'pas-relu'), attendu, 'le même texte : aucun nombre de requêtes');
  assert.match(r2.summary, /Plafond du jour : 207 requêtes/);
  assert.equal(signatureDeLAlerte(r2.alert.value), signatureDeLAlerte(r1.alert.value), 'la même signature d’une passe à l’autre');
  // Jumeau : un refus 403 (l'arrêt du jour posé), puis la passe suivante sous l'arrêt du jour relu des détails.
  const a = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-12-07T15:00:00.000Z')] });
  a.repondre = () => erreur('acces-refuse', 403);
  const ra1 = await passer(a, UN);
  assert.deepEqual(appels(a), [7]);
  const ra2 = await passer(a, DEUX);
  assert.deepEqual(appels(a), [], 'sous l’arrêt du jour');
  assert.equal(ra2.details.arret.raison, 'arret-du-jour');
  const refus = `${plusVieux}365Scores a refusé l’accès aux classements : plus aucune requête de D jusqu’à la fin de l’arrêt du jour.`;
  assert.equal(texteDe(ra1, 'EPL', 'pas-relu'), refus);
  assert.equal(texteDe(ra2, 'EPL', 'pas-relu'), refus);
  assert.equal(signatureDeLAlerte(ra2.alert.value), signatureDeLAlerte(ra1.alert.value));
  assert.notEqual(signatureDeLAlerte(ra1.alert.value), signatureDeLAlerte(r1.alert.value), 'une autre cause, une autre signature');
});

test('T175. (Y) Retenue au passage de l’année : « retenue jusqu’au 01/01 (2 échecs le 31/12) » dans la ligne « echec », puis dans la cause « pas-relu » (dates de Paris, jamais « demain » ni « aujourd’hui ») ; jumeau : au 1er échec, « nouvel essai à la passe suivante »', async () => {
  const UN = Date.parse('2026-12-30T23:30:00.000Z'); // jeudi 31/12 à 0 h 30 de Paris
  const m = monde({ ligues: liguesEpl(['EPL']), matchs: [matchDe('EPL', '2026-12-28T15:00:00.000Z')] });
  ecritureQuiLeve(m, () => new Error('essai : écriture impossible'));
  const r1 = await passer(m, UN);
  assert.equal(r1.details.faites.EPL.issue, 'echec');
  assert.match(texteDe(r1, 'EPL', 'echec'), /; nouvel essai à la passe suivante \(2 par jour\)\.$/);
  const r2 = await passer(m, UN + 3 * H);
  assert.deepEqual(r2.details.essaisEnEchec, { EPL: { jour: '2026-12-31', n: 2 } });
  assert.equal(texteDe(r2, 'EPL', 'echec'), "Erreur pendant l’écriture : essai : écriture impossible. Rien d'écrit pour elle ; retenue jusqu’au 01/01 (2 échecs le 31/12).");
  const r3 = await passer(m, UN + 6 * H);
  assert.deepEqual(appels(m), [], 'retenue');
  assert.match(texteDe(r3, 'EPL', 'pas-relu'), /Cause : retenue jusqu’au 01\/01 \(2 échecs le 31\/12\)\.$/);
  for (const r of [r2, r3]) for (const l of r.alert.value.lignes) assert.doesNotMatch(l.texte, /demain|aujourd’hui/, l.texte);
});

test('T176. (AB) Toute issue écrite par l’étape est dans la liste figée du serveur (ISSUES_ECRITES_CLASSEMENTS_365) : celles des passes de ce fichier, une passe par famille faite ici, et celles écrites en clair (lancerClassements365, le plan) ; jumeau : une issue inventée, dans un texte ou une passe FABRIQUÉS, est vue hors liste', async () => {
  const { ISSUES_ECRITES_CLASSEMENTS_365: LISTE } = await import('../src/data/sources365/classements365.js');
  assert.ok(Array.isArray(LISTE) && Object.isFrozen(LISTE), 'une liste figée');
  // a. Une passe par famille, ici même : l'essai lancé seul (un mutant) les voit aussi.
  const jours = { '2026-12-09': [{ id: 4999002, competitionId: 1, startTime: '2026-12-09T22:00:00+00:00', statusGroup: 3 }] }; // FABRIQUÉ (T110)
  const lusAvant = { le: '2026-12-07T12:00:00.000Z', issue: 'ecrite', phaseFinie: false };
  const enDirect = (x) => {
    if (x.quoi !== 'vue' || x.type !== 2) return undefined;
    const v = vuesDe(epl()).domicile;
    v.games = [{ competitionId: 7, seasonNum: 132, stageNum: 1, startTime: '2026-12-09T22:00:00+00:00', statusGroup: 3 }]; // FABRIQUÉ (T17d)
    return v;
  };
  const refusDe = (motif) => () => ({ refus: { motif, detail: 'essai' }, ecrites: 0, ordres: 0, verifiees: 0 });
  const scenes = [
    {}, // écrite
    { change: false, matchs: [matchDe('EPL', '2026-11-29T20:00:00.000Z')], details: { lus: { EPL: { ...lusAvant, le: '2026-11-28T12:00:00.000Z' } } } }, // identique
    { change: false, matchs: [matchDe('EPL', '2026-12-08T20:00:00.000Z')], details: { lus: { EPL: lusAvant } } }, // retard-365
    { repondre: () => erreur('acces-refuse', 403) },
    { repondre: () => erreur('limite', 429) },
    { repondre: () => erreur('ferme') },
    { repondre: () => erreur('budget') },
    { repondre: () => erreur('serveur', 503) }, // panne
    { repondre: () => erreur('introuvable', 404) },
    { repondre: () => erreur('parametre', 400) },
    { repondre: () => erreur('forme') },
    { repondre: () => erreur('vide') }, // vide-hors-saison
    { repondre: () => erreur('vide'), matchs: [matchDe('EPL', '2026-12-08T15:00:00.000Z')] }, // vide
    { repondre: enDirect }, // en-cours
    { noms: ['Championship'], jours }, // sautee
    { ligues: { EPL: { tables: [tableEplPour('EPL'), { ...tableEplPour('EPL'), season: 2027 }], marques: [] } } }, // en-retard
    { leve: () => new Error('essai : écriture') }, // echec
    { leve: () => verrou() }, // magasin
    { ecrire: refusDe('table-changee') },
    { ecrire: refusDe('moins-de-joues') } // refusee
  ];
  for (const s of scenes) {
    const m = monde({ ligues: s.ligues ?? liguesEpl(s.noms ?? ['EPL'], { change: s.change ?? true }), matchs: s.matchs ?? [], details: s.details ?? null, jours: s.jours ?? {} });
    if (s.repondre) m.repondre = s.repondre;
    if (s.leve) ecritureQuiLeve(m, s.leve);
    if (s.ecrire) m.magasin.ecrire = s.ecrire;
    await passer(m);
  }
  const hors = (issues) => [...new Set(issues)].filter((i) => !LISTE.includes(i)).sort();
  assert.ok(ISSUES_VUES.size >= 18, `issues vues : ${[...ISSUES_VUES].sort().join(', ')}`);
  assert.deepEqual(hors([...ISSUES_VUES]), [], 'écrites par une passe, hors de la liste');
  // b. Les issues écrites EN CLAIR : dans lancerClassements365 (`issue: '…'`, `lue(L, '…'`) et dans le plan (`resultat(ctx, '…'`).
  const source = (nom) => readFileSync(join(ICI, '..', 'src', 'data', 'sources365', nom), 'utf8');
  const etapes = source('etapes365.js');
  const debut = etapes.indexOf('async function lancerClassements365(');
  const fin = etapes.indexOf('// [Lot D-2a (14/12/2026) : ajout, fin]', debut);
  assert.ok(debut > 0 && fin > debut, 'le corps de lancerClassements365 trouvé');
  const enClair = (texte) => [...texte.matchAll(/\bissue: '([a-z0-9-]+)'|\blue\(L, '([a-z0-9-]+)'/g)].map((x) => x[1] ?? x[2]);
  const duPlan = [...source('classements365.js').matchAll(/\bresultat\(ctx, '([a-z0-9-]+)'/g)].map((x) => x[1]);
  const ecritesEnClair = [...enClair(etapes.slice(debut, fin)), ...duPlan];
  assert.ok(new Set(ecritesEnClair).size >= 15, `issues en clair : ${[...new Set(ecritesEnClair)].join(', ')}`);
  assert.deepEqual(hors(ecritesEnClair), [], 'écrites en clair, hors de la liste');
  // Jumeaux : le même juge voit une issue inventée, dans un texte FABRIQUÉ et parmi des issues de passe FABRIQUÉES.
  assert.deepEqual(hors(enClair("faites[L] = { issue: 'inventee', lue: false, lignes: [] }; lue(L, 'autre-inventee');")), ['autre-inventee', 'inventee']);
  assert.deepEqual(hors([...ISSUES_VUES, 'inventee-par-une-passe']), ['inventee-par-une-passe']);
});

test('T177. (AC) Saison neuve (S + 1) du Championship, la ligne « pour information » saison-neuve-noms : un refus de l’écrivain, un refus du plan, une issue inattendue → ni ligne gardée ni clé notée « dite » ; la table passe à la passe suivante → la ligne dite alors, la clé notée ; une note à clé (zone inconnue) suit la même règle (jumeaux : écrite du premier coup → dite et notée)', async () => {
  const CHAMP = 'Championship';
  // FABRIQUÉ : la table 2025 du magasin (les clubs de 1.json) et sa marque de 365Scores (nom 365 « EFL Championship »).
  const t2025 = tableDe(reponse('1'), { league: CHAMP, tableName: 'Championship', season: 2025, deductions: { 21: -4 } });
  const marque2025 = { league: CHAMP, season: 2025, table_name: 'Championship', source: '365scores', fetched_at: LE_30_11, verifie_le: null, competition_365: 1, season_365: 123, stage_365: 1, group_365: null, nom_365: 'EFL Championship', phase_courante_365: 1 };
  const nouveau = (rep = () => avecVues(reponse('1'))) => monde({ ligues: { [CHAMP]: { tables: [t2025], marques: [marque2025] } }, reponses: { 1: rep } });
  const motifsDe = (r, L = CHAMP) => (r.details.faites[L]?.lignes ?? []).map((l) => l.motif);
  const noteeDite = (r, debut) => (r.details.notesDites ?? []).some((k) => k.startsWith(debut));
  const SNN = `saison-neuve-noms|${CHAMP}|`;
  const refusEcrivain = { refus: { motif: 'moins-de-joues', detail: 'essai : refus de l’écrivain' }, ecrites: 0, ordres: 0, verifiees: 0 };
  // Jumeau d'abord : écrite du premier coup → la ligne « pour information » dite, sa clé notée.
  const j = nouveau();
  const rj = await passer(j);
  assert.equal(rj.details.faites[CHAMP].issue, 'ecrite');
  assert.deepEqual(motifsDe(rj), ['saison-neuve-noms']);
  assert.equal(noteeDite(rj, SNN), true);
  // 1. L'écrivain refuse : la ligne du refus seule, rien de noté ; à la passe suivante (un match neuf), l'écrivain accepte :
  // la ligne « pour information » est dite à ce moment-là (elle n'avait pas été notée), et sa clé notée.
  const a = nouveau();
  const ecrire = a.magasin.ecrire.bind(a.magasin);
  let refuser = true;
  a.magasin.ecrire = (plan, o) => (refuser ? copie(refusEcrivain) : ecrire(plan, o));
  const ra = await passer(a);
  assert.deepEqual([ra.details.faites[CHAMP].issue, motifsDe(ra), noteeDite(ra, SNN)], ['refusee', ['moins-de-joues'], false]);
  assert.deepEqual(lignesDeLAlerte(ra), [[CHAMP, 'moins-de-joues']]);
  refuser = false;
  a.matchs.push(matchDe(CHAMP, '2026-12-10T19:00:00.000Z')); // FABRIQUÉ : un match neuf, L à relire
  const ra2 = await passer(a, '2026-12-10T23:30:00.000Z');
  assert.equal(ra2.details.faites[CHAMP].issue, 'ecrite');
  assert.deepEqual(motifsDe(ra2), ['saison-neuve-noms']);
  assert.equal(noteeDite(ra2, SNN), true);
  // 2. Le plan refuse (vue domicile d'une autre saison, FABRIQUÉE : vues-incoherentes) : la ligne du refus seule, rien de noté.
  const b = nouveau(() => {
    const v = avecVues(reponse('1'));
    v.domicile.standings[0].seasonNum += 1;
    return v;
  });
  const rb = await passer(b);
  assert.deepEqual([rb.details.faites[CHAMP].issue, rb.details.faites[CHAMP].motif, motifsDe(rb), noteeDite(rb, SNN)], ['refusee', 'vues-incoherentes', ['vues-incoherentes'], false]);
  // 3. Issue inattendue (vue extérieur sans données, FABRIQUÉE) : la ligne « forme » seule, rien de noté.
  const c = nouveau();
  c.repondre = (x) => (x.quoi === 'vue' && x.type === 3 ? null : undefined);
  const rc = await passer(c);
  assert.deepEqual([rc.details.faites[CHAMP].issue, motifsDe(rc), noteeDite(rc, SNN)], ['refusee', ['forme'], false]);
  // 4. Une NOTE à clé (mot de zone inconnu, FABRIQUÉ dans la réponse de l'EPL) : dite au résumé de la passe, mais notée « dite »
  // seulement quand la table passe (jumeau : écrivain d'accord → notée).
  const zone = () => {
    const rep = eplPour(7);
    const s = rep.standings[0];
    const num = s.rows.find((r) => r.destinationNum)?.destinationNum; // la zone d'un club de la table (FABRIQUÉ : renommée)
    s.destinations.find((d) => d.num === num).name = 'Zone inconnue de l’essai';
    return avecVues(rep);
  };
  const ZI = 'zone-inconnue|EPL|';
  const z = monde({ ligues: liguesEpl(['EPL']), reponses: { 7: zone } });
  z.magasin.ecrire = () => copie(refusEcrivain);
  const rz = await passer(z);
  assert.equal(rz.details.faites.EPL.issue, 'refusee');
  assert.ok(rz.details.notes.some((n) => n.league === 'EPL' && n.code === 'zone-inconnue'), 'la note est au résumé de la passe');
  assert.equal(noteeDite(rz, ZI), false);
  const zj = monde({ ligues: liguesEpl(['EPL']), reponses: { 7: zone } });
  const rzj = await passer(zj);
  assert.equal(rzj.details.faites.EPL.issue, 'ecrite');
  assert.equal(noteeDite(rzj, ZI), true);
});

test('T194. (T) Aucune compétition suivie MÊME SANS alerte d’avant (magasin des classements vide, ou une seule table trop vieille pour être suivie) : rien n’est lu, « warn », la phrase « Aucune compétition suivie : rien lu », dite à chaque passe tant que c’est vrai (jumeaux : une compétition suivie, rien à lire → « ok », aucune phrase ; avec une alerte d’avant → la phrase de W seule, pas les deux)', async () => {
  const PHRASE_T = / Aucune compétition suivie : rien lu, à regarder \(la liste du magasin des classements a-t-elle été lue \?\)\.$/;
  // 1. Magasin des classements vide, aucune alerte d'avant : avant le lot D-2e, « ok » et « 0 compétition lue sur 0 à lire. »
  //    sans un mot, à chaque passe.
  const v = monde({ ligues: {} });
  const rv = await passer(v);
  assert.deepEqual(appels(v), [], 'rien à lire');
  assert.equal(rv.status, 'warn');
  assert.match(rv.summary, PHRASE_T);
  assert.equal(rv.alert.value, null, 'aucune ligne d’alerte inventée');
  const rv2 = await passer(v, T0 + 3 * H);
  assert.equal(rv2.status, 'warn');
  assert.match(rv2.summary, PHRASE_T, 'redite à la passe suivante : c’est toujours vrai');
  // 2. Une seule table au magasin, de 2023 (FABRIQUÉE) : Serie A n'est pas suivie → pareil.
  const vieille = { tables: [{ ...tableEplPour('Serie A - Italy'), season: 2023 }], marques: [] };
  const w = monde({ ligues: { 'Serie A - Italy': vieille } });
  const rw = await passer(w);
  assert.deepEqual(appels(w), []);
  assert.equal(rw.status, 'warn');
  assert.match(rw.summary, PHRASE_T);
  // Jumeau : EPL suivie, lue après le dernier match (rien à lire ce jour-là) → « ok », aucune phrase.
  const lu = '2026-12-09T22:00:00.000Z';
  const j = monde({ ligues: liguesEpl(['EPL']), details: detailsLus(['EPL'], lu) });
  const rj = await passer(j);
  assert.deepEqual(appels(j), []);
  assert.equal(rj.status, 'ok');
  assert.doesNotMatch(rj.summary, /Aucune compétition suivie/);
  // Jumeau : magasin vide avec une alerte d'avant → la phrase de W (« alors que l’alerte avait des lignes »), une seule fois.
  const D = '2026-12-08T10:00:00.000Z';
  const alerte = { depuis: D, lignes: [{ league: 'Serie A - Italy', motif: 'introuvable', texte: 'x', depuis: D }], updatedAt: D };
  const a = monde({ ligues: {}, details: { alerte } });
  const ra = await passer(a);
  assert.equal(ra.status, 'warn');
  assert.equal(ra.summary.split('Aucune compétition suivie').length - 1, 1, ra.summary);
  assert.match(ra.summary, /alors que l’alerte avait des lignes/);
});

// =====================================================================================================================
// Lot D-2f (15/12/2026) : constat V de la relecture Fable du lot D-2d (décision du § 1 de la consigne du lot D-2f)
// =====================================================================================================================

/** Lot D-2f : une passe comme `passer`, qui rend en plus le budget de la passe (le VRAI, creerBudget365), pour le compter. */
async function passerAvecLeBudget(m, quand = m.t) {
  m.t = instant(quand);
  m.appels = [];
  const { ctx, p } = contexteDePasse(m);
  m.debutPasse = null;
  const etape = creerEtapes365(m.deps).find((e) => e.key === 'classements365');
  const r = await etape.run(ctx);
  noterLesIssues(r.details);
  m.details.classements365 = copie(r.details);
  if (r.alert !== undefined) m.alertes[r.alert.key] = copie(r.alert.value);
  return { r, budget: p.budget };
}

/**
 * FABRIQUÉ : une erreur HORS Erreur365 du client (un bogue), levée après `parties` requêtes notées dans sa santé (0 : levée
 * avant toute requête ; 1 ; 2 : une redemande). `requetes`, s'il est donné, est porté par l'erreur (le budget de la passe
 * le note alors lui-même : clientDeLaPasse365).
 */
function bogueDuClient(m, parties, message = 'essai : bogue du client', requetes = undefined) {
  const d = (m.parJour[jourUtc(m.t)] ??= {});
  d.classement = (d.classement ?? 0) + parties;
  const e = new TypeError(message);
  if (requetes !== undefined) e.requetes = requetes;
  return e;
}

test('T199. (V) Une erreur HORS Erreur365 du client (un bogue) sur la générale de la 2e compétition : échec d’ELLE SEULE (ligne « echec » avec le message, un essai du jour, rien d’écrit pour elle, aucune vue), la 1re écrite, la 3e lue ; détails et alerte RENDUS, « warn » ; la requête partie avant l’erreur COMPTE, pour D et pour le budget de la passe (celles que la santé du client a notées, au moins une, jamais deux fois) (jumeau : sans bogue, les trois écrites, 9 requêtes)', async () => {
  // [requêtes notées par la santé du client pendant l'appel, requêtes portées par l'erreur, requêtes comptées attendues]
  for (const [parties, portees, comptees] of [[1, undefined, 1], [0, undefined, 1], [2, undefined, 2], [2, 2, 2]]) {
    const quoi = `santé +${parties}, erreur.requetes ${portees}`;
    const m = monde({ ligues: liguesEpl(TROIS) });
    m.repondre = (a, mm) => (a.quoi === 'generale' && a.id === 7 ? bogueDuClient(mm, parties, 'essai : bogue du client', portees) : undefined);
    const avant = copie(m.ligues.EPL);
    const { r, budget } = await passerAvecLeBudget(m);
    assert.equal(r.status, 'warn', `${quoi} : ${r.summary}`);
    assert.ok('alert' in r, `${quoi} : l’alerte est rendue (pas de sortie par le filet)`);
    assert.equal(r.details.exception, undefined, quoi);
    assert.deepEqual(appels(m), [1, '1/2', '1/3', 7, 18, '18/2', '18/3'], `${quoi} : la 3e demandée, aucune vue pour la 2e`);
    assert.deepEqual(ecritesDe(m), ['Championship', 'Serie B - Italy'], quoi);
    assert.deepEqual(m.ligues.EPL, avant, `${quoi} : rien d’écrit pour la 2e`);
    assert.deepEqual(r.details.faites.EPL, { issue: 'echec', lue: false, lignes: [{ league: 'EPL', motif: 'echec', detail: "Erreur pendant la demande de la générale au client 365Scores : essai : bogue du client. Rien d'écrit pour elle ; nouvel essai à la passe suivante (2 par jour)." }] }, quoi);
    assert.equal(r.details.lus.EPL, undefined, `${quoi} : lus[L] n’avance pas`);
    assert.equal(r.details.lus.Championship.le, iso(T0), `${quoi} : la 1re lue, ses détails rendus`);
    assert.equal(r.details.lus['Serie B - Italy'].le, iso(T0), quoi);
    assert.deepEqual(r.details.essaisEnEchec, { EPL: { jour: '2026-12-10', n: 1 } }, quoi);
    assert.equal(r.details.arret, null, `${quoi} : une erreur seule n’arrête pas D`);
    assert.deepEqual(lignesDeLAlerte(r), [['EPL', 'echec']], quoi);
    assert.equal(r.changed, true, quoi);
    assert.equal(r.details.requetes, 6 + comptees, `${quoi} : le compte de D`);
    assert.equal(budget.depense.classement, 6 + comptees, `${quoi} : le budget de la passe (jamais deux fois)`);
    assert.equal(budget.depense.total, 6 + comptees, quoi);
    assert.match(r.summary, new RegExp(`, ${6 + comptees} requêtes\\.$`), quoi);
  }
  // Jumeau : sans bogue, les trois écrites, 9 requêtes comptées une fois.
  const j = monde({ ligues: liguesEpl(TROIS) });
  const { r: rj, budget: bj } = await passerAvecLeBudget(j);
  assert.deepEqual(ecritesDe(j), TROIS);
  assert.equal(rj.status, 'ok');
  assert.deepEqual(rj.details.essaisEnEchec, {});
  assert.equal(rj.details.requetes, 9);
  assert.equal(bj.depense.classement, 9);
});

test('T200. (V) Deux erreurs HORS Erreur365 du client, sans réussite entre elles (générales de la 1re et de la 2e) : arrêt « inattendue » pour la passe (son détail nomme la dernière), la 3e laissée avec la cause fixe de l’arrêt dans sa ligne « pas-relu », « warn » ; sur une VUE : échec de L, plus aucune vue de L, le texte nomme la vue (jumeau : bogue, écrite, bogue → une réussite entre les deux, aucun arrêt, les trois demandées)', async () => {
  const vieux = '2026-12-07T15:00:00.000Z'; // FABRIQUÉ : un match fini de chaque compétition, non lu depuis plus de 48 h
  const m = monde({ ligues: liguesEpl(TROIS), matchs: TROIS.map((L) => matchDe(L, vieux)) });
  m.repondre = (a, mm) => (a.quoi === 'generale' && a.id !== 18 ? bogueDuClient(mm, 1, `essai : bogue du client (${a.id})`) : undefined);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, 7], 'plus aucune requête après la 2e');
  assert.equal(m.ecritures.length, 0);
  // Lot D-2h (constat g-A) : attendus changés, les textes de la règle prudente (« sans réussite entre elles »).
  assert.deepEqual(r.details.arret, { raison: 'inattendue', nature: 'inattendue', statut: null, detail: 'Deux compétitions en erreur, sans réussite entre elles (la dernière : EPL, pendant la demande de la générale au client 365Scores : essai : bogue du client (7)) : le client 365Scores est sans doute en cause. Arrêt de D pour la passe.' });
  assert.deepEqual(r.details.reste, ['Serie B - Italy']);
  assert.deepEqual(r.details.essaisEnEchec, { Championship: { jour: '2026-12-10', n: 1 }, EPL: { jour: '2026-12-10', n: 1 } });
  assert.equal(texteDe(r, 'Serie B - Italy', 'pas-relu'), 'Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 16 h 00. Cause : erreurs inattendues, sans réussite entre elles : arrêt de D pour la passe.');
  assert.equal(r.status, 'warn');
  assert.equal(r.details.requetes, 2);
  assert.ok(r.summary.endsWith(`. ${r.details.arret.detail}`), r.summary);
  // Sur une VUE (la générale de la 1re a répondu) : la vue domicile en bogue → échec, aucune vue extérieur ; puis la vue
  // extérieur en bogue → échec. La 2e compétition est écrite dans les deux cas.
  for (const [type, nom, attendus] of [[2, 'domicile', [1, '1/2', 7, '7/2', '7/3']], [3, 'extérieur', [1, '1/2', '1/3', 7, '7/2', '7/3']]]) {
    const v = monde({ ligues: liguesEpl(['Championship', 'EPL']) });
    v.repondre = (a, mm) => (a.quoi === 'vue' && a.id === 1 && a.type === type ? bogueDuClient(mm, 1) : undefined);
    const rv = await passer(v);
    assert.deepEqual(appels(v), attendus, nom);
    assert.deepEqual(ecritesDe(v), ['EPL'], nom);
    assert.equal(texteDe(rv, 'Championship', 'echec'), `Erreur pendant la demande de la vue ${nom} au client 365Scores : essai : bogue du client. Rien d'écrit pour elle ; nouvel essai à la passe suivante (2 par jour).`, nom);
    assert.equal(rv.details.faites.Championship.issue, 'echec', nom);
    assert.equal(rv.details.arret, null, nom);
    assert.equal(rv.status, 'warn', nom);
  }
  // Jumeau : bogue, écrite, bogue → une réussite entre les deux erreurs (règle prudente : deux compétitions en erreur, sans
  // réussite entre elles) : aucun arrêt, les trois demandées.
  const j = monde({ ligues: liguesEpl(TROIS) });
  j.repondre = (a, mm) => (a.quoi === 'generale' && a.id !== 7 ? bogueDuClient(mm, 1) : undefined);
  const rj = await passer(j);
  assert.deepEqual(generales(j), [1, 7, 18]);
  assert.deepEqual(ecritesDe(j), ['EPL']);
  assert.equal(rj.details.arret, null);
  assert.deepEqual(lignesDeLAlerte(rj), [['Championship', 'echec'], ['Serie B - Italy', 'echec']]);
});

// =====================================================================================================================
// Lot D-2g (15/12/2026) : constats f-B, f-L et f-M de la relecture Fable du lot D-2f (décisions du § 1 de la consigne D-2g)
// =====================================================================================================================

/**
 * Lot D-2h (constat g-A) : le détail attendu d'un arrêt « deux compétitions en erreur, sans réussite entre elles ».
 * Lot D-3 (f-4, attendu changé) : l'arrêt « magasin » ne dit plus « la base est sans doute en cause » : « la dernière des
 * deux erreurs venait de la base », et « ; la première venait de 365Scores » quand la première venait du client
 * (`premiere` = 'client'). L'arrêt « inattendue » (`cause` = 'client') ne change pas.
 * Lot D-3b (constat i-C, attendu changé) : « la dernière des deux erreurs venait de D ou de la base » (la lecture des
 * tables, le plan ou l'écriture : une erreur du plan vient de D, pas de la base).
 */
const detailDeuxEnErreur = (L, ou, message, cause, premiere = 'base') => `Deux compétitions en erreur, sans réussite entre elles (la dernière : ${L}, pendant ${ou} : ${message}) : ${cause === 'client' ? 'le client 365Scores est sans doute en cause' : `la dernière des deux erreurs venait de D ou de la base${premiere === 'client' ? ' ; la première venait de 365Scores' : ''}`}. Arrêt de D pour la passe.`;
/** Lot D-2h (constat g-A) : les Erreur365 connues de la générale qui n'arrêtent pas D seules (g-E : la panne seule comprise). */
const CONNUES_SANS_ARRET = [
  ['introuvable', () => erreur('introuvable', 404), [['EPL', 'introuvable']]],
  ['vide hors saison', () => erreur('vide'), []],
  ['panne seule (503)', () => erreur('serveur', 503), []]
];

test('T206. (f-B, réécrit au lot D-2h : g-A et g-E) Règle prudente : une Erreur365 CONNUE de la générale (introuvable, vide hors saison, panne seule) n’est pas une réussite et ne remet pas la série à zéro : bogue, connue, bogue → arrêt « inattendue » à la 3e (le détail la nomme), la 4e laissée avec la cause de l’arrêt (sa ligne « pas-relu ») ; jumeau de T200 gardé : bogue, sautée par le mémo (aucun appel), bogue → arrêt « inattendue »', async () => {
  // 1. Bogue, Erreur365 connue sans arrêt, bogue : deux compétitions en erreur sans réussite entre elles → arrêt à la 3e.
  // QUATRE sans match (lecture du mardi, par nom : 1, 7, 17, 18).
  for (const [quoi, connue, ligneDuMilieu] of CONNUES_SANS_ARRET) {
    const m = monde({ ligues: liguesEpl(QUATRE) });
    m.repondre = (a, mm) => (a.quoi !== 'generale' ? undefined : a.id === 7 ? connue() : bogueDuClient(mm, 1, `essai : bogue du client (${a.id})`));
    const r = await passer(m);
    assert.deepEqual(generales(m), [1, 7, 17], `${quoi} : plus aucune demande après la 3e`);
    assert.deepEqual(appels(m), [1, 7, 17], `${quoi} : aucune vue`);
    assert.deepEqual(r.details.arret, { raison: 'inattendue', nature: 'inattendue', statut: null, detail: detailDeuxEnErreur('Serie A - Italy', 'la demande de la générale au client 365Scores', 'essai : bogue du client (17)', 'client') }, quoi);
    assert.deepEqual(r.details.reste, ['Serie B - Italy'], `${quoi} : la 4e laissée`);
    assert.deepEqual(r.details.essaisEnEchec, { Championship: { jour: '2026-12-10', n: 1 }, 'Serie A - Italy': { jour: '2026-12-10', n: 1 } }, quoi);
    assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec'], ...ligneDuMilieu, ['Serie A - Italy', 'echec']], quoi);
    assert.equal(m.ecritures.length, 0, `${quoi} : rien d’écrit`);
    assert.equal(r.status, 'warn', quoi);
  }
  // 1 bis. La 4e laissée avec la CAUSE de l'arrêt : sa ligne « pas-relu » (un match fini de chaque compétition, non lu
  // depuis plus de 48 h, FABRIQUÉ comme T200 : lecture « de la nuit », même ordre). Pas pour « vide hors saison » : une
  // compétition hors saison n'a aucun match, et la 4e n'aurait alors pas de ligne « pas-relu ».
  for (const [quoi, connue] of CONNUES_SANS_ARRET.filter(([q]) => q !== 'vide hors saison')) {
    const m = monde({ ligues: liguesEpl(QUATRE), matchs: QUATRE.map((L) => matchDe(L, '2026-12-07T15:00:00.000Z')) });
    m.repondre = (a, mm) => (a.quoi !== 'generale' ? undefined : a.id === 7 ? connue() : bogueDuClient(mm, 1, `essai : bogue du client (${a.id})`));
    const r = await passer(m);
    assert.deepEqual(generales(m), [1, 7, 17], `${quoi} (nuit) : plus aucune demande après la 3e`);
    assert.equal(r.details.arret?.raison, 'inattendue', `${quoi} (nuit)`);
    assert.deepEqual(r.details.reste, ['Serie B - Italy'], `${quoi} (nuit)`);
    assert.equal(texteDe(r, 'Serie B - Italy', 'pas-relu'), 'Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 16 h 00. Cause : erreurs inattendues, sans réussite entre elles : arrêt de D pour la passe.', `${quoi} (nuit)`);
  }
  // 2. Jumeau : bogue, SAUTÉE par le mémo (match d'EPL en cours : aucun appel), bogue → arrêt « inattendue » (la sautée ne
  // remet pas la série à zéro : elle ne dit rien du client). Mémo FABRIQUÉ comme T63b.
  const s = monde({
    ligues: liguesEpl(TROIS),
    jours: { '2026-12-09': [{ id: 4999001, competitionId: 7, startTime: '2026-12-09T23:30:00+00:00', statusGroup: 3 }], '2026-12-10': [] }
  });
  s.repondre = (a, mm) => (a.quoi === 'generale' && a.id !== 7 ? bogueDuClient(mm, 1, `essai : bogue du client (${a.id})`) : undefined);
  const rs = await passer(s, '2026-12-10T00:40:00.000Z');
  assert.deepEqual(appels(s), [1, 18], 'EPL sautée, sans appel');
  assert.equal(rs.details.faites.EPL.issue, 'sautee');
  assert.deepEqual(rs.details.arret, { raison: 'inattendue', nature: 'inattendue', statut: null, detail: 'Deux compétitions en erreur, sans réussite entre elles (la dernière : Serie B - Italy, pendant la demande de la générale au client 365Scores : essai : bogue du client (18)) : le client 365Scores est sans doute en cause. Arrêt de D pour la passe.' });
  assert.equal(rs.status, 'warn');
});

test('T207. (f-L) Une erreur inconnue du client sur un appel à cheval sur minuit UTC (une requête notée le jour J, la redemande le jour J + 1, puis le bogue) : les DEUX requêtes comptées, pour D et pour le budget de la passe (les compteurs « classement » des deux jours de la santé du client) ; jumeau : le même appel sans changer de jour → deux aussi', async () => {
  for (const minuit of [true, false]) {
    const quoi = minuit ? 'à cheval sur minuit UTC' : 'le même jour';
    const m = monde({ ligues: liguesEpl(TROIS) });
    m.repondre = (a, mm) => {
      if (!(a.quoi === 'generale' && a.id === 7)) return undefined;
      const noter = () => {
        const d = (mm.parJour[jourUtc(mm.t)] ??= {});
        d.classement = (d.classement ?? 0) + 1;
      };
      noter(); // la 1re requête, le jour J
      if (minuit) mm.t = Date.parse('2026-12-10T00:00:05.000Z'); // FABRIQUÉ : minuit UTC passé pendant l'appel
      noter(); // la redemande (jour J + 1 si minuit est passé)
      return new TypeError('essai : bogue du client après la redemande');
    };
    const { r, budget } = await passerAvecLeBudget(m, '2026-12-09T23:59:50.000Z');
    assert.deepEqual(appels(m), [1, '1/2', '1/3', 7, 18, '18/2', '18/3'], quoi);
    assert.equal(r.details.faites.EPL.issue, 'echec', quoi);
    if (minuit) assert.deepEqual(Object.keys(m.parJour).sort(), ['2026-12-09', '2026-12-10'], `${quoi} : deux jours notés par la santé`);
    assert.equal(r.details.requetes, 8, `${quoi} : 3 + 2 + 3 requêtes pour D`);
    assert.equal(budget.depense.classement, 8, `${quoi} : le budget de la passe`);
    assert.equal(budget.depense.total, 8, quoi);
  }
});

/** Lot D-2g (f-M) : une passe comme `passer`, où `retoucher(p)` change l'état de la passe (budget, client) avant l'étape. */
async function passerEnRetouchant(m, retoucher, quand = m.t) {
  m.t = instant(quand);
  m.appels = [];
  const { ctx, p } = contexteDePasse(m);
  m.debutPasse = null;
  retoucher(p);
  const etape = creerEtapes365(m.deps).find((e) => e.key === 'classements365');
  const r = await etape.run(ctx);
  noterLesIssues(r.details);
  m.details.classements365 = copie(r.details);
  if (r.alert !== undefined) m.alertes[r.alert.key] = copie(r.alert.value);
  return r;
}

test('T208. (f-M) Jumeau de T62 : une exception HORS du client et hors des « try » de la boucle, APRÈS une première compétition écrite (le budget de la passe qui lève au tour de la 2e, FABRIQUÉ) : « error », aucune clé alert, l’alerte et les détails d’avant gardés (sansPerteSurException365), la 1re écrite au magasin (rien défait)', async () => {
  const m = monde({ ligues: liguesEpl(TROIS) });
  m.repondre = (a) => (a.id === 1 ? erreur('introuvable', 404) : undefined);
  const r1 = await passer(m);
  assert.deepEqual(lignesDeLAlerte(r1), [['Championship', 'introuvable']]);
  assert.deepEqual(ecritesDe(m), ['EPL', 'Serie B - Italy']);
  const alerteAvant = copie(m.alertes.classements365);
  // Passe suivante : un match neuf pour EPL et Serie B, et 365Scores qui le compte (FABRIQUÉ) : les deux à lire, EPL d'abord.
  m.matchs.push(matchDe('EPL', '2026-12-10T19:00:00.000Z'), matchDe('Serie B - Italy', '2026-12-10T19:00:00.000Z'));
  m.reponses[7] = () => avecVues(unMatchDePlus365(eplPour(7), 0));
  m.reponses[18] = () => avecVues(unMatchDePlus365(eplPour(18), 0));
  const n0 = m.ecritures.length;
  const r2 = await passerEnRetouchant(m, (p) => {
    const restant = p.budget.restant.bind(p.budget);
    p.budget.restant = () => {
      if (m.ecritures.length > n0) throw new TypeError('essai : bogue du budget de la passe'); // FABRIQUÉ
      return restant();
    };
  }, '2026-12-10T23:30:00.000Z');
  assert.deepEqual(appels(m), [7, '7/2', '7/3'], 'EPL lue avec ses vues, Serie B jamais demandée');
  assert.deepEqual(m.ecritures.slice(n0).map((e) => e.plan.league), ['EPL'], 'la 1re de la passe écrite avant l’exception');
  assert.ok(m.ecritures.slice(n0)[0].plan.ecritures.length > 0, 'une vraie écriture');
  assert.equal(r2.status, 'error');
  assert.ok(!('alert' in r2), 'aucune clé alert : l’alerte d’avant reste');
  assert.deepEqual(m.alertes.classements365, alerteAvant);
  assert.deepEqual(r2.details.lus, r1.details.lus, 'les détails d’avant');
  assert.deepEqual(r2.details.alerte, r1.details.alerte);
  assert.equal(r2.details.exceptionsDeSuite, 1);
  assert.match(r2.details.exception, /bogue du budget de la passe/);
});

test('T209. (f-M) Les cas mêlés de V (jumeaux de T200) : la base puis le client (l’écriture de la 1re lève, la générale de la 2e en bogue) → arrêt « inattendue » ; le client puis la base (la générale de la 1re en bogue, l’écriture de la 2e lève) → arrêt « magasin » ; la 3e laissée dans les deux cas (la raison suit la DERNIÈRE des deux erreurs)', async () => {
  // 1. La base puis le client.
  const a = monde({ ligues: liguesEpl(TROIS) });
  ecritureQuiLeve(a, (L) => (L === 'Championship' ? new Error('essai : no such table: standings_official_sources') : null));
  a.repondre = (x, mm) => (x.quoi === 'generale' && x.id === 7 ? bogueDuClient(mm, 1) : undefined);
  const ra = await passer(a);
  assert.deepEqual(appels(a), [1, '1/2', '1/3', 7], 'base puis client : plus rien après la 2e');
  // Lot D-2h (constat g-A) : attendus des deux détails changés (le texte de la règle prudente) ; raisons inchangées.
  assert.deepEqual(ra.details.arret, { raison: 'inattendue', nature: 'inattendue', statut: null, detail: 'Deux compétitions en erreur, sans réussite entre elles (la dernière : EPL, pendant la demande de la générale au client 365Scores : essai : bogue du client) : le client 365Scores est sans doute en cause. Arrêt de D pour la passe.' });
  assert.deepEqual(ra.details.reste, ['Serie B - Italy']);
  assert.deepEqual(lignesDeLAlerte(ra).filter(([, motif]) => motif === 'echec'), [['Championship', 'echec'], ['EPL', 'echec']]);
  assert.equal(a.ecritures.length, 0);
  assert.equal(ra.status, 'warn');
  // 2. Le client puis la base.
  const b = monde({ ligues: liguesEpl(TROIS) });
  b.repondre = (x, mm) => (x.quoi === 'generale' && x.id === 1 ? bogueDuClient(mm, 1) : undefined);
  ecritureQuiLeve(b, (L) => (L === 'EPL' ? new Error('essai : no such table: standings_official_sources') : null));
  const rb = await passer(b);
  assert.deepEqual(appels(b), [1, 7, '7/2', '7/3'], 'client puis base : plus rien après la 2e');
  // Lot D-3 (f-4) : attendu changé : « la dernière des deux erreurs venait de la base ; la première venait de 365Scores ».
  // Lot D-3b (i-C) : attendu changé : « … venait de D ou de la base ; la première venait de 365Scores ».
  assert.deepEqual(rb.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: 'Deux compétitions en erreur, sans réussite entre elles (la dernière : EPL, pendant l’écriture : essai : no such table: standings_official_sources) : la dernière des deux erreurs venait de D ou de la base ; la première venait de 365Scores. Arrêt de D pour la passe.' });
  assert.deepEqual(rb.details.reste, ['Serie B - Italy']);
  assert.deepEqual(lignesDeLAlerte(rb).filter(([, motif]) => motif === 'echec'), [['Championship', 'echec'], ['EPL', 'echec']]);
  assert.equal(b.ecritures.length, 0);
  assert.equal(rb.status, 'warn');
});

// =====================================================================================================================
// Lot D-2h (15/12/2026) : constat g-A de la relecture Fable du lot D-2g (règle prudente du § 1 de la consigne D-2h :
// « deux compétitions en erreur, sans réussite entre elles » ; seule une réussite remet la série à zéro)
// =====================================================================================================================

/** FABRIQUÉ : l'erreur de base de T103 et T209 (la table des marques absente : une erreur hors verrou). */
const erreurDeBase = () => new Error('essai : no such table: standings_official_sources');

test('T210. (g-A) Base, Erreur365 connue de la générale (introuvable), base : deux compétitions en erreur sans réussite entre elles → arrêt « magasin » à la 3e (le détail la nomme), la 4e laissée, rien d’écrit (jumeau : base, introuvable, ÉCRITE, base → aucun arrêt, les quatre demandées)', async () => {
  const m = monde({ ligues: liguesEpl(QUATRE) });
  ecritureQuiLeve(m, (L) => (L === 'Championship' || L === 'Serie A - Italy' ? erreurDeBase() : null));
  m.repondre = (a) => (a.quoi === 'generale' && a.id === 7 ? erreur('introuvable', 404) : undefined);
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, '1/2', '1/3', 7, 17, '17/2', '17/3'], 'plus aucune demande après la 3e');
  assert.deepEqual(r.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('Serie A - Italy', 'l’écriture', 'essai : no such table: standings_official_sources', 'base') });
  assert.deepEqual(r.details.reste, ['Serie B - Italy'], 'la 4e laissée');
  assert.deepEqual(r.details.essaisEnEchec, { Championship: { jour: '2026-12-10', n: 1 }, 'Serie A - Italy': { jour: '2026-12-10', n: 1 } });
  assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec'], ['EPL', 'introuvable'], ['Serie A - Italy', 'echec']]);
  assert.equal(m.ecritures.length, 0, 'rien d’écrit');
  assert.equal(r.status, 'warn');
  // Jumeau : Serie A ÉCRITE entre les deux erreurs de base (une réussite) → aucun arrêt, Serie B demandée.
  const j = monde({ ligues: liguesEpl(QUATRE) });
  ecritureQuiLeve(j, (L) => (L === 'Championship' || L === 'Serie B - Italy' ? erreurDeBase() : null));
  j.repondre = (a) => (a.quoi === 'generale' && a.id === 7 ? erreur('introuvable', 404) : undefined);
  const rj = await passer(j);
  assert.deepEqual(appels(j), [1, '1/2', '1/3', 7, 17, '17/2', '17/3', 18, '18/2', '18/3']);
  assert.deepEqual(ecritesDe(j), ['Serie A - Italy']);
  assert.equal(rj.details.arret, null, `aucun arrêt (${rj.details.arret?.detail})`);
  assert.deepEqual(lignesDeLAlerte(rj), [['Championship', 'echec'], ['EPL', 'introuvable'], ['Serie B - Italy', 'echec']]);
});

test('T211. (g-A) Bogue, générale LUE puis vue domicile en Erreur365 connue (introuvable ; panne seule), bogue : la générale seule n’est pas une réussite (la remise « dès la générale lue » ôtée) → arrêt « inattendue » à la 3e, la 4e laissée (jumeau : les vues d’EPL répondent, EPL écrite → aucun arrêt) ; lot D-3 (h-B) : la VUE comme SECOND échec de la série (générale de la 1re en bogue, générale de la 2e lue puis sa vue domicile, ou extérieur, en BOGUE → arrêt « inattendue » qui nomme la demande de la vue ; le plan de la 2e avec ses vues qui lève → arrêt « magasin » qui le nomme), la 3e laissée, rien d’écrit', async () => {
  for (const [quoi, connue, ligneDuMilieu] of [['introuvable', () => erreur('introuvable', 404), [['EPL', 'introuvable']]], ['panne seule (503)', () => erreur('serveur', 503), []]]) {
    const m = monde({ ligues: liguesEpl(QUATRE) });
    m.repondre = (a, mm) => {
      if (a.quoi === 'generale' && a.id !== 7) return bogueDuClient(mm, 1, `essai : bogue du client (${a.id})`);
      if (a.quoi === 'vue' && a.id === 7 && a.type === 2) return connue();
      return undefined;
    };
    const r = await passer(m);
    assert.deepEqual(appels(m), [1, 7, '7/2', 17], `${quoi} : la générale d’EPL lue, sa vue domicile en erreur, plus rien après la 3e`);
    assert.deepEqual(r.details.arret, { raison: 'inattendue', nature: 'inattendue', statut: null, detail: detailDeuxEnErreur('Serie A - Italy', 'la demande de la générale au client 365Scores', 'essai : bogue du client (17)', 'client') }, quoi);
    assert.deepEqual(r.details.reste, ['Serie B - Italy'], `${quoi} : la 4e laissée`);
    assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec'], ...ligneDuMilieu, ['Serie A - Italy', 'echec']], quoi);
    assert.equal(m.ecritures.length, 0, `${quoi} : rien d’écrit`);
    assert.equal(r.status, 'warn', quoi);
  }
  // Jumeau : les vues d'EPL répondent, EPL écrite (une réussite) → aucun arrêt, les quatre demandées.
  const j = monde({ ligues: liguesEpl(QUATRE) });
  j.repondre = (a, mm) => (a.quoi === 'generale' && (a.id === 1 || a.id === 17) ? bogueDuClient(mm, 1, `essai : bogue du client (${a.id})`) : undefined);
  const rj = await passer(j);
  assert.deepEqual(appels(j), [1, 7, '7/2', '7/3', 17, 18, '18/2', '18/3']);
  assert.deepEqual(ecritesDe(j), ['EPL', 'Serie B - Italy']);
  assert.equal(rj.details.arret, null, `aucun arrêt (${rj.details.arret?.detail})`);
  // Lot D-3 (constat h-B) : jumeaux, la VUE comme SECOND échec de la série (etapes365.js : les trois appels qui jugent avec
  // `echecJusteAvant`, sur la vue domicile, la vue extérieur et le plan avec les vues). TROIS : Championship (1), EPL (7),
  // Serie B (18). La générale de Championship en bogue (1er échec) ; la générale d'EPL lue (pas une réussite), puis sa vue
  // domicile, ou extérieur, en BOGUE (2e échec) → arrêt « inattendue » qui nomme la demande de la vue, Serie B laissée.
  for (const [type, nom, attendus] of [[2, 'domicile', [1, 7, '7/2']], [3, 'extérieur', [1, 7, '7/2', '7/3']]]) {
    const v = monde({ ligues: liguesEpl(TROIS) });
    v.repondre = (a, mm) => {
      if (a.quoi === 'generale' && a.id === 1) return bogueDuClient(mm, 1, 'essai : bogue du client (1)');
      if (a.quoi === 'vue' && a.id === 7 && a.type === type) return bogueDuClient(mm, 1, `essai : bogue du client (7/${type})`);
      return undefined;
    };
    const rv = await passer(v);
    assert.deepEqual(appels(v), attendus, `vue ${nom} en bogue : plus rien après elle`);
    assert.deepEqual(rv.details.arret, { raison: 'inattendue', nature: 'inattendue', statut: null, detail: detailDeuxEnErreur('EPL', `la demande de la vue ${nom} au client 365Scores`, `essai : bogue du client (7/${type})`, 'client') }, `vue ${nom}`);
    assert.deepEqual(rv.details.reste, ['Serie B - Italy'], `vue ${nom} : la 3e laissée`);
    assert.deepEqual(lignesDeLAlerte(rv), [['Championship', 'echec'], ['EPL', 'echec']], `vue ${nom}`);
    assert.equal(v.ecritures.length, 0, `vue ${nom} : rien d’écrit`);
    assert.equal(rv.status, 'warn', `vue ${nom}`);
  }
  // … et le plan d'EPL AVEC ses vues qui lève (l'annuaire lève une fois la vue extérieur d'EPL rendue, FABRIQUÉ comme T102 c)
  // → arrêt « magasin » (la dernière erreur n'est pas du client) qui nomme le plan avec les vues, Serie B laissée.
  const p = monde({ ligues: liguesEpl(TROIS) });
  let leverP = false;
  p.repondre = (a, mm) => {
    leverP = a.quoi === 'vue' && a.id === 7 && a.type === 3;
    return a.quoi === 'generale' && a.id === 1 ? bogueDuClient(mm, 1, 'essai : bogue du client (1)') : undefined;
  };
  p.deps.clubDe365 = (id) => {
    if (leverP) throw new TypeError('essai : annuaire illisible avec les vues');
    return clubDe(id);
  };
  const rp = await passer(p);
  assert.deepEqual(appels(p), [1, 7, '7/2', '7/3'], 'le plan avec les vues lève : plus rien après lui');
  assert.equal(rp.details.arret?.raison, 'magasin', `le plan avec les vues (${rp.details.arret?.detail})`);
  // Lot D-3b (constat i-B) : le détail ENTIER (la première erreur venait du client : « ; la première venait de 365Scores »).
  assert.deepEqual(rp.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('EPL', 'le plan avec les vues', 'essai : annuaire illisible avec les vues', 'base', 'client') });
  assert.deepEqual(rp.details.reste, ['Serie B - Italy'], 'le plan avec les vues : la 3e laissée');
  assert.deepEqual(lignesDeLAlerte(rp), [['Championship', 'echec'], ['EPL', 'echec']]);
  assert.equal(p.ecritures.length, 0, 'le plan avec les vues : rien d’écrit');
});

test('T212. (g-A) Base, REFUSÉE (rien d’écrit : le plan refuse « forme » ; l’écrivain refuse « moins-de-joues »), base : une refusée est une RÉUSSITE (toutes les demandes ont répondu, le magasin n’a pas levé) → aucun arrêt, les trois demandées (jumeau : base, panne seule de la générale, base → arrêt « magasin »)', async () => {
  const sansStage = () => {
    const r = avecVues(eplPour(7));
    for (const v of Object.values(r)) delete v.standings[0].stageNum; // FABRIQUÉ comme T106
    return r;
  };
  const REFUS = { motif: 'moins-de-joues', detail: 'essai : refus de l’écrivain' };
  const refuserEPL = (m) => {
    const ecrire = m.magasin.ecrire.bind(m.magasin);
    m.magasin.ecrire = (plan, o) => (plan.league === 'EPL' ? { refus: { ...REFUS }, ecrites: 0, ordres: 0, verifiees: 0 } : ecrire(plan, o));
  };
  const scenes = [
    ['le plan refuse « forme »', (m) => { m.reponses[7] = sansStage; }, [1, '1/2', '1/3', 7, 18, '18/2', '18/3'], 'forme'],
    ['l’écrivain refuse « moins-de-joues »', refuserEPL, [1, '1/2', '1/3', 7, '7/2', '7/3', 18, '18/2', '18/3'], 'moins-de-joues']
  ];
  for (const [quoi, poser, attendus, motif] of scenes) {
    const m = monde({ ligues: liguesEpl(TROIS) });
    const avant = copie(m.ligues.EPL);
    poser(m);
    ecritureQuiLeve(m, (L) => (L !== 'EPL' ? erreurDeBase() : null));
    const r = await passer(m);
    assert.deepEqual(appels(m), attendus, `${quoi} : les trois demandées`);
    assert.equal(r.details.arret, null, `${quoi} : aucun arrêt (${r.details.arret?.detail})`);
    assert.equal(r.details.faites.EPL.issue, 'refusee', quoi);
    assert.equal(r.details.faites.EPL.motif, motif, quoi);
    assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec'], ['EPL', motif], ['Serie B - Italy', 'echec']], quoi);
    assert.deepEqual(m.ligues.EPL, avant, `${quoi} : rien d’écrit pour EPL`);
    assert.deepEqual(ecritesDe(m), [], quoi);
    assert.equal(r.status, 'warn', quoi);
  }
  // Jumeau : EPL en panne seule (503) sur la générale (une Erreur365 connue : pas une réussite) → arrêt « magasin » à la 3e.
  const j = monde({ ligues: liguesEpl(TROIS) });
  ecritureQuiLeve(j, (L) => (L !== 'EPL' ? erreurDeBase() : null));
  j.repondre = (a) => (a.quoi === 'generale' && a.id === 7 ? erreur('serveur', 503) : undefined);
  const rj = await passer(j);
  assert.deepEqual(appels(j), [1, '1/2', '1/3', 7, 18, '18/2', '18/3']);
  assert.deepEqual(rj.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('Serie B - Italy', 'l’écriture', 'essai : no such table: standings_official_sources', 'base') });
  assert.deepEqual(rj.details.reste, []);
  assert.deepEqual(lignesDeLAlerte(rj), [['Championship', 'echec'], ['Serie B - Italy', 'echec']]);
});

// =====================================================================================================================
// Lot D-3 (15/12/2026) : constats h-A et h-B de la relecture Fable du lot D-2h (essais seuls : le code est juste) et
// textes f-4 (point 4 de reponses-D-2f.md, § 1 de la consigne D-3)
// =====================================================================================================================

/** FABRIQUÉ (comme T17d, mais dans la générale) : un match d'EPL en cours dans la liste des matchs de la réponse. */
const EPL_EN_COURS = { competitionId: 7, seasonNum: 132, stageNum: 1, startTime: '2026-12-09T22:00:00+00:00', statusGroup: 3 };

test('T214. (h-A) Toute RÉUSSITE remet la série « deux en erreur » à zéro, au-delà d’« écrite » et « refusée » : base, X, base → aucun arrêt, les trois demandées, pour X = un match EN COURS dans la générale d’EPL (rien d’écrit, L pas lue), une TABLE CHANGÉE pendant la lecture (refus « table-changee » de l’écrivain), et 365Scores EN RETARD d’un match (« retard-365 ») (jumeau : X = panne seule de la générale, une Erreur365 connue → arrêt « magasin » à la 3e)', async () => {
  // TROIS : Championship (1), EPL (7), Serie B (18) ; l'écriture de Championship et de Serie B lève (erreur de base).
  const tableChangeePourEPL = (m) => {
    const ecrire = m.magasin.ecrire.bind(m.magasin);
    m.magasin.ecrire = (plan, o) => (plan.league === 'EPL' ? { refus: { motif: 'table-changee', detail: '« Premier League » a changé depuis la lecture (essai)' }, ecrites: 0, ordres: 0, verifiees: 0 } : ecrire(plan, o));
  };
  // retard-365 (FABRIQUÉ comme T109) : la table d'EPL gardée égale à la réponse (relevé du 30/11), un match d'EPL du 08/12
  // qui compte, lu pour la dernière fois le 07/12 ; Championship et Serie B ont un match de moins au magasin (une écriture
  // due) et un match le 08/12 aussi : lecture « de la nuit », par nom (1, 7, 18), comme les deux autres scènes.
  const enRetard = {
    ligues: { ...liguesEpl(['Championship', 'Serie B - Italy']), ...liguesEpl(['EPL'], { change: false }) },
    matchs: TROIS.map((L) => matchDe(L, '2026-12-08T20:00:00.000Z')),
    details: detailsLus(TROIS, '2026-12-07T12:00:00.000Z')
  };
  const scenes = [
    ['en cours', { ligues: liguesEpl(TROIS) }, (m) => {
      m.reponses[7] = () => {
        const r = avecVues(eplPour(7));
        r.generale.games = [...(r.generale.games ?? []), copie(EPL_EN_COURS)];
        return r;
      };
    }, [1, '1/2', '1/3', 7, 18, '18/2', '18/3'], 'en-cours'],
    ['table changée', { ligues: liguesEpl(TROIS) }, tableChangeePourEPL, [1, '1/2', '1/3', 7, '7/2', '7/3', 18, '18/2', '18/3'], 'table-changee'],
    ['retard-365', enRetard, () => {}, [1, '1/2', '1/3', 7, 18, '18/2', '18/3'], 'retard-365']
  ];
  for (const [quoi, o, poser, attendus, issue] of scenes) {
    const m = monde(o);
    const avant = copie(m.ligues.EPL);
    poser(m);
    ecritureQuiLeve(m, (L) => (L !== 'EPL' ? erreurDeBase() : null));
    const r = await passer(m);
    assert.deepEqual(appels(m), attendus, `${quoi} : les trois demandées`);
    assert.equal(r.details.arret, null, `${quoi} : aucun arrêt (${r.details.arret?.detail})`);
    assert.equal(r.details.faites.EPL.issue, issue, quoi);
    assert.equal(r.details.faites.EPL.lue, false, `${quoi} : EPL pas lue`);
    assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec'], ['Serie B - Italy', 'echec']], quoi);
    assert.deepEqual(r.details.essaisEnEchec, { Championship: { jour: '2026-12-10', n: 1 }, 'Serie B - Italy': { jour: '2026-12-10', n: 1 } }, quoi);
    assert.deepEqual(m.ligues.EPL, avant, `${quoi} : rien d’écrit pour EPL`);
    assert.deepEqual(ecritesDe(m), [], quoi);
    assert.equal(r.status, 'warn', quoi);
  }
  // Jumeau : EPL en panne seule (503) sur la générale (une Erreur365 connue : pas une réussite) → arrêt « magasin » à la 3e.
  // (Le texte de l'arrêt est jugé par T210, T212 et T215 ; ici, la raison seule.)
  const j = monde({ ligues: liguesEpl(TROIS) });
  ecritureQuiLeve(j, (L) => (L !== 'EPL' ? erreurDeBase() : null));
  j.repondre = (a) => (a.quoi === 'generale' && a.id === 7 ? erreur('serveur', 503) : undefined);
  const rj = await passer(j);
  assert.deepEqual(appels(j), [1, '1/2', '1/3', 7, 18, '18/2', '18/3']);
  assert.equal(rj.details.arret?.raison, 'magasin', 'jumeau : arrêt « magasin »');
  assert.deepEqual(rj.details.reste, []);
});

test('T215. (f-4) Les textes d’une erreur venue du CLIENT : la cause « pas-relu » d’une ligne « echec » venue du client dit « réponse inattendue de 365Scores pour cette compétition » (venue de la base : le texte d’avant, « erreur de D ou de la base ») ; l’arrêt « magasin » ne dit plus « la base est sans doute en cause » : « la dernière des deux erreurs venait de la base », et « ; la première venait de 365Scores » quand la première venait du client (jumeau : la base puis la base → sans cette phrase ; une erreur du client sur une VUE, seule → la cause du client) ; lot D-3b (i-B) : le client puis la LECTURE DES TABLES qui lève → la phrase aussi', async () => {
  const vieux = '2026-12-07T15:00:00.000Z'; // FABRIQUÉ comme T200 : un match fini de chaque compétition, non lu depuis plus de 48 h
  const DU_CLIENT = 'réponse inattendue de 365Scores pour cette compétition (ligne « echec »)';
  const DE_LA_BASE = 'erreur de D ou de la base pour cette compétition (ligne « echec »)';
  const pasRelu = (cause) => `Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 16 h 00. Cause : ${cause}.`;
  const nuit = () => monde({ ligues: liguesEpl(TROIS), matchs: TROIS.map((L) => matchDe(L, vieux)) });
  // 1. Le client puis la base (le second cas de T209, de nuit) : la générale de Championship en bogue, l'écriture d'EPL qui
  //    lève → arrêt « magasin » ; Championship (client), EPL (base), Serie B (laissée) ont chacune leur cause.
  const m = nuit();
  m.repondre = (x, mm) => (x.quoi === 'generale' && x.id === 1 ? bogueDuClient(mm, 1) : undefined);
  ecritureQuiLeve(m, (L) => (L === 'EPL' ? erreurDeBase() : null));
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, 7, '7/2', '7/3']);
  // Lot D-3b (i-C) : attendus changés : « … venait de D ou de la base … » ; Serie B, laissée par CET arrêt : « base occupée
  // ou en erreur, ou erreur de D » (le verrou garde « base occupée ou en erreur » : T219).
  assert.deepEqual(r.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: 'Deux compétitions en erreur, sans réussite entre elles (la dernière : EPL, pendant l’écriture : essai : no such table: standings_official_sources) : la dernière des deux erreurs venait de D ou de la base ; la première venait de 365Scores. Arrêt de D pour la passe.' });
  assert.equal(texteDe(r, 'Championship', 'pas-relu'), pasRelu(DU_CLIENT), 'Championship : l’erreur venait du client');
  assert.equal(texteDe(r, 'EPL', 'pas-relu'), pasRelu(DE_LA_BASE), 'EPL : l’erreur venait de la base');
  assert.equal(texteDe(r, 'Serie B - Italy', 'pas-relu'), pasRelu('base occupée ou en erreur, ou erreur de D : arrêt de D pour la passe'), 'Serie B : la cause fixe de l’arrêt');
  assert.equal(r.status, 'warn');
  // Jumeau : la base puis la base (l'écriture de Championship et d'EPL lève) → l'arrêt sans « la première venait de
  // 365Scores », jamais « sans doute en cause » ; les deux causes « pas-relu » de la base.
  const j = nuit();
  ecritureQuiLeve(j, (L) => (L !== 'Serie B - Italy' ? erreurDeBase() : null));
  const rj = await passer(j);
  assert.deepEqual(appels(j), [1, '1/2', '1/3', 7, '7/2', '7/3']);
  assert.deepEqual(rj.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: 'Deux compétitions en erreur, sans réussite entre elles (la dernière : EPL, pendant l’écriture : essai : no such table: standings_official_sources) : la dernière des deux erreurs venait de D ou de la base. Arrêt de D pour la passe.' });
  assert.equal(texteDe(rj, 'Championship', 'pas-relu'), pasRelu(DE_LA_BASE));
  assert.equal(texteDe(rj, 'EPL', 'pas-relu'), pasRelu(DE_LA_BASE));
  // Lot D-3b (constat i-B) : le client puis LA LECTURE DES TABLES qui lève (pas l'écriture) : la générale de Championship en
  // bogue, les tables d'EPL qui lèvent (des `lus` d'avant : tables() n'est appelé que dans la boucle, comme T104) → arrêt
  // « magasin » AVEC « ; la première venait de 365Scores ».
  const t = monde({ ligues: liguesEpl(TROIS), details: detailsLus(TROIS) });
  t.repondre = (x, mm) => (x.quoi === 'generale' && x.id === 1 ? bogueDuClient(mm, 1) : undefined);
  tablesQuiLevent(t, (L) => (L === 'EPL' ? new Error('essai : tables illisibles') : null));
  const rt = await passer(t);
  assert.deepEqual(appels(t), [1, 7], 'le client puis les tables : plus rien après la 2e');
  assert.deepEqual(rt.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('EPL', 'la lecture des tables ou le plan', 'essai : tables illisibles', 'base', 'client') });
  assert.deepEqual(rt.details.reste, ['Serie B - Italy']);
  assert.equal(t.ecritures.length, 0);
  // 2. Une seule erreur du client, sur la VUE domicile d'EPL (aucun arrêt) : sa cause dit 365Scores ; les deux autres écrites.
  const v = nuit();
  v.repondre = (x, mm) => (x.quoi === 'vue' && x.id === 7 && x.type === 2 ? bogueDuClient(mm, 1) : undefined);
  const rv = await passer(v);
  assert.equal(rv.details.arret, null);
  assert.deepEqual(ecritesDe(v), ['Championship', 'Serie B - Italy']);
  assert.equal(texteDe(rv, 'EPL', 'pas-relu'), pasRelu(DU_CLIENT), 'la vue en bogue : l’erreur venait du client');
});

// =====================================================================================================================
// Lot D-3b (16/12/2026) : constats i-B et i-C de la relecture Fable du lot D-3 (§ 1 de la consigne D-3b)
// =====================================================================================================================

test('T218. (i-B) « ; la première venait de 365Scores » suit la SÉRIE (le dernier échec sans réussite depuis), pas toute la passe : client, Erreur365 CONNUE de la générale (introuvable), base → arrêt « magasin » AVEC la phrase (l’Erreur365 connue ne change pas la série) ; client, RÉUSSITE (écrite), base, base → arrêt « magasin » SANS la phrase', async () => {
  // 1. Client, connue, base. QUATRE : Championship (1) en bogue, EPL (7) introuvable, l'écriture de Serie A (17) qui lève
  //    → arrêt à la 3e, Serie B laissée.
  const m = monde({ ligues: liguesEpl(QUATRE) });
  m.repondre = (a, mm) => (a.quoi !== 'generale' ? undefined : a.id === 1 ? bogueDuClient(mm, 1) : a.id === 7 ? erreur('introuvable', 404) : undefined);
  ecritureQuiLeve(m, (L) => (L === 'Serie A - Italy' ? erreurDeBase() : null));
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, 7, 17, '17/2', '17/3'], 'client, connue, base : plus rien après la 3e');
  assert.deepEqual(r.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('Serie A - Italy', 'l’écriture', 'essai : no such table: standings_official_sources', 'base', 'client') });
  assert.deepEqual(r.details.reste, ['Serie B - Italy']);
  assert.deepEqual(lignesDeLAlerte(r), [['Championship', 'echec'], ['EPL', 'introuvable'], ['Serie A - Italy', 'echec']]);
  assert.equal(m.ecritures.length, 0, 'client, connue, base : rien d’écrit');
  assert.equal(r.status, 'warn');
  // 2. Client, réussite, base, base : Championship (1) en bogue, EPL (7) ÉCRITE (la série repart de zéro), l'écriture de
  //    Serie A (17) puis de Serie B (18) qui lève → arrêt à la 4e, sans « la première venait de 365Scores » (le bogue du
  //    client est AVANT la réussite).
  const j = monde({ ligues: liguesEpl(QUATRE) });
  j.repondre = (a, mm) => (a.quoi === 'generale' && a.id === 1 ? bogueDuClient(mm, 1) : undefined);
  ecritureQuiLeve(j, (L) => (L === 'Serie A - Italy' || L === 'Serie B - Italy' ? erreurDeBase() : null));
  const rj = await passer(j);
  assert.deepEqual(appels(j), [1, 7, '7/2', '7/3', 17, '17/2', '17/3', 18, '18/2', '18/3'], 'client, réussite, base, base : les quatre demandées');
  assert.deepEqual(ecritesDe(j), ['EPL']);
  assert.deepEqual(rj.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('Serie B - Italy', 'l’écriture', 'essai : no such table: standings_official_sources', 'base') });
  assert.deepEqual(rj.details.reste, []);
  assert.deepEqual(lignesDeLAlerte(rj), [['Championship', 'echec'], ['Serie A - Italy', 'echec'], ['Serie B - Italy', 'echec']]);
});

test('T219. (i-C) L’arrêt « magasin » des DEUX compétitions en erreur dit « la dernière des deux erreurs venait de D ou de la base », et les compétitions qu’il laisse disent « base occupée ou en erreur, ou erreur de D » : la base puis la base, la base puis le PLAN qui lève (une erreur de D) ; jumeau : l’arrêt « magasin » d’un VERROU garde « base occupée ou en erreur » pour les compétitions laissées (et la sienne)', async () => {
  const vieux = '2026-12-07T15:00:00.000Z'; // FABRIQUÉ comme T200 et T215 : un match fini de chaque compétition, non lu depuis plus de 48 h
  const pasRelu = (cause) => `Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 16 h 00. Cause : ${cause}.`;
  const nuit = () => monde({ ligues: liguesEpl(TROIS), matchs: TROIS.map((L) => matchDe(L, vieux)) });
  const DEUX_ERREURS = 'base occupée ou en erreur, ou erreur de D : arrêt de D pour la passe';
  const VERROU = 'base occupée ou en erreur : arrêt de D pour la passe';
  // 1. La base puis la base : l'écriture de Championship et d'EPL lève → Serie B laissée par l'arrêt des deux erreurs.
  const m = nuit();
  ecritureQuiLeve(m, (L) => (L !== 'Serie B - Italy' ? erreurDeBase() : null));
  const r = await passer(m);
  assert.deepEqual(appels(m), [1, '1/2', '1/3', 7, '7/2', '7/3']);
  assert.deepEqual(r.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('EPL', 'l’écriture', 'essai : no such table: standings_official_sources', 'base') });
  assert.deepEqual(r.details.reste, ['Serie B - Italy']);
  assert.equal(texteDe(r, 'Serie B - Italy', 'pas-relu'), pasRelu(DEUX_ERREURS), 'base, base : Serie B laissée');
  // 2. La base puis le PLAN d'EPL qui lève (l'annuaire lève une fois la générale d'EPL rendue, FABRIQUÉ comme T102 c) : une
  //    erreur de D, pas de la base → le même arrêt, le même texte pour Serie B laissée.
  const d = nuit();
  ecritureQuiLeve(d, (L) => (L === 'Championship' ? erreurDeBase() : null));
  let leverD = false;
  d.repondre = (a) => {
    leverD = a.quoi === 'generale' && a.id === 7;
    return undefined;
  };
  d.deps.clubDe365 = (id) => {
    if (leverD) throw new TypeError('essai : annuaire illisible');
    return clubDe(id);
  };
  const rd = await passer(d);
  assert.deepEqual(appels(d), [1, '1/2', '1/3', 7], 'base, plan : plus rien après le plan d’EPL');
  assert.deepEqual(rd.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('EPL', 'la lecture des tables ou le plan', 'essai : annuaire illisible', 'base') });
  assert.deepEqual(rd.details.reste, ['Serie B - Italy']);
  assert.equal(texteDe(rd, 'Serie B - Italy', 'pas-relu'), pasRelu(DEUX_ERREURS), 'base, plan : Serie B laissée');
  assert.equal(d.ecritures.length, 0);
  // Jumeau : un VERROU à l'écriture de Championship → arrêt « magasin » tout de suite (T104) : EPL et Serie B laissées, et
  // Championship (issue « magasin »), gardent « base occupée ou en erreur » (le texte d'avant : ce n'est pas CET arrêt).
  const v = nuit();
  ecritureQuiLeve(v, (L) => (L === 'Championship' ? verrou() : null));
  const rv = await passer(v);
  assert.deepEqual(appels(v), [1, '1/2', '1/3']);
  assert.equal(rv.details.arret?.raison, 'magasin');
  assert.deepEqual(rv.details.reste, ['EPL', 'Serie B - Italy']);
  for (const L of TROIS) assert.equal(texteDe(rv, L, 'pas-relu'), pasRelu(VERROU), `verrou : ${L}`);
});

// =====================================================================================================================
// [Lot D-6a (21/12/2026) : ajout, début] La règle (f) à l'étape (consigne D-6a § 3, T260 à T274) : nos résultats (forme
// de standingsFromStore, matchStatsRead.js:879) rendus par un espion FABRIQUÉ, `m.magasin.bilans`, quand les vues de
// 365Scores ne suffisent pas ; l'interrupteur injecté (`m.deps.arbitrage365`), sauf T270. Les générales sont RÉELLES
// (7.json, l'EPL rendue pour chaque compétition) ; leurs vues et nos résultats sont FABRIQUÉS. monde() ne donne pas
// `bilans` : les essais d'avant restent sans la règle (f).
// =====================================================================================================================

const SIX_F = ['played', 'won', 'drawn', 'lost', 'goalsFor', 'goalsAgainst'];
/** Les six nombres d'une rangée de vue de 365Scores, aux clés de nos résultats. */
const sixDeVueF = (r) => ({ played: r.gamePlayed, won: r.gamesWon, drawn: r.gamesEven, lost: r.gamesLost, goalsFor: r.for, goalsAgainst: r.against });
// Le premier écart des vues faussées du club 104 (avecVuesFausses) : le refus d'aujourd'hui, à l'octet (7.json : 104 =
// 9-3-1, 20-10 ; domicile = moitié au-dessus, extérieur = le reste, puis +1 but pour à domicile, +1 contre dehors).
const DEBUT_104 = 'club 365Scores 104 : for domicile 11 + extérieur 10 ≠ générale 20';
// La ligne « pour information » d'une écriture par la règle (f), les vues du club 104 seules faussées, écrite à la main.
const LIGNE_104 = 'Tableaux domicile et extérieur de 365Scores incohérents pour 1 club (Nom FotMob 104 : buts pour 11 + 10 ≠ 20, buts contre 5 + 6 ≠ 10). '
  + 'Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats (mêmes six nombres pour les 20 clubs). '
  + 'Vues cohérentes mais différentes de nos résultats : aucun club.';
const NOTE_AUCUN = 'Générale de 365Scores écrite avec les tableaux de nos résultats (20 clubs) ; vues différentes des nôtres : aucun club.';

/**
 * FABRIQUÉ : nos résultats d'une générale (forme de standingsFromStore, matchStatsRead.js:879 ; même nom que l'aide de
 * classements365.test.mjs, consigne D-6a § 3) : pour chaque club, home et away = ses vues justes
 * (vuesDe), le total = leur somme, le nom du magasin (« Nom FotMob id ») ; `sans` : des clubs 365 absents chez nous ;
 * `retouche` change nos rangées.
 */
function bilansFabriques(rep, { season = 2026, sans = [], retouche } = {}) {
  const v = vuesDe(rep);
  const absents = sans.map(tid);
  const rows = rep.standings[0].rows.map((r, i) => {
    const home = sixDeVueF(v.domicile.standings[0].rows[i]);
    const away = sixDeVueF(v.exterieur.standings[0].rows[i]);
    const t = Object.fromEntries(SIX_F.map((k) => [k, home[k] + away[k]]));
    return { rank: i + 1, teamId: tid(r.competitor.id), teamName: `Nom FotMob ${r.competitor.id}`, teamLogo: null, ...t, goalDiff: t.goalsFor - t.goalsAgainst, points: 3 * t.won + t.drawn, description: null, home, away };
  }).filter((x) => !absents.includes(x.teamId));
  if (retouche) retouche(rows);
  return { leagueName: 'Premier League', season, source: 'fotmob', rows };
}
/** FABRIQUÉ : change les totaux de nos résultats pour le club 365 `id` (`ecarts` : { champ: ±n }). */
const chezNous = (id, ecarts) => (rows) => {
  const r = rows.find((x) => x.teamId === tid(id));
  for (const [k, d] of Object.entries(ecarts)) r[k] += d;
};
/**
 * FABRIQUÉ : la générale `rep` et ses vues (vuesDe), faussées pour les clubs 365 `ids` : un but pour de trop à domicile,
 * un but contre de trop à l'extérieur (sommes fausses, chaque vue reste bien formée).
 */
function avecVuesFausses(rep, ids = [104]) {
  const v = vuesDe(rep);
  const rang = (vue, id) => vue.standings[0].rows.find((r) => r.competitor.id === id);
  for (const id of ids) {
    const d = rang(v.domicile, id);
    d.for += 1;
    d.ratio += 1;
    const e = rang(v.exterieur, id);
    e.against += 1;
    e.ratio -= 1;
  }
  return { generale: rep, ...v };
}
/** FABRIQUÉ : chez 365Scores, une victoire 1-0 du club `id` passée de l'extérieur au domicile (sommes justes, M-2 « domicile »). */
function victoireAuDomicile(rep3, id) {
  const rang = (vue) => vue.standings[0].rows.find((r) => r.competitor.id === id);
  for (const [r, s] of [[rang(rep3.domicile), 1], [rang(rep3.exterieur), -1]]) {
    r.gamePlayed += s;
    r.gamesWon += s;
    r.points += 3 * s;
    r.for += s;
    r.ratio += s;
  }
  return rep3;
}
/**
 * L'espion de nos résultats (FABRIQUÉ) : `m.magasin.bilans(L, S)` note [L, S, requêtes de la passe faites avant lui] dans
 * `m.bilansLus`, et rend `rendre(L, S, m)` (copié ; une erreur rendue est levée).
 */
function espionner(m, rendre) {
  m.bilansLus = [];
  m.magasin.bilans = (L, S) => {
    m.bilansLus.push([L, S, m.appels.length]);
    const v = rendre(L, S, m);
    if (v instanceof Error) throw v;
    return copie(v);
  };
  return m;
}
/** Une passe sous l'interrupteur injecté (allumé par défaut) ; `m.bilansLus` remis à zéro avant. */
async function passerF(m, quand = m.t, allume = true) {
  m.deps.arbitrage365 = () => allume;
  m.bilansLus = [];
  return passer(m, quand);
}
/** Les lignes de la première table écrite par l'écrivain, à partir de son appel n° `depuis`. */
const lignesEcritesF = (m, depuis = 0) => JSON.parse(m.ecritures.slice(depuis).find((e) => e.plan.ecritures.length > 0).plan.ecritures[0].rowsTexte);
/** Le monde d'une EPL aux vues faussées (club 104), nos résultats dans `m.nous` (égaux à la générale par défaut). */
function mondeF(o = {}, nous = bilansFabriques(eplPour(7))) {
  const m = espionner(monde({ ligues: liguesEpl(['EPL']), ...o }), (L, S, mm) => mm.nous);
  m.nous = nous;
  m.reponses[7] = () => avecVuesFausses(eplPour(7));
  return m;
}

test('T260. (f) en trois passes (v2 T5, M2-11 c) : vues aux sommes fausses, nos résultats égaux → nos résultats lus une fois (EPL, 2026) après les vues, 3 requêtes, un appel à l’écrivain (home et away = les nôtres), lus avance, la ligne une fois, « warn » ; même générale → identique, 1 requête, sans nos résultats ; générale changée, même liste M-2 → écrite, ni ligne ni « warn » (jumeau : nos résultats différents → refus, nos résultats lus une fois, rien d’écrit)', async () => {
  let gen = eplPour(7);
  const m = mondeF();
  m.reponses[7] = () => avecVuesFausses(copie(gen));
  // 1. Jeudi 10/12 à 0 h 30 : la règle (f).
  const r1 = await passerF(m);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.deepEqual(m.bilansLus, [['EPL', 2026, 3]], 'nos résultats lus une fois, après les trois requêtes');
  assert.equal(m.ecritures.length, 1, 'un appel à l’écrivain');
  assert.deepEqual(ecritesDe(m), ['EPL']);
  assert.equal(r1.details.faites.EPL.issue, 'ecrite');
  assert.equal(r1.details.faites.EPL.arbitrage.cas, 1);
  assert.deepEqual(r1.details.lus.EPL, { le: iso(T0), issue: 'ecrite', phaseFinie: false });
  for (const l of lignesEcritesF(m)) {
    const n = m.nous.rows.find((x) => x.teamId === l.teamId);
    assert.deepEqual([l.home, l.away], [n.home, n.away], `${l.teamId} : home et away = nos résultats`);
  }
  assert.deepEqual(lignesDeLAlerte(r1), [['EPL', 'vues-du-magasin']]);
  assert.equal(texteDe(r1, 'EPL', 'vues-du-magasin'), LIGNE_104);
  assert.deepEqual(r1.details.notes.filter((n) => n.code === 'vues-du-magasin'), [{ league: 'EPL', code: 'vues-du-magasin', detail: NOTE_AUCUN }]);
  assert.equal(r1.details.compte.ecritesAvecNosTableaux, 1);
  assert.match(r1.summary, /\(1 écrite \(dont 1 avec les tableaux de nos résultats\)\)/);
  assert.equal(r1.status, 'warn');
  // 2. Mardi 15/12 à 9 h (le relevé du mardi), même générale : identique, une requête, nos résultats jamais lus.
  m.nous = bilansFabriques(gen);
  const r2 = await passerF(m, '2026-12-15T08:00:00.000Z');
  assert.deepEqual(appels(m), [7]);
  assert.deepEqual(m.bilansLus, []);
  assert.equal(r2.details.faites.EPL.issue, 'identique');
  // 3. Mercredi 16/12 à 0 h 30 : un match de plus, compté par 365Scores et par nous ; même liste M-2 → écrite, ni ligne ni « warn ».
  gen = unMatchDePlus365(eplPour(7), 1);
  m.nous = bilansFabriques(gen);
  m.matchs.push(matchDe('EPL', '2026-12-15T15:00:00.000Z'));
  const n3 = m.ecritures.length;
  const r3 = await passerF(m, '2026-12-15T23:30:00.000Z');
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.deepEqual(m.bilansLus, [['EPL', 2026, 3]]);
  assert.deepEqual(m.ecritures.slice(n3).filter((e) => e.plan.ecritures.length > 0).map((e) => e.plan.league), ['EPL']);
  assert.equal(r3.details.faites.EPL.issue, 'ecrite');
  assert.equal(r3.details.faites.EPL.arbitrage.cas, 1);
  assert.deepEqual(lignesDeLAlerte(r3), [], 'la même liste M-2 : la ligne n’est pas redite');
  assert.equal(r3.status, 'ok');
  // Jumeau : nos résultats différents (club 104 : une victoire de plus, une défaite de moins) → refus, rien d'écrit.
  const j = mondeF({}, bilansFabriques(eplPour(7), { retouche: chezNous(104, { won: 1, lost: -1 }) }));
  const avant = copie(j.ligues);
  const rj = await passerF(j);
  assert.deepEqual(appels(j), [7, '7/2', '7/3']);
  assert.deepEqual(j.bilansLus, [['EPL', 2026, 3]]);
  assert.equal(j.ecritures.length, 0, 'l’écrivain jamais appelé');
  assert.deepEqual(j.ligues, avant);
  assert.equal(rj.details.faites.EPL.issue, 'refusee');
  assert.equal(rj.details.faites.EPL.motif, 'vues-incoherentes');
  assert.deepEqual(lignesDeLAlerte(rj), [['EPL', 'vues-incoherentes']]);
  assert.equal(texteDe(rj, 'EPL', 'vues-incoherentes'), `${DEBUT_104} ; nos résultats diffèrent pour 1 club (365Scores / nous) : Nom FotMob 104 (victoires 9 / 10, défaites 1 / 0)`);
});

test('T261. (N2, § 10) Nos résultats au plus une fois par compétition et par passe, et seulement quand le plan les demande : vues aux sommes fausses → une fois ; vue domicile vide → une fois, l’extérieur jamais demandé ; vues justes → jamais ; nos résultats `undefined` → refus « … ; pas comparé à nos résultats : aucun match compté » (additif A9), rien d’écrit (jumeau : nos résultats rendus → écrite)', async () => {
  // a. Les vues aux sommes fausses, nos résultats rendus : une fois, écrite (le jumeau du refus d).
  const a = mondeF();
  const ra = await passerF(a);
  assert.deepEqual(a.bilansLus, [['EPL', 2026, 3]]);
  assert.equal(ra.details.faites.EPL.issue, 'ecrite');
  // b. La vue domicile vide : une fois, après la vue domicile ; l'extérieur jamais demandé.
  const b = mondeF();
  b.repondre = (x) => (x.quoi === 'vue' && x.type === 2 ? erreur('vide') : undefined);
  const rb = await passerF(b);
  assert.deepEqual(appels(b), [7, '7/2']);
  assert.deepEqual(b.bilansLus, [['EPL', 2026, 2]]);
  assert.equal(rb.details.faites.EPL.issue, 'ecrite');
  // c. Les vues justes : nos résultats jamais lus.
  const c = mondeF();
  c.reponses[7] = () => avecVues(eplPour(7));
  const rc = await passerF(c);
  assert.deepEqual(appels(c), [7, '7/2', '7/3']);
  assert.deepEqual(c.bilansLus, []);
  assert.equal(rc.details.faites.EPL.issue, 'ecrite');
  // d. Nos résultats `undefined` (lus null) : refus, rien d'écrit, L lue.
  const d = mondeF();
  d.nous = undefined;
  const avant = copie(d.ligues);
  const rd = await passerF(d);
  assert.deepEqual(d.bilansLus, [['EPL', 2026, 3]]);
  assert.equal(d.ecritures.length, 0);
  assert.deepEqual(d.ligues, avant);
  assert.equal(rd.details.faites.EPL.issue, 'refusee');
  assert.equal(rd.details.faites.EPL.motif, 'vues-incoherentes');
  assert.equal(rd.details.lus.EPL.issue, 'refusee');
  assert.equal(texteDe(rd, 'EPL', 'vues-incoherentes'), `${DEBUT_104} ; pas comparé à nos résultats : aucun match compté`);
});

test('T262. (garde, v2 T6) Sous l’interrupteur, générale identique : identique, une requête, nos résultats jamais lus (comme T70) (jumeau : générale changée, une vue fausse → 3 requêtes, nos résultats lus)', async () => {
  const m = mondeF({ ligues: liguesEpl(['EPL'], { change: false }) });
  const r = await passerF(m);
  assert.deepEqual(appels(m), [7]);
  assert.equal(r.details.faites.EPL.issue, 'identique');
  assert.deepEqual(m.bilansLus, []);
  assert.deepEqual(r.details.bilansMs, {});
  // Jumeau : la générale changée (table gardée avec un match de moins), une vue fausse.
  const j = mondeF();
  await passerF(j);
  assert.deepEqual(appels(j), [7, '7/2', '7/3']);
  assert.deepEqual(j.bilansLus, [['EPL', 2026, 3]]);
});

test('T263. (garde, v2 T8) Sous l’interrupteur, vues justes : les vues de 365Scores écrites (comme aujourd’hui), jamais nos résultats (nos domicile et extérieur, échangés, ne sont pas écrits), aucune ligne (jumeau : une vue fausse → nos résultats lus)', async () => {
  const echanges = (rows) => rows.forEach((x) => {
    [x.home, x.away] = [x.away, x.home];
  });
  const m = mondeF({}, bilansFabriques(eplPour(7), { retouche: echanges }));
  m.reponses[7] = () => avecVues(eplPour(7));
  const r = await passerF(m);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.deepEqual(m.bilansLus, []);
  assert.equal(r.details.faites.EPL.issue, 'ecrite');
  assert.ok(!('arbitrage' in r.details.faites.EPL), 'pas de clé `arbitrage` sans la règle (f)');
  const v = vuesDe(eplPour(7));
  lignesEcritesF(m).forEach((l, i) => {
    assert.deepEqual(l.home, sixDeVueF(v.domicile.standings[0].rows[i]), `${l.teamId} : le domicile de 365Scores`);
    assert.deepEqual(l.away, sixDeVueF(v.exterieur.standings[0].rows[i]), `${l.teamId} : l’extérieur de 365Scores`);
  });
  assert.deepEqual(lignesDeLAlerte(r), []);
  // Jumeau : une vue fausse → nos résultats lus.
  const j = mondeF();
  await passerF(j);
  assert.deepEqual(j.bilansLus, [['EPL', 2026, 3]]);
});

test('T264. (v2 T15) Un écart de matchs joués (nous : un match de plus pour le club 104) : retard-365, L pas lue, relusEnRetard 1 puis 2, puis retenue ; pas de 3e lecture ; la cause de « pas-relu » dit l’écart (jumeau : nos résultats égaux → écrite)', async () => {
  const lusAvant = { le: '2026-12-06T12:00:00.000Z', issue: 'ecrite', phaseFinie: false };
  const o = { matchs: [matchDe('EPL', '2026-12-07T15:00:00.000Z')], details: { lus: { EPL: lusAvant } } };
  const m = mondeF(o, bilansFabriques(eplPour(7), { retouche: chezNous(104, { played: 1, drawn: 1 }) }));
  const avant = copie(m.ligues);
  const ECART = 'Nom FotMob 104 : joués 13 chez 365Scores, 14 chez nous';
  const pasRelu = (cause) => `Pas relue depuis plus de 48 h : plus vieux match non lu le 07/12 à 16 h 00. Cause : ${cause}.`;
  for (const [n, quand] of [[1, T0], [2, T0 + 3 * H]]) {
    const r = await passerF(m, quand);
    assert.deepEqual(appels(m), [7, '7/2', '7/3'], `lecture ${n}`);
    assert.deepEqual(m.bilansLus, [['EPL', 2026, 3]], `lecture ${n}`);
    assert.equal(m.ecritures.length, 0, `lecture ${n} : rien d’écrit`);
    assert.deepEqual(m.ligues, avant);
    assert.equal(r.details.faites.EPL.issue, 'retard-365');
    assert.equal(r.details.faites.EPL.lue, false);
    assert.equal(r.details.faites.EPL.ecart, ECART);
    assert.deepEqual(r.details.lus.EPL, lusAvant, 'lus[L] n’avance pas');
    assert.deepEqual(r.details.relusEnRetard, { EPL: { jour: '2026-12-10', n } });
    assert.equal(texteDe(r, 'EPL', 'pas-relu'), pasRelu(`matchs joués différents entre 365Scores et nos résultats (${ECART})`));
  }
  const r3 = await passerF(m, T0 + 6 * H);
  assert.deepEqual(appels(m), [], 'pas de 3e lecture');
  assert.deepEqual(m.bilansLus, []);
  assert.deepEqual(r3.details.retenues, ['EPL']);
  assert.equal(texteDe(r3, 'EPL', 'pas-relu'), pasRelu('retenue jusqu’au 11/12 (2 relectures en retard le 10/12)'));
  // Jumeau : nos résultats égaux → écrite.
  const j = mondeF(o);
  const rj = await passerF(j);
  assert.equal(rj.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(ecritesDe(j), ['EPL']);
});

test('T265. (Q1, I2-1 ; § 10 : les vues redemandées) La mémoire en passes : J 0 h 52 retard ; J 3 h 52 retard (depuis gardé) ; J 6 h 52 L retenue ; J 9 h 52 passe arrêtée par deux échecs (L retenue) ; J+1 0 h 52 → refus figé, L lue, rien d’écrit, fige vrai ; relecture suivante → refus figé, les vues redemandées (3 requêtes) (jumeaux : J 23 h 50 puis J+1 2 h 50 → retard, 3 h seulement ; J+1 autre empreinte → retard, depuis neuf ; une écrite efface l’entrée)', async () => {
  const ECART = 'Nom FotMob 104 : joués 13 chez 365Scores, 14 chez nous';
  const EMPREINTE = 'fotmob-900104:-1';
  const J0 = '2026-12-09T23:52:00.000Z'; // jeudi 10/12, 0 h 52 à Paris
  const J1 = '2026-12-10T23:52:00.000Z'; // vendredi 11/12, 0 h 52 à Paris
  const unDePlus = (id) => bilansFabriques(eplPour(7), { retouche: chezNous(id, { played: 1, drawn: 1 }) });
  const suite = async () => {
    const m = mondeF({}, unDePlus(104));
    // J 0 h 52 et J 3 h 52 : retard ; la mémoire posée, puis revue (depuis gardé).
    for (const quand of [J0, '2026-12-10T02:52:00.000Z']) {
      const r = await passerF(m, quand);
      assert.deepEqual(appels(m), [7, '7/2', '7/3'], quand);
      assert.equal(r.details.faites.EPL.issue, 'retard-365', quand);
      assert.deepEqual(r.details.ecartsDeJoues, { EPL: { season: 2026, empreinte: EMPREINTE, depuis: J0, vu: quand, fige: false } }, quand);
    }
    const memoire = { EPL: { season: 2026, empreinte: EMPREINTE, depuis: J0, vu: '2026-12-10T02:52:00.000Z', fige: false } };
    // J 6 h 52 : L retenue (deux relectures en retard du jour) ; la mémoire recopiée telle quelle.
    const r3 = await passerF(m, '2026-12-10T05:52:00.000Z');
    assert.deepEqual(appels(m), []);
    assert.deepEqual(r3.details.retenues, ['EPL']);
    assert.deepEqual(r3.details.ecartsDeJoues, memoire);
    // J 9 h 52 : deux compétitions de plus, leurs générales en bogue du client (FABRIQUÉ) → arrêt de la passe ; la mémoire recopiée.
    Object.assign(m.ligues, liguesEpl(['Championship', 'Serie B - Italy']));
    m.repondre = (a, mm) => (a.quoi === 'generale' && a.id !== 7 ? bogueDuClient(mm, 1) : undefined);
    const r4 = await passerF(m, '2026-12-10T08:52:00.000Z');
    assert.deepEqual(appels(m), [1, 18]);
    assert.equal(r4.details.arret?.raison, 'inattendue');
    assert.deepEqual(r4.details.retenues, ['EPL']);
    assert.deepEqual(r4.details.ecartsDeJoues, memoire);
    delete m.ligues.Championship;
    delete m.ligues['Serie B - Italy'];
    m.repondre = null;
    assert.equal(m.ecritures.length, 0);
    return { m, memoire };
  };
  const { m, memoire } = await suite();
  // J+1 0 h 52 : le même écart depuis 24 h → refus figé ; les vues demandées ; L lue ; rien d'écrit ; fige vrai.
  const avant = copie(m.ligues);
  const FIGE = `${DEBUT_104} ; écart de matchs joués figé depuis le 10/12 à 0 h 52 : ${ECART}`;
  const r5 = await passerF(m, J1);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.deepEqual(m.bilansLus, [['EPL', 2026, 3]]);
  assert.equal(r5.details.faites.EPL.issue, 'refusee');
  assert.equal(r5.details.faites.EPL.motif, 'vues-incoherentes');
  assert.equal(r5.details.faites.EPL.arbitrage.cas, 'fige');
  assert.equal(texteDe(r5, 'EPL', 'vues-incoherentes'), FIGE);
  assert.deepEqual(r5.details.lus.EPL, { le: J1, issue: 'refusee', phaseFinie: false });
  assert.equal(m.ecritures.length, 0);
  assert.deepEqual(m.ligues, avant);
  assert.deepEqual(r5.details.ecartsDeJoues, { EPL: { ...memoire.EPL, vu: J1, fige: true } });
  // La relecture suivante (un match neuf) : les vues redemandées (§ 10), le même refus figé.
  m.matchs.push(matchDe('EPL', '2026-12-11T15:00:00.000Z'));
  const J2 = '2026-12-11T23:52:00.000Z';
  const r6 = await passerF(m, J2);
  assert.deepEqual(appels(m), [7, '7/2', '7/3'], 'les vues redemandées (§ 10)');
  assert.equal(r6.details.faites.EPL.arbitrage.cas, 'fige');
  assert.equal(texteDe(r6, 'EPL', 'vues-incoherentes'), FIGE);
  assert.equal(m.ecritures.length, 0);
  assert.deepEqual(r6.details.ecartsDeJoues, { EPL: { ...memoire.EPL, vu: J2, fige: true } });
  // Jumeau a : J 23 h 50 puis J+1 2 h 50 : 3 h seulement (compté en heures, jamais en jours de Paris) → retard.
  const a = mondeF({}, unDePlus(104));
  const A1 = '2026-12-10T22:50:00.000Z'; // jeudi 10/12, 23 h 50 à Paris
  const A2 = '2026-12-11T01:50:00.000Z'; // vendredi 11/12, 2 h 50 à Paris
  await passerF(a, A1);
  const ra = await passerF(a, A2);
  assert.equal(ra.details.faites.EPL.issue, 'retard-365', '3 h seulement : pas figé');
  assert.deepEqual(ra.details.ecartsDeJoues, { EPL: { season: 2026, empreinte: EMPREINTE, depuis: A1, vu: A2, fige: false } });
  // Jumeau b : J+1, un autre écart (le club 110) → retard, une entrée neuve (depuis = la passe).
  const b = await suite();
  b.m.nous = unDePlus(110);
  const rb = await passerF(b.m, J1);
  assert.equal(rb.details.faites.EPL.issue, 'retard-365');
  assert.deepEqual(rb.details.ecartsDeJoues, { EPL: { season: 2026, empreinte: 'fotmob-900110:-1', depuis: J1, vu: J1, fige: false } });
  // Jumeau c : J+1, nos résultats égaux → écrite, l'entrée effacée.
  const c = await suite();
  c.m.nous = bilansFabriques(eplPour(7));
  const rc = await passerF(c.m, J1);
  assert.equal(rc.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(rc.details.ecartsDeJoues, {});
});

test('T266. (v2 T15 ter, M2-11 d) Une ligne « vues-incoherentes » d’avant (interrupteur coupé), puis retard-magasin (nous : un match de moins) : la ligne reste, même texte, même depuis ; L pas lue (jumeau : écrite → la ligne part)', async () => {
  const scene = async (nous) => {
    const m = mondeF({}, nous);
    const r1 = await passerF(m, T0, false);
    m.matchs.push(matchDe('EPL', '2026-12-10T15:00:00.000Z'));
    const r2 = await passerF(m, '2026-12-10T23:30:00.000Z');
    return { m, r1, r2 };
  };
  const ligne = (r) => r.alert.value.lignes.find((l) => l.league === 'EPL' && l.motif === 'vues-incoherentes');
  const { m, r1, r2 } = await scene(bilansFabriques(eplPour(7), { retouche: chezNous(104, { played: -1, drawn: -1 }) }));
  assert.deepEqual(lignesDeLAlerte(r1), [['EPL', 'vues-incoherentes']]);
  assert.equal(ligne(r1).texte, DEBUT_104);
  assert.equal(ligne(r1).depuis, iso(T0));
  assert.equal(r2.details.faites.EPL.issue, 'retard-magasin');
  assert.equal(r2.details.faites.EPL.lue, false);
  assert.equal(r2.details.faites.EPL.ecart, 'Nom FotMob 104 : joués 13 chez 365Scores, 12 chez nous');
  assert.deepEqual(r2.details.lus.EPL, r1.details.lus.EPL, 'lus[L] n’avance pas');
  assert.deepEqual(lignesDeLAlerte(r2), [['EPL', 'vues-incoherentes']]);
  assert.deepEqual(ligne(r2), ligne(r1), 'la ligne d’avant reste, même texte, même depuis');
  assert.equal(m.ecritures.length, 0);
  // Jumeau : nos résultats égaux → écrite, la ligne d'avant part.
  const j = await scene(bilansFabriques(eplPour(7)));
  assert.equal(j.r2.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(lignesDeLAlerte(j.r2), [['EPL', 'vues-du-magasin']]);
});

test('T267. (v2 T16, M2-11 c) Une vue vide sous l’interrupteur, nos résultats égaux : domicile vide → écrite, l’extérieur jamais demandé, la ligne au texte de la vue vide ; extérieur vide → écrite (jumeau : nos résultats différents, avec et sans match depuis 30 jours : les chemins et les textes d’aujourd’hui)', async () => {
  const ligneVide = (cote) => `Vue ${cote} de 365Scores vide alors que la générale est remplie. Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats (mêmes six nombres pour les 20 clubs). Vues non comparées : tableaux refusés.`;
  for (const [type, cote, attendus] of [[2, 'domicile', [7, '7/2']], [3, 'extérieur', [7, '7/2', '7/3']]]) {
    const m = mondeF();
    m.reponses[7] = () => avecVues(eplPour(7));
    m.repondre = (a) => (a.quoi === 'vue' && a.type === type ? erreur('vide') : undefined);
    const r = await passerF(m);
    assert.deepEqual(appels(m), attendus, cote);
    assert.deepEqual(m.bilansLus, [['EPL', 2026, attendus.length]], cote);
    assert.deepEqual(ecritesDe(m), ['EPL'], cote);
    assert.equal(r.details.faites.EPL.issue, 'ecrite', cote);
    assert.equal(r.details.faites.EPL.arbitrage.forme, 'vue-vide', cote);
    assert.deepEqual(lignesDeLAlerte(r), [['EPL', 'vues-du-magasin']], cote);
    assert.equal(texteDe(r, 'EPL', 'vues-du-magasin'), ligneVide(cote), cote);
    for (const l of lignesEcritesF(m)) {
      const n = m.nous.rows.find((x) => x.teamId === l.teamId);
      assert.deepEqual([l.home, l.away], [n.home, n.away], `${cote} : ${l.teamId}`);
    }
  }
  // Jumeau : nos résultats différents → la conduite d'aujourd'hui (interrupteur coupé), chemins et textes à l'octet.
  for (const [quoi, matchs] of [['sans match depuis 30 jours', []], ['avec un match depuis 30 jours', [matchDe('EPL', '2026-12-08T15:00:00.000Z')]]]) {
    const vus = [];
    for (const allume of [true, false]) {
      const m = mondeF({ matchs }, bilansFabriques(eplPour(7), { retouche: chezNous(104, { won: 1, lost: -1 }) }));
      m.repondre = (a) => (a.quoi === 'vue' && a.type === 2 ? erreur('vide') : undefined);
      const avant = copie(m.ligues);
      const r = await passerF(m, T0, allume);
      assert.equal(m.ecritures.length, 0, `${quoi} : rien d’écrit`);
      assert.deepEqual(m.ligues, avant, quoi);
      vus.push({ appels: appels(m), faites: r.details.faites, lus: r.details.lus, essaisVides: r.details.essaisVides, alerte: r.alert.value, bilans: m.bilansLus.length });
    }
    const [sous, coupe] = vus;
    assert.equal(sous.bilans, 1, `${quoi} : la règle (f) essayée`);
    assert.equal(coupe.bilans, 0, quoi);
    assert.deepEqual({ ...sous, bilans: 0 }, coupe, `${quoi} : le chemin et les textes d’aujourd’hui`);
    assert.deepEqual(coupe.appels, [7, '7/2'], quoi);
    if (matchs.length === 0) assert.equal(coupe.faites.EPL.motif, 'vues-incoherentes', quoi);
    else assert.deepEqual(coupe.essaisVides, { EPL: { jour: '2026-12-10', n: 1 } }, quoi);
  }
});

test('T268. (v2 T17) Nos résultats qui lèvent : échec de L (ligne « echec », un essai du jour), rien d’écrit, L pas lue (jumeaux : ils répondent → écrite ; deux compétitions de suite sans réussite entre elles → l’arrêt des deux erreurs, la 3e laissée ; une réussite entre les deux → aucun arrêt)', async () => {
  const LEVE = 'essai : no such table: match_stats';
  const m = mondeF();
  m.nous = new Error(LEVE);
  const avant = copie(m.ligues);
  const r = await passerF(m);
  assert.deepEqual(appels(m), [7, '7/2', '7/3']);
  assert.deepEqual(m.bilansLus, [['EPL', 2026, 3]]);
  assert.equal(m.ecritures.length, 0);
  assert.deepEqual(m.ligues, avant);
  assert.equal(r.details.faites.EPL.issue, 'echec');
  assert.equal(r.details.faites.EPL.lue, false);
  assert.deepEqual(lignesDeLAlerte(r), [['EPL', 'echec']]);
  assert.equal(texteDe(r, 'EPL', 'echec'), `Erreur pendant la lecture de nos résultats : ${LEVE}. Rien d'écrit pour elle ; nouvel essai à la passe suivante (${PLAFONDS_CLASSEMENTS_365.echecs} par jour).`);
  assert.deepEqual(r.details.essaisEnEchec, { EPL: { jour: '2026-12-10', n: 1 } });
  assert.equal(r.details.arret, null);
  // Jumeau 1 : nos résultats répondent → écrite, aucun échec.
  const j = mondeF();
  const rj = await passerF(j);
  assert.equal(rj.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(rj.details.essaisEnEchec, {});
  // Trois compétitions aux vues faussées ; nos résultats lèvent pour celles de `leventPour`.
  const trois = (leventPour) => {
    const t = espionner(monde({ ligues: liguesEpl(TROIS) }), (L) => (leventPour.includes(L) ? new Error(LEVE) : bilansFabriques(eplPour(id365De(L)))));
    for (const L of TROIS) t.reponses[id365De(L)] = () => avecVuesFausses(eplPour(id365De(L)));
    return t;
  };
  // Jumeau 2 : Championship puis EPL lèvent, sans réussite entre elles → arrêt « magasin » à EPL, Serie B laissée.
  const d = trois(['Championship', 'EPL']);
  const rd = await passerF(d);
  assert.deepEqual(appels(d), [1, '1/2', '1/3', 7, '7/2', '7/3']);
  assert.deepEqual(rd.details.arret, { raison: 'magasin', nature: 'magasin', statut: null, detail: detailDeuxEnErreur('EPL', 'la lecture de nos résultats', LEVE, 'base') });
  assert.deepEqual(rd.details.reste, ['Serie B - Italy']);
  assert.equal(d.ecritures.length, 0);
  // Jumeau 3 : Championship lève, EPL écrite, Serie B lève : une réussite entre les deux → aucun arrêt, les trois demandées.
  const e = trois(['Championship', 'Serie B - Italy']);
  const re = await passerF(e);
  assert.deepEqual(generales(e), [1, 7, 18]);
  assert.equal(re.details.arret, null);
  assert.deepEqual(ecritesDe(e), ['EPL']);
  assert.deepEqual(lignesDeLAlerte(re).filter(([, motif]) => motif === 'echec'), [['Championship', 'echec'], ['Serie B - Italy', 'echec']]);
});

test('T269. (garde, v2 T18) Interrupteur coupé (arbitrage365 → faux) : la passe d’aujourd’hui (issues, textes, requêtes), nos résultats jamais lus, bilansMs {} et 0, la mémoire des écarts recopiée (jumeaux : sans `bilans` au magasin → la même passe ; interrupteur allumé → écrite)', async () => {
  const MEMOIRE = { EPL: { season: 2026, empreinte: 'fotmob-900104:-1', depuis: '2026-12-09T12:00:00.000Z', vu: '2026-12-09T20:00:00.000Z', fige: false } };
  const resume = (m, r) => ({ appels: appels(m), faites: r.details.faites, lus: r.details.lus, alerte: r.alert.value, ecritures: m.ecritures.length, bilansLus: m.bilansLus, bilansMs: r.details.bilansMs, bilansMsTotal: r.details.bilansMsTotal, ecartsDeJoues: r.details.ecartsDeJoues, status: r.status, summary: r.summary });
  const c = mondeF({ details: { ecartsDeJoues: copie(MEMOIRE) } });
  const rc = await passerF(c, T0, false);
  const coupe = resume(c, rc);
  assert.deepEqual(coupe.appels, [7, '7/2', '7/3']);
  assert.equal(coupe.faites.EPL.issue, 'refusee');
  assert.equal(coupe.faites.EPL.motif, 'vues-incoherentes');
  assert.ok(!('arbitrage' in coupe.faites.EPL), 'pas de clé `arbitrage`');
  assert.equal(texteDe(rc, 'EPL', 'vues-incoherentes'), DEBUT_104, 'le refus d’aujourd’hui, à l’octet');
  assert.equal(coupe.ecritures, 0);
  assert.deepEqual(coupe.bilansLus, []);
  assert.deepEqual(coupe.bilansMs, {});
  assert.equal(coupe.bilansMsTotal, 0);
  assert.deepEqual(coupe.ecartsDeJoues, MEMOIRE, 'la mémoire recopiée');
  // Coupé, une compétition ÉCRITE (vues justes, comme aujourd'hui) : la mémoire recopiée aussi, telle quelle.
  const w = mondeF({ details: { ecartsDeJoues: copie(MEMOIRE) } });
  w.reponses[7] = () => avecVues(eplPour(7));
  const rw = await passerF(w, T0, false);
  assert.equal(rw.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(w.bilansLus, []);
  assert.deepEqual(rw.details.ecartsDeJoues, MEMOIRE, 'coupé : la mémoire jamais effacée');
  // Jumeau 1 : sans `bilans` au magasin, interrupteur allumé → la même passe.
  const s = monde({ ligues: liguesEpl(['EPL']), details: { ecartsDeJoues: copie(MEMOIRE) } });
  s.reponses[7] = () => avecVuesFausses(eplPour(7));
  const rs = await passerF(s, T0, true);
  assert.deepEqual(resume(s, rs), coupe);
  // Jumeau 2 : interrupteur allumé, `bilans` au magasin → écrite.
  const a = mondeF({ details: { ecartsDeJoues: copie(MEMOIRE) } });
  const ra = await passerF(a, T0, true);
  assert.equal(ra.details.faites.EPL.issue, 'ecrite');
  assert.deepEqual(a.bilansLus, [['EPL', 2026, 3]]);
});

test('T270. (I2-2) L’interrupteur sans injection : trois mondes égaux (injecté vrai, injecté faux, sans injection) ; sans injection = ARBITRAGE_365_EN_SERVICE ? vrai : faux, sur l’issue, les appels à l’écrivain et le texte (comme T158 de santeSources365) ; vrai ≠ faux', async () => {
  const vu = async (injection) => {
    const m = mondeF();
    if (injection !== undefined) m.deps.arbitrage365 = () => injection;
    const r = await passer(m);
    return { issue: r.details.faites.EPL.issue, ecrivain: m.ecritures.map((e) => e.plan), lignes: r.alert.value?.lignes ?? [] };
  };
  const vrai = await vu(true);
  const faux = await vu(false);
  const sans = await vu(undefined);
  assert.deepEqual(sans, ARBITRAGE_365_EN_SERVICE ? vrai : faux);
  assert.notDeepEqual(vrai, faux);
});

test('T271. (M2-5) Le temps de chaque lecture de nos résultats : chrono FABRIQUÉ (1000 puis 1012,6) → bilansMs { EPL: 13 }, bilansMsTotal 13 ; deux compétitions → la somme (jumeau : aucune lecture → {} et 0)', async () => {
  const chrono = (valeurs) => {
    const v = [...valeurs];
    return () => v.shift();
  };
  const m = mondeF();
  m.deps.chrono = chrono([1000, 1012.6]);
  const r = await passerF(m);
  assert.deepEqual(r.details.bilansMs, { EPL: 13 });
  assert.equal(r.details.bilansMsTotal, 13);
  // Deux compétitions : chacune son temps, et la somme.
  const d = espionner(monde({ ligues: liguesEpl(['Championship', 'EPL']) }), (L) => bilansFabriques(eplPour(id365De(L))));
  for (const id of [1, 7]) d.reponses[id] = () => avecVuesFausses(eplPour(id));
  d.deps.chrono = chrono([1000, 1012.6, 2000, 2003.2]);
  const rd = await passerF(d);
  assert.deepEqual(rd.details.bilansMs, { Championship: 13, EPL: 3 });
  assert.equal(rd.details.bilansMsTotal, 16);
  // Jumeau : les vues justes, aucune lecture de nos résultats → {} et 0.
  const j = mondeF();
  j.reponses[7] = () => avecVues(eplPour(7));
  j.deps.chrono = chrono([1000, 1012.6]);
  const rj = await passerF(j);
  assert.deepEqual(rj.details.bilansMs, {});
  assert.equal(rj.details.bilansMsTotal, 0);
});

test('T272. (M2-7) Un club à 0 match chez 365Scores, absent de nos résultats : écrite, six zéros en domicile et en extérieur ; passe suivante, même générale → identique en une requête (jumeau : le club a joué chez 365Scores et n’est pas chez nous → refus « clubs différents »)', async () => {
  const ZERO = { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 };
  // FABRIQUÉ : le dernier club de la générale à 0 match.
  const aZero = (rep) => {
    Object.assign(rep.standings[0].rows[19], { gamePlayed: 0, gamesWon: 0, gamesEven: 0, gamesLost: 0, for: 0, against: 0, ratio: 0, points: 0, detailedRecentForm: [] });
    return rep;
  };
  const gen = aZero(eplPour(7));
  const id0 = gen.standings[0].rows[19].competitor.id;
  const m = mondeF({ ligues: { EPL: { tables: [tableDe(gen, { league: 'EPL', tableName: 'Premier League', retouche: unMatchDeMoins(0) })], marques: [] } } }, bilansFabriques(gen, { sans: [id0] }));
  m.reponses[7] = () => avecVuesFausses(aZero(eplPour(7)));
  assert.equal(m.nous.rows.length, 19, 'le club à 0 match absent de nos résultats');
  const r1 = await passerF(m);
  assert.equal(r1.details.faites.EPL.issue, 'ecrite');
  assert.equal(r1.details.faites.EPL.arbitrage.cas, 1);
  const zero = lignesEcritesF(m).find((l) => l.teamId === tid(id0));
  assert.deepEqual([zero.played, zero.home, zero.away], [0, ZERO, ZERO]);
  // Mardi 15/12 à 9 h, même générale : identique en une requête.
  const r2 = await passerF(m, '2026-12-15T08:00:00.000Z');
  assert.deepEqual(appels(m), [7]);
  assert.equal(r2.details.faites.EPL.issue, 'identique');
  // Jumeau : le club a joué chez 365Scores (la générale d'origine) et n'est pas chez nous → clubs différents, rien d'écrit.
  const j = mondeF({}, bilansFabriques(eplPour(7), { sans: [id0] }));
  const avant = copie(j.ligues);
  const rj = await passerF(j);
  assert.equal(rj.details.faites.EPL.issue, 'refusee');
  assert.equal(j.ecritures.length, 0);
  assert.deepEqual(j.ligues, avant);
  assert.equal(texteDe(rj, 'EPL', 'vues-incoherentes'), `${DEBUT_104} ; pas comparé à nos résultats : clubs différents (absents de nos résultats : Nom FotMob ${id0})`);
});

test('T273. (M2-2) La clé M-2 : écrite « aucun club » (une ligne, « warn ») ; générale changée, même liste → pas de ligne ; liste M-2 neuve → ligne neuve, « warn » ; chaque note dit son compte (jumeau : la même liste encore → pas de ligne)', async () => {
  let gen = eplPour(7);
  let m2 = [];
  const m = mondeF();
  m.reponses[7] = () => {
    const r = avecVuesFausses(copie(gen));
    for (const id of m2) victoireAuDomicile(r, id);
    return r;
  };
  const notesF = (r) => r.details.notes.filter((n) => n.code === 'vues-du-magasin').map((n) => n.detail);
  const LIGNE_110 = LIGNE_104.replace('aucun club.', '1 club (Nom FotMob 110, domicile).');
  const NOTE_1 = NOTE_AUCUN.replace('aucun club.', '1 club.');
  // [quand, rang du club qui gagne un match (null : aucun), liste M-2 (clubs 365), lignes, statut, note, texte de la ligne]
  const passes = [
    [T0, null, [], [['EPL', 'vues-du-magasin']], 'warn', NOTE_AUCUN, LIGNE_104],
    ['2026-12-10T23:30:00.000Z', 2, [], [], 'ok', NOTE_AUCUN, null],
    ['2026-12-11T23:30:00.000Z', 3, [110], [['EPL', 'vues-du-magasin']], 'warn', NOTE_1, LIGNE_110],
    ['2026-12-12T23:30:00.000Z', 4, [110], [], 'ok', NOTE_1, null]
  ];
  for (const [quand, rang, liste, lignes, statut, note, texte] of passes) {
    const q = iso(instant(quand));
    if (rang !== null) {
      gen = unMatchDePlus365(copie(gen), rang);
      m.matchs.push(matchDe('EPL', iso(instant(quand) - 8 * H)));
    }
    m2 = liste;
    m.nous = bilansFabriques(gen);
    const r = await passerF(m, quand);
    assert.equal(r.details.faites.EPL.issue, 'ecrite', q);
    assert.equal(r.details.faites.EPL.arbitrage.cas, 1, q);
    assert.deepEqual(lignesDeLAlerte(r), lignes, q);
    assert.equal(r.status, statut, q);
    assert.deepEqual(notesF(r), [note], q);
    if (texte) assert.equal(texteDe(r, 'EPL', 'vues-du-magasin'), texte, q);
  }
});

test('T274. (I2-1) La mémoire des écarts : recopiée sur une passe sans lecture ; non figée vue il y a 49 h → partie, 47 h → gardée ; figée vue il y a 10 jours → gardée ; mal formée ou plus suivie → partie ; passe en exception → gardée ; « magasin-requis » jamais dans faites ni lus (jumeaux : les mutants « mémoire non recopiée » et « élagage touche le figé »)', async () => {
  const entree = (vu, fige = false) => ({ season: 2026, empreinte: 'fotmob-900104:-1', depuis: '2026-11-30T12:00:00.000Z', vu: iso(vu), fige });
  const memoire = {
    Championship: entree(T0 - 47 * H),
    EPL: entree(T0 - 49 * H),
    'Serie A - Italy': entree(T0 - 240 * H, true),
    'Serie B - Italy': entree(T0 - H, 'oui'), // mal formée : `fige` n'est pas un booléen
    'Liga MX - Mexico': entree(T0 - H) // plus suivie
  };
  // Toutes lues le 09/12 (après le mardi 08/12), aucun match : aucune compétition à lire.
  const lusRecents = Object.fromEntries(QUATRE.map((L) => [L, { le: '2026-12-09T12:00:00.000Z', issue: 'ecrite', phaseFinie: false }]));
  const m = espionner(monde({ ligues: liguesEpl(QUATRE), details: { lus: lusRecents, ecartsDeJoues: copie(memoire) } }), () => bilansFabriques(eplPour(7)));
  const r = await passerF(m);
  assert.deepEqual(appels(m), [], 'aucune compétition lue');
  assert.deepEqual(r.details.ecartsDeJoues, { Championship: memoire.Championship, 'Serie A - Italy': memoire['Serie A - Italy'] });
  // Une passe en exception hors du client (la liste du magasin qui lève, comme T62) : les détails d'avant, la mémoire comprise.
  m.matchs.push(matchDe('EPL', '2026-12-10T19:00:00.000Z'));
  m.magasin.liste = () => {
    throw new TypeError('essai : bogue du magasin des classements'); // FABRIQUÉ
  };
  const r2 = await passerF(m, '2026-12-10T23:30:00.000Z');
  assert.equal(r2.status, 'error');
  assert.deepEqual(r2.details.ecartsDeJoues, r.details.ecartsDeJoues);
  // « magasin-requis » (une issue du plan seulement) n'est jamais écrite par l'étape, dans aucune passe de ce fichier.
  assert.ok(ISSUES_VUES.size > 0);
  assert.ok(!ISSUES_VUES.has('magasin-requis'), [...ISSUES_VUES].sort().join(', '));
});
// [Lot D-6a (21/12/2026) : ajout, fin]
