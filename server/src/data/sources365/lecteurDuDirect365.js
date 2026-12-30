/**
 * lecteurDuDirect365.js — LES DEUX LECTEURS DU DIRECT CHEZ 365SCORES (étape F, volet Direct, phase 1 ; conception
 * « F-direct v2 » du 30/12/2026, § 1 point 4, § 2.2 et § 3 ; écrit le 30/12/2026, corrigé le 30/12/2026 selon D1, D2,
 * D8 à D13).
 * -----------------------------------------------------------------------
 *   creerLecteurDuDirect365({ client, identite, ctxIdentite, meta, maintenant, plafondParJour = 1800, reserve = 800,
 *                             gardeListeMs = 30 000, essaisDuRepli = 3, replisParLecture = 4, pannesDeSuiteMax = 3,
 *                             essaiEnPanneMs = 10 min, repliEnCoursMs = 5 min, abandonApresCoupMs = 4 h,
 *                             dejaEnCoursMs = 24 h, importer })
 *   → { lireListe(date), lireDetail(id), etat() }
 * lireListe et lireDetail ont la signature de fetchMatchesByDate et fetchLiveDetail : tourDuDirect (liveWatch.js:498-505)
 * les prend tels quels (phase 2). Le seul module du Direct 365 qui parle au réseau, et seulement par le client partagé
 * (client365.js, GELÉ : une file, 1 s de pause, Accept seul, fermeture sur 401/403/429, budget du jour UTC).
 *
 * LES RÈGLES :
 *  1. UNE lecture de la liste légère par tour : lue au premier lireListe, gardée `gardeListeMs` (30 s) À COMPTER DE SA
 *     FIN (D9 : une lecture lente, derrière une requête d'une passe dans la file, ne fait pas relire la liste pour la
 *     seconde date du tour), puis filtrée par le jour UTC du coup d'envoi. Avant 06:00 UTC, UNE requête pour la veille et
 *     le jour (startDate = veille, endDate = jour : D2) ; à partir de 06:00 UTC, le jour seul (joursDeLaListe365). Une
 *     date que la lecture d'à présent ne couvre pas : une liste vide, sans requête. Une lecture RATÉE est gardée aussi :
 *     la seconde date du tour relève la même erreur, sans requête (jamais de redemande : `redemande: false`).
 *     Une réponse sans tableau `games` (D13) : `games` absent = aucun match en cours (comme client365.js:933), sauf si
 *     liveGamesCount > 0 ; `games` présent mais pas un tableau → lecture ratée « forme » (suivi gardé, aucun repli).
 *  2. Pour chaque match des 72 compétitions (competitionDe365) : l'identité (identiteDuMatch365, gardée par gameId pour
 *     le jour UTC), la clé de ligue (meta365), puis ligneDuDirect365. Un statut illisible ou des camps pas sûrs
 *     (isHomeAwayInverted pas exactement false : D8) ne rendent aucune rangée, et le match reste suivi (jamais une
 *     fausse fin). Un match DÉJÀ RENDU EN COURS ne rend JAMAIS une rangée « à venir » (D12) : drapeau gardé
 *     `dejaEnCoursMs` (24 h) dans son contexte, même après que le repli l'a oublié.
 *  3. AVANT CHAQUE REQUÊTE, dans cet ordre (D10) : client.etat().ferme → ErreurDuDirect365 « ferme », sans requête, avec
 *     la raison de la fermeture (raison, fermeLe) ; pasAvant = l'heure de réouverture si elle est À VENIR, sinon null
 *     (fermeture après 5 pannes de suite, sans heure ; ou heure passée : le client reste fermé jusqu'à la passe suivante,
 *     qui appelle rouvrir() ; le Direct ne l'appelle JAMAIS). Puis client.etat().restantDuJour < `reserve` (la réserve des
 *     passes), ou les requêtes du Direct dans le jour UTC ≥ `plafondParJour` → « plafond », sans requête. Puis
 *     client.etat().pannesDeSuite ≥ `pannesDeSuiteMax` (3 ; le client ferme 365Scores pour TOUTE l'appli à 5) → « pannes »,
 *     sans requête : un essai au plus toutes les `essaiEnPanneMs` (10 min), le premier 10 min après la panne vue ;
 *     pasAvant = l'heure de l'essai suivant. Une Erreur365 du client est traduite : « ferme », « acces-refuse » et
 *     « limite » (401, 403, 429 : le client vient de se fermer) → « ferme » (même règle de pasAvant) ; « budget » →
 *     « plafond ». Les autres remontent telles quelles.
 *  4. LES STATISTIQUES (D1) : lues par client.cotes(adresseDesStatistiques365(gameId), { redemande: false }), JAMAIS par
 *     client.statistiques (son type est plafonné à 300 par jour pour les passes : etapes365.js:1183). Le lecteur refait
 *     les contrôles de client.statistiques (client365.js:1044-1048) : pas un objet → « forme » ; réponse d'un autre match
 *     (games non vide sans le bon id) → « forme » ; aucune statistique → compté « vide », et le détail GARDE games[0]
 *     (statut, score, minute) ; 404 → « introuvable ». La santé de 365Scores (sante-365.json, parType) compte ces
 *     lectures sous « cotes » : les vrais nombres du Direct sont ceux de etat().
 *  5. LE REPLI DE FIN (§ 1 point 4), BORNÉ (D11) : un match rendu EN COURS et ABSENT de la liste reçoit une lecture de ses
 *     statistiques (games[0]) : fini, annulé ou attribué → sa rangée (la boucle y lit la fin) ; encore en cours → la
 *     rangée en cours, et pas de nouvelle relecture de ce match avant `repliEnCoursMs` (5 min) ; illisible (games[0]
 *     absent, statut illisible, camps pas sûrs, erreur) → retenté à la lecture suivante, au plus `essaisDuRepli` (3) fois,
 *     puis oublié SANS FIN (la boucle l'oublie comme aujourd'hui, OUBLI_MS). Abandon, sans fin, quand son coup d'envoi
 *     (à défaut, sa première vue en cours) a plus de `abandonApresCoupMs` (4 h). En « économie » : aucun repli d'un match
 *     déjà relu. Au plus `replisParLecture` (4) lectures de repli par lecture de la liste, le plus anciennement relu
 *     d'abord ; un refus sans requête (plafond, fermé, pannes) arrête les replis de la lecture sans compter d'essai.
 *  6. lireDetail(id) : les statistiques (règle 4) → detailDuDirect365. Un id qui n'est pas du Direct 365 (un id FotMob) :
 *     null, sans requête. Aucune statistique publiée : un détail sans statistiques mais avec games[0] (stats null : la
 *     boucle le relit plus rarement, PAS_DETAIL_SANS_STATS_MS) ; « introuvable » (404) : null ; réponse d'un autre match
 *     ou pas un objet : erreur « forme ».
 *  7. etat() : les compteurs (listes, statistiques, replis, refus, pannes, dernier relevé) pour le bandeau « charge » et
 *     Réglages, et `economie` : vrai dès que les requêtes du Direct du jour UTC atteignent 80 % de `plafondParJour` (la
 *     boucle, en phase 2, ne lit plus alors que les statistiques des matchs prioritaires ; ici, plus de repli d'un match
 *     déjà relu). Le plafond compte « depuis la dernière relance » (compteur en mémoire : D6) ; seule la réserve est
 *     garantie. etat() ne charge rien et ne fait aucune requête.
 *  8. LES TIRS AU BUT VUS (relecture du 30/12/2026, retenu 4 ; D5) : un match vu une fois aux tirs au but en cours (état
 *     « tirs-au-but » de statutDuDirect365, dans la liste, un repli ou un détail) garde homeGoals / awayGoals null dans
 *     TOUTE rangée et tout détail suivants, « Just Ended » et « Ended » compris : le score publié après la séance peut la
 *     contenir (Vicenza – Catania publié 4-5 pour 1-1, D5), et la boucle prend la première rangée finie pour la fin. Le
 *     score du jeu reste celui que la mémoire du Direct a lu avant la séance. Oublié 24 h après. Un libellé d'en-cours
 *     INCONNU n'y entre pas : la prolongation y passe (« Extra Time »…) et ses buts comptent ; le motif des tirs au but
 *     en cours est large (direct365.js, règle 4 : penalt, shoot-out, Pen., Pens, PSO, TAB).
 *
 * PAR DÉFAUT (rien d'injecté) : clientPartage365() (client365.js) et l'identité identiteDuMatch365 avec
 * lecteursDuMagasin365(openDb()) — la connexion que la passe utilise déjà (openDb la garde par fichier) —, chargés par
 * import() AU PREMIER BESOIN, jamais à l'import de ce module. Le contexte d'identité par défaut n'a ni calendrier gardé
 * ni listes du jour (calendrierGarde: [], matchs365DuJour: () => null) : seuls les clubs du registre sont reconnus (D7) ;
 * un club hors registre s'affiche avec son nom 365, sans identifiant (« mieux vaut un club non reconnu qu'un club mal
 * reconnu »). La phase 2 peut passer le vrai contexte par `ctxIdentite` (objet, ou fonction qui le rend).
 * -----------------------------------------------------------------------
 */

