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

/**
 * Lot L2c-1 (31/12/2026) : les pages Opportunités et Repérage, le tableau des prédicteurs, les repères du championnat et
 * le classement corrigé par les xG. Le magasin est mixte (FotMob jusqu'au 01/12, puis 365Scores : les résultats depuis le
 * 02/12, les statistiques d'équipe depuis le 07/12, les xG aussi sauf pour deux compétitions) : « magasin local ». Une
 * heure inconnue se dit avec la phrase du lot L2a. Gardé parce que vrai : « Note FotMob » (365Scores n'écrit pas la note
 * FotMob : joueurs365.js). La carte des tirs ne vient que de FotMob (une rangée 365Scores n'en a pas : rangee365.js) :
 * « carte des tirs FotMob, jusqu’au 01/12 ». Le calcul des prédicteurs dit « Magasin local », plus « Magasin SQLite ».
 * Chaque texte neuf est épinglé tel quel, avec le nombre de fois où il paraît dans son fichier ; chaque ancienne phrase
 * fausse (y compris les premières versions de ce lot, remplacées le 31/12 sur décision du coordinateur) a disparu de
 * son fichier.
 */
const ENDROITS_L2C1 = [
  {
    fichier: 'ui/src/views/OpportunitiesView.vue',
    neufs: [
      ["heure du coup d'envoi à confirmer : ce match n'est connu que par un calendrier qui donne le jour sans l'heure.`", 1],
      ['source="Moteur CôteMaster · magasin local et cotes relevées"', 1],
      ['sans repli payant (magasin local seulement) : comptez une à deux minutes. La liste se met à jour toute seule.', 1]
    ],
    anciens: ['magasin FotMob', 'calendrier FotMob']
  },
  {
    fichier: 'ui/src/views/ScreenerView.vue',
    neufs: [
      ["heure du coup d'envoi à confirmer : ce match n'est connu que par un calendrier qui donne le jour sans l'heure ; elle arrivera avec ses cotes.`", 1],
      ["' (moyennes de buts du magasin local)'", 1],
      ['dans le magasin local : les cotes relevées gratuitement ne peuvent pas être rattachées à ce match.', 1],
      ["n'est pas reconnu dans le magasin local : pas de fréquence pour lui", 1],
      ['modèle de buts nourri par le magasin local, sans repli payant.', 1],
      ['source="Moteur CôteMaster · magasin local et cotes relevées"', 1],
      ["sans repli payant (magasin local seulement) : comptez une à deux minutes. L'écran se met à jour tout seul.", 1],
      ["(relevé The Odds API, et calendrier : FotMob jusqu'au 01/12, puis 365Scores) : il n'y en a aucun pour l'instant.", 1],
      ["un club n'est pas reconnu dans le magasin local, et leurs cotes ne peuvent pas être rattachées :", 1]
    ],
    anciens: ['magasin FotMob', 'le calendrier FotMob, qui donne', 'et calendrier FotMob)', 'calendrier (FotMob']
  },
  {
    fichier: 'ui/src/components/analysis/PredictorsTable.vue',
    neufs: [["const SOURCES = Object.freeze({ magasin: 'magasin local', 'football-data': 'football-data.co.uk' });", 1]],
    anciens: ["'FotMob (magasin)'"]
  },
  {
    fichier: 'ui/src/utils/predicteurs.js',
    neufs: [
      ["titre: 'Les équipes · magasin local' }),", 1],
      ["titre: 'Les joueurs · magasin local' }),", 1],
      ["source: 'magasin local · football-data.co.uk',", 1],
      ['Magasin local (FotMob jusqu’au 01/12, puis 365Scores), par sa table du jour J :', 1]
    ],
    anciens: ['FotMob (magasin)', 'Magasin SQLite']
  },
  {
    fichier: 'ui/src/components/team-stats/LeagueBenchmarksPanel.vue',
    neufs: [
      ["if (sources.value.fotmob.length) morceaux.push('magasin local');", 1],
      [": 'magasin local et football-data.co.uk';", 1],
      ['saison(s) du magasin local (${texteSaisons(fm.at(-1).saison, fm[0].saison)}', 1],
      ['${nombre(sources.fotmob.length)} magasin local`', 1],
      ['Le magasin local quand la saison y est entière (depuis 2023), sinon football-data.co.uk : la source est écrite sur chaque ligne.', 1],
      ['un point plein vient du magasin local, un point creux de football-data.co.uk', 1],
      ['<i class="lbp__pastille is-fotmob" /> magasin local <i class="lbp__tiret" />', 1],
      ['Le magasin local et football-data.co.uk sur les mêmes saisons', 1],
      ['Les saisons présentes des deux côtés (depuis 2023) viennent du magasin local ; football-data les a aussi.', 1],
      ['se lisent comme celles du magasin local.', 1],
      ['chaque repère calculé au magasin local et chez football-data.co.uk.', 1],
      ['<th>magasin local</th>', 1],
      ['<th>Matchs (magasin local / football-data)</th>', 1]
    ],
    anciens: ['FotMob (magasin)', 'saison(s) FotMob', '} FotMob`', 'FotMob quand la saison', 'vient de FotMob', '/> FotMob <', 'FotMob et football-data.co.uk', 'viennent de FotMob', 'que les deux sources publient', 'celles de FotMob', 'chez FotMob', '<th>FotMob</th>', 'Matchs (FotMob']
  },
  {
    fichier: 'ui/src/utils/reperes.js',
    neufs: [
      ['(minute des buts au magasin local, score à la mi-temps chez football-data)', 1],
      ["(en petit : tirés, d’après la carte des tirs FotMob, jusqu’au 01/12)'", 1],
      ["if (source === 'fotmob') return 'magasin local';", 1],
      ["if (source === 'fotmob+football-data') return 'magasin local et football-data.co.uk';", 1],
      ["'saison partielle : le magasin local n’a pas ses premières journées'", 1]
    ],
    anciens: ['minute des buts chez FotMob', "return 'FotMob';", "'FotMob et football-data.co.uk'", 'commencée avant le magasin', 'carte des tirs FotMob)']
  },
  {
    fichier: 'ui/src/components/matches/ExpectedPointsTable.vue',
    neufs: [
      ["la valeur des occasions créées et concédées, d'après le magasin local, sur ${pluriel(l.playedWithXg, 'match', 'matchs')}", 1],
      ['Points attendus recalculés sur les xG du magasin local${saison}', 1],
      ['title="Le magasin local n\'a pas de xG pour cette compétition"', 1],
      ['la valeur des occasions créées et concédées, d\'après le magasin local">xG</th>', 1]
    ],
    anciens: ["d'après FotMob", 'recalculés sur les xG FotMob', 'FotMob ne publie pas de xG']
  }
];

