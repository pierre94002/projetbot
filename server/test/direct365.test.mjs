/**
 * direct365.test.mjs — le Direct lu chez 365Scores (étape F, volet Direct, phase 1 ; conception « F-direct v2 » du
 * 30/12/2026 ; corrections D1, D2, D3, D5, D8 à D13 du 30/12/2026).
 * -----------------------------------------------------------------------
 * Essais sur données FABRIQUÉES (petites réponses aux formes des sondes du 29/12, jamais les sondes elles-mêmes) :
 *  - direct365.js (pur) : identifiants, statut, rangée de liste aux formes de lireListeDuJour, détail aux formes de
 *    fetchLiveDetail (clés de STATS_DU_DIRECT), valeurs de statistiques, temps additionnel (D3), tirs au but (D5), camps
 *    inversés (D8), jours et adresse de la liste légère (D2), adresse des statistiques (D1) ;
 *  - lecteurDuDirect365.js : une lecture par tour datée à sa fin (D9), filtre par jour UTC, plafond, réserve, client
 *    fermé avec ou sans heure, pannes de suite (D10), économie à 80 %, statistiques par client.cotes (D1), repli de fin
 *    borné (D11), drapeau « déjà rendu en cours » (D12), réponses sans « games » (D13), chargement au premier besoin.
 * ISOLEMENT : aucun réseau (fetch coupé), aucune base, aucun fichier écrit, aucun serveur. Un faux client compte ses
 * appels ; une fausse identité remplace identiteDuMatch365. scores365Odds.js, client365.js et liveWatch.js sont LUS COMME
 * DES FICHIERS, jamais importés ; matchStatsDb.js, fotMobProvider.js et enregistreurs/communs.js non plus.
 * Lancer : cd server && node --test --test-reporter=spec test/direct365.test.mjs
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  idDuDirect365,
  gameIdDuDirect365,
  statutDuDirect365,
  ligneDuDirect365,
  detailDuDirect365,
  valeurDeStatistique365,
  joursDeLaListe365,
  adresseDeLaListe365,
  adresseDesStatistiques365,
  ETATS_DU_DIRECT_365,
  STATISTIQUES_DU_DIRECT_365
} from '../src/data/sources365/direct365.js';
import { creerLecteurDuDirect365, ErreurDuDirect365, NATURES_DU_DIRECT_365, REGLAGES_DU_DIRECT_365 } from '../src/data/sources365/lecteurDuDirect365.js';
import { competitionDe365 } from '../src/data/sources365/competitions365.js';
import { meta365 } from '../src/data/sources365/meta365.js';
import { phaseDuReleve, etatDuMatch } from '../src/data/direct/etatDuDirect.js';
import { suivre } from '../src/data/direct/memoireDuDirect.js';
import { lireLibelle } from '../src/data/direct/libelleDuDirect.js'; // 3e relecture du 30/12/2026 (constat 2) : la copie de la classe « prolongation »
import { SCORE90_ECART_MAX_MS } from '../src/data/direct/reglagesDirect.js';

// Aucun réseau : une requête qui partirait ferait échouer l'essai.
globalThis.fetch = async () => {
  throw new Error('direct365.test : aucun réseau');
};

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(ICI, '../src');
const lireTexte = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const MIN = 60_000;

// ------------------------------------------------------------------ données fabriquées

const COMPETITION = 73; // une des 72 compétitions (competitionDe365)
const LIGUE = competitionDe365(COMPETITION)?.league ?? null;
const HORS_COMPETITION = 987654;
const CLUB_A = 9101;
const CLUB_B = 9102;
const T0 = Date.parse('2026-12-29T21:30:00Z');
/** Une heure de la nuit (avant 06:00 UTC) : la liste couvre la veille et le jour. */
const T_NUIT = Date.parse('2026-12-30T00:30:00Z');

/** Un match de liste 365Scores fabriqué (mêmes champs que la liste légère, valeurs inventées). */
function jeu(sur = {}) {
  const { home = {}, away = {}, ...reste } = sur;
  return {
    id: 4000001,
    competitionId: COMPETITION,
    competitionDisplayName: 'Ligue fabriquée',
    startTime: '2026-12-29T20:45:00+00:00',
    statusGroup: 3,
    statusText: '2nd Half',
    shortStatusText: '2nd Half',
    justEnded: false,
    gameTime: 82,
    gameTimeDisplay: "82'",
    isHomeAwayInverted: false,
    homeCompetitor: { id: CLUB_A, name: 'Club Alpha 365', score: 2, ...home },
    awayCompetitor: { id: CLUB_B, name: 'Club Beta 365', score: 1, ...away },
    roundNum: 16,
    ...reste
  };
}
const st = (statusGroup, statusText, shortStatusText = statusText) => ({ statusGroup, statusText, shortStatusText });
const ligne = (sur = {}, options = {}) => ligneDuDirect365(jeu(sur), options);
const FINI = { ...st(4, 'Ended'), gameTime: 90, gameTimeDisplay: '' };
const EN_JEU_90 = { ...st(3, '2nd Half'), gameTime: 90, gameTimeDisplay: "90'" };

const stat = (id, competitorId, value) => ({ id, name: `stat ${id}`, competitorId, isMajor: true, value });
/** Une réponse de game/stats/?games= fabriquée. */
function reponseStats(sur = {}, lignes = null) {
  return {
    ttl: 10,
    statistics: lignes ?? [
      stat(2, CLUB_A, '0'),
      stat(2, CLUB_B, '1'),
      stat(76, CLUB_A, '2.59'),
      stat(76, CLUB_B, '0.41'),
      stat(10, CLUB_A, '41%'),
      stat(10, CLUB_B, '59%'),
      stat(3, CLUB_A, '14'),
      stat(3, CLUB_B, '6'),
      stat(8, CLUB_A, '7'),
      stat(8, CLUB_B, '3'),
      stat(1, CLUB_A, '2'),
      stat(1, CLUB_B, '3'),
      stat(999, CLUB_A, '12')
    ],
    games: [jeu(sur)]
  };
}

/** Une erreur aux champs d'Erreur365 (client365.js, non importé ici). */
class FausseErreur365 extends Error {
  constructor(nature, { requetes = 1, statut = null } = {}) {
    super(`faux refus ${nature}`);
    this.nature = nature;
    this.sansRequete = ['hors-archive', 'budget', 'ferme', 'parametre'].includes(nature);
    this.requetes = this.sansRequete ? 0 : requetes;
    this.statut = statut;
  }
}

const RE_STATS = /\/game\/stats\/\?.*[?&]games=(\d+)$/;

/**
 * Le faux client : il compte ses appels et ne parle à personne. cotes() reçoit les DEUX lectures du Direct : une adresse
 * de statistiques (game/stats/?games=) va à `stats`, toute autre à `liste`. Compteurs : `cotes` (les listes),
 * `statistiques` (les gameIds des statistiques lues par cotes), `toutes` (chaque appel de cotes, avec ses options),
 * `methodeStatistiques` (la méthode client.statistiques, qui ne doit JAMAIS servir : D1), `rouvrir` (jamais : D10).
 */
function fauxClient({ liste = () => ({ games: [] }), stats = (gameId) => reponseStats({ id: gameId }), restant = 5_000, ferme = null, pannes = 0 } = {}) {
  const appels = { etat: 0, cotes: [], statistiques: [], toutes: [], methodeStatistiques: 0, rouvrir: 0 };
  const client = {
    restant,
    ferme,
    pannes,
    etat() {
      appels.etat++;
      return { etat: client.ferme ? 'ferme' : 'ouvert', ferme: client.ferme, restantDuJour: client.restant, requetesDuJour: 0, budgetParJour: 7_000, erreursDeSuite: client.pannes, pannesDeSuite: client.pannes };
    },
    async cotes(url, options) {
      appels.toutes.push({ url, options });
      const m = typeof url === 'string' ? url.match(RE_STATS) : null;
      if (m) {
        const gameId = Number(m[1]);
        appels.statistiques.push(gameId);
        return { url, requetes: 1, donnees: await stats(gameId, appels.statistiques.length) };
      }
      appels.cotes.push({ url, options });
      return { url, requetes: 1, donnees: await liste(url, appels.cotes.length) };
    },
    async statistiques(gameId) {
      appels.methodeStatistiques++;
      return { gameId, url: 'faux', requetes: 1, donnees: await stats(gameId, appels.statistiques.length + 1) };
    },
    rouvrir() {
      appels.rouvrir++;
      return null;
    }
  };
  return { client, appels };
}

/** La fausse identité : le club à domicile reconnu, l'autre non. */
function fausseIdentite() {
  const appels = [];
  const identite = (game, ctx) => {
    appels.push({ id: game.id, ctx });
    return { home: { teamId: 'fotmob-101', nom: 'Alpha FC', nomFotmob: 'Alpha FC' }, away: { teamId: null, nom: null, nomFotmob: null } };
  };
  return { identite, appels };
}

/** Un lecteur sur faux client, fausse identité, fausse clé de ligue et horloge à la main. */
function lecteurDeTest({ client, horloge, identite = fausseIdentite().identite, ...sur }) {
  return creerLecteurDuDirect365({ client, identite, meta: (g, ligue) => ({ leagueKey: `PRT|${ligue}` }), maintenant: () => horloge.t, ...sur });
}

/** Un banc d'essai : lecteur, faux client, horloge ; `lire(minutes)` lit la liste à T0 + minutes. */
function banc({ liste, stats, client: surClient = {}, ...sur } = {}) {
  const horloge = { t: T0 };
  const f = fauxClient({ liste, stats, ...surClient });
  const L = lecteurDeTest({ client: f.client, horloge, ...sur });
  const lire = async (minutes, date = '2026-12-29') => {
    horloge.t = T0 + minutes * MIN;
    return L.lireListe(date);
  };
  return { L, f, horloge, lire };
}

const rejetDe = (nature, sansRequete = true) => (e) => {
  assert.ok(e instanceof ErreurDuDirect365, `attendu ErreurDuDirect365, reçu ${e?.name} ${e?.message}`);
  assert.equal(e.nature, nature);
  assert.equal(e.sansRequete, sansRequete);
  return true;
};

// ------------------------------------------------------------------ préconditions

test('préconditions : la compétition 73 est suivie, 987654 ne l’est pas', () => {
  assert.equal(typeof LIGUE, 'string');
  assert.equal(competitionDe365(HORS_COMPETITION), null);
});

// ------------------------------------------------------------------ identifiants

describe('identifiants du Direct 365', () => {
  test('aller-retour : 4757247 ↔ « 3650004757247 » (13 chiffres, passe /^\\d+$/ et ≠ « 0 »)', () => {
    assert.equal(idDuDirect365(4757247), '3650004757247');
    assert.equal(idDuDirect365('4757247'), '3650004757247');
    assert.equal(gameIdDuDirect365('3650004757247'), 4757247);
    assert.equal(gameIdDuDirect365(3650004757247), 4757247);
    for (const n of [1, 42, 4757247, 4999999, 9_999_999_999]) {
      const id = idDuDirect365(n);
      assert.equal(id.length, 13);
      assert.match(id, /^\d+$/);
      assert.notEqual(id, '0');
      assert.equal(gameIdDuDirect365(id), n);
    }
  });

  test('refus : non entier, ≤ 0, plus de 10 chiffres, texte → null', () => {
    for (const v of [0, -1, 1.5, Number.NaN, Infinity, '12a', '', ' ', '0123', '-5', null, undefined, {}, [], 10_000_000_000, '10000000000', 12n]) {
      assert.equal(idDuDirect365(v), null, `idDuDirect365(${String(v)})`);
    }
  });

  test('inverse : un id FotMob, un texte ou un « 365 » mal formé → null', () => {
    for (const v of ['4757247', 4757247, '365475724', '36500047572470', '3650000000000', '3660004757247', 'abc', '', null, undefined, 3.5]) {
      assert.equal(gameIdDuDirect365(v), null, `gameIdDuDirect365(${String(v)})`);
    }
  });
});

// ------------------------------------------------------------------ statut et rangée

