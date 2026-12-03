import { findPath, nearestFree, cellOf, isFree, CELL } from './navGrid.js';

// Bill's behaviour. Pure logic: no rendering. The game feeds it a `world`
// snapshot every frame and listens to the events it emits.
//
// States:  hide -> travel -> act (dig / eat / bait) -> travel -> hide ...
//          any time he notices you: flee -> hide
//          stepping on a trap: caught, or (on a miss) flee + remember.

// x of the wall with the doorway between the post side (west) and the main floor.
export const POST_SIDE_X = 36.6;

export const TUNING = {
  walk: 5.5,
  flee: 12,
  climb: 3.5,
  hideHome: [12, 22],
  hideGap: [8, 16],
  hideVisible: [6, 12],
  dig: 7,
  eat: 5,
  senseStill: 6,
  senseWalk: 12,
  senseRun: 22,
  senseLit: 18,
  disturbHidden: 6,
  // The Havahart live trap is the hardest: rats are wary of walking into a cage.
  catchBase: { snap: 0.35, glue: 0.28, cage: 0.1 },
  baitBonus: { snack: 0.2, pb: 0.12, cheese: 0.04, none: 0 },
  // Chance Bill puts a foot on a trap he isn't heading for (he usually
  // steps around them). Higher when fleeing or busy with a nearby goal.
  stepOnWalking: 0.2,
  stepOnFleeing: 0.5,
  stepOnNearGoal: 0.7,
  triggerRadius: 0.75,
  seenTime: 120,
  baitPull: { snack: 5, pb: 3.5, cheese: 1.5, none: 0 },
  cabinetBonus: 0.15,
  dangerRadius: 6,
  dangerTime: 150,
};

const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const pt = (p) => ({ x: p[0], z: p[1], y: p[2] || 0 });

export class RatAI {
  constructor({ grid, data, planters, rng = Math.random, emit = () => {} }) {
    this.grid = grid;
    this.data = data;
    this.routes = Object.fromEntries(Object.entries(data.routes).map(([k, v]) => [k, v.map(pt)]));
    this.hideouts = data.hideouts;
    this.planters = planters.map((p) => this.planterSpot(p));
    this.rng = rng;
    this.emit = emit;

    this.wariness = { snap: 0, glue: 0, cage: 0 };
    this.dangers = [];
    this.lastDug = {};
    this.lastHideout = null;
    this.traveled = 0;
    this.nextDropping = 12;

    const home = this.hideouts.find((h) => h.home);
    const top = this.routes[home.route].at(-1);
    this.pos = { ...top };
    this.heading = Math.PI / 2;
    this.down = [...this.routes[home.route]].reverse().slice(1);
    this.state = 'hide';
    this.hideout = home;
    this.timer = 25;
    this.path = [];
    this.goal = null;
    this.senseTimer = 0;
    this.speedNow = 0;
    this.passed = new Set();
  }

