# Ardenval — Plan « niveau professionnel » (CrazyGames)

Plan d'exécution fichier par fichier. Les étapes 1 et 2 sont livrées en premier ; les étapes 3 et 4 suivent.
**Règle absolue :** aucune régression. Le démarrage direct, le tutoriel d'une minute, le coffre de 4 h, le cadeau quotidien, le menu « ☰ Plus » et l'onglet 📊 réservé à « jercat » restent intacts. La séparation reste propre : Vercel sans publicité, archive CrazyGames avec SDK.

## Étape 1 — Refonte graphique ✅ (livrée)
| Fichier | Rôle |
|---|---|
| `public/css/theme.css` (nouveau) | Palette Royaume des Brumes : bleu nuit, pierre sombre, or vieilli, ambre et braise. Textures procédurales (pierre taillée, bois vieilli, parchemin, métal brossé) en SVG `feTurbulence` intégré, sans fichier image. Cadres médiévaux à coins d'or pour les panneaux, cartes et fenêtres. Boutons bois et métal biseautés, barres de vie stylisées. |
| `public/js/art/mist.js` (nouveau) | Brume animée en arrière-plan : texture générée une seule fois, 3 calques déplacés par `transform` (accélération GPU, coût processeur quasi nul), pause quand l'onglet est caché. |
| `public/js/art/icons.js` (nouveau) | Icônes SVG multicouches (dégradés, reflets, ombres) pour les 15 bâtiments, 9 unités, 6 ressources et 14 lieux de carte, sur des médaillons cerclés d'or. |
| `public/js/art/creatures.js` (nouveau) | Portraits SVG des 28 ennemis, 10 boss, 6 titans et du Souverain. Générateur par archétype (humanoïde, bête, mort-vivant, golem, dragon…) avec une identité propre à chacun : couleurs, coiffe, yeux, armes, cornes. |
| `public/js/art/raster.js` (nouveau) | Conversion des icônes SVG en images mises en cache, pour la carte (canvas). |
| `views/kingdom.js`, `army.js`, `reports.js`, `map.js`, `world.js`, `main.js` | Remplacement des emoji par les icônes et portraits SVG : cartes, barre de ressources, rapports, carte du monde, titans. |

## Étape 2 — Game feel et audio ✅ (livrée)
| Fichier | Rôle |
|---|---|
| `public/js/fx.js` (nouveau) | Secousse d'écran, chiffres flottants, éclats de particules (poussière, étincelles, pièces), pluie de pièces vers la barre d'or. Tout passe par l'API Web Animations : `transform` et `opacity` uniquement. |
| `public/js/battleScene.js` (nouveau) | Combat animé avant chaque rapport. Les deux armées se font face avec portraits et barres de vie qui baissent manche par manche. Chiffres de dégâts, coups critiques avec secousse, capacités spéciales, bannière de victoire ou de défaite. On peut le passer d'un clic. |
| `public/js/chest.js` (nouveau) | Ouverture animée des coffres (gratuit, bonus, débutant, cadeau du jour) : le coffre tremble, le couvercle s'ouvre, des rayons de lumière tournent et des pièces jaillissent. |
| `public/js/audio/sfx.js` (nouveau) | Bruitages synthétisés : clics (bois et métal), marteau de construction, pièces, coups d'épée, coup critique, coffre, victoire, défaite, montée de niveau. |
| `public/index.html`, `main.js` | Bouton muet 🔊 / 🔇 toujours visible dans l'en-tête, mémorisé. Il coupe musique, ambiance, voix, bruitages et sons du mode action. |

## Étape 3 — Mode action et rythme (prochaine livraison)
| Fichier | Rôle |
|---|---|
| `server/services/retention.js`, `public/js/onboarding.js` | Nouvelle étape « Catacombes » juste après la première construction : le joueur découvre le mode plateforme avant la 2ᵉ minute. |
| `public/js/action/game.js` | Physique plus réactive : saut avec temps de grâce (*coyote time*) et mémorisation de l'appui (*jump buffer*), gravité variable, hitbox ajustées. Animations d'attaque, arrêt sur image à l'impact, recul. |
| `public/js/action/enemies.js` (nouveau) | Au moins 2 nouveaux ennemis au comportement distinct : chevalier à bouclier qui pare de face, chauve-souris en piqué sinusoïdal. Plus un boss de fin de niveau à patterns lisibles, avec télégraphie et phases. |
| `public/js/action/weapons.js` (nouveau) | Armes et compétences déblocables par le niveau du héros : épée, hache, lance, éclair, dash. |

## Étape 4 — Gameplay, équilibrage, contenu (prochaine livraison)
| Fichier | Rôle |
|---|---|
| `scripts/simulate-early.mjs` (nouveau) | Simulation automatique des 10 premières minutes pour détecter tout blocage ou attente frustrante. Les coûts et la production seront corrigés selon les résultats. |
| `public/shared/content/quests.js` | Nouvelle série de quêtes scénarisées. |
| `public/shared/content/events.js`, `server/services/events.js`, vue des événements | Événements à choix multiples : marchand ambulant, attaque de pillards, bénédiction des brumes. |
| `public/shared/gameData.js` | Nouveaux succès. |

## Contraintes techniques
- **Animations** : `transform` et `opacity` uniquement, `requestAnimationFrame` unique par moteur, pause quand l'onglet est caché, qualité adaptative déjà en place dans la vue isométrique.
- **Poids** : tout est vectoriel ou généré par le code, sans aucun fichier image ou son externe.
- **Tests** : la suite automatique (32 tests) et les captures PC et téléphone sont relancées à chaque étape.
