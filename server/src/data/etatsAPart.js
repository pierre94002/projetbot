/**
 * etatsAPart.js — trois états du magasin qui coûtent cher, calculés dans un PROCESSUS À PART et gardés tant que la base
 * ne change pas (lot V1 de la vitesse, 29/12/2026).
 *
 * POURQUOI : node:sqlite est synchrone. Mesuré le 29/12/2026 sur l'appli de Pierre (port 4000) : /standings/leagues
 * 21,1 s, /match-stats/status 19,5 puis 11,0 s, /odds/status 11,7 s, /match-stats/coverage 4,3 s — et pendant chacun, le
 * serveur ne répondait à RIEN d'autre (à 01 h 24, /health, 1 ms d'habitude, a attendu 6,3 s). Ici le calcul part dans un
 * enfant (patron de bettingMapCalcul.calculerAPart : base en lecture seule, réponse par le canal du processus, « close »
 * et jamais « exit ») : le serveur sert les autres demandes pendant ce temps. Les calculs sont les MÊMES fonctions
 * qu'avant (storeStatus ; quotesSummary et backfillProgress ; getCoverage), sur la même base : même réponse, champ pour
 * champ.
 *
 * LA CLÉ d'un résultat : le chemin de la base et son PRAGMA data_version, lu sur une connexion à part, en lecture seule —
 * il change dès qu'une autre connexion écrit. La date et la taille des fichiers, elles, ne bougent pas toujours : sur une
 * base d'essai, le 29/12, 175 écritures sur 300 n'avaient changé ni l'une ni l'autre. S'y ajoutent le jour (UTC) pour
 * « magasin » (leaguesWithIncompleteStats compte 120 jours depuis la date UTC du jour) et le fichier du calendrier pour
 * « couverture ». Même clé : le résultat gardé. Deux demandes pendant un calcul : un seul enfant. Un enfant qui échoue :
 * la demande échoue, comme avant — sauf /odds/status qui, comme avant, rend alors des comptes vides (odds.controller).
 *
 * « magasin » seul répond par son DERNIER résultat pendant qu'il se refait (ses lecteurs : les listes de compétitions,
 * qui changent quelques fois par an, et le badge des statistiques incomplètes de la page Matchs), et seulement si ce
 * résultat a moins de 10 minutes et qu'aucun calcul n'a échoué depuis : sinon la demande attend le calcul neuf, qui ne
 * tient plus le serveur. L'en-tête X-Calcule-Le dit toujours de quand date le résultat (relecture Fable du 29/12/2026).
 */

import fs from 'node:fs';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { openDb, resolveDbPath } from './db/matchStatsDb.js';
import { storeStatus } from './db/matchStatsRead.js';
import { quotesSummary } from './db/oddsQuotesRepository.js';
import { backfillProgress } from './providers/freeOdds.js';
import { getCoverage, CALENDAR_FILE } from './providers/espnMatchStatsRefresh.js';

const ENFANT = fileURLToPath(new URL('./etatsAPartEnfant.js', import.meta.url));

/** Au-delà, l'enfant est arrêté et la demande échoue (le plus long mesuré le 29/12 : 21 s). */
export const DELAI_ETAT_MS = 3 * 60_000;

/** « magasin » ne ressert son dernier résultat, pendant qu'il se refait, que s'il a moins de 10 minutes. */
export const AGE_MAX_DE_L_ANCIEN_MS = 10 * 60_000;

/**
 * Les calculs, sur une base qu'on leur donne. Lancés dans l'enfant (etatsAPartEnfant.js) ; exportés pour les essais, qui
 * comparent la réponse de l'enfant à ce même calcul fait sur place. `options` : le calendrier de la couverture (les
 * essais en donnent un fabriqué) ; `note.provisoire` : le calcul s'est contenté de sa valeur de repli.
 */
export const CALCULS = Object.freeze({
  magasin: (database) => storeStatus({ database }),
  cotes: (database, options, note) => {
    // Comme odds.controller avant le 29/12/2026, à l'identique.
    let summary = { sources: [] };
    let backfill = [];
    try {
      summary = quotesSummary({ database, withQuotes: true });
      backfill = backfillProgress({ database });
    } catch {
      // Base d'avant les cotes gratuites : rien à dire, rien de cassé. Rendu, jamais gardé : la demande suivante refait le
      // calcul, comme avant (où il était refait à chaque demande).
      if (note) note.provisoire = true;
    }
    return { summary, backfill };
  },
  couverture: (database, { calendrier = CALENDAR_FILE } = {}) => getCoverage({ database, calendrier })
});

/** Ce qui, en plus de la base, fait changer chaque résultat (`maintenant` : l'heure de la demande, en ms). */
const ETATS = Object.freeze({
  magasin: { ancienPermis: true, cle: (maintenant) => new Date(maintenant).toISOString().slice(0, 10) },
  cotes: { ancienPermis: false, cle: () => '' },
  couverture: { ancienPermis: false, cle: () => empreinteDuFichier(CALENDAR_FILE) }
});

