/**
 * LOT B-espn du branchement sur 365Scores (décision 76 ; conception C-E1 § 4.3, annexe G.5, Q1) — quel club FotMob est
 * ce club ESPN ? (data/sources365/clubsEspn.js, et l'adaptation ESPN du vote de B dans
 * scripts/sources365/voter-identites-espn.mjs). Écrit le 03/12/2026.
 *   node --test server/test/clubsEspn.test.mjs        (depuis la racine `code` de la piste)
 *
 * Petits témoins écrits ici (aucun réseau, aucune base) :
 *   E1  clubEspn : un identifiant de la table → « fotmob-… » ; inconnu ou mal formé → null (jamais un à-peu-près).
 *   E2  table qui violerait le un pour un : les lignes en cause sont écartées (null) et listées.
 *   E3  les fins ESPN : FULL_TIME / FINAL_AET / FINAL_PEN votent ; FINAL_OT, FINAL_2OT, FORFEIT… et « pas finie » non.
 *   E4  la date : le jour UTC du coup d'envoi, jamais le jour de New York du tableau.
 *   E5  la compétition : qualification européenne rattachée ; « sans contrôle » et « hors tableau » comptés, jamais votés.
 *   E6  Porto / Portsmouth : mêmes jours, mêmes scores, autres compétitions, noms trompeurs → chacun à son club.
 *   E7  tirs au but : le score publié n'est jamais cru (jamais au tour 1) ; au tour 2, le club reconnu décide.
 *   E8  après prolongation : seule une rencontre « afterextra » du magasin est candidate.
 *   E9  les alias : seuls ceux de la source « espn » sont revotés ; jamais votants, rien n'est écrasé.
 *   E10 la couverture : une compétition sans aucun club reconnu est dite, même jamais appariée ; année civile.
 *   E11 les seuils sont ceux de B, à l'identique.
 *   E12 pureté : entrées intactes.
 * Témoins sur la VRAIE table (identifiants fixés avant le vote par le nom et la compétition des deux côtés,
 * scratchpad source-365/travail-B-espn/d2-temoins.txt) :
 *   T1 Porto / Portsmouth / Port Vale ; T2 Leeds United / D.C. United ; T3 les Nacional ; T4 Amed ;
 *   T5 les homonymes des alias contredits (Oxford City, Metz, Excelsior '31, CF Benfica, Estudiantes, River Plate) ;
 *   T6 la table est saine (un pour un, preuve, seuils).
 * Chaque essai a son rouge connu : les versions fausses de travail-B-espn/mut/ (voir le compte rendu B-espn.md).
 * Ajouté au lot C-1 (03/12/2026, conception C-E1 annexe G.5 point 5) :
 *   T7 la ligne nommée ESPN 120 → fotmob-9877, hors vote, est lue avec sa preuve, sa décision et sa date ; le jumeau
 *      fotmob-145007 n'est jamais rendu. Rouge connu : une ligne nommée sans preuve, refusée par le module (null,
 *      listée) comme par le script (jamais écrite).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clubEspn, idEspnNormal, indexerClubsEspn, fauteDeLigneNommee, ANOMALIES_CLUBS_ESPN, TABLE_CLUBS_ESPN, LIGNES_NOMMEES_CLUBS_ESPN,
  JUMEAUX_ECARTES_ESPN
} from '../src/data/sources365/clubsEspn.js';
import { REGLE_VOTE } from '../src/data/sources365/identitesClubs.js';
import {
  REGLE_VOTE_ESPN, finEspn, dateUTCEspn, idEspnEntier, lireSlugsEspn, lireControleEspn, classerEvenementsEspn,
  voterEspn, revoterAliasEspn, couverture, saisonDuMagasin, controlerLignesNommeesEspn
} from '../scripts/sources365/voter-identites-espn.mjs';

globalThis.fetch = () => { throw new Error('aucun réseau dans les essais'); };

const TEXTE_SLUGS = `
export const ESPN_ODDS_SLUGS = {
  EPL: { slug: 'eng.1', id: '700' },
  Championship: { slug: 'eng.2', id: '3914' },
  'Primeira Liga - Portugal': { slug: 'por.1', id: '715' },
  'League of Ireland': { slug: 'irl.1', id: '3930', fin: '2025-11-30' },
  'UEFA Champions League': { slug: 'uefa.champions', id: '775', qualif: { slug: 'uefa.champions_qual', id: '19874' } },
  MLS: { slug: 'usa.1', id: '770' }
};
`;
const TABLEAU = `| n° | compétition (magasin) | id FotMob du classement | id 365Scores | ESPN | contrôle ESPN |
|---|---|---|---|---|---|
| 1 | EPL | 47 | 7 | eng.1 | oui |
| 2 | Championship | 48 | 1 | eng.2 | oui |
| 19 | Primeira Liga - Portugal | 61 | 73 | por.1 | oui |
| 29 | League of Ireland | 126 | 68 | irl.1 (arrêté le 2025-11-30) | non |
| 48 | MLS | 130 | 104 | usa.1 | oui |
| 65 | UEFA Champions League | 42 | 572, 332 | uefa.champions | oui |
`;
const SLUGS = lireSlugsEspn(TEXTE_SLUGS);
const CONTROLE = lireControleEspn(TABLEAU);

let nEv = 5000;
/** Un événement du relevé compact. dom / ext : [id, nom, score, tab]. */
function ev(ligueId, kickoff, dom, ext, statut = 'STATUS_FULL_TIME', termine = true, jourEspn = null) {
  return {
    jourEspn: jourEspn ?? kickoff.slice(0, 10), id: String(nEv++), ligueId: String(ligueId), kickoff, statut, termine,
    dom: { id: String(dom[0]), nom: dom[1] ?? `E${dom[0]}`, abrev: 'D', score: dom[2], tab: dom[3] ?? null },
    ext: { id: String(ext[0]), nom: ext[1] ?? `E${ext[0]}`, abrev: 'X', score: ext[2], tab: ext[3] ?? null }
  };
}
let nMag = 7000000;
/** Une rencontre du magasin. */
function mg(league, date, h, a, hg, ag, reason = null, noms = []) {
  return { date, league, home_id: h, away_id: a, home_name: noms[0] ?? h, away_name: noms[1] ?? a, home_goals: hg, away_goals: ag, reason, fotmob_id: String(nMag++) };
}
const voterSur = (evs, mag) => {
  const C = classerEvenementsEspn(evs, SLUGS, CONTROLE);
  return { C, v: voterEspn(C.rencontres, mag, SLUGS) };
};
const statut = (v, e) => v.statuts.get(e.id)?.statut;

