/**
 * joueurs365.test.mjs — lot E2b-1 (consigne e2b/consignes/C-1-E2b-1.md § 5, amendement A § 5) : une feuille
 * 365Scores traduite en lignes `players`, lignes `feuilles_joueurs365`, déroulé, composition et marque.
 *   node --test test/joueurs365.test.mjs        (depuis server/)
 *
 * Sans base, sans réseau, sans horloge. Feuilles RÉELLES : data/fixtures/365/feuille-<gameId>.json, lues seulement.
 * Une feuille FABRIQUÉE est une feuille réelle retouchée EN MÉMOIRE ; la retouche est dite dans le nom de l'essai.
 * L'effectif FotMob est FABRIQUÉ pareil : noms et numéros recopiés de la feuille, identifiant « fotmob-9 » suivi de
 * l'id du membre, lignes du 2026-11-01. Chaque essai commence par une assertion qui rougit sur la coquille du module
 * (C-1 § 6.3). Les lettres accentuées des données sont bâties par String.fromCharCode.
 * Le nom de chaque essai commence par « Tnn. » : muter.sh le choisit par --test-name-pattern.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { finDeMatch365 } from '../src/data/sources365/finsDeMatch.js';
import * as J from '../src/data/sources365/joueurs365.js';

const FEUILLES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'fixtures', '365');
const feuille = (gameId) => JSON.parse(fs.readFileSync(path.join(FEUILLES, `feuille-${gameId}.json`), 'utf8'));
const sha1 = (texte) => createHash('sha1').update(String(texte)).digest('hex');
const L = (code) => String.fromCharCode(code);
const LE = '2026-12-22T10:00:00.000Z';
const LUE = '2026-12-22T09:30:00.000Z';
const CAMPS = ['home', 'away'];
const STATUT_DE_L_ETAPE = { 7: 6, 9: 8, 10: 10, 11: 11 };
const VIDE = [0, 0, null, null];
const videDe = (p) => [p?.lignesPlayers?.length, p?.lignesFeuille?.length, p?.deroule?.texte, p?.lineups?.texte];
const COLONNES_R1 = ['player_id', 'player_key', 'name', 'shirt_number', 'starter', 'subbed_in', 'sub_in_minute', 'sub_out_minute', 'ord', 'minutes', 'goals', 'assists', 'own_goals', 'position', 'goals_conceded', 'key_passes', 'recoveries'];

// ----------------------------------------------------------------------------- la feuille, en mémoire
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const membresDuCamp = (rep, side) => camp(rep, side).lineups.members;
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
const entraineur = (lm) => lm.statusText === 'Management';
const tousLesMembres = (rep) => CAMPS.flatMap((side) => membresDuCamp(rep, side)).filter((lm) => !entraineur(lm));
function compo(rep, id) {
  for (const side of CAMPS) {
    const lm = membresDuCamp(rep, side).find((m) => m.id === id);
    if (lm) return lm;
  }
  return undefined;
}
const campDuMembre = (rep, id) => CAMPS.find((side) => membresDuCamp(rep, side).some((m) => m.id === id)) ?? null;
const stat = (rep, id, type) => (compo(rep, id)?.stats ?? []).find((s) => s.type === type);
const nomDe = (rep, id) => fiche(rep, id)?.name ?? null;
const coachDe = (rep, side) => nomDe(rep, membresDuCamp(rep, side).find(entraineur)?.id);

/** Un fait FABRIQUÉ dans la forme de la feuille (étape et statut accordés). */
function fait(rep, side, { order, gameTime, addedTime = 0, stageId = gameTime <= 45 ? 7 : 9, playerId, extraPlayers = null, id, name, subTypeId = -1, subTypeName = null }) {
  const e = { competitorId: camp(rep, side).id, statusId: STATUT_DE_L_ETAPE[stageId], stageId, order, num: order, gameTime, addedTime, gameTimeDisplay: `${gameTime}'`, gameTimeAndStatusDisplayType: 2 };
  if (playerId !== undefined) e.playerId = playerId;
  if (extraPlayers) e.extraPlayers = extraPlayers;
  e.isMajor = id === 1;
  e.eventType = { id, name, subTypeId, ...(subTypeName ? { subTypeName } : {}) };
  return e;
}
const ajouter = (rep, e) => rep.game.events.push(e);
/** Un but FABRIQUÉ : le fait, le score publié, l'étape « Current », et la statistique « Goals » du buteur (hors csc). */
function ajouterBut(rep, side, { order, gameTime, addedTime = 0, playerId, csc = false }) {
  ajouter(rep, fait(rep, side, { order, gameTime, addedTime, playerId, id: 1, name: 'Goal', subTypeId: csc ? 2 : 1, subTypeName: csc ? 'Own Goal' : 'Field Goal' }));
  camp(rep, side).score += 1;
  const courante = (rep.game.stages ?? []).find((s) => s.id === 1);
  if (courante) courante[side === 'home' ? 'homeCompetitorScore' : 'awayCompetitorScore'] += 1;
  if (!csc) {
    const s = stat(rep, playerId, 27);
    if (s) s.value = String(Number(s.value) + 1);
  }
}

// ----------------------------------------------------------------------------- l'effectif, la rangée, le contexte
const idDe = (membreId) => `fotmob-9${membreId}`;
/** L'effectif FotMob FABRIQUÉ d'un camp : chaque membre sauf l'entraîneur, nom et numéro recopiés ; `sans` : ids ôtés. */
function lignesDuCamp(rep, side, sans = []) {
  return membresDuCamp(rep, side)
    .filter((lm) => !entraineur(lm) && !sans.includes(lm.id))
    .map((lm) => ({ player_id: idDe(lm.id), name: nomDe(rep, lm.id), shirt_number: fiche(rep, lm.id)?.jerseyNumber ?? null, date: '2026-11-01' }));
}
const effectifsDe = (rep, sans = []) => ({ home: lignesDuCamp(rep, 'home', sans), away: lignesDuCamp(rep, 'away', sans) });

/** La rangée du magasin qui va avec la feuille : score et fin lus sur la feuille, ni déroulé ni composition. */
function rangeeDe(rep, plus = {}) {
  const fin = finDeMatch365(rep.game);
  const publie = { home: Number(rep.game.homeCompetitor.score), away: Number(rep.game.awayCompetitor.score) };
  return {
    matchKey: `essai-${rep.game.id}`,
    gameId: rep.game.id,
    league: 'essai',
    date: String(rep.game.startTime).slice(0, 10),
    score: fin.scoreFinal ?? publie,
    reason: fin.reason ?? null,
    controle: 'espn',
    events: null,
    lineups: null,
    ...plus
  };
}

function contexteDe(rep, { rangee = {}, effectifs = null, sans = [], corrections = [], fusions = new Map(), nomsFotmob = new Map(), revision = 1 } = {}) {
  return {
    rangee: rangeeDe(rep, rangee),
    effectifs: effectifs ?? effectifsDe(rep, sans),
    corrections: Array.isArray(corrections) ? J.lireCorrections(corrections, fusions) : corrections,
    fusions,
    nomsFotmob,
    le: LE,
    revision
  };
}

/** Extraction puis traduction. */
function traduire(rep, options = {}) {
  const ex = J.extraireFeuille365(rep);
  const ctx = contexteDe(rep, options);
  return { ex, ctx, plan: J.traduireFeuille365(ex?.extrait, ctx) };
}
const lignePlayers = (plan, membreId) => plan.lignesPlayers.find((l) => l.player_id === idDe(membreId));
const ligneFeuille = (plan, membreId) => plan.lignesFeuille.find((l) => l.membre_id === membreId);
const deroule = (plan) => JSON.parse(plan.deroule.texte);
const marquer = (plan, rangee, avant = null, revision = 1) => J.marqueJoueurs365({ plan, avant, le: LE, lueLe: LUE, rangee, revision });
/** Le membre tel que reconnaitre le reçoit (id, camp, match, athleteId, nom 365, numéro). */
const membreDe = (rep, id) => ({ id, side: campDuMembre(rep, id), matchKey: `essai-${rep.game.id}`, athleteId: fiche(rep, id)?.athleteId ?? null, name: nomDe(rep, id), jerseyNumber: fiche(rep, id)?.jerseyNumber ?? null });

// ============================================================================= T1, T1b : postes, minutes, sans poste
test('T1. témoin RÉEL 4732616 : 11 titulaires par camp, postes de 365 traduits, minutes calculées', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  for (const side of CAMPS) assert.equal(plan.lignesPlayers.filter((l) => l.side === side && l.starter === 1).length, 11, side);
  assert.deepEqual([453730, 35341115, 64864265, 71392451].map((id) => lignePlayers(plan, id).position), ['Goalkeeper', 'Defender', 'Midfielder', 'Forward']);
  assert.deepEqual([453730, 71392451, 66424678, 51584979].map((id) => lignePlayers(plan, id).minutes), [90, 32, 62, 58]);
  assert.equal(ligneFeuille(plan, 71392451).poste_365, 4);
  assert.equal(ligneFeuille(plan, 453730).poste_365, 1);
});

test('T1. jumeau FABRIQUÉ 4732616, poste du membre 35341115 mis au code 5 : panne traduction poste-inconnu, plan vide, la marque lève', () => {
  const rep = feuille(4732616);
  compo(rep, 35341115).position = { id: 5, name: 'Libero' };
  const { plan, ctx } = traduire(rep);
  assert.equal(plan.etat, 'panne');
  assert.deepEqual([plan.panne, plan.motif], ['traduction', 'poste-inconnu']);
  assert.deepEqual(videDe(plan), VIDE);
  assert.throws(() => marquer(plan, ctx.rangee));
});

for (const gameId of [4764257, 4823792]) {
  test(`T1b. témoin RÉEL ${gameId} (membres sans poste ni athleteId) : poste NULL, aucun refus, sansAthlete compté`, () => {
    const rep = feuille(gameId);
    const { plan } = traduire(rep);
    assert.equal(plan.etat, 'ecrit');
    // E2b-1b (M-12) : la boucle « par la règle » d'abord, avant toute lecture de `.position` (une ligne absente rougit ici).
    const parLaRegle = tousLesMembres(rep).filter((lm) => fiche(rep, lm.id)?.athleteId == null && lm.statusText !== 'Missing');
    assert.ok(parLaRegle.length > 0);
    for (const lm of parLaRegle) assert.deepEqual([ligneFeuille(plan, lm.id)?.player_id, ligneFeuille(plan, lm.id)?.voie], [idDe(lm.id), 'nom'], `R19 : ${lm.id} relié par la règle seule`);
    const sansPoste = tousLesMembres(rep).filter((lm) => !lm.position);
    const sansAthlete = tousLesMembres(rep).filter((lm) => fiche(rep, lm.id)?.athleteId == null).length;
    assert.ok(sansPoste.length > 0 && sansAthlete > 0);
    for (const lm of sansPoste) {
      assert.equal(ligneFeuille(plan, lm.id).poste_365, null);
      if (lm.statusText !== 'Missing') assert.equal(lignePlayers(plan, lm.id)?.position, null);
    }
    assert.equal(plan.comptes.sansAthlete, sansAthlete);
    assert.equal(plan.comptes.membres, tousLesMembres(rep).length);
  });
}

test('T1b. jumeau FABRIQUÉ 4823792, poste {id: 2} et athleteId 999001 donnés au titulaire 79115317 : Defender, sansAthlete un de moins', () => {
  const avant = traduire(feuille(4823792)).plan;
  assert.equal(avant.etat, 'ecrit');
  const rep = feuille(4823792);
  compo(rep, 79115317).position = { id: 2, name: 'Defender' };
  fiche(rep, 79115317).athleteId = 999001;
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.equal(lignePlayers(plan, 79115317).position, 'Defender');
  assert.equal(ligneFeuille(plan, 79115317).poste_365, 2);
  assert.equal(ligneFeuille(plan, 79115317).athlete_id, 999001);
  assert.equal(plan.comptes.sansAthlete, avant.comptes.sansAthlete - 1);
});

// ============================================================================= T5, T6, T7, T8 : buts, cartons, séance, prolongation
test('T5. témoin RÉEL 4731455 : le csc de la 7e au camp crédité (home), sans detail ; les buts du déroulé = fin.buts', () => {
  const rep = feuille(4731455);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const buts = deroule(plan).filter((e) => e.type === 'goal');
  const projetes = buts.map((b) => {
    const p = { type: b.type, minute: b.minute, side: b.side };
    for (const k of ['addedTime', 'ownGoal', 'penalty']) if (k in b) p[k] = b[k];
    return p;
  });
  assert.deepEqual(projetes, finDeMatch365(rep.game).buts);
  const csc = buts.find((b) => b.minute === 7);
  assert.deepEqual([csc.side, csc.ownGoal, 'detail' in csc, 'assist' in csc, csc.player], ['home', true, false, false, nomDe(rep, 71088302)]);
  assert.deepEqual([lignePlayers(plan, 71088302).side, lignePlayers(plan, 71088302).own_goals, lignePlayers(plan, 71088302).goals], ['away', 1, 0]);
});

test('T5. témoin FABRIQUÉ 4731455, un titulaire home donné en extraPlayers au csc de la 7e : le csc reste sans assist, aucune passe comptée', () => {
  const rep = feuille(4731455);
  const cscFait = rep.game.events.find((e) => e.eventType?.id === 1 && e.gameTime === 7);
  assert.equal(cscFait.eventType.subTypeId, 2);
  const passeur = membresDuCamp(rep, 'home').find((lm) => lm.statusText === 'Starting' && Number(stat(rep, lm.id, 26)?.value) === 0).id;
  cscFait.extraPlayers = [passeur];
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  const csc = deroule(plan).find((b) => b.type === 'goal' && b.minute === 7);
  assert.deepEqual([csc.ownGoal, 'assist' in csc, 'detail' in csc], [true, false, false]);
  assert.equal(lignePlayers(plan, passeur).assists, 0);
});

test('T5. jumeau RÉEL 4731455, un fait de but de plus dans l extrait (copie du but de la 52e) : refus deroule-score, plan vide', () => {
  const rep = feuille(4731455);
  const ex = J.extraireFeuille365(rep);
  assert.equal(ex.ok, true);
  const but = ex.extrait.faits.find((f) => f.eventType.id === 1 && f.gameTime === 52);
  ex.extrait.faits.push({ ...but, order: 99 });
  const plan = J.traduireFeuille365(ex.extrait, contexteDe(rep));
  assert.deepEqual([plan.etat, plan.motif], ['refus', 'deroule-score']);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T5. témoin FABRIQUÉ 4732616, extrait retouché après fin (but de la 9e à la 10e, en penalty, ou à 9+2) : panne traduction buts-apparies, plan vide', () => {
  const rep = feuille(4732616);
  const ex = J.extraireFeuille365(rep);
  assert.equal(ex.ok, true);
  for (const [cle, valeur] of [['gameTime', 10], ['subTypeId', 3], ['addedTime', 2]]) {
    const extrait = structuredClone(ex.extrait);
    const but = extrait.faits.find((f) => f.order === 3);
    assert.deepEqual([but.eventType.id, but.gameTime], [1, 9]);
    if (cle === 'subTypeId') but.eventType.subTypeId = valeur;
    else but[cle] = valeur;
    const plan = J.traduireFeuille365(extrait, contexteDe(rep));
    assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'traduction', 'buts-apparies'], cle);
    assert.deepEqual(videDe(plan), VIDE);
  }
});

test('T5. jumeau RÉEL 4732616, extrait non retouché (copie) : écrit', () => {
  const rep = feuille(4732616);
  const ex = J.extraireFeuille365(rep);
  const plan = J.traduireFeuille365(structuredClone(ex.extrait), contexteDe(rep));
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['ecrit', null, null]);
});

test('T6. témoin RÉEL 4731455 : le 2e jaune de la 90+7 (type 3, sous-type 21) écrit yellowred', (t) => {
  const rep = feuille(4731455);
  // E2b-1b (n° 13, M-9) : la mesure, faite par l'essai : les cartons du membre 54896087 tels que la feuille les donne.
  const cartons = rep.game.events.filter((e) => e.playerId === 54896087 && [2, 3].includes(e.eventType?.id));
  t.diagnostic(`M-9 cartons de 54896087 : ${JSON.stringify(cartons.map((e) => [e.eventType.id, e.eventType.subTypeId, e.eventType.subTypeName ?? null, e.gameTime, e.addedTime, e.order, e.stageId]))}`);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const k = deroule(plan).find((e) => e.type === 'card' && e.minute === 90 && e.addedTime === 7);
  assert.deepEqual([k.card, k.player, k.playerId, k.side], ['yellowred', nomDe(rep, 54896087), idDe(54896087), 'home']);
  assert.equal(ligneFeuille(plan, 54896087).rouge, 1);
  // E2b-1b (M-9, mesuré le 22/12 à 07:49) : un jaune (88e) puis UN SEUL rouge de sous-type 21 (90+7), pas de jaune en
  // double pour le second avertissement ; la forme réelle est figée, sans code : deux cartons au déroulé, comme FotMob.
  assert.deepEqual(cartons.map((e) => [e.eventType.id, e.eventType.subTypeId, e.gameTime, e.addedTime]), [[2, -1, 88, 0], [3, 21, 90, 7]]);
  assert.deepEqual(deroule(plan).filter((e) => e.type === 'card' && e.playerId === idDe(54896087)).map((e) => [e.minute, e.addedTime ?? 0, e.card]), [[88, 0, 'yellow'], [90, 7, 'yellowred']]);
});

test('T6. jumeau FABRIQUÉ 4731455, sous-type du carton de la 90+7 mis à -1 : red', () => {
  const rep = feuille(4731455);
  const e = rep.game.events.find((x) => x.eventType?.id === 3 && x.gameTime === 90 && x.addedTime === 7);
  e.eventType = { id: 3, name: 'Red Card', subTypeId: -1 };
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.equal(deroule(plan).find((x) => x.type === 'card' && x.addedTime === 7).card, 'red');
});

test('T7. témoin RÉEL 4887735 (séance de tirs au but) : aucun fait de séance dans l extrait, aucun but de séance compté', () => {
  const rep = feuille(4887735);
  const seance = rep.game.events.filter((e) => e.stageId === 11).length;
  const { ex, plan } = traduire(rep);
  assert.equal(ex.ok, true);
  assert.ok(seance > 0);
  assert.equal(ex.extrait.faits.filter((f) => f.stageId === 11).length, 0);
  assert.equal(ex.extrait.faits.length, rep.game.events.length - seance);
  assert.equal(plan.etat, 'ecrit');
  const fin = finDeMatch365(rep.game);
  const marques = plan.lignesPlayers.reduce((s, l) => s + (l.goals ?? 0) + (l.own_goals ?? 0), 0);
  assert.equal(marques, fin.scoreFinal.home + fin.scoreFinal.away);
});

// E2b-1b (n° 1, B-1) : le déroulé d'un match fini aux tirs au but n'est jamais écrit.
test('T7. témoin RÉEL 4887735 (séance de tirs au but), rangée afterpenalties : écrit, déroulé interdit, sans texte ni sha1', () => {
  const rep = feuille(4887735);
  const { ctx, plan } = traduire(rep);
  assert.equal(ctx.rangee.reason, 'afterpenalties');
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['ecrit', null, null]);
  assert.deepEqual([plan.deroule.etat, plan.deroule.texte, plan.deroule.sha1], ['interdit', null, null]);
  assert.ok(plan.lignesPlayers.length > 0);
});

test('T7. jumeau FABRIQUÉ 4887735, le penalty manqué de séance (ordre 28) mis en stageId 10 : gardé dans l extrait', () => {
  const rep = feuille(4887735);
  const e = rep.game.events.find((x) => x.order === 28);
  assert.equal(e.stageId, 11);
  e.stageId = 10;
  e.statusId = 10;
  const ex = J.extraireFeuille365(rep);
  assert.equal(ex.ok, true);
  assert.equal(ex.extrait.faits.filter((f) => f.order === 28 && f.stageId === 10).length, 1);
});

// 4888750 tel quel : « Assists » 1 pour 4346740, mais le but de la 105e (943400) n'a pas de passeur dans les faits :
// refusé buts-discordants jusqu'à E2b-1c ; amendement D, règle 29 (« Assists seul ») : écrit, sans passe décisive. Pour
// T8, la statistique est mise à 0 en mémoire (la jumelle alignée) : l'issue est alors écrite, avec ses passes.
const prolongeAligne = () => {
  const rep = feuille(4888750);
  stat(rep, 4346740, 26).value = '0';
  return rep;
};

test('T8. témoin FABRIQUÉ 4888750 (After ET, « Assists » de 4346740 à 0), rangée afterextra : écrit, déroulé interdit sans texte (rangée sans déroulé), garde (rangée avec)', () => {
  const a = traduire(prolongeAligne(), { rangee: { reason: 'afterextra' } }).plan;
  assert.deepEqual([a.etat, a.motif, a.panne], ['ecrit', null, null]);
  assert.deepEqual([a.deroule.etat, a.deroule.texte, a.deroule.sha1], ['interdit', null, null]);
  const b = traduire(prolongeAligne(), { rangee: { reason: 'afterextra', events: '[{"type":"goal","minute":17,"side":"home"}]' } }).plan;
  assert.deepEqual([b.etat, b.motif, b.panne], ['ecrit', null, null]);
  assert.deepEqual([b.deroule.etat, b.deroule.texte, b.deroule.sha1], ['garde', null, null]);
  assert.ok(a.lignesPlayers.length > 0 && a.lineups.etat === 'ecrit');
});

test('T8. témoin RÉEL 4888750 tel quel (amendement D, règle 29 : « Assists seul »), rangée afterextra : écrit sans passe décisive (assists et passes_dec null partout, motifs [passes-discordantes], compte 1), déroulé interdit sans texte', () => {
  const { plan } = traduire(feuille(4888750), { rangee: { reason: 'afterextra' } });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['ecrit', null, ['passes-discordantes'], null]);
  assert.ok(plan.lignesPlayers.length > 0 && plan.lignesFeuille.length > 0);
  assert.deepEqual(plan.lignesPlayers.filter((l) => l.assists !== null).map((l) => l.player_id), []);
  assert.deepEqual(plan.lignesFeuille.filter((l) => l.passes_dec !== null).map((l) => l.membre_id), []);
  assert.equal(plan.comptes.passesDiscordantes, 1);
  assert.deepEqual([plan.deroule.etat, plan.deroule.texte, plan.deroule.sha1], ['interdit', null, null]);
});

test('T8. témoin RÉEL 4732616 (Ended) contre une rangée afterextra : refus fin-differente, plan vide', () => {
  const { plan } = traduire(feuille(4732616), { rangee: { reason: 'afterextra' } });
  assert.deepEqual([plan.etat, plan.motif], ['refus', 'fin-differente']);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T8. témoin RÉEL 4732616 : marque d un écrit à fin null, puis rangée passée à afterextra au même score : fin-changee', () => {
  const { plan, ctx } = traduire(feuille(4732616));
  assert.equal(plan.etat, 'ecrit');
  const marque = marquer(plan, ctx.rangee);
  assert.equal(marque.fin, null);
  assert.equal(J.motifDeRetrait(marque, { ...ctx.rangee, reason: 'afterextra' }), 'fin-changee');
});

test('T8. jumeau RÉEL 4732616, non prolongé, rangée sans déroulé : écrit, déroulé écrit avec son sha1', () => {
  const { plan } = traduire(feuille(4732616));
  assert.equal(plan.etat, 'ecrit');
  assert.equal(plan.deroule.etat, 'ecrit');
  assert.ok(deroule(plan).length > 0);
  assert.equal(plan.deroule.sha1, sha1(plan.deroule.texte));
});

// E2b-1b (n° 1, B-1) : un match prolongé RETENU n'a pas de déroulé non plus.
const estFait = (e, id) => e.eventType?.id === id && e.stageId !== 11;
const faitsDe = (rep, id) => rep.game.events.filter((e) => estFait(e, id));
const estCsc = (e) => e.eventType?.subTypeId === 2 || /own\s*goal/i.test(String(e.eventType?.subTypeName ?? ''));
const premierButeur = (rep) => faitsDe(rep, 1).find((e) => !estCsc(e) && compo(rep, e.playerId))?.playerId;

for (const [gameId, faire, reason] of [[4888750, prolongeAligne, 'afterextra'], [4887735, () => feuille(4887735), 'afterpenalties']]) {
  test(`T8. jumeau FABRIQUÉ ${gameId}${gameId === 4888750 ? ' aligné' : ''}, rangée ${reason}, le premier buteur ôté de l effectif : retenu buteur, déroulé interdit sans texte ni sha1`, () => {
    const rep = faire();
    const buteur = premierButeur(rep);
    assert.ok(buteur, 'un buteur membre');
    const { ctx, plan } = traduire(rep, { sans: [buteur] });
    assert.equal(ctx.rangee.reason, reason);
    assert.deepEqual([plan.etat, plan.motif], ['retenu', 'buteur']);
    assert.deepEqual([plan.deroule.etat, plan.deroule.texte, plan.deroule.sha1], ['interdit', null, null]);
    assert.deepEqual([plan.lignesPlayers, plan.lineups.etat], [[], 'absent']);
  });
}

