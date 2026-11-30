/**
 * ============================================================================
 *  ARDENVAL — Événements du Royaume : décisions, réputation, conséquences
 *  différées et chaînes narratives
 * ============================================================================
 *  Effets (`fx`) — ressources en UNITÉS (1 ≈ butin d'un petit camp au niveau
 *  du royaume ; négatif = perte) : wood, stone, food, iron, gold, crystal ;
 *  xp, villagers, scouts, item ('rare'|'epic'|'legendary'), relic, relicChance,
 *  artefact, buff { title, icon, mods, minutes }, title, hero { name, cls },
 *  rep (± réputation), morale (± % d'attaque pendant 3 h), army { unité: n },
 *  loss (part de l'armée perdue, 0..1), wound, building (bâtiment spécial),
 *  emblem, cosmetic, flag / unflag (mémoire du royaume), fight { mult },
 *  later { min, max (heures), roll: [issues] } (conséquence cachée),
 *  next / nextIn (chapitre suivant d'une chaîne, en heures), end (fin de chaîne).
 *
 *  Les issues peuvent porter `bias: 'good'|'bad'` et `flagBoost` (mémoire qui triple leur poids) :
 *  leur poids double selon la réputation (Admiré/Légendaire → good,
 *  Craint/Tyrannique → bad). Le joueur ne voit jamais ces issues à l'avance.
 * ============================================================================
 */

/* -------------------------------------------------------------------------- */
/*  Réputation royale                                                          */
/* -------------------------------------------------------------------------- */
export const REPUTATION = [
  { id: 'tyrant', name: 'Tyrannique', icon: '⛓️', min: -100, color: '#b0302a', mods: { gold: 0.15, atk: 0.05, prod: -0.05 }, desc: '+15 % d’or, +5 % d’attaque, −5 % de production. Le peuple vous hait.' },
  { id: 'feared', name: 'Craint', icon: '🗡️', min: -49, color: '#c26a2a', mods: { def: 0.08, gold: 0.05 }, desc: '+8 % de défense, +5 % d’or.' },
  { id: 'respected', name: 'Respecté', icon: '⚖️', min: -14, color: '#c9b37a', mods: {}, desc: 'Un souverain juste mais encore discret.' },
  { id: 'admired', name: 'Admiré', icon: '🌹', min: 25, color: '#5fae6a', mods: { prod: 0.05, heroXp: 0.1 }, desc: '+5 % de production, +10 % d’XP héros.' },
  { id: 'legendary', name: 'Légendaire', icon: '🌟', min: 65, color: '#f6d27a', mods: { prod: 0.1, gold: 0.1, atk: 0.05 }, desc: '+10 % de production et d’or, +5 % d’attaque. Les bardes chantent votre nom.' },
];
export function reputationTier(rep = 0) {
  let t = REPUTATION[0];
  for (const r of REPUTATION) if (rep >= r.min) t = r;
  return t;
}

/* -------------------------------------------------------------------------- */
/*  Récompenses spéciales                                                      */
/* -------------------------------------------------------------------------- */
export const SPECIAL_BUILDINGS = {
  harvest_altar: { name: 'Autel des Moissons', icon: '🌾', mods: { food: 0.1 }, desc: '+10 % de nourriture.' },
  bridge_royal: { name: 'Pont Royal', icon: '🌉', mods: { marchSpeed: 0.1, market: 0.05 }, desc: 'Marches +10 %, marché +5 %.' },
  orphanage: { name: 'Orphelinat royal', icon: '🏠', mods: { pop: 40 }, desc: '+40 population.' },
  war_academy: { name: 'Académie de guerre', icon: '🎖️', mods: { atk: 0.05, recruitCost: -0.05 }, desc: '+5 % d’attaque, recrutement −5 %.' },
  mist_beacon: { name: 'Phare des Brumes', icon: '🗼', mods: { explore: -0.15, secrets: 1 }, desc: 'Exploration −15 %, révèle les secrets.' },
  grand_library: { name: 'Grande Bibliothèque', icon: '📚', mods: { researchTime: -0.1, riddle: 0.25 }, desc: 'Recherche −10 %, énigmes +25 %.' },
  guild_hall: { name: 'Hall des guildes', icon: '⚒️', mods: { buildTime: -0.08, iron: 0.08 }, desc: 'Construction −8 %, fer +8 %.' },
  star_observatory: { name: 'Observatoire des étoiles', icon: '🔭', mods: { crystal: 0.15 }, desc: '+15 % de cristal.' },
  fortress_gate: { name: 'Porte d’airain', icon: '🚪', mods: { wallDef: 0.15, def: 0.05 }, desc: 'Rempart +15 %, défense +5 %.' },
  shrine_child: { name: 'Sanctuaire de l’Enfant', icon: '✨', mods: { prod: 0.06, hp: 0.05 }, desc: '+6 % de production, +5 % de PV.' },
};
export const EMBLEMS = {
  lion: { name: 'Lion d’or', icon: '🦁' }, wolf: { name: 'Loup gris', icon: '🐺' }, dragon: { name: 'Dragon rouge', icon: '🐉' },
  rose: { name: 'Rose blanche', icon: '🌹' }, raven: { name: 'Corbeau noir', icon: '🐦‍⬛' }, unicorn: { name: 'Licorne d’argent', icon: '🦄' },
  crown: { name: 'Couronne des Rois', icon: '👑' }, skull: { name: 'Crâne d’acier', icon: '💀' }, star: { name: 'Étoile filante', icon: '🌠' },
  tree: { name: 'Arbre éternel', icon: '🌳' }, eye: { name: 'Œil des Brumes', icon: '👁️' }, sword: { name: 'Épée brisée', icon: '🗡️' },
};
export const COSMETICS = {
  banner_purple: { name: 'Bannière pourpre', icon: '🟪', color: '#7a3fb0' },
  banner_crimson: { name: 'Bannière écarlate', icon: '🟥', color: '#b0302a' },
  banner_azure: { name: 'Bannière azur', icon: '🟦', color: '#3f7ac0' },
  banner_emerald: { name: 'Bannière émeraude', icon: '🟩', color: '#3f9a5a' },
  banner_gold: { name: 'Bannière d’or', icon: '🟨', color: '#e3b54a' },
  banner_shadow: { name: 'Bannière des ombres', icon: '⬛', color: '#3a3346' },
  banner_mist: { name: 'Bannière des Brumes', icon: '🌫️', color: '#9fb3c8' },
};

export const CATEGORIES = {
  common: { name: 'Vie du royaume', icon: '🏘️' },
  military: { name: 'Affaires militaires', icon: '⚔️' },
  political: { name: 'Intrigues de cour', icon: '👑' },
  mist: { name: 'Mystères des Brumes', icon: '🌫️' },
  chain: { name: 'Chronique en chapitres', icon: '📜' },
};
export const RARITY = {
  common: { name: 'Commun', weight: 70, color: '#c9b37a' },
  rare: { name: 'Rare', weight: 20, color: '#5b9bd5' },
  epic: { name: 'Épique', weight: 9, color: '#9a6ad8' },
  legendary: { name: 'Légendaire', weight: 1, color: '#f6d27a' },
};

/* -------------------------------------------------------------------------- */
/*  Fabriques compactes                                                        */
/* -------------------------------------------------------------------------- */
/** Issue : probabilité, texte, effets, biais de réputation ('good'|'bad'), mémoire qui triple son poids. */
const O = (p, text, fx = {}, bias, flagBoost) => ({ p, text, fx, ...(bias ? { bias } : {}), ...(flagBoost ? { flagBoost } : {}) });
const C = (label, risk, reward, ...outcomes) => ({ label, risk, reward, outcomes });
const E = (id, cat, rarity, icon, title, text, choices, cond = {}) => ({ id, cat, rarity, icon, title, text, choices, cond });
const later = (min, max, ...roll) => ({ later: { min, max, roll } });
const buff = (title, icon, mods, minutes) => ({ title, icon, mods, minutes });