test('E1 clubEspn : identifiant de la table → club ; inconnu ou mal formé → null', () => {
  const { index } = indexerClubsEspn([{ idEspn: '437', team_id: 'fotmob-9773' }, { idEspn: '385', team_id: 'fotmob-8462' }]);
  assert.equal(clubEspn('437', index), 'fotmob-9773');
  assert.equal(clubEspn(437, index), 'fotmob-9773');
  assert.equal(clubEspn(385, index), 'fotmob-8462');
  assert.equal(clubEspn('999', index), null);
  for (const x of ['437abc', '0437', '43 7', '4.37e2', '', '-437', 'id:437', null, undefined, {}, [437], 437.5, -437, 0, NaN]) {
    assert.equal(clubEspn(x, index), null, `mal formé : ${String(x)}`);
  }
  assert.equal(idEspnNormal(' 437 '), '437');
  assert.equal(idEspnEntier('437'), 437);
  assert.equal(idEspnEntier('437abc'), null);
});

test('E2 un pour un au chargement : identifiant à deux clubs, club à deux identifiants → écartés et listés', () => {
  const { index, anomalies } = indexerClubsEspn([
    { idEspn: '1', team_id: 'fotmob-10' },
    { idEspn: '2', team_id: 'fotmob-20' }, { idEspn: '2', team_id: 'fotmob-21' },
    { idEspn: '3', team_id: 'fotmob-30' }, { idEspn: '4', team_id: 'fotmob-30' },
    { idEspn: 'x', team_id: 'fotmob-40' }, { idEspn: '5', team_id: 'Porto' }
  ]);
  assert.equal(clubEspn(1, index), 'fotmob-10');
  for (const id of [2, 3, 4, 5]) assert.equal(clubEspn(id, index), null, `écarté : ${id}`);
  assert.deepEqual(anomalies.map((a) => a.motif).sort(), [
    'club FotMob à plusieurs identifiants ESPN', 'identifiant ESPN à plusieurs clubs', 'ligne illisible', 'ligne illisible'
  ]);
});

