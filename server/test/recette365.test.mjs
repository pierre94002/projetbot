/**
 * Lot C-6 (03/12/2026 ; conception C-E1 § 8.4 et annexe G.2 ; décision 75) — la recette quand FotMob est fermé aux
 * programmes et que 365Scores prend la main :
 *   R1  etatFotmobLu rend « coupe » quand la dernière passe saute les 6 étapes FotMob avec la raison de l'interrupteur ;
 *   R2  sinon, l'ancien comportement est gardé (autre raison, une étape qui a tourné, aucune étape FotMob) ;
 *   R3  la raison et les 6 étapes recopiées dans le classeur sont celles du bloc C-0 de matchStatsAutoRefresh.js (lu
 *       comme du texte : le classeur reste pur) ;
 *   R4  le journal note « en-panne → coupe » UNE fois, et n'en sort pas sur un refresh-status illisible ou une passe
 *       coupée avant les étapes FotMob ; il en sort quand une étape FotMob a vraiment tourné ;
 *   R5  noter365 (S5-365) note chaque transition de sante-365.json, une fois, même après un redémarrage ;
 *   R6  sans sante-365.json : aucun bruit ; illisible : signalé comme les autres fichiers, sans événement.
 * Aucune base, aucun processus (git factice qui lève, journal Windows muet), rien sous server/data/runtime : un dossier
 * temporaire par essai.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as J from '../src/data/recette/journalDeLaRecette.js';
import { etatFotmobLu, fotmobCoupeDansLaPasse, RAISON_INTERRUPTEUR_FOTMOB, ETAPES_FOTMOB } from '../src/data/recette/classerLesEvenements.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const MIN = 60_000;
const RECETTE_RODAGE = Object.freeze({ rodageDepuis: null, debut: null, jours: 14, relances: [], empreinteDesCauses: null, debutDeLaFenetre: null });
const JW_MUET = async () => ({ lisible: true, evenements: [] });
const GIT_INTERDIT = async () => {
  throw new Error('git interdit dans cet essai');
};

function banc({ debut = '2026-11-18T09:00:00Z' } = {}) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'recette365-'));
  const sources = { runtime: path.join(dossier, 'runtime'), sauvegardes: path.join(dossier, 'sauvegardes') };
  fs.mkdirSync(path.join(sources.runtime, 'journal-claude'), { recursive: true });
  fs.mkdirSync(sources.sauvegardes, { recursive: true });
  const chemins = J.cheminsDeLaRecette({ racineHorsOneDrive: path.join(dossier, 'recette'), dossierRuntime: path.join(dossier, 'journal') });
  const h = { t: Date.parse(debut) };
  let n = 0;
  // Une taille différente à chaque écriture : le lecteur du journal ne garde pas une vieille valeur (cache date + taille).
  const ecrire = (rel, v) => fs.writeFileSync(path.join(dossier, rel), typeof v === 'string' ? v : JSON.stringify({ ...v, _n: '.'.repeat(++n) }));
  const creer = (options = {}) => J.creerJournal({ chemins, sources, horloge: () => h.t, pid: 4242, demarreLe: h.t, recette: RECETTE_RODAGE, lireJW: JW_MUET, git: GIT_INTERDIT, lireEmpreinte: async () => null, racineDuDepot: dossier, journal: { warn() {}, log() {} }, avantDemarrage: { battement: null, marque: null }, ...options });
  const lireJour = (jour = '2026-11-18') => JSON.parse(fs.readFileSync(chemins.fichierDuJour(jour), 'utf8'));
  const battement = () => JSON.parse(fs.readFileSync(chemins.battement, 'utf8'));
  const avancer = (minutes) => {
    h.t += minutes * MIN;
  };
  const nettoyer = () => fs.rmSync(dossier, { recursive: true, force: true });
  return { ecrire, creer, lireJour, battement, avancer, nettoyer, h };
}

const passe = (id, steps) => ({ id, reason: 'périodique', startedAt: id, finishedAt: id, durationMs: 60_000, outcome: 'ok', steps });
const refresh = (history) => ({ version: 1, running: null, history, alerts: {} });
const coupees = () => ETAPES_FOTMOB.map((key) => ({ key, label: key, status: 'skipped', summary: RAISON_INTERRUPTEUR_FOTMOB, durationMs: 0 }));
const du = (r, type) => (r.evenements ?? []).filter((e) => e.type === type);

test('R1 : les 6 étapes FotMob sautées par l’interrupteur → « coupe », même si sante-fotmob.json garde sa série d’échecs', () => {
  const r = refresh([passe('2026-12-03T13:00:00.000Z', [{ key: 'audit', status: 'ok' }, ...coupees(), { key: 'resultats365', status: 'ok' }])]);
  assert.equal(fotmobCoupeDansLaPasse(r), true);
  assert.deepEqual(etatFotmobLu({ sante: { erreursDeSuite: 7, derniereErreur: { nature: 'acces-refuse', le: '2026-12-01T19:00:00Z' } }, refresh: r, maintenant: Date.parse('2026-12-03T13:05:00Z') }), { etat: 'coupe', raison: 'interrupteur (décision 75)', nature: null, detecteParLAppli: true });
  assert.equal(etatFotmobLu({ sante: null, refresh: r, maintenant: 0 }).etat, 'coupe');
});

test('R2 : l’ancien comportement est gardé hors de l’interrupteur (autre raison, une étape qui tourne, aucune étape FotMob, rien à lire)', () => {
  const pasDue = refresh([passe('p', ETAPES_FOTMOB.map((key) => ({ key, status: 'skipped', summary: 'Pas due à cette passe.' })))]);
  const uneTourne = refresh([passe('p', coupees().map((e, i) => (i === 0 ? { key: e.key, status: 'error', summary: 'HTTP 403' } : e)))]);
  const sansFotmob = refresh([passe('p', [{ key: 'audit', status: 'ok' }])]);
  for (const r of [pasDue, uneTourne, sansFotmob, refresh([]), null]) assert.equal(fotmobCoupeDansLaPasse(r), false);
  assert.equal(etatFotmobLu({ sante: { erreursDeSuite: 5 }, refresh: pasDue, maintenant: 0 }).etat, 'en-panne');
  assert.equal(etatFotmobLu({ sante: { erreursDeSuite: 5 }, refresh: null, maintenant: 0 }).etat, 'en-panne');
  assert.equal(etatFotmobLu({ sante: null, refresh: refresh([passe('p', [{ key: 'feuilles', status: 'error' }, { key: 'calendrier', status: 'error' }])]), maintenant: 0 }).etat, 'en-panne');
  assert.equal(etatFotmobLu({ sante: { derniereReussite: '2026-11-30T10:00:00Z' }, refresh: sansFotmob, maintenant: 0 }).etat, 'ok');
  assert.equal(etatFotmobLu({ sante: null, refresh: null, maintenant: 0 }).etat, 'inconnu');
});

test('R3 : la raison et les 6 étapes du classeur sont celles du bloc C-0 de matchStatsAutoRefresh.js ; le classeur n’importe rien de neuf', () => {
  const source = fs.readFileSync(path.join(ICI, '../src/jobs/matchStatsAutoRefresh.js'), 'utf8');
  const raison = source.match(/const RAISON_FOTMOB_FERME = '([^']+)';/);
  const etapes = source.match(/const ETAPES_FOTMOB_COUPEES = Object\.freeze\(\[([^\]]+)\]\);/);
  assert.ok(raison && etapes, 'le bloc C-0 est trouvé');
  assert.equal(RAISON_INTERRUPTEUR_FOTMOB, raison[1]);
  assert.deepEqual([...ETAPES_FOTMOB], [...etapes[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  const classeur = fs.readFileSync(path.join(ICI, '../src/data/recette/classerLesEvenements.js'), 'utf8');
  const blocs = [...classeur.matchAll(/\/\/ \[365, séance 1 : ajout pur, début\]([\s\S]*?)\/\/ \[365, séance 1 : ajout pur, fin\]/g)].map((m) => m[1]);
  assert.equal(blocs.length, 4, '2 blocs du lot C-6 + 2 de la reprise 1 (TYPES_INFO, direct suspendu)');
  for (const b of blocs) assert.ok(!/^\s*import\b/m.test(b) && !/\bimport\(/.test(b), 'aucun import dans les blocs du classeur');
});

test('R4 : le journal note « en-panne → coupe » une fois ; ni refresh-status illisible ni passe coupée n’en sortent ; une étape FotMob qui tourne, si', async () => {
  const b = banc();
  try {
    b.ecrire('runtime/sante-fotmob.json', { erreursDeSuite: 6, derniereErreur: { nature: 'acces-refuse', le: '2026-11-18T08:00:00Z' } });
    b.ecrire('runtime/refresh-status.json', refresh([passe('2026-11-18T08:50:00.000Z', [{ key: 'calendrier', status: 'error' }, { key: 'feuilles', status: 'error' }])]));
    const j = b.creer();
    await j.tour();
    b.avancer(10);
    b.ecrire('runtime/refresh-status.json', refresh([passe('2026-11-18T09:05:00.000Z', coupees())]));
    await j.tour();
    b.avancer(10);
    await j.tour(); // même fichier : rien de neuf
    b.avancer(10);
    b.ecrire('runtime/refresh-status.json', '{ pas du json');
    assert.deepEqual(await j.tour(), { reussi: false });
    b.avancer(10);
    b.ecrire('runtime/refresh-status.json', refresh([passe('2026-11-18T09:35:00.000Z', [{ key: 'audit', status: 'ok' }])]));
    await j.tour();
    let r = b.lireJour();
    assert.deepEqual(r.fotmob.transitions.map((t) => [t.de, t.vers]), [[null, 'en-panne'], ['en-panne', 'coupe']]);
    assert.equal(du(r, 'fotmob').length, 2);
    assert.match(du(r, 'fotmob')[1].texte, /en-panne → coupe \(interrupteur \(décision 75\)\)/);
    // Retour arrière : une étape FotMob tourne et réussit → on sort de « coupe ».
    b.avancer(10);
    b.ecrire('runtime/sante-fotmob.json', { erreursDeSuite: 0, derniereReussite: '2026-11-18T09:44:00Z' });
    b.ecrire('runtime/refresh-status.json', refresh([passe('2026-11-18T09:45:00.000Z', [{ key: 'calendrier', status: 'ok' }])]));
    await j.tour();
    r = b.lireJour();
    assert.deepEqual(r.fotmob.transitions.map((t) => t.vers), ['en-panne', 'coupe', 'ok']);
  } finally {
    b.nettoyer();
  }
});

test('R5 : noter365 (S5-365) note chaque transition de sante-365.json une fois, même après un redémarrage', async () => {
  const b = banc();
  try {
    const j = b.creer();
    await j.tour(); // pas encore de sante-365.json
    b.avancer(10);
    b.ecrire('runtime/sante-365.json', { version: 1, etat: 'ok', raison: null, derniereReussite: '2026-11-18T09:09:00Z', erreursDeSuite: 0 });
    await j.tour();
    b.avancer(10);
    await j.tour();
    b.avancer(10);
    b.ecrire('runtime/sante-365.json', { version: 1, etat: 'en-panne', raison: 'client fermé le 2026-11-18T09:25:00Z : accès refusé (403)', derniereErreur: { nature: 'acces-refuse', le: '2026-11-18T09:25:00Z' }, erreursDeSuite: 1 });
    await j.tour();
    // Redémarrage le même jour : l'état vu est relu, rien n'est noté deux fois.
    b.avancer(3);
    const j2 = b.creer({ pid: 4343, demarreLe: b.h.t, avantDemarrage: { battement: b.battement(), marque: null } });
    await j2.tour();
    b.avancer(10);
    b.ecrire('runtime/sante-365.json', { version: 1, etat: 'ok', raison: null, derniereReussite: '2026-11-18T09:50:00Z', erreursDeSuite: 0 });
    await j2.tour();
    const r = b.lireJour();
    const evs = du(r, '365scores');
    assert.deepEqual(evs.map((e) => [e.signal, e.details.de, e.details.vers]), [['S5-365', null, 'ok'], ['S5-365', 'ok', 'en-panne'], ['S5-365', 'en-panne', 'ok']]);
    assert.equal(evs[1].texte, '365Scores : ok → en-panne (client fermé le 2026-11-18T09:25:00Z : accès refusé (403)).');
    assert.equal(evs[1].details.nature, 'acces-refuse');
    assert.deepEqual(r.s365.transitions.map((t) => t.vers), ['ok', 'en-panne', 'ok']);
  } finally {
    b.nettoyer();
  }
});

test('R6 : sans sante-365.json, aucun bruit ; illisible, il est signalé comme les autres fichiers, sans événement 365', async () => {
  const b = banc();
  try {
    b.ecrire('runtime/refresh-status.json', refresh([]));
    const j = b.creer();
    assert.deepEqual(await j.tour(), { reussi: true });
    b.avancer(10);
    assert.deepEqual(await j.tour(), { reussi: true });
    let r = b.lireJour();
    assert.equal(du(r, '365scores').length, 0);
    assert.equal(r.s365, undefined);
    b.avancer(10);
    b.ecrire('runtime/sante-365.json', '{ pas du json');
    assert.deepEqual(await j.tour(), { reussi: false });
    assert.match(b.battement().derniereErreur.message, /sante-365\.json/);
    r = b.lireJour();
    assert.equal(du(r, '365scores').length, 0);
  } finally {
    b.nettoyer();
  }
});

test('R7 (reprise 1) : le direct suspendu pendant que FotMob est « coupe » est reconnu (direct-suspendu-fotmob) ; l’alerte « enregistreurs » ne l’est pas', async () => {
  const K = await import('../src/data/recette/classerLesEvenements.js');
  const { CAUSES_CONNUES } = await import('../src/data/recette/causesConnues.js');
  const ctx = (fotmob) => ({ rodage: false, j0: '2026-12-03', fotmob });
  const suspendu = { type: 'direct-suspendu', signal: 'S8', cle: 'direct', details: {} };
  const c = (ev, f) => ((r) => [r.classe, r.cause ?? null])(K.classerUnEvenement(ev, ctx(f), CAUSES_CONNUES));
  assert.deepEqual(c(suspendu, 'coupe'), ['connue', 'direct-suspendu-fotmob']);
  assert.deepEqual(c(suspendu, 'en-panne'), ['connue', 'direct-suspendu-fotmob'], 'l’ancien chemin est gardé');
  assert.equal(c(suspendu, 'ok')[0], 'a-expliquer', 'hors d’un épisode FotMob : toujours à expliquer');
  // La l. 282 (alerte « enregistreurs » seulement le direct) n'est PAS étendue : FotMob fermé, le direct coupé sort de
  // problemes() (etat.js, lot C-6) ; un direct encore dans l'alerte est une écriture en échec, pas une panne de FotMob.
  const alerte = { type: 'alerte-changee', cle: 'enregistreurs', details: { avant: '{"releves":["cotes-payantes"]}', signature: '{"releves":["cotes-payantes","direct"]}', nombres: {} } };
  assert.equal(c(alerte, 'coupe')[0], 'a-expliquer');
});

test('R8 (reprise 1) : TYPES_INFO — le retour de 365Scores à « ok » est une info ; sa chute reste un signal', async () => {
  const K = await import('../src/data/recette/classerLesEvenements.js');
  const { CAUSES_CONNUES } = await import('../src/data/recette/causesConnues.js');
  const ctx = { rodage: false, j0: '2026-12-03', fotmob: 'coupe' };
  const ev = (de, vers) => ({ type: '365scores', signal: 'S5-365', cle: vers, classe: vers === 'ok' ? 'info' : undefined, details: { de, vers, raison: null, nature: null } });
  assert.equal(K.estInfoPermise(ev('en-panne', 'ok')), true);
  assert.equal(K.estInfoPermise(ev('ok', 'en-panne')), false);
  assert.equal(K.classerUnEvenement(ev('en-panne', 'ok'), ctx, CAUSES_CONNUES).classe, 'info');
  assert.equal(K.classerUnEvenement(ev(null, 'ok'), ctx, CAUSES_CONNUES).classe, 'info');
  for (const vers of ['a-surveiller', 'en-panne', 'inconnu']) assert.notEqual(K.classerUnEvenement(ev('ok', vers), ctx, CAUSES_CONNUES).classe, 'info', vers);
  // « espn » : le journal n'écrit aucun événement de ce type (noter365 n'écrit que « 365scores ») — pas d'entrée.
  assert.equal(Object.hasOwn(K.TYPES_INFO, 'espn'), false);
  const journal = fs.readFileSync(path.join(ICI, '../src/data/recette/journalDeLaRecette.js'), 'utf8');
  assert.doesNotMatch(journal, /type: 'espn/);
});

test('R9 (reprise 2) : le lecteur du journal ne croit pas une lecture faite moins de 2 s après l’écriture (règle C17 du lot 1b) : même date, même taille, texte changé → relu', async () => {
  const J = await import('../src/data/recette/journalDeLaRecette.js');
  // Une réécriture dans le même tic d'horloge : même date, même taille, autre texte (le cas de T-J12).
  const t = Date.now();
  let texte = '{"erreursDeSuite":0}';
  let lectures = 0;
  const fsp = { stat: async () => ({ mtimeMs: t, size: 20 }), readFile: async () => (lectures++, texte) };
  const lire = J.creerLecteur({ fsp });
  assert.deepEqual(await lire('f'), { etat: 'lu', valeur: { erreursDeSuite: 0 } });
  texte = '{"erreursDeSuite":2}';
  assert.deepEqual(await lire('f'), { etat: 'lu', valeur: { erreursDeSuite: 2 } }, 'relu : la première lecture suivait l’écriture de moins de 2 s');
  assert.deepEqual(await lire('f'), { etat: 'inchange', valeur: { erreursDeSuite: 2 } }, 'un texte identique rend encore « inchange »');
  assert.equal(lectures, 3);
  // Une lecture faite 2 s ou plus après l'écriture est crue : le fichier n'est plus relu (comme avant, T-J13).
  let lectures2 = 0;
  const fsp2 = { stat: async () => ({ mtimeMs: t - 5000, size: 7 }), readFile: async () => (lectures2++, '{"a":1}') };
  const lire2 = J.creerLecteur({ fsp: fsp2 });
  assert.equal((await lire2('g')).etat, 'lu');
  assert.equal((await lire2('g')).etat, 'inchange');
  assert.equal(lectures2, 1);
});
