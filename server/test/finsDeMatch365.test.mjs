/**
 * ÉTAPE S1 du branchement sur 365Scores (décision 76, plan v2 § 4) — les fins de match 365Scores traduites dans le
 * vocabulaire en place (data/sources365/finsDeMatch.js). Écrit le 02/12/2026.
 *   node --test server/test/finsDeMatch365.test.mjs        (depuis la racine `code` de la piste)
 *
 * Témoins : server/data/fixtures/365/fins/ — réponses BRUTES de webws.365scores.com (game/?gameId=… et
 * games/results/?competitions=…, relevées les 30/11 et 02/12/2026) et verite-fotmob.json (9 matchs de coupe lus dans
 * une COPIE du magasin : score, meta.reason, buts). Aucun réseau ici : fetch est remplacé par une erreur.
 * butsA90 (data/db/dayTable.js) est lu comme TEXTE et rejoué à part : jamais importé (dayTable.js charge node:sqlite).
 *   T1  le contrat : forme de chaque sortie, sur chaque feuille témoin.
 *   T2  les libellés : chaque fin vue, et tout le reste en « inconnu » (désaccords, transitoire, libellés inventés).
 *   T3  Vicenza – Catania : publié 4-5 (score + séance), déroulé 1-1 → INCOHÉRENT, aucun score.
 *   T4  Cartagena – Elche : bloc « End of 90 Minutes » 4-3, déroulé 3-3 à la 90e (le 90+6 compte, le 108e non).
 *   T5  la vérité FotMob : reason, score final et score à la 90e, match par match (9 matchs).
 *   T6  le format de butsA90 : la vraie fonction, rejouée sur les buts rendus, redonne le score à la 90e.
 *   T7  match normal : 45+4 et 90+5 comptés à la 90e ; tirs au but manqués et buts refusés jamais comptés.
 *   T8  le contre-son-camp : sous-type 2, rangé au club crédité, buteur de l'autre club.
 *   T9  les tirs au but : sûrs seulement si le déroulé et deux chiffres publiés s'accordent, sans contradiction.
 *   T10 les périodes : étape, statut, minute ; tout désaccord rend la fin incohérente.
 *   T11 reporté, annulé, attribué, abandonné : jamais cohérents, jamais un score joué.
 *   T12 les listes de résultats (408 rangées) : chaque libellé traduit ; une liste seule n'est jamais « cohérente ».
 *   T13 robustesse et pureté : entrées illisibles, objet reçu intact, aucun import ni réseau dans le module.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { finDeMatch365, FINS_365 } from '../src/data/sources365/finsDeMatch.js';

// Aucun réseau dans les essais : un appel lèverait.
globalThis.fetch = () => {
  throw new Error('réseau interdit dans finsDeMatch365.test.mjs');
};

const DOSSIER = new URL('../data/fixtures/365/fins/', import.meta.url);
const lire = (nom) => JSON.parse(fs.readFileSync(new URL(nom, DOSSIER), 'utf8'));
const feuille = (id) => lire(`game-${id}.json`).game;
const copie = (id) => structuredClone(feuille(id));
const p = (home, away) => ({ home, away });
const etapeDe = (game, id) => game.stages.find((s) => s.id === id);
const PROLONGATION = new Set(['afterextra', 'afterpenalties']);

/** La VRAIE butsA90 de dayTable.js, lue comme texte et rejouée à part (aucun import, aucune base). */
function butsA90DuMoteur() {
  const src = fs.readFileSync(new URL('../src/data/db/dayTable.js', import.meta.url), 'utf8');
  const debut = src.indexOf('export function butsA90(');
  assert.ok(debut >= 0, 'butsA90 introuvable dans dayTable.js');
  const corps = src.indexOf(') {', debut) + 2;
  let profondeur = 0;
  let fin = -1;
  for (let i = corps; i < src.length; i++) {
    if (src[i] === '{') profondeur++;
    else if (src[i] === '}' && --profondeur === 0) {
      fin = i;
      break;
    }
  }
  const texte = src.slice(debut + 'export '.length, fin + 1);
  assert.match(texte, /return prolongation \? \{ dom: dom90, ext: ext90 \} : \{ dom: hg, ext: ag \};\s*\}$/, 'butsA90 lue en entier');
  return new Function(`${texte}\nreturn butsA90;`)();
}
const butsA90 = butsA90DuMoteur();

