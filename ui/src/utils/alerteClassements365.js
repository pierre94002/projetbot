/**
 * alerteClassements365.js — les textes de l'alerte durable `classements365` (lot D-2b, 14/12/2026 ; conception D v2 § 1.8,
 * additif v3 B18 : T80).
 * -----------------------------------------------------------------------
 * L'étape « Classements officiels (365Scores) » (server/src/data/sources365/etapes365.js, lots D-2a et D-2a-b) pose, pour
 * chaque compétition qu'elle n'a pas pu mettre à jour (ou dont la table neuve est à vérifier), une ligne d'alerte PAR MOTIF :
 * une compétition peut donc avoir plusieurs lignes. Valeur : { depuis, lignes: [{ league, motif, texte, depuis }],
 * updatedAt }. Le `texte` de chaque ligne est écrit par le serveur (avec la cause précise) ; ce fichier dit le MOTIF en mots
 * simples, l'issue d'une compétition dans la passe, et les détails de l'étape (essais en échec, relectures « 365Scores en
 * retard », compétitions retenues jusqu'au lendemain).
 * Fichier NEUF, à part, pur (ni Vue, ni réseau, ni navigateur). Montré dans RefreshStatusPanel.vue (note « Lot D-2b »).
 * Les codes doivent rester ceux du serveur : MOTIFS_CLASSEMENTS_365 (classements365.js) — classements365Ecran.test.mjs
 * (T80) le vérifie ; un code inconnu est dit tel quel, jamais caché.
 * Lot D-2c (corrections de la relecture Fable du lot D-2b) : la note compte les COMPÉTITIONS, pas les lignes (constat C) ;
 * sa phrase fixe est vraie pour tous les motifs, et les lignes « pour information » (table écrite, à vérifier une fois) sont
 * dites à part (constat D) ; les issues des arrêts du client ont leur texte (constat V) ; une ligne « pas-relu » montre le
 * seul texte du serveur, et l'heure s'écrit comme celle du serveur, « 10/12 à 0 h 31 » (constat X).
 * Lot D-3b (constat i-F de la relecture Fable du lot D-3) : ce que l'écran montre AUJOURD'HUI. RefreshStatusPanel.vue
 * n'importe que les fonctions du texte, des lignes et du titre de l'alerte : texteAlerteClassements365,
 * lignesAlerteClassements365 et titreAlerteClassements365. Les détails de l'étape, detailsClassements365 (et
 * debutDesRetenuesClassements365, qu'elle appelle : « Retenue jusqu’au JJ/MM »), ne sont montrés par AUCUN écran
 * aujourd'hui (aucun composant ne les importe) : à brancher dans un lot d'écran.
 * -----------------------------------------------------------------------
 */

/** Les motifs des lignes d'alerte (codes figés côté serveur : MOTIFS_CLASSEMENTS_365), en mots simples. */
export const MOTIFS_ALERTE_CLASSEMENTS_365 = Object.freeze({
  'sans-depart': 'Pas de point de départ : l’appli ne sait pas à quelle table du magasin correspond celle de 365Scores',
  'club-inconnu': 'Un club du classement de 365Scores n’est pas connu de l’appli',
  'club-hors-ligue': 'Des clubs de 365Scores ne sont dans aucune table de la saison au magasin',
  'clubs-changes': 'Une table n’a plus les mêmes clubs que celle du magasin',
  'nom-deja-pris': 'Le nom d’une table est déjà pris par une autre table de la saison',
  'moins-de-joues': 'Moins de matchs joués chez 365Scores qu’au magasin',
  'saut-de-joues': 'Trop de matchs joués d’un coup pour le temps écoulé',
  'phase-finie-differente': 'Une phase finie change chez 365Scores (mêmes matchs joués, un chiffre différent) : à décider à la main',
  'phase-precedente-incomplete': 'Une nouvelle phase commence alors que la phase d’avant n’est pas complète au magasin',
  'penalite-disparue': 'Une pénalité de points a disparu chez 365Scores : à décider à la main',
  'saison-inattendue': '365Scores publie une autre saison que celle attendue',
  'saison-neuve-noms': 'Saison neuve : les tables ont pris les noms de 365Scores, à vérifier une fois',
  'vues-incoherentes': 'Les tableaux domicile et extérieur de 365Scores ne collent pas avec le classement',
  forme: '365Scores répond sous une forme que l’appli ne sait pas lire',
  introuvable: 'Compétition introuvable chez 365Scores',
  parametre: 'Demande mal formée par l’appli (un défaut chez nous) : rien n’a été demandé à 365Scores',
  vide: 'Classement vide chez 365Scores alors que la compétition joue',
  echec: 'Erreur pendant la lecture ou l’écriture de ce classement : rien d’écrit',
  'pas-relu': 'Pas relu depuis plus de 48 h',
  // [Lot D-6a (21/12/2026) : ajout] La règle (f) (sans « Pour information » : l'écran l'ajoute).
  'vues-du-magasin': 'Table de 365Scores écrite avec les tableaux domicile et extérieur de nos résultats'
});

