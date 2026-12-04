/**
 * porteEspn.js — LA PORTE ESPN : un résultat 365Scores est-il écrit ? (lot C-3 du branchement 365Scores, conception
 * C-E1 § 4.2 à § 4.5, annexes D.1, D.6, D.9 et G.5 ; écrit le 03/12/2026).
 * -----------------------------------------------------------------------
 * Une erreur ici règle un vrai pari à tort, ou le bloque à tort : mieux vaut « en attente » qu'un faux « contrôlé ».
 *
 * Fonction PURE : aucun réseau, aucun fichier, aucune base, aucune horloge. Rien n'est appris : jamais `resolveur` ni
 * `apprendreAlias` d'espnOdds.js, aucune table d'identités écrite. Les objets reçus ne sont jamais modifiés.
 *
 *   porteEspn({ fin, identite, espn, entree, passe }) → la décision
 *
 * LES ENTRÉES
 *  - `fin` : la fin S1 de la feuille lue dans cette passe (finDeMatch365) ; null pour une recomparaison sans feuille
 *    (l'entrée `entree.fin` sert alors). Le score est { home, away } (S1) ou [h, a] (D.1).
 *  - `identite` : { league, kickoff (ISO du coup d'envoi 365Scores), jour? (jour UTC, recoupé), home: { teamId,
 *    nomFotmob | nom }, away: { … }, meta: { leagueKey, round } (meta365, pour P2), verdict? }. Une identité de C-2
 *    refusée (`verdict: 'refuse'`) passe telle quelle.
 *  - `espn` : ce que rend lectureEspn.pourLaPorte : { jourNY, etat, evenements, voisins?, peutEtreCoupee? } ; null = pas
 *    lu. `peutEtreCoupee` : la liste de la compétition a 100 événements ou plus ; un match absent y est « non lu ».
 *  - `entree` : l'entrée de resultats-365.json (D.1), ou null. Lus : `verdict`, `motif`, `fin`, `ecrit` (une date
 *    d'écriture = déjà écrite), `lectures365`, `espn.passesSansConfirmation`, `espn.passesNonFinie`, `dernierePasse`.
 *  - `passe` : l'identifiant de la passe (son heure de début). Une passe déjà comptée pour l'entrée (`dernierePasse`) ne
 *    l'est pas deux fois.
 *
 * LA DÉCISION
 *   { verdict, motif, regle, action ('ecrire' | 'confirmer' | 'aucune'), controle ('espn' | 'non-controle' | null),
 *     alerte (null | { sorte, due, condition }), observation, appariement, espn: { jourNY, slug, etat, evenement },
 *     compte: { sansConfirmation, nonFinie, lecture365 }, apres: { passesSansConfirmation, passesNonFinie, lectures365 },
 *     dernierePasse, versions, calendrier, remarque, raison }
 *   `remarque`, comptée à part dans le résumé : 'liste-espn-peut-etre-coupee' (match absent d'une liste ESPN peut-être
 *   coupée : « non lu », pas compté) ; 'autre-adversaire-chez-espn' (notre club contre un autre club connu d'ESPN, le
 *   même jour : « ambigu ») ; sinon null.
 *   `action: 'ecrire'` (les trois écritures) n'est rendu QUE pour `espn` ou `non-controle` d'une entrée pas encore
 *   écrite ; `confirmer` : une entrée écrite « non contrôlé » que ESPN confirme (controle → espn, le score ne change
 *   pas). Motifs, verdicts et sortes d'alerte : le tableau D.9, à la lettre. Le délai d'une alerte (colonne « Délai »)
 *   est appliqué ICI : `alerte.due` dit si elle doit paraître maintenant.
 *
 * L'ORDRE
 *  0. Un geste de Pierre (`corrige`, `ecarte`) n'est jamais repris ; une identité refusée passe telle quelle.
 *  1. Le tri par S1 (§ 4.2) : fin « fini » incohérente → en attente, `incoherent` ; attribué → en attente ; annulé ou
 *     arrêté → refusé ; reporté → rien (calendrier « postponed ») ; transitoire → « à lire », puis `statut-inconnu`
 *     à la 8e lecture.
 *  2. P1 : compétition sans contrôle ESPN : fin normale → `non-controle` ; après 90 min → en attente.
 *  3. L'appariement (G.5) : même compétition (qualifications comprises), mêmes clubs à la même place (clubsEspn.js,
 *     ligne nommée de Vicenza comprise), même jour de New York ; la règle à un club ; « ambigu » (notre club contre un
 *     autre club connu d'ESPN compris) ; le sens inverse ; absent d'une liste peut-être coupée → « non lu ».
 *  4. P2 (une fin après 90 min n'est écrite qu'avec `espn` ; motif : une coupe nationale → `au-dela-90-non-controle`,
 *     sinon countsForTable), P3 (2 passes sans ESPN), P4 (ESPN pas finie), P4b (fin
 *     ESPN non reconnue), P5 (autre score ou autre fin), P6 (même score, même fin → `espn`).
 *  5. Une entrée déjà écrite est recomparée : ESPN confirme → `espn` ; contredit, ou pas finie → `divergent` ; muet →
 *     rien ne change. Le score n'est jamais changé.
 * Le score comparé est celui de la fin du jeu, après prolongation, SANS la séance, des deux côtés. Les tirs au but ne
 * sont JAMAIS comparés.
 * -----------------------------------------------------------------------
 */

