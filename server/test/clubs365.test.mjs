/**
 * LOT C-1 du branchement sur 365Scores (décisions 75 et 76 ; conception C-E1 § 5.4 point 1, annexes F.1 et G.1 « B ») —
 * quel club FotMob est ce club 365Scores ? (data/sources365/clubs365.js ; sa table est écrite par
 * scripts/sources365/poser-clubs365.mjs, jamais à la main). Écrit le 03/12/2026.
 *   node --test server/test/clubs365.test.mjs        (depuis la racine `code` de la piste)
 *
 * Aucun réseau, aucune base : seule la table est lue, par le module.
 *   K1 la table chargée : les 949 lignes du vote de B, à l'octet (sha1 de table-365.json), puis 13 lignes nommées
 *      (Vicenza, puis les 12 clubs promus du 02/01/2027) ; 0 anomalie ; chaque ligne de B rend son club et son
 *      nom FotMob.
 *   K2 un pour un : identifiant 365Scores et club FotMob uniques dans toute la table ; un doublon d'id365 injecté
 *      (même vers le même club), un id365 à deux clubs, un club à deux id365 → écartés (null) et listés.
 *   K3 le jumeau fotmob-145007 (LR Vicenza) n'est jamais rendu, même par une ligne injectée qui le donnerait.
 *   K4 la ligne nommée 261 → fotmob-9877 est lue avec sa preuve, sa décision et sa date ; elle n'est pas dans le vote.
 *   K5 une ligne nommée sans preuve (ou sans décision, sans date, avec un jumeau illisible) est refusée ; une ligne
 *      sans preuve du tout aussi ; la vraie ligne de Vicenza sans sa preuve aussi.
 *   K6 entrées mal formées ou inconnues → null, jamais un à-peu-près ; lignes illisibles listées.
 *   K7 pureté : entrées intactes, une réponse neuve à chaque appel.
 *   K8 (lot C-0b, 03/12) la règle des lignes nommées, recopiée dans clubsEspn.js (lot C-1) : même texte dans les deux
 *      copies (RE_CLUB, RE_DATE, texte, PREUVE_NOMMEE, fauteDeLigneNommee), mêmes réponses sur les cas de K5.
 *   K9 (lot CQ-1a, 02/01/2027) les 12 clubs promus nommés (CQ-1, point 3) : chacun rend son club et son nom FotMob,
 *      avec sa preuve, sa décision et sa date, hors vote, sans jumeau ; Atlético FC (365Scores 83318) reste inconnu.
 *      Témoins : une ligne retirée n'est plus rendue ; un club repris par un autre numéro fait écarter les deux.
 *   K10 (lot CQ-1a, relecture du 02/01/2027) la table suit le fichier des lignes nommées : ses 13 lignes nommées sont
 *      celles de scripts/sources365/lignes-nommees-365.json, à l'identique (une preuve retouchée dans le fichier sans
 *      reposer la table, ou dans la table à la main, rougit).
 * Rouges connus (sur une copie, compte rendu lot-C0-C1.md) : un doublon d'id365 injecté dans la table (K1, K2) ; la
 * preuve retirée de la ligne nommée (K1, K4) ; le contrôle des doublons ou celui de la preuve retiré du module (K2, K5) ;
 * une des deux copies de la règle qui dérive (K8, témoins rouges intégrés).
 * Si la table de B est un jour revotée : relancer poser-clubs365.mjs, puis mettre SHA1_TABLE_B à jour EN LE DISANT.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  clubDe365, id365Normal, indexerClubs365, fauteDeLigneNommee, ANOMALIES_CLUBS_365, JUMEAUX_ECARTES_365, TABLE_CLUBS_365,
  LIGNES_NOMMEES_CLUBS_365, PREUVE_VOTE_365, PREUVE_NOMMEE
} from '../src/data/sources365/clubs365.js';
import { fauteDeLigneNommee as fauteEspn, PREUVE_NOMMEE as PREUVE_NOMMEE_ESPN } from '../src/data/sources365/clubsEspn.js';

globalThis.fetch = () => { throw new Error('aucun réseau dans les essais'); };

/** source-365/donnees/identites/table-365.json, la table du vote de B (02/12/2026), 949 lignes. */
const SHA1_TABLE_B = '147cab27e7d942a56e6978d9b58c6120ed536e28';
const sha1 = (t) => crypto.createHash('sha1').update(t).digest('hex');
const TOUTES = [...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365];
const vote = (id365, n, nom = `Club ${n}`) => ({ id365, team_id: `fotmob-${n}`, nom_fotmob: nom, preuve: PREUVE_VOTE_365 });
const NOMMEE = Object.freeze({
  id365: 900001, team_id: 'fotmob-900001', nom_fotmob: 'Témoin', preuve: PREUVE_NOMMEE,
  nommee: Object.freeze({ decision: 'décision de l\'orchestrateur', date: '2026-12-03', preuve: 'preuve du témoin', jumeau_ecarte: 'fotmob-900002' })
});
const avecNommee = (champs) => ({ ...NOMMEE, nommee: { ...NOMMEE.nommee, ...champs } });