test('E3 les fins ESPN : trois votent, les autres jamais', () => {
  assert.deepEqual(finEspn('STATUS_FULL_TIME', true), { vote: true, reason: null });
  assert.deepEqual(finEspn('STATUS_FINAL_AET', true), { vote: true, reason: 'afterextra' });
  assert.deepEqual(finEspn('STATUS_FINAL_PEN', true), { vote: true, reason: 'afterpenalties' });
  for (const s of ['STATUS_FINAL_OT', 'STATUS_FINAL_2OT', 'STATUS_FORFEIT', 'STATUS_FINAL', 'STATUS_ABANDONED']) {
    assert.deepEqual(finEspn(s, true), { vote: false, motif: 'fin ESPN non reconnue' }, s);
  }
  for (const s of ['STATUS_FULL_TIME', 'STATUS_CANCELED', 'STATUS_POSTPONED', 'STATUS_SUSPENDED']) {
    assert.deepEqual(finEspn(s, false), { vote: false, motif: 'pas finie' }, s);
  }
  // un « OT » d'une compétition à contrôle est compté, nommé, jamais voté
  const e = ev(700, '2026-09-01T19:00Z', [1, 'A', 1], [2, 'B', 0], 'STATUS_FINAL_OT');
  const { C } = voterSur([e], [mg('EPL', '2026-09-01', 'fotmob-1', 'fotmob-2', 1, 0, 'afterextra')]);
  assert.equal(C.rencontres.length, 0);
  assert.equal(C.nonReconnues.length, 1);
  assert.equal(C.nonReconnues[0].categorie, 'contrôle');
});

test('E4 la date : jour UTC du coup d\'envoi, pas le jour de New York', () => {
  assert.equal(dateUTCEspn('2026-08-04T23:45Z'), '2026-08-04');
  assert.equal(dateUTCEspn('2026-08-05T02:00Z'), '2026-08-05');
  assert.equal(dateUTCEspn('2026-08-04T22:00-05:00'), '2026-08-05');
  assert.equal(dateUTCEspn('2026-08-04T23:45'), null);
  assert.equal(dateUTCEspn('04/08/2026'), null);
  // jour de New York 04/08, coup d'envoi le 05/08 à 02:00 UTC ; le magasin le range au 06/08 (± 1 jour du 05/08 seulement)
  const e = ev(700, '2026-08-05T02:00Z', [10, 'A', 2], [11, 'B', 0], 'STATUS_FULL_TIME', true, '2026-08-04');
  const { C, v } = voterSur([e], [mg('EPL', '2026-08-06', 'fotmob-10', 'fotmob-11', 2, 0)]);
  assert.equal(C.rencontres[0].date, '2026-08-05');
  assert.equal(statut(v, e), 'tour1');
});

