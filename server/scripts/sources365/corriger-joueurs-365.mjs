#!/usr/bin/env node
/**
 * corriger-joueurs-365.mjs — lot E2b-4 (23/12/2026 ; consigne e2b/consignes/C-4-E2b-4.md, R106 ; § 3.6) : l'outil qui juge
 * À BLANC un fichier candidat des corrections des joueurs de 365Scores, par `lireCorrections` (joueurs365.js), comme la
 * phase 2 de l'étape `joueurs365` (R70). L'orchestrateur le lance avant de poser un fichier (le oui de Pierre en main) et au
 * contrôle du lundi.
 *
 *   node server/scripts/sources365/corriger-joueurs-365.mjs --fichier <chemin> [--avant <chemin>]
 *
 * Toujours à blanc : ni écriture, ni base, ni réseau ; un fichier sous OneDrive se lit (celui de l'appli vit dans
 * server/data/runtime du dépôt, R66). Refus, code 2, motif exact, rien lu de plus :
 *  - option inconnue, en double ou sans valeur : `corriger:option` ;
 *  - --fichier absent, ou fichier introuvable : `corriger:fichier-absent` ;
 *  - un nom en .db, .db.gz, -wal ou -shm (une base ou son journal ; jamais ouvert), celui du chemin donné ou celui de son
 *    chemin réel (lot E2b-4b, m12) : `corriger:pas-un-json` ;
 *  - plus de 1 Mio : `corriger:trop-gros`.
 * Lot E2b-4b (R4b-8, m12) : une seule lecture des octets, la liste tirée de ces octets mêmes ; la lecture qui lève, un JSON
 * faux, ou pas une liste : code 1, `corriger:illisible`.
 * Puis il dit : le chemin, la taille, le sha1 des octets, les entrées acceptées par forme (athlete, alias, membre), les
 * refusées (leur numéro, le motif exact de lireCorrections, l'entrée en 300 caractères au plus) ; avec --avant (même
 * contrôles), les clés de l'index lu ajoutées, ôtées et changées. Dernière ligne : « À blanc : rien n'est écrit. »
 * Code 0 sans refus, 2 avec au moins une entrée refusée. Importé (par un essai), il ne fait rien (`estLance`).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lireCorrections } from '../../src/data/sources365/joueurs365.js';

/** La dernière ligne, toujours (R106, mot pour mot). */
export const DERNIERE_LIGNE_CORRIGER = "À blanc : rien n'est écrit.";
/** Au-delà, le fichier n'est pas lu : celui de l'appli fait quelques Kio. */
export const TAILLE_MAX_CORRIGER = 1024 * 1024;
/** Une base ou son journal : jamais lus par cet outil. */
const NOM_DE_BASE = /(\.db|\.db\.gz|-wal|-shm)$/i;
const USAGE = 'node server/scripts/sources365/corriger-joueurs-365.mjs --fichier <chemin> [--avant <chemin>]';

/** Un refus : son motif (`corriger:…`), son code de sortie et ses mots. */
export class RefusCorriger extends Error {
  constructor(motif, texte, code = 2) {
    super(texte);
    this.motif = motif;
    this.code = code;
  }
}

/** Les options : --fichier et --avant, chacune une fois, chacune avec sa valeur ; rien d'autre. */
export function lireOptions(args) {
  const vues = {};
  for (let i = 0; i < args.length; i += 1) {
    const a = String(args[i]);
    const nom = a === '--fichier' ? 'fichier' : a === '--avant' ? 'avant' : null;
    if (nom === null) throw new RefusCorriger('corriger:option', `option inconnue : ${a} (usage : ${USAGE})`);
    const valeur = args[i + 1];
    if (typeof valeur !== 'string' || valeur === '' || valeur.startsWith('--')) throw new RefusCorriger('corriger:option', `option sans valeur : ${a} (usage : ${USAGE})`);
    if (Object.hasOwn(vues, nom)) throw new RefusCorriger('corriger:option', `option en double : ${a}`);
    vues[nom] = valeur;
    i += 1;
  }
  if (!Object.hasOwn(vues, 'fichier')) throw new RefusCorriger('corriger:fichier-absent', `--fichier manque (usage : ${USAGE})`);
  return { fichier: vues.fichier, avant: vues.avant ?? null };
}

/** Le nom, l'existence et la taille d'un chemin, dans cet ordre (le nom d'abord : une base n'est même pas regardée). */
export function jugerChemin(chemin) {
  const plein = path.resolve(chemin);
  // Lot E2b-4b (R4b-8, m12) : le nom du chemin réel aussi (un lien, une jonction ou un nom court vers une base).
  if (NOM_DE_BASE.test(plein) || NOM_DE_BASE.test(cheminReel(plein))) throw new RefusCorriger('corriger:pas-un-json', `${plein} : une base ou son journal (.db, .db.gz, -wal, -shm), jamais lu`);
  let st = null;
  try {
    st = fs.statSync(plein);
  } catch {
    st = null;
  }
  if (!st || !st.isFile()) throw new RefusCorriger('corriger:fichier-absent', `fichier introuvable : ${plein}`);
  if (st.size > TAILLE_MAX_CORRIGER) throw new RefusCorriger('corriger:trop-gros', `${plein} fait ${st.size} octets, plus de 1 Mio`);
  return plein;
}

