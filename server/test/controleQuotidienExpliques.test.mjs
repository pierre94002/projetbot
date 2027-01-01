/**
 * Lot CQ-3 (01/2027, oui de Pierre le 31/12/2026 à 22 h 52 : « Oui, ajoute un marqueur. ») — les constats DÉJÀ EXPLIQUÉS
 * du contrôle quotidien.
 *   node --test test/controleQuotidienExpliques.test.mjs        (depuis server/)
 *
 * Un constat dont la cause est connue, preuve à l'appui (match arrêté, tapis vert, vrai score confirmé par ESPN, écart
 * mesuré aux repères), est mis à part : il ne compte plus en orange ni en rouge, mais il n'est jamais effacé (il garde son
 * texte et sa date de découverte, et le badge « à vérifier » ne change pas). La liste est dans le CODE
 * (server/src/data/db/constatsExpliques.js), jamais dans data/runtime. Si sa garde ne tient plus, si l'entrée n'est pas
 * encore ou plus en vigueur, le constat reste à regarder ; le bilan de la passe (notes.expliques) le dit.
 *
 * Tout ce qui ouvre une base tourne dans une copie isolée de la base d'essai, rangée dans un bac simulé
 * (test/aides/bacSimule.mjs : réseau coupé, heure figée au 05/10/2026 12 h UTC, jamais la vraie base) : la phase
 * « expliques » de test/aides/script-controle-quotidien.mjs. Les règles pures sont essayées ici même.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SERVEUR } from './aides/isolement.mjs';
import { preparerCopieDeBac, executerDansLeBac } from './aides/bacSimule.mjs';
import * as D from '../src/data/db/dailyChecks.js';
import { CONSTATS_EXPLIQUES, SORTES_EXPLIQUEES } from '../src/data/db/constatsExpliques.js';

const SCRIPT = path.join(SERVEUR, 'test', 'aides', 'script-controle-quotidien.mjs');
const FICHIER_LISTE = path.join(SERVEUR, 'src', 'data', 'db', 'constatsExpliques.js');
const ETAPES = ['fenêtre', 'contrôles par rencontre', 'doublons', 'audit des scores', 'scores face à football-data', 'scores des fichiers', 'scores dans le temps', 'identifiants', 'classements officiels', 'zéros non relevés', 'matchs manquants', 'complétude', 'hors repères', 'matchs hors norme'];
const RIEN = { enVigueur: 0, appliquees: 0, changees: [], expirees: [], sansConstat: [] };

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

let s;
before(() => {
  s = lancer('expliques');
});

const ids = (liste) => (liste ?? []).map((x) => x.id);
const sansChange = ({ expliqueMaisChange, ...x }) => x;
/** L'explication qu'une entrée de la liste donne à son constat (ce que le serveur doit recopier, rien de plus). */
const explicationDe = (e) => ({ sorte: e.sorte, libelle: SORTES_EXPLIQUEES[e.sorte], raison: e.raison, preuve: e.preuve, le: e.le, jusquAu: e.jusquAu, ...(e.mesure ? { mesure: e.mesure } : {}) });
const ouEst = (passe, id) =>
  Object.entries(passe.controles).flatMap(([cle, c]) => [...(ids(c.constats).includes(id) ? [`${cle}:constats`] : []), ...(ids(c.expliques).includes(id) ? [`${cle}:expliques`] : [])]);

// ---------------------------------------------------------------- test 2

