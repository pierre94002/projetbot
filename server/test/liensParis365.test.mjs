// liensParis365.test.mjs — lot C-5 (03/12/2026) : le lien d'un match 365Scores avec les paris et les pronostics gelés
// (annexe E.4). Pur : aucun fichier écrit, aucune base, aucun réseau. Rouge connu d'E.4 : le lien par le nom (Port,
// Portsmouth, Porto) ; mutant fait à la main une fois (voir lot-C5.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { creerLiensParis365, cleGelee365, lireCleGelee365, lecteursDesLiens365 } from '../src/data/sources365/liensParis365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CH = 'Championship - England';
const LP = 'Liga Portugal';

// clubDuMagasin fabriqué : exact (compétition, nom) → identifiant, comme le vrai sur une écriture connue ; rien d'autre.
const CLUBS = new Map([
  [`${CH}|Portsmouth`, 'fotmob-10'], [`${CH}|Hull City`, 'fotmob-20'], [`${CH}|Port`, 'fotmob-11'], [`${CH}|Hull`, 'fotmob-21'],
  [`${LP}|FC Porto`, 'fotmob-12'], [`${LP}|Porto`, 'fotmob-12'], [`${LP}|Benfica`, 'fotmob-22'], [`${CH}|Someone`, 'fotmob-30']
]);
const appelsClub = [];
const clubDuMagasin = (nom, league) => { appelsClub.push([nom, league]); return CLUBS.get(`${league}|${nom}`) ?? null; };

const entree = (ref, league, date, home, away) => ({ source_ref: ref, gameId: Number(ref.slice(4)), league, date, home, away });
const cote = (teamId, nom) => ({ teamId, nom, nomFotmob: nom });
const A = entree('365:1001', CH, '2026-12-01', cote('fotmob-10', 'Portsmouth'), cote('fotmob-20', 'Hull City'));
const B = entree('365:1002', CH, '2026-12-01', cote('fotmob-11', 'Port'), cote('fotmob-21', 'Hull'));
const C = entree('365:1003', LP, '2026-12-01', cote('fotmob-12', 'FC Porto'), cote('fotmob-22', 'Benfica'));

const jambe = (homeName, awayName, league, commenceTime, status = 'pending') => ({ homeName, awayName, league, commenceTime, status, market: 'h2h', pick: 'home', odds: 2 });
const pari = (id, ...legs) => ({ id, createdAt: '2026-11-30T10:00:00Z', status: 'pending', legs });
const PARIS = [
  pari('b1', jambe('Portsmouth', 'Hull City', CH, '2026-12-01T20:00:00Z')),
  pari('b2', jambe('Port', 'Hull', CH, '2026-12-02T01:00:00Z')),
  pari('b3', jambe('Porto', 'Benfica', LP, '2026-11-30T21:00:00Z')),
  pari('b4', jambe('Portsmouth FC', 'Hull City', CH, '2026-12-01T20:00:00Z')), // club non reconnu
  pari('b5', jambe('Portsmouth', 'Hull City', 'FA Cup - England', '2026-12-01T20:00:00Z')), // autre compétition
  pari('b6', jambe('Portsmouth', 'Hull City', CH, '2026-12-03T20:00:00Z')), // 2 jours
  pari('b7', jambe('Hull City', 'Portsmouth', CH, '2026-12-01T20:00:00Z')) // l'autre sens
];
const GELES = new Map([
  [cleGelee365('fotmob-10', 'fotmob-20', '2026-12-01'), [{ fixtureKey: cleGelee365('fotmob-10', 'fotmob-20', '2026-12-01'), marketKey: '1x2', league: CH, date: '2026-12-01' },
    { fixtureKey: cleGelee365('fotmob-10', 'fotmob-20', '2026-12-01'), marketKey: 'btts', league: 'FA Cup - England', date: '2026-12-01' }]],
  [cleGelee365('fotmob-12', 'fotmob-22', '2026-11-30'), [{ fixtureKey: cleGelee365('fotmob-12', 'fotmob-22', '2026-11-30'), marketKey: '1x2', league: LP, date: '2026-11-30' }]]
]);
const clesDemandees = [];
const pronosticsGeles = (cle) => { clesDemandees.push(cle); return GELES.get(cle) ?? []; };

function liens(entrees, extra = {}) {
  return creerLiensParis365({ paris: () => PARIS, clubDuMagasin, pronosticsGeles, entrees: () => entrees, ...extra });
}
const ids = (l) => l.paris.map((p) => p.id).sort();

