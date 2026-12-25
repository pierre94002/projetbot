/**
 * joueurs365Etape.test.mjs — lot E2b-3 (consigne e2b/consignes/C-3-E2b-3.md, liste P ; notes de l'orchestrateur § 10 à
 * § 17) : l'étape `joueurs365` dans la passe (lancerJoueurs365, etapes365.js), SANS BASE.
 *   sh essais-tmp/e2b3/lancer.sh <sortie.txt> server/test/joueurs365Etape.test.mjs      (depuis …\pistes\p-365)
 * Le monde : un faux client 365Scores qui compte ses `feuille` (par jour UTC, comme le vrai) ; un faux magasin des joueurs
 * (les fonctions que rend `deps.joueurs365`, R66) qui note chaque appel ; la VRAIE vue d'E2b-2
 * (rangeeApresRetraitJoueurs365) et la VRAIE marque « retire » (marqueRetireJoueurs365) de matchStatsDb.js ; les VRAIS
 * creerBudget365 et clientDeLaPasse365 de la passe (modèle statistiques365Etape.test.mjs:185-202). La feuille RÉELLE
 * 4732616 (data/fixtures/365, lue seulement), rendue pour d'autres matchs (son identifiant seul changé) et retouchée EN
 * MÉMOIRE (la retouche est dite dans le nom de l'essai) ; l'effectif FotMob est FABRIQUÉ (C-1 § 2 : noms et numéros
 * recopiés de la feuille, « fotmob-9 » suivi de l'id du membre, lignes du 2026-11-01). MATCH_STATS_DB vise un chemin
 * absent sous essais-tmp/e2b3, jamais créé ; aucun fichier écrit ; aucun réseau. Les constantes de joueurs365.js
 * (fausses à la livraison) sont dites par `deps.joueursEnService` et `deps.miseEnServiceJoueurs365` quand un essai
 * suppose la première vraie ; T74 lit le défaut sans rien supposer de sa valeur.
 * Chaque essai commence par son numéro (« T25. … ») : muter.sh le choisit par --test-name-pattern. T87 à T94 : les
 * témoins des notes de l'orchestrateur (§ 10.6, § 12 à § 17), numérotés après ceux de C-3.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.join(ICI, '..');
const SRC = path.join(SERVEUR, 'src');
const ESSAIS = path.join(SERVEUR, '..', '..', 'essais-tmp', 'e2b3');
const ABSENT = path.join(ESSAIS, 'absent-e2b3-etape');
assert.equal(fs.existsSync(ABSENT), false, `${ABSENT} existe déjà`);
process.env.MATCH_STATS_DB = path.join(ABSENT, 'match-stats.db');
const importer = (...p) => import(pathToFileURL(path.join(SRC, ...p)).href);
const E = await importer('data', 'sources365', 'etapes365.js');
const M = await importer('data', 'db', 'matchStatsDb.js');
const J = await importer('data', 'sources365', 'joueurs365.js');
const { Erreur365 } = await importer('data', 'sources365', 'client365.js');
const { __essais: interrupteur } = await importer('data', 'sources365', 'interrupteur.js');
const { finArretDuJour365 } = await importer('data', 'sources365', 'classements365.js');
const { finDeMatch365 } = await importer('data', 'sources365', 'finsDeMatch.js');
const { LIGNES_NOMMEES_CLUBS_365 } = await importer('data', 'sources365', 'clubs365.js');
after(() => assert.equal(fs.existsSync(ABSENT), false, 'rien créé au chemin de MATCH_STATS_DB'));

const H = 3_600_000;
const JOUR = 86_400_000;
const T0 = Date.parse('2026-12-22T16:00:00.000Z'); // mardi 22/12/2026, 17 h à Paris (jour UTC 2026-12-22)
const iso = (t) => new Date(t).toISOString();
const copie = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');
const MISE = '2026-12-01';
const AUCUN = { paris: [], pronostics: [] };
const CHEMIN = 'C:/essai-e2b3/jamais-lu/corrections-joueurs-365.json'; // lireJson est FABRIQUÉ : rien n'est lu à ce chemin
const CAMPS = ['home', 'away'];

// ------------------------------------------------------------------------------------------- la feuille RÉELLE 4732616
const MODELE = JSON.parse(fs.readFileSync(path.join(SERVEUR, 'data', 'fixtures', '365', 'feuille-4732616.json'), 'utf8'));
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
const compo = (rep, id) => CAMPS.flatMap((s) => camp(rep, s).lineups.members).find((m) => m.id === id);
const FIN = finDeMatch365(MODELE.game);
const SCORE = FIN.scoreFinal ?? { home: Number(MODELE.game.homeCompetitor.score), away: Number(MODELE.game.awayCompetitor.score) };
/** La feuille RÉELLE 4732616 rendue pour un autre match (son identifiant seul changé), puis `changer` EN MÉMOIRE. */
function reponse(gameId, changer = null) {
  const r = copie(MODELE);
  r.game.id = gameId;
  if (changer) changer(r);
  return r;
}
/** FABRIQUÉ : le poste du membre 35341115 mis au code 5 (panne de traduction « poste-inconnu », joueurs365.test.mjs T1). */
const posteCinq = (r) => {
  compo(r, 35341115).position = { id: 5, name: 'Libero' };
};
/** FABRIQUÉ : la feuille sans `members` (extraireFeuille365 : panne « forme »). */
const sansMembres = (r) => {
  delete r.game.members;
};
/** L'effectif FotMob FABRIQUÉ d'un camp (C-1 § 2) : chaque membre sauf l'entraîneur. */
const lignesDuCamp = (side) => camp(MODELE, side).lineups.members.filter((lm) => lm.statusText !== 'Management')
  .map((lm) => ({ player_id: `fotmob-9${lm.id}`, name: fiche(MODELE, lm.id)?.name ?? null, shirt_number: fiche(MODELE, lm.id)?.jerseyNumber ?? null, date: '2026-11-01' }));
const EFFECTIF = { home: lignesDuCamp('home'), away: lignesDuCamp('away') };
/** L'extrait rangé d'une feuille (ce que lireExtraitJoueurs365 rend). */
function extraitDe(rep, matchKey, lueLe = iso(T0 - 30 * H)) {
  const ex = J.extraireFeuille365(rep);
  assert.equal(ex.ok, true, 'extrait lisible');
  return { match_key: matchKey, gameId: rep.game.id, lueLe, revision: 1, sha1: ex.sha1, texte: ex.texte, extrait: ex.extrait };
}

// ------------------------------------------------------------------------------------------- les rangées
const lireMarque = (t) => {
  try {
    return typeof t === 'string' ? JSON.parse(t) : null;
  } catch {
    return null;
  }
};
/** Une rangée de la liste (R89 : la forme de contexte.rangee, plus source_ref, kickoff, ids des clubs, marque, aExtrait). */
function rangee(n, { date = '2026-12-20', heure = '15:00', kickoff, marque = null, controle = 'espn', reason = FIN.reason ?? null, score = SCORE, aExtrait = false, home_id, away_id, league = 'Serie A', events = null, lineups = null } = {}) {
  const gameId = 4900000 + n;
  return {
    matchKey: `${date}-dom-${n}-ext-${n}`, gameId, league, date, score: { ...score }, reason, controle,
    source_ref: `365:${gameId}`, kickoff: kickoff === undefined ? `${date}T${heure}:00.000Z` : kickoff,
    home_id: home_id ?? `fotmob-${n}1`, away_id: away_id ?? `fotmob-${n}2`,
    marque: marque === null ? null : typeof marque === 'string' ? marque : JSON.stringify(marque), aExtrait,
    events, lineups
  };
}
const complete = (r) => ({ matchKey: r.matchKey, gameId: r.gameId, league: r.league, date: r.date, score: { ...r.score }, reason: r.reason, controle: r.controle, events: r.events ?? null, lineups: r.lineups ?? null });
const deLaListe = (r) => {
  const { events, lineups, ...x } = r;
  return copie(x);
};
/** Une marque posée par l'écrivain (marqueJoueurs365 réelle) : `etat`, `il y a` heures, essais 1 ; `deroule` facultatif. */
function marqueDe(r, { etat = 'ecrit', motif = null, heures = 30, lueLe = iso(T0 - (heures + 1) * H), deroule = null, revision = 1 } = {}) {
  const plan = { etat, motif, motifs: motif ? [motif] : [], comptes: { membres: 40, reconnus: 40, nonReconnus: 0, lignes: etat === 'ecrit' ? 30 : 0 }, deroule: deroule ?? { etat: 'absent', sha1: null }, lineups: { etat: 'absent', sha1: null } };
  return J.marqueJoueurs365({ plan, avant: null, le: iso(T0 - heures * H), lueLe, rangee: complete(r), revision });
}

// ------------------------------------------------------------------------------------------- le monde
/**
 * `reponses(gameId, m)` : une réponse (objet), une erreur (levée par le client) ou rien (la feuille réelle pour ce match).
 * Le faux magasin suit les rendus d'E2b-2 (lot-E2b-2.md § 4, C-2-amendement-A § 4) ; ce qu'un essai change est dit.
 */
function monde(o = {}) {
  const m = {
    t: T0, rangees: o.rangees ?? [], extraits: o.extraits ?? {}, reponses: o.reponses ?? (() => undefined), details: {}, alerte: undefined,
    corrections: o.corrections, lireJsonLeve: o.lireJsonLeve ?? false, fusions: o.fusions ?? new Map(), enService: o.enService ?? true, miseEnService: o.miseEnService ?? MISE,
    aRetirer: o.aRetirer ?? [], retirerLeve: o.retirerLeve ?? false, lignesRetirees: o.lignesRetirees ?? 3, gardeesRetrait: o.gardeesRetrait ?? 0,
    refusEcrivain: o.refusEcrivain ?? null, ecrireLeve: o.ecrireLeve ?? null, gardeesEcrivain: o.gardeesEcrivain ?? null, gardesDeroule: o.gardesDeroule ?? 0,
    rangerRend: o.rangerRend ?? null, rangerLeve: o.rangerLeve ?? false, nonRelies: o.nonRelies ?? [], aEcritDepuis: o.aEcritDepuis ?? null, vieux: o.vieux ?? [],
    liens: o.liens ?? (() => AUCUN), sante: o.sante ?? null, requetesDuJourAuDebut: o.requetesDuJourAuDebut ?? 0, parJourClient: {},
    effectifs: o.effectifs ?? null, chrono: o.chrono ?? null, journal: [], appels: {}, feuilles: [], lus: [],
    // Lot E2b-3b : la vue qui lève à la lecture de `date` (R3b-4 b), fusions, lireExtrait, la santé et aEcritDepuis qui lèvent.
    vueLeve: o.vueLeve ?? null, fusionsLeve: o.fusionsLeve ?? false, lireExtraitLeve: o.lireExtraitLeve ?? false, santeLeve: o.santeLeve ?? false, aEcritDepuisLeve: o.aEcritDepuisLeve ?? false
  };
  const note = (quoi, ...args) => {
    m.journal.push(quoi);
    (m.appels[quoi] ??= []).push(copie(args));
  };
  const trouver = (source_ref) => m.rangees.find((r) => r.source_ref === source_ref);
  m.j = {
    aRetirer() {
      note('aRetirer');
      return copie(m.aRetirer);
    },
    retirer(rangees, opt) {
      note('retirer', rangees, opt);
      // Lot E2b-3b (R3b-9) : `retirerLeve` vrai lève à l'appel (l'ancien sens) ; une fonction lève à SA rangée (x, m).
      // Lot E2b-3c (R3c-3) : la fonction peut rendre l'erreur à lever (une levée sans verrou) ; vrai : le verrou d'avant.
      if (m.retirerLeve === true) throw new Error('SQLITE_BUSY: database is locked (essai)');
      const b = { retires: 0, inchanges: 0, retirees: 0, gardees: 0, absentes: 0, gardesDeroule: 0, gardesLineups: 0, refus: [] };
      for (const x of rangees) {
        const leve = typeof m.retirerLeve === 'function' ? m.retirerLeve(x, m) : false;
        if (leve) throw leve instanceof Error ? leve : new Error(`SQLITE_BUSY: database is locked (essai, ${x.match_key})`);
        const r = trouver(x.source_ref);
        if (r) r.marque = JSON.stringify(M.marqueRetireJoueurs365({ avant: lireMarque(r.marque), motif: x.motif ?? null, le: opt.maintenant, rangee: complete(r) }));
        b.retires += 1;
        b.retirees += m.lignesRetirees;
        b.gardees += typeof m.gardeesRetrait === 'function' ? Number(m.gardeesRetrait(x, m)) || 0 : m.gardeesRetrait; // R3b-9 : par rangée
      }
      return b;
    },
    ranger(e) {
      note('ranger', { source_ref: e.source_ref, match_key: e.match_key, gameId: e.gameId, lueLe: e.lueLe, revision: e.revision, sha1: e.sha1 });
      if (m.rangerLeve) throw new Error('SQLITE_BUSY: database is locked (essai)');
      const rendu = m.rangerRend?.(e, m);
      if (rendu) return rendu;
      m.extraits[e.match_key] = { match_key: e.match_key, gameId: e.gameId, lueLe: e.lueLe, revision: e.revision, sha1: e.sha1, texte: e.texte, extrait: JSON.parse(e.texte) };
      const r = trouver(e.source_ref);
      if (r) r.aExtrait = true;
      return { range: 1, refus: null };
    },
    lireExtrait(matchKey) {
      note('lireExtrait', matchKey);
      if (m.lireExtraitLeve) throw new Error('essai : lireExtrait lève');
      return m.extraits[matchKey] ? copie(m.extraits[matchKey]) : null;
    },
    ecrire(entrees, opt) {
      note('ecrire', entrees.map((e) => ({ source_ref: e.source_ref, match_key: e.match_key, gameId: e.gameId, relance: e.relance, marqueAvant: e.marqueAvant, lueLe: e.lueLe, revision: e.revision, etat: e.plan?.etat, rangee: e.rangee })), opt);
      const b = { ecrits: 0, retenus: 0, marques: 0, lignes: 0, membres: 0, retirees: 0, gardees: 0, absentes: 0, gardesDeroule: 0, gardesLineups: 0, ecartsEmpreinte: 0, refus: [] };
      for (const e of entrees) {
        // Lot E2b-3b (R3b-2) : `ecrireLeve` peut rendre l'erreur à lever (un verrou) ; vrai : l'ancienne levée.
        const leve = m.ecrireLeve?.(e, m);
        if (leve) throw leve instanceof Error ? leve : new Error('UNIQUE constraint failed: feuilles_joueurs365.match_key, feuilles_joueurs365.player_id (essai)');
        const r = trouver(e.source_ref);
        const refus = m.refusEcrivain?.(e, m);
        if (refus) {
          b.refus.push({ source_ref: e.source_ref, motif: refus.motif, detail: 'essai', marque: refus.marque === true });
          if (refus.marque === true && r) r.marque = JSON.stringify({ ...marqueDe(r, { etat: 'refus', motif: refus.motif, heures: 0 }), le: opt.maintenant });
          b.gardees += refus.gardees ?? 0;
          continue;
        }
        const avant = lireMarque(r?.marque);
        const marque = J.marqueJoueurs365({ plan: e.plan, avant: ['ecrit', 'retenu', 'retire'].includes(avant?.etat) ? null : avant, le: opt.maintenant, lueLe: e.lueLe, rangee: e.rangee });
        if (r) r.marque = JSON.stringify(marque);
        if (e.plan.etat === 'ecrit') b.ecrits += 1;
        else if (e.plan.etat === 'retenu') b.retenus += 1;
        else b.marques += 1;
        b.lignes += e.plan.lignesPlayers?.length ?? 0;
        b.membres += e.plan.lignesFeuille?.length ?? 0;
        b.gardesDeroule += m.gardesDeroule;
        b.gardees += m.gardeesEcrivain?.(e) ?? 0;
      }
      return b;
    },
    purger(opt) {
      note('purger', opt);
      return { effaces: 2, seuil: iso(Date.parse(opt.maintenant) - 30 * JOUR), refus: null };
    },
    vue: (r, marque) => {
      const v = M.rangeeApresRetraitJoueurs365(r, marque);
      return m.vueLeve?.(r, m) ? vueQuiLeve(v) : v; // Lot E2b-3b (R3b-4 b) : FABRIQUÉ, la traduction lève en lisant `date`
    },
    liste(opt) {
      note('liste', opt);
      return m.rangees.filter((r) => r.date >= opt.depuis).map(deLaListe);
    },
    rangee(opt) {
      note('rangee', opt);
      const r = m.rangees.find((x) => x.source_ref === opt.source_ref && x.matchKey === opt.match_key);
      return r ? complete(r) : null;
    },
    effectif(ids, opt) {
      note('effectif', ids, opt);
      const id = ids[0];
      if (m.effectifs) return copie(m.effectifs[id] ?? []);
      return copie(String(id).endsWith('2') ? EFFECTIF.away : EFFECTIF.home);
    },
    nomsFotmob(ids) {
      note('nomsFotmob', ids);
      return new Map();
    },
    fusions() {
      note('fusions');
      if (m.fusionsLeve) throw new Error('essai : fusions illisibles');
      return new Map(m.fusions);
    },
    nonRelies(opt) {
      note('nonRelies', opt);
      return copie(m.nonRelies);
    },
    aEcritDepuis(depuis) {
      note('aEcritDepuis', depuis);
      // Lot E2b-3c (R3c-9) : `aEcritDepuisLeve` peut être l'erreur à lever (un verrou, une TypeError) ; vrai : la levée d'avant.
      if (m.aEcritDepuisLeve) throw m.aEcritDepuisLeve instanceof Error ? m.aEcritDepuisLeve : new Error('essai : aEcritDepuis lève');
      if (m.aEcritDepuis !== null) return m.aEcritDepuis;
      return m.rangees.filter((r) => {
        const x = lireMarque(r.marque);
        return x && ['ecrit', 'retenu', 'retire'].includes(x.etat) && String(x.le) >= depuis;
      }).length;
    },
    extraitsVieux(seuil) {
      note('extraitsVieux', seuil);
      return copie(m.vieux);
    }
  };
  const jourUtc = () => iso(m.t).slice(0, 10);
  m.client = {
    async feuille(gameId) {
      m.feuilles.push(gameId);
      const v = m.reponses(gameId, m);
      const d = (m.parJourClient[jourUtc()] ??= { feuille: 0 });
      if (!(v instanceof Error && v.sansRequete)) d.feuille += 1;
      if (v instanceof Error) {
        // Lot E2b-3b (mineur 13) : `requetes` posé seulement sur une Erreur365 qui n'en a pas (0, le défaut du constructeur) ;
        // une autre erreur (TypeError…) est levée telle quelle, sans `requetes`.
        if (v instanceof Erreur365 && !(Number.isInteger(v.requetes) && v.requetes > 0)) v.requetes = v.sansRequete ? 0 : 1;
        throw v;
      }
      if (v instanceof DonneesQuiLevent) return reponseQuiLeve(gameId, v.erreur); // Lot E2b-3b : lue en E:2955, FABRIQUÉE
      return { gameId, url: `essai/${gameId}`, requetes: 1, donnees: v ?? reponse(gameId) };
    },
    etat: () => ({ jourUtc: jourUtc(), ferme: null }),
    sante: () => (m.santeLeve ? santeQuiLeve() : m.sante ?? { parJour: Object.fromEntries(Object.entries(m.parJourClient).map(([j, pt]) => [j, { parType: { ...pt } }])), derniereErreur: null })
  };
  m.deps = {
    maintenant: () => m.t,
    joueurs365: async () => m.j,
    lireJson: (chemin, defaut) => {
      m.lus.push(chemin);
      if (m.lireJsonLeve) throw new Error('JSON illisible après 3 essais (essai)');
      return m.corrections === undefined ? defaut : copie(m.corrections);
    },
    cheminCorrectionsJoueurs365: () => CHEMIN,
    joueursEnService: () => m.enService,
    miseEnServiceJoueurs365: () => m.miseEnService
  };
  if (m.chrono) m.deps.chrono = m.chrono;
  return m;
}
const erreur = (nature, statut = null) => new Erreur365(nature, `essai : ${nature}`, { type: 'feuille', statut });
const appels = (m, quoi) => m.appels[quoi] ?? [];
const vider = (m) => {
  m.appels = {};
  m.journal = [];
  m.feuilles = [];
  m.lus = [];
};

