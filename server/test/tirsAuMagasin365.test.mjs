/**
 * Lot CQ-2, 2e tour (relecture Fable du 02/01/2027) — le module pur src/data/sources365/tirsAuMagasin365.js : l'état des
 * tirs d'un match au magasin, partagé par la ligne orange du contrôle quotidien (db/dailyChecks.js) et par l'outil en
 * lecture seule D1 (scripts/sources365/tirs-vides-365.mjs).
 *   node --test test/tirsAuMagasin365.test.mjs        (depuis server/)
 *
 * 1. Les règles rouges des tirs (campDeTirsFaux) et chaque état, dans son ordre : « sans-total », « a-nettoyer »,
 *    « vide », « juste » ; ce qui compte comme NULL (une valeur qui n'est pas un nombre fini).
 * 2. La concordance avec le vrai contrôle (db/dataHealth.js, controlesDeRencontre, partie 2 ; gelé, seulement appelé) :
 *    sur une table de camps (cas limites compris), chaque paire domicile / extérieur ; un point rouge des tirs existe
 *    pour un camp ⟺ campDeTirsFaux le dit faux.
 * 3. Le motif (l'un des motifs figés de statistiques365.js), les deux lecteurs qui le prennent de ce module, et le
 *    module lui-même, sans aucun import.
 * Aucune base, aucun réseau, aucun fichier écrit.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOTIF_TIRS_IMPOSSIBLES_365, campDeTirsFaux, etatDesTirsAuMagasin365 } from '../src/data/sources365/tirsAuMagasin365.js';
import { controlesDeRencontre } from '../src/data/db/dataHealth.js';
import { MOTIFS_STATISTIQUES_365 } from '../src/data/sources365/statistiques365.js';
import * as D from '../src/data/db/dailyChecks.js';
import * as T from '../scripts/sources365/tirs-vides-365.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.resolve(ICI, '..');
const etat = etatDesTirsAuMagasin365;

/** Une rangée team_stats des tirs : [total, cadrés, non cadrés, contrés, dans la surface, hors de la surface]. */
const camp = (tirs, cadres, nonCadres, contres, dedans, dehors) => ({
  total_shots: tirs,
  shots_on_goal: cadres,
  shots_off_goal: nonCadres,
  blocked_shots: contres,
  shots_insidebox: dedans,
  shots_outsidebox: dehors
});
/** Udinese, 4732631 : 5 + 4 + 4 = 13, 9 + 4 = 13. */
const JUSTE = camp(13, 5, 4, 4, 9, 4);

// ============================================================ 1. les règles et les états

test('les règles rouges des tirs, camp par camp : cadrés > tirs, la somme des trois, la surface ; un terme NULL ne se juge pas, 0 + 0 non plus, sans total rien', () => {
  assert.equal(campDeTirsFaux(JUSTE), false);
  assert.equal(campDeTirsFaux(camp(5, 6, null, null, null, null)), true, 'cadrés > tirs, même seuls');
  assert.equal(campDeTirsFaux(camp(5, 5, 0, 0, 3, 2)), false, 'cadrés = tirs : juste');
  assert.equal(campDeTirsFaux(camp(13, 5, 5, 4, 9, 4)), true, '5 + 5 + 4 = 14 pour 13 : un seul tir de trop (tolérance 0)');
  assert.equal(campDeTirsFaux(camp(13, 5, 3, 4, 9, 4)), true, '5 + 3 + 4 = 12 pour 13 : un de moins');
  assert.equal(campDeTirsFaux(camp(13, 5, null, 4, 9, 4)), false, 'un terme NULL : la somme ne se juge pas');
  assert.equal(campDeTirsFaux(camp(13, 5, 4, 4, 10, 4)), true, '10 + 4 = 14 pour 13');
  assert.equal(campDeTirsFaux(camp(13, 5, 4, 4, 0, 0)), false, '0 + 0 ne se juge pas');
  assert.equal(campDeTirsFaux(camp(13, 5, 4, 4, 14, null)), false, 'la surface à moitié : ne se juge pas');
  assert.equal(campDeTirsFaux(camp(null, 30, 0, 0, 0, 0)), false, 'sans total, rien ne se juge');
  assert.equal(campDeTirsFaux(null), false);
  assert.equal(campDeTirsFaux(undefined), false);
});

