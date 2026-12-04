#!/usr/bin/env node
/**
 * retirer-365.mjs — le retour arrière du branchement 365Scores (conception C-E1, § 13.2 point 3, § 13.3, annexe H.6 ;
 * lot 13 « T », 03/12/2026). Mode d'emploi : LISEZMOI-temoins.md.
 *
 *   À BLANC (par défaut, rien n'est écrit) :
 *     node server/scripts/sources365/retirer-365.mjs --base <match-stats.db> --runtime <dossier runtime>
 *   POUR DE BON :
 *     node server/scripts/sources365/retirer-365.mjs --base <db> --runtime <dossier> --apply --sauvegarde <copie de la base>
 *   SON TÉMOIN (H.6), sur une copie après I1 puis après le retrait :
 *     node server/scripts/sources365/retirer-365.mjs --temoin --base <copie> --runtime <runtime de la copie>
 *        [--avant-base <db d'avant I1>] [--avant-runtime <runtime d'avant I1>] [--rouge] [--travail <dossier>]
 *   RETOUR ARRIÈRE DU CODE SEUL (§ 13.2 point 3 ; relecture Fable I5, 04/12/2026) : seulement les points 5, 6 et 7 ci-dessous
 *   (fichiers 365 rangés ; alertes, repères et détails 365 effacés) ; la base, match-results.json, le calendrier et les
 *   règlements ne sont ni lus ni touchés. À blanc par défaut, puis la même commande avec --apply (pas de --sauvegarde : la
 *   base n'est pas ouverte). À LANCER AVANT le `git revert` du commit de la séance, qui efface ce script ; serveur fermé :
 *     node server/scripts/sources365/retirer-365.mjs --fichiers-seuls --runtime <dossier runtime> [--apply]
 *   Le retour arrière des données (sans --fichiers-seuls) se lance lui aussi AVANT le `git revert` (I5).
 *
 * Ce qu'il fait, dans cet ordre (§ 13.3 puis § 13.2 point 3) :
 *  1. retire du magasin les rangées `source_ref LIKE '365:%' AND fotmob_id IS NULL` (une transaction, comptes revérifiés) ;
 *  2. retire de match-results.json les résultats `source: '365scores'`, ceux dont Pierre a corrigé le score compris (§ 13.3 à
 *     la lettre) : le plan les LISTE à part, avec l'ancien et le nouveau score quand on les connaît (Reprise 1) ;
 *  3. remet en « scheduled » (sans score) les entrées du calendrier finies par 365Scores (« finished », source 365scores) ;
 *     il ne défait NI les `source` réécrits (Q13), NI les rencontres créées, NI les règlements : il LISTE les paris et les
 *     pronostics réglés sur ces matchs, à revoir à la main ; il ne défait pas non plus les re-programmations ni les
 *     reports que 365Scores a faits (vrais) : son témoin les liste à part, « laissées (vraies, venues de 365Scores) » (lot TW) ;
 *  4. range les 5 fichiers 365 sous `<nom>.retire-AAAA-MM-JJ.json` ; 5. efface les alertes `source365` et `controle365` de
 *     refresh-status.json (atomicJson) et, depuis la relecture Fable (B2, 04/12), les repères des deux étapes 365
 *     (`stepsLastSuccess.calendrier365` et `.resultats365`) et leurs `details` dans `history` : une reprise de 365Scores
 *     refait alors une première passe (depuis le 30/11, plafonds de première passe, compteurs d'alerte à zéro) au lieu de
 *     repartir de la veille de son dernier repère et de perdre les journées retirées. Au redémarrage, l'appli écrit un
 *     bascule-365.json neuf (H.6).
 *
 * Gardes : il REFUSE DE TOURNER si quelque chose répond sur le port 4000 (le serveur de CôteMaster) ET que la base OU le
 * runtime visés sont les vrais (hors du bac à sable) ; sur des copies sous le bac (à blanc, --apply sur la copie d'I1,
 * --temoin), le port n'est pas sondé : l'appli de Pierre peut tourner (Reprise 1, réponse 1 de l'orchestrateur, 03/12).
 * Il ne tue jamais aucun processus. Il refuse une base sous OneDrive, une base qui n'est ni sous
 * %USERPROFILE%\CoteMaster\bac-a-sable ni la vraie base donnée en clair par --base, et un runtime qui n'est ni sous le
 * bac à sable ni celui de ce code (ces refus passent avant la sonde). Il n'écrit rien sans --apply, ni sans une sauvegarde de la base déjà
 * faite (--sauvegarde : il vérifie qu'elle existe, qu'elle est une base SQLite, et le dit). Le témoin ne lit que des copies
 * sous le bac à sable, et n'écrit que dans son dossier de travail (le rouge). Son rouge connu pose TROIS fautes dans une
 * copie du runtime d'après : un fichier 365 laissé actif (H.6), depuis le lot TW un `round` laissé sur une entrée du
 * calendrier, et depuis la relecture Fable (B2) un repère `stepsLastSuccess.resultats365` laissé dans refresh-status.json ;
 * il n'a « bien rougi » que si les trois rougissent.
 * Codes de sortie : 0 fait (ou rien à faire) ; 1 échec en cours d'écriture, ou témoin ROUGE ; 2 refus ; 3 le rouge du
 * témoin n'a pas rougi.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readJsonFile, writeJsonAtomic } from '../../src/utils/atomicJson.js';
import { RACINE_BAC, VRAIE_BASE } from '../../src/config/bacASable.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.resolve(ICI, '..', '..');
const PISTE = path.dirname(path.dirname(SERVEUR));
export const RUNTIME_DU_CODE = path.join(SERVEUR, 'data', 'runtime');
export const SOURCE_365 = '365scores';
/** Les 5 fichiers 365 de data/runtime (§ 13.2 point 3 ; recoupés dans le code de la piste le 03/12, ajout 5). */
export const FICHIERS_365 = Object.freeze(['resultats-365.json', 'bascule-365.json', 'sante-365.json', 'sante-espn.json', 'corrections-365.json']);
export const ALERTES_365 = Object.freeze(['source365', 'controle365']);
/** Les clés des deux étapes 365 (etapes365.js, creerEtapes365) : leurs repères et leurs `details` partent au retrait (B2). */
export const ETAPES_365 = Object.freeze(['calendrier365', 'resultats365']);
/** Écrits pendant I1 par des étapes ORDINAIRES (pas 365) : connus du témoin, jamais « neufs inconnus ». */
export const FICHIERS_ORDINAIRES_CONNUS = Object.freeze(['calibration-en-cours.json', 'controle-quotidien.json', 'sante-fotmob.json']);
export const PORT_COTEMASTER = 4000;
/** La condition du § 13.3 ; la fourchette `>= '365:' AND < '365;'` est la même (« ; » suit « : ») et prend l'index. */
export const OU_365 = "source_ref >= '365:' AND source_ref < '365;' AND source_ref LIKE '365:%' AND fotmob_id IS NULL";
export const SQL_RANGEES_365 = `SELECT match_key, match_id, source_ref, date, league, home_name, away_name, home_goals, away_goals, controle FROM matches WHERE ${OU_365}`;
export const SQL_RETRAIT_365 = `DELETE FROM matches WHERE ${OU_365}`;

const abs = (p) => path.resolve(String(p));
const memeChemin = (a, b) => abs(a).toLowerCase() === abs(b).toLowerCase();
const sous = (p, dossier) => abs(p).toLowerCase().startsWith(`${abs(dossier).toLowerCase()}${path.sep}`);
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const jourIso = (d = new Date()) => d.toISOString().slice(0, 10);

