/**
 * joueurs365Identite.test.mjs — lot E2b-1 (consigne e2b/consignes/C-1-E2b-1.md R12 à R19 ; amendement A, R12, R15, R16) :
 * un membre d'une feuille 365Scores reconnu dans l'effectif FotMob de son club. Le fichier de corrections d'abord (R14,
 * R17), puis la voie « nom » (même cle), puis la voie « numero-nom-prenom » (R15) ; deux membres au même joueur (R18).
 *   node --test test/joueurs365Identite.test.mjs        (depuis server/)
 *
 * Sans base, sans réseau, sans horloge. Effectifs FABRIQUÉS : joueurs « fotmob-9… » inventés, lignes du 2026-11-01, match
 * du 2026-11-15 (amendement A § 5). Les 16 cas de T68 sont ceux de l'outil (e2b0-mesures.mjs l. 2982-2999), un 9 devant
 * les ids. Toute lettre accentuée des noms est bâtie par String.fromCharCode, jamais écrite en clair.
 * Chaque essai commence par une assertion qui rougit sur la coquille du module (C-1 § 6.3).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { finDeMatch365 } from '../src/data/sources365/finsDeMatch.js';
import * as J from '../src/data/sources365/joueurs365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const FEUILLES = path.join(ICI, '..', 'data', 'fixtures', '365');
const MODULE = path.join(ICI, '..', 'src', 'data', 'sources365', 'joueurs365.js');
const feuille = (gameId) => JSON.parse(fs.readFileSync(path.join(FEUILLES, `feuille-${gameId}.json`), 'utf8'));
const L = (code) => String.fromCharCode(code);
const ii = L(0xed);
const ee = L(0xe9);
const oo = L(0xf3);
const AA = L(0xc1);
const IS = L(0x131);
const DATE = '2026-11-15';
const LE = '2026-12-22T10:00:00.000Z';

// ----------------------------------------------------------------------------- effectifs et membres FABRIQUÉS
const ligne = (id, name, shirt_number, date = '2026-11-01') => ({ player_id: `fotmob-${id}`, name, shirt_number, date });
const effectif = (lignes, dateMatch = DATE, fusions = new Map()) => J.effectifDuClub(lignes, { dateMatch, fusions });
const membre = (name, jerseyNumber, plus = {}) => ({ id: 70001, side: 'home', matchKey: 'essai-identite', athleteId: null, name, jerseyNumber, ...plus });
/** reconnaitre sur un effectif FABRIQUÉ ; `repli: false` = l'option d'essai sans le repli de R12 (T31). */
function relier(m, lignes, { dateMatch = DATE, fusions = new Map(), corrections = null, nomsFotmob = new Map(), repli } = {}) {
  const ctx = { dateMatch, effectif: effectif(lignes, dateMatch, fusions), corrections: corrections ?? J.lireCorrections([]), nomsFotmob };
  if (repli !== undefined) ctx.repli = repli;
  return J.reconnaitre(m, ctx);
}
/** L'issue : playerId, voie, sous-règle, raison (undefined sur la coquille : jamais égal à null). */
const issue = (r) => [r.playerId, r.voie, r.sousRegle, r.raison];
const relie = (id, sousRegle) => [`fotmob-${id}`, 'numero-nom-prenom', sousRegle, null];
const rien = (raison) => [null, null, null, raison];

// ----------------------------------------------------------------------------- la feuille réelle 4732616, en mémoire (T4, T41)
const CAMPS = ['home', 'away'];
const camp = (rep, side) => (side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor);
const membresDuCamp = (rep, side) => camp(rep, side).lineups.members;
const fiche = (rep, id) => rep.game.members.find((m) => m.id === id);
const nomDe = (rep, id) => fiche(rep, id)?.name ?? null;
const idDe = (membreId) => `fotmob-9${membreId}`;
const effectifsDe = (rep) => Object.fromEntries(CAMPS.map((side) => [side, membresDuCamp(rep, side)
  .filter((lm) => lm.statusText !== 'Management')
  .map((lm) => ({ player_id: idDe(lm.id), name: nomDe(rep, lm.id), shirt_number: fiche(rep, lm.id)?.jerseyNumber ?? null, date: '2026-11-01' }))]));
function contexteDe(rep, { effectifs = null, corrections = [], nomsFotmob = new Map(), fusions = new Map() } = {}) {
  const fin = finDeMatch365(rep.game);
  return {
    rangee: { matchKey: `essai-${rep.game.id}`, gameId: rep.game.id, league: 'essai', date: String(rep.game.startTime).slice(0, 10), score: fin.scoreFinal, reason: fin.reason ?? null, controle: 'espn', events: null, lineups: null },
    effectifs: effectifs ?? effectifsDe(rep),
    // E2b-1b (n° 3, I-1) : les mêmes fusions pour l'effectif et pour les liens du fichier.
    corrections: Array.isArray(corrections) ? J.lireCorrections(corrections, fusions) : corrections,
    fusions,
    nomsFotmob,
    le: LE,
    revision: 1
  };
}
function traduire(rep, options = {}) {
  const ex = J.extraireFeuille365(rep);
  const ctx = contexteDe(rep, options);
  // E2b-1b (M-12) : la traduction ne lève jamais (elle rend une panne) ; une levée rougit par l'assertion.
  let plan;
  assert.doesNotThrow(() => {
    plan = J.traduireFeuille365(ex?.extrait, ctx);
  });
  return { ex, ctx, plan };
}
const ligneFeuille = (plan, membreId) => plan.lignesFeuille.find((l) => l.membre_id === membreId);
const lienDe = (plan, membreId) => [ligneFeuille(plan, membreId).player_id, ligneFeuille(plan, membreId).voie];
const membreReel = (rep, id) => ({ id, side: CAMPS.find((s) => membresDuCamp(rep, s).some((m) => m.id === id)), matchKey: `essai-${rep.game.id}`, athleteId: fiche(rep, id)?.athleteId ?? null, name: nomDe(rep, id), jerseyNumber: fiche(rep, id)?.jerseyNumber ?? null });

// ============================================================================= T4 : deux membres au même joueur (R17, R18)
test('T4. témoin FABRIQUÉ 4732616, 51148547 renommé comme 35341115 (même nom, n° 25 ; effectif de la feuille réelle) : deux membres au même fotmob-N, tous deux non reconnus, comptés ; écrit', () => {
  const rep = feuille(4732616);
  const effectifs = effectifsDe(feuille(4732616));
  Object.assign(fiche(rep, 51148547), { name: nomDe(rep, 35341115), jerseyNumber: 25 });
  const { plan } = traduire(rep, { effectifs });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(lienDe(plan, 35341115), [null, null]);
  assert.deepEqual(lienDe(plan, 51148547), [null, null]);
  assert.equal(plan.lignesPlayers.some((l) => l.player_id === idDe(35341115) || l.player_id === idDe(51148547)), false);
  assert.deepEqual([plan.comptes.contradictions, plan.comptes.nonReconnus, plan.comptes.reconnus], [2, 2, plan.comptes.membres - 2]);
});

test('T4. témoin FABRIQUÉ 4732616, le buteur 66424678 renommé comme 35341115 (n° 25) : les deux non reconnus, l un buteur : retenu buteur', () => {
  const rep = feuille(4732616);
  const effectifs = effectifsDe(feuille(4732616));
  Object.assign(fiche(rep, 66424678), { name: nomDe(rep, 35341115), jerseyNumber: 25 });
  const { plan } = traduire(rep, { effectifs });
  assert.deepEqual([plan.etat, plan.motif, plan.motifs], ['retenu', 'buteur', ['buteur']]);
  assert.deepEqual([lienDe(plan, 66424678), lienDe(plan, 35341115)], [[null, null], [null, null]]);
  assert.equal(plan.comptes.contradictions, 2);
});

test('T4. témoin FABRIQUÉ 4732616, même renommage de 51148547 et un lien « main » du fichier pour lui seul : le lien main reste, l autre tombe, compté 1', () => {
  const rep = feuille(4732616);
  const effectifs = effectifsDe(feuille(4732616));
  Object.assign(fiche(rep, 51148547), { name: nomDe(rep, 35341115), jerseyNumber: 25 });
  const corrections = [{ matchKey: 'essai-4732616', side: 'home', membreId: 51148547, playerId: idDe(35341115), raison: 'essai', le: LE }];
  const { plan } = traduire(rep, { effectifs, corrections });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(lienDe(plan, 51148547), [idDe(35341115), 'main']);
  assert.deepEqual(lienDe(plan, 35341115), [null, null]);
  assert.equal(plan.comptes.contradictions, 1);
  assert.equal(plan.lignesPlayers.filter((l) => l.player_id === idDe(35341115)).length, 1);
});

test('T4. témoin FABRIQUÉ 4732616, deux liens « main » du fichier (51148547 et 35341115) vers le même fotmob-N : aucun ne reste, comptés 2', () => {
  const corrections = [51148547, 35341115].map((membreId) => ({ matchKey: 'essai-4732616', side: 'home', membreId, playerId: idDe(35341115), raison: 'essai', le: LE }));
  const { plan } = traduire(feuille(4732616), { corrections });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([lienDe(plan, 51148547), lienDe(plan, 35341115)], [[null, null], [null, null]]);
  assert.equal(plan.comptes.contradictions, 2);
  assert.equal(plan.lignesPlayers.some((l) => l.player_id === idDe(35341115)), false);
});

test('T4. jumeau RÉEL 4732616 (ids différents) : reliés, aucune contradiction', () => {
  const { plan } = traduire(feuille(4732616));
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([lienDe(plan, 35341115), lienDe(plan, 51148547)], [[idDe(35341115), 'nom'], [idDe(51148547), 'nom']]);
  assert.equal(plan.comptes.contradictions, 0);
});

