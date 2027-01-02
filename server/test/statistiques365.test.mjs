/**
 * Lot E2a (07/12/2026), conception E2a v2 § 2, § 3 et § 9 — la traduction PURE des statistiques d'équipe 365Scores
 * (server/src/data/sources365/statistiques365.js). Sans base, sans réseau, sans fichier écrit.
 *   node --test server/test/statistiques365.test.mjs        (depuis le dossier du code de la piste p-365)
 * Couvre : Traduction (20 réponses réelles de mesure-s12/brut, 20 compétitions, copiées dans
 * server/data/fixtures/365/statistiques/ : chaque colonne de la révision 1 égale la valeur publiée, relue ici à part),
 * Côté, Fin, Un seul camp, la forme, la lecture stricte des valeurs, la marque et la règle de reprise, les révisions.
 * Lot E2a-b (07/12, relecture du code E2a) : « Just Ended » et colonnes toujours publiées (I3), côté recoupé par le
 * score et un seul match dans « games » (m1), essais comptés par révision (I2 (d)).
 * Lot E2a-Q7 (07/12, décision de Pierre, Q7) : la famille des tirs dans la révision 1 (essais 1, 2, 5, 9 changés), et
 * l'essai 13 : tirs écrits pour une réponse qui les porte, clé absente → NULL, pas de famille à moitié, xG toujours NULL.
 * Lot Q6 (13/12, accord de Pierre, question 6 ; révision 2 : les attendus) : essais 1, 2, 5, 8, 9, 13 changés (la révision
 * en cours est la 2 ; l'essai 13 dit maintenant les attendus écrits) ; essais Q1 à Q10 ajoutés (D1, D2, m5, m4, Q5 et le
 * lecteur de m4 par casStatistiques365 — controleDesReglements.js est pur, sans base —, m8 c, m8 b, D6 deux fois, D5).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REVISION_365, COLONNES_365, EXCLUSIONS_365, MOTIFS_STATISTIQUES_365, ESSAIS_MAX_STATS_365, DELAI_REPRISE_STATS_365_MS,
  adresseStatistiques365, colonnesPermises365, colonnesAEcrire365, lireValeur365, traduireStatistiques365,
  marqueStatistiques365, aReprendre365, COLONNES_TOUJOURS_365, ATTENTE_COLONNES_365_MS
} from '../src/data/sources365/statistiques365.js';
// Lot Q6 : imports AJOUTÉS (les fonctions de la révision 2) ; casStatistiques365 et texteStatistiques365 viennent de
// controleDesReglements.js, pur (sa seule base passe par un paramètre openDb, jamais appelé ici).
import {
  LIGUES_SANS_XG_365, ANCRE_ATTENDUS_365, PLAFOND_VALEUR_365, colonnePermise365, fauteDeValeur365, fauteDeDate365,
  revisionEcrite365, estRelecture365, relecturePermise365, revisionDesAttendus365
} from '../src/data/sources365/statistiques365.js';
import { casStatistiques365, texteStatistiques365 } from '../src/data/sources365/controleDesReglements.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(ICI, '..', 'data', 'fixtures', '365', 'statistiques');
const lire = (id) => JSON.parse(fs.readFileSync(path.join(FIXTURES, `stats-${id}.json`), 'utf8'));
const copie = (x) => JSON.parse(JSON.stringify(x));
const IDS = fs.readdirSync(FIXTURES).map((f) => Number(/^stats-(\d+)\.json$/.exec(f)?.[1])).filter(Boolean).sort((a, b) => a - b);
/** La fin de la rangée (meta.reason) des deux réponses qui ne finissent pas à la 90e, lue dans leur statusText. */
const FINS = { 4845106: 'afterpenalties', 4882336: 'afterextra' };

/**
 * La révision 1 de la consigne (identifiants relevés sur les 495 réponses du 05/12), recopiée ici à part. Lot E2a-Q7 :
 * + la famille des tirs, entière (identifiants et libellés revérifiés sur les 20 réponses et les 495, 07/12).
 */
const REVISION_1 = [
  ['corner_kicks', 8, 'Corners', 'entier'],
  ['offsides', 9, 'Offsides', 'entier'],
  ['red_cards', 2, 'Red Cards', 'entier'],
  ['fouls', 12, 'Fouls', 'entier'],
  ['woodwork', 25, 'Hit Woodwork', 'entier'],
  ['throw_ins', 15, 'Throw-Ins', 'entier'],
  ['goalkeeper_saves', 23, 'Goalkeeper Saves', 'entier'],
  ['ball_possession', 10, 'Possession', 'pourcentage'],
  ['free_kicks', 13, 'Free Kicks', 'entier'],
  ['total_shots', 3, 'Total Shots', 'entier'],
  ['shots_on_goal', 4, 'Shots On Target', 'entier'],
  ['shots_off_goal', 5, 'Shots Off Target', 'entier'],
  ['blocked_shots', 6, 'Shots Blocked', 'entier'],
  ['shots_insidebox', 146, 'Shots Inside The Box', 'entier'],
  ['shots_outsidebox', 147, 'Shots Outside The Box', 'entier']
];
const IDS_TIRS = [3, 4, 5, 6, 146, 147];
const TIRS = REVISION_1.filter(([, id]) => IDS_TIRS.includes(id)).map(([c]) => c);
/**
 * Lot Q6 (D1, D6) : les attendus de la révision 2, recopiés ici à part (identifiants et libellés relevés sur les réponses
 * de novembre, mesure du 05/12 ; ordre de la table : xG, xG cadré, passes décisives attendues).
 */
const ATTENDUS = [
  ['expected_goals', 76, 'Expected Goals', 'decimal'],
  ['xgot', 79, 'Expected Goals On Target', 'decimal'],
  ['expected_assists', 78, 'Expected Assists', 'decimal']
];
const REVISION_2 = [...REVISION_1, ...ATTENDUS];
const RUSSIE = 'Premier League - Russia';
const PORTUGAL = 'Primeira Liga - Portugal';
/** La valeur publiée, relue SANS le module : un texte d'entiers, « 52% », ou (lot Q6) un décimal « 1.52 » ; le reste → null. */
function publiee(reponse, id, campId, lecture) {
  const s = reponse.statistics.find((x) => x.id === id && x.competitorId === campId);
  if (!s || typeof s.value !== 'string') return null;
  if (lecture === 'pourcentage') return /^\d+%$/.test(s.value) ? Number(s.value.slice(0, -1)) : null;
  if (lecture === 'decimal') return /^\d+(\.\d+)?$/.test(s.value) ? Number(s.value) : null;
  return /^\d+$/.test(s.value) ? Number(s.value) : null;
}

test('1. Traduction : 20 réponses réelles de 20 compétitions — les 18 colonnes de la révision 2 (les 9, les tirs de Q7, les attendus de Q6) égalent la valeur publiée, et rien d’autre n’est rendu', () => {
  assert.equal(IDS.length, 20, '20 réponses copiées');
  const competitions = new Set(IDS.map((id) => lire(id).games[0].competitionId));
  assert.equal(competitions.size, 20, '20 compétitions différentes');
  let valeurs = 0;
  let nulles = 0;
  for (const id of IDS) {
    const r = lire(id);
    const g = r.games[0];
    const t = traduireStatistiques365(r, { gameId: id, finDeLaRangee: FINS[id] ?? null });
    assert.equal(t.etat, 'ecrit', `${id} : ${t.motif} ${t.detail ?? ''}`);
    assert.equal(t.motif, null);
    for (const [camp, campId] of [['home', g.homeCompetitor.id], ['away', g.awayCompetitor.id]]) {
      // Lot Q6 : la révision en cours est la 2 — les 15 de la révision 1 et les 3 attendus ; jamais les cartons jaunes.
      assert.deepEqual(Object.keys(t[camp]).sort(), REVISION_2.map(([c]) => c).sort(), `${id} ${camp} : les 18 colonnes (tirs et attendus compris), ni cartons jaunes`);
      for (const [colonne, sid, , lecture] of REVISION_2) {
        const attendu = publiee(r, sid, campId, lecture);
        assert.equal(t[camp][colonne], attendu, `${id} ${camp} ${colonne}`);
        if (attendu === null) nulles += 1;
        else valeurs += 1;
      }
    }
    // Une valeur publiée sans texte lisible est dite, jamais écrite (4891701 : poteau d'un camp sans « value »).
    const sansTexte = r.statistics.filter((s) => REVISION_2.some(([, sid]) => sid === s.id) && typeof s.value !== 'string');
    assert.equal(t.illisibles.length, sansTexte.length, `${id} : illisibles`);
    // Lot Q6 : la révision 1, demandée exprès, rend toujours ses 15 colonnes seules.
    assert.deepEqual(Object.keys(traduireStatistiques365(r, { gameId: id, finDeLaRangee: FINS[id] ?? null, revision: 1 }).home).sort(), REVISION_1.map(([c]) => c).sort(), `${id} : révision 1`);
  }
  assert.ok(valeurs > 300, `des chiffres relus (${valeurs})`);
  assert.ok(nulles > 0, 'des colonnes absentes restent NULL (poteaux non publiés : Serie A, Ligue 1, EPL…)');
  // Les cas limites copiés exprès.
  const lettonie = traduireStatistiques365(lire(4663446), { gameId: 4663446 });
  assert.equal(lettonie.home.red_cards, null, 'Lettonie : pas de carton rouge publié → NULL, jamais 0');
  assert.equal(lettonie.home.woodwork, null);
  const argentine = traduireStatistiques365(lire(4891701), { gameId: 4891701 });
  assert.deepEqual(argentine.illisibles.map((x) => x.colonne), ['woodwork']);
  assert.equal(lire(4732631).statistics.find((s) => s.id === 10 && s.competitorId === 308).value, '46%');
  assert.equal(traduireStatistiques365(lire(4732631), { gameId: 4732631 }).home.ball_possession, 46, '« 46% » → 46 (REAL)');
});

