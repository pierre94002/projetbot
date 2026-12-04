/**
 * porteEspn.test.mjs — le lot C-3 du branchement 365Scores (03/12/2026) : la porte ESPN, comme F.1.
 * La porte est pure : aucun réseau, aucune base, aucun fichier écrit. Les réponses ESPN sont celles du relevé du 03/12
 * (server/data/fixtures/espn/porte/, voir son README) ; les feuilles et les rangées 365Scores y sont recopiées des relevés
 * du scratchpad (donnees/fins, donnees/m0, donnees/m0e, donnees/365-resultats).
 *
 * Ce qui est FABRIQUÉ, et dit à chaque fois :
 *  - la fin S1 cohérente des rangées de liste « After ET » : une rangée seule est « incohérente » pour S1 (aucun
 *    déroulé) ; on donne à la porte la fin que rendrait la feuille du match, d'après le score de la rangée ;
 *  - une fin cohérente pour Vicenza – Catania (sa vraie feuille est incohérente : score publié 4-5, séance comprise) ;
 *  - les clubs absents de clubs365 : numéros FotMob du magasin (relevé du 03/12), Valmiera par l'annuaire des alias, et
 *    un numéro fictif pour Rochefort (Belgique), dont seule la fin S1 compte ;
 *  - les événements ESPN modifiés (autre compétition, autre jour, autre statut, clone, autre séance, autre adversaire).
 *
 *   F   les réponses enregistrées sont celles de l'index (sha1).
 *   T1  les témoins nommés et les 7 « afterextra » : chacun son verdict D.9 ; une rangée de liste seule n'est jamais écrite.
 *   T2  la règle Northampton (P2) : en attente, l'alerte à la 2e passe, jamais écrit sans ESPN.
 *   T3  les 4 feuilles « fin incohérente » de M-0 : en attente, motif `incoherent`.
 *   T4  les tirs au but ne sont jamais comparés (Holstein Kiel – Hoffenheim, 1-1, tirs au but 4-3).
 *   T5  l'appariement : même compétition (qualifications comprises), même jour de New York, la ligne nommée de Vicenza.
 *   T6  la fin ESPN statut par statut (G.5) ; P4 (pas finie, alerte à la 4e passe) ; P4b ; P5 (autre fin).
 *   T7  P1 (sans contrôle ESPN) et P3 (deux passes sans confirmation ; le budget ne compte pas).
 *   T8  l'ambigu, le sens inverse (deux clubs, un club), le piège d'Oxford.
 *   T9  la recomparaison d'une entrée écrite ; J−1 et J+1 ; deux clubs seulement ; rien n'est compté.
 *   T10 le tri par S1, les gestes de Pierre, l'identité refusée, les entrées mal formées.
 *   T11 la pureté (entrées gelées, aucun import interdit) ; le jour de New York = jourEspn d'espnOdds.js.
 *   T12 la couverture : les compétitions contrôlées dont aucun témoin n'est apparié.
 * Après les réponses de l'orchestrateur (03/12) :
 *   T13 les coupes nationales : en P2, toujours `au-dela-90-non-controle` ; la liste est complète (question 1).
 *   T14 notre club contre un autre club connu d'ESPN le même jour : « ambigu », compté à part (question 4).
 *   T15 une liste ESPN peut-être coupée : un match absent y est « non lu », jamais « absente » (question 3).
 * Rouges connus (versions fausses chargées en mémoire, rien n'est écrit) : « Northampton » écrit sans ESPN (T2) ; une
 * feuille M-0 incohérente écrite (T3) ; un événement d'une autre compétition pris pour le match (T5) ; les tirs au but
 * comptés ou comparés (T4) ; un autre jour pris (T5) ; le piège d'Oxford (T8) ; une compétition jamais appariée (T12) ;
 * VPV qui reçoit `prolongation-en-championnat` (T13) ; un autre adversaire pris pour une absence (T14) ; une absence
 * comptée dans une liste peut-être coupée (T15).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as porte from '../src/data/sources365/porteEspn.js';
import { lireEvenementEspn } from '../src/data/sources365/lectureEspn.js';
import { finDeMatch365 } from '../src/data/sources365/finsDeMatch.js';
import { meta365 } from '../src/data/sources365/meta365.js';
import { clubDe365 } from '../src/data/sources365/clubs365.js';
import { clubEspn } from '../src/data/sources365/clubsEspn.js';
import { COMPETITIONS_365, competitionDe365, competitionDeLigueEspn } from '../src/data/sources365/competitions365.js';
import { teamNamesLikelyMatch } from '../src/utils/teamNameMatch.js';
import { countsForTable } from '../src/data/db/matchStatsRead.js';
import { __testing as cotesEspn } from '../src/data/providers/espnOdds.js';

const { porteEspn, apparierEspn, finEspn, jourNewYork, triParS1, scoreDe, SORTES_D_ALERTE, FINS_ESPN, PASSES_NON_FINIE_MAX, LECTURES_365_MAX, COUPES_NATIONALES } = porte;

globalThis.fetch = () => {
  throw new Error('réseau interdit dans porteEspn.test.mjs');
};

const MODULE = new URL('../src/data/sources365/porteEspn.js', import.meta.url);
const SOURCE = fs.readFileSync(MODULE, 'utf8');
const PORTE = new URL('../data/fixtures/espn/porte/', import.meta.url);
const lireJson = (chemin) => JSON.parse(fs.readFileSync(new URL(chemin, PORTE), 'utf8'));
const copie = (x) => JSON.parse(JSON.stringify(x));

/** Le tableau ESPN enregistré d'un jour (AAAAMMJJ), lu par l'analyseur de lectureEspn : l'entrée `espn` de la porte. */
const espnDu = (d) => ({ jourNY: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, etat: 'lu', evenements: lireJson(`${d}.json`).events.map(lireEvenementEspn).filter(Boolean) });
function evenementDu(d, id) {
  const ev = espnDu(d).evenements.find((e) => e.id === id);
  assert.ok(ev, `événement ESPN ${id} du ${d}`);
  return ev;
}
const espnAvec = (jourNY, evenements, etat = 'lu', voisins) => ({ jourNY, etat, evenements: copie(evenements), ...(voisins ? { voisins: copie(voisins) } : {}) });

function feuille(id) {
  const j = lireJson(`feuilles-365/${id}.json`);
  return j.game ?? j;
}
const RANGEES = new Map(lireJson('feuilles-365/rangees-apres-prolongation.json').rangees.map((x) => [x.rangee.id, x.rangee]));
RANGEES.set(4864666, lireJson('feuilles-365/rangee-4864666.json').rangee);

/** Les clubs que clubs365 ne traduit pas : numéros FotMob du magasin (03/12), sauf mention. */
const CLUBS_A_LA_MAIN = {
  238: { teamId: 'fotmob-8530', nomFotmob: 'Catania' },
  5999: { teamId: 'fotmob-8554', nomFotmob: 'Cartagena' },
  181: { teamId: 'fotmob-4697', nomFotmob: 'Alcoyano' },
  22186: { teamId: 'fotmob-161758', nomFotmob: 'Navalcarnero' },
  53858: { teamId: 'fotmob-2341130', nomFotmob: 'CD Tarancon' },
  49086: { teamId: 'fotmob-1780635', nomFotmob: 'VPV Purmersteijn' },
  6277: { teamId: 'fotmob-1751', nomFotmob: 'Gemert' },
  11230: { teamId: 'fotmob-197871', nomFotmob: 'Valmiera' }, // l'annuaire des alias (ESPN « Valmiera »)
  25864: { teamId: 'fotmob-900000001', nomFotmob: 'Rochefort' } // FICTIF : absent des tables ; seule la fin S1 compte
};

/** L'identité qu'aura la porte (C-2, plus le coup d'envoi et meta365 que C-5 ajoutera). */
function identiteDe(g) {
  const c = competitionDe365(g.competitionId);
  assert.ok(c, `compétition 365Scores ${g.competitionId}`);
  const club = (x) => {
    const k = clubDe365(x.id) ?? CLUBS_A_LA_MAIN[x.id];
    assert.ok(k, `club 365Scores ${x.id}`);
    return { teamId: k.teamId, nomFotmob: k.nomFotmob };
  };
  const kickoff = new Date(g.startTime).toISOString();
  return { league: c.league, kickoff, jour: kickoff.slice(0, 10), home: club(g.homeCompetitor), away: club(g.awayCompetitor), meta: meta365(g, c.league) };
}

