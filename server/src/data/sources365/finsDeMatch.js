/**
 * finsDeMatch.js — LA FIN D'UN MATCH 365SCORES, traduite dans le vocabulaire en place (étape S1 du branchement sur
 * 365Scores, décision 76 ; plan v2, § 4 et § 11 ; écrit le 02/12/2026).
 * -----------------------------------------------------------------------
 * Pourquoi c'est bloquant : le règlement ne règle un match prolongé sur le score de la 90e QUE SI sa rangée du magasin
 * porte exactement meta.reason = 'afterextra' ou 'afterpenalties' (settlementService.js, PROLONGATION) ; sinon il le
 * règle sur le score final, sans alerte. Une fin mal lue, c'est un pari réglé sur le mauvais score.
 *
 * Entrée : l'objet `game` d'une réponse webws.365scores.com/web/game/?gameId=… demandée avec langId=1 (libellés en
 * anglais). Une rangée de liste (games/results/) se lit aussi, mais elle n'a pas de déroulé : jamais « cohérente ».
 * Sortie (le contrat) :
 *   {
 *     etat: 'fini' | 'a-venir' | 'en-cours' | 'reporte' | 'annule' | 'abandonne' | 'attribue' | 'inconnu',
 *     reason: null | 'afterextra' | 'afterpenalties' | 'postponed' | 'cancelled' | 'abandoned' | 'awarded_win',
 *     scoreFinal: { home, away } | null,  // après 90 ou 120 minutes, SANS la séance de tirs au but
 *     scoreA90: { home, away } | null,    // recompté dans le déroulé, JAMAIS lu dans le bloc « End of 90 Minutes »
 *     tirsAuBut: { home, away } | null,   // seulement s'il est sûr
 *     buts: [{ type: 'goal', minute, side, addedTime?, ownGoal?, penalty? }],  // le format de butsA90 (dayTable.js)
 *     coherent: true | false,
 *     motifs: [ '…' ]                     // pourquoi incohérent ou inconnu, en clair
 *   }
 * Les mots de `reason` sont ceux de FotMob déjà lus par le code en place (meta.reason) : 'afterextra' et
 * 'afterpenalties' (règlement, magasin), 'awarded_win' (attribué : settlementService, dayTable), 'postponed',
 * 'cancelled' et 'abandoned' (non joués : coupes/confrontations.js, cartons/lectureDesCartons.js). 'fini' en temps
 * réglementaire : null, comme FotMob, qui n'écrit pas « finished » dans meta.reason (fotMobProvider.js, mapMeta).
 *
 * LA RÈGLE POUR L'APPELANT (plan v2, R8) : un score n'entre « joué » nulle part sans `etat === 'fini'` ET
 * `coherent === true`. `coherent` n'est vrai QUE pour un match fini dont le score est prouvé par son déroulé ; un match
 * reporté, annulé, abandonné, attribué, à venir, en cours ou inconnu rend toujours `coherent: false`. Un match
 * « attribué » garde son score officiel dans `scoreFinal` (celui de la fédération, comme FotMob le range avec
 * meta.awarded), jamais un score de terrain.
 *
 * Fonctions PURES : aucun réseau, aucun fichier, aucun import (ni moteur, ni magasin). L'objet reçu n'est jamais modifié.
 *
 * Les pièges de 365Scores, mesurés le 02/12/2026 (témoins dans server/data/fixtures/365/fins/) :
 *  1. Le score publié peut CONTENIR la séance de tirs au but : Vicenza – Catania (Coppa Italia, 08/08/2026) est publié
 *     4-5, FotMob dit 1-1 (tirs au but 3-4), et le déroulé n'a que deux buts. → le contrôle de cohérence.
 *     Même famille : JOS Watergraafsmeer – T.E.C. (KNVB, 23/09) publié 4-4, déroulé 3-4.
 *  2. Le bloc « End of 90 Minutes » (étape 9) est FAUX après une prolongation : Cartagena – Elche (Copa del Rey, 01/12)
 *     4-3 au lieu de 3-3 ; VPV Purmersteijn – Gemert (KNVB, 29/10) 2-0 au lieu de 0-0. → le score à la 90e est
 *     recompté dans le déroulé ; ce bloc n'est jamais lu.
 *  3. Les chiffres de la séance se contredisent (étape « Penalties », phrase « … has won X-Y after Penalties »,
 *     penaltyScore des listes) : tantôt la séance seule, tantôt score + séance, tantôt rien d'explicable (Hellas
 *     Verona – Virtus Entella : déroulé 3-2, phrase 8-7). → tirsAuBut seulement si le déroulé et au moins deux chiffres
 *     publiés s'accordent, sans aucune contradiction.
 *  4. « Just Ended » (juste après le coup de sifflet) a le même statusId que « Ended » (3) : c'est un libellé
 *     transitoire, rendu « inconnu » ; la passe suivante lit le libellé définitif.
 *  5. Une coupe peut aller aux tirs au but SANS prolongation (Coppa Italia, Catanzaro – Südtirol : pas d'étape 10).
 *  6. Le contre-son-camp est un « Goal » de sous-type 2 (« Own Goal ») rangé au club CRÉDITÉ (competitorId), le
 *     buteur étant de l'autre club (Angers – Lens, Milan – Frosinone : buteur dans game.members de l'adversaire).
 * -----------------------------------------------------------------------
 */