test('T4. jumeau : alias A vers B (B vers fotmob-99002) : relié par le fichier ; A et B directs vers le même fotmob-N sans alias : refusées, les deux, et A non reconnu fichier-refuse (E2b-1b, I-2)', () => {
  const rep = feuille(4732616);
  const index = J.lireCorrections([
    { athleteId: 999002, playerId: 'fotmob-99002', raison: 'essai', le: LE },
    { athleteId: 69601, memeQue: 999002, raison: 'essai', le: LE }
  ]);
  assert.deepEqual(index.refusees, []);
  assert.deepEqual(index.parAthlete.get(69601), { playerId: 'fotmob-99002', par: 'alias' });
  const ctx = { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: new Map([['fotmob-99002', 'Gallo FotMob']]) };
  const r = J.reconnaitre(membreReel(rep, 35341115), ctx);
  assert.deepEqual([r.playerId, r.voie, r.sousRegle, r.raison, r.nom, r.nomFotmob], ['fotmob-99002', 'main', null, null, nomDe(rep, 35341115), 'Gallo FotMob']);
  const deux = J.lireCorrections([
    { athleteId: 69601, playerId: 'fotmob-99002', raison: 'essai', le: LE },
    { athleteId: 999002, playerId: 'fotmob-99002', raison: 'essai', le: LE }
  ]);
  assert.equal(deux.refusees.length, 2);
  assert.deepEqual([deux.parAthlete.has(69601), deux.parAthlete.has(999002)], [false, false]);
  // E2b-1b (n° 4, I-2) : l'entrée refusée bloque sa clé (athleteId 69601) : non reconnu, sans retour à la règle.
  const r2 = J.reconnaitre(membreReel(rep, 35341115), { ...ctx, corrections: deux });
  assert.deepEqual([r2.playerId, r2.voie, r2.sousRegle, r2.raison, r2.nom], [null, null, null, 'fichier-refuse', nomDe(rep, 35341115)]);
});

// ============================================================================= T31 : le repli de R12
test('T31. témoin : « R{131}dvan Y{131}lmaz » n° 3 contre « Ridvan Yilmaz » n° 33 : voie nom', () => {
  const r = relier(membre(`R${IS}dvan Y${IS}lmaz`, 3), [ligne(9310, 'Ridvan Yilmaz', 33)]);
  assert.deepEqual(issue(r), ['fotmob-9310', 'nom', null, null]);
  assert.deepEqual([r.nom, r.nomFotmob], [`R${IS}dvan Y${IS}lmaz`, 'Ridvan Yilmaz']);
  assert.equal(J.cleDuNom(`Y${IS}lmaz R${IS}dvan`), 'ridvan yilmaz');
});

test('T31. jumeau : le même sans repli (option d essai) : non reconnu', () => {
  const avec = relier(membre(`R${IS}dvan Y${IS}lmaz`, 3), [ligne(9310, 'Ridvan Yilmaz', 33)]);
  assert.equal(avec.playerId, 'fotmob-9310');
  const r = relier(membre(`R${IS}dvan Y${IS}lmaz`, 3), [ligne(9310, 'Ridvan Yilmaz', 33)], { repli: false });
  assert.deepEqual(issue(r), rien('aucun-candidat'));
  assert.deepEqual(J.motsDuNom(`R${IS}dvan Y${IS}lmaz`, { repli: false }), ['r', 'dvan', 'y', 'lmaz']);
  assert.deepEqual(J.motsDuNom(`R${IS}dvan Y${IS}lmaz`), ['ridvan', 'yilmaz']);
});

test('T31. témoin : chaque lettre du repli, accents retirés, minuscules, ponctuation en blanc ; aucune lettre spéciale en clair dans le module', () => {
  const lettres = [[0xdf, 'ss'], [0x131, 'i'], [0x130, 'i'], [0xf8, 'o'], [0xd8, 'o'], [0x142, 'l'], [0x141, 'l'], [0x111, 'd'], [0x110, 'd'], [0xe6, 'ae'], [0xc6, 'ae']];
  for (const [code, par] of lettres) assert.deepEqual(J.motsDuNom(`k${L(code)}k`), [`k${par}k`], code.toString(16));
  assert.deepEqual(J.motsDuNom(`  ${AA}NGEL  Mart${ii}nez-L${oo}pez, Jr. `), ['angel', 'martinez', 'lopez', 'jr']);
  assert.deepEqual(J.motsDuNom("Wang Zhen'ao"), ['wang', 'zhen', 'ao']);
  assert.deepEqual([J.motsDuNom(''), J.motsDuNom(null), J.cleDuNom(null)], [[], [], '']);
  assert.equal(J.cleDuNom(`Gim${ee}nez El${ii}as`), J.cleDuNom('Elias Gimenez'));
  const texte = fs.readFileSync(MODULE, 'utf8');
  for (const [code] of lettres) assert.equal(texte.includes(L(code)), false, `U+${code.toString(16)} en clair`);
  assert.equal(/\\u[0-9a-fA-F{]/.test(texte), false, 'échappement \\u dans le module');
});

// ============================================================================= T41 : le fichier de corrections (R14, R16, R17)
const VIDE = [0, 0, null, null];
const videDe = (p) => [p?.lignesPlayers?.length, p?.lignesFeuille?.length, p?.deroule?.texte, p?.lineups?.texte];

test('T41. témoin RÉEL 4732616, fichier indisponible (ou absent) : panne corrections, plan vide, aucune marque', () => {
  const { plan, ctx, ex } = traduire(feuille(4732616), { corrections: { indisponible: true } });
  // Amendement C, règle 16 : le motif est lu aussi (la panne « corrections » a désormais deux motifs).
  assert.deepEqual([plan.etat, plan.panne, plan.motif], ['panne', 'corrections', 'corrections-indisponibles']);
  assert.deepEqual(videDe(plan), VIDE);
  assert.throws(() => J.marqueJoueurs365({ plan, avant: null, le: LE, lueLe: LE, rangee: ctx.rangee, revision: 1 }));
  const sans = J.traduireFeuille365(ex.extrait, { ...ctx, corrections: undefined });
  assert.deepEqual([sans.etat, sans.panne, sans.motif], ['panne', 'corrections', 'corrections-indisponibles']);
  for (const x of [null, undefined, 'pas une liste', { a: 1 }, 7]) assert.deepEqual(J.lireCorrections(x), { indisponible: true }, String(x));
});

test('T41. témoin RÉEL 4732616, playerId null au fichier pour l athleteId 69601 (35341115) : jamais relié, même par la règle', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep, { corrections: [{ athleteId: 69601, playerId: null, raison: 'essai', le: LE }] });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(lienDe(plan, 35341115), [null, null]);
  assert.equal(plan.lignesPlayers.some((l) => l.player_id === idDe(35341115)), false);
  const r = J.reconnaitre(membreReel(rep, 35341115), { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: J.lireCorrections([{ athleteId: 69601, playerId: null, raison: 'essai', le: LE }]), nomsFotmob: new Map() });
  assert.deepEqual([r.playerId, r.voie, r.nomFotmob, r.raison], [null, null, null, 'fichier-sans-joueur']);
  const parMembre = J.lireCorrections([{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: null, raison: 'essai', le: LE }]);
  assert.equal(J.reconnaitre(membreReel(rep, 35341115), { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: parMembre, nomsFotmob: new Map() }).raison, 'fichier-sans-joueur');
});

test('T41. témoin RÉEL 4732616, lien du fichier vers fotmob-99003, inconnu de l effectif et de nomsFotmob : non reconnu, lien-sans-nom', () => {
  const rep = feuille(4732616);
  const corrections = J.lireCorrections([{ athleteId: 69601, playerId: 'fotmob-99003', raison: 'essai', le: LE }]);
  const r = J.reconnaitre(membreReel(rep, 35341115), { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections, nomsFotmob: new Map([['fotmob-99004', 'Autre']]) });
  assert.deepEqual([r.playerId, r.voie, r.nomFotmob, r.raison, r.nom], [null, null, null, 'lien-sans-nom', nomDe(rep, 35341115)]);
  const { plan } = traduire(rep, { corrections: [{ athleteId: 69601, playerId: 'fotmob-99003', raison: 'essai', le: LE }] });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(lienDe(plan, 35341115), [null, null]);
});

test('T41. jumeau : fichier lisible, nom connu : relié, nom 365, nomFotmob de l effectif, sinon de nomsFotmob', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const eff = effectif(effectifsDe(rep).home);
  const versSiebert = J.lireCorrections([{ athleteId: 69601, playerId: idDe(51148547), raison: 'essai', le: LE }]);
  const a = J.reconnaitre(m, { dateMatch: DATE, effectif: eff, corrections: versSiebert, nomsFotmob: new Map([[idDe(51148547), 'Autre nom']]) });
  assert.deepEqual([a.playerId, a.voie, a.nom, a.nomFotmob, a.raison, a.sousRegle], [idDe(51148547), 'main', nomDe(rep, 35341115), nomDe(rep, 51148547), null, null]);
  const vers99003 = J.lireCorrections([{ athleteId: 69601, playerId: 'fotmob-99003', raison: 'essai', le: LE }]);
  const b = J.reconnaitre(m, { dateMatch: DATE, effectif: eff, corrections: vers99003, nomsFotmob: { 'fotmob-99003': 'Gallo FotMob' } });
  assert.deepEqual([b.playerId, b.voie, b.nom, b.nomFotmob, b.raison], ['fotmob-99003', 'main', nomDe(rep, 35341115), 'Gallo FotMob', null]);
  const parMembre = J.lireCorrections([{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: 'fotmob-99003', raison: 'essai', le: LE }]);
  const c = J.reconnaitre(m, { dateMatch: DATE, effectif: eff, corrections: parMembre, nomsFotmob: new Map([['fotmob-99003', 'Gallo FotMob']]) });
  assert.deepEqual([c.playerId, c.voie, c.nomFotmob], ['fotmob-99003', 'main', 'Gallo FotMob']);
  const autreMatch = J.lireCorrections([{ matchKey: 'essai-autre', side: 'home', membreId: 35341115, playerId: 'fotmob-99003', raison: 'essai', le: LE }]);
  const d = J.reconnaitre(m, { dateMatch: DATE, effectif: eff, corrections: autreMatch, nomsFotmob: new Map([['fotmob-99003', 'Gallo FotMob']]) });
  assert.deepEqual([d.playerId, d.voie], [idDe(35341115), 'nom']);
});