import { clubEspn, TABLE_CLUBS_ESPN, LIGNES_NOMMEES_CLUBS_ESPN } from './clubsEspn.js';
import { competitionDuMagasin, competitionDeLigueEspn } from './competitions365.js';
import { teamNamesLikelyMatch } from '../../utils/teamNameMatch.js';
import { countsForTable } from '../db/matchStatsRead.js';

/** P3 : passes sans confirmation avant `non-controle` (fin normale) ou le motif de P2 (après 90 min). */
export const PASSES_SANS_CONFIRMATION_MAX = 2;
/** P4 : passes « ESPN pas finie » avant l'alerte durable (12 h). */
export const PASSES_NON_FINIE_MAX = 4;
/** Statut inconnu : lectures de la feuille 365Scores avant l'alerte (24 h). */
export const LECTURES_365_MAX = 8;

/**
 * Les coupes nationales des 72 compétitions de competitions365.js, par `league` (décision de l'orchestrateur du 03/12,
 * question 1 du lot C-3). En P2, une coupe nationale reçoit toujours `au-dela-90-non-controle`, quel que soit son tour :
 * meta365 numérote certains tours (KNVB « 1 », Copa del Rey « 1 »), que countsForTable prend pour des journées. Les
 * compétitions continentales n'y sont pas : countsForTable décide pour elles, comme pour les championnats.
 */
export const COUPES_NATIONALES = Object.freeze([
  'EFL Cup',
  'FA Cup - England',
  'Copa del Rey - Spain',
  'DFB Pokal - Germany',
  'Coppa Italia - Italy',
  'Coupe de France',
  'Taça de Portugal',
  'Taça da Liga - Portugal',
  'KNVB Cup - Netherlands',
  'Türkiye Kupası',
  'Copa do Brasil',
  'Copa Argentina',
  'US Open Cup',
  'Copa Chile',
  'Canadian Championship',
  'Coupe de Grèce',
  'Coupe de Belgique',
  'Coupe de Chine'
]);
const EST_COUPE_NATIONALE = new Set(COUPES_NATIONALES);

/** La fin ESPN reconnue, statut par statut (G.5), avec `type.completed === true`. Tout autre statut terminé : non reconnue. */
export const FINS_ESPN = Object.freeze({ STATUS_FULL_TIME: null, STATUS_FINAL_AET: 'afterextra', STATUS_FINAL_PEN: 'afterpenalties' });

