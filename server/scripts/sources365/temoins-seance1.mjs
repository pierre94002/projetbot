#!/usr/bin/env node
/**
 * temoins-seance1.mjs — les témoins T1 à T12 de la séance 1 du branchement 365Scores (lot 13 « T », 03/12/2026 ;
 * conception C-E1, § 7, § 9, § 13 et annexe F.3 ; consigne-T.md). LANCÉ PAR L'ORCHESTRATEUR, APRÈS I1, jamais par un agent.
 *
 *   node server/scripts/sources365/temoins-seance1.mjs --i1 <dossier d'I1>                    les témoins (vert attendu)
 *   node server/scripts/sources365/temoins-seance1.mjs --i1 <dossier d'I1> --rouge T2 [--rouge "T1 bis"]  un rouge connu
 *   node server/scripts/sources365/temoins-seance1.mjs --i1 <dossier d'I1> --rouges [--i1-temoin-fotmob <dossier>]
 *   options : --avant-base <db>, --avant-runtime <dossier>, --fixtures <dossier>, --seulement T2,T3, --travail <dossier>
 *   (depuis C:\Users\PC\CoteMaster\bac-a-sable\pistes\p-365\code ; mode d'emploi : LISEZMOI-temoins.md)
 *
 * Ce qu'il lit, sans jamais y écrire :
 *  - AVANT : la base et le runtime que l'enveloppe d'I1 recopie (CM_ENVELOPPE_BASE_SOURCE / CM_ENVELOPPE_RUNTIME_SOURCE,
 *    sinon bac-a-sable\mesure-365\magasin-2026-12-02.db et bac-a-sable\mesure-365\runtime), ou --avant-base/--avant-runtime ;
 *  - APRÈS : le dossier d'I1 (enveloppe365.mjs i1Passe365) : base\match-stats.db, runtime-apres\, releve-reseau.jsonl ;
 *  - les réponses enregistrées de server\data\fixtures\365 (T9).
 * Les bases s'ouvrent en LECTURE SEULE. Il REFUSE DE DÉMARRER si une base ou un runtime n'est pas sous
 * %USERPROFILE%\CoteMaster\bac-a-sable, ou est sous OneDrive.
 *
 * Ses fichiers à lui : un dossier neuf <piste>\essais-tmp\temoins-<horodatage>\.
 * Un rouge connu (--rouge Tn) agit sur une COPIE DE COPIE faite ici, jamais sur la copie d'I1 :
 *  - fichiers JSON (calendrier, résultats, relevé, listes 365Scores, fichiers du moteur) : recopiés ici, puis retouchés ;
 *  - base (3,4 Go : une copie par rouge ne tient pas sur ce disque) : les seules rangées touchées sont recopiées dans
 *    <dossier du rouge>\retouches.json, et la lecture de la copie d'I1 (toujours en lecture seule) passe par elles
 *    (rangée remplacée, effacée ou ajoutée) : le même chemin de mesure qu'au vert.
 *
 * Sortie : une ligne par témoin (« vert », « ROUGE » ou « non mesuré », avec la raison), puis sa trace (ce qu'il a compté).
 * Un témoin sans trace, ou dont un compte exigé vaut 0, est « non mesuré », jamais « vert ».
 * Code de sortie : 2 refus de démarrer ; sans rouge, 1 si un témoin est ROUGE ; avec --rouge(s), 3 si un rouge n'a pas
 * rougi ou n'a pas pu être posé.
 *
 * Lot TW (03/12/2026, enquête des cinq rouges d'I1 ; retouches de F.3 proposées dans retouches-F3-H6.md) :
 *  - T1 : les re-programmations par 365Scores (seuls `date` et `matchId` changés, 7 jours au plus, entrée de 365Scores
 *    envoyée à la nouvelle date) listées à part, pas comptées en faute ;
 *  - T4 : les relances d'une adresse « manquant » de la passe b mises à part et listées (une fois chacune), le seuil de 15
 *    sur le reste ;
 *  - T7 : la rangée E1 cherchée comme la fusion apparie (même championnat, ± 1 jour, les deux camps, identifiant puis nom) ;
 *  - T9 : quatre classes sorties des comparables et listées ((a) club hors de B, (b) compétition absente de la liste du jour,
 *    (c) clé périmée, (d) autre manche), le jour décalé de ± 1 jour compté à part et plafonné à 3 %, (b) plafonnée à 10 %.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { teamNamesEqual, teamNamesLikelyMatch } from '../../src/utils/teamNameMatch.js';
import { TABLE_CLUBS_365, LIGNES_NOMMEES_CLUBS_365, clubDe365 } from '../../src/data/sources365/clubs365.js';
import { COMPETITIONS_365, competitionDe365 } from '../../src/data/sources365/competitions365.js';
import { jourUtc365 } from '../../src/data/sources365/identiteDuMatch365.js';
import { cleGelee365, lireCleGelee365 } from '../../src/data/sources365/liensParis365.js';
import { SCRIPT_FUSION_CALENDRIER } from '../../src/data/sources365/calendrier365.js';
import {
  PLAFOND_PASSE_365,
  FEUILLES_PAR_PASSE_365,
  FEUILLES_PREMIERE_PASSE_365,
  PLAFOND_PREMIERE_PASSE_365,
  PLAFOND_JOUR_365
} from '../../src/data/sources365/etapes365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.resolve(ICI, '..', '..');
const CODE = path.dirname(SERVEUR);
const PISTE = path.dirname(CODE);
export const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');

// ---------------------------------------------------------------------------------------------------------------------
// Constantes (conception C-E1 ; consigne-T)
// ---------------------------------------------------------------------------------------------------------------------
export const EMPREINTE_MOTEUR_ATTENDUE = '0b091899d40c8331a771d8c963b033a6f067aecf';
export const EMPREINTE_CANDIDATE_ATTENDUE = 'ae993f5bbe690aa2';
export const DEBUT_365 = '2026-11-30';
export const SOURCE_365 = '365scores';
export const CONTROLES_ECRITS = Object.freeze(['espn', 'non-controle', 'corrige']);
export const HOTE_365 = 'webws.365scores.com';
export const HOTES_REJOUES = Object.freeze([HOTE_365, 'site.api.espn.com']);
export const REQUETES_SECONDE_PASSE_MAX = 15;
export const PART_CLES_MIN = 0.99;
export const VICENZA = 'fotmob-9877';
export const JUMEAU_VICENZA = 'fotmob-145007';
export const RAISON_PASSE_I1 = 'essai I1';
export const RAISON_SECONDE_PASSE_I1 = 'essai I1 (seconde passe)';
export const ECART_DOUBLON_JOURS = 1;
/** Lot TW : l'écart maximal d'une re-programmation (celui de la fusion, NEARBY_DAYS de merge-season-calendar.mjs). */
export const ECART_REPROGRAMMEE_JOURS = 7;
/** Lot TW, T9 : le plafond des jours décalés de ± 1 jour, et celui de la classe (b), en part des comparables. */
export const PART_JOUR_DECALE_MAX = 0.03;
export const PART_COMPETITION_ABSENTE_MAX = 0.1;
/** Lot TW, T9 (d) : l'autre manche est un AUTRE match, donc un autre jour (1 à 7 jours) ; le même jour, c'est une faute. */
export const ECART_AUTRE_MANCHE_JOURS = 7;
export const PLAFONDS = Object.freeze({
  premiere: Object.freeze({ requetes: PLAFOND_PREMIERE_PASSE_365, feuilles: FEUILLES_PREMIERE_PASSE_365 }),
  passe: Object.freeze({ requetes: PLAFOND_PASSE_365, feuilles: FEUILLES_PAR_PASSE_365 }),
  jour: PLAFOND_JOUR_365
});
/** Le rouge connu de T11 : tous les plafonds à 10. */
export const PLAFONDS_A_10 = Object.freeze({ premiere: { requetes: 10, feuilles: 10 }, passe: { requetes: 10, feuilles: 10 }, jour: 10 });
const LIGUES_365 = new Set(COMPETITIONS_365.map((c) => c.league));
const JOUR_MS = 86_400_000;

// ---------------------------------------------------------------------------------------------------------------------
// Petits outils purs
// ---------------------------------------------------------------------------------------------------------------------
const sha1 = (x) => crypto.createHash('sha1').update(x).digest('hex');
export const estJour = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(`${d}T00:00:00Z`));
export const ecartJours = (a, b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / JOUR_MS;
export const decalerJour = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);
const jjmm = (d) => (estJour(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : String(d));
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cleEntree = (e) => e?.id ?? e?.matchId ?? null;
const ajouter = (m, k, v) => {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
};
/** Le nom d'un club réduit à ses lettres et chiffres (accents ôtés), pour comparer deux écritures d'un même nom. */
export const nomCle = (n) =>
  String(n ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
export const cleMatch = (date, home, away) => `${date}|${nomCle(home)}|${nomCle(away)}`;
export const estE1 = (r) => typeof r?.source_ref === 'string' && r.source_ref.startsWith('365:');

/** Le jour d'une entrée de match-results.json : celui de son matchId « web-AAAA-MM-JJ-… », sinon son champ `date`. */
export function dateDuResultat(e) {
  const m = /^web-(\d{4}-\d{2}-\d{2})-/.exec(String(e?.matchId ?? ''));
  if (m && estJour(m[1])) return m[1];
  const d = String(e?.date ?? e?.commenceTime ?? '').slice(0, 10);
  return estJour(d) ? d : null;
}

/** Refus d'un chemin de base ou de runtime : null s'il est sous le bac à sable et hors OneDrive, sinon la raison. */
export function cheminRefuse(p, bac = BAC) {
  if (typeof p !== 'string' || !p.trim()) return 'chemin absent';
  const abs = path.resolve(p);
  if (/onedrive/i.test(abs)) return `${abs} est sous OneDrive`;
  if (!abs.toLowerCase().startsWith(`${path.resolve(bac).toLowerCase()}${path.sep}`)) return `${abs} n'est pas sous ${bac}`;
  return null;
}

/** Un résultat de témoin. `exige` : les comptes qui doivent valoir plus de 0 pour qu'un vert compte. */
export const resultat = (etat, raison, compte = {}, exige = [], exemples = []) => ({ etat, raison, compte, exige, exemples });
export const nonMesure = (raison, compte = {}) => resultat('non mesuré', raison, compte, [], []);

/**
 * La règle de la trace (ajout 4 de la consigne) : un « vert » sans trace (aucun compte, ou un compte qui n'est pas un
 * nombre) ou dont un compte exigé vaut 0 devient « non mesuré » : un vert par une sortie anticipée ne prouve rien.
 */
export function conclure(r) {
  if (!r || typeof r !== 'object' || !['vert', 'ROUGE', 'non mesuré'].includes(r.etat)) return nonMesure('aucun résultat lisible');
  if (r.etat !== 'vert') return r;
  const compte = r.compte && typeof r.compte === 'object' ? r.compte : {};
  const cles = Object.keys(compte);
  if (!cles.length || cles.some((k) => !Number.isFinite(compte[k]))) return { ...r, etat: 'non mesuré', raison: `aucune trace du chemin parcouru (${r.raison})` };
  const vides = (r.exige ?? []).filter((k) => !(compte[k] > 0));
  if (vides.length) return { ...r, etat: 'non mesuré', raison: `trace vide : ${vides.map((k) => `« ${k} »`).join(', ')} = 0 (${r.raison})` };
  return r;
}

/**
 * Les lignes imprimées pour un témoin : la ligne d'état, la trace, au plus 8 exemples, puis la `liste` entière quand le
 * témoin en a une (Reprise 1 : les reports de T1, tous listés avec leur trace).
 */
export function lignesDeSortie(nom, r) {
  const trace = Object.entries(r.compte ?? {}).map(([k, n]) => `${k} = ${n}`).join(' ; ');
  return [
    `${nom.padEnd(7)} ${r.etat.padEnd(11)} ${r.raison}`,
    `        trace : ${trace || '(aucune)'}`,
    ...(r.exemples ?? []).slice(0, 8).map((e) => `        · ${e}`),
    ...(Array.isArray(r.liste) ? r.liste : []).map((e) => `        - ${e}`)
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// Les rangées du magasin : empreinte, retouches (copie de copie), balayage
// ---------------------------------------------------------------------------------------------------------------------
const valeurStable = (v) => (v === undefined ? null : v instanceof Uint8Array ? `blob:${Buffer.from(v).toString('base64')}` : typeof v === 'bigint' ? `bigint:${v}` : v);

/** L'empreinte d'une rangée : sha1 de TOUTES les colonnes données, dans leur ordre (meta, events et JSON compris). */
export function empreinteRangee(r, colonnes) {
  return sha1(JSON.stringify(colonnes.map((c) => valeurStable(r?.[c]))));
}

/** Les rangées lues, passées par les retouches d'un rouge : { remplace: [rangées], efface: [match_key], ajoute: [rangées] }. */
export function* lignesAvecRetouches(lignes, retouches = null) {
  const remplace = new Map((retouches?.remplace ?? []).map((r) => [r.match_key, r]));
  const efface = new Set(retouches?.efface ?? []);
  for (const r of lignes) {
    if (efface.has(r.match_key)) continue;
    yield remplace.get(r.match_key) ?? r;
  }
  for (const r of retouches?.ajoute ?? []) yield r;
}

function legere(r, sourceRef) {
  let identite365 = null;
  let kickoff = null;
  if (sourceRef !== null && typeof r.meta === 'string') {
    try {
      const m = JSON.parse(r.meta);
      identite365 = m?.identite365 ?? null;
      kickoff = m?.kickoff ?? null;
    } catch {
      // meta illisible : sans identité ni heure
    }
  }
  return {
    match_key: r.match_key, date: r.date ?? null, league: r.league ?? null, home_id: r.home_id ?? null, away_id: r.away_id ?? null,
    home_name: r.home_name ?? null, away_name: r.away_name ?? null, home_goals: r.home_goals ?? null, away_goals: r.away_goals ?? null,
    fotmob_id: r.fotmob_id ?? null, updated_at: r.updated_at ?? null, source_ref: sourceRef, controle: r.controle ?? null, identite365, kickoff
  };
}

/**
 * Le balayage des rangées (pur, sur un itérable) : empreintes des rangées FotMob (`source_ref` NULL, ou colonne absente
 * d'une base d'avant la séance) si `colonnes` est donné, toutes les clés, et une forme légère de chaque rangée.
 */
export function balayerLignes(lignes, { colonnes = null, avecSourceRef = true } = {}) {
  const fotmob = new Map();
  const cles = new Set();
  const legeres = [];
  let total = 0;
  let fotmobAvecControle = 0;
  for (const r of lignes) {
    total++;
    cles.add(r.match_key);
    const sr = avecSourceRef ? r.source_ref ?? null : null;
    if (sr === null) {
      if (colonnes) fotmob.set(r.match_key, empreinteRangee(r, colonnes));
      if (r.controle !== undefined && r.controle !== null) fotmobAvecControle++;
    }
    legeres.push(legere(r, sr));
  }
  return { colonnes: colonnes ?? [], fotmob, cles, legeres, total, fotmobAvecControle, avecSourceRef };
}

// ---------------------------------------------------------------------------------------------------------------------
// T1 et T1 bis — le calendrier
// ---------------------------------------------------------------------------------------------------------------------
/** Les identités de B : (compétition, nom FotMob ou 365Scores) → identifiant FotMob, s'il est seul ; sinon par le nom seul. */
export function indexDesNoms(lignes) {
  const parLigue = new Map();
  const parNom = new Map();
  const poser = (m, k, v) => {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k).add(v);
  };
  for (const l of lignes ?? []) {
    if (!l?.team_id) continue;
    for (const n of [l.nom_fotmob, l.nom365, l.nom365_long]) {
      if (!n) continue;
      const k = nomCle(n);
      for (const c of l.competitions ?? []) poser(parLigue, `${c}|${k}`, l.team_id);
      poser(parNom, k, l.team_id);
    }
  }
  return (league, nom) => {
    const k = nomCle(nom);
    const a = parLigue.get(`${league}|${k}`);
    if (a?.size === 1) return [...a][0];
    const b = parNom.get(k);
    return b?.size === 1 ? [...b][0] : null;
  };
}

/** L'entrée du calendrier d'avant dont `c` (créée) est le double : même compétition, ± 1 jour, mêmes deux clubs. */
export function doublonDe(c, avant, identite) {
  if (!estJour(c?.date)) return null;
  const ic = [identite(c.league, c.homeName), identite(c.league, c.awayName)];
  for (const a of avant) {
    if (!a || a.league !== c.league || !estJour(a.date) || ecartJours(a.date, c.date) > ECART_DOUBLON_JOURS) continue;
    const ia = [identite(a.league, a.homeName), identite(a.league, a.awayName)];
    const parIds = ic[0] && ic[1] && ia[0] && ia[1];
    const meme = parIds
      ? (ic[0] === ia[0] && ic[1] === ia[1]) || (ic[0] === ia[1] && ic[1] === ia[0])
      : (teamNamesLikelyMatch(a.homeName, c.homeName) && teamNamesLikelyMatch(a.awayName, c.awayName)) ||
        (teamNamesLikelyMatch(a.homeName, c.awayName) && teamNamesLikelyMatch(a.awayName, c.homeName));
    if (meme) return a;
  }
  return null;
}

const champsChanges = (a, p) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(p ?? {})])].filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(p?.[k]));
const libelleCal = (e) => `${e?.date} ${e?.league} : ${e?.homeName} – ${e?.awayName}`;