describe('la rangée de liste (formes de lireListeDuJour)', () => {
  const CHAMPS_FOTMOB = [
    'matchId', 'leagueKey', 'leagueId', 'date', 'homeName', 'awayName', 'homeId', 'awayId', 'homeGoals', 'awayGoals',
    'finished', 'cancelled', 'awarded', 'reason', 'played', 'kickoff', 'started',
    'liveMinute', 'liveAddedTime', 'liveLabel', 'liveMaxTime', 'halfTime', 'homeRedCards', 'awayRedCards'
  ];

  test('les champs de lireListeDuJour (fotMobProvider.js:762-791), ni plus ni moins', () => {
    assert.deepEqual(Object.keys(ligne()).sort(), [...CHAMPS_FOTMOB].sort());
    assert.deepEqual(Object.keys(ligne(st(4, 'Ended'))).sort(), [...CHAMPS_FOTMOB].sort());
    assert.deepEqual(Object.keys(ligne(st(3, 'Penalties', 'Pen.'))).sort(), [...CHAMPS_FOTMOB].sort());
  });

  test('1st Half / Halftime / 2nd Half : durée max 45 / null / 90, libellé, mi-temps', () => {
    const p = ligne({ ...st(3, '1st Half'), gameTime: 30, gameTimeDisplay: "30'" });
    assert.equal(p.liveMinute, 30);
    assert.equal(p.liveLabel, "30'");
    assert.equal(p.liveMaxTime, 45);
    assert.equal(p.halfTime, false);
    const m = ligne({ ...st(3, 'Halftime'), gameTime: 45, gameTimeDisplay: 'HT' });
    assert.equal(m.liveLabel, 'HT');
    assert.equal(m.halfTime, true);
    assert.equal(m.liveMaxTime, null);
    const s = ligne({ ...st(3, '2nd Half'), gameTime: 82, gameTimeDisplay: "82'" });
    assert.equal(s.liveMinute, 82);
    assert.equal(s.liveLabel, "82'");
    assert.equal(s.liveMaxTime, 90);
    for (const r of [p, m, s]) {
      assert.equal(r.started, true);
      assert.equal(r.finished, false);
      assert.equal(r.cancelled, false);
      assert.equal(r.played, false);
      assert.equal(r.liveAddedTime, null);
    }
    assert.equal(phaseDuReleve({ liste: p }).phase, 'jeu');
    assert.equal(phaseDuReleve({ liste: m }).phase, 'mi-temps');
    assert.equal(phaseDuReleve({ liste: s }).phase, 'jeu');
    assert.equal(phaseDuReleve({ liste: s }).minute, 82);
  });

  test('gameTime fait foi sur gameTimeDisplay (55 contre « 54\' ») ; minute illisible → null', () => {
    const r = ligne({ ...st(3, '2nd Half'), gameTime: 55, gameTimeDisplay: "54'" });
    assert.equal(r.liveMinute, 55);
    assert.equal(r.liveLabel, "55'");
    for (const g of [-1, '', 'abc', null, undefined, 12.5, 999]) {
      for (const affiche of ["60'", "90+2'"]) {
        const x = ligne({ ...st(3, '2nd Half'), gameTime: g, gameTimeDisplay: affiche });
        assert.equal(x.liveMinute, null, `gameTime ${String(g)} ${affiche}`);
        assert.equal(x.liveLabel, null, `gameTime ${String(g)} ${affiche}`);
        assert.notEqual(phaseDuReleve({ liste: x }).phase, 'jeu');
      }
    }
  });

  test('Just Ended, Ended, After ET, After Penalties (groupe 4) : fini, sans champs du direct', () => {
    for (const [texte, court] of [['Just Ended', 'Just Ended'], ['Ended', 'Ended'], ['After ET', 'After ET'], ['After ET', 'AET'], ['After Penalties', 'After Penalties'], ['After Penalties', 'Pen.']]) {
      const r = ligne({ ...st(4, texte, court), gameTime: 90, gameTimeDisplay: '' });
      assert.ok(r, `${texte}/${court}`);
      assert.equal(r.finished, true);
      assert.equal(r.started, true);
      assert.equal(r.cancelled, false);
      assert.equal(r.played, true);
      assert.equal(r.reason, court);
      assert.equal(r.liveMinute, null);
      assert.equal(r.liveLabel, null);
      assert.equal(r.halfTime, false);
      assert.equal(phaseDuReleve({ liste: r }).phase, 'termine');
    }
  });

  test('Postponed, Cancelled, Abandoned, Suspended, Awarded : annulés ou arrêtés, jamais joués', () => {
    const cas = [
      [st(4, 'Postponed', 'Post.'), { started: false, finished: false, cancelled: true, awarded: false, played: false }, 'arrete'],
      [st(2, 'Postponed', 'Post.'), { started: false, finished: false, cancelled: true, awarded: false, played: false }, 'arrete'],
      [st(4, 'Cancelled', 'Canc.'), { started: false, finished: false, cancelled: true, awarded: false, played: false }, 'arrete'],
      [st(4, 'Abandoned'), { started: true, finished: true, cancelled: true, awarded: false, played: false }, 'arrete'],
      [st(4, 'Suspended'), { started: true, finished: false, cancelled: true, awarded: false, played: false }, 'arrete'],
      [st(4, 'Awarded'), { started: false, finished: true, cancelled: false, awarded: true, played: true }, 'attribue']
    ];
    for (const [s, attendu, phase] of cas) {
      const r = ligne(s);
      assert.ok(r, s.statusText);
      for (const [k, v] of Object.entries(attendu)) assert.equal(r[k], v, `${s.statusText} ${k}`);
      assert.equal(r.liveMinute, null);
      assert.equal(phaseDuReleve({ liste: r }).phase, phase, s.statusText);
    }
  });

  test('« Suspended » publié en cours (groupe 3) reste en cours, libellé tel quel (interrompu), sans fausse minute', () => {
    const r = ligne({ ...st(3, 'Suspended'), gameTime: 70 });
    assert.equal(r.started, true);
    assert.equal(r.finished, false);
    assert.equal(r.cancelled, false);
    assert.equal(r.liveLabel, 'Suspended');
    assert.equal(r.liveMinute, null);
    assert.equal(phaseDuReleve({ liste: r }).phase, 'interrompu');
  });

  test('statut EN COURS inconnu (prolongation, phase inconnue) : durée max null, libellé court tel quel, aucune minute ; 3e relecture du 30/12 (constat 2) : « ET » au-delà de la 90e → la minute, durée max 120', () => {
    const r = ligne({ ...st(3, 'Extra Time 1', 'ET'), gameTime: 90, gameTimeDisplay: "90'" });
    assert.equal(r.started, true);
    assert.equal(r.finished, false);
    assert.equal(r.liveMaxTime, null);
    assert.equal(r.liveLabel, 'ET');
    assert.equal(r.liveMinute, null);
    assert.equal(phaseDuReleve({ liste: r }).phase, 'prolongation');
    // 3e relecture du 30/12/2026 (constat 2) : la même prolongation à la 95e se JOUE — la minute, durée max 120, aucun
    // libellé ni pause ni rouges ; phase « prolongation » (durée max > 90), aucun calcul.
    const j = ligne({ ...st(3, 'Extra Time 1', 'ET'), gameTime: 95, gameTimeDisplay: "95'", addedTime: 2 });
    assert.deepEqual([j.started, j.finished, j.liveMinute, j.liveAddedTime, j.liveLabel, j.liveMaxTime, j.halfTime, j.homeRedCards, j.awayRedCards], [true, false, 95, null, null, 120, false, null, null]);
    assert.equal(phaseDuReleve({ liste: j }).phase, 'prolongation');
    const x = ligne({ ...st(3, 'Phase inconnue', 'PI'), gameTime: 30, gameTimeDisplay: "30'" });
    assert.equal(x.liveMinute, null);
    assert.equal(x.liveMaxTime, null);
    assert.equal(x.liveLabel, 'PI');
    const ph = phaseDuReleve({ liste: x });
    assert.equal(ph.phase, 'libelle-inconnu');
    assert.equal(ph.minute, null);
  });

  test('jamais une fausse fin : libellé et groupe en désaccord, groupe inconnu → statut illisible, aucune rangée', () => {
    const cas = [st(4, '2nd Half'), st(4, '1st Half'), st(3, 'Ended'), st(2, 'Ended'), st(3, 'Just Ended'), st(4, 'Ended', 'HT'), st(4, 'Fin bizarre'), st(null, 'Ended'), st(7, 'Ended'), st('x', '2nd Half'), st(2, '2nd Half'), st(3, 'After Penalties', 'Pen.'), st(4, 'Penalties', 'Pen.')];
    for (const s of cas) {
      const statut = statutDuDirect365(jeu(s));
      assert.equal(statut.lisible, false, JSON.stringify(s));
      assert.equal(statut.finished, null);
      assert.equal(statut.enCours, false);
      assert.equal(ligne(s), null, JSON.stringify(s));
    }
    // témoin : le même « Ended » en groupe 4 est bien une fin
    assert.equal(ligne(st(4, 'Ended')).finished, true);
  });

  test('avant le coup d’envoi (groupe 2) : pas commencé, aucun champ du direct', () => {
    const r = ligne({ ...st(2, 'Scheduled', ''), gameTime: -1, gameTimeDisplay: '' });
    assert.equal(r.started, false);
    assert.equal(r.finished, false);
    assert.equal(r.cancelled, false);
    assert.equal(r.liveMinute, null);
    assert.equal(r.liveLabel, null);
  });

  test('rouges : null dans la liste, même si le match porte un champ ressemblant', () => {
    for (const s of [st(3, '1st Half'), st(3, 'Halftime'), st(3, '2nd Half'), st(3, 'Extra Time 1', 'ET'), st(4, 'Ended')]) {
      const r = ligne({ ...s, home: { redCards: 1 }, away: { redCards: 0 }, redCards: { home: 1, away: 0 } });
      assert.equal(r.homeRedCards, null, s.statusText);
      assert.equal(r.awayRedCards, null, s.statusText);
    }
  });

  test('identité, score, coup d’envoi et jour UTC (piège du fuseau +13:00)', () => {
    const r = ligne(
      { startTime: '2026-12-30T00:30:00+13:00', home: { score: 3 }, away: { score: -1 } },
      { leagueKey: 'PRT|Liga', home: { teamId: 'fotmob-101', nom: 'Alpha FC' }, away: { teamId: null, nom: null } }
    );
    assert.equal(r.matchId, '3650004000001');
    assert.equal(r.leagueKey, 'PRT|Liga');
    assert.equal(r.leagueId, COMPETITION);
    assert.equal(r.homeId, 'fotmob-101');
    assert.equal(r.homeName, 'Alpha FC');
    assert.equal(r.awayId, null);
    assert.equal(r.awayName, 'Club Beta 365');
    assert.equal(r.homeGoals, 3);
    assert.equal(r.awayGoals, null);
    assert.equal(r.kickoff, '2026-12-29T11:30:00.000Z');
    assert.equal(r.date, '2026-12-29');
    assert.equal(ligne({ id: 0 }), null);
    assert.equal(ligne({ home: {} }, { home: { teamId: 'pas-fotmob' } }).homeId, null);
  });

  test('l’objet reçu n’est pas modifié', () => {
    const g = jeu();
    const avant = JSON.stringify(g);
    ligneDuDirect365(g, { home: { teamId: 'fotmob-1' } });
    detailDuDirect365({ games: [g], statistics: [] });
    assert.equal(JSON.stringify(g), avant);
  });
});

// ------------------------------------------------------------------ D3 : le temps additionnel

