/**
 * Lot L3-4 (01/2027, oui de Pierre le 31/12/2026) — la carte « Contrôle quotidien » SE REND sans la note
 * « Attendu depuis la bascule vers 365Scores ».
 *   node --test test/controleQuotidienL34Ecran.test.mjs        (depuis server/)
 *
 * « Rencontre sans identifiant » ne signale plus les rangées de 365Scores (reconnues à leur source_ref) : un orange
 * qui y reste est un vrai manque, jamais « attendu ». L'écran ne l'excuse donc plus : la table des notes
 * (NOTES_DES_CONTROLES_365, ui/src/utils/controleQuotidien.js) est vide, et la carte, même avec ce contrôle en
 * orange, ne montre aucune note. Le tableau de tous les contrôles dit les nouvelles phrases du serveur.
 *
 * 2e tour (relecture du 01/01/2027, constat 3, et oui de Pierre du 01/01/2027 à 12 h 05, T2-A) : « Rencontre mal rangée »
 * sans la borne du 01/12, et la nouvelle phrase de « Feuilles de match en retard », mot pour mot.
 *
 * La réponse de GET /api/health/checks est celle du VRAI serveur (phase « ecran » de
 * test/aides/script-controle-quotidien.mjs, dans une copie isolée rangée dans un bac simulé). Le rendu est fait
 * côté serveur (test/aides/rendu.mjs) : `fetch` remplacé, toute autre lecture refusée et comptée, rien d'écrit dans ui/.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SERVEUR } from './aides/isolement.mjs';
import { preparerCopieDeBac, executerDansLeBac } from './aides/bacSimule.mjs';
import { UI, imp, interfacePrete, optionsDuRendu, ouvrirLeRendu, texteDe } from './aides/rendu.mjs';

const options = optionsDuRendu;
const U = await imp(path.join(UI, 'src', 'utils', 'controleQuotidien.js'));
const ROUTE = /\/api\/health\/checks$/;
const NOTE_ANCIENNE = 'Attendu depuis la bascule vers 365Scores';

/** La phase « ecran » du script d'essai, dans une copie neuve rangée dans un bac simulé (scripts du serveur compris). */
function reponsesDuServeur() {
  const copie = preparerCopieDeBac({});
  try {
    fs.cpSync(path.join(SERVEUR, 'scripts'), path.join(copie.serveur, 'scripts'), { recursive: true });
    const r = executerDansLeBac(copie, path.join(SERVEUR, 'test', 'aides', 'script-controle-quotidien.mjs'), { args: ['ecran'], timeout: 300_000 });
    assert.equal(r.code, 0, r.erreurs.slice(-3000));
    assert.equal(r.reseau, false);
    return r.json;
  } finally {
    copie.nettoyer();
  }
}

let serveur;
let rendu;
let Carte;
before(async () => {
  serveur = reponsesDuServeur();
  if (!interfacePrete) return;
  rendu = await ouvrirLeRendu({ cibles: /DailyChecksPanel\.vue$/, heure: '2026-10-05T12:00:00.000Z' });
  Carte = (await rendu.charger('/src/components/settings/DailyChecksPanel.vue')).default;
});
after(async () => {
  await rendu?.fermer();
});

const carte = (corps) => rendu.rendre(Carte, {}, [[ROUTE, { code: 200, corps }]]);

/** La réponse du serveur, « Rencontre sans identifiant » forcée en orange avec un constat (une rangée sans l'un ni l'autre). */
function avecUnOrange(corps) {
  const c = structuredClone(corps);
  const ligne = c.controles.find((x) => x.cle === 'rencontres-sans-identifiant');
  const texte = 'Essai B Dom – Essai B Ext du 03/10/2026 : ni identifiant de rencontre FotMob, ni identifiant 365Scores.';
  Object.assign(ligne, {
    statut: 'fait',
    statutLe: 'orange',
    constat: `1 constat : ${texte}`,
    total: 1,
    parClasse: { rouge: 0, orange: 1, info: 0 },
    constats: [{ id: 'rencontres-sans-identifiant:2026-10-03-essai-b-dom-essai-b-ext', controle: 'rencontres-sans-identifiant', classe: 'orange', texte, detail: null, sorte: null, matchKey: '2026-10-03-essai-b-dom-essai-b-ext', date: '2026-10-03', league: 'EFL Cup', clubs: [], familles: ['tout'], aVerifier: false, raison: texte, trouveLe: '2026-10-05T12:00:00.000Z', couleur: 'orange', nouveau: false }]
  });
  return c;
}

