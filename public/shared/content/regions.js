/**
 * ============================================================================
 *  ARDENVAL — Exploration : régions, lieux uniques, événements de carte,
 *  boss de région, rencontres rares et paliers d'exploration
 * ============================================================================
 *  Données partagées (serveur + navigateur). Aucune réponse « secrète » ici :
 *  les tirages aléatoires et les résultats sont calculés par le serveur.
 *
 *  Récompenses (champ `reward` / effets d'événement / first / completion) :
 *   ressources en UNITÉS (wood, stone, food, iron, gold : 1 unité ≈ 60 × 1,13^(niv−1),
 *   soit le butin d'un petit camp ; crystal : 1 unité ≈ 0,8 × niveau), item: 'rare'|'epic'|'legendary', relic: id, buff: { title, icon,
 *   mods, minutes }, hero: { name, cls }, title: '…', scouts: n, xp: n,
 *   artefact: id.
 * ============================================================================
 */

/* -------------------------------------------------------------------------- */
/*  Régions (le monde 41×41 est découpé autour du château)                     */
/* -------------------------------------------------------------------------- */
export const REGIONS = {
  plains: {
    name: 'Plaines Royales', icon: '🌾', color: '#d9c25a', tint: 'rgba(255,230,140,.06)', levels: [1, 15],
    ambiance: 'Les champs dorés entourent le château. Les brigands y rançonnent les voyageurs, mais la terre reste généreuse.',
    enemies: ['brigand', 'cutthroat', 'crossbow', 'militia', 'wolf'], resource: 'food',
    completion: { title: 'Protecteur des Plaines', relic: 'plough', gold: 10 },
  },
  forest: {
    name: 'Forêts des Brumes', icon: '🌲', color: '#4f9a5a', tint: 'rgba(60,140,80,.10)', levels: [16, 35],
    ambiance: 'Des chênes millénaires noyés dans une brume éternelle. Les loups y chassent en meute et les sorcières y murmurent.',
    enemies: ['wolf', 'bear', 'spider', 'cultist', 'swampwitch'], resource: 'wood',
    completion: { title: 'Gardien des Brumes', relic: 'axe', crystal: 5 },
  },
  mountains: {
    name: 'Hautes Montagnes', icon: '⛰️', color: '#9aa3ad', tint: 'rgba(170,180,200,.10)', levels: [16, 45],
    ambiance: 'Pics escarpés, mines oubliées et forteresses de géants. Le vent y siffle des légendes de nains disparus.',
    enemies: ['troll', 'golem', 'mercenary', 'berserker', 'runeguard'], resource: 'iron',
    completion: { title: 'Seigneur des Cimes', relic: 'chisel', iron: 3 },
  },
  frost: {
    name: 'Terres Gelées', icon: '❄️', color: '#9fd3f2', tint: 'rgba(170,220,255,.12)', levels: [16, 50],
    ambiance: 'Un désert de glace où rôdent des géants de givre. Les cristaux y poussent comme des fleurs.',
    enemies: ['frostgiant', 'wraith', 'mistknight', 'stormarcher', 'golem'], resource: 'crystal',
    completion: { title: 'Briseur de Glace', relic: 'shield', crystal: 8 },
  },
  ashes: {
    name: 'Désert des Cendres', icon: '🏜️', color: '#e0893a', tint: 'rgba(240,130,60,.10)', levels: [16, 50],
    ambiance: 'Dunes noires et ruines brûlées par un ancien dragon. Les caravanes y bravent la chaleur et les pillards montés.',
    enemies: ['raider', 'warlord', 'elitearcher', 'wyvern', 'blackknight'], resource: 'gold',
    completion: { title: 'Maître des Cendres', relic: 'ledger', gold: 6 },
  },
  swamp: {
    name: 'Marais Sombres', icon: '🐸', color: '#7a8a4a', tint: 'rgba(90,110,40,.13)', levels: [16, 45],
    ambiance: 'Eaux noires, nécropoles englouties et feux follets. Les morts n’y reposent jamais tout à fait.',
    enemies: ['ghoul', 'skeleton', 'wraith', 'swampwitch', 'lich'], resource: 'stone',
    completion: { title: 'Purificateur des Marais', relic: 'chalice', crystal: 6 },
  },
};
export const REGION_ORDER = ['plains', 'forest', 'swamp', 'mountains', 'ashes', 'frost'];

