/**
 * Lot D-2b (14/12/2026), conception D v2 § 8.2, additif v3 A4, A5 et B22 — les deux OUTILS DE RETOUR
 * (server/scripts/classements365-export.mjs et classements365-remise.mjs) SUR DES BASES SQLITE JETABLES.
 * Essai d'INTÉGRATION : écrit par l'agent du lot D-2b SANS être lancé ; lancé par l'orchestrateur SEUL, depuis le dossier du
 * code de la piste p-365 :
 *   NODE_OPTIONS=--import=file:///C:/Users/PC/CoteMaster/bac-a-sable/pistes/p-365/essais-tmp/cal/garde-paris.mjs node --test server/test/classements365Outils.test.mjs
 * Les bases sont créées dans <piste>\essais-tmp\classements365-outils-<horodatage>\ (une par cas), puis effacées quand tout
 * est vert (gardées sinon, pour être regardées). L'essai REFUSE DE DÉMARRER si ce dossier n'est pas un
 * essais-tmp\classements365-outils-<horodatage> sous %USERPROFILE%\CoteMaster\bac-a-sable (modèle :
 * classements365Magasin.test.mjs). Les outils tournent avec leurs VRAIES ouvertures (node:sqlite) sur ces bases ; la « vraie
 * base » qu'ils protègent est un chemin FABRIQUÉ du dossier (jamais le vrai fichier) ; les ports sont des sondes FABRIQUÉES
 * (aucune connexion), sauf T170 (lot D-2c : la vraie sonde, vers le serveur de l'essai seulement) ; la constante de D est
 * passée fausse pour la remise pour de vrai. Aucun réseau (`fetch` lève).
 * Le schéma est le VRAI (openDb du magasin, table des marques comprise), puis la base est fermée proprement : ni -wal ni -shm.
 * Témoins :
 *   T87 (R) — une table relevée le 02/12 → `export:table-apres-30-11` qui la nomme, aucune sortie (jumeau : toutes au 30/11
 *         → l'export écrit).
 *   T88 — l'export (« immutable ») ne crée ni -wal ni -shm à côté de la copie, même en mode WAL (à blanc et pour de vrai).
 *   T89 — l'export écrit : sha1 notés = sha1 recalculés = ceux des `rows` de la base ; une table par ligne de la base.
 *   T90 — la remise pour de vrai : une table écrite par D, Liga MX seulement déplacée (−1 → 1), une table neuve → la base
 *         égale l'export, 0 marque, code 0.
 *   T91 (R) — une table changée par un autre (`rows` changés, marque périmée) → `remise:table-changee` qui la nomme, base
 *         inchangée, code 2 (jumeau : T90).
 *   T92 — à blanc (le défaut), sur la base de T90 → le plan dit 1 écrite, 1 déplacée, 1 neuve ; base inchangée, code 0.
 *   T93 — une faute injectée (le plan amputé d'une table) → contrôle final rouge, ROLLBACK, base inchangée, code 1.
 * Lot D-2c (14/12/2026, constats R et P de la relecture Fable du lot D-2b ; écrits par l'agent du lot D-2c SANS être lancés) :
 *   T167 (R) — estLaVraieBase SUR LE DISQUE : une jonction vers le dossier de la « vraie base » (un fichier du dossier de
 *         l'essai) et un lien physique vers elle → la remise à blanc refuse `remise:vraie-base-a-blanc`, la « vraie base » à
 *         l'octet, ni -wal ni -shm (jumeau : une copie du fichier → une base du bac, code 0).
 *   T168 (R) — busy_timeout : l'ouverture en écriture de la remise pose 5000 (lu dans la base ouverte) ; une base tenue par
 *         une autre connexion (BEGIN IMMEDIATE) → la remise pour de vrai attend environ 5 s puis `remise:base-occupee`, code
 *         2, rien d'écrit (jumeau : la base relâchée → code 0, la base égale l'export).
 *   T169 — la remise POUR DE VRAI sur une base sans table des marques (base d'avant D) : COMMIT, code 0, jamais un DELETE sur
 *         la table absente (jumeau : la même base avec sa table des marques → code 0, 0 marque).
 *   T170 (R) — la VRAIE sonderPort sur un serveur de l'essai (port 0, jamais 4000 ni 5173), sur 127.0.0.1 puis ::1 : ouvert
 *         → « repond », refermé dans l'essai → « ferme » ; serveurFerme le dit aussi. SEULES connexions de l'essai : en
 *         boucle locale, vers son propre serveur.
 *   T171 (P) — les deux outils LANCÉS (node) à travers une jonction vers server\scripts : une option inconnue → leur REFUS,
 *         code 2, jamais une sortie muette en code 0 (jumeau : par le chemin direct, la même réponse). Rien n'est ouvert.
 *   Les jonctions et le lien physique sont faits dans le dossier de l'essai et retirés dans l'essai (la jonction seule :
 *   jamais sa cible, vérifiée intacte).
 * Lot D-2d (14/12/2026, constats Q, T et U de la relecture Fable du lot D-2c ; écrits par l'agent du lot D-2d SANS être
 * lancés) :
 *   T183 (R) — la remise POUR DE VRAI, une « vraie base » de l'essai en WAL avec un -wal NON VIDE (tenu par une connexion
 *         de l'essai, checkpoint automatique coupé) et une copie SANS -wal → `remise:copie-incomplete`, code 2, la « vraie
 *         base » (.db et -wal) à l'octet, rien de créé à côté de la copie (jumeau : le trio copié → les sha1 du .db et du
 *         -wal égaux, la ligne « Copie : … octet pour octet (sha1 comparés : …) », puis l'export, faux exprès, refusé :
 *         `remise:export-illisible`, rien d'écrit). Le -wal n'est JAMAIS fabriqué à la main : c'est SQLite qui l'écrit.
 *   T184 (R) — la remise POUR DE VRAI, la copie qui EST la base (par une jonction vers son dossier, puis par un lien
 *         physique) → `remise:copie-est-la-base`, code 2, la « vraie base » à l'octet (jumeau : une vraie copie → les
 *         contrôles passent, l'export faux exprès refusé `remise:export-illisible`).
 *   T185 — le nettoyage du `before` (constat U) sur un essais-tmp FABRIQUÉ dans le dossier de l'essai : les jonctions
 *         `NN-t167-jonction` / `NN-t171-jonction` (et un dossier VIDE du même nom) retirées SEULES ; leur cible intacte ;
 *         un dossier du même nom NON VIDE, une jonction d'un autre nom et une jonction dans un dossier frère mal nommé
 *         laissés.
 * Lot D-2e (14-15/12/2026, constats L et Q de la relecture Fable du lot D-2d ; écrits par l'agent du lot D-2e SANS être
 * lancés) :
 *   T192 (L) (R) — la remise POUR DE VRAI, une « vraie base » de l'essai et une copie de MÊME TAILLE dont UN octet diffère
 *         (l'identifiant d'application de l'en-tête SQLite, octet 71 : les tables restent égales, seul le sha1 peut le
 *         voir) → `remise:copie-differente` (sha1 du .db), la « vraie base » et la copie à l'octet, ni -wal, ni -shm, ni
 *         -journal (jumeau : la copie exacte → sha1 égaux, refus suivant `remise:export-illisible`). Puis la sortie de
 *         l'export par une VRAIE jonction vers le dossier de la « vraie base » → `export:sortie-refusee`, rien d'écrit dans
 *         ce dossier (jumeau : une jonction vers un autre dossier de l'essai → l'export écrit, à travers elle).
 * Lot D-2f (15/12/2026, constat e-D de la relecture Fable du lot D-2e ; écrit par l'agent du lot D-2f SANS être lancé) :
 *   T198 (e-D) (R) — l'export POUR DE VRAI avec son vrai écrivain : le temporaire relu AVANT le renommage ; relu différent
 *         (texte changé à la lecture, rien d'écrit par l'essai) → `export:relecture-differente`, code 1, rien sous le nom
 *         final, aucun temporaire laissé (jumeau : conforme → le temporaire relu, puis le fichier final ; « Écrit »).
 * JAMAIS DEUX LANCEMENTS À LA FOIS (lot D-2e, constat Q) : le `before` de chaque lancement retire les jonctions
 * `NN-tNNN-jonction` de TOUS les dossiers frères essais-tmp\classements365-outils-<17 chiffres>, y compris celles d'un
 * lancement qui tourne ENCORE (ses T167, T171, T184 ou T192 rougiraient alors à tort, et ses jonctions disparaîtraient sous
 * lui). Un seul lancement à la fois, listes de mutants comprises (mutants-raison.cjs relance cet essai une fois par mutant :
 * jamais pendant un autre lancement de cet essai).
 * MISE EN GARDE (lot D-2d, constat U) : un lancement TUÉ en cours de route (Ctrl+C, fenêtre fermée, délai d'outil) peut
 * laisser, dans un dossier essais-tmp\classements365-outils-<17 chiffres>, des JONCTIONS nommées `NN-t167-jonction`,
 * `NN-t171-jonction`, `NN-t184-jonction` ou `NN-t192-jonction` (lot D-2e), qui pointent vers un dossier de l'essai ou vers
 * server\scripts. Ne JAMAIS effacer un tel dossier à la main avec un effacement récursif qui peut suivre les jonctions
 * (`rm -rf`, `Remove-Item -Recurse`) :
 * il pourrait vider leur CIBLE (server\scripts). Il suffit de relancer l'essai : son `before` retire d'abord ces
 * jonctions, ELLES SEULES (lstat : lien ou jonction → `unlink` ; dossier vide → `rmdir` non récursif ; tout le reste
 * laissé et nommé dans la sortie), jamais leur cible ; le dossier, vidé de ses jonctions, peut ensuite être regardé.
 * Règles : le nom de chaque essai commence par son numéro ; un témoin de refus (R) vérifie le motif exact, que rien n'est
 * écrit et son jumeau positif.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
// L'horodatage à la milliseconde : deux lancements de suite (les mutants) n'ont jamais le même dossier.
const HORODATAGE = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
const DOSSIER = path.join(path.dirname(CODE), 'essais-tmp', `classements365-outils-${HORODATAGE}`);
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
const reelSousLeBac = (() => {
  try {
    return sousLeBac(fs.realpathSync.native(path.dirname(DOSSIER)));
  } catch {
    return false;
  }
})();
const dossierAccepte = () => sousLeBac(DOSSIER) && reelSousLeBac && path.basename(path.dirname(DOSSIER)) === 'essais-tmp'
  && /^classements365-outils-\d{17}$/.test(path.basename(DOSSIER)) && !/onedrive/i.test(DOSSIER);
// LE REFUS DE DÉMARRER, avant tout import du magasin ou des outils : ailleurs, ce pourrait être la vraie base.
if (!dossierAccepte()) {
  throw new Error(`classements365Outils refuse de démarrer : ${DOSSIER} n'est pas un dossier essais-tmp\\classements365-outils-<horodatage> sous ${BAC}`);
}
globalThis.fetch = async () => {
  throw new Error('classements365Outils.test : aucun réseau');
};

const M = await import('../src/data/db/matchStatsDb.js');
const X = await import('../scripts/classements365-export.mjs');
const R = await import('../scripts/classements365-remise.mjs');
const { DatabaseSync } = await import('node:sqlite');

const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');
const LE_30_11 = '2026-11-30T22:30:43.329Z';
const ECRITE_PAR_D = '2026-12-14T23:31:00.000Z';
const S = 2026;
// La « vraie base » que les outils protègent : un chemin FABRIQUÉ du dossier, jamais créé.
const FAUSSE_VRAIE = path.join(DOSSIER, 'fausse-vraie', 'match-stats.db');
const muet = () => {};
const tousFermes = () => 'ferme';

const ouvertes = [];
let numero = 0;
let lances = 0;
let vertes = 0;

/** Un fichier neuf du dossier de l'essai (base ou export), jamais ailleurs. */
function fichier(nom) {
  const f = path.join(DOSSIER, `${String(++numero).padStart(2, '0')}-${nom}`);
  assert.equal(path.dirname(f), DOSSIER, `fichier refusé hors du dossier de l'essai : ${f}`);
  assert.ok(dossierAccepte() && sousLeBac(f) && !/onedrive/i.test(f), `fichier refusé : ${f}`);
  return f;
}

