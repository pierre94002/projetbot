/**
 * Lot L3-13 des libellés (01/01/2027 ; lots L3-1 et L3-3 du rapport de préparation L3) : l'actualisation complète (le
 * panneau de Réglages, la barre du haut) et deux cartes de Réglages (santé des sources, enregistreurs) disent la vraie
 * source, À L'AFFICHAGE : les matchs du magasin local viennent de FotMob jusqu'au 01/12, puis de 365Scores ; ce qui n'a
 * plus de source le dit. Rien du serveur ni du moteur ne change : ses phrases d'origine sont relues ici, à l'octet (garde
 * contre la dérive) ; la règle pure de l'écran (ui/src/utils/provenanceActualisation.js) les récrit, et trois fichiers de
 * l'écran l'appellent (services/refreshApi.js, SourceHealthPanel.vue, RecordersStatusPanel.vue).
 *
 *   node --test test/libellesActualisation.test.mjs        (depuis server/)
 *
 * Les nombres sont écrits comme au serveur (toLocaleString('fr-FR') : milliers séparés par une espace fine insécable).
 * L'apostrophe courbe, le tiret long et l'espace fine sont écrits par leur code (les outils d'écriture les changeaient).
 *
 * 2e tour (01/01/2027, après la relecture) : la raison des absents (sous la puce « actif », l'état ne change pas), le nom
 * T4 (les arbitres dits à part), le morceau T3 (plus aucun relevé), et chaque passe de l'historique porte ses étapes.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { UI, imp, reglesPures, ouvrirLeRendu, optionsDuRendu, texteDe, tableaux, corps } from './aides/rendu.mjs';

const CODE = path.resolve(UI, '..');
const lire = (relatif) => fs.readFileSync(path.join(CODE, relatif), 'utf8');
const fois = (texte, t) => texte.split(t).length - 1;
const car = (n) => String.fromCharCode(n);
const APOS = car(0x2019);
const TIRET = car(0x2014);
const FINE = car(0x202f);
const INSECABLE = car(0xa0);
/** Comme au serveur (matchStatsAutoRefresh.js, sourceHealth.js). */
const nombre = (n) => Number(n ?? 0).toLocaleString('fr-FR');
const pluriel = (n, un, plusieurs) => `${nombre(n)} ${Math.abs(Number(n ?? 0)) > 1 ? plusieurs : un}`;
/** Un objet gelé jusqu'au fond : la règle ne doit jamais écrire dans la réponse du serveur. */
const gele = (x) => {
  if (x && typeof x === 'object') {
    for (const v of Object.values(x)) gele(v);
    Object.freeze(x);
  }
  return x;
};

const REGLE = 'ui/src/utils/provenanceActualisation.js';
const API = 'ui/src/services/refreshApi.js';
const SHP = 'ui/src/components/settings/SourceHealthPanel.vue';
const REC = 'ui/src/components/settings/RecordersStatusPanel.vue';
const ESSAI = 'server/test/libellesActualisation.test.mjs';
const AUTO = 'server/src/jobs/matchStatsAutoRefresh.js';
const SANTE = 'server/src/data/sourceHealth.js';
const COMMUNS = 'server/src/data/enregistreurs/communs.js';
const ETAT = 'server/src/data/enregistreurs/etat.js';
const E365 = 'server/src/data/sources365/etapes365.js';
const CARTONS = 'server/src/data/cartons/cartonsNuit.js';

const U = await imp(path.join(CODE, REGLE));

/** Les phrases d'aujourd'hui (au serveur) et les phrases dites (à l'écran), écrites ici sans passer par la règle. */
const ANCIENS = Object.freeze({
  t1: 'des matchs depuis 2023 rattachés à FotMob avec le même score',
  t3: ' ; avant-match FotMob des ',
  t4: 'Contexte du match (fiches des 14 prochains jours, avant-match FotMob, arbitres)',
  ecarts: 'écarts de score avec FotMob (contrôle quotidien)',
  absents: `FotMob ${TIRET} page de chaque match (la même lecture que les compositions)`,
  gel: `Moteur CôteMaster ${TIRET} magasin FotMob et cotes du moment, sans repli payant`,
  deroule: `FotMob ${TIRET} feuilles de match (actualisation complète)`
});
const NEUFS = Object.freeze({
  t1: 'des matchs depuis 2023 rattachés au magasin local avec le même score',
  t3: ' ; avant-match (plus de source depuis le 01/12, donc plus aucun relevé) des ',
  t4: `Contexte du match (fiches des 14 prochains jours ; avant-match : plus de source depuis le 01/12 ; arbitres : FotMob, jusqu${APOS}au 01/12)`,
  ecarts: 'écarts de score avec le magasin local (contrôle quotidien)',
  absents: `FotMob ${TIRET} page de chaque match, jusqu${APOS}au 01/12 ; plus de source depuis le 01/12`,
  gel: `Moteur CôteMaster ${TIRET} magasin local et cotes du moment, sans repli payant`,
  deroule: `FotMob jusqu${APOS}au 01/12, puis 365Scores ${TIRET} feuilles de match (actualisation complète)`
});
/** T2 : le mot de la parenthèse des repères (« (N FotMob, M football-data) : »). */
const SAISONS = Object.freeze({ ancien: 'FotMob', neuf: 'magasin local' });
/** Le seul « FotMob » du nom T4 dit : les arbitres du magasin, ceux de FotMob jusqu'au 01/12. */
const ARBITRES = `arbitres : FotMob, jusqu${APOS}au 01/12`;
/** 2e tour : la raison posée sous la puce « actif » de la ligne des absents (écrite ici sans passer par la règle). */
const RAISON = 'La passe tourne encore, mais ne lit plus rien : FotMob est fermé aux programmes depuis le 01/12';

// ------------------------------------------------------------ les textes, écrits comme au serveur

/** L'étape « historiqueFd » (l. 392), import complet fini : `${tete} ; historique : … ${pct} <T1>, … écarts de score.` */
const TETE = `${pluriel(2, 'fichier téléchargé', 'fichiers téléchargés')} (${pluriel(2, 'requête', 'requêtes')}), ${pluriel(604, 'repris du relevé des cotes passées', 'repris du relevé des cotes passées')}, ${pluriel(1206, 'fichier importé', 'fichiers importés')}`;
const historique = (morceau, { tete = TETE, matchs = 123456, pct = '97,5 %', ecarts = 1204 } = {}) =>
  `${tete} ; historique : ${pluriel(matchs, 'match', 'matchs')}, ${pct} ${morceau}, ${pluriel(ecarts, 'écart de score', 'écarts de score')}.`;
/** L'étape « reperes » (l. 425). */
const reperes = (mot, n = 1150, m = 84) =>
  `${pluriel(24, 'championnat', 'championnats')}, ${pluriel(n + m, 'saison', 'saisons')} (${nombre(n)} ${mot}, ${nombre(m)} football-data) : ` +
  `${pluriel(12, 'recalculée', 'recalculées')}, ${pluriel(n + m - 12, 'inchangée', 'inchangées')}, en 4,2 s (le serveur jamais tenu plus de ${nombre(1350)} ms d'affilée)` +
  ` ; dispersion mesurée sur ${pluriel(48210, 'match', 'matchs')} : corners 1/k 0,071 (moteur 0,070). Mesuré seulement : rien n${APOS}entre dans le moteur.`;
