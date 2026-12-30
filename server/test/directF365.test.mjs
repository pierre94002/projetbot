/**
 * Étape F du plan (30/12/2026), phase 2 du Direct sur 365Scores (conception F-direct v2, § 2.3 et § 2.4 ; décisions v2 D4
 * à D7) — LA BOUCLE DU DIRECT QUAND FOTMOB EST FERMÉ (jobs/liveWatch.js, ses blocs « étape F »), le prochain coup d'envoi
 * des journées 365Scores (heuresDuCoupDEnvoi365.js, prochainCoupDEnvoi365), la ligne « direct » des enregistreurs
 * (enregistreurs/etat.js), le journal et le classeur de la recette, et les phrases de l'écran (ui/src/utils/direct.js).
 * Tout est FABRIQUÉ ici : un faux lecteur du Direct 365 posé par __lecteurDuDirect365PourEssais (jamais le vrai : un
 * lecteur de garde qui lève est remis après chaque essai), des rangées de liste fabriquées (aides/directFabrique.mjs),
 * l'heure de chaque tour donnée ; aucun réseau (fetch bouché et compté : 0 à la fin), aucune base (rangs passés : jamais
 * prioritesParDefaut ; une base SQLite EN MÉMOIRE pour la lecture), aucune file d'écriture (enFile capturé), aucun serveur.
 *   node --test --test-reporter=spec test/directF365.test.mjs        (depuis server/)
 *
 *   A   prochainCoupDEnvoi365 : le plus tôt, 30 min de retard au plus, journées lues il y a 7 h au plus, ambiguës ignorées ;
 *   B   la cadence sur 365 (S1 à S3b) : liste aux minutes 0, 2 et 4 de chaque tranche de 5 (chaque minute avec un match
 *       prioritaire en cours ; toutes les 2 minutes tout juste en « économie », prioritaire ou non : 2e relecture, N3),
 *       instantanés toutes les 5 minutes, statistiques toutes les 15 (5 pour un prioritaire ; en économie, aucune hors
 *       prioritaires, et toutes les 6 minutes pour un prioritaire) ;
 *   C   R7 : un coup d'envoi proche seul → la liste toutes les 2 minutes (277 lectures en 10 h, 60 sans les heures) ; la
 *       journée complète (330 ; FotMob, témoin : 546) ; chaque match vu et relevé au premier tour qui le liste ;
 *   D   les refus du lecteur (plafond, pannes, ferme avec ou sans heure, FotmobFerme) : jamais une erreur comptée ; l'arrêt
 *       dit dans le statut ; les témoins (erreurs vraies, lecteurs injectés) ;
 *   E   3 statistiques ratées de suite → 15 minutes sans statistiques, la liste continue ; le témoin FotMob ;
 *   F   un détail 365 illisible ne vaut pas un détail lu ; la source « 365 : … » des instantanés et de la fin ;
 *   G   startLiveWatch : 2 statistiques par minute au plus quand FotMob est fermé ;
 *   H   la ligne « direct » des enregistreurs (sans base) : FotMob fermé et la boucle sur 365 → jamais « coupé » ; témoins ;
 *   I   de la boucle à la lecture (lectureDuDirect) : la source, l'arrêt, les compteurs du lecteur 365 ;
 *   J   le classeur et le journal de la recette : un direct arrêté sur 365Scores n'est jamais une panne de FotMob ;
 *   K   l'écran : la source par l'identifiant, l'arrêt en quatre phrases, la charge, D4 (rouges anciens), D5 (tirs au but,
 *       « score non lu ») ; FotMob et une réponse sans source gardent leurs phrases mot pour mot.
 *   N   la relecture du code du 30/12/2026 (retenus 2, 3, 6, 7, 8, 10, 12, 14) : un match de rang « moteur » n'est pas
 *       prioritaire ; des rouges jamais lus cachent les pourcentages ; le VRAI lecteur (sans réglage) sur un faux client ;
 *       les refus pendant les statistiques ; « pannes » dit jusqu'à la liste reçue ; qui arrête au plafond ; la console ;
 *       Réglages sans liste lue ; le sous-titre de la page du match. La 2e relecture du 30/12/2026 : N1 (la mi-temps
 *       comprise, K6), N3 (l'économie avec un prioritaire, B3b), N4 (l'âge des rouges quand la pause a été vue, K7).
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tourDuDirect, __reglerDirect, __lecteurDuDirect365PourEssais, getLiveWatchStatus, getEtatMinute, startLiveWatch, stopLiveWatch, MAX_DETAILS_365_PAR_MINUTE } from '../src/jobs/liveWatch.js';
import { retenirLesHeures365, prochainCoupDEnvoi365, oublierLesHeures365 } from '../src/data/sources365/heuresDuCoupDEnvoi365.js';
import { ErreurDuDirect365, creerLecteurDuDirect365, REGLAGES_DU_DIRECT_365 } from '../src/data/sources365/lecteurDuDirect365.js';
import { idDuDirect365, ligneDuDirect365 as rangeeDuDirect365 } from '../src/data/sources365/direct365.js';
import { competitionDe365 } from '../src/data/sources365/competitions365.js';
import { phaseDuReleve, etatDuMatch } from '../src/data/direct/etatDuDirect.js';
import { suivre } from '../src/data/direct/memoireDuDirect.js'; // 2e relecture du 30/12/2026 (N4) : une vraie mémoire du Direct
import { FotmobFerme, __essais } from '../src/data/sources365/interrupteur.js';
import { ligneDirectCoupee365, ligneDuDirect365, raisonDuDirect365, FOURNISSEUR_DU_DIRECT_365, RAISON_DIRECT_COUPE_365, __problemesPourLesEssais365 } from '../src/data/enregistreurs/etat.js';
import { ENREGISTREURS } from '../src/data/enregistreurs/communs.js';
import { classerUnEvenement } from '../src/data/recette/classerLesEvenements.js';
import * as J from '../src/data/recette/journalDeLaRecette.js';
import * as L from '../src/data/direct/lectureDuDirect.js';
import * as F from './aides/directFabrique.mjs';

// Comme recetteJournal.test.mjs : lancé par `node` seul, aucun chemin par défaut de la recette ne mène chez Pierre.
if (!process.env.NODE_TEST_CONTEXT && !process.env.CM_TEST_DOSSIER) process.env.CM_TEST_DOSSIER = '1';

// AUCUN RÉSEAU : fetch bouché et compté (le faux lecteur n'en fait aucun ; un appel serait un vrai lecteur créé par erreur).
const appelsReseau = [];
globalThis.fetch = async (...args) => {
  appelsReseau.push(String(args[0] ?? ''));
  throw new Error('Appel réseau interdit dans les tests (directF365)');
};

const ICI = path.dirname(fileURLToPath(import.meta.url));
const W = await import(pathToFileURL(path.resolve(ICI, '..', '..', 'ui', 'src', 'utils', 'direct.js')).href);
const SOURCE_ETAT = fs.readFileSync(path.join(ICI, '../src/data/enregistreurs/etat.js'), 'utf8');

const MIN = 60_000;
const iso = (t) => new Date(t).toISOString();
const APO = String.fromCharCode(0x2019);
const ks = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const MINUIT = '2026-12-31T00:00:00.000Z';
const T0 = Date.parse('2026-12-30T15:00:17.000Z');
const ID_A = idDuDirect365(4000001);
const ID_B = idDuDirect365(4000002);
const CLUBS = { [ID_A]: ['fotmob-8101', 'fotmob-8102'], [ID_B]: ['fotmob-8103', 'fotmob-8104'], 4000001: ['fotmob-8101', 'fotmob-8102'], 4000002: ['fotmob-8103', 'fotmob-8104'] };

// ------------------------------------------------------------ les aides

/** L'heure du faux lecteur (celle du tour en cours). */
const H = { t: 0 };

/** Un faux lecteur du Direct 365 ({ lireListe, lireDetail, etat }, comme creerLecteurDuDirect365) ; ses appels notés. */
function faux365({ liste = () => [], detail = (t, id) => detailLisible(id), economie = false, requetesDuJour = 0 } = {}) {
  const appels = { listes: [], details: [] };
  const etat = () => ({
    source: '365Scores',
    jourUtc: new Date(H.t).toISOString().slice(0, 10),
    requetesDuJour,
    plafondParJour: 1800,
    plafondDepuis: 'la dernière relance du serveur',
    reserve: 800,
    restantAuPlafond: Math.max(0, 1800 - requetesDuJour),
    economie: typeof economie === 'function' ? economie(H.t) : economie,
    listes: { lues: appels.listes.length, echecs: 0, refus: 0 },
    statistiques: { lues: appels.details.length, echecs: 0, refus: 0, vides: 0, introuvables: 0 },
    repli: { lectures: 0 }
  });
  const lecteur = {
    lireListe: async (date) => {
      appels.listes.push({ t: H.t, date });
      return liste(H.t, date);
    },
    lireDetail: async (id) => {
      appels.details.push({ t: H.t, id });
      return detail(H.t, id);
    },
    etat
  };
  return { appels, lecteur };
}

/** Des lecteurs INJECTÉS (le chemin de FotMob : la boucle d'avant l'étape F). */
function fauxFotmob({ liste = () => [], detail = (t, id) => ({ ...detailLisible(id), coverage: 'xG' }) } = {}) {
  const appels = { listes: [], details: [] };
  return {
    appels,
    lireListe: async (date) => {
      appels.listes.push({ t: H.t, date });
      return liste(H.t, date);
    },
    lireDetail: async (id) => {
      appels.details.push({ t: H.t, id });
      return detail(H.t, id);
    }
  };
}

/** Le lecteur de GARDE : posé après chaque essai, il lève (le vrai lecteur, et son client 365Scores, ne sont jamais créés). */
const GARDE = Object.freeze({
  lireListe: async () => {
    throw new Error('lecteur 365 de garde : aucun essai ne le lit');
  },
  lireDetail: async () => {
    throw new Error('lecteur 365 de garde : aucun essai ne le lit');
  },
  etat: () => null
});
__lecteurDuDirect365PourEssais(GARDE);

/** detailDuDirect365 lisible (statistiques comprises) ; illisible (camps pas sûrs : tout à null). */
const detailLisible = (id) => ({
  matchId: String(id),
  started: true,
  finished: false,
  cancelled: false,
  homeGoals: 1,
  awayGoals: 0,
  liveMinute: 34,
  liveAddedTime: null,
  liveLabel: `34${APO}`,
  liveMaxTime: 90,
  halfTime: false,
  homeRedCards: 0,
  awayRedCards: 0,
  xgHome: null,
  xgAway: null,
  stats: { home: { 'Total Shots': 5, 'Corner Kicks': 2 }, away: { 'Total Shots': 3, 'Corner Kicks': 1 } },
  coverage: '365'
});
const detailIllisible = (id) => ({ matchId: String(id), started: null, finished: null, cancelled: null, homeGoals: null, awayGoals: null, liveMinute: null, liveAddedTime: null, liveLabel: null, liveMaxTime: null, halfTime: null, homeRedCards: null, awayRedCards: null, xgHome: null, xgAway: null, stats: null, coverage: '365' });

/** Une rangée de la liste : le match `id`, commencé `coupMin` minutes avant T0 (Premier League, championnat suivi). */
function rangee(id, coupMin, { finished = false, t0 = T0 } = {}) {
  const [homeId, awayId] = CLUBS[id] ?? ['fotmob-8901', 'fotmob-8902'];
  return F.listeEnJeu({ id, homeId, awayId, kickoff: iso(t0 - coupMin * MIN), label: `34${APO}`, finished });
}

const sansRang = () => ({ equipesFavorites: new Set(), liguesFavorites: new Set(), paires: new Set(), moteur: new Set() });
const favoris = (...ids) => ({ ...sansRang(), equipesFavorites: new Set(ids) });

/** Les lignes que la boucle met en file (copiées : la boucle garde ses objets). */
let lignes = [];
/** Un tour à l'heure `t` : rangs passés (jamais la base), pas de pause, la file capturée ; lecteurs injectés si donnés. */
async function tour(t, { rangs = sansRang(), lireListe = null, lireDetail = null } = {}) {
  H.t = t;
  const options = { maintenant: t, rangs, pauseMs: 0, enFile: (l) => lignes.push(...structuredClone(l)) };
  if (lireListe) options.lireListe = lireListe;
  if (lireDetail) options.lireDetail = lireDetail;
  return tourDuDirect(options);
}
const kDe = (t, t0 = T0) => (t - t0) / MIN;
const lignesDe = (id) => lignes.filter((l) => l.fotmobId === id);

afterEach(() => {
  stopLiveWatch();
  __essais.remettre();
  oublierLesHeures365();
  __lecteurDuDirect365PourEssais(GARDE);
  __reglerDirect();
  lignes = [];
});

/** Rejoue les tours k = a..b (une minute d'écart) avec le faux lecteur 365 `f` (ou des lecteurs injectés). */
async function rejouer(a, b, { f = null, injectes = null, rangs = sansRang(), t0 = T0, avant = null } = {}) {
  if (f) __lecteurDuDirect365PourEssais(f.lecteur);
  const bilans = [];
  for (let k = a; k <= b; k++) {
    if (avant) avant(k, t0 + k * MIN);
    bilans.push(await tour(t0 + k * MIN, { rangs, ...(injectes ? { lireListe: injectes.lireListe, lireDetail: injectes.lireDetail } : {}) }));
  }
  return bilans;
}

// ------------------------------------------------------------ A. prochainCoupDEnvoi365

