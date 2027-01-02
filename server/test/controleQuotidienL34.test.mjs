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
 *
 * 2e tour (relecture du 01/01/2027 et oui de Pierre du 01/01/2027 à 12 h 05) : trois rencontres de plus, (f) un vrai
 * identifiant FotMob sans source_ref, (g) et (h) de 365Scores aux deux bords de la fenêtre ; le total exact ; quand la
 * lecture des source_ref rate, le constat dit « identifiants 365Scores non lus à cette passe » ; « Rencontre mal rangée »
 * sans la borne du 01/12 ; et les feuilles de match en retard (T2-A) : une rencontre de 365Scores toujours sans
 * statistiques d'équipe 3 ou 4 jours après devient orange, sa marque « sans feuille » ne l'excusant pas (sept rencontres
 * de plus, plantées par la même phase). Les règles pures de T2-A : controleQuotidienFeuilles365.test.mjs.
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
/** 2e tour (constat 4) : la lecture des source_ref a raté, le constat ne dit pas « ni 365Scores ». */
const NON_LUS = 'pas d’identifiant de rencontre FotMob (identifiants 365Scores non lus à cette passe)';
/** 2e tour (T2-A) : la phrase de « Feuilles de match en retard », mot pour mot. */
const PHRASE_FEUILLES = 'un match toujours sans statistiques d’équipe 2 à 3 jours après (3 à 4 jours pour un match de 365Scores, dont l’appli lit les statistiques 48 h après le coup d’envoi) ; un match marqué « sans feuille » par FotMob n’est pas compté';
/** Les 35 contrôles, dans l'ordre de l'écran : le 2e tour n'en ajoute, n'en retire ni n'en renomme aucun. */
const CLES_35 = [
  'score-football-data', 'score-football-data-explique', 'buteurs-score', 'gardiens-score', 'score-calendrier', 'score-futur', 'score-absent',
  'doublon-meme-sens', 'doublon-sens-inverse', 'doublon-meme-identifiant', 'club-deux-fois', 'mauvaise-competition', 'clubs-sans-identifiant',
  'rencontres-sans-identifiant', 'joueurs-sans-identifiant', 'chiffres-equipe', 'chiffres-joueurs', 'classement-officiel', 'jaunes-non-releves',
  'corners-non-releves', 'tirs-non-releves', 'zeros-non-releves', 'rencontres-manquantes', 'feuilles-en-retard', 'magasin-a-jour',
  'hors-reperes-buts', 'hors-reperes-statistiques', 'hors-reperes-cartons', 'match-aberrant', 'source-fotmob', 'source-football-data',
  'source-odds-api', 'source-api-football', 'source-claude', 'source-cotes-gratuites'
];
/** Les feuilles en retard de la base d'essai elle-même, hors rencontres plantées (mesuré le 01/01/2027). */
const FEUILLES_DE_LA_BASE = 0;
const texteAttendu = (cas, jour, quoi) => `Essai 365 ${cas.toUpperCase()} Dom – Essai 365 ${cas.toUpperCase()} Ext du ${jour} : ${quoi}.`;
const constatDe = (vue, cle) => vue.sansIdentifiant.constats.find((c) => c.matchKey === cle) ?? null;