const forme = (x) => ({ raison: 'essai', le: LE, ...x });
test('T41. témoin (R17) : formes inconnues, clé en double à deux valeurs, alias sans direct, alias d alias, alias vers soi, deux directs au même joueur : refusées et comptées', () => {
  const idx = J.lireCorrections([
    forme({ athleteId: 1, playerId: 'fotmob-1', plus: 1 }),
    forme({ athleteId: '2', playerId: 'fotmob-2' }),
    forme({ athleteId: 3, playerId: '365:3' }),
    forme({ matchKey: 'm', side: 'nord', membreId: 4, playerId: null }),
    { athleteId: 5, playerId: 'fotmob-5', le: LE },
    forme({ athleteId: 6, playerId: 'fotmob-6', le: 'hier' }),
    forme({ athleteId: 8, playerId: 'fotmob-8', raison: ' ' }),
    'texte', null, 7, []
  ]);
  assert.equal(idx?.refusees?.length, 11);
  assert.ok(idx.refusees.every((x) => x.motif === 'forme-inconnue'), JSON.stringify(idx.refusees.map((x) => x.motif)));
  assert.equal(idx.parAthlete.size + idx.parMembre.size, 0);
  const doubles = J.lireCorrections([
    forme({ athleteId: 10, playerId: 'fotmob-10' }), forme({ athleteId: 10, playerId: 'fotmob-11' }),
    forme({ athleteId: 12, playerId: 'fotmob-12' }), forme({ athleteId: 12, memeQue: 13 }), forme({ athleteId: 13, playerId: 'fotmob-13' }),
    forme({ matchKey: 'm', side: 'home', membreId: 14, playerId: 'fotmob-14' }), forme({ matchKey: 'm', side: 'home', membreId: 14, playerId: null }),
    forme({ athleteId: 15, playerId: 'fotmob-15' }), forme({ athleteId: 15, playerId: 'fotmob-15', raison: 'copie' })
  ]);
  assert.deepEqual(doubles.refusees.map((x) => x.motif), ['cle-en-double', 'cle-en-double', 'cle-en-double', 'cle-en-double', 'cle-en-double', 'cle-en-double']);
  assert.deepEqual([...doubles.parAthlete.keys()].sort((a, b) => a - b), [13, 15]);
  assert.equal(doubles.parMembre.size, 0);
  const alias = J.lireCorrections([
    forme({ athleteId: 20, memeQue: 21 }),
    forme({ athleteId: 22, playerId: 'fotmob-22' }), forme({ athleteId: 23, memeQue: 22 }), forme({ athleteId: 24, memeQue: 23 }),
    forme({ athleteId: 25, memeQue: 25 }),
    forme({ athleteId: 26, playerId: 'fotmob-26' }), forme({ athleteId: 27, playerId: 'fotmob-26' }), forme({ athleteId: 28, memeQue: 26 })
  ]);
  assert.deepEqual(alias.refusees.map((x) => [x.entree.athleteId, x.motif]), [[20, 'alias-sans-direct'], [24, 'alias-d-alias'], [25, 'alias-vers-soi'], [26, 'meme-joueur'], [27, 'meme-joueur'], [28, 'alias-sans-direct']]);
  assert.deepEqual(alias.parAthlete.get(23), { playerId: 'fotmob-22', par: 'alias' });
  assert.deepEqual(alias.parAthlete.get(22), { playerId: 'fotmob-22', par: 'athlete' });
  assert.equal(alias.parAthlete.size, 2);
});

test('T41. jumeau (R17) : formes justes, doublon à la même valeur, alias en face d un direct, deux null : acceptées', () => {
  const idx = J.lireCorrections([
    forme({ athleteId: 30, playerId: 'fotmob-30' }), forme({ athleteId: 30, playerId: 'fotmob-30' }),
    forme({ athleteId: 31, memeQue: 30 }),
    forme({ athleteId: 32, playerId: null }), forme({ athleteId: 33, playerId: null }),
    forme({ matchKey: 'm', side: 'away', membreId: 34, playerId: 'fotmob-34' })
  ]);
  assert.deepEqual(idx.refusees, []);
  assert.deepEqual([idx.parAthlete.get(30), idx.parAthlete.get(31), idx.parAthlete.get(32), idx.parAthlete.get(33)], [
    { playerId: 'fotmob-30', par: 'athlete' }, { playerId: 'fotmob-30', par: 'alias' }, { playerId: null, par: 'athlete' }, { playerId: null, par: 'athlete' }]);
  assert.equal(idx.parMembre.size, 1);
  // Amendement C, règle 16 : l'index rend aussi les fusions de sa lecture (vide sans fusions).
  assert.deepEqual(J.lireCorrections([]), { parMembre: new Map(), parAthlete: new Map(), refusees: [], fusionsLues: new Map() });
});

// ============================================================================= T51 : l'effectif (R13)
test('T51. témoin : fenêtre du match moins 365 jours au 30/11/2026 ; un joueur, sa ligne la plus récente ; fusion A vers B : un candidat', () => {
  const e = effectif([
    ligne(9501, 'Hors Fenetre', 1, '2025-11-14'),
    ligne(9502, 'Bord Gauche', 2, '2025-11-15'),
    ligne(9503, 'Apres Fin', 3, '2026-12-01'),
    ligne(9504, 'Bord Droit', 4, '2026-11-30'),
    ligne(9505, 'Ancien Nom', 5, '2026-10-01'), ligne(9505, 'Nouveau Nom', 6, '2026-11-10'), ligne(9505, 'Plus Ancien', 7, '2026-09-01'),
    ligne(9506, 'Premier Egal', 8, '2026-11-02'), ligne(9506, 'Second Egal', 9, '2026-11-02')
  ]);
  assert.deepEqual(e, [
    { player_id: 'fotmob-9502', name: 'Bord Gauche', shirt_number: 2, date: '2025-11-15' },
    { player_id: 'fotmob-9504', name: 'Bord Droit', shirt_number: 4, date: '2026-11-30' },
    { player_id: 'fotmob-9505', name: 'Nouveau Nom', shirt_number: 6, date: '2026-11-10' },
    { player_id: 'fotmob-9506', name: 'Premier Egal', shirt_number: 8, date: '2026-11-02' }
  ]);
  const AB = [ligne(9507, 'Rasmus Falk', 7, '2026-10-01'), ligne(9508, 'Rasmus Falk', 7, '2026-11-01')];
  const r = relier(membre('Rasmus Falk', 7), AB, { fusions: new Map([['fotmob-9507', 'fotmob-9508']]) });
  assert.deepEqual(issue(r), ['fotmob-9508', 'nom', null, null]);
  const tard = effectif([ligne(9509, 'Nom De A', 7, '2026-11-20'), ligne(9510, 'Nom De B', 8, '2026-10-01')], DATE, { 'fotmob-9509': 'fotmob-9510' });
  assert.deepEqual(tard, [{ player_id: 'fotmob-9510', name: 'Nom De A', shirt_number: 7, date: '2026-11-20' }]);
  const chaine = effectif([ligne(9511, 'X Un', 1), ligne(9512, 'X Deux', 2), ligne(9513, 'X Trois', 3, '2026-10-01')], DATE, new Map([['fotmob-9511', 'fotmob-9512'], ['fotmob-9512', 'fotmob-9513']]));
  assert.deepEqual(chaine.map((x) => [x.player_id, x.name]), [['fotmob-9513', 'X Un']]);
  const boucle = effectif([ligne(9514, 'Y Un', 1), ligne(9515, 'Y Deux', 2)], DATE, new Map([['fotmob-9514', 'fotmob-9515'], ['fotmob-9515', 'fotmob-9514']]));
  assert.equal(boucle.length, 2);
});

test('T51. jumeau : les mêmes lignes de A et B au numéro du membre, sans fusion : deux candidats aux deux voies, plusieurs-compatibles', () => {
  const AB = [ligne(9507, 'Rasmus Falk', 7, '2026-10-01'), ligne(9508, 'Rasmus Falk', 7, '2026-11-01')];
  const avec = relier(membre('Rasmus Falk', 7), AB, { fusions: new Map([['fotmob-9507', 'fotmob-9508']]) });
  assert.equal(avec.playerId, 'fotmob-9508');
  assert.deepEqual(issue(relier(membre('Rasmus Falk', 7), AB)), rien('plusieurs-compatibles'));
  const e = effectif([ligne(9516, 'Bon Id', 1), { player_id: 'name:x', name: 'Mauvais', shirt_number: 2, date: '2026-11-01' }, { player_id: '365:9', name: 'Autre', shirt_number: 3, date: '2026-11-01' }, ligne(9517, 'Sans Date', 4, 'demain')]);
  assert.deepEqual(e.map((x) => x.player_id), ['fotmob-9516']);
});

// ============================================================================= T68 : les 16 cas de la voie « numero-nom-prenom » (R15)
const CAS = [
  [1, `El${ii}as Gim${ee}nez`, 11, [[9101, `Juan Gim${ee}nez`, 11]], rien('prenom-incompatible')],
  [2, 'Eder Jimenez', 12, [[9102, `Carlos Jim${ee}nez`, 12]], rien('prenom-incompatible')],
  [3, 'Jhostin Mina', 14, [[9103, 'Jonnathan Mina', 14]], rien('prenom-incompatible')],
  [4, 'Kristian Lonebu', 20, [[9104, 'Kristian Eriksen', 20]], rien('sans-nom-de-famille')],
  [5, 'Kristian Lonebu', 20, [[9105, 'Kristian Hemmingsen Lonebu', 20]], relie(9105, 'a')],
  [6, `${AA}ngel Mart${ii}nez`, 12, [[9106, `Antonino Mart${ii}nez`, 12]], rien('prenom-incompatible')],
  [7, 'Zachary Fernandez', 23, [[9107, 'Zach Fernandez', 23]], relie(9107, 'b')],
  [8, 'Evgeniy Latyshonok', 1, [[9108, 'Evgeny Latishonok', 1]], relie(9108, 'a')],
  [9, 'Aleksandr Maximenko', 98, [[9109, 'Aleksandar Maksimenko', 98]], relie(9109, 'd')],
  [10, 'Alisson', 1, [[9110, 'Alisson Becker', 1]], relie(9110, 'mononyme')],
  [11, "Wang Zhen'ao", 19, [[9111, 'Zhenao Wang', 19]], relie(9111, 'b')],
  [12, 'Leonardo Lopes', 22, [[9112, 'Leo Da Silva Lopes', 22]], relie(9112, 'b')],
  [13, 'Elias Gimenez Ruiz', 11, [[9101, `Juan Gim${ee}nez`, 11], [9113, `El${ii}as Gim${ee}nez`, 11]], relie(9113, 'a')],
  [14, `D. D${ii}az`, 7, [[9114, `Daniel D${ii}az`, 7], [9115, `David D${ii}az`, 7]], rien('plusieurs-compatibles')],
  [15, 'Puma Rodriguez', 2, [[9116, `Jos${ee} Rodriguez`, 2]], rien('prenom-incompatible')],
  [16, 'Mario Lopez', 9, [[9117, 'Marko Lopez', 9]], relie(9117, 'd')]
];
const lignesDuCas = (l) => l.map(([id, name, numero]) => ligne(id, name, numero));
for (const [n, nom, numero, l, attendu] of CAS) {
  test(`T68. témoin cas ${n} : « ${nom} » n° ${numero} contre ${l.map(([id, x]) => `${x} (${id})`).join(', ')} : ${attendu[0] ?? 'rien'}${attendu[2] ? `, (${attendu[2]})` : ''}`, () => {
    // E2b-1b (M-12) : reconnaitre ne lève jamais ; une levée rougit par l'assertion.
    let r;
    assert.doesNotThrow(() => {
      r = relier(membre(nom, numero), lignesDuCas(l));
    });
    assert.deepEqual(issue(r), attendu);
    const lie = l.find(([id]) => `fotmob-${id}` === attendu[0]);
    assert.deepEqual([r.nom, r.nomFotmob], [nom, lie ? lie[1] : null]);
  });
}