test('L1 — Port, Portsmouth et Porto ne se confondent jamais (le rouge connu d’E.4 : le lien par le nom)', () => {
  const l = liens([A, B, C]);
  assert.deepEqual(ids(l.liensDe(A)), ['b1']);
  assert.deepEqual(ids(l.liensDe(B)), ['b2']);
  assert.deepEqual(ids(l.liensDe(C)), ['b3']);
  assert.deepEqual(l.liensDe(A).pronostics.map((p) => p.marketKey), ['1x2'], 'le pronostic d’une autre compétition sous la même clé ne lie pas');
  assert.deepEqual(l.liensDe(C).pronostics.map((p) => p.fixtureKey), [cleGelee365('fotmob-12', 'fotmob-22', '2026-11-30')], '± 1 jour sur la clé gelée');
  assert.deepEqual(l.liensDe(B).pronostics, []);
  // Le sens C-7 : une sélection → son entrée.
  assert.equal(l.entreeDeLaSelection(PARIS[0].legs[0]), A);
  assert.equal(l.entreeDeLaSelection(PARIS[1].legs[0]), B);
  assert.equal(l.entreeDeLaSelection(PARIS[2].legs[0]), C);
  assert.equal(l.entreeDuPronostic(GELES.get(cleGelee365('fotmob-10', 'fotmob-20', '2026-12-01'))[0]), A);
  // Ce que ferait un lien par le nom (le rouge d’E.4) : « Port » est dans « Portsmouth » et dans « Porto ».
  const parLeNom = (leg) => [A, B, C].filter((e) => e.home.nom.toLowerCase().includes(leg.homeName.toLowerCase().slice(0, 4)));
  assert.equal(parLeNom(PARIS[1].legs[0]).length, 3, 'témoin : le nom seul confondrait les trois');
  // Jamais un nom d’entrée passé à clubDuMagasin : seules les sélections le sont.
  assert.ok(appelsClub.every(([nom]) => !['FC Porto'].includes(nom)), 'aucun nom d’entrée résolu');
});

test('L2 — compétition, jour, sens, club non reconnu : aucun lien', () => {
  const l = liens([A, B, C]);
  for (const i of [3, 4, 5, 6]) {
    assert.equal(l.entreeDeLaSelection(PARIS[i].legs[0]), null, PARIS[i].id);
    assert.ok(!ids(l.liensDe(A)).includes(PARIS[i].id), PARIS[i].id);
  }
  // Un club de l'entrée inconnu des deux côtés : aucun lien.
  const inconnue = entree('365:1009', CH, '2026-12-01', cote(null, 'Portsmouth'), cote(null, 'Hull City'));
  assert.deepEqual(l.liensDe(inconnue), { paris: [], pronostics: [] });
  // Pièces manquantes : rien, sans exception.
  for (const o of [null, {}, { league: CH }, { league: CH, date: '01/12/2026', home: A.home, away: A.away }]) assert.deepEqual(l.liensDe(o), { paris: [], pronostics: [] });
  // Une clé « nom: » ne lie jamais.
  assert.equal(lireCleGelee365('nom:championship|portsmouth|hull city|2026-12-01'), null);
  assert.equal(l.entreeDuPronostic({ fixtureKey: 'nom:x|portsmouth|hull city|2026-12-01', league: CH }), null);
  assert.ok(clesDemandees.every((k) => k.startsWith('fotmob:')));
});

test('L3 — deux entrées possibles : aucun lien (dans les deux sens)', () => {
  const D = entree('365:1004', CH, '2026-12-02', cote('fotmob-10', 'Portsmouth'), cote('fotmob-20', 'Hull City'));
  const l = liens([A, B, C, D]);
  assert.equal(l.entreeDeLaSelection(PARIS[0].legs[0]), null);
  assert.deepEqual(ids(l.liensDe(A)), []);
  assert.deepEqual(ids(l.liensDe(D)), ['b6'], 'b6 (le 03/12) ne vise que D (le 02/12) : une seule entrée possible');
  assert.deepEqual(l.liensDe(A).pronostics, [], 'le pronostic gelé vise aussi deux entrées');
  assert.equal(l.entreeDuPronostic(GELES.get(cleGelee365('fotmob-10', 'fotmob-20', '2026-12-01'))[0]), null);
  // Une ligne racine à noms (calendrier) qui n'est pas dans le fichier : résolue par clubDuMagasin.
  const l2 = liens([B, C]);
  assert.deepEqual(ids(l2.liensDe({ league: CH, date: '2026-12-01', home: 'Portsmouth', away: 'Hull City' })), ['b1']);
});