import { competitionDe365 } from './competitions365.js';
import { meta365 } from './meta365.js';
import {
  adresseDeLaListe365,
  adresseDesStatistiques365,
  detailDuDirect365,
  gameIdDuDirect365,
  idDuDirect365,
  joursDeLaListe365,
  ligneDuDirect365,
  statutDuDirect365
} from './direct365.js';

export const REGLAGES_DU_DIRECT_365 = Object.freeze({
  plafondParJour: 1_800,
  reserve: 800,
  gardeListeMs: 30_000,
  essaisDuRepli: 3,
  replisParLecture: 4,
  pannesDeSuiteMax: 3,
  essaiEnPanneMs: 10 * 60_000,
  repliEnCoursMs: 5 * 60_000,
  abandonApresCoupMs: 4 * 3_600_000,
  dejaEnCoursMs: 24 * 3_600_000
});

/**
 * Les refus du lecteur, en mots simples (la boucle, en phase 2 : « ferme » → jusqu'à pasAvant, ou état à part sans
 * heure ; « plafond » → 00:00 UTC ; « pannes » → jusqu'à pasAvant, l'essai suivant).
 */
export const NATURES_DU_DIRECT_365 = Object.freeze({
  ferme: "365Scores fermé pour l'appli (refus 401, 403 ou 429, ou 5 pannes de suite) : aucune requête du Direct",
  plafond: "plafond du Direct atteint (ses requêtes du jour UTC, ou la réserve des passes) : aucune requête jusqu'à 00:00 UTC",
  pannes: '365Scores ne répond plus (3 pannes de suite du client) : un essai toutes les 10 minutes'
});

