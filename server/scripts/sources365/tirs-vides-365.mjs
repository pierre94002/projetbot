/**
 * tirs-vides-365.mjs — lot CQ-2 (contrôle quotidien, « Chiffres d’équipe impossibles », oui de Pierre le 01/01/2027).
 *   node scripts/sources365/tirs-vides-365.mjs <chemin de la COPIE de la base>        (depuis server/)
 * Une copie ne s'appelle JAMAIS match-stats.db (par exemple : copie-match-stats.db) : ce nom est refusé.
 *
 * En LECTURE SEULE, sur une COPIE de la base, sur ce PC. Le chemin est obligatoire. La vraie base
 * (%USERPROFILE%\CoteMaster\match-stats.db) est refusée par tous ses chemins, AVANT la taille, le -wal, le -journal et
 * l'ouverture (2e tour, relecture Fable du 02/01/2027), dans cet ordre :
 *   1. un chemin réseau (qui commence par deux / ou \, comme \\localhost\C$\…) : refusé, seulement une copie sur ce PC ;
 *   2. le chemin de la vraie base (comparé après path.resolve, sans tenir compte des majuscules) ;
 *   3. un fichier nommé match-stats.db (majuscules comprises), où qu'il soit ;
 *   4. le chemin réel (lien ou jonction suivis) : la vraie base, un chemin réseau, le nom match-stats.db ;
 *   5. la vraie base sous un autre nom (lien physique) : même volume et même numéro de fichier (un stat, jamais une
 *      ouverture).
 *
 * Ce qu'il liste : les matchs dont la marque des statistiques de 365Scores (meta.stats365) porte le motif
 * « tirs-impossibles » — 365Scores a publié pour un camp des tirs qui ne font pas leur total ; à une première écriture,
 * statistiques365.js a gardé le total et laissé ce détail vide (NULL). Une ligne par match, prête pour
 * fiches-reprise/manques-a-traiter.md :
 *   365Scores — <Dom> – <Ext> du <jj/mm> (365:<gameId>) : tirs impossibles, détail laissé vide, total gardé ; à reprendre si 365Scores corrige.
 * Le magasin (team_stats) est regardé camp par camp par le module pur src/data/sources365/tirsAuMagasin365.js (le même
 * que la ligne orange du contrôle quotidien ; les règles rouges de dataHealth.js, un terme NULL ne se juge pas), dans
 * cet ordre :
 *   - aucun total des tirs au magasin : « … : tirs impossibles, aucun total des tirs au magasin ; à reprendre si
 *     365Scores corrige. » ;
 *   - encore écrit et faux (un détail faux écrit avant la garde, que le nettoyage n'a pas encore vidé : l'écrivain ne
 *     remplace jamais un chiffre déjà écrit ; étude CQ-2 § 1.7) : « … : tirs impossibles, détail encore écrit (faux
 *     chiffres à nettoyer), total gardé ; à reprendre si 365Scores corrige. » ;
 *   - vidé (un détail à NULL) : la ligne ci-dessus ;
 *   - écrit et juste (le motif sur une rangée dont le détail fait son total : posé à la main sur une mauvaise clé, par
 *     exemple ; le contrôle du nettoyage compare les clés) : « … : tirs impossibles publiés par 365Scores ; le détail au
 *     magasin fait son total, rien à nettoyer. »
 * Puis une ligne « Σ … » (et le nombre de rangées au meta illisible, s'il y en a : elles ne sont pas lues).
 *
 * L'ouverture suit celle de scripts/classements365-export.mjs (ouvrirImmuable) : node:sqlite, `readOnly` et
 * « ?immutable=1 » (SQLite ne pose ni -wal ni -shm à côté de la copie) ; un -wal ou un -journal non vide à côté de la
 * copie est refusé (l'ouverture « immutable » les ignorerait). Aucune écriture, aucun réseau, aucun sous-processus ; un
 * seul import du serveur, le module pur sans import src/data/sources365/tirsAuMagasin365.js (jamais matchStatsDb.js,
 * communs.js, scores365Odds.js ni fotMobProvider.js).
 * Codes de sortie : 0 = liste faite (même vide) ; 2 = refus (rien n'est ouvert, ou la copie est illisible).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MOTIF_TIRS_IMPOSSIBLES_365, campDeTirsFaux, etatDesTirsAuMagasin365 } from '../../src/data/sources365/tirsAuMagasin365.js';

/** La vraie base, jamais ouverte ici. */
export const VRAIE_BASE = path.join(os.homedir(), 'CoteMaster', 'match-stats.db');
/** Le motif que statistiques365.js garde sur la marque « ecrit » d'un match aux tirs laissés vides (du module pur). */
export const MOTIF = MOTIF_TIRS_IMPOSSIBLES_365;
/** Les règles du module pur, sous leurs noms du 1er tour (les mêmes fonctions : un essai le garde). */
export const campFaux = campDeTirsFaux;
export const etatAuMagasin = etatDesTirsAuMagasin365;

