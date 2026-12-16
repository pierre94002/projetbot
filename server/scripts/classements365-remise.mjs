#!/usr/bin/env node
/**
 * classements365-remise.mjs — la remise des classements officiels d'avant D (lot D-2b, 14/12/2026 ; conception D v2 § 8.2 et
 * § 8.4 niveau 2, additif v3 A4 et A5, réponse 5 de la 4e série). Second outil de retour : il remet les tables de l'export
 * (classements365-export.mjs) et efface les marques de D.
 *
 *   JUGER LES CHEMINS SEULS (aucune base ouverte, aucun port sondé ; à lancer AVANT la séance sur les vrais chemins) :
 *     node server/scripts/classements365-remise.mjs --chemins --base <base> --copie <dossier> --export <fichier .json>
 *   À BLANC (par défaut : rien n'est écrit, il dit le plan) — sur une COPIE du bac (la vraie base ne s'ouvre jamais à blanc) :
 *     node server/scripts/classements365-remise.mjs --base <copie du bac> --export <fichier .json>
 *   POUR DE VRAI (sur la décision de Pierre, serveur ARRÊTÉ, trio copié et vérifié juste avant) :
 *     node server/scripts/classements365-remise.mjs --base <vraie base> --copie <dossier du trio> --export <fichier> --pour-de-vrai
 *
 * Contrôles, dans l'ordre (A5) ; le premier refus rend le code 2, rien n'est ouvert pour écrire :
 *  1. les chemins (règles de --chemins) : `remise:chemin-refuse` ;
 *  2. D branchée (`CLASSEMENTS_365_EN_SERVICE` vrai, lue dans le module pur sans charger l'étape ni la base) :
 *     `remise:d-branchee` POUR DE VRAI ; à blanc, un avertissement seulement (écart dit au rapport D-2b : à la séance, la
 *     remise à blanc de l'étape 5 bis tourne depuis le dépôt où D est déjà branchée ; à blanc n'écrit rien) ;
 *  3. la vraie base sans --pour-de-vrai : `remise:vraie-base-a-blanc` (elle ne s'ouvre jamais à blanc) ;
 *  4. les ports 4000 et 5173, sur 127.0.0.1 et ::1, TOUJOURS sondés : l'un répond → `remise:serveur-ouvert` ; aucun
 *     programme n'est arrêté (modèle : serveurFerme de scripts/sources365/retirer-365.mjs) ; lot D-2e (constat K) : pour
 *     de vrai, ils sont RE-SONDÉS juste avant l'ouverture en écriture (la comparaison du contrôle 5 peut durer plusieurs
 *     minutes : un CôteMaster relancé pendant ce temps est vu là) : l'un répond → `remise:serveur-ouvert`, code 2, rien
 *     n'est ouvert en écriture ;
 *  5. la vraie base : --copie <dossier> exigée, le trio copié juste avant (mêmes noms) ; relue en lecture seule, la copie doit
 *     avoir les mêmes tables (sha1 de `rows`, `fetched_at`, `ord`) et les mêmes marques que la base : sinon
 *     `remise:copie-absente` ou `remise:copie-differente` ; lot D-2c (constat O) : une copie qui EST la base (même chemin
 *     réel, ou même fichier : lien physique, jonction) → `remise:copie-est-la-base`, avant toute lecture ; un `-wal` de la
 *     base non vide dont celui de la copie manque ou n'a pas la même taille → `remise:copie-incomplete` ; lot D-2d (constat
 *     Q) : la copie a un `-wal` non vide que la base n'a pas → `remise:copie-differente` ; puis le sha1 du `.db` de la copie
 *     (et de son `-wal` quand celui de la base n'est pas vide) comparé à celui de la base, octet pour octet (une même taille
 *     ne prouve pas un même contenu) → `remise:copie-differente` ; une ligne dit le temps du calcul ; lot D-2e (constat
 *     K) : AVANT le calcul, une ligne dit la taille à lire (Mio), la durée estimée, et « ne rien fermer, ne pas relancer
 *     CôteMaster pendant ce temps » ;
 *  6. l'export : chaque sha1 de `rows` recalculé = noté, sinon `remise:export-illisible` ;
 *  7. le plan (A4), puis UNE transaction (`BEGIN IMMEDIATE`) : les `UPDATE` (une ligne chacun), les `DELETE`,
 *     `DELETE FROM standings_official_sources` ; puis le CONTRÔLE FINAL sur la base relue, contre l'EXPORT (jamais contre le
 *     plan) : mêmes tables, mêmes sha1, `fetched_at`, `ord`, 0 marque. Sinon `ROLLBACK`, code 1.
 * Le plan (A4) : « marque valide » = marque.fetched_at = table.fetched_at ; chaque table tombe dans un cas :
 *  1. identique à l'export (sha1, fetched_at, ord) : rien ;
 *  2. écrite ou redatée par D (marque valide « 365scores ») : rows, fetched_at, ord de l'export ;
 *  3. seulement déplacée (marque valide, toute source ; rows et fetched_at = export ; ord autre) : ord de l'export ;
 *  4. neuve (absente de l'export, marque valide « 365scores ») : DELETE ;
 *  5. sinon refus, rien d'écrit : `remise:table-changee` (dans l'export), `remise:table-inconnue` (hors de l'export),
 *     `remise:table-disparue` (dans l'export, absente de la base).
 * Ouverture : à blanc, lecture seule SANS « immutable » (le -wal de la copie est lu) ; pour de vrai, écriture. Lot D-2c
 * (constat N) : une ouverture, une première lecture ou le `BEGIN IMMEDIATE` qui lève → refus en code 2 :
 * `remise:base-occupee` (verrou : un autre programme tient la base) ou `remise:base-illisible` (toute autre erreur). Lot
 * D-2d (constat S) : de même la lecture faite APRÈS le `BEGIN IMMEDIATE` et AVANT toute écriture (ROLLBACK, code 2) ; un
 * verrou se reconnaît aussi à son code étendu (`errcode & 0xff` : 5 SQLITE_BUSY, 6 SQLITE_LOCKED).
 * Lot D-2c (constat P) : « lancé en ligne de commande » compare les chemins RÉELS (jonction, lien, nom court).
 * Lot D-2e (constat M) : une remise POUR DE VRAI de la vraie base refusée ou annulée APRÈS son ouverture en écriture
 * (BEGIN IMMEDIATE refusé, lecture sous le verrou, plan, contrôle final, erreur) laisse les tables telles quelles, mais la
 * base, refermée, a pu changer À L'OCTET sans changer de contenu (SQLite reverse son -wal dans le .db à la fermeture) :
 * la copie du trio ne lui est plus égale octet pour octet (contrôle 5). RECOPIER LE TRIO AVANT DE RELANCER : chacun de
 * ces refus le dit. Lot D-2e (constat P) : la fermeture finale de la base est gardée (une erreur à la fermeture ne
 * remplace jamais le résultat déjà rendu).
 * Lot D-2f (constat e-C) : une TROISIÈME sonde des ports APRÈS le COMMIT ; si un port répond, « Fait » le dit
 * (« CôteMaster a démarré pendant la remise : le fermer et le relancer ») ; une sonde qui lève, aussi (jamais un ÉCHEC
 * après le COMMIT). Lot D-2f (constat e-B) : la durée de la comparaison est dite « environ N minutes, parfois plus sur un
 * disque chargé » (une estimation, plus « au plus »).
 * Lot D-2g (constat f-D) : juste après le COMMIT, AVANT la troisième sonde (jusqu'à 3,2 s), la ligne « Écritures validées
 * (COMMIT) ; dernière vérification des ports… » : une fenêtre fermée pendant la sonde laisse lire que la remise est faite.
 * Lot D-2g (constat f-E) : après un COMMIT réussi, ce qui lève ensuite (le journal, la ligne « Fait ») ne dit jamais
 * « ROLLBACK : rien n'est changé » ni ne rend le code 1 : code 0, « COMMIT fait ; la suite a levé : … ».
 * Codes de sortie : 0 fait, ou rien à faire, ou à blanc sans refus (et, lot D-2g, un COMMIT fait dont la suite a levé) ;
 * 1 une fois les écritures commencées, AVANT le COMMIT : contrôle final rouge (`remise:controle-rouge`) ou erreur pendant
 * les écritures ou la relecture finale (`remise:erreur`), toujours avec ROLLBACK (rien n'est changé) ; 2 refus, dont toute
 * base occupée ou illisible AVANT la première écriture (lot D-2d, S).
 */
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { RACINE_BAC, VRAIE_BASE, verifierBaseDuBac, estDans, cheminReel } from '../src/config/bacASable.js';
import { CLASSEMENTS_365_EN_SERVICE } from '../src/data/sources365/classements365.js';