const ETATS = ['fini', 'a-venir', 'en-cours', 'reporte', 'annule', 'abandonne', 'attribue', 'inconnu'];
const REASONS = [null, 'afterextra', 'afterpenalties', 'postponed', 'cancelled', 'abandoned', 'awarded_win'];
const FEUILLES = fs.readdirSync(DOSSIER).filter((f) => /^game-\d+\.json$/.test(f)).map((f) => Number(f.slice(5, -5)));

function formeDuContrat(r, quoi) {
  assert.deepEqual(Object.keys(r).sort(), ['buts', 'coherent', 'etat', 'motifs', 'reason', 'scoreA90', 'scoreFinal', 'tirsAuBut'], quoi);
  assert.ok(ETATS.includes(r.etat), `${quoi} : état ${r.etat}`);
  assert.ok(REASONS.includes(r.reason), `${quoi} : reason ${r.reason}`);
  for (const cle of ['scoreFinal', 'scoreA90', 'tirsAuBut']) {
    if (r[cle] === null) continue;
    assert.deepEqual(Object.keys(r[cle]), ['home', 'away'], `${quoi} : ${cle}`);
    assert.ok(Number.isInteger(r[cle].home) && r[cle].home >= 0 && Number.isInteger(r[cle].away) && r[cle].away >= 0, `${quoi} : ${cle}`);
  }
  assert.equal(typeof r.coherent, 'boolean', quoi);
  assert.ok(Array.isArray(r.motifs) && r.motifs.every((m) => typeof m === 'string' && m.length > 0), `${quoi} : motifs`);
  assert.ok(Array.isArray(r.buts), quoi);
  for (const b of r.buts) {
    assert.equal(b.type, 'goal', quoi);
    assert.ok(Number.isFinite(b.minute), `${quoi} : minute`);
    assert.ok(b.side === 'home' || b.side === 'away', `${quoi} : camp`);
    for (const k of Object.keys(b)) assert.ok(['type', 'minute', 'side', 'addedTime', 'ownGoal', 'penalty'].includes(k), `${quoi} : clé ${k}`);
  }
  // La règle de l'appelant : « cohérent » n'existe que pour un match fini, avec ses deux scores.
  if (r.coherent) {
    assert.equal(r.etat, 'fini', quoi);
    assert.ok(r.scoreFinal && r.scoreA90, quoi);
  } else {
    assert.ok(r.motifs.length > 0, `${quoi} : une incohérence sans motif`);
    assert.equal(r.scoreA90, null, quoi);
    assert.equal(r.tirsAuBut, null, quoi);
    if (r.etat !== 'attribue') assert.equal(r.scoreFinal, null, quoi);
  }
  if (r.tirsAuBut) assert.equal(r.reason, 'afterpenalties', quoi);
}

test('T1 le contrat : forme de chaque sortie, sur chaque feuille témoin', () => {
  assert.ok(FEUILLES.length >= 25, `feuilles témoins : ${FEUILLES.length}`);
  for (const id of FEUILLES) formeDuContrat(finDeMatch365(feuille(id)), `feuille ${id}`);
});

