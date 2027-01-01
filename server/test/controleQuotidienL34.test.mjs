/**
 * Lot L3-4 (01/2027, oui de Pierre le 31/12/2026) — « Rencontre sans identifiant » du contrôle quotidien.
 *   node --test test/controleQuotidienL34.test.mjs        (depuis server/)
 *
 * Depuis la bascule vers 365Scores (décisions 75 et 76), chaque match fini arrive sans identifiant de rencontre
 * FotMob : le contrôle les signalait tous en orange (environ 58 par jour), un faux orange. Une rencontre écrite par
 * 365Scores a pourtant son identifiant : son source_ref « 365:<gameId> » (la forme stricte de matchStatsDb.js). Elle
 * n'est plus signalée ; une rencontre sans l'un ni l'autre l'est toujours, l'identifiant 0 de FotMob (partagé) aussi,
 * et une forme fausse du source_ref (« 365:0 », « 365:abc ») ne compte pas. Si la lecture des source_ref échoue,
 * rien ne tombe en panne : chaque rencontre sans identifiant FotMob est signalée, comme avant.
 *
 * Tout ce qui ouvre une base tourne dans une copie isolée de la base d'essai, rangée dans un bac simulé
 * (test/aides/bacSimule.mjs : réseau coupé, heure figée au 05/10/2026 12 h UTC, jamais la vraie base) : la phase
 * « identifiants-365 » de test/aides/script-controle-quotidien.mjs y plante cinq rencontres de coupe, puis lance le
 * contrôle deux fois (base normale, puis la même base dont seule la lecture des source_ref échoue).
 *
 * Les trois phrases des contrôles d'avant le 01/12 (lignes de CONTROLES) disent aussi ce qui a changé : FotMob ne
 * range plus les rencontres, l'étape « omissions » est arrêtée, FotMob est « Coupée ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SERVEUR } from './aides/isolement.mjs';
import { preparerCopieDeBac, executerDansLeBac } from './aides/bacSimule.mjs';
import * as D from '../src/data/db/dailyChecks.js';

const SCRIPT = path.join(SERVEUR, 'test', 'aides', 'script-controle-quotidien.mjs');

/** Une phase du script d'essai, dans une copie neuve rangée dans un bac simulé (scripts du serveur compris). */
function lancer(phase) {
  const copie = preparerCopieDeBac({});
  try {
    fs.cpSync(path.join(SERVEUR, 'scripts'), path.join(copie.serveur, 'scripts'), { recursive: true });
    const r = executerDansLeBac(copie, SCRIPT, { args: [phase], timeout: 300_000 });
    assert.equal(r.code, 0, `phase ${phase} : ${r.erreurs.slice(-3000)}`);
    assert.equal(r.reseau, false, 'aucun appel réseau');
    assert.ok(r.json, `phase ${phase} : sortie illisible ${r.sortie.slice(-500)}`);
    return r.json;
  } finally {
    copie.nettoyer();
  }
}
let sortie;
const identifiants = () => (sortie ??= lancer('identifiants-365'));

/** Les quatorze temps du contrôle, dans l'ordre (le lot n'en ajoute aucun). */
const ETAPES = [
  'fenêtre',
  'contrôles par rencontre',
  'doublons',
  'audit des scores',
  'scores face à football-data',
  'scores des fichiers',
  'scores dans le temps',
  'identifiants',
  'classements officiels',
  'zéros non relevés',
  'matchs manquants',
  'complétude',
  'hors repères',
  'matchs hors norme'
];
const SANS_LES_DEUX = 'ni identifiant de rencontre FotMob, ni identifiant 365Scores';
const ZERO_PARTAGE = 'l’identifiant de rencontre FotMob 0, partagé par plusieurs rencontres';
const texteAttendu = (cas, jour, quoi) => `Essai 365 ${cas.toUpperCase()} Dom – Essai 365 ${cas.toUpperCase()} Ext du ${jour} : ${quoi}.`;
const constatDe = (vue, cle) => vue.sansIdentifiant.constats.find((c) => c.matchKey === cle) ?? null;

test('les phrases du lot L3-4 : « Rencontre sans identifiant » (ni FotMob, ni 365Scores) et les trois contrôles d’avant le 01/12, mot pour mot', () => {
  const def = (cle) => D.CONTROLES.find((c) => c.cle === cle);
  assert.equal(def('rencontres-sans-identifiant').libelle, 'Rencontre sans identifiant');
  assert.equal(def('rencontres-sans-identifiant').quoi, 'une rencontre sans identifiant de rencontre : ni FotMob, ni 365Scores (ou l’identifiant 0 de FotMob, partagé)');
  assert.equal(def('rencontres-sans-identifiant').classe, 'orange', 'toujours orange, jamais rouge');
  assert.equal(def('mauvaise-competition').quoi, 'rangée dans une compétition que FotMob ne lui donnait pas (rencontres d’avant le 01/12), ou club absent du classement officiel');
  assert.equal(def('rencontres-manquantes').quoi, 'joué selon la page de la compétition chez FotMob (étape « omissions », arrêtée depuis le 01/12 : contrôle pas fait), toujours absent après l’import');
  assert.equal(def('source-fotmob').quoi, 'répond-il, et ses réponses ont-elles la forme attendue ? (lu dans les réponses que l’actualisation reçoit déjà) ; « Coupée » depuis le 01/12 : fermé aux programmes, décision 75');
  // Les libellés et les couleurs de ces trois contrôles ne bougent pas (le résumé de la passe les cite).
  assert.deepEqual(
    ['mauvaise-competition', 'rencontres-manquantes', 'source-fotmob'].map((k) => [def(k).libelle, def(k).classe]),
    [['Rencontre mal rangée', 'rouge'], ['Match joué absent du magasin', 'rouge'], ['FotMob', 'rouge']]
  );
  // Rien d'autre : ni contrôle en plus, ni version du contrôle changée.
  assert.equal(D.VERSION_CONTROLE, 1);
  assert.equal(D.CONTROLES.length, 35);
});