/** Une passe : l'état de la passe posé à la main (budget et client de la passe RÉELS), puis l'étape seule. */
async function passer(m, { t = m.t, liens = true, depense = 0, feuillesLues = 0 } = {}) {
  m.t = typeof t === 'string' ? Date.parse(t) : t;
  vider(m);
  const budget = E.creerBudget365({ premiere: false, requetesDuJourAuDebut: m.requetesDuJourAuDebut });
  if (depense) budget.noter('feuille', depense);
  for (let i = 0; i < feuillesLues; i += 1) budget.noter('feuille', 0); // Lot E2b-3b (mineur 12) : feuilles de la passe déjà prises
  const p = { id: iso(m.t), brut: m.client, budget, client: E.clientDeLaPasse365(m.client, budget), database: { essai: true } };
  if (liens) p.liens = { liensDe: (x) => m.liens(x) };
  p.pret = Promise.resolve(p);
  const ctx = { reason: 'essai', passe365: p, derniere: () => null, derniersDetails: (k) => m.details[k] ?? null, annuairesDus: false };
  const etape = E.creerEtapes365(m.deps).find((e) => e.key === 'joueurs365');
  assert.ok(etape, 'l’étape joueurs365 est listée (deps.joueurs365 donné)');
  assert.equal(etape.due(ctx), true);
  const r = await etape.run(ctx);
  m.details.joueurs365 = r.details;
  m.ctx = ctx;
  m.budget = budget;
  if (r.alert !== undefined) m.alerte = r.alert.value;
  return r;
}
const raisons = (r) => r?.alert?.value?.raisons ?? [];
/** Trois rangées de 49 h (le 20/12 à 15 h ; T0 le 22/12 à 16 h). */
const trois = (plus = {}) => [1, 2, 3].map((n) => rangee(n, plus));

// ==================================================================================================== T8, T19 (R67, R68)
test('T8. (A3) Constantes fausses, retrait FABRIQUÉ (fin passée à afterextra) : retirer une fois en mode passe, 0 appel au client, 0 ranger, 0 ecrire, 0 lireJson ; le résumé de R68 ; alerte nulle (jumeau : retirer lève → raison retrait, warn, 7a faite, parJour recopié)', async () => {
  const r = rangee(1, { reason: 'afterextra' });
  r.marque = JSON.stringify(marqueDe({ ...r, reason: null }));
  const m = monde({ rangees: [r, rangee(2)], aRetirer: [{ source_ref: r.source_ref, match_key: r.matchKey, motif: 'fin-changee' }], enService: false });
  const s = await passer(m);
  assert.equal(appels(m, 'retirer').length, 1, 'retirer une fois');
  assert.deepEqual(appels(m, 'retirer')[0][1], { maintenant: iso(T0), mode: 'passe' });
  assert.deepEqual(appels(m, 'retirer')[0][0], [{ source_ref: r.source_ref, match_key: r.matchKey, motif: 'fin-changee' }]);
  assert.deepEqual([m.feuilles.length, appels(m, 'ranger').length, appels(m, 'ecrire').length, m.lus.length, appels(m, 'liste').length], [0, 0, 0, 0, 0]);
  assert.equal(s.summary, 'Débranchée : retrait seul (1 match retiré).');
  assert.equal(s.status, 'ok');
  assert.equal(s.alert?.key, 'joueurs365');
  assert.equal(s.alert.value, null);
  assert.equal(s.details.enService, false);
  assert.equal(s.changed, true, 'des lignes partent');
  assert.equal(lireMarque(m.rangees[0].marque).etat, 'retire');
  // Jumeau : retirer lève ; la passe continue (7a faite), parJour recopié (même jour UTC).
  const j = monde({ rangees: [r], aRetirer: [{ source_ref: r.source_ref, match_key: r.matchKey, motif: 'fin-changee' }], enService: false, retirerLeve: true });
  j.details.joueurs365 = { parJour: { jour: '2026-12-22', requetes: 7, ecrits: 2 }, annuaire: { jour: '2026-12-21', demandeLe: iso(T0 - 20 * H), ecritsDepuis: 1 } };
  const sj = await passer(j);
  assert.deepEqual(raisons(sj), ['retrait']);
  assert.equal(sj.status, 'warn');
  assert.equal(sj.details.retrait.passesEnPanne, 1);
  assert.match(sj.details.retrait.erreur, /SQLITE_BUSY/);
  assert.equal(appels(j, 'aEcritDepuis').length, 1, '7a faite malgré le retrait en panne');
  assert.deepEqual(sj.details.parJour, { jour: '2026-12-22', requetes: 7, ecrits: 2 });
  assert.equal(j.feuilles.length, 0);
});

test('T19. (A3) Constantes fausses, retrait FABRIQUÉ (2-1 corrigé en 2-2) : retirer une fois, 0 requête, 0 écriture, le résumé de R68, alerte nulle ; deux matchs retirés au pluriel (jumeau : retrait en panne deux passes de suite → passesEnPanne 2)', async () => {
  const r = rangee(1, { score: { home: 2, away: 2 } });
  r.marque = JSON.stringify(marqueDe({ ...r, score: { home: 2, away: 1 } }));
  const r2 = rangee(2, { score: { home: 0, away: 0 } });
  r2.marque = JSON.stringify(marqueDe({ ...r2, score: { home: 1, away: 0 } }));
  const m = monde({ rangees: [r, r2], aRetirer: [r, r2].map((x) => ({ source_ref: x.source_ref, match_key: x.matchKey, motif: 'score-corrige' })), enService: false });
  const s = await passer(m);
  // Lot E2b-3b (R3b-9, retouche permise) : les deux rangées données à retirer, en mode passe, quel que soit le nombre
  // d'appels (un seul au départ ; un par rangée ensuite) ; le compte exact des appels est tenu par `T8. témoin (3b)`.
  assert.deepEqual(appels(m, 'retirer').flatMap(([liste]) => liste.map((x) => x.match_key)), [r.matchKey, r2.matchKey]);
  assert.ok(appels(m, 'retirer').length > 0 && appels(m, 'retirer').every(([, opt]) => opt.mode === 'passe'), JSON.stringify(appels(m, 'retirer')));
  assert.deepEqual([m.feuilles.length, appels(m, 'ranger').length, appels(m, 'ecrire').length, m.lus.length], [0, 0, 0, 0]);
  assert.equal(s.summary, 'Débranchée : retrait seul (2 matchs retirés).');
  assert.equal(s.alert.value, null);
  assert.equal(s.details.retrait.retires, 2);
  // Jumeau : deux passes de suite en panne.
  const j = monde({ rangees: [r], aRetirer: [{ source_ref: r.source_ref, match_key: r.matchKey, motif: 'score-corrige' }], enService: false, retirerLeve: true });
  await passer(j);
  const s2 = await passer(j, { t: T0 + 3 * H });
  assert.equal(s2.details.retrait.passesEnPanne, 2);
  assert.deepEqual(raisons(s2), ['retrait']);
});

// ==================================================================================================== T1 (R75, R76, R81)
test('T1. (A5) Trois rangées de 49 h, RÉEL 4732616, code de poste 5 FABRIQUÉ dans les deux premières : deux ranger, 0 ecrire pour elles, raison traduction, la 3e demandée et écrite ; passe suivante : les deux refaites depuis l’extrait, 0 requête (jumeau : deux réponses sans members → arrêt forme, 3e non demandée, 0 ranger, retrait fait)', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, reponses: (g) => (g === rs[0].gameId || g === rs[1].gameId ? reponse(g, posteCinq) : undefined) });
  const s = await passer(m);
  assert.deepEqual(m.feuilles, rs.map((r) => r.gameId));
  assert.deepEqual(appels(m, 'ranger').map(([e]) => e.source_ref), rs.map((r) => r.source_ref), 'chaque extrait rangé avant la traduction');
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => es[0].source_ref), [rs[2].source_ref], 'rien écrit pour les deux en panne');
  assert.equal(appels(m, 'ecrire')[0][0][0].etat, 'ecrit');
  assert.ok(raisons(s).includes('traduction'), JSON.stringify(s.alert));
  assert.equal(s.status, 'warn');
  assert.equal(s.details.courant.ecrits, 1);
  assert.equal(rs[0].marque, null, 'une panne n’est jamais marquée');
  // Passe suivante : les deux refaites depuis l'extrait, sans requête.
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 0, '0 requête');
  assert.deepEqual(appels(m, 'lireExtrait').map(([k]) => k).sort(), [rs[0].matchKey, rs[1].matchKey].sort());
  assert.equal(appels(m, 'ecrire').length, 0);
  assert.ok(raisons(s2).includes('traduction'));
  // Jumeau : deux réponses sans members → arrêt forme.
  const j = monde({ rangees: trois(), reponses: (g, w) => (g !== w.rangees[2].gameId ? reponse(g, sansMembres) : undefined), aRetirer: [] });
  const sj = await passer(j);
  assert.equal(sj.details.courant.arret?.raison, 'forme');
  assert.equal(j.feuilles.length, 2, 'la 3e non demandée');
  assert.equal(appels(j, 'ranger').length, 0);
  assert.equal(appels(j, 'aRetirer').length, 1, 'retrait fait');
  assert.equal(sj.status, 'warn');
  // Jumeau : forme, bonne, forme : la bonne extraction remet le compte à zéro, pas d'arrêt.
  const f = monde({ rangees: trois(), reponses: (g, w) => (g === w.rangees[1].gameId ? undefined : reponse(g, sansMembres)) });
  const sf = await passer(f);
  assert.equal(f.feuilles.length, 3);
  assert.equal(sf.details.courant.arret, null);
  assert.equal(sf.details.courant.formes, 2);
});

// ==================================================================================================== T15 (R72, R88)
test('T15. (A1) Coup d’envoi il y a 47 h 59 : aucune feuille ; 48 h 00 : une (jumeau : sans kickoff, l’âge part de la date à 0 h UTC)', async () => {
  const jeune = rangee(1, { kickoff: iso(T0 - 48 * H + 60_000), date: '2026-12-20' });
  const pile = rangee(2, { kickoff: iso(T0 - 48 * H), date: '2026-12-20' });
  const m = monde({ rangees: [jeune, pile] });
  const s = await passer(m);
  assert.deepEqual(m.feuilles, [pile.gameId]);
  assert.equal(s.details.courant.tropJeunes, 1);
  assert.equal(jeune.marque, null, 'trop jeune : ni requête ni marque');
  // Jumeau : sans kickoff, la date à 0 h UTC (le 20/12 : 64 h, lue ; le 21/12 : 40 h, non).
  const j = monde({ rangees: [rangee(3, { kickoff: null, date: '2026-12-20' }), rangee(4, { kickoff: null, date: '2026-12-21' })] });
  const sj = await passer(j);
  assert.deepEqual(j.feuilles, [4900003]);
  assert.equal(sj.details.courant.tropJeunes, 1);
});

// ==================================================================================================== T20 (R78)
test('T20. (A13, correction 27) Fichier changé : nonRelies rend une ecrit et une retenu, chacune refaite depuis son extrait (deux lireExtrait, deux ecrire à relance vraie), 0 requête, gardesDeroule compté (jumeau : fichier égal → nonRelies non appelé ; sans extrait → relancesSansExtrait 1)', async () => {
  const a = rangee(1, { aExtrait: true });
  const b = rangee(2, { aExtrait: true });
  a.marque = JSON.stringify(marqueDe(a, { etat: 'ecrit' }));
  b.marque = JSON.stringify(marqueDe(b, { etat: 'retenu', motif: 'buteur' }));
  const fichier = [{ athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }, { matchKey: a.matchKey, side: 'home', membreId: 66424678, playerId: 'fotmob-99002', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }];
  const extraits = { [a.matchKey]: extraitDe(reponse(a.gameId), a.matchKey, lireMarque(a.marque).lue_le), [b.matchKey]: extraitDe(reponse(b.gameId), b.matchKey, lireMarque(b.marque).lue_le) };
  const m = monde({ rangees: [a, b], extraits, corrections: fichier, nonRelies: [a, b].map(deLaListe), gardesDeroule: 1 });
  m.details.joueurs365 = { corrections: { sha1: 'autre', empreinte: 'autre', entrees: 0, refusees: 0, indisponible: false } };
  const s = await passer(m);
  assert.equal(appels(m, 'nonRelies').length, 1);
  assert.deepEqual(appels(m, 'nonRelies')[0][0], { membres: [`${a.matchKey}|home|66424678`], athletes: [69601] });
  assert.deepEqual(appels(m, 'lireExtrait').map(([k]) => k), [a.matchKey, b.matchKey]);
  const relances = appels(m, 'ecrire').map(([es]) => es[0]);
  assert.deepEqual(relances.map((e) => [e.source_ref, e.relance]), [[a.source_ref, true], [b.source_ref, true]]);
  assert.equal(m.feuilles.length, 0, '0 requête');
  assert.equal(s.details.relances.relancees, 2);
  assert.equal(s.details.relances.gardesDeroule, 2);
  // Jumeau : le même fichier à la passe suivante → nonRelies non appelé.
  await passer(m, { t: T0 + 3 * H });
  assert.equal(appels(m, 'nonRelies').length, 0);
  // Jumeau : sans extrait.
  const c = rangee(3);
  c.marque = JSON.stringify(marqueDe(c));
  const j = monde({ rangees: [c], corrections: fichier, nonRelies: [deLaListe(c)] });
  const sj = await passer(j);
  assert.equal(sj.details.relances.relancesSansExtrait, 1);
  assert.equal(appels(j, 'ecrire').length, 0);
});

// ==================================================================================================== T24 (R79, R87)
test('T24. 1re passe du jour de Paris, aEcritDepuis 3 : ctx.annuairesDus vrai ; phase 5 qui lève après une écriture : vrai ; débranchée après un retrait : vrai (jumeau : aEcritDepuis 0, ou 2e passe du jour : faux)', async () => {
  const avant = { annuaire: { jour: '2026-12-21', demandeLe: '2026-12-20T23:30:00.000Z', ecritsDepuis: 1 } };
  const m = monde({ aEcritDepuis: 3 });
  m.details.joueurs365 = copie(avant);
  const s = await passer(m);
  assert.equal(m.ctx.annuairesDus, true);
  assert.deepEqual(appels(m, 'aEcritDepuis'), [['2026-12-20T23:30:00.000Z']]);
  assert.deepEqual(s.details.annuaire, { jour: '2026-12-22', demandeLe: iso(T0), ecritsDepuis: 3 });
  // Phase 5 qui lève après une écriture. Lot E2b-3b (mineur 13, retouche permise) : la 2e réponse a un accesseur
  // `donnees` qui lève (FABRIQUÉ), lu en E:2955, hors du filet de la feuille ; les assertions sont celles d'E2b-3.
  const rs = trois();
  const k = monde({ rangees: rs, reponses: (g) => (g === rs[1].gameId ? new DonneesQuiLevent(new TypeError('essai : bogue')) : undefined) });
  k.details.joueurs365 = copie(avant);
  const sk = await passer(k);
  assert.ok(sk.details.exceptions?.courant, JSON.stringify(sk.details.exceptions));
  assert.equal(appels(k, 'ecrire').length, 1);
  assert.equal(k.ctx.annuairesDus, true);
  // Débranchée après un retrait.
  const r = rangee(1, { reason: 'afterextra' });
  r.marque = JSON.stringify(marqueDe({ ...r, reason: null }));
  const d = monde({ rangees: [r], aRetirer: [{ source_ref: r.source_ref, match_key: r.matchKey, motif: 'fin-changee' }], enService: false });
  d.details.joueurs365 = copie(avant);
  await passer(d);
  assert.equal(d.ctx.annuairesDus, true);
  // Jumeaux : aEcritDepuis 0 → faux (le jour seul avance) ; 2e passe du jour → pas d'appel, faux.
  const z = monde({ aEcritDepuis: 0 });
  z.details.joueurs365 = copie(avant);
  const sz = await passer(z);
  assert.equal(z.ctx.annuairesDus, false);
  assert.deepEqual(sz.details.annuaire, { jour: '2026-12-22', demandeLe: '2026-12-20T23:30:00.000Z', ecritsDepuis: 1 }, 'R79 : « sinon jour seul avance »');
  await passer(z, { t: T0 + 3 * H });
  assert.equal(appels(z, 'aEcritDepuis').length, 0);
  assert.equal(z.ctx.annuairesDus, false);
});

// ==================================================================================================== T25 (R74, R78)
test('T25. Arrêt aux détails d’avant (jusqua à venir), ou derniereErreur feuille limite d’il y a 1 h : 0 feuille, la rangée retire à extrait écrite, relances et retrait faits ; 429 à la 1re feuille : jusqua = finArretDuJour365(le), 0 requête de plus, ni à la passe suivante (jumeau : jusqua passé, ou derniereErreur de type classement → requêtes)', async () => {
  const fichier = [{ athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }];
  const faire = (o = {}) => {
    const retiree = rangee(1, { aExtrait: true });
    const ancienne = marqueDe(retiree, { etat: 'ecrit', heures: 40 });
    retiree.marque = JSON.stringify(M.marqueRetireJoueurs365({ avant: ancienne, motif: 'fin-changee', le: iso(T0 - 20 * H), rangee: complete(retiree) }));
    const neuve = rangee(2);
    const relancee = rangee(3, { aExtrait: true });
    relancee.marque = JSON.stringify(marqueDe(relancee));
    const extraits = { [retiree.matchKey]: extraitDe(reponse(retiree.gameId), retiree.matchKey, ancienne.lue_le), [relancee.matchKey]: extraitDe(reponse(relancee.gameId), relancee.matchKey, lireMarque(relancee.marque).lue_le) };
    return monde({ rangees: [retiree, neuve, relancee], extraits, corrections: fichier, nonRelies: [deLaListe(relancee)], ...o });
  };
  // a. L'arrêt des détails d'avant court encore.
  const a = faire();
  a.details.joueurs365 = { arretDuJour: { jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - 2 * H), jusqua: iso(T0 + 6 * H) }, enPanne: ['365:4800009'] };
  const sa = await passer(a);
  assert.equal(a.feuilles.length, 0, '0 feuille');
  assert.deepEqual(appels(a, 'ecrire').map(([es]) => [es[0].source_ref, es[0].relance]), [['365:4900001', false], ['365:4900003', true]], 'la rangée retire écrite depuis son extrait ; la relance faite');
  assert.equal(appels(a, 'aRetirer').length, 1);
  assert.equal(sa.details.courant.arret?.raison, 'arret-du-jour');
  assert.deepEqual(sa.details.arretDuJour, { jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - 2 * H), jusqua: iso(T0 + 6 * H) }, 'l’arrêt d’avant recopié');
  assert.deepEqual(sa.details.enPanne, ['365:4800009'], 'aucune requête : enPanne recopié (R87)');
  // b. La santé du client : derniereErreur feuille limite il y a 1 h.
  const b = faire({ sante: { parJour: {}, derniereErreur: { le: iso(T0 - H), type: 'feuille', nature: 'limite', statut: 429, message: 'HTTP 429' } } });
  const sb = await passer(b);
  assert.equal(b.feuilles.length, 0);
  assert.equal(sb.details.arretDuJour?.jusqua, finArretDuJour365(iso(T0 - H)));
  assert.equal(appels(b, 'ecrire').length, 2);
  // c. 429 à la 1re feuille : plus aucune requête, ni à la passe suivante.
  const c = monde({ rangees: trois(), reponses: () => erreur('limite', 429) });
  const sc = await passer(c);
  assert.equal(c.feuilles.length, 1);
  assert.equal(sc.details.arretDuJour?.jusqua, finArretDuJour365(iso(T0)));
  assert.deepEqual([sc.details.arretDuJour?.nature, sc.details.arretDuJour?.statut, sc.details.arretDuJour?.le], ['limite', 429, iso(T0)]);
  await passer(c, { t: T0 + 3 * H });
  assert.equal(c.feuilles.length, 0, 'ni à la passe suivante');
  // Jumeaux : jusqua passé ; derniereErreur de type classement.
  const d = faire();
  d.details.joueurs365 = { arretDuJour: { jour: '2026-12-21', nature: 'limite', statut: 429, le: iso(T0 - 30 * H), jusqua: iso(T0 - H) } };
  await passer(d);
  assert.deepEqual(d.feuilles, [4900002]);
  const e = faire({ sante: { parJour: {}, derniereErreur: { le: iso(T0 - H), type: 'classement', nature: 'limite', statut: 429, message: 'HTTP 429' } } });
  await passer(e);
  assert.deepEqual(e.feuilles, [4900002]);
});