// ---------------------------------------------------------------------------------------------------------------------
// Gardes
// ---------------------------------------------------------------------------------------------------------------------
/** Les refus de chemins. `copieSeulement` (le témoin) : sous le bac à sable, sans exception. */
export function refusDesChemins({ base, runtime, bac = RACINE_BAC, vraieBase = VRAIE_BASE, runtimeReel = RUNTIME_DU_CODE, copieSeulement = false, sansBase = false }) {
  const r = [];
  // I5 (04/12) : --fichiers-seuls n'ouvre pas la base ; lireOptionsRetrait refuse alors --base, seul le runtime est jugé.
  if (sansBase) {
    if (base) r.push('--fichiers-seuls ne lit pas la base : --base n’a rien à faire ici');
  } else if (!base) r.push('--base manque : le chemin de la base se donne toujours en clair');
  else if (/onedrive/i.test(abs(base))) r.push(`la base ${abs(base)} est sous OneDrive`);
  else if (!sous(base, bac) && (copieSeulement || !memeChemin(base, vraieBase))) r.push(`la base ${abs(base)} n'est ${copieSeulement ? 'pas sous' : 'ni sous'} ${bac}${copieSeulement ? ' (le témoin ne lit que des copies)' : ` ni la vraie base ${vraieBase}`}`);
  if (!runtime) r.push('--runtime manque : le dossier des fichiers d’exécution se donne toujours en clair');
  else if (!sous(runtime, bac) && (copieSeulement || !memeChemin(runtime, runtimeReel))) r.push(`le runtime ${abs(runtime)} n'est ${copieSeulement ? 'pas sous' : 'ni sous'} ${bac}${copieSeulement ? '' : ` ni celui de ce code (${runtimeReel})`}`);
  return r;
}

/** La sauvegarde exigée avant --apply : un fichier existant, non vide, qui commence comme une base SQLite. */
export function etatDeLaSauvegarde(chemin, base, { stat = (p) => fs.statSync(p), debut = lireDebut } = {}) {
  if (!chemin) return { ok: false, raison: '--apply exige --sauvegarde <copie de la base déjà faite> : rien n’est écrit sans elle' };
  if (base && memeChemin(chemin, base)) return { ok: false, raison: 'la sauvegarde est la base elle-même' };
  let s;
  try {
    s = stat(chemin);
  } catch {
    return { ok: false, raison: `sauvegarde introuvable : ${abs(chemin)}` };
  }
  if (!s.isFile() || !(s.size > 0)) return { ok: false, raison: `sauvegarde vide ou pas un fichier : ${abs(chemin)}` };
  const tete = debut(chemin);
  if (!(tete.length >= 16 && tete.subarray(0, 15).toString('latin1') === 'SQLite format 3' && tete[15] === 0)) return { ok: false, raison: `${abs(chemin)} n'est pas une base SQLite` };
  return { ok: true, raison: `sauvegarde trouvée : ${abs(chemin)} (${(s.size / 1e9).toFixed(2)} Go, du ${new Date(s.mtimeMs).toISOString()})`, taille: s.size, date: new Date(s.mtimeMs).toISOString() };
}
function lireDebut(p) {
  const fd = fs.openSync(p, 'r');
  try {
    const b = Buffer.alloc(16);
    const n = fs.readSync(fd, b, 0, 16, 0);
    return b.subarray(0, n);
  } finally {
    fs.closeSync(fd);
  }
}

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

/** Le serveur de CôteMaster est-il fermé ? Tout ce qui n'est pas « fermé » (ou une adresse inconnue de ce PC) refuse. */
export async function serveurFerme({ sonder = sonderPort, port = PORT_COTEMASTER } = {}) {
  const etats = [];
  for (const h of ['127.0.0.1', '::1']) etats.push([h, await sonder(port, h)]);
  const ouverts = etats.filter(([, e]) => e !== 'ferme' && !/^erreur (EADDRNOTAVAIL|EAFNOSUPPORT|ENETUNREACH|EHOSTUNREACH)/.test(e));
  return { ferme: ouverts.length === 0, etats, raison: ouverts.map(([h, e]) => `${h}:${port} ${e}`).join(', ') };
}

/**
 * Reprise 1 (réponse 1 de l'orchestrateur, 03/12) : la base OU le runtime visés sont-ils les vrais (hors du bac à sable) ?
 * Les refus de chemins (OneDrive, hors du bac sauf la vraie base et le runtime de ce code) passent avant, et restent.
 */
export const cibleReelle = ({ base, runtime, bac = RACINE_BAC }) => [base, runtime].some((p) => p && !sous(p, bac));

/** Le port 4000 n'est sondé que pour une cible réelle ; sur des copies sous le bac, pas de refus, l'appli peut tourner. */
export async function refusDuPort({ base, runtime, bac = RACINE_BAC, sonder = sonderPort, port = PORT_COTEMASTER }) {
  if (!cibleReelle({ base, runtime, bac })) return { refus: null, sonde: false, raison: `copies sous ${abs(bac)} : port ${port} non sondé` };
  const s = await serveurFerme({ sonder, port });
  if (s.ferme) return { refus: null, sonde: true, raison: `vraie base ou vrai runtime : port ${port} sondé, fermé` };
  return { refus: `quelque chose répond sur le port ${port} (${s.raison}) et la cible est la vraie base ou le vrai runtime : fermer CôteMaster d'abord ; ce script ne tue aucun processus`, sonde: true, raison: s.raison };
}

