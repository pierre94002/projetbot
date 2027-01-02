/**
 * identiteDuMatch365.js — QUELS CLUBS FOTMOB JOUENT CE MATCH 365SCORES ? (lot C-2 du branchement sur 365Scores,
 * décisions 75 et 76 ; conception C-E1 § 5.4, annexes C.2 et G.6 ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * Un match 365Scores (une rangée de liste, ou l'objet `game` d'une feuille) porte deux clubs 365Scores. Avant que rien
 * ne s'écrive (calendrier, résultat, rangée du magasin), chaque club doit devenir un club FotMob (« fotmob-8456 ») et
 * porter le nom que FotMob écrivait. MIEUX VAUT UN CLUB NON RECONNU QU'UN CLUB MAL RECONNU.
 *
 * Dans l'ordre (§ 5.4) :
 *  1. LA TABLE DE B d'abord : clubDe365 (clubs365.js : les 949 lignes du vote, plus les lignes nommées : Vicenza,
 *     365Scores 261 → fotmob-9877, et 12 promus le 02/01/2027). Les deux clubs dans la table : identité « table ».
 *  2. LE NOM ÉCRIT : nomFotmobActuel — le nom de la rangée la plus récente du magasin pour cet identifiant, sinon
 *     `nom_fotmob` de B. C'est le nom que FotMob écrivait juste avant la fermeture : le calendrier gardé et le magasin
 *     le retrouvent tel quel (T1 : 0 entrée créée en double).
 *  3. LE RAPPROCHEMENT PAR LE CALENDRIER (G.6), seulement pour un club inconnu de B : les 8 conditions, TOUTES exigées.
 *     C1 à C7 se jugent ici, sur ce qu'on lui passe ; C8 (le verdict de la porte ESPN suit les règles ordinaires) ne
 *     peut se juger qu'après la porte : c8ApresLaPorte365, que l'étape (lot C-5) appelle avant toute écriture.
 *     Rien n'est appris : la table de B n'est jamais modifiée ; la preuve est notée (`identite: 'calendrier'`).
 *     Pour C5, les jumeaux écartés sont JUMEAUX_ECARTES_365 (clubs365.js, au 03/12 : fotmob-145007), et « déjà pris »
 *     compte toute la table : les lignes du vote ET les lignes nommées, qui sont à part (lot C-1).
 *  4. UN CLUB NON RÉSOLU NE CRÉE JAMAIS D'IDENTITÉ : verdict `refuse`, motif « hors périmètre (club inconnu) ». Le
 *     rapprocheur souple (teamNamesLikelyMatch) ne décide jamais seul d'un club : il n'est que la condition C3.
 *
 * TOUT CE QUI LIT LE MAGASIN EST PASSÉ EN PARAMÈTRE, pour que ce module reste pur et s'essaie sans base :
 *   ctx = {
 *     lecteurs: {
 *       nomLePlusRecent(teamId) → nom | null,             // la rangée la plus récente (home_id / away_id)
 *       clubsDeLaCompetition(nom, league) → [teamId],      // findTeams (identityRegistry.js), restreint aux clubs
 *                                                          // qui ont DÉJÀ joué dans la compétition au magasin
 *       rangeesVoisines({ a, b, date, league }) → nombre   // rangées (a, b) ou (b, a) à ± 1 jour (C7)
 *     },
 *     calendrierGarde: [...],                // le tableau de season-calendar.json, lu par l'étape (jamais modifié ici)
 *     matchs365DuJour(jourUtc) → [games] | null   // les listes 365Scores lues dans la passe (C6) ; null = non lue
 *   }
 * La vraie lecture, avec `database` (node:sqlite), est lecteursDuMagasin365(database) : écrite ici, jamais essayée
 * sur une base dans le lot C-2 (l'orchestrateur l'essaie en intégration). Elle charge identityRegistry.js par import()
 * à son premier appel, pour que ce module et ses essais ne chargent jamais la couche du magasin.
 *
 * Les lignes marquées « [G.6 Cn] » et « [G.6 REFUS] » sont les témoins rouges de identiteDuMatch365.test.mjs : l'essai
 * retire chacune tour à tour, sur une copie en mémoire, et vérifie que son témoin rougit. Une ligne par repère.
 *
 * Fonctions pures, sauf lecteursDuMagasin365 : aucun réseau, aucun fichier, aucune base. teamNameMatch.js et
 * identityRegistry.js sont gelés : importés, jamais modifiés.
 * -----------------------------------------------------------------------
 */
