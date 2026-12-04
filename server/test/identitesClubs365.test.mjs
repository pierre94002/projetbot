/**
 * ÉTAPE B du branchement sur 365Scores (décision 76, plan v2 § 5.2) — quel club FotMob est ce club 365Scores ?
 * (data/sources365/identitesClubs.js). Écrit le 02/12/2026.
 *   node --test server/test/identitesClubs365.test.mjs        (depuis la racine `code` de la piste)
 *
 * Témoins : de petites rencontres écrites ici (aucun réseau, aucune base, aucun fichier lu).
 *   B1  rencontresFinies365 : « Ended », « After ET », « After Penalties » gardés ; « Just Ended », reportés, annulés,
 *       attribués exclus et comptés ; isHomeAwayInverted compté.
 *   B2  tour 1 : candidate unique → une voix par club ; 3 voix à 100 % → reconnu ; 2 voix → insuffisant.
 *   B3  le sens inversé : les voix vont au bon club.
 *   B4  deux candidates (même score, même jour, même compétition) → aucune voix, « multiple ».
 *   B5  une égalité ne vote jamais au tour 1 ; au tour 2, le club déjà reconnu décide du sens, seul l'autre reçoit la voix.
 *   B6  « After Penalties » publié « score + séance » (4-5) : jamais cru ; candidate « afterpenalties » du magasin,
 *       décidée au tour 2 par le club reconnu ; le score publié ne départage que s'il désigne une seule candidate.
 *   B7  un pour un : deux identifiants 365Scores à 3 voix pour le même club FotMob → conflit, AUCUN accepté.
 *   B8  moins de 90 % → « partagé », non accepté.
 *   B9  la compétition compte : même date, même score, autre compétition → aucune candidate (Porto / Portsmouth).
 *   B10 une rencontre attribuée du magasin n'est jamais candidate ; la fin (reason) doit être la même des deux côtés.
 *   B11 une rencontre du magasin appariée à deux rencontres 365Scores → « doublon », aucune voix.
 *   B12 les alias : confirmé / contredit (identifiant ou club) / non revoté ; rien n'est écrasé.
 *   B13 pureté : entrées intactes, aucun réseau.
 *   B14 les jumeaux du magasin (cas réel de Vicenza) : le même match rangé deux fois sous deux clubs → jamais accepté.
 *   B15 tour 2 : sans club déjà reconnu, aucune voix, même si les clubs déjà pris ne laissent qu'une candidate.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REGLE_VOTE, rencontresFinies365, indexerMagasin, candidats, accepter, voter, revoterAlias, jourUTC, dateUTC365
} from '../src/data/sources365/identitesClubs.js';

globalThis.fetch = () => { throw new Error('aucun réseau dans les essais'); };

const LIGUE = { 1: 'Ligue A', 2: 'Ligue B' };
const ligueDe = (id) => LIGUE[id] ?? null;

let nId = 1000;
/** Une rencontre 365Scores finie (forme de rencontresFinies365). */
function r365(comp, date, h, a, sh, sa, reason = null) {
  return {
    id: nId++, competitionId: comp, date, reason, statusText: reason === 'afterpenalties' ? 'After Penalties' : reason === 'afterextra' ? 'After ET' : 'Ended',
    domicile: { id: h, nom: `c${h}` }, exterieur: { id: a, nom: `c${a}` }, score: { home: sh, away: sa }, inverse: false
  };
}
let nMag = 1;
/** Une rencontre du magasin. */
function mag(league, date, h, a, hg, ag, reason = null) {
  return { date, league, home_id: h, away_id: a, home_name: h, away_name: a, home_goals: hg, away_goals: ag, reason, fotmob_id: String(nMag++) };
}
/** Une rangée brute de games/results. */
function rangee(statusText, short, group, extra = {}) {
  return {
    id: nId++, competitionId: 1, startTime: '2026-11-01T15:00:00+00:00', statusGroup: group, statusText, shortStatusText: short,
    homeCompetitor: { id: 11, name: 'A', score: 2 }, awayCompetitor: { id: 12, name: 'B', score: 1 }, isHomeAwayInverted: false, ...extra
  };
}

