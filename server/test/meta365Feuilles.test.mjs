// Reprise 1 du lot C-5 (03/12/2026) : meta365 sur les VRAIES feuilles de match (data/fixtures/365/feuille-*.json).
// La feuille écrit « England, Premier League », la table est bâtie sur la liste du jour (« Premier League ») : I1 a
// relevé 113 « phase inconnue ». La clé est cherchée telle quelle, puis sans le pays devant (sansPays365).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { meta365, sansPays365, TABLE_META365 } from '../src/data/sources365/meta365.js';
import { competitionDe365 } from '../src/data/sources365/competitions365.js';

const DOSSIER = new URL('../data/fixtures/365/', import.meta.url);
const lireFeuille = (nom) => JSON.parse(fs.readFileSync(new URL(nom, DOSSIER), 'utf8')).game;
const feuille = (id) => lireFeuille(`feuille-${id}.json`);
const metaDe = (g) => meta365(g, competitionDe365(g.competitionId).league);

test('M1. feuille 4741977 (« England, Premier League », journée 13) : ENG|Premier League, round "13", connue', () => {
  const g = feuille(4741977);
  assert.match(g.competitionDisplayName, /^England, /);
  const m = metaDe(g);
  assert.deepEqual([m.leagueKey, m.round, m.inconnu], ['ENG|Premier League', '13', null]);
});

test('M2. une coupe et une phase lues sur la feuille : leur clé et leur tour, pas la clé par défaut', () => {
  const coupe = metaDe(feuille(4843718)); // Coppa Italia, huitièmes de finale
  assert.deepEqual([coupe.leagueKey, coupe.round, coupe.inconnu], ['ITA|Coppa Italia', '1/8', null]);
  const g = feuille(4856505); // Équateur, poule de relégation
  const m = metaDe(g);
  assert.equal(m.inconnu, null);
  assert.equal(m.leagueKey, 'ECU|Serie A - Relegation Round');
  assert.notEqual(m.leagueKey, TABLE_META365[competitionDe365(g.competitionId).league].defaut);
});

test('M3. sansPays365 ôte ce qui précède la première virgule ; aucune clé de la table n’en contient', () => {
  assert.equal(sansPays365('Spain, Copa del Rey - 2nd Round'), 'Copa del Rey - 2nd Round');
  assert.equal(sansPays365('Premier League'), 'Premier League');
  assert.equal(sansPays365(null), '');
  const avecVirgule = Object.values(TABLE_META365).flatMap((T) => Object.keys(T?.cles ?? {})).filter((k) => k.includes(','));
  assert.deepEqual(avecVirgule, []);
});

// Lot C-6 (03/12/2026) : les deux clés posées à la main (lot-C5 § 6.2.1) — Copa Argentina « Final » (ARG|Copa Argentina,
// jamais vue par FotMob, n: 0) et Coupe du Chili « Semi Finals » (CHI|Cup, « 1/2 » comme les demi-finales FotMob).
// Rouge connu : une des deux clés ôtée de la table → 1 inconnue.
test('M4. les 148 feuilles d’une compétition connue : 0 inconnue ; la finale de la Copa Argentina et les demi-finales de la Coupe du Chili par leurs clés posées à la main', () => {
  const inconnues = [];
  let lues = 0;
  for (const f of fs.readdirSync(DOSSIER).filter((x) => x.startsWith('feuille-'))) {
    const g = lireFeuille(f);
    if (!competitionDe365(g.competitionId)) continue;
    lues += 1;
    if (metaDe(g).inconnu === 'phase') inconnues.push(f);
  }
  assert.equal(lues, 148);
  assert.deepEqual(inconnues.sort(), []);
  const finale = metaDe(feuille(4894320));
  assert.deepEqual([finale.leagueKey, finale.round, finale.inconnu], ['ARG|Copa Argentina', 'Final', null]);
  const demi = metaDe(feuille(4900387));
  assert.deepEqual([demi.leagueKey, demi.round, demi.inconnu], ['CHI|Cup', '1/2', null]);
  assert.deepEqual(TABLE_META365['Copa Argentina'].cles['Copa Argentina - Final §r-'], { n: 0, leagueKey: 'ARG|Copa Argentina', tour: { type: 'fixe', valeur: 'Final' } });
  assert.deepEqual(TABLE_META365['Copa Chile'].cles['Chilean Cup - Semi Finals §r-'], { n: 0, leagueKey: 'CHI|Cup', tour: { type: 'fixe', valeur: '1/2' } });
});