const JUMEAUX_T68 = [
  [1, `J. Gim${ee}nez`, 11, [[9101, `Juan Gim${ee}nez`, 11]], relie(9101, 'c')],
  [2, 'C. Jimenez', 12, [[9102, `Carlos Jim${ee}nez`, 12]], relie(9102, 'c')],
  [3, 'J. Mina', 14, [[9103, 'Jonnathan Mina', 14]], relie(9103, 'c')],
  [4, 'Kristian Lonebu', 20, [[9105, 'Kristian Hemmingsen Lonebu', 20]], relie(9105, 'a')],
  [6, `A. Mart${ii}nez`, 12, [[9106, `Antonino Mart${ii}nez`, 12]], relie(9106, 'c')],
  [14, `D. D${ii}az`, 7, [[9114, `Daniel D${ii}az`, 7]], relie(9114, 'c')],
  [15, 'J. Rodriguez', 2, [[9116, `Jos${ee} Rodriguez`, 2]], relie(9116, 'c')]
];
for (const [n, nom, numero, l, attendu] of JUMEAUX_T68) {
  test(`T68. jumeau du cas ${n} : « ${nom} » n° ${numero} : ${attendu[0]}, (${attendu[2]})`, () => {
    let r;
    assert.doesNotThrow(() => {
      r = relier(membre(nom, numero), lignesDuCas(l));
    });
    assert.deepEqual(issue(r), attendu);
  });
}

// ============================================================================= T69, T70, T71, T73 : ordre, date, mots, raisons
test('T69. témoin : « Elias Gimenez » n° 11 contre « El{ED}as Gim{E9}nez » n° 5 (9201) et « Elias Gimenez Ruiz » n° 11 (9202) : 9201 par la voie nom ; la voie prénom seule donnerait 9202', () => {
  const lignes = [ligne(9201, `El${ii}as Gim${ee}nez`, 5), ligne(9202, 'Elias Gimenez Ruiz', 11)];
  assert.deepEqual(issue(relier(membre('Elias Gimenez', 11), lignes)), ['fotmob-9201', 'nom', null, null]);
  assert.deepEqual(issue(relier(membre('Elias Gimenez', 11), lignes.slice(1))), relie(9202, 'a'));
});

test('T69. jumeau : « Juan Gomez » n° 8 contre deux « Juan G{F3}mez », n° 5 et n° 8 : deux par la voie nom, le n° 8 par la voie prénom, (a) ; au n° 3 : aucun-candidat', () => {
  const lignes = [ligne(9203, `Juan G${oo}mez`, 5), ligne(9204, `Juan G${oo}mez`, 8)];
  assert.deepEqual(issue(relier(membre('Juan Gomez', 8), lignes)), relie(9204, 'a'));
  assert.deepEqual(issue(relier(membre('Juan Gomez', 3), lignes)), rien('aucun-candidat'));
});

test('T70. témoin : cas 4 le 15/11/2026 et le 15/06/2027 : rien (la date du match ne change rien)', () => {
  for (const dateMatch of ['2026-11-15', '2027-06-15']) {
    assert.deepEqual(issue(relier(membre('Kristian Lonebu', 20), [ligne(9104, 'Kristian Eriksen', 20)], { dateMatch })), rien('sans-nom-de-famille'), dateMatch);
  }
});

test('T70. jumeau : cas 5 aux deux dates : (a)', () => {
  for (const dateMatch of ['2026-11-15', '2027-06-15']) {
    assert.deepEqual(issue(relier(membre('Kristian Lonebu', 20), [ligne(9105, 'Kristian Hemmingsen Lonebu', 20)], { dateMatch })), relie(9105, 'a'), dateMatch);
  }
});

test('T71. témoin : particule, suffixe, initiale de fin, pliage', () => {
  assert.deepEqual(issue(relier(membre('Kevin De Bruyne', 17), [ligne(9301, 'De Bruyne', 17)])), relie(9301, 'mononyme'));
  assert.deepEqual(issue(relier(membre('Vinicius Junior', 7), [ligne(9302, 'Vinicius Jr', 7)])), relie(9302, 'mononyme'));
  assert.deepEqual(issue(relier(membre('Silva J.', 10), [ligne(9303, 'Joao Silva Santos', 10)])), relie(9303, 'c'));
  assert.equal(J.plier('latyshonok'), J.plier('latishonok'));
  assert.deepEqual([J.plier('evgeniy'), J.plier('evgeny'), J.plier('jonnathan'), J.plier('maximenko')], ['evgeni', 'evgeni', 'jonathan', 'maksimenko']);
});

test('T71. jumeau : « Dee » pour « De », « Juniors » et « Jrs » pour « Junior » et « Jr », des deux côtés ; « Silva Jo » : rien', () => {
  assert.equal(relier(membre('Kevin De Bruyne', 17), [ligne(9301, 'De Bruyne', 17)]).playerId, 'fotmob-9301');
  assert.deepEqual(issue(relier(membre('Kevin Dee Bruyne', 17), [ligne(9301, 'Dee Bruyne', 17)])), rien('prenom-incompatible'));
  assert.deepEqual(issue(relier(membre('Vinicius Juniors', 7), [ligne(9302, 'Vinicius Jrs', 7)])), rien('sans-nom-de-famille'));
  assert.deepEqual(issue(relier(membre('Silva Jo', 10), [ligne(9303, 'Joao Silva Santos', 10)])), rien('sans-nom-de-famille'));
});

test('T71. témoin : bornes des prénoms : 2 lettres en tête (b), autre initiale (c), 4 lettres à distance 1 et 5 lettres à distance 2 (d), nom de famille deux fois (première occurrence seule ôtée) : rien', () => {
  assert.deepEqual(issue(relier(membre('Jo Silva', 10), [ligne(9304, 'Joao Silva', 10)])), rien('prenom-incompatible'));
  assert.deepEqual(issue(relier(membre('P. Rodriguez', 2), [ligne(9116, `Jos${ee} Rodriguez`, 2)])), rien('prenom-incompatible'));
  assert.deepEqual(issue(relier(membre('Ivan Petrov', 4), [ligne(9305, 'Ivon Petrov', 4)])), rien('prenom-incompatible'));
  assert.deepEqual(issue(relier(membre('Mario Lopez', 9), [ligne(9306, 'Mirko Lopez', 9)])), rien('prenom-incompatible'));
  assert.deepEqual(issue(relier(membre('Lopez Lopez', 5), [ligne(9307, 'Lopez Garcia', 5)])), rien('prenom-incompatible'));
});

test('T71. jumeau : les mêmes juste au-delà de chaque borne : reliés', () => {
  assert.deepEqual(issue(relier(membre('Joa Silva', 10), [ligne(9304, 'Joao Silva', 10)])), relie(9304, 'b'));
  assert.deepEqual(issue(relier(membre('J. Rodriguez', 2), [ligne(9116, `Jos${ee} Rodriguez`, 2)])), relie(9116, 'c'));
  assert.deepEqual(issue(relier(membre('Ivana Petrov', 4), [ligne(9305, 'Ivona Petrov', 4)])), relie(9305, 'd'));
  assert.deepEqual(issue(relier(membre('Mario Lopez', 9), [ligne(9306, 'Marko Lopez', 9)])), relie(9306, 'd'));
  assert.deepEqual(issue(relier(membre('Lopez Lopez', 5), [ligne(9307, 'Lopez Lopez Garcia', 5)])), relie(9307, 'a'));
});

test('T73. témoin : chaque raison d un non-reconnu, la première qui vaut', () => {
  assert.deepEqual(issue(relier(membre('Kristian Lonebu', 20), [])), rien('effectif-vide'));
  assert.deepEqual(issue(relier(membre(`D. D${ii}az`, '7'), [ligne(9114, `Daniel D${ii}az`, 7)])), rien('sans-numero'));
  assert.deepEqual(issue(relier(membre(`D. D${ii}az`, null), [ligne(9114, `Daniel D${ii}az`, 7)])), rien('sans-numero'));
  assert.deepEqual(issue(relier(membre(`D. D${ii}az`, 7.5), [ligne(9114, `Daniel D${ii}az`, 7)])), rien('sans-numero'));
  assert.deepEqual(issue(relier(membre('Kristian Lonebu', 21), [ligne(9105, 'Kristian Hemmingsen Lonebu', 20)])), rien('aucun-candidat'));
  assert.deepEqual(issue(relier(membre(`D. D${ii}az`, 7), [ligne(9114, `Daniel D${ii}az`, 7), ligne(9115, `David D${ii}az`, 7)])), rien('plusieurs-compatibles'));
  assert.deepEqual(issue(relier(membre(`El${ii}as Gim${ee}nez`, 11), [ligne(9101, `Juan Gim${ee}nez`, 11)])), rien('prenom-incompatible'));
  assert.deepEqual(issue(relier(membre('Kristian Lonebu', 20), [ligne(9104, 'Kristian Eriksen', 20)])), rien('sans-nom-de-famille'));
  const r = relier(membre('Kristian Lonebu', 20), []);
  assert.deepEqual([r.nom, r.nomFotmob], ['Kristian Lonebu', null]);
});

test('T73. jumeau : chaque cas complété : relié, raison null', () => {
  assert.deepEqual(issue(relier(membre('Kristian Lonebu', 20), [ligne(9105, 'Kristian Hemmingsen Lonebu', 20)])), relie(9105, 'a'));
  assert.deepEqual(issue(relier(membre(`D. D${ii}az`, 7), [ligne(9114, `Daniel D${ii}az`, 7)])), relie(9114, 'c'));
  assert.deepEqual(issue(relier(membre('Kristian Lonebu', 20), [ligne(9105, 'Kristian Hemmingsen Lonebu', 20)])), relie(9105, 'a'));
  assert.deepEqual(issue(relier(membre(`J. Gim${ee}nez`, 11), [ligne(9101, `Juan Gim${ee}nez`, 11)])), relie(9101, 'c'));
  assert.deepEqual(issue(relier(membre('Kristian Lonebu', 20), [ligne(9104, 'Kristian Eriksen', 20), ligne(9105, 'Kristian Hemmingsen Lonebu', 20)])), relie(9105, 'a'));
  const r = relier(membre('Kristian Lonebu', 20), [ligne(9105, 'Kristian Hemmingsen Lonebu', 20)]);
  assert.deepEqual([r.nom, r.nomFotmob], ['Kristian Lonebu', 'Kristian Hemmingsen Lonebu']);
});

