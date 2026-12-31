/**
 * joueurs365Ecran.test.mjs — lot E2b-3 (consigne e2b/consignes/C-3-E2b-3.md, liste Q) : ce que l'étape `joueurs365`
 * change hors d'elle-même, lu comme TEXTE ou appelé pur, SANS BASE.
 *   sh essais-tmp/e2b3/lancer.sh <sortie.txt> server/test/joueurs365Ecran.test.mjs      (depuis …\pistes\p-365)
 *   T17 — E et AppTopbar.vue sans leurs blocs E2b-3 = les fichiers de départ, à l'octet (sha1 en dur, C-3 § 1) ;
 *   T80 — l'alerte `joueurs365` en mots simples (ui/src/utils/alerteJoueurs365.js) : une phrase par code du serveur ;
 *   T81 — le panneau Réglages › Actualisation : ses trois ajouts DANS les blocs `[365, séance 1 : ajout pur]` (T132) ;
 *   T82 — la puce de la barre du haut ;
 *   T83 — la carte « Santé des sources » (sourceHealth.js) : le rôle et la ligne des joueurs, seulement en service ;
 *   T85 — R88 : E et listesJoueurs365.js sans import de l'ancien module des joueurs (regex de T-X9), sans constante de
 *         C-1 R44 déclarée, sans horloge nue dans B3 et dans ce module.
 * MATCH_STATS_DB vise un chemin absent sous essais-tmp/e2b3, jamais créé ; aucun fichier écrit ; aucun réseau.
 * Chaque essai commence par son numéro (« T80. … ») : muter.sh le choisit par --test-name-pattern.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.join(ICI, '..');
const CODE = path.join(SERVEUR, '..');
const ESSAIS = path.join(CODE, '..', 'essais-tmp', 'e2b3');
const ABSENT = path.join(ESSAIS, 'absent-e2b3-ecran');
assert.equal(fs.existsSync(ABSENT), false, `${ABSENT} existe déjà`);
process.env.MATCH_STATS_DB = path.join(ABSENT, 'match-stats.db');
globalThis.fetch = async () => {
  throw new Error('joueurs365Ecran.test : aucun réseau');
};
const E = await import(pathToFileURL(path.join(SERVEUR, 'src', 'data', 'sources365', 'etapes365.js')).href);
const SH = await import(pathToFileURL(path.join(SERVEUR, 'src', 'data', 'sourceHealth.js')).href);
const J = await import(pathToFileURL(path.join(SERVEUR, 'src', 'data', 'sources365', 'joueurs365.js')).href);
const LJ = await import(pathToFileURL(path.join(SERVEUR, 'src', 'data', 'sources365', 'listesJoueurs365.js')).href);
const A = await import(pathToFileURL(path.join(CODE, 'ui', 'src', 'utils', 'alerteJoueurs365.js')).href);
after(() => assert.equal(fs.existsSync(ABSENT), false, 'rien créé au chemin de MATCH_STATS_DB'));

const sha1 = (t) => crypto.createHash('sha1').update(t, 'utf8').digest('hex');
const lireSrc = (...p) => fs.readFileSync(path.join(SERVEUR, 'src', ...p), 'utf8');
const lireUi = (p) => fs.readFileSync(path.join(CODE, 'ui', 'src', p), 'utf8');
const BS = String.fromCharCode(92); // la barre oblique inverse, jamais écrite en clair (codes perdus à l'écriture)

// ------------------------------------------------------------------------------------------- les blocs marqués
const DEBUTS_E2B3 = new Set(['// [Lot E2b-3 (23/12/2026) : ajout, début]', '<!-- [Lot E2b-3 (23/12/2026) : ajout, début] -->']);
const FINS_E2B3 = new Set(['// [Lot E2b-3 (23/12/2026) : ajout, fin]', '<!-- [Lot E2b-3 (23/12/2026) : ajout, fin] -->']);
const DEBUTS_365 = new Set(['// [365, séance 1 : ajout pur, début]', '<!-- [365, séance 1 : ajout pur, début] -->']);
const FINS_365 = new Set(['// [365, séance 1 : ajout pur, fin]', '<!-- [365, séance 1 : ajout pur, fin] -->']);
/** Le texte hors des blocs (égalité de ligne, modèle T132) et les blocs eux-mêmes (leurs lignes, marques comprises). */
function blocsDe(texte, debuts, fins) {
  const garde = [];
  const blocs = [];
  let bloc = null;
  for (const l of texte.split('\n')) {
    const nue = l.trim();
    if (debuts.has(nue)) {
      assert.equal(bloc, null, 'début dans un bloc déjà ouvert');
      bloc = [l];
      continue;
    }
    if (fins.has(nue)) {
      assert.notEqual(bloc, null, 'fin sans début');
      bloc.push(l);
      blocs.push(bloc.join('\n'));
      bloc = null;
      continue;
    }
    if (bloc) bloc.push(l);
    else garde.push(l);
  }
  assert.equal(bloc, null, 'bloc jamais fermé');
  return { hors: garde.join('\n'), blocs };
}
const DEPART_E = '1530eb34b053b89dd71f2b4bd5afabeec9a5d8d8';
const DEPART_BARRE = 'bc0cc60a48f7a78d76673a92bc885d018cdf07dc';
const AVANT_D2B_PANNEAU = '781ccd04c1fa4cfe06f195ed5935a1686419d2ef';
// Lot L2c-3, 2e tour (31/12/2026, accord de Pierre) : seul le texte du paragraphe « Comment ça tourne » du panneau a
// changé. L'empreinte d'avant D-2b reste : T81 lit le panneau avec l'ancien paragraphe remis à la place du neuf, qui doit
// y être 1 fois (sinon le fichier d'avant passerait aussi).
const PARAGRAPHE_AVANT_L2C3 = [
  "            Tourne tant que l'appli est ouverte, sans Claude et sans quota payant (FotMob, football-data.co.uk) : une passe une minute après le",
  "            démarrage, qui rattrape tout ce qui s'est joué depuis la dernière passe réussie (jusqu'à 60 jours), puis toutes les",
  "            {{ Math.round((overview.intervalMinutes ?? 180) / 60) }} heures. Le contrôle des scores et la relance des feuilles tardives passent",
  "            une fois par jour, les cotes passées toutes les douze heures, le gel des pronostics du moteur chaque nuit (détail dans la carte",
  "            « Enregistreurs »), la sauvegarde de la base chaque nuit (copie compressée gardée 7 jours,",
  "            4 semaines ou 12 mois dans CoteMaster\\sauvegardes, restauration d'essai chaque semaine — détail dans la carte « Sauvegardes »)."
].join('\n');
const PARAGRAPHE_L2C3 = [
  "            Tourne tant que l'appli est ouverte, sans quota payant : une passe une minute après le",
  "            démarrage, qui rattrape tout ce qui s'est joué depuis la dernière passe réussie (jusqu'à 60 jours), puis toutes les",
  "            {{ Math.round((overview.intervalMinutes ?? 180) / 60) }} heures. FotMob est fermé aux programmes depuis le 01/12 : les passes lisent",
  "            365Scores (calendrier, résultats contrôlés par ESPN, statistiques d'équipe, classements, joueurs) ; les cotes gratuites viennent de",
  "            football-data.co.uk, ESPN, 365Scores, Kalshi et Smarkets. Claude écrit les analyses d'avant et d'après match, le bulletin du jour,",
  "            le bilan de la semaine et le résumé du mois, par l'abonnement de Pierre, avec un budget par jour et par semaine (mode économe). Le",
  "            contrôle de cohérence des scores passe une fois par jour, les cotes passées toutes les douze heures, le gel des pronostics du moteur chaque nuit",
  "            (détail dans la carte « Enregistreurs »), la sauvegarde de la base chaque nuit (copie compressée gardée 7 jours,",
  "            4 semaines ou 12 mois dans CoteMaster\\sauvegardes, restauration d'essai chaque semaine — détail dans la carte « Sauvegardes »)."
].join('\n');
/** Le panneau avec l'ancien paragraphe « Comment ça tourne » à la place du neuf (lève si le neuf n'y est pas 1 fois). */
function panneauAvantL2c3(lu) {
  assert.equal(lu.split(PARAGRAPHE_L2C3).length - 1, 1, 'le paragraphe « Comment ça tourne » du lot L2c-3, 1 fois');
  return lu.replace(PARAGRAPHE_L2C3, () => PARAGRAPHE_AVANT_L2C3);
}