test('un constat expliqué sort des constats à regarder (ni orange ni rouge), garde son texte et sa date de découverte, et revient quand l’explication tombe', () => {
  const { p1, p2, p2d, p3, choisis, liste } = s;
  const E1 = liste[0];
  assert.equal(s.ecrituresPendantLaPasse2, 0, 'le contrôle n’écrit rien dans la base');
  for (const p of [p1, p2, p2d, p3]) assert.deepEqual(p.temps, ETAPES, 'les 14 étapes chronométrées, aucune de plus');
  // p1, sans liste : le rouge Millwall – Bolton, seul constat de son contrôle, nouveau.
  const avant = p1.controles['score-football-data'];
  assert.equal(choisis.e1.matchKey, s.plante.cas.nonExplique);
  assert.deepEqual(ids(avant.constats), [E1.cle]);
  assert.deepEqual([avant.total, avant.parClasse.rouge, avant.statutLe], [1, 1, 'rouge']);
  assert.equal(choisis.e1.score, '4-0');
  for (const p of [p1, p2d, p3]) assert.deepEqual(Object.entries(p.controles).filter(([, c]) => 'expliques' in c).map(([k]) => k), [], 'sans liste en vigueur : aucun constat expliqué');
  // p2, avec la liste : le constat est à part, avec son explication, et ne compte plus.
  const apres = p2.controles['score-football-data'];
  assert.deepEqual(apres.constats, []);
  assert.deepEqual([apres.total, apres.parClasse], [0, { rouge: 0, orange: 0, info: 0 }]);
  assert.equal(apres.statutLe, 'vert', 'son seul rouge expliqué : le contrôle est vert');
  assert.equal(apres.constat, 'Aucun score différent de football-data sans explication. 1 constat déjà expliqué, montré à part.');
  assert.deepEqual(apres.expliques, [{ ...avant.constats[0], explication: explicationDe(E1) }], 'le constat entier (texte, score, date de découverte), plus son explication');
  assert.equal(apres.expliques[0].explication.libelle, 'Vrai score, confirmé par ESPN');
  assert.deepEqual(apres.expliques[0].explication.mesure, { requete: 'q-essai.sql', le: '2026-10-02', resultat: 'Résultat d’essai.' });
  assert.equal(apres.expliques[0].trouveLe, avant.constats[0].trouveLe, 'sa date de découverte est gardée');
  assert.deepEqual(Object.entries(p2.controles).filter(([, c]) => 'expliques' in c).map(([k]) => k), ['score-football-data'], 'un seul constat expliqué, rangé sous son contrôle');
  assert.deepEqual(ouEst(p2, E1.cle), ['score-football-data:expliques']);
  // Rien d'autre ne change : la même passe avec la liste du code (inerte au 05/10/2026) est pareille, contrôle par contrôle.
  assert.deepEqual(Object.keys(p2.controles), Object.keys(p2d.controles));
  for (const [cle, c] of Object.entries(p2.controles)) {
    if (cle === 'score-football-data') continue;
    const d = p2d.controles[cle];
    assert.deepEqual([c.statut, c.statutLe, c.total, c.parClasse, c.constat], [d.statut, d.statutLe, d.total, d.parClasse, d.constat], cle);
    assert.deepEqual(c.constats.map(sansChange), d.constats, cle);
  }
  assert.equal(p2d.controles['score-football-data'].statutLe, 'rouge');
  assert.deepEqual([p2.compte.rouge, p2.compte.vert], [p2d.compte.rouge - 1, p2d.compte.vert + 1], 'un contrôle rouge de moins, un vert de plus');
  // Jamais effacé de l'état : le badge « à vérifier » et les dates de découverte ne changent pas.
  assert.ok(Object.values(p1.aVerifier.clubs).flat().some((x) => x.id === E1.cle), 'le constat expliqué a son badge « à vérifier »');
  assert.deepEqual(p2.aVerifier, p1.aVerifier, 'le badge « à vérifier » ne change pas');
  assert.deepEqual(p2.aVerifier, p2d.aVerifier);
  assert.equal(p2.vus[E1.cle], avant.constats[0].trouveLe);
  assert.deepEqual(p2.vus, p1.vus, 'toutes les dates de découverte sont gardées, expliqués compris');
  // p3, l'explication tombée (liste vide) : le constat revient, rouge, avec sa date de découverte d'avant.
  const revenu = p3.controles['score-football-data'];
  assert.deepEqual(revenu.constats, avant.constats);
  assert.deepEqual([revenu.total, revenu.parClasse.rouge, revenu.statutLe], [1, 1, 'rouge']);
  assert.equal(revenu.constats[0].trouveLe, avant.constats[0].trouveLe);
  assert.notEqual(revenu.constats[0].trouveLe, p3.le, 'pas une nouvelle date');
  assert.deepEqual(p3.vus, p1.vus);
});

// ---------------------------------------------------------------- test 3