/**
 * Les fins reconnues : le libellé exact (statusText), ses libellés courts et son statusId, vus sur les témoins. Un
 * désaccord entre eux, ou un statusGroup autre que 4, rend la fin INCONNUE : jamais une fin normale.
 */
export const FINS_365 = Object.freeze([
  Object.freeze({ libelle: 'Ended', courts: Object.freeze(['Ended']), statusId: 3, etat: 'fini', reason: null }),
  Object.freeze({ libelle: 'After ET', courts: Object.freeze(['After ET']), statusId: 154, etat: 'fini', reason: 'afterextra' }),
  Object.freeze({ libelle: 'After Penalties', courts: Object.freeze(['After Penalties']), statusId: 155, etat: 'fini', reason: 'afterpenalties' }),
  Object.freeze({ libelle: 'Postponed', courts: Object.freeze(['Post.']), statusId: 5, etat: 'reporte', reason: 'postponed' }),
  Object.freeze({ libelle: 'Cancelled', courts: Object.freeze(['Canc.']), statusId: 119, etat: 'annule', reason: 'cancelled' }),
  Object.freeze({ libelle: 'Awarded', courts: Object.freeze(['Awarded']), statusId: 167, etat: 'attribue', reason: 'awarded_win' }),
  // SUPPOSÉ, sans témoin : aucun match abandonné trouvé chez 365Scores le 02/12 (55 listes, 1 627 rangées ; 35 feuilles).
  // Sans risque : un abandon n'est ni réglé ni écrit comme un résultat, exactement comme une fin inconnue.
  Object.freeze({ libelle: 'Abandoned', courts: null, statusId: null, etat: 'abandonne', reason: 'abandoned' })
]);

/** Libellés vus, mais qui ne sont pas une fin définitive. */
const TRANSITOIRES = Object.freeze({
  'Just Ended':
    'libellé transitoire « Just Ended » (même statusId que « Ended ») : le libellé définitif (« Ended », « After ET » ou « After Penalties ») viendra à la passe suivante'
});

/** Un libellé « à venir » ou « en cours » qui parle d'un report, d'un arrêt ou d'un tapis vert : jamais lu comme tel. */
const SUSPECT = /postpon|delay|cancel|abandon|suspend|interrupt|award|walkover|\bTBD\b|\bTBA\b/i;

/**
 * La période d'un événement. Témoins (les 20 feuilles à déroulé) : statut 6 / étape 7 = 1re mi-temps ; 8 / 9 = 2e mi-temps, temps
 * additionnel compris (90+6 = gameTime 90 et addedTime 6) ; 10 / 10 = prolongation, ses deux moitiés (92e à 116e vues) ;
 * 11 / 11 = séance de tirs au but (gameTime 121 et plus). Un numéro inconnu n'est jamais deviné.
 */