/** L'étape « contexteDuMatch » (l. 1531-1540) ; `sansFiche` : la partie « à garder » de la l. 1534. */
const SANS_FICHE = ` ; ${pluriel(2, 'match sans fiche', 'matchs sans fiche')} : club non reconnu par son identifiant FotMob (Alpha FC, Beta United)`;
const contexte = (morceau, sansFiche = '') =>
  `Contexte du match : ${pluriel(1240, 'fiche écrite', 'fiches écrites')} pour les matchs des 14 prochains jours (${pluriel(3, 'fiche figée', 'fiches figées')} : coup d${APOS}envoi passé ou jour du match)` +
  sansFiche +
  (morceau === null
    ? ''
    : `${morceau}${pluriel(1502, 'match joué', 'matchs joués')} des deux derniers jours : ${nombre(1498)} gardé(s), ${nombre(3)} perdu(s) (lu seulement après le coup d${APOS}envoi), ${nombre(1)} jamais relevé(s)`) +
  ` ; ${pluriel(1105, 'arbitre', 'arbitres')} ; ${pluriel(2, 'rencontre relue', 'rencontres relues')} (nouvelles ou changées)` +
  ` ; contrôle anti-fuite : ${pluriel(1240, 'couple recalculé', 'couples recalculés')} par un second chemin, ${pluriel(0, 'écart', 'écarts')}` +
  ` ; 41 s (à part 12 s, 180 Mo chez lui ; rangement 2 s), le serveur jamais tenu plus de 80 ms d${APOS}affilée. Explication seulement : jamais lu par le moteur ni envoyé à l${APOS}IA.`;
const COTES_PASSEES = `${pluriel(1830, 'cote rattachée', 'cotes rattachées')} sur ${pluriel(1912, 'ligne', 'lignes')}.`;

/** GET /api/refresh, comme le contrôleur la rend (refresh.controller.js) ; X : ANCIENS ou NEUFS, s : le mot des repères. */
const PASSE = Object.freeze({ reason: 'planifiée', startedAt: '2026-12-31T22:58:00.000Z', finishedAt: '2026-12-31T23:35:00.000Z', durationMs: 2220000, outcome: 'ok' });
const etapesDeLaPasse = (X, s) => [
  { key: 'cotesPassees', label: 'Cotes passées (football-data.co.uk)', status: 'ok', summary: COTES_PASSEES, durationMs: 5200 },
  { key: 'historiqueFd', label: 'Historique football-data (depuis 2000)', status: 'ok', summary: historique(X.t1), durationMs: 61000 },
  { key: 'reperes', label: 'Repères de chaque championnat', status: 'ok', summary: reperes(s), durationMs: 4200 },
  { key: 'contexteDuMatch', label: X.t4, status: 'warn', summary: contexte(X.t3, SANS_FICHE), durationMs: 41000 }
];
const reponse = (X, s) => ({
  enabled: true,
  intervalMinutes: 180,
  nextRunAt: '2027-01-01T02:35:00.000Z',
  running: { pid: 4242, reason: 'planifiée', startedAt: '2026-12-31T23:40:00.000Z', step: 'contexteDuMatch', stepLabel: X.t4, stepIndex: 37, steps: 41, heartbeatAt: '2026-12-31T23:41:00.000Z' },
  lockedByOther: false,
  lastCompletedAt: PASSE.finishedAt,
  lastSuccessAt: PASSE.finishedAt,
  dataChangedAt: PASSE.finishedAt,
  stepsLastSuccess: { historiqueFd: '2026-12-31T23:20:00.000Z', contexteDuMatch: '2026-12-31T23:33:00.000Z' },
  alerts: { contradictions: null, audit: null },
  steps: [
    { key: 'cotesPassees', label: 'Cotes passées (football-data.co.uk)' },
    { key: 'historiqueFd', label: 'Historique football-data (depuis 2000)' },
    { key: 'reperes', label: 'Repères de chaque championnat' },
    { key: 'contexteDuMatch', label: X.t4 }
  ],
  lastPass: { id: 'passe-212', ...PASSE, steps: etapesDeLaPasse(X, s) },
  history: [
    { id: 'passe-211', ...PASSE, steps: etapesDeLaPasse(X, s) },
    { id: 'passe-210', ...PASSE, outcome: 'error', steps: etapesDeLaPasse(X, s) }
  ],
  upcomingOdds: null,
  gardeFous: null,
  controleQuotidien: null
});

/** La ligne football-data de GET /api/health/sources (sourceHealth.js, l. 759-779). */
const FICHIERS_LUS = `${pluriel(1206, 'fichier importé', 'fichiers importés')}, ${nombre(12)} absent(s) chez le site, ${nombre(0)} en échec, ${nombre(0)} relecture(s) manquée(s)`;
const ecartsDit = (fin, matchs = 123456, ecarts = 1204) => `historique : ${pluriel(matchs, 'match', 'matchs')}, ${pluriel(ecarts, 'écart de score', 'écarts de score')}${fin}`;
const FIN_ANCIENNE = ' avec FotMob (contrôle quotidien)';
const FIN_NEUVE = ' avec le magasin local (contrôle quotidien)';
const ligneFd = (fin, plus = {}) => ({
  cle: 'football-data',
  nom: 'football-data.co.uk',
  etat: 'ok',
  raison: null,
  resume: 'Fichiers lus normalement ; dernier relevé le 01/01/2027 00:35.',
  dernierReleve: { le: '2026-12-31T23:35:00.000Z', quoi: 'dernier fichier lu' },
  limite: { texte: 'gratuit, sans clé ; au plus 150 requêtes par passe, 1,5 s entre deux', valeur: null, max: null },
  details: [FICHIERS_LUS, ecartsDit(fin), `cotes passées : ${COTES_PASSEES} (01/01/2027 00:35)`],
  provenance: { quoi: `état de chaque fichier (table fd_fichiers) et bilan des passes d${APOS}actualisation`, fichiers: ['refresh-status.json'] },
  ...plus
});

/** Les lignes des enregistreurs (GET /api/recorders) : fournisseurs de communs.js et etat.js. */
const DIRECT_FOTMOB = `FotMob ${TIRET} liste du jour (au plus une lecture par minute, partagée) et détail du match`;
const DIRECT_365 = `365Scores ${TIRET} liste des matchs en cours (toutes les 2 minutes au plus, chaque minute pour un match prioritaire) et statistiques du match`;
const PAYANTES = `The Odds API ${TIRET} instantané data/fixtures/odds/odds-snapshot.json (relevé manuel)`;
const GRATUITES = `Sources gratuites ${TIRET} boucle des cotes (oddsWatch)`;
const releve = (cle, nom, fournisseur, tables) => ({ cle, nom, etat: 'actif', fournisseur, tables, depuis: null, hier: 0, aujourdhui: 0, dernierReleve: null, enAttente: 0, perdues: 0, raison: null, detail: null });
const enregistreurs = ({ absents, direct = DIRECT_365, gel }) => [
  releve('absents', 'Absents du jour', absents, ['team_news']),
  releve('direct', 'Matchs en direct', direct, ['live_snapshots']),
  releve('cotes-payantes', 'Cotes payantes archivées', PAYANTES, ['odds_archive']),
  releve('gel', 'Pronostics du moteur gelés', gel, ['engine_picks'])
];
const dejaGardes = (deroule) => [
  { cle: 'cotes-gratuites-direct', nom: 'Cotes gratuites en direct', etat: 'actif', fournisseur: GRATUITES, tables: ['odds_quotes'], depuis: null, hier: 0, aujourdhui: 0, dernierReleve: null, raison: null },
  { cle: 'deroule', nom: 'Déroulé des matchs', etat: 'actif', fournisseur: deroule, tables: ['match_events'], depuis: null, hier: 0, aujourdhui: 0, dernierReleve: null, raison: null }
];
/** 2e tour : ce que la carte doit recevoir, la raison sur la ligne des absents seulement (écrite ici, sans la règle). */
const avecLaRaison = (lignes) => lignes.map((l) => (l.cle === 'absents' ? { ...l, raison: RAISON } : l));

