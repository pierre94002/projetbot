/**
 * Lot L1 des libellés (30/12/2026) : l'interface dit la VRAIE source des données.
 *   node --test test/libellesSources.test.mjs        (depuis server/)
 *
 * FotMob est fermé aux programmes depuis le 01/12/2026 ; depuis le 02/12, le calendrier et les résultats viennent de
 * 365Scores (contrôlés par ESPN), les statistiques d'équipe depuis le 07/12 et les joueurs depuis le 28/12. Les onze
 * endroits du lot L1 : chaque texte neuf est épinglé tel quel, et chaque ancienne phrase fausse a disparu de son
 * fichier. Les données coupées depuis le 01/12 (compositions annoncées, stade, affluence, météo, arbitre) ne se disent
 * jamais « 365Scores ». La règle pure ui/src/utils/sourceDite.js est essayée sur un match d'avant le 02/12, un match
 * 365Scores et un match sans date. Lecture seule : aucun fichier écrit, aucun réseau, aucune base.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { UI, imp, reglesPures } from './aides/rendu.mjs';

const CODE = path.resolve(UI, '..');
const lire = (relatif) => fs.readFileSync(path.join(CODE, relatif), 'utf8');

/** Par fichier : les textes neufs (exacts) et les anciennes phrases fausses (qui ne doivent plus y être). */
const ENDROITS = [
  {
    fichier: 'ui/src/components/layout/AppSidebar.vue',
    neufs: ["<span class=\"sidebar__footer-text\">Données 365Scores (FotMob jusqu'au 01/12) · cotes The Odds API et gratuites</span>"],
    anciens: ['Données FotMob']
  },
  {
    fichier: 'ui/src/stores/sourcesStore.js',
    neufs: ["'odds-api': '365Scores + cotes The Odds API',"],
    anciens: ['FotMob + cotes The Odds API']
  },
  {
    fichier: 'ui/src/components/matches/DataOriginMenu.vue',
    neufs: [
      "      nom: 'Calendrier et résultats',\n      fournisseur: \"365Scores, résultats contrôlés par ESPN (FotMob jusqu'au 01/12)\",",
      "      nom: 'Formes, statistiques, classements, compositions',\n      fournisseur: \"FotMob jusqu'au 01/12, puis 365Scores\","
    ],
    anciens: ["fournisseur: 'FotMob'"]
  },
  {
    fichier: 'server/src/api/controllers/sources.controller.js',
    neufs: [
      "    calendar: { provider: \"365Scores, résultats contrôlés par ESPN (FotMob jusqu'au 01/12)\", ...fichier(CALENDAR_FILE_PATH) },",
      "    store: { provider: \"FotMob jusqu'au 01/12, puis 365Scores\", file: base },"
    ],
    anciens: ["provider: 'FotMob'"]
  },
  {
    fichier: 'ui/src/components/matches/MatchesToolbar.vue',
    neufs: ["Lu dans le magasin local (FotMob jusqu'au 01/12, puis 365Scores) — aucun appel facturé.</span>"],
    anciens: ['magasin local (FotMob)']
  },
  {
    fichier: 'ui/src/views/SettingsView.vue',
    neufs: [
      "subtitle=\"FotMob (coupée depuis le 01/12), 365Scores, ESPN, football-data, The Odds API, API-Football, Claude et les cotes gratuites : état, dernier relevé et limite de chacune, lus dans ce qu'elles ont répondu — jamais un appel de plus\"",
      'subtitle="Les fichiers gratuits de football-data.co.uk depuis 2000 : saisons et matchs par championnat, clubs reconnus par leur identifiant FotMob, rattachement aux rencontres du magasin local, cotes gardées, fichiers en échec et taille ajoutée à la base"'
    ],
    anciens: ['subtitle="FotMob, football-data', 'rattachement à FotMob']
  },
  {
    fichier: 'ui/src/components/settings/SourceHealthPanel.vue',
    neufs: [
      'texte="FotMob : coupée depuis le 01/12, lue dans l’interrupteur du serveur et la date de bascule, sans requête. 365Scores : chaque réponse que les étapes 365Scores reçoivent, notée par le client. ESPN : chaque lecture du contrôle des résultats. The Odds API : les crédits renvoyés au dernier relevé que vous avez lancé.',
      "        FotMob a fermé l'accès aux programmes le 01/12 : depuis le 02/12, le calendrier et les résultats viennent de 365Scores, et ESPN contrôle les résultats. Si 365Scores ne répond plus, rien n'est écrit à sa place : les résultats attendent, et les pronostics passent « à vérifier ». Rien ne bascule vers une autre source sans votre accord ;\n        aucune source payante n'est appelée pour lire ses crédits ou son compteur."
    ],
    anciens: ['Si FotMob coupait', 'plan-secours-fotmob', 'plan de secours', 'FotMob : chaque réponse que l’actualisation reçoit déjà']
  },
  {
    fichier: 'ui/src/views/TeamStatsView.vue',
    neufs: [
      "<span class=\"cm-chip is-accent\" title=\"Lu dans le magasin local, alimenté par FotMob jusqu'au 01/12, puis par 365Scores : aucun appel facturé\"><AppIcon name=\"database\" :size=\"11\" />FotMob puis 365Scores</span>",
      "        eyebrow=\"Source : FotMob jusqu'au 01/12, puis 365Scores\"\n",
      "subtitle=\"Chaque champ est la moyenne, pour chaque équipe du classement, de ses matchs de ce championnat, lus dans le magasin local que l'actualisation automatique remplit (FotMob jusqu'au 01/12, puis 365Scores) — aucun appel facturé.\"",
      '<LoadingSpinner v-else-if="fullStatsLoading" label="Lecture des statistiques du magasin local…" />',
      "description=\"Le magasin local n'a encore aucune feuille de match avec statistiques de ce championnat sur cette période : choisissez une autre période, ou lancez une actualisation dans Réglages.\"",
      'eyebrow="Source : magasin local et football-data.co.uk"',
      "subtitle=\"Ce qu'est un match « normal » dans ce championnat, saison par saison : le magasin local depuis 2023 (FotMob jusqu'au 01/12/2026, puis 365Scores), football-data.co.uk avant. Calculés chaque nuit ; mesurés seulement, le moteur ne s'en sert pas encore.\""
    ],
    anciens: ['alimenté par FotMob :', '/>FotMob</span>', 'eyebrow="Source : FotMob"', 'remplit depuis FotMob — aucun appel facturé', 'statistiques FotMob', "FotMob n'a encore relevé", 'FotMob et football-data.co.uk', 'FotMob depuis 2023']
  },
  {
    fichier: 'ui/src/components/matches/MatchStatsPanel.vue',
    neufs: ['Stats lues chez API-Football (plan gratuit). Un "—" signifie que la source ne publie pas ce chiffre pour ce match (jamais estimé).'],
    anciens: ['Stats importées depuis FotMob']
  },
  {
    fichier: 'ui/src/components/analysis/OddsProfilePanel.vue',
    neufs: ["Cotes passées : {{ profile.source }}. Résultats : FotMob jusqu'au 01/12, puis 365Scores avec contrôle ESPN. Cotes du jour :"],
    anciens: ['Résultats : FotMob.']
  },
  {
    fichier: 'ui/src/views/MatchDetailView.vue',
    neufs: [
      "import { sousTitreRencontre, sousTitreJoueurs } from '@/utils/sourceDite.js';\n",
      '<AppCard v-if="entry.meta" title="Rencontre" :subtitle="sousTitreRencontre(entry)" icon="mapPin">',
      '<AppCard v-else-if="tab === \'players\'" title="Stats joueurs" :subtitle="sousTitreJoueurs(entry)" icon="activity">'
    ],
    anciens: ['publiés par FotMob', 'comme chez FotMob']
  },
  {
    fichier: 'ui/src/views/TeamView.vue',
    neufs: [
      '            Relire le dernier onze joué\n',
      'title="Composition annoncée : plus de source depuis le 01/12"',
      "description=\"Les compositions annoncées n'ont plus de source depuis le 01/12, et le magasin local n'a encore aucun dernier onze joué pour ces équipes.\"",
      "description=\"Les compositions annoncées n'ont plus de source depuis le 01/12 : seul le dernier onze joué de chaque équipe peut s'afficher, et le magasin local n'en a pas encore.\"",
      // 3e relecture du 30/12 (constat L3) : le titre au-dessus de cette description ne laisse plus attendre une publication.
      '          title="Pas de composition annoncée"\n          description="Les compositions annoncées n\'ont plus de source depuis le 01/12 : seul le dernier onze joué',
      "<th title=\"Note moyenne FotMob, sur les matchs jusqu'au 01/12 (la note de 365Scores n'entre pas dans cette moyenne)\">Note</th>"
    ],
    anciens: ['Relire chez FotMob', 'introuvable chez FotMob', 'FotMob ne liste pas encore', 'FotMob publie les compositions', 'title="Note moyenne FotMob"', 'title="Composition pas encore publiée"']
  }
];