test('L4 — hors périmètre : un seul club connu, un pari OUVERT ce jour-là dans la compétition', () => {
  const E = entree('365:1005', CH, '2026-12-01', cote(null, 'Inconnu FC'), cote('fotmob-20', 'Hull City'));
  const paris = [
    pari('h1', jambe('Hull City', 'Someone', CH, '2026-12-01T15:00:00Z')),
    pari('h2', jambe('Hull City', 'Someone', CH, '2026-12-01T15:00:00Z', 'won')), // réglé : pas ouvert
    pari('h3', jambe('Hull City', 'Someone', CH, '2026-12-02T15:00:00Z')), // un autre jour
    pari('h4', jambe('Portsmouth', 'Someone', CH, '2026-12-01T15:00:00Z')) // l'autre club n'est pas le nôtre
  ];
  const duJour = [];
  const l = creerLiensParis365({
    paris: () => paris, clubDuMagasin, pronosticsGeles, entrees: () => [E],
    pronosticsDuJour: (date, league, teamId) => { duJour.push([date, league, teamId]); return [{ fixtureKey: cleGelee365('fotmob-20', 'fotmob-30', date), marketKey: '1x2', league, date, homeId: 'fotmob-20', awayId: 'fotmob-30' }]; }
  });
  const r = l.liensDe(E);
  assert.deepEqual(ids(r), ['h1']);
  assert.equal(r.pronostics.length, 1);
  assert.deepEqual(duJour, [['2026-12-01', CH, 'fotmob-20']]);
});

test('L5 — la clé gelée est celle de gelPronostics.js (texte recoupé), lecteurs exigés, module pur', async () => {
  const texte = fs.readFileSync(path.join(ICI, '../src/data/enregistreurs/gelPronostics.js'), 'utf8');
  assert.ok(texte.includes('if (homeId && awayId) return `fotmob:${homeId}|${awayId}|${date}`;'), 'cleDuMatch de gelPronostics.js a changé');
  assert.equal(cleGelee365('fotmob-1', 'fotmob-2', '2026-12-01'), 'fotmob:fotmob-1|fotmob-2|2026-12-01');
  assert.deepEqual(lireCleGelee365('fotmob:fotmob-1|fotmob-2|2026-12-01'), { homeId: 'fotmob-1', awayId: 'fotmob-2', date: '2026-12-01' });
  assert.throws(() => creerLiensParis365({ paris: () => [], clubDuMagasin, pronosticsGeles }), /entrees/);
  assert.throws(() => creerLiensParis365({ paris: () => [], pronosticsGeles, entrees: () => [] }), /clubDuMagasin/);
  await assert.rejects(() => lecteursDesLiens365({ database: null, cheminParis: 'x' }), /connexion/);
  const source = fs.readFileSync(path.join(ICI, '../src/data/sources365/liensParis365.js'), 'utf8');
  assert.ok(!/^import /m.test(source), 'aucun import statique : le module reste pur');
  // Le carnet n'est lu qu'une fois par création.
  let lectures = 0;
  const l = creerLiensParis365({ paris: () => { lectures += 1; return PARIS; }, clubDuMagasin, pronosticsGeles, entrees: () => [A, B, C] });
  l.liensDe(A); l.liensDe(B); l.liensDe(C);
  assert.equal(lectures, 1);
});

// ==================================================================================================== Lot E2b-4b (R4b-1)
// Lot E2b-4b (24/12/2026 ; consigne e2b/consignes/C-4-amendement-B.md, R4b-1 a) : `indexDesLiens()`, un AJOUT de LP, rend
// pour chaque objet exactement `liensDe(objet)` (L6), pour un coût en sélections + rencontres + objets (L7) ; LP sans ses
// blocs E2b-4 ni « , indexDesLiens » est LP d'entrée (L8). Mondes FABRIQUÉS en mémoire ; aucun fichier écrit. Au départ (LP
// sans l'ajout) : L6 et L7 rouges par une assertion (le typeof, après leurs TÉMOIN de montage), L8 vert.