/**
 * Lot D-2c (constat D) : les motifs « pour information » — ceux que le plan pose SANS refuser la table (`ligner`,
 * classements365.js) : la table a été ÉCRITE, elle est seulement à vérifier une fois. Une compétition n'est « pour
 * information » que si TOUTES ses lignes ont un de ces motifs.
 */
// [Lot D-6a (21/12/2026) : ajout] + « vues-du-magasin » (règle (f) : la table a été écrite, avec nos tableaux).
export const MOTIFS_D_INFORMATION_CLASSEMENTS_365 = Object.freeze(['phase-precedente-incomplete', 'saison-neuve-noms', 'vues-du-magasin']);

/**
 * Ce qu'est devenue une compétition dans la passe (`faites[L].issue` de l'étape, et l'issue d'un plan), en mots simples.
 * Lot D-2c (constat V) : les quatre arrêts du client 365Scores (`issue: nature` dans etapes365.js) ; « reconstruit » n'est
 * pas ici : le serveur ne l'écrit dans aucun détail (il ne vit que pendant la passe).
 */
export const ISSUES_CLASSEMENTS_365 = Object.freeze({
  ecrite: 'nouvelle table écrite',
  identique: 'table identique, rien à réécrire',
  verifiee: 'table vérifiée chez 365Scores',
  refusee: 'table refusée, l’ancienne est gardée avec sa date',
  'en-retard': '365Scores en retard sur le magasin, l’ancienne table est gardée',
  'vues-requises': 'il faut aussi les tableaux domicile et extérieur',
  'en-cours': 'un match est en cours : relue plus tard',
  sautee: 'pas relue cette fois (un match en cours, tout juste fini ou sur le point de commencer)',
  vide: 'classement vide chez 365Scores',
  'vide-hors-saison': 'classement vide hors saison : rien à faire',
  panne: '365Scores n’a pas répondu',
  'table-changee': 'la table a changé au magasin pendant la lecture : rien d’écrit',
  echec: 'erreur pendant la lecture ou l’écriture : rien d’écrit',
  // [Lot D-6a (21/12/2026) : changé (avant : « 365Scores n’a pas encore compté le dernier match : relue plus tard ») ; ajout
  // de « retard-magasin » et de « magasin-requis »] Des textes neutres : l'appli ne sait pas quel match manque.
  'retard-365': '365Scores compte moins de matchs que nos résultats : relue plus tard',
  'retard-magasin': 'nos résultats comptent moins de matchs que 365Scores : relue plus tard',
  'magasin-requis': 'il faut aussi nos résultats',
  magasin: 'le magasin était occupé : rien d’écrit, relue à la prochaine passe',
  introuvable: 'compétition introuvable chez 365Scores',
  parametre: 'demande mal formée par l’appli',
  forme: 'réponse que l’appli ne sait pas lire',
  'acces-refuse': '365Scores a refusé l’accès : rien d’écrit, plus aucune requête de classement jusqu’au lendemain',
  limite: 'trop de requêtes pour 365Scores : rien d’écrit, plus aucune requête de classement jusqu’au lendemain',
  ferme: 'le client 365Scores était fermé : rien d’écrit, relue à la passe suivante',
  budget: 'le budget de requêtes de la passe était épuisé : rien d’écrit, relue à la passe suivante'
});

