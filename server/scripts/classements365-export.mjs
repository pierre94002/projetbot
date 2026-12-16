#!/usr/bin/env node
/**
 * classements365-export.mjs — l'export des classements officiels AVANT D (lot D-2b, 14/12/2026 ; conception D v2 § 8.2,
 * additif v3 B22). Premier des deux outils de retour : la remise (classements365-remise.mjs) remet les tables de cet export.
 *
 *   À BLANC (par défaut : rien n'est écrit, il dit ce qu'il écrirait) :
 *     node server/scripts/classements365-export.mjs --base <copie de la base, dans le bac> [--sortie <fichier .json>]
 *   POUR DE VRAI (écrit le fichier d'export) :
 *     node server/scripts/classements365-export.mjs --base <copie> [--sortie <fichier .json>] --pour-de-vrai
 *
 * La source est une COPIE vérifiée de la sauvegarde de nuit, dans le bac à sable ; JAMAIS la vraie base : le chemin passe
 * `verifierBaseDuBac` AVANT toute ouverture (sinon refus `export:base-refusee`). Un `-wal` non vide à côté de la copie :
 * refus `export:wal-present` (l'ouverture « immutable » l'ignorerait). Ouverture en lecture seule « immutable » : SQLite ne
 * pose ni `-wal` ni `-shm` à côté de la copie (T88).
 * Ce qu'il vérifie avant d'écrire, rien d'écrit sinon (code 2) :
 *  - toutes les tables ont un relevé au plus au 30/11 (`fetched_at` < '2026-12-01') : sinon `export:table-apres-30-11`,
 *    avec la liste (D a écrit, ou quelqu'un d'autre : l'export ne serait plus « avant D ») ;
 *  - aucune marque de D (`standings_official_sources` absente ou vide) : sinon `export:marques-presentes` (D a pu déplacer
 *    une table sans changer sa date : l'ordre exporté ne serait plus celui d'avant D) ;
 *  - la sortie : sous %USERPROFILE%\CoteMaster, jamais sous OneDrive (`export:sortie-refusee`), et pas déjà là
 *    (`export:sortie-existe` : un export ne s'écrase jamais).
 * Contenu, pour chaque table : `league`, `season`, `table_name`, `ord`, `fetched_at`, `rows` (le texte tel quel) et le sha1
 * de `rows`. Écriture : un fichier temporaire, un renommage, puis la relecture du fichier écrit et ses sha1 recalculés
 * (T89) ; une relecture fausse efface le fichier écrit (code 1).
 * Écart à la consigne (dit au rapport D-2b) : l'export ne refuse ni sur le serveur qui tourne ni sur la constante de D. Il
 * se lance à l'étape 1 de la séance, serveur EN MARCHE, depuis l'arbre où D est écrite ; il ne lit qu'une copie du bac.
 * Ce qui prouve « avant D », ce sont les deux contrôles ci-dessus, sur les tables elles-mêmes.
 * Lot D-2d (constat R) : un `-journal` non vide à côté de la copie → refus `export:journal-present` (un journal chaud que
 * l'ouverture « immutable » ne rejouerait pas) ; l'ouverture et la lecture de la copie sous `catch` → refus
 * `export:base-illisible` (code 2, jamais une trace Node) ; l'écriture sous `catch` → `export:ecriture-impossible` (code 1),
 * le fichier temporaire effacé. Lot D-2d (constat V) : la sortie doit finir par `.json`, ne pas porter le nom de la base
 * (`match-stats.db…`), ne pas être dans le dossier de la vraie base ; elle est jugée sur son texte ET sur son chemin réel
 * (une jonction vers OneDrive ou hors de %USERPROFILE%\CoteMaster est refusée).
 * Lot D-2e (constat N) : la relecture et l'effacement du fichier écrit sous `catch` : une relecture qui lève →
 * `export:relecture-impossible` (code 1), le fichier écrit effacé ; un effacement qui lève → le fichier écrit NOMMÉ, à
 * effacer à la main (jamais une trace Node). Lot D-2e (constat O) : l'écrivain n'efface le temporaire que si CETTE écriture
 * l'a créé : un `<sortie>.tmp-<pid>` déjà là (écriture « wx » → EEXIST) n'est pas à cet export, il reste, nommé.
 * Lot D-2f (constat e-D) : le temporaire est relu et vérifié par `relectureConforme` AVANT le renommage : faux ou illisible
 * → `export:relecture-differente` ou `export:relecture-impossible` (code 1), jamais renommé, le temporaire effacé (ou nommé,
 * à effacer à la main) ; conforme → renommé, puis relu encore sous son nom final (comme avant).
 * Lot D-2g (constat f-F) : l'écrivain PAR DÉFAUT force le temporaire sur le disque (ouvrir en « wx », écrire, fsync, fermer)
 * AVANT la relecture et le renommage ; les écrivains injectés ne changent pas.
 * Codes de sortie : 0 fait (ou à blanc sans refus) ; 1 relecture fausse ou impossible, ou écriture impossible ; 2 refus.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RACINE_BAC, VRAIE_BASE, verifierBaseDuBac, estDans, cheminReel } from '../src/config/bacASable.js';

/** Un relevé à cette date ou après n'est plus « avant D » (FotMob s'est arrêté le 30/11/2026). */
export const DATE_LIMITE_EXPORT = '2026-12-01';
/** %USERPROFILE%\CoteMaster : la sortie vit dessous (hors OneDrive). */
export const RACINE_COTEMASTER = path.join(os.homedir(), 'CoteMaster');
/** La sortie de la conception (v2 § 8.2), si --sortie n'est pas donnée. */
export const SORTIE_PAR_DEFAUT = path.join(RACINE_COTEMASTER, 'sauvegardes', 'standings_official-avant-D.json');
export const SQL_TABLES_EXPORT = 'SELECT league, season, table_name, ord, fetched_at, rows FROM standings_official ORDER BY league, season, ord, table_name';
const SQL_TABLE_DES_MARQUES = "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'standings_official_sources'";
const SQL_NOMBRE_DE_MARQUES = 'SELECT COUNT(*) AS n FROM standings_official_sources';