test('A — prochainCoupDEnvoi365 : le plus tôt des journées 365Scores retenues, 30 min de retard au plus, lues il y a 7 h au plus (7 h tout juste comprises) ; une heure ambiguë ou une journée lue à une heure illisible ignorées ; illisible ou oublié → null', () => {
  const t = Date.parse('2026-12-30T12:00:00.000Z');
  const h = (j, kickoff, date = '2026-12-30') => ({ league: 'Premier League - England', date, homeName: `Domicile ${j}`, awayName: `Exterieur ${j}`, kickoff });
  assert.equal(prochainCoupDEnvoi365(t), null, 'rien de retenu');
  retenirLesHeures365([{ date: '2026-12-30', heures: [h(1, t + 3 * 3_600_000), h(2, t + 3_600_000), h(3, t - 31 * MIN), h(4, t - 30 * MIN), h(5, t + 8 * 3_600_000)] }], t);
  assert.equal(prochainCoupDEnvoi365(t), t - 30 * MIN, 'un coup d’envoi en retard de 30 min compte encore ; de 31 min, plus');
  assert.equal(prochainCoupDEnvoi365(t + 1), t + 3_600_000);
  assert.equal(prochainCoupDEnvoi365(t + 7 * 3_600_000), t + 8 * 3_600_000, 'la journée lue il y a 7 h tout juste sert encore');
  assert.equal(prochainCoupDEnvoi365(t + 7 * 3_600_000 + 1), null, 'lue il y a plus de 7 h : ne sert plus');
  // Une heure ambiguë (même match, deux heures) ne compte pas ; une journée lue à une heure illisible non plus.
  retenirLesHeures365([{ date: '2026-12-31', heures: [h(6, t + 10 * MIN, '2026-12-31'), h(6, t + 20 * MIN, '2026-12-31')] }], t);
  retenirLesHeures365([{ date: '2027-01-01', heures: [h(7, t + 5 * MIN, '2027-01-01')] }], 'illisible');
  assert.equal(prochainCoupDEnvoi365(t + 1), t + 3_600_000);
  assert.equal(prochainCoupDEnvoi365('pas une date'), null);
  assert.equal(prochainCoupDEnvoi365(null), null);
  oublierLesHeures365();
  assert.equal(prochainCoupDEnvoi365(t), null);
});

// ------------------------------------------------------------ B. la cadence sur 365 (S1 à S3b)

const DETAILS_S1 = [0, 15, 30, 45, 60];

test('B1 (S1) — FotMob fermé, un match 365 non prioritaire : la liste aux minutes 0, 2 et 4 de chaque tranche de 5 (37 lectures en 61 tours), un instantané toutes les 5 minutes (13), les statistiques toutes les 15 (5) ; « 365 : liste + détail » ou « 365 : liste »', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_A, 30)] });
  const bilans = await rejouer(0, 60, { f });
  const listes = f.appels.listes.map((x) => kDe(x.t));
  assert.deepEqual(listes, ks(0, 60).filter((k) => [0, 2, 4].includes(k % 5)));
  assert.equal(listes.length, 37);
  assert.ok(f.appels.listes.every((x) => x.date === '2026-12-30'), 'la liste du jour UTC seulement (15 h UTC)');
  assert.equal(bilans[1].listeAttendue365, iso(T0 + 2 * MIN), 'la minute 1 attend la liste de la minute 2');
  assert.equal(bilans[1].listeLue, false);
  const a = lignesDe(ID_A);
  assert.deepEqual(a.map((l) => kDe(Date.parse(l.takenAt))), ks(0, 60).filter((k) => k % 5 === 0));
  assert.deepEqual(f.appels.details.map((x) => [kDe(x.t), x.id]), DETAILS_S1.map((k) => [k, ID_A]));
  assert.deepEqual(a.map((l) => l.source), a.map((l) => (DETAILS_S1.includes(kDe(Date.parse(l.takenAt))) ? '365 : liste + détail' : '365 : liste')));
  assert.deepEqual([a[0].detailAt, a[0].coverage, a[0].stats], [iso(T0), '365', { 'Total Shots': [5, 3], 'Corner Kicks': [2, 1] }]);
  assert.deepEqual([a[1].detailAt, a[1].stats, a[1].coverage], [null, null, '365'], 'la liste seule garde la couverture');
  assert.ok(bilans.every((b) => b.erreurs === 0 && !b.suspendu));
  // Le statut et l'état de la minute disent 365Scores et les compteurs du lecteur.
  const st = getLiveWatchStatus(T0 + 60 * MIN);
  assert.deepEqual([st.source, st.arret, st.suspendu], ['365Scores', null, false]);
  assert.deepEqual(st.charge365, f.lecteur.etat());
  assert.deepEqual(st.statistiques365, { rateesDeSuite: 0, enPauseJusqua: null });
  const em = getEtatMinute(T0 + 60 * MIN);
  assert.deepEqual([em.source, em.charge365.listes.lues, em.charge365.statistiques.lues], ['365Scores', 37, 5]);
  assert.deepEqual([em.charge.listes, em.charge.details, em.charge.tours, em.charge.horsPlafond], [37, 5, 61, 0]);
  // Jumeau de directBoucle.test.mjs:198 (les clés exactes de la charge) : sur 365Scores, les mêmes clés, dans le même ordre ;
  // les compteurs 365 à part (charge365, source).
  assert.deepEqual(Object.keys(em.charge), ['listesFotmob', 'listesServies', 'listesEnEchec', 'tours', 'listes', 'details', 'horsPlafond']);
});

test('B2 (S2) — un match PRIORITAIRE (favori) en cours : la liste chaque minute (61), ses statistiques toutes les 5 minutes (13) ; le non prioritaire à côté toutes les 15 (5) ; 2 statistiques par minute au plus', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_A, 30), rangee(ID_B, 20)] });
  await rejouer(0, 60, { f, rangs: favoris(CLUBS[ID_B][0]) });
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), ks(0, 60));
  const details = (id) => f.appels.details.filter((x) => x.id === id).map((x) => kDe(x.t));
  assert.deepEqual(details(ID_B), ks(0, 60).filter((k) => k % 5 === 0));
  assert.deepEqual(details(ID_A), DETAILS_S1);
  assert.equal(f.appels.details.length, 18);
  for (const id of [ID_A, ID_B]) assert.deepEqual(lignesDe(id).map((l) => kDe(Date.parse(l.takenAt))), ks(0, 60).filter((k) => k % 5 === 0), id);
  assert.ok(lignesDe(ID_B).every((l) => l.source === '365 : liste + détail'));
  const parTour = new Map();
  for (const x of f.appels.details) parTour.set(x.t, (parTour.get(x.t) ?? 0) + 1);
  assert.ok([...parTour.values()].every((n) => n <= 2));
});

test('B3 (S3, S3b) — en « économie » (80 % du plafond du jour) : sans prioritaire, la liste toutes les 2 minutes tout juste (31), un instantané toutes les 6 minutes (11), aucune statistique ; avec un prioritaire, la liste toutes les 2 minutes aussi (2e relecture du 30/12/2026, N3), SES statistiques seulement, toutes les 6 minutes', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_A, 30)], economie: true });
  await rejouer(0, 60, { f });
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), ks(0, 60).filter((k) => k % 2 === 0));
  assert.deepEqual(lignesDe(ID_A).map((l) => kDe(Date.parse(l.takenAt))), ks(0, 60).filter((k) => k % 6 === 0));
  assert.ok(lignesDe(ID_A).every((l) => l.source === '365 : liste' && l.detailAt === null));
  assert.equal(f.appels.details.length, 0);
  assert.equal(getLiveWatchStatus(T0 + 60 * MIN).charge365.economie, true);

  // S3b : un prioritaire (B) et un autre (A), toujours en économie.
  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const g = faux365({ liste: () => [rangee(ID_A, 30), rangee(ID_B, 20)], economie: true });
  await rejouer(0, 60, { f: g, rangs: favoris(CLUBS[ID_B][0]) });
  // 2e relecture du 30/12/2026 (N3) : en économie, la liste toutes les 2 minutes tout juste, même avec un prioritaire en cours.
  assert.deepEqual(g.appels.listes.map((x) => kDe(x.t)), ks(0, 60).filter((k) => k % 2 === 0));
  // Les statistiques du prioritaire ne partent qu'avec une liste : toutes les 6 minutes (10 par heure au lieu de 12).
  assert.deepEqual(g.appels.details.map((x) => [kDe(x.t), x.id]), ks(0, 60).filter((k) => k % 6 === 0).map((k) => [k, ID_B]));
  assert.deepEqual(lignesDe(ID_A).map((l) => [kDe(Date.parse(l.takenAt)), l.source]), ks(0, 60).filter((k) => k % 6 === 0).map((k) => [k, '365 : liste']));
});

// ------------------------------------------------------------ C. R7 : le coup d'envoi proche, la journée complète

const T0R = Date.parse('2026-12-30T07:00:17.000Z');
const K = (j) => Date.parse('2026-12-30T08:00:00.000Z') + j * 30 * MIN;
const JOURNEE = () => [{ date: '2026-12-30', heures: ks(0, 19).map((j) => ({ league: 'Premier League - England', date: '2026-12-30', homeName: `Domicile ${j}`, awayName: `Exterieur ${j}`, kickoff: K(j) })) }];
/** Les heures de la journée retenues comme par la passe (toutes les 3 heures : jamais vieilles de plus de 7 h). */
const retenir = (k, t) => {
  if (k % 180 === 0) retenirLesHeures365(JOURNEE(), t);
};
/** La liste à l'heure t : le match j commencé de K(j) à K(j) + 110 min, fini jusqu'à K(j) + 140 min ; pas commencé, absent. */
function listeDeLaJournee(t, idDe) {
  const out = [];
  for (const j of ks(0, 19)) {
    if (t < K(j) || t >= K(j) + 140 * MIN) continue;
    out.push(F.listeEnJeu({ id: idDe(j), homeId: `fotmob-${9000 + 2 * j}`, awayId: `fotmob-${9001 + 2 * j}`, kickoff: iso(K(j)), label: `34${APO}`, finished: t >= K(j) + 110 * MIN }));
  }
  return out;
}

test('C1 (R7) — aucun match en cours, des coups d’envoi 365Scores à venir : la liste toutes les 10 minutes, puis toutes les 2 minutes dès un coup d’envoi à moins d’une minute (277 lectures en 10 h) ; sans les heures de 365Scores (témoin), 60', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [] });
  await rejouer(0, 599, { f, t0: T0R, avant: retenir });
  const k = f.appels.listes.map((x) => kDe(x.t, T0R));
  assert.deepEqual(k, [0, 10, 20, 30, 40, 50, ...ks(59, 599).filter((x) => x % 2 === 1)]);
  assert.equal(k.length, 277);
  const ecarts = f.appels.listes.slice(6).map((x, i, xs) => (i ? x.t - xs[i - 1].t : null)).slice(1);
  assert.ok(ecarts.every((e) => e === 2 * MIN), 'jamais plus d’une liste toutes les 2 minutes');
  // Témoin : les mêmes tours sans les heures retenues (oubliées d'abord : celles du premier rejeu restent sinon) → la règle
  // d'avant (toutes les 10 minutes).
  oublierLesHeures365();
  __reglerDirect({ maxDetailsParMinute: 2 });
  const g = faux365({ liste: () => [] });
  await rejouer(0, 599, { f: g, t0: T0R });
  assert.deepEqual(g.appels.listes.map((x) => kDe(x.t, T0R)), ks(0, 59).map((x) => 10 * x));
});

test('C2 (R7) — la journée complète (20 matchs, un toutes les 30 minutes) : 330 lectures de la liste en 10 h ; chaque match vu ET relevé au premier tour qui le liste ; FotMob (lecteurs injectés, témoin) : 546', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const id365 = (j) => idDuDirect365(4000001 + j);
  const f = faux365({ liste: (t) => listeDeLaJournee(t, id365) });
  await rejouer(0, 599, { f, t0: T0R, avant: retenir });
  const k = f.appels.listes.map((x) => kDe(x.t, T0R));
  assert.deepEqual(k, [0, 10, 20, 30, 40, 50, 59, 61, 63, ...ks(65, 599).filter((x) => [0, 2, 4].includes(x % 5))]);
  assert.equal(k.length, 330);
  // Le premier instantané de chaque match : au premier tour qui le liste (le match 0 à K(0) + 77 s, les autres à K(j) + 17 s).
  for (const j of ks(0, 19)) {
    const premier = lignesDe(id365(j))[0]?.takenAt ?? null;
    const attendu = j === 0 ? iso(K(0) + 77_000) : j <= 17 ? iso(K(j) + 17_000) : null;
    assert.equal(premier, attendu, `match ${j}`);
  }
  assert.ok(lignes.filter((l) => l.kind === 'fin').every((l) => l.source === '365 : liste'));
  // La fin du match j vue au tour 170 + 30 j (K(j) + 110 min, une minute ronde) : les matchs 0 à 14 avant 17 h.
  assert.deepEqual(lignes.filter((l) => l.kind === 'fin').map((l) => l.takenAt), ks(0, 14).map((j) => iso(T0R + (170 + 30 * j) * MIN)));
  // Témoin : la boucle de FotMob (lecteurs injectés, identifiants FotMob) lit la liste à chaque tour d'un match en cours.
  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const g = fauxFotmob({ liste: (t) => listeDeLaJournee(t, (j) => String(4000001 + j)) });
  await rejouer(0, 599, { injectes: g, t0: T0R, avant: retenir });
  assert.equal(g.appels.listes.length, 546);
  assert.ok(lignes.every((l) => !String(l.source).startsWith('365')));
});

// ------------------------------------------------------------ D. les refus du lecteur

