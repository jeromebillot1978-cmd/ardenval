# Ardenval — Système d'exploration (carte du monde)

Objectif : faire de la carte une raison majeure de revenir jouer chaque jour.

## Fichiers

| Fichier | Rôle |
|---|---|
| `public/shared/content/regions.js` | Données partagées : 6 régions, `regionOf(x, y)`, 6 boss de région, 11 lieux uniques (dont 2 légendaires), 9 événements de carte (dont 2 secrets), paliers d'exploration, éclaireurs |
| `server/services/exploration.js` | Logique serveur : calque déterministe, éclaireurs, événements, lieux, boss, boss voyageur, trésors du jour, journal, paliers, conquête des régions, vues |
| `server/services/engine.js` | Hooks : `beforeExplore` / `afterExplore` dans `explore()`, `tickExploration` dans `update()` |
| `server/services/view.js` | `publicMap` ajoute les calques ; `publicState.exploration` = HUD + écran |
| `server/routes/game.js` | `POST /api/game/explo/{event,landmark,region-boss,daily-boss,treasure}` |
| `server/services/retention.js` | Vidéo récompensée `scouts` (+15 éclaireurs, 4/jour, CrazyGames uniquement) |
| `public/js/views/map.js` | Rendu : teinte et frontières de régions, brouillard dynamique, indices, marqueurs, HUD, fiche mobile, panneaux et fenêtres |
| `public/js/views/exploration.js` | Nouvel écran « 🧭 Exploration » (menu ☰ Plus) |
| `tests/exploration.test.js` | 12 tests |

## Données sauvegardées (`state.exploration`, dans le JSON du royaume — aucune migration SQL)

```js
{
  scouts, scoutsAt,          // éclaireurs (max 30, +1 / 4 min)
  lastSeen, returnBonus,     // récompense de retour après ≥ 20 h
  landmarks: { [case]: { doneAt, count, lockedUntil, quiz, army } },
  bosses: { [région]: { kills, killedAt, wounds, escort } },
  events: [{ id, type, i, lvl, expires }], nextEventAt,
  journal: [{ at, icon, text, region }],   // 120 entrées max
  milestones: [5, 10, …], regionsSeen: [...], regionsDone: [...],
  daily: { day, boss: { id, lvl, i, done, wounds, escort }, treasures: [i,i,i], found: [], hidden, hiddenFound },
}
```

Les mondes existants ne changent pas : le calque (lieux, repaires) utilise une graine dérivée (`seed ^ 0x1a9d3a7`) et évite les lieux et secrets existants.

## Équilibrage

- Unité de ressource : `60 × 1,13^(niveau−1)` (≈ butin d'un petit camp) ; cristal : `0,8 × niveau` (min. 3).
- Boss des Plaines : niveau 3, distance 2–3 (visible dès le départ), puissance ≈ 39 → battable juste après le tutoriel (5 archers + héros ≈ 154).
- Boss suivants : 16 (Forêts), 20 (Marais), 26 (Montagnes), 34 (Cendres), 42 (Gelées) ; réapparition 72 h.
- Événements : un toutes les 12–25 min (3 actifs max, durée 3 h) + 15 % de rencontre en explorant une case vide.
- Rencontres secrètes (Licorne, Roi Fantôme) : poids 0,6 et 0,8 sur ≈ 88, à partir du niveau 5.
- Lieux légendaires : 1 Forteresse Titan et 1 Arbre-Monde par monde.
- Conquête d'une région : 85 % explorés + boss vaincu.
