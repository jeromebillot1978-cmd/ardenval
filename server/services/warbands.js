/**
 * ============================================================================
 *  Bandes ennemies errantes — IA ennemie visible sur la carte
 * ============================================================================
 *  • Apparition : à partir du niveau 5, toutes les ~8 min (3 bandes max),
 *    aux marches du royaume (8 à 14 cases du château).
 *  • Contre-sélection : la bande choisit des unités qui contrent la classe
 *    dominante de votre armée (cavalerie ▶ tireurs ▶ infanterie ▶ cavalerie).
 *  • Ciblage : elle vise le château ; si votre rempart est faible elle presse
 *    le pas (pas de 60 s au lieu de 90 s).
 *  • Arrivée au contact (distance ≤ 1) : elle se transforme en raid annoncé.
 *  • Le joueur peut l'intercepter avant (POST /api/game/warband).
 * ============================================================================
 */
import { GAME, ENEMIES, UNITS } from '../../public/shared/gameData.js';
import { mapCenter, enemyPower, stackPower, tileLevel } from '../../public/shared/rules.js';
import { enemyTargetPower, makeArmy, inBounds } from './worldgen.js';

const COUNTER_OF = { cavalry: 'infantry', ranged: 'cavalry', infantry: 'ranged', magic: 'cavalry', siege: 'cavalry' };

/** Classe dominante (en puissance) de l'armée du joueur. */
export function dominantClass(army) {
  const by = {};
  for (const [u, n] of Object.entries(army || {})) {
    if (!n || !UNITS[u]) continue;
    const c = UNITS[u].cls;
    by[c] = (by[c] || 0) + stackPower(UNITS[u], n);
  }
  return Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/** Armée d'un niveau donné, biaisée vers la classe qui contre `cls`. */
export function counterArmy(level, playerCls, target, rand = Math.random) {
  const want = COUNTER_OF[playerCls];
  const L = Math.min(level, 100);
  const pool = Object.entries(ENEMIES).filter(([, e]) => e.cls === want && e.where.includes('raid') && L >= e.lvl[0] - 3 && L <= e.lvl[1] + 6);
  if (!want || !pool.length) return makeArmy(level, 'raid', target, rand);
  const base = makeArmy(level, 'raid', target * 0.45, rand);
  const [id, e] = pool[Math.floor(rand() * pool.length)];
  base[id] = (base[id] || 0) + Math.max(1, Math.round((target * 0.55) / stackPower(e, 1)));
  return base;
}

const NAMES = ['Écorcheurs du Val', 'Compagnie Grise', 'Loups de Morne-Lande', 'Bannière Noire', 'Pillards des Cendres', 'Horde des Brumes', 'Lames Libres'];

export function tickWarbands(state, now, ctx) {
  state.warbands = state.warbands || [];
  if (!state.nextWarbandAt) state.nextWarbandAt = now + GAME.warbandSpawnSeconds * 1000;
  const c = mapCenter();
  // Apparition
  if ((state.level || 1) >= 5 && now >= state.nextWarbandAt) {
    state.nextWarbandAt = now + GAME.warbandSpawnSeconds * 1000 * (0.7 + Math.random() * 0.6);
    if (state.warbands.length < 3) {
      const d = 8 + Math.floor(Math.random() * 7);
      const side = Math.floor(Math.random() * 4);
      const t = Math.floor(Math.random() * (2 * d + 1)) - d;
      const [x, y] = side === 0 ? [c + t, c - d] : side === 1 ? [c + d, c + t] : side === 2 ? [c + t, c + d] : [c - d, c + t];
      if (inBounds(x, y)) {
        const lvl = Math.max(tileLevel(x, y), (state.level || 1) - 1);
        const army = counterArmy(lvl, dominantClass(state.army), enemyTargetPower(lvl) * 0.85);
        const wb = { id: Math.random().toString(36).slice(2, 9), name: NAMES[Math.floor(Math.random() * NAMES.length)], x, y, lvl, army, nextStep: now + GAME.warbandStepSeconds * 1000 };
        state.warbands.push(wb);
        ctx.notify('danger', '🏴 Bande errante repérée', `${wb.name} (niv. ${lvl}, puissance ${enemyPower(army)}) marche vers votre château depuis (${x + 1}, ${y + 1}). Interceptez-la sur la carte !`);
      }
    }
  }
  // Déplacement (rattrapage : plusieurs pas si le joueur était absent)
  const weakWall = (state.buildings.wall || 0) < Math.floor((state.level || 1) / 4);
  const step = (weakWall ? 60 : GAME.warbandStepSeconds) * 1000;
  for (const wb of [...state.warbands]) {
    let guard = 0;
    while (wb.nextStep <= now && guard++ < 50) {
      wb.x += Math.sign(c - wb.x);
      wb.y += Math.sign(c - wb.y);
      wb.nextStep += step;
      if (Math.max(Math.abs(wb.x - c), Math.abs(wb.y - c)) <= 1) {
        state.warbands = state.warbands.filter((w) => w !== wb);
        if (!state.pendingRaid) {
          state.pendingRaid = { at: now + GAME.raidWarningSeconds * 1000, army: wb.army, power: enemyPower(wb.army), from: wb.name };
          ctx.notify('danger', `⚔️ ${wb.name} à vos portes !`, `La bande attaquera dans ${Math.round(GAME.raidWarningSeconds / 60)} min. Renforcez vos défenses !`);
        }
        break;
      }
    }
  }
}

/** Vue publique des bandes (pour la carte). */
export const warbandsView = (state, now) => (state.warbands || []).map((w) => ({
  id: w.id, name: w.name, x: w.x, y: w.y, lvl: w.lvl, army: w.army, power: enemyPower(w.army),
  nextStep: Math.max(0, Math.ceil((w.nextStep - now) / 1000)),
}));