/**
 * Un refus du lecteur : `nature` ('ferme' | 'plafond' | 'pannes'), `sansRequete`, `pasAvant` (ISO ou null), `raison`
 * (ferme : 'acces-refuse' | 'limite' | 'pannes-de-suite' ; plafond : 'reserve' | 'plafond' | 'budget'), `fermeLe` (ISO de
 * la fermeture, ou null), `cause` (l'Erreur365).
 */
export class ErreurDuDirect365 extends Error {
  constructor(nature, message, { pasAvant = null, sansRequete = true, cause = null, raison = null, fermeLe = null } = {}) {
    super(message);
    this.name = 'ErreurDuDirect365';
    this.nature = nature;
    this.type = 'direct';
    this.sansRequete = sansRequete;
    this.pasAvant = pasAvant;
    this.raison = raison;
    this.fermeLe = fermeLe;
    if (cause) this.cause = cause;
  }
}

const JOUR_MS = 86_400_000;
const CTX_RETENTE_MS = 10 * 60_000;
const jourIso = (t) => new Date(t).toISOString().slice(0, 10);
const iso = (t) => new Date(t).toISOString();
/** 00:00 UTC du lendemain de `t`. */
const minuitUtcApres = (t) => iso(Date.parse(`${jourIso(t)}T00:00:00Z`) + JOUR_MS);
const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** Une erreur « forme » : la réponse est arrivée (sa requête est déjà comptée par appeler) mais elle est inutilisable. */
const forme = (message) => Object.assign(new Error(message), { nature: 'forme' });

/** Les modules chargés au premier besoin (jamais à l'import). */
const CHARGEURS = Object.freeze({
  client: () => import('./client365.js'),
  identite: () => import('./identiteDuMatch365.js'),
  base: () => import('../db/matchStatsDb.js')
});

const entierPositifOu = (v, defaut) => (Number.isSafeInteger(v) && v > 0 ? v : defaut);
const entierOu = (v, defaut) => (Number.isSafeInteger(v) && v >= 0 ? v : defaut);

/** Le nombre de requêtes parties pour un appel (réussi ou raté) : 0 pour un refus sans requête ; 1 si on ne sait pas. */
function requetesDe(x) {
  if (x?.sansRequete === true) return 0;
  return Number.isSafeInteger(x?.requetes) && x.requetes >= 0 ? x.requetes : 1;
}

const enCours = (ligne) => Boolean(ligne?.started) && !ligne.finished && !ligne.cancelled;
const finDeMatch = (ligne) => Boolean(ligne?.finished || ligne?.cancelled || ligne?.awarded);
/** L'heure de réouverture d'une fermeture, seulement si elle est À VENIR (règle 3), sinon null. */
function pasAvantAVenir(ferme, t) {
  const p = typeof ferme?.pasAvant === 'string' ? Date.parse(ferme.pasAvant) : Number.NaN;
  return Number.isFinite(p) && p > t ? iso(p) : null;
}

