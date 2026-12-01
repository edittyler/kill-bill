import * as THREE from 'three';
import office from './level/office.json';
import ratData from './rat/ratData.json';
import { buildLevel } from './level/buildLevel.js';
import { loadTextures } from './level/textures.js';
import { lineOfSight, roomAt } from './level/collision.js';
import { Player } from './player.js';
import { isTouchDevice, setupTouch } from './input/touch.js';
import { buildNavGrid, cellOf, isFree } from './rat/navGrid.js';
import { RatAI } from './rat/ratAI.js';
import { animateRat, buildRat } from './rat/ratModel.js';
import { Traps, TRAP_NAMES, BAIT_NAMES } from './game/traps.js';
import { Snacks } from './game/snacks.js';
import { Clues } from './game/clues.js';
import { aim, aimAt, buildSurfaces } from './game/surfaces.js';
import { Sfx } from './audio.js';

// URL switches for testing:
//   ?debug               show position and Bill's state
//   ?shot=x,z,yaw,pitch  skip the menu and frame a fixed camera (screenshots)
//   ?view=top            overhead map of the whole office
//   ?day                 daytime lighting instead of after-hours
const params = new URLSearchParams(location.search);
const touch = isTouchDevice();
if (touch) document.body.classList.add('touch');
const night = !params.has('day');
const START_DAY = 54;
const SECONDS_PER_DAY = 30;

// ---- renderer, scene, lights ----------------------------------------------

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = night ? 1.25 : 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const sky = night ? '#0d1424' : '#d9e4ec';
scene.background = new THREE.Color(sky);
scene.fog = new THREE.Fog(sky, 70, 160);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400);
scene.add(camera);

if (night) {
  scene.add(new THREE.HemisphereLight('#c9d4ff', '#4a3f35', 0.55));
  const moon = new THREE.DirectionalLight('#9fb4ff', 0.35);
  moon.position.set(-30, 60, 80);
  scene.add(moon);
  scene.add(new THREE.AmbientLight('#ffffff', 0.12));
} else {
  scene.add(new THREE.HemisphereLight('#fff6e6', '#7d6b58', 1.5));
  const sun = new THREE.DirectionalLight('#fff1d6', 1.2);
  sun.position.set(20, 60, 90);
  scene.add(sun);
  scene.add(new THREE.AmbientLight('#ffffff', 0.25));
}

const flashlight = new THREE.SpotLight('#fff4dd', 90, 50, 0.42, 0.45, 1.3);
flashlight.position.set(0.35, -0.35, 0);
flashlight.target.position.set(0.35, -0.35, -1);
camera.add(flashlight, flashlight.target);
flashlight.visible = night;

// ---- world --------------------------------------------------------------

const tex = await loadTextures();
const level = buildLevel(office, tex, { night });
scene.add(level.group);
const walls = level.colliders.filter((b) => b.wall);
const los = (ax, az, bx, bz) => lineOfSight(walls, ax, az, bx, bz);
const grid = buildNavGrid(level.colliders, { inside: (x, z) => roomAt(level.rooms, x, z) !== null });
const surfaces = buildSurfaces(office, level.colliders);

const player = new Player(camera, renderer.domElement, level.colliders);
player.spawn(level.spawn.x, level.spawn.z, level.spawn.yaw);

const traps = new Traps(scene);
const snacks = new Snacks(scene, ratData);
const clues = new Clues(scene);
const ratMesh = buildRat();
scene.add(ratMesh);
let sfx = null;
let ratLoop = null;

const where = (x, z) => roomAt(level.rooms, x, z) || 'somewhere';
let time = 0;

const ai = new RatAI({ grid, data: ratData, planters: level.planters, emit: onRatEvent });

// ---- HUD ----------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const menu = $('menu');
const hud = $('hud');
const touchLayer = $('touch');
const startBtn = $('start');
$('loading').hidden = true;

let toastTimer = 0;
function toast(text, seconds = 4) {
  $('toast').textContent = text;
  toastTimer = seconds;
}
let captionTimer = 0;
function caption(text, seconds = 3) {
  $('caption').textContent = text;
  captionTimer = seconds;
}

