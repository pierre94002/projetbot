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
/** La valeur publiée, relue SANS le module : un texte d'entiers, ou « 52% » ; tout le reste → null. */
function publiee(reponse, id, campId, lecture) {
  const s = reponse.statistics.find((x) => x.id === id && x.competitorId === campId);
  if (!s || typeof s.value !== 'string') return null;
  if (lecture === 'pourcentage') return /^\d+%$/.test(s.value) ? Number(s.value.slice(0, -1)) : null;
  return /^\d+$/.test(s.value) ? Number(s.value) : null;
}

test('1. Traduction : 20 réponses réelles de 20 compétitions — les 15 colonnes de la révision 1 (les 9 et les tirs, Q7) égalent la valeur publiée, et rien d’autre n’est rendu', () => {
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
      assert.deepEqual(Object.keys(t[camp]).sort(), REVISION_1.map(([c]) => c).sort(), `${id} ${camp} : les 15 colonnes (tirs compris), ni attendus, ni cartons jaunes`);
      for (const [colonne, sid, , lecture] of REVISION_1) {
        const attendu = publiee(r, sid, campId, lecture);
        assert.equal(t[camp][colonne], attendu, `${id} ${camp} ${colonne}`);
        if (attendu === null) nulles += 1;
        else valeurs += 1;
      }
    }
    // Une valeur publiée sans texte lisible est dite, jamais écrite (4891701 : poteau d'un camp sans « value »).
    const sansTexte = r.statistics.filter((s) => REVISION_1.some(([, sid]) => sid === s.id) && typeof s.value !== 'string');
    assert.equal(t.illisibles.length, sansTexte.length, `${id} : illisibles`);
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

test('2. Table des colonnes : 15 en révision 1 (les 9 de la consigne et la famille des tirs, Q7, entière), attendus (Q6) sans révision, jamais les jaunes (1) ni les erreurs (66)', () => {
  assert.equal(REVISION_365, 1);
  const r1 = COLONNES_365.filter((l) => l.revision === 1);
  assert.deepEqual(r1.map((l) => [l.colonne, l.id, l.libelle, l.lecture]), REVISION_1);
  assert.deepEqual(colonnesPermises365({ revision: 1 }), REVISION_1.map(([c]) => c));
  const tirs = COLONNES_365.filter((l) => l.famille === 'tirs');
  assert.deepEqual(tirs.map((l) => l.id).sort((a, b) => a - b), IDS_TIRS);
  // Lot E2a-Q7 : la famille entière dans la révision 1 livrée (pas de « tirs hors cadre » sans « tirs »).
  assert.deepEqual(tirs.map((l) => l.revision), [1, 1, 1, 1, 1, 1], 'les tirs (Q7) : toute la famille en révision 1');
  const attendus = COLONNES_365.filter((l) => l.famille === 'attendus');
  assert.deepEqual(attendus.map((l) => l.id).sort((a, b) => a - b), [76, 78, 79]);
  for (const l of attendus) assert.equal(l.revision, null, `${l.colonne} : aucune révision ne la permet encore (Q6)`);
  assert.ok(!COLONNES_365.some((l) => l.id === 1 || l.id === 66), 'jamais les cartons jaunes (1) ni les erreurs menant à un but (66)');
  assert.deepEqual(colonnesPermises365({ revision: 99 }), REVISION_1.map(([c]) => c), 'une révision future ne permet rien de plus tant que la table ne le dit pas');
  assert.deepEqual(EXCLUSIONS_365, { 1: {} });
  assert.equal(adresseStatistiques365(4732631), 'https://webws.365scores.com/web/game/stats/?games=4732631');
  // Une réponse qui publie les tirs, xG, jaunes et erreurs : les tirs sont rendus (lot E2a-Q7), rien d'autre.
  const r = lire(4746054);
  assert.ok(r.statistics.some((s) => s.id === 3) && r.statistics.some((s) => s.id === 1) && r.statistics.some((s) => s.id === 76), 'la réponse publie bien des tirs, des jaunes et le xG');
  const t = traduireStatistiques365(r, { gameId: 4746054 });
  for (const c of ['total_shots', 'shots_on_goal']) assert.equal(typeof t.home[c], 'number', c);
  for (const c of ['expected_goals', 'yellow_cards']) assert.ok(!Object.hasOwn(t.home, c), c);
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
  // Seulement des statistiques hors de la révision (attendus, jaunes… ; depuis le lot E2a-Q7 les tirs sont dans la
  // révision 1, donc retirés ici avec les 9 autres) : rien à écrire.
  const horsRevision = copie(r);
  horsRevision.statistics = horsRevision.statistics.filter((s) => !REVISION_1.some(([, id]) => id === s.id));
  assert.ok(horsRevision.statistics.length > 0);
  assert.deepEqual([traduireStatistiques365(horsRevision, { gameId: 4732631 }).etat, traduireStatistiques365(horsRevision, { gameId: 4732631 }).motif], ['vide', 'aucune-valeur']);
  const illisibles = copie(r);
  for (const s of illisibles.statistics) if (REVISION_1.some(([, id]) => id === s.id)) s.value = '—';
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
  const m2 = marqueStatistiques365({ etat: 'refus', motif: 'camp-inconnu', avant: m1, le: le(0), gameId: 4732631 });
  assert.equal(m2.essais, 2);
  const e = marqueStatistiques365({ etat: 'ecrit', motif: 'ignoré', avant: m2, le: le(0), gameId: 4732631 });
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
  // Lot E2a-Q7 : les tirs sont dans la révision 1 ; la révision 2 s'essaie sur une table FABRIQUÉE où le xG (Q6) passe en
  // révision 2 (la vraie table le garde à null).
  const table = COLONNES_365.map((l) => (l.colonne === 'expected_goals' ? { ...l, revision: 2 } : l));
  assert.deepEqual(colonnesAEcrire365({ revision: 1, avant: null, colonnes: table }), { ecrire: REVISION_1.map(([c]) => c), exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 1, colonnes: table }), { ecrire: ['expected_goals'], exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: 2, colonnes: table }), { ecrire: [], exclues: [] });
  assert.deepEqual(colonnesAEcrire365({ revision: 2, avant: null, colonnes: table }).ecrire, [...REVISION_1.map(([c]) => c), 'expected_goals']);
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

test('13. Lot E2a-Q7 (décision de Pierre, Q7) : les tirs écrits pour une réponse qui les porte ; clé absente → NULL, jamais 0 ; pas de famille à moitié (sans « Total Shots », les autres tirs du camp restent NULL et le camp est dit) ; le xG reste NULL', () => {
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
  for (const camp of ['home', 'away']) for (const c of ['expected_goals', 'xgot', 'expected_assists']) assert.ok(!Object.hasOwn(t[camp], c), `${camp} ${c} : les attendus restent hors de la révision (Q6)`);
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
  zero.statistics.find((s) => s.id === 4 && s.competitorId === 308).value = '0';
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
