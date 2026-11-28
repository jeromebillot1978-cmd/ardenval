/**
 * ============================================================================
 *  25 événements aléatoires
 * ============================================================================
 *  kind    : good | bad | buff | debuff | offer | raid | treasure
 *  weight  : probabilité relative ; minLevel : niveau requis du royaume
 *  buff    : modificateurs temporaires { prod, wood, stone, food, gold, atk, def } et durée
 *  Les effets précis sont appliqués par server/services/events.js.
 * ============================================================================
 */
export const RANDOM_EVENTS = [
  // Marchands itinérants
  { id: 'merchant',   kind: 'offer',    weight: 10, minLevel: 1,  icon: '🐫', title: 'Marchand ambulant' },
  { id: 'spices',     kind: 'offer',    weight: 6,  minLevel: 6,  icon: '🧺', title: 'Caravane d’épices' },
  { id: 'smuggler',   kind: 'offer',    weight: 4,  minLevel: 12, icon: '🦜', title: 'Contrebandier du port' },
  // Invasions
  { id: 'raid',       kind: 'raid',     weight: 9,  minLevel: 3,  icon: '🚩', title: 'Éclaireurs ennemis' },
  { id: 'horde',      kind: 'raid',     weight: 4,  minLevel: 15, icon: '🔥', title: 'Horde de pillards' },
  { id: 'deserters',  kind: 'good',     weight: 5,  minLevel: 5,  icon: '🏳️', title: 'Déserteurs ennemis' },
  // Trésors cachés
  { id: 'treasuremap', kind: 'treasure', weight: 7, minLevel: 2,  icon: '🗺️', title: 'Carte au trésor' },
  { id: 'goldvein',   kind: 'good',     weight: 8,  minLevel: 1,  icon: '🪙', title: 'Filon d’or' },
  { id: 'well',       kind: 'good',     weight: 6,  minLevel: 1,  icon: '🪣', title: 'Coffre dans le puits' },
  { id: 'pilgrim',    kind: 'good',     weight: 5,  minLevel: 1,  icon: '📿', title: 'Pèlerin reconnaissant' },
  // Festivals (bonus temporaires)
  { id: 'harvestfest', kind: 'buff',    weight: 6,  minLevel: 1,  icon: '🎉', title: 'Fête des moissons',      buff: { food: 0.30 }, seconds: 600 },
  { id: 'tournament', kind: 'buff',     weight: 5,  minLevel: 4,  icon: '🏇', title: 'Tournoi de chevalerie',  buff: { atk: 0.15 }, seconds: 600 },
  { id: 'fair',       kind: 'buff',     weight: 6,  minLevel: 2,  icon: '🎪', title: 'Grande foire',           buff: { gold: 0.30 }, seconds: 600 },
  { id: 'blessing',   kind: 'buff',     weight: 4,  minLevel: 8,  icon: '⛪', title: 'Bénédiction des cloches', buff: { prod: 0.15 }, seconds: 480 },
  // Catastrophes naturelles
  { id: 'flood',      kind: 'debuff',   weight: 4,  minLevel: 3,  icon: '🌊', title: 'Inondation',             buff: { food: -0.30 }, seconds: 480 },
  { id: 'drought',    kind: 'debuff',   weight: 4,  minLevel: 5,  icon: '☀️', title: 'Sécheresse',             buff: { food: -0.25 }, seconds: 600 },
  { id: 'earthquake', kind: 'bad',      weight: 3,  minLevel: 8,  icon: '🌋', title: 'Tremblement de terre' },
  { id: 'storm',      kind: 'bad',      weight: 5,  minLevel: 2,  icon: '⛈️', title: 'Tempête' },
  { id: 'fire',       kind: 'bad',      weight: 5,  minLevel: 1,  icon: '🔥', title: 'Incendie à la scierie' },
  { id: 'plague',     kind: 'bad',      weight: 3,  minLevel: 10, icon: '🤒', title: 'Épidémie' },
  { id: 'rats',       kind: 'bad',      weight: 5,  minLevel: 1,  icon: '🐀', title: 'Invasion de rats' },
  { id: 'winter',     kind: 'debuff',   weight: 3,  minLevel: 6,  icon: '❄️', title: 'Hiver précoce',          buff: { food: -0.20, wood: -0.10 }, seconds: 600 },
  // Bonnes nouvelles
  { id: 'migrants',   kind: 'good',     weight: 9,  minLevel: 1,  icon: '🧳', title: 'Familles de migrants' },
  { id: 'masons',     kind: 'good',     weight: 7,  minLevel: 1,  icon: '🪨', title: 'Guilde des maçons' },
  { id: 'harvest',    kind: 'good',     weight: 9,  minLevel: 1,  icon: '🌾', title: 'Récolte abondante' },
];
