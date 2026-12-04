/**
 * Lot E1-b du branchement 365Scores (03/12/2026), conception C-E1 § 5.1, § 5.2, annexes A.0 et F.1 — LA RANGÉE E1.
 *   node --test server/test/rangee365.test.mjs        (depuis le dossier du code)
 * Sans réseau, sans base : rangee365 est pure ; matchStatsDb.js n'est importé que pour sa clé de repli et la garde de
 * l'écrivain (il n'ouvre aucune base au chargement ; aucune fonction n'est appelée avec une base).
 *   R1 colonnes et meta d'une fin normale : la rangée entière, à la lettre ; jamais `rev` ni une clé laissée absente ;
 *      match_id « stats-… » ; fotmob_id NULL ; jour UTC de startTime (+13:00) ; la garde de l'écrivain l'accepte ;
 *   R2 events seulement après une prolongation (afterextra, afterpenalties ; « [] » pour 0-0) ; NULL sinon ;
 *   R3 Holstein Kiel – Hoffenheim (feuille 365Scores enregistrée, S1, S2, table de B) : 1-1, aux tirs au but, avec ses
 *      deux buts ; jamais 5-4 ni 4-3 ;
 *   R4 identités : la table, le calendrier (identite365), l'entrée seule, les désaccords ;
 *   R5 la correction de Pierre (`corrige`) : son score, sa fin ; les buts de S1 seulement s'ils disent la même chose ;
 *   R6 les refus (TypeError) : R8, fins jamais écrites, pièces manquantes ; la pureté.
 * Rouges connus (mutations de rangee365.js, faites à la main puis remises) : fotmob_id = l'identifiant 365Scores ;
 * `rev` écrit ; un score avec la séance de tirs au but.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rangee365, REV365, SOURCE_365, CLES_META_365, CLES_META_ABSENTES_365, FINS_ECRITES_365, adresse365 } from '../src/data/sources365/rangee365.js';
import { cleParLesNoms365, gardeDAppel365 } from '../src/data/db/matchStatsDb.js';
import { finDeMatch365 } from '../src/data/sources365/finsDeMatch.js';
import { meta365 } from '../src/data/sources365/meta365.js';
import { clubDe365 } from '../src/data/sources365/clubs365.js';
import { competitionDe365 } from '../src/data/sources365/competitions365.js';

const MAINTENANT = '2026-12-03T10:00:00.000Z';
const gelee = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(gelee); Object.freeze(o); } return o; };
/** Une entrée de resultats-365.json (D.1), un 365Scores du matin austral : startTime en +13:00. */
const entree = (o = {}) => ({ gameId: 4736332, league: 'Primera División - Argentina', date: '2026-12-02', kickoff: '2026-12-03T08:30:00+13:00', home: { id365: 1, teamId: 'fotmob-10076', nom: 'Boca Juniors' }, away: { id365: 2, teamId: 'fotmob-10080', nom: 'Platense' }, identite: 'table', ...o });
const fin = (o = {}) => ({ etat: 'fini', reason: null, scoreFinal: { home: 3, away: 0 }, scoreA90: { home: 3, away: 0 }, tirsAuBut: null, buts: [{ type: 'goal', minute: 10, side: 'home' }, { type: 'goal', minute: 50, side: 'home' }, { type: 'goal', minute: 88, side: 'home' }], coherent: true, motifs: [], ...o });
const s2 = (o = {}) => ({ leagueKey: 'ARG|Liga Profesional', round: '16', inconnu: null, ambigu: false, ...o });
const identites = (o = {}) => ({ gameId: 4736332, league: 'Primera División - Argentina', identite: 'table', home: { cote: 'home', id365: 1, nom365: 'Boca', teamId: 'fotmob-10076', nomFotmob: 'Boca Juniors', nom: 'Boca Juniors', identite: 'table' }, away: { cote: 'away', id365: 2, nom365: 'Platense', teamId: 'fotmob-10080', nomFotmob: 'Platense', nom: 'Platense', identite: 'table' }, ...o });
const faire = (o = {}) => rangee365({ entree: entree(o.entree), fin: fin(o.fin), meta: s2(o.meta), identites: o.identites === undefined ? identites() : o.identites, verdict: o.verdict ?? 'espn', correction: o.correction ?? null, maintenant: MAINTENANT });