test('B1 rencontresFinies365 : les fins gardées, les autres exclues et comptées', () => {
  const page = {
    games: [
      rangee('Ended', 'Ended', 4),
      rangee('After ET', 'After ET', 4),
      rangee('After Penalties', 'After Penalties', 4),
      rangee('Just Ended', 'Just Ended', 4),
      rangee('Postponed', 'Post.', 4),
      rangee('Cancelled', 'Canc.', 4),
      rangee('Awarded', 'Awarded', 4),
      rangee('Ended', 'Ended', 3), // statusGroup faux : fin inconnue
      rangee('Ended', 'Ended', 4, { isHomeAwayInverted: true })
    ]
  };
  const out = rencontresFinies365(page);
  assert.equal(out.total, 9);
  assert.equal(out.finies.length, 4);
  assert.deepEqual(out.finies.map((r) => r.reason), [null, 'afterextra', 'afterpenalties', null]);
  assert.equal(out.exclues['Just Ended'], 1);
  assert.equal(out.exclues.Postponed, 1);
  assert.equal(out.exclues.Cancelled, 1);
  assert.equal(out.exclues.Awarded, 1);
  assert.equal(out.inversees, 1);
  assert.equal(out.finies[0].date, '2026-11-01');
  assert.deepEqual(out.finies[0].score, { home: 2, away: 1 });
  assert.equal(dateUTC365('2026-12-02T23:30:00+00:00'), '2026-12-02');
  assert.equal(jourUTC('2026-12-03') - jourUTC('2026-12-02'), 1);
});

test('B2 tour 1 : candidate unique, 3 voix → reconnu ; 2 voix → insuffisant', () => {
  const magasin = [
    mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 2, 0),
    mag('Ligue A', '2026-10-08', 'f-3', 'f-1', 1, 3),
    mag('Ligue A', '2026-10-15', 'f-1', 'f-4', 4, 1),
    mag('Ligue A', '2026-10-22', 'f-2', 'f-3', 0, 1)
  ];
  const rs = [
    r365(1, '2026-10-01', 101, 102, 2, 0),
    r365(1, '2026-10-09', 103, 101, 1, 3), // ± 1 jour
    r365(1, '2026-10-15', 101, 104, 4, 1),
    r365(1, '2026-10-22', 102, 103, 0, 1)
  ];
  const v = voter(rs, magasin, ligueDe);
  assert.equal(v.final.table.get(101)?.teamId, 'f-1');
  assert.equal(v.final.table.get(101)?.voix, 3);
  assert.equal(v.final.table.get(101)?.part, 1);
  assert.equal(v.final.table.has(102), false, '2 voix : pas assez');
  assert.ok(v.final.insuffisants.some((x) => x.id365 === 102 && x.voix === 2));
  assert.equal([...v.statuts.values()].filter((s) => s.statut === 'tour1').length, 4);
});

test('B3 le sens inversé : les voix vont au bon club', () => {
  const magasin = [1, 2, 3].map((k) => mag('Ligue A', `2026-10-0${k}`, 'f-9', `f-${k}`, 3, k - 1));
  const rs = [1, 2, 3].map((k) => r365(1, `2026-10-0${k}`, 200 + k, 900, k - 1, 3)); // 365 dit l'inverse
  const v = voter(rs, magasin, ligueDe);
  assert.equal(v.final.table.get(900)?.teamId, 'f-9');
  assert.equal(v.votes.get(201)?.get('f-1'), 1);
});

test('B4 deux candidates → aucune voix, « multiple »', () => {
  const magasin = [mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 2, 1), mag('Ligue A', '2026-10-01', 'f-3', 'f-4', 2, 1)];
  const r = r365(1, '2026-10-01', 101, 102, 2, 1);
  const v = voter([r], magasin, ligueDe);
  assert.equal(v.statuts.get(r.id).statut, 'multiple');
  assert.equal(v.votes.size, 0);
});