test('D1 — un refus « plafond » : aucune erreur comptée, la boucle arrêtée jusqu’à 00:00 UTC, l’arrêt dit (nature, depuis, jusqu’à, requêtes du jour, plafond) ; aucune lecture pendant l’arrêt ; témoin : le même refus par des lecteurs injectés est une erreur comptée', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const message = 'plafond du Direct atteint : 1800 requêtes du Direct aujourd’hui';
  const f = faux365({
    requetesDuJour: 1800,
    liste: () => {
      throw new ErreurDuDirect365('plafond', message, { pasAvant: MINUIT });
    }
  });
  const [b0, b1] = await rejouer(0, 1, { f });
  assert.deepEqual([b0.erreurs, b0.suspendu, b0.arret365, b0.listeLue], [0, MINUIT, 'plafond', false]);
  assert.deepEqual([b1.suspendu, b1.erreurs], [MINUIT, 0]);
  assert.equal(f.appels.listes.length, 1, 'aucune lecture pendant l’arrêt');
  const st = getLiveWatchStatus(T0 + 2 * MIN);
  assert.deepEqual([st.suspendu, st.suspenduJusqua, st.erreursConsecutives, st.erreur, st.source], [true, MINUIT, 0, null, '365Scores']);
  assert.deepEqual(st.arret, { nature: 'plafond', depuis: iso(T0), jusqua: MINUIT, raison: null, fermeLe: null, message, requetesDuJour: 1800, plafondParJour: 1800 });
  // Témoin : des lecteurs injectés (la boucle de FotMob) comptent ce refus comme une erreur, sans arrêt.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const g = fauxFotmob({
    liste: () => {
      throw new ErreurDuDirect365('plafond', message, { pasAvant: MINUIT });
    }
  });
  const [c0] = await rejouer(0, 0, { injectes: g });
  assert.deepEqual([c0.erreurs, c0.suspendu ?? null, c0.arret365 ?? null], [1, null, null]);
  const st2 = getLiveWatchStatus(T0 + MIN);
  assert.deepEqual([st2.source, st2.arret, st2.erreursConsecutives, st2.charge365], ['FotMob', null, 1, null]);
});

test('D2 — un refus « pannes » (365Scores ne répond plus) : arrêtée jusqu’à l’essai suivant (10 min), aucune lecture entre-temps, l’arrêt dit « pannes » ; la liste reçue ensuite efface l’arrêt', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({
    liste: (t) => {
      if (t < T0 + 10 * MIN) throw new ErreurDuDirect365('pannes', '365Scores ne répond plus (3 pannes de suite)', { pasAvant: iso(T0 + 10 * MIN) });
      return [rangee(ID_A, 30)];
    }
  });
  const bilans = await rejouer(0, 5, { f });
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), [0]);
  assert.ok(bilans.every((b) => b.erreurs === 0 && b.suspendu === iso(T0 + 10 * MIN)));
  const st = getLiveWatchStatus(T0 + 5 * MIN);
  assert.deepEqual([st.arret.nature, st.arret.jusqua, st.arret.depuis, st.erreursConsecutives], ['pannes', iso(T0 + 10 * MIN), iso(T0), 0]);
  const suite = await rejouer(6, 10, { f });
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), [0, 10]);
  assert.equal(suite.at(-1).listeLue, true);
  assert.deepEqual([getLiveWatchStatus(T0 + 10 * MIN).arret, getLiveWatchStatus(T0 + 10 * MIN).suspendu], [null, false]);
});

test('D3 — un refus « ferme » AVEC une heure de reprise : arrêtée jusqu’à cette heure, l’arrêt dit « ferme », sa raison et l’heure de la fermeture', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const fermeLe = iso(T0 - 2 * MIN);
  const f = faux365({
    liste: () => {
      throw new ErreurDuDirect365('ferme', '365Scores fermé pour l’appli (429)', { pasAvant: iso(T0 + 60 * MIN), raison: 'limite', fermeLe });
    }
  });
  const [b0, b1] = await rejouer(0, 1, { f });
  assert.deepEqual([b0.erreurs, b0.suspendu, b0.arret365, b1.suspendu], [0, iso(T0 + 60 * MIN), 'ferme', iso(T0 + 60 * MIN)]);
  const st = getLiveWatchStatus(T0 + MIN);
  assert.deepEqual(st.arret, { nature: 'ferme', depuis: iso(T0), jusqua: iso(T0 + 60 * MIN), raison: 'limite', fermeLe, message: '365Scores fermé pour l’appli (429)', requetesDuJour: 0, plafondParJour: 1800 });
  assert.equal(st.suspendu, true);
});

test('D4 — un refus « ferme » SANS heure : un état à part — pas suspendue, aucune erreur, une tentative à chaque tour (refusée sans requête par le lecteur), l’arrêt « ferme » dit depuis la fermeture ; la première liste reçue l’efface', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const fermeLe = iso(T0 - 2 * MIN);
  const f = faux365({
    liste: (t) => {
      if (t < T0 + 3 * MIN) throw new ErreurDuDirect365('ferme', '365Scores fermé pour l’appli (403)', { raison: 'acces-refuse', fermeLe });
      return [rangee(ID_A, 30)];
    }
  });
  const bilans = await rejouer(0, 2, { f });
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), [0, 1, 2]);
  assert.ok(bilans.every((b) => b.erreurs === 0 && !b.suspendu && b.ferme365 === fermeLe));
  const st = getLiveWatchStatus(T0 + 2 * MIN);
  assert.deepEqual([st.suspendu, st.suspenduJusqua, st.erreursConsecutives], [false, null, 0]);
  assert.deepEqual(st.arret, { nature: 'ferme', depuis: fermeLe, jusqua: null, raison: 'acces-refuse', message: '365Scores fermé pour l’appli (403)' });
  const [b3] = await rejouer(3, 3, { f });
  assert.equal(b3.listeLue, true);
  assert.equal(getLiveWatchStatus(T0 + 3 * MIN).arret, null);
});

test('D5 — FotMob fermé sur la boucle de 365Scores (FotmobFerme) : jamais une erreur comptée ; des erreurs vraies (HTTP 500) restent comptées et arrêtent la boucle après 5, l’arrêt « erreurs » dit ; témoin : FotmobFerme par des lecteurs injectés est compté', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({
    liste: () => {
      throw new FotmobFerme('https://www.fotmob.com/api/data/matches?date=20261230');
    }
  });
  const bilans = await rejouer(0, 6, { f });
  assert.ok(bilans.every((b) => b.erreurs === 0 && !b.suspendu));
  assert.deepEqual([getLiveWatchStatus(T0 + 6 * MIN).erreursConsecutives, getLiveWatchStatus(T0 + 6 * MIN).arret], [0, null]);
  // Des erreurs vraies sur 365 : comptées, 5 de suite → 30 minutes d'arrêt, nature « erreurs ».
  __reglerDirect({ maxDetailsParMinute: 2 });
  const g = faux365({
    liste: () => {
      throw new Error('HTTP 500');
    }
  });
  const e = await rejouer(0, 4, { f: g });
  assert.deepEqual(e.map((b) => b.erreurs), [1, 1, 1, 1, 1]);
  assert.equal(e[4].suspendu, iso(T0 + 34 * MIN));
  assert.deepEqual(getLiveWatchStatus(T0 + 5 * MIN).arret, { nature: 'erreurs', depuis: iso(T0 + 4 * MIN), jusqua: iso(T0 + 34 * MIN), raison: null, message: 'liste du 2026-12-30 : HTTP 500', erreurs: 5 });
  // Témoin : par des lecteurs injectés, FotmobFerme est une erreur comptée.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const h = fauxFotmob({
    liste: () => {
      throw new FotmobFerme();
    }
  });
  const [c0] = await rejouer(0, 0, { injectes: h });
  assert.equal(c0.erreurs, 1);
});

// ------------------------------------------------------------ E. 3 statistiques ratées de suite

test('E1 — 3 statistiques ratées de suite (HTTP 502) : plus aucune pendant 15 minutes, la liste continue et les instantanés de la liste seule tout de suite ; puis elles reprennent ; témoin FotMob : les détails réessayés', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const detail = (t, id) => {
    if (t < T0 + 10 * MIN) throw new Error('HTTP 502');
    return detailLisible(id);
  };
  const f = faux365({ liste: () => [rangee(ID_A, 40), rangee(ID_B, 30)], detail });
  const bilans = await rejouer(0, 10, { f });
  assert.deepEqual(getLiveWatchStatus(T0 + 10 * MIN).statistiques365, { rateesDeSuite: 0, enPauseJusqua: iso(T0 + 17 * MIN) });
  await rejouer(11, 19, { f });
  assert.deepEqual(f.appels.details.map((x) => [kDe(x.t), x.id]), [[0, ID_A], [0, ID_B], [2, ID_A], [19, ID_A], [19, ID_B]]);
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), [0, 2, 4, 5, 7, 9, 10, 12, 14, 15, 17, 19]);
  for (const id of [ID_A, ID_B]) {
    assert.deepEqual(lignesDe(id).map((l) => [kDe(Date.parse(l.takenAt)), l.source]), [[4, '365 : liste'], [9, '365 : liste'], [14, '365 : liste'], [19, '365 : liste + détail']], id);
  }
  assert.ok(bilans.every((b) => !b.suspendu), 'la boucle n’est jamais arrêtée');
  assert.equal(getLiveWatchStatus(T0 + 19 * MIN).statistiques365.enPauseJusqua, null);
  // Témoin : la boucle de FotMob (lecteurs injectés) réessaie les détails dus pendant ces minutes.
  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const g = fauxFotmob({ liste: () => [rangee('4000001', 40), rangee('4000002', 30)], detail });
  await rejouer(0, 14, { injectes: g });
  assert.deepEqual(g.appels.details.filter((x) => kDe(x.t) >= 4).map((x) => kDe(x.t)), [8, 8, 9, 9, 10, 10]);
  assert.equal(getLiveWatchStatus(T0 + 14 * MIN).statistiques365, null);
});

// ------------------------------------------------------------ F. le détail illisible, la source des lignes

test('F1 — un détail 365 illisible ne vaut pas un détail lu : instantané de la liste seule (« 365 : liste », sans heure de détail) ; témoin : lisible → « 365 : liste + détail »', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_A, 30)], detail: (t, id) => detailIllisible(id) });
  const [b] = await rejouer(0, 0, { f });
  assert.equal(b.details, 1);
  const [l] = lignesDe(ID_A);
  assert.deepEqual([l.source, l.detailAt, l.stats, l.homeGoals, l.minuteLabel], ['365 : liste', null, null, 0, `34${APO}`]);
  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const g = faux365({ liste: () => [rangee(ID_A, 30)] });
  await rejouer(0, 0, { f: g });
  const [m] = lignesDe(ID_A);
  assert.deepEqual([m.source, m.detailAt, m.homeGoals], ['365 : liste + détail', iso(T0), 1]);
});

test('F2 — la fin d’un match 365Scores : l’instantané « fin » dit « 365 : liste », comme le fini gardé trois heures (getEtatMinute) ; témoin FotMob : « liste »', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: (t) => [rangee(ID_A, 30, { finished: t >= T0 + 2 * MIN })] });
  await rejouer(0, 2, { f });
  assert.deepEqual(lignesDe(ID_A).map((l) => [kDe(Date.parse(l.takenAt)), l.kind, l.source]), [[0, 'direct', '365 : liste + détail'], [2, 'fin', '365 : liste']]);
  const em = getEtatMinute(T0 + 2 * MIN);
  assert.deepEqual([em.finis.length, em.finis[0].id, em.finis[0].fin.source], [1, ID_A, '365 : liste']);
  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const g = fauxFotmob({ liste: (t) => [rangee('4000001', 30, { finished: t >= T0 + 2 * MIN })] });
  await rejouer(0, 2, { injectes: g });
  assert.deepEqual(lignesDe('4000001').map((l) => [l.kind, l.source]), [['direct', 'liste + détail'], ['fin', 'liste']]);
  assert.equal(getEtatMinute(T0 + 2 * MIN).finis[0].fin.source, 'liste');
});

// ------------------------------------------------------------ G. startLiveWatch

test('G1 — startLiveWatch : FotMob fermé, 2 statistiques par minute au plus (6 demandées, ou le réglage par défaut) ; 1 demandée → 1 ; FotMob ouvert (témoin) → 6', () => {
  try {
    assert.equal(MAX_DETAILS_365_PAR_MINUTE, 2);
    assert.equal(startLiveWatch({ maxDetailsParMinute: 6, startupDelayMinutes: 60 }), true);
    assert.equal(getLiveWatchStatus().reglages.maxDetailsParMinute, 2);
    stopLiveWatch();
    assert.equal(startLiveWatch({ startupDelayMinutes: 60 }), true);
    assert.equal(getLiveWatchStatus().reglages.maxDetailsParMinute, 2);
    stopLiveWatch();
    assert.equal(startLiveWatch({ maxDetailsParMinute: 1, startupDelayMinutes: 60 }), true);
    assert.equal(getLiveWatchStatus().reglages.maxDetailsParMinute, 1);
    stopLiveWatch();
    __essais.forcer('fotmob');
    assert.equal(startLiveWatch({ maxDetailsParMinute: 6, startupDelayMinutes: 60 }), true);
    assert.equal(getLiveWatchStatus().reglages.maxDetailsParMinute, 6);
  } finally {
    stopLiveWatch();
  }
});

// ------------------------------------------------------------ H. la ligne « direct » des enregistreurs (sans base)

/**
 * La ligne « direct » telle que etatEnregistreurs() la bâtit (etat.js, branche du direct, recopiée ici : etatEnregistreurs
 * ouvre la base), à partir du VRAI statut de la boucle (getLiveWatchStatus) ; sans coupure générale, le direct non coupé
 * par réglage (ENREGISTREURS_DIRECT absent).
 */
