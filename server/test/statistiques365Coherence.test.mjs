/**
 * Lot CQ-2 (contrôle quotidien, « Chiffres d’équipe impossibles », oui de Pierre le 01/01/2027 à 12 h 05) — la garde des
 * tirs de statistiques365.js, pure : sans base, sans réseau, sans fichier écrit.
 *   node --test test/statistiques365Coherence.test.mjs        (depuis server/)
 *
 * 365Scores publie parfois pour un camp des tirs qui ne font pas leur total. La garde (variante A, tolérance 0, le total
 * pour ancre, les règles de dataHealth.js:532-536 camp par camp, un terme NULL ne se juge pas) garde le total, laisse le
 * groupe fautif de ce camp NULL et le dit dans `incoherents` ; l'« ecrit » porte alors le motif « tirs-impossibles »,
 * que marqueStatistiques365 garde (liste blanche), à une première écriture seulement (2e tour : à une relecture, rien
 * n'est vidé au magasin, le motif devient null). Essais E1 à E13 de la préparation (§ 6.1), E9 selon l'étude (le motif
 * « tirs-impossibles », pas null), le miroir du contrôle (E11) avec son témoin obligé, et les fins de ligne des fichiers
 * du lot. Base des cas fabriqués : la vraie réponse 4732631, Venezia (308) – Udinese (229), tirs [15, 4, 6, 5, 10, 5] et
 * [13, 5, 4, 4, 9, 4] (relus à la main : statistiques365.test.mjs, essai 13).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOTIFS_STATISTIQUES_365, traduireStatistiques365, marqueStatistiques365 } from '../src/data/sources365/statistiques365.js';
import { controlesDeRencontre } from '../src/data/db/dataHealth.js';
import * as D from '../src/data/db/dailyChecks.js';
import { MOTIF as MOTIF_D1 } from '../scripts/sources365/tirs-vides-365.mjs';
import { MOTIF_TIRS_IMPOSSIBLES_365 } from '../src/data/sources365/tirsAuMagasin365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.resolve(ICI, '..');
const FIXTURES = path.join(SERVEUR, 'data', 'fixtures', '365', 'statistiques');
const lire = (id) => JSON.parse(fs.readFileSync(path.join(FIXTURES, `stats-${id}.json`), 'utf8'));
const copie = (x) => JSON.parse(JSON.stringify(x));
const IDS = fs.readdirSync(FIXTURES).map((f) => Number(/^stats-(\d+)\.json$/.exec(f)?.[1])).filter(Boolean).sort((a, b) => a - b);

/** Les tirs, dans l'ordre de la table : [colonne, identifiant 365Scores]. */
const TIRS = [['total_shots', 3], ['shots_on_goal', 4], ['shots_off_goal', 5], ['blocked_shots', 6], ['shots_insidebox', 146], ['shots_outsidebox', 147]];
const BASE = 4732631;
const VENEZIA = 308;
const UDINESE = 229;
const VENEZIA_PUBLIE = [15, 4, 6, 5, 10, 5];
const UDINESE_PUBLIE = [13, 5, 4, 4, 9, 4];

/** La réponse 4732631, valeurs changées ({ id: [Venezia, Udinese] }) et lignes ôtées ([[id, club], …]). */
function avec(valeurs = {}, sans = []) {
  const r = copie(lire(BASE));
  for (const s of r.statistics) if (valeurs[s.id]) s.value = s.competitorId === VENEZIA ? valeurs[s.id][0] : valeurs[s.id][1];
  r.statistics = r.statistics.filter((s) => !sans.some(([id, club]) => s.id === id && s.competitorId === club));
  return r;
}
const traduire = (r, gameId = BASE) => traduireStatistiques365(r, { gameId });
const tirsDe = (t, camp) => TIRS.map(([c]) => t[camp][c]);
const nonNuls = (t) => ['home', 'away'].reduce((n, camp) => n + Object.values(t[camp]).filter((v) => v !== null).length, 0);