// ==================================================================================================== T26 (R75, R81)
test('T26. Deux passes arrêtées sur pannes (5xx neufs) : raison arret, depuis gardé ; une seule : rien ; puis une passe sans arrêt : levée (jumeau : deux arrêts sur budget → aucune alerte)', async () => {
  const rs = [1, 2, 3, 4, 5, 6].map((n) => rangee(n));
  let enPanne = new Set([rs[0].gameId, rs[1].gameId]);
  const m = monde({ rangees: rs, reponses: (g) => (enPanne.has(g) ? erreur('serveur', 503) : undefined) });
  const s1 = await passer(m);
  assert.equal(s1.details.courant?.arret?.raison, 'pannes');
  assert.deepEqual(m.feuilles, [rs[0].gameId, rs[1].gameId]);
  assert.equal(s1.details.passesArretees, 1);
  assert.ok(!raisons(s1).includes('arret'), 'une seule passe arrêtée : pas d’alerte « arret »');
  enPanne = new Set([rs[2].gameId, rs[3].gameId]);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.deepEqual(m.feuilles, [rs[2].gameId, rs[3].gameId], 'les pannes d’avant en fin de liste');
  assert.equal(s2.details.passesArretees, 2);
  assert.ok(raisons(s2).includes('arret'));
  assert.equal(s2.alert.value.passesArretees, 2);
  assert.equal(s2.alert.value.depuis, iso(T0 + 3 * H));
  enPanne = new Set([rs[4].gameId, rs[5].gameId]);
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.ok(raisons(s3).includes('arret'));
  assert.equal(s3.alert.value.depuis, iso(T0 + 3 * H), 'depuis gardé tant que l’alerte reste');
  enPanne = new Set();
  const s4 = await passer(m, { t: T0 + 9 * H });
  assert.equal(s4.details.courant.arret, null);
  assert.equal(s4.details.passesArretees, 0);
  assert.equal(s4.alert.value, null, 'une passe qui demande sans s’arrêter lève l’alerte');
  // Jumeau : deux arrêts sur budget (budget de la passe épuisé avant toute requête).
  const b = monde({ rangees: [rangee(1)], requetesDuJourAuDebut: 1199 });
  const b1 = await passer(b);
  const b2 = await passer(b, { t: T0 + 3 * H });
  assert.deepEqual([b1.details.courant.arret?.raison, b2.details.courant.arret?.raison], ['budget', 'budget']);
  assert.equal(b2.alert.value, null);
  assert.equal(b2.details.courant.pannes, 0);
  // Jumeau : panne, réponse, panne : une réponse remet les pannes de suite à zéro, pas d'arrêt.
  const rs2 = [1, 2, 3].map((n) => rangee(n));
  const q = monde({ rangees: rs2, reponses: (g) => (g === rs2[1].gameId ? undefined : erreur('serveur', 503)) });
  const sq = await passer(q);
  assert.deepEqual(q.feuilles, rs2.map((r) => r.gameId));
  assert.equal(sq.details.courant.arret, null);
  assert.equal(sq.details.courant.pannes, 2);
});

// ==================================================================================================== T28 (R70)
test('T28. (A12) lireJson qui lève : 0 feuille, 0 ranger, 0 ecrire, raison corrections, warn, retrait fait, corrections indisponibles (jumeau : fichier absent, [] → écritures faites)', async () => {
  const m = monde({ rangees: trois(), lireJsonLeve: true });
  const s = await passer(m);
  assert.deepEqual([m.feuilles.length, appels(m, 'ranger').length, appels(m, 'ecrire').length], [0, 0, 0]);
  assert.ok(raisons(s).includes('corrections'));
  assert.equal(s.status, 'warn');
  assert.equal(appels(m, 'aRetirer').length, 1, 'retrait fait');
  assert.equal(s.details.corrections.indisponible, true);
  // Jumeau : fichier absent (lireJson rend le défaut []).
  const j = monde({ rangees: trois() });
  const sj = await passer(j);
  assert.equal(appels(j, 'ecrire').length, 3);
  assert.equal(sj.details.corrections.indisponible, false);
  assert.equal(sj.details.corrections.entrees, 0);
  assert.deepEqual(j.lus, [CHEMIN]);
  assert.ok(!raisons(sj).includes('corrections'));
});

// ==================================================================================================== T74 (R64, R66)
test('T74. Sans deps.joueurs365 : les quatre clés de T55 ; avec : cinq, joueurs365 en dernier, due par défaut ; FotMob forcé : RAISON_FOTMOB_OUVERT ; dependancesParDefaut365 : joueurs365 fonction, chemin data/runtime/corrections-joueurs-365.json, rien lu', async () => {
  const sans = { maintenant: () => T0, statistiques365: async () => ({}), classements365: async () => ({}) };
  assert.deepEqual(E.creerEtapes365(sans).map((e) => e.key), ['calendrier365', 'resultats365', 'statistiques365', 'classements365']);
  const m = monde();
  const avec = E.creerEtapes365({ ...sans, ...m.deps });
  assert.deepEqual(avec.map((e) => e.key), ['calendrier365', 'resultats365', 'statistiques365', 'classements365', 'joueurs365']);
  const etape = avec.at(-1);
  assert.equal(etape.label, 'Joueurs des matchs (365Scores)');
  assert.equal(etape.due({}), true);
  interrupteur.forcer('fotmob');
  try {
    assert.equal(etape.due({}), false);
    assert.equal(etape.pourquoiPasDue({}), E.RAISON_FOTMOB_OUVERT);
  } finally {
    interrupteur.remettre();
  }
  assert.equal(etape.due({}), true);
  // Due quelles que soient les constantes : le défaut (rien de dit par deps) mène au retrait seul s'il est faux.
  const defaut = monde();
  delete defaut.deps.joueursEnService;
  delete defaut.deps.miseEnServiceJoueurs365;
  const sd = await passer(defaut);
  assert.equal(sd.details.enService, J.JOUEURS_365_EN_SERVICE === true);
  if (J.JOUEURS_365_EN_SERVICE !== true) assert.match(sd.summary, /^Débranchée : retrait seul/);
  // Les dépendances du serveur : une fonction de plus, le chemin du fichier fait à la main (jamais lu ici).
  const d = E.dependancesParDefaut365();
  assert.equal(typeof d.joueurs365, 'function');
  assert.equal(typeof d.cheminCorrectionsJoueurs365, 'function');
  const chemin = d.cheminCorrectionsJoueurs365();
  assert.equal(chemin, E.CHEMIN_CORRECTIONS_JOUEURS_365);
  assert.ok(chemin.endsWith(path.join('data', 'runtime', 'corrections-joueurs-365.json')), chemin);
  assert.equal(path.dirname(chemin), path.dirname(E.CHEMINS_365.resultats365));
});

// ==================================================================================================== T75 (R65, R69)
test('T75. Première constante vraie, mise en service vide : 0 liste, 0 feuille, 0 lireJson, raison mise-en-service, warn (jumeau : mise en service 2026-12-20 → la rangée du 18/12 lue, celle du 17/12 non)', async () => {
  const m = monde({ rangees: [rangee(1, { date: '2026-12-18' })], miseEnService: '' });
  const s = await passer(m);
  assert.deepEqual([appels(m, 'liste').length, m.feuilles.length, m.lus.length], [0, 0, 0]);
  assert.deepEqual(raisons(s), ['mise-en-service']);
  assert.equal(s.status, 'warn');
  assert.match(s.summary, /^Mise en service non datée : rien n'est lu\./);
  assert.equal(appels(m, 'aRetirer').length, 1);
  assert.equal(appels(m, 'aEcritDepuis').length, 1, '7a faite');
  // Jumeau : la mise en service datée.
  const j = monde({ rangees: [rangee(1, { date: '2026-12-18' }), rangee(2, { date: '2026-12-17' })], miseEnService: '2026-12-20' });
  j.deps.rattrapageEnService = () => false; // Lot E2b-4b (décision 5) : la seconde fausse, injectée
  await passer(j);
  assert.deepEqual(appels(j, 'liste')[0][0], { depuis: '2026-12-17' });
  assert.deepEqual(j.feuilles, [4900001]);
});

// ==================================================================================================== T76 (R72, R73)
test('T76. 25 rangées de 49 h et plus : 20 feuilles, les plus récentes ; parJour du jour UTC à 150 : 10 ; budget de la passe épuisé : arrêt budget, 0 panne (jumeau : parJour de la veille → repart de 0)', async () => {
  const vingtCinq = () => Array.from({ length: 25 }, (_, i) => rangee(i + 1, { date: `2026-12-${String(19 - Math.floor(i / 5)).padStart(2, '0')}`, heure: `${String(10 + (i % 5)).padStart(2, '0')}:00` }));
  const m = monde({ rangees: vingtCinq() });
  const s = await passer(m);
  const attendu = [...m.rangees].sort((a, b) => b.date.localeCompare(a.date) || b.kickoff.localeCompare(a.kickoff) || a.matchKey.localeCompare(b.matchKey)).slice(0, 20).map((r) => r.gameId);
  assert.deepEqual(m.feuilles, attendu);
  assert.equal(s.details.courant.arret?.raison, 'plafond-passe');
  assert.deepEqual(s.details.parJour, { jour: '2026-12-22', requetes: 20, ecrits: 20 });
  // parJour du jour à 150 : 10 de plus.
  const p = monde({ rangees: vingtCinq() });
  p.details.joueurs365 = { parJour: { jour: '2026-12-22', requetes: 150, ecrits: 9 } };
  const sp = await passer(p);
  assert.equal(p.feuilles.length, 10);
  assert.equal(sp.details.courant.arret?.raison, 'plafond-jour');
  assert.equal(sp.details.parJour.requetes, 160);
  // Budget de la passe épuisé (resultats365 a tout pris).
  const b = monde({ rangees: vingtCinq(), requetesDuJourAuDebut: 1199 });
  const sb = await passer(b);
  assert.equal(b.feuilles.length, 0);
  assert.equal(sb.details.courant.arret?.raison, 'budget');
  assert.equal(sb.details.courant.pannes, 0);
  assert.equal(b.budget.refus.feuille, 1, 'refusée par le budget, sans requête');
  // Jumeau : parJour de la veille.
  const v = monde({ rangees: vingtCinq() });
  v.details.joueurs365 = { parJour: { jour: '2026-12-21', requetes: 160, ecrits: 20 } };
  const sv = await passer(v);
  assert.equal(v.feuilles.length, 20);
  assert.equal(sv.details.parJour.jour, '2026-12-22');
});

// ==================================================================================================== T77 (R71)
test('T77. Deux matchs d’un club (à jumeau écarté) : un seul effectif, ids d’idsDuClub365 (jumeau compris), avant ecrire ; fusions une fois (jumeau : un autre club → un second appel)', async () => {
  const ligne = LIGNES_NOMMEES_CLUBS_365.find((l) => l?.nommee?.jumeau_ecarte);
  assert.ok(ligne, 'une ligne nommée à jumeau écarté (Vicenza)');
  const club = ligne.team_id;
  const ids = E.idsDuClub365(club);
  assert.ok(ids.length >= 2);
  const a = rangee(1, { home_id: club, away_id: 'fotmob-777' });
  const b = rangee(2, { home_id: club, away_id: 'fotmob-777', heure: '12:00' }); // 52 h : les deux sont lues
  const effectifs = { [club]: EFFECTIF.home, 'fotmob-777': EFFECTIF.away, 'fotmob-888': EFFECTIF.away };
  const m = monde({ rangees: [a, b], effectifs });
  await passer(m);
  const duClub = appels(m, 'effectif').filter(([x]) => x.includes(club));
  assert.equal(duClub.length, 1, 'un effectif par club et par passe');
  assert.deepEqual(duClub[0][0], ids);
  assert.deepEqual(duClub[0][1], { du: '2025-11-30', au: '2026-11-30' });
  assert.ok(m.journal.indexOf('effectif') < m.journal.indexOf('ecrire'), 'avant l’écrivain');
  assert.equal(appels(m, 'fusions').length, 1);
  assert.equal(appels(m, 'ecrire').length, 2);
  // Jumeau : un autre club.
  const c = rangee(3, { home_id: 'fotmob-888', away_id: 'fotmob-777' });
  const j = monde({ rangees: [rangee(1, { home_id: club, away_id: 'fotmob-777' }), c], effectifs }); // une rangée neuve : `a` est écrite
  await passer(j);
  assert.equal(appels(j, 'effectif').length, 3, 'club, adversaire commun, autre club');
});

// ==================================================================================================== T78 (R76, R77)
test('T78. entree.rangee = la vue du contexte (le déroulé d’E2b ôté) ; marqueAvant = le texte de la liste ; rangee-changee compté ; ranger rend porte-fermee : 0 traduction ; ranger lève : arrêt magasin, 0 requête de plus (jumeau : sans refus → ecrits 1)', async () => {
  // a. La vue : une rangée écrite dont le déroulé en base est celui qu'E2b a écrit (même sha1) ; relance par le fichier.
  const texte = JSON.stringify([{ type: 'but', minute: 9 }]);
  const a = rangee(1, { aExtrait: true, events: texte });
  a.marque = JSON.stringify(marqueDe(a, { deroule: { etat: 'ecrit', sha1: sha1(texte) } }));
  const fichier = [{ athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }];
  const m = monde({ rangees: [a], extraits: { [a.matchKey]: extraitDe(reponse(a.gameId), a.matchKey, lireMarque(a.marque).lue_le) }, corrections: fichier, nonRelies: [deLaListe(a)] });
  const texteAvant = a.marque; // le faux magasin réécrit la marque de `a` en écrivant : la vue se juge sur celle d'avant
  await passer(m);
  const e = appels(m, 'ecrire')[0]?.[0]?.[0];
  assert.ok(e, 'la rangée relancée depuis son extrait est écrite');
  assert.deepEqual(e.rangee, M.rangeeApresRetraitJoueurs365(complete(a), lireMarque(texteAvant)));
  assert.equal(e.rangee.events, null, 'le déroulé écrit par E2b n’est pas vu');
  assert.equal(e.marqueAvant, texteAvant, 'le texte de la liste, tel quel');
  // b. rangee-changee : compté par motif, sans marque.
  const rs = trois();
  const b = monde({ rangees: rs, refusEcrivain: (x) => (x.source_ref === rs[0].source_ref ? { motif: 'rangee-changee', marque: false } : null) });
  const sb = await passer(b);
  assert.equal(sb.details.refusEcrivain['rangee-changee'], 1);
  assert.equal(sb.details.courant.ecrits, 2);
  assert.equal(rs[0].marque, null);
  // c. ranger rend porte-fermee : ni traduction ni écriture, compté.
  const c = monde({ rangees: trois(), rangerRend: (x, w) => (x.source_ref === w.rangees[0].source_ref ? { range: 0, refus: { motif: 'porte-fermee', detail: 'essai' } } : null) });
  const sc = await passer(c);
  assert.equal(sc.details.refusExtrait['porte-fermee'], 1);
  assert.deepEqual(appels(c, 'ecrire').map(([es]) => es[0].source_ref), [c.rangees[1].source_ref, c.rangees[2].source_ref]);
  // d. ranger lève : arrêt magasin, plus aucune requête.
  const d = monde({ rangees: trois(), rangerLeve: true });
  const sd = await passer(d);
  assert.equal(sd.details.courant.arret?.raison, 'magasin');
  assert.equal(d.feuilles.length, 1);
  assert.equal(appels(d, 'ecrire').length, 0);
  assert.equal(sd.status, 'warn');
  // Jumeau : sans refus.
  const j = monde({ rangees: [rangee(1)] });
  const sj = await passer(j);
  assert.equal(sj.details.courant.ecrits, 1);
});

// ==================================================================================================== T79 (R80)
test('T79. La nuit, première constante vraie : trois extraits vieux, un lié à un pari : purger une fois, garder = sa clé ; 2e passe de la nuit : pas d’appel (jumeau : liensDe lève → pas de purge, nuit en attente ; débranchée → jamais)', async () => {
  const NUIT = Date.parse('2026-12-21T23:30:00.000Z'); // mardi 22/12, 0 h 30 à Paris
  const vieux = [1, 2, 3].map((n) => ({ ...deLaListe(rangee(n, { date: '2026-11-10' })), match_key: `2026-11-10-dom-${n}-ext-${n}`, lu_le: '2026-11-12T10:00:00.000Z' }));
  const lie = vieux[1];
  const m = monde({ vieux, liens: (x) => (x.source_ref === lie.source_ref ? { paris: [{ id: 'p1' }], pronostics: [] } : AUCUN) });
  m.details.joueurs365 = { nuit: { jour: '2026-12-21', le: '2026-12-20T23:30:00.000Z' } };
  const s = await passer(m, { t: NUIT });
  assert.deepEqual(appels(m, 'extraitsVieux'), [[iso(NUIT - 30 * JOUR)]]);
  assert.equal(appels(m, 'purger').length, 1);
  assert.deepEqual(appels(m, 'purger')[0][0], { garder: [lie.match_key], maintenant: iso(NUIT) });
  assert.equal(s.details.nuit.jour, '2026-12-22');
  await passer(m, { t: NUIT + 3 * H });
  assert.equal(appels(m, 'purger').length, 0, '2e passe de la nuit : pas d’appel');
  // Jumeau : liensDe lève.
  const j = monde({ vieux, liens: () => { throw new Error('liens illisibles (essai)'); } });
  j.details.joueurs365 = { nuit: { jour: '2026-12-21' } };
  const sj = await passer(j, { t: NUIT });
  assert.equal(appels(j, 'purger').length, 0);
  assert.equal(sj.details.nuit.enAttente, true);
  assert.equal(sj.details.nuit.jour, '2026-12-21', 'refaite à la passe suivante');
  // Jumeau : sans p.liens.
  const k = monde({ vieux });
  k.details.joueurs365 = { nuit: { jour: '2026-12-21' } };
  const sk = await passer(k, { t: NUIT, liens: false });
  assert.equal(appels(k, 'purger').length, 0);
  assert.equal(sk.details.nuit.enAttente, true);
  // Jumeau : débranchée.
  const d = monde({ vieux, enService: false });
  d.details.joueurs365 = { nuit: { jour: '2026-12-21' } };
  await passer(d, { t: NUIT });
  assert.deepEqual([appels(d, 'purger').length, appels(d, 'extraitsVieux').length], [0, 0]);
});

// ==================================================================================================== T84 (R86, R87)
test('T84. chrono injecté : une durée par phase ; feuille lève un TypeError : exceptions.courant, phase 7 faite, état recopié (jumeau : sans exception → pas de clé exceptions)', async () => {
  let n = 0;
  const avant = { parJour: { jour: '2026-12-22', requetes: 5, ecrits: 1 }, annuaire: { jour: '2026-12-22', demandeLe: iso(T0 - 5 * H), ecritsDepuis: 2 }, nuit: { jour: '2026-12-22', le: iso(T0 - 15 * H) }, passesArretees: 1, enPanne: ['365:4800001'] };
  // Lot E2b-3b (mineur 13, retouche permise) : la levée vient d'un accesseur `donnees` qui lève (FABRIQUÉ), lu en E:2955.
  const m = monde({ rangees: trois(), reponses: () => new DonneesQuiLevent(new TypeError('essai : bogue du client')), chrono: () => (n += 10) });
  m.details.joueurs365 = copie(avant);
  const s = await passer(m);
  assert.deepEqual(Object.keys(s.details.durees ?? {}).sort(), ['annuaire', 'courant', 'entrees', 'extraits', 'purge', 'rattrapage', 'relances', 'retrait']);
  for (const [k, v] of Object.entries(s.details.durees)) assert.equal(v, 10, k);
  assert.match(s.details.exceptions?.courant ?? '', /TypeError|bogue du client/);
  assert.ok(s.details.exceptions.courant.length <= 300);
  assert.equal(appels(m, 'aEcritDepuis').length, 0, '7a : 2e passe du jour, rien à demander');
  assert.deepEqual(s.details.annuaire, avant.annuaire);
  assert.deepEqual(s.details.nuit, avant.nuit);
  // La requête faite avant la levée compte (R73 : `requetes` de l'erreur) ; le reste de parJour est recopié.
  assert.deepEqual(s.details.parJour, { jour: '2026-12-22', requetes: 6, ecrits: 1 });
  assert.equal(m.feuilles.length, 1, 'la levée arrête la phase 5');
  assert.equal(s.details.passesArretees, 1);
  assert.deepEqual(s.details.enPanne, avant.enPanne);
  assert.equal(s.status, 'warn');
  // Jumeau : sans exception.
  const j = monde({ rangees: trois() });
  const sj = await passer(j);
  assert.equal(Object.hasOwn(sj.details, 'exceptions'), false);
});

// ==================================================================================================== T87 (§ 10.6)
test('T87. (§ 10.6) Le traitement d’une feuille, fonction nommée et exportée : appelée seule, la même issue que l’étape (écrit ; panne de traduction) et la même entrée de l’écrivain', async () => {
  assert.equal(typeof E.traiterFeuilleJoueurs365, 'function');
  for (const [nom, changer, issue] of [['réelle', null, 'ecrit'], ['poste 5', posteCinq, 'panne']]) {
    const r = rangee(1);
    const m = monde({ rangees: [r], reponses: (g) => reponse(g, changer) });
    const s = await passer(m);
    const deLEtape = (s.details.issues ?? []).find((x) => x.match_key === r.matchKey);
    assert.equal(deLEtape?.issue, issue, nom);
    // Seule : le même monde neuf, la même feuille, les mêmes outils.
    const w = monde({ rangees: [rangee(1)] });
    const seule = await E.traiterFeuilleJoueurs365(deLaListe(w.rangees[0]), { donnees: reponse(r.gameId, changer) }, {
      magasin: w.j, corrections: J.lireCorrections([], new Map()), fusions: new Map(), nomsFotmob: new Map(),
      effectifDe: async (teamId) => (String(teamId).endsWith('2') ? copie(EFFECTIF.away) : copie(EFFECTIF.home)),
      le: iso(T0), lueLe: iso(T0), relance: false, maintenant: () => iso(T0)
    });
    assert.equal(seule.issue, issue, nom);
    assert.equal(seule.motif ?? null, deLEtape.motif ?? null, nom);
    assert.deepEqual(appels(w, 'ranger'), appels(m, 'ranger'), `${nom} : le même extrait rangé`);
    assert.deepEqual(appels(w, 'ecrire'), appels(m, 'ecrire'), `${nom} : la même entrée de l’écrivain`);
  }
});

// ==================================================================================================== T88 (§ 17 n° 1)
test('T88. (§ 17 n° 1) plan-illisible borné : 1re passe demandée, 2e refaite depuis l’extrait sans feuille, puis arrêt durable et alerte mis-de-cote ; la 3e ne redemande pas (jumeaux : une écriture réussie entre deux remet le compte à zéro ; une borne d’une autre révision ne vaut plus, une rangée écrite depuis perd la sienne)', async () => {
  const r = rangee(1);
  const m = monde({ rangees: [r], refusEcrivain: () => ({ motif: 'plan-illisible', marque: false }) });
  const s1 = await passer(m);
  assert.deepEqual(m.feuilles, [r.gameId]);
  assert.ok(!raisons(s1).includes('mis-de-cote'));
  assert.equal(r.marque, null, 'un refus sans marque ne pose rien');
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 0, 'la 2e ne redemande pas la feuille');
  assert.equal(appels(m, 'lireExtrait').length, 1);
  assert.ok(raisons(s2).includes('mis-de-cote'), JSON.stringify(s2.alert));
  assert.deepEqual([s2.details.bornes[r.matchKey]?.motif, s2.details.bornes[r.matchKey]?.revision], ['plan-illisible', J.REVISION_JOUEURS_365], JSON.stringify(s2.details.bornes));
  assert.deepEqual(s2.alert.value.misDeCote.map((x) => x.match_key), [r.matchKey]);
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.deepEqual([m.feuilles.length, appels(m, 'lireExtrait').length, appels(m, 'ecrire').length], [0, 0, 0], 'la 3e non plus');
  assert.ok(raisons(s3).includes('mis-de-cote'), 'alerte durable');
  assert.equal(s3.alert.value.depuis, s2.alert.value.depuis, 'depuis gardé');
  // Jumeau : une écriture réussie entre deux plan-illisible.
  const r2 = rangee(2);
  let tour = 0;
  const j = monde({ rangees: [r2], refusEcrivain: () => (tour === 1 ? null : { motif: 'plan-illisible', marque: false }) });
  await passer(j);
  tour = 1;
  await passer(j, { t: T0 + 3 * H });
  assert.equal(lireMarque(r2.marque)?.etat, 'ecrit', 'écrite à la 2e passe');
  tour = 2;
  r2.marque = null; // FABRIQUÉ : la rangée revient sans marque (comme après un retrait niveau 2)
  const sj = await passer(j, { t: T0 + 6 * H });
  assert.equal(appels(j, 'ecrire').length, 1, 'refaite');
  assert.equal(Object.hasOwn(sj.details.bornes ?? {}, r2.matchKey), false);
  assert.ok(!raisons(sj).includes('mis-de-cote'));
  // Jumeaux : une borne d'une autre révision ne vaut plus (la feuille est demandée) ; une rangée écrite depuis perd la sienne.
  const r3 = rangee(3);
  const r4 = rangee(4);
  r4.marque = JSON.stringify(marqueDe(r4));
  const k = monde({ rangees: [r3, r4] });
  k.details.joueurs365 = { bornes: { [r3.matchKey]: { motif: 'plan-illisible', depuis: iso(T0 - 9 * H), source_ref: r3.source_ref, revision: 0 }, [r4.matchKey]: { motif: 'plan-illisible', depuis: iso(T0 - 9 * H), source_ref: r4.source_ref, revision: J.REVISION_JOUEURS_365 } } };
  const sk = await passer(k);
  assert.deepEqual(k.feuilles, [r3.gameId]);
  assert.deepEqual(sk.details.bornes, {});
  assert.ok(!raisons(sk).includes('mis-de-cote'));
  // Témoin de la borne lue : la même borne à la révision du jour, rangée sans marque → rien demandé, alerte posée.
  const r5 = rangee(5);
  const w = monde({ rangees: [r5] });
  w.details.joueurs365 = { bornes: { [r5.matchKey]: { motif: 'plan-illisible', depuis: iso(T0 - 9 * H), source_ref: r5.source_ref, revision: J.REVISION_JOUEURS_365 } } };
  const sw = await passer(w);
  assert.deepEqual([w.feuilles.length, appels(w, 'ecrire').length], [0, 0]);
  assert.ok(raisons(sw).includes('mis-de-cote'));
  assert.equal(sw.alert.value.depuis, iso(T0));
});