test('T2 les libellés : chaque fin vue, et tout le reste en « inconnu »', () => {
  // Sur les témoins réels.
  const vus = [
    [4736332, 'Ended', 'fini', null],
    [4899387, 'After ET', 'fini', 'afterextra'],
    [4847395, 'After Penalties', 'fini', 'afterpenalties'],
    [4733524, 'Postponed', 'reporte', 'postponed'],
    [4890794, 'Postponed', 'reporte', 'postponed'],
    [4823809, 'Cancelled', 'annule', 'cancelled'],
    [4823814, 'Cancelled', 'annule', 'cancelled'],
    [4663444, 'Awarded', 'attribue', 'awarded_win'],
    [4889800, 'Just Ended', 'inconnu', null]
  ];
  for (const [id, libelle, etat, reason] of vus) {
    const g = feuille(id);
    assert.equal(g.statusText, libelle, `témoin ${id}`);
    const r = finDeMatch365(g);
    assert.equal(r.etat, etat, `${libelle} (${id})`);
    assert.equal(r.reason, reason, `${libelle} (${id})`);
  }
  // « Just Ended » a le statusId de « Ended » : seul le libellé les sépare.
  assert.equal(feuille(4889800).statusId, feuille(4736332).statusId);
  assert.match(finDeMatch365(feuille(4889800)).motifs.join(' '), /transitoire/);

  // La table entière, rejouée sur une feuille réelle.
  for (const f of FINS_365) {
    const g = copie(4736332);
    g.statusText = f.libelle;
    g.shortStatusText = f.courts ? f.courts[0] : 'Aband.';
    g.statusId = f.statusId ?? 999;
    const r = finDeMatch365(g);
    assert.equal(r.etat, f.etat, f.libelle);
    assert.equal(r.reason, f.reason, f.libelle);
  }

  // Tout désaccord, tout libellé inventé : « inconnu », jamais une fin normale.
  const inconnus = [
    ['Ended + statusId de « After ET »', { statusId: 154 }],
    ['After ET + libellé court « Ended »', { statusText: 'After ET', shortStatusText: 'Ended', statusId: 154 }],
    ['After Penalties + statusGroup 3', { statusText: 'After Penalties', shortStatusText: 'After Penalties', statusId: 155, statusGroup: 3 }],
    ['Ended sans statusGroup', { statusGroup: undefined }],
    ['Suspended', { statusText: 'Suspended', shortStatusText: 'Susp.', statusId: 999 }],
    ['Interrupted', { statusText: 'Interrupted', shortStatusText: 'Int.', statusId: 999 }],
    ['AET', { statusText: 'AET', shortStatusText: 'AET', statusId: 999 }],
    ['ended (casse)', { statusText: 'ended', shortStatusText: 'ended' }],
    ['libellé vide', { statusText: '', shortStatusText: '' }],
    ['libellé absent', { statusText: undefined, shortStatusText: undefined }],
    ['à venir mais « Postponed » au libellé court', { statusText: 'Scheduled', shortStatusText: 'Postponed', statusGroup: 2, statusId: 1 }],
    ['en cours mais « Suspended »', { statusText: 'Suspended', shortStatusText: 'Susp.', statusGroup: 3, statusId: 999 }],
    ['statusGroup 5 inconnu', { statusText: 'Whatever', shortStatusText: 'W', statusGroup: 5, statusId: 999 }]
  ];
  for (const [quoi, champs] of inconnus) {
    const g = Object.assign(copie(4736332), champs);
    const r = finDeMatch365(g);
    assert.equal(r.etat, 'inconnu', quoi);
    assert.equal(r.reason, null, quoi);
    assert.equal(r.coherent, false, quoi);
    assert.equal(r.scoreFinal, null, quoi);
    formeDuContrat(r, quoi);
  }
  // À venir et en cours se lisent au statusGroup.
  assert.equal(finDeMatch365(Object.assign(copie(4736332), { statusText: 'Scheduled', shortStatusText: '', statusGroup: 2, statusId: 1 })).etat, 'a-venir');
  assert.equal(finDeMatch365(Object.assign(copie(4736332), { statusText: '2nd Half', shortStatusText: '2nd Half', statusGroup: 3, statusId: 7 })).etat, 'en-cours');
});

test('T3 Vicenza – Catania : score publié FAUX (4-5 = 1-1 + séance 3-4) → incohérent, aucun score', () => {
  const g = feuille(4747439);
  assert.deepEqual([g.homeCompetitor.score, g.awayCompetitor.score], [4, 5], 'témoin : 365Scores publie 4-5');
  const r = finDeMatch365(g);
  assert.equal(r.etat, 'fini');
  assert.equal(r.reason, 'afterpenalties');
  assert.equal(r.coherent, false);
  assert.equal(r.scoreFinal, null);
  assert.equal(r.scoreA90, null);
  assert.equal(r.tirsAuBut, null);
  assert.match(r.motifs[0], /^fin incohérente : score publié 4-5 ≠ buts du déroulé 1-1/);
  // Le déroulé a les deux buts de la vérité FotMob (26e domicile, 40e extérieur sur penalty ; 365Scores : 25e et 39e).
  assert.deepEqual(r.buts, [
    { type: 'goal', minute: 25, side: 'home' },
    { type: 'goal', minute: 39, side: 'away', penalty: true }
  ]);
  // Même famille : JOS Watergraafsmeer – T.E.C., publié 4-4, déroulé 3-4.
  const jos = finDeMatch365(feuille(4846548));
  assert.equal(jos.coherent, false);
  assert.match(jos.motifs[0], /score publié 4-4 ≠ buts du déroulé 3-4/);
});

