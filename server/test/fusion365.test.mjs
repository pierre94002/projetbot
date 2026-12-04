/**
 * fusion365.test.mjs — reprise 1 du lot C-5 (03/12/2026) : le drapeau des fusions 365Scores de match-results.json
 * (`fusion365EnCours`, etapes365.js), levé pendant merge-daily-results et baissé après, MÊME EN ERREUR ; et les deux blocs
 * d'ajout pur de matchResults.controller.js (la même attente et le même refus 409 que pour FotMob).
 * Sans base, sans réseau : une fausse fusion (aides/fusionFactice365.mjs, n'écrit rien) dans un processus enfant ; le
 * tampon est écrit dans essais-tmp/c5-fusion (à côté du dossier du code), jamais dans server/data/runtime.
 * Rouges connus (lot-C5.md § 6) : drapeau baissé hors du finally (F2) ; drapeau jamais levé (F1).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ecrireResultats365, fusion365EnCours } from '../src/data/sources365/etapes365.js';
import { blocsRetires365, lireSha1Depart365 } from './aides/ajouts365.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
const DOSSIER = path.resolve(CODE, '..', 'essais-tmp', 'c5-fusion');
const FACTICE = path.join(ICI, 'aides', 'fusionFactice365.mjs');
const CONTROLEUR = 'server/src/api/controllers/matchResults.controller.js';
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const options = (o = {}) => ({ cheminResultats: path.join(DOSSIER, 'match-results.json'), script: FACTICE, dossierTampon: DOSSIER, ...o });

test('F1. le drapeau est levé pendant la fusion des résultats, baissé après', async () => {
  fs.mkdirSync(DOSSIER, { recursive: true });
  assert.equal(fusion365EnCours(), false);
  const enCours = ecrireResultats365([{ homeName: 'A', awayName: 'B', homeGoals: 1, awayGoals: 0 }], options());
  assert.equal(fusion365EnCours(), true, 'levé pendant merge-daily-results');
  const r = await enCours;
  assert.equal(r.erreur, null);
  assert.deepEqual(r.bilan, { created: 1, conflicts: 0, conflictsList: [] });
  assert.equal(fusion365EnCours(), false, 'baissé après');
  assert.deepEqual(fs.readdirSync(DOSSIER).filter((f) => f.startsWith('cotemaster-resultats-365-')), [], 'tampon effacé');
});

test('F2. baissé même en erreur : la fusion échoue, ou le tampon ne s’écrit pas (jamais levé)', async () => {
  fs.mkdirSync(DOSSIER, { recursive: true });
  const enCours = ecrireResultats365([{ homeName: 'ECHEC', awayName: 'B', homeGoals: 1, awayGoals: 0 }], options());
  assert.equal(fusion365EnCours(), true);
  const r = await enCours;
  assert.match(String(r.erreur), /fusion factice en échec/);
  assert.equal(fusion365EnCours(), false, 'baissé après une fusion en échec');
  const r2 = await ecrireResultats365([{ homeName: 'A', awayName: 'B' }], options({ dossierTampon: path.join(DOSSIER, 'absent', 'nulle-part') }));
  assert.ok(r2.erreur);
  assert.equal(fusion365EnCours(), false, 'jamais levé si le tampon ne s’écrit pas');
});

// Lot C-6 (03/12/2026) : le refus final du bloc teste aussi isResultsMergeRunning() (une fusion FotMob démarrée pendant
// l'attente de la fusion 365 donne le même 409). Rouge connu : la condition FotMob ôtée du refus final.
test('F3. matchResults.controller.js : deux blocs d’ajout pur ; sans eux, le sha1 de départ ; attente puis 409 sur fusion365EnCours OU isResultsMergeRunning, avant l’écriture', () => {
  const texte = fs.readFileSync(path.join(CODE, ...CONTROLEUR.split('/')), 'utf8');
  const r = blocsRetires365(texte);
  assert.equal(r.faute, undefined, r.faute);
  assert.equal(r.blocs, 2);
  const depart = lireSha1Depart365(fs.readFileSync(path.join(CODE, 'sha1-depart-365.txt'), 'utf8')).get(CONTROLEUR);
  assert.equal(sha1(Buffer.from(r.texte, 'utf8')), depart, 'hors des blocs, quelque chose a changé');
  assert.ok(texte.includes("import { fusion365EnCours } from '../../data/sources365/etapes365.js';"));
  const attente = texte.indexOf('while (fusion365EnCours() && Date.now() < limite) await new Promise((r) => setTimeout(r, 250));');
  const refus = texte.indexOf('if (fusion365EnCours() || isResultsMergeRunning()) throw new ApiError(409, "La fusion automatique des résultats est en cours : réessayez dans un instant.");');
  assert.ok(!texte.includes('if (fusion365EnCours()) throw'), 'refus final sur la seule fusion 365 : une fusion FotMob démarrée pendant l’attente passerait');
  const fotmob = texte.indexOf('if (isResultsMergeRunning()) throw new ApiError(409');
  const ecriture = texte.indexOf('const entry = recordMatchResult(');
  assert.ok(fotmob > 0 && fotmob < attente && attente < refus && refus < ecriture, 'FotMob, puis 365Scores, puis l’écriture');
});
