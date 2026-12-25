/**
 * joueurs365.js — lot E2b-1 (consigne e2b/consignes/C-1-E2b-1.md ; amendement A du 22/12/2026, qui prime) : une feuille
 * de match 365Scores (`game/?gameId=`) traduite en lignes `players` (forme FotMob), lignes `feuilles_joueurs365`,
 * déroulé, composition et marque ; chaque membre reconnu dans l'effectif FotMob de son club.
 *
 * Module PUR : trois imports seulement ; ni base, ni réseau, ni fichier, ni variable d'environnement, ni horloge (l'heure
 * est donnée par l'appelant), ni hasard ; aucune entrée n'est modifiée. Rien n'est en service (R44) : C-2 l'appellera.
 *
 * Interface (C-1 § 3, amendement A § 3) :
 *   extraireFeuille365(reponse)                    → { ok: true, extrait, texte, sha1 } ou { ok: false, panne: 'forme', motif }
 *   motsDuNom(n, { repli }), cleDuNom(n, { repli }), plier(mot)                                  (R12, R15)
 *   effectifDuClub(lignes, { dateMatch, fusions }) → [{ player_id, name, shirt_number, date }]    (R13)
 *   lireCorrections(liste, fusions = null)         → { parMembre, parAthlete, refusees, fusionsLues } ou { indisponible: true }    (R17)
 *   empreinteDesCorrections(liste, fusions = null) → sha1 du fichier lu et des fusions, ou null      (amendement C, règle 19)
 *   reconnaitre(membre, { dateMatch, effectif, corrections, nomsFotmob, repli })
 *                                                  → { playerId, nom, nomFotmob, voie, sousRegle, raison }    (R14 à R16)
 *   ordreDuCamp(membres)                           → les mêmes, avec `ord`, dans cet ordre               (R4)
 *   traduireFeuille365(extrait, contexte)          → le plan (C-1 § 3)
 *   marqueJoueurs365, aReprendreJoueurs365, motifDeRetrait, classerRangee365, empreinteDeLigne       (R38 à R43)
 * `repli: false` est une option d'essai (T31) : sans la table de repli de R12, sur les deux voies.
 *
 * Les lettres de la table de repli sont bâties par String.fromCharCode, jamais écrites en clair. `pluriel`,
 * `gardiensContredisent` et `jugerLesButeurs` sont RECOPIÉS de scoreAudit.js (l. 184, 191-195, 210-226), au blanc près
 * (T35) ; MINUTES_MAX_JOUEURS_365 recopie dataHealth.js:160.
 */
import { finDeMatch365 } from './finsDeMatch.js';
import { competitionDe365 } from './competitions365.js';
import { createHash } from 'node:crypto';

// ===================================================================================== Constantes (R37, R42, R44)
/** Rien en service en révision 1 (A3.4, A4.1) : la mise en service et le rattrapage sont à C-2 et C-4. */
export const JOUEURS_365_EN_SERVICE = true;
export const RATTRAPAGE_JOUEURS_365_EN_SERVICE = false;
export const MISE_EN_SERVICE_JOUEURS_365 = '2026-12-28';
/** R43 : le premier jour suivi, la borne de la dette, la frontière « courant » (M - 2). */
export const DEBUT_JOUEURS_365 = '2026-11-30';
export const BORNE_DETTE_JOUEURS_365 = '2027-01-28T23:00:00.000Z';
export const FRONTIERE_JOUEURS_365_JOURS = 2;
/** R13 (A9.3) : l'effectif va du match moins 365 jours au 30/11/2026 ; il finit de lui-même le 30/11/2027. */
export const FIN_EFFECTIF_365 = '2026-11-30';
export const FENETRE_EFFECTIF_365_JOURS = 365;
export const FIN_REGLE_EFFECTIF_365 = '2027-11-30';
/** v2 § 6.4, A2.7, A6 : le rythme et la reprise (chiffres du rattrapage : C-4). */
export const FEUILLES_PAR_PASSE_JOUEURS_365 = 20;
export const REQUETES_PAR_JOUR_JOUEURS_365 = 160;
export const ESSAIS_MAX_JOUEURS_365 = 2;
export const DELAI_REPRISE_JOUEURS_365_MS = 86_400_000;
/** D § 2.3 : la garde des extraits (la purge est à C-2). */
export const GARDE_EXTRAITS_365_JOURS = 30;
/** R42 : la révision en cours, la seule permise. */
export const REVISION_JOUEURS_365 = 1;
/** R37 : copie de MINUTES_MAX (dataHealth.js:160), comparée en texte (T35). */
export const MINUTES_MAX_JOUEURS_365 = 150;

/** R15 (outil l. 833-834, rapport l. 263) : retirés des mots avant de chercher le nom de famille, dans cet ordre. */
export const PARTICULES_NOMS_365 = Object.freeze(['de', 'da', 'do', 'dos', 'das', 'del', 'della', 'di', 'van', 'von', 'der', 'den', 'le', 'la', 'el', 'al', 'bin', 'ibn',
  'delle', 'dello', 'degli', 'dalla', 'ter', 'ten', 'vande', 'vanden', 'vander', 'los', 'las', 'du', 'des']);
export const SUFFIXES_NOMS_365 = Object.freeze(['junior', 'jr', 'filho', 'neto', 'sobrinho', 'hijo']);
/** R32 (rapport du 21/12, l. 201) : les colonnes que 365Scores laisserait à un faux zéro ; jamais écrites. */
export const FAUX_ZEROS_JOUEURS_365 = Object.freeze(['shots', 'shots_on_target', 'duels_won', 'duels_total', 'xg', 'xa', 'xgot', 'xg_non_penalty']);
/**
 * Les motifs d'une marque : refus et vides (R20 à R25), retenus (R27 à R29), retraits (R40) ; amendement D, règle 30 : le
 * motif second `passes-discordantes` (un écrit ou un retenu sans passe décisive), à la fin.
 */
export const MOTIFS_JOUEURS_365 = Object.freeze(['feuille-autre', 'hors-champ', 'fin-non-sure', 'fin-differente', 'score-different', 'sans-composition',
  'buts-incomplets', 'deroule-score', 'buts-discordants', 'onze', 'minutes', 'gardiens', 'gardien-non-designe', 'gardien', 'gardien-entre',
  'gardiens-douteux', 'buteur', 'aucun-reconnu', 'controle-du-matin', 'score-corrige', 'fin-changee', 'divergent', 'passes-discordantes']);

const colonne = (nom, id, libelle, lecture, revision) => Object.freeze({ colonne: nom, id, libelle, lecture, revision });
/**
 * R42 (modèle statistiques365.js:61-91) : chaque colonne de `players`, dans l'ordre de la table ; l'identifiant et le
 * libellé de la statistique 365Scores LUE (R34, figés par type ET nom ; null : pas une statistique lue) ; la lecture ;
 * la PREMIÈRE révision qui l'écrit (null : jamais, R32).
 */
export const COLONNES_JOUEURS_365 = Object.freeze([
  colonne('player_id', null, null, 'identite', 1),
  colonne('player_key', null, null, 'identite', 1),
  colonne('name', null, null, 'nom-365', 1),
  colonne('shirt_number', null, null, 'numero-365', 1),
  colonne('starter', null, null, 'statut', 1),
  colonne('subbed_in', null, null, 'remplacement', 1),
  colonne('sub_in_minute', null, null, 'remplacement', 1),
  colonne('sub_out_minute', null, null, 'remplacement', 1),
  colonne('ord', null, null, 'ordre', 1),
  colonne('minutes', null, null, 'calcul', 1),
  colonne('goals', 27, 'Goals', 'deroule', 1),
  colonne('assists', 26, 'Assists', 'deroule', 1),
  colonne('own_goals', null, null, 'deroule', 1),
  colonne('position', null, null, 'poste', 1),
  colonne('goals_conceded', null, null, 'gardiens', 1),
  colonne('key_passes', 46, 'Key Passes', 'entier', 1),
  colonne('recoveries', 86, 'Ball Recovery', 'entier', 1),
  colonne('rating', null, null, null, null),
  colonne('x', null, null, null, null),
  colonne('y', null, null, null, null),
  colonne('yellow_cards', null, null, null, null),
  colonne('red_cards', null, null, null, null),
  colonne('shots', null, null, null, null),
  colonne('shots_on_target', null, null, null, null),
  colonne('duels_won', null, null, null, null),
  colonne('duels_total', null, null, null, null),
  colonne('xg', null, null, null, null),
  colonne('xa', null, null, null, null),
  colonne('xgot', null, null, null, null),
  colonne('goals_prevented', null, null, null, null),
  colonne('xg_non_penalty', null, null, null, null),
  colonne('passes', null, null, null, null),
  colonne('crosses', null, null, null, null),
  colonne('tackles', null, null, null, null)
]);

// ===================================================================================== Petits outils
const CAMPS = Object.freeze(['home', 'away']);
const autreCamp = (side) => (side === 'home' ? 'away' : 'home');
const PROLONGES = Object.freeze(['afterextra', 'afterpenalties']);
/** R3 : les libellés de statut ; « Management » n'est ni membre ni ligne. */
const ROLES = new Map([['Starting', 'titulaire'], ['Substitute', 'remplacant'], ['Missing', 'absent']]);
const ENCADREMENT = 'Management';
/** R2 : les codes de poste de 365Scores. */
const POSTES = new Map([[1, 'Goalkeeper'], [2, 'Defender'], [3, 'Midfielder'], [4, 'Forward']]);
const POSTE_GARDIEN = 1;
/** R34 : les statistiques lues, type → nom, tirées de la table des colonnes. */
const STATS_LUES = new Map(COLONNES_JOUEURS_365.filter((c) => c.id !== null).map((c) => [c.id, c.libelle]));
const typeDe = (nom) => COLONNES_JOUEURS_365.find((c) => c.colonne === nom).id;
const TYPE_BUTS = typeDe('goals');
const TYPE_PASSES = typeDe('assists');
const TYPE_PASSES_CLES = typeDe('key_passes');
const TYPE_RECUPERATIONS = typeDe('recoveries');
/** R33 : « Minutes » (« 90' »), gardée dans minutes_365, jamais écrite dans `players`. */
const TYPE_MINUTES = 30;
/** Les faits de la feuille (D § 2.2) : types et sous-types. */
const FAIT_BUT = 1;
const FAIT_JAUNE = 2;
const FAIT_ROUGE = 3;
const FAIT_PENALTY_MANQUE = 6;
const FAIT_REMPLACEMENT = 1000;
const SOUS_TYPE_CSC = 2;
const SOUS_TYPE_PENALTY = 3;
const SOUS_TYPE_DEUXIEME_JAUNE = 21;
const ETAPE_SEANCE = 11;
/** R33 : la durée, 120 si un fait hors séance passe la 90e. */
const DUREE = 90;
const DUREE_PROLONGEE = 120;
const ETATS_MARQUES = Object.freeze(['ecrit', 'retenu', 'vide', 'refus']);
/** R39 : ces deux refus reviennent aussi dès que la rangée change. */
const MOTIFS_DE_RANGEE = Object.freeze(['score-different', 'fin-differente']);
/** R29 : les écarts de jugerLesButeurs qui retiennent le match. */
const ECARTS_DU_MATIN = Object.freeze(['en-trop', 'contredits', 'incomplets']);
const ID_FOTMOB = /^fotmob-\d+$/;
const JOUR_MS = 86_400_000;

