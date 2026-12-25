/**
 * Lot C-6 du branchement 365Scores (03/12/2026) — la santé des sources, interrupteur fermé (conception C-E1 § 8.2,
 * annexes E.2, G.2 et H.2 ; décisions 75 et 76).
 *   node --test server/test/santeSources365.test.mjs        (depuis le dossier du code)
 * Sans réseau, sans base, sans fichier lu sous data/runtime : les notes (sante-365.json, sante-espn.json,
 * bascule-365.json, sante-fotmob.json) et refresh-status.json sont passées par `config` et `refresh`.
 *   S1 2 passes avec un faux 403 → l'alerte source365 posée, `enPanne` vrai, « à vérifier » sur tous les matchs, et le
 *      texte de 365Scores lu à l'écran (jamais « FotMob ne répond plus ») ;
 *   S2 5 réponses « vide » de suite → aucune alerte, `enPanne` FAUX (l'état de la carte, lui, peut dire « en panne ») ;
 *   S3 une passe réussie après un refus, alerte non posée → faux ; alerte posée et une seule passe réussie → vrai ;
 *   S4 la carte : FotMob « Coupée », 365Scores et ESPN (contrôle) aux textes d'E.2 ; 365Scores en panne ; ESPN muet ;
 *   S5 les huit lignes de SOURCES, et l'ordre de la carte dans etatDesSources (lecture du code) ;
 *   S6 les valeurs recopiées (plafond du jour, budget ESPN, texte « espn-muet ») égalent leurs modules.
 * Lot D-2c (14/12/2026) : S4 (le rôle de 365Scores, constat G) ; T158 (G), T159 (Q2 du lot D-2b), T160 (W), avec
 * `config.classements365EnService` (sinon CLASSEMENTS_365_EN_SERVICE de classements365.js).
 * Rouges connus (lot-C6.md) : `enPanne` fondé sur erreursDeSuite (S2) ; la comparaison à la dernière réussite ôtée (S3) ;
 * l'alerte ignorée (S3) ; le texte gelé non traduit à l'écran (S1) ; la branche « fermé » de ligneFotmob ôtée (S4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { etatFotmob, enPanne365, lignesDe365, texteSource365, SOURCES, ETATS, PLAFOND_JOUR_365_SANTE, BUDGET_ESPN_SANTE, FICHIER_BASCULE_365 } from '../src/data/sourceHealth.js';
import { issueDeLaPasse365, suiteSource365, PLAFOND_JOUR_365, TYPES_C_E1_365 } from '../src/data/sources365/etapes365.js';
import { BUDGET_ESPN_PAR_PASSE, BUDGET_ESPN_PAR_JOUR } from '../src/data/sources365/lectureEspn.js';
import { texteAlerte } from '../src/data/sources365/resultatsRetenus.js';
import { FICHIER_SANTE_365 } from '../src/data/sources365/client365.js';
import { aVerifierDuMatch } from '../src/data/db/dailyChecks.js';
import { CLASSEMENTS_365_EN_SERVICE, PLAFONDS_CLASSEMENTS_365 } from '../src/data/sources365/classements365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const U = await import(pathToFileURL(path.resolve(ICI, '..', '..', 'ui', 'src', 'utils', 'controleQuotidien.js')).href);

const T = (h, j = '03') => `2026-12-${j}T${h}:00.000Z`;
const MAINTENANT = Date.parse(T('21:00'));
// Lot E2b-3 (23/12/2026 ; C-3 R85) : l'étape des joueurs dite hors service, pour que les rôles écrits en dur plus bas tiennent quelles que soient les constantes.
const FERME = Object.freeze({ fotmobOuvert: false, actualisation: true, bac: false, joueurs365EnService: false });
const n = (x) => x.toLocaleString('fr-FR');
/** Un sante-365.json écrit par le client (client365.js, enregistrerSante). */
const sante = (o = {}) => ({
  version: 1, source: '365scores', depuis: T('00:00'), budgetParJour: 3000, requetes: 300, redemandes: 0, reussites: 290, echecs: 10, erreursDeSuite: 0, pannesDeSuite: 0,
  derniereReussite: T('20:41'), derniereErreur: null, dernierRefus: null, refus: {}, ferme: null, parType: {},
  parJour: { '2026-12-03': { requetes: 260, redemandes: 0, reussites: 250, echecs: 10, refus: {}, parType: { jour: 12, calendrier: 0, feuille: 200, cotes: 48 } } },
  enregistreLe: T('20:45'), ...o
});
const REFUS_403 = Object.freeze({ le: T('16:00'), raison: 'acces-refuse', type: 'jour', nature: 'acces-refuse', statut: 403, message: 'HTTP 403', pasAvant: T('19:00') });
/** L'alerte source365 après une suite de passes, par les vraies règles de la passe (etapes365.js). */
function alerteApres(issues) {
  let compteur = null;
  let valeur = null;
  for (const [i, issue] of issues.entries()) ({ compteur, valeur } = suiteSource365(compteur, issue, T(`${String(10 + 3 * i).padStart(2, '0')}:00`)));
  return { compteur, valeur };
}
const MATCHS = Object.freeze([
  { league: 'ENG|Premier League', date: '2026-12-03', homeId: '8650', awayId: '9825' },
  { league: 'ESP|LaLiga', date: '2026-12-04', homeId: '8634', awayId: '9906' },
  { league: 'ARG|Copa Argentina', date: '2026-12-05', homeId: null, awayId: null }
]);

