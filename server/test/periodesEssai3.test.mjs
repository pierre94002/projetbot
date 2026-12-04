// Lot C-8 du branchement 365Scores (03/12/2026) : essais de data/sources365/periodesEssai3.js (la période d'un match
// de l'essai n° 3, conception C-E1 § 9) et de scripts/sources365/bilan-par-periode.mjs (le bilan par période : des
// comptes seuls avant le verdict, décision 77). Annexe F.1, ligne `periodesEssai3`.
// Tout est FABRIQUÉ : aucune base, aucun registre, aucun fichier de data/runtime, aucun réseau. Le juge
// (bench/essaiCandidate.js, lignesDeLEssai) est le vrai ; il n'est chargé qu'APRÈS deux protections, parce que sa
// chaîne d'import charge config/env.js, donc dotenv : DOTENV_CONFIG_PATH vers un fichier qui n'existe pas, et une
// garde qui refuse toute lecture d'un .env, d'une base ou de data/runtime (T13 vérifie qu'aucune n'a été tentée).
// Chaque essai a son rouge connu (posé par essais-tmp/c8/mutants.cjs dans la piste, puis remis à l'octet).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';

const ICI = path.dirname(fileURLToPath(import.meta.url));
process.env.DOTENV_CONFIG_PATH = path.join(ICI, 'aucun-fichier-de-config-c8');
const INTERDIT = /(^|[\\/])\.env$|data[\\/]runtime|\.db(-wal|-shm)?$|engine-versions\.json$|engine-config\.json$/i;
const tentatives = [];
const chemin = (p) => {
  if (p instanceof URL) return fileURLToPath(p);
  return typeof p === 'string' && p.startsWith('file:') ? fileURLToPath(p) : String(p);
};
for (const nom of ['readFileSync', 'openSync', 'readFile', 'open', 'createReadStream']) {
  const avant = fs[nom];
  fs[nom] = function garde(p, ...reste) {
    if (typeof p !== 'number' && INTERDIT.test(chemin(p))) {
      tentatives.push(`${nom} ${chemin(p)}`);
      throw new Error(`essai C-8 : lecture refusée (${chemin(p)})`);
    }
    return avant.call(this, p, ...reste);
  };
}
for (const nom of ['readFile', 'open']) {
  const avant = fs.promises[nom];
  fs.promises[nom] = function garde(p, ...reste) {
    if (typeof p !== 'number' && INTERDIT.test(chemin(p))) {
      tentatives.push(`promises.${nom} ${chemin(p)}`);
      return Promise.reject(new Error(`essai C-8 : lecture refusée (${chemin(p)})`));
    }
    return avant.call(this, p, ...reste);
  };
}
syncBuiltinESMExports();

const { periodeDe, joursCoupes, BORNE_FOTMOB, PERIODES } = await import('../src/data/sources365/periodesEssai3.js');
const { bilanParPeriode, lignesEtRencontres, interditsAvantLeVerdict, CODES, OPTION_APRES_VERDICT, borneDuJugement, partagerAuJugement } = await import('../scripts/sources365/bilan-par-periode.mjs');
const { lignesDeLEssai } = await import('../src/bench/essaiCandidate.js');
const { reglementDeLaRencontre } = await import('../src/data/calibration.js');

// ------------------------------------------------------------ l'essai fabriqué

