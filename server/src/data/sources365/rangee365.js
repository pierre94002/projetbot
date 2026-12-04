/**
 * LA RANGÉE E1 D'UN MATCH 365Scores (lot E1-b du branchement, 03/12/2026 ; conception C-E1 § 5.1 et § 5.2, annexe A.0).
 *
 * Une fonction PURE : depuis l'entrée de resultats-365.json (lot C-4), la fin S1 (finDeMatch365), la meta S2 (meta365)
 * et les identités du match (identiteDuMatch365, lot C-2), elle fabrique exactement la `rangee` qu'attend
 * ecrireRangees365 (matchStatsDb.js, lot E1-a) : les 19 colonnes, avec `meta`, `events` et `sources` en objets. Elle
 * ne lit rien, n'écrit rien, et LÈVE un TypeError sur toute pièce absente ou incohérente : aucun repli silencieux.
 * L'appelant (C-5) ne l'appelle qu'avec le verdict de la porte (R8) ; la garde de l'écrivain le revérifie.
 *
 *   match_key   la clé de repli de matchStatsDb.js (cleParLesNoms365 → resolveMatchKey), jamais recopiée ; noms FotMob ;
 *   match_id    `stats-${match_key}` (R5 : jamais l'identifiant 365Scores) ; fotmob_id NULL ;
 *   date        le jour UTC de startTime (jourUtc365, lot C-2) ; kickoff = startTime remis en ISO UTC (« …Z ») ;
 *   score       scoreFinal de S1 : après prolongation, SANS la séance des tirs au but ;
 *   events      les buts de S1 SEULEMENT après une prolongation (afterextra, afterpenalties) ; sinon NULL ;
 *   sources     l'adresse 365Scores du match (R6) ; source_ref « 365:<gameId> » ; controle = le verdict ;
 *   meta        rev365, kickoff, leagueKey, round, reason, noSheet, controle, source, et identite365 'calendrier' pour un
 *               club rapproché par le calendrier. JAMAIS `rev` (la marque FotMob), ni aucune clé laissée absente (A.0).
 *
 * Une correction de Pierre (`verdict: 'corrige'`, `correction: { score: [h, a], fin }`, corrections-365.json, D.2) prend
 * son score et sa fin ; les buts de S1 ne la suivent que si S1, sûre, dit exactement la même chose.
 */
import { cleParLesNoms365 } from '../db/matchStatsDb.js';
import { jourUtc365 } from './identiteDuMatch365.js';

export const REV365 = 1;
export const SOURCE_365 = '365scores';
/** Les verdicts qui font une rangée : ceux qui écrivent (R8), et `divergent` pour le seul contrôle après coup (§ 5.5.2). */
export const VERDICTS_RANGEE_365 = Object.freeze(['espn', 'non-controle', 'corrige', 'divergent']);
export const PROLONGATIONS_365 = Object.freeze(['afterextra', 'afterpenalties']);
/** Les fins qu'une rangée E1 porte : un match attribué, annulé, arrêté ou reporté n'est jamais écrit (§ 4.6, A.1). */
export const FINS_ECRITES_365 = Object.freeze([null, 'afterextra', 'afterpenalties']);
/** Les clés de `meta` écrites (§ 5.2), et celles laissées absentes (A.0, météo et avant-match compris). */
export const CLES_META_365 = Object.freeze(['rev365', 'kickoff', 'leagueKey', 'round', 'reason', 'noSheet', 'controle', 'source', 'identite365']);
export const CLES_META_ABSENTES_365 = Object.freeze(['rev', 'leagueId', 'parentLeagueId', 'coverage', 'awarded', 'stadium', 'city', 'referee', 'attendance', 'tickerLangs',
  'temperature', 'windSpeed', 'precipitation', 'weather', 'surface', 'lat', 'long']);

/** L'adresse 365Scores d'un match (la vraie provenance, R6). */
export const adresse365 = (gameId) => `https://webws.365scores.com/web/game/?gameId=${gameId}`;

const faute = (quoi) => new TypeError(`rangee365 : ${quoi}`);
const texte = (v) => typeof v === 'string' && v.trim() !== '';

/** Un score S1 { home, away } ou [h, a] → [h, a] d'entiers positifs ; lève sinon. */
function paire(score, quoi) {
  const [h, a] = Array.isArray(score) ? score : [score?.home, score?.away];
  if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0) throw faute(`${quoi} illisible (${JSON.stringify(score)})`);
  return [h, a];
}