/**
 * Les détails de l'étape (lots D-2a et D-2a-b) : le début de la phrase, puis la liste des compétitions. Lot D-3 (Y, côté
 * écran) : `retenues` est le REPLI, quand le jour de la passe n'est pas lisible ; avec lui, le début est daté
 * (debutDesRetenuesClassements365).
 */
export const DETAILS_CLASSEMENTS_365 = Object.freeze({
  retenues: 'Retenue jusqu’au lendemain de la passe',
  essaisEnEchec: 'Échecs du jour',
  // [Lot D-6a (21/12/2026) : changé (avant : « Relue alors que 365Scores n’avait pas encore compté son dernier match »)]
  relusEnRetard: 'Relue alors qu’un match manquait d’un côté (chez 365Scores ou dans nos résultats)',
  essaisVides: 'Classements vides du jour',
  relusEnDirect: 'Relue pendant un match en cours'
});

/** Le libellé court de la note. */
export const LIBELLE_ALERTE_CLASSEMENTS_365 = 'Classements officiels (365Scores) : à regarder';
/** Lot D-2d (constat AA) : le libellé court quand toutes les compétitions de la note sont « pour information ». */
export const LIBELLE_INFORMATION_CLASSEMENTS_365 = 'Classements officiels (365Scores) : pour information';

// Le jour et l'heure de Paris, quel que soit le fuseau de la machine. Lot D-2c (constat X) : écrits comme ceux du serveur
// (heureDeParis365 : « 10/12 à 0 h 31 »), pour une seule forme d'heure dans une même ligne.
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

/** Le motif en mots simples ; un code inconnu est dit tel quel. */
export function texteMotifClassements365(code) {
  return Object.hasOwn(MOTIFS_ALERTE_CLASSEMENTS_365, String(code)) ? MOTIFS_ALERTE_CLASSEMENTS_365[code] : `motif inconnu : « ${code ?? '?'} »`;
}

/** L'issue d'une compétition en mots simples ; une issue inconnue est dite telle quelle. */
export function texteIssueClassements365(issue) {
  return Object.hasOwn(ISSUES_CLASSEMENTS_365, String(issue)) ? ISSUES_CLASSEMENTS_365[issue] : `issue inconnue : « ${issue ?? '?'} »`;
}

/**
 * Lot D-3 (Y, côté écran) : le début du détail « retenues », daté comme le texte de l'étape (etapes365.js : « retenue
 * jusqu’au 11/12 ») : « Retenue jusqu’au JJ/MM », le lendemain du jour de Paris de la passe (`details.jourParis`,
 * « AAAA-MM-JJ »). Un jour absent ou illisible (mauvaise forme, jour qui n'existe pas) → le repli « Retenue jusqu’au
 * lendemain de la passe » (DETAILS_CLASSEMENTS_365.retenues). Calcul en UTC : un jour civil, sans fuseau.
 * @returns {string}
 */
export function debutDesRetenuesClassements365(jourParis) {
  const m = typeof jourParis === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(jourParis) : null;
  if (!m) return DETAILS_CLASSEMENTS_365.retenues;
  const jour = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  // Un jour qui n'existe pas (« 2026-02-30 », « 2026-13-01 ») ne redonne pas le même texte : illisible.
  if (!Number.isFinite(jour.getTime()) || jour.toISOString().slice(0, 10) !== jourParis) return DETAILS_CLASSEMENTS_365.retenues;
  const lendemain = new Date(jour.getTime() + 24 * 3600 * 1000);
  const deux = (n) => String(n).padStart(2, '0');
  return `Retenue jusqu’au ${deux(lendemain.getUTCDate())}/${deux(lendemain.getUTCMonth() + 1)}`;
}