// ==================================================================================================== T17 (R83, R88)
test('T17. E sans ses quatre blocs E2b-3 = le départ (sha1 en dur), de même AppTopbar.vue sans ses trois ; chaque bloc dit « Lot E2b-3 » (jumeau : une ligne vide hors bloc, dans E puis dans AppTopbar.vue → rouge)', () => {
  const e = lireSrc('data', 'sources365', 'etapes365.js');
  const be = blocsDe(e, DEBUTS_E2B3, FINS_E2B3);
  assert.equal(be.blocs.length, 4, 'E : B1 (imports), B2 (dépendances), B3 (l’étape), B4 (la liste des étapes)');
  assert.equal(sha1(be.hors), DEPART_E, 'E : hors des blocs E2b-3, quelque chose a changé');
  const barre = lireUi('components/layout/AppTopbar.vue');
  const bb = blocsDe(barre, DEBUTS_E2B3, FINS_E2B3);
  assert.equal(bb.blocs.length, 3, 'AppTopbar.vue : l’import, les valeurs calculées, la puce');
  assert.equal(sha1(bb.hors), DEPART_BARRE, 'AppTopbar.vue : hors des blocs E2b-3, quelque chose a changé');
  for (const b of [...be.blocs, ...bb.blocs]) assert.match(b.split('\n')[1], /Lot E2b-3|E2b-3/, 'le commentaire du bloc, à la ligne qui suit sa marque');
  // Jumeau : une ligne vide hors bloc (juste après la fin d'un bloc) → le texte hors bloc n'est plus le départ.
  const vide = (t) => t.replace(/(\[Lot E2b-3 \(23\/12\/2026\) : ajout, fin\][^\n]*\n)/, '$1\n');
  assert.notEqual(vide(e), e);
  assert.notEqual(sha1(blocsDe(vide(e), DEBUTS_E2B3, FINS_E2B3).hors), DEPART_E);
  assert.notEqual(vide(barre), barre);
  assert.notEqual(sha1(blocsDe(vide(barre), DEBUTS_E2B3, FINS_E2B3).hors), DEPART_BARRE);
});

