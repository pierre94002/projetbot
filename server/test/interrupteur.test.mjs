/**
 * Lot C-0 du branchement 365Scores (03/12/2026), conception C-E1 § 2.5, annexes B.2 et F.0 — T6a « 0 requête FotMob ».
 *   node --test server/test/interrupteur.test.mjs        (depuis le dossier du code)
 * Chaque cas tourne dans une COPIE ISOLÉE du code (aides/isolement.mjs) faite SANS base (`base: false` : aucune base n'est
 * copiée ni ouverte), avec son propre data/runtime vide, la garde des essais (réseau coupé) et un faux `globalThis.fetch`
 * qui compte (aides/script-interrupteur.mjs). Rien n'est écrit dans le data/runtime du dossier du code.
 *
 *   T6a  l'interrupteur tel que le code le pose : pour les 8 exports réseau de fotMobProvider.js (B.2), lireCommentaire et
 *        commentaireDuMatch — 0 appel de fetch ; le rejet est un FotmobFerme (code 'fotmob-ferme', l'adresse FotMob qui
 *        aurait été lue), null pour lireCommentaire, [] pour commentaireDuMatch ; aucune note de santé FotMob en mémoire,
 *        et rien d'écrit dans le data/runtime de la copie (sante-fotmob.json compris).
 *   T6a-rouge  le rouge connu, rejoué à chaque fois : avec __essais.forcer('fotmob'), au moins 1 appel par fonction (le faux
 *        fetch compte bien, et c'est l'interrupteur seul qui retient les requêtes) ; remettre() referme.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { preparerCopie, executer, SERVEUR } from './aides/isolement.mjs';

const SCRIPT = path.join(SERVEUR, 'test', 'aides', 'script-interrupteur.mjs');
/** Les 8 exports réseau de fotMobProvider.js (annexe B.2), plus les 2 fonctions du texte minute par minute. */
const RESEAU_FOTMOB = ['fetchLeagueFixtures', 'fetchLeagueTables', 'fetchLiveDetail', 'fetchMatchStats', 'fetchMatchesByDate', 'fetchPlayerBirthdate', 'fetchProbableLineup', 'fetchSquadBirthdates'];
const DIX = [...RESEAU_FOTMOB, 'lireCommentaire', 'commentaireDuMatch'];
const R = {};

function lancer(mode) {
  const copie = preparerCopie({ base: false });
  try {
    const r = executer(copie, SCRIPT, { args: [mode], timeout: 120_000 });
    return { ...r, runtime: fs.readdirSync(copie.donnees), sante: fs.existsSync(path.join(copie.donnees, 'sante-fotmob.json')) };
  } finally {
    copie.nettoyer();
  }
}

before(() => {
  for (const mode of ['ferme', 'force']) R[mode] = lancer(mode);
});

const parNom = (r) => new Map((r.json?.fonctions ?? []).map((f) => [f.nom, f]));

test('T6a — interrupteur fermé : 0 fetch pour les 10 fonctions ; FotmobFerme, null, [] ; aucune note de santé, rien d’écrit', () => {
  const r = R.ferme;
  assert.equal(r.code, 0, `le script a échoué : ${r.erreurs.slice(0, 800)}`);
  assert.ok(r.json, `sortie illisible : ${r.sortie.slice(-400)}`);
  assert.equal(r.reseau, false, 'un appel réseau a atteint la garde');
  assert.equal(r.json.ouvert, false);
  // Les exports asynchrones de fotMobProvider.js sont bien les 8 de B.2 : un neuf serait hors du témoin.
  assert.deepEqual(r.json.asynchrones, RESEAU_FOTMOB);
  const f = parNom(r);
  assert.deepEqual([...f.keys()].sort(), [...DIX].sort());
  for (const nom of RESEAU_FOTMOB) {
    const x = f.get(nom);
    assert.equal(x.appels, 0, `${nom} : ${x.appels} appel(s) de fetch (${x.adresses.join(', ')})`);
    assert.equal(x.issue, 'rejet', `${nom} : rendu ${JSON.stringify(x.rendu)} au lieu d’un rejet`);
    assert.equal(x.erreur.fotmobFerme, true, `${nom} : rejet qui n’est pas un FotmobFerme (${x.erreur.nom} : ${x.erreur.message})`);
    assert.equal(x.erreur.nom, 'FotmobFerme');
    assert.equal(x.erreur.code, 'fotmob-ferme');
    assert.match(String(x.erreur.url), /^https:\/\/www\.fotmob\.com\/api\/data\//, `${nom} : l’adresse portée par l’erreur`);
    assert.match(x.erreur.message, /FotMob fermé \(interrupteur, décision 75\)/);
  }
  const lc = f.get('lireCommentaire');
  assert.equal(lc.appels, 0);
  assert.equal(lc.issue, 'rendu');
  assert.equal(lc.rendu, null);
  const cm = f.get('commentaireDuMatch');
  assert.equal(cm.appels, 0);
  assert.equal(cm.issue, 'rendu');
  assert.deepEqual(cm.rendu, { tableau: 0 });
  assert.equal(r.json.appels, 0);
  // Aucune note de santé (noterReponseFotmob jamais atteint), rien d'écrit dans le data/runtime de la copie.
  assert.deepEqual(r.json.suivi, { requetes: 0, reussites: 0, echecs: 0, types: {} });
  assert.equal(r.sante, false, 'sante-fotmob.json écrit');
  assert.deepEqual(r.runtime, [], `écrit dans data/runtime : ${r.runtime.join(', ')}`);
});

test('T6a-rouge — témoin : avec __essais.forcer(\'fotmob\'), au moins 1 fetch par fonction ; remettre() referme', () => {
  const r = R.force;
  assert.equal(r.code, 0, `le script a échoué : ${r.erreurs.slice(0, 800)}`);
  assert.ok(r.json, `sortie illisible : ${r.sortie.slice(-400)}`);
  assert.equal(r.reseau, false, 'le faux fetch n’a pas tout pris : un appel a atteint la garde');
  assert.equal(r.json.ouvert, true);
  assert.equal(r.json.ouvertApresRemise, false);
  const f = parNom(r);
  assert.deepEqual([...f.keys()].sort(), [...DIX].sort());
  for (const nom of DIX) {
    const x = f.get(nom);
    assert.ok(x.appels >= 1, `${nom} : aucun appel de fetch même ouvert — le témoin ne prouve rien`);
    assert.ok(x.adresses.every((a) => /^https:\/\/(www|data)\.fotmob\.com\//.test(a)), `${nom} : ${x.adresses.join(', ')}`);
    assert.notEqual(x.erreur?.fotmobFerme, true, `${nom} : FotmobFerme alors que l’interrupteur est forcé ouvert`);
  }
  // Ouvert, les réponses sont notées en mémoire (toujours rien d'écrit : la passe enregistre le suivi à sa fin).
  assert.ok(r.json.suivi.requetes >= RESEAU_FOTMOB.length, JSON.stringify(r.json.suivi));
  assert.ok((r.json.suivi.types.commentaire ?? 0) >= 2, JSON.stringify(r.json.suivi));
  assert.equal(r.sante, false);
});
