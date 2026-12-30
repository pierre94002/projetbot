/**
 * G.2 du branchement 365Scores — lot C-6 (03/12/2026) ; conception C-E1, annexe G.2, décision 75. L'état des
 * enregistreurs (etatEnregistreurs, data/enregistreurs/etat.js) lu sur une COPIE de la base.
 * RÉCRIT À L'ÉTAPE F (30/12/2026, conception F-direct v2 § 2.3) PAR L'AGENT F, JAMAIS LANCÉ PAR LUI : FotMob fermé, la
 * boucle du direct lit 365Scores (getLiveWatchStatus().source, « 365Scores » avant même son premier tour) ; la ligne
 * « direct » n'est PLUS « coupé » avec la raison du lot C-6 : elle dit le vrai fournisseur (365Scores) et n'est PAS dans
 * `problemes` (la boucle n'est pas démarrée dans l'essai : ni « en erreur », ni « ne tourne plus ») ; l'alerte durable
 * « enregistreurs » ne la remonte pas. Le même jugement sans base est dans directF365.test.mjs (H1, avec ses témoins).
 * ESSAI D'INTÉGRATION : il ouvre une COPIE de la base. ÉCRIT PAR L'AGENT C-6, JAMAIS LANCÉ PAR LUI. Lancé par
 * l'orchestrateur, PAR L'ENVELOPPE seulement, une fois `g2Enregistreurs365: {}` ajouté à ESSAIS dans
 * aides/enveloppe365.mjs (et l'option `--temoin-ouvert` → CM_G2_TEMOIN=ouvert, comme --temoin-heure → CM_I4_TEMOIN) :
 *   node server/test/aides/enveloppe365.mjs g2Enregistreurs365                    (depuis le code de la piste p-365)
 * Son TÉMOIN (reprise 2, modèle d'I4) : FotMob forcé ouvert (__essais.forcer('fotmob')), la boucle sur FotMob : la ligne
 * « direct » ne porte NI la raison du lot C-6 NI le fournisseur 365Scores (celui de communs.js) ; l'essai écrit « TÉMOIN
 * VERT : G.2 voit FotMob ouvert (direct <état>, <raison>) » quand il l'observe, et échoue sinon :
 *   node server/test/aides/enveloppe365.mjs g2Enregistreurs365 --temoin-ouvert
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => Boolean(p) && path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const base = process.env.MATCH_STATS_DB;
if (process.env.CM_ENVELOPPE !== '365' || !globalThis.__espion365 || !sousLeBac(base) || /onedrive/i.test(base)) {
  throw new Error('G.2 refuse de démarrer hors de l’enveloppe : node server/test/aides/enveloppe365.mjs g2Enregistreurs365');
}
const { openDb } = await import('../src/data/db/matchStatsDb.js');
const { etatEnregistreurs, actualiserAlerte, __oublierEtat, noterPlanificateur, raisonCoupure, RAISON_DIRECT_COUPE_365, FOURNISSEUR_DU_DIRECT_365 } = await import('../src/data/enregistreurs/etat.js');
const { getLiveWatchStatus } = await import('../src/jobs/liveWatch.js');
const { readRefreshStatus } = await import('../src/data/repositories/refreshStatusRepository.js');
const { __essais } = await import('../src/data/sources365/interrupteur.js');
const TEMOIN_OUVERT = process.env.CM_G2_TEMOIN === 'ouvert';
after(() => __essais.remettre());
// Reprise 2 du lot C-6 : dans un essai, le planificateur des enregistreurs n'est jamais démarré ; raisonCoupure() rend
// alors une raison (« coupés dans le bac à sable… », « pas encore démarrés… ») et tout passait par la coupure générale :
// G.2 ne jugeait rien. Un planificateur démarré est simulé avant CHAQUE lecture (aussi après __oublierEtat(), qui remet
// `demarre` à faux) ; une coupure non nulle fait ÉCHOUER l'essai, avec sa raison.
const demarrer = () => {
  noterPlanificateur({ demarre: true, demarreA: new Date().toISOString(), raison: null });
  assert.equal(raisonCoupure(), null, `coupure générale malgré un planificateur démarré : ${raisonCoupure()}`);
};
const temoinVert = (direct, plus = '') => {
  assert.ok(direct, 'la ligne « direct » existe');
  assert.notEqual(direct.raison, RAISON_DIRECT_COUPE_365, `témoin ROUGE : FotMob forcé ouvert, la ligne « direct » porte encore la raison du lot C-6 (${direct.etat})`);
  assert.notEqual(direct.fournisseur, FOURNISSEUR_DU_DIRECT_365, 'témoin ROUGE : FotMob forcé ouvert, la ligne « direct » dit 365Scores');
  console.log(`TÉMOIN VERT : G.2 voit FotMob ouvert (direct ${direct.etat}, ${direct.raison})${plus}`);
};

/** Étape F : FotMob fermé, la boucle sur 365Scores — la ligne « direct » n'est pas « coupé » par la raison du lot C-6. */
const direct365 = (direct) => {
  assert.equal(getLiveWatchStatus().source, '365Scores', 'FotMob fermé : la boucle du direct lit 365Scores');
  assert.notEqual(direct.etat, 'coupé', `ligne « direct » : ${direct.etat} (${direct.raison})`);
  assert.notEqual(direct.raison, RAISON_DIRECT_COUPE_365);
  assert.equal(direct.fournisseur, FOURNISSEUR_DU_DIRECT_365, 'la ligne « direct » dit 365Scores');
  assert.equal(direct.detail?.source, '365Scores');
};

