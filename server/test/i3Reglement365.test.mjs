/**
 * I3 du branchement 365Scores — lot C-5 (03/12/2026) ; conception C-E1 § 6.1 et annexe F.2. Le règlement
 * (`settlePending({ apply: true })`, settlementService.js jamais modifié) sur des paris et des pronostics fabriqués pour
 * 5 matchs E1 (aides/cinqMatchs365.mjs) : fin normale, prolongation avec buts, prolongation sans déroulé, non-controle,
 * Holstein Kiel – Hoffenheim aux tirs au but.
 * ESSAI D'INTÉGRATION : il ouvre une COPIE de la base. Lancé par l'orchestrateur, PAR L'ENVELOPPE seulement :
 *   node server/test/aides/enveloppe365.mjs i3Reglement365   (depuis le dossier du code de la piste p-365)
 * Décisions attendues (§ 6.1) : 1N2 réglé sur le score final (normale, non-controle) ; à la 90e (prolongation avec
 * buts ; tirs au but : « nul à la 90e », JAMAIS la séance) ; en attente « prolongation-sans-deroule » sans events ; un
 * pronostic d'un match prolongé reste en attente. Rouge connu : régler le 1N2 des tirs au but avec la séance.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => Boolean(p) && path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const base = process.env.MATCH_STATS_DB;
if (process.env.CM_ENVELOPPE !== '365' || !globalThis.__espion365 || !sousLeBac(base) || /onedrive/i.test(base)) {
  throw new Error('I3 refuse de démarrer hors de l’enveloppe : node server/test/aides/enveloppe365.mjs i3Reglement365');
}
const { openDb } = await import('../src/data/db/matchStatsDb.js');
const { settlePending } = await import('../src/data/providers/settlementService.js');
const { REFRESH_RUNTIME_DIR: RUNTIME } = await import('../src/jobs/matchStatsAutoRefresh.js');
const { poserCinqMatchs365 } = await import('./aides/cinqMatchs365.mjs');

const lire = (f) => JSON.parse(fs.readFileSync(path.join(RUNTIME, f), 'utf8'));
const ecrire = (f, v) => fs.writeFileSync(path.join(RUNTIME, f), JSON.stringify(v, null, 2));
const issue1N2 = ([h, a]) => (h > a ? 'home' : h < a ? 'away' : 'draw');

test('I3. le règlement des 5 matchs E1 : score final, 90e, attente sans déroulé, jamais la séance de tirs au but', async () => {
  const database = openDb();
  const dossierTampon = process.env.CM_ENVELOPPE_DOSSIER;
  const matchs = await poserCinqMatchs365({ database, cheminResultats: path.join(RUNTIME, 'match-results.json'), dossierTampon });
  const par = Object.fromEntries(matchs.map((m) => [m.cas, m]));
  const tab = par['tirs-au-but'];
  assert.ok(tab.a90, 'le score à la 90e de Holstein Kiel – Hoffenheim (déroulé S1)');
  // Le choix de chaque pari : l'issue attendue (§ 6.1), pour qu'il soit GAGNÉ si la règle est suivie.
  const reference = {
    normale: par.normale.score,
    'non-controle': par['non-controle'].score,
    'prolongation-buts': par['prolongation-buts'].a90,
    'prolongation-sans': par['prolongation-sans'].score,
    'tirs-au-but': tab.a90
  };
  const choix = (m) => {
    const i = issue1N2(reference[m.cas]);
    return i === 'draw' ? 'Nul' : i === 'home' ? m.homeName : m.awayName;
  };
  const bets = matchs.map((m, n) => ({
    id: `i3-${n + 1}`, createdAt: '2026-12-01T12:00:00.000Z', stake: 1, odds: 2, status: 'pending', type: 'simple',
    legs: [{ matchId: null, homeName: m.homeName, awayName: m.awayName, league: m.league, commenceTime: m.kickoff, market: '1N2', pick: choix(m), odds: 2, status: 'pending' }]
  }));
  ecrire('bets.json', [...lire('bets.json'), ...bets]);
  const pronostics = matchs.map((m, n) => ({
    id: `i3-p${n + 1}`, matchId: null, homeName: m.homeName, awayName: m.awayName, league: m.league, commenceTime: m.kickoff, day: m.date,
    market: '1N2', predictedLabel: choix(m), status: 'pending', createdAt: '2026-12-01T12:00:00.000Z'
  }));
  ecrire('predictions.json', [...lire('predictions.json'), ...pronostics]);

  const rapport = settlePending({ apply: true, database });
  console.log(JSON.stringify(rapport.bets), JSON.stringify(rapport.predictions));
  const apres = new Map(lire('bets.json').filter((b) => String(b.id).startsWith('i3-')).map((b) => [b.id, b.legs[0]]));
  const jambe = (cas) => apres.get(`i3-${matchs.findIndex((m) => m.cas === cas) + 1}`);
  for (const cas of ['normale', 'non-controle', 'prolongation-buts', 'tirs-au-but']) assert.equal(jambe(cas).status, 'won', `${cas} : ${JSON.stringify(jambe(cas))}`);
  assert.equal(jambe('prolongation-sans').status, 'pending', JSON.stringify(jambe('prolongation-sans')));
  // Tirs au but : « nul à la 90e », jamais la séance (le vainqueur de la séance aurait perdu ce pari « Nul »).
  assert.equal(issue1N2(tab.a90), 'draw', 'Holstein Kiel – Hoffenheim : nul à la 90e');
  assert.match(String(jambe('tirs-au-but').settledScore ?? ''), /à la 90e/);
  assert.match(String(jambe('prolongation-buts').settledScore ?? ''), /à la 90e/);
  // Un pronostic d'un match prolongé reste en attente (settlementService.js:506-513).
  const pAp = new Map(lire('predictions.json').filter((p) => String(p.id).startsWith('i3-p')).map((p) => [p.id, p]));
  for (const cas of ['prolongation-buts', 'prolongation-sans', 'tirs-au-but']) {
    assert.equal(pAp.get(`i3-p${matchs.findIndex((m) => m.cas === cas) + 1}`).status, 'pending', `pronostic ${cas}`);
  }
});