test('« sans-total » d’abord : aucune rangée, ou des rangées sans total des tirs (même un détail qui ne ferait pas son total)', () => {
  assert.equal(etat([]), 'sans-total', 'aucune rangée');
  assert.equal(etat(undefined), 'sans-total');
  assert.equal(etat(null), 'sans-total');
  assert.equal(etat([undefined, undefined]), 'sans-total', 'ni domicile ni extérieur lus');
  assert.equal(etat([camp(null, 5, 4, 4, 9, 4), camp(null, 30, 0, 0, 0, 0)]), 'sans-total', 'deux rangées au total NULL');
  assert.equal(etat([camp(null, null, null, null, null, null)]), 'sans-total', 'une rangée, rien des tirs');
});

test('« a-nettoyer » avant « vide » : un camp faux, même si un détail de ce camp est NULL (l’ordre 2 avant 3)', () => {
  assert.equal(etat([camp(13, 5, 7, 4, null, null), JUSTE]), 'a-nettoyer', 'la somme fausse, la surface NULL');
  assert.equal(etat([JUSTE, camp(10, 11, null, null, 6, 4)]), 'a-nettoyer', '11 cadrés pour 10 tirs, à l’extérieur');
  assert.equal(etat([camp(15, null, null, null, 10, 5), camp(13, 5, 4, 4, 10, 4)]), 'a-nettoyer', 'un camp vidé, l’autre faux : le faux d’abord');
  assert.equal(etat([camp(10, 11, 2, 1, 6, 4)]), 'a-nettoyer', 'une seule rangée, fausse');
});

test('« vide » : un camp qui a un total a au moins une des 5 colonnes du détail à NULL', () => {
  // La surface que 365Scores ne publie pas ne se distingue pas d'une surface vidée par la garde : les deux sont « vide »
  // (la règle plus étroite du constat 3 lirait « juste » ce match aux DEUX surfaces vidées : un vrai manque caché).
  assert.equal(etat([camp(13, 5, 4, 4, null, null), camp(13, 5, 4, 4, null, null)]), 'vide', '[13, 5, 4, 4, NULL, NULL] des deux côtés');
  assert.equal(etat([camp(15, null, null, null, 10, 5), JUSTE]), 'vide', 'le total gardé, le détail NULL, face à un camp complet');
  assert.equal(etat([JUSTE, camp(15, null, null, null, 10, 5)]), 'vide', 'l’ordre des camps ne compte pas');
  assert.equal(etat([camp(15, 4, 6, 5, 10, null)]), 'vide', 'une seule colonne NULL suffit');
  assert.equal(etat([camp(15, null, null, null, 10, 5)]), 'vide', 'une seule rangée, vidée');
});

test('« juste » sinon : le détail au magasin fait son total ; un camp sans total ne compte pas pour « vide »', () => {
  assert.equal(etat([JUSTE, camp(15, 4, 6, 5, 10, 5)]), 'juste', 'deux camps complets et justes');
  assert.equal(etat([JUSTE]), 'juste', 'une seule rangée, complète et juste');
  assert.equal(etat([JUSTE, camp(null, null, null, null, null, null)]), 'juste', 'l’autre camp sans total ni détail : rien ne se juge, rien n’est « vidé »');
  assert.equal(etat([camp(0, 0, 0, 0, 0, 0), camp(5, 5, 0, 0, 3, 2)]), 'juste', '0 partout ; cadrés = tirs');
  assert.equal(etat([camp(0, 0, 0, 0, 0, 0)]), 'juste', 'un total de 0 est un total');
  assert.equal(etat([camp(0, 1, 0, 0, 0, 0)]), 'a-nettoyer', '1 cadré pour 0 tir');
  assert.equal(etat([camp(13, 5, 4, 4, 0, 0), JUSTE]), 'juste', 'la surface 0 + 0 : écrite, non jugée, pas NULL');
});