  // Where Bill stands to dig in a planter: the nearest free floor cell, then a
  // hop up onto the soil.
  planterSpot(p) {
    if (p.id === 'desk-bonsai') return { ...p, route: this.routes.bonsai };
    // Dig from the most open side of the pot, so the dirt he kicks out lands
    // in plain view rather than in a gap behind it.
    let cell = null;
    let bestOpen = -1;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const [i, j] = cellOf(p.x + Math.cos(a) * 1.3, p.z + Math.sin(a) * 1.3);
      if (!isFree(this.grid, i, j)) continue;
      let open = 0;
      for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) open += isFree(this.grid, i + di, j + dj) ? 1 : 0;
      if (open > bestOpen) {
        bestOpen = open;
        cell = [i, j];
      }
    }
    cell = cell || nearestFree(this.grid, p.x, p.z, 8);
    const ax = cell[0] * CELL;
    const az = cell[1] * CELL;
    const d = dist2(ax, az, p.x, p.z) || 1;
    const sx = p.x + ((ax - p.x) / d) * 0.45;
    const sz = p.z + ((az - p.z) / d) * 0.45;
    return { ...p, route: [{ x: ax, z: az, y: 0 }, { x: sx, z: sz, y: p.soilY }] };
  }

  get visible() {
    if (this.state === 'caught') return true;
    return !(this.state === 'hide' && this.hideout && !this.hideout.visible);
  }

  get activity() {
    return this.state === 'act' ? this.goal.kind : this.state;
  }

  // ---- planning -------------------------------------------------------

  costFn(world, fleeing) {
    const { player, traps, time } = world;
    const dangers = this.dangers.filter((d) => d.until > time);
    const armed = traps.filter((t) => t.armed && t.y < 0.3);
    const targetId = this.goal?.trap?.id;
    return (x, z) => {
      let c = 0;
      const dp = dist2(x, z, player.x, player.z);
      const avoid = fleeing ? 12 : 8;
      if (dp < avoid) c += (fleeing ? 14 : 5) * (1 - dp / avoid);
      for (const d of dangers) if (dist2(x, z, d.x, d.z) < d.r) c += 12;
      for (const t of armed) {
        if (t.id === targetId) continue;
        if (dist2(x, z, t.x, t.z) < 1.3) c += 3 + 4 * this.wariness[t.type] + (this.saw(t, time) ? 10 : 0);
      }
      return c;
    };
  }

  // Build a full 3D path: climb down from wherever Bill is, run across the
  // floor to `anchor`, then follow `tail` (climb up, crawl in, etc.).
  plan(world, anchor, tail, fleeing = false) {
    const prefix = this.down || [];
    const start = prefix.length ? prefix.at(-1) : this.pos;
    const floor = findPath(this.grid, start.x, start.z, anchor.x, anchor.z, this.costFn(world, fleeing));
    if (!floor) return false;
    this.path = [...prefix, ...floor.map(([x, z]) => ({ x, z, y: 0 })), ...tail];
    this.down = null;
    return true;
  }

  goTo(world, goal, fleeing = false) {
    let anchor;
    let tail;
    let down;
    if (goal.route) {
      const r = goal.route;
      const upTo = goal.routeIndex ?? r.length - 1;
      anchor = r[0];
      tail = r.slice(1, upTo + 1);
      down = r.slice(0, goal.finalPoint ? upTo + 1 : upTo).reverse();
      if (goal.finalPoint) tail = [...tail, goal.finalPoint];
    } else if (goal.hide) {
      anchor = goal.entry;
      tail = [goal.hide];
      down = [goal.entry];
    } else {
      anchor = goal.point;
      tail = [];
      down = [];
    }
    if (!this.plan(world, anchor, tail, fleeing)) return false;
    this.goal = { ...goal, downAfter: down };
    this.state = fleeing ? 'flee' : 'travel';
    this.passed = new Set();
    return true;
  }

  hideoutGoal(h) {
    if (h.route) return { kind: 'hide', hideout: h, route: this.routes[h.route] };
    return { kind: 'hide', hideout: h, entry: pt(h.entry), hide: pt(h.hide) };
  }

  // Goal for reaching a trap: on the floor, or via the raised route it sits on.
  trapGoal(trap) {
    if (trap.y < 0.3) return { kind: 'bait', trap, point: { x: trap.x, z: trap.z, y: 0 } };
    const r = this.routeFor(trap);
    if (!r) return null;
    return { kind: 'bait', trap, route: r.route, routeIndex: r.index, finalPoint: { x: trap.x, z: trap.z, y: trap.y } };
  }

  // Which raised route (if any) passes by a point? Used to decide whether a
  // trap on a counter, desk or cabinet is somewhere Bill actually goes.
  routeFor(p) {
    let best = null;
    const all = [...Object.values(this.routes), ...this.planters.map((pl) => pl.route)];
    for (const route of all) {
      route.forEach((q, i) => {
        if (i === 0) return;
        const dh = dist2(q.x, q.z, p.x, p.z);
        const dy = Math.abs(q.y - p.y);
        if (dh < 1.6 && dy < 0.45 && (!best || dh < best.d)) best = { route, index: i, d: dh };
        // Also accept points along the segment leading to q.
        const a = route[i - 1];
        if (Math.abs(a.y - q.y) < 0.05 && Math.abs(q.y - p.y) < 0.45) {
          const len = dist2(a.x, a.z, q.x, q.z) || 1;
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * (q.x - a.x) + (p.z - a.z) * (q.z - a.z)) / (len * len)));
          const sx = a.x + (q.x - a.x) * t;
          const sz = a.z + (q.z - a.z) * t;
          const ds = dist2(sx, sz, p.x, p.z);
          if (ds < 1.2 && (!best || ds < best.d)) best = { route, index: i - 1, d: ds };
        }
      });
    }
    return best;
  }

  // Did Bill watch the player put this trap down?
  saw(trap, time) {
    return trap.seenAt != null && time - trap.seenAt < TUNING.seenTime;
  }

  inDanger(x, z, time) {
    return this.dangers.some((d) => d.until > time && dist2(x, z, d.x, d.z) < d.r);
  }

  chooseNext(world, afterActivity = false) {
    const { player, traps, snacks, time } = world;
    const cands = [];
    const add = (w, goal, x, z) => {
      if (w <= 0) return;
      let weight = w / (1 + dist2(this.pos.x, this.pos.z, x, z) / 35);
      if (dist2(player.x, player.z, x, z) < 10) weight *= 0.15;
      if (this.inDanger(x, z, time)) weight *= 0.05;
      // Disco mode: the party is on the east side, so he keeps to the quiet
      // post side (west of the doorway by the phone booths and kitchen).
      if (world.disco) weight *= x < POST_SIDE_X ? 5 : 0.12;
      cands.push([weight, goal]);
    };

    for (const h of this.hideouts) {
      const at = h.route ? this.routes[h.route].at(-1) : pt(h.entry);
      let w = h.home ? 2.2 : 0.5;
      if (afterActivity) w *= 2;
      if (this.lastHideout === h.id) w *= 0.4;
      add(w, this.hideoutGoal(h), at.x, at.z);
    }
    for (const p of this.planters) {
      if (time - (this.lastDug[p.id] ?? -1e9) < 45) continue;
      add(1.2, { kind: 'dig', planter: p, route: p.route }, p.x, p.z);
    }
    for (const s of snacks) {
      if (!s.active) continue;
      add(3, { kind: 'eat', snack: s, route: this.routes[s.route] }, s.x, s.z);
    }
    for (const t of traps) {
      if (!t.armed || t.bait === 'none') continue;
      const goal = this.trapGoal(t);
      if (!goal) continue;
      const refuse = Math.min(0.9, 0.3 * this.wariness[t.type]);
      add(TUNING.baitPull[t.bait] * (1 - refuse) * (this.saw(t, time) ? 0.1 : 1), goal, t.x, t.z);
    }

    const total = cands.reduce((s, c) => s + c[0], 0);
    let r = this.rng() * total;
    const order = cands.sort((a, b) => b[0] - a[0]);
    let pick = order[0];
    for (const c of order) {
      r -= c[0];
      if (r <= 0) {
        pick = c;
        break;
      }
    }
    // Fall back through the list if a path can't be found.
    for (const c of [pick, ...order]) {
      if (this.goTo(world, c[1])) return;
    }
    this.state = 'hide';
    this.timer = 3;
  }

  flee(world) {
    const { player } = world;
    let best = null;
    for (const h of this.hideouts) {
      const at = h.route ? this.routes[h.route].at(-1) : pt(h.entry);
      const dPlayer = dist2(player.x, player.z, at.x, at.z);
      if (dPlayer < 10) continue;
      const score = dPlayer - 0.6 * dist2(this.pos.x, this.pos.z, at.x, at.z) + (h.visible ? 0 : 6) + (world.disco && at.x < POST_SIDE_X ? 25 : 0);
      if (!best || score > best.score) best = { h, score };
    }
    const h = best ? best.h : this.hideouts.find((x) => !x.visible);
    this.emit('squeak', { x: this.pos.x, z: this.pos.z });
    this.emit('flee', { hideout: h });
    if (!this.goTo(world, this.hideoutGoal(h), true)) {
      this.state = 'hide';
      this.timer = 4;
    }
  }

  // ---- senses ---------------------------------------------------------

  notices(world) {
    const { player } = world;
    const d = dist2(this.pos.x, this.pos.z, player.x, player.z);
    if (this.state === 'hide') {
      if (!this.hideout?.visible) return false;
      // At home on the cabinets he only spots you once you're up on a stool.
      const range = this.hideout.home ? (player.onStool ? 8 : 3) : TUNING.disturbHidden;
      return d < range || (world.lit && d < 10);
    }
    if (d < 4) return true;
    const sense = player.running ? TUNING.senseRun : player.moving ? TUNING.senseWalk : TUNING.senseStill;
    if (d < sense && world.los(this.pos.x, this.pos.z, player.x, player.z)) return true;
    return world.lit && d < TUNING.senseLit;
  }

  // ---- traps ----------------------------------------------------------

  catchChance(trap, targeted) {
    let p = TUNING.catchBase[trap.type] + TUNING.baitBonus[trap.bait];
    if (trap.y > 7) p += TUNING.cabinetBonus;
    if (targeted) p += 0.1;
    else if (trap.bait === 'none') p -= 0.15;
    p -= 0.08 * this.wariness[trap.type];
    if (trap.type === 'cage') return Math.max(0.04, Math.min(0.35, p));
    return Math.max(0.08, Math.min(0.92, p));
  }

  spring(world, trap, targeted) {
    const p = this.catchChance(trap, targeted);
    if (this.rng() < p) {
      this.state = 'caught';
      this.path = [];
      this.pos = { x: trap.x, y: trap.y, z: trap.z };
      this.emit('caught', { trap, chance: p });
      return true;
    }
    this.wariness[trap.type] += trap.type === 'cage' ? 2 : 1;
    this.dangers.push({ x: trap.x, z: trap.z, r: TUNING.dangerRadius, until: world.time + TUNING.dangerTime });
    this.emit('trapMiss', { trap, chance: p });
    if (this.pos.y > 0.3) this.down = targeted ? this.goal.downAfter : this.retrace();
    else this.down = null;
    this.flee(world);
    return false;
  }

  checkTraps(world) {
    for (const t of world.traps) {
      if (!t.armed || this.passed.has(t.id)) continue;
      if (Math.abs(t.y - this.pos.y) > 0.5) continue;
      if (dist2(t.x, t.z, this.pos.x, this.pos.z) > TUNING.triggerRadius) continue;
      if (this.goal?.trap?.id === t.id) continue; // handled on arrival
      // He usually notices a trap underfoot and steps around it.
      this.passed.add(t.id);
      const end = this.path.at(-1) || this.pos;
      const nearGoal = dist2(end.x, end.z, t.x, t.z) < 1.5 && Math.abs(end.y - t.y) < 0.5;
      let p = nearGoal ? TUNING.stepOnNearGoal : this.state === 'flee' ? TUNING.stepOnFleeing : TUNING.stepOnWalking;
      p *= Math.max(0.2, 1 - 0.25 * this.wariness[t.type]);
      if (this.saw(t, world.time)) p *= 0.3;
      if (t.type === 'cage') p *= 0.4; // he sniffs around a cage before going in
      if (this.rng() >= p) continue;
      this.spring(world, t, false);
      return true;
    }
    return false;
  }

  // Hit by something (the squirt gun): bolt for cover right now.
  scare(world) {
    if (this.state === 'caught') return;
    if (this.state === 'hide') this.down = this.downAfterHide();
    else if (this.state === 'act') this.down = this.goal.downAfter;
    else this.down = this.pos.y > 0.3 ? this.retrace() : null;
    this.hideout = null;
    this.flee(world);
  }

  // ---- update ---------------------------------------------------------

  update(dt, world) {
    if (this.state === 'caught') return;

    this.senseTimer -= dt;
    if (this.state !== 'flee' && this.senseTimer <= 0) {
      this.senseTimer = 0.15;
      if (this.notices(world)) {
        if (this.state === 'hide') this.down = this.downAfterHide();
        else if (this.state === 'act') this.down = this.goal.downAfter;
        else this.down = this.pos.y > 0.3 ? this.retrace() : null;
        this.flee(world);
        return;
      }
    }

    if (this.state === 'hide') {
      this.speedNow = 0;
      this.timer -= dt;
      if (this.timer <= 0) {
        this.down = this.downAfterHide();
        this.emit('emerge', { hideout: this.hideout });
        this.hideout = null;
        this.chooseNext(world);
      }
      return;
    }

    if (this.state === 'act') {
      this.speedNow = 0;
      this.timer -= dt;
      const g = this.goal;
      if (g.kind === 'eat' && !g.snack.active) this.timer = 0;
      if (this.timer <= 0) {
        if (g.kind === 'dig') {
          this.lastDug[g.planter.id] = world.time;
          this.emit('dug', { planter: g.planter });
        } else if (g.kind === 'eat' && g.snack.active) {
          this.emit('ate', { snack: g.snack });
        }
        this.down = g.downAfter;
        this.chooseNext(world, true);
      }
      return;
    }

    // travel / flee
    const g = this.goal;
    if (this.state === 'travel' && g) {
      if (g.kind === 'eat' && !g.snack.active) return this.replan(world);
      if (g.kind === 'bait' && (!g.trap.armed || g.trap.removed)) return this.replan(world);
    }
    if (this.followPath(dt, world)) return;
    if (this.path.length === 0) this.arrive(world);
  }

  replan(world) {
    // Climb back down along whatever we climbed up, then pick something else.
    this.down = this.pos.y > 0.3 ? this.retrace() : null;
    this.chooseNext(world);
  }

  retrace() {
    // Best effort: reverse the remaining route back to the floor.
    const r = this.goal?.route;
    if (!r) return [{ x: this.pos.x, z: this.pos.z, y: 0 }];
    return [...r].reverse().filter((p) => p.y <= this.pos.y + 0.01);
  }

  downAfterHide() {
    const h = this.hideout;
    if (!h) return null;
    if (h.route) return [...this.routes[h.route]].reverse().slice(1);
    return [pt(h.entry)];
  }

  // Move along the path. Returns true if something interrupted (trap).
  followPath(dt, world) {
    const fleeing = this.state === 'flee';
    let budget = dt;
    while (budget > 0 && this.path.length) {
      const target = this.path[0];
      const dx = target.x - this.pos.x;
      const dz = target.z - this.pos.z;
      const dy = target.y - this.pos.y;
      const dh = Math.hypot(dx, dz);
      const climbing = Math.abs(dy) > 0.15;
      const speed = (climbing ? TUNING.climb * (fleeing ? 1.8 : 1) : fleeing ? TUNING.flee : TUNING.walk) * (this.slow ?? 1);
      const len = Math.hypot(dh, dy);
      const step = speed * budget;
      if (dh > 0.01) this.heading = Math.atan2(dz, dx);
      if (len <= step) {
        this.pos = { x: target.x, y: target.y, z: target.z };
        this.path.shift();
        budget -= len / speed;
        this.traveled += dh;
      } else {
        const k = step / len;
        this.pos = { x: this.pos.x + dx * k, y: this.pos.y + dy * k, z: this.pos.z + dz * k };
        this.traveled += dh * k;
        budget = 0;
      }
      this.speedNow = speed;
      if (this.traveled > this.nextDropping && this.pos.y < 0.1) {
        this.traveled = 0;
        this.nextDropping = 10 + this.rng() * 10;
        if (this.rng() < 0.45) this.emit('dropping', { x: this.pos.x, z: this.pos.z });
      }
      if (this.checkTraps(world)) return true;
    }
    return false;
  }

  arrive(world) {
    const g = this.goal;
    if (!g) return this.chooseNext(world);
    if (g.kind === 'hide') {
      this.state = 'hide';
      this.hideout = g.hideout;
      this.lastHideout = g.hideout.id;
      const [a, b] = g.hideout.home ? TUNING.hideHome : g.hideout.visible ? TUNING.hideVisible : TUNING.hideGap;
      this.timer = a + this.rng() * (b - a);
      this.emit('hide', { hideout: g.hideout });
      return;
    }
    if (g.kind === 'bait') {
      this.spring(world, g.trap, true);
      return;
    }
    this.state = 'act';
    this.timer = g.kind === 'dig' ? TUNING.dig : TUNING.eat;
    this.emit(g.kind === 'dig' ? 'digStart' : 'eatStart', g);
  }
}
