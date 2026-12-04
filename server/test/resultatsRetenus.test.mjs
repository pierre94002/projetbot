// resultatsRetenus.test.mjs — lot C-4 (03/12/2026). Sans réseau, sans base : fichiers d'essai sous
// p-365/essais-tmp/c4/ (créé et vidé ici). Chaque essai dit son rouge connu (le mutant fait à la main, voir lot-C4.md).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { writeJsonAtomic } from '../src/utils/atomicJson.js';
import { COMPETITIONS_365 } from '../src/data/sources365/competitions365.js';
import { ouvrirResultatsRetenus, texteAlerte, jourParis, libelleMatch, SORTES_AVEC_TEXTE } from '../src/data/sources365/resultatsRetenus.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const DOSSIER = path.resolve(ICI, '../../../essais-tmp/c4');
assert.ok(!DOSSIER.includes(`${path.sep}runtime`), 'jamais sous data/runtime');
before(() => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
});
after(() => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
});

let numero = 0;
const fichier = (nom) => path.join(DOSSIER, `${nom}-${++numero}.json`);
const sha1 = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const horloge = (iso) => {
  let t = Date.parse(iso);
  const h = () => new Date(t);
  h.regler = (x) => { t = Date.parse(x); };
  h.avancer = (ms) => { t += ms; };
  return h;
};
const PASSE = '2026-12-03T20:00:00.000Z';
const aucunLien = () => ({ paris: [], pronostics: [] });
const ouvrir = (o = {}) =>
  ouvrirResultatsRetenus({
    chemin: o.chemin ?? fichier('r'), cheminCorrections: o.cheminCorrections ?? null, maintenant: o.maintenant ?? horloge(PASSE), passe: o.passe ?? PASSE,
    liensDe: o.liensDe ?? aucunLien, ...(o.ecrireJson ? { ecrireJson: o.ecrireJson } : {})
  });
const infos = (id, o = {}) => ({
  gameId: id, league: o.league ?? 'League 2', date: o.date ?? '2026-12-02', kickoff: `${o.date ?? '2026-12-02'}T19:45:00Z`,
  home: { id365: 1, teamId: o.domInconnu ? null : 'fotmob-1', nom: o.dom ?? 'Reading' }, away: { id365: 2, teamId: 'fotmob-2', nom: o.ext ?? 'Wycombe' }
});
/** Une décision à la forme de porteEspn.js. */
const D = (o = {}) => ({
  verdict: null, motif: null, regle: 'P3', action: 'aucune', controle: null, alerte: null, observation: null, espn: null,
  apres: { passesSansConfirmation: 0, passesNonFinie: 0, lectures365: 0 }, dernierePasse: null, versions: null, calendrier: null, remarque: null, ...o
});
const alerte = (sorte, due = true, condition = null) => ({ sorte, due, condition });
const MATCH = 'Reading – Wycombe du 02/12';