/** L6 : ce que rend `f(objet)` (gelé ou non) ou ce qu'elle lève (le nom de l'erreur), et les lectures « SQL » de l'appel. */
function issueL6(f, objet, journal) {
  journal.length = 0;
  let r;
  try {
    const rend = f(objet);
    r = { rend, gele: Object.isFrozen(rend) };
  } catch (error) {
    r = { leve: error?.constructor?.name ?? typeof error };
  }
  return { ...r, lectures: journal.slice() };
}
const clubL6 = (nom, league) => CLUBS.get(`${league}|${nom}`) ?? null;
const D5A = entree('365:1011', CH, '2026-12-05', cote('fotmob-10', 'Portsmouth'), cote('fotmob-21', 'Hull'));
const D5B = entree('365:1012', CH, '2026-12-06', cote('fotmob-10', 'Portsmouth'), cote('fotmob-21', 'Hull'));
const EH = entree('365:1005', CH, '2026-12-01', cote(null, 'Inconnu FC'), cote('fotmob-20', 'Hull City'));
const EQ = entree('365:1006', CH, '2026-12-01', cote('fotmob-11', 'Port'), cote('fotmob-11', 'Port'));
const EX = { source_ref: '365:1020', gameId: 1020, league: LP, date: '2026-12-15', home: 'Benfica', away: 'Porto' }; // une entrée à noms
const SANS_LIGUE = { source_ref: '365:1021', gameId: 1021, date: '2026-12-01', home: cote('fotmob-10', 'Portsmouth'), away: cote('fotmob-20', 'Hull City') };
const ENTREES_L6 = [A, B, C, D5A, D5B, EH, EQ, EX, SANS_LIGUE, null, 'texte', 7];
const sansId = () => ({ createdAt: '2026-11-30T10:00:00Z', status: 'pending', legs: [jambe('Porto', 'Benfica', LP, '2026-12-01T19:00:00Z')] });
const PARIS_L6 = [
  ...PARIS, // b1 à b7 (L1, L2)
  pari('b8', jambe('Portsmouth', 'Hull City', CH, '2026-12-01T20:00:00Z', 'won')), // réglée, deux clubs : liée quand même
  pari('b9', jambe('Portsmouth', 'Hull City', CH, '2026-12-01T18:00:00Z'), { ...jambe('Portsmouth', 'Hull City', CH, '2026-12-01T18:00:00Z'), market: 'totals' }),
  pari('b10', jambe('Port', 'Hull', CH, '2026-12-01T12:00:00Z')),
  pari('b10', jambe('Port', 'Hull', CH, '2026-12-01T12:00:00Z')), // deux paris de même id
  sansId(), sansId(), // deux paris sans id
  pari('b11', jambe('Portsmouth', 'Hull', CH, '2026-12-05T20:00:00Z')), // deux entrées possibles (D5A, D5B)
  pari('b12', jambe('Portsmouth', 'Hull', CH, '2026-12-07T20:00:00Z')), // D5B seule (± 1 jour)
  pari('b13', jambe('Porto', 'FC Porto', LP, '2026-12-01T20:00:00Z')), // clubs égaux
  pari('b14', jambe('Portsmouth', 'Hull City', CH, null)), // sans jour
  pari('b15', jambe('Portsmouth', 'Hull City', undefined, '2026-12-01T20:00:00Z')), // sans compétition
  pari('b16', jambe('Benfica', 'Porto', LP, '2026-12-14T20:00:00Z')), // EX, l'entrée à noms
  pari('b17', jambe('Porto', 'Benfica', LP, '2026-12-10T18:00:00Z')), // aucune entrée : l'objet lui-même
  pari('h1', jambe('Hull City', 'Someone', CH, '2026-12-01T15:00:00Z')),
  pari('h2', jambe('Hull City', 'Someone', CH, '2026-12-01T15:00:00Z', 'won')), // réglée, hors périmètre : pas ouverte
  pari('h3', jambe('Hull City', 'Someone', CH, '2026-12-02T15:00:00Z')), // un autre jour
  pari('h4', jambe('Portsmouth', 'Someone', CH, '2026-12-01T15:00:00Z')), // pas notre club
  pari('h5', { ...jambe('Someone', 'Hull City', CH, '2026-12-01T09:00:00Z'), status: undefined }), // statut absent : ouverte
  pari('h6', jambe('Hull City', 'Someone', LP, '2026-12-01T15:00:00Z')), // une autre compétition
  null,
  { id: 'sans-jambes', legs: 'non' }
];
const CL6 = cleGelee365;
const GELES_L6 = new Map([
  ...GELES, // A le 01/12 (1x2 de CH ; btts d'une autre compétition) ; C le 30/11 (- 1)
  [CL6('fotmob-12', 'fotmob-22', '2026-12-01'), [
    { fixtureKey: CL6('fotmob-12', 'fotmob-22', '2026-12-01'), marketKey: 'btts', league: LP, date: '2026-12-01' },
    { fixtureKey: CL6('fotmob-12', 'fotmob-22', '2026-12-01'), marketKey: 'btts', league: LP, date: '2026-12-01' }, // en double
    null, 'texte',
    { fixtureKey: 'nom:liga portugal|porto|benfica|2026-12-01', marketKey: 'nom', league: LP, date: '2026-12-01' }, // une clé « nom: »
    { fixtureKey: CL6('fotmob-11', 'fotmob-21', '2026-12-01'), marketKey: 'autre-cle', league: LP, date: '2026-12-01' } // une autre clé
  ]],
  [CL6('fotmob-12', 'fotmob-22', '2026-12-02'), [{ fixtureKey: CL6('fotmob-12', 'fotmob-22', '2026-12-02'), marketKey: 'dc', league: LP, date: '2026-12-02' }]],
  [CL6('fotmob-12', 'fotmob-22', '2026-12-10'), [{ fixtureKey: CL6('fotmob-12', 'fotmob-22', '2026-12-10'), marketKey: '1x2', league: LP, date: '2026-12-10' }]],
  [CL6('fotmob-12', 'fotmob-22', '2026-12-11'), null],
  [CL6('fotmob-22', 'fotmob-12', '2026-12-15'), [{ fixtureKey: CL6('fotmob-22', 'fotmob-12', '2026-12-15'), marketKey: '1x2', league: LP, date: '2026-12-15' }]]
]);
/** Hors périmètre : les pronostics du jour d'un club (comme engine_picks), en double, nuls, « nom: », d'un autre jour, etc. */
const duJourL6 = (journal) => (date, league, teamId) => {
  journal.push(['duJour', date, league, teamId]);
  const l = (marketKey, plus = {}) => ({ fixtureKey: CL6(teamId, 'fotmob-30', date), marketKey, league, date, homeId: teamId, awayId: 'fotmob-30', ...plus });
  return [l('1x2'), l('1x2'), null, l('nom', { fixtureKey: `nom:x|y|z|${date}` }), l('autre-jour', { date: '2026-11-01' }), l('autre-club', { homeId: 'fotmob-40' }), l('autre-ligue', { league: 'Autre' }),
    l('exterieur', { homeId: 'fotmob-30', awayId: teamId, fixtureKey: CL6('fotmob-30', teamId, date) })];
};
const PAR_REF = { source_ref: '365:1001', league: CH, date: '2026-12-02', home: cote('fotmob-10', 'Portsmouth'), away: cote('fotmob-20', 'Hull City') };
const PAR_GID = { gameId: 1002, league: CH, date: '2026-12-01', home: cote('fotmob-11', 'Port'), away: cote('fotmob-21', 'Hull') };
const RACINE_A = { league: CH, date: '2026-12-01', home: 'Portsmouth', away: 'Hull City' };
const RACINE_10 = { league: LP, date: '2026-12-10', home: 'Porto', away: 'Benfica' };
const HORS = { league: CH, date: '2026-12-01', home: 'Inconnu FC', away: 'Hull City' };
const OBJETS_L6 = [
  A, B, C, D5A, D5B, EH, EQ, EX, SANS_LIGUE,
  PAR_REF, // le même objet qu'A par source_ref seul (un autre jour)
  PAR_GID, // le même objet que B par gameId seul
  RACINE_A, // absent des entrées, A vise la même clé : aucun lien
  RACINE_10, // absent des entrées, seul à sa clé : b17
  { league: LP, date: '2026-12-10', homeName: 'Porto', awayName: 'Benfica' }, // de même, par homeName et awayName
  { league: LP, date: '2026-12-15', home: 'Benfica', away: 'Porto' }, // la clé d'EX sans être EX : aucun lien
  { source_ref: '365:1021', league: CH, date: '2026-12-01', home: cote('fotmob-10', 'Portsmouth'), away: cote('fotmob-20', 'Hull City') }, // le même objet qu'une entrée sans compétition
  { league: CH, date: '2026-12-01', home: cote(null, 'X'), away: cote(null, 'Y') }, // aucun club reconnu
  HORS, // hors périmètre, à noms
  { league: CH, date: '2026-12-01', home: cote('fotmob-20', 'Hull City'), away: cote(null, 'Inconnu FC') }, // hors périmètre, le club du domicile
  { league: CH, date: '2026-12-02', home: cote(null, 'Inconnu FC'), away: cote('fotmob-20', 'Hull City') }, // hors périmètre, un autre jour
  { league: LP, date: '2026-12-01', home: 'Porto', away: 'FC Porto' }, // clubs égaux, à noms
  { source_ref: '365:1001', date: '2026-12-01', home: A.home, away: A.away }, // sans compétition
  { league: CH, home: A.home, away: A.away }, // sans jour
  { league: CH, date: '01/12/2026', home: A.home, away: A.away }, // jour illisible
  null, undefined, {}, 'texte', 7
];