/** Les 6 colonnes des tirs lues au magasin (le total, puis le détail). */
const TIRS = ['total_shots', 'shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'];

/** Deux chemins égaux, après path.resolve, sans tenir compte des majuscules (Windows). */
export const memeChemin = (a, b) => path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
/** Un chemin réseau : il commence par deux / ou \ (\\serveur\partage\…, \\localhost\C$\…, //serveur/…). */
export const estReseau = (p) => /^[\\/]{2}/.test(String(p));
/** Le nom de fichier de la vraie base, majuscules comprises : une copie porte un autre nom. */
export const porteLeNomDeLaVraieBase = (p) => path.basename(String(p)).toLowerCase() === 'match-stats.db';

function tailleDe(p) {
  try {
    return fs.statSync(p).size;
  } catch {
    return null;
  }
}

/** Le chemin réel (lien ou jonction suivis) ; le chemin tel quel s'il ne se résout pas. */
function cheminReelDe(p) {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
}

/** L'identité d'un fichier : son volume et son numéro de fichier (un lien physique a la même). Un stat, jamais une ouverture ; null s'il ne se lit pas. */
function identiteDe(p) {
  try {
    const s = fs.statSync(p, { bigint: true });
    return `${s.dev}:${s.ino}`;
  } catch {
    return null;
  }
}

/** L'ouverture de la copie : lecture seule, « immutable » (ni -wal ni -shm posés à côté). Chargée seulement ici. */
async function ouvrirImmuable(chemin) {
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(new URL(`${pathToFileURL(chemin).href}?immutable=1`), { readOnly: true });
}

const jourMois = (date) => (/^\d{4}-\d{2}-\d{2}/.test(String(date)) ? `${String(date).slice(8, 10)}/${String(date).slice(5, 7)}` : String(date));
const reference = (r) => (/^365:[1-9]\d*$/.test(String(r.source_ref)) ? r.source_ref : `365:${r.game_id ?? '?'}`);

const SUITES = {
  vide: 'tirs impossibles, détail laissé vide, total gardé ; à reprendre si 365Scores corrige.',
  'a-nettoyer': 'tirs impossibles, détail encore écrit (faux chiffres à nettoyer), total gardé ; à reprendre si 365Scores corrige.',
  juste: 'tirs impossibles publiés par 365Scores ; le détail au magasin fait son total, rien à nettoyer.',
  'sans-total': 'tirs impossibles, aucun total des tirs au magasin ; à reprendre si 365Scores corrige.'
};

/** La ligne d'un match, prête pour manques-a-traiter.md. */
export const ligneDuMatch = (r, etat) => `365Scores — ${r.home_name} – ${r.away_name} du ${jourMois(r.date)} (${reference(r)}) : ${SUITES[etat]}`;

/** La lecture : les rangées tracées (meta illisibles mises à part), et leurs deux camps au magasin. */
function lireLesTraces(db) {
  const rangees = db
    .prepare(
      [
        "SELECT match_key, date, home_name, away_name, source_ref, json_extract(meta, '$.stats365.gameId') AS game_id",
        'FROM matches',
        "WHERE CASE WHEN json_valid(meta) THEN json_extract(meta, '$.stats365.motif') END = ?",
        'ORDER BY date, match_key'
      ].join('\n')
    )
    .all(MOTIF);
  const illisibles = db.prepare('SELECT COUNT(*) AS n FROM matches WHERE meta IS NOT NULL AND NOT json_valid(meta)').get().n;
  const camps = db.prepare(`SELECT side, ${TIRS.join(', ')} FROM team_stats WHERE match_key = ? ORDER BY side`);
  return { illisibles, matchs: rangees.map((r) => ({ ...r, etat: etatDesTirsAuMagasin365(camps.all(r.match_key)) })) };
}

/**
 * Le travail, sans rien lancer : rend { code, refus, lignes, matchs }. Tout ce qui touche au disque se passe en
 * paramètre (les essais le remplacent : la vraie base n'est jamais touchée, même quand un témoin ôte le refus).
 */