test('K1 la table chargée : les 949 lignes de B à l\'octet, puis les 13 lignes nommées ; 0 anomalie', () => {
  assert.deepEqual(ANOMALIES_CLUBS_365, []);
  assert.equal(TABLE_CLUBS_365.length, 949);
  assert.equal(LIGNES_NOMMEES_CLUBS_365.length, 13);
  assert.equal(sha1(JSON.stringify(TABLE_CLUBS_365, null, 1) + '\n'), SHA1_TABLE_B);
  for (const l of TABLE_CLUBS_365) {
    assert.equal(l.preuve, PREUVE_VOTE_365);
    assert.ok(l.voix >= 3 && l.voix_pour <= l.voix && l.part >= 0.9, `ligne ${l.id365}`);
    assert.deepEqual(clubDe365(l.id365), { teamId: l.team_id, nomFotmob: l.nom_fotmob });
  }
});

test('K2 un pour un : dans la table ; doublon d\'id365 injecté, id365 à deux clubs, club à deux id365 → écartés et listés', () => {
  assert.equal(new Set(TOUTES.map((l) => l.id365)).size, TOUTES.length);
  assert.equal(new Set(TOUTES.map((l) => l.team_id)).size, TOUTES.length);
  const { index, anomalies } = indexerClubs365([vote(1, 10), vote(2, 20), vote(2, 20), vote(3, 30), vote(3, 31), vote(4, 40), vote(5, 40)]);
  assert.deepEqual(clubDe365(1, index), { teamId: 'fotmob-10', nomFotmob: 'Club 10' });
  for (const id of [2, 3, 4, 5]) assert.equal(clubDe365(id, index), null, `écarté : ${id}`);
  assert.deepEqual(anomalies.map((a) => a.motif).sort(), [
    'club FotMob à plusieurs identifiants 365Scores', 'identifiant 365Scores en double', 'identifiant 365Scores en double'
  ]);
  // la vraie table, une de ses lignes recopiée une seconde fois : les deux sont écartées, rien d'autre ne bouge
  const l = TABLE_CLUBS_365[0];
  const r = indexerClubs365([...TOUTES, { ...l }]);
  assert.equal(clubDe365(l.id365, r.index), null);
  assert.deepEqual(r.anomalies, [{ motif: 'identifiant 365Scores en double', id365: l.id365, clubs: [l.team_id, l.team_id] }]);
  assert.equal(r.index.size, TOUTES.length - 1);
});