const sha1 = (texte) => createHash('sha1').update(String(texte)).digest('hex');
const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** Un nombre fini (ou son texte), sinon null. */
const nombre = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};
/** Un entier de 0 ou plus (ou son texte), sinon null. */
const entier = (v) => {
  const n = nombre(v);
  return n !== null && Number.isInteger(n) && n >= 0 ? n : null;
};
/** Un jour `AAAA-MM-JJ` qui existe. */
const jourValide = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00.000Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
};
const decalerJour = (s, jours) => new Date(Date.parse(`${s}T00:00:00.000Z`) + jours * JOUR_MS).toISOString().slice(0, 10);
/** M-3 (amendement B § 6, n° 9) : un numéro de maillot, entier de 1 ou plus, des deux côtés. */
const numeroValide = (v) => Number.isInteger(v) && v >= 1;
const lireDansTable = (table, cle) => (table instanceof Map ? table.get(cle) : estObjet(table) && Object.hasOwn(table, cle) ? table[cle] : undefined);
const sansTexte = (etat) => ({ etat, texte: null, sha1: null });
const avecTexte = (valeur) => {
  const texte = JSON.stringify(valeur);
  return { etat: 'ecrit', texte, sha1: sha1(texte) };
};

// ===================================================================================== R12, R15 : les mots d'un nom
// U+0300 à U+036F bâtis par String.fromCharCode, comme l'outil (l. 643-647) ; jamais recopiés.
const MARQUES = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, 'g');
// M4 : la table de repli de ui/src/components/matches/MatchEventList.vue:36-41, chaque lettre bâtie par son code.
const REPLI = [[[0xdf], 'ss'], [[0x131, 0x130], 'i'], [[0xf8, 0xd8], 'o'], [[0x142, 0x141], 'l'], [[0x111, 0x110], 'd'], [[0xe6, 0xc6], 'ae']]
  .map(([codes, par]) => [new RegExp(`[${codes.map((c) => String.fromCharCode(c)).join('')}]`, 'g'), par]);

/** R12 : NFD, marques retirées, table de repli (sauf `repli: false`), minuscules, hors a-z et 0-9 en blanc, découpé. */
export function motsDuNom(n, options = {}) {
  let s = String(n ?? '').normalize('NFD').replace(MARQUES, '');
  if (options?.repli !== false) for (const [re, par] of REPLI) s = s.replace(re, par);
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
}

/** R12 : la clé d'un nom, ses mots triés, joints par un blanc. */
export function cleDuNom(n, options = {}) {
  return motsDuNom(n, options).sort().join(' ');
}

/** R15 : x en ks, puis y en i, puis toute lettre doublée (ou plus) en une seule. Pour comparer, jamais pour écrire. */
export function plier(mot) {
  return String(mot).replace(/x/g, 'ks').replace(/y/g, 'i').replace(/([a-z])\1+/g, '$1');
}

const RETIRES_DU_NOM = new Set([...PARTICULES_NOMS_365, ...SUFFIXES_NOMS_365]);
/** R15 : les mots pliés d'un nom, particules et suffixes retirés. */
const motsPlies = (n, repli) => motsDuNom(n, { repli }).filter((t) => !RETIRES_DU_NOM.has(t)).map(plier);
/** La distance de Levenshtein (insertion, suppression, remplacement d'une lettre : 1 chacun). */
function levenshtein(a, b) {
  let prec = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cour = [i];
    for (let j = 1; j <= b.length; j++) cour[j] = Math.min(prec[j] + 1, cour[j - 1] + 1, prec[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prec = cour;
  }
  return prec[b.length];
}
/** Le dernier mot de deux lettres ou plus (un mot d'une lettre est une initiale). */
const dernierMot = (X) => {
  for (let i = X.length - 1; i >= 0; i--) if (X[i].length > 1) return X[i];
  return null;
};
/** R15 : le dernier mot du membre s'il est parmi ceux du joueur, sinon celui du joueur s'il est parmi ceux du membre. */
function nomDeFamille(A, B) {
  const a = dernierMot(A);
  if (a !== null && B.includes(a)) return a;
  const b = dernierMot(B);
  if (b !== null && A.includes(b)) return b;
  return null;
}
const sansLePremier = (X, w) => {
  const i = X.indexOf(w);
  return i < 0 ? [...X] : [...X.slice(0, i), ...X.slice(i + 1)];
};
/** R15 : la sous-règle des prénoms (le premier mot restant de chaque côté), ou null s'ils ne sont pas compatibles. */
function prenomsCompatibles(A2, B2) {
  if (!A2.length || !B2.length) return 'mononyme';
  const a = A2[0];
  const b = B2[0];
  if (a === b) return 'a';
  const [court, long] = a.length <= b.length ? [a, b] : [b, a];
  if (court.length >= 3 && long.startsWith(court)) return 'b';
  if (court.length === 1 && long[0] === court) return 'c';
  if (a.length >= 5 && b.length >= 5 && levenshtein(a, b) === 1) return 'd';
  return null;
}

// ===================================================================================== R13 : l'effectif
/** Les fusions de l'annuaire, chaînes suivies jusqu'au bout (modèle lectureDesJoueurs.js:26-44 ; une boucle reste en place). */
function fusionsResolues(fusions) {
  const brut = new Map();
  const paires = fusions instanceof Map ? [...fusions] : estObjet(fusions) ? Object.entries(fusions) : [];
  for (const [de, vers] of paires) if (typeof de === 'string' && ID_FOTMOB.test(de) && typeof vers === 'string' && ID_FOTMOB.test(vers)) brut.set(de, vers);
  const out = new Map();
  for (const de of brut.keys()) {
    let vers = brut.get(de);
    const vus = new Set([de]);
    while (brut.has(vers) && !vus.has(vers)) {
      vus.add(vers);
      vers = brut.get(vers);
    }
    out.set(de, vers);
  }
  return out;
}

/**
 * R13 : les lignes FotMob du club (`{ player_id, name, shirt_number, date }`), du match moins 365 jours au 30/11/2026,
 * fusions appliquées ; une entrée par joueur final, sa ligne la plus récente (égalité : la première), dans l'ordre de
 * la première ligne gardée. Une ligne hors de `fotmob-N` ou sans jour lisible est écartée.
 */
export function effectifDuClub(lignes, { dateMatch, fusions } = {}) {
  if (!Array.isArray(lignes) || !jourValide(dateMatch)) return [];
  const debut = decalerJour(dateMatch, -FENETRE_EFFECTIF_365_JOURS);
  const vers = fusionsResolues(fusions);
  const parJoueur = new Map();
  const numeros = new Map();
  for (const l of lignes) {
    if (!estObjet(l) || typeof l.player_id !== 'string' || !ID_FOTMOB.test(l.player_id) || !jourValide(l.date)) continue;
    if (l.date < debut || l.date > FIN_EFFECTIF_365) continue;
    const id = vers.get(l.player_id) ?? l.player_id;
    const avant = parJoueur.get(id);
    if (!avant || l.date > avant.date) parJoueur.set(id, { player_id: id, name: l.name ?? null, date: l.date });
    const numero = numeros.get(id);
    if (numeroValide(l.shirt_number) && (!numero || l.date > numero.date)) numeros.set(id, { valeur: l.shirt_number, date: l.date });
  }
  // M-4 (amendement B § 6, n° 14) : le numéro est le dernier numéro VALIDE du joueur ; une ligne sans numéro ne l'efface pas.
  return [...parJoueur.values()].map((j) => ({ player_id: j.player_id, name: j.name, shirt_number: numeros.get(j.player_id)?.valeur ?? null, date: j.date }));
}

// ===================================================================================== R17 : le fichier de corrections
const CLES_ATHLETE = Object.freeze(['athleteId', 'playerId', 'raison', 'le']);
const CLES_MEMBRE = Object.freeze(['matchKey', 'side', 'membreId', 'playerId', 'raison', 'le']);
const CLES_ALIAS = Object.freeze(['athleteId', 'memeQue', 'raison', 'le']);
const aLesCles = (e, cles) => Object.keys(e).length === cles.length && cles.every((k) => Object.hasOwn(e, k));
const entierPositif = (v) => Number.isSafeInteger(v) && v > 0;
const cibleLisible = (v) => v === null || (typeof v === 'string' && ID_FOTMOB.test(v));
const cleDuMembre = (matchKey, side, membreId) => `${matchKey}|${side}|${membreId}`;

/** La forme d'une entrée (R17) : { sorte, cle, valeur }, ou null (forme inconnue). Direct et alias partagent la clé athleteId. */
function formeDe(e) {
  if (!estObjet(e) || typeof e.raison !== 'string' || e.raison.trim() === '' || typeof e.le !== 'string' || !Number.isFinite(Date.parse(e.le))) return null;
  if (aLesCles(e, CLES_ATHLETE) && entierPositif(e.athleteId) && cibleLisible(e.playerId)) return { sorte: 'athlete', cle: `athlete|${e.athleteId}`, valeur: `joueur|${e.playerId}` };
  if (aLesCles(e, CLES_ALIAS) && entierPositif(e.athleteId) && entierPositif(e.memeQue)) return { sorte: 'alias', cle: `athlete|${e.athleteId}`, valeur: `alias|${e.memeQue}` };
  if (aLesCles(e, CLES_MEMBRE) && typeof e.matchKey === 'string' && e.matchKey !== '' && CAMPS.includes(e.side) && entierPositif(e.membreId) && cibleLisible(e.playerId)) {
    return { sorte: 'membre', cle: `membre|${cleDuMembre(e.matchKey, e.side, e.membreId)}`, valeur: `joueur|${e.playerId}` };
  }
  return null;
}

/**
 * R17 : l'index du fichier fait à la main. Refusées, avec leur motif, dans l'ordre du fichier : forme inconnue ; clé en
 * double à deux valeurs (toutes ses entrées ; à la même valeur, gardée une fois) ; deux athleteId directs au même
 * fotmob-N (les deux) ; alias vers soi, alias d'alias, alias sans entrée directe en face. Pas une liste : indisponible.
 * I-1 (amendement B § 6, n° 3) : `fusions` (facultatif, celles de l'annuaire) remplace chaque lien par son identifiant
 * FINAL avant tout compte (doublon, `meme-joueur`) ; une entrée refusée est rendue telle que le fichier l'écrit.
 */
export function lireCorrections(liste, fusions = null) {
  if (!Array.isArray(liste)) return { indisponible: true };
  const finaux = fusionsResolues(fusions);
  const finale = (e) => (estObjet(e) && finaux.has(e.playerId) ? { ...e, playerId: finaux.get(e.playerId) } : e);
  const refus = [];
  const refuser = (v, motif) => refus.push({ i: v.i, entree: v.o, motif });
  const lues = [];
  liste.forEach((o, i) => {
    const e = finale(o);
    const forme = formeDe(e);
    if (forme) lues.push({ i, e, o, ...forme });
    else refus.push({ i, entree: o, motif: 'forme-inconnue' });
  });
  const parCle = new Map();
  for (const v of lues) {
    if (!parCle.has(v.cle)) parCle.set(v.cle, []);
    parCle.get(v.cle).push(v);
  }
  const uniques = [];
  for (const groupe of parCle.values()) {
    if (new Set(groupe.map((v) => v.valeur)).size > 1) for (const v of groupe) refuser(v, 'cle-en-double');
    else uniques.push(groupe[0]);
  }
  const directs = uniques.filter((v) => v.sorte === 'athlete');
  // Amendement E, règle 32 : les clés athlete|N des formes inconnues, lues par cleDuRefus (comme cleBloquee) ; le direct
  // d'une clé bloquée n'est pas gardé (ni refusé, ni ôté du compte meme-joueur) : son alias devient alias-sans-direct.
  const bloques = new Set(refus.filter((v) => v.motif === 'forme-inconnue').map(cleDuRefus));
  const vers = new Map();
  for (const v of directs) if (v.e.playerId !== null) vers.set(v.e.playerId, (vers.get(v.e.playerId) ?? 0) + 1);
  const directsGardes = new Map();
  for (const v of directs) {
    if (v.e.playerId !== null && vers.get(v.e.playerId) > 1) refuser(v, 'meme-joueur');
    else if (!bloques.has(v.cle)) directsGardes.set(v.e.athleteId, v.e.playerId);
  }
  const parAthlete = new Map([...directsGardes].map(([athleteId, playerId]) => [athleteId, { playerId, par: 'athlete' }]));
  const alias = uniques.filter((v) => v.sorte === 'alias');
  const sontAlias = new Set(alias.map((v) => v.e.athleteId));
  for (const v of alias) {
    if (v.e.memeQue === v.e.athleteId) refuser(v, 'alias-vers-soi');
    else if (directsGardes.has(v.e.memeQue)) parAthlete.set(v.e.athleteId, { playerId: directsGardes.get(v.e.memeQue), par: 'alias' });
    else refuser(v, sontAlias.has(v.e.memeQue) ? 'alias-d-alias' : 'alias-sans-direct');
  }
  const parMembre = new Map(uniques.filter((v) => v.sorte === 'membre').map((v) => [cleDuMembre(v.e.matchKey, v.e.side, v.e.membreId), { playerId: v.e.playerId, par: 'membre' }]));
  // Amendement C, règle 16 : les fusions de la lecture (vide sans fusions), comparées à celles du contexte à la traduction.
  return { parMembre, parAthlete, refusees: refus.sort((a, b) => a.i - b.i).map(({ entree, motif }) => ({ entree, motif })), fusionsLues: finaux };
}

/** Amendement C, règle 19 : une valeur aux clés triées à toute profondeur (le texte canonique de l'empreinte). */
const canonique = (v) => (Array.isArray(v) ? v.map(canonique) : estObjet(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonique(v[k])])) : v);