test('T4 Cartagena – Elche : le bloc « End of 90 Minutes » dit 4-3, le déroulé 3-3 à la 90e', () => {
  const g = feuille(4899387);
  const bloc = etapeDe(g, 9);
  assert.deepEqual([bloc.homeCompetitorScore, bloc.awayCompetitorScore], [4, 3], 'témoin : le bloc faux');
  const r = finDeMatch365(g);
  assert.equal(r.etat, 'fini');
  assert.equal(r.reason, 'afterextra');
  assert.equal(r.coherent, true, r.motifs.join(' | '));
  assert.deepEqual(r.scoreFinal, p(4, 3));
  assert.deepEqual(r.scoreA90, p(3, 3));
  assert.equal(r.tirsAuBut, null);
  assert.deepEqual(r.motifs, []);
  // Le 90+6 compte à la 90e ; le penalty de la 108e est en prolongation.
  assert.ok(r.buts.some((b) => b.minute === 90 && b.addedTime === 6 && b.side === 'home'));
  assert.ok(r.buts.some((b) => b.minute === 108 && b.side === 'home' && b.penalty === true));
  // Même piège, VPV Purmersteijn – Gemert : bloc 2-0, déroulé 0-0 à la 90e (buts aux 94e et 108e).
  const vpv = feuille(4864666);
  assert.deepEqual([etapeDe(vpv, 9).homeCompetitorScore, etapeDe(vpv, 9).awayCompetitorScore], [2, 0]);
  const rv = finDeMatch365(vpv);
  assert.deepEqual([rv.reason, rv.coherent, rv.scoreFinal, rv.scoreA90], ['afterextra', true, p(2, 0), p(0, 0)]);
  // Le but de la 92e est en prolongation (Ponferradina – Andorra : 0-0 à la 90e, 1-2 à la 120e).
  const pa = finDeMatch365(feuille(4899380));
  assert.deepEqual([pa.reason, pa.coherent, pa.scoreFinal, pa.scoreA90], ['afterextra', true, p(1, 2), p(0, 0)]);
  assert.ok(pa.buts.some((b) => b.minute === 92 && b.side === 'away'));
});

test('T5 la vérité FotMob : reason, score final et score à la 90e, match par match', () => {
  const verite = lire('verite-fotmob.json');
  // Le rattachement des témoins (par la date et les clubs, vérifiés à la main le 02/12).
  const rattache = {
    'LR Vicenza': 4747439,
    'Holstein Kiel': 4847395,
    'Peterborough United': 4826444,
    'Hellas Verona': 4747430,
    Catanzaro: 4747435,
    Liverpool: 4857313,
    'Sparta Rotterdam': 4864674,
    'Fleetwood Town': 4857309,
    'VPV Purmersteijn': 4864666
  };
  assert.equal(verite.length, 9);
  for (const v of verite) {
    const id = rattache[v.home];
    assert.ok(id, `${v.home} sans témoin 365Scores`);
    const g = feuille(id);
    assert.equal(g.startTime.slice(0, 10), v.date, `${v.home} : date`);
    const r = finDeMatch365(g);
    const vraiA90 = butsA90({ hg: v.score[0], ag: v.score[1], prolongation: PROLONGATION.has(v.reason) }, v.buts);
    assert.ok(vraiA90, `${v.home} : la vérité FotMob a un déroulé complet`);
    assert.equal(r.reason, v.reason, `${v.home} : reason`);
    if (id === 4747439) {
      // LE piège de 365Scores, dit en clair : publié 4-5 = vrai 1-1 + séance 3-4 (« Catania has won 3-4 »).
      assert.equal(r.coherent, false);
      assert.equal(r.scoreFinal, null);
      assert.deepEqual([g.homeCompetitor.score - v.score[0], g.awayCompetitor.score - v.score[1]], [3, 4]);
      assert.match(g.winDescription, /3-4 after Penalties/);
      const deroule = { home: r.buts.filter((b) => b.side === 'home').length, away: r.buts.filter((b) => b.side === 'away').length };
      assert.deepEqual(deroule, p(v.score[0], v.score[1]), 'le déroulé 365Scores, lui, est juste');
      continue;
    }
    assert.equal(r.coherent, true, `${v.home} : ${r.motifs.join(' | ')}`);
    assert.deepEqual(r.scoreFinal, p(v.score[0], v.score[1]), `${v.home} : score final`);
    assert.deepEqual(r.scoreA90, p(vraiA90.dom, vraiA90.ext), `${v.home} : score à la 90e`);
  }
});

