# Ardenval v3 — Architecture complète

> Document de référence de l'architecte principal. Il décrit **ce qui existe dans le dépôt**
> (et non une intention) : chaque section renvoie aux fichiers qui l'implémentent.

## 1. Vue d'ensemble

```
Navigateur (PC / mobile)                       Serveur Node 22 (Express)             Base de données
┌──────────────────────────────┐   HTTPS/JSON  ┌──────────────────────────────┐      ┌───────────────────────┐
│ index.html + css/style.css   │ ─────────────▶│ api/index.js (Vercel)        │      │ PostgreSQL (Supabase, │
│ js/main.js (routeur de vues) │◀───────────── │ server/app.js                │─────▶│ schéma « ardenval »)  │
│ js/views/*  (14 écrans)      │  polling 6 s  │ routes/ auth · game · social │      │  ou SQLite (local)    │
│ js/iso/*    (royaume isométr.)│              │        · world (multijoueur) │      │                       │
│ js/action/* (mode action)    │               │ services/* (règles métier)   │      │ players, kingdoms,    │
│ js/audio/*  (musique, voix)  │               │ shared/* (mêmes règles que   │      │ reports, notifications│
│ shared/*    (règles communes)│               │  le navigateur)              │      │ meta, chat, alliances,│
└──────────────────────────────┘               └──────────────────────────────┘      │ alliance_members,     │
                                                                                      │ alliance_requests,    │
                                                                                      │ diplomacy, auctions,  │
                                                                                      │ deliveries, battles_pvp│
                                                                                      └───────────────────────┘
```

* **Serveur autoritaire** : le navigateur n'envoie que des intentions (« construire la scierie »).
  Toute règle est vérifiée côté serveur ; les formules sont partagées (`public/shared/rules.js`)
  pour que l'affichage et le calcul soient identiques.
* **Simulation paresseuse** : aucun processus permanent (compatible serverless). À chaque requête,
  `engine.update()` rattrape le temps écoulé : production, chantiers, recherches, croissance,
  armées en marche, bandes errantes, événements, raids, saisons (plafond hors-ligne : 8 h).
* **Une transaction par action** (`kingdomStore.withKingdom`) : chargement verrouillé
  (`SELECT … FOR UPDATE`), mise à jour, action, quêtes/succès, sauvegarde, rapports, notifications.
