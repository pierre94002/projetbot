/**
 * LES CONSTATS DÉJÀ EXPLIQUÉS du contrôle quotidien (lot CQ-3 ; oui de Pierre le 31/12/2026 à 22 h 52 : « Oui, ajoute un
 * marqueur. »). Une donnée écrite à la main, dans le CODE, jamais dans data/runtime.
 *
 * Un constat expliqué n'est jamais effacé : le contrôle le met à part, avec sa raison et sa preuve, et ne le compte plus en
 * orange ni en rouge (dailyChecks.js, separerLesExpliques). Le badge « à vérifier » ne change pas. Si le constat change (sa
 * garde ne tient plus), il revient parmi les constats à regarder, et la carte le dit.
 *
 * Quatre sortes d'explications seulement (SORTES_EXPLIQUEES). Un écart aux repères n'entre qu'après une mesure (`mesure`).
 *
 * Une entrée :
 *   cle      l'identifiant EXACT du constat, copié de GET /api/health/checks (controles[].constats[].id) ;
 *   controle la clé de son contrôle (le début de `cle`, avant le premier « : ») ;
 *   sorte    une clé de SORTES_EXPLIQUEES ;
 *   raison   ce qui explique le constat, en phrases simples, finies par un point ;
 *   preuve   où on l'a vu : fichier, identifiant, date du relevé ; finie par un point ;
 *   le       le jour de l'explication (AAAA-MM-JJ) : l'entrée vaut à partir de ce jour ;
 *   jusquAu  le jour où elle cesse de valoir (AAAA-MM-JJ, exclu) : ensuite le constat revient, pour être revu ;
 *   garde    ce que le constat doit encore dire : { score: 'x-y' } et/ou { texteContient: '…' ou ['…', '…'] } ;
 *   mesure   pour « ecart-aux-reperes-mesure » seulement, obligatoire : { requete, le, resultat }.
 *
 * Ajouter une entrée plus tard ne touche que ce fichier (jamais dailyChecks.js) ; c'est quand même un changement de
 * code : piste, essais, arrêt. Les identifiants des trois premières entrées ont été relevés le 01/01/2027 vers 6 h 12
 * sur une copie de la sauvegarde de la nuit (0 h 25), jamais sur la vraie base.
 *
 * Une entrée de classement-officiel ne nomme pas le match : vigueur courte, à revérifier à chaque renouvellement. (Relecture
 * du 01/01/2027 : les deux entrées de la Serbie valent jusqu'au 01/02/2027, avant la reprise du championnat ; ne les
 * renouveler qu'après avoir revérifié que c'est toujours le match arrêté du 10/12/2026 qui manque.)
 */
export const SORTES_EXPLIQUEES = Object.freeze({
  'match-arrete': 'Match arrêté',
  'tapis-vert': 'Résultat donné sur tapis vert',
  'score-confirme-espn': 'Vrai score, confirmé par ESPN',
  'ecart-aux-reperes-mesure': 'Écart réel aux repères du championnat (mesuré)'
});

export const CONSTATS_EXPLIQUES = Object.freeze([
  // Serbie : le match arrêté du 10/12/2026 manque au magasin de chacun des deux clubs (une entrée par club).
  Object.freeze({
    cle: 'classement-officiel:manquant:classement-matchs:Super Liga - Serbia|2026|fotmob-1675',
    controle: 'classement-officiel',
    sorte: 'match-arrete',
    raison: 'FK Radnički 1923 – Partizan Belgrade du 10/12/2026 a été arrêté (« Abandoned » chez 365Scores) : le match n’est pas au magasin, mais le classement officiel le compte déjà.',
    preuve: 'resultats-365.json, gameId 4737544, statut « Abandoned » ; vu sur la copie de la sauvegarde du 31/12/2026 à 1 h 40.',
    le: '2026-12-31',
    jusquAu: '2027-02-01',
    garde: Object.freeze({ texteContient: '1 rencontre manquante au moins' })
  }),
  Object.freeze({
    cle: 'classement-officiel:manquant:classement-matchs:Super Liga - Serbia|2026|fotmob-7998',
    controle: 'classement-officiel',
    sorte: 'match-arrete',
    raison: 'FK Radnički 1923 – Partizan Belgrade du 10/12/2026 a été arrêté (« Abandoned » chez 365Scores) : le match n’est pas au magasin, mais le classement officiel le compte déjà.',
    preuve: 'resultats-365.json, gameId 4737544, statut « Abandoned » ; vu sur la copie de la sauvegarde du 31/12/2026 à 1 h 40.',
    le: '2026-12-31',
    jusquAu: '2027-02-01',
    garde: Object.freeze({ texteContient: '1 rencontre manquante au moins' })
  }),
  // Atlético Madrid 5-6 Real Betis : un vrai score, confirmé par ESPN. Le match sort de la fenêtre des 30 jours le 06/01/2027.
  Object.freeze({
    cle: 'match-aberrant:2026-12-06-atletico-madrid-real-betis|buts',
    controle: 'match-aberrant',
    sorte: 'score-confirme-espn',
    raison: 'Atlético Madrid 5-6 Real Betis du 06/12/2026 : le score est vrai, ESPN le confirme. Un vrai match fou, rien à corriger.',
    preuve: 'Rangée du magasin : controle « espn » (score contrôlé par ESPN), source_ref 365:4750769 ; lue sur la copie de la sauvegarde du 01/01/2027 à 0 h 25 (requête q9-atletico.sql).',
    le: '2026-12-31',
    jusquAu: '2027-01-06',
    garde: Object.freeze({ score: '5-6', texteContient: '11 buts' })
  })
]);