/** Un club : l'identifiant FotMob et le nom FotMob écrit, depuis les identités (C-2), sinon l'entrée ; jamais deux avis. */
function club(cote, identites, entree) {
  const i = identites?.[cote] ?? null;
  const e = entree?.[cote] ?? null;
  const teamId = i?.teamId ?? e?.teamId ?? null;
  const nom = i?.nom ?? i?.nomFotmob ?? e?.nom ?? null;
  if (typeof teamId !== 'string' || !/^fotmob-\d+$/.test(teamId)) throw faute(`club ${cote} sans identifiant FotMob (« ${teamId} »)`);
  if (i?.teamId && e?.teamId && i.teamId !== e.teamId) throw faute(`club ${cote} : ${i.teamId} (identités) ≠ ${e.teamId} (entrée)`);
  if (!texte(nom)) throw faute(`club ${cote} sans nom FotMob`);
  return { teamId, nom, identite: i?.identite ?? null };
}

/**
 * La rangée E1 d'un match. Paramètres : `entree` (resultats-365.json : gameId, league, kickoff = startTime, date, home,
 * away, identite), `fin` (S1), `meta` (S2), `identites` (C-2 ; à défaut, celles de l'entrée), `verdict`, `correction`
 * (pour `corrige` seulement), `maintenant` (updated_at, ISO ou Date).
 */
export function rangee365({ entree, fin, meta, identites = null, verdict, correction = null, maintenant = new Date() } = {}) {
  if (!VERDICTS_RANGEE_365.includes(verdict)) throw faute(`verdict « ${verdict} » : seuls ${VERDICTS_RANGEE_365.join(', ')} font une rangée`);
  const gameId = Number(entree?.gameId);
  if (!Number.isInteger(gameId) || gameId <= 0) throw faute(`gameId « ${entree?.gameId} »`);
  const t = Date.parse(entree?.kickoff ?? '');
  if (!Number.isFinite(t)) throw faute(`startTime « ${entree?.kickoff} » illisible`);
  const date = jourUtc365(entree.kickoff);
  if (entree.date != null && entree.date !== date) throw faute(`jour ${entree.date} de l'entrée ≠ jour UTC ${date} de startTime`);
  if (!texte(entree.league)) throw faute('compétition du magasin absente');
  if (identites?.league != null && identites.league !== entree.league) throw faute(`compétition ${identites.league} (identités) ≠ ${entree.league} (entrée)`);
  if (identites && String(identites.gameId ?? gameId) !== String(gameId)) throw faute(`identités du match ${identites.gameId}, entrée ${gameId}`);
  const dom = club('home', identites, entree);
  const ext = club('away', identites, entree);
  if (dom.teamId === ext.teamId) throw faute(`le même club des deux côtés (${dom.teamId})`);
  if (!meta || meta.inconnu === 'competition' || !texte(meta.leagueKey)) throw faute('meta S2 sans leagueKey (compétition inconnue : rien ne s’écrit)');

  // La fin : celle de S1, sûre (R8), ou la correction de Pierre.
  const s1Sure = fin?.etat === 'fini' && fin?.coherent === true;
  if (verdict === 'corrige' && !correction) throw faute('« corrige » sans correction');
  if (verdict !== 'corrige' && correction) throw faute(`une correction avec le verdict « ${verdict} »`);
  if (!correction && !s1Sure) throw faute(`R8 : fin S1 « ${fin?.etat} », cohérente ${fin?.coherent} — rien ne s’écrit`);
  const [hg, ag] = paire(correction ? correction.score : fin.scoreFinal, correction ? 'score de la correction' : 'scoreFinal de S1');
  const reason = correction ? (correction.fin ?? null) : (fin.reason ?? null);
  if (!FINS_ECRITES_365.includes(reason)) throw faute(`fin « ${reason} » : jamais écrite dans une rangée E1`);
  const butsDeS1 = s1Sure && Array.isArray(fin.buts) && (fin.reason ?? null) === reason && String(paire(fin.scoreFinal, 'scoreFinal de S1')) === String([hg, ag]);
  const events = PROLONGATIONS_365.includes(reason) && butsDeS1 ? fin.buts.map((b) => ({ ...b })) : null;

  const updated = maintenant instanceof Date ? maintenant.toISOString() : maintenant;
  if (!texte(updated) || !Number.isFinite(Date.parse(updated))) throw faute(`maintenant « ${maintenant} »`);
  const calendrier = (identites?.identite ?? entree.identite) === 'calendrier' || dom.identite === 'calendrier' || ext.identite === 'calendrier';
  const match_key = cleParLesNoms365(date, dom.nom, ext.nom);
  return {
    match_key, match_id: `stats-${match_key}`, date, league: entree.league,
    home_name: dom.nom, away_name: ext.nom, home_id: dom.teamId, away_id: ext.teamId, fotmob_id: null,
    home_goals: hg, away_goals: ag, updated_at: updated, events, lineups: null,
    meta: {
      rev365: REV365, kickoff: new Date(t).toISOString(), leagueKey: meta.leagueKey, round: meta.round ?? null, reason,
      noSheet: true, controle: verdict, source: SOURCE_365, ...(calendrier ? { identite365: 'calendrier' } : {})
    },
    shotmap: null, sources: [adresse365(gameId)], source_ref: `365:${gameId}`, controle: verdict
  };
}