/** FABRIQUÉ : la fin S1 que rendrait la feuille du match, cohérente, d'après le score d'une rangée « After ET ». */
function finDeLaRangee(g) {
  assert.equal(g.statusText, 'After ET');
  return { etat: 'fini', reason: 'afterextra', scoreFinal: { home: g.homeCompetitor.score, away: g.awayCompetitor.score }, scoreA90: null, tirsAuBut: null, buts: [], coherent: true, motifs: [] };
}
/** FABRIQUÉ : Vicenza – Catania, 1-1 puis tirs au but 3-4, comme si la feuille était cohérente. */
const FIN_VICENZA = { etat: 'fini', reason: 'afterpenalties', scoreFinal: { home: 1, away: 1 }, scoreA90: { home: 1, away: 1 }, tirsAuBut: { home: 3, away: 4 }, buts: [], coherent: true, motifs: [] };

const ECRIT_ESPN = (regle, evenement) => ({ verdict: 'espn', motif: null, regle: 'P6', action: 'ecrire', controle: 'espn', observation: 'trouvee', appariement: regle, evenement });
const ATTENTE_P2 = (motif, observation) => ({ verdict: 'en-attente', motif, regle: 'P2', action: 'aucune', controle: null, observation });
const INCOHERENT = { verdict: 'en-attente', motif: 'incoherent', regle: 'S1', action: 'aucune', controle: null };

const TEMOINS = [
  { nom: 'Holstein Kiel – Hoffenheim (1-1, tirs au but 4-3)', jeu: 4847395, source: 'feuille', jour: '20261028', attendu: ECRIT_ESPN('deux-clubs', '401917034') },
  { nom: 'Cartagena – Elche', jeu: 4899387, source: 'feuille', jour: '20261201', attendu: ECRIT_ESPN('un-club', '401936408') },
  { nom: 'Vicenza – Catania (vraie feuille : score publié 4-5, séance comprise)', jeu: 4747439, source: 'feuille', jour: '20260808', attendu: INCOHERENT },
  { nom: 'Vicenza – Catania (fin cohérente FABRIQUÉE ; ligne nommée ESPN 120)', jeu: 4747439, source: 'feuille', fin: FIN_VICENZA, jour: '20260808', attendu: ECRIT_ESPN('un-club', '401881688') },
  // KNVB, tour « 1 » : countsForTable dirait « championnat » ; une coupe nationale reçoit `au-dela-90-non-controle` (T13).
  { nom: 'VPV Purmersteijn – Gemert (aucun des deux clubs connu d’ESPN)', jeu: 4864666, source: 'rangee', jour: '20261029', attendu: ATTENTE_P2('au-dela-90-non-controle', 'absente') },
  { nom: 'Northampton – Newport County', jeu: 4747367, source: 'rangee', jour: '20260905', attendu: { verdict: 'divergent', motif: 'fin-differente', regle: 'P5', action: 'aucune', controle: null, observation: 'trouvee', appariement: 'deux-clubs', evenement: '401881388' } },
  { nom: 'Boca Juniors – Huracán (jour ESPN pas relevé : ESPN en erreur)', jeu: 4710931, source: 'rangee', jour: null, attendu: ATTENTE_P2('au-dela-90-non-controle', 'erreur') },
  { nom: 'Alcoyano – Mallorca', jeu: 4870781, source: 'rangee', jour: '20261118', attendu: ECRIT_ESPN('un-club', '401928505') },
  { nom: 'Navalcarnero – Betis', jeu: 4870808, source: 'rangee', jour: '20261112', attendu: ECRIT_ESPN('un-club', '401928551') },
  { nom: 'Tarancón – Levante', jeu: 4873890, source: 'rangee', jour: '20261112', attendu: ECRIT_ESPN('un-club', '401928527') },
  { nom: 'Gimnasia LP – Newell’s Old Boys', jeu: 4891697, source: 'rangee', jour: '20261123', attendu: ECRIT_ESPN('deux-clubs', '401933756') },
  { nom: 'Boca Juniors – Gimnasia LP (rangée)', jeu: 4901110, source: 'rangee', jour: '20261129', attendu: ECRIT_ESPN('deux-clubs', '401936657') },
  { nom: 'Boca Juniors – Gimnasia LP (vraie feuille)', jeu: 4901110, source: 'feuille', jour: '20261129', attendu: ECRIT_ESPN('deux-clubs', '401936657') },
  { nom: 'M-0 4894137 Valmiera – Tukums (Virsliga)', jeu: 4894137, source: 'feuille', jour: null, attendu: INCOHERENT },
  { nom: 'M-0 4866251 Rochefort – Gent (Coupe de Belgique)', jeu: 4866251, source: 'feuille', jour: null, attendu: INCOHERENT },
  { nom: 'M-0 4781403 Yunnan Yukun – Chongqing (Coupe de Chine)', jeu: 4781403, source: 'feuille', jour: null, attendu: INCOHERENT },
  { nom: 'M-0 4781405 Dalian Yingbo – Shanghai Shenhua (Coupe de Chine)', jeu: 4781405, source: 'feuille', jour: null, attendu: INCOHERENT }
];
const SEPT_AFTEREXTRA = [4710931, 4747367, 4870781, 4870808, 4873890, 4891697, 4901110];
const temoin = (jeu, source) => TEMOINS.find((t) => t.jeu === jeu && (!source || t.source === source));

function entreesDu(t) {
  const g = t.source === 'rangee' ? RANGEES.get(t.jeu) : feuille(t.jeu);
  const identite = identiteDe(g);
  const fin = t.fin ?? (t.source === 'rangee' ? finDeLaRangee(g) : finDeMatch365(g));
  const espn = t.jour ? espnDu(t.jour) : { jourNY: jourNewYork(identite.kickoff), etat: 'erreur', evenements: [] };
  return { identite, fin, espn };
}
function passerLeTemoin(t, fonction = porteEspn, { entree = null, passe = 'P1' } = {}) {
  return fonction({ ...entreesDu(t), entree, passe });
}
const vu = (d, attendu) => Object.fromEntries(Object.keys(attendu).map((k) => [k, k === 'appariement' ? d.appariement?.regle : k === 'evenement' ? d.appariement?.evenementId : d[k]]));
/** L'entrée de resultats-365.json après une passe (ce que C-4 recopiera de la décision). */
const entreeApres = (d, extra = {}) => ({ verdict: d.verdict, motif: d.motif, espn: { passesSansConfirmation: d.apres.passesSansConfirmation, passesNonFinie: d.apres.passesNonFinie }, lectures365: d.apres.lectures365, dernierePasse: d.dernierePasse, ...extra });