/* -------------------------------------------------------------------------- */
/*  Événements communs (30)                                                    */
/* -------------------------------------------------------------------------- */
const COMMON = [
  E('harvest', 'common', 'common', '🌾', 'Récolte exceptionnelle', 'Les blés ploient sous le poids des épis. Jamais les greniers n’ont été aussi pleins.', [
    C('Tout stocker', 'aucun', 'nourriture', O(1, 'Les greniers débordent.', { food: 4 })),
    C('Vendre le surplus', 'aucun', 'or', O(1, 'Les marchands paient comptant.', { gold: 2.5 })),
    C('Offrir un banquet au peuple', 'coûte de la nourriture', 'réputation, fête', O(1, 'Le peuple chante vos louanges.', { food: -1, rep: 6, buff: buff('Liesse populaire', '🎉', { prod: 0.1 }, 180) })),
  ], { building: { farm: 2 } }),
  E('fire', 'common', 'common', '🔥', 'Incendie', 'Un feu s’est déclaré dans le quartier des charpentiers et gagne les entrepôts !', [
    C('Former une chaîne de seaux', 'risque 30 % : pertes', 'limiter les dégâts', O(0.7, 'Le feu est maîtrisé.', { wood: -0.5, rep: 3 }), O(0.3, 'Le feu emporte un entrepôt.', { wood: -2.5, stone: -1 })),
    C('Abattre les maisons voisines', 'perte certaine de bois', 'feu stoppé net', O(1, 'Le feu meurt faute d’aliment, mais des familles sont à la rue.', { wood: -1.5, rep: -4 })),
    C('Appeler les mages', 'coûte du cristal', 'aucune perte', O(1, 'Une pluie magique éteint les flammes.', { crystal: -1, xp: 0.5 })),
  ]),
  E('mist_fever', 'common', 'common', '🤒', 'Fièvre des Brumes', 'Une fièvre grise frappe les faubourgs. Les guérisseurs réclament des moyens.', [
    C('Financer les guérisseurs', 'coûte de l’or', 'peuple protégé', O(1, 'L’épidémie recule.', { gold: -1.5, rep: 5 })),
    C('Mettre le quartier en quarantaine', 'risque 40 % : colère', 'aucun coût', O(0.6, 'La fièvre est contenue.', { villagers: -2 }), O(0.4, 'Le quartier se révolte contre l’enfermement.', { villagers: -5, rep: -8 })),
    C('Laisser faire', 'pertes de villageois', 'rien', O(1, 'La fièvre emporte des familles entières.', { villagers: -8, rep: -5, buff: buff('Royaume affaibli', '🤒', { prod: -0.1 }, 120) })),
  ]),
  E('caravan', 'common', 'common', '🐪', 'Caravane marchande', 'Une longue caravane venue du sud fait halte aux portes du château.', [
    C('Acheter des épices rares', 'coûte de l’or', 'bonus de production', O(1, 'Les épices réjouissent les cuisines.', { gold: -1, buff: buff('Épices du Sud', '🌶️', { food: 0.2, gold: 0.1 }, 240) })),
    C('Taxer la caravane', 'réputation', 'or immédiat', O(1, 'Les marchands paient en grinçant des dents.', { gold: 2.5, rep: -3 })),
    C('Lui offrir une escorte gratuite', 'aucun', 'amitié des marchands (plus tard…)', O(1, 'Le chef caravanier vous remercie longuement.', { rep: 3, flag: 'caravan_friend', ...later(6, 30, O(0.7, 'La caravane revient : le chef vous offre un présent.', { gold: 3, item: 'rare' }, 'good'), O(0.3, 'La caravane revient avec des marchandises rares à prix d’ami.', { iron: 2, crystal: 1 })) })),
  ]),
  E('village_feast', 'common', 'common', '🎊', 'Fête du village', 'Les villageois préparent la fête des moissons et espèrent votre présence.', [
    C('Présider la fête', 'coûte de la nourriture', 'réputation, moral', O(1, 'Votre présence enflamme la foule.', { food: -1, rep: 5, morale: 8 })),
    C('Envoyer un présent', 'coûte de l’or', 'réputation', O(1, 'Le présent est apprécié.', { gold: -0.8, rep: 3 })),
    C('Interdire la fête (travail !)', 'réputation', 'production', O(1, 'Les champs tournent à plein… sous les regards noirs.', { rep: -6, buff: buff('Corvée royale', '⛏️', { prod: 0.12 }, 120) })),
  ]),
  E('granary_theft', 'common', 'common', '🐀', 'Vol dans les réserves', 'Des sacs disparaissent chaque nuit des greniers royaux.', [
    C('Poster des gardes', 'coûte de l’or', 'vols stoppés', O(0.75, 'Les voleurs sont pris la main dans le sac.', { gold: -0.5, food: 1 }), O(0.25, 'Les gardes ne trouvent rien.', { gold: -0.5 })),
    C('Tendre un piège', 'risque 50 %', 'récupérer le butin', O(0.5, 'Une bande de voleurs est capturée, le butin retrouvé.', { food: 2, gold: 1 }), O(0.5, 'Les voleurs flairent le piège et vident un autre grenier.', { food: -2 })),
    C('Fermer les yeux', 'pertes', 'aucun', O(1, 'Les vols continuent…', { food: -1.5, ...later(12, 48, O(0.5, 'Les voleurs, enhardis, pillent le trésor !', { gold: -2 }, 'bad'), O(0.5, 'Les voleurs quittent le royaume.', {})) })),
  ]),
  E('bridge_break', 'common', 'common', '🌉', 'Rupture d’un pont', 'Le vieux pont de pierre s’est effondré : les marchands ne passent plus.', [
    C('Reconstruire en pierre', 'coûte de la pierre', 'pont royal permanent (rare)', O(0.8, 'Un pont solide relie à nouveau les rives.', { stone: -2.5, rep: 3 }), O(0.2, 'Les maçons bâtissent un chef-d’œuvre : le Pont Royal !', { stone: -2.5, building: 'bridge_royal' })),
    C('Pont de bois provisoire', 'coûte du bois', 'rapide', O(1, 'Le passage est rétabli.', { wood: -1.2 })),
    C('Laisser en l’état', 'commerce ralenti', 'aucun coût', O(1, 'Les marchands font un long détour.', { buff: buff('Routes coupées', '🚧', { gold: -0.15 }, 240) })),
  ]),
  E('mine_collapse', 'common', 'common', '⛏️', 'Mine effondrée', 'Une galerie s’est écroulée. Des mineurs sont prisonniers sous la roche.', [
    C('Tout faire pour les sauver', 'coûte du bois et du temps', 'réputation', O(0.8, 'Les mineurs remontent, épuisés mais vivants.', { wood: -1.5, rep: 7 }), O(0.2, 'Les sauveteurs découvrent un filon de cristal !', { wood: -1.5, rep: 7, crystal: 2 })),
    C('Sceller la galerie', 'réputation', 'aucun coût', O(1, 'Les familles ne vous pardonneront pas.', { rep: -10, villagers: -3 })),
  ], { building: { ironmine: 1 } }),
  E('noble_wedding', 'common', 'common', '💍', 'Mariage noble', 'Deux grandes familles du royaume unissent leurs enfants et sollicitent votre bénédiction.', [
    C('Célébrer en grande pompe', 'coûte de l’or', 'réputation, emblème (rare)', O(0.85, 'Une noce mémorable.', { gold: -2, rep: 6 }), O(0.15, 'Les familles vous offrent leurs armoiries.', { gold: -2, rep: 6, emblem: 'rose' })),
    C('Exiger une dot pour la couronne', 'réputation', 'or', O(1, 'Les familles paient, vexées.', { gold: 3, rep: -4 })),
    C('Bénir simplement', 'aucun', 'petit gain', O(1, 'Les familles sont satisfaites.', { rep: 2 })),
  ], { level: 3 }),
  E('refugees_family', 'common', 'common', '🧳', 'Une famille demande asile', 'Une famille épuisée frappe aux portes. Le père dit fuir « quelque chose dans les brumes ».', [
    C('Les accueillir', 'coûte de la nourriture', '??? (plus tard)', O(1, 'La famille s’installe au château.', { food: -0.5, rep: 3, ...later(24, 72,
      O(0.35, 'Le fils de la famille s’est révélé un épéiste prodige : il rejoint vos héros !', { hero: { name: 'Aldric l’Exilé', cls: 'knight' } }, 'good'),
      O(0.3, 'La famille fonde un hameau prospère au bord de vos terres.', { villagers: 12, food: 2 }, 'good'),
      O(0.2, 'Le père était un espion ! Il s’enfuit avec des secrets.', { gold: -2, rep: -3 }, 'bad'),
      O(0.15, 'Rien de notable : la famille vit paisiblement.', {})) })),
    C('Les refuser', 'aucun', 'aucun', O(1, 'La famille repart dans la brume.', { rep: -2, ...later(24, 72, O(0.3, 'On retrouve la famille… transformée en goules qui attaquent un hameau.', { villagers: -4 }, 'bad'), O(0.7, 'On n’entend plus parler d’eux.', {})) })),
    C('Les emprisonner', 'réputation', 'interroger le père', O(1, 'Le père parle d’un temple caché dans la brume.', { rep: -6, scouts: 6, ...later(24, 72, O(0.4, 'Les prisonniers s’évadent et soulèvent les mécontents : une révolte éclate !', { rep: -5, gold: -2, loss: 0.05 }, 'bad'), O(0.6, 'Les indications du père mènent à un trésor oublié.', { gold: 3, crystal: 1 })) })),
  ]),
  E('market_day', 'common', 'common', '🛒', 'Grand jour de marché', 'Des marchands de trois royaumes se pressent sur votre place.', [
    C('Baisser les taxes du jour', 'moins d’or', 'réputation, commerce', O(1, 'Le marché est noir de monde.', { rep: 3, buff: buff('Marché florissant', '🛒', { market: 0.15, gold: 0.1 }, 240) })),
    C('Doubler les taxes', 'réputation', 'or', O(1, 'La recette est belle.', { gold: 3, rep: -3 })),
  ], { building: { market: 1 } }),
  E('drought', 'common', 'common', '☀️', 'Sécheresse', 'Pas une goutte de pluie depuis trois semaines. Les champs jaunissent.', [
    C('Creuser des canaux', 'coûte pierre et bois', 'récoltes sauvées', O(1, 'L’eau de la rivière irrigue les champs.', { stone: -1, wood: -1, buff: buff('Canaux d’irrigation', '💧', { food: 0.15 }, 360) })),
    C('Rationner la nourriture', 'réputation', 'économies', O(1, 'Le peuple se serre la ceinture.', { rep: -4, food: 1 })),
    C('Prier pour la pluie', 'risque 50 %', 'pluie', O(0.5, 'La pluie tombe dès le lendemain !', { food: 1.5, rep: 2 }), O(0.5, 'Le ciel reste muet. Les récoltes souffrent.', { food: -2.5 })),
  ]),
  E('wolves_sheep', 'common', 'common', '🐑', 'Bergers en colère', 'Des loups déciment les troupeaux. Les bergers exigent une battue.', [
    C('Organiser une battue', 'risque 20 % : blessés', 'peaux et réputation', O(0.8, 'La meute est dispersée.', { food: 1, rep: 3, xp: 0.5 }), O(0.2, 'Des chasseurs sont blessés, la meute s’échappe.', { villagers: -2 })),
    C('Indemniser les bergers', 'coûte de l’or', 'calme', O(1, 'Les bergers sont apaisés.', { gold: -1, rep: 2 })),
  ]),
  E('artisan_guild', 'common', 'rare', '⚒️', 'La guilde des artisans', 'Les maîtres artisans proposent de bâtir un hall pour leur guilde.', [
    C('Financer le hall', 'coûte pierre et or', 'bâtiment spécial', O(1, 'Le Hall des guildes ouvre ses portes.', { stone: -3, gold: -2, building: 'guild_hall' })),
    C('Refuser poliment', 'aucun', 'aucun', O(1, 'Les artisans sont déçus.', { rep: -1 })),
  ], { level: 6, building: { workshop: 1 } }),
  E('traveling_bard', 'common', 'common', '🎻', 'Le barde voyageur', 'Un barde propose de composer une ballade à votre gloire.', [
    C('Le payer grassement', 'coûte de l’or', 'réputation', O(0.8, 'La ballade fait le tour du royaume.', { gold: -1, rep: 5 }), O(0.2, 'La ballade devient un hymne : vos troupes la chantent au combat.', { gold: -1, rep: 5, morale: 10 })),
    C('Lui demander une satire de vos ennemis', 'aucun', 'moral', O(1, 'Vos soldats rient aux éclats.', { morale: 6 })),
    C('Le chasser', 'réputation', 'rien', O(1, 'Il compose une chanson moqueuse sur vous…', { rep: -4 })),
  ]),
  E('flood', 'common', 'common', '🌊', 'Crue de la rivière', 'La rivière déborde et menace les moulins.', [
    C('Renforcer les digues', 'coûte de la pierre', 'moulins protégés', O(0.85, 'Les digues tiennent.', { stone: -1.5 }), O(0.15, 'Une digue cède malgré tout.', { stone: -1.5, food: -1.5 })),
    C('Évacuer et laisser passer', 'pertes', 'personne ne meurt', O(1, 'Les moulins sont dévastés, mais tous sont saufs.', { food: -2, wood: -1, rep: 2 })),
  ]),
  E('lost_child', 'common', 'common', '🧒', 'L’enfant perdu', 'Une petite fille s’est perdue dans les bois. Sa mère supplie vos gardes.', [
    C('Envoyer des éclaireurs', 'coûte des éclaireurs', 'réputation', O(0.85, 'L’enfant est retrouvée, saine et sauve.', { scouts: -3, rep: 6 }), O(0.15, 'L’enfant est retrouvée… près d’un coffre ancien !', { scouts: -3, rep: 6, gold: 2 })),
    C('Ce n’est pas l’affaire du roi', 'réputation', 'aucun', O(1, 'La mère pleure devant les portes closes.', { rep: -5 })),
  ]),
  E('miracle_spring', 'common', 'rare', '⛲', 'La source miraculeuse', 'Une source jaillit au pied du château. On dit que son eau guérit.', [
    C('En faire un lieu de pèlerinage', 'coûte de la pierre', 'or des pèlerins', O(1, 'Les pèlerins affluent.', { stone: -1, buff: buff('Pèlerins', '⛲', { gold: 0.15, pop: 20 }, 720) })),
    C('La réserver à l’armée', 'réputation', 'PV des troupes', O(1, 'Vos soldats guérissent plus vite.', { rep: -2, buff: buff('Eau miraculeuse', '💧', { hp: 0.12 }, 720) })),
  ]),
  E('lumber_offer', 'common', 'common', '🪵', 'Les bûcherons du Nord', 'Des bûcherons proposent d’abattre la vieille forêt royale.', [
    C('Accepter', 'réputation (les druides)', 'beaucoup de bois', O(1, 'Les chênes centenaires tombent.', { wood: 5, rep: -3 })),
    C('Abattre seulement le bois mort', 'aucun', 'un peu de bois', O(1, 'La forêt est préservée.', { wood: 2, rep: 1 })),
  ]),
  E('stone_quarry', 'common', 'common', '🪨', 'Une carrière de marbre', 'Vos maçons découvrent une veine de marbre blanc.', [
    C('L’exploiter', 'coûte de l’or', 'pierre', O(1, 'Un marbre splendide orne vos murs.', { gold: -1, stone: 4 })),
    C('Vendre la concession', 'aucun', 'or', O(1, 'Une guilde achète la concession.', { gold: 3 })),
  ], { building: { quarry: 2 } }),
  E('plague_rats', 'common', 'common', '🐀', 'Invasion de rats', 'Des rats envahissent les réserves de grain.', [
    C('Faire venir des chats', 'aucun', 'réserves sauvées', O(0.7, 'Les chats font des ravages… chez les rats.', { food: 0.5 }), O(0.3, 'Les chats préfèrent dormir.', { food: -1 })),
    C('Empoisonner les rats', 'risque 25 % : bétail', 'efficace', O(0.75, 'Les rats disparaissent.', {}), O(0.25, 'Le poison tue aussi le bétail.', { food: -2 })),
  ]),
  E('scholar', 'common', 'common', '🧑‍🏫', 'Le savant itinérant', 'Un savant offre ses services à l’Académie contre gîte et couvert.', [
    C('L’engager', 'coûte de la nourriture', 'recherche plus rapide', O(1, 'Ses leçons accélèrent vos travaux.', { food: -1, buff: buff('Savant à l’Académie', '📖', { researchTime: -0.2 }, 480) })),
    C('Lui demander une énigme', 'aucun', 'XP', O(1, 'Ses énigmes aiguisent les esprits.', { xp: 1 })),
  ], { building: { academy: 1 } }),
  E('tax_collectors', 'common', 'common', '💰', 'Les collecteurs d’impôts', 'Vos collecteurs reviennent : certains villages refusent de payer.', [
    C('Accorder un délai', 'moins d’or', 'réputation', O(1, 'Les villages vous remercient.', { gold: 0.5, rep: 3 })),
    C('Envoyer la garde', 'réputation', 'or complet', O(0.8, 'L’impôt rentre.', { gold: 2.5, rep: -4 }), O(0.2, 'Un village se soulève !', { gold: 1, rep: -6, loss: 0.03 })),
  ]),
  E('blacksmith_feud', 'common', 'common', '🔨', 'Querelle de forgerons', 'Deux forgerons se disputent la commande de l’armée.', [
    C('Choisir le plus ancien', 'aucun', 'fer', O(1, 'Le vieux maître livre un fer de qualité.', { iron: 1.5 })),
    C('Les mettre en concours', 'risque 30 %', 'objet rare', O(0.7, 'Le concours produit une arme remarquable.', { item: 'rare' }), O(0.3, 'La forge brûle pendant le concours.', { iron: -1 })),
  ], { building: { forge: 1 } }),
  E('pilgrims', 'common', 'common', '🙏', 'Pèlerins de passage', 'Des pèlerins demandent à traverser vos terres vers le Temple des Brumes.', [
    C('Leur offrir l’hospitalité', 'coûte de la nourriture', 'réputation, éclaireurs', O(1, 'Ils vous révèlent des chemins cachés.', { food: -0.8, rep: 3, scouts: 5 })),
    C('Exiger un péage', 'réputation', 'or', O(1, 'Ils paient en silence.', { gold: 1.5, rep: -2 })),
  ]),
  E('old_soldier', 'common', 'common', '🧓', 'Le vétéran', 'Un vieux soldat de votre père demande une pension.', [
    C('Lui offrir une pension', 'coûte de l’or', 'réputation, moral', O(1, 'Vos soldats voient qu’on prend soin des anciens.', { gold: -0.8, rep: 3, morale: 5 })),
    C('En faire un instructeur', 'aucun', 'entraînement', O(1, 'Il drille vos recrues sans pitié.', { buff: buff('Instructeur vétéran', '🎖️', { atk: 0.06 }, 360) })),
  ]),
  E('comet_omen', 'common', 'rare', '☄️', 'Comète dans le ciel', 'Une comète traverse le ciel. Les devins s’agitent.', [
    C('Écouter les devins', 'aucun', 'bénédiction ?', O(0.6, 'Ils annoncent une ère de prospérité.', { buff: buff('Présage favorable', '☄️', { prod: 0.1, loot: 0.1 }, 480) }), O(0.4, 'Ils annoncent la guerre. Le peuple s’inquiète.', { rep: -2, morale: 5 })),
    C('Chercher le point de chute', 'éclaireurs', 'cristal céleste', O(1, 'Vos éclaireurs ramènent un fragment de cristal brûlant.', { scouts: -4, crystal: 3 })),
  ]),
  E('inheritance_farm', 'common', 'common', '🏡', 'Ferme sans héritier', 'Un fermier meurt sans héritier. Ses terres reviennent à la couronne.', [
    C('Les garder', 'aucun', 'nourriture', O(1, 'Les terres nourrissent le château.', { food: 3 })),
    C('Les offrir à des orphelins', 'aucun', 'réputation', O(1, 'Le geste touche tout le royaume.', { rep: 5, villagers: 4 })),
  ]),
  E('orphans', 'common', 'rare', '🏠', 'Les orphelins de la Brume', 'Des dizaines d’enfants ont perdu leurs parents dans les brumes.', [
    C('Bâtir un orphelinat', 'coûte pierre, bois et or', 'bâtiment spécial, réputation', O(1, 'L’Orphelinat royal ouvre ses portes.', { stone: -2, wood: -2, gold: -1, building: 'orphanage', rep: 8 })),
    C('Les confier aux temples', 'aucun', 'un peu de réputation', O(1, 'Les prêtres les recueillent.', { rep: 2 })),
    C('Les enrôler comme pages', 'réputation', 'recrues (plus tard)', O(1, 'Les enfants rejoignent la caserne.', { rep: -6, ...later(24, 72, O(1, 'Les pages sont devenus des soldats aguerris.', { army: { archer: 6, swordsman: 3 } })) })),
  ], { level: 5, villagers: 25 }),
  E('festival_lights', 'common', 'epic', '🏮', 'Le Festival des Lanternes', 'Une fois par génération, le peuple lâche mille lanternes pour chasser la brume.', [
    C('Financer le festival', 'coûte de l’or et du cristal', 'immense liesse, bannière', O(1, 'Le ciel s’embrase de mille lumières.', { gold: -3, crystal: -1, rep: 12, cosmetic: 'banner_gold', buff: buff('Lumière des Lanternes', '🏮', { prod: 0.2 }, 720) })),
    C('Un festival modeste', 'peu coûteux', 'réputation', O(1, 'Quelques lanternes dans la nuit.', { gold: -0.5, rep: 4 })),
  ], { level: 8 }),
];

