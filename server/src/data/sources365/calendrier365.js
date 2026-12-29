/**
 * calendrier365.js — LE CALENDRIER DES 72 COMPÉTITIONS, LU CHEZ 365SCORES (lot C-2 du branchement sur 365Scores,
 * décisions 75 et 76 ; conception C-E1 § 1.2 et § 3, annexes G.4, D.1 et H.5 ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * FotMob est fermé aux programmes depuis le 01/12 (décision 75). Le calendrier gardé (season-calendar.json) est tenu
 * par la liste du jour de 365Scores (client365.jour) : une lecture par journée couvre les 72 compétitions.
 *
 * Ce module :
 *  1. TRADUIT une liste (entreesDuCalendrier365, pure, G.4) : à venir → « scheduled » ; « Postponed » → « postponed »,
 *     sans score (règle de Pierre du 30/09) ; tout le reste → rien, compté. LE CALENDRIER N'ENVOIE JAMAIS « finished »,
 *     ni rien d'autre pour un match du groupe 4 (R8) : un match fini est un candidat de resultats365, qui décide sur sa
 *     feuille. Compétition par competitions365.js (et meta365, S2) ; clubs et noms FotMob par identiteDuMatch365 ;
 *     statut par libellé (FINS_365 de finsDeMatch.js, S1 ; jamais statutDe365, qui rangerait « To Be Resumed » en
 *     « reporté »). Les rejets sont comptés par motif, jamais écrits. Un match sans heure est sauté et compté.
 *  2. PLANIFIE les journées (planDesJournees365, pur) : J−1 à J+3 à chaque passe ; J+4 à J+45 une fois par jour de
 *     Paris (repère fenetreLointaineLe), avec videPermis ; la première passe (repère de l'étape absent) du 30/11 à J+45 ;
 *     après un sommeil du PC, depuis la dernière réussite moins un jour (debutFenetre de matchStatsAutoRefresh.js,
 *     recopié avec l'horloge reçue), 60 jours au plus (RATTRAPAGE_MAX), jamais avant le 30/11 (DEBUT_365).
 *  3. LIT par le mémo de passe partagé ctx.jours365 (une journée n'est lue qu'une fois par passe, par calendrier365
 *     comme par resultats365). Une journée qui rend 0 match dans nos 72 compétitions alors que le calendrier gardé en
 *     attend au moins 3 est EN ÉCHEC, jamais « vide » (§ 3.6). Une journée lointaine en échec est relue aux passes
 *     suivantes du même jour de Paris, 3 lectures au plus, puis l'alerte « absente chez 365Scores », sans bloquer le
 *     repère (H.5) ; une fermeture ou un budget du client n'est pas la faute de la journée et ne compte pas.
 *  4. CONTRÔLE LA COMPLÉTUDE une fois par jour (repère completudeLe, § 3.6), 20 requêtes au plus.
 *  5. ÉCRIT comme fotMobCalendar.js (l. 226-245) : un tampon dans le dossier temporaire du système, puis
 *     scripts/merge-season-calendar.mjs (jamais modifié) avec le chemin du calendrier ; le bilan est lu sur la sortie
 *     standard. Par défaut, une entrée « finished » est refusée avant le tampon (R8, seconde garde).
 *
 * Le client, le calendrier gardé, les repères et l'horloge sont passés en paramètres : l'étape de la passe
 * (etapes365.js, lot C-5) ne fait que les appeler, dans l'ordre de dépense de H.5 : lireLesJourneesProches365, puis
 * les feuilles de resultats365, puis lireLesJourneesLointaines365, puis controleDeCompletude365, puis
 * ecrireCalendrier365. Rien ici ne lit ni n'écrit resultats-365.json : les repères sont rendus, l'étape les garde.
 *
 * La ligne marquée « [G.4 fini] » est le témoin rouge de calendrier365.test.mjs (un « Ended » envoyé « finished »).
 * Aucune base, aucun réseau hors du client reçu ; matchStatsAutoRefresh.js, merge-season-calendar.mjs et
 * fotMobCalendar.js ne sont pas touchés.
 * -----------------------------------------------------------------------
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { teamNamesEqual } from '../../utils/teamNameMatch.js';
import { finDeMatch365 } from './finsDeMatch.js';
import { competitionDe365, competitionDuMagasin, COMPETITIONS_365 } from './competitions365.js';
import { meta365 } from './meta365.js';
import { identiteDuMatch365, jourUtc365, IDENTITE_TABLE, IDENTITE_CALENDRIER } from './identiteDuMatch365.js';
import { retenirLesHeures365 } from './heuresDuCoupDEnvoi365.js';

/**
 * execFile de node en promesse, écrit à la main : rend { stdout, stderr }, ou rejette avec stdout et stderr posés sur
 * l'erreur (le contrat de promisify(execFile), que promisify perd dès qu'execFile est enveloppé, par une garde d'essai
 * par exemple : il ne rendrait plus que la sortie standard, et le bilan serait perdu).
 */
function lancerNode(args, options) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, args, options, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      } else resolve({ stdout, stderr });
    });
  });
}

/** Le script de fusion, seul dépositaire du contrat de season-calendar.json (jamais modifié). */
export const SCRIPT_FUSION_CALENDRIER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../scripts/merge-season-calendar.mjs');

