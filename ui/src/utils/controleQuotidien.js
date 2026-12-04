/**
 * controleQuotidien.js — les règles d'écran du contrôle quotidien et de la
 * santé des sources (étape 14 du plan, 07/10/2026). JavaScript pur, sans Vue
 * ni navigateur : les tests du serveur le rejouent.
 *
 * Rien n'est recalculé ici : le feu, la couleur de chaque contrôle, l'état de
 * chaque source et les raisons « à vérifier » viennent du serveur
 * (server/src/data/db/dailyChecks.js, server/src/data/sourceHealth.js). On ne
 * fait que les dire : mots, tons, ordre, et — pour le badge — choisir les
 * raisons qui touchent la famille d'un marché, avec la MÊME règle que le
 * serveur (familleDuMarche, comparée à celle du serveur par un test).
 */

/** Le feu et ses mots. Le vert dit « données vérifiées », jamais une value (contexte des données, pas d'un pari). */
export const FEUX = Object.freeze({
  vert: Object.freeze({ libelle: 'Données vérifiées', court: 'vert', ton: 'is-ok', icone: 'check' }),
  orange: Object.freeze({ libelle: 'Données : à regarder', court: 'orange', ton: 'is-warn', icone: 'alert' }),
  rouge: Object.freeze({ libelle: 'Données : à vérifier', court: 'rouge', ton: 'is-danger', icone: 'alert' })
});

/** Le statut d'un contrôle, en mots et en ton. */
export const STATUTS = Object.freeze({
  vert: Object.freeze({ libelle: 'Vert', ton: 'is-ok', icone: 'check', rang: 4 }),
  orange: Object.freeze({ libelle: 'Orange', ton: 'is-warn', icone: 'alert', rang: 2 }),
  rouge: Object.freeze({ libelle: 'Rouge', ton: 'is-danger', icone: 'alert', rang: 0 }),
  erreur: Object.freeze({ libelle: 'En panne', ton: 'is-warn', icone: 'x', rang: 1 }),
  'non-fait': Object.freeze({ libelle: 'Pas fait', ton: 'is-muted', icone: 'minus', rang: 3 })
});

/** L'état d'une source, en mots et en ton (le serveur donne aussi sa couleur). */
export const ETATS_SOURCE = Object.freeze({
  ok: Object.freeze({ libelle: 'En bon état', ton: 'is-ok', icone: 'check' }),
  'a-surveiller': Object.freeze({ libelle: 'À surveiller', ton: 'is-warn', icone: 'alert' }),
  'en-panne': Object.freeze({ libelle: 'En panne', ton: 'is-danger', icone: 'x' }),
  coupe: Object.freeze({ libelle: 'Coupée', ton: 'is-muted', icone: 'pause' }),
  inconnu: Object.freeze({ libelle: 'État inconnu', ton: 'is-muted', icone: 'info' })
});

/** Les sept familles, dans l'ordre de l'écran (le serveur les envoie ; ceci sert tant qu'il ne répond pas). */
export const FAMILLES_PAR_DEFAUT = Object.freeze([
  Object.freeze({ cle: 'scores', libelle: 'Scores' }),
  Object.freeze({ cle: 'doublons', libelle: 'Doublons et identité' }),
  Object.freeze({ cle: 'impossibles', libelle: 'Chiffres impossibles' }),
  Object.freeze({ cle: 'non-releves', libelle: 'Zéros « non relevé »' }),
  Object.freeze({ cle: 'completude', libelle: 'Complétude et fraîcheur' }),
  Object.freeze({ cle: 'reperes', libelle: 'Hors repères' }),
  Object.freeze({ cle: 'sources', libelle: 'Santé des sources' })
]);

/** Les six sources, dans l'ordre de la carte (le tableau garde ses six lignes même quand le serveur ne répond pas). */
export const SOURCES_PAR_DEFAUT = Object.freeze([
  Object.freeze({ cle: 'fotmob', nom: 'FotMob' }),
  Object.freeze({ cle: 'football-data', nom: 'football-data.co.uk' }),
  Object.freeze({ cle: 'odds-api', nom: 'The Odds API' }),
  Object.freeze({ cle: 'api-football', nom: 'API-Football' }),
  Object.freeze({ cle: 'claude', nom: 'Claude (Claude Code)' }),
  Object.freeze({ cle: 'cotes-gratuites', nom: 'Cotes gratuites de référence' })
]);