// Les versions fausses, en mémoire : une ligne marquée retirée ou remplacée ; les imports relatifs rendus absolus.
function sansLaLigne(source, marque) {
  const lignes = source.split('\n');
  const garde = lignes.filter((l) => !l.includes(marque));
  assert.equal(lignes.length - garde.length, 1, `une seule ligne marquée ${marque}`);
  return garde.join('\n');
}
function remplacerLaLigne(source, marque, par) {
  const lignes = source.split('\n');
  const i = lignes.findIndex((l) => l.includes(marque));
  assert.ok(i >= 0 && lignes.findLastIndex((l) => l.includes(marque)) === i, `une seule ligne marquée ${marque}`);
  lignes[i] = par;
  return lignes.join('\n');
}
function mutant(changer) {
  const source = changer(SOURCE).replace(/(from\s+|import\()(['"])(\.{1,2}\/[^'"]+)\2/g, (_, avant, q, chemin) => `${avant}${q}${new URL(chemin, MODULE).href}${q}`);
  assert.notEqual(changer(SOURCE), SOURCE, 'le mutant change bien la porte');
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}

test('F les réponses enregistrées sont celles de l’index (sha1)', () => {
  const index = lireJson('index.json');
  const sha1 = (chemin) => crypto.createHash('sha1').update(fs.readFileSync(new URL(chemin, PORTE))).digest('hex');
  for (const [d, j] of Object.entries(index.jours)) {
    assert.equal(sha1(`${d}.json`), j.sha1, d);
    assert.deepEqual(lireJson(`${d}.json`).events.map((e) => e.id), j.ids, `${d} : les événements gardés`);
  }
  for (const [id, f] of Object.entries(index.feuilles365)) assert.equal(sha1(`feuilles-365/${id}.json`), f.sha1, id);
  assert.equal(sha1(index.rangees.fichier), index.rangees.sha1);
  assert.equal(sha1(index.rangeeVpv.fichier), index.rangeeVpv.sha1);
});

test('T1 les témoins nommés et les 7 « afterextra » : chacun son verdict D.9 ; une rangée de liste seule n’est jamais écrite', () => {
  for (const t of TEMOINS) {
    const d = passerLeTemoin(t);
    assert.deepEqual(vu(d, t.attendu), t.attendu, t.nom);
  }
  assert.equal(passerLeTemoin(temoin(4747367)).raison, '365Scores 2-0 (prolongation) ; ESPN 1-0 (fin normale)');
  assert.deepEqual(passerLeTemoin(temoin(4747367)).alerte, { sorte: 'divergent', due: true, condition: null });
  // Les 7 « afterextra » y sont tous, par leur rangée de liste.
  assert.deepEqual(SEPT_AFTEREXTRA.filter((id) => temoin(id, 'rangee')), SEPT_AFTEREXTRA);
  // Une rangée de liste seule : S1 la dit incohérente (aucun déroulé), la porte n'écrit rien.
  for (const [id, g] of RANGEES) {
    const brute = finDeMatch365(g);
    assert.equal(brute.coherent, false, `rangée ${id}`);
    const d = porteEspn({ fin: brute, identite: identiteDe(g), espn: null, passe: 'P1' });
    assert.deepEqual([d.verdict, d.motif, d.action], ['en-attente', 'incoherent', 'aucune'], `rangée ${id} seule`);
  }
});

test('T2 la règle Northampton (P2) : sans ESPN, en attente ; l’alerte à la 2e passe ; rouge : écrit sans ESPN', async () => {
  const { identite, fin } = entreesDu(temoin(4747367));
  const sansLeMatch = espnAvec('2026-09-05', espnDu('20260905').evenements.filter((e) => e.id !== '401881388'));
  const deuxPasses = (fonction) => {
    const p1 = fonction({ fin, identite, espn: sansLeMatch, passe: 'P1' });
    return [p1, fonction({ fin, identite, espn: sansLeMatch, entree: entreeApres(p1), passe: 'P2' })];
  };
  const [p1, p2] = deuxPasses(porteEspn);
  assert.deepEqual([p1.verdict, p1.motif, p1.observation, p1.alerte, p1.apres.passesSansConfirmation], ['en-attente', 'prolongation-en-championnat', 'absente', { sorte: 'prolongation-en-championnat', due: false, condition: null }, 1]);
  assert.deepEqual([p2.verdict, p2.motif, p2.action, p2.alerte.due, p2.apres.passesSansConfirmation], ['en-attente', 'prolongation-en-championnat', 'aucune', true, 2]);
  // Dix passes : toujours en attente, jamais « non contrôlé ».
  let entree = entreeApres(p2);
  for (let i = 3; i <= 10; i++) {
    const d = porteEspn({ fin, identite, espn: sansLeMatch, entree, passe: `P${i}` });
    assert.deepEqual([d.verdict, d.action], ['en-attente', 'aucune'], `passe ${i}`);
    entree = entreeApres(d);
  }
  // VPV (coupe : ESPN a le match, mais aucun des deux clubs) et Boca – Huracán (ESPN en erreur) : même chemin.
  for (const jeu of [4864666, 4710931]) {
    const t = temoin(jeu);
    const a = passerLeTemoin(t);
    const b = passerLeTemoin(t, porteEspn, { entree: entreeApres(a), passe: 'P2' });
    assert.deepEqual([a.alerte.due, b.alerte.due, b.verdict, b.action], [false, true, 'en-attente', 'aucune'], t.nom);
  }
  assert.equal(passerLeTemoin(temoin(4710931)).alerte.sorte, 'au-dela-90-sans-espn');
  // Rouge connu : sans la ligne P2, « Northampton » est écrit « non contrôlé » à la 2e passe.
  const sansP2 = await mutant((s) => sansLaLigne(s, '// [P2]'));
  const [, r2] = deuxPasses(sansP2.porteEspn);
  assert.deepEqual([r2.verdict, r2.action, r2.controle], ['non-controle', 'ecrire', 'non-controle'], 'rouge : Northampton écrit sans ESPN');
});

test('T3 les 4 feuilles « fin incohérente » de M-0 : en attente, motif incoherent ; rouge : des feuilles écrites', async () => {
  const m0 = TEMOINS.filter((t) => t.nom.startsWith('M-0'));
  assert.deepEqual(m0.map((t) => t.jeu), [4894137, 4866251, 4781403, 4781405]);
  for (const t of m0) {
    assert.equal(entreesDu(t).fin.coherent, false, t.nom);
    const d = passerLeTemoin(t);
    assert.deepEqual([d.verdict, d.motif, d.action, d.alerte], ['en-attente', 'incoherent', 'aucune', { sorte: 'incoherent', due: true, condition: null }], t.nom);
    // Une recomparaison sans feuille, sur la fin gardée dans l'entrée : pareil.
    assert.equal(porteEspn({ fin: null, identite: entreesDu(t).identite, entree: { fin: entreesDu(t).fin }, passe: 'P2' }).motif, 'incoherent');
  }
  // Rouge connu : sans la ligne de cohérence, trois feuilles sont écrites « non contrôlé », sans score prouvé.
  const sansCoherence = await mutant((s) => sansLaLigne(s, '// [S1 COHERENT]'));
  const ecrites = m0.filter((t) => passerLeTemoin(t, sansCoherence.porteEspn).action === 'ecrire').map((t) => t.jeu);
  assert.deepEqual(ecrites, [4894137, 4781403, 4781405], 'rouge : une feuille M-0 incohérente écrite');
});

test('T4 les tirs au but ne sont jamais comparés (Holstein Kiel – Hoffenheim) ; rouges : la séance comptée, comparée', async () => {
  const { identite, fin } = entreesDu(temoin(4847395));
  assert.deepEqual([fin.reason, fin.scoreFinal, fin.tirsAuBut, fin.coherent], ['afterpenalties', { home: 1, away: 1 }, { home: 4, away: 3 }, true]);
  const ev = evenementDu('20261028', '401917034');
  assert.deepEqual([ev.statut, ev.dom.score, ev.ext.score, ev.dom.tab, ev.ext.tab], ['STATUS_FINAL_PEN', 1, 1, 4, 3]);
  // FABRIQUÉ : ESPN compte une autre séance (5-4) ; la fin du jeu est la même → toujours « espn ».
  const autreSeance = { ...copie(ev), dom: { ...ev.dom, tab: 5 }, ext: { ...ev.ext, tab: 4 } };
  for (const e of [ev, autreSeance]) assert.equal(porteEspn({ fin, identite, espn: espnAvec('2026-10-28', [e]), passe: 'P1' }).verdict, 'espn');
  assert.equal(porteEspn({ fin: { ...fin, tirsAuBut: null }, identite, espn: espnAvec('2026-10-28', [ev]), passe: 'P1' }).verdict, 'espn', 'sans séance côté 365Scores');
  assert.doesNotMatch(SOURCE, /tirsAuBut|\.tab\b/, 'la porte ne lit aucune séance');
  // Rouge 1 : la séance ajoutée au score ESPN (comme le « score publié » 4-5 de Vicenza chez 365Scores).
  const seanceComptee = await mutant((s) => remplacerLaLigne(s, '// [P5 SCORE]', "  if (!memeScore([fe.score[0] + (ev.dom?.tab ?? 0), fe.score[1] + (ev.ext?.tab ?? 0)], f.score)) return decider('divergent', 'score-different', 'P5', 'mutant');"));
  assert.equal(seanceComptee.porteEspn({ fin, identite, espn: espnAvec('2026-10-28', [ev]), passe: 'P1' }).verdict, 'divergent', 'rouge : la séance comptée');
  // Rouge 2 : la séance comparée à celle de 365Scores.
  const seanceComparee = await mutant((s) =>
    remplacerLaLigne(s, '// [P5 SCORE]', "  if (!memeScore(fe.score, f.score) || !memeScore(scoreDe([ev.dom?.tab, ev.ext?.tab]) ?? [-1, -1], scoreDe(sourceFin.tirsAuBut) ?? [-1, -1])) return decider('divergent', 'score-different', 'P5', 'mutant');")
  );
  assert.equal(seanceComparee.porteEspn({ fin, identite, espn: espnAvec('2026-10-28', [autreSeance]), passe: 'P1' }).verdict, 'divergent', 'rouge : la séance comparée');
  assert.equal(seanceComparee.porteEspn({ fin, identite, espn: espnAvec('2026-10-28', [ev]), passe: 'P1' }).verdict, 'espn', 'même séance : le mutant laisse passer');
});

test('T5 l’appariement : même compétition (qualifications comprises), même jour de New York, ligne nommée de Vicenza ; rouges', async () => {
  const { identite, fin } = entreesDu(temoin(4847395));
  const ev = evenementDu('20261028', '401917034');
  // FABRIQUÉ : les mêmes clubs, le même jour, dans une autre compétition (2. Bundesliga, ligue ESPN 3927).
  const ailleurs = { ...copie(ev), id: '900000001', ligueId: '3927' };
  assert.equal(competitionDeLigueEspn('3927').league, 'Bundesliga 2 - Germany');
  const d = porteEspn({ fin, identite, espn: espnAvec('2026-10-28', [ailleurs]), passe: 'P1' });
  assert.deepEqual([d.verdict, d.motif, d.observation, d.action], ['en-attente', 'au-dela-90-non-controle', 'absente', 'aucune']);
  const sansCompetition = await mutant((s) => sansLaLigne(s, '// [G.5 COMPETITION]'));
  const r = sansCompetition.porteEspn({ fin, identite, espn: espnAvec('2026-10-28', [ailleurs]), passe: 'P1' });
  assert.deepEqual([r.verdict, r.action, r.appariement.evenementId], ['espn', 'ecrire', '900000001'], 'rouge : un événement d’une autre compétition pris pour le match');

  // Les qualifications européennes : la ligue ESPN des tours préliminaires est celle de la compétition, pas d'une autre.
  const kiel = { home: { teamId: identite.home.teamId, nom: 'Holstein Kiel' }, away: { teamId: identite.away.teamId, nom: 'Hoffenheim' } };
  const europe = COMPETITIONS_365.filter((c) => c.qualif);
  assert.equal(europe.length, 3);
  for (const c of europe) {
    for (const ligueId of [c.idEspn, c.qualif.id]) {
      const e = { ...copie(ev), ligueId: String(ligueId) };
      assert.equal(apparierEspn({ identite: { league: c.league, ...kiel }, jours: ['2026-10-28'], evenements: [e] }).resultat, 'trouve', `${c.league} (${ligueId})`);
      for (const autre of europe.filter((x) => x !== c)) assert.equal(apparierEspn({ identite: { league: autre.league, ...kiel }, jours: ['2026-10-28'], evenements: [e] }).resultat, 'absent');
    }
  }

  // Le jour de New York : 01:00 UTC le 02/12 est encore le 01/12 à New York ; 20:00 UTC le 02/12 ne l'est plus.
  const cartagena = entreesDu(temoin(4899387));
  const evC = evenementDu('20261201', '401936408');
  const tard = { ...copie(evC), kickoff: '2026-12-02T01:00:00.000Z' };
  const lendemain = { ...copie(evC), kickoff: '2026-12-02T20:00:00.000Z' };
  assert.equal(porteEspn({ ...cartagena, espn: espnAvec('2026-12-01', [tard]), passe: 'P1' }).verdict, 'espn');
  assert.equal(porteEspn({ ...cartagena, espn: espnAvec('2026-12-01', [lendemain]), passe: 'P1' }).observation, 'absente');
  const sansJour = await mutant((s) => sansLaLigne(s, '// [G.5 JOUR]'));
  assert.equal(sansJour.porteEspn({ ...cartagena, espn: espnAvec('2026-12-01', [lendemain]), passe: 'P1' }).verdict, 'espn', 'rouge : le match d’un autre jour pris');

  // Vicenza : la ligne nommée ESPN 120 → fotmob-9877 apparie ; sans elle (un numéro ESPN inconnu), plus rien.
  const vicenza = entreesDu(temoin(4747439, 'feuille'));
  const evV = evenementDu('20260808', '401881688');
  assert.equal(clubEspn('120'), 'fotmob-9877');
  assert.equal(vicenza.identite.home.teamId, 'fotmob-9877');
  assert.equal(porteEspn({ ...vicenza, fin: FIN_VICENZA, espn: espnAvec('2026-08-08', [evV]), passe: 'P1' }).verdict, 'espn');
  const sansLigne = { ...copie(evV), dom: { ...evV.dom, id: '999003' } };
  const v = porteEspn({ ...vicenza, fin: FIN_VICENZA, espn: espnAvec('2026-08-08', [sansLigne]), passe: 'P1' });
  assert.deepEqual([v.verdict, v.motif, v.observation], ['en-attente', 'au-dela-90-non-controle', 'absente']);
});

test('T6 la fin ESPN statut par statut (G.5) ; P4 pas finie (alerte à la 4e passe) ; P4b ; P5 autre fin', () => {
  const ev = evenementDu('20261028', '401917034');
  const avec = (statut, termine = true, score = [1, 1]) => ({ ...copie(ev), statut, termine, dom: { ...ev.dom, score: score[0] }, ext: { ...ev.ext, score: score[1] } });
  assert.deepEqual(Object.keys(FINS_ESPN), ['STATUS_FULL_TIME', 'STATUS_FINAL_AET', 'STATUS_FINAL_PEN']);
  assert.deepEqual(finEspn(avec('STATUS_FULL_TIME')), { finie: true, lisible: true, reason: null, score: [1, 1], statut: 'STATUS_FULL_TIME' });
  assert.deepEqual(finEspn(avec('STATUS_FINAL_AET')).reason, 'afterextra');
  assert.deepEqual(finEspn(avec('STATUS_FINAL_PEN')).reason, 'afterpenalties');
  for (const s of ['STATUS_FINAL_OT', 'STATUS_FINAL_2OT', 'STATUS_ABANDONED']) assert.deepEqual([finEspn(avec(s)).finie, finEspn(avec(s)).lisible], [true, false], s);
  assert.deepEqual([finEspn(avec('STATUS_SECOND_HALF', false)).finie, finEspn(avec('STATUS_SCHEDULED', false)).finie], [false, false]);
  assert.equal(finEspn(avec('STATUS_FULL_TIME', true, [null, 1])).lisible, false, 'terminé sans score : non reconnu');

  // Dans la porte (identité de Holstein Kiel ; fins S1 FABRIQUÉES, 1-1).
  const { identite } = entreesDu(temoin(4847395));
  const fin = (reason) => ({ etat: 'fini', reason, scoreFinal: { home: 1, away: 1 }, coherent: true });
  const cas = [
    ['STATUS_FULL_TIME', null, 'espn', null, 'P6'],
    ['STATUS_FINAL_AET', 'afterextra', 'espn', null, 'P6'],
    ['STATUS_FINAL_PEN', 'afterpenalties', 'espn', null, 'P6'],
    ['STATUS_FINAL_OT', 'afterextra', 'en-attente', 'fin-espn-non-reconnue', 'P4b'],
    ['STATUS_FINAL_2OT', 'afterextra', 'en-attente', 'fin-espn-non-reconnue', 'P4b'],
    ['STATUS_FULL_TIME', 'afterpenalties', 'divergent', 'fin-differente', 'P5'],
    ['STATUS_FINAL_AET', null, 'divergent', 'fin-differente', 'P5'],
    ['STATUS_FINAL_PEN', 'afterextra', 'divergent', 'fin-differente', 'P5']
  ];
  for (const [statut, reason, verdict, motif, regle] of cas) {
    const d = porteEspn({ fin: fin(reason), identite, espn: espnAvec('2026-10-28', [avec(statut)]), passe: 'P1' });
    assert.deepEqual([d.verdict, d.motif, d.regle, d.action], [verdict, motif, regle, verdict === 'espn' ? 'ecrire' : 'aucune'], `${statut} / ${reason}`);
    if (verdict === 'divergent') assert.deepEqual(d.versions.espn.statut, statut);
  }
  const autreScore = porteEspn({ fin: fin(null), identite, espn: espnAvec('2026-10-28', [avec('STATUS_FULL_TIME', true, [2, 1])]), passe: 'P1' });
  assert.deepEqual([autreScore.verdict, autreScore.motif, autreScore.raison], ['divergent', 'score-different', '365Scores 1-1 (fin normale) ; ESPN 2-1 (fin normale)']);
  // P4 : ESPN pas finie → en attente ; l'alerte à la 4e passe ; la même passe n'est comptée qu'une fois.
  let entree = null;
  for (let i = 1; i <= PASSES_NON_FINIE_MAX; i++) {
    const espn = espnAvec('2026-10-28', [avec('STATUS_SECOND_HALF', false)]);
    const d = porteEspn({ fin: fin('afterpenalties'), identite, espn, entree, passe: `P${i}` });
    assert.deepEqual([d.verdict, d.motif, d.regle, d.action, d.apres.passesNonFinie, d.alerte.due], ['en-attente', 'espn-non-finie', 'P4', 'aucune', i, i >= PASSES_NON_FINIE_MAX], `passe ${i}`);
    assert.equal(porteEspn({ fin: fin('afterpenalties'), identite, espn, entree: entreeApres(d), passe: `P${i}` }).apres.passesNonFinie, i, 'pas deux fois');
    entree = entreeApres(d);
  }
});

test('T7 P1 (compétition sans contrôle ESPN) et P3 (deux passes sans confirmation ; budget et mémoire ne comptent pas)', () => {
  // P1 — FABRIQUÉ : un match d'Ekstraklasa (sans contrôle ESPN), clubs fictifs.
  const ekstra = { league: 'Ekstraklasa - Poland', kickoff: '2026-11-28T17:00:00.000Z', home: { teamId: 'fotmob-900000011', nomFotmob: 'A' }, away: { teamId: 'fotmob-900000012', nomFotmob: 'B' }, meta: { leagueKey: 'POL|Ekstraklasa', round: '16' } };
  const normale = { etat: 'fini', reason: null, scoreFinal: { home: 2, away: 1 }, coherent: true };
  const d1 = porteEspn({ fin: normale, identite: ekstra, espn: null, passe: 'P1' });
  assert.deepEqual([d1.verdict, d1.motif, d1.regle, d1.action, d1.controle, d1.observation, d1.alerte], ['non-controle', null, 'P1', 'ecrire', 'non-controle', 'sans-controle', null]);
  for (const reason of ['afterextra', 'afterpenalties']) {
    const d2 = porteEspn({ fin: { ...normale, reason }, identite: ekstra, espn: null, passe: 'P1' });
    assert.deepEqual([d2.verdict, d2.motif, d2.regle, d2.action, d2.alerte], ['en-attente', 'au-dela-90-sans-espn', 'P1', 'aucune', { sorte: 'au-dela-90-sans-espn', due: true, condition: null }]);
  }
  const d3 = porteEspn({ fin: normale, identite: ekstra, entree: { verdict: 'non-controle', ecrit: { magasinLe: '2026-11-28T20:00:00Z' } }, passe: 'P2' });
  assert.deepEqual([d3.verdict, d3.action, d3.regle], ['non-controle', 'aucune', 'P1']);

  // P3 — un match de League Two à fin normale (identité FABRIQUÉE d'après l'événement ESPN : deux clubs traduits).
  const j0905 = espnDu('20260905');
  const normal = j0905.evenements.find((e) => e.id !== '401881388' && e.statut === 'STATUS_FULL_TIME' && clubEspn(e.dom.id) && clubEspn(e.ext.id));
  assert.ok(normal);
  const identite = { league: 'League 2', kickoff: normal.kickoff, home: { teamId: clubEspn(normal.dom.id), nomFotmob: normal.dom.nom }, away: { teamId: clubEspn(normal.ext.id), nomFotmob: normal.ext.nom }, meta: { leagueKey: 'ENG|League Two', round: '5' } };
  const fin = { etat: 'fini', reason: null, scoreFinal: { home: normal.dom.score, away: normal.ext.score }, coherent: true };
  assert.deepEqual(vu(porteEspn({ fin, identite, espn: j0905, passe: 'P1' }), ECRIT_ESPN('deux-clubs', normal.id)), ECRIT_ESPN('deux-clubs', normal.id));
  const absent = espnAvec('2026-09-05', j0905.evenements.filter((e) => e.id !== normal.id));
  const p1 = porteEspn({ fin, identite, espn: absent, passe: 'P1' });
  assert.deepEqual([p1.verdict, p1.motif, p1.regle, p1.alerte, p1.compte.sansConfirmation, p1.apres.passesSansConfirmation, p1.dernierePasse], ['en-attente', 'attente-espn', 'P3', null, 1, 1, 'P1']);
  const encore = porteEspn({ fin, identite, espn: absent, entree: entreeApres(p1), passe: 'P1' });
  assert.deepEqual([encore.compte.sansConfirmation, encore.apres.passesSansConfirmation, encore.verdict], [0, 1, 'en-attente'], 'la même passe n’est pas comptée deux fois');
  const p2 = porteEspn({ fin, identite, espn: absent, entree: entreeApres(p1), passe: 'P2' });
  assert.deepEqual([p2.verdict, p2.motif, p2.regle, p2.action, p2.controle, p2.alerte], ['non-controle', null, 'P3', 'ecrire', 'non-controle', null]);
  // Ce qui compte (H.5) : absente, ambigu, erreur, hôte fermé. Ce qui ne compte pas : budget, pas en mémoire, rien lu.
  const clone = { ...copie(normal), id: '900000004' };
  const comptes = [
    [absent, 1],
    [espnAvec('2026-09-05', [normal, clone]), 1],
    [espnAvec('2026-09-05', [], 'erreur'), 1],
    [espnAvec('2026-09-05', [], 'ferme'), 1],
    [espnAvec('2026-09-05', [], 'budget'), 0],
    [espnAvec('2026-09-05', [], 'non-lu'), 0],
    [null, 0]
  ];
  for (const [espn, n] of comptes) {
    const d = porteEspn({ fin, identite, espn, entree: { espn: { passesSansConfirmation: 1 }, dernierePasse: 'P1' }, passe: 'P2' });
    assert.equal(d.apres.passesSansConfirmation, 1 + n, `${espn?.etat ?? 'null'} (${espn?.evenements?.length ?? 0} événements)`);
    assert.equal(d.action, n ? 'ecrire' : 'aucune');
  }
});

test('T8 l’ambigu, le sens inverse (deux clubs, un club), et le piège d’Oxford', async () => {
  const kiel = entreesDu(temoin(4847395));
  const ev = evenementDu('20261028', '401917034');
  const clone = { ...copie(ev), id: '900000002' };
  const a = porteEspn({ ...kiel, espn: espnAvec('2026-10-28', [ev, clone]), passe: 'P1' });
  assert.deepEqual([a.verdict, a.motif, a.observation, a.appariement.candidats, a.apres.passesSansConfirmation], ['en-attente', 'au-dela-90-non-controle', 'ambigu', 2, 1]);
  // Un de nos clubs deux fois le même jour de New York (FABRIQUÉ : Elche contre un club inconnu) : ambigu, même avec un
  // seul candidat à l'endroit.
  const cartagena = entreesDu(temoin(4899387));
  const evC = evenementDu('20261201', '401936408');
  const elcheEncore = { ...copie(evC), id: '900000003', dom: { id: '3751', nom: 'Elche', score: 1, tab: null }, ext: { id: '999002', nom: 'Real Murcia', score: 0, tab: null } };
  const b = porteEspn({ ...cartagena, espn: espnAvec('2026-12-01', [evC, elcheEncore]), passe: 'P1' });
  assert.deepEqual([b.verdict, b.observation, b.appariement.candidats], ['en-attente', 'ambigu', 1]);
  // Le sens inverse : deux clubs, puis un club.
  const inverse = (x) => ({ ...x, identite: { ...x.identite, home: x.identite.away, away: x.identite.home } });
  const c = porteEspn({ ...inverse(kiel), espn: espnAvec('2026-10-28', [ev]), passe: 'P1' });
  assert.deepEqual([c.verdict, c.motif, c.regle, c.action, c.appariement.regle, c.alerte.sorte], ['divergent', 'sens-inverse', 'P5', 'aucune', 'deux-clubs', 'sens-inverse']);
  const d = porteEspn({ ...inverse(cartagena), espn: espnAvec('2026-12-01', [evC]), passe: 'P1' });
  assert.deepEqual([d.verdict, d.motif, d.appariement.regle], ['divergent', 'sens-inverse', 'un-club']);
  // Le piège d'Oxford — FABRIQUÉ : ESPN donne Northampton contre « Newport County AFC » (numéro ESPN inconnu), alors que
  // Newport County a son numéro ESPN (635) : ce n'est pas le même adversaire, même si le nom ressemble.
  const north = entreesDu(temoin(4747367));
  const evN = evenementDu('20260905', '401881388');
  const piege = { ...copie(evN), ext: { ...evN.ext, id: '999001', nom: 'Newport County AFC' } };
  assert.equal(clubEspn('635'), north.identite.away.teamId);
  assert.equal(teamNamesLikelyMatch('Newport County AFC', north.identite.away.nomFotmob), true, 'le nom seul aurait suffi');
  const finNormale = { etat: 'fini', reason: null, scoreFinal: { home: 1, away: 0 }, coherent: true };
  const o = porteEspn({ ...north, fin: finNormale, espn: espnAvec('2026-09-05', [piege]), passe: 'P1' });
  assert.deepEqual([o.verdict, o.motif, o.observation], ['en-attente', 'attente-espn', 'absente']);
  const sansLeGardeFou = await mutant((s) => s.replace('sansIdEspn(ext) && ', '').replace('sansIdEspn(dom) && ', ''));
  const r = sansLeGardeFou.porteEspn({ ...north, fin: finNormale, espn: espnAvec('2026-09-05', [piege]), passe: 'P1' });
  assert.deepEqual([r.verdict, r.action, r.appariement.regle], ['espn', 'ecrire', 'un-club'], 'rouge : un autre adversaire pris pour le match');
});

test('T9 la recomparaison d’une entrée écrite : confirme, contredit, se tait ; J−1 et J+1 ; deux clubs seulement', () => {
  const j0905 = espnDu('20260905');
  const normal = j0905.evenements.find((e) => e.id !== '401881388' && e.statut === 'STATUS_FULL_TIME' && clubEspn(e.dom.id) && clubEspn(e.ext.id));
  const identite = { league: 'League 2', kickoff: normal.kickoff, home: { teamId: clubEspn(normal.dom.id), nomFotmob: normal.dom.nom }, away: { teamId: clubEspn(normal.ext.id), nomFotmob: normal.ext.nom }, meta: { leagueKey: 'ENG|League Two', round: '5' } };
  // L'entrée D.1 d'un résultat écrit « non contrôlé » ; la recomparaison se fait sans feuille (fin null).
  const ecrite = (verdict = 'non-controle') => ({
    verdict,
    motif: null,
    fin: { etat: 'fini', reason: null, scoreFinal: [normal.dom.score, normal.ext.score], coherent: true, motifs: [] },
    ecrit: { magasinLe: '2026-09-05T18:00:00Z', resultatsLe: '2026-09-05T18:00:00Z', calendrierLe: '2026-09-05T18:00:00Z' },
    espn: { passesSansConfirmation: 2, passesNonFinie: 0 },
    lectures365: 1,
    dernierePasse: 'P2'
  });
  const recomparer = (espn, entree = ecrite()) => porteEspn({ fin: null, identite, espn, entree, passe: 'P9' });
  const avec = (x) => ({ ...copie(normal), ...x });
  const ok = recomparer(j0905);
  assert.deepEqual([ok.verdict, ok.action, ok.controle, ok.regle, ok.alerte], ['espn', 'confirmer', 'espn', 'recomparaison', null]);
  assert.equal(recomparer(j0905, ecrite('espn')).action, 'aucune', 'déjà « espn » : rien à confirmer');
  const contredit = [
    [avec({ dom: { ...normal.dom, score: normal.dom.score + 1 } }), 'score-different'],
    [avec({ statut: 'STATUS_FINAL_AET' }), 'fin-differente'],
    [avec({ statut: 'STATUS_SECOND_HALF', termine: false }), 'espn-non-finie'],
    [avec({ statut: 'STATUS_FINAL_OT' }), 'fin-espn-non-reconnue'],
    [avec({ dom: normal.ext, ext: normal.dom }), 'sens-inverse']
  ];
  for (const [e, motif] of contredit) {
    const d = recomparer(espnAvec('2026-09-05', [e]));
    assert.deepEqual([d.verdict, d.motif, d.action, d.alerte.due], ['divergent', motif, 'aucune', true], motif);
    assert.ok(d.versions, `${motif} : les deux versions`);
  }
  // Muet : le score n'est jamais changé, rien ne bouge.
  for (const espn of [espnAvec('2026-09-05', []), espnAvec('2026-09-05', [], 'erreur'), espnAvec('2026-09-05', [], 'non-lu'), null]) {
    const d = recomparer(espn);
    assert.deepEqual([d.verdict, d.action, d.regle, d.compte, d.apres.passesSansConfirmation], ['non-controle', 'aucune', 'recomparaison', { sansConfirmation: 0, nonFinie: 0, lecture365: 0 }, 2]);
  }
  // J−1 et J+1 (en mémoire seulement) : la rencontre déplacée d'un jour est retrouvée ; deux jours, non.
  const demain = avec({ kickoff: new Date(Date.parse(normal.kickoff) + 86_400_000).toISOString() });
  const apresDemain = avec({ kickoff: new Date(Date.parse(normal.kickoff) + 2 * 86_400_000).toISOString() });
  assert.equal(recomparer(espnAvec('2026-09-05', [], 'lu', [{ jourNY: '2026-09-06', etat: 'lu', evenements: [demain] }])).action, 'confirmer');
  assert.equal(recomparer(espnAvec('2026-09-05', [], 'lu', [{ jourNY: '2026-09-07', etat: 'lu', evenements: [apresDemain] }])).verdict, 'non-controle');
  assert.equal(recomparer(espnAvec('2026-09-05', [], 'lu', [{ jourNY: '2026-09-06', etat: 'erreur', evenements: [demain] }])).verdict, 'non-controle', 'un voisin pas lu ne sert pas');
  // Pas encore écrite : J+1 n'est jamais regardé.
  assert.equal(porteEspn({ fin: ecrite().fin, identite, espn: espnAvec('2026-09-05', [], 'lu', [{ jourNY: '2026-09-06', etat: 'lu', evenements: [demain] }]), passe: 'P1' }).observation, 'absente');
  // Deux clubs seulement : Cartagena – Elche écrit, ESPN n'a qu'Elche traduit → rien ne change.
  const cartagena = entreesDu(temoin(4899387));
  const c = porteEspn({ ...cartagena, fin: null, entree: { ...ecrite(), fin: cartagena.fin }, espn: espnDu('20261201'), passe: 'P9' });
  assert.deepEqual([c.verdict, c.action, c.observation], ['non-controle', 'aucune', 'absente']);
});

test('T10 le tri par S1, les gestes de Pierre, l’identité refusée, les entrées mal formées', () => {
  const { identite } = entreesDu(temoin(4847395));
  const espn = espnDu('20261028');
  const avec = (etat, reason = null) => ({ etat, reason, scoreFinal: null, coherent: true });
  const attribue = porteEspn({ fin: avec('attribue', 'awarded_win'), identite, espn, passe: 'P1' });
  assert.deepEqual([attribue.verdict, attribue.motif, attribue.action, attribue.alerte], ['en-attente', 'attribue', 'aucune', { sorte: 'attribue', due: true, condition: null }]);
  for (const etat of ['annule', 'abandonne']) {
    const d = porteEspn({ fin: avec(etat), identite, espn, passe: 'P1' });
    assert.deepEqual([d.verdict, d.motif, d.action, d.alerte], ['refuse', etat, 'aucune', { sorte: etat, due: true, condition: 'pari-ou-pronostic' }]);
  }
  const reporte = porteEspn({ fin: avec('reporte', 'postponed'), identite, espn, passe: 'P1' });
  assert.deepEqual([reporte.verdict, reporte.calendrier, reporte.action, reporte.alerte], [null, 'postponed', 'aucune', null]);
  // Transitoire : « à lire » ; à la 8e lecture, statut inconnu ; une recomparaison sans feuille ne compte pas.
  const transitoire = avec('transitoire');
  const lu1 = porteEspn({ fin: transitoire, identite, espn, passe: 'P1' });
  assert.deepEqual([lu1.verdict, lu1.motif, lu1.apres.lectures365, lu1.alerte], ['a-lire', null, 1, null]);
  const lu8 = porteEspn({ fin: transitoire, identite, espn, entree: { lectures365: LECTURES_365_MAX - 1, dernierePasse: 'P7' }, passe: 'P8' });
  assert.deepEqual([lu8.verdict, lu8.motif, lu8.apres.lectures365, lu8.alerte.due], ['en-attente', 'statut-inconnu', LECTURES_365_MAX, true]);
  assert.equal(porteEspn({ fin: null, identite, espn, entree: { fin: transitoire, lectures365: 3 }, passe: 'P9' }).apres.lectures365, 3);
  assert.equal(triParS1(null), 'transitoire');
  assert.equal(triParS1({ etat: 'fini', reason: 'awarded_win', scoreFinal: { home: 3, away: 0 }, coherent: true }), 'incoherent', 'une raison de fin inconnue');
  // Les gestes de Pierre ne sont jamais repris ; une identité refusée par C-2 passe telle quelle.
  const corrige = porteEspn({ fin: entreesDu(temoin(4847395)).fin, identite, espn, entree: { verdict: 'corrige', motif: 'ESPN a raison' }, passe: 'P1' });
  assert.deepEqual([corrige.verdict, corrige.regle, corrige.action, corrige.controle, corrige.motif], ['corrige', 'pierre', 'aucune', 'corrige', 'ESPN a raison']);
  assert.deepEqual([porteEspn({ fin: null, identite, entree: { verdict: 'ecarte' }, passe: 'P1' }).verdict], ['ecarte']);
  const refusee = porteEspn({ fin: null, identite: { verdict: 'refuse', motif: 'competition-inconnue', raison: 'C-2' }, passe: 'P1' });
  assert.deepEqual([refusee.verdict, refusee.motif, refusee.regle, refusee.action, refusee.alerte.sorte], ['refuse', 'competition-inconnue', 'identite', 'aucune', 'competition-inconnue']);
  // Les entrées mal formées : une erreur, jamais un verdict par défaut.
  const fin = entreesDu(temoin(4847395)).fin;
  const mal = [
    { fin, identite, espn },
    { fin, identite, espn, passe: '' },
    { fin, identite: { ...identite, league: 'Ligue inconnue' }, espn, passe: 'P1' },
    { fin, identite: { ...identite, kickoff: 'demain' }, espn, passe: 'P1' },
    { fin, identite: { ...identite, jour: '2026-10-29' }, espn, passe: 'P1' },
    { fin, identite: { ...identite, away: identite.home }, espn, passe: 'P1' },
    { fin, identite: { ...identite, home: { teamId: '8150', nomFotmob: 'Holstein Kiel' } }, espn, passe: 'P1' },
    { fin: null, identite, espn, passe: 'P1' },
    { fin, identite, espn: { etat: 'peut-etre', evenements: [] }, passe: 'P1' },
    { fin, identite: { ...identite, meta: null }, espn: espnAvec('2026-10-28', []), passe: 'P1' }
  ];
  for (const entrees of mal) assert.throws(() => porteEspn(entrees), TypeError);
});

test('T11 la pureté : entrées gelées, aucun import interdit ; le jour de New York = jourEspn d’espnOdds.js', () => {
  const geler = (x) => {
    if (x && typeof x === 'object' && !Object.isFrozen(x)) {
      Object.freeze(x);
      for (const v of Object.values(x)) geler(v);
    }
    return x;
  };
  for (const t of TEMOINS) {
    const libres = entreesDu(t);
    const entree = { espn: { passesSansConfirmation: 1, passesNonFinie: 0 }, lectures365: 1, dernierePasse: 'P0' };
    const attendu = porteEspn({ ...libres, entree: copie(entree), passe: 'P1' });
    const gelees = geler({ ...entreesDu(t), entree: copie(entree), passe: 'P1' });
    assert.deepEqual(porteEspn(gelees), attendu, t.nom);
  }
  const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /resolveur|apprendreAlias|aliasConnu|voteAttach|openDb|fetch|writeFile|readFile|node:fs|espnOdds|Date\.now|new Date\(\)|Math\.random/);
  assert.deepEqual(
    [...code.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]),
    ['./clubsEspn.js', './competitions365.js', '../../utils/teamNameMatch.js', '../db/matchStatsRead.js']
  );
  // Le jour de New York : celui d'espnOdds.js, toutes les 37 minutes de 2026, changements d'heure compris.
  for (let t = Date.parse('2026-01-01T00:00:00Z'); t < Date.parse('2027-01-01T00:00:00Z'); t += 37 * 60_000) assert.equal(jourNewYork(t), cotesEspn.jourEspn(t));
  for (const [instant, jour] of [
    ['2026-03-08T04:59:59Z', '2026-03-07'],
    ['2026-03-08T05:00:00Z', '2026-03-08'],
    ['2026-03-09T03:59:59Z', '2026-03-08'],
    ['2026-03-09T04:00:00Z', '2026-03-09'],
    ['2026-11-01T03:59:59Z', '2026-10-31'],
    ['2026-11-02T04:59:59Z', '2026-11-01'],
    ['2026-11-02T05:00:00Z', '2026-11-02'],
    ['2026-12-02T01:00:00Z', '2026-12-01']
  ]) assert.equal(jourNewYork(instant), jour, instant);
  assert.equal(jourNewYork('demain'), null);
  // Chaque événement enregistré est au jour de New York de son tableau.
  for (const d of Object.keys(lireJson('index.json').jours)) for (const e of espnDu(d).evenements) assert.equal(jourNewYork(e.kickoff), espnDu(d).jourNY, `${d} ${e.id}`);
  assert.deepEqual(scoreDe([2, 1]), [2, 1]);
  assert.deepEqual(scoreDe({ home: 0, away: 3 }), [0, 3]);
  assert.equal(scoreDe([1, null]), null);
  assert.deepEqual(Object.keys(SORTES_D_ALERTE).length, 16);
});

/** La couverture d'une porte sur les témoins : les compétitions contrôlées où au moins un témoin est apparié. */
function couverture(fonction) {
  const controlees = COMPETITIONS_365.filter((c) => c.controleEspn).map((c) => c.league);
  const passes = TEMOINS.map((t) => ({ t, d: passerLeTemoin(t, fonction) }));
  const appariees = passes.filter(({ d }) => d.observation === 'trouvee');
  const justes = appariees.filter(({ t, d }) => JSON.stringify(vu(d, t.attendu)) === JSON.stringify(t.attendu));
  const competitions = [...new Set(appariees.map(({ d, t }) => entreesDu(t).identite.league))].sort();
  return { controlees, appariees: appariees.length, justes: justes.length, competitions, jamais: controlees.filter((l) => !competitions.includes(l)) };
}

test('T12 la couverture : les compétitions contrôlées dont aucun témoin n’est apparié ; témoin rouge', async (t) => {
  const bilan = couverture(porteEspn);
  assert.equal(bilan.controlees.length, 53);
  // Chaque compétition contrôlée a sa ligue ESPN (et ses qualifications) qui revient à elle.
  for (const c of COMPETITIONS_365.filter((x) => x.controleEspn)) {
    assert.equal(competitionDeLigueEspn(String(c.idEspn))?.league, c.league, c.league);
    if (c.qualif) assert.equal(competitionDeLigueEspn(String(c.qualif.id))?.league, c.league, `${c.league} (qualifications)`);
  }
  assert.equal(bilan.justes, bilan.appariees, '100 % sur les paires appariées');
  assert.equal(bilan.appariees, 10);
  assert.deepEqual(bilan.competitions, ['Copa del Rey - Spain', 'Coppa Italia - Italy', 'DFB Pokal - Germany', 'League 2', 'Primera División - Argentina']);
  assert.equal(bilan.jamais.length, 48, '48 compétitions contrôlées sur 53 sans aucun témoin apparié');
  assert.ok(bilan.jamais.includes('KNVB Cup - Netherlands'), 'VPV – Gemert : ESPN a le match, mais aucun des deux clubs');
  t.diagnostic(`compétitions contrôlées jamais appariées par un témoin (${bilan.jamais.length}/${bilan.controlees.length}) : ${bilan.jamais.join(', ')}`);
  // Témoin rouge : une porte qui n'apparie plus la DFB Pokal garde 100 % sur les paires appariées ; seule la
  // couverture le voit.
  const sansPokal = await mutant((s) =>
    remplacerLaLigne(s, '// [G.5 COMPETITION]', "    .filter((ev) => ev && competitionDeLigueEspn(ev.ligueId)?.league === identite.league && identite.league !== 'DFB Pokal - Germany')")
  );
  const rouge = couverture(sansPokal.porteEspn);
  assert.equal(rouge.justes, rouge.appariees, 'les paires appariées restent justes à 100 %');
  assert.equal(rouge.jamais.length, 49, 'rouge : une compétition de plus jamais appariée');
});

/** Les noms qui évoquent une coupe nationale (Cup, Coupe, Copa, Pokal, Taça, Beker, Kupa, Coppa, Puchar…). */
const NOM_DE_COUPE = /cup|coupe|copa|pokal|ta[cç]a|beker|kupa|coppa|puchar|bikar|cupa/i;
/** Les exceptions nommées : les compétitions continentales au nom de coupe (countsForTable décide pour elles). */
const EXCEPTIONS_CONTINENTALES = ['Copa Libertadores', 'Copa Sudamericana', 'Leagues Cup'];
const coupesOubliees = (leagues, coupes, exceptions = EXCEPTIONS_CONTINENTALES) => leagues.filter((l) => NOM_DE_COUPE.test(l) && !coupes.includes(l) && !exceptions.includes(l));

test('T13 les coupes nationales (question 1) : en P2, toujours au-dela-90-non-controle ; la liste est complète ; rouges', async () => {
  const leagues = COMPETITIONS_365.map((c) => c.league);
  assert.equal(leagues.length, 72);
  assert.equal(COUPES_NATIONALES.length, 18);
  assert.equal(new Set(COUPES_NATIONALES).size, COUPES_NATIONALES.length);
  for (const l of [...COUPES_NATIONALES, ...EXCEPTIONS_CONTINENTALES]) assert.ok(leagues.includes(l), `${l} est une compétition de competitions365.js`);
  assert.deepEqual(COUPES_NATIONALES.filter((l) => EXCEPTIONS_CONTINENTALES.includes(l)), []);
  assert.ok(Object.isFrozen(COUPES_NATIONALES));
  // Complétude : aucune compétition au nom de coupe n'est oubliée.
  assert.deepEqual(coupesOubliees(leagues, COUPES_NATIONALES), []);
  // Témoins rouges de la complétude : une liste amputée ; des noms de coupe neufs (FABRIQUÉS).
  assert.deepEqual(coupesOubliees(leagues, COUPES_NATIONALES.filter((l) => l !== 'Coupe de Chine')), ['Coupe de Chine']);
  assert.deepEqual(coupesOubliees(['Svenska Cupen', 'Magyar Kupa', 'Beker van België', 'Taca de Portugal', 'Puchar Polski', 'Allsvenskan - Sweden'], COUPES_NATIONALES), [
    'Svenska Cupen',
    'Magyar Kupa',
    'Beker van België',
    'Taca de Portugal',
    'Puchar Polski'
  ]);
  // VPV (KNVB, tour « 1 ») : countsForTable dit « championnat » ; la coupe nationale l'emporte, le verdict est le même.
  const vpv = temoin(4864666);
  assert.equal(entreesDu(vpv).identite.meta.round, '1');
  assert.equal(countsForTable(entreesDu(vpv).identite.meta), true);
  const d = passerLeTemoin(vpv);
  assert.deepEqual([d.verdict, d.motif, d.action, d.alerte.sorte], ['en-attente', 'au-dela-90-non-controle', 'aucune', 'au-dela-90-sans-espn']);
  // Les Copa del Rey au tour « 1 » (Alcoyano, Navalcarnero, Tarancón) sans ESPN : pareil.
  for (const jeu of [4870781, 4870808, 4873890]) {
    const { identite, fin } = entreesDu(temoin(jeu));
    assert.deepEqual([identite.meta.round, countsForTable(identite.meta)], ['1', true]);
    assert.equal(porteEspn({ fin, identite, espn: espnAvec(jourNewYork(identite.kickoff), []), passe: 'P1' }).motif, 'au-dela-90-non-controle', String(jeu));
  }
  // Ailleurs, countsForTable décide, comme avant : un championnat (T2, League Two) ; une compétition continentale.
  const { identite: kiel, fin } = entreesDu(temoin(4847395));
  const ucl = (round) => porteEspn({ fin, identite: { ...kiel, league: 'UEFA Champions League', meta: { leagueKey: 'INT|Champions League', round } }, espn: espnAvec('2026-10-28', []), passe: 'P1' }).motif;
  assert.deepEqual([ucl('Round of 16'), ucl('3')], ['au-dela-90-non-controle', 'prolongation-en-championnat']);
  // Rouge connu : sans la règle des coupes, VPV reçoit `prolongation-en-championnat` (le verdict ne change pas).
  const sansCoupes = await mutant((s) => sansLaLigne(s, '// [COUPE NATIONALE]'));
  const r = passerLeTemoin(vpv, sansCoupes.porteEspn);
  assert.deepEqual([r.motif, r.verdict], ['prolongation-en-championnat', 'en-attente'], 'rouge : VPV « en championnat »');
});

test('T14 notre club contre un autre club connu d’ESPN le même jour (question 4) : ambigu, compté, remarque à part ; rouge', async () => {
  const north = entreesDu(temoin(4747367));
  const j = espnDu('20260905');
  const evN = j.evenements.find((e) => e.id === '401881388');
  const exeterWalsall = j.evenements.find((e) => e.id === '401881390');
  assert.ok(clubEspn(exeterWalsall.dom.id) && clubEspn(exeterWalsall.ext.id), 'Exeter et Walsall sont connus d’ESPN');
  const finNormale = { etat: 'fini', reason: null, scoreFinal: { home: 1, away: 0 }, coherent: true };
  const sansLeMatch = j.evenements.filter((e) => e.id !== '401881388');
  // FABRIQUÉ : ESPN donne Northampton contre Walsall ce jour-là (au lieu de Newport County).
  const contreWalsall = { ...copie(evN), id: '900000006', ext: { ...exeterWalsall.ext, score: 0, tab: null } };
  const d = porteEspn({ ...north, fin: finNormale, espn: espnAvec('2026-09-05', [...sansLeMatch, contreWalsall]), passe: 'P1' });
  assert.deepEqual(
    [d.verdict, d.motif, d.observation, d.remarque, d.appariement.autreAdversaire, d.compte.sansConfirmation, d.apres.passesSansConfirmation],
    ['en-attente', 'attente-espn', 'ambigu', 'autre-adversaire-chez-espn', true, 1, 1]
  );
  // FABRIQUÉ : notre club de l'extérieur (Newport County) joue chez Exeter ce jour-là.
  const chezExeter = { ...copie(evN), id: '900000007', dom: { ...exeterWalsall.dom, score: 1, tab: null }, ext: { ...evN.ext } };
  const e = porteEspn({ ...north, fin: finNormale, espn: espnAvec('2026-09-05', [...sansLeMatch, chezExeter]), passe: 'P1' });
  assert.deepEqual([e.observation, e.remarque], ['ambigu', 'autre-adversaire-chez-espn']);
  // Deux passes : comme toute passe sans confirmation (P3, cas 1), « non contrôlé » pour une fin normale.
  const p2 = porteEspn({ ...north, fin: finNormale, espn: espnAvec('2026-09-05', [...sansLeMatch, contreWalsall]), entree: entreeApres(d), passe: 'P2' });
  assert.deepEqual([p2.verdict, p2.action, p2.remarque], ['non-controle', 'ecrire', 'autre-adversaire-chez-espn']);
  // Un adversaire INCONNU d'ESPN n'en est pas un (le piège d'Oxford, T8) : absente.
  const inconnu = { ...copie(evN), ext: { ...evN.ext, id: '999004', nom: 'Hereford' } };
  const f = porteEspn({ ...north, fin: finNormale, espn: espnAvec('2026-09-05', [...sansLeMatch, inconnu]), passe: 'P1' });
  assert.deepEqual([f.observation, f.remarque], ['absente', null]);
  // Une entrée déjà écrite : rien ne change.
  const ecrite = { verdict: 'non-controle', fin: finNormale, ecrit: { magasinLe: '2026-09-05T18:00:00Z' } };
  const g = porteEspn({ ...north, fin: null, entree: ecrite, espn: espnAvec('2026-09-05', [...sansLeMatch, contreWalsall]), passe: 'P9' });
  assert.deepEqual([g.verdict, g.action, g.observation], ['non-controle', 'aucune', 'ambigu']);
  // Rouge connu : sans la règle, « absente ».
  const sansAutre = await mutant((s) => sansLaLigne(s, '// [AUTRE ADVERSAIRE]'));
  const r = sansAutre.porteEspn({ ...north, fin: finNormale, espn: espnAvec('2026-09-05', [...sansLeMatch, contreWalsall]), passe: 'P1' });
  assert.deepEqual([r.observation, r.remarque], ['absente', null], 'rouge : un autre adversaire connu d’ESPN pris pour une absence');
});

test('T15 une liste ESPN peut-être coupée (question 3) : un match absent y est « non lu », jamais compté ; rouge', async () => {
  const cartagena = entreesDu(temoin(4899387));
  const j = espnDu('20261201');
  const sans = j.evenements.filter((e) => e.id !== '401936408');
  const coupee = (evenements) => ({ ...espnAvec('2026-12-01', evenements), peutEtreCoupee: true });
  const d = porteEspn({ ...cartagena, espn: coupee(sans), passe: 'P1' });
  assert.deepEqual(
    [d.verdict, d.motif, d.observation, d.remarque, d.action, d.compte.sansConfirmation, d.apres.passesSansConfirmation],
    ['en-attente', 'au-dela-90-non-controle', 'non-lu', 'liste-espn-peut-etre-coupee', 'aucune', 0, 0]
  );
  // Le match présent dans la liste : apparié, écrit.
  assert.equal(porteEspn({ ...cartagena, espn: coupee(j.evenements), passe: 'P1' }).verdict, 'espn');
  // La même liste sans la marque : absente, comptée.
  assert.deepEqual(porteEspn({ ...cartagena, espn: espnAvec('2026-12-01', sans), passe: 'P1' }).apres.passesSansConfirmation, 1);
  // Une fin normale n'y passe jamais à « non contrôlé » : la passe n'est pas comptée (FABRIQUÉ : fin 4-3 normale).
  const normale = { etat: 'fini', reason: null, scoreFinal: { home: 4, away: 3 }, coherent: true };
  let entree = { espn: { passesSansConfirmation: 1 }, dernierePasse: 'P0' };
  for (let i = 1; i <= 5; i++) {
    const x = porteEspn({ ...cartagena, fin: normale, espn: coupee(sans), entree, passe: `P${i}` });
    assert.deepEqual([x.verdict, x.motif, x.action, x.apres.passesSansConfirmation], ['en-attente', 'attente-espn', 'aucune', 1], `passe ${i}`);
    entree = entreeApres(x);
  }
  // Une entrée déjà écrite : rien ne change.
  const ecrite = { verdict: 'non-controle', fin: normale, ecrit: { magasinLe: '2026-12-01T22:00:00Z' } };
  assert.deepEqual(
    [porteEspn({ ...cartagena, fin: null, entree: ecrite, espn: coupee(sans), passe: 'P9' })].map((y) => [y.verdict, y.action, y.observation]),
    [['non-controle', 'aucune', 'non-lu']]
  );
  // Rouge connu : sans la règle, l'absence est comptée.
  const sansGarde = await mutant((s) => sansLaLigne(s, '// [LISTE COUPEE]'));
  const r = sansGarde.porteEspn({ ...cartagena, espn: coupee(sans), passe: 'P1' });
  assert.deepEqual([r.observation, r.apres.passesSansConfirmation], ['absente', 1], 'rouge : une absence comptée dans une liste peut-être coupée');
});
