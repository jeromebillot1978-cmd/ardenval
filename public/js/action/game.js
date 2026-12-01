/**
 * ============================================================================
 *  Moteur d'action-plateforme d'Ardenval (vue de côté, 60 images/s)
 * ============================================================================
 *  - Héros : course, saut variable (avec « temps de grâce » au bord des
 *    plateformes), frappe d'épée en arc, haches de jet (consomment des cœurs),
 *    recul et invulnérabilité brève quand il est touché.
 *  - 10 archétypes de monstres aux comportements distincts.
 *  - 10 boss avec un répertoire de coups bâti sur leurs capacités (charge,
 *    bond et onde de choc, rafales de feu, souffle, invocation, assauts
 *    multiples, orbe de drain, rugissement, bouclier) et capacités passives
 *    (régénération, fureur, carapace, perce-armure).
 *  - Collisions par tuiles, caméra, arène verrouillée, HUD dessiné.
 *  Forces calculées depuis le niveau du héros et celui du lieu : un lieu
 *  au-dessus de votre niveau frappe plus fort et encaisse davantage.
 * ============================================================================
 */
import { T, ROWS, SOLID, SPIKE, LEDGE, generateLevel, ARCHETYPE } from './level.js';
import { renderTiles, drawBackground, drawHero, drawEnemy, drawBoss, drawCandle, drawPickup, drawProjectile, drawDoor, theme } from './sprites.js';
import { sfx, startMusic, stopMusic } from './audio.js';
import { tr } from '../i18n/index.js';

export const W = 480, H = 272;
const G = 0.42, MAX_FALL = 7.5, RUN = 1.9, JUMP = -6.9;

const ARCH = {
  soldier:  { w: 12, h: 24, hp: 30, dmg: 12, speed: 0.55 },
  skeleton: { w: 10, h: 24, hp: 22, dmg: 10, speed: 0.4 },
  bat:      { w: 14, h: 10, hp: 8,  dmg: 8,  speed: 1.1, fly: true },
  caster:   { w: 12, h: 24, hp: 20, dmg: 12, speed: 0 },
  wolf:     { w: 22, h: 18, hp: 24, dmg: 12, speed: 0.9 },
  brute:    { w: 22, h: 32, hp: 85, dmg: 20, speed: 0.35, heavy: true },
  spider:   { w: 16, h: 12, hp: 24, dmg: 10, speed: 0, fly: true },
  ghost:    { w: 16, h: 22, hp: 28, dmg: 10, speed: 0.5, fly: true },
  knight:   { w: 14, h: 24, hp: 60, dmg: 16, speed: 0.45, heavy: true },
  champion: { w: 26, h: 40, hp: 260, dmg: 22, speed: 0.5, heavy: true },
};

const BOSS_BODY = {
  lich: { w: 40, h: 56, fly: true, moves: ['volley', 'summon', 'drain'] },
  dragon: { w: 70, h: 64, moves: ['breath', 'charge', 'leap'] },
  hydra: { w: 60, h: 70, moves: ['multi', 'volley', 'charge'] },
  giant: { w: 56, h: 80, moves: ['leap', 'charge', 'roar'] },
  wolflord: { w: 64, h: 52, moves: ['charge', 'multi', 'summon'] },
  spiderqueen: { w: 70, h: 54, moves: ['summon', 'leap', 'volley'] },
  colossus: { w: 60, h: 76, moves: ['leap', 'shield', 'charge'] },
  headless: { w: 64, h: 60, moves: ['charge', 'roar', 'multi'] },
  witch: { w: 40, h: 60, fly: true, moves: ['volley', 'drain', 'breath'] },
  kraken: { w: 60, h: 80, fixed: true, moves: ['leap', 'volley', 'multi'] },
};
const ABILITY_MOVE = { fear: 'roar', reflect: 'shield', lifedrain: 'drain', summon: 'summon', breath: 'breath', multi: 'multi' };

/**
 * Crée une partie.
 * @param canvas   canvas 480 × 272
 * @param run      session renvoyée par le serveur (lieu, niveau, héros, bestiaire, boss)
 * @param onEnd    appelé une fois : { won, retreat, kills, gold, time, bossDamage }
 */