test('B5 une égalité : jamais au tour 1 ; au tour 2 le club reconnu décide, seul l\'autre reçoit la voix', () => {
  const magasin = [
    mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 1, 0),
    mag('Ligue A', '2026-10-08', 'f-3', 'f-1', 0, 2),
    mag('Ligue A', '2026-10-15', 'f-1', 'f-4', 3, 1),
    mag('Ligue A', '2026-10-22', 'f-5', 'f-1', 1, 1), // l'égalité, le club reconnu à l'extérieur
    mag('Ligue A', '2026-10-29', 'f-1', 'f-6', 0, 0) // l'égalité, le club reconnu à domicile
  ];
  const rs = [
    r365(1, '2026-10-01', 101, 102, 1, 0),
    r365(1, '2026-10-08', 103, 101, 0, 2),
    r365(1, '2026-10-15', 101, 104, 3, 1),
    r365(1, '2026-10-22', 105, 101, 1, 1),
    r365(1, '2026-10-29', 101, 106, 0, 0)
  ];
  const v = voter(rs, magasin, ligueDe);
  const nul = v.statuts.get(rs[3].id);
  assert.equal(nul.statut, 'tour2');
  assert.equal(v.votes1.has(105), false, 'aucune voix au tour 1 pour une égalité');
  assert.equal(v.votes.get(105)?.get('f-5'), 1);
  assert.equal(v.votes.get(106)?.get('f-6'), 1);
  assert.equal(v.statuts.get(rs[4].id).statut, 'tour2');
  assert.equal(v.votes.get(101)?.get('f-1'), 3, 'le club qui décide ne se vote pas lui-même');
  assert.deepEqual(v.controles.decideursPerdus, []);
  // sans club reconnu : le sens d'une égalité est indécidable
  const seul = voter([r365(1, '2026-10-22', 105, 101, 1, 1)], [magasin[3]], ligueDe);
  assert.equal([...seul.statuts.values()][0].statut, 'multiple');
});

test('B6 « After Penalties » publié score + séance : jamais cru, décidé au tour 2', () => {
  const base = [
    mag('Ligue B', '2026-09-01', 'f-7', 'f-20', 2, 0),
    mag('Ligue B', '2026-09-08', 'f-21', 'f-7', 0, 1),
    mag('Ligue B', '2026-09-15', 'f-7', 'f-22', 3, 2)
  ];
  const ap = mag('Ligue B', '2026-10-01', 'f-7', 'f-8', 1, 1, 'afterpenalties');
  const autreAp = mag('Ligue B', '2026-10-01', 'f-30', 'f-31', 2, 2, 'afterpenalties');
  const rsBase = [
    r365(2, '2026-09-01', 107, 120, 2, 0),
    r365(2, '2026-09-08', 121, 107, 0, 1),
    r365(2, '2026-09-15', 107, 122, 3, 2)
  ];
  const vicenza = r365(2, '2026-10-01', 107, 108, 4, 5, 'afterpenalties'); // 1-1 + 3-4
  const v = voter([...rsBase, vicenza], [...base, ap, autreAp], ligueDe);
  assert.equal(v.statuts.get(vicenza.id).statut, 'tour2');
  assert.equal(v.votes.get(108)?.get('f-8'), 1);
  // le score publié ne crée jamais une candidate hors des rencontres « afterpenalties »
  const piege = mag('Ligue B', '2026-10-01', 'f-40', 'f-41', 4, 5);
  const c = candidats(vicenza, indexerMagasin([piege, ap]).index, 'Ligue B');
  assert.ok(c.every((x) => x.m.reason === 'afterpenalties'));
  // sans club reconnu : deux sens → aucune voix
  const seul = voter([vicenza], [ap], ligueDe);
  assert.equal(seul.statuts.get(vicenza.id).statut, 'multiple');
  // le score publié départage seulement s'il désigne une seule candidate compatible
  const ap2 = mag('Ligue B', '2026-10-02', 'f-7', 'f-9', 2, 2, 'afterpenalties');
  const juste = r365(2, '2026-10-01', 107, 108, 1, 1, 'afterpenalties');
  const v2 = voter([...rsBase, juste], [...base, ap, ap2], ligueDe);
  assert.equal(v2.statuts.get(juste.id).statut, 'tour2');
  assert.equal(v2.votes.get(108)?.get('f-8'), 1);
});