test('transitions de verdict, D.9 ligne par ligne (rouge : une alerte montrée avant son délai)', () => {
  const lignes = [
    // [motif, verdict, alerte de la porte, texte attendu (null : aucune ligne), données]
    ['attente-espn', 'en-attente', null, null],
    ['incoherent', 'en-attente', alerte('incoherent'), `Fin incohérente chez 365Scores : ${MATCH}. Rien n'est écrit ; à trancher dans corrections-365.json.`],
    ['prolongation-en-championnat', 'en-attente', alerte('prolongation-en-championnat', false), null],
    ['prolongation-en-championnat', 'en-attente', alerte('prolongation-en-championnat'), `Prolongation annoncée en championnat, sans ESPN : ${MATCH}.`],
    ['au-dela-90-sans-espn', 'en-attente', alerte('au-dela-90-sans-espn'), `Prolongation sans contrôle possible (compétition hors ESPN) : ${MATCH}.`],
    ['au-dela-90-non-controle', 'en-attente', alerte('au-dela-90-sans-espn', false), null],
    ['au-dela-90-non-controle', 'en-attente', alerte('au-dela-90-sans-espn'), `Prolongation non confirmée par ESPN : ${MATCH}.`],
    ['statut-inconnu', 'en-attente', alerte('statut-inconnu'), `Statut inconnu chez 365Scores depuis 24 h : ${MATCH} (« Suspended »).`],
    ['attribue', 'en-attente', alerte('attribue'), `Match attribué sur tapis vert : ${MATCH}. Non compté au classement calculé (§ 4.6).`],
    ['annule', 'refuse', alerte('annule', true, 'pari-ou-pronostic'), null],
    ['abandonne', 'refuse', alerte('abandonne', true, 'pari-ou-pronostic'), null],
    ['hors-perimetre', 'refuse', alerte('hors-perimetre', true, 'pari-ou-pronostic'), null],
    ['espn-non-finie', 'en-attente', alerte('espn-non-finie', false), null],
    ['espn-non-finie', 'en-attente', alerte('espn-non-finie'), `ESPN donne ${MATCH} non terminé ; 365Scores, fini.`],
    ['fin-espn-non-reconnue', 'en-attente', alerte('fin-espn-non-reconnue'), `Fin ESPN non reconnue (STATUS_FORFEIT) : ${MATCH}.`],
    ['score-different', 'divergent', alerte('divergent'), `365Scores 2-0 ; ESPN 1-0 : ${MATCH}.`, { versions: { s365: { score: [2, 0], fin: null }, espn: { score: [1, 0], fin: null } } }],
    ['fin-differente', 'divergent', alerte('divergent'), `365Scores 2-0 (prolongation) ; ESPN 1-0 (fin normale) : ${MATCH}.`, { versions: { s365: { score: [2, 0], fin: 'afterextra' }, espn: { score: [1, 0], fin: null } } }],
    ['sens-inverse', 'divergent', alerte('sens-inverse'), `Clubs en sens inverse chez ESPN ou au magasin : ${MATCH}.`],
    ['competition-inconnue', 'refuse', alerte('competition-inconnue'), `Compétition inconnue chez 365Scores (League 2) : 1 matchs non lus.`],
    ['desaccord-magasin', 'deja-connue', alerte('desaccord-magasin'), `Le magasin dit 1-0, 365Scores 2-0 : ${MATCH}.`, {}, { magasin: [1, 0], s365: [2, 0] }],
    ['collision-de-cle', 'refuse', alerte('collision-de-cle'), `Clé déjà prise dans une autre compétition : ${MATCH}.`],
    ['desaccord-trou', 'en-attente', alerte('desaccord-trou'), `Désaccord avec le résultat FotMob du trou : FotMob 1-0, 365Scores 2-0 (${MATCH}).`, {}, { fotmob: [1, 0], s365: [2, 0] }]
  ];
  let id = 1000;
  for (const [motif, verdict, al, texte, extra = {}, donnees = null] of lignes) {
    const r = ouvrir();
    const ref = `365:${++id}`;
    r.voir(ref, infos(id));
    r.noterLecture365(ref, { statut365: 'Suspended' });
    if (motif === 'fin-espn-non-reconnue') extra.espn = { etat: 'lu', jourNY: '2026-12-02', slug: 'eng.4', evenement: { id: '1', statut: 'STATUS_FORFEIT', termine: true, score: null } };
    r.noterDecision(ref, D({ verdict, motif, alerte: al, ...extra }), { donnees });
    const e = r.entree(ref);
    assert.equal(e.verdict, verdict, motif);
    assert.equal(e.motif, motif, motif);
    const v = r.valeurAlerte();
    if (texte === null) assert.equal(v, null, `${motif} : aucune ligne`);
    else assert.deepEqual([v.count, v.samples[0].texte, v.samples[0].match], [1, texte, MATCH], motif);
  }
  // Les sortes « si un pari ou un pronostic le vise » : une ligne seulement dans ce cas.
  for (const [motif, texte] of [['annule', `Match annulé, visé par un pari : ${MATCH}.`], ['abandonne', `Match arrêté, visé par un pari : ${MATCH}.`], ['hors-perimetre', 'Club inconnu (« Reading ») en League 2, avec un pari ou un pronostic ce jour-là.']]) {
    const r = ouvrir({ liensDe: () => ({ paris: [], pronostics: ['p1'] }) });
    r.voir('365:7', infos(7, { domInconnu: true }));
    r.noterDecision('365:7', D({ verdict: 'refuse', motif, alerte: alerte(motif, true, 'pari-ou-pronostic') }));
    assert.equal(r.valeurAlerte().samples[0].texte, texte, motif);
  }
  // La chaîne P3 : à lire → en attente → non contrôlé (écrire) → ESPN confirme → espn.
  const h = horloge(PASSE);
  const P2 = '2026-12-03T23:00:00.000Z';
  const s = ouvrirResultatsRetenus({ chemin: path.join(DOSSIER, 'chaine.json'), maintenant: h, passe: PASSE, liensDe: aucunLien });
  s.voir('365:1', infos(1));
  s.noterDecision('365:1', D({ verdict: 'en-attente', motif: 'attente-espn', observation: 'absente', apres: { passesSansConfirmation: 1, passesNonFinie: 0, lectures365: 0 }, dernierePasse: PASSE }));
  s.cloturer();
  h.regler(P2);
  const s2 = ouvrirResultatsRetenus({ chemin: path.join(DOSSIER, 'chaine.json'), maintenant: h, passe: P2, liensDe: aucunLien });
  const ret = s2.noterDecision('365:1', D({ verdict: 'non-controle', regle: 'P3', action: 'ecrire', controle: 'non-controle', observation: 'absente', apres: { passesSansConfirmation: 2, passesNonFinie: 0, lectures365: 0 }, dernierePasse: P2 }));
  assert.equal(ret.ecrire, true);
  assert.equal(s2.entree('365:1').espn.passesSansConfirmation, 2);
  assert.equal(s2.entree('365:1').verdictLe, h().toISOString());
  for (const q of ['magasin', 'resultats', 'calendrier']) s2.noterEcriture('365:1', q, { resultId: 'web-x' });
  const conf = s2.noterDecision('365:1', D({ verdict: 'espn', regle: 'recomparaison', action: 'confirmer', controle: 'espn', observation: 'trouvee' }));
  assert.equal(conf.confirmer, true);
  assert.deepEqual([s2.entree('365:1').verdict, s2.entree('365:1').controle], ['espn', 'espn']);
  // Une recomparaison muette garde l'alerte d'un divergent.
  s2.noterDecision('365:1', D({ verdict: 'divergent', motif: 'espn-non-finie', regle: 'recomparaison', alerte: alerte('espn-non-finie') }));
  s2.noterDecision('365:1', D({ verdict: 'divergent', motif: 'espn-non-finie', regle: 'recomparaison', alerte: null }));
  assert.equal(s2.valeurAlerte().count, 1);
  // Un report : calendrier « postponed », pas un candidat.
  s2.voir('365:2', infos(2));
  assert.equal(s2.noterDecision('365:2', D({ regle: 'S1', calendrier: 'postponed' })).calendrier, 'postponed');
  assert.ok(!s2.candidats().some((c) => c.source_ref === '365:2'));
});