test('2. Table des colonnes : 15 en révision 1 (les 9 de la consigne et la famille des tirs, Q7, entière), attendus (Q6) en révision 2, jamais les jaunes (1) ni les erreurs (66)', () => {
  assert.equal(REVISION_365, 2, 'lot Q6 (D1) : la révision en cours est la 2');
  const r1 = COLONNES_365.filter((l) => l.revision === 1);
  assert.deepEqual(r1.map((l) => [l.colonne, l.id, l.libelle, l.lecture]), REVISION_1);
  assert.deepEqual(colonnesPermises365({ revision: 1 }), REVISION_1.map(([c]) => c));
  const tirs = COLONNES_365.filter((l) => l.famille === 'tirs');
  assert.deepEqual(tirs.map((l) => l.id).sort((a, b) => a - b), IDS_TIRS);
  // Lot E2a-Q7 : la famille entière dans la révision 1 livrée (pas de « tirs hors cadre » sans « tirs »).
  assert.deepEqual(tirs.map((l) => l.revision), [1, 1, 1, 1, 1, 1], 'les tirs (Q7) : toute la famille en révision 1');
  const attendus = COLONNES_365.filter((l) => l.famille === 'attendus');
  assert.deepEqual(attendus.map((l) => l.id).sort((a, b) => a - b), [76, 78, 79]);
  for (const l of attendus) assert.equal(l.revision, 2, `${l.colonne} : permise à partir de la révision 2 (Q6, D1)`);
  assert.ok(!COLONNES_365.some((l) => l.id === 1 || l.id === 66), 'jamais les cartons jaunes (1) ni les erreurs menant à un but (66)');
  assert.deepEqual(colonnesPermises365({ revision: 99 }), REVISION_2.map(([c]) => c), 'une révision future ne permet rien de plus tant que la table ne le dit pas');
  // Lot Q6 (D2) : la révision 2 exclut le xG et le xG cadré en Russie et au Portugal (jamais les passes attendues).
  assert.deepEqual(EXCLUSIONS_365, { 1: {}, 2: { expected_goals: [RUSSIE, PORTUGAL], xgot: [RUSSIE, PORTUGAL] } });
  assert.equal(adresseStatistiques365(4732631), 'https://webws.365scores.com/web/game/stats/?games=4732631');
  // Une réponse qui publie les tirs, xG, jaunes et erreurs : les tirs et (lot Q6) les attendus sont rendus, rien d'autre.
  const r = lire(4746054);
  assert.ok(r.statistics.some((s) => s.id === 3) && r.statistics.some((s) => s.id === 1) && r.statistics.some((s) => s.id === 76), 'la réponse publie bien des tirs, des jaunes et le xG');
  const t = traduireStatistiques365(r, { gameId: 4746054 });
  for (const c of ['total_shots', 'shots_on_goal', 'expected_goals']) assert.equal(typeof t.home[c], 'number', c);
  assert.ok(!Object.hasOwn(t.home, 'yellow_cards'), 'yellow_cards');
});

test('3. Côté : les chiffres suivent competitorId, jamais l’ordre de la liste ; isHomeAwayInverted ≠ false ou un club inconnu → refus camp-inconnu', () => {
  const r = lire(4732631);
  const base = traduireStatistiques365(r, { gameId: 4732631 });
  assert.notDeepEqual(base.home, base.away, 'deux camps différents');
  // L'ordre de la liste ne compte pas.
  const inverse = copie(r);
  inverse.statistics.reverse();
  assert.deepEqual(traduireStatistiques365(inverse, { gameId: 4732631 }), base);
  // Les clubs échangés dans « games » : les chiffres changent de camp.
  const echange = copie(r);
  const g = echange.games[0];
  [g.homeCompetitor, g.awayCompetitor] = [g.awayCompetitor, g.homeCompetitor];
  const t = traduireStatistiques365(echange, { gameId: 4732631 });
  assert.equal(t.etat, 'ecrit');
  assert.deepEqual([t.home, t.away], [base.away, base.home]);
  // Un côté qui ne se lit pas : refus.
  for (const v of [true, undefined, null, 'false']) {
    const x = copie(r);
    if (v === undefined) delete x.games[0].isHomeAwayInverted;
    else x.games[0].isHomeAwayInverted = v;
    const u = traduireStatistiques365(x, { gameId: 4732631 });
    assert.deepEqual([u.etat, u.motif], ['refus', 'camp-inconnu'], `isHomeAwayInverted = ${JSON.stringify(v)}`);
    assert.deepEqual([u.home, u.away], [{}, {}]);
  }
  const autre = copie(r);
  autre.statistics.find((s) => s.id === 8).competitorId = 999999;
  assert.deepEqual([traduireStatistiques365(autre, { gameId: 4732631 }).etat, traduireStatistiques365(autre, { gameId: 4732631 }).motif], ['refus', 'camp-inconnu']);
  const memeClub = copie(r);
  memeClub.games[0].awayCompetitor.id = memeClub.games[0].homeCompetitor.id;
  assert.equal(traduireStatistiques365(memeClub, { gameId: 4732631 }).motif, 'camp-inconnu');
});

test('4. Fin : la fin de la réponse doit égaler celle de la rangée (meta.reason) ; « justEnded » → attendre ; un match non fini → refus fin-differente', () => {
  const et = lire(4882336);
  assert.equal(et.games[0].statusText, 'After ET');
  assert.equal(traduireStatistiques365(et, { gameId: 4882336, finDeLaRangee: 'afterextra' }).etat, 'ecrit');
  for (const fin of [null, 'afterpenalties']) {
    const t = traduireStatistiques365(et, { gameId: 4882336, finDeLaRangee: fin });
    assert.deepEqual([t.etat, t.motif], ['refus', 'fin-differente'], `rangée ${fin ?? 'fin normale'}`);
  }
  const tab = lire(4845106);
  assert.equal(traduireStatistiques365(tab, { gameId: 4845106, finDeLaRangee: 'afterpenalties' }).etat, 'ecrit');
  assert.equal(traduireStatistiques365(tab, { gameId: 4845106, finDeLaRangee: 'afterextra' }).motif, 'fin-differente');
  const normale = lire(4732631);
  assert.equal(traduireStatistiques365(normale, { gameId: 4732631, finDeLaRangee: 'afterextra' }).motif, 'fin-differente');
  // Tout juste fini : relu plus tard, sans marque (jamais un refus).
  const juste = copie(normale);
  juste.games[0].justEnded = true;
  assert.deepEqual([traduireStatistiques365(juste, { gameId: 4732631 }).etat, traduireStatistiques365(juste, { gameId: 4732631 }).motif], ['attendre', 'juste-fini']);
  // Pas fini : à venir, en cours, libellé inconnu.
  for (const [statusText, statusGroup] of [['Scheduled', 2], ['45\'', 3], ['', 4], ['Abandoned', 4]]) {
    const x = copie(normale);
    Object.assign(x.games[0], { statusText, statusGroup });
    const t = traduireStatistiques365(x, { gameId: 4732631 });
    assert.deepEqual([t.etat, t.motif], ['refus', 'fin-differente'], `statusText « ${statusText} »`);
  }
});

test('5. Un seul camp : un seul club publié → refus un-seul-camp ; aucune statistique → vide ; aucune valeur permise → vide ; valeurs toutes illisibles → refus', () => {
  const r = lire(4732631);
  const homeId = r.games[0].homeCompetitor.id;
  const seul = copie(r);
  seul.statistics = seul.statistics.filter((s) => s.competitorId === homeId);
  const t = traduireStatistiques365(seul, { gameId: 4732631 });
  assert.deepEqual([t.etat, t.motif, t.home, t.away], ['refus', 'un-seul-camp', {}, {}]);
  const rien = copie(r);
  rien.statistics = [];
  assert.deepEqual([traduireStatistiques365(rien, { gameId: 4732631 }).etat, traduireStatistiques365(rien, { gameId: 4732631 }).motif], ['vide', 'sans-statistiques']);
  delete rien.statistics;
  assert.equal(traduireStatistiques365(rien, { gameId: 4732631 }).motif, 'sans-statistiques');
  // Seulement des statistiques hors de la révision (jaunes… ; depuis le lot E2a-Q7 les tirs sont dans la révision 1, et
  // depuis le lot Q6 les attendus dans la révision 2 : retirés ici avec les 9 autres) : rien à écrire.
  const horsRevision = copie(r);
  horsRevision.statistics = horsRevision.statistics.filter((s) => !REVISION_2.some(([, id]) => id === s.id));
  assert.ok(horsRevision.statistics.length > 0);
  assert.deepEqual([traduireStatistiques365(horsRevision, { gameId: 4732631 }).etat, traduireStatistiques365(horsRevision, { gameId: 4732631 }).motif], ['vide', 'aucune-valeur']);
  const illisibles = copie(r);
  for (const s of illisibles.statistics) if (REVISION_2.some(([, id]) => id === s.id)) s.value = '—';
  const u = traduireStatistiques365(illisibles, { gameId: 4732631 });
  assert.deepEqual([u.etat, u.motif], ['refus', 'valeurs-illisibles']);
  assert.ok(u.illisibles.length >= 9);
});