// ============================================================ d) la garde contre la dérive

/** Les phrases d'origine, à l'octet et une fois chacune, dans les fichiers du serveur (scellés : lus ici, jamais importés ni changés). */
const ORIGINES = [
  // L3-1 T1 (l. 392), T2 (l. 425), T3 (l. 1535), T4 (l. 2451)
  [AUTO, "${pct} des matchs depuis 2023 rattachés à FotMob avec le même score, ${pluriel(res.ecarts ?? 0, 'écart de score', 'écarts de score')}"],
  [AUTO, "(${nombre(r.saisons.fotmob)} FotMob, ${nombre(r.saisons.footballData)} football-data) : ` +"],
  [AUTO, "(am ? ` ; avant-match FotMob des ${pluriel(am.matchs, 'match joué', 'matchs joués')} des deux derniers jours : ${nombre(am.gardes)} gardé(s), "],
  [AUTO, "    label: 'Contexte du match (fiches des 14 prochains jours, avant-match FotMob, arbitres)',"],
  // L3-3 T1 (l. 772), et la raison (l. 755) : le résumé d'une étape en échec, coupé à 160 caractères
  [SANTE, "resume?.totaux ? `historique : ${pluriel(resume.totaux.matchs, 'match', 'matchs')}, ${pluriel(resume.totaux.ecarts, 'écart de score', 'écarts de score')} avec FotMob (contrôle quotidien)` : null,"],
  [SANTE, "raison = `${etapeKo.map((x) => x.etape.label).join(' et ')} : ${String(etapeKo[0].etape.summary ?? '').slice(0, 160)}`;"],
  // L3-3 T2 (communs.js l. 26), T3 (l. 47), T4 (etat.js l. 117)
  [COMMUNS, `    fournisseur: '${ANCIENS.absents}',`],
  [COMMUNS, `    fournisseur: '${ANCIENS.gel}',`],
  [ETAT, `      fournisseur: '${ANCIENS.deroule}',`]
];
/** Les textes « à garder » (L3-1) et les fournisseurs du direct : encore au serveur, pour que l'essai b) les éprouve vraiment. */
const A_GARDER = [
  [AUTO, "(b.sansIdentifiant ? `, ${pluriel(b.sansIdentifiant, 'rencontre sans identifiant FotMob', 'rencontres sans identifiant FotMob')} (pas de ligne)` : '')"],
  [AUTO, "(sans.length ? ` ; ${pluriel(sans.length, 'match sans fiche', 'matchs sans fiche')} : club non reconnu par son identifiant FotMob ("],
  [AUTO, "points.push(`${pluriel(r.failures, 'journée', 'journées')} FotMob en échec sur ${nombre(r.days)}`)"],
  [AUTO, "const RAISON_FOTMOB_FERME = 'FotMob fermé aux programmes depuis le 01/12 (décision 75) : aucune requête.';"],
  [E365, "export const RAISON_FOTMOB_OUVERT = 'FotMob ouvert : les étapes 365Scores ne tournent pas (décision 75).';"],
  [CARTONS, "(dont ${nombre(p.ligneAZero ?? 0)} au déroulé seul : jaunes publiés à 0 par FotMob)"],
  [COMMUNS, `    fournisseur: '${DIRECT_FOTMOB}',`],
  [ETAT, `export const FOURNISSEUR_DU_DIRECT_365 = '${DIRECT_365}';`]
];

test("d) garde contre la dérive : les phrases d'origine sont encore au serveur, à l'octet et une fois chacune ; la règle vise exactement celles-là", () => {
  for (const [fichier, phrase] of [...ORIGINES, ...A_GARDER]) assert.equal(fois(lire(fichier), phrase), 1, `${fichier} : ${phrase}`);
  // La règle vise les mêmes mots (ses anciens morceaux sont ceux du serveur, rien de plus).
  assert.deepEqual(U.MORCEAUX_DES_RESUMES.map(([avant]) => avant), [ANCIENS.t1, ANCIENS.t3]);
  assert.deepEqual(U.MORCEAUX_DES_RESUMES.map(([, apres]) => apres), [NEUFS.t1, NEUFS.t3]);
  assert.deepEqual([...U.NOM_DU_CONTEXTE], [ANCIENS.t4, NEUFS.t4]);
  assert.deepEqual([...U.ECARTS_DE_L_HISTORIQUE], ['de score avec FotMob (contrôle quotidien)', 'de score avec le magasin local (contrôle quotidien)']);
  assert.deepEqual(Object.keys(U.FOURNISSEURS), ['absents', 'gel', 'deroule'], 'trois clés, jamais « direct »');
  for (const k of ['absents', 'gel', 'deroule']) assert.deepEqual([...U.FOURNISSEURS[k]], [ANCIENS[k], NEUFS[k]], k);
  assert.equal(U.RAISON_DES_ABSENTS, RAISON, 'la raison des absents (2e tour), mot pour mot');
  // La coupe de la raison, mesurée plus bas, est bien celle du serveur (la ligne de la raison ci-dessus, à l'octet).
  assert.ok(ORIGINES.some(([f, p]) => f === SANTE && p.includes("etapeKo[0].etape.summary ?? '').slice(0, 160)")));
});

// ============================================================ a) les huit textes

