# 🏰 Ardenval — Le Royaume des Brumes

Jeu web de **gestion et de stratégie médiévale**, original, jouable directement dans le navigateur (PC et mobile).
Bâtissez votre cité, gérez quatre ressources, levez une armée, explorez une carte dans le brouillard, détruisez des camps de brigands, ralliez des villages et repoussez les raids — en temps réel.

- **Front-end** : HTML, CSS, JavaScript moderne (modules ES, aucune compilation)
- **Back-end** : Node.js + Express
- **Base de données** : **PostgreSQL Supabase** en ligne (Vercel) · **SQLite** intégré à Node en local (aucune installation)
- **Suivi en direct** : le navigateur interroge `/api/poll` toutes les 6 s (compatible serverless)
- **Deux dépendances** : `express`, `pg`
- **Hébergement** : prêt pour **Vercel** (`vercel.json` + `api/index.js`)

---

## 1. Démarrage rapide (3 commandes)

Prérequis : **Node.js 22** (22.13 ou plus récent) (vérifier avec `node -v`). Téléchargement : https://nodejs.org (version LTS).

```bash
cd ardenval
npm install
npm start
```

Ouvrez ensuite **http://localhost:3000** dans votre navigateur.

Au premier lancement, la base `data/ardenval.db` est créée automatiquement avec les données de démonstration :

| Accès | Identifiants |
|---|---|
| Jouer tout de suite | bouton **« ⚔️ Jouer immédiatement »** (compte invité, aucun formulaire) |
| Compte de démonstration (royaume déjà développé) | **demo** / **demo123** |
| Royaumes rivaux | 12 royaumes « bots » qui peuplent le classement et progressent seuls |

Autres commandes :