const BASCULE = '2026-12-03T19:40:00.000Z';
const MAINTENANT = Date.parse('2026-12-05T10:00:00.000Z');
/** Dix matchs : leur période attendue, leur rencontre au magasin (heure = meta.kickoff), leur colonne controle. */
const MATCHS = [
  { n: 1, date: '2026-11-29', kickoff: '2026-11-29T15:00:00.000Z', hg: 2, ag: 0, attendu: 'fotmob' },
  { n: 2, date: '2026-11-30', kickoff: '2026-11-30T22:29:59.000Z', hg: 1, ag: 1, attendu: 'fotmob' },
  { n: 3, date: '2026-11-30', kickoff: '2026-11-30T22:30:00.000Z', hg: 0, ag: 1, attendu: 'trou' },
  { n: 4, date: '2026-11-30', kickoff: null, hg: 3, ag: 2, attendu: 'heure-inconnue' },
  { n: 5, date: '2026-12-01', kickoff: null, hg: 1, ag: 0, source: 'fotmob', attendu: 'trou' },
  { n: 6, date: '2026-12-02', kickoff: '2026-12-02T19:00:00.000Z', hg: 2, ag: 2, controle: 'divergent', attendu: 'trou' },
  { n: 7, date: '2026-12-03', kickoff: '2026-12-03T19:40:00.000Z', hg: 0, ag: 0, controle: 'espn', attendu: '365' },
  { n: 8, date: '2026-12-04', kickoff: '2026-12-04T18:00:00.000Z', hg: 1, ag: 3, controle: 'non-controle', attendu: '365' },
  { n: 9, date: '2026-12-06', kickoff: '2026-12-06T18:00:00.000Z', aVenir: true },
  { n: 10, date: '2026-12-02', kickoff: null, absent: true }
];
const MARCHES = [
  { marketKey: 'result', marketId: 'result', service: { home: 0.45, draw: 0.3, away: 0.25 }, candidate: { home: 0.5, draw: 0.28, away: 0.22 } },
  { marketKey: 'bothTeamsScore', marketId: 'bothTeamsScore', service: { yes: 0.55, no: 0.45 }, candidate: { yes: 0.6, no: 0.4 } }
];
const cleDe = (m) => `fotmob:${100 + m.n}|${200 + m.n}|${m.date}`;
const revisionsDe = (m, { empreinte = 'c8', marches = MARCHES } = {}) =>
  marches.map((k) => ({
    candidateHash: empreinte,
    serviceVersion: 6,
    revision: 1,
    recordedAt: new Date(Date.parse(`${m.date}T00:00:00.000Z`) - 14 * 3_600_000).toISOString(),
    date: m.date,
    kickoff: null,
    homeId: String(100 + m.n),
    awayId: String(200 + m.n),
    fixtureKey: cleDe(m),
    marketKey: k.marketKey,
    marketId: k.marketId,
    choice: null,
    distribution: JSON.stringify({ issues: k.candidate }),
    serviceDistribution: JSON.stringify({ issues: k.service })
  }));
const AUTRE = { n: 11, date: '2026-12-02' };
const REVISIONS = [...MATCHS.flatMap((m) => revisionsDe(m)), ...revisionsDe(AUTRE, { empreinte: 'autre', marches: MARCHES.slice(0, 1) })];
const PAR_CLE = new Map(MATCHS.map((m) => [cleDe(m), m]));
const lus = [];
/** Le lecteur du magasin, fabriqué : la rencontre (comme lecteurDesRencontres : coupDEnvoi = meta.kickoff), réglée par la vraie règle. */
const lire = (f) => {
  lus.push(f.fixtureKey);
  const m = PAR_CLE.get(f.fixtureKey);
  if (!m || m.absent) return { raison: 'sansResultat' };
  const meta = JSON.stringify({ ...(m.kickoff ? { kickoff: m.kickoff } : {}), ...(m.source ? { source: m.source } : {}) });
  const rangee = { matchKey: `cle-m${m.n}`, date: m.date, league: 'ENG|Premier League', hg: m.hg, ag: m.ag, meta, events: null };
  return { matchKey: rangee.matchKey, date: m.date, coupDEnvoi: m.kickoff, reglement: reglementDeLaRencontre(rangee, {}) };
};
const CONTROLE = new Map(MATCHS.map((m) => [`cle-m${m.n}`, m.controle ?? null]));
const controleDe = (matchKey) => CONTROLE.get(matchKey) ?? null;

