/**
 * calendrier365.test.mjs — lot C-2 du branchement sur 365Scores (conception C-E1 § 1.2 et § 3, annexes G.4, D.1, H.5
 * et F.1 ; 03/12/2026).
 * -----------------------------------------------------------------------
 *  - le tableau de G.4 sur la liste réelle du 30/11 (fins/jour-2026-11-30.json), telle quelle puis transplantée dans
 *    une de nos compétitions, et sur les rangées réelles de chaque libellé (client/statuts-releve-B.json,
 *    client/a-venir-7-p1.json) ; jamais « finished » ; les noms FotMob ; les rejets comptés, jamais écrits ;
 *    ROUGE CONNU : un « Ended » envoyé « finished » (copie du module en mémoire, ligne « [G.4 fini] » changée) ;
 *  - le plan des journées et la journée en échec (§ 3.6), avec un faux client et une horloge fixée ; le mémo de passe ;
 *    le lointain relu 3 fois au plus puis l'alerte, sans bloquer le repère ;
 *  - le contrôle de complétude (§ 3.6) avec un faux client ;
 *  - l'écriture par merge-season-calendar.mjs, sur la COPIE d'un petit calendrier fabriqué dans un dossier temporaire
 *    du système (jamais sur server/data/runtime/season-calendar.json), dossier supprimé à la fin.
 * Aucune base (le script de fusion charge le module du magasin sans ouvrir de base), aucun réseau : fetch lève.
 * -----------------------------------------------------------------------
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as C from '../src/data/sources365/calendrier365.js';
import { competitionDe365, COMPETITIONS_365 } from '../src/data/sources365/competitions365.js';
import { clubDe365 } from '../src/data/sources365/clubs365.js';

globalThis.fetch = async () => {
  throw new Error('calendrier365.test : aucun réseau');
};

const MODULE = new URL('../src/data/sources365/calendrier365.js', import.meta.url);
const FIXTURES = new URL('../data/fixtures/365/', import.meta.url);
const lire = (f) => JSON.parse(fs.readFileSync(new URL(f, FIXTURES), 'utf8'));
const JOUR_30_11 = lire('fins/jour-2026-11-30.json').games;
const JOUR_05_12 = lire('client/jour-2026-12-05-utc.json').games;
const STATUTS = [...lire('client/statuts-releve-B.json').rangees.map((r) => r.rangee), ...lire('client/a-venir-7-p1.json').games.filter((g) => g.statusGroup === 3)];
const LIGUE = 'Coupe de France';

/** Les lecteurs du magasin, faux : aucun nom récent, aucun candidat, aucune rangée voisine. */
const LECTEURS = Object.freeze({ nomLePlusRecent: () => null, clubsDeLaCompetition: () => [], rangeesVoisines: () => 0 });
const ctxId = (sur = {}) => ({ lecteurs: LECTEURS, calendrierGarde: [], matchs365DuJour: () => [], ...sur });