/**
 * Amendement C, règle 19 (décision 3) : le sha1 du fichier lu et des fusions. Texte canonique : les entrées dans l'ordre
 * du fichier, clés triées à toute profondeur, puis les paires de `fusionsResolues(fusions)` triées par clé. Non-liste : null.
 */
export function empreinteDesCorrections(liste, fusions = null) {
  if (!Array.isArray(liste)) return null;
  const paires = [...fusionsResolues(fusions)].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return sha1(JSON.stringify({ entrees: liste.map(canonique), fusions: paires }));
}

/** Amendement C, règle 16 : deux Map de fusions aux mêmes paires, l'ordre sans effet. */
const memesFusions = (a, b) => a.size === b.size && [...a].every(([de, vers]) => b.get(de) === vers);

// ===================================================================================== R14 à R16, R19 : reconnaître un membre
const indexLisible = (c) => estObjet(c) && c.indisponible !== true && c.parMembre instanceof Map && c.parAthlete instanceof Map && Array.isArray(c.refusees);

/**
 * I-2 (amendement B § 6, n° 4) : une entrée refusée dont la clé se lit bloque cette clé. Amendement C, règle 18 : une
 * forme inconnue dont l'athleteId se lit (par `entier`, texte compris) et vaut 1 ou plus bloque `athlete|N` ; rien d'autre.
 */
function cleDuRefus(v) {
  const forme = formeDe(v?.entree);
  if (forme) return forme.cle;
  const athlete = v?.motif === 'forme-inconnue' && estObjet(v.entree) ? entier(v.entree.athleteId) : null;
  return athlete !== null && athlete >= 1 ? `athlete|${athlete}` : null;
}
const cleBloquee = (corrections, cle) => corrections.refusees.some((v) => cleDuRefus(v) === cle);
const LIEN_REFUSE = Object.freeze({ playerId: null, par: 'refuse' });

/**
 * R14 : le lien du fichier, la forme membre d'abord, puis l'athleteId (direct ou alias) ; null sans lien. I-2 : une clé
 * bloquée par une entrée refusée rend LIEN_REFUSE (le membre n'est pas reconnu, sans retour à la règle).
 */
function lienDuFichier(membre, corrections) {
  const parMembre = corrections.parMembre.get(cleDuMembre(membre?.matchKey, membre?.side, membre?.id));
  if (parMembre) return parMembre;
  if (cleBloquee(corrections, `membre|${cleDuMembre(membre?.matchKey, membre?.side, membre?.id)}`)) return LIEN_REFUSE;
  if (cleBloquee(corrections, `athlete|${entier(membre?.athleteId)}`)) return LIEN_REFUSE;
  const athlete = entier(membre?.athleteId);
  return athlete === null ? null : corrections.parAthlete.get(athlete) ?? null;
}

/** R16 : le nom FotMob d'un lien du fichier, celui de l'effectif, sinon celui de `nomsFotmob` (Map ou objet). */
function nomDuJoueur(playerId, effectif, nomsFotmob) {
  const ligne = effectif.find((j) => j.player_id === playerId);
  if (ligne && typeof ligne.name === 'string' && ligne.name !== '') return ligne.name;
  const nom = lireDansTable(nomsFotmob, playerId);
  return typeof nom === 'string' && nom !== '' ? nom : null;
}

/**
 * R14 à R16 (amendement A) : le fichier, puis la voie « nom » (même cle, repli compris), puis la voie
 * « numero-nom-prenom » (même numéro, nom de famille commun, prénoms compatibles). `nom` est toujours le nom 365 ;
 * `nomFotmob` celui du joueur relié. Un non-reconnu porte la PREMIÈRE raison qui vaut (outil l. 2423-2424) ; `dateMatch`
 * est sans effet (T70). Sans athleteId, seule la forme membre du fichier peut s'appliquer (R19, v2 § 3.4.7).
 */
export function reconnaitre(membre, contexte = {}) {
  const ctx = estObjet(contexte) ? contexte : {};
  const repli = ctx.repli !== false;
  const nom = membre?.name ?? null;
  const rien = (raison) => ({ playerId: null, nom, nomFotmob: null, voie: null, sousRegle: null, raison });
  const relie = (playerId, nomFotmob, voie, sousRegle = null) => ({ playerId, nom, nomFotmob, voie, sousRegle, raison: null });
  if (!indexLisible(ctx.corrections)) return rien('corrections-indisponibles');
  const effectif = Array.isArray(ctx.effectif) ? ctx.effectif.filter(estObjet) : [];
  const lien = lienDuFichier(membre, ctx.corrections);
  if (lien) {
    if (lien.par === LIEN_REFUSE.par) return rien('fichier-refuse');
    if (lien.playerId === null) return rien('fichier-sans-joueur');
    const nomFotmob = nomDuJoueur(lien.playerId, effectif, ctx.nomsFotmob);
    return nomFotmob === null ? rien('lien-sans-nom') : relie(lien.playerId, nomFotmob, 'main');
  }
  if (!effectif.length) return rien('effectif-vide');
  const cle = cleDuNom(nom, { repli });
  if (cle !== '') {
    const memeCle = effectif.filter((j) => cleDuNom(j.name, { repli }) === cle);
    if (memeCle.length === 1) return relie(memeCle[0].player_id, memeCle[0].name ?? null, 'nom');
  }
  const numero = membre?.jerseyNumber;
  if (!Number.isInteger(numero)) return rien('sans-numero');
  if (numero < 1) return rien('sans-numero');
  const auNumero = effectif.filter((j) => j.shirt_number === numero);
  if (!auNumero.length) return rien('aucun-candidat');
  const A = motsPlies(nom, repli);
  const examen = auNumero.map((j) => {
    const B = motsPlies(j.name, repli);
    const famille = nomDeFamille(A, B);
    return { j, famille, sousRegle: famille === null ? null : prenomsCompatibles(sansLePremier(A, famille), sansLePremier(B, famille)) };
  });
  const compatibles = examen.filter((y) => y.sousRegle !== null);
  if (compatibles.length === 1) return relie(compatibles[0].j.player_id, compatibles[0].j.name ?? null, 'numero-nom-prenom', compatibles[0].sousRegle);
  if (compatibles.length > 1) return rien('plusieurs-compatibles');
  return rien(examen.some((y) => y.famille !== null) ? 'prenom-incompatible' : 'sans-nom-de-famille');
}

