/**
 * Exécuté DANS une copie de travail (cf. isolement.mjs), jamais directement :
 *   node --import garde.mjs script-coup-d-envoi-365.mjs <serveur de la copie>
 *
 * Réparation du 29/12/2026 — L'ANALYSE IA D'AVANT COUP D'ENVOI D'UN MATCH DU CALENDRIER, FOTMOB FERMÉ : son heure vient
 * de la liste du jour 365Scores que la passe lit déjà (calendrier365.js → heuresDuCoupDEnvoi365.js).
 *   P1. la vraie lecture des journées proches (lireLesJourneesProches365), un faux client 365Scores : Lyon – Marseille
 *       (Coupe de France) à T0 + 40 min, Lorient – Lyon à T0 + 3 h, un match fini ; les entrées rendues sont écrites au
 *       calendrier de la copie, et les heures retenues se lisent sur le match que rend le vrai adaptateur ;
 *   K0. les heures oubliées (un serveur relancé, avant la fin de sa première passe) : aucun match du calendrier candidat ;
 *   P2. la même lecture, nouvelle passe : les heures retenues de nouveau ;
 *   K1. la vraie passe d'avant coup d'envoi (runKickoffPreMatchAnalyses), FotMob FERMÉ (la constante du code : ce script
 *       n'est pas de ceux qui l'ouvrent), à T0 : Lyon – Marseille (40 min avant) candidat, en attente de composition
 *       (aucune, FotMob fermé : la passe attend jusqu'à 30 min du coup d'envoi) ; Lorient – Lyon (à 3 h) non ;
 *   K2. à T0 + 15 min : Lyon – Marseille (25 min avant) analysé une fois, à son heure, timing « coup-d-envoi », sans
 *       identifiant FotMob ;
 *   K3. à T0 + 20 min : rien de refait (l'analyse du coup d'envoi est faite) ;
 *   K4. à T0 + 2 h 35 : Lorient – Lyon (25 min avant) analysé ; Lyon – Marseille (commencé) non.
 * L'essai lance ce script deux fois : sur la réparation, puis sur le témoin (le bloc de la réparation remis à
 * « if (!f) continue; » dans la copie) — aucun match du calendrier analysé.
 * Claude SIMULÉ, 365Scores SIMULÉ, FotMob FERMÉ, aucune donnée réelle. Sortie : une ligne JSON.
 */

import fs from 'node:fs';
import path from 'node:path';
import { installerClaudeSimule, importeur, usageSimule, coutSimule } from './claudeSimule.mjs';

const [serveur] = process.argv.slice(2);
const imp = importeur(serveur);
const RUNTIME = path.join(serveur, 'data', 'runtime');
const ecrire = (nom, contenu) => fs.writeFileSync(path.join(RUNTIME, nom), JSON.stringify(contenu, null, 1));
const dansLaCopie = (f) => path.resolve(f).toLowerCase().startsWith(path.resolve(serveur).toLowerCase());

const { resolveDbPath } = await imp('data/db/matchStatsDb.js');
if (path.resolve(resolveDbPath()).toLowerCase() !== path.resolve(process.env.MATCH_STATS_DB).toLowerCase()) throw new Error('Base inattendue');
const { getFixturePaths } = await imp('data/repositories/fixturesRepository.js');
const auto = await imp('core/ai/autoMatchAiTrigger.js');
const C = await imp('data/sources365/calendrier365.js');
const H365 = await imp('data/sources365/heuresDuCoupDEnvoi365.js');
const { fotmobOuvert } = await imp('data/sources365/interrupteur.js');
const { adaptSeasonCalendarMatch } = await imp('data/adapters/seasonCalendarAdapter.js');
const { getByMatchId } = await imp('data/repositories/matchAiAnalysisRepository.js');
const { env } = await imp('config/env.js');
const { __viderLaFileSansEcrire } = await imp('data/enregistreurs/file.js');

// La pendule : figée par garde.mjs (CM_TEST_MAINTENANT), avancée ici à la main (K2). `new Date()` reste à T0.
const T0 = Date.now();
let maintenant = T0;
Date.now = () => maintenant;
const MIN = 60_000;
const H = 60 * MIN;
const iso = (ms) => new Date(ms).toISOString();
const JOUR = iso(T0).slice(0, 10);
if (iso(T0 + 3 * H).slice(0, 10) !== JOUR) throw new Error('T0 trop tard dans la journée UTC pour ce scénario');

const s = { fotmobOuvert: fotmobOuvert() };