/** %USERPROFILE%\CoteMaster : la copie et l'export vivent dessous (hors OneDrive). */
export const RACINE_COTEMASTER = path.join(os.homedir(), 'CoteMaster');
/** Le serveur de CôteMaster (4000) et son écran de développement (5173). */
export const PORTS_COTEMASTER = Object.freeze([4000, 5173]);
export const HOTES_LOCAUX = Object.freeze(['127.0.0.1', '::1']);
export const SQL_TABLES_REMISE = 'SELECT league, season, table_name, ord, fetched_at, rows FROM standings_official ORDER BY league, season, ord, table_name';
const SQL_TABLE_DES_MARQUES = "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'standings_official_sources'";
const SQL_MARQUES = 'SELECT league, season, table_name, source, fetched_at FROM standings_official_sources ORDER BY league, season, table_name';
const SQL_REMETTRE = 'UPDATE standings_official SET rows = ?, fetched_at = ?, ord = ? WHERE league = ? AND season = ? AND table_name = ?';
const SQL_DEPLACER = 'UPDATE standings_official SET ord = ? WHERE league = ? AND season = ? AND table_name = ?';
const SQL_EFFACER = 'DELETE FROM standings_official WHERE league = ? AND season = ? AND table_name = ?';
const SQL_EFFACER_MARQUES = 'DELETE FROM standings_official_sources';

export const sha1 = (texte) => crypto.createHash('sha1').update(String(texte), 'utf8').digest('hex');
const abs = (p) => path.resolve(String(p));
const memeChemin = (a, b) => abs(a).toLowerCase() === abs(b).toLowerCase();
const sousOneDrive = (p) => /onedrive/i.test(abs(p));
export const cleDeTable = (t) => `${t.league} | ${Number(t.season)} | ${t.table_name}`;
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

// ---------------------------------------------------------------------------------------------------------------------
// Les chemins (contrôle 1 et mode --chemins) : jugés sur le texte seul, sans rien ouvrir.
// ---------------------------------------------------------------------------------------------------------------------
/** Les options de la ligne de commande ; une option inconnue est gardée pour être refusée. */
export function lireOptionsRemise(argv = []) {
  const o = { base: null, copie: null, export: null, pourDeVrai: false, chemins: false, inconnues: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--pour-de-vrai') o.pourDeVrai = true;
    else if (a === '--chemins') o.chemins = true;
    else if (a === '--base' || a === '--copie' || a === '--export') {
      const v = argv[i + 1];
      if (v === undefined || String(v).startsWith('--')) o.inconnues.push(`${a} sans valeur`);
      else o[a.slice(2)] = v;
      i++;
    } else o.inconnues.push(a);
  }
  return o;
}

/**
 * Deux chemins, le même fichier sur le disque ? Même texte (casse ignorée), même chemin réel (jonction, lien), ou même
 * fichier (ino/dev : lien physique). Lot D-2c (constat O) : sorti d'estLaVraieBase pour juger aussi la copie du trio.
 */
export function memeFichierSurDisque(a, b) {
  if (!a || !b) return false;
  if (memeChemin(a, b)) return true;
  if (memeChemin(cheminReel(abs(a)), cheminReel(abs(b)))) return true;
  try {
    const x = fs.statSync(abs(a), { bigint: true });
    const y = fs.statSync(abs(b), { bigint: true });
    return x.ino !== 0n && x.ino === y.ino && x.dev === y.dev;
  } catch {
    return false;
  }
}

/** La vraie base de l'appli, même sous un autre nom (casse, jonction, lien physique) ? */
export function estLaVraieBase(chemin, vraieBase = VRAIE_BASE) {
  if (!chemin) return false;
  return memeFichierSurDisque(chemin, vraieBase);
}

