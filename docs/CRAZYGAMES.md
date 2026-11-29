# Ardenval sur CrazyGames — guide de publication

## Fichier à téléverser
`npm run build:crazygames` produit `dist/ardenval-crazygames.zip`, environ 103 Ko compressés et 5 fichiers.
Il se téléverse sur le portail développeur CrazyGames, en type **HTML5**.
Le jeu appelle l'API en ligne `https://ardenval-dicu.vercel.app`. Le CORS est ouvert et l'authentification passe par jeton, sans cookie.

## Exigences couvertes
| Exigence CrazyGames | Mise en œuvre |
|---|---|
| SDK v3 | Chargé dans `index.html` ; `SDK.init()`, puis détection de l'environnement (`crazygames`, `local` ou `disabled`) |
| Chargement | `game.loadingStart()` au démarrage, `loadingStop()` quand le royaume est affiché |
| Gameplay | `gameplayStart()` / `gameplayStop()` : pendant les vidéos et quand l'onglet est caché |
| Moments de joie | `happytime()` : succès, niveau, coffre, victoire, fin du tutoriel |
| Publicités | Vidéos **récompensées uniquement**, toujours au choix du joueur, jamais pendant une action. Le son est coupé pendant la vidéo. |
| Bloqueur de pub | `adError` : aucune récompense, message clair, le jeu reste jouable |
| Boutons sans effet interdits | Un bouton vidéo n'apparaît que si la récompense est réellement disponible (plafond, délai) |
| Comptes | Connexion automatique au compte CrazyGames, jeton RS256 vérifié côté serveur avec la clé publique officielle. La partie invitée est rattachée. Pseudo et avatar CrazyGames. Pas de connexion externe ni de déconnexion. |
| Préférences | `muteAudio` coupe le son ; `disableChat` masque le chat |
| Liens externes et statistiques tierces | Aucun dans la version CrazyGames |

## Récompenses vidéo (plafonds quotidiens, contrôlés par le serveur)
| Récompense | Effet | Plafond |
|---|---|---|
| Doubler | Double la récompense d'une quête, dans les 2 minutes | 10 / jour |
| Coffre bonus | Ressources, cristal ou fer, objet possible | 6 / jour, toutes les 30 min |
| Accélérer | −50 % du temps restant d'un chantier ou d'une recherche, au plus 2 h | 8 / jour |
| Réanimer | Rend 60 % des pertes de la dernière défaite et soigne le héros, dans les 10 minutes | 5 / jour |
| Clé de donjon | Récompense immédiate des Catacombes et nouvel assaut sur le titan | 3 / jour |
| Production ×2 | Toutes les productions doublées pendant 30 min | 4 / jour |

## Premières minutes (mesurées automatiquement sur le site en ligne, téléphone)
| Étape | Temps mesuré |
|---|---|
| Royaume affiché | ~4 s (démarrage à froid du serveur) |
| Première récompense | ~7 s |
| Première bataille | ~24 s |
| Première énigme | ~28 s |
| Tutoriel terminé | ~31 s |

## Statistiques
Onglet **📊 Statistiques**, visible uniquement par le compte `jercat`.
Il affiche la rétention à J1, J7 et J30, les joueurs actifs par jour, la durée des sessions, l'entonnoir du tutoriel, les vidéos (demandées, récompensées, échouées, par type) et la progression des joueurs.
