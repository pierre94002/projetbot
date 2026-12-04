/**
 * identitesClubs.js — QUEL CLUB FOTMOB EST CE CLUB 365SCORES ? (étape B du branchement sur 365Scores, décision 76 ;
 * plan v2, § 5.2 ; écrit le 02/12/2026).
 * -----------------------------------------------------------------------
 * CôteMaster range les clubs par leur identifiant FotMob (« fotmob-8456 », R5). Chaque club de 365Scores
 * (`competitor.id`) doit être relié, SANS ERREUR, à son club FotMob : une erreur rangerait les matchs d'un club chez un
 * autre (pronostics et paris faux). Le nom ne sert jamais (Porto / Portsmouth / Port Vale, Leeds United / D.C. United,
 * les « Nacional ») : on vote sur les RENCONTRES.
 *
 * LA RÈGLE DU VOTE (consigne B) :
 *  1. Une rencontre 365Scores finie (« Ended », « After ET », « After Penalties » : finDeMatch365(game).etat === 'fini' ;
 *     « Just Ended », reportés, annulés et attribués exclus) est cherchée dans le magasin :
 *     même compétition (le nom du magasin, par le tableau des compétitions), date à ± 1 jour (les deux en UTC),
 *     même fin (reason null / afterextra / afterpenalties, des deux côtés), même score de fin de match (après
 *     prolongation, sans les tirs au but), dans le même sens ou inversé. Une rencontre du magasin attribuée sur tapis
 *     vert (awarded_win) n'est jamais candidate.
 *  2. « After Penalties » : le score publié par 365Scores y est parfois « score + séance » (4-5 pour 1-1 et 3-4), parfois
 *     faux ; au magasin, ce match est toujours une égalité. On n'y croit donc pas : les candidates sont TOUTES les
 *     rencontres « afterpenalties » du magasin (même compétition, ± 1 jour), dans les deux sens ; le score publié ne sert
 *     qu'en second, pour départager, s'il désigne une seule d'entre elles.
 *  3. Une candidate est un couple (rencontre du magasin, sens). Seule une candidate UNIQUE donne des voix. Plusieurs
 *     candidates : aucune voix, et c'est compté. Une égalité (et tout « After Penalties ») a toujours deux sens possibles :
 *     elle ne vote jamais au tour 1.
 *  4. Tour 1 : seules les rencontres à candidate unique votent. Les voix sont rangées SANS la compétition :
 *     (identifiant 365Scores → club FotMob), une voix pour chacun des deux clubs.
 *     Une rencontre du magasin appariée à deux rencontres 365Scores différentes est un DOUBLON : aucune des deux ne vote.
 *  5. Acceptation : au moins 3 voix ; au moins 90 % pour le même club FotMob ; UN POUR UN (un club FotMob n'a qu'un
 *     seul identifiant 365Scores, et l'inverse). Un conflit n'est jamais tranché : aucun des prétendants n'est accepté,
 *     le conflit est listé.
 *  5 bis. Un club FotMob qui a un « jumeau » au magasin (le même match rangé deux fois sous deux identifiants de club,
 *     au moins 2 fois : cas réel de Vicenza, Serie B 2026-27, fotmob-145007 et fotmob-9877) n'est jamais accepté : le
 *     vote ne choisit pas entre deux identifiants du magasin ; conflit listé (jumeauxDuMagasin).
 *  6. Tour 2 : les rencontres restantes (égalités, « After Penalties », candidates multiples) sont reprises avec la table
 *     du tour 1. Il faut qu'au moins un des deux clubs y soit déjà reconnu (le club qui décide) : sinon la rencontre
 *     reste « multiple », sans voix (jamais de vote par élimination entre deux inconnus).
 *     Une candidate n'y reste que si chaque club déjà reconnu y est bien à sa place, si aucun club inconnu n'y
 *     prendrait un club FotMob déjà pris (un pour un), et si sa rencontre du magasin n'a pas déjà voté. Candidate unique :
 *     une voix pour le ou les clubs ENCORE INCONNUS seulement (jamais une voix qui confirmerait le club qui a décidé :
 *     pas de vote circulaire). Aucune candidate compatible : rencontre « contredite », comptée.
 *  7. Table finale = acceptation (5) sur les voix des deux tours. Contrôle : chaque club qui a décidé au tour 2 doit être
 *     reconnu au même club dans la table finale.
 *  8. Les alias déjà appris (« id:… » des cotes) ne votent pas : chacun est dit « confirmé », « contredit » (ALERTE,
 *     jamais un écrasement) ou « non revoté ».
 *
 * Fonctions PURES : aucun réseau, aucun fichier, aucune base. Les objets reçus ne sont jamais modifiés.
 * -----------------------------------------------------------------------
 */