/** La valeur publiée d'un tir, relue SANS le module (un texte d'entiers, sinon null). */
function publiee(reponse, id, club) {
  const s = reponse.statistics.find((x) => x.id === id && x.competitorId === club);
  return s && typeof s.value === 'string' && /^\d+$/.test(s.value) ? Number(s.value) : null;
}
/** Les groupes fautifs d'une réponse, recalculés ici à part sur les valeurs publiées (règles de dataHealth.js:532-536). */
function fautifsPublies(reponse) {
  const g = reponse.games[0];
  const out = [];
  for (const [camp, club] of [['home', g.homeCompetitor.id], ['away', g.awayCompetitor.id]]) {
    const [tirs, cadres, nonCadres, contres, dedans, dehors] = TIRS.map(([, id]) => publiee(reponse, id, club));
    if (tirs === null) continue;
    if (cadres !== null && (cadres > tirs || (nonCadres !== null && contres !== null && cadres + nonCadres + contres !== tirs))) out.push(`${camp}:cadres`);
    if (dedans !== null && dehors !== null && dedans + dehors > 0 && dedans + dehors !== tirs) out.push(`${camp}:surface`);
  }
  return out;
}

// Les rangées complètes du contrôle (modèle : carnetSante.test.mjs:201-205) : une clé absente y serait un faux écart.
const R = (x = {}) => ({ matchKey: 'm1', date: '2026-09-12', league: 'EPL', season: 2026, homeName: 'A', awayName: 'B', homeId: 'fotmob-1', awayId: 'fotmob-2', homeGoals: 1, awayGoals: 0, leagueKey: 'ENG|Premier League', parentId: 47, coverage: 'xG', compo: true, noSheet: false, awarded: false, reason: null, ...x });
const LIGNES = {
  home: { total_shots: 10, shots_on_goal: 4, shots_off_goal: 4, blocked_shots: 2, shots_insidebox: 6, shots_outsidebox: 4, ball_possession: 55, total_passes: 400, passes_accurate: 330, tackles: 15, clearances: 20, interceptions: 8, crosses: 12, long_balls: 40, expected_goals: 1.2, corner_kicks: 5, yellow_cards: 1, red_cards: 0 },
  away: { total_shots: 8, shots_on_goal: 3, shots_off_goal: 3, blocked_shots: 2, shots_insidebox: 5, shots_outsidebox: 3, ball_possession: 45, total_passes: 380, passes_accurate: 300, tackles: 12, clearances: 25, interceptions: 9, crosses: 10, long_balls: 45, expected_goals: 0.8, corner_kicks: 3, yellow_cards: 2, red_cards: 0 }
};
const sortes = (s) => controlesDeRencontre(R(), s, null, null).map((a) => `${a.type}/${a.sorte}`);
/** Ce que le contrôle verrait de la traduction écrite (les tirs rendus posés sur des rangées complètes). */
const vuParLeControle = (t) => sortes({ home: { ...LIGNES.home, ...t.home }, away: { ...LIGNES.away, ...t.away } });
/** Ce que le contrôle verrait des tirs publiés, sans la garde (le témoin obligé du miroir). */
const tirsPublies = (r, club) => Object.fromEntries(TIRS.map(([c, id]) => [c, publiee(r, id, club)]));
const vuSansLaGarde = (r) => sortes({ home: { ...LIGNES.home, ...tirsPublies(r, VENEZIA) }, away: { ...LIGNES.away, ...tirsPublies(r, UDINESE) } });

test('E1 : la réponse 4732631 telle quelle — rien de fautif, rien de vidé, motif null', () => {
  const t = traduire(lire(BASE));
  assert.equal(t.etat, 'ecrit');
  assert.equal(t.motif, null);
  assert.deepEqual(t.incoherents, []);
  assert.deepEqual(tirsDe(t, 'home'), VENEZIA_PUBLIE);
  assert.deepEqual(tirsDe(t, 'away'), UDINESE_PUBLIE);
});