// E2b-1b (n° 15, M-10) : les minutes d'un match prolongé réel.
test('T8. témoin FABRIQUÉ 4888750 aligné, rangée afterextra : un titulaire qui finit le match joue 120, un entrant 120 moins son entrée', () => {
  const rep = prolongeAligne();
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const faits1000 = faitsDe(rep, 1000);
  const sortants = new Set(faits1000.map((e) => e.extraPlayers?.[0]));
  const titulaire = tousLesMembres(rep).find((lm) => lm.statusText === 'Starting' && !sortants.has(lm.id));
  const entree = faits1000.find((e) => !sortants.has(e.playerId));
  assert.ok(titulaire && entree);
  assert.deepEqual([lignePlayers(plan, titulaire.id)?.minutes, lignePlayers(plan, titulaire.id)?.sub_out_minute], [120, null]);
  assert.deepEqual([lignePlayers(plan, entree.playerId)?.minutes, lignePlayers(plan, entree.playerId)?.sub_in_minute], [120 - entree.gameTime, entree.gameTime]);
});

// ============================================================================= T13, T14 : colonnes interdites, identifiants
const sansRating = (colonnes) => colonnes.some((c) => c.colonne === 'rating') && colonnes.every((c) => c.colonne !== 'rating' || c.revision === null);

test('T13. témoin RÉEL 4732616 : aucune ligne players n a rating, la table le dit jamais ; note_365 remplie', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.ok(plan.lignesPlayers.length > 0);
  assert.ok(plan.lignesPlayers.every((l) => !('rating' in l)));
  assert.equal(sansRating(J.COLONNES_JOUEURS_365), true);
  assert.ok(plan.lignesFeuille.some((l) => typeof l.note_365 === 'number'));
  assert.equal(ligneFeuille(plan, 453730).note_365, compo(rep, 453730).ranking);
});

test('T13. jumeau : table des colonnes FABRIQUÉE avec rating en révision 1 : la garde rougit', () => {
  assert.ok(Array.isArray(J.COLONNES_JOUEURS_365));
  const fabriquee = J.COLONNES_JOUEURS_365.map((c) => (c.colonne === 'rating' ? { ...c, revision: 1 } : c));
  assert.equal(sansRating(fabriquee), false);
});

const identiteFotmob = (id) => typeof id === 'string' && /^fotmob-\d+$/.test(id);

test('T14. témoin FABRIQUÉ 4732616, la ligne d effectif de 35341115 en player_id name:x : toutes les lignes en fotmob-N, ni 365: ni name:', () => {
  const rep = feuille(4732616);
  const effectifs = effectifsDe(rep);
  effectifs.home = effectifs.home.map((l) => (l.player_id === idDe(35341115) ? { ...l, player_id: 'name:x' } : l));
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  assert.ok(plan.lignesPlayers.length > 0);
  for (const l of plan.lignesPlayers) {
    assert.ok(identiteFotmob(l.player_id), String(l.player_id));
    assert.equal(l.player_key, l.player_id);
  }
  for (const l of plan.lignesFeuille) assert.ok(l.player_id === null || identiteFotmob(l.player_id), String(l.player_id));
  assert.equal(ligneFeuille(plan, 35341115).player_id, null);
  assert.equal(JSON.stringify(plan).includes('name:x'), false);
  assert.equal(identiteFotmob('name:x'), false);
});

// Amendement C, règle 18 : l'entrée « name:x » à athleteId lisible (69601) bloque désormais son membre (fichier-refuse) ;
// la même faute dans une forme membre (sans athleteId) ne bloque rien : le membre reste à la règle.
test('T14. jumeau : une entrée du fichier de corrections en name:x est refusée ; à athleteId lisible, elle bloque le membre (règle 18) ; en forme membre, le membre reste à la règle', () => {
  const index = J.lireCorrections([{ athleteId: 69601, playerId: 'name:x', raison: 'essai', le: LE }]);
  assert.equal(index?.refusees?.length, 1);
  assert.equal(index.parAthlete.has(69601), false);
  const { plan } = traduire(feuille(4732616), { corrections: [{ athleteId: 69601, playerId: 'name:x', raison: 'essai', le: LE }] });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([ligneFeuille(plan, 35341115).player_id, ligneFeuille(plan, 35341115).voie], [null, null]);
  assert.equal(JSON.stringify(plan).includes('name:x'), false);
  const membre = [{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: 'name:x', raison: 'essai', le: LE }];
  assert.deepEqual(J.lireCorrections(membre).refusees.map((x) => x.motif), ['forme-inconnue']);
  const p2 = traduire(feuille(4732616), { corrections: membre }).plan;
  assert.equal(p2.etat, 'ecrit');
  assert.deepEqual([ligneFeuille(p2, 35341115).player_id, ligneFeuille(p2, 35341115).voie], [idDe(35341115), 'nom']);
  assert.equal(JSON.stringify(p2).includes('name:x'), false);
});

// ============================================================================= T20, T21 : buteur et gardiens non reconnus
test('T20. témoin FABRIQUÉ 4732616, buteur 66424678 (9e) ôté de l effectif : retenu buteur, ni ligne ni composition, déroulé sans playerId', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep, { sans: [66424678] });
  assert.deepEqual([plan.etat, plan.motif], ['retenu', 'buteur']);
  assert.deepEqual(plan.motifs, ['buteur']);
  assert.deepEqual(plan.lignesPlayers, []);
  assert.deepEqual([plan.lineups.etat, plan.lineups.texte], ['absent', null]);
  assert.equal(plan.deroule.etat, 'ecrit');
  const ev = deroule(plan);
  assert.ok(ev.length > 0);
  assert.ok(ev.every((e) => !('playerId' in e)));
  assert.equal(ev.find((e) => e.type === 'goal' && e.minute === 9).player, nomDe(rep, 66424678));
  assert.equal(plan.lignesFeuille.length, tousLesMembres(rep).length);
  assert.ok(plan.lignesFeuille.every((l) => l.ligne_ecrite === 0 && l.empreinte === null));
  assert.equal(plan.comptes.lignes, 0);
});

test('T20. jumeau FABRIQUÉ 4731455, auteur du csc (71088302) ôté de l effectif : écrit, le csc sans playerId', () => {
  const rep = feuille(4731455);
  const { plan } = traduire(rep, { sans: [71088302] });
  assert.equal(plan.etat, 'ecrit');
  const csc = deroule(plan).find((e) => e.type === 'goal' && e.ownGoal);
  assert.deepEqual(['playerId' in csc, csc.player], [false, nomDe(rep, 71088302)]);
  assert.equal(lignePlayers(plan, 71088302), undefined);
});

test('T20. jumeau FABRIQUÉ 4732616, buteur 66424678 ôté de l effectif mais relié au fichier (membre vers fotmob-99001, nom FotMob dans nomsFotmob) : écrit, playerId au but, player = son nom 365', () => {
  const rep = feuille(4732616);
  const corrections = [{ matchKey: 'essai-4732616', side: 'home', membreId: 66424678, playerId: 'fotmob-99001', raison: 'essai', le: LE }];
  const { plan } = traduire(rep, { sans: [66424678], corrections, nomsFotmob: new Map([['fotmob-99001', 'Berisha FotMob']]) });
  assert.equal(plan.etat, 'ecrit');
  const but = deroule(plan).find((e) => e.type === 'goal' && e.minute === 9);
  assert.deepEqual([but.playerId, but.player], ['fotmob-99001', nomDe(rep, 66424678)]);
  assert.equal(plan.lignesPlayers.find((l) => l.player_id === 'fotmob-99001').name, nomDe(rep, 66424678));
  assert.deepEqual([ligneFeuille(plan, 66424678).player_id, ligneFeuille(plan, 66424678).voie], ['fotmob-99001', 'main']);
  assert.equal(JSON.stringify(plan).includes('Berisha FotMob'), false);
});

/** Le gardien 453730 remplacé par le gardien du banc 4874984 (fait 1000 FABRIQUÉ). */
const changerDeGardien = (rep, { gameTime, order }) => ajouter(rep, fait(rep, 'home', { order, gameTime, playerId: 4874984, extraPlayers: [453730], id: 1000, name: 'Substitution' }));

test('T21. témoin FABRIQUÉ 4732616, gardien titulaire 453730 ôté de l effectif : retenu gardien', () => {
  const { plan } = traduire(feuille(4732616), { sans: [453730] });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'gardien', ['gardien']]);
  assert.deepEqual(videDe(plan).slice(0, 1), [0]);
});

test('T21. témoin FABRIQUÉ 4732616, gardien du banc 4874984 entré à la 60e pour 453730, ôté de l effectif : retenu gardien-entre', () => {
  const rep = feuille(4732616);
  changerDeGardien(rep, { gameTime: 60, order: 17 });
  const { plan } = traduire(rep, { sans: [4874984] });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'gardien-entre', ['gardien-entre']]);
});

test('T21. témoin FABRIQUÉ 4732616, changement de gardien à la 6e au même ordre (2) que le but d Atalanta : retenu gardiens-douteux', () => {
  const rep = feuille(4732616);
  changerDeGardien(rep, { gameTime: 6, order: 2 });
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['retenu', 'gardiens-douteux']);
});

test('T21. témoin FABRIQUÉ 4732616, changement de gardien à la 6e, ordre 3 (après le but d ordre 2) : l ordre tranche, le premier gardien encaisse les deux buts', () => {
  const rep = feuille(4732616);
  changerDeGardien(rep, { gameTime: 6, order: 3 });
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([lignePlayers(plan, 453730).goals_conceded, lignePlayers(plan, 4874984).goals_conceded], [2, 0]);
  const avant = feuille(4732616);
  changerDeGardien(avant, { gameTime: 6, order: 1 });
  const p2 = traduire(avant).plan;
  assert.equal(p2.etat, 'ecrit');
  assert.deepEqual([lignePlayers(p2, 453730).goals_conceded, lignePlayers(p2, 4874984).goals_conceded], [1, 1]);
});

test('T21. jumeau FABRIQUÉ 4732616, gardien du banc 4874984 entré à la 60e, les deux gardiens reconnus : écrit, encaissés = score adverse', () => {
  const rep = feuille(4732616);
  changerDeGardien(rep, { gameTime: 60, order: 17 });
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const gardiens = plan.lignesPlayers.filter((l) => l.side === 'home' && l.goals_conceded !== null);
  assert.deepEqual(gardiens.map((l) => l.player_id).sort(), [idDe(453730), idDe(4874984)].sort());
  assert.equal(gardiens.reduce((s, l) => s + l.goals_conceded, 0), 2);
  assert.deepEqual([lignePlayers(plan, 453730).minutes, lignePlayers(plan, 4874984).minutes], [60, 30]);
});

// ============================================================================= T22, T30 : l'ordre
test('T22. témoin RÉEL 4732616, camp home en 4-4-2 : gardien ord 0, ligne 2 par fieldSide 0, 33, 66, 100 (ord 1 à 4), même ord dans les deux tables', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.equal(lignePlayers(plan, 453730).ord, 0);
  const ligne2 = [35341115, 51148547, 67874128, 66406095];
  assert.deepEqual(ligne2.map((id) => compo(rep, id).yardFormation.fieldSide), [0, 33, 66, 100]);
  assert.deepEqual(ligne2.map((id) => lignePlayers(plan, id).ord), [1, 2, 3, 4]);
  for (const l of plan.lignesPlayers) assert.equal(plan.lignesFeuille.find((f) => f.player_id === l.player_id).ord, l.ord);
  for (const side of CAMPS) {
    const ords = plan.lignesFeuille.filter((l) => l.side === side).map((l) => l.ord).sort((a, b) => a - b);
    assert.deepEqual(ords, [...Array(ords.length).keys()]);
  }
});

const membreFait = (id, statusText, positionId, line, fieldSide, jerseyNumber, rang) => ({ id, statusText, positionId, yardFormation: line === null ? null : { line, fieldSide }, jerseyNumber, rang });
test('T22. témoin FABRIQUÉ, ordreDuCamp sur des membres faits à la main : le seul gardien titulaire premier même en ligne 3, un titulaire sans ligne après ceux qui en ont une', () => {
  const membres = [membreFait(1, 'Starting', 2, 1, 50, 4, 0), membreFait(2, 'Starting', 1, 3, 50, 1, 1), membreFait(3, 'Starting', 3, null, null, 8, 2), membreFait(4, 'Starting', 3, 2, 0, 6, 3), membreFait(5, 'Substitute', 4, null, null, 9, 4)];
  assert.deepEqual(J.ordreDuCamp(membres).map((x) => [x.id, x.ord]), [[2, 0], [1, 1], [4, 2], [3, 3], [5, 4]]);
});

test('T22. jumeau FABRIQUÉ, les mêmes sans gardien (code 3) : personne forcé premier, les lignes seules', () => {
  const membres = [membreFait(1, 'Starting', 2, 1, 50, 4, 0), membreFait(2, 'Starting', 3, 3, 50, 1, 1), membreFait(3, 'Starting', 3, null, null, 8, 2), membreFait(4, 'Starting', 3, 2, 0, 6, 3), membreFait(5, 'Substitute', 4, null, null, 9, 4)];
  assert.deepEqual(J.ordreDuCamp(membres).map((x) => [x.id, x.ord]), [[1, 0], [4, 1], [2, 2], [3, 3], [5, 4]]);
});

test('T30. témoin FABRIQUÉ 4732616, gardien 453730 mis au 2e rang de la composition home et privé de yardFormation : ord 0', () => {
  const rep = feuille(4732616);
  const m = membresDuCamp(rep, 'home');
  const [gk] = m.splice(0, 1);
  delete gk.yardFormation;
  m.splice(1, 0, gk);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([lignePlayers(plan, 453730).ord, ligneFeuille(plan, 453730).ord], [0, 0]);
  assert.equal(lignePlayers(plan, 35341115).ord, 1);
});

test('T30. jumeau FABRIQUÉ 4732616, même retouche et gardien 453730 au code 3 (camp home sans code 1) : personne forcé premier, retenu gardien-non-designe', () => {
  const rep = feuille(4732616);
  const m = membresDuCamp(rep, 'home');
  const [gk] = m.splice(0, 1);
  delete gk.yardFormation;
  gk.position = { id: 3, name: 'Midfielder' };
  m.splice(1, 0, gk);
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['retenu', 'gardien-non-designe']);
  assert.equal(ligneFeuille(plan, 35341115).ord, 0);
  assert.equal(ligneFeuille(plan, 453730).ord, 10);
});

// ============================================================================= T32, T33, T34 : minutes, colonnes, fin non sûre
test('T32. témoin RÉEL 4732616 : sortant de la 32e (71392451) 32 minutes, entrant (51584979) 90 - 32, minutes_365 gardé', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const sortant = lignePlayers(plan, 71392451);
  const entrant = lignePlayers(plan, 51584979);
  assert.deepEqual([sortant.minutes, sortant.sub_out_minute, sortant.starter, sortant.subbed_in], [32, 32, 1, 0]);
  assert.deepEqual([entrant.minutes, entrant.sub_in_minute, entrant.subbed_in, entrant.starter, entrant.sub_out_minute], [58, 32, 1, 0, null]);
  const m365 = (id) => Number(String(stat(rep, id, 30).value).replace("'", ''));
  assert.deepEqual([ligneFeuille(plan, 71392451).minutes_365, ligneFeuille(plan, 71392451).minutes, ligneFeuille(plan, 71392451).sorti_a], [m365(71392451), 32, 32]);
  assert.deepEqual([ligneFeuille(plan, 51584979).minutes_365, ligneFeuille(plan, 51584979).entre_a], [m365(51584979), 32]);
});

test('T32. jumeau FABRIQUÉ 4732616, un jaune ajouté à 51148547 à la 95e (étape 9) : durée 120', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 95, stageId: 9, playerId: 51148547, id: 2, name: 'Yellow Card' }));
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([lignePlayers(plan, 453730).minutes, lignePlayers(plan, 51584979).minutes, lignePlayers(plan, 71392451).minutes], [120, 88, 32]);
});

test('T32. jumeau FABRIQUÉ 4732616 (E2b-1b, M-10), le même jaune à la 95e en étape 10 (prolongation) : durée 120', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 95, stageId: 10, playerId: 51148547, id: 2, name: 'Yellow Card' }));
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([lignePlayers(plan, 453730).minutes, lignePlayers(plan, 51584979).minutes, lignePlayers(plan, 71392451).minutes], [120, 88, 32]);
});

test('T32. témoin FABRIQUÉ 4732616, le fait 1000 de la 32e ôté : le titulaire 71392451 sort à la 32e par la composition de son entrant 51584979 (R7)', () => {
  const rep = feuille(4732616);
  assert.deepEqual([compo(rep, 51584979).substitution.playerId, compo(rep, 51584979).substitution.time, compo(rep, 71392451).substitution], [71392451, 32, undefined]);
  rep.game.events = rep.game.events.filter((e) => e.order !== 4);
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  const sortant = lignePlayers(plan, 71392451);
  const entrant = lignePlayers(plan, 51584979);
  assert.deepEqual([sortant.minutes, sortant.sub_out_minute, entrant.minutes, entrant.sub_in_minute, entrant.subbed_in], [32, 32, 58, 32, 1]);
  assert.equal(deroule(plan).some((e) => e.type === 'substitution' && e.minute === 32), false);
});

test('T33. témoin RÉEL 4732616 : clés des lignes players = side + colonnes de la révision 1, exactement ; 46 et 86 lus', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(J.COLONNES_JOUEURS_365.filter((c) => c.revision !== null && c.revision <= 1).map((c) => c.colonne), COLONNES_R1);
  for (const l of plan.lignesPlayers) assert.deepEqual(Object.keys(l), ['side', ...COLONNES_R1]);
  const l = lignePlayers(plan, 453730);
  assert.deepEqual([l.key_passes, l.recoveries], [Number(stat(rep, 453730, 46).value), Number(stat(rep, 453730, 86).value)]);
  for (const c of J.FAUX_ZEROS_JOUEURS_365) assert.ok(plan.lignesPlayers.every((x) => !(c in x)), c);
  // R34 : les statistiques non lues, en texte dans stats_365 ; les lues jamais.
  const autres = JSON.parse(ligneFeuille(plan, 453730).stats_365);
  assert.ok(autres.some(([type, , valeur]) => type === 30 && valeur === stat(rep, 453730, 30).value), 'Minutes dans stats_365');
  assert.equal(autres.length, compo(rep, 453730).stats.length - compo(rep, 453730).stats.filter((s) => [27, 26, 46, 86].includes(s.type)).length);
  assert.equal(autres.some(([type]) => [27, 26, 46, 86].includes(type)), false);
});

test('T33. jumeau FABRIQUÉ 4732616, statistique 46 ôtée au gardien 453730 : key_passes NULL, pas 0', () => {
  const rep = feuille(4732616);
  compo(rep, 453730).stats = compo(rep, 453730).stats.filter((s) => s.type !== 46);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.equal(lignePlayers(plan, 453730).key_passes, null);
  assert.equal(lignePlayers(plan, 453730).recoveries, Number(stat(rep, 453730, 86).value));
});

test('T33. jumeau FABRIQUÉ 4732616, « Key Passes » renommé « Key Pass » chez 453730 : panne traduction statistique-illisible', () => {
  const rep = feuille(4732616);
  stat(rep, 453730, 46).name = 'Key Pass';
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'traduction', 'statistique-illisible']);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T33. jumeau FABRIQUÉ 4732616, « Ball Recovery » de 453730 à la valeur 1.5 : panne traduction statistique-illisible', () => {
  const rep = feuille(4732616);
  stat(rep, 453730, 86).value = '1.5';
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'traduction', 'statistique-illisible']);
});

// Question 5 du rapport : 365Scores écrit « Goals » d'un tireur de penalty « 1(1Pk) » (un but, dont un penalty).
test('T33. témoin RÉEL 4898890, « Goals » de 148037 à « 1(1Pk) » (penalty de la 70e) : lu 1 but dont 1 penalty, écrit', () => {
  const rep = feuille(4898890);
  assert.equal(stat(rep, 148037, 27).value, '1(1Pk)');
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['ecrit', null, null]);
  assert.deepEqual([lignePlayers(plan, 148037).goals, ligneFeuille(plan, 148037).buts], [1, 1]);
  assert.equal(ligneFeuille(plan, 148037).stats_365?.includes('Pk') ?? false, false);
});

test('T33. jumeau FABRIQUÉ 4898890, « Goals » de 148037 à « 1(0Pk) » ou « 2(1Pk) » : refus buts-discordants ; « 1(1Pen) », ou « 1(1Pk) » sur « Assists » : panne statistique-illisible', () => {
  for (const valeur of ['1(0Pk)', '2(1Pk)', '1(2Pk)']) {
    const rep = feuille(4898890);
    stat(rep, 148037, 27).value = valeur;
    const { plan } = traduire(rep);
    assert.deepEqual([plan.etat, plan.motif, plan.panne], ['refus', 'buts-discordants', null], valeur);
    assert.deepEqual(videDe(plan), VIDE);
  }
  for (const [type, valeur] of [[27, '1(1Pen)'], [27, '1 (1Pk)'], [26, '0(0Pk)']]) {
    const rep = feuille(4898890);
    stat(rep, 148037, type).value = valeur;
    const { plan } = traduire(rep);
    assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'traduction', 'statistique-illisible'], `${type} ${valeur}`);
  }
});

test('T34. témoin FABRIQUÉ 4732616, un but d Atalanta (3086707, 80e) ajouté aux faits sans toucher au score publié : vide fin-non-sure', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'away', { order: 17, gameTime: 80, playerId: 3086707, id: 1, name: 'Goal', subTypeId: 1, subTypeName: 'Field Goal' }));
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['vide', 'fin-non-sure']);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T34. jumeau RÉEL 4732616, feuille cohérente : écrite', () => {
  const { plan } = traduire(feuille(4732616));
  assert.equal(plan.etat, 'ecrit');
  assert.ok(plan.lignesPlayers.length > 0);
});

// ============================================================================= T36 : gardien exclu
/** Le jeu de T36 : un rouge au gardien 453730 à la 85e (ou, sans le rouge, sa sortie pour 66362904), puis un but d'Atalanta à la 88e. */
function jeuDeT36(rep, { rouge = true } = {}) {
  if (rouge) ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 85, playerId: 453730, id: 3, name: 'Red Card' }));
  else ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 85, playerId: 66362904, extraPlayers: [453730], id: 1000, name: 'Substitution' }));
  ajouterBut(rep, 'away', { order: 18, gameTime: 88, playerId: 12643461 });
  return rep;
}

test('T36. témoin FABRIQUÉ 4732616, rouge au gardien 453730 à la 85e puis but d Atalanta (12643461) à la 88e : écrit', () => {
  const { plan } = traduire(jeuDeT36(feuille(4732616)));
  assert.equal(plan.etat, 'ecrit');
  assert.equal(lignePlayers(plan, 453730).goals_conceded, 2);
  assert.equal(lignePlayers(plan, 12643461).goals, 1);
  assert.equal(deroule(plan).find((e) => e.type === 'card' && e.minute === 85).card, 'red');
});

test('T36. jumeau FABRIQUÉ 4732616, même jeu sans le rouge : le gardien 453730 sort à la 85e pour un joueur de champ (66362904) : refus gardiens', () => {
  const { plan } = traduire(jeuDeT36(feuille(4732616), { rouge: false }));
  assert.deepEqual([plan.etat, plan.motif], ['refus', 'gardiens']);
  assert.deepEqual(videDe(plan), VIDE);
});

