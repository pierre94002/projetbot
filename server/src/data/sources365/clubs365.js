/**
 * clubs365.js — QUEL CLUB FOTMOB EST CE CLUB 365SCORES ? (lot C-1 du branchement sur 365Scores, décisions 75 et 76 ;
 * conception C-E1 § 5.4 point 1, annexes F.1 et G.1 « B » ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * FotMob est fermé aux programmes depuis le 01/12 (décision 75) : les rencontres viennent de 365Scores. Chaque club
 * 365Scores (`competitor.id`) est traduit en club FotMob (« fotmob-8456 ») avant qu'une rangée soit écrite.
 * MIEUX VAUT UN CLUB NON RECONNU QU'UN CLUB MAL RECONNU.
 *
 * La table `clubs365-table.json` est écrite par `scripts/sources365/poser-clubs365.mjs`, JAMAIS à la main :
 *  - d'abord la table du vote du lot B (`source-365/donnees/identites/table-365.json`, 949 lignes, preuve « vote-365 »),
 *    recopiée telle quelle, dans son ordre ;
 *  - puis les lignes nommées, hors vote (`scripts/sources365/lignes-nommees-365.json`), preuve « nommee » : chacune
 *    porte dans son bloc `nommee` sa preuve écrite, sa décision et sa date. Au 03/12, une seule : 365Scores 261
 *    (Vicenza) → fotmob-9877, décision de l'orchestrateur ; son jumeau au magasin, fotmob-145007, est écarté.
 *    Au 02/01/2027, 12 de plus : les clubs promus de 2027 (CQ-1, point 3 ; lot CQ-1a), décision de l'orchestrateur,
 *    sans jumeau. Atlético FC (Équateur, 365Scores 83318) reste inconnu, faute de numéro FotMob sûr.
 *
 * Ce module :
 *  - rend { teamId, nomFotmob } pour un identifiant de la table, null sinon (jamais d'apprentissage, jamais de nom
 *    rapproché : le rapprochement par le calendrier est une autre affaire, § 5.4 point 3) ;
 *  - rend null pour un identifiant mal formé (seul un entier positif, en nombre ou en chiffres, est lu) ;
 *  - écarte, et liste dans ANOMALIES_CLUBS_365 pour la santé des sources : une ligne illisible ; une ligne sans preuve
 *    (ni « vote-365 », ni ligne nommée complète) ; une ligne qui rendrait un jumeau écarté par une ligne nommée ; et,
 *    pour le un pour un, toutes les lignes d'un identifiant 365Scores en double (même vers le même club) ou d'un club
 *    FotMob à plusieurs identifiants 365Scores.
 *
 * Fonction pure : aucun réseau, aucune base. Seule la table est lue, une fois, au chargement du module.
 * -----------------------------------------------------------------------
 */
import fs from 'node:fs';

const LIGNES = JSON.parse(fs.readFileSync(new URL('./clubs365-table.json', import.meta.url), 'utf8'));

/** La preuve d'une ligne du vote de B, et celle d'une ligne nommée, hors vote. */
export const PREUVE_VOTE_365 = 'vote-365';
export const PREUVE_NOMMEE = 'nommee';

/** L'identifiant 365Scores d'un club en nombre (261), ou null s'il est mal formé. */
export function id365Normal(x) {
  if (typeof x === 'number') return Number.isSafeInteger(x) && x > 0 ? x : null;
  if (typeof x !== 'string') return null;
  const t = x.trim();
  return /^[1-9]\d{0,14}$/.test(t) ? Number(t) : null;
}

const RE_CLUB = /^fotmob-[1-9]\d*$/;
const RE_DATE = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const texte = (x) => typeof x === 'string' && x.trim() !== '';

/**
 * Ce qui manque à une ligne nommée (hors vote) pour être crue, ou null si elle est complète. Son bloc `nommee` porte :
 * `preuve` (le texte de la preuve), `decision` (qui l'a décidée), `date` (AAAA-MM-JJ) et, s'il y en a un,
 * `jumeau_ecarte` (un club FotMob autre que celui de la ligne). La même règle est recopiée dans clubsEspn.js, pour
 * que chaque module reste seul.
 */
export function fauteDeLigneNommee(l) {
  const n = l?.nommee;
  if (!n || typeof n !== 'object' || Array.isArray(n) || !texte(n.preuve)) return 'ligne nommée sans preuve';
  if (!texte(n.decision)) return 'ligne nommée sans décision';
  if (typeof n.date !== 'string' || !RE_DATE.test(n.date)) return 'ligne nommée sans date';
  if (n.jumeau_ecarte != null && (typeof n.jumeau_ecarte !== 'string' || !RE_CLUB.test(n.jumeau_ecarte) || n.jumeau_ecarte === l.team_id)) {
    return 'ligne nommée : jumeau écarté illisible';
  }
  return null;
}

