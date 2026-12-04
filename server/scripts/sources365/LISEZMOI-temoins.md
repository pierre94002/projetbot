# Témoins de la séance 1 et retour arrière 365Scores — mode d'emploi (lot 13 « T », 03/12/2026 ; retouché au lot « TW »)

Deux scripts, lancés par l'orchestrateur seulement, **après I1**, depuis `C:\Users\PC\CoteMaster\bac-a-sable\pistes\p-365\code` :
- `temoins-seance1.mjs` : les témoins T1 à T12 (annexe F.3), en lecture seule sur la copie d'I1 ;
- `retirer-365.mjs` : le retour arrière (§ 13.2 point 3, § 13.3) et son témoin (H.6).

Une commande à la fois, jamais pendant une passe de l'appli de Pierre, jamais avec un serveur de dev.
`retirer-365.mjs` ne sonde le port 4000 que si la base OU le runtime visés sont les vrais (hors de `bac-a-sable`) : il
refuse alors de tourner si quelque chose y répond (fermer CôteMaster d'abord). Sur les copies sous `bac-a-sable` (à blanc,
`--apply` sur la copie d'I1, `--temoin` : les étapes 5 à 7), ni sonde ni refus : l'appli de Pierre peut tourner
(Reprise 1). Les refus sous OneDrive et hors du bac restent. Il ne tue aucun processus.

## L'ordre des commandes

`<D1>` est le dossier laissé par I1 (`..\essais-tmp\i1Passe365-<horodatage>`), `<D1t>` celui d'I1 avec FotMob forcé.

1. I1, puis I1 avec FotMob forcé (le vrai rouge de T6) :
   ```
   node server/test/aides/enveloppe365.mjs i1Passe365
   node server/test/aides/enveloppe365.mjs i1Passe365 --temoin-fotmob
   ```
2. Les témoins (vert attendu) :
   ```
   node server/scripts/sources365/temoins-seance1.mjs --i1 <D1>
   ```
3. Les rouges connus, tous à la suite, chacun sur une copie de copie :
   ```
   node server/scripts/sources365/temoins-seance1.mjs --i1 <D1> --rouges --i1-temoin-fotmob <D1t>
   ```
   Un seul rouge : `--rouge T2`. Les noms avec un espace s'écrivent collés : `--rouge T1bis`, `--rouge T7bis`.
4. Le contrôle du gel (`controle-gel-essai3.cjs`) : à lancer par l'orchestrateur ; T5 ne fait que les deux empreintes.
5. Le retour arrière À BLANC sur la copie (rien n'est écrit ; copie sous le bac, l'appli de Pierre peut tourner) :
   ```
   node server/scripts/sources365/retirer-365.mjs --base <D1>\base\match-stats.db --runtime <D1>\runtime-apres
   ```
6. Le retour arrière POUR DE BON sur la copie (copie sous le bac, l'appli de Pierre peut tourner). La sauvegarde exigée
   est la source de l'enveloppe : la copie se refait avec I1 (pas de seconde copie de 3,4 Go sur un disque à 95 %) :
   ```
   node server/scripts/sources365/retirer-365.mjs --base <D1>\base\match-stats.db --runtime <D1>\runtime-apres --apply --sauvegarde C:\Users\PC\CoteMaster\bac-a-sable\mesure-365\magasin-2026-12-02.db
   ```
7. Son témoin, puis son rouge connu (deux fautes posées dans une copie du runtime : un fichier 365 laissé actif et un
   `round` laissé sur une entrée du calendrier ; copies seulement, l'appli de Pierre peut tourner) :
   ```
   node server/scripts/sources365/retirer-365.mjs --temoin --base <D1>\base\match-stats.db --runtime <D1>\runtime-apres
   node server/scripts/sources365/retirer-365.mjs --temoin --rouge --base <D1>\base\match-stats.db --runtime <D1>\runtime-apres
   ```
   Après l'étape 6, la copie d'I1 n'est plus « après I1 » : relancer les étapes 2 et 3 demande un I1 neuf.

## Ce qu'il faut lire

**temoins-seance1.mjs, au vert.**
- Une ligne par témoin : `vert`, `ROUGE` ou `non mesuré`, et la raison.
- Puis `trace :` : ce que le témoin a compté. Un vert sans trace, ou dont un compte exigé vaut 0, est écrit « non mesuré ».
- Puis jusqu'à 8 exemples `·` : les fautes.
- Puis la liste entière `-` de ce que le témoin met à part (ce ne sont pas des fautes, mais tout est nommé) :
  - **T1** : les reports « postponed », chacun avec sa trace (statut « postponed » envoyé par 365Scores et source
    d'après = 365scores ; sans cette trace, T1 est ROUGE, Reprise 1) ; et, depuis le lot TW, les « re-programmées par
    365Scores » : une entrée qui existait, non finie et sans score avant comme après, dont seuls `date` et `matchId`
    changent (hors `source`, `updatedAt`), de 7 jours au plus, et dont une entrée « scheduled » de 365Scores de la même
    affiche, dans le même sens, a été envoyée à la fusion à la nouvelle date. Tout autre déplacement (8 jours, sans
    entrée à la nouvelle date, à l'envers, avec un `round` changé) reste une faute « mise à jour hors source », avec la
    raison écrite après « pas une re-programmation : » ;
  - **T4** : les relances d'une adresse « manquant » dans la passe b, chacune UNE fois (le seuil de 15 ne compte que le
    reste : une adresse redemandée dans la seconde passe, un échec nouveau, une lecture ordinaire ; les adresses
    redemandées et les échecs nouveaux sont en exemples `·`) ;
  - **T7** : les paires faites par un nom approché (le calendrier garde « Man City », la rangée porte « Manchester City »).
    L'appariement est celui de la fusion : même championnat, jour ± 1, LES DEUX camps dans le même sens (par
    l'identifiant de club quand l'entrée et la rangée en ont un, sinon par le nom égal ou approché) ; jamais un seul camp
    (Port Vale n'est pas Portsmouth) ;
  - **T9** : les jours décalés de ± 1 jour, puis les clés sorties des comparables, par classe : (b) compétition absente
    de la liste du jour (une ligne par compétition et par jour), (c) clé périmée, (d) l'autre manche, (a) club hors de B.
    La trace compte chaque classe. ROUGE si les jours décalés passent 3 % des comparables, si la classe (b) passe 10 %,
    ou si moins de 99 % du reste est égal ; les clés non égales du reste sont les exemples `·`.
- T4 bis, T8, T8d et T12 sont « non mesuré » par construction : la raison nomme l'essai qui les couvre.
- Code de sortie : 1 si un témoin est ROUGE, 0 sinon, 2 si le script refuse de démarrer.

**temoins-seance1.mjs, aux rouges.**
- Une ligne par rouge : `a bien rougi`, `ROUGI EN PARTIE`, `N'A PAS ROUGI` ou `NON POSÉ`.
- Puis `posé :` : ce qui a été retouché, et où.
- Les 4 témoins « hors de ce script » ne comptent pas dans le code.
- Code de sortie : 3 si un rouge n'a pas rougi en entier, 0 sinon.
- Les copies de copie restent dans `..\essais-tmp\temoins-<horodatage>\rouge-*` :
  - `retouches.json` : les rangées touchées ;
  - les fichiers JSON retouchés.

**retirer-365.mjs, à blanc ou pour de bon.** Sept lignes numérotées, avec les comptes :
1. les rangées du magasin (par `controle`) ;
2. les résultats : tous ceux de 365Scores sont effacés (§ 13.3), ceux dont Pierre a corrigé le score compris ; ces
   derniers sont listés à part, une ligne `·` chacun : « score corrigé par Pierre, perdu au retrait : à ressaisir à la main
   si besoin », avec l'ancien score (365Scores) et le nouveau (Pierre) quand on les connaît ;
3. le calendrier : les entrées remises en « scheduled » et celles laissées ;
4. les paris et pronostics réglés sur ces matchs, listés un par un, rien n'est défait ;
5. les fichiers 365 rangés ;
6. les alertes ;
7. les repères des deux étapes 365 et leurs détails dans l'historique (relecture Fable B2) : une reprise refait une
   première passe depuis le 30/11.

Pour de bon, chaque point dit ensuite `fait :`. Un échec au point 1 ne retire rien et arrête tout.

**Sur la vraie base et le vrai runtime (séance 1 et après ; relecture Fable I5, 04/12).**
- Le `git revert` du commit de la séance efface ce script : tout retour arrière se lance AVANT le revert, serveur fermé.
- La copie de la piste refuse le vrai runtime (code 2 : « ni sous le bac à sable ni celui de ce code ») : lancer la copie
  du DÉPÔT, une fois le commit posé.
- **Retour arrière du code seul** (§ 13.2 point 3) : `--fichiers-seuls --runtime <runtime>`, à blanc puis `--apply`. Il
  ne fait que les points 5 à 7 : la base n'est pas ouverte (pas de `--base`, pas de `--sauvegarde`), match-results.json,
  le calendrier et les règlements ne sont ni lus ni touchés ; la première ligne le dit (« 1 à 4. … ni lus ni touchés »).
- **Retour arrière des données** (§ 13.3) : la commande complète, après une copie de la base, puis le revert.

**retirer-365.mjs --temoin.** Une ligne par vérification, avec sa trace :
- `magasin` : égal à la base d'avant I1 sur les colonnes d'avant, sans rangée manquante, en trop ou modifiée ;
- `fichiers 365 actifs` ;
- `alertes 365` ;
- `calendrier` : égal hors `source`, `updatedAt` et entrées créées ; depuis le lot TW, les entrées « laissées (vraies,
  venues de 365Scores) » sont comptées à part et listées `-` une par une : les re-programmations (la règle de T1 : seuls
  `date` et `matchId` changent, 7 jours au plus, l'entrée d'après porte la source 365scores à sa nouvelle date) et les
  reports (« scheduled » → « postponed », rien d'autre de changé, source 365scores). Un `round` changé reste une faute ;
- `résultats` ;
- `fichiers neufs inconnus` : tout fichier neuf de `runtime-apres` qui n'est ni un fichier 365 rangé ni
  `calibration-en-cours.json`, `controle-quotidien.json` ou `sante-fotmob.json`.

Code : 1 si une vérification est ROUGE. Au rouge, `a bien rougi` est attendu (code 0) : il faut que `fichiers 365 actifs`
ET `calendrier` rougissent (la faute « changée hors source : … (round) » sur l'entrée retouchée) ; le bilan dit lequel
des deux a rougi. Le magasin n'y est pas relu.
Les reports et re-programmations faits par 365Scores ne sont pas défaits par le retrait : le `calendrier` les montre
dans la liste des laissées, pas en faute ; tout autre changement hors source y est ROUGE, avec l'entrée en exemple.

## Place sur le disque
- Les témoins écrivent des copies JSON, sans jamais copier la base :
  - environ 20 Mo par fusion du calendrier ;
  - au plus 7 fusions avec `--rouges`.
- Les rouges des rangées ne copient que les rangées touchées.
- Le rouge du retrait copie le runtime, environ 35 Mo.
