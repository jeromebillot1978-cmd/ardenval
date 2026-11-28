/**
 * ============================================================================
 *  Quêtes : 15 principales (scénario), 10 secondaires, 8 quotidiennes (33)
 * ============================================================================
 *  Objectifs (goals) — tous doivent être remplis :
 *   { type: 'building', target: 'sawmill', value: 2 }   niveau d'un bâtiment
 *   { type: 'units',    target: 'peasant', value: 10 }  effectif possédé
 *   { type: 'stat',     target: 'battlesWon', value: 1 } compteur cumulé
 *   { type: 'level',    value: 8 }                       niveau du royaume
 *   { type: 'power',    value: 5000 }                    puissance militaire
 *   { type: 'forge',    value: 10 }                      meilleur niveau de forge
 *  Récompenses : ressources, xp, relic (relique unique), title (titre unique).
 * ============================================================================
 */

export const MAIN_QUESTS = [
  { id: 'm1', chapter: 'I', title: 'Les premières fondations',
    story: 'Le vieux régent vous remet les clés d’Ardenval. « La Brume avance, Sire. Il nous faut du bois pour tenir l’hiver. »',
    goals: [{ type: 'building', target: 'sawmill', value: 2 }], reward: { wood: 120, stone: 60, xp: 60 } },
  { id: 'm2', chapter: 'II', title: 'Pierre sur pierre',
    story: 'Des maçons venus du sud proposent leurs bras. Encore faut-il une carrière.',
    goals: [{ type: 'building', target: 'quarry', value: 1 }], reward: { stone: 150, gold: 50, xp: 80 } },
  { id: 'm3', chapter: 'III', title: 'Greniers pleins',
    story: 'Un peuple affamé ne se bat pas. Agrandissez les champs.',
    goals: [{ type: 'building', target: 'farm', value: 3 }], reward: { food: 250, gold: 60, xp: 100 } },
  { id: 'm4', chapter: 'IV', title: 'Une garde pour le royaume',
    story: 'Des brigands rôdent sur les routes. Le régent exige une caserne et une milice.',
    goals: [{ type: 'building', target: 'barracks', value: 1 }, { type: 'units', target: 'peasant', value: 10 }], reward: { food: 200, gold: 120, xp: 150 } },
  { id: 'm5', chapter: 'V', title: 'Au-delà des murs',
    story: 'Votre héros, Ser Aldwin, se porte volontaire pour guider les éclaireurs dans la Brume.',
    goals: [{ type: 'stat', target: 'tilesExplored', value: 10 }], reward: { food: 250, gold: 150, xp: 180 } },
  { id: 'm6', chapter: 'VI', title: 'Premier sang',
    story: 'Un camp de brigands pille les fermes voisines. Il est temps de frapper.',
    goals: [{ type: 'stat', target: 'battlesWon', value: 1 }], reward: { gold: 250, wood: 200, xp: 220 } },
  { id: 'm7', chapter: 'VII', title: 'La voix des pierres',
    story: 'Les éclaireurs parlent de pierres gravées qui posent des questions aux voyageurs. Prouvez votre sagesse.',
    goals: [{ type: 'stat', target: 'riddlesSolved', value: 1 }], reward: { gold: 300, xp: 260 } },
  { id: 'm8', chapter: 'VIII', title: 'Le seigneur grandit',
    story: 'Votre renommée se répand. Les seigneurs voisins commencent à vous observer.',
    goals: [{ type: 'level', value: 8 }, { type: 'building', target: 'townhall', value: 4 }], reward: { wood: 500, stone: 500, gold: 300, xp: 350 } },
  { id: 'm9', chapter: 'IX', title: 'La voix des villages',
    story: 'Les hameaux libres hésitent entre la peur et l’espoir. Gagnez-les à votre cause.',
    goals: [{ type: 'stat', target: 'villages', value: 2 }], reward: { gold: 600, food: 400, xp: 500 } },
  { id: 'm10', chapter: 'X', title: 'Les entrailles de la terre',
    story: 'Sous les collines dorment des mines et des donjons oubliés. La Brume en sort-elle ?',
    goals: [{ type: 'stat', target: 'minesTaken', value: 1 }, { type: 'stat', target: 'dungeonsCleared', value: 1 }], reward: { stone: 1200, gold: 800, xp: 900 } },
  { id: 'm11', chapter: 'XI', title: 'La Brume s’épaissit',
    story: 'Les récoltes noircissent aux frontières. Fortifiez la capitale avant la tempête.',
    goals: [{ type: 'level', value: 15 }, { type: 'building', target: 'townhall', value: 7 }, { type: 'building', target: 'wall', value: 6 }], reward: { wood: 3000, stone: 3000, gold: 1500, xp: 1500 } },
  { id: 'm12', chapter: 'XII', title: 'Le premier monstre',
    story: 'Une créature légendaire terrorise la région. Seule une armée aguerrie peut l’abattre.',
    goals: [{ type: 'stat', target: 'bossesKilled', value: 1 }], reward: { gold: 4000, food: 3000, xp: 2500 } },
  { id: 'm13', chapter: 'XIII', title: 'Alliances et serments',
    story: 'Seul, aucun royaume ne vaincra la Brume. Scellez une alliance avec un royaume voisin.',
    goals: [{ type: 'stat', target: 'alliesMade', value: 1 }, { type: 'level', value: 22 }], reward: { gold: 6000, xp: 3500 } },
  { id: 'm14', chapter: 'XIV', title: 'Le trône vacillant',
    story: 'Un seigneur ennemi a pactisé avec la Brume. Prenez son château.',
    goals: [{ type: 'stat', target: 'castlesConquered', value: 1 }], reward: { gold: 10000, stone: 8000, xp: 6000 } },
  { id: 'm15', chapter: 'XV', title: 'La Sorcière des brumes',
    story: 'Tout désigne Ysmeria. Abattez-la et la Brume se lèvera enfin sur Ardenval.',
    goals: [{ type: 'stat', target: 'boss_witch', value: 1 }], reward: { gold: 30000, wood: 20000, stone: 20000, food: 20000, xp: 20000, relic: 'crown' } },
];