import { teamNamesEqual, teamNamesLikelyMatch } from '../../utils/teamNameMatch.js';
import { clubDe365, id365Normal, JUMEAUX_ECARTES_365, TABLE_CLUBS_365, LIGNES_NOMMEES_CLUBS_365 } from './clubs365.js';
import { competitionDe365 } from './competitions365.js';

/** Le verdict, le motif et la raison d'un club non résolu (§ 5.4 point 4, D.1). */
export const VERDICT_REFUSE = 'refuse';
export const MOTIF_HORS_PERIMETRE = 'hors-perimetre';
export const RAISON_HORS_PERIMETRE = 'hors périmètre (club inconnu)';
export const MOTIF_COMPETITION_INCONNUE = 'competition-inconnue';

/** D'où vient l'identité d'un club : la table de B, ou le rapprochement par le calendrier (la preuve notée). */
export const IDENTITE_TABLE = 'table';
export const IDENTITE_CALENDRIER = 'calendrier';

/** Une identité par le calendrier passe la porte ESPN comme les autres (C8). */
export const PORTE_ORDINAIRE = 'regles-ordinaires';

/** Les verdicts ordinaires de la porte qui permettent l'écriture (§ 1.1 : « si verdict ∈ {espn, non-controle} »). */
export const VERDICTS_ORDINAIRES_ECRITS_365 = Object.freeze(['espn', 'non-controle']);

/** Les huit conditions de G.6, en clair (pour les motifs et la santé). */
export const CONDITIONS_G6 = Object.freeze({
  C1: 'un seul des deux clubs est inconnu de B ; l’autre, T, est connu, à la même place',
  C2: 'une seule entrée du calendrier gardé : même compétition, à ± 1 jour, T à la même place (noms égaux, jamais la ressemblance) ; « scheduled », « postponed », ou « finished » au même score',
  C3: 'le nom FotMob M de l’autre place ressemble au nom 365Scores (court ou long)',
  C4: 'findTeams(M), restreint aux clubs déjà vus dans la compétition au magasin, rend exactement un identifiant U',
  C5: 'U n’est ni T, ni un jumeau écarté, ni déjà associé à un identifiant 365Scores dans la table de B',
  C6: 'T n’a pas d’autre match 365Scores dans cette compétition à ± 1 jour',
  C7: 'aucune rangée (T, U) ni (U, T) au magasin à ± 1 jour',
  C8: 'le verdict de la porte ESPN suit les règles ordinaires (jugé après la porte, par c8ApresLaPorte365)'
});

const RE_CLUB = /^fotmob-[1-9]\d*$/;
const JOUR_MS = 86_400_000;
const COTES = Object.freeze(['home', 'away']);
const JUMEAUX = new Set(JUMEAUX_ECARTES_365);
/** Tous les clubs FotMob de la table de B, lignes du vote ET lignes nommées (C5, « un pour un »). */
const CLUBS_DE_LA_TABLE = new Set(
  [...TABLE_CLUBS_365, ...LIGNES_NOMMEES_CLUBS_365].map((l) => l?.team_id).filter((x) => typeof x === 'string' && x !== '')
);