const candidateDe = ({ horizon = { matchs: 200, jours: 14 }, jugement = null, depuis = '2026-11-18T11:07:00.000Z' } = {}) => ({
  id: 'modele-buts-v1',
  etape: '27',
  empreinte: 'c8',
  horizon,
  essai: { numero: 3, depuis, versionEnService: 6 },
  jugement
});
/** Les trois lectures remplacées : registre, bascule-365.json, lignes du juge (le vrai lignesDeLEssai, sur l'essai fabriqué). */
const lecturesDe = ({ candidate = candidateDe(), bascule = { basculeLe: BASCULE, etape: 'calendrier365', version: 'v1' } } = {}) => {
  const appels = { registre: 0, bascule: 0, lignesDuJuge: 0 };
  return {
    appels,
    registre: async () => (appels.registre++, candidate),
    bascule: async () => (appels.bascule++, bascule),
    lignesDuJuge: async ({ candidate: c, aujourdhui }) => {
      appels.lignesDuJuge++;
      assert.equal(aujourdhui, '2026-12-05');
      const juge = lignesEtRencontres(REVISIONS, { lignesDeLEssai, empreinte: c.empreinte, versionEnService: c.essai.versionEnService, lire, aujourdhui, controleDe });
      return { ...juge, colonneControle: true };
    }
  };
};

/** Ce qu'une sortie d'avant le verdict ne contient jamais (regard de l'essai, indépendant de la garde du script). */
const INTERDITS_DE_L_ESSAI = [
  [/\d[.,]\d/, 'un nombre décimal'],
  [/(^|[^\p{L}\p{N}_])[ab]\s*=/mu, '« a = » ou « b = »'],
  [/gain/i, 'gain'],
  [/rang/i, 'rang'],
  [/%/, 'un pourcentage']
];
const sansChiffre = (texte, quoi) => {
  for (const [motif, nom] of INTERDITS_DE_L_ESSAI) assert.doesNotMatch(texte, motif, `${quoi} : ${nom} imprimé`);
};
/** La fin d'une ligne de période (« … ) : 2 matchs, 4 lignes ; … »). */
const comptesDe = (texte, p) => {
  const l = texte.split('\n').find((x) => x.startsWith(`  - ${p} `));
  assert.ok(l, `ligne de la période ${p} imprimée`);
  return l.slice(l.lastIndexOf(') : ') + 4);
};

// ------------------------------------------------------------ periodeDe

test('T01 bornes : 22:29:59Z → fotmob, 22:30:00Z → trou ; basculeLe → 365', () => {
  const B = { basculeLe: BASCULE };
  assert.equal(BORNE_FOTMOB, '2026-11-30T22:30:00.000Z');
  assert.deepEqual(PERIODES, ['fotmob', 'trou', '365', 'heure-inconnue']);
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-30T22:29:59.000Z', date: '2026-11-30' }, B), 'fotmob');
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-30T22:29:59.999Z', date: '2026-11-30' }, B), 'fotmob');
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-30T22:30:00.000Z', date: '2026-11-30' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-30T23:45:00+01:00', date: '2026-11-30' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-03T19:39:59.000Z', date: '2026-12-03' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: BASCULE, date: '2026-12-03' }, B), '365');
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-20T15:00:00.000Z', date: '2026-12-20' }, B), '365');
});

test('T02 sans heure (midi UTC), avec heure (meta.kickoff prime sur le jour)', () => {
  const B = { basculeLe: BASCULE };
  assert.equal(periodeDe({ coupDEnvoi: null, date: '2026-11-29' }, B), 'fotmob');
  assert.equal(periodeDe({ date: '2026-12-01' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: 'pas une heure', date: '2026-12-02' }, B), 'trou');
  assert.equal(periodeDe({ date: '2026-12-04' }, B), '365');
  assert.equal(periodeDe({ date: '2026-12-04' }, { basculeLe: '2026-12-03T10:00:00.000Z' }), '365', 'le lendemain du jour de la bascule');
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-30T23:00:00.000Z', date: '2026-11-30' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-30T20:00:00.000Z', date: '2026-11-30' }, B), 'fotmob');
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-03T21:00:00.000Z', date: '2026-12-03' }, B), '365');
});