test('les phrases du lot L3-4 : « Rencontre sans identifiant » (ni FotMob, ni 365Scores) et les trois contrôles d’avant le 01/12, mot pour mot', () => {
  const def = (cle) => D.CONTROLES.find((c) => c.cle === cle);
  assert.equal(def('rencontres-sans-identifiant').libelle, 'Rencontre sans identifiant');
  assert.equal(def('rencontres-sans-identifiant').quoi, 'une rencontre sans identifiant de rencontre : ni FotMob, ni 365Scores (ou l’identifiant 0 de FotMob, partagé)');
  assert.equal(def('rencontres-sans-identifiant').classe, 'orange', 'toujours orange, jamais rouge');
  assert.equal(def('mauvaise-competition').quoi, 'rangée dans une compétition que son intitulé ne lui donne pas (intitulé de FotMob jusqu’au 01/12, traduit de 365Scores depuis), ou club absent du classement officiel');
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
  // 2e tour (T2-A) : les 35 clés, dans l'ordre, et « Feuilles de match en retard » avec sa nouvelle phrase, sans autre changement.
  assert.deepEqual(D.CONTROLES.map((c) => c.cle), CLES_35);
  assert.deepEqual([def('feuilles-en-retard').famille, def('feuilles-en-retard').libelle, def('feuilles-en-retard').classe], ['completude', 'Feuilles de match en retard', 'orange']);
  assert.equal(def('feuilles-en-retard').quoi, PHRASE_FEUILLES);
});