function ligneDuStatut(direct) {
  const e = ENREGISTREURS.find((x) => x.cle === 'direct');
  const ligne = { ...e, depuis: null, hier: 0, aujourdhui: 0, dernierReleve: null, enAttente: 0, perdues: 0, etat: 'actif', raison: null, detail: null };
  const coupure = null;
  ligne.detail = { enDirect: direct.enDirect, reglages: direct.reglages, dernierTour: direct.dernierTour, totaux: direct.totaux, suspenduJusqua: direct.suspenduJusqua };
  if (!coupure && direct.suspendu) {
    ligne.etat = 'en erreur';
    ligne.raison = `${direct.erreur?.erreurs ?? direct.erreursConsecutives} erreurs FotMob d${APO}affilée : arrêtée jusqu${APO}à ${direct.suspenduJusqua} (${direct.erreur?.message ?? direct.derniereErreur?.message ?? 'erreur inconnue'})`;
    ligne.erreurDepuis = direct.erreur?.depuis ?? null;
  }
  ligneDirectCoupee365(ligne, { coupure, direct });
  ligneDuDirect365(ligne, { coupure, direct });
  return ligne;
}
const problemesDe = (ligne, direct, maintenant) =>
  __problemesPourLesEssais365(
    { coupure: null, demarresA: iso(maintenant - 3_600_000), enregistreurs: [ligne, { cle: 'absents', nom: 'Absents', etat: 'actif', raison: null }], file: { perdues: 0, attenteDepuis: null } },
    { maintenant, direct, absents: { at: iso(maintenant - 30 * MIN) }, payantes: null, gel: null, instantanePayant: null, etats: [] }
  ).map((p) => p.cle);

test('H1 — la ligne « direct » des enregistreurs, FotMob fermé et la boucle sur 365Scores : jamais « coupé » ; le vrai fournisseur ; hors des problèmes quand elle tourne ; témoins : FotMob ouvert (la ligne de FotMob, intacte), et la boucle sur FotMob quand FotMob est fermé (« coupé », la raison de la décision 75)', async () => {
  // La recopie suit la source : la branche du direct d'etat.js est bien celle-ci.
  assert.ok(SOURCE_ETAT.includes('ligne.detail = { enDirect: direct.enDirect, reglages: direct.reglages, dernierTour: direct.dernierTour, totaux: direct.totaux, suspenduJusqua: direct.suspenduJusqua };'));
  assert.ok(SOURCE_ETAT.includes('} else if (!coupure && direct.suspendu) {'));
  assert.ok(SOURCE_ETAT.indexOf('ligneDirectCoupee365(ligne, { coupure, direct });') < SOURCE_ETAT.indexOf('ligneDuDirect365(ligne, { coupure, direct });'));
  const communs = ENREGISTREURS.find((x) => x.cle === 'direct');
  // FotMob fermé, un tour sur 365Scores qui lit la liste.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_A, 30)] });
  await rejouer(0, 0, { f });
  const direct = getLiveWatchStatus(T0 + 20_000);
  assert.equal(direct.source, '365Scores');
  const l = ligneDuStatut(direct);
  assert.deepEqual([l.etat, l.raison, l.fournisseur, l.detail.source, l.detail.arret], ['actif', null, FOURNISSEUR_DU_DIRECT_365, '365Scores', null]);
  assert.notEqual(l.etat, 'coupé');
  assert.deepEqual(l.detail.charge365, f.lecteur.etat());
  assert.deepEqual(problemesDe(l, direct, T0 + 20_000), []);
  // Avant le premier tour (le minuteur lira 365Scores) : déjà « 365Scores », jamais coupée.
  __reglerDirect();
  const avant = getLiveWatchStatus(T0);
  assert.equal(avant.source, '365Scores');
  assert.equal(ligneDuStatut(avant).etat, 'actif');

  // Témoin 1 : FotMob OUVERT → la boucle sur FotMob, sa ligne intacte (ni coupée, ni dite en 365Scores).
  __essais.forcer('fotmob');
  __reglerDirect();
  const ouvert = getLiveWatchStatus(T0);
  assert.equal(ouvert.source, 'FotMob');
  const lo = ligneDuStatut(ouvert);
  assert.deepEqual([lo.etat, lo.raison, lo.fournisseur, lo.quoi, lo.detail.source], ['actif', null, communs.fournisseur, communs.quoi, undefined]);
  __essais.remettre();

  // Témoin 2 : FotMob fermé, la boucle sur FotMob (lecteurs injectés) → « coupé », la raison de la décision 75, hors problèmes.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const g = fauxFotmob({
    liste: () => {
      throw new Error('HTTP 403');
    }
  });
  await rejouer(0, 4, { injectes: g });
  const surFotmob = getLiveWatchStatus(T0 + 5 * MIN);
  assert.deepEqual([surFotmob.source, surFotmob.suspendu], ['FotMob', true]);
  const lf = ligneDuStatut(surFotmob);
  assert.deepEqual([lf.etat, lf.raison, lf.fournisseur], ['coupé', RAISON_DIRECT_COUPE_365, communs.fournisseur]);
  assert.deepEqual(problemesDe(lf, surFotmob, T0 + 5 * MIN), []);
});

test('H2 — la boucle sur 365Scores ARRÊTÉE : 5 erreurs → « en erreur » (le vrai texte, 365Scores), un problème de l’alerte ; le plafond → « coupé » (pas une erreur : hors alerte), son texte ; 365Scores fermé sans heure → « en erreur »', async () => {
  // 5 erreurs vraies.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({
    liste: () => {
      throw new Error('HTTP 500');
    }
  });
  await rejouer(0, 4, { f });
  const d1 = getLiveWatchStatus(T0 + 5 * MIN);
  const l1 = ligneDuStatut(d1);
  assert.deepEqual([l1.etat, l1.raison, l1.erreurDepuis], ['en erreur', `5 erreurs 365Scores d${APO}affilée : arrêtée jusqu${APO}à ${iso(T0 + 34 * MIN)} (liste du 2026-12-30 : HTTP 500)`, iso(T0 + 4 * MIN)]);
  assert.deepEqual(problemesDe(l1, d1, T0 + 5 * MIN), ['direct']);
  // Le plafond.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const g = faux365({
    requetesDuJour: 1800,
    liste: () => {
      throw new ErreurDuDirect365('plafond', 'plafond', { pasAvant: MINUIT });
    }
  });
  await rejouer(0, 0, { f: g });
  const d2 = getLiveWatchStatus(T0 + MIN);
  const l2 = ligneDuStatut(d2);
  assert.deepEqual([l2.etat, l2.raison, Object.hasOwn(l2, 'erreurDepuis')], ['coupé', `plafond du Direct atteint (${(1800).toLocaleString('fr-FR')} requêtes aujourd${APO}hui) : reprise à 01 h 00`, false]);
  assert.deepEqual(problemesDe(l2, d2, T0 + MIN), []);
  // 365Scores fermé sans heure de reprise.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const h = faux365({
    liste: () => {
      throw new ErreurDuDirect365('ferme', '365Scores fermé (403)', { raison: 'acces-refuse', fermeLe: iso(T0 - 2 * MIN) });
    }
  });
  await rejouer(0, 0, { f: h });
  const d3 = getLiveWatchStatus(T0 + MIN);
  const l3 = ligneDuStatut(d3);
  assert.deepEqual([l3.etat, l3.raison, l3.erreurDepuis], ['en erreur', `365Scores fermé pour l${APO}appli depuis 15 h 58 ; reprise à la prochaine actualisation`, iso(T0 - 2 * MIN)]);
  assert.deepEqual(problemesDe(l3, d3, T0 + MIN), ['direct']);
});

// ------------------------------------------------------------ I. de la boucle à la lecture du direct

test('I1 — de la boucle à la lecture (lectureDuDirect, base en mémoire) : la boucle sur 365Scores dit sa source et les compteurs du lecteur 365, jamais ceux de la liste FotMob ; témoin : la boucle sur FotMob', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_A, 30)] });
  await rejouer(0, 4, { f });
  const t = T0 + 4 * MIN + 20_000;
  // Le minuteur n'est pas lancé dans un essai : la boucle est dite « en marche » (running), le reste est le VRAI statut.
  const lire = () => L.tableauDuDirect({ maintenant: t, database: F.baseDuDirect(), note: null, ...F.sourcesActives(getEtatMinute(t), { statut: { ...getLiveWatchStatus(t), running: true } }), ligneDe: (q) => F.ligneFabriquee(q) });
  L.viderLesTables();
  const r = await lire();
  assert.deepEqual([r.boucle.source, r.boucle.arret, r.boucle.pourquoi, r.matchs.length], ['365Scores', null, null, 1]);
  assert.deepEqual([r.boucle.charge.listesFotmob, r.boucle.charge.listesServies, r.boucle.charge.listesEnEchec, r.boucle.charge.listesDuDirect], [null, null, null, 3]);
  assert.deepEqual(r.boucle.charge365, { depuis: 'la dernière relance du serveur', jourUtc: '2026-12-30', listesLues: 3, listesEnEchec: 0, listesRefusees: 0, statistiquesLues: 1, statistiquesEnEchec: 0, replis: 0, requetesDuJour: 0, plafondParJour: 1800, reserve: 800, economie: false });
  assert.equal(W.nomDeLaSource(r.matchs[0]), '365Scores');
  // Témoin : la boucle sur FotMob (lecteurs injectés).
  __reglerDirect({ maxDetailsParMinute: 2 });
  const g = fauxFotmob({ liste: () => [rangee('4000001', 30)] });
  await rejouer(0, 4, { injectes: g });
  L.viderLesTables();
  const s = await lire();
  assert.deepEqual([s.boucle.source, s.boucle.charge365, s.boucle.pourquoi], ['FotMob', null, null]);
  assert.equal(W.nomDeLaSource(s.matchs[0]), 'FotMob');
});

// ------------------------------------------------------------ J. le classeur et le journal de la recette

const RECETTE_RODAGE = Object.freeze({ rodageDepuis: null, debut: null, jours: 14, relances: [], empreinteDesCauses: null, debutDeLaFenetre: null });
const JW_MUET = async () => ({ lisible: true, evenements: [] });
/** Le banc du journal (comme recetteJournal.test.mjs) : un dossier TEMPORAIRE du système, une horloge réglable. */
function bancDuJournal(debut) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'recetteF365-'));
  const sources = { runtime: path.join(dossier, 'runtime'), sauvegardes: path.join(dossier, 'sauvegardes') };
  fs.mkdirSync(path.join(sources.runtime, 'journal-claude'), { recursive: true });
  fs.mkdirSync(sources.sauvegardes, { recursive: true });
  const chemins = J.cheminsDeLaRecette({ racineHorsOneDrive: path.join(dossier, 'recette'), dossierRuntime: path.join(dossier, 'journal') });
  const h = { t: Date.parse(debut) };
  const creer = (options = {}) => J.creerJournal({ chemins, sources, horloge: () => h.t, pid: 4242, demarreLe: h.t, recette: RECETTE_RODAGE, lireJW: JW_MUET, racineDuDepot: dossier, journal: { warn() {}, log() {} }, avantDemarrage: { battement: null, marque: null }, ...options });
  return { creer, avancer: (m) => (h.t += m * MIN), nettoyer: () => fs.rmSync(dossier, { recursive: true, force: true }) };
}

test('J1 — le classeur : un direct arrêté en lisant 365Scores (details.source) n’est jamais « le direct suspendu par une panne de FotMob », FotMob coupé ou en panne ; témoin : sans source, la cause connue', () => {
  const ev = (details) => ({ id: 'essai', le: '2026-12-30T15:10:00.000Z', type: 'direct-suspendu', signal: 'S8', cle: 'direct', texte: 'Direct suspendu.', details });
  const RAISON = 'direct suspendu en lisant 365Scores : pas une panne de FotMob';
  for (const fotmob of ['coupe', 'en-panne', 'a-surveiller']) {
    assert.deepEqual(classerUnEvenement(ev({ source: '365Scores', nature: 'erreurs' }), { fotmob }), { classe: 'a-expliquer', cause: null, raison: RAISON }, fotmob);
    assert.deepEqual(classerUnEvenement(ev({ suspenduJusqua: null, erreursConsecutives: 5 }), { fotmob }), { classe: 'connue', cause: 'direct-suspendu-fotmob' }, `témoin ${fotmob}`);
  }
  // FotMob sain : à expliquer dans les deux cas (rien de changé pour l'ancienne boucle).
  assert.equal(classerUnEvenement(ev({ suspenduJusqua: null }), { fotmob: 'ok' }).classe, 'a-expliquer');
});

