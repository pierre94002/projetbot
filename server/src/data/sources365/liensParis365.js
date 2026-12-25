/**
 * liensParis365.js — LE LIEN ENTRE UN MATCH 365Scores ET LES PARIS DE PIERRE OU LES PRONOSTICS GELÉS (lot C-5 du
 * branchement 365Scores, conception C-E1 annexe E.4 [rel-26] ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * Pur : aucun fichier, aucune base, aucun réseau. Tout lecteur est passé en paramètre (bets.json, les pronostics gelés,
 * `clubDuMagasin`, les entrées de resultats-365.json) ; `lecteursDesLiens365` fabrique ceux du serveur.
 *
 * La règle d'E.4, dans les deux sens (C-4 : un match → ses paris ; C-7 : une sélection → son match) :
 * - les deux clubs de la sélection par `clubDuMagasin` (oddsProfileRead.js, lu, jamais modifié), qui rend un
 *   identifiant ou null ; ceux d'une entrée par leur `teamId` (table de B ou rapprochement de C-2), JAMAIS par leur nom ;
 * - même compétition ; ± 1 jour (jour UTC du coup d'envoi de la sélection contre le jour UTC de l'entrée) ; même sens ;
 * - le pronostic gelé par sa clé gelée (gelPronostics.js:94-97, `fotmob:<dom>|<ext>|<jour>`) ; une clé « nom: » ne lie
 *   jamais ;
 * - plusieurs entrées possibles pour une sélection (ou un pronostic), ou un club non reconnu : AUCUN lien ;
 * - hors périmètre (un seul club de l'entrée connu) : le lien part dès que CE club a un pari OUVERT ce jour-là dans la
 *   compétition, ou un pronostic gelé ce jour-là (E.4) ; jamais par le nom de l'autre.
 * -----------------------------------------------------------------------
 */

const JOUR_MS = 86_400_000;
const RE_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const AUCUN = Object.freeze({ paris: Object.freeze([]), pronostics: Object.freeze([]) });

/** La clé gelée d'un match (le texte de gelPronostics.js:95, recopié ; l'essai le recoupe avec le fichier). */
export const cleGelee365 = (homeId, awayId, date) => `fotmob:${homeId}|${awayId}|${date}`;
export const ECART_JOURS_MAX = 1;