test('E5 la compétition : qualification rattachée ; sans contrôle et hors tableau jamais votés', () => {
  assert.equal(SLUGS.get('700').ligue, 'EPL');
  assert.equal(SLUGS.get('19874').ligue, 'UEFA Champions League');
  assert.equal(SLUGS.get('19874').qualif, true);
  assert.equal(CONTROLE.get('EPL').controle, true);
  assert.equal(CONTROLE.get('League of Ireland').controle, false);
  assert.throws(() => lireSlugsEspn("export const ESPN_ODDS_SLUGS = {\n  EPL: { slug: 'eng.1', id: 700 },\n};"), /illisible/);
  assert.throws(() => lireSlugsEspn('rien'), /introuvable/);
  const q = ev(19874, '2026-08-12T18:00Z', [20, 'A', 3], [21, 'B', 1]);
  const irl = ev(3930, '2026-08-12T18:00Z', [30, 'C', 1], [31, 'D', 0]);
  const hors = ev(99999, '2026-08-12T18:00Z', [32, 'E', 1], [33, 'F', 0]);
  const { C, v } = voterSur([q, irl, hors], [
    mg('UEFA Champions League', '2026-08-12', 'fotmob-20', 'fotmob-21', 3, 1),
    mg('League of Ireland', '2026-08-12', 'fotmob-30', 'fotmob-31', 1, 0)
  ]);
  assert.equal(statut(v, q), 'tour1');
  assert.equal(C.rencontres.find((r) => r.id === q.id).ligue, 'UEFA Champions League');
  assert.deepEqual(C.categories, { 'contrôle': 1, 'sans contrôle': 1, 'hors tableau': 1 });
  assert.deepEqual(C.finies, { 'contrôle': 1, 'sans contrôle': 1, 'hors tableau': 1 });
  assert.deepEqual(C.rencontres.map((r) => r.id), [q.id]);
  assert.equal(statut(v, irl), undefined);
});

test('E6 Porto / Portsmouth : mêmes jours, mêmes scores, autres compétitions, noms trompeurs → chacun à son club', () => {
  const evs = [
    ev(715, '2026-08-10T19:00Z', [437, 'Port', 1], [901, 'P1', 0]), ev(715, '2026-08-17T19:00Z', [437, 'Port', 1], [902, 'P2', 0]),
    ev(715, '2026-08-24T19:00Z', [903, 'P3', 0], [437, 'Port', 1]),
    ev(3914, '2026-08-10T19:00Z', [385, 'Port', 1], [801, 'C1', 0]), ev(3914, '2026-08-17T19:00Z', [385, 'Port', 1], [802, 'C2', 0]),
    ev(3914, '2026-08-24T19:00Z', [803, 'C3', 0], [385, 'Port', 1])
  ];
  const P = 'Primeira Liga - Portugal';
  const mag = [
    mg(P, '2026-08-10', 'fotmob-9773', 'fotmob-91', 1, 0, null, ['Portsmouth', 'x']), mg(P, '2026-08-17', 'fotmob-9773', 'fotmob-92', 1, 0, null, ['Portsmouth', 'x']),
    mg(P, '2026-08-24', 'fotmob-93', 'fotmob-9773', 0, 1, null, ['x', 'Portsmouth']),
    mg('Championship', '2026-08-10', 'fotmob-8462', 'fotmob-81', 1, 0, null, ['Porto', 'y']), mg('Championship', '2026-08-17', 'fotmob-8462', 'fotmob-82', 1, 0, null, ['Porto', 'y']),
    mg('Championship', '2026-08-24', 'fotmob-83', 'fotmob-8462', 0, 1, null, ['y', 'Porto'])
  ];
  const { v } = voterSur(evs, mag);
  assert.equal(v.final.table.get(437)?.teamId, 'fotmob-9773');
  assert.equal(v.final.table.get(385)?.teamId, 'fotmob-8462');
  assert.equal(v.final.table.size, 2, 'les adversaires (1 voix) ne sont pas reconnus');
});