test('J2 — le journal (S8) quand le direct lit 365Scores : le vrai texte de chaque arrêt (plafond, fermé), « Direct repris. », details.source « 365Scores » ; deux suspensions et leurs minutes ; classés « à expliquer » (jamais la panne de FotMob) ; témoin : la boucle sur FotMob, cause connue', async () => {
  const b = bancDuJournal('2026-12-30T15:00:00Z');
  try {
    const tourne = { source: '365Scores', suspendu: false, suspenduJusqua: null, erreursConsecutives: 0, arret: null };
    const plafond = { source: '365Scores', suspendu: true, suspenduJusqua: MINUIT, erreursConsecutives: 0, arret: { nature: 'plafond', depuis: '2026-12-30T15:10:00.000Z', jusqua: MINUIT, raison: null, fermeLe: null, message: 'plafond', requetesDuJour: 1800, plafondParJour: 1800 } };
    const ferme = { source: '365Scores', suspendu: false, suspenduJusqua: null, erreursConsecutives: 0, arret: { nature: 'ferme', depuis: '2026-12-30T15:38:00.000Z', jusqua: null, raison: 'acces-refuse', message: '403' } };
    const etats = [tourne, plafond, plafond, tourne, ferme, tourne];
    let i = 0;
    const classer = (ev, ctx) => classerUnEvenement(ev, { ...ctx, fotmob: 'coupe' });
    const j = b.creer({ lireDirect: async () => etats[i++], classer });
    for (let k = 0; k < etats.length; k++) {
      await j.tour();
      b.avancer(10);
    }
    const r = j.etat.resume;
    const directs = r.evenements.filter((e) => e.type.startsWith('direct'));
    assert.deepEqual(directs.map((e) => [e.type, e.texte]), [
      ['direct-suspendu', `Direct arrêté jusqu'à ${MINUIT} : plafond du Direct atteint (1800 requêtes aujourd'hui).`],
      ['direct-repris', 'Direct repris.'],
      ['direct-suspendu', "Direct arrêté : 365Scores fermé pour l'appli depuis 2026-12-30T15:38:00.000Z ; reprise à la prochaine actualisation."],
      ['direct-repris', 'Direct repris.']
    ]);
    assert.deepEqual(directs[0].details, { source: '365Scores', nature: 'plafond', suspenduJusqua: MINUIT, erreursConsecutives: 0, requetesDuJour: 1800 });
    assert.deepEqual(directs[1].details, { source: '365Scores', nature: null, suspenduJusqua: null, erreursConsecutives: 0, requetesDuJour: null });
    assert.deepEqual(directs[2].details, { source: '365Scores', nature: 'ferme', suspenduJusqua: null, erreursConsecutives: 0, requetesDuJour: null });
    assert.deepEqual(directs.map((e) => e.classe), ['a-expliquer', 'info', 'a-expliquer', 'info']);
    assert.equal(directs[0].raison, 'direct suspendu en lisant 365Scores : pas une panne de FotMob');
    assert.equal(r.direct.suspensions, 2);
    assert.equal(r.direct.minutesSuspendu, 10);
  } finally {
    b.nettoyer();
  }
  // Témoin : la boucle sur FotMob (sans source) — le texte d'avant, cause connue quand FotMob est coupé.
  const c = bancDuJournal('2026-12-30T15:00:00Z');
  try {
    const etats = [{ suspendu: false }, { suspendu: true, suspenduJusqua: '2026-12-30T15:40:00Z', erreur: '5 erreurs FotMob' }, { suspendu: false }];
    let i = 0;
    const j = c.creer({ lireDirect: async () => etats[i++], classer: (ev, ctx) => classerUnEvenement(ev, { ...ctx, fotmob: 'coupe' }) });
    for (let k = 0; k < etats.length; k++) {
      await j.tour();
      c.avancer(10);
    }
    const directs = j.etat.resume.evenements.filter((e) => e.type.startsWith('direct'));
    assert.deepEqual(directs.map((e) => [e.type, e.texte, e.classe, e.cause]), [
      ['direct-suspendu', "Direct suspendu jusqu'à 2026-12-30T15:40:00Z (5 erreurs FotMob).", 'connue', 'direct-suspendu-fotmob'],
      ['direct-repris', 'Direct repris.', 'info', null]
    ]);
    assert.deepEqual(directs[0].details, { suspenduJusqua: '2026-12-30T15:40:00Z', erreursConsecutives: null });
  } finally {
    c.nettoyer();
  }
});

// ------------------------------------------------------------ K. l'écran (ui/src/utils/direct.js)

const entier = (n) => n.toLocaleString('fr-FR');

test('K1 — l’écran : la source d’un match par son identifiant SEUL ; la boucle par sa source (une réponse sans source dit FotMob) ; le bandeau et le retard de FotMob mot pour mot', () => {
  assert.equal(W.nomDeLaSource(ID_A), '365Scores');
  assert.equal(W.nomDeLaSource({ fotmobId: ID_A }), '365Scores');
  assert.equal(W.nomDeLaSource({ matchId: ID_A }), '365Scores');
  assert.equal(W.nomDeLaSource('5809'), 'FotMob');
  assert.equal(W.nomDeLaSource({ fotmobId: `${ID_A}1` }), 'FotMob', '14 chiffres : pas un identifiant du Direct 365');
  assert.equal(W.nomDeLaSource(null), 'FotMob');
  assert.deepEqual([W.nomDeLaBoucle({ source: '365Scores' }), W.nomDeLaBoucle({ source: 'FotMob' }), W.nomDeLaBoucle({}), W.nomDeLaBoucle(null)], ['365Scores', 'FotMob', 'FotMob', 'FotMob']);
  assert.equal(W.phraseDuBandeau(), W.PHRASE_DU_BANDEAU);
  assert.equal(W.phraseDuBandeau('FotMob'), W.PHRASE_DU_BANDEAU);
  assert.equal(W.phraseDuRetard('FotMob'), W.PHRASE_DU_RETARD);
  assert.match(W.phraseDuBandeau('365Scores'), /relevés chez 365Scores, à chaque relevé \(toutes les deux minutes, chaque minute pour un match prioritaire\)/);
  assert.doesNotMatch(W.phraseDuBandeau('365Scores'), /FotMob/);
  assert.match(W.phraseDuRetard('365Scores'), /^Le score et la minute arrivent avec deux à trois minutes de retard/);
  assert.equal(W.raisonsNonSuiviDites('FotMob'), W.RAISONS_NON_SUIVI_DITES);
  assert.match(W.raisonsNonSuiviDites('365Scores')['boucle-suspendue'], /^365Scores répond mal/);
});

test('K2 — l’arrêt de la boucle sur 365Scores, une phrase par nature (erreurs, plafond, pannes, fermé) ; la boucle suspendue le dit ; les erreurs de suite disent 365Scores ; témoins FotMob : les phrases d’avant', () => {
  const b = (arret, extra = {}) => ({ source: '365Scores', pourquoi: 'suspendue', suspendueJusqua: arret?.jusqua ?? null, arret, ...extra });
  assert.equal(W.arretDit(b({ nature: 'erreurs', jusqua: '2026-12-30T15:34:17.000Z' })), "365Scores répond mal : la boucle du direct est arrêtée jusqu'à 16 h 34");
  assert.equal(W.arretDit(b({ nature: 'plafond', jusqua: MINUIT, requetesDuJour: 1800 })), `Plafond du Direct atteint (${entier(1800)} requêtes aujourd'hui) : reprise à 01 h 00`);
  assert.equal(W.arretDit(b({ nature: 'pannes', jusqua: '2026-12-30T15:10:17.000Z' })), '365Scores ne répond plus : un essai toutes les 10 minutes (prochain à 16 h 10)');
  assert.equal(W.arretDit(b({ nature: 'ferme', depuis: '2026-12-30T14:58:17.000Z', jusqua: null })), "365Scores fermé pour l'appli depuis 15 h 58 ; reprise à la prochaine actualisation");
  assert.equal(W.arretDit(b({ nature: 'ferme', depuis: '2026-12-30T14:58:17.000Z', jusqua: '2026-12-30T16:00:00.000Z' })), "365Scores fermé pour l'appli depuis 15 h 58 ; reprise à 17 h 00");
  assert.equal(W.arretDit({ pourquoi: 'suspendue', arret: { nature: 'erreurs' } }), null, 'FotMob (sans source) : rien');
  assert.equal(W.arretDit(b(null)), null);
  assert.equal(W.arretDit(b({ nature: 'autre' })), null);
  assert.deepEqual(W.boucleDite(b({ nature: 'plafond', jusqua: MINUIT, requetesDuJour: 1800 })), {
    cle: 'boucle-suspendue',
    ton: 'warning',
    nature: 'plafond',
    texte: `Plafond du Direct atteint (${entier(1800)} requêtes aujourd'hui) : reprise à 01 h 00 ; les chiffres ci-dessous sont ceux du dernier relevé, en gris.`
  });
  assert.deepEqual(W.boucleDite({ pourquoi: 'suspendue', suspendueJusqua: '2026-12-30T15:34:17.000Z' }), {
    cle: 'boucle-suspendue',
    ton: 'warning',
    texte: "FotMob répond mal : la boucle du direct est arrêtée jusqu'à 16 h 34 ; les chiffres ci-dessous sont ceux du dernier relevé, en gris."
  });
  const err = (source) => W.boucleDite({ ...(source ? { source } : {}), pourquoi: null, erreurs: { consecutives: 3, depuis: '2026-12-30T15:00:17.000Z', derniere: null } }, { matchs: 1 });
  assert.deepEqual([err('365Scores').cle, err('FotMob').cle, err(null).cle], ['365-erreurs', 'fotmob-erreurs', 'fotmob-erreurs']);
  assert.equal(err('365Scores').texte, '365Scores ne répond pas depuis 16 h 00 (3 erreurs de suite) : la boucle réessaie à chaque tour.');
  assert.equal(err(null).texte, 'FotMob ne répond pas depuis 16 h 00 (3 erreurs de suite) : la boucle réessaie à chaque tour.');
});

test('K3 — la charge (D6 : le plafond de 1 800 « depuis la dernière relance du serveur ») : les lectures du lecteur 365, l’économie dite ; témoin FotMob : « relevés de la liste FotMob » mot pour mot', () => {
  const c = { tours: 60, listesFotmob: 30, details: 12, depuis: '2026-12-30T14:00:17.000Z' };
  const k365 = { depuis: 'la dernière relance du serveur', listesLues: 37, statistiquesLues: 5, requetesDuJour: 42, plafondParJour: 1800, economie: false };
  assert.equal(W.chargeDite(c, { charge365: k365 }), `Depuis la dernière relance du serveur : 37 lectures de la liste 365Scores, 5 lectures des statistiques de match, 42 requêtes aujourd'hui sur un plafond de ${entier(1800)}.`);
  assert.equal(W.chargeDite(c, { charge365: { ...k365, economie: true } }), `Depuis la dernière relance du serveur : 37 lectures de la liste 365Scores, 5 lectures des statistiques de match, 42 requêtes aujourd'hui sur un plafond de ${entier(1800)} (économie : les matchs prioritaires seulement).`);
  assert.equal(W.chargeDite(c), 'Depuis le 30/12 à 15 h 00 : 30 relevés de la liste FotMob, 12 fiches de match lues.');
  assert.equal(W.chargeDite(c, { charge365: null }), W.chargeDite(c));
});

test('K4 (D4) — sur 365Scores, des rouges lus il y a plus de 6 minutes : aucun pourcentage, « cartons rouges lus il y a N min : score et minute seulement » ; témoins : rouges frais, ou FotMob (inchangé)', () => {
  const carte = (id, rouges) => ({ fotmobId: id, home: { nom: 'Domicile' }, away: { nom: 'Exterieur' }, etat: { rouges }, calcul: { fait: true, aBlanc: false, un2: { home: 0.5, draw: 0.3, away: 0.2 }, plus25: 0.4, plus25Etat: 'ouvert', lesDeuxMarquent: 0.45, lesDeuxMarquentEtat: 'ouvert', note: {} }, avantMatch: null });
  const vieux = { connus: true, ambre: true, ageS: 470 };
  const PHRASE = 'cartons rouges lus il y a 7 min : score et minute seulement';
  assert.equal(W.rougesAnciensDits(carte(ID_A, vieux)), PHRASE);
  const masquee = W.chiffresDeLaCarte(carte(ID_A, vieux));
  assert.equal(masquee.montre, false);
  assert.ok([...masquee.un2, ...masquee.buts].every((l) => !l.montre && l.valeur === null && l.raison === PHRASE));
  assert.equal(W.rougesAnciensDits(carte(ID_A, { connus: true, ambre: true, ageS: null })), 'cartons rouges lus il y a plus de 6 min : score et minute seulement');
  // Témoins : rouges frais sur 365Scores, et FotMob. Des rouges jamais lus ne sont plus un témoin (relecture du 30/12/2026,
  // retenu 3, D4 étendu : ils cachent aussi les pourcentages ; K6).
  for (const [qui, e] of [['frais', carte(ID_A, { connus: true, ambre: false, ageS: 120 })], ['FotMob', carte('5809', vieux)]]) {
    assert.equal(W.rougesAnciensDits(e), null, qui);
    const ch = W.chiffresDeLaCarte(e);
    assert.equal(ch.montre, true, qui);
    assert.deepEqual(ch.un2.map((l) => l.valeur), ['50 %', '30 %', '20 %'], qui);
  }
});

test('K5 (D5) — un fini : « décidé aux tirs au but » avec le score du jeu ; sans score sur 365Scores, « score non lu » (jamais « ?-? ») ; témoin FotMob : « ?-? » ; un fini sans page dit pourquoi', () => {
  const fin = (id, extra = {}) => ({ fotmobId: id, statut: 'terminé', raison: 'fini', score: { home: 1, away: 1 }, finReleveeLe: '2026-12-30T17:00:17.000Z', prolongation: { vueLe: null, joueeLe: null, tirsAuButVusLe: null }, score90: null, tirsAuBut: null, ...extra });
  const SANS = { score: { home: null, away: null } };
  assert.equal(W.finDite(fin(ID_A)), 'Match terminé : 1-1 (365Scores, fin relevée à 18 h 00).');
  assert.equal(W.finDite(fin(ID_A, { tirsAuBut: true })), 'Match terminé, décidé aux tirs au but : 1-1 à la fin du jeu (365Scores, fin relevée à 18 h 00).');
  assert.equal(W.finDite(fin(ID_A, { tirsAuBut: true, ...SANS })), 'Match terminé, décidé aux tirs au but : score non lu (365Scores, fin relevée à 18 h 00).');
  assert.equal(W.finDite(fin(ID_A, SANS)), 'Match terminé : score non lu (365Scores, fin relevée à 18 h 00).');
  assert.equal(W.finDite(fin('5809', SANS)), 'Match terminé : ?-? (FotMob, fin relevée à 18 h 00).');
  assert.equal(W.finDite(fin('5809', { tirsAuBut: true, ...SANS })), 'Match terminé, décidé aux tirs au but : score non lu (FotMob, fin relevée à 18 h 00).');
  const prolonge = { vueLe: '2026-12-30T16:50:00.000Z', joueeLe: '2026-12-30T16:52:00.000Z', tirsAuButVusLe: '2026-12-30T17:00:00.000Z' };
  assert.equal(W.finDite(fin(ID_A, { tirsAuBut: true, prolongation: prolonge })), 'Terminé après prolongation, décidé aux tirs au but : 1-1 à la fin du jeu ; score de la 90e non relevé (365Scores, fin relevée à 18 h 00).');
  assert.equal(W.sansPageDuFiniDite({ sansPage: 'clubs-non-reconnus' }), W.PHRASE_CLUBS_NON_RECONNUS_DU_FINI);
  assert.equal(W.sansPageDuFiniDite({ sansPage: null }), W.PHRASE_SANS_PAGE_DU_FINI);
  assert.equal(W.PHRASE_CLUBS_NON_RECONNUS_DU_FINI, 'Clubs non reconnus : pas de page de match liée.');
});