// ==================================================================================================== T89 (§ 17 n° 2)
test('T89. (§ 17 n° 2) Une rangée hors de la porte d’écriture (divergente, marque retire) : zéro feuille sur deux passes, comptée hors porte (jumeau : contrôlée espn → demandée)', async () => {
  const r = rangee(1, { controle: 'divergent' });
  r.marque = JSON.stringify(M.marqueRetireJoueurs365({ avant: marqueDe(r), motif: 'divergent', le: iso(T0 - 20 * H), rangee: complete(r) }));
  const m = monde({ rangees: [r] });
  const s1 = await passer(m);
  assert.deepEqual([m.feuilles.length, appels(m, 'lireExtrait').length, appels(m, 'ecrire').length], [0, 0, 0], '1re passe : rien demandé');
  assert.equal(s1.details.courant?.horsPorte, 1);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.deepEqual([m.feuilles.length, appels(m, 'lireExtrait').length, appels(m, 'ecrire').length], [0, 0, 0], '2e passe : rien demandé');
  assert.equal(s2.details.courant?.horsPorte, 1);
  const j = monde({ rangees: [{ ...r, controle: 'espn' }] });
  await passer(j);
  assert.deepEqual(j.feuilles, [r.gameId]);
});

// ==================================================================================================== T90 (§ 15 n° 1, § 17 n° 4)
test('T90. (§ 17 n° 4) L’écrivain lève au 2e match sur 3 : le 1er et le 3e écrits, une panne comptée, l’extrait du 2e rangé, une écriture par appel (jumeau : sans levée → trois écrits, aucune panne)', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, ecrireLeve: (e) => e.source_ref === rs[1].source_ref });
  const s = await passer(m);
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => es.length), [1, 1, 1], 'une entrée par appel');
  assert.equal(s.details.courant.ecrits, 2);
  assert.equal(s.details.courant.pannesEcrivain, 1);
  assert.equal(rs[1].marque, null);
  assert.ok(m.extraits[rs[1].matchKey], 'l’extrait reste');
  assert.ok(s.details.enPanne.includes(rs[1].source_ref));
  assert.equal(s.status, 'warn');
  const j = monde({ rangees: trois() });
  const sj = await passer(j);
  assert.deepEqual([sj.details.courant.ecrits, sj.details.courant.pannesEcrivain], [3, 0]);
});

// ==================================================================================================== T91 (§ 15 n° 2, § 16 n° 5, § 17 n° 3)
test('T91. Refus sans marque (deja-a-jour) comptés à part, pas de relance dans la passe ; joueurs-deja-la compté à part ; chaque gardees > 0 au journal durable avec son match_key (jumeau : sans ligne gardée → journal vide)', async () => {
  const rs = trois();
  const m = monde({
    rangees: rs,
    refusEcrivain: (e) => (e.source_ref === rs[0].source_ref ? { motif: 'deja-a-jour', marque: false } : e.source_ref === rs[1].source_ref ? { motif: 'joueurs-deja-la', marque: true, gardees: 2 } : null)
  });
  const s = await passer(m);
  assert.equal(m.feuilles.length, 3);
  assert.equal(appels(m, 'ecrire').length, 3, 'aucune relance dans la même passe');
  assert.equal(s.details.sansMarque, 1);
  assert.equal(s.details.dejaLa, 1);
  assert.deepEqual(s.details.gardees.map((x) => [x.match_key, x.n]), [[rs[1].matchKey, 2]]);
  // Lot E2b-3b (R3b-10 e, texte figé retouché) : l'ancien texte ou le neuf ; le neuf seul est tenu par `T76. témoin (3b)`.
  assert.match(s.summary, /1 (refus sans marque|match laissé tel quel par l’écrivain)/);
  // Le journal est durable : recopié à la passe suivante.
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.deepEqual(s2.details.gardees.map((x) => x.match_key), [rs[1].matchKey]);
  const j = monde({ rangees: trois() });
  const sj = await passer(j);
  assert.deepEqual(sj.details.gardees, []);
});

// ==================================================================================================== T92 (§ 11, § 12, § 14, § 15 n° 3)
test('T92. Le fichier lu AVEC les fusions (la même Map pour lireCorrections, l’empreinte et le contexte) : écrit malgré des fusions non vides ; une entrée refusée → alerte durable corrections-refusees, avec la liste (entrée, motif) (jumeau : fichier sans refus → pas de cette raison)', async () => {
  const fusions = new Map([['fotmob-9453730', 'fotmob-1453730']]);
  const fichier = [{ athleteId: 'pas-un-nombre', playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }];
  const m = monde({ rangees: [rangee(1)], fusions, corrections: fichier });
  const s = await passer(m);
  assert.equal(appels(m, 'fusions').length, 1);
  assert.ok(m.journal.indexOf('fusions') < m.journal.indexOf('ecrire'));
  assert.equal(s.details.courant.ecrits, 1, 'fusions non vides : pas de panne fusions-differentes');
  assert.equal(s.details.corrections.refusees, 1);
  assert.equal(s.details.corrections.empreinte, J.empreinteDesCorrections(fichier, fusions));
  assert.ok(raisons(s).includes('corrections-refusees'), JSON.stringify(s.alert));
  assert.deepEqual(s.alert.value.refusees, [{ entree: fichier[0], motif: 'forme-inconnue' }]);
  const j = monde({ rangees: [rangee(1)], fusions, corrections: [{ athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }] });
  const sj = await passer(j);
  assert.ok(!raisons(sj).includes('corrections-refusees'));
  assert.equal(sj.details.courant.ecrits, 1);
});

// ==================================================================================================== T93 (§ 15 n° 5)
test('T93. (§ 15 n° 5) Un extrait plus vieux que la marque n’est pas relu comme neuf : la feuille est redemandée (jumeau : extrait du même instant → relu, sans requête)', async () => {
  const r = rangee(1, { aExtrait: true });
  const ancienne = marqueDe(r, { etat: 'ecrit', heures: 40 });
  r.marque = JSON.stringify(M.marqueRetireJoueurs365({ avant: ancienne, motif: 'fin-changee', le: iso(T0 - 20 * H), rangee: complete(r) }));
  const m = monde({ rangees: [r], extraits: { [r.matchKey]: extraitDe(reponse(r.gameId), r.matchKey, iso(Date.parse(ancienne.lue_le) - H)) } });
  const texteRetire = r.marque; // le faux magasin réécrit la marque de `r` en écrivant : le jumeau part de la marque « retire »
  const s = await passer(m);
  assert.deepEqual(m.feuilles, [r.gameId], 'redemandée');
  assert.equal(s.details.extraits.anciens, 1);
  const r2 = rangee(1, { aExtrait: true });
  r2.marque = texteRetire;
  const j = monde({ rangees: [r2], extraits: { [r2.matchKey]: extraitDe(reponse(r2.gameId), r2.matchKey, ancienne.lue_le) } });
  const sj = await passer(j);
  assert.equal(j.feuilles.length, 0);
  assert.equal(sj.details.extraits.relus, 1);
});

// ==================================================================================================== T94 (§ 12, § 13)
/** FABRIQUÉ (modèle joueurs365.test.mjs:53-61, :1410-1414) : un carton rouge du camp `side` dans la forme de la feuille. */
function rouge(rep, side, { order, gameTime, playerId, subTypeId = -1, subTypeName = null }) {
  const stageId = gameTime <= 45 ? 7 : 9;
  rep.game.events.push({
    competitorId: camp(rep, side).id, statusId: { 7: 6, 9: 8 }[stageId], stageId, order, num: order, gameTime, addedTime: 0, gameTimeDisplay: `${gameTime}'`, gameTimeAndStatusDisplayType: 2,
    playerId, isMajor: false, eventType: { id: 3, name: 'Red Card', subTypeId, ...(subTypeName ? { subTypeName } : {}) }
  });
}
test('T94. Pour information, sans alerte : les écrits sans passe décisive (« Assists » du membre 66424678 FABRIQUÉ à 1 de plus) et les retenus « controle-du-matin » (yellowred puis red FABRIQUÉS au titulaire 51148547, joueurs365.test.mjs T75) comptés à part (jumeau : la feuille réelle → 0 et 0)', async () => {
  // FABRIQUÉ : la statistique « Assists » (type 26) du membre 66424678 augmentée de 1 (ou posée à 1) → passes-discordantes.
  const discordante = (rep) => {
    const lm = compo(rep, 66424678);
    const s = (lm.stats ?? []).find((x) => x.type === 26 && x.name === 'Assists');
    if (s) s.value = String(Number(s.value) + 1);
    else (lm.stats ??= []).push({ type: 26, name: 'Assists', value: '1' });
  };
  const m = monde({ rangees: [rangee(1)], reponses: (g) => reponse(g, discordante) });
  const s = await passer(m);
  assert.equal(appels(m, 'ecrire')[0]?.[0]?.[0]?.etat, 'ecrit', 'écrit sans passe décisive');
  assert.equal(s.details.courant.ecrits, 1);
  assert.equal(s.details.sansPasses, 1);
  assert.equal(s.details.controleDuMatin, 0);
  assert.deepEqual(raisons(s), [], 'aucune alerte');
  // FABRIQUÉ : deux rouges au titulaire reconnu 51148547 (70e, 75e) → retenu controle-du-matin.
  const deuxRouges = (rep) => {
    rouge(rep, 'home', { order: 17, gameTime: 70, playerId: 51148547, subTypeId: 21, subTypeName: 'Second Yellow' });
    rouge(rep, 'home', { order: 18, gameTime: 75, playerId: 51148547 });
  };
  const c = monde({ rangees: [rangee(2)], reponses: (g) => reponse(g, deuxRouges) });
  const sc = await passer(c);
  assert.equal(appels(c, 'ecrire')[0]?.[0]?.[0]?.etat, 'retenu');
  assert.equal(sc.details.courant.retenus, 1);
  assert.equal(sc.details.controleDuMatin, 1);
  assert.equal(sc.details.sansPasses, 0);
  assert.deepEqual(raisons(sc), [], 'aucune alerte');
  const j = monde({ rangees: [rangee(1)] });
  const sj = await passer(j);
  assert.deepEqual([sj.details.sansPasses, sj.details.controleDuMatin, sj.details.courant.ecrits], [0, 0, 1]);
});