/** La sorte d'alerte de chaque motif de la porte (D.9, colonne 3) ; null : aucune alerte. */
export const SORTES_D_ALERTE = Object.freeze({
  'attente-espn': null,
  incoherent: 'incoherent',
  'prolongation-en-championnat': 'prolongation-en-championnat',
  'au-dela-90-sans-espn': 'au-dela-90-sans-espn',
  'au-dela-90-non-controle': 'au-dela-90-sans-espn',
  'statut-inconnu': 'statut-inconnu',
  attribue: 'attribue',
  annule: 'annule',
  abandonne: 'abandonne',
  'espn-non-finie': 'espn-non-finie',
  'fin-espn-non-reconnue': 'fin-espn-non-reconnue',
  'score-different': 'divergent',
  'fin-differente': 'divergent',
  'sens-inverse': 'sens-inverse',
  'hors-perimetre': 'hors-perimetre',
  'competition-inconnue': 'competition-inconnue'
});
/** Les alertes qui ne paraissent que si un pari ou un pronostic vise le match (D.9) : l'appelant le sait, pas la porte. */
const SI_PARI = new Set(['annule', 'abandonne', 'hors-perimetre']);
const GESTES_DE_PIERRE = new Set(['corrige', 'ecarte']);
const REASONS_FINIES = new Set([null, 'afterextra', 'afterpenalties']);
const ETATS_ESPN = new Set(['lu', 'erreur', 'ferme', 'budget', 'non-lu', 'sans-controle']);
const RE_CLUB = /^fotmob-[1-9]\d*$/;
const JOUR_MS = 86_400_000;

/** Le club FotMob → son identifiant ESPN, pour les SEULES lignes que clubsEspn.js rend (votées et nommées). */
const ID_ESPN_DU_CLUB = new Map(
  [...TABLE_CLUBS_ESPN, ...LIGNES_NOMMEES_CLUBS_ESPN].filter((l) => l?.team_id && clubEspn(l.idEspn) === l.team_id).map((l) => [l.team_id, String(l.idEspn)])
);

// ---------------------------------------------------------------------------
// Petites aides pures
// ---------------------------------------------------------------------------