// ------------------------------------------------------------ L. § 5 de la phase 1 bis, points 1 et 2

test('L1 — § 5 (phase 1 bis), points 1 et 2 : le temps additionnel ANNONCÉ par 365Scores (addedTime) ne vaut jamais des minutes jouées — une rangée en jeu a toujours son libellé jusqu’à la durée de la mi-temps et la phase se lit sur lui (au-delà, sans la forme 45+x’ ou 90+x’ : minute inconnue, relecture du 30/12/2026) ; la prolongation, inconnue chez 365Scores, n’arrive jamais à placer() ; témoin : sans libellé, l’annonce serait lue comme jouée', () => {
  const jeu = (o = {}) => ({ id: 4000001, competitionId: 73, competitionDisplayName: 'Ligue fabriquée', startTime: '2026-12-30T14:00:00+00:00', statusGroup: 3, statusText: '2nd Half', shortStatusText: '2nd Half', justEnded: false, gameTime: 67, gameTimeDisplay: "67'", isHomeAwayInverted: false, homeCompetitor: { id: 9101, name: 'Club A', score: 1 }, awayCompetitor: { id: 9102, name: 'Club B', score: 0 }, roundNum: 1, ...o });
  const lu = (r) => { const p = phaseDuReleve({ liste: r }); return [p.phase, p.raison, p.minute, p.ajout, p.minuteSource]; };
  // 67e, 4 minutes annoncées : « 67' » ; la phase au 67e, sans ajout (l'annonce gardée dans liveAddedTime, jamais lue).
  const a = rangeeDuDirect365(jeu({ addedTime: 4 }));
  assert.deepEqual([a.liveLabel, a.liveMinute, a.liveAddedTime, a.liveMaxTime], ["67'", 67, 4, 90]);
  assert.deepEqual(lu(a), ['jeu', null, 67, null, 'libelle']);
  // 90+2 avec 5 annoncées : la phase lit 2 (le libellé), jamais 5.
  const b = rangeeDuDirect365(jeu({ gameTime: 92, gameTimeDisplay: "90+2'", addedTime: 5 }));
  assert.deepEqual([b.liveLabel, b.liveAddedTime], ["90+2'", 5]);
  assert.deepEqual(lu(b), ['jeu', null, 90, 2, 'libelle']);
  // Toute minute en jeu jusqu'à la durée de la mi-temps a son libellé (le piège du point 1 ne peut pas jouer), aux deux
  // mi-temps ; au-delà, « 46' » en 1re ou « 92' » en 2e mi-temps (pas la forme 45+x' ou 90+x') : rien, minute inconnue
  // (relecture du 30/12/2026, retenu 1 : une prolongation ou une séance mal nommées ne sont jamais lues comme du jeu).
  for (const [statusText, max] of [['1st Half', 45], ['2nd Half', 90]]) {
    for (let m = 1; m <= 99; m++) {
      const r = rangeeDuDirect365(jeu({ statusText, shortStatusText: statusText, gameTime: m, gameTimeDisplay: `${m}'`, addedTime: 3 }));
      const p = phaseDuReleve({ liste: r });
      if (m <= max) assert.ok(typeof r.liveLabel === 'string' && r.liveLabel.length > 0, `${statusText} ${m}`);
      else assert.deepEqual([r.liveLabel, r.liveMinute, r.liveAddedTime, p.phase, p.raison], [null, null, null, 'minute-inconnue', 'sans-minute'], `${statusText} ${m}`);
      assert.equal(r.liveMaxTime, max);
      assert.notEqual(p.minuteSource, 'chrono', `${statusText} ${m} : jamais la minute du chrono avec l'annonce`);
    }
  }
  // Point 2 : une prolongation chez 365Scores (statut inconnu « Extra Time », court « ET ») → phase « prolongation », aucun
  // calcul ; jamais « 105+x' » ni « ajout-inattendu » (la phase « prolongation » passe avant placer(), etatDuDirect.js) ;
  // l'annonce n'y est pas gardée. 3e relecture du 30/12/2026 (constat 2) : au-delà de la 90e, la minute et la durée max 120
  // (la prolongation se joue : la mémoire fige le score de la 90e), plus le libellé ; à la 90e (la pause), le libellé tel quel.
  const et = rangeeDuDirect365(jeu({ statusText: 'Extra Time', shortStatusText: 'ET', gameTime: 107, gameTimeDisplay: "107'", addedTime: 2 }));
  assert.deepEqual([et.liveLabel, et.liveMinute, et.liveAddedTime, et.liveMaxTime], [null, 107, null, 120]);
  const etPause = rangeeDuDirect365(jeu({ statusText: 'Extra Time', shortStatusText: 'ET', gameTime: 90, gameTimeDisplay: "90'", addedTime: 2 }));
  assert.deepEqual([etPause.liveLabel, etPause.liveMinute, etPause.liveAddedTime, etPause.liveMaxTime], ['ET', null, null, null]);
  assert.deepEqual(lu(etPause).slice(0, 2), ['prolongation', null]);
  assert.deepEqual(lu(et).slice(0, 2), ['prolongation', null]);
  assert.deepEqual(lu({ ...a, liveLabel: "107'", liveMinute: 107, liveAddedTime: 2, liveMaxTime: 120 }).slice(0, 2), ['prolongation', null]);
  // Témoin : le même relevé SANS libellé → l'annonce (4) serait lue comme 4 minutes jouées au 67e : « ajout-inattendu ».
  assert.deepEqual(lu({ ...a, liveLabel: null }), ['minute-inconnue', 'ajout-inattendu', 67, 4, 'chrono']);
});

// ------------------------------------------------------------ M. § 2.4 (R14) : le rejeu reconnaît un détail 365

test('M1 — § 2.4 (R14) le rejeu de deux instantanés 365Scores (20 h 05 « 365 : liste + détail » avec un rouge, 20 h 10 « 365 : liste », rouges absents) : le rouge reste, lu au détail ; témoin : la source sans le mot « détail » (« 365 : liste + statistiques », le nom de la v1) → le rouge est perdu', async () => {
  const ID = idDuDirect365(4000009);
  const T = Date.parse('2026-12-30T19:12:00.000Z'); // 20 h 12 à Paris
  const I = T - MIN; // l'instant rejoué : 20 h 11
  const K = '2026-12-30T18:30:00.000Z';
  const rejoue = async (sourceDuDetail) => {
    L.viderLesTables();
    const db = F.baseDuDirect();
    const snap = (at, o) => F.poserUnInstantane(db, { fotmobId: ID, takenAt: at, kickoff: K, homeId: 'fotmob-8111', awayId: 'fotmob-8112', ...o });
    // Les deux sources sont celles que la boucle écrit (B1, F1 les épinglent) ; la liste 365 ne dit rien des rouges (null).
    snap('2026-12-30T19:05:00.000Z', { label: "35'", minute: 35, h: 0, a: 0, rh: 1, ra: 0, detailAt: '2026-12-30T19:05:00.000Z', source: sourceDuDetail });
    snap('2026-12-30T19:10:00.000Z', { label: "40'", minute: 40, h: 0, a: 0, source: '365 : liste' });
    const r = await L.tableauDuDirect({ maintenant: T, database: db, note: null, instant: iso(I), rejeuPermis: true, ligneDe: (q) => F.ligneFabriquee(q), calendrier: () => [] });
    assert.deepEqual(r.matchs.map((e) => e.fotmobId), [ID]);
    const e = r.matchs[0];
    return [e.etat.phase, e.etat.minute, e.etat.rouges.connus, e.etat.rouges.home, e.etat.rouges.away, e.etat.rouges.source, e.etat.rouges.vusLe];
  };
  assert.deepEqual(await rejoue('365 : liste + détail'), ['jeu', 40, true, 1, 0, 'detail', '2026-12-30T19:05:00.000Z']);
  // Témoin : sans le mot « détail », l'instantané de 20 h 05 est pris pour une liste ; celle de 20 h 10 ne dit rien → le rouge oublié.
  assert.deepEqual(await rejoue('365 : liste + statistiques'), ['jeu', 40, false, null, null, null, null]);
});

// ------------------------------------------------------------ N. la relecture du code du 30/12/2026 (Fable, 06 h 13)

test('K6 (D4 étendu, relecture du 30/12/2026, retenu 3 ; 2e relecture, N1) — sur 365Scores, mi-temps comprise, des rouges JAMAIS lus cachent les pourcentages (« cartons rouges pas encore lus : score et minute seulement », ou « non publiés par 365Scores ») ; le choix est UNE constante ; témoins : des rouges lus à la mi-temps, des rouges frais, FotMob', () => {
  const carte = (id, rouges, phase = 'jeu') => ({ fotmobId: id, home: { nom: 'Domicile' }, away: { nom: 'Exterieur' }, etat: { phase, rouges }, calcul: { fait: true, aBlanc: false, un2: { home: 0.5, draw: 0.3, away: 0.2 }, plus25: 0.4, plus25Etat: 'ouvert', lesDeuxMarquent: 0.45, lesDeuxMarquentEtat: 'ouvert', note: {} }, avantMatch: null });
  const jamais = (phrase) => ({ connus: false, home: null, away: null, ambre: false, ageS: null, ...(phrase === undefined ? {} : { phrase }) });
  assert.equal(W.ROUGES_JAMAIS_LUS_CACHENT_LES_POURCENTAGES, true, 'le choix par défaut (D4 étendu) ; l’autre choix de Pierre : false, une ligne');
  const PAS_LUS = 'cartons rouges pas encore lus : score et minute seulement';
  const NON_PUBLIES = 'cartons rouges non publiés par 365Scores : score et minute seulement';
  // 2e relecture du 30/12/2026 (N1) : la mi-temps aussi (aucune statistique n'est lue pendant la pause).
  for (const [phrase, attendu, phase] of [['pas-encore-lus', PAS_LUS], ['non-publies', NON_PUBLIES], [undefined, PAS_LUS], ['pas-encore-lus', PAS_LUS, 'mi-temps'], ['non-publies', NON_PUBLIES, 'mi-temps']]) {
    const e = carte(ID_A, jamais(phrase), phase);
    assert.equal(W.rougesAnciensDits(e), attendu, String(phrase));
    const ch = W.chiffresDeLaCarte(e);
    assert.equal(ch.montre, false, String(phrase));
    assert.ok([...ch.un2, ...ch.buts].every((l) => !l.montre && l.valeur === null && l.raison === attendu), String(phrase));
  }
  // Témoins : des rouges LUS à la mi-temps (frais quand la pause a été vue, N4), des rouges frais, et FotMob (inchangé).
  for (const [qui, e] of [['lus, mi-temps', carte(ID_A, { connus: true, home: 0, away: 0, ambre: false, ageS: 1200, avantLaPause: true, phrase: 'lus' }, 'mi-temps')], ['frais', carte(ID_A, { connus: true, ambre: false, ageS: 120 })], ['FotMob', carte('5809', jamais('pas-encore-lus'))]]) {
    assert.equal(W.rougesAnciensDits(e), null, qui);
    const ch = W.chiffresDeLaCarte(e);
    assert.equal(ch.montre, true, qui);
    assert.deepEqual(ch.un2.map((l) => l.valeur), ['50 %', '30 %', '20 %'], qui);
  }
});

test('B3b (2e relecture du 30/12/2026, N3) — un match PRIORITAIRE en cours ET l’« économie » : la liste toutes les 2 minutes tout juste (31 lectures en 61 tours), jamais chaque minute ; l’économie venue en cours de route (dès la 30e minute) : chaque minute avant, toutes les 2 minutes après ; témoin hors économie : chaque minute (61, B2)', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_B, 20)], economie: true });
  await rejouer(0, 60, { f, rangs: favoris(CLUBS[ID_B][0]) });
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), ks(0, 60).filter((k) => k % 2 === 0));
  assert.equal(getLiveWatchStatus(T0 + 60 * MIN).charge365.economie, true);

  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const g = faux365({ liste: () => [rangee(ID_B, 20)], economie: (t) => t >= T0 + 30 * MIN });
  await rejouer(0, 60, { f: g, rangs: favoris(CLUBS[ID_B][0]) });
  const lues = g.appels.listes.map((x) => kDe(x.t));
  assert.deepEqual(lues.filter((k) => k < 30), ks(0, 29), 'avant l’économie : chaque minute');
  const apres = lues.filter((k) => k >= 30);
  assert.ok(apres.length >= 14 && apres.every((k, i) => i === 0 || k - apres[i - 1] === 2), `après : toutes les 2 minutes (${apres.join(', ')})`);

  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const h = faux365({ liste: () => [rangee(ID_B, 20)], economie: false });
  await rejouer(0, 60, { f: h, rangs: favoris(CLUBS[ID_B][0]) });
  assert.deepEqual(h.appels.listes.map((x) => kDe(x.t)), ks(0, 60), 'témoin hors économie : chaque minute');
});

