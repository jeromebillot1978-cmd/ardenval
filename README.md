# 🏰 Ardenval — Le Royaume des Brumes

Jeu web de **gestion, d'exploration et de stratégie médiévale**, original, jouable dans le navigateur (PC et mobile).
La Brume ronge les terres d'Ardenval : bâtissez votre cité, levez une armée menée par votre héros, explorez une grande carte procédurale, résolvez les énigmes des pierres runiques, terrassez les boss légendaires… et levez la Brume.

**En ligne :** https://ardenval-dicu.vercel.app — compte de démonstration **demo / demo123**, ou bouton « Jouer immédiatement ».

- **Front-end** : HTML, CSS, JavaScript moderne (modules ES, canvas, SVG animé — aucune compilation)
- **Back-end** : Node.js + Express
- **Base de données** : PostgreSQL Supabase en ligne · SQLite intégré à Node en local
- **Hébergement** : Vercel (`vercel.json` + `api/index.js`)

---

## Nouveautés v3 (novembre 2026)
- **Économie** : 6 ressources (fer et cristal en plus), 15 bâtiments sur 30 niveaux, niveau maximum 100.
- **Recherche** : 32 technologies en 4 branches (Académie).
- **Héros** : 4 classes, compétences, talents, équipement, inventaire, objets rares et artefacts, apparence personnalisable, taverne.
- **Armée** : lanciers, mages, catapultes, Paladin et Griffon légendaires ; sièges avec brèche dans les remparts.
- **Multijoueur** : chat mondial et d'alliance, alliances, diplomatie, hôtel des ventes, attaques entre joueurs, territoires et titans.
- **Royaume vivant** : vue isométrique avec habitants, saisons, météo et cycle jour/nuit réels.
- **Immersion** : musique dynamique, ambiances sonores et voix des unités.
- **Contenu** : questions générées à la volée, campagne de 30 chapitres, hauts faits secrets, chronique du royaume, bandes errantes, lieux secrets, Citadelle des Brumes.

Documentation détaillée : [docs/ARCHITECTURE-V3.md](docs/ARCHITECTURE-V3.md) · [docs/PLAN-DEVELOPPEMENT.md](docs/PLAN-DEVELOPPEMENT.md)

## 1. Contenu du jeu

