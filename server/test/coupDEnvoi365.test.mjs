/**
 * coupDEnvoi365.test.mjs — réparation du 29/12/2026 : l'analyse IA d'avant coup d'envoi d'un match du calendrier prend
 * son heure dans la liste du jour 365Scores que la passe lit déjà (FotMob est fermé aux programmes depuis le 01/12/2026 ;
 * depuis le 05/12, plus aucune analyse « coup d'envoi » d'un match du calendrier).
 *   H1 le module des heures (heuresDuCoupDEnvoi365.js) : la clé (compétition, jour, domicile, extérieur), l'heure
 *      ambiguë, la journée relue, la lecture de plus de 7 h qui ne sert plus, l'oubli des vieilles journées ; module
 *      pur (aucun import) ;
 *   H2 la lecture des journées proches retient l'heure des matchs « scheduled » (pas des reportés, ni des finis), sous le
 *      jour et les noms que l'étape envoie à la fusion du calendrier — lus sur le match que rend le vrai adaptateur ; une
 *      journée en échec garde sa dernière lecture, 7 h au plus ; les entrées et le bilan de l'étape inchangés ;
 *   H3 une faute dans la retenue ne touche jamais l'étape (témoin : sans le « catch », la lecture lève) ;
 *   H4 la vraie passe d'avant coup d'envoi, FotMob FERMÉ, Claude simulé (aides/script-coup-d-envoi-365.mjs) ; le témoin
 *      (le déclencheur d'avant, remis dans la copie) n'analyse aucun match du calendrier ; l'identifiant FotMob null est
 *      tenu par H5 ;
 *   H5 le texte du déclencheur : un seul appel, dans matchsAvecCoupDEnvoi, après la recherche FotMob gardée ;
 *   H6 la retenue rend la main au serveur tous les 20 matchs (témoin : la traduction de l'étape, d'un seul tenant).
 * Aucun réseau, aucune donnée réelle, aucun fichier du dépôt écrit.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as C from '../src/data/sources365/calendrier365.js';
import * as H365 from '../src/data/sources365/heuresDuCoupDEnvoi365.js';
import { adaptSeasonCalendarMatch } from '../src/data/adapters/seasonCalendarAdapter.js';
import { preparerCopie, executer, SERVEUR } from './aides/isolement.mjs';

globalThis.fetch = async () => {
  throw new Error('coupDEnvoi365.test : aucun réseau');
};

const MODULE = new URL('../src/data/sources365/calendrier365.js', import.meta.url);
const HEURES = new URL('../src/data/sources365/heuresDuCoupDEnvoi365.js', import.meta.url);
const DECLENCHEUR = path.join(SERVEUR, 'src', 'core', 'ai', 'autoMatchAiTrigger.js');
const SCRIPT = path.join(SERVEUR, 'test', 'aides', 'script-coup-d-envoi-365.mjs');
const FIXTURES = new URL('../data/fixtures/365/', import.meta.url);
const JOUR_05_12 = JSON.parse(fs.readFileSync(new URL('client/jour-2026-12-05-utc.json', FIXTURES), 'utf8')).games;

const LECTEURS = Object.freeze({ nomLePlusRecent: () => null, clubsDeLaCompetition: () => [], rangeesVoisines: () => 0 });
const ctxId = (sur = {}) => ({ lecteurs: LECTEURS, calendrierGarde: [], matchs365DuJour: () => [], ...sur });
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
const REPORTE = ['Postponed', 'Post.', 4];
const FINI = ['Ended', 'Ended', 4];
/** Un match hors de nos 72 compétitions. */
const horsChamp = (id, startTime) => match(id, startTime, [900001, 'Ailleurs FC'], [900002, 'Nulle Part'], undefined, undefined, 999999);