test('6. Forme : identifiant permis sous un autre libellé, libellé connu sous un autre identifiant, identifiant en double → refus forme-inconnue ; autre match → refus autre-match', () => {
  const r = lire(4732631);
  const cas = [
    ['libellé changé', (x) => { x.statistics.find((s) => s.id === 8).name = 'Corner Kicks'; }],
    ['libellé sous un autre identifiant', (x) => { const s = x.statistics.find((y) => y.id === 8); s.id = 800; }],
    ['identifiant en double', (x) => { x.statistics.push({ ...x.statistics.find((s) => s.id === 8) }); }]
  ];
  for (const [nom, changer] of cas) {
    const x = copie(r);
    changer(x);
    const t = traduireStatistiques365(x, { gameId: 4732631 });
    assert.deepEqual([t.etat, t.motif], ['refus', 'forme-inconnue'], nom);
  }
  assert.deepEqual([traduireStatistiques365(r, { gameId: 4732632 }).etat, traduireStatistiques365(r, { gameId: 4732632 }).motif], ['refus', 'autre-match']);
  for (const x of [null, [], 'texte', 3]) assert.equal(traduireStatistiques365(x, { gameId: 4732631 }).motif, 'forme-inconnue');
  assert.equal(traduireStatistiques365({ statistics: r.statistics }, { gameId: 4732631 }).motif, 'camp-inconnu', 'sans « games », le côté ne se lit pas');
  for (const t of [traduireStatistiques365(null, { gameId: 1 }), traduireStatistiques365(r, { gameId: 4732631 })]) {
    assert.ok(t.motif === null || MOTIFS_STATISTIQUES_365.includes(t.motif), `motif figé : ${t.motif}`);
  }
});

test('7. Lecture stricte des valeurs : entiers, pourcentage 0 à 100, décimaux ; tout le reste illisible (jamais 0)', () => {
  assert.deepEqual(lireValeur365('7', 'entier'), { valeur: 7 });
  assert.deepEqual(lireValeur365('0', 'entier'), { valeur: 0 });
  assert.deepEqual(lireValeur365('52%', 'pourcentage'), { valeur: 52 });
  assert.deepEqual(lireValeur365('100%', 'pourcentage'), { valeur: 100 });
  assert.deepEqual(lireValeur365('1.37', 'decimal'), { valeur: 1.37 });
  for (const [brut, lecture] of [['', 'entier'], ['7.5', 'entier'], ['-1', 'entier'], ['52', 'pourcentage'], ['101%', 'pourcentage'], ['52.5%', 'pourcentage'], [' 7', 'entier'], ['1,37', 'decimal'], [7, 'entier'], [null, 'entier'], [undefined, 'entier']]) {
    const lu = lireValeur365(brut, lecture);
    assert.ok(Object.hasOwn(lu, 'illisible') && !Object.hasOwn(lu, 'valeur'), `${JSON.stringify(brut)} (${lecture})`);
  }
});

test('8. Marque et règle de reprise (I3) : essais comptés, 24 h, 2 essais au plus ; « ecrit » repris seulement sous une révision plus récente', () => {
  const t = Date.parse('2026-12-07T12:00:00.000Z');
  const le = (h) => new Date(t - h * 3_600_000).toISOString();
  assert.equal(ESSAIS_MAX_STATS_365, 2);
  assert.equal(DELAI_REPRISE_STATS_365_MS, 24 * 3_600_000);
  const m1 = marqueStatistiques365({ etat: 'vide', motif: 'sans-statistiques', avant: null, le: le(0), gameId: '4732631', revision: 1 });
  assert.deepEqual(m1, { etat: 'vide', motif: 'sans-statistiques', essais: 1, le: le(0), gameId: 4732631, revision: 1 });
  // Lot Q6 : la révision 1 passée exprès (la révision par défaut est maintenant la 2, où les essais repartiraient de 1).
  const m2 = marqueStatistiques365({ etat: 'refus', motif: 'camp-inconnu', avant: m1, le: le(0), gameId: 4732631, revision: 1 });
  assert.equal(m2.essais, 2);
  const e = marqueStatistiques365({ etat: 'ecrit', motif: 'ignoré', avant: m2, le: le(0), gameId: 4732631, revision: 1 });
  assert.deepEqual([e.etat, e.motif, e.essais, e.revision], ['ecrit', null, 3, 1]);
  assert.throws(() => marqueStatistiques365({ etat: 'attendre', le: le(0), gameId: 1 }), /impossible/);
  const reprend = (m, h = 0, revision = 1) => aReprendre365(m, { revision, maintenant: t + h * 3_600_000 });
  assert.equal(reprend(null), true, 'sans marque : oui');
  assert.equal(reprend(undefined), true);
  assert.equal(reprend({ ...m1, le: le(23) }), false, 'vide posée il y a 23 h : non');
  assert.equal(reprend({ ...m1, le: le(24) }), true, 'vide posée il y a 24 h : oui');
  assert.equal(reprend({ ...m2, le: le(48) }), false, '2 essais : plus jamais');
  // Lot E2a-b (I2 (d)) : une marque sans révision compte comme révision 0 (comme « ecrit », et comme le COALESCE du
  // SQL) et revient ; les règles des essais et de la date se regardent donc sous la révision en cours.
  assert.equal(reprend({ etat: 'refus', essais: 1, le: le(30), revision: 1 }), true);
  assert.equal(reprend({ etat: 'refus', le: le(30), revision: 1 }), true, 'essais absent = 0');
  assert.equal(reprend({ etat: 'refus', le: le(1), revision: 1 }), false, 'essais absent, posée il y a 1 h : non');
  assert.equal(reprend({ etat: 'vide', essais: 1, le: 'pas une date', revision: 1 }), false);
  assert.equal(reprend({ etat: 'vide', essais: 2, le: le(1) }), true, 'sans révision : révision 0, elle revient');
  assert.equal(reprend({ ...e, revision: 1 }), false, 'écrite sous la révision en cours : non');
  assert.equal(reprend({ ...e, revision: 1 }, 0, 2), true, 'révision 2 : la rangée revient');
  assert.equal(reprend({ etat: 'attendre' }), false, 'une autre forme : non');
  assert.equal(reprend('ecrit'), false);
});

test('9. Révisions (I1) : la révision 2 n’écrit que ses colonnes neuves ; une exclusion de compétition retire la colonne et la compte', () => {
  // Lot E2a-Q7 : les tirs sont dans la révision 1. Lot Q6 : la VRAIE table met les trois attendus en révision 2 (la table
  // fabriquée d'avant, xG seul en révision 2, garde l'essai d'une révision neuve à une seule colonne).
  const table = COLONNES_365.map((l) => (l.famille === 'attendus' && l.colonne !== 'expected_goals' ? { ...l, revision: null } : l));
  assert.deepEqual(colonnesAEcrire365({ revision: 1, avant: null, colonnes: table }), { ecrire: REVISION_1.map(([c]) => c), exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, colonnes: table }), { ecrire: ['expected_goals'], exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 2, colonnes: table }), { ecrire: [], exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: null, colonnes: table }).ecrire, [...REVISION_1.map(([c]) => c), 'expected_goals']);
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1 }), { ecrire: ATTENDUS.map(([c]) => c), exclues: [] }, 'la vraie table : les trois attendus');
  const exclusions = { 1: { woodwork: ['Premier League'] } };
  const x = colonnesAEcrire365({ revision: 1, avant: null, league: 'Premier League', exclusions });
  assert.deepEqual(x.exclues, ['woodwork']);
  assert.ok(!x.ecrire.includes('woodwork'));
  assert.ok(colonnesAEcrire365({ revision: 1, avant: null, league: 'Serie A', exclusions }).ecrire.includes('woodwork'));
  // La traduction sous une table de révision 2 rend aussi la colonne neuve.
  const t = traduireStatistiques365(lire(4746054), { gameId: 4746054, revision: 2, colonnes: table });
  assert.equal(typeof t.home.expected_goals, 'number');
  assert.equal(traduireStatistiques365(lire(4746054), { gameId: 4746054, revision: 1, colonnes: table }).home.expected_goals, undefined);
});