/* -------------------------------------------------------------------------- */
/*  Événements militaires (15)                                                 */
/* -------------------------------------------------------------------------- */
const MILITARY = [
  E('deserters_mil', 'military', 'common', '🏃', 'Déserteurs', 'Des soldats ont quitté leur poste en pleine nuit. On les a rattrapés.', [
    C('Les pendre pour l’exemple', 'réputation', 'discipline', O(1, 'Plus personne n’ose déserter.', { rep: -8, buff: buff('Discipline de fer', '⛓️', { def: 0.08 }, 360) })),
    C('Les fouetter et les renvoyer au front', 'moral', 'troupes conservées', O(1, 'Ils reprennent les armes en silence.', { morale: -5 })),
    C('Écouter leurs griefs', 'coûte de l’or', 'moral, réputation', O(1, 'Leur solde est augmentée. L’armée vous aime.', { gold: -1.5, rep: 4, morale: 8 })),
  ], { building: { barracks: 1 } }),
  E('mercenaries', 'military', 'common', '🗡️', 'Mercenaires disponibles', 'Une compagnie de mercenaires cherche un employeur.', [
    C('Les engager', 'coûte de l’or', 'soldats', O(0.85, 'La compagnie rejoint vos rangs.', { gold: -3, army: { swordsman: 5, archer: 5 } }), O(0.15, 'Ils prennent l’or et disparaissent dans la nuit !', { gold: -3 })),
    C('Les engager… à crédit', 'risque différé', 'soldats gratuits', O(1, 'Ils acceptent de patienter.', { army: { swordsman: 4, archer: 4 }, ...later(12, 36, O(0.5, 'Les mercenaires réclament leur dû avec intérêts.', { gold: -5 }), O(0.5, 'Impayés, ils pillent un village et désertent.', { rep: -6, loss: 0.04 }, 'bad')) })),
    C('Les chasser', 'aucun', 'aucun', O(1, 'Ils vont vendre leurs épées à vos ennemis…', {})),
  ], { building: { barracks: 1 } }),
  E('enemy_raid', 'military', 'common', '🏴', 'Raid ennemi', 'Des pillards brûlent les fermes de la frontière !', [
    C('Contre-attaquer', 'combat', 'butin et gloire', O(1, 'Vos troupes fondent sur les pillards.', { fight: { mult: 0.9 }, gold: 2, rep: 3 })),
    C('Évacuer les fermes', 'pertes de nourriture', 'aucune perte humaine', O(1, 'Les pillards ne trouvent que des granges vides… qu’ils brûlent.', { food: -2.5 })),
    C('Payer un tribut', 'coûte de l’or', 'paix', O(1, 'Les pillards repartent… pour l’instant.', { gold: -2, rep: -3, ...later(24, 60, O(0.6, 'Les pillards reviennent, plus gourmands.', { gold: -2 }, 'bad'), O(0.4, 'Ils ne reviennent pas.', {})) })),
  ], { level: 2 }),
  E('giant_wolves', 'military', 'common', '🐺', 'Loups géants', 'Des loups grands comme des chevaux rôdent près des villages.', [
    C('Envoyer l’armée', 'combat', 'fourrures précieuses', O(1, 'Les loups chargent vos lignes !', { fight: { mult: 1 }, gold: 1.5, item: 'rare' })),
    C('Renforcer les palissades', 'coûte du bois', 'protection', O(1, 'Les villages se barricadent.', { wood: -1.5 })),
  ]),
  E('border_battle', 'military', 'rare', '⚔️', 'Bataille frontalière', 'Un seigneur voisin masse ses troupes sur votre frontière.', [
    C('Livrer bataille', 'combat difficile', 'territoire, titre', O(1, 'Les deux armées s’entrechoquent !', { fight: { mult: 1.3 }, gold: 3, title: 'Gardien des Frontières', rep: 4 })),
    C('Négocier', 'coûte de l’or', 'paix', O(0.7, 'Un traité est signé.', { gold: -2, rep: 3 }), O(0.3, 'Les négociations échouent : il attaque de nuit !', { loss: 0.06 })),
    C('Montrer vos forces', 'risque 40 %', 'intimidation', O(0.6, 'Impressionné, il recule.', { rep: 2, morale: 6 }), O(0.4, 'Il n’est pas impressionné et razzie un village.', { food: -2, rep: -3 })),
  ], { level: 6 }),
  E('spies_found', 'military', 'common', '🕵️', 'Espions découverts', 'Vos gardes ont arrêté deux étrangers qui dessinaient vos remparts.', [
    C('Les interroger', 'réputation', 'informations', O(1, 'Ils révèlent les plans de l’ennemi.', { rep: -3, buff: buff('Plans ennemis', '🗺️', { def: 0.1, atk: 0.05 }, 480) })),
    C('Les retourner (agents doubles)', 'risque 35 %', 'espions à votre service', O(0.65, 'Ils travaillent désormais pour vous.', { flag: 'double_agents', gold: 1 }), O(0.35, 'Ils vous trahissent à la première occasion.', { gold: -2 })),
    C('Les libérer', 'aucun', 'réputation', O(1, 'Votre clémence surprend.', { rep: 3 })),
  ]),
  E('local_rebellion', 'military', 'rare', '🔥', 'Rébellion locale', 'Un village se soulève contre la couronne et chasse vos collecteurs.', [
    C('Écraser la révolte', 'combat, réputation', 'ordre rétabli', O(1, 'Vos troupes marchent sur le village.', { fight: { mult: 0.7 }, rep: -10, gold: 2 })),
    C('Écouter leurs revendications', 'coûte de l’or', 'réputation', O(1, 'Le village rentre dans le rang, reconnaissant.', { gold: -2, rep: 8 })),
    C('Les ignorer', 'risque différé', 'aucun coût', O(1, 'La révolte couve…', { ...later(12, 48, O(0.6, 'La révolte s’étend à trois villages !', { rep: -6, food: -3, loss: 0.04 }, 'bad'), O(0.4, 'Les rebelles se lassent et rentrent chez eux.', {}, 'good')) })),
  ], { rep: [-100, 20] }),
  E('weapon_cache', 'military', 'common', '🛡️', 'Cache d’armes', 'Des paysans ont déterré une cache d’armes d’une ancienne guerre.', [
    C('Les distribuer à l’armée', 'aucun', 'fer, moral', O(1, 'Vos soldats s’équipent.', { iron: 2, morale: 5 })),
    C('Les fondre', 'aucun', 'beaucoup de fer', O(1, 'Le fer rejoint vos forges.', { iron: 3 })),
  ]),
  E('training_accident', 'military', 'common', '🤕', 'Accident à l’entraînement', 'Une catapulte s’est effondrée sur des recrues.', [
    C('Soigner et indemniser', 'coûte de l’or', 'moral', O(1, 'Les blessés guérissent.', { gold: -1, morale: 4 })),
    C('Punir l’ingénieur', 'moral', 'aucun coût', O(1, 'L’ingénieur est jeté au cachot.', { morale: -4 })),
  ], { building: { barracks: 2 } }),
  E('veteran_company', 'military', 'rare', '🎖️', 'La compagnie des vétérans', 'Des vétérans d’une guerre lointaine proposent de fonder une académie.', [
    C('Fonder l’Académie de guerre', 'coûte pierre, fer et or', 'bâtiment spécial', O(1, 'L’Académie forme vos meilleurs soldats.', { stone: -2, iron: -2, gold: -2, building: 'war_academy' })),
    C('Les recruter comme soldats', 'aucun', 'troupes d’élite', O(1, 'Les vétérans rejoignent vos rangs.', { army: { knight: 2, swordsman: 4 } })),
  ], { level: 10 }),
  E('siege_engineer', 'military', 'common', '🏗️', 'L’ingénieur de siège', 'Un ingénieur étranger propose ses plans de catapultes.', [
    C('Acheter les plans', 'coûte de l’or', 'sièges facilités', O(1, 'Vos machines gagnent en puissance.', { gold: -1.5, buff: buff('Plans de siège', '🏗️', { siege: 0.2 }, 720) })),
    C('L’engager à vie', 'coûte beaucoup d’or', 'héros spécial (rare)', O(0.7, 'Il s’installe à l’atelier.', { gold: -3, buff: buff('Ingénieur royal', '🏗️', { siege: 0.3 }, 1440) }), O(0.3, 'C’est en réalité un mage de guerre : il rejoint vos héros !', { gold: -3, hero: { name: 'Théobald l’Ingénieux', cls: 'battlemage' } })),
  ], { level: 8 }),
  E('war_horses', 'military', 'common', '🐎', 'Chevaux de guerre', 'Un éleveur propose un troupeau de destriers.', [
    C('Acheter le troupeau', 'coûte de l’or', 'cavaliers', O(1, 'Vos écuries se remplissent.', { gold: -2.5, army: { knight: 3 } })),
    C('En faire des chevaux de trait', 'aucun', 'production', O(1, 'Les champs sont labourés plus vite.', { buff: buff('Chevaux de trait', '🐴', { food: 0.1, wood: 0.1 }, 480) })),
  ], { level: 5 }),
  E('night_alarm', 'military', 'common', '🔔', 'Alerte de nuit', 'Les cloches sonnent : des ombres escaladent les remparts !', [
    C('Défendre les murs', 'combat', 'gloire', O(1, 'Vos gardes repoussent les assaillants.', { fight: { mult: 0.6 }, morale: 6 })),
    C('Tout illuminer', 'coûte du bois', 'sans combat', O(0.7, 'Démasqués, les intrus fuient.', { wood: -1 }), O(0.3, 'Les intrus volent le trésor dans la confusion.', { wood: -1, gold: -1.5 })),
  ]),
  E('champion_duel', 'military', 'epic', '🤺', 'Le duel des champions', 'Un seigneur de guerre défie votre héros en combat singulier : le vainqueur prend les terres du vaincu.', [
    C('Accepter le duel', 'risque 45 %', 'terres, titre, objet épique', O(0.55, 'Votre héros terrasse le champion !', { gold: 4, item: 'epic', title: 'Champion d’Ardenval', rep: 8, morale: 12 }), O(0.45, 'Votre héros est vaincu et gravement blessé.', { wound: true, gold: -3, rep: -4 })),
    C('Envoyer un remplaçant', 'réputation', 'sans risque pour le héros', O(0.5, 'Le remplaçant l’emporte !', { gold: 2 }), O(0.5, 'Le remplaçant tombe. On murmure que le roi a eu peur.', { rep: -6 })),
    C('Refuser', 'réputation', 'aucun', O(1, 'Le seigneur vous traite de lâche dans tout le pays.', { rep: -8 })),
  ], { level: 6 }),
  E('legendary_army', 'military', 'legendary', '🦅', 'L’Armée des Griffons', 'Une nuée de griffons se pose sur vos remparts. Leur reine cherche un royaume à protéger.', [
    C('Lui jurer protection', 'coûte du cristal', 'griffons, emblème, titre', O(1, 'La Reine des Griffons s’incline devant vous.', { crystal: -2, army: { griffin: 3 }, emblem: 'dragon', title: 'Seigneur des Griffons', rep: 10 })),
    C('Lui offrir vos montagnes', 'aucun', 'alliance', O(1, 'Les griffons nichent sur vos pics et veillent sur vos terres.', { buff: buff('Garde des Griffons', '🦅', { def: 0.15, atk: 0.1 }, 2880), emblem: 'dragon' })),
  ], { level: 8 }),
];