describe('le temps additionnel (D3)', () => {
  test("« 90+x' » et « 45+x' » : gameTime plafonné (90, 45) ou non (92, 47) → libellé tel quel, créneau 91 / 45, ajout x, même sans durée max", () => {
    const cas = [
      ['2nd Half', 90, "90+2'", 91, 2],
      ['2nd Half', 92, "90+2'", 91, 2],
      ['2nd Half', 90, "90+11'", 91, 11],
      ['1st Half', 45, "45+2'", 45, 2],
      ['1st Half', 47, "45+2'", 45, 2]
    ];
    for (const [periode, g, affiche, creneau, ajout] of cas) {
      const r = ligne({ ...st(3, periode), gameTime: g, gameTimeDisplay: affiche });
      assert.equal(r.liveMinute, g, affiche);
      assert.equal(r.liveLabel, affiche, `${periode} ${g} ${affiche}`);
      for (const liste of [r, { ...r, liveMaxTime: null }]) {
        const ph = phaseDuReleve({ liste });
        assert.equal(ph.phase, 'jeu', `${g} ${affiche}`);
        assert.equal(ph.creneau, creneau, `${g} ${affiche}`);
        assert.equal(ph.ajout, ajout, `${g} ${affiche}`);
      }
    }
    // Relecture du 30/12/2026 (retenu 1) : au-delà de la 90e SANS la forme « 90+x' » (92 / « 92' »), la minute est
    // INCONNUE : une prolongation publiée en « 2nd Half » ne se lit jamais comme du temps additionnel.
    const p = ligne({ ...st(3, '2nd Half'), gameTime: 92, gameTimeDisplay: "92'" });
    assert.deepEqual([p.liveLabel, p.liveMinute, p.liveAddedTime, p.liveMaxTime, p.halfTime], [null, null, null, 90, false]);
    assert.deepEqual([phaseDuReleve({ liste: p }).phase, phaseDuReleve({ liste: p }).raison], ['minute-inconnue', 'sans-minute']);
  });

  test("addedTime (annoncé) → liveAddedTime s'il est un entier > 0 ; le libellé fait foi pour l'ajout joué (« 90+1' », 4 annoncées → ajout 1)", () => {
    const r = ligne({ ...st(3, '2nd Half'), gameTime: 90, gameTimeDisplay: "90+1'", addedTime: 4 });
    assert.equal(r.liveAddedTime, 4);
    const ph = phaseDuReleve({ liste: r });
    assert.equal(ph.creneau, 91);
    assert.equal(ph.ajout, 1);
    assert.equal(ligne({ ...st(3, '1st Half'), gameTime: 45, gameTimeDisplay: "45+1'", addedTime: '3' }).liveAddedTime, 3);
    for (const v of [0, -1, null, undefined, 'x', 2.5, '']) {
      assert.equal(ligne({ ...st(3, '2nd Half'), gameTime: 90, gameTimeDisplay: "90+1'", addedTime: v }).liveAddedTime, null, `addedTime ${String(v)}`);
    }
    // Hors 1re et 2e mi-temps : jamais d'ajout.
    assert.equal(ligne({ ...st(3, 'Halftime'), gameTime: 45, gameTimeDisplay: 'HT', addedTime: 3 }).liveAddedTime, null);
    assert.equal(ligne({ ...st(4, 'Ended'), gameTime: 90, gameTimeDisplay: '', addedTime: 3 }).liveAddedTime, null);
  });

  test("formes refusées (autre mi-temps, sans apostrophe, x = 0, apostrophe courbe, espaces, gameTime en dessous, 105+x') : gameTime dans la durée max → `${gameTime}'` ; au-delà → minute inconnue (relecture du 30/12, retenu 1)", () => {
    const courbe = String.fromCharCode(0x2019);
    // gameTime au plus la durée max de la période : la minute pleine, comme avant.
    const dedans = [
      ['2nd Half', 90, "90+0'"],
      ['2nd Half', 80, "90+2'"],
      ['1st Half', 44, "45+2'"]
    ];
    for (const [periode, g, affiche] of dedans) {
      const r = ligne({ ...st(3, periode), gameTime: g, gameTimeDisplay: affiche });
      assert.equal(r.liveLabel, `${g}'`, `${periode} ${g} ${String(affiche)}`);
      assert.equal(r.liveMinute, g, `${periode} ${g} ${String(affiche)}`);
    }
    // gameTime au-delà de la durée max, sans la forme EXACTE « 45+x' » / « 90+x' » : ni minute ni libellé (jamais
    // « 46' », « 91' » ni « 106' », que la mémoire placerait en temps additionnel).
    const audela = [
      ['1st Half', 46, "90+1'"],
      ['2nd Half', 91, "45+1'"],
      ['2nd Half', 91, '90+1'],
      ['2nd Half', 91, `90+1${courbe}`],
      ['2nd Half', 91, " 90+1'"],
      ['2nd Half', 91, "90 +1'"],
      ['2nd Half', 106, "105+1'"],
      ['2nd Half', 91, "90+100'"],
      ['2nd Half', 91, 91]
    ];
    for (const [periode, g, affiche] of audela) {
      const r = ligne({ ...st(3, periode), gameTime: g, gameTimeDisplay: affiche });
      assert.deepEqual([r.liveLabel, r.liveMinute, r.liveAddedTime, r.halfTime], [null, null, null, false], `${periode} ${g} ${String(affiche)}`);
      assert.equal(phaseDuReleve({ liste: r }).phase, 'minute-inconnue', `${periode} ${g} ${String(affiche)}`);
    }
  });

  test("relecture du 30/12 (retenu 1, bloquant) — la PROLONGATION jamais lue comme du temps additionnel : « 2nd Half » + gameTime 105 + « 105' » → minute inconnue, aucun pourcentage (liste et détail) ; « 90+5' » reste du temps additionnel (témoin)", () => {
    for (const [g, affiche] of [[105, "105'"], [95, "95'"], [120, "120'"], [105, ''], [105, null], [105, undefined]]) {
      const r = ligne({ ...st(3, '2nd Half'), gameTime: g, gameTimeDisplay: affiche, addedTime: 4 });
      assert.ok(r, `${g} ${String(affiche)}`);
      assert.deepEqual([r.started, r.finished, r.liveMinute, r.liveLabel, r.liveAddedTime, r.liveMaxTime, r.halfTime], [true, false, null, null, null, 90, false], `${g} ${String(affiche)}`);
      const ph = phaseDuReleve({ liste: r });
      assert.deepEqual([ph.phase, ph.creneau], ['minute-inconnue', null], `${g} ${String(affiche)}`);
      const d = detailDuDirect365(reponseStats({ ...st(3, '2nd Half'), gameTime: g, gameTimeDisplay: affiche }), { matchId: '3650004000001', homeId365: CLUB_A, awayId365: CLUB_B });
      assert.deepEqual([d.liveMinute, d.liveLabel, d.halfTime], [null, null, false], `détail ${g} ${String(affiche)}`);
      // Le score reste (la minute seule est inconnue).
      assert.deepEqual([r.homeGoals, r.awayGoals], [2, 1]);
    }
    // Témoins : « 90+5' » (95) est du temps additionnel, créneau 91, ajout 5 ; « 1st Half » + 47 + « 45+2' » aussi.
    const t = ligne({ ...st(3, '2nd Half'), gameTime: 95, gameTimeDisplay: "90+5'" });
    assert.deepEqual([t.liveMinute, t.liveLabel], [95, "90+5'"]);
    assert.deepEqual([phaseDuReleve({ liste: t }).phase, phaseDuReleve({ liste: t }).creneau, phaseDuReleve({ liste: t }).ajout], ['jeu', 91, 5]);
    assert.deepEqual([ligne({ ...st(3, '1st Half'), gameTime: 47, gameTimeDisplay: "45+2'" }).liveLabel, ligne({ ...st(3, '2nd Half'), gameTime: 88, gameTimeDisplay: "88'" }).liveLabel], ["45+2'", "88'"]);
  });

  test("relecture du 30/12 (retenu 1, bloquant) — la pause de la PROLONGATION jamais lue comme la mi-temps : « Halftime » + gameTime 105 → ni « HT » ni halfTime, minute inconnue ; témoins : « Halftime » + 45, + 60 ou sans gameTime → « HT »", () => {
    for (const g of [61, 105, 106, 120]) {
      const r = ligne({ ...st(3, 'Halftime'), gameTime: g, gameTimeDisplay: 'HT' });
      assert.ok(r, String(g));
      assert.deepEqual([r.started, r.finished, r.liveLabel, r.halfTime, r.liveMinute, r.liveMaxTime], [true, false, null, false, null, null], String(g));
      assert.equal(phaseDuReleve({ liste: r }).phase, 'minute-inconnue', String(g));
      const d = detailDuDirect365(reponseStats({ ...st(3, 'Halftime'), gameTime: g, gameTimeDisplay: 'HT' }), { matchId: '3650004000001', homeId365: CLUB_A, awayId365: CLUB_B });
      assert.deepEqual([d.liveLabel, d.halfTime], [null, false], `détail ${g}`);
    }
    for (const g of [45, 46, 60, null, undefined]) {
      const r = ligne({ ...st(3, 'Halftime'), gameTime: g, gameTimeDisplay: 'HT' });
      assert.deepEqual([r.liveLabel, r.halfTime], ['HT', true], String(g));
      assert.equal(phaseDuReleve({ liste: r }).phase, 'mi-temps', String(g));
    }
  });

  test("minute figée : 6 relevés d'une minute dans le temps additionnel, gameTime plafonné à 90 → jamais figée ; témoin : le libellé « 90' » se fige", () => {
    const releves = (libelle) => {
      let memoire = null;
      let derniere = null;
      for (let i = 1; i <= 6; i++) {
        const r = ligne({ ...st(3, '2nd Half'), gameTime: 90, gameTimeDisplay: `90+${i}'`, addedTime: 6 });
        derniere = libelle ? { ...r, liveLabel: libelle } : r;
        memoire = suivre(memoire, { liste: derniere, maintenant: T0 + i * MIN });
      }
      return etatDuMatch({ match: { liste: derniere, memoire }, maintenant: T0 + 6 * MIN });
    };
    const e = releves(null);
    assert.equal(e.phase, 'jeu');
    assert.equal(e.releve.fige, false);
    assert.equal(e.minute.creneau, 91);
    assert.equal(e.minute.ajout, 6);
    assert.equal(e.calculable, true);
    const temoin = releves("90'");
    assert.equal(temoin.phase, 'jeu');
    assert.equal(temoin.releve.fige, true);
  });
});

// ------------------------------------------------------------------ D5 : les tirs au but

describe('les tirs au but (D5)', () => {
  test('une fin « After Penalties » (« Pen. », « After Pen. », libellé court seul) : score null ; « After ET » et « Ended » gardent le leur', () => {
    const tab = [st(4, 'After Penalties', 'Pen.'), st(4, 'After Penalties', 'After Pen.'), st(4, 'After Penalties'), { statusGroup: 4, statusText: null, shortStatusText: 'Pen.' }];
    for (const s of tab) {
      const r = ligne({ ...s, gameTime: 120, gameTimeDisplay: '', home: { score: 5 }, away: { score: 4 } });
      assert.ok(r, JSON.stringify(s));
      assert.equal(r.finished, true);
      assert.equal(r.played, true);
      assert.equal(r.homeGoals, null, JSON.stringify(s));
      assert.equal(r.awayGoals, null, JSON.stringify(s));
      assert.equal(statutDuDirect365(jeu(s)).tirsAuBut, true);
      const d = detailDuDirect365(reponseStats({ ...s, home: { score: 5 }, away: { score: 4 } }), { matchId: '3650004000001' });
      assert.equal(d.finished, true);
      assert.equal(d.homeGoals, null);
      assert.equal(d.awayGoals, null);
    }
    for (const s of [st(4, 'After ET', 'AET'), st(4, 'Ended'), st(4, 'Just Ended')]) {
      const r = ligne({ ...s, home: { score: 3 }, away: { score: 1 } });
      assert.equal(r.homeGoals, 3, s.statusText);
      assert.equal(r.awayGoals, 1, s.statusText);
      assert.equal(statutDuDirect365(jeu(s)).tirsAuBut, false);
      assert.equal(detailDuDirect365(reponseStats({ ...s, home: { score: 3 } }), { matchId: '3650004000001' }).homeGoals, 3);
    }
  });

  test('les tirs au but EN COURS (groupe 3) : état « tirs-au-but », en cours, minute et score null ; la mémoire garde le dernier score vu en jeu', () => {
    assert.ok(ETATS_DU_DIRECT_365.includes('tirs-au-but'));
    const s = statutDuDirect365(jeu(st(3, 'Penalties', 'Pen.')));
    assert.equal(s.etat, 'tirs-au-but');
    assert.equal(s.enCours, true);
    assert.equal(s.tirsAuBut, true);
    const r = ligne({ ...st(3, 'Penalties', 'Pen.'), gameTime: 120, gameTimeDisplay: "120'", home: { score: 4 }, away: { score: 3 } });
    assert.equal(r.started, true);
    assert.equal(r.finished, false);
    assert.equal(r.liveMinute, null);
    assert.equal(r.liveLabel, 'Pen.');
    assert.equal(r.homeGoals, null);
    assert.equal(r.awayGoals, null);
    assert.equal(phaseDuReleve({ liste: r }).phase, 'tirs-au-but');
    const autre = ligne({ ...st(3, 'Penalty Shoot-out', 'PSO'), home: { score: 4 } });
    assert.equal(statutDuDirect365(jeu(st(3, 'Penalty Shoot-out', 'PSO'))).etat, 'tirs-au-but');
    assert.equal(autre.homeGoals, null);
    assert.equal(autre.finished, false);
    assert.equal(statutDuDirect365(jeu({ statusGroup: 3, statusText: null, shortStatusText: 'Pen.' })).etat, 'tirs-au-but');
    // Relecture du 30/12/2026 (retenu 4, point 3) : « PSO » et « TAB » SEULS (sans « shoot-out » dans le texte long) aussi ;
    // leur score est null ; témoins : « Extra Time » reste un en-cours inconnu (ses buts comptent), « Tablet » n'est rien.
    for (const s of [st(3, 'PSO'), st(3, 'TAB'), st(3, 'pso', 'pso'), { statusGroup: 3, statusText: null, shortStatusText: 'PSO' }, { statusGroup: 3, statusText: null, shortStatusText: 'TAB' }]) {
      assert.equal(statutDuDirect365(jeu(s)).etat, 'tirs-au-but', JSON.stringify(s));
      const l = ligne({ ...s, home: { score: 5 }, away: { score: 4 } });
      assert.deepEqual([l.started, l.finished, l.homeGoals, l.awayGoals], [true, false, null, null], JSON.stringify(s));
    }
    assert.equal(statutDuDirect365(jeu(st(3, 'Extra Time'))).etat, 'en-cours-inconnu');
    assert.equal(ligne({ ...st(3, 'Extra Time'), home: { score: 3 } }).homeGoals, 3);
    assert.equal(statutDuDirect365(jeu(st(3, 'Tablet'))).etat, 'en-cours-inconnu');
    // Le détail suit la même règle.
    const d = detailDuDirect365(reponseStats({ ...st(3, 'Penalties', 'Pen.'), home: { score: 4 } }), { matchId: '3650004000001' });
    assert.equal(d.homeGoals, null);
    assert.equal(d.started, true);
    assert.equal(d.finished, false);
    // La mémoire du Direct ignore un score null : le 1-1 du jeu reste.
    let m = suivre(null, { liste: ligne({ ...st(3, '2nd Half'), gameTime: 88, gameTimeDisplay: "88'", home: { score: 1 }, away: { score: 1 } }), maintenant: T0 });
    m = suivre(m, { liste: r, maintenant: T0 + 40 * MIN });
    assert.equal(m.score.h, 1);
    assert.equal(m.score.a, 1);
  });
});