// ============================================================================= T37 : un témoin par motif de contrôle
const T37 = [
  ['feuille-autre', 'rangée au gameId 4732617', () => ({ rep: feuille(4732616), options: { rangee: { gameId: 4732617 } } })],
  ['hors-champ', 'competitionId 999999', () => { const rep = feuille(4732616); rep.game.competitionId = 999999; return { rep }; }],
  ['fin-differente', 'rangée afterextra', () => ({ rep: feuille(4732616), options: { rangee: { reason: 'afterextra' } } })],
  ['score-different', 'rangée 2-2', () => ({ rep: feuille(4732616), options: { rangee: { score: { home: 2, away: 2 } } } })],
  ['sans-composition', 'titulaires home mis en Substitute', () => {
    const rep = feuille(4732616);
    for (const lm of membresDuCamp(rep, 'home')) if (lm.statusText === 'Starting') Object.assign(lm, { status: 2, statusText: 'Substitute' });
    return { rep };
  }],
  ['buts-incomplets', 'buteur de la 9e en playerId 1 (hors composition)', () => { const rep = feuille(4732616); rep.game.events.find((e) => e.order === 3).playerId = 1; return { rep }; }],
  ['buts-discordants', 'statistique Goals de 66424678 à 2', () => { const rep = feuille(4732616); stat(rep, 66424678, 27).value = '2'; return { rep }; }],
  ['onze', '12 titulaires (66362904 en Starting)', () => { const rep = feuille(4732616); Object.assign(compo(rep, 66362904), { status: 1, statusText: 'Starting' }); return { rep }; }],
  ['onze', 'membre en double (copie du remplaçant 66362904 dans home, 11 titulaires restent)', () => { const rep = feuille(4732616); membresDuCamp(rep, 'home').push(structuredClone(compo(rep, 66362904))); return { rep }; }],
  ['onze', 'remplaçant inconnu (entrant de la 32e en playerId 123)', () => { const rep = feuille(4732616); rep.game.events.find((e) => e.order === 4).playerId = 123; return { rep }; }],
  ['minutes', 'sortie de la 32e mise à la 200e', () => { const rep = feuille(4732616); rep.game.events.find((e) => e.order === 4).gameTime = 200; return { rep }; }],
  ['feuille-autre', 'deux fautes : rangée au gameId 4732617 et competitionId 999999', () => { const rep = feuille(4732616); rep.game.competitionId = 999999; return { rep, options: { rangee: { gameId: 4732617 } } }; }],
  ['buts-discordants', 'deux fautes : Goals de 66424678 à 2 et sortie de la 32e à la 200e', () => {
    const rep = feuille(4732616);
    stat(rep, 66424678, 27).value = '2';
    rep.game.events.find((e) => e.order === 4).gameTime = 200;
    return { rep };
  }]
];
const ETAT_DU_MOTIF = { 'sans-composition': 'vide', 'buts-incomplets': 'vide' };
for (const [motif, retouche, jeu] of T37) {
  test(`T37. témoin FABRIQUÉ 4732616, ${retouche} : ${ETAT_DU_MOTIF[motif] ?? 'refus'} ${motif}, plan vide`, () => {
    const { rep, options = {} } = jeu();
    const { plan } = traduire(rep, options);
    assert.deepEqual([plan.etat, plan.motif], [ETAT_DU_MOTIF[motif] ?? 'refus', motif]);
    assert.deepEqual(plan.motifs, [motif]);
    assert.deepEqual(videDe(plan), VIDE);
    assert.equal(plan.panne, null);
  });
}

test('T37. jumeau RÉEL 4732616, feuille non retouchée : écrite', () => {
  const { plan } = traduire(feuille(4732616));
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['ecrit', null, [], null]);
});

// ============================================================================= T38, T39, T40 : marque, reprise, retrait, dates
/**
 * Les comptes du plan, dans l'ordre, portés à plat dans la marque (R38) ; E2b-1b ajoute `refusees` (n° 4) et les liens par
 * voie (n° 16) ; E2b-1c (amendement C, règle 17) ajoute `fichierRefuse`, juste après `refusees` ; E2b-1d (amendement D,
 * règle 30) ajoute `passesDiscordantes`, juste après `fichierRefuse`.
 */
const COMPTES = ['membres', 'reconnus', 'nonReconnus', 'sansAthlete', 'lignes', 'contradictions', 'cartonsHorsJoueurs', 'refusees', 'fichierRefuse', 'passesDiscordantes', 'liensMain', 'liensNom', 'liensNumeroNomPrenom',
  'sousRegleA', 'sousRegleB', 'sousRegleC', 'sousRegleD', 'sousRegleMononyme', 'mainSansMotCommun', 'mainQuiDelient'];
const T0 = Date.parse('2026-12-20T10:00:00.000Z');
const JOUR = 86_400_000;
const R0 = { matchKey: 'essai-4732616', gameId: 4732616, score: { home: 1, away: 2 }, reason: null, controle: 'espn' };
const marqueDe = (plus = {}) => ({ etat: 'vide', motif: 'fin-non-sure', motifs: ['fin-non-sure'], essais: 1, le: '2026-12-20T10:00:00.000Z', lue_le: '2026-12-20T09:00:00.000Z', gameId: 4732616, revision: 1, score: { home: 1, away: 2 }, fin: null, controle: 'espn', ...plus });
const reprendre = (marque, rangee, revision, maintenantMs) => J.aReprendreJoueurs365(marque, rangee, { revision, maintenantMs });

test('T38. témoin FABRIQUÉ 4732616 (un but de plus, issue vide) : essais 1, 2 à la même révision, 1 sous une autre ; forme de la marque', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'away', { order: 17, gameTime: 80, playerId: 3086707, id: 1, name: 'Goal', subTypeId: 1, subTypeName: 'Field Goal' }));
  const { plan, ctx } = traduire(rep);
  assert.equal(plan.etat, 'vide');
  const m1 = marquer(plan, ctx.rangee);
  const m2 = marquer(plan, ctx.rangee, m1);
  const m3 = marquer(plan, ctx.rangee, m2, 2);
  assert.deepEqual([m1.essais, m2.essais, m3.essais], [1, 2, 1]);
  assert.deepEqual(Object.keys(m1), ['etat', 'motif', 'motifs', 'essais', 'le', 'lue_le', 'gameId', 'revision', 'score', 'fin', 'controle', 'deroule', 'lineups', ...COMPTES]);
  assert.deepEqual([m1.etat, m1.motif, m1.motifs, m1.le, m1.lue_le, m1.gameId, m1.revision, m1.fin, m1.controle], ['vide', 'fin-non-sure', ['fin-non-sure'], LE, LUE, 4732616, 1, null, 'espn']);
  assert.deepEqual(m1.score, { home: 1, away: 2 });
  assert.deepEqual([m1.deroule, m1.lineups], [{ etat: 'absent', sha1: null }, { etat: 'absent', sha1: null }]);
  // Amendement D, règle 30 (jumeau) : avant la l. 1115 (ici fin-non-sure), le compte est null, sa clé présente.
  assert.deepEqual([Object.hasOwn(plan.comptes, 'passesDiscordantes'), plan.comptes.passesDiscordantes, Object.hasOwn(m1, 'passesDiscordantes'), m1.passesDiscordantes], [true, null, true, null]);
});

test('T38. témoin : un écrit marqué porte ses comptes et les sha1 de son déroulé et de sa composition', () => {
  const { plan, ctx } = traduire(feuille(4732616));
  assert.equal(plan.etat, 'ecrit');
  const m = marquer(plan, ctx.rangee);
  assert.deepEqual([m.etat, m.motif, m.motifs, m.essais], ['ecrit', null, [], 1]);
  assert.deepEqual(m.deroule, { etat: 'ecrit', sha1: plan.deroule.sha1 });
  assert.deepEqual(m.lineups, { etat: 'ecrit', sha1: plan.lineups.sha1 });
  assert.deepEqual(Object.keys(plan.comptes), COMPTES);
  for (const k of COMPTES) assert.equal(m[k], plan.comptes[k], k);
  assert.equal(m.lignes, plan.lignesPlayers.length);
  assert.throws(() => marquer({ ...plan, etat: 'panne', panne: 'traduction' }, ctx.rangee));
});

test('T38. témoin : vide relu à 24 h pile, pas de 3e essai, hors-champ jamais à la même révision, score-different revient si le score change', () => {
  assert.equal(reprendre(marqueDe(), R0, 1, T0 + JOUR), true);
  assert.equal(reprendre(marqueDe({ essais: 2 }), R0, 1, T0 + 30 * JOUR), false);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'hors-champ', motifs: ['hors-champ'] }), R0, 1, T0 + 30 * JOUR), false);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'hors-champ', motifs: ['hors-champ'] }), R0, 2, T0), true);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'score-different', motifs: ['score-different'], essais: 2 }), { ...R0, score: { home: 2, away: 2 } }, 1, T0 + 1000), true);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'fin-differente', motifs: ['fin-differente'], essais: 2 }), { ...R0, reason: 'afterextra' }, 1, T0 + 1000), true);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'onze', motifs: ['onze'] }), R0, 1, T0 + JOUR), true);
  for (const etat of ['ecrit', 'retenu']) {
    assert.equal(reprendre(marqueDe({ etat, motif: null, motifs: [] }), R0, 1, T0 + 30 * JOUR), false, etat);
    assert.equal(reprendre(marqueDe({ etat, motif: null, motifs: [] }), R0, 2, T0), true, etat);
  }
  assert.equal(reprendre(null, R0, 1, T0), true);
  assert.equal(reprendre(marqueDe({ etat: 'retire', motif: 'score-corrige' }), R0, 1, T0), true);
});

test('T38. jumeau : chaque borne à 1 s ou 1 essai près', () => {
  assert.equal(reprendre(marqueDe(), R0, 1, T0 + JOUR), true);
  assert.equal(reprendre(marqueDe(), R0, 1, T0 + JOUR - 1000), false);
  assert.equal(reprendre(marqueDe({ essais: 1 }), R0, 1, T0 + 30 * JOUR), true);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'onze', motifs: ['onze'], essais: 2 }), R0, 1, T0 + 30 * JOUR), false);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'onze', motifs: ['onze'] }), R0, 1, T0 + JOUR - 1000), false);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'score-different', motifs: ['score-different'], essais: 2 }), R0, 1, T0 + 1000), false);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'score-different', motifs: ['score-different'], essais: 1 }), R0, 1, T0 + JOUR - 1000), false);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'hors-champ', motifs: ['hors-champ'], revision: 1 }), R0, 1, T0 + 30 * JOUR), false);
  assert.equal(reprendre(marqueDe({ etat: 'refus', motif: 'hors-champ', motifs: ['hors-champ'], revision: 2 }), R0, 2, T0 + 30 * JOUR), false);
});

test('T39. témoin : score changé score-corrige, fin changée à score égal fin-changee, controle divergent divergent', () => {
  const m = marqueDe({ etat: 'ecrit', motif: null, motifs: [] });
  assert.equal(J.motifDeRetrait(m, { ...R0, score: { home: 1, away: 3 } }), 'score-corrige');
  assert.equal(J.motifDeRetrait(m, { ...R0, reason: 'afterextra' }), 'fin-changee');
  assert.equal(J.motifDeRetrait(m, { ...R0, controle: 'divergent' }), 'divergent');
  assert.equal(J.motifDeRetrait({ ...m, etat: 'retenu' }, { ...R0, score: { home: 0, away: 2 } }), 'score-corrige');
  assert.equal(J.motifDeRetrait(m, { ...R0, score: { home: 1, away: 3 }, reason: 'afterextra', controle: 'divergent' }), 'score-corrige');
  assert.equal(J.motifDeRetrait(m, { ...R0, reason: 'afterextra', controle: 'divergent' }), 'fin-changee');
});

test('T39. jumeau : rangée inchangée : null ; une marque vide ou refus : null', () => {
  const m = marqueDe({ etat: 'ecrit', motif: null, motifs: [] });
  assert.equal(J.motifDeRetrait(m, { ...R0, score: { home: 1, away: 3 } }), 'score-corrige');
  assert.equal(J.motifDeRetrait(m, R0), null);
  assert.equal(J.motifDeRetrait({ ...m, etat: 'vide' }, { ...R0, score: { home: 5, away: 5 } }), null);
  assert.equal(J.motifDeRetrait({ ...m, etat: 'refus' }, { ...R0, controle: 'divergent' }), null);
});

const ms = (iso) => Date.parse(iso);
/** E2b-1b (M-12) : classerRangee365 ne lève jamais ; une levée rougit par une assertion, pas par l'erreur elle-même. */
function classe(jour, miseEnService, iso) {
  let c;
  assert.doesNotThrow(() => {
    c = J.classerRangee365(jour, { miseEnService, maintenantMs: ms(iso) });
  }, `classerRangee365(${jour}, ${miseEnService})`);
  return c;
}

test('T40. témoin : M = 2027-01-05 : 01-03 courant, 01-02 dette, 2026-11-29 avant-debut ; dette à 22:59:59 Z le 28/01 ; courant le 15/02 ; M vide : fermee', () => {
  assert.equal(classe('2027-01-03', '2027-01-05', '2027-01-10T12:00:00.000Z'), 'courant');
  assert.equal(classe('2027-01-02', '2027-01-05', '2027-01-10T12:00:00.000Z'), 'dette');
  assert.equal(classe('2026-11-29', '2027-01-05', '2027-01-10T12:00:00.000Z'), 'avant-debut');
  assert.equal(classe('2027-01-02', '2027-01-05', '2027-01-28T22:59:59.000Z'), 'dette');
  assert.equal(classe('2027-02-15', '2027-01-05', '2027-02-15T12:00:00.000Z'), 'courant');
  assert.equal(classe('2027-01-03', '', '2027-01-10T12:00:00.000Z'), 'fermee');
});

test('T40. jumeau : 23:00:00 Z le 28/01 dette-close ; jours voisins', () => {
  assert.equal(classe('2027-01-02', '2027-01-05', '2027-01-28T23:00:00.000Z'), 'dette-close');
  assert.equal(classe('2026-11-30', '2027-01-05', '2027-01-10T12:00:00.000Z'), 'dette');
  assert.equal(classe('2027-01-04', '2027-01-05', '2027-01-10T12:00:00.000Z'), 'courant');
  assert.equal(classe('2026-11-30', '2027-01-05', '2027-01-28T23:00:00.000Z'), 'dette-close');
  assert.equal(classe('2027-01-03', '2027-01-05', '2027-01-28T23:00:00.000Z'), 'courant');
  assert.equal(classe('2026-11-29', '', '2027-01-10T12:00:00.000Z'), 'avant-debut');
  assert.equal(classe('2026-11-30', '', '2027-01-10T12:00:00.000Z'), 'fermee');
  assert.equal(J.BORNE_DETTE_JOUEURS_365, '2027-01-28T23:00:00.000Z');
});

// ============================================================================= T42, T43, T44 : entraîneur, banc, extrait
test('T42. témoin RÉEL 4739286 : le rouge de l entraîneur 29101988 (61e) hors du déroulé, compté', () => {
  const rep = feuille(4739286);
  assert.equal(compo(rep, 29101988).statusText, 'Management');
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.equal(deroule(plan).some((e) => e.type === 'card' && e.minute === 61), false);
  const coach = String(nomDe(rep, 29101988));
  assert.equal(plan.deroule.texte.includes(coach), false);
  assert.equal(JSON.stringify([plan.lignesPlayers, plan.lignesFeuille]).includes(coach), false);
  assert.equal(JSON.parse(plan.lineups.texte).home.coach, coach);
  assert.equal(plan.comptes.cartonsHorsJoueurs, 1);
});

test('T42. jumeau FABRIQUÉ 4739286, le même carton donné au premier défenseur titulaire de son camp (560, home) : écrit au déroulé, plus compté', () => {
  const rep = feuille(4739286);
  assert.equal(rep.game.homeCompetitor.id, 560);
  const joueur = membresDuCamp(rep, 'home').find((lm) => lm.statusText === 'Starting' && lm.position?.id === 2)?.id;
  rep.game.events.find((e) => e.playerId === 29101988).playerId = joueur;
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const k = deroule(plan).find((e) => e.type === 'card' && e.minute === 61);
  assert.deepEqual([k.card, k.player, k.playerId], ['red', nomDe(rep, joueur), idDe(joueur)]);
  assert.equal(plan.comptes.cartonsHorsJoueurs, 0);
});

test('T43. témoin RÉEL 4732616 : banc reconnu (66362904) starter 0, subbed_in 0, minutes et chiffres NULL ; absent (60984293) sans ligne players ; entraîneur (3194440) nulle part', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const b = lignePlayers(plan, 66362904);
  assert.deepEqual([b.starter, b.subbed_in, b.minutes, b.goals, b.assists, b.own_goals, b.sub_in_minute, b.sub_out_minute, b.key_passes, b.recoveries, b.goals_conceded], [0, 0, null, null, null, null, null, null, null, null, null]);
  assert.equal(b.position, 'Defender');
  assert.equal(lignePlayers(plan, 60984293), undefined);
  assert.deepEqual([ligneFeuille(plan, 60984293).statut, ligneFeuille(plan, 66362904).statut, ligneFeuille(plan, 453730).statut], ['absent', 'remplacant', 'titulaire']);
  assert.equal(ligneFeuille(plan, 3194440), undefined);
  assert.equal(plan.lignesPlayers.some((l) => l.name === nomDe(rep, 3194440)), false);
  assert.equal(JSON.parse(plan.lineups.texte).home.coach, nomDe(rep, 3194440));
  assert.equal(plan.comptes.membres, tousLesMembres(rep).length);
});

test('T43. jumeau FABRIQUÉ 4732616, le même (66362904) entré à la 80e pour 35341115 : subbed_in 1, minutes 10', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 80, playerId: 66362904, extraPlayers: [35341115], id: 1000, name: 'Substitution' }));
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const b = lignePlayers(plan, 66362904);
  assert.deepEqual([b.starter, b.subbed_in, b.minutes, b.sub_in_minute, b.goals], [0, 1, 10, 80, 0]);
  assert.deepEqual([lignePlayers(plan, 35341115).minutes, lignePlayers(plan, 35341115).sub_out_minute], [80, 80]);
});

test('T43. jumeau FABRIQUÉ 4732616, statut « Reserve » pour 66362904 : panne traduction statut-inconnu', () => {
  const rep = feuille(4732616);
  compo(rep, 66362904).statusText = 'Reserve';
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'traduction', 'statut-inconnu']);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T44. témoin RÉEL 4732616 : deux extractions, même sha1 ; la réponse et l extrait inchangés ; ni séance ni Management dans l extrait', () => {
  const rep = feuille(4732616);
  const avant = structuredClone(rep);
  const a = J.extraireFeuille365(rep);
  const b = J.extraireFeuille365(rep);
  assert.equal(a.ok, true);
  assert.deepEqual([a.sha1, a.texte], [b.sha1, b.texte]);
  assert.equal(a.sha1, sha1(a.texte));
  assert.deepEqual(JSON.parse(a.texte), a.extrait);
  assert.deepEqual(rep, avant);
  const membres = [...a.extrait.camps.home.membres, ...a.extrait.camps.away.membres];
  assert.equal(membres.length, tousLesMembres(rep).length);
  assert.equal(membres.some((m) => m.statusText === 'Management' || m.id === 3194440), false);
  assert.equal(a.extrait.camps.home.entraineur, nomDe(rep, 3194440));
  assert.deepEqual([a.extrait.gameId, a.extrait.competitionId], [4732616, 17]);
  const ctx = contexteDe(rep);
  const extraitAvant = structuredClone(a.extrait);
  const rangeeAvant = structuredClone(ctx.rangee);
  const effectifsAvant = structuredClone(ctx.effectifs);
  J.traduireFeuille365(a.extrait, ctx);
  assert.deepEqual([a.extrait, ctx.rangee, ctx.effectifs], [extraitAvant, rangeeAvant, effectifsAvant]);
  const s = J.extraireFeuille365(feuille(4887735));
  assert.equal(s.ok, true);
  assert.equal(s.extrait.faits.some((f) => f.stageId === 11), false);
});

// E2b-1b (n° 15, M-11) : la pureté prouvée par l'effet : deux traductions, deux plans égaux ; aucune entrée touchée.
test('T44. témoin RÉEL 4732616 et 4731455 : traduire deux fois : plans égaux ; extrait, rangée, effectifs, corrections, fusions, nomsFotmob inchangés', () => {
  for (const gameId of [4732616, 4731455]) {
    const rep = feuille(gameId);
    const ex = J.extraireFeuille365(rep);
    const corrections = [{ athleteId: 999101, playerId: 'fotmob-99101', raison: 'essai', le: LE }, { athleteId: 999102, playerId: 'fotmob-99101', raison: 'essai', le: LE }];
    const ctx = contexteDe(rep, { corrections, fusions: new Map([['fotmob-99100', 'fotmob-99101']]), nomsFotmob: new Map([['fotmob-99101', 'Nom FotMob']]) });
    const avant = structuredClone({ extrait: ex.extrait, rangee: ctx.rangee, effectifs: ctx.effectifs, corrections: ctx.corrections, fusions: ctx.fusions, nomsFotmob: ctx.nomsFotmob });
    const entrees = () => ({ extrait: ex.extrait, rangee: ctx.rangee, effectifs: ctx.effectifs, corrections: ctx.corrections, fusions: ctx.fusions, nomsFotmob: ctx.nomsFotmob });
    const a = J.traduireFeuille365(ex.extrait, ctx);
    // Amendement C, règle 28 : les entrées comparées après CHACUN des deux appels (deux retouches qui s'annulent ne passent plus).
    assert.deepEqual(entrees(), avant, `${gameId}, après le 1er appel`);
    const b = J.traduireFeuille365(ex.extrait, ctx);
    assert.equal(a.etat, 'ecrit', String(gameId));
    assert.deepEqual(b, a, String(gameId));
    assert.deepEqual(entrees(), avant, `${gameId}, après le 2e appel`);
  }
});

test('T44. jumeau FABRIQUÉ 4732616 sans game.members, puis sans lineups.members away, puis sans game : panne forme, pas d extrait', () => {
  const a = feuille(4732616);
  delete a.game.members;
  const b = feuille(4732616);
  delete b.game.awayCompetitor.lineups.members;
  for (const rep of [a, b, { lastUpdateId: 1 }]) {
    // E2b-1b (M-12) : l'extraction ne lève jamais ; une levée rougit par l'assertion.
    let r;
    assert.doesNotThrow(() => {
      r = J.extraireFeuille365(rep);
    });
    assert.deepEqual([r.ok, r.panne], [false, 'forme']);
    assert.equal('extrait' in r, false);
    assert.equal(typeof r.motif, 'string');
  }
  const plan = J.traduireFeuille365(undefined, contexteDe(feuille(4732616)));
  assert.deepEqual([plan.etat, plan.panne], ['panne', 'forme']);
});

// ============================================================================= T47, T48, T49, T50 : sûreté, déroulé, composition, empreinte
test('T47. témoin RÉEL 4732616 sans effectif (aucun reconnu) : retenu, aucun-reconnu parmi les motifs, jamais écrit', () => {
  const { plan } = traduire(feuille(4732616), { effectifs: { home: [], away: [] } });
  assert.deepEqual([plan.etat, plan.motif], ['retenu', 'gardien']);
  assert.deepEqual(plan.motifs, ['gardien', 'buteur', 'aucun-reconnu']);
  assert.deepEqual(plan.lignesPlayers, []);
  assert.deepEqual([plan.comptes.reconnus, plan.comptes.nonReconnus], [0, plan.comptes.membres]);
});

test('T47. témoin FABRIQUÉ 4732616, défenseur 35341115 titulaire mis au code 1 (deux gardiens titulaires home, tous deux sur le terrain à chaque but adverse) : retenu gardien-non-designe, puis gardiens-douteux, puis controle-du-matin (aucun but encaissé sur les lignes à écrire)', () => {
  const rep = feuille(4732616);
  compo(rep, 35341115).position = { id: 1, name: 'Goalkeeper' };
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'gardien-non-designe', ['gardien-non-designe', 'gardiens-douteux', 'controle-du-matin']]);
  assert.deepEqual(plan.lignesPlayers, []);
});

test('T47. témoin FABRIQUÉ 4732616, gardien 453730 mis au code 2 (camp home sans gardien titulaire) : retenu gardien-non-designe seul', () => {
  const rep = feuille(4732616);
  compo(rep, 453730).position = { id: 2, name: 'Defender' };
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'gardien-non-designe', ['gardien-non-designe']]);
  assert.deepEqual([plan.lignesPlayers, plan.lineups.etat], [[], 'absent']);
  assert.equal(plan.lignesFeuille.length, tousLesMembres(rep).length);
});

test('T47. jumeau RÉEL 4732616, tous reconnus : écrit', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([plan.comptes.reconnus, plan.comptes.nonReconnus, plan.comptes.membres], [tousLesMembres(rep).length, 0, tousLesMembres(rep).length]);
  assert.equal(plan.comptes.lignes, plan.lignesPlayers.length);
});