/* -------------------------------------------------------------------------- */
/*  Événements politiques (15) — influencent la réputation                    */
/* -------------------------------------------------------------------------- */
const POLITICAL = [
  E('ambitious_noble', 'political', 'common', '🎩', 'Noble ambitieux', 'Le comte de Valmort réclame un siège au conseil royal.', [
    C('Lui accorder', 'pouvoir partagé', 'or de sa famille', O(1, 'Le comte siège au conseil.', { gold: 2.5, flag: 'valmort_council', ...later(24, 96, O(0.5, 'Le comte complote contre vous ! Il s’enfuit avec une partie du trésor.', { gold: -4, rep: -3 }, 'bad'), O(0.5, 'Le comte se révèle un conseiller avisé.', { buff: buff('Conseil du comte', '🎩', { gold: 0.12 }, 1440) }, 'good')) })),
    C('Refuser fermement', 'risque différé', 'autorité', O(1, 'Le comte ravale sa colère.', { rep: 2, ...later(24, 72, O(0.4, 'Le comte finance des brigands contre vous.', { food: -2, wood: -2 }, 'bad'), O(0.6, 'Le comte se soumet.', {})) })),
    C('L’exiler', 'réputation', 'ses biens', O(1, 'Ses terres reviennent à la couronne.', { rep: -6, gold: 4 })),
  ], { level: 3 }),
  E('corruption', 'political', 'common', '💼', 'Affaire de corruption', 'Votre trésorier détourne de l’or depuis des mois.', [
    C('Procès public', 'aucun', 'réputation, or récupéré', O(1, 'Le peuple acclame votre justice.', { gold: 2, rep: 6 })),
    C('Le garder, mais il vous doit tout', 'réputation (si ça se sait)', 'or', O(0.7, 'Il rembourse et vous sert fidèlement.', { gold: 3 }), O(0.3, 'L’affaire s’ébruite. Scandale !', { gold: 3, rep: -10 })),
    C('L’exécuter discrètement', 'réputation', 'or', O(1, 'Le trésorier disparaît. Les rumeurs vont bon train.', { gold: 2, rep: -5 })),
  ], { level: 3 }),
  E('contested_heritage', 'political', 'rare', '📜', 'Héritage contesté', 'Deux cousins se disputent un riche duché et demandent votre arbitrage.', [
    C('Le cousin aîné, selon la loi', 'aucun', 'stabilité', O(1, 'La loi est respectée.', { rep: 4, gold: 1 })),
    C('Le cousin qui paie le mieux', 'réputation', 'beaucoup d’or', O(1, 'Le duché change de mains contre un coffre d’or.', { gold: 5, rep: -8 })),
    C('Partager le duché', 'risque 40 %', 'réputation', O(0.6, 'Les deux cousins s’entendent finalement.', { rep: 6 }), O(0.4, 'Les deux cousins se font la guerre.', { rep: -3, food: -2 })),
  ], { level: 5 }),
  E('mysterious_assassination', 'political', 'rare', '🗡️', 'Assassinat mystérieux', 'Votre chancelier a été retrouvé mort dans son bureau. Une plume noire sur le corps.', [
    C('Mener l’enquête', 'coûte de l’or', 'vérité (plus tard)', O(1, 'Vos enquêteurs suivent la piste de la plume noire.', { gold: -1.5, ...later(12, 48, O(0.6, 'L’enquête démasque la Confrérie du Corbeau : leurs biens sont saisis.', { gold: 5, emblem: 'raven' }, 'good'), O(0.4, 'L’enquêteur principal disparaît à son tour…', { rep: -3 })) })),
    C('Accuser un rival', 'réputation', 'éliminer un rival', O(1, 'Le rival est arrêté. Certains doutent.', { rep: -6, gold: 2 })),
    C('Renforcer votre garde', 'coûte de l’or', 'sécurité', O(1, 'Votre garde personnelle est doublée.', { gold: -2, buff: buff('Garde royale', '🛡️', { def: 0.1 }, 720) })),
  ], { level: 6, gold: 1500 }),
  E('foreign_embassy', 'political', 'common', '🏛️', 'Ambassade étrangère', 'Un ambassadeur du royaume de Valombre propose une alliance commerciale.', [
    C('Signer l’accord', 'aucun', 'commerce', O(1, 'Les caravanes circulent entre vos royaumes.', { buff: buff('Accord commercial', '🤝', { market: 0.1, gold: 0.08 }, 1440), rep: 3 })),
    C('Exiger un tribut', 'risque 50 %', 'or', O(0.5, 'L’ambassadeur cède.', { gold: 3, rep: -2 }), O(0.5, 'L’ambassadeur repart, outré.', { rep: -4 })),
    C('Offrir un banquet', 'coûte de la nourriture', 'réputation', O(1, 'L’ambassadeur repart enchanté.', { food: -1.5, rep: 5 })),
  ], { level: 4 }),
  E('tax_reform', 'political', 'common', '⚖️', 'Réforme fiscale', 'Vos conseillers proposent de réformer l’impôt.', [
    C('Taxer les nobles', 'colère des nobles', 'or, réputation populaire', O(0.75, 'Les nobles paient enfin leur part.', { gold: 2, rep: 5 }), O(0.25, 'Les nobles complotent contre vous.', { gold: 2, rep: 2, flag: 'nobles_angry' })),
    C('Taxer le peuple', 'réputation', 'or', O(1, 'Le trésor se remplit, les ventres se vident.', { gold: 3, rep: -7 })),
    C('Baisser tous les impôts', 'moins d’or', 'réputation, croissance', O(1, 'Le royaume respire.', { rep: 6, buff: buff('Impôts légers', '🪶', { gold: -0.1, prod: 0.1, pop: 20 }, 1440) })),
  ], { level: 3 }),
  E('peasant_petition', 'political', 'common', '📝', 'Pétition des paysans', 'Les paysans demandent le droit de chasser dans les forêts royales.', [
    C('Accorder le droit', 'moins de gibier royal', 'réputation', O(1, 'Les paysans mangent à leur faim.', { rep: 6, food: 1 })),
    C('Refuser', 'réputation', 'aucun', O(1, 'Le braconnage augmente.', { rep: -4, food: -0.5 })),
  ]),
  E('court_jester', 'political', 'common', '🃏', 'Le bouffon du roi', 'Votre bouffon a moqué un duc en pleine cour. Le duc exige sa tête.', [
    C('Protéger le bouffon', 'colère du duc', 'réputation', O(1, 'Le peuple adore son roi qui rit de lui-même.', { rep: 4, gold: -1 })),
    C('Livrer le bouffon', 'réputation', 'faveur du duc', O(1, 'Le duc est satisfait. La cour se tait désormais.', { rep: -5, gold: 2 })),
  ]),
  E('religious_schism', 'political', 'rare', '⛪', 'Schisme religieux', 'Les prêtres de la Lumière et ceux des Brumes s’affrontent dans les rues.', [
    C('Soutenir la Lumière', 'colère des Brumes', 'bénédiction', O(1, 'Les temples de la Lumière vous bénissent.', { rep: 3, buff: buff('Bénédiction de la Lumière', '☀️', { hp: 0.08, def: 0.05 }, 720), flag: 'light_faith' })),
    C('Soutenir les Brumes', 'colère de la Lumière', 'secrets', O(1, 'Les prêtres voilés partagent leurs secrets.', { rep: -2, scouts: 10, crystal: 1, flag: 'mist_faith' })),
    C('Imposer la paix', 'risque 50 %', 'réputation', O(0.5, 'Les deux cultes acceptent la trêve.', { rep: 8 }), O(0.5, 'Les deux camps vous accusent de faiblesse.', { rep: -4 })),
  ], { level: 6 }),
  E('royal_pardon', 'political', 'common', '🕊️', 'La grâce royale', 'Un célèbre voleur, condamné à mort, implore votre grâce.', [
    C('Gracier', 'aucun', 'réputation, ??? (plus tard)', O(1, 'Le voleur jure de vous servir.', { rep: 4, ...later(24, 72, O(0.6, 'Le voleur vous rapporte le trésor d’un seigneur corrompu.', { gold: 4, item: 'rare' }, 'good'), O(0.4, 'Le voleur a repris ses habitudes… dans vos coffres.', { gold: -2 }, 'bad')) })),
    C('Exécuter la sentence', 'aucun', 'ordre', O(1, 'Justice est faite.', { rep: -2 })),
  ]),
  E('noble_tournament', 'political', 'rare', '🏇', 'Grand tournoi', 'Les nobles réclament un tournoi pour célébrer votre règne.', [
    C('Organiser un tournoi fastueux', 'coûte de l’or', 'réputation, emblème', O(1, 'Des chevaliers de tout le pays s’affrontent en votre honneur.', { gold: -3, rep: 8, emblem: 'lion', morale: 10 })),
    C('Y participer vous-même (héros)', 'risque 35 %', 'titre', O(0.65, 'Votre héros remporte le tournoi !', { gold: -1, title: 'Vainqueur du Tournoi', rep: 10, cosmetic: 'banner_crimson' }), O(0.35, 'Votre héros chute de cheval…', { gold: -1, wound: true, rep: -2 })),
  ], { level: 5 }),
  E('tyrant_plot', 'political', 'rare', '🗝️', 'Complot contre le tyran', 'Votre garde a surpris des conjurés : ils voulaient vous renverser.', [
    C('Purge sanglante', 'réputation', 'peur absolue', O(1, 'Plus personne n’ose comploter.', { rep: -12, gold: 3, emblem: 'skull' })),
    C('Amnistie générale', 'risque 40 %', 'réputation', O(0.6, 'Votre clémence retourne les cœurs.', { rep: 15 }), O(0.4, 'Les conjurés recommencent aussitôt.', { rep: 3, gold: -3 })),
  ], { rep: [-100, -15] }),
  E('people_tribute', 'political', 'rare', '💐', 'Hommage du peuple', 'Le peuple, reconnaissant, vous offre une statue de marbre.', [
    C('Accepter humblement', 'aucun', 'bâtiment spécial', O(1, 'L’Autel des Moissons est érigé à côté de votre statue.', { building: 'harvest_altar', rep: 4 })),
    C('Faire fondre l’offrande pour les pauvres', 'aucun', 'immense réputation', O(1, 'Votre humilité devient légendaire.', { rep: 12 })),
  ], { rep: [25, 100] }),
  E('vassal_oath', 'political', 'epic', '🤝', 'Le serment des vassaux', 'Tous les seigneurs du royaume viennent prêter serment au même moment.', [
    C('Exiger un serment de sang', 'réputation', 'armées vassales', O(1, 'Leurs troupes sont à vous.', { rep: -6, army: { swordsman: 8, knight: 3 } })),
    C('Leur accorder des privilèges', 'coûte de l’or', 'stabilité durable', O(1, 'La noblesse vous est dévouée.', { gold: -3, rep: 8, buff: buff('Noblesse dévouée', '🤝', { gold: 0.1, def: 0.08 }, 2880) })),
  ], { level: 10 }),
  E('crown_of_ages', 'political', 'legendary', '👑', 'La Couronne des Âges', 'Les anciens rois d’Ardenval avaient une couronne perdue. Un pèlerin affirme l’avoir retrouvée.', [
    C('La revêtir', 'inconnu', 'pouvoir immense', O(0.7, 'La couronne vous reconnaît comme héritier légitime !', { rep: 20, emblem: 'crown', title: 'Héritier des Âges', relic: 'crown', cosmetic: 'banner_purple' }), O(0.3, 'La couronne est maudite : elle vous murmure des ordres cruels.', { rep: -15, buff: buff('Murmures de la couronne', '👑', { atk: 0.2, prod: -0.1 }, 1440) })),
    C('La placer au trésor', 'aucun', 'relique', O(1, 'La couronne brille dans votre trésor.', { relic: 'crown', rep: 5 })),
  ], { level: 10 }),
];