const PERIODE_PAR_ETAPE = new Map([[7, 'mt1'], [9, 'mt2'], [10, 'prolongation'], [11, 'seance']]);
const PERIODE_PAR_STATUT = new Map([[6, 'mt1'], [8, 'mt2'], [10, 'prolongation'], [11, 'seance']]);
const REGLEMENTAIRE = new Set(['mt1', 'mt2', 'reglementaire']);

const ETAPE_COURANTE = 1;
const ETAPE_PROLONGATION = 10;
const ETAPE_SEANCE = 11;
const TYPE_BUT = 1;
const SOUS_TYPE_CSC = 2;
const SOUS_TYPE_PENALTY = 3;

/** Un nombre fini, sinon null (Number(null) vaudrait 0 : jamais). */
const nombre = (x) => {
  if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};
/** Un nombre de buts publié : entier >= 0 ; 365Scores écrit -1 quand il n'y en a pas. */
const entier = (x) => {
  const n = nombre(x);
  return n !== null && Number.isInteger(n) && n >= 0 ? n : null;
};
const paire = (h, a) => {
  const home = entier(h);
  const away = entier(a);
  return home === null || away === null ? null : { home, away };
};
const enClair = (p) => (p ? `${p.home}-${p.away}` : 'aucun');
const egales = (p, q) => Boolean(p && q && p.home === q.home && p.away === q.away);
const etapeDe = (game, id) => (Array.isArray(game?.stages) ? game.stages.find((s) => nombre(s?.id) === id) ?? null : null);

/** Ce que dit le libellé : { etat, reason, motifs }. */
function lireLeLibelle(game) {
  const texte = String(game.statusText ?? '').trim();
  const court = String(game.shortStatusText ?? '').trim();
  const groupe = nombre(game.statusGroup);
  const fin = FINS_365.find((f) => f.libelle === texte);
  if (fin) {
    const motifs = [];
    if (groupe !== 4) motifs.push(`libellé « ${texte} » avec un statusGroup ${game.statusGroup ?? 'absent'} (4 attendu)`);
    if (fin.courts && court && !fin.courts.includes(court)) motifs.push(`libellé court « ${court} » contraire à « ${texte} »`);
    if (fin.statusId !== null && nombre(game.statusId) !== null && nombre(game.statusId) !== fin.statusId) {
      motifs.push(`statusId ${game.statusId} contraire à « ${texte} » (${fin.statusId} attendu)`);
    }
    if (motifs.length) return { etat: 'inconnu', reason: null, motifs: [`fin inconnue : ${motifs.join(' ; ')}`] };
    return { etat: fin.etat, reason: fin.reason, motifs: [] };
  }
  if (Object.hasOwn(TRANSITOIRES, texte)) return { etat: 'inconnu', reason: null, motifs: [TRANSITOIRES[texte]] };
  if ((groupe === 1 || groupe === 2 || groupe === 3) && !SUSPECT.test(`${texte} ${court}`)) {
    return { etat: groupe === 3 ? 'en-cours' : 'a-venir', reason: null, motifs: [] };
  }
  return {
    etat: 'inconnu',
    reason: null,
    motifs: [`libellé non reconnu « ${texte || '(vide)'} » / « ${court || '(vide)'} » (statusGroup ${game.statusGroup ?? 'absent'}, statusId ${game.statusId ?? 'absent'}) : jamais une fin normale`]
  };
}

