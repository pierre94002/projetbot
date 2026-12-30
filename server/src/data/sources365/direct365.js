/**
 * direct365.js — LE DIRECT LU CHEZ 365SCORES, AUX FORMES DE FOTMOB (étape F, volet Direct, phase 1 ; conception
 * « F-direct v2 » du 30/12/2026, § 1 et § 2.1 ; écrit le 30/12/2026, corrigé le 30/12/2026 selon D1, D2, D3, D5, D8).
 * -----------------------------------------------------------------------
 * La boucle du direct (jobs/liveWatch.js, tourDuDirect) lit deux choses : la liste du jour et le détail d'un match. Ce
 * module traduit les réponses de 365Scores dans EXACTEMENT les formes que la boucle, l'instantané (instantane), la
 * mémoire de l'étape 46 et etatDuDirect consomment déjà :
 *   idDuDirect365(gameId)          « 365 » + gameId sur 10 chiffres (4757247 → « 3650004757247 ») ; null pour un gameId
 *                                  non entier, ≤ 0 ou de plus de 10 chiffres. POURQUOI : un gameId 365 et un id de match
 *                                  FotMob ont le même ordre de grandeur (4,7 à 4,9 millions) ; les chiffres seuls
 *                                  mêleraient deux matchs dans live_snapshots. 13 chiffres ne rencontrent jamais un id
 *                                  FotMob (7-8 chiffres) et passent les gardes en place (/^\d+$/, différent de « 0 »).
 *   gameIdDuDirect365(id)          l'inverse : le gameId (nombre), ou null (un id FotMob, un texte, 0…).
 *   statutDuDirect365(game)        la table statusGroup / statusText → { etat, lisible, started, finished, cancelled,
 *                                  awarded, halfTime, liveMaxTime, reason, enCours, tirsAuBut, libelle }.
 *   ligneDuDirect365(game, o)      la rangée de la liste du jour, champ par champ celle de lireListeDuJour
 *                                  (fotMobProvider.js:762-791), ou null (identifiant ou statut illisible, camps inversés).
 *   detailDuDirect365(reponse, o)  le détail d'un match aux formes de fetchLiveDetail (fotMobProvider.js:902-916), lu dans
 *                                  une réponse de game/stats/?games= (lue par client.cotes : D1) ; null si ce n'est pas un objet.
 *   valeurDeStatistique365(v)      « 41% » → 41 ; « 2.59 » → 2.59 ; « 0 » → 0 ; illisible → null.
 *   joursDeLaListe365(t)           les jours UTC de la lecture de la liste à l'instant t (D2) : avant 06:00 UTC
 *                                  { debut: la veille, fin: le jour } ; à partir de 06:00 UTC { debut: le jour, fin: le jour }.
 *   adresseDeLaListe365(debut, fin) l'adresse de la liste LÉGÈRE (les seuls matchs en cours), recopiée de scores365Odds.js,
 *                                  startDate = debut, endDate = fin (fin = debut par défaut).
 *   adresseDesStatistiques365(id)  l'adresse des statistiques d'un match, recopiée de urls365.statistiques (client365.js),
 *                                  qu'on lit par client.cotes et JAMAIS par client.statistiques (D1).
 *
 * LES RÈGLES :
 *  1. Une valeur inconnue est null, jamais 0 ni devinée. La liste ne publie AUCUN carton rouge (31 relevés du 29/12) :
 *     homeRedCards / awayRedCards valent null dans la liste ; le détail les lit (statistique 2, « 0 » → 0).
 *  2. La minute (D3) : liveMinute = gameTime (la minute en cours, entière ; écart d'une minute avec gameTimeDisplay dans 6
 *     relevés sur 31 : 46 / « 45' », 90 / « 89' » ; la feuille dit 81:57 quand la liste dit 82). liveLabel = `${gameTime}'`,
 *     la forme FotMob en minutes pleines que lisent etatDuDirect.placer et libelleDuDirect, SAUF dans le temps additionnel :
 *     un gameTimeDisplay de la forme EXACTE « 45+x' » en 1re mi-temps, ou « 90+x' » en 2e (x de 1 à 99, apostrophe
 *     droite), devient liveLabel TEL QUEL, si gameTime est lisible et au moins 45 (ou 90). POURQUOI : gameTime est
 *     peut-être plafonné à 45 / 90 pendant le temps additionnel (gameTime 90 pour un match de 97 minutes, sonde du 29/12 à
 *     23 h 47) ; le libellé « 90' » resterait alors le même jusqu'au coup de sifflet (fausse « minute figée » après 4 min,
 *     temps additionnel perdu). « 45+2' » et « 90+2' » sont lus par phaseDuReleve au créneau 45 ou 91, ajout 2, même sans
 *     durée max (le rejeu des instantanés). « 105+x' » / « 120+x' » : aucun état de prolongation n'est connu chez 365, la
 *     règle ne s'y applique pas encore. liveAddedTime = addedTime s'il est un entier > 0 (chez 365, le temps additionnel
 *     ANNONCÉ : 4 à « 90+1' ») ; phaseDuReleve ne le lit que si le libellé manque, ce qui n'arrive pas quand la minute est
 *     lue. Une minute illisible : liveMinute et liveLabel null.
 *  3. La mi-temps : liveLabel « HT », halfTime vrai, liveMaxTime null (la durée max n'a pas de sens pendant la pause, et
 *     etatDuDirect ne la lit pas pour la mi-temps).
 *  4. Un statut EN COURS inconnu (prolongation : pas encore vue chez 365) : liveMaxTime null, liveLabel = le libellé court
 *     tel quel, liveMinute null — jamais une fausse minute ni une fausse durée (etatDuDirect dit « libellé inconnu », ou la
 *     classe que libelleDuDirect y reconnaît). Les TIRS AU BUT en cours (groupe 3, libellé aux motifs penalt, shoot-out,
 *     « Pen. », « Pens ») : état « tirs-au-but », mêmes champs, et le score null (règle 7) ; liveLabel « Pen. » (relecture
 *     du 30/12/2026, N5) : le libellé que libelleDuDirect lit comme des tirs au but, quel que soit le mot de 365 (« PSO »,
 *     « Penalty Shootout »… que libelleDuDirect ne lirait pas), pour que la mémoire du direct voie la séance.
 *  5. JAMAIS UNE FAUSSE FIN : un match n'est fini (« Ended », « Just Ended », « After ET », « After Penalties ») qu'en
 *     statusGroup 4 avec un libellé court d'accord ; un libellé de fin hors du groupe 4, un libellé d'en-cours dans le
 *     groupe 4, un libellé inconnu dans le groupe 4 ou un groupe inconnu rendent le statut ILLISIBLE, et aucune rangée
 *     (la boucle prendrait n'importe quelle rangée « pas en direct » d'un match suivi pour sa fin : liveWatch.js:594-606).
 *  6. Les arrêts se lisent au libellé d'abord (client365.js:49-53, statutDe 219-228) : Postponed et Cancelled (annulé,
 *     pas commencé), Abandoned (fini ET annulé, comme FotMob : fotMobProvider.js:773-779), Suspended (annulé, commencé),
 *     Awarded (fini sur tapis vert). Une seule exception, contre une fausse fin : « Suspended » publié EN COURS
 *     (statusGroup 3, jamais vu : B ne l'a relevé qu'en groupe 4) reste en cours, libellé tel quel (libelleDuDirect y
 *     lit « interrompu »). Une interruption ou un retard (« Interrupted », « Delayed ») n'est jamais un arrêt ici :
 *     c'est un libellé d'en-cours inconnu (FotMob publiait « Int. » sur un match en cours).
 *  7. Les TIRS AU BUT (D5) : une fin « After Penalties » (« Pen. », « After Pen. ») et l'état « tirs-au-but » ont
 *     homeGoals / awayGoals null, dans la rangée et dans le détail : le score publié peut CONTENIR la séance (Vicenza –
 *     Catania publié 4-5 pour 1-1, tirs au but 3-4 : finsDeMatch.js:36-38). La mémoire du Direct ne retient pas un score
 *     null (memoireDuDirect.js:131-133) : elle garde le dernier score vu en jeu.
 *  8. Les CAMPS (D8) : un match dont isHomeAwayInverted n'est pas EXACTEMENT false (true, absent, null…) ne rend aucune
 *     rangée, et un détail dont le match est dans ce cas est ILLISIBLE (statut, score, minute, rouges, xG, statistiques à
 *     null), comme le refus de statistiques365.js:259 : domicile et extérieur peut-être échangés, score et rouges au
 *     mauvais camp. false dans les 7 relevés gardés du 29/12 (listes, statistiques, feuille).
 *
 * PUR : aucun réseau, aucun fichier, aucune base, aucune horloge (t est passé), aucun hasard, AUCUN IMPORT. L'objet reçu
 * n'est jamais modifié. Ce fichier n'écrit aucune séquence d'échappement Unicode (piège connu des outils d'écriture).
 * -----------------------------------------------------------------------
 */