test('E7 tirs au but : jamais au tour 1, le score publié n\'est pas cru ; au tour 2 le club reconnu décide', () => {
  const evs = [
    ev(700, '2026-08-10T19:00Z', [40, 'A', 1], [41, 'B', 0]), ev(700, '2026-08-17T19:00Z', [40, 'A', 2], [42, 'C', 0]),
    ev(700, '2026-08-24T19:00Z', [43, 'D', 0], [40, 'A', 3])
  ];
  // match retour aux tirs au but : 2-1 sur le match (égalité sur les deux matchs), séance 4-3
  const pen = ev(775, '2026-08-27T19:00Z', [40, 'A', 2, 4], [50, 'E', 1, 3], 'STATUS_FINAL_PEN');
  const mag = [
    mg('EPL', '2026-08-10', 'fotmob-40', 'fotmob-41', 1, 0), mg('EPL', '2026-08-17', 'fotmob-40', 'fotmob-42', 2, 0),
    mg('EPL', '2026-08-24', 'fotmob-43', 'fotmob-40', 0, 3),
    mg('UEFA Champions League', '2026-08-27', 'fotmob-40', 'fotmob-50', 2, 1, 'afterpenalties')
  ];
  const seul = voterSur([pen], mag);
  assert.equal(statut(seul.v, pen), 'multiple', 'sans club reconnu : deux sens possibles, aucune voix');
  const { v } = voterSur([...evs, pen], mag);
  assert.equal(statut(v, pen), 'tour2');
  assert.equal(v.votes.get(50)?.get('fotmob-50'), 1);
  assert.equal(v.votes1.get(50), undefined, 'aucune voix au tour 1');
});

test('E8 après prolongation : seule une rencontre « afterextra » du magasin est candidate', () => {
  const a = ev(775, '2026-09-02T19:00Z', [70, 'A', 2], [71, 'B', 1], 'STATUS_FINAL_AET');
  const b = ev(775, '2026-09-03T19:00Z', [72, 'C', 3], [73, 'D', 2], 'STATUS_FINAL_AET');
  const { v } = voterSur([a, b], [
    mg('UEFA Champions League', '2026-09-02', 'fotmob-70', 'fotmob-71', 2, 1, null),
    mg('UEFA Champions League', '2026-09-03', 'fotmob-72', 'fotmob-73', 3, 2, 'afterextra')
  ]);
  assert.equal(statut(v, a), 'aucune', 'fin normale au magasin : pas candidate');
  assert.equal(statut(v, b), 'tour1');
});

test('E9 les alias : seuls ceux d\'ESPN, revotés, jamais votants, rien d\'écrasé', () => {
  const table = new Map([[437, { teamId: 'fotmob-9773' }], [311, { teamId: 'fotmob-8653' }]]);
  const avant = JSON.stringify([...table]);
  const alias = [
    { source: 'espn', name: 'id:437', league: 'Primeira Liga - Portugal', team_id: 'fotmob-9773' },
    { source: 'espn', name: 'id:4489', league: 'FA Cup - England', team_id: 'fotmob-8653' },
    { source: 'espn', name: 'id:999', league: 'EPL', team_id: 'fotmob-1' },
    { source: 'espn', name: 'FC Porto', league: 'Primeira Liga - Portugal', team_id: 'fotmob-9773' },
    { source: '365scores', name: 'id:437', league: 'EPL', team_id: 'fotmob-5' }
  ];
  const vs = revoterAliasEspn(alias, table);
  assert.deepEqual(vs.map((x) => [x.id365, x.verdict]), [[437, 'confirmé'], [4489, 'contredit'], [999, 'non revoté']]);
  assert.equal(JSON.stringify([...table]), avant);
});