/** La période d'un événement de but : { periode } ou { erreur }. L'étape et le statut d'abord, la minute sinon. */
function periodeDe(e) {
  const minute = nombre(e?.gameTime);
  const parEtape = nombre(e?.stageId) === null ? null : PERIODE_PAR_ETAPE.get(nombre(e.stageId)) ?? false;
  const parStatut = nombre(e?.statusId) === null ? null : PERIODE_PAR_STATUT.get(nombre(e.statusId)) ?? false;
  if (parEtape === false || parStatut === false) return { erreur: `période inconnue (étape ${e.stageId ?? 'absente'}, statut ${e.statusId ?? 'absent'})` };
  if (parEtape && parStatut && parEtape !== parStatut) return { erreur: `étape ${e.stageId} et statut ${e.statusId} en désaccord` };
  let periode = parEtape ?? parStatut;
  if (!periode) {
    // Ni étape ni statut : la minute (le temps additionnel est à part : 90+6 = gameTime 90, addedTime 6).
    if (minute === null) return { erreur: 'ni étape, ni statut, ni minute' };
    periode = minute <= 90 ? 'reglementaire' : minute <= 120 ? 'prolongation' : 'seance';
  }
  // La minute doit dire la même chose que la période, à la frontière qui compte : la 90e.
  if (minute !== null && REGLEMENTAIRE.has(periode) && minute > 90) return { erreur: `minute ${minute} rangée dans le temps réglementaire` };
  if (minute !== null && periode === 'prolongation' && (minute <= 90 || minute > 120)) return { erreur: `minute ${minute} rangée dans la prolongation` };
  return { periode };
}

/** « 12′ », « 90+6′ » : pour les motifs. */
const minuteEnClair = (e) => `${e?.gameTime ?? '?'}${nombre(e?.addedTime) > 0 ? `+${e.addedTime}` : ''}′`;

/**
 * Le déroulé : les buts du jeu (séance exclue) au format de butsA90, les buts de la séance, et les écarts qui
 * interdisent de s'y fier. Seuls les événements de type 1 (« Goal ») sont des buts : ni « Goal Disallowed » (11),
 * ni « Penalty Miss » (6).
 */
function lireLeDeroule(game, reason) {
  const ecarts = [];
  const buts = [];
  const seance = { home: 0, away: 0 };
  const a90 = { home: 0, away: 0 };
  const total = { home: 0, away: 0 };
  const idDom = nombre(game.homeCompetitor?.id);
  const idExt = nombre(game.awayCompetitor?.id);
  const clubDuJoueur = new Map();
  for (const m of Array.isArray(game.members) ? game.members : []) {
    if (nombre(m?.id) !== null && nombre(m?.competitorId) !== null) clubDuJoueur.set(nombre(m.id), nombre(m.competitorId));
  }
  for (const e of game.events) {
    if (nombre(e?.eventType?.id) !== TYPE_BUT) continue;
    const nom = e.eventType?.name;
    if (nom !== undefined && nom !== null && String(nom).trim() !== 'Goal') {
      ecarts.push(`événement de type 1 nommé « ${nom} » (« Goal » attendu)`);
      continue;
    }
    const club = nombre(e.competitorId);
    const side = club !== null && club === idDom ? 'home' : club !== null && club === idExt ? 'away' : null;
    if (!side) {
      ecarts.push(`but de la ${minuteEnClair(e)} rangé à un club inconnu (${e.competitorId ?? 'absent'})`);
      continue;
    }
    const { periode, erreur } = periodeDe(e);
    if (erreur) {
      ecarts.push(`but de la ${minuteEnClair(e)} : ${erreur}`);
      continue;
    }
    if (periode === 'seance') {
      seance[side]++;
      continue;
    }
    const contreSonCamp = nombre(e.eventType?.subTypeId) === SOUS_TYPE_CSC || /own\s*goal/i.test(String(e.eventType?.subTypeName ?? ''));
    // Le contre-son-camp est rangé au club CRÉDITÉ ; son buteur, quand game.members le connaît, est de l'autre club.
    if (contreSonCamp && clubDuJoueur.has(nombre(e.playerId)) && clubDuJoueur.get(nombre(e.playerId)) === club) {
      ecarts.push(`contre-son-camp de la ${minuteEnClair(e)} rangé au club du buteur : camp crédité incertain`);
      continue;
    }
    const minute = nombre(e.gameTime);
    if (minute === null) {
      ecarts.push('but sans minute : le déroulé ne suit pas le contrat de butsA90');
      continue;
    }
    if (periode === 'prolongation' && reason === null) ecarts.push(`but de prolongation (${minuteEnClair(e)}) dans un match fini en temps réglementaire`);
    const but = { type: 'goal', minute, side };
    const plus = nombre(e.addedTime);
    if (plus !== null && plus > 0) but.addedTime = plus;
    if (contreSonCamp) but.ownGoal = true;
    else if (nombre(e.eventType?.subTypeId) === SOUS_TYPE_PENALTY) but.penalty = true;
    buts.push(but);
    total[side]++;
    if (periode !== 'prolongation') a90[side]++;
  }
  if (seance.home + seance.away > 0 && reason !== 'afterpenalties') {
    ecarts.push(`${seance.home + seance.away} tir(s) au but réussi(s) dans un match sans séance de tirs au but`);
  }
  return { buts, seance, a90, total, ecarts };
}