export const nombre = (n) => Number(n ?? 0).toLocaleString('fr-FR').replace(/[  ]/g, ' ');
export const pluriel = (n, un, plusieurs) => `${nombre(n)} ${Math.abs(Number(n ?? 0)) > 1 ? plusieurs : un}`;

/** « 06/10/2026 à 17:00 » (heure du poste), ou le texte de repli. */
export function quand(iso, repli = 'date inconnue') {
  const t = Date.parse(iso ?? '');
  if (!Number.isFinite(t)) return repli;
  const d = new Date(t);
  const jour = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${jour} à ${heure}`;
}

/** « 05/10/2026 » d'un jour AAAA-MM-JJ (sans fuseau), ou le repli. */
export function jourFr(jour, repli = 'date inconnue') {
  const m = String(jour ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : repli;
}

/** « 2,1 s » ; « 840 ms » sous la seconde. */
export function duree(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return 'durée inconnue';
  const n = Number(ms);
  return n < 1000 ? `${nombre(Math.round(n))} ms` : `${(Math.round(n / 100) / 10).toLocaleString('fr-FR')} s`;
}

/**
 * Le feu dit en clair, pour la puce du haut et le titre de la carte. Jamais
 * « Données vérifiées » sans contrôle : tant que le premier n'est pas fait (ou
 * que l'état est illisible), un feu vert ne dit rien des données — seule une
 * source en difficulté, elle, se lit déjà (orange ou rouge).
 */
export function etatDuFeu(resume) {
  const feu = FEUX[resume?.feu] ? resume.feu : null;
  const controle = !resume?.etat || resume.etat === 'pret';
  if (!feu || (feu === 'vert' && !controle)) {
    return { feu: null, libelle: resume?.etat === 'illisible' ? 'Contrôle illisible' : 'Contrôle : pas encore fait', ton: 'is-muted', icone: 'info' };
  }
  return { feu, ...FEUX[feu] };
}

/** Le titre au survol de la puce : le feu, puis les contrôles en échec, un par ligne. */
export function titreDuFeu(resume) {
  const e = etatDuFeu(resume);
  const lignes = [`${e.libelle}${resume?.le ? ` — contrôle du ${quand(resume.le)}` : ''}`];
  for (const c of resume?.enEchec ?? []) lignes.push(`${STATUTS[c.statut]?.libelle ?? c.statut} · ${c.libelle} : ${String(c.constat ?? '').slice(0, 140)}`);
  if ((resume?.enEchecTotal ?? 0) > (resume?.enEchec?.length ?? 0)) lignes.push(`… et ${nombre(resume.enEchecTotal - resume.enEchec.length)} autre(s)`);
  lignes.push('— le détail dans Réglages › Contrôle quotidien');
  return lignes.join('\n');
}

/** Les contrôles d'une famille, dans l'ordre du serveur ; les familles vides restent (la structure ne bouge pas). */
export function parFamille(controles, familles = FAMILLES_PAR_DEFAUT) {
  return familles.map((f) => ({ ...f, controles: (controles ?? []).filter((c) => c.famille === f.cle) }));
}

/** Les comptes d'une liste de contrôles, par statut. Σ des statuts = nombre de contrôles. */
export function compter(controles) {
  const c = { vert: 0, orange: 0, rouge: 0, erreur: 0, 'non-fait': 0, total: 0 };
  for (const x of controles ?? []) {
    const s = STATUTS[x.statutLe] ? x.statutLe : 'non-fait';
    c[s]++;
    c.total++;
  }
  return c;
}

/** Les contrôles en échec d'abord (rouge, en panne, orange), dans l'ordre du serveur à statut égal. */
export function enEchecDabord(controles) {
  return [...(controles ?? [])].map((c, i) => ({ c, i })).sort((a, b) => (STATUTS[a.c.statutLe]?.rang ?? 9) - (STATUTS[b.c.statutLe]?.rang ?? 9) || a.i - b.i).map((x) => x.c);
}

/** Un constat dit « nouveau » (rouge depuis moins de 24 h) ou « connu depuis le … ». */
export function etiquetteDuConstat(c) {
  if (c?.classe === 'rouge') return c.couleur === 'rouge' ? 'nouveau' : `connu depuis le ${quand(c.trouveLe)}`;
  if (c?.classe === 'info') return 'information';
  return c?.trouveLe ? `vu depuis le ${quand(c.trouveLe)}` : 'à regarder';
}

// ------------------------------------------------------------ « à vérifier »

/** Les identifiants de marché du moteur qui ne viennent pas du score, et le seul marché de joueur qui existe déjà (la règle du serveur, dailyChecks.FAMILLE_PAR_MARCHE). */
export const FAMILLE_PAR_MARCHE = Object.freeze({
  totalCorners: 'corners',
  teamCorners: 'corners',
  totalShots: 'tirs',
  teamShots: 'tirs',
  totalShotsOnTarget: 'tirs',
  teamShotsOnTarget: 'tirs',
  totalCards: 'cartons',
  teamCards: 'cartons',
  anytimeScorer: 'joueurs'
});

/** Un identifiant du moteur (un seul mot, jamais un libellé) d'un marché sur un joueur à venir : firstScorer, playerShots, playerCards, assists… */
const ID_DE_JOUEUR = /^(player[A-Z0-9_].*|.*[Ss]corer|assists?)$/;

/**
 * La famille d'un marché : corners, tirs, cartons, joueurs (buteur, passeur… :
 * le moteur ne calcule encore aucun pari sur un joueur) ; tout le reste vient
 * du score (buts). Même règle que le serveur.
 */
export function familleDuMarche(marche) {
  const m = String(marche ?? '').trim();
  if (FAMILLE_PAR_MARCHE[m]) return FAMILLE_PAR_MARCHE[m];
  if (/^[A-Za-z][A-Za-z0-9_]*$/.test(m) && ID_DE_JOUEUR.test(m)) return 'joueurs';
  if (/^(buteurs?|passeurs?|joueurs?)\b/i.test(m)) return 'joueurs';
  if (/^corners?\b/i.test(m)) return 'corners';
  if (/^(tirs?|shots?)\b/i.test(m)) return 'tirs';
  if (/^(cartons?|cards?)\b/i.test(m)) return 'cartons';
  return 'buts';
}

/**
 * Les raisons « à vérifier » qui touchent un marché : celles de toutes
 * familles (« tout ») et celles de SA famille. `aVerifier` : ce que le serveur
 * a joint au pronostic ou à l'analyse ({ raisons, texte }) ; `marche` : un
 * identifiant de marché, ou null pour toutes les raisons jointes — au résumé
 * d'un match le serveur n'y met jamais celles de la famille « joueurs » (écart
 * de buteurs ou de gardiens) : pas de bandeau pour elles, seulement le badge
 * d'un marché de joueurs.
 */
export function raisonsPourMarche(aVerifier, marche = null) {
  // Lot C-6 (03/12/2026) : la raison gelée « FotMob ne répond plus » dite avec les mots de 365Scores (raisonAffichee365).
  const raisons = Array.isArray(aVerifier?.raisons) ? aVerifier.raisons.map(raisonAffichee365) : [];
  if (marche === null || marche === undefined) return raisons;
  const famille = familleDuMarche(marche);
  return raisons.filter((r) => (r.familles ?? ['tout']).includes('tout') || (r.familles ?? []).includes(famille));
}

/** Le texte court d'un badge : la première raison, et combien d'autres. */
export function texteDesRaisons(raisons) {
  const liste = raisons ?? [];
  if (!liste.length) return '';
  return liste.length > 1 ? `${liste[0].texte} (et ${pluriel(liste.length - 1, 'autre raison', 'autres raisons')})` : liste[0].texte;
}

/** La phrase complète du badge (survol, lecteur d'écran) : toutes les raisons, et ce que le badge ne fait pas. */
export function phraseDuBadge(raisons) {
  const liste = raisons ?? [];
  if (!liste.length) return '';
  return `À vérifier : ${liste.map((r) => r.texte).join(' ; ')}. Le pronostic et son verdict ne changent pas : les données qu’il a lues sont à vérifier.`;
}


// ------------------------------------------------ séance 1 de 365Scores (lot C-6)

/**
 * Lot C-6 (03/12/2026, conception C-E1 H.2 et § 5.3) : ce que l'écran dit autrement, SANS toucher au serveur.
 * Interrupteur fermé (décision 75), la raison « à vérifier » de la panne (dailyChecks.js, texte gelé « FotMob ne
 * répond plus depuis le … ») vient de l'état de 365Scores (sourceHealth.js, etatFotmob, H.2) : l'écran la dit avec les
 * mots de 365Scores. Le serveur garde son texte ; seul l'affichage change.
 */
// Reprise 1 du lot C-6 : la règle vit dans langageParis.js (la fiche du pronostic et le verdict par marché la lisent sans
// élargir leurs imports, T-F1) ; ce module la ré-exporte, rien ne change pour ceux qui l'importent d'ici.
import { texteAVerifier365 } from './langageParis.js';
export { texteAVerifier365 };

/** Une raison « à vérifier » telle que l'écran la dit (une copie seulement si son texte change). */
export function raisonAffichee365(r) {
  if (!r || typeof r.texte !== 'string') return r;
  const texte = texteAVerifier365(r.texte);
  return texte === r.texte ? r : { ...r, texte };
}

/**
 * Le libellé que l'écran ajoute à un contrôle du jour (§ 5.3) : « rencontres-sans-identifiant » devient orange chaque
 * jour (une rangée 365Scores par match fini, sans identifiant FotMob : environ 58 par jour), sans effet sur « à vérifier ».
 */
export const NOTES_DES_CONTROLES_365 = Object.freeze({
  'rencontres-sans-identifiant':
    'Attendu depuis la bascule vers 365Scores (décisions 75 et 76) : chaque match fini écrit par 365Scores arrive sans identifiant de rencontre FotMob (environ 58 par jour). Sans effet sur « à vérifier ».'
});

/** Le libellé ajouté à un contrôle (sa clé), ou null. */
export const noteDuControle365 = (cle) => NOTES_DES_CONTROLES_365[cle] ?? null;

/**
 * Les deux alertes durables neuves (§ 8.3, E.2), dites en haut de l'écran et dans la carte « Actualisation » : leurs
 * valeurs viennent de refresh-status.json (étapes 365, lot C-5) ; les textes sont ceux de sourceHealth.js
 * (texteSource365) et de resultatsRetenus.js (« espn-muet »), à la lettre (essai santeSources365, S7).
 */
const NATURE_COURTE_365 = Object.freeze({
  'acces-refuse': 'accès refusé',
  limite: 'trop de demandes',
  'pannes-de-suite': 'pannes de suite',
  serveur: 'serveur en panne',
  reseau: 'pas de réponse',
  illisible: 'réponse illisible',
  refus: 'requête refusée',
  forme: 'réponse de forme inattendue',
  vide: 'réponse vide',
  ferme: 'client fermé',
  autre: 'échec'
});
const TEXTE_ESPN_MUET_365 = 'ESPN illisible depuis 2 actualisations : les résultats passent en « non contrôlé ».';
const compte365 = (n, un, plusieurs) => `${Number(n ?? 0).toLocaleString('fr-FR')} ${Math.abs(Number(n ?? 0)) > 1 ? plusieurs : un}`;

/** Alerte `source365` : « 365Scores ne répond plus depuis 2 actualisations (accès refusé, 403). … », ou null. */
export function texteAlerteSource365(valeur) {
  if (!valeur || typeof valeur !== 'object') return null;
  const passes = Number(valeur.passes) || 2;
  const nature = NATURE_COURTE_365[valeur.nature] ?? valeur.nature ?? 'sans réponse';
  return `365Scores ne répond plus depuis ${compte365(passes, 'actualisation', 'actualisations')} (${nature}${valeur.statut ? `, ${valeur.statut}` : ''}). Rien n’est écrit à sa place : les résultats attendent.`;
}

/** Le mot de chaque sorte de l'alerte `controle365` (au singulier, au pluriel) ; une sorte inconnue → « autre point ». */
const SORTES_365 = Object.freeze({
  divergent: ['désaccord avec ESPN', 'désaccords avec ESPN'],
  'au-dela-90-sans-espn': ['prolongation non contrôlée', 'prolongations non contrôlées'],
  'prolongation-en-championnat': ['prolongation en championnat', 'prolongations en championnat'],
  incoherent: ['fin incohérente', 'fins incohérentes'],
  'statut-inconnu': ['statut inconnu', 'statuts inconnus'],
  attribue: ['match attribué', 'matchs attribués'],
  annule: ['match annulé', 'matchs annulés'],
  abandonne: ['match arrêté', 'matchs arrêtés'],
  'espn-non-finie': ['match non terminé chez ESPN', 'matchs non terminés chez ESPN'],
  'fin-espn-non-reconnue': ['fin ESPN non reconnue', 'fins ESPN non reconnues'],
  'sens-inverse': ['clubs en sens inverse', 'clubs en sens inverse'],
  'hors-perimetre': ['club inconnu', 'clubs inconnus'],
  'competition-inconnue': ['compétition inconnue', 'compétitions inconnues'],
  'desaccord-magasin': ['désaccord avec le magasin', 'désaccords avec le magasin'],
  'collision-de-cle': ['clé déjà prise', 'clés déjà prises'],
  'desaccord-trou': ['désaccord avec FotMob (trou)', 'désaccords avec FotMob (trou)'],
  'ecriture-refusee': ['résultat non enregistré', 'résultats non enregistrés'],
  'feuilles-muettes': ['feuilles de match illisibles', 'feuilles de match illisibles'],
  'trou-prolongation': ['prolongation du trou', 'prolongations du trou'],
  'absente-avant-365': ['rencontre absente avant 365Scores', 'rencontres absentes avant 365Scores'],
  'absente-chez-365': ['rencontre absente chez 365Scores', 'rencontres absentes chez 365Scores'],
  'phase-inconnue': ['phase inconnue', 'phases inconnues'],
  'controle-en-baisse': ['contrôle en baisse', 'contrôles en baisse'],
  'correction-a-revoir': ['correction à revoir', 'corrections à revoir'],
  'correction-refusee': ['correction refusée', 'corrections refusées'],
  'fin-differente-fotmob': ['fin différente de FotMob', 'fins différentes de FotMob']
});

/**
 * Alerte `controle365` : « 3 résultats en attente de contrôle (1 désaccord avec ESPN, 2 prolongations non contrôlées). »
 * (E.2) ; « ESPN muet » est dit avec son propre texte, en tête. null sans alerte.
 */
export function texteAlerteControle365(valeur) {
  if (!valeur || typeof valeur !== 'object') return null;
  const parSorte = valeur.parSorte && typeof valeur.parSorte === 'object' ? valeur.parSorte : {};
  const muet = (parSorte['espn-muet'] ?? 0) > 0;
  const reste = Object.entries(parSorte).filter(([s, n]) => s !== 'espn-muet' && n > 0);
  const total = reste.reduce((t, [, n]) => t + n, 0) || (muet ? 0 : Number(valeur.count) || 0);
  const autres = reste.filter(([s]) => !SORTES_365[s]).reduce((t, [, n]) => t + n, 0);
  const parties = [...reste.filter(([s]) => SORTES_365[s]).map(([s, n]) => compte365(n, ...SORTES_365[s])), ...(autres ? [compte365(autres, 'autre point', 'autres points')] : [])];
  const phrase = total ? `${compte365(total, 'résultat', 'résultats')} en attente de contrôle${parties.length ? ` (${parties.join(', ')})` : ''}.` : null;
  return [muet ? TEXTE_ESPN_MUET_365 : null, phrase].filter(Boolean).join(' ') || null;
}

/** Les exemples de l'alerte `controle365` (au plus 5), tels que le serveur les a écrits. */
export const exemplesControle365 = (valeur) => (Array.isArray(valeur?.samples) ? valeur.samples : []).filter((s) => typeof s?.texte === 'string').slice(0, 5);

/** Les deux lignes neuves de la carte « Santé des sources » (§ 8.2), noms seuls tant que le serveur ne répond pas. */
export const SOURCES_365_PAR_DEFAUT = Object.freeze([Object.freeze({ cle: '365scores', nom: '365Scores' }), Object.freeze({ cle: 'espn-controle', nom: 'ESPN (contrôle)' })]);

/** Les huit lignes de la carte, dans l'ordre du serveur : les six d'avant, les deux de 365Scores juste après FotMob. */
export const SOURCES_DE_LA_CARTE_365 = Object.freeze(SOURCES_PAR_DEFAUT.flatMap((s) => (s.cle === 'fotmob' ? [s, ...SOURCES_365_PAR_DEFAUT] : [s])));