test('10. Lot E2a-b (I3) : « Just Ended » → attendre ; une des 7 colonnes toujours publiées absente → attendre avant 24 h, écrit après (dit dans « manquantes ») ; les autres colonnes n’attendent pas', () => {
  assert.deepEqual([...COLONNES_TOUJOURS_365], ['corner_kicks', 'offsides', 'fouls', 'throw_ins', 'goalkeeper_saves', 'ball_possession', 'free_kicks']);
  assert.equal(ATTENTE_COLONNES_365_MS, 24 * 3_600_000);
  const H = 3_600_000;
  const r = lire(4732631);
  for (const champ of ['statusText', 'shortStatusText']) {
    const x = copie(r);
    x.games[0][champ] = 'Just Ended';
    const t = traduireStatistiques365(x, { gameId: 4732631 });
    assert.deepEqual([t.etat, t.motif], ['attendre', 'juste-fini'], champ);
  }
  const entiere = traduireStatistiques365(r, { gameId: 4732631, ageMs: 3 * H });
  assert.deepEqual([entiere.etat, entiere.manquantes], ['ecrit', []], 'les 7 publiées : écrit dès 3 h');
  const sansCorners = copie(r);
  sansCorners.statistics = sansCorners.statistics.filter((s) => s.id !== 8);
  const jeune = traduireStatistiques365(sansCorners, { gameId: 4732631, ageMs: 3 * H });
  assert.deepEqual([jeune.etat, jeune.motif, jeune.manquantes], ['attendre', 'colonnes-manquantes', [{ camp: 'home', colonne: 'corner_kicks' }, { camp: 'away', colonne: 'corner_kicks' }]]);
  for (const ageMs of [24 * H, 25 * H, null]) {
    const t = traduireStatistiques365(sansCorners, { gameId: 4732631, ageMs });
    assert.deepEqual([t.etat, t.home.corner_kicks, t.away.corner_kicks, t.home.ball_possession, t.manquantes.length], ['ecrit', null, null, 46, 2], `âge ${ageMs}`);
  }
  const unCamp = copie(r);
  unCamp.statistics = unCamp.statistics.filter((s) => !(s.id === 13 && s.competitorId === 229));
  assert.deepEqual(traduireStatistiques365(unCamp, { gameId: 4732631, ageMs: 3 * H }).manquantes, [{ camp: 'away', colonne: 'free_kicks' }]);
  const sansRouges = copie(r);
  assert.ok(sansRouges.statistics.some((s) => s.id === 2), 'les cartons rouges sont publiés dans cette réponse');
  sansRouges.statistics = sansRouges.statistics.filter((s) => s.id !== 2);
  assert.deepEqual([traduireStatistiques365(sansRouges, { gameId: 4732631, ageMs: 3 * H }).etat], ['ecrit'], 'une colonne hors des 7 (rouges) n’attend pas');
});

test('11. Lot E2a-b (m1) : le côté recoupé par le score de la rangée — à l’envers et non nul → refus camp-inverse ; nul, score absent ou rangée sans score : aucun recoupement ; plus d’un match dans « games » → camp-inconnu', () => {
  const r = lire(4732631); // Venezia (308) 2 – Udinese (229) 1
  const avec = (score, x = r) => traduireStatistiques365(x, { gameId: 4732631, scoreDeLaRangee: score });
  assert.ok(MOTIFS_STATISTIQUES_365.includes('camp-inverse'));
  assert.equal(avec({ home: 2, away: 1 }).etat, 'ecrit');
  assert.deepEqual([avec({ home: 1, away: 2 }).etat, avec({ home: 1, away: 2 }).motif], ['refus', 'camp-inverse']);
  assert.equal(avec({ home: '1', away: '2' }).motif, 'camp-inverse', 'un score en texte d’entiers se lit aussi');
  const echangee = copie(r);
  const g = echangee.games[0];
  [g.homeCompetitor, g.awayCompetitor] = [g.awayCompetitor, g.homeCompetitor];
  assert.equal(avec({ home: 2, away: 1 }, echangee).motif, 'camp-inverse', 'la même réponse aux deux clubs échangés → refus');
  for (const score of [null, { home: null, away: null }, { home: 2 }, { home: -1, away: 1 }]) assert.equal(avec(score, echangee).etat, 'ecrit', JSON.stringify(score));
  const nul = copie(echangee);
  nul.games[0].homeCompetitor.score = 1;
  nul.games[0].awayCompetitor.score = 1;
  assert.equal(avec({ home: 1, away: 1 }, nul).etat, 'ecrit', 'un nul inversé reste indétectable');
  const sansScore = copie(echangee);
  delete sansScore.games[0].homeCompetitor.score;
  assert.equal(avec({ home: 2, away: 1 }, sansScore).etat, 'ecrit', 'score de la réponse absent : aucun recoupement');
  const deux = copie(r);
  deux.games.push(copie(deux.games[0]));
  assert.deepEqual([avec(null, deux).etat, avec(null, deux).motif], ['refus', 'camp-inconnu']);
});

test('12. Lot E2a-b (I2 (d)) : essais comptés par révision — une marque « vide » / « refus » d’une révision plus ancienne revient ; la nouvelle repart à 1 essai, puis 24 h et 2 essais sous la révision en cours', () => {
  const t = Date.parse('2026-12-07T12:00:00.000Z');
  const H = 3_600_000;
  const le = (h) => new Date(t + h * H).toISOString();
  const vieille = { etat: 'refus', motif: 'un-seul-camp', essais: 2, le: le(-1), gameId: 4732631, revision: 1 };
  assert.equal(aReprendre365(vieille, { revision: 1, maintenant: t }), false, 'révision 1 : 2 essais, plus jamais');
  assert.equal(aReprendre365(vieille, { revision: 2, maintenant: t }), true, 'révision 2 : la rangée revient');
  assert.equal(aReprendre365({ ...vieille, etat: 'vide', motif: 'sans-statistiques' }, { revision: 2, maintenant: t }), true);
  assert.equal(aReprendre365({ ...vieille, revision: undefined }, { revision: 2, maintenant: t }), true, 'sans révision : révision 0');
  const neuve = marqueStatistiques365({ etat: 'refus', motif: 'un-seul-camp', avant: vieille, le: le(0), gameId: 4732631, revision: 2 });
  assert.deepEqual([neuve.essais, neuve.revision], [1, 2], 'essais comptés par révision');
  assert.equal(aReprendre365(neuve, { revision: 2, maintenant: t + 23 * H }), false, 'puis 24 h');
  assert.equal(aReprendre365(neuve, { revision: 2, maintenant: t + 24 * H }), true);
  const seconde = marqueStatistiques365({ etat: 'refus', motif: 'un-seul-camp', avant: neuve, le: le(24), gameId: 4732631, revision: 2 });
  assert.equal(seconde.essais, 2);
  assert.equal(aReprendre365(seconde, { revision: 2, maintenant: t + 100 * H }), false, 'puis 2 essais sous la révision 2 : plus jamais');
  // En révision 1, rien ne change : la même révision cumule.
  assert.equal(marqueStatistiques365({ etat: 'vide', motif: 'sans-statistiques', avant: { ...vieille, essais: 1 }, le: le(0), gameId: 4732631, revision: 1 }).essais, 2);
});