test('S1 — 2 passes avec un faux 403 : source365 posée, enPanne vrai, « à vérifier » sur tous les matchs, texte de 365Scores à l’écran', () => {
  const s403 = sante({ derniereReussite: T('13:00'), ferme: REFUS_403, erreursDeSuite: 1, derniereErreur: { le: T('16:00'), type: 'jour', nature: 'acces-refuse', statut: 403 } });
  const refus = issueDeLaPasse365([], { ferme: REFUS_403 });
  assert.deepEqual(refus, { issue: 'refus', nature: 'acces-refuse', statut: 403 });
  const une = alerteApres([refus]);
  assert.equal(une.valeur, null, 'une passe : pas encore d’alerte');
  const { valeur } = alerteApres([refus, refus]);
  assert.deepEqual([valeur?.passes, valeur?.nature, valeur?.statut, valeur?.passesReussies], [2, 'acces-refuse', 403, 0], 'posée à la 2e passe');
  assert.equal(texteSource365(valeur), '365Scores ne répond plus depuis 2 actualisations (accès refusé, 403). Rien n’est écrit à sa place : les résultats attendent.');
  const f = etatFotmob({ maintenant: MAINTENANT, refresh: { alerts: { source365: valeur } }, config: { ...FERME, sante365: s403 } });
  assert.deepEqual([f.enPanne, f.ferme, f.derniereReussite, f.source, f.pourquoiEnPanne], [true, true, T('13:00'), 'sante-365', 'alerte']);
  assert.equal(f.etat, 'en-panne', 'client fermé : la carte dit « en panne »');
  for (const m of MATCHS) {
    const av = aVerifierDuMatch(null, { ...m, fotmob: f });
    assert.deepEqual(av?.raisons.map((r) => r.id), ['source-fotmob:panne'], `${m.league} : « à vérifier » partout`);
    assert.match(av.texte, /^FotMob ne répond plus depuis le 03\/12\/2026/, 'le serveur garde son texte gelé (dailyChecks.js)');
    for (const marche of [null, 'totalCorners', 'playerShots']) {
      const raisons = U.raisonsPourMarche(av, marche);
      assert.equal(U.texteDesRaisons(raisons), '365Scores ne répond plus depuis le 03/12/2026 : résultats récents peut-être manquants', `${m.league} ${marche}`);
      assert.doesNotMatch(U.phraseDuBadge(raisons), /FotMob/);
    }
  }
  // Une seule passe en refus suffit déjà (H.2, second cas : fermeture sur 403 plus récente que la dernière réussite).
  const f1 = etatFotmob({ maintenant: MAINTENANT, refresh: { alerts: {} }, config: { ...FERME, sante365: s403 } });
  assert.deepEqual([f1.enPanne, f1.pourquoiEnPanne], [true, 'refus']);
});