const FORMES = {
  goal: ['type', 'minute', 'addedTime', 'side', 'player', 'playerId', 'assist', 'ownGoal', 'penalty', 'detail'],
  card: ['type', 'minute', 'addedTime', 'side', 'player', 'playerId', 'card'],
  substitution: ['type', 'minute', 'addedTime', 'side', 'playerIn', 'playerOut'],
  missedpenalty: ['type', 'minute', 'addedTime', 'side', 'player', 'playerId']
};
const REQUISES = { goal: ['player'], card: ['player', 'card'], substitution: ['playerIn', 'playerOut'], missedpenalty: ['player'] };
function verifierLesFormes(rep, ev) {
  const noms = new Set(rep.game.members.map((m) => m.name));
  for (const e of ev) {
    const forme = FORMES[e.type];
    assert.ok(forme, e.type);
    assert.deepEqual(Object.keys(e), forme.filter((k) => k in e), JSON.stringify(e));
    for (const k of ['type', 'minute', 'side', ...REQUISES[e.type]]) assert.ok(k in e, `${k} : ${JSON.stringify(e)}`);
    if ('addedTime' in e) assert.ok(e.addedTime > 0, JSON.stringify(e));
    for (const k of ['player', 'assist', 'playerIn', 'playerOut']) if (k in e) assert.ok(noms.has(e[k]), `${k} : ${e[k]}`);
    if ('playerId' in e) assert.equal(e.player, nomDe(rep, Number(e.playerId.slice('fotmob-9'.length))));
  }
  for (let i = 1; i < ev.length; i++) {
    const a = [ev[i - 1].minute, ev[i - 1].addedTime ?? 0];
    const b = [ev[i].minute, ev[i].addedTime ?? 0];
    assert.ok(a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]), `tri : ${JSON.stringify(ev[i - 1])} puis ${JSON.stringify(ev[i])}`);
  }
}

test('T48. témoin RÉEL 4898890 : formes du déroulé, tri, addedTime > 0 seul, penalty avec detail, penalty manqué de la 90+7, noms 365, sha1 du texte', () => {
  const rep = feuille(4898890);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const ev = deroule(plan);
  verifierLesFormes(rep, ev);
  const pen = ev.find((e) => e.type === 'goal' && e.minute === 70);
  // E2b-1b (M-12) : le but de la 70e d'abord trouvé (une minute décalée rougit ici, par l'assertion).
  assert.ok(pen, 'le but de la 70e au déroulé');
  assert.deepEqual([pen.penalty, pen.detail, pen.player, pen.playerId], [true, 'Penalty', nomDe(rep, 148037), idDe(148037)]);
  const manque = ev.find((e) => e.type === 'missedpenalty');
  assert.deepEqual(manque, { type: 'missedpenalty', minute: 90, addedTime: 7, side: campDuMembre(rep, 148037), player: nomDe(rep, 148037), playerId: idDe(148037) });
  assert.equal(ev.find((e) => e.type === 'goal' && e.minute === 90).addedTime, 8);
  assert.ok(ev.some((e) => e.type === 'substitution'));
  assert.equal(plan.deroule.sha1, sha1(plan.deroule.texte));
  assert.equal(ev.filter((e) => e.type === 'goal').length, 5);
});

test('T48. témoin RÉEL 4757212 : le but annulé de la 39e absent ; RÉEL 4731455 : le csc sans detail', () => {
  const rep = feuille(4757212);
  assert.ok(rep.game.events.some((e) => e.eventType?.id === 11 && e.gameTime === 39));
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const ev = deroule(plan);
  verifierLesFormes(rep, ev);
  assert.equal(ev.some((e) => e.minute === 39), false);
  assert.equal(ev.filter((e) => e.type === 'goal').length, 4);
  const rep2 = feuille(4731455);
  const p2 = traduire(rep2).plan;
  assert.equal(p2.etat, 'ecrit');
  verifierLesFormes(rep2, deroule(p2));
  const csc = deroule(p2).find((e) => e.ownGoal);
  assert.deepEqual(['detail' in csc, 'penalty' in csc], [false, false]);
});

test('T48. jumeau FABRIQUÉ 4732616, but de la 5e mis à 45+2 : minute 45, addedTime 2', () => {
  const rep = feuille(4732616);
  Object.assign(rep.game.events.find((e) => e.order === 1), { gameTime: 45, addedTime: 2 });
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const ev = deroule(plan);
  verifierLesFormes(rep, ev);
  const b = ev.find((e) => e.type === 'goal' && e.player === nomDe(rep, 3086707));
  assert.deepEqual([b.minute, b.addedTime], [45, 2]);
});

test('T49. témoin RÉEL 4732616, rangée sans composition, issue écrite : lineups écrit (formation, entraîneur) avec son sha1', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  assert.equal(plan.lineups.etat, 'ecrit');
  assert.deepEqual(JSON.parse(plan.lineups.texte), { home: { formation: '4-4-2', coach: coachDe(rep, 'home') }, away: { formation: '4-2-3-1', coach: coachDe(rep, 'away') } });
  assert.equal(plan.lineups.sha1, sha1(plan.lineups.texte));
});

test('T49. jumeau : rangée qui a une composition : garde, sans texte ; match retenu : aucune composition', () => {
  const a = traduire(feuille(4732616), { rangee: { lineups: '{"home":{"formation":"4-4-2"}}' } }).plan;
  assert.equal(a.etat, 'ecrit');
  assert.deepEqual([a.lineups.etat, a.lineups.texte, a.lineups.sha1], ['garde', null, null]);
  const b = traduire(feuille(4732616), { sans: [66424678] }).plan;
  assert.equal(b.etat, 'retenu');
  assert.deepEqual([b.lineups.etat, b.lineups.texte, b.lineups.sha1], ['absent', null, null]);
});

test('T50. témoin RÉEL 4732616 : l empreinte suit chaque colonne de la révision 1 ; ligne_ecrite 1 avec empreinte et player_id', () => {
  const { plan } = traduire(feuille(4732616));
  assert.equal(plan.etat, 'ecrit');
  const l = lignePlayers(plan, 453730);
  const e0 = J.empreinteDeLigne(l, 1);
  assert.match(String(e0), /^[0-9a-f]{40}$/);
  assert.equal(ligneFeuille(plan, 453730).empreinte, e0);
  for (const c of COLONNES_R1) {
    const v = l[c];
    const autre = v === null ? 7 : typeof v === 'number' ? v + 1 : `${v}x`;
    assert.notEqual(J.empreinteDeLigne({ ...l, [c]: autre }, 1), e0, c);
  }
  for (const f of plan.lignesFeuille) {
    assert.equal(f.ligne_ecrite === 1, f.empreinte !== null);
    if (f.ligne_ecrite === 1) assert.ok(identiteFotmob(f.player_id));
  }
  assert.equal(plan.lignesFeuille.filter((f) => f.ligne_ecrite === 1).length, plan.lignesPlayers.length);
});

test('T50. jumeau : clés dans un autre ordre : même empreinte ; une clé hors de la révision : même empreinte', () => {
  const { plan } = traduire(feuille(4732616));
  assert.equal(plan.etat, 'ecrit');
  const l = lignePlayers(plan, 453730);
  const e0 = J.empreinteDeLigne(l, 1);
  assert.match(String(e0), /^[0-9a-f]{40}$/);
  assert.equal(J.empreinteDeLigne(Object.fromEntries(Object.entries(l).reverse()), 1), e0);
  assert.equal(J.empreinteDeLigne({ ...l, rating: 9.9, side: 'away' }, 1), e0);
});

// ============================================================================= T52 : deux csc par des non-reconnus
test('T52. témoin FABRIQUÉ 4731455, un 2e csc pour Odense par 3517657 (80e), les deux auteurs de csc ôtés de l effectif : retenu controle-du-matin', () => {
  const rep = feuille(4731455);
  ajouterBut(rep, 'home', { order: 21, gameTime: 80, playerId: 3517657, csc: true });
  assert.equal(finDeMatch365(rep.game).coherent, true);
  const { plan } = traduire(rep, { sans: [71088302, 3517657] });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'controle-du-matin', ['controle-du-matin']]);
  assert.deepEqual(plan.lignesPlayers, []);
});

test('T52. jumeau RÉEL 4731455, un seul csc, son auteur ôté de l effectif : csc-non-releve, écrit', () => {
  const { plan } = traduire(feuille(4731455), { sans: [71088302] });
  assert.equal(plan.etat, 'ecrit');
  assert.ok(plan.lignesPlayers.length > 0);
});

// ============================================================================= T72 : le nom 365 partout, le nom FotMob nulle part
test('T72. témoin FABRIQUÉ 4732616, un e du nom du buteur 66424678 en {E9} dans l effectif : nom 365, nomFotmob de l effectif, même texte 365 en ligne et au but', () => {
  const rep = feuille(4732616);
  const nom = nomDe(rep, 66424678);
  const nomFm = nom.replace('Berisha', `B${L(0xe9)}risha`);
  assert.notEqual(nomFm, nom);
  const effectifs = effectifsDe(rep);
  effectifs.home = effectifs.home.map((l) => (l.player_id === idDe(66424678) ? { ...l, name: nomFm } : l));
  const effectif = J.effectifDuClub(effectifs.home, { dateMatch: '2026-11-30', fusions: new Map() });
  const r = J.reconnaitre(membreDe(rep, 66424678), { dateMatch: '2026-11-30', effectif, corrections: J.lireCorrections([]), nomsFotmob: new Map() });
  assert.deepEqual([r.playerId, r.nom, r.nomFotmob, r.voie, r.raison], [idDe(66424678), nom, nomFm, 'nom', null]);
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  assert.equal(lignePlayers(plan, 66424678).name, nom);
  assert.equal(deroule(plan).find((e) => e.type === 'goal' && e.minute === 9).player, nom);
  assert.equal(deroule(plan).find((e) => e.type === 'substitution' && e.minute === 62 && e.playerOut === nom).playerOut, nom);
  assert.equal((JSON.stringify([plan.lignesPlayers, plan.lignesFeuille]) + plan.deroule.texte).includes(nomFm), false);
});

test('T72. témoin FABRIQUÉ 4732616, jeu de T36 et un e du nom du gardien 453730 en {E9} dans l effectif : R29 voit son rouge (gkSorti 1), écrit', () => {
  const rep = jeuDeT36(feuille(4732616));
  const nom = nomDe(rep, 453730);
  const nomFm = nom.replace('Falcone', `Falcon${L(0xe9)}`);
  assert.notEqual(nomFm, nom);
  const effectifs = effectifsDe(rep);
  effectifs.home = effectifs.home.map((l) => (l.player_id === idDe(453730) ? { ...l, name: nomFm } : l));
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  assert.equal(lignePlayers(plan, 453730).name, nom);
  assert.equal(deroule(plan).find((e) => e.type === 'card' && e.minute === 85).player, nom);
});

test('T72. jumeau RÉEL 4732616, noms égaux : nomFotmob = nom ; les mêmes lignes qu avec la retouche', () => {
  const rep = feuille(4732616);
  const nom = nomDe(rep, 66424678);
  const effectif = J.effectifDuClub(effectifsDe(rep).home, { dateMatch: '2026-11-30', fusions: new Map() });
  const r = J.reconnaitre(membreDe(rep, 66424678), { dateMatch: '2026-11-30', effectif, corrections: J.lireCorrections([]), nomsFotmob: new Map() });
  assert.deepEqual([r.playerId, r.nom, r.nomFotmob, r.voie], [idDe(66424678), nom, nom, 'nom']);
  const retouche = effectifsDe(rep);
  retouche.home = retouche.home.map((l) => (l.player_id === idDe(66424678) ? { ...l, name: nom.replace('Berisha', `B${L(0xe9)}risha`) } : l));
  const a = traduire(feuille(4732616)).plan;
  const b = traduire(feuille(4732616), { effectifs: retouche }).plan;
  assert.equal(a.etat, 'ecrit');
  assert.deepEqual([b.lignesPlayers, b.lignesFeuille, b.deroule, b.lineups], [a.lignesPlayers, a.lignesFeuille, a.deroule, a.lineups]);
});

// ============================================================================= E2b-1b (C-1, amendement B du 22/12/2026) : outils
/** Pose (ou ajoute) la statistique `type` d'un membre, en mémoire. */
function poserStat(rep, id, type, name, value) {
  const lm = compo(rep, id);
  if (!Array.isArray(lm.stats)) lm.stats = [];
  const s = lm.stats.find((x) => x.type === type);
  if (s) s.value = value;
  else lm.stats.push({ type, name, value });
}
const oterStat = (rep, id, type) => {
  const lm = compo(rep, id);
  lm.stats = (Array.isArray(lm.stats) ? lm.stats : []).filter((s) => s.type !== type);
};
const baisserStat = (rep, id, type) => {
  const s = stat(rep, id, type);
  if (!s) return;
  assert.match(String(s.value), /^\d+$/, `statistique ${type} de ${id} : ${s.value}`);
  s.value = String(Number(s.value) - 1);
};
/** Un absent (« Missing ») du camp, hors de l'encadrement au poste { id: 0, name: 'Management' }. */
const absentDuCamp = (rep, side) => membresDuCamp(rep, side).find((lm) => lm.statusText === 'Missing' && lm.position?.id !== 0)?.id;
/** Un membre du banc qui n'entre pas : ni fait 1000, ni `substitution`. */
function bancNonEntre(rep, side) {
  const entrants = new Set(faitsDe(rep, 1000).map((e) => e.playerId));
  return membresDuCamp(rep, side).find((lm) => lm.statusText === 'Substitute' && !entrants.has(lm.id) && !lm.substitution)?.id;
}
/** Un titulaire de champ (pas au code 1) d'un camp, hors `sans`. */
const titulaireDeChamp = (rep, side, sans = []) => membresDuCamp(rep, side).find((lm) => lm.statusText === 'Starting' && lm.position?.id !== 1 && !sans.includes(lm.id))?.id;
/** Le but de la 9e de 4732616 (ordre 3, home). */
function but9(rep) {
  const b = rep.game.events.find((e) => e.order === 3);
  assert.deepEqual([b.eventType.id, b.gameTime, campDuMembre(rep, b.playerId)], [1, 9, 'home']);
  return b;
}
/** Change le buteur d'un but ; la statistique « Goals » de l'ancien baisse de 1. */
function changerDeButeur(rep, b, id) {
  baisserStat(rep, b.playerId, 27);
  b.playerId = id;
}
/** Change (ou ôte, `id` undefined) le passeur d'un but ; la statistique « Assists » de l'ancien baisse de 1. */
function changerDePasseur(rep, b, id) {
  if (Array.isArray(b.extraPlayers) && b.extraPlayers.length) baisserStat(rep, b.extraPlayers[0], 26);
  if (id === undefined) delete b.extraPlayers;
  else b.extraPlayers = [id];
}

// ============================================================================= T74 : B1, l'encadrement au poste { id: 0, name: 'Management' }
const ARTETA = 82034;
/** Un titulaire remplacé (sortant d'un fait 1000) du camp, ni gardien, ni buteur, ni passeur, ni carton. */
function titulaireRemplace(rep, side) {
  const buts = faitsDe(rep, 1);
  const marques = new Set([...buts.map((e) => e.playerId), ...buts.map((e) => e.extraPlayers?.[0]), ...faitsDe(rep, 2).map((e) => e.playerId), ...faitsDe(rep, 3).map((e) => e.playerId)]);
  return faitsDe(rep, 1000).map((e) => e.extraPlayers?.[0]).find((id) => campDuMembre(rep, id) === side && compo(rep, id)?.statusText === 'Starting' && compo(rep, id)?.position?.id !== 1 && !marques.has(id));
}

test('T74. témoin RÉEL 4741979 (B1), le membre 82034 (Missing, poste { id: 0, name: Management }) : plus de panne poste-inconnu ; hors de l extrait ; camp away à 22 membres (11, 9, 2) ; entraîneur inchangé', (t) => {
  const rep = feuille(4741979);
  const lm = compo(rep, ARTETA);
  t.diagnostic(`B1 4741979 : 82034 ${JSON.stringify({ statusText: lm?.statusText, position: lm?.position, formation: lm?.formation, camp: campDuMembre(rep, ARTETA) })}`);
  t.diagnostic(`B1 4741979 away : ${JSON.stringify(membresDuCamp(rep, 'away').map((x) => [x.id, x.statusText, x.position?.id ?? null, x.position?.name ?? null]))}`);
  const sim = feuille(4741979);
  const away = membresDuCamp(sim, 'away');
  away.splice(away.findIndex((x) => x.id === ARTETA), 1);
  const ps = traduire(sim).plan;
  t.diagnostic(`B1 4741979 simulé (82034 ôté de la composition) : ${ps.etat} ${ps.motif} ${ps.panne} ${JSON.stringify(ps.motifs)}`);
  const sortant = titulaireRemplace(sim, 'away') ?? titulaireRemplace(sim, 'home');
  if (sortant !== undefined) {
    for (const side of CAMPS) {
      const m = membresDuCamp(sim, side);
      if (m.some((x) => x.id === sortant)) m.splice(m.findIndex((x) => x.id === sortant), 1);
    }
    const p2 = traduire(sim).plan;
    t.diagnostic(`B1 4741979 simulé, le titulaire remplacé ${sortant} ôté aussi : ${p2.etat} ${p2.motif} ${p2.panne}`);
  }
  const { ex, plan } = traduire(rep);
  t.diagnostic(`B1 4741979 issue : ${plan.etat} ${plan.motif} ${plan.panne} ${JSON.stringify(plan.motifs)}`);
  assert.notEqual(plan.motif, 'poste-inconnu');
  assert.equal(ex.ok, true);
  const membres = ex.extrait.camps.away.membres;
  assert.equal(membres.some((m) => m.id === ARTETA), false);
  const parStatut = (s) => membres.filter((m) => m.statusText === s).length;
  assert.deepEqual([membres.length, parStatut('Starting'), parStatut('Substitute'), parStatut('Missing')], [22, 11, 9, 2]);
  const premier = membresDuCamp(rep, 'away').find((x) => x.statusText === 'Management' && typeof nomDe(rep, x.id) === 'string' && nomDe(rep, x.id) !== '');
  assert.equal(ex.extrait.camps.away.entraineur, premier ? nomDe(rep, premier.id) : null);
  assert.notEqual(ex.extrait.camps.away.entraineur, nomDe(rep, ARTETA));
  assert.equal(plan.lignesFeuille.some((l) => l.membre_id === ARTETA), false);
  assert.equal(plan.comptes.membres, tousLesMembres(rep).length - 1);
  assert.deepEqual([lm.statusText, lm.position], ['Missing', { id: 0, name: 'Management' }]);
});

for (const [position, quoi] of [[{ id: 0, name: 'Coach' }, 'code 0, autre nom'], [{ id: 5, name: 'Management' }, 'nom Management, autre code']]) {
  test(`T74. jumeau FABRIQUÉ 4741979, poste de 82034 mis à { id: ${position.id}, name: ${position.name} } (${quoi}) : panne traduction poste-inconnu, plan vide`, () => {
    const rep = feuille(4741979);
    compo(rep, ARTETA).position = position;
    const { plan } = traduire(rep);
    assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'traduction', 'poste-inconnu']);
    assert.deepEqual(videDe(plan), VIDE);
  });
}

test('T74. jumeau FABRIQUÉ 4741979, un titulaire remplacé (sortant d un fait 1000, ni buteur, ni passeur, ni carton) mis au poste { id: 0, name: Management } : hors de l extrait, son remplacement vise un membre hors du camp : refus onze, plan vide', () => {
  const rep = feuille(4741979);
  const sortant = titulaireRemplace(rep, 'away') ?? titulaireRemplace(rep, 'home');
  assert.ok(sortant, 'un titulaire remplacé');
  compo(rep, sortant).position = { id: 0, name: 'Management' };
  const { ex, plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['refus', 'onze']);
  assert.equal([...ex.extrait.camps.home.membres, ...ex.extrait.camps.away.membres].some((m) => m.id === sortant), false);
  assert.deepEqual(videDe(plan), VIDE);
});

// ----------------------------------------------------------------------------- amendement C, règle 24 : la garde de statut de B1
const MANAGEMENT = () => ({ id: 0, name: 'Management' });
const CLES_DU_CAMP = ['id', 'nom', 'formation', 'entraineur', 'membres'];
/** Un titulaire NON remplacé du camp : ni gardien, ni buteur, ni passeur, ni carton, ni sortant d'un fait 1000 ou d'une substitution. */
function titulaireNonRemplace(rep, side) {
  const buts = faitsDe(rep, 1);
  const marques = new Set([...buts.map((e) => e.playerId), ...buts.map((e) => e.extraPlayers?.[0]), ...faitsDe(rep, 2).map((e) => e.playerId), ...faitsDe(rep, 3).map((e) => e.playerId)]);
  const sortants = new Set([...faitsDe(rep, 1000).map((e) => e.extraPlayers?.[0]), ...membresDuCamp(rep, side).map((lm) => lm.substitution?.playerId)]);
  return membresDuCamp(rep, side).find((lm) => lm.statusText === 'Starting' && lm.position?.id !== 1 && !marques.has(lm.id) && !sortants.has(lm.id))?.id;
}

// Amendement C, règle 24 : le jumeau ci-dessus est désormais refusé deux fois (le sortant, titulaire, est un encadré en
// jeu) ; le mutant « sortant hors du camp accepté » (mutants-e2b1b.json l. 7) y survit. Témoin de plus, sans encadré.
test('T74. témoin FABRIQUÉ 4732616 (amendement C, règle 24, témoin de plus pour le n° 7), le fait 1000 de la 32e dont le sortant est un titulaire away, aucun encadré : refus onze, plan vide', () => {
  const rep = feuille(4732616);
  const r = rep.game.events.find((e) => e.order === 4);
  assert.deepEqual([r.eventType.id, r.playerId, r.extraPlayers?.[0]], [1000, 51584979, 71392451]);
  const ailleurs = titulaireDeChamp(rep, 'away');
  assert.equal(campDuMembre(rep, ailleurs), 'away');
  r.extraPlayers = [ailleurs];
  const { ex, plan } = traduire(rep);
  assert.equal(CAMPS.some((s) => Object.hasOwn(ex.extrait.camps[s], 'encadresEnJeu')), false);
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['refus', 'onze', null]);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T74. témoin FABRIQUÉ 4732616 (amendement C, règle 24), un titulaire non remplacé (ni gardien, buteur, passeur ni carton) mis au poste { id: 0, name: Management } : refus onze, plan vide ; trace encadresEnJeu dans son camp', () => {
  const rep = feuille(4732616);
  const id = titulaireNonRemplace(rep, 'home');
  assert.ok(id, 'un titulaire non remplacé');
  compo(rep, id).position = MANAGEMENT();
  const { ex, plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['refus', 'onze', null]);
  assert.deepEqual(videDe(plan), VIDE);
  assert.equal(ex.extrait.camps.home.membres.some((m) => m.id === id), false);
  assert.deepEqual([Object.keys(ex.extrait.camps.home), ex.extrait.camps.home.encadresEnJeu], [[...CLES_DU_CAMP, 'encadresEnJeu'], [id]]);
  assert.deepEqual(Object.keys(ex.extrait.camps.away), CLES_DU_CAMP);
});

test('T74. témoin FABRIQUÉ 4732616 (règle 24), le fait 1000 de la 32e ôté : l entrant 51584979, entré par sa seule substitution (ni buteur ni passeur), mis au poste { id: 0, name: Management } : refus onze, plan vide', () => {
  const rep = feuille(4732616);
  rep.game.events = rep.game.events.filter((e) => e.order !== 4);
  const lm = compo(rep, 51584979);
  assert.deepEqual([lm.statusText, lm.substitution?.playerId, faitsDe(rep, 1000).some((e) => e.playerId === 51584979)], ['Substitute', 71392451, false]);
  assert.equal(faitsDe(rep, 1).some((e) => e.playerId === 51584979 || e.extraPlayers?.[0] === 51584979), false);
  lm.position = MANAGEMENT();
  const { ex, plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['refus', 'onze', null]);
  assert.deepEqual(videDe(plan), VIDE);
  assert.deepEqual(ex.extrait.camps.home.encadresEnJeu, [51584979]);
});

