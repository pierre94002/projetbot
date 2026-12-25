/**
 * alerteJoueurs365.js — lot E2b-3 (23/12/2026 ; consigne C-3-E2b-3.md, R81, R82 ; notes § 12 et § 17 n° 1) : l'alerte
 * durable `joueurs365` (les joueurs des matchs joués, lus sur la feuille de match de 365Scores) en mots simples, pour le
 * panneau Réglages › Actualisation et la barre du haut. Pur : ni réseau, ni horloge, ni fichier (modèle alerteStats365.js).
 * Valeur : { depuis, raisons, passesArretees, enPanne, refusees, misDeCote, updatedAt } (etapes365.js, B3) ou null.
 * Lot E2b-3b (23/12/2026 ; C-3-amendement-A, R3b-4 à R3b-6, R3b-10 e) : plus `refus` { nature, statut, jusqua } et
 * `relancesRatees` (des match_key), chacun avec sa raison ; trois raisons neuves (`refus`, `exception`, `relances`) ;
 * chaque phrase dit quoi faire, ou « rien à faire » ; les motifs et les matchs en mots (tirets en espaces, « du jj/mm ») ;
 * plus de « sans marque ».
 * Lot E2b-3c (23/12/2026 ; C-3-amendement-B, R3c-2, R3c-7 et décision 1) : plus `raisonsDepuis` { code: date } ; les
 * raisons dites de la plus récente à la plus ancienne ; chaque match mis de côté « depuis le jj/mm » ; le refus selon sa
 * nature (429 : rien à faire ; 401 ou 403 : le signaler), « depuis le jj/mm » ; des mots plus simples ; le libellé de la
 * puce (`libelleAlerteJoueurs365`) dit « nouveau problème » sous 24 h d'une raison neuve (l'heure donnée par l'appelant).
 */

/** Une phrase simple par code de RAISONS_ALERTE_JOUEURS_365 (etapes365.js), dans le même ordre. */
export const RAISONS_JOUEURS_365 = Object.freeze({
  retrait: 'le retrait des joueurs d’un match corrigé n’a pas pu se faire : il est refait à la passe suivante ; le signaler s’il échoue encore',
  'mise-en-service': 'la date de mise en service n’est pas écrite : aucune feuille de match n’est lue ; elle se pose à la séance de branchement',
  corrections: 'le fichier des corrections des joueurs est illisible : rien n’est lu tant qu’il n’est pas réparé ; le réparer à la main',
  traduction: 'une feuille de 365Scores n’a pas pu être traduite : elle est refaite depuis son extrait, sans requête ; rien à faire',
  arret: 'la lecture des feuilles s’arrête sur des pannes (365Scores, réponses illisibles, magasin, ou suivi des demandes illisible) ; rien à faire si elle repart, sinon le signaler',
  'corrections-refusees': 'des lignes du fichier des corrections des joueurs sont refusées : les corriger à la main',
  'mis-de-cote': 'des matchs sont mis de côté : deux passes de suite sans pouvoir les écrire, ils ne sont plus redemandés ; rien à faire, ils seront relus à la prochaine mise à jour de la lecture des joueurs',
  refus: '365Scores refuse les feuilles : la lecture attend la fin du refus ; le signaler s’il revient le lendemain',
  exception: 'une partie de la lecture des joueurs s’arrête sur une erreur deux passes de suite : le signaler (journal du serveur)',
  relances: 'la relance des matchs touchés par un changement du fichier des corrections échoue deux passes de suite : le signaler'
});
// [Lot E2b-4 (23/12/2026) : ajout, début]
// Lot E2b-4 (23/12/2026 ; C-4-E2b-4.md, R102) : une phrase simple pour chaque raison du rattrapage
// (RAISONS_RATTRAPAGE_JOUEURS_365, etapes365.js), qui dit quoi faire ; figées.
export const PHRASES_RATTRAPAGE_JOUEURS_365 = Object.freeze({
  dette: 'le rattrapage des anciens matchs n’avance plus depuis deux passes alors qu’il reste du budget : le signaler s’il ne repart pas le lendemain',
  'contre-lecture': 'des feuilles de 365Scores relues 48 h après ont changé sur des matchs liés à vos paris ou pronostics : revoir à la main les paris réglés de ces matchs'
});
// [Lot E2b-4 (23/12/2026) : ajout, fin]