test('la table des notes de l’écran est vide : plus aucun contrôle « attendu », ni dans la règle pure ni ailleurs dans ui/src', () => {
  assert.deepEqual(U.NOTES_DES_CONTROLES_365, {});
  assert.ok(Object.isFrozen(U.NOTES_DES_CONTROLES_365));
  assert.equal(U.noteDuControle365('rencontres-sans-identifiant'), null);
  const fichiers = fs.readdirSync(path.join(UI, 'src'), { recursive: true }).map(String).filter((f) => /\.(vue|js)$/.test(f));
  assert.ok(fichiers.length > 100, `${fichiers.length} fichiers lus`);
  const avecLaNote = fichiers.filter((f) => fs.readFileSync(path.join(UI, 'src', f), 'utf8').includes(NOTE_ANCIENNE));
  assert.deepEqual(avecLaNote, [], 'la note n’est plus écrite nulle part dans l’interface');
});

test('la carte, « Rencontre sans identifiant » en orange : le contrôle en échec est montré, sans note « attendu » ; le tableau dit les nouvelles phrases — sans un avertissement de Vue', options, async () => {
  const p = serveur.pret.corps;
  assert.equal(serveur.pret.code, 200);
  assert.equal(p.etat, 'pret');
  // 1. La réponse du serveur telle quelle.
  const tel = await carte(p);
  assert.deepEqual(tel.avertissements, []);
  assert.doesNotMatch(tel.html, /data-note-365/);
  assert.ok(!tel.texte.includes(NOTE_ANCIENNE));
  // 2. Le contrôle forcé en orange : il est parmi les contrôles en échec, et aucune note ne l'excuse.
  const r = await carte(avecUnOrange(p));
  assert.deepEqual(r.avertissements, [], 'aucun avertissement de Vue');
  assert.deepEqual(rendu.interdits, [], 'aucune autre lecture que la route de la carte');
  const echecs = r.html.split(/class="(?:[^"]*\s)?cq__echec(?:\s[^"]*)?"/).slice(1).map((b) => texteDe(`<div ${b}`));
  const bloc = echecs.find((e) => e.includes('Rencontre sans identifiant'));
  assert.ok(bloc, 'le contrôle orange est parmi les contrôles en échec');
  assert.ok(bloc.startsWith('Orange Rencontre sans identifiant'), bloc.slice(0, 200));
  assert.ok(bloc.includes('1 constat : Essai B Dom – Essai B Ext du 03/10/2026 : ni identifiant de rencontre FotMob, ni identifiant 365Scores.'), bloc.slice(0, 400));
  assert.doesNotMatch(r.html, /data-note-365/, 'aucune note « attendu » sur le contrôle orange');
  assert.ok(!r.texte.includes(NOTE_ANCIENNE), 'jamais le texte « Attendu depuis la bascule vers 365Scores »');
  assert.ok(!r.texte.includes('environ 58 par jour'));
  // 3. Le tableau de tous les contrôles : les phrases du serveur, mot pour mot ; plus les anciennes.
  const phrases = [
    'Rencontre sans identifiant une rencontre sans identifiant de rencontre : ni FotMob, ni 365Scores (ou l’identifiant 0 de FotMob, partagé)',
    'Rencontre mal rangée rangée dans une compétition que son intitulé ne lui donne pas (intitulé de FotMob jusqu’au 01/12, traduit de 365Scores depuis), ou club absent du classement officiel',
    'Feuilles de match en retard un match toujours sans statistiques d’équipe 2 à 3 jours après (3 à 4 jours pour un match de 365Scores, dont l’appli lit les statistiques 48 h après le coup d’envoi) ; un match marqué « sans feuille » par FotMob n’est pas compté',
    'Match joué absent du magasin joué selon la page de la compétition chez FotMob (étape « omissions », arrêtée depuis le 01/12 : contrôle pas fait), toujours absent après l’import',
    'FotMob répond-il, et ses réponses ont-elles la forme attendue ? (lu dans les réponses que l’actualisation reçoit déjà) ; « Coupée » depuis le 01/12 : fermé aux programmes, décision 75'
  ];
  for (const phrase of phrases) assert.ok(r.texte.includes(phrase), phrase);
  for (const ancienne of ['Rencontre sans identifiant FotMob', 'que FotMob ne lui donne pas,', '(étape « omissions » de cette passe)', 'que FotMob ne lui donnait pas (rencontres d’avant le 01/12)', 'un match joué depuis plus d’un jour sans statistiques']) {
    assert.ok(!r.texte.includes(ancienne), `l’ancienne phrase « ${ancienne} » a disparu`);
  }
});