// ===================================================================================== R1 : l'extrait
const forme = (motif) => ({ ok: false, panne: 'forme', motif });
const membreDeLExtrait = (lm, side, rang, fiche) => ({
  id: lm.id,
  side,
  rang,
  athleteId: fiche?.athleteId ?? null,
  name: fiche?.name ?? null,
  jerseyNumber: fiche?.jerseyNumber ?? null,
  status: lm.status ?? null,
  statusText: lm.statusText ?? null,
  positionId: estObjet(lm.position) ? lm.position.id ?? null : null,
  formationId: estObjet(lm.formation) ? lm.formation.id ?? null : null,
  yardFormation: estObjet(lm.yardFormation)
    ? { line: lm.yardFormation.line ?? null, fieldPosition: lm.yardFormation.fieldPosition ?? null, fieldLine: lm.yardFormation.fieldLine ?? null, fieldSide: lm.yardFormation.fieldSide ?? null }
    : null,
  ranking: lm.ranking ?? null,
  stats: Array.isArray(lm.stats) ? lm.stats.filter(estObjet).map((s) => ({ type: s.type ?? null, name: s.name ?? null, value: s.value ?? null })) : [],
  substitution: estObjet(lm.substitution)
    ? { playerId: lm.substitution.playerId ?? null, time: lm.substitution.time ?? null, type: lm.substitution.type ?? null, status: lm.substitution.status ?? null, eventOrder: lm.substitution.eventOrder ?? null }
    : null,
  nationalId: lm.nationalId ?? null
});
const faitDeLExtrait = (e) => ({
  competitorId: e.competitorId ?? null,
  stageId: e.stageId ?? null,
  order: e.order ?? null,
  gameTime: e.gameTime ?? null,
  addedTime: e.addedTime ?? null,
  playerId: e.playerId ?? null,
  extraPlayers: Array.isArray(e.extraPlayers) ? [...e.extraPlayers] : null,
  eventType: estObjet(e.eventType)
    ? { id: e.eventType.id ?? null, name: e.eventType.name ?? null, subTypeId: e.eventType.subTypeId ?? null, subTypeName: e.eventType.subTypeName ?? null }
    : null
});

/**
 * B1 (amendement B § 3) : le poste exact de l'encadrement, { id: 0, name: 'Management' } ; un membre à ce poste, quel que
 * soit son statut (« Missing » compris : un entraîneur suspendu), est hors de l'extrait et ne change pas `entraineur`.
 */
const encadrement = (p) => estObjet(p) && p.id === 0 && p.name === ENCADREMENT;

/**
 * R1 : ce que la traduction lit de la réponse (`donnees` de client.feuille()), clés en ordre fixe : même réponse, même
 * sha1. Les membres « Management » ne sont que le nom de l'entraîneur ; les faits de la séance (stageId 11) sont ôtés ;
 * `fin` = finDeMatch365 sur la feuille entière, gardée telle quelle. Sans `game`, `game.members` ou `lineups.members`
 * d'un camp : panne `forme`, sans extrait.
 */
export function extraireFeuille365(reponse) {
  const game = estObjet(reponse) ? reponse.game : null;
  if (!estObjet(game)) return forme('sans-game');
  if (!Array.isArray(game.members)) return forme('sans-members');
  const comps = { home: game.homeCompetitor, away: game.awayCompetitor };
  for (const side of CAMPS) {
    const liste = comps[side]?.lineups?.members;
    if (!Array.isArray(liste)) return forme('sans-lineups');
    if (!liste.every((lm) => estObjet(lm) && Number.isSafeInteger(lm.id))) return forme('membre-illisible');
  }
  let fin;
  try {
    fin = finDeMatch365(game);
  } catch {
    return forme('fin-illisible');
  }
  const fiches = new Map();
  for (const mb of game.members) if (estObjet(mb) && mb.id !== null && mb.id !== undefined && !fiches.has(mb.id)) fiches.set(mb.id, mb);
  const evenements = Array.isArray(game.events) ? game.events.filter(estObjet) : [];
  // Amendement C, règle 24 : les entrants d'un fait 1000 hors séance ; un encadré au statut « Starting », ou
  // « Substitute » entré (ce fait, ou l'objet `substitution`, comme lireExtrait), est en jeu.
  const entresParFait = new Set(evenements.filter((e) => Number(e.stageId) !== ETAPE_SEANCE && nombre(e.eventType?.id) === FAIT_REMPLACEMENT).map((e) => e.playerId));
  const enJeu = (lm) => lm.statusText === 'Starting' || (lm.statusText === 'Substitute' && (entresParFait.has(lm.id) || estObjet(lm.substitution)));
  const camps = {};
  for (const side of CAMPS) {
    const comp = comps[side];
    const membres = [];
    const encadresEnJeu = [];
    let entraineur = null;
    comp.lineups.members.forEach((lm, rang) => {
      const fiche = fiches.get(lm.id) ?? null;
      if (lm.statusText === ENCADREMENT) {
        if (entraineur === null && typeof fiche?.name === 'string' && fiche.name !== '') entraineur = fiche.name;
        return;
      }
      if (encadrement(lm.position)) {
        // Amendement C, règle 24 : la trace d'un encadré en jeu (refus `onze`) ; autre statut : B1 tel quel.
        if (enJeu(lm)) encadresEnJeu.push(lm.id);
        return;
      }
      membres.push(membreDeLExtrait(lm, side, rang, fiche));
    });
    // Amendement C, règle 24 : la clé `encadresEnJeu` seulement si la trace existe (sans elle, extrait inchangé à l'octet).
    camps[side] = { id: comp.id ?? null, nom: comp.name ?? null, formation: comp.lineups.formation ?? null, entraineur, membres, ...(encadresEnJeu.length ? { encadresEnJeu } : {}) };
  }
  const faits = evenements.filter((e) => Number(e.stageId) !== ETAPE_SEANCE).map(faitDeLExtrait);
  const texte = JSON.stringify({ gameId: game.id ?? null, competitionId: game.competitionId ?? null, camps, faits, fin });
  return { ok: true, extrait: JSON.parse(texte), texte, sha1: sha1(texte) };
}

const extraitLisible = (ex) => estObjet(ex) && estObjet(ex.camps) && estObjet(ex.fin) && Array.isArray(ex.faits) && ex.faits.every(estObjet)
  && CAMPS.every((s) => estObjet(ex.camps[s]) && Array.isArray(ex.camps[s].membres) && ex.camps[s].membres.every((m) => estObjet(m) && Number.isSafeInteger(m.id)));

// ===================================================================================== R4 : l'ordre
const comparer = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b);
const cleDOrdre = (m) => [nombre(m.yardFormation?.line), nombre(m.yardFormation?.fieldSide), Number.isInteger(m.jerseyNumber) ? m.jerseyNumber : null, nombre(m.rang)];
/**
 * R4 : le gardien désigné (le seul titulaire au code 1), puis les titulaires, les entrants, le banc, les absents ; dans
 * chaque groupe, `yardFormation.line`, puis `fieldSide`, le numéro, le rang ; une valeur absente après les présentes.
 */
function rangerLesMembres(xs) {
  const gardiens = xs.filter((x) => x.titulaire && x.posteId === POSTE_GARDIEN);
  const designe = gardiens.length === 1 ? gardiens[0] : null;
  const groupe = (x) => (x === designe ? 0 : x.titulaire ? 1 : x.entre ? 2 : x.remplacant ? 3 : 4);
  return xs
    .map((x, i) => ({ x, g: groupe(x), k: cleDOrdre(x.m), i }))
    .sort((a, b) => a.g - b.g || comparer(a.k[0], b.k[0]) || comparer(a.k[1], b.k[1]) || comparer(a.k[2], b.k[2]) || comparer(a.k[3], b.k[3]) || a.i - b.i)
    .map((y) => y.x);
}

/** R4 : les membres d'un camp (forme de l'extrait), avec `ord`, dans l'ordre ; `entre` (booléen) si l'appelant le sait. */
export function ordreDuCamp(membres) {
  if (!Array.isArray(membres)) return [];
  const xs = membres.filter(estObjet).map((m) => {
    const role = ROLES.get(m.statusText) ?? null;
    const entre = role === 'remplacant' && (typeof m.entre === 'boolean' ? m.entre : estObjet(m.substitution));
    return { m, titulaire: role === 'titulaire', remplacant: role === 'remplacant', entre, posteId: m.positionId ?? null };
  });
  return rangerLesMembres(xs).map((x, ord) => ({ ...x.m, ord }));
}

// ===================================================================================== Copies de scoreAudit.js (R29, T35)
// Copie de scoreAudit.js:184.
const pluriel = (n, un, plusieurs) => `${n} ${Math.abs(n) > 1 ? plusieurs : un}`;
// Copie de scoreAudit.js:191-195, au blanc près.
function gardiensContredisent(gardiens, marques) {
  if (!gardiens?.keepers) return false;
  if (gardiens.conceded < marques && gardiens.gkSorti > 0 && gardiens.gkJoue <= 1) return false;
  return gardiens.conceded !== marques;
}
// Copie de scoreAudit.js:210-226 (sans `export`), au blanc près.
function jugerLesButeurs({ marques, credites, cscAdverses = 0, gardiensAdverses = null, equipe = null }) {
  const manque = marques - credites - cscAdverses;
  if (manque === 0) return { ecart: null, manque, detail: null };
  if (manque < 0) return { ecart: 'en-trop', manque, detail: `${credites} buts crédités aux joueurs (+ ${cscAdverses} csc adverses) pour un score de ${marques} : buteur en trop` };
  if (manque === 1) return { ecart: 'csc-non-releve', manque, detail: null };
  if (gardiensContredisent(gardiensAdverses, marques)) {
    return {
      ecart: 'contredits',
      manque,
      detail: `${pluriel(credites, 'but crédité', 'buts crédités')} aux joueurs (+ ${pluriel(cscAdverses, 'csc adverse', 'csc adverses')}) pour un score de ${marques} (${manque} sans buteur), et les gardiens adverses en encaissent ${gardiensAdverses.conceded} : le score lui-même ne colle pas`
    };
  }
  const attribues = credites + cscAdverses;
  const avecButeur = attribues === 0 ? 'aucun n’a de buteur' : attribues === 1 ? 'un seul a un buteur' : `${attribues} seulement ont un buteur`;
  const csc = cscAdverses > 0 ? ` (dont ${cscAdverses} contre son camp)` : '';
  return { ecart: 'incomplets', manque, detail: `buteurs absents ou incomplets chez la source : ${equipe ?? 'l’équipe'} marque ${pluriel(marques, 'but', 'buts')}, ${avecButeur}${csc}` };
}

// ===================================================================================== La lecture de l'extrait (R5 à R8, R30, R33)
/**
 * R34 (question 5 du rapport) : « Goals » d'un tireur de penalty s'écrit « 1(1Pk) » chez 365Scores (un but, dont un
 * penalty ; 39 fois dans 36 des 164 feuilles gardées, aucune autre forme) : pour le type 27 seul, cette forme est lue
 * aussi, et ses penalties sont comparés au déroulé comme ses buts (R25 `buts-discordants`).
 */