| Système | Contenu |
|---|---|
| 🗺️ **Carte du monde** | 41 × 41 = 1 681 cases générées pour chaque joueur, brouillard de guerre, exploration case par case. Terrains : plaines, forêts, collines, montagnes, lacs, rivières, déserts (coût d'exploration selon le relief). |
| 📍 **Lieux** | ~66 gisements, 53 camps de brigands, 28 ruines, 21 villages neutres, 25 mines, 12 donjons à 3 salles, 8 châteaux ennemis, 4 royaumes alliés, 10 repaires de boss, 45 Pierres des énigmes, 20 trésors cachés |
| ⚔️ **Armée** | Paysans, Archers, Guerriers, Cavaliers + **Héros** (stats et aura selon le niveau). Triangle tactique, forge sur 20 niveaux |
| 👹 **Bestiaire** | **20 ennemis** (+ milice villageoise) et **10 boss** dotés de 2 capacités chacun parmi 10 (invocation, drain de vie, souffle, carapace, régénération, assauts multiples, perce-armure, fureur, terreur, renvoi) |
| ❓ **Énigmes** | **64 questions** : culture générale (20), histoire (17), stratégie (13), logique (14), 3 niveaux de difficulté. Bonus si juste, petit tribut si faux |
| 📜 **Quêtes** | **33 quêtes** : 15 chapitres scénarisés, 10 secondaires à récompenses uniques (reliques, titres), 8 quotidiennes (3 par jour) |
| 🏺 **Reliques** | 13 objets légendaires aux bonus permanents (boss, donjons, quêtes) |
| 🎁 **Événements** | **25 événements** : 3 marchands itinérants, 2 invasions + déserteurs, 4 trésors, 4 festivals (bonus temporaires), 8 catastrophes (inondation, sécheresse, séisme, tempête, incendie, épidémie, rats, hiver précoce), 3 bonnes nouvelles |
| 💰 **Économie** | Marché à **prix dynamiques partagés entre tous les joueurs**, historique des cours, commission dégressive ; ambassades, **routes commerciales** et **caravanes** vers les royaumes alliés ; mines et vassaux à revenus permanents |
| 🏰 **Cité** | Ville dessinée en SVG animé : bâtiments à 4 apparences selon le niveau, échafaudages, habitants et soldats qui marchent, fumée, drapeaux, moulin, nuages, rivière, **jour / crépuscule / nuit** (fenêtres éclairées) |
| 🎮 **Mode action** | Ruines, donjons, châteaux ennemis et repaires de boss se jouent aussi en **action-plateforme gothique en vue de côté** : votre héros court, saute, frappe à l'épée et lance des haches. Niveaux générés (fosses à pics, corniches, chandelles à briser, cœurs, pièces, viande), 10 types de monstres, champion du château, **10 combats de boss** à motifs d'attaque (charge, bond et onde de choc, souffle de feu, invocations, drain, rugissement, bouclier). Clavier + commandes tactiles, musique et sons synthétisés. Aucune perte de soldats ; en cas d'échec, le héros est blessé 3 min |
| ⭐ **Progression** | Niveaux **1 à 50** (XP : construire, explorer, combattre, énigmes, quêtes), cadeau à chaque niveau, 22 succès, classement |

---

## 2. Démarrage local

Prérequis : **Node.js 22** (22.13 ou plus récent).

```bash
npm install
npm start          # http://localhost:3000  (base SQLite locale créée automatiquement)
npm test           # 14 tests automatiques
```

Pour utiliser Supabase en local : copier `.env.example` en `.env`, puis `node --env-file=.env server/index.js`.

---

## 3. Arborescence

```
ardenval/
├── api/index.js                      Point d'entrée Vercel (exporte l'app Express)
├── vercel.json, package.json, .env.example
├── server/
│   ├── app.js / index.js             Application Express / démarrage local
│   ├── db.js / repo.js               PostgreSQL ou SQLite / requêtes SQL
│   ├── seed.js                       Compte demo, 12 royaumes rivaux, préparation de la base
│   ├── data/questions.js             64 énigmes AVEC réponses (jamais envoyées au navigateur)
│   ├── services/
│   │   ├── worldgen.js               Génération procédurale (bruit, rivières, lieux, armées)
│   │   ├── combat.js                 Combat automatique (phases, triangle, capacités de boss, donjons)
│   │   ├── engine.js                 Temps, bâtiments, armée, héros, carte, migration des sauvegardes
│   │   ├── events.js                 25 événements aléatoires et raids
│   │   ├── quests.js                 Quêtes, XP, niveaux, succès, récompenses
│   │   ├── riddles.js                Énigmes (tirage, vérification, bonus/malus)
│   │   ├── market.js                 Marché dynamique partagé
│   │   ├── view.js                   État public filtré par le brouillard
│   │   ├── kingdomStore.js           Charger → mettre à jour → agir → sauvegarder (transaction + verrou)
│   │   └── accounts.js               Comptes, mots de passe (scrypt), jetons
│   ├── routes/ (auth, game, social)  API REST
│   └── middleware/auth.js, utils/    Authentification, aléatoire, erreurs
├── public/
│   ├── index.html, css/style.css
│   ├── shared/                       Règles communes serveur + navigateur
│   │   ├── gameData.js               Bâtiments, unités, héros, terrains, lieux, reliques, succès
│   │   ├── rules.js                  Formules : coûts, production, bonus, puissance, progression 1→50
│   │   └── content/                  enemies.js (20 + 10 boss) · quests.js (33) · events.js (25)
│   └── js/
│       ├── main.js, api.js, store.js, ui.js, tutorial.js
│       ├── views/                    city (cité SVG) · kingdom · army · map (canvas) · quests · market · reports · achievements · ranking
│       └── action/                   Mode action-plateforme
│           ├── level.js              Génération des niveaux (tuiles, fosses, corniches, monstres)
│           ├── game.js               Moteur : physique, héros, IA des monstres et des boss, HUD
│           ├── sprites.js            Dessin au code (décors gothiques, héros, monstres, 10 boss)
│           ├── audio.js              Sons et musique synthétisés (Web Audio)
│           └── index.js              Fenêtre plein écran, clavier, commandes tactiles
└── tests/game.test.js
```

---

## 4. Algorithmes

**Génération de la carte** (`worldgen.js`). Deux cartes de bruit de valeur lissé sur 3 octaves (altitude, humidité). Les seuils sont pris par **percentiles** (≈ 9 % de lacs, 13 % de collines, 8 % de montagnes) pour des mondes équilibrés quelle que soit la graine. Les rivières descendent depuis les hauteurs vers la case voisine la plus basse jusqu'à un lac ou au bord. Les lieux sont placés selon leur distance au château : **niveau d'une case = 1 + (distance − 1) × 2,5**, de 1 au centre à 50 aux confins. Les boss sont placés près de leur niveau minimal, sur leur terrain de prédilection (le Kraken dans un lac, le Dragon en montagne…). Le monde est déterministe : il n'est **pas stocké** ; seul l'état des cases modifiées l'est (≈ 4 Ko par royaume).

**Composition des ennemis.** Chaque lieu vise une puissance : `0,45 × puissance attendue(niveau)` × multiplicateur (camp 1, mine 0,9, salles de donjon 0,55 / 0,7 / 0,9, château 1,4, boss 1). Le générateur choisit 1 à 3 types d'ennemis adaptés au lieu et au niveau, puis calcule les effectifs.

**Puissance.** `effectif × √(attaque × vie × (1 + défense/10))`, cohérente avec la loi de Lanchester appliquée par le moteur de combat : deux armées de même puissance s'équilibrent.

**Combat** (`combat.js`). Manche 0 « Volée » (tireurs seuls), manche 1 « Charge » (cavalerie +50 %), puis mêlée (10 manches, 16 contre un boss). Dégâts répartis au prorata des PV adverses, multipliés par le triangle tactique (cavalerie ▶ tireurs ×1,5 ; tireurs ▶ infanterie ×1,25 ; infanterie ▶ cavalerie ×1,35 ; héros ▶ boss ×1,25), réduits par `10 / (10 + défense)`. Les blessures partielles sont conservées. Un boss blessé le reste ; les salles de donjon vaincues aussi.

**Progression 1 → 50.** XP pour le niveau suivant : `60 × niveau^1,3` (≈ 200 000 XP au total). Hôtel de ville max. : `2 + 0,4 × niveau` (20 au niveau 45). Puissance attendue : `17 × niveau^1,7`. La table complète est affichée dans l'onglet Succès.

**Équilibrage vérifié par simulation** (40 combats par cas, joueur « typique » de même niveau) :

| Niveau | Camp | Château ennemi | Donjon (3 salles) |
|---|---|---|---|
| 10 | 100 % de victoires, ~20 % de pertes | 100 %, ~47 % de pertes | 100 %, ~25 % |
| 30 | 100 %, ~26 % | 100 %, ~45 % | 100 %, ~54 % |
| 50 | 100 %, ~25 % | 100 %, ~51 % | 100 %, ~32 % |

Boss : dangereux à niveau égal (15 à 75 % de pertes ; Dragon et Sorcière ~70 %), nettement plus abordables 5 à 10 niveaux plus tard.

**Marché.** Prix en or pour 100 unités, communs à tous les joueurs (table `meta`). Tendance sinusoïdale (cycles de 2 à 4 h, ±18 %) ; chaque échange déplace le prix d'un facteur `e^(quantité / 25 000)` ; retour vers la tendance (demi-vie ~10 min) ; commission de 20 % à 4 %.

**Énigmes.** La question est tirée à la première ouverture et mémorisée sur la case. Une seule tentative. Récompense : `ressources × difficulté (1 ; 1,8 ; 3) × (1 + 0,25 × niveau)` + XP. Malus : 5 % d'une ressource (plafonné).

**Mode action.** Le serveur ouvre une session à usage unique (`action-start`) avec la graine du niveau, les forces du héros et le bestiaire du lieu ; le navigateur génère et fait jouer le niveau ; `action-end` valide le résultat (session connue, une seule fois, durée minimale plausible : 10 s ruines, 25 s donjon/château, 12 s boss) puis applique les mêmes récompenses qu'une victoire (pièces ramassées plafonnées). Forces : héros PV `100 + 6 × (niveau − 1)`, dégâts `10 × (1 + 0,09 × (niveau − 1))` + reliques ; monstres et boss × `(1 + 0,09 × (niveau du lieu − 1))`. Les blessures infligées à un boss restent (jusqu'à 60 %).