export function creerLecteurDuDirect365({
  client = null,
  identite = null,
  ctxIdentite = null,
  meta = meta365,
  maintenant = () => Date.now(),
  plafondParJour = REGLAGES_DU_DIRECT_365.plafondParJour,
  reserve = REGLAGES_DU_DIRECT_365.reserve,
  gardeListeMs = REGLAGES_DU_DIRECT_365.gardeListeMs,
  essaisDuRepli = REGLAGES_DU_DIRECT_365.essaisDuRepli,
  replisParLecture = REGLAGES_DU_DIRECT_365.replisParLecture,
  pannesDeSuiteMax = REGLAGES_DU_DIRECT_365.pannesDeSuiteMax,
  essaiEnPanneMs = REGLAGES_DU_DIRECT_365.essaiEnPanneMs,
  repliEnCoursMs = REGLAGES_DU_DIRECT_365.repliEnCoursMs,
  abandonApresCoupMs = REGLAGES_DU_DIRECT_365.abandonApresCoupMs,
  dejaEnCoursMs = REGLAGES_DU_DIRECT_365.dejaEnCoursMs,
  importer = (nom) => CHARGEURS[nom]()
} = {}) {
  const r = Object.freeze({
    plafondParJour: entierPositifOu(plafondParJour, REGLAGES_DU_DIRECT_365.plafondParJour),
    reserve: entierOu(reserve, REGLAGES_DU_DIRECT_365.reserve),
    gardeListeMs: entierOu(gardeListeMs, REGLAGES_DU_DIRECT_365.gardeListeMs),
    essaisDuRepli: entierPositifOu(essaisDuRepli, REGLAGES_DU_DIRECT_365.essaisDuRepli),
    replisParLecture: entierOu(replisParLecture, REGLAGES_DU_DIRECT_365.replisParLecture),
    pannesDeSuiteMax: entierPositifOu(pannesDeSuiteMax, REGLAGES_DU_DIRECT_365.pannesDeSuiteMax),
    essaiEnPanneMs: entierOu(essaiEnPanneMs, REGLAGES_DU_DIRECT_365.essaiEnPanneMs),
    repliEnCoursMs: entierOu(repliEnCoursMs, REGLAGES_DU_DIRECT_365.repliEnCoursMs),
    abandonApresCoupMs: entierPositifOu(abandonApresCoupMs, REGLAGES_DU_DIRECT_365.abandonApresCoupMs),
    dejaEnCoursMs: entierPositifOu(dejaEnCoursMs, REGLAGES_DU_DIRECT_365.dejaEnCoursMs)
  });
  const horloge = typeof maintenant === 'function' ? maintenant : () => Date.now();

  // ---------------------------------------------------------------- ce qui se charge au premier besoin
  let clientPret = client ?? null;
  async function leClient() {
    if (!clientPret) clientPret = (await importer('client')).clientPartage365();
    return clientPret;
  }
  const identiteInjectee = typeof identite === 'function';
  let identitePrete = identiteInjectee ? identite : null;
  let ctxPret = null;
  let ctxRateA = null; // un contexte qui n'a pas pu se charger n'est retenté qu'après CTX_RETENTE_MS
  async function lIdentite() {
    if (!identitePrete) identitePrete = (await importer('identite')).identiteDuMatch365;
    if (ctxPret === null) {
      if (ctxRateA !== null && horloge() - ctxRateA < CTX_RETENTE_MS) throw new Error("contexte d'identité indisponible (nouvel essai dans 10 min)");
      try {
        if (typeof ctxIdentite === 'function') ctxPret = (await ctxIdentite()) ?? null;
        else if (ctxIdentite) ctxPret = ctxIdentite;
        else if (!identiteInjectee) {
          const [{ lecteursDuMagasin365 }, { openDb }] = await Promise.all([importer('identite'), importer('base')]);
          ctxPret = { lecteurs: await lecteursDuMagasin365(openDb()), calendrierGarde: [], matchs365DuJour: () => null };
        }
      } catch (error) {
        ctxRateA = horloge();
        throw error;
      }
    }
    return { identifier: identitePrete, ctx: ctxPret };
  }

  // ---------------------------------------------------------------- la mémoire
  const jourDesRequetes = { jour: null, requetes: 0 };
  const identites = { jour: null, parGameId: new Map() };
  /**
   * gameId → { leagueKey, home, away, homeId365, awayId365, vuA, enCoursRenduA } : le contexte de la dernière rangée
   * (détail, repli) ; `enCoursRenduA` (la dernière rangée EN COURS rendue, liste ou repli) survit aux reconstructions
   * (règle 2, D12). Oublié 24 h après la dernière vue.
   */
  const contextes = new Map();
  /**
   * gameId → { essais, repliA, dernierRepli: 'en-cours' | 'illisible' | null, relu, coupMs, premierEnCoursA } : les matchs
   * rendus EN COURS et toujours suivis (le repli de fin, règle 5).
   */
  let enCoursAvant = new Map();
  let lecture = null; // { debut, fin, lueA, lignes, erreur }
  let lectureEnCours = null;
  /** Pannes de suite du client (règle 3) : l'heure du prochain essai permis, ou null (pas en panne). */
  let prochainEssaiEnPanneA = null;
  const c = {
    listes: { lues: 0, echecs: 0, refus: 0 },
    statistiques: { lues: 0, echecs: 0, refus: 0, vides: 0, introuvables: 0 },
    repli: { lectures: 0, fins: 0, enCours: 0, illisibles: 0, oublies: 0, reportes: 0, freines: 0, abandons: 0, economises: 0 },
    ignores: { horsCompetition: 0, statutIllisible: 0, campsInverses: 0, retourEnArriere: 0, sansIdentifiant: 0 },
    identitesRatees: 0,
    refus: 0,
    dernierRefus: null,
    derniereErreur: null,
    dernierReleve: null
  };

  function requetesDuJour(t) {
    const jour = jourIso(t);
    if (jourDesRequetes.jour !== jour) {
      jourDesRequetes.jour = jour;
      jourDesRequetes.requetes = 0;
    }
    return jourDesRequetes.requetes;
  }
  function noterRequetes(n, t) {
    requetesDuJour(t);
    jourDesRequetes.requetes += n;
  }
  const enEconomie = (t) => requetesDuJour(t) * 5 >= r.plafondParJour * 4;
  function noterErreur(e, t) {
    c.derniereErreur = { le: iso(t), nature: e?.nature ?? null, message: String(e?.message ?? e).slice(0, 200) };
  }
  function refuser(nature, message, t, compteur, { pasAvant = null, sansRequete = true, cause = null, raison = null, fermeLe = null } = {}) {
    const e = new ErreurDuDirect365(nature, message, { pasAvant, sansRequete, cause, raison, fermeLe });
    c.refus++;
    compteur.refus++;
    c.dernierRefus = { le: iso(t), nature, raison, pasAvant, message: message.slice(0, 200) };
    return e;
  }
  /** Le refus « ferme » d'une fermeture du client (règle 3) : sa raison, son heure, et pasAvant seulement à venir. */
  function refusFerme(ferme, t, compteur, { sansRequete = true, cause = null, quoi = 'client 365Scores fermé' } = {}) {
    const pasAvant = pasAvantAVenir(ferme, t);
    const raison = ferme?.raison ?? ferme?.nature ?? null;
    const fermeLe = typeof ferme?.le === 'string' ? ferme.le : null;
    const suite = pasAvant ? `pas avant ${pasAvant}` : 'reprise à la prochaine actualisation';
    return refuser('ferme', `${quoi} (${raison ?? 'raison inconnue'}, depuis ${fermeLe ?? '?'}) : aucune requête du Direct, ${suite}`, t, compteur, { pasAvant, sansRequete, cause, raison, fermeLe });
  }

  /** Les gardes d'AVANT CHAQUE REQUÊTE (règle 3), dans l'ordre fermé, plafond, pannes : lève un refus sans requête. */
  function avantRequete(leC, t, compteur) {
    const e = leC.etat();
    if (e?.ferme) throw refusFerme(e.ferme, t, compteur);
    const restant = Number(e?.restantDuJour);
    if (!Number.isFinite(restant) || restant < r.reserve) {
      throw refuser('plafond', `réserve des passes : il reste ${Number.isFinite(restant) ? restant : '?'} requêtes 365Scores dans le jour UTC (réserve ${r.reserve}) : aucune requête du Direct`, t, compteur, { pasAvant: minuitUtcApres(t), raison: 'reserve' });
    }
    const n = requetesDuJour(t);
    if (n >= r.plafondParJour) {
      throw refuser('plafond', `plafond du Direct atteint : ${n} requêtes dans le jour UTC (plafond ${r.plafondParJour}) : aucune requête`, t, compteur, { pasAvant: minuitUtcApres(t), raison: 'plafond' });
    }
    const pannes = Number(e?.pannesDeSuite);
    if (Number.isFinite(pannes) && pannes >= r.pannesDeSuiteMax) {
      if (prochainEssaiEnPanneA === null) prochainEssaiEnPanneA = t + r.essaiEnPanneMs;
      if (t < prochainEssaiEnPanneA) {
        throw refuser('pannes', `${pannes} pannes de suite du client 365Scores (fermeture de toute l'appli à 5) : un essai du Direct toutes les ${Math.round(r.essaiEnPanneMs / 60_000)} min, pas avant ${iso(prochainEssaiEnPanneA)}`, t, compteur, { pasAvant: iso(prochainEssaiEnPanneA) });
      }
      prochainEssaiEnPanneA = t + r.essaiEnPanneMs; // cette requête est l'essai ; le suivant dans essaiEnPanneMs
    } else {
      prochainEssaiEnPanneA = null;
    }
  }

  /** Un appel au client : compte ses requêtes et traduit ses fermetures (règle 3). */
  async function appeler(leC, fn, t, compteur) {
    let res;
    try {
      res = await fn();
    } catch (error) {
      noterRequetes(requetesDe(error), t);
      if (error instanceof ErreurDuDirect365) throw error;
      const nature = error?.nature;
      if (nature === 'ferme' || nature === 'acces-refuse' || nature === 'limite') {
        let ferme = null;
        try {
          ferme = leC.etat()?.ferme ?? null;
        } catch {
          // la fermeture reste inconnue
        }
        const quoi = `365Scores a fermé le client (${nature}${error?.statut ? `, ${error.statut}` : ''} : ${String(error?.message ?? '').slice(0, 100)})`;
        throw refusFerme(ferme ?? { raison: nature }, t, compteur, { sansRequete: error?.sansRequete === true, cause: error, quoi });
      }
      if (nature === 'budget') {
        throw refuser('plafond', `budget du jour UTC du client 365Scores atteint : ${String(error?.message ?? '').slice(0, 120)}`, t, compteur, { pasAvant: minuitUtcApres(t), sansRequete: true, cause: error, raison: 'budget' });
      }
      throw error;
    }
    noterRequetes(requetesDe(res), t);
    return res;
  }

  /**
   * LES STATISTIQUES d'un match (règle 4) : client.cotes sans redemande, puis les contrôles de client.statistiques.
   * Rend { donnees, vide } ; lève un refus, une Erreur365 (dont « introuvable ») ou une erreur « forme ». La santé de
   * 365Scores (sante-365.json, parType) compte ces lectures sous « cotes » : les vrais nombres du Direct sont dans etat().
   */
  async function lireLesStatistiques(leC, gameId, t, compteur) {
    avantRequete(leC, t, compteur);
    const res = await appeler(leC, () => leC.cotes(adresseDesStatistiques365(gameId), { redemande: false }), t, compteur);
    const p = res?.donnees;
    if (!estObjet(p)) throw forme(`statistiques ${gameId} du Direct 365 : la réponse n'est pas un objet JSON`);
    if (Array.isArray(p.games) && p.games.length && !p.games.some((g) => Number(g?.id) === gameId)) {
      throw forme(`statistiques ${gameId} du Direct 365 : réponse d'un autre match (${p.games.map((g) => g?.id).join(', ').slice(0, 80)})`);
    }
    return { donnees: p, vide: !Array.isArray(p.statistics) || !p.statistics.length };
  }

  /** L'identité d'un match (gardée par gameId pour le jour UTC) ; null si elle n'a pas pu être lue (non gardée). */
  async function identiteDe(game, gameId, t) {
    const jour = jourIso(t);
    if (identites.jour !== jour) {
      identites.jour = jour;
      identites.parGameId.clear();
    }
    if (identites.parGameId.has(gameId)) return identites.parGameId.get(gameId);
    try {
      const { identifier, ctx } = await lIdentite();
      const id = await identifier(game, ctx);
      identites.parGameId.set(gameId, id ?? null);
      return id ?? null;
    } catch {
      c.identitesRatees++;
      return null;
    }
  }

  function leagueKeyDe(game, ligue) {
    try {
      return meta(game, ligue)?.leagueKey ?? null;
    } catch {
      return null;
    }
  }

  /** Les matchs vus aux tirs au but en cours (règle 8) : identifiant du Direct → heure de la première vue. */
  const tirsAuButVus = new Map();
  /** Le match `cle` est-il (ou a-t-il été) aux tirs au but ? `game` : sa rangée 365 lue à l'instant `t` (règle 8). */
  function apresLesTirsAuBut(cle, game, t) {
    if (typeof cle !== 'string') return false;
    if (game && statutDuDirect365(game).etat === 'tirs-au-but' && !tirsAuButVus.has(cle)) tirsAuButVus.set(cle, t);
    return tirsAuButVus.has(cle);
  }

  /**
   * La rangée d'un match lu (liste ou repli) avec son contexte ; null si l'identifiant ou le statut est illisible, ou si
   * les camps ne sont pas sûrs. Après des tirs au but vus (règle 8), le score est inconnu (null).
   */
  function rangee(game, ctx, t) {
    const ligne = ligneDuDirect365(game, { leagueKey: ctx.leagueKey, home: ctx.home, away: ctx.away });
    if (ligne && apresLesTirsAuBut(ligne.matchId, game, t)) return { ...ligne, homeGoals: null, awayGoals: null };
    return ligne;
  }

  /** Le suivi d'un match vu EN COURS dans la liste : les essais repartent à zéro, le reste est gardé (règle 5). */
  function suiviDuJeu(avant, ligne, t) {
    const coup = typeof ligne?.kickoff === 'string' ? Date.parse(ligne.kickoff) : Number.NaN;
    return {
      essais: 0,
      repliA: avant?.repliA ?? null,
      dernierRepli: avant?.dernierRepli ?? null,
      relu: avant?.relu ?? false,
      coupMs: Number.isFinite(coup) ? coup : avant?.coupMs ?? null,
      premierEnCoursA: avant?.premierEnCoursA ?? t
    };
  }
  /** Un match déjà rendu en cours (règle 2) : suivi, ou rendu en cours depuis moins de `dejaEnCoursMs`. */
  function dejaRenduEnCours(gameId, t) {
    if (enCoursAvant.has(gameId)) return true;
    const vu = contextes.get(gameId)?.enCoursRenduA;
    return Number.isFinite(vu) && t - vu < r.dejaEnCoursMs;
  }
  /** Garde le suivi d'un match présent mais sans rangée (statut illisible, camps pas sûrs, retour en arrière). */
  function garderLeSuivi(nouveaux, gameId) {
    if (enCoursAvant.has(gameId)) nouveaux.set(gameId, enCoursAvant.get(gameId));
  }

  /** LA LECTURE de la liste légère (règle 1), son traitement (règle 2) et le repli de fin (règle 5). */
  async function lireUneFois(t, jours) {
    const compteur = c.listes;
    const fini = (sur) => ({ debut: jours.debut, fin: jours.fin, lueA: horloge(), ...sur });
    let games;
    let leC;
    try {
      leC = await leClient();
      avantRequete(leC, t, compteur);
      const res = await appeler(leC, () => leC.cotes(adresseDeLaListe365(jours.debut, jours.fin), { redemande: false }), t, compteur);
      const donnees = res?.donnees;
      if (!estObjet(donnees)) throw forme('liste du Direct 365 : la réponse n’est pas un objet JSON');
      if (donnees.games === undefined) {
        const annonces = Number(donnees.liveGamesCount);
        if (Number.isFinite(annonces) && annonces > 0) throw forme(`liste du Direct 365 : aucun « games » mais liveGamesCount ${annonces}`);
        games = [];
      } else if (!Array.isArray(donnees.games)) {
        throw forme('liste du Direct 365 : « games » n’est pas un tableau');
      } else {
        games = donnees.games;
      }
    } catch (error) {
      if (!(error instanceof ErreurDuDirect365)) compteur.echecs++;
      noterErreur(error, t);
      return fini({ lignes: null, erreur: error }); // le suivi est gardé : aucun repli sur une lecture ratée
    }
    compteur.lues++;

    const lignes = [];
    const presents = new Set();
    const nouveauxEnCours = new Map();
    for (const game of games) {
      const gameId = gameIdDuDirect365(idDuDirect365(game?.id));
      if (gameId === null) {
        c.ignores.sansIdentifiant++;
        continue;
      }
      presents.add(gameId);
      const comp = competitionDe365(game.competitionId);
      if (!comp) {
        c.ignores.horsCompetition++;
        continue;
      }
      const st = statutDuDirect365(game);
      if (!st.lisible) {
        c.ignores.statutIllisible++;
        garderLeSuivi(nouveauxEnCours, gameId);
        continue;
      }
      if (game.isHomeAwayInverted !== false) {
        c.ignores.campsInverses++;
        garderLeSuivi(nouveauxEnCours, gameId);
        continue;
      }
      if (st.etat === 'avant' && dejaRenduEnCours(gameId, t)) {
        c.ignores.retourEnArriere++;
        garderLeSuivi(nouveauxEnCours, gameId);
        continue;
      }
      const id = await identiteDe(game, gameId, t);
      const avant = contextes.get(gameId) ?? null;
      const ctx = {
        leagueKey: leagueKeyDe(game, comp.league),
        home: id?.home ?? null,
        away: id?.away ?? null,
        homeId365: game.homeCompetitor?.id ?? null,
        awayId365: game.awayCompetitor?.id ?? null,
        vuA: t,
        enCoursRenduA: avant?.enCoursRenduA ?? null
      };
      contextes.set(gameId, ctx);
      const ligne = rangee(game, ctx, t);
      if (!ligne) {
        garderLeSuivi(nouveauxEnCours, gameId);
        continue;
      }
      lignes.push(ligne);
      if (enCours(ligne)) {
        ctx.enCoursRenduA = t;
        nouveauxEnCours.set(gameId, suiviDuJeu(enCoursAvant.get(gameId), ligne, t));
      }
    }
    for (const [gameId, ctx] of contextes) if (t - (ctx.vuA ?? 0) > JOUR_MS) contextes.delete(gameId);
    for (const [cle, vuA] of tirsAuButVus) if (t - vuA > JOUR_MS) tirsAuButVus.delete(cle);

    // Le repli de fin (règle 5) : les matchs suivis absents de cette lecture ; le plus anciennement relu d'abord (chacun
    // son tour quand ils sont plus de `replisParLecture`), freinés après un « encore en cours », abandonnés après 4 h.
    let replis = 0;
    let arret = false;
    const cle = (s) => (Number.isFinite(s?.repliA) ? s.repliA : -Infinity);
    const absents = [...enCoursAvant].filter(([gameId]) => !presents.has(gameId)).sort(([, a], [, b]) => (cle(a) === cle(b) ? 0 : cle(a) < cle(b) ? -1 : 1));
    for (const [gameId, suivi] of absents) {
      const depuis = Number.isFinite(suivi?.coupMs) ? suivi.coupMs : Number.isFinite(suivi?.premierEnCoursA) ? suivi.premierEnCoursA : null;
      if (depuis !== null && t - depuis > r.abandonApresCoupMs) {
        c.repli.abandons++; // sans fin : la boucle l'oublie (OUBLI_MS)
        continue;
      }
      if (suivi?.dernierRepli === 'en-cours' && Number.isFinite(suivi.repliA) && t - suivi.repliA < r.repliEnCoursMs) {
        c.repli.freines++;
        nouveauxEnCours.set(gameId, suivi);
        continue;
      }
      if (suivi?.relu && enEconomie(t)) {
        c.repli.economises++;
        nouveauxEnCours.set(gameId, suivi);
        continue;
      }
      if (arret || replis >= r.replisParLecture) {
        c.repli.reportes++;
        nouveauxEnCours.set(gameId, suivi);
        continue;
      }
      replis++;
      const ctx = contextes.get(gameId) ?? { leagueKey: null, home: null, away: null, homeId365: null, awayId365: null };
      let ligne = null;
      try {
        const { donnees } = await lireLesStatistiques(leC, gameId, t, c.statistiques);
        c.repli.lectures++;
        const g = (Array.isArray(donnees.games) ? donnees.games : []).find((x) => Number(x?.id) === gameId) ?? null;
        ligne = g ? rangee(g, ctx, t) : null;
      } catch (error) {
        noterErreur(error, t);
        if (error instanceof ErreurDuDirect365 && error.sansRequete) {
          // Refus sans requête : aucun essai compté ; les replis de cette lecture s'arrêtent.
          arret = true;
          c.repli.reportes++;
          nouveauxEnCours.set(gameId, suivi);
          continue;
        }
        if (error instanceof ErreurDuDirect365) arret = true;
        else c.statistiques.echecs++;
        ligne = null;
      }
      if (ligne && finDeMatch(ligne)) {
        c.repli.fins++;
        lignes.push(ligne);
        continue;
      }
      if (ligne && enCours(ligne)) {
        c.repli.enCours++;
        lignes.push(ligne);
        const k = contextes.get(gameId);
        if (k) {
          k.vuA = t;
          k.enCoursRenduA = t;
        }
        const coup = typeof ligne.kickoff === 'string' ? Date.parse(ligne.kickoff) : Number.NaN;
        nouveauxEnCours.set(gameId, { ...suivi, essais: 0, repliA: t, dernierRepli: 'en-cours', relu: true, coupMs: Number.isFinite(coup) ? coup : suivi?.coupMs ?? null });
        continue;
      }
      // Illisible (ou « à venir » après « en cours ») : retenté à la lecture suivante, au plus essaisDuRepli fois.
      c.repli.illisibles++;
      const essais = (suivi?.essais ?? 0) + 1;
      if (essais >= r.essaisDuRepli) c.repli.oublies++;
      else nouveauxEnCours.set(gameId, { ...suivi, essais, repliA: t, dernierRepli: 'illisible', relu: true });
    }
    enCoursAvant = nouveauxEnCours;
    const fin = fini({ lignes, erreur: null });
    c.dernierReleve = iso(fin.lueA);
    return fin;
  }

  /** La liste du jour `date` (AAAA-MM-JJ), à la forme de fetchMatchesByDate : une requête par tour au plus (règle 1). */
  async function lireListe(date) {
    const t = horloge();
    const couvre = (l) => Boolean(l) && typeof date === 'string' && date >= l.debut && date <= l.fin;
    const fraiche = couvre(lecture) && t >= lecture.lueA && t - lecture.lueA < r.gardeListeMs;
    if (!fraiche) {
      const jours = joursDeLaListe365(t);
      if (!couvre(jours)) return []; // une date que la lecture d'à présent ne couvre pas : rien, sans requête
      if (!lectureEnCours) {
        lectureEnCours = lireUneFois(t, jours).finally(() => {
          lectureEnCours = null;
        });
      }
      lecture = await lectureEnCours;
    }
    if (lecture.erreur) throw lecture.erreur;
    return lecture.lignes.filter((l) => l.date === date);
  }

  /** Le détail d'un match en cours, à la forme de fetchLiveDetail (règle 6). */
  async function lireDetail(id) {
    const gameId = gameIdDuDirect365(id);
    if (gameId === null) return null;
    const t = horloge();
    const compteur = c.statistiques;
    const leC = await leClient();
    const ctx = contextes.get(gameId) ?? null;
    let lu;
    try {
      lu = await lireLesStatistiques(leC, gameId, t, compteur);
    } catch (error) {
      noterErreur(error, t);
      if (error?.nature === 'introuvable') {
        compteur.introuvables++;
        return null;
      }
      if (!(error instanceof ErreurDuDirect365)) compteur.echecs++;
      throw error;
    }
    if (lu.vide) compteur.vides++;
    else compteur.lues++;
    const detail = detailDuDirect365(lu.donnees, { matchId: id, homeId365: ctx?.homeId365 ?? null, awayId365: ctx?.awayId365 ?? null });
    const games = Array.isArray(lu.donnees?.games) ? lu.donnees.games : [];
    const game = games.find((g) => Number(g?.id) === gameId) ?? null;
    if (detail && apresLesTirsAuBut(idDuDirect365(gameId), game, t)) return { ...detail, homeGoals: null, awayGoals: null };
    return detail;
  }

  /** Les compteurs (règle 7) : aucune requête, rien de chargé. */
  function etat() {
    const t = horloge();
    const n = requetesDuJour(t);
    return {
      source: '365Scores',
      jourUtc: jourIso(t),
      requetesDuJour: n,
      plafondParJour: r.plafondParJour,
      plafondDepuis: 'la dernière relance du serveur',
      reserve: r.reserve,
      restantAuPlafond: Math.max(0, r.plafondParJour - n),
      economie: enEconomie(t),
      listes: { ...c.listes },
      statistiques: { ...c.statistiques },
      repli: { ...c.repli, suivisEnCours: enCoursAvant.size },
      ignores: { ...c.ignores },
      identites: { gardees: identites.parGameId.size, ratees: c.identitesRatees },
      pannes: { enPanne: prochainEssaiEnPanneA !== null, seuil: r.pannesDeSuiteMax, prochainEssaiA: prochainEssaiEnPanneA === null ? null : iso(prochainEssaiEnPanneA) },
      refus: c.refus,
      dernierRefus: c.dernierRefus ? { ...c.dernierRefus } : null,
      derniereErreur: c.derniereErreur ? { ...c.derniereErreur } : null,
      dernierReleve: c.dernierReleve,
      reglages: r
    };
  }

  return { lireListe, lireDetail, etat };
}