// ------------------------------------------------------------- P1. la vraie lecture des journées proches
const match = (id, startTime, home, away, [statusText, shortStatusText, statusGroup] = ['Scheduled', 'Sched.', 2], scores = [-1, -1]) => ({
  id,
  competitionId: 37,
  startTime,
  statusGroup,
  statusText,
  shortStatusText,
  homeCompetitor: { id: home[0], name: home[1], score: scores[0] },
  awayCompetitor: { id: away[0], name: away[1], score: scores[1] }
});
const LYON = [465, 'Lyon'];
const MARSEILLE = [469, 'Olympique de Marseille'];
const LORIENT = [472, 'Lorient'];
const COUP_1 = T0 + 40 * MIN;
const COUP_2 = T0 + 3 * H;
const LISTE = [
  match(4990001, iso(COUP_1).replace('.000Z', '+00:00'), LYON, MARSEILLE),
  match(4990002, iso(COUP_2).replace('.000Z', '+00:00'), LORIENT, LYON),
  match(4990003, iso(T0 - 3 * H).replace('.000Z', '+00:00'), MARSEILLE, LORIENT, ['Ended', 'Ended', 4], [1, 1])
];
const LECTEURS = Object.freeze({ nomLePlusRecent: () => null, clubsDeLaCompetition: () => [], rangeesVoisines: () => 0 });
const fauxClient = () => ({
  appels: [],
  async jour(date, { videPermis = false } = {}) {
    this.appels.push(date);
    if (date !== JOUR) {
      if (videPermis) return { date, games: [], requetes: 1 };
      throw Object.assign(new Error(`liste du ${date} vide`), { name: 'Erreur365', nature: 'vide', requetes: 1 });
    }
    return { date, games: LISTE, requetes: 1 };
  },
  async calendrier() {
    throw new Error('calendrier() non attendu');
  }
});
const lire = async () => {
  const client = fauxClient();
  const r = await C.lireLesJourneesProches365({ client, calendrierGarde: [], derniere: iso(T0 - 6 * H), reperes: {}, maintenant: T0, ctx: {}, lecteurs: LECTEURS });
  return { r, appels: client.appels };
};
const { r: p1, appels: appelsP1 } = await lire();
if (!appelsP1.includes(JOUR)) throw new Error(`la lecture n’a pas demandé le ${JOUR} : ${appelsP1.join(', ') || 'aucune journée'}`);
const adaptes = p1.entrees.map((e) => adaptSeasonCalendarMatch(e, 1000));
s.P1 = {
  appels: appelsP1,
  entrees: p1.entrees.map((e) => [e.date, e.league, e.homeName, e.awayName, e.status]),
  journees: H365.journeesRetenues365(),
  heures: adaptes.map((m) => [m.matchId, H365.heureDuCoupDEnvoi365(m) === null ? null : iso(H365.heureDuCoupDEnvoi365(m))])
};

// Le calendrier de la copie : les entrées que la lecture a rendues (rien de recopié à la main) ; aucune cote.
ecrire('season-calendar.json', p1.entrees);
const instantane = getFixturePaths().odds;
if (!dansLaCopie(instantane)) throw new Error('instantané des cotes hors de la copie');
fs.mkdirSync(path.dirname(instantane), { recursive: true });
fs.writeFileSync(instantane, JSON.stringify([{ data: [] }]));
env.matchStatsRefresh.enabled = true;
env.enregistreurs.enabled = true;
ecrire('budget-claude.json', { tokensParJour: 1_000_000, tokensParSemaine: 5_000_000, mode: 'auto', enregistreLe: iso(T0 - 4 * H) });

// Le Claude simulé (installerClaudeSimule fait ses contrôles : aucun jeton, aucun exécutable).
const claude = await installerClaudeSimule(serveur, { tokens: () => 20_000 });
const appels = [];
claude.cc.__testing.simulerClaude(async ({ appel }) => {
  appels.push({ type: appel?.type ?? null });
  return {
    is_error: false,
    structured_output: { summary: `Analyse simulée n° ${appels.length}.`, keyFactors: [], marketViews: [], marketReviews: [], caveats: 'simulée' },
    usage: usageSimule(20_000),
    total_cost_usd: coutSimule(20_000)
  };
});
const bilanDe = (r) => ({ ok: r.ok, failed: r.failed, candidates: r.candidates ?? null, enAttente: r.enAttente ?? null, tropTard: r.tropTard ?? null, samples: r.samples ?? [], nonConfigure: r.nonConfigure ?? false });
const analyseDe = (matchId) => {
  const e = getByMatchId(matchId);
  if (!e) return null;
  return {
    timing: e.timing ?? null,
    commenceTime: e.commenceTime ?? e.match?.commenceTime ?? e.engineResult?.commenceTime ?? null,
    fotmobMatchId: e.lineupSnapshot?.fotmobMatchId ?? null,
    source: e.lineupSnapshot?.source ?? null
  };
};
const passe = async () => {
  const avant = appels.length;
  const bilan = bilanDe(await auto.runKickoffPreMatchAnalyses({ limit: 150 }));
  return { bilan, appels: appels.slice(avant), analyses: Object.fromEntries(adaptes.map((m) => [m.matchId, analyseDe(m.matchId)])) };
};

// ------------------------------------------------------------- K0. heures oubliées : rien
H365.oublierLesHeures365();
s.K0 = await passe();

// ------------------------------------------------------------- P2 puis K1 (T0), K2 (+ 15 min), K3 (+ 20 min), K4 (+ 2 h 35)
const { r: p2 } = await lire();
s.P2 = { entrees: p2.entrees.length, journees: H365.journeesRetenues365() };
s.K1 = await passe();
maintenant = T0 + 15 * MIN;
s.K2 = await passe();
maintenant = T0 + 20 * MIN;
s.K3 = await passe();
maintenant = T0 + 2 * H + 35 * MIN;
s.K4 = await passe();
maintenant = T0;

__viderLaFileSansEcrire();
claude.arreter();
console.log(JSON.stringify({ ok: true, ...s }));