/* -------------------------------------------------------------------------- */
/*  Suites de décisions passées (selon la mémoire du royaume)                  */
/* -------------------------------------------------------------------------- */
const FOLLOWUPS = [
  E('caravan_guild', 'common', 'rare', '🐫', 'La guilde des caravaniers', 'Le chef caravanier que vous aviez escorté revient : sa guilde veut s’établir chez vous.', [
    C('Leur offrir un comptoir', 'coûte de la pierre', 'commerce durable', O(1, 'Le comptoir des caravaniers prospère.', { stone: -1.5, unflag: 'caravan_friend', buff: buff('Comptoir des caravaniers', '🐫', { gold: 0.12, market: 0.1 }, 4320) })),
    C('Leur vendre un monopole', 'réputation', 'or', O(1, 'La guilde paie cher le privilège.', { gold: 5, rep: -3, unflag: 'caravan_friend' })),
  ], { flag: 'caravan_friend' }),
  E('double_agents_report', 'military', 'rare', '📨', 'Rapport des agents doubles', 'Vos agents doubles ont infiltré l’état-major ennemi.', [
    C('Saboter leurs réserves', 'risque 30 %', 'ennemis affaiblis', O(0.7, 'Les réserves ennemies brûlent.', { buff: buff('Ennemis affaiblis', '🔥', { atk: 0.12, loot: 0.15 }, 720), unflag: 'double_agents' }), O(0.3, 'Vos agents sont démasqués et exécutés.', { unflag: 'double_agents', rep: -2 })),
    C('Voler leur trésor', 'aucun', 'or', O(1, 'Le trésor ennemi change de mains.', { gold: 4, unflag: 'double_agents' })),
  ], { flag: 'double_agents' }),
  E('nobles_revolt', 'political', 'rare', '🏰', 'La fronde des nobles', 'Les nobles taxés se sont réunis et refusent de payer : c’est la fronde !', [
    C('Les mater par les armes', 'combat, réputation', 'or et autorité', O(1, 'Vos troupes encerclent les châteaux rebelles.', { fight: { mult: 1 }, gold: 4, rep: -5, unflag: 'nobles_angry' })),
    C('Céder à leurs exigences', 'moins d’or', 'paix', O(1, 'Les nobles retrouvent leurs privilèges.', { gold: -2, rep: -2, unflag: 'nobles_angry' })),
  ], { flag: 'nobles_angry' }),
  E('light_crusade', 'political', 'rare', '☀️', 'La croisade de la Lumière', 'Les prêtres de la Lumière, vos alliés, proposent une croisade contre les créatures des Brumes.', [
    C('Bénir la croisade', 'coûte de la nourriture', 'troupes saintes', O(1, 'Des paladins rejoignent vos rangs.', { food: -2, army: { paladin: 2 }, rep: 4 })),
    C('Décliner', 'réputation', 'aucun', O(1, 'Les prêtres sont déçus.', { rep: -2 })),
  ], { flag: 'light_faith', level: 8 }),
  E('mist_rite', 'mist', 'rare', '🌫️', 'Le rite des Brumes', 'Les prêtres voilés vous invitent à leur rite secret, au cœur de la nuit.', [
    C('Participer au rite', 'risque 30 %', 'bâtiment ou malédiction', O(0.7, 'La brume vous accepte : un phare s’élève sur vos terres.', { building: 'mist_beacon' }), O(0.3, 'La brume vous rejette.', { morale: -8 })),
    C('Envoyer un émissaire', 'aucun', 'cristal', O(1, 'L’émissaire revient chargé de cristal.', { crystal: 2 })),
  ], { flag: 'mist_faith' }),
  E('boss_bard', 'common', 'rare', '🎶', 'La geste du tueur de monstres', 'Les bardes chantent vos victoires contre les boss des régions. On afflue pour voir le héros.', [
    C('Organiser une parade', 'coûte de l’or', 'réputation, emblème', O(1, 'La foule acclame votre héros.', { gold: -1, rep: 7, emblem: 'sword', morale: 10 })),
    C('Recruter parmi les admirateurs', 'aucun', 'soldats', O(1, 'Des jeunes gens s’enrôlent par dizaines.', { army: { swordsman: 6, archer: 6 } })),
  ], { bossKills: 1 }),
  E('explorer_guild', 'common', 'rare', '🧭', 'La guilde des explorateurs', 'Votre exploration de plusieurs régions attire des cartographes de tout le continent.', [
    C('Fonder une guilde', 'coûte de l’or', 'éclaireurs, bonus d’exploration', O(1, 'Les cartographes s’installent.', { gold: -2, scouts: 15, buff: buff('Guilde des explorateurs', '🧭', { explore: -0.25 }, 2880) })),
    C('Leur vendre vos cartes', 'aucun', 'or', O(1, 'Vos cartes valent de l’or.', { gold: 4 })),
  ], { regions: 3 }),
];