/** Les deux chiffres de la phrase « X has won 5-4 after Penalties » (ordre domicile-extérieur), sinon null. */
function chiffresDeLaPhrase(phrase) {
  const m = /(\d+)\s*-\s*(\d+)\s*after\s+penalties/i.exec(String(phrase ?? ''));
  return m ? paire(m[1], m[2]) : null;
}

/**
 * La séance de tirs au but, SEULEMENT si elle est sûre : le déroulé (tirs réussis de l'étape 11) donne un vainqueur,
 * au moins deux chiffres publiés le confirment (lus comme la séance seule OU comme score + séance), aucun ne le
 * contredit, et le vainqueur désigné par la source est le même. Sinon null, avec le motif.
 */
function lesTirsAuBut(game, deroule, scoreFinal) {
  const t = deroule.seance;
  if (t.home + t.away === 0) return { valeur: null, motif: 'tirs au but inconnus : aucun tir réussi dans le déroulé' };
  if (t.home === t.away) return { valeur: null, motif: `tirs au but inconnus : le déroulé donne ${enClair(t)}, sans vainqueur (séance incomplète)` };
  const cumul = { home: scoreFinal.home + t.home, away: scoreFinal.away + t.away };
  const etape = etapeDe(game, ETAPE_SEANCE);
  const publies = [
    ['les chiffres en plus de l’étape « Penalties »', paire(etape?.homeCompetitorExtraScore, etape?.awayCompetitorExtraScore)],
    ['l’étape « Penalties »', paire(etape?.homeCompetitorScore, etape?.awayCompetitorScore)],
    ['la phrase du vainqueur', chiffresDeLaPhrase(game.winDescription)],
    ['penaltyScore', paire(game.homeCompetitor?.penaltyScore, game.awayCompetitor?.penaltyScore)]
  ];
  let accords = 0;
  const contraires = [];
  for (const [nom, p] of publies) {
    if (!p) continue;
    if (egales(p, t) || egales(p, cumul)) accords++;
    else contraires.push(`${nom} ${enClair(p)}`);
  }
  const vDom = game.homeCompetitor?.isWinner === true;
  const vExt = game.awayCompetitor?.isWinner === true;
  if (vDom !== vExt && (vDom ? t.home < t.away : t.away < t.home)) contraires.push(`le vainqueur désigné (${vDom ? 'domicile' : 'extérieur'})`);
  if (contraires.length) return { valeur: null, motif: `tirs au but non sûrs : le déroulé donne ${enClair(t)}, contredit par ${contraires.join(', ')}` };
  if (accords < 2) return { valeur: null, motif: `tirs au but non sûrs : le déroulé donne ${enClair(t)}, confirmé par ${accords} chiffre publié sur 2 exigés` };
  return { valeur: { home: t.home, away: t.away }, motif: null };
}