import { finDeMatch365 } from './finsDeMatch.js';

export const REGLE_VOTE = Object.freeze({
  voixMin: 3,
  partMin: 0.9,
  ecartJours: 1,
  preuve: 'vote-365'
});

const RAISONS = new Set(['afterextra', 'afterpenalties']);

/** 'YYYY-MM-DD' (ou une date ISO) → numéro de jour UTC ; null si illisible. */
export function jourUTC(texte) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(texte ?? ''));
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? Math.round(t / 86400000) : null;
}

/** La date UTC 'YYYY-MM-DD' d'un startTime 365Scores (« 2026-12-02T17:00:00+00:00 »). */
export function dateUTC365(startTime) {
  const t = Date.parse(String(startTime ?? ''));
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

const entier = (x) => (Number.isInteger(x) && x >= 0 ? x : null);
const idClub = (x) => (Number.isInteger(x) && x > 0 ? x : null);

/**
 * Les rencontres FINIES d'une page brute de games/results (365Scores, langId=1).
 * Rend { finies, exclues: { libellé: n }, inversees, total }. Une rencontre finie :
 *   { id, competitionId, date, reason, statusText, domicile: { id, nom, nomLong, pays }, exterieur: {…},
 *     score: { home, away }, inverse }
 */
export function rencontresFinies365(page) {
  const out = { finies: [], exclues: {}, inversees: 0, total: 0 };
  const games = Array.isArray(page?.games) ? page.games : [];
  const exclure = (motif) => { out.exclues[motif] = (out.exclues[motif] || 0) + 1; };
  for (const g of games) {
    if (!g || typeof g !== 'object') { exclure('rangée illisible'); continue; }
    out.total++;
    if (g.isHomeAwayInverted === true) out.inversees++;
    const fin = finDeMatch365(g);
    if (fin.etat !== 'fini') { exclure(String(g.statusText ?? '(sans libellé)')); continue; }
    const h = g.homeCompetitor, a = g.awayCompetitor;
    const sh = entier(h?.score), sa = entier(a?.score);
    const ih = idClub(h?.id), ia = idClub(a?.id);
    const date = dateUTC365(g.startTime);
    if (sh === null || sa === null) { exclure('fini, score illisible'); continue; }
    if (ih === null || ia === null || ih === ia) { exclure('fini, identifiants de clubs illisibles'); continue; }
    if (!date) { exclure('fini, date illisible'); continue; }
    out.finies.push({
      id: g.id,
      competitionId: g.competitionId,
      date,
      reason: fin.reason,
      statusText: g.statusText,
      domicile: { id: ih, nom: h.name ?? null, nomLong: h.longName ?? null, pays: h.countryId ?? null },
      exterieur: { id: ia, nom: a.name ?? null, nomLong: a.longName ?? null, pays: a.countryId ?? null },
      score: { home: sh, away: sa },
      inverse: g.isHomeAwayInverted === true
    });
  }
  return out;
}

/** La fin d'une rencontre du magasin dans le vocabulaire du vote : null, 'afterextra', 'afterpenalties'. */
export function raisonMagasin(m) {
  return RAISONS.has(m?.reason) ? m.reason : null;
}

/**
 * L'index du magasin : Map(league → Map(jour → [rencontre])). Écarte les rencontres attribuées (awarded_win) et celles
 * sans score entier ou sans clubs. Rend { index, ecartees: { motif: n } }.
 */
export function indexerMagasin(rencontres) {
  const index = new Map();
  const ecartees = {};
  const ecarter = (motif) => { ecartees[motif] = (ecartees[motif] || 0) + 1; };
  for (const m of rencontres || []) {
    if (m?.reason === 'awarded_win') { ecarter('attribuée (awarded_win)'); continue; }
    if (entier(m?.home_goals) === null || entier(m?.away_goals) === null) { ecarter('score absent'); continue; }
    if (!m.home_id || !m.away_id || m.home_id === m.away_id) { ecarter('clubs illisibles'); continue; }
    const j = jourUTC(m.date);
    if (j === null || !m.league) { ecarter('date ou compétition illisible'); continue; }
    if (!index.has(m.league)) index.set(m.league, new Map());
    const parJour = index.get(m.league);
    if (!parJour.has(j)) parJour.set(j, []);
    parJour.get(j).push(m);
  }
  return { index, ecartees };
}

/** Le club FotMob que la candidate donne au club 365Scores à domicile, et celui de l'extérieur. */
export function clubsDe(c) {
  return c.sens === 'direct'
    ? { domicile: c.m.home_id, exterieur: c.m.away_id }
    : { domicile: c.m.away_id, exterieur: c.m.home_id };
}

/**
 * Les candidates d'une rencontre 365Scores dans le magasin : [{ m, sens, scoreEgal }].
 * `league` : le nom du magasin de la compétition 365Scores (par le tableau).
 */
export function candidats(r, index, league, regle = REGLE_VOTE) {
  const parJour = index.get(league);
  const out = [];
  if (!parJour) return out;
  const j = jourUTC(r.date);
  if (j === null) return out;
  const raison = r.reason ?? null;
  for (let d = j - regle.ecartJours; d <= j + regle.ecartJours; d++) {
    for (const m of parJour.get(d) || []) {
      if (raisonMagasin(m) !== raison) continue;
      const direct = m.home_goals === r.score.home && m.away_goals === r.score.away;
      const inverse = m.home_goals === r.score.away && m.away_goals === r.score.home;
      if (raison === 'afterpenalties') {
        // le score publié n'est pas cru : les deux sens, toujours ; scoreEgal ne sert qu'à départager ensuite
        out.push({ m, sens: 'direct', scoreEgal: direct }, { m, sens: 'inverse', scoreEgal: inverse });
        continue;
      }
      if (direct) out.push({ m, sens: 'direct', scoreEgal: true });
      if (inverse) out.push({ m, sens: 'inverse', scoreEgal: true });
    }
  }
  return out;
}

function ajouterVoix(votes, id365, teamId, n = 1) {
  if (!votes.has(id365)) votes.set(id365, new Map());
  const v = votes.get(id365);
  v.set(teamId, (v.get(teamId) || 0) + n);
}

/** Une copie profonde de Map(id365 → Map(teamId → n)). */
function copierVoix(votes) {
  const out = new Map();
  for (const [k, v] of votes) out.set(k, new Map(v));
  return out;
}

/**
 * LES JUMEAUX DU MAGASIN (règle 5 bis, ajoutée le 02/12 sur le cas réel de Vicenza, Serie B 2026-27) : le même match
 * rangé deux fois sous deux identifiants de club différents. Deux rangées de la même compétition, à ± 1 jour, même fin,
 * même score, un club commun À SA PLACE et l'autre club différent : les deux clubs différents sont « jumeaux ». Il faut
 * au moins 2 paires pour le même couple (une seule coïncidence ne suffit pas).
 * Un club FotMob qui a un jumeau n'est jamais accepté : le vote ne peut pas choisir entre deux identifiants du magasin
 * pour le même club (c'est un conflit, listé, jamais tranché).
 * Rend { jumeaux: Map(teamId → Set(teamId)), paires: [{ a, b, n, exemples }] }.
 */
export function jumeauxDuMagasin(rencontres, regle = REGLE_VOTE) {
  const { index } = indexerMagasin(rencontres);
  const compte = new Map();
  const noter = (x, y, ra, rb) => {
    if (!x || !y || x === y) return;
    const [p, q] = String(x) < String(y) ? [x, y] : [y, x];
    const cle = `${p}\u0000${q}`;
    if (!compte.has(cle)) compte.set(cle, { a: p, b: q, n: 0, exemples: [] });
    const e = compte.get(cle);
    e.n++;
    if (e.exemples.length < 3) e.exemples.push([ra.fotmob_id, rb.fotmob_id]);
  };
  for (const parJour of index.values()) {
    const liste = [...parJour.entries()].sort((a, b) => a[0] - b[0]).flatMap(([j, ms]) => ms.map((m) => ({ j, m })));
    for (let i = 0; i < liste.length; i++) {
      for (let k = i + 1; k < liste.length && liste[k].j - liste[i].j <= regle.ecartJours; k++) {
        const a = liste[i].m, b = liste[k].m;
        if (raisonMagasin(a) !== raisonMagasin(b)) continue;
        if (a.home_goals === b.home_goals && a.away_goals === b.away_goals) {
          if (a.home_id === b.home_id && a.away_id !== b.away_id) noter(a.away_id, b.away_id, a, b);
          if (a.away_id === b.away_id && a.home_id !== b.home_id) noter(a.home_id, b.home_id, a, b);
        }
        if (a.home_goals === b.away_goals && a.away_goals === b.home_goals) {
          if (a.home_id === b.away_id && a.away_id !== b.home_id) noter(a.away_id, b.home_id, a, b);
          if (a.away_id === b.home_id && a.home_id !== b.away_id) noter(a.home_id, b.away_id, a, b);
        }
      }
    }
  }
  const jumeaux = new Map();
  const paires = [];
  for (const e of compte.values()) {
    if (e.n < 2) continue;
    paires.push(e);
    for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) {
      if (!jumeaux.has(x)) jumeaux.set(x, new Set());
      jumeaux.get(x).add(y);
    }
  }
  return { jumeaux, paires };
}

