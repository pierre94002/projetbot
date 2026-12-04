/**
 * clubsEspn.js — QUEL CLUB FOTMOB EST CE CLUB ESPN ? (lot B-espn du branchement sur 365Scores, décision 76 ;
 * conception C-E1 § 4.3 et annexe G.5 ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * La porte ESPN (lot C-3) compare chaque résultat 365Scores au résultat ESPN du même match. Pour trouver ce match,
 * elle traduit l'identifiant ESPN de chaque club (`competitors[].team.id`) en club FotMob (« fotmob-8456 », R5).
 * Une erreur ici ferait contrôler un match par un autre : MIEUX VAUT UN CLUB NON RECONNU QU'UN CLUB MAL RECONNU.
 *
 * La table `clubsEspn-table.json` est écrite par `scripts/sources365/voter-identites-espn.mjs`, JAMAIS à la main :
 * le vote du lot B (identitesClubs.js, `voter` et `accepter`, seuils inchangés : candidate unique, au moins 3 voix,
 * au moins 90 %, un pour un, ± 1 jour, jumeaux du magasin refusés, tour 2 pour les seuls clubs inconnus, alias jamais
 * votants), sur les rencontres finies des tableaux ESPN « toutes compétitions ». L'identifiant ESPN d'une équipe est le
 * même dans toutes les compétitions (espnOdds.js:726-733) : la table est rangée par identifiant ESPN, sans la compétition.
 * Après les lignes votées, le script écrit les LIGNES NOMMÉES, hors vote (lot C-1, conception C-E1 annexe G.5 point 5),
 * lues dans `scripts/sources365/lignes-nommees-espn.json` : preuve « nommee », et dans leur bloc `nommee` la preuve
 * écrite, la décision et la date. Au 03/12, une seule : ESPN 120 (Vicenza) → fotmob-9877, décision de l'orchestrateur,
 * symétrique de la ligne nommée 365Scores 261 (clubs365.js) ; son jumeau au magasin, fotmob-145007, est écarté.
 *
 * Ce module :
 *  - rend « fotmob-… » pour un identifiant de la table, null sinon (jamais de nom, jamais d'apprentissage : la porte
 *    n'écrit aucune table d'identités, et `resolveur` d'espnOdds.js n'est jamais appelé) ;
 *  - rend null pour un identifiant mal formé (seul un entier positif, en nombre ou en chiffres, est lu) ;
 *  - écarte (null) les lignes d'une table qui violerait le un pour un (un identifiant ESPN à deux clubs, ou un club à
 *    deux identifiants) et les liste dans ANOMALIES_CLUBS_ESPN, pour la santé des sources ;
 *  - écarte et liste de même une ligne nommée sans preuve complète, et toute ligne qui rendrait un jumeau écarté par une
 *    ligne nommée ;
 *  - garde dans TABLE_CLUBS_ESPN les lignes du vote, et met les lignes nommées à part, dans LIGNES_NOMMEES_CLUBS_ESPN.
 *
 * Fonction pure : aucun réseau, aucune base. Seule la table est lue, une fois, au chargement du module.
 * -----------------------------------------------------------------------
 */
import fs from 'node:fs';

const LIGNES = JSON.parse(fs.readFileSync(new URL('./clubsEspn-table.json', import.meta.url), 'utf8'));

/** L'identifiant ESPN d'équipe en texte de chiffres (« 437 »), ou null s'il est mal formé. */
export function idEspnNormal(x) {
  if (typeof x === 'number') return Number.isSafeInteger(x) && x > 0 ? String(x) : null;
  if (typeof x !== 'string') return null;
  const t = x.trim();
  return /^[1-9]\d{0,14}$/.test(t) ? t : null;
}

const RE_CLUB = /^fotmob-[1-9]\d*$/;

/** La preuve d'une ligne nommée, hors vote (celle d'une ligne votée est « vote-espn », REGLE_VOTE_ESPN du script). */
export const PREUVE_NOMMEE = 'nommee';

const RE_DATE = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const texte = (x) => typeof x === 'string' && x.trim() !== '';