test('S2 — 5 réponses « vide » de suite : aucune alerte, enPanne FAUX, rien « à vérifier » (l’état de la carte peut dire « en panne »)', () => {
  const vide = issueDeLaPasse365([{ ok: false, nature: 'vide' }], null);
  assert.equal(vide.issue, 'neutre');
  const { valeur } = alerteApres([vide, vide, vide, vide, vide]);
  assert.equal(valeur, null);
  const s = sante({ erreursDeSuite: 5, derniereReussite: T('09:00'), derniereErreur: { le: T('20:00'), type: 'jour', nature: 'vide', statut: 200 } });
  const f = etatFotmob({ maintenant: MAINTENANT, refresh: { alerts: { source365: valeur } }, config: { ...FERME, sante365: s } });
  assert.equal(f.enPanne, false, '5 « vide » de suite ne mettent rien « à vérifier »');
  assert.equal(f.erreursDeSuite, 5);
  assert.equal(f.etat, 'en-panne', 'la carte, elle, lit etatDeLaSante365 (H.2)');
  for (const m of MATCHS) assert.equal(aVerifierDuMatch(null, { ...m, fotmob: f }), null, m.league);
  // Un 5xx repris (une redemande réussie) non plus.
  const s5xx = sante({ erreursDeSuite: 0, derniereErreur: { le: T('20:30'), type: 'feuille', nature: 'serveur', statut: 503 } });
  assert.equal(etatFotmob({ maintenant: MAINTENANT, refresh: { alerts: {} }, config: { ...FERME, sante365: s5xx } }).enPanne, false);
});

test('S3 — une passe réussie après un refus, alerte non posée : faux ; alerte posée et une seule passe réussie : vrai ; deux : levée', () => {
  const refus = issueDeLaPasse365([], { ferme: REFUS_403 });
  const reussie = issueDeLaPasse365([{ ok: true }], null);
  assert.equal(reussie.issue, 'reussie');
  const apres = alerteApres([refus, reussie]);
  assert.equal(apres.valeur, null);
  const sReprise = sante({ ferme: REFUS_403, derniereReussite: T('19:05') });
  assert.equal(enPanne365({ sante365: sReprise, refresh: { alerts: { source365: apres.valeur } } }).enPanne, false);
  assert.equal(etatFotmob({ maintenant: MAINTENANT, refresh: { alerts: {} }, config: { ...FERME, sante365: sReprise } }).enPanne, false);
  // Alerte posée (2 refus), puis UNE passe réussie : l'alerte reste, enPanne aussi ; à la 2e réussie, levée.
  const posee = alerteApres([refus, refus, reussie]);
  assert.deepEqual([posee.valeur?.passesReussies, posee.compteur.posee], [1, true]);
  assert.equal(etatFotmob({ maintenant: MAINTENANT, refresh: { alerts: { source365: posee.valeur } }, config: { ...FERME, sante365: sReprise } }).enPanne, true);
  const levee = alerteApres([refus, refus, reussie, reussie]);
  assert.equal(levee.valeur, null);
  assert.equal(etatFotmob({ maintenant: MAINTENANT, refresh: { alerts: { source365: null } }, config: { ...FERME, sante365: sReprise } }).enPanne, false);
  // Un 429 plus récent que la dernière réussite : vrai ; une fermeture « pannes de suite » : jamais par elle-même.
  assert.equal(enPanne365({ sante365: sante({ ferme: { ...REFUS_403, raison: 'limite', nature: 'limite', statut: 429 }, derniereReussite: T('15:00') }), refresh: null }).enPanne, true);
  assert.equal(enPanne365({ sante365: sante({ ferme: { le: T('16:00'), raison: 'pannes-de-suite', nature: 'serveur' }, derniereReussite: T('15:00') }), refresh: null }).enPanne, false);
  assert.equal(enPanne365({ sante365: null, refresh: null }).enPanne, false);
});