test('R1 — colonnes et meta d’une fin normale, à la lettre ; jamais rev ; match_id « stats-… » ; fotmob_id NULL ; la garde de l’écrivain l’accepte', () => {
  const r = faire();
  const cle = cleParLesNoms365('2026-12-02', 'Boca Juniors', 'Platense');
  assert.deepEqual(r, {
    match_key: cle, match_id: `stats-${cle}`, date: '2026-12-02', league: 'Primera División - Argentina',
    home_name: 'Boca Juniors', away_name: 'Platense', home_id: 'fotmob-10076', away_id: 'fotmob-10080', fotmob_id: null,
    home_goals: 3, away_goals: 0, updated_at: MAINTENANT, events: null, lineups: null,
    meta: { rev365: 1, kickoff: '2026-12-02T19:30:00.000Z', leagueKey: 'ARG|Liga Profesional', round: '16', reason: null, noSheet: true, controle: 'espn', source: '365scores' },
    shotmap: null, sources: ['https://webws.365scores.com/web/game/?gameId=4736332'], source_ref: '365:4736332', controle: 'espn'
  });
  assert.equal(Object.keys(r).length, 19, 'les 19 colonnes du § 5.1');
  assert.ok(r.match_id.startsWith('stats-') && r.match_id !== '4736332');
  assert.equal(r.fotmob_id, null);
  assert.ok(!('rev' in r.meta), 'jamais rev');
  for (const k of Object.keys(r.meta)) assert.ok(CLES_META_365.includes(k), `clé de meta non prévue : ${k}`);
  for (const k of CLES_META_ABSENTES_365) assert.ok(!(k in r.meta), `clé laissée absente écrite : ${k}`);
  assert.deepEqual([REV365, SOURCE_365, adresse365(7)], [1, '365scores', 'https://webws.365scores.com/web/game/?gameId=7']);
  assert.deepEqual([...FINS_ECRITES_365], [null, 'afterextra', 'afterpenalties']);
  for (const v of ['espn', 'non-controle', 'corrige', 'divergent']) {
    const x = v === 'corrige' ? faire({ verdict: v, correction: { score: [3, 0], fin: null } }) : faire({ verdict: v });
    assert.equal(gardeDAppel365({ verdict: v, rangee: x }), null, `la garde de l’écrivain accepte la rangée (${v})`);
    assert.deepEqual([x.controle, x.meta.controle], [v, v]);
  }
  // Le jour est celui de startTime en UTC, jamais celui de l'écriture locale (+13:00 = la veille en UTC).
  assert.equal(faire({ entree: { date: undefined, kickoff: '2026-12-03T12:59:00+13:00' } }).date, '2026-12-02');
  assert.equal(faire({ entree: { date: undefined, kickoff: '2026-12-02T23:30:00Z' } }).date, '2026-12-02');
});

test('R2 — events : les buts de S1 seulement après une prolongation ; « [] » pour un 0-0 aux tirs au but ; NULL sinon', () => {
  assert.equal(faire().events, null, 'fin normale : NULL, même avec des buts');
  const buts = [{ type: 'goal', minute: 30, side: 'home' }, { type: 'goal', minute: 105, side: 'away', addedTime: 1 }];
  const ae = faire({ fin: { reason: 'afterextra', scoreFinal: { home: 1, away: 1 }, buts } });
  assert.deepEqual(ae.events, buts);
  assert.notEqual(ae.events[0], buts[0], 'des copies, pas les objets de S1');
  assert.equal(ae.meta.reason, 'afterextra');
  const zero = faire({ fin: { reason: 'afterpenalties', scoreFinal: { home: 0, away: 0 }, tirsAuBut: { home: 5, away: 4 }, buts: [] } });
  assert.deepEqual([zero.events, zero.home_goals, zero.away_goals, zero.meta.reason], [[], 0, 0, 'afterpenalties']);
  assert.equal(gardeDAppel365({ verdict: 'espn', rangee: zero }), null);
  assert.equal(faire({ fin: { scoreFinal: [3, 0] } }).home_goals, 3, 'score en liste (resultats-365.json) accepté');
});