/**
 * Les détails de l'étape, une phrase par sorte : « Retenue jusqu’au 11/12 : Liga MX - Mexico. », « Échecs du jour : Liga MX
 * - Mexico (2). »… Les compteurs sont { [compétition]: { jour, n } } ; `retenues` est une liste de compétitions. Rien → [].
 * Lot D-3 (Y, côté écran) : le début des retenues est daté par `details.jourParis` (debutDesRetenuesClassements365).
 * @returns {string[]}
 */
export function detailsClassements365(details) {
  if (!details || typeof details !== 'object') return [];
  const out = [];
  for (const [cle, debutFixe] of Object.entries(DETAILS_CLASSEMENTS_365)) {
    const debut = cle === 'retenues' ? debutDesRetenuesClassements365(details.jourParis) : debutFixe;
    const v = details[cle];
    let liste = [];
    if (Array.isArray(v)) liste = v.filter((x) => typeof x === 'string' && x);
    else if (v && typeof v === 'object') {
      liste = Object.entries(v)
        .filter(([, c]) => Number.isFinite(Number(c?.n)) && Number(c.n) > 0)
        .map(([league, c]) => `${league} (${Number(c.n)})`);
    }
    if (liste.length) out.push(`${debut} : ${liste.join(', ')}.`);
  }
  return out;
}

const lignesValides = (valeur) =>
  valeur && typeof valeur === 'object' && Array.isArray(valeur.lignes) ? valeur.lignes.filter((l) => l && typeof l === 'object') : [];

const estUnMotifDInformation = (motif) => MOTIFS_D_INFORMATION_CLASSEMENTS_365.includes(String(motif));

/**
 * Lot D-2c (constats C et D) : les compétitions DISTINCTES de l'alerte, rangées en deux : celles « à regarder » (au moins une
 * ligne qui n'est pas pour information : leur table n'a pas été écrite) et celles « pour information » (toutes leurs lignes
 * le sont : leur table a été lue sans refus, écrite ou trouvée identique ; lot D-2d, constat Z).
 */
function competitionsDeLAlerte(lignes) {
  const parCompetition = new Map();
  for (const l of lignes) {
    const league = String(l.league ?? '?');
    parCompetition.set(league, (parCompetition.get(league) ?? true) && estUnMotifDInformation(l.motif));
  }
  const pourInformation = new Set([...parCompetition].filter(([, info]) => info).map(([league]) => league));
  return { aRegarder: parCompetition.size - pourInformation.size, pourInformation };
}

/**
 * Lot D-2d (constat AA) : le titre de la note, calculé : « Classements officiels (365Scores) : pour information » quand
 * TOUTES ses compétitions sont « pour information », « … : à regarder » sinon ; null sans ligne (pas de note).
 */
export function titreAlerteClassements365(valeur) {
  const lignes = lignesValides(valeur);
  if (!lignes.length) return null;
  return competitionsDeLAlerte(lignes).aRegarder === 0 ? LIBELLE_INFORMATION_CLASSEMENTS_365 : LIBELLE_ALERTE_CLASSEMENTS_365;
}

/**
 * « 3 compétitions à regarder, depuis le 10/12 à 0 h 31. Rien de faux n’est écrit : une compétition refusée, en panne ou
 * pas relue garde sa table d’avant, avec sa vraie date. », ou null (pas d'alerte). Les compétitions dont la table a été lue
 * sans refus (lignes « pour information » seulement) sont comptées à part, avec leur phrase. Lot D-2d (constat AA) : le
 * préfixe « Classements officiels (365Scores) : » n'est plus redit (il est dans le titre, titreAlerteClassements365) ;
 * (constat Z) la phrase « pour information » est neutre : la table a pu être écrite, ou trouvée identique (rien réécrit).
 */