test('une garde fausse ou vide, une entrée pas encore ou plus en vigueur, une clé sans constat : rien n’est expliqué, et le bilan de la passe le dit', () => {
  const { p1, p2, p3, choisis, liste } = s;
  const [E1, E2, E3, E4, E5, E6] = liste;
  const court = (e) => ({ cle: e.cle, raison: e.raison, le: e.le });
  // Le bilan de la passe p2 : quatre entrées en vigueur (E1, E2, E5, E6), une appliquée.
  assert.deepEqual(p2.expliques, { enVigueur: 4, appliquees: 1, changees: [court(E2), court(E6)], expirees: [{ ...court(E4), jusquAu: '2026-10-05' }], sansConstat: [court(E5)] });
  assert.deepEqual(p1.expliques, RIEN);
  assert.deepEqual(p3.expliques, RIEN);
  assert.ok(!JSON.stringify(p2.expliques).includes(E3.cle), 'une entrée pas encore en vigueur : rien à dire');
  assert.ok(!JSON.stringify(p2.expliques).includes(E1.cle), 'une entrée appliquée est comptée, pas listée');
  // E2 (garde fausse) et E6 (garde vide) : leur constat reste à regarder, compté, et porte l'explication qui ne tient plus.
  for (const [e, choisi] of [[E2, choisis.c2], [E6, choisis.c6]]) {
    assert.deepEqual(ouEst(p2, e.cle), [`${e.controle}:constats`], e.cle);
    const x = p2.controles[e.controle].constats.find((k) => k.id === e.cle);
    assert.deepEqual(x, { ...choisi, expliqueMaisChange: explicationDe(e) }, e.cle);
    assert.equal(p2.controles[e.controle].parClasse.orange, p1.controles[e.controle].parClasse.orange, `${e.cle} : toujours compté en orange`);
  }
  assert.deepEqual(E6.garde, {}, 'E6 : une garde vide');
  // E3 (pas encore en vigueur) et E4 (expirée) : leur constat reste à regarder, sans aucune marque.
  for (const [e, choisi] of [[E3, choisis.c3], [E4, choisis.c4]]) {
    assert.deepEqual(ouEst(p2, e.cle), [`${e.controle}:constats`], e.cle);
    assert.deepEqual(p2.controles[e.controle].constats.find((k) => k.id === e.cle), choisi, e.cle);
  }
  // E5 : aucune trace dans les contrôles.
  assert.deepEqual(ouEst(p2, E5.cle), []);
  assert.equal(p2.vus[E5.cle], undefined);
});

test('les règles pures : la garde, la vigueur (du jour « le » compris au jour « jusquAu » exclu), la séparation et le bilan', () => {
  const { gardeTient, separerLesExpliques, bilanDesExpliques } = D.__testing;
  const c = { id: 'x:1', score: '4-0', texte: 'Millwall – Bolton : FotMob 4-0, football-data 3-0.' };
  // La garde.
  assert.equal(gardeTient({ score: '4-0' }, c), true);
  assert.equal(gardeTient({ score: '3-0' }, c), false);
  assert.equal(gardeTient({ texteContient: 'football-data 3-0' }, c), true);
  assert.equal(gardeTient({ texteContient: ['Millwall', 'Bolton'] }, c), true);
  assert.equal(gardeTient({ texteContient: ['Millwall', 'Arsenal'] }, c), false);
  assert.equal(gardeTient({ score: '4-0', texteContient: 'Bolton' }, c), true);
  assert.equal(gardeTient({ score: '4-0', texteContient: 'Arsenal' }, c), false);
  assert.equal(gardeTient({ score: '3-0', texteContient: 'Bolton' }, c), false);
  for (const vide of [undefined, null, {}, { texteContient: [] }, { texteContient: '' }, { texteContient: [''] }, { texteContient: 4 }, { autre: 'Bolton' }]) {
    assert.equal(gardeTient(vide, c), false, `garde vide ou fausse : ${JSON.stringify(vide)}`);
  }
  assert.equal(gardeTient({ texteContient: 'Bolton' }, { id: 'x:2', score: null, texte: null }), false);
  // La séparation, au 05/10/2026.
  const t = Date.parse('2026-10-05T12:00:00.000Z');
  const e = (cle, le, jusquAu, garde = { score: '4-0' }) => ({ cle, controle: 'x', sorte: 'match-arrete', raison: `R ${cle}.`, preuve: `P ${cle}.`, le, jusquAu, garde });
  const liste = [e('x:1', '2026-10-05', '2026-10-06'), e('x:2', '2026-10-06', '2026-11-01'), e('x:3', '2026-09-01', '2026-10-05'), e('x:4', '2026-10-01', '2026-11-01', { score: '9-9' }), e('x:9', '2026-10-01', '2026-11-01')];
  const constats = ['x:1', 'x:2', 'x:3', 'x:4', 'x:5'].map((id) => ({ ...c, id }));
  const copie = structuredClone(constats);
  const r = separerLesExpliques(constats, liste, t);
  assert.deepEqual(constats, copie, 'les constats reçus ne sont pas touchés');
  assert.deepEqual(ids(r.expliques), ['x:1'], 'en vigueur dès le jour « le »');
  assert.deepEqual(r.expliques[0], { ...constats[0], explication: { sorte: 'match-arrete', libelle: 'Match arrêté', raison: 'R x:1.', preuve: 'P x:1.', le: '2026-10-05', jusquAu: '2026-10-06' } });
  assert.deepEqual(ids(r.aRegarder), ['x:2', 'x:3', 'x:4', 'x:5'], 'l’ordre est gardé');
  assert.deepEqual(r.aRegarder.map((x) => Boolean(x.expliqueMaisChange)), [false, false, true, false], 'seule la garde qui ne tient plus est marquée');
  assert.deepEqual(separerLesExpliques(constats, [], t), { aRegarder: constats, expliques: [] });
  assert.deepEqual(separerLesExpliques(constats, null, t), { aRegarder: constats, expliques: [] });
  assert.deepEqual(separerLesExpliques(undefined, liste, t), { aRegarder: [], expliques: [] });
  // Le jour d'après : x:1 a expiré (jusquAu exclu), x:2 entre en vigueur.
  const lendemain = separerLesExpliques(constats, liste, Date.parse('2026-10-06T00:30:00.000Z'));
  assert.deepEqual(ids(lendemain.expliques), ['x:2']);
  // Une entrée sans « le » ou sans « jusquAu » ne vaut jamais.
  const { le: _l, ...sansLe } = liste[0];
  const { jusquAu: _j, ...sansFin } = liste[0];
  assert.deepEqual(ids(separerLesExpliques(constats, [sansLe], t).expliques), []);
  assert.deepEqual(ids(separerLesExpliques(constats, [sansFin], t).expliques), []);
  // Le bilan.
  const trouves = new Map([['x', constats], ['y', []]]);
  assert.deepEqual(bilanDesExpliques(liste, trouves, t), {
    enVigueur: 3,
    appliquees: 1,
    changees: [{ cle: 'x:4', raison: 'R x:4.', le: '2026-10-01' }],
    expirees: [{ cle: 'x:3', raison: 'R x:3.', le: '2026-09-01', jusquAu: '2026-10-05' }],
    sansConstat: [{ cle: 'x:9', raison: 'R x:9.', le: '2026-10-01' }]
  });
  assert.deepEqual(bilanDesExpliques([], trouves, t), RIEN);
  assert.deepEqual(bilanDesExpliques(null, trouves, t), RIEN);
});