test('K7 (2e relecture du 30/12/2026, N4) — sur 365Scores, à la mi-temps, l’âge qui compte est celui qu’avaient les rouges QUAND LA PAUSE A ÉTÉ VUE (une vraie mémoire du Direct) : pause vue 7 minutes après la lecture → ambre toute la pause, « cartons rouges lus il y a N min : score et minute seulement », aucun pourcentage ; vue 4 minutes après → pourcentages montrés ; l’identifiant par le match ou par la rangée ; témoin FotMob : jamais ambre à la pause (la règle d’avant)', () => {
  const kickoff = iso(T0 - 40 * MIN);
  const [homeId, awayId] = CLUBS[ID_A];
  const enJeu = (id, minute) => F.listeEnJeu({ id, homeId, awayId, kickoff, label: `${minute}${APO}`, minute, maxTime: 45 });
  const pause = (id) => F.listeEnJeu({ id, homeId, awayId, kickoff, label: 'HT', maxTime: null, halfTime: true });
  const LU = T0 - 2 * MIN;
  const ICI_T = T0 + 15 * MIN;
  /** Les rouges lus par les statistiques à la 38e (LU), puis la liste chaque minute ; la pause vue `vueApres` minutes après. */
  const memoireDe = (id, vueApres) => {
    let m = suivre(null, { liste: enJeu(id, 38), detail: { ...enJeu(id, 38), homeRedCards: 0, awayRedCards: 0 }, maintenant: LU, listeReelle: true });
    for (let k = 1; k < vueApres; k++) m = suivre(m, { liste: enJeu(id, 38 + k), maintenant: LU + k * MIN, listeReelle: true });
    m = suivre(m, { liste: pause(id), maintenant: LU + vueApres * MIN, listeReelle: true });
    m = suivre(m, { liste: pause(id), maintenant: ICI_T, listeReelle: true });
    assert.equal(m.pauseVueA, LU + vueApres * MIN, 'la pause vue');
    assert.equal(m.rougesDetail?.vuA, LU, 'les rouges lus à la 38e');
    return m;
  };
  const carte = (id, e) => ({ fotmobId: id, home: { nom: 'Domicile' }, away: { nom: 'Exterieur' }, etat: { phase: e.phase, rouges: { connus: e.rouges.connus, home: e.rouges.home, away: e.rouges.away, ageS: e.rouges.ageS, ambre: e.rouges.ambre, phrase: e.rouges.phrase, avantLaPause: e.rouges.avantLaPause } }, calcul: { fait: true, aBlanc: false, un2: { home: 0.5, draw: 0.3, away: 0.2 }, plus25: 0.4, plus25Etat: 'ouvert', lesDeuxMarquent: 0.45, lesDeuxMarquentEtat: 'ouvert', note: {} }, avantMatch: null });
  const PHRASE = 'cartons rouges lus il y a 17 min : score et minute seulement';
  const { matchId: _sans, ...pauseSansId } = pause(ID_A);
  // 7 minutes : ambre, par l'identifiant de la rangée (la boucle) comme par celui du match (le rejeu : rangée sans matchId).
  for (const [qui, match] of [['rangée', { liste: pause(ID_A), memoire: memoireDe(ID_A, 7) }], ['match', { id: ID_A, liste: pauseSansId, memoire: memoireDe(ID_A, 7) }]]) {
    const e = etatDuMatch({ match, maintenant: ICI_T });
    assert.equal(e.phase, 'mi-temps', qui);
    assert.deepEqual([e.rouges.connus, e.rouges.ambre, e.rouges.avantLaPause, e.rouges.ageS], [true, true, true, 17 * 60], qui);
    assert.equal(W.rougesAnciensDits(carte(ID_A, e)), PHRASE, qui);
    const ch = W.chiffresDeLaCarte(carte(ID_A, e));
    assert.equal(ch.montre, false, qui);
    assert.ok([...ch.un2, ...ch.buts].every((l) => !l.montre && l.valeur === null && l.raison === PHRASE), qui);
  }
  // 4 minutes : frais toute la pause, pourcentages montrés (« avant la pause »).
  const frais = etatDuMatch({ match: { id: ID_A, liste: pause(ID_A), memoire: memoireDe(ID_A, 4) }, maintenant: ICI_T });
  assert.deepEqual([frais.phase, frais.rouges.ambre, frais.rouges.avantLaPause], ['mi-temps', false, true]);
  assert.equal(W.rougesAnciensDits(carte(ID_A, frais)), null);
  assert.deepEqual(W.chiffresDeLaCarte(carte(ID_A, frais)).un2.map((l) => l.valeur), ['50 %', '30 %', '20 %']);
  // Témoin FotMob : la même suite, pause vue 7 minutes après : jamais ambre à la pause (la règle d'avant, mot pour mot).
  const fotmob = etatDuMatch({ match: { id: 5809, liste: pause(5809), memoire: memoireDe(5809, 7) }, maintenant: ICI_T });
  assert.deepEqual([fotmob.phase, fotmob.rouges.ambre, fotmob.rouges.avantLaPause], ['mi-temps', false, true]);
});

test('B2b (relecture du 30/12/2026, retenu 2) — un match de rang « moteur » (paire du moteur de la veille ou du jour) n’est PAS prioritaire : la liste aux minutes 0, 2 et 4 (37 en 61 tours), ses statistiques toutes les 15 minutes (5) ; témoin : la même paire avec un pronostic (rang « pronostic ») → la liste chaque minute (61), les statistiques toutes les 5 minutes (13)', async () => {
  const paire = CLUBS[ID_A].join('|');
  __reglerDirect({ maxDetailsParMinute: 2 });
  const f = faux365({ liste: () => [rangee(ID_A, 30)] });
  await rejouer(0, 60, { f, rangs: { ...sansRang(), moteur: new Set([paire]) } });
  assert.deepEqual(f.appels.listes.map((x) => kDe(x.t)), ks(0, 60).filter((k) => [0, 2, 4].includes(k % 5)));
  assert.deepEqual(f.appels.details.map((x) => kDe(x.t)), DETAILS_S1);
  // Témoin : un pronostic sur la même paire (rang « pronostic », prioritaire).
  __reglerDirect({ maxDetailsParMinute: 2 });
  lignes = [];
  const g = faux365({ liste: () => [rangee(ID_A, 30)] });
  await rejouer(0, 60, { f: g, rangs: { ...sansRang(), paires: new Set([paire]) } });
  assert.deepEqual(g.appels.listes.map((x) => kDe(x.t)), ks(0, 60));
  assert.deepEqual(g.appels.details.map((x) => kDe(x.t)), ks(0, 60).filter((k) => k % 5 === 0));
});

