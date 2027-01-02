/**
 * Lot L3-4, 2e tour (T2-A, oui de Pierre le 01/01/2027 à 12 h 05) — « Feuilles de match en retard » et les rencontres
 * de 365Scores, règles pures.
 *   node --test test/controleQuotidienFeuilles365.test.mjs        (depuis server/)
 *
 * Toute rangée de 365Scores porte la marque « sans feuille » (posée à l'écriture, pas par la source) : elle ne l'excuse
 * donc plus. L'appli ne demande ses statistiques que 48 h après le coup d'envoi (AGE_MIN_STATS_365_MS, etapes365.js) :
 * une rencontre de 365Scores est regardée un jour plus tard que les autres, datée d'il y a 3 ou 4 jours (jours UTC).
 * Les autres rencontres (FotMob) gardent leur règle, au texte près : 2 ou 3 jours, « sans feuille » excuse.
 *
 * La fonction completude() est essayée seule (dailyChecks.js, __testing), sur des rencontres faites ici et une base
 * factice (la seule lecture de la fraîcheur du magasin) : aucune base ouverte, aucun réseau. Les mêmes cas, lus dans une
 * vraie base d'essai (source_ref et marque « sans feuille » écrits en SQL) : controleQuotidienL34.test.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/data/db/dailyChecks.js';
import { AGE_MIN_STATS_365_MS } from '../src/data/sources365/etapes365.js';

const { completude } = D.__testing;
const MAINTENANT = Date.parse('2026-10-05T12:00:00.000Z');
const PHRASE = 'un match toujours sans statistiques d’équipe 2 à 3 jours après (3 à 4 jours pour un match de 365Scores, dont l’appli lit les statistiques 48 h après le coup d’envoi) ; un match marqué « sans feuille » par FotMob n’est pas compté';
const ANCIENNE = 'un match joué depuis plus d’un jour sans statistiques, ni marqué « sans feuille » par la source';

/** Une base factice : la seule lecture de completude() hors des rencontres, la fraîcheur du magasin. */
const base = { prepare: (sql) => ({ get: () => (String(sql).includes('MAX(updated_at)') ? { u: '2026-10-05T10:00:00.000Z', n: 1 } : { d: '2026-10-05' }) }) };

/** Une rencontre jouée (2-1), comme lireRencontres la rend ; `cas` donne la clé et les noms. */
const rencontre = (cas, date, plus = {}) => ({
  matchKey: `${date}-feuille-${cas}`,
  date,
  league: 'EFL Cup',
  homeName: `Feuille ${cas} Dom`,
  awayName: `Feuille ${cas} Ext`,
  homeId: `fotmob-9903${cas.length}1`,
  awayId: `fotmob-9903${cas.length}2`,
  homeGoals: 2,
  awayGoals: 1,
  reason: null,
  awarded: false,
  noSheet: false,
  fotmobId: null,
  ...plus
});

/** Les rencontres des essais : de 365Scores (de365 = oui) ou de FotMob. */
const CAS = [
  ['j3', '2026-10-02', true, {}],
  ['j4', '2026-10-01', true, {}],
  ['j2', '2026-10-03', true, {}],
  ['j5', '2026-09-30', true, {}],
  ['j3s', '2026-10-02', true, {}],
  ['j3n', '2026-10-02', true, { homeGoals: null, awayGoals: null }],
  ['j3x', '2026-10-02', true, { reason: 'abandoned' }],
  ['j3t', '2026-10-02', true, { awarded: true }],
  ['f3', '2026-10-02', false, { noSheet: true, fotmobId: '990173' }],
  ['f2', '2026-10-03', false, { fotmobId: '990172' }],
  ['f3n', '2026-10-02', false, { fotmobId: '990174' }],
  ['f4', '2026-10-01', false, { fotmobId: '990175' }],
  ['f1', '2026-10-04', false, { fotmobId: '990176' }]
];