// ==================================================================================================== Lot E2b-3b
// Lot E2b-3b (23/12/2026 ; consigne e2b/consignes/C-3-amendement-A.md, § 1 à § 3) : les témoins, rouges au départ par une
// assertion, et les jumeaux des règles R3b-2 à R3b-6, R3b-9, R3b-10 a, c, d et e (le résumé) ; puis les essais sans code,
// verts au départ (R3b-7 : T99 ; R3b-8 : `T1. témoin (3b)` ; mineur 12 : T103 ; mineur 13 : T104). Le faux du monde prend
// en plus (l'ancien sens gardé) : `retirerLeve` et `gardeesRetrait` par rangée (fonctions), `ecrireLeve` qui rend l'erreur
// à lever, `vueLeve`, `fusionsLeve`, `lireExtraitLeve`, `santeLeve`, `aEcritDepuisLeve`, une réponse `DonneesQuiLevent`,
// et `passer(…, { feuillesLues })`. Mutants : essais-tmp/e2b3b/mutants-e2b3b-etape.json.

/** FABRIQUÉ : une réponse du faux client dont `donnees` lève à la lecture (E:2955) ; une fonction, donc hissée. */
function DonneesQuiLevent(erreur) {
  this.erreur = erreur;
}
function reponseQuiLeve(gameId, erreur) {
  const rendu = { gameId, url: `essai/${gameId}`, requetes: 1 };
  Object.defineProperty(rendu, 'donnees', { enumerable: true, get() { throw erreur; } });
  return rendu;
}
/** FABRIQUÉ (R3b-4 b) : la vue du faux magasin dont `date` lève à la lecture (traduireFeuille365 la lit d'abord, J:1096). */
function vueQuiLeve(vue) {
  const v = { ...vue };
  Object.defineProperty(v, 'date', { enumerable: true, get() { throw new TypeError('essai : la vue lève à la lecture de date'); } });
  return v;
}
function santeQuiLeve() {
  throw new Error('essai : la santé du client lève');
}
/** Les souffles de l'étape (setImmediate appelé depuis etapes365.js) pendant `f` ; setImmediate rendu en finally. */
async function enComptantLesSouffles(f) {
  const vrai = globalThis.setImmediate;
  let n = 0;
  globalThis.setImmediate = (...args) => {
    if (String(new Error('souffle').stack).includes('etapes365.js')) n += 1;
    return vrai(...args);
  };
  try {
    await f();
  } finally {
    globalThis.setImmediate = vrai;
  }
  return n;
}
/** Le fichier des corrections changé depuis la passe d'avant (l'empreinte d'avant : « autre »). */
const CHANGE = () => ({ corrections: { sha1: 'autre', empreinte: 'autre', entrees: 0, refusees: 0, indisponible: false } });
const RELIE = [{ athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }];
/** `n` passes, à t0 puis de 3 h en 3 h : les feuilles de chacune (nombre, identifiants) et la dernière sortie. */
async function passes(m, n, t0 = T0) {
  const feuilles = [];
  const ids = [];
  let s = null;
  for (let i = 0; i < n; i += 1) {
    s = await passer(m, { t: t0 + 3 * i * H });
    feuilles.push(m.feuilles.length);
    ids.push([...m.feuilles]);
  }
  return { feuilles, ids, s };
}
/** Des rangées à retirer (fin passée à afterextra), marquées `ecrit` d'avant, et leur liste. */
function aRetirerDe(nombres) {
  const rs = nombres.map((n) => rangee(n, { reason: 'afterextra' }));
  for (const r of rs) r.marque = JSON.stringify(marqueDe({ ...r, reason: null }));
  return { rs, liste: rs.map((r) => ({ source_ref: r.source_ref, match_key: r.matchKey, motif: 'fin-changee' })) };
}

// ==================================================================================================== T8 (3b) : R3b-9
test('T8. témoin (3b) (R3b-9) trois rangées à retirer, la 2e lève : un retirer([x]) par rangée aux mêmes options, la 3e faite après la levée, retires 2, raison retrait, l’erreur de la 2e, passesEnPanne 1', async () => {
  const { rs, liste } = aRetirerDe([1, 2, 3]);
  // Lot E2b-3c (R3c-3, retouche permise, P:1082-1092) : la levée de la 2e SANS verrou (le faux rend l'erreur à lever) ; un
  // verrou arrête le retrait, tenu par `T8. témoin (3c)`. Jumeau de R3c-3 : la 3e faite après une levée sans verrou.
  const m = monde({ rangees: rs, aRetirer: liste, enService: false, retirerLeve: (x) => (x.match_key === rs[1].matchKey ? new Error(`essai : retirer lève (${x.match_key})`) : false) });
  const s = await passer(m);
  assert.deepEqual(appels(m, 'retirer'), liste.map((x) => [[x], { maintenant: iso(T0), mode: 'passe' }]), 'un appel par rangée, une rangée par appel, les mêmes options');
  assert.equal(s.details.retrait.retires, 2, 'la 1re et la 3e retirées');
  assert.equal(lireMarque(rs[2].marque).etat, 'retire', 'la 3e faite après la levée de la 2e');
  assert.deepEqual(raisons(s), ['retrait']);
  assert.equal(s.status, 'warn');
  assert.equal(s.details.retrait.passesEnPanne, 1);
  assert.match(s.details.retrait.erreur ?? '', new RegExp(`retirer lève.*${rs[1].matchKey}`), 'l’erreur de la 2e');
});

test('T8. témoin (3b) (R3b-9) deux rangées à retirer, la 1re seule à lignes gardées (2) : son match_key au journal, gardees 2', async () => {
  const { rs, liste } = aRetirerDe([1, 2]);
  const m = monde({ rangees: rs, aRetirer: liste, enService: false, gardeesRetrait: (x) => (x.match_key === rs[0].matchKey ? 2 : 0) });
  const s = await passer(m);
  assert.deepEqual(s.details.gardees.map((x) => [x.match_key, x.n, x.phase]), [[rs[0].matchKey, 2, 'retrait']]);
  assert.equal(s.details.retrait.gardees, 2, 'la somme des bilans');
});

test('T8. témoin (3b) (R3b-9) liste à retirer vide : aucun appel de retirer', async () => {
  const m = monde({ enService: false });
  const s = await passer(m);
  assert.equal(appels(m, 'aRetirer').length, 1);
  assert.equal(appels(m, 'retirer').length, 0);
  assert.deepEqual([s.details.retrait.retires, s.details.retrait.passesEnPanne], [0, 0]);
});

test('T8. jumeau (3b) (R3b-9) trois rangées sans levée : les totaux d’aujourd’hui (retires 3, retirees 9, gardees 0), le résumé de R68, aucune alerte', async () => {
  const { rs, liste } = aRetirerDe([1, 2, 3]);
  const m = monde({ rangees: rs, aRetirer: liste, enService: false });
  const s = await passer(m);
  assert.deepEqual([s.details.retrait.retires, s.details.retrait.retirees, s.details.retrait.gardees, s.details.retrait.passesEnPanne], [3, 9, 0, 0]);
  assert.equal(s.summary, 'Débranchée : retrait seul (3 matchs retirés).');
  assert.equal(s.alert.value, null);
  assert.equal(s.status, 'ok');
  assert.deepEqual(s.details.gardees, []);
  assert.ok(rs.every((r) => lireMarque(r.marque).etat === 'retire'));
});

// ==================================================================================================== T90 (3b) : R3b-2
test('T90. témoin (3b) (R3b-2) FABRIQUÉ (marque vide reprenable : fin-non-sure, essais 1, posée il y a 30 h ; l’écrivain lève à chaque passe) : une feuille, une, puis 0 ; misDeCote la nomme, raison mis-de-cote', async () => {
  const r = rangee(1);
  r.marque = JSON.stringify(marqueDe(r, { etat: 'vide', motif: 'fin-non-sure', heures: 30 }));
  assert.equal(J.aReprendreJoueurs365(lireMarque(r.marque), complete(r), { maintenantMs: T0 + 6 * H }), true, 'TÉMOIN : la marque est reprenable aux trois passes');
  const m = monde({ rangees: [r], ecrireLeve: () => true });
  const { feuilles, s } = await passes(m, 3);
  assert.deepEqual(feuilles, [1, 1, 0]);
  assert.ok(raisons(s).includes('mis-de-cote'), JSON.stringify(s.alert));
  assert.deepEqual(s.alert.value.misDeCote.map((x) => x.match_key), [r.matchKey]);
  assert.equal(s.details.bornes[r.matchKey]?.sorte, 'ecrivain');
  assert.equal(lireMarque(r.marque).etat, 'vide', 'la levée ne marque rien');
});

test('T90. témoin (3b) (R3b-2) « database is locked » à l’écrivain : arrêt magasin de la phase (5, puis 3 depuis l’extrait), jamais borné', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, ecrireLeve: (e) => (e.source_ref === rs[0].source_ref ? new Error('SQLITE_BUSY: database is locked (essai)') : false) });
  const s1 = await passer(m);
  assert.deepEqual(m.feuilles, [rs[0].gameId], 'la phase 5 s’arrête à la levée');
  assert.equal(s1.details.courant.arret?.raison, 'magasin');
  assert.equal(appels(m, 'ecrire').length, 1);
  for (const t of [T0 + 3 * H, T0 + 6 * H]) {
    const s = await passer(m, { t });
    assert.deepEqual(appels(m, 'lireExtrait').map(([k]) => k), [rs[0].matchKey], 'refait depuis son extrait (phase 3), qui s’arrête');
    assert.equal(m.feuilles.length, 0, 'phase 5 : arrêt magasin');
    assert.equal(s.details.courant.arret?.raison, 'magasin');
    assert.equal(Object.hasOwn(s.details.bornes, rs[0].matchKey), false, 'un verrou n’est jamais borné');
  }
});

test('T90. jumeau (3b) (R3b-2) l’écrivain lève à la 1re passe seule : écrite à la 2e, hors de suivis et de bornes', async () => {
  const r = rangee(1);
  r.marque = JSON.stringify(marqueDe(r, { etat: 'vide', motif: 'fin-non-sure', heures: 30 }));
  const m = monde({ rangees: [r], ecrireLeve: (e, w) => w.t === T0 });
  await passer(m);
  assert.equal(lireMarque(r.marque).etat, 'vide');
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 1);
  assert.equal(lireMarque(r.marque).etat, 'ecrit', 'écrite à la 2e');
  assert.equal(Object.hasOwn(s2.details.suivis, r.matchKey), false);
  assert.equal(Object.hasOwn(s2.details.bornes, r.matchKey), false);
});

// ==================================================================================================== T88 (3b) : R3b-3
test('T88. témoin (3b) (R3b-3) a. FABRIQUÉ (la feuille sans members, à chaque passe) : 1, 1, puis 0 feuille ; nommée, motif sans-members', async () => {
  const r = rangee(1);
  const m = monde({ rangees: [r], reponses: (g) => reponse(g, sansMembres) });
  const { feuilles, s } = await passes(m, 3);
  assert.deepEqual(feuilles, [1, 1, 0]);
  assert.ok(raisons(s).includes('mis-de-cote'), JSON.stringify(s.alert));
  assert.deepEqual(s.alert.value.misDeCote.map((x) => [x.match_key, x.motif]), [[r.matchKey, 'sans-members']]);
  assert.equal(s.details.bornes[r.matchKey]?.sorte, 'sans-marque');
});

test('T88. témoin (3b) (R3b-3) b. une Erreur365 introuvable (404), vide ou forme, à chaque passe : 1, 1, puis 0 feuille ; nommée, motif = la nature', async () => {
  for (const [nature, statut] of [['introuvable', 404], ['vide', null], ['forme', null]]) {
    const r = rangee(1);
    const m = monde({ rangees: [r], reponses: () => erreur(nature, statut) });
    const { feuilles, s } = await passes(m, 3);
    assert.deepEqual(feuilles, [1, 1, 0], nature);
    assert.deepEqual(s.alert?.value?.misDeCote?.map((x) => [x.match_key, x.motif]), [[r.matchKey, nature]], nature);
  }
});

test('T88. témoin (3b) (R3b-3) c. FABRIQUÉ (quatre rangées sans members ; une 5e de 36 h) : à la 5e passe, 0 feuille pour les quatre, la 5e écrite, pas de raison arret, les quatre nommées ; au plus 2 feuilles chacune en cinq passes', async () => {
  const quatre = [1, 2, 3, 4].map((n) => rangee(n));
  const cinquieme = rangee(5, { date: '2026-12-21', kickoff: iso(T0 - 36 * H) });
  const m = monde({ rangees: [...quatre, cinquieme], reponses: (g) => (g === cinquieme.gameId ? undefined : reponse(g, sansMembres)) });
  const { ids, s } = await passes(m, 5);
  assert.deepEqual(ids[4], [cinquieme.gameId], '5e passe : la 5e seule');
  assert.equal(lireMarque(cinquieme.marque)?.etat, 'ecrit', 'la 5e écrite');
  assert.ok(!raisons(s).includes('arret'), JSON.stringify(s.alert));
  assert.deepEqual(s.alert.value.misDeCote.map((x) => x.match_key).sort(), quatre.map((r) => r.matchKey).sort());
  for (const r of quatre) {
    const n = ids.flat().filter((g) => g === r.gameId).length;
    assert.ok(n <= 2, `${r.matchKey} : ${n} feuilles en cinq passes`);
  }
});

test('T88. jumeau (3b) (R3b-3) sans members une fois, puis la feuille réelle : écrite, hors de suivis ; une panne serveur (503) n’est jamais bornée', async () => {
  const r = rangee(1);
  const m = monde({ rangees: [r], reponses: (g, w) => (w.t === T0 ? reponse(g, sansMembres) : undefined) });
  await passer(m);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 1);
  assert.equal(lireMarque(r.marque)?.etat, 'ecrit');
  assert.equal(Object.hasOwn(s2.details.suivis, r.matchKey), false);
  const q = monde({ rangees: [rangee(2)], reponses: () => erreur('serveur', 503) });
  const { feuilles, s } = await passes(q, 3);
  assert.deepEqual(feuilles, [1, 1, 1], 'serveur : redemandée à chaque passe');
  assert.deepEqual(s.details.bornes, {});
});

// ==================================================================================================== T84 (3b) : R3b-4
test('T84. témoin (3b) (R3b-4 b) FABRIQUÉ (la vue du 2e lève à la lecture de date : sa traduction lève) : 1er et 3e écrits ; passe 2 : le 2e refait depuis son extrait, levée ; passe 3 : 0 lireExtrait, 0 feuille', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, vueLeve: (r) => r.matchKey === rs[1].matchKey });
  const s1 = await passer(m);
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => es[0].source_ref), [rs[0].source_ref, rs[2].source_ref], '1er et 3e écrits');
  assert.deepEqual(s1.details.issues.filter((x) => x.match_key === rs[1].matchKey).map((x) => [x.issue, x.motif]), [['panne', 'levee']]);
  assert.ok(m.extraits[rs[1].matchKey], 'l’extrait du 2e, rangé avant la traduction');
  assert.equal(rs[1].marque, null, 'une panne n’est jamais marquée');
  await passer(m, { t: T0 + 3 * H });
  assert.deepEqual(appels(m, 'lireExtrait').map(([k]) => k), [rs[1].matchKey], 'passe 2 : refait depuis son extrait');
  assert.equal(m.feuilles.length, 0);
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.deepEqual([appels(m, 'lireExtrait').length, m.feuilles.length], [0, 0], 'passe 3 : rien');
  assert.ok(raisons(s3).includes('mis-de-cote'));
});

test('T84. témoin (3b) (R3b-4 a) FABRIQUÉ (la réponse du 2e : toute lecture lève) : issue forme, motif levee, rien de rangé ; le 3e écrit ; puis plus de feuille pour le 2e', async () => {
  const rs = trois();
  const toutLeve = () => new Proxy({}, { get() { throw new TypeError('essai : toute lecture de la réponse lève'); } });
  const m = monde({ rangees: rs, reponses: (g) => (g === rs[1].gameId ? toutLeve() : undefined) });
  const s1 = await passer(m);
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => es[0].source_ref), [rs[0].source_ref, rs[2].source_ref], 'le 3e écrit');
  assert.deepEqual(appels(m, 'ranger').map(([e]) => e.source_ref), [rs[0].source_ref, rs[2].source_ref], 'rien de rangé pour le 2e');
  assert.deepEqual(s1.details.issues.filter((x) => x.match_key === rs[1].matchKey).map((x) => [x.issue, x.motif]), [['forme', 'levee']]);
  const { ids } = await passes(m, 2, T0 + 3 * H);
  assert.deepEqual(ids, [[rs[1].gameId], []], 'redemandée une fois, puis plus');
});

test('T84. témoin (3b) (R3b-4 c) le client lève un TypeError au 2e : panne du client de nature levee, au journal issues avec l’erreur, COUT_MAX_365.feuille requêtes comptées ; le 3e écrit ; puis plus de feuille pour le 2e', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, reponses: (g) => (g === rs[1].gameId ? new TypeError('essai : bogue du client') : undefined) });
  const s1 = await passer(m);
  assert.deepEqual(m.feuilles, rs.map((r) => r.gameId));
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => es[0].source_ref), [rs[0].source_ref, rs[2].source_ref], 'le 3e écrit');
  const x = s1.details.issues.find((i) => i.match_key === rs[1].matchKey);
  assert.deepEqual([x?.issue, x?.motif], ['client', 'levee']);
  assert.match(x?.erreur ?? '', /TypeError: essai : bogue du client/);
  assert.equal(s1.details.parJour.requetes, 1 + E.COUT_MAX_365.feuille + 1, 'sans requetes sur l’erreur : son pire coût');
  // Lot E2b-3c (R3c-10 f, retouche permise ; § 7 q.5 : E:263, hors bloc, non corrigé) : au budget de la passe, la levée
  // hors Erreur365 compte 0 (budget.noter de ses requetes absentes) ; seules les deux feuilles lues y comptent.
  assert.equal(m.budget.depense.total, 2, 'E:263 : la levée compte 0 au budget de la passe');
  assert.equal(s1.details.courant.pannes, 1);
  assert.equal(Object.hasOwn(s1.details, 'exceptions'), false, 'hors du filet de la phase');
  const { ids } = await passes(m, 2, T0 + 3 * H);
  assert.deepEqual(ids, [[rs[1].gameId], []], 'redemandée une fois, puis plus');
});

test('T84. témoin (3b) (R3b-4 d) fusions qui lève deux passes de suite : exceptionsParPhase { entrees: 2 } et raison exception à la 2e ; de même l’annuaire, débranchée', async () => {
  const m = monde({ rangees: trois(), fusionsLeve: true });
  const s1 = await passer(m);
  assert.deepEqual(s1.details.exceptionsParPhase, { entrees: 1 });
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.deepEqual(s2.details.exceptionsParPhase, { entrees: 2 });
  assert.ok(raisons(s2).includes('exception'), JSON.stringify(s2.alert));
  assert.equal(s2.status, 'warn');
  const d = monde({ enService: false, aEcritDepuisLeve: true });
  await passer(d);
  const sd = await passer(d, { t: T0 + 3 * H });
  assert.deepEqual(sd.details.exceptionsParPhase, { annuaire: 2 });
  assert.ok(raisons(sd).includes('exception'), 'tout mode');
});