test('13. Lot E2a-Q7 (décision de Pierre, Q7) : les tirs écrits pour une réponse qui les porte ; clé absente → NULL, jamais 0 ; pas de famille à moitié (sans « Total Shots », les autres tirs du camp restent NULL et le camp est dit) ; le xG écrit depuis le lot Q6', () => {
  const H = 3_600_000;
  const RIEN = [null, null, null, null, null, null];
  // Témoin chiffré : Venezia (308) – Udinese (229), relu à la main dans la réponse (ids 3, 4, 5, 6, 146, 147).
  const r = lire(4732631);
  const t = traduireStatistiques365(r, { gameId: 4732631 });
  assert.equal(t.etat, 'ecrit');
  assert.deepEqual(TIRS.map((c) => t.home[c]), [15, 4, 6, 5, 10, 5], 'Venezia : tirs, cadrés, hors cadre, contrés, dans la surface, hors de la surface');
  assert.deepEqual(TIRS.map((c) => t.away[c]), [13, 5, 4, 4, 9, 4], 'Udinese');
  assert.deepEqual(t.manquantes, []);
  assert.ok(r.statistics.some((s) => s.id === 76), 'la réponse publie le xG');
  // Lot Q6 (D1) : les attendus sont rendus (relus à la main dans la réponse : 76, 79, 78) ; l'essai Q1 les garde en détail.
  assert.deepEqual([t.home.expected_goals, t.away.expected_goals], [1.52, 1.03], 'xG de Venezia et d’Udinese');
  // Clé absente → NULL, jamais 0 : 146 et 147 ne sont pas publiés en Ekstraklasa (4736353) ni en League Two (4747319).
  for (const id of [4736353, 4747319]) {
    const x = traduireStatistiques365(lire(id), { gameId: id });
    assert.equal(x.etat, 'ecrit', String(id));
    for (const camp of ['home', 'away']) {
      assert.equal(typeof x[camp].total_shots, 'number', `${id} ${camp}`);
      assert.deepEqual([x[camp].shots_insidebox, x[camp].shots_outsidebox], [null, null], `${id} ${camp} : non publiés → NULL`);
    }
    assert.deepEqual(x.manquantes, [], `${id} : une colonne de tirs non publiée n’est pas une famille à moitié`);
  }
  // Un « 0 » publié est un 0.
  const zero = copie(r);
  for (const [id, valeur] of [[4, '0'], [5, '10']]) zero.statistics.find((s) => s.id === id && s.competitorId === 308).value = valeur; // lot CQ-2 : 0 + 10 + 5 = 15 tirs, un détail juste
  assert.equal(traduireStatistiques365(zero, { gameId: 4732631 }).home.shots_on_goal, 0);
  // Pas de famille à moitié : « Total Shots » retiré pour Venezia → les autres tirs de Venezia restent NULL, Udinese intacte,
  // les autres familles écrites, et le camp est dit dans « manquantes » (l'étape le compte « écrit sans tirs »).
  const sansTotal = copie(r);
  sansTotal.statistics = sansTotal.statistics.filter((s) => !(s.id === 3 && s.competitorId === 308));
  assert.ok(sansTotal.statistics.some((s) => s.id === 5 && s.competitorId === 308), '« Shots Off Target » reste publié pour Venezia');
  const coupee = traduireStatistiques365(sansTotal, { gameId: 4732631 });
  assert.equal(coupee.etat, 'ecrit');
  assert.deepEqual(TIRS.map((c) => coupee.home[c]), RIEN, 'Venezia : aucun tir sans « Total Shots »');
  assert.deepEqual(TIRS.map((c) => coupee.away[c]), [13, 5, 4, 4, 9, 4], 'Udinese : intacte');
  assert.deepEqual([coupee.home.corner_kicks, coupee.away.corner_kicks], [3, 7], 'les autres familles restent écrites');
  assert.deepEqual(coupee.manquantes, [{ camp: 'home', colonne: 'total_shots' }]);
  // … et, comme une colonne toujours publiée, la réponse attend tant que le match a moins de 24 h.
  const jeune = traduireStatistiques365(sansTotal, { gameId: 4732631, ageMs: 3 * H });
  assert.deepEqual([jeune.etat, jeune.motif, jeune.manquantes], ['attendre', 'colonnes-manquantes', [{ camp: 'home', colonne: 'total_shots' }]]);
  // « Total Shots » illisible pour Udinese : la valeur est dite illisible, et la famille d'Udinese est coupée.
  const illisible = copie(r);
  illisible.statistics.find((s) => s.id === 3 && s.competitorId === 229).value = '—';
  const u = traduireStatistiques365(illisible, { gameId: 4732631 });
  assert.equal(u.etat, 'ecrit');
  assert.deepEqual(u.illisibles, [{ camp: 'away', colonne: 'total_shots', valeur: '—' }]);
  assert.deepEqual(TIRS.map((c) => u.away[c]), RIEN, 'Udinese : aucun tir sans « Total Shots » lisible');
  assert.deepEqual(TIRS.map((c) => u.home[c]), [15, 4, 6, 5, 10, 5], 'Venezia : intacte');
  assert.deepEqual(u.manquantes, [{ camp: 'away', colonne: 'total_shots' }]);
  // Aucun tir du tout : rien à couper, rien de dit (une famille absente n'est pas une famille à moitié).
  const sansTirs = copie(r);
  sansTirs.statistics = sansTirs.statistics.filter((s) => !IDS_TIRS.includes(s.id));
  const v = traduireStatistiques365(sansTirs, { gameId: 4732631, ageMs: 3 * H });
  assert.deepEqual([v.etat, v.manquantes], ['ecrit', []]);
  assert.deepEqual([TIRS.map((c) => v.home[c]), TIRS.map((c) => v.away[c])], [RIEN, RIEN]);
  // Seulement « Shots Off Target » (rien d'autre de la révision) : coupé, il ne reste aucune valeur → vide, aucune-valeur.
  const seulHorsCadre = copie(r);
  seulHorsCadre.statistics = seulHorsCadre.statistics.filter((s) => s.id === 5);
  assert.equal(seulHorsCadre.statistics.length, 2);
  const w = traduireStatistiques365(seulHorsCadre, { gameId: 4732631 });
  assert.deepEqual([w.etat, w.motif], ['vide', 'aucune-valeur']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Lot Q6 (13/12/2026) : la révision 2 (les attendus) et les corrections m4, m5, m8, Q5 de la synthèse E2a
// ---------------------------------------------------------------------------------------------------------------------

test('Q1. Lot Q6 (D1) : révision 2 — les trois attendus (76, 79, 78) lus en décimaux, chiffre pour chiffre ; une compétition qui n’en publie pas → NULL, jamais 0 ; la révision 1 ne les rend pas', () => {
  assert.equal(REVISION_365, 2);
  assert.deepEqual(COLONNES_365.filter((l) => l.famille === 'attendus').map((l) => [l.colonne, l.id, l.libelle, l.lecture, l.revision]), ATTENDUS.map((a) => [...a, 2]));
  assert.equal(ANCRE_ATTENDUS_365, 'expected_goals');
  // Témoin chiffré : Venezia (308) – Udinese (229), relu à la main dans la réponse (76 : 1.52 / 1.03 ; 79 : 0.79 / 0.62 ; 78 : 0.53 / 0.65).
  const t = traduireStatistiques365(lire(4732631), { gameId: 4732631 });
  assert.equal(t.etat, 'ecrit');
  assert.deepEqual(ATTENDUS.map(([c]) => t.home[c]), [1.52, 0.79, 0.53], 'Venezia : xG, xG cadré, passes attendues');
  assert.deepEqual(ATTENDUS.map(([c]) => t.away[c]), [1.03, 0.62, 0.65], 'Udinese');
  // Jumeau d'absence : l'Ekstraklasa (4736353) ne publie aucun attendu → NULL des deux côtés, la réponse reste écrite.
  const pologne = lire(4736353);
  assert.ok(!pologne.statistics.some((s) => [76, 78, 79].includes(s.id)), 'aucun attendu publié');
  const x = traduireStatistiques365(pologne, { gameId: 4736353 });
  assert.equal(x.etat, 'ecrit');
  for (const camp of ['home', 'away']) assert.deepEqual(ATTENDUS.map(([c]) => x[camp][c]), [null, null, null], camp);
  assert.deepEqual(x.manquantes, [], 'un attendu absent n’est pas une colonne toujours publiée');
  // La révision 1, demandée exprès : aucun attendu.
  const r1 = traduireStatistiques365(lire(4732631), { gameId: 4732631, revision: 1 });
  for (const camp of ['home', 'away']) for (const [c] of ATTENDUS) assert.ok(!Object.hasOwn(r1[camp], c), `${camp} ${c}`);
  // Une réponse qui ne porte que les attendus (ce qu'une relecture écrit) : « ecrit », jamais « vide ».
  const seuls = copie(lire(4732631));
  seuls.statistics = seuls.statistics.filter((s) => [76, 78, 79].includes(s.id));
  const s = traduireStatistiques365(seuls, { gameId: 4732631 });
  assert.deepEqual([s.etat, s.home.expected_goals, s.away.expected_assists, s.home.corner_kicks], ['ecrit', 1.52, 0.65, null]);
});

test('Q2. Lot Q6 (D2) : le xG et le xG cadré exclus en Russie et au Portugal (comptés « exclues »), jamais les passes attendues ; une autre compétition reçoit les trois, et ses relectures', () => {
  assert.deepEqual([...LIGUES_SANS_XG_365], [RUSSIE, PORTUGAL]);
  const xg = COLONNES_365.find((l) => l.colonne === 'expected_goals');
  for (const league of [RUSSIE, PORTUGAL]) {
    const neuf = colonnesAEcrire365({ revision: 2, avant: null, league });
    assert.deepEqual(neuf.exclues, ['expected_goals', 'xgot'], `${league} : exclues`);
    assert.deepEqual(neuf.ecrire, [...REVISION_1.map(([c]) => c), 'expected_assists'], `${league} : la révision 1 entière et les passes attendues`);
    assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, league }), { ecrire: ['expected_assists'], exclues: ['expected_goals', 'xgot'] }, `${league} : relecture`);
    assert.equal(relecturePermise365(league), false, `${league} : aucune relecture`);
    assert.equal(colonnePermise365(xg, { league }), false);
  }
  // Jumeau positif : une autre compétition reçoit les trois attendus, et ses relectures.
  for (const league of ['Ekstraklasa - Poland', 'Serie A']) {
    assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, league }), { ecrire: ATTENDUS.map(([c]) => c), exclues: [] }, league);
    assert.equal(relecturePermise365(league), true, league);
  }
  // Sous la révision 1 (une marque d'avant), aucune exclusion de la révision 2 ne s'applique (rien d'attendu à exclure).
  assert.deepEqual(colonnesAEcrire365({ revision: 1, avant: null, league: RUSSIE }), { ecrire: REVISION_1.map(([c]) => c), exclues: [] });
});

