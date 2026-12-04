/**
 * I1 (et T6b) du branchement 365Scores — lot C-5 (03/12/2026) ; conception C-E1, annexes F.0 (T6b) et F.2 (I1).
 * ESSAI D'INTÉGRATION : il ouvre une COPIE de la base. Lancé par l'orchestrateur, PAR L'ENVELOPPE seulement :
 *   node server/test/aides/enveloppe365.mjs i1Passe365                  (depuis le dossier du code de la piste p-365)
 *   node server/test/aides/enveloppe365.mjs i1Passe365 --temoin-fotmob  (le rouge connu de T6b : FotMob forcé)
 * Il refuse de démarrer hors de l'enveloppe (pas d'espion, ou une base hors du bac à sable).
 *  a. calendrier365 et resultats365 appelés directement (horloge de l'enveloppe : 03/12 03:30Z, la nuit du 02/12),
 *     puis l'étape `reglement` ;
 *  b. UNE passe complète (runOnce, par __passePourLesEssais365 ; jamais refreshNow) : T6b, 0 hôte FotMob et 0 hôte
 *     non rejoué dans le relevé (processus enfants compris) ;
 *  c. la seconde passe (T4) rappelle les étapes 365 ; bascule-365.json inchangé.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => Boolean(p) && path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const base = process.env.MATCH_STATS_DB;
// LE REFUS DE DÉMARRER, avant tout import du magasin : sans enveloppe, c'est peut-être la vraie base ou le vrai réseau.
if (process.env.CM_ENVELOPPE !== '365' || !globalThis.__espion365 || !sousLeBac(base) || /onedrive/i.test(base)) {
  throw new Error('I1 refuse de démarrer hors de l’enveloppe : node server/test/aides/enveloppe365.mjs i1Passe365');
}
const { ETAPES_365 } = await import('../src/data/sources365/etapes365.js');
const job = await import('../src/jobs/matchStatsAutoRefresh.js');
const { openDb, rangeesDeSource365 } = await import('../src/data/db/matchStatsDb.js');
const { __essais: interrupteur } = await import('../src/data/sources365/interrupteur.js');

const temoin = process.env.CM_I1_TEMOIN === 'fotmob';
const RUNTIME = job.REFRESH_RUNTIME_DIR;
const lireRuntime = (f, defaut = null) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(RUNTIME, f), 'utf8'));
  } catch {
    return defaut;
  }
};
const releve = () => fs.readFileSync(globalThis.__espion365.releve, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const HOTES_REJOUES = new Set(['webws.365scores.com', 'site.api.espn.com']);
const FOTMOB_COUPEES = ['calendrier', 'classements', 'nouvelles', 'omissions', 'feuillesTardives', 'feuilles'];

/** T6b : 0 hôte FotMob, 0 hôte non rejoué. Témoin : FotMob forcé, au moins un appel FotMob noté (et refusé). */
function verifierT6b(lignes, quand) {
  const fotmob = lignes.filter((l) => /(^|\.)fotmob\.com$/i.test(l.hote ?? ''));
  if (temoin) {
    assert.ok(fotmob.length > 0, `témoin de T6b : forcer('fotmob') devait appeler fotmob.com (${quand})`);
    return;
  }
  assert.deepEqual(fotmob, [], `${quand} : hôtes FotMob`);
  assert.deepEqual(lignes.filter((l) => !HOTES_REJOUES.has(l.hote)), [], `${quand} : hôtes non rejoués`);
}
const etapesDeLaDernierePasse = () => Object.fromEntries((lireRuntime('refresh-status.json', {})?.history?.[0]?.steps ?? []).map((s) => [s.key, s]));

test('I1 a. calendrier365, resultats365 puis reglement, appelés directement (nuit du 02 au 03/12)', { skip: temoin }, async () => {
  const ctx = { reason: 'essai I1', manuel: false, batchSize: 10, concurrency: 1, ecrit: false, annuairesDus: false, derniere: () => null, derniersDetails: () => null };
  const res = {};
  for (const e of ETAPES_365) {
    assert.equal(e.due(ctx), true, `${e.key} due (FotMob fermé)`);
    res[e.key] = await e.run(ctx);
    console.log(`${e.key} [${res[e.key].status}] ${res[e.key].summary}`);
  }
  assert.notEqual(res.calendrier365.status, 'error', res.calendrier365.summary);
  assert.notEqual(res.resultats365.status, 'error', res.resultats365.summary);
  const rangees = rangeesDeSource365({ depuis: '0000-01-01', database: openDb() });
  assert.ok(rangees.length > 0, 'des rangées 365Scores au magasin');
  assert.deepEqual(rangees.filter((x) => x.date < '2026-11-30').map((x) => x.source_ref), [], 'rien avant le 30/11');
  assert.ok(rangees.every((x) => ['espn', 'non-controle', 'corrige'].includes(x.controle)), 'une rangée écrite est espn, non-controle ou corrige');
  assert.equal(lireRuntime('bascule-365.json')?.etape, 'calendrier365');
  assert.ok(Object.keys(lireRuntime('resultats-365.json')?.rencontres ?? {}).length > 0, 'resultats-365.json rempli');
  const reglement = job.__testing.ETAPES().find((e) => e.key === 'reglement');
  const r = await reglement.run(ctx);
  console.log(`reglement [${r.status}] ${r.summary}`);
  assert.notEqual(r.status, 'error', r.summary);
  verifierT6b(releve(), 'étapes appelées directement');
});

test('I1 b. UNE passe complète (runOnce) : T6b — 0 hôte FotMob, 0 hôte non rejoué', async () => {
  const avant = releve().length;
  if (temoin) interrupteur.forcer('fotmob');
  try {
    await job.__passePourLesEssais365('essai I1');
  } finally {
    interrupteur.remettre();
  }
  const etapes = etapesDeLaDernierePasse();
  console.log(Object.entries(etapes).map(([k, s]) => `${k}:${s.status}`).join(' '));
  if (!temoin) {
    for (const k of ['calendrier365', 'resultats365']) assert.ok(etapes[k] && etapes[k].status !== 'skipped', `${k} a tourné`);
    for (const k of FOTMOB_COUPEES) assert.equal(etapes[k]?.status, 'skipped', `${k} sautée (interrupteur)`);
  }
  verifierT6b(releve().slice(avant), 'passe complète');
});

test('I1 c. seconde passe (T4) : les étapes 365 rappelées, bascule-365.json inchangé', { skip: temoin }, async () => {
  const bascule = lireRuntime('bascule-365.json');
  const avant = releve().length;
  await job.__passePourLesEssais365('essai I1 (seconde passe)');
  const etapes = etapesDeLaDernierePasse();
  for (const k of ['calendrier365', 'resultats365']) assert.ok(etapes[k] && etapes[k].status !== 'skipped', `${k} rappelée`);
  assert.deepEqual(lireRuntime('bascule-365.json'), bascule);
  verifierT6b(releve().slice(avant), 'seconde passe');
});