Commandes : ← → / Q D pour bouger, Espace / Z / ↑ pour sauter, J / X pour frapper, K / C pour lancer une hache (1 ♥), Échap pour la pause.

**Sauvegardes.** Calcul paresseux du temps écoulé (hors-ligne plafonné à 8 h), transaction + verrou de ligne par joueur, migration automatique des parties de la version 1 (bâtiments, armée, ressources et succès conservés ; nouvelle grande carte offerte).

---

## 5. API (extraits)

Toutes les routes `/api/game/*` exigent `Authorization: Bearer <jeton>` et renvoient `{ state, result }`.

| Méthode | Route | Corps |
|---|---|---|
| POST | `/api/game/explore` | `x, y` |
| POST | `/api/game/map-action` | `x, y, action, payload` — actions : `collect`, `attack`, `ally`, `annex`, `search`, `embassy`, `route`, `caravan` (`{give, qty}`), `riddle-open`, `riddle-answer` (`{answer}`), `action-start`, `action-end` (`{runId, won, retreat, kills, gold, bossDamage}`). Pour `attack`/`annex` : `payload = { army: {…}, hero: true }` |
| GET / POST | `/api/game/market` | — / `res, side (buy/sell), qty` |
| POST | `/api/game/build`, `/build/cancel`, `/recruit`, `/dismiss`, `/upgrade-unit`, `/villagers`, `/hero/rename`, `/merchant`, `/claim` (`kind: main/side/daily`, `id`), `/rename`, `/reset` | |
| GET | `/api/poll?after=ID`, `/api/leaderboard`, `/api/reports`, `/api/notifications` | |

---

## 6. Mise en ligne (Vercel + Supabase)

1. Variable `DATABASE_URL` dans Vercel → Settings → Environment Variables : adresse **Transaction pooler** (port 6543) de Supabase.
2. Chaque `git push` sur `main` redéploie automatiquement.
3. Vérification : `/api/health` doit afficher `"db":"postgres"`.

Les tables vivent dans le schéma `ardenval` (RLS activé, inaccessible via les clés publiques).

---

## 7. Personnaliser

| Je veux… | Fichier |
|---|---|
| Coûts, productions, unités, héros, reliques | `public/shared/gameData.js` |
| Ennemis, boss et capacités | `public/shared/content/enemies.js` (+ effets dans `server/services/combat.js`) |
| Quêtes et scénario | `public/shared/content/quests.js` |
| Événements | `public/shared/content/events.js` + `server/services/events.js` |
| Énigmes | `server/data/questions.js` |
| Difficulté globale | `rules.expectedPower` et `worldgen.enemyTargetPower` |

Ardenval est une création originale : univers, noms, textes, règles, illustrations et algorithmes ont été conçus pour ce projet, sans reprendre d'élément protégé d'un jeu existant. Licence : MIT.