test('L6. témoin (4b) (R4b-1 a) FABRIQUÉ : indexDesLiens() rend, pour chaque objet, exactement liensDe(objet) (mêmes paris, mêmes pronostics, même ordre ; AUCUN gelé ou non ; même levée ; mêmes lectures des pronostics) : deux clubs, ± 1 jour, 2 jours, hors périmètre (jambe réglée, statut absent, autre jour, autre club), l’objet absent des entrées, plusieurs entrées, le même objet par source_ref seul et par gameId seul, pronostics à - 1, 0, + 1, en double, d’une autre clé, « nom: », d’une autre compétition, clubs égaux, club non reconnu, objet sans compétition ou sans jour, entrées qui ne sont pas des objets, la même entrée deux fois, deux paris de même id, une jambe null ; chaque objet deux fois', () => {
  const journal = [];
  const geles = (cle) => {
    journal.push(['geles', cle]);
    return GELES_L6.has(cle) ? GELES_L6.get(cle) : [];
  };
  const mondes = [
    ['avec pronosticsDuJour', { entrees: ENTREES_L6, paris: PARIS_L6, duJour: true }],
    ['sans pronosticsDuJour, A deux fois dans les entrées', { entrees: [A, A, B, C, EH, EX], paris: PARIS_L6, duJour: false }],
    ['une jambe null et une jambe undefined', { entrees: ENTREES_L6, paris: [...PARIS_L6, pari('bnul', null, jambe('Portsmouth', 'Hull City', CH, '2026-12-01T21:00:00Z')), pari('bund', undefined)], duJour: true }]
  ];
  const creer = ({ entrees, paris, duJour }) => creerLiensParis365({ paris: () => paris, clubDuMagasin: clubL6, pronosticsGeles: geles, entrees: () => entrees, ...(duJour ? { pronosticsDuJour: duJourL6(journal) } : {}) });
  // TÉMOIN (montage), par liensDe seul : les branches de la décision 3 b visitées.
  const l1 = creer(mondes[0][1]);
  const ids1 = (o) => l1.liensDe(o).paris.map((p) => `${p.id}#${p.jambe}`);
  assert.deepEqual(ids1(A), ['b1#0', 'b8#0', 'b9#0', 'b9#1'], 'TÉMOIN : A (deux clubs ; réglée comprise ; deux jambes)');
  assert.deepEqual(ids1(B), ['b2#0', 'b10#0'], 'TÉMOIN : B (± 1 jour ; deux paris de même id : un)');
  assert.deepEqual(ids1(C), ['b3#0', 'null#0'], 'TÉMOIN : C (± 1 jour ; deux paris sans id : un)');
  assert.deepEqual(l1.liensDe(C).pronostics.map((p) => p.marketKey), ['1x2', 'btts', 'dc'], 'TÉMOIN : C, pronostics à - 1, 0, + 1 (en double, nul, « nom: », autre clé : ôtés)');
  assert.deepEqual([ids1(D5A), ids1(D5B)], [[], ['b12#0']], 'TÉMOIN : plusieurs entrées (b11) ; une seule à ± 1 jour (b12)');
  assert.deepEqual([ids1(PAR_REF), ids1(PAR_GID)], [ids1(A), ids1(B)], 'TÉMOIN : le même objet par source_ref seul, par gameId seul');
  assert.deepEqual([ids1(RACINE_A), ids1(RACINE_10), ids1(EX)], [[], ['b17#0'], ['b16#0']], 'TÉMOIN : l’objet absent des entrées');
  assert.deepEqual(ids1(HORS), ['b1#0', 'b4#0', 'b7#0', 'b9#0', 'b9#1', 'h1#0', 'h5#0'], 'TÉMOIN : hors périmètre');
  assert.deepEqual(l1.liensDe(HORS).pronostics.map((p) => p.marketKey), ['1x2', 'exterieur'], 'TÉMOIN : hors périmètre, les pronostics du jour');
  assert.deepEqual([Object.isFrozen(l1.liensDe(EQ)), Object.isFrozen(l1.liensDe(RACINE_A))], [true, false], 'TÉMOIN : AUCUN (clubs égaux) contre un rendu vide');
  const l2 = creer(mondes[1][1]);
  assert.deepEqual([l2.liensDe(A).paris, l2.liensDe(D5A).paris.map((p) => p.id)], [[], ['b11']], 'TÉMOIN : A deux fois : aucun lien ; D5A absente des entrées : b11');
  assert.throws(() => creer(mondes[2][1]).liensDe(HORS), TypeError, 'TÉMOIN : une jambe null, hors périmètre : liensDe lève');
  // La règle : l'index, objet par objet, égal à liensDe.
  assert.equal(typeof creer(mondes[0][1]).indexDesLiens, 'function', 'indexDesLiens : un ajout de LP (R4b-1 a)');
  for (const [nom, w] of mondes) {
    const l = creer(w);
    let index = null;
    assert.doesNotThrow(() => {
      index = l.indexDesLiens();
    }, `${nom} : l’index se dresse sans lever`);
    assert.equal(typeof index, 'function', nom);
    OBJETS_L6.forEach((o, i) => {
      const attendu = issueL6(l.liensDe, o, journal);
      assert.deepStrictEqual(issueL6(index, o, journal), attendu, `${nom}, objet n° ${i}`);
      assert.deepStrictEqual(issueL6(index, o, journal), attendu, `${nom}, objet n° ${i}, deuxième fois`);
    });
  }
});