test('B7 un pour un : deux identifiants pour le même club → conflit, aucun accepté', () => {
  const votes = new Map([
    [501, new Map([['f-1', 3]])],
    [502, new Map([['f-1', 4]])],
    [503, new Map([['f-2', 5]])]
  ]);
  const a = accepter(votes);
  assert.equal(a.table.has(501), false);
  assert.equal(a.table.has(502), false);
  assert.equal(a.table.get(503)?.teamId, 'f-2');
  assert.equal(a.conflits.length, 1);
  assert.deepEqual(a.conflits[0].pretendants.map((p) => p.id365).sort(), [501, 502]);
});

test('B8 moins de 90 % → partagé', () => {
  const a = accepter(new Map([[601, new Map([['f-1', 9], ['f-2', 2]])], [602, new Map([['f-3', 9], ['f-4', 1]])]]));
  assert.equal(a.table.has(601), false);
  assert.equal(a.partages[0].id365, 601);
  assert.equal(a.table.get(602)?.teamId, 'f-3', '9 sur 10 = 90 % : accepté');
  assert.equal(REGLE_VOTE.voixMin, 3);
  assert.equal(REGLE_VOTE.partMin, 0.9);
});

test('B9 la compétition compte (Porto / Portsmouth)', () => {
  const magasin = [mag('Ligue A', '2026-10-01', 'f-porto', 'f-x', 2, 1)];
  const r = r365(2, '2026-10-01', 701, 702, 2, 1); // même jour, même score, autre compétition
  const v = voter([r], magasin, ligueDe);
  assert.equal(v.statuts.get(r.id).statut, 'aucune');
  const loin = r365(1, '2026-10-03', 701, 702, 2, 1); // même compétition, même score, 2 jours plus tard
  assert.equal(voter([loin], magasin, ligueDe).statuts.get(loin.id).statut, 'aucune', '± 1 jour, pas plus');
  const horsTableau = r365(99, '2026-10-01', 701, 702, 2, 1);
  assert.equal(voter([horsTableau], magasin, ligueDe).statuts.get(horsTableau.id).statut, 'hors-tableau');
});

test('B10 attribuée jamais candidate ; la fin doit être la même des deux côtés', () => {
  const magasin = [
    mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 3, 0, 'awarded_win'),
    mag('Ligue A', '2026-10-01', 'f-3', 'f-4', 2, 1, 'afterextra')
  ];
  const { index, ecartees } = indexerMagasin(magasin);
  assert.equal(ecartees['attribuée (awarded_win)'], 1);
  assert.equal(candidats(r365(1, '2026-10-01', 1, 2, 3, 0), index, 'Ligue A').length, 0);
  assert.equal(candidats(r365(1, '2026-10-01', 3, 4, 2, 1), index, 'Ligue A').length, 0, 'Ended contre afterextra');
  assert.equal(candidats(r365(1, '2026-10-01', 3, 4, 2, 1, 'afterextra'), index, 'Ligue A').length, 1);
});

test('B11 une rencontre du magasin pour deux rencontres 365Scores → doublon, aucune voix', () => {
  const magasin = [mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 2, 1)];
  const a = r365(1, '2026-10-01', 101, 102, 2, 1);
  const b = r365(1, '2026-10-02', 103, 104, 2, 1);
  const v = voter([a, b], magasin, ligueDe);
  assert.equal(v.statuts.get(a.id).statut, 'doublon');
  assert.equal(v.statuts.get(b.id).statut, 'doublon');
  assert.equal(v.votes.size, 0);
});

test('B12 les alias : confirmé, contredit, non revoté ; rien n\'est écrasé', () => {
  const table = new Map([[1887, { teamId: 'fotmob-9892' }], [1890, { teamId: 'fotmob-8349' }]]);
  const alias = [
    { source: '365scores', name: 'id:1887', league: 'L', team_id: 'fotmob-9892' },
    { source: '365scores', name: 'id:1890', league: 'L', team_id: 'fotmob-1' },
    { source: '365scores', name: 'id:4444', league: 'L', team_id: 'fotmob-8349' },
    { source: '365scores', name: 'id:5555', league: 'L', team_id: 'fotmob-7' },
    { source: '365scores', name: 'AIK Solna', league: 'L', team_id: 'fotmob-8349' }
  ];
  const copie = JSON.stringify(alias);
  const out = revoterAlias(alias, table);
  assert.deepEqual(out.map((x) => x.verdict), ['confirmé', 'contredit', 'contredit', 'non revoté']);
  assert.equal(JSON.stringify(alias), copie);
  assert.equal(table.get(1890).teamId, 'fotmob-8349', 'jamais un écrasement');
});