test('Q3. Lot Q6 (m5) : exclusions cumulatives — exclue sous la révision 1, la révision 2 sans recopie l’exclut toujours ; une exclusion de la révision 2 ne touche jamais la révision 1 ; une clé illisible est ignorée', () => {
  const poteau = COLONNES_365.find((l) => l.colonne === 'woodwork');
  const sansRecopie = { 1: { woodwork: ['Serie A'] }, 2: {} };
  assert.equal(colonnePermise365(poteau, { revision: 2, league: 'Serie A', exclusions: sansRecopie }), false, 'exclusion rév. 1, rév. 2 sans recopie → toujours exclue');
  assert.equal(colonnePermise365(poteau, { revision: 1, league: 'Serie A', exclusions: sansRecopie }), false);
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: null, league: 'Serie A', exclusions: sansRecopie }).exclues, ['woodwork']);
  // Jumeau positif : une autre compétition garde la colonne ; sans ligue, la révision seule décide.
  assert.equal(colonnePermise365(poteau, { revision: 2, league: 'Ligue 1', exclusions: sansRecopie }), true);
  assert.equal(colonnePermise365(poteau, { revision: 2, league: null, exclusions: sansRecopie }), true);
  // Une exclusion posée sous la révision 2 : la révision 1 (une marque d'avant) ne la voit pas, la 2 et la 3 oui.
  const plusTard = { 1: {}, 2: { woodwork: ['Serie A'] } };
  assert.equal(colonnePermise365(poteau, { revision: 1, league: 'Serie A', exclusions: plusTard }), true);
  assert.equal(colonnePermise365(poteau, { revision: 2, league: 'Serie A', exclusions: plusTard }), false);
  assert.equal(colonnePermise365(poteau, { revision: 3, league: 'Serie A', exclusions: plusTard }), false);
  // Une clé illisible ne vaut rien.
  assert.equal(colonnePermise365(poteau, { revision: 2, league: 'Serie A', exclusions: { x: { woodwork: ['Serie A'] } } }), true);
  // La vraie table : le xG exclu en Russie sous la révision 2 le reste sous une révision 3 sans recopie.
  assert.equal(colonnePermise365(COLONNES_365.find((l) => l.colonne === 'expected_goals'), { revision: 3, league: RUSSIE }), false);
});

test('Q4. Lot Q6 (m4) : « vide » ou « refus » posé sur des chiffres déjà écrits garde ecritRevision ; « ecrit » ne le porte pas ; la relecture « rien-de-neuf » revient une fois le lendemain, puis plus jamais sous la révision 2', () => {
  const t = Date.parse('2026-12-14T12:00:00.000Z');
  const H = 3_600_000;
  const le = (h) => new Date(t + h * H).toISOString();
  assert.ok(MOTIFS_STATISTIQUES_365.includes('rien-de-neuf'));
  const ecrite1 = { etat: 'ecrit', motif: null, essais: 1, le: le(-200), gameId: 4732631, revision: 1 };
  assert.equal(revisionEcrite365(ecrite1), 1);
  assert.equal(estRelecture365(ecrite1), true, 'écrite en révision 1 : une relecture en révision 2');
  assert.equal(estRelecture365(ecrite1, { revision: 1 }), false);
  const rien = marqueStatistiques365({ etat: 'vide', motif: 'rien-de-neuf', avant: ecrite1, le: le(0), gameId: 4732631, revision: 2 });
  assert.deepEqual(rien, { etat: 'vide', motif: 'rien-de-neuf', essais: 1, le: le(0), gameId: 4732631, revision: 2, ecritRevision: 1 });
  assert.equal(revisionEcrite365(rien), 1, 'les chiffres de la révision 1 restent dits');
  assert.equal(estRelecture365(rien), true);
  assert.equal(aReprendre365(rien, { revision: 2, maintenant: t + 23 * H }), false, 'pas avant 24 h');
  assert.equal(aReprendre365(rien, { revision: 2, maintenant: t + 24 * H }), true, 'une fois le lendemain');
  const seconde = marqueStatistiques365({ etat: 'refus', motif: 'un-seul-camp', avant: rien, le: le(24), gameId: 4732631, revision: 2 });
  assert.deepEqual([seconde.essais, seconde.ecritRevision], [2, 1], 'ecritRevision gardé d’une marque à l’autre');
  assert.equal(aReprendre365(seconde, { revision: 2, maintenant: t + 100 * H }), false, 'puis plus jamais sous la révision 2');
  assert.equal(aReprendre365(seconde, { revision: 3, maintenant: t + 100 * H }), true, 'une révision 3 la relirait');
  // Jumeaux : « ecrit » ne porte pas ecritRevision ; une rangée jamais écrite non plus.
  const ecrite2 = marqueStatistiques365({ etat: 'ecrit', avant: rien, le: le(30), gameId: 4732631, revision: 2 });
  assert.ok(!Object.hasOwn(ecrite2, 'ecritRevision'));
  assert.deepEqual([revisionEcrite365(ecrite2), estRelecture365(ecrite2)], [2, false]);
  const avantVide = { etat: 'vide', motif: 'sans-statistiques', essais: 2, le: le(-50), gameId: 4732631, revision: 1 };
  const jamais = marqueStatistiques365({ etat: 'vide', motif: 'sans-statistiques', avant: avantVide, le: le(0), gameId: 4732631, revision: 2 });
  assert.ok(!Object.hasOwn(jamais, 'ecritRevision'), 'rien d’écrit avant : pas de ecritRevision');
  assert.deepEqual([revisionEcrite365(jamais), estRelecture365(jamais)], [null, false]);
  for (const x of [null, undefined, 'ecrit', [], { etat: 'ecrit', revision: 0 }, { etat: 'vide', ecritRevision: '1' }, { etat: 'vide', ecritRevision: 0 }]) assert.equal(revisionEcrite365(x), null, JSON.stringify(x));
});

test('Q5. Lot Q6 (Q5, m4 côté lecteur) : « vide » / « refus » de révision 1 à 2 essais n’est plus définitive (relue en révision 2 : « Sinon, réglez… ») ; à 2 essais sous la révision 2, si ; posée sur des chiffres déjà écrits (ecritRevision) : « relevé »', () => {
  const CORNERS = { market: 'Total corners' };
  const rangee = (stats365) => ({ source_ref: '365:4900001', controle: 'espn', league: 'Serie A', stats365, rev: null });
  const marque = (etat, essais, revision) => ({ etat, motif: etat === 'vide' ? 'sans-statistiques' : 'un-seul-camp', essais, le: '2026-12-06T12:00:00.000Z', gameId: 4900001, revision });
  const texte = (stats365) => texteStatistiques365('statistiques-non-relevees', 'texte gelé', CORNERS, rangee(stats365));
  for (const etat of ['vide', 'refus']) {
    // Révision 1, 2 essais : relue en révision 2 → pas définitive.
    const c = casStatistiques365(CORNERS, rangee(marque(etat, 2, 1)));
    assert.deepEqual([c.cas, c.definitive], [etat === 'vide' ? 'reponse-vide' : 'reponse-refusee', false], `${etat}, révision 1, 2 essais`);
    assert.match(texte(marque(etat, 2, 1)), /Sinon, réglez ce pari à la main\.$/, `${etat} : relu en révision 2`);
    // Jumeau : 2 essais sous la révision en cours → définitive, « Réglez ce pari à la main. » sans « Sinon ».
    assert.equal(casStatistiques365(CORNERS, rangee(marque(etat, 2, REVISION_365))).definitive, true, `${etat}, révision 2, 2 essais`);
    assert.doesNotMatch(texte(marque(etat, 2, REVISION_365)), /Sinon/);
    assert.match(texte(marque(etat, 2, REVISION_365)), /Réglez ce pari à la main\.$/);
  }
  assert.equal(casStatistiques365(CORNERS, rangee(marque('vide', 2, undefined))).definitive, false, 'sans révision : révision 0, relue');
  // m4, lecteur : « vide » rien-de-neuf posé sur des chiffres de la révision 1 → les corners sont relevés (« colonne-absente »
  // quand le magasin n'en a pas), jamais « 365Scores n'a pas encore publié… ».
  const rien = { ...marque('vide', 1, 2), motif: 'rien-de-neuf', ecritRevision: 1 };
  assert.equal(casStatistiques365(CORNERS, rangee(rien))?.cas, 'releve');
  assert.equal(texte(rien), "En attente : 365Scores n'a pas relevé les corners de ce match. Réglez ce pari à la main.");
  assert.equal(casStatistiques365(CORNERS, rangee({ ...marque('refus', 2, 2), ecritRevision: 1 }))?.cas, 'releve');
  // Jumeau : la même marque sans ecritRevision (jamais rien d'écrit) → « reponse-vide ».
  const { ecritRevision: _sans, ...sansChiffres } = rien;
  assert.equal(casStatistiques365(CORNERS, rangee(sansChiffres))?.cas, 'reponse-vide');
});