test('une valeur qui n’est pas un nombre fini compte comme NULL : une chaîne, undefined, NaN, Infinity', () => {
  assert.equal(etat([camp('13', 5, 4, 4, 9, 4), camp('13', 5, 4, 4, 9, 4)]), 'sans-total', 'le total en chaîne : NULL');
  assert.equal(etat([camp(Infinity, 5, 4, 4, 9, 4)]), 'sans-total', 'le total infini : NULL');
  // « 14 » lu comme un nombre rendrait le camp faux (14 cadrés pour 13) : en chaîne, il est NULL, le camp est « vide ».
  assert.equal(etat([camp(13, '14', 4, 4, 9, 4), JUSTE]), 'vide', 'un cadré en chaîne : NULL');
  assert.equal(etat([camp(13, 5, 4, 4, 9, undefined), JUSTE]), 'vide', 'undefined : NULL');
  const sansCle = { total_shots: 13, shots_on_goal: 5, shots_off_goal: 4, blocked_shots: 4, shots_insidebox: 9 };
  assert.equal(etat([sansCle, JUSTE]), 'vide', 'une colonne absente : NULL');
  assert.equal(etat([camp(13, 5, 4, 4, NaN, 4), JUSTE]), 'vide', 'NaN : NULL');
  assert.equal(campDeTirsFaux(camp(13, '14', 4, 4, 9, 4)), false, 'la chaîne ne se juge pas');
});

// ============================================================ 2. la concordance avec le vrai contrôle

// La rencontre et les autres colonnes d'une rangée complète du contrôle (modèle : statistiques365Coherence.test.mjs) :
// passes, xG et possession justes, pour que seul un point des tirs puisse rougir. Les valeurs absentes valent null, comme
// les rend le lecteur du magasin (lireStatsEquipes).
const R = { matchKey: 'm1', date: '2026-09-12', league: 'EPL', season: 2026, homeName: 'Dom', awayName: 'Ext', homeId: 'fotmob-1', awayId: 'fotmob-2', homeGoals: 1, awayGoals: 0, leagueKey: 'ENG|Premier League', parentId: 47, coverage: 'xG', compo: true, noSheet: false, awarded: false, reason: null };
const AUTRES = { ball_possession: 50, total_passes: 400, passes_accurate: 330, tackles: 15, clearances: 20, interceptions: 8, crosses: 12, long_balls: 40, expected_goals: 1.2, corner_kicks: 5, yellow_cards: 1, red_cards: 0 };
const CAMPS = {
  juste: JUSTE,
  venezia: camp(15, 4, 6, 5, 10, 5),
  zero: camp(0, 0, 0, 0, 0, 0),
  surfaceZero: camp(13, 5, 4, 4, 0, 0),
  surfaceNulle: camp(13, 5, 4, 4, null, null),
  surfaceUnCote: camp(13, 5, 4, 4, 0, 13),
  cadresEgaux: camp(5, 5, 0, 0, 3, 2),
  cadresEgauxSeuls: camp(5, 5, null, null, null, null),
  cadresDeTrop: camp(5, 6, null, null, null, null),
  cadresDeTropComplet: camp(5, 6, 0, 0, 3, 2),
  unTirDeTrop: camp(13, 5, 5, 4, 9, 4),
  unTirDeMoins: camp(13, 5, 3, 4, 9, 4),
  surfaceDeTrop: camp(13, 5, 4, 4, 10, 4),
  surfaceSeuleFausse: camp(13, null, null, null, 1, 0),
  termeAbsent: camp(13, 5, null, 4, 9, 4),
  surfaceAMoitie: camp(13, 5, 4, 4, 14, null),
  videe: camp(15, null, null, null, 10, 5),
  sansTotal: camp(null, 30, 0, 0, 0, 0),
  rien: camp(null, null, null, null, null, null),
  deuxFautes: camp(10, 11, 2, 1, 6, 5),
  // Un total de 0 est un total (relecture Fable du 2e tour) : 1 cadré pour 0 tir, et 1 tir dans la surface pour 0.
  zeroCadresDeTrop: camp(0, 1, 0, 0, 0, 0),
  zeroSurfaceFausse: camp(0, 0, 0, 0, 1, 0),
  // Les contrés non publiés : la somme ne se juge pas, le camp est juste (9 + 4 = 13).
  contresAbsents: camp(13, 5, 4, null, 9, 4)
};
/** Les points rouges des tirs (ils finissent tous par « <total> tirs » ; ceux des passes, du xG et de la possession non). */
function pointsDesTirs(home, away) {
  const anomalies = controlesDeRencontre(R, { home: { ...AUTRES, ...home }, away: { ...AUTRES, ...away } }, null, null);
  const rouges = anomalies.filter((a) => a.type === 'impossible' && a.sorte === 'equipe');
  assert.ok(rouges.length <= 1, 'une seule anomalie « impossible/equipe » par rencontre');
  return rouges.length ? rouges[0].detail.split(' ; ').filter((p) => / tirs$/.test(p)) : [];
}

