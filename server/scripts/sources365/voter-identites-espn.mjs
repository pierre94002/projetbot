#!/usr/bin/env node
/**
 * voter-identites-espn.mjs — lot B-espn du branchement sur 365Scores (décision 76 ; conception C-E1 § 4.3, annexe G.5,
 * Q1 ; écrit le 03/12/2026). Relie chaque club ESPN (identifiant d'équipe) à son club FotMob par le VOTE des rencontres,
 * avec le vote du lot B tel quel (data/sources365/identitesClubs.js : `voter`, `accepter`, `revoterAlias`, seuils
 * inchangés). MIEUX VAUT UN CLUB NON RECONNU QU'UN CLUB MAL RECONNU.
 *
 *   node server/scripts/sources365/voter-identites-espn.mjs <dossier source-365> [--date AAAA-MM-JJ] [--detail <fichier>]
 *
 * Lit (rien d'autre ; aucune base, aucun réseau, jamais `resolveur` ni `apprendreAlias` d'espnOdds.js) :
 *   <dossier>/tableau-competitions.md                      la colonne « contrôle ESPN »
 *   <piste>/server/src/data/providers/espnOdds.js          ESPN_ODDS_SLUGS (l. 107-167), lu comme TEXTE : le module importe
 *                                                          la base (openDb), il n'est donc jamais importé ici
 *   <dossier>/donnees/espn-tableaux/compact.json           les rencontres des tableaux ESPN « toutes compétitions »
 *   <dossier>/donnees/espn-tableaux/bilan.json             ce qui a été reçu, jour par jour
 *   <dossier>/donnees/espn-tableaux/brut/AAAAMMJJ.json.gz  seulement pour nommer la compétition d'une fin non reconnue
 *   <dossier>/donnees/identites/rencontres-magasin.json    les rencontres du magasin
 *   <dossier>/donnees/identites/alias-sources.json         les alias « espn » (candidats revotés, jamais pris tels quels)
 *   <piste>/server/scripts/sources365/lignes-nommees-espn.json   les lignes nommées, hors vote (lot C-1, à côté de ce
 *                                                          script ; toujours lu : une relance ne les perd jamais)
 * Écrit :
 *   <piste>/server/src/data/sources365/clubsEspn-table.json    la table lue par clubsEspn.js : les lignes votées, puis
 *                                                              les lignes nommées (controlerLignesNommeesEspn d'abord)
 *   <dossier>/donnees/identites/table-espn.json                la même, à l'octet
 *   <dossier>/donnees/identites/bilan-espn.md                  le bilan
 *   --detail <fichier> (facultatif)                             le détail : statut de chaque rencontre, refus, alias
 *
 * L'ADAPTATION ESPN (le reste est le vote du lot B, sans un seuil changé) :
 *  - la compétition : `ligueId` (uid « ~l:NNN ») → compétition du magasin par ESPN_ODDS_SLUGS (`id`, et `qualif.id`
 *    pour les tours de qualification européens) ; seules les compétitions à « contrôle ESPN : oui » votent ; un
 *    `ligueId` connu mais sans contrôle est « sans contrôle », un `ligueId` inconnu est « hors tableau » : comptés, jamais
 *    votés ;
 *  - la fin : STATUS_FULL_TIME = fin normale, STATUS_FINAL_AET = afterextra, STATUS_FINAL_PEN = afterpenalties, avec
 *    `type.completed` vrai ; tout autre statut ne vote pas (STATUS_FINAL_OT et STATUS_FINAL_2OT compris : « fin ESPN non
 *    reconnue », comptée et nommée pour la porte C-3) ;
 *  - la date : le jour UTC du coup d'envoi (`kickoff`), jamais le jour de New York du tableau ; ± 1 jour comme B ;
 *  - « aux tirs au but » : la règle 3 de B s'applique telle quelle (le score publié n'est jamais cru seul : toutes les
 *    rencontres « afterpenalties » du magasin, dans les deux sens, et jamais au tour 1) ;
 *  - les identifiants ESPN sont lus comme des entiers positifs (« 437 » → 437) : c'est la clé de `revoterAlias`.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { REGLE_VOTE, voter, revoterAlias, indexerMagasin, raisonMagasin, jourUTC } from '../../src/data/sources365/identitesClubs.js';
import { PREUVE_NOMMEE, fauteDeLigneNommee, idEspnNormal, indexerClubsEspn } from '../../src/data/sources365/clubsEspn.js';

/** Le vote de B, seuils inchangés ; seule la preuve écrite dans la table change de nom. */
export const REGLE_VOTE_ESPN = Object.freeze({ ...REGLE_VOTE, preuve: 'vote-espn' });

/**
 * Les lignes nommées ESPN, hors vote (lot C-1 ; conception C-E1 annexe G.5 point 5). Chaque ligne du fichier doit :
 *  - avoir la preuve « nommee » et un bloc `nommee` complet (clubsEspn.js, fauteDeLigneNommee : preuve écrite, décision,
 *    date, jumeau écarté lisible) : une ligne nommée sans preuve n'est JAMAIS écrite ;
 *  - porter un identifiant ESPN (en chiffres) et un club FotMob bien formés, qu'aucune autre ligne n'a (un pour un) ;
 *  - être la ligne que CE vote a refusée comme jumeau : un conflit « jumeaux » pour ce club, ce seul identifiant ESPN
 *    pour prétendant, les voix écrites dans `nommee.vote`, le jumeau écarté parmi ses jumeaux (si le vote change, la
 *    preuve est relue et corrigée à la main dans le fichier, jamais en silence) ;
 *  - porter les noms que le relevé et le magasin donnent (`noms.nomEspn`, `noms.nomFotmob`, s'ils sont fournis).
 * Puis la table entière (votées, puis nommées) passe par indexerClubsEspn : 0 anomalie, chaque ligne nommée rendue.
 * Rend la liste des fautes (vide : les lignes peuvent être écrites).
 */
export function controlerLignesNommeesEspn(nommees, lignes, conflits, noms = {}) {
  if (!Array.isArray(nommees)) return ['le fichier des lignes nommées n\'est pas une liste'];
  const fautes = [];
  const ids = new Set(lignes.map((l) => l.idEspn));
  const clubs = new Set(lignes.map((l) => l.team_id));
  for (const l of nommees) {
    const qui = `ligne nommée ESPN ${l?.idEspn ?? '?'} → ${l?.team_id ?? '?'}`;
    if (l?.preuve !== PREUVE_NOMMEE) { fautes.push(`${qui} : preuve « ${l?.preuve ?? ''} » au lieu de « ${PREUVE_NOMMEE} »`); continue; }
    const faute = fauteDeLigneNommee(l);
    if (faute) { fautes.push(`${qui} : ${faute}`); continue; }
    if (idEspnNormal(l.idEspn) !== l.idEspn || !/^fotmob-[1-9]\d*$/.test(l.team_id)) { fautes.push(`${qui} : identifiant ESPN ou club FotMob mal formé`); continue; }
    if (ids.has(l.idEspn) || clubs.has(l.team_id)) { fautes.push(`${qui} : identifiant ESPN ou club FotMob déjà dans la table (un pour un)`); continue; }
    ids.add(l.idEspn);
    clubs.add(l.team_id);
    const c = (conflits || []).find((x) => x.type === 'jumeaux' && x.teamId === l.team_id);
    const p = c?.pretendants?.length === 1 ? c.pretendants[0] : null;
    if (!p || String(p.id365) !== l.idEspn) { fautes.push(`${qui} : ce vote ne l'a pas refusée comme jumeau pour ce seul identifiant ESPN`); continue; }
    if (p.voix !== l.nommee.vote?.voix || p.pour !== l.nommee.vote?.voix_pour) {
      fautes.push(`${qui} : le vote donne ${p.pour}/${p.voix}, la preuve écrite ${l.nommee.vote?.voix_pour}/${l.nommee.vote?.voix} (relire la preuve)`);
    }
    if (!c.jumeaux.includes(l.nommee.jumeau_ecarte)) fautes.push(`${qui} : jumeau écarté ${l.nommee.jumeau_ecarte} absent des jumeaux du vote (${c.jumeaux.join(', ')})`);
    if (noms.nomEspn && noms.nomEspn(l.idEspn) !== l.nom_espn) fautes.push(`${qui} : nom ESPN « ${l.nom_espn} », le relevé dit « ${noms.nomEspn(l.idEspn)} »`);
    if (noms.nomFotmob && noms.nomFotmob(l.team_id) !== l.nom_fotmob) fautes.push(`${qui} : nom FotMob « ${l.nom_fotmob} », le magasin dit « ${noms.nomFotmob(l.team_id)} »`);
  }
  if (fautes.length) return fautes;
  const { index, anomalies } = indexerClubsEspn([...lignes, ...nommees]);
  for (const a of anomalies) fautes.push(`table refusée par clubsEspn.js : ${a.motif} (${JSON.stringify(a)})`);
  for (const l of nommees) if (index.get(l.idEspn) !== l.team_id) fautes.push(`ligne nommée ESPN ${l.idEspn} non rendue par clubsEspn.js`);
  return fautes;
}