test('T03 jours coupés sans heure → heure-inconnue : le 30/11 (midi le rangerait fotmob) et le jour UTC de la bascule', () => {
  const B = { basculeLe: BASCULE };
  assert.equal(periodeDe({ coupDEnvoi: null, date: '2026-11-30' }, B), 'heure-inconnue');
  assert.equal(periodeDe({ date: '2026-11-30' }, {}), 'heure-inconnue');
  assert.equal(periodeDe({ coupDEnvoi: '', date: '2026-11-30' }, B), 'heure-inconnue');
  assert.equal(periodeDe({}, B), 'heure-inconnue', 'ni heure ni jour');
  assert.equal(periodeDe({ date: '2026-11-31' }, B), 'heure-inconnue', 'jour qui n’existe pas');
  assert.equal(periodeDe(undefined, undefined), 'heure-inconnue');
  // Reprise 1 : le jour UTC de basculeLe est coupé comme le 30/11 (midi rangerait au hasard : ici « trou »).
  assert.equal(periodeDe({ coupDEnvoi: null, date: '2026-12-03' }, B), 'heure-inconnue', 'jour de la bascule, sans heure');
  assert.equal(periodeDe({ date: '2026-12-03' }, { basculeLe: '2026-12-03T10:00:00.000Z' }), 'heure-inconnue', 'bascule le matin');
  assert.deepEqual(joursCoupes(B), ['2026-11-30', '2026-12-03']);
  assert.deepEqual(joursCoupes({}), ['2026-11-30']);
  // Avec heure, ce jour-là se range ; les autres jours ne changent pas.
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-03T12:00:00.000Z', date: '2026-12-03' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-03T20:00:00.000Z', date: '2026-12-03' }, B), '365');
  assert.equal(periodeDe({ date: '2026-12-02' }, B), 'trou', 'la veille');
  assert.equal(periodeDe({ date: '2026-12-04' }, B), '365', 'le lendemain');
  assert.equal(periodeDe({ date: '2026-12-01' }, B), 'trou');
  assert.equal(periodeDe({ date: '2026-11-29' }, B), 'fotmob');
});

test('T04 la période est celle du match : un match du 01/12 écrit par la goutte FotMob → trou', () => {
  const B = { basculeLe: BASCULE };
  assert.equal(periodeDe({ coupDEnvoi: null, date: '2026-12-01', source: 'fotmob' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-01T19:00:00.000Z', date: '2026-12-01', source: 'fotmob' }, B), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-04T19:00:00.000Z', date: '2026-12-04', source: 'fotmob' }, B), '365');
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-29T19:00:00.000Z', date: '2026-11-29', source: '365scores' }, B), 'fotmob');
});

test('T05 sans bascule-365.json : le trou court jusqu’à maintenant (D.4)', () => {
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-04T18:00:00.000Z', date: '2026-12-04' }, {}), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2027-03-01T18:00:00.000Z', date: '2027-03-01' }, { basculeLe: null }), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-12-04T18:00:00.000Z', date: '2026-12-04' }, { basculeLe: 'illisible' }), 'trou');
  assert.equal(periodeDe({ coupDEnvoi: '2026-11-29T18:00:00.000Z', date: '2026-11-29' }, {}), 'fotmob');
  // Sans bascule notée, aucun autre jour coupé que le 30/11.
  assert.equal(periodeDe({ date: '2026-12-03' }, {}), 'trou');
  assert.equal(periodeDe({ date: '2026-12-03' }, { basculeLe: 'illisible' }), 'trou');
});

// ------------------------------------------------------------ le bilan