test('a) L3-1 : les quatre textes de la passe (historique, repères, avant-match, nom du contexte), aux milliers en espace fine, sont récrits mot pour mot ; les nombres restent', () => {
  // T1
  const t1 = historique(ANCIENS.t1);
  assert.ok(t1.includes(`123${FINE}456 matchs`) && t1.includes(`1${FINE}204 écarts de score`), 'les milliers en espace fine, comme au serveur');
  assert.equal(U.resumeDit(t1), historique(NEUFS.t1));
  assert.equal(U.resumeDit(historique(ANCIENS.t1, { tete: `Import complet en cours : ${pluriel(150, 'fichier téléchargé', 'fichiers téléchargés')} à cette passe`, matchs: 1, pct: 'aucun match', ecarts: 0 })), historique(NEUFS.t1, { tete: `Import complet en cours : ${pluriel(150, 'fichier téléchargé', 'fichiers téléchargés')} à cette passe`, matchs: 1, pct: 'aucun match', ecarts: 0 }));
  // T2 : petits nombres, milliers, et milliers des deux côtés
  for (const [n, m] of [[7, 3], [1150, 84], [12345, 1084]]) {
    const avant = reperes(SAISONS.ancien, n, m);
    if (n >= 1000) assert.ok(avant.includes(`(${nombre(n)} FotMob, `) && nombre(n).includes(FINE));
    assert.equal(U.resumeDit(avant), reperes(SAISONS.neuf, n, m), `${n}, ${m}`);
  }
  assert.ok(U.resumeDit(reperes(SAISONS.ancien)).includes(`(1${FINE}150 magasin local, 84 football-data) : `), 'la forme de la page des repères');
  // T3 : les nombres restent
  const t3 = contexte(ANCIENS.t3);
  assert.ok(t3.includes(`avant-match FotMob des 1${FINE}502 matchs joués des deux derniers jours : 1${FINE}498 gardé(s)`));
  assert.equal(U.resumeDit(t3), contexte(NEUFS.t3));
  assert.ok(U.resumeDit(t3).includes(`; avant-match (plus de source depuis le 01/12, donc plus aucun relevé) des 1${FINE}502 matchs joués des deux derniers jours : 1${FINE}498 gardé(s), 3 perdu(s)`));
  // T4
  assert.equal(U.nomDEtapeDit(ANCIENS.t4), NEUFS.t4);
  assert.equal(NEUFS.t4, `Contexte du match (fiches des 14 prochains jours ; avant-match : plus de source depuis le 01/12 ; arbitres : FotMob, jusqu${APOS}au 01/12)`);
  // Les cinq endroits de la réponse (steps[] nom et résumé, lastPass.steps, history[].steps, running.stepLabel) ; tout le reste, tel quel.
  const vue = U.actualisationDite(gele(reponse(ANCIENS, SAISONS.ancien)));
  assert.deepEqual(vue, reponse(NEUFS, SAISONS.neuf));
  assert.equal(vue.running.steps, 41, "running.steps : un nombre d'étapes, jamais touché");
  // Chaque passe de l'historique (pas seulement la première) : ses étapes dites.
  assert.deepEqual(vue.history.map((p) => p.id), ['passe-211', 'passe-210']);
  for (const p of vue.history) assert.deepEqual(p.steps, etapesDeLaPasse(NEUFS, SAISONS.neuf), p.id);
  // Une réponse à qui il manque des morceaux : les champs absents restent absents, rien n'est ajouté.
  const courte = { enabled: true, running: null, intervalMinutes: 180, lastPass: { finishedAt: PASSE.finishedAt, outcome: 'ok' }, alerts: {}, controleQuotidien: null };
  assert.deepEqual(U.actualisationDite(gele(structuredClone(courte))), courte);
  for (const rien of [null, undefined, 'texte', 42, []]) assert.deepEqual(U.actualisationDite(rien), rien);
});

test('a) L3-3 : la ligne football-data (détail des écarts, raison, résumé) et les trois fournisseurs (absents, gel, déroulé) sont récrits mot pour mot', () => {
  // T1 : le détail des écarts de l'historique, au pluriel et au singulier
  assert.ok(ecartsDit(FIN_ANCIENNE).includes(FINE));
  assert.ok(ecartsDit(FIN_ANCIENNE).endsWith(ANCIENS.ecarts) && ecartsDit(FIN_NEUVE).endsWith(NEUFS.ecarts));
  assert.deepEqual(U.sourcesDites(gele([ligneFd(FIN_ANCIENNE)])), [ligneFd(FIN_NEUVE)]);
  assert.deepEqual(U.sourcesDites([{ cle: 'football-data', details: [ecartsDit(FIN_ANCIENNE, 1, 0)] }]), [{ cle: 'football-data', details: [ecartsDit(FIN_NEUVE, 1, 0)] }]);
  assert.equal(ecartsDit(FIN_NEUVE, 1, 0), 'historique : 1 match, 0 écart de score avec le magasin local (contrôle quotidien)');
  // Dans le même appel, la règle de L3-1 s'applique à la raison et au résumé (une raison qui recopierait la phrase entière).
  const raison = (m) => `Historique football-data (depuis 2000) : ${historique(m)}`;
  const aSurveiller = (m) => ligneFd(FIN_ANCIENNE, { etat: 'a-surveiller', raison: raison(m), resume: `À surveiller : ${raison(m)}.` });
  assert.deepEqual(U.sourcesDites([aSurveiller(ANCIENS.t1)]), [{ ...aSurveiller(NEUFS.t1), details: ligneFd(FIN_NEUVE).details }]);
  // T2, T3, T4 : les fournisseurs ; la ligne des absents (« actif », sans raison au serveur) reçoit aussi la raison (2e tour).
  const vus = U.fournisseursDits(gele(enregistreurs({ absents: ANCIENS.absents, gel: ANCIENS.gel })));
  assert.deepEqual(vus, avecLaRaison(enregistreurs({ absents: NEUFS.absents, gel: NEUFS.gel })));
  assert.deepEqual(vus.map((l) => [l.cle, l.etat, l.raison]), [['absents', 'actif', RAISON], ['direct', 'actif', null], ['cotes-payantes', 'actif', null], ['gel', 'actif', null]]);
  assert.deepEqual(U.fournisseursDits(gele(dejaGardes(ANCIENS.deroule))), dejaGardes(NEUFS.deroule));
  assert.equal(vus[0].fournisseur, `FotMob ${TIRET} page de chaque match, jusqu${APOS}au 01/12 ; plus de source depuis le 01/12`);
  assert.equal(vus[3].fournisseur, `Moteur CôteMaster ${TIRET} magasin local et cotes du moment, sans repli payant`);
  assert.equal(U.fournisseursDits(dejaGardes(ANCIENS.deroule))[1].fournisseur, `FotMob jusqu${APOS}au 01/12, puis 365Scores ${TIRET} feuilles de match (actualisation complète)`);
  for (const rien of [null, undefined, 'texte', {}]) {
    assert.deepEqual(U.sourcesDites(rien), rien);
    assert.deepEqual(U.fournisseursDits(rien), rien);
  }
});

// ============================================================ la raison des absents (2e tour)