| Commande | Rôle |
|---|---|
| `npm run dev` | Relance automatique du serveur à chaque modification de fichier |
| `npm test` | 9 tests automatiques (API, règles, combat, raids, comptes) sur une base en mémoire |
| `npm run seed` | Recrée les données de démo manquantes (n'efface rien) |
| `PORT=8080 npm start` | Changer le port |

Pour **repartir de zéro** : arrêtez le serveur et supprimez les fichiers `data/ardenval.db*`.

Pour utiliser la base Supabase en local aussi : créez un fichier `.env` à partir de `.env.example`, puis lancez `node --env-file=.env server/index.js`.

---

## 2. Tutoriel de démarrage (joueur)

Un **tutoriel interactif** s'ouvre automatiquement à la première partie (bouton **❔** pour le relancer). Les grandes étapes :

1. **Ressources** — Bois 🪵, Pierre 🪨, Nourriture 🌾, Or 🪙 sont produits automatiquement, même hors-ligne (jusqu'à 8 h). La barre du haut montre le stock, la production par minute et le remplissage des entrepôts.
2. **Construire** — Onglet *Royaume* : améliorez la **Scierie** (quête 1), construisez la **Carrière** (quête 2). Les bâtiments ne peuvent dépasser l'**Hôtel de ville** que d'un niveau : améliorez-le régulièrement. Au niveau 5 de l'Hôtel de ville, vous obtenez un 2ᵉ chantier simultané.
3. **Population** — Les habitants paient l'impôt et deviennent vos soldats. Gardez la **nourriture nette positive**, sinon c'est la famine : les troupes désertent.
4. **Quêtes** — Suivez les 16 chapitres de la quête principale (récompenses généreuses) + 3 quêtes du jour renouvelées à minuit. Une pastille dorée signale une récompense à réclamer.
5. **Armée** — Construisez la **Caserne** : Paysans (niv. 1), Archers (niv. 2), Épéistes (niv. 3), Chevaliers (niv. 5). La **forge** améliore chaque unité de +10 % par niveau.
6. **Carte** — Explorez les cases « ? » voisines des terres connues : gisements à collecter (se régénèrent en 10 min), villages à rallier (or) ou annexer (combat), ruines à fouiller (trésor ou spectres), camps ennemis (niv. 1 à 5) à détruire. Avant chaque assaut, la fenêtre d'attaque compare votre puissance à celle de l'ennemi.
7. **Défense** — Des raids sont annoncés **2 minutes à l'avance** (bandeau rouge). Recrutez et montez votre **Mur d'enceinte** (+10 % défense/vie par niveau). Sans aucun soldat, le royaume est pillé.
8. **Marché** — Échangez vos surplus ; chaque niveau de Marché améliore le taux. Un marchand ambulant propose parfois une offre exceptionnelle de 3 minutes.
9. **Compte** — En invité, la partie est liée au navigateur. Menu ⚙️ → *Créer mon compte* pour la retrouver partout (progression conservée).

La sauvegarde est **automatique** : chaque action est enregistrée en base, l'état est resynchronisé toutes les 30 s, et la partie se recharge seule à la prochaine visite.

---

## 3. Arborescence détaillée

```
ardenval/
├── package.json                  Scripts npm, dépendances (express, pg), Node 22
├── vercel.json                   Configuration Vercel (fichiers statiques + fonction API)
├── .env.example                  Modèle des variables d'environnement (DATABASE_URL)
├── README.md                     Ce document
├── .gitignore
├── api/
│   └── index.js                  Point d'entrée Vercel : exporte l'application Express
├── data/                         Base SQLite locale (créée au premier lancement)
├── server/
│   ├── app.js                    Application Express : sécurité, statiques, API, erreurs
│   ├── index.js                  Démarrage local (npm start)
│   ├── db.js                     Deux moteurs (PostgreSQL / SQLite), schéma, transactions
│   ├── repo.js                   Toutes les requêtes SQL
│   ├── seed.js                   Données de démo, progression des bots, préparation de la base
│   ├── middleware/
│   │   └── auth.js               Authentification par jeton (en-tête Bearer)
│   ├── routes/
│   │   ├── auth.js               Invité, inscription, connexion, déconnexion, anti brute-force
│   │   ├── game.js               Toutes les actions de jeu
│   │   └── social.js             Classement, rapports, notifications, flux temps réel
│   ├── services/
│   │   ├── engine.js             Moteur : simulation du temps, bâtiments, armée, commerce, carte
│   │   ├── combat.js             Combat automatique par manches (volée + mêlée)
│   │   ├── events.js             Événements aléatoires et raids ennemis
│   │   ├── map.js                Génération procédurale de la carte, brouillard de guerre
│   │   ├── quests.js             Quêtes principales, quotidiennes, succès, statistiques
│   │   ├── kingdomStore.js       Charger → mettre à jour → agir → sauvegarder (atomique)
│   │   ├── view.js               État public envoyé au navigateur
│   │   └── accounts.js           Hachage scrypt, jetons, création de joueur
│   └── utils/
│       ├── rng.js                Aléatoire déterministe (cartes reproductibles), tirages pondérés
│       ├── errors.js             Erreurs métier lisibles par le joueur
│       └── async.js              Gestion des erreurs des routes asynchrones
├── public/
│   ├── index.html                Écran d'accueil, interface de jeu, modale, tiroir, tutoriel
│   ├── shared/                   Code commun serveur + navigateur
│   │   ├── gameData.js           Données : bâtiments, unités, ennemis, quêtes, succès, événements
│   │   └── rules.js              Formules pures : coûts, durées, production, puissance, score
│   ├── css/style.css             Thème médiéval, responsive PC/mobile, animations
│   └── js/
│       ├── main.js               Démarrage, navigation, rendu, minuteurs, suivi en direct, compte
│       ├── api.js                Client HTTP de l'API
│       ├── store.js              État client + interpolation des ressources
│       ├── ui.js                 Toasts, modale, formatage, coûts
│       ├── tutorial.js           Tutoriel interactif
│       └── views/
│           ├── kingdom.js        Bâtiments, chantiers, population, économie
│           ├── army.js           Recrutement, forge, démobilisation
│           ├── map.js            Carte, exploration, expéditions, fenêtre d'attaque
│           ├── quests.js         Quêtes principales et quotidiennes
│           ├── market.js         Échanges et marchand ambulant
│           ├── reports.js        Rapports de bataille détaillés
│           ├── achievements.js   Succès et statistiques
│           ├── ranking.js        Classement
│           └── _helpers.js       Formateurs partagés
└── tests/
    └── game.test.js              Tests automatiques (node:test)
```

---

## 4. Architecture et choix techniques

**Serveur autoritaire, calcul « paresseux ».** Aucun minuteur ne tourne par joueur. À chaque requête, `engine.update()` rattrape le temps écoulé depuis la dernière sauvegarde : production, fins de chantier (dans l'ordre chronologique, pour que la production change au bon moment), croissance, famine, événements et raids. C'est exact, très économe et ça fonctionne hors-ligne. Le navigateur ne fait qu'**interpoler** les compteurs pour l'animation ; il ne peut pas tricher.

**Règles partagées.** `public/shared/gameData.js` et `public/shared/rules.js` sont importés à la fois par Node et par le navigateur : une seule source de vérité pour les coûts, durées et formules. Pour équilibrer le jeu, il suffit de modifier ces deux fichiers.

**Persistance atomique.** L'état d'un royaume est stocké en JSON dans `kingdoms.state` (le score est dupliqué dans une colonne indexée pour le classement). `kingdomStore.withKingdom()` exécute chargement avec verrou (`SELECT … FOR UPDATE`) → mise à jour → action → succès → sauvegarde dans **une transaction** ; une action refusée n'altère rien.

**Deux bases, un seul code.** Le SQL est écrit pour PostgreSQL ; `server/db.js` le convertit automatiquement pour SQLite. Si `DATABASE_URL` est définie → Supabase ; sinon → fichier SQLite local. Sur Supabase, les tables sont rangées dans un schéma séparé `ardenval` (RLS activé, inaccessible via les clés publiques), sans toucher aux autres tables du projet.

**Suivi en direct.** Les hébergements serverless coupent les connexions longues : le navigateur interroge donc `/api/poll` toutes les 6 s (et juste après chaque action). Cette route fait avancer le royaume et renvoie les nouvelles notifications (raids, événements, fins de chantier), affichées en toasts. Les royaumes rivaux progressent sans minuteur, à l'ouverture du classement.

**Combat.** Manche 0 « Volée » (unités à distance uniquement), puis jusqu'à 8 manches de mêlée simultanée. Dégâts = Σ(effectif × attaque) × aléa ±15 %, répartis au prorata des PV de chaque pile, réduits par la défense `× 10 / (10 + déf)`. Les blessures partielles sont conservées. Le mur multiplie défense et vie des défenseurs.

**Optimisations.** Petit pool de connexions adapté au serverless, requêtes préparées en cache (SQLite, mode WAL), index sur score/rapports/notifications, purge automatique (50 rapports, 100 notifications par joueur). Côté client : délégation d'événements (un écouteur par vue), barre de ressources mise à jour sans re-rendu, minuteur global unique pour tous les comptes à rebours, re-rendu qui préserve les saisies en cours, onglets lourds (rapports, classement) chargés à la demande, `prefers-reduced-motion` respecté.

**Sécurité.** Mots de passe hachés avec scrypt + sel, comparaison en temps constant, jetons aléatoires de 192 bits, limitation des tentatives de connexion, validation de toutes les entrées côté serveur, échappement HTML systématique côté client, en-têtes de sécurité, taille des requêtes limitée.

---

## 5. API REST

Toutes les routes `/api/game/*` exigent `Authorization: Bearer <jeton>` et renvoient `{ state, result }`.

| Méthode | Route | Corps | Rôle |
|---|---|---|---|
| POST | `/api/auth/guest` | — | Crée un compte invité et son royaume |
| POST | `/api/auth/register` | `username, password, kingdomName?` | Inscription (ou conversion de l'invité connecté) |
| POST | `/api/auth/login` | `username, password` | Connexion |
| POST | `/api/auth/logout` | — | Déconnexion |
| GET | `/api/auth/me` | — | Joueur courant |
| GET | `/api/game/state` | — | État complet à jour |
| POST | `/api/game/build` | `building` | Construire / améliorer |
| POST | `/api/game/build/cancel` | `building` | Annuler (remboursement 80 %) |
| POST | `/api/game/villagers` | `count` | Accueillir des habitants |
| POST | `/api/game/recruit` | `unit, count` | Recruter des soldats |
| POST | `/api/game/dismiss` | `unit, count` | Démobiliser |
| POST | `/api/game/upgrade-unit` | `unit` | Forge |
| POST | `/api/game/trade` | `from, to, amount` | Échange au marché |
| POST | `/api/game/merchant` | — | Accepter l'offre du marchand |
| POST | `/api/game/explore` | `x, y` | Explorer une case |
| POST | `/api/game/map-action` | `x, y, action, army?` | `collect`, `attack`, `ally`, `annex`, `search` |
| POST | `/api/game/claim` | `kind (main/daily), id` | Réclamer une quête |
| POST | `/api/game/rename` | `name` | Renommer le royaume |
| POST | `/api/game/reset` | — | Recommencer une partie |
| GET | `/api/leaderboard` | — | Classement (top 50 + votre rang) |
| GET | `/api/reports` | — | 30 derniers rapports de bataille |
| GET | `/api/notifications` | — | Historique + nombre de non-lues |
| POST | `/api/notifications/read` | — | Tout marquer comme lu |
| GET | `/api/poll?after=ID` | — | État à jour + notifications plus récentes que `ID` |
| GET | `/api/health` | — | Santé du serveur |

---

## 6. Mise en ligne sur Vercel

Le projet est prêt pour Vercel : les fichiers de `public/` sont servis par le CDN, et toutes les routes `/api/*` passent par la fonction `api/index.js`.

1. **Base de données** — Le schéma `ardenval` est déjà créé dans le projet Supabase « Artisan Relance » (sinon, il est créé automatiquement au premier appel). Dans Supabase : bouton **Connect** → onglet **Transaction pooler** → copiez l'URI (port **6543**) et remplacez `[YOUR-PASSWORD]` par le mot de passe de la base.
2. **Vercel** — *Add New… → Project* → importez le dépôt GitHub `ardenval`. Framework : **Other**. Ne changez rien d'autre.
3. **Variable d'environnement** — avant de cliquer sur *Deploy* (ou ensuite dans *Settings → Environment Variables*, puis *Redeploy*) : `DATABASE_URL` = l'URI copiée à l'étape 1.
4. Ouvrez l'URL fournie par Vercel : la première requête crée le compte demo et les 12 rivaux. Vérification : `https://votre-url/api/health` doit afficher `"db":"postgres"`.

Sans `DATABASE_URL`, la fonction refuse de démarrer avec un message explicite (sur Vercel, un fichier SQLite serait effacé à chaque redémarrage).

Le jeu fonctionne aussi sur n'importe quel hébergeur Node classique (Render, Railway, VPS) : `npm start`, avec ou sans `DATABASE_URL`.

---

## 7. Personnaliser le jeu

| Je veux… | Fichier |
|---|---|
| Changer coûts, productions, durées, niveaux max | `public/shared/gameData.js` (`BUILDINGS`, `UNITS`) |
| Rendre le jeu plus rapide / plus lent | `public/shared/gameData.js` → `GAME` et `baseTime` |
| Ajouter une quête ou un succès | `public/shared/gameData.js` → `MAIN_QUESTS`, `DAILY_QUEST_POOL`, `ACHIEVEMENTS` |
| Ajouter un événement aléatoire | `RANDOM_EVENTS` + un `case` dans `server/services/events.js` |
| Modifier l'équilibre des combats | `server/services/combat.js` |
| Changer les couleurs / polices | variables `:root` de `public/css/style.css` |

---

## 8. Originalité

Ardenval est une création originale : univers, noms, textes, règles, formules, interface et icônes (emojis Unicode) ont été conçus pour ce projet. Il s'inspire seulement du **genre** des jeux de gestion médiévale, sans reprendre de nom, d'image, de musique, de texte ni de mécanique propriétaire d'un jeu existant.

Licence : MIT.