test('S4 — la carte : FotMob « Coupée », 365Scores et ESPN (contrôle) aux textes d’E.2 ; 365Scores en panne ; ESPN muet', () => {
  const passe = (h, espn, nonControle) => ({ finishedAt: T(h), steps: [{ key: 'calendrier', status: 'skipped' }, { key: 'resultats365', status: 'ok', details: { compte: { ecrits: { espn, 'non-controle': nonControle, corrige: 0 }, confirmes: 0 } } }] });
  const refresh = { alerts: {}, history: [passe('20:41', 30, 1), passe('17:40', 11, 1), passe('23:40', 99, 9, '02') ] };
  refresh.history[2].finishedAt = T('23:40', '01');
  const config = { ...FERME, sante365: sante(), santeEspn: { derniereReussite: T('20:40'), erreursDeSuite: 0, derniereErreur: null, parJour: { '2026-12-03': { requetes: 18, echecs: 0 } } }, santeFotmob: null, bascule365: { basculeLe: T('19:40') } };
  const l = lignesDe365({ maintenant: MAINTENANT, refresh, config });
  assert.deepEqual([l.fotmob.cle, l.fotmob.etat, l.fotmob.libelleEtat, l.fotmob.couleur], ['fotmob', 'coupe', 'Coupée', 'gris']);
  assert.equal(l.fotmob.resume, 'Fermé aux programmes depuis le 01/12 (décision 75) ; plus aucune requête depuis le 03/12 à 20:40.');
  assert.equal(l.fotmob.provenance.fichiers[0], FICHIER_BASCULE_365);
  assert.equal(path.dirname(FICHIER_BASCULE_365), path.dirname(FICHIER_SANTE_365));
  assert.deepEqual([l.s365.cle, l.s365.etat, l.s365.libelleEtat, l.s365.payant], ['365scores', 'ok', 'En bon état', false]);
  assert.equal(l.s365.resume, `212 requêtes aujourd’hui (plafond ${n(1200)}) ; dernière réussite à 21:41.`);
  // Lot D-2c (constat G) : la date de bascule ne date plus les classements ; ceux-ci viennent après, D en service (défaut).
  assert.equal(l.s365.role, 'Calendrier, résultats et heures de coup d’envoi (depuis le 03/12 à 20:40) ; classements officiels');
  assert.deepEqual([l.espn.cle, l.espn.nom, l.espn.etat, l.espn.payant], ['espn-controle', 'ESPN (contrôle)', 'ok', false]);
  assert.equal(l.espn.resume, '18 requêtes ; 41 résultats confirmés sur 43 aujourd’hui.');
  // 365Scores refuse l'appli : la ligne le dit, et dit que rien n'est écrit à sa place.
  const panne = lignesDe365({ maintenant: MAINTENANT, refresh, config: { ...config, sante365: sante({ ferme: REFUS_403, derniereReussite: T('13:00') }) } });
  assert.equal(panne.s365.etat, 'en-panne');
  assert.match(panne.s365.resume, /^365Scores ne répond plus : client fermé le .*\. Rien n’est écrit à sa place : les résultats attendent\.$/);
  // ESPN muet (alerte controle365, sorte espn-muet) : la ligne ESPN passe « à surveiller », avec le texte de D.9.
  const muet = lignesDe365({ maintenant: MAINTENANT, refresh: { ...refresh, alerts: { controle365: { count: 1, parSorte: { 'espn-muet': 1 } } } }, config });
  assert.equal(muet.espn.etat, 'a-surveiller');
  assert.equal(muet.espn.raison, texteAlerte('espn-muet'));
  assert.equal(muet.espn.resume, 'À surveiller : ESPN illisible depuis 2 actualisations : les résultats passent en « non contrôlé ». 18 requêtes ; 41 résultats confirmés sur 43 aujourd’hui.');
  // Sans aucune note : « état inconnu », jamais une erreur ; FotMob ouvert : pas de ligne coupée, 365Scores et ESPN « coupés ».
  const rien = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...FERME, sante365: null, santeEspn: null, santeFotmob: null, bascule365: null } });
  assert.deepEqual([rien.s365.etat, rien.espn.etat], ['inconnu', 'inconnu']);
  assert.equal(rien.fotmob.resume, 'Fermé aux programmes depuis le 01/12 (décision 75) ; plus aucune requête (interrupteur fermé ; la bascule vers 365Scores n’est pas encore notée).');
  const ouvert = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...FERME, fotmobOuvert: true, sante365: null, santeEspn: null, bascule365: null } });
  assert.deepEqual([ouvert.fotmob, ouvert.s365.etat, ouvert.espn.etat], [null, 'coupe', 'coupe']);
});