/**
 * Ce qui manque à une ligne nommée (hors vote) pour être crue, ou null si elle est complète. Son bloc `nommee` porte :
 * `preuve` (le texte de la preuve), `decision` (qui l'a décidée), `date` (AAAA-MM-JJ) et, s'il y en a un,
 * `jumeau_ecarte` (un club FotMob autre que celui de la ligne). Règle recopiée de clubs365.js (lot C-1), à l'identique,
 * pour que chaque module reste seul.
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
 * L'index d'une table (lignes { idEspn, team_id, … }). Rend { index: Map(idEspn → team_id), anomalies: [...],
 * jumeauxEcartes: Set(teamId) }.
 * Un identifiant ESPN à plusieurs clubs, ou un club à plusieurs identifiants : toutes les lignes en cause sont écartées.
 * Une ligne nommée (preuve « nommee ») sans preuve complète est écartée ; toute ligne qui rendrait un jumeau écarté par
 * une ligne nommée (même refusée : un refus de plus n'est jamais un club mal reconnu) aussi.
 */
export function indexerClubsEspn(lignes) {
  const parId = new Map();
  const parClub = new Map();
  const anomalies = [];
  const liste = Array.isArray(lignes) ? lignes : [];
  const jumeauxEcartes = new Set();
  for (const l of liste) {
    const j = l?.preuve === PREUVE_NOMMEE ? l?.nommee?.jumeau_ecarte : null;
    if (typeof j === 'string' && RE_CLUB.test(j)) jumeauxEcartes.add(j);
  }
  for (const l of liste) {
    const id = idEspnNormal(l?.idEspn);
    const club = typeof l?.team_id === 'string' && RE_CLUB.test(l.team_id) ? l.team_id : null;
    if (!id || !club) { anomalies.push({ motif: 'ligne illisible', idEspn: l?.idEspn ?? null, team_id: l?.team_id ?? null }); continue; }
    if (l.preuve === PREUVE_NOMMEE) {
      const faute = fauteDeLigneNommee(l);
      if (faute) { anomalies.push({ motif: faute, idEspn: id, team_id: club }); continue; }
    }
    if (jumeauxEcartes.has(club)) { anomalies.push({ motif: 'jumeau écarté par une ligne nommée', idEspn: id, team_id: club }); continue; }
    if (!parId.has(id)) parId.set(id, new Set());
    parId.get(id).add(club);
    if (!parClub.has(club)) parClub.set(club, new Set());
    parClub.get(club).add(id);
  }
  const ecartes = new Set();
  for (const [id, clubs] of parId) {
    if (clubs.size > 1) { anomalies.push({ motif: 'identifiant ESPN à plusieurs clubs', idEspn: id, clubs: [...clubs] }); ecartes.add(id); }
  }
  for (const [club, ids] of parClub) {
    if (ids.size > 1) { anomalies.push({ motif: 'club FotMob à plusieurs identifiants ESPN', team_id: club, ids: [...ids] }); for (const id of ids) ecartes.add(id); }
  }
  const index = new Map();
  for (const [id, clubs] of parId) if (!ecartes.has(id)) index.set(id, [...clubs][0]);
  return { index, anomalies, jumeauxEcartes };
}

const { index: INDEX, anomalies: ANOMALIES, jumeauxEcartes: JUMEAUX } = indexerClubsEspn(LIGNES);

/** Les lignes écartées de la table chargée (vide si la table est saine). */
export const ANOMALIES_CLUBS_ESPN = Object.freeze(ANOMALIES);

/** Les clubs FotMob écartés comme jumeaux par une ligne nommée : jamais rendus (au 03/12 : fotmob-145007, LR Vicenza). */
export const JUMEAUX_ECARTES_ESPN = Object.freeze([...JUMEAUX].sort());

/**
 * Le club FotMob (« fotmob-… ») de l'identifiant d'équipe ESPN, ou null (non reconnu).
 * @param {string|number} idEspn
 * @param {Map<string,string>} [index] un index d'indexerClubsEspn (pour les essais) ; la table chargée sinon.
 */
export function clubEspn(idEspn, index = INDEX) {
  const id = idEspnNormal(idEspn);
  return id ? (index.get(id) ?? null) : null;
}

/**
 * La table du vote, telle que chargée : toutes les lignes sauf les lignes nommées (pour les essais et la santé des
 * sources). Depuis le lot C-1, les lignes nommées sont à part, dans LIGNES_NOMMEES_CLUBS_ESPN.
 */
export const TABLE_CLUBS_ESPN = LIGNES.filter((l) => l?.preuve !== PREUVE_NOMMEE);

/** Les lignes nommées, hors vote, chacune avec sa preuve (lot C-1 ; pour les essais et la santé des sources). */
export const LIGNES_NOMMEES_CLUBS_ESPN = LIGNES.filter((l) => l?.preuve === PREUVE_NOMMEE);