/** Le contexte de completude() ; `de365Lus` à faux : la lecture des source_ref a raté (ensemble vide). */
function contexte({ de365Lus = true } = {}) {
  const rencontres = new Map();
  const de365 = new Set();
  for (const [cas, date, est365, plus] of CAS) {
    // Toute rangée de 365Scores est « sans feuille » (marque posée à l'écriture).
    const r = rencontre(cas, date, est365 ? { noSheet: true, ...plus } : plus);
    rencontres.set(r.matchKey, r);
    if (est365 && de365Lus) de365.add(r.matchKey);
  }
  const stats = new Map([[rencontre('j3s', '2026-10-02').matchKey, { home: { corner_kicks: 6 }, away: { corner_kicks: 3 } }]]);
  return { database: base, maintenant: MAINTENANT, rencontres, stats, de365, de365Illisible: !de365Lus };
}

const cle = (cas) => `${CAS.find((c) => c[0] === cas)[1]}-feuille-${cas}`;
const retardsDe = (ctx) => completude(ctx).retards;
const constatDe = (retards, cas) => retards.find((c) => c.matchKey === cle(cas)) ?? null;

test('T2-A : l’attente des statistiques de 365Scores ne dépasse pas 48 h (sinon la fenêtre 365 de completude() est à décaler)', () => {
  assert.ok(Number.isFinite(AGE_MIN_STATS_365_MS) && AGE_MIN_STATS_365_MS > 0, String(AGE_MIN_STATS_365_MS));
  assert.ok(AGE_MIN_STATS_365_MS <= 48 * 3_600_000, 'si l’attente des statistiques de 365Scores dépasse 48 h, décaler la fenêtre 365 de completude()');
});

test('T2-A : le contrôle « Feuilles de match en retard » garde sa clé, sa famille, son libellé et sa couleur ; sa phrase, mot pour mot ; les 35 contrôles ne bougent pas', () => {
  const def = D.CONTROLES.find((c) => c.cle === 'feuilles-en-retard');
  assert.deepEqual([def.famille, def.libelle, def.classe], ['completude', 'Feuilles de match en retard', 'orange']);
  assert.equal(def.quoi, PHRASE);
  assert.notEqual(def.quoi, ANCIENNE);
  assert.ok(!D.CONTROLES.some((c) => c.quoi === ANCIENNE), 'l’ancienne phrase a disparu');
  // Les apostrophes courbes (U+2019), jamais droites, dans la phrase montrée à Pierre.
  assert.ok(!def.quoi.includes("'"));
  assert.equal(def.quoi.split('’').length - 1, 4);
  assert.equal(D.CONTROLES.length, 35);
  assert.equal(new Set(D.CONTROLES.map((c) => c.cle)).size, 35);
  assert.equal(D.CONTROLES.findIndex((c) => c.cle === 'feuilles-en-retard'), 23, 'à sa place, la 24e');
});

test('T2-A : une rencontre de 365Scores sans statistiques d’équipe, 3 jours puis 4 jours après : orange, à ne pas vérifier, au texte exact (sa marque « sans feuille » ne l’excuse pas)', () => {
  const retards = retardsDe(contexte());
  assert.deepEqual(
    [constatDe(retards, 'j3'), constatDe(retards, 'j4')].map((c) => c && { id: c.id, controle: c.controle, classe: c.classe, texte: c.texte, aVerifier: c.aVerifier, matchKey: c.matchKey, score: c.score }),
    [
      { id: `feuilles-en-retard:${cle('j3')}`, controle: 'feuilles-en-retard', classe: 'orange', texte: 'Feuille j3 Dom – Feuille j3 Ext du 02/10/2026 (2-1) : toujours sans statistiques d’équipe de 365Scores au magasin.', aVerifier: false, matchKey: cle('j3'), score: '2-1' },
      { id: `feuilles-en-retard:${cle('j4')}`, controle: 'feuilles-en-retard', classe: 'orange', texte: 'Feuille j4 Dom – Feuille j4 Ext du 01/10/2026 (2-1) : toujours sans statistiques d’équipe de 365Scores au magasin.', aVerifier: false, matchKey: cle('j4'), score: '2-1' }
    ]
  );
});

