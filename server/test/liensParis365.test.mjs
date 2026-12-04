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