export const sha1 = (texte) => crypto.createHash('sha1').update(String(texte), 'utf8').digest('hex');
const sousOneDrive = (p) => /onedrive/i.test(path.resolve(String(p)));
const cleDeTable = (t) => `${t.league} | ${t.season} | ${t.table_name}`;
// Lot D-2d (constat V) : deux chemins égaux, casse ignorée sous Windows (comme bacASable.js).
const cleDeChemin = (p) => (process.platform === 'win32' ? path.resolve(String(p)).toLowerCase() : path.resolve(String(p)));
const memeChemin = (a, b) => cleDeChemin(a) === cleDeChemin(b);

/** Les options de la ligne de commande ; une option inconnue est gardée pour être refusée. */
export function lireOptionsExport(argv = []) {
  const o = { base: null, sortie: null, pourDeVrai: false, inconnues: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--pour-de-vrai') o.pourDeVrai = true;
    else if (a === '--base' || a === '--sortie') {
      const v = argv[i + 1];
      if (v === undefined || String(v).startsWith('--')) o.inconnues.push(`${a} sans valeur`);
      else o[a.slice(2)] = v;
      i++;
    } else o.inconnues.push(a);
  }
  return o;
}

/**
 * La sortie : sous %USERPROFILE%\CoteMaster, jamais sous OneDrive, jamais un fichier déjà là. Lot D-2d (constat V) : un
 * fichier `.json`, jamais nommé comme la base (`match-stats.db`, `-wal`, `-shm`, `-journal`…), jamais dans le dossier de la
 * vraie base (chemins réels comparés) ; les règles de OneDrive et de %USERPROFILE%\CoteMaster valent aussi pour le chemin
 * RÉEL de la sortie (`reel`, injectable : une jonction mène ailleurs).
 */