for (const { fichier, neufs, anciens } of ENDROITS_L2C1) {
  test(`${fichier} (lot L2c-1) : les textes neufs, tels quels (chacun le bon nombre de fois), et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const [t, fois] of neufs) assert.equal(texte.split(t).length - 1, fois, `texte neuf absent (ou pas ${fois} fois) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

/**
 * Lot L2c-2 (31/12/2026) : les pages Équipe et Joueur (styles de jeu, indice de force, dossiers de l'IA, fiches des
 * joueurs, carte « Effectif », âge et note des joueurs). Le magasin est mixte (FotMob jusqu'au 01/12, puis 365Scores) :
 * « magasin local ». Ce qui ne vient QUE de FotMob se date « jusqu'au 01/12 » : la carte des tirs (une rangée 365Scores
 * n'en a pas : rangee365.js), les passes, longs ballons, centres et grosses occasions d'une équipe (365Scores ne les
 * écrit pas : statistiques365.js), la date de naissance (playerBirthdates.js). La liste des absents n'a plus de source
 * depuis le 01/12. Les classements officiels : 365Scores depuis le 14/12, FotMob avant. Gardés parce que vrais :
 * « identifiant FotMob », « Note FotMob ». Chaque texte neuf est épinglé tel quel, avec le nombre de fois où il paraît
 * dans son fichier ; chaque ancienne phrase fausse a disparu de son fichier.
 */
const ENDROITS_L2C2 = [
  {
    fichier: 'ui/src/views/PlayerStatsView.vue',
    neufs: [[`<th title="Âge du joueur aujourd'hui (date de naissance relevée chez FotMob jusqu'au 01/12)">Âge</th>`, 1]],
    anciens: ['(date de naissance FotMob)']
  },
  {
    fichier: 'ui/src/components/matches/EffectifCard.vue',
    neufs: [
      ['texte="Calculé chaque nuit depuis le magasin local (les feuilles des matchs déjà joués), par identifiant de joueur :', 1],
      ['et sa raison quand la liste FotMob des absents la donnait (plus de source depuis le 01/12).`"', 1]
    ],
    anciens: ['magasin FotMob', 'la liste FotMob du jour']
  },
  {
    fichier: 'ui/src/components/matches/TeamStyleCard.vue',
    neufs: [
      ['Les passes dans le dernier tiers, les longs ballons, les centres et les parts de tirs (carte des tirs, penalties non comptés) viennent de FotMob, jusqu’au 01/12 : ces moyennes ne comptent que ses matchs d’avant.', 1],
      ['texte="Lu dans les compositions du magasin local (FotMob jusqu’au 01/12, puis 365Scores) : ses 20 derniers matchs de championnat,', 1]
    ],
    anciens: ['carte des tirs FotMob (les penalties', 'compositions publiées par FotMob', 'Les parts de tirs viennent de la carte des tirs FotMob']
  },
  {
    fichier: 'ui/src/utils/stylesDeJeu.js',
    neufs: [
      ["source: 'magasin local · styles de jeu',", 2],
      ['? `Possession et compositions du magasin local (FotMob jusqu’au 01/12, puis 365Scores) ; passes, longs ballons, centres et carte des tirs FotMob, jusqu’au 01/12. Matchs joués jusqu’au ${jourDit(e.jusqua)}. Calculé chaque nuit', 1],
      [": 'Calculé chaque nuit par l’actualisation : possession et compositions du magasin local (FotMob jusqu’au 01/12, puis 365Scores) ; passes, longs ballons, centres et carte des tirs FotMob, jusqu’au 01/12.'", 1],
      ["'Contre-attaque et coups de pied arrêtés non mesurés : pas assez de cartes des tirs FotMob, jusqu’au 01/12, pour ce club (au moins 6 matchs couverts).'", 1]
    ],
    anciens: ['FotMob (magasin)', 'compositions FotMob', 'FotMob ne publie pas']
  },
  {
    fichier: 'ui/src/utils/indiceDeForce.js',
    neufs: [
      ["'Sans xG : le magasin local a trop peu de matchs de ce club avec des xG, ou avec des grosses occasions (les grosses occasions ne sont relevées que chez FotMob, jusqu’au 01/12). La force est faite des buts,", 1],
      ["'Avec les xG : la force est faite des xG, des tirs, des tirs cadrés, des grosses occasions (relevées chez FotMob seulement, jusqu’au 01/12), des buts, des corners et de la possession.'", 1],
      [': non relevé pour ce club (le magasin local n’a pas cette statistique dans ce championnat, ou trop peu de fois).`', 1],
      ["source: 'magasin local · indice de force',", 1],
      ["'trop peu avec xG et grosses occasions : repli sur les buts et les tirs'", 1]
    ],
    anciens: ['FotMob (magasin)', 'FotMob n’en publie pas', 'FotMob ne publie pas cette statistique', 'dont aucun avec xG']
  },
  {
    fichier: 'ui/src/components/analysis/AiDossierCard.vue',
    neufs: [["'Classement : pas de table officielle où ce club figure (classement 365Scores depuis le 14/12, FotMob avant).'", 1]],
    anciens: ['table officielle FotMob']
  },
  {
    fichier: 'ui/src/utils/dossiersIA.js',
    neufs: [
      ['`Un dossier s’écrit pour chaque club qui a joué dans l’année (match relevé au magasin local). ${garde}`', 1],
      ['`Un dossier de championnat s’écrit pour chaque compétition où un club a joué dans l’année (match relevé au magasin local). ${garde}`', 1],
      ["source: 'Écrit par le code · magasin local et carnet de l’IA',", 1]
    ],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'ui/src/utils/indexDesDossiers.js',
    neufs: [["source: 'Écrit par le code · magasin local et carnet de l’IA',", 1]],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'ui/src/views/PlayerView.vue',
    neufs: [[`<th title="Note moyenne FotMob, sur les matchs jusqu'au 01/12 (la note de 365Scores n'entre pas dans cette moyenne)">Note</th>`, 1]],
    anciens: ['title="Note moyenne FotMob"']
  },
  {
    fichier: 'ui/src/utils/ficheJoueur.js',
    neufs: [
      ["'sans xG : repli sur les tirs et les passes clés (moins de la moitié de ses minutes récentes ont des xG ; depuis le 01/12, ni xG ni tirs par joueur au magasin local)'", 1],
      ["source: 'magasin local · fiches des joueurs',", 1],
      ['detail: `Minutes, postes, passes clés et récupérations du magasin local (FotMob jusqu’au 01/12, puis 365Scores) ; xG, xA, tirs, duels, note, buts évités et carte des tirs (xG concédés) FotMob, jusqu’au 01/12. ${jusqua ? `Tient compte des matchs', 1]
    ],
    anciens: ['FotMob (magasin)', 'FotMob n’en publie pas', 'n’en a pas pour ses matchs récents']
  }
];

for (const { fichier, neufs, anciens } of ENDROITS_L2C2) {
  test(`${fichier} (lot L2c-2) : les textes neufs, tels quels (chacun le bon nombre de fois), et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const [t, fois] of neufs) assert.equal(texte.split(t).length - 1, fois, `texte neuf absent (ou pas ${fois} fois) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

/**
 * Lot L2c-3 (31/12/2026) : les pages Historique, Bulletin, Réglages et Mes paris. Le magasin est mixte (FotMob jusqu'au
 * 01/12, puis 365Scores : les résultats depuis le 02/12, les statistiques d'équipe depuis le 07/12) : « magasin local ».
 * Les pages de compétition FotMob et l'étape « omissions » n'ont plus de source depuis le 01/12 (les étapes FotMob de la
 * passe ne tournent plus : matchStatsAutoRefresh.js). Le niveau de couverture des xG ne vient que de FotMob (une rangée
 * 365Scores n'en a pas : rangee365.js) : « FotMob, jusqu'au 01/12 ». Gardé parce que vrai : « identifiant FotMob », et
 * ce qui raconte le passé (« lues le … », « avec les pages de compétition FotMob »). Chaque texte neuf est épinglé tel
 * quel, avec le nombre de fois où il paraît dans son fichier ; chaque ancienne phrase fausse a disparu de son fichier.
 * 2e tour (accord de Pierre, 31/12) : le paragraphe « Comment ça tourne » de RefreshStatusPanel.vue nomme les vraies
 * sources de la passe (365Scores, ESPN, les cotes gratuites) et dit que Claude y écrit des textes, par l'abonnement de
 * Pierre ; ses deux verrous à empreinte (classements365Ecran T132, joueurs365Ecran T81) y remettent l'ancien paragraphe.
 */
const PARAGRAPHE_ACTUALISATION_L2C3 = [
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
const ENDROITS_L2C3 = [
  {
    fichier: 'ui/src/components/analysis/AiScorecardPanel.vue',
    neufs: [['source="Analyses de l’IA · magasin local · cotes gratuites archivées"', 1]],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'ui/src/utils/pageBulletin.js',
    neufs: [["source: 'Analyses de l’IA · magasin local · cotes gratuites archivées',", 1]],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'ui/src/components/analysis/CalibrationPanel.vue',
    neufs: [['source="Pronostics gelés du moteur · magasin local · cotes gratuites archivées"', 1]],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'ui/src/utils/corrections.js',
    neufs: [["source: 'Boucle de correction : pronostics gelés (table engine_picks du magasin) et résultats du magasin local (FotMob jusqu’au 01/12, puis 365Scores)',", 1]],
    anciens: ['résultats FotMob du magasin']
  },
  {
    fichier: 'ui/src/components/settings/DailyChecksPanel.vue',
    neufs: [['source="Magasin local · base SQLite (lecture seule) et notes des sources"', 1]],
    anciens: ['Magasin FotMob']
  },
  {
    fichier: 'ui/src/components/settings/DataHealthPanel.vue',
    neufs: [
      ['source="Magasin local · base SQLite (lecture seule)"', 1],
      ["Pages de compétition FotMob (le calendrier complet) : plus de source depuis le 01/12 ; l'étape « omissions », qui relisait la saison en cours à\n        chaque passe, ne tourne plus.", 1]
    ],
    anciens: ['Magasin FotMob', 'pas relues toutes saisons à ce contrôle', "la saison en cours l'est à", 'dont le carnet reprend les rencontres encore absentes']
  },
  {
    fichier: 'ui/src/utils/carnetSante.js',
    neufs: [["notes.push(`xG non publiés par FotMob, jusqu'au 01/12, pour ${nombre(sansXg)} des ${nombre(total)} matchs (couverture ", 1]],
    anciens: ['xG non publiés par FotMob pour']
  },
  {
    fichier: 'ui/src/components/settings/FdHistoryPanel.vue',
    neufs: [
      ['<span class="cm-kpi__label">Rattachés au magasin local depuis 2023</span>', 1],
      ['et la part des matchs depuis 2023 rattachés à leur rencontre du magasin local avec le même score. Un club', 1],
      ['<th title="Matchs depuis 2023 rattachés à leur rencontre du magasin local avec le même score, sur les matchs de la période que couvre le magasin">Rattachés depuis 2023</th>', 1],
      ['<th title="Matchs dont le score football-data diffère de celui du magasin local">Écarts</th>', 1],
      ['Écarts de score entre football-data et le magasin local\n', 1],
      ['mais dont le score diffère de celui du magasin local (résultat attribué sur tapis vert', 1],
      ['<th>Magasin local</th>', 1],
      ['<th class="is-left">Rencontre du magasin local</th>', 1]
    ],
    anciens: ['Rattachés à FotMob', 'rencontre FotMob avec le même score. Un club', 'rencontre FotMob avec le même score, sur les matchs', 'diffère de celui de FotMob', 'Écarts de score entre football-data et FotMob', '<th>FotMob</th>', 'Rencontre FotMob</th>']
  },
  {
    fichier: 'ui/src/utils/historiqueFd.js',
    neufs: [["const fotmob = e?.scoreMagasin ? `${e.scoreMagasin} au magasin local` : 'rencontre introuvable au magasin local';", 1], ['2-1 chez football-data, 2-2 au magasin local ».', 1]],
    anciens: ['chez FotMob', 'rencontre FotMob introuvable']
  },
  {
    fichier: 'ui/src/components/settings/MatchStatsCoveragePanel.vue',
    neufs: [["Complété par l'actualisation automatique (FotMob jusqu'au 01/12, puis 365Scores), sources gratuites et sans clé.", 1]],
    anciens: ['depuis FotMob, source gratuite']
  },
  {
    fichier: 'ui/src/components/matches/MatchStatsPanel.vue',
    neufs: [
      [`Stats lues dans le magasin local (FotMob jusqu'au 01/12, puis 365Scores). Un "—" signifie que la source ne publie pas ce chiffre pour ce match (jamais estimé).`, 1],
      [`<span v-if="source === 'fotmob'">`, 1],
      ["source: { type: String, default: 'api-football' }", 1]
    ],
    anciens: []
  },
  {
    fichier: 'ui/src/components/settings/RefreshStatusPanel.vue',
    neufs: [[PARAGRAPHE_ACTUALISATION_L2C3, 1]],
    anciens: ['sans Claude et sans quota payant (FotMob, football-data.co.uk)', 'la relance des feuilles tardives']
  }
];

for (const { fichier, neufs, anciens } of ENDROITS_L2C3) {
  test(`${fichier} (lot L2c-3) : les textes neufs, tels quels (chacun le bon nombre de fois), et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const [t, fois] of neufs) assert.equal(texte.split(t).length - 1, fois, `texte neuf absent (ou pas ${fois} fois) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

/**
 * Lot L3-6, 2e tour (31/12/2026) : un rendu de MatchStatsPanel ne laisse aucun minuteur armé derrière lui. Ses logos
 * (TeamCrest.vue, puis ui/src/utils/teamIds.js:52-53) partent en UN lot, POST /match-stats/team-ids, 40 ms après le
 * premier rendu. Sans attente, ce lot partait après la fin de l'essai : dans le fetch refusé de l'essai suivant (compté
 * dans SES interdits : l'essai du 2e tour L2c-3 rougissait derrière celui de Mes paris), ou dans le vrai fetch. Chaque
 * essai le laisse donc partir dans son propre rendu (fetch encore refusé) avant de fermer, puis vérifie que rien d'autre
 * n'est parti. L'attente est un minuteur de Node (node:timers/promises : jamais remplacé par le rendu, il garde le
 * processus en vie) ; armé après celui des logos et plus long, il part forcément après lui. La garde « interdits » de
 * chaque essai, faite avant, reste entière.
 */
const LOT_DES_LOGOS = 'POST http://localhost:4000/api/match-stats/team-ids';
async function laisserPartirLesLogos() {
  const { setTimeout: attendre } = await import('node:timers/promises');
  await attendre(100);
}
function seulementLeLotDesLogos(interdits) {
  assert.ok(interdits.length <= 1 && interdits.every((a) => a === LOT_DES_LOGOS), `après le rendu, seulement le lot des logos : ${JSON.stringify(interdits)}`);
}

/**
 * Lot L2c-3, le défaut de Mes paris (le seul changement de comportement du lot). Pour un match joué, le serveur lit
 * d'abord le magasin local (matchDetailsFromStore, server/src/data/db/matchStatsRead.js) et rend { source: 'fotmob',
 * teams: { home, away }, stats: { home, away } } ; MyBetsView ne lisait que la liste d'API-Football (teams[]) et
 * répondait « Statistiques détaillées pas encore publiées pour ce match. » à un match dont le magasin a les statistiques.
 * equipesDuDirect(data) rend la liste telle quelle, sinon la forme du magasin en deux équipes (domicile, puis extérieur),
 * sinon [] ; la note du tableau nomme le magasin local pour une rangée du magasin, et reste celle d'API-Football sinon.
 * Les expressions de la balise <MatchStatsPanel> sont lues dans MyBetsView.vue et calculées telles quelles.
 */
test('lot L2c-3 : Mes paris montre les statistiques d’un match lu au magasin local (domicile à gauche), et la forme d’API-Football reste la même', async () => {
  const NOTE_MAGASIN = `Stats lues dans le magasin local (FotMob jusqu'au 01/12, puis 365Scores). Un "—" signifie que la source ne publie pas ce chiffre pour ce match (jamais estimé).`;
  const NOTE_API = 'Stats lues chez API-Football (plan gratuit). Un "—" signifie que la source ne publie pas ce chiffre pour ce match (jamais estimé).';
  const vue = lire('ui/src/views/MyBetsView.vue');
  const balise = /<MatchStatsPanel\b[^>]*?\/>/.exec(vue)?.[0];
  assert.ok(balise, 'la balise <MatchStatsPanel … /> de MyBetsView');
  const fonction = /^function equipesDuDirect\(data\) \{$[\s\S]*?^\}$/m.exec(vue)?.[0];
  const equipesDuDirect = fonction ? new Function(`${fonction}\nreturn equipesDuDirect;`)() : undefined;
  const calculer = (nom, data) => {
    const expression = new RegExp(`\\s${nom}="([^"]*)"`).exec(balise)?.[1];
    assert.ok(expression, `l’attribut ${nom} de la balise <MatchStatsPanel>`);
    return new Function('liveMatchDetailsByMatch', 'matchGroup', 'equipesDuDirect', `return (${expression});`)({ 7: { loading: false, error: null, data } }, { matchId: 7 }, equipesDuDirect);
  };
  // Une rangée du magasin, comme matchDetailsFromStore la rend (identifiants en texte, comme au magasin).
  const magasin = {
    available: true, source: 'fotmob', fixtureId: '4815162', date: '2026-12-20', league: 'Premier League', status: 'FT', score: { home: 2, away: 1 },
    teams: { home: { name: 'Alpha Town', id: '9825' }, away: { name: 'Beta Rovers', id: '8650' } },
    stats: { home: { 'Total Shots': 14, 'Ball Possession': '58%' }, away: { 'Total Shots': 6, 'Ball Possession': '42%' } },
    events: []
  };
  assert.ok(calculer('v-if', magasin), 'le tableau paraît pour une rangée du magasin');
  const equipes = calculer(':teams', magasin);
  assert.deepEqual(equipes, [
    { teamId: null, teamName: 'Alpha Town', stats: { 'Total Shots': 14, 'Ball Possession': '58%' } },
    { teamId: null, teamName: 'Beta Rovers', stats: { 'Total Shots': 6, 'Ball Possession': '42%' } }
  ]);
  assert.equal(calculer(':source', magasin), 'fotmob');
  // La forme d'API-Football : la même liste, telle quelle (elle ne dit pas sa source : le défaut du tableau vaut).
  const api = {
    available: true, fixtureId: 1035, status: { short: '2H', long: 'Second Half', elapsed: 67 }, score: { home: 1, away: 0 },
    teams: [{ teamId: 33, teamName: 'Manchester United', stats: { 'Total Shots': 9 } }, { teamId: 34, teamName: 'Newcastle', stats: { 'Total Shots': 4 } }]
  };
  assert.ok(calculer('v-if', api));
  assert.equal(calculer(':teams', api), api.teams, 'la liste d’API-Football, la même');
  assert.equal(calculer(':source', api), undefined);
  // Rien à montrer : la phrase « pas encore publiées » reste.
  for (const rien of [{ available: true, teams: [] }, { ...magasin, stats: { home: {}, away: {} } }, { available: true }, {}]) {
    assert.ok(!calculer('v-if', rien), JSON.stringify(rien));
    assert.deepEqual(calculer(':teams', rien), [], JSON.stringify(rien));
  }
  // Le tableau, rendu : domicile à gauche, extérieur à droite ; la note selon la source.
  const { ouvrirLeRendu } = await import('./aides/rendu.mjs');
  const rendu = await ouvrirLeRendu({ cibles: /nothing\.vue$/ });
  try {
    const Panneau = (await rendu.charger('/src/components/matches/MatchStatsPanel.vue')).default;
    const valeurs = (html, libelle) => [...(html.split('class="match-stats__row').find((x) => x.includes(`>${libelle}<`)) ?? '').matchAll(/class="(?:[^"]* )?match-stats__value(?: [^"]*)?"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => m[1].trim());
    const noms = (html) => [...html.matchAll(/class="(?:[^"]* )?match-stats__club-name(?: [^"]*)?"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => m[1].trim());
    const duMagasin = await rendu.rendre(Panneau, { teams: equipes, source: calculer(':source', magasin), fallbackPrimaryName: 'Alpha Town', fallbackOpponentName: 'Beta Rovers', league: 'Premier League' });
    assert.deepEqual(noms(duMagasin.html), ['Alpha Town', 'Beta Rovers']);
    assert.deepEqual(valeurs(duMagasin.html, 'Tirs totaux'), ['14', '6']);
    assert.ok(duMagasin.texte.includes(NOTE_MAGASIN), duMagasin.texte.slice(-300));
    assert.ok(!duMagasin.texte.includes('API-Football'));
    const dApi = await rendu.rendre(Panneau, { teams: api.teams, source: calculer(':source', api), fallbackPrimaryName: 'Manchester United', fallbackOpponentName: 'Newcastle', league: 'Premier League' });
    assert.ok(dApi.texte.includes(NOTE_API), dApi.texte.slice(-300));
    assert.ok(!dApi.texte.includes('magasin local'));
    assert.deepEqual(rendu.interdits, []);
  } finally {
    await laisserPartirLesLogos();
    await rendu.fermer();
  }
  seulementLeLotDesLogos(rendu.interdits);
});

/**
 * Lot L2c-3, 2e tour (point A) : l'adversaire est « l'autre équipe que celle de gauche », par objet, plus par identifiant.
 * Avant, sans primaryTeamId (null par défaut, comme dans MyBetsView), find(t.teamId !== null) rendait la 1re équipe aux
 * deux places pour la forme d'API-Football (deux identifiants non nuls). La forme du magasin (identifiants nuls) et un
 * primaryTeamId donné restent justes. 3e tour : une seule équipe de la forme d'API-Football ne reparaît pas à droite
 * (avant : la même équipe aux deux places).
 */
test('lot L2c-3 (2e tour) : MatchStatsPanel montre domicile à gauche et extérieur à droite pour la forme d’API-Football sans primaryTeamId ; la forme du magasin et un primaryTeamId donné restent justes', async () => {
  const { ouvrirLeRendu } = await import('./aides/rendu.mjs');
  const rendu = await ouvrirLeRendu({ cibles: /nothing\.vue$/ });
  try {
    const Panneau = (await rendu.charger('/src/components/matches/MatchStatsPanel.vue')).default;
    const valeurs = (html, libelle) => [...(html.split('class="match-stats__row').find((x) => x.includes(`>${libelle}<`)) ?? '').matchAll(/class="(?:[^"]* )?match-stats__value(?: [^"]*)?"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => m[1].trim());
    const noms = (html) => [...html.matchAll(/class="(?:[^"]* )?match-stats__club-name(?: [^"]*)?"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => m[1].trim());
    const api = [{ teamId: 33, teamName: 'Alpha Town', stats: { 'Total Shots': 14 } }, { teamId: 34, teamName: 'Beta Rovers', stats: { 'Total Shots': 6 } }];
    const magasin = api.map((e) => ({ ...e, teamId: null }));
    const commun = { fallbackPrimaryName: 'Alpha Town', fallbackOpponentName: 'Beta Rovers', league: 'Premier League' };
    for (const [cas, props, attendus, chiffres] of [
      ['API-Football, une seule équipe : la droite ne reprend pas la gauche', { teams: [api[0]] }, ['Alpha Town', 'Beta Rovers'], ['14', '—']],
      ['API-Football, sans primaryTeamId', { teams: api }, ['Alpha Town', 'Beta Rovers'], ['14', '6']],
      ['magasin local (identifiants nuls)', { teams: magasin, source: 'fotmob' }, ['Alpha Town', 'Beta Rovers'], ['14', '6']],
      ['primaryTeamId de l’extérieur', { teams: api, primaryTeamId: 34 }, ['Beta Rovers', 'Alpha Town'], ['6', '14']],
      ['primaryTeamId du domicile', { teams: api, primaryTeamId: 33 }, ['Alpha Town', 'Beta Rovers'], ['14', '6']]
    ]) {
      const r = await rendu.rendre(Panneau, { ...commun, ...props });
      assert.deepEqual(noms(r.html), attendus, cas);
      assert.deepEqual(valeurs(r.html, 'Tirs totaux'), chiffres, cas);
    }
    assert.deepEqual(rendu.interdits, []);
  } finally {
    await laisserPartirLesLogos();
    await rendu.fermer();
  }
  seulementLeLotDesLogos(rendu.interdits);
});

/**
 * Lot L3-6 (31/12/2026) : les provenances écrites par le serveur. Le banc d'essai, la connaissance du marché, le carnet
 * de l'IA, la santé du moteur, la fiche d'après-match et les dossiers de l'IA disaient « magasin FotMob » ; depuis le
 * 02/12, le magasin local reçoit les rangées de 365Scores (résultats contrôlés par ESPN, statistiques d'équipe depuis le
 * 07/12, classements depuis le 14/12, joueurs et entraîneurs depuis le 28/12, rattrapés jusqu'au 01/12) : « magasin local
 * (FotMob jusqu'au 01/12, puis 365Scores) ». Les absents annoncés n'ont plus de source depuis le 01/12. Un match reporté,
 * annulé ou arrêté n'est noté que par FotMob : 365Scores n'en écrit jamais au magasin (rangee365.js, FINS_ECRITES_365).
 * Gardé parce que vrai : « identifiant FotMob » (le registre des identités donne l'identifiant FotMob aux clubs d'une
 * rangée 365Scores). Le texte des résultats de la calibration (server/src/data/calibration.js, scellé par le banc de
 * l'étape 46) est récrit à l'affichage par la règle pure ui/src/utils/provenanceCalibration.js. Seulement des textes :
 * aucune constante de version ne change (épinglées ici aussi).
 */
const ENDROITS_L36 = [
  {
    fichier: 'server/src/api/controllers/bench.controller.js',
    neufs: [["  magasin: 'Magasin SQLite local (FotMob jusqu’au 01/12, puis 365Scores) et sa table du jour J : ce que l’appli savait la veille de chaque match.',", 1]],
    anciens: ['Magasin SQLite (FotMob)']
  },
  {
    fichier: 'server/src/api/controllers/marketKnowledge.controller.js',
    neufs: [["  resultats: 'Résultats à la 90e minute : le magasin local de la base SQLite (FotMob jusqu’au 01/12, puis 365Scores ; table du jour J) et les scores de football-data.co.uk.',", 1]],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'server/src/data/aiScorecard.js',
    neufs: [
      ["  resultats: 'Scores et statistiques du magasin local (FotMob jusqu’au 01/12, puis 365Scores ; tables matches et team_stats), rencontre retrouvée par les identifiants FotMob des clubs, réglée comme au banc d’essai : score de la 90e minute, match attribué écarté, 0-0 de corners ou de tirs = non relevé.',", 1],
      ["  sansIdentifiant: 'Club sans identifiant FotMob (ni composition, ni gel, ni annuaire) : jamais rapproché par le nom seul',", 1]
    ],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'server/src/data/santeDuMoteur.js',
    neufs: [["source: { libelle: 'Pronostics gelés du moteur · magasin local (étape 20), bilan préparé par l’actualisation', fichier: ", 1]],
    anciens: ['magasin FotMob']
  },
  {
    fichier: 'server/src/data/fiche/ficheApresMatch.js',
    neufs: [
      ['export const VERSION_FICHE_APRES_MATCH = 1;', 1],
      ["export const PROVENANCE_FICHE = 'Pronostics du moteur gelés avant le coup d’envoi (table engine_picks du magasin SQLite), réglés sur le score et les statistiques du magasin local (FotMob jusqu’au 01/12, puis 365Scores ; tables matches et team_stats) comme le bilan de la fiabilité : score de la 90e minute, match attribué écarté, 0-0 de corners ou de tirs = non relevé.';", 1],
      ["  introuvable: 'Cette rencontre n’est pas (ou plus) au magasin local : rien à régler.',", 1],
      ["  sansIdentifiant: 'Les clubs de cette rencontre n’ont pas d’identifiant FotMob au magasin : ses pronostics gelés ne s’y rattachent pas.',", 1],
      ["  sansResultat: 'Match reporté, annulé ou arrêté (noté par FotMob, jusqu’au 01/12) : aucun pronostic ne se règle.',", 1]
    ],
    anciens: ['magasin FotMob', 'arrêté (FotMob)']
  },
  {
    fichier: 'server/src/core/ai/aiMemory.js',
    neufs: [
      ['export const VERSION_DOSSIERS = 1;', 1],
      ["/** D'où viennent les morceaux d'un dossier : dit tel quel à Pierre (la route des dossiers l'envoie à l'écran ; le fichier des dossiers en garde une copie), jamais à l'IA. */", 1],
      ["  faits: 'magasin local (FotMob jusqu’au 01/12, puis 365Scores) : rencontres et scores (table du jour J, étape 17), classement officiel (365Scores depuis le 14/12, FotMob avant)',", 1],
      ["  absents: 'absents annoncés : relevés chez FotMob avant chaque match jusqu’au 01/12 (enregistreurs, étape E), plus de source depuis le 01/12',", 1],
      ["  entraineur: 'entraîneurs des feuilles de match (FotMob jusqu’au 01/12, puis 365Scores ; étape 37)',", 1],
      ["  championnat: 'repères du championnat (étape 15) et classement officiel (365Scores depuis le 14/12, FotMob avant)',", 1]
    ],
    anciens: ['magasin FotMob', 'classement officiel FotMob', 'absents annoncés par FotMob', '(enregistreurs, étape E) ; plus de source', 'entraîneurs des compositions FotMob', "dit tel quel à l'IA"]
  },
  {
    fichier: 'ui/src/components/analysis/CalibrationPanel.vue',
    neufs: [
      ["import { provenanceDite } from '@/utils/provenanceCalibration.js';", 1],
      ['const provenance = computed(() => provenanceDite(data.value?.provenance ?? null));', 1]
    ],
    anciens: ['magasin FotMob', 'const provenance = computed(() => data.value?.provenance ?? null);']
  },
  {
    fichier: 'ui/src/utils/provenanceCalibration.js',
    neufs: [["export const RESULTATS_DITS = 'Scores et statistiques du magasin local (FotMob jusqu’au 01/12, puis 365Scores ; tables matches et team_stats), réglés comme au banc d’essai : score de la 90e minute, match attribué écarté, 0-0 de corners ou de tirs = non relevé.';", 1]],
    anciens: []
  }
];

for (const { fichier, neufs, anciens } of ENDROITS_L36) {
  test(`${fichier} (lot L3-6) : les textes neufs, tels quels (chacun le bon nombre de fois), et plus aucune ancienne phrase fausse`, () => {
    const texte = lire(fichier);
    for (const [t, fois] of neufs) assert.equal(texte.split(t).length - 1, fois, `texte neuf absent (ou pas ${fois} fois) : ${t}`);
    for (const t of anciens) assert.ok(!texte.includes(t), `ancienne phrase encore là : ${t}`);
  });
}

/**
 * Lot L3-6 : la règle pure de la calibration. Le texte `resultats` du serveur (calibration.js, scellé : lu ici, jamais
 * importé) est récrit seulement s'il est exactement celui d'aujourd'hui ; tout autre texte, et les trois autres lignes,
 * sont montrés tels quels ; la réponse n'est jamais changée. Le rendu de l'écran est vérifié dans calibrationEcran.test.mjs.
 */
test('lot L3-6 : la règle pure de la calibration récrit le seul texte exact des résultats d’aujourd’hui, montre tout autre texte tel quel et ne touche jamais aux trois autres lignes', async () => {
  assert.deepEqual([...reglesPures('provenanceCalibration.js')], ['provenanceCalibration.js']);
  assert.doesNotMatch(lire('ui/src/utils/provenanceCalibration.js'), /^import /m, 'aucun import');
  const { RESULTATS_DU_SERVEUR, RESULTATS_DITS, provenanceDite } = await imp(path.join(UI, 'src', 'utils', 'provenanceCalibration.js'));
  assert.equal(lire('server/src/data/calibration.js').split(`  resultats: '${RESULTATS_DU_SERVEUR}',`).length - 1, 1, 'le texte « resultats » de calibration.js, à l’octet');
  const debut = 'Scores et statistiques du magasin local (FotMob jusqu’au 01/12, puis 365Scores ; tables matches et team_stats), ';
  assert.ok(RESULTATS_DITS.startsWith(debut), 'les mots du carnet de l’IA');
  assert.ok(lire('server/src/data/aiScorecard.js').includes(`'${debut}rencontre retrouvée`), 'les mêmes mots qu’au carnet de l’IA');
  assert.ok(!RESULTATS_DITS.includes('magasin FotMob'));
  assert.equal(RESULTATS_DITS.slice(debut.length), RESULTATS_DU_SERVEUR.slice(RESULTATS_DU_SERVEUR.indexOf('réglés comme')), 'la suite du texte d’aujourd’hui, inchangée');
  const reponse = Object.freeze({ pronostics: 'P', resultats: RESULTATS_DU_SERVEUR, cloture: 'C', paris: 'B' });
  assert.deepEqual(provenanceDite(reponse), { pronostics: 'P', resultats: RESULTATS_DITS, cloture: 'C', paris: 'B' });
  assert.equal(reponse.resultats, RESULTATS_DU_SERVEUR, 'la réponse n’est jamais changée');
  for (const autre of [`${RESULTATS_DU_SERVEUR} `, RESULTATS_DU_SERVEUR.replace('’', "'"), RESULTATS_DITS, 'Un autre texte', '', null, undefined]) {
    const p = { pronostics: 'P', resultats: autre, cloture: 'C', paris: 'B' };
    assert.equal(provenanceDite(p), p, `tel quel : ${String(autre).slice(0, 50)}`);
  }
  const sansResultats = { pronostics: 'P', cloture: 'C', paris: 'B' };
  assert.equal(provenanceDite(sansResultats), sansResultats);
  assert.equal(provenanceDite(null), null);
  assert.equal(provenanceDite(undefined), null);
  assert.equal(provenanceDite('un texte'), 'un texte');
});

test('les fichiers du lot : LF seulement, UTF-8 sans BOM', () => {
  for (const fichier of [...ENDROITS.map((e) => e.fichier), 'ui/src/utils/sourceDite.js', 'server/test/controleQuotidienEcran.test.mjs', ...ENDROITS_L2A.map((e) => e.fichier), 'server/test/pageMatchDecisionEcran.test.mjs', 'server/test/contexteEcran.test.mjs', 'server/test/langageParis.test.mjs', ...ENDROITS_L2B1.map((e) => e.fichier), 'server/test/cartonsEcran.test.mjs', 'server/test/coupesEcran.test.mjs', 'server/test/debutsEcran.test.mjs', 'server/test/joueursEcran.test.mjs', 'server/test/langageParisEcran.test.mjs', 'server/test/opportunitesEcran.test.mjs', 'server/test/simulationEcrans.test.mjs', 'server/test/libellesSources.test.mjs', ...ENDROITS_L2B2.map((e) => e.fichier), 'server/test/modeleDeButsEcran.test.mjs', 'server/test/ficheDuPronosticEcran.test.mjs', 'server/test/momentsClesEcran.test.mjs', 'server/test/bulletinPage.test.mjs', 'server/test/aides/script-bulletin-page.mjs', ...ENDROITS_L2C1.map((e) => e.fichier), 'server/test/fichesEcran.test.mjs', 'server/test/reperesEcran.test.mjs', ...ENDROITS_L2C2.map((e) => e.fichier), 'server/test/stylesEcran.test.mjs', 'server/test/aiMemoireEcran.test.mjs', 'server/test/bulletinPageEcran.test.mjs', ...ENDROITS_L2C3.map((e) => e.fichier), 'ui/src/views/MyBetsView.vue', 'server/test/aiScorecardEcran.test.mjs', 'server/test/calibrationEcran.test.mjs', 'server/test/boucleCorrectionEcran.test.mjs', 'server/test/carnetSanteEcran.test.mjs', 'server/test/historiqueFdEcran.test.mjs', 'server/test/classements365Ecran.test.mjs', 'server/test/joueurs365Ecran.test.mjs', ...ENDROITS_L36.map((e) => e.fichier)]) {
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