function updateInventory() {
  $('inv-snap').textContent = traps.inventory.snap;
  $('inv-glue').textContent = traps.inventory.glue;
  const bait = traps.currentBait();
  $('inv-bait').textContent = BAIT_NAMES[bait];
  $('inv-bait-n').textContent = bait === 'none' ? '' : traps.bait[bait];
  for (const el of document.querySelectorAll('.slot[data-slot]')) el.classList.toggle('active', el.dataset.slot === traps.type);
}
updateInventory();

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Which way is a sound, relative to where you're looking?
function direction(x, y, z) {
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  const a = Math.atan2(z - camera.position.z, x - camera.position.x) - Math.atan2(fwd.z, fwd.x);
  const ang = Math.atan2(Math.sin(a), Math.cos(a));
  let dir = Math.abs(ang) < 0.6 ? 'ahead' : Math.abs(ang) > 2.5 ? 'behind you' : ang > 0 ? 'to your right' : 'to your left';
  if (y - camera.position.y > 1.5) dir += ', up high';
  return dir;
}
const distTo = (x, z) => Math.hypot(x - player.x, z - player.z);

// ---- Bill's events --------------------------------------------------------

function onRatEvent(type, e) {
  switch (type) {
    case 'dug':
      clues.dirt(e.planter, time, where(e.planter.x, e.planter.z));
      break;
    case 'ate':
      snacks.remove(e.snack);
      clues.wrapper(e.snack, time, where(e.snack.x, e.snack.z));
      if (distTo(e.snack.x, e.snack.z) < 30) caption(`Wrapper crinkling ${direction(e.snack.x, e.snack.y, e.snack.z)}`);
      break;
    case 'dropping':
      clues.dropping(e.x, e.z, time, where(e.x, e.z));
      break;
    case 'squeak':
      sfx?.playAt(scene, 'squeak', ai.pos.x, ai.pos.y + 0.3, ai.pos.z, 0.9);
      if (distTo(e.x, e.z) < 40) caption(`Squeak! ${direction(e.x, ai.pos.y, e.z)}`);
      break;
    case 'trapMiss': {
      const t = e.trap;
      traps.spring(t);
      sfx?.playAt(scene, 'snap', t.x, t.y, t.z, 1);
      const w = ai.wariness[t.type];
      const lesson = w >= 2 ? ` He's getting wary of ${t.type} traps.` : ' Bill will remember that spot.';
      toast(t.type === 'snap' ? `SNAP! Missed him.${lesson}` : `Bill tore free of the glue trap.${lesson}`, 5);
      break;
    }
    case 'caught':
      traps.close(e.trap);
      sfx?.playAt(scene, 'snap', e.trap.x, e.trap.y, e.trap.z, 1);
      gameOver(e.trap);
      break;
    default:
  }
}

// ---- interaction ----------------------------------------------------------

let target = null; // what pressing E would do right now
const STOOL_REACH = 2.6;

function computeTarget() {
  camera.updateMatrixWorld();
  const snackHit = aimAt(camera, snacks.meshes, 6);
  if (snackHit) {
    const s = snackHit.object.userData.snack;
    return { kind: 'snack', snack: s, prompt: 'E: grab the snack (Bill\'s favourite bait)' };
  }
  const trapHit = aimAt(camera, traps.meshes, 6);
  if (trapHit) {
    const t = trapHit.object.userData.trap;
    return { kind: 'trap', trap: t, prompt: `E: pick up the ${TRAP_NAMES[t.type].toLowerCase()}${t.sprung ? ' (sprung)' : ''}` };
  }
  const clueHit = aimAt(camera, clues.meshes, 10);
  if (clueHit) {
    return { kind: 'clue', prompt: clues.describe(clueHit.object.userData.clueRef, time) };
  }
  const hit = aim(camera, surfaces, 7.5);
  if (hit && hit.normal.y > 0.85) {
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const spot = { x: hit.point.x, y: hit.point.y, z: hit.point.z, yaw: Math.atan2(-fwd.x, -fwd.z) };
    let ok;
    let why = '';
    if (spot.y < 0.2) {
      const [i, j] = cellOf(spot.x, spot.z);
      ok = isFree(grid, i, j);
      why = 'Too cramped for a trap here';
    } else {
      ok = !!ai.routeFor(spot);
      why = 'Bill never goes up here';
    }
    if (traps.inventory[traps.type] <= 0) {
      return { kind: 'none', spot, ok: false, prompt: `No ${TRAP_NAMES[traps.type].toLowerCase()}s left. Pick one up or switch traps.` };
    }
    const bait = traps.currentBait();
    return {
      kind: ok ? 'place' : 'none',
      spot,
      ok,
      prompt: ok ? `E: set a ${TRAP_NAMES[traps.type].toLowerCase()}${bait === 'none' ? ' (no bait)' : ` with ${BAIT_NAMES[bait].toLowerCase()}`}` : why,
    };
  }
  return null;
}

