/**
 * joueurs365Rattrapage.test.mjs — lot E2b-4 (consignes e2b/consignes/C-4-E2b-4.md § 5 et C-4-amendement-A.md ; liste R) :
 * le rattrapage des joueurs de 365Scores (la phase 6 de l'étape `joueurs365`, etapes365.js), SANS BASE ; en tête, les
 * corrections n° 1 à 7 et 9 de la 8e relecture (relecture-lot-E2b-3c/synthese-lot-E2b-3c.md § 7), nommées R4a-0.1 à
 * R4a-0.9 (la n° 8 est dans K) ; puis R4a-1 à R4a-6 et R4a-10 ; puis les essais de C-4 § 5 (T92 : sa forme neuve).
 *   sh essais-tmp/e2b4/lancer.sh <sortie.txt> server/test/joueurs365Rattrapage.test.mjs      (depuis …\pistes\p-365)
 * Le monde est celui de joueurs365Etape.test.mjs (P:43-321, recopié : P ne change pas) : un faux client 365Scores qui
 * compte ses `feuille` (par jour UTC, comme le vrai) ; un faux magasin des joueurs qui note chaque appel ; la VRAIE vue
 * d'E2b-2 (rangeeApresRetraitJoueurs365) et la VRAIE marque « retire » de matchStatsDb.js ; les VRAIS creerBudget365 et
 * clientDeLaPasse365. En plus de P : `rattrapage` (deps.rattrapageEnService, posé seulement quand l'essai le dit : T87 lit
 * le défaut) ; `sansCopie` (des rangées que `liste` rend telles quelles : un accès FABRIQUÉ propre à la phase 6, un coup
 * d'envoi qui lève à la lecture, T76 et T99) ; `listeLeve` (la lecture depuis le 30/11 qui lève, R4a-1). La feuille
 * RÉELLE 4732616 (data/fixtures/365, lue seulement), retouchée EN MÉMOIRE (la retouche est dite dans le nom de l'essai) ;
 * l'effectif FotMob est FABRIQUÉ (C-1 § 2). MATCH_STATS_DB vise un chemin absent sous essais-tmp/e2b4, jamais créé ;
 * aucun fichier écrit ; `fetch` lève ; aucune base.
 * Chaque essai commence par son numéro (« T16. … ») : muter.sh le choisit par --test-name-pattern. Les témoins sont rouges
 * au départ par une assertion (RJ en coquille, phase 6 vide, aucune règle neuve) ; les jumeaux et les essais « sans code »
 * sont verts au départ. Une part d'un jumeau qui demande le code neuf est écrite dans son témoin (dit dans son nom).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.join(ICI, '..');
const CODE = path.join(SERVEUR, '..');
const SRC = path.join(SERVEUR, 'src');
const ESSAIS = path.join(CODE, '..', 'essais-tmp', 'e2b4b'); // Lot E2b-4b (C-4-amendement-B § 4) : e2b4 → e2b4b
const ABSENT = path.join(ESSAIS, 'absent-e2b4-rattrapage');
assert.equal(fs.existsSync(ABSENT), false, `${ABSENT} existe déjà`);
process.env.MATCH_STATS_DB = path.join(ABSENT, 'match-stats.db');
globalThis.fetch = async () => {
  throw new Error('joueurs365Rattrapage.test : aucun réseau');
};
const importer = (...p) => import(pathToFileURL(path.join(SRC, ...p)).href);
const E = await importer('data', 'sources365', 'etapes365.js');
const M = await importer('data', 'db', 'matchStatsDb.js');
const J = await importer('data', 'sources365', 'joueurs365.js');
const RJ = await importer('data', 'sources365', 'rattrapageJoueurs365.js');
const SH = await importer('data', 'sourceHealth.js');
const A = await import(pathToFileURL(path.join(CODE, 'ui', 'src', 'utils', 'alerteJoueurs365.js')).href);
const { Erreur365 } = await importer('data', 'sources365', 'client365.js');
const { finDeMatch365 } = await importer('data', 'sources365', 'finsDeMatch.js');
after(() => assert.equal(fs.existsSync(ABSENT), false, 'rien créé au chemin de MATCH_STATS_DB'));

const H = 3_600_000;
const JOUR = 86_400_000;
const T0 = Date.parse('2026-12-22T16:00:00.000Z'); // mardi 22/12/2026, 17 h à Paris (jour UTC 2026-12-22)
const iso = (t) => new Date(t).toISOString();
const copie = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');
const jourDecale = (jour, n) => iso(Date.parse(`${jour}T00:00:00.000Z`) + n * JOUR).slice(0, 10);
const MISE = '2026-12-01';
/** La mise en service au 15/12 : la dette va du 30/11 au 12/12 ; la liste de la phase 3 part du 12/12 (M - 3). */
const MISE_DETTE = '2026-12-15';
/** La mise en service au 05/01/2027 (C-4 § 5, T16) : courant dès le 03/01, liste de la phase 3 depuis le 02/01. */
const MISE_JANVIER = '2027-01-05';
const T_JANVIER = Date.parse('2027-01-06T16:00:00.000Z'); // M + 1, 17 h à Paris
const AUCUN = { paris: [], pronostics: [] };
const CHEMIN = 'C:/essai-e2b4/jamais-lu/corrections-joueurs-365.json'; // lireJson est FABRIQUÉ : rien n'est lu à ce chemin
const CAMPS = ['home', 'away'];
const BUTEUR = 'Buteur (à tout moment)';
/** Un pari à la forme de resumePari (liensParis365.js:128-131) ; `marche` au choix. */
const pari = (id, marche = BUTEUR) => ({ id, jambe: 0, statut: 'pending', marche, choix: 'essai', cote: 2.5, match: 'dom – ext', coupDEnvoi: '2026-12-18T15:00:00.000Z' });
/** Des liens FABRIQUÉS : `parRef` donne, par source_ref, la liste des paris ; les autres : aucun lien. */
const liensDe = (parRef) => (x) => (Object.hasOwn(parRef, x?.source_ref) ? { paris: parRef[x.source_ref], pronostics: [] } : AUCUN);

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
/** FABRIQUÉ : la feuille sans `members` (extraireFeuille365 : panne « forme », motif sans-members). */
const sansMembres = (r) => {
  delete r.game.members;
};
/** FABRIQUÉ (joueurs365.test.mjs:1233-1269, recopiés) : la statistique d'un membre, posée ou baissée. */
const stat = (rep, id, type) => (compo(rep, id)?.stats ?? []).find((s) => s.type === type);
function poserStat(rep, id, type, name, value) {
  const lm = compo(rep, id);
  if (!Array.isArray(lm.stats)) lm.stats = [];
  const s = lm.stats.find((x) => x.type === type);
  if (s) s.value = value;
  else lm.stats.push({ type, name, value });
}
const baisserStat = (rep, id, type) => {
  const s = stat(rep, id, type);
  if (!s) return;
  s.value = String(Number(s.value) - 1);
};
/** FABRIQUÉ : le but de la 9e (ordre 3, home) donné à un autre titulaire de champ home, sa statistique « Goals » posée. */
function butDonneAUnAutre(rep) {
  const b = rep.game.events.find((e) => e.order === 3);
  assert.deepEqual([b?.eventType?.id, b?.gameTime], [1, 9], 'le but de la 9e de 4732616');
  const buteurs = rep.game.events.filter((e) => e.eventType?.id === 1).map((e) => e.playerId);
  const autre = camp(rep, 'home').lineups.members.find((lm) => lm.statusText === 'Starting' && lm.position?.id !== 1 && !buteurs.includes(lm.id))?.id;
  assert.ok(autre, 'un titulaire de champ home qui n’a pas marqué');
  baisserStat(rep, b.playerId, 27);
  b.playerId = autre;
  poserStat(rep, autre, 27, 'Goals', '1');
}
/** FABRIQUÉ : un but de plus (away, 88e, 12643461) : le score publié change (relu : refus score-different). */
function unButDePlus(rep) {
  rep.game.events.push({ competitorId: camp(rep, 'away').id, statusId: 8, stageId: 9, order: 18, num: 18, gameTime: 88, addedTime: 0, gameTimeDisplay: "88'",gameTimeAndStatusDisplayType: 2, playerId: 12643461, isMajor: true, eventType: { id: 1, name: 'Goal', subTypeId: 1, subTypeName: 'Field Goal' } });
  camp(rep, 'away').score += 1;
  const courante = (rep.game.stages ?? []).find((s) => s.id === 1);
  if (courante) courante.awayCompetitorScore += 1;
  const s = stat(rep, 12643461, 27);
  if (s) s.value = String(Number(s.value) + 1);
}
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
function marqueDe(r, { etat = 'ecrit', motif = null, heures = 30, lueLe = iso(T0 - (heures + 1) * H), deroule = null, revision = 1, t = T0 } = {}) {
  const plan = { etat, motif, motifs: motif ? [motif] : [], comptes: { membres: 40, reconnus: 40, nonReconnus: 0, lignes: etat === 'ecrit' ? 30 : 0 }, deroule: deroule ?? { etat: 'absent', sha1: null }, lineups: { etat: 'absent', sha1: null } };
  return J.marqueJoueurs365({ plan, avant: null, le: iso(t - heures * H), lueLe, rangee: complete(r), revision });
}
/** Une rangée écrite, lue `heures` avant `t` (contre-lecture, R98), à extrait rangé (la feuille réelle) ; `avec` : FABRIQUÉ. */
function ecriteAvecExtrait(n, { date = '2026-12-18', heures = 50, t = T0, ...plus } = {}) {
  const r = rangee(n, { date, aExtrait: true, ...plus });
  const marque = marqueDe(r, { heures, lueLe: iso(t - heures * H), t });
  r.marque = JSON.stringify(marque);
  return { r, extrait: extraitDe(reponse(r.gameId), r.matchKey, marque.lue_le) };
}