/** Lot D-2c (constat O) : la taille d'un fichier, ou null s'il n'existe pas (le -wal de la base et celui de la copie). */
export function tailleDuFichier(p) {
  try {
    const s = fs.statSync(p);
    return s.isFile() ? s.size : null;
  } catch {
    return null;
  }
}

/** Lot D-2c (constat P) : lancé en ligne de commande ? Les chemins RÉELS comparés (jonction, lien, nom court). */
export function estLance(argv1, moduleUrl = import.meta.url, reel = cheminReel) {
  if (!argv1) return false;
  return reel(path.resolve(String(argv1))).toLowerCase() === reel(fileURLToPath(moduleUrl)).toLowerCase();
}

/**
 * Lot D-2c (constat N) : une erreur de verrou (SQLITE_BUSY 5, SQLITE_LOCKED 6, ou son message). Lot D-2d (constat S) : le
 * code ÉTENDU aussi (`errcode & 0xff` : 517 SQLITE_BUSY_SNAPSHOT, 261 SQLITE_BUSY_RECOVERY, 262 SQLITE_LOCKED_SHAREDCACHE…).
 */
export function estUneBaseOccupee(error) {
  const code = Number(error?.errcode);
  return (Number.isInteger(code) && [5, 6].includes(code & 0xff)) || /database is locked|database is busy|database table is locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(String(error?.message ?? error));
}

/**
 * Lot D-2d (constat Q) : le sha1 d'un fichier, lu par morceaux (la base fait plusieurs Gio : jamais en entier en mémoire),
 * et le nombre d'octets lus. Lève si le fichier ne se lit pas (la remise le dit en refus).
 */
export function sha1DuFichier(p, { morceau = 8 * 1024 * 1024 } = {}) {
  const h = crypto.createHash('sha1');
  const fd = fs.openSync(p, 'r');
  let octets = 0;
  try {
    const tampon = Buffer.allocUnsafe(morceau);
    for (;;) {
      const n = fs.readSync(fd, tampon, 0, morceau, null);
      if (n <= 0) break;
      h.update(n === morceau ? tampon : tampon.subarray(0, n));
      octets += n;
    }
  } finally {
    fs.closeSync(fd);
  }
  return { sha1: h.digest('hex'), octets };
}

/**
 * Lot D-2e (constat K) : la durée annoncée AVANT la comparaison octet pour octet (une base de plusieurs Gio se lit en une
 * minute ou plus, fenêtre silencieuse) : estimée au débit d'un disque lent (DEBIT_ESTIME_MIO_S : le plus souvent moins),
 * arrondie à la minute au-dessus ; « moins d'une minute » en dessous. Lot D-2f (constat e-B) : une estimation, pas une
 * borne : « au plus » ôté, « parfois plus sur un disque chargé » (un disque lent ou occupé lit moins vite, sans un mot).
 */
export const DEBIT_ESTIME_MIO_S = 50;
export function dureeEstimee(octets, debitMioS = DEBIT_ESTIME_MIO_S) {
  const secondes = (Number(octets) || 0) / 1048576 / debitMioS;
  if (!(secondes >= 60)) return 'moins d’une minute';
  return `environ ${pluriel(Math.ceil(secondes / 60), 'minute', 'minutes')}, parfois plus sur un disque chargé`;
}

/**
 * Lot D-2e (constat M) : dit à toute sortie d'une remise pour de vrai de la VRAIE base après son ouverture en écriture
 * réussie (refus ou ÉCHEC) : la base refermée a pu changer à l'octet, la copie du trio n'est plus bonne.
 */
export const RECOPIER_LE_TRIO = ' Recopier le trio avant de relancer : la base, ouverte en écriture puis refermée, a pu changer à l’octet (SQLite reverse son -wal dans le .db à la fermeture) sans changer de contenu.';

/**
 * Les règles de --chemins (A5) : « onedrive » dans le chemin, casse ignorée → refusé ; base : la vraie, ou une base du bac
 * qui passe verifierBaseDuBac ; copie : un dossier sous %USERPROFILE%\CoteMaster, autre que celui de la vraie base ;
 * export : un fichier sous %USERPROFILE%\CoteMaster. Une copie non donnée n'est pas jugée (la vraie base l'exige au
 * contrôle 5). Le chemin du script n'est JAMAIS jugé (il vit sous OneDrive, au dépôt).
 * @returns {{ base: { accepte: boolean, raison: string, vraie: boolean }, copie: { accepte: boolean|null, raison: string },
 *            export: { accepte: boolean, raison: string } }}
 */
export function jugerChemins({ base, copie, export: exp }, { vraieBase = VRAIE_BASE, racineBac = RACINE_BAC, racineCoteMaster = RACINE_COTEMASTER } = {}) {
  const j = {};
  if (!base) j.base = { accepte: false, vraie: false, raison: 'absente : --base <base> est exigée' };
  else if (sousOneDrive(base)) j.base = { accepte: false, vraie: false, raison: `sous OneDrive : ${abs(base)}` };
  else if (estLaVraieBase(base, vraieBase)) j.base = { accepte: true, vraie: true, raison: `la vraie base de l'appli : ${abs(base)}` };
  else {
    const v = verifierBaseDuBac(base, { racineBac, vraieBase });
    j.base = v.ok ? { accepte: true, vraie: false, raison: `une base du bac à sable : ${v.chemin}` } : { accepte: false, vraie: false, raison: v.raison };
  }
  if (!copie) j.copie = { accepte: null, raison: 'pas donnée (rien à juger ; la vraie base l’exige au contrôle 5)' };
  else if (sousOneDrive(copie)) j.copie = { accepte: false, raison: `sous OneDrive : ${abs(copie)}` };
  else if (!estDans(copie, racineCoteMaster)) j.copie = { accepte: false, raison: `${abs(copie)} n'est pas un dossier sous ${racineCoteMaster}` };
  else if (memeChemin(copie, path.dirname(abs(vraieBase)))) j.copie = { accepte: false, raison: `${abs(copie)} est le dossier de la vraie base` };
  else j.copie = { accepte: true, raison: `dossier sous ${racineCoteMaster}, hors OneDrive : ${abs(copie)}` };
  if (!exp) j.export = { accepte: false, raison: 'absent : --export <fichier> est exigé' };
  else if (sousOneDrive(exp)) j.export = { accepte: false, raison: `sous OneDrive : ${abs(exp)}` };
  else if (!estDans(exp, racineCoteMaster)) j.export = { accepte: false, raison: `${abs(exp)} n'est pas un fichier sous ${racineCoteMaster}` };
  else j.export = { accepte: true, raison: `fichier sous ${racineCoteMaster}, hors OneDrive : ${abs(exp)}` };
  return j;
}