test('T84. jumeau (3b) (R3b-4 d) une passe qui lève : pas de raison exception ; puis une passe sans levée : la phase ôtée d’exceptionsParPhase ; sans levée : pas de clé exceptions', async () => {
  const m = monde({ rangees: trois(), fusionsLeve: true });
  const s1 = await passer(m);
  assert.ok(!raisons(s1).includes('exception'));
  m.fusionsLeve = false;
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.ok(!raisons(s2).includes('exception'));
  assert.equal(Object.hasOwn(s2.details.exceptionsParPhase ?? {}, 'entrees'), false);
  assert.equal(Object.hasOwn(s2.details, 'exceptions'), false);
  assert.equal(s2.details.courant.ecrits, 3);
});

// ==================================================================================================== T20 (3b) : R3b-5
/** Trois rangées écrites, à extrait ; le fichier change ; nonRelies les rend toutes. */
function relances365(o = {}) {
  const rs = [1, 2, 3].map((n) => {
    const r = rangee(n, { aExtrait: true });
    r.marque = JSON.stringify(marqueDe(r));
    return r;
  });
  const extraits = Object.fromEntries(rs.map((r) => [r.matchKey, extraitDe(reponse(r.gameId), r.matchKey, lireMarque(r.marque).lue_le)]));
  const m = monde({ rangees: rs, extraits, corrections: RELIE, nonRelies: rs.map(deLaListe), ...o });
  m.details.joueurs365 = CHANGE();
  return { rs, m };
}

test('T20. témoin (3b) (R3b-5) nonRelies rend trois rangées, l’écrivain lève au 2e à chaque relance : passe 2 : nonRelies rappelé, le 2e relancé, raison relances le nommant ; passe 3 : non appelé, raison gardée ; fichier changé : rappelé, raison ôtée', async () => {
  const { rs, m } = relances365({ ecrireLeve: (e, w) => e.source_ref === w.rangees[1].source_ref });
  const s1 = await passer(m);
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => [es[0].source_ref, es[0].relance]), rs.map((r) => [r.source_ref, true]), 'les trois relancées');
  assert.ok(!raisons(s1).includes('relances'), 'une passe ratée : pas encore');
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(appels(m, 'nonRelies').length, 1, 'passe 2 : rappelé');
  assert.ok(appels(m, 'ecrire').some(([es]) => es[0].source_ref === rs[1].source_ref && es[0].relance === true), 'le 2e relancé');
  assert.ok(raisons(s2).includes('relances'), JSON.stringify(s2.alert));
  assert.deepEqual(s2.alert.value.relancesRatees, [rs[1].matchKey]);
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.equal(appels(m, 'nonRelies').length, 0, 'passe 3 : non appelé');
  assert.ok(raisons(s3).includes('relances'), 'raison gardée');
  m.corrections = [...RELIE, { athleteId: 69602, playerId: 'fotmob-99002', raison: 'essai', le: '2026-12-22T10:00:00.000Z' }];
  const s4 = await passer(m, { t: T0 + 9 * H });
  assert.equal(appels(m, 'nonRelies').length, 1, 'fichier changé : rappelé');
  assert.ok(!raisons(s4).includes('relances'), 'raison ôtée');
});

test('T20. jumeau (3b) (R3b-5) toutes les relances réussies, ou le 2e refusé deja-a-jour : nonRelies non rappelé à la passe suivante, pas de raison relances', async () => {
  for (const nom of ['réussies', 'deja-a-jour']) {
    const { m } = relances365(nom === 'deja-a-jour' ? { refusEcrivain: (e, w) => (e.source_ref === w.rangees[1].source_ref ? { motif: 'deja-a-jour', marque: false } : null) } : {});
    await passer(m);
    assert.equal(appels(m, 'nonRelies').length, 1, nom);
    const s2 = await passer(m, { t: T0 + 3 * H });
    assert.equal(appels(m, 'nonRelies').length, 0, nom);
    assert.ok(!raisons(s2).includes('relances'), nom);
  }
});

// ==================================================================================================== T25 (3b) : R3b-6
test('T25. témoin (3b) (R3b-6) 429, 401 ou 403 à la 1re feuille, des matchs de 48 h et plus à lire : warn, raison refus, value.refus { nature, statut, jusqua = finArretDuJour365(le) } ; passe suivante sous l’arrêt : 0 feuille, raison gardée', async () => {
  for (const [nature, statut] of [['limite', 429], ['acces-refuse', 401], ['acces-refuse', 403]]) {
    const m = monde({ rangees: trois(), reponses: () => erreur(nature, statut) });
    const s1 = await passer(m);
    assert.equal(m.feuilles.length, 1, String(statut));
    assert.equal(s1.status, 'warn', String(statut));
    assert.ok(raisons(s1).includes('refus'), `${statut} : ${JSON.stringify(s1.alert)}`);
    assert.deepEqual(s1.alert.value.refus, { nature, statut, jusqua: finArretDuJour365(iso(T0)) }, String(statut));
    const s2 = await passer(m, { t: T0 + 3 * H });
    assert.equal(m.feuilles.length, 0, `${statut} : sous l’arrêt`);
    assert.equal(s2.details.courant.arret?.raison, 'arret-du-jour');
    assert.ok(raisons(s2).includes('refus'), `${statut} : raison gardée`);
    assert.deepEqual(s2.alert.value.refus, { nature, statut, jusqua: finArretDuJour365(iso(T0)) });
  }
});

test('T25. jumeau (3b) (R3b-6) arrêt budget (depense de passer), arrêt du jour sans match de 48 h à lire, arrêt fini : pas de raison refus', async () => {
  const b = monde({ rangees: trois() });
  const sb = await passer(b, { depense: 169 });
  assert.equal(sb.details.courant.arret?.raison, 'budget');
  assert.ok(!raisons(sb).includes('refus'));
  const j = monde({ rangees: [rangee(1, { kickoff: iso(T0 - 47 * H) })] });
  j.details.joueurs365 = { arretDuJour: { jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - 2 * H), jusqua: iso(T0 + 6 * H) } };
  const sj = await passer(j);
  assert.equal(sj.details.courant.arret?.raison, 'arret-du-jour');
  assert.ok(!raisons(sj).includes('refus'));
  const f = monde({ rangees: trois() });
  f.details.joueurs365 = { arretDuJour: { jour: '2026-12-21', nature: 'limite', statut: 429, le: iso(T0 - 30 * H), jusqua: iso(T0 - H) } };
  const sf = await passer(f);
  assert.equal(f.feuilles.length, 3);
  assert.ok(!raisons(sf).includes('refus'));
});

// ==================================================================================================== T100 (3b) : R3b-10 a
test('T100. témoin (3b) (R3b-10 a) setImmediate compté pendant la passe : 60 rangées `ecrit` (aucune reprise), au moins 2 souffles de plus qu’à 0 rangée', async () => {
  const souffles = async (n) => {
    const rs = Array.from({ length: n }, (_, i) => {
      const r = rangee(i + 1);
      r.marque = JSON.stringify(marqueDe(r));
      return r;
    });
    const m = monde({ rangees: rs });
    return enComptantLesSouffles(() => passer(m));
  };
  const zero = await souffles(0);
  const soixante = await souffles(60);
  assert.ok(soixante >= zero + 2, `${soixante} souffles à 60 rangées, ${zero} à 0`);
});

test('T100. jumeau (3b) (R3b-10 a) 10 rangées `ecrit` : autant de souffles qu’à 0 rangée', async () => {
  const souffles = async (n) => {
    const rs = Array.from({ length: n }, (_, i) => {
      const r = rangee(i + 1);
      r.marque = JSON.stringify(marqueDe(r));
      return r;
    });
    const m = monde({ rangees: rs });
    return enComptantLesSouffles(() => passer(m));
  };
  assert.equal(await souffles(10), await souffles(0));
});

// ==================================================================================================== T101 (3b) : R3b-10 c
test('T101. témoin (3b) (R3b-10 c) FABRIQUÉ (la santé du client lève) : arrêt sante, 0 feuille ; deux passes : raison arret', async () => {
  const m = monde({ rangees: trois(), santeLeve: true });
  const s1 = await passer(m);
  assert.equal(m.feuilles.length, 0);
  assert.equal(s1.details.courant.arret?.raison, 'sante');
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 0);
  assert.ok(raisons(s2).includes('arret'), JSON.stringify(s2.alert));
});

test('T101. jumeau (3b) (R3b-10 c) la santé lisible : les feuilles sont lues', async () => {
  const m = monde({ rangees: trois() });
  const s = await passer(m);
  assert.equal(m.feuilles.length, 3);
  assert.equal(s.details.courant.arret, null);
});

// ==================================================================================================== T102 (3b) : R3b-10 d
test('T102. témoin (3b) (R3b-10 d) le fichier changé d’une seule entrée à playerId null : nonRelies non appelé, empreinte posée', async () => {
  const fichier = [{ athleteId: 69601, playerId: null, raison: 'essai : délié', le: '2026-12-21T10:00:00.000Z' }];
  const m = monde({ corrections: fichier });
  m.details.joueurs365 = CHANGE();
  const s = await passer(m);
  assert.equal(appels(m, 'nonRelies').length, 0);
  assert.equal(s.details.corrections.empreinte, J.empreinteDesCorrections(fichier, new Map()));
});

test('T102. jumeau (3b) (R3b-10 d) la même entrée à fotmob-99001 : nonRelies appelé', async () => {
  const m = monde({ corrections: RELIE });
  m.details.joueurs365 = CHANGE();
  await passer(m);
  assert.deepEqual(appels(m, 'nonRelies'), [[{ membres: [], athletes: [69601] }]]);
});

// ==================================================================================================== T76 (3b) : R3b-10 e
const vingtCinq3b = () => Array.from({ length: 25 }, (_, i) => rangee(i + 1, { date: `2026-12-${String(19 - Math.floor(i / 5)).padStart(2, '0')}`, heure: `${String(10 + (i % 5)).padStart(2, '0')}:00` }));
test('T76. témoin (3b) (R3b-10 e) le résumé dit l’arrêt en mots, sans son code : plafond de la passe, plafond du jour, budget de la passe', async () => {
  const m = monde({ rangees: vingtCinq3b() });
  const s = await passer(m);
  assert.equal(s.details.courant.arret?.raison, 'plafond-passe');
  assert.match(s.summary, /arrêt : plafond de feuilles de la passe atteint/);
  assert.doesNotMatch(s.summary, /plafond-passe/);
  const p = monde({ rangees: vingtCinq3b() });
  p.details.joueurs365 = { parJour: { jour: '2026-12-22', requetes: 150, ecrits: 9 } };
  const sp = await passer(p);
  assert.equal(sp.details.courant.arret?.raison, 'plafond-jour');
  assert.match(sp.summary, /arrêt : plafond de requêtes du jour atteint/);
  assert.doesNotMatch(sp.summary, /plafond-jour/);
  const b = monde({ rangees: vingtCinq3b(), requetesDuJourAuDebut: 1199 });
  const sb = await passer(b);
  assert.equal(sb.details.courant.arret?.raison, 'budget');
  assert.match(sb.summary, /arrêt : budget de requêtes de la passe épuisé/);
  assert.doesNotMatch(sb.summary, /arrêt : budget\./);
});

test('T76. témoin (3b) (R3b-10 e) les refus sans marque (deja-a-jour) : « match laissé tel quel par l’écrivain », au pluriel « matchs laissés tels quels » ; plus « sans marque »', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, refusEcrivain: (e) => (e.source_ref === rs[0].source_ref ? { motif: 'deja-a-jour', marque: false } : null) });
  const s = await passer(m);
  assert.equal(s.details.sansMarque, 1);
  assert.match(s.summary, /1 match laissé tel quel par l’écrivain/);
  assert.doesNotMatch(s.summary, /sans marque/);
  const ds = trois();
  const d = monde({ rangees: ds, refusEcrivain: (e) => (e.source_ref !== ds[2].source_ref ? { motif: 'deja-a-jour', marque: false } : null) });
  const sd = await passer(d);
  assert.equal(sd.details.sansMarque, 2);
  assert.match(sd.summary, /2 matchs laissés tels quels par l’écrivain/);
  assert.doesNotMatch(sd.summary, /sans marque/);
});

// ==================================================================================================== T99 : R3b-7 (sans code)
test('T99. sans code (R3b-7) FABRIQUÉ (score de la rangée : domicile + 1, autre que la feuille) : marque refus score-different, essais 1, courant.refus compté ; + 3 h : 0 feuille ; + 25 h : une, essais 2 ; + 50 h : 0', async () => {
  const r = rangee(1, { score: { home: SCORE.home + 1, away: SCORE.away } });
  const m = monde({ rangees: [r] });
  const s1 = await passer(m);
  assert.deepEqual(m.feuilles, [r.gameId]);
  const k1 = lireMarque(r.marque);
  assert.deepEqual([k1?.etat, k1?.motif, k1?.essais], ['refus', 'score-different', 1]);
  assert.equal(s1.details.courant.refus['score-different'], 1);
  await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 0, '+ 3 h : la reprise attend 24 h');
  await passer(m, { t: T0 + 25 * H });
  assert.deepEqual(m.feuilles, [r.gameId], '+ 25 h : une');
  const k2 = lireMarque(r.marque);
  assert.deepEqual([k2?.etat, k2?.motif, k2?.essais], ['refus', 'score-different', 2]);
  await passer(m, { t: T0 + 50 * H });
  assert.equal(m.feuilles.length, 0, '+ 50 h : deux essais, plus rien');
});

// ==================================================================================================== T1 (3b) : R3b-8 (sans code)
test('T1. témoin (3b) sans code (R3b-8) le monde de T1 : après la 2e passe, les deux rangées en panne de traduction dans bornes (sorte panne), raison mis-de-cote ; 3e passe : 0 lireExtrait, 0 feuille', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, reponses: (g) => (g === rs[0].gameId || g === rs[1].gameId ? reponse(g, posteCinq) : undefined) });
  await passer(m);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.deepEqual(Object.keys(s2.details.bornes).sort(), [rs[0].matchKey, rs[1].matchKey].sort());
  for (const k of [rs[0].matchKey, rs[1].matchKey]) assert.equal(s2.details.bornes[k].sorte, 'panne', k);
  assert.ok(raisons(s2).includes('mis-de-cote'));
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.deepEqual([appels(m, 'lireExtrait').length, m.feuilles.length], [0, 0]);
  assert.ok(raisons(s3).includes('mis-de-cote'));
});

// ==================================================================================================== T103 : mineur 12 (sans code)
test('T103. sans code (mineur 12) a. santé d’hier (derniereErreur feuille limite du 21/12, son arrêt fini ; E:2467) : les feuilles sont lues', async () => {
  const le = '2026-12-21T14:00:00.000Z';
  assert.ok(Date.parse(finArretDuJour365(le)) <= T0, 'TÉMOIN : l’arrêt de ce jour-là est fini à T0');
  const m = monde({ rangees: trois(), sante: { parJour: {}, derniereErreur: { le, type: 'feuille', nature: 'limite', statut: 429, message: 'HTTP 429' } } });
  const s = await passer(m);
  assert.equal(m.feuilles.length, 3);
  assert.equal(s.details.courant.arret, null);
  assert.equal(s.details.arretDuJour, null);
});

test('T103. sans code (mineur 12) b. passe sans requête : passesArretees gardé (E:2976) ; une requête sans arrêt : remis à 0', async () => {
  const m = monde({ rangees: [] });
  m.details.joueurs365 = { passesArretees: 1 };
  const s = await passer(m);
  assert.equal(s.details.courant.requetes, 0);
  assert.equal(s.details.passesArretees, 1);
  const j = monde({ rangees: [rangee(1)] });
  j.details.joueurs365 = { passesArretees: 1 };
  const sj = await passer(j);
  assert.equal(sj.details.passesArretees, 0);
});

test('T103. sans code (mineur 12) c. phase 4 : une rangée déjà refaite en phase 3 (faits.has) n’est pas relancée ; un extrait plus vieux que la marque : relances.anciens, pas d’écriture', async () => {
  const retiree = rangee(1, { aExtrait: true });
  const ancienne = marqueDe(retiree, { etat: 'ecrit', heures: 40 });
  retiree.marque = JSON.stringify(M.marqueRetireJoueurs365({ avant: ancienne, motif: 'fin-changee', le: iso(T0 - 20 * H), rangee: complete(retiree) }));
  const f = monde({ rangees: [retiree], extraits: { [retiree.matchKey]: extraitDe(reponse(retiree.gameId), retiree.matchKey, ancienne.lue_le) }, corrections: RELIE, nonRelies: [deLaListe(retiree)] });
  f.details.joueurs365 = CHANGE();
  const sf = await passer(f);
  assert.equal(appels(f, 'nonRelies').length, 1, 'la relance a tourné');
  assert.deepEqual(appels(f, 'lireExtrait').map(([k]) => k), [retiree.matchKey], 'lu une fois, en phase 3');
  assert.deepEqual(appels(f, 'ecrire').map(([es]) => [es[0].source_ref, es[0].relance]), [[retiree.source_ref, false]]);
  assert.equal(sf.details.relances.relancees, 0);
  const vieil = rangee(2, { aExtrait: true });
  vieil.marque = JSON.stringify(marqueDe(vieil));
  const a = monde({ rangees: [vieil], extraits: { [vieil.matchKey]: extraitDe(reponse(vieil.gameId), vieil.matchKey, iso(Date.parse(lireMarque(vieil.marque).lue_le) - H)) }, corrections: RELIE, nonRelies: [deLaListe(vieil)] });
  a.details.joueurs365 = CHANGE();
  const sa = await passer(a);
  assert.equal(sa.details.relances.anciens, 1);
  assert.deepEqual([sa.details.relances.relancees, appels(a, 'ecrire').length], [0, 0]);
});

test('T103. sans code (mineur 12) d. un identifiant de 17 chiffres (365: et 17 chiffres) : identifiantsIllisibles ; une marque illisible : marquesIllisibles ; 0 feuille', async () => {
  const longue = { ...rangee(3), source_ref: '365:12345678901234567', gameId: Number('12345678901234567') };
  assert.equal(Number.isSafeInteger(longue.gameId), false, 'TÉMOIN : 17 chiffres, hors des entiers sûrs');
  const illisible = rangee(4, { marque: '{pas du JSON' });
  const m = monde({ rangees: [longue, illisible] });
  const s = await passer(m);
  assert.deepEqual([s.details.courant.identifiantsIllisibles, s.details.courant.marquesIllisibles, m.feuilles.length], [1, 1, 0]);
});

test('T103. sans code (mineur 12) e. lireExtrait qui lève : arrêt magasin, phase 4 sautée (nonRelies non appelé), 0 feuille', async () => {
  const x = rangee(5, { aExtrait: true });
  const m = monde({ rangees: [x], lireExtraitLeve: true, corrections: RELIE, nonRelies: [deLaListe(x)] });
  m.details.joueurs365 = CHANGE();
  const s = await passer(m);
  assert.equal(s.details.courant.arret?.raison, 'magasin');
  assert.equal(appels(m, 'nonRelies').length, 0);
  assert.equal(m.feuilles.length, 0);
});