/** Le fichier tel qu'il est : identifiant, taille, date (un remplacement atomique change l'identifiant). */
function empreinteDuFichier(chemin) {
  try {
    const s = fs.statSync(chemin, { bigint: true });
    return `${s.ino}:${s.size}:${s.mtimeNs}`;
  } catch {
    return 'absent';
  }
}

// ------------------------------------------------------------ un résultat rendu mais jamais gardé

const PROVISOIRE = Symbol('provisoire');

/** Marque un résultat de repli : rendu à la demande, jamais gardé (la marque ne sort pas en JSON). */
export function marquerProvisoire(valeur) {
  if (valeur !== null && typeof valeur === 'object') Object.defineProperty(valeur, PROVISOIRE, { value: true });
  return valeur;
}

export function estProvisoire(valeur) {
  return valeur !== null && typeof valeur === 'object' && valeur[PROVISOIRE] === true;
}

// ------------------------------------------------------------ la version de la base

let lecteur = null; // { chemin, db, version, generation } : une connexion à part, en lecture seule, qui n'écrit jamais.
let generations = 0;

/**
 * La version de la base `chemin` : PRAGMA data_version lu sur la connexion à part — il change à chaque écriture d'une
 * AUTRE connexion (celle du serveur, celle d'un script) ; une instruction seule, qui ne garde jamais le journal ouvert.
 * data_version ne se compare que sur une MÊME connexion : la version porte le numéro de la connexion (une connexion
 * rouverte change donc la clé). Un refus de SQLite : la connexion rouverte une fois ; un second refus est rendu.
 */
export function versionDeLaBase(chemin) {
  for (let essai = 1; ; essai++) {
    try {
      if (lecteur?.chemin !== chemin) {
        fermerLeLecteur();
        lecteur = { chemin, db: new DatabaseSync(chemin, { readOnly: true }), version: null, generation: ++generations };
        // Attente courte : elle tient le serveur (node:sqlite est synchrone), mais un refus passager n'est pas une panne.
        lecteur.db.exec('PRAGMA busy_timeout = 1000');
        lecteur.version = lecteur.db.prepare('PRAGMA data_version');
      }
      return `${lecteur.generation}.${lecteur.version.get().data_version}`;
    } catch (erreur) {
      fermerLeLecteur();
      if (essai >= 2) throw erreur;
    }
  }
}

/** Pour les essais (et un changement de base) : la connexion à part refermée. */
export function fermerLeLecteur() {
  try {
    lecteur?.db.close();
  } catch {
    // déjà fermée
  }
  lecteur = null;
}

// ------------------------------------------------------------ dans un processus à part

/**
 * Le calcul `nom` sur la base `chemin`, dans un PROCESSUS À PART. Rend une promesse de la valeur ; rejette sur l'erreur de
 * l'enfant, s'il s'arrête sans répondre, ou s'il ne répond pas en `delaiMs` (il est alors arrêté). Seule compte la
 * réponse de CE calcul ({ etat: nom, … }) : un autre message de l'enfant est laissé. `module` et `auLancement` : pour les
 * essais seulement (un faux enfant ; voir l'enfant lancé).
 */
export function calculerDansUnEnfant({ nom, chemin, options = {}, delaiMs = DELAI_ETAT_MS, module = ENFANT, auLancement = null }) {
  return new Promise((resolve, reject) => {
    let fini = false;
    let erreurs = '';
    let minuterie = null;
    const finir = (faire) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuterie);
      faire();
    };
    const enfant = fork(module, [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: [...process.execArgv, '--max-old-space-size=512'] });
    minuterie = setTimeout(() => finir(() => {
      try {
        enfant.kill();
      } catch {
        // déjà arrêté
      }
      const duree = delaiMs >= 1000 ? `${Math.round(delaiMs / 1000)} s` : `${delaiMs} ms`;
      reject(new Error(`état « ${nom} » : aucune réponse du calcul à part en ${duree}`));
    }), delaiMs);
    minuterie.unref?.();
    enfant.stderr?.on('data', (d) => {
      erreurs = (erreurs + d).slice(-2000);
    });
    enfant.on('message', (m) => {
      if (m?.etat !== nom) return;
      finir(() => {
        if (Object.hasOwn(m, 'erreur')) reject(new Error(String(m.erreur || `état « ${nom} » : erreur sans message`)));
        else if (Object.hasOwn(m, 'valeur')) resolve(m.provisoire === true ? marquerProvisoire(m.valeur) : m.valeur);
        else reject(new Error(`état « ${nom} » : réponse du calcul à part sans valeur ni erreur`));
      });
    });
    enfant.on('error', (error) => finir(() => reject(error)));
    // 'close' et non 'exit' (correctif du 09/11/2026, bettingMapCalcul) : sous Windows, 'exit' peut arriver AVANT le
    // dernier message de l'enfant ; 'close' n'arrive qu'une fois le canal vidé.
    enfant.on('close', (code, signal) => finir(() => {
      const fin = signal ? `${code}, ${signal}` : code;
      reject(new Error(`état « ${nom} » : calcul à part arrêté sans réponse (code ${fin}) ${erreurs.trim().slice(-300)}`));
    }));
    auLancement?.(enfant);
    enfant.send({ nom, chemin, options });
  });
}