// ------------------------------------------------------------------------------------------- le monde (P:118-288, recopié)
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
    vueLeve: o.vueLeve ?? null, fusionsLeve: o.fusionsLeve ?? false, lireExtraitLeve: o.lireExtraitLeve ?? false, santeLeve: o.santeLeve ?? false, aEcritDepuisLeve: o.aEcritDepuisLeve ?? false,
    // Lot E2b-4 : la seconde constante (absente : le défaut de joueurs365.js), les rangées rendues sans copie, la liste qui lève.
    rattrapage: o.rattrapage, sansCopie: new Set(o.sansCopie ?? []), listeLeve: o.listeLeve ?? null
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
      if (m.retirerLeve === true) throw new Error('SQLITE_BUSY: database is locked (essai)');
      const b = { retires: 0, inchanges: 0, retirees: 0, gardees: 0, absentes: 0, gardesDeroule: 0, gardesLineups: 0, refus: [] };
      for (const x of rangees) {
        const leve = typeof m.retirerLeve === 'function' ? m.retirerLeve(x, m) : false;
        if (leve) throw leve instanceof Error ? leve : new Error(`SQLITE_BUSY: database is locked (essai, ${x.match_key})`);
        const r = trouver(x.source_ref);
        if (r) r.marque = JSON.stringify(M.marqueRetireJoueurs365({ avant: lireMarque(r.marque), motif: x.motif ?? null, le: opt.maintenant, rangee: complete(r) }));
        b.retires += 1;
        b.retirees += m.lignesRetirees;
        b.gardees += typeof m.gardeesRetrait === 'function' ? Number(m.gardeesRetrait(x, m)) || 0 : m.gardeesRetrait;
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
    vue: (r, marque) => M.rangeeApresRetraitJoueurs365(r, marque),
    liste(opt) {
      note('liste', opt);
      // Lot E2b-4 : `listeLeve` lève à SA lecture (R4a-1) ; `sansCopie` : la rangée elle-même (un accès FABRIQUÉ s'y lit).
      if (m.listeLeve?.(opt, m)) throw new Error(`essai : liste lève (depuis ${opt?.depuis})`);
      return m.rangees.filter((r) => r.date >= opt.depuis).map((r) => (m.sansCopie.has(r.matchKey) ? r : deLaListe(r)));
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
        if (v instanceof Erreur365 && !(Number.isInteger(v.requetes) && v.requetes > 0)) v.requetes = v.sansRequete ? 0 : 1;
        throw v;
      }
      return { gameId, url: `essai/${gameId}`, requetes: 1, donnees: v ?? reponse(gameId) };
    },
    etat: () => ({ jourUtc: jourUtc(), ferme: null }),
    sante: () => {
      if (m.santeLeve) throw new Error('essai : la santé du client lève');
      return m.sante ?? { parJour: Object.fromEntries(Object.entries(m.parJourClient).map(([j, pt]) => [j, { parType: { ...pt } }])), derniereErreur: null };
    }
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
  // Lot E2b-4 (R90) : la seconde, injectée seulement quand l'essai la dit ; sinon la constante de joueurs365.js décide.
  if (o.rattrapage !== undefined) m.deps.rattrapageEnService = () => m.rattrapage;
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
async function passer(m, { t = m.t, liens = true, depense = 0, feuillesLues = 0, liensObjet = null } = {}) {
  m.t = typeof t === 'string' ? Date.parse(t) : t;
  vider(m);
  const budget = E.creerBudget365({ premiere: false, requetesDuJourAuDebut: m.requetesDuJourAuDebut });
  if (depense) budget.noter('feuille', depense);
  for (let i = 0; i < feuillesLues; i += 1) budget.noter('feuille', 0);
  const p = { id: iso(m.t), brut: m.client, budget, client: E.clientDeLaPasse365(m.client, budget), database: { essai: true } };
  // Lot E2b-4b (R4b-1 ; C-4-amendement-B § 4) : `liensObjet`, un p.liens entier (le vrai creerLiensParis365), à la place du faux.
  if (liensObjet) p.liens = liensObjet;
  else if (liens) p.liens = { liensDe: (x) => m.liens(x) };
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
/** P:1298 : trois rangées écrites, à extrait ; le fichier change ; nonRelies les rend toutes. */
const RELIE = [{ athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }];
const CHANGE = () => ({ corrections: { sha1: 'autre', empreinte: 'autre', entrees: 0, refusees: 0, indisponible: false } });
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
/** P:428 : le fichier des corrections de T20 (un athlète, un membre). */
const FICHIER_P428 = [{ athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }, { matchKey: '2026-12-20-dom-1-ext-1', side: 'home', membreId: 66424678, playerId: 'fotmob-99002', raison: 'essai', le: '2026-12-21T10:00:00.000Z' }];
/** FABRIQUÉ (P:1760) : une erreur de la base à la forme de celles de node:sqlite (code ERR_SQLITE_ERROR, errcode, errstr). */
const erreurDeBase = (errcode, message) => Object.assign(new Error(message), { code: 'ERR_SQLITE_ERROR', errcode, errstr: message });
/** FABRIQUÉ : une rangée dont le coup d'envoi lève à la lecture (un accès propre à la phase 6 : la phase 5 ne lit que le courant). */
function kickoffQuiLeve(r) {
  Object.defineProperty(r, 'kickoff', { enumerable: true, configurable: true, get() { throw new TypeError('essai : le coup d’envoi lève à la lecture'); } });
  return r;
}
/** R4a-0.1, R4a-0.7 (comme Q:438-441) : le jour 1 et le jour 10 ; les deux libellés de la puce. */
const JOUR1 = '2026-12-21T10:00:00.000Z';
const JOUR10 = '2026-12-30T10:00:00.000Z';
const T10 = Date.parse(JOUR10);
const NOUVEAU = 'Joueurs 365Scores : nouveau problème';
const LIBELLE = A.LIBELLE_ALERTE_JOUEURS_365;
const bornee = (n, depuis, date = '2026-12-20') => ({ match_key: `${date}-dom-${n}-ext-${n}`, motif: 'forme', source_ref: `365:${4900000 + n}`, depuis });
/** Les blocs E2b-4 d'un texte (marques seules sur leur ligne, la date du code) : le texte sans eux, et leur nombre. */
const MARQUE_E2B4 = /^\s*\/\/ \[Lot E2b-4 \(\d{2}\/\d{2}\/\d{4}\) : ajout, (début|fin)\]\s*$/;
function sansBlocsE2b4(texte) {
  const garde = [];
  let dedans = false;
  let blocs = 0;
  for (const l of texte.split('\n')) {
    const x = MARQUE_E2B4.exec(l);
    if (x && x[1] === 'début') {
      assert.equal(dedans, false, 'début E2b-4 dans un bloc déjà ouvert');
      dedans = true;
      continue;
    }
    if (x && x[1] === 'fin') {
      assert.equal(dedans, true, 'fin E2b-4 sans début');
      dedans = false;
      blocs += 1;
      continue;
    }
    if (!dedans) garde.push(l);
  }
  assert.equal(dedans, false, 'bloc E2b-4 jamais fermé');
  return { hors: garde.join('\n'), blocs };
}
const lireSrc = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');
const DEPART_E = '0298a8898f56fee3e1a25d6d038ecfb867648da0'; // sha1-depart-e2b4.txt : etapes365.js d'entrée
const DEPART_AJ = 'b26e57a32d0d04ec710819f1192fa917bd35c2b5'; // sha1-depart-e2b4.txt : alerteJoueurs365.js d'entrée
/** Q:227 : la regex de T-X9 (l'ancien module des joueurs). */
const TX9 = /['"`][./]*(data\/)?joueurs\/(reglagesJoueurs|formulesDesJoueurs|joueursAuJourJ|lectureDesJoueurs|reglementJoueurs|comptesDesJoueurs|bancDesJoueurs|joueursEnfant|noteDesJoueurs)/;
/** Q:273 et Q:369 : ce qu'une phrase dit de faire ; les mots d'avant qui ne sont plus dits. */
const QUOI_FAIRE = /rien à faire|à la main|le signaler|à la séance de branchement/;
const MOTS_D_AVANT = /\blève\b|santé du client|révision des joueurs|tant qu’il l’est/;

// ==================================================================================================== R4a-0.1 à R4a-0.9
// Les corrections n° 1 à 7 et 9 de la 8e relecture (synthese-lot-E2b-3c.md § 7), EN TÊTE du lot : témoins rouges au départ
// par une assertion, jumeaux verts ; la n° 9 est « sans code » (verte au départ, rougie par son mutant), sauf son 8e cas
// de T76 (la phase 6 qui lève), rouge tant que la phase 6 est vide. Mutants : essais-tmp/e2b4/mutants-e2b4-etape.json, -alerte.

// ---------------------------------------------------------------------------------------------- R4a-0.1 (n° 1, l'important)
/** Six matchs mis de côté le jour 1, un 7e le jour 10 ; la raison mis-de-cote datée du jour 1. */
const septBornes = () => ({ depuis: JOUR1, raisons: ['mis-de-cote'], raisonsDepuis: { 'mis-de-cote': JOUR1 }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [...[1, 2, 3, 4, 5, 6].map((n) => bornee(n, JOUR1)), bornee(7, JOUR10, '2026-12-27')], updatedAt: JOUR10 });
/** Six bornes d'avant (sorte refus : jamais sorties par R4a-2), posées le jour 1, et leurs rangées du 20/12. */
function sixBornesDAvant() {
  const six = [1, 2, 3, 4, 5, 6].map((n) => rangee(n));
  const avant = { alerteDepuis: JOUR1, raisonsDepuis: { 'mis-de-cote': JOUR1 }, bornes: Object.fromEntries(six.map((r) => [r.matchKey, { sorte: 'refus', motif: 'rangee-changee', depuis: JOUR1, source_ref: r.source_ref, revision: J.REVISION_JOUEURS_365 }])) };
  return { six, avant };
}

test('T82. témoin (4a) (R4a-0.1) A : six matchs mis de côté le jour 1, un 7e le jour 10, la raison datée du jour 1 : le jour 10, « nouveau problème » (un match mis de côté depuis moins de 24 h) ; 25 h après : le libellé d’avant', () => {
  const v = septBornes();
  assert.equal(A.libelleAlerteJoueurs365(v, T10 + H), NOUVEAU, 'le 7e, mis de côté il y a 1 h');
  assert.equal(A.libelleAlerteJoueurs365(v, T10 + 25 * H), LIBELLE, '25 h après : le libellé d’avant');
});

test('T82. témoin (4a) (R4a-0.1) E : six bornes d’avant (jour 1), un 7e match sans members borné le jour 10 : value.misDeCote le met en tête (le plus récent d’abord), le texte le nomme, le libellé dit « nouveau problème »', async () => {
  const { six, avant } = sixBornesDAvant();
  const septieme = rangee(7, { date: '2026-12-27' });
  const m = monde({ rangees: [...six, septieme], reponses: (g) => (g === septieme.gameId ? reponse(g, sansMembres) : undefined) });
  m.details.joueurs365 = copie(avant);
  const { feuilles, s } = await passes(m, 2, T10);
  assert.deepEqual(feuilles, [1, 1], 'TÉMOIN : le 7e demandé deux fois, les six bornés jamais');
  assert.equal(s.alert.value?.misDeCote?.length, 7, 'TÉMOIN : sept matchs mis de côté');
  assert.equal(s.alert.value.raisonsDepuis['mis-de-cote'], JOUR1, 'TÉMOIN : la raison, datée du jour 1, recopiée');
  assert.equal(s.alert.value.misDeCote[0].match_key, septieme.matchKey, 'le plus récent en tête');
  assert.deepEqual(s.alert.value.misDeCote.slice(1).map((x) => x.match_key), six.map((r) => r.matchKey), 'puis les six, dans leur ordre');
  assert.match(A.texteAlerteJoueurs365(s.alert.value), /dom 7 ext 7 du 27\/12, depuis le 30\/12/);
  assert.equal(A.libelleAlerteJoueurs365(s.alert.value, T10 + 4 * H), NOUVEAU);
});

test('T82. jumeau (4a) (R4a-0.1) les six bornes d’avant seules, le jour 10 : l’ordre d’avant (1 à 6), le libellé d’avant ; A : les six du jour 1, sans le 7e : le libellé d’avant', async () => {
  const { six, avant } = sixBornesDAvant();
  const m = monde({ rangees: six });
  m.details.joueurs365 = copie(avant);
  const s = await passer(m, { t: T10 });
  assert.equal(m.feuilles.length, 0);
  assert.deepEqual(s.alert.value.misDeCote.map((x) => x.match_key), six.map((r) => r.matchKey));
  assert.equal(A.libelleAlerteJoueurs365(s.alert.value, T10 + H), LIBELLE);
  const v = septBornes();
  assert.equal(A.libelleAlerteJoueurs365({ ...v, misDeCote: v.misDeCote.slice(0, 6) }, T10 + H), LIBELLE);
});

test('T82. jumeau (4a) (R4a-0.1) temps c, pour un mutant survivant : le 7e mis de côté il y a 24 h tout juste : le libellé d’avant ; il y a 23 h 59 : « nouveau problème »', () => {
  const v = septBornes();
  assert.equal(A.libelleAlerteJoueurs365(v, T10 + 24 * H), LIBELLE, '24 h tout juste');
  assert.equal(A.libelleAlerteJoueurs365(v, T10 + 24 * H - 60_000), NOUVEAU, '23 h 59');
});

// ---------------------------------------------------------------------------------------------- R4a-0.2 (n° 2)
/** Une rangée du courant à extrait (refaite en phase 3) et une de dette (10/12), mise en service au 15/12, seconde vraie. */
function magasinEtDette(ecrireLeve) {
  const c = rangee(1, { aExtrait: true });
  const d = rangee(2, { date: '2026-12-10' });
  const m = monde({ rangees: [c, d], extraits: { [c.matchKey]: extraitDe(reponse(c.gameId), c.matchKey) }, miseEnService: MISE_DETTE, rattrapage: true, ecrireLeve });
  m.details.joueurs365 = { nuit: { jour: '2026-12-21', le: '2026-12-21T00:44:00.000Z', effaces: 0, gardes: 0 } };
  return { c, d, m };
}

test('T90. témoin (4a) (R4a-0.2) seconde vraie, l’écrivain lève errcode 13 (disque plein) en phase 3 : arrêt magasin vu de toute l’étape, aucune feuille (ni courant ni dette), purger jamais appelé, nuit inchangée ; la phase 3 saine (part du jumeau, code neuf) : la dette demandée', async () => {
  const { m } = magasinEtDette(() => erreurDeBase(13, 'database or disk is full'));
  const s = await passer(m);
  assert.equal(s.details.courant.arret?.raison, 'magasin', 'TÉMOIN : arrêt magasin');
  assert.deepEqual(m.feuilles, [], '0 requête');
  assert.equal(appels(m, 'purger').length, 0, 'la purge sautée après un arrêt du magasin');
  assert.deepEqual(s.details.nuit, { jour: '2026-12-21', le: '2026-12-21T00:44:00.000Z', effaces: 0, gardes: 0 }, 'nuit inchangée');
  const sain = magasinEtDette(null);
  await passer(sain.m);
  assert.deepEqual(sain.m.feuilles, [sain.d.gameId], 'phase 3 saine : la dette demandée');
});

test('T90. jumeau (4a) (R4a-0.2) le même monde, la phase 3 saine : purger appelé une fois, la nuit du 22/12, la phase du rattrapage chronométrée', async () => {
  const { c, m } = magasinEtDette(null);
  const s = await passer(m);
  assert.equal(lireMarque(c.marque)?.etat, 'ecrit', 'refait depuis son extrait');
  assert.equal(appels(m, 'purger').length, 1);
  assert.equal(s.details.nuit?.jour, '2026-12-22');
  assert.equal(typeof s.details.durees.rattrapage, 'number');
});

// ---------------------------------------------------------------------------------------------- R4a-0.3 (n° 3)
/** R4a-0.3 : une panne de la base, son texte (celui de SQLite) et son mot simple, selon l'octet bas de errcode. */
const PANNES_DE_LA_BASE = [[13, 'database or disk is full', 'disque plein'], [10, 'disk I/O error', 'erreur du disque'], [266, 'disk I/O error', 'erreur du disque'], [8, 'attempt to write a readonly database', 'base en lecture seule'], [11, 'database disk image is malformed', 'base abîmée']];

test('T90. témoin (4a) (R4a-0.3) l’arrêt du magasin dit sa cause : courant.arret.detail = le texte de l’erreur ; au résumé, un mot simple selon l’octet bas (13 disque plein, 10 erreur du disque, 8 base en lecture seule, 11 base abîmée), en phase 5, en phase 3 (depuis l’extrait) et en phase 4 (relance) ; le verrou : son texte au détail', async () => {
  for (const [errcode, message, mot] of PANNES_DE_LA_BASE) {
    const m = monde({ rangees: trois(), ecrireLeve: () => erreurDeBase(errcode, message) });
    const s = await passer(m);
    assert.equal(s.details.courant.arret?.raison, 'magasin', `TÉMOIN ${errcode} : arrêt magasin`);
    assert.ok(s.summary.includes(`arrêt : magasin des matchs en panne (${mot})`), `${errcode} : ${s.summary}`);
    assert.ok(String(s.details.courant.arret?.detail ?? '').includes(message), `${errcode} : ${JSON.stringify(s.details.courant.arret)}`);
  }
  const r = rangee(1, { aExtrait: true });
  const m3 = monde({ rangees: [r], extraits: { [r.matchKey]: extraitDe(reponse(r.gameId), r.matchKey) }, ecrireLeve: () => erreurDeBase(13, 'database or disk is full') });
  const s3 = await passer(m3);
  assert.deepEqual([m3.feuilles.length, appels(m3, 'lireExtrait').length, s3.details.courant.arret?.raison], [0, 1, 'magasin'], 'TÉMOIN : phase 3, depuis l’extrait');
  assert.ok(s3.summary.includes('arrêt : magasin des matchs en panne (disque plein)'), s3.summary);
  assert.ok(String(s3.details.courant.arret?.detail ?? '').includes('database or disk is full'), 'phase 3 : le texte au détail');
  const { m: m4 } = relances365({ ecrireLeve: (e, w) => (e.source_ref === w.rangees[0].source_ref ? erreurDeBase(13, 'database or disk is full') : false) });
  const s4 = await passer(m4);
  assert.equal(s4.details.courant.arret?.raison, 'magasin', 'TÉMOIN : phase 4, arrêt magasin');
  assert.ok(s4.summary.includes('arrêt : magasin des matchs en panne (disque plein)'), s4.summary);
  assert.ok(String(s4.details.courant.arret?.detail ?? '').includes('database or disk is full'), 'phase 4 : le texte au détail');
  const v = monde({ rangees: trois(), ecrireLeve: () => new Error('SQLITE_BUSY: database is locked (essai)') });
  const sv = await passer(v);
  assert.match(String(sv.details.courant.arret?.detail ?? ''), /database is locked/, 'le verrou : son texte au détail');
});

test('T90. jumeau (4a) (R4a-0.3) un verrou à l’écrivain (database is locked) : le résumé d’aujourd’hui, « arrêt : magasin des matchs en panne » sans cause entre parenthèses', async () => {
  const m = monde({ rangees: trois(), ecrireLeve: () => new Error('SQLITE_BUSY: database is locked (essai)') });
  const s = await passer(m);
  assert.equal(s.details.courant.arret?.raison, 'magasin');
  assert.match(s.summary, /arrêt : magasin des matchs en panne[,.]/);
});

// ---------------------------------------------------------------------------------------------- R4a-0.4 (n° 4)
/** Une entrée de forme inconnue : raison corrections-refusees, donc une valeur d'alerte. */
const UNE_REFUSEE = [{ foo: 'x' }];

test('T88. témoin (4a) (R4a-0.4) l’écrivain lève errcode 13 (puis un verrou) en phase 5, avec une autre raison (une ligne refusée du fichier) : value.enPanne 0, details.enPanne vide (une panne de la base n’est pas un match en panne)', async () => {
  for (const leve of [() => erreurDeBase(13, 'database or disk is full'), () => new Error('SQLITE_BUSY: database is locked (essai)')]) {
    const m = monde({ rangees: [rangee(1)], corrections: UNE_REFUSEE, ecrireLeve: leve });
    const s = await passer(m);
    assert.ok(raisons(s).includes('corrections-refusees'), `TÉMOIN : une valeur d’alerte ${JSON.stringify(s.alert)}`);
    assert.equal(s.details.courant.arret?.raison, 'magasin', 'TÉMOIN : arrêt magasin');
    assert.equal(s.alert.value.enPanne, 0);
    assert.deepEqual(s.details.enPanne, []);
  }
});

test('T88. jumeau (4a) (R4a-0.4) une panne de 365Scores (503), avec la même autre raison : value.enPanne 1, details.enPanne la nomme', async () => {
  const r = rangee(1);
  const m = monde({ rangees: [r], corrections: UNE_REFUSEE, reponses: () => erreur('serveur', 503) });
  const s = await passer(m);
  assert.ok(raisons(s).includes('corrections-refusees'));
  assert.equal(s.alert.value.enPanne, 1);
  assert.deepEqual(s.details.enPanne, [r.source_ref]);
});

// ---------------------------------------------------------------------------------------------- R4a-0.5 et R4a-0.6 (n° 5, 6)
test('T25. témoin (4a) (R4a-0.5) un 429 (arrêt du jour jusqu’à 23 h UTC), puis, l’arrêt fini, un 403 : raisonsDepuis.refus à la date du 403 ; 25 h après le 429, « nouveau problème »', async () => {
  let statut = 429;
  const m = monde({ rangees: trois(), reponses: () => (statut === 429 ? erreur('limite', 429) : erreur('acces-refuse', 403)) });
  const s1 = await passer(m);
  assert.equal(s1.alert.value?.raisonsDepuis?.refus, iso(T0), 'TÉMOIN : le 429');
  statut = 403;
  const s2 = await passer(m, { t: T0 + 9 * H });
  assert.equal(m.feuilles.length, 1, 'TÉMOIN : l’arrêt du 429 fini (T0 + 7 h), le 403 lu');
  assert.equal(s2.alert.value?.refus?.nature, 'acces-refuse', 'TÉMOIN : le refus neuf');
  assert.equal(s2.alert.value.raisonsDepuis.refus, iso(T0 + 9 * H), 'la date du 403');
  assert.equal(A.libelleAlerteJoueurs365(s2.alert.value, T0 + 25 * H), NOUVEAU);
});

test('T25. jumeau (4a) (R4a-0.5) un 429, puis, l’arrêt fini, un 429 encore : raisonsDepuis.refus gardé (la date du 1er)', async () => {
  const m = monde({ rangees: trois(), reponses: () => erreur('limite', 429) });
  await passer(m);
  const s2 = await passer(m, { t: T0 + 9 * H });
  assert.equal(m.feuilles.length, 1);
  assert.equal(s2.alert.value.refus.nature, 'limite');
  assert.equal(s2.alert.value.raisonsDepuis.refus, iso(T0));
});

test('T25. témoin (4a) (R4a-0.6) un 429 ; une passe sous l’arrêt sans match de 48 h à lire (pas de raison refus) ; puis, l’arrêt du 429 courant encore, des matchs à lire : raisonsDepuis.refus à la date du 429', async () => {
  const rs = trois();
  const m = monde({ rangees: rs, reponses: () => erreur('limite', 429) });
  await passer(m);
  m.rangees = [];
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(s2.details.courant.arret?.raison, 'arret-du-jour', 'TÉMOIN : sous l’arrêt');
  assert.ok(!raisons(s2).includes('refus'), 'TÉMOIN : aucun match à lire, pas de raison refus');
  m.rangees = rs;
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.equal(s3.details.courant.arret?.raison, 'arret-du-jour', 'TÉMOIN : l’arrêt du 429 court encore (jusqu’à T0 + 7 h)');
  assert.ok(raisons(s3).includes('refus'), 'TÉMOIN : la raison refus');
  assert.equal(s3.alert.value.raisonsDepuis.refus, iso(T0), 'la date du 429, gardée pendant l’arrêt du jour');
});

test('T25. jumeau (4a) (R4a-0.6) un 429 ; l’arrêt fini, les feuilles lues et écrites (plus de raison refus) ; un match neuf refusé en 429 : la date du neuf', async () => {
  const rs = trois();
  const q = rangee(4);
  const m = monde({ rangees: rs, reponses: (g, w) => (w.t === T0 || g === q.gameId ? erreur('limite', 429) : undefined) });
  await passer(m);
  const s2 = await passer(m, { t: T0 + 9 * H });
  assert.deepEqual(m.feuilles, rs.map((r) => r.gameId), 'l’arrêt fini : les trois lues');
  assert.ok(!raisons(s2).includes('refus'));
  m.rangees.push(q);
  const s3 = await passer(m, { t: T0 + 12 * H });
  assert.deepEqual(m.feuilles, [q.gameId]);
  assert.equal(s3.alert.value.raisonsDepuis.refus, iso(T0 + 12 * H));
});

// ---------------------------------------------------------------------------------------------- R4a-0.7 (n° 7)
test('T82. témoin (4a) (R4a-0.7) une date de raison dans le futur (30 jours) : le libellé d’avant, jamais « nouveau problème » ; de même un match mis de côté daté du futur', () => {
  const futur = iso(T10 + 30 * JOUR);
  const v = { depuis: JOUR1, raisons: ['mis-de-cote'], raisonsDepuis: { 'mis-de-cote': futur }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [bornee(1, JOUR1)], updatedAt: JOUR10 };
  assert.equal(A.libelleAlerteJoueurs365(v, T10), LIBELLE, 'une raison du futur');
  assert.equal(A.libelleAlerteJoueurs365({ ...v, raisonsDepuis: { 'mis-de-cote': JOUR1 }, misDeCote: [bornee(1, futur)] }, T10), LIBELLE, 'un match mis de côté du futur');
});

test('T82. jumeau (4a) (R4a-0.7) la raison posée il y a 24 h tout juste : le libellé d’avant ; il y a 23 h, ou à l’instant : « nouveau problème »', () => {
  const v = (heures) => ({ depuis: JOUR1, raisons: ['mis-de-cote'], raisonsDepuis: { 'mis-de-cote': iso(T10 - heures * H) }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [bornee(1, JOUR1)], updatedAt: JOUR10 });
  assert.equal(A.libelleAlerteJoueurs365(v(24), T10), LIBELLE);
  assert.equal(A.libelleAlerteJoueurs365(v(23), T10), NOUVEAU);
  assert.equal(A.libelleAlerteJoueurs365(v(0), T10), NOUVEAU);
});

// ---------------------------------------------------------------------------------------------- R4a-0.9 (n° 9)
test('T101. témoin (4a) sans code (R4a-0.9 a) deux passes arrêtées (dernier arrêt grave magasin), puis une passe sous l’arrêt du jour, sans requête : passesArretees gardé à 2, raison arret (R3c-8 : seule une phase 5 allée au bout remet à 0)', async () => {
  const m = monde({ rangees: trois() });
  m.details.joueurs365 = { passesArretees: 2, dernierArretGrave: 'magasin', arretDuJour: { jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - H), jusqua: iso(T0 + 5 * H) } };
  const s = await passer(m);
  assert.equal(s.details.courant.arret?.raison, 'arret-du-jour', 'TÉMOIN : sous l’arrêt du jour');
  assert.equal(s.details.courant.requetes, 0);
  assert.equal(s.details.passesArretees, 2);
  assert.equal(s.details.dernierArretGrave, 'magasin');
  assert.ok(raisons(s).includes('arret'), JSON.stringify(s.alert));
});

test('T88. témoin (4a) sans code (R4a-0.9 b) refusée rangee-changee sans marque (suivie), puis refusée joueurs-deja-la avec marque : hors de suivis et de bornes', async () => {
  const r = rangee(1);
  let tour = 0;
  const m = monde({ rangees: [r], refusEcrivain: () => (tour === 0 ? { motif: 'rangee-changee', marque: false } : { motif: 'joueurs-deja-la', marque: true }) });
  const s1 = await passer(m);
  assert.equal(s1.details.suivis[r.matchKey]?.motif, 'rangee-changee', 'TÉMOIN : suivie');
  tour = 1;
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(s2.details.dejaLa, 1, 'TÉMOIN : joueurs-deja-la');
  assert.equal(Object.hasOwn(s2.details.suivis, r.matchKey), false);
  assert.equal(Object.hasOwn(s2.details.bornes, r.matchKey), false);
});

test('T76. témoin (4a) (R4a-0.9 c) la phase 6 qui lève (FABRIQUÉ : deux rangées de dette du même jour, le coup d’envoi de l’une lève à la lecture) : exceptions { rattrapage } seule, « exception (rattrapage des anciens matchs) » au résumé, jamais « rattrapage » seul', async () => {
  const d1 = rangee(1, { date: '2026-12-10' });
  const d2 = kickoffQuiLeve(rangee(2, { date: '2026-12-10' }));
  const m = monde({ rangees: [d1, d2], miseEnService: MISE_DETTE, rattrapage: true, sansCopie: [d2.matchKey] });
  const s = await passer(m);
  assert.deepEqual(Object.keys(s.details.exceptions ?? {}), ['rattrapage']);
  assert.ok(s.summary.includes('exception (rattrapage des anciens matchs)'), s.summary);
  assert.doesNotMatch(s.summary, /exception \(rattrapage[,)]/);
});

// ==================================================================================================== R4a-1 à R4a-6, R4a-10
// C-4-amendement-A § 2 : témoins rouges au départ par une assertion (départ : bornes de la dette effacées, une borne
// jamais sortie, `refus` jamais borné, relance sans extrait jamais ratée, deux motifs différents jamais bornés, aucune
// requête de dette) ; jumeaux verts. Mutants : essais-tmp/e2b4/mutants-e2b4-etape.json.

// ---------------------------------------------------------------------------------------------- R4a-1
/** R4a-1 : une borne et un suivi d'avant FABRIQUÉS (sans-marque, forme), pour la rangée `d`. */
const borneEtSuivi = (d, t, revision = J.REVISION_JOUEURS_365) => ({
  bornes: { [d.matchKey]: { sorte: 'sans-marque', motif: 'forme', depuis: iso(t - 6 * H), source_ref: d.source_ref, revision } },
  suivis: { [d.matchKey]: { sorte: 'sans-marque', motif: 'forme', n: 2, source_ref: d.source_ref, revision } }
});

test('T16. témoin (4a) (R4a-1) seconde vraie, mise en service au 05/01/2027, le 06/01 : la borne et le suivi d’avant d’une rangée de dette (15/12, sans-marque, révision du jour) gardés, 0 feuille ; une rangée de dette sans members : 1, 1, puis 0 feuille ; la lecture depuis le 30/11 qui lève (part du jumeau, code neuf) : exceptions.extraits, bornes d’avant égales, 0 feuille', async () => {
  const d = rangee(1, { date: '2026-12-15' });
  const m = monde({ rangees: [d], miseEnService: MISE_JANVIER, rattrapage: true });
  m.details.joueurs365 = borneEtSuivi(d, T_JANVIER);
  const s = await passer(m, { t: T_JANVIER });
  assert.deepEqual(s.details.bornes[d.matchKey], borneEtSuivi(d, T_JANVIER).bornes[d.matchKey], 'la borne d’avant gardée');
  assert.deepEqual(s.details.suivis[d.matchKey], borneEtSuivi(d, T_JANVIER).suivis[d.matchKey], 'le suivi d’avant gardé');
  assert.equal(m.feuilles.length, 0, 'bornée depuis 6 h : pas demandée');
  const e = rangee(2, { date: '2026-12-15' });
  const w = monde({ rangees: [e], miseEnService: MISE_JANVIER, rattrapage: true, reponses: (g) => reponse(g, sansMembres) });
  const { feuilles } = await passes(w, 3, T_JANVIER);
  assert.deepEqual(feuilles, [1, 1, 0], 'la dette sans members : bornée à la 2e passe');
  const l = monde({ rangees: [d], miseEnService: MISE_JANVIER, rattrapage: true, listeLeve: (opt) => opt?.depuis === J.DEBUT_JOUEURS_365 });
  l.details.joueurs365 = borneEtSuivi(d, T_JANVIER);
  const sl = await passer(l, { t: T_JANVIER });
  assert.match(sl.details.exceptions?.extraits ?? '', /liste lève/, 'la phase 3 lève');
  assert.deepEqual(sl.details.bornes, borneEtSuivi(d, T_JANVIER).bornes, 'bornes d’avant égales');
  assert.equal(l.feuilles.length, 0, 'phases 5 et 6 sans requête');
});

test('T16. jumeau (4a) (R4a-1) les mêmes borne et suivi d’avant, effacés : seconde fausse (et aucune liste depuis le 30/11), rangée écrite depuis, autre révision, le 29/01 (dette-close)', async () => {
  const cas = [
    ['seconde fausse', false, (r) => r, T_JANVIER, J.REVISION_JOUEURS_365],
    ['écrite depuis', true, (r) => Object.assign(r, { marque: JSON.stringify(marqueDe(r)) }), T_JANVIER, J.REVISION_JOUEURS_365],
    ['autre révision', true, (r) => r, T_JANVIER, 0],
    ['dette-close', true, (r) => r, Date.parse('2027-01-29T10:00:00.000Z'), J.REVISION_JOUEURS_365]
  ];
  for (const [nom, seconde, faire, t, revision] of cas) {
    const d = faire(rangee(1, { date: '2026-12-15' }));
    const m = monde({ rangees: [d], miseEnService: MISE_JANVIER, rattrapage: seconde });
    m.details.joueurs365 = borneEtSuivi(d, t, revision);
    const s = await passer(m, { t });
    assert.deepEqual([s.details.bornes, s.details.suivis], [{}, {}], nom);
    if (nom !== 'autre révision') assert.equal(m.feuilles.length, 0, nom);
    if (!seconde) assert.ok(!appels(m, 'liste').some(([x]) => x?.depuis === J.DEBUT_JOUEURS_365), 'seconde fausse : aucune lecture depuis le 30/11');
  }
});

// ---------------------------------------------------------------------------------------------- R4a-2
test('T92. témoin (4a) (R4a-2) FABRIQUÉ (la feuille sans members, à chaque passe ; monde de P:1172) : 1, 1, 0 ; 24 h après la borne : 1, reposée (depuis neuf), une sortie ; 3 h après : 0 ; 24 h après le depuis neuf : 1, deux sorties ; puis jamais ; la feuille réelle à la sortie (part du jumeau, code neuf) : écrite, hors de bornes, suivis et sortiesDeBorne', async () => {
  const r = rangee(1);
  const m = monde({ rangees: [r], reponses: (g) => reponse(g, sansMembres) });
  const { feuilles, s } = await passes(m, 3);
  assert.deepEqual(feuilles, [1, 1, 0], 'TÉMOIN : bornée à la 2e passe');
  assert.equal(s.details.bornes[r.matchKey]?.depuis, iso(T0 + 3 * H), 'TÉMOIN : la borne de la 2e passe');
  const suite = [];
  for (const t of [T0 + 27 * H, T0 + 30 * H, T0 + 51 * H, T0 + 75 * H, T0 + 99 * H]) {
    const x = await passer(m, { t });
    suite.push([m.feuilles.length, x.details.bornes[r.matchKey]?.depuis ?? null, x.details.sortiesDeBorne?.[r.matchKey]?.n ?? 0]);
  }
  assert.deepEqual(suite, [[1, iso(T0 + 27 * H), 1], [0, iso(T0 + 27 * H), 1], [1, iso(T0 + 51 * H), 2], [0, iso(T0 + 51 * H), 2], [0, iso(T0 + 51 * H), 2]]);
  const q = rangee(2);
  const w = monde({ rangees: [q], reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : undefined) });
  await passes(w, 3);
  const sw = await passer(w, { t: T0 + 27 * H });
  assert.deepEqual(w.feuilles, [q.gameId], 'la sortie : demandée');
  assert.equal(lireMarque(q.marque)?.etat, 'ecrit', 'la feuille réelle : écrite');
  assert.deepEqual([Object.hasOwn(sw.details.bornes, q.matchKey), Object.hasOwn(sw.details.suivis, q.matchKey), Object.hasOwn(sw.details.sortiesDeBorne ?? {}, q.matchKey)], [false, false, false]);
});

test('T92. jumeau (4a) (R4a-2) 23 h 59 après la borne : 0 ; sorte ecrivain (monde de P:1129) : jamais ; arrêt du jour à + 24 h : borne égale, 0 feuille, aucune sortie', async () => {
  const r = rangee(1);
  const m = monde({ rangees: [r], reponses: (g) => reponse(g, sansMembres) });
  await passes(m, 3);
  await passer(m, { t: T0 + 27 * H - 60_000 });
  assert.equal(m.feuilles.length, 0, '23 h 59 après la borne');
  const e = rangee(1);
  e.marque = JSON.stringify(marqueDe(e, { etat: 'vide', motif: 'fin-non-sure', heures: 30 }));
  const me = monde({ rangees: [e], ecrireLeve: () => true });
  const { feuilles, s } = await passes(me, 3);
  assert.deepEqual(feuilles, [1, 1, 0]);
  assert.equal(s.details.bornes[e.matchKey]?.sorte, 'ecrivain');
  for (const t of [T0 + 30 * H, T0 + 54 * H]) {
    await passer(me, { t });
    assert.equal(me.feuilles.length, 0, `sorte ecrivain : jamais (${iso(t)})`);
  }
  const q = rangee(3);
  const a = monde({ rangees: [q], reponses: (g) => reponse(g, sansMembres) });
  await passes(a, 3);
  const bornesAvant = copie(a.details.joueurs365.bornes);
  a.details.joueurs365.arretDuJour = { jour: '2026-12-23', nature: 'limite', statut: 429, le: iso(T0 + 26 * H), jusqua: iso(T0 + 31 * H) };
  const sa = await passer(a, { t: T0 + 27 * H });
  assert.equal(sa.details.courant.arret?.raison, 'arret-du-jour');
  assert.equal(a.feuilles.length, 0);
  assert.deepEqual(sa.details.bornes, bornesAvant);
  assert.equal(Object.hasOwn(sa.details.sortiesDeBorne ?? {}, q.matchKey), false);
});

test('T92. témoin (4a) (R4a-2) temps c, pour un mutant survivant : une 1re sortie ratée (sans members), puis la feuille réelle à la 2e sortie : écrite, hors de bornes, suivis et sortiesDeBorne (la sortie comptée effacée)', async () => {
  const q = rangee(2);
  const w = monde({ rangees: [q], reponses: (g, x) => (x.t < T0 + 51 * H ? reponse(g, sansMembres) : undefined) });
  await passes(w, 3);
  const s1 = await passer(w, { t: T0 + 27 * H });
  assert.equal(s1.details.sortiesDeBorne?.[q.matchKey]?.n, 1, 'TÉMOIN : une sortie comptée');
  const s2 = await passer(w, { t: T0 + 51 * H });
  assert.deepEqual(w.feuilles, [q.gameId], 'la 2e sortie : demandée');
  assert.equal(lireMarque(q.marque)?.etat, 'ecrit', 'la feuille réelle : écrite');
  assert.deepEqual([Object.hasOwn(s2.details.bornes, q.matchKey), Object.hasOwn(s2.details.suivis, q.matchKey), Object.hasOwn(s2.details.sortiesDeBorne ?? {}, q.matchKey)], [false, false, false]);
});

// Lot E2b-4b (R4b-4 ; C-4-amendement-B § 1 et R4b-4) : la forme neuve de l'essai d'ici (R:807 au départ), que R4b-4
// contredit : un 503 ne tient pas au match, il ne compte plus de sortie. Seconde fausse injectée.
test('T92. témoin (4b) (R4b-4) forme neuve de R:807 (T92 (4a) temps c, R4a-2) : un 503 à la sortie (une panne qui ne tient pas au match) : la borne égale (depuis T0 + 3 h), 0 sortie ; 3 h après : 1 feuille', async () => {
  const q = rangee(4);
  const w = monde({ rangees: [q], rattrapage: false, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : erreur('serveur', 503)) });
  await passes(w, 3);
  assert.equal(w.details.joueurs365.bornes[q.matchKey]?.depuis, iso(T0 + 3 * H), 'TÉMOIN : la borne posée à T0 + 3 h');
  const s1 = await passer(w, { t: T0 + 27 * H });
  assert.deepEqual(w.feuilles, [q.gameId], 'TÉMOIN : la sortie demandée');
  assert.deepEqual([s1.details.bornes[q.matchKey]?.depuis, s1.details.sortiesDeBorne?.[q.matchKey]?.n ?? 0], [iso(T0 + 3 * H), 0]);
  await passer(w, { t: T0 + 30 * H });
  assert.equal(w.feuilles.length, 1, '3 h après : 1 feuille');
});

// ---------------------------------------------------------------------------------------------- R4a-3
/** Cinq rangées : 404 partout jusqu'à `fin404` (exclue), puis la feuille réelle ; `encore` : 404 de nouveau dès `encore`. */
function cinqEn404(fin404, encore = Infinity) {
  const rs = [1, 2, 3, 4, 5].map((n) => rangee(n));
  const m = monde({ rangees: rs, reponses: (g, w) => (w.t < fin404 || w.t >= encore ? erreur('introuvable', 404) : undefined) });
  return { rs, m };
}