test("la raison des absents (2e tour) : posée dans la copie pour la seule ligne des absents « actif » sans raison, au fournisseur d'aujourd'hui ; une raison du serveur n'est jamais remplacée ; l'état ne change pas ; jamais sur gel, le déroulé, le direct ni les relevés déjà gardés", () => {
  const absents = (plus = {}) => ({ ...releve('absents', 'Absents du jour', ANCIENS.absents, ['team_news']), ...plus });
  const dit = (l) => U.fournisseursDits(gele([l]))[0];
  // (a) « actif » sans raison (null, absente ou vide) : la raison exacte ; l'état et tout le reste tels quels.
  assert.deepEqual(dit(absents()), absents({ fournisseur: NEUFS.absents, raison: RAISON }));
  const sansLaCle = absents();
  delete sansLaCle.raison;
  assert.deepEqual(dit(sansLaCle), { ...sansLaCle, fournisseur: NEUFS.absents, raison: RAISON });
  assert.deepEqual(dit(absents({ raison: '' })), absents({ fournisseur: NEUFS.absents, raison: RAISON }));
  assert.equal(dit(absents()).etat, 'actif', "l'état ne change pas (couleur, icône, compte « Relevés actifs »)");
  assert.equal(dit(absents()).raison, 'La passe tourne encore, mais ne lit plus rien : FotMob est fermé aux programmes depuis le 01/12');
  // (b) « en erreur » avec la raison du serveur (etat.js) : la raison du serveur gardée, le fournisseur récrit.
  const DU_SERVEUR = `FotMob n${APOS}a rendu aucune page de match à la dernière passe (3 échec(s) : erreur inconnue)`;
  assert.deepEqual(dit(absents({ etat: 'en erreur', raison: DU_SERVEUR })), absents({ etat: 'en erreur', raison: DU_SERVEUR, fournisseur: NEUFS.absents }));
  const ecriture = 'écriture en échec (2026-12-31T23:00:00.000Z) : database is locked';
  assert.deepEqual(dit(absents({ etat: 'en erreur', raison: ecriture })), absents({ etat: 'en erreur', raison: ecriture, fournisseur: NEUFS.absents }));
  // (c) « actif » avec une raison déjà posée : gardée.
  assert.deepEqual(dit(absents({ raison: 'raison posée par le serveur (essai)' })), absents({ fournisseur: NEUFS.absents, raison: 'raison posée par le serveur (essai)' }));
  // (d) un autre état sans raison (« coupé », « en erreur » : etat.js ; un état inconnu ou absent) : aucune raison ajoutée.
  for (const etat of ['coupé', 'en erreur', 'Actif', 'non lu', undefined]) {
    for (const raison of [null, '']) assert.deepEqual(dit(absents({ etat, raison })), absents({ etat, raison, fournisseur: NEUFS.absents }), `${etat} / ${JSON.stringify(raison)}`);
  }
  const coupe = absents({ etat: 'coupé', raison: 'coupés par ENREGISTREURS=false' });
  assert.deepEqual(dit(coupe), { ...coupe, fournisseur: NEUFS.absents });
  const nonLue = { cle: 'absents', nom: 'Absents du jour', nonLu: true };
  assert.equal(dit(nonLue), nonLue, 'la ligne « non lue » (sans fournisseur) : le même objet');
  // Un fournisseur qui n'est pas exactement celui d'aujourd'hui (déjà dit, ou changé au serveur) : ni récrit, ni raison.
  for (const f of [NEUFS.absents, `${ANCIENS.absents} (essai)`, null]) {
    const l = absents({ fournisseur: f });
    assert.equal(dit(l), l, String(f));
  }
  // (e) gel et déroulé : jamais de raison (même « actif » sans raison, même sans la clé) ; direct : le même objet.
  assert.deepEqual(dit(releve('gel', 'Pronostics du moteur gelés', ANCIENS.gel, ['engine_picks'])), releve('gel', 'Pronostics du moteur gelés', NEUFS.gel, ['engine_picks']));
  for (const [cle, f] of [['gel', 'gel'], ['deroule', 'deroule']]) {
    const sans = { cle, etat: 'actif', fournisseur: ANCIENS[f] };
    const vu = dit(sans);
    assert.deepEqual(vu, { cle, etat: 'actif', fournisseur: NEUFS[f] }, cle);
    assert.ok(!('raison' in vu), `${cle} : aucune raison ajoutée`);
  }
  for (const f of [DIRECT_365, DIRECT_FOTMOB, ANCIENS.absents]) {
    const direct = { cle: 'direct', nom: 'Matchs en direct', etat: 'actif', raison: null, fournisseur: f };
    assert.equal(dit(direct), direct, `direct : ${f}`);
  }
  // (f) les relevés déjà gardés (« actif » comme au serveur, et leur gabarit montre une raison) : aucune raison ajoutée.
  const deja = U.fournisseursDits(gele(dejaGardes(ANCIENS.deroule)));
  assert.deepEqual(deja, dejaGardes(NEUFS.deroule));
  assert.deepEqual(deja.map((l) => [l.cle, l.etat, l.raison]), [['cotes-gratuites-direct', 'actif', null], ['deroule', 'actif', null]]);
  // Dans toute la carte : la raison une fois, sur la ligne des absents.
  const tout = U.fournisseursDits(gele([...enregistreurs({ absents: ANCIENS.absents, gel: ANCIENS.gel, direct: ANCIENS.absents }), ...dejaGardes(ANCIENS.deroule)]));
  assert.deepEqual(tout.filter((l) => l.raison === RAISON).map((l) => l.cle), ['absents']);
});

// ============================================================ b) ce qui ne change pas

test("b) les textes « à garder » de L3-1 ne changent pas (même au milieu d'un résumé récrit) ; les autres noms d'étape non plus ; la clé « direct » des enregistreurs n'est jamais touchée", () => {
  const ferme = /const RAISON_FOTMOB_FERME = '([^']+)';/.exec(lire(AUTO))[1];
  const ouvert = /export const RAISON_FOTMOB_OUVERT = '([^']+)';/.exec(lire(E365))[1];
  const gardes = [
    `Table du jour J : ${pluriel(1204, 'ligne écrite', 'lignes écrites')}, ${pluriel(2, 'rencontre sans identifiant FotMob', 'rencontres sans identifiant FotMob')} (pas de ligne).`,
    `Table du jour J : ${pluriel(12, 'ligne écrite', 'lignes écrites')}, ${pluriel(1, 'rencontre sans identifiant FotMob', 'rencontres sans identifiant FotMob')} (pas de ligne).`,
    contexte(null, SANS_FICHE),
    `Calendrier de saison : ${pluriel(1400, 'journée lue', 'journées lues')} ; ${pluriel(3, 'journée', 'journées')} FotMob en échec sur ${nombre(1400)}.`,
    ferme,
    ouvert,
    `Cartons et corners : ${pluriel(1204, 'rencontre au cache', 'rencontres au cache')} (${nombre(12)} relues), ${nombre(1180)} aux cartons relevés (dont ${nombre(1022)} au déroulé seul : jaunes publiés à 0 par FotMob), ${pluriel(412, 'équipe', 'équipes')}.`,
    COTES_PASSEES,
    // déjà dits : rien ne bouge
    historique(NEUFS.t1),
    reperes(SAISONS.neuf),
    contexte(NEUFS.t3, SANS_FICHE)
  ];
  for (const t of gardes) assert.equal(U.resumeDit(t), t, t);
  const etapes = gardes.map((summary, i) => ({ key: `e${i}`, label: `Étape ${i}`, status: i % 2 ? 'ok' : 'skipped', summary, durationMs: i }));
  const rep = { steps: etapes.map(({ key, label }) => ({ key, label })), lastPass: { id: 'p', steps: etapes }, history: [{ id: 'q', steps: etapes }], running: { stepLabel: 'Repères de chaque championnat', stepIndex: 3, steps: 41 } };
  assert.deepEqual(U.actualisationDite(gele(structuredClone(rep))), rep);
  // Au milieu d'un résumé récrit : la partie « sans fiche » (identifiant FotMob) reste, mot pour mot.
  const mele = U.resumeDit(contexte(ANCIENS.t3, SANS_FICHE));
  assert.equal(mele, contexte(NEUFS.t3, SANS_FICHE));
  assert.equal(fois(mele, 'club non reconnu par son identifiant FotMob (Alpha FC, Beta United)'), 1);
  // Les noms : seul celui du contexte, exactement celui d'aujourd'hui.
  for (const nom of ['Cotes passées (football-data.co.uk)', 'Historique football-data (depuis 2000)', 'Repères de chaque championnat', `${ANCIENS.t4} (essai)`, ANCIENS.t4.toLowerCase(), NEUFS.t4, '', null]) assert.equal(U.nomDEtapeDit(nom), nom);
  // Un morceau voisin (sans « ; » ou sans « des ») : pas la phrase d'aujourd'hui, tel quel.
  for (const t of ['avant-match FotMob, arbitres', 'avant-match FotMob des 3 matchs', '(12 FotMob, 3 football-data)', '(12 FotMob, 3 football-data) ;', 'rattachés à FotMob avec le même score']) assert.equal(U.resumeDit(t), t);
  // La clé « direct » : jamais touchée, quel que soit son texte (même un ancien texte d'une autre clé) ; ni les autres clés.
  for (const f of [DIRECT_365, DIRECT_FOTMOB, ANCIENS.absents, ANCIENS.gel, ANCIENS.deroule, 'fournisseur fabriqué', null]) {
    const l = { cle: 'direct', nom: 'Matchs en direct', fournisseur: f, detail: { source: '365Scores' } };
    const [vu] = U.fournisseursDits([l]);
    assert.equal(vu, l, `direct : ${f}`);
  }
  for (const cle of ['cotes-payantes', 'cotes-gratuites-direct', 'autre', undefined]) {
    const l = { cle, fournisseur: ANCIENS.absents };
    assert.equal(U.fournisseursDits([l])[0], l, String(cle));
  }
  // Un texte changé au serveur (un mot de plus) : plus celui d'aujourd'hui, montré tel quel.
  for (const cle of ['absents', 'gel', 'deroule']) {
    const l = { cle, fournisseur: `${ANCIENS[cle]} (essai)` };
    assert.equal(U.fournisseursDits([l])[0], l, cle);
  }
  // La santé des sources : seule la ligne football-data ; une autre ligne qui dirait la même phrase reste telle quelle.
  for (const cle of ['fotmob', '365scores', 'espn', 'odds-api', 'claude']) {
    const l = { cle, resume: historique(ANCIENS.t1), raison: ANCIENS.t3, details: [ecartsDit(FIN_ANCIENNE)] };
    assert.equal(U.sourcesDites([l])[0], l, cle);
  }
});