/** Un faux client365 : jour() comme le vrai (liste vide = erreur « vide » sans videPermis). */
function fauxClient(jours) {
  const appels = [];
  return {
    appels,
    async jour(date, { videPermis = false } = {}) {
      appels.push(date);
      const r = jours(date);
      if (r instanceof Error) throw r;
      if (!r?.length && !videPermis) throw Object.assign(new Error(`liste du ${date} vide`), { name: 'Erreur365', nature: 'vide', requetes: 1 });
      return { date, games: r ?? [], requetes: 1 };
    },
    async calendrier() {
      throw new Error('calendrier() non attendu');
    }
  };
}
const ARGS = { calendrierGarde: [], derniere: '2026-12-03T08:00:00.000Z', reperes: {}, maintenant: '2026-12-03T10:00:00Z', lecteurs: LECTEURS };
const lire = (lecteur, jours, sur = {}) => lecteur.lireLesJourneesProches365({ ...ARGS, ...sur, client: fauxClient(jours), ctx: {} });
/** Le match du calendrier tel que le rend le vrai adaptateur, pour une entrée. */
const adapte = (e) => adaptSeasonCalendarMatch(e, 1000);
const heureDe = (e, quand = ARGS.maintenant) => H365.heureDuCoupDEnvoi365(adapte(e), quand);

// Les listes du scénario H2 : le 04/12, Lyon – Marseille à 19 h, Lorient – Lyon reporté, Marseille – Lorient fini ;
// le 05/12, la vraie liste du relevé (595 matchs) ; le 06/12, un match à 12 h ; les 02 et 03/12, en échec.
const L04 = [
  match(4930004, '2026-12-04T19:00:00+00:00', LYON, MARSEILLE),
  match(4930005, '2026-12-04T19:00:00+00:00', LORIENT, LYON, REPORTE),
  match(4930006, '2026-12-04T15:00:00+00:00', MARSEILLE, LORIENT, FINI, [2, 0])
];
const L06 = [match(4930007, '2026-12-06T12:00:00+00:00', LORIENT, MARSEILLE)];
const LISTES = { '2026-12-04': L04, '2026-12-05': JOUR_05_12, '2026-12-06': L06 };

// ------------------------------------------------------------------ H1. le module des heures