const estId = (x) => typeof x === 'string' && x.trim() !== '';
const jourDe = (x) => {
  if (typeof x !== 'string' || x.length < 10) return null;
  const j = x.slice(0, 10);
  return RE_JOUR.test(j) && Number.isFinite(Date.parse(`${j}T00:00:00Z`)) ? j : null;
};
const ecartJours = (a, b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / JOUR_MS;
const decaler = (j, n) => new Date(Date.parse(`${j}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);

/** `fotmob:<dom>|<ext>|<jour>` → { homeId, awayId, date } ; toute autre clé (dont « nom: ») → null. */
export function lireCleGelee365(cle) {
  const m = /^fotmob:([^|]+)\|([^|]+)\|(\d{4}-\d{2}-\d{2})$/.exec(String(cle ?? ''));
  return m && jourDe(m[3]) ? { homeId: m[1], awayId: m[2], date: m[3] } : null;
}

/**
 * @param {object} p
 * @param {() => object[]} p.paris                    le carnet (bets.json), lu une fois par appel de `creerLiensParis365`
 * @param {(nom: string, league: string) => string|null} p.clubDuMagasin
 * @param {(cle: string) => object[]} p.pronosticsGeles     les lignes d'un match gelé (depot.js `pronosticsGeles`)
 * @param {((date: string, league: string, teamId: string) => object[])|null} [p.pronosticsDuJour] hors périmètre seulement
 * @param {() => object[]} p.entrees                 les entrées de resultats-365.json, chacune avec `source_ref`
 */
export function creerLiensParis365({ paris, clubDuMagasin, pronosticsGeles, pronosticsDuJour = null, entrees } = {}) {
  for (const [nom, f] of Object.entries({ paris, clubDuMagasin, pronosticsGeles, entrees })) {
    if (typeof f !== 'function') throw new TypeError(`liensParis365 : lecteur « ${nom} » manquant`);
  }
  const clubs = new Map();
  const club = (nom, league) => {
    if (!estId(nom) || !estId(league)) return null;
    const k = `${league}\u0000${nom}`;
    if (!clubs.has(k)) {
      const id = clubDuMagasin(nom, league);
      clubs.set(k, estId(id) ? id : null);
    }
    return clubs.get(k);
  };
  let carnet = null;
  const jambes = () => {
    if (!carnet) {
      const bets = paris();
      carnet = [];
      for (const bet of Array.isArray(bets) ? bets : []) {
        (Array.isArray(bet?.legs) ? bet.legs : []).forEach((leg, jambe) => carnet.push({ bet, leg, jambe }));
      }
    }
    return carnet;
  };

  /** Le côté d'une entrée : son `teamId` seul ; celui d'une ligne racine à noms (calendrier) : `clubDuMagasin`. */
  function idDuCote(cote, nom, league) {
    if (cote && typeof cote === 'object') return estId(cote.teamId) ? cote.teamId : null;
    const n = typeof cote === 'string' ? cote : nom;
    return estId(n) ? club(n, league) : null;
  }

  /** { league, date, homeId, awayId } d'un match (entrée D.1 ou ligne racine), ou null s'il manque la compétition ou le jour. */
  function cleDe(o) {
    if (!o || typeof o !== 'object' || !estId(o.league)) return null;
    const date = jourDe(o.date);
    if (!date) return null;
    return { league: o.league, date, homeId: idDuCote(o.home, o.homeName, o.league), awayId: idDuCote(o.away, o.awayName, o.league) };
  }

  const gid = (o) => (Number.isInteger(o?.gameId) && o.gameId > 0 ? o.gameId : null);
  const memeObjet = (a, b) => Boolean(a && b) && (a === b || (estId(a.source_ref) && a.source_ref === b.source_ref) || (gid(a) !== null && gid(a) === gid(b)));
  function candidats(avec) {
    const liste = (entrees() ?? []).filter((e) => e && typeof e === 'object');
    if (avec && !liste.some((e) => memeObjet(e, avec))) liste.push(avec);
    return liste;
  }

  /** L'entrée unique visée par des identifiants, une compétition et un jour (± 1) ; plusieurs ou aucune → null. */
  function entreeUnique({ league, date, homeId, awayId }, avec) {
    const trouvees = candidats(avec).filter((e) => {
      const k = cleDe(e);
      return k && k.league === league && k.homeId === homeId && k.awayId === awayId && ecartJours(k.date, date) <= ECART_JOURS_MAX;
    });
    return trouvees.length === 1 ? trouvees[0] : null;
  }

  /** Sens C-7 : l'entrée d'une sélection de pari, ou null (club non reconnu, rien, ou plusieurs entrées). */
  function entreeDeLaSelection(leg, { avec = null } = {}) {
    if (!leg || !estId(leg.league)) return null;
    const date = jourDe(leg.commenceTime);
    const homeId = club(leg.homeName, leg.league);
    const awayId = club(leg.awayName, leg.league);
    if (!date || !homeId || !awayId || homeId === awayId) return null;
    return entreeUnique({ league: leg.league, date, homeId, awayId }, avec);
  }

  /** Sens C-7 : l'entrée d'un pronostic gelé (par sa clé gelée), ou null. */
  function entreeDuPronostic(p, { avec = null } = {}) {
    const k = lireCleGelee365(p?.fixtureKey);
    if (!k) return null;
    const league = estId(p.league) ? p.league : null;
    if (!league) return null;
    return entreeUnique({ league, ...k }, avec);
  }

  const resumePari = ({ bet, leg, jambe }) => ({
    id: bet.id ?? null, jambe, statut: leg.status ?? null, marche: leg.market ?? null, choix: leg.pick ?? null,
    cote: leg.odds ?? null, match: `${leg.homeName ?? '?'} – ${leg.awayName ?? '?'}`, coupDEnvoi: leg.commenceTime ?? null
  });
  const resumePronostic = (p) => ({ fixtureKey: p.fixtureKey, marketKey: p.marketKey ?? null, league: p.league ?? null, date: p.date ?? null });
  function sansDoublon(liste, cle) {
    const vus = new Set();
    return liste.filter((x) => (vus.has(cle(x)) ? false : vus.add(cle(x))));
  }

  /** Sens C-4 : les paris et les pronostics gelés qui visent ce match. */
  function liensDe(objet) {
    const k = cleDe(objet);
    if (!k) return AUCUN;
    if (k.homeId && k.awayId) {
      if (k.homeId === k.awayId) return AUCUN;
      const lesParis = jambes().filter((x) => memeObjet(entreeDeLaSelection(x.leg, { avec: objet }), objet));
      const lignes = [-1, 0, 1].flatMap((n) => pronosticsGeles(cleGelee365(k.homeId, k.awayId, decaler(k.date, n))) ?? []);
      const lesPronostics = lignes.filter((p) => estId(p?.league) && p.league === k.league && memeObjet(entreeDuPronostic(p, { avec: objet }), objet));
      return {
        paris: sansDoublon(lesParis.map(resumePari), (x) => `${x.id}#${x.jambe}`),
        pronostics: sansDoublon(lesPronostics.map(resumePronostic), (x) => `${x.fixtureKey}#${x.marketKey}`)
      };
    }
    // Hors périmètre : un seul club connu ; un pari OUVERT ce jour-là dans la compétition, ou un pronostic gelé.
    const connu = k.homeId || k.awayId;
    if (!connu) return AUCUN;
    const lesParis = jambes().filter(({ leg }) => (leg.status ?? 'pending') === 'pending' && leg.league === k.league
      && jourDe(leg.commenceTime) === k.date && (club(leg.homeName, leg.league) === connu || club(leg.awayName, leg.league) === connu));
    const lignes = typeof pronosticsDuJour === 'function' ? pronosticsDuJour(k.date, k.league, connu) ?? [] : [];
    const lesPronostics = lignes.filter((p) => p?.league === k.league && p?.date === k.date && (p.homeId === connu || p.awayId === connu) && lireCleGelee365(p.fixtureKey));
    return {
      paris: sansDoublon(lesParis.map(resumePari), (x) => `${x.id}#${x.jambe}`),
      pronostics: sansDoublon(lesPronostics.map(resumePronostic), (x) => `${x.fixtureKey}#${x.marketKey}`)
    };
  }

  // [Lot E2b-4 (24/12/2026) : ajout, début]
  // Lot E2b-4b (R4b-1 a ; C-4-amendement-B, décision 3) : l'index des liens d'une passe (rencontres et carnet fixes pendant
  // la passe). `indexDesLiens()` lit `entrees()` une fois et prend `jambes()` : la clé de chaque entrée (cleDe) ; leurs
  // `source_ref` et `gameId` (memeObjet) ; pour chaque sélection, sa clé (comme entreeDeLaSelection) et ses entrées à
  // ± 1 jour, par une table sur [league, homeId, awayId] ; les sélections ouvertes par [league, jour]. Il rend
  // `(objet) => liens`, égal à `liensDe(objet)` : la règle d'`avec` (candidats), l'ordre du carnet, sansDoublon, AUCUN et
  // la levée d'une jambe nulle hors périmètre comme lui ; les pronostics lus par objet, comme lui.
  function indexDesLiens() {
    const liste = (entrees() ?? []).filter((e) => e && typeof e === 'object');
    const parIdentite = new Set(liste);
    const parRef = new Set(liste.filter((e) => estId(e.source_ref)).map((e) => e.source_ref));
    const parGid = new Set(liste.map(gid).filter((g) => g !== null));
    const table = new Map();
    for (const e of liste) {
      const k = cleDe(e);
      if (!k) continue;
      const t = JSON.stringify([k.league, k.homeId, k.awayId]);
      if (!table.has(t)) table.set(t, []);
      table.get(t).push({ e, date: k.date });
    }
    const visees = ({ league, date, homeId, awayId }) => (table.get(JSON.stringify([league, homeId, awayId])) ?? [])
      .filter((x) => ecartJours(x.date, date) <= ECART_JOURS_MAX).map((x) => x.e);
    const selections = [];
    const ouvertes = new Map();
    let jambeNulle = false;
    for (const x of jambes()) {
      const leg = x.leg;
      if (leg === null || leg === undefined) {
        jambeNulle = true;
        continue;
      }
      if (estId(leg.league)) {
        const date = jourDe(leg.commenceTime);
        const homeId = club(leg.homeName, leg.league);
        const awayId = club(leg.awayName, leg.league);
        if (date && homeId && awayId && homeId !== awayId) {
          const cle = { league: leg.league, date, homeId, awayId };
          selections.push({ x, cle, trouvees: visees(cle) });
        }
      }
      if ((leg.status ?? 'pending') === 'pending') {
        const o = JSON.stringify([leg.league, jourDe(leg.commenceTime)]);
        if (!ouvertes.has(o)) ouvertes.set(o, []);
        ouvertes.get(o).push(x);
      }
    }
    // La règle d'`avec` (LP:94-97) : l'objet déjà parmi les entrées, la clé vise une seule entrée, ce même objet ; sinon,
    // aucune entrée visée et la clé de l'objet la vise.
    const vise = (cle, trouvees, objet, k, dejaLa) => (dejaLa
      ? trouvees.length === 1 && memeObjet(trouvees[0], objet)
      : trouvees.length === 0 && k.league === cle.league && k.homeId === cle.homeId && k.awayId === cle.awayId && ecartJours(k.date, cle.date) <= ECART_JOURS_MAX);
    return (objet) => {
      const k = cleDe(objet);
      if (!k) return AUCUN;
      if (k.homeId && k.awayId) {
        if (k.homeId === k.awayId) return AUCUN;
        const dejaLa = parIdentite.has(objet) || parRef.has(objet.source_ref) || (gid(objet) !== null && parGid.has(gid(objet)));
        const lesParis = selections.filter((s) => vise(s.cle, s.trouvees, objet, k, dejaLa)).map((s) => s.x);
        const lignes = [-1, 0, 1].flatMap((n) => pronosticsGeles(cleGelee365(k.homeId, k.awayId, decaler(k.date, n))) ?? []);
        const lesPronostics = lignes.filter((p) => {
          if (!estId(p?.league) || p.league !== k.league) return false;
          const g = lireCleGelee365(p.fixtureKey);
          if (!g) return false;
          const cle = { league: p.league, ...g };
          return vise(cle, visees(cle), objet, k, dejaLa);
        });
        return {
          paris: sansDoublon(lesParis.map(resumePari), (x) => `${x.id}#${x.jambe}`),
          pronostics: sansDoublon(lesPronostics.map(resumePronostic), (x) => `${x.fixtureKey}#${x.marketKey}`)
        };
      }
      const connu = k.homeId || k.awayId;
      if (!connu) return AUCUN;
      if (jambeNulle) throw new TypeError('liensParis365 : une jambe nulle au carnet (liensDe lève de même)');
      const lesParis = (ouvertes.get(JSON.stringify([k.league, k.date])) ?? []).filter(({ leg }) => club(leg.homeName, leg.league) === connu || club(leg.awayName, leg.league) === connu);
      const lignes = typeof pronosticsDuJour === 'function' ? pronosticsDuJour(k.date, k.league, connu) ?? [] : [];
      const lesPronostics = lignes.filter((p) => p?.league === k.league && p?.date === k.date && (p.homeId === connu || p.awayId === connu) && lireCleGelee365(p.fixtureKey));
      return {
        paris: sansDoublon(lesParis.map(resumePari), (x) => `${x.id}#${x.jambe}`),
        pronostics: sansDoublon(lesPronostics.map(resumePronostic), (x) => `${x.fixtureKey}#${x.marketKey}`)
      };
    };
  }
  // [Lot E2b-4 (24/12/2026) : ajout, fin]
  return { liensDe, entreeDeLaSelection, entreeDuPronostic, cleDe, indexDesLiens };
}