test('L7. témoin (4b) (R4b-1 a) FABRIQUÉ aux tailles du 24/12 (98 paris, 99 sélections, 1 118 entrées, 2 500 objets, tout club reconnu) : l’index et ses 2 500 appels sous 2 000 ms ; entrees et paris lus 1 fois, pronosticsGeles 3 fois par objet ; le league des entrées (accesseur qui compte) lu au plus 4 × (1 118 + 2 500) fois ; chaque sélection liée une fois (TÉMOIN : un liensDe seul le lit au moins 99 × 1 118 fois)', (t) => {
  const LIGUE = 'Ligue fabriquée';
  const JOUR7 = '2026-12-10';
  let lecturesLeague = 0;
  let lecturesEntrees = 0;
  let lecturesParis = 0;
  let appelsGeles = 0;
  const cotes7 = (k) => ({ home: cote(`fotmob-h${k}`, `nom-h${k}`), away: cote(`fotmob-a${k}`, `nom-a${k}`) });
  const ENTREES7 = Array.from({ length: 1118 }, (_, k) => {
    const e = { source_ref: `365:${700000 + k}`, gameId: 700000 + k, date: JOUR7, ...cotes7(k) };
    Object.defineProperty(e, 'league', { enumerable: true, get() {
      lecturesLeague += 1;
      return LIGUE;
    } });
    return e;
  });
  // Les objets 0 à 1 117 : le même objet que l'entrée de même rang (source_ref) ; les autres, absents des entrées.
  const OBJETS7 = Array.from({ length: 2500 }, (_, k) => ({ source_ref: `365:${700000 + k}`, league: LIGUE, date: JOUR7, ...cotes7(k) }));
  const cible = (j) => (j < 90 ? 11 * j : 1118 + 10 * (j - 90));
  const selection = (j) => ({ homeName: `nom-h${cible(j)}`, awayName: `nom-a${cible(j)}`, league: LIGUE, commenceTime: `${JOUR7}T15:00:00.000Z`, status: 'pending', market: 'h2h', pick: 'home', odds: 2 });
  const PARIS7 = [pari('l7-0', selection(0), selection(1)), ...Array.from({ length: 97 }, (_, i) => pari(`l7-${i + 1}`, selection(i + 2)))];
  assert.deepEqual([PARIS7.length, PARIS7.flatMap((b) => b.legs).length], [98, 99], 'TÉMOIN : 98 paris, 99 sélections');
  const lecteurs = () => ({
    paris: () => {
      lecturesParis += 1;
      return PARIS7;
    },
    clubDuMagasin: (nom) => (typeof nom === 'string' && nom.startsWith('nom-') ? `fotmob-${nom.slice(4)}` : null),
    pronosticsGeles: () => {
      appelsGeles += 1;
      return [];
    },
    entrees: () => {
      lecturesEntrees += 1;
      return ENTREES7;
    }
  });
  const l0 = creerLiensParis365(lecteurs());
  lecturesLeague = 0;
  assert.deepEqual(l0.liensDe(OBJETS7[0]).paris.map((p) => `${p.id}#${p.jambe}`), ['l7-0#0'], 'TÉMOIN : l’objet 0, lié à la 1re sélection');
  assert.ok(lecturesLeague >= 99 * 1118, `TÉMOIN : un liensDe seul lit ${lecturesLeague} fois le league des entrées`);
  const l = creerLiensParis365(lecteurs());
  assert.equal(typeof l.indexDesLiens, 'function', 'indexDesLiens : un ajout de LP (R4b-1 a)');
  lecturesLeague = 0;
  lecturesEntrees = 0;
  lecturesParis = 0;
  appelsGeles = 0;
  const debut = performance.now();
  const index = l.indexDesLiens();
  const rendus = OBJETS7.map((o) => index(o));
  const ms = performance.now() - debut;
  t.diagnostic(`L7 : ${Math.round(ms)} ms ; entrees ${lecturesEntrees}, paris ${lecturesParis}, pronosticsGeles ${appelsGeles}, league des entrées ${lecturesLeague}`);
  assert.equal(lecturesEntrees, 1, 'entrees lu une fois');
  assert.equal(lecturesParis, 1, 'le carnet lu une fois');
  assert.equal(appelsGeles, 3 * 2500, 'pronosticsGeles : 3 fois par objet');
  assert.ok(lecturesLeague <= 4 * (1118 + 2500), `le league des entrées lu ${lecturesLeague} fois`);
  const lies = rendus.map((r, k) => [k, r.paris.length]).filter(([, n]) => n > 0);
  assert.equal(lies.reduce((s, [, n]) => s + n, 0), 99, 'chaque sélection liée une fois');
  assert.deepEqual(lies.map(([k]) => k), [...Array.from({ length: 90 }, (_, j) => 11 * j), ...Array.from({ length: 9 }, (_, j) => 1118 + 10 * j)], 'les objets visés');
  assert.ok(ms < 2000, `l’index et ses 2 500 appels : ${Math.round(ms)} ms (seuil 2 000)`);
});