test('T6 le format de butsA90 : la vraie fonction redonne le score à la 90e sur les buts rendus', () => {
  let cohérents = 0;
  for (const id of FEUILLES) {
    const r = finDeMatch365(feuille(id));
    if (!r.coherent) continue;
    cohérents++;
    const a90 = butsA90({ hg: r.scoreFinal.home, ag: r.scoreFinal.away, prolongation: PROLONGATION.has(r.reason) }, r.buts);
    assert.deepEqual(a90, { dom: r.scoreA90.home, ext: r.scoreA90.away }, `feuille ${id}`);
  }
  assert.equal(cohérents, 17);
  // CE Europa – Rayo Vallecano (tirs au but) : le 90+1 de Rayo compte à la 90e (4-4).
  const ce = finDeMatch365(feuille(4899377));
  assert.deepEqual([ce.coherent, ce.scoreA90], [true, p(4, 4)]);
  assert.ok(ce.buts.some((b) => b.minute === 90 && b.addedTime === 1 && b.side === 'away'));
});

test('T7 match normal : 45+4 et 90+5 comptés ; tirs au but manqués et buts refusés jamais comptés', () => {
  const r = finDeMatch365(feuille(4755328));
  assert.deepEqual([r.etat, r.reason, r.coherent, r.scoreFinal, r.scoreA90], ['fini', null, true, p(8, 1), p(8, 1)]);
  assert.ok(r.buts.some((b) => b.minute === 45 && b.addedTime === 4 && b.side === 'home'), '45+4');
  assert.ok(r.buts.some((b) => b.minute === 90 && b.addedTime === 5 && b.side === 'home'), '90+5');
  assert.equal(r.buts.length, 9);
  // Korona Kielce – Cracovia 0-1 : un penalty manqué à la 53e (type 6), pas un but.
  const k = feuille(4736332);
  assert.ok(k.events.some((e) => e.eventType.id === 6));
  assert.deepEqual([finDeMatch365(k).coherent, finDeMatch365(k).scoreFinal, finDeMatch365(k).buts.length], [true, p(0, 1), 1]);
  // Holstein Kiel – Hoffenheim : un but refusé (type 11) à la 22e, pas un but.
  const h = feuille(4847395);
  assert.ok(h.events.some((e) => e.eventType.id === 11));
  assert.equal(finDeMatch365(h).buts.length, 2);
});

test('T8 le contre-son-camp : sous-type 2, rangé au club crédité, buteur de l’autre club', () => {
  for (const [id, minute, score] of [
    [4735199, 20, p(2, 5)],
    [4732625, 4, p(5, 1)]
  ]) {
    const g = feuille(id);
    const csc = g.events.find((e) => e.eventType.id === 1 && e.eventType.subTypeId === 2);
    assert.equal(csc.eventType.subTypeName, 'Own Goal');
    assert.equal(csc.competitorId, g.homeCompetitor.id, 'rangé au club crédité (domicile)');
    assert.equal(g.members.find((m) => m.id === csc.playerId).competitorId, g.awayCompetitor.id, 'buteur de l’autre club');
    const r = finDeMatch365(g);
    assert.equal(r.coherent, true);
    assert.deepEqual(r.scoreFinal, score);
    assert.ok(r.buts.some((b) => b.minute === minute && b.side === 'home' && b.ownGoal === true && !b.penalty));
  }
  // Rangé au club du buteur : le camp crédité devient incertain → incohérent.
  const g = copie(4735199);
  g.events.find((e) => e.eventType.subTypeId === 2).competitorId = g.awayCompetitor.id;
  const r = finDeMatch365(g);
  assert.equal(r.coherent, false);
  assert.match(r.motifs.join(' '), /contre-son-camp de la 20′ rangé au club du buteur/);
});