test('T06 bilan sur l’essai fabriqué avant l’horizon : comptes seuls, et les bons comptes', async (t) => {
  lus.length = 0;
  const lectures = lecturesDe();
  const r = await bilanParPeriode({ maintenant: MAINTENANT, lectures });
  assert.equal(r.code, CODES.fait, r.texte);
  t.diagnostic(`sortie du bilan (code ${r.code}) :
${r.texte}`);
  assert.deepEqual(lectures.appels, { registre: 1, bascule: 1, lignesDuJuge: 1 });
  // La trace du bon chemin : l'en-tête, l'horizon, la bascule, chaque période avec ses nombres attendus.
  assert.match(r.texte, /^Bilan de l’essai n° 3 par période \(décision 77\) : COMPTES SEULS/);
  assert.ok(r.texte.includes('Horizon : 200 matchs et 14 jours ; ce bilan compte 8 matchs joués après le lancement du 18/11/2026 et 16 jours écoulés ; verdict au registre : absent.'), r.texte);
  assert.ok(r.texte.includes('Bascule vers 365Scores : le 03/12/2026 à 20:40, heure de Paris (bascule-365.json).'), r.texte);
  assert.ok(r.texte.includes('  - heure-inconnue (rencontre sans heure au magasin d’un jour coupé : 30/11/2026, 03/12/2026 ; ou sans jour lisible) : '), r.texte);
  assert.equal(comptesDe(r.texte, 'fotmob'), '2 matchs, 4 lignes ; retiré pour « divergent » : 0 match, 0 ligne');
  assert.equal(comptesDe(r.texte, 'trou'), '2 matchs, 4 lignes ; retiré pour « divergent » : 1 match, 2 lignes');
  assert.equal(comptesDe(r.texte, '365'), '2 matchs, 4 lignes ; retiré pour « divergent » : 0 match, 0 ligne');
  assert.equal(comptesDe(r.texte, 'heure-inconnue'), '1 match, 2 lignes ; retiré pour « divergent » : 0 match, 0 ligne');
  assert.ok(r.texte.includes('  - total : 7 matchs, 14 lignes ; retiré pour « divergent » : 1 match, 2 lignes'), r.texte);
  assert.ok(r.texte.includes('Écartés par le juge (toutes périodes) : 3 pronostics (autreEmpreinte 1, sansResultat 2).'), r.texte);
  assert.ok(r.texte.includes('À venir : 2 pronostics, 1 match.'), r.texte);
  assert.ok(r.texte.includes('Sans heure au magasin : 2 matchs, dont 1 en heure-inconnue'), r.texte);
  // La rencontre « divergent », signalée ligne par ligne : toujours comptée par le juge officiel.
  assert.ok(r.texte.includes('  - fotmob:106|206|2026-12-02 (magasin : cle-m6, jour 2026-12-02, période trou) : 2 lignes du juge toujours comptées par le juge officiel'), r.texte);
  assert.match(r.texte, /retirées de ce bilan, mais toujours comptées par le juge officiel/);
  // Le juge a lu le magasin une fois par match joué, jamais le match à venir.
  assert.ok(!lus.includes(cleDe(MATCHS[8])), 'le match à venir n’est pas lu');
  // Et rien de la candidate : ni nombre décimal, ni a, ni b, ni gain, ni rang.
  sansChiffre(r.texte, 'bilan avant l’horizon');
});

test('T07 option d’après verdict sur l’essai fabriqué avant l’horizon : refus, sans chiffre', async (t) => {
  const r = await bilanParPeriode({ apresVerdict: true, maintenant: MAINTENANT, lectures: lecturesDe() });
  t.diagnostic(`sortie du refus (code ${r.code}) :
${r.texte}`);
  assert.equal(r.code, CODES.refus, r.texte);
  assert.match(r.texte, /^Refus \(décision 77\) : les chiffres de l’essai ne sortent qu’après le verdict/);
  assert.ok(r.texte.includes('  - horizon non atteint : 8 matchs joués après le lancement sur 200, 16 jours écoulés sur 14 ;'), r.texte);
  assert.ok(r.texte.includes('  - verdict absent du registre des versions du moteur ;'), r.texte);
  assert.ok(r.texte.includes(`Sans l’option ${OPTION_APRES_VERDICT}, ce script donne les comptes seuls.`), r.texte);
  sansChiffre(r.texte, 'refus');
});

test('T08 option d’après verdict, verdict au registre mais horizon non atteint : l’option vérifie l’horizon elle-même et refuse', async () => {
  const candidate = candidateDe({ jugement: { verdict: 'retenu' } });
  const r = await bilanParPeriode({ apresVerdict: true, maintenant: MAINTENANT, lectures: lecturesDe({ candidate }) });
  assert.equal(r.code, CODES.refus, r.texte);
  assert.ok(r.texte.includes('  - horizon non atteint : 8 matchs joués après le lancement sur 200, 16 jours écoulés sur 14 ;'), r.texte);
  assert.ok(!r.texte.includes('verdict absent'), r.texte);
  sansChiffre(r.texte, 'refus, verdict présent');
  // Assez de matchs, mais pas assez de jours (essai commencé le 26/11) : refus aussi.
  const tot = candidateDe({ horizon: { matchs: 8, jours: 14 }, jugement: { verdict: 'retenu' }, depuis: '2026-11-26T11:07:00.000Z' });
  const s = await bilanParPeriode({ apresVerdict: true, maintenant: MAINTENANT, lectures: lecturesDe({ candidate: tot }) });
  assert.equal(s.code, CODES.refus, s.texte);
  assert.ok(s.texte.includes('  - horizon non atteint : 8 matchs joués après le lancement sur 8, 8 jours écoulés sur 14 ;'), s.texte);
  sansChiffre(s.texte, 'refus, jours manquants');
});

