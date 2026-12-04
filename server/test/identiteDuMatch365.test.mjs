/**
 * identiteDuMatch365.test.mjs — lot C-2 du branchement sur 365Scores (conception C-E1 § 5.4, annexes G.6 et F.1 ;
 * 03/12/2026).
 * -----------------------------------------------------------------------
 * Quels clubs FotMob jouent ce match 365Scores ? La table de B d'abord (ligne nommée de Vicenza comprise), puis le
 * rapprochement par le calendrier et ses 8 conditions, toutes exigées : un témoin par condition.
 * Rouges connus, jugés en mémoire sur une copie du module privée de la ligne marquée (aucun fichier écrit) : chaque
 * condition retirée tour à tour ; le jumeau fotmob-145007 proposé ; un club non résolu qui recevrait une identité (le
 * refus retiré).
 * Aucune base : les lecteurs du magasin sont des faux, et lecteursDuMagasin365 est essayé sur une fausse connexion
 * (prepare/get) avec findTeams injecté. Aucun réseau : fetch lève.
 * -----------------------------------------------------------------------
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  identiteDuMatch365,
  c8ApresLaPorte365,
  nomFotmobActuel,
  jourUtc365,
  lecteursDuMagasin365,
  VERDICT_REFUSE,
  MOTIF_HORS_PERIMETRE,
  RAISON_HORS_PERIMETRE,
  MOTIF_COMPETITION_INCONNUE,
  IDENTITE_TABLE,
  IDENTITE_CALENDRIER,
  PORTE_ORDINAIRE,
  SQL_NOM_LE_PLUS_RECENT,
  SQL_JOUE_DANS,
  SQL_RANGEES_VOISINES
} from '../src/data/sources365/identiteDuMatch365.js';
import { clubDe365, JUMEAUX_ECARTES_365 } from '../src/data/sources365/clubs365.js';
import { COMPETITIONS_365 } from '../src/data/sources365/competitions365.js';

globalThis.fetch = async () => {
  throw new Error('identiteDuMatch365.test : aucun réseau');
};

const MODULE = new URL('../src/data/sources365/identiteDuMatch365.js', import.meta.url);
const SOURCE = fs.readFileSync(MODULE, 'utf8');

/** Une copie du module sans la ligne qui porte `repere` (exactement une), chargée en mémoire : rien n'est écrit. */
async function sansLaLigne(repere) {
  const lignes = SOURCE.split('\n');
  assert.equal(lignes.filter((l) => l.includes(repere)).length, 1, `une seule ligne porte « ${repere} »`);
  const source = lignes
    .filter((l) => !l.includes(repere))
    .join('\n')
    .replace(/(from\s+|import\()(['"])(\.{1,2}\/[^'"]+)\2/g, (_, avant, q, chemin) => `${avant}${q}${new URL(chemin, MODULE).href}${q}`)
    .replaceAll('import.meta.url', JSON.stringify(MODULE.href));
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}

const LIGUE = 'Coupe de France';
const JOUR = '2026-12-06';
const T = 'fotmob-8689'; // Lorient : 365Scores 472, dans la table de B
const U = 'fotmob-1700001'; // un club FotMob inventé, hors de la table
const U2 = 'fotmob-1700002';
const AUTRE_COMPETITION = COMPETITIONS_365.find((c) => c.league !== LIGUE && c.ids365.length).ids365[0];

/** Stade Plabennec (inconnu de B) – Lorient, Coupe de France, 06/12. */
const jeu = (sur = {}) => ({
  id: 4900001,
  competitionId: 37,
  startTime: `${JOUR}T13:00:00+00:00`,
  statusGroup: 2,
  statusText: 'Scheduled',
  shortStatusText: 'Sched.',
  homeCompetitor: { id: 990001, name: 'Stade Plabennec', longName: 'Stade Plabennec', score: -1 },
  awayCompetitor: { id: 472, name: 'Lorient', longName: 'FC Lorient', score: -1 },
  ...sur
});
const entree = (sur = {}) => ({ date: JOUR, league: LIGUE, homeName: 'Plabennec', awayName: 'Lorient', status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: 'fotmob', ...sur });
const lorientLeLendemain = (competitionId = 37) => ({
  id: 4900002,
  competitionId,
  startTime: '2026-12-07T18:00:00+00:00',
  statusGroup: 2,
  statusText: 'Scheduled',
  shortStatusText: 'Sched.',
  homeCompetitor: { id: 465, name: 'Lyon', score: -1 },
  awayCompetitor: { id: 472, name: 'Lorient', score: -1 }
});

/** Un contexte où C1 à C7 sont vraies pour jeu() ; chaque témoin n'en change qu'une pièce. Les appels sont notés. */
function contexte({ calendrier = [entree()], candidats = { Plabennec: [U] }, voisines = 0, listes = null, recents = {} } = {}) {
  const appels = { nomLePlusRecent: [], clubsDeLaCompetition: [], rangeesVoisines: [] };
  const jours = listes ?? { '2026-12-05': [], [JOUR]: [jeu()], '2026-12-07': [] };
  return {
    appels,
    lecteurs: {
      nomLePlusRecent: (id) => {
        appels.nomLePlusRecent.push(id);
        return recents[id] ?? null;
      },
      clubsDeLaCompetition: (nom, league) => {
        appels.clubsDeLaCompetition.push([nom, league]);
        return league === LIGUE ? candidats[nom] ?? [] : [];
      },
      rangeesVoisines: (q) => {
        appels.rangeesVoisines.push(q);
        return voisines;
      }
    },
    calendrierGarde: calendrier,
    matchs365DuJour: (d) => (Object.hasOwn(jours, d) ? jours[d] : null)
  };
}

/** Ce qui manque au refus attendu pour `condition` (vide = le témoin tient). */
function ecartsDuRefus(r, condition) {
  const ecarts = [];
  if (r.verdict !== VERDICT_REFUSE) ecarts.push(`verdict « ${r.verdict} »`);
  if (r.motif !== MOTIF_HORS_PERIMETRE || r.raison !== RAISON_HORS_PERIMETRE) ecarts.push(`motif « ${r.motif} »`);
  if (r.identite !== null) ecarts.push(`identité « ${r.identite} »`);
  for (const p of [r.home, r.away]) {
    if (p && p.identite !== IDENTITE_TABLE && (p.teamId !== null || p.identite !== null)) ecarts.push(`${p.cote} reçoit ${p.teamId}`);
  }
  if (!(r.rapprochement?.fautes ?? []).includes(condition)) ecarts.push(`${condition} absente des fautes`);
  return ecarts;
}

/** Un témoin par condition C1 à C7 : un match où CETTE condition seule est fausse. */
const TEMOINS = {
  C1: () => {
    const g = jeu({ awayCompetitor: { id: 990002, name: 'Guipavas', longName: 'GAS Guipavas', score: -1 } });
    const ctx = contexte({ calendrier: [entree({ awayName: 'Guipavas' })], candidats: { Plabennec: [U], Guipavas: [U2] }, listes: { '2026-12-05': [], [JOUR]: [g], '2026-12-07': [] } });
    return { game: g, ctx };
  },
  C2: () => ({ game: jeu(), ctx: contexte({ calendrier: [entree(), entree({ date: '2026-12-07' })] }) }),
  C3: () => ({ game: jeu(), ctx: contexte({ calendrier: [entree({ homeName: 'Vainqueur match 12' })], candidats: { 'Vainqueur match 12': [U] } }) }),
  C4: () => ({ game: jeu(), ctx: contexte({ candidats: { Plabennec: [U, 'fotmob-1700003'] } }) }),
  C5: () => ({ game: jeu(), ctx: contexte({ candidats: { Plabennec: [T] } }) }),
  C6: () => ({ game: jeu(), ctx: contexte({ listes: { '2026-12-05': [], [JOUR]: [jeu()], '2026-12-07': [lorientLeLendemain()] } }) }),
  C7: () => ({ game: jeu(), ctx: contexte({ voisines: 1 }) })
};

test('la table d’abord : deux clubs de B, nom FotMob = rangée la plus récente du magasin, sinon celui de B ; aucun rapprochement', () => {
  const ctx = contexte({ recents: { 'fotmob-9748': 'Olympique Lyonnais' } });
  const r = identiteDuMatch365(
    jeu({ homeCompetitor: { id: 465, name: 'Lyon', longName: 'Olympique Lyonnais', score: -1 }, awayCompetitor: { id: 469, name: 'Olympique de Marseille', score: -1 } }),
    ctx
  );
  assert.equal(r.identite, IDENTITE_TABLE);
  assert.equal(r.verdict, null);
  assert.equal(r.league, LIGUE);
  assert.equal(r.jour, JOUR);
  assert.deepEqual(r.home, { cote: 'home', id365: 465, nom365: 'Lyon', teamId: 'fotmob-9748', nomFotmob: 'Lyon', nom: 'Olympique Lyonnais', identite: IDENTITE_TABLE });
  assert.deepEqual(r.away, { cote: 'away', id365: 469, nom365: 'Olympique de Marseille', teamId: 'fotmob-8592', nomFotmob: 'Marseille', nom: 'Marseille', identite: IDENTITE_TABLE });
  assert.equal(r.rapprochement, null);
  assert.equal(r.porte, null);
  assert.deepEqual(ctx.appels.nomLePlusRecent, ['fotmob-9748', 'fotmob-8592']);
  assert.deepEqual(ctx.appels.clubsDeLaCompetition, []);
  assert.deepEqual(ctx.appels.rangeesVoisines, []);
  // L'identifiant 365Scores écrit en chiffres : le même club.
  assert.equal(identiteDuMatch365(jeu({ homeCompetitor: { id: '465', name: 'Lyon' }, awayCompetitor: { id: 469, name: 'OM' } }), contexte()).home.teamId, 'fotmob-9748');
});

test('la ligne nommée de Vicenza : 365Scores 261 → fotmob-9877 ; le jumeau fotmob-145007 n’est jamais rendu par la table', () => {
  // La compétition n'entre pas dans la lecture de la table : la Coupe de France sert ici de compétition suivie.
  const r = identiteDuMatch365(jeu({ homeCompetitor: { id: 261, name: 'Vicenza', score: -1 }, awayCompetitor: { id: 2, name: 'Reading', score: -1 } }), contexte());
  assert.equal(r.identite, IDENTITE_TABLE);
  assert.equal(r.home.teamId, 'fotmob-9877');
  assert.equal(r.home.nomFotmob, 'Vicenza');
  assert.equal(r.away.teamId, 'fotmob-9798');
  assert.ok(JUMEAUX_ECARTES_365.includes('fotmob-145007'));
  assert.notEqual(r.home.teamId, 'fotmob-145007');
});

test('compétition hors des 72 : refus « competition-inconnue » sans rien lire ; lecteurs ou contexte manquants : TypeError', () => {
  const r = identiteDuMatch365(jeu({ competitionId: 999999 }), {});
  assert.equal(r.verdict, VERDICT_REFUSE);
  assert.equal(r.motif, MOTIF_COMPETITION_INCONNUE);
  assert.equal(r.identite, null);
  assert.equal(r.league, null);
  assert.throws(() => identiteDuMatch365(jeu(), {}), TypeError);
  for (const manque of ['nomLePlusRecent', 'clubsDeLaCompetition', 'rangeesVoisines']) {
    const c = contexte();
    delete c.lecteurs[manque];
    assert.throws(() => identiteDuMatch365(jeu(), c), new RegExp(manque));
  }
  assert.throws(() => identiteDuMatch365(jeu(), { ...contexte(), calendrierGarde: null }), /calendrierGarde/);
  assert.throws(() => identiteDuMatch365(jeu(), { ...contexte(), matchs365DuJour: null }), /matchs365DuJour/);
});

test('rapprochement complet (C1 à C7 vraies) : identité « calendrier », U par findTeams restreint, M du calendrier, porte ordinaire ; rien n’est appris', () => {
  const ctx = contexte({ recents: { [U]: 'Stade Plabennec FC' } });
  const r = identiteDuMatch365(jeu(), ctx);
  assert.equal(r.verdict, null);
  assert.equal(r.identite, IDENTITE_CALENDRIER);
  assert.equal(r.porte, PORTE_ORDINAIRE);
  assert.deepEqual(r.home, { cote: 'home', id365: 990001, nom365: 'Stade Plabennec', teamId: U, nomFotmob: 'Plabennec', nom: 'Stade Plabennec FC', identite: IDENTITE_CALENDRIER });
  assert.deepEqual(r.away, { cote: 'away', id365: 472, nom365: 'Lorient', teamId: T, nomFotmob: 'Lorient', nom: 'Lorient', identite: IDENTITE_TABLE });
  assert.deepEqual(r.rapprochement.fautes, []);
  assert.equal(r.rapprochement.conditions.C8, 'a-juger-apres-la-porte');
  assert.deepEqual(r.rapprochement.inconnus, [{ cote: 'home', id365: 990001, nom365: 'Stade Plabennec', M: 'Plabennec', candidats: [U] }]);
  assert.deepEqual(ctx.appels.clubsDeLaCompetition, [['Plabennec', LIGUE]]);
  assert.deepEqual(ctx.appels.rangeesVoisines, [{ a: U, b: T, date: JOUR, league: LIGUE }]);
  // Rien d'appris : le club reste hors de la table, et sans l'entrée du calendrier le même match est refusé.
  assert.equal(clubDe365(990001), null);
  assert.deepEqual(ecartsDuRefus(identiteDuMatch365(jeu(), contexte({ calendrier: [] })), 'C2'), []);
});

for (const condition of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7']) {
  test(`${condition} : son témoin est refusé, ${condition} seule fausse ; rouge connu : la ligne « [G.6 ${condition}] » retirée donnerait une identité`, async () => {
    const { game, ctx } = TEMOINS[condition]();
    const r = identiteDuMatch365(game, ctx);
    assert.deepEqual(ecartsDuRefus(r, condition), []);
    assert.deepEqual(r.rapprochement.fautes, [condition]);
    const mutant = await sansLaLigne(`// [G.6 ${condition}]`);
    const t = TEMOINS[condition]();
    const rouge = mutant.identiteDuMatch365(t.game, t.ctx);
    assert.equal(rouge.identite, IDENTITE_CALENDRIER, `sans ${condition}, le témoin recevrait une identité`);
    assert.notDeepEqual(ecartsDuRefus(rouge, condition), []);
  });
}

test('C2 en détail : ± 1 jour, même compétition, T à la même place, statut admis (« finished » seulement au même score)', () => {
  const fautes = (calendrier, game = jeu()) => identiteDuMatch365(game, contexte({ calendrier })).rapprochement.fautes;
  assert.deepEqual(fautes([entree({ date: '2026-12-05' })]), []);
  assert.deepEqual(fautes([entree({ status: 'postponed' })]), []);
  const fini = jeu({
    statusGroup: 4,
    statusText: 'Ended',
    shortStatusText: 'Ended',
    homeCompetitor: { id: 990001, name: 'Stade Plabennec', score: 1 },
    awayCompetitor: { id: 472, name: 'Lorient', score: 2 }
  });
  assert.deepEqual(fautes([entree({ status: 'finished', homeGoals: 1, awayGoals: 2 })], fini), []);
  assert.deepEqual(fautes([entree({ status: 'finished', homeGoals: 0, awayGoals: 3 })], fini), ['C2']);
  assert.deepEqual(fautes([entree({ status: 'finished', homeGoals: 1, awayGoals: 2 })]), ['C2']);
  assert.deepEqual(fautes([entree({ status: 'cancelled' })]), ['C2']);
  for (const sansEntree of [[], [entree({ date: '2026-12-04' })], [entree({ league: 'FA Cup - England' })], [entree({ homeName: 'Lorient', awayName: 'Plabennec' })]]) {
    assert.equal(fautes(sansEntree)[0], 'C2');
  }
});

test('C4, C6 et C7 en détail : candidats lus dans la compétition, journée non lue, autre compétition sans effet, lecture illisible', () => {
  const fautes = (ctx) => identiteDuMatch365(jeu(), ctx).rapprochement.fautes;
  const aucun = contexte({ candidats: {} });
  assert.deepEqual(fautes(aucun), ['C4', 'C5', 'C7']);
  assert.deepEqual(aucun.appels.clubsDeLaCompetition, [['Plabennec', LIGUE]]);
  assert.deepEqual(aucun.appels.rangeesVoisines, []);
  assert.deepEqual(fautes(contexte({ listes: { [JOUR]: [jeu()], '2026-12-07': [] } })), ['C6']);
  assert.deepEqual(fautes(contexte({ listes: { '2026-12-05': [], [JOUR]: [jeu()], '2026-12-07': [lorientLeLendemain(AUTRE_COMPETITION)] } })), []);
  assert.deepEqual(fautes(contexte({ voisines: Number.NaN })), ['C7']);
  assert.deepEqual(fautes(contexte({ voisines: 2 })), ['C7']);
  const sansHeure = identiteDuMatch365(jeu({ startTime: '' }), contexte());
  assert.equal(sansHeure.verdict, VERDICT_REFUSE);
  assert.deepEqual(sansHeure.rapprochement.fautes.slice(0, 1), ['C2']);
});

test('C5 : le jumeau écarté fotmob-145007 proposé par findTeams est refusé ; rouge connu : sans C5, il recevrait l’identité', async () => {
  const ctx = () => contexte({ candidats: { Plabennec: ['fotmob-145007'] } });
  const r = identiteDuMatch365(jeu(), ctx());
  assert.deepEqual(ecartsDuRefus(r, 'C5'), []);
  assert.deepEqual(r.rapprochement.fautes, ['C5']);
  assert.match(r.rapprochement.conditions.C5, /jumeau/);
  // Un club déjà associé dans la table de B (Lyon, fotmob-9748) n'est pas un U non plus.
  const lyon = identiteDuMatch365(jeu(), contexte({ candidats: { Plabennec: ['fotmob-9748'] } }));
  assert.deepEqual(lyon.rapprochement.fautes, ['C5']);
  const mutant = await sansLaLigne('// [G.6 C5]');
  const rouge = mutant.identiteDuMatch365(jeu(), ctx());
  assert.equal(rouge.identite, IDENTITE_CALENDRIER);
  assert.equal(rouge.home.teamId, 'fotmob-145007');
});

test('C8 : après la porte, seuls « espn » et « non-controle » laissent écrire une identité par le calendrier ; rouge connu : la ligne « [G.6 C8] » retirée', async () => {
  const id = identiteDuMatch365(jeu(), contexte());
  assert.equal(id.identite, IDENTITE_CALENDRIER);
  for (const v of ['espn', 'non-controle']) assert.deepEqual(c8ApresLaPorte365(id, v), { exigee: true, ok: true, motif: null });
  for (const v of ['refuse', 'ecart', 'attente', 'deja-connue', null, undefined]) {
    const c = c8ApresLaPorte365(id, v);
    assert.equal(c.exigee, true);
    assert.equal(c.ok, false);
    assert.match(c.motif, /^C8 : /);
  }
  const table = identiteDuMatch365(jeu({ homeCompetitor: { id: 465, name: 'Lyon', score: -1 } }), contexte());
  assert.equal(table.identite, IDENTITE_TABLE);
  assert.deepEqual(c8ApresLaPorte365(table, 'refuse'), { exigee: false, ok: true, motif: null });
  assert.equal(c8ApresLaPorte365(identiteDuMatch365(jeu(), contexte({ calendrier: [] })), 'espn').ok, false);
  assert.equal(c8ApresLaPorte365(null, 'espn').ok, false);
  const mutant = await sansLaLigne('// [G.6 C8]');
  assert.equal(mutant.c8ApresLaPorte365(id, 'refuse').ok, true, 'sans C8, un verdict « refuse » laisserait écrire');
});

test('un club non résolu ne reçoit jamais d’identité : refus « hors périmètre (club inconnu) » ; rouge connu : le refus retiré', async () => {
  const cas = () => [
    [jeu(), contexte({ calendrier: [] })],
    [jeu(), contexte({ candidats: {} })],
    [TEMOINS.C1().game, TEMOINS.C1().ctx]
  ];
  for (const [game, ctx] of cas()) {
    const r = identiteDuMatch365(game, ctx);
    assert.equal(r.verdict, VERDICT_REFUSE);
    assert.equal(r.motif, MOTIF_HORS_PERIMETRE);
    assert.equal(r.raison, 'hors périmètre (club inconnu)');
    assert.equal(r.identite, null);
    assert.equal(r.porte, null);
    assert.equal(r.home.teamId, null);
    assert.equal(r.home.identite, null);
    assert.equal(r.home.nom, null);
  }
  // Le club connu garde sa ligne de la table, même dans un refus.
  const r = identiteDuMatch365(jeu(), contexte({ calendrier: [] }));
  assert.equal(r.away.teamId, T);
  assert.equal(r.away.identite, IDENTITE_TABLE);
  const mutant = await sansLaLigne('// [G.6 REFUS]');
  for (const [game, ctx] of cas()) {
    const rouge = mutant.identiteDuMatch365(game, ctx);
    assert.notEqual(rouge.verdict, VERDICT_REFUSE);
    assert.equal(rouge.identite, IDENTITE_CALENDRIER, 'sans le refus, un club non résolu recevrait une identité');
  }
});

test('jourUtc365 et nomFotmobActuel', () => {
  assert.equal(jourUtc365('2026-12-06T23:30:00-02:00'), '2026-12-07');
  assert.equal(jourUtc365('2026-12-06T00:30:00+01:00'), '2026-12-05');
  for (const x of ['', '   ', 'demain', null, undefined, 5]) assert.equal(jourUtc365(x), null);
  const lecteurs = { nomLePlusRecent: (id) => (id === T ? 'FC Lorient' : null) };
  assert.equal(nomFotmobActuel(T, lecteurs, 'Lorient'), 'FC Lorient');
  assert.equal(nomFotmobActuel('fotmob-1', lecteurs, 'Lorient'), 'Lorient');
  assert.equal(nomFotmobActuel('fotmob-1', lecteurs, '  '), null);
});

test('lecteursDuMagasin365 : les trois lectures sur une fausse connexion (prepare/get), findTeams injecté ; aucune base', async () => {
  await assert.rejects(lecteursDuMagasin365(null), TypeError);
  const lus = [];
  const reponses = new Map([
    [SQL_NOM_LE_PLUS_RECENT, (id) => (id === T ? { name: 'Lorient' } : undefined)],
    [SQL_JOUE_DANS, (id, league) => (id === U && league === LIGUE ? { ok: 1 } : undefined)],
    [SQL_RANGEES_VOISINES, () => ({ n: 0 })]
  ]);
  const database = {
    prepare(sql) {
      const f = reponses.get(sql);
      assert.ok(f, `requête inattendue : ${sql}`);
      return {
        get: (...args) => {
          lus.push([sql, args]);
          return f(...args);
        }
      };
    }
  };
  const findTeams = (nom, options) => {
    assert.equal(options.database, database);
    return nom === 'Plabennec' ? [{ teamId: U }, { teamId: 'fotmob-1700009' }, { teamId: 'pas-un-club' }] : [];
  };
  const l = await lecteursDuMagasin365(database, { findTeams });
  assert.equal(l.nomLePlusRecent(T), 'Lorient');
  assert.equal(l.nomLePlusRecent('fotmob-1700009'), null);
  assert.equal(l.nomLePlusRecent('Lorient'), null);
  assert.deepEqual(l.clubsDeLaCompetition('Plabennec', LIGUE), [U]);
  assert.deepEqual(l.clubsDeLaCompetition('Plabennec', 'FA Cup - England'), []);
  assert.deepEqual(l.clubsDeLaCompetition('', LIGUE), []);
  assert.equal(l.rangeesVoisines({ a: U, b: T, date: JOUR, league: LIGUE }), 0);
  assert.deepEqual(lus.at(-1), [SQL_RANGEES_VOISINES, [U, T, '2026-12-05', '2026-12-07']]);
  assert.ok(Number.isNaN(l.rangeesVoisines({ a: U, b: T, date: 'demain' })));
  // Les lecteurs branchés sur le rapprochement : le même verdict qu'avec les faux lecteurs.
  const listes = { '2026-12-05': [], [JOUR]: [jeu()], '2026-12-07': [] };
  const r = identiteDuMatch365(jeu(), { lecteurs: l, calendrierGarde: [entree()], matchs365DuJour: (d) => listes[d] ?? null });
  assert.equal(r.identite, IDENTITE_CALENDRIER);
  assert.equal(r.home.teamId, U);
});