test('K3 le jumeau fotmob-145007 n\'est jamais rendu', () => {
  assert.deepEqual(JUMEAUX_ECARTES_365, ['fotmob-145007']);
  for (const l of TOUTES) assert.notEqual(clubDe365(l.id365)?.teamId, 'fotmob-145007', `ligne ${l.id365}`);
  // une ligne votée qui le donnerait est écartée et listée ; la ligne nommée reste lue
  const r = indexerClubs365([...TOUTES, vote(424242, 145007, 'LR Vicenza')]);
  assert.equal(clubDe365(424242, r.index), null);
  assert.deepEqual(r.anomalies, [{ motif: 'jumeau écarté par une ligne nommée', id365: 424242, team_id: 'fotmob-145007' }]);
  assert.deepEqual(clubDe365(261, r.index), { teamId: 'fotmob-9877', nomFotmob: 'Vicenza' });
});

test('K4 la ligne nommée 261 → fotmob-9877, lue avec sa preuve, sa décision et sa date', () => {
  assert.deepEqual(clubDe365(261), { teamId: 'fotmob-9877', nomFotmob: 'Vicenza' });
  assert.deepEqual(clubDe365('261'), { teamId: 'fotmob-9877', nomFotmob: 'Vicenza' });
  const [l] = LIGNES_NOMMEES_CLUBS_365;
  assert.equal(l.id365, 261);
  assert.equal(l.team_id, 'fotmob-9877');
  assert.equal(l.preuve, PREUVE_NOMMEE);
  assert.equal(fauteDeLigneNommee(l), null);
  assert.equal(l.nommee.decision, 'décision de l\'orchestrateur');
  assert.equal(l.nommee.date, '2026-12-03');
  assert.equal(l.nommee.jumeau_ecarte, 'fotmob-145007');
  assert.deepEqual(l.nommee.vote, { voix: 6, voix_pour: 6 });
  for (const morceau of ['59671xx', '10000243xx', 'fotmob-9877', 'fotmob-145007', '21/11']) assert.ok(l.nommee.preuve.includes(morceau), morceau);
  assert.match(l.nommee.source, /mesures-copie-notes\.md, n° 2/);
  // hors vote : ni 261, ni Vicenza, ni son jumeau dans la table de B
  assert.ok(!TABLE_CLUBS_365.some((x) => x.id365 === 261 || x.team_id === 'fotmob-9877' || x.team_id === 'fotmob-145007'));
});

test('K5 une ligne nommée sans preuve est refusée, comme une ligne sans preuve du tout', () => {
  assert.equal(fauteDeLigneNommee(NOMMEE), null);
  assert.deepEqual(clubDe365(900001, indexerClubs365([NOMMEE]).index), { teamId: 'fotmob-900001', nomFotmob: 'Témoin' });
  const cas = [
    [avecNommee({ preuve: undefined }), 'ligne nommée sans preuve'],
    [avecNommee({ preuve: '   ' }), 'ligne nommée sans preuve'],
    [{ ...NOMMEE, nommee: undefined }, 'ligne nommée sans preuve'],
    [{ ...NOMMEE, nommee: 'preuve en texte seul' }, 'ligne nommée sans preuve'],
    [avecNommee({ decision: '' }), 'ligne nommée sans décision'],
    [avecNommee({ date: '03/12/2026' }), 'ligne nommée sans date'],
    [avecNommee({ date: undefined }), 'ligne nommée sans date'],
    [avecNommee({ jumeau_ecarte: 'fotmob-900001' }), 'ligne nommée : jumeau écarté illisible'],
    [avecNommee({ jumeau_ecarte: 'LR Vicenza' }), 'ligne nommée : jumeau écarté illisible'],
    [{ ...NOMMEE, preuve: undefined }, 'ligne sans preuve'],
    [{ ...NOMMEE, preuve: 'vote-espn' }, 'ligne sans preuve']
  ];
  for (const [l, motif] of cas) {
    const r = indexerClubs365([l]);
    assert.equal(clubDe365(900001, r.index), null, motif);
    assert.deepEqual(r.anomalies.map((a) => a.motif), [motif], motif);
  }
  // la vraie ligne de Vicenza, sa preuve retirée : refusée, listée ; le reste de la table ne bouge pas
  const [v] = LIGNES_NOMMEES_CLUBS_365;
  const r = indexerClubs365([...TABLE_CLUBS_365, { ...v, nommee: { ...v.nommee, preuve: undefined } }]);
  assert.equal(clubDe365(261, r.index), null);
  assert.deepEqual(r.anomalies, [{ motif: 'ligne nommée sans preuve', id365: 261, team_id: 'fotmob-9877' }]);
  assert.equal(r.index.size, TABLE_CLUBS_365.length);
});