* **Livraisons différées** (`deliveries`) : tout ce qu'un joueur donne à un autre (ventes de l'hôtel
  des ventes, dons d'alliance, récompenses du boss mondial) passe par une boîte aux lettres appliquée
  au prochain chargement du destinataire → jamais deux royaumes verrouillés pour un simple don.
  Seul le **combat entre joueurs** verrouille les deux royaumes (dans un ordre fixe : plus petit id d'abord).

## 2. Modèle de données

### 2.1 Tables

| Table | Rôle | Colonnes principales |
|---|---|---|
| `players` | comptes et invités | id, username, pass_hash, token, is_guest, is_bot |
| `kingdoms` | sauvegarde complète d'un royaume (JSON) | player_id, name, state, score, updated_at |
| `reports` / `notifications` | rapports de bataille, alertes | player_id, kind/type, title, data/message |
| `meta` | valeurs partagées | `market`, `worldBoss`, `territories`, `botsEvolvedAt` |
| `chat` | chat mondial et chat d'alliance | id, channel (`world` / `a:<id>`), player_id, author, text, created_at |
| `alliances` | alliances | id, name, tag, description, leader_id, open, created_at |
| `alliance_members` | membres et rangs | player_id (PK), alliance_id, rank (`leader`/`officer`/`member`), joined_at |
| `alliance_requests` | candidatures | alliance_id, player_id, created_at |
| `diplomacy` | relations entre alliances | a_id, b_id, status (`war`/`nap`/`ally`), since |
| `auctions` | hôtel des ventes | seller_id, kind (`res`/`item`), payload, price, status, buyer_id, expires_at |
| `deliveries` | boîte aux lettres | player_id, payload (ressources, objets), reason, created_at |

### 2.2 État d'un royaume (`kingdoms.state`, version 3)

```
level, xp                      progression 1 → 100
resources {wood, stone, food, iron, gold, crystal}
buildings {townhall, sawmill, quarry, farm, ironmine, crystalmine, houses, barracks,
           market, wall, academy, forge, tavern, magetower, workshop}
queue[]                        chantiers (2 à l'Hôtel de ville niv. 5, 3 au niv. 15)
research {id: niveau}, researchQueue (1 recherche à la fois)
army {peasant, archer, swordsman, spearman, knight, mage, catapult, paladin, griffin}
unitLevels {…}                 forge d'unités (+8 %/niv.)
hero {id, name, cls, level, xp, talents, equip, appearance, skillPoints, woundedUntil}
heroRoster[]                   héros recrutés en réserve (taverne)
inventory[]                    objets (rareté, emplacement, stats, effets)
map {seed, explored[], known[], tiles{}}, warbands[], marches[]
relics[], artefacts[], titles[], buffs[], caravans[]
quests: mainQuestIndex, sideClaimed[], daily, feats[], achievements[]
chronicle[]                    histoire du royaume (jalons datés)
pvp {shieldUntil, wins, losses, lastAttackAt}
```

Toute ancienne sauvegarde est migrée automatiquement (`engine.migrate`, v1 → v2 → v3) sans perte.

## 3. Mécaniques

### 3.1 Économie (6 ressources)
* **Bois** (Scierie), **Pierre** (Carrière), **Nourriture** (Ferme), **Fer** (Mine de fer),
  **Or** (impôt de l'Hôtel de ville + Marché), **Cristal** (Mine de cristal, ressource rare).
* Production `base × niv × 1,12^(niv−1)` × bonus (recherche, reliques, villages, saison, alliance,
  territoires, événements mondiaux). Entrepôt plafonné par l'Hôtel de ville (+ recherche).
* **Marché mondial** à prix dynamiques (offre/demande partagée, élasticité, tendance sinusoïdale).
* **Hôtel des ventes** entre joueurs : ressources et objets, prix en or, commission 5 %, 48 h.
* **Échanges** : dons de ressources entre membres d'une même alliance (taxe 10 %).
* **Caravanes** et routes commerciales vers les royaumes alliés PNJ.

### 3.2 Bâtiments (30 niveaux)
Hôtel de ville, Scierie, Carrière, Ferme, Mine de fer, Mine de cristal, Maisons, Caserne, Marché,
Rempart, Académie (recherche), Forge (objets + plafond d'entraînement), Taverne (héros),
Tour des mages (mages), Atelier de siège (catapultes). Niveau max de l'Hôtel de ville
= `min(30, 2 + ⌊0,4 × niveau du royaume⌋)`.

### 3.3 Recherche
Arbre de 32 technologies en 4 branches (Économie, Militaire, Exploration, Arcanes) avec
prérequis, niveau d'Académie requis, coûts croissants et effets permanents (production, entrepôt,
durées, stats par classe, coûts d'exploration, commission, déblocage des unités légendaires…).
Fichier : `public/shared/content/research.js`, logique `server/services/research.js`.

### 3.4 Armée et combat
* 9 unités : Paysan, Archer, Guerrier, Lancier, Cavalier, Mage, Catapulte, Paladin (légendaire),
  Griffon (légendaire). Triangle tactique : cavalerie ▶ tireurs ▶ infanterie ▶ cavalerie ;
  lanciers anti-cavalerie, mages perce-armure, catapultes anti-rempart.
* Combat automatique en manches : Volée (tireurs, mages, catapultes), Charge (cavalerie ×1,5),
  Mêlée ; capacités spéciales (souffle, drain, carapace, invocation, terreur, soin, ralliement…).
* **Sièges** : un château a un rempart (bonus défensif). Catapultes et mages le réduisent
  avant l'assaut ; le rapport détaille la brèche.
* **Rapports détaillés** : manche par manche, pertes, capacités, butin, brèche, compétences du héros.
* **IA ennemie** : les bandes errantes adaptent leur composition à votre armée (contre-sélection),
  ciblent le royaume quand le rempart est faible et se déplacent visiblement sur la carte.

### 3.5 Héros
Niveaux 1 → 100 (XP propre), 4 classes (Chevalier, Archère, Mage de bataille, Paladin), talents
(3 branches × 5 talents), compétences actives déclenchées en combat, 6 emplacements d'équipement
(arme, casque, armure, bouclier, amulette, artefact), inventaire de 40 objets, raretés
Commun → Rare → Épique → Légendaire → Artefact, forge et recyclage, apparence personnalisable
(portrait SVG : cape, armure, cheveux, barbe, blason). Taverne : jusqu'à 4 héros recrutés.

### 3.6 Carte
41 × 41 cases procédurales, brouillard de guerre, 7 biomes, 12 types de lieux + **lieux secrets**,
bandes ennemies errantes, armées en marche animées, réapparition des camps à un niveau adapté
(contenu infini jusqu'au niveau 100), citadelle de fin de jeu.

### 3.7 Questions
6 catégories (culture, histoire, géographie, informatique, sciences, logique), banque statique
**plus générateurs dynamiques** (calcul, suites, capitales, binaire/hexadécimal, symboles chimiques,
planètes, conversions) → questions jamais identiques. Récompense selon la difficulté, malus léger.

### 3.8 Quêtes et progression
Campagne en chapitres jusqu'au niveau 100, quêtes secondaires, quotidiennes, succès, **hauts faits**
(succès secrets), **chronique du royaume**, saisons réelles (printemps, été, automne, hiver) avec
bonus et contenu saisonnier, événements mondiaux tournants.

### 3.9 Multijoueur
Chat mondial et d'alliance, alliances (rangs, candidatures, dons), diplomatie (guerre, pacte de
non-agression, alliance), attaques entre joueurs (bouclier de protection, pillage plafonné),
territoires disputés partagés (24 provinces), boss mondial à vie partagée, classements
(joueurs, alliances, dégâts au boss mondial).

## 4. Interfaces
Écrans : Royaume (vue isométrique), Aventure, Héros, Armée, Recherche, Carte, Monde (territoires +
boss mondial), Alliance, Chat, Quêtes, Marché (+ hôtel des ventes), Rapports, Succès, Classement.
Barre de ressources (6), niveau/XP, saison et météo, notifications en direct.

## 5. Rendu et audio
* `public/js/iso/` : moteur isométrique canvas (tuiles losanges, bâtiments dessinés en volumes
  ombrés et agrandis selon le niveau, routes, habitants qui suivent les routes, rivière animée,
  fumées, torches, particules, ombres portées orientées selon l'heure, cycle jour/nuit réel,
  saisons, pluie/neige/brouillard/orage).
* `public/js/audio/` : musique générative (ambiance différente selon l'écran, l'heure et le combat),
  sons d'ambiance (oiseaux, vent, pluie, grillons), voix des unités (synthèse vocale du navigateur).

## 6. Sauvegarde et sécurité
Sauvegarde à chaque action + lecture toutes les 6 s ; aucune donnée de jeu dans le navigateur
(seulement le jeton et les préférences son/qualité). Mots de passe scrypt, jetons aléatoires,
RLS activée sans politique (seul le serveur accède), limites de débit, validation stricte des
entrées, texte du chat échappé à l'affichage.