test('H1 — le module des heures : clé (compétition, jour, domicile, extérieur), heure ambiguë, journée relue, lecture de plus de 7 h ignorée, vieilles journées oubliées ; aucun import', () => {
  H365.oublierLesHeures365();
  const h = (league, date, homeName, awayName, kickoff) => ({ league, date, homeName, awayName, kickoff });
  const T = Date.parse('2026-12-29T19:45:00Z');
  const m = (league, date, home, away) => ({ league, home, away, commenceTime: `${date}T12:00:00Z` });
  // L'heure de la question : 15 h 30, quand toutes les lectures ci-dessous (12 h et 15 h) ont moins de 7 h.
  const heure = (x, quand = '2026-12-29T15:30:00Z') => H365.heureDuCoupDEnvoi365(x, quand);
  H365.retenirLesHeures365(
    [
      { date: '2026-12-29', heures: [h('EPL', '2026-12-29', 'Arsenal', 'Chelsea', T), h('EPL', '2026-12-29', 'Fulham', 'Brentford', T + 1), h('EPL', '2026-12-29', 'Fulham', 'Brentford', T + 2), h('EPL', '2026-12-29', 'Leeds', 'Wolves', T), h('EPL', '2026-12-29', 'Leeds', 'Wolves', T)] },
      { date: '2026-12-30', heures: [h('EPL', '2026-12-30', 'Everton', 'Burnley', T + 9), h('EPL', '2026-12-29', 'Arsenal', 'Chelsea', T + 5), h('EPL', '2026-12-30', 'Spurs', 'Leeds', NaN), { league: 'EPL', date: '2026-12-30', homeName: '', awayName: 'X', kickoff: T }] }
    ],
    '2026-12-29T12:00:00Z'
  );
  assert.deepEqual(H365.journeesRetenues365(), ['2026-12-29', '2026-12-30']);
  // Deux heures pour la même clé d'une journée à l'autre (Arsenal – Chelsea, T et T + 5) : aucune heure.
  assert.equal(heure(m('EPL', '2026-12-29', 'Arsenal', 'Chelsea')), null);
  // Deux heures dans la même journée : aucune ; deux fois la même : celle-là.
  assert.equal(heure(m('EPL', '2026-12-29', 'Fulham', 'Brentford')), null);
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves')), T);
  assert.equal(heure(m('EPL', '2026-12-30', 'Everton', 'Burnley')), T + 9);
  // La clé entière : autre compétition, autre jour, domicile et extérieur inversés, autre nom : rien.
  assert.equal(heure(m('FA Cup - England', '2026-12-30', 'Everton', 'Burnley')), null);
  assert.equal(heure(m('EPL', '2026-12-31', 'Everton', 'Burnley')), null);
  assert.equal(heure(m('EPL', '2026-12-30', 'Burnley', 'Everton')), null);
  assert.equal(heure(m('EPL', '2026-12-30', 'Everton FC', 'Burnley')), null);
  // Une heure illisible, un nom vide : rien de retenu ; un match sans jour lisible : null.
  assert.equal(heure(m('EPL', '2026-12-30', 'Spurs', 'Leeds')), null);
  assert.equal(heure({ league: 'EPL', home: 'Everton', away: 'Burnley', commenceTime: null }), null);
  assert.equal(heure(null), null);
  // La même journée relue remplace l'ancienne (Everton – Burnley disparu, Leeds – Wolves à une autre heure).
  H365.retenirLesHeures365([{ date: '2026-12-30', heures: [h('EPL', '2026-12-29', 'Leeds', 'Wolves', T + 60_000)] }], '2026-12-29T15:00:00Z');
  assert.equal(heure(m('EPL', '2026-12-30', 'Everton', 'Burnley')), null);
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves')), null, 'T (le 29) et T + 1 min (la liste du 30) : ambiguë');
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves'), '2026-12-29T19:30:00Z'), T + 60_000, 'à 19 h 30, le 29 (lu à 12 h) ne compte plus : la lecture du 30 (15 h) seule');
  H365.retenirLesHeures365([{ date: '2026-12-30', heures: [] }], '2026-12-29T15:00:00Z');
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves')), T);
  // Une lecture de plus de 7 h ne sert plus : le 29, lu à 12 h, sert à 19 h tout juste, plus à 19 h 00 min 01 s ; une
  // question sans heure lisible : null.
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves'), '2026-12-29T19:00:00Z'), T, 'lu à 12 h, demandé à 19 h : 7 h tout juste');
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves'), '2026-12-29T19:00:01Z'), null, 'lu à 12 h, demandé à 19 h 00 min 01 s : trop vieux');
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves'), 'pas une heure'), null);
  // Une heure illisible : rien d'oublié ; puis les journées de plus d'un jour avant la passe, oubliées.
  H365.retenirLesHeures365([], 'pas une heure');
  assert.deepEqual(H365.journeesRetenues365(), ['2026-12-29', '2026-12-30']);
  H365.retenirLesHeures365([], Date.parse('2026-12-30T23:59:00Z'));
  assert.deepEqual(H365.journeesRetenues365(), ['2026-12-29', '2026-12-30']);
  H365.retenirLesHeures365([], Date.parse('2026-12-31T00:01:00Z'));
  assert.deepEqual(H365.journeesRetenues365(), ['2026-12-30']);
  assert.equal(heure(m('EPL', '2026-12-29', 'Leeds', 'Wolves')), null);
  H365.oublierLesHeures365();
  assert.deepEqual(H365.journeesRetenues365(), []);
  // Module pur : aucun import, aucun require, aucun réseau ni fichier.
  const texte = fs.readFileSync(HEURES, 'utf8');
  assert.doesNotMatch(texte, /^\s*import\s/m);
  assert.doesNotMatch(texte, /\brequire\s*\(|\bimport\s*\(|\bfetch\s*\(|node:/);
});

// ------------------------------------------------------------------ H2. la lecture des journées proches

test('H2 — la lecture des journées proches retient l’heure des matchs « scheduled », sous le jour et les noms du calendrier ; une journée en échec garde sa lecture (7 h au plus) ; entrées et bilan inchangés', async () => {
  H365.oublierLesHeures365();
  const r = await lire(C, (d) => LISTES[d] ?? []);
  assert.deepEqual(r.failedDates, ['2026-12-02', '2026-12-03']);
  assert.deepEqual(H365.journeesRetenues365(), ['2026-12-04', '2026-12-05', '2026-12-06'], 'les seules journées lues sans faute');
  // Les entrées de l'étape : exactement celles des listes lues sans faute (rien d'ajouté, rien d'ôté).
  const attendu = C.entreesDuCalendrier365([...L04, ...JOUR_05_12, ...L06], ctxId({ matchs365DuJour: (d) => LISTES[d] ?? null }));
  assert.deepEqual(r.entrees, attendu.entrees);
  assert.deepEqual(r.bilan, attendu.bilan);
  // Lyon – Marseille : son heure, lue sur le match que rend le vrai adaptateur (midi UTC, l'identifiant cal-…).
  const lm = r.entrees.find((e) => e.date === '2026-12-04' && e.status === 'scheduled');
  assert.ok(lm, 'Lyon – Marseille au calendrier');
  assert.match(adapte(lm).matchId, /^cal-2026-12-04-/);
  assert.equal(adapte(lm).commenceTime, '2026-12-04T12:00:00Z');
  assert.equal(heureDe(lm), Date.parse('2026-12-04T19:00:00Z'));
  // Le reporté entre au calendrier (postponed) mais n'a pas d'heure ; le fini n'entre pas.
  const reporte = r.entrees.find((e) => e.date === '2026-12-04' && e.status === 'postponed');
  assert.ok(reporte, 'Lorient – Lyon reporté au calendrier');
  assert.equal(heureDe(reporte), null);
  // Chaque match « scheduled » des trois journées a une heure, de son jour UTC.
  const programmes = r.entrees.filter((e) => e.status === 'scheduled');
  assert.ok(programmes.length > 50, `${programmes.length} matchs programmés`);
  for (const e of programmes) {
    const t = heureDe(e);
    assert.ok(Number.isFinite(t), `${e.date} ${e.homeName} – ${e.awayName} : une heure`);
    assert.equal(new Date(t).toISOString().slice(0, 10), e.date, `${e.homeName} – ${e.awayName} : l’heure de son jour`);
  }
  // Nouvelle passe : le 04/12 en panne (il garde sa lecture), le 06/12 relu avec un autre match (l'ancien oublié).
  const ancien06 = r.entrees.filter((e) => e.date === '2026-12-06');
  assert.equal(ancien06.length, 1);
  const r2 = await lire(C, (d) => (d === '2026-12-04' ? Object.assign(new Error('panne'), { nature: 'reseau' }) : d === '2026-12-06' ? [match(4930008, '2026-12-06T18:00:00+00:00', LYON, LORIENT)] : LISTES[d] ?? []), { maintenant: '2026-12-03T13:00:00Z' });
  assert.ok(r2.failedDates.includes('2026-12-04'));
  assert.equal(heureDe(lm), Date.parse('2026-12-04T19:00:00Z'), 'le 04/12 garde sa dernière lecture');
  assert.equal(heureDe(ancien06[0]), null, 'le 06/12 relu : l’ancien match oublié');
  const nouveau06 = r2.entrees.filter((e) => e.date === '2026-12-06');
  assert.equal(nouveau06.length, 1);
  assert.equal(heureDe(nouveau06[0]), Date.parse('2026-12-06T18:00:00Z'));
  // … 7 h au plus : cette passe tourne à 13 h ; à 17 h 00 min 01 s, la lecture de 10 h du 04/12 ne sert plus, celle du
  // 06/12, relue à 13 h, sert encore.
  assert.equal(heureDe(lm, '2026-12-03T17:00:01Z'), null, 'le 04/12 en panne : sa lecture de plus de 7 h ne sert plus');
  assert.equal(heureDe(nouveau06[0], '2026-12-03T17:00:01Z'), Date.parse('2026-12-06T18:00:00Z'), 'le 06/12 relu à 13 h : il sert');
  // Troisième passe : le 04/12 lu mais en échec (§ 3.6 : aucun des nôtres, le calendrier gardé en attend 3) : il garde
  // aussi sa lecture (une liste incomplète ne remplace pas les heures d'une liste complète).
  const garde = [1, 2, 3].map((i) => ({ date: '2026-12-04', league: lm.league, homeName: `Domicile ${i}`, awayName: `Extérieur ${i}`, status: 'scheduled' }));
  const r3 = await lire(C, (d) => (d === '2026-12-04' ? [horsChamp(1, '2026-12-04T12:00:00+00:00')] : LISTES[d] ?? []), { calendrierGarde: garde });
  assert.deepEqual(r3.jours.filter((j) => j.date === '2026-12-04').map((j) => [j.ok, j.nature]), [[false, 'vide']], 'le 04/12 en échec § 3.6');
  assert.equal(heureDe(lm), Date.parse('2026-12-04T19:00:00Z'), 'le 04/12 en échec § 3.6 garde sa dernière lecture');
  H365.oublierLesHeures365();
});

// ------------------------------------------------------------------ H3. une faute dans la retenue ne touche jamais l'étape

/** calendrier365.js modifié (les imports relatifs pointés sur les vrais modules : le même module des heures). */
async function calendrierModifie(remplacements) {
  let source = fs.readFileSync(MODULE, 'utf8');
  for (const [avant, apres] of remplacements) {
    assert.equal(source.split(avant).length - 1, 1, `une seule fois : ${avant.slice(0, 60)}`);
    source = source.replace(avant, () => apres);
  }
  source = source
    .replace(/(from\s+|import\()(['"])(\.{1,2}\/[^'"]+)\2/g, (_, a, q, chemin) => `${a}${q}${new URL(chemin, MODULE).href}${q}`)
    .replaceAll('import.meta.url', JSON.stringify(MODULE.href));
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}

test('H3 — une faute dans la retenue des heures ne touche jamais l’étape ; témoin : sans le « catch », la lecture lève', async () => {
  const RETENUE = '    retenirLesHeures365(journees, maintenant);';
  const PANNE = "    throw new Error('panne de la retenue');";
  H365.oublierLesHeures365();
  const normal = await lire(C, (d) => LISTES[d] ?? []);
  H365.oublierLesHeures365();
  const enPanne = await calendrierModifie([[RETENUE, PANNE]]);
  const r = await lire(enPanne, (d) => LISTES[d] ?? []);
  assert.deepEqual(r, normal, 'la même réponse de l’étape');
  assert.deepEqual(H365.journeesRetenues365(), [], 'rien de retenu');
  const temoin = await calendrierModifie([[RETENUE, PANNE], ["  } catch {\n    // jamais l'étape\n  }", '  } finally {\n    // témoin\n  }']]);
  await assert.rejects(lire(temoin, (d) => LISTES[d] ?? []), /panne de la retenue/);
});

// ------------------------------------------------------------------ H6. la retenue rend la main au serveur

test('H6 — la retenue rend la main au serveur tous les 20 matchs ; témoin : la traduction de l’étape lit les mêmes matchs d’un seul tenant', async () => {
  H365.oublierLesHeures365();
  const N = 100;
  const liste = Array.from({ length: N }, (_, i) => match(4950000 + i, `2026-12-04T${String(8 + (i % 12)).padStart(2, '0')}:00:00+00:00`, LYON, MARSEILLE));
  // Les tours du serveur : un setImmediate qui se relance ; chaque lecture du magasin note le tour où elle tombe.
  let tour = 0;
  let enMarche = true;
  const tic = () => {
    if (!enMarche) return;
    tour += 1;
    setImmediate(tic);
  };
  const tours = [];
  const lecteurs = Object.freeze({ ...LECTEURS, nomLePlusRecent: () => (tours.push(tour), null) });
  setImmediate(tic);
  try {
    await lire(C, (d) => (d === '2026-12-04' ? liste : []), { lecteurs });
  } finally {
    enMarche = false;
  }
  // Les suites de lectures faites sans qu'un tour du serveur passe (2 lectures par match : ses deux clubs).
  const suites = [];
  for (const [i, t] of tours.entries()) {
    if (i > 0 && t === tours[i - 1]) suites[suites.length - 1] += 1;
    else suites.push(1);
  }
  const plusLongue = Math.max(...suites);
  const apres = suites.slice(suites.indexOf(plusLongue) + 1);
  assert.ok(plusLongue >= 2 * N, `témoin : la traduction de l’étape tient le serveur pour les ${N} matchs (${suites.join(', ')})`);
  assert.ok(apres.reduce((a, b) => a + b, 0) >= 2 * (N - 20), `la retenue relit chaque match : ${apres.join(', ')}`);
  assert.ok(apres.every((n) => n <= 2 * 20), `jamais plus de 20 matchs d’affilée : ${apres.join(', ')}`);
  assert.ok(H365.journeesRetenues365().includes('2026-12-04'));
  H365.oublierLesHeures365();
});

// ------------------------------------------------------------------ H4. la vraie passe d'avant coup d'envoi

const BLOC = [
  '    if (!f) {',
  '      const kickoff365 = heureDuCoupDEnvoi365(m, maintenant);',
  '      if (kickoff365 !== null) resultat.push({ m: { ...m, commenceTime: new Date(kickoff365).toISOString() }, kickoff: kickoff365, fotmobMatchId: null });',
  '      continue;',
  '    }',
  ''
].join('\n');

// Après DEBUT_365 (calendrier365.js, le 30/11/2026) : avant, la lecture des journées proches ne lit aucune journée.
const MAINTENANT_365 = '2026-12-15T12:00:00.000Z';

function passeDansUneCopie({ temoin = false } = {}) {
  const copie = preparerCopie({});
  try {
    if (temoin) {
      const f = path.join(copie.serveur, 'src', 'core', 'ai', 'autoMatchAiTrigger.js');
      const t = fs.readFileSync(f, 'utf8');
      assert.equal(t.split(BLOC).length - 1, 1, 'le bloc de la réparation, une fois, dans la copie');
      fs.writeFileSync(f, t.replace(BLOC, () => '    if (!f) continue;\n'));
    }
    const r = executer(copie, SCRIPT, {
      maintenant: MAINTENANT_365,
      timeout: 240_000,
      // Un exécutable Claude qui n'existe pas (dans la copie), l'actualisation coupée : même lancé depuis le dépôt.
      env: { CLAUDE_CODE_BIN: path.join(copie.dossier, 'pas-de-claude-ici.exe'), MATCH_STATS_AUTO_REFRESH: 'false' }
    });
    assert.equal(r.code, 0, ['script-coup-d-envoi-365.mjs a échoué', r.erreurs.slice(-3000), r.sortie.slice(-1500)].join(' | '));
    assert.equal(r.reseau, false, ['un appel réseau a été tenté', r.erreurs.slice(-1500)].join(' | '));
    assert.ok(r.json?.ok, `sortie illisible : ${r.sortie.slice(-500)}`);
    return r.json;
  } finally {
    copie.nettoyer();
  }
}

test('H4 — la vraie passe d’avant coup d’envoi, FotMob fermé, Claude simulé : un match du calendrier analysé à SON heure (365Scores) ; témoin : le déclencheur d’avant n’en analyse aucun (l’identifiant FotMob null : tenu par H5)', () => {
  const s = passeDansUneCopie();
  assert.equal(s.fotmobOuvert, false, 'FotMob fermé, comme en service');
  // P1 : deux matchs programmés et retenus à leur heure ; le fini n'entre pas au calendrier.
  assert.equal(s.P1.entrees.length, 2, JSON.stringify(s.P1));
  assert.deepEqual(s.P1.entrees.map((e) => e[4]), ['scheduled', 'scheduled']);
  const [[idLM, heureLM], [idLL, heureLL]] = s.P1.heures;
  assert.match(idLM, /^cal-/);
  assert.match(idLL, /^cal-/);
  assert.ok(heureLM && heureLL, `heures retenues : ${JSON.stringify(s.P1.heures)}`);
  assert.equal(Date.parse(heureLL) - Date.parse(heureLM), (3 * 60 - 40) * 60_000);
  // K0 : heures oubliées (serveur relancé avant sa première passe) : aucun match du calendrier candidat, comme avant.
  assert.deepEqual([s.K0.bilan.candidates, s.K0.bilan.ok, s.K0.bilan.nonConfigure], [0, 0, false], JSON.stringify(s.K0.bilan));
  assert.deepEqual(s.K0.appels, []);
  assert.deepEqual(Object.values(s.K0.analyses), [null, null]);
  // K1 (T0) : Lyon – Marseille (40 min avant) candidat, en attente de composition (FotMob fermé : aucune) ; Lorient – Lyon non.
  assert.ok(s.P2.journees.length >= 1 && s.P2.entrees === 2);
  assert.deepEqual([s.K1.bilan.candidates, s.K1.bilan.enAttente, s.K1.bilan.ok, s.K1.bilan.failed], [1, 1, 0, 0], JSON.stringify(s.K1.bilan));
  assert.deepEqual(s.K1.appels, []);
  // K2 (+ 15 min) : Lyon – Marseille (25 min avant) analysé une fois, à son heure (pas midi), sans identifiant FotMob.
  assert.deepEqual([s.K2.bilan.candidates, s.K2.bilan.ok, s.K2.bilan.failed], [1, 1, 0], JSON.stringify(s.K2.bilan));
  assert.deepEqual(s.K2.appels, [{ type: 'coup-d-envoi' }]);
  const a = s.K2.analyses[idLM];
  assert.equal(a?.timing, 'coup-d-envoi', JSON.stringify(a));
  assert.equal(Date.parse(a.commenceTime), Date.parse(heureLM), 'l’analyse porte la vraie heure');
  assert.equal(s.K2.analyses[idLL], null);
  // K3 (+ 20 min) : rien de refait.
  assert.deepEqual([s.K3.bilan.candidates, s.K3.bilan.ok], [0, 0], JSON.stringify(s.K3.bilan));
  assert.deepEqual(s.K3.appels, []);
  // K4 (+ 2 h 35) : Lorient – Lyon (25 min avant) analysé ; Lyon – Marseille, commencé, pas refait.
  assert.deepEqual([s.K4.bilan.candidates, s.K4.bilan.ok, s.K4.bilan.failed], [1, 1, 0], JSON.stringify(s.K4.bilan));
  assert.deepEqual(s.K4.appels, [{ type: 'coup-d-envoi' }]);
  assert.equal(s.K4.analyses[idLL]?.timing, 'coup-d-envoi');
  assert.equal(Date.parse(s.K4.analyses[idLL].commenceTime), Date.parse(heureLL));
  // Le témoin : le déclencheur d'avant (bloc remis à « if (!f) continue; »), les mêmes heures retenues : aucun candidat.
  const t = passeDansUneCopie({ temoin: true });
  assert.ok(t.P1.heures.every(([, h]) => h), 'le témoin a les mêmes heures retenues');
  const PASSES = ['K0', 'K1', 'K2', 'K3', 'K4'];
  assert.deepEqual(PASSES.map((k) => [t[k].bilan.candidates, t[k].bilan.ok]), PASSES.map(() => [0, 0]), 'le témoin ne voit aucun match du calendrier');
  assert.deepEqual(PASSES.flatMap((k) => t[k].appels), []);
});

// ------------------------------------------------------------------ H5. le texte du déclencheur

test('H5 — le déclencheur : un import et un seul appel de heureDuCoupDEnvoi365, dans matchsAvecCoupDEnvoi, après la recherche FotMob gardée', () => {
  const src = fs.readFileSync(DECLENCHEUR, 'utf8');
  assert.equal(src.split("import { heureDuCoupDEnvoi365 } from '../../data/sources365/heuresDuCoupDEnvoi365.js';").length - 1, 1);
  assert.equal(src.split('heureDuCoupDEnvoi365(').length - 1, 1, 'un seul appel');
  const debut = src.indexOf('async function matchsAvecCoupDEnvoi(');
  const fin = src.indexOf('async function matchsAuCoupDEnvoi(');
  assert.ok(debut > 0 && fin > debut);
  const corps = src.slice(debut, fin);
  assert.equal(corps.split(BLOC).length - 1, 1, 'le bloc de la réparation, une fois');
  const recherche = corps.indexOf('teamNamesLikelyMatch(x.awayName, m.away));');
  const bloc = corps.indexOf(BLOC);
  const fotmob = corps.indexOf('const kickoff = Date.parse(f.kickoff);');
  assert.ok(recherche > 0 && bloc > recherche && fotmob > bloc, 'après la recherche FotMob, avant le chemin FotMob gardé');
  assert.ok(corps.includes("resultat.push({ m: { ...m, commenceTime: new Date(kickoff).toISOString() }, kickoff, fotmobMatchId: f.matchId });"), 'le chemin FotMob gardé');
  assert.ok(corps.includes('.catch(() => [])'), 'la liste FotMob toujours lue (fermée : vide, sans requête)');
});