test('G.2 (étape F) : FotMob fermé, la boucle sur 365Scores ; la ligne « direct » n’est pas « coupé », dit 365Scores et reste hors des problèmes', () => {
  if (TEMOIN_OUVERT) __essais.forcer('fotmob');
  demarrer();
  const etat = etatEnregistreurs({ database: openDb(), maintenant: Date.now() });
  assert.equal(etat.coupure, null, `coupure générale : ${etat.coupure} (G.2 ne jugerait rien)`);
  const direct = etat.enregistreurs.find((e) => e.cle === 'direct');
  assert.ok(direct, 'la ligne « direct » existe');
  if (TEMOIN_OUVERT) return temoinVert(direct);
  direct365(direct);
  assert.ok(!etat.problemes.some((p) => p.cle === 'direct'), `le direct est dans les problèmes : ${JSON.stringify(etat.problemes)}`);
  // Ce qui reste dans les problèmes (absents, gel, cotes payantes, file) est consigné pour le rapport de l'orchestrateur.
  console.log(`G.2 : problèmes restants ${JSON.stringify(etat.problemes.map((p) => [p.cle, p.probleme]))}`);
});

test('G.2 : l’alerte durable « enregistreurs » (refresh-status.json de la COPIE) ne porte plus le direct', () => {
  if (TEMOIN_OUVERT) __essais.forcer('fotmob');
  __oublierEtat();
  demarrer();
  const problemes = actualiserAlerte({ database: openDb(), maintenant: Date.now() });
  assert.ok(Array.isArray(problemes), 'actualiserAlerte n’a rien lu (erreur avalée : voir son avertissement)');
  const alerte = readRefreshStatus().alerts?.enregistreurs ?? null;
  const releves = alerte?.releves ?? [];
  assert.deepEqual(releves.map((p) => p.cle), problemes.map((p) => p.cle), 'l’alerte écrite porte les problèmes lus');
  // La lecture qu'a faite actualiserAlerte, refaite : planificateur toujours démarré, ligne « direct » jugée.
  const etat = etatEnregistreurs({ database: openDb(), maintenant: Date.now() });
  assert.equal(etat.coupure, null, `coupure générale : ${etat.coupure} (G.2 ne jugerait rien)`);
  const direct = etat.enregistreurs.find((e) => e.cle === 'direct');
  if (TEMOIN_OUVERT) return temoinVert(direct, ` ; alerte ${JSON.stringify(releves.map((p) => [p.cle, p.probleme]))}`);
  assert.ok(direct, 'la ligne « direct » existe');
  direct365(direct);
  assert.ok(!releves.some((p) => p.cle === 'direct'), `alerte « enregistreurs » avec le direct : ${JSON.stringify(releves)}`);
  console.log(`G.2 : alerte ${JSON.stringify(releves.map((p) => [p.cle, p.probleme]))}`);
});
