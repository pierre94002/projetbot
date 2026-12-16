/**
 * Lot D-2b (14/12/2026), conception D v2 § 8.2 et § 8.4, additif v3 A4, A5 et B22 — les deux OUTILS DE RETOUR
 * (server/scripts/classements365-export.mjs et classements365-remise.mjs), SANS BASE : leurs refus, leur mode --chemins, leur
 * plan. Tout ce qui toucherait une base, le disque ou un port s'injecte : des FAUX (objets JavaScript) ou des espions qui
 * lèvent ; aucune base n'est ouverte, aucun port sondé, aucun fichier écrit. Les chemins « fabriqués » sous essais-tmp\d2 ne
 * sont jamais créés.
 *   sh essais-tmp/d2/lancer.sh <sortie.txt> server/test/classements365Chemins.test.mjs      (depuis …\pistes\p-365)
 * Les essais sur base jetable (T87 à T93) sont dans classements365Outils.test.mjs : lancés par l'orchestrateur seulement.
 * Témoins :
 *   T86 (R) — l'export refuse la vraie base (chemin injecté) : `export:base-refusee`, rien d'ouvert ni d'écrit. Jumeau :
 *            une copie du bac → acceptée, lue, rien d'écrit à blanc.
 *   T94 (R) — la remise --chemins : la vraie base « accepté », une base sous OneDrive « refusé (sous OneDrive) », le script
 *            (injecté sous OneDrive) jamais jugé ; rien d'ouvert, aucun port sondé.
 *   T95 (R) — D branchée et --pour-de-vrai : `remise:d-branchee`, rien d'ouvert. Jumeau : constante fausse → le contrôle
 *            suivant. À blanc, D branchée : un avertissement, pas ce refus.
 *   T96 (R) — 5173 répond : `remise:serveur-ouvert`, les 4 sondes faites. Jumeau : tout fermé → la suite.
 *   T97 (R) — « vraie base » FABRIQUÉE et injectée : sans --pour-de-vrai ; sans --copie ; copie à une table différente →
 *            `remise:vraie-base-a-blanc`, `remise:copie-absente`, `remise:copie-differente`. Jumeau : copie conforme → suite.
 *   T133 (R) — l'export : sortie sous OneDrive ou hors de %USERPROFILE%\CoteMaster → `export:sortie-refusee` ; sortie déjà là
 *            → `export:sortie-existe` ; rien d'ouvert. Jumeau : sortie neuve → acceptée.
 *   T134 (R) — l'export : un -wal non vide → `export:wal-present`, rien d'ouvert. Jumeau : -wal vide → accepté.
 *   T135 (R) — l'export (faux) : une table du 02/12 → `export:table-apres-30-11` qui la nomme ; des marques de D →
 *            `export:marques-presentes` ; rien d'écrit. Jumeau : tout au 30/11 → écrit, une fois, sha1 notés.
 *   T136 — l'export pour de vrai : une relecture fausse → code 1, le fichier écrit effacé. Jumeau : T135.
 *   T137 — le plan de la remise (A4), pur : les cinq cas, et les trois refus qui nomment leur table.
 *   T138 (R) — la remise à blanc (faux) : le plan dit, rien d'ouvert pour écrire ; « 0 table à remettre » ; une table
 *            changée par un autre → `remise:table-changee`.
 *   T139 — l'export relu par la remise (sha1 recalculés) et le contrôle final contre l'EXPORT (jamais contre le plan).
 *   T140 — les ouvertures par défaut, lues dans le code : l'export en lecture seule « immutable » (une seule ouverture) ; la
 *            remise à blanc en lecture seule (deux ouvertures en tout, l'écriture appelée une fois).
 *   T141 (R) — options inconnues → `export:option-inconnue`, `remise:option-inconnue` (« --chemin » n'est pas « --chemins ») ;
 *            hors --chemins, un chemin refusé → `remise:chemin-refuse` ; une base absente → `remise:base-absente` ; motifs
 *            exacts, rien d'ouvert. Jumeaux : la même ligne bien tapée, une base du bac, une base qui existe.
 *   T142 (R) — la remise POUR DE VRAI sur une fausse base d'écriture (objet JavaScript, transaction simulée) : une écriture qui
 *            ne touche pas une ligne → `remise:erreur`, ROLLBACK, la base comme avant ; contrôle final rouge et table changée
 *            dans la transaction → ROLLBACK. Jumeau : COMMIT, la base = l'export, 0 marque.
 * Lot D-2c (14/12/2026, corrections de la relecture Fable du lot D-2b), à la fin du fichier :
 *   T162 (Q) — l'export à blanc annonce le sha1 des TABLES (le même que pour de vrai), plus de sha1 de fichier.
 *   T163 (R) — l'export : une date de relevé qui ne commence pas par AAAA-MM-JJT → `export:date-illisible`, rien d'écrit.
 *            Jumeau : la forme ISO au 30/11 → écrit.
 *   T164 (N) (R) — la remise : ouverture, première lecture ou BEGIN IMMEDIATE qui lèvent → `remise:base-occupee` (verrou)
 *            ou `remise:base-illisible`, code 2, rien d'écrit, la base refermée. Jumeau : COMMIT.
 *   T165 (P) — LANCE compare les chemins réels (chemin réel injecté).
 *   T166 (O) (R) — vraie base, pour de vrai : `remise:copie-incomplete` (-wal) et `remise:copie-est-la-base`, rien
 *            d'ouvert pour écrire. Jumeaux : -wal de même taille, -wal de la base vide ou absent.
 *   Les témoins de R et P sur le disque, une base jetable et un port local (T167 à T171) sont dans
 *   classements365Outils.test.mjs : lancés par l'orchestrateur seulement.
 * Lot D-2d (14/12/2026, corrections de la relecture Fable du lot D-2c), à la fin du fichier :
 *   T179 (R) (R) — l'export : `-journal` non vide → `export:journal-present` ; ouverture ou lecture qui lèvent →
 *            `export:base-illisible` (code 2) ; écriture qui lève → `export:ecriture-impossible` (code 1), le temporaire
 *            effacé. Jumeaux : `-journal` vide ou absent → écrit ; sans erreur, le temporaire renommé.
 *   T180 (V) (R) — la sortie de l'export : pas `.json`, nom de la base, dossier de la vraie base (texte ou chemin réel),
 *            jonction vers OneDrive ou hors de CoteMaster → `export:sortie-refusee`. Jumeaux : un `.json` neuf ailleurs.
 *   T181 (Q) (R) — la remise sur la vraie base : sha1 du `.db` ou du `-wal` de la copie différents, `-wal` non vide de la
 *            copie seule → `remise:copie-differente` ; une ligne dit le temps du calcul. Jumeaux : sha1 égaux.
 *   T182 (S) (R) — la lecture sous le verrou, avant toute écriture, qui lève → ROLLBACK, code 2 ; le code étendu d'un verrou
 *            (`errcode & 0xff`). Jumeaux : COMMIT ; une erreur APRÈS les écritures → code 1.
 *   `depsRemise` répond aussi pour `sha1Fichier` (le même sha1 pour tout fichier) et `horloge` (constat Q), sans disque.
 *   Les témoins sur base jetable de T et U (T183 à T185) sont dans classements365Outils.test.mjs (orchestrateur seulement).
 * Lot D-2e (14-15/12/2026, corrections de la relecture Fable du lot D-2d), à la fin du fichier :
 *   T186 (K) (R) — la remise pour de vrai : les ports RE-SONDÉS juste avant l'ouverture en écriture ; fermés puis 5173 qui
 *            répond → `remise:serveur-ouvert`, rien d'ouvert en écriture. Jumeau : fermés aux deux tours → COMMIT.
 *   T187 (K) — vraie base : AVANT les sha1, la taille à lire, la durée estimée, « ne rien fermer, ne pas relancer ».
 *   T188 (M) — vraie base : toute sortie sans « Fait » après l'ouverture en écriture dit « Recopier le trio avant de
 *            relancer ». Jumeaux : base du bac, refus d'avant l'ouverture, « Fait ».
 *   T189 (P) — une fermeture finale qui lève ne remplace pas le résultat rendu. Jumeau : fermeture sans erreur.
 *   T190 (N) (R) — l'export : relecture qui lève → `export:relecture-impossible` ; effacement qui lève → le fichier nommé.
 *            Jumeaux : le texte de T136 ; relecture conforme → écrit.
 *   T191 (O) (R) — l'écrivain de l'export n'efface pas un temporaire DÉJÀ LÀ (EEXIST), il le nomme. Jumeaux : autres
 *            erreurs → effacé ; sans erreur → renommé.
 *   Le témoin sur base jetable de L (T192) est dans classements365Outils.test.mjs (orchestrateur seulement).
 * Lot D-2f (15/12/2026, corrections e-B, e-C, e-D de la relecture Fable du lot D-2e), à la fin du fichier :
 *   T186 et T187 changés : un troisième tour de sondes (e-C) ; la durée sans « au plus » (e-B).
 *   T196 (e-C) — la remise pour de vrai : une TROISIÈME sonde des ports APRÈS le COMMIT ; un port qui répond → « Fait » dit
 *            « CôteMaster a démarré pendant la remise : le fermer et le relancer » ; une sonde qui lève → « Fait » le dit,
 *            jamais un ÉCHEC. Jumeau : fermés aux trois tours → « Fait » d'avant, mot pour mot.
 *   T197 (e-D) (R) — l'export : le temporaire relu et vérifié AVANT le renommage ; relu différent ou relecture qui lève →
 *            code 1, jamais renommé, le temporaire effacé (ou nommé). Jumeau : conforme → relu, renommé, relu à nouveau.
 * Lot D-2g (15/12/2026, corrections f-D, f-E, f-F, f-O de la relecture Fable du lot D-2f), à la fin du fichier :
 *   T202 (f-D) — la remise pour de vrai : « Écritures validées (COMMIT) ; dernière vérification des ports… » juste après le
 *            COMMIT, avant la troisième sonde. Jumeaux : ROLLBACK, refus au second tour → jamais cette ligne.
 *   T203 (f-E) — après un COMMIT réussi, ce qui lève ensuite (le journal) : code 0, « COMMIT fait ; la suite a levé : … »,
 *            jamais « ROLLBACK : rien n'est changé ». Jumeau : le journal qui lève avant le COMMIT → ÉCHEC, ROLLBACK, code 1.
 *   T204 (f-F) — l'écrivain PAR DÉFAUT de l'export force le temporaire sur le disque (ouvrir, écrire, fsync, fermer) AVANT la
 *            relecture ; module fs fabriqué et injecté, aucun disque. Jumeaux : EEXIST, écriture ou forçage qui lèvent.
 *   T205 (f-O) (R) — l'export : renommage (EBUSY) et effacement (EPERM) qui lèvent → `export:ecriture-impossible`, code 1,
 *            le temporaire NOMMÉ. Jumeau : l'effacement réussit → « le fichier temporaire est effacé ».
 * Lot D-2h (15/12/2026, constat g-D de la relecture Fable du lot D-2g) : trois jumeaux de plus dans T204, sur les gardes de
 *   ecrireEtForcer (le code de l'export, juste, n'est pas changé) : une écriture courte (la moitié, puis le reste) → deux
 *   gestes « ecrire », le texte entier, puis forcé et fermé ; writeSync qui rend 0 → « n'avance plus », fermé, effacé,
 *   jamais relu ni renommé (le faux lève à son 10e appel : un écrivain qui boucle rougit) ; closeSync qui lève après le
 *   forçage → l'erreur remonte, effacement tenté, jamais renommé. Aucun attendu existant changé.
 * Lot D-3 (15/12/2026, constats h-D, h-E, h-F de la relecture Fable du lot D-2h) : dans T204, essais seuls (le code de
 *   l'export, juste, n'est pas changé) : le faux writeSync note son 5e argument (null aux deux appels de l'écriture courte) ;
 *   un mode « la moitié puis 0 » → l'erreur dit « 18 octet(s) sur 37 » ; le faux rmSync note ses options et lève ENOENT
 *   sans `force` sur un fichier absent : un openSync en EACCES → effacement { force: true }, l'erreur d'origine sans
 *   `temporaireNonEfface`. Attendus changés : les trois gestes « effacer » portent `{ force: true }`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VRAIE_BASE } from '../src/config/bacASable.js';

globalThis.fetch = async () => {
  throw new Error('classements365Chemins.test : aucun réseau');
};

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
// Des chemins FABRIQUÉS sous essais-tmp\d2 : jamais créés (les faux ne touchent pas le disque).
const D2 = path.resolve(CODE, '..', 'essais-tmp', 'd2');
const FAUSSE_VRAIE = path.join(D2, 'fausse-vraie', 'match-stats.db');
const FAUSSE_COPIE = path.join(D2, 'fausse-copie', 'match-stats.db');
const FAUSSE_SORTIE = path.join(D2, 'fausse-sortie', 'standings_official-avant-D.json');
const DOSSIER_COPIE = path.join(D2, 'fausse-copie-trio');
const COTEMASTER = path.dirname(VRAIE_BASE);
// Le chemin du script tel qu'il vit au dépôt, sous OneDrive : une chaîne seulement, jamais lue.
const SCRIPT_SOUS_ONEDRIVE = 'C:\\Users\\PC\\OneDrive\\Bureau\\developement\\ProjetBot\\server\\scripts\\classements365-remise.mjs';

const X = await import('../scripts/classements365-export.mjs');
const R = await import('../scripts/classements365-remise.mjs');
const sha1 = (t) => crypto.createHash('sha1').update(String(t), 'utf8').digest('hex');

// Des tables fabriquées (le texte de `rows` est quelconque : seul son sha1 compte).
const LE_30_11 = '2026-11-30T22:30:43.329Z';
const ECRITE_PAR_D = '2026-12-14T23:31:00.000Z';
const table = (league, table_name, ord, fetched_at, contenu, season = 2026) => ({ league, season, table_name, ord, fetched_at, rows: JSON.stringify(contenu) });
const EPL = table('Premier League - England', 'Premier League', 0, LE_30_11, [{ rank: 1, teamName: 'Arsenal', points: 33 }]);
const APERTURA = table('Liga MX - Mexico', 'Apertura', 1, LE_30_11, [{ rank: 1, teamName: 'Toluca', points: 36 }]);
const CLAUSURA = table('Liga MX - Mexico', 'Clausura', 0, LE_30_11, [{ rank: 1, teamName: 'Toluca', points: 0 }]);

/** Une fausse base (objet JavaScript) : ses tables, et ses marques (null = table des marques absente). */
function fausseBase({ tables = [], marques = null } = {}) {
  return {
    fermee: false,
    prepare(sql) {
      if (/^SELECT league, season, table_name, ord, fetched_at, rows FROM standings_official /.test(sql)) return { all: () => tables.map((t) => ({ ...t })) };
      if (sql.includes('sqlite_master')) return { get: () => (marques ? { name: 'standings_official_sources' } : undefined) };
      if (/^SELECT COUNT\(\*\) AS n FROM standings_official_sources/.test(sql)) return { get: () => ({ n: marques.length }) };
      if (/^SELECT league, season, table_name, source, fetched_at FROM standings_official_sources/.test(sql)) return { all: () => marques.map((m) => ({ ...m })) };
      throw new Error(`fausse base : requête inattendue : ${sql}`);
    },
    close() {
      this.fermee = true;
    }
  };
}

/** Un espion : il note ses appels ; `rend` (fonction) dit sa réponse ; sans `rend`, il LÈVE (l'appel était interdit). */
function espion(nom, rend = null) {
  const f = (...args) => {
    f.appels.push(args);
    if (!rend) throw new Error(`${nom} : appel interdit dans cet essai`);
    return rend(...args);
  };
  f.appels = [];
  return f;
}

/** Les dépendances de l'export : toutes interdites par défaut (un oubli d'injection lève, il n'atteint jamais le disque). */
const depsExport = (o = {}) => ({
  ouvrir: espion('ouvrir'),
  taille: espion('taille'),
  existe: espion('existe'),
  ecrire: espion('ecrire'),
  relire: espion('relire'),
  effacer: espion('effacer'),
  journal: () => {},
  maintenant: () => '2026-12-14T10:00:00.000Z',
  ...o
});
/**
 * Les dépendances de la remise : toutes interdites par défaut. Lot D-2c (constat O) : `taille` (rend null : aucun -wal) et
 * `memeFichier` (rend faux : la copie n'est pas la base) RÉPONDENT par défaut, sans disque : la copie d'une vraie base
 * fabriquée (T97) passe ces deux contrôles comme avant ; T166 les injecte. Lot D-2d (constat Q) : de même `sha1Fichier`
 * (le même sha1 pour tout fichier : la copie fabriquée est « octet pour octet » la base) et `horloge` (0) ; T181 les injecte.
 */
const depsRemise = (o = {}) => ({
  sonder: espion('sonder'),
  existe: espion('existe'),
  ouvrirLecture: espion('ouvrirLecture'),
  ouvrirEcriture: espion('ouvrirEcriture'),
  lireExport: espion('lireExport'),
  taille: espion('taille', () => null),
  memeFichier: espion('memeFichier', () => false),
  sha1Fichier: espion('sha1Fichier', () => ({ sha1: 'da39a3ee5e6b4b0d3255bfef95601890afd80709', octets: 4096 })),
  horloge: () => 0,
  journal: () => {},
  ...o
});
// Lot D-2d (constat R) : l'export demande aussi la taille du `-journal` ; la copie fabriquée n'en a pas (null), comme pas
// de `-wal` (le faux disque changé : avant, toute autre annexe que le -wal « faisait » 4096 octets).
const tailleCopie = (p) => (/-(wal|journal)$/.test(p) ? null : 4096);
const tousFermes = () => 'ferme';

/**
 * Une fausse base pour ÉCRIRE (objet JavaScript, T142) : les requêtes de la remise, et une transaction simulée
 * (`BEGIN IMMEDIATE` prend un instantané, `ROLLBACK` le remet, `COMMIT` le jette). Toute autre commande lève.
 * `run` rend { changes } : le nombre de lignes vraiment touchées, comme SQLite.
 */