// ---------------------------------------------------------------- test 4

const CONTROLES_REPERES = ['hors-reperes-buts', 'hors-reperes-statistiques', 'hors-reperes-cartons'];
const CHAMPS = ['cle', 'controle', 'sorte', 'raison', 'preuve', 'le', 'jusquAu', 'garde', 'mesure'];
const jourValide = (j) => typeof j === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j) && new Date(`${j}T00:00:00Z`).toISOString().slice(0, 10) === j;
const phrase = (t) => typeof t === 'string' && t.trim() === t && t.length > 1 && t.endsWith('.');

test('la liste du code : ses quatre sortes, la forme de chaque entrée (clé exacte, contrôle, garde, vigueur, raison et preuve), tout figé', () => {
  assert.deepEqual(SORTES_EXPLIQUEES, {
    'match-arrete': 'Match arrêté',
    'tapis-vert': 'Résultat donné sur tapis vert',
    'score-confirme-espn': 'Vrai score, confirmé par ESPN',
    'ecart-aux-reperes-mesure': 'Écart réel aux repères du championnat (mesuré)'
  });
  assert.ok(Object.isFrozen(SORTES_EXPLIQUEES));
  assert.ok(Array.isArray(CONSTATS_EXPLIQUES) && Object.isFrozen(CONSTATS_EXPLIQUES));
  const cles = new Set();
  for (const e of CONSTATS_EXPLIQUES) {
    const nom = String(e?.cle);
    assert.ok(Object.isFrozen(e) && Object.isFrozen(e.garde), `${nom} : entrée et garde figées`);
    assert.deepEqual(Object.keys(e).filter((k) => !CHAMPS.includes(k)), [], `${nom} : aucun champ inconnu`);
    // La clé : l'identifiant exact d'un constat, jamais un modèle ; unique.
    assert.equal(typeof e.cle, 'string');
    assert.doesNotMatch(e.cle, /[<>]|à recopier/, `${nom} : un modèle oublié`);
    assert.ok(e.cle.startsWith(`${e.controle}:`) && e.cle.length > e.controle.length + 1, `${nom} : commence par son contrôle`);
    assert.ok(!cles.has(e.cle), `${nom} : clé en double`);
    cles.add(e.cle);
    // Le contrôle : un contrôle des données (jamais une source).
    const def = D.CONTROLES.find((c) => c.cle === e.controle);
    assert.ok(def, `${nom} : contrôle inconnu ${e.controle}`);
    assert.notEqual(def.famille, 'sources', `${nom} : une source ne s'explique pas ici`);
    // La sorte : l'une des quatre ; l'écart aux repères seulement pour les contrôles hors repères, et mesuré.
    assert.ok(Object.hasOwn(SORTES_EXPLIQUEES, e.sorte), `${nom} : sorte inconnue ${e.sorte}`);
    assert.equal(e.sorte === 'ecart-aux-reperes-mesure', CONTROLES_REPERES.includes(e.controle), `${nom} : l'écart aux repères, et lui seul, pour les contrôles hors repères`);
    if (e.sorte === 'ecart-aux-reperes-mesure') {
      assert.ok(Object.isFrozen(e.mesure), `${nom} : mesure figée`);
      assert.deepEqual(Object.keys(e.mesure).sort(), ['le', 'requete', 'resultat'], `${nom} : la mesure { requete, le, resultat }`);
      assert.ok(typeof e.mesure.requete === 'string' && e.mesure.requete.length > 0 && jourValide(e.mesure.le) && phrase(e.mesure.resultat), `${nom} : mesure complète`);
    } else {
      assert.equal(e.mesure, undefined, `${nom} : une mesure seulement pour l'écart aux repères`);
    }
    // La vigueur : du jour « le » (compris) au jour « jusquAu » (exclu).
    assert.ok(jourValide(e.le) && jourValide(e.jusquAu) && e.le < e.jusquAu, `${nom} : le ${e.le} < jusquAu ${e.jusquAu}`);
    // La garde : jamais vide, seulement « score » et « texteContient ».
    assert.equal(typeof e.garde, 'object');
    assert.deepEqual(Object.keys(e.garde).filter((k) => !['score', 'texteContient'].includes(k)), [], `${nom} : garde inconnue`);
    const morceaux = e.garde.texteContient === undefined ? [] : [].concat(e.garde.texteContient);
    assert.ok(e.garde.score !== undefined || morceaux.length > 0, `${nom} : une garde vide n'explique rien`);
    if (e.garde.score !== undefined) assert.match(e.garde.score, /^\d+-\d+$/, `${nom} : score « x-y »`);
    assert.ok(morceaux.every((m) => typeof m === 'string' && m.length > 0), `${nom} : morceaux de texte non vides`);
    if (Array.isArray(e.garde.texteContient)) assert.ok(Object.isFrozen(e.garde.texteContient), `${nom} : morceaux figés`);
    // La raison et la preuve : des phrases finies.
    assert.ok(phrase(e.raison), `${nom} : raison`);
    assert.ok(phrase(e.preuve), `${nom} : preuve`);
  }
});