// ---------------------------------------------------------------------------------------------------------------------
// Le plan (pur)
// ---------------------------------------------------------------------------------------------------------------------
/** Le format d'un fichier JSON écrit par l'appli, pour le réécrire à l'identique hors changements. */
export function formatDe(texte) {
  const m = /^[[{]\r?\n([ \t]+)/.exec(String(texte ?? ''));
  return { indent: m ? (m[1].startsWith('\t') ? '\t' : m[1].length) : 0, finalNewline: /\n$/.test(String(texte ?? '')) };
}

/** `resultats-365.json` → `resultats-365.retire-2026-12-03.json` (puis -2, -3… si le nom est pris : rien n'est écrasé). */
export function nomRetire(nom, jour, existe = () => false) {
  const racine = nom.replace(/\.json$/, '');
  for (let i = 1; ; i++) {
    const n = `${racine}.retire-${jour}${i > 1 ? `-${i}` : ''}.json`;
    if (!existe(n)) return n;
  }
}

/** refresh-status.json sans les deux alertes 365 ; `effacees` : celles qui y étaient. */
export function sansAlertes365(statut) {
  const alerts = statut?.alerts && typeof statut.alerts === 'object' ? statut.alerts : null;
  const effacees = alerts ? ALERTES_365.filter((k) => Object.hasOwn(alerts, k)) : [];
  if (!effacees.length) return { statut, effacees };
  const restent = Object.fromEntries(Object.entries(alerts).filter(([k]) => !ALERTES_365.includes(k)));
  return { statut: { ...statut, alerts: restent }, effacees };
}

/**
 * Relecture Fable B2 (04/12/2026) : ce qui reste des deux étapes 365 dans refresh-status.json. `reperes` : les clés de
 * `stepsLastSuccess` (ctx.derniere : première passe ou non, début de la fenêtre proche) ; `details` : les étapes 365 de
 * `history` qui gardent des `details` (ctx.derniersDetails : compteurs des alertes source365 et espnMuet), une ligne
 * « clé (passe finie le …) » par étape.
 */
export function traces365Restantes(statut) {
  const succes = statut?.stepsLastSuccess && typeof statut.stepsLastSuccess === 'object' ? statut.stepsLastSuccess : {};
  const reperes = ETAPES_365.filter((k) => Object.hasOwn(succes, k));
  const details = [];
  for (const passe of Array.isArray(statut?.history) ? statut.history : []) {
    for (const e of Array.isArray(passe?.steps) ? passe.steps : []) {
      if (ETAPES_365.includes(e?.key) && e.details !== undefined && e.details !== null) details.push(`${e.key} (passe finie le ${passe.finishedAt ?? '?'})`);
    }
  }
  return { reperes, details };
}

/**
 * refresh-status.json sans les traces 365 (B2) : les deux alertes (sansAlertes365), les deux repères de `stepsLastSuccess`
 * et les `details` des étapes 365 de `history` (l'étape reste dans l'historique, sans ses détails). Le reste à l'identique.
 * Rend { statut, effacees (alertes), reperes, details (nombre d'étapes de l'historique dont les détails sont effacés) }.
 */
export function sansTraces365(statut) {
  const { statut: s, effacees } = sansAlertes365(statut);
  const { reperes, details } = traces365Restantes(s);
  if (!reperes.length && !details.length) return { statut: s, effacees, reperes, details: 0 };
  const out = { ...s };
  if (reperes.length) out.stepsLastSuccess = Object.fromEntries(Object.entries(s.stepsLastSuccess).filter(([k]) => !ETAPES_365.includes(k)));
  if (details.length) {
    out.history = s.history.map((passe) => {
      if (!Array.isArray(passe?.steps) || !passe.steps.some((e) => ETAPES_365.includes(e?.key) && e.details !== undefined && e.details !== null)) return passe;
      return { ...passe, steps: passe.steps.map((e) => (ETAPES_365.includes(e?.key) && e.details !== undefined && e.details !== null ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'details')) : e)) };
    });
  }
  return { statut: out, effacees, reperes, details: details.length };
}

const libelle = (e) => `${e?.date ?? e?.matchId ?? '?'} ${e?.league ?? '?'} : ${e?.homeName ?? '?'} – ${e?.awayName ?? '?'}`;
const regle = (statut) => statut !== undefined && statut !== null && !['pending', 'open', 'en-attente'].includes(statut);

/** Un score lisible « h-a », ou null : une liste [h, a] ou un objet { home, away } de nombres. */
export function scoreTexte(s) {
  const l = Array.isArray(s) ? s : s && typeof s === 'object' && 'home' in s ? [s.home, s.away] : null;
  if (!l || l.length !== 2 || l.some((n) => n === null || n === undefined || n === '' || !Number.isFinite(Number(n)))) return null;
  return `${Number(l[0])}-${Number(l[1])}`;
}
const jjmm = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d ?? '')) ? `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}` : '??/??');

/** Le texte de la ligne, mot pour mot celui de la réponse 2 de l'orchestrateur (Reprise 1, 03/12). */
export const LIBELLE_CORRECTION = 'score corrigé par Pierre, perdu au retrait : à ressaisir à la main si besoin';

/**
 * Reprise 1 (réponse 2 de l'orchestrateur, 03/12) : à la lettre du § 13.3, les résultats dont Pierre a corrigé le score sont
 * effacés comme les autres résultats 365 ; le plan les LISTE à part, avec l'ancien score (celui de 365Scores,
 * `fin.scoreFinal`) et le nouveau (celui de Pierre, `correction.score`) quand on les connaît. Sources, dans l'ordre :
 * resultats-365.json (verdict « corrige » ; une correction « attribué » n'est jamais écrite, rien n'y est perdu), puis les
 * rangées E1 au contrôle « corrige » qu'il ne connaît pas, puis les résultats retirés marqués `correctsScore`.
 */
export function correctionsDePierre({ etat365 = null, rangees = [], resultatsRetires = [] } = {}) {
  const sortie = [];
  const vues = new Set();
  const idsRetires = new Set(resultatsRetires.flatMap((e) => [e?.id, e?.matchId]).filter((x) => x !== undefined && x !== null && x !== '').map(String));
  const rencontres = etat365?.rencontres && typeof etat365.rencontres === 'object' ? etat365.rencontres : {};
  for (const [ref, e] of Object.entries(rencontres)) {
    if (e?.verdict !== 'corrige' || !e.correction) continue;
    if (e.correction.attribue || e.correction.fin === 'awarded_win') continue;
    vues.add(ref);
    const id = e.ecrit?.resultId !== undefined && e.ecrit?.resultId !== null ? String(e.ecrit.resultId) : null;
    sortie.push({
      ref, match: `${e.home?.nom ?? e.home?.nom365 ?? '?'} – ${e.away?.nom ?? e.away?.nom365 ?? '?'} du ${jjmm(e.date)}`,
      ancien: scoreTexte(e.fin?.scoreFinal), nouveau: scoreTexte(e.correction.score), resultat: id && idsRetires.has(id) ? id : null
    });
  }
  for (const r of rangees) {
    if (r?.controle !== 'corrige' || vues.has(r.source_ref)) continue;
    vues.add(r.source_ref);
    sortie.push({ ref: r.source_ref ?? null, match: `${r.home_name ?? '?'} – ${r.away_name ?? '?'} du ${jjmm(r.date)}`, ancien: null, nouveau: scoreTexte([r.home_goals, r.away_goals]), resultat: null });
  }
  const dejaListes = new Set(sortie.map((c) => c.resultat).filter(Boolean));
  for (const x of resultatsRetires) {
    if (x?.correctsScore !== true || dejaListes.has(String(x.id)) || dejaListes.has(String(x.matchId))) continue;
    sortie.push({ ref: null, match: libelle(x), ancien: null, nouveau: scoreTexte([x.homeGoals, x.awayGoals]), resultat: String(x.id ?? x.matchId) });
  }
  return sortie;
}

/** La ligne du plan d'un match au score corrigé par Pierre. */
export const ligneDeCorrection = (c) =>
  `${LIBELLE_CORRECTION} — ${c.match}${c.ref ? ` (${c.ref})` : ''} : ancien ${c.ancien ? `${c.ancien} (365Scores)` : 'inconnu'}, nouveau ${c.nouveau ? `${c.nouveau} (Pierre)` : 'inconnu'}${c.resultat ? ` ; résultat ${c.resultat} retiré` : ''}`;

/**
 * Le plan du retrait, sans rien écrire : rangées (lues), résultats et calendrier (contenus), paris et pronostics (listés),
 * fichiers 365 présents, alertes. `maintenant` : l'instant ISO posé sur les entrées remises en « scheduled ».
 */