/**
 * L'acceptation (règle 5). votes : Map(id365 → Map(teamId → n)). jumeaux : Map(teamId → Set(teamId)) (facultatif).
 * Rend { table: Map(id365 → { teamId, voix, pour, part }),
 *        conflits: [{ teamId, type: 'un-pour-un' | 'jumeaux', pretendants: [{ id365, voix, pour, part }], jumeaux? }],
 *        partages: [{ id365, voix, repartition }], insuffisants: [{ id365, voix, repartition }] }.
 */
export function accepter(votes, regle = REGLE_VOTE, jumeaux = new Map()) {
  const provisoire = new Map();
  const partages = [];
  const insuffisants = [];
  for (const [id365, parClub] of votes) {
    let voix = 0, meilleur = null, pour = 0;
    for (const [teamId, n] of parClub) {
      voix += n;
      if (n > pour || (n === pour && meilleur !== null && String(teamId) < String(meilleur))) { meilleur = teamId; pour = n; }
    }
    const repartition = [...parClub].sort((a, b) => b[1] - a[1]).map(([teamId, n]) => ({ teamId, n }));
    const part = voix ? pour / voix : 0;
    if (voix < regle.voixMin) { insuffisants.push({ id365, voix, repartition }); continue; }
    if (part < regle.partMin) { partages.push({ id365, voix, part, repartition }); continue; }
    provisoire.set(id365, { teamId: meilleur, voix, pour, part });
  }
  const parClub = new Map();
  for (const [id365, e] of provisoire) {
    if (!parClub.has(e.teamId)) parClub.set(e.teamId, []);
    parClub.get(e.teamId).push({ id365, ...e });
  }
  const table = new Map();
  const conflits = [];
  for (const [teamId, liste] of parClub) {
    const pretendants = liste.map(({ id365, voix, pour, part }) => ({ id365, voix, pour, part }));
    if (liste.length > 1) conflits.push({ teamId, type: 'un-pour-un', pretendants });
    else if (jumeaux.has(teamId)) conflits.push({ teamId, type: 'jumeaux', pretendants, jumeaux: [...jumeaux.get(teamId)] });
    else table.set(liste[0].id365, provisoire.get(liste[0].id365));
  }
  return { table, conflits, partages, insuffisants };
}