// ==================================================================================================== T80 (R81, R82)
test('T80. Chaque code de RAISONS_ALERTE_JOUEURS_365 a sa phrase dans le texte, dans l’ordre ; null et sans raison : null ; les entrées refusées et les matchs mis de côté dits (jumeau : code inconnu → « raison inconnue : … »)', () => {
  // Lot E2b-3b (R3b-4 à R3b-6, retouche permise) : les trois raisons neuves après les sept d'E2b-3.
  assert.deepEqual([...E.RAISONS_ALERTE_JOUEURS_365], ['retrait', 'mise-en-service', 'corrections', 'traduction', 'arret', 'corrections-refusees', 'mis-de-cote', 'refus', 'exception', 'relances']);
  assert.ok(Object.isFrozen(E.RAISONS_ALERTE_JOUEURS_365));
  assert.deepEqual(Object.keys(A.RAISONS_JOUEURS_365).sort(), [...E.RAISONS_ALERTE_JOUEURS_365].sort(), 'un mot par code du serveur, ni plus ni moins');
  assert.ok(Object.isFrozen(A.RAISONS_JOUEURS_365));
  const valeur = (raisons, plus = {}) => ({ depuis: '2026-12-22T16:00:00.000Z', raisons, passesArretees: 2, enPanne: 3, updatedAt: '2026-12-22T16:00:00.000Z', ...plus });
  for (const code of E.RAISONS_ALERTE_JOUEURS_365) {
    const phrase = A.RAISONS_JOUEURS_365[code];
    assert.equal(typeof phrase, 'string', code);
    assert.ok(phrase.length > 10, code);
    const t = A.texteAlerteJoueurs365(valeur([code]));
    assert.equal(typeof t, 'string', code);
    assert.ok(t.includes(phrase), `${code} : ${t}`);
    assert.doesNotMatch(t, /raison inconnue/, code);
  }
  const tout = A.texteAlerteJoueurs365(valeur([...E.RAISONS_ALERTE_JOUEURS_365]));
  const places = E.RAISONS_ALERTE_JOUEURS_365.map((c) => tout.indexOf(A.RAISONS_JOUEURS_365[c]));
  assert.ok(places.every((x, i) => x >= 0 && (i === 0 || x > places[i - 1])), `dans l’ordre : ${places.join(', ')}`);
  assert.equal(A.texteAlerteJoueurs365(null), null);
  assert.equal(A.texteAlerteJoueurs365(undefined), null);
  assert.equal(A.texteAlerteJoueurs365(valeur([])), null);
  assert.equal(A.texteAlerteJoueurs365({ depuis: null }), null);
  // Les détails : deux passes arrêtées ; les entrées refusées (motif) ; les matchs mis de côté (leur clé).
  assert.match(A.texteAlerteJoueurs365(valeur(['arret'])), /2 passes de suite/);
  // Lot E2b-3b (R3b-10 e, textes figés retouchés) : le motif et le match en mots (tirets en espaces, « du jj/mm »).
  const refus = A.texteAlerteJoueurs365(valeur(['corrections-refusees'], { refusees: [{ entree: { athleteId: 'x', playerId: 'fotmob-1' }, motif: 'forme-inconnue' }] }));
  assert.match(refus, /forme inconnue/);
  assert.doesNotMatch(refus, /forme-inconnue/);
  const cote = A.texteAlerteJoueurs365(valeur(['mis-de-cote'], { misDeCote: [{ match_key: '2026-12-20-dom-ext', motif: 'plan-illisible', source_ref: '365:1' }] }));
  assert.match(cote, /dom ext du 20\/12/);
  assert.doesNotMatch(cote, /2026-12-20-dom-ext/);
  assert.equal(typeof A.LIBELLE_ALERTE_JOUEURS_365, 'string');
  assert.ok(A.LIBELLE_ALERTE_JOUEURS_365.length > 5);
  // Jumeau : un code que l'écran ne connaît pas est dit tel quel.
  assert.match(A.texteAlerteJoueurs365(valeur(['zzz-neuf'])), /raison inconnue : zzz-neuf/);
});

// ==================================================================================================== T81 (R83)
test('T81. Le panneau : l’import, la valeur et la note DANS les trois blocs `[365, séance 1 : ajout pur]` (modèle T178), la note après celle des classements, « Lot E2b-3 » dans chaque bloc ; hors des blocs, le fichier d’avant D-2b à l’octet (T132) (jumeau : l’import hors bloc → rouge)', () => {
  const panneau = panneauAvantL2c3(lireUi('components/settings/RefreshStatusPanel.vue'));
  const { hors, blocs } = blocsDe(panneau, DEBUTS_365, FINS_365);
  assert.equal(blocs.length, 3);
  assert.match(blocs[0], /import \{ texteAlerteJoueurs365 \} from '@\/utils\/alerteJoueurs365\.js';/);
  assert.match(blocs[1], /const joueurs365 = computed\(\(\) => texteAlerteJoueurs365\(props\.overview\?\.alerts\?\.joueurs365 \?\? null\)\);/);
  assert.match(blocs[2], /<div v-if="joueurs365 && !running" class="cm-note is-warning" data-alerte-joueurs365>/);
  assert.match(blocs[2], /\{\{ joueurs365 \}\}/);
  assert.ok(blocs[2].indexOf('data-alerte-joueurs365') > blocs[2].indexOf('data-alerte-classements365'), 'après la note des classements');
  for (const b of blocs) assert.match(b, /Lot E2b-3/);
  assert.doesNotMatch(hors, /joueurs365|Joueurs365/, 'rien des joueurs hors des blocs');
  assert.equal(sha1(hors), AVANT_D2B_PANNEAU, 'hors des blocs marqués, quelque chose a changé (T132)');
  // Jumeau : l'import posé hors bloc (juste avant le premier) → le sha1 de T132 n'est plus celui d'avant D-2b.
  const jumeau = panneau.replace('// [365, séance 1 : ajout pur, début]', "import { texteAlerteJoueurs365 } from '@/utils/alerteJoueurs365.js';\n// [365, séance 1 : ajout pur, début]");
  assert.notEqual(jumeau, panneau);
  assert.notEqual(sha1(blocsDe(jumeau, DEBUTS_365, FINS_365).hors), AVANT_D2B_PANNEAU);
});

// ==================================================================================================== T82 (R84)
/** La puce des joueurs dans un texte de barre : son v-if, sa classe, son titre, sa marque, son libellé (lève sinon). */
function verifierPuce(bloc) {
  assert.match(bloc, /<button/);
  assert.match(bloc, /v-if="alerteJoueurs365 && isOnline"/);
  assert.match(bloc, /class="topbar__garde topbar__garde--warn"/);
  assert.match(bloc, /:title="titreJoueurs365"/);
  assert.match(bloc, /:aria-label="titreJoueurs365"/);
  assert.match(bloc, /data-alerte-joueurs365/);
  assert.doesNotMatch(bloc, /data-alerte-stats365/);
  assert.match(bloc, /@click="router\.push\(\{ name: 'settings' \}\)\.catch\(\(\) => \{\}\)"/);
  // Lot E2b-3c (décision 1 de l'amendement B, retouche neutre) : la constante d'avant ou le libellé calculé ; le neuf seul
  // est tenu par `T82. témoin (3c)`.
  assert.match(bloc, /\{\{ (LIBELLE_ALERTE_JOUEURS_365|libelleJoueurs365) \}\}/);
}
test('T82. La barre du haut : l’import, l’alerte et son titre (le texte + « — Réglages › Actualisation »), la puce après celle des statistiques (jumeau : `data-alerte-stats365` à sa place → rouge)', () => {
  const barre = lireUi('components/layout/AppTopbar.vue');
  const { blocs } = blocsDe(barre, DEBUTS_E2B3, FINS_E2B3);
  assert.equal(blocs.length, 3);
  // Lot E2b-3c (décision 1, retouche neutre) : l'import d'avant ou le neuf (tenu par `T82. témoin (3c)`).
  assert.match(blocs[0], /import \{ texteAlerteJoueurs365, (LIBELLE_ALERTE_JOUEURS_365|libelleAlerteJoueurs365) \} from '@\/utils\/alerteJoueurs365\.js';/);
  assert.match(blocs[1], /const alerteJoueurs365 = computed\(\(\) => texteAlerteJoueurs365\(refresh\.value\?\.alerts\?\.joueurs365 \?\? null\)\);/);
  assert.ok(blocs[1].includes(`const titreJoueurs365 = computed(() => (alerteJoueurs365.value ? \`\${alerteJoueurs365.value}${BS}n— Réglages › Actualisation\` : ''));`), blocs[1]);
  verifierPuce(blocs[2]);
  assert.ok(barre.indexOf('data-alerte-joueurs365') > barre.indexOf('data-alerte-stats365'), 'après la puce des statistiques');
  assert.ok(barre.indexOf('data-alerte-joueurs365') < barre.indexOf('v-if="refreshLabel && isOnline"'), 'avant le repère de l’actualisation');
  // Jumeau : la marque de la puce des statistiques recopiée à la place de la sienne.
  assert.throws(() => verifierPuce(blocs[2].replace('data-alerte-joueurs365', 'data-alerte-stats365')));
});