/**
 * Une base neuve au VRAI schéma (openDb du magasin), ses tables posées (FABRIQUÉES), ses marques ; puis fermée proprement :
 * ni -wal ni -shm. `wal` faux : repassée en journal ordinaire (comme une copie décompressée de la sauvegarde de nuit).
 */
function nouvelleBase(nom, { tables = [], marques = [], wal = false } = {}) {
  const file = fichier(`${nom}.db`);
  const db = M.openDb({ file });
  ouvertes.push(file);
  const poser = db.prepare('INSERT INTO standings_official (league, season, table_name, ord, fotmob_league_id, fotmob_season, fetched_at, rows) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const t of tables) poser.run(t.league, t.season ?? S, t.table_name, t.ord, 47, '2026/2027', t.fetched_at, t.rows);
  const marquer = db.prepare('INSERT INTO standings_official_sources (league, season, table_name, source, fetched_at, verifie_le, competition_365, season_365, stage_365, group_365, nom_365, phase_courante_365) VALUES (?, ?, ?, ?, ?, NULL, 1, 1, 1, NULL, ?, 1)');
  for (const m of marques) marquer.run(m.league, m.season ?? S, m.table_name, m.source, m.fetched_at, m.table_name);
  if (!wal) db.exec('PRAGMA journal_mode = DELETE;');
  M.closeDb(file);
  assert.equal(fs.existsSync(`${file}-wal`), false, 'base fermée proprement : pas de -wal');
  assert.equal(fs.existsSync(`${file}-shm`), false, 'base fermée proprement : pas de -shm');
  return file;
}

/** Tout ce que les outils peuvent toucher, relu par une connexion à part, en lecture seule, refermée aussitôt. */
function photo(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return {
      tables: db.prepare('SELECT league, season, table_name, ord, fotmob_league_id, fotmob_season, fetched_at, rows FROM standings_official ORDER BY league, season, table_name').all().map((r) => ({ ...r })),
      marques: db.prepare('SELECT league, season, table_name, source, fetched_at FROM standings_official_sources ORDER BY league, season, table_name').all().map((r) => ({ ...r }))
    };
  } finally {
    db.close();
  }
}

/** D, FABRIQUÉE en SQL : ce que l'étape écrit (tables, ordre, table neuve, marques), sur une base fermée ensuite. */
function passerD(file, sql) {
  const db = new DatabaseSync(file);
  try {
    db.exec('BEGIN');
    for (const [q, ...args] of sql) db.prepare(q).run(...args);
    db.exec('COMMIT');
  } finally {
    db.close();
  }
}

const exporter = (base, sortie, pourDeVrai = true) =>
  X.executerExport({ argv: ['--base', base, '--sortie', sortie, ...(pourDeVrai ? ['--pour-de-vrai'] : [])], vraieBase: FAUSSE_VRAIE, journal: muet });
const remettre = (base, exp, { pourDeVrai = true, retoucherPlan } = {}) =>
  R.executerRemise({ argv: ['--base', base, '--export', exp, ...(pourDeVrai ? ['--pour-de-vrai'] : [])], enService: false, vraieBase: FAUSSE_VRAIE, sonder: tousFermes, journal: muet, ...(retoucherPlan ? { retoucherPlan } : {}) });