test('E2 : 16 tirs cadrés pour 15 tirs (Venezia) — les cadrés, non cadrés et contrés de Venezia NULL, le total et la surface gardés, Udinese intacte, dit dans « incoherents »', () => {
  const t = traduire(avec({ 4: ['16', '5'] }));
  assert.deepEqual([t.etat, t.motif], ['ecrit', 'tirs-impossibles']);
  assert.deepEqual(tirsDe(t, 'home'), [15, null, null, null, 10, 5]);
  assert.deepEqual(tirsDe(t, 'away'), UDINESE_PUBLIE);
  assert.deepEqual(t.incoherents, [{ camp: 'home', groupe: 'cadres', total: 15, valeurs: { shots_on_goal: 16, shots_off_goal: 6, blocked_shots: 5 } }]);
});

test('E3 et E5 : 4 + 7 + 5 = 16 pour 15 tirs (un seul tir de trop : tolérance 0) — le groupe des cadrés de Venezia NULL ; Udinese, juste, intacte', () => {
  const t = traduire(avec({ 5: ['7', '4'] }));
  assert.deepEqual([t.etat, t.motif], ['ecrit', 'tirs-impossibles']);
  assert.deepEqual(tirsDe(t, 'home'), [15, null, null, null, 10, 5]);
  assert.deepEqual(tirsDe(t, 'away'), UDINESE_PUBLIE, 'E5 : le camp juste garde tous ses tirs');
  assert.deepEqual(t.incoherents, [{ camp: 'home', groupe: 'cadres', total: 15, valeurs: { shots_on_goal: 4, shots_off_goal: 7, blocked_shots: 5 } }]);
});

test('E4 : 11 + 5 = 16 tirs dans et hors de la surface pour 15 — seuls ces deux-là NULL (jamais toute la famille)', () => {
  const t = traduire(avec({ 146: ['11', '9'] }));
  assert.deepEqual([t.etat, t.motif], ['ecrit', 'tirs-impossibles']);
  assert.deepEqual(tirsDe(t, 'home'), [15, 4, 6, 5, null, null]);
  assert.deepEqual(tirsDe(t, 'away'), UDINESE_PUBLIE);
  assert.deepEqual(t.incoherents, [{ camp: 'home', groupe: 'surface', total: 15, valeurs: { shots_insidebox: 11, shots_outsidebox: 5 } }]);
});

test('E6 : « Total Shots » absent pour Venezia — la famille de Venezia coupée comme avant (manquantes), la garde ne juge rien', () => {
  const t = traduire(avec({}, [[3, VENEZIA]]));
  assert.deepEqual([t.etat, t.motif], ['ecrit', null]);
  assert.deepEqual(tirsDe(t, 'home'), [null, null, null, null, null, null]);
  assert.deepEqual(tirsDe(t, 'away'), UDINESE_PUBLIE);
  assert.deepEqual(t.incoherents, []);
  assert.deepEqual(t.manquantes, [{ camp: 'home', colonne: 'total_shots' }]);
});

test('E7 : 0 dans la surface et 0 hors de la surface — une somme nulle ne se juge pas (la règle exige plus de 0), tout est gardé', () => {
  const t = traduire(avec({ 146: ['0', '9'], 147: ['0', '4'] }));
  assert.deepEqual([t.etat, t.motif], ['ecrit', null]);
  assert.deepEqual(tirsDe(t, 'home'), [15, 4, 6, 5, 0, 0]);
  assert.deepEqual(t.incoherents, []);
});