test('la forme exacte de la sortie du contrôle : une anomalie « impossible/equipe » (erreur), ses points joints par « ; », chacun « <club> : … <total> tirs »', () => {
  const [a] = controlesDeRencontre(R, { home: { ...AUTRES, ...CAMPS.cadresDeTrop }, away: { ...AUTRES, ...CAMPS.deuxFautes } }, null, null).filter((x) => x.type === 'impossible');
  assert.deepEqual([a.type, a.sorte, a.gravite, a.matchKey], ['impossible', 'equipe', 'erreur', 'm1']);
  assert.equal(a.detail, 'Dom : 6 tirs cadrés pour 5 tirs ; Ext : 11 tirs cadrés pour 10 tirs ; Ext : 6 tirs dans la surface + 5 hors de la surface ≠ 10 tirs');
  assert.deepEqual(pointsDesTirs(CAMPS.unTirDeTrop, CAMPS.surfaceDeTrop), ['Dom : 5 cadrés + 5 non cadrés + 4 contrés ≠ 13 tirs', 'Ext : 10 tirs dans la surface + 4 hors de la surface ≠ 13 tirs']);
  assert.deepEqual(pointsDesTirs(JUSTE, CAMPS.venezia), [], 'deux camps justes : aucune anomalie');
  // Le témoin du filtre : un point qui n'est pas des tirs (les passes) n'est pas compté.
  const passes = controlesDeRencontre(R, { home: { ...AUTRES, ...JUSTE, passes_accurate: 500 }, away: { ...AUTRES, ...JUSTE } }, null, null).filter((x) => x.type === 'impossible');
  assert.equal(passes.length, 1);
  assert.deepEqual(pointsDesTirs({ ...JUSTE, passes_accurate: 500 }, JUSTE), []);
});