// ============================================================ c) le témoin

test("c) témoin : un texte qui dit « avant-match FotMob » (le résumé et le nom de l'étape, partout dans la réponse) ressort sans « avant-match FotMob » ; le seul « FotMob » qui reste est celui des arbitres du nom neuf (jusqu'au 01/12)", () => {
  const rep = {
    steps: [{ key: 'contexteDuMatch', label: ANCIENS.t4 }],
    lastPass: { id: 'p', steps: [{ key: 'contexteDuMatch', label: ANCIENS.t4, status: 'ok', summary: contexte(ANCIENS.t3) }] },
    history: [{ id: 'q', steps: [{ key: 'contexteDuMatch', label: ANCIENS.t4, status: 'warn', summary: contexte(ANCIENS.t3) }] }],
    running: { stepLabel: ANCIENS.t4, stepIndex: 37, steps: 41 }
  };
  const avant = JSON.stringify(rep);
  assert.equal(fois(avant, 'avant-match FotMob'), 6, 'le témoin dit bien « avant-match FotMob », six fois');
  const apres = JSON.stringify(U.actualisationDite(rep));
  assert.ok(!apres.includes('avant-match FotMob'), apres);
  assert.ok(!apres.split(ARBITRES).join('').includes('FotMob'), apres);
  assert.equal(fois(apres, 'avant-match (plus de source depuis le 01/12, donc plus aucun relevé) des '), 2);
  assert.equal(fois(apres, `avant-match : plus de source depuis le 01/12 ; ${ARBITRES})`), 4);
  assert.equal(fois(apres, 'FotMob'), 4, 'quatre noms, un « FotMob » chacun : celui des arbitres');
  assert.equal(JSON.stringify(rep), avant, "la réponse reçue n'est pas changée");
});

// ============================================================ e) l'idempotence

test('e) idempotence : une seconde récriture ne change rien, pour chaque règle et chaque texte', () => {
  const une = (f, x) => {
    const a = f(x);
    assert.deepEqual(f(a), a);
    assert.deepEqual(f(f(a)), a);
    return a;
  };
  une(U.actualisationDite, reponse(ANCIENS, SAISONS.ancien));
  une(U.actualisationDite, reponse(NEUFS, SAISONS.neuf));
  for (const t of [historique(ANCIENS.t1), reperes(SAISONS.ancien), reperes(SAISONS.ancien, 12345, 1084), contexte(ANCIENS.t3, SANS_FICHE), contexte(ANCIENS.t3), ecartsDit(FIN_ANCIENNE)]) une(U.resumeDit, t);
  for (const n of [ANCIENS.t4, NEUFS.t4]) une(U.nomDEtapeDit, n);
  une(U.sourcesDites, [ligneFd(FIN_ANCIENNE, { etat: 'a-surveiller', raison: `Historique football-data (depuis 2000) : ${historique(ANCIENS.t1)}`, resume: `À surveiller : ${historique(ANCIENS.t1)}.` })]);
  assert.deepEqual(une(U.fournisseursDits, enregistreurs({ absents: ANCIENS.absents, gel: ANCIENS.gel })), avecLaRaison(enregistreurs({ absents: NEUFS.absents, gel: NEUFS.gel })));
  une(U.fournisseursDits, dejaGardes(ANCIENS.deroule));
  // (g) La raison des absents : posée une fois ; au second passage le fournisseur n'est plus celui d'aujourd'hui, la ligne
  // est rendue telle quelle (le même objet), sa raison aussi.
  const premiere = U.fournisseursDits(gele(enregistreurs({ absents: ANCIENS.absents, gel: ANCIENS.gel })));
  const seconde = U.fournisseursDits(gele(premiere));
  for (const [i, l] of seconde.entries()) assert.equal(l, premiere[i], `ligne ${i} : rendue telle quelle`);
  assert.equal(seconde[0].raison, RAISON);
  assert.equal(fois(JSON.stringify(seconde), RAISON), 1, 'la raison une fois, pas deux');
  // Le texte dit de chaque règle n'est jamais un texte d'aujourd'hui : rien ne peut se récrire deux fois.
  for (const [avant, apres] of [[ANCIENS.t1, NEUFS.t1], [ANCIENS.t3, NEUFS.t3], [ANCIENS.ecarts, NEUFS.ecarts]]) assert.ok(!apres.includes(avant) && !apres.includes('FotMob'));
  for (const k of ['absents', 'gel', 'deroule']) assert.notEqual(NEUFS[k], ANCIENS[k]);
});

// ============================================================ la coupe à 160 caractères

test("la raison de la ligne football-data (résumé coupé à 160 caractères par sourceHealth.js) : la phrase T1 n'y entre jamais entière ; coupée au milieu, elle reste telle quelle et rien n'est cassé", () => {
  const COUPE = 160;
  const NOM = 'Historique football-data (depuis 2000)';
  const raisonDe = (summary) => `${NOM} : ${String(summary).slice(0, COUPE)}`;
  const ligne = (summary) => ({ cle: 'football-data', etat: 'a-surveiller', raison: raisonDe(summary), resume: `À surveiller : ${raisonDe(summary)}.`, details: [] });
  // Le cas de tous les jours (import complet fini) : la phrase commence après la coupe ; la raison n'a rien à récrire.
  const jour = historique(ANCIENS.t1);
  assert.ok(jour.indexOf(ANCIENS.t1) + ANCIENS.t1.length > COUPE && jour.indexOf('rattachés') > COUPE, `« rattachés » à ${jour.indexOf('rattachés')}`);
  assert.deepEqual(U.sourcesDites([ligne(jour)]), [ligne(jour)]);
  // Le plus court possible (tout à zéro, « 1 match », « 0 % ») : la coupe tombe dans la phrase, juste après « FotMob ».
  const teteMin = `${pluriel(0, 'fichier téléchargé', 'fichiers téléchargés')} (${pluriel(0, 'requête', 'requêtes')}), ${pluriel(0, 'repris du relevé des cotes passées', 'repris du relevé des cotes passées')}, ${pluriel(0, 'fichier importé', 'fichiers importés')}`;
  assert.equal(teteMin.length, 89);
  const court = historique(ANCIENS.t1, { tete: teteMin, matchs: 1, pct: '0 %', ecarts: 0 });
  const debut = court.indexOf(ANCIENS.t1);
  assert.deepEqual([debut, debut + ANCIENS.t1.length], [118, 178], 'la phrase va de 118 à 178 : la coupe (160) tombe dedans');
  assert.ok(raisonDe(court).endsWith('rattachés à FotMob '), 'la coupe laisse « rattachés à FotMob » (limite connue : dit au rapport)');
  assert.deepEqual(U.sourcesDites([ligne(court)]), [ligne(court)], 'coupée au milieu : telle quelle');
  // Chaque coupe possible de la phrase : jamais un texte cassé (telle quelle, ou la phrase entière récrite).
  for (let fin = debut; fin <= debut + ANCIENS.t1.length + 5; fin += 1) {
    const coupe = court.slice(0, fin);
    const dit = U.resumeDit(coupe);
    assert.equal(dit, fin >= debut + ANCIENS.t1.length ? coupe.replace(ANCIENS.t1, NEUFS.t1) : coupe, String(fin));
  }
  // L'import complet en cours (le début le plus long) : la phrase est encore plus loin.
  const enCours = historique(ANCIENS.t1, { tete: `Import complet en cours : ${pluriel(0, 'fichier téléchargé', 'fichiers téléchargés')} à cette passe (${pluriel(0, 'requête', 'requêtes')}), ${pluriel(0, 'fichier importé', 'fichiers importés')} ; reste ${pluriel(0, 'fichier', 'fichiers')}, environ ${pluriel(0, 'passe', 'passes')}`, matchs: 1, pct: '0 %', ecarts: 0 });
  assert.ok(enCours.indexOf(ANCIENS.t1) + ANCIENS.t1.length > COUPE);
});