test('T74. jumeau FABRIQUÉ 4732616 (règle 24), le gardien du banc 4874984, non entré, mis au poste { id: 0, name: Management } : hors de l extrait, écrit ; un camp sans encadré en jeu a exactement les clés id, nom, formation, entraineur, membres (4741979 réel compris)', () => {
  const rep = feuille(4732616);
  assert.deepEqual([compo(rep, 4874984).statusText, faitsDe(rep, 1000).some((e) => e.playerId === 4874984), compo(rep, 4874984).substitution ?? null], ['Substitute', false, null]);
  compo(rep, 4874984).position = MANAGEMENT();
  const { ex, plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  assert.equal(ex.extrait.camps.home.membres.some((m) => m.id === 4874984), false);
  for (const side of CAMPS) assert.deepEqual(Object.keys(ex.extrait.camps[side]), CLES_DU_CAMP, side);
  const reel = J.extraireFeuille365(feuille(4741979));
  for (const side of CAMPS) assert.deepEqual(Object.keys(reel.extrait.camps[side]), CLES_DU_CAMP, `4741979 ${side}`);
  const p4741979 = traduire(feuille(4741979)).plan;
  assert.deepEqual([p4741979.etat, p4741979.motif, p4741979.panne], ['ecrit', null, null]);
});

// ============================================================================= T75 : B2, deux rouges à un membre écrit
/** Un yellowred (70e) puis un red (75e) FABRIQUÉS pour un membre ; `seul` : le red seul. */
function rougesPour(rep, side, playerId, { seul = false } = {}) {
  if (!seul) ajouter(rep, fait(rep, side, { order: 17, gameTime: 70, playerId, id: 3, name: 'Red Card', subTypeId: 21, subTypeName: 'Second Yellow' }));
  ajouter(rep, fait(rep, side, { order: 18, gameTime: 75, playerId, id: 3, name: 'Red Card' }));
  return rep;
}

test('T75. témoin FABRIQUÉ 4732616 (B2), le titulaire reconnu 51148547 a un yellowred (70e) puis un red (75e) : retenu controle-du-matin', () => {
  const { plan } = traduire(rougesPour(feuille(4732616), 'home', 51148547));
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'controle-du-matin', ['controle-du-matin']]);
  assert.deepEqual(plan.lignesPlayers, []);
  assert.equal(ligneFeuille(plan, 51148547).rouge, 2);
});

test('T75. jumeau FABRIQUÉ 4732616, le même 51148547 avec un seul red (75e) : écrit, comme avant B2', () => {
  const { plan } = traduire(rougesPour(feuille(4732616), 'home', 51148547, { seul: true }));
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['ecrit', null, []]);
  assert.equal(ligneFeuille(plan, 51148547).rouge, 1);
});

test('T75. jumeau FABRIQUÉ 4732616 (sens d « écrit »), le remplaçant non entré 66362904, reconnu, à deux rouges : écrit', () => {
  const rep = feuille(4732616);
  assert.equal(bancNonEntre(rep, 'home') !== undefined, true);
  const { plan } = traduire(rougesPour(rep, 'home', 66362904));
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['ecrit', null, []]);
  assert.deepEqual([ligneFeuille(plan, 66362904).rouge, ligneFeuille(plan, 66362904).statut, lignePlayers(plan, 66362904).subbed_in], [2, 'remplacant', 0]);
});

test('T75. jumeau FABRIQUÉ 4732616 (sens d « écrit », M-13 k), le titulaire 51148547 non reconnu (ôté de l effectif) à deux rouges : écrit', () => {
  const { plan } = traduire(rougesPour(feuille(4732616), 'home', 51148547), { sans: [51148547] });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['ecrit', null, []]);
  assert.deepEqual([ligneFeuille(plan, 51148547).rouge, ligneFeuille(plan, 51148547).player_id], [2, null]);
});

// ============================================================================= T76 : les passes décisives en valeur (n° 2, B-2)
const passesDe = (rep) => faitsDe(rep, 1).filter((e) => !estCsc(e) && Array.isArray(e.extraPlayers) && e.extraPlayers.length > 0 && compo(rep, e.extraPlayers[0]));

test('T76. témoin RÉEL 4732616 et 4898890 : chaque passe décisive (extraPlayers[0] d un but hors csc) : assists et passes_dec du passeur = sa statistique 26 (> 0) ; assist du déroulé = son nom 365', () => {
  let vues = 0;
  for (const gameId of [4732616, 4898890]) {
    const rep = feuille(gameId);
    const { plan } = traduire(rep);
    assert.equal(plan.etat, 'ecrit', String(gameId));
    const ev = deroule(plan);
    for (const b of passesDe(rep)) {
      const passeur = b.extraPlayers[0];
      const valeur = Number(stat(rep, passeur, 26)?.value);
      assert.ok(valeur > 0, `${gameId} : « Assists » de ${passeur}`);
      assert.deepEqual([lignePlayers(plan, passeur)?.assists, ligneFeuille(plan, passeur)?.passes_dec], [valeur, valeur], `${gameId} : ${passeur}`);
      const e = ev.find((x) => x.type === 'goal' && x.minute === b.gameTime && x.player === nomDe(rep, b.playerId));
      assert.ok(e, `${gameId} : but de la ${b.gameTime}e`);
      assert.equal(e.assist, nomDe(rep, passeur));
      vues++;
    }
  }
  assert.ok(vues > 0, 'au moins une passe décisive');
});

test('T76. jumeau RÉEL 4732616 et 4898890 : l assist n est pas le buteur ; le buteur n a pas de passe de plus (ses assists = sa statistique 26)', () => {
  let vues = 0;
  for (const gameId of [4732616, 4898890]) {
    const rep = feuille(gameId);
    const { plan } = traduire(rep);
    assert.equal(plan.etat, 'ecrit', String(gameId));
    for (const b of passesDe(rep)) {
      const e = deroule(plan).find((x) => x.type === 'goal' && x.minute === b.gameTime && x.player === nomDe(rep, b.playerId));
      assert.ok(e && e.assist !== e.player, `${gameId} : ${b.gameTime}e`);
      assert.equal(lignePlayers(plan, b.playerId)?.assists, Number(stat(rep, b.playerId, 26)?.value ?? 0), `${gameId} : buteur ${b.playerId}`);
      vues++;
    }
  }
  assert.ok(vues > 0);
});

// ============================================================================= T79 : but, passe ou csc d'un membre qui n'a pas joué (n° 5, I-3)
const T79 = [
  ['le remplaçant non entré 66362904 mis buteur de la 9e, « Goals » 1', (rep) => {
    changerDeButeur(rep, but9(rep), 66362904);
    poserStat(rep, 66362904, 27, 'Goals', '1');
  }],
  ['un absent home mis buteur de la 9e, « Goals » 1', (rep) => {
    const id = absentDuCamp(rep, 'home');
    assert.ok(id, 'un absent home');
    changerDeButeur(rep, but9(rep), id);
    poserStat(rep, id, 27, 'Goals', '1');
  }],
  ['le remplaçant non entré 66362904 mis passeur de la 9e, « Assists » 1', (rep) => {
    changerDePasseur(rep, but9(rep), 66362904);
    poserStat(rep, 66362904, 26, 'Assists', '1');
  }],
  ['le but de la 9e changé en csc d un remplaçant away non entré', (rep) => {
    const b = but9(rep);
    changerDePasseur(rep, b, undefined);
    changerDeButeur(rep, b, bancNonEntre(rep, 'away'));
    b.eventType = { ...b.eventType, subTypeId: 2, subTypeName: 'Own Goal' };
  }]
];
for (const [retouche, faire] of T79) {
  test(`T79. témoin FABRIQUÉ 4732616, ${retouche} : refus onze, plan vide`, () => {
    const rep = feuille(4732616);
    assert.ok(bancNonEntre(rep, 'away'));
    assert.deepEqual([compo(rep, 66362904).statusText, faitsDe(rep, 1000).some((e) => e.playerId === 66362904), compo(rep, 66362904).substitution ?? null], ['Substitute', false, null]);
    faire(rep);
    const { plan } = traduire(rep);
    assert.deepEqual([plan.etat, plan.motif, plan.panne], ['refus', 'onze', null]);
    assert.deepEqual(videDe(plan), VIDE);
  });
}

test('T79. jumeau FABRIQUÉ 4732616, le même remplaçant 66362904 entré à la 8e (fait 1000, pour 35341115) puis buteur de la 9e : écrit, goals 1', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 8, playerId: 66362904, extraPlayers: [35341115], id: 1000, name: 'Substitution' }));
  changerDeButeur(rep, but9(rep), 66362904);
  poserStat(rep, 66362904, 27, 'Goals', '1');
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  assert.deepEqual([lignePlayers(plan, 66362904).goals, lignePlayers(plan, 66362904).subbed_in, lignePlayers(plan, 66362904).minutes], [1, 1, 82]);
});

// ============================================================================= T80 : gardien exclu sans carton en base (n° 6, I-4)
test('T80. témoin FABRIQUÉ 4732616, rouge au gardien 453730 à la 85e (aucun but ensuite), rangée qui garde un déroulé sans ce carton : retenu controle-du-matin', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 85, playerId: 453730, id: 3, name: 'Red Card' }));
  const { plan } = traduire(rep, { rangee: { events: '[]' } });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'controle-du-matin', ['controle-du-matin']]);
  assert.deepEqual([plan.lignesPlayers, plan.deroule.etat], [[], 'garde']);
});

test('T80. témoin FABRIQUÉ 4888750 aligné (After ET), rouge au gardien titulaire home à la 119e, rangée afterextra (déroulé interdit, rien en base) : retenu controle-du-matin', () => {
  const rep = prolongeAligne();
  const gardien = membresDuCamp(rep, 'home').find((lm) => lm.statusText === 'Starting' && lm.position?.id === 1).id;
  ajouter(rep, fait(rep, 'home', { order: 990, gameTime: 119, stageId: 10, playerId: gardien, id: 3, name: 'Red Card' }));
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'controle-du-matin', ['controle-du-matin']]);
  assert.deepEqual([plan.lignesPlayers, plan.deroule.etat, plan.deroule.texte], [[], 'interdit', null]);
});

test('T80. jumeau FABRIQUÉ 4732616 (sens d « écrit »), rouge au gardien remplaçant non entré 4874984 à la 85e, même rangée : écrit', () => {
  const rep = feuille(4732616);
  assert.deepEqual([compo(rep, 4874984).statusText, compo(rep, 4874984).position?.id, faitsDe(rep, 1000).some((e) => e.playerId === 4874984)], ['Substitute', 1, false]);
  ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 85, playerId: 4874984, id: 3, name: 'Red Card' }));
  const { plan } = traduire(rep, { rangee: { events: '[]' } });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['ecrit', null, []]);
  assert.equal(ligneFeuille(plan, 4874984).rouge, 1);
});

test('T80. jumeau FABRIQUÉ 4732616, le même rouge, rangée sans déroulé (le rouge est au déroulé écrit) : écrit', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: 17, gameTime: 85, playerId: 453730, id: 3, name: 'Red Card' }));
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  assert.equal(deroule(plan).find((e) => e.type === 'card' && e.minute === 85).player, nomDe(rep, 453730));
  assert.equal(lignePlayers(plan, 453730).goals_conceded, 2);
});

// Amendement C, règle 26 : le n° 6 regarde le seul gardien (vert par nature ; rouge sous le mutant « poste non regardé »).
test('T80. témoin FABRIQUÉ 4888750 aligné (After ET), rangée afterextra, rouge à la 119e à un titulaire de champ reconnu non remplacé : écrit (le n° 6 au seul gardien)', () => {
  const rep = prolongeAligne();
  const joueur = titulaireNonRemplace(rep, 'home');
  assert.ok(joueur, 'un titulaire de champ non remplacé');
  assert.notEqual(compo(rep, joueur).position?.id, 1);
  ajouter(rep, fait(rep, 'home', { order: 990, gameTime: 119, stageId: 10, playerId: joueur, id: 3, name: 'Red Card' }));
  const { ctx, plan } = traduire(rep, { rangee: { reason: 'afterextra' } });
  assert.equal(ctx.rangee.reason, 'afterextra');
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['ecrit', null, []]);
  assert.deepEqual([lignePlayers(plan, joueur).position === 'Goalkeeper', ligneFeuille(plan, joueur).rouge, plan.deroule.etat], [false, 1, 'interdit']);
});

// ============================================================================= T81 : le recensement des feuilles gardées (n° 8, I-6)
const PROLONGEES = ['afterextra', 'afterpenalties'];
/** Les comptes demandés pour l'orchestrateur, sur l'extrait d'une feuille (et ses faits bruts pour la séance). */
function mesurerLaFeuille(gameId, rep, ex, c) {
  const faits = ex.faits;
  const remplacements = faits.filter((f) => f.eventType?.id === 1000);
  const entrants = new Set(remplacements.map((f) => f.playerId));
  const sortants = new Set(remplacements.map((f) => f.extraPlayers?.[0]));
  const membres = new Map();
  for (const side of CAMPS) for (const m of ex.camps[side].membres) if (!membres.has(m.id)) membres.set(m.id, m);
  const aJoue = (m) => m.statusText === 'Starting' || (m.statusText === 'Substitute' && (entrants.has(m.id) || m.substitution !== null));
  const campDe = (cid) => (cid === ex.camps.home.id ? 'home' : cid === ex.camps.away.id ? 'away' : null);
  for (const side of CAMPS) {
    const n = ex.camps[side].membres.filter((m) => m.statusText === 'Starting').length;
    if (n < 11) c.campsMoinsDe11[`${gameId} ${side}`] = n;
  }
  for (const id of entrants) if (sortants.has(id)) c.entrantsRessortis.push(`${gameId} ${id}`);
  if (faits.some((f) => Number(f.gameTime) > 90) && !PROLONGEES.includes(ex.fin.reason)) c.apres90SansFinProlongee.push(gameId);
  for (const e of rep.game.events ?? []) if (e.stageId !== 11 && (e.statusId === 11 || Number(e.gameTime) > 120)) c.seanceSansEtape11.push(`${gameId} ${e.order}`);
  for (const f of faits.filter((x) => x.eventType?.id === 1)) {
    const csc = f.eventType.subTypeId === 2 || /own\s*goal/i.test(String(f.eventType.subTypeName ?? ''));
    const credite = campDe(f.competitorId);
    const auteur = membres.get(f.playerId);
    const passeur = csc ? undefined : membres.get(f.extraPlayers?.[0]);
    if ([auteur, passeur].some((m) => m && !aJoue(m))) c.n5NonJoueurAuBut.push(`${gameId} ${f.order}`);
    if ((auteur && (csc ? auteur.side === credite : auteur.side !== credite)) || (passeur && passeur.side !== credite)) c.n11CampFaux.push(`${gameId} ${f.order}`);
  }
  const rouges = new Map();
  for (const f of faits.filter((x) => x.eventType?.id === 3)) rouges.set(f.playerId, (rouges.get(f.playerId) ?? 0) + 1);
  for (const [id, n] of rouges) {
    const m = membres.get(id);
    if (m && aJoue(m) && n > 1) c.b2DeuxRouges.push(`${gameId} ${id}`);
    if (m && aJoue(m) && m.positionId === 1 && PROLONGEES.includes(ex.fin.reason)) c.n6GardienExcluProlonge.push(`${gameId} ${id}`);
  }
  // Amendement C, règle 24 : les buts hors csc dont le passeur (premier extraPlayers) n'est pas membre de l'extrait.
  for (const f of faits.filter((x) => x.eventType?.id === 1)) {
    const csc = f.eventType.subTypeId === 2 || /own\s*goal/i.test(String(f.eventType.subTypeName ?? ''));
    const passeur = csc ? null : f.extraPlayers?.[0] ?? null;
    if (passeur !== null && !membres.has(passeur)) c.passeurHorsMembres.push(`${gameId} ${f.order}`);
  }
  // Amendement C, règle 25 : deux jaunes ou plus sans rouge ; deux faits rouges (banc compris) ; gardien exclu qui a joué, tous matchs.
  const jaunes = new Map();
  for (const f of faits.filter((x) => x.eventType?.id === 2)) jaunes.set(f.playerId, (jaunes.get(f.playerId) ?? 0) + 1);
  for (const [id, n] of jaunes) if (membres.has(id) && n >= 2 && !rouges.has(id)) c.deuxJaunesSansRouge.push(`${gameId} ${id}`);
  for (const [id, n] of rouges) {
    const m = membres.get(id);
    if (m && n >= 2) c.deuxFaitsRouges.push(`${gameId} ${id}`);
    if (m && aJoue(m) && m.positionId === 1) c.gardienExcluAyantJoue.push(`${gameId} ${id}`);
  }
}
/** Les comptes du recensement, vides (amendement C, règles 24 et 25 : quatre comptes neufs à la fin). */
const comptesDuRecensement = () => ({ campsMoinsDe11: {}, entrantsRessortis: [], apres90SansFinProlongee: [], seanceSansEtape11: [], n5NonJoueurAuBut: [], n11CampFaux: [], b2DeuxRouges: [], n6GardienExcluProlonge: [],
  passeurHorsMembres: [], deuxJaunesSansRouge: [], deuxFaitsRouges: [], gardienExcluAyantJoue: [] });

// ----------------------------------------------------------------------------- amendement C, règle 20 : la cause des refus buts-discordants
const BUTS_DONT_PENALTIES = /^(\d+)\((\d+)Pk\)$/;
/** La statistique `type` d'un membre de l'extrait, lue comme R34 : { n, penalties } (« N(PPk) » pour le type 27) ; null sans elle. */
function statLue(m, type) {
  const s = (Array.isArray(m.stats) ? m.stats : []).find((x) => Number(x?.type) === type);
  if (!s) return null;
  const texte = String(s.value);
  const dont = type === 27 ? BUTS_DONT_PENALTIES.exec(texte) : null;
  if (dont) return { n: Number(dont[1]), penalties: Number(dont[2]) };
  return /^\d+$/.test(texte) ? { n: Number(texte), penalties: null } : null;
}
/**
 * La cause d'un refus `buts-discordants` (J l. 765-767), sur l'extrait, dans l'ordre de la décision 4 : « Goals » si la
 * statistique 27 d'un membre diffère de ses buts hors csc ; sinon « penalties » (PP contre ses buts sur penalty) ; sinon
 * « Assists seul » (statistique 26 contre ses passes, premier extraPlayers hors csc) ; sinon « autre » (camp faux compris).
 */
function causeDuRefus(ex) {
  const membres = CAMPS.flatMap((s) => ex.camps[s].membres);
  const hors = ex.faits.filter((f) => Number(f.eventType?.id) === 1 && !(Number(f.eventType?.subTypeId) === 2 || /own\s*goal/i.test(String(f.eventType?.subTypeName ?? ''))));
  const differe = (lu, compte) => lu !== null && lu !== undefined && lu !== compte;
  const butsDe = (m) => hors.filter((f) => f.playerId === m.id);
  if (membres.some((m) => differe(statLue(m, 27)?.n, butsDe(m).length))) return 'Goals';
  if (membres.some((m) => differe(statLue(m, 27)?.penalties, butsDe(m).filter((f) => Number(f.eventType?.subTypeId) === 3).length))) return 'penalties';
  if (membres.some((m) => differe(statLue(m, 26)?.n, hors.filter((f) => (Array.isArray(f.extraPlayers) ? f.extraPlayers[0] : undefined) === m.id).length))) return 'Assists seul';
  return 'autre';
}
/**
 * Amendement E, n° 8 (M-11, décision 5) : chaque buteur membre d'un but de sous-type 3 hors csc (J l. 662-663) dont la
 * statistique 27 n'a pas la forme « N(PPk) » (statLue) : « gameId membreId valeur » (valeur : le texte de la statistique,
 * « absente » sans elle), une fois par buteur, dans l'ordre des faits.
 */
function penaltiesSansPk(gameId, ex) {
  const membres = new Map(CAMPS.flatMap((s) => ex.camps[s].membres).map((m) => [m.id, m]));
  const vus = new Set();
  const out = [];
  for (const f of ex.faits) {
    if (Number(f.eventType?.id) !== 1 || Number(f.eventType?.subTypeId) !== 3 || /own\s*goal/i.test(String(f.eventType?.subTypeName ?? ''))) continue;
    const m = membres.get(f.playerId);
    if (!m || vus.has(m.id) || statLue(m, 27)?.penalties != null) continue;
    vus.add(m.id);
    const brute = (Array.isArray(m.stats) ? m.stats : []).find((x) => Number(x?.type) === 27);
    out.push(`${gameId} ${m.id} ${brute ? String(brute.value) : 'absente'}`);
  }
  return out;
}
/**
 * Chaque feuille-*.json du dossier (readdir, par le code de l'essai) : extraite, puis traduite avec l'effectif FABRIQUÉ de
 * la feuille elle-même (l'identité ne décide pas) et sa rangée (score et fin de la feuille, ni déroulé ni composition).
 * `remplacer` : gameId → réponse retouchée en mémoire (jumeau).
 */
function recenser(remplacer = new Map()) {
  const noms = fs.readdirSync(FEUILLES).filter((n) => /^feuille-\d+\.json$/.test(n)).sort();
  const table = {};
  const autres = {};
  const empreintes = {};
  const causes = {};
  // Amendement D, règle 31 : par feuille, [compte de J, compte de l'essai] ; les feuilles à motif second, dans l'ordre.
  const passes = {};
  const secondes = [];
  // Amendement E, n° 7 et n° 8 : par feuille, [fin.reason, deroule.etat, etat] ; les buteurs de penalty sans « N(PPk) ».
  const deroules = {};
  const penalties = [];
  const c = comptesDuRecensement();
  for (const n of noms) {
    const gameId = Number(n.slice('feuille-'.length, -'.json'.length));
    const rep = remplacer.get(gameId) ?? JSON.parse(fs.readFileSync(path.join(FEUILLES, n), 'utf8'));
    const ex = J.extraireFeuille365(rep);
    let issue;
    if (ex.ok) {
      const plan = J.traduireFeuille365(ex.extrait, contexteDe(rep));
      issue = `${plan.etat}|${plan.motif}|${plan.panne}`;
      // Amendement C, règle 21 : le contenu du plan (lignes, déroulé, motifs, composition), par feuille.
      empreintes[gameId] = sha1(JSON.stringify([plan.lignesPlayers, plan.lignesFeuille, plan.deroule.sha1, plan.motifs, plan.lineups.sha1]));
      // Amendement C, règle 20 : la cause de chaque refus buts-discordants ; amendement D, règle 31 : aussi pour les plans à
      // motif second et les feuilles d'EFFETS_1D.
      const second = Array.isArray(plan.motifs) && plan.motifs.includes('passes-discordantes');
      if (second) secondes.push(gameId);
      if (issue === 'refus|buts-discordants|null' || second || GAMEIDS_1D.has(gameId)) causes[gameId] = causeDuRefus(ex.extrait);
      passes[gameId] = [plan.comptes.passesDiscordantes, passesDiscordantesDe(ex.extrait)];
      deroules[gameId] = [ex.extrait.fin.reason ?? null, plan.deroule.etat, plan.etat];
      penalties.push(...penaltiesSansPk(gameId, ex.extrait));
      mesurerLaFeuille(gameId, rep, ex.extrait, c);
    } else issue = `extraction|${ex.motif}|${ex.panne}`;
    table[issue] = (table[issue] ?? 0) + 1;
    if (!issue.startsWith('ecrit|')) autres[gameId] = issue;
  }
  return { feuilles: noms.length, table, autres, comptes: c, empreintes, causes, passes, secondes, deroules, penalties };
}
/** La table d'E2b-1, relevée une fois sur son module (sha1 d4006779c721), le 22/12 à 07:49 (ESSAIS/temoins-1b.txt) : 148 feuilles. */
const TABLE_E2B1 = { 'ecrit|null|null': 98, 'panne|poste-inconnu|traduction': 1, 'refus|buts-discordants|null': 16, 'retenu|gardien-non-designe|null': 25, 'vide|buts-incomplets|null': 8 };
const AUTRES_E2B1 = Object.fromEntries([
  ...[4741598, 4741600, 4741975, 4888750, 4888756, 4889781, 4889783, 4889784, 4889785, 4889786, 4889787, 4889793, 4898889, 4899385, 4899392, 4899400].map((id) => [id, 'refus|buts-discordants|null']),
  [4741979, 'panne|poste-inconnu|traduction'],
  ...[4823793, 4887738, 4887739, 4887742, 4887743, 4889775, 4889777, 4889778, 4889780, 4889788, 4889789, 4889790, 4889792, 4889794, 4889795, 4889800, 4899351, 4899352, 4899353,
    4899361, 4899363, 4899364, 4899374, 4899391, 4899396].map((id) => [id, 'retenu|gardien-non-designe|null']),
  ...[4823797, 4887737, 4889779, 4899376, 4899377, 4899378, 4899384, 4899387].map((id) => [id, 'vide|buts-incomplets|null'])
].sort((a, b) => a[0] - b[0]).map(([id, issue]) => [String(id), issue]));
/**
 * Les effets nommés d'E2b-1b : [gameId, issue d'E2b-1, issue d'E2b-1b, règle]. Les règles neuves (n° 5, n° 6, n° 11, B2)
 * ne refusent ni ne retiennent aucune feuille gardée (comptes du recensement à 0 sur le module d'E2b-1, 07:49).
 */
