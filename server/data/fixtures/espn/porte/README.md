# Réponses enregistrées pour la porte ESPN (lot C-3, 03/12/2026)

Essais qui les lisent : `server/test/porteEspn.test.mjs` et `server/test/lectureEspn.test.mjs`. Aucune requête réseau.

## Les tableaux ESPN : `AAAAMMJJ.json`

- Source : le relevé de l'orchestrateur du 03/12/2026 à 01:31, `all/scoreboard?dates=AAAAMMJJ&limit=1000`, un fichier
  par jour de New York (`source-365/donnees/espn-tableaux/brut/AAAAMMJJ.json.gz` dans le scratchpad).
- Seuls les jours des témoins sont recopiés : 08/08 (Vicenza – Catania), 05/09 (Northampton – Newport), 28/10
  (Holstein Kiel – Hoffenheim), 29/10 (VPV Purmersteijn – Gemert), 12/11 (Navalcarnero – Betis, Tarancón – Levante),
  18/11 (Alcoyano – Mallorca), 23/11 (Gimnasia – Newell's), 29/11 (Boca – Gimnasia), 01/12 (Cartagena – Elche).
- **La réduction** : de chaque réponse, on garde `leagues` et `provider` tels quels, et dans `events` les SEULS
  événements de la compétition du témoin (la ligue ESPN `~l:` de son uid), entiers, dans leur ordre. Ces voisins de la
  même compétition et du même jour servent à l'ambigu, au sens inverse et aux absents. Les événements des autres
  compétitions sont retirés (de 21 à 496 par jour) : la porte les écarte de toute façon, et les essais fabriquent
  eux-mêmes un événement d'une autre compétition quand il en faut un.
- `index.json` donne, pour chaque jour : le fichier source et son sha1, le nombre d'événements du jour, la ligue gardée,
  les identifiants gardés, le témoin, et le sha1 du fichier réduit (l'essai F les vérifie).
- Le jour de Boca Juniors – Huracán (09/05) n'est pas dans le relevé : l'essai le traite comme « ESPN en erreur ».

## Les feuilles et rangées 365Scores : `feuilles-365/`

- Feuilles recopiées octet pour octet : `4747439` (Vicenza – Catania), `4847395` (Holstein Kiel – Hoffenheim) et
  `4899387` (Cartagena – Elche) de `donnees/fins/` ; `4894137` et `4901110` (Boca – Gimnasia) de `donnees/m0/feuilles/` ;
  `4866251`, `4781403` et `4781405` de `donnees/m0e/feuilles/`. Sha1 dans `index.json`.
- `rangees-apres-prolongation.json` : les rangées de liste des 7 « After ET » (question 7 de B), telles quelles, avec la
  page d'où chacune vient.
- `rangee-4864666.json` : la rangée de liste de VPV Purmersteijn – Gemert, de `donnees/fins/resultats-KNVB.json`.

## Ce que les essais fabriquent (et disent)

- Le tableau du jour de 1 000 événements ou plus (et de 999) : des clones d'un événement enregistré.
- La réponse d'une seule compétition (le repli) : les événements enregistrés de sa ligue ESPN.
- Les refus et pannes d'ESPN (403, 429, 503, 400, réponse sans `events`).
- La fin S1 cohérente des rangées de liste (une rangée seule n'a pas de déroulé : S1 la dit incohérente), et une fin
  cohérente pour Vicenza – Catania (sa vraie feuille est incohérente).
- Les événements modifiés : autre compétition, autre jour, autre statut, autre score, clone, autre séance de tirs au
  but, autre adversaire.
