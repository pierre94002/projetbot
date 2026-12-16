/**
 * Lot D-2b (14/12/2026), conception D v2 § 4.6 et additif v3 B20 — d'où vient le classement officiel montré, en une phrase,
 * et la pastille de pénalité. Règles PURES (ni Vue, ni réseau, ni navigateur) : StandingsTable.vue et ExpectedPointsTable.vue
 * les emploient ; server/test/classements365Ecran.test.mjs les essaie (T36, T84, T46b).
 *
 * Règle de séance (lancement D-2b, § 1) : l'écran ne dit jamais « FotMob » pour une table marquée 365Scores, ni la date du jour
 * pour une table qui n'a pas été relevée ce jour. La source et les dates viennent donc de la table MONTRÉE, telles que le
 * contrôleur les rend (standings.controller.js, provenanceDeLaTableMontree) ; sans source connue, la phrase n'en dit aucune.
 */

// Le signe moins de la pastille (« − », pas le tiret « - »), écrit par son code : les outils d'écriture changent parfois les
// codes \u en d'autres caractères (mémoire du projet, 23/10).
const MOINS = String.fromCharCode(0x2212);

// Le jour de Paris (JJ/MM/AAAA), quel que soit le fuseau de la machine qui affiche : D écrit vers 0 h 30 de Paris, encore la
// veille en temps universel.
const JOUR_DE_PARIS = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' });

/** Le jour de Paris d'un instant ISO (« 10/12/2026 »), ou null s'il n'y en a pas ou s'il est illisible. */
export function jourDeParisClassement(iso) {
  if (typeof iso !== 'string' || !iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? JOUR_DE_PARIS.format(new Date(t)) : null;
}

/** « (365Scores) » ou « (FotMob) » ; rien si la source n'est pas connue (jamais de parenthèses vides). */
function entreParentheses(sourceLabel) {
  return typeof sourceLabel === 'string' && sourceLabel.trim() ? ` (${sourceLabel.trim()})` : '';
}

/**
 * La phrase sous le classement.
 *  - Table calculée sur le magasin : la phrase d'avant le lot, telle quelle.
 *  - Table officielle : « Classement officiel (source) — saison S, relevé le J » ; puis
 *      · une table de FotMob que D a trouvée identique chez 365Scores : « , identique chez 365Scores le J' » ;
 *      · une autre table vérifiée un AUTRE jour que son relevé : « , vérifié le J' » (le même jour, rien de plus).
 *  - Source inconnue (provenance en erreur) : ni source, ni « FotMob » ; et sans date, pas de date.
 * @param {{ official?: boolean, sourceLabel?: string|null, seasonLabel?: string|null, fetchedAt?: string|null, verifiedAt?: string|null }} p
 * @returns {string}
 */
export function phraseDeProvenance({ official = false, sourceLabel = null, seasonLabel = null, fetchedAt = null, verifiedAt = null } = {}) {
  const saison = seasonLabel ? ` — saison ${seasonLabel}` : '';
  if (!official) return `Classement calculé sur les résultats du magasin${saison} — sans pénalités ni départages du règlement`;
  const releve = jourDeParisClassement(fetchedAt);
  const verifie = jourDeParisClassement(verifiedAt);
  let phrase = `Classement officiel${entreParentheses(sourceLabel)}${saison}`;
  if (releve) phrase += `, relevé le ${releve}`;
  if (verifie) {
    if (sourceLabel === 'FotMob') phrase += `, identique chez 365Scores le ${verifie}`;
    else if (verifie !== releve) phrase += `, vérifié le ${verifie}`;
  }
  return phrase;
}

/**
 * La pastille de pénalité : toujours « −N » (le vrai signe moins), que la pénalité soit rangée en négatif (365Scores, D) ou en
 * positif (FotMob, avant D) ; rien pour 0, null ou un texte illisible.
 * @param {number|string|null|undefined} deduction
 * @returns {string}
 */
export function texteDeduction(deduction) {
  const n = typeof deduction === 'number' || (typeof deduction === 'string' && deduction.trim()) ? Number(deduction) : Number.NaN;
  return Number.isFinite(n) && n !== 0 ? `${MOINS}${Math.abs(n)}` : '';
}

/** La note du rang réel (ExpectedPointsTable.vue) : la source de la table officielle montrée, ou aucune. */
export function noteDuRangOfficiel(sourceLabel = null) {
  return `Rang réel : celui du classement officiel${entreParentheses(sourceLabel)}.`;
}
