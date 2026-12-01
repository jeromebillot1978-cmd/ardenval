# Filtre du chat et des noms (exigence CrazyGames)

Un seul module, partagé par le serveur et le navigateur : `public/shared/profanity.js`.

## Listes
- `EN_WORDS` / `EN_ROOTS` : anglais.
- `FR_WORDS` / `FR_ROOTS` : français (y compris expressions : « ta gueule », « nique ta mère »…).
- Les deux listes s'appliquent toujours, quelle que soit la langue du joueur.
- Mots : comparés mot à mot (pas de faux positifs : « Scunthorpe », « culture », « cones », « baisse »).
- Racines : cherchées à l'intérieur des mots (« jesuisunconnard »).
- Contournements détectés : accents, majuscules, chiffres et symboles (« sh1t », « b!tch »), lettres répétées (« fuuuuck »), lettres séparées (« f u c k », « s.a.l.o.p.e »), astérisques (« f*ck »), caractères invisibles.
- Un test vérifie qu'aucun texte du jeu (français et anglais) n'est pris pour une grossièreté.

## Où le filtre s'applique

| Contenu | Serveur (fait foi) | Navigateur |
|---|---|---|
| Messages du chat | masqués à l'envoi **et** à la lecture (anciens messages) | masqués avant l'envoi (avertissement) et à l'affichage |
| Liens, e-mails, téléphones, réseaux dans le chat | masqués | masqués |
| Nom de joueur (inscription, compte invité → compte) | refusé | refusé immédiatement |
| Pseudo CrazyGames | remplacé par « Seigneur » s'il est grossier | — |
| Nom de royaume (inscription, renommer) | refusé | refusé immédiatement |
| Nom de héros | refusé | refusé immédiatement |
| Nom et blason d'alliance | refusés | refusés immédiatement |
| Description d'alliance (création, réglages) | masquée | masquée à l'envoi et à l'affichage |
| Classement, alliances, hôtel des ventes, monde | noms masqués à la sortie (`scrubUGC`) | noms masqués à l'affichage |

## `disableChat` (réglage CrazyGames)
Quand CrazyGames coupe le chat (au démarrage ou en cours de partie) :
- le bouton Chat disparaît, et l'écran Chat affiche « Le chat est désactivé » ;
- plus aucune requête de chat n'est faite ;
- chaque requête envoie l'en-tête `X-Chat-Disabled: 1` : le serveur ne renvoie aucun message et refuse toute publication ;
- les descriptions d'alliance écrites par les joueurs sont masquées.

Test hors CrazyGames : ajouter `?disablechat=1` à l'adresse du jeu.