test('R3 — Holstein Kiel – Hoffenheim (feuille enregistrée, DFB-Pokal, 28/10) : 1-1 aux tirs au but, avec ses buts ; jamais la séance dans le score', () => {
  const game = JSON.parse(fs.readFileSync(new URL('../data/fixtures/365/fins/game-4847395.json', import.meta.url), 'utf8')).game;
  const f = finDeMatch365(game);
  assert.deepEqual([f.etat, f.reason, f.coherent, f.tirsAuBut], ['fini', 'afterpenalties', true, { home: 4, away: 3 }], 'S1 d’abord');
  const league = competitionDe365(game.competitionId).league;
  const dom = clubDe365(game.homeCompetitor.id);
  const ext = clubDe365(game.awayCompetitor.id);
  const id = {
    gameId: game.id, league, identite: 'table',
    home: { cote: 'home', id365: game.homeCompetitor.id, teamId: dom.teamId, nomFotmob: dom.nomFotmob, nom: dom.nomFotmob, identite: 'table' },
    away: { cote: 'away', id365: game.awayCompetitor.id, teamId: ext.teamId, nomFotmob: ext.nomFotmob, nom: ext.nomFotmob, identite: 'table' }
  };
  const r = rangee365({ entree: { gameId: game.id, league, kickoff: game.startTime, home: id.home, away: id.away, identite: 'table' }, fin: f, meta: meta365(game, league), identites: id, verdict: 'espn', maintenant: MAINTENANT });
  assert.deepEqual([r.home_name, r.away_name, r.home_id, r.away_id], ['Holstein Kiel', 'Hoffenheim', 'fotmob-8150', 'fotmob-8226']);
  assert.deepEqual([r.home_goals, r.away_goals], [1, 1], 'le score de fin du jeu, sans la séance');
  assert.ok(![[4, 3], [5, 4]].some(([h, a]) => r.home_goals === h && r.away_goals === a));
  assert.deepEqual(r.events, [{ type: 'goal', minute: 11, side: 'away' }, { type: 'goal', minute: 23, side: 'home' }]);
  // Le tour au format FotMob (« 2 »), lu dans la table par la clé sans le pays (« DFB-Pokal - 2nd Round ») : l'ancien
  // « 2nd Round » était le repli « phase inconnue » de meta365 sur le libellé de la feuille (« Germany, … », reprise 1 du lot C-5).
  assert.deepEqual([r.date, r.meta.kickoff, r.meta.reason, r.meta.leagueKey, r.meta.round, r.source_ref], ['2026-10-28', '2026-10-28T19:45:00.000Z', 'afterpenalties', 'GER|DFB Pokal', '2', '365:4847395']);
  assert.equal(r.fotmob_id, null);
  assert.equal(gardeDAppel365({ verdict: 'espn', rangee: r })?.motif, 'avant-debut-365', 'un 28/10 : la rangée est juste, mais l’écrivain la refuse (R8)');
});

test('R4 — identités : table, calendrier (identite365), entrée seule ; les désaccords lèvent', () => {
  assert.ok(!('identite365' in faire().meta), 'un club de la table : pas d’identite365');
  const cal = identites({ identite: 'calendrier' });
  cal.away = { ...cal.away, identite: 'calendrier', teamId: 'fotmob-9999', nomFotmob: 'Platense', nom: null };
  const r = faire({ identites: cal, entree: { away: { id365: 2, teamId: 'fotmob-9999', nom: 'Platense' }, identite: 'calendrier' } });
  assert.equal(r.meta.identite365, 'calendrier');
  assert.deepEqual([r.away_id, r.away_name], ['fotmob-9999', 'Platense'], 'nom FotMob du calendrier quand nom manque');
  assert.deepEqual(faire({ identites: null }).home_id, 'fotmob-10076', 'sans identités : celles de l’entrée (la reprise)');
  assert.throws(() => faire({ entree: { home: { teamId: 'fotmob-1', nom: 'X' } } }), /identités.*≠.*entrée/);
  assert.throws(() => faire({ identites: identites({ league: 'Copa Argentina' }) }), /compétition/);
  assert.throws(() => faire({ identites: identites({ gameId: 1 }) }), /identités du match/);
  const sansId = identites(); sansId.home = { ...sansId.home, teamId: null };
  assert.throws(() => faire({ identites: sansId, entree: { home: { id365: 1, teamId: null, nom: 'Boca Juniors' } } }), /sans identifiant FotMob/);
  assert.throws(() => faire({ identites: null, entree: { away: { teamId: 'fotmob-10076', nom: 'Boca Juniors' } } }), /même club/);
});