let calculParDefaut = calculerDansUnEnfant;

/** Pour les essais seulement : le calcul employé par les routes ; `null` remet le vrai (l'enfant). */
export function calculerAvec(calculer) {
  calculParDefaut = calculer ?? calculerDansUnEnfant;
}

// ------------------------------------------------------------ gardé tant que la clé ne change pas

const etats = new Map(); // nom → { dernier: { cle, valeur, calculeLe } | null, enCours: { cle, ordre, promesse } | null, echec: { cle, le } | null }

// L'ordre des demandes et des calculs (un compteur, pas l'heure : deux événements tombent souvent dans la même milliseconde).
let ordres = 0;

function etatDe(nom) {
  if (!etats.has(nom)) etats.set(nom, { dernier: null, enCours: null, echec: null });
  return etats.get(nom);
}

/** Pour les essais : tout oublié (et la connexion à part refermée). */
export function oublierLesEtats() {
  etats.clear();
  fermerLeLecteur();
}

function lancer(nom, cle, chemin, calculer, debut) {
  const etat = etatDe(nom);
  const promesse = Promise.resolve()
    .then(() => calculer({ nom, chemin }))
    .then(
      (valeur) => {
        const r = { cle, valeur, calculeLe: new Date(debut).toISOString() };
        // Un résultat de repli est rendu à qui l'attend, jamais gardé.
        if (estProvisoire(valeur)) return r;
        etat.dernier = r;
        etat.echec = null;
        return r;
      },
      (erreur) => {
        etat.echec = { cle, le: new Date().toISOString() };
        console.warn(`[états à part] « ${nom} » : ${erreur?.message ?? erreur}`);
        throw erreur;
      }
    )
    .finally(() => {
      if (etat.enCours?.promesse === promesse) etat.enCours = null;
    });
  // Jamais de rejet « non traité » : « magasin » relance son calcul sans que personne ne l'attende.
  promesse.catch(() => {});
  etat.enCours = { cle, ordre: ++ordres, promesse };
  return promesse;
}

/**
 * L'état `nom` (« magasin », « cotes », « couverture ») : { valeur, calculeLe }. Pour les essais seulement : `calculer`
 * (un faux calcul), `maintenant` (l'horloge), `lireVersion` (la version de la base).
 * Le résultat gardé si la clé n'a pas changé ; sinon le calcul en cours s'il a commencé après cette demande ou pour la
 * même clé ; sinon un calcul neuf. « magasin » rend son dernier résultat sans attendre, et se refait en fond, si ce
 * résultat a moins de 10 minutes et qu'aucun calcul n'a échoué depuis.
 */
export async function lireEtat(nom, { calculer = calculParDefaut, maintenant = Date.now, lireVersion = versionDeLaBase } = {}) {
  const def = ETATS[nom];
  if (!def) throw new Error(`état inconnu : « ${nom} »`);
  // Comme avant : la base ouverte par le serveur (créée avec son schéma si elle n'existait pas encore).
  openDb();
  const chemin = resolveDbPath();
  const etat = etatDe(nom);
  const arrivee = maintenant();
  const ancien = () => {
    const d = etat.dernier;
    if (!def.ancienPermis || !d || etat.echec) return null;
    return arrivee - Date.parse(d.calculeLe) < AGE_MAX_DE_L_ANCIEN_MS ? { valeur: d.valeur, calculeLe: d.calculeLe } : null;
  };
  let cle;
  try {
    cle = `${chemin}|${lireVersion(chemin)}|${def.cle(arrivee)}`;
  } catch (erreur) {
    // La version de la base illisible, même après une réouverture : « magasin » ressert son ancien s'il est récent.
    const a = ancien();
    if (a) return a;
    throw erreur;
  }
  // Après la lecture de la clé : un calcul lancé plus tard a lu une base au moins aussi neuve.
  const ordre = ++ordres;
  for (;;) {
    const dernier = etat.dernier;
    if (dernier && dernier.cle === cle) return { valeur: dernier.valeur, calculeLe: dernier.calculeLe };
    const enCours = etat.enCours;
    const a = ancien();
    if (a) {
      if (!enCours) lancer(nom, cle, chemin, calculer, arrivee);
      return a;
    }
    if (enCours) {
      if (enCours.cle === cle || enCours.ordre > ordre) {
        const r = await enCours.promesse;
        return { valeur: r.valeur, calculeLe: r.calculeLe };
      }
      // Un calcul d'avant cette demande, sur une base qui a changé depuis : il finit (bien ou mal), puis on recommence.
      await enCours.promesse.catch(() => {});
      continue;
    }
    const r = await lancer(nom, cle, chemin, calculer, arrivee);
    return { valeur: r.valeur, calculeLe: r.calculeLe };
  }
}