/**
 * Reprise 1 (réponse 3 de l'orchestrateur, 03/12) : un report de T1 n'est vert que s'il porte la trace de 365Scores :
 * l'entrée d'après a la source 365scores (merge-season-calendar.mjs l'écrit avec le statut, « Report annoncé ») ET une
 * entrée « postponed » de source 365scores a été envoyée à la fusion pour cette affiche, ce jour-là. Sinon : ROUGE.
 */
export function traceDeReport(a, p, entrees) {
  const memeNom = (x, y) => Boolean(x && y) && (nomCle(x) === nomCle(y) || teamNamesLikelyMatch(x, y));
  const envoyee = (Array.isArray(entrees) ? entrees : []).some(
    (x) => x && x.status === 'postponed' && x.source === SOURCE_365 && x.league === a?.league && x.date === a?.date && memeNom(x.homeName, a?.homeName) && memeNom(x.awayName, a?.awayName)
  );
  const source = p?.source ?? null;
  return { source, envoyee, ok: source === SOURCE_365 && envoyee };
}

const sansScore = (e) => (e?.homeGoals === null || e?.homeGoals === undefined) && (e?.awayGoals === null || e?.awayGoals === undefined);
const memeClub = (x, y) => Boolean(x && y) && (nomCle(x) === nomCle(y) || teamNamesLikelyMatch(x, y));

/**
 * Lot TW (F.3 T1 retouché) : un changement de date vu par 365Scores. `champs` : les champs changés hors `source` et
 * `updatedAt`. Rend null si ce n'est pas un déplacement (des champs autres que `date` et `matchId`, ou pas `date`) ; sinon
 * { ok, ecart, envoyee, raison }. ok = entrée non finie et sans score, avant comme après ; écart de 7 jours au plus ; une
 * entrée « scheduled » de 365Scores, même compétition, même affiche DANS LE MÊME SENS, envoyée à la fusion à la nouvelle date.
 */
export function reprogrammation(a, p, champs, entrees) {
  if (!champs.includes('date') || !champs.every((c) => c === 'date' || c === 'matchId')) return null;
  const ecart = estJour(a?.date) && estJour(p?.date) ? ecartJours(a.date, p.date) : Number.POSITIVE_INFINITY;
  const envoyee = (Array.isArray(entrees) ? entrees : []).some(
    (x) => x && x.source === SOURCE_365 && (x.status ?? 'scheduled') === 'scheduled' && x.league === a?.league && x.date === p?.date && memeClub(x.homeName, a?.homeName) && memeClub(x.awayName, a?.awayName)
  );
  const raisons = [];
  if (a?.status === 'finished' || p?.status === 'finished' || !sansScore(a) || !sansScore(p)) raisons.push('entrée finie ou avec un score');
  if (!(ecart <= ECART_REPROGRAMMEE_JOURS)) raisons.push(`écart de ${Number.isFinite(ecart) ? ecart : '?'} jour(s) > ${ECART_REPROGRAMMEE_JOURS}`);
  if (!envoyee) raisons.push(`aucune entrée « scheduled » de 365Scores de cette affiche, dans ce sens, envoyée à la fusion le ${p?.date}`);
  return { ok: raisons.length === 0, ecart, envoyee, raison: raisons.join(' ; ') };
}

/**
 * T1 (F.3) : le calendrier d'avant, et le même après le VRAI merge-season-calendar.mjs sur une copie.
 * « créées » = les entrées neuves, relues une à une (aucune ne double une entrée d'avant) ; « mises à jour » = changements
 * de `source` seuls (diff sans source ni updatedAt = 0) ; les reports (statut « postponed » venu de 365Scores, § 3.4)
 * comptés à part et TOUS listés (`liste`) avec leur trace, un report sans trace de 365Scores est ROUGE (Reprise 1) ;
 * les re-programmations par 365Scores (`reprogrammation`, lot TW) comptées à part et TOUTES listées, un déplacement qui
 * n'en est pas une (8 jours, aucune entrée de 365Scores à la nouvelle date…) reste une faute « hors source » ;
 * 0 conflit ; 0 entrée finie touchée ; 0 entrée disparue. `entrees` : ce qui a été envoyé à la fusion.
 */
export function mesurerT1({ avant, apres, resume = null, envoyees = 0, entrees = null, identite }) {
  const avantParCle = new Map(avant.filter(Boolean).map((e) => [cleEntree(e), e]));
  const apresParCle = new Map(apres.filter(Boolean).map((e) => [cleEntree(e), e]));
  const creees = apres.filter((e) => e && !avantParCle.has(cleEntree(e)));
  const doublons = [];
  for (const c of creees) {
    const d = doublonDe(c, avant, identite);
    if (d) doublons.push(`créée en double : ${libelleCal(c)} (déjà : ${libelleCal(d)})`);
  }
  let sourceSeule = 0;
  const autres = [];
  const finies = [];
  const disparues = [];
  const reports = [];
  const sansTrace = [];
  const reprogrammees = [];
  for (const [k, a] of avantParCle) {
    const p = apresParCle.get(k);
    if (!p) {
      disparues.push(`disparue : ${libelleCal(a)}`);
      continue;
    }
    if (egal(a, p)) continue;
    if (a.status === 'finished') {
      finies.push(`entrée finie touchée : ${libelleCal(a)} (${champsChanges(a, p).join(', ')})`);
      continue;
    }
    const champs = champsChanges(a, p).filter((c) => c !== 'source' && c !== 'updatedAt');
    if (!champs.length) sourceSeule++;
    else if (p.status === 'postponed' && champs.every((c) => ['status', 'postponedFrom', 'round'].includes(c))) {
      const t = traceDeReport(a, p, entrees);
      const preuve = `source après = ${t.source ?? 'aucune'} ; entrée « postponed » de 365Scores envoyée à la fusion : ${t.envoyee ? 'oui' : 'non'}`;
      reports.push(t.ok ? `report venu de 365Scores : ${libelleCal(a)} → postponed (trace : statut « postponed » envoyé par 365Scores, ${preuve})` : `report SANS trace de 365Scores : ${libelleCal(a)} → postponed (${preuve})`);
      if (!t.ok) sansTrace.push(`report sans trace de 365Scores : ${libelleCal(a)} (${preuve})`);
    } else {
      const rp = reprogrammation(a, p, champs, entrees);
      if (rp?.ok) {
        reprogrammees.push(
          `re-programmée par 365Scores : ${libelleCal(a)} → ${p.date} (écart ${rp.ecart} jour(s) ; matchId ${a.matchId} → ${p.matchId} ; trace : entrée « scheduled » de 365Scores, même affiche, même sens, envoyée à la fusion le ${p.date} : oui)`
        );
      } else autres.push(`mise à jour hors source : ${libelleCal(a)} (${champs.join(', ')} ; après : ${p.date})${rp ? ` — pas une re-programmation : ${rp.raison}` : ''}`);
    }
  }
  const conflits = Number(resume?.conflicts ?? 0) || 0;
  const compte = {
    'entrées avant': avant.length, 'envoyées à la fusion': Array.isArray(entrees) ? entrees.length : envoyees, créées: creees.length, 'créées en double': doublons.length,
    'mises à jour (source seule)': sourceSeule, 'reports (postponed)': reports.length, 'reports sans trace de 365Scores': sansTrace.length,
    're-programmées par 365Scores': reprogrammees.length, 'autres changements': autres.length,
    'finies touchées': finies.length, disparues: disparues.length, conflits
  };
  const fautes = doublons.length + autres.length + finies.length + disparues.length + conflits + sansTrace.length;
  const exemples = [...doublons, ...finies, ...disparues, ...autres, ...sansTrace, ...(conflits ? [`${conflits} conflit(s) de score signalé(s) par la fusion`] : [])];
  const r = resultat(
    fautes ? 'ROUGE' : 'vert',
    fautes
      ? `fusion du calendrier : ${doublons.length} double(s), ${finies.length} finie(s) touchée(s), ${autres.length} changement(s) hors source, ${disparues.length} disparue(s), ${conflits} conflit(s), ${sansTrace.length} report(s) sans trace de 365Scores`
      : `fusion sur copie : ${creees.length} vraie(s) nouvelle(s) affiche(s) relue(s), ${sourceSeule} mise(s) à jour de source seule, ${reports.length} report(s) venu(s) de 365Scores, ${reprogrammees.length} re-programmée(s) par 365Scores${reports.length + reprogrammees.length ? ', listé(e)s ci-dessous' : ''} ; 0 conflit, 0 finie touchée`,
    compte,
    ['entrées avant', 'envoyées à la fusion'],
    exemples
  );
  return { ...r, liste: [...reports, ...reprogrammees] };
}

/**
 * Lot TW, le rouge connu des re-programmations (posé à la main dans la copie fusionnée, comme le double de secours) : deux
 * entrées « scheduled » sans score de nos compétitions, laissées telles quelles par la fusion et dont l'affiche n'a pas été
 * envoyée, déplacées : la première de 8 jours AVEC son entrée de 365Scores à la nouvelle date (ajoutée à `entrees`), la
 * seconde d'un jour SANS entrée. Les deux doivent rester des fautes « hors source ». Rend { calendrier, entrees, poses, texte }.
 */
export function poserDeplacementsT1(avant, fusionne, entrees, { ligues = LIGUES_365 } = {}) {
  const parCle = new Map(fusionne.filter(Boolean).map((e) => [cleEntree(e), e]));
  const affiche = (x) => `${x.league}|${nomCle(x.homeName)}|${nomCle(x.awayName)}`;
  const envoyees = new Set((entrees ?? []).filter(Boolean).map(affiche));
  const libres = [];
  for (const a of avant) {
    if (libres.length >= 2) break;
    // Avec un `id` : sans lui, la clé d'une entrée est son matchId, que le déplacement change (elle paraîtrait disparue).
    if (!a || a.id === undefined || a.id === null || a.status !== 'scheduled' || !sansScore(a) || !estJour(a.date) || !ligues.has(a.league) || envoyees.has(affiche(a))) continue;
    if (libres.some((l) => affiche(l) === affiche(a)) || !egal(a, parCle.get(cleEntree(a)))) continue;
    libres.push(a);
  }
  if (libres.length < 2) return { calendrier: fusionne, entrees, poses: [], texte: 'déplacements NON POSÉS : moins de deux entrées « scheduled » laissées telles quelles par la fusion' };
  const deplacer = (e, n) => {
    const d = decalerJour(e.date, n);
    return { ...e, date: d, matchId: `cal-${d}-${nomCle(e.homeName)}-${nomCle(e.awayName)}` };
  };
  const [huit, sans] = [deplacer(libres[0], 8), deplacer(libres[1], 1)];
  const calendrier = fusionne.map((e) => (e && cleEntree(e) === cleEntree(huit) ? huit : e && cleEntree(e) === cleEntree(sans) ? sans : e));
  const entreeHuit = { date: huit.date, league: huit.league, homeName: huit.homeName, awayName: huit.awayName, status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: SOURCE_365 };
  return {
    calendrier,
    entrees: [...(entrees ?? []), entreeHuit],
    poses: [libelleCal(libres[0]), libelleCal(libres[1])],
    texte: `${libelleCal(libres[0])} déplacée de 8 jours (au ${jjmm(huit.date)}, avec son entrée 365Scores) et ${libelleCal(libres[1])} d'un jour (au ${jjmm(sans.date)}, sans entrée 365Scores), à la main dans la copie fusionnée`
  };
}

/**
 * Ce que calendrier365 a envoyé à la fusion pendant I1, retrouvé dans le calendrier d'après : les entrées « scheduled » et
 * « postponed » de source 365Scores (jamais « finished » : c'est l'écriture 3, T7). Une entrée déplacée pendant I1 (même
 * `id`, autre date, `postponedFrom`) est renvoyée comme la complétude l'envoie : { date ancienne, postponedTo }.
 */
export function entreesDeT1(avant, apres) {
  const avantParCle = new Map(avant.filter(Boolean).map((e) => [cleEntree(e), e]));
  const sortie = [];
  for (const e of apres) {
    if (!e || e.source !== SOURCE_365 || !['scheduled', 'postponed'].includes(e.status)) continue;
    const base = { league: e.league, homeName: e.homeName, awayName: e.awayName, status: e.status, homeGoals: null, awayGoals: null, round: null, source: SOURCE_365 };
    const a = avantParCle.get(cleEntree(e));
    if (e.status === 'scheduled' && a && a.date !== e.date && e.postponedFrom) sortie.push({ ...base, date: a.date, postponedTo: e.date });
    else sortie.push({ ...base, date: e.date });
  }
  return sortie;
}

/**
 * Le rouge connu de T1 : une affiche « scheduled » d'avant envoyée sous ses noms 365Scores (ex. « Reading FC »), que la
 * fusion ne reconnaît pas (aucun nom égal, et pas les deux noms proches) : elle la crée en double. Rend au plus `limite`
 * candidats { cible, entree }.
 */