export function jugerSortie(sortie, { racineCoteMaster = RACINE_COTEMASTER, existe = fs.existsSync, vraieBase = VRAIE_BASE, reel = cheminReel } = {}) {
  const s = path.resolve(String(sortie));
  const nom = path.basename(s);
  if (!/\.json$/i.test(nom)) return { refus: 'export:sortie-refusee', raison: `${s} ne finit pas par .json` };
  if (nom.toLowerCase().startsWith('match-stats.db')) return { refus: 'export:sortie-refusee', raison: `${s} porte le nom de la base (match-stats.db…)` };
  if (sousOneDrive(s)) return { refus: 'export:sortie-refusee', raison: `${s} est sous OneDrive` };
  if (!estDans(s, racineCoteMaster)) return { refus: 'export:sortie-refusee', raison: `${s} n'est pas sous ${racineCoteMaster}` };
  // V : le chemin réel (jonction, lien) jugé comme le texte ; le dossier réel de la sortie n'est jamais celui de la vraie base.
  const sReel = reel(s);
  if (sousOneDrive(sReel)) return { refus: 'export:sortie-refusee', raison: `${s} mène sous OneDrive (chemin réel : ${sReel})` };
  if (!estDans(sReel, reel(racineCoteMaster))) return { refus: 'export:sortie-refusee', raison: `${s} mène hors de ${racineCoteMaster} (chemin réel : ${sReel})` };
  if (memeChemin(reel(path.dirname(s)), reel(path.dirname(path.resolve(String(vraieBase)))))) {
    return { refus: 'export:sortie-refusee', raison: `${s} est dans le dossier de la vraie base (${path.dirname(path.resolve(String(vraieBase)))})` };
  }
  if (existe(s)) return { refus: 'export:sortie-existe', raison: `${s} existe déjà : un export ne s'écrase jamais (choisir un autre nom)` };
  return { refus: null, raison: `${s} (sous ${racineCoteMaster}, hors OneDrive, neuf)` };
}

/** La taille d'un fichier, ou null s'il n'existe pas. */
function tailleDe(p) {
  try {
    return fs.statSync(p).size;
  } catch {
    return null;
  }
}

/** L'ouverture de la copie : lecture seule, « immutable » (ni -wal ni -shm posés à côté). Chargée seulement ici. */
async function ouvrirImmuable(chemin) {
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(new URL(`${pathToFileURL(chemin).href}?immutable=1`), { readOnly: true });
}

/**
 * Écrit l'export : un fichier temporaire à côté, puis un renommage. Lot D-2d (constat R) : si l'écriture ou le renommage
 * lève (disque plein, fichier tenu), le fichier temporaire est effacé, puis l'erreur remonte (executerExport la dit, code 1).
 * Lot D-2e (constat O) : sauf s'il était DÉJÀ là avant cette écriture (EEXIST) : il reste, l'erreur le nomme
 * (`temporaireDejaLa`). Les gestes du disque s'injectent (`fsx`) pour l'essai sans disque. Lot D-2f (constat e-D) :
 * `verifier(tmp)`, s'il est donné, relit et vérifie le temporaire AVANT le renommage (il lève s'il est faux) : un processus
 * tué entre l'écriture et la relecture ne laisse jamais, sous le nom final, un export jamais relu. Un temporaire de cette
 * écriture qui ne s'efface pas est nommé dans l'erreur (`temporaireNonEfface`).
 * Lot D-2g (constat f-F) : les gestes PAR DÉFAUT passent par `fsx.fs` (le module `node:fs`, injectable pour l'essai T204) ;
 * l'écriture par défaut force le temporaire sur le disque (`ecrireEtForcer` : ouvrir en « wx », écrire, fsync, fermer)
 * AVANT la vérification et le renommage. Les gestes injectés (`fsx.ecrireFichier`…) ne changent pas.
 */