// ============================================================================= E2b-1b (C-1, amendement B du 22/12/2026)
// ----------------------------------------------------------------------------- T77 : les fusions dans les liens du fichier (n° 3, I-1)
const A_FUSIONNE = 'fotmob-99050';
const C_FUSIONNE = 'fotmob-99051';
/** A fusionné dans B = le fotmob-N FABRIQUÉ de 35341115 ; C fusionné dans A (chaîne C → A → B). */
const FUSIONS_AB = () => new Map([[A_FUSIONNE, idDe(35341115)], [C_FUSIONNE, A_FUSIONNE]]);

test('T77. témoin RÉEL 4732616 (cas 2 d I-1), lien du fichier de 35341115 (athleteId 69601) vers A fusionné dans B, nom de A connu : ligne écrite avec fotmob-B, voie main', () => {
  const rep = feuille(4732616);
  const corrections = [{ athleteId: 69601, playerId: A_FUSIONNE, raison: 'essai', le: LE }];
  const { plan } = traduire(rep, { corrections, fusions: FUSIONS_AB(), nomsFotmob: new Map([[A_FUSIONNE, 'Nom De A']]) });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(lienDe(plan, 35341115), [idDe(35341115), 'main']);
  assert.equal(plan.lignesPlayers.some((l) => l.player_id === A_FUSIONNE), false);
  assert.equal(plan.lignesPlayers.filter((l) => l.player_id === idDe(35341115)).length, 1);
});

test('T77. témoin RÉEL 4732616 (cas 1 d I-1), le même lien, nom de A inconnu, puis la chaîne C → A → B : relié par le fichier à fotmob-B, plus de lien-sans-nom', () => {
  const rep = feuille(4732616);
  for (const cible of [A_FUSIONNE, C_FUSIONNE]) {
    const { plan } = traduire(rep, { corrections: [{ athleteId: 69601, playerId: cible, raison: 'essai', le: LE }], fusions: FUSIONS_AB() });
    assert.equal(plan.etat, 'ecrit', cible);
    assert.deepEqual(lienDe(plan, 35341115), [idDe(35341115), 'main'], cible);
  }
  const index = J.lireCorrections([{ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: A_FUSIONNE, raison: 'essai', le: LE }], FUSIONS_AB());
  assert.deepEqual(index.parMembre.get('essai-4732616|home|35341115'), { playerId: idDe(35341115), par: 'membre' });
});

test('T77. jumeau RÉEL 4732616 (R18), 51148547 relié au fichier vers A (fusionné dans B), 35341115 relié à B par la règle : un seul lien reste, le main ; compté 1', () => {
  const rep = feuille(4732616);
  const corrections = [{ matchKey: 'essai-4732616', side: 'home', membreId: 51148547, playerId: A_FUSIONNE, raison: 'essai', le: LE }];
  const { plan } = traduire(rep, { corrections, fusions: FUSIONS_AB(), nomsFotmob: new Map([[A_FUSIONNE, 'Nom De A']]) });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual([lienDe(plan, 51148547), lienDe(plan, 35341115)], [[idDe(35341115), 'main'], [null, null]]);
  assert.equal(plan.comptes.contradictions, 1);
  assert.equal(plan.lignesPlayers.filter((l) => l.player_id === idDe(35341115)).length, 1);
});

test('T77. jumeau : deux entrées directes, vers A et vers B (A fusionné dans B) : refusées meme-joueur, les deux, telles que le fichier les écrit ; sans fusions, acceptées telles quelles', () => {
  const liste = [{ athleteId: 999061, playerId: A_FUSIONNE, raison: 'essai', le: LE }, { athleteId: 999062, playerId: idDe(35341115), raison: 'essai', le: LE }];
  const avec = J.lireCorrections(liste, FUSIONS_AB());
  assert.deepEqual(avec.refusees.map((x) => [x.entree.athleteId, x.entree.playerId, x.motif]), [[999061, A_FUSIONNE, 'meme-joueur'], [999062, idDe(35341115), 'meme-joueur']]);
  assert.equal(avec.parAthlete.size, 0);
  assert.deepEqual(liste[0], { athleteId: 999061, playerId: A_FUSIONNE, raison: 'essai', le: LE });
  const sans = J.lireCorrections(liste);
  assert.deepEqual(sans.refusees, []);
  assert.deepEqual([sans.parAthlete.get(999061), sans.parAthlete.get(999062)], [{ playerId: A_FUSIONNE, par: 'athlete' }, { playerId: idDe(35341115), par: 'athlete' }]);
  assert.deepEqual(J.lireCorrections(liste, null), sans);
});

// ----------------------------------------------------------------------------- T78 : une entrée refusée bloque sa clé (n° 4, I-2)
const bloque = (plus) => ({ raison: 'essai', le: LE, ...plus });
test('T78. témoin RÉEL 4732616, athleteId 69601 (35341115) : playerId null puis une 2e ligne vers fotmob-99060 (clé en double) : non reconnu fichier-refuse, jamais par la règle ; 2 refusées comptées au plan', () => {
  const rep = feuille(4732616);
  const corrections = [bloque({ athleteId: 69601, playerId: null }), bloque({ athleteId: 69601, playerId: 'fotmob-99060' })];
  const index = J.lireCorrections(corrections);
  assert.deepEqual(index.refusees.map((x) => x.motif), ['cle-en-double', 'cle-en-double']);
  const r = J.reconnaitre(membreReel(rep, 35341115), { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: new Map() });
  assert.deepEqual(issue(r), rien('fichier-refuse'));
  const { plan } = traduire(rep, { corrections });
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(lienDe(plan, 35341115), [null, null]);
  assert.equal(plan.comptes.refusees, 2);
  assert.equal(plan.lignesPlayers.some((l) => l.player_id === idDe(35341115)), false);
});

test('T78. témoin RÉEL 4732616, chaque autre refus dont la clé se lit bloque : forme membre en double, alias vers soi, alias sans direct, deux directs au même joueur', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const cas = [
    [bloque({ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: null }), bloque({ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: 'fotmob-99061' })],
    [bloque({ athleteId: 69601, memeQue: 69601 })],
    [bloque({ athleteId: 69601, memeQue: 999063 })],
    [bloque({ athleteId: 69601, playerId: 'fotmob-99064' }), bloque({ athleteId: 999064, playerId: 'fotmob-99064' })]
  ];
  for (const liste of cas) {
    const index = J.lireCorrections(liste);
    assert.ok(index.refusees.length > 0, JSON.stringify(liste));
    const r = J.reconnaitre(m, { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: new Map([['fotmob-99064', 'Nom']]) });
    assert.deepEqual(issue(r), rien('fichier-refuse'), JSON.stringify(liste));
  }
});

// Amendement C, règle 18 : la forme inconnue À athleteId LISIBLE de ce jumeau (69601) bloque désormais le membre : elle
// est devenue le témoin T98. Il reste ici une forme inconnue SANS athleteId, qui ne bloque toujours rien.
test('T78. jumeau RÉEL 4732616 : la seule 1re ligne (playerId null) : non reconnu par le fichier (fichier-sans-joueur) ; sans aucune ligne : relié par nom ; forme inconnue sans athleteId : rien de bloqué, relié par nom', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const ctx = (liste) => ({ dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: J.lireCorrections(liste), nomsFotmob: new Map() });
  assert.deepEqual(issue(J.reconnaitre(m, ctx([bloque({ athleteId: 69601, playerId: null })]))), rien('fichier-sans-joueur'));
  assert.deepEqual(issue(J.reconnaitre(m, ctx([]))), [idDe(35341115), 'nom', null, null]);
  const inconnue = J.lireCorrections([bloque({ playerId: 'fotmob-99065', plus: 1 })]);
  assert.deepEqual(inconnue.refusees.map((x) => x.motif), ['forme-inconnue']);
  assert.deepEqual(issue(J.reconnaitre(m, { ...ctx([]), corrections: inconnue })), [idDe(35341115), 'nom', null, null]);
  const { plan } = traduire(rep, { corrections: [bloque({ playerId: 'fotmob-99065', plus: 1 })] });
  assert.deepEqual([plan.etat, plan.comptes.refusees], ['ecrit', 1]);
  assert.deepEqual(lienDe(plan, 35341115), [idDe(35341115), 'nom']);
});

test('T78. jumeau RÉEL 4732616 : un lien membre accepté passe avant une clé athleteId bloquée ; un membre sans athleteId ne lit pas les clés athleteId', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const liste = [bloque({ athleteId: 69601, memeQue: 69601 }), bloque({ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: idDe(51148547) })];
  const r = J.reconnaitre(m, { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: J.lireCorrections(liste), nomsFotmob: new Map() });
  assert.deepEqual([r.playerId, r.voie, r.raison], [idDe(51148547), 'main', null]);
  const sansAthlete = { ...m, athleteId: null };
  const r2 = J.reconnaitre(sansAthlete, { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: J.lireCorrections([liste[0]]), nomsFotmob: new Map() });
  assert.deepEqual([r2.playerId, r2.voie, r2.raison], [idDe(35341115), 'nom', null]);
});

// ----------------------------------------------------------------------------- T82 : nom vide et numéro (n° 9, I-7, M-3)
const cyrillique = () => [0x418, 0x432, 0x430, 0x43d, 0x20, 0x41f, 0x435, 0x442, 0x440, 0x43e, 0x432].map(L).join('');
test('T82. témoin : membre au nom null, vide, puis tout en cyrillique, n° 9, contre une seule ligne au nom null n° 5 : jamais par la voie nom, aucun-candidat', () => {
  assert.deepEqual(J.motsDuNom(cyrillique()), []);
  for (const nom of [null, '', cyrillique()]) assert.deepEqual(issue(relier(membre(nom, 9), [ligne(9801, null, 5)])), rien('aucun-candidat'), String(nom));
  assert.deepEqual(issue(relier(membre(null, 9), [ligne(9802, cyrillique(), 5)])), rien('aucun-candidat'));
});

test('T82. jumeau : la même ligne au n° 9 : sans-nom-de-famille', () => {
  for (const nom of [null, '', cyrillique()]) assert.deepEqual(issue(relier(membre(nom, 9), [ligne(9801, null, 9)])), rien('sans-nom-de-famille'), String(nom));
});

test('T82. témoin (M-3) : numéro 0 ou -1 du membre, contre une ligne au même numéro : sans-numero', () => {
  for (const n of [0, -1]) assert.deepEqual(issue(relier(membre(`D. D${ii}az`, n), [ligne(9114, `Daniel D${ii}az`, n)])), rien('sans-numero'), String(n));
});

