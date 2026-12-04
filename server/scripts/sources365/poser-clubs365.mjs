#!/usr/bin/env node
/**
 * poser-clubs365.mjs — lot C-1 du branchement sur 365Scores (décisions 75 et 76 ; conception C-E1 § 5.4 point 1,
 * annexe G.1 « B » ; écrit le 03/12/2026). Écrit la table lue par data/sources365/clubs365.js : JAMAIS à la main.
 *
 *   node server/scripts/sources365/poser-clubs365.mjs <table-365.json du lot B>
 *
 * Lit (rien d'autre ; aucune base, aucun réseau) :
 *   <table-365.json>                                        la table du vote de B (source-365/donnees/identites/)
 *   server/scripts/sources365/lignes-nommees-365.json      les lignes nommées, hors vote (à côté de ce script)
 * Écrit :
 *   server/src/data/sources365/clubs365-table.json         la table de B telle quelle, dans son ordre, puis les lignes
 *                                                          nommées ; même écriture que B (JSON, retrait d'un espace)
 *
 * Refuse, sans rien écrire :
 *  - une table de B qui ne se réécrit pas à l'octet : ses lignes ne seraient plus recopiées « telles quelles » ;
 *  - une ligne de B sans la preuve « vote-365 » ;
 *  - un fichier de lignes nommées vide ou qui n'est pas une liste, une ligne nommée sans la preuve « nommee », ou dont
 *    l'identifiant 365Scores ou le club FotMob est déjà dans la table de B (un pour un).
 * Puis, la table écrite, la fait relire par clubs365.js lui-même (ses règles : preuve complète, jumeaux écartés, un pour
 * un) : 0 anomalie, chaque ligne de B et chaque ligne nommée rendue, aucun jumeau écarté rendu. Sinon la table d'avant
 * est remise (ou la neuve retirée) et le script échoue.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.resolve(ICI, '..', '..');
const NOMMEES = path.join(ICI, 'lignes-nommees-365.json');
const CIBLE = path.join(SERVEUR, 'src', 'data', 'sources365', 'clubs365-table.json');
const MODULE = path.join(SERVEUR, 'src', 'data', 'sources365', 'clubs365.js');

const sha1 = (x) => crypto.createHash('sha1').update(x).digest('hex');
const echec = (m) => { console.error(`poser-clubs365 : ${m}`); process.exit(1); };
const ecrire = (lignes) => JSON.stringify(lignes, null, 1) + '\n';

const TABLE_B = process.argv[2];
if (!TABLE_B) echec('usage : poser-clubs365.mjs <table-365.json du lot B>');

const texteB = fs.readFileSync(TABLE_B, 'utf8');
const b = JSON.parse(texteB);
if (!Array.isArray(b) || !b.length || ecrire(b) !== texteB) echec(`la table de B ne se réécrit pas à l'octet (${TABLE_B}) : rien n'est écrit`);
const sansVote = b.filter((l) => l?.preuve !== 'vote-365');
if (sansVote.length) echec(`${sansVote.length} ligne(s) de B sans la preuve « vote-365 » : rien n'est écrit`);

const texteNommees = fs.readFileSync(NOMMEES, 'utf8');
const nommees = JSON.parse(texteNommees);
if (!Array.isArray(nommees) || !nommees.length) echec(`${NOMMEES} : une liste non vide est attendue`);
const idsB = new Set(b.map((l) => l.id365));
const clubsB = new Set(b.map((l) => l.team_id));
for (const l of nommees) {
  const qui = `ligne nommée ${l?.id365 ?? '?'} → ${l?.team_id ?? '?'}`;
  if (l?.preuve !== 'nommee') echec(`${qui} : preuve « ${l?.preuve ?? ''} » au lieu de « nommee » : rien n'est écrit`);
  if (idsB.has(l.id365) || clubsB.has(l.team_id)) echec(`${qui} : identifiant 365Scores ou club FotMob déjà dans la table de B (un pour un) : rien n'est écrit`);
}

const lignes = [...b, ...nommees];
const texte = ecrire(lignes);
const relu = JSON.parse(texte);
if (relu.length !== b.length + nommees.length || ecrire(relu.slice(0, b.length)) !== texteB) echec('recontrôle du texte : les lignes de B ne sont plus celles de B ; rien n\'est écrit');

const avant = fs.existsSync(CIBLE) ? fs.readFileSync(CIBLE) : null;
fs.writeFileSync(CIBLE, texte);
let m;
try {
  m = await import(pathToFileURL(MODULE).href);
  const fautes = [];
  if (m.ANOMALIES_CLUBS_365.length) fautes.push(`anomalies : ${JSON.stringify(m.ANOMALIES_CLUBS_365)}`);
  if (m.TABLE_CLUBS_365.length !== b.length || m.LIGNES_NOMMEES_CLUBS_365.length !== nommees.length) fautes.push('comptes relus faux');
  for (const l of lignes) {
    const c = m.clubDe365(l.id365);
    if (c?.teamId !== l.team_id || c?.nomFotmob !== l.nom_fotmob) fautes.push(`${l.id365} → ${JSON.stringify(c)} au lieu de ${l.team_id}`);
    if (c && m.JUMEAUX_ECARTES_365.includes(c.teamId)) fautes.push(`${l.id365} rend le jumeau écarté ${c.teamId}`);
  }
  if (fautes.length) throw new Error(fautes.slice(0, 10).join(' ; '));
} catch (e) {
  if (avant) fs.writeFileSync(CIBLE, avant); else fs.rmSync(CIBLE, { force: true });
  echec(`table refusée par clubs365.js (${avant ? 'table d\'avant remise' : 'table neuve retirée'}) : ${e.message}`);
}

console.log(JSON.stringify({
  tableB: { fichier: TABLE_B, lignes: b.length, sha1: sha1(texteB) },
  nommees: { fichier: NOMMEES, lignes: nommees.length, sha1: sha1(texteNommees), quoi: nommees.map((l) => `${l.id365} → ${l.team_id} (${l.nommee?.decision}, ${l.nommee?.date})`) },
  table: { fichier: CIBLE, lignes: lignes.length, sha1: sha1(texte) },
  jumeauxEcartes: m.JUMEAUX_ECARTES_365
}, null, 1));