test('E8 : « Shots Blocked » absent pour Venezia — un terme NULL ne se juge pas : 4 + 6 (+ NULL) n’est pas « faux »', () => {
  const t = traduire(avec({}, [[6, VENEZIA]]));
  assert.deepEqual([t.etat, t.motif], ['ecrit', null]);
  assert.deepEqual(tirsDe(t, 'home'), [15, 4, 6, null, 10, 5]);
  assert.deepEqual(t.incoherents, []);
  // Le même NULL avec des cadrés plus nombreux que les tirs : la règle « cadrés > tirs » se juge seule.
  const a = traduire(avec({ 4: ['16', '5'] }, [[5, VENEZIA], [6, VENEZIA]]));
  assert.deepEqual(tirsDe(a, 'home'), [15, null, null, null, 10, 5]);
  assert.deepEqual(a.incoherents, [{ camp: 'home', groupe: 'cadres', total: 15, valeurs: { shots_on_goal: 16 } }]);
});

test('E9 : la trace — « ecrit », motif « tirs-impossibles », ni « illisible » ni « manquante » de plus ; trois valeurs de moins', () => {
  const e1 = traduire(lire(BASE));
  const t = traduire(avec({ 5: ['7', '4'] }));
  assert.deepEqual([t.etat, t.motif], ['ecrit', 'tirs-impossibles']);
  assert.ok(MOTIFS_STATISTIQUES_365.includes(t.motif), 'le motif est l’un des motifs figés');
  assert.deepEqual(t.illisibles, e1.illisibles, 'une valeur lisible mais fausse n’est pas « illisible »');
  assert.deepEqual(t.manquantes, e1.manquantes, 'ni « manquante » (l’étape dirait « écrit sans tirs »)');
  assert.equal(nonNuls(t), nonNuls(e1) - 3);
});

test('E10 : le « 0 » de remplissage du xG cadré se juge sur les tirs cadrés PUBLIÉS (la garde passe après lui)', () => {
  const t = traduire(avec({ 79: ['0', '0'], 4: ['16', '14'] }));
  assert.deepEqual([t.home.xgot, t.away.xgot], [null, null]);
  assert.deepEqual(t.illisibles.filter((x) => x.colonne === 'xgot'), [{ camp: 'home', colonne: 'xgot', valeur: '0' }, { camp: 'away', colonne: 'xgot', valeur: '0' }]);
  assert.deepEqual(t.incoherents.map((x) => `${x.camp}:${x.groupe}`), ['home:cadres', 'away:cadres']);
});

test('E11 : le miroir du contrôle — ce que la garde laisse écrire ne rougit jamais « Chiffres d’équipe impossibles » ; sans la garde, les mêmes tirs publiés rougissent (témoin obligé)', () => {
  const fautifs = [{ 4: ['16', '5'] }, { 5: ['7', '4'] }, { 146: ['11', '9'] }];
  for (const v of fautifs) {
    assert.ok(vuSansLaGarde(avec(v)).includes('impossible/equipe'), `témoin : ${JSON.stringify(v)} publié tel quel rougit`);
    assert.ok(!vuParLeControle(traduire(avec(v))).includes('impossible/equipe'), `${JSON.stringify(v)} : plus rien d’impossible`);
  }
  for (const [v, sans] of [[{ 146: ['0', '9'], 147: ['0', '4'] }, []], [{}, [[6, VENEZIA]]], [{ 4: ['16', '5'] }, [[5, VENEZIA], [6, VENEZIA]]]]) {
    assert.ok(!vuParLeControle(traduire(avec(v, sans))).includes('impossible/equipe'), JSON.stringify([v, sans]));
  }
  // Une boucle fixe sur chaque tir de Venezia : aucune valeur ne laisse passer un impossible ; les faux publiés sont comptés.
  let faux = 0;
  for (const [, id] of TIRS) {
    for (const valeur of ['0', '1', '3', '4', '9', '14', '15', '16', '30']) {
      const r = avec({ [id]: [valeur, String(publiee(lire(BASE), id, UDINESE))] });
      if (vuSansLaGarde(r).includes('impossible/equipe')) faux++;
      assert.ok(!vuParLeControle(traduire(r)).includes('impossible/equipe'), `tir ${id} = ${valeur}`);
    }
  }
  assert.ok(faux >= 30, `${faux} réponses fabriquées fausses sans la garde : la boucle n’est pas « libre »`);
});