test('T103. sans code (mineur 12) f. cinq rangées « d’avant » (enPanne) en 5xx : PANNES_CLIENT_STATS_365 feuilles, puis arrêt pannes', async () => {
  assert.ok(E.PANNES_CLIENT_STATS_365 >= 1 && E.PANNES_CLIENT_STATS_365 < 5, String(E.PANNES_CLIENT_STATS_365));
  const cinq = [1, 2, 3, 4, 5].map((n) => rangee(n));
  const m = monde({ rangees: cinq, reponses: () => erreur('serveur', 503) });
  m.details.joueurs365 = { enPanne: cinq.map((r) => r.source_ref) };
  const s = await passer(m);
  assert.equal(m.feuilles.length, E.PANNES_CLIENT_STATS_365);
  assert.equal(s.details.courant.arret?.raison, 'pannes');
});

test('T103. sans code (mineur 12) g. 365:0 et 365:x : hors porte, 0 feuille', async () => {
  const zero = { ...rangee(6), source_ref: '365:0', gameId: 0 };
  const lettre = { ...rangee(7), source_ref: '365:x', gameId: null };
  const m = monde({ rangees: [zero, lettre] });
  const s = await passer(m);
  assert.equal(s.details.courant.horsPorte, 2);
  assert.equal(m.feuilles.length, 0);
});

test('T103. sans code (mineur 12) h. le plafond des feuilles de la passe déjà pris (FEUILLES_PAR_PASSE_365 notées) : arrêt budget, 0 feuille, un refus du budget', async () => {
  const m = monde({ rangees: trois() });
  const s = await passer(m, { feuillesLues: E.FEUILLES_PAR_PASSE_365 });
  assert.equal(s.details.courant.arret?.raison, 'budget');
  assert.equal(m.feuilles.length, 0);
  assert.equal(m.budget.refus.feuille, 1);
});

test('T103. sans code (mineur 12) i. les souffles des boucles extraits, relances, courant et purge (25 tours chacune, comme R3b-10 a)', async () => {
  const jeunes = (marquer) => Array.from({ length: 25 }, (_, i) => {
    const r = rangee(i + 1, { kickoff: iso(T0 - 47 * H) });
    if (marquer) r.marque = JSON.stringify(marqueDe(r));
    return r;
  });
  const arretEnCours = () => ({ arretDuJour: { jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - 2 * H), jusqua: iso(T0 + 6 * H) } });
  const compter = async (m, avant = null) => {
    if (avant) m.details.joueurs365 = avant;
    return enComptantLesSouffles(() => passer(m));
  };
  const rien = await compter(monde());
  const selection = await compter(monde({ rangees: jeunes(true) }), arretEnCours()); // 25 rangées vues, aucune reprise
  const extraits = await compter(monde({ rangees: jeunes(false) }), arretEnCours()); // + la boucle des extraits ; la phase 5 arrêtée avant
  const courant = await compter(monde({ rangees: jeunes(false) })); // + la phase 5 : 25 trop jeunes
  const horsPorte = Array.from({ length: 25 }, (_, i) => deLaListe(rangee(i + 1, { controle: 'divergent' })));
  const relancesSeules = await compter(monde({ corrections: RELIE, nonRelies: horsPorte }), CHANGE());
  const vieux = Array.from({ length: 25 }, (_, i) => ({ ...deLaListe(rangee(i + 1, { date: '2026-11-10' })), match_key: `2026-11-10-dom-${i + 1}-ext-${i + 1}`, lu_le: '2026-11-12T10:00:00.000Z' }));
  const purge = await compter(monde({ vieux }));
  assert.ok(extraits >= selection + 1, `extraits : ${extraits} contre ${selection}`);
  assert.ok(courant >= extraits + 1, `courant : ${courant} contre ${extraits}`);
  assert.ok(relancesSeules >= rien + 1, `relances : ${relancesSeules} contre ${rien}`);
  assert.ok(purge >= rien + 1, `purge : ${purge} contre ${rien}`);
});

// ==================================================================================================== T104 : mineur 13 (sans code)
test('T104. sans code (mineur 13) une Erreur365 serveur à 2 requêtes : parJour.requetes + 2 (le faux ne pose plus 1) ; jumeau : erreur() sans requêtes (0) : 1, l’ancien sens du faux', async () => {
  const m = monde({ rangees: [rangee(1)], reponses: () => new Erreur365('serveur', 'essai : serveur', { type: 'feuille', statut: 503, requetes: 2 }) });
  m.details.joueurs365 = { parJour: { jour: '2026-12-22', requetes: 5, ecrits: 1 } };
  const s = await passer(m);
  assert.equal(m.feuilles.length, 1);
  assert.equal(s.details.parJour.requetes, 7);
  assert.equal(s.details.courant.requetes, 2);
  const j = monde({ rangees: [rangee(1)], reponses: () => erreur('serveur', 503) });
  const sj = await passer(j);
  assert.equal(sj.details.parJour.requetes, 1);
});

// ==================================================================================================== Lot E2b-3b, temps (c)
// Lot E2b-3b (temps c, 23/12/2026 ; C-3-amendement-A § 1 : « un survivant : un témoin de plus ») : un essai par mutant de
// mutants-e2b3b-etape.json resté vert sur les témoins du temps (a) (sortie essais-tmp/e2b3b/mut-e2b3b-etape-1.txt).

test('T20. jumeau (3b) sans code (R3b-5, temps c) l’écrivain qui lève en phase 4 : la rangée jamais dans suivis ni dans bornes (pas de suivre neuf en phase 4)', async () => {
  const { rs, m } = relances365({ ecrireLeve: (e, w) => e.source_ref === w.rangees[1].source_ref });
  const s1 = await passer(m);
  assert.ok(appels(m, 'ecrire').some(([es]) => es[0].source_ref === rs[1].source_ref && es[0].relance === true), 'TÉMOIN : le 2e relancé');
  assert.equal(s1.details.relances.pannesEcrivain, 1, 'TÉMOIN : l’écrivain lève au 2e');
  assert.equal(Object.hasOwn(s1.details.suivis, rs[1].matchKey), false, 'hors de suivis');
  assert.equal(Object.hasOwn(s1.details.bornes, rs[1].matchKey), false, 'hors de bornes');
});

test('T90. témoin (3b) (R3b-2, temps c) « database is locked » à l’écrivain en phase 4 (relance) : la relance s’arrête au verrou, arrêt magasin en phase 5, aucune relance ratée notée, jamais borné', async () => {
  const { rs, m } = relances365({ ecrireLeve: (e, w) => (e.source_ref === w.rangees[0].source_ref ? new Error('SQLITE_BUSY: database is locked (essai)') : false) });
  const s = await passer(m);
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => es[0].source_ref), [rs[0].source_ref], 'la relance s’arrête au verrou');
  assert.equal(s.details.courant.arret?.raison, 'magasin');
  assert.equal(Object.hasOwn(s.details.corrections, 'relance'), false, 'un verrou n’est pas une relance ratée');
  assert.equal(Object.hasOwn(s.details.bornes, rs[0].matchKey), false);
});

test('T90. témoin (3b) (R3b-2, temps c) la clé de la borne : le message coupé à 60 caractères ; error.motif s’il est un texte (le message change à chaque passe, le motif non : 1, 1, puis 0 feuille)', async () => {
  const r = rangee(1);
  r.marque = JSON.stringify(marqueDe(r, { etat: 'vide', motif: 'fin-non-sure', heures: 30 }));
  const m = monde({ rangees: [r], ecrireLeve: () => true });
  const { s } = await passes(m, 2);
  const message = 'UNIQUE constraint failed: feuilles_joueurs365.match_key, feuilles_joueurs365.player_id (essai)';
  assert.ok(message.length > 60, 'TÉMOIN : le message du faux dépasse 60 caractères');
  assert.equal(s.details.bornes[r.matchKey]?.motif, message.slice(0, 60));
  const q = rangee(2);
  q.marque = JSON.stringify(marqueDe(q, { etat: 'vide', motif: 'fin-non-sure', heures: 30 }));
  let k = 0;
  const n = monde({ rangees: [q], ecrireLeve: () => Object.assign(new Error(`essai : levée n° ${(k += 1)}`), { motif: 'rangee-changee' }) });
  const { feuilles, s: sn } = await passes(n, 3);
  assert.deepEqual(feuilles, [1, 1, 0]);
  assert.equal(sn.details.bornes[q.matchKey]?.motif, 'rangee-changee');
});

test('T84. témoin (3b) (R3b-4 c, temps c) le client lève hors Erreur365 en portant ses requêtes (un entier de 0 ou plus) : celles-ci comptées, pas le pire coût', async () => {
  for (const n of [0, 3]) {
    const m = monde({ rangees: [rangee(1)], reponses: () => Object.assign(new TypeError('essai : bogue du client'), { requetes: n }) });
    const s = await passer(m);
    assert.equal(m.feuilles.length, 1, String(n));
    assert.equal(s.details.parJour.requetes, n, String(n));
    assert.equal(s.details.courant.pannes, 1, String(n));
  }
});

test('T84. jumeau (3b) (R3b-4 d, temps c) le retrait qui lève deux passes de suite (aRetirer lève) : raison retrait seule, jamais exception ; exceptionsParPhase sans retrait', async () => {
  const m = monde({ rangees: trois() });
  m.j.aRetirer = () => {
    throw new Error('essai : aRetirer lève');
  };
  await passer(m);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(s2.details.exceptions?.retrait, 'Error: essai : aRetirer lève', 'TÉMOIN : la phase du retrait lève');
  assert.deepEqual(raisons(s2), ['retrait']);
  assert.equal(Object.hasOwn(s2.details.exceptionsParPhase ?? {}, 'retrait'), false);
});

test('T20. témoin (3b) (R3b-5, temps c) la raison relances d’un fichier, puis un autre fichier dont la relance s’arrête (lireExtrait lève) : la raison ôtée, la relance d’avant oubliée', async () => {
  const { m } = relances365({ ecrireLeve: (e, w) => e.source_ref === w.rangees[1].source_ref });
  await passer(m);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.ok(raisons(s2).includes('relances'), 'TÉMOIN : la raison posée à la 2e passe');
  m.corrections = [...RELIE, { athleteId: 69602, playerId: 'fotmob-99002', raison: 'essai', le: '2026-12-22T10:00:00.000Z' }];
  m.lireExtraitLeve = true;
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.equal(s3.details.courant.arret?.raison, 'magasin', 'TÉMOIN : la relance s’arrête');
  assert.ok(!raisons(s3).includes('relances'), JSON.stringify(s3.alert));
  assert.equal(Object.hasOwn(s3.details.corrections, 'relance'), false);
});

test('T20. témoin (3b) (R3b-5, temps c) chaque relance ratée compte : panne de traduction, rangée absente, extrait plus vieux que la marque : la ratée notée, nonRelies rappelé à la passe suivante', async () => {
  for (const sorte of ['panne', 'absente', 'ancien']) {
    const { rs, m } = relances365(sorte === 'panne' ? { vueLeve: (r, w) => r.matchKey === w.rangees[1].matchKey } : {});
    if (sorte === 'absente') m.rangees = [rs[0], rs[2]];
    if (sorte === 'ancien') m.extraits[rs[1].matchKey] = extraitDe(reponse(rs[1].gameId), rs[1].matchKey, iso(Date.parse(lireMarque(rs[1].marque).lue_le) - H));
    const s1 = await passer(m);
    assert.deepEqual(s1.details.corrections.relance?.ratees, [rs[1].matchKey], `${sorte} : ${JSON.stringify(s1.details.issues)}`);
    await passer(m, { t: T0 + 3 * H });
    assert.equal(appels(m, 'nonRelies').length, 1, `${sorte} : rappelé`);
  }
});

test('T8. témoin (3b) (R3b-9, temps c) 25 rangées à retirer : au moins un souffle de plus qu’à 0 (setImmediate compté, comme T100)', async () => {
  const souffles = async (n) => {
    const { rs, liste } = aRetirerDe(Array.from({ length: n }, (_, i) => i + 1));
    const m = monde({ rangees: rs, aRetirer: liste, enService: false });
    return enComptantLesSouffles(() => passer(m));
  };
  const zero = await souffles(0);
  const vingtCinq = await souffles(25);
  assert.ok(vingtCinq >= zero + 1, `${vingtCinq} souffles à 25 rangées, ${zero} à 0`);
});

test('T76. témoin (3b) (R3b-10 e, temps c) le résumé dit en mots les huit autres arrêts (fermé, 429, 401, arrêt du jour, pannes, réponses illisibles, magasin, santé), jamais leur code', async () => {
  const limite = monde({ rangees: trois(), reponses: () => erreur('limite', 429) });
  const cas = [
    ['ferme', 'client 365Scores fermé', monde({ rangees: trois(), reponses: () => erreur('ferme') })],
    ['limite', '365Scores refuse, trop de demandes (429)', limite],
    ['arret-du-jour', 'refus de 365Scores en cours jusqu’à la fin du jour', limite, T0 + 3 * H],
    ['acces-refuse', '365Scores refuse l’accès (401 ou 403)', monde({ rangees: trois(), reponses: () => erreur('acces-refuse', 401) })],
    ['pannes', 'pannes de 365Scores de suite', monde({ rangees: trois(), reponses: () => erreur('serveur', 503) })],
    ['forme', 'réponses illisibles de suite', monde({ rangees: trois(), reponses: (g) => reponse(g, sansMembres) })],
    ['magasin', 'magasin des matchs en panne', monde({ rangees: trois(), rangerLeve: true })],
    // Lot E2b-3c (R3c-7, retouche permise, P:1733) : l'ancien texte de E:2418 ou le neuf (neutre) ; le neuf seul est tenu
    // par `T76. témoin (3c)` (la santé illisible en mots simples).
    ['sante', ['santé du client 365Scores illisible', 'suivi des demandes à 365Scores illisible'], monde({ rangees: trois(), santeLeve: true })]
  ];
  for (const [code, mots, m, t = T0] of cas) {
    const s = await passer(m, { t });
    assert.equal(s.details.courant.arret?.raison, code, `TÉMOIN : l’arrêt ${code}`);
    assert.ok((Array.isArray(mots) ? mots : [mots]).some((x) => s.summary.includes(`arrêt : ${x}`)), `${code} : ${s.summary}`);
    assert.ok(!s.summary.includes(`arrêt : ${code}.`) && !s.summary.includes(`arrêt : ${code},`), `${code} : ${s.summary}`);
  }
});

// ==================================================================================================== Lot E2b-3c
// Lot E2b-3c (23/12/2026 ; consigne e2b/consignes/C-3-amendement-B.md, § 2 et § 3) : les témoins, rouges au départ par une
// assertion, et les jumeaux de R3c-1 à R3c-5 et R3c-7 à R3c-9 ; puis les essais sans code de R3c-10 (a à e ; f : T84 c,
// retouché plus haut), verts au départ. Le faux du monde prend en plus (l'ancien sens gardé) : `retirerLeve` en fonction
// qui rend l'erreur à lever, `aEcritDepuisLeve` qui peut être l'erreur à lever. Mutants : essais-tmp/e2b3c/mutants-e2b3c-etape.json.

/** FABRIQUÉ : une erreur de la base à la forme de celles de node:sqlite (code ERR_SQLITE_ERROR, errcode entier, errstr). */
const erreurDeBase = (errcode, message) => Object.assign(new Error(message), { code: 'ERR_SQLITE_ERROR', errcode, errstr: message });
/** R3c-1 : des erreurs de la base qui ne sont ni un verrou ni une contrainte (l'octet bas de errcode n'est pas 19). */
const BASE_EN_PANNE = [[13, 'database or disk is full'], [10, 'disk I/O error'], [266, 'disk I/O error']];
/** FABRIQUÉE (comme T88, P:877) : une borne d'avant, à la révision du jour, pour une rangée sans marque. */
const borneDAvant = (r, depuis = iso(T0 - 9 * H)) => ({ sorte: 'sans-marque', motif: 'forme', depuis, source_ref: r.source_ref, revision: J.REVISION_JOUEURS_365 });

// ==================================================================================================== T90 (3c) : R3c-1
test('T90. témoin (3c) (R3c-1) l’écrivain lève une erreur de la base, ni verrou ni contrainte (errcode 13, 10, 266), à chaque match : la phase s’arrête à la 1re feuille (arrêt magasin), 1 puis 0 feuille, bornes et suivis vides, raison arret à la 2e passe', async () => {
  for (const [errcode, message] of BASE_EN_PANNE) {
    const rs = trois();
    const m = monde({ rangees: rs, ecrireLeve: () => erreurDeBase(errcode, message) });
    const s1 = await passer(m);
    const f1 = m.feuilles.length;
    const s2 = await passer(m, { t: T0 + 3 * H });
    assert.deepEqual([f1, m.feuilles.length], [1, 0], `${errcode} : une feuille, puis 0`);
    for (const [k, s] of [[1, s1], [2, s2]]) {
      assert.equal(s.details.courant.arret?.raison, 'magasin', `${errcode}, passe ${k}`);
      assert.deepEqual([s.details.bornes, s.details.suivis], [{}, {}], `${errcode}, passe ${k} : ni suivie ni bornée`);
    }
    assert.ok(!raisons(s1).includes('arret'), `${errcode} : une passe arrêtée, pas encore`);
    assert.ok(raisons(s2).includes('arret'), `${errcode} : ${JSON.stringify(s2.alert)}`);
    assert.equal(rs[0].marque, null, `${errcode} : rien de marqué`);
  }
});

test('T90. témoin (3c) (R3c-1) en phase 4 (relance), l’écrivain lève errcode 13 au 1er : la relance s’arrête, arrêt magasin en phase 5, aucune relance ratée notée, ni suivie ni bornée (comme le verrou de P:1639)', async () => {
  const { rs, m } = relances365({ ecrireLeve: (e, w) => (e.source_ref === w.rangees[0].source_ref ? erreurDeBase(13, 'database or disk is full') : false) });
  const s = await passer(m);
  assert.deepEqual(appels(m, 'ecrire').map(([es]) => es[0].source_ref), [rs[0].source_ref], 'la relance s’arrête à la levée');
  assert.equal(s.details.courant.arret?.raison, 'magasin');
  assert.equal(Object.hasOwn(s.details.corrections, 'relance'), false, 'une panne de la base n’est pas une relance ratée');
  assert.equal(Object.hasOwn(s.details.bornes, rs[0].matchKey), false);
  assert.equal(Object.hasOwn(s.details.suivis, rs[0].matchKey), false);
});

test('T90. jumeau (3c) (R3c-1) une contrainte (errcode 2067, 19, 275), ou un errcode qui n’est pas un entier (« 13 » en texte) : bornée comme avant (1, 1, puis 0 feuille, sorte ecrivain)', async () => {
  const cas = [[2067, 'UNIQUE constraint failed: feuilles_joueurs365.match_key, feuilles_joueurs365.membre_id'], [19, 'constraint failed'], [275, 'CHECK constraint failed: essai'], ['13', 'database or disk is full']];
  for (const [errcode, message] of cas) {
    const r = rangee(1);
    r.marque = JSON.stringify(marqueDe(r, { etat: 'vide', motif: 'fin-non-sure', heures: 30 }));
    const m = monde({ rangees: [r], ecrireLeve: () => erreurDeBase(errcode, message) });
    const { feuilles, s } = await passes(m, 3);
    assert.deepEqual(feuilles, [1, 1, 0], String(errcode));
    assert.equal(s.details.bornes[r.matchKey]?.sorte, 'ecrivain', String(errcode));
  }
});