export async function listerTirsVides365({ argv = [], vraieBase = VRAIE_BASE, taille = tailleDe, reel = cheminReelDe, identite = identiteDe, ouvrir = ouvrirImmuable, journal = (l) => console.log(l), erreur = (l) => console.error(l) } = {}) {
  const lignes = [];
  // « Rien n’est lu. » : rien n’est ouvert ; une copie illisible, elle, vient d’être ouverte et lue : « Rien n’est listé. »
  const refuser = (refus, raison, fin = 'Rien n’est lu.') => {
    erreur(`REFUS ${refus} — ${raison}. ${fin}`);
    return { code: 2, refus, lignes, matchs: null };
  };
  const options = argv.filter((a) => String(a).startsWith('--'));
  const chemins = argv.filter((a) => !String(a).startsWith('--'));
  if (options.length) return refuser('tirs-vides:option-inconnue', `option(s) inconnue(s) : ${options.join(', ')}`);
  if (chemins.length !== 1) return refuser('tirs-vides:chemin', 'un seul argument attendu, le chemin d’une COPIE de la base, qui ne s’appelle jamais match-stats.db (par exemple copie-match-stats.db) : node scripts/sources365/tirs-vides-365.mjs <copie>');
  // 1. La vraie base, refusée par tous ses chemins AVANT la taille, le -wal, le -journal et l'ouverture : d'abord par le
  //    chemin donné seul (aucun appel au disque : réseau, chemin de la vraie base, son nom), puis par son chemin réel
  //    (lien ou jonction : les mêmes trois), enfin par l'identité du fichier (lien physique : un stat, jamais une ouverture).
  if (estReseau(chemins[0])) return refuser('tirs-vides:chemin', `${chemins[0]} est un chemin réseau : seulement une copie sur ce PC`);
  if (memeChemin(chemins[0], vraieBase)) return refuser('tirs-vides:vraie-base', `${path.resolve(chemins[0])} est la vraie base : seulement une copie`);
  const base = path.resolve(chemins[0]);
  if (porteLeNomDeLaVraieBase(base)) return refuser('tirs-vides:vraie-base', `${base} porte le nom de la vraie base : une copie porte un autre nom`);
  const reelle = reel(base);
  if (memeChemin(reelle, vraieBase)) return refuser('tirs-vides:vraie-base', `${base} mène à la vraie base : seulement une copie`);
  if (estReseau(reelle)) return refuser('tirs-vides:chemin', `${reelle} est un chemin réseau : seulement une copie sur ce PC`);
  if (porteLeNomDeLaVraieBase(reelle)) return refuser('tirs-vides:vraie-base', `${reelle} porte le nom de la vraie base : une copie porte un autre nom`);
  const id = identite(base);
  if (id !== null && id === identite(vraieBase)) return refuser('tirs-vides:vraie-base', `${base} est la vraie base sous un autre nom : seulement une copie`);
  // 2. La copie : présente, sans -wal ni -journal non vides (l'ouverture « immutable » les ignorerait).
  const t = taille(base);
  if (t === null || !(t > 0)) return refuser('tirs-vides:base-absente', `${base} n’existe pas ou est vide`);
  for (const suffixe of ['-wal', '-journal']) {
    const s = taille(`${base}${suffixe}`);
    if (s !== null && s > 0) return refuser(`tirs-vides:${suffixe.slice(1)}-present`, `${base}${suffixe} existe et n’est pas vide (${s} octets) : l’ouverture « immutable » l’ignorerait`);
  }
  // 3. La lecture, en lecture seule « immutable », sous catch ; la copie refermée.
  let lu;
  let db = null;
  try {
    db = await ouvrir(base);
    lu = lireLesTraces(db);
  } catch (error) {
    return refuser('tirs-vides:base-illisible', `${base} : ${String(error?.message ?? error).trim().slice(0, 300)}`, 'Rien n’est listé.');
  } finally {
    try {
      db?.close?.();
    } catch {
      /* déjà fermée */
    }
  }
  const dire = (l) => {
    lignes.push(l);
    journal(l);
  };
  for (const m of lu.matchs) dire(ligneDuMatch(m, m.etat));
  const n = (etat) => lu.matchs.filter((m) => m.etat === etat).length;
  const illisibles = lu.illisibles ? ` ; ${lu.illisibles} rangée(s) au meta illisible, non lue(s)` : '';
  dire(`Σ ${lu.matchs.length} match(s) « ${MOTIF} » : ${n('vide')} vidé(s), ${n('a-nettoyer')} à nettoyer, ${n('juste')} juste(s), ${n('sans-total')} sans total des tirs${illisibles}.`);
  return { code: 0, refus: null, lignes, matchs: lu.matchs.map((m) => ({ match_key: m.match_key, etat: m.etat })) };
}

/** Lancé en ligne de commande (pas quand un essai l'importe) : chemins réels comparés. */
export function estLance(argv1, moduleUrl = import.meta.url) {
  if (!argv1) return false;
  return cheminReelDe(path.resolve(String(argv1))).toLowerCase() === cheminReelDe(fileURLToPath(moduleUrl)).toLowerCase();
}

if (estLance(process.argv[1])) {
  const r = await listerTirsVides365({ argv: process.argv.slice(2) });
  process.exitCode = r.code;
}