test('la liste du code : les trois premières entrées, telles que relevées le 01/01/2027 (Serbie, Atlético Madrid)', () => {
  assert.deepEqual(
    CONSTATS_EXPLIQUES.map((e) => e.cle),
    [
      'classement-officiel:manquant:classement-matchs:Super Liga - Serbia|2026|fotmob-1675',
      'classement-officiel:manquant:classement-matchs:Super Liga - Serbia|2026|fotmob-7998',
      'match-aberrant:2026-12-06-atletico-madrid-real-betis|buts'
    ]
  );
  const [radnicki, partizan, atletico] = CONSTATS_EXPLIQUES;
  for (const e of [radnicki, partizan]) {
    assert.deepEqual([e.controle, e.sorte, e.le, e.jusquAu], ['classement-officiel', 'match-arrete', '2026-12-31', '2027-03-31']);
    assert.deepEqual(e.garde, { texteContient: '1 rencontre manquante au moins' });
    assert.ok(e.raison.includes('FK Radnički 1923 – Partizan Belgrade du 10/12/2026 a été arrêté'));
    assert.ok(e.preuve.includes('gameId 4737544, statut « Abandoned »'));
  }
  assert.deepEqual([atletico.controle, atletico.sorte, atletico.le, atletico.jusquAu], ['match-aberrant', 'score-confirme-espn', '2026-12-31', '2027-01-06']);
  assert.deepEqual(atletico.garde, { score: '5-6', texteContient: '11 buts' });
  assert.ok(atletico.preuve.includes('source_ref 365:4750769'));
  assert.ok(atletico.preuve.includes('lue sur la copie de la sauvegarde du 01/01/2027 à 0 h 25'));
  assert.ok(!CONSTATS_EXPLIQUES.some((e) => e.cle.includes('classement-bilan')), 'pas d’entrée « classement-bilan »');
});