// Les tables d'avant D (FABRIQUÉES) : l'EPL, la Liga MX (Clausura en tête, Apertura derrière), une table jamais touchée.
const table = (league, table_name, ord, fetched_at, contenu) => ({ league, season: S, table_name, ord, fetched_at, rows: JSON.stringify(contenu) });
const AVANT_D = [
  table('EPL', 'Premier League', 0, LE_30_11, [{ rank: 1, teamName: 'Arsenal', played: 13, points: 30 }]),
  table('Liga MX', 'Clausura', 0, LE_30_11, [{ rank: 1, teamName: 'Toluca', played: 0, points: 0 }]),
  table('Liga MX', 'Apertura', 1, LE_30_11, [{ rank: 1, teamName: 'Toluca', played: 17, points: 36 }]),
  table('MLS', 'Supporters Shield', 2, '2026-11-09T21:00:00.000Z', [{ rank: 1, teamName: 'Philadelphia', played: 34, points: 66 }])
];
/** Ce que D aurait fait (la base de T90) : EPL écrite, Apertura passée en tête (−1), une table neuve, les marques. */
const ECRITURES_DE_D = [
  ['UPDATE standings_official SET rows = ?, fetched_at = ? WHERE league = ? AND season = ? AND table_name = ?', JSON.stringify([{ rank: 1, teamName: 'Arsenal', played: 15, points: 36 }]), ECRITE_PAR_D, 'EPL', S, 'Premier League'],
  ['UPDATE standings_official SET ord = -1 WHERE league = ? AND season = ? AND table_name = ?', 'Liga MX', S, 'Apertura'],
  ['INSERT INTO standings_official (league, season, table_name, ord, fotmob_league_id, fotmob_season, fetched_at, rows) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)', 'Liga MX', S, 'Clausura 2027', 2, 47, ECRITE_PAR_D, '[]'],
  ['INSERT INTO standings_official_sources (league, season, table_name, source, fetched_at, verifie_le, competition_365, season_365, stage_365, group_365, nom_365, phase_courante_365) VALUES (?, ?, ?, ?, ?, NULL, 7, 1, 1, NULL, ?, 1)', 'EPL', S, 'Premier League', '365scores', ECRITE_PAR_D, 'Premier League'],
  ['INSERT INTO standings_official_sources (league, season, table_name, source, fetched_at, verifie_le, competition_365, season_365, stage_365, group_365, nom_365, phase_courante_365) VALUES (?, ?, ?, ?, ?, ?, 141, 1, 1, NULL, ?, 0)', 'Liga MX', S, 'Apertura', 'fotmob', LE_30_11, ECRITE_PAR_D, 'Apertura'],
  ['INSERT INTO standings_official_sources (league, season, table_name, source, fetched_at, verifie_le, competition_365, season_365, stage_365, group_365, nom_365, phase_courante_365) VALUES (?, ?, ?, ?, ?, NULL, 141, 1, 2, NULL, ?, 1)', 'Liga MX', S, 'Clausura 2027', '365scores', ECRITE_PAR_D, 'Clausura 2027']
];
/** La scène de T90 à T93 : la base d'avant D exportée, puis D passée dessus. Rend { base, exp, avant }. */
async function sceneT90(nom) {
  const base = nouvelleBase(nom, { tables: AVANT_D });
  const avant = photo(base);
  const exp = fichier(`${nom}-export.json`);
  const e = await exporter(base, exp);
  assert.equal(e.code, 0, e.lignes.join('\n'));
  passerD(base, ECRITURES_DE_D);
  return { base, exp, avant };
}

function essai(nom, fn) {
  test(nom, async () => {
    lances += 1;
    await fn();
    vertes += 1;
  });
}

/**
 * Lot D-2d (constat U) : les jonctions laissées par un lancement TUÉ (« NN-t167-jonction », « NN-t171-jonction »,
 * « NN-t184-jonction ») dans les dossiers frères `classements365-outils-<17 chiffres>` d'essais-tmp, retirées SEULES :
 * `lstat`, puis `unlink` pour un lien ou une jonction (le point de jonction ôté, jamais sa cible), sinon `rmdir` NON
 * récursif (un dossier vide seulement : un dossier plein lève et reste) ; un fichier reste. Les dossiers frères ne sont
 * jamais suivis s'ils sont eux-mêmes des liens. Rend { dossier, freres (nombre de dossiers frères regardés), retirees,
 * laissees } (chemins).
 */