/** Le fichier lu : ses octets (taille, sha1) et sa liste ; qui lève, ou pas une liste : `corriger:illisible`, code 1. */
export function lireFichier(plein) {
  // Lot E2b-4b (R4b-8, m12) : la lecture dans le try (qui lève : `corriger:illisible`, code 1), une seule fois ; la liste
  // tirée de ces octets mêmes (le sha1 et la taille aussi).
  let octets = null;
  let liste = null;
  try {
    octets = fs.readFileSync(plein);
    liste = JSON.parse(octets.toString('utf8'));
  } catch (error) {
    throw new RefusCorriger('corriger:illisible', `${plein} : ${error?.message ?? error}`, 1);
  }
  if (!Array.isArray(liste)) throw new RefusCorriger('corriger:illisible', `${plein} : pas une liste`, 1);
  return { taille: octets.length, sha1: crypto.createHash('sha1').update(octets).digest('hex'), liste };
}

/** Les clés de l'index lu par lireCorrections (les entrées acceptées), avec ce qu'elles disent. */
export function clesDeLIndex(index) {
  const cles = new Map();
  for (const [athleteId, v] of index.parAthlete) cles.set(`athlete|${athleteId}`, `${v.par}|${v.playerId}`);
  for (const [cle, v] of index.parMembre) cles.set(`membre|${cle}`, `${v.par}|${v.playerId}`);
  return cles;
}

/** Ajoutées, ôtées et changées, de l'index d'avant à celui du fichier (triées). */
export function ecartDesCles(avant, neuves) {
  const ajoutees = [...neuves.keys()].filter((k) => !avant.has(k)).sort();
  const otees = [...avant.keys()].filter((k) => !neuves.has(k)).sort();
  const changees = [...neuves.keys()].filter((k) => avant.has(k) && avant.get(k) !== neuves.get(k)).sort();
  return { ajoutees, otees, changees };
}

/** Le jugement à blanc : les lignes à dire et le code de sortie. Ne lève pas : un refus devient ses lignes. */
export function jugerCorrections(args) {
  const lignes = [];
  let code = 0;
  try {
    const options = lireOptions(args);
    const plein = jugerChemin(options.fichier);
    const pleinAvant = options.avant === null ? null : jugerChemin(options.avant);
    lignes.push(`Fichier : ${plein}`);
    const lu = lireFichier(plein);
    lignes.push(`Taille : ${lu.taille} octets`);
    lignes.push(`sha1 : ${lu.sha1}`);
    const index = lireCorrections(lu.liste);
    const parForme = { athlete: 0, alias: 0, membre: index.parMembre.size };
    for (const v of index.parAthlete.values()) if (v.par === 'athlete' || v.par === 'alias') parForme[v.par] += 1;
    lignes.push(`Acceptées : ${parForme.athlete + parForme.alias + parForme.membre} (athlete ${parForme.athlete}, alias ${parForme.alias}, membre ${parForme.membre})`);
    lignes.push(`Refusées : ${index.refusees.length}`);
    lignes.push("Sans les fusions de l'annuaire : l'appli peut en refuser d'autres (même joueur)."); // Lot E2b-4b (R4b-8, m11)
    index.refusees.forEach((x, i) => lignes.push(`Refusée n° ${i + 1} : ${x.motif} : ${String(JSON.stringify(x.entree)).slice(0, 300)}`));
    if (index.refusees.length > 0) code = 2;
    if (pleinAvant !== null) {
      const luAvant = lireFichier(pleinAvant);
      lignes.push(`Avant : ${pleinAvant} (sha1 ${luAvant.sha1})`);
      const e = ecartDesCles(clesDeLIndex(lireCorrections(luAvant.liste)), clesDeLIndex(index));
      lignes.push(`clés ajoutées : ${e.ajoutees.length ? e.ajoutees.join(', ') : 'aucune'}`);
      lignes.push(`clés ôtées : ${e.otees.length ? e.otees.join(', ') : 'aucune'}`);
      lignes.push(`clés changées : ${e.changees.length ? e.changees.join(', ') : 'aucune'}`);
    }
  } catch (error) {
    if (!(error instanceof RefusCorriger)) throw error;
    lignes.push(`Refus (${error.motif}) : ${error.message}`);
    code = error.code;
  }
  lignes.push(DERNIERE_LIGNE_CORRIGER);
  return { lignes, code };
}

/** Le chemin réel (lien, jonction, nom court), sinon le chemin absolu. */
function cheminReel(p) {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
}

/** Lancé en ligne de commande ? Les chemins réels comparés (modèle : classements365-remise.mjs:154). */
export function estLance(argv1, moduleUrl = import.meta.url) {
  if (!argv1) return false;
  return cheminReel(path.resolve(String(argv1))).toLowerCase() === cheminReel(fileURLToPath(moduleUrl)).toLowerCase();
}

if (estLance(process.argv[1])) {
  const { lignes, code } = jugerCorrections(process.argv.slice(2));
  process.stdout.write(`${lignes.join('\n')}\n`);
  process.exitCode = code;
}