test('S5 — SOURCES : huit lignes, les deux neuves juste sous FotMob, gratuites ; etatDesSources les ajoute dans cet ordre (lecture du code)', () => {
  assert.deepEqual(SOURCES.map((s) => s.cle), ['fotmob', '365scores', 'espn-controle', 'football-data', 'odds-api', 'api-football', 'claude', 'cotes-gratuites']);
  assert.ok(SOURCES.filter((s) => ['365scores', 'espn-controle'].includes(s.cle)).every((s) => s.payant === false && Object.isFrozen(s)));
  assert.equal(ETATS.coupe.libelle, 'Coupée');
  const code = fs.readFileSync(path.resolve(ICI, '..', 'src', 'data', 'sourceHealth.js'), 'utf8');
  const ordre = ['fotmob', '365scores', 'espn-controle', 'football-data'].map((cle) => code.indexOf(`essayer('${cle}'`));
  assert.ok(ordre.every((i, k) => i > 0 && (k === 0 || i > ordre[k - 1])), `ordre de la carte : ${ordre.join(', ')}`);
});

test('S6 — les valeurs recopiées égalent leurs modules : plafond du jour 365Scores, ses sortes, budget ESPN', () => {
  assert.equal(PLAFOND_JOUR_365_SANTE, PLAFOND_JOUR_365);
  assert.deepEqual([...TYPES_C_E1_365], ['jour', 'calendrier', 'feuille']);
  assert.deepEqual({ ...BUDGET_ESPN_SANTE }, { passe: BUDGET_ESPN_PAR_PASSE, jour: BUDGET_ESPN_PAR_JOUR });
});