test('L8. jumeau (4b) (R4b-1 a) LP sans ses blocs E2b-4 ni « , indexDesLiens » : LP d’entrée (sha1 31326700…, sha1-depart-e2b4b.txt)', async () => {
  const { createHash } = await import('node:crypto');
  const MARQUE = /^\s*\/\/ \[Lot E2b-4 \(\d{2}\/\d{2}\/\d{4}\) : ajout, (début|fin)\]\s*$/;
  const texte = fs.readFileSync(path.join(ICI, '../src/data/sources365/liensParis365.js'), 'utf8');
  const garde = [];
  let dedans = false;
  for (const ligne of texte.split('\n')) {
    const x = MARQUE.exec(ligne);
    if (x) {
      assert.equal(dedans, x[1] === 'fin', `la marque « ${x[1]} » hors de sa place`);
      dedans = x[1] === 'début';
      continue;
    }
    if (!dedans) garde.push(ligne);
  }
  assert.equal(dedans, false, 'un bloc E2b-4 jamais fermé');
  const hors = garde.join('\n');
  assert.ok(hors.split(', indexDesLiens').length <= 2, '« , indexDesLiens » une fois au plus hors des blocs');
  assert.equal(createHash('sha1').update(hors.replace(', indexDesLiens', ''), 'utf8').digest('hex'), '31326700a763cbb5084b2afa9b9270df654c9581');
});

