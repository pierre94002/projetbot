#!/usr/bin/env node
/**
 * bilan-par-periode.mjs — L'ESSAI N° 3 PAR PÉRIODE (lot C-8 du branchement 365Scores, 03/12/2026 ; conception C-E1, § 9).
 * -----------------------------------------------------------------------
 * Décision 77 de Pierre : l'essai n° 3 garde TOUS ses matchs ; son bilan se fait aussi par période (FotMob, trou,
 * 365Scores : data/sources365/periodesEssai3.js) ; AUCUN CHIFFRE DE LA CANDIDATE AVANT LE VERDICT.
 *
 * Ce script relit les lignes du juge EN SERVICE sans le modifier, par les mêmes lectures que jugerLEssai
 * (data/enregistreurs/moteurABlanc.js) : la table à blanc de la candidate, le lecteur du magasin
 * (data/calibration.js, lecteurDesRencontres : coup d'envoi = meta.kickoff de la rencontre), puis lignesDeLEssai
 * (bench/essaiCandidate.js) tel quel. Chaque ligne va dans la période de SON MATCH (jamais celle de la source qui a
 * écrit sa rencontre). Les rencontres dont la colonne `controle` (lot E-1) vaut « divergent » sont retirées du
 * compte de CE bilan, et il le dit : le juge officiel (calibration.js, liste gelée) ne lit pas cette colonne et les
 * compte toujours ; chacune est donc signalée, une ligne par rencontre.
 *
 *   node scripts/sources365/bilan-par-periode.mjs
 *       des COMPTES seuls : matchs, lignes, écartés par le juge, « divergent », heure inconnue. Jamais a, b, ni
 *       aucun nombre décimal : la sortie passe une garde (interditsAvantLeVerdict) et, sinon, rien n'est imprimé.
 *   node scripts/sources365/bilan-par-periode.mjs --apres-verdict
 *       les chiffres par période, SEULEMENT si ce script voit LUI-MÊME l'horizon atteint (matchs joués après le
 *       lancement de l'essai et jours écoulés, horizonEssai.js) ET le verdict au registre des versions du moteur ;
 *       sinon, refus sans aucun chiffre.
 *
 * Lit, en lecture seule : la base du magasin, le registre des versions du moteur, bascule-365.json. N'écrit rien.
 * Les trois lectures passent par `lectures` ({ registre, bascule, lignesDuJuge }), qu'un essai remplace : à
 * l'import, ce fichier ne charge que des modules purs (aucune base, aucun .env, aucun fichier de data/runtime).
 * Codes de sortie : 0 fait ; 1 aucun essai en cours ; 2 refus de la garde ou option inconnue ; 3 chiffres refusés ;
 * 4 lecture impossible (base, registre).
 * -----------------------------------------------------------------------
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodeDe, PERIODES, joursCoupes } from '../../src/data/sources365/periodesEssai3.js';
import { horizonDe, horizonAtteint, jourParis } from '../../src/bench/horizonEssai.js';

export const OPTION_APRES_VERDICT = '--apres-verdict';
export const CODES = Object.freeze({ fait: 0, sansEssai: 1, garde: 2, refus: 3, lecture: 4 });

const jourUtc = (instant) => new Date(instant).toISOString().slice(0, 10);
const accord = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const jourDit = (jour) => String(jour).split('-').reverse().join('/');
const PARIS = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Un instant ISO dit à l'heure de Paris : « 30/11/2026 à 23:30 ». */
const quand = (iso) => {
  const p = Object.fromEntries(PARIS.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} à ${p.hour}:${p.minute}`;
};
const lisible = (iso) => typeof iso === 'string' && Number.isFinite(Date.parse(iso));

// ------------------------------------------------------------ la garde d'avant le verdict

/**
 * Ce qu'une sortie d'AVANT le verdict ne contient jamais (décision 77, conception § 9 [rel-10]) : un nombre décimal,
 * une valeur « a = » ou « b = », les mots du bénéfice ou du classement, un pourcentage. Rend la liste des motifs
 * trouvés (vide : la sortie peut s'imprimer). Les motifs sont dits sans répéter ce qu'ils interdisent.
 */
export function interditsAvantLeVerdict(texte) {
  const s = String(texte ?? '');
  const motifs = [];
  if (/\d[.,]\d/.test(s)) motifs.push('un nombre décimal');
  if (/(^|[^\p{L}\p{N}_])[ab]\s*=/mu.test(s)) motifs.push('une valeur a ou b');
  if (/gain/i.test(s)) motifs.push('le mot du bénéfice');
  if (/rang/i.test(s)) motifs.push('le mot du classement');
  if (/%/.test(s)) motifs.push('un pourcentage');
  return motifs;
}

/** Une identité n'est masquée qu'à partir de cette longueur : jamais un bout de nombre. */
const IDENTITE_MIN = 8;

/**
 * Le texte s'il passe la garde ; sinon un refus fixe (rien de ce texte n'est imprimé). `identites` (clés du magasin,
 * identifiant de la candidate, verdict) sont masquées avant le regard : la clé d'un match de « Rangers » ou de
 * « Gainsborough Trinity » (date-dom-ext du magasin) n'est pas un chiffre de la candidate.
 */
function garde(texte, identites = []) {
  const regarde = identites.filter((x) => typeof x === 'string' && x.length >= IDENTITE_MIN).reduce((s, x) => s.split(x).join('‹identité›'), texte);
  const motifs = interditsAvantLeVerdict(regarde);
  if (!motifs.length) return { code: CODES.fait, texte };
  return { code: CODES.garde, texte: `Refus de la garde (décision 77) : cette sortie contiendrait ${motifs.join(', ')} avant le verdict ; rien n’est imprimé.` };
}

// ------------------------------------------------------------ les lignes du juge et leur rencontre

/**
 * Les lignes du juge, chacune avec la rencontre de son match : `lignesDeLEssai` (celle de bench/essaiCandidate.js,
 * passée par l'appelant) est appelé TEL QUEL, avec un `lire` qui garde chaque rencontre lue (le juge lit une fois
 * par match ; un match à venir n'est jamais lu). `controleDe(matchKey)` : la colonne `controle` de la rencontre.
 * Pur. Rend { lignes, ecartees, aVenir, rencontres: Map(clé du match → { matchKey, date, coupDEnvoi, controle }) }.
 */
export function lignesEtRencontres(revisions, { lignesDeLEssai, empreinte, versionEnService, lire, aujourdhui, controleDe = () => null }) {
  const lues = new Map();
  const lireEtGarder = (f) => {
    const r = lire(f);
    lues.set(f.fixtureKey, r);
    return r;
  };
  const juge = lignesDeLEssai(revisions, { empreinte, versionEnService, lire: lireEtGarder, aujourdhui });
  const rencontres = new Map();
  for (const l of juge.lignes ?? []) {
    if (rencontres.has(l.match)) continue;
    const r = lues.get(l.match) ?? {};
    rencontres.set(l.match, {
      matchKey: r.matchKey ?? null,
      date: r.date ?? l.date ?? null,
      coupDEnvoi: r.coupDEnvoi ?? null,
      controle: r.matchKey ? controleDe(r.matchKey) ?? null : null
    });
  }
  return { lignes: juge.lignes ?? [], ecartees: juge.ecartees ?? {}, aVenir: juge.aVenir ?? { pronostics: 0, matchs: 0 }, rencontres };
}

/**
 * Chaque ligne du juge dans la période de son match (periodeDe : meta.kickoff, sinon midi UTC du jour de la
 * rencontre). Les rencontres « divergent » sont mises à part (retirées de CE compte, jamais du juge officiel).
 */
export function classerParPeriode({ lignes = [], rencontres = new Map() } = {}, { basculeLe = null } = {}) {
  const periodes = Object.fromEntries(PERIODES.map((p) => [p, { matchs: new Set(), lignes: [], retires: { matchs: new Set(), lignes: 0 } }]));
  const divergentes = new Map();
  const sansHeure = new Set();
  for (const l of lignes) {
    const r = rencontres.get(l.match) ?? {};
    const date = r.date ?? l.date ?? null;
    const p = periodeDe({ coupDEnvoi: r.coupDEnvoi ?? null, date }, { basculeLe });
    if (!lisible(r.coupDEnvoi)) sansHeure.add(l.match);
    const c = periodes[p];
    if (r.controle === 'divergent') {
      c.retires.matchs.add(l.match);
      c.retires.lignes++;
      const d = divergentes.get(l.match) ?? { match: l.match, matchKey: r.matchKey ?? null, date, periode: p, lignes: 0 };
      d.lignes++;
      divergentes.set(l.match, d);
      continue;
    }
    c.matchs.add(l.match);
    c.lignes.push(l);
  }
  return { periodes, divergentes: [...divergentes.values()], sansHeure };
}

// ------------------------------------------------------------ les textes

const BORNE_DITE = '30/11/2026 à 23:30';
function libelleDe(p, bascule) {
  if (p === 'fotmob') return `fotmob (coup d’envoi avant le ${BORNE_DITE}, heure de Paris)`;
  if (p === 'trou') return bascule.basculeLe ? `trou (du ${BORNE_DITE} jusqu’à la bascule du ${quand(bascule.basculeLe)})` : `trou (depuis le ${BORNE_DITE} ; bascule pas encore notée : jusqu’à maintenant)`;
  if (p === '365') return bascule.basculeLe ? `365 (depuis la bascule du ${quand(bascule.basculeLe)})` : '365 (bascule pas encore notée)';
  return `heure-inconnue (rencontre sans heure au magasin d’un jour coupé : ${joursCoupes({ basculeLe: bascule.basculeLe }).map(jourDit).join(', ')} ; ou sans jour lisible)`;
}

function texteDeLaBascule(bascule) {
  if (bascule.etat === 'lu') return `Bascule vers 365Scores : le ${quand(bascule.basculeLe)}, heure de Paris (bascule-365.json).`;
  if (bascule.etat === 'absent') return 'Bascule vers 365Scores : pas encore notée (bascule-365.json absent) ; le trou court jusqu’à maintenant.';
  return `Bascule vers 365Scores : bascule-365.json illisible (${bascule.raison}) ; le trou court jusqu’à maintenant, la période 365 reste vide.`;
}

function lignesDesDivergentes(ctx) {
  const L = [];
  if (ctx.juge.colonneControle === false) L.push('Colonne controle absente du magasin : aucune rencontre « divergent » ne peut être retirée.');
  else if (!ctx.classe.divergentes.length) L.push('Rencontres « divergent » : aucune.');
  else {
    L.push('Rencontres « divergent » : retirées de ce bilan, mais toujours comptées par le juge officiel (calibration.js ne lit pas la colonne controle) :');
    for (const d of ctx.classe.divergentes) {
      L.push(`  - ${d.match} (magasin : ${d.matchKey ?? 'clé inconnue'}, jour ${d.date ?? 'inconnu'}, période ${d.periode}) : ${accord(d.lignes, 'ligne du juge', 'lignes du juge')} toujours comptée${d.lignes > 1 ? 's' : ''} par le juge officiel`);
    }
  }
  return L;
}

function enTete(ctx, quoi) {
  const { candidate, essai } = ctx;
  return [
    `Bilan de l’essai n° ${essai.numero ?? 1} par période (décision 77) : ${quoi}`,
    `Candidate « ${candidate.id} » en essai depuis le ${lisible(essai.depuis) ? quand(essai.depuis) : 'jour inconnu'} (heure de Paris), face à la version en service n° ${essai.versionEnService}.`
  ];
}

function ligneDeLHorizon(ctx) {
  const { horizon, etat, lancement, verdict } = ctx;
  const vus = lancement ? `après le lancement du ${jourDit(lancement)}` : 'après le lancement (date de début illisible)';
  return `Horizon : ${horizon.matchs} matchs et ${horizon.jours} jours ; ce bilan compte ${accord(etat.matchs, 'match joué', 'matchs joués')} ${vus} et ${accord(etat.jours, 'jour écoulé', 'jours écoulés')} ; verdict au registre : ${verdict ? `présent, « ${verdict} » (les chiffres : ${OPTION_APRES_VERDICT})` : 'absent'}.`;
}

/** AVANT le verdict (et sans l'option) : des comptes seuls. */
function texteDesComptes(ctx) {
  const { juge, classe, bascule } = ctx;
  const L = [...enTete(ctx, 'COMPTES SEULS, aucun chiffre de la candidate avant le verdict.'), ligneDeLHorizon(ctx), texteDeLaBascule(bascule)];
  L.push('Par période (celle du match, jamais celle de la source de sa rencontre ; « divergent » retiré de ce compte) :');
  const total = { matchs: 0, lignes: 0, retiresMatchs: 0, retiresLignes: 0 };
  for (const p of PERIODES) {
    const c = classe.periodes[p];
    total.matchs += c.matchs.size;
    total.lignes += c.lignes.length;
    total.retiresMatchs += c.retires.matchs.size;
    total.retiresLignes += c.retires.lignes;
    L.push(`  - ${libelleDe(p, bascule)} : ${accord(c.matchs.size, 'match', 'matchs')}, ${accord(c.lignes.length, 'ligne', 'lignes')} ; retiré pour « divergent » : ${accord(c.retires.matchs.size, 'match', 'matchs')}, ${accord(c.retires.lignes, 'ligne', 'lignes')}`);
  }
  L.push(`  - total : ${accord(total.matchs, 'match', 'matchs')}, ${accord(total.lignes, 'ligne', 'lignes')} ; retiré pour « divergent » : ${accord(total.retiresMatchs, 'match', 'matchs')}, ${accord(total.retiresLignes, 'ligne', 'lignes')}`);
  const ecartees = Object.entries(juge.ecartees ?? {}).filter(([, n]) => Number.isInteger(n) && n > 0).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const nEcartes = ecartees.reduce((s, [, n]) => s + n, 0);
  L.push(`Écartés par le juge (toutes périodes) : ${accord(nEcartes, 'pronostic', 'pronostics')}${ecartees.length ? ` (${ecartees.map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}.`);
  L.push(`À venir : ${accord(juge.aVenir?.pronostics ?? 0, 'pronostic', 'pronostics')}, ${accord(juge.aVenir?.matchs ?? 0, 'match', 'matchs')}.`);
  const inconnue = new Set([...classe.periodes['heure-inconnue'].matchs, ...classe.periodes['heure-inconnue'].retires.matchs]).size;
  L.push(`Sans heure au magasin : ${accord(classe.sansHeure.size, 'match', 'matchs')}, dont ${inconnue} en heure-inconnue ; les autres sont placés à midi UTC de leur jour.`);
  L.push(...lignesDesDivergentes(ctx));
  return L.join('\n');
}

