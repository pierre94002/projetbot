/**
 * joueurs365Lecteurs.test.mjs — lot E2b-1 (consigne e2b/consignes/C-1-E2b-1.md T23, T35, T45, T46 ; amendement A, T46) :
 * le déroulé d'E2b lu par son lecteur (leagueBenchmarks.js), les copies de scoreAudit.js et dataHealth.js comparées en
 * texte, la pureté du module, ses constantes.
 *   node --test test/joueurs365Lecteurs.test.mjs        (depuis server/)
 *
 * Sans base, sans réseau. T23 importe leagueBenchmarks.js avec MATCH_STATS_DB vers un chemin absent, et vérifie que rien
 * n'y est créé. Chaque essai commence par une assertion qui rougit sur la coquille du module (C-1 § 6.3).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { finDeMatch365 } from '../src/data/sources365/finsDeMatch.js';
import * as J from '../src/data/sources365/joueurs365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ICI, '..', 'src');
const FEUILLES = path.join(ICI, '..', 'data', 'fixtures', '365');
const feuille = (gameId) => JSON.parse(fs.readFileSync(path.join(FEUILLES, `feuille-${gameId}.json`), 'utf8'));
const lire = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
const lignes = (rel, a, b) => lire(rel).split('\n').slice(a - 1, b).join('\n');
const sansBlanc = (s) => String(s).replace(/\s+/g, '');
const MODULE = 'data/sources365/joueurs365.js';
const LE = '2026-12-22T10:00:00.000Z';

function traduire(rep) {
  const fin = finDeMatch365(rep.game);
  const effectifs = {};
  for (const side of ['home', 'away']) {
    const comp = side === 'home' ? rep.game.homeCompetitor : rep.game.awayCompetitor;
    effectifs[side] = comp.lineups.members.filter((lm) => lm.statusText !== 'Management').map((lm) => {
      const m = rep.game.members.find((x) => x.id === lm.id);
      return { player_id: `fotmob-9${lm.id}`, name: m?.name ?? null, shirt_number: m?.jerseyNumber ?? null, date: '2026-11-01' };
    });
  }
  const ctx = {
    rangee: { matchKey: `essai-${rep.game.id}`, gameId: rep.game.id, league: 'essai', date: String(rep.game.startTime).slice(0, 10), score: fin.scoreFinal, reason: fin.reason ?? null, controle: 'espn', events: null, lineups: null },
    effectifs, corrections: J.lireCorrections([]), fusions: new Map(), nomsFotmob: new Map(), le: LE, revision: 1
  };
  return J.traduireFeuille365(J.extraireFeuille365(rep)?.extrait, ctx);
}

// ============================================================================= T23 : le déroulé lu par valeursDUneRencontre
const ABSENT = path.join(os.tmpdir(), 'joueurs365-t23-chemin-absent');
async function lecteur() {
  assert.equal(fs.existsSync(ABSENT), false, `${ABSENT} existe déjà`);
  process.env.MATCH_STATS_DB = path.join(ABSENT, 'match-stats.db');
  const L = await import(pathToFileURL(path.join(SRC, 'data', 'db', 'leagueBenchmarks.js')).href);
  return L.valeursDUneRencontre;
}

test('T23. témoin RÉEL 4898890 (Ended, un penalty marqué à la 70e) : valeursDUneRencontre compte le penalty du déroulé d E2b ; rien créé au chemin de MATCH_STATS_DB', async () => {
  const rep = feuille(4898890);
  const plan = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const valeurs = await lecteur();
  const events = JSON.parse(plan.deroule.texte);
  const v = valeurs({ homeGoals: rep.game.homeCompetitor.score, awayGoals: rep.game.awayCompetitor.score, events });
  assert.deepEqual([v.penalties, v.buts_1re_mt, v.buts_2e_mt], [1, 2, 3]);
  assert.equal(fs.existsSync(ABSENT), false);
});

test('T23. jumeau RÉEL 4898890, detail ôté du penalty : 0 penalty', async () => {
  const rep = feuille(4898890);
  const plan = traduire(rep);
  assert.equal(plan.etat, 'ecrit');
  const valeurs = await lecteur();
  const events = JSON.parse(plan.deroule.texte);
  const pen = events.find((e) => e.type === 'goal' && e.penalty === true);
  assert.equal(pen.detail, 'Penalty');
  const avec = valeurs({ homeGoals: rep.game.homeCompetitor.score, awayGoals: rep.game.awayCompetitor.score, events });
  delete pen.detail;
  const sans = valeurs({ homeGoals: rep.game.homeCompetitor.score, awayGoals: rep.game.awayCompetitor.score, events });
  assert.deepEqual([avec.penalties, sans.penalties], [1, 0]);
  assert.equal(fs.existsSync(ABSENT), false);
});

// ============================================================================= T35 : les copies, au blanc près
test('T35. témoin : gardiensContredisent = scoreAudit.js:191-195, décision de jugerLesButeurs = :211-215, MINUTES_MAX = dataHealth.js:160, au blanc près', () => {
  const module = sansBlanc(lire(MODULE));
  const g = lignes('data/db/scoreAudit.js', 191, 195);
  const j = lignes('data/db/scoreAudit.js', 211, 215);
  assert.ok(module.includes(sansBlanc(g)), 'gardiensContredisent recopié');
  assert.ok(module.includes(sansBlanc(j)), 'jugerLesButeurs recopié (sa décision)');
  assert.match(g, /^function gardiensContredisent\(gardiens, marques\) \{\n[\s\S]+\n\}$/);
  assert.match(j, /^ {2}const manque = marques - credites - cscAdverses;\n[\s\S]+\n {2}if \(gardiensContredisent\(gardiensAdverses, marques\)\) \{$/);
  const m = /^export const MINUTES_MAX = (\d+);$/.exec(lignes('data/db/dataHealth.js', 160, 160));
  assert.ok(m, 'dataHealth.js:160');
  assert.equal(J.MINUTES_MAX_JOUEURS_365, Number(m[1]));
  assert.ok(module.includes(sansBlanc(`export const MINUTES_MAX_JOUEURS_365 = ${m[1]};`)));
});

test('T35. jumeau : un caractère changé dans chaque copie : plus trouvée', () => {
  const module = sansBlanc(lire(MODULE));
  const g = lignes('data/db/scoreAudit.js', 191, 195);
  const j = lignes('data/db/scoreAudit.js', 211, 215);
  assert.ok(module.includes(sansBlanc(g)) && module.includes(sansBlanc(j)));
  for (const [texte, ancien, nouveau] of [[g, 'conceded <', 'conceded <='], [g, '!==', '==='], [g, 'gkJoue <= 1', 'gkJoue <= 2'], [j, 'manque === 1', 'manque === 2'], [j, 'manque < 0', 'manque <= 0']]) {
    const faux = texte.replace(ancien, nouveau);
    assert.notEqual(faux, texte, ancien);
    assert.equal(module.includes(sansBlanc(faux)), false, `${ancien} → ${nouveau}`);
  }
  assert.equal(module.includes(sansBlanc('export const MINUTES_MAX_JOUEURS_365 = 151;')), false);
});

// ============================================================================= T45 : pur
const IMPORTS_PERMIS = [
  "import { finDeMatch365 } from './finsDeMatch.js';",
  "import { competitionDe365 } from './competitions365.js';",
  "import { createHash } from 'node:crypto';"
];
// E2b-1b (n° 15, M-11) : aussi `Date(` sans new, `performance`, `crypto.`, `Intl`, `toLocale`.
const INTERDITS = [/\bfetch\b/, /\brequire\b/, /process\.env/, /\bprocess\b/, /Date\.now/, /new\s+Date\s*\(\s*\)/, /Math\.random/, /\bfs\b/, /\bimport\s*\(/, /\bglobalThis\b/,
  /(?<!new\s*)\bDate\s*\(/, /\bperformance\b/, /\bcrypto\./, /\bIntl\b/, /toLocale/];
const fautes = (texte) => INTERDITS.filter((re) => re.test(texte)).map(String);
const importsDe = (texte) => texte.split('\n').filter((l) => /^\s*import\b/.test(l) || /\bfrom\s+['"]/.test(l));

test('T45. témoin : trois imports permis, ni fetch, require, process.env, Date.now, new Date(), Math.random, fs', () => {
  const texte = lire(MODULE);
  assert.deepEqual(importsDe(texte), IMPORTS_PERMIS);
  assert.deepEqual(fautes(texte), []);
  assert.equal(texte.includes('\r'), false, 'fins de ligne LF');
});

test('T45. jumeau : le module mutant avec Date.now() (et chaque interdit) : rouge', () => {
  const texte = lire(MODULE);
  assert.deepEqual(importsDe(texte), IMPORTS_PERMIS);
  assert.deepEqual(fautes(texte), []);
  for (const ajout of ['const t = Date.now();', 'const t = new Date();', 'const x = Math.random();', "const f = await fetch('x');", "const f = require('x');", 'const e = process.env.X;', "import fs from 'node:fs';",
    'const t = Date();', 'const t = Date ();', 'const t = performance.now();', 'const u = crypto.randomUUID();', "const n = new Intl.NumberFormat('fr-FR');", 'const s = (1).toLocaleString();']) {
    const mutant = texte.replace('\nexport function classerRangee365', `\n${ajout}\nexport function classerRangee365`);
    assert.notEqual(mutant, texte);
    assert.ok(fautes(mutant).length > 0 || importsDe(mutant).length !== IMPORTS_PERMIS.length, ajout);
  }
});

// ============================================================================= T46 : les constantes (R42, R44)
const CONSTANTES = {
  JOUEURS_365_EN_SERVICE: false,
  RATTRAPAGE_JOUEURS_365_EN_SERVICE: false,
  MISE_EN_SERVICE_JOUEURS_365: '',
  DEBUT_JOUEURS_365: '2026-11-30',
  BORNE_DETTE_JOUEURS_365: '2027-01-28T23:00:00.000Z',
  FRONTIERE_JOUEURS_365_JOURS: 2,
  FIN_EFFECTIF_365: '2026-11-30',
  FENETRE_EFFECTIF_365_JOURS: 365,
  FIN_REGLE_EFFECTIF_365: '2027-11-30',
  FEUILLES_PAR_PASSE_JOUEURS_365: 20,
  REQUETES_PAR_JOUR_JOUEURS_365: 160,
  ESSAIS_MAX_JOUEURS_365: 2,
  DELAI_REPRISE_JOUEURS_365_MS: 86_400_000,
  GARDE_EXTRAITS_365_JOURS: 30,
  REVISION_JOUEURS_365: 1,
  MINUTES_MAX_JOUEURS_365: 150
};
const LISTES = {
  PARTICULES_NOMS_365: ['de', 'da', 'do', 'dos', 'das', 'del', 'della', 'di', 'van', 'von', 'der', 'den', 'le', 'la', 'el', 'al', 'bin', 'ibn', 'delle', 'dello', 'degli', 'dalla', 'ter', 'ten', 'vande', 'vanden', 'vander', 'los', 'las', 'du', 'des'],
  SUFFIXES_NOMS_365: ['junior', 'jr', 'filho', 'neto', 'sobrinho', 'hijo'],
  FAUX_ZEROS_JOUEURS_365: ['shots', 'shots_on_target', 'duels_won', 'duels_total', 'xg', 'xa', 'xgot', 'xg_non_penalty'],
  MOTIFS_JOUEURS_365: ['feuille-autre', 'hors-champ', 'fin-non-sure', 'fin-differente', 'score-different', 'sans-composition', 'buts-incomplets', 'deroule-score', 'buts-discordants', 'onze', 'minutes', 'gardiens',
    'gardien-non-designe', 'gardien', 'gardien-entre', 'gardiens-douteux', 'buteur', 'aucun-reconnu', 'controle-du-matin', 'score-corrige', 'fin-changee', 'divergent',
    // Amendement D, règle 30 : le motif second, à la fin.
    'passes-discordantes']
};
const COLONNES = [
  ['player_id', 1], ['player_key', 1], ['name', 1], ['shirt_number', 1], ['starter', 1], ['subbed_in', 1], ['sub_in_minute', 1], ['sub_out_minute', 1], ['ord', 1], ['minutes', 1],
  ['goals', 1], ['assists', 1], ['own_goals', 1], ['position', 1], ['goals_conceded', 1], ['key_passes', 1], ['recoveries', 1],
  ['rating', null], ['x', null], ['y', null], ['yellow_cards', null], ['red_cards', null], ['shots', null], ['shots_on_target', null], ['duels_won', null], ['duels_total', null],
  ['xg', null], ['xa', null], ['xgot', null], ['goals_prevented', null], ['xg_non_penalty', null], ['passes', null], ['crosses', null], ['tackles', null]
];
// Amendement C, règle 19 : `empreinteDesCorrections` (décision 3 de l'orchestrateur, 22/12/2026).
const EXPORTS = ['aReprendreJoueurs365', 'classerRangee365', 'cleDuNom', 'effectifDuClub', 'empreinteDeLigne', 'empreinteDesCorrections', 'extraireFeuille365', 'lireCorrections', 'marqueJoueurs365', 'motifDeRetrait',
  'motsDuNom', 'ordreDuCamp', 'plier', 'reconnaitre', 'traduireFeuille365', 'COLONNES_JOUEURS_365', ...Object.keys(CONSTANTES), ...Object.keys(LISTES)].sort();
/** Les écarts d'un module (ou d'une copie retouchée) aux constantes de R42, R44 et de l'amendement A. */
function ecarts(M) {
  const e = [];
  for (const [k, v] of Object.entries(CONSTANTES)) if (M[k] !== v) e.push(k);
  for (const [k, v] of Object.entries(LISTES)) if (!Object.isFrozen(M[k]) || JSON.stringify(M[k]) !== JSON.stringify(v)) e.push(k);
  const c = M.COLONNES_JOUEURS_365;
  if (!Object.isFrozen(c) || !Array.isArray(c) || !c.every((x) => Object.isFrozen(x)) || JSON.stringify(c.map((x) => [x.colonne, x.revision])) !== JSON.stringify(COLONNES)) e.push('COLONNES_JOUEURS_365');
  if ('EXTINCTION_VOIE_NUMERO_365' in M) e.push('EXTINCTION_VOIE_NUMERO_365');
  if ('unMotCommun' in M) e.push('unMotCommun');
  return e;
}

