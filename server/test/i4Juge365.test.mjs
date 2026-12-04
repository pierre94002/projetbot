/**
 * I4 du branchement 365Scores — lot C-5 (03/12/2026) ; conception C-E1, annexe F.2. Le juge de l'essai
 * (`lignesDeLEssai`, bench/essaiCandidate.js, et son lecteur `lecteurDesRencontres`, data/calibration.js) sur les 5
 * matchs E1 d'I3 (aides/cinqMatchs365.mjs) : le coup d'envoi est LU dans la rangée E1 (meta.kickoff), jamais
 * « heureInconnue ».
 * ESSAI D'INTÉGRATION : il ouvre une COPIE de la base. Lancé par l'orchestrateur, PAR L'ENVELOPPE seulement :
 *   node server/test/aides/enveloppe365.mjs i4Juge365   (depuis le dossier du code de la piste p-365)
 * Son TÉMOIN ROUGE (reprise 1 du lot C-5, décision 11) : l'heure (meta.kickoff) des 5 rangées est effacée après leur
 * pose ; le juge DOIT alors écarter pour « heureInconnue » chaque match gelé le jour même. Le témoin est vert s'il l'attrape :
 *   node server/test/aides/enveloppe365.mjs i4Juge365 --temoin-heure
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => Boolean(p) && path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const base = process.env.MATCH_STATS_DB;
if (process.env.CM_ENVELOPPE !== '365' || !globalThis.__espion365 || !sousLeBac(base) || /onedrive/i.test(base)) {
  throw new Error('I4 refuse de démarrer hors de l’enveloppe : node server/test/aides/enveloppe365.mjs i4Juge365');
}
const { openDb } = await import('../src/data/db/matchStatsDb.js');
const { lignesDeLEssai } = await import('../src/bench/essaiCandidate.js');
const { lecteurDesRencontres } = await import('../src/data/calibration.js');
const { REFRESH_RUNTIME_DIR: RUNTIME } = await import('../src/jobs/matchStatsAutoRefresh.js');
const { poserCinqMatchs365 } = await import('./aides/cinqMatchs365.mjs');
const { cleGelee365 } = await import('../src/data/sources365/liensParis365.js');
const TEMOIN_HEURE = process.env.CM_I4_TEMOIN === 'heure';

/** Un générateur « qui rend la main » mené jusqu'au bout, sans pause. */
function mener(gen) {
  let r = gen.next();
  while (!r.done) r = gen.next();
  return r.value;
}

test('I4. le juge lit le coup d’envoi des rangées E1 : jamais « heureInconnue » sur les 5 matchs', async () => {
  const database = openDb();
  const matchs = await poserCinqMatchs365({ database, cheminResultats: path.join(RUNTIME, 'match-results.json'), dossierTampon: process.env.CM_ENVELOPPE_DOSSIER });
  if (TEMOIN_HEURE) {
    const effacer = database.prepare("UPDATE matches SET meta = json_remove(meta, '$.kickoff') WHERE source_ref = ?");
    for (const m of matchs) assert.equal(Number(effacer.run(`365:${m.gameId}`).changes), 1, `${m.cas} : heure effacée`);
  }
  const dates = matchs.map((m) => m.date).sort();
  const lecteur = mener(lecteurDesRencontres(database, { du: dates[0], au: dates.at(-1) }));
  for (const m of matchs) {
    const r = lecteur({ fixtureKey: cleGelee365(m.homeId, m.awayId, m.date), homeId: m.homeId, awayId: m.awayId, date: m.date });
    assert.equal(r.raison, undefined, `${m.cas} : ${JSON.stringify(r)}`);
    if (TEMOIN_HEURE) assert.equal(r.coupDEnvoi, null, `${m.cas} : TÉMOIN, l’heure effacée ne se lit plus`);
    else assert.equal(Date.parse(r.coupDEnvoi), Date.parse(m.kickoff), `${m.cas} : coup d’envoi lu`);
  }
  // Une révision 1N2 par match, gelée 2 h avant le coup d'envoi : chaque match est une ligne ou un écart, jamais l'heure.
  const revisions = matchs.map((m) => ({
    candidateHash: 'i4', serviceVersion: 1, revision: 1, recordedAt: new Date(Date.parse(m.kickoff) - 2 * 3_600_000).toISOString(), date: m.date, kickoff: null,
    homeId: m.homeId, awayId: m.awayId, fixtureKey: cleGelee365(m.homeId, m.awayId, m.date), marketKey: 'result', marketId: 'result',
    distribution: JSON.stringify({ issues: { home: 0.4, draw: 0.3, away: 0.3 } }), serviceDistribution: JSON.stringify({ issues: { home: 0.34, draw: 0.33, away: 0.33 } })
  }));
  const r = lignesDeLEssai(revisions, { empreinte: 'i4', versionEnService: 1, lire: lecteur, aujourdhui: '2026-12-05' });
  console.log(JSON.stringify({ lignes: r.lignes.length, ecartees: r.ecartees, aVenir: r.aVenir }));
  if (TEMOIN_HEURE) {
    // Sans heure, seules les révisions d'avant le JOUR du match comptent : une révision gelée 2 h avant un coup d'envoi
    // du même jour (UTC) est écartée pour « heureInconnue ».
    const attendues = matchs.filter((m) => Date.parse(m.kickoff) - 2 * 3_600_000 >= Date.parse(`${m.date}T00:00:00.000Z`)).length;
    assert.ok(attendues > 0, 'au moins un match gelé le jour même');
    assert.equal(r.ecartees.heureInconnue, attendues, 'TÉMOIN : le juge doit écarter pour « heure inconnue » les matchs dont l’heure est effacée');
    console.log(`TÉMOIN VERT : I4 attrape l’heure effacée (${attendues} « heureInconnue » sur ${matchs.length} matchs)`);
    return;
  }
  assert.equal(r.ecartees.heureInconnue, undefined, 'aucun match écarté pour une heure inconnue');
  assert.equal(r.lignes.length + Object.values(r.ecartees).reduce((n, x) => n + x, 0), matchs.length);
  assert.ok(r.lignes.some((l) => l.match === cleGelee365(matchs[0].homeId, matchs[0].awayId, matchs[0].date)), 'la fin normale est une ligne');
});