const EFFETS_1B = [[4741979, 'panne|poste-inconnu|traduction', 'ecrit|null|null', 'B1 : Arteta (82034) hors de l extrait']];
/** Amendement C, règle 20 : la cause de chacun des 16 refus buts-discordants, relevée sur le départ (55003da597a5), le 22/12 à 13:22 (ESSAIS/temoins-1c.txt). */
const CAUSES_1C = Object.fromEntries([
  ...[4741598, 4741600, 4741975, 4888750, 4888756, 4889781, 4889783, 4889784, 4889785, 4889786, 4889787, 4898889].map((id) => [String(id), 'Assists seul']),
  ...[4889793, 4899385, 4899392, 4899400].map((id) => [String(id), 'Goals'])
].sort((a, b) => Number(a[0]) - Number(b[0])));
/** Amendement C, règles 24 et 25 : les quatre comptes neufs du recensement, relevés sur le départ le 22/12 à 13:22. */
const COMPTES_NEUFS_1C = {
  passeurHorsMembres: ['4823797 1', '4823799 3', '4889776 1', '4889778 2', '4889778 17', '4889787 11', '4889793 6', '4899377 18', '4899380 22', '4899384 22'],
  deuxJaunesSansRouge: [],
  deuxFaitsRouges: [],
  gardienExcluAyantJoue: ['4899363 3704477']
};
/**
 * Amendement C, règle 21 : par feuille, le sha1 de [lignesPlayers, lignesFeuille, deroule.sha1, motifs, lineups.sha1],
 * relevé sur le départ (55003da597a5) le 22/12 à 13:22 (ESSAIS/temoins-1c.txt) ; sha1 de la table : 9a71b2495bd4.
 */
const EMPREINTES_1C = {
  4638375: '6c8a35945d02d04ca24fe70452b75ea99fe23417', 4731455: '4c33e386296555890fe8964a5eb80fa3f853f8dc', 4732616: 'af495e05006af5cf14517e4bd6389addcc1546c7',
  4732620: '9447a40d7e35acda361e7a72f9c38da4daa047aa', 4736332: '6ae62b411e84404dd1e8cfe4adccaa2869a465ea', 4737554: '6bd55852920fec8bdb22d3e131792d91de4192e8',
  4739276: '6beb43ad62eb24a004bcad8930f6cf01fe7546da', 4739277: 'a900990362f9c827c0cd39f10235ba3093496f1c', 4739278: '3f67adb0c089092ae6d7a162607a2c6b622a06b6',
  4739279: '6da8146c89c3d23bdd5f47d523cc2937423bdc3f', 4739280: 'bcc7c3bec083ba1e6a4b96c77a79e4da6f3dcf3c', 4739286: '1683c21dccc5d501096800c66526d6b8007120b0',
  4741596: '8193353c2ad15c76617e5bd4842fefc9e3845b1c', 4741597: '3e88197e79f7211b19172975ccb4f11f28ea44b8', 4741598: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894',
  4741599: '3aa3f4ccb055dd85499c37371a5ed771dce96a85', 4741600: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4741601: '71409bfadefbf7ec0b484241f7ff87156b9c0af5',
  4741973: 'b401dbae9a34445567fc1e62fac53bc04b724c7e', 4741974: 'fa2b3bf9f2d0033604144412cb5b8bce3c321ad4', 4741975: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894',
  4741976: 'ac8cdd3ccddb14f5b957c769bf4cabe4b5165102', 4741977: '31a817788643d06f4bbfcce0385a269980b1789d', 4741978: 'bc5765aa223e1aa7801a8063d06b53465b98d92d',
  4741979: '09f172b54f8dfa63abd4af117d0c86e1b60bacd0', 4741980: 'e1485729a88c01ee6eeba6b86480da747abcbf1d', 4741981: 'db023445f4339879d23b760c5f7c805d8826bd80',
  4743871: '3f3138e87ec6341b44398d8a709bf842b6efea18', 4745471: 'a9232782e7d145b9e8d09bbb28baf0aad6b3a75e', 4746656: '21466f6b0f38779c551741b6d4c1d96eb566f545',
  4746657: '3db08b5dbe92e463552d8c942c164b0ce225fd7f', 4746658: '2984ea39a78f5a43017cd672c1bcbc6ad3f934e4', 4746659: '877ae7edc869066f007954309c521b11bc5d4655',
  4746660: '1215fadb5bb35f3b7029b7eacbe3b0cddbd9ca8f', 4746661: '862feb33d0c777e0f316af92e8a401a7e1b6b202', 4746662: '9a489899360e42084aa3fbb5663195f24198ee80',
  4746663: 'd1134de6f48ceac463f9113b22e6df581d28622c', 4746664: '31642f279d3c65dfe484d97d99c09e71c6f840ac', 4746665: '42e50ddbf531d2d99d220ac100a4debc14d30b50',
  4746666: 'e9d6ddd70eb06af1bc18b39a765eb5af9ac2cb5e', 4746667: '1f685e3a3b30d30849b65ab048ac98bfffad618e', 4747208: '3fa1413bb8183c3887ad64b229f2964657547b46',
  4747210: '68ca43a572ec33262ce950f658e884ed2c59aacc', 4747211: '961b06b8d4c95b90fccf285fb7be1eef881d9f03', 4747212: 'd8a3644d88dd2fb768b241faea70fc8bf8209c05',
  4747213: '6b00ee90dae331751bceebdf08dd5a56f57b5770', 4747214: '9699638ce2d633b240fe4b90f7bda60d638144e8', 4747215: '2e5fb95563c91a8d3ec57c4bea8f15aee140a53d',
  4747216: '7497c01a6e303bf135dc7e3bc9fcc6e077bbe28d', 4747217: '41526a8b6cfa173ef2aad172bc87b0522f5f10c3', 4747218: '99d4b6a9bd0b0d64854ccfabaa768141970cfa83',
  4747219: '55da87668f8d21ee6d6125120959bfeaa3600d76', 4748378: '8a63b2f3031769bebae51165daa3467c4a3f4578', 4750684: '37b16c87bb4ad59606ef778860f6722044673405',
  4750685: '2b1b53408227508a5126bebf87fe4e47762e2069', 4750777: '440aef5b5fe789f781092b00992ffb8261755562', 4751343: '9d7987699432590fa5ec22b026569766c037fe68',
  4757208: '68cdb9aea7a26fb54476aab95e7e8b326e65b771', 4757212: '68297278cd5b999ba5ed3dfda59696af004868b0', 4763734: '87df61223bd6ef851059e49b554b2ea0858fe2b9',
  4763736: '88c3aa28e30970723afc648346c756490cbbd8d7', 4764257: '181a718d7f81f58dcff9b7cfbd4f6c8a87e296a9', 4784290: '26097c1e302d2c2fea9c3f8105ddbcc3ca2565fe',
  4823792: 'df0d3b2e34f05e257170059394d4e893bf359574', 4823793: '6386000ffb537ead64d5d99083a12ed5a83563c0', 4823794: '052497535c28519f710841a6cfd82ff1354f39aa',
  4823795: '1562edba1ac43055215dec95f388ff86f2c684e5', 4823797: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997', 4823798: '4bef5e6b850a04ddfdd3d4525c44d8ae5f611e1f',
  4823799: '237ca720a91a7f3ee10bad18f3e1a8578f15239a', 4843718: '0f2d54c4bda377a92963f5613c0b73ffd7ca4758', 4856505: '4d7c83254f4f9d42e94705894009646cc52ac87f',
  4856716: '2b85f5155a4786d61c4739c1658b28d4ee010459', 4874821: '777bc27ad0ed7aeddd305e06e70fec11552bca77', 4874822: 'f69f31c40d7c83b853f6735e35f17a4374f3e288',
  4874825: 'a74114faee12993a1c8ff8244178366bcd476724', 4874826: '241175fb6c435c3e516871ccd646b4b002aaa36e', 4874827: '31e18bf67f6b3b16fd9fb29e642e203d278514a2',
  4886949: '228735709c45adec7623d2e656d5663dd744c82b', 4887734: '4fe99419f649085e148a09113655db6861e96a94', 4887735: '70c758285c648c864025c3750ed58a7e077bdb66',
  4887737: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997', 4887738: '95e67afbad8c7ad7a901e88934ea581a38495fb6', 4887739: 'c401234f48461aa344d12d935d279b1e9b451c6a',
  4887740: 'ff379abe65d6267db9f57d8106a1c914a6a7b6dd', 4887741: 'd6f6443c2bab9854f49947a40c33bf0d94f03c0e', 4887742: '3837d47fbebb637816ab695301671293b765633f',
  4887743: '5c7aab8c41e6bf3f2c682eab0359d3a9358b2360', 4888750: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4888751: '1a4ccad63ac087c9d95dbc7f59e4e6d35ccfbe90',
  4888752: '54c5921d0f442d69db9d37a0c406c120b4231d6c', 4888753: '9f8eb15f40bb7edf10fb657aee0e27da6a401473', 4888754: 'a6e52dec005696e38ea971fa3ec2f95f0b9afb93',
  4888755: 'dcf3b3ee48f2446578bf410799c26bda518de56c', 4888756: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4888757: '70ee5386608e285c960976def1d8e4167fb99cf5',
  4889775: 'f84e6e815eef7bca56eda4dfd02310fe4c921e6a', 4889776: 'ebd15b70fc53672b7be409fc2437d8a5a1251926', 4889777: '17db0db47a886b94e327381fbff585ccad5f2469',
  4889778: '1754e8185e8ba38a372bda3c93306de5728d46a3', 4889779: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997', 4889780: '0b8f0214d1bf409073dae6587ced27db93e43f3b',
  4889781: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4889783: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4889784: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894',
  4889785: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4889786: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4889787: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894',
  4889788: '66cbf4529378977ec7f57572f8a9264db0c82672', 4889789: '0b9c5586481ace8020e142868b4554833368a254', 4889790: '09d3aa4f24a0955ace8de14996deda3ea1a0a5ad',
  4889791: '9616f8cca8def72fc3ac60cb46737be0380b3127', 4889792: '1c0d8015d1d8af8047b0600a9e9276653b1d5aa9', 4889793: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894',
  4889794: '87c211e51081b141696e6a54d05ed7c039fcc25a', 4889795: 'be75fc16f86e37c3267413c5912a739ba833a3b3', 4889797: 'e50f7f49060b93d2db9558de2809e109f59ebb16',
  4889800: 'e00d86e2291cbb0e21ead35864eccd7faf4f54ad', 4894320: '1c3809e4dd016f14d9cfcd76af6a3f6695e69e0b', 4896639: '9adfdc9a8e714c46e1cdde8276203640d94b8061',
  4896642: '881a88e88a0808e2bf93be20c66776315e00c145', 4896646: '2331c7726f5bc3ad936f383b88d4c3a7491d6d7f', 4898889: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894',
  4898890: 'a6c0c604f23ace5eae5c7099c2821112026dcd85', 4899351: '925de7a69ea1df42bf4c70de0cd4a3cf220b6fa6', 4899352: '82d49dde7fa27124bb1fa278cdbb6ccf287dfcdc',
  4899353: '69cde7a4e0c9a032b2bfc11bdb6aaacfe46a5251', 4899361: '5ddeab3eec445e40efbbdae744a1e04cccd57444', 4899363: '616a1d5ae4f948a0a5b79688ef929530bc71a741',
  4899364: '1e1877d7d8e5defe5b01f3c2f064c18e105cf1bc', 4899373: 'ee4e73174c4d78f0210c63f66bde31266b20c5b4', 4899374: 'ecb6d310e1d3cedb34a2cfbd35b16b26a9b070ff',
  4899376: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997', 4899377: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997', 4899378: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997',
  4899379: 'e4d0764650936a2842d697de3f72b299320d81b7', 4899380: '15040b4e2ef4fa367da90a4d260a35ab86ea6587', 4899384: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997',
  4899385: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4899387: '6df05f7aa89b6bd14d54cf00c0359d6bd9728997', 4899391: 'd8c5ff157dc958f988da6cc8c48399183dd307b3',
  4899392: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4899393: 'aafc49e4c3a6bbf479216e7be021d5aea1ead121', 4899394: 'b08a3ad3960daddfc58a522e682b3fefcba54635',
  4899396: 'f2a4c6d07463db835018431cb345a2c76d66802b', 4899400: '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 4900387: '9c6860182a723e65fcbc9e35e4b7a71eb26301f3',
  4903380: 'aa7c3dcb2433e359433fc1e61663f6c11226e764'
};
/** Les effets nommés sur ce contenu (règle 21) : [gameId, sha1 d'avant, sha1 d'après, règle]. Aucun en E2b-1c. */
const EFFETS_1C = [];
// ----------------------------------------------------------------------------- amendement D, règles 29 à 31 : « Assists seul » écrit, sans passe décisive
/** Les 12 « Assists seul » de CAUSES_1C, dans l'ordre des gameId. */
const ASSISTS_SEUL_1C = Object.keys(CAUSES_1C).filter((id) => CAUSES_1C[id] === 'Assists seul').map(Number).sort((a, b) => a - b);
/**
 * Amendement D, règle 31 : les 12 « Assists seul », écrits sans passe décisive (règle 29) : [gameId, issue d'E2b-1c, issue
 * d'après (celle de la jumelle alignée, relevée sur le départ 550162c19fc5, ESSAIS/temoins-1d.txt, 14:27), sha1 d'avant
 * (EMPREINTES_1C), sha1 d'après (relevé sur le module final, ESSAIS/code-1d.txt, 14:29), règle].
 */
