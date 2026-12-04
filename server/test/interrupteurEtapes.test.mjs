/**
 * Lot C-0 du branchement 365Scores (03/12/2026), conception C-E1 § 2.1, § 2.3 et annexe B.4 — l'interrupteur lui-même et le
 * bloc « due » des 6 étapes FotMob de la passe (jobs/matchStatsAutoRefresh.js). Pur : aucun réseau, aucune base, rien
 * d'écrit ; aucune étape n'est lancée (seuls `due` et `pourquoiPasDue` des 6 étapes FotMob sont appelés, sur un faux ctx).
 *   node --test server/test/interrupteurEtapes.test.mjs        (depuis le dossier du code)
 *   I1 interrupteur.js : la constante (d. 75), fermé par défaut, FotmobFerme (code, adresse, message), forcer et remettre ;
 *      module sans import ;
 *   I2 fermé : les 6 étapes FotMob ne sont pas dues, avec la raison « FotMob fermé… (décision 75) » ; manuel compris ;
 *   I3 le rouge connu : forcé ouvert, chaque étape retrouve son `due` d'avant (celui de feuillesTardives GARDÉ, pas
 *      remplacé) et sa raison d'avant (aucune : « Pas due à cette passe. » par défaut) ;
 *   I4 seules les 6 étapes FotMob sont enveloppées ; les autres gardent leur due et leur raison.
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SOURCE_DES_RENCONTRES, FOTMOB_FERME_DEPUIS, fotmobOuvert, FotmobFerme, __essais } from '../src/data/sources365/interrupteur.js';
import { __testing as JOB } from '../src/jobs/matchStatsAutoRefresh.js';

const COUPEES = ['calendrier', 'classements', 'nouvelles', 'omissions', 'feuillesTardives', 'feuilles'];
const RAISON = 'FotMob fermé aux programmes depuis le 01/12 (décision 75) : aucune requête.';
const etape = (cle) => JOB.ETAPES().find((e) => e.key === cle);
/** Un faux ctx de passe : `derniere` rend la dernière réussite d'une étape (ISO), comme le vrai. */
const ctx = ({ manuel = false, derniere = null } = {}) => ({ reason: manuel ? 'manuel' : 'auto', manuel, derniere: () => derniere, derniersDetails: () => null });
const MAINTENANT = new Date().toISOString();

afterEach(() => __essais.remettre());

test('I1 — interrupteur.js : constante de la décision 75, fermé par défaut ; FotmobFerme ; forcer / remettre ; aucun import', () => {
  assert.equal(SOURCE_DES_RENCONTRES, '365scores');
  assert.equal(FOTMOB_FERME_DEPUIS, '2026-12-01');
  assert.equal(fotmobOuvert(), false);
  const e = new FotmobFerme('https://www.fotmob.com/api/data/matches?date=20261202');
  assert.ok(e instanceof Error);
  assert.equal(e.name, 'FotmobFerme');
  assert.equal(e.code, 'fotmob-ferme');
  assert.equal(e.url, 'https://www.fotmob.com/api/data/matches?date=20261202');
  assert.match(e.message, /^FotMob fermé \(interrupteur, décision 75\)/);
  assert.match(e.message, /2026-12-01/);
  assert.equal(new FotmobFerme().url, null);
  __essais.forcer('fotmob');
  assert.equal(fotmobOuvert(), true);
  __essais.remettre();
  assert.equal(fotmobOuvert(), false);
  __essais.forcer('365scores');
  assert.equal(fotmobOuvert(), false);
  __essais.forcer('fotmob');
  assert.throws(() => __essais.forcer('espn'), /source inconnue/);
  assert.equal(fotmobOuvert(), true, 'une source inconnue ne change rien');
  assert.throws(() => { __essais.forcer = () => {}; }, TypeError, '__essais est gelé');
  const texte = fs.readFileSync(new URL('../src/data/sources365/interrupteur.js', import.meta.url), 'utf8');
  assert.doesNotMatch(texte, /^\s*import\s/m, 'interrupteur.js : module pur, sans import');
  assert.match(texte, /décision 75|d\. 75/i, 'la décision en commentaire');
});

test('I2 — interrupteur fermé : les 6 étapes FotMob ne sont pas dues (manuel compris), avec la raison de la décision 75', () => {
  for (const cle of COUPEES) {
    const e = etape(cle);
    assert.ok(e, `étape ${cle} absente de ETAPES : elle échapperait à l’interrupteur`);
    assert.equal(typeof e.due, 'function', `${cle} : sans due`);
    for (const c of [ctx(), ctx({ manuel: true }), ctx({ derniere: MAINTENANT })]) {
      assert.equal(e.due(c), false, `${cle} : due alors que FotMob est fermé`);
      assert.equal(e.pourquoiPasDue(c), RAISON, `${cle} : la raison dite`);
    }
  }
});

test('I3 — rouge connu : forcé ouvert, chaque étape retrouve son due d’avant (feuillesTardives gardé, pas remplacé) et sa raison d’avant', () => {
  __essais.forcer('fotmob');
  for (const cle of COUPEES.filter((c) => c !== 'feuillesTardives')) {
    const e = etape(cle);
    assert.equal(e.due(ctx()), true, `${cle} : pas due une fois ouvert (elle n’avait pas de due)`);
    assert.equal(e.pourquoiPasDue(ctx()), undefined, `${cle} : une raison inventée`);
  }
  // feuillesTardives : `ctx.manuel || !faitAujourdhui(ctx.derniere('feuillesTardives'))`, GARDÉ.
  const t = etape('feuillesTardives');
  assert.equal(t.due(ctx({ manuel: true, derniere: MAINTENANT })), true, 'manuel : due');
  assert.equal(t.due(ctx({ derniere: null })), true, 'jamais faite : due');
  assert.equal(t.due(ctx({ derniere: MAINTENANT })), false, 'faite aujourd’hui : pas due (le due d’avant est gardé)');
  assert.equal(t.pourquoiPasDue(ctx()), undefined);
  __essais.remettre();
  assert.equal(t.due(ctx({ manuel: true })), false, 'remis : refermé');
});

test('I4 — seules les 6 étapes FotMob sont enveloppées (due et raison) ; les autres gardent les leurs', () => {
  const toutes = JOB.ETAPES();
  assert.ok(toutes.length > COUPEES.length);
  // L'enveloppe du bloc C-0 se reconnaît à ses deux noms (`dueDAvant`, `raisonDAvant`) ; le `due` propre des étapes
  // 365Scores du lot C-5 (« !fotmobOuvert() ») n'est pas une enveloppe.
  for (const e of toutes) {
    assert.equal(/dueDAvant/.test(String(e.due ?? '')), COUPEES.includes(e.key), `${e.key} : due ${COUPEES.includes(e.key) ? 'pas enveloppé' : 'enveloppé à tort'}`);
    assert.equal(/raisonDAvant/.test(String(e.pourquoiPasDue ?? '')), COUPEES.includes(e.key), `${e.key} : raison ${COUPEES.includes(e.key) ? 'pas enveloppée' : 'enveloppée à tort'}`);
  }
});