test('E10 la couverture : une compétition sans club reconnu est dite ; la saison en année civile', () => {
  const saison = new Map([['A', new Map([['fotmob-1', 3], ['fotmob-2', 3]])], ['B', new Map([['fotmob-3', 1], ['fotmob-4', 1]])]]);
  const c = couverture(saison, new Set(['fotmob-1', 'fotmob-2']), ['A', 'B', 'C']);
  assert.deepEqual(c.lignes, [{ ligue: 'A', clubs: 2, reconnus: 2 }, { ligue: 'B', clubs: 2, reconnus: 0 }, { ligue: 'C', clubs: 0, reconnus: 0 }]);
  assert.deepEqual(c.aucunReconnu, ['B', 'C']);
  assert.deepEqual(c.sansClub, ['C']);
  const s = saisonDuMagasin([
    mg('MLS', '2026-03-10', 'fotmob-m1', 'fotmob-m2', 1, 0), mg('EPL', '2026-03-10', 'fotmob-e1', 'fotmob-e9', 1, 0),
    mg('EPL', '2026-08-10', 'fotmob-e2', 'fotmob-e3', 1, 0)
  ], { debut: '2026-07-01', debutCivile: '2026-01-01', anneeCivile: new Set(['MLS']) });
  assert.deepEqual([...s.get('MLS').keys()], ['fotmob-m1', 'fotmob-m2']);
  assert.deepEqual([...s.get('EPL').keys()], ['fotmob-e2', 'fotmob-e3']);
});

test('E11 les seuils sont ceux de B, à l\'identique', () => {
  assert.equal(REGLE_VOTE_ESPN.voixMin, REGLE_VOTE.voixMin);
  assert.equal(REGLE_VOTE_ESPN.partMin, REGLE_VOTE.partMin);
  assert.equal(REGLE_VOTE_ESPN.ecartJours, REGLE_VOTE.ecartJours);
  assert.deepEqual([REGLE_VOTE.voixMin, REGLE_VOTE.partMin, REGLE_VOTE.ecartJours], [3, 0.9, 1]);
  assert.equal(REGLE_VOTE_ESPN.preuve, 'vote-espn');
  assert.ok(Object.isFrozen(REGLE_VOTE_ESPN));
  // deux voix ne suffisent pas
  const evs = [ev(700, '2026-08-10T19:00Z', [60, 'A', 1], [61, 'B', 0]), ev(700, '2026-08-17T19:00Z', [60, 'A', 2], [62, 'C', 0])];
  const { v } = voterSur(evs, [mg('EPL', '2026-08-10', 'fotmob-60', 'fotmob-61', 1, 0), mg('EPL', '2026-08-17', 'fotmob-60', 'fotmob-62', 2, 0)]);
  assert.equal(v.final.table.get(60), undefined);
});

test('E12 pureté : entrées intactes', () => {
  const evs = [ev(700, '2026-08-10T19:00Z', [80, 'A', 1], [81, 'B', 0], 'STATUS_FINAL_PEN')];
  const mag = [mg('EPL', '2026-08-10', 'fotmob-80', 'fotmob-81', 1, 1, 'afterpenalties')];
  const avant = JSON.stringify([evs, mag, [...SLUGS], [...CONTROLE]]);
  voterSur(evs, mag);
  assert.equal(JSON.stringify([evs, mag, [...SLUGS], [...CONTROLE]]), avant);
});

// --- les témoins sur la vraie table ---------------------------------------------------------------------------------------
test('T1 Porto : FC Porto à son club, jamais à Portsmouth ni à Port Vale', () => {
  assert.equal(clubEspn(437), 'fotmob-9773'); // « FC Porto » (Primeira Liga, Ligue des champions)
  assert.equal(clubEspn(385), 'fotmob-8462'); // « Portsmouth » (Championship)
  assert.equal(clubEspn(348), 'fotmob-9799'); // « Port Vale » (League 2)
  assert.equal(clubEspn(21064), null); // un autre « Portsmouth » d'ESPN (ligueId 20226, hors tableau)
  assert.deepEqual(TABLE_CLUBS_ESPN.filter((l) => l.team_id === 'fotmob-9773').map((l) => l.idEspn), ['437']);
  assert.deepEqual(TABLE_CLUBS_ESPN.filter((l) => l.team_id === 'fotmob-8462').map((l) => l.idEspn), ['385']);
});