// ------------------------------------------------------------------ la prolongation jouée (3e relecture, constat 2)

describe('la prolongation jouée : le score de la 90e (3e relecture du 30/12/2026, constat 2)', () => {
  const ET = st(3, 'Extra Time', 'ET');
  const EN_JEU = st(3, '2nd Half');
  const rangee = (statut, h, a, gameTime, gameTimeDisplay) => ligne({ ...statut, gameTime, gameTimeDisplay, home: { score: h }, away: { score: a } });

  test('une VRAIE mémoire : « 90+3’ » 1-1, puis « ET » à la 100e 2-1 → le score de la 90e reste 1-1, jamais dit sûr à 2-1', () => {
    assert.ok(2 * MIN <= SCORE90_ECART_MAX_MS, 'deux relevés assez proches pour une coupure « sûre »');
    let m = suivre(null, { liste: rangee(EN_JEU, 1, 1, 93, "90+3'"), maintenant: T0 });
    assert.deepEqual([m.reglementaire.h, m.reglementaire.a, m.reglementaire.sur], [1, 1, false]);
    m = suivre(m, { liste: rangee(ET, 2, 1, 100, "100'"), maintenant: T0 + 2 * MIN });
    assert.deepEqual([m.score.h, m.score.a, m.prolongationJoueeA], [2, 1, T0 + 2 * MIN], 'la prolongation est notée jouée');
    assert.deepEqual([m.reglementaire.h, m.reglementaire.a], [1, 1], 'le score de la 90e reste 1-1');
    m = suivre(m, { liste: rangee(ET, 3, 1, 110, "110'"), maintenant: T0 + 4 * MIN });
    assert.deepEqual([m.reglementaire.h, m.reglementaire.a], [1, 1], 'et ne bouge plus');
  });

  test('avec la pause : « ET » à la 90e (témoin : les champs d’avant, la coupure sûre 1-1), puis « ET » à la 100e 2-1 → toujours 1-1 sûr', () => {
    const pause = rangee(ET, 1, 1, 90, "90'");
    assert.deepEqual([pause.liveMinute, pause.liveAddedTime, pause.liveLabel, pause.liveMaxTime, pause.halfTime], [null, null, 'ET', null, false], 'témoin : la pause, les champs d’avant');
    let m = suivre(null, { liste: rangee(EN_JEU, 1, 1, 93, "90+3'"), maintenant: T0 });
    m = suivre(m, { liste: pause, maintenant: T0 + 2 * MIN });
    assert.deepEqual([m.reglementaire.h, m.reglementaire.a, m.reglementaire.sur, m.prolongationJoueeA], [1, 1, true, null]);
    m = suivre(m, { liste: rangee(ET, 2, 1, 100, "100'"), maintenant: T0 + 4 * MIN });
    assert.deepEqual([m.reglementaire.h, m.reglementaire.a, m.reglementaire.sur, m.prolongationJoueeA], [1, 1, true, T0 + 4 * MIN]);
  });

  test('la copie de la classe « prolongation » (direct365.js n’importe rien) suit lireLibelle, libellé par libellé ; une phase inconnue au-delà de la 90e : rien de deviné', () => {
    const LIBELLES = ['ET', 'et', 'AET', 'PET', 'Extra Time', 'Extra-time', 'ExtraTime', 'extra time', 'Prol', 'Prol.', 'Prolongation', 'Break', 'break', 'Extra Time 1', 'ET1', 'HT', 'FT', 'Pause', "95'", 'Pen.', 'PSO', 'Halftime', '1st Half', 'Phase inconnue', 'Breaks', 'E T'];
    let compares = 0;
    for (const L of LIBELLES) {
      const g = jeu({ ...st(3, 'Phase X', L), gameTime: 100, gameTimeDisplay: "100'" });
      if (statutDuDirect365(g).etat !== 'en-cours-inconnu') continue;
      compares++;
      assert.equal(ligneDuDirect365(g).liveMaxTime === 120, lireLibelle(L).type === 'prolongation', `${L} (lireLibelle : ${lireLibelle(L).type})`);
    }
    assert.ok(compares >= 15, `libellés comparés : ${compares}`);
    const x = ligne({ ...st(3, 'Phase inconnue', 'PI'), gameTime: 100, gameTimeDisplay: "100'" });
    assert.deepEqual([x.liveMinute, x.liveLabel, x.liveMaxTime], [null, 'PI', null]);
  });
});

// ------------------------------------------------------------------ D8 : les camps

describe('les camps (D8)', () => {
  test('isHomeAwayInverted vrai, absent, null, « false » ou 0 → aucune rangée ; exactement false → la rangée', () => {
    for (const v of [true, null, 'false', 0, undefined]) {
      const g = jeu({ isHomeAwayInverted: v });
      if (v === undefined) delete g.isHomeAwayInverted;
      assert.equal(ligneDuDirect365(g), null, `isHomeAwayInverted ${String(v)}`);
      assert.equal(ligneDuDirect365({ ...g, ...st(4, 'Ended') }), null, `fin, isHomeAwayInverted ${String(v)}`);
    }
    assert.ok(ligneDuDirect365(jeu()));
  });

  test('un détail aux camps pas sûrs est ILLISIBLE : tout à null (statut, score, minute, rouges, xG, statistiques), coverage « 365 »', () => {
    for (const v of [true, null, undefined]) {
      const rep = reponseStats({ isHomeAwayInverted: v });
      if (v === undefined) delete rep.games[0].isHomeAwayInverted;
      const d = detailDuDirect365(rep, { matchId: '3650004000001' });
      assert.equal(d.matchId, '3650004000001');
      assert.equal(d.coverage, '365');
      for (const k of ['started', 'finished', 'cancelled', 'homeGoals', 'awayGoals', 'liveMinute', 'liveAddedTime', 'liveLabel', 'liveMaxTime', 'halfTime', 'homeRedCards', 'awayRedCards', 'xgHome', 'xgAway', 'stats']) {
        assert.equal(d[k], null, `${String(v)} ${k}`);
      }
    }
    // témoin : les mêmes statistiques aux camps sûrs sont lues
    assert.equal(detailDuDirect365(reponseStats(), { matchId: '3650004000001' }).awayRedCards, 1);
  });
});

// ------------------------------------------------------------------ valeurs et détail