/** Une rangée réelle transplantée en Coupe de France, Lyon (465) – Marseille (469) : statut, scores et heure gardés. */
const enCoupe = (g) => ({
  ...g,
  competitionId: 37,
  homeCompetitor: { ...g.homeCompetitor, id: 465, name: 'Lyon', longName: 'Olympique Lyonnais' },
  awayCompetitor: { ...g.awayCompetitor, id: 469, name: 'Olympique de Marseille', longName: null }
});
const match = (id, startTime, home, away, [statusText, shortStatusText, statusGroup] = ['Scheduled', 'Sched.', 2], scores = [-1, -1], competitionId = 37) => ({
  id,
  competitionId,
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
const horsChamp = (id, startTime) => match(id, startTime, [1, 'A'], [3, 'B'], undefined, undefined, 999999);
const entree = (date, homeName, awayName, sur = {}) => ({ date, league: LIGUE, homeName, awayName, status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: 'fotmob', ...sur });

const erreur365 = (nature, message) => Object.assign(new Error(message), { name: 'Erreur365', nature, requetes: nature === 'ferme' ? 0 : 1, sansRequete: nature === 'ferme' });

/** Un faux client365 : jour() comme le vrai (liste vide = erreur « vide » sans videPermis) ; calendrier() exige attendus. */
function fauxClient({ jours = () => [], calendrier = () => [] } = {}) {
  const appels = { jour: [], calendrier: [] };
  return {
    appels,
    async jour(date, { videPermis = false } = {}) {
      appels.jour.push([date, videPermis]);
      const r = jours(date, { videPermis });
      if (r instanceof Error) throw r;
      if (!Array.isArray(r)) return { date, requetes: 1 };
      if (!r.length && !videPermis) throw erreur365('vide', `liste du ${date} vide`);
      return { date, games: r, requetes: 1 };
    },
    async calendrier(competitionId, { depuis, jusqua, attendus }) {
      appels.calendrier.push([competitionId, depuis, jusqua, attendus]);
      assert.ok(Array.isArray(attendus), 'attendus est obligatoire');
      const r = calendrier(competitionId, { depuis, jusqua, attendus });
      if (r instanceof Error) throw r;
      const games = r.filter((g) => {
        const d = g.startTime.slice(0, 10);
        return d >= depuis && d <= jusqua;
      });
      if (!games.length && attendus.length) throw erreur365('vide', `aucun match de ${competitionId} du ${depuis} au ${jusqua}`);
      return { competitionId, depuis, jusqua, games, requetes: 1 };
    }
  };
}

const sansFinished = (entrees) => entrees.filter((e) => e.status === 'finished').length;

test('G.4 sur la liste réelle du 30/11 telle quelle : rien à écrire, 19 fins comptées, 122 hors de nos compétitions', () => {
  assert.equal(JOUR_30_11.length, 141);
  const { entrees, bilan } = C.entreesDuCalendrier365(JOUR_30_11, ctxId());
  assert.deepEqual(entrees, []);
  assert.deepEqual(bilan, { vus: 141, entrees: { scheduled: 0, postponed: 0 }, comptes: { fini: 19 }, rejets: { 'competition-inconnue': 122 }, clubNonResolu: {}, aLire: [] });
});

test('G.4 sur les 141 rangées du 30/11 transplantées dans nos compétitions : seuls les 18 « Postponed » entrent, sans score ; jamais « finished »', () => {
  const games = JOUR_30_11.map(enCoupe);
  const { entrees, bilan } = C.entreesDuCalendrier365(games, ctxId());
  assert.equal(sansFinished(entrees), 0);
  assert.deepEqual(bilan.comptes, { fini: 123, reporte: 18 });
  assert.deepEqual(bilan.entrees, { scheduled: 0, postponed: 18 });
  const reportes = games.filter((g) => g.statusText === 'Postponed');
  assert.deepEqual(
    entrees,
    reportes.map((g) => ({ date: new Date(g.startTime).toISOString().slice(0, 10), league: LIGUE, homeName: 'Lyon', awayName: 'Marseille', status: 'postponed', homeGoals: null, awayGoals: null, round: null, source: '365scores' }))
  );
});

test('G.4 libellé par libellé, sur les rangées réelles : à venir → scheduled, Postponed → postponed, tout le reste → rien, compté', () => {
  const attendu = {
    'Ended|Ended': [null, 'fini'],
    'After ET|After ET': [null, 'fini'],
    'After Penalties|After Penalties': [null, 'fini'],
    'Just Ended|Just Ended': [null, 'fini'],
    'Awarded|Awarded': [null, 'attribue'],
    'Postponed|Post.': ['postponed', 'reporte'],
    'Cancelled|Canc.': [null, 'annule'],
    'Abandoned|Aband.': [null, 'abandonne'],
    'Suspended|Susp': [null, 'statut-inconnu'],
    'To Be Resumed|To Be Resumed': [null, 'a-lire'],
    'Scheduled|Sched.': ['scheduled', 'a-venir'],
    '2nd Half|2nd Half': [null, 'en-cours'],
    'Halftime|HT': [null, 'en-cours']
  };
  const vus = new Set();
  for (const g of STATUTS) {
    const cle = `${g.statusText}|${g.shortStatusText}`;
    assert.ok(Object.hasOwn(attendu, cle), `libellé réel non prévu par l’essai : ${cle}`);
    vus.add(cle);
    const [statut, compte] = attendu[cle];
    assert.deepEqual(C.statutPourLeCalendrier365(g), { statut, compte }, cle);
    const { entrees, bilan } = C.entreesDuCalendrier365([enCoupe(g)], ctxId());
    assert.equal(entrees.length, statut ? 1 : 0, cle);
    if (statut) assert.deepEqual([entrees[0].status, entrees[0].homeGoals, entrees[0].awayGoals], [statut, null, null], cle);
    assert.deepEqual(bilan.aLire, compte === 'a-lire' ? [g.id] : [], cle);
  }
  assert.equal(vus.size, Object.keys(attendu).length, 'chaque libellé attendu a sa rangée réelle');
  // Un report publié avec un score n'en écrit aucun ; « To Be Resumed » n'est jamais lu comme un report.
  const reporte = enCoupe({ ...STATUTS.find((g) => g.statusText === 'Postponed'), homeCompetitor: { score: 2 }, awayCompetitor: { score: 1 } });
  assert.deepEqual(C.entreesDuCalendrier365([reporte], ctxId()).entrees.map((e) => [e.status, e.homeGoals, e.awayGoals]), [['postponed', null, null]]);
  // Un libellé « à venir » douteux (libellé court d'un report, d'une annulation, d'un arrêt) n'est jamais « scheduled ».
  for (const court of ['Post.', 'Postp.', 'Canc.', 'Aband.', 'Susp', 'TBD']) {
    const douteux = enCoupe({ ...STATUTS.find((g) => g.statusText === 'Scheduled'), shortStatusText: court });
    assert.deepEqual(C.statutPourLeCalendrier365(douteux), { statut: null, compte: 'a-lire' }, court);
  }
});

test('les noms FotMob : la rangée la plus récente du magasin, sinon le nom de B, jamais le nom 365Scores ; les champs exacts de G.4', () => {
  const lecteurs = { ...LECTEURS, nomLePlusRecent: (id) => (id === 'fotmob-9748' ? 'Olympique Lyonnais' : null) };
  const g = match(4920001, '2026-12-06T20:00:00+00:00', LYON, MARSEILLE);
  const { entrees } = C.entreesDuCalendrier365([g], ctxId({ lecteurs }));
  assert.deepEqual(entrees, [
    { date: '2026-12-06', league: LIGUE, homeName: 'Olympique Lyonnais', awayName: 'Marseille', status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: '365scores' }
  ]);
  // Le jour écrit est le jour UTC du coup d'envoi.
  assert.equal(C.entreesDuCalendrier365([match(4920002, '2026-12-06T23:30:00-02:00', LYON, MARSEILLE)], ctxId()).entrees[0].date, '2026-12-07');
});

test('la liste réelle du 05/12 : 118 entrées aux noms FotMob de B (117 à venir, 1 report), 1 club non résolu, 476 hors de nos compétitions', () => {
  assert.equal(JOUR_05_12.length, 595);
  const { entrees, bilan } = C.entreesDuCalendrier365(JOUR_05_12, ctxId());
  assert.deepEqual(bilan, {
    vus: 595,
    entrees: { scheduled: 117, postponed: 1 },
    comptes: { 'a-venir': 118, reporte: 1 },
    rejets: { 'competition-inconnue': 476, 'club-non-resolu': 1 },
    clubNonResolu: { C2: 1 },
    aLire: []
  });
  const attendues = JOUR_05_12.filter((g) => competitionDe365(g.competitionId) && clubDe365(g.homeCompetitor.id) && clubDe365(g.awayCompetitor.id)).map((g) => ({
    date: '2026-12-05',
    league: competitionDe365(g.competitionId).league,
    homeName: clubDe365(g.homeCompetitor.id).nomFotmob,
    awayName: clubDe365(g.awayCompetitor.id).nomFotmob,
    status: g.statusText === 'Postponed' ? 'postponed' : 'scheduled',
    homeGoals: null,
    awayGoals: null,
    round: null,
    source: '365scores'
  }));
  assert.equal(attendues.length, 118);
  assert.deepEqual(entrees, attendues);
  assert.equal(sansFinished(entrees), 0);
});

test('les rejets sont comptés par motif, jamais écrits : doublon, compétition inconnue, sans heure, noms vides, club non résolu, rapproché sans porte', () => {
  const jour = '2026-12-06T13:00:00+00:00';
  const games = [
    match(1, jour, LYON, MARSEILLE),
    match(1, jour, LYON, MARSEILLE),
    match(2, jour, LYON, MARSEILLE, undefined, undefined, 999999),
    { ...match(3, jour, LYON, MARSEILLE), startTime: null },
    match(4, jour, [465, ''], MARSEILLE),
    match(5, jour, [990003, 'US Inconnue'], LYON),
    match(6, jour, [990001, 'Stade Plabennec'], LORIENT)
  ];
  // Le 6 remplit C1 à C7 (entrée Plabennec – Lorient, un seul candidat, aucune rangée voisine) : il n'entre pas pour
  // autant, faute de C8 (aucune porte pour une entrée sans score).
  const ctx = ctxId({
    lecteurs: { ...LECTEURS, clubsDeLaCompetition: (nom, league) => (nom === 'Plabennec' && league === LIGUE ? ['fotmob-1700001'] : []) },
    calendrierGarde: [entree('2026-12-06', 'Plabennec', 'Lorient')],
    matchs365DuJour: (d) => ({ '2026-12-05': [], '2026-12-06': games, '2026-12-07': [] })[d] ?? null
  });
  const { entrees, bilan } = C.entreesDuCalendrier365(games, ctx);
  assert.deepEqual(entrees, [{ date: '2026-12-06', league: LIGUE, homeName: 'Lyon', awayName: 'Marseille', status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: '365scores' }]);
  assert.deepEqual(bilan, {
    vus: 7,
    entrees: { scheduled: 1, postponed: 0 },
    comptes: { 'a-venir': 4, doublon: 1, 'sans-heure': 1 },
    rejets: { 'competition-inconnue': 1, 'noms-vides': 1, 'club-non-resolu': 2 },
    clubNonResolu: { C2: 1, 'rapproche-sans-porte': 1 },
    aLire: []
  });
  assert.deepEqual(C.entreesDuCalendrier365(null, ctx).bilan.vus, 0);
});

test('rouge connu : un « Ended » envoyé « finished » (ligne « [G.4 fini] » changée) est attrapé ; l’écriture le refuse aussi', async () => {
  const source = fs.readFileSync(MODULE, 'utf8');
  const ligne = "if (fin.etat === 'fini') return { statut: null, compte: 'fini' }; // [G.4 fini]";
  assert.equal(source.split(ligne).length - 1, 1, 'une seule ligne porte « [G.4 fini] »');
  const mute = source
    .replace(ligne, "if (fin.etat === 'fini') return { statut: 'finished', compte: 'fini' };")
    .replace(/(from\s+|import\()(['"])(\.{1,2}\/[^'"]+)\2/g, (_, avant, q, chemin) => `${avant}${q}${new URL(chemin, MODULE).href}${q}`)
    .replaceAll('import.meta.url', JSON.stringify(MODULE.href));
  const mutant = await import(`data:text/javascript;base64,${Buffer.from(mute).toString('base64')}`);
  assert.equal(sansFinished(C.entreesDuCalendrier365(JOUR_30_11, ctxId()).entrees), 0);
  const rouges = mutant.entreesDuCalendrier365(JOUR_30_11, ctxId()).entrees;
  assert.equal(sansFinished(rouges), 19, 'le témoin « jamais finished » rougit sur le mutant');
  // Seconde garde : l'écriture n'envoie jamais une entrée « finished » (aucun fichier touché, aucun script lancé).
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-c2-fini-'));
  try {
    const chemin = path.join(dossier, 'season-calendar.json');
    const r = await C.ecrireCalendrier365(rouges, { cheminCalendrier: chemin, dossierTampon: dossier });
    assert.deepEqual(r, { envoyees: 0, refusees: 19, merge: null, mergeError: null });
    assert.deepEqual(fs.readdirSync(dossier), []);
  } finally {
    fs.rmSync(dossier, { recursive: true, force: true });
  }
  await assert.rejects(C.ecrireCalendrier365([], {}), TypeError);
});

test('le plan des journées : première passe du 30/11 à J+45, J−1 à J+3 ensuite, rattrapage après un sommeil, jour de Paris, relances', () => {
  const jours = (a, b) => {
    const s = [];
    for (let d = a; d <= b; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) s.push(d);
    return s;
  };
  const premiere = C.planDesJournees365({ maintenant: '2026-12-03T10:00:00Z' });
  assert.deepEqual(premiere, {
    jourUtc: '2026-12-03',
    jourParis: '2026-12-03',
    premierePasse: true,
    debut: '2026-11-30',
    proches: jours('2026-11-30', '2026-12-06'),
    lointaines: jours('2026-12-07', '2027-01-17'),
    lointainesDues: true,
    relances: [],
    completudeDue: true
  });
  assert.equal(premiere.lointaines.length, 42);
  const reperes = { fenetreLointaineLe: '2026-12-03', completudeLe: '2026-12-03' };
  const courante = C.planDesJournees365({ maintenant: '2026-12-03T10:00:00Z', derniere: '2026-12-03T08:00:00.000Z', reperes });
  assert.deepEqual([courante.debut, courante.proches.at(-1), courante.proches.length, courante.lointainesDues, courante.completudeDue], ['2026-12-02', '2026-12-06', 5, false, false]);
  // Après un sommeil du PC : depuis la dernière réussite moins un jour ; 60 jours au plus ; jamais avant le 30/11.
  assert.equal(C.planDesJournees365({ maintenant: '2026-12-20T10:00:00Z', derniere: '2026-12-12T21:00:00.000Z', reperes }).debut, '2026-12-11');
  assert.equal(C.planDesJournees365({ maintenant: '2027-03-01T10:00:00Z', derniere: '2026-12-10T10:00:00.000Z', reperes }).debut, '2026-12-31');
  assert.equal(C.planDesJournees365({ maintenant: '2026-12-01T10:00:00Z', derniere: '2026-11-20T10:00:00.000Z', reperes }).debut, '2026-11-30');
  // resumeFrom (« 2026-12-02T00:00:00.000Z ») : la journée en échec est relue.
  assert.equal(C.planDesJournees365({ maintenant: '2026-12-03T10:00:00Z', derniere: '2026-12-02T00:00:00.000Z', reperes }).debut, '2026-12-01');
  // 23 h 30 UTC le 03/12 = 0 h 30 à Paris le 04/12 : le lointain et la complétude sont dus.
  const minuit = C.planDesJournees365({ maintenant: '2026-12-03T23:30:00Z', derniere: '2026-12-03T22:00:00.000Z', reperes });
  assert.deepEqual([minuit.jourUtc, minuit.jourParis, minuit.lointainesDues, minuit.completudeDue], ['2026-12-03', '2026-12-04', true, true]);
  // Relances : les journées lointaines en échec aujourd'hui, à moins de 3 lectures et sans alerte, dans J+4 à J+45.
  const echecsLointains = {
    '2026-12-10': { le: '2026-12-03', essais: 1 },
    '2026-12-11': { le: '2026-12-03', essais: 3, alerte: true },
    '2026-12-12': { le: '2026-12-02', essais: 1 },
    '2026-12-05': { le: '2026-12-03', essais: 1 },
    '2026-12-13': { le: '2026-12-03', essais: 2 }
  };
  assert.deepEqual(C.planDesJournees365({ maintenant: '2026-12-03T10:00:00Z', derniere: '2026-12-03T08:00:00.000Z', reperes: { ...reperes, echecsLointains } }).relances, ['2026-12-10', '2026-12-13']);
  assert.throws(() => C.planDesJournees365({}), TypeError);
  assert.equal(C.debutFenetre365(null, 1, '2026-12-03T10:00:00Z'), '2026-12-02');
});

test('la journée en échec (§ 3.6) : 0 match de nos compétitions face à 3 attendus, ou erreur du client ; resumeFrom ; le mémo de passe', async () => {
  const calendrierGarde = [
    entree('2026-12-02', 'Lyon', 'Marseille'),
    entree('2026-12-02', 'Lorient', 'Reading', { league: 'FA Cup - England' }),
    entree('2026-12-02', 'Marseille', 'Lorient', { status: 'finished', homeGoals: 1, awayGoals: 1 }),
    entree('2026-12-06', 'Lyon', 'Lorient'),
    entree('2026-12-06', 'Lorient', 'Marseille'),
    entree('2026-12-02', 'X', 'Y', { league: 'Ligue imaginaire' })
  ];
  const listes = {
    '2026-12-02': [horsChamp(1, '2026-12-02T12:00:00+00:00')],
    '2026-12-03': [],
    '2026-12-04': [match(4930004, '2026-12-04T19:00:00+00:00', LYON, MARSEILLE)],
    '2026-12-05': JOUR_05_12,
    '2026-12-06': [horsChamp(2, '2026-12-06T12:00:00+00:00')]
  };
  const client = fauxClient({ jours: (d) => listes[d] });
  const ctx = {};
  const args = { client, calendrierGarde, derniere: '2026-12-03T08:00:00.000Z', reperes: {}, maintenant: '2026-12-03T10:00:00Z', ctx, lecteurs: LECTEURS };
  const r = await C.lireLesJourneesProches365(args);
  assert.deepEqual(client.appels.jour, ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'].map((d) => [d, false]));
  assert.deepEqual(r.failedDates, ['2026-12-02', '2026-12-03']);
  assert.equal(r.resumeFrom, '2026-12-02');
  assert.deepEqual(
    r.jours.map((j) => [j.date, j.ok, j.matchs, j.nature]),
    [['2026-12-02', false, 1, 'vide'], ['2026-12-03', false, null, 'vide'], ['2026-12-04', true, 1, null], ['2026-12-05', true, 595, null], ['2026-12-06', true, 1, null]]
  );
  assert.match(r.jours[0].message, /0 match dans nos 72 compétitions alors que le calendrier gardé en attend 3/);
  assert.equal(r.entrees.length, 119);
  assert.equal(sansFinished(r.entrees), 0);
  // Le mémo : une journée n'est lue qu'une fois par passe ; resultats365 voit la même lecture et son échec.
  const encore = await C.lireLesJourneesProches365(args);
  assert.equal(client.appels.jour.length, 5);
  assert.deepEqual(encore.failedDates, r.failedDates);
  assert.match((await ctx.jours365.get('2026-12-02')).enEchec, /§ 3\.6/);
  assert.equal((await C.lireJour365({ client, ctx, date: '2026-12-05' })).games, JOUR_05_12);
  assert.equal(client.appels.jour.length, 5);
  const lus = await C.matchs365DuJourDuMemo(ctx);
  assert.equal(lus('2026-12-02'), null);
  assert.equal(lus('2026-12-05'), JOUR_05_12);
  // Une réponse sans tableau « games » est une faute de forme, jamais une journée vide.
  const forme = await C.lireJour365({ client: fauxClient({ jours: () => null }), ctx: {}, date: '2026-12-09' });
  assert.deepEqual([forme.ok, forme.nature], [false, 'forme']);
  // Seuil : 2 attendus ne suffisent pas ; 3 oui ; un seul match des nôtres suffit à lever l'échec.
  assert.equal(C.journeeEnEchec365([], 2).enEchec, false);
  assert.equal(C.journeeEnEchec365([horsChamp(9, '2026-12-02T12:00:00+00:00')], 3).enEchec, true);
  assert.equal(C.journeeEnEchec365([match(9, '2026-12-02T12:00:00+00:00', LYON, MARSEILLE)], 30).enEchec, false);
  assert.deepEqual(Object.fromEntries(C.attendusDuCalendrier365(calendrierGarde)), { '2026-12-02': 3, '2026-12-06': 2 });
  await assert.rejects(C.lireLesJourneesProches365({ ...args, client: {} }), TypeError);
  await assert.rejects(C.lireLesJourneesProches365({ ...args, calendrierGarde: null }), TypeError);
});

test('le lointain : J+4 à J+45 une fois par jour avec videPermis ; une journée en échec relue 3 fois au plus, puis l’alerte ; le repère jamais bloqué', async () => {
  let passe = 1;
  const listes = (d) => {
    if (d === '2026-12-10') return erreur365('serveur', 'HTTP 503');
    if (d === '2026-12-12') return erreur365('ferme', 'client fermé (budget du jour)');
    if (d === '2026-12-15') return passe === 1 ? [horsChamp(15, '2026-12-15T12:00:00+00:00')] : [match(4940015, '2026-12-15T20:00:00+00:00', LYON, MARSEILLE)];
    return [];
  };
  const calendrierGarde = [1, 2, 3, 4].map((i) => entree('2026-12-15', `Club ${i}`, `Club ${i + 10}`));
  const lancer = async (maintenant, reperes) => {
    const client = fauxClient({ jours: listes });
    const r = await C.lireLesJourneesLointaines365({ client, calendrierGarde, derniere: '2026-12-03T08:00:00.000Z', reperes, maintenant, ctx: {}, lecteurs: LECTEURS });
    return { r, appels: client.appels.jour };
  };
  const p1 = await lancer('2026-12-03T10:00:00Z', {});
  assert.equal(p1.appels.length, 42);
  assert.ok(p1.appels.every(([, videPermis]) => videPermis === true));
  assert.equal(p1.r.reperes.fenetreLointaineLe, '2026-12-03');
  assert.deepEqual(p1.r.enEchec, ['2026-12-10', '2026-12-12', '2026-12-15']);
  const e1 = p1.r.reperes.echecsLointains;
  assert.deepEqual([e1['2026-12-10'].essais, e1['2026-12-10'].nature, e1['2026-12-10'].alerte], [1, 'serveur', false]);
  assert.deepEqual([e1['2026-12-12'].essais, e1['2026-12-12'].horsDeCause], [0, true]);
  assert.deepEqual([e1['2026-12-15'].essais, e1['2026-12-15'].nature], [1, 'vide']);
  assert.deepEqual(p1.r.alertes, []);
  assert.deepEqual(p1.r.entrees, []);

  passe = 2;
  const p2 = await lancer('2026-12-03T12:00:00Z', p1.r.reperes);
  assert.deepEqual(p2.appels, [['2026-12-10', true], ['2026-12-12', true], ['2026-12-15', true]]);
  assert.deepEqual(Object.keys(p2.r.reperes.echecsLointains).sort(), ['2026-12-10', '2026-12-12']);
  assert.equal(p2.r.reperes.echecsLointains['2026-12-10'].essais, 2);
  assert.equal(p2.r.reperes.fenetreLointaineLe, '2026-12-03');
  assert.deepEqual(p2.r.entrees.map((e) => [e.date, e.homeName, e.awayName, e.status]), [['2026-12-15', 'Lyon', 'Marseille', 'scheduled']]);

  passe = 3;
  const p3 = await lancer('2026-12-03T14:00:00Z', p2.r.reperes);
  assert.deepEqual(p3.appels.map(([d]) => d), ['2026-12-10', '2026-12-12']);
  assert.equal(p3.r.reperes.echecsLointains['2026-12-10'].essais, 3);
  assert.equal(p3.r.alertes.length, 1);
  assert.deepEqual({ ...p3.r.alertes[0], message: undefined }, { cle: 'controle365', sorte: 'absente-chez-365', jour: '2026-12-10', essais: 3, nature: 'serveur', message: undefined });
  assert.match(p3.r.alertes[0].message, /absente chez 365Scores/);

  passe = 4;
  const p4 = await lancer('2026-12-03T16:00:00Z', p3.r.reperes);
  assert.deepEqual(p4.appels.map(([d]) => d), ['2026-12-12']);
  assert.deepEqual(p4.r.alertes, []);
  assert.equal(p4.r.reperes.echecsLointains['2026-12-10'].alerte, true);

  // Le lendemain (jour de Paris) : la fenêtre entière est relue, les échecs de la veille oubliés.
  const lendemain = await lancer('2026-12-04T10:00:00Z', p4.r.reperes);
  assert.equal(lendemain.appels.length, 42);
  assert.equal(lendemain.r.reperes.fenetreLointaineLe, '2026-12-04');
  assert.equal(lendemain.r.reperes.echecsLointains['2026-12-10'].essais, 1);
});

test('la complétude (§ 3.6) : J−7 à J−1 par calendrier() avec attendus, report suivi, introuvable alerté, 20 appels au plus, une fois par jour', async () => {
  const G5 = match(4910005, '2026-12-04T19:00:00+00:00', MARSEILLE, LYON, ['Postponed', 'Post.', 4]);
  const G1 = match(4910001, '2026-12-05T19:00:00+00:00', LYON, MARSEILLE, ['Ended', 'Ended', 4], [2, 1]);
  const G2 = match(4910002, '2026-12-20T19:00:00+00:00', LORIENT, LYON);
  const calendrierGarde = [
    entree('2026-12-04', 'Marseille', 'Lyon'),
    entree('2026-12-05', 'Lyon', 'Marseille'),
    entree('2026-12-06', 'Lorient', 'Lyon'),
    entree('2026-12-07', 'Marseille', 'Lorient'),
    entree('2026-12-08', 'Lyon', 'Lorient'),
    entree('2026-12-05', 'Lyon', 'Marseille', { league: 'Ligue imaginaire' }),
    entree('2026-12-05', 'Reading', 'Lyon', { status: 'finished', homeGoals: 1, awayGoals: 0 }),
    entree('2026-12-11', 'Lyon', 'Reading')
  ];
  const resultats365 = { rencontres: { 4910008: { league: LIGUE, date: '2026-12-08', home: { nom: 'Lyon' }, away: { nom: 'Lorient' }, verdict: 'espn' } } };
  const base = { calendrierGarde, resultats365, reperes: {}, maintenant: '2026-12-10T10:00:00Z', lecteurs: LECTEURS };
  const client = fauxClient({ calendrier: () => [G5, G1, G2] });
  const r = await C.controleDeCompletude365({ ...base, client, ctx: {} });
  assert.deepEqual(client.appels.calendrier[0], [37, '2026-12-03', '2026-12-09', ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']]);
  assert.deepEqual(
    client.appels.calendrier.slice(1).map(([, de, a, attendus]) => [de, a, attendus.length]),
    [
      ['2026-12-10', '2026-12-23', 0],
      ['2026-12-24', '2027-01-06', 0],
      ['2027-01-07', '2027-01-20', 0],
      ['2027-01-21', '2027-02-03', 0],
      ['2027-02-04', '2027-02-17', 0],
      ['2027-02-18', '2027-03-03', 0],
      ['2027-03-04', '2027-03-17', 0],
      ['2027-03-18', '2027-03-31', 0],
      ['2027-04-01', '2027-04-06', 0]
    ]
  );
  assert.deepEqual([r.fait, r.raison, r.appels, r.requetes, r.reperes.completudeLe], [true, null, 10, 10, '2026-12-10']);
  assert.deepEqual(r.competitions, [{ league: LIGUE, ids365: [37], entrees: 4, lue: true, nature: null, message: null }]);
  assert.deepEqual(r.candidats.map((g) => g.id), [4910005, 4910001]);
  assert.deepEqual(r.entrees, [
    { date: '2026-12-04', league: LIGUE, homeName: 'Marseille', awayName: 'Lyon', status: 'postponed', homeGoals: null, awayGoals: null, round: null, source: '365scores' },
    { date: '2026-12-06', postponedTo: '2026-12-20', league: LIGUE, homeName: 'Lorient', awayName: 'Lyon', status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: '365scores' }
  ]);
  assert.deepEqual(r.introuvables, [{ date: '2026-12-07', league: LIGUE, homeName: 'Marseille', awayName: 'Lorient' }]);
  assert.deepEqual(r.alertes.map((a) => [a.cle, a.sorte, a.date, a.homeName]), [['controle365', 'absente-chez-365', '2026-12-07', 'Marseille']]);
  assert.deepEqual([r.nonVerifiees, r.avantDebut], [[], []]);

  // Budget : 3 appels → le report est retrouvé, l'introuvable reste « non vérifié » (aucune alerte).
  const court = await C.controleDeCompletude365({ ...base, client: fauxClient({ calendrier: () => [G5, G1, G2] }), ctx: {}, budget: 3 });
  assert.equal(court.appels, 3);
  assert.equal(court.entrees.length, 2);
  assert.deepEqual(court.nonVerifiees, [{ date: '2026-12-07', league: LIGUE, homeName: 'Marseille', awayName: 'Lorient', nature: 'recherche-incomplete' }]);
  assert.deepEqual([court.introuvables, court.alertes], [[], []]);
  assert.equal(C.COMPLETUDE_REQUETES_MAX, 20);

  // Déjà fait aujourd'hui (jour de Paris) : rien n'est lu.
  const deja = fauxClient({ calendrier: () => [G5, G1, G2] });
  const rien = await C.controleDeCompletude365({ ...base, reperes: { completudeLe: '2026-12-10' }, client: deja, ctx: {} });
  assert.deepEqual([rien.fait, deja.appels.calendrier.length], [false, 0]);

  // Client fermé : contrôle coupé, repère NON posé (repris à la passe suivante), rien d'alerté.
  const ferme = fauxClient({ calendrier: () => erreur365('ferme', 'client fermé') });
  const coupe = await C.controleDeCompletude365({ ...base, client: ferme, ctx: {} });
  assert.equal(ferme.appels.calendrier.length, 1);
  assert.match(coupe.raison, /coupé par le client \(ferme\)/);
  assert.equal(coupe.reperes.completudeLe, undefined);
  assert.deepEqual(coupe.nonVerifiees.map((x) => [x.date, x.nature]), [['2026-12-04', 'ferme'], ['2026-12-05', 'ferme'], ['2026-12-06', 'ferme'], ['2026-12-07', 'ferme']]);
  assert.deepEqual(coupe.alertes, []);

  // Une compétition à plusieurs identifiants 365Scores : attendus [] par identifiant, l'union vide est l'échec.
  const multi = COMPETITIONS_365.find((c) => c.ids365.length > 1);
  const vide = fauxClient({ calendrier: () => [] });
  const m = await C.controleDeCompletude365({ ...base, calendrierGarde: [entree('2026-12-08', 'Lyon', 'Marseille', { league: multi.league })], client: vide, ctx: {} });
  assert.deepEqual(vide.appels.calendrier.map(([id, , , attendus]) => [id, attendus]), multi.ids365.map((id) => [id, []]));
  assert.deepEqual(m.nonVerifiees.map((x) => x.nature), ['vide']);
});

test('la complétude avant le 30/11 : listée seulement (score 365Scores), jamais écrite ni candidate', async () => {
  const G8 = match(4910028, '2026-11-28T19:00:00+00:00', LYON, MARSEILLE, ['Ended', 'Ended', 4], [1, 0]);
  const G10 = match(4910031, '2026-12-01T19:00:00+00:00', LORIENT, LYON, ['Ended', 'Ended', 4], [0, 0]);
  const client = fauxClient({ calendrier: () => [G8, G10] });
  const r = await C.controleDeCompletude365({
    client,
    calendrierGarde: [entree('2026-11-28', 'Lyon', 'Marseille'), entree('2026-12-01', 'Lorient', 'Lyon')],
    resultats365: null,
    reperes: {},
    maintenant: '2026-12-03T10:00:00Z',
    ctx: {},
    lecteurs: LECTEURS
  });
  assert.deepEqual(client.appels.calendrier, [[37, '2026-11-26', '2026-12-02', ['2026-11-28', '2026-12-01']]]);
  assert.deepEqual(r.avantDebut, [
    { date: '2026-11-28', league: LIGUE, homeName: 'Lyon', awayName: 'Marseille', sorte: 'absente-avant-debut', trouve: { gameId: 4910028, jour: '2026-11-28', score: [1, 0], statut: 'Ended' } }
  ]);
  assert.deepEqual(r.candidats.map((g) => g.id), [4910031]);
  assert.deepEqual([r.entrees, r.introuvables, r.alertes], [[], [], []]);
  assert.equal(C.DEBUT_365, '2026-11-30');
});

test('l’écriture par merge-season-calendar.mjs, sur la copie d’un petit calendrier fabriqué (dossier temporaire) : création, report, déplacement ; tampon supprimé', async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-c2-ecriture-'));
  try {
    const fabrique = [
      { id: 'a', matchId: 'cal-2026-12-06-lorient-lyon', ...entree('2026-12-06', 'Lorient', 'Lyon') },
      { id: 'b', matchId: 'cal-2026-12-07-marseille-lorient', ...entree('2026-12-07', 'Marseille', 'Lorient') }
    ];
    const original = path.join(dossier, 'original.json');
    fs.writeFileSync(original, JSON.stringify(fabrique, null, 2));
    const copie = path.join(dossier, 'copie.json');
    fs.copyFileSync(original, copie);
    const avant = fs.readFileSync(original, 'utf8');
    const s = '365scores';
    const entrees = [
      { date: '2026-12-12', league: LIGUE, homeName: 'Lyon', awayName: 'Marseille', status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: s },
      { date: '2026-12-07', league: LIGUE, homeName: 'Marseille', awayName: 'Lorient', status: 'postponed', homeGoals: null, awayGoals: null, round: null, source: s },
      { date: '2026-12-06', postponedTo: '2026-12-20', league: LIGUE, homeName: 'Lorient', awayName: 'Lyon', status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: s },
      { date: '2026-12-01', league: LIGUE, homeName: 'Lyon', awayName: 'Lorient', status: 'finished', homeGoals: 2, awayGoals: 0, round: null, source: s }
    ];
    const r = await C.ecrireCalendrier365(entrees, { cheminCalendrier: copie, dossierTampon: dossier });
    assert.equal(r.mergeError, null);
    assert.deepEqual([r.envoyees, r.refusees], [3, 1]);
    assert.deepEqual(r.merge, { created: 1, updated: 0, unchanged: 0, skipped: 0, moved: 1, removed: 0, conflicts: 0, postponed: 1, total: 3 });
    const apres = JSON.parse(fs.readFileSync(copie, 'utf8'));
    assert.deepEqual(
      apres.map((e) => [e.date, e.homeName, e.awayName, e.status, e.source, e.postponedFrom ?? null]).sort(),
      [
        ['2026-12-07', 'Marseille', 'Lorient', 'postponed', s, null],
        ['2026-12-12', 'Lyon', 'Marseille', 'scheduled', s, null],
        ['2026-12-20', 'Lorient', 'Lyon', 'scheduled', s, '2026-12-06']
      ]
    );
    assert.equal(apres.filter((e) => e.status === 'finished').length, 0);
    assert.equal(fs.readFileSync(original, 'utf8'), avant, 'le calendrier fabriqué d’origine n’est jamais touché');
    assert.deepEqual(fs.readdirSync(dossier).sort(), ['copie.json', 'original.json'], 'aucun tampon laissé');
    // Relancée, la fusion ne change rien (et ne réécrit pas le fichier).
    const contenu = fs.readFileSync(copie, 'utf8');
    const encore = await C.ecrireCalendrier365(entrees, { cheminCalendrier: copie, dossierTampon: dossier });
    assert.deepEqual(encore.merge, { created: 0, updated: 0, unchanged: 3, skipped: 0, moved: 0, removed: 0, conflicts: 0, postponed: 0, total: 3 });
    assert.equal(fs.readFileSync(copie, 'utf8'), contenu);
    // Un calendrier illisible : le script refuse d'écrire, l'erreur est rendue, jamais levée.
    const illisible = path.join(dossier, 'illisible.json');
    fs.writeFileSync(illisible, 'pas du json');
    const ko = await C.ecrireCalendrier365(entrees, { cheminCalendrier: illisible, dossierTampon: dossier });
    assert.equal(ko.merge, null);
    assert.match(ko.mergeError, /illisible/);
    assert.equal(fs.readFileSync(illisible, 'utf8'), 'pas du json');
    assert.deepEqual(fs.readdirSync(dossier).sort(), ['copie.json', 'illisible.json', 'original.json']);
  } finally {
    fs.rmSync(dossier, { recursive: true, force: true });
  }
});
