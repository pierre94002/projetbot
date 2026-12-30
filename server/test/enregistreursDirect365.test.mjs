/**
 * Lot C-6 (03/12/2026 ; annexe G.2, décision 75) — la ligne « direct » des enregistreurs quand FotMob est fermé aux
 * programmes : « coupé », avec la raison de la consigne, et HORS de problemes() (l'alerte « enregistreurs » ne la
 * remonte plus). Fonctions pures seulement : etatEnregistreurs() (qui ouvre la base) n'est jamais appelé.
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAISON_DIRECT_COUPE_365, ligneDirectCoupee365, sansLeDirectCoupe365, __problemesPourLesEssais365 } from '../src/data/enregistreurs/etat.js';
// Étape F (30/12/2026, phase 2 du Direct sur 365Scores, AJOUT) : la boucle sur 365Scores n'est plus « coupée ».
import { ligneDuDirect365, FOURNISSEUR_DU_DIRECT_365 } from '../src/data/enregistreurs/etat.js';
import { __essais } from '../src/data/sources365/interrupteur.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const MAINTENANT = Date.parse('2026-12-03T15:00:00Z');
afterEach(() => __essais.remettre());

const enErreur = () => ({ cle: 'direct', nom: 'Direct', etat: 'en erreur', raison: '5 erreurs FotMob d’affilée : arrêtée jusqu’à 2026-12-03T16:00:00Z (HTTP 403)', erreurDepuis: '2026-12-01T19:00:00Z' });

test('E1 : la ligne « direct » passe à « coupé » avec la raison de la consigne, seulement quand FotMob est fermé', () => {
  assert.equal(RAISON_DIRECT_COUPE_365, "FotMob fermé aux programmes depuis le 01/12 (décision 75) : relevé arrêté jusqu'à l'étape F");
  const l = ligneDirectCoupee365(enErreur(), { ouvert: false });
  assert.deepEqual(l, { cle: 'direct', nom: 'Direct', etat: 'coupé', raison: RAISON_DIRECT_COUPE_365 });
  // Par défaut : l'interrupteur du code (FotMob fermé, 365Scores source des rencontres).
  assert.equal(ligneDirectCoupee365(enErreur()).etat, 'coupé');
  // FotMob rouvert (témoin) : la ligne garde son erreur.
  __essais.forcer('fotmob');
  assert.deepEqual(ligneDirectCoupee365(enErreur()), enErreur());
  __essais.remettre();
  // Une coupure générale, ou le direct coupé par réglage, gardent LEUR raison.
  assert.deepEqual(ligneDirectCoupee365(enErreur(), { coupure: 'enregistreurs coupés (ENREGISTREURS=false)', ouvert: false }), enErreur());
  const parReglage = { cle: 'direct', etat: 'coupé', raison: 'boucle du direct coupée (ENREGISTREURS_DIRECT=false)' };
  assert.deepEqual(ligneDirectCoupee365({ ...parReglage }, { ouvert: false }), parReglage);
  // Étape F (AJOUT) : FotMob fermé et la boucle SUR 365SCORES (getLiveWatchStatus().source) → jamais « coupé » : la ligne
  // garde son état (ici son erreur), et ligneDuDirect365 la dit en 365Scores ; la boucle sur FotMob (ci-dessus) reste coupée.
  const sur365 = { source: '365Scores', suspendu: true, suspenduJusqua: '2026-12-03T16:00:00Z', erreursConsecutives: 5, erreur: { depuis: '2026-12-01T19:00:00Z', erreurs: 5, message: 'HTTP 503' }, arret: { nature: 'erreurs', depuis: '2026-12-01T19:00:00Z', jusqua: '2026-12-03T16:00:00Z', message: 'HTTP 503', erreurs: 5 } };
  assert.deepEqual(ligneDirectCoupee365(enErreur(), { ouvert: false, direct: sur365 }), enErreur());
  assert.deepEqual(ligneDirectCoupee365(enErreur(), { ouvert: false, direct: { source: 'FotMob' } }).etat, 'coupé');
  const l365 = ligneDuDirect365(ligneDirectCoupee365(enErreur(), { ouvert: false, direct: sur365 }), { direct: sur365 });
  assert.deepEqual([l365.etat, l365.fournisseur], ['en erreur', FOURNISSEUR_DU_DIRECT_365]);
  assert.match(l365.raison, /^5 erreurs 365Scores d’affilée : arrêtée jusqu’à 2026-12-03T16:00:00Z \(HTTP 503\)$/);
  // Témoin FotMob ouvert (la boucle sur FotMob) : ni coupée, ni réécrite en 365Scores.
  __essais.forcer('fotmob');
  assert.deepEqual(ligneDuDirect365(ligneDirectCoupee365(enErreur(), { direct: { source: 'FotMob' } }), { direct: { source: 'FotMob' } }), enErreur());
  __essais.remettre();
});

test('E2 : problemes() ne remonte plus le direct coupé (ni « en erreur », ni « ne tourne plus ») ; le reste est inchangé', () => {
  const etat = (direct) => ({ coupure: null, demarresA: '2026-12-03T08:00:00Z', enregistreurs: [direct, { cle: 'absents', nom: 'Absents', etat: 'actif', raison: null }], file: { perdues: 0, attenteDepuis: null } });
  const contexte = { maintenant: MAINTENANT, direct: { running: true, dernierTour: { at: '2026-12-01T19:00:00Z' } }, absents: { at: '2026-12-03T08:30:00Z' }, payantes: null, gel: null, instantanePayant: null, etats: [] };
  const coupe = etat(ligneDirectCoupee365(enErreur(), { ouvert: false }));
  const p = __problemesPourLesEssais365(coupe, contexte);
  assert.deepEqual(p.map((x) => x.cle), ['absents'], 'le direct coupé est hors des problèmes ; les absents restent jugés');
  // Témoin : FotMob ouvert, la même boucle arrêtée est bien un problème (« en erreur » et « ne tourne plus »).
  const ouvert = __problemesPourLesEssais365(etat(enErreur()), contexte);
  assert.deepEqual(ouvert.map((x) => x.cle), ['direct', 'absents']);
  const actif = __problemesPourLesEssais365(etat({ cle: 'direct', nom: 'Direct', etat: 'actif', raison: null }), contexte);
  assert.match(actif.find((x) => x.cle === 'direct')?.probleme ?? '', /ne tourne plus depuis 2026-12-01T19:00:00Z/);
  // Une écriture en échec du direct (autre raison) reste un problème.
  const ecriture = etat({ cle: 'direct', nom: 'Direct', etat: 'en erreur', raison: 'écriture en échec (2026-12-03T14:00:00Z) : SQLITE_BUSY' });
  assert.ok(__problemesPourLesEssais365(ecriture, contexte).some((x) => x.cle === 'direct'));
  assert.equal(sansLeDirectCoupe365(ouvert, etat(enErreur())), ouvert, 'liste rendue telle quelle quand le direct n’est pas coupé par 365');
});

test('E3 : l’appel est DANS la branche « direct » et le filtre juste avant le « return liste » de problemes()', () => {
  const t = fs.readFileSync(path.join(ICI, '../src/data/enregistreurs/etat.js'), 'utf8');
  const debut = t.indexOf("if (e.cle === 'direct') {");
  const absents = t.indexOf("if (e.cle === 'absents') {");
  // Étape F (30/12/2026) : l'appel reçoit le statut de la boucle (sa source), puis la ligne est dite en 365Scores.
  const appel = t.indexOf('ligneDirectCoupee365(ligne, { coupure, direct });');
  const dite = t.indexOf('ligneDuDirect365(ligne, { coupure, direct });');
  assert.ok(debut > 0 && debut < appel && appel < dite && dite < absents, 'appels placés dans la branche du direct');
  assert.equal(t.indexOf('ligneDirectCoupee365(ligne, { coupure });'), -1, 'l’appel d’avant l’étape F (sans le statut) a disparu');
  const fin = t.indexOf('function problemes(');
  const filtre = t.indexOf('if (sansDirect365 !== liste) return sansDirect365;', fin);
  const retour = t.indexOf('  return liste;\n}', fin);
  assert.ok(fin > 0 && filtre > fin && filtre < retour, 'filtre juste avant le return de problemes()');
});