test('T108. témoin (4a) (R4a-3) cinq rangées, 404 partout aux passes 1 à 3 : les deux premières bornées à la 3e (arrêt pannes) ; passe 4, feuilles réelles : elles 0, les trois autres écrites (passe saine) ; passe 5 : les deux écrites, bornes vide ; toujours 404 à la passe 5 : reposées, une sortie chacune', async () => {
  const { rs, m } = cinqEn404(T0 + 9 * H);
  const { ids, s } = await passes(m, 3);
  assert.deepEqual(ids, [[0, 1], [2, 3], [0, 1]].map((x) => x.map((i) => rs[i].gameId)), 'TÉMOIN : deux par passe, les pannes d’avant en fin de file');
  assert.equal(s.details.courant.arret?.raison, 'pannes', 'TÉMOIN : arrêt pannes');
  assert.deepEqual(Object.keys(s.details.bornes).sort(), [rs[0].matchKey, rs[1].matchKey].sort(), 'TÉMOIN : les deux premières bornées à la 3e');
  const s4 = await passer(m, { t: T0 + 9 * H });
  assert.deepEqual(m.feuilles, [2, 3, 4].map((i) => rs[i].gameId), 'TÉMOIN : passe 4, les trois autres');
  assert.equal(s4.details.courant.arret, null, 'TÉMOIN : passe 4 sans arrêt');
  const s5 = await passer(m, { t: T0 + 12 * H });
  assert.deepEqual(m.feuilles, [0, 1].map((i) => rs[i].gameId), 'passe 5 : les deux bornées, relâchées après une passe saine');
  assert.ok([rs[0], rs[1]].every((r) => lireMarque(r.marque)?.etat === 'ecrit'));
  assert.deepEqual(s5.details.bornes, {});
  const v = cinqEn404(T0 + 9 * H, T0 + 12 * H);
  await passes(v.m, 4);
  const v5 = await passer(v.m, { t: T0 + 12 * H });
  assert.deepEqual(v.m.feuilles, [0, 1].map((i) => v.rs[i].gameId), 'toujours 404 : redemandées');
  assert.deepEqual([0, 1].map((i) => [v5.details.bornes[v.rs[i].matchKey]?.depuis, v5.details.sortiesDeBorne?.[v.rs[i].matchKey]?.n]), [[iso(T0 + 12 * H), 1], [iso(T0 + 12 * H), 1]], 'reposées, une sortie chacune');
});

test('T108. jumeau (4a) (R4a-3) T88 (3b) c recopié (P:1192 : quatre rangées sans members arrêtent chaque passe sur forme ; une 5e de 36 h) ; une borne posée sans arrêt (P:1172), puis une passe saine : pas redemandée avant 24 h', async () => {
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
  const r = rangee(1);
  const q = rangee(2, { date: '2026-12-21', kickoff: iso(T0 - 40 * H) });
  const w = monde({ rangees: [r], reponses: (g) => (g === q.gameId ? undefined : reponse(g, sansMembres)) });
  const p = await passes(w, 2);
  assert.deepEqual(p.feuilles, [1, 1]);
  assert.equal(p.s.details.courant.arret, null, 'bornée sans arrêt');
  w.rangees.push(q);
  await passer(w, { t: T0 + 9 * H });
  assert.deepEqual(w.feuilles, [q.gameId], 'une passe saine');
  assert.equal(lireMarque(q.marque)?.etat, 'ecrit');
  await passer(w, { t: T0 + 12 * H });
  assert.equal(w.feuilles.length, 0, 'la borne d’une passe sans arrêt : pas avant 24 h');
});

test('T108. jumeau (4a) (R4a-3) temps c, pour un mutant survivant : une passe arrêtée sur pannes après une feuille écrite n’est pas saine : la passe suivante ne relâche pas les bornes posées pendant l’arrêt', async () => {
  const rs = [1, 2, 3, 4, 5].map((n) => rangee(n));
  const m = monde({ rangees: rs, reponses: (g, w) => (w.t < T0 + 9 * H || (w.t < T0 + 12 * H && g !== rs[2].gameId) ? erreur('introuvable', 404) : undefined) });
  await passes(m, 3);
  const s4 = await passer(m, { t: T0 + 9 * H });
  assert.deepEqual(m.feuilles, [2, 3, 4].map((i) => rs[i].gameId), 'TÉMOIN : passe 4, les trois autres');
  assert.equal(lireMarque(rs[2].marque)?.etat, 'ecrit', 'TÉMOIN : une feuille écrite');
  assert.equal(s4.details.courant.arret?.raison, 'pannes', 'TÉMOIN : puis l’arrêt pannes');
  assert.equal(s4.details.passeSaine, false);
  await passer(m, { t: T0 + 12 * H });
  assert.deepEqual(m.feuilles, [rs[4].gameId], 'passe 5 : la 5e seule, les bornées gardées');
});

// ---------------------------------------------------------------------------------------------- R4a-4
test('T88. témoin (4a) (R4a-4) une Erreur365 refus (400), autre ou parametre, à chaque passe (monde de P:1182) : 1, 1, puis 0 feuille ; nommée, motif = la nature, sorte sans-marque', async () => {
  for (const [nature, statut] of [['refus', 400], ['autre', 418], ['parametre', null]]) {
    const r = rangee(1);
    const m = monde({ rangees: [r], reponses: () => erreur(nature, statut) });
    const { feuilles, s } = await passes(m, 3);
    assert.deepEqual(feuilles, [1, 1, 0], nature);
    assert.deepEqual(s.alert?.value?.misDeCote?.map((x) => [x.match_key, x.motif]), [[r.matchKey, nature]], nature);
    assert.equal(s.details.bornes[r.matchKey]?.sorte, 'sans-marque', nature);
  }
});

test('T88. jumeau (4a) (R4a-4) reseau et illisible (P:2045), serveur (503) : 1, 1, 1, jamais bornée ; 403 : arrêt du jour, pas de borne', async () => {
  for (const [nature, statut] of [['reseau', null], ['illisible', null], ['serveur', 503]]) {
    const m = monde({ rangees: [rangee(1)], reponses: () => erreur(nature, statut) });
    const { feuilles, s } = await passes(m, 3);
    assert.deepEqual(feuilles, [1, 1, 1], nature);
    assert.deepEqual(s.details.bornes, {}, nature);
  }
  const m = monde({ rangees: [rangee(1)], reponses: () => erreur('acces-refuse', 403) });
  const { feuilles, s } = await passes(m, 3);
  assert.deepEqual(feuilles, [1, 0, 0]);
  assert.equal(s.details.courant.arret?.raison, 'arret-du-jour');
  assert.deepEqual(s.details.bornes, {});
});

// ---------------------------------------------------------------------------------------------- R4a-5
test('T100. témoin (4a) (R4a-5) fichier changé, nonRelies rend une rangée écrite sans extrait (monde de P:428) : passe 1, relance ratée ; passe 2 : nonRelies rappelé, raison relances la nommant ; passe 3 : non appelé, raison gardée ; toujours 0 requête', async () => {
  const c = rangee(3);
  c.marque = JSON.stringify(marqueDe(c));
  const m = monde({ rangees: [c], corrections: FICHIER_P428, nonRelies: [deLaListe(c)] });
  const s1 = await passer(m);
  assert.equal(s1.details.relances.relancesSansExtrait, 1, 'TÉMOIN : sans extrait');
  assert.ok(!raisons(s1).includes('relances'), 'TÉMOIN : une passe ratée, pas encore de raison');
  assert.equal(m.feuilles.length, 0);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(appels(m, 'nonRelies').length, 1, 'passe 2 : rappelé');
  assert.ok(raisons(s2).includes('relances'), JSON.stringify(s2.alert));
  assert.deepEqual(s2.alert.value.relancesRatees, [c.matchKey]);
  assert.equal(m.feuilles.length, 0);
  const s3 = await passer(m, { t: T0 + 6 * H });
  assert.equal(appels(m, 'nonRelies').length, 0, 'passe 3 : non appelé');
  assert.ok(raisons(s3).includes('relances'), 'raison gardée');
  assert.equal(m.feuilles.length, 0);
});

test('T100. jumeau (4a) (R4a-5) P:428 tel quel (sans extrait : relancesSansExtrait 1, ecrire 0) ; les relances réussies, avec extrait : pas de raison relances (P:1329)', async () => {
  const c = rangee(3);
  c.marque = JSON.stringify(marqueDe(c));
  const j = monde({ rangees: [c], corrections: FICHIER_P428, nonRelies: [deLaListe(c)] });
  const sj = await passer(j);
  assert.equal(sj.details.relances.relancesSansExtrait, 1);
  assert.equal(appels(j, 'ecrire').length, 0);
  assert.equal(j.feuilles.length, 0);
  const { m } = relances365();
  await passer(m);
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(appels(m, 'nonRelies').length, 0);
  assert.ok(!raisons(s2).includes('relances'));
});

test('T100. témoin (4a) (R4a-5) temps c, pour un mutant survivant : une rangée annoncée à extrait (aExtrait vrai) dont l’extrait manque : passe 1, relance ratée ; passe 2 : nonRelies rappelé, raison relances la nommant ; toujours 0 requête', async () => {
  const c = rangee(3, { aExtrait: true });
  c.marque = JSON.stringify(marqueDe(c));
  const m = monde({ rangees: [c], corrections: FICHIER_P428, nonRelies: [deLaListe(c)] });
  const s1 = await passer(m);
  assert.equal(s1.details.relances.relancesSansExtrait, 1, 'TÉMOIN : l’extrait manque');
  assert.ok(appels(m, 'lireExtrait').length > 0, 'TÉMOIN : l’extrait demandé');
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(appels(m, 'nonRelies').length, 1, 'passe 2 : rappelé');
  assert.ok(raisons(s2).includes('relances'), JSON.stringify(s2.alert));
  assert.deepEqual(s2.alert.value.relancesRatees, [c.matchKey]);
  assert.equal(m.feuilles.length, 0);
});

// ---------------------------------------------------------------------------------------------- R4a-6
/** Une rangée, une réponse par passe (`tours`, de 3 h en 3 h) : les feuilles et les sorties de chaque passe. */
async function auxTours(tours) {
  const r = rangee(1);
  let i = 0;
  const m = monde({ rangees: [r], reponses: () => tours[i] });
  const feuilles = [];
  const sorties = [];
  for (i = 0; i < tours.length; i += 1) {
    sorties.push(await passer(m, { t: T0 + 3 * i * H }));
    feuilles.push(m.feuilles.length);
  }
  return { r, feuilles, sorties };
}

test('T88. témoin (4a) (R4a-6) forme, puis 404, puis 404 : 1, 1, puis 0 feuille, bornée au 404 (motif introuvable) ; forme, 503, 404, 404 (part du jumeau, code neuf) : 1, 1, 1, 0, bornée à la 3e passe', async () => {
  const a = await auxTours([erreur('forme'), erreur('introuvable', 404), erreur('introuvable', 404)]);
  assert.deepEqual(a.feuilles, [1, 1, 0]);
  assert.equal(a.sorties[1].details.bornes[a.r.matchKey]?.motif, 'introuvable', 'bornée à la 2e passe, motif du 2e échec');
  const b = await auxTours([erreur('forme'), erreur('serveur', 503), erreur('introuvable', 404), erreur('introuvable', 404)]);
  assert.deepEqual(b.feuilles, [1, 1, 1, 0]);
  assert.equal(Object.hasOwn(b.sorties[1].details.bornes, b.r.matchKey), false, 'pas bornée après le 503');
  assert.equal(b.sorties[2].details.bornes[b.r.matchKey]?.motif, 'introuvable', 'bornée à la 3e passe');
});

test('T88. jumeau (4a) (R4a-6) P:2054 inchangé (forme, 503, forme, forme : 1, 1, 1, 0) ; l’écrivain, puis forme, forme (la sorte ecrivain d’abord) : 1, 1, 1, bornée à la 3e', async () => {
  const a = await auxTours([erreur('forme'), erreur('serveur', 503), erreur('forme'), erreur('forme')]);
  assert.deepEqual(a.feuilles, [1, 1, 1, 0]);
  assert.equal(a.sorties[2].details.bornes[a.r.matchKey]?.motif, 'forme');
  const q = rangee(2);
  const w = monde({ rangees: [q], rangerRend: () => ({ range: 1, refus: null }), ecrireLeve: (e, x) => x.t === T0, reponses: (g, x) => (x.t === T0 ? undefined : reponse(g, sansMembres)) });
  const { feuilles, s } = await passes(w, 3);
  assert.deepEqual(feuilles, [1, 1, 1]);
  assert.equal(s.details.bornes[q.matchKey]?.motif, 'sans-members', 'bornée à la 3e, aux deux formes');
});

test('T88. témoin (4a) (R4a-6) temps c, pour un mutant survivant : 404, puis une feuille sans members (la forme fausse, lue) : 1, 1, puis 0 feuille, bornée à la 2e passe au motif de la forme', async () => {
  const g = rangee(1).gameId;
  const a = await auxTours([erreur('introuvable', 404), reponse(g, sansMembres), reponse(g, sansMembres)]);
  assert.deepEqual(a.feuilles, [1, 1, 0]);
  assert.equal(a.sorties[1].details.bornes[a.r.matchKey]?.motif, 'sans-members', 'bornée à la 2e passe, motif du 2e échec');
});

// ---------------------------------------------------------------------------------------------- R4a-10
/** R4a-10 : ce que la parité compare à la sortie d'une passe, au courant (phase 5) ou à la dette (phase 6). */
const parite = (s, cote) => ({
  arret: cote === 'courant' ? s.details.courant.arret : s.details.rattrapage?.arret ?? null,
  arretDuJour: s.details.arretDuJour,
  refus: s.alert?.value?.refus ?? null,
  bornes: s.details.bornes,
  suivis: s.details.suivis,
  passesArretees: s.details.passesArretees,
  dernierArretGrave: s.details.dernierArretGrave,
  enPanne: s.details.enPanne,
  requetes: s.details.parJour.requetes
});
/** Une suite de réponses du faux client, dans l'ordre des appels ('sans-members' : FABRIQUÉ ; rien : la feuille réelle). */
const reponsesDe = (suite) => {
  let i = 0;
  return (g) => {
    const v = suite[i];
    i += 1;
    return v === 'sans-members' ? reponse(g, sansMembres) : v;
  };
};

test('T110. témoin (4a) (R4a-10) parité : chaque suite d’un faux client (ok, 503, 404, forme, TypeError, 403 ; ok, 429 ; ferme ; budget), au courant (seconde fausse) puis à la dette (seconde vraie, courant vide) : mêmes arrêt, arretDuJour, refus, bornes, suivis, passesArretees, dernierArretGrave, enPanne, parJour.requetes, passe après passe', async () => {
  const suites = [
    ['S1', () => [undefined, erreur('serveur', 503), erreur('introuvable', 404), 'sans-members', new TypeError('essai : bogue du client'), erreur('acces-refuse', 403)], 3],
    ['S2', () => [undefined, erreur('limite', 429)], 2],
    ['S3', () => [erreur('ferme')], 1],
    ['S4', () => [erreur('budget')], 1]
  ];
  for (const [nom, suite, n] of suites) {
    const jouer = async (cote) => {
      const rs = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => rangee(k, { date: '2026-12-10' }));
      const m = cote === 'courant'
        ? monde({ rangees: rs, reponses: reponsesDe(suite()), rattrapage: false })
        : monde({ rangees: rs, reponses: reponsesDe(suite()), miseEnService: MISE_DETTE, rattrapage: true });
      const vues = [];
      for (let k = 0; k < n; k += 1) vues.push(parite(await passer(m, { t: T0 + 3 * k * H }), cote));
      return vues;
    };
    const c = await jouer('courant');
    assert.notEqual(c[0].arret, null, `TÉMOIN ${nom} : le courant s’arrête à la 1re passe`);
    const d = await jouer('dette');
    assert.deepEqual(d, c, nom);
  }
});

test('T110. jumeau (4a) (R4a-10) la phase 5 arrêtée (deux 503 ; un 429 ; deux formes) : aucune requête en phase 6', async () => {
  for (const [nom, rep] of [['503', () => erreur('serveur', 503)], ['429', () => erreur('limite', 429)], ['forme', (g) => reponse(g, sansMembres)]]) {
    const c1 = rangee(1);
    const c2 = rangee(2);
    const d1 = rangee(3, { date: '2026-12-10' });
    const d2 = rangee(4, { date: '2026-12-10' });
    const m = monde({ rangees: [c1, c2, d1, d2], miseEnService: MISE_DETTE, rattrapage: true, reponses: (g) => ([c1.gameId, c2.gameId].includes(g) ? rep(g) : undefined) });
    const s = await passer(m);
    assert.notEqual(s.details.courant.arret, null, `${nom} : la phase 5 arrêtée`);
    assert.ok(!m.feuilles.includes(d1.gameId) && !m.feuilles.includes(d2.gameId), `${nom} : rien de la dette (${m.feuilles})`);
  }
});

test('T110. témoin (4a) (R4a-10) temps c, pour un mutant survivant : l’écrivain qui lève errcode 13 (disque plein), au courant (seconde fausse) puis à la dette (seconde vraie, courant vide) : arrêt magasin à la 1re feuille, mêmes arretDuJour, refus, bornes, suivis, passesArretees, dernierArretGrave, enPanne, parJour.requetes', async () => {
  const jouer = async (cote) => {
    const rs = [1, 2, 3].map((k) => rangee(k, { date: '2026-12-10' }));
    const o = { rangees: rs, ecrireLeve: () => erreurDeBase(13, 'database or disk is full') };
    const m = cote === 'courant' ? monde({ ...o, rattrapage: false }) : monde({ ...o, miseEnService: MISE_DETTE, rattrapage: true });
    const { arret, ...reste } = parite(await passer(m), cote);
    return { feuilles: m.feuilles.length, raison: arret?.raison ?? null, ...reste };
  };
  const c = await jouer('courant');
  assert.deepEqual([c.feuilles, c.raison], [1, 'magasin'], 'TÉMOIN : le courant s’arrête sur le magasin à la 1re feuille');
  assert.deepEqual(await jouer('dette'), c);
});

// ==================================================================================================== C-4 § 5 (R90 à R107)
// Les essais de C-4 § 5, sous leur forme neuve quand une R4a-n les change (T92 : plus haut, R4a-2). Mutants :
// essais-tmp/e2b4/mutants-e2b4-etape.json (E), -module (RJ), -sante (SH), -alerte (AJ).

/** `n` rangées de dette, une par jour en descendant depuis `depuis` (dates 12/12, 11/12, … pour MISE_DETTE). */
const detteDe = (n, { depuis = '2026-12-12', premier = 1, ...plus } = {}) => Array.from({ length: n }, (_, k) => rangee(premier + k, { date: jourDecale(depuis, -Math.floor(k / 2)), ...plus }));
/** La carte « Santé des sources » (Q:186-200) : ses lignes de texte, pour une histoire FABRIQUÉE d'une passe. */
const CONFIG_CARTE = { fotmobOuvert: false, actualisation: true, bac: false, sante365: null, santeEspn: null, santeFotmob: null, bascule365: null, classements365EnService: true, joueurs365EnService: true };
const carteDe = (details, maintenant = T0 + H) => SH.lignesDe365({ maintenant, refresh: { alerts: {}, history: [{ finishedAt: iso(maintenant - 10 * 60_000), steps: [{ key: 'joueurs365', status: 'ok', details }] }] }, config: CONFIG_CARTE })
  .s365.details.filter((d) => typeof d === 'string');

// ---------------------------------------------------------------------------------------------- T87 (R90)
test('T87. témoin (R90) seconde par défaut (la constante de joueurs365.js, fausse) : details.rattrapage.enService faux ; le seuil joue en phase 5 (restant 9 : 4 feuilles, arrêt budget) ; rattrapageEnService vrai (part du jumeau, code neuf) : la dette demandée', async () => {
  assert.equal(J.RATTRAPAGE_JOUEURS_365_EN_SERVICE, false, 'TÉMOIN : la seconde constante, fausse à la livraison');
  const cs = [1, 2, 3, 4, 5, 6].map((n) => rangee(n));
  const d = rangee(9, { date: '2026-12-10' });
  const m = monde({ rangees: [...cs, d], miseEnService: MISE_DETTE });
  const s = await passer(m, { depense: 161 });
  assert.equal(s.details.rattrapage?.enService, false, 'details.rattrapage.enService faux');
  assert.equal(m.feuilles.length, 4, 'le seuil (⌊9 / 2⌋ = 4) en phase 5');
  assert.equal(s.details.courant.arret?.raison, 'budget');
  const v = monde({ rangees: [d], miseEnService: MISE_DETTE, rattrapage: true });
  const sv = await passer(v);
  assert.deepEqual(v.feuilles, [d.gameId], 'seconde vraie : la dette demandée');
  assert.equal(sv.details.rattrapage?.enService, true);
});

test('T87. jumeau (R90) seconde par défaut : aucune liste depuis le 30/11, aucune feuille de dette, ni dette dans l’alerte, ni rattrapage sur la carte', async () => {
  const d = rangee(9, { date: '2026-12-10' });
  const m = monde({ rangees: [rangee(1), d], miseEnService: MISE_DETTE });
  const s = await passer(m);
  assert.ok(!appels(m, 'liste').some(([x]) => x?.depuis === J.DEBUT_JOUEURS_365), 'aucune liste depuis le 30/11');
  assert.ok(!m.feuilles.includes(d.gameId), 'aucune feuille de dette');
  assert.ok(!raisons(s).includes('dette'));
  assert.ok(!carteDe(s.details).some((l) => l.startsWith('rattrapage')), 'ni rattrapage sur la carte');
});

// ---------------------------------------------------------------------------------------------- T88 (R91, R100)
test('T88. témoin (R91, R100) RJ : chaque chiffre ; un seul import, ./joueurs365.js ; ni node:, ni Date.now(), ni new Date() nu, ni « joueurs/ » ; MARCHE_BUTEUR_365 égal au libellé lu dans le texte de saisiesCotes.js:81 ; estPariButeur365 vrai sur un résumé à la forme de liensParis365.js:128-131 ; pas de MEMOIRE_INTROUVABLES_365', () => {
  const attendus = { CONTRE_LECTURES_PAR_JOUR_JOUEURS_365: 5, FEUILLES_REPRISE_JOUEURS_365: 5, PASSES_DETTE_IMMOBILE_JOUEURS_365: 2, JOURS_RYTHME_DETTE_365: 7, GARDE_CONTRE_LECTURE_365_JOURS: 14, GARDE_ALERTE_CONTRE_LECTURE_365_JOURS: 7, MEMOIRE_CONTRE_LECTURE_365: 100, NOMMES_MAX_RATTRAPAGE_365: 20 };
  for (const [nom, valeur] of Object.entries(attendus)) assert.equal(RJ[nom], valeur, nom);
  assert.equal(Object.hasOwn(RJ, 'MEMOIRE_INTROUVABLES_365'), false, 'R95 remplacée (amendement A § 7 q. 9)');
  const texte = lireSrc('data', 'sources365', 'rattrapageJoueurs365.js');
  const imports = texte.split('\n').filter((l) => /^\s*import\b/.test(l));
  assert.deepEqual(imports.map((l) => /from '([^']+)'/.exec(l)?.[1] ?? l), ['./joueurs365.js'], 'un seul import');
  assert.doesNotMatch(texte, /node:/);
  assert.doesNotMatch(texte, /Date\.now\(\)/);
  assert.doesNotMatch(texte, /new Date\(\s*\)/);
  assert.doesNotMatch(texte, /joueurs\//);
  const saisies = lireSrc('data', 'saisiesCotes.js');
  const libelle = /marche\('anytimeScorer', '([^']+)'/.exec(saisies)?.[1];
  assert.equal(libelle, BUTEUR, 'saisiesCotes.js:81');
  assert.equal(RJ.MARCHE_BUTEUR_365, libelle);
  assert.equal(RJ.estPariButeur365(pari('pari-1')), true);
  for (const f of ['ordreDUneFile365', 'seuilDuBudget365', 'repriseApresArret365', 'candidatesContreLecture365', 'ecartsContreLecture365', 'etatDeLaDette365', 'estPariButeur365']) assert.equal(typeof RJ[f], 'function', f);
});

test('T88. jumeau (R100) un pari « Buteur » (un autre libellé), un résumé vide ou null : estPariButeur365 faux', () => {
  assert.equal(RJ.estPariButeur365(pari('pari-2', 'Buteur')), false);
  assert.equal(RJ.estPariButeur365({}), false);
  assert.equal(RJ.estPariButeur365(null), false);
});

