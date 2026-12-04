/**
 * enveloppe365.mjs — l'enveloppe des essais d'intégration I1, I3 et I4 du branchement 365Scores (lot C-5 ; conception
 * C-E1, annexe F.2 [rel-17]). Aide d'essai, jamais du code serveur. LANCÉE PAR L'ORCHESTRATEUR, jamais par un agent :
 * elle recopie une base et l'essai qu'elle lance l'ouvre.
 *
 *   node server/test/aides/enveloppe365.mjs i1Passe365 [--temoin-fotmob]
 *   node server/test/aides/enveloppe365.mjs i3Reglement365
 *   node server/test/aides/enveloppe365.mjs i4Juge365 [--temoin-heure]
 *   node server/test/aides/enveloppe365.mjs g2Enregistreurs365 [--temoin-ouvert]   (lot C-6, annexe G.2)
 * (depuis le dossier du code de la piste : C:\Users\PC\CoteMaster\bac-a-sable\pistes\p-365\code)
 *
 * Ce qu'elle fait, dans l'ordre (elle REFUSE DE DÉMARRER au moindre doute, avant toute copie) :
 *  1. la piste est sous %USERPROFILE%\CoteMaster\bac-a-sable et hors OneDrive ; la base source aussi
 *     (CM_ENVELOPPE_BASE_SOURCE, sinon bac-a-sable\mesure-365\magasin-2026-12-02.db) ;
 *  2. un dossier neuf <piste>\essais-tmp\<essai>-<horodatage>\ : la copie de la base (avec ses -wal / -shm s'ils
 *     existent : copiés, jamais déplacés), le relevé réseau, le runtime d'après ;
 *  3. server\data\runtime de la piste est mis de côté (renommé) et remplacé par un runtime de COPIES : season-calendar,
 *     match-results, refresh-status, bets, predictions (CM_ENVELOPPE_RUNTIME_SOURCE, sinon bac-a-sable\mesure-365\
 *     runtime) ; le repère `sauvegarde` du jour est posé dans la copie de refresh-status.json (l'étape n'est pas due) ;
 *  4. l'essai tourne dans un processus enfant : MATCH_STATS_DB = la copie, les variables de F.2, les clés des API
 *     vidées, `NODE_OPTIONS=--import=espion365.mjs` (enfants compris) ; I1 rejoue la nuit du 02 au 03/12 (horloge
 *     décalée jusqu'au 03/12 03:30Z, juste après les relevés de fixtures-02-12 et fixtures-trou) ;
 *  5. à la fin, toujours : le runtime de l'essai est rangé dans le dossier de l'essai, celui de la piste est remis.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..', '..');
const SERVEUR = path.join(CODE, 'server');
const PISTE = path.dirname(CODE);
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const ESSAIS = Object.freeze({ i1Passe365: { horloge: '2026-12-03T03:30:00.000Z' }, i3Reglement365: {}, i4Juge365: {}, g2Enregistreurs365: {} });
const FICHIERS_RUNTIME = Object.freeze(['season-calendar.json', 'match-results.json', 'refresh-status.json', 'bets.json', 'predictions.json']);
const CLES_VIDEES = Object.freeze(['ANTHROPIC_API_KEY', 'APIFY_API_TOKEN', 'API_FOOTBALL_KEY', 'CLAUDE_CODE_OAUTH_TOKEN', 'FOOTBALL_DATA_API_KEY', 'ODDS_API_KEY', 'SPORTMONKS_API_KEY']);

const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const refuser = (pourquoi) => {
  console.error(`enveloppe365 REFUSE DE DÉMARRER : ${pourquoi}`);
  process.exit(2);
};

const [essai, ...options] = process.argv.slice(2);
if (!ESSAIS[essai]) refuser(`essai inconnu « ${essai} » (attendu : ${Object.keys(ESSAIS).join(', ')})`);
const temoinFotmob = options.includes('--temoin-fotmob');
if (temoinFotmob && essai !== 'i1Passe365') refuser('--temoin-fotmob ne vaut que pour i1Passe365 (T6b)');
// Le témoin rouge d'I4 (reprise 1 du lot C-5, décision 11) : l'heure des 5 rangées effacée, I4 doit dire « heureInconnue ».
const temoinHeure = options.includes('--temoin-heure');
if (temoinHeure && essai !== 'i4Juge365') refuser('--temoin-heure ne vaut que pour i4Juge365');
// Le témoin rouge de G.2 (lot C-6) : FotMob forcé ouvert, la ligne « direct » ne doit plus porter la raison du lot C-6.
const temoinOuvert = options.includes('--temoin-ouvert');
if (temoinOuvert && essai !== 'g2Enregistreurs365') refuser('--temoin-ouvert ne vaut que pour g2Enregistreurs365');
const optionsInconnues = options.filter((o) => !['--temoin-fotmob', '--temoin-heure', '--temoin-ouvert'].includes(o));
if (optionsInconnues.length) refuser(`option(s) inconnue(s) : ${optionsInconnues.join(' ')}`);
if (!sousLeBac(PISTE) || /onedrive/i.test(PISTE)) refuser(`la piste ${PISTE} n'est pas sous ${BAC} (ou est sous OneDrive)`);
const baseSource = path.resolve(process.env.CM_ENVELOPPE_BASE_SOURCE || path.join(BAC, 'mesure-365', 'magasin-2026-12-02.db'));
if (!sousLeBac(baseSource) || /onedrive/i.test(baseSource)) refuser(`la base source ${baseSource} n'est pas sous ${BAC}`);
if (!fs.existsSync(baseSource)) refuser(`la base source ${baseSource} n'existe pas`);
const runtimeSource = path.resolve(process.env.CM_ENVELOPPE_RUNTIME_SOURCE || path.join(BAC, 'mesure-365', 'runtime'));
if (!sousLeBac(runtimeSource) || /onedrive/i.test(runtimeSource)) refuser(`le runtime source ${runtimeSource} n'est pas sous ${BAC}`);
const manquants = FICHIERS_RUNTIME.filter((f) => !fs.existsSync(path.join(runtimeSource, f)));
if (manquants.length) refuser(`il manque dans ${runtimeSource} : ${manquants.join(', ')}`);
const fixtures = path.join(SERVEUR, 'data', 'fixtures');
if (!fs.existsSync(path.join(fixtures, '365', 'index.json'))) refuser(`${fixtures}\\365\\index.json manque (README-I1.md)`);

// --- Le dossier de l'essai et la copie de la base ------------------------------------------------------------------
const horodatage = new Date().toISOString().replace(/[:.]/g, '-');
const dossier = path.join(PISTE, 'essais-tmp', `${essai}-${horodatage}`);
fs.mkdirSync(path.join(dossier, 'base'), { recursive: true });
const base = path.join(dossier, 'base', 'match-stats.db');
for (const suffixe of ['', '-wal', '-shm']) {
  if (fs.existsSync(baseSource + suffixe)) fs.copyFileSync(baseSource + suffixe, base + suffixe);
}
const releve = path.join(dossier, 'releve-reseau.jsonl');
fs.writeFileSync(releve, '');

// --- Le runtime de copies (celui de la piste mis de côté, remis à la fin) -------------------------------------------
const runtime = path.join(SERVEUR, 'data', 'runtime');
const runtimeDeCote = path.join(SERVEUR, 'data', `runtime.de-cote-${horodatage}`);
const avait = fs.existsSync(runtime);
if (avait) fs.renameSync(runtime, runtimeDeCote);
let code = 1;
try {
  fs.mkdirSync(runtime, { recursive: true });
  for (const f of FICHIERS_RUNTIME) fs.copyFileSync(path.join(runtimeSource, f), path.join(runtime, f));
  const horlogeEssai = ESSAIS[essai].horloge ? Date.parse(ESSAIS[essai].horloge) : Date.now();
  const statut = JSON.parse(fs.readFileSync(path.join(runtime, 'refresh-status.json'), 'utf8'));
  statut.stepsLastSuccess = { ...(statut.stepsLastSuccess ?? {}), sauvegarde: new Date(horlogeEssai).toISOString() };
  statut.running = false;
  fs.writeFileSync(path.join(runtime, 'refresh-status.json'), JSON.stringify(statut, null, 2));

  const env = {
    ...process.env,
    CM_ENVELOPPE: '365',
    CM_ENVELOPPE_DOSSIER: dossier,
    MATCH_STATS_DB: base,
    AUTO_AI_ANALYSIS: 'false',
    FREE_ODDS: 'false',
    FREE_ODDS_BACKFILL: 'false',
    ENREGISTREURS: 'false',
    CM_SAUVEGARDE_HORS_DISQUE: 'aucune',
    MATCH_STATS_AUTO_REFRESH: 'false',
    NODE_OPTIONS: `--import=${pathToFileURL(path.join(ICI, 'espion365.mjs')).href}`,
    CM_ESPION_RELEVE: releve,
    CM_ESPION_FIXTURES: fixtures,
    CM_ESPION_DECALAGE_MS: ESSAIS[essai].horloge ? String(horlogeEssai - Date.now()) : '0',
    CM_I1_TEMOIN: temoinFotmob ? 'fotmob' : '',
    CM_I4_TEMOIN: temoinHeure ? 'heure' : '',
    CM_G2_TEMOIN: temoinOuvert ? 'ouvert' : ''
  };
  for (const k of CLES_VIDEES) env[k] = '';
  console.log(`enveloppe365 : ${essai}${temoinFotmob ? ' (témoin FotMob)' : ''}${temoinHeure ? ' (témoin de l’heure effacée)' : ''}${temoinOuvert ? ' (témoin FotMob ouvert)' : ''} ; base ${base} ; relevé ${releve}`);
  const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', path.join('server', 'test', `${essai}.test.mjs`)], { cwd: CODE, env, stdio: 'inherit' });
  code = r.status ?? 1;
} finally {
  // Toujours : le runtime de l'essai rangé dans son dossier, celui de la piste remis tel quel.
  try {
    if (fs.existsSync(runtime)) fs.renameSync(runtime, path.join(dossier, 'runtime-apres'));
  } finally {
    if (avait) fs.renameSync(runtimeDeCote, runtime);
  }
}
const lignes = fs.readFileSync(releve, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const parHote = {};
for (const l of lignes) parHote[`${l.hote} (${l.issue})`] = (parHote[`${l.hote} (${l.issue})`] ?? 0) + 1;
console.log(`enveloppe365 : relevé réseau — ${JSON.stringify(parHote)} ; dossier ${dossier}`);
process.exit(code);