export function texteAlerteClassements365(valeur) {
  const lignes = lignesValides(valeur);
  if (!lignes.length) return null;
  const { aRegarder, pourInformation } = competitionsDeLAlerte(lignes);
  const nInfo = pourInformation.size;
  const depuis = jourHeure(valeur.depuis);
  const quand = depuis ? `, depuis le ${depuis}` : '';
  // [Lot D-6a (21/12/2026) : ajout, M2-9] Une phrase par sorte de motif « pour information », chacune comptée sur ses
  // compétitions : la phrase A (celle d'avant, à l'octet) pour les deux motifs d'avant ; la phrase B pour « vues-du-magasin ».
  // Les deux : A puis B. Le compte « N compétitions pour information » ne change pas.
  const avecUnMotif = (motifs) => new Set(lignes.filter((l) => motifs.includes(String(l.motif)) && pourInformation.has(String(l.league ?? '?'))).map((l) => String(l.league ?? '?'))).size;
  const nA = avecUnMotif(['phase-precedente-incomplete', 'saison-neuve-noms']);
  const nB = avecUnMotif(['vues-du-magasin']);
  const phraseA = nA > 1
    ? 'Pour information : leurs tables ont été lues chez 365Scores (écrites ou trouvées identiques) ; un point est à vérifier une fois.'
    : 'Pour information : sa table a été lue chez 365Scores (écrite ou trouvée identique) ; un point est à vérifier une fois.';
  const phraseB = nB > 1
    ? 'Pour information : leurs tables de 365Scores ont été écrites avec les tableaux domicile et extérieur de nos résultats.'
    : 'Pour information : sa table de 365Scores a été écrite avec les tableaux domicile et extérieur de nos résultats.';
  const phraseInfo = [nA > 0 ? phraseA : null, nB > 0 ? phraseB : null].filter(Boolean).join(' ');
  const phraseFixe = 'Rien de faux n’est écrit : une compétition refusée, en panne ou pas relue garde sa table d’avant, avec sa vraie date.';
  if (aRegarder === 0) {
    return `${nInfo} ${nInfo > 1 ? 'compétitions' : 'compétition'} pour information${quand}. ${phraseInfo}`;
  }
  const compte = `${aRegarder} ${aRegarder > 1 ? 'compétitions' : 'compétition'} à regarder${nInfo ? `, et ${nInfo} pour information` : ''}`;
  return `${compte}${quand}. ${phraseFixe}${nInfo ? ` ${phraseInfo}` : ''}`;
}

/**
 * Les lignes de la note, une par ligne du serveur (compétition et motif) : { cle, league, libelle (le motif en mots simples,
 * précédé de « Pour information : » pour une compétition dont la table a été lue sans refus (écrite ou trouvée identique ;
 * lot D-2d, constat Z) ; null pour « pas-relu » quand le serveur
 * a écrit son texte, qui dit déjà tout), texte (celui du serveur), information (vrai ou faux), depuis (« 30/11 à 23 h 30 »,
 * heure de Paris, ou null) }.
 */
export function lignesAlerteClassements365(valeur) {
  const lignes = lignesValides(valeur);
  const { pourInformation } = competitionsDeLAlerte(lignes);
  return lignes.map((l) => {
    const league = String(l.league ?? '?');
    const texte = String(l.texte ?? '');
    const information = pourInformation.has(league);
    let libelle = texteMotifClassements365(l.motif);
    if (l.motif === 'pas-relu' && texte.trim()) libelle = null;
    else if (information) libelle = `Pour information : ${libelle}`;
    return { cle: `${l.league ?? '?'}|${l.motif ?? '?'}`, league, libelle, texte, information, depuis: jourHeure(l.depuis) };
  });
}
