# Réponses enregistrées pour I1 (lot C-5, 03/12/2026)

Ce dossier (ses fichiers `index.json`, `liste-*.json`, `feuille-*.json`) et `../espn/2026112*.json.gz`,
`../espn/2026120*.json.gz` sont REJOUÉS par `server/test/aides/espion365.mjs` pendant les essais d'intégration
I1, I3 et I4 (lancés par `server/test/aides/enveloppe365.mjs`, jamais à la main). Les sous-dossiers `client/`,
`fins/`, `meta/` (et `../espn/porte/`) sont ceux des lots d'avant : ils ne font pas partie de ce relevé
(I3 et I4 lisent seulement `fins/game-4847395.json`, Holstein Kiel – Hoffenheim aux tirs au but).

## D'où ils viennent

- 365Scores : `source-365/donnees/fixtures-02-12` et `fixtures-trou` (scratchpad de la conception), relevés du
  03/12/2026 vers 03:21Z et 03:26Z. Recopiés par `essais-tmp/c5/copier-fixtures.cjs` de la piste. Chaque réponse
  garde son adresse exacte et son statut dans `index.json` (156 réponses : 8 listes, 148 feuilles).
- ESPN : `source-365/donnees/espn-tableaux/brut/20261129.json.gz`, `20261130`, `20261201` (le tableau de tous les
  championnats d'un jour, `soccer/all/scoreboard`).

## La réduction (ce qui n'est PAS là)

- Les listes des jours proches seulement : 30/11 au 06/12 (le 05/12 deux fois : `timezoneName=UTC` et
  `Etc/GMT-12`, le fuseau du matin). Les 42 listes « lointaines » du relevé (12,3 Mo) ne sont pas recopiées :
  I1 reçoit un 404 noté « manquant » pour les jours lointains (nature « introuvable » du client : ni refus ni
  panne, donc pas d'alerte source365) ; un « warn » du lointain est attendu dans I1.
- ESPN : 3 tableaux sur les 120 du brut. Celui du 02/12 n'existe pas (le brut s'arrête au 01/12) : dans I1, les
  matchs du 02/12 n'ont pas de contrôle ESPN (404 « manquant »), ils suivent la règle d'un ESPN muet.

## Comment l'espion trouve une réponse

- 365Scores : l'hôte, le chemin et les paramètres de la requête triés par nom (l'ordre des paramètres ne compte pas,
  leur valeur oui, `timezoneName` compris). Sans réponse enregistrée : 404, noté « manquant ».
- ESPN : `site/v2/sports/soccer/<slug>/scoreboard?dates=AAAAMMJJ`. `all` rend le tableau du jour ; un slug de ligue
  rend les seuls événements de cette ligue (uid `~l:<id>~`, id lu dans `competitions365.js`).
- Tout autre hôte est refusé sans requête et noté « refuse » (T6b : le relevé doit n'en avoir aucun).