const BUTS_DONT_PENALTIES = /^(\d+)\((\d+)Pk\)$/;
const PENALTIES_LUS = 'penalties';
/** R34 : les statistiques lues d'un membre, type → entier ; null si l'une est renommée, illisible ou en double. */
function statistiquesLues(m) {
  const lues = new Map();
  for (const s of Array.isArray(m.stats) ? m.stats : []) {
    const type = nombre(s?.type);
    if (!STATS_LUES.has(type)) continue;
    if (lues.has(type) || s.name !== STATS_LUES.get(type)) return null;
    const texte = String(s.value);
    const dont = type === TYPE_BUTS ? BUTS_DONT_PENALTIES.exec(texte) : null;
    if (dont) {
      lues.set(type, Number(dont[1]));
      lues.set(PENALTIES_LUS, Number(dont[2]));
    } else if (/^\d+$/.test(texte)) lues.set(type, Number(texte));
    else return null;
  }
  return lues;
}

/**
 * Les faits (buts, cartons, remplacements, penalties manqués), dans l'ordre de l'extrait, et chaque membre : rôle, poste,
 * entrée, sortie (titulaire remplacé sans fait 1000 : la composition de son entrant, R7), rouges, minutes (R33).
 */
function lireExtrait(ex) {
  const idCamp = { home: nombre(ex.camps.home.id), away: nombre(ex.camps.away.id) };
  const coteDe = (cid) => {
    const n = nombre(cid);
    return n === null ? null : n === idCamp.home ? 'home' : n === idCamp.away ? 'away' : null;
  };
  const buts = [];
  const cartons = [];
  const remplacements = [];
  const manques = [];
  const lus = [];
  for (const e of ex.faits) {
    const type = nombre(e.eventType?.id);
    const sous = nombre(e.eventType?.subTypeId);
    const fait = { minute: Number(e.gameTime) || 0, ajout: Number(e.addedTime) || 0, ordre: nombre(e.order), cote: coteDe(e.competitorId), joueur: e.playerId ?? null, autres: Array.isArray(e.extraPlayers) ? e.extraPlayers : [], f: e };
    if (type === FAIT_BUT) {
      const csc = sous === SOUS_TYPE_CSC || /own\s*goal/i.test(String(e.eventType?.subTypeName ?? ''));
      buts.push(Object.assign(fait, { genre: 'but', csc, penalty: !csc && sous === SOUS_TYPE_PENALTY }));
    } else if (type === FAIT_JAUNE || type === FAIT_ROUGE) {
      cartons.push(Object.assign(fait, { genre: 'carton', carte: type === FAIT_JAUNE ? 'yellow' : sous === SOUS_TYPE_DEUXIEME_JAUNE ? 'yellowred' : 'red' }));
    } else if (type === FAIT_REMPLACEMENT) {
      remplacements.push(Object.assign(fait, { genre: 'remplacement', entrant: e.playerId ?? null, sortant: fait.autres[0] ?? null }));
    } else if (type === FAIT_PENALTY_MANQUE) {
      manques.push(Object.assign(fait, { genre: 'manque' }));
    } else continue;
    lus.push(fait);
  }
  const duree = ex.faits.some((e) => Number(e.gameTime) > DUREE) ? DUREE_PROLONGEE : DUREE;
  const camps = {};
  for (const side of CAMPS) {
    camps[side] = ex.camps[side].membres.map((m) => {
      const role = ROLES.get(m.statusText) ?? null;
      const remplacant = role === 'remplacant';
      const sub = estObjet(m.substitution) ? m.substitution : null;
      const entreeFait = remplacant ? remplacements.find((r) => r.entrant === m.id) ?? (sub ? { minute: Number(sub.time) || 0, ajout: 0, ordre: nombre(sub.eventOrder) } : null) : null;
      const rouges = cartons.filter((k) => k.joueur === m.id && k.carte !== 'yellow');
      return {
        m, side, id: m.id, role, titulaire: role === 'titulaire', remplacant, absent: role === 'absent', entre: remplacant && entreeFait !== null,
        entreeFait, sortieFait: remplacements.find((r) => r.sortant === m.id) ?? null, rougeFait: rouges[0] ?? null, rouges: rouges.length,
        posteId: m.positionId ?? null, lues: statistiquesLues(m), entreA: null, sortiA: null, minutes: null, ord: null, r: null
      };
    });
  }
  for (const side of CAMPS) {
    for (const x of camps[side]) {
      if (!x.titulaire || x.sortieFait) continue;
      const y = camps[side].find((z) => z.entre && estObjet(z.m.substitution) && z.m.substitution.playerId === x.id);
      if (y) x.sortieFait = y.entreeFait;
    }
    for (const x of camps[side]) {
      x.entreA = x.entreeFait ? x.entreeFait.minute : null;
      x.sortiA = x.sortieFait ? x.sortieFait.minute : null;
      x.minutes = x.titulaire ? x.sortiA ?? duree : x.entre ? Math.max(0, duree - (x.entreA ?? duree)) : null;
    }
  }
  const tous = [...camps.home, ...camps.away];
  const parId = new Map();
  for (const x of tous) if (!parId.has(x.id)) parId.set(x.id, x);
  const idsDuCamp = { home: new Set(camps.home.map((x) => x.id)), away: new Set(camps.away.map((x) => x.id)) };
  // Amendement C, règle 24 : la trace des encadrés en jeu, des deux camps (une valeur hors liste compte pour une).
  const encadresEnJeu = CAMPS.flatMap((s) => (Object.hasOwn(ex.camps[s], 'encadresEnJeu') ? [].concat(ex.camps[s].encadresEnJeu) : []));
  return { camps, tous, parId, idsDuCamp, buts, cartons, remplacements, manques, lus, duree, encadresEnJeu };
}

const aJoue = (x) => x.titulaire || x.entre;
const butsDu = (f, x) => f.buts.filter((b) => !b.csc && b.joueur === x.id).length;
const passesDu = (f, x) => f.buts.filter((b) => !b.csc && b.autres[0] === x.id).length;
const cscDu = (f, x) => f.buts.filter((b) => b.csc && b.joueur === x.id).length;
const penaltiesDu = (f, x) => f.buts.filter((b) => b.penalty && b.joueur === x.id).length;
const minutes365 = (x) => {
  const s = (Array.isArray(x.m.stats) ? x.m.stats : []).find((y) => nombre(y?.type) === TYPE_MINUTES);
  const lu = s ? /^(\d+)'?$/.exec(String(s.value ?? '')) : null;
  return lu ? Number(lu[1]) : null;
};

/** R30 : a après b ? true, false, ou null si même minute, même temps ajouté et l'ordre des faits ne tranche pas. */
const apres = (a, b) => {
  if (a.minute !== b.minute) return a.minute > b.minute;
  if (a.ajout !== b.ajout) return a.ajout > b.ajout;
  if (a.ordre == null || b.ordre == null || a.ordre === b.ordre) return null;
  return a.ordre > b.ordre;
};
const premierDe = (a, b) => (!a ? b : !b ? a : apres(a, b) === true ? b : a);
/**
 * R30 : chaque gardien au code 1 qui a joué prend les buts crédités à l'adversaire entre son entrée (titulaire : le
 * début) et sa sortie (remplacement ou rouge) ; un but que deux gardiens prennent, ou qu'une égalité laisse en doute :
 * `douteux` (M16). Séance exclue (l'extrait ne l'a pas).
 */
function gardiensDuCamp(f, side) {
  const lignes = f.camps[side].filter((x) => aJoue(x) && x.posteId === POSTE_GARDIEN).map((x) => ({ x, debut: x.titulaire ? null : x.entreeFait, fin: premierDe(x.sortieFait, x.rougeFait), encaisses: 0 }));
  let douteux = 0;
  for (const b of f.buts.filter((y) => y.cote !== null && y.cote !== side)) {
    let doute = false;
    const sur = [];
    for (const l of lignes) {
      const a1 = l.debut ? apres(b, l.debut) : true;
      const a2 = l.fin ? apres(l.fin, b) : true;
      if (a1 === null || a2 === null) {
        doute = true;
        continue;
      }
      if (a1 && a2) sur.push(l);
    }
    if (doute || sur.length > 1) douteux++;
    else if (sur.length === 1) sur[0].encaisses++;
  }
  return { lignes, douteux };
}
/** R25 `gardiens` : l'agrégat de scoreAudit.js sur TOUS les gardiens qui ont joué, un but douteux compté encaissé. */
const agregatDeLaFeuille = (g) => ({
  keepers: g.lignes.length,
  conceded: g.lignes.reduce((t, l) => t + l.encaisses, 0) + g.douteux,
  gkJoue: g.lignes.filter((l) => (l.x.minutes ?? 0) > 0).length,
  gkSorti: g.lignes.filter((l) => l.x.rouges > 0 || (l.x.titulaire && (l.x.minutes ?? 0) < 90 && l.x.sortieFait === null)).length
});

// ===================================================================================== Les contrôles (R20 à R25)
/** R5 : un fait de but et le but de fin.buts au même rang : minute, camp, temps ajouté, csc, penalty. */
const memeBut = (b, g) => estObjet(g) && nombre(b.f.gameTime) === g.minute && b.cote === g.side && (b.ajout > 0 ? b.ajout : null) === (g.addedTime ?? null)
  && b.csc === (g.ownGoal === true) && b.penalty === (g.penalty === true);

/** R2, R3, R34, R5 : la première panne de traduction, ou null. */
function fauteDeTraduction(f, fin) {
  if (f.tous.some((x) => x.role === null)) return 'statut-inconnu';
  if (f.tous.some((x) => x.posteId !== null && !POSTES.has(x.posteId))) return 'poste-inconnu';
  if (f.tous.some((x) => x.lues === null)) return 'statistique-illisible';
  const finButs = Array.isArray(fin.buts) ? fin.buts : [];
  const appariables = f.buts.length === finButs.length && CAMPS.every((s) => f.buts.filter((b) => b.cote === s).length === finButs.filter((b) => b?.side === s).length);
  if (appariables && f.buts.some((b, i) => !memeBut(b, finButs[i]))) return 'buts-apparies';
  return null;
}

/** I-3 (amendement B § 6, n° 5) : l'auteur d'un but ou d'un csc, ou le passeur (hors csc), membre qui n'a pas joué. */
const nonJoueurAuBut = (f, b) => [b.joueur, b.csc ? null : b.autres[0]].some((id) => f.parId.has(id) && !aJoue(f.parId.get(id)));

/**
 * R25 `onze` : plus de 11 titulaires dans un camp, un membre en double, un remplacement d'un membre hors du camp ; I-3 :
 * un but, une passe ou un csc d'un membre au banc non entré ou absent (la composition et les faits en désaccord).
 */