export function planDuRetrait({ rangees = [], resultats: res = [], calendrier: cal = [], paris: par = [], pronostics: pro = [], fichiersPresents = [], statut = null, etat365 = null, jour = jourIso(), maintenant = new Date().toISOString() }) {
  // Un fichier qui ne serait pas une liste ne se lit pas comme une : rien n'y est retiré, rien n'y est réécrit.
  const [resultats, calendrier, paris, pronostics] = [res, cal, par, pro].map((x) => (Array.isArray(x) ? x : []));
  const resultatsRetires = resultats.filter((e) => e?.source === SOURCE_365);
  const resultatsGardes = resultats.filter((e) => e?.source !== SOURCE_365);
  const remises = [];
  const laissees = { scheduled: 0, postponed: 0, autres: 0 };
  const calendrierApres = calendrier.map((e) => {
    if (e?.source !== SOURCE_365) return e;
    if (e.status === 'finished') {
      remises.push(e);
      return { ...e, status: 'scheduled', homeGoals: null, awayGoals: null, updatedAt: maintenant };
    }
    laissees[e.status === 'scheduled' || e.status === 'postponed' ? e.status : 'autres']++;
    return e;
  });
  const ids = new Set(
    [...resultatsRetires.flatMap((e) => [e.matchId, e.id]), ...remises.flatMap((e) => [e.matchId, e.id]), ...rangees.flatMap((r) => [r.match_key, r.match_id, r.source_ref])]
      .filter((x) => x !== undefined && x !== null && x !== '')
      .map(String)
  );
  const parisRegles = [];
  for (const bet of paris ?? []) {
    (Array.isArray(bet?.legs) ? bet.legs : []).forEach((leg, n) => {
      if (leg?.settledResultId && ids.has(String(leg.settledResultId)) && regle(leg.status ?? bet.status)) {
        parisRegles.push(`pari ${bet.id ?? '?'} sélection ${n + 1} : ${libelle({ ...leg, date: String(leg.commenceTime ?? '').slice(0, 10) })} — ${leg.status ?? bet.status} (${leg.settledScore ?? '?'}, ${leg.settledResultId})`);
      }
    });
  }
  const pronosticsRegles = (pronostics ?? [])
    .filter((p) => p?.settledResultId && ids.has(String(p.settledResultId)) && regle(p.status))
    .map((p) => `pronostic ${p.id ?? '?'} : ${libelle({ ...p, date: p.day ?? p.date })} — ${p.status} (${p.settledScore ?? '?'}, ${p.settledResultId})`);
  const parControle = {};
  for (const r of rangees) parControle[r.controle ?? 'sans'] = (parControle[r.controle ?? 'sans'] ?? 0) + 1;
  const dates = rangees.map((r) => r.date).filter(Boolean).sort();
  return {
    rangees: rangees.length, parControle, de: dates[0] ?? null, a: dates.at(-1) ?? null,
    resultatsRetires, resultatsGardes, corrections: correctionsDePierre({ etat365, rangees, resultatsRetires }),
    calendrierApres, remises, laissees, parisRegles, pronosticsRegles,
    ...partFichiers365({ fichiersPresents, statut, jour })
  };
}

/**
 * Les points 5, 6 et 7 du retrait : les fichiers 365 à ranger, puis les alertes, les repères et les détails 365 à effacer
 * (sansTraces365). Seuls faits par --fichiers-seuls (relecture Fable I5, 04/12/2026), repris tels quels par planDuRetrait.
 */
export function partFichiers365({ fichiersPresents = [], statut = null, jour = jourIso() } = {}) {
  const pris = new Set(fichiersPresents);
  const renommages = FICHIERS_365.filter((f) => pris.has(f)).map((f) => {
    const vers = nomRetire(f, jour, (n) => pris.has(n));
    pris.add(vers);
    return { de: f, vers };
  });
  const traces = sansTraces365(statut);
  return {
    renommages, absents: FICHIERS_365.filter((f) => !fichiersPresents.includes(f)),
    alertes: traces.effacees, reperes365: traces.reperes, details365: traces.details
  };
}

/** Ce qu'il ferait (ou a fait), ligne par ligne, avec les comptes. */
export function lignesDuPlan(p, { apply = false } = {}) {
  const v = apply ? '' : ' (à blanc)';
  const ctl = Object.entries(p.parControle).map(([k, n]) => `${k} ${n}`).join(', ');
  return [
    `1. magasin${v} : ${p.rangees} rangée(s) source_ref « 365:… » sans fotmob_id à retirer${p.rangees ? ` (du ${p.de} au ${p.a} ; ${ctl})` : ''}`,
    `2. résultats${v} : ${p.resultatsRetires.length} entrée(s) source « 365scores » à retirer de match-results.json ; ${p.resultatsGardes.length} gardée(s) ; ${p.corrections.length} match(s) au score corrigé par Pierre, effacé(s) comme les autres (§ 13.3), listé(s) à part :`,
    ...p.corrections.map((c) => `   · ${ligneDeCorrection(c)}`),
    `3. calendrier${v} : ${p.remises.length} entrée(s) finie(s) par 365Scores remise(s) en « scheduled » sans score ; laissées telles quelles (sources réécrites, rencontres créées, Q13) : ${p.laissees.scheduled} « scheduled », ${p.laissees.postponed} « postponed », ${p.laissees.autres} autre(s)`,
    `4. règlements (rien n'est défait, à revoir à la main) : ${p.parisRegles.length} sélection(s) de pari et ${p.pronosticsRegles.length} pronostic(s) réglé(s) sur ces matchs`,
    ...p.parisRegles.map((x) => `   · ${x}`),
    ...p.pronosticsRegles.map((x) => `   · ${x}`),
    ...lignesDesFichiers(p, { apply })
  ];
}

/** Les lignes 5, 6 et 7 (fichiers, alertes, repères), communes au retrait complet et à --fichiers-seuls. */
export function lignesDesFichiers(p, { apply = false } = {}) {
  const v = apply ? '' : ' (à blanc)';
  return [
    `5. fichiers 365${v} : ${p.renommages.length ? p.renommages.map((r) => `${r.de} → ${r.vers}`).join(' ; ') : 'aucun à ranger'}${p.absents.length ? ` (absents : ${p.absents.join(', ')})` : ''}`,
    `6. alertes${v} : ${p.alertes.length ? `${p.alertes.join(' et ')} effacée(s) de refresh-status.json` : 'ni source365 ni controle365 dans refresh-status.json'}`,
    `7. repères 365${v} : ${p.reperes365.length ? `${p.reperes365.join(' et ')} effacé(s) de stepsLastSuccess` : 'ni calendrier365 ni resultats365 dans stepsLastSuccess'} ; ${p.details365} étape(s) 365 de l'historique sans leurs détails (une reprise de 365Scores refera une première passe)`
  ];
}