function retirerLesJonctionsRestees(essaisTmp) {
  const retirees = [];
  const laissees = [];
  let freres = [];
  try {
    freres = fs.readdirSync(essaisTmp, { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^classements365-outils-\d{17}$/.test(e.name))
      .map((e) => path.join(essaisTmp, e.name));
  } catch {
    return { dossier: essaisTmp, freres: 0, retirees, laissees };
  }
  for (const frere of freres) {
    let noms = [];
    try {
      noms = fs.readdirSync(frere);
    } catch {
      continue;
    }
    for (const nom of noms.filter((n) => /^\d{2}-t\d{3}-jonction$/.test(n))) {
      const p = path.join(frere, nom);
      try {
        const st = fs.lstatSync(p);
        if (st.isSymbolicLink()) fs.unlinkSync(p);
        else if (st.isDirectory()) fs.rmdirSync(p); // NON récursif
        else {
          laissees.push(p);
          continue;
        }
        retirees.push(p);
      } catch {
        laissees.push(p);
      }
    }
  }
  return { dossier: essaisTmp, freres: freres.length, retirees, laissees };
}
/** Un lien ou une jonction (lstat, sans la suivre) ? */
function estUnLien(p) {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

// Le dossier est créé par CE lancement (jamais repris : un dossier déjà là fait échouer l'essai) ; seul celui-là peut
// être effacé. Lot D-2d (constat U) : avant, les jonctions restées d'un lancement tué sont retirées (elles seules).
let cree = false;
let nettoyage = null;
before(() => {
  nettoyage = retirerLesJonctionsRestees(path.dirname(DOSSIER));
  if (nettoyage.retirees.length) console.log(`classements365Outils : ${nettoyage.retirees.length} jonction(s) d'un lancement tué retirée(s) (elles seules) : ${nettoyage.retirees.join(', ')}`);
  if (nettoyage.laissees.length) console.log(`classements365Outils : laissé(s) tel(s) quel(s) (ni lien, ni jonction, ni dossier vide) : ${nettoyage.laissees.join(', ')}`);
  fs.mkdirSync(DOSSIER);
  cree = true;
});
after(() => {
  for (const f of ouvertes) M.closeDb(f);
  if (cree && vertes === lances && dossierAccepte()) fs.rmSync(DOSSIER, { recursive: true, force: true });
  else if (cree) console.log(`classements365Outils : ${lances - vertes} essai(s) rouge(s) : bases gardées dans ${DOSSIER}`);
});

// =====================================================================================================================

essai('T87. L’export : une table relevée le 02/12 → refus export:table-apres-30-11 qui la nomme, aucune sortie (jumeau : toutes au 30/11 → écrit)', async () => {
  const base = nouvelleBase('t87', { tables: [...AVANT_D, table('Super Lig', 'Super Lig', 0, '2026-12-02T00:31:00.000Z', [{ rank: 1 }])] });
  const sortie = fichier('t87-export.json');
  const r = await exporter(base, sortie);
  assert.deepEqual([r.code, r.refus], [2, 'export:table-apres-30-11']);
  assert.match(r.lignes.at(-1), /Super Lig \| 2026 \| Super Lig \(2026-12-02T00:31:00\.000Z\)/);
  assert.equal(fs.existsSync(sortie), false, 'aucune sortie');
  // Jumeau : toutes au 30/11 (ou avant) → l'export écrit.
  const baseJ = nouvelleBase('t87-jumeau', { tables: AVANT_D });
  const sortieJ = fichier('t87-jumeau-export.json');
  const j = await exporter(baseJ, sortieJ);
  assert.deepEqual([j.code, j.refus], [0, null], j.lignes.join('\n'));
  assert.equal(JSON.parse(fs.readFileSync(sortieJ, 'utf8')).nombre, AVANT_D.length);
  // Des marques de D dans la copie : refus aussi, aucune sortie.
  const baseM = nouvelleBase('t87-marques', { tables: AVANT_D, marques: [{ league: 'Liga MX', table_name: 'Apertura', source: 'fotmob', fetched_at: LE_30_11 }] });
  const sortieM = fichier('t87-marques-export.json');
  const m = await exporter(baseM, sortieM);
  assert.deepEqual([m.code, m.refus], [2, 'export:marques-presentes']);
  assert.equal(fs.existsSync(sortieM), false);
});

essai('T88. L’export « immutable » ne crée ni -wal ni -shm à côté de la copie, même en mode WAL (à blanc et pour de vrai)', async () => {
  const base = nouvelleBase('t88', { tables: AVANT_D, wal: true });
  const sortie = fichier('t88-export.json');
  const a = await exporter(base, sortie, false);
  assert.equal(a.code, 0, a.lignes.join('\n'));
  assert.equal(fs.existsSync(sortie), false, 'à blanc : rien d’écrit');
  const v = await exporter(base, sortie, true);
  assert.equal(v.code, 0, v.lignes.join('\n'));
  assert.equal(fs.existsSync(`${base}-wal`), false, 'aucun -wal créé');
  assert.equal(fs.existsSync(`${base}-shm`), false, 'aucun -shm créé');
  // Un second export vers la même sortie est refusé : un export ne s'écrase jamais.
  const deux = await exporter(base, sortie, true);
  assert.deepEqual([deux.code, deux.refus], [2, 'export:sortie-existe']);
});

essai('T89. L’export écrit : sha1 notés = sha1 recalculés = ceux de la base ; une table par ligne de la base', async () => {
  const base = nouvelleBase('t89', { tables: AVANT_D });
  const sortie = fichier('t89-export.json');
  const r = await exporter(base, sortie);
  assert.equal(r.code, 0, r.lignes.join('\n'));
  const lu = JSON.parse(fs.readFileSync(sortie, 'utf8'));
  const enBase = photo(base).tables;
  assert.equal(lu.nombre, enBase.length);
  assert.equal(lu.tables.length, enBase.length);
  for (const t of lu.tables) {
    assert.equal(t.sha1, sha1(t.rows), `${t.league} ${t.table_name} : sha1 noté = recalculé`);
    const b = enBase.find((x) => x.league === t.league && x.season === t.season && x.table_name === t.table_name);
    assert.ok(b, `${t.league} ${t.table_name} : dans la base`);
    assert.deepEqual([t.rows, t.fetched_at, t.ord], [b.rows, b.fetched_at, b.ord]);
  }
  assert.equal(fs.readdirSync(DOSSIER).filter((f) => f.includes('.tmp-')).length, 0, 'aucun fichier temporaire laissé');
});

essai('T90. La remise pour de vrai : une table écrite par D, Liga MX seulement déplacée (−1 → 1), une table neuve → la base égale l’export, 0 marque', async () => {
  const { base, exp, avant } = await sceneT90('t90');
  const apresD = photo(base);
  assert.equal(apresD.marques.length, 3);
  const r = await remettre(base, exp);
  assert.deepEqual([r.code, r.refus], [0, null], r.lignes.join('\n'));
  assert.deepEqual(r.plan.actions.map((a) => [a.quoi, a.table]), [
    ['remettre', 'EPL | 2026 | Premier League'],
    ['deplacer', 'Liga MX | 2026 | Apertura'],
    ['effacer', 'Liga MX | 2026 | Clausura 2027']
  ]);
  const apres = photo(base);
  assert.deepEqual(apres.tables, avant.tables, 'la base égale celle d’avant D (donc l’export)');
  assert.deepEqual(apres.marques, [], '0 marque');
  // Relancée : plus rien à faire.
  const deux = await remettre(base, exp, { pourDeVrai: false });
  assert.equal(deux.code, 0);
  assert.equal(deux.lignes.at(-1), 'À blanc : la remise n’a rien à faire (0 table à remettre).');
});

essai('T91. Une table changée par un autre (rows changés, marque périmée) → refus remise:table-changee qui la nomme, base inchangée, code 2', async () => {
  const { base, exp } = await sceneT90('t91');
  // Quelqu'un d'autre réécrit l'EPL après D (FotMob, à la main…) : sa marque de D est périmée.
  passerD(base, [['UPDATE standings_official SET rows = ?, fetched_at = ? WHERE league = ? AND season = ? AND table_name = ?', '[{"rank":1,"teamName":"Chelsea"}]', '2026-12-15T08:00:00.000Z', 'EPL', S, 'Premier League']]);
  const avant = photo(base);
  const r = await remettre(base, exp);
  assert.deepEqual([r.code, r.refus], [2, 'remise:table-changee']);
  assert.match(r.lignes.at(-1), /remise:table-changee : EPL \| 2026 \| Premier League/);
  assert.deepEqual(photo(base), avant, 'base inchangée');
});

essai('T92. À blanc (le défaut), sur la base de T90 : le plan dit 1 écrite, 1 déplacée, 1 neuve ; base inchangée', async () => {
  const { base, exp } = await sceneT90('t92');
  const avant = photo(base);
  const r = await remettre(base, exp, { pourDeVrai: false });
  assert.deepEqual([r.code, r.refus], [0, null], r.lignes.join('\n'));
  for (const l of ['Plan : 1 table écrite ou redatée par D, à remettre.', 'Plan : 1 table seulement déplacée, ordre à remettre.', 'Plan : 1 table neuve de D, à effacer.', 'Plan : 3 marques de D à effacer.', 'Plan : 3 tables à remettre.']) {
    assert.ok(r.lignes.includes(l), `ligne attendue : ${l}\n${r.lignes.join('\n')}`);
  }
  assert.deepEqual(photo(base), avant, 'à blanc : base inchangée');
});

essai('T93. Une faute injectée (le plan amputé d’une table) → contrôle final rouge, ROLLBACK, base inchangée, code 1', async () => {
  const { base, exp } = await sceneT90('t93');
  const avant = photo(base);
  const ampute = (plan) => ({ ...plan, actions: plan.actions.filter((a) => a.quoi !== 'deplacer') });
  const r = await remettre(base, exp, { retoucherPlan: ampute });
  assert.deepEqual([r.code, r.refus], [1, 'remise:controle-rouge'], r.lignes.join('\n'));
  assert.match(r.lignes.at(-1), /Liga MX \| 2026 \| Apertura : ord différents/);
  assert.deepEqual(photo(base), avant, 'ROLLBACK : base inchangée (marques comprises)');
});

// =====================================================================================================================
// Lot D-2c (14/12/2026) : les témoins sur le disque et le réseau local que la relecture du lot D-2b n'a pas trouvés
// (constat R), et le lancement à travers une jonction (constat P). T167 à T171.
// =====================================================================================================================

/**
 * Une jonction de l'essai retirée, ELLE SEULE : `unlink` ôte le point de jonction sans entrer dans sa cible (sinon
 * `rmdir`, qui ôte aussi la jonction seule) ; puis vérifiée partie.
 */
function retirerJonction(jonction) {
  try {
    fs.unlinkSync(jonction);
  } catch {
    fs.rmdirSync(jonction);
  }
  assert.equal(fs.existsSync(jonction), false, `jonction retirée : ${jonction}`);
}

/** Les tables seules d'une base (une base sans table des marques n'a pas de « photo » complète). */
function tablesDe(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare('SELECT league, season, table_name, ord, fetched_at, rows FROM standings_official ORDER BY league, season, table_name').all().map((r) => ({ ...r }));
  } finally {
    db.close();
  }
}
/** La table des marques existe-t-elle encore ? */
function aLaTableDesMarques(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return Boolean(db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'standings_official_sources'").get());
  } finally {
    db.close();
  }
}

essai('T167. (R) estLaVraieBase sur le disque : une jonction vers le dossier de la « vraie base » et un lien physique vers elle sont la vraie base → la remise à blanc refuse remise:vraie-base-a-blanc, rien d’ouvert ni d’écrit (jumeau : une copie du fichier → une base du bac, code 0)', async () => {
  // La « vraie base » de l'essai : un fichier du dossier de l'essai, dans son propre dossier (jamais la vraie).
  const modele = nouvelleBase('t167-modele', { tables: AVANT_D });
  const exp = fichier('t167-export.json');
  const e = await exporter(modele, exp);
  assert.equal(e.code, 0, e.lignes.join('\n'));
  const dossierVrai = fichier('t167-dossier-vrai');
  fs.mkdirSync(dossierVrai);
  const vraie = path.join(dossierVrai, 'match-stats.db');
  fs.copyFileSync(modele, vraie);
  const octets = fs.readFileSync(vraie);
  const jonction = fichier('t167-jonction');
  fs.symlinkSync(dossierVrai, jonction, 'junction');
  const lien = fichier('t167-lien.db');
  fs.linkSync(vraie, lien);
  const copie = fichier('t167-copie.db');
  fs.copyFileSync(vraie, copie);
  try {
    const parJonction = path.join(jonction, 'match-stats.db');
    // La jonction d'abord (le chemin réel), puis le lien physique (le même fichier : ino/dev).
    assert.equal(R.estLaVraieBase(parJonction, vraie), true, 'à travers la jonction : la vraie base (chemin réel)');
    assert.equal(R.estLaVraieBase(lien, vraie), true, 'le lien physique : la vraie base (même fichier)');
    assert.equal(R.estLaVraieBase(copie, vraie), false, 'jumeau : une copie n’est pas la vraie base');
    for (const [nom, base] of [['jonction', parJonction], ['lien physique', lien]]) {
      const r = await R.executerRemise({ argv: ['--base', base, '--export', exp], enService: false, vraieBase: vraie, sonder: tousFermes, journal: muet });
      assert.deepEqual([r.code, r.refus], [2, 'remise:vraie-base-a-blanc'], `${nom} : ${r.lignes.join(' | ')}`);
    }
    assert.ok(fs.readFileSync(vraie).equals(octets), 'la « vraie base » à l’octet');
    for (const f of [vraie, lien]) for (const s of ['-wal', '-shm', '-journal']) assert.equal(fs.existsSync(`${f}${s}`), false, `${f}${s} : rien d’ouvert`);
    // Jumeau : la copie (un autre fichier) est une base du bac : la remise à blanc dit son plan, code 0.
    const j = await R.executerRemise({ argv: ['--base', copie, '--export', exp], enService: false, vraieBase: vraie, sonder: tousFermes, journal: muet });
    assert.deepEqual([j.code, j.refus], [0, null], j.lignes.join(' | '));
    assert.equal(j.lignes.at(-1), 'À blanc : la remise n’a rien à faire (0 table à remettre).');
  } finally {
    retirerJonction(jonction);
  }
  assert.ok(fs.existsSync(vraie), 'la cible de la jonction intacte');
});

essai('T168. (R) busy_timeout : l’ouverture en écriture de la remise pose 5000 ; une base tenue par une autre connexion (BEGIN IMMEDIATE) → la remise pour de vrai attend environ 5 s puis remise:base-occupee, code 2, rien d’écrit (jumeau : la base relâchée → code 0)', async () => {
  const { base, exp, avant } = await sceneT90('t168');
  // Le réglage, lu dans la base ouverte par l'ouverture par défaut de la remise.
  const ouverte = await R.ouvrirEcritureParDefaut(base);
  try {
    const lu = ouverte.prepare('PRAGMA busy_timeout').get();
    assert.equal(Number(Object.values(lu ?? {})[0]), 5000, `busy_timeout lu : ${JSON.stringify(lu)}`);
  } finally {
    ouverte.close();
  }
  const apresD = photo(base);
  // Une autre connexion tient la base (verrou d'écriture), le temps de la remise.
  const tenant = new DatabaseSync(base);
  let r;
  let duree;
  try {
    tenant.exec('BEGIN IMMEDIATE');
    const t0 = Date.now();
    r = await remettre(base, exp);
    duree = Date.now() - t0;
  } finally {
    try {
      tenant.exec('ROLLBACK');
    } catch {
      /* rien à annuler */
    }
    tenant.close();
  }
  assert.deepEqual([r.code, r.refus], [2, 'remise:base-occupee'], r.lignes.join(' | '));
  assert.ok(duree >= 4000 && duree < 60000, `attente de busy_timeout : ${duree} ms (environ 5000 attendus)`);
  assert.deepEqual(photo(base), apresD, 'rien d’écrit');
  // Jumeau : la base relâchée, la même remise passe ; la base égale celle d'avant D (l'export).
  const j = await remettre(base, exp);
  assert.deepEqual([j.code, j.refus], [0, null], j.lignes.join(' | '));
  assert.deepEqual(photo(base).tables, avant.tables);
});

essai('T169. La remise POUR DE VRAI sur une base sans table des marques (base d’avant D) : COMMIT, code 0, jamais un DELETE sur la table absente (jumeau : la même base avec sa table des marques → code 0, 0 marque)', async () => {
  const base = nouvelleBase('t169', { tables: AVANT_D });
  const exp = fichier('t169-export.json');
  const e = await exporter(base, exp);
  assert.equal(e.code, 0, e.lignes.join('\n'));
  passerD(base, [['DROP TABLE standings_official_sources']]);
  assert.equal(aLaTableDesMarques(base), false, 'la base n’a plus de table des marques');
  const avant = tablesDe(base);
  const r = await remettre(base, exp);
  assert.deepEqual([r.code, r.refus], [0, null], r.lignes.join(' | '));
  assert.match(r.lignes.at(-1), /^Fait : 0 table remise/);
  assert.equal(aLaTableDesMarques(base), false, 'toujours sans table des marques');
  assert.deepEqual(tablesDe(base), avant, 'les tables inchangées');
  // Jumeau : la même base AVEC sa table des marques.
  const baseJ = nouvelleBase('t169-jumeau', { tables: AVANT_D });
  const expJ = fichier('t169-jumeau-export.json');
  const eJ = await exporter(baseJ, expJ);
  assert.equal(eJ.code, 0, eJ.lignes.join('\n'));
  const j = await remettre(baseJ, expJ);
  assert.deepEqual([j.code, j.refus], [0, null], j.lignes.join(' | '));
  assert.deepEqual(photo(baseJ).marques, []);
});

essai('T170. (R) La VRAIE sonderPort, sur un serveur de l’essai (port 0, jamais 4000 ni 5173), sur 127.0.0.1 puis ::1 : ouvert → « repond », refermé → « ferme » ; serveurFerme le dit aussi', async () => {
  for (const hote of ['127.0.0.1', '::1']) {
    const serveur = net.createServer((s) => s.destroy());
    await new Promise((ok, ko) => {
      serveur.once('error', (err) => ko(new Error(`serveur de l’essai impossible sur ${hote} : ${err.message}`)));
      serveur.listen({ port: 0, host: hote, exclusive: true }, ok);
    });
    let port;
    try {
      port = serveur.address().port;
      assert.ok(Number.isInteger(port) && port > 0 && !R.PORTS_COTEMASTER.includes(port), `port ${port} : jamais 4000 ni 5173`);
      assert.equal(await R.sonderPort(port, hote), 'repond', `${hote}:${port} ouvert`);
      const ouvert = await R.serveurFerme({ ports: [port], hotes: [hote] });
      assert.equal(ouvert.ferme, false, `serveurFerme voit ${hote}:${port} ouvert`);
    } finally {
      await new Promise((ok) => serveur.close(() => ok()));
    }
    assert.equal(await R.sonderPort(port, hote), 'ferme', `${hote}:${port} refermé`);
    const ferme = await R.serveurFerme({ ports: [port], hotes: [hote] });
    assert.equal(ferme.ferme, true, `${hote}:${port} refermé : ${ferme.raison}`);
  }
});

essai('T171. (P) Les deux outils LANCÉS à travers une jonction vers server\\scripts : une option inconnue → leur REFUS, code 2, jamais une sortie muette en code 0 (jumeau : par le chemin direct, la même réponse)', async () => {
  const scripts = path.join(CODE, 'server', 'scripts');
  const jonction = fichier('t171-jonction');
  fs.symlinkSync(scripts, jonction, 'junction');
  try {
    for (const [nom, refus] of [['classements365-export.mjs', 'export:option-inconnue'], ['classements365-remise.mjs', 'remise:option-inconnue']]) {
      for (const [ou, script] of [['la jonction', path.join(jonction, nom)], ['le chemin direct', path.join(scripts, nom)]]) {
        const r = spawnSync(process.execPath, [script, '--option-inconnue-T171'], { cwd: CODE, encoding: 'utf8', timeout: 120000 });
        const sortie = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
        assert.equal(r.status, 2, `${nom} par ${ou} : code ${r.status} ; sortie : ${sortie.slice(0, 300) || 'MUETTE'}`);
        assert.ok(String(r.stdout).includes(`REFUS ${refus}`), `${nom} par ${ou} : ${sortie.slice(0, 300) || 'MUETTE'}`);
      }
    }
  } finally {
    retirerJonction(jonction);
  }
  for (const nom of ['classements365-export.mjs', 'classements365-remise.mjs']) assert.ok(fs.existsSync(path.join(scripts, nom)), `la cible de la jonction intacte : ${nom}`);
});

// =====================================================================================================================
// Lot D-2d (14/12/2026) : les témoins sur base jetable des constats T (copie incomplète, copie qui est la base) et U
// (les jonctions d'un lancement tué). T183 à T185. Écrits par l'agent du lot D-2d SANS être lancés.
// =====================================================================================================================

/** Un export FABRIQUÉ au sha1 faux : la remise s'arrête à l'export (`remise:export-illisible`), avant toute écriture. */
function exportAuSha1Faux(nom) {
  const exp = fichier(`${nom}-export-faux.json`);
  fs.writeFileSync(exp, JSON.stringify({ nombre: 1, tables: [{ ...AVANT_D[0], sha1: 'faux' }] }), { flag: 'wx' });
  return exp;
}
/** La remise POUR DE VRAI sur la « vraie base » de l'essai (un fichier du dossier de l'essai), avec sa copie. */
const remiseVraie = (vraie, copie, exp) =>
  R.executerRemise({ argv: ['--base', vraie, '--copie', copie, '--export', exp, '--pour-de-vrai'], enService: false, vraieBase: vraie, sonder: tousFermes, journal: muet });
/** Le sha1 d'un fichier de l'essai (lu, jamais ouvert par SQLite). */
const sha1DuFichierDeLEssai = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');

essai('T183. (T) (R) Une « vraie base » de l’essai en WAL, son -wal NON VIDE (une connexion de l’essai la tient ouverte), et une copie sans -wal → la remise pour de vrai refuse remise:copie-incomplete, rien d’ouvert, la base à l’octet (jumeau : la copie du trio, -wal compris → les contrôles de la copie passent, refus suivant remise:export-illisible)', async () => {
  const modele = nouvelleBase('t183-modele', { tables: AVANT_D });
  const dossierVrai = fichier('t183-dossier-vrai');
  fs.mkdirSync(dossierVrai);
  const vraie = path.join(dossierVrai, 'match-stats.db');
  fs.copyFileSync(modele, vraie);
  const exp = exportAuSha1Faux('t183');
  // La base passe en WAL ; une connexion de l'essai écrit une table de l'essai et reste ouverte, sans point de contrôle :
  // le -wal est fait par SQLite (jamais à la main) et reste non vide tant qu'elle est ouverte.
  const tenant = new DatabaseSync(vraie);
  try {
    tenant.exec('PRAGMA journal_mode = WAL;');
    tenant.exec('PRAGMA wal_autocheckpoint = 0;');
    tenant.exec('CREATE TABLE essai_t183 (x INTEGER); INSERT INTO essai_t183 (x) VALUES (183);');
    const tailleWal = fs.statSync(`${vraie}-wal`).size;
    assert.ok(tailleWal > 0, `le -wal de la « vraie base » est non vide (${tailleWal} octets)`);
    // La copie SANS -wal (le .db seul).
    const copie = fichier('t183-copie-sans-wal');
    fs.mkdirSync(copie);
    fs.copyFileSync(vraie, path.join(copie, 'match-stats.db'));
    const avantDb = sha1DuFichierDeLEssai(vraie);
    const avantWal = sha1DuFichierDeLEssai(`${vraie}-wal`);
    const r = await remiseVraie(vraie, copie, exp);
    assert.deepEqual([r.code, r.refus], [2, 'remise:copie-incomplete'], r.lignes.join(' | '));
    assert.match(r.lignes.at(-1), new RegExp(`le -wal de la base fait ${tailleWal} octets, celui de la copie manque`));
    for (const s of ['-wal', '-shm', '-journal']) assert.equal(fs.existsSync(path.join(copie, `match-stats.db${s}`)), false, `copie${s} : la copie jamais ouverte`);
    assert.deepEqual([sha1DuFichierDeLEssai(vraie), sha1DuFichierDeLEssai(`${vraie}-wal`)], [avantDb, avantWal], 'la « vraie base » et son -wal à l’octet');
    // Jumeau : la copie du TRIO (.db, -wal, -shm, copiés pendant que la connexion de l'essai est au repos) → les contrôles
    // de la copie passent (même taille, mêmes sha1, mêmes tables) ; le refus suivant est celui de l'export, rien d'écrit.
    const trio = fichier('t183-copie-trio');
    fs.mkdirSync(trio);
    for (const s of ['', '-wal', '-shm']) fs.copyFileSync(`${vraie}${s}`, path.join(trio, `match-stats.db${s}`));
    const j = await remiseVraie(vraie, trio, exp);
    assert.deepEqual([j.code, j.refus], [2, 'remise:export-illisible'], j.lignes.join(' | '));
    assert.ok(j.lignes.some((l) => /^Copie : le \.db et le -wal identiques à ceux de la base, octet pour octet \(sha1 comparés : \d+ Mio lus en \d+(,\d)? s\)\.$/.test(l)), j.lignes.join(' | '));
    assert.ok(j.lignes.some((l) => /relue, égale à la base/.test(l)), j.lignes.join(' | '));
    assert.equal(sha1DuFichierDeLEssai(vraie), avantDb, 'la « vraie base » à l’octet (jumeau)');
  } finally {
    tenant.close();
  }
});

essai('T184. (T) (R) La copie qui EST la « vraie base » : un dossier --copie qui est une jonction vers le dossier de la base, ou qui contient un lien physique vers elle → remise:copie-est-la-base, avant toute lecture (jumeau : une vraie copie du fichier → ce contrôle passe, refus suivant remise:export-illisible)', async () => {
  const modele = nouvelleBase('t184-modele', { tables: AVANT_D });
  const dossierVrai = fichier('t184-dossier-vrai');
  fs.mkdirSync(dossierVrai);
  const vraie = path.join(dossierVrai, 'match-stats.db');
  fs.copyFileSync(modele, vraie);
  const octets = fs.readFileSync(vraie);
  const exp = exportAuSha1Faux('t184');
  const jonction = fichier('t184-jonction');
  fs.symlinkSync(dossierVrai, jonction, 'junction');
  const dossierLien = fichier('t184-dossier-lien');
  fs.mkdirSync(dossierLien);
  fs.linkSync(vraie, path.join(dossierLien, 'match-stats.db'));
  const dossierCopie = fichier('t184-dossier-copie');
  fs.mkdirSync(dossierCopie);
  fs.copyFileSync(vraie, path.join(dossierCopie, 'match-stats.db'));
  try {
    for (const [nom, copie] of [['jonction', jonction], ['lien physique', dossierLien]]) {
      const r = await remiseVraie(vraie, copie, exp);
      assert.deepEqual([r.code, r.refus], [2, 'remise:copie-est-la-base'], `${nom} : ${r.lignes.join(' | ')}`);
    }
    assert.ok(fs.readFileSync(vraie).equals(octets), 'la « vraie base » à l’octet');
    for (const s of ['-wal', '-shm', '-journal']) assert.equal(fs.existsSync(`${vraie}${s}`), false, `${s} : rien d’ouvert`);
    // Jumeau : une vraie copie (un autre fichier) → ce contrôle passe ; le refus suivant est celui de l'export, rien d'écrit.
    const j = await remiseVraie(vraie, dossierCopie, exp);
    assert.deepEqual([j.code, j.refus], [2, 'remise:export-illisible'], j.lignes.join(' | '));
    assert.ok(fs.readFileSync(vraie).equals(octets), 'la « vraie base » à l’octet (jumeau)');
  } finally {
    retirerJonction(jonction);
  }
  assert.ok(fs.existsSync(vraie), 'la cible de la jonction intacte');
});

essai('T185. (U) Les jonctions d’un lancement tué, dans un dossier frère classements365-outils-<17 chiffres> FABRIQUÉ dans le dossier de l’essai : retirées SEULES (lien ou jonction : unlink ; dossier vide : rmdir), leur cible et son fichier intacts ; un dossier plein, un autre nom, un dossier frère mal nommé : laissés (jumeau : le before de CE lancement a fait le nettoyage)', async () => {
  // Le nettoyage du before a tourné, sur le vrai essais-tmp (le dossier parent de celui de l'essai), avant sa création.
  assert.ok(nettoyage && Array.isArray(nettoyage.retirees) && Array.isArray(nettoyage.laissees), 'le before a fait le nettoyage');
  assert.equal(nettoyage.dossier, path.dirname(DOSSIER), 'le nettoyage a regardé essais-tmp');
  assert.ok(Number.isInteger(nettoyage.freres), `dossiers frères regardés : ${nettoyage.freres}`);
  // Un « essais-tmp » FABRIQUÉ, DANS le dossier de l'essai ; la cible des jonctions aussi.
  const faux = fichier('t185-essais-tmp');
  const frere = path.join(faux, 'classements365-outils-12345678901234567');
  const malNomme = path.join(faux, 'classements365-outils-123');
  fs.mkdirSync(frere, { recursive: true });
  fs.mkdirSync(malNomme);
  const cible = fichier('t185-cible');
  fs.mkdirSync(cible);
  fs.writeFileSync(path.join(cible, 'temoin.txt'), 'à garder', { flag: 'wx' });
  const j1 = path.join(frere, '01-t167-jonction');
  const j2 = path.join(frere, '02-t171-jonction');
  const vide = path.join(frere, '03-t184-jonction'); // un dossier ordinaire vide, du même nom
  const plein = path.join(frere, '04-t167-jonction'); // un dossier ordinaire PLEIN, du même nom
  const autre = path.join(frere, '05-autre-jonction'); // une jonction d'un autre nom
  const ailleurs = path.join(malNomme, '01-t167-jonction'); // une jonction dans un dossier frère mal nommé
  fs.symlinkSync(cible, j1, 'junction');
  fs.symlinkSync(cible, j2, 'junction');
  fs.mkdirSync(vide);
  fs.mkdirSync(plein);
  fs.writeFileSync(path.join(plein, 'dedans.txt'), 'x', { flag: 'wx' });
  fs.symlinkSync(cible, autre, 'junction');
  fs.symlinkSync(cible, ailleurs, 'junction');
  try {
    const r = retirerLesJonctionsRestees(faux);
    assert.deepEqual([...r.retirees].sort(), [j1, j2, vide].sort());
    assert.deepEqual(r.laissees, [plein]);
    for (const p of [j1, j2, vide]) assert.equal(fs.existsSync(p), false, `retirée : ${p}`);
    assert.equal(fs.readFileSync(path.join(cible, 'temoin.txt'), 'utf8'), 'à garder', 'la cible et son fichier intacts');
    assert.ok(fs.existsSync(path.join(plein, 'dedans.txt')), 'le dossier plein laissé, son fichier aussi');
    for (const p of [autre, ailleurs]) assert.ok(estUnLien(p), `laissée : ${p}`);
  } finally {
    // Les jonctions qui restent sont retirées ici, elles seules (le dossier de l'essai est effacé ensuite).
    for (const p of [j1, j2, autre, ailleurs]) if (estUnLien(p)) retirerJonction(p);
  }
  assert.equal(fs.readFileSync(path.join(cible, 'temoin.txt'), 'utf8'), 'à garder', 'la cible intacte à la fin');
});

// =====================================================================================================================
// Lot D-2e (14-15/12/2026) : le témoin sur base jetable du constat L (une copie d'UN octet différente : seul le sha1 la
// voit ; puis la sortie de l'export par une VRAIE jonction vers le dossier de la « vraie base »). T192. Écrit par l'agent
// du lot D-2e SANS être lancé.
// =====================================================================================================================

essai('T192. (L) (R) Une « vraie base » de l’essai et une copie de MÊME TAILLE dont UN octet diffère (l’identifiant d’application de l’en-tête SQLite : les tables restent égales, seul le sha1 le voit) → la remise pour de vrai refuse remise:copie-differente (sha1 du .db), la base à l’octet, rien d’ouvert ; la sortie de l’export par une VRAIE jonction vers le dossier de la « vraie base » → export:sortie-refusee, rien d’écrit dans ce dossier (jumeaux : la copie exacte → sha1 égaux, refus suivant remise:export-illisible ; une jonction vers un autre dossier de l’essai → l’export écrit, à travers elle)', async () => {
  const modele = nouvelleBase('t192-modele', { tables: AVANT_D });
  const dossierVrai = fichier('t192-dossier-vrai');
  fs.mkdirSync(dossierVrai);
  const vraie = path.join(dossierVrai, 'match-stats.db');
  fs.copyFileSync(modele, vraie);
  const octets = fs.readFileSync(vraie);
  const exp = exportAuSha1Faux('t192');
  // 1. La copie d'UN octet différente, de même taille : l'octet 71, le dernier de l'identifiant d'application (octets 68 à
  //    71 de l'en-tête, que SQLite garde sans s'en servir) ; ses tables et ses marques restent celles de la base.
  const copie = fichier('t192-copie-un-octet');
  fs.mkdirSync(copie);
  const autre = Buffer.from(octets);
  autre[71] ^= 0x01;
  assert.equal(autre.length, octets.length, 'même taille');
  assert.notEqual(Buffer.compare(autre, octets), 0, 'un octet différent');
  fs.writeFileSync(path.join(copie, 'match-stats.db'), autre, { flag: 'wx' });
  const r = await remiseVraie(vraie, copie, exp);
  assert.deepEqual([r.code, r.refus], [2, 'remise:copie-differente'], r.lignes.join(' | '));
  const sha1Base = sha1DuFichierDeLEssai(vraie);
  const sha1Copie = crypto.createHash('sha1').update(autre).digest('hex');
  assert.ok(r.lignes.at(-1).startsWith(`REFUS remise:copie-differente — le .db de la copie n'a pas le même sha1 que celui de la base (${sha1Base} pour la base, ${sha1Copie} pour la copie)`), r.lignes.at(-1));
  assert.ok(r.lignes.some((l) => /^Copie : comparaison octet pour octet avec la base \(sha1 du \.db\) : \d+ Mio à lire, moins d’une minute \(estimée à 50 Mio\/s\)\. Ne rien fermer, ne pas relancer CôteMaster pendant ce temps\.$/.test(l)), r.lignes.join(' | '));
  assert.ok(fs.readFileSync(vraie).equals(octets), 'la « vraie base » à l’octet');
  assert.ok(fs.readFileSync(path.join(copie, 'match-stats.db')).equals(autre), 'la copie à l’octet');
  for (const [ou, d] of [['base', dossierVrai], ['copie', copie]]) {
    for (const s of ['-wal', '-shm', '-journal']) assert.equal(fs.existsSync(path.join(d, `match-stats.db${s}`)), false, `${ou}${s} : jamais ouverte par SQLite`);
  }
  // Ce que voit la lecture des tables : rien (la copie d'un octet a les tables et les marques de la base) ; seul le sha1 du
  // .db pouvait la refuser (un mutant qui ôte la comparaison des sha1 fait rougir ICI, pas seulement T181 sans base).
  assert.deepEqual(photo(path.join(copie, 'match-stats.db')), photo(vraie), 'les tables égales : seul le sha1 voit l’octet');
  // Jumeau : la copie exacte → sha1 égaux (la ligne le dit), les tables égales, le refus suivant est celui de l'export.
  const exacte = fichier('t192-copie-exacte');
  fs.mkdirSync(exacte);
  fs.copyFileSync(vraie, path.join(exacte, 'match-stats.db'));
  const j = await remiseVraie(vraie, exacte, exp);
  assert.deepEqual([j.code, j.refus], [2, 'remise:export-illisible'], j.lignes.join(' | '));
  assert.ok(j.lignes.some((l) => /^Copie : le \.db identique à celui de la base, octet pour octet \(sha1 comparés : \d+ Mio lus en \d+(,\d)? s\)\.$/.test(l)), j.lignes.join(' | '));
  assert.ok(fs.readFileSync(vraie).equals(octets), 'la « vraie base » à l’octet (jumeau)');
  // 2. La sortie de l'export par une VRAIE jonction vers le dossier de la « vraie base » → refusée sur son chemin réel ;
  //    rien d'écrit dans ce dossier. Les deux jonctions sont faites dans le dossier de l'essai et retirées ici (elles seules).
  const versLaBase = fichier('t192-jonction');
  fs.symlinkSync(dossierVrai, versLaBase, 'junction');
  const ailleurs = fichier('t192-ailleurs');
  fs.mkdirSync(ailleurs);
  const versAilleurs = fichier('t192-jonction');
  fs.symlinkSync(ailleurs, versAilleurs, 'junction');
  try {
    const s = X.jugerSortie(path.join(versLaBase, 'avant-D.json'), { vraieBase: vraie });
    assert.equal(s.refus, 'export:sortie-refusee', s.raison);
    assert.match(s.raison, /est dans le dossier de la vraie base/);
    const e = await X.executerExport({ argv: ['--base', modele, '--sortie', path.join(versLaBase, 'avant-D.json'), '--pour-de-vrai'], vraieBase: vraie, journal: muet });
    assert.deepEqual([e.code, e.refus], [2, 'export:sortie-refusee'], e.lignes.join(' | '));
    assert.deepEqual(fs.readdirSync(dossierVrai), ['match-stats.db'], 'rien d’écrit dans le dossier de la « vraie base »');
    // Jumeau : une jonction vers un autre dossier de l'essai → acceptée ; l'export écrit, à travers elle, sans temporaire.
    assert.equal(X.jugerSortie(path.join(versAilleurs, 'avant-D.json'), { vraieBase: vraie }).refus, null);
    const k = await X.executerExport({ argv: ['--base', modele, '--sortie', path.join(versAilleurs, 'avant-D.json'), '--pour-de-vrai'], vraieBase: vraie, journal: muet });
    assert.deepEqual([k.code, k.refus], [0, null], k.lignes.join(' | '));
    assert.deepEqual(fs.readdirSync(ailleurs), ['avant-D.json'], 'écrit à travers la jonction, aucun temporaire laissé');
  } finally {
    retirerJonction(versLaBase);
    retirerJonction(versAilleurs);
  }
  assert.ok(fs.readFileSync(vraie).equals(octets), 'la cible de la jonction intacte : la « vraie base » à l’octet');
  assert.ok(fs.existsSync(path.join(ailleurs, 'avant-D.json')), 'la cible du jumeau intacte');
});

// ---------------------------------------------------------------------------------------------------------------------
// Lot D-2f (15/12/2026, constat e-D de la relecture Fable du lot D-2e ; écrit par l'agent du lot D-2f SANS être lancé) :
// l'export pour de vrai avec son VRAI écrivain (le disque de l'essai), le temporaire relu AVANT le renommage. T198.
// ---------------------------------------------------------------------------------------------------------------------

essai('T198. (e-D) (R) L’export POUR DE VRAI avec son VRAI écrivain (disque de l’essai) : le temporaire relu AVANT le renommage ; relu différent → `export:relecture-differente`, code 1, rien sous le nom final, aucun temporaire laissé (jumeau : relu conforme → le temporaire relu, renommé, puis relu sous son nom final, « Écrit »)', async () => {
  const base = nouvelleBase('t198', { tables: AVANT_D });
  const relus = [];
  // La relecture injectée lit le VRAI fichier ; pour le cas fautif, le texte du TEMPORAIRE est changé après lecture
  // (FABRIQUÉ : rien n'est écrit sur le disque par l'essai).
  const lancer = (sortie, changer) => X.executerExport({
    argv: ['--base', base, '--sortie', sortie, '--pour-de-vrai'],
    vraieBase: FAUSSE_VRAIE,
    journal: muet,
    relire: (p) => {
      relus.push(p);
      const t = fs.readFileSync(p, 'utf8');
      return changer && /\.tmp-\d+$/.test(p) ? t.replace('Arsenal', 'Chelsea') : t;
    }
  });
  const restes = (sortie) => fs.readdirSync(DOSSIER).filter((f) => f.startsWith(`${path.basename(sortie)}.tmp-`));
  const exp = fichier('t198-export.json');
  const r = await lancer(exp, true);
  assert.deepEqual([r.code, r.refus], [1, 'export:relecture-differente'], r.lignes.join(' | '));
  assert.equal(relus.length, 1, `une seule relecture, celle du temporaire : ${relus.join(', ')}`);
  assert.match(relus[0], /\.tmp-\d+$/);
  assert.equal(path.dirname(relus[0]), DOSSIER);
  assert.equal(fs.existsSync(exp), false, 'rien sous le nom final');
  assert.deepEqual(restes(exp), [], 'aucun temporaire laissé');
  assert.equal(r.lignes.at(-1), 'ÉCHEC export:relecture-differente — table relue différente : EPL | 2026 | Premier League : relu AVANT le renommage, rien n’est écrit sous le nom final (le fichier temporaire est effacé).');
  // Jumeau : relu conforme → le temporaire relu, renommé, puis le fichier relu sous son nom final ; « Écrit ».
  relus.length = 0;
  const exp2 = fichier('t198-export-jumeau.json');
  const j = await lancer(exp2, false);
  assert.deepEqual([j.code, j.refus], [0, null], j.lignes.join(' | '));
  assert.equal(relus.length, 2, relus.join(', '));
  assert.match(relus[0], /\.tmp-\d+$/);
  assert.equal(path.resolve(relus[1]), path.resolve(exp2));
  assert.equal(fs.existsSync(exp2), true);
  assert.deepEqual(restes(exp2), [], 'aucun temporaire laissé');
  assert.match(j.lignes.at(-1), /^Écrit : /);
});