test('S7 — l’écran dit les alertes avec les textes du serveur (E.2) et garde huit lignes dans l’ordre de SOURCES', () => {
  for (const v of [{ passes: 2, nature: 'acces-refuse', statut: 403 }, { passes: 3, nature: 'limite', statut: 429 }, { passes: 2, nature: 'reseau', statut: null }, { passes: 4, nature: 'inedite' }]) {
    assert.equal(U.texteAlerteSource365(v), texteSource365(v));
  }
  assert.equal(U.texteAlerteSource365({ passes: 2, nature: 'acces-refuse', statut: 403 }), '365Scores ne répond plus depuis 2 actualisations (accès refusé, 403). Rien n’est écrit à sa place : les résultats attendent.');
  assert.equal(U.texteAlerteSource365(null), null);
  assert.equal(U.texteAlerteControle365({ count: 3, parSorte: { divergent: 1, 'au-dela-90-sans-espn': 2 } }), '3 résultats en attente de contrôle (1 désaccord avec ESPN, 2 prolongations non contrôlées).');
  assert.equal(U.texteAlerteControle365({ count: 1, parSorte: { 'espn-muet': 1 } }), texteAlerte('espn-muet'));
  assert.equal(U.texteAlerteControle365({ count: 2, parSorte: { 'espn-muet': 1, divergent: 1 } }), `${texteAlerte('espn-muet')} 1 résultat en attente de contrôle (1 désaccord avec ESPN).`);
  assert.equal(U.texteAlerteControle365({ count: 2, parSorte: { 'sorte-neuve': 2 } }), '2 résultats en attente de contrôle (2 autres points).');
  assert.equal(U.texteAlerteControle365(null), null);
  // Chaque sorte du serveur a son mot à l'écran (une sorte neuve tomberait dans « autres points »).
  const sortes = [...fs.readFileSync(path.join(ICI, '../src/data/sources365/resultatsRetenus.js'), 'utf8').matchAll(/^ {2}'?([a-z0-9-]+)'?: (?:\(d\)|\(\))/gm)].map((m) => m[1]).filter((s) => s !== 'espn-muet');
  assert.ok(sortes.length >= 20);
  for (const s of sortes) assert.doesNotMatch(U.texteAlerteControle365({ count: 1, parSorte: { [s]: 1 } }), /autre point/, `sorte sans mot : ${s}`);
  assert.deepEqual(U.SOURCES_DE_LA_CARTE_365.map((s) => s.cle), SOURCES.map((s) => s.cle));
});

// Lot D-2c (14/12/2026, corrections de la relecture Fable du lot D-2b) : constats G, Q2 (question 2 du lot D-2b) et W.
const CONFIG_D = Object.freeze({ ...FERME, sante365: sante(), santeEspn: null, santeFotmob: null, bascule365: { basculeLe: T('19:40') } });

test('T158. (G) Le rôle de 365Scores : la bascule date le calendrier, pas les classements ; les classements seulement D en service ; jumeau : D coupée → sans classements', () => {
  const enService = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...CONFIG_D, classements365EnService: true } });
  assert.equal(enService.s365.role, 'Calendrier, résultats et heures de coup d’envoi (depuis le 03/12 à 20:40) ; classements officiels');
  // Jumeau : D débranchée (retour arrière, niveau 1) → la carte ne revendique plus les classements.
  const coupee = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...CONFIG_D, classements365EnService: false } });
  assert.equal(coupee.s365.role, 'Calendrier, résultats et heures de coup d’envoi (depuis le 03/12 à 20:40)');
  assert.doesNotMatch(coupee.s365.role, /classement/);
  // Sans bascule notée : aucune date ; D en service : les classements quand même.
  const sansBascule = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...CONFIG_D, bascule365: null, classements365EnService: true } });
  assert.equal(sansBascule.s365.role, 'Calendrier, résultats et heures de coup d’envoi ; classements officiels');
  // Par défaut, la constante de D (classements365.js) décide ; le rôle fixe de SOURCES ne revendique pas les classements.
  const parDefaut = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: CONFIG_D });
  assert.equal(parDefaut.s365.role, CLASSEMENTS_365_EN_SERVICE ? enService.s365.role : coupee.s365.role);
  assert.equal(SOURCES.find((s) => s.cle === '365scores').role, 'Calendrier, résultats et heures de coup d’envoi');
});

test('T159. (Q2) La ligne FotMob coupée : « … et classements : 365Scores » dans son détail quand D est en service ; jumeau : D coupée → sans classements', () => {
  const detail = (enService) => lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...CONFIG_D, classements365EnService: enService } }).fotmob.details.find((d) => d.endsWith('ESPN (décision 76)'));
  assert.equal(detail(true), 'calendrier, résultats, heures de coup d’envoi et classements : 365Scores ; contrôle des résultats : ESPN (décision 76)');
  assert.equal(detail(false), 'calendrier, résultats et heures de coup d’envoi : 365Scores ; contrôle des résultats : ESPN (décision 76)');
});