const ligneDeChemin = (nom, x) => `--${nom} : ${x.accepte === true ? 'accepté' : x.accepte === false ? 'refusé' : 'non jugé'} (${x.raison})`;

// ---------------------------------------------------------------------------------------------------------------------
// Les ports (contrôle 4) — modèle : serveurFerme de scripts/sources365/retirer-365.mjs (lot T, 03/12).
// ---------------------------------------------------------------------------------------------------------------------
/** Une connexion TCP locale : « repond », « ferme » (refusée), « silence » (délai), ou « erreur CODE ». */
export function sonderPort(port, hote, delaiMs = 800) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: hote });
    let fini = false;
    const fin = (etat) => {
      if (fini) return;
      fini = true;
      s.destroy();
      resolve(etat);
    };
    s.setTimeout(delaiMs, () => fin('silence'));
    s.once('connect', () => fin('repond'));
    s.once('error', (e) => fin(e?.code === 'ECONNREFUSED' ? 'ferme' : `erreur ${e?.code ?? e?.message}`));
  });
}

/** Les deux ports, sur les deux adresses locales. Tout ce qui n'est pas « fermé » (ou une adresse inconnue du PC) refuse. */
export async function serveurFerme({ sonder = sonderPort, ports = PORTS_COTEMASTER, hotes = HOTES_LOCAUX } = {}) {
  const etats = [];
  for (const port of ports) for (const h of hotes) etats.push([port, h, await sonder(port, h)]);
  const ouverts = etats.filter(([, , e]) => e !== 'ferme' && !/^erreur (EADDRNOTAVAIL|EAFNOSUPPORT|ENETUNREACH|EHOSTUNREACH)/.test(e));
  const ou = (p, h) => `${h.includes(':') ? `[${h}]` : h}:${p}`;
  return { ferme: ouverts.length === 0, etats, raison: ouverts.map(([p, h, e]) => `${ou(p, h)} ${e}`).join(', ') };
}

// ---------------------------------------------------------------------------------------------------------------------
// La base, l'export, le plan (A4), le contrôle final.
// ---------------------------------------------------------------------------------------------------------------------
/** Les tables (avec le sha1 de rows) et les marques d'une base ouverte. */
export function lireEtat(db) {
  const tables = db.prepare(SQL_TABLES_REMISE).all().map((t) => ({
    league: t.league,
    season: Number(t.season),
    table_name: t.table_name,
    ord: Number(t.ord),
    fetched_at: t.fetched_at,
    sha1: sha1(String(t.rows))
  }));
  const tableDesMarques = Boolean(db.prepare(SQL_TABLE_DES_MARQUES).get());
  const marques = tableDesMarques
    ? db.prepare(SQL_MARQUES).all().map((m) => ({ league: m.league, season: Number(m.season), table_name: m.table_name, source: m.source, fetched_at: m.fetched_at }))
    : [];
  return { tables, tableDesMarques, marques };
}

/**
 * Ce qui diffère entre deux états (la base et sa copie ; ou l'export et la base relue) : tables (sha1, fetched_at, ord) et
 * marques (source, fetched_at). `nomB` nomme le second état dans les phrases.
 */
export function differencesEntreEtats(a, b, { nomB = 'la copie' } = {}) {
  const d = [];
  const comparer = (quoi, xs, ys, champs) => {
    const my = new Map(ys.map((y) => [cleDeTable(y), y]));
    const vues = new Set();
    for (const x of xs) {
      const k = cleDeTable(x);
      vues.add(k);
      const y = my.get(k);
      if (!y) d.push(`${quoi} ${k} : absente de ${nomB}`);
      else if (champs.some((c) => x[c] !== y[c])) d.push(`${quoi} ${k} : ${champs.filter((c) => x[c] !== y[c]).join(', ')} différents`);
    }
    for (const y of ys) if (!vues.has(cleDeTable(y))) d.push(`${quoi} ${cleDeTable(y)} : seulement dans ${nomB}`);
  };
  comparer('table', a.tables, b.tables, ['sha1', 'fetched_at', 'ord']);
  comparer('marque', a.marques, b.marques, ['source', 'fetched_at']);
  return d;
}

/** L'export relu : chaque sha1 de rows recalculé = noté ; des tables complètes, sans doublon. */
export function lireLExport(texte) {
  let e;
  try {
    e = JSON.parse(texte);
  } catch (error) {
    return { ok: false, raison: `JSON illisible : ${error.message}` };
  }
  const tables = Array.isArray(e?.tables) ? e.tables : null;
  if (!tables) return { ok: false, raison: 'pas de liste « tables »' };
  if (e.nombre !== undefined && Number(e.nombre) !== tables.length) return { ok: false, raison: `${tables.length} tables pour ${e.nombre} annoncées` };
  const fausses = [];
  const cles = new Set();
  for (const t of tables) {
    const complete = t && typeof t.league === 'string' && typeof t.table_name === 'string' && Number.isFinite(Number(t.season)) && Number.isFinite(Number(t.ord)) && typeof t.fetched_at === 'string' && typeof t.rows === 'string';
    if (!complete) fausses.push('une table incomplète');
    else if (sha1(t.rows) !== t.sha1) fausses.push(`${cleDeTable(t)} : sha1 recalculé ≠ noté`);
    else if (cles.has(cleDeTable(t))) fausses.push(`${cleDeTable(t)} : en double`);
    else cles.add(cleDeTable(t));
  }
  if (fausses.length) return { ok: false, raison: fausses.join(' ; ') };
  return {
    ok: true,
    tables: tables.map((t) => ({ league: t.league, season: Number(t.season), table_name: t.table_name, ord: Number(t.ord), fetched_at: t.fetched_at, rows: t.rows, sha1: t.sha1 }))
  };
}

/**
 * Le plan (A4), pur : { rien, actions: [{ quoi: 'remettre'|'deplacer'|'effacer', table, … }], refus: [{ code, table }],
 * marques }. Les refus nomment chaque table.
 */