for (const { fichier, neufs, anciens } of ENDROITS) {
  test(`${fichier} : les textes neufs, tels quels, et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const t of neufs) assert.equal(texte.split(t).length - 1, 1, `texte neuf absent (ou en double) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

/**
 * Lot L2a des libellés (30/12/2026) : la page d'un match à venir (ses compositions, ses absents), l'instantané des
 * compositions, les raisons des états d'une composition, l'heure « à confirmer » et la provenance du conseil de relevé.
 * Les compositions annoncées, les blessures et suspensions, le stade et l'arbitre n'ont plus de source depuis le 01/12 :
 * jamais « 365Scores » pour eux. `fois` : la page du match a DEUX blocs des compositions (le Résumé et l'onglet
 * « Compositions »), qui disent la même chose — chaque texte neuf y est deux fois.
 */
const ENDROITS_L2A = [
  {
    fichier: 'ui/src/views/UpcomingMatchView.vue',
    fois: 2,
    neufs: [
      "subtitle=\"Le dernier onze joué de chaque équipe : les compositions annoncées n'ont plus de source depuis le 01/12.\" icon=\"users\">",
      'Relire le dernier onze joué\n',
      "<p class=\"cm-note__text\">Les compositions annoncées n'ont plus de source depuis le 01/12 : voici le dernier onze joué de chaque équipe.</p>",
      'title="Composition annoncée : plus de source depuis le 01/12"',
      "description=\"Les compositions annoncées, le stade et l'arbitre du match n'ont plus de source depuis le 01/12, et le magasin local n'a encore aucun dernier onze joué pour ces équipes.\"",
      'title="Pas de composition annoncée"',
      "description=\"Les compositions annoncées n'ont plus de source depuis le 01/12 : seul le dernier onze joué de chaque équipe peut s'afficher, et le magasin local n'en a pas encore.\""
    ],
    anciens: ['publié par FotMob ; à défaut', 'Relire chez FotMob', "FotMob n'a pas encore publié le onze", 'relu toutes les 5 minutes', 'introuvable chez FotMob', 'FotMob ne liste pas encore', 'FotMob publie les compositions', 'title="Composition pas encore publiée"']
  },
  {
    fichier: 'ui/src/components/analysis/AiLineupSnapshot.vue',
    fois: 1,
    neufs: ["        Les compositions annoncées n'ont plus de source depuis le 01/12 : elle ne sera pas remplacée par la composition d'avant-match.\n"],
    anciens: ['dès que FotMob la publie', "Elle sera remplacée par la composition d'avant-match"]
  },
  {
    fichier: 'ui/src/utils/langageParis.js',
    fois: 1,
    neufs: [
      "raison: \"Aucune composition annoncée n'a été lue pour ce match (elles n'ont plus de source depuis le 01/12) : voici la dernière composition alignée par chaque équipe, gardée dans le magasin local.\"",
      "raison: \"Aucune composition connue pour ce match : les compositions annoncées n'ont plus de source depuis le 01/12, et le magasin local ne garde aucun dernier onze joué de ces équipes.\"",
      "heure du coup d'envoi à confirmer : ce match n'est connu que par un calendrier qui donne le jour sans l'heure.`;"
    ],
    anciens: ["FotMob n'a rien publié pour ce match", '(magasin FotMob)', "Elle sera remplacée par celle d'avant-match", 'ni publiée par FotMob', 'calendrier FotMob, qui donne']
  },
  {
    fichier: 'ui/src/components/analysis/TeamNewsCard.vue',
    fois: 1,
    neufs: [
      "subtitle=\"Blessures et suspensions : plus de source depuis le 01/12 ; la note pour l'IA s'écrit toujours.\"",
      'title="Aucune blessure ni suspension connue"',
      "description=\"Elles n'ont plus de source depuis le 01/12 : ce n'est jamais la preuve qu'il n'y en a pas.\""
    ],
    anciens: ["d'après FotMob, gratuit", 'Rien signalé par FotMob', "seulement que rien n'est publié"]
  },
  {
    fichier: 'ui/src/components/settings/PaidOddsAdvicePanel.vue',
    fois: 1,
    neufs: ["heure de vos cotes lue dans les archives (relevés The Odds API), heure d'annonce des compositions calculée, une heure avant le coup d'envoi (les compositions elles-mêmes n'ont plus de source depuis le 01/12 : la boucle des compositions ne lit plus rien), crédits du bilan"],
    anciens: ['compositions lues chez FotMob par la boucle des compositions', 'compositions annoncées : plus de source depuis le 01/12 (la boucle']
  }
];

for (const { fichier, fois, neufs, anciens } of ENDROITS_L2A) {
  test(`${fichier} (lot L2a) : les textes neufs, tels quels (${fois} fois), et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const t of neufs) assert.equal(texte.split(t).length - 1, fois, `texte neuf absent (ou pas ${fois} fois) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

/**
 * Lot L2b1 (31/12/2026) : les cartes « Contexte du match », « Débuts de saison », « Cartons attendus », « Coupe » et
 * « Joueurs » de la page d'un match à venir, l'encadré « Enjeu », et deux restes du lot L2a (la dernière composition
 * alignée, l'état « absente » d'une composition). Chaque texte neuf est épinglé tel quel, avec le nombre de fois où il
 * paraît dans son fichier ; chaque ancienne phrase fausse a disparu de son fichier.
 */
const ENDROITS_L2B1 = [
  {
    fichier: 'ui/src/utils/contexteDuMatch.js',
    neufs: [
      ["magasin: 'magasin local (feuilles des matchs déjà joués)',", 1],
      ["calendrier: 'calendrier de saison (FotMob jusqu’au 01/12, puis 365Scores)',", 1],
      ["enjeu: 'Simulation CôteMaster, classement 365Scores depuis le 14/12 (FotMob avant)'", 1],
      ["`du ${jjmmaaaa(contexte.archiveDepuis)}` : 'de la mise en service de l’étape 32'", 1],
      ['Les prévisions ont été gardées ${depuis} au 01/12/2026 : depuis, elles n’ont plus de source.`', 1],
      ["'Pelouse inconnue : match hors du stade habituel, et la pelouse du jour n’a plus de source depuis le 01/12.'", 1],
      ["'Pelouse inconnue : la table des stades ne la donne pas, et la pelouse du jour n’a plus de source depuis le 01/12.'", 1],
      ["'Météo : plus de source depuis le 01/12.'", 3],
      ["'Arbitre : plus de source depuis le 01/12.'", 3],
      ["source: 'Fiche : magasin local',", 1]
    ],
    anciens: ["'magasin FotMob", "'calendrier de saison (FotMob)'", 'classement FotMob', 'Les prévisions sont gardées', 'dans un an environ', 'la page FotMob ne la donne pas', 'ni la page FotMob ni la table des stades', 'lecture de la page FotMob…', 'la page FotMob du match n’a pas pu être lue', 'FotMob ne liste pas encore ce match', 'pas encore désigné chez FotMob', 'Fiche : magasin FotMob']
  },
  {
    fichier: 'ui/src/components/analysis/MatchContextCard.vue',
    neufs: [['depuis le magasin local, le calendrier de saison et la table des stades ; la météo, la pelouse du match et l’arbitre venaient de la page FotMob du match : plus de source depuis le 01/12.', 1]],
    anciens: ['depuis le magasin FotMob', 'viennent de la page FotMob du match']
  },
  {
    fichier: 'ui/src/utils/debutsDeSaison.js',
    neufs: [["magasin: 'magasin local (feuilles des matchs déjà joués)',", 1]],
    anciens: ["'magasin FotMob"]
  },
  {
    fichier: 'ui/src/utils/cartonsABlanc.js',
    neufs: [
      ["magasin: 'magasin local (déroulés des matchs déjà joués)',", 1],
      ["enjeu: 'Simulation CôteMaster, classement 365Scores depuis le 14/12 (FotMob avant)'", 1],
      ['moins de 30 matchs aux cartons relevés dans les 365 derniers jours — pas de cartons attendus.`', 1],
      ["'Arbitre : plus de source depuis le 01/12, cartons attendus sans lui.'", 3],
      ["sousTitre: 'Calculés depuis le magasin local : ", 1],
      ["preuve: 'Preuve sur vos matchs : reportée (étape 33, partie C2) ; l’arbitre désigné de chaque match a été gardé avant le coup d’envoi jusqu’au 01/12/2026 : depuis, il n’a plus de source.'", 1]
    ],
    anciens: ["'magasin FotMob", 'classement FotMob', '(FotMob n’y publie pas le déroulé complet)', 'Lecture de la page FotMob du match…', 'Page FotMob du match illisible', 'pas encore désigné chez FotMob', 'Calculés depuis le magasin FotMob', 'est déjà gardé avant le coup d’envoi']
  },
  {
    fichier: 'ui/src/components/analysis/CartonsABlancCard.vue',
    neufs: [['Calculés chaque nuit depuis le magasin local : les cartons que chaque équipe prend et fait prendre', 1]],
    anciens: ['depuis le magasin FotMob']
  },
  {
    fichier: 'ui/src/utils/coupeDuMatch.js',
    neufs: [
      ["'Calculé par CôteMaster d’après le magasin local et le 1N2 de cette page.", 1],
      ["source: 'magasin local (feuilles des matchs déjà joués)'", 1],
      ["'Tour : inconnu, plus de source depuis le 01/12.'", 1],
      ["source: 'calendrier de saison (FotMob jusqu’au 01/12, puis 365Scores)'", 1],
      ["'Tour inconnu (plus de source depuis le 01/12) : chance de qualification non montrée.'", 1],
      ["source: 'magasin local (stades des 365 derniers jours, relevés chez FotMob jusqu’au 01/12)'", 1],
      ["'Lieu : inconnu, le stade du jour n’a plus de source depuis le 01/12.'", 1]
    ],
    anciens: ['magasin FotMob', "'calendrier de saison (FotMob)'", 'pas encore publié par FotMob', 'FotMob ne l’a pas publié', 'Lieu pas encore publié']
  },
  {
    fichier: 'ui/src/components/analysis/CoupeDuMatchCard.vue',
    neufs: [['Calculé chaque nuit depuis le magasin local (tours, matchs aller', 1]],
    anciens: ['depuis le magasin FotMob']
  },
  {
    fichier: 'ui/src/utils/joueursABlanc.js',
    neufs: [
      ["parts: 'magasin local (feuilles des matchs déjà joués)',", 1],
      ['calculées depuis le magasin local. Elles n’entrent', 1],
      ['let texte = `Pas de composition annoncée : chiffres « s’il joue », sur la dernière compo alignée par chaque équipe', 1],
      ['${retires.length ? ` ; les joueurs annoncés absents par FotMob sont retirés (${retires', 1],
      ["` : ' ; les blessures et suspensions annoncées n’ont plus de source depuis le 01/12'}.`;", 1],
      ["titre: 'Aucune composition connue', texte: 'Pas de composition annoncée, ni de dernière compo au magasin : aucun chiffre.'", 1]
    ],
    anciens: ["'magasin FotMob", 'depuis le magasin FotMob', 'Compo pas encore publiée', 'Pas encore de compo']
  },
  {
    fichier: 'ui/src/components/analysis/PlayerPropsBoard.vue',
    neufs: [['Calculés chaque nuit depuis le magasin local : la part de chaque joueur', 1]],
    anciens: ['depuis le magasin FotMob']
  },
  {
    fichier: 'ui/src/components/matches/EnjeuDuMatch.vue',
    neufs: [['source="Simulation CôteMaster, classement 365Scores depuis le 14/12 (FotMob avant)"', 1]],
    anciens: ['classement FotMob']
  },
  {
    fichier: 'ui/src/components/analysis/AiLineupSnapshot.vue',
    neufs: [["Aucune composition annoncée n'a été lue pour ce match : voici la dernière composition alignée", 1]],
    anciens: ['Composition du match pas encore publiée', 'Aucune composition annoncée pour ce match']
  },
  {
    fichier: 'ui/src/utils/langageParis.js',
    neufs: [["libelle: 'Pas de composition annoncée',", 1]],
    anciens: ['Compo non publiée']
  }
];

for (const { fichier, neufs, anciens } of ENDROITS_L2B1) {
  test(`${fichier} (lot L2b1) : les textes neufs, tels quels (chacun le bon nombre de fois), et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const [t, fois] of neufs) assert.equal(texte.split(t).length - 1, fois, `texte neuf absent (ou pas ${fois} fois) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

/**
 * Lot L2b2 (31/12/2026) : les buts attendus (modèle de buts, fiche du pronostic), le déroulé d'un match joué (moments clés et
 * sa route), le règlement d'après le match, et une phrase du contexte qui promettait une composition publiée. Le magasin est
 * mixte : « magasin local ». Le déroulé est écrit par FotMob jusqu'au 01/12, puis par 365Scores (rangee365.js et la porte de
 * joueurs365, matchStatsDb.js) : sa provenance suit la date du match (sourceDite.js), et les phrases de ce qu'on ne sait pas
 * ne nomment plus personne. La route dit inconnue (null), jamais « ancienne », la lecture d'une rangée écrite par 365Scores
 * (sa marque est dans la meta, jamais la date). Chaque texte neuf est épinglé tel quel, avec le nombre de fois où il paraît dans son fichier ;
 * chaque ancienne phrase fausse a disparu de son fichier.
 */
const ENDROITS_L2B2 = [
  {
    fichier: 'ui/src/utils/modeleDeButs.js',
    neufs: [
      ["'moyennes du championnat (magasin local)'", 1],
      ["'Aucun match de ces clubs ni de leur championnat au magasin local : les moyennes par défaut du moteur.'", 1],
      ["'Aucun match de ces clubs au magasin local : la moyenne de leur championnat.'", 1],
      ['de ses matchs passés (magasin local) : les plus récents comptent davantage.', 1],
      ["avecXg(code) ? 'xG du magasin local' : 'buts du magasin local';", 1]
    ],
    anciens: ["'moyennes du championnat (magasin FotMob)'", 'au magasin FotMob :', 'matchs passés (magasin FotMob)', "'xG FotMob'", "'buts FotMob'"]
  },
  {
    fichier: 'ui/src/utils/ficheDuPronostic.js',
    neufs: [
      ['sur ses 10 derniers matchs relevés au magasin local et de ce que l’adversaire concède sur les siens', 1],
      ['l’une des deux équipes n’a pas 6 matchs relevés au magasin local, ou le magasin ne la connaît pas.', 1],
      ["fotmob: 'à partir des moyennes de buts des deux équipes au magasin local',", 1]
    ],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'ui/src/components/analysis/KeyMomentsList.vue',
    neufs: [[":source=\"moments.provenance?.source ?? 'FotMob jusqu’au 01/12, puis 365Scores · événements du match rangés au magasin'\"", 1]],
    anciens: ["?? 'FotMob · événements du match rangés au magasin'"]
  },
  {
    fichier: 'ui/src/utils/momentsCles.js',
    neufs: [
      ["import { sourceDuMatch } from './sourceDite.js';", 1],
      ["fotmob: 'FotMob · événements du match rangés au magasin',", 1],
      ["'365scores': '365Scores · événements du match rangés au magasin',", 1],
      ["inconnue: 'FotMob jusqu’au 01/12, puis 365Scores · événements du match rangés au magasin'", 1],
      ['source: PROVENANCES_DU_DEROULE[sourceDuMatch({ date: reponse.date })] ?? reponse.provenance?.source ?? PROVENANCES_DU_DEROULE.inconnue,', 1],
      ["'Le déroulé de ce match ne donne que les buts : ses cartons et ses remplacements ne sont pas connus. Il n’y a donc pas d’expulsion à lire ici, ce qui ne veut pas dire qu’il n’y en a pas eu.'", 1],
      ['`Le déroulé de ce match n’est pas au magasin : on ne connaît ni ses buts, ni ses cartons, ni ses remplacements (ce n’est pas « aucun but »). ${garde}`', 1],
      ['`Aucun but dans le déroulé, qui ne donne que les buts de ce match : ses cartons et ses remplacements ne sont pas connus. ${garde}`', 1],
      ["'On ne sait pas comment il a été manqué : la source ne le dit pas pour ce penalty.'", 1],
      ["'Le déroulé de ce match ne relève ni les blessures ni les raisons des cartons : « 0 blessure » veut dire « non relevé », pas « aucune blessure ».'", 1]
    ],
    anciens: ['FotMob n’a publié que les buts', 'FotMob n’a pas publié le déroulé', "?? 'FotMob · événements du match'", 'FotMob ne le dit pas pour ce penalty']
  },
  {
    fichier: 'server/src/api/controllers/derouleMatch.controller.js',
    neufs: [
      ["provenance: { source: 'FotMob jusqu’au 01/12, puis 365Scores · événements du match rangés au magasin', fichier: resolveDbPath(),", 1],
      ["const ecritePar365 = (meta) => Boolean(meta && typeof meta === 'object' && (meta.source === '365scores' || meta.rev365 != null));", 1],
      ["lectureRecente: typeof entry.meta?.tickerLangs === 'string' ? true : (ecritePar365(entry.meta) ? null : false),", 1]
    ],
    anciens: ["source: 'FotMob · événements du match rangés au magasin'", "lectureRecente: typeof entry.meta?.tickerLangs === 'string',", 'Les autres sont dits tels quels, jamais redemandés à FotMob.']
  },
  {
    fichier: 'ui/src/utils/apresLeMatch.js',
    neufs: [
      ["auMagasin: 'Réglé au magasin local',", 1],
      ["titreReel: 'Réglé sur le score et les statistiques du magasin local, comme le bilan de la fiabilité", 1],
      ['; le règlement au magasin local dit « ${magasin} »', 1]
    ],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'ui/src/utils/contexteDuMatch.js',
    neufs: [['un changement fait depuis le dernier match n’apparaît qu’après le match (les compositions annoncées n’ont plus de source depuis le 01/12).', 1]],
    anciens: ['n’apparaît qu’avec la composition publiée']
  }
];

for (const { fichier, neufs, anciens } of ENDROITS_L2B2) {
  test(`${fichier} (lot L2b2) : les textes neufs, tels quels (chacun le bon nombre de fois), et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const [t, fois] of neufs) assert.equal(texte.split(t).length - 1, fois, `texte neuf absent (ou pas ${fois} fois) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

test('lot L2b2 : la provenance du déroulé suit la date du match (FotMob avant le 02/12, 365Scores ensuite, sans date la phrase du serveur), et ce qu’on ne sait pas ne nomme personne', async () => {
  const M = await imp(path.join(UI, 'src', 'utils', 'momentsCles.js'));
  const MIXTE = 'FotMob jusqu’au 01/12, puis 365Scores · événements du match rangés au magasin';
  const reponse = (date) => ({ jouee: true, date, deroule: { disponible: false }, provenance: { source: MIXTE } });
  assert.equal(M.momentsCles(reponse('2026-11-28')).provenance.source, 'FotMob · événements du match rangés au magasin');
  assert.equal(M.momentsCles(reponse('2026-12-20')).provenance.source, '365Scores · événements du match rangés au magasin');
  assert.equal(M.momentsCles(reponse(null)).provenance.source, MIXTE);
  assert.equal(M.momentsCles({ ...reponse(null), provenance: null }).provenance.source, MIXTE);
  for (const date of ['2026-11-28', '2026-12-20', null]) {
    const etat = M.etatDesMoments({ reponse: reponse(date), matchId: 'x' });
    assert.equal(etat.cle, 'non-publie');
    assert.equal(etat.texte, 'Le déroulé de ce match n’est pas au magasin : on ne connaît ni ses buts, ni ses cartons, ni ses remplacements (ce n’est pas « aucun but »). Le tableau ci-dessous reste affiché, sans valeurs.');
  }
});

test('les fichiers du lot : LF seulement, UTF-8 sans BOM', () => {
  for (const fichier of [...ENDROITS.map((e) => e.fichier), 'ui/src/utils/sourceDite.js', 'server/test/controleQuotidienEcran.test.mjs', ...ENDROITS_L2A.map((e) => e.fichier), 'server/test/pageMatchDecisionEcran.test.mjs', 'server/test/contexteEcran.test.mjs', 'server/test/langageParis.test.mjs', ...ENDROITS_L2B1.map((e) => e.fichier), 'server/test/cartonsEcran.test.mjs', 'server/test/coupesEcran.test.mjs', 'server/test/debutsEcran.test.mjs', 'server/test/joueursEcran.test.mjs', 'server/test/langageParisEcran.test.mjs', 'server/test/opportunitesEcran.test.mjs', 'server/test/simulationEcrans.test.mjs', 'server/test/libellesSources.test.mjs', ...ENDROITS_L2B2.map((e) => e.fichier), 'server/test/modeleDeButsEcran.test.mjs', 'server/test/ficheDuPronosticEcran.test.mjs', 'server/test/momentsClesEcran.test.mjs', 'server/test/bulletinPage.test.mjs', 'server/test/aides/script-bulletin-page.mjs']) {
    const octets = fs.readFileSync(path.join(CODE, fichier));
    assert.ok(!octets.includes(13), `${fichier} : un CR`);
    assert.ok(!(octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf), `${fichier} : un BOM`);
  }
});

test('les données coupées depuis le 01/12 ne se disent jamais « 365Scores »', async () => {
  const S = await imp(path.join(UI, 'src', 'utils', 'sourceDite.js'));
  assert.doesNotMatch(S.SOUS_TITRES_RENCONTRE['365scores'], /365/);
  assert.match(S.SOUS_TITRES_RENCONTRE['365scores'], /plus de source depuis le 01\/12/);
  const equipe = lire('ui/src/views/TeamView.vue');
  for (const debut of ['Relire le dernier onze joué', 'title="Composition annoncée', 'title="Pas de composition annoncée"', "description=\"Les compositions annoncées n'ont plus de source"]) {
    const i = equipe.indexOf(debut);
    assert.ok(i > 0, debut);
    assert.doesNotMatch(equipe.slice(i, equipe.indexOf('\n', i)), /365/, debut);
  }
});

test('sourceDite.js est une règle pure : aucun import, ni Vue, ni réseau, ni navigateur', () => {
  assert.deepEqual([...reglesPures('sourceDite.js')], ['sourceDite.js']);
  assert.doesNotMatch(lire('ui/src/utils/sourceDite.js'), /^import /m);
});

test("sourceDuMatch : un match d'avant le 02/12, un match 365Scores, un match sans date", async () => {
  const { sourceDuMatch, BASCULE_365 } = await imp(path.join(UI, 'src', 'utils', 'sourceDite.js'));
  assert.equal(BASCULE_365, '2026-12-02');
  const FOTMOB = 'https://www.fotmob.com/api/data/matchDetails?matchId=4815162';
  const S365 = 'https://webws.365scores.com/web/game/?gameId=4400001';
  const ESPN = 'https://cdn.espn.com/core/soccer/match?xhr=1&gameId=700001';
  // Un match d'avant le 02/12 : la rangée de FotMob (meta.rev, son adresse), ou la date seule.
  assert.equal(sourceDuMatch({ date: '2026-11-28', meta: { rev: 7, stadium: 'Anfield' }, sources: [FOTMOB] }), 'fotmob');
  assert.equal(sourceDuMatch({ date: '2026-11-28', meta: { rev: 7 }, sources: [FOTMOB, ESPN] }), 'fotmob');
  assert.equal(sourceDuMatch({ date: '2026-11-28' }), 'fotmob');
  assert.equal(sourceDuMatch({ date: '2026-12-01', meta: null, sources: [] }), 'fotmob');
  // Un match 365Scores : sa marque (meta.source, meta.rev365) ou son adresse ; la date seule à partir du 02/12.
  assert.equal(sourceDuMatch({ date: '2026-12-20', meta: { rev365: 1, source: '365scores', kickoff: '2026-12-20T15:00:00.000Z' }, sources: [S365] }), '365scores');
  assert.equal(sourceDuMatch({ date: '2026-12-20', meta: { rev365: 1 } }), '365scores');
  assert.equal(sourceDuMatch({ date: '2026-12-20', sources: [S365, ESPN] }), '365scores');
  assert.equal(sourceDuMatch({ date: '2026-12-02' }), '365scores');
  assert.equal(sourceDuMatch({ date: '2026-12-29T20:00:00Z' }), '365scores');
  // La marque l'emporte sur la date (le trou du 30/11 au 01/12 ; une rangée FotMob datée après la bascule).
  assert.equal(sourceDuMatch({ date: '2026-11-30', meta: { rev365: 1, source: '365scores' } }), '365scores');
  assert.equal(sourceDuMatch({ date: '2026-12-05', meta: { rev: 7 } }), 'fotmob');
  // Un match sans date, ou sans rien de lisible : null, jamais une source devinée.
  assert.equal(sourceDuMatch({}), null);
  assert.equal(sourceDuMatch({ meta: {} }), null);
  assert.equal(sourceDuMatch({ date: null, meta: { stadium: 'Anfield' } }), null);
  assert.equal(sourceDuMatch({ date: 'bientôt' }), null);
  assert.equal(sourceDuMatch(null), null);
  assert.equal(sourceDuMatch(undefined), null);
  // Une autre adresse seulement (ESPN), ou deux marques qui se contredisent : null.
  assert.equal(sourceDuMatch({ date: '2026-11-20', sources: [ESPN] }), null);
  assert.equal(sourceDuMatch({ date: '2026-12-20', meta: { rev: 7, source: '365scores' } }), null);
});

test('les sous-titres de la page d’un match joué, selon le match : FotMob, 365Scores, source inconnue', async () => {
  const { sousTitreRencontre, sousTitreJoueurs } = await imp(path.join(UI, 'src', 'utils', 'sourceDite.js'));
  const fotmob = { date: '2026-11-28', meta: { rev: 7 }, sources: ['https://www.fotmob.com/api/data/matchDetails?matchId=4815162'] };
  const s365 = { date: '2026-12-20', meta: { rev365: 1, source: '365scores' }, sources: ['https://webws.365scores.com/web/game/?gameId=4400001'] };
  const sansDate = { meta: {} };
  assert.equal(sousTitreRencontre(fotmob), 'Stade, affluence, météo et arbitre publiés par FotMob.');
  assert.equal(sousTitreRencontre(s365), "Stade, affluence, météo et arbitre : plus de source depuis le 01/12, ce match n'en a pas.");
  assert.equal(sousTitreRencontre(sansDate), 'Stade, affluence, météo et arbitre : source non indiquée pour ce match.');
  assert.equal(sousTitreJoueurs(fotmob), 'Les statistiques individuelles de la feuille de match, par famille, comme chez FotMob.');
  assert.equal(sousTitreJoueurs(s365), 'Les statistiques individuelles de la feuille de match, par famille, lues chez 365Scores (sans note de joueur).');
  assert.equal(sousTitreJoueurs(sansDate), 'Les statistiques individuelles de la feuille de match, par famille.');
  assert.equal(sousTitreRencontre(null), 'Stade, affluence, météo et arbitre : source non indiquée pour ce match.');
});

test('l’essai du contrôle quotidien épingle la NOUVELLE phrase de la santé des sources, plus l’ancienne', () => {
  const essai = lire('server/test/controleQuotidienEcran.test.mjs');
  assert.ok(essai.includes(String.raw`assert.match(bac.texte, /FotMob a fermé l'accès aux programmes le 01\/12 : depuis le 02\/12, le calendrier et les résultats viennent de 365Scores, et ESPN contrôle les résultats\. Si 365Scores ne répond plus, rien n'est écrit à sa place : les résultats attendent, et les pronostics passent « à vérifier »\. Rien ne bascule vers une autre source sans votre accord/);`));
  assert.ok(!essai.includes(String.raw`/le plan de secours est dans docs\/plan-secours-fotmob\.md\. Rien ne bascule`));
});