function nearStool() {
  return level.stools.some((s) => Math.hypot(s.x - player.x, s.z - player.z) < STOOL_REACH);
}

function use() {
  if (!playing || over) return;
  const t = target;
  if (!t) return;
  if (t.kind === 'snack') {
    snacks.remove(t.snack);
    traps.bait.snack++;
    traps.baitSel = 'snack';
    toast('Got a snack. Bill loves these: best bait you have.', 3);
  } else if (t.kind === 'trap') {
    traps.pickUp(t.trap);
    toast(`Picked up the ${TRAP_NAMES[t.trap.type].toLowerCase()}.`, 2);
  } else if (t.kind === 'place') {
    const trap = traps.place(t.spot);
    if (trap) {
      // If Bill is watching, he knows exactly where that trap is.
      const d = distTo(ai.pos.x, ai.pos.z);
      const watching = ai.visible && d < 16 && los(player.x, player.z, ai.pos.x, ai.pos.z);
      if (watching) trap.seenAt = time;
      const high = trap.y > 7 ? ' Right in his favourite hideout.' : '';
      const seen = watching ? ' Bill was watching you set it…' : '';
      toast(`${TRAP_NAMES[trap.type]} set${trap.bait === 'none' ? '' : ` with ${BAIT_NAMES[trap.bait].toLowerCase()}`}.${high}${seen}`, 3.5);
    }
  }
  updateInventory();
}

function toggleLight() {
  flashlight.visible = !flashlight.visible;
}

function climb() {
  if (!playing || over) return;
  const r = player.toggleStool(level.stools);
  if (r === 'on') toast('You climb up on the stool. You can reach the cabinet tops from here.', 3);
}

function action(act) {
  if (act === 'use') use();
  else if (act === 'trap') traps.cycleType();
  else if (act === 'bait') traps.cycleBait();
  else if (act === 'light') toggleLight();
  else if (act === 'stool') climb();
  updateInventory();
}

addEventListener('keydown', (e) => {
  if (!playing || over) return;
  if (e.code === 'Digit1') traps.cycleType('snap');
  else if (e.code === 'Digit2') traps.cycleType('glue');
  else if (e.code === 'KeyQ' || e.code === 'Digit3') traps.cycleBait();
  else if (e.code === 'KeyE') use();
  else if (e.code === 'KeyF') toggleLight();
  else if (e.code === 'Space') {
    e.preventDefault();
    climb();
  }
  updateInventory();
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (player.controls.isLocked && e.button === 0) use();
});

// ---- game flow ------------------------------------------------------------

let playing = false;
let started = false;
let over = false;

function setPlaying(on) {
  playing = on;
  menu.classList.toggle('hidden', on || over);
  hud.hidden = !on;
  touchLayer.hidden = !(on && touch);
}

function begin() {
  if (!sfx) {
    sfx = new Sfx(camera);
    ratLoop = sfx.attachLoop(ratMesh);
  }
  sfx.resume();
  if (!started) {
    started = true;
    toast("It's after hours. Bill is in here somewhere. Listen, and check the planters.", 6);
  }
}