const FORMAT_NEW_YORK = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Le jour de New York d'un instant : recopié de jourEspn (espnOdds.js:615-620) pour garder la porte seule. */
export function jourNewYork(instant) {
  const t = typeof instant === 'number' ? instant : Date.parse(instant);
  if (!Number.isFinite(t)) return null;
  const parts = Object.fromEntries(FORMAT_NEW_YORK.formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
const decaler = (jour, n) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);

const entierPositif = (x) => (Number.isInteger(x) && x >= 0 ? x : null);
/** Un score { home, away } (S1) ou [h, a] (D.1) → [h, a] ; sinon null. */
export function scoreDe(x) {
  if (Array.isArray(x) && x.length === 2) {
    const [h, a] = x.map(entierPositif);
    return h === null || a === null ? null : [h, a];
  }
  if (x && typeof x === 'object') {
    const h = entierPositif(x.home);
    const a = entierPositif(x.away);
    return h === null || a === null ? null : [h, a];
  }
  return null;
}
const memeScore = (a, b) => Boolean(a && b) && a[0] === b[0] && a[1] === b[1];
const nombre = (x) => (Number.isInteger(x) && x >= 0 ? x : 0);

/**
 * La fin ESPN d'un événement lu (lireEvenementEspn) : { finie, lisible, reason, score, statut }. `completed` faux :
 * pas finie (cas 2). Terminée mais hors des trois statuts reconnus, ou sans score : non reconnue.
 */
export function finEspn(ev) {
  const statut = ev?.statut ?? null;
  if (ev?.termine !== true) return { finie: false, lisible: true, reason: null, score: null, statut };
  if (!Object.hasOwn(FINS_ESPN, String(statut))) return { finie: true, lisible: false, reason: null, score: null, statut };
  const score = scoreDe([ev?.dom?.score, ev?.ext?.score]);
  if (!score) return { finie: true, lisible: false, reason: null, score: null, statut };
  return { finie: true, lisible: true, reason: FINS_ESPN[statut], score, statut };
}

const MOTS_DE_FIN = { null: 'fin normale', afterextra: 'prolongation', afterpenalties: 'tirs au but' };
/** Les deux versions d'un désaccord, en mots (§ 4.4) : « 365Scores 2-0 (prolongation) ; ESPN 1-0 (fin normale) ». */
export function texteDesVersions(versions) {
  const une = (nom, v) => `${nom} ${v?.score ? `${v.score[0]}-${v.score[1]}` : '?'} (${MOTS_DE_FIN[String(v?.fin ?? null)] ?? v?.statut ?? 'fin inconnue'})`;
  return `${une('365Scores', versions?.s365)} ; ${une('ESPN', versions?.espn)}`;
}

// ---------------------------------------------------------------------------
// L'appariement (G.5)
// ---------------------------------------------------------------------------

/**
 * Cherche LE match dans les événements lus. `identite` : { league, home: { teamId, nom }, away: { teamId, nom } } ;
 * `jours` : les jours de New York permis (le jour du coup d'envoi, ou J−1..J+1 en recomparaison) ; `deuxClubsSeulement`
 * (recomparaison : les deux clubs par identifiant). Rend { resultat: 'trouve' | 'absent' | 'ambigu' | 'sens-inverse',
 * evenement, regle ('deux-clubs' | 'un-club' | null), candidats, examines }.
 *
 *  - même compétition : la ligue ESPN de l'événement (uid « ~l: », qualifications comprises) est celle du match ;
 *  - même jour de New York : celui du coup d'envoi ESPN ;
 *  - deux clubs : les deux traduits par clubsEspn.js, chacun à sa place ;
 *  - un club : l'autre club ESPN n'est pas traduit, l'autre club FotMob n'a AUCUN identifiant ESPN dans la table (sinon
 *    ESPN dit un autre adversaire : Oxford City n'est pas Oxford United), et son nom ressemble (teamNamesLikelyMatch) ;
 *  - un club ne joue qu'une fois par jour : notre club deux fois à sa place ce jour-là, ou deux candidats → « ambigu » ;
 *  - les clubs à la place inverse → « sens-inverse » (s'il n'y a aucun candidat à l'endroit) ;
 *  - sinon, notre club contre un AUTRE club connu d'ESPN (traduit par clubsEspn.js) ce jour-là → « ambigu »,
 *    `autreAdversaire: true` (décision de l'orchestrateur du 03/12, question 4) ; un adversaire inconnu d'ESPN → absent.
 */
export function apparierEspn({ identite, jours, evenements, deuxClubsSeulement = false }) {
  const permis = new Set(jours);
  const h = identite.home.teamId;
  const a = identite.away.teamId;
  const nomH = identite.home.nom;
  const nomA = identite.away.nom;
  const examines = (Array.isArray(evenements) ? evenements : [])
    .filter((ev) => ev && competitionDeLigueEspn(ev.ligueId)?.league === identite.league) // [G.5 COMPETITION]
    .filter((ev) => permis.has(jourNewYork(ev.kickoff))) // [G.5 JOUR]
    .map((ev) => ({ ev, jour: jourNewYork(ev.kickoff), d: clubEspn(ev.dom?.id), x: clubEspn(ev.ext?.id) }));
  const sansIdEspn = (teamId) => !ID_ESPN_DU_CLUB.has(teamId);
  const ressemble = (nomEspn, nomFotmob) => Boolean(nomFotmob) && teamNamesLikelyMatch(nomEspn, nomFotmob);
  const unClub = (t, dom, ext, nomDom, nomExt) =>
    !deuxClubsSeulement && ((t.d === dom && t.x === null && sansIdEspn(ext) && ressemble(t.ev.ext?.nom, nomExt)) || (t.x === ext && t.d === null && sansIdEspn(dom) && ressemble(t.ev.dom?.nom, nomDom)));

  const aLEndroit = examines.filter((t) => (t.d === h && t.x === a) || unClub(t, h, a, nomH, nomA));
  const aLEnvers = examines.filter((t) => (t.d === a && t.x === h) || unClub(t, a, h, nomA, nomH));
  // Un club ne joue qu'une fois par jour : l'un de nos clubs vu deux fois le même jour de New York rend tout douteux.
  const vus = new Map();
  for (const t of examines) for (const club of [t.d, t.x]) if (club === h || club === a) vus.set(`${t.jour}|${club}`, (vus.get(`${t.jour}|${club}`) ?? 0) + 1);
  const doublon = [...vus.values()].some((n) => n > 1);
  const rendu = (resultat, t = null, candidats = aLEndroit.length + aLEnvers.length, autreAdversaire = false) => ({
    resultat,
    evenement: t ? t.ev : null,
    regle: t ? (t.d !== null && t.x !== null ? 'deux-clubs' : 'un-club') : null,
    candidats,
    examines: examines.length,
    autreAdversaire
  });
  if (aLEndroit.length === 1 && aLEnvers.length === 0 && !doublon) return rendu('trouve', aLEndroit[0]);
  if (aLEndroit.length > 0 || doublon) return rendu('ambigu');
  if (aLEnvers.length === 1) return rendu('sens-inverse', aLEnvers[0]); // [G.5 SENS INVERSE]
  if (aLEnvers.length > 1) return rendu('ambigu');
  // ESPN donne à l'un de nos clubs un autre adversaire, connu d'ESPN : ce n'est pas « absent ».
  const nos = new Set([h, a]);
  const autreAdversaire = examines.some((t) => (nos.has(t.d) && t.x !== null && !nos.has(t.x)) || (nos.has(t.x) && t.d !== null && !nos.has(t.d)));
  if (autreAdversaire) return rendu('ambigu', null, 0, true); // [AUTRE ADVERSAIRE]
  return rendu('absent', null, 0);
}

// ---------------------------------------------------------------------------
// Les entrées, lues sans repli silencieux
// ---------------------------------------------------------------------------

function lireIdentite(identite, entree) {
  if (!identite || typeof identite !== 'object') throw new TypeError('porteEspn : identité manquante');
  const league = identite.league ?? entree?.league ?? null;
  const competition = competitionDuMagasin(league);
  if (!competition) throw new TypeError(`porteEspn : compétition inconnue (${String(league)})`);
  const kickoff = identite.kickoff ?? entree?.kickoff ?? null;
  const t = Date.parse(kickoff ?? '');
  if (!Number.isFinite(t)) throw new TypeError(`porteEspn : coup d'envoi illisible (${String(kickoff)})`);
  const jourUtc = new Date(t).toISOString().slice(0, 10);
  if (identite.jour && identite.jour !== jourUtc) throw new TypeError(`porteEspn : jour UTC ${identite.jour} ≠ coup d'envoi ${kickoff}`);
  const club = (c, cote) => {
    if (!RE_CLUB.test(String(c?.teamId ?? ''))) throw new TypeError(`porteEspn : club ${cote} sans identifiant FotMob`);
    return { teamId: c.teamId, nom: c.nomFotmob ?? c.nom ?? null };
  };
  const home = club(identite.home, 'domicile');
  const away = club(identite.away, 'extérieur');
  if (home.teamId === away.teamId) throw new TypeError('porteEspn : le même club des deux côtés');
  return { league, competition, kickoff, jourNY: jourNewYork(t), home, away, meta: identite.meta ?? null };
}

function lireFin(fin) {
  if (!fin || typeof fin !== 'object') return null;
  return { etat: String(fin.etat ?? ''), reason: fin.reason ?? null, score: scoreDe(fin.scoreFinal), coherent: fin.coherent === true };
}

/** Le tri par S1 (§ 4.2). Rend 'porte' (passer à P1-P6), ou la classe du verdict. */
export function triParS1(fin) {
  const f = lireFin(fin);
  if (!f) return 'transitoire';
  if (f.etat === 'fini') {
    if (f.coherent !== true || !f.score || !REASONS_FINIES.has(f.reason)) return 'incoherent'; // [S1 COHERENT]
    return 'porte';
  }
  if (f.etat === 'attribue' || f.etat === 'annule' || f.etat === 'abandonne' || f.etat === 'reporte') return f.etat;
  return 'transitoire';
}

/** L'entrée a-t-elle déjà été écrite (une date d'écriture : magasin, résultats ou calendrier) ? */
export function dejaEcrite(entree) {
  const e = entree?.ecrit;
  return Boolean(e && typeof e === 'object' && (e.magasinLe || e.resultatsLe || e.calendrierLe));
}

// ---------------------------------------------------------------------------
// La porte
// ---------------------------------------------------------------------------

/** La décision d'une passe (forme en tête du module). */
export function porteEspn({ fin = null, identite, espn = null, entree = null, passe } = {}) {
  if (typeof passe !== 'string' || passe.trim() === '') throw new TypeError('porteEspn : identifiant de passe manquant');
  const precedentes = {
    passesSansConfirmation: nombre(entree?.espn?.passesSansConfirmation),
    passesNonFinie: nombre(entree?.espn?.passesNonFinie),
    lectures365: nombre(entree?.lectures365)
  };
  const dejaComptee = entree?.dernierePasse === passe;
  const ecrite = dejaEcrite(entree);
  const base = {
    verdict: null,
    motif: null,
    regle: null,
    action: 'aucune',
    controle: null,
    alerte: null,
    observation: null,
    appariement: null,
    espn: null,
    compte: { sansConfirmation: 0, nonFinie: 0, lecture365: 0 },
    apres: { ...precedentes },
    dernierePasse: dejaComptee ? passe : entree?.dernierePasse ?? null,
    versions: null,
    calendrier: null,
    remarque: null,
    raison: null
  };
  const decider = (verdict, motif, regle, raison, extra = {}) => {
    const sorte = motif ? SORTES_D_ALERTE[motif] ?? null : null;
    const alerte = sorte ? { sorte, due: extra.due ?? true, condition: SI_PARI.has(motif) ? 'pari-ou-pronostic' : null } : null;
    const { due: _due, ...reste } = extra;
    return { ...base, verdict, motif, regle, raison, alerte, ...reste };
  };
  /** Compte la passe (une seule fois par entrée et par passe). */
  const compter = (cle, champ) => {
    if (dejaComptee) return;
    base.compte[cle] = 1;
    base.apres[champ] = precedentes[champ] + 1;
    base.dernierePasse = passe;
  };

  // 0. Les gestes de Pierre ne sont jamais repris ; une identité refusée passe telle quelle.
  if (GESTES_DE_PIERRE.has(entree?.verdict)) {
    return { ...base, verdict: entree.verdict, motif: entree.motif ?? null, regle: 'pierre', controle: entree.verdict === 'corrige' ? 'corrige' : null, raison: 'geste de Pierre : la porte ne le reprend jamais' };
  }
  if (identite?.verdict === 'refuse') return decider('refuse', identite.motif ?? 'hors-perimetre', 'identite', identite.raison ?? 'identité refusée (C-2)');

  const id = lireIdentite(identite, entree);
  const sourceFin = fin ?? entree?.fin ?? null;
  const f = lireFin(sourceFin);
  if (!f) throw new TypeError('porteEspn : aucune fin S1 (ni lue dans la passe, ni gardée dans l’entrée)');

  // 1. Le tri par S1 (§ 4.2).
  const tri = triParS1(sourceFin);
  if (tri === 'incoherent') return decider('en-attente', 'incoherent', 'S1', 'fin incohérente chez 365Scores : rien n’est écrit');
  if (tri === 'attribue') return decider('en-attente', 'attribue', 'S1', 'match attribué sur tapis vert (§ 4.6)');
  if (tri === 'annule') return decider('refuse', 'annule', 'S1', 'match annulé chez 365Scores');
  if (tri === 'abandonne') return decider('refuse', 'abandonne', 'S1', 'match arrêté chez 365Scores');
  if (tri === 'reporte') return { ...base, regle: 'S1', calendrier: 'postponed', raison: 'match reporté : pas un résultat, le calendrier le note « postponed » (§ 3.4)' };
  if (tri === 'transitoire') {
    if (fin) compter('lecture365', 'lectures365');
    if (base.apres.lectures365 >= LECTURES_365_MAX) return decider('en-attente', 'statut-inconnu', 'S1', `statut inconnu après ${base.apres.lectures365} lectures`);
    return decider('a-lire', null, 'S1', `fin pas encore claire (« ${f.etat} ») : relue à la passe suivante`);
  }

  const apres90 = f.reason !== null;
  const versions = (fe) => ({ s365: { score: f.score, fin: f.reason }, espn: { score: fe.score, fin: fe.reason, statut: fe.statut } });

  // 2. P1 : compétition sans contrôle ESPN.
  if (!id.competition.controleEspn) {
    if (ecrite) return { ...base, verdict: entree.verdict, motif: entree.motif ?? null, regle: 'P1', observation: 'sans-controle', raison: 'compétition sans contrôle ESPN : déjà écrite, rien à recomparer' };
    if (!apres90) return { ...decider('non-controle', null, 'P1', 'compétition sans contrôle ESPN, fin normale'), action: 'ecrire', controle: 'non-controle', observation: 'sans-controle' };
    return { ...decider('en-attente', 'au-dela-90-sans-espn', 'P1', 'prolongation ou tirs au but dans une compétition hors ESPN'), observation: 'sans-controle' };
  }

  // 3. L'appariement.
  if (espn !== null && (typeof espn !== 'object' || !ETATS_ESPN.has(espn.etat))) throw new TypeError(`porteEspn : lecture ESPN mal formée (état ${String(espn?.etat)})`);
  const etatEspn = espn?.etat ?? 'non-lu';
  const jours = ecrite ? [decaler(id.jourNY, -1), id.jourNY, decaler(id.jourNY, 1)] : [id.jourNY];
  const voisins = ecrite ? (Array.isArray(espn?.voisins) ? espn.voisins : []).filter((v) => v?.etat === 'lu').flatMap((v) => (Array.isArray(v.evenements) ? v.evenements : [])) : [];
  const app =
    etatEspn === 'lu' || (!ecrite && Array.isArray(espn?.evenements) && espn.evenements.length > 0)
      ? apparierEspn({ identite: id, jours, evenements: [...(Array.isArray(espn?.evenements) ? espn.evenements : []), ...voisins], deuxClubsSeulement: ecrite })
      : { resultat: 'absent', evenement: null, regle: null, candidats: 0, examines: 0, autreAdversaire: false };
  // Une liste ESPN peut-être coupée (100 événements ou plus, lectureEspn) ne prouve pas l'absence : « non lu ».
  const listeCoupee = etatEspn === 'lu' && espn?.peutEtreCoupee === true && app.resultat === 'absent';
  let observation;
  if (app.resultat === 'trouve') observation = 'trouvee';
  else if (app.resultat === 'sens-inverse') observation = 'sens-inverse';
  else if (app.resultat === 'ambigu') observation = 'ambigu';
  else if (listeCoupee) observation = 'non-lu'; // [LISTE COUPEE]
  else if (etatEspn === 'lu') observation = 'absente';
  else if (etatEspn === 'erreur' || etatEspn === 'ferme') observation = 'erreur';
  else observation = 'non-lu';
  const ev = app.evenement;
  const fe = ev ? finEspn(ev) : null;
  base.observation = observation;
  base.appariement = { resultat: app.resultat, regle: app.regle, candidats: app.candidats, examines: app.examines, evenementId: ev ? ev.id : null, autreAdversaire: app.autreAdversaire === true };
  base.remarque = app.autreAdversaire === true ? 'autre-adversaire-chez-espn' : listeCoupee ? 'liste-espn-peut-etre-coupee' : null;
  base.espn = {
    jourNY: id.jourNY,
    slug: id.competition.slugEspn,
    etat: etatEspn,
    evenement: ev ? { id: ev.id, statut: ev.statut ?? null, termine: ev.termine === true, score: scoreDe([ev.dom?.score, ev.ext?.score]) } : null
  };

  // 5. Déjà écrite : la recomparaison (§ 4.4). Le score n'est jamais changé ; rien n'est compté.
  if (ecrite) {
    const inchange = (raison) => ({ ...base, verdict: entree.verdict ?? null, motif: entree.motif ?? null, regle: 'recomparaison', raison });
    if (etatEspn !== 'lu') return inchange('recomparaison : le jour de New York n’est pas lu dans cette passe');
    if (observation === 'sens-inverse') return decider('divergent', 'sens-inverse', 'recomparaison', 'ESPN a les deux clubs en sens inverse', { versions: versions(fe) });
    if (observation !== 'trouvee') return inchange(observation === 'ambigu' ? 'recomparaison : appariement ambigu, rien ne change' : 'recomparaison : ESPN n’a pas la rencontre, rien ne change');
    if (!fe.finie) return decider('divergent', 'espn-non-finie', 'recomparaison', 'ESPN ne donne plus le match fini', { versions: versions(fe) });
    if (!fe.lisible) return decider('divergent', 'fin-espn-non-reconnue', 'recomparaison', `fin ESPN non reconnue (${fe.statut})`, { versions: versions(fe) });
    if (fe.reason !== f.reason) return decider('divergent', 'fin-differente', 'recomparaison', 'ESPN contredit la fin', { versions: versions(fe) });
    if (!memeScore(fe.score, f.score)) return decider('divergent', 'score-different', 'recomparaison', 'ESPN contredit le score', { versions: versions(fe) });
    return { ...decider('espn', null, 'recomparaison', 'ESPN confirme le résultat écrit'), action: entree.verdict === 'espn' ? 'aucune' : 'confirmer', controle: 'espn' };
  }

  // 4. Pas encore écrite : P2 à P6.
  if (observation === 'absente' || observation === 'ambigu' || observation === 'erreur') compter('sansConfirmation', 'passesSansConfirmation');
  if (observation === 'trouvee' && !fe.finie) compter('nonFinie', 'passesNonFinie');
  const n = base.apres.passesSansConfirmation;

  // P2 : le motif d'une fin après 90 min sans `espn` (championnat ou coupe, countsForTable).
  const motifP2 = () => {
    if (!id.meta || typeof id.meta !== 'object') throw new TypeError('porteEspn : meta (meta365) manquante pour P2');
    if (EST_COUPE_NATIONALE.has(id.league)) return 'au-dela-90-non-controle'; // [COUPE NATIONALE]
    return countsForTable(id.meta) ? 'prolongation-en-championnat' : 'au-dela-90-non-controle';
  };

  // P3 : ESPN n'a pas la rencontre, n'a pas répondu, ou l'appariement est ambigu.
  if (observation === 'absente' || observation === 'ambigu' || observation === 'erreur' || observation === 'non-lu') {
    const pourquoi = listeCoupee
      ? 'liste ESPN de la compétition peut-être coupée (100 événements ou plus), rencontre absente : passe non comptée'
      : app.autreAdversaire === true
        ? 'ESPN donne un autre adversaire, connu d’ESPN, à l’un de nos clubs ce jour-là'
        : { absente: 'ESPN lu, rencontre absente', ambigu: 'appariement ambigu', erreur: 'ESPN en erreur ou refus', 'non-lu': 'ESPN pas lu (budget ou mémoire) : passe non comptée' }[observation];
    if (apres90) return decider('en-attente', motifP2(), 'P2', `${pourquoi} ; une fin après 90 min n’est écrite qu’avec ESPN (${n} passe(s) sans confirmation)`, { due: n >= PASSES_SANS_CONFIRMATION_MAX }); // [P2]
    if (n >= PASSES_SANS_CONFIRMATION_MAX) return { ...decider('non-controle', null, 'P3', `${pourquoi} ; ${n} passes sans confirmation : non contrôlé`), action: 'ecrire', controle: 'non-controle' };
    return decider('en-attente', 'attente-espn', 'P3', `${pourquoi} (${n} passe(s) sans confirmation sur ${PASSES_SANS_CONFIRMATION_MAX})`);
  }
  // P5 : les clubs en sens inverse.
  if (observation === 'sens-inverse') return decider('divergent', 'sens-inverse', 'P5', 'ESPN a les deux clubs en sens inverse', { versions: versions(fe) });
  // P4 : ESPN l'a, mais pas finie. P4b : fin ESPN non reconnue.
  if (!fe.finie) return decider('en-attente', 'espn-non-finie', 'P4', `ESPN donne le match non terminé (${fe.statut ?? '?'})`, { due: base.apres.passesNonFinie >= PASSES_NON_FINIE_MAX });
  if (!fe.lisible) return decider('en-attente', 'fin-espn-non-reconnue', 'P4b', `fin ESPN non reconnue (${fe.statut ?? '?'})`);
  // P5 : autre type de fin, ou autre score (fin du jeu, après prolongation, sans la séance).
  if (fe.reason !== f.reason) return decider('divergent', 'fin-differente', 'P5', texteDesVersions(versions(fe)), { versions: versions(fe) });
  if (!memeScore(fe.score, f.score)) return decider('divergent', 'score-different', 'P5', texteDesVersions(versions(fe)), { versions: versions(fe) }); // [P5 SCORE]
  // P6 : même score, même fin.
  return { ...decider('espn', null, 'P6', 'ESPN confirme le score et la fin'), action: 'ecrire', controle: 'espn' };
}