test('Q6. Lot Q6 (m8 c) : valeurs gardées — 100 au plus, un entier pour une colonne entière ; la possession écrite seulement si les deux camps font 99 à 101, sinon NULL des deux côtés et dite illisible', () => {
  assert.equal(PLAFOND_VALEUR_365, 100);
  assert.deepEqual(lireValeur365('100', 'entier'), { valeur: 100 });
  assert.deepEqual(lireValeur365('101', 'entier'), { illisible: '101' });
  assert.deepEqual(lireValeur365('99.99', 'decimal'), { valeur: 99.99 });
  assert.deepEqual(lireValeur365('100.5', 'decimal'), { illisible: '100.5' });
  assert.deepEqual(lireValeur365('1.52', 'decimal'), { valeur: 1.52 });
  // La garde de l'écrivain (fauteDEntreeStats365) : null passe ; un entier pour une colonne entière ; 100 au plus.
  assert.equal(fauteDeValeur365('corner_kicks', null), null);
  assert.equal(fauteDeValeur365('corner_kicks', 7), null);
  assert.equal(fauteDeValeur365('expected_goals', 1.52), null, 'un décimal pour une colonne décimale');
  assert.equal(fauteDeValeur365('corner_kicks', 5.5), 'valeur « 5.5 » (corner_kicks) : un entier attendu');
  assert.equal(fauteDeValeur365('corner_kicks', 101), 'valeur « 101 » (corner_kicks) : plus de 100');
  assert.equal(fauteDeValeur365('expected_goals', 100.5), 'valeur « 100.5 » (expected_goals) : plus de 100');
  for (const x of [-1, Number.NaN, Infinity, '7', true]) assert.match(fauteDeValeur365('corner_kicks', x), /^valeur « /, String(x));
  // La possession : 46 / 54 écrite (jumeau positif).
  const r = lire(4732631);
  const ok = traduireStatistiques365(r, { gameId: 4732631 });
  assert.deepEqual([ok.home.ball_possession, ok.away.ball_possession, ok.illisibles], [46, 54, []]);
  // Deux fois « 57% » : NULL des deux côtés, dite illisible, le reste écrit.
  const double = copie(r);
  for (const s of double.statistics) if (s.id === 10) s.value = '57%';
  const d = traduireStatistiques365(double, { gameId: 4732631 });
  assert.equal(d.etat, 'ecrit');
  assert.deepEqual([d.home.ball_possession, d.away.ball_possession], [null, null]);
  assert.deepEqual(d.illisibles, [{ camp: 'home', colonne: 'ball_possession', valeur: '57%' }, { camp: 'away', colonne: 'ball_possession', valeur: '57%' }]);
  assert.equal(d.home.corner_kicks, 3, 'le reste écrit');
  // Un seul camp lisible : rien d'écrit pour la possession.
  const seul = copie(r);
  seul.statistics.find((s) => s.id === 10 && s.competitorId === 229).value = '—';
  const u = traduireStatistiques365(seul, { gameId: 4732631 });
  assert.deepEqual([u.home.ball_possession, u.away.ball_possession], [null, null]);
  assert.deepEqual(u.illisibles.map((x) => `${x.camp}:${x.valeur}`).sort(), ['away:—', 'home:46%']);
  // 49 / 50 (les arrondis) : écrite.
  const arrondi = copie(r);
  arrondi.statistics.find((s) => s.id === 10 && s.competitorId === 308).value = '49%';
  arrondi.statistics.find((s) => s.id === 10 && s.competitorId === 229).value = '50%';
  const a = traduireStatistiques365(arrondi, { gameId: 4732631 });
  assert.deepEqual([a.home.ball_possession, a.away.ball_possession], [49, 50]);
});

test('Q7. Lot Q6 (m8 b) : la date d’une marque — seule l’ISO exacte de toISOString passe (la liste la compare en texte)', () => {
  assert.equal(fauteDeDate365('2026-12-07T10:00:00.000Z'), null);
  assert.equal(fauteDeDate365(new Date(Date.parse('2026-12-14T08:30:00Z')).toISOString()), null);
  for (const le of ['2026-12-07T10:00:00Z', '2026-12-07T11:00:00.000+01:00', '2026-12-07']) {
    assert.equal(fauteDeDate365(le), `date « ${le} » : l’ISO exacte (toISOString) attendue`, le);
  }
  for (const x of ['pas une date', '', null, undefined, 1765100000000]) assert.equal(fauteDeDate365(x), `date « ${x} » illisible`, String(x));
  // Pourquoi : en texte, « …10:00:00Z » se range APRÈS « …10:00:00.500Z » (le « Z » passe après le « . »).
  assert.ok('2026-12-07T10:00:00Z' > '2026-12-07T10:00:00.500Z');
});

test('Q8. Lot Q6 (D6) : le xG cadré repassé à null — ni lu, ni écrit, ni compté exclu ; le xG et les passes attendues continuent, relectures comprises ; l’ancre (xG) à null : plus aucune relecture', () => {
  const table = COLONNES_365.map((l) => (l.colonne === 'xgot' ? { ...l, revision: null } : l));
  const t = traduireStatistiques365(lire(4732631), { gameId: 4732631, colonnes: table });
  assert.equal(t.etat, 'ecrit');
  assert.ok(!Object.hasOwn(t.home, 'xgot') && !Object.hasOwn(t.away, 'xgot'), 'xgot jamais rendu');
  assert.deepEqual([t.home.expected_goals, t.home.expected_assists], [1.52, 0.53]);
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, colonnes: table }), { ecrire: ['expected_goals', 'expected_assists'], exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, league: RUSSIE, colonnes: table }), { ecrire: ['expected_assists'], exclues: ['expected_goals'] }, 'Russie : xgot ni écrit ni compté exclu');
  assert.equal(relecturePermise365('Serie A', { colonnes: table }), true);
  assert.equal(revisionDesAttendus365({ colonnes: table }), 2);
  // L'ancre (expected_goals) à null : plus aucune relecture, aucune révision des attendus.
  const sansXg = COLONNES_365.map((l) => (l.colonne === 'expected_goals' ? { ...l, revision: null } : l));
  assert.equal(relecturePermise365('Serie A', { colonnes: sansXg }), false);
  assert.equal(revisionDesAttendus365({ colonnes: sansXg }), null);
  // Les gardes simples : sous la révision 1, aucune révision des attendus ; une ligue vide ou absente n'est jamais relue.
  assert.equal(revisionDesAttendus365(), 2);
  assert.equal(revisionDesAttendus365({ revision: 1 }), null);
  for (const league of ['', null, undefined, 7]) assert.equal(relecturePermise365(league), false, String(league));
});

test('Q9. Lot Q6 (D6) : une compétition ajoutée aux exclusions de la révision 2 — ses attendus exclus et comptés, plus aucune relecture chez elle ; les autres inchangées', () => {
  const POLOGNE = 'Ekstraklasa - Poland';
  const exclusions = { ...EXCLUSIONS_365, 2: { expected_goals: [...LIGUES_SANS_XG_365, POLOGNE], xgot: [...LIGUES_SANS_XG_365, POLOGNE] } };
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: null, league: POLOGNE, exclusions }).exclues, ['expected_goals', 'xgot']);
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, league: POLOGNE, exclusions }), { ecrire: ['expected_assists'], exclues: ['expected_goals', 'xgot'] });
  assert.equal(relecturePermise365(POLOGNE, { exclusions }), false, 'plus de relecture en Pologne');
  assert.equal(relecturePermise365(POLOGNE), true, 'jumeau : sans l’ajout, la Pologne est relue');
  assert.equal(relecturePermise365('Serie A', { exclusions }), true, 'les autres inchangées');
  assert.equal(relecturePermise365(RUSSIE, { exclusions }), false);
  // Ajoutée sous une révision 3 : sans effet sous la révision 2 (m5 : jamais une exclusion d'une révision plus récente).
  const plusTard = { ...EXCLUSIONS_365, 3: { expected_goals: [POLOGNE] } };
  assert.equal(relecturePermise365(POLOGNE, { exclusions: plusTard }), true);
  assert.equal(relecturePermise365(POLOGNE, { exclusions: plusTard, revision: 3 }), false);
});