/** Lot E2b-3c (R3c-7) : la phrase du refus selon sa nature (`valeur.refus.nature`) ; une autre, ou aucune : celle de `refus`. */
const REFUS_SELON_NATURE = Object.freeze({
  limite: () => '365Scores refuse les feuilles : trop de demandes (429) ; rien à faire, la lecture reprend seule',
  'acces-refuse': (statut) => `365Scores refuse les feuilles : accès refusé (${statut === 401 || statut === 403 ? statut : '401 ou 403'}) ; le signaler s’il revient le lendemain`
});

/** Le libellé court de la puce de la barre du haut. */
export const LIBELLE_ALERTE_JOUEURS_365 = 'Joueurs 365Scores à regarder';
/** Lot E2b-3c (décision 1) : le libellé de la puce quand une raison a moins de 24 heures. */
const NOUVEAU_PROBLEME_JOUEURS_365 = 'Joueurs 365Scores : nouveau problème';
const JOUR_MS = 86_400_000;

const compte = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const liste = (noms) => (noms.length > 5 ? `${noms.slice(0, 5).join(', ')} et ${compte(noms.length - 5, 'autre', 'autres')}` : noms.join(', '));
/** Lot E2b-3b (R3b-10 e) : un code en mots (ses tirets en espaces). */
const enMots = (code) => String(code).replace(/-/g, ' ');
/** Lot E2b-3b (R3b-10 e) : un match_key en mots (« dom ext du 20/12 » pour 2026-12-20-dom-ext). */
const matchEnMots = (cle) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})-(.+)$/.exec(String(cle));
  return m ? `${enMots(m[4])} du ${m[3]}/${m[2]}` : enMots(cle);
};