test('T46. témoin : chaque constante, les deux listes dans l ordre, les motifs, la table des colonnes ; pas d EXTINCTION_VOIE_NUMERO_365', () => {
  assert.deepEqual(ecarts(J), []);
  assert.deepEqual(Object.keys(J).sort(), EXPORTS);
  assert.equal(J.PARTICULES_NOMS_365.length, 31);
  assert.equal(J.SUFFIXES_NOMS_365.length, 6);
  assert.equal(J.COLONNES_JOUEURS_365.filter((x) => x.revision !== null).every((x) => x.revision <= J.REVISION_JOUEURS_365), true);
});

test('T46. jumeau : une valeur changée, une particule ôtée, une colonne avancée : rouge', () => {
  assert.deepEqual(ecarts(J), []);
  assert.deepEqual(ecarts({ ...J, ESSAIS_MAX_JOUEURS_365: 3 }), ['ESSAIS_MAX_JOUEURS_365']);
  assert.deepEqual(ecarts({ ...J, BORNE_DETTE_JOUEURS_365: '2027-01-28T22:00:00.000Z' }), ['BORNE_DETTE_JOUEURS_365']);
  assert.deepEqual(ecarts({ ...J, PARTICULES_NOMS_365: Object.freeze(J.PARTICULES_NOMS_365.filter((p) => p !== 'van')) }), ['PARTICULES_NOMS_365']);
  assert.deepEqual(ecarts({ ...J, SUFFIXES_NOMS_365: [...J.SUFFIXES_NOMS_365] }), ['SUFFIXES_NOMS_365']);
  const avancee = Object.freeze(J.COLONNES_JOUEURS_365.map((x) => (x.colonne === 'shots' ? Object.freeze({ ...x, revision: 1 }) : x)));
  assert.deepEqual(ecarts({ ...J, COLONNES_JOUEURS_365: avancee }), ['COLONNES_JOUEURS_365']);
  assert.deepEqual(ecarts({ ...J, EXTINCTION_VOIE_NUMERO_365: '2026-11-30' }), ['EXTINCTION_VOIE_NUMERO_365']);
});