/** Le refus de l'option d'après verdict : les raisons, aucun chiffre. */
function texteDuRefus(ctx) {
  const { horizon, etat, verdict } = ctx;
  const L = ['Refus (décision 77) : les chiffres de l’essai ne sortent qu’après le verdict, et ce bilan ne le voit pas :'];
  if (!etat.atteint) L.push(`  - horizon non atteint : ${etat.matchs} matchs joués après le lancement sur ${horizon.matchs}, ${etat.jours} jours écoulés sur ${horizon.jours} ;`);
  if (!verdict) L.push('  - verdict absent du registre des versions du moteur ;');
  L.push(`Sans l’option ${OPTION_APRES_VERDICT}, ce script donne les comptes seuls.`);
  return L.join('\n');
}

const moyenne = (xs) => {
  const v = xs.filter(Number.isFinite);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const dit = (x) => (x === null ? '—' : x.toFixed(4).replace('.', ','));

/** Les lignes des périodes, avec a, b et gain, puis le total (après le verdict seulement). */
function lignesDesPeriodes(classe) {
  const L = [];
  const toutes = [];
  for (const p of PERIODES) {
    const c = classe.periodes[p];
    toutes.push(...c.lignes);
    const a = moyenne(c.lignes.map((l) => l.a));
    const b = moyenne(c.lignes.map((l) => l.b));
    L.push(`  - ${p} : ${accord(c.matchs.size, 'match', 'matchs')}, ${accord(c.lignes.length, 'ligne', 'lignes')} ; a = ${dit(a)} ; b = ${dit(b)} ; gain = ${a === null || b === null ? '—' : dit(a - b)}`);
  }
  const a = moyenne(toutes.map((l) => l.a));
  const b = moyenne(toutes.map((l) => l.b));
  L.push(`  - total : ${accord(toutes.length, 'ligne', 'lignes')} ; a = ${dit(a)} ; b = ${dit(b)} ; gain = ${a === null || b === null ? '—' : dit(a - b)}`);
  return L;
}

/** Les comptes d'une classe, « divergent » compris (comme le juge officiel, qui ne lit pas la colonne controle). */
function totalDe(classe) {
  let matchs = 0;
  let lignes = 0;
  for (const p of PERIODES) {
    const c = classe.periodes[p];
    matchs += c.matchs.size + c.retires.matchs.size;
    lignes += c.lignes.length + c.retires.lignes;
  }
  return { matchs, lignes };
}

/**
 * Relecture Fable I9 (04/12/2026) : le jour où le verdict a été figé. `jugement.fenetre.a` (le dernier jour des lignes
 * jugées), sinon le jour UTC de `jugement.le` ; null si aucun n'est lisible.
 */
export function borneDuJugement(jugement) {
  const a = jugement?.fenetre?.a;
  if (typeof a === 'string' && /^\d{4}-\d{2}-\d{2}/.test(a)) return a.slice(0, 10);
  return lisible(jugement?.le) ? jourUtc(jugement.le) : null;
}

/**
 * I9 : les lignes du juge partagées à la borne du jugement, par le jour de la ligne (celui que lit le juge ; sinon celui de
 * sa rencontre). Sans borne, tout reste « jusqu'au jugement ». Rend { jusquAu, apres }, deux jeux de la forme de `juge`.
 */
export function partagerAuJugement(juge, borne) {
  if (!borne) return { jusquAu: juge, apres: { ...juge, lignes: [] } };
  const dedans = [];
  const dehors = [];
  for (const l of juge.lignes ?? []) {
    const jour = l.date ?? juge.rencontres?.get?.(l.match)?.date ?? null;
    (typeof jour === 'string' && jour.slice(0, 10) > borne ? dehors : dedans).push(l);
  }
  return { jusquAu: { ...juge, lignes: dedans }, apres: { ...juge, lignes: dehors } };
}

/** I9 : le total de ce bilan et celui du jugement, côte à côte, et l'écart dit. */
function lignesDuJugement(ctx) {
  const { jugement, borne, classe } = ctx;
  const L = [];
  if (borne) L.push(`Verdict figé au ${jourDit(borne)} : ce bilan ne compte que les lignes jusqu’à ce jour ; celles d’après sont à part, en fin de bilan.`);
  else L.push('Jour du jugement illisible (ni fenetre.a ni le au registre) : toutes les lignes jusqu’à aujourd’hui sont comptées, le total peut dépasser celui du verdict.');
  const t = totalDe(classe);
  const jm = Number.isInteger(jugement?.matchs) ? jugement.matchs : null;
  const jl = Number.isInteger(jugement?.lignes) ? jugement.lignes : null;
  const ecart = jm === null || jl === null ? ' ; écart non mesurable (comptes du jugement absents)' : ` ; écart ${t.matchs - jm} match(s), ${t.lignes - jl} ligne(s)${t.matchs === jm && t.lignes === jl ? ' (aucun)' : ' : à expliquer avant de lire les chiffres'}`;
  L.push(`Côte à côte : jugement officiel ${jm ?? '?'} matchs, ${jl ?? '?'} lignes ; ce bilan ${t.matchs} matchs, ${t.lignes} lignes (« divergent » compris, comme le juge)${ecart}.`);
  return L;
}

/** APRÈS le verdict, avec l'option : les chiffres par période (rencontres « divergent » retirées). */
function texteDesChiffres(ctx) {
  const { classe, bascule, horizon, etat, verdict, apres, borne } = ctx;
  const L = [...enTete(ctx, `APRÈS LE VERDICT (« ${verdict} »), les chiffres.`)];
  L.push(`Horizon vérifié par ce bilan : ${etat.matchs} matchs joués après le lancement (horizon ${horizon.matchs}), ${etat.jours} jours écoulés (horizon ${horizon.jours}).`);
  L.push(texteDeLaBascule(bascule));
  L.push(...lignesDuJugement(ctx));
  L.push('Perte log moyenne par ligne (plus petit = mieux) : a = version en service, b = candidate ; gain = a − b (positif : la candidate perd moins). « divergent » retiré.');
  L.push(...lignesDesPeriodes(classe));
  L.push(...lignesDesDivergentes(ctx));
  if (apres && totalDe(apres).lignes > 0) {
    const t = totalDe(apres);
    L.push(`Après le jugement du ${jourDit(borne)} (hors du verdict, pour information : ${accord(t.matchs, 'match', 'matchs')}, ${accord(t.lignes, 'ligne', 'lignes')}, « divergent » compris) :`);
    L.push(...lignesDesPeriodes(apres));
  }
  return L.join('\n');
}

// ------------------------------------------------------------ le bilan

/** La bascule (bascule-365.json, annexe D.4) : { basculeLe, etat: 'lu' | 'absent' | 'illisible', raison }. */
async function basculeDe(lectures) {
  let b;
  try {
    b = await lectures.bascule();
  } catch (error) {
    return { basculeLe: null, etat: 'illisible', raison: String(error?.message ?? error).slice(0, 160) };
  }
  if (b === null || b === undefined) return { basculeLe: null, etat: 'absent' };
  return lisible(b?.basculeLe) ? { basculeLe: b.basculeLe, etat: 'lu' } : { basculeLe: null, etat: 'illisible', raison: 'basculeLe absent ou illisible' };
}

/**
 * LE BILAN. `lectures` : { registre() → la candidate en essai (candidateEnEssai : id, empreinte, horizon, essai,
 * jugement), bascule() → le contenu de bascule-365.json ou null, lignesDuJuge({ candidate, aujourdhui }) → ce que
 * rend lignesEtRencontres (+ colonneControle) } ; par défaut, celles du serveur. Rend { code, texte }.
 */
export async function bilanParPeriode({ apresVerdict = false, maintenant = Date.now(), lectures = null } = {}) {
  const l = lectures ?? lecturesDuServeur();
  const candidate = await l.registre();
  const essai = candidate?.essai ?? null;
  if (!candidate || !essai) return { code: CODES.sansEssai, texte: 'Aucun essai de candidate en cours au registre des versions du moteur : rien à compter.' };
  const aujourdhui = jourUtc(maintenant);
  const bascule = await basculeDe(l);
  const juge = await l.lignesDuJuge({ candidate, aujourdhui });
  const classe = classerParPeriode(juge, { basculeLe: bascule.basculeLe });
  // L'horizon, vérifié ICI (jamais repris d'un drapeau) : les matchs joués après le jour de Paris du lancement de
  // l'essai, comme le juge (guard.js, jugerEtape : date > lancement), « divergent » compris ; puis les jours écoulés.
  const horizon = horizonDe(candidate);
  const lancement = lisible(essai.depuis) ? jourParis(essai.depuis) : null;
  const matchsJoues = lancement ? new Set((juge.lignes ?? []).filter((x) => typeof x.date === 'string' && x.date > lancement).map((x) => x.match)).size : 0;
  const etat = horizonAtteint({ matchs: matchsJoues, depuis: essai.depuis, maintenant, horizon });
  const verdict = typeof candidate.jugement?.verdict === 'string' && candidate.jugement.verdict.trim() ? candidate.jugement.verdict : null;
  const apresLeVerdict = etat.atteint && verdict !== null;
  const ctx = { candidate, essai, horizon, etat, lancement, verdict, bascule, juge, classe };
  const identites = [candidate.id, verdict, ...classe.divergentes.flatMap((d) => [d.match, d.matchKey])];
  if (apresVerdict) {
    if (!apresLeVerdict) {
      const refus = garde(texteDuRefus(ctx), identites);
      return { code: CODES.refus, texte: refus.texte };
    }
    // I9 : les chiffres s'arrêtent au jour où le verdict a été figé ; les lignes d'après sont dites à part.
    const jugement = candidate.jugement ?? null;
    const borne = borneDuJugement(jugement);
    const { jusquAu, apres } = partagerAuJugement(juge, borne);
    const classes = { classe: classerParPeriode(jusquAu, { basculeLe: bascule.basculeLe }), apres: classerParPeriode(apres, { basculeLe: bascule.basculeLe }) };
    return { code: CODES.fait, texte: texteDesChiffres({ ...ctx, ...classes, jugement, borne }) };
  }
  const texte = texteDesComptes(ctx);
  return garde(texte, identites);
}

// ------------------------------------------------------------ les lectures du serveur (jamais dans un essai)

/** La colonne `controle` (lot E-1) d'une rencontre ; absente d'une base que le code E-1 n'a pas encore ouverte. */
function controleDuMagasin(database) {
  try {
    const requete = database.prepare('SELECT controle FROM matches WHERE match_key = ?');
    return { colonneControle: true, controleDe: (matchKey) => requete.get(matchKey)?.controle ?? null };
  } catch {
    return { colonneControle: false, controleDe: () => null };
  }
}

/**
 * Les lectures réelles : le registre des versions du moteur (candidateEnEssai), bascule-365.json (CHEMINS_365,
 * etapes365.js), et les lignes du juge (mêmes lectures que jugerLEssai, base ouverte en LECTURE SEULE). Les modules
 * du serveur ne sont chargés qu'ici, à l'appel.
 */
export function lecturesDuServeur() {
  return {
    async registre() {
      const { candidateEnEssai } = await import('../../src/core/engine/engineVersions.js');
      return candidateEnEssai();
    },
    async bascule() {
      const [{ CHEMINS_365 }, { readJsonFile }] = await Promise.all([import('../../src/data/sources365/etapes365.js'), import('../../src/utils/atomicJson.js')]);
      return readJsonFile(CHEMINS_365.bascule365, null);
    },
    async lignesDuJuge({ candidate, aujourdhui }) {
      const [{ openDb }, { pronosticsABlancParPages }, { lecteurDesRencontres, cleNumerique }, { lignesDeLEssai }, { executerSansPause }] = await Promise.all([
        import('../../src/data/db/matchStatsDb.js'),
        import('../../src/data/enregistreurs/depot.js'),
        import('../../src/data/calibration.js'),
        import('../../src/bench/essaiCandidate.js'),
        import('../../src/utils/travailCooperatif.js')
      ]);
      const database = openDb({ readonly: true });
      const revisions = executerSansPause(pronosticsABlancParPages(candidate.id, { database }));
      const dates = revisions.map((r) => r.date).filter(Boolean).sort();
      let lire = () => ({ raison: 'sansResultat' });
      const du = dates[0] ?? null;
      const au = [dates.at(-1) ?? aujourdhui, aujourdhui].sort()[0];
      if (du && du <= au) {
        const lecteur = executerSansPause(lecteurDesRencontres(database, { du, au }));
        lire = (f) => (!cleNumerique(f.fixtureKey) || !f.homeId || !f.awayId ? { raison: 'sansIdentifiant' } : lecteur(f));
      }
      const { colonneControle, controleDe } = controleDuMagasin(database);
      const juge = lignesEtRencontres(
        revisions.filter((r) => r.marketId !== 'scoreExact'),
        { lignesDeLEssai, empreinte: candidate.empreinte, versionEnService: candidate.essai.versionEnService, lire, aujourdhui, controleDe }
      );
      return { ...juge, colonneControle };
    }
  };
}

async function main() {
  const args = process.argv.slice(2);
  const inconnues = args.filter((a) => a !== OPTION_APRES_VERDICT);
  if (inconnues.length) {
    console.error(`bilan-par-periode : option inconnue (${inconnues.join(' ')}). Usage : node scripts/sources365/bilan-par-periode.mjs [${OPTION_APRES_VERDICT}]`);
    process.exitCode = CODES.garde;
    return;
  }
  let r;
  try {
    r = await bilanParPeriode({ apresVerdict: args.includes(OPTION_APRES_VERDICT) });
  } catch (error) {
    console.error(`bilan-par-periode : lecture impossible (${String(error?.message ?? error).slice(0, 300)}) ; rien n’est imprimé.`);
    process.exitCode = CODES.lecture;
    return;
  }
  process.stdout.write(`${r.texte}\n`);
  process.exitCode = r.code;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