test('T2 Leeds United n\'est pas D.C. United', () => {
  assert.equal(clubEspn(357), 'fotmob-8463'); // « Leeds United » (EPL)
  assert.equal(clubEspn(193), 'fotmob-6602'); // « D.C. United » (MLS)
  assert.equal(clubEspn(21214), null); // « Leeds United » d'une compétition hors tableau (20226)
  assert.equal(clubEspn(20728), null); // « Leeds United U21 »
});

test('T3 les Nacional : chacun à son club, ou non reconnu', () => {
  assert.equal(clubEspn(3472), 'fotmob-10214'); // « C.D. Nacional » (Portugal)
  assert.equal(clubEspn(5264), 'fotmob-6368'); // « Atlético Nacional » (Colombie)
  assert.equal(clubEspn(5584), 'fotmob-49689'); // « Nacional Asunción » (Paraguay)
  assert.equal(clubEspn(10311), 'fotmob-164353'); // « Nacional Potosí » (Bolivie)
  // Nacional (Uruguay) : ESPN ne le montre, au relevé, que dans le championnat uruguayen (hors tableau)
  assert.ok([null, 'fotmob-8304'].includes(clubEspn(2684)), `Nacional (Uruguay) : ${clubEspn(2684)}`);
  assert.deepEqual(TABLE_CLUBS_ESPN.filter((l) => l.team_id === 'fotmob-8304' && l.idEspn !== '2684'), []);
});

test('T4 Amed : Amed SFK (ESPN) = Amed Sportif (FotMob)', () => {
  assert.equal(clubEspn(132335), 'fotmob-96498');
  assert.deepEqual(TABLE_CLUBS_ESPN.filter((l) => l.team_id === 'fotmob-96498').map((l) => l.idEspn), ['132335']);
});

test('T5 les homonymes des alias contredits : le petit club n\'est jamais le grand', () => {
  const paires = [[4489, 311, 'fotmob-8653'], [18120, 177, 'fotmob-8550'], [7049, 2566, 'fotmob-10218'], [133251, 1929, 'fotmob-9772'], [17352, 8, 'fotmob-10094']];
  for (const [petit, grand, club] of paires) {
    assert.equal(clubEspn(grand), club, `ESPN ${grand}`);
    assert.notEqual(clubEspn(petit), club, `ESPN ${petit}`);
  }
  assert.equal(clubEspn(16), 'fotmob-10076'); // River Plate (Argentine), pas fotmob-6381
});

test('T6 la table est saine', () => {
  assert.deepEqual(ANOMALIES_CLUBS_ESPN, []);
  assert.ok(TABLE_CLUBS_ESPN.length > 0);
  assert.equal(new Set(TABLE_CLUBS_ESPN.map((l) => l.idEspn)).size, TABLE_CLUBS_ESPN.length);
  assert.equal(new Set(TABLE_CLUBS_ESPN.map((l) => l.team_id)).size, TABLE_CLUBS_ESPN.length);
  for (const l of TABLE_CLUBS_ESPN) {
    assert.match(l.idEspn, /^[1-9]\d*$/);
    assert.match(l.team_id, /^fotmob-[1-9]\d*$/);
    assert.equal(l.preuve, 'vote-espn');
    assert.ok(l.voix >= 3 && l.voix_pour <= l.voix && l.part >= 0.9, `ligne ${l.idEspn}`);
    assert.equal(clubEspn(l.idEspn), l.team_id);
  }
});