/**
 * Les lecteurs du serveur, pour une passe : le carnet (bets.json, au chemin donné), `clubDuMagasin` et les pronostics
 * gelés sur la connexion de la passe. Imports dynamiques : le module reste pur pour ses essais.
 */
export async function lecteursDesLiens365({ database, cheminParis, entrees }) {
  if (!database) throw new TypeError('liensParis365 : connexion manquante');
  if (!estId(cheminParis)) throw new TypeError('liensParis365 : chemin de bets.json manquant');
  const [{ clubDuMagasin }, { pronosticsGeles }, { readJsonFile }] = await Promise.all([
    import('../db/oddsProfileRead.js'),
    import('../enregistreurs/depot.js'),
    import('../../utils/atomicJson.js')
  ]);
  const duJour = database.prepare(`SELECT DISTINCT fixture_key AS fixtureKey, market_key AS marketKey, league, date, home_id AS homeId, away_id AS awayId
                                   FROM engine_picks WHERE date = ? AND league = ? AND (home_id = ? OR away_id = ?)`);
  return {
    paris: () => readJsonFile(cheminParis, []),
    clubDuMagasin: (nom, league) => clubDuMagasin(nom, league, database),
    pronosticsGeles: (cle) => pronosticsGeles(cle, { database }),
    pronosticsDuJour: (date, league, teamId) => duJour.all(date, league, teamId, teamId),
    entrees
  };
}