/** Les trois fins ESPN qui votent, et leur nom au magasin. */
export const FINS_ESPN = Object.freeze({ STATUS_FULL_TIME: null, STATUS_FINAL_AET: 'afterextra', STATUS_FINAL_PEN: 'afterpenalties' });

/** La fin d'un événement ESPN : { vote: true, reason } ou { vote: false, motif }. */
export function finEspn(statut, termine) {
  if (termine !== true) return { vote: false, motif: 'pas finie' };
  if (Object.prototype.hasOwnProperty.call(FINS_ESPN, statut)) return { vote: true, reason: FINS_ESPN[statut] };
  return { vote: false, motif: 'fin ESPN non reconnue' };
}

/** Le jour UTC 'YYYY-MM-DD' d'un coup d'envoi ESPN (« 2026-08-05T02:00Z ») ; null si illisible ou sans fuseau. */
export function dateUTCEspn(kickoff) {
  const t = String(kickoff ?? '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(t)) return null;
  const ms = Date.parse(t);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}

/** Un identifiant ESPN d'équipe en entier positif (« 437 » → 437), ou null. */
export function idEspnEntier(x) {
  const t = typeof x === 'number' ? String(x) : typeof x === 'string' ? x.trim() : '';
  if (!/^[1-9]\d{0,14}$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}
const but = (x) => (Number.isInteger(x) && x >= 0 ? x : null);

const RE_SLUG = /^\s*(?:'([^']+)'|"([^"]+)"|(\w+)):\s*\{\s*slug:\s*'([^']+)',\s*id:\s*'(\d+)'(?:,\s*fin:\s*'([^']+)')?(?:,\s*qualif:\s*\{\s*slug:\s*'([^']+)',\s*id:\s*'(\d+)'\s*\})?\s*\},?\s*$/;

/**
 * ESPN_ODDS_SLUGS lu dans le TEXTE d'espnOdds.js. Rend Map(ligueId → { ligue, slug, qualif, fin }).
 * Refuse (exception) un texte sans le bloc, une ligne « slug: » illisible, ou un identifiant pour deux compétitions.
 */
export function lireSlugsEspn(texte) {
  const debut = texte.indexOf('export const ESPN_ODDS_SLUGS = {');
  if (debut < 0) throw new Error('ESPN_ODDS_SLUGS introuvable dans espnOdds.js');
  const fin = texte.indexOf('\n};', debut);
  if (fin < 0) throw new Error('fin du bloc ESPN_ODDS_SLUGS introuvable');
  const ligues = new Map();
  const poser = (id, v) => {
    if (ligues.has(id) && ligues.get(id).ligue !== v.ligue) throw new Error(`ligueId ${id} pour deux compétitions`);
    ligues.set(id, v);
  };
  for (const l of texte.slice(debut, fin).split(/\r?\n/)) {
    if (!/slug:/.test(l)) continue;
    const m = l.match(RE_SLUG);
    if (!m) throw new Error(`ligne d'ESPN_ODDS_SLUGS illisible : ${l.trim()}`);
    const ligue = m[1] ?? m[2] ?? m[3];
    poser(m[5], { ligue, slug: m[4], qualif: false, fin: m[6] ?? null });
    if (m[8]) poser(m[8], { ligue, slug: m[7], qualif: true, fin: null });
  }
  if (!ligues.size) throw new Error('ESPN_ODDS_SLUGS vide');
  return ligues;
}

/** La colonne « contrôle ESPN » du tableau des compétitions : Map(compétition → { slug, controle }). */
export function lireControleEspn(texte) {
  const out = new Map();
  for (const l of String(texte).split(/\r?\n/)) {
    const m = l.match(/^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*(oui|non)\s*\|\s*$/);
    if (m) out.set(m[2], { slug: m[5].split(' ')[0], controle: m[6] === 'oui' });
  }
  return out;
}

/**
 * Les événements du relevé, classés. Seules les rencontres FINIES (trois fins) des compétitions à contrôle entrent au
 * vote, à la forme des rencontres de B : { id, competitionId, ligue, date (UTC), reason, statusText, domicile: { id, nom,
 * abrev }, exterieur, score: { home, away }, tab, jourEspn }.
 * Rend { rencontres, categories, finies, exclues, nonReconnues, idsEnDouble }.
 */
export function classerEvenementsEspn(evenements, ligues, controle) {
  const out = { rencontres: [], categories: {}, finies: {}, exclues: {}, nonReconnues: [], idsEnDouble: 0 };
  const compter = (o, k) => { o[k] = (o[k] || 0) + 1; };
  const vus = new Set();
  for (const e of evenements || []) {
    const id = String(e?.id ?? '');
    if (!/^\d+$/.test(id)) { compter(out.exclues, 'événement illisible'); continue; }
    if (vus.has(id)) { out.idsEnDouble++; compter(out.exclues, 'identifiant d’événement en double'); continue; }
    vus.add(id);
    const L = ligues.get(String(e.ligueId));
    const cat = !L ? 'hors tableau' : (controle.get(L.ligue)?.controle === true ? 'contrôle' : 'sans contrôle');
    compter(out.categories, cat);
    const fin = finEspn(e.statut, e.termine);
    if (!fin.vote) {
      compter(out.exclues, `${cat} | ${e.statut} (${fin.motif})`);
      if (fin.motif === 'fin ESPN non reconnue') {
        out.nonReconnues.push({ id, ligueId: String(e.ligueId), ligue: L?.ligue ?? null, categorie: cat, statut: e.statut, jourEspn: e.jourEspn ?? null, match: `${e.dom?.nom} ${e.dom?.score}-${e.ext?.score} ${e.ext?.nom}` });
      }
      continue;
    }
    compter(out.finies, cat);
    if (cat !== 'contrôle') continue;
    const ih = idEspnEntier(e.dom?.id), ia = idEspnEntier(e.ext?.id);
    const sh = but(e.dom?.score), sa = but(e.ext?.score);
    const date = dateUTCEspn(e.kickoff);
    if (ih === null || ia === null || ih === ia) { compter(out.exclues, 'contrôle | finie, identifiants de clubs illisibles'); continue; }
    if (sh === null || sa === null) { compter(out.exclues, 'contrôle | finie, score illisible'); continue; }
    if (!date) { compter(out.exclues, 'contrôle | finie, coup d’envoi illisible'); continue; }
    out.rencontres.push({
      id, competitionId: String(e.ligueId), ligue: L.ligue, qualif: L.qualif, date, jourEspn: e.jourEspn ?? null,
      reason: fin.reason, statusText: e.statut,
      domicile: { id: ih, nom: e.dom.nom ?? null, abrev: e.dom.abrev ?? null },
      exterieur: { id: ia, nom: e.ext.nom ?? null, abrev: e.ext.abrev ?? null },
      score: { home: sh, away: sa },
      tab: { home: e.dom.tab ?? null, away: e.ext.tab ?? null }
    });
  }
  return out;
}

/** Le vote de B sur les rencontres ESPN (compétition par `ligueId`). */
export function voterEspn(rencontres, magasin, ligues) {
  const ligueDe = (cid) => ligues.get(String(cid))?.ligue ?? null;
  return voter(rencontres, magasin, ligueDe, REGLE_VOTE_ESPN);
}

/**
 * Les alias des cotes (règle 9 de B) : seules les rangées de la source « espn » à « id:<n> » sont revotées contre la
 * table ; elles ne votent jamais. Rend les verdicts de revoterAlias : confirmé, contredit (ALERTE), non revoté.
 */
export function revoterAliasEspn(alias, table) {
  return revoterAlias((alias || []).filter((a) => a?.source === 'espn' && /^id:\d+$/.test(String(a?.name ?? ''))), table);
}

/**
 * La couverture par compétition à contrôle : les clubs reconnus sur les clubs de la saison du magasin.
 * saison : Map(compétition → Map(teamId → n)) ; reconnus : Set(teamId) ; ligues : la liste des compétitions à contrôle.
 * Rend { lignes: [{ ligue, clubs, reconnus }], aucunReconnu: [ligue] (y compris sans club de saison), sansClub: [ligue] }.
 */
export function couverture(saison, reconnus, ligues) {
  const lignes = [];
  for (const ligue of ligues) {
    const clubs = [...(saison.get(ligue)?.keys() || [])];
    lignes.push({ ligue, clubs: clubs.length, reconnus: clubs.filter((t) => reconnus.has(t)).length });
  }
  return {
    lignes,
    aucunReconnu: lignes.filter((l) => l.reconnus === 0).map((l) => l.ligue),
    sansClub: lignes.filter((l) => l.clubs === 0).map((l) => l.ligue)
  };
}

/** Les clubs de la saison au magasin : depuis `debut`, ou depuis `debutCivile` pour un championnat en année civile. */
export function saisonDuMagasin(magasin, { debut, debutCivile, anneeCivile = new Set() }) {
  const saison = new Map();
  for (const m of magasin || []) {
    const borne = anneeCivile.has(m.league) ? debutCivile : debut;
    if (String(m.date) < borne) continue;
    if (!saison.has(m.league)) saison.set(m.league, new Map());
    const s = saison.get(m.league);
    for (const id of [m.home_id, m.away_id]) s.set(id, (s.get(id) || 0) + 1);
  }
  return saison;
}

// =====================================================================================================================
// Le programme (seulement quand le fichier est lancé, jamais à l'import des essais)
// =====================================================================================================================
const ICI = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === ICI) main();