/**
 * Région d'une case : anneau central (≤ 6 cases) = Plaines Royales ; au-delà,
 * 5 secteurs angulaires autour du château (sens horaire depuis le nord).
 */
export function regionOf(x, y, size = 41) {
  const c = Math.floor(size / 2);
  const dx = x - c, dy = y - c;
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 6) return 'plains';
  let a = Math.atan2(dx, -dy) * 180 / Math.PI; // 0 = nord, 90 = est
  if (a < 0) a += 360;
  if (a < 72) return 'frost';
  if (a < 144) return 'ashes';
  if (a < 216) return 'swamp';
  if (a < 288) return 'forest';
  return 'mountains';
}

/* -------------------------------------------------------------------------- */
/*  Boss de région (un par région ; le premier est affrontable tout de suite)   */
/* -------------------------------------------------------------------------- */
export const REGION_BOSSES = {
  plains:    { id: 'rb_plains', portrait: 'boss:bandit', name: 'Brennoc le Rançonneur', level: 3, dist: 3, base: { atk: 9, def: 5, hp: 120 }, abilities: ['enrage'], escort: 'brigand',
    lore: 'Le chef des brigands des Plaines a juré de piller votre château avant l’hiver.',
    first: { title: 'Fléau des Rançonneurs', hero: { name: 'Brennoc le Repenti', cls: 'ranger', level: 4 }, item: 'rare', gold: 8 } },
  forest:    { id: 'rb_forest', portrait: 'boss:wolflord', name: 'Fenrak, Seigneur-loup', level: 16, dist: 7, base: { atk: 50, def: 35, hp: 1200 }, abilities: ['summon', 'multi'], escort: 'wolf',
    lore: 'Son hurlement fait trembler les chênes. La meute le suit jusqu’à la mort.',
    first: { title: 'Dompteur de Loups', relic: 'axe', item: 'epic', crystal: 5 } },
  swamp:     { id: 'rb_swamp', portrait: 'boss:hydra', name: 'L’Hydre des Marais', level: 20, dist: 9, base: { atk: 55, def: 40, hp: 2000 }, abilities: ['regen', 'multi'], escort: null,
    lore: 'Chaque tête tranchée en fait repousser deux. Seul le feu… ou une armée entière en vient à bout.',
    first: { title: 'Tueur d’Hydre', hero: { name: 'Isolde des Marais', cls: 'battlemage', level: 18 }, item: 'epic', crystal: 8 } },
  mountains: { id: 'rb_mountains', portrait: 'boss:giant', name: 'Gorvak, Géant des Cimes', level: 26, dist: 11, base: { atk: 80, def: 50, hp: 2600 }, abilities: ['pierce', 'enrage'], escort: 'troll',
    lore: 'Il lance des rochers grands comme des maisons sur quiconque ose gravir ses pics.',
    first: { title: 'Vainqueur du Géant', relic: 'horn', item: 'legendary', iron: 3 } },
  ashes:     { id: 'rb_ashes', portrait: 'boss:dragon', name: 'Ignaroth, Dragon de Cendre', level: 34, dist: 14, base: { atk: 90, def: 60, hp: 2200 }, abilities: ['breath', 'armor'], escort: null,
    lore: 'Le désert entier est né de son souffle. Ses écailles valent un royaume.',
    first: { title: 'Pourfendeur de Dragon', relic: 'dragonscale', artefact: 'ar_hoard', crystal: 7 } },
  frost:     { id: 'rb_frost', portrait: 'boss:frostqueen', name: 'Hrimvald, Reine du Givre', level: 42, dist: 17, base: { atk: 75, def: 55, hp: 2400 }, abilities: ['fear', 'regen', 'breath'], escort: 'frostgiant',
    lore: 'Son trône de glace domine les Terres Gelées. Les géants s’agenouillent devant elle.',
    first: { title: 'Briseur de la Reine', hero: { name: 'Hrimvald repentie', cls: 'paladin', level: 40 }, artefact: 'ar_aegis', crystal: 12 } },
};
export const REGION_BOSS_RESPAWN_HOURS = 72;

/* -------------------------------------------------------------------------- */
/*  Lieux uniques (calque d'exploration, généré à part : mondes existants intacts) */
/* -------------------------------------------------------------------------- */
/**
 * action : 'fight' (combat), 'quiz' (énigme difficile), 'offer' (payer pour
 * une faveur), 'search' (fouille risquée).
 * respawnHours : null = lieu unique ; sinon le lieu se régénère.
 */