// ==================================================================================================== T88 (3c) : R3c-2, R3c-4, R3c-5
test('T88. témoin (3c) (R3c-2 a) FABRIQUÉ (la feuille sans members à chaque passe ; un 2e match, neuf, refusé en 429 à la 3e passe) : raisonsDepuis { code: date } dans details et value, chaque raison à la date de la passe qui l’a posée, recopiée ensuite ; 4e passe sous l’arrêt du jour : la même carte ; sans raisonsDepuis d’avant : toutes à alerteDepuis', async () => {
  const r = rangee(1);
  const q = rangee(2);
  const m = monde({ rangees: [r], reponses: (g) => (g === q.gameId ? erreur('limite', 429) : reponse(g, sansMembres)) });
  const s1 = await passer(m);
  assert.equal(s1.alert.value, null, 'TÉMOIN : 1re passe, aucune raison');
  const s2 = await passer(m, { t: T0 + 2 * H });
  assert.deepEqual(raisons(s2), ['mis-de-cote'], 'TÉMOIN : bornée à la 2e passe');
  assert.deepEqual(s2.alert.value.raisonsDepuis, { 'mis-de-cote': iso(T0 + 2 * H) }, 'value');
  assert.deepEqual(s2.details.raisonsDepuis, { 'mis-de-cote': iso(T0 + 2 * H) }, 'details');
  m.rangees.push(q);
  const s3 = await passer(m, { t: T0 + 4 * H });
  assert.deepEqual(raisons(s3), ['mis-de-cote', 'refus'], 'TÉMOIN : le 429 du match neuf');
  assert.deepEqual(s3.alert.value.raisonsDepuis, { 'mis-de-cote': iso(T0 + 2 * H), refus: iso(T0 + 4 * H) });
  assert.equal(s3.alert.value.depuis, iso(T0 + 2 * H), 'depuis : celui de la 1re raison, gardé');
  const s4 = await passer(m, { t: T0 + 5 * H });
  assert.equal(s4.details.courant.arret?.raison, 'arret-du-jour', 'TÉMOIN : sous l’arrêt du jour');
  const carte = (v) => ({ ...v, updatedAt: null });
  assert.deepEqual(carte(s4.alert.value), carte(s3.alert.value), 'la même carte (updatedAt seul change)');
  // Sans raisonsDepuis d'avant (la 1re passe du code) : chaque raison à alerteDepuis.
  const r5 = rangee(5);
  const w = monde({ rangees: [r5] });
  w.details.joueurs365 = { alerteDepuis: iso(T0 - 9 * H), bornes: { [r5.matchKey]: borneDAvant(r5) } };
  const sw = await passer(w);
  assert.deepEqual(raisons(sw), ['mis-de-cote'], 'TÉMOIN : la borne d’avant lue');
  assert.equal(sw.alert.value.depuis, iso(T0 - 9 * H));
  assert.deepEqual(sw.alert.value.raisonsDepuis, { 'mis-de-cote': iso(T0 - 9 * H) });
});

test('T88. témoin (3c) (R3c-4) FABRIQUÉ (la feuille sans members à chaque passe) : passes 2 et 3, le match borné reste dans details.enPanne mais value.enPanne vaut 0 (pas de finale « reste en panne », A:82)', async () => {
  const r = rangee(1);
  const m = monde({ rangees: [r], reponses: (g) => reponse(g, sansMembres) });
  await passer(m);
  const s2 = await passer(m, { t: T0 + 3 * H });
  const s3 = await passer(m, { t: T0 + 6 * H });
  for (const [k, s] of [[2, s2], [3, s3]]) {
    assert.ok(raisons(s).includes('mis-de-cote'), `TÉMOIN : passe ${k}, bornée`);
    assert.deepEqual(s.details.enPanne, [r.source_ref], `passe ${k} : details.enPanne inchangé`);
    assert.equal(s.alert.value.enPanne, 0, `passe ${k} : value.enPanne sans le match borné`);
  }
});

test('T88. jumeau (3c) (R3c-4) une rangée en 503 deux passes, jamais bornée (une borne d’avant donne la raison) : value.enPanne 1', async () => {
  const r5 = rangee(5);
  const q = rangee(2);
  const w = monde({ rangees: [r5, q], reponses: () => erreur('serveur', 503) });
  w.details.joueurs365 = { bornes: { [r5.matchKey]: borneDAvant(r5) } };
  await passer(w);
  const s = await passer(w, { t: T0 + 3 * H });
  assert.ok(raisons(s).includes('mis-de-cote'), 'TÉMOIN : une raison, donc une valeur');
  assert.equal(Object.hasOwn(s.details.bornes, q.matchKey), false, 'TÉMOIN : le match en 503 n’est pas borné');
  assert.deepEqual(s.details.enPanne, [q.source_ref]);
  assert.equal(s.alert.value.enPanne, 1);
});

test('T88. témoin (3c) (R3c-5) un refus sans marque autre que plan-illisible (rangee-changee, porte-fermee), à chaque passe : suivi, borné à la 2e passe ; 3e : 0 feuille, 0 lireExtrait, 0 ecrire, nommé', async () => {
  for (const motif of ['rangee-changee', 'porte-fermee']) {
    const r = rangee(1);
    const m = monde({ rangees: [r], refusEcrivain: () => ({ motif, marque: false }) });
    await passer(m);
    assert.deepEqual(m.feuilles, [r.gameId], `TÉMOIN ${motif} : 1re passe, demandée`);
    const s2 = await passer(m, { t: T0 + 3 * H });
    assert.equal(appels(m, 'lireExtrait').length, 1, `TÉMOIN ${motif} : 2e passe, refaite depuis l’extrait`);
    assert.ok(raisons(s2).includes('mis-de-cote'), `${motif} : ${JSON.stringify(s2.alert)}`);
    assert.deepEqual([s2.details.bornes[r.matchKey]?.sorte, s2.details.bornes[r.matchKey]?.motif], ['refus', motif]);
    const s3 = await passer(m, { t: T0 + 6 * H });
    assert.deepEqual([m.feuilles.length, appels(m, 'lireExtrait').length, appels(m, 'ecrire').length], [0, 0, 0], `${motif} : 3e passe, rien`);
    assert.deepEqual(s3.alert.value.misDeCote.map((x) => x.match_key), [r.matchKey]);
  }
});

test('T88. jumeau (3c) (R3c-5) refusée (rangee-changee, sans marque) puis écrite : hors de suivis et de bornes ; joueurs-deja-la (avec marque) : hors de suivis', async () => {
  const r = rangee(1);
  let tour = 0;
  const m = monde({ rangees: [r], refusEcrivain: () => (tour === 0 ? { motif: 'rangee-changee', marque: false } : null) });
  await passer(m);
  tour = 1;
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(lireMarque(r.marque)?.etat, 'ecrit', 'TÉMOIN : écrite à la 2e');
  assert.equal(Object.hasOwn(s2.details.suivis, r.matchKey), false);
  assert.equal(Object.hasOwn(s2.details.bornes, r.matchKey), false);
  const q = rangee(2);
  const d = monde({ rangees: [q], refusEcrivain: () => ({ motif: 'joueurs-deja-la', marque: true }) });
  const sd = await passer(d);
  assert.equal(sd.details.dejaLa, 1, 'TÉMOIN : joueurs-deja-la');
  assert.equal(Object.hasOwn(sd.details.suivis, q.matchKey), false);
});

// ==================================================================================================== T8 (3c) : R3c-3
test('T8. témoin (3c) (R3c-3) trois rangées à retirer, la 2e lève un verrou (« database is locked », puis errcode 5) : deux appels de retirer, la 3e jamais demandée, retires 1, raison retrait, passesEnPanne 1', async () => {
  for (const verrou of [true, erreurDeBase(5, 'base occupée (essai)')]) {
    const quoi = verrou === true ? 'message' : 'errcode 5';
    const { rs, liste } = aRetirerDe([1, 2, 3]);
    const m = monde({ rangees: rs, aRetirer: liste, enService: false, retirerLeve: (x) => (x.match_key === rs[1].matchKey ? verrou : false) });
    const s = await passer(m);
    assert.deepEqual(appels(m, 'retirer').map(([l]) => l.map((x) => x.match_key)), [[rs[0].matchKey], [rs[1].matchKey]], `${quoi} : la 3e jamais demandée`);
    assert.equal(s.details.retrait.retires, 1, quoi);
    assert.equal(lireMarque(rs[2].marque).etat, 'ecrit', `${quoi} : la 3e laissée telle quelle`);
    assert.deepEqual(raisons(s), ['retrait'], quoi);
    assert.equal(s.details.retrait.passesEnPanne, 1, quoi);
  }
});

test('T8. témoin (3c) sans code (R3c-10 b) deux levées sans verrou, la 1re et la 2e de trois, aux textes différents : retrait.erreur dit la 1re ; la 3e faite', async () => {
  const { rs, liste } = aRetirerDe([1, 2, 3]);
  const m = monde({ rangees: rs, aRetirer: liste, enService: false, retirerLeve: (x) => (x.match_key === rs[2].matchKey ? false : new Error(`essai : retirer lève (${x.match_key})`)) });
  const s = await passer(m);
  assert.equal(appels(m, 'retirer').length, 3, 'TÉMOIN : sans verrou, les trois demandées');
  const dite = s.details.retrait.erreur ?? '';
  assert.ok(dite.includes(rs[0].matchKey), `la 1re : ${dite}`);
  assert.ok(!dite.includes(rs[1].matchKey), `pas la 2e : ${dite}`);
  assert.equal(s.details.retrait.retires, 1);
  assert.equal(lireMarque(rs[2].marque).etat, 'retire', 'la 3e faite');
});

// ==================================================================================================== T76 (3c) : R3c-7
/** R3c-7 : les phases en mots (la table de B3), telles que le résumé les dit. */
const PHASES_EN_MOTS_3C = {
  retrait: 'retrait des matchs corrigés',
  entrees: 'lecture du fichier des corrections',
  extraits: 'reprise depuis les extraits',
  relances: 'relance après le fichier des corrections',
  courant: 'lecture des feuilles de match',
  annuaire: 'annuaire des joueurs',
  purge: 'effacement des vieux extraits'
};
test('T76. témoin (3c) (R3c-7) une phase qui lève est dite en mots dans le résumé (retrait, entrées, extraits, relances, courant, annuaire, purge), jamais par son nom : « exception (lecture des feuilles de match) », pas « exception (courant) »', async () => {
  const leve = (m, nom) => {
    m.j[nom] = () => {
      throw new Error(`essai : ${nom} lève`);
    };
    return m;
  };
  const cas = [
    ['retrait', () => leve(monde({ rangees: trois() }), 'aRetirer')],
    ['entrees', () => monde({ rangees: trois(), fusionsLeve: true })],
    ['extraits', () => leve(monde({ rangees: trois() }), 'liste')],
    ['relances', () => leve(relances365().m, 'nonRelies')],
    ['courant', () => monde({ rangees: trois(), reponses: () => new DonneesQuiLevent(new TypeError('essai : bogue du client')) })],
    ['annuaire', () => monde({ rangees: trois(), aEcritDepuisLeve: true })],
    ['purge', () => leve(monde({ rangees: trois() }), 'extraitsVieux')]
  ];
  for (const [nom, faire] of cas) {
    const s = await passer(faire());
    assert.deepEqual(Object.keys(s.details.exceptions ?? {}), [nom], `TÉMOIN : la phase ${nom} lève, seule`);
    assert.ok(s.summary.includes(`exception (${PHASES_EN_MOTS_3C[nom]})`), `${nom} : ${s.summary}`);
    assert.doesNotMatch(s.summary, /exception \((courant|entrees)/, nom);
    assert.doesNotMatch(s.summary, /exception \((retrait|entrees|extraits|relances|courant|rattrapage|annuaire|purge)[,)]/, nom);
  }
});

test('T76. témoin (3c) (R3c-7) l’arrêt sur la santé illisible, en mots simples dans le résumé : « suivi des demandes à 365Scores illisible », jamais « santé du client »', async () => {
  const s = await passer(monde({ rangees: trois(), santeLeve: true }));
  assert.equal(s.details.courant.arret?.raison, 'sante', 'TÉMOIN : l’arrêt sante');
  assert.ok(s.summary.includes('arrêt : suivi des demandes à 365Scores illisible'), s.summary);
  assert.doesNotMatch(s.summary, /santé du client/);
});

// ==================================================================================================== T101 (3c) : R3c-8
test('T101. témoin (3c) (R3c-8) deux arrêts sante, puis la santé lisible et aucune rangée : la phase 5 va au bout sans requête, passesArretees 0, dernierArretGrave null, plus de raison arret ; de même après deux arrêts magasin (lireExtrait lève)', async () => {
  const m = monde({ rangees: trois(), santeLeve: true });
  await passer(m);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.ok(raisons(s2).includes('arret'), 'TÉMOIN : deux arrêts sante');
  assert.equal(s2.details.dernierArretGrave, 'sante');
  m.santeLeve = false;
  m.rangees = [];
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.deepEqual([s3.details.courant.requetes, s3.details.courant.arret], [0, null], 'TÉMOIN : la phase 5 va au bout, sans requête');
  assert.equal(s3.details.passesArretees, 0);
  assert.equal(s3.details.dernierArretGrave, null);
  assert.ok(!raisons(s3).includes('arret'), JSON.stringify(s3.alert));
  const g = monde({ rangees: [rangee(5, { aExtrait: true })], lireExtraitLeve: true });
  await passer(g);
  const g2 = await passer(g, { t: T0 + 3 * H });
  assert.equal(g2.details.courant.arret?.raison, 'magasin', 'TÉMOIN : arrêt magasin');
  assert.ok(raisons(g2).includes('arret'), 'TÉMOIN : deux arrêts magasin');
  g.lireExtraitLeve = false;
  g.rangees = [];
  const g3 = await passer(g, { t: T0 + 6 * H });
  assert.deepEqual([g3.details.courant.requetes, g3.details.courant.arret], [0, null], 'TÉMOIN : magasin, la phase 5 va au bout');
  assert.equal(g3.details.passesArretees, 0);
  assert.ok(!raisons(g3).includes('arret'), JSON.stringify(g3.alert));
});

test('T101. jumeau (3c) (R3c-8) après deux arrêts pannes (puis forme), une passe sans requête ni rangée : le compte gardé (2), raison arret ; sans dernierArretGrave : T103 b', async () => {
  for (const grave of ['pannes', 'forme']) {
    const m = monde({ rangees: [] });
    m.details.joueurs365 = { passesArretees: 2, dernierArretGrave: grave };
    const s = await passer(m);
    assert.equal(s.details.courant.requetes, 0, `TÉMOIN ${grave} : sans requête`);
    assert.equal(s.details.passesArretees, 2, grave);
    assert.ok(raisons(s).includes('arret'), grave);
  }
});

// ==================================================================================================== T84 (3c) : R3c-9
test('T84. témoin (3c) (R3c-9) débranchée, aEcritDepuis lève « database is locked » deux passes de suite : l’exception dite, alerte nulle, exceptionsParPhase sans annuaire ; TypeError, verrou, TypeError : pas de raison exception à la 2e passe, une à la 3e', async () => {
  const verrou = () => erreurDeBase(5, 'database is locked');
  const d = monde({ enService: false, aEcritDepuisLeve: verrou() });
  const s1 = await passer(d);
  assert.match(s1.details.exceptions?.annuaire ?? '', /database is locked/, 'TÉMOIN : la phase de l’annuaire lève');
  const s2 = await passer(d, { t: T0 + 3 * H });
  assert.match(s2.details.exceptions?.annuaire ?? '', /database is locked/, 'TÉMOIN : de même à la 2e passe');
  assert.equal(s2.alert.value, null, JSON.stringify(s2.alert));
  assert.equal(Object.hasOwn(s2.details.exceptionsParPhase ?? {}, 'annuaire'), false);
  const t = monde({ enService: false, aEcritDepuisLeve: new TypeError('essai : aEcritDepuis bogue') });
  const t1 = await passer(t);
  assert.deepEqual(t1.details.exceptionsParPhase, { annuaire: 1 }, 'TÉMOIN : la TypeError compte');
  t.aEcritDepuisLeve = verrou();
  const t2 = await passer(t, { t: T0 + 3 * H });
  assert.ok(!raisons(t2).includes('exception'), JSON.stringify(t2.alert));
  assert.deepEqual(t2.details.exceptionsParPhase, { annuaire: 1 }, 'le compte recopié, ni + 1 ni ôté');
  t.aEcritDepuisLeve = new TypeError('essai : aEcritDepuis bogue');
  const t3 = await passer(t, { t: T0 + 6 * H });
  assert.ok(raisons(t3).includes('exception'), JSON.stringify(t3.alert));
  assert.deepEqual(t3.details.exceptionsParPhase, { annuaire: 2 });
});

// ==================================================================================================== R3c-10 (sans code)
test('T20. témoin (3c) sans code (R3c-10 a) en phase 4, un refus rangee-changee sans marque : relance ratée, nonRelies rappelé à la passe suivante (jumeau : P:1321, deja-a-jour)', async () => {
  const { rs, m } = relances365({ refusEcrivain: (e, w) => (e.source_ref === w.rangees[1].source_ref ? { motif: 'rangee-changee', marque: false } : null) });
  const s1 = await passer(m);
  assert.deepEqual(s1.details.corrections.relance?.ratees, [rs[1].matchKey], JSON.stringify(s1.details.issues));
  await passer(m, { t: T0 + 3 * H });
  assert.equal(appels(m, 'nonRelies').length, 1, 'rappelé');
});

test('T20. témoin (3c) sans code (R3c-10 c) corrections.relance à 2 passes ratées dans les détails d’avant, passe débranchée : recopié, mais ni raison relances ni alerte', async () => {
  const m = monde({ enService: false });
  m.details.joueurs365 = { corrections: { sha1: 'x', empreinte: 'x', entrees: 1, refusees: 0, indisponible: false, relance: { empreinte: 'x', passes: 2, ratees: ['2026-12-20-dom-1-ext-1'] } } };
  const s = await passer(m);
  assert.equal(s.details.corrections.relance?.passes, 2, 'TÉMOIN : recopié');
  assert.ok(!raisons(s).includes('relances'));
  assert.equal(s.alert.value, null);
});

test('T88. témoin (3c) sans code (R3c-10 d) erreur reseau à chaque passe, de même illisible : 1, 1, 1 feuille, jamais bornée', async () => {
  for (const nature of ['reseau', 'illisible']) {
    const m = monde({ rangees: [rangee(1)], reponses: () => erreur(nature) });
    const { feuilles, s } = await passes(m, 3);
    assert.deepEqual(feuilles, [1, 1, 1], nature);
    assert.deepEqual(s.details.bornes, {}, nature);
  }
});

test('T88. témoin (3c) sans code (R3c-10 e, Q3) forme, 503, forme, puis une 4e passe : 1, 1, 1, 0 feuille ; bornée à la 3e passe (le 503 ne remet pas le compte à zéro)', async () => {
  const r = rangee(1);
  const tours = [erreur('forme'), erreur('serveur', 503), erreur('forme'), erreur('forme')];
  let i = 0;
  const m = monde({ rangees: [r], reponses: () => tours[i] });
  const feuilles = [];
  const sorties = [];
  for (i = 0; i < 4; i += 1) {
    sorties.push(await passer(m, { t: T0 + 3 * i * H }));
    feuilles.push(m.feuilles.length);
  }
  assert.deepEqual(feuilles, [1, 1, 1, 0]);
  assert.equal(Object.hasOwn(sorties[1].details.bornes, r.matchKey), false, 'pas bornée après le 503');
  assert.equal(sorties[2].details.bornes[r.matchKey]?.motif, 'forme', 'bornée à la 3e passe');
});