function fausseBaseEcriture({ tables = [], marques = null } = {}) {
  const copie = (x) => JSON.parse(JSON.stringify(x));
  const memeTable = (t, league, season, nom) => t.league === league && Number(t.season) === Number(season) && t.table_name === nom;
  const db = {
    etat: { tables: copie(tables), marques: copie(marques) },
    instantane: null,
    execs: [],
    fermee: false,
    exec(sql) {
      db.execs.push(sql);
      if (sql === 'BEGIN IMMEDIATE') {
        if (db.instantane) throw new Error('fausse base : une transaction est déjà ouverte');
        db.instantane = copie(db.etat);
      } else if (sql === 'COMMIT' || sql === 'ROLLBACK') {
        if (!db.instantane) throw new Error(`fausse base : ${sql} sans transaction`);
        if (sql === 'ROLLBACK') db.etat = db.instantane;
        db.instantane = null;
      } else throw new Error(`fausse base : commande inattendue : ${sql}`);
    },
    prepare(sql) {
      const changer = (league, season, nom, f) => {
        const visees = db.etat.tables.filter((t) => memeTable(t, league, season, nom));
        visees.forEach(f);
        return { changes: visees.length };
      };
      if (sql.startsWith('SELECT league, season, table_name, ord, fetched_at, rows FROM standings_official ')) return { all: () => copie(db.etat.tables) };
      if (sql.includes('sqlite_master')) return { get: () => (db.etat.marques ? { name: 'standings_official_sources' } : undefined) };
      if (sql.startsWith('SELECT league, season, table_name, source, fetched_at FROM standings_official_sources')) return { all: () => copie(db.etat.marques) };
      if (sql.startsWith('UPDATE standings_official SET rows = ?, fetched_at = ?, ord = ? WHERE ')) {
        return { run: (rows, fetchedAt, ord, league, season, nom) => changer(league, season, nom, (t) => Object.assign(t, { rows, fetched_at: fetchedAt, ord })) };
      }
      if (sql.startsWith('UPDATE standings_official SET ord = ? WHERE ')) return { run: (ord, league, season, nom) => changer(league, season, nom, (t) => Object.assign(t, { ord })) };
      if (sql.startsWith('DELETE FROM standings_official WHERE ')) {
        return {
          run: (league, season, nom) => {
            const avant = db.etat.tables.length;
            db.etat.tables = db.etat.tables.filter((t) => !memeTable(t, league, season, nom));
            return { changes: avant - db.etat.tables.length };
          }
        };
      }
      if (sql === 'DELETE FROM standings_official_sources') {
        return {
          run: () => {
            const n = db.etat.marques.length;
            db.etat.marques = [];
            return { changes: n };
          }
        };
      }
      throw new Error(`fausse base : requête inattendue : ${sql}`);
    },
    close() {
      db.fermee = true;
    }
  };
  return db;
}
/** Le texte d'un export, comme classements365-export.mjs l'écrit. */
const texteExport = (tables) => JSON.stringify({ nombre: tables.length, tables: tables.map((t) => ({ ...t, sha1: sha1(t.rows) })) });

// ---------------------------------------------------------------------------------------------------------------------

test('T86. L’export refuse la vraie base (chemin injecté) avant toute ouverture ; jumeau : une copie du bac est acceptée', async () => {
  const d = depsExport();
  const r = await X.executerExport({ argv: ['--base', FAUSSE_VRAIE, '--sortie', FAUSSE_SORTIE], vraieBase: FAUSSE_VRAIE, ...d });
  assert.equal(r.code, 2);
  assert.equal(r.refus, 'export:base-refusee');
  assert.match(r.lignes.at(-1), /^REFUS export:base-refusee — .*VRAIE base/);
  for (const nom of ['ouvrir', 'taille', 'existe', 'ecrire']) assert.equal(d[nom].appels.length, 0, `${nom} appelé`);
  assert.equal(fs.existsSync(FAUSSE_SORTIE), false, 'rien de créé');
  // Sans --base non plus, rien d'ouvert.
  const r2 = await X.executerExport({ argv: ['--sortie', FAUSSE_SORTIE], vraieBase: FAUSSE_VRAIE, ...depsExport() });
  assert.equal(r2.refus, 'export:base-refusee');
  // Jumeau : une copie du bac (chemin fabriqué, lue par une fausse base) → acceptée ; à blanc, rien d'écrit.
  const base = fausseBase({ tables: [EPL, APERTURA] });
  const j = depsExport({ ouvrir: espion('ouvrir', () => base), taille: espion('taille', tailleCopie), existe: espion('existe', () => false) });
  const v = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE], vraieBase: FAUSSE_VRAIE, ...j });
  assert.equal(v.code, 0, v.lignes.join('\n'));
  assert.equal(v.refus, null);
  assert.deepEqual(j.ouvrir.appels, [[FAUSSE_COPIE]]);
  assert.equal(base.fermee, true, 'la base lue est refermée');
  assert.equal(j.ecrire.appels.length, 0, 'à blanc : rien d’écrit');
  assert.match(v.lignes.at(-1), /^À blanc : 2 tables seraient écrites dans /);
});

test('T133. L’export : sortie sous OneDrive ou hors de %USERPROFILE%\\CoteMaster refusée, sortie déjà là refusée ; jumeau : sortie neuve', async () => {
  const essai = async (sortie, existe = () => false) => {
    const d = depsExport({ taille: espion('taille', tailleCopie), existe: espion('existe', existe) });
    const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', sortie], vraieBase: FAUSSE_VRAIE, ...d });
    assert.equal(d.ouvrir.appels.length, 0, 'rien d’ouvert');
    assert.equal(d.ecrire.appels.length, 0, 'rien d’écrit');
    return r;
  };
  const od = await essai('C:\\Users\\PC\\OneDrive\\Bureau\\standings_official-avant-D.json');
  assert.deepEqual([od.code, od.refus], [2, 'export:sortie-refusee']);
  assert.match(od.lignes.at(-1), /sous OneDrive/);
  const dehors = await essai('C:\\Temp\\standings_official-avant-D.json');
  assert.deepEqual([dehors.code, dehors.refus], [2, 'export:sortie-refusee']);
  assert.match(dehors.lignes.at(-1), /n'est pas sous /);
  const deja = await essai(FAUSSE_SORTIE, (p) => p === FAUSSE_SORTIE);
  assert.deepEqual([deja.code, deja.refus], [2, 'export:sortie-existe']);
  // Jumeau : une sortie neuve sous %USERPROFILE%\CoteMaster → acceptée (la lecture suit). Lot D-2d (constat V) : la sortie est
  // jugée aussi sur son chemin réel ; le chemin réel est injecté (le texte tel quel) : le dossier `sauvegardes` n'est pas
  // regardé sur le disque.
  const base = fausseBase({ tables: [EPL] });
  const d = depsExport({ ouvrir: espion('ouvrir', () => base), taille: espion('taille', tailleCopie), existe: espion('existe', () => false), reel: (p) => path.resolve(String(p)) });
  const ok = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', path.join(COTEMASTER, 'sauvegardes', 'essai-neuf.json')], vraieBase: FAUSSE_VRAIE, ...d });
  assert.deepEqual([ok.code, ok.refus], [0, null]);
  assert.equal(d.ouvrir.appels.length, 1);
});

test('T134. L’export : un -wal non vide à côté de la copie est refusé, rien d’ouvert ; jumeau : un -wal vide passe', async () => {
  const d = depsExport({ taille: espion('taille', (p) => (p.endsWith('-wal') ? 12 : 4096)), existe: espion('existe', () => false) });
  const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE], vraieBase: FAUSSE_VRAIE, ...d });
  assert.deepEqual([r.code, r.refus], [2, 'export:wal-present']);
  assert.match(r.lignes.at(-1), /-wal existe et n'est pas vide \(12 octets\)/);
  assert.equal(d.ouvrir.appels.length, 0);
  // Jumeau : un -wal de 0 octet (la sauvegarde décompressée n'en a pas, une copie arrêtée proprement en a un vide).
  const base = fausseBase({ tables: [EPL] });
  // Lot D-2d (constat R) : pas de `-journal` non plus (null) ; avant, le faux disque lui donnait 4096 octets.
  const j = depsExport({ ouvrir: espion('ouvrir', () => base), taille: espion('taille', (p) => (p.endsWith('-wal') ? 0 : p.endsWith('-journal') ? null : 4096)), existe: espion('existe', () => false) });
  const ok = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE], vraieBase: FAUSSE_VRAIE, ...j });
  assert.deepEqual([ok.code, ok.refus], [0, null]);
  // Une base absente (ou vide) n'est pas ouverte non plus.
  const vide = depsExport({ taille: espion('taille', () => null) });
  const z = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE], vraieBase: FAUSSE_VRAIE, ...vide });
  assert.deepEqual([z.code, z.refus], [2, 'export:base-absente']);
  assert.equal(vide.ouvrir.appels.length, 0);
});

test('T135. L’export (fausse base) : une table du 02/12 ou des marques de D → refus qui les nomme, rien d’écrit ; jumeau : écrit une fois', async () => {
  const lancer = async (base, pourDeVrai = false, relire = null) => {
    const d = depsExport({
      ouvrir: espion('ouvrir', () => base),
      taille: espion('taille', tailleCopie),
      existe: espion('existe', () => false),
      ecrire: espion('ecrire', (sortie, texte) => {
        d.ecrit = texte;
      }),
      relire: espion('relire', relire ?? (() => d.ecrit)),
      effacer: espion('effacer', () => {})
    });
    const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, ...(pourDeVrai ? ['--pour-de-vrai'] : [])], vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  const apres = table('Super Lig - Turkey', 'Super Lig', 0, '2026-12-02T00:31:00.000Z', [{ rank: 1 }], 2025);
  const a = await lancer(fausseBase({ tables: [EPL, apres] }), true);
  assert.deepEqual([a.r.code, a.r.refus], [2, 'export:table-apres-30-11']);
  assert.match(a.r.lignes.at(-1), /1 table\(s\) relevée\(s\) le 01\/12 ou après : Super Lig - Turkey \| 2025 \| Super Lig \(2026-12-02T00:31:00\.000Z\)/);
  assert.equal(a.d.ecrire.appels.length, 0, 'rien d’écrit');
  // Minuit de Paris le 01/12 (23 h UTC le 30/11) est encore « au 30/11 » en texte UTC : la règle est celle de la conception.
  const m = await lancer(fausseBase({ tables: [EPL], marques: [{ league: 'x', season: 2026, table_name: 'y', source: 'fotmob', fetched_at: LE_30_11 }] }), true);
  assert.deepEqual([m.r.code, m.r.refus], [2, 'export:marques-presentes']);
  assert.equal(m.d.ecrire.appels.length, 0);
  // Jumeau : tout au 30/11, table des marques présente mais vide → écrit une fois, relu, sha1 notés = recalculés.
  const ok = await lancer(fausseBase({ tables: [EPL, APERTURA, CLAUSURA], marques: [] }), true);
  assert.deepEqual([ok.r.code, ok.r.refus], [0, null], ok.r.lignes.join('\n'));
  assert.equal(ok.d.ecrire.appels.length, 1);
  assert.equal(ok.d.ecrire.appels[0][0], FAUSSE_SORTIE);
  const lu = JSON.parse(ok.d.ecrit);
  assert.equal(lu.nombre, 3);
  for (const t of lu.tables) {
    assert.deepEqual(Object.keys(t), ['league', 'season', 'table_name', 'ord', 'fetched_at', 'rows', 'sha1']);
    assert.equal(t.sha1, sha1(t.rows));
  }
  assert.deepEqual(lu.tables.map((t) => t.table_name), ['Premier League', 'Apertura', 'Clausura'], 'l’ordre de la lecture');
  assert.match(ok.r.lignes.at(-1), /^Écrit : .* \(3 tables, sha1 du fichier [0-9a-f]{40}\) ; 3 tables relues, sha1 recalculés = notés\.$/);
});

test('T136. L’export pour de vrai : une relecture fausse rend le code 1 et efface le fichier écrit', async () => {
  const base = fausseBase({ tables: [EPL, APERTURA] });
  const d = depsExport({
    ouvrir: espion('ouvrir', () => base),
    taille: espion('taille', tailleCopie),
    existe: espion('existe', () => false),
    ecrire: espion('ecrire', (s, texte) => {
      d.ecrit = texte;
    }),
    // Le disque rend autre chose que ce qui a été écrit : une table changée, son sha1 resté.
    relire: espion('relire', () => d.ecrit.replace('Arsenal', 'Chelsea')),
    effacer: espion('effacer', () => {})
  });
  const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrai'], vraieBase: FAUSSE_VRAIE, ...d });
  assert.deepEqual([r.code, r.refus], [1, 'export:relecture-differente']);
  assert.deepEqual(d.effacer.appels, [[FAUSSE_SORTIE]]);
  assert.match(r.lignes.at(-1), /table relue différente : Premier League - England \| 2026 \| Premier League/);
});