test('T7 la ligne nommée ESPN 120 → fotmob-9877, hors vote, lue avec sa preuve ; sans preuve, refusée par le module et par le script', () => {
  // lue avec sa preuve, sa décision et sa date
  assert.equal(clubEspn(120), 'fotmob-9877');
  assert.equal(clubEspn('120'), 'fotmob-9877');
  assert.equal(LIGNES_NOMMEES_CLUBS_ESPN.length, 1);
  const [l] = LIGNES_NOMMEES_CLUBS_ESPN;
  assert.equal(l.idEspn, '120');
  assert.equal(l.team_id, 'fotmob-9877');
  assert.equal(l.nom_fotmob, 'Vicenza');
  assert.equal(l.preuve, 'nommee');
  assert.equal(fauteDeLigneNommee(l), null);
  assert.equal(l.nommee.decision, 'décision de l\'orchestrateur');
  assert.equal(l.nommee.date, '2026-12-03');
  assert.equal(l.nommee.jumeau_ecarte, 'fotmob-145007');
  assert.deepEqual(l.nommee.vote, { voix: 5, voix_pour: 5 });
  for (const morceau of ['5 voix sur 5', 'fotmob-9877', '21/11']) assert.ok(l.nommee.preuve.includes(morceau), morceau);
  // hors vote : ni 120, ni Vicenza, ni son jumeau parmi les lignes votées ; le jumeau n'est jamais rendu
  assert.ok(!TABLE_CLUBS_ESPN.some((x) => x.idEspn === '120' || x.team_id === 'fotmob-9877' || x.team_id === 'fotmob-145007'));
  assert.deepEqual(JUMEAUX_ECARTES_ESPN, ['fotmob-145007']);
  const avecJumeau = indexerClubsEspn([...TABLE_CLUBS_ESPN, l, { idEspn: '999999', team_id: 'fotmob-145007' }]);
  assert.equal(clubEspn(999999, avecJumeau.index), null);
  assert.equal(clubEspn(120, avecJumeau.index), 'fotmob-9877');
  assert.deepEqual(avecJumeau.anomalies.map((a) => a.motif), ['jumeau écarté par une ligne nommée']);
  // rouge connu, côté module : la même ligne sans preuve (ou sans date, sans décision) → null, listée ; rien d'autre ne bouge
  for (const [fausse, motif] of [
    [{ ...l, nommee: { ...l.nommee, preuve: undefined } }, 'ligne nommée sans preuve'],
    [{ ...l, nommee: undefined }, 'ligne nommée sans preuve'],
    [{ ...l, nommee: { ...l.nommee, date: undefined } }, 'ligne nommée sans date'],
    [{ ...l, nommee: { ...l.nommee, decision: ' ' } }, 'ligne nommée sans décision']
  ]) {
    const r = indexerClubsEspn([...TABLE_CLUBS_ESPN, fausse]);
    assert.equal(clubEspn(120, r.index), null, motif);
    assert.deepEqual(r.anomalies.map((a) => a.motif), [motif]);
    assert.equal(r.index.size, TABLE_CLUBS_ESPN.length);
  }
  // rouge connu, côté script : controlerLignesNommeesEspn refuse avant toute écriture
  const conflits = [{ teamId: 'fotmob-9877', type: 'jumeaux', pretendants: [{ id365: 120, voix: 5, pour: 5, part: 1 }], jumeaux: ['fotmob-145007'] }];
  const noms = { nomEspn: () => 'Vicenza [VIC]', nomFotmob: () => 'Vicenza' };
  const fautes = (nommees, conf = conflits) => controlerLignesNommeesEspn(nommees, TABLE_CLUBS_ESPN, conf, noms).join(' | ');
  assert.equal(fautes([l]), '');
  assert.match(fautes([{ ...l, nommee: { ...l.nommee, preuve: '' } }]), /ligne nommée sans preuve/);
  assert.match(fautes([{ ...l, nommee: undefined }]), /ligne nommée sans preuve/);
  assert.match(fautes([{ ...l, preuve: 'vote-espn' }]), /au lieu de « nommee »/);
  assert.match(fautes([{ ...l, nommee: { ...l.nommee, vote: { voix: 6, voix_pour: 6 } } }]), /le vote donne 5\/5/);
  assert.match(fautes([l], []), /ce vote ne l'a pas refusée comme jumeau/);
  assert.match(fautes([{ ...l, idEspn: 120 }]), /mal formé/);
  assert.match(fautes([l, l]), /un pour un/);
  assert.match(fautes([{ ...l, nom_espn: 'Vicenza' }]), /nom ESPN/);
  assert.match(fautes({ ligne: l }), /n'est pas une liste/);
});