/* -------------------------------------------------------------------------- */
/*  Événements des Brumes (20)                                                 */
/* -------------------------------------------------------------------------- */
const MIST = [
  E('faceless_traveler', 'mist', 'rare', '🎭', 'Le Voyageur sans visage', 'Un voyageur sans visage demande l’hospitalité. Sa voix vient de partout.', [
    C('L’accueillir', 'inconnu', 'bénédiction ou malédiction', O(0.6, 'Au matin, il a disparu en laissant un présent.', { relicChance: 0.5, crystal: 2 }), O(0.4, 'Au matin, tous les miroirs du château sont brisés.', { buff: buff('Malédiction des miroirs', '🪞', { prod: -0.1 }, 240) })),
    C('Lui poser une question', 'aucun', 'savoir', O(1, '« Ton royaume vivra… si tu le mérites. »', { xp: 1.5, scouts: 5 })),
    C('Le chasser', 'risque 30 %', 'aucun', O(0.7, 'Il s’efface dans la brume.', {}), O(0.3, 'Sa malédiction s’abat sur vos troupes.', { morale: -10 })),
  ], { level: 4 }),
  E('mist_temple_appears', 'mist', 'rare', '⛩️', 'Temple apparu dans le brouillard', 'Au petit matin, un temple de cristal se dresse là où il n’y avait que des champs.', [
    C('L’explorer', 'risque 35 %', 'trésor', O(0.65, 'Le temple renferme un autel couvert d’offrandes.', { crystal: 3, item: 'epic' }), O(0.35, 'Des gardiens spectraux attaquent !', { fight: { mult: 1 }, crystal: 2 })),
    C('Y prier', 'aucun', 'bénédiction', O(1, 'Une paix profonde envahit le royaume.', { buff: buff('Bénédiction du Temple', '⛩️', { prod: 0.12, hp: 0.05 }, 600) })),
  ], { level: 4 }),
  E('night_whispers', 'mist', 'common', '🌙', 'Murmures nocturnes', 'Chaque nuit, des voix murmurent des noms depuis la brume.', [
    C('Écouter les murmures', 'risque 40 %', 'secrets', O(0.6, 'Les voix indiquent des chemins cachés.', { scouts: 8, xp: 0.5 }), O(0.4, 'Les voix rendent fous trois gardes.', { morale: -6 })),
    C('Brûler de l’encens', 'coûte du cristal', 'protection', O(1, 'Les murmures se taisent.', { crystal: -0.5 })),
    C('Les ignorer', 'aucun', 'aucun', O(1, 'Les murmures continuent…', { ...later(12, 48, O(0.5, 'Les murmures cessent d’eux-mêmes.', {}), O(0.5, 'Une silhouette sort de la brume et vole des vivres.', { food: -1.5 })) })),
  ]),
  E('passage_unknown', 'mist', 'rare', '🌀', 'Passage vers une région inconnue', 'Un tunnel lumineux s’ouvre dans la brume, vers des terres jamais vues.', [
    C('Envoyer des éclaireurs', 'coûte des éclaireurs', 'carte révélée', O(1, 'Vos éclaireurs reviennent avec des cartes précieuses.', { scouts: -5, reveal: 8, xp: 1 })),
    C('Y entrer avec le héros', 'risque 40 %', 'trésor légendaire ?', O(0.6, 'Le héros revient chargé de merveilles.', { item: 'epic', crystal: 2 }), O(0.4, 'Le héros revient blessé, l’esprit troublé.', { wound: true })),
    C('Sceller le passage', 'aucun', 'aucun', O(1, 'La lumière s’éteint.', {})),
  ], { level: 3 }),
  E('meteor_rain', 'mist', 'epic', '🌠', 'Pluie de météores', 'Le ciel se déchire : des pierres de feu tombent sur vos terres !', [
    C('Ramasser les fragments', 'risque 30 % : incendies', 'cristal stellaire', O(0.7, 'Les fragments sont du cristal pur !', { crystal: 5, emblem: 'star' }), O(0.3, 'Des incendies éclatent partout.', { crystal: 3, wood: -2 })),
    C('Bâtir un observatoire', 'coûte pierre et cristal', 'bâtiment spécial', O(1, 'L’Observatoire des étoiles est construit sur le cratère.', { stone: -2, crystal: -1, building: 'star_observatory' })),
  ], { level: 5 }),
  E('unicorn_mist', 'mist', 'epic', '🦄', 'La Licorne des Brumes', 'Une licorne d’argent paît dans vos jardins, sous la lune.', [
    C('L’approcher seul', 'aucun', 'bénédiction rare', O(1, 'Elle pose sa corne sur votre front.', { emblem: 'unicorn', buff: buff('Grâce de la Licorne', '🦄', { prod: 0.2, hp: 0.1 }, 1440), rep: 5 })),
    C('La capturer', 'risque 85 %', 'artefact légendaire', O(0.15, 'Incroyable, elle se laisse capturer !', { artefact: 'ar_oracle', rep: -5 }), O(0.85, 'Elle s’enfuit et la brume s’assombrit.', { rep: -5, buff: buff('Brume courroucée', '🌫️', { explore: 0.3 }, 720) })),
  ], { level: 5 }),
  E('phantom_king', 'mist', 'epic', '👻', 'Le Roi Fantôme', 'Le spectre du premier roi d’Ardenval apparaît dans la salle du trône.', [
    C('Lui demander conseil', 'aucun', 'sagesse royale', O(1, '« Gouverne avec justice, et la brume reculera. »', { rep: 8, xp: 2, title: 'Héritier du Roi Fantôme' })),
    C('Le défier', 'combat difficile', 'objet légendaire', O(1, 'Le Roi Fantôme tire son épée spectrale !', { fight: { mult: 1.6 }, item: 'legendary' })),
  ], { level: 6 }),
  E('mist_curse', 'mist', 'common', '💀', 'La brume noire', 'Une brume noire stagne sur les champs et les fait pourrir.', [
    C('Payer les prêtres des Brumes', 'coûte de l’or', 'malédiction levée', O(1, 'La brume se dissipe.', { gold: -1.5 })),
    C('Brûler les champs', 'pertes', 'malédiction stoppée', O(1, 'Les cendres purifient la terre.', { food: -2 })),
    C('Attendre', 'risque 60 %', 'aucun coût', O(0.4, 'La brume se dissipe seule.', {}), O(0.6, 'La malédiction s’étend.', { buff: buff('Malédiction noire', '💀', { food: -0.2 }, 480) })),
  ]),
  E('fairy_ring', 'mist', 'common', '🍄', 'Le cercle des fées', 'Un cercle de champignons lumineux est apparu dans la forêt.', [
    C('Y danser à la pleine lune', 'risque 30 %', 'bénédiction', O(0.7, 'Les fées vous offrent leur chance.', { buff: buff('Chance des fées', '🧚', { loot: 0.2, riddle: 0.3 }, 480) }), O(0.3, 'Les fées vous jouent un tour : vos réserves ont changé de place.', { wood: -1 })),
    C('Récolter les champignons', 'aucun', 'cristal', O(1, 'Ils se transforment en éclats de cristal.', { crystal: 1.5 })),
  ]),
  E('drowned_bell', 'mist', 'common', '🔔', 'La cloche engloutie', 'On entend une cloche sonner sous les eaux du lac.', [
    C('Plonger pour la chercher', 'risque 35 %', 'trésor', O(0.65, 'La cloche est en or massif !', { gold: 4 }), O(0.35, 'Un plongeur ne remonte pas.', { villagers: -1 })),
    C('Laisser sonner', 'aucun', 'aucun', O(1, 'La cloche se tait à l’aube.', {})),
  ]),
  E('shadow_twin', 'mist', 'rare', '🪞', 'Le double d’ombre', 'Votre héros a croisé… lui-même, dans la brume.', [
    C('Combattre le double', 'risque 50 %', 'puissance', O(0.5, 'Le héros absorbe son ombre et devient plus fort.', { xp: 3, buff: buff('Ombre absorbée', '🌑', { heroAtk: 0.25 }, 1440) }), O(0.5, 'Le double blesse votre héros et s’évanouit.', { wound: true })),
    C('Lui parler', 'aucun', 'secret', O(1, 'Le double vous révèle l’emplacement d’un trésor.', { gold: 3, scouts: 4 })),
  ], { level: 5 }),
  E('mist_beacon_ev', 'mist', 'rare', '🗼', 'Le phare oublié', 'Les ruines d’un phare se dressent au bord de la brume, sa flamme éteinte depuis des siècles.', [
    C('Rallumer le phare', 'coûte cristal et pierre', 'bâtiment spécial', O(1, 'Le Phare des Brumes éclaire vos terres.', { crystal: -1, stone: -2, building: 'mist_beacon' })),
    C('Piller ses pierres', 'aucun', 'pierre', O(1, 'Les pierres anciennes renforcent vos murs.', { stone: 3 })),
  ], { level: 4 }),
  E('blood_moon', 'mist', 'common', '🌑', 'Lune de sang', 'La lune est rouge. Les bêtes de la brume sont agitées.', [
    C('Doubler les gardes', 'coûte de la nourriture', 'sécurité', O(1, 'La nuit passe sans incident.', { food: -1 })),
    C('Chasser les bêtes', 'combat', 'trophées', O(1, 'Vos troupes chassent sous la lune rouge.', { fight: { mult: 0.8 }, crystal: 1.5 })),
  ]),
  E('lost_library', 'mist', 'rare', '📚', 'La bibliothèque engloutie', 'La brume a révélé une bibliothèque entière, intacte, au fond d’un ravin.', [
    C('Sauver les livres', 'coûte des éclaireurs', 'bâtiment spécial', O(1, 'La Grande Bibliothèque accueille les livres sauvés.', { scouts: -6, building: 'grand_library' })),
    C('Chercher un grimoire précis', 'risque 40 %', 'XP du héros', O(0.6, 'Le grimoire enseigne un art oublié.', { xp: 3 }), O(0.4, 'Le grimoire était piégé.', { wound: true })),
  ], { level: 6 }),
  E('mist_merchant', 'mist', 'common', '🧿', 'Le marchand de la brume', 'Un marchand sans ombre vend des fioles de brume en bouteille.', [
    C('Acheter une fiole', 'coûte de l’or', 'effet aléatoire', O(0.5, 'La fiole accélère vos ouvriers.', { gold: -1, buff: buff('Fiole de célérité', '⚗️', { buildTime: -0.2 }, 240) }), O(0.3, 'La fiole guérit vos soldats.', { gold: -1, buff: buff('Fiole de vie', '⚗️', { hp: 0.15 }, 240) }), O(0.2, 'La fiole était vide…', { gold: -1 })),
    C('Le dénoncer', 'aucun', 'aucun', O(1, 'Il se dissout dans l’air.', {})),
  ]),
  E('star_child_sign', 'mist', 'common', '✨', 'Lueurs dans les champs', 'Des lucioles dessinent des symboles dans les champs, toute la nuit.', [
    C('Recopier les symboles', 'aucun', 'savoir', O(1, 'Vos savants y voient une carte.', { scouts: 4, xp: 0.5 })),
    C('Les chasser', 'aucun', 'rien', O(1, 'Les lucioles s’envolent.', {})),
  ]),
  E('eternal_tree', 'mist', 'epic', '🌳', 'La graine éternelle', 'Un vieil ermite vous tend une graine qui luit d’une lumière verte.', [
    C('La planter au cœur du château', 'aucun', 'bénédiction durable, emblème', O(1, 'Un arbre jaillit en une nuit.', { emblem: 'tree', buff: buff('Arbre éternel', '🌳', { food: 0.15, wood: 0.15 }, 2880) })),
    C('La porter au héros', 'aucun', 'artefact', O(1, 'La graine se fond dans l’armure du héros.', { artefact: 'ar_worldtree' })),
  ], { level: 8 }),
  E('eye_of_mist', 'mist', 'rare', '👁️', 'L’Œil dans la brume', 'Un œil immense s’ouvre dans le ciel brumeux et fixe le château.', [
    C('Soutenir son regard', 'risque 50 %', 'vision', O(0.5, 'L’Œil vous juge digne et vous accorde sa vision.', { emblem: 'eye', reveal: 10 }), O(0.5, 'L’Œil vous juge indigne. Le peuple est terrifié.', { rep: -5, morale: -8 })),
    C('Fermer les volets', 'aucun', 'aucun', O(1, 'L’Œil se referme à l’aube.', {})),
  ], { level: 7, regions: 3 }),
  E('mist_army_ghosts', 'mist', 'rare', '⚔️', 'L’armée fantôme', 'Une armée de spectres défile en silence le long de vos remparts.', [
    C('Les saluer comme des frères d’armes', 'aucun', 'renforts spectraux', O(1, 'Les spectres rendent le salut et vous prêtent leur force.', { buff: buff('Armée fantôme', '👻', { atk: 0.12, def: 0.08 }, 600) })),
    C('Les attaquer', 'combat', 'reliques', O(1, 'Les spectres se retournent vers vous.', { fight: { mult: 1.2 }, relicChance: 0.4 })),
  ], { level: 7, bossKills: 1 }),
  E('mist_heart', 'mist', 'legendary', '💠', 'Le Cœur des Brumes', 'Au cœur du brouillard, une pierre bat comme un cœur. Celui qui la possède commande la brume.', [
    C('S’en emparer', 'inconnu', 'pouvoir absolu', O(0.75, 'La brume s’incline devant vous.', { artefact: 'ar_mistcrown', title: 'Maître du Cœur des Brumes', emblem: 'eye', cosmetic: 'banner_mist', rep: 10 }), O(0.25, 'Le Cœur vous rejette dans un cri : la brume envahit le royaume.', { buff: buff('Brume déchaînée', '🌫️', { prod: -0.2, explore: 0.5 }, 1440), rep: -5 })),
    C('Le protéger d’autrui', 'aucun', 'bénédiction', O(1, 'Le Cœur vous accorde sa gratitude.', { buff: buff('Gratitude du Cœur', '💠', { prod: 0.15, crystal: 0.25 }, 2880), cosmetic: 'banner_mist' })),
  ], { level: 10 }),
];