test('K6 entrées mal formées ou inconnues → null ; lignes illisibles listées', () => {
  for (const x of ['261abc', '0261', '26 1', '2.61e2', '', '-261', 'id:261', null, undefined, {}, [261], 261.5, -261, 0, NaN, Infinity, true]) {
    assert.equal(clubDe365(x), null, `mal formé : ${String(x)}`);
  }
  assert.equal(clubDe365(999999999), null);
  assert.equal(id365Normal(' 261 '), 261);
  assert.equal(id365Normal('261'), 261);
  const { index, anomalies } = indexerClubs365([
    { id365: 'x', team_id: 'fotmob-1', nom_fotmob: 'A', preuve: PREUVE_VOTE_365 },
    { id365: 7, team_id: 'Vicenza', nom_fotmob: 'A', preuve: PREUVE_VOTE_365 },
    { id365: 8, team_id: 'fotmob-8', preuve: PREUVE_VOTE_365 },
    null
  ]);
  assert.equal(index.size, 0);
  assert.deepEqual(anomalies.map((a) => a.motif), ['ligne illisible', 'ligne illisible', 'ligne illisible', 'ligne illisible']);
  assert.equal(indexerClubs365(undefined).index.size, 0);
});

test('K7 pureté : entrées intactes, une réponse neuve à chaque appel', () => {
  const lignes = [vote(1, 10), { ...NOMMEE }, vote(2, 20), vote(2, 20)];
  const avant = JSON.stringify(lignes);
  indexerClubs365(lignes);
  assert.equal(JSON.stringify(lignes), avant);
  const c = clubDe365(261);
  c.teamId = 'fotmob-145007';
  assert.deepEqual(clubDe365(261), { teamId: 'fotmob-9877', nomFotmob: 'Vicenza' });
});