const EFFETS_1D = [
  [4741598, 'refus|buts-discordants|null', 'ecrit|null|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', '090a9426880522915f951fa0067779b2ba17be18', 'amendement D, règle 29'],
  [4741600, 'refus|buts-discordants|null', 'ecrit|null|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', '78bb92ef68a215d826753ca26bd796453e46a0be', 'amendement D, règle 29'],
  [4741975, 'refus|buts-discordants|null', 'ecrit|null|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 'c9322bdcd94f0761095cc34e671c60af31761625', 'amendement D, règle 29'],
  [4888750, 'refus|buts-discordants|null', 'ecrit|null|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', '7d027a4e7bcf22370f5875e0ad173ac350d7cc93', 'amendement D, règle 29'],
  [4888756, 'refus|buts-discordants|null', 'ecrit|null|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 'b3f3f2ae33d3b74b4036b3c36fa0a91f5b75f948', 'amendement D, règle 29'],
  [4889781, 'refus|buts-discordants|null', 'retenu|gardien-non-designe|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 'f219ef64499e670b17f3ee25c98ade79e7a58a1f', 'amendement D, règle 29 (jumelle retenue, § 8 n° 1)'],
  [4889783, 'refus|buts-discordants|null', 'retenu|gardien-non-designe|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', '84764f8ef9bd83cb82ebd8095f191f842b931703', 'amendement D, règle 29 (jumelle retenue, § 8 n° 1)'],
  [4889784, 'refus|buts-discordants|null', 'retenu|gardien-non-designe|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 'f3e7f9f30adf707731d0849dfd53f39e85e2274f', 'amendement D, règle 29 (jumelle retenue, § 8 n° 1)'],
  [4889785, 'refus|buts-discordants|null', 'ecrit|null|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', '611c3ea75bfdb817511df9113d5746e26cc4c9e8', 'amendement D, règle 29'],
  [4889786, 'refus|buts-discordants|null', 'retenu|gardien-non-designe|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', '78a9c2f87ef65df8f9f742b2ac5a663ad1ca8541', 'amendement D, règle 29 (jumelle retenue, § 8 n° 1)'],
  [4889787, 'refus|buts-discordants|null', 'retenu|gardien-non-designe|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', '42c284b45fa41276b111c4ffcd4fc17fb36d9f50', 'amendement D, règle 29 (jumelle retenue, § 8 n° 1)'],
  [4898889, 'refus|buts-discordants|null', 'ecrit|null|null', '5a877a1c4b7f65772a4bb08967d2ff53a3bf3894', 'bc61adb2114a266c2d57f38a37fbca89ce3c1cad', 'amendement D, règle 29']
];
const GAMEIDS_1D = new Set(EFFETS_1D.map(([gameId]) => gameId));
/**
 * Amendement E (§ 3, décision 7 ; § 8 n° 4) : les effets nommés d'E2b-1e, de la forme d'EFFETS_1D ([gameId, issue d'avant,
 * issue d'après, sha1 d'avant, sha1 d'après, règle]), lus comme lui. Aucun : le recensement lit des corrections vides
 * (l. 102, 106), la règle 32 n'y agit pas.
 */
const EFFETS_1E = [];
/**
 * Amendement D, règle 31 : les comptes `passesDiscordantes` non nuls des 148 feuilles, gameId → compte (relevés sur le module
 * final, ESSAIS/code-1d-2.txt, 14:30) : les 12 « Assists seul », trois des quatre « Goals » (refusés) et deux vides
 * buts-incomplets (4889779, 4899376 : refusés avant la règle, l. 802).
 */
const PASSES_1D = { 4741598: 2, 4741600: 1, 4741975: 1, 4888750: 1, 4888756: 1, 4889779: 1, 4889781: 2, 4889783: 7, 4889784: 1, 4889785: 2, 4889786: 1, 4889787: 1, 4889793: 1,
  4898889: 1, 4899376: 1, 4899392: 1, 4899400: 1 };
/** Les buts hors csc d'un extrait, comme causeDuRefus (l. 1642), et le passeur d'un fait (premier extraPlayers). */
function butsHorsCsc(ex) {
  return ex.faits.filter((f) => Number(f.eventType?.id) === 1 && !(Number(f.eventType?.subTypeId) === 2 || /own\s*goal/i.test(String(f.eventType?.subTypeName ?? ''))));
}
function passeurDe(f) {
  return Array.isArray(f.extraPlayers) ? f.extraPlayers[0] : undefined;
}
/** Amendement D, règle 30 : le compte de l'essai, lu comme T l. 1647 : membres de l'extrait (absents compris) dont la statistique 26 diffère de leurs passes. */
function passesDiscordantesDe(ex) {
  const hors = butsHorsCsc(ex);
  return CAMPS.flatMap((s) => ex.camps[s].membres).filter((m) => {
    const lu = statLue(m, 26)?.n;
    return lu !== null && lu !== undefined && lu !== hors.filter((f) => passeurDe(f) === m.id).length;
  }).length;
}
/**
 * Amendement D : la jumelle alignée, en mémoire : la statistique 26 de chaque membre qui l'a mise à ses passes des faits
 * (premier extraPlayers d'un but hors csc de l'extrait, qui n'a pas la séance), comme prolongeAligne.
 */
function jumelleAlignee(rep) {
  const ex = J.extraireFeuille365(rep);
  assert.equal(ex.ok, true);
  const hors = butsHorsCsc(ex.extrait);
  for (const lm of tousLesMembres(rep)) {
    const s = stat(rep, lm.id, 26);
    if (s) s.value = String(hors.filter((f) => passeurDe(f) === lm.id).length);
  }
  return rep;
}
/**
 * Amendement D, règle 31 (T102) : le plan attendu d'une feuille « sans passes », tiré du plan `j` de sa jumelle alignée
 * (même module) : `assists` et `passes_dec` null, l'empreinte de la ligne changée, `assist` ôté du déroulé écrit,
 * `passes-discordantes` en fin de `motifs` (écrit ou retenu), le compte.
 */
function sansPassesDe(j, compte) {
  const lignesPlayers = j.lignesPlayers.map((l) => ({ ...l, assists: null }));
  const lignesFeuille = j.lignesFeuille.map((l) => {
    const p = l.ligne_ecrite === 1 ? lignesPlayers.find((y) => y.side === l.side && y.player_id === l.player_id) : null;
    return { ...l, passes_dec: null, empreinte: p ? J.empreinteDeLigne(p, l.revision) : l.empreinte };
  });
  let deroule = j.deroule;
  if (j.deroule.etat === 'ecrit') {
    const texte = JSON.stringify(JSON.parse(j.deroule.texte).map((e) => {
      const o = { ...e };
      delete o.assist;
      return o;
    }));
    deroule = { etat: 'ecrit', texte, sha1: sha1(texte) };
  }
  const second = j.etat === 'ecrit' || j.etat === 'retenu';
  return { ...j, motifs: second ? [...j.motifs, 'passes-discordantes'] : [...j.motifs], lignesPlayers, lignesFeuille, deroule, comptes: { ...j.comptes, passesDiscordantes: compte } };
}
/**
 * Amendement D, règle 29 : le réel n° 2, la première des 12 (ordre des gameId) d'une autre compétition que 4888750, non
 * prolongée, avec un but hors csc à passeur membre, jumelle alignée écrite ; null s'il n'y en a pas.
 */
function reelNumero2() {
  const ref = J.extraireFeuille365(feuille(4888750)).extrait.competitionId;
  for (const gameId of ASSISTS_SEUL_1C) {
    const ex = J.extraireFeuille365(feuille(gameId)).extrait;
    const membres = new Set(CAMPS.flatMap((s) => ex.camps[s].membres.map((m) => m.id)));
    if (ex.competitionId === ref || PROLONGEES.includes(ex.fin.reason)) continue;
    if (!butsHorsCsc(ex).some((f) => membres.has(passeurDe(f)))) continue;
    if (traduire(jumelleAlignee(feuille(gameId))).plan.etat === 'ecrit') return gameId;
  }
  return null;
}
function empreintesApresEffets() {
  const e = Object.fromEntries(Object.entries(EMPREINTES_1C).map(([id, s]) => [String(id), s]));
  for (const [gameId, avant, apres] of EFFETS_1C) {
    assert.equal(e[gameId], avant, String(gameId));
    e[gameId] = apres;
  }
  // Amendement D, règle 31 : les 12, sha1 d'avant puis d'après.
  for (const [gameId, , , avant, apres] of EFFETS_1D) {
    assert.equal(e[gameId], avant, String(gameId));
    e[gameId] = apres;
  }
  // Amendement E : EFFETS_1E, lus comme EFFETS_1D (vide).
  for (const [gameId, , , avant, apres] of EFFETS_1E) {
    assert.equal(e[gameId], avant, String(gameId));
    e[gameId] = apres;
  }
  return e;
}
function apresEffets() {
  const table = { ...TABLE_E2B1 };
  const autres = { ...AUTRES_E2B1 };
  // Amendement D, règle 31 : EFFETS_1D lus comme EFFETS_1B (gameId, issue d'avant, issue d'après) ; amendement E : EFFETS_1E de même.
  for (const [gameId, avant, apres] of [...EFFETS_1B, ...EFFETS_1D, ...EFFETS_1E]) {
    table[avant] -= 1;
    if (table[avant] === 0) delete table[avant];
    table[apres] = (table[apres] ?? 0) + 1;
    if (apres.startsWith('ecrit|')) delete autres[gameId];
    else autres[gameId] = apres;
  }
  return { table, autres };
}

test('T81. témoin (recensement, n° 8) : chaque feuille gardée extraite et traduite (effectif fabriqué de la feuille, rangée de la feuille) : aucune panne ; comptes par issue = la table d E2b-1 changée par les seuls effets nommés ; issues autres qu écrit nommées', (t) => {
  const r = recenser();
  t.diagnostic(`recensement : ${r.feuilles} feuilles`);
  t.diagnostic(`recensement table : ${JSON.stringify(Object.fromEntries(Object.entries(r.table).sort()))}`);
  t.diagnostic(`recensement autres : ${JSON.stringify(r.autres)}`);
  for (const [k, v] of Object.entries(r.comptes)) t.diagnostic(`recensement ${k} : ${Array.isArray(v) ? v.length : Object.keys(v).length} ${JSON.stringify(v)}`);
  // Amendement C, règles 20 et 21 : les relevés (causes des refus, contenu des plans).
  const parCause = {};
  for (const cause of Object.values(r.causes)) parCause[cause] = (parCause[cause] ?? 0) + 1;
  t.diagnostic(`recensement causes : ${Object.keys(r.causes).length} ${JSON.stringify(r.causes)} ; par cause ${JSON.stringify(parCause)}`);
  t.diagnostic(`recensement empreintes : ${Object.keys(r.empreintes).length} ${JSON.stringify(r.empreintes)}`);
  t.diagnostic(`recensement empreinte des empreintes : ${sha1(JSON.stringify(r.empreintes))}`);
  // Amendement D, règle 31 : les relevés (comptes de J et de l'essai, motif second), avant toute assertion.
  t.diagnostic(`recensement passes [J, essai] : ${JSON.stringify(r.passes)}`);
  t.diagnostic(`recensement passes non nulles (J) : ${JSON.stringify(Object.fromEntries(Object.entries(r.passes).filter(([, [j]]) => j !== 0).map(([id, [j]]) => [id, j])))}`);
  t.diagnostic(`recensement motif second : ${r.secondes.length} ${JSON.stringify(r.secondes)}`);
  assert.deepEqual(Object.entries(r.autres).filter(([, issue]) => issue.startsWith('panne|') || issue.startsWith('extraction|')), []);
  // Amendement C, règle 28 : exactement 148 feuilles.
  assert.equal(r.feuilles, 148);
  const attendu = apresEffets();
  assert.deepEqual(r.table, attendu.table);
  assert.deepEqual(r.autres, attendu.autres);
  // Amendement C, règles 20, 21, 24 et 25 : les relevés figés (la table des 148 sha1 recopiée telle que relevée à 13:22).
  assert.equal(sha1(JSON.stringify(EMPREINTES_1C)), '9a71b2495bd4ba3f249ec8dfef30e303e7b0fd3b');
  assert.deepEqual(r.causes, CAUSES_1C);
  assert.deepEqual(r.empreintes, empreintesApresEffets());
  for (const [k, v] of Object.entries(COMPTES_NEUFS_1C)) assert.deepEqual(r.comptes[k], v, k);
  // Amendement D, règle 31 : les refus buts-discordants sont les « Goals » ; le motif second, exactement les « Assists seul »
  // d'EFFETS_1D écrits ou retenus ; sur les 148, le compte de J = celui de l'essai ; les comptes non nuls figés.
  const refusButs = Object.keys(r.autres).filter((id) => r.autres[id] === 'refus|buts-discordants|null');
  assert.deepEqual(refusButs.map((id) => [id, r.causes[id]]), refusButs.map((id) => [id, 'Goals']));
  assert.deepEqual(r.secondes, EFFETS_1D.filter(([, , apres]) => apres.startsWith('ecrit|') || apres.startsWith('retenu|')).map(([gameId]) => gameId));
  assert.deepEqual(r.secondes.map((id) => r.causes[id]), r.secondes.map(() => 'Assists seul'));
  assert.equal(Object.keys(r.passes).length, 148);
  assert.deepEqual(Object.entries(r.passes).filter(([, [j, e]]) => j !== e), []);
  assert.deepEqual(Object.fromEntries(Object.entries(r.passes).filter(([, [j]]) => j !== 0).map(([id, [j]]) => [id, j])), PASSES_1D);
});

test('T81. jumeau : une feuille abîmée exprès en mémoire (4732616, poste de 35341115 au code 5) : sa panne est vue, le compte rougit', () => {
  const rep = feuille(4732616);
  compo(rep, 35341115).position = { id: 5, name: 'Libero' };
  const r = recenser(new Map([[4732616, rep]]));
  assert.equal(r.autres[4732616], 'panne|poste-inconnu|traduction');
  const attendu = apresEffets();
  assert.throws(() => assert.deepEqual(r.table, attendu.table), assert.AssertionError);
  // Amendement C, règle 28 : lu sur le recensement, pas sur `attendu` ; amendement D : 4888750 est écrit, 4899385 (« Goals ») reste refusé.
  assert.equal(r.autres[4899385], 'refus|buts-discordants|null');
});

// Amendement C, règle 20 (vert par nature) : à eux deux, témoin et jumeau, la mesure sépare les causes. Amendement D,
// règle 29 : le témoin est réécrit (« Assists seul » : écrit sans passe décisive).
test('T81. témoin RÉEL 4888750 (amendement C, règle 20 ; amendement D, règle 29) : cause « Assists seul » ; écrit sans passe décisive, motif null, motifs [passes-discordantes], assists et passes_dec null partout, compte 1 (4346740), déroulé interdit', () => {
  const rep = feuille(4888750);
  const { ex, ctx, plan } = traduire(rep);
  assert.equal(causeDuRefus(ex.extrait), 'Assists seul');
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['ecrit', null, ['passes-discordantes'], null]);
  assert.ok(plan.lignesPlayers.length > 0 && plan.lignesFeuille.length > 0);
  assert.deepEqual(plan.lignesPlayers.filter((l) => l.assists !== null).map((l) => l.player_id), []);
  assert.deepEqual(plan.lignesFeuille.filter((l) => l.passes_dec !== null).map((l) => l.membre_id), []);
  assert.deepEqual([plan.comptes.passesDiscordantes, passesDiscordantesDe(ex.extrait)], [1, 1]);
  assert.deepEqual([Number(stat(rep, 4346740, 26)?.value), ligneFeuille(plan, 4346740)?.passes_dec], [1, null]);
  assert.equal(ctx.rangee.reason, 'afterextra');
  assert.deepEqual([plan.deroule.etat, plan.deroule.texte, plan.deroule.sha1], ['interdit', null, null]);
});

test('T81. jumeau RÉEL 4899385 (règle 20), l une des quatre « Goals » des 16 : refus buts-discordants, cause « Goals », plan vide (amendement D, règle 29)', () => {
  const { ex, plan } = traduire(feuille(4899385));
  assert.deepEqual([plan.etat, plan.motif], ['refus', 'buts-discordants']);
  assert.equal(causeDuRefus(ex.extrait), 'Goals');
  assert.deepEqual(videDe(plan), VIDE);
});

// Amendement C, règle 25 : les cartons réels (comptes figés dans T81 ; premier compte non nul : rien de codé).
test('T81. jumeau RÉEL 4731455 (amendement C, règle 25) : 54896087, jaune à la 88e puis rouge de sous-type 21 à la 90e, hors du compte des deux jaunes sans rouge ; témoin d outil : le rouge ôté, une 2e jaune posée en mémoire : compté', () => {
  const mesurer = (rep) => {
    const c = comptesDuRecensement();
    mesurerLaFeuille(4731455, rep, J.extraireFeuille365(rep).extrait, c);
    return c;
  };
  const rep = feuille(4731455);
  const cartons = rep.game.events.filter((e) => e.playerId === 54896087 && [2, 3].includes(e.eventType?.id) && e.stageId !== 11).sort((a, b) => a.gameTime - b.gameTime);
  assert.deepEqual(cartons.map((e) => [e.eventType.id, e.gameTime]), [[2, 88], [3, 90]]);
  assert.equal(cartons[1].eventType.subTypeId, 21);
  assert.equal(mesurer(rep).deuxJaunesSansRouge.includes('4731455 54896087'), false);
  rep.game.events = rep.game.events.filter((e) => e !== cartons[1]);
  rep.game.events.push({ ...structuredClone(cartons[0]), order: 990, gameTime: 90 });
  assert.equal(mesurer(rep).deuxJaunesSansRouge.includes('4731455 54896087'), true);
});

// ----------------------------------------------------------------------------- amendement E, n° 7 (M-9) et n° 8 (M-11, décision 5) : relevés du recensement
/**
 * n° 7 : les feuilles prolongées (fin.reason dans PROLONGEES), hors panne, dans l'ordre des gameId : relevées sur le départ
 * (daa5512e10f5, ESSAIS/temoins-1e.txt, 19:15), figées ; 13 feuilles (écrites, retenues, refusées et vides : l. 1171 et l. 1107).
 */
const PROLONGEES_1E = [4887735, 4887737, 4888750, 4889786, 4889793, 4889794, 4899373, 4899374, 4899377, 4899380, 4899384, 4899387, 4899400];
/** n° 8 : les buteurs de penalty sans « N(PPk) » (penaltiesSansPk) des 148 feuilles : relevés sur le départ (même sortie), figés ; aucun. */
const PENALTIES_SANS_PK_1E = [];

test('T81. témoin (amendement E, n° 7 et n° 8), recensement : chaque feuille prolongée hors panne a son déroulé interdit (4887735 et 4888750 au moins), aucune autre feuille ; la liste des prolongées figée ; les buteurs de penalty sans « N(PPk) » figés', (t) => {
  const r = recenser();
  const prolongees = Object.keys(r.deroules).map(Number).filter((id) => PROLONGEES.includes(r.deroules[id][0]) && r.deroules[id][2] !== 'panne').sort((a, b) => a - b);
  t.diagnostic(`recensement prolongées hors panne : ${prolongees.length} ${JSON.stringify(prolongees)}`);
  t.diagnostic(`recensement [fin.reason, deroule.etat, etat] des prolongées : ${JSON.stringify(Object.fromEntries(Object.entries(r.deroules).filter(([, [reason]]) => PROLONGEES.includes(reason))))}`);
  t.diagnostic(`recensement déroulés interdits : ${JSON.stringify(Object.keys(r.deroules).filter((id) => r.deroules[id][1] === 'interdit'))}`);
  t.diagnostic(`recensement penalties sans N(PPk) : ${r.penalties.length} ${JSON.stringify(r.penalties)}`);
  assert.equal(Object.keys(r.deroules).length, 148);
  for (const id of prolongees) assert.deepEqual(r.deroules[id][1], 'interdit', String(id));
  // Jumeau (n° 7) : une feuille non prolongée n'a jamais son déroulé interdit.
  assert.deepEqual(Object.keys(r.deroules).filter((id) => !PROLONGEES.includes(r.deroules[id][0]) && r.deroules[id][1] === 'interdit'), []);
  assert.ok(prolongees.includes(4887735) && prolongees.includes(4888750), JSON.stringify(prolongees));
  assert.deepEqual(prolongees, PROLONGEES_1E);
  assert.deepEqual(r.penalties, PENALTIES_SANS_PK_1E);
});

// Amendement E, n° 7 : le chemin de la l. 1107 (refus avant la traduction ; vert par nature, rouge sous le mutant
// « interdit → absent » de la l. 1107). Le cas de T8 (l. 337).
test('T81. témoin RÉEL 4732616 (amendement E, n° 7 ; le cas de T8, l. 337) contre une rangée afterextra : refus fin-differente, plan vide, déroulé interdit sans texte', () => {
  const { plan } = traduire(feuille(4732616), { rangee: { reason: 'afterextra' } });
  assert.deepEqual([plan.etat, plan.motif], ['refus', 'fin-differente']);
  assert.deepEqual(videDe(plan), VIDE);
  assert.deepEqual([plan.deroule.etat, plan.deroule.texte, plan.deroule.sha1], ['interdit', null, null]);
});

// Amendement E, n° 8 : l'outil penaltiesSansPk, témoin et jumeau (pas de mutant de J : outil d'essai).
test('T81. témoin d outil FABRIQUÉ 4898890 (amendement E, n° 8), « Goals » de 148037 (penalty de la 70e) à « 1 » : compté « 4898890 148037 1 », plan écrit ; jumeau RÉEL 4898890 (« 1(1Pk) ») : non compté', () => {
  const reel = feuille(4898890);
  assert.equal(stat(reel, 148037, 27).value, '1(1Pk)');
  assert.ok(faitsDe(reel, 1).some((e) => e.playerId === 148037 && Number(e.eventType?.subTypeId) === 3));
  assert.deepEqual(penaltiesSansPk(4898890, J.extraireFeuille365(reel).extrait), []);
  const rep = feuille(4898890);
  stat(rep, 148037, 27).value = '1';
  const { ex, plan } = traduire(rep);
  assert.deepEqual(penaltiesSansPk(4898890, ex.extrait), ['4898890 148037 1']);
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['ecrit', null, null]);
});

// ============================================================================= T83 : le camp du buteur et du passeur (n° 11, M-7)
const T83 = [
  ['passe d un titulaire away (sa statistique « Assists » ôtée) au but home de la 9e', (rep) => {
    const id = titulaireDeChamp(rep, 'away');
    changerDePasseur(rep, but9(rep), id);
    oterStat(rep, id, 26);
  }],
  ['buteur away (sa statistique « Goals » ôtée) au but home de la 9e', (rep) => {
    const id = titulaireDeChamp(rep, 'away', faitsDe(rep, 1).map((e) => e.playerId));
    changerDeButeur(rep, but9(rep), id);
    oterStat(rep, id, 27);
  }],
  // finDeMatch365 refuse déjà (fin-non-sure) un csc rangé au club de son auteur quand game.members donne ce club
  // (finsDeMatch.js:205) ; la règle neuve ne joue que si game.members ne le donne pas : son competitorId est ôté ici.
  ['le but home de la 9e changé en csc de son buteur home (club de l auteur absent de game.members)', (rep) => {
    const b = but9(rep);
    changerDePasseur(rep, b, undefined);
    baisserStat(rep, b.playerId, 27);
    b.eventType = { ...b.eventType, subTypeId: 2, subTypeName: 'Own Goal' };
    delete fiche(rep, b.playerId).competitorId;
  }]
];
for (const [retouche, faire] of T83) {
  test(`T83. témoin FABRIQUÉ 4732616, ${retouche} : refus buts-discordants, plan vide`, () => {
    const rep = feuille(4732616);
    faire(rep);
    const { plan } = traduire(rep);
    assert.deepEqual([plan.etat, plan.motif, plan.panne], ['refus', 'buts-discordants', null]);
    assert.deepEqual(videDe(plan), VIDE);
  });
}

test('T83. jumeau FABRIQUÉ 4732616, passe d un titulaire home (sa statistique « Assists » ôtée) au but home de la 9e : écrit, l assist à son nom', () => {
  const rep = feuille(4732616);
  const b = but9(rep);
  const id = titulaireDeChamp(rep, 'home', [b.playerId]);
  changerDePasseur(rep, b, id);
  oterStat(rep, id, 26);
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  assert.equal(deroule(plan).find((e) => e.type === 'goal' && e.minute === 9).assist, nomDe(rep, id));
  assert.equal(lignePlayers(plan, id).assists, 1);
});

// ============================================================================= T85 : la date de la rangée (n° 13, M-4 point 3)
test('T85. témoin FABRIQUÉ 4732616, rangée datée autrement qu un jour AAAA-MM-JJ valide (ISO entière, 30 février, vide, null) : panne forme date-illisible, pas aucun-reconnu', () => {
  const rep = feuille(4732616);
  const jour = String(rep.game.startTime).slice(0, 10);
  for (const date of [`${jour}T20:00:00.000Z`, '2026-02-30', '', null]) {
    const { plan } = traduire(rep, { rangee: { date } });
    assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'forme', 'date-illisible'], String(date));
    assert.deepEqual(videDe(plan), VIDE);
  }
});

test('T85. jumeau RÉEL 4732616, rangée au jour AAAA-MM-JJ : écrit', () => {
  const rep = feuille(4732616);
  const { ctx, plan } = traduire(rep);
  assert.match(ctx.rangee.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
});

// ============================================================================= T86 à T94 : un témoin court par lettre de M-13 (n° 15)
test('T86. témoin FABRIQUÉ 4732616 (M-13 a), jeu de T36, rangée qui garde un déroulé où le gardien 453730 a son rouge : R29 lit ce rouge en base : écrit, déroulé garde', () => {
  const rep = jeuDeT36(feuille(4732616));
  const events = JSON.stringify([{ type: 'card', minute: 85, side: 'home', player: nomDe(rep, 453730), card: 'red' }]);
  const { plan } = traduire(rep, { rangee: { events } });
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  assert.deepEqual([plan.deroule.etat, lignePlayers(plan, 453730).goals_conceded], ['garde', 2]);
});

test('T86. jumeau FABRIQUÉ 4732616, même jeu, rangée qui garde un déroulé où le rouge est à un autre (35341115) : retenu controle-du-matin', () => {
  const rep = jeuDeT36(feuille(4732616));
  const events = JSON.stringify([{ type: 'card', minute: 85, side: 'home', player: nomDe(rep, 35341115), card: 'red' }]);
  const { plan } = traduire(rep, { rangee: { events } });
  // R29 et I-4 retiennent tous deux : le motif une seule fois.
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'controle-du-matin', ['controle-du-matin']]);
});

// Amendement C, règle 27 : R29 seul (vert par nature).
test('T86. témoin FABRIQUÉ 4732616 (amendement C, règle 27), jeu de T36 sans le fait du rouge de 453730 (seul le but d Atalanta à la 88e), ce rouge au déroulé en base : écrit', () => {
  const rep = feuille(4732616);
  ajouterBut(rep, 'away', { order: 18, gameTime: 88, playerId: 12643461 });
  assert.equal(faitsDe(rep, 3).some((e) => e.playerId === 453730), false);
  const events = JSON.stringify([{ type: 'card', minute: 85, side: 'home', player: nomDe(rep, 453730), card: 'red' }]);
  const { plan } = traduire(rep, { rangee: { events } });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['ecrit', null, []]);
  assert.deepEqual([plan.deroule.etat, lignePlayers(plan, 453730).goals_conceded], ['garde', 3]);
});

// Amendement C, règle 27, témoin de plus (le mutant de la l. 970 survit au précédent) : le seul gardien en lignes est
// l'entrant 4874984 (0 encaissé), le titulaire 453730 n'étant pas reconnu ; son rouge, en base seulement, fait l'exemption
// des gardiens de R29 (conceded 0 < 2, gkSorti 1, gkJoue 1). Lu sur le déroulé 365 (sans ce rouge), R29 retiendrait aussi.
test('T86. témoin FABRIQUÉ 4732616 (règle 27, témoin de plus), 453730 non reconnu remplacé à la 60e par 4874984, rangée qui garde un déroulé où 4874984 a un rouge que 365 n a pas : motifs [gardien] seul', () => {
  const rep = feuille(4732616);
  changerDeGardien(rep, { gameTime: 60, order: 17 });
  assert.equal(faitsDe(rep, 3).some((e) => e.playerId === 4874984), false);
  const events = JSON.stringify([{ type: 'card', minute: 70, side: 'home', player: nomDe(rep, 4874984), card: 'red' }]);
  const { plan } = traduire(rep, { rangee: { events }, sans: [453730] });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'gardien', ['gardien']]);
  assert.equal(plan.deroule.etat, 'garde');
});

test('T87. témoin RÉEL 4732616 (M-13 b) : shirt_number, match_key, ecrit_le, revision, national_id écrits tels que la feuille et le contexte les donnent (révisions 1 et 2)', (t) => {
  const rep = feuille(4732616);
  t.diagnostic(`M-13 b nationalId : ${JSON.stringify(tousLesMembres(rep).slice(0, 4).map((lm) => [lm.id, lm.nationalId ?? null]))}`);
  for (const revision of [1, 2]) {
    const { plan } = traduire(rep, { revision });
    assert.equal(plan.etat, 'ecrit');
    for (const id of [453730, 66424678, 60984293]) {
      const f = ligneFeuille(plan, id);
      assert.deepEqual([f.match_key, f.ecrit_le, f.revision, f.national_id, f.numero], ['essai-4732616', LE, revision, compo(rep, id).nationalId ?? null, fiche(rep, id).jerseyNumber], `${revision} ${id}`);
    }
    assert.ok(plan.lignesFeuille.some((f) => f.national_id !== null));
    for (const id of [453730, 66424678]) assert.equal(lignePlayers(plan, id).shirt_number, fiche(rep, id).jerseyNumber);
    assert.ok(Number.isInteger(lignePlayers(plan, 453730).shirt_number));
  }
});

test('T90. témoin FABRIQUÉ 4732616 (M-13 e), le même fotmob-N dans les deux camps : 35341115 (home) relié au fichier à fotmob-99007, un titulaire away relié à fotmob-99007 par la règle : le lien main reste, l autre tombe, compté 1', () => {
  const rep = feuille(4732616);
  const autre = titulaireDeChamp(rep, 'away', faitsDe(rep, 1).map((e) => e.playerId));
  const effectifs = effectifsDe(rep);
  effectifs.away = effectifs.away.map((l) => (l.player_id === idDe(autre) ? { ...l, player_id: 'fotmob-99007' } : l));
  const corrections = [{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: 'fotmob-99007', raison: 'essai', le: LE }];
  const { plan } = traduire(rep, { effectifs, corrections, nomsFotmob: new Map([['fotmob-99007', 'Nom FotMob']]) });
  assert.equal(plan.comptes.contradictions, 1);
  assert.deepEqual([ligneFeuille(plan, 35341115).player_id, ligneFeuille(plan, 35341115).voie], ['fotmob-99007', 'main']);
  assert.deepEqual([ligneFeuille(plan, autre).player_id, ligneFeuille(plan, autre).voie], [null, null]);
  assert.equal(plan.etat, 'ecrit');
});

test('T90. jumeau FABRIQUÉ 4732616, sans le lien du fichier : le titulaire away relié à fotmob-99007 par la règle, aucune contradiction', () => {
  const rep = feuille(4732616);
  const autre = titulaireDeChamp(rep, 'away', faitsDe(rep, 1).map((e) => e.playerId));
  const effectifs = effectifsDe(rep);
  effectifs.away = effectifs.away.map((l) => (l.player_id === idDe(autre) ? { ...l, player_id: 'fotmob-99007' } : l));
  const { plan } = traduire(rep, { effectifs });
  assert.deepEqual([plan.comptes.contradictions, ligneFeuille(plan, autre).player_id], [0, 'fotmob-99007']);
});

test('T91. témoin FABRIQUÉ 4732616 (M-13 f), sortie de la 32e mise à la 150e pile : 150 minutes, pas de refus minutes', () => {
  const rep = feuille(4732616);
  rep.game.events.find((e) => e.order === 4).gameTime = 150;
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
  assert.deepEqual([lignePlayers(plan, 71392451).minutes, lignePlayers(plan, 51584979).minutes], [150, 0]);
});

test('T91. jumeau FABRIQUÉ 4732616, la même sortie à la 151e : refus minutes', () => {
  const rep = feuille(4732616);
  rep.game.events.find((e) => e.order === 4).gameTime = 151;
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['refus', 'minutes']);
});

test('T92. témoin (M-13 g) : une marque vide au jour illisible (hier, vide, null, absent) n est jamais reprise au délai', () => {
  for (const le of ['hier', '', null, undefined]) assert.equal(reprendre(marqueDe({ le }), R0, 1, T0 + 30 * JOUR), false, String(le));
});

test('T92. jumeau : la même au jour lisible : reprise', () => {
  assert.equal(reprendre(marqueDe(), R0, 1, T0 + 30 * JOUR), true);
});

test('T93. témoin FABRIQUÉ 4732616 (M-13 h), extrait retouché après fin : camps des buts de la 5e et de la 9e échangés, ou but de la 9e en csc : panne traduction buts-apparies', () => {
  const rep = feuille(4732616);
  const ex = J.extraireFeuille365(rep);
  const camps = structuredClone(ex.extrait);
  const b5 = camps.faits.find((f) => f.order === 1);
  const b9 = camps.faits.find((f) => f.order === 3);
  assert.deepEqual([b5.eventType.id, b5.gameTime, b9.eventType.id, b9.gameTime], [1, 5, 1, 9]);
  [b5.competitorId, b9.competitorId] = [b9.competitorId, b5.competitorId];
  const csc = structuredClone(ex.extrait);
  csc.faits.find((f) => f.order === 3).eventType.subTypeId = 2;
  for (const [quoi, extrait] of [['camps', camps], ['csc', csc]]) {
    const plan = J.traduireFeuille365(extrait, contexteDe(rep));
    assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'traduction', 'buts-apparies'], quoi);
  }
});

test('T93. jumeau RÉEL 4732616, le même extrait non retouché : écrit', () => {
  const rep = feuille(4732616);
  const plan = J.traduireFeuille365(structuredClone(J.extraireFeuille365(rep).extrait), contexteDe(rep));
  assert.deepEqual([plan.etat, plan.motif, plan.panne], ['ecrit', null, null]);
});

test('T94. témoin FABRIQUÉ 4732616 (M-13 i), changement de gardien à la 6e sans order (le but d Atalanta y a l ordre 2) : retenu gardiens-douteux', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: null, gameTime: 6, playerId: 4874984, extraPlayers: [453730], id: 1000, name: 'Substitution' }));
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['retenu', 'gardiens-douteux']);
});

test('T94. jumeau FABRIQUÉ 4732616, le même changement à l ordre 100 (après le but de l ordre 2) : l ordre tranche, écrit', () => {
  const rep = feuille(4732616);
  ajouter(rep, fait(rep, 'home', { order: 100, gameTime: 6, playerId: 4874984, extraPlayers: [453730], id: 1000, name: 'Substitution' }));
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif], ['ecrit', null]);
});