export function ecrireParRenommage(sortie, texte, fsx = {}, verifier = null) {
  const { fs: f = fs } = fsx;
  const { creerDossier = (d) => f.mkdirSync(d, { recursive: true }), ecrireFichier = (p, t) => ecrireEtForcer(p, t, f), renommer = (a, b) => f.renameSync(a, b), effacer = (p) => f.rmSync(p, { force: true }), pid = process.pid } = fsx;
  creerDossier(path.dirname(sortie));
  const tmp = `${sortie}.tmp-${pid}`;
  // Lot D-2e (constat O) : le temporaire n'est effacé que si CETTE écriture l'a créé. L'écriture est en « wx » : EEXIST dit
  // qu'un fichier de ce nom était DÉJÀ là (reste d'un lancement tué, même pid) : il n'est pas à cet export, il reste, et
  // l'erreur le nomme. Toute autre erreur (disque plein en cours d'écriture, renommage refusé) : le temporaire a pu être
  // créé par cette écriture, il est effacé (lot D-2d, constat R).
  let deCetteEcriture = true;
  try {
    try {
      ecrireFichier(tmp, texte);
    } catch (error) {
      if (error?.code === 'EEXIST') deCetteEcriture = false;
      throw error;
    }
    // Lot D-2f (constat e-D) : relu et vérifié AVANT de prendre le nom final.
    if (verifier) verifier(tmp);
    renommer(tmp, sortie);
  } catch (error) {
    if (!deCetteEcriture) {
      throw Object.assign(new Error(`${tmp} était déjà là (reste d’un lancement arrêté ?) : il n’est pas à cet export, il n’est pas effacé ; le regarder, puis l’effacer à la main avant de relancer`), { code: 'EEXIST', temporaireDejaLa: tmp, cause: error });
    }
    try {
      effacer(tmp);
    } catch {
      // Le temporaire n'a pas pu être effacé : l'erreur d'origine est celle qui compte ; lot D-2f (constat e-D) : elle le
      // nomme, pour que l'export ne dise pas « effacé » à tort.
      if (error !== null && typeof error === 'object') error.temporaireNonEfface = tmp;
    }
    throw error;
  }
}
/**
 * Lot D-2g (constat f-F) : écrit `texte` dans un fichier NEUF (« wx » : EEXIST s'il est déjà là, comme avant) et le force
 * sur le disque (`fsyncSync`) avant de le fermer : la relecture qui suit, et le renommage, ne portent plus sur un fichier
 * resté dans le cache de Windows (une coupure de courant juste après « Écrit » ne laisse plus un export vide ou tronqué).
 * `f` : le module fs (injectable pour l'essai T204). Une écriture courte est reprise ; une écriture qui n'avance plus lève.
 */
export function ecrireEtForcer(p, t, f = fs) {
  const tampon = Buffer.from(String(t), 'utf8');
  const fd = f.openSync(p, 'wx');
  let force = false;
  try {
    let fait = 0;
    while (fait < tampon.length) {
      const n = f.writeSync(fd, tampon, fait, tampon.length - fait, null);
      if (!(n > 0)) throw new Error(`écriture de ${p} : ${fait} octet(s) sur ${tampon.length}, l'écriture n'avance plus`);
      fait += n;
    }
    f.fsyncSync(fd);
    force = true;
  } finally {
    if (force) f.closeSync(fd);
    else {
      try {
        f.closeSync(fd);
      } catch {
        /* l'erreur d'écriture ou de forçage est celle qui compte : elle remonte */
      }
    }
  }
}
/** L'écrivain PAR DÉFAUT de l'export (lot D-2g, constat f-F : exporté, son module fs injectable pour l'essai T204). */
export const ecrireParDefaut = (sortie, texte, verifier = null, f = fs) => ecrireParRenommage(sortie, texte, { fs: f }, verifier);

/** Les tables d'export lues dans la base ouverte, avec leur sha1 ; et le nombre de marques de D (0 sans la table). */
export function lireTablesPourExport(db) {
  const tables = db.prepare(SQL_TABLES_EXPORT).all().map((t) => ({
    league: t.league,
    season: Number(t.season),
    table_name: t.table_name,
    ord: Number(t.ord),
    fetched_at: t.fetched_at ?? null,
    rows: String(t.rows),
    sha1: sha1(String(t.rows))
  }));
  const marques = db.prepare(SQL_TABLE_DES_MARQUES).get() ? Number(db.prepare(SQL_NOMBRE_DE_MARQUES).get()?.n ?? 0) : 0;
  return { tables, marques };
}

/** Les tables relevées le 01/12 ou après (une date illisible compte aussi : on ne sait pas la placer). */
export function tablesApres30Novembre(tables) {
  return tables.filter((t) => t.fetched_at !== null && !(String(t.fetched_at) < DATE_LIMITE_EXPORT));
}