/**
 * LE VOTE COMPLET (règles 1 à 7).
 *   rencontres365 : rencontres finies (rencontresFinies365), dédoublonnées par id ;
 *   magasin : les rencontres du magasin ; ligueDe : (competitionId 365Scores) → nom de compétition du magasin, ou null.
 * Rend { tour1, final, votes1, votes, statuts, appariements, jumeaux, controles }.
 *   statuts : Map(id rencontre 365 → { statut, tour?, candidates, motif? }), statut ∈
 *     'tour1' | 'tour2' | 'tour2-confirme' | 'aucune' | 'multiple' | 'contredite' | 'doublon' | 'hors-tableau'
 *   appariements : [{ r, m, sens, tour, decideur? }]
 */
export function voter(rencontres365, magasin, ligueDe, regle = REGLE_VOTE) {
  const { index } = indexerMagasin(magasin);
  const { jumeaux, paires: pairesJumelles } = jumeauxDuMagasin(magasin, regle);
  const statuts = new Map();
  const cands = new Map();
  for (const r of rencontres365) {
    const league = ligueDe(r.competitionId);
    if (!league) { statuts.set(r.id, { statut: 'hors-tableau', candidates: 0 }); continue; }
    cands.set(r.id, candidats(r, index, league, regle));
  }

  // --- tour 1 : candidate unique ---------------------------------------------------------------------------------------
  const t1 = [];
  for (const r of rencontres365) {
    const c = cands.get(r.id);
    if (!c) continue;
    if (c.length === 1) t1.push({ r, m: c[0].m, sens: c[0].sens, tour: 1 });
  }
  const parRencontre1 = grouperParMagasin(t1);
  const votes1 = new Map();
  const appariements = [];
  const magasinPris = new Set();
  for (const a of t1) {
    const cle = a.m.fotmob_id ?? `${a.m.league}|${a.m.date}|${a.m.home_id}|${a.m.away_id}`;
    magasinPris.add(cle);
    if (parRencontre1.get(cle).length > 1) { statuts.set(a.r.id, { statut: 'doublon', tour: 1, candidates: 1 }); continue; }
    const clubs = clubsDe(a);
    ajouterVoix(votes1, a.r.domicile.id, clubs.domicile);
    ajouterVoix(votes1, a.r.exterieur.id, clubs.exterieur);
    statuts.set(a.r.id, { statut: 'tour1', tour: 1, candidates: 1 });
    appariements.push(a);
  }
  const tour1 = accepter(votes1, regle, jumeaux);

  // --- tour 2 : le reste, filtré par la table du tour 1 ----------------------------------------------------------------
  const connu = (id365) => tour1.table.get(id365)?.teamId ?? null;
  const pris = new Set([...tour1.table.values()].map((e) => e.teamId));
  const t2 = [];
  for (const r of rencontres365) {
    if (statuts.has(r.id)) continue;
    const c = cands.get(r.id);
    if (!c) continue;
    if (!c.length) { statuts.set(r.id, { statut: 'aucune', candidates: 0 }); continue; }
    const kd = connu(r.domicile.id), ke = connu(r.exterieur.id);
    if (!kd && !ke) {
      const memeRencontre = new Set(c.map((x) => x.m)).size === 1;
      statuts.set(r.id, { statut: 'multiple', candidates: c.length, motif: memeRencontre ? 'sens indécidable (égalité), aucun des deux clubs reconnu au tour 1' : 'plusieurs rencontres possibles, aucun des deux clubs reconnu au tour 1' });
      continue;
    }
    let compat = c.filter((x) => {
      const cle = x.m.fotmob_id ?? `${x.m.league}|${x.m.date}|${x.m.home_id}|${x.m.away_id}`;
      if (magasinPris.has(cle)) return false;
      const clubs = clubsDe(x);
      if (kd ? kd !== clubs.domicile : pris.has(clubs.domicile)) return false;
      if (ke ? ke !== clubs.exterieur : pris.has(clubs.exterieur)) return false;
      return true;
    });
    let departageParScore = false;
    if (compat.length > 1 && r.reason === 'afterpenalties') {
      const parScore = compat.filter((x) => x.scoreEgal);
      if (parScore.length === 1) { compat = parScore; departageParScore = true; }
    }
    if (!compat.length) { statuts.set(r.id, { statut: 'contredite', candidates: c.length, motif: 'aucune candidate compatible avec les clubs reconnus au tour 1' }); continue; }
    if (compat.length > 1) { statuts.set(r.id, { statut: 'multiple', candidates: compat.length, motif: 'plusieurs candidates compatibles avec les clubs reconnus au tour 1' }); continue; }
    t2.push({ r, m: compat[0].m, sens: compat[0].sens, tour: 2, decideur: kd ? 'domicile' : 'exterieur', kd, ke, scoreEgal: compat[0].scoreEgal, departageParScore });
  }
  const parRencontre2 = grouperParMagasin(t2);
  const votes = copierVoix(votes1);
  for (const a of t2) {
    const cle = a.m.fotmob_id ?? `${a.m.league}|${a.m.date}|${a.m.home_id}|${a.m.away_id}`;
    if (parRencontre2.get(cle).length > 1) { statuts.set(a.r.id, { statut: 'doublon', tour: 2, candidates: 1 }); continue; }
    const clubs = clubsDe(a);
    let nouvelles = 0;
    if (!a.kd) { ajouterVoix(votes, a.r.domicile.id, clubs.domicile); nouvelles++; }
    if (!a.ke) { ajouterVoix(votes, a.r.exterieur.id, clubs.exterieur); nouvelles++; }
    statuts.set(a.r.id, { statut: nouvelles ? 'tour2' : 'tour2-confirme', tour: 2, candidates: 1, voix: nouvelles });
    appariements.push(a);
  }
  const final = accepter(votes, regle, jumeaux);

  // --- contrôle (règle 7) : les décideurs du tour 2 sont reconnus au même club dans la table finale ---------------------
  const decideursPerdus = [];
  for (const a of appariements) {
    if (a.tour !== 2) continue;
    for (const [cote, k] of [['domicile', a.kd], ['exterieur', a.ke]]) {
      if (!k) continue;
      const id365 = a.r[cote].id;
      const f = final.table.get(id365);
      if (!f || f.teamId !== k) decideursPerdus.push({ rencontre: a.r.id, id365, teamIdTour1: k, teamIdFinal: f?.teamId ?? null });
    }
  }
  return { tour1, final, votes1, votes, statuts, appariements, jumeaux: pairesJumelles, controles: { decideursPerdus } };
}