export const SIDE_QUESTS = [
  { id: 's1', title: 'Cartographe du roi', desc: 'Explorez 60 cases de la carte.',
    goals: [{ type: 'stat', target: 'tilesExplored', value: 60 }], reward: { gold: 1500, xp: 1200, relic: 'compass' } },
  { id: 's2', title: 'La route de l’or', desc: 'Réalisez 15 transactions au marché ou par caravane.',
    goals: [{ type: 'stat', target: 'trades', value: 15 }], reward: { gold: 1200, xp: 800, relic: 'scales' } },
  { id: 's3', title: 'Sage parmi les sages', desc: 'Résolvez 15 énigmes.',
    goals: [{ type: 'stat', target: 'riddlesSolved', value: 15 }], reward: { gold: 2500, xp: 2000, title: 'le Sage' } },
  { id: 's4', title: 'Chasseur de primes', desc: 'Détruisez 10 camps de brigands.',
    goals: [{ type: 'stat', target: 'campsDestroyed', value: 10 }], reward: { gold: 3000, food: 2000, xp: 2500, title: 'Fléau des brigands' } },
  { id: 's5', title: 'Le maître de la forge', desc: 'Améliorez une unité au niveau 10 de forge.',
    goals: [{ type: 'forge', value: 10 }], reward: { stone: 4000, gold: 3000, xp: 3000, title: 'Maître-forgeron' } },
  { id: 's6', title: 'Prospérité', desc: 'Amenez l’Hôtel de ville au niveau 10.',
    goals: [{ type: 'building', target: 'townhall', value: 10 }], reward: { wood: 8000, stone: 8000, food: 8000, xp: 4000 } },
  { id: 's7', title: 'Baron des profondeurs', desc: 'Possédez 5 mines.',
    goals: [{ type: 'stat', target: 'minesTaken', value: 5 }], reward: { gold: 5000, xp: 4000, title: 'Baron des mines' } },
  { id: 's8', title: 'Bouclier du royaume', desc: 'Repoussez 5 raids ennemis.',
    goals: [{ type: 'stat', target: 'raidsRepelled', value: 5 }], reward: { stone: 6000, xp: 3000, title: 'le Rempart' } },
  { id: 's9', title: 'Explorateur des abîmes', desc: 'Nettoyez 5 donjons.',
    goals: [{ type: 'stat', target: 'dungeonsCleared', value: 5 }], reward: { gold: 8000, xp: 6000, title: 'Plongeur des abîmes' } },
  { id: 's10', title: 'Une armée de légende', desc: 'Atteignez 15 000 de puissance militaire.',
    goals: [{ type: 'power', value: 15000 }], reward: { gold: 15000, xp: 10000, title: 'le Conquérant' } },
];

/** Quêtes du jour : 3 tirées au sort chaque jour. `n` = objectif, `counter` = statistique du jour. */
export const DAILY_QUEST_POOL = [
  { id: 'd_upgrade',  title: 'Chantiers du jour',  desc: 'Lancez {n} améliorations de bâtiments.', counter: 'upgrades',          n: 3,  reward: { wood: 300, stone: 200, xp: 150 } },
  { id: 'd_recruit',  title: 'Sergent recruteur',  desc: 'Recrutez {n} soldats.',                  counter: 'unitsRecruited',    n: 20, reward: { food: 400, gold: 150, xp: 150 } },
  { id: 'd_explore',  title: 'Éclaireur du jour',  desc: 'Explorez {n} cases.',                    counter: 'tilesExplored',     n: 5,  reward: { gold: 200, food: 200, xp: 200 } },
  { id: 'd_battle',   title: 'Gloire au combat',   desc: 'Remportez {n} batailles.',               counter: 'battlesWon',        n: 2,  reward: { gold: 350, xp: 250 } },
  { id: 'd_collect',  title: 'Récolte sauvage',    desc: 'Collectez {n} gisements.',               counter: 'resourcesCollected', n: 2, reward: { wood: 200, stone: 200, food: 200, xp: 150 } },
  { id: 'd_trade',    title: 'Jour de foire',      desc: 'Réalisez {n} transactions.',             counter: 'trades',            n: 3,  reward: { gold: 300, xp: 150 } },
  { id: 'd_riddle',   title: 'Esprit vif',         desc: 'Résolvez {n} énigmes.',                  counter: 'riddlesSolved',     n: 2,  reward: { gold: 400, xp: 300 } },
  { id: 'd_villager', title: 'Terre d’accueil',    desc: 'Accueillez {n} nouveaux habitants.',     counter: 'villagersRecruited', n: 10, reward: { food: 400, xp: 100 } },
];