test('T09 option d’après verdict, horizon atteint et verdict au registre : les chiffres par période', async () => {
  const candidate = candidateDe({ horizon: { matchs: 8, jours: 14 }, jugement: { verdict: 'retenu' } });
  const r = await bilanParPeriode({ apresVerdict: true, maintenant: MAINTENANT, lectures: lecturesDe({ candidate }) });
  assert.equal(r.code, CODES.fait, r.texte);
  assert.match(r.texte, /APRÈS LE VERDICT \(« retenu »\), les chiffres/);
  assert.ok(r.texte.includes('Horizon vérifié par ce bilan : 8 matchs joués après le lancement (horizon 8), 16 jours écoulés (horizon 14).'), r.texte);
  for (const [p, m, l] of [['fotmob', 2, 4], ['trou', 2, 4], ['365', 2, 4], ['heure-inconnue', 1, 2]]) {
    assert.match(r.texte, new RegExp(`^  - ${p} : ${m} match(s)?, ${l} lignes ; a = \\d,\\d{4} ; b = \\d,\\d{4} ; gain = -?\\d,\\d{4}$`, 'm'), p);
  }
  // Une valeur recalculée à la main : la période fotmob (matchs 1 et 2), version en service, perte log moyenne.
  const a = (-Math.log(0.45) - Math.log(0.45) - Math.log(0.3) - Math.log(0.55)) / 4;
  assert.ok(r.texte.includes(`  - fotmob : 2 matchs, 4 lignes ; a = ${a.toFixed(4).replace('.', ',')} ;`), r.texte);
  assert.match(r.texte, /  - fotmob:106\|206\|2026-12-02 .* toujours comptées par le juge officiel/);
});

test('T10 la garde d’avant le verdict : elle voit un nombre décimal, a ou b, gain, rang, un pourcentage', async () => {
  assert.deepEqual(interditsAvantLeVerdict('3 matchs, 4 lignes ; 30/11/2026 à 23:30 ; sansResultat 2, heureInconnue 1'), []);
  assert.deepEqual(interditsAvantLeVerdict('moyenne 0,6931'), ['un nombre décimal']);
  assert.deepEqual(interditsAvantLeVerdict('moyenne 0.6931'), ['un nombre décimal']);
  assert.deepEqual(interditsAvantLeVerdict('a = rien'), ['une valeur a ou b']);
  assert.deepEqual(interditsAvantLeVerdict('trou ; b= rien'), ['une valeur a ou b']);
  assert.deepEqual(interditsAvantLeVerdict('le gain'), ['le mot du bénéfice']);
  assert.deepEqual(interditsAvantLeVerdict('son rang'), ['le mot du classement']);
  assert.deepEqual(interditsAvantLeVerdict('51 %'), ['un pourcentage']);
  // La sortie réelle des comptes passe la garde du script ET le regard de l'essai.
  const r = await bilanParPeriode({ maintenant: MAINTENANT, lectures: lecturesDe() });
  assert.deepEqual(interditsAvantLeVerdict(r.texte), []);
  // Sans bascule-365.json : 365 vide, le trou court jusqu'à maintenant (D.4).
  const s = await bilanParPeriode({ maintenant: MAINTENANT, lectures: lecturesDe({ bascule: null }) });
  assert.equal(s.code, CODES.fait, s.texte);
  assert.ok(s.texte.includes('pas encore notée (bascule-365.json absent)'), s.texte);
  assert.ok(s.texte.includes('  - heure-inconnue (rencontre sans heure au magasin d’un jour coupé : 30/11/2026 ; ou sans jour lisible) : '), s.texte);
  assert.equal(comptesDe(s.texte, 'trou'), '4 matchs, 8 lignes ; retiré pour « divergent » : 1 match, 2 lignes');
  assert.ok(s.texte.split('\n').some((x) => x.startsWith('  - 365 (bascule pas encore notée) : 0 match, 0 ligne ;')), s.texte);
  sansChiffre(s.texte, 'bilan sans bascule');
});