if (touch) setupTouch(touchLayer, player, action);

startBtn.addEventListener('click', () => {
  begin();
  if (touch) {
    setPlaying(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    player.controls.lock();
  }
});
player.controls.addEventListener('lock', () => setPlaying(true));
player.controls.addEventListener('unlock', () => {
  setPlaying(false);
  startBtn.textContent = 'Resume';
});

function gameOver(trap) {
  over = true;
  const days = START_DAY + Math.floor(time / SECONDS_PER_DAY);
  $('end-days').textContent = days;
  $('end-time').textContent = fmt(time);
  $('end-traps').textContent = traps.placed;
  $('end-misses').textContent = traps.misses;
  const spot = trap.y > 7 ? 'on top of the kitchen cabinets, right where he lived' : `in the ${where(trap.x, trap.z)}`;
  $('end-line').textContent = `Bill is dead. ${trap.type === 'snap' ? 'Snap trap' : 'Glue trap'}, ${spot}. The snacks are safe.`;
  let best = null;
  try {
    best = Number(localStorage.getItem('killbill.best')) || null;
    if (!best || time < best) localStorage.setItem('killbill.best', String(time));
  } catch {
    // Storage unavailable (private mode); skip the best time.
  }
  $('end-best').textContent = best && best < time ? `Your best: ${fmt(best)}` : 'New best time!';
  setTimeout(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    hud.hidden = true;
    touchLayer.hidden = true;
    menu.classList.add('hidden');
    $('end').hidden = false;
  }, 1800);
}
$('again').addEventListener('click', () => location.reload());

// ---- test hooks -----------------------------------------------------------

let overhead = null;
if (params.has('shot')) {
  const [x, z, yaw = 0, pitch = 0] = params.get('shot').split(',').map(Number);
  player.spawn(x, z, yaw);
  player.euler.x = (pitch * Math.PI) / 180;
  camera.quaternion.setFromEuler(player.euler);
  started = true;
  setPlaying(true);
} else if (params.get('view') === 'top') {
  level.ceiling.visible = false;
  const aspect = innerWidth / innerHeight;
  const h = 66;
  overhead = new THREE.OrthographicCamera((-h * aspect) / 2, (h * aspect) / 2, h / 2, -h / 2, 1, 200);
  overhead.position.set(34.15, 100, 29.75);
  overhead.lookAt(34.15, 0, 29.75);
  menu.classList.add('hidden');
}
const debugEl = $('debug');
if (params.has('debug')) debugEl.hidden = false;

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- frame loop -----------------------------------------------------------

const timer = new THREE.Timer();
timer.connect(document);
let lastRoom = '';
let aimTimer = 0;
let loopCaptionTimer = 0;
let lastRatY = ai.pos.y;
const camDir = new THREE.Vector3();

function billIsLit() {
  if (!flashlight.visible || !ai.visible) return false;
  const v = new THREE.Vector3(ai.pos.x - camera.position.x, ai.pos.y + 0.3 - camera.position.y, ai.pos.z - camera.position.z);
  const d = v.length();
  if (d > 35) return false;
  camera.getWorldDirection(camDir);
  if (v.normalize().dot(camDir) < Math.cos(flashlight.angle * 0.85)) return false;
  return los(camera.position.x, camera.position.z, ai.pos.x, ai.pos.z);
}

renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05);
  const active = playing && !over;

  if (active && !params.has('shot')) player.update(dt);
  const lit = billIsLit();

  if (active || (params.has('shot') && !over)) {
    time += dt;
    ai.update(dt, {
      player: { x: player.x, z: player.z, moving: player.moving, running: player.running, onStool: !!player.onStool },
      traps: traps.list,
      snacks: snacks.list,
      time,
      lit,
      los,
    });
    snacks.update(dt);
    clues.update(time);
  }

  // Bill's body
  ratMesh.visible = ai.visible;
  ratMesh.position.set(ai.pos.x, ai.pos.y, ai.pos.z);
  ratMesh.rotation.y = -ai.heading;
  const climbing = Math.abs(ai.pos.y - lastRatY) > dt * 0.5;
  lastRatY = ai.pos.y;
  const pose =
    ai.state === 'caught' ? 'caught' : ai.state === 'act' ? ai.goal.kind : ai.state === 'hide' ? 'idle' : climbing ? 'climb' : 'move';
  animateRat(ratMesh, dt, pose, ai.speedNow, lit);

  // Bill's sounds
  if (sfx && ratLoop) {
    const loop = !active ? null : pose === 'move' || pose === 'climb' ? 'scurry' : pose === 'dig' ? 'dig' : pose === 'eat' ? 'crinkle' : null;
    sfx.setLoop(ratLoop, loop, ai.state === 'flee' ? 1 : 0.7);
    loopCaptionTimer -= dt;
    if (loop && loopCaptionTimer <= 0 && distTo(ai.pos.x, ai.pos.z) < 26) {
      loopCaptionTimer = 6;
      const what = { scurry: 'Tiny feet scurrying', dig: 'Scratching and digging', crinkle: 'Something crinkling' }[loop];
      caption(`${what} ${direction(ai.pos.x, ai.pos.y, ai.pos.z)}`);
    }
  }

  // Aim + prompt
  if (active) {
    aimTimer -= dt;
    if (aimTimer <= 0) {
      aimTimer = 0.08;
      target = computeTarget();
      let prompt = target?.prompt || '';
      if (!player.onStool && nearStool()) prompt = prompt ? `${prompt}  ·  Space: climb the stool` : 'Space: climb the stool';
      if (player.onStool) prompt = prompt ? `${prompt}  ·  Move to step down` : 'Move to step down';
      $('prompt').textContent = prompt;
      traps.showGhost(target && (target.kind === 'place' || target.kind === 'none') && target.spot ? target.spot : null, target?.ok);
    }
  } else {
    traps.showGhost(null);
  }

  if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').textContent = '';
  if (captionTimer > 0 && (captionTimer -= dt) <= 0) $('caption').textContent = '';

  $('day-count').textContent = START_DAY + Math.floor(time / SECONDS_PER_DAY);
  $('clock').textContent = fmt(time);

  const room = roomAt(level.rooms, player.x, player.z) || '';
  if (room !== lastRoom) {
    $('room').textContent = room;
    $('room').hidden = !room;
    lastRoom = room;
  }
  if (!debugEl.hidden) {
    debugEl.textContent = `you ${player.x.toFixed(1)},${player.z.toFixed(1)} | Bill ${ai.state}${ai.goal ? `:${ai.goal.kind}` : ''} ${ai.pos.x.toFixed(1)},${ai.pos.z.toFixed(1)},${ai.pos.y.toFixed(1)} | wary snap ${ai.wariness.snap} glue ${ai.wariness.glue}`;
  }
  renderer.render(scene, overhead || camera);
});

// Exposed for automated checks (Playwright).
function worldNow() {
  return {
    player: { x: player.x, z: player.z, moving: player.moving, running: player.running, onStool: !!player.onStool },
    traps: traps.list,
    snacks: snacks.list,
    time,
    lit: billIsLit(),
    los,
  };
}
window.__game = {
  player, level, scene, ai, traps, snacks, clues, grid, camera,
  get time() { return time; },
  get over() { return over; },
  test: {
    aimNow: () => (target = computeTarget()),
    use,
    climb,
    look(x, z, yaw, pitch, y) {
      player.spawn(x, z, yaw);
      player.euler.x = (pitch * Math.PI) / 180;
      camera.quaternion.setFromEuler(player.euler);
      if (y != null) camera.position.y = y;
    },
    // Run Bill's brain fast (no rendering) for automated playtests.
    simulate(seconds, until = null) {
      for (let t = 0; t < seconds && !over; t += 0.05) {
        time += 0.05;
        ai.update(0.05, worldNow());
        snacks.update(0.05);
        clues.update(time);
        if (until && until(ai)) break;
      }
      return { time, state: ai.state, over };
    },
  },
};