/** Le préfixe des identifiants de match du Direct 365, et la largeur du gameId qui le suit. */
export const PREFIXE_DU_DIRECT_365 = '365';
export const CHIFFRES_DU_GAMEID_365 = 10;
const GAMEID_MAX = 9_999_999_999;
const RE_ID_DU_DIRECT = /^365(\d{10})$/;
const RE_CLUB_FOTMOB = /^fotmob-[1-9]\d*$/;
const RE_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const JOUR_MS = 86_400_000;
/** L'heure UTC (06:00) avant laquelle la liste lit aussi la veille (comme la boucle : liveWatch.js:529-530). */
const HEURE_DE_LA_VEILLE_UTC = 6;

/** La plus grande minute de jeu acceptée (au-delà : illisible ; etatDuDirect juge lui-même les arrêts de jeu). */
const MINUTE_MAX = 200;

// ------------------------------------------------------------------ petites lectures

/** Un entier strictement positif (nombre entier sûr, ou texte de chiffres sans zéro devant), sinon null. */
function entierPositif(v) {
  if (typeof v === 'number') return Number.isSafeInteger(v) && v > 0 ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return /^[1-9]\d{0,15}$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : null;
}

/** Un entier >= 0 publié (nombre, ou texte de chiffres), sinon null : 365Scores écrit -1 quand il n'y a rien. */
function entierPublie(v) {
  let n = Number.NaN;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string' && /^\d{1,6}$/.test(v.trim())) n = Number(v.trim());
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/** La minute de jeu (gameTime) : entier de 0 à MINUTE_MAX, sinon null. */
function minuteDe(v) {
  const n = entierPublie(v);
  return n !== null && n <= MINUTE_MAX ? n : null;
}

/** Un texte non vide (nettoyé de ses espaces), sinon null. */
function texteDe(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s : null;
}

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Les camps sont-ils sûrs (règle 8) ? Seulement si isHomeAwayInverted vaut EXACTEMENT false. */
const campsSurs = (game) => game?.isHomeAwayInverted === false;

// ------------------------------------------------------------------ identifiants

/** « 365 » + gameId sur 10 chiffres ; null pour un gameId non entier, ≤ 0 ou de plus de 10 chiffres. */
export function idDuDirect365(gameId) {
  const n = entierPositif(gameId);
  if (n === null || n > GAMEID_MAX) return null;
  return PREFIXE_DU_DIRECT_365 + String(n).padStart(CHIFFRES_DU_GAMEID_365, '0');
}

/** Le gameId d'un identifiant du Direct 365 (texte de 13 chiffres « 365… », ou le même nombre), sinon null. */
export function gameIdDuDirect365(id) {
  let s = null;
  if (typeof id === 'string') s = id.trim();
  else if (typeof id === 'number' && Number.isSafeInteger(id)) s = String(id);
  const m = s === null ? null : s.match(RE_ID_DU_DIRECT);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}

// ------------------------------------------------------------------ le statut

/** Les libellés EN COURS connus (statusGroup 3), mesurés le 29/12 : la durée max de la période en cours. */
const EN_COURS_365 = new Map([
  ['1st Half', Object.freeze({ etat: 'en-cours', liveMaxTime: 45, halfTime: false })],
  ['2nd Half', Object.freeze({ etat: 'en-cours', liveMaxTime: 90, halfTime: false })],
  ['Halftime', Object.freeze({ etat: 'mi-temps', liveMaxTime: null, halfTime: true })]
]);

/**
 * Les FINS (statusGroup 4 exigé) et leurs libellés courts admis : ceux de finsDeMatch.js (FINS_365) et d'etapes365.js
 * (LIBELLES_PROLONGATION : « AET », « Pen. », « After Pen. »). « Just Ended » : la fenêtre « fini mais encore listé »
 * (au moins 12 minutes le 29/12, sonde de 23 h 57).
 */
const FINS_DU_DIRECT_365 = new Map([
  ['Ended', Object.freeze(['Ended'])],
  ['Just Ended', Object.freeze(['Just Ended'])],
  ['After ET', Object.freeze(['After ET', 'AET'])],
  ['After Penalties', Object.freeze(['After Penalties', 'Pen.', 'After Pen.'])]
]);
const COURTS_DE_FIN = new Set([...FINS_DU_DIRECT_365.values()].flat());
/** La fin aux tirs au but (règle 7) : son libellé long et ses libellés courts. */
const FIN_AUX_TIRS_AU_BUT = 'After Penalties';
const COURTS_AUX_TIRS_AU_BUT = new Set(FINS_DU_DIRECT_365.get(FIN_AUX_TIRS_AU_BUT));
/** Les tirs au but EN COURS (groupe 3), jamais vus chez 365 : motifs larges (règle 4) ; « PSO » et « TAB » ajoutés le 30/12 (relecture). */
const TIRS_AU_BUT_EN_COURS = /penalt|shoot-?out|^pen\.?$|^pens$|^pso$|^tab$/i;

/** Les ARRÊTS, lus au libellé (long ou court) quel que soit le groupe ; puis, pour une variante inconnue, au motif. */
const ARRETS_365 = new Map([
  ['Postponed', 'reporte'],
  ['Post.', 'reporte'],
  ['Cancelled', 'annule'],
  ['Canc.', 'annule'],
  ['Abandoned', 'abandonne'],
  ['Suspended', 'suspendu'],
  ['Awarded', 'attribue']
]);
/** Les variantes inconnues, aux motifs de statutDe (client365.js:221-222) moins « delay » et « interrupt » (règle 6). */
const ARRETS_PAR_MOTIF_365 = Object.freeze([
  [/abandon/i, 'abandonne'],
  [/cancel/i, 'annule'],
  [/postpon/i, 'reporte'],
  [/suspend/i, 'suspendu'],
  [/award|walkover/i, 'attribue']
]);

/** Les drapeaux FotMob de chaque état (un match abandonné est « fini » ET « annulé », comme chez FotMob). */
const DRAPEAUX = Object.freeze({
  avant: Object.freeze({ started: false, finished: false, cancelled: false, awarded: false }),
  'en-cours': Object.freeze({ started: true, finished: false, cancelled: false, awarded: false }),
  'mi-temps': Object.freeze({ started: true, finished: false, cancelled: false, awarded: false }),
  'en-cours-inconnu': Object.freeze({ started: true, finished: false, cancelled: false, awarded: false }),
  'tirs-au-but': Object.freeze({ started: true, finished: false, cancelled: false, awarded: false }),
  fini: Object.freeze({ started: true, finished: true, cancelled: false, awarded: false }),
  reporte: Object.freeze({ started: false, finished: false, cancelled: true, awarded: false }),
  annule: Object.freeze({ started: false, finished: false, cancelled: true, awarded: false }),
  abandonne: Object.freeze({ started: true, finished: true, cancelled: true, awarded: false }),
  suspendu: Object.freeze({ started: true, finished: false, cancelled: true, awarded: false }),
  attribue: Object.freeze({ started: false, finished: true, cancelled: false, awarded: true })
});

/** Les états qu'un statut peut prendre (les essais et la phase 2 les nomment). */
export const ETATS_DU_DIRECT_365 = Object.freeze([...Object.keys(DRAPEAUX), 'illisible']);

function arretDe(libelle) {
  if (libelle === null) return null;
  if (ARRETS_365.has(libelle)) return ARRETS_365.get(libelle);
  for (const [motif, etat] of ARRETS_PAR_MOTIF_365) if (motif.test(libelle)) return etat;
  return null;
}

function groupeDe(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : Number.NaN;
  return Number.isInteger(n) ? n : null;
}

function statut(etat, { liveMaxTime = null, halfTime = false, reason = null, libelle = null, tirsAuBut = false } = {}) {
  const d = DRAPEAUX[etat];
  return Object.freeze({
    etat,
    lisible: true,
    ...d,
    halfTime,
    liveMaxTime,
    reason,
    enCours: d.started && !d.finished && !d.cancelled,
    tirsAuBut,
    libelle
  });
}

/**
 * La table statusGroup / statusText (voir l'en-tête, règles 3 à 7). `etat` : 'avant' | 'en-cours' | 'mi-temps' |
 * 'en-cours-inconnu' | 'tirs-au-but' | 'fini' | 'reporte' | 'annule' | 'abandonne' | 'suspendu' | 'attribue' | 'illisible'.
 * `reason` : le libellé court (ou long) d'une fin ou d'un arrêt, comme `reason.short` chez FotMob ; null sinon.
 * `tirsAuBut` : vrai pour une fin « After Penalties » et pendant les tirs au but (le score est alors null : règle 7).
 * `libelle` : le libellé court tel quel (sinon le long), pour un en-cours inconnu ou les tirs au but.
 */
export function statutDuDirect365(game) {
  const texte = texteDe(game?.statusText);
  const court = texteDe(game?.shortStatusText);
  const affiche = court ?? texte;
  const groupe = groupeDe(game?.statusGroup);
  const texteDeFin = texte !== null && FINS_DU_DIRECT_365.has(texte);
  const libelleDeFin = texteDeFin || (court !== null && COURTS_DE_FIN.has(court));
  const libelleEnCours = texte !== null && EN_COURS_365.has(texte);

  const arret = arretDe(texte) ?? arretDe(court);
  if (arret && !(arret === 'suspendu' && groupe === 3)) return statut(arret, { reason: affiche, libelle: affiche });

  if (groupe === 3) {
    // Les tirs au but en cours (règle 4), avant la garde « libellé de fin hors du groupe 4 » : « Pen. » est aussi un
    // libellé court de la fin aux tirs au but ; mais un libellé LONG de fin (« After Penalties ») reste illisible ici.
    const tirs = !texteDeFin && !libelleEnCours && ((texte !== null && TIRS_AU_BUT_EN_COURS.test(texte)) || (court !== null && TIRS_AU_BUT_EN_COURS.test(court)));
    if (tirs) return statut('tirs-au-but', { libelle: affiche, tirsAuBut: true });
    if (libelleDeFin) return illisible(affiche);
    const e = libelleEnCours ? EN_COURS_365.get(texte) : null;
    if (e) return statut(e.etat, { liveMaxTime: e.liveMaxTime, halfTime: e.halfTime, libelle: affiche });
    return statut('en-cours-inconnu', { libelle: affiche });
  }
  if (groupe === 4) {
    const daccord = texte !== null
      ? FINS_DU_DIRECT_365.has(texte) && (court === null || FINS_DU_DIRECT_365.get(texte).includes(court))
      : court !== null && COURTS_DE_FIN.has(court);
    if (!daccord) return illisible(affiche);
    const tirsAuBut = texte !== null ? texte === FIN_AUX_TIRS_AU_BUT : COURTS_AUX_TIRS_AU_BUT.has(court);
    return statut('fini', { reason: affiche, libelle: affiche, tirsAuBut });
  }
  if ((groupe === 1 || groupe === 2) && !libelleDeFin && !libelleEnCours) return statut('avant', { libelle: affiche });
  return illisible(affiche);
}

/** Un statut qu'on ne sait pas lire : tout est inconnu (null), et ce n'est jamais une fin. */
function illisible(affiche) {
  return Object.freeze({
    etat: 'illisible',
    lisible: false,
    started: null,
    finished: null,
    cancelled: null,
    awarded: null,
    halfTime: null,
    liveMaxTime: null,
    reason: null,
    enCours: false,
    tirsAuBut: null,
    libelle: affiche
  });
}

// ------------------------------------------------------------------ la rangée de la liste

/** Les champs du direct d'un match qui n'est pas en cours (fotMobProvider.js:761). */
const HORS_DIRECT = Object.freeze({ liveMinute: null, liveAddedTime: null, liveLabel: null, liveMaxTime: null, halfTime: false, homeRedCards: null, awayRedCards: null });

/** Le libellé du temps additionnel chez 365, par durée max de la période (règle 2) : « 45+x' », « 90+x' », x de 1 à 99. */
const TEMPS_ADDITIONNEL_365 = Object.freeze({ 45: /^45\+[1-9]\d?'$/, 90: /^90\+[1-9]\d?'$/ });

/** Le libellé d'une minute de jeu (règle 2) : gameTimeDisplay tel quel dans le temps additionnel, sinon `${gameTime}'`. */
function libelleDuJeu(game, minute, dureeMax) {
  if (minute === null) return null;
  const affiche = game?.gameTimeDisplay;
  const motif = dureeMax === 45 || dureeMax === 90 ? TEMPS_ADDITIONNEL_365[dureeMax] : null;
  if (motif && typeof affiche === 'string' && motif.test(affiche) && minute >= dureeMax) return affiche;
  return `${minute}'`;
}

/** Le temps additionnel annoncé (addedTime) : un entier > 0, sinon null (règle 2). */
function ajoutAnnonceDe(v) {
  const n = entierPublie(v);
  return n !== null && n > 0 ? n : null;
}

/** La pause de la prolongation (règle 3 bis) : un « Halftime » publié après cette minute de jeu n'est pas la mi-temps. */
const MI_TEMPS_MINUTE_MAX_365 = 60;
/** Les champs d'un match en cours dont la minute est INCONNUE (règle 2 bis, 3 bis) : ni minute, ni libellé, ni pause. */
const MINUTE_INCONNUE = Object.freeze({ liveMinute: null, liveAddedTime: null, liveLabel: null, liveMaxTime: null, halfTime: false, homeRedCards: null, awayRedCards: null });
/**
 * 3e relecture du 30/12/2026 (constat 2) : la classe « prolongation » des libellés, RECOPIÉE de libelleDuDirect.js
 * (CLASSES) : ce fichier n'importe rien (direct365.test.mjs, la pureté) ; un essai compare la copie à lireLibelle.
 */
const LIBELLES_DE_PROLONGATION_365 = /^(ET|AET|PET|Extra[\s-]?time|Prol\.?|Prolongation|Break)$/i;
/** La durée max d'une prolongation jouée (90 + 2 × 15). */
const DUREE_MAX_PROLONGATION_365 = 120;

/**
 * Les champs du direct d'un match en cours (règles 1 à 4). Les rouges : null (la liste ne les publie pas).
 * Relecture du 30/12/2026 (retenu 1, bloquant) — LA PROLONGATION N'EST JAMAIS LUE COMME DU TEMPS ADDITIONNEL NI COMME LA
 * VRAIE MI-TEMPS : 2 bis. en « 1st Half » / « 2nd Half », un gameTime au-delà de la durée max (45 / 90) n'est gardé que
 * sous la forme EXACTE « 45+x' » / « 90+x' » de gameTimeDisplay ; sinon (« 105' », « 91' », affichage absent…), la minute
 * est inconnue : liveMinute et liveLabel null, et etatDuDirect dit « minute inconnue », aucun pourcentage (un « 2nd Half »
 * gardé en prolongation serait sinon placé à 90+15, phase « jeu », et la mémoire noterait un « score de la 90e » avec les
 * buts de la prolongation). 3 bis. « Halftime » avec un gameTime lisible au-delà de la 60e (la pause de la prolongation) :
 * pas « HT » ni halfTime (le calcul partirait de la vraie mi-temps, 45 minutes à jouer au lieu de 15) : minute inconnue.
 * Si la mesure réelle du temps additionnel montre une autre forme que « 90+x' », le motif s'élargira à ce moment-là.
 */
function champsDuDirect(game, st) {
  const minute = minuteDe(game?.gameTime);
  if (st.etat === 'mi-temps') {
    if (minute !== null && minute > MI_TEMPS_MINUTE_MAX_365) return { ...MINUTE_INCONNUE };
    return { liveMinute: minute, liveAddedTime: null, liveLabel: 'HT', liveMaxTime: null, halfTime: true, homeRedCards: null, awayRedCards: null };
  }
  if (st.etat === 'en-cours') {
    const motif = TEMPS_ADDITIONNEL_365[st.liveMaxTime] ?? null;
    const affiche = game?.gameTimeDisplay;
    const auDelaDeLaDureeMax = minute !== null && Number.isInteger(st.liveMaxTime) && minute > st.liveMaxTime;
    if (auDelaDeLaDureeMax && !(motif && typeof affiche === 'string' && motif.test(affiche))) return { ...MINUTE_INCONNUE, liveMaxTime: st.liveMaxTime };
    return {
      liveMinute: minute,
      liveAddedTime: ajoutAnnonceDe(game?.addedTime),
      liveLabel: libelleDuJeu(game, minute, st.liveMaxTime),
      liveMaxTime: st.liveMaxTime,
      halfTime: false,
      homeRedCards: null,
      awayRedCards: null
    };
  }
  // 3e relecture du 30/12/2026 (constat 2) : un libellé de la classe prolongation (« ET », « Extra Time », « Break »…) avec
  // une minute de jeu AU-DELÀ de la 90e : la prolongation se joue. La minute est gardée, durée max 120, ni mi-temps ni
  // rouges : la mémoire note la prolongation jouée et fige le score de la 90e (memoireDuDirect.js). Sans cela, chaque relevé
  // « ET » serait lu comme la coupure d'avant la prolongation et réécrirait le score de la 90e, dit sûr, avec les buts de
  // la prolongation. À la 90e ou avant (la pause d'avant la prolongation), ou sans minute : les champs d'avant.
  if (st.etat === 'en-cours-inconnu' && minute !== null && minute > 90 && typeof st.libelle === 'string' && LIBELLES_DE_PROLONGATION_365.test(st.libelle)) {
    return { liveMinute: minute, liveAddedTime: null, liveLabel: null, liveMaxTime: DUREE_MAX_PROLONGATION_365, halfTime: false, homeRedCards: null, awayRedCards: null };
  }
  return { liveMinute: null, liveAddedTime: null, liveLabel: st.etat === 'tirs-au-but' ? 'Pen.' : st.libelle, liveMaxTime: null, halfTime: false, homeRedCards: null, awayRedCards: null };
}

/** Le coup d'envoi en ISO (UTC), ou null. */
function coupDEnvoiDe(startTime) {
  const t = typeof startTime === 'string' ? Date.parse(startTime) : Number.NaN;
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

const clubDe = (identite) => (typeof identite?.teamId === 'string' && RE_CLUB_FOTMOB.test(identite.teamId) ? identite.teamId : null);
const nomDe = (identite, competiteur) => texteDe(identite?.nom) ?? texteDe(identite?.nomFotmob) ?? texteDe(competiteur?.name);

/** Le score publié d'un camp, ou null : inconnu, ou tirs au but (règle 7). */
const butsDe = (st, competiteur) => (st.tirsAuBut ? null : entierPublie(competiteur?.score));

/**
 * LA RANGÉE DE LA LISTE DU JOUR d'un match 365Scores (`game` d'une liste, ou games[0] d'une réponse de statistiques),
 * champ par champ celle de lireListeDuJour (fotMobProvider.js:762-791). Options : `leagueKey` (meta365, format FotMob
 * « ccode|name »), `home` et `away` (les clubs d'identiteDuMatch365 : { teamId « fotmob-<n> » | null, nom, nomFotmob }).
 * `date` est le jour UTC du coup d'envoi (la liste se filtre par ce jour) ; `leagueId` le competitionId 365 (lu nulle
 * part). Un club non reconnu garde son nom 365, sans identifiant. Rend null si l'identifiant ou le statut est illisible
 * (règle 5), ou si les camps ne sont pas sûrs (règle 8).
 */
export function ligneDuDirect365(game, { leagueKey = null, home = null, away = null } = {}) {
  const matchId = idDuDirect365(game?.id);
  const st = statutDuDirect365(game);
  if (matchId === null || !st.lisible || !campsSurs(game)) return null;
  const kickoff = coupDEnvoiDe(game.startTime);
  const direct = st.enCours ? champsDuDirect(game, st) : HORS_DIRECT;
  return {
    matchId,
    leagueKey: texteDe(leagueKey),
    leagueId: entierPositif(game.competitionId),
    date: kickoff ? kickoff.slice(0, 10) : null,
    homeName: nomDe(home, game.homeCompetitor),
    awayName: nomDe(away, game.awayCompetitor),
    homeId: clubDe(home),
    awayId: clubDe(away),
    homeGoals: butsDe(st, game.homeCompetitor),
    awayGoals: butsDe(st, game.awayCompetitor),
    finished: st.finished,
    cancelled: st.cancelled,
    awarded: st.awarded,
    reason: st.reason,
    played: st.finished && !st.cancelled,
    kickoff,
    started: st.started,
    ...direct
  };
}

// ------------------------------------------------------------------ le détail (les statistiques)

/**
 * Les statistiques gardées, par identifiant 365Scores (sonde du 29/12, game/stats/?games=4757247), sous les clés de
 * STATS_DU_DIRECT (liveWatch.js:95-109). touches_opponent_box n'a pas d'équivalent chez 365 : jamais rempli.
 */
export const STATISTIQUES_DU_DIRECT_365 = Object.freeze([
  Object.freeze([76, 'expected_goals']),
  Object.freeze([79, 'xgot']),
  Object.freeze([24, 'big_chances']),
  Object.freeze([3, 'Total Shots']),
  Object.freeze([4, 'Shots on Goal']),
  Object.freeze([8, 'Corner Kicks']),
  Object.freeze([10, 'Ball Possession']),
  Object.freeze([12, 'Fouls']),
  Object.freeze([1, 'Yellow Cards']),
  Object.freeze([2, 'Red Cards']),
  Object.freeze([9, 'Offsides']),
  Object.freeze([23, 'Goalkeeper Saves'])
]);
const CLE_PAR_ID_365 = new Map(STATISTIQUES_DU_DIRECT_365);
/** Les statistiques qui ne peuvent être que des entiers (un « 1.5 » carton y est illisible). */
const ENTIERES = new Set(['Total Shots', 'Shots on Goal', 'Corner Kicks', 'Fouls', 'Yellow Cards', 'Red Cards', 'Offsides', 'Goalkeeper Saves', 'big_chances']);

/** La valeur d'une statistique 365Scores (texte « 41% », « 2.59 », « 0 ») en nombre >= 0, sinon null. */
export function valeurDeStatistique365(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^(\d{1,6}(?:\.\d{1,6})?)\s*%?$/);
  return m ? Number(m[1]) : null;
}

/** L'identifiant 365 d'un club (entier positif), ou null. */
const id365De = (v) => entierPositif(v);

/** Les statistiques d'une réponse, par camp, aux clés FotMob ; une valeur illisible ou contredite par un doublon : absente. */
function statistiquesParCamp(lignes, idDomicile, idExterieur) {
  const vus = { home: new Map(), away: new Map() };
  for (const s of Array.isArray(lignes) ? lignes : []) {
    const cle = CLE_PAR_ID_365.get(Number(s?.id));
    if (!cle) continue;
    const club = id365De(s?.competitorId);
    const camp = club === null ? null : club === idDomicile ? 'home' : club === idExterieur ? 'away' : null;
    if (!camp) continue;
    let v = valeurDeStatistique365(s?.value);
    if (v !== null && ENTIERES.has(cle) && !Number.isInteger(v)) v = null;
    const avant = vus[camp].get(cle);
    if (avant === undefined) vus[camp].set(cle, v);
    else if (avant !== v) vus[camp].set(cle, null);
  }
  const garder = (m) => Object.fromEntries([...m].filter(([, v]) => v !== null));
  return { home: garder(vus.home), away: garder(vus.away) };
}

/** Le détail ILLISIBLE d'un match (règle 8) : tout à null, sauf l'identifiant et la couverture. */
function detailIllisible(matchId) {
  return {
    matchId,
    started: null,
    finished: null,
    cancelled: null,
    homeGoals: null,
    awayGoals: null,
    ...HORS_DIRECT,
    halfTime: null,
    homeRedCards: null,
    awayRedCards: null,
    xgHome: null,
    xgAway: null,
    stats: null,
    coverage: '365'
  };
}

/**
 * LE DÉTAIL D'UN MATCH (fetchLiveDetail, fotMobProvider.js:902-916) lu dans une réponse de statistiques 365Scores
 * (`{ statistics: [...], games: [game] }`). Options : `matchId` (l'identifiant du Direct 365 ; sinon celui de games[0]),
 * `homeId365` / `awayId365` (les clubs 365 de la dernière rangée de liste, quand games[0] manque). Les champs en direct
 * viennent de games[0] (mêmes règles que la liste, temps additionnel et tirs au but compris), gardé même sans aucune
 * statistique ; les rouges de la statistique 2 (« 0 » → 0 ; absente → null) ; xG de la 76 ; `stats` { home, away } aux
 * clés de STATS_DU_DIRECT, ou null si aucune n'est lisible ; coverage « 365 ». Un games[0] absent ou à statut illisible :
 * started, finished, cancelled, halfTime et le score à null (inconnus). Un games[0] aux camps pas sûrs : tout illisible.
 */
export function detailDuDirect365(reponse, { matchId = null, homeId365 = null, awayId365 = null } = {}) {
  if (!estObjet(reponse)) return null;
  const games = Array.isArray(reponse.games) ? reponse.games : [];
  const demande = gameIdDuDirect365(matchId);
  const game = (demande !== null ? games.find((g) => entierPositif(g?.id) === demande) : games.length === 1 ? games[0] : null) ?? null;
  const id = demande !== null ? idDuDirect365(demande) : idDuDirect365(game?.id);
  if (game && !campsSurs(game)) return detailIllisible(id);
  const st = game ? statutDuDirect365(game) : null;
  const lu = Boolean(st?.lisible);

  const idDomicile = id365De(game?.homeCompetitor?.id) ?? id365De(homeId365);
  const idExterieur = id365De(game?.awayCompetitor?.id) ?? id365De(awayId365);
  const camps = idDomicile !== null && idExterieur !== null && idDomicile !== idExterieur;
  const stats = camps ? statistiquesParCamp(reponse.statistics, idDomicile, idExterieur) : { home: {}, away: {} };
  const aDesStats = Object.keys(stats.home).length > 0 || Object.keys(stats.away).length > 0;
  const nombre = (camp, cle) => (Number.isFinite(stats[camp][cle]) ? stats[camp][cle] : null);

  const direct = lu ? (st.enCours ? champsDuDirect(game, st) : HORS_DIRECT) : { ...HORS_DIRECT, halfTime: null };
  return {
    matchId: id,
    started: lu ? st.started : null,
    finished: lu ? st.finished : null,
    cancelled: lu ? st.cancelled : null,
    homeGoals: lu ? butsDe(st, game.homeCompetitor) : null,
    awayGoals: lu ? butsDe(st, game.awayCompetitor) : null,
    ...direct,
    homeRedCards: nombre('home', 'Red Cards'),
    awayRedCards: nombre('away', 'Red Cards'),
    xgHome: nombre('home', 'expected_goals'),
    xgAway: nombre('away', 'expected_goals'),
    stats: aDesStats ? stats : null,
    coverage: '365'
  };
}

// ------------------------------------------------------------------ les adresses

/** L'origine des listes de cotes : BASE de scores365Odds.js (l. 100). */
const BASE_DES_LISTES_365 = 'https://webws.365scores.com/web';
/** L'origine et les paramètres du client : ORIGINE_365, BASE et PARAMETRES_365 de client365.js (l. 88-91). */
const BASE_DU_CLIENT_365 = 'https://webws.365scores.com/web';
const PARAMETRES_DU_CLIENT_365 = 'appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5';
/** « 2026-10-04 » -> « 04/10/2026 », le format de la source (scores365Odds.js, jjmmaaaa). */
const jjmmaaaa = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Le jour UTC (AAAA-MM-JJ) d'un instant, ou null si l'instant n'est pas une date lisible. */
function jourUtcDe(t) {
  const d = new Date(t);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
}

/**
 * LES JOURS DE LA LISTE à l'instant `t` (millisecondes), D2 : avant 06:00 UTC, TOUJOURS la veille et le jour (une seule
 * requête startDate = veille, endDate = jour : un match commencé avant minuit UTC reste lu) ; à partir de 06:00 UTC, le
 * jour seul. Rend { debut, fin } (AAAA-MM-JJ), ou null si `t` n'est pas un instant lisible.
 */
export function joursDeLaListe365(t) {
  if (typeof t !== 'number' || !Number.isFinite(t)) return null;
  const jour = jourUtcDe(t);
  if (jour === null) return null;
  if (new Date(t).getUTCHours() >= HEURE_DE_LA_VEILLE_UTC) return { debut: jour, fin: jour };
  const veille = jourUtcDe(t - JOUR_MS);
  return veille === null ? null : { debut: veille, fin: jour };
}

/**
 * L'adresse de la LISTE LÉGÈRE (les seuls matchs en cours, avec le 1N2 de Bet365) du jour UTC `debut` au jour UTC `fin`
 * (`fin` = `debut` par défaut) : RECOPIÉE de urlListe(jour, { direct: true }) de server/src/data/providers/scores365Odds.js
 * (l. 303-306), qu'on n'importe pas : ce module ouvre la base (il importe openDb). L'essai direct365.test.mjs lit
 * scores365Odds.js comme un fichier et compare les deux adresses. Un jour qui n'est pas AAAA-MM-JJ, ou une fin avant le
 * début : null.
 */
export function adresseDeLaListe365(debut, fin = debut) {
  if (typeof debut !== 'string' || !RE_JOUR.test(debut) || typeof fin !== 'string' || !RE_JOUR.test(fin) || fin < debut) return null;
  return `${BASE_DES_LISTES_365}/games/?appTypeId=1&langId=1&timezoneName=UTC&userCountryId=5&sports=1&startDate=${jjmmaaaa(debut)}&endDate=${jjmmaaaa(fin)}&showOdds=true&onlyLiveGames=true`;
}

/**
 * L'adresse des STATISTIQUES d'un match (D1) : RECOPIÉE de urls365.statistiques de client365.js (l. 274), lue par
 * client.cotes(adresse, { redemande: false }) et JAMAIS par client.statistiques, dont le type « statistiques » est
 * plafonné à 300 par jour pour l'étape des statistiques d'équipe des passes (etapes365.js:1183). L'essai lit client365.js
 * comme un fichier et compare. Un gameId non entier, ≤ 0 ou de plus de 10 chiffres : null.
 */
export function adresseDesStatistiques365(gameId) {
  const n = entierPositif(gameId);
  if (n === null || n > GAMEID_MAX) return null;
  return `${BASE_DU_CLIENT_365}/game/stats/?${PARAMETRES_DU_CLIENT_365}&games=${n}`;
}