test('R8a (relecture du 30/12/2026, retenu 8) — le VRAI lecteur du Direct 365 : liveWatch le crée sans réglage (plafond 1 800, réserve 800) depuis lecteurDuDirect365.js (épinglé) ; un vrai lecteur sur un FAUX client 365Scores fait tourner la boucle (listes, statistiques, source, compteurs) ; aucun module chargé', async () => {
  // L'épingle : la création du lecteur dans liveWatch.js, mot pour mot, et le module qu'elle importe.
  const source = fs.readFileSync(path.join(ICI, '../src/jobs/liveWatch.js'), 'utf8');
  const m = /\nasync function lecteurDuDirectF\(\) \{\n  if \(!lecteurF\) \{\n    const \{ creerLecteurDuDirect365 \} = await import\('([^']+)'\);\n    lecteurF = creerLecteurDuDirect365\(\);\n  \}\n  return lecteurF;\n\}\n/.exec(source);
  assert.ok(m, 'lecteurDuDirectF : le lecteur créé sans réglage');
  const module = await import(pathToFileURL(path.resolve(ICI, '../src/jobs', m[1])).href);
  assert.equal(module.creerLecteurDuDirect365, creerLecteurDuDirect365, 'le module importé est celui du lecteur');
  assert.deepEqual([REGLAGES_DU_DIRECT_365.plafondParJour, REGLAGES_DU_DIRECT_365.reserve], [1800, 800]);
  assert.ok(competitionDe365(73), 'la compétition 73 est suivie par le Direct 365');
  // Le vrai lecteur, sans réglage, sur un faux client (aucune requête ne part), une fausse identité et une fausse clé de
  // ligue ; `importer` lève : ni client365.js, ni identiteDuMatch365.js, ni la base ne sont chargés.
  const RE_STATS = /\/game\/stats\/\?.*[?&]games=(\d+)$/;
  const appels = { listes: [], statistiques: [], charges: [] };
  const jeu = (t) => {
    const k = Math.round((t - T0) / MIN);
    return { id: 4000001, competitionId: 73, competitionDisplayName: 'Ligue fabriquée', startTime: '2026-12-30T14:30:00+00:00', statusGroup: 3, statusText: '1st Half', shortStatusText: '1st Half', justEnded: false, gameTime: 30 + k, gameTimeDisplay: `${30 + k}'`, isHomeAwayInverted: false, homeCompetitor: { id: 9101, name: 'Club Alpha 365', score: 1 }, awayCompetitor: { id: 9102, name: 'Club Beta 365', score: 0 }, roundNum: 16 };
  };
  const stat = (id, competitorId, value) => ({ id, name: `stat ${id}`, competitorId, isMajor: true, value });
  const client = {
    etat: () => ({ etat: 'ouvert', ferme: null, restantDuJour: 5000, requetesDuJour: 0, budgetParJour: 7000, erreursDeSuite: 0, pannesDeSuite: 0 }),
    async cotes(url) {
      const s = typeof url === 'string' ? RE_STATS.exec(url) : null;
      if (s) {
        appels.statistiques.push([kDe(H.t), Number(s[1])]);
        return { url, requetes: 1, donnees: { ttl: 10, statistics: [stat(3, 9101, '5'), stat(3, 9102, '3'), stat(2, 9101, '0'), stat(2, 9102, '0')], games: [jeu(H.t)] } };
      }
      appels.listes.push(kDe(H.t));
      return { url, requetes: 1, donnees: { games: [jeu(H.t)] } };
    },
    async statistiques() {
      throw new Error('client.statistiques ne sert jamais au Direct (D1)');
    },
    rouvrir() {
      throw new Error('le Direct ne rouvre jamais le client (D10)');
    }
  };
  const vrai = creerLecteurDuDirect365({
    client,
    identite: () => ({ home: { teamId: 'fotmob-8101', nom: 'Domicile', nomFotmob: 'Domicile' }, away: { teamId: 'fotmob-8102', nom: 'Exterieur', nomFotmob: 'Exterieur' } }),
    meta: () => ({ leagueKey: 'ENG|Premier League' }),
    maintenant: () => H.t,
    importer: (nom) => {
      appels.charges.push(nom);
      throw new Error(`aucun module chargé dans cet essai (${nom})`);
    }
  });
  __reglerDirect({ maxDetailsParMinute: 2 });
  __lecteurDuDirect365PourEssais(vrai);
  await rejouer(0, 5);
  assert.deepEqual(appels.listes, [0, 2, 4, 5]);
  assert.deepEqual(appels.statistiques, [[0, 4000001]]);
  assert.deepEqual(appels.charges, []);
  const a = lignesDe(ID_A);
  assert.deepEqual(a.map((l) => [kDe(Date.parse(l.takenAt)), l.source]), [[0, '365 : liste + détail'], [5, '365 : liste']]);
  assert.deepEqual([a[0].homeId, a[0].awayId, a[0].homeGoals, a[0].stats?.['Total Shots']], ['fotmob-8101', 'fotmob-8102', 1, [5, 3]]);
  const st = getLiveWatchStatus(T0 + 5 * MIN + 20_000);
  assert.deepEqual([st.source, st.arret, st.erreursConsecutives], ['365Scores', null, 0]);
  assert.deepEqual([st.charge365.plafondParJour, st.charge365.reserve, st.charge365.requetesDuJour, st.charge365.listes.lues, st.charge365.statistiques.lues], [1800, 800, 5, 4, 1]);
});

test('D6 (relecture du 30/12/2026, retenu 8) — un refus du lecteur PENDANT LES STATISTIQUES : « plafond » (avec son heure) arrête la boucle sans erreur ni statistique ratée comptée, l’instantané de la liste seule tout de suite ; « ferme » SANS heure : de même, sans arrêt daté ; témoin : une vraie erreur (HTTP 502) est comptée, l’instantané attend le détail', async () => {
  const fermeLe = iso(T0 - 2 * MIN);
  const cas = {
    plafond: () => new ErreurDuDirect365('plafond', 'plafond du Direct atteint : 1800 requêtes dans le jour UTC', { pasAvant: MINUIT, raison: 'plafond' }),
    ferme: () => new ErreurDuDirect365('ferme', '365Scores fermé pour l’appli (403)', { raison: 'acces-refuse', fermeLe }),
    erreur: () => new Error('HTTP 502')
  };
  const essai = async (nom) => {
    __reglerDirect({ maxDetailsParMinute: 2 });
    lignes = [];
    const f = faux365({
      liste: () => [rangee(ID_A, 30)],
      detail: () => {
        throw cas[nom]();
      }
    });
    const [b] = await rejouer(0, 0, { f });
    return { b, f, st: getLiveWatchStatus(T0 + 20_000), a: lignesDe(ID_A).map((l) => [kDe(Date.parse(l.takenAt)), l.source, l.detailAt]) };
  };
  const p = await essai('plafond');
  assert.deepEqual([p.b.erreurs, p.b.arret365, p.b.suspendu, p.b.details, p.b.listeLue], [0, 'plafond', MINUIT, 0, true]);
  assert.deepEqual(p.f.appels.details.map((x) => kDe(x.t)), [0]);
  assert.deepEqual(p.a, [[0, '365 : liste', null]]);
  assert.deepEqual([p.st.suspendu, p.st.erreursConsecutives, p.st.arret?.nature, p.st.arret?.jusqua], [true, 0, 'plafond', MINUIT]);
  assert.deepEqual(p.st.statistiques365, { rateesDeSuite: 0, enPauseJusqua: null });
  const fe = await essai('ferme');
  assert.deepEqual([fe.b.erreurs, fe.b.ferme365, fe.b.suspendu ?? null, fe.b.details, fe.b.listeLue], [0, fermeLe, null, 0, true]);
  assert.deepEqual(fe.a, [[0, '365 : liste', null]], 'l’instantané de la liste seule, dans le même tour');
  assert.deepEqual([fe.st.suspendu, fe.st.erreursConsecutives, fe.st.arret?.nature, fe.st.arret?.jusqua], [false, 0, 'ferme', null]);
  assert.deepEqual(fe.st.statistiques365, { rateesDeSuite: 0, enPauseJusqua: null });
  // Témoin : une vraie erreur pendant les statistiques.
  const e = await essai('erreur');
  assert.deepEqual([e.b.erreurs, e.b.arret365 ?? null, e.b.suspendu ?? null, e.b.ferme365 ?? null], [1, null, null, null]);
  assert.deepEqual(e.a, [], 'l’instantané attend le détail (règle 4)');
  assert.deepEqual([e.st.erreursConsecutives, e.st.statistiques365.rateesDeSuite, e.st.arret], [1, 1, null]);
});

test('D2bis (relecture du 30/12/2026, retenu 12) — « 365Scores ne répond plus » : l’essai raté de 16 h 10 (une vraie erreur) ne fait pas repartir la boucle : l’arrêt « pannes » reste dit jusqu’à la prochaine liste reçue (statut, ligne « direct » des enregistreurs, lecture, journal : une seule suspension) ; témoin : 5 erreurs après l’essai → l’arrêt « erreurs », puis plus aucun arrêt dit', async () => {
  __reglerDirect({ maxDetailsParMinute: 2 });
  const pannes = (jusqua) => new ErreurDuDirect365('pannes', '3 pannes de suite du client 365Scores', { pasAvant: iso(jusqua) });
  const f = faux365({
    liste: (t) => {
      if (t < T0 + 10 * MIN) throw pannes(T0 + 10 * MIN);
      if (t < T0 + 11 * MIN) throw new Error('HTTP 503');
      if (t < T0 + 20 * MIN) throw pannes(T0 + 20 * MIN);
      return [rangee(ID_A, 30)];
    }
  });
  const statuts = [];
  await rejouer(0, 0, { f });
  statuts.push(getLiveWatchStatus(T0 + 5 * MIN));
  const [b10] = await rejouer(10, 10, { f });
  assert.deepEqual([b10.erreurs, b10.suspendu ?? null, b10.listeLue], [1, null, false]);
  const t = T0 + 10 * MIN + 30_000;
  const entre = getLiveWatchStatus(t);
  statuts.push(entre);
  assert.deepEqual([entre.suspendu, entre.arret?.nature, entre.arret?.jusqua, entre.arret?.depuis], [false, 'pannes', iso(T0 + 10 * MIN), iso(T0)]);
  // La ligne « direct » des enregistreurs : toujours « en erreur », la phrase de l'arrêt.
  const l = ligneDuStatut(entre);
  assert.deepEqual([l.etat, l.raison], ['en erreur', '365Scores ne répond plus : un essai toutes les 10 minutes (prochain à 16 h 10)']);
  // La lecture du direct : la boucle « suspendue ».
  L.viderLesTables();
  const r = await L.tableauDuDirect({ maintenant: t, database: F.baseDuDirect(), note: null, ...F.sourcesActives(getEtatMinute(t), { statut: { ...entre, running: true } }), ligneDe: (q) => F.ligneFabriquee(q) });
  assert.deepEqual([r.boucle.source, r.boucle.pourquoi, r.boucle.arret?.nature], ['365Scores', 'suspendue', 'pannes']);
  await rejouer(11, 11, { f });
  statuts.push(getLiveWatchStatus(T0 + 11 * MIN + 30_000));
  await rejouer(20, 20, { f });
  statuts.push(getLiveWatchStatus(T0 + 20 * MIN + 30_000));
  assert.deepEqual(statuts.map((s) => [s.suspendu, s.arret?.nature ?? null]), [[true, 'pannes'], [false, 'pannes'], [true, 'pannes'], [false, null]]);
  assert.deepEqual([statuts[2].arret.depuis, statuts[2].arret.jusqua], [iso(T0), iso(T0 + 20 * MIN)], 'le même arrêt, depuis 16 h 00');
  // Le journal (S8) : une seule suspension, reprise à la liste reçue.
  const b = bancDuJournal('2026-12-30T15:05:00Z');
  try {
    let i = 0;
    const j = b.creer({ lireDirect: async () => statuts[i++], classer: (ev, ctx) => classerUnEvenement(ev, { ...ctx, fotmob: 'coupe' }) });
    for (let k = 0; k < statuts.length; k++) {
      await j.tour();
      b.avancer(5);
    }
    const directs = j.etat.resume.evenements.filter((e) => e.type.startsWith('direct'));
    assert.deepEqual(directs.map((e) => [e.type, e.details.nature]), [['direct-suspendu', 'pannes'], ['direct-repris', null]]);
    assert.equal(directs[0].texte, `Direct arrêté jusqu'à ${iso(T0 + 10 * MIN)} : 365Scores ne répond plus (un essai toutes les 10 minutes).`);
    assert.deepEqual([j.etat.resume.direct.suspensions, j.etat.resume.direct.minutesSuspendu], [1, 10]);
  } finally {
    b.nettoyer();
  }
  // Témoin : après l'essai, 5 vraies erreurs → l'arrêt « erreurs » (30 minutes) ; à sa fin, plus aucun arrêt dit.
  __reglerDirect({ maxDetailsParMinute: 2 });
  const g = faux365({
    liste: (u) => {
      if (u < T0 + 10 * MIN) throw pannes(T0 + 10 * MIN);
      throw new Error('HTTP 503');
    }
  });
  await rejouer(0, 0, { f: g });
  const e = await rejouer(10, 14, { f: g });
  assert.deepEqual(e.map((x) => x.erreurs), [1, 1, 1, 1, 1]);
  const apres = getLiveWatchStatus(T0 + 15 * MIN);
  assert.deepEqual([apres.suspendu, apres.arret?.nature, apres.arret?.jusqua], [true, 'erreurs', iso(T0 + 44 * MIN)]);
  assert.equal(getLiveWatchStatus(T0 + 45 * MIN).arret, null, 'l’arrêt « erreurs » fini : l’ancien « pannes » n’est plus dit');
});

test('R10 (relecture du 30/12/2026, retenu 10) — l’arrêt « plafond » dit QUI arrête (la réserve des passes, le budget du jour du client, le plafond du Direct), le nombre à la française sur la ligne « direct » ; l’écran et le journal aussi', async () => {
  const d = (raison, requetesDuJour) => ({ source: '365Scores', suspendu: true, suspenduJusqua: MINUIT, erreursConsecutives: 0, arret: { nature: 'plafond', depuis: '2026-12-30T15:10:00.000Z', jusqua: MINUIT, raison, fermeLe: null, message: 'refus', requetesDuJour, plafondParJour: 1800 } });
  assert.equal(raisonDuDirect365(d('reserve', 300)), `réserve des passes atteinte (300 requêtes du Direct aujourd${APO}hui) : le Direct s${APO}arrête jusqu${APO}à 01 h 00`);
  assert.equal(raisonDuDirect365(d('reserve', 1200)), `réserve des passes atteinte (${(1200).toLocaleString('fr-FR')} requêtes du Direct aujourd${APO}hui) : le Direct s${APO}arrête jusqu${APO}à 01 h 00`);
  assert.equal(raisonDuDirect365(d('budget', 300)), `budget du jour de 365Scores atteint : le Direct s${APO}arrête jusqu${APO}à 01 h 00`);
  assert.equal(raisonDuDirect365(d('plafond', 1800)), `plafond du Direct atteint (${(1800).toLocaleString('fr-FR')} requêtes aujourd${APO}hui) : reprise à 01 h 00`);
  assert.equal(raisonDuDirect365(d(null, null)), `plafond du Direct atteint (? requêtes aujourd${APO}hui) : reprise à 01 h 00`);
  // L'écran (arretDit) : les mêmes trois.
  const b = (raison, requetesDuJour) => ({ source: '365Scores', pourquoi: 'suspendue', suspendueJusqua: MINUIT, arret: d(raison, requetesDuJour).arret });
  assert.equal(W.arretDit(b('reserve', 300)), "Réserve des passes atteinte (300 requêtes du Direct aujourd'hui) : le Direct s'arrête jusqu'à 01 h 00");
  assert.equal(W.arretDit(b('reserve', null)), "Réserve des passes atteinte (requêtes du jour inconnues) : le Direct s'arrête jusqu'à 01 h 00");
  assert.equal(W.arretDit(b('budget', 300)), "Budget du jour de 365Scores atteint : le Direct s'arrête jusqu'à 01 h 00");
  assert.equal(W.arretDit(b('plafond', 1800)), `Plafond du Direct atteint (${entier(1800)} requêtes aujourd'hui) : reprise à 01 h 00`);
  // Le journal (S8).
  const banc = bancDuJournal('2026-12-30T15:00:00Z');
  try {
    const tourne = { source: '365Scores', suspendu: false, suspenduJusqua: null, erreursConsecutives: 0, arret: null };
    const etats = [tourne, d('reserve', 300), tourne, d('budget', 300), tourne];
    let i = 0;
    const j = banc.creer({ lireDirect: async () => etats[i++], classer: (ev, ctx) => classerUnEvenement(ev, { ...ctx, fotmob: 'coupe' }) });
    for (let k = 0; k < etats.length; k++) {
      await j.tour();
      banc.avancer(10);
    }
    const textes = j.etat.resume.evenements.filter((e) => e.type === 'direct-suspendu').map((e) => e.texte);
    assert.deepEqual(textes, [`Direct arrêté jusqu'à ${MINUIT} : réserve des passes atteinte (300 requêtes du Direct aujourd'hui).`, `Direct arrêté jusqu'à ${MINUIT} : budget du jour de 365Scores atteint.`]);
  } finally {
    banc.nettoyer();
  }
});

test('R14 (relecture du 30/12/2026, retenu 14) — la console dit la vraie source : 5 erreurs de la boucle sur 365Scores → la ligne d’avant (inchangée), puis « [direct] source : 365Scores … » ; témoin : la boucle sur FotMob (lecteurs injectés) → la ligne d’avant seule', async () => {
  const console365 = [];
  const avant = console.error;
  console.error = (...a) => console365.push(a.map(String).join(' '));
  try {
    __reglerDirect({ maxDetailsParMinute: 2 });
    const f = faux365({
      liste: () => {
        throw new Error('HTTP 500');
      }
    });
    await rejouer(0, 4, { f });
    __reglerDirect({ maxDetailsParMinute: 2 });
    const g = fauxFotmob({
      liste: () => {
        throw new Error('HTTP 500');
      }
    });
    await rejouer(0, 4, { injectes: g });
  } finally {
    console.error = avant;
  }
  const AVANT = `[direct] 5 erreurs FotMob d'affilée : boucle du direct arrêtée jusqu'à ${iso(T0 + 34 * MIN)} (liste du 2026-12-30 : HTTP 500).`;
  assert.deepEqual(console365.filter((x) => x.startsWith('[direct]')), [AVANT, '[direct] source : 365Scores (ces erreurs sont celles de 365Scores, pas de FotMob).', AVANT]);
});

test('R7 (relecture du 30/12/2026, retenu 7) — Réglages, le dernier tour de la boucle sur 365Scores sans liste lue ni arrêt daté (tourSansListe365Dit) : l’attente de la liste, 365Scores fermé, un refus sans heure, une liste illisible — jamais « aucun match en cours » à tort ; rien quand la liste est lue ou la boucle arrêtée', () => {
  const D = W.tourSansListe365Dit;
  const ATTENTE = { listeLue: false, listeAttendue365: '2026-12-30T15:02:17.000Z' };
  assert.equal(D(ATTENTE, { enDirect: 7 }), '7 match(s) suivi(s) ; prochaine lecture de la liste 365Scores à 16 h 02');
  assert.equal(D(ATTENTE), 'prochaine lecture de la liste 365Scores à 16 h 02', 'le nombre de matchs inconnu : jamais deviné');
  assert.equal(D(ATTENTE, { enDirect: null }), 'prochaine lecture de la liste 365Scores à 16 h 02');
  const FERME = "365Scores fermé pour l'appli ; reprise à la prochaine actualisation";
  assert.equal(D({ listeLue: false, ferme365: '2026-12-30T14:58:17.000Z' }), FERME);
  assert.equal(D({ listeLue: false, arret365: 'ferme' }), FERME);
  assert.equal(D({ listeLue: false }, { arret: { nature: 'ferme' } }), FERME);
  assert.equal(D({ listeLue: false, arret365: 'plafond' }), 'plafond du Direct atteint : aucune requête du Direct');
  assert.equal(D({ listeLue: false, arret365: 'pannes' }), '365Scores ne répond plus : un essai toutes les 10 minutes');
  assert.equal(D({ listeLue: false, erreurs: 1 }), 'liste 365Scores illisible à ce tour (1 erreur(s))');
  for (const t of [{ ...ATTENTE, listeLue: true }, { suspendu: MINUIT, arret365: 'plafond' }, { listeLue: false, erreurs: 0 }, {}, null, undefined]) assert.equal(D(t, { enDirect: 7 }), null, JSON.stringify(t));
});

test('R6 (relecture du 30/12/2026, retenu 6) — le sous-titre « En direct » de la page du match (UpcomingMatchView.vue:927) : chez 365Scores pour un identifiant du Direct 365, chez FotMob pour un identifiant FotMob, « en direct » sans identifiant (jamais FotMob par défaut)', () => {
  const vue = fs.readFileSync(path.resolve(ICI, '..', '..', 'ui', 'src', 'views', 'UpcomingMatchView.vue'), 'utf8');
  const m = /:subtitle="(`Score, minute et cartons rouges relevés [^"]*`)"/.exec(vue);
  assert.ok(m, 'le sous-titre de l’encart');
  const sousTitre = new Function('fotmobIdDuDirect', `return ${m[1]};`);
  const FIN = " ; les probabilités ne sont montrées que si le banc d'essai les a jugées.";
  assert.equal(sousTitre(null), `Score, minute et cartons rouges relevés en direct${FIN}`);
  assert.equal(sousTitre(ID_A), `Score, minute et cartons rouges relevés chez 365Scores${FIN}`);
  assert.equal(sousTitre('5101'), `Score, minute et cartons rouges relevés chez FotMob${FIN}`);
  assert.equal(sousTitre(`${ID_A}1`), `Score, minute et cartons rouges relevés chez FotMob${FIN}`, '14 chiffres : pas un identifiant du Direct 365');
});

test('Z — aucun appel réseau pendant tous ces essais', () => {
  assert.deepEqual(appelsReseau, []);
});