function main() {
  const args = process.argv.slice(2);
  const DOSSIER = args.find((a, i) => !a.startsWith('--') && !(i > 0 && ['--date', '--detail'].includes(args[i - 1])));
  if (!DOSSIER) { console.error('usage : voter-identites-espn.mjs <dossier source-365> [--date AAAA-MM-JJ] [--detail <fichier>]'); process.exit(2); }
  const iDate = args.indexOf('--date');
  const DATE_VOTE = iDate >= 0 ? args[iDate + 1] : new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const iDetail = args.indexOf('--detail');
  const DETAIL = iDetail >= 0 ? args[iDetail + 1] : null;
  const SERVEUR = path.resolve(path.dirname(ICI), '..', '..');
  const F = {
    tableau: path.join(DOSSIER, 'tableau-competitions.md'),
    espnOdds: path.join(SERVEUR, 'src', 'data', 'providers', 'espnOdds.js'),
    compact: path.join(DOSSIER, 'donnees', 'espn-tableaux', 'compact.json'),
    releve: path.join(DOSSIER, 'donnees', 'espn-tableaux', 'bilan.json'),
    brut: path.join(DOSSIER, 'donnees', 'espn-tableaux', 'brut'),
    magasin: path.join(DOSSIER, 'donnees', 'identites', 'rencontres-magasin.json'),
    alias: path.join(DOSSIER, 'donnees', 'identites', 'alias-sources.json'),
    tablePiste: path.join(SERVEUR, 'src', 'data', 'sources365', 'clubsEspn-table.json'),
    tableScratch: path.join(DOSSIER, 'donnees', 'identites', 'table-espn.json'),
    bilan: path.join(DOSSIER, 'donnees', 'identites', 'bilan-espn.md'),
    nommees: path.join(path.dirname(ICI), 'lignes-nommees-espn.json')
  };
  const lireJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const sha1 = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
  const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')} %` : '—');
  const nb = (n) => n.toLocaleString('fr-FR').replace(/ | /g, ' ');
  const compter = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

  // --- les compétitions ------------------------------------------------------------------------------------------------
  const ligues = lireSlugsEspn(fs.readFileSync(F.espnOdds, 'utf8'));
  const controle = lireControleEspn(fs.readFileSync(F.tableau, 'utf8'));
  const ordre = [...controle.keys()];
  const liguesControle = ordre.filter((l) => controle.get(l).controle);
  const ecartsTableau = [];
  for (const l of liguesControle) if (![...ligues.values()].some((x) => x.ligue === l && !x.qualif)) ecartsTableau.push(`« ${l} » a le contrôle au tableau, mais aucun identifiant dans ESPN_ODDS_SLUGS`);
  for (const x of ligues.values()) {
    if (!controle.has(x.ligue)) ecartsTableau.push(`« ${x.ligue} » est dans ESPN_ODDS_SLUGS, pas au tableau`);
    else if (!x.qualif && controle.get(x.ligue).slug !== x.slug) ecartsTableau.push(`« ${x.ligue} » : slug ${x.slug} dans ESPN_ODDS_SLUGS, ${controle.get(x.ligue).slug} au tableau`);
  }
  // les championnats en année civile (la saison 2026 du magasin y commence le 01/01/2026) — liste fixée ici, à la main
  const ANNEE_CIVILE = new Set(['Eliteserien - Norway', 'Allsvenskan - Sweden', 'Super League - China', 'Primera División - Argentina',
    'Primera División - Bolivia', 'Brazil Série A', 'Primera División - Chile', 'Primera A - Colombia', 'Serie A - Ecuador',
    'División Profesional - Paraguay', 'Liga 1 - Peru', 'MLS', 'Primera División - Venezuela']);
  for (const l of ANNEE_CIVILE) if (!controle.has(l)) throw new Error(`championnat en année civile inconnu du tableau : ${l}`);

  // --- les entrées -------------------------------------------------------------------------------------------------------
  const evenements = lireJson(F.compact);
  const releve = lireJson(F.releve);
  const magasin = lireJson(F.magasin);
  const alias = lireJson(F.alias);
  const aliasEspn = alias.filter((a) => a.source === 'espn');

  const nomsEspn = new Map(); // id → Map(« nom [abrev] » → n), sur tout le relevé
  for (const e of evenements) for (const c of [e.dom, e.ext]) {
    if (!c) continue;
    const k = String(c.id);
    if (!nomsEspn.has(k)) nomsEspn.set(k, new Map());
    const cle = `${c.nom} [${c.abrev}]`;
    nomsEspn.get(k).set(cle, (nomsEspn.get(k).get(cle) || 0) + 1);
  }
  const plusVu = (m) => (m && m.size ? [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0] : null);
  const nomEspn = (id) => plusVu(nomsEspn.get(String(id))) ?? '?';
  const nomsFotmob = new Map();
  for (const m of magasin) for (const [id, nm] of [[m.home_id, m.home_name], [m.away_id, m.away_name]]) {
    if (!nomsFotmob.has(id)) nomsFotmob.set(id, new Map());
    nomsFotmob.get(id).set(nm, (nomsFotmob.get(id).get(nm) || 0) + 1);
  }
  const nomFotmob = (id) => plusVu(nomsFotmob.get(id)) ?? '?';

  // --- le classement des événements, puis le vote --------------------------------------------------------------------------
  const C = classerEvenementsEspn(evenements, ligues, controle);
  const v = voterEspn(C.rencontres, magasin, ligues);
  const T = v.final.table;

  // compétitions vues par club ESPN (par les rencontres appariées)
  const competitionsVues = new Map();
  for (const a of v.appariements) for (const cl of [a.r.domicile.id, a.r.exterieur.id]) {
    if (!competitionsVues.has(cl)) competitionsVues.set(cl, new Set());
    competitionsVues.get(cl).add(a.m.league);
  }
  const tour1Ids = new Set(v.tour1.table.keys());
  const lignes = [...T].map(([idEspn, e]) => ({
    idEspn: String(idEspn),
    nom_espn: nomEspn(idEspn),
    team_id: e.teamId,
    nom_fotmob: nomFotmob(e.teamId),
    voix: e.voix,
    voix_pour: e.pour,
    part: Math.round(e.part * 1000) / 1000,
    tour: tour1Ids.has(idEspn) && v.tour1.table.get(idEspn).teamId === e.teamId ? 1 : 2,
    competitions: [...(competitionsVues.get(idEspn) || [])].sort(),
    preuve: REGLE_VOTE_ESPN.preuve,
    date_vote: DATE_VOTE
  })).sort((a, b) => Number(a.idEspn) - Number(b.idEspn));
  // les lignes nommées, hors vote (lot C-1) : contrôlées AVANT toute écriture, puis écrites après les lignes votées
  const nommees = lireJson(F.nommees);
  const fautesNommees = controlerLignesNommeesEspn(nommees, lignes, v.final.conflits, { nomEspn, nomFotmob });
  if (fautesNommees.length) throw new Error(`lignes nommées refusées (${F.nommees}), rien n'est écrit :\n- ${fautesNommees.join('\n- ')}`);
  const ecrites = [...lignes, ...nommees];
  const texteTable = JSON.stringify(ecrites, null, 1) + '\n';
  fs.writeFileSync(F.tablePiste, texteTable);
  fs.writeFileSync(F.tableScratch, texteTable);
  if (sha1(F.tablePiste) !== sha1(F.tableScratch)) throw new Error('les deux tables diffèrent');

  // un pour un, recontrôlé sur la table écrite (lignes votées et lignes nommées)
  const parClubT = new Map();
  for (const l of ecrites) parClubT.set(l.team_id, (parClubT.get(l.team_id) || 0) + 1);
  const unPourUnViole = [...parClubT].filter(([, n]) => n > 1).length + (new Set(ecrites.map((l) => l.idEspn)).size !== ecrites.length ? 1 : 0);

  // --- les statuts du vote -------------------------------------------------------------------------------------------------
  const STATUTS = ['tour1', 'tour2', 'tour2-confirme', 'aucune', 'multiple', 'contredite', 'doublon'];
  const tot = Object.fromEntries(STATUTS.map((k) => [k, 0]));
  const parLigue = new Map(); // ligue → { finies, statuts }
  for (const r of C.rencontres) {
    const s = v.statuts.get(r.id)?.statut ?? '(sans statut)';
    compter(tot, s);
    if (!parLigue.has(r.ligue)) parLigue.set(r.ligue, { finies: 0, apparies: 0, statuts: {} });
    const p = parLigue.get(r.ligue);
    p.finies++;
    compter(p.statuts, s);
    if (['tour1', 'tour2', 'tour2-confirme'].includes(s)) p.apparies++;
  }
  const derniereDateMagasin = magasin.reduce((mx, m) => (String(m.date) > mx ? String(m.date) : mx), '');
  const aucuneApres = C.rencontres.filter((r) => v.statuts.get(r.id)?.statut === 'aucune' && r.date > derniereDateMagasin).length;
  const datesEspn = C.rencontres.map((r) => r.date).sort();
  const fenetre = { du: datesEspn[0], au: datesEspn[datesEspn.length - 1] };
  const jourVersDate = (j) => new Date(j * 86400000).toISOString().slice(0, 10);
  const fenetreMag = { du: jourVersDate(jourUTC(fenetre.du) - REGLE_VOTE_ESPN.ecartJours), au: jourVersDate(jourUTC(fenetre.au) + REGLE_VOTE_ESPN.ecartJours) };

  // --- les fins non reconnues : la compétition ESPN, nommée par le relevé brut ------------------------------------------
  const saisonEspn = new Map(); // id événement → season.slug
  const joursBrut = [...new Set(C.nonReconnues.map((n) => n.jourEspn).filter(Boolean))];
  for (const j of joursBrut) {
    const f = path.join(F.brut, `${j.replace(/-/g, '')}.json.gz`);
    if (!fs.existsSync(f)) continue;
    const brut = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
    for (const e of brut.events || []) saisonEspn.set(String(e.id), e.season?.slug ?? null);
  }
  const nonReconnuesParLigue = {};
  for (const n of C.nonReconnues) compter(nonReconnuesParLigue, `${n.statut} — ligueId ${n.ligueId} (${n.categorie}${n.ligue ? `, ${n.ligue}` : ''} ; saison ESPN « ${saisonEspn.get(n.id) ?? '?'} »)`);

  // --- la saison du magasin et la couverture -----------------------------------------------------------------------------
  const DEBUT = '2026-07-01', DEBUT_CIVILE = '2026-01-01';
  const saison = saisonDuMagasin(magasin, { debut: DEBUT, debutCivile: DEBUT_CIVILE, anneeCivile: ANNEE_CIVILE });
  const saisonB = saisonDuMagasin(magasin, { debut: DEBUT, debutCivile: DEBUT, anneeCivile: new Set() });
  const reconnus = new Set([...T.values()].map((e) => e.teamId));
  const cov = couverture(saison, reconnus, liguesControle);
  const covB = couverture(saisonB, reconnus, liguesControle);
  const somme = (c) => c.lignes.reduce((s, l) => ({ clubs: s.clubs + l.clubs, reconnus: s.reconnus + l.reconnus }), { clubs: 0, reconnus: 0 });
  const totCov = somme(cov), totCovB = somme(covB);
  const distincts = new Set(), distinctsRec = new Set();
  for (const l of liguesControle) for (const t of saison.get(l)?.keys() || []) { distincts.add(t); if (reconnus.has(t)) distinctsRec.add(t); }

  // --- les motifs des trous ----------------------------------------------------------------------------------------------
  const conflitParClub = new Map(v.final.conflits.map((c) => [c.teamId, c]));
  const voixParClub = new Map();
  for (const [idEspn, parClub] of v.votes) {
    let t = 0; for (const n of parClub.values()) t += n;
    for (const [teamId, n] of parClub) {
      if (!voixParClub.has(teamId)) voixParClub.set(teamId, []);
      voixParClub.get(teamId).push({ idEspn, n, tot: t });
    }
  }
  const matchsFenetre = new Map(); // teamId → n rencontres du magasin (compétitions à contrôle) dans la fenêtre
  for (const m of magasin) {
    if (!controle.get(m.league)?.controle) continue;
    if (String(m.date) < fenetreMag.du || String(m.date) > fenetreMag.au) continue;
    for (const id of [m.home_id, m.away_id]) matchsFenetre.set(id, (matchsFenetre.get(id) || 0) + 1);
  }
  const motifsTrous = {};
  function motifTrou(teamId) {
    const c = conflitParClub.get(teamId);
    if (c) {
      const qui = c.pretendants.map((p) => `ESPN ${p.id365} « ${nomEspn(p.id365)} » ${p.pour}/${p.voix}`);
      if (c.type === 'jumeaux') return ['jumeau au magasin', `jumeau au magasin (${c.jumeaux.join(', ')}) : ${qui.join(', ')}, jamais accepté`];
      return ['conflit un pour un', `conflit un pour un : ${qui.join(' contre ')}`];
    }
    const vs = (voixParClub.get(teamId) || []).sort((a, b) => b.n - a.n);
    if (vs.length) {
      const d = vs.map((x) => `ESPN ${x.idEspn} « ${nomEspn(x.idEspn)} » ${x.n}/${x.tot}`).join(', ');
      if (vs.some((x) => x.tot >= REGLE_VOTE_ESPN.voixMin)) return ['partagé ou refusé', `voix partagées ou refusées : ${d}`];
      return ['moins de 3 voix', `moins de 3 voix : ${d}`];
    }
    const n = matchsFenetre.get(teamId) || 0;
    if (!n) return ['aucun match dans la fenêtre', `aucun match du magasin du ${fenetreMag.du} au ${fenetreMag.au}`];
    return ['aucune voix', `aucune voix (${n} match${n > 1 ? 's' : ''} au magasin dans la fenêtre)`];
  }
  const trousParLigue = new Map();
  for (const l of liguesControle) {
    const liste = [];
    for (const t of saison.get(l)?.keys() || []) {
      if (reconnus.has(t)) continue;
      const [cat, texte] = motifTrou(t);
      compter(motifsTrous, cat);
      liste.push(`${nomFotmob(t)} (${t} ; ${texte})`);
    }
    trousParLigue.set(l, liste);
  }

  // --- les matchs de la saison que la porte pourra apparier par les deux clubs, par un seul, ou par aucun ----------------
  const porte = new Map();
  for (const m of magasin) {
    if (!controle.get(m.league)?.controle) continue;
    const borne = ANNEE_CIVILE.has(m.league) ? DEBUT_CIVILE : DEBUT;
    if (String(m.date) < borne) continue;
    if (!porte.has(m.league)) porte.set(m.league, { deux: 0, un: 0, aucun: 0 });
    const k = (reconnus.has(m.home_id) ? 1 : 0) + (reconnus.has(m.away_id) ? 1 : 0);
    porte.get(m.league)[k === 2 ? 'deux' : k === 1 ? 'un' : 'aucun']++;
  }
  const totPorte = [...porte.values()].reduce((s, x) => ({ deux: s.deux + x.deux, un: s.un + x.un, aucun: s.aucun + x.aucun }), { deux: 0, un: 0, aucun: 0 });

  // --- ESPN contre le magasin, par les clubs reconnus (pour la porte C-3) ------------------------------------------------
  const { index: idxMag } = indexerMagasin(magasin);
  const conc = { FULL: {}, AET: {}, PEN: {} };
  const ecarts = [];
  const penScore = { sansSeance: 0, avecSeance: 0, autre: 0 };
  for (const r of C.rencontres) {
    const kd = T.get(r.domicile.id)?.teamId, ke = T.get(r.exterieur.id)?.teamId;
    const fam = r.reason === 'afterextra' ? 'AET' : r.reason === 'afterpenalties' ? 'PEN' : 'FULL';
    if (!kd || !ke) { compter(conc[fam], 'un club ou deux non reconnus'); continue; }
    const j = jourUTC(r.date);
    const direct = [], inverse = [];
    for (let d = j - 1; d <= j + 1; d++) for (const m of idxMag.get(r.ligue)?.get(d) || []) {
      if (m.home_id === kd && m.away_id === ke) direct.push(m);
      if (m.home_id === ke && m.away_id === kd) inverse.push(m);
    }
    if (direct.length > 1 || (!direct.length && inverse.length > 1)) { compter(conc[fam], 'plusieurs rencontres au magasin'); continue; }
    if (!direct.length && !inverse.length) { compter(conc[fam], r.date > derniereDateMagasin ? 'après la dernière date du magasin' : 'absente du magasin'); continue; }
    const m = direct[0] ?? inverse[0];
    const sens = direct.length ? 'direct' : 'inverse';
    const sm = sens === 'direct' ? [m.home_goals, m.away_goals] : [m.away_goals, m.home_goals];
    const memeScore = sm[0] === r.score.home && sm[1] === r.score.away;
    const memeFin = raisonMagasin(m) === r.reason;
    const verdict = sens === 'inverse' ? 'sens inversé' : memeScore && memeFin ? 'concorde' : !memeFin && !memeScore ? 'fin et score différents' : !memeFin ? 'fin différente' : 'score différent';
    compter(conc[fam], verdict);
    if (fam === 'PEN' && raisonMagasin(m) === 'afterpenalties') {
      const th = Number(r.tab.home), ta = Number(r.tab.away);
      if (memeScore) penScore.sansSeance++;
      else if (sm[0] === r.score.home + th && sm[1] === r.score.away + ta) penScore.avecSeance++;
      else penScore.autre++;
    }
    if (verdict !== 'concorde') ecarts.push(`${r.ligue} ${r.date} : ESPN ${r.id} ${r.domicile.nom} ${r.score.home}-${r.score.away} ${r.exterieur.nom} (${r.statusText}${r.tab.home != null ? `, tab ${r.tab.home}-${r.tab.away}` : ''}) ; magasin ${m.fotmob_id} ${m.home_name} ${m.home_goals}-${m.away_goals} ${m.away_name} (${m.reason ?? 'fin normale'}) → ${verdict}`);
  }
  const sensInverseVote = v.appariements.filter((a) => a.sens === 'inverse');

  // --- les alias « espn » --------------------------------------------------------------------------------------------------
  const aliasIds = aliasEspn.filter((a) => /^id:\d+$/.test(String(a.name)));
  const verdictsRangees = revoterAliasEspn(aliasIds, T);
  const paires = new Map();
  for (const a of aliasIds) { const k = `${a.name}|${a.team_id}`; if (!paires.has(k)) paires.set(k, a); }
  const verdictsPaires = revoterAliasEspn([...paires.values()], T);
  const compteVerdicts = (vs) => { const o = { 'confirmé': 0, 'contredit': 0, 'non revoté': 0 }; for (const x of vs) compter(o, x.verdict); return o; };
  const vR = compteVerdicts(verdictsRangees), vP = compteVerdicts(verdictsPaires);
  const contredits = verdictsPaires.filter((x) => x.verdict === 'contredit');
  // les alias par nom, recoupés pour information : le nom ESPN vu dans la même compétition désigne-t-il un seul identifiant ?
  const idsParNom = new Map();
  for (const e of evenements) {
    const L = ligues.get(String(e.ligueId));
    if (!L) continue;
    for (const c of [e.dom, e.ext]) {
      const k = `${L.ligue}|${c?.nom}`;
      if (!idsParNom.has(k)) idsParNom.set(k, new Set());
      idsParNom.get(k).add(idEspnEntier(c?.id));
    }
  }
  const parClubT2 = new Map([...T].map(([id, e]) => [e.teamId, id]));
  const vNoms = { 'confirmé': 0, 'contredit': 0, 'non revoté (nom non vu)': 0, 'non revoté (nom ambigu)': 0, 'non revoté': 0 };
  const nomsContredits = [];
  for (const a of aliasEspn.filter((x) => !/^id:/.test(String(x.name)))) {
    const ids = idsParNom.get(`${a.league}|${a.name}`);
    if (!ids) { compter(vNoms, 'non revoté (nom non vu)'); continue; }
    if (ids.size > 1) { compter(vNoms, 'non revoté (nom ambigu)'); continue; }
    const id = [...ids][0];
    const t = T.get(id);
    if (t && t.teamId === a.team_id) compter(vNoms, 'confirmé');
    else if (t || parClubT2.has(a.team_id)) { compter(vNoms, 'contredit'); nomsContredits.push(`« ${a.name} » (${a.league}) → alias ${a.team_id} « ${nomFotmob(a.team_id)} » ; vote : ESPN ${id} → ${t ? `${t.teamId} « ${nomFotmob(t.teamId)} »` : '(non reconnu)'}${parClubT2.has(a.team_id) ? ` ; ${a.team_id} reconnu sous ESPN ${parClubT2.get(a.team_id)}` : ''}`); }
    else compter(vNoms, 'non revoté');
  }

  // --- les témoins (identifiants fixés par le nom ET la compétition, avant le vote : travail-B-espn/d2-temoins.txt) -----
  const TEMOINS = [
    ['Porto', 437, 'fotmob-9773', 'FC Porto (Primeira Liga, Ligue des champions)'],
    ['Porto', 385, 'fotmob-8462', 'Portsmouth (Championship)'],
    ['Porto', 348, 'fotmob-9799', 'Port Vale (League 2)'],
    ['Leeds', 357, 'fotmob-8463', 'Leeds United (EPL)'],
    ['Leeds', 193, 'fotmob-6602', 'D.C. United (MLS)'],
    ['Nacional', 2684, 'fotmob-8304', 'Nacional (Uruguay) — ESPN ne le montre que dans le championnat uruguayen (ligueId 680, hors tableau)'],
    ['Nacional', 3472, 'fotmob-10214', 'C.D. Nacional (Portugal, Primeira Liga)'],
    ['Nacional', 5264, 'fotmob-6368', 'Atlético Nacional (Colombie, Primera A)'],
    ['Nacional', 5584, 'fotmob-49689', 'Nacional Asunción (Paraguay)'],
    ['Nacional', 10311, 'fotmob-164353', 'Nacional Potosí (Bolivie)'],
    ['Amed', 132335, 'fotmob-96498', 'Amed SFK chez ESPN, Amed Sportif au magasin (Turkey Super League)']
  ];
  const lignesTemoins = TEMOINS.map(([g, id, attendu, qui]) => {
    const t = T.get(id);
    const autre = [...T].find(([i, e]) => e.teamId === attendu && i !== id);
    let verdict;
    if (t && t.teamId === attendu) verdict = `reconnu au bon club (${t.pour}/${t.voix} voix)`;
    else if (t) verdict = `ERREUR : reconnu à ${t.teamId} « ${nomFotmob(t.teamId)} »`;
    else verdict = `non reconnu (${motifTrou(attendu)[1]})`;
    if (autre) verdict += ` ; ATTENTION : ${attendu} est aussi reconnu sous ESPN ${autre[0]}`;
    return `| ${g} | ${id} « ${nomEspn(id)} » | ${attendu} « ${nomFotmob(attendu)} » | ${qui} | ${verdict} |`;
  });

  // --- le bilan ------------------------------------------------------------------------------------------------------------
  const L = [];
  const finies = C.rencontres.length;
  const reconnusT1 = lignes.filter((l) => l.tour === 1).length;
  const parts = { '100 %': 0, '90 à 99,9 %': 0 };
  for (const l of lignes) compter(parts, l.part >= 1 ? '100 %' : '90 à 99,9 %');
  L.push(`# Bilan du vote des identités ESPN (lot B-espn) — ${DATE_VOTE}`, '');
  L.push('Écrit par `server/scripts/sources365/voter-identites-espn.mjs` (piste p-365). Ne pas corriger à la main : relancer le script.', '');
  L.push('## Entrées', '');
  for (const [k, f] of [['compact.json', F.compact], ['bilan.json (relevé)', F.releve], ['rencontres-magasin.json', F.magasin], ['alias-sources.json', F.alias], ['tableau-competitions.md', F.tableau], ['espnOdds.js (piste, lu comme texte)', F.espnOdds], ['lignes-nommees-espn.json (piste, à côté du script)', F.nommees]]) L.push(`- ${k} : sha1 ${sha1(f)}`);
  L.push(`- Relevé ESPN : ${releve.jours} jours de New York, du ${releve.debut} au ${releve.fin} ; ${releve.requetes} requêtes ; arrêt : ${releve.arret ?? 'aucun'} ; jours à 1 000 événements ou plus (peut-être coupés) : ${(releve.bilan || []).filter((b) => b.tronque || b.evenements >= 1000).length} ; jours sans réponse 200 : ${(releve.bilan || []).filter((b) => b.statut !== 200).length}.`);
  L.push(`- Magasin : ${nb(magasin.length)} rencontres, dernière date ${derniereDateMagasin}.`);
  L.push(`- Compétitions : ${ligues.size} identifiants ESPN (dont ${[...ligues.values()].filter((x) => x.qualif).length} de qualification européenne) pour ${new Set([...ligues.values()].map((x) => x.ligue)).size} compétitions ; ${liguesControle.length} compétitions à contrôle ESPN au tableau. Écarts entre le tableau et ESPN_ODDS_SLUGS : ${ecartsTableau.length ? ecartsTableau.join(' ; ') : 'aucun'}.`);
  L.push(`- Règle : celle du lot B, inchangée (au moins ${REGLE_VOTE_ESPN.voixMin} voix, au moins ${REGLE_VOTE_ESPN.partMin * 100} %, un pour un, ± ${REGLE_VOTE_ESPN.ecartJours} jour, candidate unique, jumeaux refusés, tour 2 pour les seuls inconnus, alias non votants). Preuve écrite : « ${REGLE_VOTE_ESPN.preuve} ».`, '');

  L.push('## 1. Les rencontres ESPN', '');
  L.push(`- **${nb(evenements.length)} événements** au relevé. Catégories : ${Object.entries(C.categories).map(([k, n]) => `${k} ${nb(n)}`).join(' ; ')}. Identifiants d'événement en double : ${C.idsEnDouble}.`);
  L.push(`- Finies (trois fins qui votent) : ${Object.entries(C.finies).map(([k, n]) => `${k} ${nb(n)}`).join(' ; ')}.`);
  L.push(`- Exclues du vote, par catégorie et statut : ${Object.entries(C.exclues).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} : ${nb(n)}`).join(' ; ')}.`);
  L.push(`- **Rencontres finies des compétitions à contrôle : ${nb(finies)}.** Statut du vote : tour 1 ${nb(tot.tour1)} ; tour 2 ${nb(tot.tour2)} (plus ${nb(tot['tour2-confirme'])} où les deux clubs étaient déjà reconnus) ; sans candidate ${nb(tot.aucune)} (dont ${aucuneApres} après le ${derniereDateMagasin}, dernière date du magasin) ; candidates multiples ${nb(tot.multiple)} ; contredites ${tot.contredite} ; doublons ${tot.doublon}. Hors tableau : ${nb(C.finies['hors tableau'] || 0)} finies (jamais votées) ; sans contrôle : ${nb(C.finies['sans contrôle'] || 0)}.`);
  L.push(`- Fenêtre des rencontres votantes (jour UTC du coup d'envoi) : du ${fenetre.du} au ${fenetre.au} ; au magasin, ± 1 jour : du ${fenetreMag.du} au ${fenetreMag.au}.`);
  L.push(`- **Fins non reconnues** (terminées, mais ni STATUS_FULL_TIME, ni STATUS_FINAL_AET, ni STATUS_FINAL_PEN ; jamais votées) : ${C.nonReconnues.length}. ${Object.entries(nonReconnuesParLigue).map(([k, n]) => `${k} : ${n}`).join(' ; ') || '—'}.`);
  L.push(`- Appariements votants dans le sens inversé (domicile ESPN = extérieur du magasin) : ${sensInverseVote.length}${sensInverseVote.length ? ` (${sensInverseVote.slice(0, 10).map((a) => `${a.r.ligue} ${a.r.date} ${a.r.domicile.nom} – ${a.r.exterieur.nom}`).join(' ; ')})` : ''}.`, '');

  L.push('## 2. Les clubs reconnus', '');
  L.push(`- **${nb(lignes.length)} clubs reconnus**, dont ${nb(reconnusT1)} dès le tour 1. Parts : ${Object.entries(parts).map(([k, n]) => `${k} : ${n}`).join(' ; ')}. Voix : de ${Math.min(...lignes.map((l) => l.voix))} à ${Math.max(...lignes.map((l) => l.voix))}.`);
  L.push(`- **Lignes nommées, hors vote : ${nommees.length}**${nommees.length ? ` : ${nommees.map((l) => `ESPN ${l.idEspn} « ${l.nom_espn} » → ${l.team_id} « ${l.nom_fotmob} » (${l.nommee.decision}, ${l.nommee.date} ; jumeau écarté : ${l.nommee.jumeau_ecarte} ; preuve relue sur ce vote : refusé comme jumeau, ${l.nommee.vote.voix_pour}/${l.nommee.vote.voix})`).join(' ; ')}` : ''}. Table écrite : ${nb(ecrites.length)} lignes, les ${nb(lignes.length)} votées puis les nommées ; les comptes de ce bilan sont ceux du vote seul.`);
  L.push(`- Un pour un sur la table écrite : ${unPourUnViole ? `VIOLÉ (${unPourUnViole})` : 'respecté (aucun identifiant ESPN à deux clubs, aucun club à deux identifiants)'}. Contrôle du tour 2 (décideurs perdus) : ${v.controles.decideursPerdus.length}.`);
  const conflitsUPU = v.final.conflits.filter((c) => c.type === 'un-pour-un');
  const conflitsJ = v.final.conflits.filter((c) => c.type === 'jumeaux');
  L.push(`- **Conflits un pour un : ${conflitsUPU.length}**${conflitsUPU.length ? ` : ${conflitsUPU.map((c) => `${c.teamId} « ${nomFotmob(c.teamId)} » ← ${c.pretendants.map((p) => `ESPN ${p.id365} « ${nomEspn(p.id365)} » ${p.pour}/${p.voix}`).join(' contre ')}`).join(' ; ')}` : ''}.`);
  L.push(`- **Jumeaux du magasin refusés : ${conflitsJ.length}**${conflitsJ.length ? ` : ${conflitsJ.map((c) => `${c.teamId} « ${nomFotmob(c.teamId)} » (jumeau de ${c.jumeaux.join(', ')}) ← ${c.pretendants.map((p) => `ESPN ${p.id365} « ${nomEspn(p.id365)} » ${p.pour}/${p.voix}`).join(', ')}`).join(' ; ')}` : ''}. Paires jumelles au magasin : ${v.jumeaux.length}${v.jumeaux.length ? ` (${v.jumeaux.map((p) => `${p.a} « ${nomFotmob(p.a)} » / ${p.b} « ${nomFotmob(p.b)} » ×${p.n}`).join(' ; ')})` : ''}.`);
  L.push(`- Voix partagées (moins de 90 %) : ${v.final.partages.length}${v.final.partages.length ? ` : ${v.final.partages.map((p) => `ESPN ${p.id365} « ${nomEspn(p.id365)} » ${p.repartition.map((x) => `${x.teamId} « ${nomFotmob(x.teamId)} » ${x.n}`).join(' / ')}`).join(' ; ')}` : ''}.`);
  L.push(`- Identifiants ESPN à moins de 3 voix : ${nb(v.final.insuffisants.length)}.`, '');

  L.push('## 3. Couverture par compétition à contrôle', '');
  L.push(`Clubs de la saison du magasin : rencontres du ${DEBUT} ou après ; pour les ${ANNEE_CIVILE.size} championnats en année civile (${[...ANNEE_CIVILE].join(', ')}), celles du ${DEBUT_CIVILE} ou après. Un club est compté dans chaque compétition où il joue. « Finies » et « appariées » : rencontres ESPN de la compétition.`, '');
  L.push('| compétition | ESPN finies | appariées | clubs de la saison | reconnus | part |', '|---|---|---|---|---|---|');
  for (const l of cov.lignes) {
    const p = parLigue.get(l.ligue) || { finies: 0, apparies: 0 };
    L.push(`| ${l.ligue} | ${p.finies} | ${p.apparies} | ${l.clubs} | ${l.reconnus} | ${pct(l.reconnus, l.clubs)} |`);
  }
  L.push('', `- **Total : ${nb(totCov.reconnus)} / ${nb(totCov.clubs)} (${pct(totCov.reconnus, totCov.clubs)})**, un club compté dans chaque compétition. Clubs distincts : ${nb(distinctsRec.size)} / ${nb(distincts.size)} (${pct(distinctsRec.size, distincts.size)}).`);
  L.push(`- Avec la définition du lot B (rencontres du ${DEBUT} ou après partout) : ${nb(totCovB.reconnus)} / ${nb(totCovB.clubs)} (${pct(totCovB.reconnus, totCovB.clubs)}).`);
  L.push(`- **Compétitions à contrôle sans AUCUN club reconnu : ${cov.aucunReconnu.length}**${cov.aucunReconnu.length ? ` (${cov.aucunReconnu.join(', ')})` : ''} ; dont sans aucun club de saison au magasin : ${cov.sansClub.length}${cov.sansClub.length ? ` (${cov.sansClub.join(', ')})` : ''}.`);
  const faibles = cov.lignes.filter((l) => l.clubs && l.reconnus / l.clubs < 0.9).sort((a, b) => a.reconnus / a.clubs - b.reconnus / b.clubs);
  L.push(`- À 100 % : ${cov.lignes.filter((l) => l.clubs && l.reconnus === l.clubs).length} compétitions. Sous 90 % : ${faibles.length}${faibles.length ? ` — ${faibles.map((l) => `${l.ligue} ${l.reconnus}/${l.clubs} (${pct(l.reconnus, l.clubs)})`).join(' ; ')}` : ''}.`, '');

  L.push('## 4. Les témoins', '');
  L.push('Identifiants fixés AVANT le vote, par le nom et la compétition des deux côtés (`travail-B-espn/d2-temoins.txt`) ; le vote, lui, ne lit aucun nom.', '');
  L.push('| témoin | ESPN | club FotMob attendu | qui | table |', '|---|---|---|---|---|', ...lignesTemoins, '');
  const portLike = lignes.filter((l) => /port/i.test(l.nom_espn) || /port/i.test(l.nom_fotmob));
  L.push(`- Tous les « port… » de la table (nom ESPN ou FotMob) : ${portLike.map((l) => `ESPN ${l.idEspn} « ${l.nom_espn} » → ${l.team_id} « ${l.nom_fotmob} »`).join(' ; ') || '—'}.`);
  const unitedLike = lignes.filter((l) => /united/i.test(l.nom_espn) || /united/i.test(l.nom_fotmob));
  L.push(`- Tous les « united » de la table : ${unitedLike.map((l) => `ESPN ${l.idEspn} « ${l.nom_espn} » → ${l.team_id} « ${l.nom_fotmob} »`).join(' ; ') || '—'}.`);
  const nacLike = lignes.filter((l) => /nacional/i.test(l.nom_espn) || /nacional/i.test(l.nom_fotmob));
  L.push(`- Tous les « nacional » de la table : ${nacLike.map((l) => `ESPN ${l.idEspn} « ${l.nom_espn} » → ${l.team_id} « ${l.nom_fotmob} »`).join(' ; ') || '—'}.`, '');

  L.push('## 5. Les alias « espn » des cotes (jamais votants)', '');
  L.push(`- Alias « id:… » : ${nb(aliasIds.length)} rangées, ${nb(paires.size)} paires distinctes. En rangées : confirmé ${nb(vR['confirmé'])}, contredit ${nb(vR['contredit'])}, non revoté ${nb(vR['non revoté'])}. En paires : confirmé ${nb(vP['confirmé'])}, contredit ${nb(vP['contredit'])}, non revoté ${nb(vP['non revoté'])}.`);
  L.push(`- **ALERTES (paires contredites, rien n'est écrasé) : ${contredits.length}**${contredits.length ? '' : '.'}`);
  for (const x of contredits) L.push(`  - ${x.name} « ${nomEspn(x.id365)} » (${x.league}, preuve « ${x.evidence} ») → alias ${x.team_id} « ${nomFotmob(x.team_id)} » ; vote : ${x.motif}${T.get(x.id365) ? ` (« ${nomFotmob(T.get(x.id365).teamId)} »)` : ''}.`);
  L.push(`- Alias par nom (${nb(aliasEspn.length - aliasIds.length)} rangées), recoupés pour information par le nom ESPN vu dans la même compétition : ${Object.entries(vNoms).map(([k, n]) => `${k} ${nb(n)}`).join(' ; ')}.`);
  for (const x of nomsContredits.slice(0, 40)) L.push(`  - ${x}`);
  if (nomsContredits.length > 40) L.push(`  - … et ${nomsContredits.length - 40} autres (détail).`);
  L.push('');

  L.push('## 6. ESPN contre le magasin, par les clubs reconnus (pour la porte C-3)', '');
  L.push('Pour chaque rencontre ESPN finie d\'une compétition à contrôle dont les deux clubs sont reconnus : la rencontre du magasin de la même compétition, à ± 1 jour, avec les deux clubs à la même place.', '');
  for (const [fam, nom] of [['FULL', 'STATUS_FULL_TIME'], ['AET', 'STATUS_FINAL_AET'], ['PEN', 'STATUS_FINAL_PEN']]) L.push(`- ${nom} : ${Object.entries(conc[fam]).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${nb(n)}`).join(' ; ') || '—'}.`);
  L.push(`- **Le score ESPN d'un match aux tirs au but**, contre la rencontre « afterpenalties » du magasin trouvée par les deux clubs : égal au score du magasin (fin de prolongation, séance exclue) ${penScore.sansSeance} ; égal au score du magasin plus la séance ${penScore.avecSeance} ; autre ${penScore.autre}.`);
  L.push(`- Écarts (${ecarts.length}) :`);
  for (const x of ecarts.slice(0, 60)) L.push(`  - ${x}`);
  if (ecarts.length > 60) L.push(`  - … et ${ecarts.length - 60} autres (détail).`);
  L.push('');

  L.push('## 7. Ce que la porte ne pourra pas contrôler, faute de club reconnu', '');
  L.push(`Rencontres de la saison du magasin (même définition qu'au § 3), dans les compétitions à contrôle : les deux clubs reconnus ${nb(totPorte.deux)} ; un seul ${nb(totPorte.un)} (la règle du club seul de G.5 peut encore servir) ; aucun ${nb(totPorte.aucun)}.`, '');
  L.push('| compétition | deux clubs reconnus | un seul | aucun |', '|---|---|---|---|');
  for (const l of liguesControle) { const p = porte.get(l) || { deux: 0, un: 0, aucun: 0 }; if (p.un || p.aucun) L.push(`| ${l} | ${p.deux} | ${p.un} | ${p.aucun} |`); }
  L.push('', `Les clubs de la saison non reconnus (${Object.values(motifsTrous).reduce((s, n) => s + n, 0)}), par motif : ${Object.entries(motifsTrous).map(([k, n]) => `${k} ${n}`).join(' ; ')}.`, '');
  for (const l of liguesControle) { const t = trousParLigue.get(l); if (t.length) L.push(`- **${l}** (${t.length}) : ${t.join(' ; ')}.`); }
  L.push('');
  fs.writeFileSync(F.bilan, L.join('\n'));

  // --- le détail -----------------------------------------------------------------------------------------------------------
  const resume = {
    date: DATE_VOTE, evenements: evenements.length, categories: C.categories, finies: C.finies, rencontresVotantes: finies,
    statuts: tot, aucuneApres, reconnus: lignes.length, reconnusTour1: reconnusT1, conflitsUnPourUn: conflitsUPU.length,
    jumeaux: conflitsJ.length, partages: v.final.partages.length, insuffisants: v.final.insuffisants.length,
    decideursPerdus: v.controles.decideursPerdus.length, unPourUnViole, couverture: totCov, couvertureB: totCovB,
    clubsDistincts: { reconnus: distinctsRec.size, total: distincts.size }, aucunReconnu: cov.aucunReconnu,
    faibles: faibles.map((l) => `${l.ligue} ${l.reconnus}/${l.clubs}`), alias: { rangees: vR, paires: vP, noms: vNoms },
    nonReconnues: nonReconnuesParLigue, concordance: conc, penScore, sensInverseVote: sensInverseVote.length, porte: totPorte,
    motifsTrous, ecartsTableau, nommees: nommees.map((l) => `${l.idEspn} → ${l.team_id}`), lignesTable: ecrites.length,
    sha1Table: sha1(F.tablePiste)
  };
  if (DETAIL) {
    fs.writeFileSync(DETAIL, JSON.stringify({
      resume,
      statuts: C.rencontres.map((r) => ({ id: r.id, ligue: r.ligue, date: r.date, fin: r.statusText, match: `${r.domicile.id} ${r.domicile.nom} ${r.score.home}-${r.score.away} ${r.exterieur.nom} ${r.exterieur.id}`, ...v.statuts.get(r.id) })),
      conflits: v.final.conflits, partages: v.final.partages,
      insuffisants: v.final.insuffisants.map((x) => ({ ...x, nom: nomEspn(x.id365) })),
      decideursPerdus: v.controles.decideursPerdus, aliasPaires: verdictsPaires, aliasNomsContredits: nomsContredits,
      ecarts, nonReconnues: C.nonReconnues.map((n) => ({ ...n, saisonEspn: saisonEspn.get(n.id) ?? null }))
    }, null, 1) + '\n');
  }
  console.log(JSON.stringify(resume, null, 1));
}