/** Le premier jour que 365Scores couvre pour l'appli (le trou du 30/11, § 7) : plancher de toutes les fenêtres. */
export const DEBUT_365 = '2026-11-30';
/** La source écrite dans chaque entrée envoyée (G.4). */
export const SOURCE_CALENDRIER_365 = '365scores';
/** Les journées proches (J−1 à J+3, à chaque passe) et lointaines (J+4 à J+45, une fois par jour). */
export const JOURS_PROCHES_AVANT = 1;
export const JOURS_PROCHES_APRES = 3;
export const LOINTAIN_DEPUIS = 4;
export const LOINTAIN_JUSQUA = 45;
/** Le plafond du rattrapage après un sommeil du PC (RATTRAPAGE_MAX, matchStatsAutoRefresh.js:190). */
export const RATTRAPAGE_MAX_365 = 60;
/** Une journée lointaine en échec : 3 lectures au plus par jour de Paris (la lecture du jour, puis 2 reprises). */
export const ESSAIS_LOINTAINS_MAX = 3;
/** § 3.6 : 0 match dans nos 72 compétitions face à au moins 3 entrées attendues = journée en échec. */
export const ATTENDUS_MIN_365 = 3;
/** Le contrôle de complétude : J−7 à J−1, 20 requêtes au plus, un report suivi à 120 jours au plus. */
export const COMPLETUDE_JOURS = 7;
export const COMPLETUDE_REQUETES_MAX = 20;
export const REPORT_MAX_JOURS_365 = 120;
/** Les libellés « à venir » (statusGroup 1 ou 2), lus EXACTEMENT : tout autre libellé hors du groupe 3 est « à lire ». */
export const A_VENIR_365 = Object.freeze(['Scheduled', 'Final Result Only']);
/** Natures d'erreur du client qui ne sont pas la faute de la journée (fermeture, budget) : jamais comptées. */
export const NATURES_HORS_DE_CAUSE_365 = Object.freeze(['acces-refuse', 'limite', 'ferme', 'budget']);
/** Les verdicts de resultats-365.json qui disent « 365Scores a ce match, traité » : la complétude ne le recherche pas. */
export const VERDICTS_FINALS_365 = Object.freeze(['espn', 'non-controle', 'refuse', 'deja-connue', 'corrige', 'ecarte']);

/** Un libellé qui parle d'un report, d'un arrêt, d'une reprise ou d'un tapis vert : jamais « à venir » ni « en cours ». */
const SUSPECT = /postp|\bpost\.|delay|cancel|\bcanc\b|abandon|\baband\b|suspend|\bsusp\b|interrupt|resum|award|walkover|\bTBD\b|\bTBA\b/i;
const LIGUES_365 = new Set(COMPETITIONS_365.map((c) => c.league));
const JOUR_MS = 86_400_000;
const PARIS = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });

const texte = (x) => typeof x === 'string' && x.trim() !== '';
const jourIso = (t) => new Date(t).toISOString().slice(0, 10);
const decaler = (iso, jours) => jourIso(Date.parse(`${iso}T00:00:00Z`) + jours * JOUR_MS);
const compter = (o, k) => {
  o[k] = (o[k] ?? 0) + 1;
};
const but = (x) => {
  if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null;
  const n = Number(x);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** Le jour civil à Paris : c'est lui qui décide « une fois par jour » (comme matchStatsAutoRefresh.js). */
export const jourParis365 = (t) => PARIS.format(new Date(t));

/** L'horloge reçue (ms, Date ou texte ISO), exigée : jamais Date.now() en silence. */
function instant(maintenant) {
  const t = typeof maintenant === 'number' ? maintenant : maintenant instanceof Date ? maintenant.getTime() : Date.parse(maintenant ?? '');
  if (!Number.isFinite(t)) throw new TypeError('calendrier365 : horloge illisible (`maintenant` en ms, Date ou ISO, est exigé)');
  return t;
}
const instantValide = (x) => (typeof x === 'string' && Number.isFinite(Date.parse(x))) || (typeof x === 'number' && Number.isFinite(x));

/** Les jours de `debut` à `fin` compris (« AAAA-MM-JJ »). */
function joursDe(debut, fin) {
  const sortie = [];
  for (let d = debut; d <= fin; d = decaler(d, 1)) sortie.push(d);
  return sortie;
}

// ---------------------------------------------------------------------------
// 1. La traduction d'une liste (G.4)
// ---------------------------------------------------------------------------

/**
 * Ce qu'une rangée de liste devient au calendrier : { statut: 'scheduled' | 'postponed' | null, compte }. `compte` :
 * 'a-venir', 'reporte' (une entrée), ou 'fini', 'en-cours', 'a-lire', 'annule', 'abandonne', 'attribue',
 * 'statut-inconnu' (rien). Le groupe 4 se lit par libellé avec FINS_365 (finDeMatch365) : seul « Postponed » donne une
 * entrée. Hors du groupe 4 : « à venir » seulement pour un libellé connu des groupes 1 et 2 ; groupe 3 → en cours ;
 * tout autre libellé (« To Be Resumed », vu au groupe 2) → « à lire », jamais deviné.
 */
export function statutPourLeCalendrier365(game) {
  const g = game?.statusGroup;
  const groupe = g === null || g === undefined || g === '' || typeof g === 'boolean' ? Number.NaN : Number(g);
  const libelle = String(game?.statusText ?? '').trim();
  const court = String(game?.shortStatusText ?? '').trim();
  if (groupe === 4) {
    const fin = finDeMatch365(game);
    if (fin.etat === 'reporte') return { statut: 'postponed', compte: 'reporte' };
    if (fin.etat === 'fini') return { statut: null, compte: 'fini' }; // [G.4 fini]
    if (libelle === 'Just Ended') return { statut: null, compte: 'fini' };
    if (fin.etat === 'annule' || fin.etat === 'abandonne' || fin.etat === 'attribue') return { statut: null, compte: fin.etat };
    return { statut: null, compte: 'statut-inconnu' };
  }
  if ((groupe === 1 || groupe === 2) && A_VENIR_365.includes(libelle) && !SUSPECT.test(court)) return { statut: 'scheduled', compte: 'a-venir' };
  if (groupe === 3 && !SUSPECT.test(`${libelle} ${court}`)) return { statut: null, compte: 'en-cours' };
  return { statut: null, compte: 'a-lire' };
}

/**
 * Les entrées du calendrier pour une liste de matchs 365Scores (G.4). PURE. `ctx` est celui d'identiteDuMatch365 :
 * { lecteurs, calendrierGarde, matchs365DuJour }. Rend { entrees, bilan } :
 *  - entrees : [{ date (jour UTC), league, homeName, awayName (noms FotMob), status: 'scheduled' | 'postponed',
 *    homeGoals: null, awayGoals: null, round: null, source: '365scores' }] — JAMAIS « finished » ;
 *  - bilan : { vus, entrees: { scheduled, postponed }, comptes: { a-venir, reporte, fini, en-cours, a-lire, annule,
 *    abandonne, attribue, statut-inconnu, sans-heure, doublon }, rejets: { competition-inconnue, noms-vides,
 *    club-non-resolu }, clubNonResolu: { C1…C7 (première condition fausse), hors-table…, rapproche-sans-porte },
 *    aLire: [gameId] }.
 * Un club rapproché par le calendrier (C1 à C7 vraies) n'entre pas : C8 est le verdict de la porte ESPN, qu'une entrée
 * sans score n'a jamais ; il est compté « rapproche-sans-porte » (le chiffre N de G.6, à chaque passe).
 */
export function entreesDuCalendrier365(games, ctx) {
  const bilan = { vus: 0, entrees: { scheduled: 0, postponed: 0 }, comptes: {}, rejets: {}, clubNonResolu: {}, aLire: [] };
  const entrees = [];
  const deja = new Set();
  for (const game of Array.isArray(games) ? games : []) {
    bilan.vus++;
    const cle = game?.id === null || game?.id === undefined ? null : String(game.id);
    if (cle !== null) {
      if (deja.has(cle)) {
        compter(bilan.comptes, 'doublon');
        continue;
      }
      deja.add(cle);
    }
    const comp = competitionDe365(game?.competitionId);
    if (!comp || meta365(game, comp.league).inconnu === 'competition') {
      compter(bilan.rejets, 'competition-inconnue');
      continue;
    }
    const jour = jourUtc365(game?.startTime);
    if (!jour) {
      compter(bilan.comptes, 'sans-heure');
      continue;
    }
    const { statut, compte } = statutPourLeCalendrier365(game);
    compter(bilan.comptes, compte);
    if (!statut) {
      if (compte === 'a-lire') bilan.aLire.push(game?.id ?? null);
      continue;
    }
    if (!texte(game?.homeCompetitor?.name) || !texte(game?.awayCompetitor?.name)) {
      compter(bilan.rejets, 'noms-vides');
      continue;
    }
    const id = identiteDuMatch365(game, ctx);
    if (id.identite !== IDENTITE_TABLE) {
      compter(bilan.rejets, 'club-non-resolu');
      compter(bilan.clubNonResolu, id.identite === IDENTITE_CALENDRIER ? 'rapproche-sans-porte' : id.rapprochement?.premiereFaute ?? id.motif ?? 'inconnu');
      continue;
    }
    if (!texte(id.home?.nom) || !texte(id.away?.nom)) {
      compter(bilan.rejets, 'noms-vides');
      continue;
    }
    entrees.push({ date: jour, league: comp.league, homeName: id.home.nom, awayName: id.away.nom, status: statut, homeGoals: null, awayGoals: null, round: null, source: SOURCE_CALENDRIER_365 });
    bilan.entrees[statut]++;
  }
  return { entrees, bilan };
}

// ---------------------------------------------------------------------------
// 2. Le plan des journées (§ 3.1, H.5)
// ---------------------------------------------------------------------------

/**
 * Le début de la fenêtre proche, comme debutFenetre (matchStatsAutoRefresh.js:213-220) avec l'horloge reçue : la
 * dernière réussite de l'étape moins un jour, sans descendre sous `minimum` jours ni remonter au-delà de
 * RATTRAPAGE_MAX_365 jours. `derniere` : ctx.derniere('calendrier365'), un instant ISO (ou `resumeFrom` + T00:00).
 */
export function debutFenetre365(derniere, minimum, maintenant) {
  const J = jourIso(instant(maintenant));
  const plancher = decaler(J, -minimum);
  if (!instantValide(derniere)) return plancher;
  const depuis = jourIso((typeof derniere === 'number' ? derniere : Date.parse(derniere)) - JOUR_MS);
  const plafond = decaler(J, -RATTRAPAGE_MAX_365);
  if (depuis < plafond) return plafond;
  return depuis < plancher ? depuis : plancher;
}

/**
 * Les journées à lire à cette passe. PUR. `reperes` : ceux de resultats-365.json (D.1, H.5) { fenetreLointaineLe,
 * completudeLe, echecsLointains }. Rend { jourUtc, jourParis, premierePasse, debut, proches, lointaines,
 * lointainesDues, relances, completudeDue } :
 *  - proches : de `debut` à J+3 (J = jour UTC) ; `debut` = le 30/11 à la première passe (repère de l'étape absent),
 *    sinon debutFenetre365(derniere, 1) (J−1, ou plus tôt après un sommeil du PC), jamais avant DEBUT_365 ni J−60 ;
 *  - lointaines : J+4 à J+45 ; `lointainesDues` : première passe, ou fenetreLointaineLe ≠ jour de Paris ;
 *  - relances (seulement si le lointain n'est pas dû) : les journées lointaines en échec aujourd'hui, à moins de 3
 *    lectures et sans alerte, encore dans J+4 à J+45 ;
 *  - completudeDue : completudeLe ≠ jour de Paris.
 */
export function planDesJournees365({ maintenant, derniere = null, reperes = {} } = {}) {
  const t = instant(maintenant);
  const J = jourIso(t);
  const jp = jourParis365(t);
  const premierePasse = !instantValide(derniere);
  const brut = premierePasse ? DEBUT_365 : debutFenetre365(derniere, JOURS_PROCHES_AVANT, t);
  const debut = [brut, DEBUT_365, decaler(J, -RATTRAPAGE_MAX_365)].sort().at(-1);
  const proches = joursDe(debut, decaler(J, JOURS_PROCHES_APRES));
  const lointaines = joursDe(decaler(J, LOINTAIN_DEPUIS), decaler(J, LOINTAIN_JUSQUA));
  const lointainesDues = premierePasse || reperes?.fenetreLointaineLe !== jp;
  const fenetre = new Set(lointaines);
  const relances = lointainesDues
    ? []
    : Object.entries(reperes?.echecsLointains ?? {})
        .filter(([d, e]) => fenetre.has(d) && e?.le === jp && !e.alerte && (Number(e.essais) || 0) < ESSAIS_LOINTAINS_MAX)
        .map(([d]) => d)
        .sort();
  return { jourUtc: J, jourParis: jp, premierePasse, debut, proches, lointaines, lointainesDues, relances, completudeDue: reperes?.completudeLe !== jp };
}

// ---------------------------------------------------------------------------
// 3. La lecture des journées : le mémo de passe, la journée en échec (§ 3.6), le lointain (H.5)
// ---------------------------------------------------------------------------

/** Le mémo de passe partagé (§ 1.2) : Map(jour UTC → Promise<lecture>), dans ctx.jours365 ; créé s'il manque. */
export function memoDesJours365(ctx) {
  if (!ctx || typeof ctx !== 'object') throw new TypeError('calendrier365 : ctx manquant (le mémo de passe ctx.jours365 y vit)');
  if (!(ctx.jours365 instanceof Map)) ctx.jours365 = new Map();
  return ctx.jours365;
}

/**
 * La lecture d'une journée par le mémo : client.jour(date, { videPermis }) au plus une fois par passe. Ne rejette
 * jamais. Rend (et garde) { date, ok, videPermis, games, jour, erreur, nature, message, requetes, horsDeCause,
 * enEchec } ; `enEchec` (le motif du § 3.6) est posé par la lecture du calendrier, et vu par resultats365.
 */
export function lireJour365({ client, ctx, date, videPermis = false }) {
  const memo = memoDesJours365(ctx);
  if (!memo.has(date)) {
    memo.set(
      date,
      Promise.resolve()
        .then(() => client.jour(date, { videPermis }))
        .then(
          (jour) =>
            Array.isArray(jour?.games)
              ? { date, ok: true, videPermis, games: jour.games, jour, erreur: null, nature: null, message: null, requetes: Number(jour.requetes) || 0, horsDeCause: false, enEchec: null }
              : { date, ok: false, videPermis, games: null, jour: null, erreur: null, nature: 'forme', message: `liste du ${date} sans tableau « games »`, requetes: Number(jour?.requetes) || 0, horsDeCause: false, enEchec: null },
          (erreur) => {
            const nature = erreur?.nature ?? 'autre';
            return { date, ok: false, videPermis, games: null, jour: null, erreur, nature, message: String(erreur?.message ?? erreur).slice(0, 500), requetes: Number(erreur?.requetes) || 0, horsDeCause: NATURES_HORS_DE_CAUSE_365.includes(nature), enEchec: null };
          }
        )
    );
  }
  return memo.get(date);
}

/** Les listes lues sans faute dans la passe, pour C6 d'identiteDuMatch365 : (jour) → games | null. */
export async function matchs365DuJourDuMemo(ctx) {
  const lus = new Map();
  for (const [d, p] of memoDesJours365(ctx)) {
    const l = await p;
    if (l.ok && !l.enEchec) lus.set(d, l.games);
  }
  return (d) => lus.get(d) ?? null;
}

/** Combien d'entrées le calendrier gardé attend chaque jour dans nos 72 compétitions (tous statuts) : Map(jour → n). */
export function attendusDuCalendrier365(calendrierGarde) {
  const m = new Map();
  for (const e of Array.isArray(calendrierGarde) ? calendrierGarde : []) {
    if (!e || typeof e.date !== 'string' || !LIGUES_365.has(e.league)) continue;
    m.set(e.date, (m.get(e.date) ?? 0) + 1);
  }
  return m;
}

/** § 3.6 : la liste rend 0 match dans nos 72 compétitions alors que le calendrier gardé en attend au moins 3. */
export function journeeEnEchec365(games, attendus) {
  const nos = (Array.isArray(games) ? games : []).filter((g) => competitionDe365(g?.competitionId)).length;
  const enEchec = nos === 0 && (Number(attendus) || 0) >= ATTENDUS_MIN_365;
  return { enEchec, nos, attendus: Number(attendus) || 0, motif: enEchec ? `0 match dans nos 72 compétitions alors que le calendrier gardé en attend ${attendus} (§ 3.6) : journée en échec, jamais « vide »` : null };
}

function exigerLecture(client, calendrierGarde, ctx) {
  if (typeof client?.jour !== 'function') throw new TypeError('calendrier365 : client365 manquant (client.jour)');
  if (!Array.isArray(calendrierGarde)) throw new TypeError('calendrier365 : calendrierGarde manquant (le tableau de season-calendar.json)');
  memoDesJours365(ctx);
}

/** Pose le motif du § 3.6 sur les lectures réussies (dans le mémo : resultats365 le voit aussi). */
function marquerLesEchecs(lectures, attendus) {
  for (const l of lectures) {
    if (!l.ok) continue;
    const e = journeeEnEchec365(l.games, attendus.get(l.date) ?? 0);
    if (e.enEchec) l.enEchec = e.motif;
  }
}

async function traduire(lectures, { calendrierGarde, ctx, lecteurs }) {
  const matchs365DuJour = await matchs365DuJourDuMemo(ctx);
  const games = lectures.filter((l) => l.ok && !l.enEchec).flatMap((l) => l.games);
  return entreesDuCalendrier365(games, { lecteurs, calendrierGarde, matchs365DuJour });
}

/**
 * 29/12/2026 : les heures de coup d'envoi des journées proches lues sans faute, retenues pour l'analyse IA d'avant coup
 * d'envoi (heuresDuCoupDEnvoi365.js) : chaque match « scheduled » sous le jour et les noms qu'entreesDuCalendrier365
 * envoie à la fusion du calendrier (ceux qu'elle écrit pour une entrée nouvelle ; une entrée gardée sous une autre
 * graphie n'a pas d'heure, comme avant), match par match (rien de recopié). Aucune lecture de plus ; une faute ici ne
 * touche jamais l'étape (l'analyse d'avant coup d'envoi laisse alors ces matchs comme avant). Les lecteurs du magasin
 * sont synchrones et
 * l'étape tourne dans le serveur : la main lui est rendue tous les MATCHS_PAR_TOUR_365 matchs, pour que ce second
 * passage ne le tienne jamais d'un seul tenant ; les heures ne sont retenues qu'une fois tout lu.
 */
const MATCHS_PAR_TOUR_365 = 20;

async function retenirLesHeuresDesJournees365(lectures, { calendrierGarde, ctx, lecteurs, maintenant }) {
  try {
    const idCtx = { lecteurs, calendrierGarde, matchs365DuJour: await matchs365DuJourDuMemo(ctx) };
    const journees = [];
    let vus = 0;
    for (const l of lectures) {
      if (!l.ok || l.enEchec) continue;
      const heures = [];
      for (const game of Array.isArray(l.games) ? l.games : []) {
        const kickoff = Date.parse(game?.startTime ?? '');
        if (!Number.isFinite(kickoff)) continue;
        if (++vus % MATCHS_PAR_TOUR_365 === 0) await new Promise((rendre) => setImmediate(rendre));
        for (const e of entreesDuCalendrier365([game], idCtx).entrees) {
          if (e.status === 'scheduled') heures.push({ league: e.league, date: e.date, homeName: e.homeName, awayName: e.awayName, kickoff });
        }
      }
      journees.push({ date: l.date, heures });
    }
    retenirLesHeures365(journees, maintenant);
  } catch {
    // jamais l'étape
  }
}

const enBref = (l) => ({ date: l.date, ok: l.ok && !l.enEchec, matchs: l.ok ? l.games.length : null, nature: l.ok ? (l.enEchec ? 'vide' : null) : l.nature, message: l.ok ? l.enEchec : l.message, requetes: l.requetes });

/**
 * Les journées proches de la passe (du début de fenêtre à J+3), lues par le mémo, traduites. Rend { plan, jours,
 * entrees, bilan, failedDates, resumeFrom } : `failedDates` = les journées en échec (erreur du client, ou § 3.6),
 * `resumeFrom` = la première (le repère de l'étape n'avance que jusque-là, comme fotMobCalendar.js).
 */
export async function lireLesJourneesProches365({ client, calendrierGarde, derniere = null, reperes = {}, maintenant, ctx, lecteurs }) {
  exigerLecture(client, calendrierGarde, ctx);
  const plan = planDesJournees365({ maintenant, derniere, reperes });
  const lectures = [];
  for (const d of plan.proches) lectures.push(await lireJour365({ client, ctx, date: d }));
  marquerLesEchecs(lectures, attendusDuCalendrier365(calendrierGarde));
  const { entrees, bilan } = await traduire(lectures, { calendrierGarde, ctx, lecteurs });
  await retenirLesHeuresDesJournees365(lectures, { calendrierGarde, ctx, lecteurs, maintenant });
  const failedDates = lectures.filter((l) => !l.ok || l.enEchec).map((l) => l.date).sort();
  return { plan, jours: lectures.map(enBref), entrees, bilan, failedDates, resumeFrom: failedDates[0] ?? null };
}

/** Les repères du lointain après lecture (H.5) : fenetreLointaineLe, echecsLointains ; et les alertes du 3e échec. */
function reperesDuLointain(reperes, plan, lectures) {
  const jp = plan.jourParis;
  const fenetre = new Set(plan.lointaines);
  const echecs = plan.lointainesDues
    ? {}
    : Object.fromEntries(Object.entries(reperes?.echecsLointains ?? {}).filter(([d, e]) => fenetre.has(d) && e?.le === jp));
  const alertes = [];
  for (const l of lectures) {
    if (l.ok && !l.enEchec) {
      delete echecs[l.date];
      continue;
    }
    const avant = echecs[l.date];
    const compte = !(!l.ok && l.horsDeCause);
    const essais = (Number(avant?.essais) || 0) + (compte ? 1 : 0);
    const nature = l.ok ? 'vide' : l.nature;
    const message = String(l.ok ? l.enEchec : l.message).slice(0, 300);
    const e = { le: jp, essais, nature, message, horsDeCause: !compte, alerte: essais >= ESSAIS_LOINTAINS_MAX };
    echecs[l.date] = e;
    if (e.alerte) {
      alertes.push({
        cle: 'controle365',
        sorte: 'absente-chez-365',
        jour: l.date,
        essais,
        nature,
        message: `Journée du ${l.date} absente chez 365Scores : ${essais} lectures en échec aujourd’hui (${message})`
      });
    }
  }
  const sortie = { ...(reperes ?? {}), echecsLointains: echecs };
  if (plan.lointainesDues) sortie.fenetreLointaineLe = jp;
  return { reperes: sortie, alertes };
}

/**
 * Le lointain de la passe : J+4 à J+45 si c'est dû (une fois par jour de Paris, ou à la première passe), sinon les
 * seules journées lointaines en échec aujourd'hui (3 lectures au plus), jamais J+4 à J+45 en entier. Lu avec
 * videPermis, par le mémo, traduit. Rend { plan, jours, entrees, bilan, enEchec, reperes, alertes } : `reperes` =
 * les repères reçus avec fenetreLointaineLe (posé même si des journées échouent : le repère n'est jamais bloqué) et
 * echecsLointains ; `alertes` = « absente chez 365Scores » à la 3e lecture en échec d'une journée.
 */
export async function lireLesJourneesLointaines365({ client, calendrierGarde, derniere = null, reperes = {}, maintenant, ctx, lecteurs }) {
  exigerLecture(client, calendrierGarde, ctx);
  const plan = planDesJournees365({ maintenant, derniere, reperes });
  const aLire = plan.lointainesDues ? plan.lointaines : plan.relances;
  const lectures = [];
  for (const d of aLire) lectures.push(await lireJour365({ client, ctx, date: d, videPermis: true }));
  marquerLesEchecs(lectures, attendusDuCalendrier365(calendrierGarde));
  const { entrees, bilan } = await traduire(lectures, { calendrierGarde, ctx, lecteurs });
  const { reperes: nouveaux, alertes } = reperesDuLointain(reperes, plan, lectures);
  const enEchec = lectures.filter((l) => !l.ok || l.enEchec).map((l) => l.date).sort();
  return { plan, jours: lectures.map(enBref), entrees, bilan, enEchec, reperes: nouveaux, alertes };
}

// ---------------------------------------------------------------------------
// 4. Le contrôle de complétude (§ 3.6), une fois par jour
// ---------------------------------------------------------------------------

/**
 * Les entrées du calendrier gardé encore « scheduled » de `depuis` à `jusqua`, dans nos 72 compétitions, sans verdict
 * final dans resultats-365.json (`rencontres` : même compétition, même jour, mêmes noms FotMob).
 */
export function entreesEnSuspens365(calendrierGarde, resultats365, { depuis, jusqua }) {
  const finals = new Map();
  for (const r of Object.values(resultats365?.rencontres ?? {})) {
    if (!r || !VERDICTS_FINALS_365.includes(r.verdict)) continue;
    const k = `${r.league}\u0000${r.date}`;
    if (!finals.has(k)) finals.set(k, []);
    finals.get(k).push(r);
  }
  return (Array.isArray(calendrierGarde) ? calendrierGarde : []).filter((e) => {
    if (!e || e.status !== 'scheduled' || !LIGUES_365.has(e.league) || typeof e.date !== 'string' || e.date < depuis || e.date > jusqua) return false;
    const traites = finals.get(`${e.league}\u0000${e.date}`) ?? [];
    return !traites.some((r) => teamNamesEqual(r.home?.nom, e.homeName) && teamNamesEqual(r.away?.nom, e.awayName));
  });
}

const entreeEnBref = (e) => ({ date: e.date, league: e.league, homeName: e.homeName, awayName: e.awayName });

/** L'entrée envoyée à la fusion pour un match retrouvé plus tard (branche existante de merge-season-calendar.mjs:198). */
function entreeDeReport(e, nouvelleDate) {
  return { date: e.date, postponedTo: nouvelleDate, league: e.league, homeName: e.homeName, awayName: e.awayName, status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: SOURCE_CALENDRIER_365 };
}

/** Les suites de jours consécutifs, coupées en fenêtres de 14 jours au plus. */
function fenetresDe(jours) {
  const sortie = [];
  let courante = [];
  for (const d of [...jours].sort()) {
    if (courante.length && (decaler(courante.at(-1), 1) !== d || courante.length === 14)) {
      sortie.push(courante);
      courante = [];
    }
    courante.push(d);
  }
  if (courante.length) sortie.push(courante);
  return sortie;
}

/**
 * Le contrôle de complétude (§ 3.6), une fois par jour de Paris (repère completudeLe), `budget` requêtes au plus
 * (20). Pour chaque compétition dont le calendrier gardé a des entrées de J−7 à J−1 encore « scheduled » et sans
 * verdict final (entreesEnSuspens365) : client.calendrier(competitionId, { depuis: J−7, jusqua: J−1, attendus }),
 * `attendus` = les jours UTC de ces entrées (une réponse vide est une ERREUR : compétition en échec, jamais « rien »).
 * Chaque entrée est cherchée par ses deux clubs (identités de la table de B, mêmes noms FotMob, même sens) :
 *  - retrouvée le même jour → `candidats` (candidat ordinaire de resultats365), et sa traduction au calendrier
 *    (un report y devient « postponed ») ;
 *  - retrouvée plus tard, à 120 jours au plus (dans la fenêtre, dans les journées déjà lues de la passe, ou par
 *    calendrier() dans le même budget) → { date ancienne, postponedTo: nouvelle, source: '365scores' } : le fantôme
 *    part (merge-season-calendar.mjs, branche existante) ;
 *  - introuvable, toute la période cherchée → `introuvables`, alerte « controle365 », sorte « absente-chez-365 » ;
 *  - cherchée en partie seulement (budget, erreur) → `nonVerifiees` (aucune alerte ; le contrôle de demain la reprend) ;
 *  - jour UTC avant DEBUT_365 → `avantDebut` seulement (sorte « absente avant le 30/11 », score 365Scores ; le verdict
 *    ESPN est à l'étape), JAMAIS écrit.
 * completudeLe est posé, sauf si une fermeture ou le budget du client a coupé le contrôle (repris à la passe suivante).
 * Rend { fait, raison, appels, requetes, competitions, candidats, entrees, introuvables, avantDebut, nonVerifiees,
 * alertes, reperes }.
 */
export async function controleDeCompletude365({ client, calendrierGarde, resultats365 = null, reperes = {}, maintenant, ctx, lecteurs, budget = COMPLETUDE_REQUETES_MAX }) {
  const t = instant(maintenant);
  const J = jourIso(t);
  const jp = jourParis365(t);
  const sortie = { fait: false, raison: null, appels: 0, requetes: 0, competitions: [], candidats: [], entrees: [], introuvables: [], avantDebut: [], nonVerifiees: [], alertes: [], reperes: { ...(reperes ?? {}) } };
  if (reperes?.completudeLe === jp) return { ...sortie, raison: 'contrôle de complétude déjà fait aujourd’hui (repère completudeLe)' };
  if (typeof client?.calendrier !== 'function') throw new TypeError('calendrier365 : client365 manquant (client.calendrier)');
  if (!Array.isArray(calendrierGarde)) throw new TypeError('calendrier365 : calendrierGarde manquant (le tableau de season-calendar.json)');
  const depuis = decaler(J, -COMPLETUDE_JOURS);
  const jusqua = decaler(J, -1);
  const parLigue = new Map();
  for (const e of entreesEnSuspens365(calendrierGarde, resultats365, { depuis, jusqua })) {
    if (!parLigue.has(e.league)) parLigue.set(e.league, []);
    parLigue.get(e.league).push(e);
  }
  const matchs365DuJour = await matchs365DuJourDuMemo(ctx);
  const idCtx = { lecteurs, calendrierGarde, matchs365DuJour };
  const identites = new Map();
  const identiteDe = (g) => {
    const k = String(g?.id);
    if (!identites.has(k)) identites.set(k, identiteDuMatch365(g, idCtx));
    return identites.get(k);
  };
  const egal = (place, nom) => Boolean(place) && (teamNamesEqual(nom, place.nom) || teamNamesEqual(nom, place.nomFotmob));
  const memeAffiche = (g, e) => {
    const id = identiteDe(g);
    return id.identite === IDENTITE_TABLE && id.league === e.league && egal(id.home, e.homeName) && egal(id.away, e.awayName);
  };
  let interrompu = null;
  const appeler = async (competitionId, de, a, attendus) => {
    if (interrompu) return { ok: false, nature: interrompu, message: `contrôle coupé par le client (${interrompu})` };
    // 20 appels au plus : chaque appel coûte au moins une requête, la borne vaut pour les deux.
    if (sortie.appels >= budget || sortie.requetes >= budget) return { ok: false, nature: 'budget-completude', message: `${budget} appels de complétude au plus : atteint` };
    sortie.appels++;
    try {
      const res = await client.calendrier(competitionId, { depuis: de, jusqua: a, attendus });
      sortie.requetes += Math.max(1, Number(res?.requetes) || 0);
      return { ok: true, games: Array.isArray(res?.games) ? res.games : [] };
    } catch (erreur) {
      sortie.requetes += Number(erreur?.requetes) || 0;
      const nature = erreur?.nature ?? 'autre';
      if (NATURES_HORS_DE_CAUSE_365.includes(nature)) interrompu = nature;
      return { ok: false, nature, message: String(erreur?.message ?? erreur).slice(0, 300) };
    }
  };
  /** Les matchs d'une compétition, par ses identifiants 365Scores ; la réponse vide face à des attendus = échec. */
  const lireLaCompetition = async (comp, de, a, attendus) => {
    const games = [];
    for (const id of comp.ids365) {
      const r = await appeler(id, de, a, comp.ids365.length === 1 ? attendus : []);
      if (!r.ok) return r;
      games.push(...r.games);
    }
    if (comp.ids365.length > 1 && !games.length && attendus.length) return { ok: false, nature: 'vide', message: `aucun match de ${comp.league} du ${de} au ${a}, face à ${attendus.length} jour(s) attendu(s)` };
    return { ok: true, games };
  };
  /** Le premier match de la même affiche après `e.date`, à 120 jours au plus, parmi `games` ; ou null. */
  const plusTardDans = (games, e) => {
    const limite = decaler(e.date, REPORT_MAX_JOURS_365);
    let meilleur = null;
    for (const g of games) {
      const d = jourUtc365(g?.startTime);
      if (!d || d <= e.date || d > limite || !memeAffiche(g, e)) continue;
      if (!meilleur || d < meilleur.jour) meilleur = { g, jour: d };
    }
    return meilleur;
  };
  const joursDuMemo = [...memoDesJours365(ctx).keys()].filter((d) => Array.isArray(matchs365DuJour(d))).sort();
  const gamesDuMemo = joursDuMemo.flatMap((d) => matchs365DuJour(d));

  // Phase 1 : J−7 à J−1, une compétition à la fois (la plus ancienne entrée d'abord).
  const ordre = [...parLigue.keys()].sort((x, y) => parLigue.get(x)[0].date.localeCompare(parLigue.get(y)[0].date) || x.localeCompare(y));
  const aSuivre = [];
  for (const league of ordre) {
    const entrees = parLigue.get(league).sort((x, y) => x.date.localeCompare(y.date));
    const comp = competitionDuMagasin(league);
    const fiche = { league, ids365: [...comp.ids365], entrees: entrees.length, lue: false, nature: null, message: null };
    sortie.competitions.push(fiche);
    const lu = await lireLaCompetition(comp, depuis, jusqua, [...new Set(entrees.map((e) => e.date))].sort());
    fiche.lue = lu.ok;
    if (!lu.ok) {
      fiche.nature = lu.nature;
      fiche.message = lu.message;
      for (const e of entrees) sortie.nonVerifiees.push({ ...entreeEnBref(e), nature: lu.nature });
      continue;
    }
    for (const e of entrees) {
      const meme = lu.games.find((g) => jourUtc365(g?.startTime) === e.date && memeAffiche(g, e)) ?? null;
      const plusTard = meme ? null : plusTardDans([...lu.games, ...gamesDuMemo], e);
      if (e.date < DEBUT_365) {
        const g = meme ?? plusTard?.g ?? null;
        sortie.avantDebut.push({ ...entreeEnBref(e), sorte: 'absente-avant-debut', trouve: g ? { gameId: g.id ?? null, jour: jourUtc365(g.startTime), score: [but(g.homeCompetitor?.score), but(g.awayCompetitor?.score)], statut: g.statusText ?? null } : null });
        continue;
      }
      if (meme) {
        sortie.candidats.push(meme);
        sortie.entrees.push(...entreesDuCalendrier365([meme], idCtx).entrees);
        continue;
      }
      if (plusTard) {
        sortie.entrees.push(entreeDeReport(e, plusTard.jour));
        continue;
      }
      aSuivre.push({ e, comp, couverts: new Set([...joursDe(depuis, jusqua), ...joursDuMemo]) });
    }
  }

  // Phase 2 : les journées qui manquent pour suivre un report (à 120 jours au plus), par calendrier(), dans le budget.
  const parComp = new Map();
  for (const x of aSuivre) {
    if (!parComp.has(x.comp.league)) parComp.set(x.comp.league, []);
    parComp.get(x.comp.league).push(x);
  }
  for (const [, suivis] of parComp) {
    const comp = suivis[0].comp;
    const couverts = suivis[0].couverts;
    const besoin = new Set(suivis.flatMap((x) => joursDe(decaler(x.e.date, 1), decaler(x.e.date, REPORT_MAX_JOURS_365))));
    const lus = [];
    for (const fenetre of fenetresDe([...besoin].filter((d) => !couverts.has(d)))) {
      const r = await lireLaCompetition(comp, fenetre[0], fenetre.at(-1), []);
      if (!r.ok) break;
      for (const d of fenetre) couverts.add(d);
      lus.push(...r.games);
      if (suivis.every((x) => plusTardDans(lus, x.e))) break;
    }
    for (const x of suivis) {
      const plusTard = plusTardDans(lus, x.e);
      if (plusTard) {
        sortie.entrees.push(entreeDeReport(x.e, plusTard.jour));
        continue;
      }
      const complet = joursDe(decaler(x.e.date, 1), decaler(x.e.date, REPORT_MAX_JOURS_365)).every((d) => couverts.has(d));
      if (!complet) {
        sortie.nonVerifiees.push({ ...entreeEnBref(x.e), nature: 'recherche-incomplete' });
        continue;
      }
      sortie.introuvables.push(entreeEnBref(x.e));
      sortie.alertes.push({
        cle: 'controle365',
        sorte: 'absente-chez-365',
        ...entreeEnBref(x.e),
        message: `${x.e.homeName} – ${x.e.awayName} (${x.e.league}, ${x.e.date}) : introuvable chez 365Scores, ni ce jour-là ni dans les ${REPORT_MAX_JOURS_365} jours suivants`
      });
    }
  }
  sortie.fait = true;
  if (interrompu) sortie.raison = `contrôle coupé par le client (${interrompu}) : repris à la passe suivante`;
  else sortie.reperes.completudeLe = jp;
  return sortie;
}

// ---------------------------------------------------------------------------
// 5. L'écriture (comme fotMobCalendar.js:226-245)
// ---------------------------------------------------------------------------

let numeroDeTampon = 0;

/** Supprime un tampon ; s'il résiste, il reste dans le dossier temporaire du système, sans conséquence. */
function supprimerTampon(fichier) {
  try {
    fs.rmSync(fichier, { force: true });
  } catch {
    // Nom unique, hors du projet : rien ne le relira.
  }
}

/** Dernière ligne JSON d'une sortie de script, ou le texte brut (bilanDe de fotMobCalendar.js). */
function bilanDe(stdout) {
  const ligne = String(stdout ?? '').trim().split('\n').pop();
  try {
    return JSON.parse(ligne);
  } catch {
    return { raw: String(stdout ?? '').trim() };
  }
}

/**
 * Fusionne `entrees` dans le calendrier `cheminCalendrier` par scripts/merge-season-calendar.mjs : un tampon dans le
 * dossier temporaire du système (jamais dans data/runtime), le script lancé avec le chemin du calendrier et celui du
 * tampon, le bilan lu sur sa sortie standard, le tampon toujours supprimé. Par défaut (`refuserFini`), une entrée
 * « finished » n'est jamais envoyée (R8 : le calendrier n'écrit pas un résultat). Ne lève que pour un appel mal formé.
 * Rend { envoyees, refusees, merge, mergeError } ; `merge` = { created, updated, unchanged, skipped, moved, removed,
 * conflicts, postponed, total }.
 */
export async function ecrireCalendrier365(entrees, { cheminCalendrier, script = SCRIPT_FUSION_CALENDRIER, dossierTampon = os.tmpdir(), refuserFini = true } = {}) {
  if (typeof cheminCalendrier !== 'string' || !cheminCalendrier.trim()) throw new TypeError('ecrireCalendrier365 : cheminCalendrier manquant');
  const liste = (Array.isArray(entrees) ? entrees : []).filter((e) => e && typeof e === 'object');
  const envoyees = liste.filter((e) => !(refuserFini && e.status === 'finished'));
  const sortie = { envoyees: envoyees.length, refusees: liste.length - envoyees.length, merge: null, mergeError: null };
  if (!envoyees.length) return sortie;
  const tampon = path.join(dossierTampon, `cotemaster-calendrier-365-${process.pid}-${Date.now()}-${++numeroDeTampon}.json`);
  try {
    fs.writeFileSync(tampon, JSON.stringify(envoyees));
    const { stdout } = await lancerNode([script, cheminCalendrier, tampon], { maxBuffer: 64 * 1024 * 1024 });
    sortie.merge = bilanDe(stdout);
  } catch (error) {
    // Calendrier illisible (le script refuse alors d'écrire, code 2) ou disque : signalé, jamais levé.
    sortie.mergeError = `${error.stdout ?? ''}${error.stderr ?? error.message}`.trim().slice(-2000);
  } finally {
    supprimerTampon(tampon);
  }
  return sortie;
}
