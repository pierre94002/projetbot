// Étape S2 du branchement 365Scores (02/12/2026) : essais de meta365.js, le contrat de `meta`.
// Les règles gelées (FOTMOB_LEAGUES, leagueKeyMatches, countsForTable, HORS_QUALIFICATION) sont lues comme TEXTE
// dans le code de la piste, jamais importées : fotMobProvider.js et matchStatsRead.js chargent le réseau et la base.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { meta365, cle365, TABLE_META365 } from '../src/data/sources365/meta365.js';

const lire = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const prov = lire('src/data/providers/fotMobProvider.js');
const iL = prov.indexOf('export const FOTMOB_LEAGUES = {');
const FOTMOB_LEAGUES = new Function(`return (${prov.slice(iL + 'export const FOTMOB_LEAGUES = '.length, prov.indexOf('\n};', iL) + 2)})`)();
const iX = prov.indexOf('const EXCLUDED_LEAGUE_KEY = ');
const EXCLUDED = new Function(`return ${prov.slice(iX + 'const EXCLUDED_LEAGUE_KEY = '.length, prov.indexOf(';\n', iX))}`)();
const leagueKeyMatches = (m, k) => Boolean(m && k) && !EXCLUDED.test(k) && (m instanceof RegExp ? m.test(k) : m === k);

const lecture = lire('src/data/db/matchStatsRead.js');
const iC = lecture.indexOf('export function countsForTable(meta) {');
const countsForTable = new Function(`${lecture.slice(iC + 'export '.length, lecture.indexOf('\n}\n', iC) + 2)}\nreturn countsForTable;`)();
const iH = lecture.indexOf('const HORS_QUALIFICATION = ');
const SQL_HQ = lecture.slice(iH, lecture.indexOf('\n', iH));
// Le filtre SQL rejoué en JS (LIKE ignore la casse ASCII dans SQLite).
const horsQualif = (k) => {
  const s = String(k ?? '').toLowerCase();
  return !(s.endsWith(' qualification') && !s.startsWith('int|copa '));
};

const echantillon = JSON.parse(lire('data/fixtures/365/meta/echantillon.json'));

function juger(p) {
  const m = meta365(p, p.ligue);
  const f = p.fotmob;
  const t365 = { leagueKey: m.leagueKey, round: m.round, reason: f.reason };
  return {
    m,
    motif: leagueKeyMatches(FOTMOB_LEAGUES[p.ligue], m.leagueKey),
    compte: countsForTable(t365) === countsForTable(f),
    qualif: horsQualif(m.leagueKey) === horsQualif(f.leagueKey)
  };
}

// Les 2 écarts connus : des coupes, où FotMob écrivait lui-même le même tour de deux façons (« 1 » / « 1st Round »,
// « 1 » / « 1/4 »). Aucun classement n'en dépend.
const ecartConnu = (p) => (p.ligue === 'Copa del Rey - Spain' || p.ligue === 'FA Cup - England') && /1st Round/.test(p.competitionDisplayName);

test('S2-0 les règles gelées sont bien lues (sinon tout le reste ne prouve rien)', () => {
  assert.equal(typeof countsForTable, 'function');
  assert.ok(Object.keys(FOTMOB_LEAGUES).length >= 70, 'FOTMOB_LEAGUES lu en entier');
  assert.ok(SQL_HQ.includes("LIKE '% Qualification'") && SQL_HQ.includes("NOT LIKE 'INT|Copa %'"), `HORS_QUALIFICATION a changé : ${SQL_HQ}`);
  assert.equal(countsForTable({ leagueKey: 'ENG|Premier League', round: '12' }), true);
  assert.equal(countsForTable({ leagueKey: 'ENG|EFL Cup', round: '1/8' }), false);
  assert.ok(echantillon.length > 1900, `échantillon : ${echantillon.length}`);
});

test('S2-1 les trois indicateurs, paire par paire : seuls les 2 écarts connus, en coupe', () => {
  const rates = [];
  for (const p of echantillon) {
    const j = juger(p);
    if (!j.motif || !j.compte || !j.qualif) rates.push({ p, j });
  }
  const inattendus = rates.filter(({ p }) => !ecartConnu(p));
  assert.deepEqual(inattendus.map(({ p, j }) => `${p.date} ${p.ligue} ${p.competitionDisplayName} : FotMob ${p.fotmob.leagueKey} / ${p.fotmob.round} ; 365 ${j.m.leagueKey} / ${j.m.round}`), []);
  assert.equal(rates.length, 2, 'les 2 écarts connus sont toujours là (sinon la table ou l\'échantillon a changé)');
  assert.ok(rates.every(({ j }) => j.motif && j.qualif), 'les écarts connus ne touchent que countsForTable');
});

test('S2-2 novembre 2026 : 100 % sur les trois indicateurs (1 435 paires)', () => {
  const nov = echantillon.filter((p) => p.date >= '2026-11-01' && p.date <= '2026-11-30');
  assert.equal(nov.length, 1435);
  const rates = nov.filter((p) => { const j = juger(p); return !j.motif || !j.compte || !j.qualif; });
  assert.deepEqual(rates.map((p) => `${p.ligue} ${p.competitionDisplayName}`), []);
});