test('T9 les tirs au but : sûrs seulement si le déroulé et deux chiffres publiés s’accordent', () => {
  const surs = [
    [4847395, p(4, 3)], // Holstein Kiel – Hoffenheim : étape 5-4 (score + séance), en plus 4-3, phrase 5-4 ; ESPN dit 4-3
    [4857313, p(6, 5)],
    [4857309, p(5, 3)],
    [4864674, p(2, 3)],
    [4887735, p(11, 10)], // Willem II – Excelsior : la « contradiction » 11-10 / 12-11 est score + séance
    [4899377, p(4, 3)]
  ];
  for (const [id, tab] of surs) {
    const r = finDeMatch365(feuille(id));
    assert.deepEqual(r.tirsAuBut, tab, `feuille ${id} : ${r.motifs.join(' | ')}`);
    assert.deepEqual(r.motifs, [], `feuille ${id}`);
  }
  const nonSurs = [
    [4826444, /déroulé donne 7-6, contredit par les chiffres en plus de l’étape « Penalties » 2-2/],
    [4747430, /déroulé donne 3-2, contredit par l’étape « Penalties » 8-7, la phrase du vainqueur 8-7/],
    [4747435, /déroulé donne 3-4, contredit par les chiffres en plus de l’étape « Penalties » 1-1/]
  ];
  for (const [id, motif] of nonSurs) {
    const r = finDeMatch365(feuille(id));
    assert.equal(r.coherent, true, `feuille ${id}`);
    assert.equal(r.tirsAuBut, null, `feuille ${id}`);
    assert.match(r.motifs.join(' '), motif, `feuille ${id}`);
  }
  // Le vainqueur désigné contredit le déroulé : pas sûr.
  const g = copie(4847395);
  g.homeCompetitor.isWinner = false;
  g.awayCompetitor.isWinner = true;
  assert.equal(finDeMatch365(g).tirsAuBut, null);
  // Aucun chiffre publié : pas sûr.
  const nu = copie(4847395);
  nu.stages = nu.stages.filter((s) => s.id !== 11);
  delete nu.winDescription;
  assert.equal(finDeMatch365(nu).tirsAuBut, null);
  assert.match(finDeMatch365(nu).motifs.join(' '), /confirmé par 0 chiffre publié sur 2 exigés/);
});