test('T160. (W) La ligne 365Scores dit les requêtes de classement du jour (plafond de D) quand D est en service ; elles restent hors du plafond des lectures ; jumeau : D coupée → rien', () => {
  const s = sante({ parJour: { '2026-12-03': { requetes: 267, redemandes: 0, reussites: 257, echecs: 10, refus: {}, parType: { jour: 12, calendrier: 0, feuille: 200, cotes: 48, classement: 7 } } } });
  const l = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...CONFIG_D, sante365: s, classements365EnService: true } });
  assert.ok(l.s365.details.includes(`classements : 7 requêtes aujourd’hui (plafond ${PLAFONDS_CLASSEMENTS_365.jour})`), l.s365.details.join(' | '));
  assert.equal(l.s365.resume, `212 requêtes aujourd’hui (plafond ${n(1200)}) ; dernière réussite à 21:41.`, 'les classements restent hors du plafond des lectures');
  // Aucune requête de classement aujourd'hui : « 0 requête ».
  const zero = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...CONFIG_D, classements365EnService: true } });
  assert.ok(zero.s365.details.includes(`classements : 0 requête aujourd’hui (plafond ${PLAFONDS_CLASSEMENTS_365.jour})`), zero.s365.details.join(' | '));
  // Jumeau : D coupée → aucun détail des classements.
  const coupee = lignesDe365({ maintenant: MAINTENANT, refresh: {}, config: { ...CONFIG_D, sante365: s, classements365EnService: false } });
  assert.ok(!coupee.s365.details.some((d) => d.startsWith('classements')), coupee.s365.details.join(' | '));
});

test('S8 (reprise 1) — la fiche du pronostic et le verdict par marché disent la raison « à vérifier » avec les mots de 365Scores', async () => {
  const UI = (f) => import(pathToFileURL(path.resolve(ICI, '..', '..', 'ui', 'src', 'utils', f)).href);
  const LP = await UI('langageParis.js');
  const VM = await UI('verdictParMarche.js');
  const gele = 'FotMob ne répond plus depuis le 03/12/2026 : résultats et compositions récents peut-être manquants';
  const dit365 = '365Scores ne répond plus depuis le 03/12/2026 : résultats récents peut-être manquants';
  assert.equal(U.texteAVerifier365, LP.texteAVerifier365, 'une seule règle (langageParis.js), ré-exportée par controleQuotidien.js');
  const regle = { min: 5, max: 30, coteMax: 5 };
  const value = LP.etatValue({ pourcent: 9, jouable: true, cote: 2, regle, aVerifier: { texte: gele } });
  assert.equal(value.etat, 'value-secondaire');
  assert.ok(value.raison.includes(`mais à vérifier : ${dit365}. `), value.raison);
  assert.doesNotMatch(value.raison, /FotMob/);
  const sansPari = VM.phraseSansPari({ reason: 'a_verifier', aVerifier: { texte: gele } });
  assert.ok(sansPari.includes(`(${dit365}) : aucun pari`), sansPari);
  assert.doesNotMatch(sansPari, /FotMob/);
  // Une autre raison passe telle quelle ; sans raison, la phrase d'avant, sans parenthèse.
  assert.ok(LP.etatValue({ pourcent: 9, jouable: true, cote: 2, regle, aVerifier: { texte: 'score contredit' } }).raison.includes('mais à vérifier : score contredit. '));
  assert.ok(VM.phraseSansPari({ reason: 'a_verifier', aVerifier: { texte: 'score contredit' } }).includes('(score contredit) : aucun pari'));
  assert.doesNotMatch(VM.phraseSansPari({ reason: 'a_verifier', aVerifier: null }), /[(]/);
});