test('passes : une même passe notée deux fois compte 1 (rouge : 2) ; un essai non fait faute de budget ne compte pas (rouge : compté)', () => {
  const r = ouvrir();
  r.voir('365:10', infos(10));
  const d1 = D({ verdict: 'en-attente', motif: 'attente-espn', observation: 'absente', apres: { passesSansConfirmation: 1, passesNonFinie: 0, lectures365: 0 }, dernierePasse: PASSE });
  r.noterDecision('365:10', d1);
  r.noterDecision('365:10', d1);
  // La porte, rappelée avec une copie périmée de l'entrée, compterait encore : refusé.
  r.noterDecision('365:10', D({ ...d1, apres: { passesSansConfirmation: 2, passesNonFinie: 0, lectures365: 0 } }));
  assert.equal(r.entree('365:10').espn.passesSansConfirmation, 1);
  // Budget : ESPN pas lu ; même une décision qui prétendrait compter est refusée.
  r.voir('365:11', infos(11));
  r.noterDecision('365:11', D({ verdict: 'en-attente', motif: 'attente-espn', observation: 'non-lu', espn: { etat: 'budget' }, apres: { passesSansConfirmation: 1, passesNonFinie: 0, lectures365: 0 }, dernierePasse: PASSE }));
  assert.equal(r.entree('365:11').espn.passesSansConfirmation, 0);
  assert.equal(r.entree('365:11').espn.dernierEssaiLe, null, 'pas un essai ESPN');
  // P4 et les lectures 365Scores, de même.
  r.voir('365:12', infos(12));
  r.noterDecision('365:12', D({ verdict: 'a-lire', regle: 'S1', apres: { passesSansConfirmation: 0, passesNonFinie: 0, lectures365: 1 }, dernierePasse: PASSE }));
  r.noterDecision('365:12', D({ verdict: 'a-lire', regle: 'S1', apres: { passesSansConfirmation: 0, passesNonFinie: 0, lectures365: 2 }, dernierePasse: PASSE }));
  assert.equal(r.entree('365:12').lectures365, 1);
  assert.equal(r.entree('365:12').dernierePasse, PASSE);
});

test('fichier illisible : aucune écriture de toute la passe (rouge : un état vide écrit par-dessus)', () => {
  for (const contenu of ['{"version":1,"rencontres":{"365:1":', '[]', '{"version":2,"rencontres":{}}']) {
    const chemin = fichier('illisible');
    fs.writeFileSync(chemin, contenu);
    const avant = sha1(chemin);
    let appels = 0;
    const r = ouvrir({ chemin, ecrireJson: (...a) => { appels += 1; return writeJsonAtomic(...a); } });
    assert.equal(r.disponible, false, contenu);
    assert.ok(r.raison && r.raison.length > 0);
    r.voir('365:1', infos(1));
    assert.deepEqual(r.noterIntention('365:1').permis, false);
    for (let i = 0; i < 12; i++) r.finDeMatchTraite();
    assert.equal(r.poserRepere('completudeLe'), false);
    assert.equal(r.compteDeNuit().fait, false);
    r.purger();
    const fin = r.cloturer();
    assert.equal(fin.ecrit, false);
    assert.equal(appels, 0);
    assert.equal(sha1(chemin), avant, 'fichier intact');
  }
});

test('tranches : intention avant l’écriture 1, une écriture tous les 10 matchs, le finally sur une exception (rouge : l’entrée perdue)', () => {
  const chemin = fichier('tranches');
  const ecrits = [];
  let panne = false;
  const ecrireJson = (f, data) => {
    if (panne) throw new Error('EPERM simulé');
    ecrits.push(JSON.parse(JSON.stringify(data)));
    return writeJsonAtomic(f, data);
  };
  const r = ouvrir({ chemin, ecrireJson });
  r.voir('365:100', infos(100));
  assert.equal(r.noterIntention('365:100').ecrit, true);
  assert.ok(JSON.parse(fs.readFileSync(chemin, 'utf8')).rencontres['365:100'].ecrit.enCours, 'intention sur le disque avant l’écriture 1');
  r.noterEcriture('365:100', 'magasin');
  const avant = ecrits.length;
  for (let i = 1; i <= 25; i++) {
    r.voir(`365:${100 + i}`, infos(100 + i));
    r.finDeMatchTraite();
  }
  assert.equal(ecrits.length - avant, 2, 'aux 10e et 20e');
  // Une écriture qui échoue est dite ; l'état reste en mémoire pour la suivante.
  panne = true;
  const rate = r.enregistrer();
  assert.equal(rate.ecrit, false);
  assert.match(rate.erreur, /EPERM/);
  panne = false;
  assert.throws(() => {
    try {
      r.voir('365:999', infos(999));
      throw new Error('panne au milieu de l’étape');
    } finally {
      r.cloturer();
    }
  }, /panne au milieu/);
  const disque = JSON.parse(fs.readFileSync(chemin, 'utf8'));
  assert.ok(disque.rencontres['365:999'], 'l’entrée vue après la dernière tranche est sur le disque');
  assert.equal(disque.rencontres['365:125'].verdict, 'a-lire');
  assert.equal(r.bilan().echecsEcriture, 1);
});