// ============================================================================= T95 : les comptes du plan par voie et sous-règle (n° 16, M-1, M-2)
test('T95. témoin FABRIQUÉ 4732616 : un lien main (35341115, faute de frappe vers le fotmob-N de 67874128), un lien numero-nom-prenom (c) (51148547), le reste par nom : comptes exacts', () => {
  const rep = feuille(4732616);
  const nom = nomDe(rep, 51148547);
  const mots = nom.split(' ');
  assert.ok(mots.length >= 2, nom);
  const initiale = `${mots[0][0]}. ${mots.slice(1).join(' ')}`;
  const effectifs = effectifsDe(rep);
  effectifs.home = effectifs.home.map((l) => (l.player_id === idDe(51148547) ? { ...l, name: initiale } : l));
  const corrections = [{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: idDe(67874128), raison: 'essai', le: LE }];
  assert.equal(J.motsDuNom(nomDe(rep, 35341115)).some((w) => w.length > 1 && J.motsDuNom(nomDe(rep, 67874128)).includes(w)), false);
  const { plan } = traduire(rep, { effectifs, corrections });
  assert.deepEqual([ligneFeuille(plan, 51148547).player_id, ligneFeuille(plan, 51148547).voie], [idDe(51148547), 'numero-nom-prenom']);
  assert.deepEqual([ligneFeuille(plan, 35341115).player_id, ligneFeuille(plan, 67874128).player_id], [idDe(67874128), null]);
  const c = plan.comptes;
  const membres = tousLesMembres(rep).length;
  assert.deepEqual([c.liensMain, c.liensNom, c.liensNumeroNomPrenom, c.sousRegleA, c.sousRegleB, c.sousRegleC, c.sousRegleD, c.sousRegleMononyme, c.mainSansMotCommun, c.mainQuiDelient, c.contradictions, c.refusees],
    [1, membres - 3, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0]);
  assert.equal(c.reconnus, membres - 1);
});

test('T95. jumeau RÉEL 4732616, tous par nom ; puis un lien main vers son propre fotmob-N : aucun lien main sans mot commun, aucun qui fasse tomber un lien nom', () => {
  const rep = feuille(4732616);
  const membres = tousLesMembres(rep).length;
  const a = traduire(rep).plan.comptes;
  assert.deepEqual([a.liensMain, a.liensNom, a.liensNumeroNomPrenom, a.sousRegleC, a.mainSansMotCommun, a.mainQuiDelient, a.refusees], [0, membres, 0, 0, 0, 0, 0]);
  const corrections = [{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: idDe(35341115), raison: 'essai', le: LE }];
  const b = traduire(rep, { corrections }).plan.comptes;
  assert.deepEqual([b.liensMain, b.liensNom, b.mainSansMotCommun, b.mainQuiDelient, b.contradictions], [1, membres - 1, 0, 0, 0]);
});

// ----------------------------------------------------------------------------- amendement C, règle 22 : les comptes des liens (verts par nature)
/** Les noms des cas 5, 7, 9 et 10 de `CAS` (Id) : [nom 365, nom FotMob, sous-règle]. */
const CAS_DES_SOUS_REGLES = [['Kristian Lonebu', 'Kristian Hemmingsen Lonebu', 'a'], ['Zachary Fernandez', 'Zach Fernandez', 'b'], ['Aleksandr Maximenko', 'Aleksandar Maksimenko', 'd'], ['Alisson', 'Alisson Becker', 'mononyme']];
const NUMEROS_LIBRES = [81, 82, 83, 84];
/** 4732616 : le (c) de T95 (51148547) ; pour chaque cas, un membre home de champ renommé (fiche et ligne d'effectif) à un numéro libre. */
function liensParSousRegle(cas) {
  const rep = feuille(4732616);
  const mots = nomDe(rep, 51148547).split(' ');
  assert.ok(mots.length >= 2);
  const initiale = `${mots[0][0]}. ${mots.slice(1).join(' ')}`;
  const pris = new Set(tousLesMembres(rep).map((lm) => fiche(rep, lm.id)?.jerseyNumber));
  assert.equal(NUMEROS_LIBRES.some((n) => pris.has(n)), false);
  const choisis = membresDuCamp(rep, 'home').filter((lm) => ['Starting', 'Substitute'].includes(lm.statusText) && lm.position?.id !== 1 && ![51148547, 35341115, 67874128].includes(lm.id)).slice(0, cas.length).map((lm) => lm.id);
  assert.equal(choisis.length, cas.length);
  cas.forEach(([nom365], i) => Object.assign(fiche(rep, choisis[i]), { name: nom365, jerseyNumber: NUMEROS_LIBRES[i] }));
  const effectifs = effectifsDe(rep);
  effectifs.home = effectifs.home.map((l) => {
    if (l.player_id === idDe(51148547)) return { ...l, name: initiale };
    const i = choisis.findIndex((id) => idDe(id) === l.player_id);
    return i < 0 ? l : { ...l, name: cas[i][1], shirt_number: NUMEROS_LIBRES[i] };
  });
  return { rep, effectifs, choisis };
}
const COMPTES_DES_SOUS_REGLES = (c) => [c.liensMain, c.liensNumeroNomPrenom, c.sousRegleA, c.sousRegleB, c.sousRegleC, c.sousRegleD, c.sousRegleMononyme, c.mainSansMotCommun, c.mainQuiDelient, c.contradictions];

test('T95. témoin FABRIQUÉ 4732616 (amendement C, règle 22), un lien numero-nom-prenom par sous-règle a, b, d, mononyme (noms des cas 5, 7, 9, 10 de CAS) plus le (c) de T95 : les cinq comptes à 1', () => {
  const { rep, effectifs, choisis } = liensParSousRegle(CAS_DES_SOUS_REGLES);
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  choisis.forEach((id, i) => assert.deepEqual([ligneFeuille(plan, id).player_id, ligneFeuille(plan, id).voie], [idDe(id), 'numero-nom-prenom'], CAS_DES_SOUS_REGLES[i][0]));
  assert.deepEqual(COMPTES_DES_SOUS_REGLES(plan.comptes), [0, 5, 1, 1, 1, 1, 1, 0, 0, 0]);
  assert.equal(plan.comptes.liensNom, tousLesMembres(rep).length - 5);
});

test('T95. témoin FABRIQUÉ 4732616 (règle 22, témoin de plus : des comptes inégaux, sinon un échange de deux comptes à 1 passe), les seuls cas 5 et 7 plus le (c) : a, b, c à 1 ; d et mononyme à 0', () => {
  const { rep, effectifs } = liensParSousRegle(CAS_DES_SOUS_REGLES.slice(0, 2));
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(COMPTES_DES_SOUS_REGLES(plan.comptes), [0, 3, 1, 1, 1, 0, 0, 0, 0, 0]);
});

// Amendement E, n° 6 (M-6) : un seul cas à la fois, pour que l'échange de deux sous-règles se voie (verts par nature ; rouges
// sous les mutants a↔b, l. 1052-1053, et d↔mononyme, l. 1055-1056). Jumeaux : les deux témoins T95 ci-dessus.
test('T95. témoin FABRIQUÉ 4732616 (amendement E, n° 6), le seul cas 5 (sous-règle a) plus le (c) : a et c à 1, b à 0', () => {
  const { rep, effectifs, choisis } = liensParSousRegle([CAS_DES_SOUS_REGLES[0]]);
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([ligneFeuille(plan, choisis[0]).player_id, ligneFeuille(plan, choisis[0]).voie], [idDe(choisis[0]), 'numero-nom-prenom']);
  assert.deepEqual(COMPTES_DES_SOUS_REGLES(plan.comptes), [0, 2, 1, 0, 1, 0, 0, 0, 0, 0]);
});

test('T95. témoin FABRIQUÉ 4732616 (amendement E, n° 6), le seul cas 9 (sous-règle d) plus le (c) : c et d à 1, mononyme à 0', () => {
  const { rep, effectifs, choisis } = liensParSousRegle([CAS_DES_SOUS_REGLES[2]]);
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([ligneFeuille(plan, choisis[0]).player_id, ligneFeuille(plan, choisis[0]).voie], [idDe(choisis[0]), 'numero-nom-prenom']);
  assert.deepEqual(COMPTES_DES_SOUS_REGLES(plan.comptes), [0, 2, 0, 0, 1, 1, 0, 0, 0, 0]);
});

test('T95. jumeau FABRIQUÉ 4732616 (règle 22), deux liens main (51148547, 66362904) et un lien nom (35341115) au même fotmob-N : mainQuiDelient 0, contradictions 3', () => {
  const rep = feuille(4732616);
  const corrections = [51148547, 66362904].map((membreId) => ({ matchKey: 'essai-4732616', side: 'home', membreId, playerId: idDe(35341115), raison: 'essai', le: LE }));
  const { plan } = traduire(rep, { corrections });
  const c = plan.comptes;
  assert.deepEqual([c.refusees, c.mainQuiDelient, c.contradictions], [0, 0, 3]);
  assert.deepEqual([51148547, 66362904, 35341115].map((id) => ligneFeuille(plan, id).player_id), [null, null, null]);
});

test('T95. jumeau FABRIQUÉ 4732616 (règle 22), lien main dont le seul mot commun est une initiale (« Q. Gallo » contre « Q. Autre ») : mainSansMotCommun 1', () => {
  const rep = feuille(4732616);
  fiche(rep, 35341115).name = 'Q. Gallo';
  const corrections = [{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: 'fotmob-99090', raison: 'essai', le: LE }];
  const { plan } = traduire(rep, { corrections, nomsFotmob: new Map([['fotmob-99090', 'Q. Autre']]) });
  assert.deepEqual([ligneFeuille(plan, 35341115).player_id, ligneFeuille(plan, 35341115).voie], ['fotmob-99090', 'main']);
  assert.deepEqual([plan.comptes.liensMain, plan.comptes.mainSansMotCommun], [1, 1]);
});

// ============================================================================= T101, T102 : « Assists seul » écrit, sans passe décisive (amendement D, règles 29 à 31)
/** T101 : le jeu du jumeau de T83 (passe d'un titulaire home au but home de la 9e de 4732616), sa statistique « Assists » à « 0 ». */
function passeurAZero(rep) {
  const b = but9(rep);
  const id = titulaireDeChamp(rep, 'home', [b.playerId]);
  changerDePasseur(rep, b, id);
  poserStat(rep, id, 26, 'Assists', '0');
  return id;
}
const sansAucunePasse = (plan) => [plan.lignesPlayers.filter((l) => l.assists !== null).map((l) => l.player_id), plan.lignesFeuille.filter((l) => l.passes_dec !== null).map((l) => l.membre_id)];

test('T101. témoin FABRIQUÉ 4732616 (amendement D, règles 29 et 30), passe d un titulaire home au but de la 9e, sa statistique « Assists » à « 0 » : écrit, son assists null (1 chez la jumelle alignée), aucun assist au déroulé, compte 1 ; la marque garde le motif second et le compte', () => {
  const rep = feuille(4732616);
  const id = passeurAZero(rep);
  const { ctx, plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['ecrit', null, ['passes-discordantes'], null]);
  assert.deepEqual([lignePlayers(plan, id)?.assists, ligneFeuille(plan, id)?.passes_dec], [null, null]);
  assert.deepEqual(sansAucunePasse(plan), [[], []]);
  assert.deepEqual(deroule(plan).filter((e) => 'assist' in e), []);
  assert.ok(deroule(plan).some((e) => e.type === 'goal' && e.minute === 9));
  assert.equal(plan.comptes.passesDiscordantes, 1);
  const m = marquer(plan, ctx.rangee);
  assert.deepEqual([m.etat, m.motif, m.motifs, m.passesDiscordantes], ['ecrit', null, ['passes-discordantes'], 1]);
  const cles = Object.keys(m);
  assert.equal(cles.indexOf('passesDiscordantes'), cles.indexOf('fichierRefuse') + 1);
  // La jumelle alignée (la statistique remise à ses passes, 1) : écrite avec ses passes, compte 0.
  const jr = feuille(4732616);
  passeurAZero(jr);
  const j = traduire(jumelleAlignee(jr)).plan;
  assert.deepEqual([j.etat, j.motif, j.motifs, j.comptes.passesDiscordantes], ['ecrit', null, [], 0]);
  assert.deepEqual([lignePlayers(j, id)?.assists, ligneFeuille(j, id)?.passes_dec], [1, 1]);
  assert.equal(deroule(j).find((e) => e.type === 'goal' && e.minute === 9)?.assist, nomDe(jr, id));
});

// Amendement E, n° 3 (I-3, décision 1 « tel quel ») : un déroulé déjà en base qui porte un assist, sur une feuille « sans
// passes » (vert par nature ; rouge sous les mutants « déroulé gardé réécrit sans passes », l. 1171, et « motif second ôté
// avec un déroulé en base », l. 1168). Le déroulé en base : celui, écrit, de la jumelle alignée (assist à la 9e).
/** Le déroulé écrit de la jumelle alignée du jeu de T101, et l'id de son passeur. */
function derouleDeLaJumelle() {
  const jr = feuille(4732616);
  const id = passeurAZero(jr);
  const j = traduire(jumelleAlignee(jr)).plan;
  assert.equal(j.deroule.etat, 'ecrit');
  assert.equal(JSON.parse(j.deroule.texte).find((e) => e.type === 'goal' && e.minute === 9)?.assist, nomDe(jr, id));
  return { texte: j.deroule.texte, id };
}

test('T101. témoin FABRIQUÉ 4732616 (amendement E, n° 3), le jeu de T101, rangée dont le déroulé (celui de la jumelle alignée) porte l assist de la 9e : écrit, motifs [passes-discordantes], déroulé garde sans texte, aucune passe, compte 1 ; marque comme T101 ; rangée à l octet', () => {
  const { texte } = derouleDeLaJumelle();
  const rep = feuille(4732616);
  const id = passeurAZero(rep);
  const ctx = contexteDe(rep, { rangee: { events: texte } });
  const avant = structuredClone(ctx.rangee);
  const plan = J.traduireFeuille365(J.extraireFeuille365(rep).extrait, ctx);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['ecrit', null, ['passes-discordantes'], null]);
  assert.deepEqual(plan.deroule, { etat: 'garde', texte: null, sha1: null });
  assert.deepEqual([lignePlayers(plan, id)?.assists, ligneFeuille(plan, id)?.passes_dec], [null, null]);
  assert.deepEqual(sansAucunePasse(plan), [[], []]);
  assert.equal(plan.comptes.passesDiscordantes, 1);
  const m = marquer(plan, ctx.rangee);
  assert.deepEqual([m.etat, m.motif, m.motifs, m.passesDiscordantes], ['ecrit', null, ['passes-discordantes'], 1]);
  assert.deepEqual(ctx.rangee, avant);
  assert.equal(ctx.rangee.events, texte);
});

test('T101. jumeau FABRIQUÉ 4732616 (amendement E, n° 3), la même rangée sur la jumelle alignée : déroulé garde sans texte, passeur à 1, motifs vide', () => {
  const { texte, id } = derouleDeLaJumelle();
  const jr = feuille(4732616);
  passeurAZero(jr);
  const { ctx, plan } = traduire(jumelleAlignee(jr), { rangee: { events: texte } });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne, plan.comptes.passesDiscordantes], ['ecrit', null, [], null, 0]);
  assert.deepEqual(plan.deroule, { etat: 'garde', texte: null, sha1: null });
  assert.deepEqual([lignePlayers(plan, id)?.assists, ligneFeuille(plan, id)?.passes_dec], [1, 1]);
  assert.equal(ctx.rangee.events, texte);
});

// Amendement E, n° 5 (M-8) : la clause penalties de la l. 811 sur une feuille « sans passes » (vert par nature ; rouge sous le
// mutant « clause penalties sautée sans passes »). Jumeau : « Goals » réel, écrit sans passe.
/** 4898890 : le passeur (membre) du premier but hors csc à passe, sa statistique « Assists » mise à « 0 ». */
function passeurDe4898890AZero(rep) {
  const b = passesDe(rep)[0];
  assert.ok(b, 'un but hors csc à passeur membre');
  const passeur = b.extraPlayers[0];
  assert.ok(Number(stat(rep, passeur, 26)?.value) > 0, `« Assists » de ${passeur}`);
  poserStat(rep, passeur, 26, 'Assists', '0');
  return passeur;
}

test('T101. témoin FABRIQUÉ 4898890 (amendement E, n° 5), « Goals » de 148037 à « 1(0Pk) » et le passeur membre du premier but à passe à « Assists » 0 : refus buts-discordants, plan vide', () => {
  const rep = feuille(4898890);
  assert.equal(stat(rep, 148037, 27).value, '1(1Pk)');
  stat(rep, 148037, 27).value = '1(0Pk)';
  passeurDe4898890AZero(rep);
  const { ex, plan } = traduire(rep);
  assert.ok(passesDiscordantesDe(ex.extrait) > 0);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['refus', 'buts-discordants', ['buts-discordants'], null]);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T101. jumeau FABRIQUÉ 4898890 (amendement E, n° 5), « Goals » réel (« 1(1Pk) ») et le même passeur à « Assists » 0 : écrit sans passe décisive, motifs [passes-discordantes]', () => {
  const rep = feuille(4898890);
  passeurDe4898890AZero(rep);
  const { ex, plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['ecrit', null, ['passes-discordantes'], null]);
  assert.equal(plan.comptes.passesDiscordantes, passesDiscordantesDe(ex.extrait));
  assert.deepEqual(sansAucunePasse(plan), [[], []]);
  assert.deepEqual(deroule(plan).filter((e) => 'assist' in e), []);
});

test('T101. témoin FABRIQUÉ 4732616 (amendement D, règle 29), le remplaçant non entré 66362904 mis passeur de la 9e (cas 3 de T79), sa statistique « Assists » à « 0 » : refus onze (l. 787), plan vide', () => {
  const rep = feuille(4732616);
  changerDePasseur(rep, but9(rep), 66362904);
  poserStat(rep, 66362904, 26, 'Assists', '0');
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['refus', 'onze', ['onze'], null]);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T101. témoin RÉEL n° 2 (amendement D, règle 29) : la première des 12 d une autre compétition que 4888750, non prolongée, à passe d un membre, jumelle écrite : écrit sans passe décisive, aucun assist au déroulé', (t) => {
  const gameId = reelNumero2();
  const ref = J.extraireFeuille365(feuille(4888750)).extrait.competitionId;
  t.diagnostic(`T101 réel n° 2 : ${gameId} ; competitionId ${gameId === null ? null : J.extraireFeuille365(feuille(gameId)).extrait.competitionId} (4888750 : ${ref})`);
  // Relevé sur le départ (550162c19fc5, ESSAIS/temoins-1d.txt, 14:27) : 4741598, competitionId 61 (4888750 : 28), figé.
  assert.deepEqual([gameId, J.extraireFeuille365(feuille(4741598)).extrait.competitionId, ref], [4741598, 61, 28]);
  const { ex, plan } = traduire(feuille(gameId));
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['ecrit', null, ['passes-discordantes'], null]);
  assert.ok(plan.lignesPlayers.length > 0);
  assert.deepEqual(sansAucunePasse(plan), [[], []]);
  assert.equal(plan.comptes.passesDiscordantes, passesDiscordantesDe(ex.extrait));
  assert.ok(plan.comptes.passesDiscordantes > 0);
  assert.equal(plan.deroule.etat, 'ecrit');
  assert.ok(deroule(plan).some((e) => e.type === 'goal'));
  assert.deepEqual(deroule(plan).filter((e) => 'assist' in e), []);
});

// Amendement D, règles 30 et 31, témoin de plus (survivant « compte des seuls membres qui ont joué », essai T81,
// mutants-e2b1d.txt, 14:32) : le compte de J, comme celui de l'essai, prend tous les membres, banc et absents compris (l. 807).
test('T81. témoin FABRIQUÉ 4732616 (amendement D, règles 30 et 31, témoin de plus), le remplaçant non entré 66362904 (ni buteur ni passeur) à « Assists » 1 : écrit sans passe décisive, compte 1 (J et l essai)', () => {
  const rep = feuille(4732616);
  assert.deepEqual([compo(rep, 66362904).statusText, faitsDe(rep, 1000).some((e) => e.playerId === 66362904), faitsDe(rep, 1).some((e) => e.playerId === 66362904 || e.extraPlayers?.[0] === 66362904)], ['Substitute', false, false]);
  poserStat(rep, 66362904, 26, 'Assists', '1');
  const { ex, plan } = traduire(rep);
  assert.equal(passesDiscordantesDe(ex.extrait), 1);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne, plan.comptes.passesDiscordantes], ['ecrit', null, ['passes-discordantes'], null, 1]);
  assert.deepEqual(sansAucunePasse(plan), [[], []]);
  assert.deepEqual(deroule(plan).filter((e) => 'assist' in e), []);
});

// Amendement E, n° 4 (M-7) : un ABSENT dans le compte de la l. 1127 (vert par nature ; rouge sous le mutant « absents hors
// du filtre de la l. 1127 »). Jumeau : le même absent à « 0 ».
test('T81. témoin FABRIQUÉ 4732616 (amendement E, n° 4), un absent home (« Missing », ni buteur ni passeur) à « Assists » 1 : écrit sans passe décisive, compte 1 (J et l essai)', () => {
  const rep = feuille(4732616);
  const id = absentDuCamp(rep, 'home');
  assert.ok(id, 'un absent home');
  assert.deepEqual([compo(rep, id).statusText, faitsDe(rep, 1).some((e) => e.playerId === id || e.extraPlayers?.[0] === id)], ['Missing', false]);
  poserStat(rep, id, 26, 'Assists', '1');
  const { ex, plan } = traduire(rep);
  assert.equal(passesDiscordantesDe(ex.extrait), 1);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne, plan.comptes.passesDiscordantes], ['ecrit', null, ['passes-discordantes'], null, 1]);
  assert.deepEqual(sansAucunePasse(plan), [[], []]);
  assert.deepEqual(deroule(plan).filter((e) => 'assist' in e), []);
});

test('T81. jumeau FABRIQUÉ 4732616 (amendement E, n° 4), le même absent home à « Assists » 0 : écrit, compte 0, motifs vide', () => {
  const rep = feuille(4732616);
  const id = absentDuCamp(rep, 'home');
  assert.ok(id, 'un absent home');
  poserStat(rep, id, 26, 'Assists', '0');
  const { ex, plan } = traduire(rep);
  assert.equal(passesDiscordantesDe(ex.extrait), 0);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne, plan.comptes.passesDiscordantes], ['ecrit', null, [], null, 0]);
});

test('T101. jumeau FABRIQUÉ 4732616 (règle 29), le même jeu et « Goals » du buteur de la 9e + 1 : refus buts-discordants, plan vide', () => {
  const rep = feuille(4732616);
  passeurAZero(rep);
  const s = stat(rep, but9(rep).playerId, 27);
  assert.match(String(s.value), /^\d+$/);
  s.value = String(Number(s.value) + 1);
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['refus', 'buts-discordants', ['buts-discordants'], null]);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T101. jumeau FABRIQUÉ 4732616 (règle 29), passe d un titulaire away au but home de la 9e (cas 1 de T83), sa statistique « Assists » à « 0 » : refus buts-discordants (camp faux, l. 808), plan vide', () => {
  const rep = feuille(4732616);
  const id = titulaireDeChamp(rep, 'away');
  changerDePasseur(rep, but9(rep), id);
  poserStat(rep, id, 26, 'Assists', '0');
  const { plan } = traduire(rep);
  assert.deepEqual([plan.etat, plan.motif, plan.motifs, plan.panne], ['refus', 'buts-discordants', ['buts-discordants'], null]);
  assert.deepEqual(videDe(plan), VIDE);
});

test('T101. jumeau RÉEL 4732616 (règles 29 et 30, aucun écart sur « Assists ») : plan à l octet (sha1 af495e05006a de la règle 21), motifs vide, compte 0', () => {
  const { plan } = traduire(feuille(4732616));
  assert.equal(sha1(JSON.stringify([plan.lignesPlayers, plan.lignesFeuille, plan.deroule.sha1, plan.motifs, plan.lineups.sha1])), 'af495e05006af5cf14517e4bd6389addcc1546c7');
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['ecrit', null, []]);
  assert.equal(plan.comptes.passesDiscordantes, 0);
});

test('T102. témoin RÉEL, les 12 « Assists seul » (amendement D, règle 31) : plan = celui de la jumelle alignée (même module), sauf assists et passes_dec null, empreinte, assist ôté du déroulé, passes-discordantes en fin de motifs, le compte', (t) => {
  assert.equal(ASSISTS_SEUL_1C.length, 12);
  const vus = ASSISTS_SEUL_1C.map((gameId) => {
    const { ex, plan } = traduire(feuille(gameId));
    const j = traduire(jumelleAlignee(feuille(gameId))).plan;
    const compte = passesDiscordantesDe(ex.extrait);
    t.diagnostic(`T102 ${gameId} : competitionId ${ex.extrait.competitionId}, fin ${ex.extrait.fin.reason ?? null}, jumelle ${j.etat}|${j.motif}|${j.panne}, réel ${plan.etat}|${plan.motif}|${plan.panne}, compte de l essai ${compte}`);
    return { gameId, plan, j, compte };
  });
  for (const { gameId, plan, j, compte } of vus) {
    assert.equal(plan.etat, j.etat, String(gameId));
    assert.ok(compte > 0, String(gameId));
    assert.deepEqual(plan, sansPassesDe(j, compte), String(gameId));
  }
});