function onzeEnDefaut(f) {
  // Amendement C, règle 24 : un membre au poste d'encadrement qui était en jeu.
  if (f.encadresEnJeu.length) return true;
  if (CAMPS.some((s) => f.camps[s].filter((x) => x.titulaire).length > 11)) return true;
  if (new Set(f.tous.map((x) => x.id)).size !== f.tous.length) return true;
  if (f.buts.some((b) => nonJoueurAuBut(f, b))) return true;
  return f.remplacements.some((r) => r.cote === null || !f.idsDuCamp[r.cote].has(r.entrant) || !f.idsDuCamp[r.cote].has(r.sortant));
}

/** M-7 (amendement B § 6, n° 11) : le buteur (hors csc) ou le passeur hors du camp crédité, ou l'auteur d'un csc dans ce camp. */
function campFaux(f, b) {
  const campDe = (id) => (f.parId.has(id) ? f.parId.get(id).side : null);
  const auteur = campDe(b.joueur);
  const passeur = b.csc ? null : campDe(b.autres[0]);
  return (auteur !== null && (b.csc ? auteur === b.cote : auteur !== b.cote)) || (passeur !== null && passeur !== b.cote);
}

/** R24 (vide) puis R25 (refus), sur TOUS les membres, dans cet ordre ; null si rien ne manque. */
function fauteDeContenu(f, fin, score, gk) {
  if (CAMPS.some((s) => !f.camps[s].some((x) => x.titulaire))) return ['vide', 'sans-composition'];
  if (f.buts.some((b) => !f.parId.has(b.joueur))) return ['vide', 'buts-incomplets'];
  const finButs = Array.isArray(fin.buts) ? fin.buts : [];
  const parCamp = (s) => f.buts.filter((b) => b.cote === s).length;
  if (f.buts.some((b) => b.cote === null) || CAMPS.some((s) => parCamp(s) !== finButs.filter((b) => b?.side === s).length || parCamp(s) !== score[s])) return ['refus', 'deroule-score'];
  const discorde = (x, type, compte) => x.lues.has(type) && x.lues.get(type) !== compte;
  // Amendement D, règle 29 : « Assists » n'est plus jugé ici (« Assists seul » : écrit sans passe décisive, règle 30).
  if (f.tous.some((x) => discorde(x, TYPE_BUTS, butsDu(f, x)) || discorde(x, PENALTIES_LUS, penaltiesDu(f, x)))) return ['refus', 'buts-discordants'];
  if (f.buts.some((b) => campFaux(f, b))) return ['refus', 'buts-discordants'];
  if (onzeEnDefaut(f)) return ['refus', 'onze'];
  if (f.tous.some((x) => x.minutes !== null && (x.minutes < 0 || x.minutes > MINUTES_MAX_JOUEURS_365))) return ['refus', 'minutes'];
  if (CAMPS.some((s) => gardiensContredisent(agregatDeLaFeuille(gk[s]), score[autreCamp(s)]))) return ['refus', 'gardiens'];
  return null;
}

/** R18 : deux membres au même player_id : tous déliés, sauf un seul lien « main ». Rend le nombre de déliés. */
function delierLesDoubles(tous) {
  const parJoueur = new Map();
  for (const x of tous) {
    if (x.r.playerId === null) continue;
    if (!parJoueur.has(x.r.playerId)) parJoueur.set(x.r.playerId, []);
    parJoueur.get(x.r.playerId).push(x);
  }
  let delies = 0;
  for (const groupe of parJoueur.values()) {
    if (groupe.length < 2) continue;
    const mains = groupe.filter((x) => x.r.voie === 'main');
    const garde = mains.length === 1 ? mains[0] : null;
    for (const x of groupe) {
      if (x === garde) continue;
      x.r = { playerId: null, nom: x.r.nom, nomFotmob: null, voie: null, sousRegle: null, raison: 'meme-joueur' };
      delies++;
    }
  }
  return delies;
}

// ===================================================================================== Les sorties (R5 à R11, R31 à R36)
/**
 * R5 à R10 : le déroulé, au format de mapEvents (fotMobProvider.js:1034-1078), clés en ordre fixe, trié par minute puis
 * temps ajouté (puis l'ordre de la feuille). Chaque nom est le nom 365 du membre ; `playerId` seulement si `avecIds` (un
 * écrit) et le membre reconnu. Carton ou penalty manqué d'un non-membre : rien.
 */
function derouleDe(f, avecIds) {
  const membre = (id) => f.parId.get(id) ?? null;
  const nom = (id) => membre(id)?.m.name ?? null;
  const idDe = (id) => (avecIds && membre(id)?.r?.playerId) || null;
  const tete = (type, e, side) => {
    const o = { type, minute: e.minute };
    if (e.ajout > 0) o.addedTime = e.ajout;
    o.side = side;
    return o;
  };
  const out = [];
  for (const e of f.lus) {
    if (e.genre === 'but') {
      const o = tete('goal', e, e.cote);
      o.player = nom(e.joueur);
      if (idDe(e.joueur)) o.playerId = idDe(e.joueur);
      // Amendement D, règle 29 : sans passes, aucun passeur au déroulé.
      if (!e.csc && !f.sansPasses && membre(e.autres[0])) o.assist = nom(e.autres[0]);
      if (e.csc) o.ownGoal = true;
      if (e.penalty) {
        o.penalty = true;
        o.detail = 'Penalty';
      }
      out.push(o);
    } else if (e.genre === 'remplacement') {
      const o = tete('substitution', e, e.cote);
      o.playerIn = nom(e.entrant);
      o.playerOut = nom(e.sortant);
      out.push(o);
    } else {
      const x = membre(e.joueur);
      if (!x) continue;
      const o = tete(e.genre === 'carton' ? 'card' : 'missedpenalty', e, e.cote ?? x.side);
      o.player = x.m.name ?? null;
      if (idDe(e.joueur)) o.playerId = idDe(e.joueur);
      if (e.genre === 'carton') o.card = e.carte;
      out.push(o);
    }
  }
  return out.sort((a, b) => a.minute - b.minute || (a.addedTime ?? 0) - (b.addedTime ?? 0));
}

/** R36 : `{ home: { formation, coach }, away: { … } }`, une clé absente si vide ; null si rien. */
function compositionDe(extrait) {
  const out = {};
  for (const s of CAMPS) {
    const c = {};
    const { formation, entraineur } = extrait.camps[s];
    if (typeof formation === 'string' && formation.trim() !== '') c.formation = formation;
    if (typeof entraineur === 'string' && entraineur.trim() !== '') c.coach = entraineur;
    if (Object.keys(c).length) out[s] = c;
  }
  return Object.keys(out).length ? out : null;
}

/** R31 : la ligne `players` d'un membre reconnu (titulaire, entrant ou banc), `side` puis les colonnes de la révision 1. */
function lignePlayersDe(f, x, gk) {
  const joue = aJoue(x);
  const gardien = joue && x.posteId === POSTE_GARDIEN ? gk[x.side].lignes.find((l) => l.x === x) ?? null : null;
  return {
    side: x.side,
    player_id: x.r.playerId,
    player_key: x.r.playerId,
    name: x.m.name ?? null,
    shirt_number: Number.isInteger(x.m.jerseyNumber) ? x.m.jerseyNumber : null,
    starter: x.titulaire ? 1 : 0,
    subbed_in: x.entre ? 1 : 0,
    sub_in_minute: x.entre ? x.entreA : null,
    sub_out_minute: joue ? x.sortiA : null,
    ord: x.ord,
    minutes: joue ? x.minutes : null,
    goals: joue ? butsDu(f, x) : null,
    // Amendement D, règle 29 : sans passes, « non relevé » (null, jamais 0) pour tout membre.
    assists: joue && !f.sansPasses ? passesDu(f, x) : null,
    own_goals: joue ? cscDu(f, x) : null,
    position: POSTES.get(x.posteId) ?? null,
    goals_conceded: gardien ? gardien.encaisses : null,
    key_passes: joue ? x.lues.get(TYPE_PASSES_CLES) ?? null : null,
    recoveries: joue ? x.lues.get(TYPE_RECUPERATIONS) ?? null : null
  };
}

/** R35 : la ligne `feuilles_joueurs365` d'un membre (l'entraîneur excepté) ; `ligne` = sa ligne `players` écrite, ou null. */
function ligneFeuilleDe(f, x, { matchKey, ligne, revision, le }) {
  const joue = aJoue(x);
  const autres = (Array.isArray(x.m.stats) ? x.m.stats : []).filter((s) => !STATS_LUES.has(nombre(s?.type))).map((s) => [s.type, s.name, s.value]);
  return {
    match_key: matchKey,
    side: x.side,
    membre_id: x.id,
    athlete_id: x.m.athleteId ?? null,
    nom: x.m.name ?? null,
    numero: Number.isInteger(x.m.jerseyNumber) ? x.m.jerseyNumber : null,
    statut: x.role,
    poste_365: x.posteId,
    ord: x.ord,
    minutes_365: minutes365(x),
    minutes: x.minutes,
    buts: joue ? butsDu(f, x) : null,
    // Amendement D, règle 29 (§ 8 n° 3) : sans passes, null aussi.
    passes_dec: joue && !f.sansPasses ? passesDu(f, x) : null,
    csc: joue ? cscDu(f, x) : null,
    rouge: x.rouges,
    note_365: typeof x.m.ranking === 'number' && Number.isFinite(x.m.ranking) ? x.m.ranking : null,
    entre_a: x.entreA,
    sorti_a: x.sortiA,
    national_id: x.m.nationalId ?? null,
    player_id: x.r.playerId,
    voie: x.r.voie,
    ligne_ecrite: ligne ? 1 : 0,
    empreinte: ligne ? empreinteDeLigne(ligne, revision) : null,
    stats_365: autres.length ? JSON.stringify(autres) : null,
    revision,
    ecrit_le: le
  };
}

