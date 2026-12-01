# Campagne de validation (étape 9)

Script : `scripts/qa/campaign.py <profil> [url]` (Playwright : Chromium, Firefox, WebKit).
Profils : `desktop-chrome`, `desktop-crazygames-960`, `desktop-firefox`, `android-pixel7`
(processeur ralenti ×4, réseau 4G), `android-pixel7-landscape`, `iphone13`, `iphone13-landscape`, `ipad`.

Pour chaque appareil, sur le site en ligne, avec un nouveau joueur en anglais :
chargement, tutoriel joué en entier (combat en mode action au clavier ou aux commandes tactiles),
royaume (amélioration), aventure (mode action, images/s, commandes, retraite), carte (toucher une
case, explorer), sauvegarde (rechargement de la page), chat (message normal + grossièreté + lien),
langue (aucun texte français visible) et erreurs JavaScript.

## Résultat final : 70 PASS · 2 WARNING · 0 FAIL (72 tests)

| Appareil | Chargement | Tutoriel | Royaume | Aventure | Carte | Sauvegarde | Chat | Anglais | Erreurs JS |
|---|---|---|---|---|---|---|---|---|---|
| Ordinateur Chrome 1280×720 | ✅ 6,7 s | ✅ | ✅ 61 i/s | ✅ 60 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |
| Ordinateur 960×540 (CrazyGames) | ✅ 4,8 s | ✅ | ✅ 61 i/s | ✅ 61 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |
| Ordinateur Firefox 1366×768 | ✅ 5,0 s | ✅ | ✅ 60 i/s | ✅ 61 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |
| Android Pixel 7 (CPU ×4, 4G) | ✅ 6,4 s | ✅ | ✅ 61 i/s | ✅ 61 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |
| Android Pixel 7 paysage | ✅ 5,9 s | ✅ | ✅ 61 i/s | ✅ 61 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |
| iPhone 13 | ✅ 5,7 s | ✅ | ✅ 61 i/s | ✅ 54 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |
| iPhone 13 paysage | ✅ 5,0 s | ✅ | ✅ 60 i/s | ⚠️ 31 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |
| iPad (7ᵉ gén.) paysage | ✅ 5,4 s | ✅ | ✅ 45 i/s | ⚠️ 20 i/s | ✅ | ✅ | ✅ | ✅ | ✅ 0 |

⚠️ Les deux avertissements viennent de Safari émulé sans carte graphique (WebKit headless) :
le canevas du mode action est agrandi par le processeur. Un vrai iPhone/iPad compose ce canevas sur
le GPU. Même à faible cadence, la physique reste juste (pas de temps fixe à 60 Hz). À confirmer sur un appareil réel.