/**
 * L'index d'une table (lignes { id365, team_id, nom_fotmob, preuve, nommee? }). Rend
 * { index: Map(id365 → { teamId, nomFotmob }), anomalies: [...], jumeauxEcartes: Set(teamId) }.
 * Les jumeaux écartés sont ceux que déclare une ligne nommée, même refusée : un refus de plus n'est jamais un club
 * mal reconnu.
 */
export function indexerClubs365(lignes) {
  const liste = Array.isArray(lignes) ? lignes : [];
  const anomalies = [];
  const jumeauxEcartes = new Set();
  for (const l of liste) {
    const j = l?.preuve === PREUVE_NOMMEE ? l?.nommee?.jumeau_ecarte : null;
    if (typeof j === 'string' && RE_CLUB.test(j)) jumeauxEcartes.add(j);
  }
  const lues = [];
  for (const l of liste) {
    const id365 = id365Normal(l?.id365);
    const club = typeof l?.team_id === 'string' && RE_CLUB.test(l.team_id) ? l.team_id : null;
    const qui = { id365: l?.id365 ?? null, team_id: l?.team_id ?? null };
    if (id365 == null || !club || !texte(l?.nom_fotmob)) { anomalies.push({ motif: 'ligne illisible', ...qui }); continue; }
    if (l.preuve === PREUVE_NOMMEE) {
      const faute = fauteDeLigneNommee(l);
      if (faute) { anomalies.push({ motif: faute, ...qui }); continue; }
    } else if (l.preuve !== PREUVE_VOTE_365) { anomalies.push({ motif: 'ligne sans preuve', ...qui }); continue; }
    if (jumeauxEcartes.has(club)) { anomalies.push({ motif: 'jumeau écarté par une ligne nommée', ...qui }); continue; }
    lues.push({ id365, club, nomFotmob: l.nom_fotmob });
  }
  const parId = new Map();
  const parClub = new Map();
  for (const x of lues) {
    if (!parId.has(x.id365)) parId.set(x.id365, []);
    parId.get(x.id365).push(x);
    if (!parClub.has(x.club)) parClub.set(x.club, []);
    parClub.get(x.club).push(x);
  }
  const ecartees = new Set();
  for (const [id365, xs] of parId) {
    if (xs.length > 1) { anomalies.push({ motif: 'identifiant 365Scores en double', id365, clubs: xs.map((x) => x.club) }); for (const x of xs) ecartees.add(x); }
  }
  for (const [club, xs] of parClub) {
    if (new Set(xs.map((x) => x.id365)).size > 1) {
      anomalies.push({ motif: 'club FotMob à plusieurs identifiants 365Scores', team_id: club, ids: xs.map((x) => x.id365) });
      for (const x of xs) ecartees.add(x);
    }
  }
  const index = new Map();
  for (const x of lues) if (!ecartees.has(x)) index.set(x.id365, Object.freeze({ teamId: x.club, nomFotmob: x.nomFotmob }));
  return { index, anomalies, jumeauxEcartes };
}

const { index: INDEX, anomalies: ANOMALIES, jumeauxEcartes: JUMEAUX } = indexerClubs365(LIGNES);

/** Les lignes écartées de la table chargée (vide si la table est saine). */
export const ANOMALIES_CLUBS_365 = Object.freeze(ANOMALIES);

/** Les clubs FotMob écartés comme jumeaux par une ligne nommée : jamais rendus (au 03/12 : fotmob-145007, LR Vicenza). */
export const JUMEAUX_ECARTES_365 = Object.freeze([...JUMEAUX].sort());

/**
 * Le club FotMob du club 365Scores : { teamId: « fotmob-… », nomFotmob }, ou null (non reconnu). Un objet neuf à chaque
 * appel.
 * @param {number|string} id365
 * @param {Map<number,{teamId:string,nomFotmob:string}>} [index] un index d'indexerClubs365 (pour les essais) ; la table
 *   chargée sinon.
 */
export function clubDe365(id365, index = INDEX) {
  const id = id365Normal(id365);
  const c = id == null ? undefined : index.get(id);
  return c ? { teamId: c.teamId, nomFotmob: c.nomFotmob } : null;
}

/** La table du vote de B, telle que chargée (toutes les lignes sauf les lignes nommées), pour les essais et la santé. */
export const TABLE_CLUBS_365 = Object.freeze(LIGNES.filter((l) => l?.preuve !== PREUVE_NOMMEE));

/** Les lignes nommées, hors vote, chacune avec sa preuve (pour les essais et la santé). */
export const LIGNES_NOMMEES_CLUBS_365 = Object.freeze(LIGNES.filter((l) => l?.preuve === PREUVE_NOMMEE));