test('R5 — la correction de Pierre : son score et sa fin ; les buts de S1 seulement s’ils disent la même chose', () => {
  const buts = [{ type: 'goal', minute: 30, side: 'home' }, { type: 'goal', minute: 100, side: 'home' }];
  const s1 = { reason: 'afterextra', scoreFinal: { home: 2, away: 0 }, buts };
  const pareil = faire({ verdict: 'corrige', fin: s1, correction: { score: [2, 0], fin: 'afterextra' } });
  assert.deepEqual([pareil.home_goals, pareil.away_goals, pareil.meta.reason, pareil.controle, pareil.events], [2, 0, 'afterextra', 'corrige', buts]);
  const autre = faire({ verdict: 'corrige', fin: s1, correction: { score: [2, 1], fin: 'afterextra' } });
  assert.deepEqual([autre.home_goals, autre.away_goals, autre.events], [2, 1, null], 'score corrigé : les buts de S1 ne suivent pas');
  const normale = faire({ verdict: 'corrige', fin: s1, correction: { score: [1, 0], fin: null } });
  assert.deepEqual([normale.meta.reason, normale.events], [null, null]);
  const incoherente = faire({ verdict: 'corrige', fin: { ...s1, coherent: false, scoreFinal: null }, correction: { score: [1, 1], fin: 'afterpenalties' } });
  assert.deepEqual([incoherente.home_goals, incoherente.away_goals, incoherente.events], [1, 1, null], 'S1 incohérente : la correction seule');
  assert.throws(() => faire({ verdict: 'corrige' }), /sans correction/);
  assert.throws(() => faire({ correction: { score: [1, 0], fin: null } }), /correction avec le verdict/);
  assert.throws(() => faire({ verdict: 'corrige', correction: { score: [1, 0], fin: 'awarded_win' } }), /jamais écrite/);
});

test('R6 — les refus (TypeError, aucun repli) et la pureté', () => {
  for (const v of ['en-attente', 'refuse', 'deja-connue', 'a-lire', 'ecarte', undefined]) {
    assert.throws(() => rangee365({ entree: entree(), fin: fin(), meta: s2(), identites: identites(), verdict: v, maintenant: MAINTENANT }), TypeError, String(v));
  }
  assert.throws(() => faire({ fin: { coherent: false } }), /R8/);
  for (const etat of ['attribue', 'en-cours', 'reporte', 'annule', 'inconnu']) assert.throws(() => faire({ fin: { etat } }), /R8/, etat);
  for (const reason of ['awarded_win', 'postponed', 'cancelled', 'abandoned']) assert.throws(() => faire({ fin: { reason } }), /jamais écrite/, reason);
  assert.throws(() => faire({ fin: { scoreFinal: null } }), /illisible/);
  assert.throws(() => faire({ fin: { scoreFinal: { home: '3', away: 0 } } }), /illisible/);
  assert.throws(() => faire({ entree: { kickoff: null } }), /startTime/);
  assert.throws(() => faire({ entree: { gameId: 'abc' } }), /gameId/);
  assert.throws(() => faire({ entree: { date: '2026-12-03' } }), /jour 2026-12-03/);
  assert.throws(() => faire({ entree: { league: '' } }), /compétition/);
  assert.throws(() => faire({ meta: { inconnu: 'competition', leagueKey: null } }), /leagueKey/);
  assert.equal(faire({ meta: { inconnu: 'phase', round: null } }).meta.round, null, 'phase inconnue : clé par défaut, écrite');
  assert.throws(() => rangee365({ entree: entree(), fin: fin(), meta: s2(), verdict: 'espn', maintenant: 'pas une date' }), /maintenant/);
  // Pure : des entrées gelées ne lèvent pas, et rendent deux fois la même rangée.
  const args = gelee({ entree: entree(), fin: fin({ reason: 'afterextra', scoreFinal: { home: 1, away: 1 }, buts: [{ type: 'goal', minute: 5, side: 'home' }, { type: 'goal', minute: 95, side: 'away' }] }), meta: s2(), identites: identites(), verdict: 'espn', maintenant: MAINTENANT });
  assert.deepEqual(rangee365(args), rangee365(args));
  assert.equal(rangee365({ ...args, maintenant: new Date(MAINTENANT) }).updated_at, MAINTENANT);
});