export function planDeLaRemise({ tables = [], marques = [], exportees = [] }) {
  const parCle = new Map(tables.map((t) => [cleDeTable(t), t]));
  const marqueDe = new Map(marques.map((m) => [cleDeTable(m), m]));
  const valide = (t) => {
    const m = marqueDe.get(cleDeTable(t));
    return m && m.fetched_at === t.fetched_at ? m : null;
  };
  const vues = new Set();
  const actions = [];
  const refus = [];
  let rien = 0;
  for (const e of exportees) {
    const k = cleDeTable(e);
    vues.add(k);
    const t = parCle.get(k);
    if (!t) {
      refus.push({ code: 'remise:table-disparue', table: k });
      continue;
    }
    const memesRows = t.sha1 === e.sha1;
    const memeDate = t.fetched_at === e.fetched_at;
    const memeOrd = t.ord === e.ord;
    if (memesRows && memeDate && memeOrd) {
      rien++; // cas 1
      continue;
    }
    const m = valide(t);
    if (m && m.source === '365scores') actions.push({ quoi: 'remettre', table: k, cle: e, rows: e.rows, fetched_at: e.fetched_at, ord: e.ord }); // cas 2
    else if (m && memesRows && memeDate) actions.push({ quoi: 'deplacer', table: k, cle: e, ord: e.ord }); // cas 3
    else refus.push({ code: 'remise:table-changee', table: k }); // cas 5
  }
  for (const t of tables) {
    const k = cleDeTable(t);
    if (vues.has(k)) continue;
    const m = valide(t);
    if (m && m.source === '365scores') actions.push({ quoi: 'effacer', table: k, cle: t }); // cas 4
    else refus.push({ code: 'remise:table-inconnue', table: k }); // cas 5
  }
  return { rien, actions, refus, marques: marques.length };
}

/** Le contrôle final : la base relue contre l'EXPORT (jamais contre le plan) : mêmes tables, sha1, fetched_at, ord ; 0 marque. */
export function controleFinal(etat, exportees) {
  const d = differencesEntreEtats({ tables: exportees, marques: [] }, { tables: etat.tables, marques: [] }, { nomB: 'la base relue' });
  if (etat.marques.length) d.push(`${pluriel(etat.marques.length, 'marque restée', 'marques restées')}`);
  return { ok: d.length === 0, differences: d };
}

/** Le plan en mots, et le nombre de tables à remettre (« 0 table à remettre » : la remise n'a rien à faire). */
export function resumeDuPlan(plan) {
  const n = (q) => plan.actions.filter((a) => a.quoi === q).length;
  const total = plan.actions.length;
  return {
    total,
    lignes: [
      `${pluriel(plan.rien, 'table identique', 'tables identiques')} à l'export (rien à faire)`,
      `${pluriel(n('remettre'), 'table écrite ou redatée', 'tables écrites ou redatées')} par D, à remettre`,
      `${pluriel(n('deplacer'), 'table seulement déplacée', 'tables seulement déplacées')}, ordre à remettre`,
      `${pluriel(n('effacer'), 'table neuve', 'tables neuves')} de D, à effacer`,
      `${pluriel(plan.marques, 'marque', 'marques')} de D à effacer`,
      `${pluriel(total, 'table', 'tables')} à remettre`
    ]
  };
}

/** Lecture seule SANS « immutable » : le -wal de la copie est lu. Chargée seulement ici. */
async function ouvrirLectureParDefaut(chemin) {
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(chemin, { readOnly: true });
}

/** Écriture (le fichier existe : vérifié avant ; il n'est jamais créé ici). */
async function ouvrirEcritureParDefaut(chemin) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(chemin);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
  } catch (error) {
    db.close(); // lot D-2c : refermée avant le refus (remise:base-illisible ou remise:base-occupee)
    throw error;
  }
  return db;
}
// Lot D-2c (constat R) : les ouvertures par défaut, pour les essais sur base jetable (busy_timeout lu dans la base ouverte).
export { ouvrirLectureParDefaut, ouvrirEcritureParDefaut };

/** Applique le plan dans la transaction ouverte : chaque UPDATE et chaque DELETE touche UNE ligne, sinon il lève. */
function appliquer(db, plan, tableDesMarques) {
  const une = (r, a) => {
    if (Number(r?.changes) !== 1) throw new Error(`${a.quoi} ${a.table} : ${Number(r?.changes)} ligne(s) touchée(s) au lieu d'une`);
  };
  for (const a of plan.actions) {
    const { league, season, table_name: nom } = a.cle;
    if (a.quoi === 'remettre') une(db.prepare(SQL_REMETTRE).run(a.rows, a.fetched_at, a.ord, league, season, nom), a);
    else if (a.quoi === 'deplacer') une(db.prepare(SQL_DEPLACER).run(a.ord, league, season, nom), a);
    else if (a.quoi === 'effacer') une(db.prepare(SQL_EFFACER).run(league, season, nom), a);
  }
  if (tableDesMarques) db.prepare(SQL_EFFACER_MARQUES).run();
}

/**
 * La remise. Tout ce qui touche le disque, la base ou le réseau local s'injecte (les essais sans base passent des faux) :
 * `sonder(port, hote)`, `existe(p)`, `ouvrirLecture(chemin)`, `ouvrirEcriture(chemin)`, `lireExport(p)` ; `enService` (la
 * constante de D) ; `vraieBase` ; `retoucherPlan` (essais seulement : la faute injectée de T93). Lot D-2c (constat O) :
 * `taille(p)` (la taille d'un -wal, ou null) et `memeFichier(a, b)` (la copie est-elle la base ?). Lot D-2d (constat Q) :
 * `sha1Fichier(p)` ({ sha1, octets } d'un fichier) et `horloge()` (millisecondes, pour dire le temps du calcul). Rend
 * { code, refus, lignes, plan }.
 */