// ==================================================================================================== T83 (R85)
test('T83. La carte : joueurs en service → rôle « … ; classements officiels ; joueurs des matchs joués », la ligne à 12 écrits et 34 requêtes après celle des classements, l’arrêt dit (jumeau : hors service → ni rôle ni ligne ; parJour de la veille → 0)', () => {
  const MAINTENANT = Date.parse('2026-12-22T16:00:00.000Z');
  const FERME = { fotmobOuvert: false, actualisation: true, bac: false };
  const config = { ...FERME, sante365: null, santeEspn: null, santeFotmob: null, bascule365: null, classements365EnService: true, joueurs365EnService: true };
  const passe = (finishedAt, steps) => ({ finishedAt, steps });
  const arret = { jour: '2026-12-22', nature: 'limite', statut: 429, le: '2026-12-22T14:00:00.000Z', jusqua: '2026-12-22T23:00:00.000Z' };
  const refresh = {
    alerts: {},
    history: [
      passe('2026-12-22T15:50:00.000Z', [{ key: 'classements365', status: 'ok', details: {} }, { key: 'joueurs365', status: 'skipped' }]),
      passe('2026-12-22T12:50:00.000Z', [{ key: 'joueurs365', status: 'warn', details: { parJour: { jour: '2026-12-22', requetes: 34, ecrits: 12 }, arretDuJour: arret } }]),
      passe('2026-12-22T09:50:00.000Z', [{ key: 'joueurs365', status: 'ok', details: { parJour: { jour: '2026-12-22', requetes: 99, ecrits: 98 } } }])
    ]
  };
  const l = SH.lignesDe365({ maintenant: MAINTENANT, refresh, config });
  assert.equal(l.s365.role, 'Calendrier, résultats et heures de coup d’envoi ; classements officiels ; joueurs des matchs joués');
  const details = l.s365.details.filter((d) => typeof d === 'string');
  const i = details.findIndex((d) => d.startsWith('joueurs : '));
  assert.ok(i > 0, details.join(' | '));
  // Lot E2b-3b (R3b-10 e, textes figés retouchés) : « N écritures aujourd’hui » (une écriture n’est pas un match).
  assert.equal(details[i], `joueurs : 12 écritures aujourd’hui, 34 requêtes (plafond ${J.REQUETES_PAR_JOUR_JOUEURS_365}) ; arrêtées jusqu’au 23/12 à 00:00`);
  assert.match(details[i - 1], /^classements : /, 'juste après la ligne des classements');
  // Le même jour UTC, l'arrêt passé (jusqua à 23 h UTC) n'est plus dit ; le jour UTC suivant : 0.
  const tard = SH.lignesDe365({ maintenant: Date.parse('2026-12-22T23:30:00.000Z'), refresh, config });
  assert.equal(tard.s365.details.find((d) => typeof d === 'string' && d.startsWith('joueurs : ')), `joueurs : 12 écritures aujourd’hui, 34 requêtes (plafond ${J.REQUETES_PAR_JOUR_JOUEURS_365})`, 'arrêt fini : plus dit');
  const apres = SH.lignesDe365({ maintenant: Date.parse('2026-12-23T00:30:00.000Z'), refresh, config });
  assert.equal(apres.s365.details.find((d) => typeof d === 'string' && d.startsWith('joueurs : ')), `joueurs : 0 écriture aujourd’hui, 0 requête (plafond ${J.REQUETES_PAR_JOUR_JOUEURS_365})`, 'le 23/12 (jour UTC suivant) : 0');
  // Jumeau : hors service → ni rôle ni ligne.
  const coupee = SH.lignesDe365({ maintenant: MAINTENANT, refresh, config: { ...config, joueurs365EnService: false } });
  assert.equal(coupee.s365.role, 'Calendrier, résultats et heures de coup d’envoi ; classements officiels');
  assert.equal(coupee.s365.details.some((d) => typeof d === 'string' && d.startsWith('joueurs')), false);
  // Jumeau : parJour de la veille (jour UTC) → 0.
  const veille = { alerts: {}, history: [passe('2026-12-21T22:50:00.000Z', [{ key: 'joueurs365', status: 'ok', details: { parJour: { jour: '2026-12-21', requetes: 34, ecrits: 12 } } }])] };
  const lv = SH.lignesDe365({ maintenant: MAINTENANT, refresh: veille, config });
  assert.equal(lv.s365.details.find((d) => typeof d === 'string' && d.startsWith('joueurs : ')), `joueurs : 0 écriture aujourd’hui, 0 requête (plafond ${J.REQUETES_PAR_JOUR_JOUEURS_365})`);
  // Par défaut, la constante de joueurs365.js décide (fausse à la livraison : rien).
  const parDefaut = SH.lignesDe365({ maintenant: MAINTENANT, refresh, config: { ...FERME, sante365: null, santeEspn: null, santeFotmob: null, bascule365: null, classements365EnService: true } });
  assert.equal(parDefaut.s365.role.endsWith('joueurs des matchs joués'), J.JOUEURS_365_EN_SERVICE === true);
});