/**
 * Lot D-2c (constat R) : les tables dont la date de relevé ne commence pas par AAAA-MM-JJT (vide, tout en chiffres, absente,
 * autre forme) : la comparaison de texte avec '2026-12-01' ne dirait rien de vrai sur elles. Jugées AVANT la comparaison.
 */
export function datesIllisibles(tables) {
  return tables.filter((t) => !(typeof t.fetched_at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(t.fetched_at)));
}

/** Lot D-2c (constat P) : lancé en ligne de commande ? Les chemins RÉELS comparés (jonction, lien, nom court). */
export function estLance(argv1, moduleUrl = import.meta.url, reel = cheminReel) {
  if (!argv1) return false;
  return reel(path.resolve(String(argv1))).toLowerCase() === reel(fileURLToPath(moduleUrl)).toLowerCase();
}

/** La relecture du fichier écrit : mêmes tables, sha1 recalculés = notés = lus dans la base. */
export function relectureConforme(texte, tables) {
  let lu;
  try {
    lu = JSON.parse(texte);
  } catch (error) {
    return { ok: false, raison: `fichier illisible : ${error.message}` };
  }
  const t = Array.isArray(lu?.tables) ? lu.tables : null;
  if (!t || t.length !== tables.length) return { ok: false, raison: `${t ? t.length : 0} tables relues pour ${tables.length} écrites` };
  for (let i = 0; i < t.length; i++) {
    const a = t[i];
    const b = tables[i];
    if (sha1(a.rows) !== a.sha1 || a.sha1 !== b.sha1 || cleDeTable(a) !== cleDeTable(b) || a.fetched_at !== b.fetched_at || a.ord !== b.ord) {
      return { ok: false, raison: `table relue différente : ${cleDeTable(b)}` };
    }
  }
  return { ok: true, raison: `${t.length} tables relues, sha1 recalculés = notés` };
}

/**
 * L'export. Tout ce qui touche le disque ou la base s'injecte (les essais sans base passent des faux) :
 * `ouvrir(chemin)` rend une base ouverte ; `taille(p)` la taille d'un fichier ou null ; `existe(p)` ; `ecrire(sortie, texte,
 * verifier)` (lot D-2f : `verifier(tmp)` avant le renommage) ;
 * `relire(sortie)` ; `effacer(sortie)` ; lot D-2d (constat V) : `reel(p)`, le chemin réel (jonctions résolues).
 * Rend { code, refus, lignes, tables }.
 */