/** Les contrôles du score publié d'un match fini : les écarts trouvés (vide = rien à redire). */
function controlerLeScorePublie(game, reason, publie) {
  const ecarts = [];
  if (!publie) {
    ecarts.push(`score publié illisible (${game.homeCompetitor?.score ?? 'absent'}-${game.awayCompetitor?.score ?? 'absent'})`);
    return ecarts;
  }
  const courante = etapeDe(game, ETAPE_COURANTE);
  const scoreCourant = paire(courante?.homeCompetitorScore, courante?.awayCompetitorScore);
  if (courante && !egales(scoreCourant, publie)) ecarts.push(`score publié ${enClair(publie)} ≠ étape « Current » ${enClair(scoreCourant)}`);
  const prolongation = etapeDe(game, ETAPE_PROLONGATION);
  if (prolongation && reason === null) ecarts.push('étape « Extra Time » dans un match fini en temps réglementaire');
  else if (prolongation) {
    const scoreProlongation = paire(prolongation.homeCompetitorScore, prolongation.awayCompetitorScore);
    if (!egales(scoreProlongation, publie)) ecarts.push(`score publié ${enClair(publie)} ≠ étape « Extra Time » ${enClair(scoreProlongation)}`);
  }
  if (etapeDe(game, ETAPE_SEANCE) && reason !== 'afterpenalties') ecarts.push('étape « Penalties » dans un match sans séance de tirs au but');
  return ecarts;
}

/** Pourquoi un match qui n'est pas « fini » ne donne aucun score joué. */
function motifSansScore(etat, publie) {
  switch (etat) {
    case 'reporte':
      return 'match reporté : aucun score';
    case 'annule':
      return 'match annulé : aucun score';
    case 'abandonne':
      return `match abandonné : le score à l'arrêt (${enClair(publie)}) n'est pas un résultat`;
    case 'attribue':
      return `match attribué sur tapis vert : score officiel ${enClair(publie)}, aucun but joué — jamais réglé comme un score de terrain`;
    case 'a-venir':
      return 'match à venir : aucun score';
    case 'en-cours':
      return `match en cours : ${enClair(publie)} n'est pas un score final`;
    default:
      return `aucun score retenu (score publié : ${enClair(publie)})`;
  }
}

/**
 * La fin d'un match 365Scores (contrat en tête du fichier). Ne lève jamais : une réponse illisible rend
 * `etat: 'inconnu'` avec son motif.
 */
export function finDeMatch365(game) {
  const r = { etat: 'inconnu', reason: null, scoreFinal: null, scoreA90: null, tirsAuBut: null, buts: [], coherent: false, motifs: [] };
  if (!game || typeof game !== 'object' || Array.isArray(game)) {
    r.motifs.push('réponse sans objet « game »');
    return r;
  }
  const libelle = lireLeLibelle(game);
  r.etat = libelle.etat;
  r.reason = libelle.reason;
  r.motifs.push(...libelle.motifs);
  const publie = paire(game.homeCompetitor?.score, game.awayCompetitor?.score);
  if (r.etat !== 'fini') {
    // Le score officiel d'un match attribué est gardé (FotMob le range ainsi, avec meta.awarded) ; aucun autre.
    if (r.etat === 'attribue') r.scoreFinal = publie;
    r.motifs.push(motifSansScore(r.etat, publie));
    return r;
  }

  const ecarts = controlerLeScorePublie(game, r.reason, publie);
  if (!Array.isArray(game.events)) {
    ecarts.push('aucun déroulé (pas de tableau « events ») : le score ne peut pas être prouvé');
  } else {
    const deroule = lireLeDeroule(game, r.reason);
    r.buts = deroule.buts;
    ecarts.push(...deroule.ecarts);
    if (publie && !egales(deroule.total, publie)) {
      ecarts.push(`score publié ${enClair(publie)} ≠ buts du déroulé ${enClair(deroule.total)} (séance de tirs au but exclue)`);
    }
    if (!ecarts.length) {
      r.coherent = true;
      r.scoreFinal = publie;
      r.scoreA90 = { home: deroule.a90.home, away: deroule.a90.away };
      if (r.reason === 'afterpenalties') {
        const tab = lesTirsAuBut(game, deroule, publie);
        r.tirsAuBut = tab.valeur;
        if (tab.motif) r.motifs.push(tab.motif);
      }
    }
  }
  if (ecarts.length) r.motifs.unshift(...ecarts.map((x) => `fin incohérente : ${x}`));
  return r;
}