test('T2-A : une rencontre de 365Scores 2 jours après (avant-hier) ou 5 jours après, avec ses statistiques, sans score, arrêtée ou donnée sur tapis vert : rien', () => {
  const retards = retardsDe(contexte());
  for (const cas of ['j2', 'j5', 'j3s', 'j3n', 'j3x', 'j3t']) assert.equal(constatDe(retards, cas), null, cas);
});

test('T2-A : une rencontre de FotMob garde sa règle et son texte — « sans feuille » 3 jours après : rien ; sans statistiques ni « sans feuille », 2 ou 3 jours après : orange ; 1 ou 4 jours après : rien', () => {
  const retards = retardsDe(contexte());
  assert.equal(constatDe(retards, 'f3'), null, 'f3 : « sans feuille » chez FotMob');
  assert.equal(constatDe(retards, 'f2')?.texte, 'Feuille f2 Dom – Feuille f2 Ext du 03/10/2026 (2-1) : pas encore de statistiques, ni « sans feuille » chez la source.');
  assert.equal(constatDe(retards, 'f3n')?.texte, 'Feuille f3n Dom – Feuille f3n Ext du 02/10/2026 (2-1) : pas encore de statistiques, ni « sans feuille » chez la source.');
  assert.deepEqual([constatDe(retards, 'f2').classe, constatDe(retards, 'f2').aVerifier], ['orange', false]);
  assert.equal(constatDe(retards, 'f4'), null, 'f4 : 4 jours après, hors de la fenêtre de FotMob');
  assert.equal(constatDe(retards, 'f1'), null, 'f1 : 1 jour après');
  // Tout, et rien d'autre : j3, j4, f2, f3n.
  assert.deepEqual(retards.map((c) => c.matchKey).sort(), ['j3', 'j4', 'f2', 'f3n'].map(cle).sort());
});

test('T2-A : la lecture des source_ref a raté (aucune rencontre reconnue de 365Scores) : toutes suivent la règle de FotMob, aucune fausse alerte', () => {
  const retards = retardsDe(contexte({ de365Lus: false }));
  // j3 et j2, « sans feuille », sont excusées ; j4 et j5 sont hors de la fenêtre de FotMob.
  assert.deepEqual(retards.map((c) => c.matchKey).sort(), ['f2', 'f3n'].map(cle).sort());
  assert.ok(retards.every((c) => !c.texte.includes('de 365Scores au magasin')));
});

test('T2-A : les bords des deux fenêtres, en jours UTC, quelle que soit l’heure de la passe', () => {
  for (const heure of ['00:00:00.000', '00:30:00.000', '12:00:00.000', '23:59:59.999']) {
    const ctx = { ...contexte(), maintenant: Date.parse(`2026-10-05T${heure}Z`) };
    const retards = retardsDe(ctx);
    assert.deepEqual(retards.map((c) => c.matchKey).sort(), ['j3', 'j4', 'f2', 'f3n'].map(cle).sort(), heure);
  }
  // Le lendemain, tout glisse d'un jour : j3 a 4 jours (toujours orange), j4 en a 5 (plus rien), j2 en a 3 (orange) ;
  // chez FotMob, f2 a 3 jours (orange), f3n en a 4 (plus rien), f1 en a 2 (orange).
  const lendemain = retardsDe({ ...contexte(), maintenant: Date.parse('2026-10-06T12:00:00.000Z') });
  assert.deepEqual(lendemain.map((c) => c.matchKey).sort(), ['j3', 'j2', 'f2', 'f1'].map(cle).sort());
});

test('T2-A : completude() ne touche pas à ce qu’elle reçoit, et la fraîcheur du magasin ne change pas', () => {
  const ctx = contexte();
  const avant = structuredClone({ rencontres: [...ctx.rencontres], stats: [...ctx.stats], de365: [...ctx.de365] });
  const r = completude(ctx);
  assert.deepEqual({ rencontres: [...ctx.rencontres], stats: [...ctx.stats], de365: [...ctx.de365] }, avant);
  assert.deepEqual(r.magasin, [], 'le magasin a reçu des rencontres il y a 2 h');
  assert.equal(r.derniereMiseAJour, '2026-10-05T10:00:00.000Z');
});