test('une rencontre de 365Scores (source_ref « 365:<gameId> ») n’est plus « sans identifiant » ; sans l’un ni l’autre, « 365:0 », « 365:abc » ou l’identifiant FotMob 0 : toujours signalée, orange, sans badge « à vérifier »', () => {
  const s = identifiants();
  const { normal: n, plantes: p } = s;
  assert.deepEqual(Object.keys(p), ['a', 'b', 'c', 'd', 'e']);
  // (a) 365Scores, sans identifiant FotMob : plus signalée.
  assert.equal(constatDe(n, p.a), null, 'la rencontre de 365Scores n’est plus signalée');
  // (b) ni l'un ni l'autre, (c) et (d) des formes fausses du source_ref : signalées, comme avant, avec la nouvelle phrase.
  assert.deepEqual(constatDe(n, p.b), { id: `rencontres-sans-identifiant:${p.b}`, classe: 'orange', texte: texteAttendu('b', '03/10/2026', SANS_LES_DEUX), matchKey: p.b, aVerifier: false });
  assert.deepEqual(constatDe(n, p.c), { id: `rencontres-sans-identifiant:${p.c}`, classe: 'orange', texte: texteAttendu('c', '02/10/2026', SANS_LES_DEUX), matchKey: p.c, aVerifier: false });
  assert.deepEqual(constatDe(n, p.d), { id: `rencontres-sans-identifiant:${p.d}`, classe: 'orange', texte: texteAttendu('d', '02/10/2026', SANS_LES_DEUX), matchKey: p.d, aVerifier: false });
  // (e) l'identifiant 0 de FotMob, partagé : signalée même avec un source_ref.
  assert.deepEqual(constatDe(n, p.e), { id: `rencontres-sans-identifiant:${p.e}`, classe: 'orange', texte: texteAttendu('e', '02/10/2026', ZERO_PARTAGE), matchKey: p.e, aVerifier: false });
  // Plus jamais l'ancienne phrase.
  assert.ok(n.sansIdentifiant.constats.every((c) => !c.texte.endsWith('pas d’identifiant de rencontre FotMob.')), 'l’ancienne phrase a disparu');
  assert.equal(n.sansIdentifiant.statut, 'fait');
  assert.equal(n.sansIdentifiant.statutLe, 'orange', 'quatre rencontres plantées restent signalées');
  assert.ok(n.sansIdentifiant.total >= 4, `${n.sansIdentifiant.total} constats`);
  assert.equal(n.sansIdentifiant.parClasse.rouge, 0);
  // Les quatorze temps, la fenêtre lue, aucun contrôle en panne.
  assert.deepEqual(n.temps, ETAPES);
  assert.ok(n.fenetre.rencontres > 300, `${n.fenetre.rencontres} rencontres dans la fenêtre`);
  assert.deepEqual(Object.entries(n.statuts).filter(([, st]) => st === 'erreur'), [], 'aucun contrôle en panne');
});

test('la lecture des source_ref échoue : rien ne tombe en panne, chaque rencontre sans identifiant FotMob est signalée comme avant (la rencontre de 365Scores comprise), les quatorze temps ne changent pas', () => {
  const { normal: n, lectureRatee: r, plantes: p } = identifiants();
  assert.equal(r.refus, 1, 'la lecture des source_ref a bien été tentée, une fois, et refusée');
  // Aucun contrôle en panne : les 23 contrôles qui lisent la fenêtre ont le même statut qu'avec une lecture réussie.
  assert.deepEqual(Object.entries(r.statuts).filter(([, st]) => st === 'erreur'), [], 'aucun contrôle en panne');
  assert.deepEqual(r.statuts, n.statuts, 'les mêmes statuts, contrôle par contrôle');
  assert.deepEqual(r.temps, ETAPES);
  assert.equal(r.fenetre.rencontres, n.fenetre.rencontres);
  // La rencontre de 365Scores redevient « sans identifiant » : l'ensemble des rencontres de 365Scores est vide.
  assert.deepEqual(constatDe(r, p.a), { id: `rencontres-sans-identifiant:${p.a}`, classe: 'orange', texte: texteAttendu('a', '03/10/2026', SANS_LES_DEUX), matchKey: p.a, aVerifier: false });
  for (const cas of ['b', 'c', 'd', 'e']) assert.deepEqual(constatDe(r, p[cas]), constatDe(n, p[cas]), cas);
  assert.equal(r.sansIdentifiant.total, n.sansIdentifiant.total + 1, 'une rencontre de plus : celle de 365Scores');
  assert.equal(r.sansIdentifiant.statutLe, 'orange');
});