export async function executerRemise({
  argv = [],
  script = fileURLToPath(import.meta.url),
  enService = CLASSEMENTS_365_EN_SERVICE,
  vraieBase = VRAIE_BASE,
  racineBac = RACINE_BAC,
  racineCoteMaster = RACINE_COTEMASTER,
  sonder = sonderPort,
  existe = fs.existsSync,
  ouvrirLecture = ouvrirLectureParDefaut,
  ouvrirEcriture = ouvrirEcritureParDefaut,
  lireExport = (p) => fs.readFileSync(p, 'utf8'),
  taille = tailleDuFichier,
  memeFichier = memeFichierSurDisque,
  sha1Fichier = sha1DuFichier,
  horloge = () => Date.now(),
  retoucherPlan = (plan) => plan,
  journal = (l) => console.log(l)
} = {}) {
  const lignes = [];
  const dire = (l) => {
    lignes.push(l);
    journal(l);
  };
  // Lot D-2e (constat M) : `apres` (RECOPIER_LE_TRIO ou rien) suit « Rien n'est écrit. ».
  const refuser = (refus, raison, plan = null, apres = '') => {
    dire(`REFUS ${refus} — ${raison}. Rien n'est écrit.${apres}`);
    return { code: 2, refus, lignes, plan };
  };
  // Lot D-2c (constat N) : une base qui ne s'ouvre pas, ne se lit pas ou ne se verrouille pas → un refus clair, en code 2,
  // jamais une trace Node. Lot D-2d (constat S) : le code 1 reste à ce qui lève une fois les écritures commencées (contrôle
  // final rouge, ou erreur pendant les écritures ou la relecture finale) ; une ouverture, une lecture (sha1 du trio compris)
  // ou un verrou qui lève AVANT la première écriture passe par ici : refus en code 2.
  const refuserLaBase = (error, ou, apres = '') => {
    const occupee = estUneBaseOccupee(error);
    const message = String(error?.message ?? error).trim().replace(/\.+$/, '');
    return refuser(occupee ? 'remise:base-occupee' : 'remise:base-illisible', `${ou} : ${message}${occupee ? ' (un autre programme tient la base : arrêter CôteMaster et tout processus node qui la tient, puis relancer)' : ''}`, null, apres);
  };
  // La lecture seule d'une base : { etat } ou { erreur } (l'ouverture et la première lecture sous le même `catch`).
  const lireLaBase = async (chemin) => {
    let db = null;
    try {
      db = await ouvrirLecture(chemin);
      return { etat: lireEtat(db) };
    } catch (error) {
      return { erreur: error };
    } finally {
      try {
        db?.close?.();
      } catch {
        /* déjà fermée : rien de plus à faire */
      }
    }
  };
  const o = lireOptionsRemise(argv);
  dire(`Remise des classements officiels d'avant D — ${o.chemins ? 'les chemins seuls (rien n’est ouvert)' : o.pourDeVrai ? 'POUR DE VRAI' : 'à blanc : rien n’est écrit'}.`);
  dire(`Chemin du script : jamais jugé (${script}).`);
  if (o.inconnues.length) return refuser('remise:option-inconnue', `option(s) inconnue(s) : ${o.inconnues.join(', ')}`);

  // 1. Les chemins, jugés sur leur texte seul.
  const j = jugerChemins(o, { vraieBase, racineBac, racineCoteMaster });
  if (o.chemins) {
    for (const nom of ['base', 'copie', 'export']) dire(ligneDeChemin(nom, j[nom]));
    const refuses = ['base', 'copie', 'export'].filter((nom) => j[nom].accepte === false);
    dire(refuses.length ? `Chemins refusés : ${refuses.map((n) => `--${n}`).join(', ')}.` : 'Tous les chemins donnés sont acceptés.');
    return { code: refuses.length ? 2 : 0, refus: refuses.length ? 'remise:chemin-refuse' : null, lignes, plan: null };
  }
  const refuses = ['base', 'copie', 'export'].filter((nom) => j[nom].accepte === false);
  if (refuses.length) return refuser('remise:chemin-refuse', refuses.map((nom) => ligneDeChemin(nom, j[nom])).join(' ; '));
  const base = abs(o.base);
  const vraie = j.base.vraie;
  dire(`Base : ${j.base.raison}.`);

  // 2. D branchée.
  if (enService) {
    if (o.pourDeVrai) return refuser('remise:d-branchee', 'CLASSEMENTS_365_EN_SERVICE est vrai : débrancher D d’abord (niveau 1), puis une passe, puis la remise (A14)');
    dire('Attention : D est branchée (CLASSEMENTS_365_EN_SERVICE vrai) : à blanc seulement ; pour de vrai, la remise refusera (remise:d-branchee).');
  }

  // 3. La vraie base ne s'ouvre jamais à blanc.
  if (vraie && !o.pourDeVrai) return refuser('remise:vraie-base-a-blanc', 'la vraie base ne s’ouvre jamais à blanc : la remise à blanc se fait sur une copie du trio, dans le bac');

  // 4. Le serveur : les deux ports, sur les deux adresses, toujours sondés.
  const s = await serveurFerme({ sonder });
  if (!s.ferme) return refuser('remise:serveur-ouvert', `quelque chose répond (${s.raison}) : arrêter CôteMaster d’abord ; ce script n’arrête aucun programme`);
  dire(`Ports ${PORTS_COTEMASTER.join(' et ')} sondés sur ${HOTES_LOCAUX.join(' et ')} : fermés.`);
  if (!existe(base)) return refuser('remise:base-absente', `${base} n'existe pas`);

  // 5. La vraie base : la copie du trio, faite juste avant, doit lui être égale.
  if (vraie) {
    if (!o.copie) return refuser('remise:copie-absente', '--copie <dossier> est exigée pour la vraie base : le trio base, -wal, -shm copié juste avant, mêmes noms');
    const copieBase = path.join(abs(o.copie), path.basename(base));
    if (!existe(copieBase)) return refuser('remise:copie-absente', `${copieBase} n'existe pas : copier le trio (mêmes noms) juste avant`);
    // Lot D-2c (constat O) : la copie n'est pas la base elle-même (même chemin réel, ou même fichier : lien, jonction).
    if (memeFichier(copieBase, base)) return refuser('remise:copie-est-la-base', `${copieBase} est la base elle-même (même chemin réel ou même fichier) : copier le trio dans un autre dossier`);
    // … et le trio est entier : un -wal de la base non vide doit avoir sa copie, de la même taille.
    const walBase = taille(`${base}-wal`);
    const walCopie = taille(`${copieBase}-wal`);
    const walBasePlein = walBase !== null && walBase > 0;
    if (walBasePlein && walCopie !== walBase) {
      return refuser('remise:copie-incomplete', `le -wal de la base fait ${walBase} octets, celui de la copie ${walCopie === null ? 'manque' : `fait ${walCopie} octets`} : copier le trio (base, -wal, -shm) juste avant, serveur arrêté`);
    }
    // Lot D-2d (constat Q) : une copie qui a un -wal non vide que la base n'a pas (une vieille copie, ou une autre base).
    if (!walBasePlein && walCopie !== null && walCopie > 0) {
      return refuser('remise:copie-differente', `la copie a un -wal non vide (${walCopie} octets) que la base n'a pas (${walBase === null ? 'absent' : 'vide'}) : ce n'est pas le trio de la base telle qu'elle est ; recopier le trio juste avant, serveur arrêté`);
    }
    // … et le même CONTENU, octet pour octet : le sha1 du .db, et du -wal quand celui de la base n'est pas vide (le -wal garde
    // sa plus grande taille : une même taille ne prouve pas un même contenu).
    const paires = [['.db', base, copieBase], ...(walBasePlein ? [['-wal', `${base}-wal`, `${copieBase}-wal`]] : [])];
    // Lot D-2e (constat K) : AVANT le calcul (plusieurs Gio, une minute ou plus sans un mot), la taille à lire (connue par
    // stat), la durée estimée et la consigne : ne rien fermer, ne pas relancer CôteMaster pendant ce temps.
    const aLire = paires.reduce((somme, [, x, y]) => somme + (Number(taille(x)) || 0) + (Number(taille(y)) || 0), 0);
    dire(`Copie : comparaison octet pour octet avec la base (sha1 ${walBasePlein ? 'du .db et du -wal' : 'du .db'}) : ${Math.round(aLire / 1048576)} Mio à lire, ${dureeEstimee(aLire)} (estimée à ${DEBIT_ESTIME_MIO_S} Mio/s). Ne rien fermer, ne pas relancer CôteMaster pendant ce temps.`);
    const debutSha1 = horloge();
    let octetsLus = 0;
    for (const [nom, a, b] of paires) {
      let ha;
      let hb;
      try {
        ha = sha1Fichier(a);
        hb = sha1Fichier(b);
      } catch (error) {
        return refuserLaBase(error, `sha1 du ${nom} (${a} et ${b})`);
      }
      octetsLus += (Number(ha?.octets) || 0) + (Number(hb?.octets) || 0);
      if (!ha?.sha1 || ha.sha1 !== hb?.sha1) {
        return refuser('remise:copie-differente', `le ${nom} de la copie n'a pas le même sha1 que celui de la base (${ha?.sha1 ?? '?'} pour la base, ${hb?.sha1 ?? '?'} pour la copie) : recopier le trio juste avant, serveur arrêté`);
      }
    }
    const secondes = String(Math.max(0, Math.round((horloge() - debutSha1) / 100) / 10)).replace('.', ',');
    const quoiDit = walBasePlein ? 'le .db et le -wal identiques à ceux de la base' : 'le .db identique à celui de la base';
    dire(`Copie : ${quoiDit}, octet pour octet (sha1 comparés : ${Math.round(octetsLus / 1048576)} Mio lus en ${secondes} s).`);
    const a = await lireLaBase(base);
    if (a.erreur) return refuserLaBase(a.erreur, `lecture de ${base}`);
    const b = await lireLaBase(copieBase);
    if (b.erreur) return refuserLaBase(b.erreur, `lecture de ${copieBase}`);
    const diff = differencesEntreEtats(a.etat, b.etat);
    if (diff.length) return refuser('remise:copie-differente', `la copie ${copieBase} n'est pas la base : ${diff.slice(0, 5).join(' ; ')}${diff.length > 5 ? ` ; et ${diff.length - 5} de plus` : ''}`);
    dire(`Copie : ${copieBase} relue, égale à la base (tables et marques).`);
  }

  // 6. L'export : chaque sha1 recalculé = noté.
  let ex;
  try {
    ex = lireLExport(lireExport(abs(o.export)));
  } catch (error) {
    ex = { ok: false, raison: `lecture impossible : ${error.message}` };
  }
  if (!ex.ok) return refuser('remise:export-illisible', `${abs(o.export)} : ${ex.raison}`);
  dire(`Export : ${abs(o.export)} relu, ${pluriel(ex.tables.length, 'table', 'tables')}, sha1 recalculés = notés.`);

  // 7. Le plan (A4).
  const plans = (etat) => {
    const plan = planDeLaRemise({ tables: etat.tables, marques: etat.marques, exportees: ex.tables });
    if (plan.refus.length) {
      const parCode = new Map();
      for (const r of plan.refus) parCode.set(r.code, [...(parCode.get(r.code) ?? []), r.table]);
      const [premier] = plan.refus;
      return { plan, refus: premier.code, raison: [...parCode].map(([code, ts]) => `${code} : ${ts.join(' ; ')}`).join(' — ') };
    }
    return { plan, refus: null };
  };
  if (!o.pourDeVrai) {
    const lu = await lireLaBase(base);
    if (lu.erreur) return refuserLaBase(lu.erreur, `lecture de ${base}`);
    const p = plans(lu.etat);
    if (p.refus) return refuser(p.refus, `quelqu'un d'autre a changé des tables : ${p.raison}`, p.plan);
    const r = resumeDuPlan(p.plan);
    for (const l of r.lignes) dire(`Plan : ${l}.`);
    dire(r.total ? 'À blanc : rien n’est écrit. Relancer avec --pour-de-vrai (serveur arrêté, trio copié) pour remettre.' : 'À blanc : la remise n’a rien à faire (0 table à remettre).');
    return { code: 0, refus: null, lignes, plan: p.plan };
  }

  // Pour de vrai : une transaction, le contrôle final contre l'export, sinon ROLLBACK. Lot D-2c (constat N) : l'ouverture et
  // le BEGIN IMMEDIATE sous `catch` (base occupée ou illisible : refus en code 2, rien d'écrit, base refermée).
  // Lot D-2e (constat K) : les ports RE-SONDÉS juste avant l'ouverture en écriture, par la même sonde : la comparaison du
  // contrôle 5 peut durer plusieurs minutes, un CôteMaster relancé pendant ce temps est vu ici ; rien n'est ouvert en écriture.
  const s2 = await serveurFerme({ sonder });
  if (!s2.ferme) {
    return refuser('remise:serveur-ouvert', `quelque chose répond juste avant l’écriture (${s2.raison}) : CôteMaster a-t-il été relancé pendant la remise ? L’arrêter${vraie ? ', recopier le trio' : ''}, puis relancer la remise ; ce script n’arrête aucun programme`);
  }
  dire(`Ports ${PORTS_COTEMASTER.join(' et ')} re-sondés juste avant l’écriture : fermés.`);
  let db;
  try {
    db = await ouvrirEcriture(base);
  } catch (error) {
    return refuserLaBase(error, `ouverture en écriture de ${base}`);
  }
  // Lot D-2e (constat M) : la vraie base est ouverte en écriture : toute sortie qui suit sans « Fait » dit de recopier le trio.
  const apres = vraie ? RECOPIER_LE_TRIO : '';
  try {
    try {
      db.exec('BEGIN IMMEDIATE');
    } catch (error) {
      return refuserLaBase(error, `BEGIN IMMEDIATE sur ${base}`, apres);
    }
    let fini = false;
    // Lot D-2g (constat f-E) : vrai dès que le COMMIT est passé ; ce qui lève ensuite ne dit plus « ROLLBACK : rien n'est
    // changé » et ne rend plus le code 1 (le plan fait est gardé pour le résultat).
    let commitFait = false;
    let planFait = null;
    // Lot D-2d (constat S) : la lecture faite sous le verrou, AVANT toute écriture, qui lève (base occupée, illisible) :
    // ROLLBACK puis le même refus en code 2 que l'ouverture (rien n'a été écrit).
    let etat;
    try {
      etat = lireEtat(db);
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* déjà annulée */
      }
      fini = true;
      return refuserLaBase(error, `lecture de ${base} après BEGIN IMMEDIATE (avant toute écriture)`, apres);
    }
    try {
      const p = plans(etat);
      if (p.refus) {
        db.exec('ROLLBACK');
        fini = true;
        return refuser(p.refus, `quelqu'un d'autre a changé des tables : ${p.raison}`, p.plan, apres);
      }
      const r = resumeDuPlan(p.plan);
      for (const l of r.lignes) dire(`Plan : ${l}.`);
      appliquer(db, retoucherPlan(p.plan), etat.tableDesMarques);
      const c = controleFinal(lireEtat(db), ex.tables);
      if (!c.ok) {
        db.exec('ROLLBACK');
        fini = true;
        dire(`ÉCHEC remise:controle-rouge — la base relue n'est pas l'export : ${c.differences.slice(0, 5).join(' ; ')}. ROLLBACK : rien n'est changé.${apres}`);
        return { code: 1, refus: 'remise:controle-rouge', lignes, plan: p.plan };
      }
      db.exec('COMMIT');
      fini = true;
      commitFait = true;
      planFait = p.plan;
      // Lot D-2g (constat f-D) : une ligne juste après le COMMIT, AVANT la troisième sonde (quatre sondes, 3,2 s au pire) :
      // une fenêtre fermée pendant ce temps laisse lire que les écritures sont validées.
      dire('Écritures validées (COMMIT) ; dernière vérification des ports…');
      // Lot D-2f (constat e-C) : une TROISIÈME sonde des ports, APRÈS le COMMIT. Un CôteMaster relancé juste avant la fin de la
      // comparaison a pu ouvrir la base sans écouter encore au second tour : il garderait en mémoire les classements lus
      // avant le COMMIT. « Fait » le dit. La sonde sous `catch` : rien après le COMMIT ne se change en ÉCHEC ou en ROLLBACK.
      let s3;
      try {
        s3 = await serveurFerme({ sonder });
      } catch (error) {
        s3 = { ferme: null, raison: String(error?.message ?? error).trim().replace(/\.+$/, '').slice(0, 200) };
      }
      const apresLeCommit = s3.ferme === true
        ? ''
        : s3.ferme === false
          ? ` CôteMaster a démarré pendant la remise (${s3.raison}) : le fermer et le relancer.`
          : ` Les ports n’ont pas pu être re-sondés après le COMMIT (${s3.raison}) : si CôteMaster a démarré pendant la remise, le fermer et le relancer.`;
      dire(`Fait : ${pluriel(r.total, 'table remise', 'tables remises')}, marques effacées ; contrôle final vert : ${pluriel(ex.tables.length, 'table', 'tables')} = l'export, 0 marque.${apresLeCommit}`);
      return { code: 0, refus: null, lignes, plan: p.plan };
    } catch (error) {
      // Lot D-2g (constat f-E) : le COMMIT est passé : la base est remise, rien n'est annulé. Code 0, et la phrase le dit ;
      // si le journal lève encore, la ligne est déjà dans `lignes` (dire l'y met avant le journal) et le résultat est rendu.
      if (commitFait) {
        const message = String(error?.message ?? error).trim().replace(/\.+$/, '').slice(0, 300);
        try {
          dire(`COMMIT fait ; la suite a levé : ${message}. La remise est faite (contrôle final vert avant le COMMIT) ; si CôteMaster a démarré pendant la remise, le fermer et le relancer.`);
        } catch {
          /* le journal lève encore : la ligne est déjà dans `lignes` */
        }
        return { code: 0, refus: null, lignes, plan: planFait };
      }
      if (!fini) {
        try {
          db.exec('ROLLBACK');
        } catch {
          /* déjà annulée */
        }
      }
      dire(`ÉCHEC remise:erreur — ${error.message}. ROLLBACK : rien n'est changé.${apres}`);
      return { code: 1, refus: 'remise:erreur', lignes, plan: null };
    }
  } finally {
    // Lot D-2e (constat P) : gardée comme dans lireLaBase : une erreur à la fermeture ne remplace jamais le résultat rendu
    // (refus, ÉCHEC, ou « Fait » après un COMMIT déjà fait) par une trace Node.
    try {
      db.close?.();
    } catch {
      /* déjà fermée, ou erreur à la fermeture : le résultat rendu reste celui de la remise */
    }
  }
}

// Lancé en ligne de commande (pas quand un essai l'importe).
const LANCE = estLance(process.argv[1]); // lot D-2c (constat P) : chemins réels comparés
if (LANCE) {
  const r = await executerRemise({ argv: process.argv.slice(2) });
  process.exitCode = r.code;
}