/* -------------------------------------------------------------------------- */
/*  Chaînes narratives (10 histoires en chapitres)                             */
/* -------------------------------------------------------------------------- */
/** Chapitre : { title, text, icon, choices }. Une issue `next: k` mène au chapitre k après `nextIn` heures. */
const CH = (icon, title, text, choices) => ({ icon, title, text, choices });

export const CHAINS = {
  mist_child: { name: 'L’Enfant des Brumes', icon: '👶', rarity: 'rare', cond: { level: 3 }, chapters: [
    CH('👶', 'Un enfant dans la brume', 'Vos éclaireurs ramènent un enfant trouvé seul dans la brume. Ses yeux sont d’argent.', [
      C('L’adopter au château', 'inconnu', 'suite de l’histoire', O(1, 'L’enfant s’installe au château. Il ne parle pas.', { food: -0.5, next: 1, nextIn: 8 })),
      C('Le confier au temple', 'inconnu', 'suite de l’histoire', O(1, 'Les prêtres l’accueillent, inquiets.', { next: 1, nextIn: 8, flag: 'child_temple' })),
      C('Le renvoyer dans la brume', 'remords ?', 'fin', O(1, 'L’enfant disparaît sans un bruit… on ne le reverra plus.', { rep: -5, end: true })),
    ]),
    CH('✨', 'Des pouvoirs étranges', 'L’enfant fait fleurir les champs d’un geste, mais les animaux le fuient et les nuits sont glaciales.', [
      C('L’encourager à utiliser ses dons', 'risque', 'pouvoir', O(1, 'Les récoltes doublent. Mais ses yeux s’assombrissent.', { food: 3, flag: 'child_power', next: 2, nextIn: 12 })),
      C('Lui apprendre la retenue', 'patience', 'sagesse', O(1, 'L’enfant apprend à contenir sa magie.', { flag: 'child_calm', next: 2, nextIn: 12 })),
    ]),
    CH('🌟', 'Le destin de l’enfant', 'L’enfant, devenu adolescent, se tient au bord de la brume. Elle l’appelle.', [
      C('Lui ordonner de rester', 'inconnu', 'héros légendaire ou boss secret', O(0.7, 'Il se retourne et sourit : il choisit votre royaume. Un héros légendaire est né !', { hero: { name: 'Ysel, l’Enfant des Brumes', cls: 'battlemage' }, building: 'shrine_child', title: 'Protecteur de l’Enfant', end: true }, 'good', 'child_calm'), O(0.3, 'La brume l’emporte. Il revient, changé, à la tête d’une armée d’ombres !', { fight: { mult: 1.5 }, relicChance: 1, end: true }, 'bad', 'child_power')),
      C('Le laisser choisir', 'inconnu', 'surprise', O(0.6, 'Il reste, par amour pour vous. Ses dons bénissent le royaume.', { building: 'shrine_child', rep: 10, end: true }, 'good'), O(0.4, 'Il part en vous laissant un cadeau : une graine de lumière.', { artefact: 'ar_worldtree', end: true })),
    ]),
  ] },
  black_feather: { name: 'La Confrérie du Corbeau', icon: '🐦‍⬛', rarity: 'rare', cond: { level: 5 }, chapters: [
    CH('🪶', 'La plume noire', 'Une plume noire est plantée dans la porte de la salle du trône, avec ces mots : « Nous voyons tout. »', [
      C('Enquêter discrètement', 'coûte de l’or', 'piste', O(1, 'Vos espions trouvent un premier nom.', { gold: -1, next: 1, nextIn: 10 })),
      C('Afficher votre mépris', 'aucun', 'provocation', O(1, 'La cour admire votre sang-froid.', { rep: 2, next: 1, nextIn: 10, flag: 'raven_taunt' })),
    ]),
    CH('🗡️', 'Le traître à la cour', 'Le nom mène à votre propre intendant. Il nie tout, en tremblant.', [
      C('L’arrêter', 'réputation', 'informations', O(1, 'Il avoue : la Confrérie prépare un coup.', { rep: -2, next: 2, nextIn: 12 })),
      C('Le suivre en secret', 'risque', 'remonter jusqu’au chef', O(0.7, 'Il vous mène au repaire de la Confrérie !', { next: 2, nextIn: 12, flag: 'raven_lair' }, null, 'raven_taunt'), O(0.3, 'Il vous sème et s’enfuit avec le sceau royal.', { gold: -2, next: 2, nextIn: 12 })),
    ]),
    CH('🐦‍⬛', 'Le Maître Corbeau', 'Le chef de la Confrérie vous fait face, masqué. « Rejoins-nous, ou tombe. »', [
      C('Les combattre', 'combat difficile', 'trésor de la Confrérie', O(1, 'Vos troupes assaillent le repaire !', { fight: { mult: 1.3 }, gold: 5, emblem: 'raven', title: 'Fléau du Corbeau', end: true })),
      C('Rejoindre la Confrérie', 'réputation', 'réseau d’espions', O(1, 'Vous devenez le Maître des ombres.', { rep: -10, emblem: 'raven', cosmetic: 'banner_shadow', buff: buff('Réseau d’espions', '🐦‍⬛', { def: 0.1, loot: 0.15 }, 2880), end: true })),
    ]),
  ] },
  dragon_egg: { name: 'L’Œuf de dragon', icon: '🥚', rarity: 'epic', cond: { level: 8 }, chapters: [
    CH('🥚', 'Un œuf brûlant', 'Des mineurs ont trouvé un œuf énorme, brûlant au toucher, au fond d’une mine.', [
      C('Le couver au château', 'risque', 'un dragon ?', O(1, 'L’œuf est placé près de la grande cheminée.', { next: 1, nextIn: 12 })),
      C('Le vendre à prix d’or', 'aucun', 'or', O(1, 'Un collectionneur paie une fortune.', { gold: 8, end: true })),
    ]),
    CH('🐉', 'L’éclosion', 'Un dragonneau rouge est né. Il dévore un mouton par jour.', [
      C('Le nourrir généreusement', 'coûte de la nourriture', 'dragon puissant', O(1, 'Le dragonneau grandit à vue d’œil.', { food: -3, next: 2, nextIn: 16, flag: 'dragon_fed' })),
      C('Le dresser à la dure', 'risque', 'dragon obéissant', O(1, 'Il obéit… mais vous regarde étrangement.', { next: 2, nextIn: 16, flag: 'dragon_harsh' })),
    ]),
    CH('🔥', 'Le dragon adulte', 'Votre dragon est adulte. Il déploie ses ailes au-dessus du royaume.', [
      C('Le garder comme protecteur', 'inconnu', 'dragon allié', O(0.75, 'Le dragon jure fidélité à votre lignée !', { emblem: 'dragon', title: 'Seigneur des Dragons', buff: buff('Dragon gardien', '🐉', { atk: 0.15, def: 0.15 }, 4320), end: true }, 'good', 'dragon_fed'), O(0.25, 'Le dragon brûle une aile du château et s’envole.', { wood: -4, stone: -3, end: true }, 'bad', 'dragon_harsh')),
      C('Le libérer', 'aucun', 'gratitude', O(1, 'Le dragon vous offre une écaille avant de partir.', { relic: 'dragonscale', rep: 6, end: true })),
    ]),
  ] },
  lost_prince: { name: 'Le Prince perdu', icon: '🤴', rarity: 'rare', cond: { level: 4 }, chapters: [
    CH('🤴', 'Un mendiant à la cour', 'Un mendiant prétend être le prince disparu de Valombre.', [
      C('Le croire et l’héberger', 'inconnu', 'suite', O(1, 'Il s’installe à la cour.', { next: 1, nextIn: 10 })),
      C('Le chasser', 'aucun', 'fin', O(1, 'Il part en maudissant votre nom.', { end: true })),
    ]),
    CH('📜', 'La preuve', 'Il montre une bague aux armes de Valombre. Mais un ambassadeur affirme qu’elle est volée.', [
      C('Croire le prince', 'risque', 'alliance', O(1, 'Vous prenez son parti.', { next: 2, nextIn: 12, flag: 'prince_believed' })),
      C('Croire l’ambassadeur', 'aucun', 'récompense', O(1, 'L’ambassadeur vous remercie.', { gold: 2, end: true })),
    ]),
    CH('👑', 'Le retour du roi', 'Le prince veut reconquérir son trône et vous demande une escorte.', [
      C('Lui donner une armée', 'combat', 'roi allié', O(1, 'Votre armée escorte le prince jusqu’à Valombre !', { fight: { mult: 1 }, title: 'Faiseur de rois', rep: 10, buff: buff('Alliance de Valombre', '🤝', { gold: 0.15, market: 0.1 }, 4320), end: true })),
      C('Lui donner de l’or seulement', 'coûte de l’or', 'gratitude', O(0.5, 'Il reprend son trône et vous rembourse au centuple.', { gold: -2, ...later(24, 48, O(1, 'Le roi de Valombre vous envoie un coffre d’or.', { gold: 8, item: 'epic' })), end: true }), O(0.5, 'Il échoue et disparaît.', { gold: -2, end: true })),
    ]),
  ] },
  plague_doctor: { name: 'Le Médecin au masque', icon: '🩺', rarity: 'rare', cond: { level: 3 }, chapters: [
    CH('🩺', 'Le médecin au masque', 'Un médecin au masque d’oiseau propose un remède contre la Fièvre des Brumes.', [
      C('Lui faire confiance', 'inconnu', 'remède', O(1, 'Il installe son laboratoire.', { gold: -1, next: 1, nextIn: 8 })),
      C('L’expulser', 'aucun', 'fin', O(1, 'Il part sans un mot.', { end: true })),
    ]),
    CH('⚗️', 'L’étrange remède', 'Le remède guérit… mais les guéris rêvent tous de la même tour noire.', [
      C('Continuer les soins', 'risque', 'peuple guéri', O(1, 'Toute la ville est guérie.', { rep: 6, villagers: 6, next: 2, nextIn: 12 })),
      C('Arrêter et enquêter', 'aucun', 'vérité', O(1, 'Vos gardes fouillent son laboratoire.', { next: 2, nextIn: 12, flag: 'doctor_investigated' })),
    ]),
    CH('🗼', 'La tour noire', 'Le médecin révèle son visage : c’est un ancien mage de la cour, banni. Il réclame son pardon.', [
      C('Le gracier', 'inconnu', 'héros mage', O(0.7, 'Il devient votre fidèle mage de cour.', { hero: { name: 'Corvin le Masqué', cls: 'battlemage' }, end: true }, 'good', 'doctor_investigated'), O(0.3, 'Il vous trahit et s’enfuit avec des grimoires.', { gold: -3, end: true }, 'bad')),
      C('Le juger', 'aucun', 'grimoires saisis', O(1, 'Ses grimoires enrichissent l’Académie.', { buff: buff('Grimoires saisis', '📖', { researchTime: -0.25 }, 2880), end: true })),
    ]),
  ] },
  giant_bones: { name: 'Les ossements du Géant', icon: '🦴', rarity: 'rare', cond: { level: 6 }, chapters: [
    CH('🦴', 'Des ossements immenses', 'Un glissement de terrain révèle le squelette d’un géant long de cent pas.', [
      C('Fouiller le site', 'coûte des éclaireurs', 'découvertes', O(1, 'Les fouilles commencent.', { scouts: -4, next: 1, nextIn: 10 })),
      C('Réduire les os en poudre (engrais)', 'aucun', 'nourriture', O(1, 'Vos champs n’ont jamais été aussi verts.', { food: 5, end: true })),
    ]),
    CH('💎', 'Le cœur de pierre', 'Dans la cage thoracique, une pierre bat encore faiblement.', [
      C('Prendre la pierre', 'risque', 'puissance', O(1, 'La pierre est ramenée au château.', { next: 2, nextIn: 14 })),
      C('Refermer la tombe', 'aucun', 'réputation', O(1, 'Le géant repose en paix.', { rep: 5, end: true })),
    ]),
    CH('🗿', 'Le réveil', 'La pierre s’illumine : la voix du géant résonne dans tout le royaume.', [
      C('Lui parler avec respect', 'inconnu', 'bénédiction du géant', O(0.7, 'Le géant vous confie son cœur.', { artefact: 'ar_titanheart', title: 'Ami des Géants', end: true }, 'good'), O(0.3, 'Le géant se lève, furieux !', { fight: { mult: 1.5 }, iron: 4, end: true })),
      C('Briser la pierre', 'aucun', 'cristal', O(1, 'Des éclats de cristal pur jaillissent.', { crystal: 6, end: true })),
    ]),
  ] },
  silver_mine: { name: 'La Mine d’argent maudite', icon: '⛏️', rarity: 'common', cond: { level: 3, building: { ironmine: 1 } }, chapters: [
    CH('⛏️', 'Le filon d’argent', 'Vos mineurs ont trouvé un filon d’argent… sous un ancien cimetière.', [
      C('Exploiter le filon', 'inconnu', 'richesse', O(1, 'L’argent coule à flots.', { gold: 3, next: 1, nextIn: 8 })),
      C('Respecter les morts', 'aucun', 'réputation', O(1, 'Le cimetière est épargné.', { rep: 4, end: true })),
    ]),
    CH('💀', 'Les morts s’éveillent', 'Chaque nuit, des mineurs disparaissent. On entend des os claquer dans les galeries.', [
      C('Nettoyer la mine', 'combat', 'mine sûre', O(1, 'Vos troupes descendent dans les ténèbres.', { fight: { mult: 0.9 }, next: 2, nextIn: 10 })),
      C('Murer la mine', 'aucun', 'fin', O(1, 'La mine est murée. Les morts se taisent.', { end: true })),
    ]),
    CH('👑', 'Le roi des morts', 'Au fond de la mine, un roi mort-vivant garde un trésor sur un trône d’argent.', [
      C('Lui proposer un pacte', 'inconnu', 'trésor', O(0.6, 'Il accepte de partager si vous lui rendez son repos.', { gold: 6, relicChance: 0.6, end: true }, 'good'), O(0.4, 'Il rit et lève son armée !', { fight: { mult: 1.2 }, gold: 4, end: true })),
      C('Le détruire', 'combat', 'trésor entier', O(1, 'Vos troupes chargent le trône d’argent !', { fight: { mult: 1.3 }, gold: 8, item: 'epic', end: true })),
    ]),
  ] },
  rebel_queen: { name: 'La Reine des Rebelles', icon: '🏹', rarity: 'epic', cond: { level: 7 }, chapters: [
    CH('🏹', 'La hors-la-loi', 'Une archère vole les riches pour nourrir les pauvres. Le peuple l’adore.', [
      C('La traquer', 'réputation', 'ordre', O(1, 'Vos gardes se lancent à sa poursuite.', { rep: -3, next: 1, nextIn: 10, flag: 'queen_hunted' })),
      C('Lui envoyer un message de paix', 'aucun', 'rencontre', O(1, 'Elle accepte de vous rencontrer.', { next: 1, nextIn: 10, flag: 'queen_peace' })),
    ]),
    CH('🌲', 'La rencontre en forêt', 'Elle vous attend au cœur de la forêt, entourée de cent archers.', [
      C('Lui offrir le pardon', 'aucun', 'alliée', O(1, 'Elle baisse son arc.', { rep: 5, next: 2, nextIn: 12 })),
      C('Tenter de la capturer', 'combat', 'prime', O(1, 'Les flèches pleuvent !', { fight: { mult: 1.1 }, gold: 3, rep: -6, end: true })),
    ]),
    CH('👸', 'La Reine des Bois', 'Elle propose de mettre ses archers à votre service… si vous baissez les impôts des pauvres.', [
      C('Accepter son marché', 'moins d’or', 'héroïne et archers', O(1, 'Elle devient la Reine des Bois à votre service !', { hero: { name: 'Maëlle des Bois', cls: 'ranger' }, army: { archer: 12 }, rep: 10, buff: buff('Impôts des pauvres réduits', '🪶', { gold: -0.08 }, 2880), end: true })),
      C('Refuser', 'aucun', 'fin', O(1, 'Elle disparaît dans les bois, déçue.', { end: true })),
    ]),
  ] },
  star_oracle: { name: 'L’Oracle des étoiles', icon: '🔮', rarity: 'rare', cond: { level: 5 }, chapters: [
    CH('🔮', 'Une prophétie', 'Une vieille oracle annonce : « Trois signes viendront. Au troisième, ton royaume changera. »', [
      C('L’écouter', 'aucun', 'prophétie', O(1, 'Vous attendez le premier signe.', { next: 1, nextIn: 12 })),
      C('L’enfermer pour folie', 'réputation', 'fin', O(1, 'L’oracle rit derrière les barreaux.', { rep: -3, end: true })),
    ]),
    CH('🌗', 'Le deuxième signe', 'Une éclipse. Puis une étoile tombe dans le lac. L’oracle vous presse de choisir : l’or ou la lumière.', [
      C('L’or', 'inconnu', 'richesse', O(1, 'L’oracle hoche la tête.', { flag: 'oracle_gold', next: 2, nextIn: 12 })),
      C('La lumière', 'inconnu', 'sagesse', O(1, 'L’oracle sourit.', { flag: 'oracle_light', next: 2, nextIn: 12 })),
    ]),
    CH('🌟', 'Le troisième signe', 'Le ciel s’ouvre. L’oracle tombe en transe et vous tend la main.', [
      C('Prendre sa main', 'inconnu', 'destin', O(0.5, 'Une vision de l’avenir vous est offerte : vous voyez chaque piège.', { artefact: 'ar_oracle', end: true }, null, 'oracle_light'), O(0.5, 'L’or du lac remonte à la surface !', { gold: 10, emblem: 'star', end: true }, null, 'oracle_gold')),
    ]),
  ] },
  frozen_knight: { name: 'Le Chevalier de givre', icon: '🧊', rarity: 'epic', cond: { level: 9 }, chapters: [
    CH('🧊', 'Un chevalier dans la glace', 'Vos éclaireurs ont trouvé un chevalier figé dans un bloc de glace, l’épée levée.', [
      C('Le ramener au château', 'coûte du bois (feu)', 'suite', O(1, 'Les feux brûlent jour et nuit autour du bloc.', { wood: -2, next: 1, nextIn: 12 })),
      C('Prendre son épée', 'aucun', 'objet', O(1, 'L’épée est d’une qualité exceptionnelle.', { item: 'epic', end: true })),
    ]),
    CH('❄️', 'Le dégel', 'Le chevalier ouvre les yeux. Il ne se souvient que d’un nom : Hrimvald.', [
      C('Lui raconter la Reine du Givre', 'aucun', 'quête', O(1, 'Ses yeux s’emplissent de rage froide.', { next: 2, nextIn: 14 })),
      C('Lui mentir', 'inconnu', 'chevalier loyal ?', O(1, 'Il vous croit… pour l’instant.', { flag: 'knight_lied', next: 2, nextIn: 14 })),
    ]),
    CH('⚔️', 'Le serment de givre', 'Le chevalier veut affronter la Reine du Givre et vous demande de l’accompagner.', [
      C('Lui jurer assistance', 'aucun', 'héros paladin', O(1, 'Il jure de servir votre royaume jusqu’à la victoire.', { hero: { name: 'Sire Edrik de Givre', cls: 'paladin' }, cosmetic: 'banner_azure', end: true })),
      C('Le retenir', 'inconnu', 'aucun', O(0.5, 'Il reste et forme vos chevaliers.', { army: { knight: 6 }, end: true }), O(0.5, 'Il part seul dans la tempête.', { end: true }, null, 'knight_lied')),
    ]),
  ] },
};

/** Tous les événements simples (hors chapitres). */
export const KINGDOM_EVENTS = [...COMMON, ...MILITARY, ...POLITICAL, ...MIST, ...FOLLOWUPS];
export const KINGDOM_EVENT_BY_ID = Object.fromEntries(KINGDOM_EVENTS.map((e) => [e.id, e]));

/** Rythme des événements. */
export const ROYAL = { minMinutes: 40, maxMinutes: 100, firstMinutes: 8, maxPending: 3, expireHours: 24, logMax: 200, chainStartChance: 0.18 };