test('une rencontre de 365Scores (source_ref « 365:<gameId> ») n’est plus « sans identifiant » ; sans l’un ni l’autre, « 365:0 », « 365:abc » ou l’identifiant FotMob 0 : toujours signalée, orange, sans badge « à vérifier »', () => {
  const s = identifiants();
  const { normal: n, plantes: p } = s;
  assert.deepEqual(Object.keys(p), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  // (a) 365Scores, sans identifiant FotMob : plus signalée.
  assert.equal(constatDe(n, p.a), null, 'la rencontre de 365Scores n’est plus signalée');
  // 2e tour (constat 7) : (f) un vrai identifiant FotMob, sans source_ref : jamais signalée ; (g) et (h), de 365Scores, au
  // jour de la passe (05/10/2026) et au premier jour de la fenêtre (05/09/2026) : pas signalées non plus.
  assert.equal(constatDe(n, p.f), null, '(f) : son identifiant FotMob suffit');
  assert.equal(constatDe(n, p.g), null, '(g) : la rencontre de 365Scores du jour de la passe');
  assert.equal(constatDe(n, p.h), null, '(h) : la rencontre de 365Scores du premier jour de la fenêtre');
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
  // 2e tour (constat 7) : le total exact. Les quatre rencontres plantées (b), (c), (d), (e), et rien d'autre : la base
  // d'essai n'en a aucune autre dans la fenêtre.
  assert.equal(n.sansIdentifiant.total, 4, `${n.sansIdentifiant.total} constats`);
  assert.deepEqual(n.sansIdentifiant.constats.map((c) => c.matchKey).sort(), [p.b, p.c, p.d, p.e].sort());
  assert.equal(n.sansIdentifiant.parClasse.rouge, 0);
  // Les quatorze temps, la fenêtre lue, aucun contrôle en panne.
  assert.deepEqual(n.temps, ETAPES);
  assert.ok(n.fenetre.rencontres > 300, `${n.fenetre.rencontres} rencontres dans la fenêtre`);
  assert.deepEqual(Object.entries(n.statuts).filter(([, st]) => st === 'erreur'), [], 'aucun contrôle en panne');
});

test('la lecture des source_ref échoue : rien ne tombe en panne, chaque rencontre sans identifiant FotMob est signalée (la rencontre de 365Scores comprise), avec « identifiants 365Scores non lus à cette passe », jamais « ni 365Scores » ; les quatorze temps ne changent pas', () => {
  const { normal: n, lectureRatee: r, plantes: p, feuilles: f } = identifiants();
  assert.equal(r.refus, 1, 'la lecture des source_ref a bien été tentée, une fois, et refusée');
  // Aucun contrôle en panne : les 23 contrôles qui lisent la fenêtre ont le même statut qu'avec une lecture réussie.
  assert.deepEqual(Object.entries(r.statuts).filter(([, st]) => st === 'erreur'), [], 'aucun contrôle en panne');
  assert.deepEqual(r.statuts, { ...n.statuts, 'feuilles-en-retard': 'non-fait' }, 'les mêmes statuts, contrôle par contrôle, sauf « Feuilles de match en retard », pas fait (lot CQ-2)');
  assert.deepEqual(r.temps, ETAPES);
  assert.equal(r.fenetre.rencontres, n.fenetre.rencontres);
  // La rencontre de 365Scores redevient « sans identifiant » : l'ensemble des rencontres de 365Scores est vide.
  // 2e tour (relecture du 01/01/2027, constat 4) : l'appli ne sait plus si une rencontre a un identifiant 365Scores ; le
  // constat le dit, pour chaque rencontre sans identifiant FotMob : (a), (b), (c), (d), (g) et (h).
  for (const [cas, jour] of [['a', '03/10/2026'], ['b', '03/10/2026'], ['c', '02/10/2026'], ['d', '02/10/2026'], ['g', '05/10/2026'], ['h', '05/09/2026']]) {
    assert.deepEqual(constatDe(r, p[cas]), { id: `rencontres-sans-identifiant:${p[cas]}`, classe: 'orange', texte: texteAttendu(cas, jour, NON_LUS), matchKey: p[cas], aVerifier: false }, cas);
  }
  // (e) l'identifiant 0 de FotMob : le même constat qu'avec une lecture réussie ; (f) un vrai identifiant FotMob : jamais.
  assert.deepEqual(constatDe(r, p.e), constatDe(n, p.e), 'e');
  assert.equal(constatDe(r, p.f), null, 'f');
  // Les sept rencontres des feuilles : les cinq de 365Scores « non lues » aussi ; les deux de FotMob, jamais.
  for (const [cas, jour] of [['j3', '02/10/2026'], ['j4', '01/10/2026'], ['j2', '03/10/2026'], ['j5', '30/09/2026'], ['j3s', '02/10/2026']]) {
    const nom = `Essai feuille ${cas.toUpperCase()}`;
    assert.deepEqual(constatDe(r, f[cas]), { id: `rencontres-sans-identifiant:${f[cas]}`, classe: 'orange', texte: `${nom} Dom – ${nom} Ext du ${jour} : ${NON_LUS}.`, matchKey: f[cas], aVerifier: false }, cas);
  }
  assert.equal(constatDe(r, f.f3), null, 'f3');
  assert.equal(constatDe(r, f.f2), null, 'f2');
  assert.ok(r.sansIdentifiant.constats.every((c) => !c.texte.includes(SANS_LES_DEUX)), 'jamais « ni 365Scores » quand les source_ref n’ont pas été lus');
  assert.equal(r.sansIdentifiant.total, n.sansIdentifiant.total + 8, 'huit rencontres de plus : (a), (g), (h) et les cinq de 365Scores des feuilles');
  assert.equal(r.sansIdentifiant.constats.length, r.sansIdentifiant.total, 'aucun constat coupé');
  assert.equal(r.sansIdentifiant.statutLe, 'orange');
});

test('T2-A (oui de Pierre du 01/01/2027 à 12 h 05) : une rencontre de 365Scores toujours sans statistiques d’équipe 3 ou 4 jours après est « Feuilles de match en retard », orange, sa marque « sans feuille » ne l’excusant pas ; 2 ou 5 jours après, ou avec ses statistiques : rien ; une rencontre de FotMob garde sa règle', () => {
  const { normal: n, lectureRatee: r, plantes: p, feuilles: f } = identifiants();
  assert.deepEqual(Object.keys(f), ['j3', 'j4', 'j2', 'j5', 'j3s', 'f3', 'f2']);
  const feuilleDe = (vue, cle) => vue.feuilles.constats.find((c) => c.matchKey === cle) ?? null;
  const attendu = (cle, texte) => ({ id: `feuilles-en-retard:${cle}`, classe: 'orange', texte, matchKey: cle, aVerifier: false });
  const nom = (cas) => `Essai feuille ${cas.toUpperCase()} Dom – Essai feuille ${cas.toUpperCase()} Ext`;
  // Le contrôle lui-même : mêmes clé, famille, libellé et couleur ; sa nouvelle phrase.
  assert.deepEqual([n.feuilles.libelle, n.feuilles.famille, n.feuilles.classe, n.feuilles.quoi], ['Feuilles de match en retard', 'completude', 'orange', PHRASE_FEUILLES]);
  assert.deepEqual(n.cles, CLES_35, 'les 35 contrôles, dans l’ordre');
  assert.deepEqual(r.cles, CLES_35);
  // 365Scores, 3 jours après (02/10/2026) puis 4 jours après (01/10/2026), sans statistiques : orange, le texte exact.
  assert.deepEqual(feuilleDe(n, f.j3), attendu(f.j3, `${nom('j3')} du 02/10/2026 (2-1) : toujours sans statistiques d’équipe de 365Scores au magasin.`));
  assert.deepEqual(feuilleDe(n, f.j4), attendu(f.j4, `${nom('j4')} du 01/10/2026 (2-1) : toujours sans statistiques d’équipe de 365Scores au magasin.`));
  // 365Scores, 2 jours après (03/10/2026 : l'appli n'a pas encore lu ses statistiques), 5 jours après (30/09/2026),
  // ou 3 jours après avec ses statistiques : rien.
  assert.equal(feuilleDe(n, f.j2), null, 'j2 : 2 jours après');
  assert.equal(feuilleDe(n, f.j5), null, 'j5 : 5 jours après');
  assert.equal(feuilleDe(n, f.j3s), null, 'j3s : avec ses statistiques');
  // FotMob : « sans feuille » 3 jours après, rien ; sans statistiques ni « sans feuille » 2 jours après, orange, le texte d'aujourd'hui.
  assert.equal(feuilleDe(n, f.f3), null, 'f3 : « sans feuille » chez FotMob');
  assert.deepEqual(feuilleDe(n, f.f2), attendu(f.f2, `${nom('f2')} du 03/10/2026 (2-1) : pas encore de statistiques, ni « sans feuille » chez la source.`));
  // Les rencontres des identifiants : seule (e), de 365Scores (son source_ref), 3 jours après, sans statistiques.
  assert.deepEqual(feuilleDe(n, p.e), attendu(p.e, 'Essai 365 E Dom – Essai 365 E Ext du 02/10/2026 (1-0) : toujours sans statistiques d’équipe de 365Scores au magasin.'));
  for (const cas of ['a', 'b', 'c', 'd', 'f', 'g', 'h']) assert.equal(feuilleDe(n, p[cas]), null, cas);
  const plantees = new Set([...Object.values(p), ...Object.values(f)]);
  const parmiLesPlantees = (vue) => vue.feuilles.constats.filter((c) => plantees.has(c.matchKey)).map((c) => c.matchKey).sort();
  assert.deepEqual(parmiLesPlantees(n), [p.e, f.j3, f.j4, f.f2].sort());
  assert.equal(n.feuilles.total, FEUILLES_DE_LA_BASE + 4, `${n.feuilles.total} constats`);
  assert.equal(n.feuilles.constats.length, n.feuilles.total, 'aucun constat coupé');
  assert.deepEqual([n.feuilles.statut, n.feuilles.parClasse.orange, n.feuilles.parClasse.rouge ?? 0], ['fait', n.feuilles.total, 0]);
  // La lecture des source_ref a raté : l'appli ne sait plus quelles rencontres sont de 365Scores ; toutes suivent la
  // règle de FotMob (fenêtre d'avant, « sans feuille » excuse) : aucune fausse alerte, seule (f2) reste.
  assert.deepEqual(parmiLesPlantees(r), [f.f2]);
  assert.deepEqual(feuilleDe(r, f.f2), feuilleDe(n, f.f2));
  assert.equal(r.feuilles.total, FEUILLES_DE_LA_BASE + 1);
  assert.equal(r.feuilles.statut, 'non-fait', 'lot CQ-2 : les source_ref non lus, les matchs de 365Scores n’ont pas pu être regardés');
});