// ---------------------------------------------------------------------------------------------- T89 (R92)
test('T89. témoin (R92) trois rangées du courant, la plus vieille liée : lue la première ; en dette, la liée d’abord ; liensDe qui lève : l’ordre des dates, details.liens « indisponible », pas d’arrêt', async () => {
  // Temps (c) : des rangées neuves pour chaque monde (le faux écrivain marque les rangées de son monde : `ecrit`).
  const courants = () => [rangee(1, { date: '2026-12-20' }), rangee(2, { date: '2026-12-19' }), rangee(3, { date: '2026-12-18' })];
  const c = courants();
  const m = monde({ rangees: c, liens: liensDe({ [c[2].source_ref]: [pari('p1', '1N2')] }) });
  await passer(m);
  assert.deepEqual(m.feuilles, [c[2], c[0], c[1]].map((r) => r.gameId), 'la liée d’abord');
  const d = [rangee(4, { date: '2026-12-10' }), rangee(5, { date: '2026-12-09' }), rangee(6, { date: '2026-12-08' })];
  const w = monde({ rangees: d, miseEnService: MISE_DETTE, rattrapage: true, liens: liensDe({ [d[2].source_ref]: [pari('p2', '1N2')] }) });
  await passer(w);
  assert.deepEqual(w.feuilles, [d[2], d[0], d[1]].map((r) => r.gameId), 'en dette, la liée d’abord');
  const cl = courants();
  const l = monde({ rangees: cl, liens: () => {
    throw new Error('essai : liensDe lève');
  } });
  const sl = await passer(l);
  assert.deepEqual(l.feuilles, cl.map((r) => r.gameId), 'l’ordre des dates');
  assert.equal(sl.details.liens, 'indisponible');
  assert.equal(sl.details.courant.arret, null);
  const sans = monde({ rangees: courants() });
  const ss = await passer(sans, { liens: false });
  assert.equal(ss.details.liens, 'indisponible', 'p.liens absent');
});

test('T89. jumeau (R92) sans lien : l’ordre de R72 (date décroissante)', async () => {
  const c = [rangee(1, { date: '2026-12-20' }), rangee(2, { date: '2026-12-19' }), rangee(3, { date: '2026-12-18' })];
  const m = monde({ rangees: [c[2], c[0], c[1]] });
  await passer(m);
  assert.deepEqual(m.feuilles, c.map((r) => r.gameId));
});

test('T89. témoin (R92, R100) temps c, pour un mutant survivant : trois rangées du courant, la plus récente liée à un pari 1N2, la plus vieille à un pari buteur : la buteur d’abord, puis l’autre liée, puis la sans lien', async () => {
  const c = [rangee(1, { date: '2026-12-20' }), rangee(2, { date: '2026-12-19' }), rangee(3, { date: '2026-12-18' })];
  const m = monde({ rangees: c, liens: liensDe({ [c[0].source_ref]: [pari('p1', '1N2')], [c[2].source_ref]: [pari('p3')] }) });
  await passer(m);
  assert.deepEqual(m.feuilles, [c[2], c[0], c[1]].map((r) => r.gameId));
});

// ---------------------------------------------------------------------------------------------- T90 (R93)
test('T90. témoin (R93) restant 9 au début de la phase 5 : 4 feuilles (phases 5 et 6), arrêt budget, 0 panne, pas d’alerte ; deux du courant et trois de dette : 2 + 2 ; restant 1 : 0', async () => {
  const m = monde({ rangees: [1, 2, 3, 4, 5, 6].map((n) => rangee(n)) });
  const s = await passer(m, { depense: 161 });
  assert.equal(m.budget.restant(), 9 - m.feuilles.length, 'TÉMOIN : restant 9 au début');
  assert.equal(m.feuilles.length, 4);
  assert.equal(s.details.courant.arret?.raison, 'budget');
  assert.equal(s.details.courant.pannes, 0);
  assert.equal(s.alert.value, null);
  const c = [rangee(1), rangee(2)];
  const d = detteDe(3, { premier: 5 });
  const w = monde({ rangees: [...c, ...d], miseEnService: MISE_DETTE, rattrapage: true });
  const sw = await passer(w, { depense: 161 });
  assert.deepEqual(w.feuilles, [c[0], c[1], d[0], d[1]].map((r) => r.gameId));
  assert.equal(sw.details.rattrapage?.arret?.raison, 'budget');
  assert.equal(sw.alert.value, null);
  const z = monde({ rangees: [rangee(1)] });
  await passer(z, { depense: 169 });
  assert.equal(z.feuilles.length, 0, 'restant 1 : 0');
});

test('T90. jumeau (R93) restant 100 au début de la phase 5, vingt-cinq rangées : 20 feuilles (le plafond de la passe)', async () => {
  const m = monde({ rangees: Array.from({ length: 25 }, (_, k) => rangee(k + 1)) });
  const s = await passer(m, { depense: 70 });
  assert.equal(m.feuilles.length, 20);
  assert.equal(s.details.courant.arret?.raison, 'plafond-passe');
});

// ---------------------------------------------------------------------------------------------- T91 (R94)
const ARRET_PASSE = { jour: '2026-12-21', nature: 'limite', statut: 429, le: '2026-12-21T10:00:00.000Z', jusqua: '2026-12-21T23:00:00.000Z' };

test('T91. témoin (R94) un arrêt du jour passé : 5 feuilles au plus (25 du courant ; 3 du courant et 2 de dette), arrêt reprise, repriseApres = jusqua ; la passe suivante, sans refus : 20 ; une passe sans requête garde la reprise ; un 429 en reprise : nouvel arrêt', async () => {
  const m = monde({ rangees: Array.from({ length: 25 }, (_, k) => rangee(k + 1)) });
  m.details.joueurs365 = { arretDuJour: { ...ARRET_PASSE } };
  await passer(m);
  assert.equal(m.feuilles.length, 5, 'le courant seul, seconde fausse');
  const cs = [1, 2, 3].map((n) => rangee(n));
  const ds = detteDe(25, { premier: 10 });
  const w = monde({ rangees: [...cs, ...ds], miseEnService: MISE_DETTE, rattrapage: true });
  w.details.joueurs365 = { arretDuJour: { ...ARRET_PASSE } };
  const s1 = await passer(w);
  assert.deepEqual(w.feuilles, [...cs, ds[0], ds[1]].map((r) => r.gameId), '3 du courant, 2 de dette');
  assert.equal(s1.details.rattrapage?.arret?.raison, 'reprise');
  assert.equal(s1.details.rattrapage?.repriseApres, ARRET_PASSE.jusqua);
  await passer(w, { t: T0 + 3 * H });
  assert.equal(w.feuilles.length, 20, 'sans refus : 20');
  const g = monde({ rangees: [], miseEnService: MISE_DETTE, rattrapage: true });
  g.details.joueurs365 = { arretDuJour: { ...ARRET_PASSE } };
  await passer(g);
  g.rangees = detteDe(10, { premier: 40 });
  const g2 = await passer(g, { t: T0 + 3 * H });
  assert.equal(g.feuilles.length, 5, 'la passe sans requête garde la reprise');
  assert.equal(g2.details.rattrapage?.arret?.raison, 'reprise');
  const n = monde({ rangees: detteDe(10, { premier: 60 }), miseEnService: MISE_DETTE, rattrapage: true, reponses: () => erreur('limite', 429) });
  n.details.joueurs365 = { arretDuJour: { ...ARRET_PASSE } };
  const sn = await passer(n);
  assert.equal(n.feuilles.length, 1, 'un 429 en reprise : une feuille');
  assert.equal(sn.details.arretDuJour?.le, iso(T0), 'nouvel arrêt du jour');
  assert.notEqual(sn.details.rattrapage?.repriseApres, ARRET_PASSE.jusqua, 'pas de reprise faite');
});

test('T91. jumeau (R94) sans arrêt d’avant, vingt-cinq rangées du courant : 20', async () => {
  const m = monde({ rangees: Array.from({ length: 25 }, (_, k) => rangee(k + 1)) });
  await passer(m);
  assert.equal(m.feuilles.length, 20);
});

test('T91. témoin (R94) temps c, pour un mutant survivant : repriseApresArret365 (pure) : un arrêt fini, son jusqua ; la même reprise déjà faite (repriseApres égal) : null ; sans arrêt, la reprise en attente, sauf déjà faite ; un arrêt qui court : null', () => {
  const j = ARRET_PASSE.jusqua;
  const apres = Date.parse(j) + H;
  assert.equal(RJ.repriseApresArret365({ arretDuJour: ARRET_PASSE, rattrapage: null, t0: apres }), j, 'TÉMOIN : l’arrêt fini');
  assert.equal(RJ.repriseApresArret365({ arretDuJour: ARRET_PASSE, rattrapage: { repriseApres: j }, t0: apres }), null, 'déjà faite');
  assert.equal(RJ.repriseApresArret365({ arretDuJour: null, rattrapage: { repriseEnAttente: j }, t0: apres }), j, 'en attente');
  assert.equal(RJ.repriseApresArret365({ arretDuJour: null, rattrapage: { repriseEnAttente: j, repriseApres: j }, t0: apres }), null, 'en attente, déjà faite');
  assert.equal(RJ.repriseApresArret365({ arretDuJour: ARRET_PASSE, rattrapage: null, t0: Date.parse(j) - H }), null, 'l’arrêt court');
});

// ---------------------------------------------------------------------------------------------- T16 (R92 à R96)
test('T16. témoin (R92 à R96) M = 05/01/2027, seconde vraie : dette de 3 puis de 25 rangées : 3 puis 20 (M + 1, part du jumeau) ; ordre : courant lié, courant, dette liée, contre-lecture, dette ; rangée du 29/11 : 0 ; dette demandée le 28/01 à 22:59:59 UTC, plus à 23:00:00 ; rangée du 15/01 au 15/02 : courant, lue ; 429 à la passe 1 : 0, 0, 5 le lendemain, puis 20 ; deux 5xx en phase 6 : arrêt pannes ; panne d’avant en fin de file ; jour M : 0 dette', async () => {
  const opt = { miseEnService: MISE_JANVIER, rattrapage: true };
  const d3 = monde({ rangees: detteDe(3, { depuis: '2026-12-20' }), ...opt });
  await passer(d3, { t: T_JANVIER });
  assert.equal(d3.feuilles.length, 3, 'dette de 3');
  const d25 = monde({ rangees: detteDe(25, { depuis: '2026-12-31' }), ...opt });
  await passer(d25, { t: T_JANVIER });
  assert.equal(d25.feuilles.length, 20, 'dette de 25');
  const c1 = rangee(1, { date: '2027-01-03' });
  const c2 = rangee(2, { date: '2027-01-04' });
  const d1 = rangee(3, { date: '2026-12-10' });
  const d2 = rangee(4, { date: '2026-12-20' });
  const k = ecriteAvecExtrait(5, { date: '2027-01-03', heures: 50, t: T_JANVIER });
  const z = rangee(6, { date: '2026-11-29' });
  const o = monde({ rangees: [c1, c2, d1, d2, k.r, z], extraits: { [k.r.matchKey]: k.extrait }, liens: liensDe({ [c1.source_ref]: [pari('p1', '1N2')], [d1.source_ref]: [pari('p2', '1N2')] }), ...opt });
  await passer(o, { t: T_JANVIER });
  assert.deepEqual(o.feuilles, [c1, c2, d1, k.r, d2].map((r) => r.gameId), 'courant lié, courant, dette liée, contre-lecture, dette ; jamais le 29/11');
  for (const [t, n] of [['2027-01-28T22:59:59.000Z', 1], ['2027-01-28T23:00:00.000Z', 0]]) {
    const b = monde({ rangees: [rangee(7, { date: '2026-12-15' })], ...opt });
    await passer(b, { t: Date.parse(t) });
    assert.equal(b.feuilles.length, n, t);
  }
  const q = rangee(8, { date: '2027-01-15' });
  const f = monde({ rangees: [q], ...opt });
  await passer(f, { t: Date.parse('2027-02-15T16:00:00.000Z') });
  assert.deepEqual(f.feuilles, [q.gameId], 'le 15/01 au 15/02 : courant, lu');
  const l = monde({ rangees: detteDe(30, { depuis: '2026-12-31' }), reponses: (g, w) => (w.t === T_JANVIER ? erreur('limite', 429) : undefined), ...opt });
  const { feuilles } = await passes(l, 5, T_JANVIER);
  assert.deepEqual(feuilles, [1, 0, 0, 5, 20], '429, puis l’arrêt du jour, la reprise, 20');
  const p = monde({ rangees: detteDe(5, { depuis: '2026-12-31' }), reponses: () => erreur('serveur', 503), ...opt });
  const sp = await passer(p, { t: T_JANVIER });
  assert.equal(p.feuilles.length, 2);
  assert.equal(sp.details.rattrapage?.arret?.raison, 'pannes');
  const e = detteDe(3, { depuis: '2026-12-31' });
  const w = monde({ rangees: e, ...opt });
  w.details.joueurs365 = { enPanne: [e[0].source_ref] };
  await passer(w, { t: T_JANVIER });
  assert.deepEqual(w.feuilles, [e[1], e[2], e[0]].map((r) => r.gameId), 'la panne d’avant en fin de file');
  const jm = monde({ rangees: detteDe(3, { depuis: '2026-12-20' }), ...opt });
  const sj = await passer(jm, { t: Date.parse('2027-01-05T16:00:00.000Z') });
  assert.equal(jm.feuilles.length, 0, 'jour M : 0 dette');
  assert.equal(sj.details.rattrapage?.dette?.ouverte, false);
});

test('T16. jumeau (R96) seconde vraie, la rangée du 02/01 (M - 3) au 15/02 (dette-close) : pas lue', async () => {
  const r = rangee(1, { date: '2027-01-02' });
  const m = monde({ rangees: [r], miseEnService: MISE_JANVIER, rattrapage: true });
  await passer(m, { t: Date.parse('2027-02-15T16:00:00.000Z') });
  assert.equal(m.feuilles.length, 0);
});

// ---------------------------------------------------------------------------------------------- T26b (R101)
const septDeDette = () => Array.from({ length: 7 }, (_, k) => rangee(k + 1, { date: `2026-12-0${k + 1}` }));
const T_APRES_BORNE = Date.parse('2027-01-29T10:00:00.000Z');

test('T26b. témoin (R101) après la borne, sept rangées de dette (503) immobiles trois passes : pas de raison dette, « Rattrapage clos le 29/01 : 7 matchs non repris. » au résumé, close et nonRepris 7 aux détails ; avant la borne, la même (part du jumeau, code neuf) : raison dette à la 3e passe', async () => {
  const m = monde({ rangees: septDeDette(), miseEnService: MISE_DETTE, rattrapage: true, reponses: () => erreur('serveur', 503) });
  const { feuilles, s } = await passes(m, 3, T_APRES_BORNE);
  assert.deepEqual(feuilles, [0, 0, 0]);
  assert.ok(!raisons(s).includes('dette'), JSON.stringify(s.alert));
  assert.ok(s.summary.includes('Rattrapage clos le 29/01 : 7 matchs non repris.'), s.summary);
  assert.deepEqual([s.details.rattrapage?.dette?.close, s.details.rattrapage?.dette?.nonRepris], [true, 7]);
  const a = monde({ rangees: septDeDette(), miseEnService: MISE_DETTE, rattrapage: true, reponses: () => erreur('serveur', 503) });
  const vu = [];
  for (let k = 0; k < 3; k += 1) vu.push(raisons(await passer(a, { t: T0 + 3 * k * H })).includes('dette'));
  assert.deepEqual(vu, [false, false, true], 'avant la borne : raison dette');
});

test('T26b. jumeau (R101) avant la borne, deux passes : ni raison dette, ni « non repris » au résumé', async () => {
  const a = monde({ rangees: septDeDette(), miseEnService: MISE_DETTE, rattrapage: true, reponses: () => erreur('serveur', 503) });
  const { s } = await passes(a, 2);
  assert.ok(!raisons(s).includes('dette'));
  assert.doesNotMatch(s.summary, /non repris/);
});

// ---------------------------------------------------------------------------------------------- T27 (R95)
/** Une marque `etat`/`motif` posée `heures` avant T0, `essais` fois à la même révision (marqueJoueurs365 réelle). */
function marqueEssais(r, { etat, motif, heures, essais = 1, revision = J.REVISION_JOUEURS_365 }) {
  const plan = { etat, motif, motifs: [motif], comptes: { membres: 40, reconnus: 40, nonReconnus: 0, lignes: 0 }, deroule: { etat: 'absent', sha1: null }, lineups: { etat: 'absent', sha1: null } };
  let x = null;
  for (let i = 0; i < essais; i += 1) x = J.marqueJoueurs365({ plan, avant: x, le: iso(T0 - heures * H), lueLe: iso(T0 - (heures + 1) * H), rangee: complete(r), revision });
  return x;
}
/** [nom, etat, motif, heures, essais, révision, feuilles attendues] : vide et refus gardiens (C-1 R39 : 24 h, 2 essais). */
const CAS_T27 = [
  ['vide, 23 h 59', 'vide', 'fin-non-sure', 23 + 59 / 60, 1, 1, 0],
  ['vide, 24 h', 'vide', 'fin-non-sure', 24, 1, 1, 1],
  ['vide, essais 2', 'vide', 'fin-non-sure', 30, 2, 1, 0],
  ['gardiens, 23 h 59', 'refus', 'gardiens', 23 + 59 / 60, 1, 1, 0],
  ['gardiens, 24 h', 'refus', 'gardiens', 24, 1, 1, 1],
  ['gardiens, essais 2', 'refus', 'gardiens', 30, 2, 1, 0],
  ['révision ancienne', 'vide', 'fin-non-sure', 30, 2, 0, 1]
];
async function casT27(date, opt) {
  const vu = [];
  for (const [nom, etat, motif, heures, essais, revision] of CAS_T27) {
    const r = rangee(1, { date });
    const x = marqueEssais(r, { etat, motif, heures, essais, revision });
    assert.equal(x.essais, essais, `${nom} : essais`);
    r.marque = JSON.stringify(x);
    const m = monde({ rangees: [r], ...opt });
    await passer(m);
    vu.push([nom, m.feuilles.length]);
  }
  return vu;
}

test('T27. témoin (R95) en dette (seconde vraie, mise en service au 15/12, rangée du 10/12) : vide, essais 1, il y a 23 h 59 : 0 ; 24 h : 1 ; essais 2 : 0 ; de même un refus gardiens ; révision ancienne (part du jumeau, code neuf) : demandée', async () => {
  const vu = await casT27('2026-12-10', { miseEnService: MISE_DETTE, rattrapage: true });
  assert.deepEqual(vu, CAS_T27.map((c) => [c[0], c[6]]));
});

test('T27. jumeau (R95) les mêmes marques au courant (rangée du 20/12) : les mêmes feuilles ; aReprendreJoueurs365 seul en juge', async () => {
  const vu = await casT27('2026-12-20', {});
  assert.deepEqual(vu, CAS_T27.map((c) => [c[0], c[6]]));
  for (const [nom, etat, motif, heures, essais, revision, n] of CAS_T27) {
    const r = rangee(1);
    assert.equal(J.aReprendreJoueurs365(marqueEssais(r, { etat, motif, heures, essais, revision }), complete(r), { revision: J.REVISION_JOUEURS_365, maintenantMs: T0 }), n === 1, nom);
  }
});

// ---------------------------------------------------------------------------------------------- T93 (R97)
/** Une rangée de dette (10/12) retirée après son écriture, à extrait (la feuille réelle). */
function detteRetireeAvecExtrait(n = 1) {
  const d = rangee(n, { date: '2026-12-10', aExtrait: true });
  const ecrite = marqueDe(d);
  d.marque = JSON.stringify(M.marqueRetireJoueurs365({ avant: ecrite, motif: 'essai', le: iso(T0 - 2 * H), rangee: complete(d) }));
  return { d, extraits: { [d.matchKey]: extraitDe(reponse(d.gameId), d.matchKey, ecrite.lue_le) } };
}

test('T93. témoin (R97) seconde vraie : une rangée de dette retire, à extrait, réécrite depuis l’extrait (relance fausse), 0 requête, sous un arrêt du jour, et après la borne ; une dette-close sans extrait : nonRepris 1, 0 requête', async () => {
  const a = detteRetireeAvecExtrait();
  assert.equal(lireMarque(a.d.marque)?.etat, 'retire', 'TÉMOIN : retire');
  const m = monde({ rangees: [a.d], extraits: a.extraits, miseEnService: MISE_DETTE, rattrapage: true });
  m.details.joueurs365 = { arretDuJour: { jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - H), jusqua: iso(T0 + 5 * H) } };
  const s = await passer(m);
  assert.equal(s.details.courant.arret?.raison, 'arret-du-jour', 'TÉMOIN : sous l’arrêt du jour');
  assert.deepEqual(m.feuilles, []);
  assert.equal(lireMarque(a.d.marque)?.etat, 'ecrit', 'réécrite depuis l’extrait');
  assert.equal(appels(m, 'ecrire')[0]?.[0]?.[0]?.relance, false);
  assert.equal(s.details.rattrapage?.detteDepuisExtrait, 1);
  const b = detteRetireeAvecExtrait();
  const w = monde({ rangees: [b.d], extraits: b.extraits, miseEnService: MISE_DETTE, rattrapage: true });
  await passer(w, { t: T_APRES_BORNE });
  assert.deepEqual(w.feuilles, []);
  assert.equal(lireMarque(b.d.marque)?.etat, 'ecrit', 'dette-close à extrait : réécrite');
  const y = monde({ rangees: [rangee(2, { date: '2026-12-09' })], miseEnService: MISE_DETTE, rattrapage: true });
  const sy = await passer(y, { t: T_APRES_BORNE });
  assert.deepEqual(y.feuilles, []);
  assert.equal(sy.details.rattrapage?.dette?.nonRepris, 1);
});

test('T93. jumeau (R97) seconde fausse : la rangée de dette retire, à extrait, pas réécrite', async () => {
  const a = detteRetireeAvecExtrait();
  const m = monde({ rangees: [a.d], extraits: a.extraits, miseEnService: MISE_DETTE, rattrapage: false });
  await passer(m);
  assert.equal(lireMarque(a.d.marque)?.etat, 'retire');
  assert.equal(appels(m, 'ecrire').length, 0);
  assert.deepEqual(m.feuilles, []);
});

// ---------------------------------------------------------------------------------------------- T94, T95 (R98, R99)
/** Le plan d'une feuille, traduit comme la phase 5 le fait (etapes365.js, traduireFeuille365 sous son contexte). */
function planDe365(rep, r) {
  const ex = J.extraireFeuille365(rep);
  assert.equal(ex.ok, true, 'extrait lisible');
  return J.traduireFeuille365(ex.extrait, { rangee: M.rangeeApresRetraitJoueurs365(complete(r), null), effectifs: { home: EFFECTIF.home, away: EFFECTIF.away }, corrections: J.lireCorrections([]), fusions: new Map(), nomsFotmob: new Map(), le: iso(T0), revision: J.REVISION_JOUEURS_365 });
}
const butsDuPlan = (plan) => new Map(plan.lignesFeuille.map((l) => [`${l.side}|${l.membre_id}`, l.buts]));

test('T94. témoin (R98) sept candidates (écrites et lues il y a 50 h, à extrait ; la 7e, la moins récente, liée à un pari buteur) : 5 le premier jour UTC (la liée d’abord, puis la plus récente), 0 trois heures après, 2 le lendemain ; 0 ranger, 0 ecrire, marques identiques ; un but FABRIQUÉ donné à un autre : écarts goals, deroule en mémoire ; même feuille (part du jumeau, code neuf) : écarts vides, en mémoire ; lue il y a 47 h 59 : pas candidate', async () => {
  const ks = ['15:00', '14:00', '13:00', '12:00', '11:00', '10:00', '09:00'].map((heure, i) => ecriteAvecExtrait(i + 1, { heure }));
  const [k1, , , , k5, k6, k7] = ks;
  const marques = ks.map((x) => x.r.marque);
  const m = monde({ rangees: ks.map((x) => x.r), extraits: Object.fromEntries(ks.map((x) => [x.r.matchKey, x.extrait])), rattrapage: true, liens: liensDe({ [k7.r.source_ref]: [pari('pari-7')] }), reponses: (g) => (g === k1.r.gameId ? reponse(g, butDonneAUnAutre) : undefined) });
  const s1 = await passer(m);
  assert.deepEqual(m.feuilles, [k7, ...ks.slice(0, 4)].map((x) => x.r.gameId), '5 le premier jour, la liée buteur d’abord');
  assert.equal(appels(m, 'ranger').length + appels(m, 'ecrire').length, 0, 'ni ranger ni ecrire');
  const memoire = s1.details.rattrapage?.contreLecture?.memoire ?? [];
  const ecartsDe = (x) => memoire.find((y) => y.source_ref === x.r.source_ref)?.ecarts;
  assert.deepEqual(ecartsDe(k1), ['goals', 'deroule']);
  for (const x of [k7, ...ks.slice(1, 4)]) assert.deepEqual(ecartsDe(x), [], x.r.matchKey);
  assert.deepEqual(s1.details.rattrapage.contreLecture.parJour, { jour: '2026-12-22', faites: 5 });
  await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 0, 'les 5 du jour faites');
  await passer(m, { t: T0 + 9 * H });
  assert.deepEqual(m.feuilles, [k5, k6].map((x) => x.r.gameId), 'le lendemain UTC : les 2 autres');
  assert.deepEqual(ks.map((x) => x.r.marque), marques, 'marques identiques');
  const j = ecriteAvecExtrait(8, { heures: 47 + 59 / 60 });
  const w = monde({ rangees: [j.r], extraits: { [j.r.matchKey]: j.extrait }, rattrapage: true });
  await passer(w);
  assert.equal(w.feuilles.length, 0, 'lue il y a 47 h 59');
});