test('S2-3 témoins nommés : groupes, barrages, phases finales, numérotation', () => {
  const t = (game, ligue) => meta365(game, ligue);
  // Finlande : le groupe change la compétition.
  assert.deepEqual(t({ competitionDisplayName: 'Veikkausliiga', roundNum: 2, groupNum: 1 }, 'Veikkausliiga - Finland').leagueKey, 'FIN|Veikkausliiga Championship Group');
  assert.deepEqual(t({ competitionDisplayName: 'Veikkausliiga', roundNum: 2, groupNum: 2 }, 'Veikkausliiga - Finland').leagueKey, 'FIN|Veikkausliiga Relegation Group');
  assert.deepEqual(t({ competitionDisplayName: 'Veikkausliiga', roundNum: 2 }, 'Veikkausliiga - Finland').leagueKey, 'FIN|Veikkausliiga');
  // Copa Chile : le groupe donne la lettre.
  assert.deepEqual(t({ competitionDisplayName: 'Chilean Cup', roundNum: 1, groupNum: 3 }, 'Copa Chile'), { leagueKey: 'CHI|Cup Grp. C', round: '1', inconnu: null, ambigu: false });
  // Belgique : la poule de relégation compte ; le barrage final est une qualification.
  const poule = t({ competitionDisplayName: 'Jupiler Pro League - Playoffs - Relegation Playoffs', roundNum: 3 }, 'Belgium First Div');
  assert.deepEqual([poule.leagueKey, poule.round, countsForTable(poule)], ['BEL|Belgian Pro League Playoff Relegation Group', '3', true]);
  const barrage = t({ competitionDisplayName: 'Jupiler Pro League - Playoffs - Relegation Playoffs' }, 'Belgium First Div');
  assert.deepEqual([barrage.leagueKey, barrage.round, countsForTable(barrage), horsQualif(barrage.leagueKey)], ['BEL|Belgian Pro League Qualification', 'final', false, false]);
  // Libertadores : phase finale, jamais au classement.
  const qf = t({ competitionDisplayName: 'CONMEBOL Libertadores - Quarter Finals', groupNum: 2 }, 'Copa Libertadores');
  assert.deepEqual([qf.leagueKey, qf.round, countsForTable(qf)], ['INT|Copa Libertadores - Quarter-finals', 'Quarter-finals', false]);
  // Canada : la journée compte, la finale non.
  assert.equal(countsForTable(t({ competitionDisplayName: 'Canadian Premier League', roundNum: 12 }, 'Canadian Premier League')), true);
  const finale = t({ competitionDisplayName: 'Canadian Premier League' }, 'Canadian Premier League');
  assert.deepEqual([finale.round, countsForTable(finale)], ['Final', false]);
  // Tchéquie : les matchs de placement numérotés restent des journées du championnat.
  assert.deepEqual(t({ competitionDisplayName: 'Chance Liga - Placement Playoffs', roundNum: 29 }, 'First League - Czechia').leagueKey, 'CZE|1. Liga');
});

test('S2-4 les inconnus sont dits, jamais devinés en silence', () => {
  assert.deepEqual(meta365({ competitionDisplayName: 'EPL', roundNum: 3 }, 'Ligue imaginaire'), { leagueKey: null, round: null, inconnu: 'competition', ambigu: false });
  const phase = meta365({ competitionDisplayName: 'Premier League - Super Playoffs', roundNum: 5 }, 'EPL');
  assert.deepEqual(phase, { leagueKey: TABLE_META365.EPL.defaut, round: '5', inconnu: 'phase', ambigu: false });
  assert.equal(TABLE_META365.EPL.defaut, 'ENG|Premier League');
  assert.equal(meta365({ competitionDisplayName: 'Premier League - Super Playoffs', stageName: 'Final' }, 'EPL').round, 'Final');
});

test('S2-5 la table : chaque clé suit le motif de sa compétition', () => {
  const fautes = [];
  for (const [ligue, T] of Object.entries(TABLE_META365)) {
    if (!leagueKeyMatches(FOTMOB_LEAGUES[ligue], T.defaut)) fautes.push(`${ligue} défaut ${T.defaut}`);
    for (const [k, l] of Object.entries(T.cles)) if (l.leagueKey !== null && !leagueKeyMatches(FOTMOB_LEAGUES[ligue], l.leagueKey)) fautes.push(`${ligue} :: ${k} → ${l.leagueKey}`);
  }
  assert.deepEqual(fautes, []);
  assert.equal(Object.keys(TABLE_META365).length, 72, 'les 72 compétitions suivies sont dans la table');
  assert.equal(cle365({ competitionDisplayName: 'Veikkausliiga', roundNum: 4, groupNum: 1 }, true), 'Veikkausliiga §r# §g1');
});

test('S2-6 pureté : aucun réseau, aucune écriture, le match reçu reste intact', () => {
  const texte = lire('src/data/sources365/meta365.js');
  const imports = texte.match(/^import .*$/gm);
  assert.deepEqual(imports, ["import fs from 'node:fs';"]);
  assert.ok(!/fetch|writeFile|DatabaseSync|openDb/.test(texte.replace(/\/\*[\s\S]*?\*\//g, '')));
  const avant = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('réseau interdit'); };
  try {
    const g = Object.freeze({ competitionDisplayName: 'Veikkausliiga', roundNum: 2, groupNum: 1, homeCompetitor: Object.freeze({ id: 1 }) });
    const copie = JSON.stringify(g);
    meta365(g, 'Veikkausliiga - Finland');
    assert.equal(JSON.stringify(g), copie);
  } finally {
    globalThis.fetch = avant;
  }
});