test('T10 les périodes : étape, statut, minute ; tout désaccord rend la fin incohérente', () => {
  const butDe = (g, minute, plus = 0) => g.events.find((e) => e.eventType.id === 1 && e.gameTime === minute && e.addedTime === plus);
  // Sans étape ni statut : la minute suffit (90+6 au temps réglementaire, 108e en prolongation).
  const sansPeriode = copie(4899387);
  for (const e of sansPeriode.events) {
    delete e.stageId;
    delete e.statusId;
  }
  const r0 = finDeMatch365(sansPeriode);
  assert.deepEqual([r0.coherent, r0.scoreA90], [true, p(3, 3)]);
  const cas = [
    ['le 90+6 rangé en étape 10, statut 8', (g) => (butDe(g, 90, 6).stageId = 10), /étape 10 et statut 8 en désaccord/],
    ['le 108e rangé en 2e mi-temps', (g) => Object.assign(butDe(g, 108), { stageId: 9, statusId: 8 }), /minute 108 rangée dans le temps réglementaire/],
    ['le 79e rangé en prolongation', (g) => Object.assign(butDe(g, 79), { stageId: 10, statusId: 10 }), /minute 79 rangée dans la prolongation/],
    ['une étape inconnue', (g) => (butDe(g, 42).stageId = 8), /période inconnue \(étape 8, statut 6\)/],
    ['ni étape, ni statut, ni minute', (g) => {
      const e = butDe(g, 42);
      delete e.stageId;
      delete e.statusId;
      delete e.gameTime;
    }, /ni étape, ni statut, ni minute/],
    ['une minute absente', (g) => delete butDe(g, 42).gameTime, /but sans minute/],
    ['un but rangé à un club inconnu', (g) => (butDe(g, 42).competitorId = 1), /rangé à un club inconnu \(1\)/],
    ['un tir au but réussi dans un match « After ET »', (g) => g.events.push({ ...butDe(g, 42), stageId: 11, statusId: 11, gameTime: 121 }), /tir\(s\) au but réussi\(s\) dans un match sans séance/]
  ];
  for (const [quoi, abimer, motif] of cas) {
    const g = copie(4899387);
    abimer(g);
    const r = finDeMatch365(g);
    assert.equal(r.coherent, false, quoi);
    assert.deepEqual([r.scoreFinal, r.scoreA90], [null, null], quoi);
    assert.match(r.motifs.join(' | '), motif, quoi);
  }
  // Un match « Ended » : ni but de prolongation, ni étape de prolongation.
  const ended = copie(4755328);
  Object.assign(ended.events.find((e) => e.eventType.id === 1 && e.gameTime === 85), { stageId: 10, statusId: 10, gameTime: 95 });
  assert.match(finDeMatch365(ended).motifs.join(' '), /but de prolongation \(95′\) dans un match fini en temps réglementaire/);
  const etape10 = copie(4755328);
  etape10.stages.push({ id: 10, name: 'Extra Time', shortName: 'ET', homeCompetitorScore: 8, awayCompetitorScore: 1 });
  assert.match(finDeMatch365(etape10).motifs.join(' '), /étape « Extra Time » dans un match fini en temps réglementaire/);
  // Le score publié et l'étape « Current » doivent dire la même chose.
  const courant = copie(4755328);
  etapeDe(courant, 1).homeCompetitorScore = 7;
  assert.match(finDeMatch365(courant).motifs.join(' '), /score publié 8-1 ≠ étape « Current » 7-1/);
});

test('T11 reporté, annulé, attribué, abandonné : jamais cohérents, jamais un score joué', () => {
  for (const id of [4733524, 4890794]) assert.deepEqual(finDeMatch365(feuille(id)).motifs, ['match reporté : aucun score']);
  for (const id of [4823809, 4823814]) assert.deepEqual(finDeMatch365(feuille(id)).motifs, ['match annulé : aucun score']);
  const attribue = finDeMatch365(feuille(4663444));
  assert.deepEqual([attribue.etat, attribue.reason, attribue.coherent, attribue.scoreFinal, attribue.scoreA90], ['attribue', 'awarded_win', false, p(0, 3), null]);
  assert.match(attribue.motifs[0], /tapis vert : score officiel 0-3/);
  // Abandonné : libellé supposé (aucun témoin trouvé) ; le score à l'arrêt n'est jamais un résultat.
  const g = Object.assign(copie(4755328), { statusText: 'Abandoned', shortStatusText: 'Aband.', statusId: 999 });
  const ab = finDeMatch365(g);
  assert.deepEqual([ab.etat, ab.reason, ab.coherent, ab.scoreFinal], ['abandonne', 'abandoned', false, null]);
  assert.match(ab.motifs[0], /score à l'arrêt \(8-1\) n'est pas un résultat/);
  // Un match à venir ou en cours n'a pas de score final.
  const enCours = finDeMatch365(Object.assign(copie(4755328), { statusText: '2nd Half', shortStatusText: '2nd Half', statusGroup: 3, statusId: 7 }));
  assert.deepEqual([enCours.etat, enCours.coherent, enCours.scoreFinal], ['en-cours', false, null]);
});