test('le fichier de la liste : des données seules (aucun import, aucune lecture ni écriture, rien de data/runtime), en LF sans BOM', () => {
  const brut = fs.readFileSync(FICHIER_LISTE);
  assert.notEqual(brut[0], 0xef, 'pas de BOM');
  const texte = brut.toString('utf8');
  assert.equal((texte.match(/\r/g) ?? []).length, 0, 'fins de ligne LF, aucun retour chariot');
  assert.ok(texte.endsWith('\n'));
  const code = texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /\bimport\b|\brequire\s*\(|\bfetch\s*\(|\bprocess\.|\bfs\.|readFile|writeFile|writeJsonAtomic|appendFile|data\/runtime/);
  assert.doesNotMatch(code, /\b(SELECT|INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA)\b/);
  assert.deepEqual([...code.matchAll(/^export const (\w+)/gm)].map((m) => m[1]), ['SORTES_EXPLIQUEES', 'CONSTATS_EXPLIQUES']);
  assert.doesNotMatch(code, /^export (?!const )/m, 'rien d’autre n’est exporté');
  // dailyChecks.js la lit par son chemin (sans « espn ») et ne la réécrit jamais.
  const dc = fs.readFileSync(path.join(SERVEUR, 'src', 'data', 'db', 'dailyChecks.js'), 'utf8');
  assert.equal(dc.split("import { CONSTATS_EXPLIQUES, SORTES_EXPLIQUEES } from './constatsExpliques.js';").length - 1, 1);
});

// ---------------------------------------------------------------- test 5

test('la vraie passe et la vraie route : la liste du code, pas encore en vigueur au 05/10/2026, n’explique rien ; la route sert les constats expliqués et le bilan tels que la passe les garde', () => {
  const { p1, p2, p2d, route, passeReelle, jamais } = s;
  // La liste du code (par défaut), au 05/10/2026 : ses entrées valent à partir du 31/12/2026, rien à dire.
  assert.deepEqual(p2d.expliques, RIEN);
  assert.ok(CONSTATS_EXPLIQUES.every((e) => e.le > '2026-10-05'));
  // La vraie passe (data/controleQuotidien.js, inchangé) puis la vraie route.
  assert.deepEqual(passeReelle, { code: 200, etat: 'pret', expliques: RIEN, avecExpliques: [] });
  assert.equal(jamais.code, 200);
  assert.equal(jamais.corps.etat, 'jamais');
  assert.equal(jamais.corps.notes, undefined, 'jamais contrôlé : pas de bilan');
  // La passe p2, gardée puis lue par la route : les constats expliqués et le bilan passent tels quels.
  assert.equal(route.code, 200);
  assert.equal(route.corps.etat, 'pret');
  assert.equal(route.corps.le, p2.le, 'la route lit bien la passe p2');
  assert.deepEqual(route.corps.notes.expliques, p2.expliques);
  const sfd = route.corps.controles.find((c) => c.cle === 'score-football-data');
  assert.deepEqual(sfd.expliques.map((x) => ({ id: x.id, trouveLe: x.trouveLe, explication: x.explication })), p2.controles['score-football-data'].expliques.map((x) => ({ id: x.id, trouveLe: x.trouveLe, explication: x.explication })));
  assert.deepEqual([sfd.total, sfd.constats.length, sfd.statutLe], [0, 0, 'vert']);
  assert.deepEqual(route.corps.controles.filter((c) => 'expliques' in c).map((c) => c.cle), ['score-football-data']);
  // Les comptes de la route (re-datés à l'heure de la lecture) ne comptent pas le constat expliqué.
  const rouges = route.corps.controles.filter((c) => c.statutLe === 'rouge').map((c) => c.cle);
  assert.ok(!rouges.includes('score-football-data'));
  assert.equal(route.corps.compte.rouge, rouges.length);
  assert.ok(p1.controles['score-football-data'].statutLe === 'rouge');
});