// ============================================================ f) le câblage

test("f) câblage : refreshApi.js, SourceHealthPanel.vue et RecordersStatusPanel.vue importent la règle une fois et l'appellent ; aucune ancienne phrase ni aucun texte neuf n'y est recopié ; la règle est pure et employée là seulement", () => {
  assert.deepEqual([...reglesPures('provenanceActualisation.js')], ['provenanceActualisation.js']);
  assert.doesNotMatch(lire(REGLE), /^import /m, 'aucun import');
  const CABLAGE = [
    [API, 'actualisationDite', ["  overview: () => httpClient.get('/refresh').then(actualisationDite),"]],
    [SHP, 'sourcesDites', ['  return sourcesDites(SOURCES_DE_LA_CARTE_365.map((s) => parCle.get(s.cle) ?? { ...s, etat: null, ']],
    [REC, 'fournisseursDits', ['const lignes = computed(() => fournisseursDits(CLES.map((c) => d.value?.enregistreurs?.find((e) => e.cle === c.cle) ?? { ...c, nonLu: true })));', 'const deja = computed(() => fournisseursDits(d.value?.dejaGardes ?? []));']]
  ];
  const anciens = [...Object.values(ANCIENS), 'rattachés à FotMob', 'avant-match FotMob', 'avec FotMob (contrôle quotidien)', 'magasin FotMob', 'page de chaque match', `FotMob ${TIRET} feuilles de match`];
  const neufs = [...Object.values(NEUFS), RAISON, 'magasin local', 'plus de source depuis le 01/12', 'donc plus aucun relevé', ARBITRES, 'ne lit plus rien', 'La passe tourne encore', `01/12, puis 365Scores ${TIRET}`];
  for (const [fichier, fonction, appels] of CABLAGE) {
    const texte = lire(fichier);
    assert.equal(fois(texte, "from '@/utils/provenanceActualisation.js';"), 1, `${fichier} : un import`);
    assert.equal(fois(texte, `import { ${fonction} } from '@/utils/provenanceActualisation.js';`), 1, `${fichier} : ${fonction}`);
    assert.equal(fois(texte, fonction), appels.length + 1, `${fichier} : ${fonction} importée, puis appelée ${appels.length} fois`);
    for (const a of appels) assert.equal(fois(texte, a), 1, `${fichier} : ${a}`);
    for (const a of anciens) assert.ok(!texte.includes(a), `${fichier} : ancienne phrase recopiée : ${a}`);
    assert.doesNotMatch(texte, /\d FotMob, |\} FotMob, /, `${fichier} : la parenthèse des repères recopiée`);
    for (const n of neufs) assert.ok(!texte.includes(n), `${fichier} : texte neuf hors de la règle : ${n}`);
  }
  assert.doesNotMatch(lire(API), /overview: \(\) => httpClient\.get\('\/refresh'\),/, 'plus de lecture sans la règle');
  // Employée par ces trois fichiers seulement (dans tout ui/src).
  const src = path.join(UI, 'src');
  const emplois = fs
    .readdirSync(src, { recursive: true })
    .map((f) => String(f).split(path.sep).join('/'))
    .filter((f) => /\.(vue|js)$/.test(f) && f !== 'utils/provenanceActualisation.js' && /provenanceActualisation/.test(fs.readFileSync(path.join(src, f), 'utf8')))
    .sort();
  assert.deepEqual(emplois, ['components/settings/RecordersStatusPanel.vue', 'components/settings/SourceHealthPanel.vue', 'services/refreshApi.js']);
  // Le panneau de l'actualisation et la barre du haut lisent la réponse par overview() (leurs fichiers ne changent pas).
  assert.equal(fois(lire('ui/src/components/layout/AppTopbar.vue'), 'refresh.value = await refreshApi.overview();'), 1);
  assert.equal(fois(lire('ui/src/views/SettingsView.vue'), 'refreshOverview.value = await refreshApi.overview();'), 1);
  assert.match(lire('ui/src/views/SettingsView.vue'), /<RefreshStatusPanel\s[^>]*:overview="refreshOverview"/);
  // Aucun autre fichier de l'interface ne lit GET /api/refresh sans passer par refreshApi.
  const lecteurs = fs
    .readdirSync(src, { recursive: true })
    .map((f) => String(f).split(path.sep).join('/'))
    .filter((f) => /\.(vue|js)$/.test(f) && /httpClient\.get\('\/refresh'\)/.test(fs.readFileSync(path.join(src, f), 'utf8')));
  assert.deepEqual(lecteurs, ['services/refreshApi.js']);
});

// ============================================================ g) les octets

test("g) les cinq fichiers du lot : LF seulement, UTF-8 sans BOM ; la règle et cet essai n'écrivent ni l'apostrophe courbe, ni le tiret long, ni les espaces insécables tels quels", () => {
  for (const f of [REGLE, API, SHP, REC, ESSAI]) {
    const octets = fs.readFileSync(path.join(CODE, f));
    assert.ok(!octets.includes(13), `${f} : CR`);
    assert.ok(!(octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf), `${f} : BOM`);
    assert.doesNotThrow(() => new TextDecoder('utf-8', { fatal: true }).decode(octets), `${f} : UTF-8`);
  }
  for (const f of [REGLE, ESSAI]) {
    const texte = lire(f);
    for (const c of [APOS, TIRET, FINE, INSECABLE]) assert.ok(!texte.includes(c), `${f} : le caractère ${c.charCodeAt(0).toString(16)} écrit tel quel`);
  }
  assert.ok(lire(REGLE).includes('String.fromCharCode('));
});

// ============================================================ à l'écran

let r = null;
before(async () => {
  if (optionsDuRendu.skip) return;
  r = await ouvrirLeRendu({ cibles: /components[\\/]settings[\\/](SourceHealthPanel|RecordersStatusPanel)\.vue$/, heure: '2026-12-31T23:40:00.000Z', routes: ['/reglages'] });
});
after(async () => {
  if (r) await r.fermer();
});