test('E12 : les 20 vraies réponses — « incoherents » égale le recalcul fait ici à part (aucun camp fautif) ; le même recalcul trouve le camp faux de E3', () => {
  assert.equal(IDS.length, 20);
  for (const id of IDS) {
    const r = lire(id);
    const t = traduireStatistiques365(r, { gameId: id, finDeLaRangee: { 4845106: 'afterpenalties', 4882336: 'afterextra' }[id] ?? null });
    assert.equal(t.etat, 'ecrit', String(id));
    assert.deepEqual(t.incoherents.map((x) => `${x.camp}:${x.groupe}`), fautifsPublies(r), String(id));
    assert.deepEqual(t.incoherents, [], `${id} : 0 camp fautif (vérifié par le coordinateur)`);
    assert.equal(t.motif, null, String(id));
  }
  assert.deepEqual(fautifsPublies(avec({ 5: ['7', '4'] })), ['home:cadres'], 'le recalcul voit un camp faux : il n’est pas « libre »');
});

test('E13 : variante A — quand la somme est fausse, les cadrés sont vidés aussi (le xG cadré n’est jamais jugé sur un cadré douteux)', () => {
  const t = traduire(avec({ 5: ['7', '4'] }));
  assert.equal(t.home.shots_on_goal, null);
  // Les deux groupes faux d'un même camp, puis les deux camps faux : chacun dit, dans l'ordre.
  const deux = traduire(avec({ 4: ['16', '5'], 146: ['11', '9'] }));
  assert.deepEqual(tirsDe(deux, 'home'), [15, null, null, null, null, null]);
  assert.deepEqual(deux.incoherents.map((x) => `${x.camp}:${x.groupe}`), ['home:cadres', 'home:surface']);
  const camps = traduire(avec({ 4: ['16', '14'] }));
  assert.deepEqual([tirsDe(camps, 'home'), tirsDe(camps, 'away')], [[15, null, null, null, 10, 5], [13, null, null, null, 9, 4]]);
});

test('E14 : autant de tirs cadrés que de tirs (Venezia : 5 tirs, 5 cadrés, 0 non cadré, 0 contré, 3 + 2 dans et hors de la surface) — juste : rien de vidé, motif null (la règle 1 exige PLUS de cadrés que de tirs)', () => {
  const r = avec({ 3: ['5', '13'], 4: ['5', '5'], 5: ['0', '4'], 6: ['0', '4'], 146: ['3', '9'], 147: ['2', '4'] });
  const t = traduire(r);
  assert.deepEqual([t.etat, t.motif], ['ecrit', null]);
  assert.deepEqual(tirsDe(t, 'home'), [5, 5, 0, 0, 3, 2]);
  assert.deepEqual(tirsDe(t, 'away'), UDINESE_PUBLIE);
  assert.deepEqual(t.incoherents, []);
  assert.deepEqual(fautifsPublies(r), [], 'le recalcul à part : aucun camp fautif');
});