const texte = (x) => typeof x === 'string' && x.trim() !== '';
const jourIso = (t) => new Date(t).toISOString().slice(0, 10);
const decaler = (iso, jours) => jourIso(Date.parse(`${iso}T00:00:00Z`) + jours * JOUR_MS);
/** Un nombre de buts : entier >= 0 ; 365Scores écrit -1 quand il n'y en a pas (Number(null) vaudrait 0 : jamais). */
const but = (x) => {
  if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null;
  const n = Number(x);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/**
 * Le jour UTC (« AAAA-MM-JJ ») d'un `startTime` 365Scores, ou null s'il est absent ou illisible : sans heure, pas de
 * jour UTC sûr (§ 3.5). Un 00:00 UTC exact reste ce jour-là, comme la source le donne.
 */
export function jourUtc365(startTime) {
  if (typeof startTime !== 'string' || !startTime.trim()) return null;
  const t = Date.parse(startTime);
  return Number.isFinite(t) ? jourIso(t) : null;
}

/**
 * Le nom FotMob à écrire pour ce club (§ 5.4 point 2) : le nom de la rangée la plus récente du magasin pour cet
 * identifiant (lu par `lecteurs.nomLePlusRecent`), sinon `nomDeB` (le `nom_fotmob` de la table de B, ou le nom du
 * calendrier gardé pour un club rapproché). Une erreur de lecture remonte : jamais un autre nom en silence.
 */
export function nomFotmobActuel(teamId, lecteurs, nomDeB = null) {
  const recent = lecteurs.nomLePlusRecent(teamId);
  if (texte(recent)) return recent;
  return texte(nomDeB) ? nomDeB : null;
}

/** Les lecteurs et le contexte exigés : une pièce manquante est une faute de l'appelant, dite tout de suite. */
function lecteursExiges(ctx) {
  const l = ctx?.lecteurs;
  for (const f of ['nomLePlusRecent', 'clubsDeLaCompetition', 'rangeesVoisines']) {
    if (typeof l?.[f] !== 'function') throw new TypeError(`identiteDuMatch365 : lecteurs.${f} manquant (tout ce qui lit le magasin est passé en paramètre)`);
  }
  if (!Array.isArray(ctx.calendrierGarde)) throw new TypeError('identiteDuMatch365 : calendrierGarde manquant (le tableau de season-calendar.json)');
  if (typeof ctx.matchs365DuJour !== 'function') throw new TypeError('identiteDuMatch365 : matchs365DuJour manquant (les listes 365Scores lues dans la passe, pour C6)');
  return l;
}

/** Le nom d'une place (« home » / « away ») dans une entrée du calendrier gardé. */
const nomA = (entree, cote) => (cote === 'home' ? entree?.homeName : entree?.awayName);

/** Les entrées du calendrier gardé de cette compétition, à ± 1 jour (dans l'ordre : la veille, le jour, le lendemain). */
function entreesAutour(calendrier, league, jour) {
  const jours = [decaler(jour, -1), jour, decaler(jour, 1)];
  const sortie = [];
  for (const d of jours) for (const e of calendrier) if (e && e.league === league && e.date === d) sortie.push(e);
  return sortie;
}

/** C2 : l'entrée est « scheduled », « postponed », ou « finished » au même score que le match 365Scores. */
function entreeAdmise(entree, game) {
  if (!entree) return false;
  if (entree.status === 'scheduled' || entree.status === 'postponed') return true;
  if (entree.status !== 'finished') return false;
  const h = but(game?.homeCompetitor?.score);
  const a = but(game?.awayCompetitor?.score);
  return h !== null && a !== null && but(entree.homeGoals) === h && but(entree.awayGoals) === a;
}

/** Les identifiants FotMob rendus par le lecteur de C4, bien formés et sans doublon. */
function clubsValides(liste) {
  const vus = [];
  for (const x of Array.isArray(liste) ? liste : []) {
    const id = typeof x === 'string' ? x : x?.teamId;
    if (typeof id === 'string' && RE_CLUB.test(id) && !vus.includes(id)) vus.push(id);
  }
  return vus;
}

/** Une place du match : le club 365Scores, et son club FotMob s'il est dans la table de B. */
function placeDuMatch(game, cote, lecteurs) {
  const c = cote === 'home' ? game?.homeCompetitor : game?.awayCompetitor;
  const id365 = id365Normal(c?.id);
  const club = id365 === null ? null : clubDe365(id365);
  return {
    cote,
    id365,
    nom365: texte(c?.name) ? c.name : null,
    nom365Long: texte(c?.longName) ? c.longName : null,
    club,
    nom: club ? nomFotmobActuel(club.teamId, lecteurs, club.nomFotmob) : null,
    M: null,
    candidats: [],
    U: null
  };
}

/** Ce que rend une place : jamais d'identifiant pour un club non résolu. */
function sortieDe(p, identite) {
  if (identite === IDENTITE_TABLE) {
    return { cote: p.cote, id365: p.id365, nom365: p.nom365, teamId: p.club.teamId, nomFotmob: p.club.nomFotmob, nom: p.nom, identite };
  }
  if (identite === IDENTITE_CALENDRIER) {
    return { cote: p.cote, id365: p.id365, nom365: p.nom365, teamId: p.U, nomFotmob: p.M, nom: p.nom, identite };
  }
  return { cote: p.cote, id365: p.id365, nom365: p.nom365, teamId: null, nomFotmob: null, nom: null, identite: null };
}

/** C5 : la première raison de refuser U, ou null. */
function motifDeC5(inconnus, connus) {
  const vus = new Set();
  for (const x of inconnus) {
    if (!x.U) return `${x.cote} : aucun identifiant U`;
    if (connus.some((k) => k.club.teamId === x.U)) return `U = T (${x.U})`;
    if (JUMEAUX.has(x.U)) return `U (${x.U}) est un jumeau écarté (JUMEAUX_ECARTES_365)`;
    if (CLUBS_DE_LA_TABLE.has(x.U)) return `U (${x.U}) est déjà associé à un identifiant 365Scores dans la table de B`;
    if (vus.has(x.U)) return `le même U (${x.U}) aux deux places`;
    vus.add(x.U);
  }
  return null;
}

/** C6 : T n'a pas d'autre match 365Scores dans cette compétition à ± 1 jour (les trois journées doivent être lues). */
function motifDeC6(game, connus, jour, league, matchs365DuJour) {
  if (!jour) return 'match sans heure : pas de jour UTC sûr';
  const ids = new Set(connus.map((k) => k.id365));
  const autres = [];
  for (const d of [decaler(jour, -1), jour, decaler(jour, 1)]) {
    const liste = matchs365DuJour(d);
    if (!Array.isArray(liste)) return `liste 365Scores du ${d} non lue dans la passe : C6 ne peut pas être vérifiée`;
    for (const g of liste) {
      if (!g || String(g.id) === String(game?.id)) continue;
      if (competitionDe365(g.competitionId)?.league !== league) continue;
      if ([g.homeCompetitor?.id, g.awayCompetitor?.id].some((id) => ids.has(id365Normal(id)))) autres.push(g.id);
    }
  }
  return autres.length ? `T a ${autres.length} autre(s) match(s) 365Scores dans la compétition à ± 1 jour (${autres.join(', ')})` : null;
}

/** C7 : aucune rangée (T, U) ni (U, T) au magasin à ± 1 jour. */
function motifDeC7(a, b, jour, league, lecteurs) {
  if (!jour) return 'match sans heure : pas de jour UTC sûr';
  if (!a || !b) return 'les deux clubs ne sont pas résolus : C7 ne peut pas être vérifiée';
  const n = lecteurs.rangeesVoisines({ a, b, date: jour, league });
  if (!Number.isInteger(n) || n < 0) return `lecture des rangées voisines illisible (${String(n)})`;
  return n > 0 ? `${n} rangée(s) (${a}, ${b}) ou (${b}, ${a}) au magasin à ± 1 jour` : null;
}

/**
 * Le rapprochement par le calendrier (G.6). Toutes les conditions sont jugées (le détail les donne toutes) ; une
 * seule faute suffit à refuser. Rend { refus, detail }.
 */
function rapprocher(game, places, jour, league, ctx, lecteurs) {
  const conditions = { C1: 'ok', C2: 'ok', C3: 'ok', C4: 'ok', C5: 'ok', C6: 'ok', C7: 'ok', C8: 'a-juger-apres-la-porte' };
  const fautes = [];
  const faute = (code, motif) => {
    conditions[code] = motif;
    if (!fautes.includes(code)) fautes.push(code);
  };
  const connus = places.filter((p) => p.club);
  const inconnus = places.filter((p) => !p.club);

  if (inconnus.length !== 1) faute('C1', 'les deux clubs sont inconnus de la table de B : aucun club connu pour ancrer le rapprochement'); // [G.6 C1]

  const autour = jour ? entreesAutour(ctx.calendrierGarde, league, jour) : [];
  const avecT = autour.filter((e) => connus.every((k) => teamNamesEqual(nomA(e, k.cote), k.nom)));
  const entree = avecT[0] ?? null;
  const motifC2 = !jour
    ? 'match sans heure : pas de jour UTC sûr'
    : avecT.length === 0
      ? 'aucune entrée du calendrier gardé (même compétition, ± 1 jour, T à la même place)'
      : avecT.length > 1
        ? `${avecT.length} entrées du calendrier gardé conviennent : ambigu`
        : !entreeAdmise(entree, game)
          ? `l’entrée du ${entree.date} est « ${entree.status} »${entree.status === 'finished' ? ` à ${entree.homeGoals}-${entree.awayGoals}, pas au même score` : ''}`
          : null;
  if (motifC2) faute('C2', motifC2); // [G.6 C2]

  for (const x of inconnus) {
    x.M = entree ? nomA(entree, x.cote) ?? null : null;
  }
  const differents = inconnus.filter((x) => !(texte(x.M) && (teamNamesLikelyMatch(x.nom365, x.M) || teamNamesLikelyMatch(x.nom365Long, x.M))));
  const motifC3 = differents.length ? differents.map((x) => `« ${x.M ?? '(aucun nom)'} » ne ressemble pas à « ${x.nom365 ?? '(aucun nom)'} »`).join(' ; ') : null;
  if (motifC3) faute('C3', motifC3); // [G.6 C3]

  for (const x of inconnus) {
    x.candidats = texte(x.M) ? clubsValides(lecteurs.clubsDeLaCompetition(x.M, league)) : [];
    x.U = x.candidats[0] ?? null;
  }
  const pasUn = inconnus.filter((x) => x.candidats.length !== 1);
  const motifC4 = pasUn.length ? pasUn.map((x) => `findTeams(« ${x.M ?? ''} ») dans « ${league} » rend ${x.candidats.length} identifiant(s)`).join(' ; ') : null;
  if (motifC4) faute('C4', motifC4); // [G.6 C4]

  const motifC5 = motifDeC5(inconnus, connus);
  if (motifC5) faute('C5', motifC5); // [G.6 C5]

  const motifC6 = motifDeC6(game, connus, jour, league, ctx.matchs365DuJour);
  if (motifC6) faute('C6', motifC6); // [G.6 C6]

  const [a, b] = places.map((p) => p.club?.teamId ?? p.U ?? null);
  const motifC7 = motifDeC7(a, b, jour, league, lecteurs);
  if (motifC7) faute('C7', motifC7); // [G.6 C7]

  const detail = {
    conditions,
    fautes: [...fautes],
    premiereFaute: fautes[0] ?? null,
    entree: entree
      ? { date: entree.date, league: entree.league, homeName: entree.homeName, awayName: entree.awayName, status: entree.status, homeGoals: entree.homeGoals ?? null, awayGoals: entree.awayGoals ?? null }
      : null,
    inconnus: inconnus.map((x) => ({ cote: x.cote, id365: x.id365, nom365: x.nom365, M: x.M, candidats: [...x.candidats] }))
  };
  if (fautes.length) return { refus: true, detail }; // [G.6 REFUS]
  return { refus: false, detail };
}

/**
 * L'identité du match 365Scores `game` (§ 5.4). Rend :
 *   { gameId, league, jour, identite: 'table' | 'calendrier' | null, verdict: null | 'refuse', motif, raison,
 *     home, away,          // { cote, id365, nom365, teamId, nomFotmob, nom, identite } ; teamId null si non résolu
 *     rapprochement,       // null, ou le détail de G.6 : { conditions: { C1…C8 }, fautes, premiereFaute, entree, inconnus }
 *     porte }              // 'regles-ordinaires' pour une identité par le calendrier (C8, à juger après la porte)
 * `nom` est le nom FotMob à écrire (nomFotmobActuel). Une compétition hors des 72 : verdict `refuse`, motif
 * « competition-inconnue ». Un club non résolu : verdict `refuse`, motif « hors-perimetre », raison « hors périmètre
 * (club inconnu) », et AUCUN identifiant pour ce club. Les lecteurs (ctx) sont exigés : une pièce manquante lève.
 */
export function identiteDuMatch365(game, ctx) {
  const comp = competitionDe365(game?.competitionId);
  const jour = jourUtc365(game?.startTime);
  const r = { gameId: game?.id ?? null, league: comp?.league ?? null, jour, identite: null, verdict: null, motif: null, raison: null, home: null, away: null, rapprochement: null, porte: null };
  if (!comp) {
    return { ...r, verdict: VERDICT_REFUSE, motif: MOTIF_COMPETITION_INCONNUE, raison: `compétition 365Scores ${game?.competitionId ?? '(absente)'} hors des 72 suivies` };
  }
  const lecteurs = lecteursExiges(ctx);
  const places = COTES.map((cote) => placeDuMatch(game, cote, lecteurs));
  if (places.every((p) => p.club)) {
    return { ...r, identite: IDENTITE_TABLE, home: sortieDe(places[0], IDENTITE_TABLE), away: sortieDe(places[1], IDENTITE_TABLE) };
  }
  const rap = rapprocher(game, places, jour, comp.league, ctx, lecteurs);
  const sorties = places.map((p) => (p.club ? sortieDe(p, IDENTITE_TABLE) : rap.refus ? sortieDe(p, null) : sortieDe(p, IDENTITE_CALENDRIER)));
  if (rap.refus) {
    return { ...r, verdict: VERDICT_REFUSE, motif: MOTIF_HORS_PERIMETRE, raison: RAISON_HORS_PERIMETRE, home: sorties[0], away: sorties[1], rapprochement: rap.detail };
  }
  // Le club rapproché porte le nom de sa rangée la plus récente, sinon celui du calendrier gardé (M).
  for (const [i, p] of places.entries()) if (!p.club) sorties[i].nom = p.U ? nomFotmobActuel(p.U, lecteurs, p.M) : null;
  return { ...r, identite: IDENTITE_CALENDRIER, home: sorties[0], away: sorties[1], rapprochement: rap.detail, porte: PORTE_ORDINAIRE };
}

/**
 * C8, jugé APRÈS la porte ESPN (G.6) : une identité par le calendrier ne s'écrit que sur un verdict ordinaire de la
 * porte (`espn` ou `non-controle`), comme toute autre ; jamais sur la foi du calendrier gardé (une entrée « finished »
 * au même score n'est pas une confirmation). Rend { exigee, ok, motif } :
 *  - identité refusée (ou absente) : { exigee: false, ok: false } — rien ne s'écrit ;
 *  - identité « table » : { exigee: false, ok: true } — C8 ne la concerne pas (la règle ordinaire est celle de l'étape) ;
 *  - identité « calendrier » : { exigee: true, ok } selon le verdict.
 * L'étape (lot C-5) l'appelle avant toute écriture, EN PLUS de sa règle ordinaire.
 */
export function c8ApresLaPorte365(identite, verdictPorte) {
  if (!identite || identite.verdict === VERDICT_REFUSE || !identite.identite) {
    return { exigee: false, ok: false, motif: 'aucune identité : rien ne s’écrit' };
  }
  if (identite.identite !== IDENTITE_CALENDRIER) return { exigee: false, ok: true, motif: null };
  let motif = null;
  if (!VERDICTS_ORDINAIRES_ECRITS_365.includes(verdictPorte)) motif = `C8 : identité par le calendrier, verdict de la porte « ${verdictPorte ?? 'absent'} » : rien ne s’écrit (seuls « espn » et « non-controle » le permettent)`; // [G.6 C8]
  return { exigee: true, ok: motif === null, motif };
}

// ---------------------------------------------------------------------------
// La vraie lecture du magasin (essayée en intégration par l'orchestrateur, jamais sur une base dans le lot C-2)
// ---------------------------------------------------------------------------

/** Le nom de la rangée la plus récente d'un club, à domicile ou à l'extérieur (idx_matches_home_id / away_id). */
export const SQL_NOM_LE_PLUS_RECENT = `SELECT name FROM (
  SELECT home_name AS name, date, updated_at, match_key FROM matches WHERE home_id = ?1
  UNION ALL
  SELECT away_name AS name, date, updated_at, match_key FROM matches WHERE away_id = ?1
) ORDER BY date DESC, updated_at DESC, match_key DESC LIMIT 1`;

/** Le club a-t-il déjà joué dans cette compétition au magasin ? (la garde de joueDans, espnOdds.js:699-717) */
export const SQL_JOUE_DANS = 'SELECT 1 AS ok FROM matches WHERE home_id = ?1 AND league = ?2 UNION ALL SELECT 1 FROM matches WHERE away_id = ?1 AND league = ?2 LIMIT 1';

/** Les rangées (a, b) ou (b, a) entre deux dates (± 1 jour), toutes compétitions : plus strict que la seule compétition. */
export const SQL_RANGEES_VOISINES = 'SELECT COUNT(*) AS n FROM matches WHERE ((home_id = ?1 AND away_id = ?2) OR (home_id = ?2 AND away_id = ?1)) AND date BETWEEN ?3 AND ?4';

/**
 * Les trois lecteurs du magasin, sur `database` (une connexion node:sqlite déjà ouverte par l'appelant ; rien n'est
 * ouvert ici). `findTeams` est celui d'identityRegistry.js (gelé), chargé par import() au premier appel ; on peut le
 * passer (essais). Lecture seule : aucune écriture, aucun cache gardé d'une passe à l'autre.
 * @returns {Promise<{ nomLePlusRecent, clubsDeLaCompetition, rangeesVoisines }>}
 */
export async function lecteursDuMagasin365(database, { findTeams = null } = {}) {
  if (!database || typeof database.prepare !== 'function') throw new TypeError('lecteursDuMagasin365 : database manquante (une connexion node:sqlite ouverte par l’appelant)');
  const trouver = findTeams ?? (await import('../db/identityRegistry.js')).findTeams;
  const nomRecent = database.prepare(SQL_NOM_LE_PLUS_RECENT);
  const joueDans = database.prepare(SQL_JOUE_DANS);
  const voisines = database.prepare(SQL_RANGEES_VOISINES);
  return Object.freeze({
    nomLePlusRecent(teamId) {
      if (typeof teamId !== 'string' || !RE_CLUB.test(teamId)) return null;
      const ligne = nomRecent.get(teamId);
      return texte(ligne?.name) ? ligne.name : null;
    },
    clubsDeLaCompetition(nom, league) {
      if (!texte(nom) || !texte(league)) return [];
      return clubsValides(trouver(nom, { database })).filter((id) => Boolean(joueDans.get(id, league)));
    },
    rangeesVoisines({ a, b, date }) {
      if (!RE_CLUB.test(String(a)) || !RE_CLUB.test(String(b)) || jourUtc365(`${date}T00:00:00Z`) !== date) return Number.NaN;
      const ligne = voisines.get(a, b, decaler(date, -1), decaler(date, 1));
      return Number(ligne?.n);
    }
  });
}