test("à l'écran : overview() rend la réponse dite (le panneau et la barre du haut la lisent) ; une erreur du serveur passe telle quelle ; une réponse vide reste vide", optionsDuRendu, async () => {
  const { refreshApi } = await r.charger('/src/services/refreshApi.js');
  const lireLaPasse = async (reponses) => {
    const vu = {};
    const Sonde = {
      async setup() {
        try {
          vu.corps = await refreshApi.overview();
        } catch (e) {
          vu.erreur = e.message;
        }
        return () => null;
      }
    };
    await r.rendre(Sonde, {}, reponses);
    return vu;
  };
  const ok = await lireLaPasse([[/\/api\/refresh$/, { code: 200, corps: reponse(ANCIENS, SAISONS.ancien) }]]);
  assert.deepEqual(ok, { corps: reponse(NEUFS, SAISONS.neuf) });
  for (const p of ok.corps.history) assert.deepEqual(p.steps, etapesDeLaPasse(NEUFS, SAISONS.neuf), `${p.id} : chaque passe de l'historique`);
  assert.ok(JSON.stringify(ok.corps).includes('identifiant FotMob'), 'le texte « à garder » est bien là');
  assert.ok(!JSON.stringify(ok.corps).split('identifiant FotMob').join('').split(ARBITRES).join('').includes('FotMob'), 'seuls « identifiant FotMob » (à garder) et les arbitres du nom neuf restent');
  assert.deepEqual(await lireLaPasse([[/\/api\/refresh$/, { code: 500, corps: { error: 'Erreur interne du serveur.' } }]]), { erreur: 'Erreur interne du serveur.' });
  assert.deepEqual(await lireLaPasse([[/\/api\/refresh$/, { code: 200, corps: null }]]), { corps: null });
  assert.deepEqual(r.interdits, []);
});

test("à l'écran : la carte « Santé des sources » montre le détail dit de la ligne football-data ; les autres lignes telles quelles", optionsDuRendu, async () => {
  const P = (await r.charger('/src/components/settings/SourceHealthPanel.vue')).default;
  const fotmob = { cle: 'fotmob', nom: 'FotMob', etat: 'coupe', resume: 'Fermé aux programmes depuis le 01/12 (décision 75).', details: [ecartsDit(FIN_ANCIENNE)], limite: { texte: 'coupée', valeur: null, max: null }, dernierReleve: { le: null, quoi: '' } };
  const rendu = await r.rendre(P, {}, [[/\/api\/health\/sources$/, { code: 200, corps: { le: '2026-12-31T23:40:00.000Z', bac: false, sources: [fotmob, ligneFd(FIN_ANCIENNE)] } }]]);
  assert.deepEqual(rendu.avertissements, []);
  const lignes = corps(tableaux(rendu.html)[0]).map(texteDe);
  assert.equal(lignes.length, 8);
  const fd = lignes.find((l) => l.startsWith('football-data.co.uk'));
  assert.ok(fd.includes(texteDe(ecartsDit(FIN_NEUVE))), fd);
  assert.ok(!fd.includes('FotMob'), fd);
  assert.ok(lignes[0].startsWith('FotMob') && lignes[0].includes(texteDe(ecartsDit(FIN_ANCIENNE))), 'la ligne FotMob, telle que le serveur la dit');
  assert.deepEqual(r.interdits, []);
});

test("à l'écran : la carte des enregistreurs montre les trois fournisseurs dits ; la ligne du direct telle que le serveur la dit, même avec un ancien texte (témoin) ; la raison des absents une fois, sous leur puce « actif », nulle part ailleurs", optionsDuRendu, async () => {
  const P = (await r.charger('/src/components/settings/RecordersStatusPanel.vue')).default;
  const corpsRec = (direct) => ({
    enregistreurs: enregistreurs({ absents: ANCIENS.absents, gel: ANCIENS.gel, direct }),
    totaux: { actifs: 4, nombre: 4, aujourdhui: 0, hier: 0, enAttente: 0, moyenneHier: 0, moyenneAujourdhui: 0 },
    jour: '2027-01-01',
    veille: '2026-12-31',
    dejaGardes: dejaGardes(ANCIENS.deroule),
    problemes: [],
    demarresA: '2026-12-31T13:32:00.000Z',
    base: 'base fabriquée (essai)',
    file: { attenteDepuis: null },
    coupure: null,
    listeDuJour: null,
    generatedAt: '2026-12-31T23:40:00.000Z'
  });
  for (const direct of [DIRECT_365, ANCIENS.absents]) {
    const rendu = await r.rendre(P, {}, [[/\/recorders$/, { code: 200, corps: corpsRec(direct) }]]);
    assert.deepEqual(rendu.avertissements, []);
    const [releves, deja] = tableaux(rendu.html).map((t) => corps(t).map(texteDe));
    assert.equal(releves.length, 4);
    assert.ok(releves[0].startsWith('Absents du jour') && releves[0].includes(`${texteDe(NEUFS.absents)} → team_news`), releves[0]);
    assert.ok(releves[1].startsWith('Matchs en direct') && releves[1].includes(`${texteDe(direct)} → live_snapshots`), releves[1]);
    assert.ok(releves[2].includes(`${texteDe(PAYANTES)} → odds_archive`), releves[2]);
    assert.ok(releves[3].startsWith('Pronostics du moteur gelés') && releves[3].includes(`${texteDe(NEUFS.gel)} → engine_picks`), releves[3]);
    assert.ok(deja[0].includes(`${texteDe(GRATUITES)} → odds_quotes`), deja[0]);
    assert.ok(deja[1].startsWith('Déroulé des matchs') && deja[1].includes(`${texteDe(NEUFS.deroule)} → match_events`), deja[1]);
    const tout = [...releves, ...deja].join(' | ');
    assert.ok(!tout.includes(texteDe(ANCIENS.gel)) && !tout.includes(texteDe(ANCIENS.deroule)), tout);
    assert.equal(fois(tout, texteDe(ANCIENS.absents)), direct === ANCIENS.absents ? 1 : 0, 'un ancien texte ne reste que sur la ligne du direct (témoin)');
    // 2e tour (h) : la raison, mot pour mot, une fois, sous la puce « actif » des absents (la puce et le compte du serveur
    // ne changent pas) ; nulle part ailleurs (ni les autres relevés, ni les relevés déjà gardés, ni le reste de la carte).
    const [trReleves, trDeja] = tableaux(rendu.html).map(corps);
    const etatDe = (tr) => texteDe(`<td${tr.split(/<td\b/).at(-1)}`);
    assert.equal(etatDe(trReleves[0]), `actif ${texteDe(RAISON)}`, 'la cellule « État » des absents : la puce, puis la raison');
    const cellule = `<td${trReleves[0].split(/<td\b/).at(-1)}`;
    assert.match(cellule, new RegExp(`<span class="(?:is-accent cm-chip|cm-chip is-accent)"[^>]*>[\\s\\S]*</span>\\s*<small class="rec__petit rec__petit--bloc"[^>]*>${RAISON}</small>`), `la raison sous la puce verte des absents : ${cellule}`);
    for (const tr of [...trReleves.slice(1), ...trDeja]) assert.equal(etatDe(tr), 'actif', texteDe(tr));
    assert.equal(fois(texteDe(rendu.html), texteDe(RAISON)), 1, 'la raison une fois dans toute la carte');
    assert.equal(fois(rendu.html, 'ne lit plus rien'), 1);
    assert.ok(texteDe(rendu.html).includes('Relevés actifs 4 / 4'), 'le compte « Relevés actifs » du serveur ne change pas');
  }
  assert.deepEqual(r.interdits, []);
});