export function candidatsRougeT1(avant, lignesB, { limite = 5 } = {}) {
  const parNomFotmob = new Map();
  for (const l of lignesB ?? []) if (l?.nom_fotmob && l?.team_id) ajouter(parNomFotmob, l.nom_fotmob, l);
  const ligneDe = (nom, league) => {
    const ls = parNomFotmob.get(nom) ?? [];
    const m = ls.filter((l) => (l.competitions ?? []).includes(league));
    return m.length === 1 ? m[0] : ls.length === 1 ? ls[0] : null;
  };
  // Le nom 365Scores (long d'abord) qui n'est égal à aucun des deux noms FotMob de l'affiche.
  const nom365 = (l, x) => [l?.nom365_long, l?.nom365].find((n) => n && !teamNamesEqual(n, x.homeName) && !teamNamesEqual(n, x.awayName)) ?? null;
  const sortie = [];
  for (const x of avant) {
    if (sortie.length >= limite) break;
    if (!x || x.status !== 'scheduled' || (x.homeGoals !== null && x.homeGoals !== undefined) || !estJour(x.date) || !LIGUES_365.has(x.league)) continue;
    const h = nom365(ligneDe(x.homeName, x.league), x);
    const a = nom365(ligneDe(x.awayName, x.league), x);
    if (!h || !a) continue;
    if (teamNamesLikelyMatch(x.homeName, h) && teamNamesLikelyMatch(x.awayName, a)) continue;
    sortie.push({ cible: x, entree: { date: x.date, league: x.league, homeName: h, awayName: a, status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: SOURCE_365 } });
  }
  return sortie;
}

/**
 * La cible de T1 bis : une entrée « scheduled » sans score, dans nos compétitions, datée de `depuis` ou après, seule de son
 * affiche dans ce sens à 130 jours (la reprise d'un report va jusqu'à 120), et sans entrée de l'un de ces clubs à sa
 * date + 10 jours (la fusion y chercherait l'affiche, dans un sens ou l'autre).
 */
export function cibleT1bis(calendrier, { depuis, decalage = 10, ligues = LIGUES_365 } = {}) {
  const candidats = calendrier
    .filter((x) => x && x.status === 'scheduled' && (x.homeGoals === null || x.homeGoals === undefined) && estJour(x.date) && x.date >= depuis && ligues.has(x.league))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const x of candidats.slice(0, 500)) {
    const nouvelle = decalerJour(x.date, decalage);
    const gene = calendrier.some((y) => {
      if (!y || y === x || y.league !== x.league || !estJour(y.date)) return false;
      const memeAffiche = teamNamesLikelyMatch(y.homeName, x.homeName) && teamNamesLikelyMatch(y.awayName, x.awayName);
      if (memeAffiche && ecartJours(y.date, x.date) <= 130) return true;
      return y.date === nouvelle && [y.homeName, y.awayName].some((n) => teamNamesLikelyMatch(n, x.homeName) || teamNamesLikelyMatch(n, x.awayName));
    });
    if (!gene) return x;
  }
  return null;
}

/** L'entrée que la complétude envoie pour un match retrouvé plus tard (calendrier365.js, entreeDeReport). */
export const entreeDeReportT1bis = (x, nouvelleDate) => ({ date: x.date, postponedTo: nouvelleDate, league: x.league, homeName: x.homeName, awayName: x.awayName, status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: SOURCE_365 });
/** Le rouge connu de T1 bis : la règle d'avant (« chemin normal ») envoie le match à sa nouvelle date, sans postponedTo. */
export const entreeCheminNormalT1bis = (x, nouvelleDate) => ({ date: nouvelleDate, league: x.league, homeName: x.homeName, awayName: x.awayName, status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: SOURCE_365 });

/** T1 bis (F.3) : sur une copie, la cible publiée 10 jours plus tard → 1 déplacée (postponedFrom), 0 créée, 0 fantôme. */
export function mesurerT1bis({ avant, apres, resume = null, cible, nouvelleDate }) {
  const memes = (e) => e && e.league === cible.league && teamNamesEqual(e.homeName, cible.homeName) && teamNamesEqual(e.awayName, cible.awayName);
  const deplacees = apres.filter((e) => memes(e) && e.date === nouvelleDate && e.postponedFrom === cible.date).length;
  const fantomes = apres.filter((e) => memes(e) && e.date === cible.date).length;
  const cles = new Set(avant.filter(Boolean).map(cleEntree));
  const creees = apres.filter((e) => e && !cles.has(cleEntree(e))).length;
  const compte = { 'entrées du calendrier': avant.length, 'déplacées (postponedFrom)': deplacees, créées: creees, 'fantômes à l’ancienne date': fantomes, 'déplacées selon la fusion': Number(resume?.moved ?? 0) || 0 };
  const vert = deplacees === 1 && creees === 0 && fantomes === 0;
  return resultat(
    vert ? 'vert' : 'ROUGE',
    `${libelleCal(cible)} publiée le ${jjmm(nouvelleDate)} : ${deplacees} déplacée(s), ${creees} créée(s), ${fantomes} fantôme(s)`,
    compte,
    ['entrées du calendrier', 'déplacées (postponedFrom)', 'déplacées selon la fusion']
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// T2, T2 bis, T3 — le magasin et les résultats gardés
// ---------------------------------------------------------------------------------------------------------------------
/**
 * T2 (F.3) : l'empreinte de TOUTES les rangées FotMob (source_ref NULL), toutes dates, avant et après, égale à l'octet
 * (0 modifiée, 0 effacée, 0 neuve, 0 qui reçoit un `controle`) ; et 0 rangée créée datée d'avant le 30/11 [rel-22].
 */
export function mesurerT2({ avant, apres, borne = DEBUT_365 }) {
  const modifiees = [];
  const effacees = [];
  const neuves = [];
  for (const [k, e] of avant.fotmob) {
    const f = apres.fotmob.get(k);
    if (f === undefined) effacees.push(k);
    else if (f !== e) modifiees.push(k);
  }
  for (const k of apres.fotmob.keys()) if (!avant.fotmob.has(k)) neuves.push(k);
  const creesAvant = apres.legeres.filter((r) => typeof r.date === 'string' && r.date < borne && !avant.cles.has(r.match_key));
  const cleBorne = `créées avant le ${jjmm(borne)}`;
  const compte = {
    'rangées FotMob avant': avant.fotmob.size, 'rangées FotMob après': apres.fotmob.size, 'colonnes comparées': apres.colonnes.length,
    modifiées: modifiees.length, effacées: effacees.length, 'neuves sans source_ref': neuves.length, 'FotMob avec controle': apres.fotmobAvecControle,
    [cleBorne]: creesAvant.length
  };
  const fautes = modifiees.length + effacees.length + neuves.length + apres.fotmobAvecControle + creesAvant.length;
  const exemples = [
    ...modifiees.map((k) => `modifiée : ${k}`),
    ...effacees.map((k) => `effacée : ${k}`),
    ...neuves.map((k) => `neuve sans source_ref : ${k}`),
    ...creesAvant.map((r) => `créée avant le ${jjmm(borne)} : ${r.match_key} (${r.date}, ${r.source_ref ?? 'sans source_ref'})`)
  ];
  return resultat(
    fautes ? 'ROUGE' : 'vert',
    fautes
      ? `rangées FotMob touchées (${modifiees.length} modifiée(s), ${effacees.length} effacée(s), ${neuves.length} neuve(s), ${apres.fotmobAvecControle} avec controle) ; ${creesAvant.length} créée(s) avant le ${jjmm(borne)}`
      : `empreinte des ${apres.fotmob.size} rangées FotMob égale avant/après (${apres.colonnes.length} colonnes) ; 0 rangée créée avant le ${jjmm(borne)}`,
    compte,
    ['rangées FotMob avant', 'rangées FotMob après', 'colonnes comparées'],
    exemples
  );
}

const clubsCle = (e) => [nomCle(e?.homeName), nomCle(e?.awayName)].sort().join('|');
const libelleRes = (e) => `${dateDuResultat(e) ?? '?'} ${e?.league ?? '?'} : ${e?.homeName} – ${e?.awayName} ${e?.homeGoals ?? '?'}-${e?.awayGoals ?? '?'} (${e?.source ?? '?'})`;

/**
 * T2 bis (F.3) : les entrées de match-results.json d'avant la passe identiques à l'octet, hors ajouts ; 0 paire « un ajout
 * et une autre entrée, mêmes clubs (dans un sens ou l'autre), même compétition, à ± 1 jour ».
 */
export function mesurerT2bis({ avant, apres }) {
  const apresParCle = new Map(apres.filter(Boolean).map((e) => [cleEntree(e), e]));
  const avantCles = new Set(avant.filter(Boolean).map(cleEntree));
  const modifies = [];
  const disparus = [];
  for (const a of avant) {
    if (!a) continue;
    const p = apresParCle.get(cleEntree(a));
    if (!p) disparus.push(`disparu : ${libelleRes(a)}`);
    else if (!egal(a, p)) modifies.push(`modifié : ${libelleRes(a)} → ${libelleRes(p)} (${champsChanges(a, p).join(', ')})`);
  }
  const ajouts = apres.filter((e) => e && !avantCles.has(cleEntree(e)));
  const parClubs = new Map();
  for (const e of apres) {
    const d = dateDuResultat(e);
    if (e && d) ajouter(parClubs, clubsCle(e), { e, d });
  }
  const paires = new Map();
  for (const n of ajouts) {
    const d = dateDuResultat(n);
    if (!d) continue;
    for (const { e, d: d2 } of parClubs.get(clubsCle(n)) ?? []) {
      if (e === n || (e.league ?? null) !== (n.league ?? null) || ecartJours(d, d2) > ECART_DOUBLON_JOURS) continue;
      const k = [cleEntree(n), cleEntree(e)].sort().join(' + ');
      if (!paires.has(k)) paires.set(k, `paire à ± 1 jour : ${libelleRes(n)} / ${libelleRes(e)}`);
    }
  }
  const compte = { 'résultats avant': avant.length, 'résultats après': apres.length, ajouts: ajouts.length, modifiés: modifies.length, disparus: disparus.length, 'paires à ± 1 jour': paires.size };
  const fautes = modifies.length + disparus.length + paires.size;
  return resultat(
    fautes ? 'ROUGE' : 'vert',
    fautes
      ? `résultats gardés : ${modifies.length} modifié(s), ${disparus.length} disparu(s), ${paires.size} paire(s) à ± 1 jour`
      : `les ${avant.length} résultats d'avant identiques à l'octet ; ${ajouts.length} ajout(s), 0 paire à ± 1 jour`,
    compte,
    ['résultats avant'],
    [...disparus, ...modifies, ...paires.values()]
  );
}

/** Les paires de rangées d'une même compétition, mêmes {home_id, away_id} dans un sens ou l'autre, à `ecartMax` jour(s). */
export function pairesProches(legeres, ecartMax = ECART_DOUBLON_JOURS) {
  const groupes = new Map();
  for (const r of legeres) {
    if (!r?.home_id || !r?.away_id || !estJour(r.date)) continue;
    ajouter(groupes, `${r.league}|${[String(r.home_id), String(r.away_id)].sort().join('|')}`, r);
  }
  const paires = [];
  for (const g of groupes.values()) {
    if (g.length < 2) continue;
    g.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length && ecartJours(g[i].date, g[j].date) <= ecartMax; j++) {
        paires.push({ cle: [g[i].match_key, g[j].match_key].sort().join(' + '), a: g[i], b: g[j], avec365: Boolean(g[i].source_ref || g[j].source_ref) });
      }
    }
  }
  return paires;
}

const casCopaChile = (paires) => paires.filter((p) => /chile/i.test(String(p.a.league ?? '')) && p.a.date >= '2026-09-25' && p.a.date <= '2026-09-29').length;

/**
 * T3 (F.3) : 0 paire à ± 1 jour dont une rangée porte un source_ref ; les paires FotMob d'avant (dont le cas réel de la
 * Copa Chile du 27/09, une rencontre rejouée) restent telles quelles.
 */
