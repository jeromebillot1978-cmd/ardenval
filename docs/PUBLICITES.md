# Vidéos récompensées (CrazyGames)

## Règle
- Les boutons 📺 restent visibles tant que CrazyGames autorise les pubs.
- Ils ne sont masqués que lorsque CrazyGames l'exige : en **Basic Launch**, les pubs sont désactivées et
  « There should not be rewarded ad buttons without effect » (https://docs.crazygames.com/requirements/ads/).

## Interrupteur de build
- `npm run build:crazygames` → `window.ARDENVAL_REWARDED = false` : **Basic Launch**, aucun bouton vidéo.
- `ARDENVAL_REWARDED=1 npm run build:crazygames` → **Full Launch**, boutons vidéo actifs.

Le SDK v3 n'offre aucune méthode officielle pour savoir à l'avance si les vidéos récompensées sont
autorisées : seuls `ad.hasAdblock()` et les codes d'erreur de `requestAd` existent. D'où l'interrupteur de build.

## Échec d'une vidéo (codes officiels de `adError`)
| Code | Message au joueur | Boutons |
|---|---|---|
| `adblock` | Désactivez le bloqueur puis réessayez | gardés |
| `unfilled` | Aucune vidéo pour le moment, réessayez dans quelques minutes | gardés |
| `adCooldown` | Une vidéo vient d'être proposée, réessayez plus tard | gardés |
| `other` / exception | La vidéo n'a pas pu être affichée, réessayez plus tard | gardés |
| `adsDisabled` | Vidéos indisponibles | **masqués pour la session** (filet de sécurité) |

Dans tous les cas : aucune récompense (le serveur ne crédite qu'après `adFinished`), rien n'est consommé,
le jeu continue, aucune erreur console.

## Code
- `public/js/platform/crazygames.js` : `adsAvailable`, `lastAdError`, événement `ads`.
- `public/js/rewards.js` : messages par code, `removeAdButtons()`.
- `public/js/main.js` : masquage immédiat + nouveau rendu quand CrazyGames renvoie `adsDisabled`.
- `scripts/build.mjs` : `ARDENVAL_REWARDED`.

# Confidentialité et conditions (exigence CrazyGames)
- `public/js/legal.js` : texte FR/EN, bandeau aux nouveaux joueurs (une fois, clé `ardenval_legal_ok`),
  fenêtre complète ; lien dans ⚙️ Compte et sur l'écran de connexion (`[data-legal]`).
- Réponse au portail : « In-game mention of Terms & Conditions and/or Privacy Policy » → **Yes**.