/** --fichiers-seuls (I5) : ce qui n'est ni lu ni touché, puis les lignes 5 à 7. */
export function lignesFichiersSeuls(p, { apply = false } = {}) {
  return [
    '1 à 4. magasin, match-results.json, calendrier et règlements : ni lus ni touchés (--fichiers-seuls : retour arrière du code seul, § 13.2 point 3)',
    ...lignesDesFichiers(p, { apply })
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// Le témoin (H.6), parties pures
// ---------------------------------------------------------------------------------------------------------------------
const sha1 = (x) => crypto.createHash('sha1').update(x).digest('hex');
const valeurStable = (v) => (v === undefined ? null : v instanceof Uint8Array ? `blob:${Buffer.from(v).toString('base64')}` : typeof v === 'bigint' ? `bigint:${v}` : v);
export const empreinte = (r, colonnes) => sha1(JSON.stringify(colonnes.map((c) => valeurStable(r?.[c]))));

/** Le magasin d'après égal à celui d'avant I1 sur les colonnes d'avant (les colonnes neuves, source_ref et controle, hors). */
export function comparerMagasins(avant, apres) {
  const manquantes = [];
  const modifiees = [];
  for (const [k, e] of avant) {
    const f = apres.get(k);
    if (f === undefined) manquantes.push(k);
    else if (f !== e) modifiees.push(k);
  }
  const enTrop = [...apres.keys()].filter((k) => !avant.has(k));
  return { manquantes, modifiees, enTrop };
}

const sansSource = (e) => Object.fromEntries(Object.entries(e ?? {}).filter(([k]) => k !== 'source' && k !== 'updatedAt'));
/** Lot TW : l'écart de jours au plus d'une re-programmation laissée (la règle de T1, temoins-seance1.mjs). */
export const ECART_REPROGRAMMEE_JOURS = 7;
const JOUR_MS = 86_400_000;
const estJour = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(`${d}T00:00:00Z`));
const sansScore = (e) => (e?.homeGoals === null || e?.homeGoals === undefined) && (e?.awayGoals === null || e?.awayGoals === undefined);
const nomCle = (x) => String(x ?? '').trim().toLowerCase();

/**
 * Lot TW : une entrée changée hors source que le retrait LAISSE, parce qu'elle est vraie et vient de 365Scores. Deux genres :
 *  - « re-programmée par 365Scores » (la règle de T1 du témoin de séance 1) : non finie et sans score avant comme après ;
 *    seuls `date` et `matchId` changent (hors `source`, `updatedAt`) ; écart de 7 jours au plus ; une entrée
 *    « scheduled » de source 365scores, même compétition, même affiche, même sens, à la nouvelle date dans `entrees` (le
 *    calendrier d'après : la fusion réécrit `source` quand elle déplace, c'est la trace de l'entrée envoyée) ;
 *  - « reportée par 365Scores » : « scheduled » → « postponed », rien d'autre de changé, sans score, source 365scores.
 * Tout autre changement, un `round` compris, reste une faute (null). Ce script ne dépend d'aucun module 365 (c'est le
 * retour arrière) : la règle est recopiée, pas importée ; les noms sont comparés à l'identique (le déplacement les garde).
 */
export function laisseeDe365(a, p, champs, entrees = []) {
  if (!a || !p || !Array.isArray(champs) || !champs.length) return null;
  if (a.status === 'finished' || p.status === 'finished' || !sansScore(a) || !sansScore(p)) return null;
  if (champs.length === 1 && champs[0] === 'status' && (a.status ?? 'scheduled') === 'scheduled' && p.status === 'postponed' && p.source === SOURCE_365) {
    return { genre: 'reportée par 365Scores', texte: `reportée par 365Scores : ${libelle(a)} (scheduled → postponed, rien d’autre de changé)` };
  }
  if (!champs.includes('date') || !champs.every((k) => k === 'date' || k === 'matchId') || !estJour(a.date) || !estJour(p.date)) return null;
  const ecart = Math.abs(Date.parse(`${a.date}T00:00:00Z`) - Date.parse(`${p.date}T00:00:00Z`)) / JOUR_MS;
  if (!(ecart <= ECART_REPROGRAMMEE_JOURS)) return null;
  const envoyee = (Array.isArray(entrees) ? entrees : []).some(
    (x) => x && x.source === SOURCE_365 && (x.status ?? 'scheduled') === 'scheduled' && x.league === a.league && x.date === p.date && nomCle(x.homeName) === nomCle(a.homeName) && nomCle(x.awayName) === nomCle(a.awayName)
  );
  if (!envoyee) return null;
  return { genre: 're-programmée par 365Scores', texte: `re-programmée par 365Scores : ${libelle(a)} → ${p.date} (écart ${ecart} jour(s) ; matchId ${a.matchId} → ${p.matchId})` };
}

/**
 * Le calendrier d'après égal à celui d'avant hors `source` (et `updatedAt`) et hors entrées créées. Lot TW : les
 * entrées que `laisseeDe365` reconnaît vont dans `laissees` (listées, pas des fautes) ; un `round` changé reste une faute.
 */
export function comparerCalendriers(avant, apres) {
  const parId = new Map((apres ?? []).filter(Boolean).map((e) => [e.id ?? e.matchId, e]));
  const entrees365 = (apres ?? []).filter((e) => e && e.source === SOURCE_365);
  const disparues = [];
  const changees = [];
  const laissees = [];
  let sourceSeule = 0;
  for (const a of avant ?? []) {
    if (!a) continue;
    const p = parId.get(a.id ?? a.matchId);
    if (!p) disparues.push(libelle(a));
    else if (!egal(sansSource(a), sansSource(p))) {
      const champs = [...new Set([...Object.keys(a), ...Object.keys(p)])].filter((k) => k !== 'source' && k !== 'updatedAt' && !egal(a[k], p[k]));
      const l = laisseeDe365(a, p, champs, entrees365);
      if (l) laissees.push(l.texte);
      else changees.push(`${libelle(a)} (${champs.join(', ')})`);
    } else if (!egal(a, p)) sourceSeule++;
  }
  const ids = new Set((avant ?? []).filter(Boolean).map((e) => e.id ?? e.matchId));
  const creees = (apres ?? []).filter((e) => e && !ids.has(e.id ?? e.matchId)).length;
  return { disparues, changees, laissees, sourceSeule, creees };
}

/**
 * Lot TW, le second rouge connu du témoin : un `round` laissé. Dans la copie du calendrier d'après, une entrée connue
 * d'avant et égale hors `source` (de préférence réécrite par 365Scores) reçoit un `round` qui n'est pas le sien. Pur :
 * rend { calendrier, cible, round } (cible = libellé de l'entrée), ou { calendrier, cible: null } si rien ne s'y prête.
 */
export function poserRoundLaisse(calAvant, calApres) {
  const parId = new Map((calAvant ?? []).filter(Boolean).map((e) => [e.id ?? e.matchId, e]));
  const connues = (calApres ?? [])
    .map((e, i) => ({ e, i, a: e ? parId.get(e.id ?? e.matchId) : undefined }))
    .filter((x) => x.a && egal(sansSource(x.a), sansSource(x.e)));
  const choix = connues.find((x) => x.e.source === SOURCE_365) ?? connues[0];
  if (!choix) return { calendrier: calApres, cible: null, round: null };
  const round = `${choix.e.round ?? ''} (témoin : round laissé par 365Scores)`.trim();
  return { calendrier: calApres.map((e, i) => (i === choix.i ? { ...e, round } : e)), cible: libelle(choix.a), round };
}

/** Les résultats d'avant identiques ; aucun résultat source 365scores ne reste. */
export function comparerResultats(avant, apres) {
  const parId = new Map((apres ?? []).filter(Boolean).map((e) => [e.id ?? e.matchId, e]));
  const changes = (avant ?? []).filter((a) => a && !egal(a, parId.get(a.id ?? a.matchId))).map((a) => `${a.matchId ?? a.id} (${a.source ?? '?'})`);
  const restants365 = (apres ?? []).filter((e) => e?.source === SOURCE_365).map((e) => e.matchId ?? e.id);
  return { changes, restants365 };
}

export const fichiersActifs365 = (liste) => FICHIERS_365.filter((f) => liste.includes(f));
export const alertes365Restantes = (statut) => ALERTES_365.filter((k) => statut?.alerts && Object.hasOwn(statut.alerts, k));

/** Les fichiers neufs sous runtime/ que rien n'explique : ni un fichier 365 rangé (`<nom>.retire-…`), ni un fichier ordinaire connu. */
export function fichiersNeufsInconnus(avant, apres) {
  const vus = new Set(avant);
  const ranges = FICHIERS_365.map((f) => f.replace(/\.json$/, '.retire-'));
  return apres.filter((f) => !vus.has(f) && !FICHIERS_365.includes(f) && !FICHIERS_ORDINAIRES_CONNUS.includes(f) && !ranges.some((r) => f.startsWith(r) && f.endsWith('.json')));
}

/** Une ligne du témoin : ROUGE s'il y a des fautes ; « non mesuré » si un compte exigé vaut 0 (un vert sans trace ne prouve rien). */
export function verdictRetrait(nom, fautes, compte, exige = [], liste = []) {
  const vides = exige.filter((k) => !(compte[k] > 0));
  const etat = fautes.length ? 'ROUGE' : vides.length ? 'non mesuré' : 'vert';
  const trace = Object.entries(compte).map(([k, n]) => `${k} = ${n}`).join(' ; ');
  // Lot TW : `liste` (ce qui est laissé et pourquoi) est imprimée en entier, après les fautes, avec « - ».
  return { nom, etat, fautes, compte, liste, lignes: [`${nom.padEnd(22)} ${etat.padEnd(11)} ${fautes.length ? `${fautes.length} faute(s)` : vides.length ? `trace vide : ${vides.join(', ')}` : 'rien à redire'}`, `        trace : ${trace || '(aucune)'}`, ...fautes.slice(0, 8).map((f) => `        · ${f}`), ...liste.map((l) => `        - ${l}`)] };
}

/** Les vérifications du runtime (fichiers, alertes, calendrier, résultats, fichiers neufs) : pures, sur ce qui a été lu. */
export function verifierRuntime({ listeAvant, listeApres, statutApres, calAvant, calApres, resAvant, resApres }) {
  const actifs = fichiersActifs365(listeApres);
  const alertes = alertes365Restantes(statutApres);
  const c = comparerCalendriers(calAvant, calApres);
  const r = comparerResultats(resAvant, resApres);
  const neufs = fichiersNeufsInconnus(listeAvant, listeApres);
  const traces = traces365Restantes(statutApres);
  return [
    verdictRetrait('fichiers 365 actifs', actifs.map((f) => `encore actif : ${f}`), { 'fichiers du runtime': listeApres.length, 'fichiers 365 actifs': actifs.length, 'fichiers 365 rangés': listeApres.filter((f) => /\.retire-\d{4}-\d{2}-\d{2}(-\d+)?\.json$/.test(f)).length }, ['fichiers du runtime']),
    verdictRetrait('alertes 365', alertes.map((k) => `alerte encore là : ${k}`), { 'alertes lues': Object.keys(statutApres?.alerts ?? {}).length, 'alertes 365': alertes.length }, []),
    verdictRetrait('calendrier', [...c.disparues.map((x) => `disparue : ${x}`), ...c.changees.map((x) => `changée hors source : ${x}`)], { 'entrées avant': (calAvant ?? []).length, disparues: c.disparues.length, 'changées hors source': c.changees.length, 'laissées (vraies, venues de 365Scores)': c.laissees.length, 'source seule': c.sourceSeule, 'créées (laissées)': c.creees }, ['entrées avant'], c.laissees.map((x) => `laissée (vraie, venue de 365Scores) : ${x}`)),
    verdictRetrait('résultats', [...r.changes.map((x) => `résultat d'avant changé ou retiré : ${x}`), ...r.restants365.map((x) => `résultat 365Scores restant : ${x}`)], { 'résultats avant': (resAvant ?? []).length, 'changés ou retirés': r.changes.length, 'restants 365Scores': r.restants365.length }, ['résultats avant']),
    verdictRetrait('fichiers neufs inconnus', neufs.map((f) => `neuf sous runtime/ : ${f}`), { 'fichiers avant': listeAvant.length, 'fichiers après': listeApres.length, 'neufs inconnus': neufs.length }, ['fichiers avant']),
    // Relecture Fable B2 : les repères des deux étapes 365 et leurs détails dans l'historique ; « non mesuré » si
    // refresh-status.json n'a aucun repère du tout (un vert sans trace ne prouve rien).
    verdictRetrait('repères 365', [...traces.reperes.map((k) => `repère encore là : stepsLastSuccess.${k}`), ...traces.details.map((x) => `détails encore là : ${x}`)], { 'repères lus': Object.keys(statutApres?.stepsLastSuccess ?? {}).length, 'repères 365': traces.reperes.length, "étapes 365 de l'historique avec détails": traces.details.length }, ['repères lus'])
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------------------------------------------------
export function lireOptionsRetrait(argv, env = process.env) {
  const o = { base: null, runtime: null, apply: false, sauvegarde: null, temoin: false, rouge: false, fichiersSeuls: false, avantBase: null, avantRuntime: null, travail: null };
  const refus = (m) => Object.assign(new Error(m), { refus: true });
  const avec = new Map([['--base', 'base'], ['--runtime', 'runtime'], ['--sauvegarde', 'sauvegarde'], ['--avant-base', 'avantBase'], ['--avant-runtime', 'avantRuntime'], ['--travail', 'travail']]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (avec.has(a)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw refus(`${a} attend une valeur`);
      o[avec.get(a)] = argv[++i];
    } else if (a === '--apply') o.apply = true;
    else if (a === '--temoin') o.temoin = true;
    else if (a === '--rouge') o.rouge = true;
    else if (a === '--fichiers-seuls') o.fichiersSeuls = true;
    else throw refus(`option inconnue « ${a} »`);
  }
  if (o.apply && o.temoin) throw refus('--apply et --temoin ne vont pas ensemble : le témoin ne fait que lire');
  if (o.rouge && !o.temoin) throw refus('--rouge est le rouge connu du témoin : il va avec --temoin');
  if (o.fichiersSeuls) {
    if (o.temoin) throw refus('--fichiers-seuls et --temoin ne vont pas ensemble');
    if (o.base) throw refus('--fichiers-seuls ne lit pas la base : retirez --base (le retour arrière des données, lui, la demande)');
    if (o.sauvegarde) throw refus('--fichiers-seuls n’écrit pas dans la base : pas de --sauvegarde');
  }
  if (o.temoin) {
    o.avantBase = o.avantBase ?? env.CM_ENVELOPPE_BASE_SOURCE ?? path.join(RACINE_BAC, 'mesure-365', 'magasin-2026-12-02.db');
    o.avantRuntime = o.avantRuntime ?? env.CM_ENVELOPPE_RUNTIME_SOURCE ?? path.join(RACINE_BAC, 'mesure-365', 'runtime');
    o.travail = o.travail ?? path.join(PISTE, 'essais-tmp', `retirer-temoin-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  }
  return o;
}

// =====================================================================================================================
// Ce qui suit ouvre une base ou écrit : lancé par l'orchestrateur seulement (jamais par un essai).
// =====================================================================================================================
async function ouvrir(chemin, { lecture = true } = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(chemin, { readOnly: lecture });
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}
const colonnes = (db) => db.prepare('PRAGMA table_info(matches)').all().map((c) => c.name);
function lireJson(fichier, defaut) {
  if (!fs.existsSync(fichier)) return { donnees: defaut, format: { indent: 2, finalNewline: false }, present: false };
  const texte = fs.readFileSync(fichier, 'utf8');
  return { donnees: JSON.parse(texte), format: formatDe(texte), present: true };
}
function renommer(de, vers) {
  for (let essai = 1; ; essai++) {
    try {
      fs.renameSync(de, vers);
      return;
    } catch (e) {
      if (essai >= 8) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150 * essai); // OneDrive ou un antivirus tient le fichier
    }
  }
}

async function retirer(o) {
  const db = await ouvrir(o.base, { lecture: !o.apply });
  try {
    const cols = colonnes(db);
    const rangees = cols.includes('source_ref') ? db.prepare(SQL_RANGEES_365).all().map((r) => ({ ...r })) : [];
    const res = lireJson(path.join(o.runtime, 'match-results.json'), []);
    const cal = lireJson(path.join(o.runtime, 'season-calendar.json'), []);
    const statut = readJsonFile(path.join(o.runtime, 'refresh-status.json'), null);
    const plan = planDuRetrait({
      rangees, resultats: res.donnees, calendrier: cal.donnees, paris: readJsonFile(path.join(o.runtime, 'bets.json'), []),
      pronostics: readJsonFile(path.join(o.runtime, 'predictions.json'), []), fichiersPresents: fs.readdirSync(o.runtime), statut,
      etat365: readJsonFile(path.join(o.runtime, 'resultats-365.json'), null)
    });
    if (!cols.includes('source_ref')) console.log('   (la base n’a pas la colonne source_ref : aucune rangée 365Scores ne peut y être)');
    for (const l of lignesDuPlan(plan, { apply: o.apply })) console.log(l);
    if (!o.apply) {
      console.log('À BLANC : rien n’a été écrit. Pour de bon : --apply --sauvegarde <copie de la base déjà faite>.');
      return 0;
    }
    // 1. Le magasin : une transaction, le compte revérifié avant de valider.
    if (plan.rangees) {
      db.exec('BEGIN IMMEDIATE');
      let n = -1;
      try {
        n = Number(db.prepare(SQL_RETRAIT_365).run().changes);
        if (n !== plan.rangees) throw new Error(`${n} rangée(s) au moment de retirer, ${plan.rangees} lue(s) : la base a bougé`);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        console.error(`ÉCHEC au point 1 (magasin), rien n’est retiré, rien d’autre n’est fait : ${e.message}`);
        return 1;
      }
      console.log(`   fait : ${n} rangée(s) retirée(s) du magasin`);
    }
    // 2 et 3. Résultats et calendrier, par atomicJson, au format d'origine.
    if (plan.resultatsRetires.length) writeJsonAtomic(path.join(o.runtime, 'match-results.json'), plan.resultatsGardes, res.format);
    if (plan.remises.length) writeJsonAtomic(path.join(o.runtime, 'season-calendar.json'), plan.calendrierApres, cal.format);
    console.log(`   fait : ${plan.resultatsRetires.length} résultat(s) retiré(s), ${plan.remises.length} entrée(s) du calendrier remise(s) en « scheduled »`);
    // 5. Les fichiers 365 rangés ; 6. les alertes.
    for (const r of plan.renommages) renommer(path.join(o.runtime, r.de), path.join(o.runtime, r.vers));
    if (plan.alertes.length || plan.reperes365.length || plan.details365) writeJsonAtomic(path.join(o.runtime, 'refresh-status.json'), sansTraces365(statut).statut);
    console.log(`   fait : ${plan.renommages.length} fichier(s) 365 rangé(s), ${plan.alertes.length} alerte(s) effacée(s), ${plan.reperes365.length} repère(s) 365 effacé(s), ${plan.details365} étape(s) 365 de l'historique sans leurs détails`);
    console.log('FAIT. Au redémarrage, l’appli écrit un bascule-365.json neuf (H.6). Les règlements listés au point 4 sont à revoir à la main.');
    return 0;
  } catch (e) {
    console.error(`ÉCHEC : ${e.message} — relire l'état avant de relancer (à blanc d'abord).`);
    return 1;
  } finally {
    db.close();
  }
}

/**
 * --fichiers-seuls (relecture Fable I5, 04/12/2026) : le retour arrière du CODE seul (§ 13.2 point 3). Les points 5, 6 et 7
 * du retrait, rien d'autre : aucune base ouverte, ni match-results.json, ni le calendrier, ni les règlements lus.
 */
async function retirerFichiers(o) {
  try {
    const statut = readJsonFile(path.join(o.runtime, 'refresh-status.json'), null);
    const p = partFichiers365({ fichiersPresents: fs.readdirSync(o.runtime), statut });
    for (const l of lignesFichiersSeuls(p, { apply: o.apply })) console.log(l);
    if (!o.apply) {
      console.log('À BLANC : rien n’a été écrit. Pour de bon : la même commande avec --apply, puis SEULEMENT ENSUITE le git revert.');
      return 0;
    }
    for (const r of p.renommages) renommer(path.join(o.runtime, r.de), path.join(o.runtime, r.vers));
    if (p.alertes.length || p.reperes365.length || p.details365) writeJsonAtomic(path.join(o.runtime, 'refresh-status.json'), sansTraces365(statut).statut);
    console.log(`   fait : ${p.renommages.length} fichier(s) 365 rangé(s), ${p.alertes.length} alerte(s) effacée(s), ${p.reperes365.length} repère(s) 365 effacé(s), ${p.details365} étape(s) 365 de l'historique sans leurs détails`);
    console.log('FAIT. Ensuite : git revert du commit de la séance (ce script part avec lui), git ls-files --eol, puis la relance.');
    return 0;
  } catch (e) {
    console.error(`ÉCHEC : ${e.message} — relire l'état avant de relancer (à blanc d'abord).`);
    return 1;
  }
}

async function empreintesDe(chemin, cols) {
  const db = await ouvrir(chemin);
  try {
    const m = new Map();
    for (const r of db.prepare(`SELECT ${cols.map((c) => `"${c}"`).join(', ')} FROM matches`).iterate()) m.set(r.match_key, empreinte(r, cols));
    return m;
  } finally {
    db.close();
  }
}

async function temoin(o) {
  const refus = [...refusDesChemins({ base: o.base, runtime: o.runtime, copieSeulement: true }), ...refusDesChemins({ base: o.avantBase, runtime: o.avantRuntime, copieSeulement: true }).map((r) => `avant : ${r}`)];
  if (memeChemin(o.base, o.avantBase)) refus.push('la base d’avant et celle d’après sont le même fichier');
  if (o.rouge && !sous(o.travail, RACINE_BAC)) refus.push(`le dossier de travail du rouge ${abs(o.travail)} n'est pas sous ${RACINE_BAC}`);
  for (const p of [o.base, o.avantBase, o.runtime, o.avantRuntime]) if (!fs.existsSync(p)) refus.push(`introuvable : ${abs(p)}`);
  if (refus.length) {
    for (const r of refus) console.error(`retirer-365 --temoin REFUSE : ${r}`);
    return 2;
  }
  let runtime = o.runtime;
  let roundPose = null;
  if (o.rouge) {
    // Le rouge connu (H.6) : un fichier 365 laissé actif, dans une copie du runtime d'après (jamais dans la copie d'I1).
    runtime = path.join(o.travail, 'runtime');
    fs.mkdirSync(runtime, { recursive: true });
    for (const f of fs.readdirSync(o.runtime)) if (fs.statSync(path.join(o.runtime, f)).isFile()) fs.copyFileSync(path.join(o.runtime, f), path.join(runtime, f));
    const range = fs.readdirSync(runtime).find((f) => /^resultats-365\.retire-.*\.json$/.test(f)) ?? fs.readdirSync(runtime).find((f) => FICHIERS_365.some((n) => f.startsWith(n.replace(/\.json$/, '.retire-'))));
    const actif = range ? range.replace(/\.retire-.*\.json$/, '.json') : 'bascule-365.json';
    if (range) fs.copyFileSync(path.join(runtime, range), path.join(runtime, actif));
    else fs.writeFileSync(path.join(runtime, actif), '{}');
    console.log(`ROUGE CONNU : ${actif} remis actif dans ${runtime}${range ? ` (copie de ${range})` : ''}`);
    // Lot TW, le second rouge connu : un `round` laissé sur une entrée du calendrier de la copie.
    const fc = path.join(runtime, 'season-calendar.json');
    const lu = lireJson(fc, []);
    const r = poserRoundLaisse(readJsonFile(path.join(o.avantRuntime, 'season-calendar.json'), []), lu.donnees);
    if (r.cible) {
      writeJsonAtomic(fc, r.calendrier, lu.format);
      roundPose = r.cible;
      console.log(`ROUGE CONNU : round « ${r.round} » laissé sur ${r.cible} dans ${fc}`);
    } else console.log('ROUGE CONNU : round laissé NON POSÉ (aucune entrée d’avant retrouvée égale hors source dans le calendrier d’après)');
    // Relecture Fable B2, le troisième rouge connu : un repère `stepsLastSuccess.resultats365` laissé dans refresh-status.json.
    const fs365 = path.join(runtime, 'refresh-status.json');
    const st = lireJson(fs365, {});
    const statutRouge = st.donnees && typeof st.donnees === 'object' && !Array.isArray(st.donnees) ? st.donnees : {};
    writeJsonAtomic(fs365, { ...statutRouge, stepsLastSuccess: { ...(statutRouge.stepsLastSuccess ?? {}), resultats365: '2026-12-02T03:00:00.000Z' } }, st.format);
    console.log(`ROUGE CONNU : repère stepsLastSuccess.resultats365 laissé dans ${fs365}`);
  }
  const lireTout = (dossier, nom, defaut) => readJsonFile(path.join(dossier, nom), defaut);
  const verifs = verifierRuntime({
    listeAvant: fs.readdirSync(o.avantRuntime), listeApres: fs.readdirSync(runtime), statutApres: lireTout(runtime, 'refresh-status.json', null),
    calAvant: lireTout(o.avantRuntime, 'season-calendar.json', []), calApres: lireTout(runtime, 'season-calendar.json', []),
    resAvant: lireTout(o.avantRuntime, 'match-results.json', []), resApres: lireTout(runtime, 'match-results.json', [])
  });
  if (o.rouge) {
    console.log('magasin                non relu   la base n’est pas touchée par ce rouge (le magasin se lit au vert)');
  } else {
    const dbA = await ouvrir(o.avantBase);
    let cols;
    try {
      cols = colonnes(dbA);
    } finally {
      dbA.close();
    }
    const m = comparerMagasins(await empreintesDe(o.avantBase, cols), await empreintesDe(o.base, cols));
    verifs.splice(0, 0, verdictRetrait('magasin', [...m.manquantes.map((k) => `manquante : ${k}`), ...m.enTrop.map((k) => `en trop : ${k}`), ...m.modifiees.map((k) => `modifiée : ${k}`)], { 'colonnes comparées': cols.length, manquantes: m.manquantes.length, 'en trop': m.enTrop.length, modifiées: m.modifiees.length }, ['colonnes comparées']));
  }
  for (const v of verifs) for (const l of v.lignes) console.log(l);
  const rouges = verifs.filter((v) => v.etat === 'ROUGE');
  if (o.rouge) {
    const actifRouge = verifs.find((v) => v.nom === 'fichiers 365 actifs')?.etat === 'ROUGE';
    const cal = verifs.find((v) => v.nom === 'calendrier');
    const roundRouge = Boolean(roundPose) && cal?.etat === 'ROUGE' && cal.fautes.includes(`changée hors source : ${roundPose} (round)`);
    const rep = verifs.find((v) => v.nom === 'repères 365');
    const repereRouge = rep?.etat === 'ROUGE' && rep.fautes.includes('repère encore là : stepsLastSuccess.resultats365');
    const bien = actifRouge && roundRouge && repereRouge;
    console.log(`Bilan : le rouge connu (un fichier 365 laissé actif : ${actifRouge ? 'rougi' : 'PAS ROUGI'} ; un round laissé : ${roundRouge ? 'rougi' : roundPose ? 'PAS ROUGI' : 'NON POSÉ'} ; un repère 365 laissé : ${repereRouge ? 'rougi' : 'PAS ROUGI'}) ${bien ? 'a bien rougi' : "N'A PAS ROUGI"} — code ${bien ? 0 : 3}`);
    return bien ? 0 : 3;
  }
  console.log(`Bilan : ${rouges.length ? `ROUGE (${rouges.map((v) => v.nom).join(', ')})` : 'aucun rouge'} ; ${verifs.filter((v) => v.etat === 'non mesuré').length} non mesuré(s) — code ${rouges.length ? 1 : 0}`);
  return rouges.length ? 1 : 0;
}

async function main(argv) {
  let o;
  try {
    o = lireOptionsRetrait(argv);
  } catch (e) {
    console.error(`retirer-365 REFUSE : ${e.message}`);
    return 2;
  }
  const mode = o.temoin ? `TÉMOIN${o.rouge ? ' (ROUGE CONNU)' : ''}` : `${o.fichiersSeuls ? 'FICHIERS SEULS — ' : ''}${o.apply ? 'POUR DE BON (--apply)' : 'À BLANC (rien n’est écrit)'}`;
  if (o.temoin) {
    // Le témoin ne lit que des copies sous le bac à sable (refusDesChemins copieSeulement, dans temoin) : jamais de sonde.
    console.log(`retirer-365 — ${mode} — ${new Date().toISOString()} ; copies sous le bac à sable seulement, port ${PORT_COTEMASTER} non sondé`);
    return temoin(o);
  }
  const refus = refusDesChemins({ base: o.base, runtime: o.runtime, sansBase: o.fichiersSeuls });
  for (const p of [o.base, o.runtime]) if (p && !fs.existsSync(p)) refus.push(`introuvable : ${abs(p)}`);
  if (refus.length) {
    for (const r of refus) console.error(`retirer-365 REFUSE : ${r}`);
    return 2;
  }
  const port = await refusDuPort({ base: o.base, runtime: o.runtime });
  if (port.refus) {
    console.error(`retirer-365 REFUSE DE TOURNER : ${port.refus}.`);
    return 2;
  }
  console.log(`retirer-365 — ${mode} — ${new Date().toISOString()} ; ${port.raison}`);
  if (o.fichiersSeuls) {
    console.log(`   base : non ouverte (--fichiers-seuls) ; runtime : ${abs(o.runtime)}${memeChemin(o.runtime, RUNTIME_DU_CODE) ? ' (le runtime de ce code)' : ''}`);
    return retirerFichiers(o);
  }
  console.log(`   base : ${abs(o.base)}${memeChemin(o.base, VRAIE_BASE) ? ' (LA VRAIE BASE, donnée en clair)' : ''} ; runtime : ${abs(o.runtime)}`);
  if (o.apply) {
    const sv = etatDeLaSauvegarde(o.sauvegarde, o.base);
    console.log(`   ${sv.raison}`);
    if (!sv.ok) {
      console.error('retirer-365 REFUSE : pas de sauvegarde de la base, rien n’est écrit.');
      return 2;
    }
  }
  return retirer(o);
}

const memeFichier = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && memeFichier(path.resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
