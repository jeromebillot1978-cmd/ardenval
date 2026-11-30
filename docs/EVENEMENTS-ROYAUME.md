# Ardenval — Événements du Royaume

| Fichier | Rôle |
|---|---|
| `public/shared/content/kingdomEvents.js` | Contenu : 87 événements (30 communs, 15 militaires, 15 politiques, 20 des Brumes, 7 suites de décisions passées), 10 chaînes de 3 chapitres, 5 rangs de réputation, 10 bâtiments spéciaux, 12 emblèmes, 7 bannières, rythme |
| `server/services/royal.js` | Moteur : apparition, conditions, raretés, décisions, effets, conséquences cachées, chaînes, journal, vue |
| `public/js/royalEvents.js` | Fenêtre parchemin (illustration, choix, risques, récompenses, icônes), résultat, bouton 📜 |
| `public/js/views/chronicle.js` | Écran 📖 Chronique (9 onglets) |
| `tests/royal.test.js` | 8 tests |

## État sauvegardé (`state.royal`, dans le JSON du royaume)
`rep` (−100..100), `pending` (≤ 3 affaires, 24 h), `nextAt`, `chains` {id: {status, k}}, `scheduled` (chapitres à venir), `later` (conséquences cachées), `log` (200), `flags` (mémoire), `buildings`, `emblems`, `cosmetics`, `emblem`, `banner`, `recent`.

## Équilibrage
- Un événement toutes les 40 à 100 min (pas pendant le tutoriel ; au plus un rattrapé au retour). 18 % de chances de lancer une histoire en chapitres. Chapitre suivant 8 à 16 h après.
- Raretés : 70 % commun, 20 % rare, 9 % épique, 1 % légendaire (repli vers une rareté inférieure si rien n'est possible).
- Conditions : niveau, bâtiments, villageois, or, réputation, mémoire des décisions, régions découvertes, boss de région vaincus. Les suites de décisions passées ont un poids triple.
- Ressources en unités : 1 = 60 × 1,13^(niveau−1) ; cristal 0,8 × niveau.
- Réputation : Tyrannique (≤ −50) +15 % or, +5 % atk, −5 % prod · Craint (−49..−15) +8 % déf, +5 % or · Respecté · Admiré (≥ 25) +5 % prod, +10 % XP héros · Légendaire (≥ 65) +10 % prod et or, +5 % atk. Elle double le poids des issues « bonnes » ou « mauvaises » des conséquences.
- Conséquences cachées : 6 à 96 h plus tard, jamais révélées à l'avance.