test('T82. jumeau (M-3) : numéro 1 des deux côtés : relié (c)', () => {
  assert.deepEqual(issue(relier(membre(`D. D${ii}az`, 1), [ligne(9114, `Daniel D${ii}az`, 1)])), relie(9114, 'c'));
});

// ----------------------------------------------------------------------------- T84 : l'effectif, dernier numéro non nul (n° 14, M-4 point 2)
test('T84. témoin : une dernière ligne sans numéro (null, 0, -1) n efface pas le numéro : celui de la ligne d avant reste, le lien par le prénom est gardé', () => {
  for (const sans of [null, 0, -1]) {
    const lignes = [ligne(9114, `Daniel D${ii}az`, 7, '2026-10-01'), ligne(9114, `Daniel D${ii}az`, sans, '2026-11-01')];
    assert.deepEqual(effectif(lignes), [{ player_id: 'fotmob-9114', name: `Daniel D${ii}az`, shirt_number: 7, date: '2026-11-01' }], String(sans));
    assert.deepEqual(issue(relier(membre(`D. D${ii}az`, 7), lignes)), relie(9114, 'c'), String(sans));
  }
});

test('T84. jumeau : une dernière ligne au numéro 8 : le numéro 8 ; sans aucun numéro valide : null, sans-numero au membre sans numéro, aucun-candidat sinon', () => {
  assert.deepEqual(effectif([ligne(9114, 'Daniel Diaz', 7, '2026-10-01'), ligne(9114, 'Daniel Diaz', 8, '2026-11-01')])[0].shirt_number, 8);
  assert.deepEqual(effectif([ligne(9114, 'Daniel Diaz', 0, '2026-10-01'), ligne(9114, 'Daniel Diaz', null, '2026-11-01')])[0].shirt_number, null);
  assert.deepEqual(issue(relier(membre('D. Diaz', 7), [ligne(9114, 'Daniel Diaz', 0)])), rien('aucun-candidat'));
});

// ----------------------------------------------------------------------------- T88, T89 : M-13 (c) et (d)
test('T88. témoin (M-13 c) : « Omar Diallo » n° 8 contre « Oumar Diallo » n° 8 (4 lettres contre 5) : prenom-incompatible', () => {
  assert.deepEqual(issue(relier(membre('Omar Diallo', 8), [ligne(9881, 'Oumar Diallo', 8)])), rien('prenom-incompatible'));
});

test('T88. jumeau : « Omari Diallo » contre « Oumari Diallo » (5 lettres contre 6, distance 1) : (d)', () => {
  assert.deepEqual(issue(relier(membre('Omari Diallo', 8), [ligne(9882, 'Oumari Diallo', 8)])), relie(9882, 'd'));
});

test('T89. témoin RÉEL 4732616 (M-13 d) : forme membre et forme athleteId pour 35341115, vers deux joueurs : la forme membre décide', () => {
  const rep = feuille(4732616);
  const liste = [bloque({ athleteId: 69601, playerId: 'fotmob-99071' }), bloque({ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: 'fotmob-99072' })];
  const noms = new Map([['fotmob-99071', 'Par Athlete'], ['fotmob-99072', 'Par Membre']]);
  for (const ordre of [liste, [...liste].reverse()]) {
    const r = J.reconnaitre(membreReel(rep, 35341115), { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: J.lireCorrections(ordre), nomsFotmob: noms });
    assert.deepEqual([r.playerId, r.voie, r.nomFotmob], ['fotmob-99072', 'main', 'Par Membre']);
  }
});

test('T89. jumeau : la seule forme athleteId : elle décide', () => {
  const rep = feuille(4732616);
  const r = J.reconnaitre(membreReel(rep, 35341115), { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: J.lireCorrections([bloque({ athleteId: 69601, playerId: 'fotmob-99071' })]), nomsFotmob: new Map([['fotmob-99071', 'Par Athlete']]) });
  assert.deepEqual([r.playerId, r.voie, r.nomFotmob], ['fotmob-99071', 'main', 'Par Athlete']);
});

// ============================================================================= E2b-1c (C-1, amendement C du 22/12/2026)
// ----------------------------------------------------------------------------- T96 : l'index lu avec les fusions du contexte (règle 16, I-1)
/** A fusionné dans B (le fotmob-N FABRIQUÉ de 35341115) ; C vers D, une autre fusion ; le lien X vers A (athleteId 69601). */
const A_VERS_B = () => new Map([[A_FUSIONNE, idDe(35341115)]]);
const C_VERS_D = ['fotmob-99052', 'fotmob-99053'];
const VERS_A = [{ athleteId: 69601, playerId: A_FUSIONNE, raison: 'essai', le: LE }];
const NOMS_A = () => new Map([[A_FUSIONNE, 'Nom De A']]);
const PANNE_FUSIONS = ['panne', 'corrections', 'fusions-differentes'];
const issueDe = (plan) => [plan.etat, plan.panne, plan.motif];

test('T96. témoin RÉEL 4732616 (amendement C, règle 16), index lu SANS fusions, ctx.fusions A vers B, lien X vers A : panne corrections fusions-differentes, plan vide, aucune ligne fotmob-A', () => {
  const rep = feuille(4732616);
  const { plan } = traduire(rep, { corrections: J.lireCorrections(VERS_A), fusions: A_VERS_B(), nomsFotmob: NOMS_A() });
  assert.deepEqual(issueDe(plan), PANNE_FUSIONS);
  assert.deepEqual(videDe(plan), VIDE);
  assert.equal(JSON.stringify(plan.lignesPlayers).includes(A_FUSIONNE), false);
  // Le plan de la l. 1044 (corrections-indisponibles) : comptes de base, refusees et fichierRefuse à null.
  assert.deepEqual([plan.comptes.refusees, plan.comptes.fichierRefuse, Object.hasOwn(plan.comptes, 'fichierRefuse')], [null, null, true]);
});

test('T96. témoin RÉEL 4732616, index lu AVEC A vers B, ctx.fusions A vers B et C vers D : la même panne ; un index sans fusionsLues (lu sans fusions), ctx.fusions A vers B : la même panne', () => {
  const rep = feuille(4732616);
  const p = traduire(rep, { corrections: J.lireCorrections(VERS_A, A_VERS_B()), fusions: new Map([[A_FUSIONNE, idDe(35341115)], C_VERS_D]), nomsFotmob: NOMS_A() }).plan;
  assert.deepEqual(issueDe(p), PANNE_FUSIONS);
  assert.deepEqual(videDe(p), VIDE);
  const sansChamp = { parMembre: new Map(), parAthlete: new Map([[69601, { playerId: A_FUSIONNE, par: 'athlete' }]]), refusees: [] };
  const q = traduire(rep, { corrections: sansChamp, fusions: A_VERS_B(), nomsFotmob: NOMS_A() }).plan;
  assert.deepEqual(issueDe(q), PANNE_FUSIONS);
  assert.deepEqual(videDe(q), VIDE);
});

test('T96. jumeau RÉEL 4732616 : lu AVEC A vers B, ctx.fusions A vers B : écrit sous fotmob-B ; mêmes paires en Map et en objet, autre ordre : écrit ; sans fusions des deux côtés (index sans fusionsLues compris) : écrit', () => {
  const rep = feuille(4732616);
  const lu = J.lireCorrections(VERS_A, A_VERS_B());
  assert.deepEqual(lu.fusionsLues, new Map([[A_FUSIONNE, idDe(35341115)]]));
  const a = traduire(rep, { corrections: lu, fusions: A_VERS_B(), nomsFotmob: NOMS_A() }).plan;
  assert.deepEqual([a.etat, a.panne], ['ecrit', null]);
  assert.deepEqual(lienDe(a, 35341115), [idDe(35341115), 'main']);
  assert.equal(a.lignesPlayers.some((l) => l.player_id === A_FUSIONNE), false);
  const enMap = new Map([[A_FUSIONNE, idDe(35341115)], C_VERS_D]);
  const enObjet = { [C_VERS_D[0]]: C_VERS_D[1], [A_FUSIONNE]: idDe(35341115) };
  for (const [lecture, contexte] of [[enMap, enObjet], [enObjet, enMap]]) {
    const b = traduire(rep, { corrections: J.lireCorrections(VERS_A, lecture), fusions: contexte, nomsFotmob: NOMS_A() }).plan;
    assert.deepEqual([b.etat, b.panne], ['ecrit', null]);
    assert.deepEqual(lienDe(b, 35341115), [idDe(35341115), 'main']);
  }
  for (const fusions of [new Map(), null, undefined, {}]) {
    const c = traduire(rep, { corrections: J.lireCorrections(VERS_A), fusions, nomsFotmob: NOMS_A() }).plan;
    assert.deepEqual([c.etat, c.panne], ['ecrit', null], String(fusions));
    assert.deepEqual(lienDe(c, 35341115), [A_FUSIONNE, 'main'], String(fusions));
  }
  assert.deepEqual(J.lireCorrections(VERS_A).fusionsLues, new Map());
  const sansChamp = { parMembre: new Map(), parAthlete: new Map(), refusees: [] };
  assert.deepEqual([traduire(rep, { corrections: sansChamp, fusions: new Map() }).plan.etat, traduire(rep, { corrections: sansChamp, fusions: new Map() }).plan.panne], ['ecrit', null]);
});

// Amendement E, n° 2 (I-2) : la règle 16 dans l'autre sens, index lu AVEC les fusions, contexte SANS (vert par nature ;
// rouge sous le mutant « panne seulement si ctx.fusions est non vide », J l. 1099). Jumeau : T96 jumeau ci-dessus (l. 662).
test('T96. témoin RÉEL 4732616 (amendement E, n° 2), index lu AVEC A vers B, ctx.fusions new Map(), null, {} ou undefined (posé après contexteDe) : panne corrections fusions-differentes, plan vide, aucune ligne fotmob-A', () => {
  const rep = feuille(4732616);
  const ex = J.extraireFeuille365(rep);
  assert.equal(ex.ok, true);
  for (const fusions of [new Map(), null, {}, undefined]) {
    const ctx = contexteDe(rep, { corrections: J.lireCorrections(VERS_A, A_VERS_B()), nomsFotmob: NOMS_A() });
    // Le défaut de contexteDe (l. 58) change undefined en Map vide : la valeur est posée après lui.
    ctx.fusions = fusions;
    assert.deepEqual(ctx.corrections.fusionsLues, new Map([[A_FUSIONNE, idDe(35341115)]]), String(fusions));
    let plan;
    assert.doesNotThrow(() => {
      plan = J.traduireFeuille365(ex.extrait, ctx);
    });
    assert.deepEqual(issueDe(plan), PANNE_FUSIONS, String(fusions));
    assert.deepEqual(videDe(plan), VIDE, String(fusions));
    assert.equal(JSON.stringify(plan.lignesPlayers).includes(A_FUSIONNE), false, String(fusions));
  }
});