export function createGame(canvas, run, onEnd) {
  const touchUI = !!canvas.closest?.('.has-touch');
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  const level = generateLevel(run);
  const tiles = renderTiles(level);
  const tc = tiles.getContext('2d');
  const th = theme(level);
  const L = run.hero.level;
  const mult = 1 + 0.09 * (run.lvl - 1);
  const input = { left: false, right: false, jump: false, attack: false, sub: false, pressed: {} };

  const hero = {
    x: level.start.x, y: level.start.y, w: 10, h: 24, vx: 0, vy: 0, facing: 1, onGround: false,
    maxHp: Math.round((100 + 6 * (L - 1)) * (1 + run.hero.hp)), hp: 0, hearts: 5,
    atk: 10 * (1 + 0.09 * (L - 1)) * (1 + run.hero.atk), defMult: 1 / (1 + run.hero.def),
    invuln: 0, knock: 0, coyote: 0, buffer: 0, attack: 0, attackMax: 16, attackCd: 0, subCd: 0, slow: 0,
    safe: { ...level.start },
  };
  hero.hp = hero.maxHp;

  const enemies = level.spawns.map((s) => {
    const a = ARCH[s.type];
    const hp = Math.round(a.hp * mult);
    return { ...s, w: a.w, h: a.h, hp, maxHp: hp, dmg: a.dmg * mult, speed: a.speed, fly: !!a.fly, heavy: !!a.heavy, vx: 0, vy: 0, dir: -1, t: Math.random() * 100, alive: true, flash: 0, cd: 60 + Math.random() * 60, windup: 0, onGround: false, baseY: s.y };
  });
  const candles = level.candles.map((k) => ({ ...k, w: 8, h: 14, alive: true }));
  const pickups = [];
  const projectiles = [];
  const particles = [];
  const door = level.exit ? { ...level.exit, w: 28, h: 48 } : null;

  const S = { t: 0, camX: 0, shake: 0, kills: 0, gold: 0, paused: false, over: null, overT: 0, msg: '', msgT: 0, boss: null, arenaClosed: false, startedAt: performance.now(), ended: false, bossStartHp: 0 };

  /* ------------------------------ Tuiles --------------------------------- */
  const tileAt = (cx, cy) => (cx < 0 || cx >= level.cols ? SOLID : cy < 0 ? 0 : cy >= ROWS ? 0 : level.grid[cy * level.cols + cx]);
  function setSolid(cx, cy) {
    level.grid[cy * level.cols + cx] = SOLID;
    tc.fillStyle = th.brick; tc.fillRect(cx * T, cy * T, T, T);
    tc.fillStyle = 'rgba(0,0,0,.35)'; tc.fillRect(cx * T, cy * T + 7, T, 1);
  }

  function moveX(e) {
    e.x += e.vx;
    e.hitWall = false;
    const y0 = Math.floor((e.y + 1) / T), y1 = Math.floor((e.y + e.h - 1) / T);
    if (e.vx > 0) {
      const cx = Math.floor((e.x + e.w) / T);
      for (let cy = y0; cy <= y1; cy++) if (tileAt(cx, cy) === SOLID) { e.x = cx * T - e.w - 0.01; e.vx = 0; e.hitWall = true; break; }
    } else if (e.vx < 0) {
      const cx = Math.floor(e.x / T);
      for (let cy = y0; cy <= y1; cy++) if (tileAt(cx, cy) === SOLID) { e.x = (cx + 1) * T + 0.01; e.vx = 0; e.hitWall = true; break; }
    }
  }
  function moveY(e) {
    const prevBottom = e.y + e.h;
    e.y += e.vy;
    e.onGround = false;
    const x0 = Math.floor((e.x + 1) / T), x1 = Math.floor((e.x + e.w - 1) / T);
    if (e.vy > 0) {
      const cy = Math.floor((e.y + e.h) / T);
      for (let cx = x0; cx <= x1; cx++) {
        const v = tileAt(cx, cy);
        if (v === SOLID || (v === LEDGE && prevBottom <= cy * T + 0.5)) { e.y = cy * T - e.h; e.vy = 0; e.onGround = true; break; }
      }
    } else if (e.vy < 0) {
      const cy = Math.floor(e.y / T);
      for (let cx = x0; cx <= x1; cx++) if (tileAt(cx, cy) === SOLID) { e.y = (cy + 1) * T; e.vy = 0; break; }
    }
  }
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const onSpike = (e) => {
    const x0 = Math.floor((e.x + 2) / T), x1 = Math.floor((e.x + e.w - 2) / T), cy = Math.floor((e.y + e.h - 2) / T);
    for (let cx = x0; cx <= x1; cx++) if (tileAt(cx, cy) === SPIKE) return true;
    return false;
  };
  const groundAhead = (e) => {
    const cx = Math.floor((e.dir > 0 ? e.x + e.w + 1 : e.x - 1) / T), cy = Math.floor((e.y + e.h + 2) / T);
    const v = tileAt(cx, cy);
    return v === SOLID || v === LEDGE;
  };

  /* ----------------------------- Effets ---------------------------------- */
  function burst(x, y, color, n = 8, speed = 2) {
    for (let k = 0; k < n; k++) particles.push({ x, y, vx: (Math.random() - 0.5) * speed * 2, vy: -Math.random() * speed * 1.5, life: 30 + Math.random() * 20, color });
  }
  function say(text, frames = 150) { S.msg = text; S.msgT = frames; }

  function hurtHero(dmg, fromX, pierce = false) {
    if (hero.invuln > 0 || S.over) return;
    hero.hp -= Math.max(1, Math.round(dmg * (pierce ? 1 : hero.defMult)));
    hero.invuln = 60;
    hero.knock = 14;
    hero.vx = (hero.x + hero.w / 2 < fromX ? -1 : 1) * 2.2;
    hero.vy = -3.6;
    S.shake = 8;
    sfx.hurt();
    burst(hero.x + 5, hero.y + 10, '#e04040', 6);
    if (hero.hp <= 0) { hero.hp = 0; finish(false); }
  }

  function dropFrom(x, y) {
    const r = Math.random();
    if (r < 0.45) pickups.push({ kind: 'heart', x, y, vy: -2, w: 8, h: 8, life: 600 });
    else if (r < 0.75) pickups.push({ kind: 'coin', x, y, vy: -2, w: 8, h: 8, life: 600 });
    else if (r < 0.88) pickups.push({ kind: 'meat', x, y, vy: -2, w: 10, h: 8, life: 600 });
  }

  function damageEnemy(e, dmg, fromX, isSub) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 6;
    sfx.hit();
    burst(e.x + e.w / 2, e.y + e.h / 2, '#f6e7b0', 5);
    if (!e.heavy) { e.vx = (e.x < fromX ? -1 : 1) * 2.4; e.knock = 10; if (!e.fly) e.vy = -2; }
    if (e.hp <= 0) {
      e.alive = false;
      S.kills++;
      sfx.kill();
      burst(e.x + e.w / 2, e.y + e.h / 2, e.type === 'ghost' ? '#d8e0f0' : '#9a2a3a', 14, 2.5);
      if (Math.random() < 0.5) dropFrom(e.x + e.w / 2, e.y);
      if (e.type === 'champion' && door) { door.locked = false; sfx.door(); say('La porte du trône s’ouvre !'); }
      if (level.tutorial && door && door.locked) {
        const left = enemies.filter((x) => x.alive && x.type !== 'bat').length;
        if (!left) { door.locked = false; sfx.door(); say('Victoire ! Rejoignez la porte →', 200); }
        else say(`Encore ${left} brigand${left > 1 ? 's' : ''} !`, 90);
      }
    }
    void isSub;
  }

  function damageBoss(b, dmg, isSub) {
    if (b.shield > 0 && !isSub) { hurtHero(dmg * 0.5, b.x + b.w / 2); burst(hero.x, hero.y + 8, '#7af0ff', 6); return; }
    if (isSub && b.abilities.includes('armor')) dmg *= 0.3;
    b.hp -= dmg;
    b.flash = 5;
    sfx.hit();
    burst(b.x + b.w / 2, b.y + b.h / 2, '#f6e7b0', 6);
    if (!b.enraged && b.abilities.includes('enrage') && b.hp < b.maxHp * 0.5) { b.enraged = true; S.shake = 20; sfx.roar(); say(`${b.name} entre en fureur !`); }
    if (b.hp <= 0) {
      b.hp = 0; b.dead = true;
      S.shake = 30; sfx.roar();
      for (let k = 0; k < 6; k++) setTimeout(() => burst(b.x + Math.random() * b.w, b.y + Math.random() * b.h, '#ffb347', 16, 3), k * 120);
      finish(true);
    }
  }

  /* ------------------------------- Héros --------------------------------- */
  function updateHero() {
    const pr = input.pressed;
    if (pr.jump) hero.buffer = 7;
    const spd = RUN * (hero.slow > 0 ? 0.6 : 1);
    if (hero.knock > 0) hero.knock--;
    else {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      hero.vx = dir * spd * (hero.attack > 0 && hero.onGround ? 0.35 : 1);
      if (dir && hero.attack <= 0) hero.facing = dir;
    }
    if (hero.onGround) hero.coyote = 6; else if (hero.coyote > 0) hero.coyote--;
    if (hero.buffer > 0) hero.buffer--;
    if (hero.buffer > 0 && hero.coyote > 0) { hero.vy = JUMP; hero.coyote = 0; hero.buffer = 0; sfx.jump(); }
    if (!input.jump && hero.vy < -2.6) hero.vy = -2.6; // saut variable
    hero.vy = Math.min(MAX_FALL, hero.vy + G);
    moveX(hero);
    if (S.arenaClosed) hero.x = Math.max(level.arena.x0 + T + 1, Math.min(level.arena.x1 - T - hero.w - 1, hero.x));
    moveY(hero);

    // Attaque à l'épée
    if (hero.attackCd > 0) hero.attackCd--;
    if (pr.attack && hero.attackCd <= 0) { hero.attack = hero.attackMax; hero.attackCd = 22; hero.hitSet = new Set(); sfx.swing(); }
    if (hero.attack > 0) {
      hero.attack--;
      const age = hero.attackMax - hero.attack;
      if (age >= 3 && age <= 11) {
        const hb = { x: hero.facing > 0 ? hero.x + hero.w : hero.x - 26, y: hero.y + 2, w: 26, h: 16 };
        for (const e of enemies) if (e.alive && !hero.hitSet.has(e) && overlap(hb, e)) { hero.hitSet.add(e); damageEnemy(e, hero.atk, hero.x + 5, false); }
        for (const k of candles) if (k.alive && overlap(hb, k)) breakCandle(k);
        const b = S.boss;
        if (b && !b.dead && !hero.hitSet.has(b) && overlap(hb, b)) { hero.hitSet.add(b); damageBoss(b, hero.atk, false); }
      }
    }
    // Hache de jet
    if (hero.subCd > 0) hero.subCd--;
    if (pr.sub && hero.subCd <= 0) {
      if (hero.hearts > 0) {
        hero.hearts--; hero.subCd = 26; sfx.axe();
        projectiles.push({ kind: 'axe', owner: 'hero', x: hero.x + 5, y: hero.y + 6, vx: 2.8 * hero.facing + hero.vx * 0.3, vy: -5.2, g: 0.22, r: 6, dmg: hero.atk * 1.4, life: 140, pierce: true, hit: new Set() });
      } else say('Plus de cœurs : brisez des chandelles !', 90);
    }
    // Pics et chutes
    if (onSpike(hero)) hurtHero(hero.maxHp * 0.15, hero.x + 5 - hero.facing * 4, true);
    if (hero.y > ROWS * T) { hero.x = hero.safe.x; hero.y = hero.safe.y - 4; hero.vx = hero.vy = 0; hero.invuln = 0; hurtHero(hero.maxHp * 0.2, hero.x, true); }
    if (hero.onGround && !onSpike(hero) && hero.knock <= 0) {
      const cx = Math.floor((hero.x + hero.w / 2) / T), cy = Math.floor((hero.y + hero.h + 2) / T);
      if (tileAt(cx - 1, cy) && tileAt(cx + 1, cy)) hero.safe = { x: hero.x, y: hero.y };
    }
    if (hero.invuln > 0) hero.invuln--;
    if (hero.slow > 0) hero.slow--;
    // Objets
    for (const p of pickups) {
      if (p.life <= 0 || !overlap(hero, p)) continue;
      p.life = 0;
      sfx.pickup();
      if (p.kind === 'heart') hero.hearts = Math.min(30, hero.hearts + 2);
      else if (p.kind === 'coin') S.gold += Math.round(8 * mult);
      else if (p.kind === 'meat') hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.3));
    }
    // Porte de sortie
    if (door && overlap(hero, door)) {
      if (door.locked) { if (S.msgT <= 0) say(level.tutorial ? 'Repoussez d’abord les brigands !' : 'La porte est scellée : terrassez le champion du château !', 120); }
      else finish(true);
    }
    // Arène du boss
    if (level.arena && !S.arenaClosed && hero.x > level.arena.triggerX) closeArena();
  }

  function breakCandle(k) {
    k.alive = false;
    sfx.candle();
    burst(k.x + 4, k.y + 4, '#ffcf5a', 6);
    dropFrom(k.x, k.y);
  }

  /* ------------------------------ Monstres ------------------------------- */
  function updateEnemy(e) {
    if (!e.alive) return;
    if (Math.abs(e.x - hero.x) > W) return; // endormi hors écran
    e.t++;
    if (e.flash > 0) e.flash--;
    const dx = hero.x - e.x, dy = hero.y - e.y, dist = Math.hypot(dx, dy);
    const face = () => { e.dir = dx > 0 ? 1 : -1; };
    if (e.knock > 0) {
      e.knock--;
      if (!e.fly) { e.vy = Math.min(MAX_FALL, e.vy + G); moveX(e); moveY(e); } else { e.x += e.vx; e.vx *= 0.85; }
    } else {
      switch (e.type) {
        case 'soldier': case 'skeleton': case 'brute': {
          const chase = Math.abs(dx) < 140 && Math.abs(dy) < 40;
          if (chase) face();
          else if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
          e.vx = e.dir * e.speed * (chase ? 1.4 : 1);
          if (chase && e.onGround && !groundAhead(e)) e.vx = 0;
          if (e.type === 'skeleton' && --e.cd <= 0 && Math.abs(dx) < 200) {
            e.cd = 150; face();
            projectiles.push({ kind: 'bone', owner: 'enemy', x: e.x + 5, y: e.y + 4, vx: dx / 60, vy: -5, g: 0.18, r: 5, dmg: e.dmg, life: 160 });
          }
          break;
        }
        case 'champion': {
          face();
          e.vx = Math.abs(dx) > 20 && Math.abs(dx) < 260 ? e.dir * e.speed : 0;
          if (--e.cd <= 0 && e.onGround && Math.abs(dx) < 220) {
            e.cd = 170; e.vy = -6.5; e.vx = e.dir * 1.6; e.slam = true;
          }
          if (e.slam && e.onGround && e.vy === 0) {
            e.slam = false; S.shake = 10; sfx.hit();
            for (const d of [-1, 1]) projectiles.push({ kind: 'wave', owner: 'enemy', x: e.x + e.w / 2, y: e.y + e.h - 8, vx: 3 * d, vy: 0, g: 0, r: 8, dmg: e.dmg * 0.8, life: 80, ground: true });
          }
          break;
        }
        case 'caster':
          face(); e.vx = 0;
          if (--e.cd <= 0 && Math.abs(dx) < 230 && Math.abs(dy) < 60) {
            e.cd = 130;
            const bolt = e.id === 'crossbow' || e.id === 'elitearcher';
            projectiles.push({ kind: bolt ? 'bolt' : 'fire', owner: 'enemy', x: e.x + 6, y: e.y + 10, vx: 2.6 * e.dir, vy: 0, g: 0, r: 4, dmg: e.dmg, life: 180 });
          }
          break;
        case 'wolf':
          if (e.onGround) {
            if (Math.abs(dx) < 150 && Math.abs(dy) < 40 && --e.cd <= 0) { face(); e.vy = -5; e.vx = e.dir * 2.8; e.cd = 90; }
            else if (e.cd > 60) { /* en l'air ou à l'atterrissage */ } else { if (e.hitWall || !groundAhead(e)) e.dir *= -1; e.vx = e.dir * e.speed; }
          }
          break;
        case 'knight':
          if (e.windup > 0) { e.windup--; e.vx = 0; if (e.windup === 0) { e.charge = 70; } }
          else if (e.charge > 0) { e.charge--; e.vx = e.dir * 3; if (e.hitWall) e.charge = 0; }
          else {
            if (Math.abs(dx) < 180 && Math.abs(dy) < 30 && --e.cd <= 0) { face(); e.windup = 30; e.cd = 120; }
            if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
            e.vx = e.dir * e.speed;
          }
          break;
        case 'bat':
          if (!e.awake && dist < 120) e.awake = true;
          if (e.awake) { face(); e.x += Math.sign(dx) * e.speed; e.y = e.baseY + Math.sin(e.t * 0.08) * 22 + (dy > 0 ? Math.min(30, e.t * 0.2) : 0); }
          break;
        case 'spider': {
          const below = Math.abs(dx) < 50;
          e.y += below ? Math.min(2, (e.anchorY + 120 - e.y) * 0.05) : (e.anchorY - e.y) * 0.04;
          e.y = Math.max(e.anchorY, e.y);
          break;
        }
        case 'ghost':
          face(); e.x += Math.sign(dx) * e.speed; e.y += Math.sign(dy + 4) * e.speed * 0.6 + Math.sin(e.t * 0.06) * 0.4;
          break;
        default: break;
      }
      if (!e.fly) { e.vy = Math.min(MAX_FALL, e.vy + G); moveX(e); moveY(e); if (e.y > ROWS * T) e.alive = false; }
    }
    if (overlap(hero, e)) hurtHero(e.dmg, e.x + e.w / 2);
  }

  /* -------------------------------- Boss --------------------------------- */
  function closeArena() {
    S.arenaClosed = true;
    for (let cy = 2; cy < 13; cy++) setSolid(level.arena.closeCol, cy);
    const body = BOSS_BODY[run.boss.id];
    const hpMax = Math.round(480 * mult);
    const moves = [...new Set([...body.moves, ...run.boss.abilities.map((a) => ABILITY_MOVE[a]).filter(Boolean)])];
    const floorY = 13 * T;
    S.boss = {
      ...run.boss, w: body.w, h: body.h, fly: !!body.fly, fixed: !!body.fixed, moves,
      x: level.arena.x1 - T * 4 - body.w, y: body.fly ? floorY - body.h - 50 : floorY - body.h, vx: 0, vy: 0, dir: -1,
      maxHp: hpMax, hp: Math.round(hpMax * (1 - Math.min(0.6, run.boss.wounds || 0))), dmg: 18 * mult,
      state: 'intro', timer: 90, flash: 0, shield: 0, regenT: 0, onGround: false, floorY,
    };
    S.bossStartHp = S.boss.hp;
    sfx.roar(); S.shake = 25;
    say(run.boss.name, 120);
    startMusic(true);
  }

  function spawnMinion(type, x) {
    const a = ARCH[type];
    const hp = Math.round(a.hp * mult);
    enemies.push({ id: type, type, x, y: type === 'bat' ? S.boss.floorY - 90 : S.boss.floorY - a.h, anchorY: 3 * T, w: a.w, h: a.h, hp, maxHp: hp, dmg: a.dmg * mult, speed: a.speed, fly: !!a.fly, heavy: !!a.heavy, vx: 0, vy: 0, dir: -1, t: 0, alive: true, flash: 0, cd: 60, windup: 0, baseY: S.boss.floorY - 90, awake: true });
  }

  function updateBoss() {
    const b = S.boss;
    if (!b || b.dead) return;
    if (b.flash > 0) b.flash--;
    if (b.shield > 0) b.shield--;
    const sp = b.enraged ? 1.4 : 1;
    const hx = hero.x + hero.w / 2, bx = b.x + b.w / 2;
    const toward = hx > bx ? 1 : -1;
    // Régénération passive
    if (b.abilities.includes('regen') && ++b.regenT >= 300) { b.regenT = 0; if (b.hp < b.maxHp) { b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.04); burst(bx, b.y + 10, '#7af07a', 10); } }

    b.timer--;
    switch (b.state) {
      case 'intro': if (b.timer <= 0) { b.state = 'idle'; b.timer = 60; } break;
      case 'idle':
        if (!b.fixed) { b.dir = toward; b.vx = toward * 0.5 * sp; }
        if (b.timer <= 0) {
          const opts = b.moves.filter((m) => m !== b.last && !(b.fixed && m === 'charge'));
          b.move = opts[Math.floor(Math.random() * opts.length)];
          b.last = b.move;
          b.state = 'move'; b.step = 0; b.timer = 40;
          if (b.move === 'charge' || b.move === 'multi') { b.dir = toward; b.vx = 0; }
        }
        break;
      case 'move':
        b.step++;
        doMove(b, toward, sp);
        break;
      default: break;
    }
    // Physique
    if (b.fly) {
      const targetY = b.floorY - b.h - 46 + Math.sin(S.t * 0.04) * 14;
      if (b.state !== 'move' || b.move !== 'charge') b.y += (targetY - b.y) * 0.05;
      b.x += b.vx;
    } else if (!b.fixed) {
      b.vy = Math.min(MAX_FALL, b.vy + G);
      moveX(b); moveY(b);
    }
    b.x = Math.max(level.arena.x0 + T + 2, Math.min(level.arena.x1 - T - b.w - 2, b.x));
    if (overlap(hero, { x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 8 })) hurtHero(b.dmg * sp, bx, b.abilities.includes('pierce'));
  }

  function shoot(b, kind, angle, speed, extra = {}) {
    const mx = b.x + b.w / 2 + b.dir * b.w * 0.35, my = b.y + b.h * 0.3;
    projectiles.push({ kind, owner: 'enemy', x: mx, y: my, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, g: 0, r: 5, dmg: b.dmg * 0.8 * (b.enraged ? 1.3 : 1), life: 200, pierce: b.abilities.includes('pierce'), ...extra });
  }

  function doMove(b, toward, sp) {
    const end = (cool = 50) => { b.state = 'idle'; b.timer = Math.round(cool / sp); b.vx = 0; };
    const aim = () => Math.atan2(hero.y + 10 - (b.y + b.h * 0.3), hero.x + 5 - (b.x + b.w / 2));
    switch (b.move) {
      case 'charge':
        if (b.step < 35) { b.flash = b.step % 8 < 4 ? 2 : 0; b.vx = 0; }
        else if (b.step === 35) { b.vx = b.dir * 4.2 * sp; if (b.fly) b.vy = 0; }
        else if (b.fly) { b.y += (hero.y - b.y - b.h / 2) * 0.06; if (b.step > 90) end(); }
        else if (b.hitWall || b.step > 110 || Math.abs(b.vx) < 0.1) { S.shake = 6; end(60); }
        break;
      case 'leap':
        if (b.fixed) {
          // Le kraken frappe le sol de ses tentacules : vagues de part et d'autre.
          if (b.step === 30) { S.shake = 14; for (const d of [-1, 1]) projectiles.push({ kind: 'wave', owner: 'enemy', x: b.x + b.w / 2, y: b.floorY - 10, vx: 3 * d * sp, vy: 0, g: 0, r: 8, dmg: b.dmg, life: 120 }); }
          if (b.step > 60) end();
          break;
        }
        if (b.fly) { b.move = 'volley'; b.step = 0; break; }
        if (b.step === 1) { b.vy = -8; b.vx = Math.max(-4, Math.min(4, (hero.x - b.x - b.w / 2) / 45)); }
        if (b.step > 8 && b.onGround) {
          S.shake = 14; sfx.hit();
          for (const d of [-1, 1]) projectiles.push({ kind: 'wave', owner: 'enemy', x: b.x + b.w / 2, y: b.floorY - 10, vx: 3.2 * d * sp, vy: 0, g: 0, r: 8, dmg: b.dmg, life: 110 });
          end(70);
        }
        break;
      case 'volley':
        if (b.step === 20 || (b.enraged && b.step === 45)) { const a = aim(); for (const off of [-0.25, 0, 0.25]) shoot(b, 'fire', a + off, 2.6); }
        if (b.step > 60) end();
        break;
      case 'breath':
        b.dir = toward;
        if (b.step > 15 && b.step < 70 && b.step % 5 === 0) shoot(b, 'fire', aim() + Math.sin(b.step * 0.3) * 0.3, 3.2);
        if (b.step > 80) end(70);
        break;
      case 'summon':
        if (b.step === 30) {
          const alive = enemies.filter((e) => e.alive && e.minion).length;
          if (alive < 4) {
            const type = ARCHETYPE[b.minion] || 'bat';
            for (const x of [level.arena.x0 + T * 3, level.arena.x1 - T * 5]) { spawnMinion(type, x); enemies[enemies.length - 1].minion = true; }
            burst(b.x + b.w / 2, b.y + 10, '#c07af0', 16);
          }
        }
        if (b.step > 50) end();
        break;
      case 'multi':
        if (b.step === 20 || b.step === 50) { b.dir = toward; b.vx = toward * 3.4 * sp; }
        if (b.step === 34 || b.step === 64) b.vx = 0;
        if (b.step > 75) end();
        break;
      case 'drain':
        if (b.step === 25) shoot(b, 'drain', aim(), 1.6, { homing: true, drain: true, r: 6, life: 220 });
        if (b.step > 45) end();
        break;
      case 'roar':
        if (b.step === 10) { sfx.roar(); S.shake = 40; hero.slow = 180; say('Terreur : vos jambes faiblissent…', 100); }
        if (b.step > 50) end();
        break;
      case 'shield':
        if (b.step === 5) { b.shield = 120; say('Bouclier ! Frappez avec vos haches.', 90); }
        if (b.step > 30) end(40);
        break;
      default: end();
    }
  }

  /* ---------------------------- Projectiles ------------------------------ */
  function updateProjectiles() {
    for (const p of projectiles) {
      if (p.life <= 0) continue;
      p.life--;
      if (p.homing) { const a = Math.atan2(hero.y + 10 - p.y, hero.x + 5 - p.x); p.vx += Math.cos(a) * 0.06; p.vy += Math.sin(a) * 0.06; const s = Math.hypot(p.vx, p.vy); if (s > 2) { p.vx *= 2 / s; p.vy *= 2 / s; } }
      p.vy += p.g;
      p.x += p.vx; p.y += p.vy;
      const box = { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 };
      if (p.owner === 'hero') {
        for (const e of enemies) if (e.alive && !p.hit.has(e) && overlap(box, e)) { p.hit.add(e); damageEnemy(e, p.dmg, p.x, true); }
        for (const k of candles) if (k.alive && overlap(box, k)) breakCandle(k);
        const b = S.boss;
        if (b && !b.dead && !p.hit.has(b) && overlap(box, b)) { p.hit.add(b); damageBoss(b, p.dmg, true); }
      } else if (overlap(box, hero)) {
        hurtHero(p.dmg, p.x, p.pierce);
        if (p.drain && S.boss) { S.boss.hp = Math.min(S.boss.maxHp, S.boss.hp + S.boss.maxHp * 0.06); burst(S.boss.x + S.boss.w / 2, S.boss.y + 10, '#8af07a', 10); }
        if (!p.ground) p.life = 0;
      }
      // Murs : les projectiles ennemis s'y brisent (sauf ondes de choc au sol)
      if (p.kind !== 'wave' && p.kind !== 'drain' && tileAt(Math.floor(p.x / T), Math.floor(p.y / T)) === SOLID) p.life = 0;
      if (p.y > ROWS * T + 40) p.life = 0;
    }
  }

  /* ------------------------------ Fin -------------------------------------- */
  function finish(won) {
    if (S.over) return;
    S.over = won ? 'win' : 'lose';
    S.overT = won ? 110 : 140;
    stopMusic();
    (won ? sfx.win : sfx.lose)();
  }
  function emitEnd(extra = {}) {
    if (S.ended) return;
    S.ended = true;
    stopMusic();
    const b = S.boss;
    onEnd({
      won: S.over === 'win', kills: S.kills, gold: S.gold, time: Math.round((performance.now() - S.startedAt) / 1000),
      bossDamage: b ? Math.max(0, (S.bossStartHp - b.hp) / b.maxHp) : 0, ...extra,
    });
  }

  /* ------------------------------ Boucle --------------------------------- */
  function update() {
    S.t++;
    if (S.msgT > 0) S.msgT--;
    if (S.shake > 0) S.shake--;
    if (S.over) {
      S.overT--;
      for (const q of particles) { q.x += q.vx; q.y += q.vy; q.vy += 0.1; q.life--; }
      if (S.overT <= 0) emitEnd();
      input.pressed = {};
      return;
    }
    updateHero();
    for (const e of enemies) updateEnemy(e);
    updateBoss();
    updateProjectiles();
    for (const p of pickups) { if (p.life <= 0) continue; p.life--; p.vy = Math.min(4, p.vy + 0.2); p.y += p.vy; const cy = Math.floor((p.y + p.h) / T), cx = Math.floor((p.x + 4) / T); const v = tileAt(cx, cy); if (v === SOLID || v === LEDGE) { p.y = cy * T - p.h; p.vy = 0; } }
    for (const q of particles) { q.x += q.vx; q.y += q.vy; q.vy += 0.1; q.life--; }
    // Ménage des listes
    if (S.t % 120 === 0) {
      for (const arr of [projectiles, pickups, particles]) { const keep = arr.filter((x) => x.life > 0); arr.length = 0; arr.push(...keep); }
    }
    // Caméra
    const maxCam = level.cols * T - W;
    let target = hero.x + hero.w / 2 - W / 2 + hero.facing * 30;
    if (S.arenaClosed) target = level.arena.x0;
    S.camX += (Math.max(0, Math.min(maxCam, target)) - S.camX) * 0.12;
    input.pressed = {};
  }

  function render() {
    const camX = Math.round(S.camX);
    const sx = S.shake ? (Math.random() - 0.5) * Math.min(6, S.shake) : 0;
    const sy = S.shake ? (Math.random() - 0.5) * Math.min(6, S.shake) : 0;
    drawBackground(c, level, camX, S.t, W, H);
    c.save();
    c.translate(-camX + Math.round(sx), Math.round(sy));
    c.drawImage(tiles, camX, 0, W + 2, H, camX, 0, W + 2, H);
    if (door) drawDoor(c, door, S.t);
    for (const k of candles) if (k.alive && Math.abs(k.x - camX - W / 2) < W) drawCandle(c, k, S.t);
    for (const p of pickups) if (p.life > 0 && (p.life > 120 || S.t % 8 < 5)) drawPickup(c, p, S.t);
    for (const e of enemies) if (e.alive && e.x > camX - 60 && e.x < camX + W + 60) drawEnemy(c, e, S.t);
    if (S.boss && (!S.boss.dead || S.over)) drawBoss(c, S.boss, S.t);
    drawHero(c, hero, S.t);
    for (const p of projectiles) if (p.life > 0) drawProjectile(c, p, S.t);
    for (const q of particles) if (q.life > 0) { c.fillStyle = q.color; c.globalAlpha = Math.min(1, q.life / 20); c.fillRect(Math.round(q.x), Math.round(q.y), 2, 2); }
    c.globalAlpha = 1;
    c.restore();
    drawHud();
  }

  function bar(x, y, w, h, ratio, color, back = '#2a0a12') {
    c.fillStyle = '#000'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = back; c.fillRect(x, y, w, h);
    c.fillStyle = color; c.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, ratio))), h);
  }
  function text(str, x, y, size = 8, color = '#efe2c4', align = 'left') {
    str = tr(str); // traduction (mise en cache) des textes dessinés
    c.font = `700 ${size}px "Cinzel", Georgia, serif`;
    c.textAlign = align; c.textBaseline = 'top';
    c.fillStyle = '#000'; c.fillText(str, x + 1, y + 1);
    c.fillStyle = color; c.fillText(str, x, y);
  }
  function drawHud() {
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 0, W, 26);
    text(`${run.hero.name} · niv. ${L}`, 6, 3, 8);
    bar(6, 14, 110, 6, hero.hp / hero.maxHp, '#d0304a');
    text(`${hero.hp}/${hero.maxHp}`, 120, 13, 7, '#f0b0b0');
    text(`♥ ${hero.hearts}`, 182, 10, 9, '#e0407a');
    text(`🪙 ${S.gold}`, 222, 10, 8, '#f2c94c');
    text(`☠ ${S.kills}`, 270, 10, 8, '#c0c0d0');
    text(`${run.name} · niv. ${run.lvl}`, W - 6, 3, 8, run.lvl > L + 4 ? '#ff6a5a' : run.lvl > L ? '#f0b060' : '#b8e0a0', 'right');
    // Progression dans le niveau
    if (!level.arena) { const prog = (hero.x / (level.cols * T)); bar(W - 106, 15, 100, 4, prog, '#e3b54a', '#2a2010'); }
    const b = S.boss;
    if (b) {
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(60, H - 22, W - 120, 18);
      text(b.name + (b.enraged ? ' — FUREUR' : '') + (b.shield > 0 ? ' — BOUCLIER' : ''), W / 2, H - 21, 7, '#f0d0a0', 'center');
      bar(70, H - 11, W - 140, 5, b.hp / b.maxHp, b.enraged ? '#ff3020' : '#c06030');
    }
    if (S.msgT > 0) text(S.msg, W / 2, 40, 9, '#f6d27a', 'center');
    if (S.paused) {
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, W, H);
      text('PAUSE', W / 2, H / 2 - 20, 18, '#f6d27a', 'center');
      text('Échap / P pour reprendre', W / 2, H / 2 + 6, 8, '#efe2c4', 'center');
    }
    if (S.over) {
      c.fillStyle = `rgba(0,0,0,${Math.min(0.65, (S.over === 'win' ? 110 : 140 - S.overT) / 80)})`; c.fillRect(0, 0, W, H);
      text(S.over === 'win' ? 'VICTOIRE' : 'VOTRE HÉROS EST TOMBÉ', W / 2, H / 2 - 14, 18, S.over === 'win' ? '#f6d27a' : '#ff6a5a', 'center');
    }
  }

  /* ------------------------------ Contrôle ------------------------------- */
  let raf = 0, last = 0, acc = 0, running = false;
  function frame(ts) {
    if (!running) return;
    if (!last) last = ts;
    acc += Math.min(100, ts - last);
    last = ts;
    while (acc >= 1000 / 60) { if (!S.paused) update(); acc -= 1000 / 60; }
    render();
    raf = requestAnimationFrame(frame);
  }

  startMusic(false);
  say(level.tutorial ? (touchUI ? 'Avancez ▶ et frappez ⚔️ les 3 brigands !' : 'Avancez (→) et frappez (J ou X) les 3 brigands !') : level.kind === 'enemy' ? 'Atteignez la salle du trône et terrassez son champion !' : level.kind === 'boss' ? 'Un grondement résonne au fond du repaire…' : 'Trouvez la sortie !', 240);

  return {
    input,
    start() { running = true; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); stopMusic(); },
    togglePause() { if (!S.over) S.paused = !S.paused; return S.paused; },
    isPaused() { return S.paused || !!S.over; },
    retreat() { if (!S.ended) { S.over = 'lose'; emitEnd({ won: false, retreat: true }); } },
    get state() { return { hero, S, level, enemies } },
  };
}