// Lot E2b-4c (24/12/2026 ; consigne e2b/consignes/C-4-amendement-C.md, R4c-4, sans code) : une entrée sans source_ref ni
// gameId, visée par un pari, passée par IDENTITÉ (le même objet) : liée, par liensDe et par l'index (L9) ; la même entrée
// copiée (un objet neuf) : aucun lien, des deux côtés (son jumeau). Les entrées de L6 ont toutes un source_ref : la part
// « le même objet » de l'index n'y a pas de tueur. Verts au départ ; le mutant qui ôte `parIdentite.has(objet) ||` (LP)
// rougit L9 par une assertion.
const SANS_IDS = { league: CH, date: '2026-12-01', home: cote('fotmob-10', 'Portsmouth'), away: cote('fotmob-20', 'Hull City') };
const creerL9 = () => creerLiensParis365({ paris: () => [pari('b91', jambe('Portsmouth', 'Hull City', CH, '2026-12-01T20:00:00Z'))], clubDuMagasin: clubL6, pronosticsGeles: () => [], entrees: () => [SANS_IDS, B, C] });

test('L9. témoin (4c) sans code (R4c-4) FABRIQUÉ : une entrée sans source_ref ni gameId, visée par un pari, passée par identité (le même objet) : liée, par liensDe et par l’index', () => {
  const l = creerL9();
  assert.deepEqual([SANS_IDS.source_ref, SANS_IDS.gameId], [undefined, undefined], 'TÉMOIN : ni source_ref ni gameId');
  assert.deepEqual(l.liensDe(SANS_IDS).paris.map((p) => p.id), ['b91'], 'par liensDe');
  assert.equal(typeof l.indexDesLiens, 'function', 'TÉMOIN : l’index');
  assert.deepEqual(l.indexDesLiens()(SANS_IDS).paris.map((p) => p.id), ['b91'], 'par l’index');
});

test('L9. jumeau (4c) sans code (R4c-4) la même entrée copiée (un objet neuf, sans source_ref ni gameId) : aucun lien, par liensDe et par l’index', () => {
  const l = creerL9();
  const copieL9 = { ...SANS_IDS };
  assert.notEqual(copieL9, SANS_IDS, 'TÉMOIN : un objet neuf');
  assert.deepEqual([l.liensDe(copieL9).paris, l.indexDesLiens()(copieL9).paris], [[], []]);
});