// ----------------------------------------------------------------------------- T97 : le compte des membres en fichier-refuse (règle 17, I-2)
test('T97. témoin RÉEL 4732616 (amendement C, règle 17), clé athleteId en double sur un membre de la feuille (69601, 35341115) : fichierRefuse 1, refusees 2, dans le plan et à plat dans la marque', () => {
  const rep = feuille(4732616);
  const corrections = [bloque({ athleteId: 69601, playerId: null }), bloque({ athleteId: 69601, playerId: 'fotmob-99060' })];
  const { plan, ctx } = traduire(rep, { corrections });
  assert.deepEqual([plan.comptes.fichierRefuse, plan.comptes.refusees], [1, 2]);
  assert.equal(plan.etat, 'ecrit');
  assert.deepEqual(lienDe(plan, 35341115), [null, null]);
  const marque = J.marqueJoueurs365({ plan, avant: null, le: LE, lueLe: LE, rangee: ctx.rangee, revision: 1 });
  assert.deepEqual([marque.fichierRefuse, marque.refusees], [1, 2]);
  const cles = Object.keys(marque);
  assert.equal(cles.indexOf('fichierRefuse'), cles.indexOf('refusees') + 1);
});

test('T97. jumeau RÉEL 4732616 : la même faute sur un athleteId absent de la feuille (999097) : fichierRefuse 0, refusees 2 ; avant l identité (fichier indisponible) : null', () => {
  const rep = feuille(4732616);
  const corrections = [bloque({ athleteId: 999097, playerId: null }), bloque({ athleteId: 999097, playerId: 'fotmob-99060' })];
  const { plan } = traduire(rep, { corrections });
  assert.deepEqual([plan.comptes.fichierRefuse, plan.comptes.refusees, plan.etat], [0, 2, 'ecrit']);
  const panne = traduire(rep, { corrections: { indisponible: true } }).plan;
  assert.deepEqual([panne.comptes.fichierRefuse, panne.comptes.refusees], [null, null]);
  assert.equal(Object.hasOwn(panne.comptes, 'fichierRefuse'), true);
});

// ----------------------------------------------------------------------------- T98 : une forme inconnue à athleteId lisible bloque ce membre (règle 18)
test('T98. témoin RÉEL 4732616 (amendement C, règle 18 ; l ancien jumeau de T78), forme inconnue { athleteId: 69601, playerId, plus: 1 }, puis athleteId « 69601 » en texte : fichier-refuse ; fichierRefuse 1, refusees 1 ; une entrée directe valide au même 69601 ne passe pas le blocage', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const ctx = (index) => ({ dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: new Map([['fotmob-99067', 'Nom Direct']]) });
  for (const entree of [bloque({ athleteId: 69601, playerId: 'fotmob-99065', plus: 1 }), bloque({ athleteId: '69601', playerId: 'fotmob-99065' })]) {
    const inconnue = J.lireCorrections([entree]);
    assert.deepEqual(inconnue.refusees.map((x) => x.motif), ['forme-inconnue'], JSON.stringify(entree));
    assert.deepEqual(issue(J.reconnaitre(m, ctx(inconnue))), rien('fichier-refuse'), JSON.stringify(entree));
    const { plan } = traduire(rep, { corrections: [entree] });
    assert.deepEqual([plan.etat, plan.comptes.fichierRefuse, plan.comptes.refusees], ['ecrit', 1, 1], JSON.stringify(entree));
    assert.deepEqual(lienDe(plan, 35341115), [null, null], JSON.stringify(entree));
  }
  const accepteEtBloque = J.lireCorrections([bloque({ athleteId: 69601, playerId: 'fotmob-99067' }), bloque({ athleteId: 69601, playerId: 'fotmob-99065', plus: 1 })]);
  // Amendement E, règle 32 (décision 2 ; § 7 n° 3 et § 8 : assertion d'avant réécrite) : le direct bloqué n'est plus gardé.
  assert.equal(accepteEtBloque.parAthlete.has(69601), false);
  assert.deepEqual(issue(J.reconnaitre(m, ctx(accepteEtBloque))), rien('fichier-refuse'));
});

test('T98. jumeau RÉEL 4732616 : athleteId illisible (abc, 0, -1, 1.5, null, absent), entrée non objet, seule la forme membre lisible : rien de bloqué, relié par nom', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const relieParNom = [idDe(35341115), 'nom', null, null];
  const cas = [
    ...['abc', 0, -1, 1.5, null].map((athleteId) => bloque({ athleteId, playerId: 'fotmob-99065', plus: 1 })),
    bloque({ playerId: 'fotmob-99065', plus: 1 }),
    'texte', 69601, null, [69601],
    bloque({ matchKey: 'essai-4732616', side: 'home', membreId: 35341115, playerId: 'fotmob-99066', plus: 1 })
  ];
  for (const e of cas) {
    const index = J.lireCorrections([e]);
    assert.deepEqual(index.refusees.map((x) => x.motif), ['forme-inconnue'], JSON.stringify(e));
    assert.deepEqual(issue(J.reconnaitre(m, { dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: new Map() })), relieParNom, JSON.stringify(e));
  }
  const { plan } = traduire(rep, { corrections: cas });
  assert.deepEqual([plan.etat, plan.comptes.fichierRefuse, plan.comptes.refusees], ['ecrit', 0, cas.length]);
  assert.deepEqual(lienDe(plan, 35341115), [idDe(35341115), 'nom']);
});

// ----------------------------------------------------------------------------- Amendement E, règle 32 : le direct d'un athlète bloqué n'est pas gardé (I-1, décision 2)
/** P = fotmob-99111 (nommé) ; (1) le direct 999111 vers P ; (2) X = 69601 (membre 35341115) même que 999111 ; (3) une forme inconnue à 999111. */
const P_32 = 'fotmob-99111';
const DIRECT_32 = () => bloque({ athleteId: 999111, playerId: P_32 });
const ALIAS_32 = () => bloque({ athleteId: 69601, memeQue: 999111 });
const INCONNUES_32 = () => [bloque({ athleteId: 999111, playerId: 'fotmob-99112', plus: 1 }), bloque({ athleteId: '999111', playerId: 'fotmob-99112' })];
const NOMS_32 = () => new Map([[P_32, 'Nom De P']]);
const motifsDe = (index) => index.refusees.map((x) => x.motif);

test('T98. témoin RÉEL 4732616 (amendement E, règle 32) : (1) direct 999111 vers P, (2) alias 69601 même que 999111, (3) forme inconnue à 999111 (plus: 1, puis « 999111 » en texte) : le direct n est pas gardé, l alias devient alias-sans-direct ; parAthlete sans 999111 ni 69601 ; X fichier-refuse ; plan écrit, fichierRefuse 1, refusees 2, aucune ligne sous P', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  assert.equal(m.athleteId, 69601);
  const ctx = (index) => ({ dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: NOMS_32() });
  for (const inconnue of INCONNUES_32()) {
    const dit = JSON.stringify(inconnue);
    const liste = [DIRECT_32(), ALIAS_32(), inconnue];
    const index = J.lireCorrections(liste);
    assert.deepEqual([index.parAthlete.has(999111), index.parAthlete.has(69601)], [false, false], dit);
    assert.deepEqual(motifsDe(index), ['alias-sans-direct', 'forme-inconnue'], dit);
    // § 8 n° 1 : le direct bloqué ne va pas dans refusees ; les refusées rendues telles que le fichier les écrit.
    assert.deepEqual(index.refusees.map((x) => x.entree), [liste[1], liste[2]], dit);
    assert.deepEqual(issue(J.reconnaitre(m, ctx(index))), rien('fichier-refuse'), dit);
    const { plan } = traduire(rep, { corrections: liste, nomsFotmob: NOMS_32() });
    assert.deepEqual([plan.etat, plan.comptes.fichierRefuse, plan.comptes.refusees], ['ecrit', 1, 2], dit);
    assert.deepEqual(lienDe(plan, 35341115), [null, null], dit);
    assert.equal(plan.lignesPlayers.some((l) => l.player_id === P_32), false, dit);
  }
});

test('T98. jumeaux RÉELS 4732616 (amendement E, règle 32) : sans (3), X relié main à P ; (3) bien écrite (direct 999111 vers fotmob-99112) : clé en double, X fichier-refuse ; (3) sur 999112 : X relié main à P ; (1), (3) et un direct 999113 vers P : deux meme-joueur, parAthlete vide', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const ctx = (index) => ({ dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: NOMS_32() });
  const relieAP = [P_32, 'main', null, null];
  // Sans (3) : le direct gardé, l'alias le suit.
  const sansListe = [DIRECT_32(), ALIAS_32()];
  const sans = J.lireCorrections(sansListe);
  assert.deepEqual(motifsDe(sans), []);
  assert.deepEqual(sans.parAthlete.get(69601), { playerId: P_32, par: 'alias' });
  assert.deepEqual(issue(J.reconnaitre(m, ctx(sans))), relieAP);
  const p1 = traduire(rep, { corrections: sansListe, nomsFotmob: NOMS_32() }).plan;
  assert.deepEqual([p1.etat, p1.comptes.fichierRefuse, p1.comptes.refusees], ['ecrit', 0, 0]);
  assert.deepEqual(lienDe(p1, 35341115), [P_32, 'main']);
  // (3) bien écrite : deux directs à 999111, deux valeurs : cle-en-double (les deux), l'alias sans direct, X bloqué.
  const double = J.lireCorrections([DIRECT_32(), ALIAS_32(), bloque({ athleteId: 999111, playerId: 'fotmob-99112' })]);
  assert.deepEqual(motifsDe(double), ['cle-en-double', 'alias-sans-direct', 'cle-en-double']);
  assert.deepEqual(issue(J.reconnaitre(m, ctx(double))), rien('fichier-refuse'));
  // (3) sur un autre athlète (999112) : rien ne bloque 999111.
  const ailleursListe = [DIRECT_32(), ALIAS_32(), bloque({ athleteId: 999112, playerId: 'fotmob-99112', plus: 1 })];
  const ailleurs = J.lireCorrections(ailleursListe);
  assert.deepEqual(motifsDe(ailleurs), ['forme-inconnue']);
  assert.deepEqual([ailleurs.parAthlete.get(999111), ailleurs.parAthlete.get(69601)], [{ playerId: P_32, par: 'athlete' }, { playerId: P_32, par: 'alias' }]);
  assert.deepEqual(issue(J.reconnaitre(m, ctx(ailleurs))), relieAP);
  const p3 = traduire(rep, { corrections: ailleursListe, nomsFotmob: NOMS_32() }).plan;
  assert.deepEqual([p3.etat, p3.comptes.fichierRefuse, p3.comptes.refusees], ['ecrit', 0, 1]);
  assert.deepEqual(lienDe(p3, 35341115), [P_32, 'main']);
  // § 8 n° 2 : le direct bloqué compte pour meme-joueur (l. 343) : avec un direct 999113 vers P, les deux directs sont refusés.
  const deux = J.lireCorrections([DIRECT_32(), bloque({ athleteId: 999111, playerId: 'fotmob-99112', plus: 1 }), bloque({ athleteId: 999113, playerId: P_32 })]);
  assert.deepEqual(motifsDe(deux), ['meme-joueur', 'forme-inconnue', 'meme-joueur']);
  assert.equal(deux.parAthlete.size, 0);
});