test('T94. La remise --chemins : vraie base acceptée, OneDrive refusé, le script sous OneDrive jamais jugé ; rien d’ouvert ni sondé', async () => {
  const copie = path.join(COTEMASTER, 'bac-a-sable', 'pistes', 'p-365', 'd', 'copie-seance');
  const exportVrai = path.join(COTEMASTER, 'sauvegardes', 'standings_official-avant-D.json');
  const essai = async (argv) => {
    const d = depsRemise();
    const r = await R.executerRemise({ argv: ['--chemins', ...argv], script: SCRIPT_SOUS_ONEDRIVE, enService: true, ...d });
    for (const nom of ['sonder', 'existe', 'ouvrirLecture', 'ouvrirEcriture', 'lireExport']) assert.equal(d[nom].appels.length, 0, `${nom} appelé en mode --chemins`);
    return r;
  };
  // D'abord des chemins FABRIQUÉS (vraie base injectée dans le bac) : un mutant qui casse une règle fait tomber l'essai ICI,
  // avant les vrais chemins de la séance (ces derniers ne sont alors jamais regardés sur le disque, même par un mutant).
  const fab = async (argv) => {
    const d = depsRemise();
    const r = await R.executerRemise({ argv: ['--chemins', ...argv], script: SCRIPT_SOUS_ONEDRIVE, enService: true, vraieBase: FAUSSE_VRAIE, ...d });
    for (const nom of ['sonder', 'existe', 'ouvrirLecture', 'ouvrirEcriture', 'lireExport']) assert.equal(d[nom].appels.length, 0, `${nom} appelé en mode --chemins`);
    return r;
  };
  const copieFab = path.join(D2, 'fausse-copie-trio');
  const exportFab = path.join(D2, 'fausse-sortie', 'export.json');
  const v = await fab(['--base', FAUSSE_VRAIE, '--copie', copieFab, '--export', exportFab]);
  assert.equal(v.code, 0, v.lignes.join('\n'));
  assert.ok(v.lignes.includes(`--base : accepté (la vraie base de l'appli : ${FAUSSE_VRAIE})`), v.lignes.join('\n'));
  // Un dossier « OneDrive » dans le bac : refusé sur le texte (sans la règle, la base du bac serait acceptée).
  const odFab = await fab(['--base', path.join(D2, 'OneDrive', 'match-stats.db'), '--copie', copieFab, '--export', exportFab]);
  assert.equal(odFab.code, 2, odFab.lignes.join('\n'));
  assert.ok(odFab.lignes.some((l) => /^--base : refusé \(sous OneDrive : /.test(l)), odFab.lignes.join('\n'));
  // Le dossier de la vraie base n'est jamais une copie (ici sous CoteMaster sans en être la racine : la règle est vue).
  const dossierVrai = await fab(['--base', FAUSSE_VRAIE, '--copie', path.dirname(FAUSSE_VRAIE), '--export', exportFab]);
  assert.equal(dossierVrai.code, 2, dossierVrai.lignes.join('\n'));
  assert.ok(dossierVrai.lignes.includes(`--copie : refusé (${path.dirname(FAUSSE_VRAIE)} est le dossier de la vraie base)`), dossierVrai.lignes.join('\n'));
  // Les vrais chemins de la séance : trois « accepté », code 0, malgré le script sous OneDrive (et D branchée).
  const ok = await essai(['--base', VRAIE_BASE, '--copie', copie, '--export', exportVrai]);
  assert.equal(ok.code, 0, ok.lignes.join('\n'));
  assert.ok(ok.lignes.includes(`--base : accepté (la vraie base de l'appli : ${VRAIE_BASE})`), ok.lignes.join('\n'));
  assert.ok(ok.lignes.includes(`--copie : accepté (dossier sous ${COTEMASTER}, hors OneDrive : ${copie})`));
  assert.ok(ok.lignes.includes(`--export : accepté (fichier sous ${COTEMASTER}, hors OneDrive : ${exportVrai})`));
  assert.ok(ok.lignes.some((l) => l === `Chemin du script : jamais jugé (${SCRIPT_SOUS_ONEDRIVE}).`));
  assert.equal(ok.lignes.filter((l) => /refusé/.test(l)).length, 0, 'aucun refus (le script n’est pas jugé)');
  // La casse ne trompe pas : la vraie base en majuscules reste la vraie base.
  const maj = await essai(['--base', VRAIE_BASE.toUpperCase(), '--export', exportVrai]);
  assert.equal(maj.code, 0);
  assert.ok(maj.lignes.some((l) => /^--base : accepté \(la vraie base de l'appli/.test(l)));
  assert.ok(maj.lignes.includes('--copie : non jugé (pas donnée (rien à juger ; la vraie base l’exige au contrôle 5))'));
  // Une base sous OneDrive : « refusé (sous OneDrive) », code 2.
  const od = await essai(['--base', 'C:\\Users\\PC\\OneDrive\\Bureau\\developement\\ProjetBot\\server\\data\\match-stats.db', '--copie', copie, '--export', exportVrai]);
  assert.equal(od.code, 2);
  assert.ok(od.lignes.some((l) => /^--base : refusé \(sous OneDrive : /.test(l)), od.lignes.join('\n'));
  // Copie et export : sous OneDrive, hors de CoteMaster, ou le dossier de la vraie base → refusés.
  const mauvais = await essai(['--base', VRAIE_BASE, '--copie', COTEMASTER, '--export', 'C:\\Temp\\export.json']);
  assert.equal(mauvais.code, 2);
  assert.ok(mauvais.lignes.some((l) => /^--copie : refusé \(/.test(l)));
  assert.ok(mauvais.lignes.some((l) => /^--export : refusé \(C:\\Temp\\export\.json n'est pas un fichier sous /.test(l)));
  const od2 = await essai(['--base', VRAIE_BASE, '--copie', 'C:\\Users\\PC\\OneDrive\\copie', '--export', 'C:\\Users\\PC\\OneDrive\\export.json']);
  assert.ok(od2.lignes.some((l) => /^--copie : refusé \(sous OneDrive/.test(l)));
  assert.ok(od2.lignes.some((l) => /^--export : refusé \(sous OneDrive/.test(l)));
  // Une base qui n'est ni la vraie ni dans le bac : refusée (vraie base injectée : l'essai ne regarde jamais le vrai fichier).
  const d = depsRemise();
  const ailleurs = await R.executerRemise({ argv: ['--chemins', '--base', 'C:\\Temp\\match-stats.db', '--export', exportVrai], script: SCRIPT_SOUS_ONEDRIVE, vraieBase: FAUSSE_VRAIE, ...d });
  for (const nom of ['sonder', 'existe', 'ouvrirLecture', 'ouvrirEcriture', 'lireExport']) assert.equal(d[nom].appels.length, 0);
  assert.equal(ailleurs.code, 2);
  assert.ok(ailleurs.lignes.some((l) => /^--base : refusé \(.*n'est pas dans le bac à sable/.test(l)));
});

test('T95. D branchée : --pour-de-vrai refusé (`remise:d-branchee`), rien d’ouvert ; jumeau : constante fausse → contrôle suivant', async () => {
  const argv = ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE];
  const d = depsRemise();
  const r = await R.executerRemise({ argv: [...argv, '--pour-de-vrai'], enService: true, vraieBase: FAUSSE_VRAIE, ...d });
  assert.deepEqual([r.code, r.refus], [2, 'remise:d-branchee']);
  assert.match(r.lignes.at(-1), /^REFUS remise:d-branchee — CLASSEMENTS_365_EN_SERVICE est vrai/);
  for (const nom of ['sonder', 'existe', 'ouvrirLecture', 'ouvrirEcriture', 'lireExport']) assert.equal(d[nom].appels.length, 0, `${nom} appelé`);
  // Jumeau : constante fausse → le contrôle suivant (les ports ; ici 4000 répond).
  const j = depsRemise({ sonder: espion('sonder', (port) => (port === 4000 ? 'repond' : 'ferme')) });
  const s = await R.executerRemise({ argv: [...argv, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...j });
  assert.deepEqual([s.code, s.refus], [2, 'remise:serveur-ouvert']);
  assert.equal(j.ouvrirLecture.appels.length + j.ouvrirEcriture.appels.length, 0);
  // À blanc, D branchée : un avertissement, pas ce refus (la remise à blanc de la séance tourne depuis le dépôt, D branchée).
  const b = depsRemise({ sonder: espion('sonder', (port) => (port === 4000 ? 'repond' : 'ferme')) });
  const ab = await R.executerRemise({ argv, enService: true, vraieBase: FAUSSE_VRAIE, ...b });
  assert.equal(ab.refus, 'remise:serveur-ouvert');
  assert.ok(ab.lignes.some((l) => /^Attention : D est branchée/.test(l)));
});

test('T96. La remise : 5173 répond → `remise:serveur-ouvert`, les 4 sondes faites ; jumeau : tout fermé → la suite', async () => {
  const argv = ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE];
  const d = depsRemise({ sonder: espion('sonder', (port, hote) => (port === 5173 && hote === '127.0.0.1' ? 'repond' : 'ferme')) });
  const r = await R.executerRemise({ argv, enService: false, vraieBase: FAUSSE_VRAIE, ...d });
  assert.deepEqual([r.code, r.refus], [2, 'remise:serveur-ouvert']);
  assert.match(r.lignes.at(-1), /quelque chose répond \(127\.0\.0\.1:5173 repond\)/);
  assert.deepEqual(d.sonder.appels, [[4000, '127.0.0.1'], [4000, '::1'], [5173, '127.0.0.1'], [5173, '::1']]);
  assert.equal(d.ouvrirLecture.appels.length + d.ouvrirEcriture.appels.length + d.existe.appels.length, 0, 'rien d’ouvert');
  // Un silence (délai) refuse aussi ; une adresse inconnue du PC (::1 absente) ne refuse pas.
  const sil = await R.executerRemise({ argv, enService: false, vraieBase: FAUSSE_VRAIE, ...depsRemise({ sonder: espion('sonder', (p, h) => (p === 4000 && h === '::1' ? 'silence' : 'ferme')) }) });
  assert.equal(sil.refus, 'remise:serveur-ouvert');
  // Jumeau : tout fermé (::1 inconnue) → la suite : ici l'export illisible.
  const j = depsRemise({
    sonder: espion('sonder', (p, h) => (h === '::1' ? 'erreur EADDRNOTAVAIL' : 'ferme')),
    existe: espion('existe', () => true),
    lireExport: espion('lireExport', () => '{ pas du JSON')
  });
  const s = await R.executerRemise({ argv, enService: false, vraieBase: FAUSSE_VRAIE, ...j });
  assert.deepEqual([s.code, s.refus], [2, 'remise:export-illisible']);
  assert.equal(j.sonder.appels.length, 4);
  assert.equal(j.ouvrirEcriture.appels.length, 0);
});

test('T97. « Vraie base » fabriquée : à blanc, sans --copie, copie différente → trois motifs exacts ; jumeau : copie conforme → la suite', async () => {
  const etat = [EPL, APERTURA];
  // 1. À blanc : jamais ouverte.
  const a = depsRemise();
  const r1 = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--export', FAUSSE_SORTIE], enService: false, vraieBase: FAUSSE_VRAIE, ...a });
  assert.deepEqual([r1.code, r1.refus], [2, 'remise:vraie-base-a-blanc']);
  for (const nom of ['sonder', 'existe', 'ouvrirLecture', 'ouvrirEcriture', 'lireExport']) assert.equal(a[nom].appels.length, 0, `${nom} appelé`);
  // 2. Pour de vrai, sans --copie : refus après les ports, rien d'ouvert.
  const b = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', () => true) });
  const r2 = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...b });
  assert.deepEqual([r2.code, r2.refus], [2, 'remise:copie-absente']);
  assert.equal(b.ouvrirLecture.appels.length + b.ouvrirEcriture.appels.length, 0);
  // … une copie donnée mais sans le fichier de la base dedans : copie-absente aussi.
  const b2 = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', (p) => p === FAUSSE_VRAIE) });
  const r2b = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--copie', DOSSIER_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...b2 });
  assert.equal(r2b.refus, 'remise:copie-absente');
  // 3. Une copie dont une table diffère (rows) : copie-differente, qui la nomme ; rien d'ouvert pour écrire.
  const copieBase = path.join(DOSSIER_COPIE, 'match-stats.db');
  const ouvrir = (tablesCopie) => espion('ouvrirLecture', (p) => fausseBase({ tables: p === FAUSSE_VRAIE ? etat : tablesCopie }));
  const c = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', () => true), ouvrirLecture: ouvrir([EPL, { ...APERTURA, rows: '[]' }]) });
  const r3 = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--copie', DOSSIER_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...c });
  assert.deepEqual([r3.code, r3.refus], [2, 'remise:copie-differente']);
  assert.match(r3.lignes.at(-1), /table Liga MX - Mexico \| 2026 \| Apertura : sha1 différents/);
  assert.deepEqual(c.ouvrirLecture.appels, [[FAUSSE_VRAIE], [copieBase]]);
  assert.equal(c.ouvrirEcriture.appels.length, 0);
  // … une marque de plus dans la copie : différente aussi.
  const c2 = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', () => true), ouvrirLecture: espion('ouvrirLecture', (p) => fausseBase({ tables: etat, marques: p === FAUSSE_VRAIE ? [] : [{ league: 'x', season: 2026, table_name: 'y', source: '365scores', fetched_at: ECRITE_PAR_D }] })) });
  const r3b = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--copie', DOSSIER_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...c2 });
  assert.equal(r3b.refus, 'remise:copie-differente');
  // Jumeau : copie conforme → la suite (l'export, ici au sha1 faux).
  const exportFaux = JSON.stringify({ nombre: 1, tables: [{ ...EPL, sha1: 'faux' }] });
  const j = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', () => true), ouvrirLecture: ouvrir(etat), lireExport: espion('lireExport', () => exportFaux) });
  const r4 = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--copie', DOSSIER_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...j });
  assert.deepEqual([r4.code, r4.refus], [2, 'remise:export-illisible']);
  assert.match(r4.lignes.at(-1), /Premier League - England \| 2026 \| Premier League : sha1 recalculé ≠ noté/);
  assert.equal(j.ouvrirEcriture.appels.length, 0);
});

test('T137. Le plan de la remise (A4) : les cinq cas, et les trois refus qui nomment leur table', () => {
  const exportees = [EPL, APERTURA, CLAUSURA].map((t) => ({ ...t, sha1: sha1(t.rows) }));
  const enBase = (t, o = {}) => ({ league: t.league, season: t.season, table_name: t.table_name, ord: t.ord, fetched_at: t.fetched_at, sha1: sha1(t.rows), ...o });
  const neuve = { league: 'Liga MX - Mexico', season: 2026, table_name: 'Clausura 2027', ord: 2, fetched_at: ECRITE_PAR_D, sha1: sha1('[]') };
  const p = R.planDeLaRemise({
    tables: [
      enBase(EPL, { fetched_at: ECRITE_PAR_D, sha1: sha1('[1]') }), // 2. écrite par D
      enBase(APERTURA, { ord: -1 }), // 3. seulement déplacée (marque « fotmob » valide)
      enBase(CLAUSURA), // 1. identique
      neuve // 4. neuve, marque « 365scores » valide
    ],
    marques: [
      { league: EPL.league, season: 2026, table_name: EPL.table_name, source: '365scores', fetched_at: ECRITE_PAR_D },
      { league: APERTURA.league, season: 2026, table_name: 'Apertura', source: 'fotmob', fetched_at: LE_30_11 },
      { league: neuve.league, season: 2026, table_name: neuve.table_name, source: '365scores', fetched_at: ECRITE_PAR_D }
    ],
    exportees
  });
  assert.deepEqual(p.refus, []);
  assert.equal(p.rien, 1);
  assert.deepEqual(p.actions.map((a) => [a.quoi, a.table]), [
    ['remettre', 'Premier League - England | 2026 | Premier League'],
    ['deplacer', 'Liga MX - Mexico | 2026 | Apertura'],
    ['effacer', 'Liga MX - Mexico | 2026 | Clausura 2027']
  ]);
  const remettre = p.actions[0];
  assert.deepEqual([remettre.rows, remettre.fetched_at, remettre.ord], [EPL.rows, LE_30_11, 0], 'les valeurs de l’EXPORT');
  assert.equal(p.actions[1].ord, 1, 'Liga MX : −1 → 1');
  assert.equal(p.marques, 3);
  assert.deepEqual(R.resumeDuPlan(p).lignes.at(-1), '3 tables à remettre');
  // Les refus : changée par un autre (marque périmée), inconnue (hors de l'export, sans marque), disparue.
  const q = R.planDeLaRemise({
    tables: [enBase(EPL, { fetched_at: '2026-12-15T08:00:00.000Z', sha1: sha1('[2]') }), enBase(APERTURA), { ...neuve, table_name: 'Inconnue' }],
    marques: [{ league: EPL.league, season: 2026, table_name: EPL.table_name, source: '365scores', fetched_at: ECRITE_PAR_D }],
    exportees
  });
  assert.deepEqual(q.refus, [
    { code: 'remise:table-changee', table: 'Premier League - England | 2026 | Premier League' },
    { code: 'remise:table-disparue', table: 'Liga MX - Mexico | 2026 | Clausura' },
    { code: 'remise:table-inconnue', table: 'Liga MX - Mexico | 2026 | Inconnue' }
  ]);
  // Une table déplacée SANS marque valide n'est pas « seulement déplacée » : refus (quelqu'un d'autre a pu la bouger).
  const r = R.planDeLaRemise({ tables: [enBase(EPL), enBase(APERTURA, { ord: -1 }), enBase(CLAUSURA)], marques: [], exportees });
  assert.deepEqual(r.refus, [{ code: 'remise:table-changee', table: 'Liga MX - Mexico | 2026 | Apertura' }]);
  // Tout identique, aucune marque : « 0 table à remettre ».
  const z = R.planDeLaRemise({ tables: [enBase(EPL), enBase(APERTURA), enBase(CLAUSURA)], marques: [], exportees });
  assert.deepEqual([z.rien, z.actions.length, z.refus.length], [3, 0, 0]);
  assert.equal(R.resumeDuPlan(z).lignes.at(-1), '0 table à remettre');
});

test('T138. La remise à blanc (fausse base) : le plan dit, rien d’ouvert pour écrire ; « 0 table à remettre » ; une table changée refusée', async () => {
  const exportTexte = texteExport([EPL, APERTURA, CLAUSURA]);
  const lancer = (tables, marques) => {
    const d = depsRemise({
      sonder: espion('sonder', tousFermes),
      existe: espion('existe', () => true),
      ouvrirLecture: espion('ouvrirLecture', () => fausseBase({ tables, marques })),
      lireExport: espion('lireExport', () => exportTexte)
    });
    return R.executerRemise({ argv: ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE], enService: true, vraieBase: FAUSSE_VRAIE, ...d }).then((r) => ({ r, d }));
  };
  // La base de T90 : EPL écrite par D, Liga MX Apertura seulement déplacée, une table neuve.
  const neuve = table('Liga MX - Mexico', 'Clausura 2027', 2, ECRITE_PAR_D, []);
  const { r, d } = await lancer([{ ...EPL, fetched_at: ECRITE_PAR_D, rows: '[1]' }, { ...APERTURA, ord: -1 }, CLAUSURA, neuve], [
    { league: EPL.league, season: 2026, table_name: EPL.table_name, source: '365scores', fetched_at: ECRITE_PAR_D },
    { league: APERTURA.league, season: 2026, table_name: 'Apertura', source: 'fotmob', fetched_at: LE_30_11 },
    { league: neuve.league, season: 2026, table_name: neuve.table_name, source: '365scores', fetched_at: ECRITE_PAR_D }
  ]);
  assert.deepEqual([r.code, r.refus], [0, null], r.lignes.join('\n'));
  for (const l of [
    'Plan : 1 table identique à l\'export (rien à faire).',
    'Plan : 1 table écrite ou redatée par D, à remettre.',
    'Plan : 1 table seulement déplacée, ordre à remettre.',
    'Plan : 1 table neuve de D, à effacer.',
    'Plan : 3 marques de D à effacer.',
    'Plan : 3 tables à remettre.'
  ]) assert.ok(r.lignes.includes(l), `ligne attendue : ${l}\n${r.lignes.join('\n')}`);
  assert.equal(d.ouvrirEcriture.appels.length, 0, 'à blanc : rien d’ouvert pour écrire');
  assert.deepEqual(d.ouvrirLecture.appels, [[FAUSSE_COPIE]]);
  // L'étape 5 bis de la séance : une copie d'avant D → « 0 table à remettre ».
  const z = await lancer([EPL, APERTURA, CLAUSURA], null);
  assert.equal(z.r.code, 0);
  assert.ok(z.r.lignes.includes('Plan : 0 table à remettre.'));
  assert.equal(z.r.lignes.at(-1), 'À blanc : la remise n’a rien à faire (0 table à remettre).');
  // Une table changée par un autre : refus qui la nomme, code 2.
  const c = await lancer([{ ...EPL, rows: '[9]', fetched_at: '2026-12-15T08:00:00.000Z' }, APERTURA, CLAUSURA], []);
  assert.deepEqual([c.r.code, c.r.refus], [2, 'remise:table-changee']);
  assert.match(c.r.lignes.at(-1), /remise:table-changee : Premier League - England \| 2026 \| Premier League/);
});

test('T139. L’export relu par la remise (sha1 recalculés), et le contrôle final contre l’EXPORT (jamais contre le plan)', () => {
  const bon = R.lireLExport(texteExport([EPL, APERTURA]));
  assert.equal(bon.ok, true);
  assert.equal(bon.tables.length, 2);
  // Un rows retouché (sha1 resté) : illisible, qui nomme la table.
  const retouche = JSON.parse(texteExport([EPL, APERTURA]));
  retouche.tables[1].rows = '[]';
  const r = R.lireLExport(JSON.stringify(retouche));
  assert.equal(r.ok, false);
  assert.match(r.raison, /Liga MX - Mexico \| 2026 \| Apertura : sha1 recalculé ≠ noté/);
  // En double, incomplète, nombre faux, pas du JSON.
  assert.match(R.lireLExport(texteExport([EPL, EPL])).raison, /en double/);
  assert.match(R.lireLExport(JSON.stringify({ tables: [{ league: 'x' }] })).raison, /incomplète/);
  assert.match(R.lireLExport(JSON.stringify({ nombre: 3, tables: [] })).raison, /0 tables pour 3 annoncées/);
  assert.equal(R.lireLExport('{').ok, false);
  // Le contrôle final : égal à l'export et 0 marque → vert ; une table d'écart, un ordre, une marque restée → rouge.
  const ex = bon.tables;
  const etat = (tables, marques = []) => ({ tables: tables.map((t) => ({ league: t.league, season: t.season, table_name: t.table_name, ord: t.ord, fetched_at: t.fetched_at, sha1: t.sha1 })), marques });
  assert.equal(R.controleFinal(etat(ex), ex).ok, true);
  assert.match(R.controleFinal(etat([ex[0]]), ex).differences.join(' ; '), /Apertura : absente/);
  assert.match(R.controleFinal(etat([ex[0], { ...ex[1], ord: -1 }]), ex).differences.join(' ; '), /Apertura : ord différents/);
  assert.match(R.controleFinal(etat(ex, [{ league: 'x', season: 2026, table_name: 'y', source: 'fotmob', fetched_at: LE_30_11 }]), ex).differences.join(' ; '), /1 marque restée/);
  const enTrop = { league: 'Liga MX - Mexico', season: 2026, table_name: 'Clausura 2027', ord: 2, fetched_at: ECRITE_PAR_D, sha1: sha1('[]') };
  assert.match(R.controleFinal(etat([...ex, enTrop]), ex).differences.join(' ; '), /Clausura 2027 : seulement dans la base relue/);
});

test('T140. Les ouvertures par défaut, lues dans le code : l’export « immutable » en lecture seule, la remise à blanc en lecture seule', () => {
  // Les ouvertures par défaut ne s'essaient pas sans base : on lit le code (les essais sur base jetable, T87 à T93, sont à
  // l'orchestrateur). Un mutant qui ôte « immutable » ou la lecture seule fait rougir ICI.
  const texte = (nom) => fs.readFileSync(path.join(CODE, 'server', 'scripts', nom), 'utf8');
  const corps = (t, tete) => {
    const i = t.indexOf(tete);
    assert.ok(i >= 0, `absent du code : ${tete}`);
    return t.slice(i, t.indexOf('\n}\n', i));
  };
  const compte = (t, x) => t.split(x).length - 1;
  // L'export : UNE ouverture dans tout le fichier, en lecture seule « immutable » (ni -wal ni -shm posés), et c'est la sienne.
  const ex = texte('classements365-export.mjs');
  const immuable = corps(ex, 'async function ouvrirImmuable(chemin) {');
  assert.ok(immuable.includes("return new DatabaseSync(new URL(`${pathToFileURL(chemin).href}?immutable=1`), { readOnly: true });"), immuable);
  assert.equal(compte(ex, 'new DatabaseSync('), 1, 'une seule ouverture dans l’export');
  assert.equal(compte(ex, '\n  ouvrir = ouvrirImmuable,\n'), 1, 'l’ouverture par défaut de l’export est ouvrirImmuable');
  // La remise : à blanc, lecture seule ; deux ouvertures en tout ; l'écriture appelée une seule fois, après le retour d'à blanc.
  const re = texte('classements365-remise.mjs');
  const lecture = corps(re, 'async function ouvrirLectureParDefaut(chemin) {');
  assert.ok(lecture.includes('return new DatabaseSync(chemin, { readOnly: true });'), lecture);
  assert.equal(compte(re, 'new DatabaseSync('), 2, 'deux ouvertures dans la remise : lecture et écriture');
  assert.equal(compte(re, '\n  ouvrirLecture = ouvrirLectureParDefaut,\n'), 1, 'la lecture par défaut de la remise');
  assert.equal(compte(re, '\n  ouvrirEcriture = ouvrirEcritureParDefaut,\n'), 1, 'l’écriture par défaut de la remise');
  assert.equal(compte(re, 'await ouvrirEcriture('), 1, 'une seule ouverture pour écrire');
  const aBlanc = re.indexOf('\n  if (!o.pourDeVrai) {\n');
  assert.ok(aBlanc > 0 && re.indexOf('await ouvrirEcriture(') > aBlanc, 'l’écriture vient après la branche à blanc');
});

test('T141. Options inconnues, chemin refusé hors --chemins, base absente : motifs exacts, rien d’ouvert ; jumeaux', async () => {
  // 1. L'export : une option mal tapée (« --pour-de-vrais ») est refusée avant tout ; rien d'ouvert, rien d'écrit.
  const dx = depsExport();
  const x = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrais'], vraieBase: FAUSSE_VRAIE, ...dx });
  assert.deepEqual([x.code, x.refus], [2, 'export:option-inconnue']);
  assert.equal(x.lignes.at(-1), "REFUS export:option-inconnue — option(s) inconnue(s) : --pour-de-vrais. Rien n'est écrit.");
  for (const nom of ['ouvrir', 'taille', 'existe', 'ecrire', 'relire', 'effacer']) assert.equal(dx[nom].appels.length, 0, `${nom} appelé`);
  // … une option sans sa valeur aussi.
  const xv = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie'], vraieBase: FAUSSE_VRAIE, ...depsExport() });
  assert.equal(xv.lignes.at(-1), "REFUS export:option-inconnue — option(s) inconnue(s) : --sortie sans valeur. Rien n'est écrit.");
  // Jumeau : la même ligne bien tapée (« --pour-de-vrai ») → acceptée, écrite une fois.
  const base = fausseBase({ tables: [EPL], marques: [] });
  const jx = depsExport({
    ouvrir: espion('ouvrir', () => base),
    taille: espion('taille', tailleCopie),
    existe: espion('existe', () => false),
    ecrire: espion('ecrire', (s, t) => {
      jx.ecrit = t;
    }),
    relire: espion('relire', () => jx.ecrit),
    effacer: espion('effacer', () => {})
  });
  const xj = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrai'], vraieBase: FAUSSE_VRAIE, ...jx });
  assert.deepEqual([xj.code, xj.refus], [0, null], xj.lignes.join('\n'));
  assert.equal(jx.ecrire.appels.length, 1);

  // 2. La remise : « --chemin » (sans s) n'est pas « --chemins » : refusée (sans ce refus, elle irait plus loin que les chemins).
  const ARRETS = ['sonder', 'existe', 'ouvrirLecture', 'ouvrirEcriture', 'lireExport'];
  const dr = depsRemise();
  const r = await R.executerRemise({ argv: ['--chemin', '--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE], enService: false, vraieBase: FAUSSE_VRAIE, ...dr });
  assert.deepEqual([r.code, r.refus], [2, 'remise:option-inconnue']);
  assert.equal(r.lignes.at(-1), "REFUS remise:option-inconnue — option(s) inconnue(s) : --chemin. Rien n'est écrit.");
  for (const nom of ARRETS) assert.equal(dr[nom].appels.length, 0, `${nom} appelé`);
  // Jumeau : « --chemins » → les chemins seuls, acceptés, rien d'ouvert ni sondé.
  const jr = depsRemise();
  const rj = await R.executerRemise({ argv: ['--chemins', '--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE], enService: false, vraieBase: FAUSSE_VRAIE, ...jr });
  assert.deepEqual([rj.code, rj.refus], [0, null], rj.lignes.join('\n'));
  assert.equal(rj.lignes.at(-1), 'Tous les chemins donnés sont acceptés.');
  for (const nom of ARRETS) assert.equal(jr[nom].appels.length, 0, `${nom} appelé`);

  // 3. Hors --chemins, un chemin refusé arrête tout au contrôle 1, avec sa raison ; aucun port sondé, rien d'ouvert.
  const odBase = path.join(D2, 'OneDrive', 'match-stats.db');
  const dc = depsRemise();
  const c = await R.executerRemise({ argv: ['--base', odBase, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...dc });
  assert.deepEqual([c.code, c.refus], [2, 'remise:chemin-refuse']);
  assert.equal(c.lignes.at(-1), `REFUS remise:chemin-refuse — --base : refusé (sous OneDrive : ${odBase}). Rien n'est écrit.`);
  for (const nom of ARRETS) assert.equal(dc[nom].appels.length, 0, `${nom} appelé`);

  // 4. Jumeau du 3 (une base du bac : le contrôle 1 passe, les ports sont sondés) et témoin de la base absente.
  const da = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', () => false) });
  const a = await R.executerRemise({ argv: ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...da });
  assert.deepEqual([a.code, a.refus], [2, 'remise:base-absente']);
  assert.equal(a.lignes.at(-1), `REFUS remise:base-absente — ${FAUSSE_COPIE} n'existe pas. Rien n'est écrit.`);
  assert.equal(da.sonder.appels.length, 4, 'les quatre sondes faites avant');
  assert.deepEqual(da.existe.appels, [[FAUSSE_COPIE]]);
  for (const nom of ['ouvrirLecture', 'ouvrirEcriture', 'lireExport']) assert.equal(da[nom].appels.length, 0, `${nom} appelé`);
  // Jumeau de la base absente : elle existe → la suite (ici l'export illisible) ; toujours rien d'ouvert.
  const de = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', () => true), lireExport: espion('lireExport', () => '{ pas du JSON') });
  const e = await R.executerRemise({ argv: ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...de });
  assert.deepEqual([e.code, e.refus], [2, 'remise:export-illisible']);
  assert.equal(de.ouvrirLecture.appels.length + de.ouvrirEcriture.appels.length, 0);
});

test('T142. La remise pour de vrai (fausse base d’écriture) : 0 ligne touchée → `remise:erreur`, ROLLBACK, base intacte ; jumeau : COMMIT', async () => {
  const exportTexte = texteExport([EPL, APERTURA, CLAUSURA]);
  // La base de T138 : EPL écrite par D, Liga MX Apertura seulement déplacée, une table neuve ; trois marques valides.
  const neuve = table('Liga MX - Mexico', 'Clausura 2027', 2, ECRITE_PAR_D, []);
  const tables = [{ ...EPL, fetched_at: ECRITE_PAR_D, rows: '[1]' }, { ...APERTURA, ord: -1 }, CLAUSURA, neuve];
  const marques = [
    { league: EPL.league, season: 2026, table_name: EPL.table_name, source: '365scores', fetched_at: ECRITE_PAR_D },
    { league: APERTURA.league, season: 2026, table_name: 'Apertura', source: 'fotmob', fetched_at: LE_30_11 },
    { league: neuve.league, season: 2026, table_name: neuve.table_name, source: '365scores', fetched_at: ECRITE_PAR_D }
  ];
  const lancer = async ({ t = tables, m = marques, retoucherPlan = (plan) => plan } = {}) => {
    const db = fausseBaseEcriture({ tables: t, marques: m });
    const d = depsRemise({
      sonder: espion('sonder', tousFermes),
      existe: espion('existe', () => true),
      ouvrirEcriture: espion('ouvrirEcriture', () => db),
      lireExport: espion('lireExport', () => exportTexte)
    });
    const r = await R.executerRemise({ argv: ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, retoucherPlan, ...d });
    assert.deepEqual(d.ouvrirEcriture.appels, [[FAUSSE_COPIE]]);
    assert.equal(d.ouvrirLecture.appels.length, 0, 'une base du bac, pour de vrai : aucune lecture à part');
    assert.equal(db.fermee, true, 'la base est refermée');
    assert.equal(db.instantane, null, 'aucune transaction laissée ouverte');
    return { r, db };
  };
  const depart = fausseBaseEcriture({ tables, marques }).etat;
  // 1. La table neuve introuvable au moment de l'effacer (0 ligne touchée), APRÈS deux écritures réussies : remise:erreur,
  //    ROLLBACK, la base exactement comme avant.
  const fantome = (plan) => ({ ...plan, actions: plan.actions.map((x) => (x.quoi === 'effacer' ? { ...x, cle: { ...x.cle, table_name: 'Fantôme' } } : x)) });
  const e = await lancer({ retoucherPlan: fantome });
  assert.deepEqual([e.r.code, e.r.refus], [1, 'remise:erreur'], e.r.lignes.join('\n'));
  assert.equal(e.r.lignes.at(-1), "ÉCHEC remise:erreur — effacer Liga MX - Mexico | 2026 | Clausura 2027 : 0 ligne(s) touchée(s) au lieu d'une. ROLLBACK : rien n'est changé.");
  assert.deepEqual(e.db.execs, ['BEGIN IMMEDIATE', 'ROLLBACK']);
  assert.deepEqual(e.db.etat, depart, 'ROLLBACK : la base comme avant');
  // 2. Le contrôle final rouge (l'ordre de Liga MX Apertura pas remis) : ROLLBACK, code 1, la base comme avant.
  const sansDeplacer = (plan) => ({ ...plan, actions: plan.actions.filter((x) => x.quoi !== 'deplacer') });
  const c = await lancer({ retoucherPlan: sansDeplacer });
  assert.deepEqual([c.r.code, c.r.refus], [1, 'remise:controle-rouge'], c.r.lignes.join('\n'));
  assert.equal(c.r.lignes.at(-1), "ÉCHEC remise:controle-rouge — la base relue n'est pas l'export : table Liga MX - Mexico | 2026 | Apertura : ord différents. ROLLBACK : rien n'est changé.");
  assert.deepEqual(c.db.execs, ['BEGIN IMMEDIATE', 'ROLLBACK']);
  assert.deepEqual(c.db.etat, depart);
  // 3. Une table changée par un autre, vue DANS la transaction : refus, ROLLBACK, code 2.
  const autre = await lancer({ t: [{ ...EPL, rows: '[9]', fetched_at: '2026-12-15T08:00:00.000Z' }, APERTURA, CLAUSURA], m: [] });
  assert.deepEqual([autre.r.code, autre.r.refus], [2, 'remise:table-changee'], autre.r.lignes.join('\n'));
  assert.deepEqual(autre.db.execs, ['BEGIN IMMEDIATE', 'ROLLBACK']);
  // Jumeau : rien de retouché → COMMIT, code 0 ; la base = l'export (rows, fetched_at, ord), 0 marque.
  const ok = await lancer();
  assert.deepEqual([ok.r.code, ok.r.refus], [0, null], ok.r.lignes.join('\n'));
  assert.deepEqual(ok.db.execs, ['BEGIN IMMEDIATE', 'COMMIT']);
  assert.equal(ok.r.lignes.at(-1), "Fait : 3 tables remises, marques effacées ; contrôle final vert : 3 tables = l'export, 0 marque.");
  const empreinte = (x) => `${x.league} | ${x.season} | ${x.table_name} | ${x.ord} | ${x.fetched_at} | ${x.rows}`;
  assert.deepEqual(ok.db.etat.tables.map(empreinte).sort(), [EPL, APERTURA, CLAUSURA].map(empreinte).sort());
  assert.deepEqual(ok.db.etat.marques, []);
});

// ---------------------------------------------------------------------------------------------------------------------
// Lot D-2c (14/12/2026, corrections de la relecture Fable du lot D-2b) : T162 à T166 (constats N, O, P, Q, R) ; T167 à
// T171 (R et P sur le disque) dans classements365Outils.test.mjs
// ---------------------------------------------------------------------------------------------------------------------

/** L'export (fausse base) : `tables` lues, `heure` de l'export ; pour de vrai si `pourDeVrai`. */
async function exporter(tables, { pourDeVrai = false, heure = '2026-12-14T10:00:00.000Z' } = {}) {
  const d = depsExport({
    ouvrir: espion('ouvrir', () => fausseBase({ tables })),
    taille: espion('taille', tailleCopie),
    existe: espion('existe', () => false),
    ecrire: espion('ecrire', (s, texte) => {
      d.ecrit = texte;
    }),
    relire: espion('relire', () => d.ecrit),
    effacer: espion('effacer', () => {}),
    maintenant: () => heure
  });
  const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, ...(pourDeVrai ? ['--pour-de-vrai'] : [])], vraieBase: FAUSSE_VRAIE, ...d });
  return { r, d };
}

test('T162. (Q) L’export à blanc n’annonce plus de sha1 de fichier (l’heure de l’export entre dans le fichier) : le sha1 des tables, le même que pour de vrai à une autre heure (jumeau : une table changée → un autre sha1 des tables)', async () => {
  const sha1DesTables = (lignes) => lignes.map((l) => /sha1 des tables ([0-9a-f]{40})/.exec(l)?.[1]).find(Boolean) ?? null;
  const blanc = await exporter([EPL, APERTURA]);
  assert.deepEqual([blanc.r.code, blanc.r.refus], [0, null], blanc.r.lignes.join('\n'));
  assert.equal(blanc.r.lignes.some((l) => /sha1 du fichier/.test(l)), false, 'à blanc : aucun sha1 de fichier annoncé');
  const s = sha1DesTables(blanc.r.lignes);
  assert.match(String(s), /^[0-9a-f]{40}$/, blanc.r.lignes.join('\n'));
  const vrai = await exporter([EPL, APERTURA], { pourDeVrai: true, heure: '2026-12-14T18:00:00.000Z' });
  assert.deepEqual([vrai.r.code, vrai.r.refus], [0, null], vrai.r.lignes.join('\n'));
  assert.equal(sha1DesTables(vrai.r.lignes), s, 'le même sha1 des tables, à une autre heure');
  assert.equal(s, sha1(JSON.stringify(JSON.parse(vrai.d.ecrit).tables)), 'le sha1 des tables se recalcule depuis le fichier écrit');
  assert.ok(vrai.r.lignes.at(-1).includes(`sha1 du fichier ${sha1(vrai.d.ecrit)})`), 'pour de vrai : le sha1 du fichier VRAIMENT écrit');
  // Jumeau : une table changée → un autre sha1 des tables.
  const autre = await exporter([EPL, CLAUSURA]);
  assert.notEqual(sha1DesTables(autre.r.lignes), s);
});

test('T163. (R) L’export : une date de relevé qui ne commence pas par AAAA-MM-JJT (vide, tout en chiffres, absente, autre forme) → `export:date-illisible` qui la nomme, rien d’écrit, avant la comparaison (jumeau : la forme ISO au 30/11 → écrit)', async () => {
  for (const date of ['', '20261130', '1', '30/11/2026', '2026-11-30 22:30:43', null]) {
    const { r, d } = await exporter([EPL, { ...APERTURA, fetched_at: date }], { pourDeVrai: true });
    assert.deepEqual([r.code, r.refus], [2, 'export:date-illisible'], `${JSON.stringify(date)} : ${r.lignes.join('\n')}`);
    assert.match(r.lignes.at(-1), /^REFUS export:date-illisible — 1 table\(s\) .*Liga MX - Mexico \| 2026 \| Apertura/);
    assert.equal(d.ecrire.appels.length, 0, 'rien d’écrit');
  }
  const ok = await exporter([EPL, APERTURA], { pourDeVrai: true });
  assert.deepEqual([ok.r.code, ok.r.refus], [0, null], ok.r.lignes.join('\n'));
  assert.equal(ok.d.ecrire.appels.length, 1);
});

test('T164. (N) (R) La remise : ouverture, première lecture ou BEGIN IMMEDIATE qui lèvent → refus en code 2 (`remise:base-occupee` pour un verrou, `remise:base-illisible` sinon), rien d’écrit, la base refermée (jumeau : sans exception → COMMIT)', async () => {
  const exportTexte = texteExport([EPL]);
  const marqueEpl = { league: EPL.league, season: 2026, table_name: EPL.table_name, source: '365scores', fetched_at: ECRITE_PAR_D };
  const occupee = () => Object.assign(new Error('database is locked'), { errcode: 5, code: 'ERR_SQLITE_ERROR' });
  const illisible = () => Object.assign(new Error('file is not a database'), { errcode: 26, code: 'ERR_SQLITE_ERROR' });
  const lancer = async ({ pourDeVrai = false, ouvrirLecture = null, ouvrirEcriture = null } = {}) => {
    const d = depsRemise({
      sonder: espion('sonder', tousFermes),
      existe: espion('existe', () => true),
      lireExport: espion('lireExport', () => exportTexte),
      ...(ouvrirLecture ? { ouvrirLecture: espion('ouvrirLecture', ouvrirLecture) } : {}),
      ...(ouvrirEcriture ? { ouvrirEcriture: espion('ouvrirEcriture', ouvrirEcriture) } : {})
    });
    const r = await R.executerRemise({ argv: ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE, ...(pourDeVrai ? ['--pour-de-vrai'] : [])], enService: false, vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  // À blanc : l'ouverture en lecture lève.
  for (const [lever, motif] of [[occupee, 'remise:base-occupee'], [illisible, 'remise:base-illisible']]) {
    const { r } = await lancer({
      ouvrirLecture: () => {
        throw lever();
      }
    });
    assert.deepEqual([r.code, r.refus], [2, motif], r.lignes.join('\n'));
    assert.match(r.lignes.at(-1), new RegExp(`^REFUS ${motif} — .*Rien n'est écrit\\.$`));
  }
  // À blanc : la base s'ouvre, sa première lecture lève (un fichier qui n'est pas une base) : refus, base refermée.
  const fb = fausseBase({ tables: [EPL] });
  fb.prepare = () => {
    throw illisible();
  };
  const l = await lancer({ ouvrirLecture: () => fb });
  assert.deepEqual([l.r.code, l.r.refus], [2, 'remise:base-illisible'], l.r.lignes.join('\n'));
  assert.equal(fb.fermee, true, 'la base lue est refermée');
  // Pour de vrai : l'ouverture en écriture lève.
  const o = await lancer({
    pourDeVrai: true,
    ouvrirEcriture: () => {
      throw illisible();
    }
  });
  assert.deepEqual([o.r.code, o.r.refus], [2, 'remise:base-illisible'], o.r.lignes.join('\n'));
  // Pour de vrai : BEGIN IMMEDIATE lève (verrou tenu par un autre) : refus, rien d'écrit, base refermée.
  // (La table d'EPL écrite par D, sa marque valide « 365scores » : le plan la remet, comme T142.)
  const db = fausseBaseEcriture({ tables: [{ ...EPL, rows: '[1]', fetched_at: ECRITE_PAR_D }], marques: [marqueEpl] });
  const avant = JSON.parse(JSON.stringify(db.etat));
  const exec = db.exec;
  db.exec = (sql) => {
    if (sql === 'BEGIN IMMEDIATE') throw occupee();
    return exec(sql);
  };
  const b = await lancer({ pourDeVrai: true, ouvrirEcriture: () => db });
  assert.deepEqual([b.r.code, b.r.refus], [2, 'remise:base-occupee'], b.r.lignes.join('\n'));
  assert.equal(db.fermee, true, 'la base est refermée');
  assert.deepEqual(db.etat, avant, 'rien d’écrit');
  // Jumeau : sans exception → la table remise, COMMIT, code 0.
  const okDb = fausseBaseEcriture({ tables: [{ ...EPL, rows: '[1]', fetched_at: ECRITE_PAR_D }], marques: [marqueEpl] });
  const ok = await lancer({ pourDeVrai: true, ouvrirEcriture: () => okDb });
  assert.deepEqual([ok.r.code, ok.r.refus], [0, null], ok.r.lignes.join('\n'));
  assert.deepEqual(okDb.execs, ['BEGIN IMMEDIATE', 'COMMIT']);
});

test('T165. (P) LANCE compare les chemins réels : lancé à travers une jonction (chemin réel injecté), chaque outil se reconnaît (jumeaux : sans chemin réel, le texte seul ne suffit pas ; un autre script, ou rien, → non)', () => {
  for (const [M, nom] of [[X, 'classements365-export.mjs'], [R, 'classements365-remise.mjs']]) {
    assert.equal(typeof M.estLance, 'function', `${nom} : estLance exportée`);
    const vrai = path.join(CODE, 'server', 'scripts', nom);
    const url = pathToFileURL(vrai).href;
    const JONCTION = 'C:\\Users\\PC\\CoteMaster\\jonction-T165'; // FABRIQUÉ : jamais créé (le vrai essai est dans Outils)
    const reel = (p) => (p.toLowerCase().startsWith(JONCTION.toLowerCase()) ? path.join(path.dirname(vrai), p.slice(JONCTION.length + 1)) : p);
    assert.equal(M.estLance(path.join(JONCTION, nom), url, reel), true, `${nom} : à travers la jonction`);
    assert.equal(M.estLance(path.join(JONCTION, nom), url, (p) => p), false, `${nom} : sans chemin réel`);
    assert.equal(M.estLance(vrai.toUpperCase(), url, (p) => p), true, `${nom} : le chemin direct, casse ignorée`);
    assert.equal(M.estLance(path.join(JONCTION, 'autre.mjs'), url, reel), false);
    assert.equal(M.estLance(undefined, url, reel), false);
  }
});

test('T166. (O) (R) Vraie base, pour de vrai : -wal de la base non vide et celui de la copie absent ou d’une autre taille → `remise:copie-incomplete` ; la copie est la base (même chemin réel ou même fichier) → `remise:copie-est-la-base` ; rien d’ouvert pour écrire (jumeaux : -wal de même taille, -wal de la base vide ou absent → la suite)', async () => {
  const etat = [EPL, APERTURA];
  const copieBase = path.join(DOSSIER_COPIE, 'match-stats.db');
  const exportFaux = JSON.stringify({ nombre: 1, tables: [{ ...EPL, sha1: 'faux' }] }); // la suite s'arrête à l'export (T97)
  const lancer = async ({ tailles = {}, meme = () => false } = {}) => {
    const d = depsRemise({
      sonder: espion('sonder', tousFermes),
      existe: espion('existe', () => true),
      ouvrirLecture: espion('ouvrirLecture', () => fausseBase({ tables: etat })),
      lireExport: espion('lireExport', () => exportFaux),
      taille: espion('taille', (p) => (p in tailles ? tailles[p] : null)),
      memeFichier: espion('memeFichier', meme)
    });
    const r = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--copie', DOSSIER_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  const walBase = `${FAUSSE_VRAIE}-wal`;
  const walCopie = `${copieBase}-wal`;
  // Le -wal de la base non vide, celui de la copie absent, puis d'une autre taille : refus, rien d'ouvert pour écrire.
  for (const tailles of [{ [walBase]: 8272 }, { [walBase]: 8272, [walCopie]: 4136 }, { [walBase]: 8272, [walCopie]: 0 }]) {
    const a = await lancer({ tailles });
    assert.deepEqual([a.r.code, a.r.refus], [2, 'remise:copie-incomplete'], `${JSON.stringify(tailles)} : ${a.r.lignes.join('\n')}`);
    assert.match(a.r.lignes.at(-1), /-wal/);
    assert.equal(a.d.ouvrirEcriture.appels.length, 0);
  }
  // La copie est la base : refus avant toute lecture.
  const c = await lancer({ meme: () => true });
  assert.deepEqual([c.r.code, c.r.refus], [2, 'remise:copie-est-la-base'], c.r.lignes.join('\n'));
  assert.deepEqual(c.d.memeFichier.appels.map((x) => x.slice(0, 2).sort()), [[FAUSSE_VRAIE, copieBase].sort()]);
  assert.equal(c.d.ouvrirLecture.appels.length + c.d.ouvrirEcriture.appels.length, 0, 'rien d’ouvert');
  // Jumeaux : -wal de même taille ; -wal de la base vide ou absent → la suite (l'export au sha1 faux, comme T97).
  for (const tailles of [{ [walBase]: 8272, [walCopie]: 8272 }, { [walBase]: 0 }, {}]) {
    const j = await lancer({ tailles });
    assert.deepEqual([j.r.code, j.r.refus], [2, 'remise:export-illisible'], `${JSON.stringify(tailles)} : ${j.r.lignes.join('\n')}`);
    assert.equal(j.d.memeFichier.appels.length, 1, 'le contrôle « même fichier » fait');
  }
});

// =====================================================================================================================
// Lot D-2d (14/12/2026, corrections de la relecture Fable du lot D-2c) : T179 (R), T180 (V), T181 (Q), T182 (S)
// =====================================================================================================================

test('T179. (R) (R) L’export : un -journal non vide → `export:journal-present`, rien d’ouvert ; une ouverture ou une lecture qui lève → `export:base-illisible` (code 2), la copie refermée, rien d’écrit ; une écriture qui lève → `export:ecriture-impossible` (code 1), rien relu, et l’écrivain efface son temporaire (jumeaux : -journal vide ou absent → lue et écrite ; sans erreur, le temporaire est renommé)', async () => {
  const argv = ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrai'];
  const lancer = (d) => X.executerExport({ argv, vraieBase: FAUSSE_VRAIE, ...d });
  // Les dépendances : le faux disque `taille`, l'ouverture, et un écrivain qui garde le texte (ou qui lève).
  const deps = (taille, ouvrir = null, ecrire = null) => {
    const d = depsExport({ taille: espion('taille', taille), existe: espion('existe', () => false), ...(ouvrir ? { ouvrir: espion('ouvrir', ouvrir) } : {}) });
    d.ecrire = espion('ecrire', ecrire ?? ((s, texte) => {
      d.ecrit = texte;
    }));
    d.relire = espion('relire', () => d.ecrit);
    d.effacer = espion('effacer', () => {});
    return d;
  };
  // 1. Un -journal chaud à côté de la copie : refus avant toute ouverture.
  const dj = deps((p) => (p.endsWith('-journal') ? 512 : p.endsWith('-wal') ? null : 4096));
  const rj = await lancer(dj);
  assert.deepEqual([rj.code, rj.refus], [2, 'export:journal-present'], rj.lignes.join('\n'));
  assert.match(rj.lignes.at(-1), /^REFUS export:journal-present — .*match-stats\.db-journal existe et n'est pas vide \(512 octets\) : l'ouverture « immutable » ne le rejouerait pas\. Rien n'est écrit\.$/);
  assert.deepEqual([dj.ouvrir.appels.length, dj.ecrire.appels.length], [0, 0], 'rien d’ouvert, rien d’écrit');
  // Jumeaux : un -journal vide (0 octet) ou absent → la copie ouverte, lue, l'export écrit (code 0).
  for (const tj of [0, null]) {
    const d = deps((p) => (p.endsWith('-journal') ? tj : p.endsWith('-wal') ? null : 4096), () => fausseBase({ tables: [EPL, APERTURA], marques: [] }));
    const r = await lancer(d);
    assert.deepEqual([r.code, r.refus], [0, null], `-journal ${tj} : ${r.lignes.join('\n')}`);
    assert.equal(d.ecrire.appels.length, 1);
  }
  // 2. L'ouverture qui lève, puis la lecture qui lève (FABRIQUÉES) : refus en code 2, rien d'écrit, la copie refermée.
  const illisible = fausseBase({ tables: [EPL] });
  illisible.prepare = () => {
    throw Object.assign(new Error('no such table: standings_official'), { errcode: 1 });
  };
  for (const [quoi, ouvrir, motif] of [
    ['ouverture', () => {
      throw Object.assign(new Error('file is not a database.'), { errcode: 26 });
    }, /match-stats\.db : file is not a database\. Rien n'est écrit\.$/],
    ['lecture', () => illisible, /match-stats\.db : no such table: standings_official\. Rien n'est écrit\.$/]
  ]) {
    const d = deps(tailleCopie, ouvrir);
    const r = await lancer(d);
    assert.deepEqual([r.code, r.refus], [2, 'export:base-illisible'], `${quoi} : ${r.lignes.join('\n')}`);
    assert.match(r.lignes.at(-1), /^REFUS export:base-illisible — /);
    assert.match(r.lignes.at(-1), motif, quoi);
    assert.equal(d.ecrire.appels.length, 0, `${quoi} : rien d’écrit`);
  }
  assert.equal(illisible.fermee, true, 'la copie lue est refermée');
  // 3. L'écriture qui lève (disque plein, FABRIQUÉ) : code 1, rien relu, la phrase le dit.
  const de = deps(tailleCopie, () => fausseBase({ tables: [EPL], marques: [] }), () => {
    throw new Error('ENOSPC: no space left on device, write');
  });
  const re = await lancer(de);
  assert.deepEqual([re.code, re.refus], [1, 'export:ecriture-impossible'], re.lignes.join('\n'));
  assert.equal(re.lignes.at(-1), "ÉCHEC export:ecriture-impossible — ENOSPC: no space left on device, write : rien n'est écrit (le fichier temporaire est effacé).");
  assert.equal(de.relire.appels.length, 0, 'rien relu');
  // 4. L'écrivain par défaut (gestes du disque injectés, rien de créé) : écriture ou renommage qui lève → le temporaire effacé,
  // l'erreur remonte ; jumeau : sans erreur, le temporaire est renommé, jamais effacé.
  const gestes = [];
  const fsx = (leve) => ({
    creerDossier: (d) => gestes.push(['dossier', d]),
    ecrireFichier: (p) => {
      gestes.push(['ecrire', p]);
      if (leve === 'ecrire') throw new Error('EACCES: permission denied');
    },
    renommer: (a, b) => {
      gestes.push(['renommer', a, b]);
      if (leve === 'renommer') throw new Error('EBUSY: resource busy or locked');
    },
    effacer: (p) => gestes.push(['effacer', p]),
    pid: 4242
  });
  const tmp = `${FAUSSE_SORTIE}.tmp-4242`;
  for (const [leve, message] of [['ecrire', /EACCES/], ['renommer', /EBUSY/]]) {
    gestes.length = 0;
    assert.throws(() => X.ecrireParRenommage(FAUSSE_SORTIE, '{}', fsx(leve)), message);
    assert.deepEqual(gestes.at(-1), ['effacer', tmp], `${leve} : le temporaire effacé`);
  }
  gestes.length = 0;
  X.ecrireParRenommage(FAUSSE_SORTIE, '{}', fsx(null));
  assert.deepEqual(gestes, [['dossier', path.dirname(FAUSSE_SORTIE)], ['ecrire', tmp], ['renommer', tmp, FAUSSE_SORTIE]]);
});

test('T180. (V) (R) La sortie de l’export : pas « .json », nommée comme la base, dans le dossier de la vraie base (texte, ou chemin réel par une jonction), ou une jonction vers OneDrive ou hors de %USERPROFILE%\\CoteMaster → `export:sortie-refusee`, rien d’ouvert (jumeaux : un .json neuf sous CoteMaster, ou une jonction vers un autre dossier de CoteMaster → acceptés)', async () => {
  const ident = (p) => path.resolve(String(p)); // le chemin réel injecté : aucun disque lu
  const juger = (sortie, o = {}) => X.jugerSortie(sortie, { existe: () => false, vraieBase: VRAIE_BASE, reel: ident, ...o });
  const S = path.join(COTEMASTER, 'sauvegardes');
  const refuse = (r, motif, quoi) => {
    assert.equal(r.refus, 'export:sortie-refusee', `${quoi} : ${r.raison}`);
    assert.match(r.raison, motif, quoi);
  };
  refuse(juger(path.join(S, 'standings_official-avant-D.txt')), /ne finit pas par \.json$/, '.txt');
  refuse(juger(path.join(S, 'standings_official-avant-D')), /ne finit pas par \.json$/, 'sans extension');
  for (const nom of ['match-stats.db.json', 'MATCH-STATS.DB-wal.json', 'match-stats.db-journal.json']) refuse(juger(path.join(S, nom)), /porte le nom de la base/, nom);
  refuse(juger(path.join(path.dirname(VRAIE_BASE), 'standings_official-avant-D.json')), /est dans le dossier de la vraie base/, 'dossier de la vraie base');
  // Par une jonction (chemin réel injecté) : le dossier réel est celui de la vraie base, ou sous OneDrive, ou hors de CoteMaster.
  const J = path.join(S, 'par-jonction-T180'); // FABRIQUÉ : jamais créé
  const vers = (cible) => (p) => {
    const x = ident(p);
    return x.toLowerCase().startsWith(J.toLowerCase()) ? path.join(cible, x.slice(J.length)) : x;
  };
  for (const [cible, motif] of [[path.dirname(VRAIE_BASE), /est dans le dossier de la vraie base/], ['C:\\Users\\PC\\OneDrive\\Bureau', /mène sous OneDrive/], ['C:\\Temp', /mène hors de /]]) {
    refuse(juger(path.join(J, 'standings_official-avant-D.json'), { reel: vers(cible) }), motif, cible);
  }
  // Jumeaux : un .json neuf sous CoteMaster, hors du dossier de la vraie base ; une jonction vers un autre dossier de CoteMaster.
  assert.equal(juger(path.join(S, 'standings_official-avant-D.json')).refus, null);
  assert.equal(juger(path.join(J, 'standings_official-avant-D.json'), { reel: vers(path.join(COTEMASTER, 'bac-a-sable')) }).refus, null);
  // Par l'export lui-même : refusé avant toute ouverture (la fausse vraie base : la vraie n'est jamais regardée sur le disque).
  const d = depsExport({ taille: espion('taille', tailleCopie), existe: espion('existe', () => false), reel: ident });
  const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', path.join(S, 'match-stats.db.json')], vraieBase: FAUSSE_VRAIE, ...d });
  assert.deepEqual([r.code, r.refus], [2, 'export:sortie-refusee'], r.lignes.join('\n'));
  assert.equal(d.ouvrir.appels.length, 0, 'rien d’ouvert');
});

test('T181. (Q) (R) Vraie base, pour de vrai : le .db de la copie d’un autre sha1, son -wal de même taille mais d’un autre contenu, ou un -wal non vide que la base n’a pas → `remise:copie-differente`, rien d’ouvert ; un sha1 qui ne se calcule pas → refus en code 2 (jumeaux : sha1 égaux → la suite, une ligne dit ce qui est comparé et le temps ; -wal de la base vide → le .db seul)', async () => {
  const etat = [EPL, APERTURA];
  const copieBase = path.join(DOSSIER_COPIE, 'match-stats.db');
  const walBase = `${FAUSSE_VRAIE}-wal`;
  const walCopie = `${copieBase}-wal`;
  const exportFaux = JSON.stringify({ nombre: 1, tables: [{ ...EPL, sha1: 'faux' }] }); // la suite s'arrête à l'export (T97)
  const lancer = async ({ tailles = {}, sha1s = {}, sha1Fichier = null } = {}) => {
    let t = 1000;
    const d = depsRemise({
      sonder: espion('sonder', tousFermes),
      existe: espion('existe', () => true),
      ouvrirLecture: espion('ouvrirLecture', () => fausseBase({ tables: etat })),
      lireExport: espion('lireExport', () => exportFaux),
      taille: espion('taille', (p) => (p in tailles ? tailles[p] : null)),
      sha1Fichier: espion('sha1Fichier', sha1Fichier ?? ((p) => ({ sha1: sha1s[p] ?? 'a'.repeat(40), octets: 3 * 1048576 }))),
      horloge: () => (t += 1500)
    });
    const r = await R.executerRemise({ argv: ['--base', FAUSSE_VRAIE, '--copie', DOSSIER_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  // 1. Le .db de la copie d'un autre sha1 : refus qui dit les deux sha1, rien d'ouvert.
  const a = await lancer({ sha1s: { [copieBase]: 'b'.repeat(40) } });
  assert.deepEqual([a.r.code, a.r.refus], [2, 'remise:copie-differente'], a.r.lignes.join('\n'));
  assert.match(a.r.lignes.at(-1), /^REFUS remise:copie-differente — le \.db de la copie n'a pas le même sha1 que celui de la base \(a{40} pour la base, b{40} pour la copie\)/);
  assert.equal(a.d.ouvrirLecture.appels.length + a.d.ouvrirEcriture.appels.length, 0, 'rien d’ouvert');
  // 2. Le -wal de la copie de MÊME taille mais d'un autre contenu (le .db égal) : refus.
  const b = await lancer({ tailles: { [walBase]: 8272, [walCopie]: 8272 }, sha1s: { [walCopie]: 'c'.repeat(40) } });
  assert.deepEqual([b.r.code, b.r.refus], [2, 'remise:copie-differente'], b.r.lignes.join('\n'));
  assert.match(b.r.lignes.at(-1), /le -wal de la copie n'a pas le même sha1 que celui de la base/);
  assert.equal(b.d.ouvrirLecture.appels.length, 0);
  // 3. La copie a un -wal non vide que la base n'a pas (absent, puis vide) : refus avant tout sha1.
  for (const tailles of [{ [walCopie]: 4136 }, { [walBase]: 0, [walCopie]: 4136 }]) {
    const c = await lancer({ tailles });
    assert.deepEqual([c.r.code, c.r.refus], [2, 'remise:copie-differente'], `${JSON.stringify(tailles)} : ${c.r.lignes.join('\n')}`);
    assert.match(c.r.lignes.at(-1), /la copie a un -wal non vide \(4136 octets\) que la base n'a pas/);
    assert.equal(c.d.sha1Fichier.appels.length, 0, 'aucun sha1 calculé');
  }
  // 4. Un sha1 qui ne se calcule pas (fichier tenu, FABRIQUÉ) : refus en code 2, jamais une trace Node.
  const e = await lancer({
    sha1Fichier: () => {
      throw Object.assign(new Error('EBUSY: resource busy or locked, open'), { code: 'EBUSY' });
    }
  });
  assert.deepEqual([e.r.code, e.r.refus], [2, 'remise:base-illisible'], e.r.lignes.join('\n'));
  assert.match(e.r.lignes.at(-1), /^REFUS remise:base-illisible — sha1 du \.db \(/);
  // Jumeaux : sha1 égaux → la suite (l'export au sha1 faux) ; la ligne dit ce qui a été comparé et le temps du calcul.
  const j = await lancer({ tailles: { [walBase]: 8272, [walCopie]: 8272 } });
  assert.deepEqual([j.r.code, j.r.refus], [2, 'remise:export-illisible'], j.r.lignes.join('\n'));
  assert.deepEqual(j.d.sha1Fichier.appels.map(([p]) => p), [FAUSSE_VRAIE, copieBase, walBase, walCopie]);
  assert.ok(j.r.lignes.includes('Copie : le .db et le -wal identiques à ceux de la base, octet pour octet (sha1 comparés : 12 Mio lus en 1,5 s).'), j.r.lignes.join('\n'));
  const k = await lancer({ tailles: { [walBase]: 0 } });
  assert.deepEqual([k.r.code, k.r.refus], [2, 'remise:export-illisible'], k.r.lignes.join('\n'));
  assert.deepEqual(k.d.sha1Fichier.appels.map(([p]) => p), [FAUSSE_VRAIE, copieBase], 'le -wal de la base vide : le .db seul');
  assert.ok(k.r.lignes.includes('Copie : le .db identique à celui de la base, octet pour octet (sha1 comparés : 6 Mio lus en 1,5 s).'), k.r.lignes.join('\n'));
  // La fonction par défaut : le sha1 d'un fichier lu par morceaux (ce fichier d'essai, lu seulement) = celui de tout le fichier.
  const ici = fileURLToPath(import.meta.url);
  const h = R.sha1DuFichier(ici, { morceau: 4096 });
  const tout = fs.readFileSync(ici);
  assert.deepEqual(h, { sha1: crypto.createHash('sha1').update(tout).digest('hex'), octets: tout.length });
});

test('T182. (S) (R) La remise pour de vrai : la lecture faite sous le verrou (après BEGIN IMMEDIATE, avant toute écriture) qui lève → ROLLBACK, refus en code 2 (`remise:base-occupee` pour un verrou, reconnu aussi par son code étendu, `remise:base-illisible` sinon), rien d’écrit, la base refermée (jumeaux : sans exception → COMMIT ; une erreur APRÈS les écritures → code 1, ROLLBACK)', async () => {
  const exportTexte = texteExport([EPL]);
  const marqueEpl = { league: EPL.league, season: 2026, table_name: EPL.table_name, source: '365scores', fetched_at: ECRITE_PAR_D };
  const neuve = () => fausseBaseEcriture({ tables: [{ ...EPL, rows: '[1]', fetched_at: ECRITE_PAR_D }], marques: [marqueEpl] });
  const lancer = async (db) => {
    const d = depsRemise({ sonder: espion('sonder', tousFermes), existe: espion('existe', () => true), lireExport: espion('lireExport', () => exportTexte), ouvrirEcriture: espion('ouvrirEcriture', () => db) });
    return R.executerRemise({ argv: ['--base', FAUSSE_COPIE, '--export', FAUSSE_SORTIE, '--pour-de-vrai'], enService: false, vraieBase: FAUSSE_VRAIE, ...d });
  };
  // Le code ÉTENDU seul (message neutre, FABRIQUÉ) : 517 SQLITE_BUSY_SNAPSHOT, 261 SQLITE_BUSY_RECOVERY, 262 SQLITE_LOCKED_SHAREDCACHE.
  for (const errcode of [5, 6, 261, 262, 517]) assert.equal(R.estUneBaseOccupee({ errcode, message: 'message neutre' }), true, `errcode ${errcode}`);
  for (const errcode of [1, 10, 26, 522, 1034]) assert.equal(R.estUneBaseOccupee({ errcode, message: 'message neutre' }), false, `errcode ${errcode}`);
  for (const [erreur, motif] of [
    [Object.assign(new Error('database is locked'), { errcode: 5 }), 'remise:base-occupee'],
    [Object.assign(new Error('instantané périmé (essai)'), { errcode: 517 }), 'remise:base-occupee'],
    [Object.assign(new Error('disk I/O error'), { errcode: 522 }), 'remise:base-illisible']
  ]) {
    const db = neuve();
    const avant = JSON.parse(JSON.stringify(db.etat));
    const prepare = db.prepare;
    db.prepare = (sql) => {
      if (db.instantane && sql.startsWith('SELECT ')) throw erreur; // la lecture sous le verrou, avant toute écriture
      return prepare(sql);
    };
    const r = await lancer(db);
    assert.deepEqual([r.code, r.refus], [2, motif], `${erreur.message} : ${r.lignes.join('\n')}`);
    assert.match(r.lignes.at(-1), new RegExp(`^REFUS ${motif} — lecture de .* après BEGIN IMMEDIATE \\(avant toute écriture\\) : `));
    assert.match(r.lignes.at(-1), /Rien n'est écrit\.$/);
    assert.deepEqual(db.execs, ['BEGIN IMMEDIATE', 'ROLLBACK']);
    assert.deepEqual(db.etat, avant, 'rien d’écrit');
    assert.equal(db.fermee, true, 'la base refermée');
  }
  // Jumeau : sans exception → la table remise, COMMIT, code 0.
  const ok = neuve();
  const rok = await lancer(ok);
  assert.deepEqual([rok.code, rok.refus], [0, null], rok.lignes.join('\n'));
  assert.deepEqual(ok.execs, ['BEGIN IMMEDIATE', 'COMMIT']);
  // Jumeau : la relecture finale (APRÈS les écritures) qui lève → code 1, `remise:erreur`, ROLLBACK (la frontière de S).
  const tard = neuve();
  const prep = tard.prepare;
  let ecrit = false;
  tard.prepare = (sql) => {
    if (/^(UPDATE|DELETE) /.test(sql)) ecrit = true;
    if (ecrit && sql.startsWith('SELECT ')) throw Object.assign(new Error('database is locked'), { errcode: 5 });
    return prep(sql);
  };
  const rt = await lancer(tard);
  assert.deepEqual([rt.code, rt.refus], [1, 'remise:erreur'], rt.lignes.join('\n'));
  assert.deepEqual(tard.execs, ['BEGIN IMMEDIATE', 'ROLLBACK']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Lot D-2e (14-15/12/2026, corrections de la relecture Fable du lot D-2d) : T186 à T191 (constats K, M, N, O, P) ; T192
// (L, sur une base jetable) dans classements365Outils.test.mjs
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Lot D-2e : la remise POUR DE VRAI jusqu'à l'écriture, sans base. `vraie` : la « vraie base » fabriquée (FAUSSE_VRAIE) et sa
 * copie (DOSSIER_COPIE) égale (mêmes tables lues, le même sha1 par défaut) ; sinon une base du bac (FAUSSE_COPIE). La base
 * d'écriture (`db`, objet JavaScript) : l'EPL écrite par D et sa marque ; l'export : l'EPL d'avant D. `autres` remplace des
 * dépendances (sonde, taille, sha1Fichier, journal…).
 */
const MARQUE_EPL_D = { league: EPL.league, season: 2026, table_name: EPL.table_name, source: '365scores', fetched_at: ECRITE_PAR_D };
const EPL_ECRITE_PAR_D = { ...EPL, rows: '[1]', fetched_at: ECRITE_PAR_D };
const baseEcriteParD = () => fausseBaseEcriture({ tables: [EPL_ECRITE_PAR_D], marques: [MARQUE_EPL_D] });
async function remisePourDeVrai({ vraie = false, db = baseEcriteParD(), sonder = tousFermes, retoucherPlan = (plan) => plan, ...autres } = {}) {
  const d = depsRemise({
    sonder: espion('sonder', sonder),
    existe: espion('existe', () => true),
    ouvrirLecture: espion('ouvrirLecture', () => fausseBase({ tables: [EPL_ECRITE_PAR_D], marques: [MARQUE_EPL_D] })),
    lireExport: espion('lireExport', () => texteExport([EPL])),
    ouvrirEcriture: espion('ouvrirEcriture', () => db),
    ...autres
  });
  const argv = ['--base', vraie ? FAUSSE_VRAIE : FAUSSE_COPIE, ...(vraie ? ['--copie', DOSSIER_COPIE] : []), '--export', FAUSSE_SORTIE, '--pour-de-vrai'];
  const r = await R.executerRemise({ argv, enService: false, vraieBase: FAUSSE_VRAIE, retoucherPlan, ...d });
  return { r, d, db };
}
const QUATRE_SONDES = [[4000, '127.0.0.1'], [4000, '::1'], [5173, '127.0.0.1'], [5173, '::1']];

test('T186. (K) (R) La remise pour de vrai : les ports RE-SONDÉS juste avant l’ouverture en écriture, par la même sonde : fermés au premier tour, 5173 qui répond au second → `remise:serveur-ouvert`, code 2, rien d’ouvert en écriture (base du bac ou vraie base ; pour la vraie, « recopier le trio ») ; jumeau : fermés aux deux tours → COMMIT', async () => {
  // La sonde FABRIQUÉE : « ferme » aux quatre premières sondes, puis 5173 sur 127.0.0.1 « repond » (CôteMaster relancé
  // pendant la comparaison du trio).
  const secondTour = () => {
    let n = 0;
    return (port, hote) => (++n > 4 && port === 5173 && hote === '127.0.0.1' ? 'repond' : 'ferme');
  };
  for (const vraie of [false, true]) {
    const quoi = vraie ? 'vraie base' : 'base du bac';
    const { r, d, db } = await remisePourDeVrai({ vraie, sonder: secondTour() });
    assert.deepEqual([r.code, r.refus], [2, 'remise:serveur-ouvert'], `${quoi} : ${r.lignes.join('\n')}`);
    assert.deepEqual(d.sonder.appels, [...QUATRE_SONDES, ...QUATRE_SONDES], `${quoi} : deux tours de quatre sondes`);
    assert.equal(d.ouvrirEcriture.appels.length, 0, `${quoi} : rien d’ouvert en écriture`);
    assert.deepEqual(db.execs, [], `${quoi} : aucune commande à la base`);
    assert.ok(r.lignes.includes('Ports 4000 et 5173 sondés sur 127.0.0.1 et ::1 : fermés.'), `${quoi} : le premier tour, fermé`);
    assert.match(r.lignes.at(-1), /^REFUS remise:serveur-ouvert — quelque chose répond juste avant l’écriture \(127\.0\.0\.1:5173 repond\) : CôteMaster a-t-il été relancé pendant la remise \? /);
    const fin = vraie ? 'L’arrêter, recopier le trio, puis relancer la remise ; ce script n’arrête aucun programme. Rien n\'est écrit.' : 'L’arrêter, puis relancer la remise ; ce script n’arrête aucun programme. Rien n\'est écrit.';
    assert.ok(r.lignes.at(-1).endsWith(fin), `${quoi} : ${r.lignes.at(-1)}`);
    if (vraie) assert.deepEqual(d.ouvrirLecture.appels, [[FAUSSE_VRAIE], [path.join(DOSSIER_COPIE, 'match-stats.db')]], 'lues en lecture seule pour la comparaison, rien de plus');
  }
  // Jumeau : fermés aux deux tours → la suite : la table remise, COMMIT, code 0 ; le second tour dit, avant « Fait ». Lot
  // D-2f (constat e-C) : un TROISIÈME tour, après le COMMIT (T196) : douze sondes.
  for (const vraie of [false, true]) {
    const { r, d, db } = await remisePourDeVrai({ vraie });
    assert.deepEqual([r.code, r.refus], [0, null], r.lignes.join('\n'));
    assert.deepEqual(d.sonder.appels, [...QUATRE_SONDES, ...QUATRE_SONDES, ...QUATRE_SONDES]);
    assert.deepEqual(d.ouvrirEcriture.appels.length, 1);
    assert.deepEqual(db.execs, ['BEGIN IMMEDIATE', 'COMMIT']);
    const i = r.lignes.indexOf('Ports 4000 et 5173 re-sondés juste avant l’écriture : fermés.');
    assert.ok(i > 0 && i < r.lignes.length - 1, r.lignes.join('\n'));
    assert.match(r.lignes.at(-1), /^Fait : /);
  }
});

test('T187. (K) (e-B) Vraie base, pour de vrai : AVANT le calcul des sha1, une ligne dit la taille à lire (Mio), la durée estimée et « Ne rien fermer, ne pas relancer CôteMaster pendant ce temps » (le .db seul, ou le .db et le -wal) ; la durée, pure : « moins d’une minute », sinon arrondie à la minute au-dessus, « parfois plus sur un disque chargé », jamais « au plus »', async () => {
  const copieBase = path.join(DOSSIER_COPIE, 'match-stats.db');
  const GIO = 1073741824;
  const MIO = 1048576;
  const FIN = ' (estimée à 50 Mio/s). Ne rien fermer, ne pas relancer CôteMaster pendant ce temps.';
  // Lot D-2f (constat e-B) : une estimation, pas une borne : « au plus » ôté (un disque chargé lit moins vite).
  const PLUS = ', parfois plus sur un disque chargé';
  for (const [tailles, attendue] of [
    [{ [FAUSSE_VRAIE]: 3 * GIO, [copieBase]: 3 * GIO }, `Copie : comparaison octet pour octet avec la base (sha1 du .db) : 6144 Mio à lire, environ 3 minutes${PLUS}${FIN}`],
    [{ [FAUSSE_VRAIE]: 3 * GIO, [copieBase]: 3 * GIO, [`${FAUSSE_VRAIE}-wal`]: 64 * MIO, [`${copieBase}-wal`]: 64 * MIO }, `Copie : comparaison octet pour octet avec la base (sha1 du .db et du -wal) : 6272 Mio à lire, environ 3 minutes${PLUS}${FIN}`],
    [{ [FAUSSE_VRAIE]: 4096, [copieBase]: 4096 }, `Copie : comparaison octet pour octet avec la base (sha1 du .db) : 0 Mio à lire, moins d’une minute${FIN}`]
  ]) {
    const evenements = [];
    const { r } = await remisePourDeVrai({
      vraie: true,
      taille: espion('taille', (p) => (p in tailles ? tailles[p] : null)),
      sha1Fichier: espion('sha1Fichier', (p) => {
        evenements.push(['sha1', p]);
        return { sha1: 'a'.repeat(40), octets: Number(tailles[p] ?? 0) };
      }),
      journal: (l) => evenements.push(['ligne', l])
    });
    assert.deepEqual([r.code, r.refus], [0, null], r.lignes.join('\n'));
    const i = evenements.findIndex(([q, l]) => q === 'ligne' && l === attendue);
    assert.ok(i >= 0, `ligne absente : ${attendue}\n${r.lignes.join('\n')}`);
    const premierSha1 = evenements.findIndex(([q]) => q === 'sha1');
    assert.equal(premierSha1, i + 1, 'dite juste AVANT le premier sha1');
  }
  // La durée, pure : le débit prudent de 50 Mio/s ; « moins d’une minute » sous 60 s ; la minute au-dessus sinon.
  assert.equal(R.DEBIT_ESTIME_MIO_S, 50);
  assert.equal(R.dureeEstimee(0), 'moins d’une minute');
  assert.equal(R.dureeEstimee(null), 'moins d’une minute');
  assert.equal(R.dureeEstimee(2999 * MIO), 'moins d’une minute');
  assert.equal(R.dureeEstimee(3000 * MIO), `environ 1 minute${PLUS}`);
  assert.equal(R.dureeEstimee(3001 * MIO), `environ 2 minutes${PLUS}`);
  for (const o of [0, 2999 * MIO, 3000 * MIO, 64 * 1024 * MIO]) assert.ok(!R.dureeEstimee(o).includes('au plus'), `jamais « au plus » : ${R.dureeEstimee(o)}`);
});

test('T188. (M) Vraie base, pour de vrai : toute sortie sans « Fait » APRÈS l’ouverture en écriture (BEGIN IMMEDIATE refusé, lecture sous le verrou qui lève, table changée vue sous le verrou, contrôle final rouge, erreur pendant les écritures) dit « Recopier le trio avant de relancer » ; jumeaux : les mêmes sorties sur une base du bac, un refus d’avant l’ouverture, et « Fait » ne le disent pas', async () => {
  const PHRASE = ' Recopier le trio avant de relancer : la base, ouverte en écriture puis refermée, a pu changer à l’octet (SQLite reverse son -wal dans le .db à la fermeture) sans changer de contenu.';
  assert.equal(R.RECOPIER_LE_TRIO, PHRASE);
  // Les cinq sorties FABRIQUÉES, après l'ouverture en écriture.
  const cas = [
    ['BEGIN IMMEDIATE refusé', () => {
      const db = baseEcriteParD();
      db.exec = (sql) => {
        db.execs.push(sql);
        throw Object.assign(new Error('database is locked'), { errcode: 5 });
      };
      return { db };
    }, [2, 'remise:base-occupee']],
    ['lecture sous le verrou', () => {
      const db = baseEcriteParD();
      const prepare = db.prepare;
      db.prepare = (sql) => {
        if (db.instantane && sql.startsWith('SELECT ')) throw Object.assign(new Error('disk I/O error'), { errcode: 522 });
        return prepare(sql);
      };
      return { db };
    }, [2, 'remise:base-illisible']],
    ['table changée sous le verrou', () => ({ db: fausseBaseEcriture({ tables: [{ ...EPL, rows: '[9]', fetched_at: '2026-12-15T08:00:00.000Z' }], marques: [] }) }), [2, 'remise:table-changee']],
    ['contrôle final rouge', () => ({ db: baseEcriteParD(), retoucherPlan: (plan) => ({ ...plan, actions: [] }) }), [1, 'remise:controle-rouge']],
    ['erreur pendant les écritures', () => ({ db: baseEcriteParD(), retoucherPlan: (plan) => ({ ...plan, actions: plan.actions.map((x) => ({ ...x, cle: { ...x.cle, table_name: 'Fantôme' } })) }) }), [1, 'remise:erreur']]
  ];
  for (const [quoi, faire, attendu] of cas) {
    for (const vraie of [true, false]) {
      const { r, d, db } = await remisePourDeVrai({ vraie, ...faire() });
      assert.deepEqual([r.code, r.refus], attendu, `${quoi} (${vraie ? 'vraie base' : 'bac'}) : ${r.lignes.join('\n')}`);
      assert.equal(d.ouvrirEcriture.appels.length, 1, quoi);
      assert.equal(db.fermee, true, `${quoi} : la base refermée`);
      if (vraie) assert.ok(r.lignes.at(-1).endsWith(PHRASE), `${quoi} : ${r.lignes.at(-1)}`);
      // Jumeau : une base du bac (pas la vraie) → la même sortie, sans la phrase.
      else assert.ok(!r.lignes.some((l) => l.includes('Recopier le trio')), `${quoi} (bac) : ${r.lignes.at(-1)}`);
    }
  }
  // Jumeaux : un refus d'avant l'ouverture (le .db de la copie d'un autre sha1) et « Fait » ne le disent pas.
  const copieBase = path.join(DOSSIER_COPIE, 'match-stats.db');
  const avant = await remisePourDeVrai({ vraie: true, sha1Fichier: espion('sha1Fichier', (p) => ({ sha1: (p === copieBase ? 'b' : 'a').repeat(40), octets: 4096 })) });
  assert.deepEqual([avant.r.code, avant.r.refus], [2, 'remise:copie-differente']);
  assert.equal(avant.d.ouvrirEcriture.appels.length, 0);
  assert.ok(!avant.r.lignes.some((l) => l.includes('Recopier le trio')), avant.r.lignes.at(-1));
  const fait = await remisePourDeVrai({ vraie: true });
  assert.deepEqual([fait.r.code, fait.r.refus], [0, null], fait.r.lignes.join('\n'));
  assert.ok(!fait.r.lignes.some((l) => l.includes('Recopier le trio')), fait.r.lignes.at(-1));
  // L'en-tête du script le dit aussi (lu, jamais lancé).
  const entete = fs.readFileSync(path.join(CODE, 'server', 'scripts', 'classements365-remise.mjs'), 'utf8').split('*/')[0];
  assert.match(entete, /RECOPIER LE TRIO AVANT DE RELANCER/);
});

test('T189. (P) La remise pour de vrai : une fermeture de la base qui lève (le `finally`) ne remplace jamais le résultat rendu : « Fait » après COMMIT, ou le refus sous le verrou, reste (jumeau : fermeture sans erreur → les mêmes résultats)', async () => {
  const fermetureQuiLeve = (db) => {
    db.fermetures = 0;
    db.close = () => {
      db.fermetures += 1;
      throw new Error('fermeture : disk I/O error (essai)');
    };
    return db;
  };
  const changee = () => fausseBaseEcriture({ tables: [{ ...EPL, rows: '[9]', fetched_at: '2026-12-15T08:00:00.000Z' }], marques: [] });
  for (const leve of [true, false]) {
    const quoi = leve ? 'fermeture qui lève' : 'fermeture sans erreur';
    const a = leve ? fermetureQuiLeve(baseEcriteParD()) : baseEcriteParD();
    const ok = await remisePourDeVrai({ db: a });
    assert.deepEqual([ok.r.code, ok.r.refus], [0, null], `${quoi} : ${ok.r.lignes.join('\n')}`);
    assert.deepEqual(a.execs, ['BEGIN IMMEDIATE', 'COMMIT']);
    assert.match(ok.r.lignes.at(-1), /^Fait : /, quoi);
    const b = leve ? fermetureQuiLeve(changee()) : changee();
    const refus = await remisePourDeVrai({ db: b });
    assert.deepEqual([refus.r.code, refus.r.refus], [2, 'remise:table-changee'], `${quoi} : ${refus.r.lignes.join('\n')}`);
    assert.deepEqual(b.execs, ['BEGIN IMMEDIATE', 'ROLLBACK']);
    if (leve) assert.deepEqual([a.fermetures, b.fermetures], [1, 1], 'la fermeture tentée une fois');
    else assert.deepEqual([a.fermee, b.fermee], [true, true]);
  }
});

test('T190. (N) (R) L’export pour de vrai : une relecture qui LÈVE → `export:relecture-impossible`, code 1, le fichier écrit effacé ; un effacement qui lève (relecture impossible ou différente) → le fichier écrit NOMMÉ, « l’effacer à la main avant de relancer », jamais une trace Node (jumeaux : effacement sans erreur → « le fichier écrit est effacé. », le texte de T136 ; relecture conforme → écrit, rien d’effacé)', async () => {
  const lancer = async ({ relire = (d) => d.ecrit, effacer = () => {} } = {}) => {
    const d = depsExport({
      ouvrir: espion('ouvrir', () => fausseBase({ tables: [EPL, APERTURA] })),
      taille: espion('taille', tailleCopie),
      existe: espion('existe', () => false),
      ecrire: espion('ecrire', (s, texte) => {
        d.ecrit = texte;
      }),
      relire: espion('relire', () => relire(d)),
      effacer: espion('effacer', effacer)
    });
    const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrai'], vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  // FABRIQUÉS : le fichier tenu à la relecture, l'effacement refusé.
  const tenu = () => {
    throw Object.assign(new Error('EBUSY: resource busy or locked, open'), { code: 'EBUSY' });
  };
  const refuse = () => {
    throw Object.assign(new Error('EPERM: operation not permitted, unlink'), { code: 'EPERM' });
  };
  const change = (d) => d.ecrit.replace('Arsenal', 'Chelsea');
  const aLaMain = `le fichier écrit n’a pas pu être effacé (EPERM: operation not permitted, unlink) : l’effacer à la main avant de relancer : ${FAUSSE_SORTIE}.`;
  // 1. La relecture lève, l'effacement réussit : code 1, le fichier effacé.
  const a = await lancer({ relire: tenu });
  assert.deepEqual([a.r.code, a.r.refus], [1, 'export:relecture-impossible'], a.r.lignes.join('\n'));
  assert.equal(a.r.lignes.at(-1), 'ÉCHEC export:relecture-impossible — EBUSY: resource busy or locked, open : le fichier écrit n’a pas pu être relu ; le fichier écrit est effacé.');
  assert.deepEqual(a.d.effacer.appels, [[FAUSSE_SORTIE]]);
  // 2. La relecture lève, l'effacement lève aussi : code 1, le fichier NOMMÉ.
  const b = await lancer({ relire: tenu, effacer: refuse });
  assert.deepEqual([b.r.code, b.r.refus], [1, 'export:relecture-impossible'], b.r.lignes.join('\n'));
  assert.equal(b.r.lignes.at(-1), `ÉCHEC export:relecture-impossible — EBUSY: resource busy or locked, open : le fichier écrit n’a pas pu être relu ; ${aLaMain}`);
  // 3. La relecture différente, l'effacement lève : code 1, le fichier NOMMÉ.
  const c = await lancer({ relire: change, effacer: refuse });
  assert.deepEqual([c.r.code, c.r.refus], [1, 'export:relecture-differente'], c.r.lignes.join('\n'));
  assert.equal(c.r.lignes.at(-1), `ÉCHEC export:relecture-differente — table relue différente : Premier League - England | 2026 | Premier League : ${aLaMain}`);
  // Jumeaux : la relecture différente, l'effacement réussit → le texte de T136 ; la relecture conforme → écrit, rien d'effacé.
  const j = await lancer({ relire: change });
  assert.equal(j.r.lignes.at(-1), 'ÉCHEC export:relecture-differente — table relue différente : Premier League - England | 2026 | Premier League : le fichier écrit est effacé.');
  assert.deepEqual(j.d.effacer.appels, [[FAUSSE_SORTIE]]);
  const k = await lancer();
  assert.deepEqual([k.r.code, k.r.refus], [0, null], k.r.lignes.join('\n'));
  assert.equal(k.d.effacer.appels.length, 0);
  assert.match(k.r.lignes.at(-1), /^Écrit : /);
});

test('T191. (O) (R) L’écrivain de l’export : un temporaire DÉJÀ LÀ (écriture « wx » → EEXIST) n’est pas effacé, l’erreur le nomme, et l’export dit `export:ecriture-impossible` sans prétendre l’avoir effacé (jumeaux : une autre erreur d’écriture ou de renommage → le temporaire de cette écriture effacé ; sans erreur → renommé)', async () => {
  const gestes = [];
  const fsx = (leve) => ({
    creerDossier: (d) => gestes.push(['dossier', d]),
    ecrireFichier: (p) => {
      gestes.push(['ecrire', p]);
      if (leve === 'eexist') throw Object.assign(new Error(`EEXIST: file already exists, open '${p}'`), { code: 'EEXIST' });
      if (leve === 'ecrire') throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
    },
    renommer: (a, b) => {
      gestes.push(['renommer', a, b]);
      if (leve === 'renommer') throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
    },
    effacer: (p) => gestes.push(['effacer', p]),
    pid: 4242
  });
  const tmp = `${FAUSSE_SORTIE}.tmp-4242`;
  // 1. Le temporaire déjà là : ni effacé ni renommé ; l'erreur le nomme (`temporaireDejaLa`).
  let erreur = null;
  try {
    X.ecrireParRenommage(FAUSSE_SORTIE, '{}', fsx('eexist'));
  } catch (e) {
    erreur = e;
  }
  assert.ok(erreur, 'l’erreur remonte');
  assert.deepEqual([erreur.code, erreur.temporaireDejaLa], ['EEXIST', tmp]);
  const message = `${tmp} était déjà là (reste d’un lancement arrêté ?) : il n’est pas à cet export, il n’est pas effacé ; le regarder, puis l’effacer à la main avant de relancer`;
  assert.equal(erreur.message, message);
  assert.deepEqual(gestes, [['dossier', path.dirname(FAUSSE_SORTIE)], ['ecrire', tmp]], 'rien effacé, rien renommé');
  // 2. Par l'export : `export:ecriture-impossible`, code 1 ; la phrase ne prétend pas l'avoir effacé ; rien relu ni effacé.
  const lancer = async (leve) => {
    const d = depsExport({
      ouvrir: espion('ouvrir', () => fausseBase({ tables: [EPL], marques: [] })),
      taille: espion('taille', tailleCopie),
      existe: espion('existe', () => false),
      ecrire: espion('ecrire', (s, texte) => X.ecrireParRenommage(s, texte, fsx(leve)))
    });
    const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrai'], vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  gestes.length = 0;
  assert.ok(message.length <= 300, 'le message entier dans la ligne');
  const e = await lancer('eexist');
  assert.deepEqual([e.r.code, e.r.refus], [1, 'export:ecriture-impossible'], e.r.lignes.join('\n'));
  assert.equal(e.r.lignes.at(-1), `ÉCHEC export:ecriture-impossible — ${message} : rien n'est écrit (le fichier temporaire déjà là n’est pas effacé).`);
  assert.equal(e.d.relire.appels.length + e.d.effacer.appels.length, 0);
  assert.ok(!gestes.some(([g]) => g === 'effacer'), 'jamais effacé');
  // Jumeaux : une autre erreur d'écriture, ou le renommage → le temporaire de CETTE écriture effacé, l'erreur d'origine
  // remonte ; par l'export, la phrase d'avant (« le fichier temporaire est effacé »).
  for (const [leve, motif] of [['ecrire', /EACCES: permission denied/], ['renommer', /EBUSY: resource busy or locked/]]) {
    gestes.length = 0;
    assert.throws(() => X.ecrireParRenommage(FAUSSE_SORTIE, '{}', fsx(leve)), motif);
    assert.deepEqual(gestes.at(-1), ['effacer', tmp], `${leve} : le temporaire effacé`);
  }
  const ea = await lancer('ecrire');
  assert.equal(ea.r.lignes.at(-1), "ÉCHEC export:ecriture-impossible — EACCES: permission denied : rien n'est écrit (le fichier temporaire est effacé).");
  gestes.length = 0;
  X.ecrireParRenommage(FAUSSE_SORTIE, '{}', fsx(null));
  assert.deepEqual(gestes, [['dossier', path.dirname(FAUSSE_SORTIE)], ['ecrire', tmp], ['renommer', tmp, FAUSSE_SORTIE]]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Lot D-2f (15/12/2026, corrections de la relecture Fable du lot D-2e) : T196 (e-C), T197 (e-D)
// ---------------------------------------------------------------------------------------------------------------------

test('T196. (e-C) La remise pour de vrai : une TROISIÈME sonde des ports, APRÈS le COMMIT : 5173 qui répond → « Fait » le dit (« CôteMaster a démarré pendant la remise (127.0.0.1:5173 repond) : le fermer et le relancer. »), code 0 ; une sonde qui lève → « Fait » dit que les ports n’ont pas pu être re-sondés, jamais un ÉCHEC ni un ROLLBACK (base du bac ou vraie base ; jumeau : fermés aux trois tours → le « Fait » d’avant, mot pour mot)', async () => {
  const FAIT = "Fait : 1 table remise, marques effacées ; contrôle final vert : 1 table = l'export, 0 marque.";
  // La sonde FABRIQUÉE : « ferme » aux huit premières sondes (les deux tours d'avant l'écriture), puis `troisieme` ; elle
  // note, à chaque appel, les commandes déjà passées à la base (le troisième tour doit venir APRÈS le COMMIT).
  const sondeDe = (db, troisieme) => {
    let n = 0;
    const f = (port, hote) => {
      n += 1;
      f.vus.push([...db.execs]);
      return n > 8 ? troisieme(port, hote) : 'ferme';
    };
    f.vus = [];
    return f;
  };
  const panne = () => {
    throw new Error('sonde : panne (essai)');
  };
  for (const vraie of [false, true]) {
    const quoi = vraie ? 'vraie base' : 'base du bac';
    for (const [cas, troisieme, fin] of [
      ['5173 répond après le COMMIT', (port, hote) => (port === 5173 && hote === '127.0.0.1' ? 'repond' : 'ferme'), ' CôteMaster a démarré pendant la remise (127.0.0.1:5173 repond) : le fermer et le relancer.'],
      ['la troisième sonde lève', panne, ' Les ports n’ont pas pu être re-sondés après le COMMIT (sonde : panne (essai)) : si CôteMaster a démarré pendant la remise, le fermer et le relancer.'],
      ['jumeau : fermés aux trois tours', () => 'ferme', '']
    ]) {
      const db = baseEcriteParD();
      const sonde = sondeDe(db, troisieme);
      const { r, d } = await remisePourDeVrai({ vraie, db, sonder: sonde });
      const titre = `${quoi}, ${cas}`;
      assert.deepEqual([r.code, r.refus], [0, null], `${titre} : ${r.lignes.join('\n')}`);
      assert.deepEqual(db.execs, ['BEGIN IMMEDIATE', 'COMMIT'], `${titre} : la remise faite, jamais un ROLLBACK`);
      assert.deepEqual(d.sonder.appels.slice(0, 12), [...QUATRE_SONDES, ...QUATRE_SONDES, ...QUATRE_SONDES].slice(0, troisieme === panne ? 9 : 12), `${titre} : trois tours`);
      if (troisieme !== panne) assert.equal(d.sonder.appels.length, 12, titre);
      assert.ok(sonde.vus.slice(0, 8).every((x) => !x.includes('COMMIT')), `${titre} : les deux premiers tours avant le COMMIT`);
      assert.ok(sonde.vus.length >= 9 && sonde.vus.slice(8).every((x) => x.includes('COMMIT')), `${titre} : le troisième tour APRÈS le COMMIT`);
      assert.equal(r.lignes.at(-1), `${FAIT}${fin}`, titre);
      assert.ok(!r.lignes.some((l) => /ÉCHEC|ROLLBACK|Recopier le trio/.test(l)), `${titre} : ni ÉCHEC, ni ROLLBACK, ni trio à recopier`);
    }
  }
});

test('T197. (e-D) (R) L’export pour de vrai : le temporaire relu et vérifié par relectureConforme AVANT le renommage : relu différent → `export:relecture-differente`, relecture qui lève → `export:relecture-impossible`, code 1, JAMAIS renommé, le temporaire effacé, ou NOMMÉ s’il ne s’efface pas (jumeau : conforme → relu, renommé, puis relu sous son nom final, « Écrit »)', async () => {
  const gestes = [];
  const fichiers = new Map();
  const tmp = `${FAUSSE_SORTIE}.tmp-4242`;
  // Le faux disque de l'écrivain (FABRIQUÉ) : il garde les textes écrits, et note chaque geste.
  const fsx = (effacerLeve) => ({
    creerDossier: (dossier) => gestes.push(['dossier', dossier]),
    ecrireFichier: (p, t) => {
      gestes.push(['ecrire', p]);
      fichiers.set(p, t);
    },
    renommer: (a, b) => {
      gestes.push(['renommer', a, b]);
      fichiers.set(b, fichiers.get(a));
      fichiers.delete(a);
    },
    effacer: (p) => {
      gestes.push(['effacer', p]);
      if (effacerLeve) throw Object.assign(new Error('EPERM: operation not permitted, unlink'), { code: 'EPERM' });
      fichiers.delete(p);
    },
    pid: 4242
  });
  const lancer = async ({ relire = (p) => fichiers.get(p), effacerLeve = false } = {}) => {
    gestes.length = 0;
    fichiers.clear();
    const d = depsExport({
      ouvrir: espion('ouvrir', () => fausseBase({ tables: [EPL, APERTURA] })),
      taille: espion('taille', tailleCopie),
      existe: espion('existe', () => false),
      ecrire: espion('ecrire', (s, texte, verifier) => X.ecrireParRenommage(s, texte, fsx(effacerLeve), verifier)),
      relire: espion('relire', (p) => {
        gestes.push(['relire', p]);
        return relire(p);
      }),
      effacer: espion('effacer', (p) => {
        gestes.push(['effacer-export', p]);
        fichiers.delete(p);
      })
    });
    const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrai'], vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  const dossier = ['dossier', path.dirname(FAUSSE_SORTIE)];
  const change = (p) => fichiers.get(p).replace('Arsenal', 'Chelsea');
  const tenu = () => {
    throw Object.assign(new Error('EBUSY: resource busy or locked, open'), { code: 'EBUSY' });
  };
  // 1. Le temporaire relu différent : code 1, jamais renommé, le temporaire effacé, rien sous le nom final.
  const a = await lancer({ relire: change });
  assert.deepEqual([a.r.code, a.r.refus], [1, 'export:relecture-differente'], a.r.lignes.join('\n'));
  assert.deepEqual(gestes, [dossier, ['ecrire', tmp], ['relire', tmp], ['effacer', tmp]], 'relu AVANT tout renommage, puis effacé');
  assert.equal(a.r.lignes.at(-1), 'ÉCHEC export:relecture-differente — table relue différente : Premier League - England | 2026 | Premier League : relu AVANT le renommage, rien n’est écrit sous le nom final (le fichier temporaire est effacé).');
  assert.deepEqual([...fichiers.keys()], [], 'ni temporaire ni export');
  // 2. La relecture du temporaire lève : code 1, jamais renommé, le temporaire effacé.
  const b = await lancer({ relire: tenu });
  assert.deepEqual([b.r.code, b.r.refus], [1, 'export:relecture-impossible'], b.r.lignes.join('\n'));
  assert.deepEqual(gestes, [dossier, ['ecrire', tmp], ['relire', tmp], ['effacer', tmp]]);
  assert.equal(b.r.lignes.at(-1), 'ÉCHEC export:relecture-impossible — EBUSY: resource busy or locked, open : le fichier temporaire n’a pas pu être relu ; relu AVANT le renommage, rien n’est écrit sous le nom final (le fichier temporaire est effacé).');
  // 3. Relu différent, et le temporaire ne s'efface pas : il est NOMMÉ, à effacer à la main ; toujours jamais renommé.
  const c = await lancer({ relire: change, effacerLeve: true });
  assert.deepEqual([c.r.code, c.r.refus], [1, 'export:relecture-differente'], c.r.lignes.join('\n'));
  assert.ok(!gestes.some(([g]) => g === 'renommer'), 'jamais renommé');
  assert.equal(c.r.lignes.at(-1), `ÉCHEC export:relecture-differente — table relue différente : Premier League - England | 2026 | Premier League : relu AVANT le renommage, rien n’est écrit sous le nom final (le fichier temporaire n’a pas pu être effacé : l’effacer à la main avant de relancer : ${tmp}).`);
  // Jumeau : conforme → relu (temporaire), renommé, relu à nouveau sous son nom final ; « Écrit », rien d'effacé.
  const k = await lancer();
  assert.deepEqual([k.r.code, k.r.refus], [0, null], k.r.lignes.join('\n'));
  assert.deepEqual(gestes, [dossier, ['ecrire', tmp], ['relire', tmp], ['renommer', tmp, FAUSSE_SORTIE], ['relire', FAUSSE_SORTIE]]);
  assert.match(k.r.lignes.at(-1), /^Écrit : /);
  assert.deepEqual([...fichiers.keys()], [FAUSSE_SORTIE]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Lot D-2g (15/12/2026, corrections de la relecture Fable du lot D-2f) : T202 (f-D), T203 (f-E), T204 (f-F), T205 (f-O)
// ---------------------------------------------------------------------------------------------------------------------

test('T202. (f-D) La remise pour de vrai : juste après le COMMIT, AVANT la troisième sonde, une ligne « Écritures validées (COMMIT) ; dernière vérification des ports… » (base du bac ou vraie base), puis « Fait », inchangé (jumeaux : contrôle final rouge, ROLLBACK → jamais cette ligne ; refus au second tour → jamais cette ligne)', async () => {
  const LIGNE = 'Écritures validées (COMMIT) ; dernière vérification des ports…';
  const FAIT = "Fait : 1 table remise, marques effacées ; contrôle final vert : 1 table = l'export, 0 marque.";
  for (const vraie of [false, true]) {
    const quoi = vraie ? 'vraie base' : 'base du bac';
    const dits = [];
    const db = baseEcriteParD();
    // Le journal et la sonde FABRIQUÉS notent, à chaque appel, les commandes déjà passées à la base (et la sonde, la
    // dernière ligne déjà dite).
    const vus = [];
    const sonde = () => {
      vus.push({ derniere: dits.at(-1)?.l, execs: [...db.execs] });
      return 'ferme';
    };
    const { r } = await remisePourDeVrai({ vraie, db, sonder: sonde, journal: (l) => dits.push({ l, execs: [...db.execs] }) });
    assert.deepEqual(dits.find((x) => x.l === LIGNE)?.execs, ['BEGIN IMMEDIATE', 'COMMIT'], `${quoi} : dite APRÈS le COMMIT`);
    assert.deepEqual([r.code, r.refus], [0, null], `${quoi} : ${r.lignes.join('\n')}`);
    assert.equal(vus.length, 12, `${quoi} : trois tours de sondes`);
    const i = r.lignes.indexOf(LIGNE);
    assert.ok(i > 0, `${quoi} : la ligne est dite : ${r.lignes.join('\n')}`);
    assert.equal(r.lignes.filter((l) => l === LIGNE).length, 1, `${quoi} : une seule fois`);
    assert.equal(r.lignes.at(-1), FAIT, `${quoi} : « Fait » inchangé`);
    assert.equal(i, r.lignes.length - 2, `${quoi} : juste avant « Fait »`);
    // APRÈS le COMMIT et AVANT la troisième sonde : à la 9e sonde, c'est la dernière ligne dite, et le COMMIT est passé.
    assert.equal(vus[8].derniere, LIGNE, `${quoi} : dite avant la troisième sonde`);
    assert.ok(vus[8].execs.includes('COMMIT'), `${quoi} : après le COMMIT`);
    assert.ok(vus.slice(0, 8).every((v) => v.derniere !== LIGNE && !v.execs.includes('COMMIT')), `${quoi} : rien de tel avant`);
  }
  // Jumeaux : le contrôle final rouge (ROLLBACK) et le refus au second tour ne la disent jamais.
  const rouge = await remisePourDeVrai({ retoucherPlan: (plan) => ({ ...plan, actions: [] }) });
  assert.deepEqual([rouge.r.code, rouge.r.refus], [1, 'remise:controle-rouge'], rouge.r.lignes.join('\n'));
  assert.ok(!rouge.r.lignes.includes(LIGNE), rouge.r.lignes.join('\n'));
  let n = 0;
  const second = await remisePourDeVrai({ sonder: (port, hote) => (++n > 4 && port === 5173 && hote === '127.0.0.1' ? 'repond' : 'ferme') });
  assert.deepEqual([second.r.code, second.r.refus], [2, 'remise:serveur-ouvert'], second.r.lignes.join('\n'));
  assert.ok(!second.r.lignes.includes(LIGNE), second.r.lignes.join('\n'));
});

test('T203. (f-E) La remise pour de vrai : après un COMMIT réussi, ce qui lève ensuite (le journal qui lève sur « Fait », ou sur toute ligne d’après le COMMIT) ne dit jamais « ROLLBACK : rien n’est changé » et ne rend jamais le code 1 : code 0, « COMMIT fait ; la suite a levé : … » (base du bac ou vraie base, jamais « Recopier le trio ») ; jumeau : le journal qui lève AVANT le COMMIT (sur « Plan : ») → ÉCHEC remise:erreur, ROLLBACK, code 1, comme avant', async () => {
  const SUITE = (message) => `COMMIT fait ; la suite a levé : ${message}. La remise est faite (contrôle final vert avant le COMMIT) ; si CôteMaster a démarré pendant la remise, le fermer et le relancer.`;
  const MESSAGE = 'journal : sortie fermée (essai)';
  for (const vraie of [false, true]) {
    const quoi = vraie ? 'vraie base' : 'base du bac';
    // 1. Le journal FABRIQUÉ lève sur la ligne « Fait » seulement.
    const db1 = baseEcriteParD();
    const surFait = (l) => {
      if (l.startsWith('Fait : ')) throw new Error(MESSAGE);
    };
    const a = await remisePourDeVrai({ vraie, db: db1, journal: surFait });
    assert.deepEqual([a.r.code, a.r.refus], [0, null], `${quoi} : ${a.r.lignes.join('\n')}`);
    assert.deepEqual(db1.execs, ['BEGIN IMMEDIATE', 'COMMIT'], `${quoi} : COMMIT, jamais de ROLLBACK`);
    assert.equal(a.r.lignes.at(-1), SUITE(MESSAGE), quoi);
    assert.ok(!a.r.lignes.some((l) => /ÉCHEC|ROLLBACK|Recopier le trio/.test(l)), `${quoi} : ${a.r.lignes.join('\n')}`);
    // 2. Le journal lève sur TOUTE ligne dite après le COMMIT (« COMMIT fait » comprise) : le résultat est rendu quand même.
    const db2 = baseEcriteParD();
    const apresLeCommit = () => {
      if (db2.execs.includes('COMMIT')) throw new Error(MESSAGE);
    };
    const b = await remisePourDeVrai({ vraie, db: db2, journal: apresLeCommit });
    assert.deepEqual([b.r.code, b.r.refus], [0, null], `${quoi} (tout lève) : ${b.r.lignes.join('\n')}`);
    assert.deepEqual(db2.execs, ['BEGIN IMMEDIATE', 'COMMIT'], `${quoi} (tout lève)`);
    assert.equal(b.r.lignes.at(-1), SUITE(MESSAGE), `${quoi} (tout lève)`);
    assert.ok(!b.r.lignes.some((l) => /ÉCHEC|ROLLBACK|Recopier le trio/.test(l)), `${quoi} (tout lève) : ${b.r.lignes.join('\n')}`);
  }
  // Jumeau : le journal lève AVANT le COMMIT (sur une ligne « Plan : ») → ÉCHEC remise:erreur, ROLLBACK, code 1, comme avant.
  const db3 = baseEcriteParD();
  const surPlan = (l) => {
    if (l.startsWith('Plan : ')) throw new Error(MESSAGE);
  };
  const c = await remisePourDeVrai({ db: db3, journal: surPlan });
  assert.deepEqual([c.r.code, c.r.refus], [1, 'remise:erreur'], c.r.lignes.join('\n'));
  assert.deepEqual(db3.execs, ['BEGIN IMMEDIATE', 'ROLLBACK']);
  assert.equal(c.r.lignes.at(-1), `ÉCHEC remise:erreur — ${MESSAGE}. ROLLBACK : rien n'est changé.`);
});

test('T204. (f-F) L’écrivain PAR DÉFAUT de l’export force le temporaire sur le disque : ouvert en « wx », écrit, forcé (fsyncSync), fermé, PUIS relu (vérifié) et renommé — l’ordre noté par un module fs FABRIQUÉ et injecté (aucun disque) ; jumeaux : « wx » qui trouve le temporaire déjà là → EEXIST, rien écrit ni effacé ; une écriture ou un forçage qui lève → fermé, effacé, l’erreur remonte, jamais relu ni renommé ; l’export l’emploie par défaut (lu dans le code) ; lot D-2h (g-D) : une écriture COURTE (la moitié, puis le reste) → deux gestes « ecrire », le texte entier écrit, puis forcé et fermé ; une écriture qui rend 0 → lève « n’avance plus », fermé, effacé, jamais relu ni renommé ; la fermeture qui lève après le forçage → l’erreur remonte, effacement tenté, jamais renommé ; lot D-3 (h-D, h-E, h-F) : la position d’écriture (5e argument) est null aux deux appels de l’écriture courte ; la moitié PUIS 0 → l’erreur dit « 18 octet(s) sur 37 » ; l’effacement du temporaire porte { force: true }, et un temporaire jamais créé (EACCES à l’ouverture) n’est pas dit « à effacer à la main »', () => {
  assert.equal(typeof X.ecrireParDefaut, 'function', 'l’écrivain par défaut de l’export est exporté, avec un module fs injectable');
  const gestes = [];
  // Lot D-2h (constat g-D) : les octets ACCEPTÉS par le faux writeSync (dans l'ordre), et ses appels.
  const acceptes = [];
  let appelsEcrire = 0;
  // Lot D-3 (constat h-D) : le 5e argument de chaque appel de writeSync (la position d'écriture : `null` = à la suite).
  const positions = [];
  // Le module fs FABRIQUÉ : il note chaque geste ; `leve` dit lequel lève. writeFileSync interdit (l'écrivain doit forcer).
  // Lot D-2h (constat g-D) : `leve` dit aussi « moitie » (le 1er writeSync n'accepte que la moitié de ce qu'on lui offre),
  // « zero » (writeSync rend 0 ; il LÈVE à son 10e appel : un écrivain qui boucle sans fin rougit au lieu de tourner) et
  // « fermer » (closeSync lève, après avoir noté son geste).
  // Lot D-3 (constats h-D, h-E, h-F) : writeSync note son 5e argument (`positions`) ; « moitie-zero » (le 1er writeSync
  // n'accepte que la moitié, le 2e rend 0 ; il LÈVE à son 10e appel) ; « eacces » (openSync lève EACCES : le temporaire
  // n'a JAMAIS été créé) ; rmSync note ses options et, comme le vrai, lève ENOENT sur un fichier absent sans `force`.
  let cree = false;
  const fauxFs = (leve = null) => ({
    mkdirSync: (d) => gestes.push(['dossier', d]),
    openSync: (p, drapeaux) => {
      gestes.push(['ouvrir', p, drapeaux]);
      if (leve === 'eexist') throw Object.assign(new Error(`EEXIST: file already exists, open '${p}'`), { code: 'EEXIST' });
      if (leve === 'eacces') throw Object.assign(new Error(`EACCES: permission denied, open '${p}'`), { code: 'EACCES' });
      cree = true;
      return 7;
    },
    writeSync: (fd, tampon, debut = 0, longueur = Buffer.byteLength(tampon) - debut, position = undefined) => {
      positions.push(position);
      const offert = Buffer.from(tampon).subarray(debut, debut + longueur);
      gestes.push(['ecrire', fd, offert.toString('utf8')]);
      if (leve === 'ecrire') throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
      appelsEcrire += 1;
      if (leve === 'zero' || (leve === 'moitie-zero' && appelsEcrire > 1)) {
        if (appelsEcrire >= 10) throw new Error('faux writeSync : 10 appels sans avancer (l’écrivain boucle)');
        return 0;
      }
      const n = (leve === 'moitie' || leve === 'moitie-zero') && appelsEcrire === 1 ? Math.floor(longueur / 2) : longueur;
      acceptes.push(Buffer.from(offert.subarray(0, n)));
      return n;
    },
    fsyncSync: (fd) => {
      gestes.push(['forcer', fd]);
      if (leve === 'forcer') throw Object.assign(new Error('EIO: i/o error, fsync'), { code: 'EIO' });
    },
    closeSync: (fd) => {
      gestes.push(['fermer', fd]);
      if (leve === 'fermer') throw Object.assign(new Error('EIO: i/o error, close'), { code: 'EIO' });
    },
    renameSync: (a, b) => gestes.push(['renommer', a, b]),
    rmSync: (p, o) => {
      gestes.push(['effacer', p, o]);
      if (!cree && o?.force !== true) throw Object.assign(new Error(`ENOENT: no such file or directory, lstat '${p}'`), { code: 'ENOENT' });
    },
    writeFileSync: () => {
      throw new Error('writeFileSync : interdit ici (l’écrivain par défaut ouvre, écrit, force et ferme)');
    }
  });
  const tmp = `${FAUSSE_SORTIE}.tmp-${process.pid}`;
  const dossier = ['dossier', path.dirname(FAUSSE_SORTIE)];
  const texte = '{"nombre":1,"tables":["Arsenal é"]}\n';
  const verifier = (p) => gestes.push(['relire', p]);
  // 1. Sans erreur : ouvrir → écrire → forcer → fermer → relire → renommer.
  X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs());
  assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx'], ['ecrire', 7, texte], ['forcer', 7], ['fermer', 7], ['relire', tmp], ['renommer', tmp, FAUSSE_SORTIE]], 'forcé et fermé AVANT la relecture');
  // 2. Jumeau : le temporaire déjà là (« wx » → EEXIST) : rien écrit, rien effacé, l'erreur le nomme.
  gestes.length = 0;
  let e = null;
  try {
    X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs('eexist'));
  } catch (x) {
    e = x;
  }
  assert.deepEqual([e?.code, e?.temporaireDejaLa], ['EEXIST', tmp]);
  assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx']]);
  // 3. Jumeaux : l'écriture, ou le forçage, lève → fermé, puis le temporaire effacé ; l'erreur d'origine remonte ; jamais
  // relu ni renommé.
  for (const [leve, motif, faits] of [
    ['ecrire', /ENOSPC/, [['ecrire', 7, texte]]],
    ['forcer', /EIO/, [['ecrire', 7, texte], ['forcer', 7]]]
  ]) {
    gestes.length = 0;
    assert.throws(() => X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs(leve)), motif, leve);
    // Lot D-3 (constat h-F) : attendu changé (ici et plus bas) : l'effacement porte ses options, `{ force: true }`.
    assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx'], ...faits, ['fermer', 7], ['effacer', tmp, { force: true }]], leve);
  }
  // Lot D-2h (constat g-D) : trois jumeaux de plus, sur les gardes de ecrireEtForcer.
  // 3 bis. Une écriture COURTE : le 1er writeSync n'accepte que la moitié (18 octets sur 37 : la coupure tombe avant « é »),
  // le 2e reçoit le reste → deux gestes « ecrire », le texte ENTIER écrit (les octets acceptés, bout à bout), puis forcé,
  // fermé, relu et renommé.
  const octets = Buffer.from(texte, 'utf8');
  const moitie = Math.floor(octets.length / 2);
  gestes.length = 0;
  acceptes.length = 0;
  appelsEcrire = 0;
  positions.length = 0;
  X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs('moitie'));
  assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx'], ['ecrire', 7, texte], ['ecrire', 7, octets.subarray(moitie).toString('utf8')], ['forcer', 7], ['fermer', 7], ['relire', tmp], ['renommer', tmp, FAUSSE_SORTIE]], 'moitie : l’écriture courte reprise');
  assert.equal(Buffer.concat(acceptes).toString('utf8'), texte, 'moitie : le texte entier écrit');
  // Lot D-3 (constat h-D) : la position d'écriture (5e argument) est `null` aux DEUX appels : écrire à la suite (une
  // position chiffrée, 0 par exemple, réécrirait le début du fichier au 2e appel).
  assert.deepEqual(positions, [null, null], 'moitie : le 5e argument de writeSync est null aux deux appels');
  // 3 ter. writeSync rend 0 : l'écrivain lève « n'avance plus » (au 1er appel, jamais le 10e du faux), fermé, effacé ;
  // jamais relu ni renommé.
  gestes.length = 0;
  appelsEcrire = 0;
  assert.throws(() => X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs('zero')), /0 octet\(s\) sur 37, l'écriture n'avance plus/, 'zero');
  assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx'], ['ecrire', 7, texte], ['fermer', 7], ['effacer', tmp, { force: true }]], 'zero');
  // 3 quater. La fermeture lève APRÈS le forçage : l'erreur remonte, le temporaire effacé ; jamais relu ni renommé.
  gestes.length = 0;
  appelsEcrire = 0;
  assert.throws(() => X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs('fermer')), /EIO: i\/o error, close/, 'fermer');
  assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx'], ['ecrire', 7, texte], ['forcer', 7], ['fermer', 7], ['effacer', tmp, { force: true }]], 'fermer');
  // Lot D-3 (constat h-E) : 3 quinquies. La moitié, PUIS 0 : l'erreur dit ce qui est écrit (18 octets sur 37, pas 0) ; deux
  // gestes « ecrire », fermé, effacé ; jamais forcé, relu ni renommé.
  gestes.length = 0;
  appelsEcrire = 0;
  let em = null;
  try {
    X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs('moitie-zero'));
  } catch (x) {
    em = x;
  }
  assert.match(String(em?.message), /: 18 octet\(s\) sur 37, l'écriture n'avance plus$/, 'moitie-zero : 18 octets écrits sur 37');
  assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx'], ['ecrire', 7, texte], ['ecrire', 7, octets.subarray(moitie).toString('utf8')], ['fermer', 7], ['effacer', tmp, { force: true }]], 'moitie-zero');
  // Lot D-3 (constat h-F) : 3 sexies. openSync lève EACCES (autre chose que EEXIST) : le temporaire n'a jamais été créé ;
  // son effacement (avec `{ force: true }`) ne lève pas sur un fichier absent : l'erreur d'origine remonte, SANS
  // `temporaireNonEfface` (l'export ne dit pas « l'effacer à la main » pour un fichier qui n'existe pas) ; rien écrit.
  gestes.length = 0;
  cree = false;
  let ea = null;
  try {
    X.ecrireParDefaut(FAUSSE_SORTIE, texte, verifier, fauxFs('eacces'));
  } catch (x) {
    ea = x;
  }
  assert.equal(ea?.code, 'EACCES', 'eacces : l’erreur d’origine remonte');
  assert.equal(ea?.temporaireNonEfface, undefined, 'eacces : aucun temporaire « à effacer à la main »');
  assert.deepEqual(gestes, [dossier, ['ouvrir', tmp, 'wx'], ['effacer', tmp, { force: true }]], 'eacces');
  // 4. L'export emploie cet écrivain par défaut (lu dans le code, jamais lancé sur le disque).
  const source = fs.readFileSync(path.join(CODE, 'server', 'scripts', 'classements365-export.mjs'), 'utf8');
  assert.match(source, /\n {2}ecrire = ecrireParDefaut,\n/, 'executerExport : ecrire = ecrireParDefaut par défaut');
});

test('T205. (f-O) (R) L’export pour de vrai : le temporaire relu conforme, puis le renommage lève (EBUSY) et son effacement lève (EPERM) → `export:ecriture-impossible`, code 1, rien sous le nom final, la dernière ligne NOMME le temporaire à effacer à la main (jamais « est effacé ») ; jumeau : le renommage lève, l’effacement réussit → « le fichier temporaire est effacé »', async () => {
  const gestes = [];
  const fichiers = new Map();
  const tmp = `${FAUSSE_SORTIE}.tmp-4242`;
  // Le faux disque de l'écrivain (FABRIQUÉ) : il garde le texte écrit ; le renommage lève toujours.
  const fsx = (effacerLeve) => ({
    creerDossier: (d) => gestes.push(['dossier', d]),
    ecrireFichier: (p, t) => {
      gestes.push(['ecrire', p]);
      fichiers.set(p, t);
    },
    renommer: (a, b) => {
      gestes.push(['renommer', a, b]);
      throw Object.assign(new Error('EBUSY: resource busy or locked, rename'), { code: 'EBUSY' });
    },
    effacer: (p) => {
      gestes.push(['effacer', p]);
      if (effacerLeve) throw Object.assign(new Error('EPERM: operation not permitted, unlink'), { code: 'EPERM' });
      fichiers.delete(p);
    },
    pid: 4242
  });
  const lancer = async (effacerLeve) => {
    gestes.length = 0;
    fichiers.clear();
    const d = depsExport({
      ouvrir: espion('ouvrir', () => fausseBase({ tables: [EPL], marques: [] })),
      taille: espion('taille', tailleCopie),
      existe: espion('existe', () => false),
      ecrire: espion('ecrire', (s, texte, verifier) => X.ecrireParRenommage(s, texte, fsx(effacerLeve), verifier)),
      relire: espion('relire', (p) => {
        gestes.push(['relire', p]);
        return fichiers.get(p);
      })
    });
    const r = await X.executerExport({ argv: ['--base', FAUSSE_COPIE, '--sortie', FAUSSE_SORTIE, '--pour-de-vrai'], vraieBase: FAUSSE_VRAIE, ...d });
    return { r, d };
  };
  const dossier = ['dossier', path.dirname(FAUSSE_SORTIE)];
  const a = await lancer(true);
  assert.deepEqual([a.r.code, a.r.refus], [1, 'export:ecriture-impossible'], a.r.lignes.join('\n'));
  assert.deepEqual(gestes, [dossier, ['ecrire', tmp], ['relire', tmp], ['renommer', tmp, FAUSSE_SORTIE], ['effacer', tmp]], 'relu (conforme), renommage refusé, effacement tenté');
  assert.equal(a.r.lignes.at(-1), `ÉCHEC export:ecriture-impossible — EBUSY: resource busy or locked, rename : rien n'est écrit (le fichier temporaire n’a pas pu être effacé : l’effacer à la main avant de relancer : ${tmp}).`);
  assert.ok(!a.r.lignes.some((l) => l.includes('est effacé')), 'jamais « est effacé »');
  assert.ok(!fichiers.has(FAUSSE_SORTIE), 'rien sous le nom final');
  assert.equal(a.d.effacer.appels.length, 0, 'l’export n’efface rien d’autre');
  // Jumeau : l'effacement réussit → la phrase d'avant.
  const j = await lancer(false);
  assert.deepEqual([j.r.code, j.r.refus], [1, 'export:ecriture-impossible'], j.r.lignes.join('\n'));
  assert.equal(j.r.lignes.at(-1), "ÉCHEC export:ecriture-impossible — EBUSY: resource busy or locked, rename : rien n'est écrit (le fichier temporaire est effacé).");
  assert.deepEqual([...fichiers.keys()], [], 'ni temporaire ni export');
});