describe('le détail (formes de fetchLiveDetail)', () => {
  test('valeurs : « 41% » → 41, « 2.59 » → 2.59, « 0 » → 0 ; illisible → null', () => {
    assert.equal(valeurDeStatistique365('41%'), 41);
    assert.equal(valeurDeStatistique365('2.59'), 2.59);
    assert.equal(valeurDeStatistique365('0'), 0);
    assert.equal(valeurDeStatistique365(' 7 '), 7);
    assert.equal(valeurDeStatistique365(12), 12);
    for (const v of ['n/a', '-', '', ' ', '1,5', '-1', '41%%', 'abc', '2.5.9', null, undefined, Number.NaN, -3, {}, '1e3']) {
      assert.equal(valeurDeStatistique365(v), null, `valeur ${String(v)}`);
    }
  });

  const CHAMPS_DETAIL = [
    'matchId', 'started', 'finished', 'cancelled', 'homeGoals', 'awayGoals', 'liveMinute', 'liveAddedTime', 'liveLabel',
    'liveMaxTime', 'halfTime', 'homeRedCards', 'awayRedCards', 'xgHome', 'xgAway', 'stats', 'coverage'
  ];

  test('les champs de fetchLiveDetail (fotMobProvider.js:902-916), coverage « 365 »', () => {
    const d = detailDuDirect365(reponseStats(), { matchId: '3650004000001' });
    assert.deepEqual(Object.keys(d).sort(), [...CHAMPS_DETAIL].sort());
    assert.equal(d.coverage, '365');
    assert.equal(d.matchId, '3650004000001');
    assert.deepEqual(Object.keys(detailDuDirect365(reponseStats({ isHomeAwayInverted: true }), { matchId: '3650004000001' })).sort(), [...CHAMPS_DETAIL].sort());
  });

  test('rouges lus dans les statistiques (« 0 » → 0, « 1 » → 1), xG, possession, statistiques aux clés FotMob', () => {
    const d = detailDuDirect365(reponseStats({ ...st(3, '2nd Half'), gameTime: 88 }), { matchId: '3650004000001' });
    assert.equal(d.homeRedCards, 0);
    assert.equal(d.awayRedCards, 1);
    assert.equal(d.xgHome, 2.59);
    assert.equal(d.xgAway, 0.41);
    assert.equal(d.stats.home['Ball Possession'], 41);
    assert.equal(d.stats.away['Ball Possession'], 59);
    assert.equal(d.stats.home['Total Shots'], 14);
    assert.equal(d.stats.home['Corner Kicks'], 7);
    assert.equal(d.stats.home['Yellow Cards'], 2);
    assert.equal(d.stats.home['Red Cards'], 0);
    assert.equal(d.liveMinute, 88);
    assert.equal(d.liveMaxTime, 90);
    assert.equal(d.started, true);
    assert.equal(d.finished, false);
    assert.equal(d.homeGoals, 2);
    const a = detailDuDirect365(reponseStats({ ...st(3, '2nd Half'), gameTime: 90, gameTimeDisplay: "90+3'", addedTime: 5 }), { matchId: '3650004000001' });
    assert.equal(a.liveLabel, "90+3'");
    assert.equal(a.liveAddedTime, 5);
  });

  test('toutes les clés tombent dans STATS_DU_DIRECT (liveWatch.js, lu comme fichier) ; touches_opponent_box jamais remplie', () => {
    const texte = lireTexte('jobs/liveWatch.js');
    const bloc = texte.match(/export const STATS_DU_DIRECT = \[([\s\S]*?)\];/);
    assert.ok(bloc, 'STATS_DU_DIRECT introuvable dans liveWatch.js');
    const cles = [...bloc[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    assert.equal(cles.length, 13);
    for (const [, cle] of STATISTIQUES_DU_DIRECT_365) assert.ok(cles.includes(cle), cle);
    assert.ok(!STATISTIQUES_DU_DIRECT_365.some(([, cle]) => cle === 'touches_opponent_box'));
    const d = detailDuDirect365(reponseStats());
    for (const camp of ['home', 'away']) for (const k of Object.keys(d.stats[camp])) assert.ok(cles.includes(k), k);
  });

  test('valeur illisible, carton non entier ou doublon contradictoire : absente (jamais 0) ; aucun chiffre → stats null', () => {
    const d = detailDuDirect365(reponseStats({}, [
      stat(2, CLUB_A, 'n/a'),
      stat(2, CLUB_B, '1.5'),
      stat(3, CLUB_A, '10'),
      stat(3, CLUB_A, '11'),
      stat(4, CLUB_A, '3'),
      stat(4, CLUB_A, '3'),
      stat(10, 5555, '50%')
    ]));
    assert.equal(d.homeRedCards, null);
    assert.equal(d.awayRedCards, null);
    assert.equal('Red Cards' in d.stats.home, false);
    assert.equal('Total Shots' in d.stats.home, false);
    assert.equal(d.stats.home['Shots on Goal'], 3);
    assert.equal('Ball Possession' in d.stats.home || 'Ball Possession' in d.stats.away, false);
    const vide = detailDuDirect365(reponseStats({}, []));
    assert.equal(vide.stats, null);
    assert.equal(vide.homeRedCards, null);
    assert.equal(vide.xgHome, null);
  });

  test('games[0] absent : statut et score inconnus (null), statistiques lues avec les clubs passés', () => {
    const r = reponseStats();
    const d = detailDuDirect365({ statistics: r.statistics, games: [] }, { matchId: '3650004000001', homeId365: CLUB_A, awayId365: CLUB_B });
    assert.equal(d.started, null);
    assert.equal(d.finished, null);
    assert.equal(d.cancelled, null);
    assert.equal(d.homeGoals, null);
    assert.equal(d.liveMinute, null);
    assert.equal(d.homeRedCards, 0);
    assert.equal(d.stats.home['Ball Possession'], 41);
    assert.equal(detailDuDirect365(null), null);
    assert.equal(detailDuDirect365('x'), null);
  });
});

// ------------------------------------------------------------------ les adresses

describe('les adresses (D1, D2)', () => {
  test('liste : identique à urlListe(jour, { direct: true }) de scores365Odds.js (lu comme fichier) ; deux jours : startDate = veille', () => {
    const texte = lireTexte('data/providers/scores365Odds.js');
    const base = texte.match(/^const BASE = '([^']+)';$/m);
    assert.ok(base, 'BASE introuvable');
    assert.match(texte, /const jjmmaaaa = \(iso\) => `\$\{iso\.slice\(8, 10\)\}\/\$\{iso\.slice\(5, 7\)\}\/\$\{iso\.slice\(0, 4\)\}`;/);
    const fn = texte.match(/export function urlListe\(jour, \{ direct = false, fuseau = 'UTC' \} = \{\}\) \{\s*const d = jjmmaaaa\(jour\);\s*return `([^`]+)`;\s*\}/);
    assert.ok(fn, 'urlListe a changé de forme : relire scores365Odds.js et recopier son adresse dans direct365.js');
    const attendu = fn[1]
      .replace('${BASE}', base[1])
      .replaceAll('${fuseau}', 'UTC')
      .replaceAll('${d}', '29/12/2026')
      .replace("${direct ? '&onlyLiveGames=true' : ''}", '&onlyLiveGames=true');
    assert.doesNotMatch(attendu, /\$\{/);
    assert.equal(adresseDeLaListe365('2026-12-29'), attendu);
    assert.equal(adresseDeLaListe365('2026-12-29', '2026-12-29'), attendu);
    assert.ok(attendu.includes('startDate=29/12/2026&endDate=29/12/2026'));
    assert.equal(adresseDeLaListe365('2026-12-28', '2026-12-29'), attendu.replace('startDate=29/12/2026', 'startDate=28/12/2026'));
    assert.equal(adresseDeLaListe365('2026-12-31', '2027-01-01'), attendu.replace('startDate=29/12/2026&endDate=29/12/2026', 'startDate=31/12/2026&endDate=01/01/2027'));
    assert.ok(attendu.startsWith('https://webws.365scores.com/'));
    for (const [d, f] of [['29/12/2026', undefined], [null, undefined], ['2026-12-29', '2026-12-28'], ['2026-12-29', '29/12/2026'], ['2026-12-29', null]]) {
      assert.equal(adresseDeLaListe365(d, f), null, `${d} ${f}`);
    }
  });

  test('statistiques : identique à urls365.statistiques de client365.js (lu comme fichier, jamais importé)', () => {
    const texte = lireTexte('data/sources365/client365.js');
    const origine = texte.match(/^export const ORIGINE_365 = '([^']+)';$/m);
    const base = texte.match(/^const BASE = `\$\{ORIGINE_365\}([^`]*)`;$/m);
    const parametres = texte.match(/^export const PARAMETRES_365 = '([^']+)';$/m);
    const modele = texte.match(/^\s*statistiques: \(gameId\) => `([^`]+)`,$/m);
    assert.ok(origine && base && parametres && modele, 'client365.js a changé de forme : relire urls365.statistiques et recopier son adresse dans direct365.js');
    const attendu = modele[1].replace('${BASE}', origine[1] + base[1]).replace('${PARAMETRES_365}', parametres[1]).replace('${gameId}', '4757247');
    assert.doesNotMatch(attendu, /\$\{/);
    assert.equal(adresseDesStatistiques365(4757247), attendu);
    assert.equal(adresseDesStatistiques365('4757247'), attendu);
    assert.ok(attendu.startsWith(`${origine[1]}/`), 'client.cotes refuse une adresse hors de ORIGINE_365');
    for (const v of [0, -1, 1.5, 'x', null, undefined, 10_000_000_000, '3650004757247x']) assert.equal(adresseDesStatistiques365(v), null, String(v));
  });

  test('jours de la liste (D2) : avant 06:00 UTC la veille et le jour, à partir de 06:00 UTC le jour seul', () => {
    const j = (s) => joursDeLaListe365(Date.parse(s));
    assert.deepEqual(j('2026-12-30T05:59:59.999Z'), { debut: '2026-12-29', fin: '2026-12-30' });
    assert.deepEqual(j('2026-12-30T00:00:00.000Z'), { debut: '2026-12-29', fin: '2026-12-30' });
    assert.deepEqual(j('2026-12-30T06:00:00.000Z'), { debut: '2026-12-30', fin: '2026-12-30' });
    assert.deepEqual(j('2026-12-29T23:59:59.999Z'), { debut: '2026-12-29', fin: '2026-12-29' });
    assert.deepEqual(j('2027-01-01T03:00:00.000Z'), { debut: '2026-12-31', fin: '2027-01-01' });
    for (const v of [Number.NaN, Infinity, '2026-12-30', null, undefined, 1e20]) assert.equal(joursDeLaListe365(v), null, String(v));
  });
});

// ------------------------------------------------------------------ le lecteur : la liste

describe('le lecteur : la liste', () => {
  test('la nuit (avant 06:00 UTC) : UNE requête veille + jour pour les deux dates du tour, filtrée par le jour UTC du coup d’envoi ; sans redemande', async () => {
    const horloge = { t: T_NUIT };
    const games = [
      jeu({ id: 4000001, startTime: '2026-12-29T20:45:00+00:00' }),
      jeu({ id: 4000002, startTime: '2026-12-30T00:30:00+13:00' }),
      jeu({ id: 4000003, startTime: '2026-12-29T23:30:00-02:00' }),
      jeu({ id: 4000004, competitionId: HORS_COMPETITION }),
      jeu({ id: 4000005, ...st(4, '2nd Half') })
    ];
    const { client, appels } = fauxClient({ liste: () => ({ games }) });
    const L = lecteurDeTest({ client, horloge });
    const veille = await L.lireListe('2026-12-29');
    const jour = await L.lireListe('2026-12-30');
    assert.equal(appels.cotes.length, 1);
    assert.equal(appels.cotes[0].options?.redemande, false);
    assert.equal(appels.cotes[0].url, adresseDeLaListe365('2026-12-29', '2026-12-30'));
    assert.deepEqual(veille.map((l) => l.matchId), ['3650004000001', '3650004000002']);
    assert.deepEqual(jour.map((l) => l.matchId), ['3650004000003']);
    assert.equal(veille[0].leagueKey, `PRT|${LIGUE}`);
    assert.equal(veille[0].homeId, 'fotmob-101');
    assert.equal(L.etat().ignores.horsCompetition, 1);
    assert.equal(L.etat().ignores.statutIllisible, 1);
  });

  test('D2 : à 05:59:59 UTC la requête couvre la veille et le jour ; à 06:00:30 le jour seul, et la veille rend une liste vide sans requête', async () => {
    const horloge = { t: Date.parse('2026-12-30T05:59:59Z') };
    const { client, appels } = fauxClient({ liste: () => ({ games: [jeu({ startTime: '2026-12-30T05:00:00Z' })] }) });
    const L = lecteurDeTest({ client, horloge });
    await L.lireListe('2026-12-29');
    assert.equal(appels.cotes[0].url, adresseDeLaListe365('2026-12-29', '2026-12-30'));
    horloge.t = Date.parse('2026-12-30T06:00:30Z');
    const jour = await L.lireListe('2026-12-30');
    assert.equal(appels.cotes.length, 2);
    assert.equal(appels.cotes[1].url, adresseDeLaListe365('2026-12-30'));
    assert.equal(jour.length, 1);
    horloge.t += 1_000;
    assert.deepEqual(await L.lireListe('2026-12-29'), []);
    horloge.t += 31_000;
    assert.deepEqual(await L.lireListe('2026-12-29'), []);
    assert.equal(appels.cotes.length, 2);
  });

  test('D9 : une lecture de 40 s (file chargée) sert les deux dates du tour : UNE requête ; relue 30 s après sa FIN', async () => {
    const horloge = { t: T_NUIT };
    const { client, appels } = fauxClient({
      liste: () => {
        horloge.t += 40_000;
        return { games: [jeu({ id: 4000001 }), jeu({ id: 4000002, startTime: '2026-12-30T00:10:00Z' })] };
      }
    });
    const L = lecteurDeTest({ client, horloge });
    assert.deepEqual((await L.lireListe('2026-12-29')).map((l) => l.matchId), ['3650004000001']);
    assert.deepEqual((await L.lireListe('2026-12-30')).map((l) => l.matchId), ['3650004000002']);
    assert.equal(appels.cotes.length, 1);
    assert.equal(L.etat().dernierReleve, new Date(T_NUIT + 40_000).toISOString());
    horloge.t = T_NUIT + 40_000 + 29_999;
    await L.lireListe('2026-12-29');
    assert.equal(appels.cotes.length, 1);
    horloge.t = T_NUIT + 40_000 + 30_000;
    await L.lireListe('2026-12-29');
    assert.equal(appels.cotes.length, 2);
    // Une lecture RATÉE est datée à sa fin aussi.
    const h2 = { t: T_NUIT };
    const lente = fauxClient({ liste: () => { h2.t += 40_000; throw new FausseErreur365('serveur', { statut: 503 }); } });
    const L2 = lecteurDeTest({ client: lente.client, horloge: h2 });
    const e1 = await L2.lireListe('2026-12-29').catch((e) => e);
    const e2 = await L2.lireListe('2026-12-30').catch((e) => e);
    assert.equal(e1.nature, 'serveur');
    assert.equal(e2, e1);
    assert.equal(lente.appels.cotes.length, 1);
  });

  test('la liste est gardée 30 s : relue à 30 s, pas à 29,999 s ; une lecture ratée est gardée aussi', async () => {
    const horloge = { t: T0 };
    const { client, appels } = fauxClient({ liste: () => ({ games: [jeu()] }) });
    const L = lecteurDeTest({ client, horloge });
    await L.lireListe('2026-12-29');
    horloge.t = T0 + 29_999;
    await L.lireListe('2026-12-29');
    assert.equal(appels.cotes.length, 1);
    horloge.t = T0 + 30_000;
    await L.lireListe('2026-12-29');
    assert.equal(appels.cotes.length, 2);

    const h2 = { t: T_NUIT };
    const panne = fauxClient({ liste: () => { throw new FausseErreur365('serveur', { statut: 503 }); } });
    const L2 = lecteurDeTest({ client: panne.client, horloge: h2 });
    const e1 = await L2.lireListe('2026-12-29').catch((e) => e);
    const e2 = await L2.lireListe('2026-12-30').catch((e) => e);
    assert.equal(e1.nature, 'serveur');
    assert.equal(e2, e1);
    assert.equal(panne.appels.cotes.length, 1);
    assert.equal(L2.etat().requetesDuJour, 1);
  });

  test('l’identité est lue une fois par match et par jour UTC (contexte passé tel quel)', async () => {
    const horloge = { t: T0 };
    const { identite, appels: ids } = fausseIdentite();
    const ctx = { lecteurs: 'faux' };
    const { client } = fauxClient({ liste: () => ({ games: [jeu({ id: 4000001 }), jeu({ id: 4000002 })] }) });
    const L = lecteurDeTest({ client, horloge, identite, ctxIdentite: ctx });
    await L.lireListe('2026-12-29');
    horloge.t += 60_000;
    await L.lireListe('2026-12-29');
    assert.equal(ids.length, 2);
    assert.equal(ids[0].ctx, ctx);
    horloge.t = Date.parse('2026-12-30T00:05:00Z');
    await L.lireListe('2026-12-29');
    assert.equal(ids.length, 4);
  });

  test('la vraie clé de ligue : meta365(game, competitionDe365(id).league)', async () => {
    const horloge = { t: T0 };
    const g = jeu();
    const { client } = fauxClient({ liste: () => ({ games: [g] }) });
    const L = creerLecteurDuDirect365({ client, identite: fausseIdentite().identite, maintenant: () => horloge.t });
    const [r] = await L.lireListe('2026-12-29');
    assert.equal(r.leagueKey, meta365(g, LIGUE).leagueKey);
  });

  test('D13 : réponse sans tableau « games » — absent = aucun match en cours (sauf liveGamesCount > 0) ; présent mais pas un tableau = lecture ratée « forme », suivi gardé, aucun repli', async () => {
    for (const [reponse, rate] of [[{ liveGamesCount: 2 }, true], [{ games: null }, true], [{ games: {} }, true], [{ games: 'x' }, true], [{ liveGamesCount: 0 }, false], [{}, false]]) {
      const { L, f, lire } = banc({
        liste: (url, n) => (n === 1 ? { games: [jeu()] } : reponse),
        stats: () => reponseStats({ ...FINI })
      });
      await lire(0);
      if (rate) {
        await assert.rejects(lire(1), (e) => e.nature === 'forme', JSON.stringify(reponse));
        assert.equal(f.appels.statistiques.length, 0, JSON.stringify(reponse));
        assert.equal(L.etat().repli.suivisEnCours, 1, JSON.stringify(reponse));
        assert.equal(L.etat().listes.echecs, 1);
      } else {
        const r = await lire(1);
        // Liste vide : le match suivi est absent → le repli lit sa fin.
        assert.equal(f.appels.statistiques.length, 1, JSON.stringify(reponse));
        assert.equal(r.length, 1);
        assert.equal(r[0].finished, true);
      }
    }
  });
});

// ------------------------------------------------------------------ le lecteur : gardes avant chaque requête

describe('le lecteur : gardes avant chaque requête', () => {
  test('plafond du jour UTC : refus « plafond » sans requête, jusqu’à 00:00 UTC', async () => {
    const horloge = { t: T0 };
    const { client, appels } = fauxClient();
    const L = lecteurDeTest({ client, horloge, plafondParJour: 2 });
    await L.lireDetail('3650004000001');
    await L.lireDetail('3650004000001');
    await assert.rejects(L.lireDetail('3650004000001'), (e) => rejetDe('plafond')(e) && e.pasAvant === '2026-12-30T00:00:00.000Z' && e.raison === 'plafond');
    await assert.rejects(L.lireListe('2026-12-29'), rejetDe('plafond'));
    assert.equal(appels.statistiques.length, 2);
    assert.equal(appels.cotes.length, 0);
    horloge.t = Date.parse('2026-12-30T00:00:01Z');
    await L.lireDetail('3650004000001');
    assert.equal(appels.statistiques.length, 3);
    assert.equal(L.etat().requetesDuJour, 1);
  });

  test('réserve des passes : restantDuJour 799 < 800 → refus sans requête ; 800 → permis', async () => {
    const horloge = { t: T0 };
    const { client, appels } = fauxClient({ restant: 799 });
    const L = lecteurDeTest({ client, horloge });
    await assert.rejects(L.lireListe('2026-12-29'), (e) => rejetDe('plafond')(e) && e.raison === 'reserve');
    await assert.rejects(L.lireDetail('3650004000001'), rejetDe('plafond'));
    assert.equal(appels.cotes.length, 0);
    assert.equal(appels.statistiques.length, 0);
    client.restant = 800;
    horloge.t += 30_000;
    await L.lireListe('2026-12-29');
    await L.lireDetail('3650004000001');
    assert.equal(appels.cotes.length, 1);
    assert.equal(appels.statistiques.length, 1);
    client.restant = undefined;
    await assert.rejects(L.lireDetail('3650004000001'), rejetDe('plafond'));
    assert.equal(appels.statistiques.length, 1);
  });

  test('client fermé : refus « ferme » (avec pasAvant à venir) sans requête ; un 429 reçu devient « ferme »', async () => {
    const horloge = { t: T0 };
    const ferme = { le: '2026-12-29T21:00:00.000Z', raison: 'limite', nature: 'limite', statut: 429, pasAvant: '2026-12-30T03:00:00.000Z' };
    const { client, appels } = fauxClient({ ferme });
    const L = lecteurDeTest({ client, horloge });
    await assert.rejects(L.lireListe('2026-12-29'), (e) => rejetDe('ferme')(e) && e.pasAvant === ferme.pasAvant && e.raison === 'limite' && e.fermeLe === ferme.le);
    await assert.rejects(L.lireDetail('3650004000001'), rejetDe('ferme'));
    assert.equal(appels.cotes.length, 0);
    assert.equal(appels.statistiques.length, 0);
    assert.equal(L.etat().refus, 2);
    assert.equal(appels.rouvrir, 0);

    const f2 = fauxClient({ stats: () => { f2.client.ferme = ferme; throw new FausseErreur365('limite', { statut: 429 }); } });
    const L2 = lecteurDeTest({ client: f2.client, horloge });
    await assert.rejects(L2.lireDetail('3650004000001'), (e) => rejetDe('ferme', false)(e) && e.pasAvant === ferme.pasAvant && e.cause?.nature === 'limite' && e.raison === 'limite');
    await assert.rejects(L2.lireDetail('3650004000001'), rejetDe('ferme'));
    assert.equal(f2.appels.statistiques.length, 1);
    assert.equal(f2.appels.rouvrir, 0);

    const f3 = fauxClient({ stats: () => { throw new FausseErreur365('budget'); } });
    const L3 = lecteurDeTest({ client: f3.client, horloge });
    await assert.rejects(L3.lireDetail('3650004000001'), (e) => rejetDe('plafond')(e) && e.raison === 'budget');
    assert.equal(L3.etat().requetesDuJour, 0);
  });

  test('D10 : fermé SANS heure (5 pannes de suite) ou à heure PASSÉE → « ferme », pasAvant null, raison et heure de la fermeture, aucune requête, jamais rouvrir()', async () => {
    const horloge = { t: T0 };
    const sansHeure = { le: '2026-12-29T21:10:00.000Z', raison: 'pannes-de-suite', type: 'cotes', nature: 'serveur', statut: 503, message: '5 pannes de suite' };
    const passee = { le: '2026-12-29T18:00:00.000Z', raison: 'limite', type: 'cotes', nature: 'limite', statut: 429, pasAvant: '2026-12-29T21:00:00.000Z' };
    for (const [ferme, raison] of [[sansHeure, 'pannes-de-suite'], [passee, 'limite']]) {
      const { client, appels } = fauxClient({ ferme, liste: () => ({ games: [jeu()] }) });
      const L = lecteurDeTest({ client, horloge });
      const verifier = (e) => rejetDe('ferme')(e) && e.pasAvant === null && e.raison === raison && e.fermeLe === ferme.le && /reprise à la prochaine actualisation/.test(e.message);
      await assert.rejects(L.lireListe('2026-12-29'), verifier);
      await assert.rejects(L.lireDetail('3650004000001'), verifier);
      assert.equal(appels.toutes.length, 0);
      assert.equal(appels.rouvrir, 0);
      assert.equal(L.etat().dernierRefus.raison, raison);
      assert.equal(L.etat().dernierRefus.pasAvant, null);
    }
    // Le texte de la nature ferme nomme les deux causes.
    assert.match(NATURES_DU_DIRECT_365.ferme, /pannes de suite/);
  });

  test('D10 : pannesDeSuite ≥ 3 → refus « pannes » sans requête ; un essai au plus toutes les 10 min (le premier 10 min après) ; sous 3 → aussitôt', async () => {
    const horloge = { t: T0 };
    const { client, appels } = fauxClient({ pannes: 2 });
    const L = lecteurDeTest({ client, horloge });
    await L.lireDetail('3650004000001');
    assert.equal(appels.statistiques.length, 1);
    client.pannes = 3;
    const pannes = (pasAvant) => (e) => rejetDe('pannes')(e) && e.pasAvant === new Date(pasAvant).toISOString();
    await assert.rejects(L.lireDetail('3650004000001'), pannes(T0 + 10 * MIN));
    horloge.t = T0 + 10 * MIN - 1;
    await assert.rejects(L.lireListe('2026-12-29'), pannes(T0 + 10 * MIN));
    assert.equal(appels.toutes.length, 1);
    horloge.t = T0 + 10 * MIN;
    await L.lireDetail('3650004000001'); // l'essai
    assert.equal(appels.statistiques.length, 2);
    client.pannes = 4;
    horloge.t = T0 + 10 * MIN + 1_000;
    await assert.rejects(L.lireDetail('3650004000001'), pannes(T0 + 20 * MIN));
    assert.equal(L.etat().pannes.enPanne, true);
    assert.equal(L.etat().pannes.prochainEssaiA, new Date(T0 + 20 * MIN).toISOString());
    horloge.t = T0 + 20 * MIN;
    await L.lireDetail('3650004000001');
    assert.equal(appels.statistiques.length, 3);
    client.pannes = 0;
    horloge.t = T0 + 20 * MIN + 1_000;
    await L.lireDetail('3650004000001');
    await L.lireDetail('3650004000001');
    assert.equal(appels.statistiques.length, 5);
    assert.equal(L.etat().pannes.enPanne, false);
    assert.equal(appels.rouvrir, 0);
  });

  test('économie : fausse à 7 requêtes sur 10, vraie à 8 (80 %), et rien de refusé de plus', async () => {
    const horloge = { t: T0 };
    const { client, appels } = fauxClient();
    const L = lecteurDeTest({ client, horloge, plafondParJour: 10 });
    assert.equal(L.etat().economie, false);
    for (let i = 0; i < 7; i++) await L.lireDetail('3650004000001');
    assert.equal(L.etat().requetesDuJour, 7);
    assert.equal(L.etat().economie, false);
    await L.lireDetail('3650004000001');
    assert.equal(L.etat().requetesDuJour, 8);
    assert.equal(L.etat().economie, true);
    await L.lireDetail('3650004000001');
    await L.lireDetail('3650004000001');
    assert.equal(appels.statistiques.length, 10);
    await assert.rejects(L.lireDetail('3650004000001'), rejetDe('plafond'));
    assert.equal(appels.statistiques.length, 10);
  });

  test('réglages par défaut : plafond 1 800 par jour UTC (depuis la dernière relance), réserve 800, économie dès 1 440 ; pannes 3, essai 10 min, frein 5 min, abandon 4 h, drapeau 24 h', async () => {
    assert.equal(REGLAGES_DU_DIRECT_365.plafondParJour, 1_800);
    assert.equal(REGLAGES_DU_DIRECT_365.reserve, 800);
    assert.equal(REGLAGES_DU_DIRECT_365.pannesDeSuiteMax, 3);
    assert.equal(REGLAGES_DU_DIRECT_365.essaiEnPanneMs, 10 * MIN);
    assert.equal(REGLAGES_DU_DIRECT_365.repliEnCoursMs, 5 * MIN);
    assert.equal(REGLAGES_DU_DIRECT_365.abandonApresCoupMs, 4 * 60 * MIN);
    assert.equal(REGLAGES_DU_DIRECT_365.dejaEnCoursMs, 24 * 60 * MIN);
    const { client, appels } = fauxClient();
    const L = creerLecteurDuDirect365({ client, identite: fausseIdentite().identite, maintenant: () => T0 });
    assert.equal(L.etat().plafondParJour, 1_800);
    assert.equal(L.etat().reserve, 800);
    for (let i = 0; i < 1_439; i++) await L.lireDetail('3650004000001');
    assert.equal(L.etat().economie, false);
    await L.lireDetail('3650004000001');
    assert.equal(L.etat().requetesDuJour, 1_440);
    assert.equal(L.etat().economie, true);
    for (let i = 0; i < 360; i++) await L.lireDetail('3650004000001');
    await assert.rejects(L.lireDetail('3650004000001'), rejetDe('plafond'));
    assert.equal(appels.statistiques.length, 1_800);
    assert.equal(appels.methodeStatistiques, 0);
  });
});

// ------------------------------------------------------------------ le lecteur : le détail

describe('le lecteur : le détail (D1)', () => {
  test('un id qui n’est pas du Direct 365 (id FotMob) : null, sans requête', async () => {
    const { client, appels } = fauxClient();
    const L = lecteurDeTest({ client, horloge: { t: T0 } });
    assert.equal(await L.lireDetail('4757247'), null);
    assert.equal(await L.lireDetail(null), null);
    assert.equal(appels.toutes.length, 0);
    assert.equal(appels.etat, 0);
  });

  test('D1 : les statistiques passent par client.cotes(adresse, { redemande: false }), JAMAIS par client.statistiques (détail et repli)', async () => {
    const { L, f, lire } = banc({ liste: (url, n) => ({ games: n === 1 ? [jeu()] : [] }), stats: () => reponseStats({ ...FINI }) });
    await L.lireDetail('3650004000001');
    await lire(0);
    const deux = await lire(1);
    assert.equal(deux[0].finished, true);
    assert.equal(f.appels.methodeStatistiques, 0);
    assert.deepEqual(f.appels.statistiques, [4000001, 4000001]);
    const stats = f.appels.toutes.filter((a) => RE_STATS.test(a.url));
    assert.equal(stats.length, 2);
    for (const a of stats) assert.equal(a.url, adresseDesStatistiques365(4000001));
    for (const a of f.appels.toutes) assert.equal(a.options?.redemande, false, a.url);
  });

  test('détail lu : statistiques du bon match ; aucune statistique → détail sans statistiques qui GARDE games[0] ; « introuvable » → null ; serveur → l’erreur', async () => {
    const { client, appels } = fauxClient();
    const L = lecteurDeTest({ client, horloge: { t: T0 } });
    const d = await L.lireDetail('3650004000001');
    assert.deepEqual(appels.statistiques, [4000001]);
    assert.equal(d.matchId, '3650004000001');
    assert.equal(d.awayRedCards, 1);
    assert.equal(d.coverage, '365');
    assert.equal(L.etat().statistiques.lues, 1);

    for (const sansStats of [{ statistics: [], games: [jeu({ ...FINI })] }, { games: [jeu({ ...FINI })] }]) {
      const v = fauxClient({ stats: () => sansStats });
      const Lv = lecteurDeTest({ client: v.client, horloge: { t: T0 } });
      const dv = await Lv.lireDetail('3650004000001');
      assert.equal(dv.stats, null);
      assert.equal(dv.homeRedCards, null);
      assert.equal(dv.coverage, '365');
      assert.equal(dv.finished, true);
      assert.equal(dv.homeGoals, 2);
      assert.equal(Lv.etat().statistiques.vides, 1);
      assert.equal(Lv.etat().statistiques.lues, 0);
      assert.equal(Lv.etat().requetesDuJour, 1);
    }

    const n = fauxClient({ stats: () => { throw new FausseErreur365('introuvable', { statut: 404 }); } });
    const Ln = lecteurDeTest({ client: n.client, horloge: { t: T0 } });
    assert.equal(await Ln.lireDetail('3650004000001'), null);
    assert.equal(Ln.etat().statistiques.introuvables, 1);

    const p = fauxClient({ stats: () => { throw new FausseErreur365('serveur', { statut: 500 }); } });
    const Lp = lecteurDeTest({ client: p.client, horloge: { t: T0 } });
    await assert.rejects(Lp.lireDetail('3650004000001'), (e) => e.nature === 'serveur');
  });

  test('D1 : contrôles de client.statistiques refaits — réponse d’un autre match ou pas un objet → « forme » (comptée en échec)', async () => {
    for (const mauvaise of [() => reponseStats({ id: 4999999 }), () => 'texte', () => null, () => [reponseStats()]]) {
      const { client, appels } = fauxClient({ stats: mauvaise });
      const L = lecteurDeTest({ client, horloge: { t: T0 } });
      await assert.rejects(L.lireDetail('3650004000001'), (e) => e.nature === 'forme' && !(e instanceof ErreurDuDirect365));
      assert.equal(appels.statistiques.length, 1);
      assert.equal(L.etat().statistiques.echecs, 1);
      assert.equal(L.etat().requetesDuJour, 1);
    }
    // témoin : la bonne réponse, avec deux matchs dont le bon, est lue
    const { client } = fauxClient({ stats: () => ({ ...reponseStats(), games: [jeu({ id: 4999999 }), jeu()] }) });
    const L = lecteurDeTest({ client, horloge: { t: T0 } });
    assert.equal((await L.lireDetail('3650004000001')).awayRedCards, 1);
  });
});

// ------------------------------------------------------------------ le lecteur : le repli de fin

describe('le lecteur : le repli de fin', () => {
  /** Lecture 1 : le match en cours ; ensuite : absent de la liste. */
  function scenario(stats, sur = {}) {
    const horloge = { t: T0 };
    let tour = 0;
    const f = fauxClient({ liste: () => ({ games: tour === 1 ? [jeu()] : [] }), stats });
    const L = lecteurDeTest({ client: f.client, horloge, ...sur });
    const lire = async () => {
      tour++;
      horloge.t = T0 + (tour - 1) * 60_000;
      return L.lireListe('2026-12-29');
    };
    return { L, f, lire };
  }

  test('absent après « en cours » et fini aux statistiques → sa rangée finie (la boucle y lit la fin), une fois', async () => {
    const { L, f, lire } = scenario(() => reponseStats({ ...FINI }));
    const [enCours] = await lire();
    assert.equal(enCours.finished, false);
    const deux = await lire();
    assert.deepEqual(f.appels.statistiques, [4000001]);
    assert.equal(deux.length, 1);
    assert.equal(deux[0].matchId, '3650004000001');
    assert.equal(deux[0].finished, true);
    assert.equal(deux[0].homeId, 'fotmob-101');
    assert.equal(deux[0].leagueKey, `PRT|${LIGUE}`);
    assert.deepEqual(await lire(), []);
    assert.equal(f.appels.statistiques.length, 1);
    assert.equal(L.etat().repli.fins, 1);
  });

  test('aucune statistique publiée mais games[0] fini → la fin est lue quand même (C2, C3)', async () => {
    const { L, f, lire } = scenario(() => ({ statistics: [], games: [jeu({ ...FINI })] }));
    await lire();
    const deux = await lire();
    assert.equal(f.appels.statistiques.length, 1);
    assert.equal(deux.length, 1);
    assert.equal(deux[0].finished, true);
    assert.equal(L.etat().repli.fins, 1);
  });

  test('absent mais encore en cours aux statistiques → la rangée en cours ; pas relu avant 5 minutes (D11)', async () => {
    const { L, f, lire } = banc({ liste: (url, n) => ({ games: n === 1 ? [jeu()] : [] }), stats: () => reponseStats({ ...EN_JEU_90 }) });
    await lire(0);
    const deux = await lire(1);
    assert.equal(deux.length, 1);
    assert.equal(deux[0].finished, false);
    assert.equal(deux[0].liveMinute, 90);
    assert.deepEqual(await lire(2), []);
    assert.deepEqual(await lire(5), []);
    assert.equal(f.appels.statistiques.length, 1);
    assert.equal(L.etat().repli.freines, 2);
    assert.equal((await lire(6)).length, 1);
    assert.equal(f.appels.statistiques.length, 2);
  });

  test('D11 : 5 matchs absents « encore en cours » pendant 30 lectures d’une minute → 30 lectures de statistiques (120 sans frein), puis 0 passé coup d’envoi + 4 h', async () => {
    const cinq = [1, 2, 3, 4, 5].map((i) => jeu({ id: 4000000 + i }));
    const { L, f, lire } = banc({ liste: (url, n) => ({ games: n === 1 ? cinq : [] }), stats: (gameId) => reponseStats({ id: gameId, ...EN_JEU_90 }) });
    await lire(0);
    for (let k = 1; k <= 30; k++) await lire(k);
    assert.equal(f.appels.statistiques.length, 30);
    assert.equal(L.etat().repli.suivisEnCours, 5);
    // Coup d'envoi 20:45 UTC : passé 00:45 UTC, abandon sans fin, aucune requête de plus.
    const avant = f.appels.statistiques.length;
    const tard = Date.parse('2026-12-30T00:46:00Z');
    assert.deepEqual(await lire((tard - T0) / MIN), []);
    assert.equal(f.appels.statistiques.length, avant);
    assert.equal(L.etat().repli.abandons, 5);
    assert.equal(L.etat().repli.suivisEnCours, 0);
    assert.equal(L.etat().repli.fins, 0);
  });

  test('D11 : 6 absents → 4 lectures au plus ; 5 min plus tard, les 2 reportés passent d’abord : [m5, m6, m1, m2]', async () => {
    const six = [1, 2, 3, 4, 5, 6].map((i) => jeu({ id: 4000000 + i }));
    const { L, f, lire } = banc({ liste: (url, n) => ({ games: n === 1 ? six : [] }), stats: (gameId) => reponseStats({ id: gameId, ...EN_JEU_90 }) });
    await lire(0);
    assert.equal((await lire(1)).length, 4);
    assert.deepEqual(f.appels.statistiques, [4000001, 4000002, 4000003, 4000004]);
    assert.equal(L.etat().repli.reportes, 2);
    await lire(6);
    assert.deepEqual(f.appels.statistiques.slice(4), [4000005, 4000006, 4000001, 4000002]);
  });

  test('D11 : en économie, aucun repli d’un match déjà relu ; un match jamais relu garde son repli', async () => {
    const m1 = jeu({ id: 4000001 });
    const m2 = jeu({ id: 4000002 });
    const m3 = jeu({ id: 4000003 });
    const { L, f, lire } = banc({
      liste: (url, n) => ({ games: n === 1 ? [m1, m2] : n === 2 ? [m3] : [] }),
      stats: (gameId) => reponseStats({ id: gameId, ...EN_JEU_90 }),
      plafondParJour: 20
    });
    await lire(0);
    await lire(1); // m1, m2 relus (encore en cours) ; m3 en cours dans la liste
    assert.deepEqual(f.appels.statistiques, [4000001, 4000002]);
    for (let i = 0; i < 12; i++) await L.lireDetail('3650004000009');
    assert.equal(L.etat().requetesDuJour, 16);
    assert.equal(L.etat().economie, true);
    await lire(6);
    assert.deepEqual(f.appels.statistiques.slice(14), [4000003]);
    assert.equal(L.etat().repli.economises, 2);
    assert.equal(L.etat().repli.suivisEnCours, 3);
  });

  test('illisible trois fois (erreur, games[0] absent, statut illisible) → oublié, SANS fin', async () => {
    let n = 0;
    const { L, f, lire } = scenario(() => {
      n++;
      if (n === 1) throw new FausseErreur365('serveur', { statut: 503 });
      if (n === 2) return { statistics: [], games: [] };
      return reponseStats({ ...st(4, '2nd Half') });
    });
    await lire();
    for (let i = 0; i < 3; i++) assert.deepEqual(await lire(), [], `lecture ${i + 2}`);
    assert.equal(f.appels.statistiques.length, 3);
    assert.deepEqual(await lire(), []);
    assert.equal(f.appels.statistiques.length, 3);
    assert.equal(L.etat().repli.oublies, 1);
    assert.equal(L.etat().repli.fins, 0);
  });

  test('un refus sans requête pendant le repli ne compte pas d’essai', async () => {
    const { L, f, lire } = scenario(() => reponseStats({ ...st(4, 'Ended') }), { plafondParJour: 2 });
    await lire(); // lecture 1 : la 1re requête du jour (la liste)
    await lire(); // lecture 2 : la liste fait la 2e ; le repli est refusé (plafond 2), sans requête
    assert.equal(f.appels.cotes.length, 2);
    assert.equal(f.appels.statistiques.length, 0);
    assert.equal(L.etat().repli.reportes, 1);
    assert.equal(L.etat().repli.illisibles, 0);
  });

  test('D13 : en cours → liste en panne (503) → absent → la rangée finie (le suivi survit à la panne)', async () => {
    const { f, lire } = banc({
      liste: (url, n) => {
        if (n === 2) throw new FausseErreur365('serveur', { statut: 503 });
        return { games: n === 1 ? [jeu()] : [] };
      },
      stats: () => reponseStats({ ...FINI })
    });
    await lire(0);
    await assert.rejects(lire(1), (e) => e.nature === 'serveur');
    assert.equal(f.appels.statistiques.length, 0);
    const trois = await lire(2);
    assert.equal(f.appels.statistiques.length, 1);
    assert.equal(trois.length, 1);
    assert.equal(trois[0].finished, true);
  });

  test('D13 : en cours → statut illisible → absent → le repli part', async () => {
    const { L, f, lire } = banc({
      liste: (url, n) => ({ games: n === 1 ? [jeu()] : n === 2 ? [jeu(st(4, '2nd Half'))] : [] }),
      stats: () => reponseStats({ ...FINI })
    });
    await lire(0);
    assert.deepEqual(await lire(1), []);
    assert.equal(L.etat().ignores.statutIllisible, 1);
    assert.equal(f.appels.statistiques.length, 0);
    const trois = await lire(2);
    assert.equal(f.appels.statistiques.length, 1);
    assert.equal(trois[0].finished, true);
  });

  test('D8 : en cours → camps inversés dans la liste : aucune rangée, suivi gardé → absent → le repli part ; inversés aux statistiques → illisible', async () => {
    const { L, f, lire } = banc({
      liste: (url, n) => ({ games: n === 1 ? [jeu()] : n === 2 ? [jeu({ isHomeAwayInverted: true })] : [] }),
      stats: (gameId, k) => (k === 1 ? reponseStats({ ...FINI, isHomeAwayInverted: true }) : reponseStats({ ...FINI }))
    });
    await lire(0);
    assert.deepEqual(await lire(1), []);
    assert.equal(L.etat().ignores.campsInverses, 1);
    assert.equal(f.appels.statistiques.length, 0);
    assert.deepEqual(await lire(2), []); // repli : camps inversés aux statistiques → illisible, retenté
    assert.equal(L.etat().repli.illisibles, 1);
    const quatre = await lire(3);
    assert.equal(f.appels.statistiques.length, 2);
    assert.equal(quatre[0].finished, true);
  });
});

// ------------------------------------------------------------------ D12 : jamais « à venir » après « en cours »

describe('le lecteur : déjà rendu en cours (D12)', () => {
  test('en cours → « Scheduled » (groupe 2) → aucune rangée → en cours de nouveau', async () => {
    let vue = 'jeu';
    const { L, f, lire } = banc({ liste: () => ({ games: [vue === 'jeu' ? jeu() : jeu({ ...st(2, 'Scheduled', ''), gameTime: -1, gameTimeDisplay: '' })] }) });
    assert.equal((await lire(0))[0].started, true);
    vue = 'avant';
    assert.deepEqual(await lire(1), []);
    assert.equal(L.etat().ignores.retourEnArriere, 1);
    assert.equal(f.appels.statistiques.length, 0);
    vue = 'jeu';
    const r = await lire(2);
    assert.equal(r.length, 1);
    assert.equal(r[0].started, true);
  });

  test('en cours → oublié après 3 lectures illisibles → « Scheduled » → aucune rangée (drapeau gardé dejaEnCoursMs) ; témoin : après le délai, la rangée revient', async () => {
    const avant = jeu({ ...st(2, 'Scheduled', ''), gameTime: -1, gameTimeDisplay: '' });
    const { L, f, lire } = banc({
      liste: (url, n) => ({ games: n === 1 ? [jeu()] : n >= 5 ? [avant] : [] }),
      stats: () => ({ statistics: [], games: [] }),
      dejaEnCoursMs: 30 * MIN
    });
    await lire(0);
    for (let k = 1; k <= 3; k++) assert.deepEqual(await lire(k), []);
    assert.equal(f.appels.statistiques.length, 3);
    assert.equal(L.etat().repli.oublies, 1);
    assert.equal(L.etat().repli.suivisEnCours, 0);
    assert.deepEqual(await lire(4), []);
    assert.equal(L.etat().ignores.retourEnArriere, 1);
    const plusTard = await lire(31);
    assert.equal(plusTard.length, 1);
    assert.equal(plusTard[0].started, false);
  });
});

// ------------------------------------------------------------------ chargement au premier besoin, pureté

describe('chargement au premier besoin et pureté', () => {
  test('rien n’est chargé à la création ni par etat() ; client, identité et base au premier besoin', async () => {
    const charges = [];
    const { client } = fauxClient({ liste: () => ({ games: [jeu()] }) });
    const fausseBase = { nom: 'fausse base' };
    const LECTEURS = { nomLePlusRecent: () => null, clubsDeLaCompetition: () => [], rangeesVoisines: () => 0 };
    const vus = [];
    const modules = {
      client: { clientPartage365: () => client },
      identite: {
        identiteDuMatch365: (game, ctx) => {
          vus.push(ctx);
          return { home: null, away: null };
        },
        lecteursDuMagasin365: async (db) => {
          assert.equal(db, fausseBase);
          return LECTEURS;
        }
      },
      base: { openDb: () => fausseBase }
    };
    const L = creerLecteurDuDirect365({ maintenant: () => T0, importer: async (nom) => { charges.push(nom); return modules[nom]; } });
    L.etat();
    assert.deepEqual(charges, []);
    const [r] = await L.lireListe('2026-12-29');
    assert.deepEqual([...new Set(charges)].sort(), ['base', 'client', 'identite']);
    assert.equal(vus[0].lecteurs, LECTEURS);
    assert.deepEqual(vus[0].calendrierGarde, []);
    assert.equal(typeof vus[0].matchs365DuJour, 'function');
    assert.equal(r.homeId, null);
    assert.equal(r.homeName, 'Club Alpha 365');
  });

  test('identité indisponible (base illisible) : rangées sans identifiant, nom 365 ; contexte retenté après 10 min seulement', async () => {
    const horloge = { t: T0 };
    const charges = [];
    const { client } = fauxClient({ liste: () => ({ games: [jeu({ id: 4000001 }), jeu({ id: 4000002 })] }) });
    const modules = {
      client: { clientPartage365: () => client },
      identite: { identiteDuMatch365: () => ({ home: { teamId: 'fotmob-1' }, away: null }), lecteursDuMagasin365: async () => ({}) },
      base: { openDb: () => { throw new Error('base illisible'); } }
    };
    const L = creerLecteurDuDirect365({ maintenant: () => horloge.t, importer: async (nom) => { charges.push(nom); return modules[nom]; } });
    const rangs = await L.lireListe('2026-12-29');
    assert.equal(rangs.length, 2);
    assert.ok(rangs.every((x) => x.homeId === null && x.homeName === 'Club Alpha 365'));
    assert.equal(charges.filter((x) => x === 'base').length, 1);
    horloge.t += 5 * 60_000;
    await L.lireListe('2026-12-29');
    assert.equal(charges.filter((x) => x === 'base').length, 1);
    horloge.t += 6 * 60_000;
    await L.lireListe('2026-12-29');
    assert.equal(charges.filter((x) => x === 'base').length, 2);
    assert.equal(L.etat().identites.ratees, 6);
  });

  test('les textes : direct365.js sans aucun import ; le lecteur sans import statique du client, de l’identité ni de la base, sans client.statistiques ni rouvrir dans son code', () => {
    const pur = lireTexte('data/sources365/direct365.js');
    assert.doesNotMatch(pur, /^\s*import\s/m);
    assert.doesNotMatch(pur, /\bfetch\s*\(|node:fs|require\(/);
    const lecteur = lireTexte('data/sources365/lecteurDuDirect365.js');
    const statiques = [...lecteur.matchAll(/^import\s[^;]*?\sfrom\s'([^']+)';$/gm)].map((m) => m[1]);
    assert.deepEqual(statiques.sort(), ['./competitions365.js', './direct365.js', './meta365.js']);
    assert.equal((lecteur.match(/^import\b/gm) ?? []).length, 3);
    const code = lecteur.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    assert.doesNotMatch(code, /\.statistiques\s*\(/);
    assert.doesNotMatch(code, /\brouvrir\b/);
    for (const t of [pur, lecteur]) assert.doesNotMatch(t, /\\u[0-9a-fA-F]{4}/);
  });
});

// ------------------------------------------------------------------ relecture du 30/12/2026, retenu 4 : les tirs au but vus

describe('le lecteur : les tirs au but vus (relecture du 30/12/2026, retenu 4 ; D5, règle 8)', () => {
  const EN_JEU_1_1 = { ...st(3, '2nd Half'), gameTime: 88, gameTimeDisplay: "88'", home: { score: 1 }, away: { score: 1 } };
  const SEANCE = { ...st(3, 'Penalties', 'Pen.'), gameTime: 120, gameTimeDisplay: "120'", home: { score: 4 }, away: { score: 3 } };
  const JUSTE_FINI_4_5 = { ...st(4, 'Just Ended'), gameTime: 120, gameTimeDisplay: '', home: { score: 4 }, away: { score: 5 } };
  const FINI_4_5 = { ...st(4, 'Ended'), gameTime: 120, gameTimeDisplay: '', home: { score: 4 }, away: { score: 5 } };

  test('vu aux tirs au but (liste) : « Just Ended » 4-5 puis « Ended » 4-5 rendus SANS score (null), le détail aussi ; témoin sans séance : « Just Ended » 2-1 garde son score', async () => {
    const suite = [EN_JEU_1_1, SEANCE, JUSTE_FINI_4_5, FINI_4_5];
    const { L, lire } = banc({ liste: (url, n) => ({ games: [jeu(suite[Math.min(n, suite.length) - 1])] }), stats: () => reponseStats({ ...JUSTE_FINI_4_5 }) });
    const [jeu11] = await lire(0);
    assert.deepEqual([jeu11.homeGoals, jeu11.awayGoals, jeu11.finished], [1, 1, false]);
    const [seance] = await lire(1);
    assert.deepEqual([seance.homeGoals, seance.awayGoals, seance.finished, seance.liveLabel], [null, null, false, 'Pen.']);
    const [justeFini] = await lire(2);
    assert.deepEqual([justeFini.finished, justeFini.homeGoals, justeFini.awayGoals], [true, null, null], 'la rangée « Just Ended » après la séance : score inconnu');
    const [fini] = await lire(3);
    assert.deepEqual([fini.finished, fini.homeGoals, fini.awayGoals], [true, null, null]);
    const d = await L.lireDetail('3650004000001');
    assert.deepEqual([d.finished, d.homeGoals, d.awayGoals], [true, null, null], 'le détail après la séance : score inconnu');

    // Témoin : sans séance vue, « Just Ended » garde le score publié (liste et détail).
    const t = banc({ liste: (url, n) => ({ games: [jeu(n === 1 ? { ...st(3, '2nd Half'), gameTime: 88, gameTimeDisplay: "88'" } : { ...st(4, 'Just Ended'), gameTime: 90, gameTimeDisplay: '' })] }), stats: () => reponseStats({ ...st(4, 'Just Ended'), home: { score: 3 } }) });
    await t.lire(0);
    const [temoin] = await t.lire(1);
    assert.deepEqual([temoin.finished, temoin.homeGoals, temoin.awayGoals], [true, 2, 1]);
    assert.equal((await t.L.lireDetail('3650004000001')).homeGoals, 3);
  });

  test('vu aux tirs au but par le DÉTAIL : la rangée suivante de la liste (« Just Ended » 4-5) est sans score ; un autre match du même lecteur garde le sien ; oublié 24 h après (la lecture qui oublie rend encore null, la suivante le score)', async () => {
    let enJeu = true;
    let lendemain = false;
    const autre = (sur) => jeu({ id: 4000002, homeCompetitor: { id: 9201, name: 'Club Gamma 365', score: 2 }, awayCompetitor: { id: 9202, name: 'Club Delta 365', score: 0 }, ...sur });
    // Le lendemain, la lecture ne couvre plus le 29/12 (joursDeLaListe365) : le même match y est daté du 30/12.
    const jour = (g) => (lendemain ? { ...g, startTime: '2026-12-30T20:45:00+00:00' } : g);
    const { L, lire } = banc({
      liste: () => ({ games: [jour(jeu(enJeu ? EN_JEU_1_1 : JUSTE_FINI_4_5)), jour(autre(enJeu ? {} : { ...st(4, 'Just Ended'), gameTime: 90, gameTimeDisplay: '' }))] }),
      stats: (gameId) => (gameId === 4000001 ? reponseStats({ ...SEANCE }) : reponseStats({ id: gameId }))
    });
    await lire(0);
    const d = await L.lireDetail('3650004000001');
    assert.deepEqual([d.started, d.finished, d.homeGoals], [true, false, null], 'le détail de la séance : score null (règle 7)');
    enJeu = false;
    const rangs = await lire(1);
    const a = rangs.find((r) => r.matchId === '3650004000001');
    const b = rangs.find((r) => r.matchId === '3650004000002');
    assert.deepEqual([a.finished, a.homeGoals, a.awayGoals], [true, null, null]);
    assert.deepEqual([b.finished, b.homeGoals, b.awayGoals], [true, 2, 0], 'l’autre match : son score');
    // 24 h après la première vue de la séance (+ 1 min) : cette lecture rend encore null, puis l'oublie ; la suivante, le score.
    lendemain = true;
    const [jourApres] = (await lire(24 * 60 + 1, '2026-12-30')).filter((r) => r.matchId === '3650004000001');
    assert.equal(jourApres.homeGoals, null);
    const [ensuite] = (await lire(24 * 60 + 2, '2026-12-30')).filter((r) => r.matchId === '3650004000001');
    assert.deepEqual([ensuite.homeGoals, ensuite.awayGoals], [4, 5]);
  });
});