test('K8 la règle des lignes nommées, recopiée dans clubsEspn.js : même texte dans les deux copies, mêmes réponses ; une copie qui dérive est vue', () => {
  const lireSource = (chemin) => fs.readFileSync(new URL(chemin, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const copie365 = lireSource('../src/data/sources365/clubs365.js');
  const copieEspn = lireSource('../src/data/sources365/clubsEspn.js');
  /** Le texte d'une déclaration (comme T13 de client365.test.mjs) : une fonction jusqu'à son accolade fermante, une constante jusqu'à son « ; ». */
  function extraire(source, debut) {
    const i = source.indexOf(debut);
    assert.ok(i >= 0, `${debut} introuvable`);
    assert.equal(source.indexOf(debut, i + 1), -1, `${debut} en double`);
    const fonction = /\bfunction\s/.test(debut);
    let profondeur = 0;
    let corps = false;
    for (let k = i; k < source.length; k++) {
      const ch = source[k];
      if ('([{'.includes(ch)) {
        profondeur++;
        if (ch === '{') corps = true;
      } else if (')]}'.includes(ch)) {
        profondeur--;
        if (fonction && corps && profondeur === 0 && ch === '}') return source.slice(i, k + 1);
      } else if (!fonction && ch === ';' && profondeur === 0) return source.slice(i, k + 1);
    }
    throw new Error(`fin de ${debut} introuvable`);
  }
  const REGLE = ['const RE_CLUB = ', 'const RE_DATE = ', 'const texte = ', 'export const PREUVE_NOMMEE = ', 'export function fauteDeLigneNommee('];
  const ecarts = (a, b) => REGLE.filter((debut) => extraire(a, debut) !== extraire(b, debut));
  assert.deepEqual(ecarts(copie365, copieEspn), [], 'les deux copies de la règle des lignes nommées ont dérivé');
  assert.ok(extraire(copie365, 'export function fauteDeLigneNommee(').endsWith('return null;\n}'), 'la fonction est lue en entier');

  // Témoins rouges : une copie qui dérive, dans un message, dans la borne d'une date ou dans un motif, est vue.
  const deriver = (source, avant, apres) => {
    assert.equal(source.split(avant).length, 2, `« ${avant} » doit être unique`);
    return source.replace(avant, apres);
  };
  assert.deepEqual(ecarts(copie365, deriver(copieEspn, "'ligne nommée sans date'", "'ligne nommée sans sa date'")), ['export function fauteDeLigneNommee(']);
  assert.deepEqual(ecarts(deriver(copie365, '|1[0-2])-', '|1[0-3])-'), copieEspn), ['const RE_DATE = ']);
  assert.deepEqual(ecarts(copie365, deriver(copieEspn, 'const RE_CLUB = /^fotmob-[1-9]', 'const RE_CLUB = /^fotmob-[0-9]')), ['const RE_CLUB = ']);
  assert.deepEqual(ecarts(copie365, deriver(copieEspn, "x.trim() !== ''", 'x !== \'\'')), ['const texte = ']);

  // Les mêmes réponses, cas par cas (ceux de K5, plus des lignes complètes).
  const avec = (nommee) => ({ ...NOMMEE, nommee: nommee === undefined ? undefined : nommee === null ? null : { ...NOMMEE.nommee, ...nommee } });
  const cas = [
    NOMMEE,
    avec({ jumeau_ecarte: null }),
    avec({ jumeau_ecarte: undefined }),
    avec({ preuve: '' }),
    avec({ preuve: '   ' }),
    avec({ preuve: 12 }),
    avec({ decision: '' }),
    avec({ decision: null }),
    avec({ date: '' }),
    avec({ date: '2026-13-01' }),
    avec({ date: '1999-12-03' }),
    avec({ date: '2026-12-3' }),
    avec({ date: 20261203 }),
    avec({ jumeau_ecarte: 'fotmob-0' }),
    avec({ jumeau_ecarte: 'fotmob-900001' }),
    avec({ jumeau_ecarte: 145007 }),
    avec({ jumeau_ecarte: 'x' }),
    avec(null),
    avec(undefined),
    { ...NOMMEE, nommee: [] },
    { ...NOMMEE, nommee: 'preuve' },
    { id365: 1, team_id: 'fotmob-1', preuve: PREUVE_NOMMEE },
    null,
    undefined,
    ...LIGNES_NOMMEES_CLUBS_365
  ];
  const reponses = cas.map((l) => fauteDeLigneNommee(l));
  assert.deepEqual(cas.map((l) => fauteEspn(l)), reponses);
  // Le jeu de cas couvre bien les quatre refus de la règle (preuve, décision, date, jumeau), et l'acceptation.
  assert.equal(new Set(reponses).size, 5, `réponses vues : ${[...new Set(reponses)].join(' | ')}`);
  assert.ok(reponses.includes(null));
  assert.equal(PREUVE_NOMMEE_ESPN, PREUVE_NOMMEE);
});

/** Les 12 clubs promus nommés le 02/01/2027 (CQ-1, point 3 ; lot CQ-1a) : 365Scores → club FotMob et nom FotMob. */
const PROMUS_2027 = [
  [1909, 'fotmob-6545', 'Falkenbergs FF'],
  [1902, 'fotmob-8449', 'IFK Norrköping'],
  [23765, 'fotmob-581838', 'Novorizontino'],
  [1782, 'fotmob-109706', 'Vila Nova'],
  [837, 'fotmob-2201', 'Cork City'],
  [843, 'fotmob-1578', 'UCD'],
  [8636, 'fotmob-4407', 'Deportes Quindío'],
  [8635, 'fotmob-7731', 'Real Cartagena'],
  [11917, 'fotmob-568706', 'Deportivo Madryn'],
  [873, 'fotmob-10227', 'Godoy Cruz'],
  [57844, 'fotmob-1134568', 'Nueve de Octubre'],
  [1936, 'fotmob-6701', 'FC KTP']
];

test('K9 les 12 clubs promus nommés le 02/01/2027 : chacun rend son club et son nom FotMob, hors vote et sans jumeau ; Atlético FC (83318) reste inconnu', () => {
  assert.deepEqual(LIGNES_NOMMEES_CLUBS_365.slice(1).map((l) => [l.id365, l.team_id, l.nom_fotmob]), PROMUS_2027);
  for (const [id365, teamId, nomFotmob] of PROMUS_2027) {
    assert.deepEqual(clubDe365(id365), { teamId, nomFotmob }, `${id365}`);
    const l = LIGNES_NOMMEES_CLUBS_365.find((x) => x.id365 === id365);
    assert.equal(l.preuve, PREUVE_NOMMEE);
    assert.equal(fauteDeLigneNommee(l), null);
    assert.equal(l.nommee.decision, 'décision de l\'orchestrateur');
    assert.equal(l.nommee.date, '2027-01-02');
    assert.equal(l.nommee.jumeau_ecarte, undefined, `${id365} : aucun jumeau`);
    assert.ok(l.nommee.preuve.startsWith(`365Scores ${id365} `), `${id365} : la preuve nomme le club 365Scores`);
    assert.ok(l.nommee.preuve.includes(teamId.slice('fotmob-'.length)), `${id365} : la preuve nomme le club FotMob`);
    assert.ok(!TABLE_CLUBS_365.some((x) => x.id365 === id365 || x.team_id === teamId), `${id365} : hors vote`);
  }
  // Mieux vaut un club non reconnu qu'un club mal reconnu : Atlético FC (Équateur) n'a pas de numéro FotMob sûr.
  assert.equal(clubDe365(83318), null);
  assert.deepEqual(JUMEAUX_ECARTES_365, ['fotmob-145007']);
  // Témoin : sans la ligne de Cork City, 837 n'est plus rendu ; rien d'autre ne bouge.
  const sans = indexerClubs365([...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365.filter((x) => x.id365 !== 837)]);
  assert.equal(clubDe365(837, sans.index), null);
  assert.deepEqual(sans.anomalies, []);
  assert.equal(sans.index.size, TOUTES.length - 1);
  // Témoin : un autre numéro 365Scores qui reprendrait le club de Falkenbergs fait écarter les deux (un pour un).
  const double = indexerClubs365([...TOUTES, { ...LIGNES_NOMMEES_CLUBS_365[1], id365: 83318 }]);
  assert.equal(clubDe365(83318, double.index), null);
  assert.equal(clubDe365(1909, double.index), null);
  assert.deepEqual(double.anomalies.map((a) => a.motif), ['club FotMob à plusieurs identifiants 365Scores']);
});

/** poser-clubs365.mjs recopie les lignes nommées telles quelles, après les 949 du vote : la table suit le fichier. */
test('K10 la table suit le fichier des lignes nommées : ses 13 lignes nommées sont celles de lignes-nommees-365.json, à l\'identique', () => {
  const source = JSON.parse(fs.readFileSync(new URL('../scripts/sources365/lignes-nommees-365.json', import.meta.url), 'utf8'));
  assert.equal(source.length, 13);
  assert.deepEqual([...LIGNES_NOMMEES_CLUBS_365], source);
});