test('purge : un final de 31 jours part ; en-attente et divergent jamais ; une entrée encore dans l’alerte reste (rouge : un divergent purgé)', () => {
  const h = horloge('2026-11-01T12:00:00Z');
  const r = ouvrir({ maintenant: h, liensDe: (e) => (e.gameId === 5 ? { paris: ['pari-5'], pronostics: [] } : { paris: [], pronostics: [] }) });
  const poser = (id, verdict, motif, al = null, ecrit = true) => {
    r.voir(`365:${id}`, infos(id));
    r.noterDecision(`365:${id}`, D({ verdict, motif, alerte: al }));
    if (ecrit) for (const q of ['magasin', 'resultats', 'calendrier']) r.noterEcriture(`365:${id}`, q);
  };
  poser(1, 'espn', null);
  poser(2, 'non-controle', null, null, false);
  poser(3, 'en-attente', 'incoherent', alerte('incoherent'), false);
  poser(4, 'divergent', 'score-different', alerte('divergent'));
  poser(5, 'refuse', 'annule', alerte('annule', true, 'pari-ou-pronostic'), false);
  poser(6, 'refuse', 'abandonne', alerte('abandonne', true, 'pari-ou-pronostic'), false);
  h.regler('2026-11-20T12:00:00Z');
  poser(7, 'espn', null);
  h.regler('2026-11-01T12:00:00Z');
  poser(8, 'divergent', 'fin-differente', null); // sans ligne d'alerte : seule sa sorte le garde
  poser(9, 'en-attente', 'attente-espn', null, false);
  h.regler('2026-12-02T12:00:01Z'); // 31 jours après le 01/11
  const b = r.purger();
  const restent = Object.keys(r.etat.rencontres).sort();
  assert.deepEqual(restent, ['365:2', '365:3', '365:4', '365:5', '365:7', '365:8', '365:9']);
  assert.deepEqual([b.purgees, b.gardeesAlerte, b.gardeesEcritureManquante], [2, 1, 1]);
});

test('compte de nuit : une fois par jour de Paris, borne à 23:00Z (rouge : deux comptes le même jour) ; un alias ESPN manquant donne controle-en-baisse (rouge : le compte ne baisse pas)', () => {
  const chemin = fichier('nuit');
  const h = horloge('2026-12-03T23:30:00Z'); // Paris : 04/12 00:30
  const sansControle = COMPETITIONS_365.find((c) => c.controleEspn === false).league;
  let r = ouvrir({ chemin, maintenant: h, passe: h().toISOString() });
  let id = 0;
  const poser = (league, verdict, date, n) => {
    for (let i = 0; i < n; i++) {
      const ref = `365:${++id}`;
      r.voir(ref, infos(id, { league, date }));
      r.noterDecision(ref, D({ verdict }));
    }
  };
  poser('League 2', 'non-controle', '2026-12-01', 6); // alias ESPN manquant : tout en non contrôlé
  poser('League 1', 'espn', '2026-11-28', 5);
  poser('League 1', 'refuse', '2026-11-28', 3);
  poser('EPL', 'non-controle', '2026-12-02', 4); // moins de 5 matchs
  poser(sansControle, 'non-controle', '2026-12-02', 6); // compétition sans contrôle
  poser('Championship', 'non-controle', '2026-11-26', 6); // J−8 : hors des 7 jours
  poser('Championship', 'espn', '2026-12-04', 6); // le jour même : hors
  const c1 = r.compteDeNuit();
  assert.equal(c1.fait, true);
  assert.equal(c1.le, '2026-12-04');
  assert.deepEqual(c1.parCompetition['League 1'], { espn: 5, 'non-controle': 0, divergent: 0, 'en-attente': 0, refuse: 3, taux: 1 });
  assert.equal(c1.parCompetition.Championship, undefined);
  assert.deepEqual(c1.lignes.map((l) => l.league), ['League 2']);
  const v = r.valeurAlerte();
  assert.equal(v.parSorte['controle-en-baisse'], 1);
  assert.equal(v.samples[0].texte, 'Contrôle ESPN en baisse en League 2 : 0 % sur 7 jours.');
  r.cloturer();
  for (const [quand, attendu] of [['2026-12-04T08:00:00Z', false], ['2026-12-04T22:59:59Z', false], ['2026-12-04T23:00:00Z', true]]) {
    h.regler(quand);
    r = ouvrir({ chemin, maintenant: h, passe: quand });
    assert.equal(r.compteDeNuit().fait, attendu, quand);
    r.cloturer();
  }
  assert.equal(JSON.parse(fs.readFileSync(chemin, 'utf8')).compteDeNuit.le, '2026-12-05');
});

test('alerte : un pari de Pierre en 15e ligne est dans `paris` (rouge : invisible) ; rien à montrer → null', () => {
  const h = horloge('2026-12-01T10:00:00Z');
  const r = ouvrir({ maintenant: h, liensDe: (e) => (e.gameId === 1 ? { paris: [{ id: 'b1' }], pronostics: [] } : { paris: [], pronostics: [] }) });
  assert.equal(r.valeurAlerte(), null);
  for (let id = 1; id <= 15; id++) {
    r.voir(`365:${id}`, infos(id, { dom: `Dom${id}` }));
    r.noterDecision(`365:${id}`, D({ verdict: 'en-attente', motif: 'incoherent', alerte: alerte('incoherent') }));
    h.avancer(60_000);
  }
  const v = r.valeurAlerte();
  assert.equal(v.count, 15);
  assert.deepEqual(v.paris.map((l) => l.source_ref), ['365:1']);
  assert.deepEqual(v.paris[0].pari, [{ id: 'b1' }]);
  assert.equal(v.samples.length, 10);
  assert.equal(v.samples[0].source_ref, '365:15', 'les plus récentes d’abord');
  assert.equal(v.autres, 4);
  assert.deepEqual(v.parSorte, { incoherent: 15 });
  assert.equal(v.updatedAt, h().toISOString());
  assert.equal(libelleMatch(infos(1, { date: '2026-12-05' })), 'Reading – Wycombe du 05/12');
});