export async function executerExport({
  argv = [],
  ouvrir = ouvrirImmuable,
  vraieBase = VRAIE_BASE,
  racineBac = RACINE_BAC,
  racineCoteMaster = RACINE_COTEMASTER,
  taille = tailleDe,
  existe = fs.existsSync,
  ecrire = ecrireParDefaut,
  relire = (p) => fs.readFileSync(p, 'utf8'),
  effacer = (p) => fs.rmSync(p, { force: true }),
  reel = cheminReel,
  maintenant = () => new Date().toISOString(),
  journal = (l) => console.log(l)
} = {}) {
  const lignes = [];
  const dire = (l) => {
    lignes.push(l);
    journal(l);
  };
  const refuser = (refus, raison) => {
    dire(`REFUS ${refus} — ${raison}. Rien n'est écrit.`);
    return { code: 2, refus, lignes, tables: null };
  };
  const o = lireOptionsExport(argv);
  dire(`Export des classements officiels (standings_official) — ${o.pourDeVrai ? 'POUR DE VRAI' : 'à blanc : rien n’est écrit'}.`);
  if (o.inconnues.length) return refuser('export:option-inconnue', `option(s) inconnue(s) : ${o.inconnues.join(', ')}`);

  // 1. La source : une copie du bac, jugée AVANT toute ouverture (jamais la vraie base).
  const v = verifierBaseDuBac(o.base, { racineBac, vraieBase });
  if (!v.ok) return refuser('export:base-refusee', v.raison);
  const base = v.chemin;
  const t = taille(base);
  if (t === null || !(t > 0)) return refuser('export:base-absente', `${base} n'existe pas ou est vide`);
  const tailleWal = taille(`${base}-wal`);
  if (tailleWal !== null && tailleWal > 0) return refuser('export:wal-present', `${base}-wal existe et n'est pas vide (${tailleWal} octets) : l'ouverture « immutable » l'ignorerait`);
  // Lot D-2d (constat R) : un -journal chaud (non vide) : l'ouverture « immutable » ne le rejouerait pas.
  const tailleJournal = taille(`${base}-journal`);
  if (tailleJournal !== null && tailleJournal > 0) return refuser('export:journal-present', `${base}-journal existe et n'est pas vide (${tailleJournal} octets) : l'ouverture « immutable » ne le rejouerait pas`);
  dire(`Base : ${base} (copie du bac à sable, acceptée).`);

  // 2. La sortie : jugée avant toute ouverture elle aussi (lot D-2d, constat V : la vraie base et le chemin réel aussi).
  const sortie = path.resolve(o.sortie ?? path.join(racineCoteMaster, 'sauvegardes', 'standings_official-avant-D.json'));
  const js = jugerSortie(sortie, { racineCoteMaster, existe, vraieBase, reel });
  if (js.refus) return refuser(js.refus, js.raison);
  dire(`Sortie : ${js.raison}.`);

  // 3. La lecture, en lecture seule « immutable ». Lot D-2d (constat R) : l'ouverture et la lecture sous `catch` : une copie
  // illisible (pas une base, table absente, fichier tenu) → refus en code 2, jamais une trace Node ; la copie refermée.
  let lus;
  let db = null;
  try {
    db = await ouvrir(base);
    lus = lireTablesPourExport(db);
  } catch (error) {
    return refuser('export:base-illisible', `${base} : ${String(error?.message ?? error).trim().replace(/\.+$/, '').slice(0, 300)}`);
  } finally {
    try {
      db?.close?.();
    } catch {
      /* déjà fermée : rien de plus à faire */
    }
  }
  const illisibles = datesIllisibles(lus.tables);
  if (illisibles.length) {
    return refuser('export:date-illisible', `${illisibles.length} table(s) dont la date de relevé ne commence pas par AAAA-MM-JJT : ${illisibles.map((x) => `${cleDeTable(x)} (${JSON.stringify(x.fetched_at)})`).join(' ; ')}`);
  }
  const apres = tablesApres30Novembre(lus.tables);
  if (apres.length) {
    return refuser('export:table-apres-30-11', `${apres.length} table(s) relevée(s) le 01/12 ou après : ${apres.map((x) => `${cleDeTable(x)} (${x.fetched_at})`).join(' ; ')}`);
  }
  if (lus.marques > 0) return refuser('export:marques-presentes', `${lus.marques} marque(s) de D dans standings_official_sources : la base n'est plus celle d'avant D`);
  dire(`${lus.tables.length} tables lues ; toutes relevées au plus au 30/11 ; aucune marque de D.`);

  const contenu = {
    outil: 'classements365-export.mjs (lot D-2b)',
    base,
    exporteLe: maintenant(),
    dateLimite: DATE_LIMITE_EXPORT,
    nombre: lus.tables.length,
    tables: lus.tables
  };
  const texte = `${JSON.stringify(contenu, null, 2)}\n`;
  // Lot D-2c (constat Q) : l'heure de l'export entre dans le fichier, son sha1 change à chaque lancement ; le sha1 des
  // TABLES (JSON.stringify des tables, sans l'heure) est le même à blanc et pour de vrai.
  const sha1DesTables = sha1(JSON.stringify(lus.tables));
  if (!o.pourDeVrai) {
    dire(`À blanc : ${lus.tables.length} tables seraient écrites dans ${sortie} (sha1 des tables ${sha1DesTables} ; celui du fichier, qui contient l’heure de l’export, est dit à l’écriture). Relancer avec --pour-de-vrai pour écrire.`);
    return { code: 0, refus: null, lignes, tables: lus.tables };
  }

  // 4. Pour de vrai : écrire, relire, recalculer.
  dire(`Tables : ${lus.tables.length}, sha1 des tables ${sha1DesTables} (le même qu’à blanc).`);
  // Lot D-2d (constat R) : l'écriture sous `catch` : le temporaire est effacé par l'écrivain, rien n'est laissé, code 1.
  // Lot D-2e (constat O) : un temporaire DÉJÀ LÀ (pas à cet export) n'est pas effacé par l'écrivain : la phrase le dit.
  // Lot D-2f (constat e-D) : le temporaire relu et vérifié par relectureConforme AVANT le renommage (`avantLeRenommage`,
  // passé à l'écrivain) : faux ou illisible → jamais renommé, le temporaire effacé (ou nommé s'il ne s'efface pas), code 1.
  const court = (error) => String(error?.message ?? error).trim().replace(/\.+$/, '').slice(0, 300);
  const avantLeRenommage = (tmp) => {
    let r;
    try {
      r = relectureConforme(relire(tmp), lus.tables);
    } catch (error) {
      throw Object.assign(new Error(`${court(error)} : le fichier temporaire n’a pas pu être relu`), { refusExport: 'export:relecture-impossible' });
    }
    if (!r.ok) throw Object.assign(new Error(r.raison), { refusExport: 'export:relecture-differente' });
  };
  try {
    ecrire(sortie, texte, avantLeRenommage);
  } catch (error) {
    const temporaire = typeof error?.temporaireNonEfface === 'string'
      ? `le fichier temporaire n’a pas pu être effacé : l’effacer à la main avant de relancer : ${error.temporaireNonEfface}`
      : 'le fichier temporaire est effacé';
    if (typeof error?.refusExport === 'string') {
      const lien = error.refusExport === 'export:relecture-impossible' ? ' ;' : ' :';
      dire(`ÉCHEC ${error.refusExport} — ${court(error)}${lien} relu AVANT le renommage, rien n’est écrit sous le nom final (${temporaire}).`);
      return { code: 1, refus: error.refusExport, lignes, tables: lus.tables };
    }
    const pasEfface = typeof error?.temporaireDejaLa === 'string';
    dire(`ÉCHEC export:ecriture-impossible — ${court(error)} : rien n'est écrit (${pasEfface ? 'le fichier temporaire déjà là n’est pas effacé' : temporaire}).`);
    return { code: 1, refus: 'export:ecriture-impossible', lignes, tables: lus.tables };
  }
  // Lot D-2e (constat N) : la relecture et son effacement sous `catch` : jamais une trace Node, le fichier écrit effacé ou,
  // s'il ne s'efface pas, NOMMÉ (à effacer à la main : un export resté là ferait refuser le suivant, `export:sortie-existe`).
  const effacerLEcrit = () => {
    try {
      effacer(sortie);
      return 'le fichier écrit est effacé';
    } catch (error) {
      return `le fichier écrit n’a pas pu être effacé (${String(error?.message ?? error).trim().replace(/\.+$/, '').slice(0, 200)}) : l’effacer à la main avant de relancer : ${sortie}`;
    }
  };
  let relu;
  try {
    relu = relectureConforme(relire(sortie), lus.tables);
  } catch (error) {
    dire(`ÉCHEC export:relecture-impossible — ${String(error?.message ?? error).trim().replace(/\.+$/, '').slice(0, 300)} : le fichier écrit n’a pas pu être relu ; ${effacerLEcrit()}.`);
    return { code: 1, refus: 'export:relecture-impossible', lignes, tables: lus.tables };
  }
  if (!relu.ok) {
    dire(`ÉCHEC export:relecture-differente — ${relu.raison} : ${effacerLEcrit()}.`);
    return { code: 1, refus: 'export:relecture-differente', lignes, tables: lus.tables };
  }
  dire(`Écrit : ${sortie} (${lus.tables.length} tables, sha1 du fichier ${sha1(texte)}) ; ${relu.raison}.`);
  return { code: 0, refus: null, lignes, tables: lus.tables };
}

// Lancé en ligne de commande (pas quand un essai l'importe). Lot D-2c (constat P) : chemins réels comparés.
const LANCE = estLance(process.argv[1]);
if (LANCE) {
  const r = await executerExport({ argv: process.argv.slice(2) });
  process.exitCode = r.code;
}