test('T94. jumeau (R98) seconde fausse : aucune contre-lecture ; la feuille FABRIQUÉE traduite comme l’autre (ecrit), deux buts déplacés, un déroulé autre', async () => {
  const ks = ['15:00', '14:00'].map((heure, i) => ecriteAvecExtrait(i + 1, { heure }));
  const m = monde({ rangees: ks.map((x) => x.r), extraits: Object.fromEntries(ks.map((x) => [x.r.matchKey, x.extrait])), rattrapage: false });
  await passer(m);
  assert.equal(m.feuilles.length, 0);
  const r = ks[0].r;
  const p1 = planDe365(reponse(r.gameId), r);
  const p2 = planDe365(reponse(r.gameId, butDonneAUnAutre), r);
  assert.deepEqual([p1.etat, p2.etat], ['ecrit', 'ecrit']);
  assert.equal(typeof p1.deroule?.sha1, 'string');
  assert.notEqual(p2.deroule?.sha1, p1.deroule.sha1);
  const b1 = butsDuPlan(p1);
  const b2 = butsDuPlan(p2);
  assert.equal([...b1.keys()].filter((k) => b1.get(k) !== b2.get(k)).length, 2, 'deux membres changent de buts');
});

test('T94. témoin (R98) temps c, pour un mutant survivant : les mêmes sept candidates listées de la plus ancienne à la plus récente : la même file (la liée buteur, puis l’ordre de R72 refait)', async () => {
  const ks = ['15:00', '14:00', '13:00', '12:00', '11:00', '10:00', '09:00'].map((heure, i) => ecriteAvecExtrait(i + 1, { heure }));
  const k7 = ks[6];
  const m = monde({ rangees: [...ks].reverse().map((x) => x.r), extraits: Object.fromEntries(ks.map((x) => [x.r.matchKey, x.extrait])), rattrapage: true, liens: liensDe({ [k7.r.source_ref]: [pari('pari-7')] }) });
  await passer(m);
  assert.deepEqual(m.feuilles, [k7, ...ks.slice(0, 4)].map((x) => x.r.gameId));
});

test('T95. témoin (R99) un écart sur un match lié (FABRIQUÉ : le but de la 9e donné à un autre) : raison contre-lecture, la ligne de value.contreLecture (source_ref, match, ecarts, paris, le) et son texte qui finit par « Les paris ou pronostics réglés sur ce match sont à revoir. » (R4d-2) ; gardée le 6e jour, ôtée au 8e ; une rangée corrige : ni fin (autre fin) ni score (autre score) ; espn : fin, score ; sans lien (part du jumeau, code neuf) : compté', async () => {
  const a = ecriteAvecExtrait(1);
  const m = monde({ rangees: [a.r], extraits: { [a.r.matchKey]: a.extrait }, rattrapage: true, liens: liensDe({ [a.r.source_ref]: [pari('pari-1')] }), reponses: (g) => reponse(g, butDonneAUnAutre) });
  const s = await passer(m);
  assert.deepEqual(m.feuilles, [a.r.gameId]);
  assert.ok(raisons(s).includes('contre-lecture'), JSON.stringify(s.alert));
  const ligne = s.alert.value.contreLecture?.[0];
  assert.deepEqual([ligne?.source_ref, ligne?.match, ligne?.ecarts, ligne?.paris, ligne?.le], [a.r.source_ref, a.r.matchKey, ['goals', 'deroule'], [pari('pari-1')], iso(T0)]);
  // Lot E2b-4d (R4d-2) : attendu changé (avant : /Les paris réglés sur ce match sont à revoir\.$/ ; le titre disait « son
  // texte qui finit comme celui d’E:852 »).
  assert.match(ligne.texte, /Les paris ou pronostics réglés sur ce match sont à revoir\.$/);
  const s6 = await passer(m, { t: T0 + 6 * JOUR });
  assert.equal(m.feuilles.length, 0, 'en mémoire : pas relue');
  assert.ok(raisons(s6).includes('contre-lecture'), 'le 6e jour : gardée');
  const s8 = await passer(m, { t: T0 + 7 * JOUR + 3 * H });
  assert.ok(!raisons(s8).includes('contre-lecture'), 'le 8e jour : ôtée');
  assert.deepEqual(s8.details.rattrapage?.contreLecture?.aRevoir, []);
  const b = ecriteAvecExtrait(2, { controle: 'corrige', reason: 'afterextra' });
  const c = ecriteAvecExtrait(3, { reason: 'afterextra' });
  const d = ecriteAvecExtrait(4, { controle: 'corrige' });
  const e = ecriteAvecExtrait(5);
  const tous = [b, c, d, e];
  const w = monde({ rangees: tous.map((x) => x.r), extraits: Object.fromEntries(tous.map((x) => [x.r.matchKey, x.extrait])), rattrapage: true, liens: liensDe(Object.fromEntries(tous.map((x) => [x.r.source_ref, [pari(`p-${x.r.gameId}`, '1N2')]]))), reponses: (g) => ([d.r.gameId, e.r.gameId].includes(g) ? reponse(g, unButDePlus) : undefined) });
  const sw = await passer(w);
  const memoire = sw.details.rattrapage?.contreLecture?.memoire ?? [];
  assert.deepEqual(tous.map((x) => memoire.find((y) => y.source_ref === x.r.source_ref)?.ecarts), [[], ['fin'], [], ['score']], 'corrige : ni fin ni score');
  assert.deepEqual(sw.alert.value?.contreLecture?.map((x) => x.source_ref).sort(), [c.r.source_ref, e.r.source_ref].sort());
  const f = ecriteAvecExtrait(6);
  const z = monde({ rangees: [f.r], extraits: { [f.r.matchKey]: f.extrait }, rattrapage: true, reponses: (g) => reponse(g, butDonneAUnAutre) });
  const sz = await passer(z);
  assert.deepEqual([sz.details.rattrapage?.contreLecture?.resume14j?.lus, sz.details.rattrapage?.contreLecture?.resume14j?.avecEcart], [1, 1], 'sans lien : compté');
  assert.deepEqual(sz.details.rattrapage.contreLecture.aRevoir, []);
});

test('T95. jumeau (R99) sans lien, la feuille FABRIQUÉE : pas de raison contre-lecture ; les traductions des feuilles FABRIQUÉES : autre fin (refus fin-differente), autre score (refus score-different)', async () => {
  const f = ecriteAvecExtrait(6);
  const z = monde({ rangees: [f.r], extraits: { [f.r.matchKey]: f.extrait }, rattrapage: true, reponses: (g) => reponse(g, butDonneAUnAutre) });
  const sz = await passer(z);
  assert.ok(!raisons(sz).includes('contre-lecture'));
  const c = ecriteAvecExtrait(3, { reason: 'afterextra' });
  assert.deepEqual([planDe365(reponse(c.r.gameId), c.r).etat, planDe365(reponse(c.r.gameId), c.r).motif], ['refus', 'fin-differente']);
  const e = ecriteAvecExtrait(5);
  const pe = planDe365(reponse(e.r.gameId, unButDePlus), e.r);
  assert.deepEqual([pe.etat, pe.motif], ['refus', 'score-different']);
});

// ---------------------------------------------------------------------------------------------- T96 (R101)
const SOUS_ARRET = (heures = 5) => ({ jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - H), jusqua: iso(T0 + heures * H) });

test('T96. témoin (R101) douze matchs de dette restants, 4 lus par jour (deux jours notés), sous l’arrêt du jour : fin prévue le 25/12 ; aucun jour noté : null ; trois passes immobiles (503) avec du budget libre : raison dette à la 3e, pas à la 2e', async () => {
  const m = monde({ rangees: detteDe(12), miseEnService: MISE_DETTE, rattrapage: true });
  m.details.joueurs365 = { arretDuJour: SOUS_ARRET(), rattrapage: { enService: true, parJourDette: { '2026-12-20': 4, '2026-12-21': 4 } } };
  const s = await passer(m);
  assert.equal(m.feuilles.length, 0, 'TÉMOIN : sous l’arrêt du jour');
  assert.deepEqual([s.details.rattrapage?.dette?.reste, s.details.rattrapage?.dette?.finPrevue], [12, '2026-12-25']);
  const n = monde({ rangees: detteDe(12), miseEnService: MISE_DETTE, rattrapage: true });
  n.details.joueurs365 = { arretDuJour: SOUS_ARRET() };
  const sn = await passer(n);
  assert.equal(sn.details.rattrapage?.dette?.finPrevue, null, 'aucun jour noté');
  const p = monde({ rangees: detteDe(12), miseEnService: MISE_DETTE, rattrapage: true, reponses: () => erreur('serveur', 503) });
  const vu = [];
  for (let k = 0; k < 3; k += 1) vu.push(raisons(await passer(p, { t: T0 + 3 * k * H })).includes('dette'));
  assert.deepEqual(vu, [false, false, true]);
});

test('T96. jumeau (R101) trois passes immobiles, arrêtées sur le budget (restant 1), ou sous l’arrêt du jour : jamais de raison dette', async () => {
  const b = monde({ rangees: detteDe(12), miseEnService: MISE_DETTE, rattrapage: true });
  for (let k = 0; k < 3; k += 1) assert.ok(!raisons(await passer(b, { t: T0 + 3 * k * H, depense: 169 })).includes('dette'), `budget, passe ${k + 1}`);
  const a = monde({ rangees: detteDe(12), miseEnService: MISE_DETTE, rattrapage: true });
  a.details.joueurs365 = { arretDuJour: SOUS_ARRET(8) };
  for (let k = 0; k < 3; k += 1) assert.ok(!raisons(await passer(a, { t: T0 + 3 * k * H })).includes('dette'), `arrêt du jour, passe ${k + 1}`);
  assert.equal(a.feuilles.length, 0);
});

// ---------------------------------------------------------------------------------------------- T97 (R102)
const CHEMIN_AJ = path.join(CODE, 'ui', 'src', 'utils', 'alerteJoueurs365.js');

test('T97. témoin (R102) RAISONS_RATTRAPAGE_JOUEURS_365 = [dette, contre-lecture], figée, exportée d’E ; RAISONS_ALERTE_JOUEURS_365 inchangée (les dix codes) ; AJ : une phrase pour chacune (quoi faire, sans les mots d’avant), 3 matchs nommés puis « et 1 autre » ; E : les raisons d’E2b-3, puis dette, contre-lecture', async () => {
  assert.deepEqual(E.RAISONS_ALERTE_JOUEURS_365, ['retrait', 'mise-en-service', 'corrections', 'traduction', 'arret', 'corrections-refusees', 'mis-de-cote', 'refus', 'exception', 'relances'], 'TÉMOIN : inchangée');
  assert.deepEqual(E.RAISONS_RATTRAPAGE_JOUEURS_365, ['dette', 'contre-lecture']);
  assert.ok(Object.isFrozen(E.RAISONS_RATTRAPAGE_JOUEURS_365));
  const phrases = A.PHRASES_RATTRAPAGE_JOUEURS_365;
  assert.deepEqual(Object.keys(phrases ?? {}), ['dette', 'contre-lecture']);
  assert.ok(Object.isFrozen(phrases));
  for (const [k, phrase] of Object.entries(phrases)) {
    assert.match(phrase, QUOI_FAIRE, k);
    assert.doesNotMatch(phrase, MOTS_D_AVANT, k);
  }
  const lignes = [1, 2, 3, 4].map((n) => ({ source_ref: `365:${4900000 + n}`, match: `2026-12-18-dom-${n}-ext-${n}`, ecarts: ['goals'], paris: [pari(`p${n}`)], le: iso(T0), texte: 'essai. Les paris réglés sur ce match sont à revoir.' }));
  const texte = A.texteAlerteJoueurs365({ depuis: iso(T0), raisons: ['dette', 'contre-lecture'], raisonsDepuis: { dette: iso(T0), 'contre-lecture': iso(T0) }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [], contreLecture: lignes, updatedAt: iso(T0) });
  assert.ok(texte.includes(phrases.dette) && texte.includes(phrases['contre-lecture']), texte);
  for (const n of [1, 2, 3]) assert.ok(texte.includes(`dom ${n} ext ${n} du 18/12`), texte);
  assert.ok(!texte.includes('dom 4 ext 4'), texte);
  assert.match(texte, /et 1 autre\b/);
  assert.doesNotMatch(texte, /raison inconnue/);
  const k = ecriteAvecExtrait(9);
  const m = monde({ rangees: [...septDeDette(), k.r], extraits: { [k.r.matchKey]: k.extrait }, miseEnService: MISE_DETTE, rattrapage: true, liens: liensDe({ [k.r.source_ref]: [pari('pari-9')] }), reponses: (g) => (g === k.r.gameId ? reponse(g, butDonneAUnAutre) : erreur('serveur', 503)) });
  let s = null;
  for (let i = 0; i < 3; i += 1) s = await passer(m, { t: T0 + 3 * i * H });
  assert.deepEqual(raisons(s), ['arret', 'dette', 'contre-lecture']);
});

test('T97. jumeau (R102) AJ sans ses blocs E2b-4 (importée par une URL data:) : « raison inconnue : dette »', async () => {
  const { hors } = sansBlocsE2b4(fs.readFileSync(CHEMIN_AJ, 'utf8'));
  const B = await import(`data:text/javascript,${encodeURIComponent(hors)}`);
  const t = B.texteAlerteJoueurs365({ depuis: iso(T0), raisons: ['dette'], raisonsDepuis: { dette: iso(T0) }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [], updatedAt: iso(T0) });
  assert.ok(t.includes('raison inconnue : dette'), t);
});

// ---------------------------------------------------------------------------------------------- T98 (R103)
const DETAILS_CARTE = (rattrapage) => ({ parJour: { jour: '2026-12-22', ecrits: 12, requetes: 34 }, rattrapage });