export const LANDMARKS = {
  forgotten_ruins: { name: 'Ruines oubliées', icon: 'ruins', rarity: 'commun', action: 'search', respawnHours: 24, levelMult: 1,
    lore: 'Des colonnes brisées d’un empire dont personne ne se souvient. Sous les dalles, quelque chose brille encore.',
    reward: { item: 'rare', gold: 1, xp: 1 }, risk: 0.3 },
  mage_tower: { name: 'Tour du Mage', icon: 'wizardtower', rarity: 'rare', action: 'quiz', respawnHours: 48, levelMult: 1.2,
    lore: 'Le vieux mage Elduin n’ouvre sa porte qu’aux esprits vifs. Sa bibliothèque recèle des secrets d’arcane.',
    reward: { buff: { title: 'Savoir d’Elduin', icon: '📖', mods: { researchTime: -0.3, riddle: 0.5 }, minutes: 240 }, crystal: 1, xp: 1.5 } },
  abandoned_village: { name: 'Village abandonné', icon: 'abandoned', rarity: 'commun', action: 'search', respawnHours: 24, levelMult: 0.8,
    lore: 'Les portes battent au vent. Les habitants ont fui la Brume en laissant greniers et forges derrière eux.',
    reward: { food: 2, wood: 2, iron: 1, xp: 1, pop: 10 }, risk: 0.2 },
  mist_temple: { name: 'Temple des Brumes', icon: 'temple', rarity: 'rare', action: 'offer', respawnHours: 72, levelMult: 1.3,
    lore: 'Les prêtres voilés vénèrent la Brume elle-même. Une offrande d’or attire leur bénédiction… ou leur colère.',
    cost: { gold: 3 }, reward: { buff: { title: 'Bénédiction des Brumes', icon: '🌫️', mods: { prod: 0.25, explore: -0.3 }, minutes: 360 }, scouts: 15, xp: 1.5 } },
  bandit_hideout: { name: 'Repaire des brigands', icon: 'camp', rarity: 'commun', action: 'fight', respawnHours: 12, levelMult: 1.1,
    lore: 'Le coffre de la bande déborde du butin des caravanes. Ils ne le céderont pas sans se battre.',
    reward: { gold: 3, item: 'rare', xp: 1.5 } },
  ancient_mine: { name: 'Mine ancienne', icon: 'ancientmine', rarity: 'rare', action: 'fight', respawnHours: 48, levelMult: 1.25,
    lore: 'Creusée par un peuple disparu, elle mène à des filons de cristal pur gardés par des golems.',
    reward: { crystal: 4, iron: 3, xp: 2 } },
  cursed_forest: { name: 'Forêt maudite', icon: 'cursedforest', rarity: 'rare', action: 'search', respawnHours: 48, levelMult: 1.3,
    lore: 'Les arbres y ont des visages. On raconte qu’un artefact y attend celui qui ne fuit pas.',
    reward: { item: 'epic', wood: 4, xp: 2 }, risk: 0.45 },
  necropolis: { name: 'Nécropole', icon: 'necropolis', rarity: 'épique', action: 'fight', respawnHours: 72, levelMult: 1.6,
    lore: 'La cité des rois morts. Leurs tombeaux renferment des reliques que les vivants ont oubliées.',
    reward: { relicChance: 0.5, item: 'epic', gold: 4, xp: 3 } },
  forgotten_sanctuary: { name: 'Sanctuaire oublié', icon: 'sanctuary', rarity: 'épique', action: 'offer', respawnHours: null, levelMult: 1.2,
    lore: 'Une source lumineuse au cœur des ronces. Elle exauce un vœu, une seule fois.',
    cost: { crystal: 1 }, reward: { title: 'Élu du Sanctuaire', relicChance: 1, xp: 3 } },
  titan_fortress: { name: 'Forteresse Titan', icon: 'titanfort', rarity: 'légendaire', action: 'fight', respawnHours: 168, levelMult: 2.2, legendary: true,
    lore: 'Bâtie par des géants avant l’aube des hommes. Celui qui la soumet entre dans la légende.',
    reward: { title: 'Conquérant des Titans', artefactChance: 1, item: 'legendary', crystal: 8, xp: 5 } },
  world_tree: { name: 'Arbre-Monde', icon: 'worldtree', rarity: 'légendaire', action: 'quiz', respawnHours: null, levelMult: 1.5, legendary: true,
    lore: 'Ses racines plongent dans toutes les régions à la fois. Il ne parle qu’une fois à chaque royaume.',
    reward: { artefact: 'ar_worldtree', title: 'Ami de l’Arbre-Monde', crystal: 10, xp: 5 } },
};
/** Nombre de lieux par région et lieux privilégiés. */
export const REGION_LANDMARKS = {
  plains: ['forgotten_ruins', 'abandoned_village', 'bandit_hideout', 'mist_temple'],
  forest: ['cursed_forest', 'mage_tower', 'bandit_hideout', 'forgotten_sanctuary', 'abandoned_village'],
  swamp: ['necropolis', 'cursed_forest', 'forgotten_ruins', 'mist_temple'],
  mountains: ['ancient_mine', 'mage_tower', 'forgotten_ruins', 'necropolis'],
  ashes: ['forgotten_ruins', 'bandit_hideout', 'ancient_mine', 'mist_temple'],
  frost: ['ancient_mine', 'forgotten_sanctuary', 'necropolis', 'mage_tower'],
};