test('T12 les listes de résultats : chaque libellé traduit ; une liste seule n’est jamais « cohérente »', () => {
  const listes = ['resultats-37.json', 'resultats-13.json', 'resultats-20.json', 'resultats-28.json', 'resultats-9.json', 'resultats-59.json', 'resultats-80.json', 'resultats-87.json', 'resultats-165.json', 'jour-2026-11-30.json'];
  const attendus = {
    Ended: ['fini', null],
    'After ET': ['fini', 'afterextra'],
    'After Penalties': ['fini', 'afterpenalties'],
    Postponed: ['reporte', 'postponed'],
    Cancelled: ['annule', 'cancelled'],
    Awarded: ['attribue', 'awarded_win'],
    'Just Ended': ['inconnu', null]
  };
  const comptes = {};
  for (const nom of listes) {
    for (const g of lire(nom).games) {
      assert.ok(Object.hasOwn(attendus, g.statusText), `${nom} : libellé jamais vu « ${g.statusText} » (${g.id})`);
      const r = finDeMatch365(g);
      formeDuContrat(r, `${nom} ${g.id}`);
      assert.deepEqual([r.etat, r.reason], attendus[g.statusText], `${nom} ${g.id}`);
      assert.equal(r.coherent, false, `${nom} ${g.id} : une liste n'a pas de déroulé`);
      if (r.etat === 'fini') assert.match(r.motifs.join(' '), /aucun déroulé/);
      comptes[g.statusText] = (comptes[g.statusText] ?? 0) + 1;
    }
  }
  assert.deepEqual(comptes, { Ended: 349, 'After Penalties': 28, 'After ET': 9, Postponed: 18, Cancelled: 2, Awarded: 1, 'Just Ended': 1 });
  // Le penaltyScore des listes ne sert à rien sans déroulé : Vicenza – Catania y est publié 4-5, penaltyScore 4-5.
  const vicenza = lire('resultats-20.json').games.find((g) => g.id === 4747439);
  assert.deepEqual([vicenza.homeCompetitor.penaltyScore, vicenza.awayCompetitor.penaltyScore], [4, 5]);
  assert.equal(finDeMatch365(vicenza).tirsAuBut, null);
});

test('T13 robustesse et pureté : entrées illisibles, objet reçu intact, ni import ni réseau', () => {
  for (const x of [null, undefined, [], 'texte', 42, {}]) {
    const r = finDeMatch365(x);
    assert.equal(r.etat, 'inconnu');
    assert.equal(r.coherent, false);
    formeDuContrat(r, String(x));
  }
  // Un match fini sans clubs, sans score (-1), sans déroulé : incohérent, sans lever.
  const vide = finDeMatch365({ statusText: 'Ended', shortStatusText: 'Ended', statusGroup: 4, statusId: 3 });
  assert.equal(vide.coherent, false);
  assert.match(vide.motifs.join(' '), /score publié illisible/);
  const moinsUn = copie(4755328);
  moinsUn.homeCompetitor.score = -1;
  assert.match(finDeMatch365(moinsUn).motifs.join(' '), /score publié illisible \(-1-1\)/);
  // Un 0-0 au déroulé sans but est cohérent ; un match sans tableau « events » ne l'est jamais.
  const nul = copie(4736332);
  nul.awayCompetitor.score = 0;
  for (const s of nul.stages) s.awayCompetitorScore = Math.max(0, s.awayCompetitorScore - 1);
  nul.events = nul.events.filter((e) => e.eventType.id !== 1);
  assert.deepEqual([finDeMatch365(nul).coherent, finDeMatch365(nul).scoreA90], [true, p(0, 0)]);
  delete nul.events;
  assert.equal(finDeMatch365(nul).coherent, false);
  // L'objet reçu n'est jamais modifié.
  for (const id of [4747439, 4899387, 4847395, 4663444]) {
    const g = feuille(id);
    const avant = structuredClone(g);
    finDeMatch365(g);
    assert.deepEqual(g, avant, `feuille ${id}`);
  }
  // Le module : aucun import, aucun réseau.
  const src = fs.readFileSync(new URL('../src/data/sources365/finsDeMatch.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /^\s*import\s/m);
  assert.doesNotMatch(src, /\brequire\s*\(|\bfetch\s*\(|https?:\/\/|node:/);
});