// Lot E2b-3b (R3b-6) : RECOPIE de jourHeure (alerteClassements365.js:112-124, jamais touché) : le jour et l'heure de Paris,
// quel que soit le fuseau de la machine (« 23/12 à 0 h 00 »).
const JOUR_HEURE_DE_PARIS = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function jourHeure(iso) {
  if (typeof iso !== 'string' || !iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const p = Object.fromEntries(JOUR_HEURE_DE_PARIS.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} à ${Number(p.hour) % 24} h ${p.minute}`;
}

/** Lot E2b-3c (R3c-2 c, R3c-7) : le jour de Paris d'une date (« 21/12 »), par JOUR_HEURE_DE_PARIS ; illisible : null. */
function jourDeParis(iso) {
  if (typeof iso !== 'string' || !iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const p = Object.fromEntries(JOUR_HEURE_DE_PARIS.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}`;
}

/** Lot E2b-3c (R3c-2 b) : la date d'une raison, `raisonsDepuis[code]`, sinon `valeur.depuis`. */
function dateDeLaRaison(valeur, code) {
  const rd = valeur.raisonsDepuis;
  return rd && typeof rd === 'object' && typeof rd[code] === 'string' ? rd[code] : valeur.depuis;
}

/** Le texte de l'alerte, ou null (pas d'alerte, ou aucune raison). */
export function texteAlerteJoueurs365(valeur) {
  if (!valeur || typeof valeur !== 'object' || !Array.isArray(valeur.raisons) || valeur.raisons.length === 0) return null;
  const morceaux = valeur.raisons.map((r) => {
    // [Lot E2b-4 (23/12/2026) : ajout, début]
    // Lot E2b-4 (R102) : les raisons du rattrapage ; pour `contre-lecture`, les matchs de valeur.contreLecture (3 au plus,
    // puis « et N autres »).
    if (Object.hasOwn(PHRASES_RATTRAPAGE_JOUEURS_365, r)) {
      const phraseJ365 = PHRASES_RATTRAPAGE_JOUEURS_365[r];
      if (r !== 'contre-lecture' || !Array.isArray(valeur.contreLecture)) return phraseJ365;
      // Lot E2b-4b (R4b-8, m9) : les lignes à pari « Buteur (à tout moment) » d'abord (tri stable ; le libellé recopié de
      // rattrapageJoueurs365.js:27, jamais importé) ; chaque match suivi du 1er de ses écarts que nomme la table figée, puis
      // « pari buteur », « pari » ou rien.
      const BUTEUR_J365 = 'Buteur (à tout moment)';
      const ECARTS_NOMMES_J365 = Object.freeze({ goals: 'buteurs', score: 'score', fin: 'fin du match', deroule: 'déroulé du match' });
      const aButeurJ365 = (x) => Array.isArray(x.paris) && x.paris.some((p) => p?.marche === BUTEUR_J365);
      const lignesJ365 = valeur.contreLecture.filter((x) => typeof x?.match === 'string');
      const nommeJ365 = (x) => {
        const ecartJ365 = (Array.isArray(x.ecarts) ? x.ecarts : []).find((e) => Object.hasOwn(ECARTS_NOMMES_J365, e));
        const pariJ365 = aButeurJ365(x) ? 'pari buteur' : Array.isArray(x.paris) && x.paris.length > 0 ? 'pari' : null;
        const ditJ365 = [ecartJ365 === undefined ? null : ECARTS_NOMMES_J365[ecartJ365], pariJ365].filter((m) => m !== null);
        return ditJ365.length ? `${matchEnMots(x.match)} (${ditJ365.join(', ')})` : matchEnMots(x.match);
      };
      const nomsJ365 = [...lignesJ365.filter(aButeurJ365), ...lignesJ365.filter((x) => !aButeurJ365(x))].map(nommeJ365);
      if (nomsJ365.length === 0) return phraseJ365;
      const ditsJ365 = nomsJ365.length > 3 ? `${nomsJ365.slice(0, 3).join(', ')} et ${compte(nomsJ365.length - 3, 'autre', 'autres')}` : nomsJ365.join(', ');
      return `${phraseJ365} (${ditsJ365})`;
    }
    // [Lot E2b-4 (23/12/2026) : ajout, fin]
    const phrase = RAISONS_JOUEURS_365[r];
    if (typeof phrase !== 'string') return `raison inconnue : ${r}`;
    if (r === 'arret') {
      const n = Number(valeur.passesArretees);
      return `${phrase} (${compte(Number.isInteger(n) && n >= 2 ? n : 2, 'passe arrêtée', 'passes de suite arrêtées')})`;
    }
    if (r === 'corrections-refusees' && Array.isArray(valeur.refusees) && valeur.refusees.length) {
      const motifs = [...new Set(valeur.refusees.map((x) => x?.motif).filter((m) => typeof m === 'string').map(enMots))];
      return `${phrase} (${compte(valeur.refusees.length, 'ligne', 'lignes')}${motifs.length ? ` : ${motifs.join(', ')}` : ''})`;
    }
    if (r === 'mis-de-cote' && Array.isArray(valeur.misDeCote) && valeur.misDeCote.length) {
      // Lot E2b-3c (R3c-2 c) : chaque match « depuis le jj/mm » (jour de Paris de son depuis) ; illisible : le match seul.
      const nomme = (x) => {
        const jour = jourDeParis(x.depuis);
        return jour ? `${matchEnMots(x.match_key)}, depuis le ${jour}` : matchEnMots(x.match_key);
      };
      const cles = valeur.misDeCote.filter((x) => typeof x?.match_key === 'string').map(nomme);
      return cles.length ? `${phrase} (${liste(cles)})` : phrase;
    }
    if (r === 'refus') {
      // Lot E2b-3c (R3c-7) : la phrase selon la nature du refus, puis « depuis le jj/mm » (raisonsDepuis.refus, sinon
      // valeur.depuis) et « aucune demande jusqu’au … » (R3b-6) ; une date illisible n'est pas dite.
      const nature = valeur.refus?.nature;
      const selon = Object.hasOwn(REFUS_SELON_NATURE, nature) ? REFUS_SELON_NATURE[nature] : null;
      const dite = selon ? selon(Number(valeur.refus?.statut)) : phrase;
      const depuis = jourDeParis(dateDeLaRaison(valeur, 'refus'));
      const jusqua = jourHeure(valeur.refus?.jusqua);
      const plus = [depuis ? `depuis le ${depuis}` : null, jusqua ? `aucune demande jusqu’au ${jusqua}` : null].filter((x) => x !== null);
      return plus.length ? `${dite} (${plus.join(' ; ')})` : dite;
    }
    if (r === 'relances' && Array.isArray(valeur.relancesRatees) && valeur.relancesRatees.length) {
      const ratees = valeur.relancesRatees.filter((k) => typeof k === 'string').map(matchEnMots);
      return ratees.length ? `${phrase} (${liste(ratees)})` : phrase;
    }
    return phrase;
  });
  // Lot E2b-3c (R3c-2 b) : de la plus récente à la plus ancienne (une date illisible : la plus ancienne) ; à date égale,
  // et sans raisonsDepuis, l'ordre de valeur.raisons (tri stable).
  const quand = (code) => {
    const d = dateDeLaRaison(valeur, code);
    const t = typeof d === 'string' ? Date.parse(d) : NaN;
    return Number.isFinite(t) ? t : -Infinity;
  };
  const dits = morceaux.map((m, i) => ({ m, t: quand(valeur.raisons[i]) })).sort((a, b) => b.t - a.t || 0).map((x) => x.m);
  const panne = Number(valeur.enPanne);
  const finale = Number.isInteger(panne) && panne > 0 ? ` ${compte(panne, 'match reste', 'matchs restent')} en panne : ${panne > 1 ? 'ils sont redemandés' : 'il est redemandé'} plus tard, rien à faire.` : '';
  return `Joueurs des matchs (365Scores) : ${dits.join(' ; ')}.${finale}`;
}

/**
 * Lot E2b-3c (décision 1 de l'amendement B) : le libellé de la puce. « Joueurs 365Scores : nouveau problème » quand une
 * raison de `valeur.raisons` a une date lisible dans `raisonsDepuis` (R3c-2) de moins de 24 heures à `maintenant` (en
 * millisecondes, donné par l'appelant : ce module reste sans horloge) ; sinon LIBELLE_ALERTE_JOUEURS_365, inchangé.
 */
export function libelleAlerteJoueurs365(valeur, maintenant) {
  const rd = valeur && typeof valeur === 'object' ? valeur.raisonsDepuis : null;
  if (!rd || typeof rd !== 'object' || !Array.isArray(valeur.raisons)) return LIBELLE_ALERTE_JOUEURS_365;
  // [Lot E2b-4 (23/12/2026) : ajout, début]
  // Lot E2b-4 (R4a-0.1, R4a-0.7) : une date de raison dans le futur n'est jamais « neuve » ; un match mis de côté depuis
  // moins de 24 h (misDeCote[].depuis) dit « nouveau problème », même sous une raison plus vieille.
  const ecartJ365 = (d) => (typeof d === 'string' ? Number(maintenant) - Date.parse(d) : NaN);
  const recenteJ365 = (e) => Number.isFinite(e) && e >= 0 && e < JOUR_MS;
  const raisonRecenteJ365 = valeur.raisons.some((code) => recenteJ365(ecartJ365(rd[code])));
  const borneRecenteJ365 = Array.isArray(valeur.misDeCote) && valeur.misDeCote.some((x) => recenteJ365(ecartJ365(x?.depuis)));
  // Lot E2b-4b (R4b-5) : de même, une ligne de valeur.contreLecture dont `le` a moins de 24 h (jamais dans le futur).
  const ligneRecenteJ365 = Array.isArray(valeur.contreLecture) && valeur.contreLecture.some((x) => recenteJ365(ecartJ365(x?.le)));
  const futureJ365 = valeur.raisons.some((code) => ecartJ365(rd[code]) < 0);
  const libelleJ365 = raisonRecenteJ365 ? null : borneRecenteJ365 || ligneRecenteJ365 ? NOUVEAU_PROBLEME_JOUEURS_365 : futureJ365 ? LIBELLE_ALERTE_JOUEURS_365 : null;
  if (libelleJ365 !== null) return libelleJ365;
  // [Lot E2b-4 (23/12/2026) : ajout, fin]
  const neuve = valeur.raisons.some((code) => {
    const t = typeof rd[code] === 'string' ? Date.parse(rd[code]) : NaN;
    return Number.isFinite(t) && Number(maintenant) - t < JOUR_MS;
  });
  return neuve ? NOUVEAU_PROBLEME_JOUEURS_365 : LIBELLE_ALERTE_JOUEURS_365;
}