test('la concordance : pour chaque paire domicile / extérieur de la table (23 camps, 529 paires), un point rouge des tirs existe pour un camp ⟺ campDeTirsFaux ; pour la rencontre ⟺ l’un des deux', () => {
  const noms = Object.keys(CAMPS);
  assert.ok(noms.length >= 12);
  let faux = 0;
  let paires = 0;
  let rouges = 0;
  for (const h of noms) {
    if (campDeTirsFaux(CAMPS[h])) faux++;
    for (const a of noms) {
      const points = pointsDesTirs(CAMPS[h], CAMPS[a]);
      const dom = points.some((p) => p.startsWith('Dom : '));
      const ext = points.some((p) => p.startsWith('Ext : '));
      assert.equal(dom, campDeTirsFaux(CAMPS[h]), `domicile ${h} (face à ${a}) : ${points.join(' ; ') || 'aucun point'}`);
      assert.equal(ext, campDeTirsFaux(CAMPS[a]), `extérieur ${a} (face à ${h}) : ${points.join(' ; ') || 'aucun point'}`);
      assert.equal(points.length > 0, campDeTirsFaux(CAMPS[h]) || campDeTirsFaux(CAMPS[a]), `${h} – ${a}`);
      paires++;
      if (points.length) rouges++;
    }
  }
  // La table n'est pas « libre » : des camps faux ET des camps justes, par chaque règle.
  assert.equal(paires, 529);
  assert.deepEqual(noms.filter((n) => campDeTirsFaux(CAMPS[n])), ['cadresDeTrop', 'cadresDeTropComplet', 'unTirDeTrop', 'unTirDeMoins', 'surfaceDeTrop', 'surfaceSeuleFausse', 'deuxFautes', 'zeroCadresDeTrop', 'zeroSurfaceFausse']);
  assert.equal(faux, 9);
  assert.equal(rouges, 529 - (23 - faux) ** 2, 'une paire rougit dès qu’un de ses deux camps est faux');
});

// ============================================================ 3. le motif, les lecteurs, le module

test('le motif est l’un des motifs figés de statistiques365.js ; le contrôle quotidien et l’outil D1 prennent le motif et les règles de ce module', () => {
  assert.equal(MOTIF_TIRS_IMPOSSIBLES_365, 'tirs-impossibles');
  assert.ok(MOTIFS_STATISTIQUES_365.includes(MOTIF_TIRS_IMPOSSIBLES_365));
  assert.equal(D.__testing.MOTIF_TIRS_VIDES_365, MOTIF_TIRS_IMPOSSIBLES_365);
  assert.equal(T.MOTIF, MOTIF_TIRS_IMPOSSIBLES_365);
  assert.equal(T.campFaux, campDeTirsFaux, 'D1 réexporte la même fonction, sous son nom du 1er tour');
  assert.equal(T.etatAuMagasin, etatDesTirsAuMagasin365, 'D1 réexporte la même fonction, sous son nom du 1er tour');
  const dc = fs.readFileSync(path.join(SERVEUR, 'src', 'data', 'db', 'dailyChecks.js'), 'utf8');
  assert.equal(dc.split("import { MOTIF_TIRS_IMPOSSIBLES_365, etatDesTirsAuMagasin365 } from '../sources365/tirsAuMagasin365.js';").length - 1, 1, 'dailyChecks.js : l’import, une fois');
  const sansCommentaires = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(sansCommentaires(dc), /'tirs-impossibles'/, 'dailyChecks.js : plus de motif écrit en dur');
  const d1 = fs.readFileSync(path.join(SERVEUR, 'scripts', 'sources365', 'tirs-vides-365.mjs'), 'utf8');
  assert.equal(d1.split("import { MOTIF_TIRS_IMPOSSIBLES_365, campDeTirsFaux, etatDesTirsAuMagasin365 } from '../../src/data/sources365/tirsAuMagasin365.js';").length - 1, 1, 'D1 : l’import, une fois');
  assert.doesNotMatch(sansCommentaires(d1), /'tirs-impossibles'|function campFaux|function etatAuMagasin/, 'D1 : ni motif en dur ni règles recopiées');
});

test('le module, relu dans son code : aucun import (ni statique, ni dynamique, ni require), aucun accès au disque ni au réseau, trois noms exportés', () => {
  const code = fs.readFileSync(path.join(SERVEUR, 'src', 'data', 'sources365', 'tirsAuMagasin365.js'), 'utf8');
  const sans = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(sans, /\bimport\b|\brequire\s*\(|\bprocess\.|\bfs\.|\bfetch\s*\(|\bglobalThis\b/);
  assert.deepEqual([...sans.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]), ['MOTIF_TIRS_IMPOSSIBLES_365', 'campDeTirsFaux', 'etatDesTirsAuMagasin365']);
  assert.doesNotMatch(sans, /^export (?!const |function )/m, 'rien d’autre n’est exporté');
});