test('T11 un club « Rangers » ou « Gainsborough » au magasin n’est pas un chiffre : la garde ne regarde pas les identités', async () => {
  const CLE = '2026-12-02-rangers-gainsborough-trinity';
  const lectures = lecturesDe();
  const lignesDuJuge = lectures.lignesDuJuge;
  lectures.lignesDuJuge = async (q) => {
    const j = await lignesDuJuge(q);
    const k = cleDe(MATCHS[5]);
    j.rencontres.set(k, { ...j.rencontres.get(k), matchKey: CLE });
    return j;
  };
  const r = await bilanParPeriode({ maintenant: MAINTENANT, lectures });
  assert.equal(r.code, CODES.fait, r.texte);
  assert.ok(r.texte.includes(`  - fotmob:106|206|2026-12-02 (magasin : ${CLE}, jour 2026-12-02, période trou) : 2 lignes du juge toujours comptées par le juge officiel`), r.texte);
  assert.equal(comptesDe(r.texte, 'trou'), '2 matchs, 4 lignes ; retiré pour « divergent » : 1 match, 2 lignes');
  sansChiffre(r.texte.split(CLE).join(''), 'bilan avec un club Rangers');
});

test('T12 les lectures du serveur (jamais lancées ici) : modules et noms qui existent, mêmes lectures que jugerLEssai', () => {
  // Lus comme TEXTE, jamais chargés : ces lectures ouvrent la base et le registre.
  const texte = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
  const bilanTexte = texte('scripts/sources365/bilan-par-periode.mjs');
  const ATTENDUS = [
    ['src/core/engine/engineVersions.js', ['candidateEnEssai']],
    ['src/data/sources365/etapes365.js', ['CHEMINS_365']],
    ['src/utils/atomicJson.js', ['readJsonFile']],
    ['src/data/db/matchStatsDb.js', ['openDb']],
    ['src/data/enregistreurs/depot.js', ['pronosticsABlancParPages']],
    ['src/data/calibration.js', ['lecteurDesRencontres', 'cleNumerique']],
    ['src/bench/essaiCandidate.js', ['lignesDeLEssai']],
    ['src/utils/travailCooperatif.js', ['executerSansPause']]
  ];
  const vus = [...bilanTexte.matchAll(/import\('\.\.\/\.\.\/([^']+)'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(vus, ATTENDUS.map(([m]) => m).sort(), 'les modules chargés à l’appel');
  for (const [module, noms] of ATTENDUS) {
    const source = texte(module);
    for (const nom of noms) {
      assert.match(source, new RegExp(`export (async )?(function\\*? |const )${nom}\\b`), `${module} exporte ${nom}`);
      assert.match(bilanTexte, new RegExp(`\\b${nom}\\b`), `le bilan lit ${nom}`);
    }
  }
  assert.match(texte('src/data/sources365/etapes365.js'), /bascule365: path\.join\(RUNTIME, 'bascule-365\.json'\)/);
  // Les mêmes lectures que le juge en service (jugerLEssai, moteurABlanc.js), à la lettre.
  const juge = texte('src/data/enregistreurs/moteurABlanc.js');
  for (const ligne of [
    "let lire = () => ({ raison: 'sansResultat' });",
    'const au = [dates.at(-1) ?? aujourdhui, aujourdhui].sort()[0];',
    "lire = (f) => (!cleNumerique(f.fixtureKey) || !f.homeId || !f.awayId ? { raison: 'sansIdentifiant' } : lecteur(f));",
    "revisions.filter((r) => r.marketId !== 'scoreExact')"
  ]) {
    assert.ok(juge.includes(ligne), `jugerLEssai : ${ligne}`);
    assert.ok(bilanTexte.includes(ligne), `bilan : ${ligne}`);
  }
  assert.ok(bilanTexte.includes('openDb({ readonly: true })'), 'base ouverte en lecture seule');
});

test('T14 (relecture Fable I9) après le verdict : borné au jour du jugement, côte à côte avec lui, les matchs d’après à part', async () => {
  // Le verdict est figé le 03/12 sur les lignes jusqu'au 02/12 : 6 matchs, 12 lignes (« divergent » compris, comme le juge).
  const jugement = { verdict: 'retenu', le: '2026-12-03T05:00:00.000Z', fenetre: { de: '2026-11-19', a: '2026-12-02' }, matchs: 6, lignes: 12 };
  const lectures = (j) => lecturesDe({ candidate: candidateDe({ horizon: { matchs: 6, jours: 14 }, jugement: j }) });
  const r = await bilanParPeriode({ apresVerdict: true, maintenant: MAINTENANT, lectures: lectures(jugement) });
  assert.equal(r.code, CODES.fait, r.texte);
  // Le rouge d'avant I9 : le bilan relisait tout jusqu'au 05/12 (8 matchs, 16 lignes), sans le dire.
  assert.ok(r.texte.includes('Verdict figé au 02/12/2026 : ce bilan ne compte que les lignes jusqu’à ce jour'), r.texte);
  assert.ok(r.texte.includes('Côte à côte : jugement officiel 6 matchs, 12 lignes ; ce bilan 6 matchs, 12 lignes (« divergent » compris, comme le juge) ; écart 0 match(s), 0 ligne(s) (aucun).'), r.texte);
  const [jusquAu, apres] = r.texte.split('Après le jugement du 02/12/2026');
  assert.match(jusquAu, /^ {2}- 365 : 0 match, 0 ligne ; a = — ; b = — ; gain = —$/m);
  assert.match(jusquAu, /^ {2}- total : 10 lignes ; a = \d,\d{4} ; b = \d,\d{4} ; gain = -?\d,\d{4}$/m);
  assert.ok(apres, 'la section d’après le jugement est imprimée');
  assert.match(apres, /^ \(hors du verdict, pour information : 2 matchs, 4 lignes, « divergent » compris\) :$/m);
  assert.match(apres, /^ {2}- 365 : 2 matchs, 4 lignes ; a = \d,\d{4} ; b = \d,\d{4} ; gain = -?\d,\d{4}$/m);
  assert.match(apres, /^ {2}- total : 4 lignes ;/m);
  // Un écart avec le jugement est dit, jamais tu.
  const r2 = await bilanParPeriode({ apresVerdict: true, maintenant: MAINTENANT, lectures: lectures({ ...jugement, matchs: 7 }) });
  assert.match(r2.texte, /écart -1 match\(s\), 0 ligne\(s\) : à expliquer avant de lire les chiffres\./);
  // La borne prise au jour de `le` quand la fenêtre manque ; sans rien de lisible, rien n'est borné et c'est dit.
  assert.equal(borneDuJugement({ le: '2026-12-03T05:00:00.000Z' }), '2026-12-03');
  assert.equal(borneDuJugement({ fenetre: { a: '2026-12-02T00:00:00.000Z' }, le: '2026-12-09T05:00:00.000Z' }), '2026-12-02');
  assert.equal(borneDuJugement({ verdict: 'retenu' }), null);
  const r3 = await bilanParPeriode({ apresVerdict: true, maintenant: MAINTENANT, lectures: lectures({ verdict: 'retenu' }) });
  assert.match(r3.texte, /Jour du jugement illisible/);
  assert.match(r3.texte, /écart non mesurable \(comptes du jugement absents\)/);
  assert.ok(!r3.texte.includes('Après le jugement du'), r3.texte);
  // Le partage : par le jour de la ligne, une ligne sans jour reste avant.
  const p = partagerAuJugement({ lignes: [{ date: '2026-12-02' }, { date: '2026-12-03' }, { match: 'x' }], rencontres: new Map() }, '2026-12-02');
  assert.deepEqual([p.jusquAu.lignes.length, p.apres.lignes.length], [2, 1]);
});

test('T13 aucune lecture interdite tentée (.env, base, data/runtime, registres)', () => {
  assert.deepEqual(tentatives, []);
});