test('B14 les jumeaux du magasin (Vicenza) : le même match rangé deux fois sous deux clubs → jamais accepté', () => {
  const magasin = [];
  const rs = [];
  const adv = ['f-a', 'f-b', 'f-c', 'f-d'];
  adv.forEach((o, k) => {
    const d = `2026-10-1${k}`;
    magasin.push(mag('Ligue A', d, 'f-vic-1', o, k + 1, 0)); // rangée sous un identifiant
    magasin.push(mag('Ligue A', d, 'f-vic-2', o, k + 1, 0)); // la même, sous l'autre
    rs.push(r365(1, d, 261, 300 + k, k + 1, 0));
  });
  // trois matchs sous le seul second identifiant : 3 voix, 100 %
  ['f-e', 'f-f', 'f-g'].forEach((o, k) => {
    const d = `2026-11-0${k + 1}`;
    magasin.push(mag('Ligue A', d, 'f-vic-2', o, 0, k + 1));
    rs.push(r365(1, d, 261, 400 + k, 0, k + 1));
  });
  const v = voter(rs, magasin, ligueDe);
  assert.equal(v.votes.get(261)?.get('f-vic-2'), 3);
  assert.equal(v.final.table.has(261), false, 'un club à jumeau n\'est jamais accepté');
  const c = v.final.conflits.find((x) => x.type === 'jumeaux');
  assert.equal(c?.teamId, 'f-vic-2');
  assert.deepEqual(c.jumeaux, ['f-vic-1']);
  assert.equal(v.jumeaux.length, 1);
  assert.equal(v.jumeaux[0].n, 4);
  // une seule coïncidence ne fait pas des jumeaux
  const une = [mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 1, 0), mag('Ligue A', '2026-10-02', 'f-1', 'f-3', 1, 0)];
  assert.equal(voter([], une, ligueDe).jumeaux.length, 0);
});

test('B13 pureté : entrées intactes', () => {
  const magasin = [mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 2, 1)];
  const rs = [r365(1, '2026-10-01', 101, 102, 2, 1)];
  const avant = JSON.stringify([magasin, rs]);
  voter(rs, magasin, ligueDe);
  assert.equal(JSON.stringify([magasin, rs]), avant);
});

test('B15 tour 2 : deux clubs inconnus ne votent jamais par élimination (cas réel : Stabæk – Odd, Eliteserien 29/11)', () => {
  const magasin = [
    mag('Ligue A', '2026-10-01', 'f-1', 'f-2', 1, 0),
    mag('Ligue A', '2026-10-08', 'f-2', 'f-1', 0, 3),
    mag('Ligue A', '2026-10-15', 'f-1', 'f-2', 4, 2),
    mag('Ligue A', '2026-10-22', 'f-1', 'f-2', 2, 1), // même jour, même score :
    mag('Ligue A', '2026-10-22', 'f-7', 'f-8', 2, 1) //   deux candidates
  ];
  const rs = [
    r365(1, '2026-10-01', 101, 102, 1, 0),
    r365(1, '2026-10-08', 102, 101, 0, 3),
    r365(1, '2026-10-15', 101, 102, 4, 2),
    r365(1, '2026-10-22', 107, 108, 2, 1) // deux inconnus
  ];
  const v = voter(rs, magasin, ligueDe);
  assert.equal(v.tour1.table.get(101)?.teamId, 'f-1');
  assert.equal(v.tour1.table.get(102)?.teamId, 'f-2');
  const s = v.statuts.get(rs[3].id);
  assert.equal(s.statut, 'multiple', 'f-1 et f-2 déjà pris ne suffisent pas à désigner f-7 – f-8');
  assert.match(s.motif, /aucun des deux clubs reconnu/);
  assert.equal(v.votes.has(107), false);
  assert.equal(v.votes.has(108), false);
});