test('T98. témoin (R103) la carte, rattrapage en service : après « joueurs : … », « rattrapage : 12 matchs à reprendre, fin prévue le 20/01 » puis « contre-lecture : 3 demandées aujourd’hui (5 au plus) » (R4c-9) ; fin inconnue : « fin prévue : inconnue » ; après la borne : « rattrapage clos : 7 matchs non repris »', () => {
  const l = carteDe(DETAILS_CARTE({ enService: true, dette: { ouverte: true, reste: 12, finPrevue: '2027-01-20', close: false, nonRepris: 0 }, contreLecture: { parJour: { jour: '2026-12-22', faites: 3 } } }));
  const i = l.findIndex((x) => x.startsWith('joueurs : '));
  assert.ok(i >= 0, 'TÉMOIN : la ligne des joueurs');
  assert.equal(l[i + 1], 'rattrapage : 12 matchs à reprendre, fin prévue le 20/01');
  // Lot E2b-4c (R4c-9) : attendu changé (avant : /^contre-lecture : 3 aujourd['’]hui \(5 au plus\)$/ ; le titre citait
  // « contre-lecture : 3 aujourd’hui (5 au plus) »).
  assert.match(l[i + 2] ?? '', /^contre-lecture : 3 demandées aujourd['’]hui \(5 au plus\)$/);
  // Lot E2b-4d (R4d-4) : ajout (rien d'ôté) : faites 1 → « contre-lecture : 1 demandée aujourd’hui (5 au plus) », le
  // singulier de pluriel (SH:414 au départ d'E2b-4d), que rien ne figeait.
  const une = carteDe(DETAILS_CARTE({ enService: true, dette: { ouverte: true, reste: 12, finPrevue: '2027-01-20', close: false, nonRepris: 0 }, contreLecture: { parJour: { jour: '2026-12-22', faites: 1 } } }));
  const iUne = une.findIndex((x) => x.startsWith('joueurs : '));
  assert.ok(iUne >= 0, 'TÉMOIN : la ligne des joueurs (faites 1)');
  assert.match(une[iUne + 2] ?? '', /^contre-lecture : 1 demandée aujourd['’]hui \(5 au plus\)$/);
  const inconnue = carteDe(DETAILS_CARTE({ enService: true, dette: { ouverte: true, reste: 12, finPrevue: null, close: false, nonRepris: 0 }, contreLecture: { parJour: { jour: '2026-12-22', faites: 0 } } }));
  assert.ok(inconnue.includes('rattrapage : 12 matchs à reprendre, fin prévue : inconnue'), JSON.stringify(inconnue));
  const close = carteDe(DETAILS_CARTE({ enService: true, dette: { ouverte: true, reste: 0, finPrevue: null, close: true, nonRepris: 7 }, contreLecture: { parJour: { jour: '2026-12-22', faites: 0 } } }));
  assert.equal(close[close.findIndex((x) => x.startsWith('joueurs : ')) + 1], 'rattrapage clos : 7 matchs non repris');
});

test('T98. jumeau (R103) rattrapage hors service (enService faux), ou absent : ni rattrapage ni contre-lecture sur la carte', () => {
  for (const rattrapage of [{ enService: false, dette: { ouverte: true, reste: 12, finPrevue: '2027-01-20', close: false, nonRepris: 0 }, contreLecture: { parJour: { jour: '2026-12-22', faites: 3 } } }, undefined]) {
    const l = carteDe(DETAILS_CARTE(rattrapage));
    assert.ok(l.some((x) => x.startsWith('joueurs : ')), 'la ligne des joueurs');
    assert.ok(!l.some((x) => x.startsWith('rattrapage') || x.startsWith('contre-lecture')), JSON.stringify(l));
  }
});

test('T98. témoin (R103) temps c, pour un mutant survivant : l’historique relu comme pour la ligne des joueurs (la plus récente des passes où l’étape a tourné ; une étape sautée, ou absente, ignorée) ; un parJour de la contre-lecture d’un autre jour UTC : 0 ; joueurs hors service : aucune ligne', () => {
  const maintenant = T0 + H;
  const pas = (minutes, steps) => ({ finishedAt: iso(maintenant - minutes * 60_000), steps });
  const etape = (status, reste, faites = 3, jour = '2026-12-22') => ({ key: 'joueurs365', status, details: DETAILS_CARTE({ enService: true, dette: { ouverte: true, reste, finPrevue: '2027-01-20', close: false, nonRepris: 0 }, contreLecture: { parJour: { jour, faites } } }) });
  const lignes = (history, config = CONFIG_CARTE) => SH.lignesDe365({ maintenant, refresh: { alerts: {}, history }, config }).s365.details.filter((d) => typeof d === 'string');
  const l = lignes([pas(5, [{ key: 'essai-autre', status: 'ok', details: {} }]), pas(10, [etape('skipped', 99)]), pas(190, [etape('ok', 12)]), pas(370, [etape('ok', 55)])]);
  assert.ok(l.includes('rattrapage : 12 matchs à reprendre, fin prévue le 20/01'), JSON.stringify(l));
  const autre = lignes([pas(10, [etape('ok', 12, 4, '2026-12-21')])]);
  // Lot E2b-4c (R4c-9) : attendu changé (avant : /^contre-lecture : 0 aujourd['’]hui \(5 au plus\)$/).
  assert.ok(autre.some((x) => /^contre-lecture : 0 demandée aujourd['’]hui \(5 au plus\)$/.test(x)), JSON.stringify(autre));
  const hors = lignes([pas(10, [etape('ok', 12)])], { ...CONFIG_CARTE, joueurs365EnService: false });
  assert.ok(!hors.some((x) => x.startsWith('rattrapage') || x.startsWith('contre-lecture')), JSON.stringify(hors));
});

// ---------------------------------------------------------------------------------------------- T99 (R104, R107)
test('T99. témoin (R104, R107) E sans ses blocs E2b-4 : le sha1 d’entrée, de même AJ ; la regex de T-X9 muette sur RJ et E ; la phase 6 qui lève (FABRIQUÉ : le coup d’envoi d’une rangée de dette) : exceptions.rattrapage, la phase 7 faite (purge, nuit) ; seconde fausse : details.rattrapage recopié (enService faux), la ligne de contre-lecture d’avant en vie', async () => {
  assert.equal(sha1(sansBlocsE2b4(lireSrc('data', 'sources365', 'etapes365.js')).hors), DEPART_E);
  assert.equal(sha1(sansBlocsE2b4(fs.readFileSync(CHEMIN_AJ, 'utf8')).hors), DEPART_AJ);
  assert.doesNotMatch(lireSrc('data', 'sources365', 'rattrapageJoueurs365.js'), TX9);
  assert.doesNotMatch(lireSrc('data', 'sources365', 'etapes365.js'), TX9);
  const d1 = rangee(1, { date: '2026-12-10' });
  const d2 = kickoffQuiLeve(rangee(2, { date: '2026-12-10' }));
  const m = monde({ rangees: [d1, d2], miseEnService: MISE_DETTE, rattrapage: true, sansCopie: [d2.matchKey] });
  const s = await passer(m);
  assert.equal(typeof s.details.exceptions?.rattrapage, 'string', JSON.stringify(s.details.exceptions));
  assert.equal(appels(m, 'purger').length, 1, 'la phase 7 : la purge');
  assert.equal(s.details.nuit?.jour, '2026-12-22');
  assert.equal(typeof s.details.durees?.rattrapage, 'number');
  const aRevoir = [{ source_ref: '365:4900009', match: '2026-12-18-dom-9-ext-9', ecarts: ['goals'], paris: [pari('p9')], le: iso(T0 - JOUR), texte: 'essai. Les paris réglés sur ce match sont à revoir.' }];
  const avant = { enService: true, repriseApres: '2026-12-21T23:00:00.000Z', parJourDette: { '2026-12-21': 4 }, dette: { ouverte: true, reste: 9, plusVieux: '2026-11-30', lusAujourdhui: 0, finPrevue: '2026-12-25', close: false, nonRepris: 0, passesImmobiles: 0 }, contreLecture: { parJour: { jour: '2026-12-21', faites: 2 }, memoire: [], aRevoir, resume14j: { lus: 2, avecEcart: 1, parEcart: { goals: 1 } } } };
  const f = monde({ rangees: [], rattrapage: false });
  f.details.joueurs365 = { rattrapage: copie(avant) };
  const sf = await passer(f);
  const x = sf.details.rattrapage ?? {};
  // Lot E2b-4c (R4c-2) : attendu changé (avant : [false, avant.repriseApres, avant.parJourDette, avant.dette,
  // avant.contreLecture]) : la branche recopiée met `echecsLies: []` dans contreLecture, le reste recopié comme avant.
  assert.deepEqual([x.enService, x.repriseApres, x.parJourDette, x.dette, x.contreLecture], [false, avant.repriseApres, avant.parJourDette, avant.dette, { ...avant.contreLecture, echecsLies: [] }]);
  assert.ok(raisons(sf).includes('contre-lecture'), 'la ligne d’avant vit jusqu’à son terme');
});

test('T99. jumeau (R107) une ligne vide ajoutée hors bloc (après la fin du 1er bloc E2b-3 d’E ; en tête d’AJ) : le sha1 change', () => {
  const texteE = lireSrc('data', 'sources365', 'etapes365.js');
  const i = texteE.indexOf('// [Lot E2b-3 (23/12/2026) : ajout, fin]');
  assert.ok(i > 0, 'un bloc E2b-3');
  const j = texteE.indexOf('\n', i);
  assert.notEqual(sha1(sansBlocsE2b4(`${texteE.slice(0, j + 1)}\n${texteE.slice(j + 1)}`).hors), DEPART_E);
  assert.notEqual(sha1(sansBlocsE2b4(`\n${fs.readFileSync(CHEMIN_AJ, 'utf8')}`).hors), DEPART_AJ);
});

test('T99. témoin (R104, R99) temps c, pour un mutant survivant : seconde fausse, une ligne de contre-lecture d’avant posée il y a 8 jours : ôtée du recopié (celle d’hier gardée) ; seule : plus de raison contre-lecture', async () => {
  const ligne = (n, le) => ({ source_ref: `365:${4900000 + n}`, match: `2026-12-1${n}-dom-${n}-ext-${n}`, ecarts: ['goals'], paris: [pari(`p${n}`)], le, texte: 'essai. Les paris réglés sur ce match sont à revoir.' });
  const hier = ligne(1, iso(T0 - JOUR));
  const vieille = ligne(2, iso(T0 - 8 * JOUR));
  const avant = (aRevoir) => ({ enService: true, parJourDette: {}, dette: null, contreLecture: { parJour: { jour: '2026-12-21', faites: 2 }, memoire: [], aRevoir, resume14j: { lus: 0, avecEcart: 0, parEcart: {} } } });
  const f = monde({ rangees: [], rattrapage: false });
  f.details.joueurs365 = { rattrapage: avant([hier, vieille]) };
  const sf = await passer(f);
  assert.deepEqual(sf.details.rattrapage?.contreLecture?.aRevoir, [hier]);
  assert.ok(raisons(sf).includes('contre-lecture'), 'TÉMOIN : la ligne d’hier en vie');
  const g = monde({ rangees: [], rattrapage: false });
  g.details.joueurs365 = { rattrapage: avant([vieille]) };
  const sg = await passer(g);
  assert.deepEqual(sg.details.rattrapage?.contreLecture?.aRevoir, []);
  assert.ok(!raisons(sg).includes('contre-lecture'), JSON.stringify(sg.alert));
});

// ---------------------------------------------------------------------------------------------- T100 (R105)
test('T100. témoin (R105) fichier changé, trois rangées écrites sans extrait (seconde par défaut) : nommées dans details.rattrapage.relancesSansExtrait, « 3 relances sans extrait : rien à refaire sans requête. » au résumé, 0 requête', async () => {
  const rs = [1, 2, 3].map((n) => {
    const r = rangee(n);
    r.marque = JSON.stringify(marqueDe(r));
    return r;
  });
  const m = monde({ rangees: rs, corrections: RELIE, nonRelies: rs.map(deLaListe) });
  m.details.joueurs365 = CHANGE();
  const s = await passer(m);
  assert.equal(s.details.relances.relancesSansExtrait, 3, 'TÉMOIN : trois relances sans extrait');
  assert.deepEqual(m.feuilles, []);
  assert.deepEqual(s.details.rattrapage?.relancesSansExtrait, rs.map((r) => r.source_ref));
  assert.ok(s.summary.includes('3 relances sans extrait : rien à refaire sans requête.'), s.summary);
});

test('T100. jumeau (R105) les mêmes, à extrait (T20 de C-3) : relancées (passées à ecrire), 0 requête', async () => {
  const { rs, m } = relances365();
  await passer(m);
  const ecrites = appels(m, 'ecrire').flatMap(([es]) => es.map((e) => e.source_ref));
  assert.deepEqual(rs.map((r) => ecrites.includes(r.source_ref)), [true, true, true]);
  assert.deepEqual(m.feuilles, []);
});

// ==================================================================================================== temps (c) : deux survivants de P
// Lot E2b-4 (temps c, 24/12/2026 ; « un survivant appelle un témoin de plus ») : deux mutants des listes d'E2b-3 et d'E2b-3b,
// tués par P jusqu'à E2b-3c, survivent à P sur le code final : quand les liens sont là, le code neuf les masque (R92 :
// ordreDUneFile365 remet les pannes d'avant en fin ; lierJ365 souffle une fois par 25 rangées). P ne change pas : leurs
// témoins sont ici, liens absents (passer(m, { liens: false }) : l'ordre et les souffles d'E2b-3 seuls).
/** Les souffles de l'étape (setImmediate appelé depuis etapes365.js) pendant `f` ; setImmediate rendu en finally (P:1047-1061, recopié). */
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

test('T26. témoin (4a) temps c, pour un mutant survivant de P (mutants-e2b3-etape.json l. 36, R75) : liens absents (l’ordre d’E2b-3), la panne d’avant lue en dernier', async () => {
  const rs = trois();
  const m = monde({ rangees: rs });
  m.details.joueurs365 = { enPanne: [rs[0].source_ref] };
  const s = await passer(m, { liens: false });
  assert.equal(s.details.liens, 'indisponible', 'TÉMOIN : p.liens absent, l’ordre de R92 non pris');
  assert.deepEqual(m.feuilles, [rs[1].gameId, rs[2].gameId, rs[0].gameId]);
});

test('T103. témoin (4a) temps c, pour un mutant survivant de P (mutants-e2b3b-etape.json l. 86, mineur 12 i) : liens absents (lierJ365 ne souffle pas), sous l’arrêt du jour, 25 rangées sans marque : au moins un souffle de plus que 25 rangées écrites (la boucle des extraits)', async () => {
  const jeunes = (marquer) => Array.from({ length: 25 }, (_, i) => {
    const r = rangee(i + 1, { kickoff: iso(T0 - 47 * H) });
    if (marquer) r.marque = JSON.stringify(marqueDe(r));
    return r;
  });
  const compter = async (rangees) => {
    const m = monde({ rangees });
    m.details.joueurs365 = { arretDuJour: { jour: '2026-12-22', nature: 'limite', statut: 429, le: iso(T0 - 2 * H), jusqua: iso(T0 + 6 * H) } };
    let s = null;
    const n = await enComptantLesSouffles(async () => {
      s = await passer(m, { liens: false });
    });
    return { n, s, m };
  };
  const selection = await compter(jeunes(true)); // 25 rangées vues, aucune reprise
  const extraits = await compter(jeunes(false)); // + la boucle des extraits ; la phase 5 arrêtée avant sa boucle
  // Lot E2b-4b (R4b-1 c ; forme neuve, nommée au rapport) : sous l'arrêt du jour, la phase 5 ne lie plus rien : aucun lien
  // tenté, details.liens absent (E:3897 suit un lien tenté) ; lierJ365 ne souffle donc pas, comme au départ.
  assert.equal(extraits.s.details.liens, undefined, 'TÉMOIN : sous l’arrêt du jour, aucun lien tenté (lierJ365 pas appelé, sans souffle)');
  assert.equal(extraits.s.details.courant.arret?.raison, 'arret-du-jour', 'TÉMOIN : sous l’arrêt du jour');
  assert.deepEqual(extraits.m.feuilles, []);
  assert.ok(extraits.n >= selection.n + 1, `extraits : ${extraits.n} contre ${selection.n}`);
});

// ==================================================================================================== Lot E2b-4b
// Lot E2b-4b (24/12/2026 ; consigne e2b/consignes/C-4-amendement-B.md § 2 à 4) : les témoins et jumeaux des règles R4b-1
// à R4b-6 et R4b-8 (R4b-7 : dans K ; m11 à m13 : dans O), dans l'ordre des règles. Chaque essai neuf injecte la seconde
// constante (`rattrapage`, jamais par J). Au départ (E 722e01df, LP 31326700, AJ cb7fe0bb, SH ea71afc3), les témoins sont
// rouges par une assertion ; les jumeaux et les « sans code » sont verts. Mutants : essais-tmp/e2b4b/mutants-e2b4b-*.json.

/** R4b-1 : l'objet du lien d'une rangée (etapes365.js:1250, objetDuLien365, recopié). */
const objetDe = (r) => ({ league: r.league, date: r.date, home: { teamId: r.home_id ?? null }, away: { teamId: r.away_id ?? null }, source_ref: r.source_ref, gameId: r.gameId });
/** R4b-1 : 50 rangées de dette (du 12/12 au 30/11, quatre par jour ; la mise en service au 15/12). */
const detteT89 = () => Array.from({ length: 50 }, (_, k) => rangee(201 + k, { date: jourDecale('2026-12-12', -Math.floor(k / 4)) }));
/** R4b-1 : des liens FABRIQUÉS qui comptent leurs appels sur les rangées de `refs` (des source_ref) ; aucun lien rendu. */
function liensQuiComptent(refs) {
  const l = { n: 0 };
  l.liensDe = (x) => {
    if (refs.has(x?.source_ref)) l.n += 1;
    return AUCUN;
  };
  return l;
}
/**
 * R4b-1 c : des lecteurs FABRIQUÉS aux tailles de L7 (LT) pour `rangees` (2 500) : 1 118 entrées (les 1 118 premières
 * rangées, à leurs teamId) ; 98 paris, 99 sélections 1N2 aux noms « nom-<id> » (clubDuMagasin rend l'id : tout club
 * reconnu), la j-ième visant la rangée 11 j (j < 90 : une entrée) ou 1 118 + 10 (j - 90) (hors des entrées : la règle
 * d'`avec`) ; aucun pronostic gelé. Les lectures comptées.
 */
function lecteursT89(rangees) {
  const compte = { entrees: 0, paris: 0, geles: 0 };
  const entrees = rangees.slice(0, 1118).map(objetDe);
  const cible = (j) => (j < 90 ? rangees[11 * j] : rangees[1118 + 10 * (j - 90)]);
  const bets = Array.from({ length: 98 }, (_, b) => ({ id: `c-${b}`, status: 'pending', legs: [] }));
  for (let j = 0; j < 99; j += 1) {
    const r = cible(j);
    bets[j % 98].legs.push({ league: r.league, commenceTime: `${r.date}T15:00:00.000Z`, homeName: `nom-${r.home_id}`, awayName: `nom-${r.away_id}`, status: 'pending', market: '1N2', pick: 'essai', odds: 2 });
  }
  const lecteurs = {
    paris: () => {
      compte.paris += 1;
      return bets;
    },
    clubDuMagasin: (nom) => (typeof nom === 'string' && nom.startsWith('nom-') ? nom.slice(4) : null),
    pronosticsGeles: () => {
      compte.geles += 1;
      return [];
    },
    entrees: () => {
      compte.entrees += 1;
      return entrees;
    }
  };
  return { compte, lecteurs, liees: new Set(Array.from({ length: 99 }, (_, j) => cible(j).gameId)) };
}

// ---------------------------------------------------------------------------------------------- R4b-1 (n° 1)
test('T89. témoin (4b) (R4b-1 c, d) a. seconde vraie, mise en service au 15/12, dette de 50 rangées (12/12 au 30/11), liens faux qui comptent : sous l’arrêt du jour (hérité), 20 lues en phase 5, 160 requêtes du jour, au seuil du budget, à la reprise, le jour M : 0 appel sur la dette, coutDesLiens.rattrapage.appels 0 (départ : 50 appels)', async () => {
  const cas = [
    ['arrêt du jour hérité', { avant: { arretDuJour: SOUS_ARRET() } }, 'arret-du-jour', 0],
    ['20 lues en phase 5', { courant: 20 }, 'plafond-passe', 20],
    ['160 requêtes du jour', { avant: { parJour: { jour: '2026-12-22', requetes: 160, ecrits: 0 } } }, 'plafond-jour', 0],
    ['au seuil du budget', { courant: 4, depense: 161 }, 'budget', 4],
    ['à la reprise', { courant: 5, avant: { arretDuJour: { ...ARRET_PASSE } } }, 'reprise', 5],
    ['le jour M', { t: Date.parse('2026-12-15T16:00:00.000Z') }, null, 0]
  ];
  const vu = [];
  for (const [nom, o, raison, feuilles] of cas) {
    const ds = detteT89();
    const cs = Array.from({ length: o.courant ?? 0 }, (_, k) => rangee(1 + k));
    const l = liensQuiComptent(new Set(ds.map((r) => r.source_ref)));
    const m = monde({ rangees: [...cs, ...ds], miseEnService: MISE_DETTE, rattrapage: true, liens: l.liensDe });
    if (o.avant) m.details.joueurs365 = copie(o.avant);
    const s = await passer(m, { t: o.t ?? T0, depense: o.depense ?? 0 });
    assert.equal(m.feuilles.length, feuilles, `TÉMOIN ${nom} : ${feuilles} feuilles (${JSON.stringify(s.details.rattrapage?.arret)})`);
    if (raison) assert.equal(s.details.rattrapage?.arret?.raison, raison, `TÉMOIN ${nom} : arrêt ${raison} en phase 6`);
    else assert.equal(s.details.rattrapage?.dette?.ouverte, false, `TÉMOIN ${nom} : la dette fermée le jour M`);
    vu.push([nom, l.n, s.details.coutDesLiens?.rattrapage?.appels ?? null]);
  }
  assert.deepEqual(vu, cas.map(([nom]) => [nom, 0, 0]));
});

/** R4b-1 : 30 rangées du courant (le 20/12 à 15 h, 49 h avant T0). */
const trente = () => Array.from({ length: 30 }, (_, k) => rangee(301 + k));

test('T89. témoin (4b) (R4b-1 c, d) b. seconde fausse, 30 rangées du courant, liens faux qui comptent : la phase 5 sous l’arrêt du jour, la santé du client qui lève, 160 requêtes du jour : 0 appel, coutDesLiens.courant.appels 0 (départ : 30 appels)', async () => {
  const cas = [
    ['arrêt du jour', { avant: { arretDuJour: SOUS_ARRET() } }, 'arret-du-jour'],
    ['santé qui lève', { santeLeve: true }, 'sante'],
    ['160 requêtes du jour', { avant: { parJour: { jour: '2026-12-22', requetes: 160, ecrits: 0 } } }, 'plafond-jour']
  ];
  const vu = [];
  for (const [nom, o, raison] of cas) {
    const cs = trente();
    const l = liensQuiComptent(new Set(cs.map((r) => r.source_ref)));
    const m = monde({ rangees: cs, rattrapage: false, santeLeve: o.santeLeve ?? false, liens: l.liensDe });
    if (o.avant) m.details.joueurs365 = copie(o.avant);
    const s = await passer(m);
    assert.equal(s.details.courant.arret?.raison, raison, `TÉMOIN ${nom} : arrêt ${raison} en phase 5`);
    assert.deepEqual(m.feuilles, [], `TÉMOIN ${nom} : 0 feuille`);
    vu.push([nom, l.n, s.details.coutDesLiens?.courant?.appels ?? null]);
  }
  assert.deepEqual(vu, cas.map(([nom]) => [nom, 0, 0]));
});

test('T89. témoin (4b) (R4b-1 d) b, part du jumeau (code neuf) : le même monde sans arrêt : 20 feuilles, les 30 liées (TÉMOIN), coutDesLiens.courant { appels 30, objets 30, ms }, rattrapage { appels 0, objets 0 }', async () => {
  const cs = trente();
  const l = liensQuiComptent(new Set(cs.map((r) => r.source_ref)));
  const m = monde({ rangees: cs, rattrapage: false, liens: l.liensDe });
  const s = await passer(m);
  assert.equal(m.feuilles.length, 20, 'TÉMOIN : sans arrêt, 20 feuilles');
  assert.equal(l.n, 30, 'TÉMOIN : sans arrêt, les 30 liées');
  const c = s.details.coutDesLiens;
  assert.deepEqual([c?.courant?.appels, c?.courant?.objets, typeof c?.courant?.ms, c?.rattrapage?.appels, c?.rattrapage?.objets], [30, 30, 'number', 0, 0], JSON.stringify(c));
});

test('T89. témoin (4b) (R4b-1 b, c, d) c. FABRIQUÉ aux tailles de L7 (99 sélections, 1 118 entrées) : passer prend liensObjet, le vrai creerLiensParis365 entier ; seconde vraie, 2 500 rangées de dette : coutDesLiens.rattrapage { appels 2 501, objets 2 500, ms < 2 000 }, entrees et paris lus une fois, 20 feuilles toutes liées (départ : rouge sur indexDesLiens)', async (t) => {
  const LPX = await importer('data', 'sources365', 'liensParis365.js');
  const rangees = Array.from({ length: 2500 }, (_, k) => rangee(k + 1, { date: jourDecale('2026-12-12', -(k % 13)) }));
  const l0 = LPX.creerLiensParis365(lecteursT89(rangees).lecteurs);
  assert.deepEqual(l0.liensDe(objetDe(rangees[0])).paris.map((x) => x.id), ['c-0'], 'TÉMOIN : le monde FABRIQUÉ lie la 1re rangée');
  assert.equal(typeof l0.indexDesLiens, 'function', 'indexDesLiens : un ajout de LP (R4b-1 a)');
  const { compte, lecteurs, liees } = lecteursT89(rangees);
  const m = monde({ rangees, miseEnService: MISE_DETTE, rattrapage: true });
  const debut = performance.now();
  const s = await passer(m, { liensObjet: LPX.creerLiensParis365(lecteurs) });
  const duree = performance.now() - debut;
  const c = s.details.coutDesLiens;
  t.diagnostic(`T89 (4b) c : ${JSON.stringify(c)} ; lectures ${JSON.stringify(compte)} ; passe ${Math.round(duree)} ms`);
  assert.equal(s.details.liens, undefined, `les liens disponibles (${s.details.liens})`);
  assert.deepEqual([c?.rattrapage?.appels, c?.rattrapage?.objets, c?.courant?.appels, c?.courant?.objets], [2501, 2500, 0, 0], JSON.stringify(c));
  assert.ok(c.rattrapage.ms < 2000, `${c.rattrapage.ms} ms`);
  assert.deepEqual([compte.entrees, compte.paris], [1, 1], JSON.stringify(compte));
  assert.equal(m.feuilles.length, 20);
  assert.ok(m.feuilles.every((g) => liees.has(g)), 'les 20 feuilles : des rangées liées d’abord');
});

test('T89. jumeau (4b) (R4b-1 a, b) FABRIQUÉ plus petit (10 sélections, 30 rencontres, 40 rangées : liées à un pari buteur, à un pari 1N2, à un pronostic gelé, sans lien, deux clubs inconnus) : le vrai creerLiensParis365 entier, puis réduit à { liensDe } : mêmes feuilles, même ordre, deux passes (seconde vraie, mise en service au 15/12)', async () => {
  const LPX = await importer('data', 'sources365', 'liensParis365.js');
  const rangees = () => [...Array.from({ length: 8 }, (_, k) => rangee(1 + k)), ...Array.from({ length: 32 }, (_, k) => rangee(9 + k, { date: jourDecale('2026-12-12', -Math.floor(k / 3)) }))];
  const lecteursDe = (rs) => {
    const leg = (n, market) => {
      const r = rs[n - 1];
      return { league: r.league, commenceTime: `${r.date}T15:00:00.000Z`, homeName: `nom-${r.home_id}`, awayName: `nom-${r.away_id}`, status: 'pending', market, pick: 'essai', odds: 2 };
    };
    const inconnue = (n) => ({ ...leg(n, '1N2'), homeName: `inconnu-${n}` });
    const bets = [
      { id: 'b1', status: 'pending', legs: [leg(5, BUTEUR)] }, { id: 'b2', status: 'pending', legs: [leg(20, BUTEUR)] }, { id: 'b3', status: 'pending', legs: [leg(35, BUTEUR)] },
      { id: 'b4', status: 'pending', legs: [leg(2, '1N2')] }, { id: 'b5', status: 'pending', legs: [leg(12, '1N2'), leg(25, '1N2')] }, { id: 'b6', status: 'pending', legs: [leg(31, '1N2')] },
      { id: 'b7', status: 'pending', legs: [leg(38, '1N2')] }, { id: 'b8', status: 'pending', legs: [inconnue(3)] }, { id: 'b9', status: 'pending', legs: [inconnue(15)] }
    ];
    const r18 = rs[17];
    const cle18 = LPX.cleGelee365(r18.home_id, r18.away_id, r18.date);
    const entrees = rs.slice(0, 30).map(objetDe);
    return {
      paris: () => bets,
      clubDuMagasin: (nom) => (typeof nom === 'string' && nom.startsWith('nom-') ? nom.slice(4) : null),
      pronosticsGeles: (cle) => (cle === cle18 ? [{ fixtureKey: cle18, marketKey: '1x2', league: 'Serie A', date: r18.date }] : []),
      entrees: () => entrees
    };
  };
  const deuxPasses = async (reduit) => {
    const rs = rangees();
    const m = monde({ rangees: rs, miseEnService: MISE_DETTE, rattrapage: true });
    const ids = [];
    for (const t of [T0, T0 + 3 * H]) {
      const entier = LPX.creerLiensParis365(lecteursDe(rs));
      await passer(m, { t, liensObjet: reduit ? { liensDe: entier.liensDe } : entier });
      ids.push([...m.feuilles]);
    }
    return { rs, ids };
  };
  const a = await deuxPasses(false);
  const b = await deuxPasses(true);
  const g = (n) => a.rs[n - 1].gameId;
  // TÉMOIN (retouché au temps (a), sur l'ordre observé au départ) : en phase 5, la liée au pari buteur, puis la liée au
  // pari 1N2 ; en phase 6, les sept dettes liées (paris, pronostic gelé de la 18) d'abord, dans l'ordre de R72 (la phase 6
  // ne met pas la buteur en tête : E:3446, `enFile` sans `lien`).
  assert.deepEqual([a.ids[0].slice(0, 2), a.ids[0].slice(8, 15)], [[g(5), g(2)], [12, 18, 20, 25, 31, 35, 38].map(g)], `TÉMOIN : les liées d’abord (${JSON.stringify(a.ids[0])})`);
  assert.deepEqual(a.ids, b.ids);
});

// ---------------------------------------------------------------------------------------------- R4b-2 (n° 2)
test('T95. témoin (4b) (R4b-2) FABRIQUÉ (le but de la 9e donné à un autre, R:1477) : liensDe qui lève, une candidate de la contre-lecture : 0 feuille, rien en mémoire ; à la passe suivante (+ 3 h), les liens bons, un pari lié : 1 feuille, sa ligne aRevoir, raison contre-lecture (départ : 1 feuille, puis 0)', async () => {
  const a = ecriteAvecExtrait(1);
  const m = monde({ rangees: [a.r], extraits: { [a.r.matchKey]: a.extrait }, rattrapage: true, reponses: (g) => reponse(g, butDonneAUnAutre), liens: () => {
    throw new Error('essai : liensDe lève');
  } });
  const s1 = await passer(m);
  assert.equal(s1.details.liens, 'indisponible', 'TÉMOIN : les liens indisponibles');
  const vu = [m.feuilles.length, (s1.details.rattrapage?.contreLecture?.memoire ?? []).length];
  m.liens = liensDe({ [a.r.source_ref]: [pari('pari-1')] });
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.equal(s2.details.liens, undefined, 'TÉMOIN : les liens bons');
  vu.push(m.feuilles.length, (s2.details.rattrapage?.contreLecture?.aRevoir ?? []).map((x) => x.source_ref), raisons(s2).includes('contre-lecture'));
  assert.deepEqual(vu, [0, 0, 1, [a.r.source_ref], true]);
});

// ---------------------------------------------------------------------------------------------- R4b-3 (n° 3)
test('T94. témoin (4b) (R4b-3) une candidate de la contre-lecture (écrite et lue il y a 50 h, à extrait) en 404 : à T0, + 3 h, + 6 h : 1, 0, 0 feuille, parJour.faites 1 ; + 24 h : 1 ; + 48 h : 0 (départ : 1, 1, 1, faites 0)', async () => {
  const k = ecriteAvecExtrait(1);
  const m = monde({ rangees: [k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true, reponses: () => erreur('introuvable', 404) });
  const s0 = await passer(m);
  assert.deepEqual(m.feuilles, [k.r.gameId], 'TÉMOIN : la candidate demandée à T0 (404)');
  const vu = [m.feuilles.length];
  let s = s0;
  for (const t of [T0 + 3 * H, T0 + 6 * H]) {
    s = await passer(m, { t });
    vu.push(m.feuilles.length);
  }
  const parJour = s.details.rattrapage?.contreLecture?.parJour ?? null;
  for (const t of [T0 + 24 * H, T0 + 48 * H]) {
    await passer(m, { t });
    vu.push(m.feuilles.length);
  }
  assert.deepEqual([vu, parJour], [[1, 0, 0, 1, 0], { jour: '2026-12-22', faites: 1 }]);
});

test('T94. témoin (4b) (R4b-3) part du jumeau (code neuf) : une candidate liée à un pari, un 503 à T0 : dans contreLecture.echecsLies et au résumé ; à + 24 h, la feuille bonne : relue, plus dans echecsLies ni au résumé', async () => {
  const l = ecriteAvecExtrait(2);
  const w = monde({ rangees: [l.r], extraits: { [l.r.matchKey]: l.extrait }, rattrapage: true, liens: liensDe({ [l.r.source_ref]: [pari('p2', '1N2')] }), reponses: (g, x) => (x.t < T0 + 24 * H ? erreur('serveur', 503) : undefined) });
  const e1 = await passer(w);
  assert.deepEqual(w.feuilles, [l.r.gameId], 'TÉMOIN : la candidate liée demandée (503)');
  assert.ok(JSON.stringify(e1.details.rattrapage?.contreLecture?.echecsLies ?? null).includes(l.r.source_ref), JSON.stringify(e1.details.rattrapage?.contreLecture));
  // Lot E2b-4c (R4c-8) : attendu changé (avant : /Contre-lecture en échec sur 1 matchs? liés? à vos paris : relue plus tard\./).
  assert.match(e1.summary, /Contre-lecture en échec sur 1 matchs? liés? à vos paris ou pronostics : relue plus tard\./);
  const e2 = await passer(w, { t: T0 + 24 * H });
  assert.deepEqual(w.feuilles, [l.r.gameId], '+ 24 h : relue');
  assert.ok(!JSON.stringify(e2.details.rattrapage?.contreLecture?.echecsLies ?? null).includes(l.r.source_ref), 'la réussite : plus dans echecsLies');
  assert.doesNotMatch(e2.summary, /Contre-lecture en échec/);
});

test('T94. jumeau (4b) (R4b-3) un 503 à T0, la feuille bonne à + 24 h : relue, comparée, son entrée en mémoire sans echec (écarts vides)', async () => {
  const k = ecriteAvecExtrait(1);
  const m = monde({ rangees: [k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true, reponses: (g, x) => (x.t < T0 + 24 * H ? erreur('serveur', 503) : undefined) });
  await passer(m);
  assert.deepEqual(m.feuilles, [k.r.gameId]);
  const s = await passer(m, { t: T0 + 24 * H });
  assert.deepEqual(m.feuilles, [k.r.gameId], '+ 24 h : relue');
  const x = (s.details.rattrapage?.contreLecture?.memoire ?? []).find((y) => y.source_ref === k.r.source_ref && y.le === iso(T0 + 24 * H));
  assert.deepEqual([x?.ecarts, Object.hasOwn(x ?? {}, 'echec')], [[], false], JSON.stringify(s.details.rattrapage?.contreLecture));
});

// ---------------------------------------------------------------------------------------------- R4b-4 (n° 4, m10)
test('T92. témoin (4b) (R4b-4) monde de R:795 : la borne à t (T0 + 3 h) ; à t + 24 h, un 429 : la borne égale, 0 sortie ; le lendemain (l’arrêt du jour fini), un 429 : égale ; puis la feuille réelle : écrite, hors de bornes (départ : deux sorties, plus demandée)', async () => {
  const q = rangee(2);
  const w = monde({ rangees: [q], rattrapage: false, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : x.t < T0 + 75 * H ? erreur('limite', 429) : undefined) });
  await passes(w, 3);
  assert.equal(w.details.joueurs365.bornes[q.matchKey]?.depuis, iso(T0 + 3 * H), 'TÉMOIN : la borne posée à T0 + 3 h');
  const suite = [];
  for (const t of [T0 + 27 * H, T0 + 51 * H, T0 + 75 * H]) {
    const s = await passer(w, { t });
    if (t === T0 + 27 * H) assert.deepEqual([w.feuilles, s.details.arretDuJour?.nature], [[q.gameId], 'limite'], 'TÉMOIN : la sortie demandée, l’arrêt du jour du 429');
    suite.push([w.feuilles.length, s.details.bornes[q.matchKey]?.depuis ?? null, s.details.sortiesDeBorne?.[q.matchKey]?.n ?? 0]);
  }
  assert.deepEqual(suite, [[1, iso(T0 + 3 * H), 0], [1, iso(T0 + 3 * H), 0], [1, null, 0]]);
  assert.equal(lireMarque(q.marque)?.etat, 'ecrit', 'la feuille réelle : écrite');
});

test('T92. témoin (4b) (R4b-4, m10) monde de R:795, une borne à t (T0 + 3 h), un 404 à sa sortie (une nature bornée : la sortie comptée, la borne reposée) : misDeCote[].depuis = t, le libellé d’avant (départ : rajeunie, « nouveau problème »)', async () => {
  const r = rangee(3);
  const a = monde({ rangees: [r], rattrapage: false, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : erreur('introuvable', 404)) });
  await passes(a, 3);
  const sa = await passer(a, { t: T0 + 27 * H });
  assert.deepEqual(a.feuilles, [r.gameId], 'TÉMOIN : la sortie demandée (404)');
  assert.deepEqual([sa.details.sortiesDeBorne?.[r.matchKey]?.n, sa.details.bornes[r.matchKey]?.depuis], [1, iso(T0 + 27 * H)], 'TÉMOIN : un 404 compte sa sortie, la borne reposée (les 24 h lisent depuis)');
  assert.equal(sa.alert?.value?.raisonsDepuis?.['mis-de-cote'], iso(T0 + 3 * H), 'TÉMOIN : la raison mis-de-cote datée de t');
  assert.equal(sa.alert.value.misDeCote.find((x) => x.match_key === r.matchKey)?.depuis, iso(T0 + 3 * H), JSON.stringify(sa.alert.value.misDeCote));
  assert.equal(A.libelleAlerteJoueurs365(sa.alert.value, T0 + 27 * H + 60_000), LIBELLE);
});

test('T92. témoin (4b) (R4b-4) parts du jumeau (code neuf) : une borne du courant, la feuille réelle à sa sortie et un verrou de l’écrivain (errcode 5) ; une borne de la dette (seconde vraie, mise en service au 15/12), un 503 à sa sortie ; une autre, un verrou de l’écrivain : la borne égale (depuis T0 + 3 h), 0 sortie', async () => {
  const sansMembresAvant = (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : undefined);
  const verrouALaSortie = (e, x) => (x.t >= T0 + 27 * H ? erreurDeBase(5, 'database is locked') : false);
  const sortie = async (r, o) => {
    const w = monde({ rangees: [r], ...o });
    await passes(w, 3);
    assert.equal(w.details.joueurs365.bornes[r.matchKey]?.depuis, iso(T0 + 3 * H), `TÉMOIN ${r.matchKey} : la borne posée à T0 + 3 h`);
    const s = await passer(w, { t: T0 + 27 * H });
    assert.deepEqual(w.feuilles, [r.gameId], `TÉMOIN ${r.matchKey} : la sortie demandée`);
    return [s.details.bornes[r.matchKey]?.depuis ?? null, s.details.sortiesDeBorne?.[r.matchKey]?.n ?? 0];
  };
  const vu = [
    await sortie(rangee(5), { rattrapage: false, reponses: sansMembresAvant, ecrireLeve: verrouALaSortie }),
    await sortie(rangee(6, { date: '2026-12-10' }), { miseEnService: MISE_DETTE, rattrapage: true, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : erreur('serveur', 503)) }),
    await sortie(rangee(7, { date: '2026-12-10' }), { miseEnService: MISE_DETTE, rattrapage: true, reponses: sansMembresAvant, ecrireLeve: verrouALaSortie })
  ];
  assert.deepEqual(vu, [[iso(T0 + 3 * H), 0], [iso(T0 + 3 * H), 0], [iso(T0 + 3 * H), 0]]);
});

test('T92. jumeau (4b) (R4b-4) une borne du courant, un 404 à chaque sortie (une nature bornée, qui tient au match) : une sortie chacune, puis plus jamais', async () => {
  const r = rangee(8);
  const w = monde({ rangees: [r], rattrapage: false, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : erreur('introuvable', 404)) });
  await passes(w, 3);
  const suite = [];
  for (const t of [T0 + 27 * H, T0 + 51 * H, T0 + 75 * H, T0 + 99 * H]) {
    const s = await passer(w, { t });
    suite.push([w.feuilles.length, s.details.sortiesDeBorne?.[r.matchKey]?.n ?? 0]);
  }
  assert.deepEqual(suite, [[1, 1], [1, 2], [0, 2], [0, 2]]);
});

// ---------------------------------------------------------------------------------------------- R4b-5 (n° 5)
/** R4b-5 : une valeur d'alerte FABRIQUÉE, la raison contre-lecture datée de 5 jours, une ligne de contre-lecture datée `le`. */
const valeurR4b5 = (le) => ({ depuis: iso(T0 - 5 * JOUR), raisons: ['contre-lecture'], raisonsDepuis: { 'contre-lecture': iso(T0 - 5 * JOUR) }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [],
  contreLecture: [{ source_ref: '365:4900001', match: '2026-12-18-dom-1-ext-1', ecarts: ['goals'], paris: [pari('p1')], le, texte: 'essai. Les paris réglés sur ce match sont à revoir.' }], updatedAt: iso(T0) });

test('T97. témoin (4b) (R4b-5) la raison contre-lecture datée de 5 jours, une ligne de value.contreLecture d’il y a 1 h : « nouveau problème » (départ : le libellé d’avant)', () => {
  assert.equal(A.libelleAlerteJoueurs365(valeurR4b5(iso(T0 - 26 * H)), T0), LIBELLE, 'TÉMOIN : une ligne de 26 h, le libellé d’avant');
  assert.equal(A.libelleAlerteJoueurs365(valeurR4b5(iso(T0 - H)), T0), NOUVEAU);
});

test('T97. jumeau (4b) (R4b-5) la même raison, une ligne de 25 h, ou dans le futur : le libellé d’avant', () => {
  assert.equal(A.libelleAlerteJoueurs365(valeurR4b5(iso(T0 - 25 * H)), T0), LIBELLE);
  assert.equal(A.libelleAlerteJoueurs365(valeurR4b5(iso(T0 + H)), T0), LIBELLE);
});

// ---------------------------------------------------------------------------------------------- R4b-6 (n° 6, m14 ; sans code)
test('T96. témoin (4b) sans code (R4b-6) seconde vraie, mise en service au 15/12, une dette de 5, parJour.requetes à 159 : 1 feuille, arrêt plafond-jour, pas de raison dette ; + 3 h : 0', async () => {
  const m = monde({ rangees: detteDe(5), miseEnService: MISE_DETTE, rattrapage: true });
  m.details.joueurs365 = { parJour: { jour: '2026-12-22', requetes: 159, ecrits: 0 } };
  const s = await passer(m);
  assert.equal(m.feuilles.length, 1);
  assert.equal(s.details.rattrapage?.arret?.raison, 'plafond-jour', JSON.stringify(s.details.rattrapage?.arret));
  assert.ok(!raisons(s).includes('dette'), JSON.stringify(s.alert));
  await passer(m, { t: T0 + 3 * H });
  assert.equal(m.feuilles.length, 0, '+ 3 h : 0');
});

test('T96. jumeau (4b) sans code (R4b-6) le même monde, parJour.requetes à 100 : 5 feuilles', async () => {
  const m = monde({ rangees: detteDe(5), miseEnService: MISE_DETTE, rattrapage: true });
  m.details.joueurs365 = { parJour: { jour: '2026-12-22', requetes: 100, ecrits: 0 } };
  await passer(m);
  assert.equal(m.feuilles.length, 5);
});

test('T94. témoin (4b) sans code (m14) sept candidates de la contre-lecture (écrites et lues il y a 50 h à T0) : cinq faites le 22/12 à 20 h UTC ; à 23 h 30 UTC (le 23 à Paris) : 0 ; le 23 à 0 h 30 UTC : 2 ; mise en service au 23/12, une rangée de dette : le 22 à 23 h 30 UTC (le jour M à Paris), rien demandé (TÉMOIN : le 24 à 10 h UTC, demandée)', async () => {
  const ks = ['15:00', '14:00', '13:00', '12:00', '11:00', '10:00', '09:00'].map((heure, i) => ecriteAvecExtrait(i + 1, { heure }));
  const m = monde({ rangees: ks.map((x) => x.r), extraits: Object.fromEntries(ks.map((x) => [x.r.matchKey, x.extrait])), rattrapage: true });
  const vu = [];
  for (const t of ['2026-12-22T20:00:00.000Z', '2026-12-22T23:30:00.000Z', '2026-12-23T00:30:00.000Z']) {
    await passer(m, { t });
    vu.push(m.feuilles.length);
  }
  assert.deepEqual(vu, [5, 0, 2]);
  const dette = () => monde({ rangees: [rangee(11, { date: '2026-12-10' })], miseEnService: '2026-12-23', rattrapage: true });
  const lendemain = dette();
  await passer(lendemain, { t: '2026-12-24T10:00:00.000Z' });
  assert.equal(lendemain.feuilles.length, 1, 'TÉMOIN : le lendemain de M, la dette demandée');
  const d = dette();
  const sd = await passer(d, { t: '2026-12-22T23:30:00.000Z' });
  assert.equal(d.feuilles.length, 0, 'le jour M à Paris : rien demandé');
  assert.equal(sd.details.rattrapage?.dette?.ouverte, false);
});

// ---------------------------------------------------------------------------------------------- R4b-8 (n° 8, les mineurs)
/** m1 : FABRIQUÉ, une rangée dont la marque lève à la lecture (rendue sans copie) : la phase 3 lève à sa sélection (E:3028). */
function marqueQuiLeve(r) {
  Object.defineProperty(r, 'marque', { enumerable: true, configurable: true, get() {
    throw new TypeError('essai : la marque lève à la lecture');
  } });
  return r;
}
/** m1 : les souffles d'une passe (mise en service au 15/12) : `nDette` rangées de dette (11/12 au 30/11), une du courant dont la marque lève. */
async function soufflesM1(nDette, rattrapage) {
  const x = marqueQuiLeve(rangee(1, { date: '2026-12-20' }));
  const ds = Array.from({ length: nDette }, (_, k) => rangee(100 + k, { date: jourDecale('2026-12-11', -Math.floor(k / 3)) }));
  const m = monde({ rangees: [...ds, x], miseEnService: MISE_DETTE, rattrapage, sansCopie: [x.matchKey] });
  let s = null;
  const n = await enComptantLesSouffles(async () => {
    s = await passer(m);
  });
  assert.equal(typeof s.details.exceptions?.extraits, 'string', `TÉMOIN (${nDette}) : la phase 3 lève (${JSON.stringify(s.details.exceptions)})`);
  assert.equal(appels(m, 'liste').some(([o]) => o?.depuis === J.DEBUT_JOUEURS_365), rattrapage, `TÉMOIN (${nDette}) : la liste depuis le 30/11 lue si et seulement si la seconde est vraie`);
  assert.deepEqual(m.feuilles, [], `TÉMOIN (${nDette}) : 0 feuille`);
  return n;
}

test('T103. témoin (4b) (m1) FABRIQUÉ (une rangée du courant dont la marque lève à la lecture : la phase 3 lève à sa sélection, rien d’autre ne parcourt la dette) : seconde vraie, 25 rangées de dette (11/12 au 30/11) : un souffle de plus que sans elles (la boucle de la lecture depuis le 30/11, E:3005)', async () => {
  const avec = await soufflesM1(25, true);
  const sans = await soufflesM1(0, true);
  assert.equal(avec, sans + 1, `avec la dette : ${avec}, sans : ${sans}`);
});

test('T103. jumeau (4b) (m1) seconde fausse, les mêmes mondes : autant de souffles', async () => {
  const avec = await soufflesM1(25, false);
  const sans = await soufflesM1(0, false);
  assert.equal(avec, sans, `avec la dette : ${avec}, sans : ${sans}`);
});

test('T90. témoin (4b) (m2) FABRIQUÉ, un appel du magasin qui lève hors des try de ses phases (aEcritDepuis, l’annuaire, phase 7a) : errcode 5 (verrou), errcode 13 (un entier), un verrou sans errcode : exceptions.annuaire, magasin.purger jamais appelé (départ : appelé)', async () => {
  const vu = [];
  for (const [nom, leve] of [['errcode 5', erreurDeBase(5, 'database is locked')], ['errcode 13', erreurDeBase(13, 'database or disk is full')], ['verrou sans errcode', new Error('SQLITE_BUSY: database is locked (essai)')]]) {
    const m = monde({ rangees: [], rattrapage: false, aEcritDepuisLeve: leve });
    const s = await passer(m);
    assert.equal(typeof s.details.exceptions?.annuaire, 'string', `TÉMOIN ${nom} : la phase 7a lève (${JSON.stringify(s.details.exceptions)})`);
    vu.push([nom, appels(m, 'purger').length]);
  }
  assert.deepEqual(vu, [['errcode 5', 0], ['errcode 13', 0], ['verrou sans errcode', 0]]);
});

test('T90. jumeau (4b) (m2) une levée sans errcode ni verrou (aEcritDepuis) : exceptions.annuaire, la purge faite', async () => {
  const m = monde({ rangees: [], rattrapage: false, aEcritDepuisLeve: true });
  const s = await passer(m);
  assert.equal(typeof s.details.exceptions?.annuaire, 'string');
  assert.equal(appels(m, 'purger').length, 1);
  assert.equal(s.details.nuit?.jour, '2026-12-22');
});

/** m3 : FABRIQUÉ, lireExtrait (noté) qui lève une panne de la base (errcode 13, disque plein). */
function extraitsPleins(m) {
  const lire = m.j.lireExtrait;
  m.j.lireExtrait = (matchKey) => {
    lire(matchKey);
    throw erreurDeBase(13, 'database or disk is full');
  };
  return m;
}

test('T103. témoin (4b) (m3) FABRIQUÉ, lireExtrait lève errcode 13 (disque plein) : en phase 3 (une rangée à refaire depuis son extrait) et en phase 4 (une relance), « (disque plein) » au résumé ; en contre-lecture (seconde vraie), rattrapage.arret.detail = le texte de la base (départ : rien)', async () => {
  const r = rangee(1, { aExtrait: true });
  const m3 = extraitsPleins(monde({ rangees: [r], extraits: { [r.matchKey]: extraitDe(reponse(r.gameId), r.matchKey) }, rattrapage: false }));
  const s3 = await passer(m3);
  assert.deepEqual([m3.feuilles.length, appels(m3, 'lireExtrait').length, s3.details.courant.arret?.raison], [0, 1, 'magasin'], 'TÉMOIN : phase 3, lireExtrait lève, arrêt magasin');
  const { m: m4 } = relances365({ rattrapage: false });
  extraitsPleins(m4);
  const s4 = await passer(m4);
  assert.deepEqual([m4.feuilles.length, appels(m4, 'lireExtrait').length, s4.details.courant.arret?.raison], [0, 1, 'magasin'], 'TÉMOIN : phase 4, lireExtrait lève, arrêt magasin');
  const k = ecriteAvecExtrait(2);
  const m6 = extraitsPleins(monde({ rangees: [k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true }));
  const s6 = await passer(m6);
  assert.deepEqual([m6.feuilles.length, appels(m6, 'lireExtrait').length, s6.details.rattrapage?.arret?.raison], [0, 1, 'magasin'], 'TÉMOIN : contre-lecture, lireExtrait lève, arrêt magasin en phase 6');
  // detail : comme E:3365 (le texte de la panne, texteErreurJ365 : « <nom> : <message> ») ; l'essai lit le message.
  assert.deepEqual([s3.summary.includes('arrêt : magasin des matchs en panne (disque plein)'), s4.summary.includes('arrêt : magasin des matchs en panne (disque plein)'), String(s6.details.rattrapage.arret.detail ?? '').includes('database or disk is full')],
    [true, true, true], `${s3.summary} | ${s4.summary} | ${JSON.stringify(s6.details.rattrapage.arret)}`);
});

test('T87. témoin (4b) (m6) seconde vraie, la dette seule (une rangée du 10/12, mise en service au 15/12), 1 feuille : le 1er morceau du résumé (E:3826) « 1 feuille lue, 1 match écrit » (départ : « 0 feuille lue »)', async () => {
  const d = rangee(9, { date: '2026-12-10' });
  const m = monde({ rangees: [d], miseEnService: MISE_DETTE, rattrapage: true });
  const s = await passer(m);
  assert.deepEqual(m.feuilles, [d.gameId], 'TÉMOIN : la dette demandée');
  assert.equal(lireMarque(d.marque)?.etat, 'ecrit', 'TÉMOIN : écrite');
  assert.ok(s.summary.includes('Rattrapage : 1 feuille lue, 1 match écrit'), `TÉMOIN : lue en phase 6 (${s.summary})`);
  assert.ok(s.summary.startsWith('1 feuille lue, 1 match écrit'), s.summary);
});

test('T87. jumeau (4b) (m6) seconde fausse, trois rangées du courant : le 1er morceau « 3 feuilles lues, 3 matchs écrits »', async () => {
  const m = monde({ rangees: trois(), rattrapage: false });
  const s = await passer(m);
  assert.equal(m.feuilles.length, 3);
  assert.ok(s.summary.startsWith('3 feuilles lues, 3 matchs écrits'), s.summary);
});

/** m7, m8 : la ligne qui suit « joueurs : … » sur la carte, pour un rattrapage FABRIQUÉ (et la suivante). */
function lignesDuRattrapage(rattrapage) {
  const l = carteDe(DETAILS_CARTE(rattrapage));
  const i = l.findIndex((x) => x.startsWith('joueurs : '));
  assert.ok(i >= 0, `TÉMOIN : la ligne des joueurs (${JSON.stringify(l)})`);
  return [l[i + 1] ?? null, l[i + 2] ?? null];
}
const CONTRE_0 = { parJour: { jour: '2026-12-22', faites: 0 } };

test('T98. témoin (4b) (m7) la carte, rattrapage en service, la dette pas encore comptée (dette null, ou absente) : « rattrapage : pas encore compté », puis la ligne de la contre-lecture (départ : « 0 match à reprendre, fin prévue : inconnue »)', () => {
  for (const [nom, rattrapage] of [['dette null', { enService: true, dette: null, contreLecture: CONTRE_0 }], ['dette absente', { enService: true, contreLecture: CONTRE_0 }]]) {
    const [l1, l2] = lignesDuRattrapage(rattrapage);
    assert.equal(l1, 'rattrapage : pas encore compté', nom);
    // Lot E2b-4c (R4c-9) : attendu changé (avant : /^contre-lecture : 0 aujourd['’]hui \(5 au plus\)$/).
    assert.match(l2 ?? '', /^contre-lecture : 0 demandée aujourd['’]hui \(5 au plus\)$/, nom);
  }
});

test('T98. témoin (4b) (m8) une fin prévue après le jour UTC de la borne (BORNE_DETTE_JOUEURS_365 : le 28/01 à 23 h UTC, le 29/01 à Paris) : « , après le dernier jour du rattrapage (28/01) : des matchs risquent de ne pas être repris » (R4c-7 : le jour de Paris de la borne moins 1 ms ; R4d-1 : la fin prévue, une estimation) ; le 03/02, le 29/01', () => {
  assert.equal(J.BORNE_DETTE_JOUEURS_365, '2027-01-28T23:00:00.000Z', 'TÉMOIN : la borne de la dette');
  const fin = (finPrevue) => lignesDuRattrapage({ enService: true, dette: { ouverte: true, reste: 12, finPrevue, close: false, nonRepris: 0 }, contreLecture: CONTRE_0 })[0];
  // Lot E2b-4c (R4c-7) : attendu changé (avant : ['rattrapage : 12 matchs à reprendre, fin prévue le 03/02, après la borne
  // du 29/01', 'rattrapage : 12 matchs à reprendre, fin prévue le 29/01, après la borne du 29/01'] ; le titre citait
  // « , après la borne du 29/01 »).
  // Lot E2b-4d (R4d-1) : attendu changé (avant : les deux mêmes lignes, finies par « : des matchs ne seront pas repris » ;
  // le titre le citait).
  assert.deepEqual([fin('2027-02-03'), fin('2027-01-29')], ['rattrapage : 12 matchs à reprendre, fin prévue le 03/02, après le dernier jour du rattrapage (28/01) : des matchs risquent de ne pas être repris', 'rattrapage : 12 matchs à reprendre, fin prévue le 29/01, après le dernier jour du rattrapage (28/01) : des matchs risquent de ne pas être repris']);
});

test('T98. jumeau (4b) (m8) une fin prévue le 28/01 (le jour UTC de la borne) : sans « après la borne »', () => {
  const [l1] = lignesDuRattrapage({ enService: true, dette: { ouverte: true, reste: 12, finPrevue: '2027-01-28', close: false, nonRepris: 0 }, contreLecture: CONTRE_0 });
  assert.equal(l1, 'rattrapage : 12 matchs à reprendre, fin prévue le 28/01');
});

test('T97. témoin (4b) (m9) value.contreLecture : quatre lignes (écart goals), les trois premières à un pari 1N2, la 4e à un pari « Buteur (à tout moment) » (RJ.MARCHE_BUTEUR_365) : la 4e nommée la 1re, « (buteurs, pari buteur) », les autres « (buteurs, pari) » ; chaque match suivi du 1er de ses écarts nommés (fin du match, déroulé du match, score), puis « pari buteur », « pari » ou rien (départ : la 4e dans « et 1 autre »)', () => {
  assert.equal(RJ.MARCHE_BUTEUR_365, BUTEUR, 'TÉMOIN : le libellé de RJ:27');
  const ligne = (n, ecarts, paris) => ({ source_ref: `365:${4900000 + n}`, match: `2026-12-18-dom-${n}-ext-${n}`, ecarts, paris, le: iso(T0), texte: 'essai. Les paris réglés sur ce match sont à revoir.' });
  const texteDe = (lignes) => A.texteAlerteJoueurs365({ depuis: iso(T0), raisons: ['contre-lecture'], raisonsDepuis: { 'contre-lecture': iso(T0) }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [], contreLecture: lignes, updatedAt: iso(T0) });
  const phrase = A.PHRASES_RATTRAPAGE_JOUEURS_365['contre-lecture'];
  const t1 = texteDe([...[1, 2, 3].map((n) => ligne(n, ['goals'], [pari(`p${n}`, '1N2')])), ligne(4, ['goals'], [pari('p4', RJ.MARCHE_BUTEUR_365)])]);
  assert.ok(t1.includes(phrase), `TÉMOIN : la phrase de la contre-lecture (${t1})`);
  assert.ok(t1.includes(`${phrase} (dom 4 ext 4 du 18/12 (buteurs, pari buteur), dom 1 ext 1 du 18/12 (buteurs, pari), dom 2 ext 2 du 18/12 (buteurs, pari) et 1 autre)`), t1);
  const t2 = texteDe([ligne(5, ['starter', 'fin'], [pari('p5', '1N2')]), ligne(6, ['minutes', 'deroule'], []), ligne(7, ['score'], [pari('p7', 'Buteur')])]);
  assert.ok(t2.includes(`${phrase} (dom 5 ext 5 du 18/12 (fin du match, pari), dom 6 ext 6 du 18/12 (déroulé du match), dom 7 ext 7 du 18/12 (score, pari))`), t2);
});

// ------------------------------------------------------------------- Lot E2b-4b, temps c : un témoin de plus par mutant sans tueur
// (C-4-amendement-B § 1 : un survivant appelle un témoin de plus) ; chacun rouge au départ par sa dernière assertion.

test('T89. témoin (4b) (R4b-1 d) d. temps c, pour un mutant sans tueur (les ms non comptées) : chrono FABRIQUÉ (+ 10 à chaque appel), seconde vraie, une rangée de dette, un p.liens avec indexDesLiens : coutDesLiens.rattrapage { appels 2, objets 1, ms 10 } (un lierJ365, deux appels de chrono), courant.ms 0 (rien à lier)', async () => {
  let n = 0;
  const d = rangee(9, { date: '2026-12-10' });
  const m = monde({ rangees: [d], miseEnService: MISE_DETTE, rattrapage: true, chrono: () => (n += 10) });
  const vus = [];
  const liensObjet = { liensDe: () => AUCUN, indexDesLiens: () => (x) => {
    vus.push(x?.source_ref);
    return AUCUN;
  } };
  const s = await passer(m, { liensObjet });
  assert.deepEqual(m.feuilles, [d.gameId], 'TÉMOIN : la dette demandée');
  const c = s.details.coutDesLiens;
  assert.deepEqual([vus, c?.rattrapage?.appels, c?.rattrapage?.objets, c?.rattrapage?.ms, c?.courant?.ms], [[d.source_ref], 2, 1, 10, 0], JSON.stringify(c));
});

test('T94. témoin (4b) (R4b-3) d. temps c, pour les mutants « chaque lieu sans entrée » : une candidate de la contre-lecture par lieu (seconde vraie) : extrait absent (aucune requête), forme fausse, rangée absente, traduction qui lève (FABRIQUÉ) : chacune en mémoire { echec: le lieu, essais: 1 }, resume14j { lus 0, echecs 1 } ; + 3 h : 0 feuille', async () => {
  const avecExtrait = (k, o = {}) => monde({ rangees: [k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true, ...o });
  const lieux = [
    ['sans-extrait', (k) => monde({ rangees: [k.r], extraits: {}, rattrapage: true }), 0],
    ['forme', (k) => avecExtrait(k, { reponses: () => ({}) }), 1],
    ['sans-rangee', (k) => {
      const m = avecExtrait(k);
      m.j.rangee = () => null;
      return m;
    }, 1],
    ['traduction', (k) => {
      const m = avecExtrait(k);
      m.j.vue = (r, marque) => new Proxy(M.rangeeApresRetraitJoueurs365(r, marque), { get(cible, cle) {
        if (cle === 'date') throw new TypeError('essai : la date de la vue lève');
        return cible[cle];
      } });
      return m;
    }, 1]
  ];
  const vu = [];
  for (const [lieu, creer, feuilles] of lieux) {
    const k = ecriteAvecExtrait(1);
    const m = creer(k);
    const s = await passer(m);
    assert.equal(m.feuilles.length, feuilles, `TÉMOIN ${lieu} : ${feuilles} feuille à T0`);
    assert.equal(s.details.rattrapage?.arret ?? null, null, `TÉMOIN ${lieu} : sans arrêt (${JSON.stringify(s.details.rattrapage?.arret)})`);
    const cl = copie(s.details.rattrapage?.contreLecture ?? null);
    await passer(m, { t: T0 + 3 * H });
    vu.push([lieu, (cl?.memoire ?? []).map((x) => [x.source_ref, x.echec ?? null, x.essais ?? null]), cl?.resume14j?.lus, cl?.resume14j?.echecs, m.feuilles.length]);
  }
  assert.deepEqual(vu, lieux.map(([lieu]) => [lieu, [['365:4900001', lieu, 1]], 0, 1, 0]));
});

test('T94. témoin (4b) sans code (R4b-3) e. temps c, pour un mutant sans tueur (la réussite sans ses 14 jours) : une candidate lue à T0 (la feuille bonne) : + 25 h, 0 feuille (TÉMOIN : la même candidate, sans la passe de T0, demandée à + 25 h)', async () => {
  const creer = () => {
    const k = ecriteAvecExtrait(1);
    return { k, m: monde({ rangees: [k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true }) };
  };
  const seule = creer();
  await passer(seule.m, { t: T0 + 25 * H });
  assert.deepEqual(seule.m.feuilles, [seule.k.r.gameId], 'TÉMOIN : candidate à + 25 h');
  const { k, m } = creer();
  await passer(m);
  assert.deepEqual(m.feuilles, [k.r.gameId], 'TÉMOIN : lue à T0');
  await passer(m, { t: T0 + 25 * H });
  assert.equal(m.feuilles.length, 0, '+ 25 h : exclue (la réussite, 14 jours)');
});

test('T92. témoin (4b) (R4b-4, m10) b. temps c, pour un mutant sans tueur (la 1re pose non notée en phase 6) : une borne de la dette (seconde vraie, mise en service au 15/12, rangée du 10/12) posée à T0 + 3 h, un 404 à sa sortie : la sortie comptée, la borne reposée, misDeCote[].depuis = T0 + 3 h', async () => {
  const r = rangee(10, { date: '2026-12-10' });
  const w = monde({ rangees: [r], miseEnService: MISE_DETTE, rattrapage: true, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : erreur('introuvable', 404)) });
  await passes(w, 3);
  assert.equal(w.details.joueurs365.bornes[r.matchKey]?.depuis, iso(T0 + 3 * H), 'TÉMOIN : la borne posée à T0 + 3 h');
  const s = await passer(w, { t: T0 + 27 * H });
  assert.deepEqual(w.feuilles, [r.gameId], 'TÉMOIN : la sortie demandée en phase 6 (404)');
  assert.deepEqual([s.details.sortiesDeBorne?.[r.matchKey]?.n, s.details.bornes[r.matchKey]?.depuis], [1, iso(T0 + 27 * H)], 'TÉMOIN : la sortie comptée, la borne reposée');
  assert.equal(s.alert?.value?.misDeCote?.find((x) => x.match_key === r.matchKey)?.depuis, iso(T0 + 3 * H), JSON.stringify(s.alert?.value?.misDeCote));
});

test('T92. témoin (4b) (R4b-4, m10) c. temps c, pour un mutant sans tueur (E:3799 sans origine) : deux bornes du courant, A posée à T0 + 3 h, B à T0 + 6 h ; à T0 + 27 h, A en 404 à sa sortie (reposée) : misDeCote [B, A] (la 1re pose, la plus récente d’abord), A daté de T0 + 3 h', async () => {
  const a = rangee(11);
  const b = rangee(12);
  const w = monde({ rangees: [a, b], rattrapage: false, reponses: (g, x) => {
    if (g === a.gameId) return x.t < T0 + 27 * H ? reponse(g, sansMembres) : erreur('introuvable', 404);
    return x.t < T0 + 3 * H ? erreur('serveur', 503) : x.t < T0 + 27 * H ? reponse(g, sansMembres) : undefined;
  } });
  await passes(w, 3);
  const bornes = w.details.joueurs365.bornes;
  assert.deepEqual([bornes[a.matchKey]?.depuis, bornes[b.matchKey]?.depuis], [iso(T0 + 3 * H), iso(T0 + 6 * H)], 'TÉMOIN : A posée à T0 + 3 h, B à T0 + 6 h');
  const s = await passer(w, { t: T0 + 27 * H });
  assert.deepEqual(w.feuilles, [a.gameId], 'TÉMOIN : la sortie d’A seule demandée (B : 21 h)');
  assert.equal(s.details.bornes[a.matchKey]?.depuis, iso(T0 + 27 * H), 'TÉMOIN : A reposée');
  assert.deepEqual((s.alert?.value?.misDeCote ?? []).map((x) => [x.match_key, x.depuis]), [[b.matchKey, iso(T0 + 6 * H)], [a.matchKey, iso(T0 + 3 * H)]]);
});

test('T92. témoin (4b) (R4b-4, m10) d. temps c, pour un mutant sans tueur (la 1re pose relue de depuis seul à la reprise) : une borne du courant posée à T0 + 3 h, un 404 à chaque sortie (T0 + 27 h, T0 + 51 h) : misDeCote[].depuis reste T0 + 3 h après chacune', async () => {
  const r = rangee(13);
  const w = monde({ rangees: [r], rattrapage: false, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : erreur('introuvable', 404)) });
  await passes(w, 3);
  const vu = [];
  for (const t of [T0 + 27 * H, T0 + 51 * H]) {
    const s = await passer(w, { t });
    assert.deepEqual([w.feuilles, s.details.bornes[r.matchKey]?.depuis], [[r.gameId], iso(t)], `TÉMOIN ${iso(t)} : la sortie demandée (404), la borne reposée`);
    vu.push(s.alert?.value?.misDeCote?.find((x) => x.match_key === r.matchKey)?.depuis ?? null);
  }
  assert.deepEqual(vu, [iso(T0 + 3 * H), iso(T0 + 3 * H)]);
});

// Lot E2b-4b, temps c : un mutant d’E2b-4 sans tueur au code final (mutants-e2b4-etape.json l. 31, la borne demandée
// non reposée) : son tueur d’E2b-4 (R:807 au départ, un 503 à la sortie) a pris la forme neuve de R4b-4 (R:811).
test('T92. témoin (4b) sans code (R4a-2, R4b-4) e. temps c, pour un mutant d’E2b-4 sans tueur au code final : une borne du courant posée à T0 + 3 h, une panne de l’écrivain à sa sortie (une contrainte : imputable au match, une autre sorte que la borne, que suivre ne repose pas) : la sortie comptée, la borne reposée par le bilan (depuis T0 + 27 h) ; 3 h après : 0 feuille', async () => {
  const r = rangee(14);
  const w = monde({ rangees: [r], rattrapage: false, reponses: (g, x) => (x.t < T0 + 27 * H ? reponse(g, sansMembres) : undefined), ecrireLeve: (e, x) => x.t >= T0 + 27 * H });
  await passes(w, 3);
  assert.equal(w.details.joueurs365.bornes[r.matchKey]?.depuis, iso(T0 + 3 * H), 'TÉMOIN : la borne posée à T0 + 3 h');
  const s = await passer(w, { t: T0 + 27 * H });
  assert.deepEqual([w.feuilles, s.details.sortiesDeBorne?.[r.matchKey]?.n, s.details.bornes[r.matchKey]?.sorte, s.details.suivis?.[r.matchKey]?.sorte], [[r.gameId], 1, 'sans-marque', 'ecrivain'], 'TÉMOIN : la sortie demandée et comptée, la borne gardée, suivie en ecrivain');
  assert.equal(s.details.bornes[r.matchKey]?.depuis, iso(T0 + 27 * H), 'la borne reposée par le bilan');
  await passer(w, { t: T0 + 30 * H });
  assert.equal(w.feuilles.length, 0, '3 h après : 0 feuille (les 24 h lisent le depuis neuf)');
});

// ==================================================================================================== Lot E2b-4c
// Lot E2b-4c (24/12/2026 ; consigne e2b/consignes/C-4-amendement-C.md) : les corrections n° 1 à 6 du § 7 de la synthèse de
// la 11e relecture (R4c-1 à R4c-6 ; R4c-4 est dans LT, R4c-6 dans la liste mutants-e2b4b-chaine.json) et trois textes
// (R4c-7 à R4c-9 : leurs attentes changées sont à leur place, « attendu changé (avant : …) »). Rouges au départ par une
// assertion, après leurs TÉMOIN de montage : les témoins de R4c-1 et R4c-2 ; verts au départ : leurs jumeaux et les essais
// « sans code » (R4c-3, R4c-5). Chaque essai neuf injecte la seconde (`rattrapage:`).

// ---------------------------------------------------------------------------------------------- R4c-1 (§ 7 n° 1)
test('T89. témoin (4c) (R4c-1) monde de T89 a : seconde vraie, mise en service au 15/12, dette de 50 rangées, courant vide, seuil 0 (169 requêtes dépensées : restant 1, sous le coût d’une feuille), un faux client qui refuserait chaque demande (budget, 0 requête), comme le vrai client de la passe qui refuse le premier : coutDesLiens.rattrapage { appels 0, objets 0 }, 0 requête, l’arrêt budget (départ : 50 appels)', async () => {
  const ds = detteT89();
  const l = liensQuiComptent(new Set(ds.map((r) => r.source_ref)));
  const m = monde({ rangees: ds, miseEnService: MISE_DETTE, rattrapage: true, liens: l.liensDe, reponses: () => Object.assign(erreur('budget'), { sansRequete: true }) });
  const s = await passer(m, { depense: 169 });
  assert.equal(m.budget.restant(), 1, 'TÉMOIN : restant 1, seuil 0');
  assert.deepEqual([m.feuilles.length, s.details.rattrapage?.requetes, s.details.rattrapage?.arret?.raison], [0, 0, 'budget'], `TÉMOIN : 0 requête, l’arrêt budget (${JSON.stringify(s.details.rattrapage?.arret)})`);
  const c = s.details.coutDesLiens?.rattrapage;
  assert.deepEqual([l.n, c?.appels, c?.objets], [0, 0, 0], JSON.stringify(s.details.coutDesLiens));
});

test('T89. jumeau (4c) (R4c-1) le même monde au seuil 3 (164 requêtes dépensées : restant 6), rien de lu avant : la dette liée (coutDesLiens.rattrapage { appels 50, objets 50 }), 3 feuilles, l’arrêt budget', async () => {
  const ds = detteT89();
  const l = liensQuiComptent(new Set(ds.map((r) => r.source_ref)));
  const m = monde({ rangees: ds, miseEnService: MISE_DETTE, rattrapage: true, liens: l.liensDe });
  const s = await passer(m, { depense: 164 });
  const c = s.details.coutDesLiens?.rattrapage;
  assert.deepEqual([l.n, c?.appels, c?.objets, m.feuilles.length, s.details.rattrapage?.arret?.raison], [50, 50, 50, 3, 'budget'], JSON.stringify(s.details.coutDesLiens));
});

// ---------------------------------------------------------------------------------------------- R4c-2 (§ 7 n° 2)
/** R4c-2 (le monde de « T94. témoin (4b) (R4b-3) part du jumeau ») : une candidate liée à un pari, un 503 à T0 : echecsLies 1. */
async function echecLieAT0() {
  const l = ecriteAvecExtrait(2);
  const w = monde({ rangees: [l.r], extraits: { [l.r.matchKey]: l.extrait }, rattrapage: true, liens: liensDe({ [l.r.source_ref]: [pari('p2', '1N2')] }), reponses: () => erreur('serveur', 503) });
  const e1 = await passer(w);
  assert.deepEqual(w.feuilles, [l.r.gameId], 'TÉMOIN : la candidate liée demandée à T0 (503)');
  const cl1 = copie(e1.details.rattrapage?.contreLecture ?? null);
  assert.deepEqual((cl1?.echecsLies ?? []).map((x) => x.source_ref), [l.r.source_ref], `TÉMOIN : echecsLies 1 à T0 (${JSON.stringify(cl1)})`);
  return { l, w, cl1 };
}

test('T94. témoin (4c) (R4c-2) monde de T94 (4b) part du jumeau : un échec lié à T0 (echecsLies 1) ; + 3 h, la phase 6 ne tourne pas (seconde fausse ; puis sans relais : le fichier des corrections illisible) : echecsLies vide, la mémoire et parJour ceux de T0 (départ : l’échec de T0 recopié)', async () => {
  const cas = [
    ['seconde fausse', (w) => {
      w.rattrapage = false;
    }, (e) => e.details.rattrapage?.enService === false],
    ['sans relais', (w) => {
      w.lireJsonLeve = true;
    }, (e) => e.details.corrections?.indisponible === true]
  ];
  const vu = [];
  for (const [nom, couper, temoin] of cas) {
    const { w, cl1 } = await echecLieAT0();
    couper(w);
    const e2 = await passer(w, { t: T0 + 3 * H });
    assert.ok(temoin(e2), `TÉMOIN ${nom} : la phase 6 n’a pas tourné (${JSON.stringify(e2.details.rattrapage)})`);
    assert.equal(w.feuilles.length, 0, `TÉMOIN ${nom} : rien demandé`);
    const cl2 = e2.details.rattrapage?.contreLecture ?? null;
    vu.push([nom, cl2?.echecsLies ?? null, JSON.stringify(cl2?.memoire) === JSON.stringify(cl1.memoire), JSON.stringify(cl2?.parJour) === JSON.stringify(cl1.parJour)]);
  }
  assert.deepEqual(vu, cas.map(([nom]) => [nom, [], true, true]));
});

test('T94. jumeau (4c) (R4c-2) le même échec lié à T0 ; + 3 h, la phase 6 tourne (seconde vraie, sans contre-lecture neuve : l’échec exclu 24 h) : echecsLies vide, la mémoire et parJour ceux de T0', async () => {
  const { w, cl1 } = await echecLieAT0();
  const e2 = await passer(w, { t: T0 + 3 * H });
  assert.equal(e2.details.rattrapage?.enService, true, 'TÉMOIN : la seconde vraie');
  const cl2 = e2.details.rattrapage?.contreLecture ?? null;
  assert.deepEqual([w.feuilles.length, cl2?.echecsLies ?? null, cl2?.memoire, cl2?.parJour], [0, [], cl1.memoire, cl1.parJour], JSON.stringify(cl2));
});

// ---------------------------------------------------------------------------------------------- R4c-3 (§ 7 n° 3)
/** R4c-3 (le monde de « T95. témoin (4b) (R4b-2) ») : trois rangées du courant de jours différents et une candidate de la contre-lecture. */
function mondeR4c3() {
  const k = ecriteAvecExtrait(9);
  const cs = [rangee(1, { date: '2026-12-18' }), rangee(2, { date: '2026-12-20' }), rangee(3, { date: '2026-12-19' })];
  return { k, cs, m: monde({ rangees: [...cs, k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true }) };
}

test('T95. témoin (4c) sans code (R4c-3) FABRIQUÉ : liensObjet { liensDe qui rend AUCUN, indexDesLiens qui lève } (seconde vraie ; trois rangées du courant, une candidate de la contre-lecture) : details.liens « indisponible », pas de clé exceptions, les trois feuilles dans l’ordre d’E2b-3 (R72 : la plus récente d’abord), aucune contre-lecture, coutDesLiens.courant { appels 1, objets 0 }, rattrapage { appels 0, objets 0 }', async () => {
  const { cs, m } = mondeR4c3();
  let dresse = 0;
  const liensObjet = { liensDe: () => AUCUN, indexDesLiens: () => {
    dresse += 1;
    throw new Error('essai : indexDesLiens lève');
  } };
  const s = await passer(m, { liensObjet });
  assert.equal(dresse, 1, 'TÉMOIN : l’index demandé une fois');
  assert.equal(s.details.liens, 'indisponible');
  assert.equal(Object.hasOwn(s.details, 'exceptions'), false, JSON.stringify(s.details.exceptions));
  assert.deepEqual(m.feuilles, [cs[1], cs[2], cs[0]].map((r) => r.gameId), 'l’ordre d’E2b-3, sans contre-lecture');
  assert.equal((s.details.rattrapage?.contreLecture?.memoire ?? []).length, 0, 'aucune contre-lecture en mémoire');
  const c = s.details.coutDesLiens;
  assert.deepEqual([c?.courant?.appels, c?.courant?.objets, c?.rattrapage?.appels, c?.rattrapage?.objets], [1, 0, 0, 0], JSON.stringify(c));
});

test('T95. jumeau (4c) sans code (R4c-3) le même index sans levée (il rend AUCUN) : pas d’« indisponible », les trois feuilles dans le même ordre, puis la contre-lecture faite', async () => {
  const { k, cs, m } = mondeR4c3();
  const s = await passer(m, { liensObjet: { liensDe: () => AUCUN, indexDesLiens: () => () => AUCUN } });
  assert.equal(s.details.liens, undefined);
  assert.deepEqual(m.feuilles, [...[cs[1], cs[2], cs[0]].map((r) => r.gameId), k.r.gameId]);
});

// ---------------------------------------------------------------------------------------------- R4c-5 (§ 7 n° 5)
test('T94. témoin (4c) sans code (R4c-5) une candidate de la contre-lecture (seconde vraie), sa feuille lue, puis rangee qui lève (FABRIQUÉ, errcode 5) : parJour.faites 1, la mémoire sans entrée neuve, l’arrêt magasin ; + 3 h, rangee bonne : la candidate redemandée (non exclue), relue, en mémoire sans échec, faites 2', async () => {
  const k = ecriteAvecExtrait(1);
  const m = monde({ rangees: [k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true });
  const rangeeBonne = m.j.rangee;
  m.j.rangee = () => {
    throw erreurDeBase(5, 'database is locked');
  };
  const s = await passer(m);
  assert.deepEqual(m.feuilles, [k.r.gameId], 'TÉMOIN : la feuille de la contre-lecture lue');
  const cl = s.details.rattrapage?.contreLecture;
  assert.deepEqual([cl?.parJour, cl?.memoire, s.details.rattrapage?.arret?.raison], [{ jour: '2026-12-22', faites: 1 }, [], 'magasin'], JSON.stringify(s.details.rattrapage));
  m.j.rangee = rangeeBonne;
  const s2 = await passer(m, { t: T0 + 3 * H });
  assert.deepEqual(m.feuilles, [k.r.gameId], `+ 3 h : la candidate redemandée (${JSON.stringify(s2.details.rattrapage?.arret)})`);
  const cl2 = s2.details.rattrapage?.contreLecture;
  assert.deepEqual([cl2?.parJour?.faites, (cl2?.memoire ?? []).map((x) => [x.source_ref, Object.hasOwn(x, 'echec')])], [2, [[k.r.source_ref, false]]], JSON.stringify(cl2));
});

test('T94. jumeau (4c) sans code (R4c-5) le même monde, rangee qui rend null (comme le lieu « sans-rangee » de T94 (4b) d) : un échec sans-rangee en mémoire (essais 1), parJour.faites 1, sans arrêt', async () => {
  const k = ecriteAvecExtrait(1);
  const m = monde({ rangees: [k.r], extraits: { [k.r.matchKey]: k.extrait }, rattrapage: true });
  m.j.rangee = () => null;
  const s = await passer(m);
  assert.deepEqual(m.feuilles, [k.r.gameId], 'TÉMOIN : la feuille de la contre-lecture lue');
  const cl = s.details.rattrapage?.contreLecture;
  assert.deepEqual([cl?.parJour, (cl?.memoire ?? []).map((x) => [x.source_ref, x.echec ?? null, x.essais ?? null]), s.details.rattrapage?.arret ?? null], [{ jour: '2026-12-22', faites: 1 }, [[k.r.source_ref, 'sans-rangee', 1]], null], JSON.stringify(s.details.rattrapage));
});

// ==================================================================================================== Lot E2b-4d
// Lot E2b-4d (24/12/2026 ; consigne e2b/consignes/C-4-amendement-D.md) : les mineurs 2, 3, 4 et 6 de la 12e relecture
// (relecture-lot-E2b-4c/synthese-lot-E2b-4c.md, « Constats par gravité » ; R4d-1 à R4d-4). À leur place : les attentes
// changées de R4d-1 (T98 (4b) m8) et de R4d-2 (T95 témoin (R99)), l'ajout de R4d-4 (T98 témoin (R103) : faites 1). Ici :
// le témoin neuf de R4d-2 (rouge au départ par une assertion, après ses TÉMOIN de montage) et celui de R4d-3 (« sans
// code », vert au départ). Chaque essai neuf injecte la seconde (`rattrapage:`). Mutants : essais-tmp/e2b4b,
// mutants-e2b4d-etape.json et mutants-e2b4d-sante.json.

// ---------------------------------------------------------------------------------------------- R4d-2 (mineur 3)
test('T95. témoin (4d) (R4d-2) monde de T95 témoin (R99) : le match lié par un SEUL pronostic gelé (aucun pari), un écart sur les buts (FABRIQUÉ : le but de la 9e donné à un autre) : la ligne de value.contreLecture (paris vide), son texte finit par « Les paris ou pronostics réglés sur ce match sont à revoir. » (départ : « Les paris réglés … »)', async () => {
  const a = ecriteAvecExtrait(1);
  const prono = { fixtureKey: `fotmob:${a.r.home_id}|${a.r.away_id}|${a.r.date}`, marketKey: '1x2', league: a.r.league, date: a.r.date };
  const liens = (x) => (x?.source_ref === a.r.source_ref ? { paris: [], pronostics: [prono] } : AUCUN);
  const m = monde({ rangees: [a.r], extraits: { [a.r.matchKey]: a.extrait }, rattrapage: true, liens, reponses: (g) => reponse(g, butDonneAUnAutre) });
  const s = await passer(m);
  assert.deepEqual(m.feuilles, [a.r.gameId], 'TÉMOIN : la contre-lecture demandée');
  assert.ok(raisons(s).includes('contre-lecture'), `TÉMOIN : la raison contre-lecture (${JSON.stringify(s.alert)})`);
  const ligne = s.alert.value.contreLecture?.[0];
  assert.deepEqual([ligne?.source_ref, ligne?.ecarts, ligne?.paris], [a.r.source_ref, ['goals', 'deroule'], []], 'TÉMOIN : la ligne du match lié par le seul pronostic, sans pari');
  assert.match(ligne.texte, /Les paris ou pronostics réglés sur ce match sont à revoir\.$/);
});

// ---------------------------------------------------------------------------------------------- R4d-3 (mineur 4)
/**
 * R4d-3 : une passe comme `passer` (R:351-372, recopié sans ses options), le budget RÉEL de la passe retouché par
 * `retoucher` APRÈS la création du client de la passe : `peut` (E:238) lit son propre reste (la fermeture de
 * creerBudget365), le client de la passe garde donc le vrai ; seul p.budget.restant, lu pour le seuil (E:3296), voit la
 * retouche.
 */
async function passerAuBudgetRetouche(m, retoucher) {
  vider(m);
  const budget = E.creerBudget365({ premiere: false, requetesDuJourAuDebut: m.requetesDuJourAuDebut });
  const p = { id: iso(m.t), brut: m.client, budget, client: E.clientDeLaPasse365(m.client, budget), database: { essai: true } };
  retoucher(budget);
  p.liens = { liensDe: (x) => m.liens(x) };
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

test('T89. témoin (4d) sans code (R4d-3) monde du témoin (4c) (R4c-1) : seconde vraie, mise en service au 15/12, dette de 50 rangées, courant vide, un budget dont restant() rend undefined (seuilDuBudget365 : null, aucun seuil), un faux client qui répond : la dette liée (coutDesLiens.rattrapage { appels 50, objets 50 }), comme sans seuil', async () => {
  const ds = detteT89();
  const l = liensQuiComptent(new Set(ds.map((r) => r.source_ref)));
  const m = monde({ rangees: ds, miseEnService: MISE_DETTE, rattrapage: true, liens: l.liensDe });
  const s = await passerAuBudgetRetouche(m, (b) => {
    b.restant = () => undefined;
  });
  assert.equal(m.budget.restant(), undefined, 'TÉMOIN : restant() illisible');
  assert.equal(RJ.seuilDuBudget365(m.budget.restant(), E.COUT_MAX_365.feuille), null, 'TÉMOIN : aucun seuil');
  const c = s.details.coutDesLiens?.rattrapage;
  assert.deepEqual([l.n, c?.appels, c?.objets], [50, 50, 50], JSON.stringify(s.details.coutDesLiens));
  // Après l'assertion de la règle (le mutant de R4d-3 est tué par elle, pas par ce montage) : le faux client a répondu.
  assert.ok(m.feuilles.length > 0, `TÉMOIN : le faux client a répondu (${JSON.stringify(s.details.rattrapage?.arret)})`);
});
