/**
 * heuresDuCoupDEnvoi365.js — la VRAIE heure du coup d'envoi des matchs du calendrier, pour l'analyse IA d'avant coup
 * d'envoi (core/ai/autoMatchAiTrigger.js, matchsAvecCoupDEnvoi). Réparation du 29/12/2026.
 * -----------------------------------------------------------------------
 * Le calendrier ne garde que le jour d'un match : l'adaptateur le date à midi UTC (seasonCalendarAdapter.js). L'analyse
 * d'avant coup d'envoi prenait l'heure dans la liste du jour FotMob, fermé aux programmes depuis le 01/12/2026
 * (interrupteur.js) : depuis le 05/12, plus aucune analyse « coup d'envoi » d'un match du calendrier. L'heure vient
 * maintenant de la liste du jour 365Scores que l'étape calendrier365 lit DÉJÀ à chaque passe (calendrier365.js,
 * lireLesJourneesProches365) : aucune requête de plus.
 *
 * En mémoire seulement : un serveur relancé repart à vide jusqu'à la fin de sa première passe. Pour chaque journée
 * lue sans faute : la clé (compétition, jour, domicile, extérieur) — le jour et les noms que l'étape envoie à la fusion
 * du calendrier : ceux qu'elle écrit pour une entrée nouvelle (une entrée gardée sous une autre graphie n'a pas d'heure,
 * le match est laissé comme avant) — donne l'instant du coup d'envoi. Une journée relue remplace la même journée ; une
 * journée en échec garde sa dernière lecture, mais une lecture de plus de 7 h (AGE_MAX_365 : deux passes) ne sert plus ;
 * une journée de plus d'un jour avant la passe est oubliée. Deux heures différentes pour la même clé (dans une journée ou
 * d'une journée à l'autre) : aucune heure, le match est laissé comme avant.
 * Module pur : aucun import, aucun réseau, aucun fichier, aucune base.
 * -----------------------------------------------------------------------
 */

const JOUR_MS = 86_400_000;

/** Une lecture plus vieille ne sert plus : une passe toutes les 3 h environ, donc deux passes et leur durée. */
const AGE_MAX_365 = 7 * 3_600_000;

/** Journée lue (la date demandée à 365Scores) → { lu : l'instant de la lecture (ms ; NaN si illisible), heures : Map(clé →
 * instant en ms ; NaN si deux heures différentes) }. */
const parJournee = new Map();

const cleDe = (league, date, home, away) => JSON.stringify([league ?? null, date, home, away]);

/**
 * Retient les heures des journées lues sans faute par une passe. `journees` : [{ date, heures: [{ league, date,
 * homeName, awayName, kickoff }] }] (kickoff en ms) ; `maintenant` (ms ou ISO) : les journées de plus d'un jour avant
 * sont oubliées (aucune si l'heure est illisible). C'est aussi l'instant de la lecture, gardé avec chaque journée (illisible :
 * ses heures ne servent jamais).
 */
export function retenirLesHeures365(journees, maintenant) {
  const t = new Date(maintenant ?? NaN).getTime();
  for (const j of Array.isArray(journees) ? journees : []) {
    if (typeof j?.date !== 'string') continue;
    const heures = new Map();
    for (const h of Array.isArray(j.heures) ? j.heures : []) {
      if (!Number.isFinite(h?.kickoff) || typeof h.date !== 'string' || !h.homeName || !h.awayName) continue;
      const cle = cleDe(h.league, h.date, h.homeName, h.awayName);
      heures.set(cle, heures.has(cle) && heures.get(cle) !== h.kickoff ? NaN : h.kickoff);
    }
    parJournee.set(j.date, { lu: t, heures });
  }
  if (!Number.isFinite(t)) return;
  const veille = new Date(t - JOUR_MS).toISOString().slice(0, 10);
  for (const d of [...parJournee.keys()]) if (d < veille) parJournee.delete(d);
}

/**
 * L'heure du coup d'envoi (ms) d'un match du calendrier — `m` comme le rend l'adaptateur : league, home, away,
 * commenceTime au jour du calendrier — ou null : inconnue, ambiguë, ou lue plus de AGE_MAX_365 avant `maintenant` (ms ou
 * ISO : l'instant de la question ; illisible : null).
 */
export function heureDuCoupDEnvoi365(m, maintenant = Date.now()) {
  const date = String(m?.commenceTime ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !m?.home || !m?.away) return null;
  const quand = new Date(maintenant ?? NaN).getTime();
  const cle = cleDe(m.league, date, m.home, m.away);
  let heure = null;
  for (const { lu, heures } of parJournee.values()) {
    if (!(quand - lu <= AGE_MAX_365)) continue; // lue il y a plus de 7 h, ou un instant illisible : ne sert plus
    if (!heures.has(cle)) continue;
    const t = heures.get(cle);
    if (!Number.isFinite(t) || (heure !== null && heure !== t)) return null;
    heure = t;
  }
  return heure;
}

/**
 * Le PROCHAIN coup d'envoi (ms) des journées retenues, pour la boucle du Direct (étape F, liveWatch.js) : le plus tôt des
 * coups d'envoi lus il y a moins de AGE_MAX_365 et pas plus de 30 minutes avant `maintenant` (ms ou ISO) — un match en
 * retard compte encore une demi-heure, comme dans la boucle ; null s'il n'y en a pas, ou si l'instant est illisible. Une
 * heure ambiguë (NaN) ne compte jamais. Aucun identifiant 365 ici : cette heure dit seulement QUAND relire la liste.
 */
export function prochainCoupDEnvoi365(maintenant = Date.now()) {
  const quand = new Date(maintenant ?? NaN).getTime();
  if (!Number.isFinite(quand)) return null;
  let prochain = null;
  for (const { lu, heures } of parJournee.values()) {
    if (!(quand - lu <= AGE_MAX_365)) continue; // même règle que heureDuCoupDEnvoi365
    for (const t of heures.values()) {
      if (Number.isFinite(t) && t >= quand - 30 * 60_000 && (prochain === null || t < prochain)) prochain = t;
    }
  }
  return prochain;
}

/** Les journées retenues (dates triées) : pour les essais et le relevé. */
export function journeesRetenues365() {
  return [...parJournee.keys()].sort();
}

/** Tout oublier : pour les essais. */
export function oublierLesHeures365() {
  parJournee.clear();
}