function grouperParMagasin(liste) {
  const g = new Map();
  for (const a of liste) {
    const cle = a.m.fotmob_id ?? `${a.m.league}|${a.m.date}|${a.m.home_id}|${a.m.away_id}`;
    if (!g.has(cle)) g.set(cle, []);
    g.get(cle).push(a);
  }
  return g;
}

/**
 * Les alias déjà appris (règle 8). alias : rangées { source, name: 'id:<n>', league, team_id } (source « 365scores »).
 * table : Map(id365 → { teamId }). Rend, par rangée : 'confirmé' | 'contredit' | 'non revoté', avec le motif.
 *   confirmé   : l'identifiant est reconnu, au même club ;
 *   contredit  : l'identifiant est reconnu à un AUTRE club, ou le club de l'alias est reconnu sous un AUTRE identifiant
 *                (un pour un) — une ALERTE, jamais un écrasement ;
 *   non revoté : ni l'identifiant ni le club ne sont reconnus.
 */
export function revoterAlias(alias, table) {
  const parClub = new Map();
  for (const [id365, e] of table) parClub.set(e.teamId, id365);
  const out = [];
  for (const a of alias || []) {
    const m = /^id:(\d+)$/.exec(String(a?.name ?? ''));
    if (!m) continue;
    const id365 = Number(m[1]);
    const t = table.get(id365);
    let verdict, motif;
    if (t && t.teamId === a.team_id) { verdict = 'confirmé'; motif = 'identifiant reconnu au même club'; }
    else if (t) { verdict = 'contredit'; motif = `identifiant reconnu à ${t.teamId}, l'alias dit ${a.team_id}`; }
    else if (parClub.has(a.team_id)) { verdict = 'contredit'; motif = `le club ${a.team_id} est reconnu sous l'identifiant ${parClub.get(a.team_id)}, l'alias dit ${id365}`; }
    else { verdict = 'non revoté'; motif = 'ni l’identifiant ni le club ne sont reconnus par le vote'; }
    out.push({ ...a, id365, verdict, motif });
  }
  return out;
}