/** Le déroulé que la base aura (R29) : un texte en base ou une liste, sinon rien. */
function evenementsDeLaRangee(events) {
  if (Array.isArray(events)) return events;
  if (typeof events !== 'string') return [];
  try {
    const v = JSON.parse(events);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/**
 * R29 (scoreAudit.js:111-129 et :289-317) : sur les lignes À ÉCRIRE, par camp qui en a, l'agrégat du contrôle du matin,
 * le carton d'un gardien cherché par nom dans le déroulé qui sera en base ; vrai si les gardiens contredisent le score,
 * ou si jugerLesButeurs rend `en-trop`, `contredits` ou `incomplets`.
 */
/** R29 : les noms exclus (rouge, deuxième jaune) d'un déroulé, comme le contrôle du matin les cherche (scoreAudit.js). */
const exclusDu = (evenements) => new Set(evenements.filter((e) => estObjet(e) && e.type === 'card' && (e.card === 'red' || e.card === 'yellowred') && typeof e.player === 'string').map((e) => e.player));
function controleDuMatin(lignes, evenements, score) {
  const exclus = exclusDu(evenements);
  const gardien = (y) => y.position === 'Goalkeeper';
  const agg = {};
  for (const s of CAMPS) {
    const l = lignes.filter((y) => y.side === s);
    agg[s] = !l.length ? null : {
      lignes: l.length,
      conceded: l.reduce((t, y) => t + (y.goals_conceded ?? 0), 0),
      keepers: l.filter((y) => y.goals_conceded !== null).length,
      gkJoue: l.filter((y) => gardien(y) && y.minutes !== null && y.minutes > 0).length,
      gkSorti: l.filter((y) => gardien(y) && ((y.starter === 1 && y.minutes !== null && y.minutes < 90 && y.sub_out_minute === null) || exclus.has(y.name))).length,
      scored: l.reduce((t, y) => t + (y.goals ?? 0), 0),
      ownGoals: l.reduce((t, y) => t + (y.own_goals ?? 0), 0)
    };
  }
  return CAMPS.some((s) => {
    const a = agg[s];
    if (!a) return false;
    const adverse = agg[autreCamp(s)];
    if (gardiensContredisent(a, score[autreCamp(s)])) return true;
    return ECARTS_DU_MATIN.includes(jugerLesButeurs({ marques: score[s], credites: a.scored, cscAdverses: adverse?.ownGoals ?? 0, gardiensAdverses: adverse }).ecart);
  });
}

/** R27, R28 : les motifs d'un match retenu, dans l'ordre de R28 ; vide : écrit. */
function motifsDeRetenue(f, gk, reconnu, lignes, enBase, score) {
  const gardiensTitulaires = (s) => f.camps[s].filter((x) => x.titulaire && x.posteId === POSTE_GARDIEN);
  const motifs = [];
  if (CAMPS.some((s) => gardiensTitulaires(s).length !== 1)) motifs.push('gardien-non-designe');
  if (CAMPS.some((s) => gardiensTitulaires(s).some((x) => !reconnu(x)))) motifs.push('gardien');
  if (f.tous.some((x) => x.entre && x.posteId === POSTE_GARDIEN && !reconnu(x))) motifs.push('gardien-entre');
  if (CAMPS.some((s) => gk[s].douteux > 0)) motifs.push('gardiens-douteux');
  if (f.buts.some((b) => !b.csc && !reconnu(f.parId.get(b.joueur)))) motifs.push('buteur');
  if (!f.tous.some((x) => aJoue(x) && reconnu(x))) motifs.push('aucun-reconnu');
  if (controleDuMatin(lignes, enBase, score)) motifs.push('controle-du-matin');
  // B2 (amendement B § 3) : un membre ÉCRIT (reconnu, qui a joué) à deux rouges ou plus ; I-4 (§ 6, n° 6) : un gardien
  // écrit exclu dont le nom manque aux exclus du déroulé qui sera en base. Les deux : le contrôle de l'outil (prudence).
  const ecrit = (x) => aJoue(x) && reconnu(x);
  const exclus = exclusDu(enBase);
  const deuxRouges = f.tous.some((x) => ecrit(x) && x.rouges > 1);
  const gardienExcluHorsBase = f.tous.some((x) => ecrit(x) && x.posteId === POSTE_GARDIEN && x.rouges > 0 && !exclus.has(x.m.name));
  if ((deuxRouges || gardienExcluHorsBase) && !motifs.includes('controle-du-matin')) motifs.push('controle-du-matin');
  return motifs;
}

/**
 * M-1, M-2 (amendement B § 6, n° 16) : les liens par voie et par sous-règle ; les liens « main » sans mot commun (de deux
 * lettres ou plus) avec le nom 365, et ceux qui font tomber par R18 un lien de la règle (voie nom ou numero-nom-prenom).
 * Des comptes seulement : `voie` garde ses trois valeurs.
 */
const COMPTES_DES_LIENS = Object.freeze(['liensMain', 'liensNom', 'liensNumeroNomPrenom', 'sousRegleA', 'sousRegleB', 'sousRegleC', 'sousRegleD', 'sousRegleMononyme',
  'mainSansMotCommun', 'mainQuiDelient']);
const liensNuls = () => Object.fromEntries(COMPTES_DES_LIENS.map((k) => [k, null]));
const motsLongs = (n) => motsDuNom(n).filter((w) => w.length > 1);
/** Avant R18 : les liens « main » seuls de leur fotmob-N qui y côtoient un lien de la règle (R18 fera tomber celui-ci). */
function mainsQuiDelient(tous) {
  const parJoueur = new Map();
  for (const x of tous) if (x.r.playerId !== null) parJoueur.set(x.r.playerId, [...(parJoueur.get(x.r.playerId) ?? []), x]);
  return [...parJoueur.values()].filter((g) => g.filter((x) => x.r.voie === 'main').length === 1 && g.some((x) => x.r.voie === 'nom' || x.r.voie === 'numero-nom-prenom')).length;
}
/** Après R18 : les liens restants par voie et par sous-règle. */
function comptesDesLiens(tous, mainQuiDelient) {
  const voie = (v) => tous.filter((x) => x.r.voie === v).length;
  const sous = (s) => tous.filter((x) => x.r.voie === 'numero-nom-prenom' && x.r.sousRegle === s).length;
  return {
    liensMain: voie('main'),
    liensNom: voie('nom'),
    liensNumeroNomPrenom: voie('numero-nom-prenom'),
    sousRegleA: sous('a'),
    sousRegleB: sous('b'),
    sousRegleC: sous('c'),
    sousRegleD: sous('d'),
    sousRegleMononyme: sous('mononyme'),
    mainSansMotCommun: tous.filter((x) => x.r.voie === 'main' && !motsLongs(x.r.nom).some((w) => motsLongs(x.r.nomFotmob).includes(w))).length,
    mainQuiDelient
  };
}
// Amendement C, règle 17 : `fichierRefuse` suit `refusees` partout (null avant l'identité). Amendement D, règle 30 :
// `passesDiscordantes` juste après, null avant la traduction.
const comptesNuls = () => ({ membres: null, reconnus: null, nonReconnus: null, sansAthlete: null, lignes: 0, contradictions: null, cartonsHorsJoueurs: null, refusees: null, fichierRefuse: null, passesDiscordantes: null, ...liensNuls() });
const comptesDeBase = (f) => ({
  membres: f.tous.length,
  reconnus: null,
  nonReconnus: null,
  sansAthlete: f.tous.filter((x) => x.m.athleteId === null || x.m.athleteId === undefined).length,
  lignes: 0,
  contradictions: null,
  cartonsHorsJoueurs: f.cartons.filter((k) => !f.parId.has(k.joueur)).length,
  refusees: null,
  fichierRefuse: null,
  passesDiscordantes: null,
  ...liensNuls()
});
function planDe(etat, motif, { panne = null, motifs = motif === null ? [] : [motif], lignesPlayers = [], lignesFeuille = [], deroule = sansTexte('absent'), lineups = sansTexte('absent'), comptes = comptesNuls() } = {}) {
  return { etat, motif, motifs, panne, lignesPlayers, lignesFeuille, deroule, lineups, comptes };
}

// ===================================================================================== La traduction
/**
 * Le plan d'une feuille (C-1 § 3). Dans l'ordre : l'extrait et le fichier (panne) ; R20 à R23 ; la traduction (panne,
 * jamais marquée) ; R24, R25 (vide, refus : plan vide) ; puis l'identité, la sûreté et les contrôles du matin (R26 à
 * R29) : `retenu` (lignes `feuilles_joueurs365` seules, déroulé sans playerId) ou `ecrit`.
 */
export function traduireFeuille365(extrait, contexte) {
  if (!extraitLisible(extrait)) return planDe('panne', 'extrait-illisible', { panne: 'forme' });
  const ctx = estObjet(contexte) ? contexte : {};
  const rangee = ctx.rangee;
  if (!estObjet(rangee)) return planDe('panne', 'rangee-illisible', { panne: 'forme' });
  // M-4 (amendement B § 6, n° 14) : une date de rangée qui n'est pas un jour valide (l'effectif serait vide) : panne.
  if (!jourValide(rangee.date)) return planDe('panne', 'date-illisible', { panne: 'forme' });
  const f = lireExtrait(extrait);
  const comptes = comptesDeBase(f);
  if (!indexLisible(ctx.corrections)) return planDe('panne', 'corrections-indisponibles', { panne: 'corrections', comptes });
  // Amendement C, règle 16 : l'index lu avec d'autres fusions que celles du contexte (sans `fusionsLues` : lu sans fusions).
  const fusionsLues = ctx.corrections.fusionsLues instanceof Map ? ctx.corrections.fusionsLues : new Map();
  if (!memesFusions(fusionsLues, fusionsResolues(ctx.fusions))) return planDe('panne', 'fusions-differentes', { panne: 'corrections', comptes });
  // I-2 (§ 6, n° 4) : R17, les entrées refusées du fichier, comptées au plan.
  comptes.refusees = ctx.corrections.refusees.length;
  const revision = Number.isInteger(ctx.revision) ? ctx.revision : REVISION_JOUEURS_365;
  const prolonge = PROLONGES.includes(rangee.reason);
  const derouleEnBase = rangee.events !== null && rangee.events !== undefined;
  const compositionEnBase = rangee.lineups !== null && rangee.lineups !== undefined;
  const issue = (etat, motif) => planDe(etat, motif, {
    deroule: sansTexte(derouleEnBase ? 'garde' : prolonge ? 'interdit' : 'absent'),
    lineups: sansTexte(compositionEnBase ? 'garde' : 'absent'),
    comptes
  });

  // R20 à R23 : la feuille, sa compétition, sa fin, face à la rangée.
  const fin = extrait.fin;
  const gameId = nombre(extrait.gameId);
  if (gameId === null || gameId !== nombre(rangee.gameId)) return issue('refus', 'feuille-autre');
  if (competitionDe365(extrait.competitionId) === null) return issue('refus', 'hors-champ');
  if (fin.etat !== 'fini' || fin.coherent !== true) return issue('vide', 'fin-non-sure');
  if ((fin.reason ?? null) !== (rangee.reason ?? null)) return issue('refus', 'fin-differente');
  const score = { home: entier(rangee.score?.home), away: entier(rangee.score?.away) };
  if (CAMPS.some((s) => score[s] === null || score[s] !== entier(fin.scoreFinal?.[s]))) return issue('refus', 'score-different');

  // Traduction (R2, R3, R34, R5), puis R24 et R25.
  const faute = fauteDeTraduction(f, fin);
  if (faute) return planDe('panne', faute, { panne: 'traduction', comptes });
  // Amendement D, règles 29 et 30 : les membres (absents compris) dont « Assists » diffère de leurs passes dans les faits ;
  // non nul, la feuille est « sans passes » (aucune passe décisive écrite).
  comptes.passesDiscordantes = f.tous.filter((x) => x.lues.has(TYPE_PASSES) && x.lues.get(TYPE_PASSES) !== passesDu(f, x)).length;
  f.sansPasses = comptes.passesDiscordantes > 0;
  const gk = { home: gardiensDuCamp(f, 'home'), away: gardiensDuCamp(f, 'away') };
  const contenu = fauteDeContenu(f, fin, score, gk);
  if (contenu) return issue(contenu[0], contenu[1]);

  // R26 : l'identité (R13 à R19), sur tous les membres, absents compris ; puis R18.
  const effectifs = {};
  for (const s of CAMPS) effectifs[s] = effectifDuClub(estObjet(ctx.effectifs) ? ctx.effectifs[s] : null, { dateMatch: rangee.date, fusions: ctx.fusions });
  for (const x of f.tous) {
    const membre = { id: x.id, side: x.side, matchKey: rangee.matchKey, athleteId: x.m.athleteId, name: x.m.name, jerseyNumber: x.m.jerseyNumber };
    x.r = reconnaitre(membre, { dateMatch: rangee.date, effectif: effectifs[x.side], corrections: ctx.corrections, nomsFotmob: ctx.nomsFotmob });
  }
  // Amendement C, règle 17 : les membres (absents compris) que le fichier refuse.
  comptes.fichierRefuse = f.tous.filter((x) => x.r.raison === 'fichier-refuse').length;
  const mainQuiDelient = mainsQuiDelient(f.tous);
  const contradictions = delierLesDoubles(f.tous);
  const reconnu = (x) => Boolean(x?.r && x.r.playerId !== null);

  // R4 : l'ordre, le même dans les deux tables.
  const dansLOrdre = [];
  for (const s of CAMPS) {
    const ranges = rangerLesMembres(f.camps[s]);
    ranges.forEach((x, i) => {
      x.ord = i;
    });
    dansLOrdre.push(...ranges);
  }

  // R31 : les lignes à écrire ; R28, R29 : la sûreté et le contrôle du matin.
  const aEcrire = dansLOrdre.filter((x) => reconnu(x) && !x.absent);
  const lignes = new Map(aEcrire.map((x) => [x, lignePlayersDe(f, x, gk)]));
  const enBase = derouleEnBase ? evenementsDeLaRangee(rangee.events) : prolonge ? [] : derouleDe(f, false);
  const motifs = motifsDeRetenue(f, gk, reconnu, [...lignes.values()], enBase, score);
  const etat = motifs.length ? 'retenu' : 'ecrit';

  const lignesPlayers = etat === 'ecrit' ? aEcrire.map((x) => lignes.get(x)) : [];
  const lignesFeuille = dansLOrdre.map((x) => ligneFeuilleDe(f, x, { matchKey: rangee.matchKey ?? null, ligne: etat === 'ecrit' ? lignes.get(x) ?? null : null, revision, le: ctx.le ?? null }));
  const composition = compositionDe(extrait);
  return planDe(etat, motifs[0] ?? null, {
    // Amendement D, règle 30 : le motif second en dernier ; `etat` et `motif` lus sur les seuls motifs de retenue.
    motifs: f.sansPasses ? [...motifs, 'passes-discordantes'] : motifs,
    lignesPlayers,
    lignesFeuille,
    deroule: derouleEnBase ? sansTexte('garde') : prolonge ? sansTexte('interdit') : avecTexte(derouleDe(f, etat === 'ecrit')),
    lineups: compositionEnBase ? sansTexte('garde') : etat === 'ecrit' && composition ? avecTexte(composition) : sansTexte('absent'),
    comptes: {
      membres: comptes.membres,
      reconnus: f.tous.filter(reconnu).length,
      nonReconnus: f.tous.filter((x) => !reconnu(x)).length,
      sansAthlete: comptes.sansAthlete,
      lignes: lignesPlayers.length,
      contradictions,
      cartonsHorsJoueurs: comptes.cartonsHorsJoueurs,
      refusees: comptes.refusees,
      fichierRefuse: comptes.fichierRefuse,
      passesDiscordantes: comptes.passesDiscordantes,
      ...comptesDesLiens(f.tous, mainQuiDelient)
    }
  });
}

// ===================================================================================== R38 à R41 : marque, reprise, retrait
const memeScore = (a, b) => entier(a?.home) !== null && entier(a?.home) === entier(b?.home) && entier(a?.away) !== null && entier(a?.away) === entier(b?.away);
const rangeeChangee = (marque, rangee) => !memeScore(marque.score, rangee?.score) || (marque.fin ?? null) !== (rangee?.reason ?? null);

/**
 * R38 (modèle statistiques365.js:435-443) : la marque d'une issue (`ecrit`, `retenu`, `vide`, `refus`) ; `essais` + 1
 * sous la même révision, sinon 1 ; les comptes du plan, à plat. Une panne n'est jamais marquée : lève.
 */
export function marqueJoueurs365({ plan, avant = null, le, lueLe, rangee, revision = REVISION_JOUEURS_365 } = {}) {
  if (!estObjet(plan) || !ETATS_MARQUES.includes(plan.etat)) throw new TypeError(`joueurs365 : marque « ${plan?.etat} » impossible`);
  const memeRevision = estObjet(avant) && Number.isInteger(avant.revision) && avant.revision === revision;
  const essais = (memeRevision && Number.isInteger(avant.essais) && avant.essais > 0 ? avant.essais : 0) + 1;
  const c = estObjet(plan.comptes) ? plan.comptes : {};
  return {
    etat: plan.etat,
    motif: plan.motif ?? null,
    motifs: Array.isArray(plan.motifs) ? [...plan.motifs] : [],
    essais,
    le,
    lue_le: lueLe,
    gameId: nombre(rangee?.gameId),
    revision,
    score: { home: rangee?.score?.home ?? null, away: rangee?.score?.away ?? null },
    fin: rangee?.reason ?? null,
    controle: rangee?.controle ?? null,
    deroule: { etat: plan.deroule?.etat ?? 'absent', sha1: plan.deroule?.sha1 ?? null },
    lineups: { etat: plan.lineups?.etat ?? 'absent', sha1: plan.lineups?.sha1 ?? null },
    membres: c.membres ?? null,
    reconnus: c.reconnus ?? null,
    nonReconnus: c.nonReconnus ?? null,
    sansAthlete: c.sansAthlete ?? null,
    lignes: c.lignes ?? 0,
    contradictions: c.contradictions ?? null,
    cartonsHorsJoueurs: c.cartonsHorsJoueurs ?? null,
    refusees: c.refusees ?? null,
    fichierRefuse: c.fichierRefuse ?? null,
    passesDiscordantes: c.passesDiscordantes ?? null,
    ...Object.fromEntries(COMPTES_DES_LIENS.map((k) => [k, c[k] ?? null]))
  };
}

/**
 * R39 (modèle statistiques365.js:454-465) : sans marque, ou `retire` : oui. Sous une révision plus neuve : oui.
 * `ecrit`, `retenu`, `hors-champ` : non. `score-different`, `fin-differente` : oui dès que la rangée change. Sinon
 * (`vide` et refus de contenu) : moins de 2 essais ET marqué il y a 24 h au moins. Une marque d'une autre forme : non.
 */
export function aReprendreJoueurs365(marque, rangee, { revision = REVISION_JOUEURS_365, maintenantMs } = {}) {
  if (marque === null || marque === undefined) return true;
  if (!estObjet(marque)) return false;
  if (marque.etat === 'retire') return true;
  if (!ETATS_MARQUES.includes(marque.etat)) return false;
  const r = Number(marque.revision ?? 0);
  if ((Number.isFinite(r) ? r : Infinity) < revision) return true;
  if (marque.etat === 'ecrit' || marque.etat === 'retenu' || marque.motif === 'hors-champ') return false;
  if (marque.etat === 'refus' && MOTIFS_DE_RANGEE.includes(marque.motif) && rangeeChangee(marque, rangee)) return true;
  const essais = Number.isInteger(marque.essais) ? marque.essais : 0;
  return essais < ESSAIS_MAX_JOUEURS_365 && Date.parse(marque.le) <= maintenantMs - DELAI_REPRISE_JOUEURS_365_MS;
}

/**
 * R40 : pour un `ecrit` ou un `retenu`, score changé : `score-corrige` ; fin changée à score égal : `fin-changee` ;
 * contrôle `divergent` : `divergent` (v2 § 5.10, la porte d'écriture ne l'accepte jamais) ; sinon null.
 */
export function motifDeRetrait(marque, rangee) {
  if (!estObjet(marque) || (marque.etat !== 'ecrit' && marque.etat !== 'retenu') || !estObjet(rangee)) return null;
  if (!memeScore(marque.score, rangee.score)) return 'score-corrige';
  if ((marque.fin ?? null) !== (rangee.reason ?? null)) return 'fin-changee';
  if (rangee.controle === 'divergent') return 'divergent';
  return null;
}

// ===================================================================================== R43 : les jours
/**
 * R43 (A4) : `avant-debut` avant le 30/11/2026 (ou un jour illisible) ; `fermee` si la mise en service est vide ;
 * `courant` dès M - 2 ; sinon `dette`, puis `dette-close` dès la borne. Jours de Paris en AAAA-MM-JJ.
 */
export function classerRangee365(jour, { miseEnService = MISE_EN_SERVICE_JOUEURS_365, maintenantMs } = {}) {
  if (!jourValide(jour) || jour < DEBUT_JOUEURS_365) return 'avant-debut';
  if (!jourValide(miseEnService)) return 'fermee';
  if (jour >= decalerJour(miseEnService, -FRONTIERE_JOUEURS_365_JOURS)) return 'courant';
  return maintenantMs >= Date.parse(BORNE_DETTE_JOUEURS_365) ? 'dette-close' : 'dette';
}

/** R41 : sha1 d'un texte fixe de la ligne, les colonnes de la révision dans l'ordre de la table (une absente : null). */
export function empreinteDeLigne(ligne, revision) {
  const rev = Number.isInteger(revision) ? revision : REVISION_JOUEURS_365;
  const colonnes = COLONNES_JOUEURS_365.filter((c) => c.revision !== null && c.revision <= rev);
  return sha1(JSON.stringify(colonnes.map((c) => [c.colonne, estObjet(ligne) ? ligne[c.colonne] ?? null : null])));
}