// ---------------------------------------------------------------------------------------------------------------------
// Lot Q6-b (13/12/2026) : les corrections de la relecture du lot Q6 (C6, C8, C10 ; consigne-lot-Q6b.md)
// ---------------------------------------------------------------------------------------------------------------------
test('QB6. Lot Q6-b (C6, constat G) : le « 0 » de remplissage — xG à 0 des deux côtés alors qu’il y a des tirs : NULL des deux côtés, dit illisible ; de même le xG cadré avec des tirs cadrés ; jumeaux : 0 - 0 sans aucun tir, 0,00 d’un seul côté, tirs inconnus : gardés', () => {
  const base = lire(4732631);
  /** La réponse 4732631 (Venezia 308 – Udinese 229) avec d'autres valeurs : { [identifiant]: [domicile, extérieur] }. */
  const avec = (valeurs) => {
    const r = copie(base);
    for (const s of r.statistics) if (valeurs[s.id]) s.value = s.competitorId === 308 ? valeurs[s.id][0] : valeurs[s.id][1];
    return traduireStatistiques365(r, { gameId: 4732631 });
  };
  // Témoin : xG « 0 » et « 0.00 » avec 15 et 13 tirs → NULL des deux côtés, dits illisibles ; le reste écrit.
  const t = avec({ 76: ['0', '0.00'] });
  assert.equal(t.etat, 'ecrit');
  assert.deepEqual([t.home.expected_goals, t.away.expected_goals], [null, null]);
  assert.deepEqual(t.illisibles, [{ camp: 'home', colonne: 'expected_goals', valeur: '0' }, { camp: 'away', colonne: 'expected_goals', valeur: '0.00' }]);
  assert.deepEqual([t.home.xgot, t.home.expected_assists, t.home.total_shots, t.away.total_shots], [0.79, 0.53, 15, 13], 'le reste écrit');
  // Le xG cadré : 0 et 0 avec 4 et 5 tirs cadrés → NULL des deux côtés.
  const g = avec({ 79: ['0', '0'] });
  assert.deepEqual([g.home.xgot, g.away.xgot, g.illisibles.map((x) => `${x.camp}:${x.colonne}`)], [null, null, ['home:xgot', 'away:xgot']]);
  assert.deepEqual([g.home.expected_goals, g.away.expected_goals], [1.52, 1.03]);
  // Des tirs d'un seul côté suffisent (0 et 3 tirs) → NULL.
  const un = avec({ 76: ['0', '0'], 3: ['0', '3'] });
  assert.deepEqual([un.home.expected_goals, un.away.expected_goals], [null, null]);
  // Jumeau : 0 - 0 sans aucun tir des deux côtés → gardé (un vrai 0) ; de même le xG cadré sans aucun tir cadré.
  const sansTir = avec({ 76: ['0', '0'], 79: ['0', '0'], 3: ['0', '0'], 4: ['0', '0'] });
  assert.deepEqual([sansTir.home.expected_goals, sansTir.away.expected_goals, sansTir.home.xgot, sansTir.away.xgot, sansTir.illisibles], [0, 0, 0, 0, []]);
  // Jumeau : 0,00 d'un seul côté → gardé.
  const seul = avec({ 76: ['0.00', '1.03'] });
  assert.deepEqual([seul.home.expected_goals, seul.away.expected_goals, seul.illisibles], [0, 1.03, []]);
  // Des tirs, mais aucun tir cadré : le xG cadré 0 - 0 reste (vrai 0), le xG 0 - 0 non.
  const cadres = avec({ 76: ['0', '0'], 79: ['0', '0'], 4: ['0', '0'] });
  assert.deepEqual([cadres.home.expected_goals, cadres.away.expected_goals, cadres.home.xgot, cadres.away.xgot], [null, null, 0, 0]);
  // Jumeau : tirs inconnus (« Total Shots » absent : toute la famille des tirs NULL) → rien n'est jugé, les 0 restent.
  const inconnus = copie(base);
  inconnus.statistics = inconnus.statistics.filter((s) => s.id !== 3);
  for (const s of inconnus.statistics) if (s.id === 76 || s.id === 79) s.value = '0';
  const ti = traduireStatistiques365(inconnus, { gameId: 4732631 });
  assert.equal(ti.etat, 'ecrit');
  assert.deepEqual([ti.home.total_shots, ti.away.shots_on_goal, ti.home.expected_goals, ti.away.expected_goals, ti.home.xgot, ti.away.xgot], [null, null, 0, 0, 0, 0]);
});

test('QB8. Lot Q6-b (C8, constat P) : le texte Q5 d’une marque « vide » / « refus » d’une révision plus ancienne (redemandée sous la révision 2, deux fois au plus) — « l’appli les redemande encore, deux fois au plus (…) » ; jumeaux : 1 essai sous la révision en cours → « une fois le lendemain » ; 2 essais sous la révision en cours → définitive', () => {
  const CORNERS = { market: 'Total corners' };
  const rangee = (stats365) => ({ source_ref: '365:4900001', controle: 'espn', league: 'Serie A', stats365, rev: null });
  const marque = (etat, essais, revision) => ({ etat, motif: etat === 'vide' ? 'sans-statistiques' : 'un-seul-camp', essais, le: '2026-12-06T12:00:00.000Z', gameId: 4900001, revision });
  const texte = (stats365) => texteStatistiques365('statistiques-non-relevees', 'texte gelé', CORNERS, rangee(stats365));
  const VIDE_ANCIENNE = "En attente : 365Scores n'a pas encore publié les statistiques de ce match ; l'appli les redemande encore, deux fois au plus (lors d'une prochaine actualisation, puis le lendemain). Sinon, réglez ce pari à la main.";
  const REFUS_ANCIENNE = "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores ; elle les redemande encore, deux fois au plus (lors d'une prochaine actualisation, puis le lendemain). Sinon, réglez ce pari à la main.";
  // Révision 1 (2 essais, ou 1), ou sans révision (0) : redemandée sous la révision 2 — le texte le dit.
  for (const [m, attendu] of [[marque('vide', 2, 1), VIDE_ANCIENNE], [marque('vide', 1, 1), VIDE_ANCIENNE], [marque('vide', 2, undefined), VIDE_ANCIENNE], [marque('refus', 2, 1), REFUS_ANCIENNE], [marque('refus', 1, 1), REFUS_ANCIENNE]]) {
    assert.equal(texte(m), attendu, JSON.stringify(m));
  }
  // Jumeaux sous la révision en cours : 1 essai → « une fois le lendemain » (texte d'avant) ; 2 essais → définitive.
  assert.equal(texte(marque('vide', 1, REVISION_365)), "En attente : 365Scores n'a pas encore publié les statistiques de ce match ; l'appli les redemande une fois le lendemain. Sinon, réglez ce pari à la main.");
  assert.equal(texte(marque('refus', 1, REVISION_365)), "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores ; elle les redemande une fois le lendemain. Sinon, réglez ce pari à la main.");
  assert.equal(texte(marque('vide', 2, REVISION_365)), 'En attente : 365Scores ne publie pas les statistiques de ce match. Réglez ce pari à la main.');
  assert.equal(texte(marque('refus', 2, REVISION_365)), "En attente : l'appli n'a pas pu lire les statistiques de ce match sur 365Scores. Réglez ce pari à la main.");
  // La parenthèse du texte « prolongation » ne change pas.
  const prolongation = texteStatistiques365('prolongation-statistiques', 'avant (FotMob ne les donne pas minute par minute, et peut compter les tirs de la séance) après', CORNERS, rangee(marque('vide', 2, 1)));
  assert.equal(prolongation, "avant (365Scores n'a pas publié les statistiques de ce match) après");
});

test('QB10. Lot Q6-b (C10, retour arrière par D6) : la famille des attendus remise à null dans la table (REVISION_365 reste 2), passée en paramètre — l’écrivain n’a aucun attendu à écrire ; aucune révision des attendus, aucune compétition à relire ; une « vide » qui garde ecritRevision est prise pour écrite (relecture, jamais une neuve) ; une « ecrit » de révision 2 n’est pas relue', () => {
  const table = COLONNES_365.map((l) => (l.famille === 'attendus' ? { ...l, revision: null } : l));
  assert.equal(REVISION_365, 2, 'les constantes ne changent pas');
  const t0 = Date.parse('2026-12-10T12:00:00.000Z');
  // L'écrivain (sa règle, colonnesAEcrire365) : aucun attendu — rangée jamais écrite, relecture d'une « ecrit » de
  // révision 1, Russie comprise (rien d'exclu : plus rien à exclure).
  const quinze = REVISION_1.map(([c]) => c);
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: null, league: 'Serie A', colonnes: table }), { ecrire: quinze, exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, league: 'Serie A', colonnes: table }), { ecrire: [], exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: null, league: RUSSIE, colonnes: table }), { ecrire: quinze, exclues: [] });
  // La traduction : aucun attendu rendu, le reste écrit.
  const t = traduireStatistiques365(lire(4732631), { gameId: 4732631, colonnes: table });
  assert.equal(t.etat, 'ecrit');
  for (const c of ['expected_goals', 'xgot', 'expected_assists']) assert.ok(!Object.hasOwn(t.home, c) && !Object.hasOwn(t.away, c), c);
  assert.equal(t.home.corner_kicks, 3);
  // L'étape : aucune révision des attendus → aucune compétition demandée au magasin, aucune relecture en file.
  assert.equal(revisionDesAttendus365({ revision: 2, colonnes: table }), null);
  for (const league of ['Serie A', RUSSIE, 'Ligue 1']) assert.equal(relecturePermise365(league, { revision: 2, colonnes: table }), false, league);
  // Une « vide » qui garde ecritRevision (relecture sans xG neuf) : prise pour écrite — une relecture, hors file, jamais
  // une rangée neuve (la requête « sans » l'écarte aussi : statistiques365Magasin, Q24).
  const vide = { etat: 'vide', motif: 'rien-de-neuf', essais: 1, le: '2026-12-08T12:00:00.000Z', gameId: 4900001, revision: 2, ecritRevision: 1 };
  assert.deepEqual([revisionEcrite365(vide), estRelecture365(vide, { revision: 2 })], [1, true]);
  // Une « ecrit » de révision 2 : jamais relue.
  const ecrite2 = { etat: 'ecrit', motif: null, essais: 1, le: '2026-12-08T12:00:00.000Z', gameId: 4900002, revision: 2 };
  assert.deepEqual([aReprendre365(ecrite2, { revision: 2, maintenant: t0 }), estRelecture365(ecrite2, { revision: 2 })], [false, false]);
});