test('textes : chaque sorte de D.7 et D.9 a son texte, à la lettre (rouge : une sorte sans texte)', () => {
  const m = MATCH;
  const attendus = {
    'espn-muet': [{}, 'ESPN illisible depuis 2 actualisations : les résultats passent en « non contrôlé ».'],
    'feuilles-muettes': [{ passes: 3 }, 'Feuilles de match de 365Scores illisibles depuis 3 actualisations : aucun résultat de 365Scores n’est écrit.'],
    incoherent: [{ match: m }, `Fin incohérente chez 365Scores : ${m}. Rien n'est écrit ; à trancher dans corrections-365.json.`],
    'prolongation-en-championnat': [{ match: m }, `Prolongation annoncée en championnat, sans ESPN : ${m}.`],
    'au-dela-90-sans-espn': [{ match: m, motif: 'au-dela-90-sans-espn' }, `Prolongation sans contrôle possible (compétition hors ESPN) : ${m}.`],
    'statut-inconnu': [{ match: m, statut365: 'Suspended' }, `Statut inconnu chez 365Scores depuis 24 h : ${m} (« Suspended »).`],
    attribue: [{ match: m }, `Match attribué sur tapis vert : ${m}. Non compté au classement calculé (§ 4.6).`],
    annule: [{ match: m }, `Match annulé, visé par un pari : ${m}.`],
    abandonne: [{ match: m }, `Match arrêté, visé par un pari : ${m}.`],
    'espn-non-finie': [{ match: m }, `ESPN donne ${m} non terminé ; 365Scores, fini.`],
    'fin-espn-non-reconnue': [{ match: m, statutEspn: 'STATUS_FINAL_OT' }, `Fin ESPN non reconnue (STATUS_FINAL_OT) : ${m}.`],
    divergent: [{ match: m, motif: 'score-different', versions: { s365: { score: [2, 0] }, espn: { score: [1, 0] } } }, `365Scores 2-0 ; ESPN 1-0 : ${m}.`],
    'sens-inverse': [{ match: m }, `Clubs en sens inverse chez ESPN ou au magasin : ${m}.`],
    'hors-perimetre': [{ club: 'Oxford City', competition: 'FA Cup - England' }, 'Club inconnu (« Oxford City ») en FA Cup - England, avec un pari ou un pronostic ce jour-là.'],
    'competition-inconnue': [{ id: 999, n: 3 }, 'Compétition inconnue chez 365Scores (999) : 3 matchs non lus.'],
    'desaccord-magasin': [{ match: m, magasin: [1, 0], s365: [2, 0] }, `Le magasin dit 1-0, 365Scores 2-0 : ${m}.`],
    'collision-de-cle': [{ match: m }, `Clé déjà prise dans une autre compétition : ${m}.`],
    'desaccord-trou': [{ match: m, fotmob: [1, 0], s365: [2, 0] }, `Désaccord avec le résultat FotMob du trou : FotMob 1-0, 365Scores 2-0 (${m}).`],
    'ecriture-refusee': [{ match: m, origine: 'source-ref-autre-date', raison: 'rangée déjà au 01/12' }, `Résultat de 365Scores non enregistré (source-ref-autre-date : rangée déjà au 01/12) : ${m}. Rien n'est écrit ; réglez les paris liés à la main.`],
    'trou-prolongation': [{ match: m }, `Match du trou allé au-delà de 90 min : paris réglés d'abord sur le score final, revus sur le score à la 90e si le déroulé 365Scores le donne ; à vérifier : ${m}`],
    'absente-avant-365': [{ s365: [2, 1], verdictEspn: 'espn' }, "Match d'avant le 30/11 absent du magasin : 365Scores 2-1, ESPN espn. Rien n'est écrit."],
    'absente-chez-365': [{ match: m }, `Rencontre du calendrier introuvable chez 365Scores : ${m}.`],
    'phase-inconnue': [{ competition: 'Copa del Rey - Spain' }, 'Phase inconnue chez 365Scores : clé par défaut pour Copa del Rey - Spain.'],
    'controle-en-baisse': [{ competition: 'League 2', taux: 0.72 }, 'Contrôle ESPN en baisse en League 2 : 72 % sur 7 jours.'],
    'correction-a-revoir': [{ match: m }, `Correction enregistrée pour ${m} : des paris ou pronostics déjà réglés sur ce match sont à revoir.`]
  };
  const NBSP = [String.fromCharCode(0xa0), String.fromCharCode(0x202f)];
  for (const [sorte, [donnees, texte]] of Object.entries(attendus)) {
    const t = texteAlerte(sorte, donnees);
    assert.equal(t, texte, sorte);
    assert.ok(!NBSP.some((c) => t.includes(c)), `${sorte} : aucune espace insécable`);
  }
  // Les variantes de D.9.
  assert.equal(texteAlerte('au-dela-90-sans-espn', { match: m, motif: 'au-dela-90-non-controle' }), `Prolongation non confirmée par ESPN : ${m}.`);
  assert.equal(texteAlerte('divergent', { match: m, motif: 'fin-differente', versions: { s365: { score: [2, 0], fin: 'afterextra' }, espn: { score: [1, 0], fin: null } } }), `365Scores 2-0 (prolongation) ; ESPN 1-0 (fin normale) : ${m}.`);
  assert.equal(texteAlerte('desaccord-magasin', { match: m, variante: 'fin-inconnue' }), `Fin inconnue au magasin, prolongation chez 365Scores : ${m}.`);
  assert.deepEqual([...SORTES_AVEC_TEXTE].sort(), Object.keys(attendus).sort(), 'ni sorte sans texte, ni texte sans essai');
  assert.throws(() => texteAlerte('source365', {}), /sorte inconnue/, 'source365 est au lot C-6');
});