// Amendement E, témoin de plus (survivant « lien accepté avant le blocage », mutants-identite-1c.json l. 14, essai T98,
// ESSAIS/mutants-identite-1c-1e.txt, 19:21) : depuis la règle 32, le direct d'une clé bloquée n'est plus gardé (Id l. 725 du
// départ) ; il reste un lien du fichier sur une clé bloquée : l'alias accepté dont l'athleteId PROPRE est visé par une forme
// inconnue (la règle 32 ne vise que les directs). Le blocage (J l. 402 du départ) passe avant ce lien.
test('T98. témoin RÉEL 4732616 (amendement C, règle 18 ; amendement E, témoin de plus) : direct 999111 vers P, alias 69601 même que 999111, forme inconnue à 69601 : l alias reste dans parAthlete, X fichier-refuse ; plan écrit, fichierRefuse 1, refusees 1, aucune ligne sous P', () => {
  const rep = feuille(4732616);
  const m = membreReel(rep, 35341115);
  const ctx = (index) => ({ dateMatch: DATE, effectif: effectif(effectifsDe(rep).home), corrections: index, nomsFotmob: NOMS_32() });
  const liste = [DIRECT_32(), ALIAS_32(), bloque({ athleteId: 69601, playerId: 'fotmob-99113', plus: 1 })];
  const index = J.lireCorrections(liste);
  assert.deepEqual(motifsDe(index), ['forme-inconnue']);
  assert.deepEqual([index.parAthlete.get(999111), index.parAthlete.get(69601)], [{ playerId: P_32, par: 'athlete' }, { playerId: P_32, par: 'alias' }]);
  assert.deepEqual(issue(J.reconnaitre(m, ctx(index))), rien('fichier-refuse'));
  const { plan } = traduire(rep, { corrections: liste, nomsFotmob: NOMS_32() });
  assert.deepEqual([plan.etat, plan.comptes.fichierRefuse, plan.comptes.refusees], ['ecrit', 1, 1]);
  assert.deepEqual(lienDe(plan, 35341115), [null, null]);
  assert.equal(plan.lignesPlayers.some((l) => l.player_id === P_32), false);
});

// ----------------------------------------------------------------------------- T99 : l'empreinte du fichier lu et des fusions (règle 19, décision 3)
test('T99. témoin (amendement C, règle 19) : empreinteDesCorrections, sha1 du fichier lu et des fusions : égale (deux appels, copie, ordre des clés, Map ou objet, chaîne résolue), différente (valeur, entrée, fusion), null hors liste ; entrées inchangées', () => {
  assert.equal(typeof J.empreinteDesCorrections, 'function');
  const E = J.empreinteDesCorrections;
  const liste = [bloque({ athleteId: 69601, playerId: 'fotmob-99070' }), bloque({ matchKey: 'm', side: 'home', membreId: 5, playerId: null, raison: 'autre' }), bloque({ athleteId: 7, playerId: 'fotmob-7', plus: { b: 1, a: [{ d: 1, c: 2 }] } })];
  const fusions = new Map([['fotmob-99071', 'fotmob-99072'], ['fotmob-99073', 'fotmob-99074']]);
  const copie = structuredClone(liste);
  const base = E(liste, fusions);
  assert.match(String(base), /^[0-9a-f]{40}$/);
  assert.equal(E(liste, fusions), base);
  assert.equal(E(structuredClone(liste), new Map(fusions)), base);
  const retourne = (o) => Object.fromEntries(Object.entries(o).reverse());
  assert.equal(E([retourne(liste[0]), liste[1], retourne({ ...liste[2], plus: { a: [retourne(liste[2].plus.a[0])], b: 1 } })], fusions), base);
  assert.equal(E(liste, { 'fotmob-99073': 'fotmob-99074', 'fotmob-99071': 'fotmob-99072' }), base);
  const chaine = new Map([['fotmob-99071', 'fotmob-99072'], ['fotmob-99072', 'fotmob-99075']]);
  const resolue = new Map([['fotmob-99071', 'fotmob-99075'], ['fotmob-99072', 'fotmob-99075']]);
  assert.equal(E(liste, chaine), E(liste, resolue));
  assert.deepEqual(liste, copie);
  assert.notEqual(E([{ ...liste[0], playerId: 'fotmob-99079' }, liste[1], liste[2]], fusions), base);
  assert.notEqual(E([liste[0], liste[1], { ...liste[2], plus: { b: 2, a: liste[2].plus.a } }], fusions), base);
  assert.notEqual(E([...liste, bloque({ athleteId: 8, playerId: 'fotmob-8' })], fusions), base);
  assert.notEqual(E(liste.slice(1), fusions), base);
  assert.notEqual(E(liste, new Map([...fusions, ['fotmob-99076', 'fotmob-99077']])), base);
  assert.notEqual(E(liste, new Map([['fotmob-99071', 'fotmob-99078'], ['fotmob-99073', 'fotmob-99074']])), base);
  assert.notEqual(E(liste, chaine), E(liste, new Map([['fotmob-99071', 'fotmob-99072'], ['fotmob-99072', 'fotmob-99075'], ['fotmob-99099', 'fotmob-99098']])));
  assert.equal(E(liste), E(liste, null));
  assert.equal(E(liste), E(liste, new Map()));
  assert.notEqual(E(liste), base);
  for (const x of [null, undefined, { indisponible: true }, 'texte', 7]) assert.equal(E(x, fusions), null, String(x));
  assert.deepEqual(liste, copie);
});

// ----------------------------------------------------------------------------- T100 : la boucle de fusions dans lireCorrections (règle 23)
const [F_A, F_B, F_C] = ['fotmob-99081', 'fotmob-99082', 'fotmob-99083'];
test('T100. témoin (amendement C, règle 23) : lireCorrections, fusions A vers B, B vers A, C vers C, entrées X vers A, Y vers B, Z vers C : la valeur rendue se lit, liens tels quels, aucun meme-joueur', () => {
  const index = J.lireCorrections([bloque({ athleteId: 999081, playerId: F_A }), bloque({ athleteId: 999082, playerId: F_B }), bloque({ athleteId: 999083, playerId: F_C })], new Map([[F_A, F_B], [F_B, F_A], [F_C, F_C]]));
  assert.deepEqual(index.refusees, []);
  assert.deepEqual([999081, 999082, 999083].map((id) => index.parAthlete.get(id)), [{ playerId: F_A, par: 'athlete' }, { playerId: F_B, par: 'athlete' }, { playerId: F_C, par: 'athlete' }]);
});

test('T100. jumeau : chaîne A vers B vers C : X vers A rendu C', () => {
  const index = J.lireCorrections([bloque({ athleteId: 999081, playerId: F_A })], new Map([[F_A, F_B], [F_B, F_C]]));
  assert.deepEqual(index.parAthlete.get(999081), { playerId: F_C, par: 'athlete' });
  assert.deepEqual(index.refusees, []);
});

// Amendement E, n° 9 (M-4) : une queue qui entre dans une boucle (vert par nature ; rouge sous les mutants « queue laissée en
// place », J l. 262, et « effectif à un pas, fusions brutes », J l. 275). Jumeaux : les deux T100 ci-dessus.
test('T100. témoin (amendement E, n° 9) : fusions X vers A, A vers B, B vers A : lireCorrections du direct 999084 vers X rend A, aucune refusée, fusionsLues X vers A, A vers A, B vers B ; effectifDuClub (X au 2026-10-01, A et B au 2026-11-01, match au 2026-11-15) : A (nom, numéro et date de sa ligne) puis B, rien sous X', () => {
  const F_X = 'fotmob-99084';
  const fusions = () => new Map([[F_X, F_A], [F_A, F_B], [F_B, F_A]]);
  const index = J.lireCorrections([bloque({ athleteId: 999084, playerId: F_X })], fusions());
  assert.deepEqual(index.parAthlete.get(999084), { playerId: F_A, par: 'athlete' });
  assert.deepEqual(index.refusees, []);
  assert.deepEqual(index.fusionsLues, new Map([[F_X, F_A], [F_A, F_A], [F_B, F_B]]));
  const lignes = [ligne(99084, 'Nom De X', 4, '2026-10-01'), ligne(99081, 'Nom De A', 5, '2026-11-01'), ligne(99082, 'Nom De B', 6, '2026-11-01')];
  assert.deepEqual(effectif(lignes, DATE, fusions()), [
    { player_id: F_A, name: 'Nom De A', shirt_number: 5, date: '2026-11-01' },
    { player_id: F_B, name: 'Nom De B', shirt_number: 6, date: '2026-11-01' }
  ]);
});

// Amendement E, n° 9 (M-3 c) : l'ordre des entrées compte (vert par nature ; rouge sous le mutant « entrées triées », J
// l. 372). Jumeau : T99 ci-dessus, l'ordre des CLÉS sans effet (Id l. 761 au départ : retourne).
test('T99. témoin (amendement E, n° 9) : deux entrées permutées (la 1re et la 2e, puis la 2e et la 3e) : empreintes différentes ; remises dans l ordre : la même', () => {
  const E = J.empreinteDesCorrections;
  const liste = [bloque({ athleteId: 69601, playerId: 'fotmob-99070' }), bloque({ matchKey: 'm', side: 'home', membreId: 5, playerId: null, raison: 'autre' }), bloque({ athleteId: 7, playerId: 'fotmob-7', plus: { b: 1, a: [{ d: 1, c: 2 }] } })];
  const fusions = new Map([['fotmob-99071', 'fotmob-99072']]);
  const base = E(liste, fusions);
  assert.match(String(base), /^[0-9a-f]{40}$/);
  assert.notEqual(E([liste[1], liste[0], liste[2]], fusions), base);
  assert.notEqual(E([liste[0], liste[2], liste[1]], fusions), base);
  assert.notEqual(E([liste[1], liste[0]], fusions), E([liste[0], liste[1]], fusions));
  assert.equal(E([liste[0], liste[1], liste[2]], fusions), base);
});