test('la marque : « ecrit » garde le seul motif « tirs-impossibles » (liste blanche), et seulement à une première écriture ; tout autre motif d’un « ecrit » devient null ; « vide » et « refus » gardent le leur', () => {
  const le = '2026-12-05T10:00:00.000Z';
  assert.equal(marqueStatistiques365({ etat: 'ecrit', motif: 'tirs-impossibles', le, gameId: BASE, revision: 2 }).motif, 'tirs-impossibles');
  assert.equal(marqueStatistiques365({ etat: 'ecrit', motif: 'valeurs-exclues', le, gameId: BASE, revision: 2 }).motif, null);
  assert.equal(marqueStatistiques365({ etat: 'ecrit', motif: null, le, gameId: BASE, revision: 2 }).motif, null);
  assert.equal(marqueStatistiques365({ etat: 'vide', motif: 'sans-statistiques', le, gameId: BASE, revision: 2 }).motif, 'sans-statistiques');
  assert.equal(marqueStatistiques365({ etat: 'refus', motif: 'camp-inverse', le, gameId: BASE, revision: 2 }).motif, 'camp-inverse');
  // 2e tour (T2-1) : à une relecture (des chiffres déjà écrits, revisionEcrite365(avant) non null), l'écrivain n'écrit que
  // les colonnes neuves et ne remplace jamais un nombre — rien n'est vidé au magasin : le motif devient null.
  const ecritR1 = { etat: 'ecrit', motif: null, essais: 1, le, gameId: BASE, revision: 1 };
  assert.equal(marqueStatistiques365({ etat: 'ecrit', motif: 'tirs-impossibles', avant: ecritR1, le, gameId: BASE, revision: 2 }).motif, null, 'avant : « ecrit » de révision 1');
  const rienDeNeuf = { etat: 'vide', motif: 'rien-de-neuf', essais: 1, le, gameId: BASE, revision: 2, ecritRevision: 1 };
  assert.equal(marqueStatistiques365({ etat: 'ecrit', motif: 'tirs-impossibles', avant: rienDeNeuf, le, gameId: BASE, revision: 2 }).motif, null, 'avant : « vide » rien-de-neuf, ecritRevision 1');
  const sansStatistiques = { etat: 'vide', motif: 'sans-statistiques', essais: 2, le, gameId: BASE, revision: 2 };
  assert.equal(marqueStatistiques365({ etat: 'ecrit', motif: 'tirs-impossibles', avant: sansStatistiques, le, gameId: BASE, revision: 2 }).motif, 'tirs-impossibles', 'avant : « vide » sans-statistiques, jamais rien d’écrit : une première écriture');
  // Le même motif partout : la traduction, le module pur tirsAuMagasin365.js, le contrôle quotidien (qui le prend du
  // module) et l'outil D1.
  assert.ok(MOTIFS_STATISTIQUES_365.includes('tirs-impossibles'));
  assert.deepEqual([MOTIF_TIRS_IMPOSSIBLES_365, D.__testing.MOTIF_TIRS_VIDES_365, MOTIF_D1], ['tirs-impossibles', 'tirs-impossibles', 'tirs-impossibles']);
});

test('les fichiers du lot : fins de ligne LF, aucun retour chariot, sans BOM, finis par une fin de ligne', () => {
  const FICHIERS = [
    'src/data/sources365/statistiques365.js',
    'src/data/sources365/tirsAuMagasin365.js',
    'src/data/db/dailyChecks.js',
    'scripts/sources365/tirs-vides-365.mjs',
    'test/statistiques365.test.mjs',
    'test/statistiques365Coherence.test.mjs',
    'test/statistiques365CoherenceMagasin.test.mjs',
    'test/tirsVides365.test.mjs',
    'test/tirsAuMagasin365.test.mjs',
    'test/controleQuotidienTirsVides365.test.mjs',
    'test/aides/script-tirs-vides-365.mjs',
    'test/controleQuotidienL34.test.mjs',
    'test/controleQuotidienFeuilles365.test.mjs'
  ];
  for (const f of FICHIERS) {
    const octets = fs.readFileSync(path.join(SERVEUR, f));
    assert.equal(octets.includes(13), false, `${f} : fins de ligne LF, aucun retour chariot`);
    assert.notDeepEqual([...octets.subarray(0, 3)], [0xef, 0xbb, 0xbf], `${f} : sans BOM`);
    assert.equal(octets.at(-1), 10, `${f} : fini par une fin de ligne`);
  }
});
