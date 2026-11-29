# Ardenval v3 — Plan de développement

État au 29 novembre 2026. ✅ = livré dans le dépôt et testé · 🟡 = livré en version procédurale (voir limites) · ⏭️ = prochaine itération.

## Phase 1 — Économie et progression ✅
| Élément | État | Fichiers |
|---|---|---|
| 6 ressources (bois, pierre, nourriture, fer, or, cristal) | ✅ | `shared/gameData.js`, `shared/rules.js` |
| 15 bâtiments sur 30 niveaux, déblocage par l'Hôtel de ville, 3ᵉ chantier | ✅ | `gameData.js` |
| 9 unités (lanciers, mages, catapultes, Paladin et Griffon légendaires) | ✅ | `gameData.js`, `combat.js` |
| Arbre de recherche : 32 technologies, 4 branches | ✅ | `content/research.js`, `services/research.js`, `views/research.js` |
| Niveau maximum 100, contenu 50 → 100 (7 ennemis niv. 45–100) | ✅ | `rules.js`, `content/enemies.js` |
| Migration automatique v1 → v2 → v3 | ✅ | `engine.migrate` |

## Phase 2 — Héros ✅
Niveaux 1 → 100, 4 classes, 12 compétences de combat, 15 talents en 3 branches, 6 emplacements d'équipement, 5 raretés,
13 affixes, 8 artefacts, Forge (fabrication et recyclage), Taverne (4 héros recrutables), portrait SVG personnalisable.
Fichiers : `content/heroes.js`, `services/heroes.js`, `views/hero.js`, `js/portrait.js`.

## Phase 3 — Multijoueur ✅
Chat mondial et d'alliance, alliances (rangs, candidatures, dons), diplomatie (guerre, pacte, alliance), hôtel des ventes
(ressources et objets), attaques entre joueurs avec bouclier et sièges, 24 provinces disputées, titans mondiaux,
livraisons différées. Fichiers : `services/multiplayer.js`, `services/conquest.js`, `routes/world.js`, `views/world.js`,
`views/alliance.js`, `views/chat.js`, `views/market.js`. Tables créées sur Supabase (migration `ardenval_v3_multiplayer`).

## Phase 4 — Royaume vivant et immersion 🟡
Vue isométrique canvas : bâtiments en volumes ombrés qui grandissent aux niveaux 10 et 20, routes, habitants, rivière,
cycle jour/nuit réel, ombres selon le soleil, saisons, 6 météos, fumées, étincelles, éclairs, lucioles (`js/iso/kingdom.js`).
Musique générative selon l'écran, l'heure et les combats, ambiances, fanfares, voix des unités par synthèse vocale
(`js/audio/ambient.js`).
**Limite honnête :** tout est dessiné par le code, sans illustrations peintes. La qualité visuelle « Forge of Empires »
exige des sprites dessinés par un illustrateur (voir phase 6).

## Phase 5 — Contenu et longue durée de vie ✅
Questions : 109 fixes en 7 catégories + 9 générateurs dynamiques (`services/questgen.js`). Campagne de 30 chapitres jusqu'au
niveau 100, 41 succès, 12 hauts faits secrets, chronique du royaume, saisons réelles, événements mondiaux hebdomadaires,
bandes errantes à IA de contre-sélection visibles sur la carte, marche animée de l'armée, sièges avec brèche, 8 lieux secrets
par monde, réapparition des camps, Citadelle des Brumes (boss final, 3 phases, hebdomadaire).

## Phase 6 — Prochaines itérations ⏭️
1. **Graphismes peints** : remplacer les volumes procéduraux par des sprites isométriques (format atlas PNG/WebP par
   palier de niveau). Le moteur `iso/kingdom.js` est prêt : il suffit de remplacer `drawBuilding()` par `drawImage()`.
2. **Mode action** : appliquer l'apparence du héros (cape, armure) aux sprites du mode plateforme.
3. **Notifications push** (Web Push) pour les raids et les attaques entre joueurs.
4. **Modération du chat** : signalement, mots interdits, sourdine.
5. **Équilibrage en ligne** : tableau de bord des taux de victoire par niveau.
6. **Saisons classées** : remise à zéro trimestrielle du classement avec récompenses cosmétiques.

## Tests
`npm test` : 26 tests (14 d'origine + 12 pour la v3), sur SQLite et PostgreSQL.