test('corrections : ligne fausse refusée sans exception ; écarter → ecarte, hors de l’alerte ; une ligne appliquée une seule fois (rouge : réappliquée) ; fichier jamais écrit', () => {
  const chemin = fichier('retenus');
  const cheminCorrections = fichier('corrections');
  const h = horloge('2026-12-05T20:00:00Z');
  const ecritsVers = [];
  const ecrireJson = (f, d) => { ecritsVers.push(f); return writeJsonAtomic(f, d); };
  let r = ouvrir({ chemin, cheminCorrections, maintenant: h, passe: h().toISOString(), ecrireJson });
  r.voir('365:1', infos(1));
  r.noterLecture365('365:1', { fin: { etat: 'fini', reason: null, scoreFinal: [2, 1], coherent: true, motifs: [] } });
  r.noterDecision('365:1', D({ verdict: 'non-controle', action: 'ecrire', controle: 'non-controle' }));
  for (const q of ['magasin', 'resultats', 'calendrier']) r.noterEcriture('365:1', q, { resultId: 'web-1' });
  r.voir('365:2', infos(2));
  r.noterDecision('365:2', D({ verdict: 'divergent', motif: 'score-different', alerte: alerte('divergent'), versions: { s365: { score: [2, 0], fin: null }, espn: { score: [1, 0], fin: null } } }));
  r.voir('365:3', infos(3));
  r.noterDecision('365:3', D({ verdict: 'deja-connue', motif: null }));
  r.cloturer();
  const lignes = [
    { source_ref: '365:1', score: [1, 1], fin: 'afterpenalties', attribue: false, par: 'Pierre', le: '2026-12-05T20:10:00Z', motif: 'ESPN a raison' },
    { source_ref: '365:2', geste: 'ecarter', par: 'Pierre', le: '2026-12-05T20:11:00Z', motif: 'vu' },
    42,
    { source_ref: '365:404', score: [1, 0], fin: null, par: 'Pierre', le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:1', score: [1], fin: null, par: 'Pierre', le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:1', score: [1, 0], fin: 'aet', par: 'Pierre', le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:1', score: [1, 0], par: 'Pierre', le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:1', score: [1, 0], fin: null, le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:1', score: [1, 0], fin: null, par: 'Pierre', le: 'hier' },
    { source_ref: '365:2', geste: 'supprimer', par: 'Pierre', le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:1', score: [1, 0], fin: null, attribue: 'oui', par: 'Pierre', le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:3', score: [1, 0], fin: null, par: 'Pierre', le: '2026-12-05T20:00:00Z' },
    { source_ref: '365:1', score: [-1, 0], fin: null, par: 'Pierre', le: '2026-12-05T20:00:00Z' }
  ];
  fs.writeFileSync(cheminCorrections, JSON.stringify(lignes));
  const avant = sha1(cheminCorrections);
  h.regler('2026-12-05T21:00:00Z');
  r = ouvrir({ chemin, cheminCorrections, maintenant: h, passe: h().toISOString(), ecrireJson, liensDe: (e) => (e.gameId === 1 ? { paris: ['b'], pronostics: [] } : { paris: [], pronostics: [] }) });
  const b = r.appliquerCorrections();
  assert.equal(b.refusees.length, 11);
  assert.ok(b.refusees.every((x) => typeof x.raison === 'string' && x.raison.length > 0));
  assert.deepEqual(b.aEcrire, [{ source_ref: '365:1', score: [1, 1], fin: 'afterpenalties', attribue: false, correctsScore: true, controle: 'corrige', reglementsARevoir: true }]);
  assert.deepEqual(b.ecartees, ['365:2']);
  assert.deepEqual([r.entree('365:1').verdict, r.entree('365:1').controle, r.entree('365:1').ecrit.magasinLe], ['corrige', 'corrige', null]);
  assert.equal(r.entree('365:2').verdict, 'ecarte');
  const v = r.valeurAlerte();
  assert.deepEqual(v.parSorte, { 'correction-a-revoir': 1 }, 'le divergent écarté est hors de l’alerte');
  assert.equal(v.paris[0].texte, `Correction enregistrée pour ${MATCH} : des paris ou pronostics déjà réglés sur ce match sont à revoir.`);
  r.cloturer();
  // Passe suivante : rien n'est réappliqué ; une ligne plus récente remplace.
  h.regler('2026-12-06T00:00:00Z');
  r = ouvrir({ chemin, cheminCorrections, maintenant: h, passe: h().toISOString(), ecrireJson });
  const b2 = r.appliquerCorrections();
  assert.deepEqual([b2.aEcrire.length, b2.ecartees.length, b2.dejaAppliquees], [0, 0, 2]);
  fs.writeFileSync(cheminCorrections, JSON.stringify([...lignes, { source_ref: '365:1', geste: 'ecarter', par: 'Pierre', le: '2026-12-05T23:00:00Z' }]));
  const avant2 = sha1(cheminCorrections);
  const b3 = r.appliquerCorrections();
  assert.deepEqual([b3.ecartees, r.entree('365:1').verdict, r.valeurAlerte()], [['365:1'], 'ecarte', null]);
  r.cloturer();
  assert.equal(sha1(cheminCorrections), avant2, 'corrections-365.json jamais écrit');
  assert.notEqual(avant, avant2);
  assert.ok(ecritsVers.every((f) => f === chemin));
});

test('candidats, horizon d’un « en attente », relecture J−2 à J−7 et repères du jour de Paris', () => {
  const h = horloge('2026-12-01T20:00:00Z');
  const r = ouvrir({ maintenant: h });
  r.voir('365:1', infos(1, { date: '2026-12-01' }));
  r.noterDecision('365:1', D({ verdict: 'en-attente', motif: 'incoherent', alerte: alerte('incoherent') }));
  r.voir('365:2', infos(2, { date: '2026-12-01' }));
  r.voir('365:3', infos(3, { date: '2026-12-01', domInconnu: true }));
  r.noterDecision('365:3', D({ verdict: 'refuse', motif: 'hors-perimetre', alerte: alerte('hors-perimetre', true, 'pari-ou-pronostic') }));
  r.voir('365:4', infos(4, { date: '2026-11-28' }));
  r.noterDecision('365:4', D({ verdict: 'non-controle', action: 'ecrire', controle: 'non-controle' }));
  for (const q of ['magasin', 'resultats', 'calendrier']) r.noterEcriture('365:4', q);
  r.voir('365:5', infos(5, { date: '2026-12-01' }));
  r.noterDecision('365:5', D({ verdict: 'espn', action: 'ecrire', controle: 'espn' }));
  r.noterEcriture('365:5', 'magasin');
  const par = (l) => Object.fromEntries(l.map((c) => [c.source_ref, c]));
  let c = par(r.candidats());
  assert.equal(c['365:1'].espn, true);
  assert.equal(c['365:2'].pourquoi, 'a-lire');
  assert.equal(c['365:3'], undefined, 'hors périmètre : déjà essayé aujourd’hui');
  assert.deepEqual([c['365:4'].pourquoi, c['365:4'].relecturePayee], ['non-controle', true]);
  assert.equal(c['365:5'].pourquoi, 'ecriture-manquante');
  r.poserRepere('relectureEspnLe');
  assert.equal(r.repereDuJour('relectureEspnLe'), true);
  assert.equal(par(r.candidats())['365:4'].relecturePayee, false);
  // Après 24 h : une fois par jour (ESPN déjà essayé aujourd'hui → non) ; après J+7 : plus du tout.
  h.regler('2026-12-03T09:00:00Z');
  r.noterDecision('365:1', D({ verdict: 'en-attente', motif: 'incoherent', alerte: alerte('incoherent'), espn: { etat: 'lu', jourNY: '2026-12-01' } }));
  c = par(r.candidats());
  assert.equal(c['365:1'].espn, false);
  assert.equal(c['365:3'].pourquoi, 'hors-perimetre');
  assert.equal(r.repereDuJour('relectureEspnLe'), false, 'nouveau jour de Paris');
  h.regler('2026-12-09T09:00:00Z');
  c = par(r.candidats());
  assert.equal(c['365:1'], undefined);
  assert.equal(r.bilan().enAttenteHorsHorizon, 1);
  h.regler('2026-12-20T09:00:00Z');
  assert.equal(par(r.candidats())['365:3'], undefined, 'hors périmètre : 14 jours');
  // Les repères de calendrier365.js (lot C-2) : fusionnés, relectureEspnLe gardé, echecsLointains à son format.
  r.poserRepere('relectureEspnLe');
  assert.equal(r.poserReperes({ fenetreLointaineLe: '2026-12-20', echecsLointains: { '2027-01-10': { le: '2026-12-20', essais: 2 } } }), true);
  assert.deepEqual(r.reperes(), { fenetreLointaineLe: '2026-12-20', completudeLe: null, relectureEspnLe: '2026-12-20', echecsLointains: { '2027-01-10': { le: '2026-12-20', essais: 2 } } });
  assert.equal(r.repereDuJour('fenetreLointaineLe'), true);
  assert.equal(jourParis('2026-12-03T22:59:59Z'), '2026-12-03');
  assert.equal(jourParis('2026-12-03T23:00:00Z'), '2026-12-04');
});

test('purge d’une entrée reportée : 31 jours après reporteLe, pas 29, jamais si elle est encore dans l’alerte (rouges : reportée gardée ; purgée malgré l’alerte ; alerte effacée par le report)', () => {
  const h = horloge('2026-11-01T12:00:00Z');
  const r = ouvrir({ maintenant: h });
  const reporter = (id, avecAlerte = false) => {
    r.voir(`365:${id}`, infos(id));
    if (avecAlerte) r.noterDecision(`365:${id}`, D({ verdict: 'en-attente', motif: 'incoherent', alerte: alerte('incoherent') }));
    r.noterDecision(`365:${id}`, D({ regle: 'S1', calendrier: 'postponed' }));
  };
  reporter(1);
  reporter(3, true);
  h.regler('2026-11-03T12:00:00Z');
  reporter(2);
  h.regler('2026-12-02T12:00:01Z'); // 365:1 : 31 jours ; 365:2 : 29 jours ; 365:3 : 31 jours, dans l'alerte
  assert.equal(r.valeurAlerte().count, 1, 'le report garde l’alerte d’avant');
  const b = r.purger();
  assert.deepEqual(Object.keys(r.etat.rencontres).sort(), ['365:2', '365:3']);
  assert.deepEqual([b.purgees, b.dontReportees, b.gardeesAlerte], [1, 1, 1]);
});

test('corrections : réglements à revoir dès que le score, le type de fin ou attribue change sur une entrée déjà écrite (rouge : score seul, sans drapeau)', () => {
  const chemin = fichier('revoir');
  const cheminCorrections = fichier('corrections-revoir');
  const h = horloge('2026-12-05T20:00:00Z');
  let r = ouvrir({ chemin, cheminCorrections, maintenant: h, passe: h().toISOString() });
  const poser = (id, ecrite) => {
    r.voir(`365:${id}`, infos(id));
    r.noterLecture365(`365:${id}`, { fin: { etat: 'fini', reason: null, scoreFinal: { home: 2, away: 1 }, coherent: true, motifs: [] } });
    r.noterDecision(`365:${id}`, D(ecrite ? { verdict: 'non-controle', action: 'ecrire', controle: 'non-controle' } : { verdict: 'en-attente', motif: 'attente-espn' }));
    if (ecrite) for (const q of ['magasin', 'resultats', 'calendrier']) r.noterEcriture(`365:${id}`, q);
  };
  poser(1, true);
  poser(2, true);
  poser(3, true);
  poser(4, false);
  poser(5, true);
  r.cloturer();
  const L = (ref, o) => ({ source_ref: ref, par: 'Pierre', le: '2026-12-05T20:30:00Z', ...o });
  fs.writeFileSync(cheminCorrections, JSON.stringify([
    L('365:1', { score: [1, 0], fin: null }), // le score seul
    L('365:2', { score: [2, 1], fin: null, attribue: true }), // attribue seul
    L('365:3', { score: [2, 1], fin: null, attribue: false }), // rien ne change
    L('365:4', { score: [0, 0], fin: null }), // jamais écrite
    L('365:5', { score: [2, 1], fin: 'afterextra' }) // le type de fin seul
  ]));
  h.regler('2026-12-05T21:00:00Z');
  r = ouvrir({ chemin, cheminCorrections, maintenant: h, passe: h().toISOString() });
  const b = r.appliquerCorrections();
  assert.deepEqual(Object.fromEntries(b.aEcrire.map((x) => [x.source_ref, x.reglementsARevoir])), { '365:1': true, '365:2': true, '365:3': false, '365:4': false, '365:5': true });
  assert.deepEqual(r.valeurAlerte().parSorte, { 'correction-a-revoir': 3 });
});

// Lot C-6 (03/12/2026, consigne point 8) : un club hors de la table a `nom` null, son nom 365Scores est dans `nom365`
// (I1 relancé le 03/12 : 16 entrées « hors-perimetre », dont Bandırmaspor – Ankaraspor et Manisa FK – Sebat Genclikspor).
// Rouge connu : « ? – … » dans le match et « Club inconnu (« … ») » dans le texte.
test('hors-perimetre : club hors de la table (nom null, nom365) → son nom 365Scores dans le match et dans le texte (rouge : « ? » et « … »)', () => {
  const r = ouvrir({ liensDe: () => ({ paris: [], pronostics: ['p1'] }) });
  const e = infos(8, { league: 'Turkish Cup' });
  r.voir('365:8', { ...e, home: { id365: 11, teamId: null, nom: null, nom365: 'Bandırmaspor' }, away: { id365: 12, teamId: null, nom: null, nom365: 'Ankaraspor' } });
  r.noterDecision('365:8', D({ verdict: 'refuse', motif: 'hors-perimetre', alerte: alerte('hors-perimetre', true, 'pari-ou-pronostic') }));
  const s = r.valeurAlerte().samples[0];
  assert.equal(s.match, 'Bandırmaspor – Ankaraspor du 02/12');
  assert.equal(s.texte, 'Club inconnu (« Bandırmaspor ») en Turkish Cup, avec un pari ou un pronostic ce jour-là.');
  // L'extérieur seul hors de la table : c'est lui qui est nommé.
  const r2 = ouvrir({ liensDe: () => ({ paris: [], pronostics: ['p1'] }) });
  r2.voir('365:9', { ...infos(9, { league: 'Turkish Cup' }), home: { id365: 13, teamId: 'fotmob-13', nom: 'Manisa FK' }, away: { id365: 14, teamId: null, nom: null, nom365: 'Sebat Genclikspor' } });
  r2.noterDecision('365:9', D({ verdict: 'refuse', motif: 'hors-perimetre', alerte: alerte('hors-perimetre', true, 'pari-ou-pronostic') }));
  assert.deepEqual([r2.valeurAlerte().samples[0].match, r2.valeurAlerte().samples[0].texte], ['Manisa FK – Sebat Genclikspor du 02/12', 'Club inconnu (« Sebat Genclikspor ») en Turkish Cup, avec un pari ou un pronostic ce jour-là.']);
  // Le nom de la table passe toujours avant ; « ? » seulement si les deux manquent.
  assert.equal(libelleMatch({ date: '2026-12-02', home: { nom: 'Reading', nom365: 'Reading FC' }, away: { nom: null } }), 'Reading – ? du 02/12');
});