export function mesurerT3({ avant, apres }) {
  const pApres = pairesProches(apres.legeres);
  const avec365 = pApres.filter((p) => p.avec365);
  const fotmobAvant = new Set(pairesProches(avant.legeres).filter((p) => !p.avec365).map((p) => p.cle));
  const fotmobApres = pApres.filter((p) => !p.avec365);
  const fotmobApresCles = new Set(fotmobApres.map((p) => p.cle));
  const changees = [...[...fotmobAvant].filter((k) => !fotmobApresCles.has(k)), ...[...fotmobApresCles].filter((k) => !fotmobAvant.has(k))];
  const compte = {
    'rangées avec identifiants (après)': apres.legeres.filter((r) => r.home_id && r.away_id).length,
    'rangées 365Scores (après)': apres.legeres.filter(estE1).length,
    'paires avec une rangée 365Scores': avec365.length,
    'paires FotMob avant': fotmobAvant.size,
    'paires FotMob après': fotmobApresCles.size,
    'paires FotMob changées': changees.length,
    'cas Copa Chile 27/09 (après)': casCopaChile(fotmobApres)
  };
  const fautes = avec365.length + changees.length;
  return resultat(
    fautes ? 'ROUGE' : 'vert',
    fautes
      ? `${avec365.length} doublon(s) à ± 1 jour avec une rangée 365Scores ; ${changees.length} paire(s) FotMob changée(s)`
      : `0 doublon à ± 1 jour avec une rangée 365Scores ; les ${fotmobAvant.size} paire(s) FotMob d'avant inchangées`,
    compte,
    ['rangées avec identifiants (après)', 'rangées 365Scores (après)'],
    [...avec365.map((p) => `doublon : ${p.a.date} ${p.a.match_key} (${p.a.source_ref ?? 'FotMob'}) / ${p.b.date} ${p.b.match_key} (${p.b.source_ref ?? 'FotMob'})`), ...changees.map((k) => `paire FotMob changée : ${k}`)]
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Le relevé réseau d'I1 : T4, T6, T11
// ---------------------------------------------------------------------------------------------------------------------
/** Les lignes du relevé (une ligne JSON par appel) ; une ligne illisible est comptée à part. */
export function lireLignesDuReleve(texte) {
  const lignes = [];
  let illisibles = 0;
  for (const l of String(texte ?? '').split('\n')) {
    if (!l.trim()) continue;
    try {
      lignes.push(JSON.parse(l));
    } catch {
      illisibles++;
    }
  }
  return { lignes, illisibles };
}
export const estRequete365 = (l) => l?.hote === HOTE_365 && l?.issue !== 'refuse';
export const estFeuille365 = (l) => estRequete365(l) && String(l?.chemin ?? '').startsWith('/web/game/');
const dans = (t, debut, fin) => typeof t === 'string' && t >= debut && t <= fin;

/** Les passes d'I1 dans refresh-status.json (history) : b = la passe complète, c = la seconde passe (T4). */
export function passesDI1(statut) {
  const h = Array.isArray(statut?.history) ? statut.history : [];
  return { b: h.find((p) => p?.reason === RAISON_PASSE_I1) ?? null, c: h.find((p) => p?.reason === RAISON_SECONDE_PASSE_I1) ?? null };
}

/**
 * Le relevé coupé par passe : avant la première passe enregistrée, les étapes appelées directement (I1 a : la PREMIÈRE
 * passe 365Scores) ; puis chaque passe [startedAt, finishedAt] ; le reste « hors passes ».
 */
export function segmenterReleve(lignes, passes) {
  const ps = passes.filter((p) => p?.debut && p?.fin).sort((a, b) => (a.debut < b.debut ? -1 : 1));
  const segments = [{ nom: 'I1 a (étapes appelées directement, première passe)', premiere: true, lignes: [] }, ...ps.map((p) => ({ nom: p.nom, premiere: false, lignes: [] }))];
  const hors = { nom: 'hors passes', premiere: false, lignes: [] };
  for (const l of lignes) {
    const t = String(l?.t ?? '');
    if (ps.length && t < ps[0].debut) {
      segments[0].lignes.push(l);
      continue;
    }
    const i = ps.findIndex((p) => dans(t, p.debut, p.fin));
    if (i >= 0) segments[i + 1].lignes.push(l);
    else if (!ps.length) segments[0].lignes.push(l);
    else hors.lignes.push(l);
  }
  return hors.lignes.length ? [...segments, hors] : segments;
}

/**
 * T11 (F.3) : le compte réel (le relevé) sous les plafonds de etapes365.js : première passe 450 requêtes et 330 feuilles,
 * les autres 170 et 150, 1 200 par jour UTC ; et une journée en échec n'est jamais sautée (resumeFrom ≤ la première).
 */
export function mesurerT11({ segments, plafonds = PLAFONDS, etapesCalendrier = [] }) {
  const compte = {};
  const fautes = [];
  let total = 0;
  const parJour = new Map();
  for (const s of segments) {
    const req = s.lignes.filter(estRequete365);
    const feuilles = req.filter(estFeuille365).length;
    const p = s.premiere ? plafonds.premiere : plafonds.passe;
    compte[`${s.nom} : requêtes`] = req.length;
    compte[`${s.nom} : feuilles`] = feuilles;
    total += req.length;
    for (const l of req) parJour.set(String(l.t).slice(0, 10), (parJour.get(String(l.t).slice(0, 10)) ?? 0) + 1);
    if (req.length > p.requetes) fautes.push(`${s.nom} : ${req.length} requêtes > ${p.requetes}`);
    if (feuilles > p.feuilles) fautes.push(`${s.nom} : ${feuilles} feuilles > ${p.feuilles}`);
  }
  for (const [j, n] of parJour) if (n > plafonds.jour) fautes.push(`${j} : ${n} requêtes > ${plafonds.jour} par jour`);
  const depassements = fautes.length;
  let enEchec = 0;
  let sautees = 0;
  for (const e of etapesCalendrier) {
    const echecs = (e?.failedDates ?? []).filter(estJour).sort();
    enEchec += echecs.length;
    if (echecs.length && !(typeof e.resumeFrom === 'string' && e.resumeFrom <= echecs[0])) {
      sautees++;
      fautes.push(`${e.passe ?? 'passe'} : journée en échec ${echecs[0]} sautée (repère ${e.resumeFrom ?? 'absent'})`);
    }
  }
  compte['requêtes 365Scores (toutes)'] = total;
  compte['passes lues'] = segments.length;
  compte['étapes calendrier365 lues'] = etapesCalendrier.length;
  compte['plafonds dépassés'] = depassements;
  compte['journées en échec'] = enEchec;
  compte['journées en échec sautées'] = sautees;
  return resultat(
    fautes.length ? 'ROUGE' : 'vert',
    fautes.length ? `budget dépassé ou journée sautée : ${fautes.length} faute(s)` : `${total} requêtes 365Scores, sous les plafonds de chaque passe et du jour ; aucune journée en échec sautée`,
    compte,
    ['requêtes 365Scores (toutes)', 'passes lues'],
    fautes
  );
}

/** L'adresse d'une ligne du relevé : hôte, chemin et paramètres triés (la clé du rejeu d'espion365.mjs). */
export function adresseDe(l) {
  const brut = String(l?.chemin ?? '');
  try {
    const u = new URL(brut, `https://${l?.hote || 'hote.invalide'}`);
    const p = [...u.searchParams.entries()].sort(([a, x], [b, y]) => a.localeCompare(b) || x.localeCompare(y));
    return `${l?.hote ?? ''}${u.pathname}?${p.map(([k, v]) => `${k}=${v}`).join('&')}`;
  } catch {
    return `${l?.hote ?? ''}${brut}`;
  }
}

/**
 * Lot TW (F.3 T4 retouché) : les requêtes 365Scores de la seconde passe (c) en deux parts. À part : la relance d'une adresse
 * « manquant » dans la passe b, CHACUNE UNE FOIS AU PLUS (le rejeu réduit fabrique ces 404, H.5 les relance). Comptées
 * contre le seuil : tout le reste — une adresse demandée une seconde fois dans c, un échec nouveau (« manquant » dans c,
 * pas dans b), une lecture ordinaire.
 */
export function requetesSecondePasse({ lignesB = [], lignesC = [] } = {}) {
  const echecsB = new Set(lignesB.filter((l) => estRequete365(l) && l.issue === 'manquant').map(adresseDe));
  const relancees = new Set();
  const vues = new Map();
  const relances = [];
  const comptees = [];
  const echecsNouveaux = [];
  for (const l of lignesC.filter(estRequete365)) {
    const a = adresseDe(l);
    vues.set(a, (vues.get(a) ?? 0) + 1);
    if (echecsB.has(a) && !relancees.has(a)) {
      relancees.add(a);
      relances.push(l);
      continue;
    }
    comptees.push(l);
    if (l.issue === 'manquant' && !echecsB.has(a)) echecsNouveaux.push(l);
  }
  const doubles = [...vues].filter(([, n]) => n > 1).map(([a, n]) => ({ adresse: a, fois: n }));
  return { echecsB: echecsB.size, relances, comptees, echecsNouveaux, doubles };
}

/**
 * T4 (F.3) : la seconde passe d'I1 ≈ 0 : 0 rangée créée ou modifiée, 0 résultat créé ou mis à jour, 0 mise à jour du
 * calendrier hors vraies nouveautés, et au plus 15 requêtes 365Scores comptées (lot TW : les relances des échecs de la
 * passe b `passe1` à part, listées dans `liste`).
 */
export function mesurerT4({ passe1 = null, passe2, releve, legeres, resultats, calendrier, max = REQUETES_SECONDE_PASSE_MAX }) {
  if (!passe2?.startedAt || !passe2?.finishedAt) return nonMesure(`seconde passe d'I1 introuvable (history de refresh-status.json, raison « ${RAISON_SECONDE_PASSE_I1} »)`);
  const { startedAt: debut, finishedAt: fin } = passe2;
  const lignes = releve.filter((l) => dans(String(l?.t ?? ''), debut, fin));
  const lignesB = passe1?.startedAt && passe1?.finishedAt ? releve.filter((l) => dans(String(l?.t ?? ''), passe1.startedAt, passe1.finishedAt)) : [];
  const parts = requetesSecondePasse({ lignesB, lignesC: lignes });
  const req365 = lignes.filter(estRequete365).length;
  const comptees = parts.comptees.length;
  const reqEspn = lignes.filter((l) => l?.hote === 'site.api.espn.com' && l?.issue !== 'refuse').length;
  const rangees = legeres.filter((r) => estE1(r) && dans(String(r.updated_at ?? ''), debut, fin));
  const resTouches = (resultats ?? []).filter((e) => dans(String(e?.settledAt ?? ''), debut, fin));
  const etapes = Object.fromEntries((passe2.steps ?? []).map((s) => [s.key, s]));
  const merges = [etapes.calendrier365?.details?.merge, etapes.resultats365?.details?.ecritureLointain?.merge].filter(Boolean);
  const somme = (k) => merges.reduce((n, m) => n + (Number(m?.[k]) || 0), 0);
  const calMaj = somme('updated') + somme('moved') + somme('removed');
  const nouveautes = somme('created') + somme('postponed');
  const calDates = (calendrier ?? []).filter((e) => dans(String(e?.updatedAt ?? ''), debut, fin)).length;
  // Le bilan de l'étape resultats365 : une mise à jour du seul `controle` ne touche pas updated_at, elle est comptée ici.
  const bilan = etapes.resultats365?.details?.compte ?? null;
  const ecritures = bilan ? Object.values(bilan.ecrits ?? {}).reduce((n, v) => n + (Number(v) || 0), 0) + (Number(bilan.reprises) || 0) + (Number(bilan.confirmes) || 0) : 0;
  const compte = {
    'étapes 365 lues': ['calendrier365', 'resultats365'].filter((k) => etapes[k]).length,
    'requêtes 365Scores (seconde passe)': req365, 'adresses « manquant » de la passe b': parts.echecsB,
    'relances d’un échec de b (à part)': parts.relances.length, 'requêtes comptées (seuil)': comptees,
    'échecs nouveaux (comptés)': parts.echecsNouveaux.length, 'adresses demandées plus d’une fois': parts.doubles.length, 'requêtes ESPN (seconde passe)': reqEspn,
    'rangées créées ou modifiées': rangees.length, 'résultats créés ou mis à jour': resTouches.length,
    'calendrier mis à jour': calMaj, 'calendrier : nouveautés': nouveautes, 'entrées du calendrier datées de la passe': calDates,
    'écritures au bilan de resultats365': ecritures
  };
  const fautes = [];
  if (comptees > max) fautes.push(`${comptees} requêtes 365Scores comptées > ${max} (${parts.relances.length} relance(s) d’un échec de b mises à part, sur ${req365})`);
  if (rangees.length) fautes.push(`${rangees.length} rangée(s) 365Scores écrite(s) : ${rangees.slice(0, 3).map((r) => r.source_ref).join(', ')}`);
  if (resTouches.length) fautes.push(`${resTouches.length} résultat(s) écrit(s) : ${resTouches.slice(0, 3).map(libelleRes).join(' ; ')}`);
  if (calMaj) fautes.push(`${calMaj} mise(s) à jour du calendrier hors nouveautés`);
  if (ecritures) fautes.push(`${ecritures} écriture(s) au bilan de resultats365 (écrits, reprises, confirmés)`);
  if (calDates > nouveautes) fautes.push(`${calDates} entrée(s) du calendrier réécrite(s) pour ${nouveautes} nouveauté(s)`);
  const r = resultat(
    fautes.length ? 'ROUGE' : 'vert',
    fautes.length
      ? `seconde passe ≠ 0 : ${fautes.join(' ; ')}`
      : `seconde passe ≈ 0 : ${comptees} requête(s) 365Scores comptée(s) (≤ ${max}) et ${parts.relances.length} relance(s) d’un échec de b listée(s) à part, sur ${req365} ; 0 rangée, 0 résultat, 0 mise à jour du calendrier (${nouveautes} nouveauté(s))`,
    compte,
    ['étapes 365 lues'],
    [
      ...fautes,
      ...parts.echecsNouveaux.map((l) => `échec nouveau, compté : ${l.chemin}`),
      ...parts.doubles.map((d) => `adresse demandée ${d.fois} fois dans la seconde passe (comptée dès la 2e) : ${d.adresse}`)
    ]
  );
  return { ...r, liste: parts.relances.map((l) => `relance d’un échec de la passe b, à part : ${l.chemin} (${l.issue} dans la seconde passe)`) };
}

/** T6 (F.0, F.3) : T6b, 0 hôte FotMob et 0 hôte non rejoué dans le relevé d'I1 ; T6a, l'essai unitaire (s'il est donné). */
export function mesurerT6({ lignes, t6a = null }) {
  let fotmob = 0;
  let nonRejoues = 0;
  const parHote = new Map();
  for (const l of lignes) {
    const h = String(l?.hote ?? '(illisible)');
    parHote.set(`${h} (${l?.issue})`, (parHote.get(`${h} (${l?.issue})`) ?? 0) + 1);
    if (/(^|\.)fotmob\.com$/i.test(h)) fotmob++;
    if (!HOTES_REJOUES.includes(l?.hote) || l?.issue === 'refuse') nonRejoues++;
  }
  const compte = { 'lignes du relevé': lignes.length, 'appels FotMob': fotmob, 'hôtes non rejoués': nonRejoues };
  if (t6a) Object.assign(compte, { 'T6a : essais verts': t6a.pass, 'T6a : essais rouges': t6a.fail });
  const fautes = fotmob + nonRejoues + (t6a ? t6a.fail + (t6a.pass > 0 ? 0 : 1) : 0);
  return resultat(
    fautes ? 'ROUGE' : 'vert',
    fautes ? `${fotmob} appel(s) FotMob, ${nonRejoues} hôte(s) non rejoué(s)${t6a ? `, T6a ${t6a.fail} rouge(s)` : ''}` : `0 requête FotMob, 0 hôte non rejoué sur ${lignes.length} appels${t6a ? ` ; T6a ${t6a.pass} essai(s) vert(s)` : ''}`,
    compte,
    t6a ? ['lignes du relevé', 'T6a : essais verts'] : ['lignes du relevé'],
    [...parHote].map(([k, n]) => `${k} : ${n}`)
  );
}

/** T5 (F.3) : les deux empreintes attendues ; le contrôle du gel est à l'orchestrateur. */
export function mesurerT5({ moteur = null, candidate = null, fichiers = 0, absents = 0 } = {}) {
  const compte = { 'fichiers du moteur': fichiers, 'fichiers absents': absents, 'empreintes calculées': (moteur ? 1 : 0) + (candidate ? 1 : 0) };
  const bon = moteur === EMPREINTE_MOTEUR_ATTENDUE && candidate === EMPREINTE_CANDIDATE_ATTENDUE && absents === 0;
  return resultat(
    bon ? 'vert' : 'ROUGE',
    bon
      ? `moteur ${moteur.slice(0, 8)}… et candidate ${candidate} égaux aux attendus ; contrôle du gel (controle-gel-essai3.cjs) : à faire par l'orchestrateur`
      : `empreintes différentes : moteur ${moteur ?? '?'} (attendu ${EMPREINTE_MOTEUR_ATTENDUE}), candidate ${candidate ?? '?'} (attendue ${EMPREINTE_CANDIDATE_ATTENDUE}), ${absents} fichier(s) absent(s)`,
    compte,
    ['fichiers du moteur', 'empreintes calculées']
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// T7, T7 bis — R8 et le trou
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Lot TW (F.3 T7 retouché) : l'appariement d'une entrée (du calendrier ou des résultats) à une rangée E1, comme la fusion
 * apparie : même championnat, jour ± 1 (un match de minuit, T3 voit les doubles), et LES DEUX CAMPS dans le même sens —
 * jamais un seul (piège Port / Portsmouth). Chaque camp : par identifiant de club quand les deux côtés en ont un (l'entrée
 * par `identite(league, nom)`, la table de B ; la rangée par home_id / away_id), et deux identifiants différents ne vont
 * jamais ensemble ; sinon par le nom, égal, puis `teamNamesLikelyMatch` (« nom approché »).
 * Rend une fonction (date, dom, ext, league) → [{ rangee, modes, approche }], les paires sans nom approché d'abord.
 */
export function appariementT7(rangees, identite = null) {
  const parLigue = new Map();
  for (const r of rangees) ajouter(parLigue, r.league ?? '', r);
  const camp = (nom, idRangee, nomRangee, league) => {
    const id = identite && nom ? identite(league, nom) : null;
    if (id && idRangee) return id === idRangee ? 'identifiant' : null;
    if (nomCle(nom) && nomCle(nom) === nomCle(nomRangee)) return 'nom égal';
    return teamNamesLikelyMatch(nom, nomRangee) ? 'nom approché' : null;
  };
  return (date, h, a, league) => {
    if (!estJour(date)) return [];
    const candidats = league == null || league === '' ? rangees : [...(parLigue.get(league) ?? []), ...(parLigue.get('') ?? [])];
    const sortie = [];
    for (const r of candidats) {
      if (!estJour(r.date) || ecartJours(r.date, date) > 1) continue;
      const ch = camp(h, r.home_id, r.home_name, league ?? r.league);
      const ca = ch ? camp(a, r.away_id, r.away_name, league ?? r.league) : null;
      if (ch && ca) sortie.push({ rangee: r, modes: [ch, ca], approche: ch === 'nom approché' || ca === 'nom approché' });
    }
    return sortie.sort((x, y) => Number(x.approche) - Number(y.approche));
  };
}

/**
 * T7 (F.3, R8) : aucune entrée « finished » de source 365Scores au calendrier, ni résultat de source 365Scores, sans
 * rangée E1 au verdict écrit (espn, non-controle ; corrige pour une correction de Pierre), appariée comme la fusion
 * (`appariementT7`, lot TW). Les paires faites par un nom approché sont comptées et TOUTES listées (`liste`).
 */
export function mesurerT7({ calendrier, resultats, legeres, identite = null }) {
  const ecrites = legeres.filter((r) => estE1(r) && CONTROLES_ECRITS.includes(r.controle));
  const apparier = appariementT7(ecrites, identite);
  const approchees = [];
  let appariees = 0;
  const ecrite = (quoi, date, h, a, league) => {
    const m = apparier(date, h, a, league)[0];
    if (!m) return false;
    appariees++;
    if (m.approche) {
      const r = m.rangee;
      approchees.push(`nom approché : ${quoi} ↔ rangée ${r.source_ref} ${r.date} ${r.league ?? '?'} : ${r.home_name} – ${r.away_name} (${r.controle} ; domicile ${m.modes[0]}, extérieur ${m.modes[1]})`);
    }
    return true;
  };
  const finis = (calendrier ?? []).filter((e) => e?.status === 'finished' && e?.source === SOURCE_365);
  const res = (resultats ?? []).filter((e) => e?.source === SOURCE_365);
  const sansCal = finis.filter((e) => !ecrite(`calendrier ${libelleCal(e)}`, e.date, e.homeName, e.awayName, e.league));
  const sansRes = res.filter((e) => {
    const d = dateDuResultat(e);
    return !d || !ecrite(`résultat ${libelleRes(e)}`, d, e.homeName, e.awayName, e.league);
  });
  const compte = {
    'rangées E1': legeres.filter(estE1).length, 'entrées finies 365Scores au calendrier': finis.length, 'résultats 365Scores': res.length,
    'appariés à leur rangée': appariees, 'appariés par nom approché': approchees.length,
    'calendrier sans rangée écrite': sansCal.length, 'résultats sans rangée écrite': sansRes.length
  };
  const fautes = sansCal.length + sansRes.length;
  const r = resultat(
    fautes ? 'ROUGE' : 'vert',
    fautes
      ? `R8 rompue : ${sansCal.length} entrée(s) du calendrier et ${sansRes.length} résultat(s) sans rangée E1 écrite`
      : `R8 : les ${finis.length} entrées finies et les ${res.length} résultats de 365Scores ont leur rangée E1 (espn, non-controle ou corrige) ; ${approchees.length} par un nom approché, listé(s) ci-dessous`,
    compte,
    ['entrées finies 365Scores au calendrier', 'résultats 365Scores'],
    [...sansCal.map((e) => `calendrier sans rangée : ${libelleCal(e)}`), ...sansRes.map((e) => `résultat sans rangée : ${libelleRes(e)}`)]
  );
  return { ...r, liste: approchees };
}

/**
 * T7 bis (F.3, [rel-1]) : un résultat FotMob du trou (du 30/11 au jour d'I1, exclu) sans rangée au magasin d'avant reçoit
 * sa rangée E1 après I1 ; son résultat et son entrée du calendrier restent identiques à l'octet.
 */
export function mesurerT7bis({ resultatsAvant, resultatsApres, calAvant, calApres, legeresAvant, legeresApres, depuis = DEBUT_365, jusqua }) {
  const idx = (rangees) => {
    const m = new Map();
    for (const r of rangees) if (estJour(r.date)) ajouter(m, cleMatch(r.date, r.home_name, r.away_name), r);
    return m;
  };
  const idxAvant = idx(legeresAvant);
  const idxE1 = idx(legeresApres.filter(estE1));
  const trouve = (m, d, h, a) => [-1, 0, 1].some((n) => (m.get(cleMatch(decalerJour(d, n), h, a)) ?? []).length > 0);
  const calIdx = new Map();
  for (const e of calAvant ?? []) if (e && estJour(e.date)) ajouter(calIdx, cleMatch(e.date, e.homeName, e.awayName), e);
  const resApres = new Map((resultatsApres ?? []).filter(Boolean).map((e) => [cleEntree(e), e]));
  const calApresParCle = new Map((calApres ?? []).filter(Boolean).map((e) => [cleEntree(e), e]));
  const cas = (resultatsAvant ?? []).filter((e) => {
    const d = dateDuResultat(e);
    return e && e.source !== SOURCE_365 && d && d >= depuis && (!jusqua || d < jusqua) && !trouve(idxAvant, d, e.homeName, e.awayName);
  });
  let recues = 0;
  let sansCal = 0;
  const changes = [];
  const sansRangee = [];
  for (const e of cas) {
    const d = dateDuResultat(e);
    if (trouve(idxE1, d, e.homeName, e.awayName)) recues++;
    else sansRangee.push(`sans rangée E1 : ${libelleRes(e)}`);
    if (!egal(e, resApres.get(cleEntree(e)))) changes.push(`résultat changé : ${libelleRes(e)}`);
    const entrees = [-1, 0, 1].flatMap((n) => calIdx.get(cleMatch(decalerJour(d, n), e.homeName, e.awayName)) ?? []).filter((c) => (c.league ?? null) === (e.league ?? c.league ?? null));
    if (!entrees.length) sansCal++;
    for (const c of entrees) if (!egal(c, calApresParCle.get(cleEntree(c)))) changes.push(`calendrier changé : ${libelleCal(c)}`);
  }
  const compte = { 'résultats FotMob du trou sans rangée': cas.length, 'rangée E1 reçue': recues, 'résultat ou calendrier changé': changes.length, 'sans entrée au calendrier': sansCal };
  const rouge = cas.length > 0 && (recues === 0 || changes.length > 0);
  return resultat(
    rouge ? 'ROUGE' : 'vert',
    rouge
      ? `trou : ${recues} rangée(s) E1 reçue(s) sur ${cas.length} ; ${changes.length} résultat(s) ou entrée(s) du calendrier changé(s)`
      : `trou : ${recues} des ${cas.length} résultats FotMob sans rangée ont reçu leur rangée E1 ; résultats et calendrier inchangés à l'octet`,
    compte,
    ['résultats FotMob du trou sans rangée', 'rangée E1 reçue'],
    [...changes, ...sansRangee]
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// T9, T10 — clés gelées et identités
// ---------------------------------------------------------------------------------------------------------------------
/** Les matchs d'une liste 365Scores enregistrée ({ games: [...] } ou un tableau). */
/** Les clés gelées des 7 jours (T9), une ligne par clé, avec sa compétition (lot TW : la classe (b) en a besoin). */
export const REQUETE_GELEES_T9 = 'SELECT fixture_key AS cle, MIN(date) AS date, MIN(league) AS league FROM engine_picks WHERE date >= ? AND date < ? GROUP BY fixture_key';

export const jeuxDe = (liste) => (Array.isArray(liste) ? liste : Array.isArray(liste?.games) ? liste.games : []);

/**
 * Les clés « fotmob:dom|ext|jour » calculées avec 365Scores : identifiants FotMob de B, jour UTC de startTime. Lot TW :
 * `presence` compte les matchs de chaque compétition suivie par jour UTC (« league|jour », clubs de B ou non), pour la
 * classe (b) de T9.
 */
export function clesDe365(jeux, { competitionDe = competitionDe365, clubDe = clubDe365, jourUtc = jourUtc365 } = {}) {
  const vus = new Set();
  const cles = new Set();
  const parPaire = new Map();
  const presence = new Map();
  let horsTable = 0;
  let horsCompetitions = 0;
  for (const g of jeux) {
    if (g?.id !== undefined && g?.id !== null) {
      if (vus.has(String(g.id))) continue;
      vus.add(String(g.id));
    }
    const competition = competitionDe(g?.competitionId);
    if (!competition) {
      horsCompetitions++;
      continue;
    }
    const h = clubDe(g?.homeCompetitor?.id)?.teamId;
    const a = clubDe(g?.awayCompetitor?.id)?.teamId;
    const d = jourUtc(g?.startTime);
    if (d && competition.league) presence.set(`${competition.league}|${d}`, (presence.get(`${competition.league}|${d}`) ?? 0) + 1);
    if (!h || !a || !d) {
      horsTable++;
      continue;
    }
    cles.add(cleGelee365(h, a, d));
    ajouter(parPaire, `${h}|${a}`, d);
  }
  return { cles, parPaire, presence, horsTable, horsCompetitions, matchs: vus.size };
}

/**
 * T9 (§ 9, F.3 ; retouché au lot TW) : pour les matchs des 7 jours à venir, la clé calculée avec 365Scores (B + jour UTC
 * de startTime) égale la clé gelée (gelPronostics.js, « fotmob:dom|ext|jour »). Seuls les jours dont une liste 365Scores
 * est lue sont comparés. Sortent des comparables, CHAQUE clé listée et chaque classe comptée dans la trace :
 *  (a) un club hors de B (`idsB`) : la clé ne peut pas exister chez 365Scores ;
 *  (b) une compétition suivie absente de la liste du jour (0 match d'elle ce jour-là dans les listes enregistrées,
 *      `presence`), listée par compétition et par jour ; plus de 10 % des comparables rend ROUGE ;
 *  (c) une clé périmée : la même affiche, même sens, a une autre clé gelée qui, elle, est égale à une clé 365Scores ;
 *  (d) l'autre manche : 365Scores a l'affiche en sens inverse un AUTRE jour (1 à 7 jours ; le même jour, c'est une faute).
 * Comptés à part et listés : les jours décalés de ± 1 jour (même sens, sans clé gelée à la date 365Scores), plafonnés à
 * 3 % des comparables. Le reste : égalité stricte au moins 99 fois sur 100 ; toute clé non égale y est une faute listée.
 */
export function mesurerT9({
  gelees, cles365, parPaire, joursAvecListe, idsB = null, presence = null, ligues = LIGUES_365, part = PART_CLES_MIN,
  plafondDecale = PART_JOUR_DECALE_MAX, plafondAbsente = PART_COMPETITION_ABSENTE_MAX
}) {
  let nom = 0;
  let sansListe = 0;
  let egales = 0;
  const lues = [];
  const geleesParPaire = new Map();
  for (const g of gelees) {
    const k = lireCleGelee365(g?.cle);
    if (!k) {
      nom++;
      continue;
    }
    ajouter(geleesParPaire, `${k.homeId}|${k.awayId}`, k.date);
    if (!joursAvecListe.has(k.date)) {
      sansListe++;
      continue;
    }
    lues.push({ g, k });
  }
  const classeA = [];
  const classeB = new Map();
  const classeC = [];
  const classeD = [];
  const decales = [];
  const fautes = [];
  for (const { g, k } of lues) {
    if (cles365.has(g.cle)) {
      egales++;
      continue;
    }
    const paire = `${k.homeId}|${k.awayId}`;
    const horsB = idsB ? [k.homeId, k.awayId].filter((id) => !idsB.has(id)) : [];
    if (horsB.length) {
      classeA.push(`(a) club hors de B : ${g.cle} (${horsB.join(', ')} hors de B)`);
      continue;
    }
    const jumelle = (geleesParPaire.get(paire) ?? []).find((j) => j !== k.date && cles365.has(cleGelee365(k.homeId, k.awayId, j)));
    if (jumelle) {
      classeC.push(`(c) clé périmée : ${g.cle} (la clé gelée ${cleGelee365(k.homeId, k.awayId, jumelle)} est égale à une clé 365Scores)`);
      continue;
    }
    // Même sens, à ± 1 jour : il n'y a pas de clé gelée à cette date (elle serait égale, donc en (c) juste au-dessus).
    const dates = parPaire.get(paire) ?? [];
    const aUnJour = dates.filter((j) => ecartJours(j, k.date) === 1);
    if (aUnJour.length) {
      decales.push(`jour décalé (± 1 jour) : ${g.cle} (365Scores : ${aUnJour.join(', ')})`);
      continue;
    }
    const inverses = parPaire.get(`${k.awayId}|${k.homeId}`) ?? [];
    const manche = inverses.filter((j) => ecartJours(j, k.date) >= 1 && ecartJours(j, k.date) <= ECART_AUTRE_MANCHE_JOURS);
    if (manche.length) {
      classeD.push(`(d) autre manche : ${g.cle} (365Scores : ${k.awayId}|${k.homeId} le ${manche.join(', ')})`);
      continue;
    }
    const league = g?.league ?? null;
    const ceJour = presence && league ? presence.get(`${league}|${k.date}`) ?? 0 : null;
    if (ceJour === 0 && ligues.has(league)) {
      ajouter(classeB, `${league}|${k.date}`, g.cle);
      continue;
    }
    if (inverses.includes(k.date)) fautes.push(`sens inversé le même jour : ${g.cle} (365Scores : ${k.awayId}|${k.homeId}|${k.date})`);
    else if (dates.length) fautes.push(`jour décalé de plus d’un jour : ${g.cle} (365Scores : ${dates.join(', ')})`);
    else fautes.push(`absente chez 365Scores : ${g.cle} (${league ?? 'compétition inconnue'} : ${ceJour ?? '?'} match(s) de cette compétition ce jour-là)`);
  }
  const nbB = [...classeB.values()].reduce((n, l) => n + l.length, 0);
  const duJour = lues.length;
  const comparables = duJour - classeA.length - nbB - classeC.length - classeD.length;
  const reste = comparables - decales.length;
  const taux = reste > 0 ? egales / reste : 0;
  const pc = (x) => (x * 100).toFixed(1);
  const rouges = [];
  if (!(reste > 0)) rouges.push('aucune clé à comparer strictement');
  else if (!(taux >= part)) rouges.push(`${egales} clé(s) égale(s) sur ${reste} (${pc(taux)} % < ${part * 100} %)`);
  if (decales.length > plafondDecale * comparables) rouges.push(`${decales.length} jour(s) décalé(s) sur ${comparables} comparable(s) (${pc(comparables ? decales.length / comparables : 1)} % > ${plafondDecale * 100} %)`);
  if (nbB > plafondAbsente * comparables) rouges.push(`(b) ${nbB} clé(s) d’une compétition absente de la liste du jour pour ${comparables} comparable(s) (${pc(comparables ? nbB / comparables : 1)} % > ${plafondAbsente * 100} %)`);
  const compte = {
    'clés gelées (7 jours)': gelees.length, 'clés « nom: »': nom, 'jours sans liste': sansListe, 'jours comparés': joursAvecListe.size, 'clés des jours comparés': duJour,
    '(a) club hors de B': classeA.length, '(b) compétition absente de la liste du jour': nbB, '(c) clé périmée': classeC.length, '(d) autre manche': classeD.length,
    comparables, 'jour décalé (± 1 jour)': decales.length, 'reste (égalité stricte)': reste, égales: egales, 'non égales (fautes)': fautes.length
  };
  const bilan = `${egales} clé(s) égale(s) sur ${reste} (${pc(taux)} %, seuil ${part * 100} %) ; ${decales.length} jour(s) décalé(s) sur ${comparables} comparable(s) (plafond ${plafondDecale * 100} %) ; hors comparables, listées : (a) ${classeA.length}, (b) ${nbB} (plafond ${plafondAbsente * 100} %), (c) ${classeC.length}, (d) ${classeD.length}`;
  const r = resultat(rouges.length ? 'ROUGE' : 'vert', rouges.length ? `${rouges.join(' ; ')} — ${bilan}` : bilan, compte, ['comparables', 'jours comparés'], fautes);
  const lignesB = [...classeB].map(([cle, l]) => {
    const [lg, jour] = [cle.slice(0, cle.lastIndexOf('|')), cle.slice(cle.lastIndexOf('|') + 1)];
    return `(b) compétition absente de la liste du jour : ${lg} le ${jour} (0 match dans les listes enregistrées ; ${l.length} clé(s) gelée(s) en attente) : ${l.join(', ')}`;
  });
  return { ...r, liste: [...decales, ...lignesB, ...classeC, ...classeD, ...classeA] };
}

/**
 * T10 (F.3, [rel-3]) : 0 rangée E1 avec un club hors de la table de B, hors rapprochement par le calendrier ; Vicenza sous
 * fotmob-9877 ; 0 rangée neuve sous fotmob-145007.
 */
export function mesurerT10({ legeres, idsB, vrai = VICENZA, jumeau = JUMEAU_VICENZA }) {
  const e1 = legeres.filter(estE1);
  const hors = e1.filter((r) => r.identite365 !== 'calendrier' && (!idsB.has(r.home_id) || !idsB.has(r.away_id)));
  const rapprochees = e1.filter((r) => r.identite365 === 'calendrier').length;
  const vicenza = e1.filter((r) => r.home_id === vrai || r.away_id === vrai).length;
  const jumeaux = e1.filter((r) => r.home_id === jumeau || r.away_id === jumeau);
  const compte = { 'rangées E1': e1.length, 'hors de la table B (hors rapprochement)': hors.length, 'rapprochées par le calendrier': rapprochees, [`Vicenza sous ${vrai}`]: vicenza, [`sous ${jumeau}`]: jumeaux.length };
  const fautes = hors.length + jumeaux.length;
  return resultat(
    fautes ? 'ROUGE' : 'vert',
    fautes ? `${hors.length} rangée(s) hors de la table B, ${jumeaux.length} sous le jumeau ${jumeau}` : `les ${e1.length} rangées E1 ont leurs deux clubs dans B (ou rapprochés) ; ${vicenza} Vicenza sous ${vrai}, 0 sous ${jumeau}`,
    compte,
    ['rangées E1'],
    [...hors.map((r) => `hors de B : ${r.source_ref} ${r.date} ${r.home_name} (${r.home_id}) – ${r.away_name} (${r.away_id})`), ...jumeaux.map((r) => `jumeau : ${r.source_ref} ${r.date} ${r.home_name} – ${r.away_name}`)]
  );
}

// =====================================================================================================================
// Ce qui suit lit les copies (bases en lecture seule, fichiers) : lancé par l'orchestrateur seulement.
// =====================================================================================================================
async function ouvrirLecture(chemin, { immuable = false } = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  // Une source jamais écrite (sans -wal) s'ouvre « immutable » : SQLite ne pose alors ni -shm ni -wal à côté d'elle.
  if (immuable && !fs.existsSync(`${chemin}-wal`)) {
    try {
      return new DatabaseSync(new URL(`${pathToFileURL(chemin).href}?immutable=1`), { readOnly: true });
    } catch {
      // ce Node ne prend pas une adresse : l'ouverture ordinaire, en lecture seule
    }
  }
  return new DatabaseSync(chemin, { readOnly: true });
}
const colonnesDe = (db) => db.prepare('PRAGMA table_info(matches)').all().map((c) => c.name);
const lireRangee = (db, cle) => {
  const r = db.prepare('SELECT * FROM matches WHERE match_key = ?').get(cle);
  return r ? { ...r } : null;
};
function retoucherMeta(meta) {
  if (typeof meta === 'string') {
    try {
      const m = JSON.parse(meta);
      if (m && typeof m === 'object' && !Array.isArray(m)) return JSON.stringify({ ...m, temoin: 'retouche d’un rouge connu' });
    } catch {
      // meta qui n'est pas un objet JSON
    }
    return `${meta} `;
  }
  return JSON.stringify({ temoin: 'retouche d’un rouge connu' });
}

function lancerEssai(fichier) {
  const r = spawnSync(process.execPath, ['--test', fichier], { cwd: CODE, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const pass = Number(/ℹ pass (\d+)/.exec(r.stdout ?? '')?.[1] ?? 0);
  const fail = Number(/ℹ fail (\d+)/.exec(r.stdout ?? '')?.[1] ?? (r.status === 0 ? 0 : 1));
  return { pass, fail, code: r.status };
}

/** Le VRAI merge-season-calendar.mjs sur une copie écrite dans `dossier` → { resume, calendrier } ou { erreur }. */
export function fusionnerSurCopie({ calendrier, entrees, dossier }) {
  const copie = path.join(dossier, 'season-calendar.json');
  const fichierEntrees = path.join(dossier, 'entrees-365.json');
  fs.writeFileSync(copie, JSON.stringify(calendrier, null, 2));
  fs.writeFileSync(fichierEntrees, JSON.stringify(entrees, null, 2));
  const r = spawnSync(process.execPath, [SCRIPT_FUSION_CALENDRIER, copie, fichierEntrees], { cwd: CODE, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { erreur: `merge-season-calendar.mjs, code ${r.status} : ${String(r.stderr || r.error?.message || '').slice(-400)}` };
  const derniere = String(r.stdout ?? '').trim().split('\n').filter(Boolean).at(-1) ?? '';
  try {
    return { resume: JSON.parse(derniere), calendrier: JSON.parse(fs.readFileSync(copie, 'utf8')) };
  } catch (e) {
    return { erreur: `bilan de la fusion illisible (${e.message}) : ${derniere.slice(0, 200)}` };
  }
}

const CODE_T5 = [
  'const ev = await import(process.env.CM_T5_MODULE);',
  'const racine = process.env.CM_T5_RACINE;',
  'const code = ev.empreinteDuCode({ racine, rafraichir: true });',
  'const candidate = ev.empreinteDeLaCandidate(ev.CANDIDATE_EN_ESSAI, { racine });',
  'const valeurs = Object.values(code.fichiers);',
  "console.log(JSON.stringify({ moteur: code.empreinte, candidate, fichiers: valeurs.length, absents: valeurs.filter((v) => v === 'absent').length, liste: ev.fichiersDuMoteur({ racine }) }));"
].join('\n');

function calculerEmpreintes(racine) {
  const module = pathToFileURL(path.join(SERVEUR, 'src', 'core', 'engine', 'engineVersions.js')).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', CODE_T5], { cwd: CODE, encoding: 'utf8', env: { ...process.env, CM_T5_MODULE: module, CM_T5_RACINE: racine }, maxBuffer: 16 * 1024 * 1024 });
  const derniere = String(r.stdout ?? '').trim().split('\n').filter(Boolean).at(-1) ?? '';
  try {
    return JSON.parse(derniere);
  } catch {
    return { erreur: `code ${r.status} : ${String(r.stderr || derniere).slice(-400)}` };
  }
}

function creerContexte(o) {
  const cache = new Map();
  const memo = (k, f) => {
    if (!cache.has(k)) cache.set(k, f());
    return cache.get(k);
  };
  const ctx = {
    o,
    json: (quel, nom) =>
      memo(`json:${quel}:${nom}`, () => {
        const f = path.join(quel === 'avant' ? o.avantRuntime : o.apresRuntime, nom);
        return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
      }),
    base: (quel) => memo(`base:${quel}`, () => ouvrirLecture(quel === 'avant' ? o.avantBase : o.apresBase, { immuable: quel === 'avant' })),
    colonnes: () =>
      memo('colonnes', async () => {
        const a = colonnesDe(await ctx.base('avant'));
        const b = new Set(colonnesDe(await ctx.base('apres')));
        return a.filter((c) => b.has(c));
      }),
    /** Le balayage d'une base : complet (empreintes) au vert, mis en cache ; un rouge relit la copie d'I1 par ses retouches. */
    scan: async (quel, { retouches = null, empreintes = true } = {}) => {
      const faire = async () => {
        const db = await ctx.base(quel);
        const cols = colonnesDe(db);
        const choix = empreintes ? '*' : ['match_key', 'date', 'league', 'home_id', 'away_id', 'home_name', 'away_name', 'home_goals', 'away_goals', 'fotmob_id', 'updated_at', 'meta', ...cols.filter((c) => c === 'source_ref' || c === 'controle')].join(', ');
        const lignes = lignesAvecRetouches(db.prepare(`SELECT ${choix} FROM matches`).iterate(), retouches);
        return balayerLignes(lignes, { colonnes: empreintes ? await ctx.colonnes() : null, avecSourceRef: cols.includes('source_ref') });
      };
      return retouches ? faire() : memo(`scan:${quel}`, faire);
    },
    releve: () => memo('releve', () => lireLignesDuReleve(fs.readFileSync(o.releve, 'utf8')).lignes),
    passes: () => memo('passes', () => passesDI1(ctx.json('apres', 'refresh-status.json'))),
    jourI1: () =>
      memo('jour', () => {
        const d = String(ctx.passes().b?.startedAt ?? ctx.json('apres', 'bascule-365.json')?.basculeLe ?? '').slice(0, 10);
        return estJour(d) ? d : null;
      }),
    dossier: (nom) => {
      const d = path.join(o.travail, nom.replace(/\s+/g, '-'));
      fs.mkdirSync(d, { recursive: true });
      return d;
    },
    /** Les retouches d'un rouge, écrites dans son dossier (la copie de copie des rangées touchées). */
    retouches: (nom, retouches) => {
      fs.writeFileSync(path.join(ctx.dossier(nom), 'retouches.json'), JSON.stringify(retouches, null, 1));
      return retouches;
    },
    fermer: async () => {
      for (const [k, v] of cache) {
        if (!k.startsWith('base:')) continue;
        try {
          (await v).close();
        } catch {
          // déjà fermée
        }
      }
    }
  };
  return ctx;
}

const premiereE1 = (legeres, preferee = '2026-12-01', filtre = () => true) => legeres.find((r) => estE1(r) && r.date === preferee && filtre(r)) ?? legeres.find((r) => estE1(r) && filtre(r)) ?? null;

// --- Les témoins : chacun (ctx, { rouge }) → résultat ; avec `rouge`, sa copie de copie, sa retouche, et sa mesure -----
async function temoinT1(ctx, { rouge }) {
  const avant = ctx.json('avant', 'season-calendar.json');
  const apres = ctx.json('apres', 'season-calendar.json');
  if (!Array.isArray(avant) || !Array.isArray(apres)) return nonMesure('season-calendar.json absent ou illisible (avant ou après I1)');
  const entrees = entreesDeT1(avant, apres);
  const identite = indexDesNoms([...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365]);
  if (!rouge) {
    const f = fusionnerSurCopie({ calendrier: avant, entrees, dossier: ctx.dossier('T1') });
    if (f.erreur) return nonMesure(f.erreur);
    return mesurerT1({ avant, apres: f.calendrier, resume: f.resume, entrees, identite });
  }
  const dossier = ctx.dossier('rouge-T1');
  let fusion = null;
  let envoyeesRouge = entrees;
  let pose = null;
  for (const c of candidatsRougeT1(avant, [...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365])) {
    const f = fusionnerSurCopie({ calendrier: avant, entrees: [...entrees, c.entree], dossier });
    if (f.erreur) return nonMesure(f.erreur);
    if (!f.calendrier.some((e) => e && e.date === c.entree.date && e.homeName === c.entree.homeName && e.awayName === c.entree.awayName)) continue;
    fusion = f;
    envoyeesRouge = [...entrees, c.entree];
    pose = `${libelleCal(c.cible)} envoyée sous ses noms 365Scores (${c.entree.homeName} – ${c.entree.awayName}), créée par la fusion`;
    break;
  }
  if (!fusion) {
    // Aucune affiche dont les deux noms 365Scores échappent à la fusion : le double est posé à la main dans la copie fusionnée.
    const f = fusionnerSurCopie({ calendrier: avant, entrees, dossier });
    if (f.erreur) return nonMesure(f.erreur);
    const x = avant.find((e) => e && e.status === 'scheduled' && estJour(e.date) && LIGUES_365.has(e.league));
    if (!x) return nonMesure('rouge non posé : aucune entrée « scheduled » dans nos compétitions');
    const double = { ...x, id: 'temoin-T1', matchId: `cal-${x.date}-temoin-t1`, homeName: `${x.homeName} FC`, source: SOURCE_365 };
    fusion = { resume: f.resume, calendrier: [...f.calendrier, double] };
    pose = `la fusion reconnaît les noms 365Scores des affiches essayées : double « ${double.homeName} – ${double.awayName} » posé à la main dans la copie`;
  }
  // Lot TW : les deux déplacements qui ne sont PAS des re-programmations (8 jours ; sans entrée de 365Scores), à la main.
  const d = poserDeplacementsT1(avant, fusion.calendrier, envoyeesRouge);
  fs.writeFileSync(path.join(dossier, 'season-calendar.json'), JSON.stringify(d.calendrier, null, 2));
  const relu = JSON.parse(fs.readFileSync(path.join(dossier, 'season-calendar.json'), 'utf8'));
  const r = mesurerT1({ avant, apres: relu, resume: fusion.resume, entrees: d.entrees, identite });
  const vus = d.poses.filter((l) => (r.exemples ?? []).some((e) => e.startsWith(`mise à jour hors source : ${l} (`)));
  return { ...r, pose: `${pose} ; ${d.texte}`, complet: r.compte['créées en double'] >= 1 && d.poses.length === 2 && vus.length === 2 };
}

async function temoinT1bis(ctx, { rouge }) {
  const cal = ctx.json('apres', 'season-calendar.json');
  const jour = ctx.jourI1();
  if (!Array.isArray(cal) || !jour) return nonMesure('calendrier d’après I1 ou jour d’I1 illisible');
  const cible = cibleT1bis(cal, { depuis: jour });
  if (!cible) return nonMesure('aucune entrée « scheduled » utilisable (seule de son affiche à 130 jours, dans nos compétitions)');
  const nouvelle = decalerJour(cible.date, 10);
  const entree = rouge ? entreeCheminNormalT1bis(cible, nouvelle) : entreeDeReportT1bis(cible, nouvelle);
  const f = fusionnerSurCopie({ calendrier: cal, entrees: [entree], dossier: ctx.dossier(rouge ? 'rouge-T1-bis' : 'T1-bis') });
  if (f.erreur) return nonMesure(f.erreur);
  const r = mesurerT1bis({ avant: cal, apres: f.calendrier, resume: f.resume, cible, nouvelleDate: nouvelle });
  return rouge ? { ...r, pose: `${libelleCal(cible)} envoyée au ${jjmm(nouvelle)} par le chemin normal (sans postponedTo)` } : r;
}

async function temoinT2(ctx, { rouge }) {
  const avant = await ctx.scan('avant');
  if (!rouge) return mesurerT2({ avant, apres: await ctx.scan('apres') });
  const s = await ctx.scan('apres');
  const db = await ctx.base('apres');
  const fot = s.legeres.find((r) => r.source_ref === null && r.date === '2026-12-01') ?? s.legeres.find((r) => r.source_ref === null && String(r.date) >= DEBUT_365);
  const e1 = premiereE1(s.legeres);
  if (!fot || !e1) return nonMesure('rouge non posé : il faut une rangée FotMob récente et une rangée E1');
  const rf = lireRangee(db, fot.match_key);
  rf.meta = retoucherMeta(rf.meta);
  const re = { ...lireRangee(db, e1.match_key), match_key: `${e1.match_key}|temoin-T2`, date: '2026-11-29' };
  const retouches = ctx.retouches('rouge-T2', { remplace: [rf], efface: [], ajoute: [re] });
  const r = mesurerT2({ avant, apres: await ctx.scan('apres', { retouches }) });
  return { ...r, pose: `rangée FotMob ${fot.match_key} (${fot.date}) retouchée (meta) ; rangée E1 ${re.match_key} créée au 29/11`, complet: r.compte['modifiées'] >= 1 && r.compte['créées avant le 30/11'] >= 1 };
}

async function temoinT2bis(ctx, { rouge }) {
  const avant = ctx.json('avant', 'match-results.json');
  let apres = ctx.json('apres', 'match-results.json');
  if (!Array.isArray(avant) || !Array.isArray(apres)) return nonMesure('match-results.json absent ou illisible (avant ou après I1)');
  if (!rouge) return mesurerT2bis({ avant, apres });
  const src = apres.find((e) => e?.source === SOURCE_365 && dateDuResultat(e)) ?? apres.find((e) => (dateDuResultat(e) ?? '') >= DEBUT_365);
  if (!src) return nonMesure('rouge non posé : aucun résultat depuis le 30/11');
  const autre = decalerJour(dateDuResultat(src), 1);
  const injecte = { ...src, id: `temoin-T2bis-${src.id ?? 'x'}`, matchId: `web-${autre}-${nomCle(src.homeName)}-${nomCle(src.awayName)}`, source: SOURCE_365 };
  const f = path.join(ctx.dossier('rouge-T2-bis'), 'match-results.json');
  fs.writeFileSync(f, JSON.stringify([...apres, injecte]));
  apres = JSON.parse(fs.readFileSync(f, 'utf8'));
  return { ...mesurerT2bis({ avant, apres }), pose: `${libelleRes(src)} recopié sous le ${jjmm(autre)} (un match de 00:30 UTC rangé sous l'autre jour)` };
}

async function temoinT3(ctx, { rouge }) {
  const avant = await ctx.scan('avant');
  if (!rouge) return mesurerT3({ avant, apres: await ctx.scan('apres') });
  const s = await ctx.scan('apres');
  const e1 = premiereE1(s.legeres, '2026-12-01', (r) => r.home_id && r.away_id);
  if (!e1) return nonMesure('rouge non posé : aucune rangée E1 avec ses deux identifiants');
  const row = lireRangee(await ctx.base('apres'), e1.match_key);
  const copie = { ...row, match_key: `${row.match_key}|temoin-T3`, source_ref: null, controle: null, date: decalerJour(row.date, 1) };
  const retouches = ctx.retouches('rouge-T3', { remplace: [], efface: [], ajoute: [copie] });
  const r = mesurerT3({ avant, apres: await ctx.scan('apres', { retouches, empreintes: false }) });
  return { ...r, pose: `seconde copie (sans source_ref, le lendemain) de la rangée E1 ${e1.source_ref} ${e1.date} ${e1.home_name} – ${e1.away_name}` };
}

async function temoinT4(ctx, { rouge }) {
  const { b, c } = ctx.passes();
  const s = await ctx.scan('apres');
  let releve = ctx.releve();
  let pose;
  if (rouge) {
    const e1 = s.legeres.filter(estE1).slice(0, REQUETES_SECONDE_PASSE_MAX + 5);
    if (!c || !e1.length) return nonMesure('rouge non posé : seconde passe ou rangées E1 introuvables');
    const ajout = e1.map((r) => ({ t: c.startedAt, pid: 0, hote: HOTE_365, chemin: `/web/game/?gameId=${r.source_ref.slice(4)}`, issue: 'rejoue' }));
    const f = path.join(ctx.dossier('rouge-T4'), 'releve-reseau.jsonl');
    fs.writeFileSync(f, [...releve, ...ajout].map((l) => JSON.stringify(l)).join('\n') + '\n');
    releve = lireLignesDuReleve(fs.readFileSync(f, 'utf8')).lignes;
    pose = `${ajout.length} feuilles de nos rangées relues dans la seconde passe (resultats-365.json perdu entre les passes)`;
  }
  const r = mesurerT4({ passe1: b, passe2: c, releve, legeres: s.legeres, resultats: ctx.json('apres', 'match-results.json'), calendrier: ctx.json('apres', 'season-calendar.json') });
  // Lot TW : le rouge n'est entier que si les feuilles posées font passer les requêtes COMPTÉES au-dessus du seuil.
  return pose ? { ...r, pose, complet: r.compte['requêtes comptées (seuil)'] > REQUETES_SECONDE_PASSE_MAX } : r;
}

async function temoinT5(ctx, { rouge }) {
  const src = path.join(SERVEUR, 'src');
  let racine = src;
  let pose;
  if (rouge) {
    const e = calculerEmpreintes(src);
    if (e.erreur || !Array.isArray(e.liste)) return nonMesure(`rouge non posé : liste des fichiers du moteur illisible (${e.erreur ?? 'liste absente'})`);
    racine = path.join(ctx.dossier('rouge-T5'), 'src');
    for (const rel of e.liste) {
      const de = path.join(src, rel);
      if (!fs.existsSync(de)) continue;
      fs.mkdirSync(path.dirname(path.join(racine, rel)), { recursive: true });
      fs.copyFileSync(de, path.join(racine, rel));
    }
    const cible = path.join(racine, 'data', 'db', 'matchStatsRead.js');
    if (!fs.existsSync(cible)) return nonMesure('rouge non posé : matchStatsRead.js absent de la copie des fichiers du moteur');
    fs.appendFileSync(cible, ' ');
    pose = `un octet ajouté à matchStatsRead.js dans une copie des ${e.liste.length} fichiers du moteur`;
  }
  const e = calculerEmpreintes(racine);
  if (e.erreur) return nonMesure(`calcul des empreintes en échec : ${e.erreur}`);
  const r = mesurerT5(e);
  return pose ? { ...r, pose } : r;
}

async function temoinT6(ctx, { rouge }) {
  if (!rouge) return mesurerT6({ lignes: ctx.releve(), t6a: lancerEssai(path.join('server', 'test', 'interrupteur.test.mjs')) });
  const f = path.join(ctx.dossier('rouge-T6'), 'releve-reseau.jsonl');
  let pose;
  if (ctx.o.i1TemoinFotmob) {
    fs.copyFileSync(path.join(ctx.o.i1TemoinFotmob, 'releve-reseau.jsonl'), f);
    pose = "relevé de la passe d'I1 avec forcer('fotmob') (enveloppe365.mjs i1Passe365 --temoin-fotmob), recopié";
  } else {
    const ajout = { t: new Date().toISOString(), pid: 0, hote: 'www.fotmob.com', chemin: '/api/data/matchDetails', issue: 'refuse' };
    fs.writeFileSync(f, [...ctx.releve(), ajout].map((l) => JSON.stringify(l)).join('\n') + '\n');
    pose = "relevé d'I1 recopié avec une ligne fotmob.com ajoutée (le vrai rouge, forcer('fotmob') : --i1-temoin-fotmob <dossier>)";
  }
  return { ...mesurerT6({ lignes: lireLignesDuReleve(fs.readFileSync(f, 'utf8')).lignes }), pose };
}

async function temoinT7(ctx, { rouge }) {
  const calendrier = ctx.json('apres', 'season-calendar.json');
  const resultats = ctx.json('apres', 'match-results.json');
  if (!Array.isArray(calendrier) || !Array.isArray(resultats)) return nonMesure('calendrier ou résultats d’après I1 illisibles');
  const identite = indexDesNoms([...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365]);
  if (!rouge) return mesurerT7({ calendrier, resultats, legeres: (await ctx.scan('apres')).legeres, identite });
  const s = await ctx.scan('apres');
  const res = resultats.find((e) => e?.source === SOURCE_365 && dateDuResultat(e));
  // Lot TW : TOUTES les rangées E1 que l'appariement de T7 donnerait à ce résultat sont retirées (quel que soit leur verdict).
  const cibles = res ? appariementT7(s.legeres.filter(estE1), identite)(dateDuResultat(res), res.homeName, res.awayName, res.league).map((m) => m.rangee) : [];
  if (!cibles.length) return nonMesure('rouge non posé : aucun résultat 365Scores avec sa rangée E1');
  const retouches = ctx.retouches('rouge-T7', { remplace: [], efface: cibles.map((x) => x.match_key), ajoute: [] });
  const r = mesurerT7({ calendrier, resultats, legeres: (await ctx.scan('apres', { retouches, empreintes: false })).legeres, identite });
  return {
    ...r,
    pose: `rangée(s) E1 ${cibles.map((x) => x.source_ref).join(', ')} (${libelleRes(res)}) retirée(s) : le résultat écrit sans sa rangée (ordre inversé)`,
    complet: (r.exemples ?? []).includes(`résultat sans rangée : ${libelleRes(res)}`)
  };
}

async function temoinT7bis(ctx, { rouge }) {
  const jusqua = ctx.jourI1();
  const donnees = {
    resultatsAvant: ctx.json('avant', 'match-results.json'), resultatsApres: ctx.json('apres', 'match-results.json'),
    calAvant: ctx.json('avant', 'season-calendar.json'), calApres: ctx.json('apres', 'season-calendar.json'), jusqua
  };
  if (!jusqua || Object.values(donnees).some((v) => v === null)) return nonMesure('fichiers d’exécution ou jour d’I1 illisibles');
  const legeresAvant = (await ctx.scan('avant')).legeres;
  const s = await ctx.scan('apres');
  if (!rouge) return mesurerT7bis({ ...donnees, legeresAvant, legeresApres: s.legeres });
  // Le rouge : la règle d'avant (« résultat connu → déjà connue ») ne crée aucune rangée : celles du trou sont retirées.
  const vert = mesurerT7bis({ ...donnees, legeresAvant, legeresApres: s.legeres });
  const cles = new Set(
    donnees.resultatsAvant
      .filter((e) => e && e.source !== SOURCE_365 && dateDuResultat(e) && dateDuResultat(e) >= DEBUT_365 && dateDuResultat(e) < jusqua)
      .flatMap((e) => [-1, 0, 1].map((n) => cleMatch(decalerJour(dateDuResultat(e), n), e.homeName, e.awayName)))
  );
  const efface = s.legeres.filter((r) => estE1(r) && cles.has(cleMatch(r.date, r.home_name, r.away_name))).map((r) => r.match_key);
  if (!efface.length) return nonMesure(`rouge non posé : aucune rangée E1 du trou (${vert.compte['rangée E1 reçue']} reçue(s) au vert)`);
  const retouches = ctx.retouches('rouge-T7-bis', { remplace: [], efface, ajoute: [] });
  const r = mesurerT7bis({ ...donnees, legeresAvant, legeresApres: (await ctx.scan('apres', { retouches, empreintes: false })).legeres });
  return { ...r, pose: `les ${efface.length} rangée(s) E1 des résultats FotMob du trou retirées (règle d'avant : 0 rangée)` };
}

async function temoinT9(ctx, { rouge }) {
  const jour = ctx.jourI1();
  if (!jour) return nonMesure('jour d’I1 illisible');
  const jours = Array.from({ length: 7 }, (_, i) => decalerJour(jour, i));
  const db = await ctx.base('apres');
  const gelees = db.prepare(REQUETE_GELEES_T9).all(jours[0], decalerJour(jours[6], 1));
  const dossier365 = path.join(ctx.o.fixtures, '365');
  let fichiers = fs.existsSync(dossier365) ? fs.readdirSync(dossier365).filter((f) => jours.some((j) => f.startsWith(`liste-${j}`)) && f.endsWith('.json')).map((f) => path.join(dossier365, f)) : [];
  let pose;
  if (rouge) {
    const d = path.join(ctx.dossier('rouge-T9'), '365');
    fs.mkdirSync(d, { recursive: true });
    fichiers = fichiers.map((f) => {
      const liste = JSON.parse(fs.readFileSync(f, 'utf8'));
      for (const g of jeuxDe(liste)) if (Number.isFinite(Date.parse(g?.startTime))) g.startTime = new Date(Date.parse(g.startTime) + JOUR_MS).toISOString();
      const cible = path.join(d, path.basename(f));
      fs.writeFileSync(cible, JSON.stringify(liste));
      return cible;
    });
    pose = `les ${fichiers.length} listes 365Scores recopiées avec un jour de décalage`;
  }
  const jeux = fichiers.flatMap((f) => jeuxDe(JSON.parse(fs.readFileSync(f, 'utf8'))));
  const { cles, parPaire, presence } = clesDe365(jeux);
  const joursAvecListe = new Set(jours.filter((j) => fichiers.some((f) => path.basename(f).startsWith(`liste-${j}`))));
  const idsB = new Set([...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365].map((l) => l?.team_id).filter(Boolean));
  const r = mesurerT9({ gelees, cles365: cles, parPaire, joursAvecListe, idsB, presence });
  if (!pose) return r;
  return { ...r, pose, complet: r.compte['jour décalé (± 1 jour)'] > PART_JOUR_DECALE_MAX * r.compte.comparables };
}

async function temoinT10(ctx, { rouge }) {
  const idsB = new Set([...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365].map((l) => l?.team_id).filter(Boolean));
  if (!rouge) return mesurerT10({ legeres: (await ctx.scan('apres')).legeres, idsB });
  const s = await ctx.scan('apres');
  const e1 = premiereE1(s.legeres, '2026-12-01', (r) => r.identite365 !== 'calendrier');
  if (!e1) return nonMesure('rouge non posé : aucune rangée E1');
  const row = lireRangee(await ctx.base('apres'), e1.match_key);
  const ajoute = [
    { ...row, match_key: `${row.match_key}|temoin-T10-jumeau`, home_id: JUMEAU_VICENZA },
    { ...row, match_key: `${row.match_key}|temoin-T10-hors`, home_id: 'fotmob-temoin-hors-de-B' }
  ];
  const retouches = ctx.retouches('rouge-T10', { remplace: [], efface: [], ajoute });
  const r = mesurerT10({ legeres: (await ctx.scan('apres', { retouches, empreintes: false })).legeres, idsB });
  return { ...r, pose: `deux copies de la rangée E1 ${e1.source_ref} : une sous ${JUMEAU_VICENZA} (jumeau), une sous un club hors de B`, complet: r.compte[`sous ${JUMEAU_VICENZA}`] >= 1 && r.compte['hors de la table B (hors rapprochement)'] >= 1 };
}

async function temoinT11(ctx, { rouge }) {
  const { b, c } = ctx.passes();
  const passes = [b && { nom: 'I1 b (passe complète)', debut: b.startedAt, fin: b.finishedAt }, c && { nom: 'I1 c (seconde passe)', debut: c.startedAt, fin: c.finishedAt }].filter(Boolean);
  const etapesCalendrier = [b, c].filter(Boolean).flatMap((p) => (p.steps ?? []).filter((s) => s.key === 'calendrier365').map((s) => ({ failedDates: s.details?.failedDates ?? [], resumeFrom: s.resumeFrom ?? null, passe: p.reason })));
  let releve = ctx.releve();
  if (!rouge) return mesurerT11({ segments: segmenterReleve(releve, passes), plafonds: PLAFONDS, etapesCalendrier });
  // Le rouge : les plafonds à 10 (le relevé recopié les dépasse) ; et une étape calendrier365 recopiée dont le repère est
  // posé au lendemain de sa journée en échec (la journée sautée que le témoin doit voir).
  const dossier = ctx.dossier('rouge-T11');
  const f = path.join(dossier, 'releve-reseau.jsonl');
  fs.writeFileSync(f, releve.map((l) => JSON.stringify(l)).join('\n') + '\n');
  releve = lireLignesDuReleve(fs.readFileSync(f, 'utf8')).lignes;
  const echec = etapesCalendrier.flatMap((e) => e.failedDates ?? []).filter(estJour).sort()[0] ?? ctx.jourI1() ?? DEBUT_365;
  const fe = path.join(dossier, 'etape-calendrier365.json');
  fs.writeFileSync(fe, JSON.stringify({ passe: 'étape calendrier365 recopiée (rouge)', failedDates: [echec], resumeFrom: decalerJour(echec, 1) }, null, 1));
  const sautee = JSON.parse(fs.readFileSync(fe, 'utf8'));
  const r = mesurerT11({ segments: segmenterReleve(releve, passes), plafonds: PLAFONDS_A_10, etapesCalendrier: [...etapesCalendrier, sautee] });
  return {
    ...r,
    pose: `relevé recopié, mesuré avec tous les plafonds à 10 ; une étape calendrier365 dont le repère (${sautee.resumeFrom}) saute sa journée en échec (${echec})`,
    complet: r.compte['plafonds dépassés'] >= 1 && r.compte['journées en échec sautées'] >= 1
  };
}

/** Un témoin que la copie d'I1 ne peut pas mesurer : « non mesuré », avec l'essai qui le couvre (horsScript : son rouge aussi). */
const scenario = (raison) => async () => nonMesure(raison);

/** Les témoins de F.3, dans l'ordre ; `rouge` : le rouge connu de F.3, et ce que ce script pose. */
export const TEMOINS = Object.freeze([
  { nom: 'T1', quoi: 'fusion du calendrier à blanc', rouge: 'une affiche envoyée sous ses noms 365Scores → 1 créée en double', fn: temoinT1 },
  { nom: 'T1 bis', quoi: 'match déplacé', rouge: 'la règle d’avant (chemin normal) : le fantôme reste, 1 créée', fn: temoinT1bis },
  { nom: 'T2', quoi: '0 rangée FotMob modifiée, 0 créée avant le 30/11', rouge: 'une rangée FotMob du 01/12 retouchée ; une rangée E1 du 29/11 créée', fn: temoinT2 },
  { nom: 'T2 bis', quoi: 'résultats gardés', rouge: 'un match de 00:30 UTC rangé sous l’autre jour', fn: temoinT2bis },
  { nom: 'T3', quoi: '0 doublon à ± 1 jour', rouge: 'une seconde copie d’une rangée E1 (sans source_ref, le lendemain)', fn: temoinT3 },
  { nom: 'T4', quoi: 'seconde passe ≈ 0', rouge: 'les feuilles de nos rangées relues (resultats-365.json perdu)', fn: temoinT4 },
  {
    nom: 'T4 bis', quoi: 'arrêt simulé', rouge: '« déjà connue » appliquée à notre propre rangée',
    horsScript: true,
    fn: scenario("scénario d'arrêt après l'écriture 1 : absent des sorties d'I1 ; mesuré par l'essai à faux clients etapes365 n° 8 (« passe coupée après l'écriture 1 », rouge vu au lot C-5)")
  },
  { nom: 'T5', quoi: 'empreinte du moteur', rouge: 'un octet ajouté à matchStatsRead.js dans une copie', fn: temoinT5 },
  { nom: 'T6', quoi: '0 requête FotMob (T6a, T6b)', rouge: "forcer('fotmob')", fn: temoinT6 },
  { nom: 'T7', quoi: 'R8', rouge: 'un résultat écrit sans sa rangée (merge-daily-results avant le magasin)', fn: temoinT7 },
  { nom: 'T7 bis', quoi: 'trou sans rangée', rouge: 'la règle d’avant (« résultat connu → déjà connue ») : 0 rangée', fn: temoinT7bis },
  {
    nom: 'T8', quoi: 'règlement', rouge: 'rangée E1 sans kickoff ; score avec la séance',
    horsScript: true,
    fn: scenario('mesuré par I3 sur sa propre copie (node server/test/aides/enveloppe365.mjs i3Reglement365) ; « heure effacée » : i4Juge365 --temoin-heure')
  },
  {
    nom: 'T8d', quoi: 'correction de Pierre', rouge: 'une correction visant une rangée FotMob acceptée',
    horsScript: true,
    fn: scenario("I1 n'a pas de corrections-365.json ; couvert par resultatsRetenus (« corrections »), etapes365 n° 10 et I2-8 (R7)")
  },
  { nom: 'T9', quoi: 'clés gelées', rouge: 'un jour décalé', fn: temoinT9 },
  { nom: 'T10', quoi: 'identités', rouge: 'un jumeau de Vicenza injecté ; un club hors de B', fn: temoinT10 },
  { nom: 'T11', quoi: 'budget', rouge: 'plafonds à 10', fn: temoinT11 },
  {
    nom: 'T12', quoi: 'refus au milieu', rouge: 'la passe continue après le 403',
    horsScript: true,
    fn: scenario("aucun 401/403/429 dans les réponses d'I1 (le relevé ne note pas le code HTTP) ; client365 T4 couvre « 0 requête après un refus », pas « 9 matchs complets puis la passe suivante »")
  }
]);
export const normaliserNom = (n) => String(n ?? '').replace(/\s+/g, '').toLowerCase();

/** Les options (refus levé par une erreur `refus`). */
export function lireOptions(argv, env = process.env) {
  const o = { i1: null, avantBase: null, avantRuntime: null, fixtures: path.join(SERVEUR, 'data', 'fixtures'), i1TemoinFotmob: null, rouges: new Set(), toutRouge: false, seulement: null, travail: null };
  const refus = (m) => Object.assign(new Error(m), { refus: true });
  const avec = new Map([['--i1', 'i1'], ['--avant-base', 'avantBase'], ['--avant-runtime', 'avantRuntime'], ['--fixtures', 'fixtures'], ['--i1-temoin-fotmob', 'i1TemoinFotmob'], ['--travail', 'travail']]);
  const noms = new Map(TEMOINS.map((t) => [normaliserNom(t.nom), t.nom]));
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (avec.has(a)) {
      if (argv[i + 1] === undefined) throw refus(`${a} attend une valeur`);
      o[avec.get(a)] = argv[++i];
    } else if (a === '--rouges') o.toutRouge = true;
    else if (a === '--rouge' || a === '--seulement') {
      if (argv[i + 1] === undefined) throw refus(`${a} attend un témoin`);
      const liste = argv[++i].split(',').map((n) => noms.get(normaliserNom(n)) ?? n);
      const inconnus = liste.filter((n) => !TEMOINS.some((t) => t.nom === n));
      if (inconnus.length) throw refus(`témoin(s) inconnu(s) : ${inconnus.join(', ')}`);
      if (a === '--rouge') for (const n of liste) o.rouges.add(n);
      else o.seulement = new Set([...(o.seulement ?? []), ...liste]);
    } else throw refus(`option inconnue « ${a} »`);
  }
  if (!o.i1) throw refus('--i1 <dossier d’I1> manque (le dossier essais-tmp\\i1Passe365-… laissé par enveloppe365.mjs)');
  o.avantBase = path.resolve(o.avantBase ?? env.CM_ENVELOPPE_BASE_SOURCE ?? path.join(BAC, 'mesure-365', 'magasin-2026-12-02.db'));
  o.avantRuntime = path.resolve(o.avantRuntime ?? env.CM_ENVELOPPE_RUNTIME_SOURCE ?? path.join(BAC, 'mesure-365', 'runtime'));
  o.i1 = path.resolve(o.i1);
  o.apresBase = path.join(o.i1, 'base', 'match-stats.db');
  o.apresRuntime = path.join(o.i1, 'runtime-apres');
  o.releve = path.join(o.i1, 'releve-reseau.jsonl');
  if (o.i1TemoinFotmob) o.i1TemoinFotmob = path.resolve(o.i1TemoinFotmob);
  o.travail = path.resolve(o.travail ?? path.join(PISTE, 'essais-tmp', `temoins-${new Date().toISOString().replace(/[:.]/g, '-')}`));
  return o;
}

/** Les refus de démarrer, avant toute ouverture : chemins hors du bac à sable, sous OneDrive, absents. */
export function refusDeDemarrer(o, existe = fs.existsSync) {
  const raisons = [];
  for (const [quoi, p] of [['la base d’avant', o.avantBase], ['le runtime d’avant', o.avantRuntime], ['le dossier d’I1', o.i1], ['la base d’I1', o.apresBase], ['le dossier de travail', o.travail], ...(o.i1TemoinFotmob ? [['le dossier du témoin FotMob', o.i1TemoinFotmob]] : [])]) {
    const r = cheminRefuse(p);
    if (r) raisons.push(`${quoi} : ${r}`);
  }
  if (path.resolve(o.avantBase).toLowerCase() === path.resolve(o.apresBase).toLowerCase()) raisons.push('la base d’avant et celle d’I1 sont le même fichier');
  for (const [quoi, p] of [['la base d’avant', o.avantBase], ['le runtime d’avant', o.avantRuntime], ['la base d’I1 (base\\match-stats.db)', o.apresBase], ['le runtime d’I1 (runtime-apres)', o.apresRuntime], ['le relevé d’I1 (releve-reseau.jsonl)', o.releve], ...(o.i1TemoinFotmob ? [['le relevé du témoin FotMob', path.join(o.i1TemoinFotmob, 'releve-reseau.jsonl')]] : [])]) {
    if (!existe(p)) raisons.push(`${quoi} n'existe pas : ${p}`);
  }
  return raisons;
}

async function main(argv) {
  let o;
  try {
    o = lireOptions(argv);
  } catch (e) {
    console.error(`temoins-seance1 REFUSE DE DÉMARRER : ${e.message}`);
    return 2;
  }
  const raisons = refusDeDemarrer(o);
  if (raisons.length) {
    for (const r of raisons) console.error(`temoins-seance1 REFUSE DE DÉMARRER : ${r}`);
    return 2;
  }
  fs.mkdirSync(o.travail, { recursive: true });
  const modeRouge = o.toutRouge || o.rouges.size > 0;
  const choisis = TEMOINS.filter((t) => (!o.seulement || o.seulement.has(t.nom)) && (!modeRouge || o.toutRouge || o.rouges.has(t.nom)));
  console.log(`Témoins de la séance 1 (365Scores) — ${new Date().toISOString()}${modeRouge ? ' — ROUGES CONNUS' : ''}`);
  console.log(`  avant : ${o.avantBase} ; ${o.avantRuntime}`);
  console.log(`  après (I1) : ${o.i1}`);
  console.log(`  travail : ${o.travail}`);
  const ctx = creerContexte(o);
  let code = 0;
  try {
    for (const t of choisis) {
      const debut = Date.now();
      let r;
      try {
        r = conclure(await t.fn(ctx, { rouge: modeRouge }));
      } catch (e) {
        r = nonMesure(`erreur : ${String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ')}`);
      }
      const duree = `${Math.round((Date.now() - debut) / 1000)} s`;
      if (modeRouge && t.horsScript) {
        console.log(`${t.nom.padEnd(7)} rouge connu (${t.rouge}) : hors de ce script — ${r.raison}`);
      } else if (modeRouge) {
        const bien = r.etat === 'ROUGE' && r.complet !== false;
        const issue = bien ? 'a bien rougi' : r.etat === 'non mesuré' ? 'NON POSÉ' : r.etat === 'ROUGE' ? 'ROUGI EN PARTIE' : "N'A PAS ROUGI";
        console.log(`${t.nom.padEnd(7)} rouge connu (${t.rouge}) : ${issue} [${duree}]`);
        if (r.pose) console.log(`        posé : ${r.pose}`);
        for (const l of lignesDeSortie(t.nom, r).slice(0, 2)) console.log(`        ${l.trim()}`);
        for (const l of (r.exemples ?? []).slice(0, 4)) console.log(`        · ${l}`);
        if (!bien) code = 3;
      } else {
        for (const l of lignesDeSortie(t.nom, r)) console.log(l);
        console.log(`        (${t.quoi} ; ${duree})`);
        if (r.etat === 'ROUGE') code = 1;
      }
    }
  } finally {
    await ctx.fermer();
  }
  const bilan = modeRouge ? (code ? 'UN ROUGE AU MOINS N’A PAS ROUGI (ou n’a pas pu être posé)' : 'TOUS LES ROUGES ESSAYÉS ONT ROUGI') : code ? 'UN TÉMOIN AU MOINS EST ROUGE' : 'AUCUN TÉMOIN ROUGE (lire les « non mesuré »)';
  console.log(`Bilan : ${bilan} — code ${code}`);
  return code;
}

const memeFichier = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && memeFichier(path.resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