/* -------------------------------------------------------------------------- */
/*  Événements de carte à choix multiples                                      */
/* -------------------------------------------------------------------------- */
/**
 * Chaque choix : label, hint (risque affiché), cost (payé d'avance),
 * outcomes [{ p, text, effects }] — p = probabilité (somme = 1).
 * effects : ressources (× niveau ; négatif = perte), item, relic, buff,
 * hero, title, scouts, xp, fight: { mult } (combat contre un groupe local).
 */
export const MAP_EVENTS = {
  merchant: { name: 'Marchand itinérant', icon: '🐫', weight: 14,
    text: 'Un marchand aux mules chargées de soieries vous salue. « Mes prix sont honnêtes… presque. »',
    choices: [
      { label: 'Acheter une arme mystère', hint: 'objet garanti', cost: { gold: 4 }, outcomes: [{ p: 0.75, text: 'Une lame finement ouvragée !', effects: { item: 'rare' } }, { p: 0.25, text: 'Une pièce de maître, digne d’un roi !', effects: { item: 'epic' } }] },
      { label: 'Échanger du bois contre du fer', hint: 'sans risque', cost: { wood: 3 }, outcomes: [{ p: 1, text: 'Marché conclu.', effects: { iron: 2.5 } }] },
      { label: 'Le dévaliser', hint: 'risque 40 % : ses gardes', outcomes: [{ p: 0.6, text: 'Ses gardes s’enfuient : la marchandise est à vous.', effects: { gold: 5, item: 'rare' } }, { p: 0.4, text: 'Ses gardes ripostent !', effects: { fight: { mult: 0.9 }, gold: 2 } }] },
      { label: 'Le laisser passer', hint: 'aucune conséquence', outcomes: [{ p: 1, text: 'Il vous souhaite bonne route.', effects: { xp: 0.3 } }] },
    ] },
  refugees: { name: 'Réfugiés', icon: '🧳', weight: 12,
    text: 'Une colonne de familles fuit la Brume. Les enfants ont faim, les vieillards ne marchent plus.',
    choices: [
      { label: 'Les accueillir au château', hint: 'coûte de la nourriture, gagne des habitants', cost: { food: 3 }, outcomes: [{ p: 0.85, text: 'Ils vous jurent fidélité et s’installent.', effects: { pop: 12, villagers: 10, xp: 1 } }, { p: 0.15, text: 'Parmi eux, un vétéran : il rejoint votre compagnie !', effects: { villagers: 8, hero: { name: 'Gauthier le Vétéran', cls: 'knight' } } }] },
      { label: 'Leur donner des vivres', hint: 'petite dépense, réputation', cost: { food: 1.5 }, outcomes: [{ p: 1, text: 'Ils prient pour votre royaume.', effects: { buff: { title: 'Gratitude du peuple', icon: '🙏', mods: { gold: 0.15 }, minutes: 120 }, xp: 0.8 } }] },
      { label: 'Les renvoyer', hint: 'aucun coût, mauvaise réputation', outcomes: [{ p: 1, text: 'Ils repartent sous la pluie…', effects: { buff: { title: 'Mauvaise réputation', icon: '😠', mods: { gold: -0.1 }, minutes: 60 } } }] },
    ] },
  ambushed_caravan: { name: 'Caravane attaquée', icon: '🔥', weight: 12,
    text: 'Des pillards encerclent une caravane de marchands. Les cris montent du chemin.',
    choices: [
      { label: 'Charger les pillards', hint: 'combat — gros butin si victoire', outcomes: [{ p: 1, text: 'Vos troupes fondent sur les pillards !', effects: { fight: { mult: 1 }, gold: 4, item: 'rare' } }] },
      { label: 'Négocier leur départ', hint: 'risque 30 %', cost: { gold: 3 }, outcomes: [{ p: 0.7, text: 'Les pillards prennent l’or et s’en vont. Les marchands vous récompensent.', effects: { iron: 3, stone: 3 } }, { p: 0.3, text: 'Ils empochent l’or… et attaquent quand même !', effects: { fight: { mult: 0.8 } } }] },
      { label: 'Attendre et piller les restes', hint: 'risque 50 % : rien à récupérer', outcomes: [{ p: 0.5, text: 'Vous récupérez des marchandises abandonnées.', effects: { wood: 3, food: 3 } }, { p: 0.5, text: 'Il ne reste que des cendres.', effects: {} }] },
    ] },
  ancient_treasure: { name: 'Ancien trésor', icon: '💎', weight: 10,
    text: 'Un coffre de fer rouillé dépasse de la terre, couvert de runes à moitié effacées.',
    choices: [
      { label: 'Forcer la serrure', hint: 'risque 35 % : piège', outcomes: [{ p: 0.65, text: 'Le coffre cède : un trésor !', effects: { gold: 6, crystal: 1.5 } }, { p: 0.35, text: 'Un piège à aiguilles ! Votre héros est blessé.', effects: { wound: true, gold: 1 } }] },
      { label: 'Déchiffrer les runes', hint: 'sans risque, butin moyen', outcomes: [{ p: 0.8, text: 'Les runes indiquent un compartiment secret.', effects: { crystal: 2, xp: 1 } }, { p: 0.2, text: 'Les runes révèlent une relique oubliée !', effects: { relicChance: 1 } }] },
      { label: 'Le rapporter au château', hint: 'lent mais sûr', outcomes: [{ p: 1, text: 'Vos forgerons l’ouvrent sans encombre.', effects: { gold: 3, iron: 2 } }] },
    ] },
  wandering_monster: { name: 'Monstre errant', icon: '👹', weight: 10,
    text: 'Une bête énorme rôde près de vos terres, attirée par l’odeur du bétail.',
    choices: [
      { label: 'L’affronter', hint: 'combat difficile — trophée rare', outcomes: [{ p: 1, text: 'Vos troupes encerclent la bête !', effects: { fight: { mult: 1.4 }, item: 'epic', xp: 2 } }] },
      { label: 'L’attirer avec du bétail', hint: 'coûte de la nourriture, sans combat', cost: { food: 2 }, outcomes: [{ p: 1, text: 'Repue, la bête s’éloigne.', effects: { xp: 0.5 } }] },
      { label: 'Ignorer la menace', hint: 'risque 50 % : pertes', outcomes: [{ p: 0.5, text: 'La bête passe son chemin.', effects: {} }, { p: 0.5, text: 'Elle ravage vos champs.', effects: { food: -3, wood: -2 } }] },
    ] },
  mysterious_pilgrim: { name: 'Pèlerin mystérieux', icon: '🧙', weight: 8,
    text: 'Un vieil homme encapuchonné vous fixe : « Le destin a un prix. Que m’offres-tu ? »',
    choices: [
      { label: 'Offrir du cristal', hint: 'bénédiction ou relique', cost: { crystal: 1 }, outcomes: [{ p: 0.7, text: 'Il trace un signe sur votre front.', effects: { buff: { title: 'Signe du Pèlerin', icon: '✨', mods: { atk: 0.15, def: 0.15 }, minutes: 180 } } }, { p: 0.3, text: 'Il vous tend une relique avant de disparaître.', effects: { relicChance: 1 } }] },
      { label: 'Lui demander conseil', hint: 'gratuit, effet aléatoire', outcomes: [{ p: 0.6, text: '« Cherche à l’est… » Vos éclaireurs reprennent courage.', effects: { scouts: 10 } }, { p: 0.4, text: 'Il rit et s’évanouit dans la brume.', effects: {} }] },
      { label: 'Le chasser', hint: 'risque 30 % : malédiction', outcomes: [{ p: 0.7, text: 'Il s’éloigne en marmonnant.', effects: {} }, { p: 0.3, text: 'Une malédiction s’abat sur vos troupes.', effects: { buff: { title: 'Malédiction du Pèlerin', icon: '💀', mods: { atk: -0.1 }, minutes: 60 } } }] },
    ] },
  magic_fog: { name: 'Brouillard magique', icon: '🌫️', weight: 9,
    text: 'Une brume argentée se lève, scintillante. Des silhouettes se dessinent, puis s’effacent.',
    choices: [
      { label: 'S’y aventurer', hint: 'risque 40 % : perdus', outcomes: [{ p: 0.6, text: 'La brume révèle les terres alentour !', effects: { reveal: 6, xp: 1 } }, { p: 0.4, text: 'Vos éclaireurs se perdent des heures.', effects: { scouts: -8 } }] },
      { label: 'Recueillir la brume en fiole', hint: 'sans risque', outcomes: [{ p: 1, text: 'La fiole luit d’une lumière froide.', effects: { crystal: 1.5 } }] },
      { label: 'Attendre qu’elle se dissipe', hint: 'aucune conséquence', outcomes: [{ p: 1, text: 'Le soleil revient.', effects: { scouts: 3 } }] },
    ] },
  // ----------------------------- Rencontres secrètes et exceptionnelles (rares)
  mist_unicorn: { name: 'Licorne des Brumes', icon: '🦄', weight: 0.6, secret: true,
    text: 'Une licorne d’argent vous observe à la lisière de la brume. Peu de mortels l’ont vue.',
    choices: [
      { label: 'S’approcher doucement', hint: 'rencontre unique', outcomes: [{ p: 1, text: 'Elle effleure votre héros de sa corne…', effects: { title: 'Ami de la Licorne', relicChance: 1, buff: { title: 'Grâce de la Licorne', icon: '🦄', mods: { prod: 0.5, hp: 0.2 }, minutes: 720 } } }] },
      { label: 'Tenter de la capturer', hint: 'risque 90 %', outcomes: [{ p: 0.1, text: 'Incroyable… elle se laisse approcher !', effects: { artefact: 'ar_oracle' } }, { p: 0.9, text: 'Elle disparaît et la brume se referme.', effects: { scouts: -10 } }] },
    ] },
  ghost_king: { name: 'Le Roi Fantôme', icon: '👑', weight: 0.8, secret: true,
    text: 'Le spectre d’un ancien roi d’Ardenval se dresse devant vous. « Prouve que tu es digne de ma couronne. »',
    choices: [
      { label: 'Accepter le duel', hint: 'combat très difficile — récompense légendaire', outcomes: [{ p: 1, text: 'Le Roi Fantôme tire son épée spectrale !', effects: { fight: { mult: 2 }, item: 'legendary', title: 'Héritier du Roi Fantôme' } }] },
      { label: 'S’incliner', hint: 'sans risque', outcomes: [{ p: 1, text: '« Sage. » Il vous laisse un présent.', effects: { crystal: 3, xp: 2 } }] },
    ] },
};

/* -------------------------------------------------------------------------- */
/*  Paliers d'exploration (pourcentage de la carte)                            */
/* -------------------------------------------------------------------------- */
export const EXPLORE_MILESTONES = [
  { pct: 5, reward: { gold: 1, scouts: 10, xp: 1 }, label: 'Premiers pas' },
  { pct: 10, reward: { item: 'rare', crystal: 1 }, label: 'Éclaireur confirmé' },
  { pct: 20, reward: { title: 'Cartographe', crystal: 2, scouts: 20 }, label: 'Cartographe' },
  { pct: 35, reward: { hero: { name: 'Aénor la Cartographe', cls: 'ranger' }, item: 'epic' }, label: 'Les grands espaces' },
  { pct: 50, reward: { relic: 'compass', crystal: 4 }, label: 'Mi-chemin' },
  { pct: 75, reward: { title: 'Explorateur royal', item: 'legendary', crystal: 6 }, label: 'Explorateur royal' },
  { pct: 100, reward: { title: 'Maître des Brumes', artefact: 'ar_mistcrown', crystal: 15 }, label: 'Toute la carte' },
];

/** Éclaireurs (explorations limitées qui se régénèrent). */
export const SCOUTS = { max: 30, regenSeconds: 240, returnHours: 20 };