// ==================================================================================================== T85 (R88)
const TX9 = /['"`][./]*(data\/)?joueurs\/(reglagesJoueurs|formulesDesJoueurs|joueursAuJourJ|lectureDesJoueurs|reglementJoueurs|comptesDesJoueurs|bancDesJoueurs|joueursEnfant|noteDesJoueurs)/;
const R44 = ['JOUEURS_365_EN_SERVICE', 'RATTRAPAGE_JOUEURS_365_EN_SERVICE', 'MISE_EN_SERVICE_JOUEURS_365', 'DEBUT_JOUEURS_365', 'BORNE_DETTE_JOUEURS_365', 'FRONTIERE_JOUEURS_365_JOURS',
  'EXTINCTION_VOIE_NUMERO_365', 'FIN_EFFECTIF_365', 'FENETRE_EFFECTIF_365_JOURS', 'FIN_REGLE_EFFECTIF_365', 'FEUILLES_PAR_PASSE_JOUEURS_365', 'REQUETES_PAR_JOUR_JOUEURS_365',
  'ESSAIS_MAX_JOUEURS_365', 'DELAI_REPRISE_JOUEURS_365_MS', 'GARDE_EXTRAITS_365_JOURS', 'MOTIFS_JOUEURS_365'];
test('T85. E et listesJoueurs365.js : B1 importe les constantes de joueurs365.js ; la regex de T-X9 muette ; aucune constante de C-1 R44 déclarée ; ni Date.now() ni new Date() nu dans B3 et ce module ; le SQL figé, sans écriture (jumeau : « ../joueurs/lectureDesJoueurs.js » en commentaire → rouge)', () => {
  const e = lireSrc('data', 'sources365', 'etapes365.js');
  const listes = lireSrc('data', 'sources365', 'listesJoueurs365.js');
  const { blocs } = blocsDe(e, DEBUTS_E2B3, FINS_E2B3);
  assert.equal(blocs.length, 4);
  const [b1, b2, b3, b4] = blocs;
  assert.match(b1, /from '\.\/joueurs365\.js';/);
  for (const c of ['JOUEURS_365_EN_SERVICE', 'RATTRAPAGE_JOUEURS_365_EN_SERVICE', 'MISE_EN_SERVICE_JOUEURS_365']) assert.match(b1, new RegExp(`\\b${c}\\b`), `${c} importée`);
  assert.doesNotMatch(b1.replace(/from '\.\/joueurs365\.js'/, ''), /from /, 'B1 : rien que joueurs365.js');
  assert.match(b2, /joueurs365: async \(database\) =>/);
  assert.match(b2, /import\('\.\/listesJoueurs365\.js'\)/);
  assert.match(b3, /export async function lancerJoueurs365\(ctx, deps\)/);
  assert.match(b4, /typeof deps\.joueurs365 === 'function'/);
  for (const [nom, t] of [['E', e], ['listesJoueurs365.js', listes]]) {
    assert.doesNotMatch(t, TX9, `${nom} : un import de l’ancien module des joueurs`);
    assert.doesNotMatch(t, /['"`][^'"`\n]*joueurs\//, `${nom} : aucun texte qui contient « joueurs/ »`);
    for (const c of R44) assert.doesNotMatch(t, new RegExp(`\\b(const|let|var)\\s+${c}\\b`), `${nom} : ${c} redéclarée`);
  }
  for (const [nom, t] of [['B3', b3], ['listesJoueurs365.js', listes]]) {
    assert.doesNotMatch(t, /Date\.now\(\)/, `${nom} : Date.now()`);
    assert.doesNotMatch(t, /new Date\(\)/, `${nom} : new Date() sans argument`);
  }
  assert.equal(typeof LJ.listesJoueurs365, 'function');
  assert.ok(Object.isFrozen(LJ.SQL_LISTES_JOUEURS_365));
  const requetes = Object.values(LJ.SQL_LISTES_JOUEURS_365);
  assert.ok(requetes.length >= 8, `${requetes.length} requêtes`);
  for (const s of requetes) {
    assert.equal(typeof s, 'string');
    assert.doesNotMatch(s, /\b(INSERT|UPDATE|DELETE|BEGIN|REPLACE|CREATE|DROP|ALTER)\b/, s);
  }
  // Jumeau : le chemin de l'ancien module, même en commentaire, rougit la regex de T-X9.
  assert.match(`${listes}\n// '../joueurs/lectureDesJoueurs.js'\n`, TX9);
});

// ==================================================================================================== Lot E2b-3b
// Lot E2b-3b (23/12/2026 ; consigne e2b/consignes/C-3-amendement-A.md, § 2 et § 3) : T80 et T83 retouchés plus haut
// (R3b-10 e) ; T105, l'alerte en mots (R3b-10 e, et les phrases de R3b-4 à R3b-6) ; T106, la plage de nos rangées
// (R3b-10 b) et, sans code, aucun `enTransaction` passé par B2 ni B3 (R3b-1). Rouges au départ par une assertion, sauf
// le jumeau de T106 et sa part sans code. Mutants : essais-tmp/e2b3b/mutants-e2b3b-etape-q.json, -alerte, -sante, -plage.
const valeur3b = (raisons, plus = {}) => ({ depuis: '2026-12-22T16:00:00.000Z', raisons, passesArretees: 2, enPanne: 0, updatedAt: '2026-12-22T16:00:00.000Z', ...plus });
const dit3b = (raisons, plus) => A.texteAlerteJoueurs365(valeur3b(raisons, plus));
/** R3b-10 e : ce qu'une phrase dit de faire. */
const QUOI_FAIRE = /rien à faire|à la main|le signaler|à la séance de branchement/;

// ==================================================================================================== T105 (3b) : R3b-10 e
test('T105. témoin (3b) (R3b-10 e) les trois raisons neuves en fin de liste, chacune sa phrase ; chaque phrase rendue dit quoi faire, ou « rien à faire »', () => {
  assert.deepEqual([...E.RAISONS_ALERTE_JOUEURS_365].slice(7), ['refus', 'exception', 'relances']);
  for (const code of ['refus', 'exception', 'relances']) assert.equal(typeof A.RAISONS_JOUEURS_365[code], 'string', code);
  for (const code of E.RAISONS_ALERTE_JOUEURS_365) assert.match(dit3b([code]), QUOI_FAIRE, code);
});

test('T105. témoin (3b) (R3b-10 e) A:12 dans le bon sens (rien n’est lu tant qu’il est illisible : le réparer à la main) ; A:16 pour toute borne ; le match mis de côté en mots', () => {
  const corr = dit3b(['corrections']);
  // Lot E2b-3c (R3c-7, retouche permise Q:281, neutre) : l'ancien texte ou le neuf ; `T105. témoin (3c)` refuse l'ancien.
  assert.match(corr, /rien n’est lu tant qu’il (l’est|n’est pas réparé)/);
  assert.match(corr, /le réparer à la main/);
  assert.doesNotMatch(corr, /tant qu’il ne l’est pas/);
  const cote = dit3b(['mis-de-cote'], { misDeCote: [{ match_key: '2026-12-20-dom-ext', motif: 'sans-members', source_ref: '365:1' }] });
  assert.match(cote, /deux passes de suite/);
  assert.match(cote, /ne sont plus redemandés/);
  assert.doesNotMatch(cote, /la même feuille refusée/);
  assert.match(cote, /\(dom ext du 20\/12\)/);
});

test('T105. témoin (3b) (R3b-6) le refus de 365Scores : la phrase, puis « aucune demande jusqu’au jj/mm à h h mm » à l’heure de Paris de jusqua (jumeau : jusqua illisible → la phrase seule)', () => {
  const t = dit3b(['refus'], { refus: { nature: 'limite', statut: 429, jusqua: '2026-12-22T23:00:00.000Z' } });
  // Lot E2b-3c (R3c-7, retouche permise Q:293, neutre) : l'ancienne phrase ou celle de la nature `limite` (`T105. jumeau (3c)`).
  assert.match(t, /365Scores refuse les feuilles( \(accès refusé, 401 ou 403 ; trop de demandes, 429\)| : trop de demandes \(429\))/);
  assert.match(t, /aucune demande jusqu’au \d{2}\/\d{2} à \d{1,2} h \d{2}/);
  assert.match(t, /aucune demande jusqu’au 23\/12 à 0 h 00/);
  const sans = dit3b(['refus'], { refus: { nature: 'limite', statut: 429, jusqua: null } });
  assert.match(sans, /365Scores refuse les feuilles/);
  assert.doesNotMatch(sans, /jusqu’au/);
});

test('T105. témoin (3b) (R3b-4, R3b-5, R3b-10 e) exception et relances : leurs phrases ; les matchs aux relances ratées en mots ; les motifs refusés en mots', () => {
  assert.match(dit3b(['exception']), /deux passes de suite/);
  const rel = dit3b(['relances'], { relancesRatees: ['2026-12-20-dom-ext', '2026-12-19-aaa-bbb'] });
  assert.match(rel, /relance/);
  assert.match(rel, /deux passes de suite/);
  assert.match(rel, /\(dom ext du 20\/12, aaa bbb du 19\/12\)/);
  const refusees = dit3b(['corrections-refusees'], { refusees: [{ entree: {}, motif: 'cle-en-double' }, { entree: {}, motif: 'alias-sans-direct' }] });
  assert.match(refusees, /cle en double, alias sans direct/);
});

test('T105. témoin (3b) (R3b-10 c, e) la finale dit les matchs en panne, plus « sans marque » ; l’arrêt dit la santé du client ; aucun code de raison, d’arrêt ni de motif dans un texte rendu', () => {
  const deux = dit3b(['arret'], { enPanne: 2 });
  const un = dit3b(['arret'], { enPanne: 1 });
  assert.match(deux, /2 matchs restent en panne/);
  assert.match(un, /1 match reste en panne/);
  for (const t of [deux, un]) assert.doesNotMatch(t, /sans marque/);
  // Lot E2b-3c (R3c-7, retouche permise Q:317, neutre) : l'ancien mot ou le neuf ; `T105. témoin (3c)` refuse l'ancien.
  assert.match(dit3b(['arret']), /santé du client|suivi des demandes illisible/);
  const CODES = /mise-en-service|corrections-refusees|mis-de-cote|sans-members|cle-en-double|forme-inconnue|plan-illisible|deja-a-jour|acces-refuse|arret-du-jour|plafond-passe|plafond-jour|\barret\b|\d{4}-\d{2}-\d{2}-/;
  const rendus = [
    ...E.RAISONS_ALERTE_JOUEURS_365.map((c) => dit3b([c])),
    dit3b(['corrections-refusees'], { refusees: [{ entree: {}, motif: 'forme-inconnue' }] }),
    dit3b(['mis-de-cote'], { misDeCote: [{ match_key: '2026-12-20-dom-ext', motif: 'plan-illisible', source_ref: '365:1' }] }),
    dit3b(['refus'], { refus: { nature: 'acces-refuse', statut: 403, jusqua: '2026-12-22T23:00:00.000Z' } }),
    dit3b(['relances'], { relancesRatees: ['2026-12-20-dom-ext'] }),
    deux
  ];
  for (const t of rendus) assert.doesNotMatch(t, CODES, t);
});

// ==================================================================================================== T106 (3b) : R3b-10 b, R3b-1
const PLAGE_365 = "source_ref >= '365:' AND source_ref < '365;' AND source_ref LIKE '365:%'";
test('T106. témoin (3b) (R3b-10 b) la plage de MSDB:3802 devant le LIKE : liste et nonRelies (avec m.), aEcritDepuis', () => {
  const s = LJ.SQL_LISTES_JOUEURS_365;
  const avecM = PLAGE_365.replace(/source_ref/g, 'm.source_ref');
  assert.ok(s.liste.includes(avecM), s.liste);
  assert.ok(s.nonRelies.includes(avecM), s.nonRelies);
  assert.ok(s.aEcritDepuis.includes(`WHERE ${PLAGE_365} AND `), s.aEcritDepuis);
});

test('T106. jumeau (3b) (R3b-10 b) la plage attendue est celle de MSDB:3802 (OU_JOUEURS365), lue comme texte', () => {
  const msdb = lireSrc('data', 'db', 'matchStatsDb.js');
  assert.ok(msdb.includes(`const OU_JOUEURS365 = "${PLAGE_365} AND fotmob_id IS NULL";`));
});

test('T106. témoin (3b) sans code (R3b-1) ni B2 ni B3 ne passent enTransaction à MSDB (« enTransaction : » absent) ; la regex voit le mutant de retirer', () => {
  const { blocs } = blocsDe(lireSrc('data', 'sources365', 'etapes365.js'), DEBUTS_E2B3, FINS_E2B3);
  assert.equal(blocs.length, 4);
  for (const [nom, b] of [['B2', blocs[1]], ['B3', blocs[2]]]) assert.doesNotMatch(b, /enTransaction\s*:/, nom);
  const mutant = blocs[1].replace('m.retirerJoueurs365(rangees, { ', 'm.retirerJoueurs365(rangees, { enTransaction: false, ');
  assert.notEqual(mutant, blocs[1], 'TÉMOIN : l’ancre du mutant est dans B2');
  assert.match(mutant, /enTransaction\s*:/);
});

// ==================================================================================================== Lot E2b-3c
// Lot E2b-3c (23/12/2026 ; consigne e2b/consignes/C-3-amendement-B.md, § 2 et décision 1 de sa dernière section) : T105,
// le refus selon sa nature et les mots simples (R3c-7) ; T107, la raison la plus récente d'abord et « depuis le jj/mm »
// (R3c-2 b, c) ; T82, le libellé de la puce (« nouveau problème » sous 24 h, décision 1) et la barre qui l'affiche. Rouges
// au départ par une assertion, sauf les jumeaux. Retouchés plus haut, neutres (l'ancien ou le neuf) : verifierPuce et
// l'import de T82 (décision 1), T105 (3b) aux Q:281, 293, 317 (R3c-7). Mutants : essais-tmp/e2b3c/mutants-e2b3c-etape-q.json
// et mutants-e2b3c-alerte.json.
const HEURE = 3_600_000;
/** R3c-7 : les mots d'avant qui ne sont plus dits (A:16, A:18, A:20, A:22). */
const MOTS_D_AVANT = /\blève\b|santé du client|révision des joueurs|tant qu’il l’est/;

// ==================================================================================================== T105 (3c) : R3c-7
test('T105. témoin (3c) (R3c-7) le refus selon sa nature : accès refusé (403) → le statut lu, « le signaler », « depuis le jj/mm », jamais « reprend seule » ; sans nature, ou une autre : jamais « reprend seule » ; aucune phrase ni texte rendu ne dit « lève », « santé du client », « révision des joueurs », « tant qu’il l’est »', () => {
  const jusqua = '2026-12-22T23:00:00.000Z';
  const acces = dit3b(['refus'], { refus: { nature: 'acces-refuse', statut: 403, jusqua } });
  assert.doesNotMatch(acces, /reprend seule/, acces);
  assert.match(acces, /signaler/);
  assert.match(acces, /403/);
  assert.match(acces, /depuis le \d{2}\/\d{2}/);
  assert.doesNotMatch(dit3b(['refus'], { refus: { nature: 'acces-refuse', statut: 401, jusqua } }), /403/, '401 : le statut lu');
  for (const autre of [null, { nature: 'serveur', statut: 503, jusqua }]) assert.doesNotMatch(dit3b(['refus'], autre ? { refus: autre } : {}), /reprend seule/, JSON.stringify(autre));
  for (const [code, phrase] of Object.entries(A.RAISONS_JOUEURS_365)) assert.doesNotMatch(phrase, MOTS_D_AVANT, code);
  const rendus = [
    ...E.RAISONS_ALERTE_JOUEURS_365.map((c) => dit3b([c])),
    acces,
    dit3b(['refus'], { refus: { nature: 'limite', statut: 429, jusqua } }),
    dit3b(['mis-de-cote'], { misDeCote: [{ match_key: '2026-12-20-dom-ext', motif: 'forme', source_ref: '365:1', depuis: '2026-12-21T10:00:00.000Z' }] })
  ];
  for (const t of rendus) {
    assert.doesNotMatch(t, MOTS_D_AVANT, t);
    assert.match(t, QUOI_FAIRE, t);
  }
});

test('T105. jumeau (3c) (R3c-7) le refus 429 : « rien à faire », le statut 429 dit', () => {
  const t = dit3b(['refus'], { refus: { nature: 'limite', statut: 429, jusqua: '2026-12-22T23:00:00.000Z' } });
  assert.match(t, /rien à faire/);
  assert.match(t, /429/);
});

// ==================================================================================================== T107 (3c) : R3c-2 b, c
/** R3c-2 : une borne du 21/12 (jour de Paris ; posée le 20/12 à 23 h 30 UTC) et un refus du 25/12, chacun à sa date. */
const deuxRaisons = () => ({
  depuis: '2026-12-20T23:30:00.000Z', raisons: ['mis-de-cote', 'refus'], raisonsDepuis: { 'mis-de-cote': '2026-12-20T23:30:00.000Z', refus: '2026-12-25T10:00:00.000Z' },
  passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [{ match_key: '2026-12-20-dom-ext', motif: 'plan-illisible', source_ref: '365:1', depuis: '2026-12-20T23:30:00.000Z' }],
  refus: { nature: 'limite', statut: 429, jusqua: '2026-12-25T23:00:00.000Z' }, updatedAt: '2026-12-25T10:00:00.000Z'
});
test('T107. témoin (3c) (R3c-2 b, c) la raison la plus récente d’abord : le texte commence par celui du refus seul (sans son point final) ; chaque match mis de côté « depuis le jj/mm », au jour de Paris de son depuis (dom ext du 20/12, depuis le 21/12) ; depuis illisible : comme aujourd’hui ; dates égales, ou sans raisonsDepuis : l’ordre de valeur.raisons', () => {
  const v = deuxRaisons();
  const t = A.texteAlerteJoueurs365(v);
  const seul = A.texteAlerteJoueurs365({ ...v, raisons: ['refus'] });
  assert.ok(seul.endsWith('.'), seul);
  assert.ok(t.startsWith(seul.slice(0, -1)), `${t} — devrait commencer par — ${seul.slice(0, -1)}`);
  assert.match(t, /dom ext du 20\/12, depuis le 21\/12/);
  const sans = A.texteAlerteJoueurs365({ ...v, misDeCote: [{ ...v.misDeCote[0], depuis: 'pas une date' }] });
  assert.match(sans, /\(dom ext du 20\/12\)/);
  for (const w of [{ ...v, raisonsDepuis: { 'mis-de-cote': v.depuis, refus: v.depuis } }, { ...v, raisonsDepuis: undefined }]) {
    const x = A.texteAlerteJoueurs365(w);
    assert.ok(x.indexOf(A.RAISONS_JOUEURS_365['mis-de-cote']) >= 0 && x.indexOf(A.RAISONS_JOUEURS_365['mis-de-cote']) < x.indexOf('365Scores refuse les feuilles'), x);
  }
});

test('T107. jumeau (3c) (R3c-2) une borne seule, à la 2e passe puis à la 5e (updatedAt seul change) : les deux textes égaux', () => {
  const borne = (updatedAt) => ({ depuis: '2026-12-21T10:00:00.000Z', raisons: ['mis-de-cote'], raisonsDepuis: { 'mis-de-cote': '2026-12-21T10:00:00.000Z' }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [{ match_key: '2026-12-20-dom-ext', motif: 'forme', source_ref: '365:1', depuis: '2026-12-21T10:00:00.000Z' }], updatedAt });
  assert.equal(A.texteAlerteJoueurs365(borne('2026-12-21T16:00:00.000Z')), A.texteAlerteJoueurs365(borne('2026-12-22T01:00:00.000Z')));
});

test('T107. témoin (3c) (R3c-2 b, R3c-7 ; temps c, pour deux mutants survivants) une date de raison illisible compte pour la plus ancienne ; le refus dit « depuis le » le jour de raisonsDepuis.refus, sinon celui de valeur.depuis', () => {
  const v = deuxRaisons();
  const illisible = A.texteAlerteJoueurs365({ ...v, raisonsDepuis: { 'mis-de-cote': 'pas une date', refus: v.raisonsDepuis.refus } });
  assert.ok(illisible.indexOf('365Scores refuse les feuilles') < illisible.indexOf(A.RAISONS_JOUEURS_365['mis-de-cote']), illisible);
  const seul = A.texteAlerteJoueurs365({ ...v, raisons: ['refus'] });
  assert.match(seul, /\(depuis le 25\/12 ; aucune demande jusqu’au 26\/12 à 0 h 00\)/, seul);
  assert.match(A.texteAlerteJoueurs365({ ...v, raisons: ['refus'], raisonsDepuis: undefined }), /\(depuis le 21\/12 ; /);
});

// ==================================================================================================== T82 (3c) : décision 1
/** Décision 1 : une borne le 21/12 (jour 1), puis un refus le 30/12 (jour 10). */
const JOUR1 = '2026-12-21T10:00:00.000Z';
const JOUR10 = '2026-12-30T10:00:00.000Z';
const NOUVEAU = 'Joueurs 365Scores : nouveau problème';
const borneSeule = () => ({ depuis: JOUR1, raisons: ['mis-de-cote'], raisonsDepuis: { 'mis-de-cote': JOUR1 }, passesArretees: 0, enPanne: 0, refusees: [], misDeCote: [{ match_key: '2026-12-20-dom-ext', motif: 'forme', source_ref: '365:1', depuis: JOUR1 }], updatedAt: JOUR1 });
test('T82. témoin (3c) (décision 1) libelleAlerteJoueurs365(valeur, maintenant) : une borne le jour 1, puis un refus le jour 10 → « Joueurs 365Scores : nouveau problème » le jour 10 ; 25 h après le refus, sans valeur, ou sans raisonsDepuis : le libellé d’avant', () => {
  assert.equal(typeof A.libelleAlerteJoueurs365, 'function', 'A exporte libelleAlerteJoueurs365');
  const v = { ...borneSeule(), raisons: ['mis-de-cote', 'refus'], raisonsDepuis: { 'mis-de-cote': JOUR1, refus: JOUR10 }, refus: { nature: 'limite', statut: 429, jusqua: '2026-12-30T23:00:00.000Z' }, updatedAt: JOUR10 };
  assert.equal(A.libelleAlerteJoueurs365(v, Date.parse(JOUR10) + HEURE), NOUVEAU);
  assert.equal(A.libelleAlerteJoueurs365(v, Date.parse(JOUR10) + 25 * HEURE), A.LIBELLE_ALERTE_JOUEURS_365);
  assert.equal(A.libelleAlerteJoueurs365(borneSeule(), Date.parse(JOUR1) + HEURE), NOUVEAU, 'la borne du jour 1, le jour 1');
  assert.equal(A.libelleAlerteJoueurs365(null, Date.parse(JOUR10)), A.LIBELLE_ALERTE_JOUEURS_365);
  assert.equal(A.libelleAlerteJoueurs365({ ...v, raisonsDepuis: undefined }, Date.parse(JOUR10) + HEURE), A.LIBELLE_ALERTE_JOUEURS_365);
});

test('T82. jumeau (3c) (décision 1) une borne seule, deux jours plus tard : le libellé d’avant, « Joueurs 365Scores à regarder » (au départ : la constante, que la puce affiche)', () => {
  const libelle = typeof A.libelleAlerteJoueurs365 === 'function' ? A.libelleAlerteJoueurs365(borneSeule(), Date.parse(JOUR1) + 48 * HEURE) : A.LIBELLE_ALERTE_JOUEURS_365;
  assert.equal(libelle, A.LIBELLE_ALERTE_JOUEURS_365);
  assert.equal(A.LIBELLE_ALERTE_JOUEURS_365, 'Joueurs 365Scores à regarder');
});

test('T82. témoin (3c) (décision 1) la barre : l’import de libelleAlerteJoueurs365, le libellé calculé avec Date.now() dans le bloc des valeurs, la puce l’affiche au lieu de la constante', () => {
  const barre = lireUi('components/layout/AppTopbar.vue');
  const { blocs } = blocsDe(barre, DEBUTS_E2B3, FINS_E2B3);
  assert.equal(blocs.length, 3);
  assert.match(blocs[0], /import \{ texteAlerteJoueurs365, libelleAlerteJoueurs365 \} from '@\/utils\/alerteJoueurs365\.js';/);
  assert.ok(blocs[1].includes('const libelleJoueurs365 = computed(() => libelleAlerteJoueurs365(refresh.value?.alerts?.joueurs365 ?? null, Date.now()));'), blocs[1]);
  assert.match(blocs[2], /\{\{ libelleJoueurs365 \}\}/);
  assert.doesNotMatch(blocs[2], /LIBELLE_ALERTE_JOUEURS_365/);
  verifierPuce(blocs[2]);
});
