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
import { DirtSpray } from './game/dirtSpray.js';
import { Disco, buildDiscoButton, DISCO_BUTTON } from './game/disco.js';
import { Traps, TRAP_NAMES, BAIT_NAMES } from './game/traps.js';
import { Snacks } from './game/snacks.js';
import { Clues } from './game/clues.js';
import { aim, aimAt, buildSurfaces } from './game/surfaces.js';
import { Sfx } from './audio.js';
import { setupFx } from './fx.js';
import { buildStairwell, groundAt } from './level/stairwell.js';
import { signTexture } from './level/textures.js';
import { submitScore, topScores } from './leaderboard.js';
import { SquirtGun, buildEggBox, buildSquirtGun, animateEggBox, HITS_TO_KILL, viewModelLook } from './game/squirtgun.js';

// URL switches for testing:
//   ?debug               show position and Bill's state
//   ?shot=x,z,yaw,pitch  skip the menu and frame a fixed camera (screenshots)
//   ?view=top            overhead map of the whole office
//   ?day                 daytime lighting instead of after-hours
const params = new URLSearchParams(location.search);
const touch = isTouchDevice();
if (touch) document.body.classList.add('touch');
// Control names for hints: keys on a computer, on-screen buttons on touch.
const KEY = touch
  ? { use: 'Tap Use', stool: 'Tap Stool', drop: 'Put down button', squirt: 'Hold Squirt' }
  : { use: 'E', stool: 'Space', drop: 'G', squirt: 'Click (hold to spray)' };
const night = !params.has('day');
// Day 1 of the hunt = eight months (~243 days) of Bill + 1.
const START_DAY = 244;
const SECONDS_PER_DAY = 30;

// ---- renderer, scene, lights ----------------------------------------------

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = night ? 1.25 : 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const fills = []; // ambient/hemisphere lights, dimmed in High quality
const sky = night ? '#0d1424' : '#d9e4ec';
scene.background = new THREE.Color(sky);
scene.fog = new THREE.Fog(sky, 70, 160);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 400);
scene.add(camera);

if (night) {
  fills.push([scene.add(new THREE.HemisphereLight('#c9d4ff', '#4a3f35', 0.55)).children.at(-1), 0.55]);
  const moon = new THREE.DirectionalLight('#9fb4ff', 0.35);
  moon.position.set(-30, 60, 80);
  scene.add(moon);
  fills.push([scene.add(new THREE.AmbientLight('#ffffff', 0.12)).children.at(-1), 0.12]);
} else {
  fills.push([scene.add(new THREE.HemisphereLight('#fff6e6', '#7d6b58', 1.5)).children.at(-1), 1.5]);
  const sun = new THREE.DirectionalLight('#fff1d6', 1.2);
  sun.position.set(20, 60, 90);
  scene.add(sun);
  fills.push([scene.add(new THREE.AmbientLight('#ffffff', 0.25)).children.at(-1), 0.25]);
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
buildStairwell(scene, tex, level.colliders, signTexture);
const walls = level.colliders.filter((b) => b.wall);
const los = (ax, az, bx, bz) => lineOfSight(walls, ax, az, bx, bz);
const grid = buildNavGrid(level.colliders, { inside: (x, z) => { const r = roomAt(level.rooms, x, z); return r !== null && r !== 'Stairwell'; } });
const surfaces = buildSurfaces(office, level.colliders, level.planters);

const player = new Player(camera, renderer.domElement, level.colliders);
player.ground = groundAt;
player.spawn(level.spawn.x, level.spawn.z, level.spawn.yaw);

const traps = new Traps(scene);
const snacks = new Snacks(scene, ratData);
const clues = new Clues(scene);
const ratMesh = buildRat();
// Bill grows as the hunt drags on: he starts a little small, eases up over
// about ten minutes, then stops at the cap.
const BILL_SIZE = { start: 0.8, max: 1.3, seconds: 600 };
function billScale(t) {
  const k = Math.min(1, t / BILL_SIZE.seconds);
  return BILL_SIZE.start + (BILL_SIZE.max - BILL_SIZE.start) * (1 - (1 - k) * (1 - k));
}
scene.add(ratMesh);
const dirtSpray = new DirtSpray(scene);
let sfx = null;
let ratLoop = null;

const where = (x, z) => roomAt(level.rooms, x, z) || 'somewhere';
let time = 0;

const ai = new RatAI({ grid, data: ratData, planters: level.planters, emit: onRatEvent });

// Easter egg: one storage-room box opens to reveal a squirt gun full of rat poison.
const eggSpec = office.furniture.find((f) => f.egg);
const eggBox = buildEggBox(eggSpec);
scene.add(eggBox);
// Easter egg: disco mode (button above the old console TV).
const discoButton = buildDiscoButton();
scene.add(discoButton);
const disco = new Disco(scene, scene.getObjectByName('discoball'), fills);
let stopDiscoMusic = null;
const eggGun = buildSquirtGun();
eggGun.position.set(0, 0.18, 0);
eggGun.rotation.set(0, 0.7, Math.PI / 2);
eggBox.add(eggGun);
const gun = new SquirtGun(scene, camera, night);
let eggState = 'closed'; // closed -> open -> taken

// ---- Edit Suite extras: the reel playing on the TV wall, and a gong you can hit ----
const tvSpec = office.furniture.find((f) => f.t === 'tvwall');
const reel = document.createElement('video');
reel.src = `${import.meta.env.BASE_URL}video/reel.mp4`;
Object.assign(reel, { loop: true, muted: true, playsInline: true, autoplay: true, crossOrigin: 'anonymous' });
reel.play().catch(() => {});
const reelTex = new THREE.VideoTexture(reel);
reelTex.colorSpace = THREE.SRGBColorSpace;
{
  const holder = new THREE.Group();
  holder.position.set(tvSpec.x, 0, tvSpec.z);
  holder.rotation.y = (-tvSpec.rot * Math.PI) / 180;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(tvSpec.w * 0.79, tvSpec.w * 0.79 * 9 / 16), new THREE.MeshBasicMaterial({ map: reelTex, toneMapped: false }));
  screen.position.set(0, 4.6, 0.2);
  holder.add(screen);
  scene.add(holder);
}

const GONG = { x: 34.3, z: 34.55, hookY: 8.6, r: 1.25 };
const gongPivot = new THREE.Group();
gongPivot.position.set(GONG.x, GONG.hookY, GONG.z);
scene.add(gongPivot);
{
  const string = new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 1 });
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), new THREE.MeshStandardMaterial({ color: '#888', metalness: 0.8, roughness: 0.3 }));
  hook.rotation.x = Math.PI / 2;
  hook.position.set(GONG.x, GONG.hookY, GONG.z + 0.12);
  scene.add(hook);
  // two cords from the hook down to the rim, like a real hanging gong
  for (const sx of [-1, 1]) {
    const dx = sx * GONG.r * 0.55;
    const dy = -(1.4 - GONG.r * 0.15);
    const len = Math.hypot(dx, dy);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, len, 5), string);
    cord.position.set(dx / 2, dy / 2, 0);
    cord.rotation.z = Math.atan2(dx, -dy);
    gongPivot.add(cord);
  }
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(GONG.r, GONG.r, 0.08, 48),
    [new THREE.MeshStandardMaterial({ color: '#8a6a2a', metalness: 0.8, roughness: 0.35 }), new THREE.MeshStandardMaterial({ map: tex.gong, metalness: 0.5, roughness: 0.35 }), new THREE.MeshStandardMaterial({ color: '#6a5020', metalness: 0.8, roughness: 0.4 })],
  );
  disc.rotation.x = -Math.PI / 2;
  disc.rotation.y = -Math.PI / 2;
  disc.position.set(0, -1.4 - GONG.r * 0.85, 0);
  gongPivot.add(disc);
}
const MALLET_AT = { x: 32.45, y: 7.6, z: 34.6 };
function buildMallet() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8), new THREE.MeshStandardMaterial({ color: '#c9a46a' }));
  shaft.position.y = -0.75;
  g.add(shaft);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), new THREE.MeshStandardMaterial({ color: '#b3241c', roughness: 0.9 }));
  head.scale.y = 1.2;
  head.position.y = -1.6;
  g.add(head);
  return g;
}
const hungMallet = buildMallet();
hungMallet.position.set(MALLET_AT.x, MALLET_AT.y, MALLET_AT.z);
{
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), new THREE.MeshStandardMaterial({ color: '#2b2118' }));
  cord.position.set(MALLET_AT.x, MALLET_AT.y + 0.25, MALLET_AT.z);
  scene.add(cord);
}
scene.add(hungMallet);
const heldMallet = buildMallet();
heldMallet.scale.setScalar(0.45);
heldMallet.position.set(-0.32, -0.05, -0.7);
heldMallet.rotation.set(0.5, 0, 0.3);
heldMallet.visible = false;
viewModelLook(heldMallet, night);
camera.add(heldMallet);
let haveMallet = false;
let gongSwing = 0;
let gongVel = 0;
let malletSwing = 0;

function facingPoint(x, z, maxDist) {
  // Wall things (gong, mallet) only respond when you look at them, not at the floor.
  const look = new THREE.Vector3();
  camera.getWorldDirection(look);
  if (look.y < -0.45) return false;
  const dx = x - camera.position.x;
  const dz = z - camera.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist > maxDist) return false;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  const flat = Math.hypot(fwd.x, fwd.z) || 1;
  if ((fwd.x * dx + fwd.z * dz) / (flat * (dist || 1)) <= 0.85) return false;
  // Not through a wall: stop just short of the thing (it hangs on one).
  const k = Math.max(0, (dist - 0.6) / (dist || 1));
  return los(camera.position.x, camera.position.z, camera.position.x + dx * k, camera.position.z + dz * k);
}

// The disco button is small and up on the wall: you have to look right at it.
function facingButton() {
  const p = new THREE.Vector3(DISCO_BUTTON.x, DISCO_BUTTON.y, DISCO_BUTTON.z);
  const to = p.sub(camera.position);
  const dist = to.length();
  if (dist > 4.5) return false;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  return fwd.dot(to.normalize()) > 0.97;
}

function toggleDisco() {
  const on = disco.toggle();
  discoButton.userData.cap.position.x = on ? 0.0 : 0.03;
  if (on) {
    stopDiscoMusic = sfx ? sfx.loopAt(scene, 'disco', disco.at.x, disco.at.y, disco.at.z, 0.9) : null;
    toast('DISCO MODE. The party is on the main floor, so Bill is lying low on the post side.', 5);
    caption('Disco beat pumping on the main floor', 4);
    // The music sends him scurrying for the quiet side of the building.
    if (ai.state !== 'caught') ai.scare(worldNow());
  } else {
    stopDiscoMusic?.();
    stopDiscoMusic = null;
    toast('Party over. Bill will start wandering the whole office again.', 3.5);
  }
}

function hitGong() {
  gongVel += 1.2;
  malletSwing = 1;
  sfx?.playAt(scene, 'gong', GONG.x, 5.2, GONG.z, 1.4);
  caption('GONNNNG…', 3);
  // Bill hates the gong: if he can hear it, he bolts.
  if (ai.state !== 'caught' && distTo(ai.pos.x, ai.pos.z) < 40) ai.scare(worldNow());
}
function worldNow() {
  return {
    player: { x: player.x, z: player.z, moving: player.moving, running: player.running, onStool: !!player.onStool },
    traps: traps.list,
    snacks: snacks.list,
    time,
    lit: billIsLit(),
    los,
    disco: disco.on,
  };
}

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
  $('inv-cage').textContent = traps.inventory.cage;
  const bait = traps.currentBait();
  $('inv-bait').textContent = BAIT_NAMES[bait];
  $('inv-bait-n').textContent = bait === 'none' ? '' : traps.bait[bait];
  for (const el of document.querySelectorAll('.slot[data-slot]')) el.classList.toggle('active', el.dataset.slot === traps.type);
  $('inv-gun').textContent = gun.ammo === Infinity ? '∞' : gun.ammo;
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

let liveCatch = false; // caught alive in the Havahart (he sits up, not dead)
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
      const missLine = { snap: 'SNAP! Missed him.', glue: 'Bill tore free of the glue trap.', cage: 'CLANG! The Havahart door dropped a second too late.' }[t.type];
      toast(`${missLine}${t.type === 'cage' ? ' He won\'t fall for a cage easily now.' : lesson}`, 5);
      break;
    }
    case 'caught':
      liveCatch = e.trap.type === 'cage';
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

// Close to the storage box and looking roughly at it?
function facingEggBox() {
  const dx = eggSpec.x - camera.position.x;
  const dz = eggSpec.z - camera.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 4.5) return false;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  const flat = Math.hypot(fwd.x, fwd.z) || 1;
  const facing = (fwd.x * dx + fwd.z * dz) / (flat * (dist || 1));
  return facing > 0.8 && fwd.y < 0.2;
}

function computeTarget() {
  camera.updateMatrixWorld();
  if (facingButton()) {
    return disco.on ? { kind: 'disco', prompt: `${KEY.use}: end the party` } : { kind: 'disco', prompt: `${KEY.use}: press the little red button` };
  }
  if (facingPoint(GONG.x, GONG.z, 6)) {
    if (haveMallet) return { kind: 'gong', prompt: `${KEY.use}: hit the gong` };
  }
  if (!haveMallet && facingPoint(MALLET_AT.x, MALLET_AT.z, 5)) return { kind: 'mallet', prompt: `${KEY.use}: grab the gong mallet` };
  if (!haveMallet && facingPoint(GONG.x, GONG.z, 6)) return { kind: 'none', prompt: 'A Zildjian gong. The mallet hangs on the wall to its left.' };
  if (eggState !== 'taken' && facingEggBox()) {
    return eggState === 'closed'
      ? { kind: 'eggbox', prompt: `${KEY.use}: open the box` }
      : { kind: 'egggun', prompt: `${KEY.use}: take the kid's squirt gun (it smells like rat poison…)` };
  }
  const snackHit = aimAt(camera, snacks.meshes, 6);
  if (snackHit) {
    const s = snackHit.object.userData.snack;
    return { kind: 'snack', snack: s, prompt: `${KEY.use}: grab the snack (Bill's favourite bait)` };
  }
  const trapHit = aimAt(camera, traps.meshes, 6);
  if (trapHit) {
    const t = trapHit.object.userData.trap;
    return { kind: 'trap', trap: t, prompt: `${KEY.use}: pick up the ${TRAP_NAMES[t.type].toLowerCase()}${t.sprung ? ' (sprung)' : ''}` };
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
      if (hit.kind === 'planter') why = 'Bill never digs in this one';
    }
    if (traps.inventory[traps.type] <= 0) {
      return { kind: 'none', spot, ok: false, prompt: `No ${TRAP_NAMES[traps.type].toLowerCase()}s left. Pick one up or switch traps.` };
    }
    const bait = traps.currentBait();
    return {
      kind: ok ? 'place' : 'none',
      spot,
      ok,
      prompt: ok ? `${KEY.use}: set a ${TRAP_NAMES[traps.type].toLowerCase()}${bait === 'none' ? ' (no bait)' : ` with ${BAIT_NAMES[bait].toLowerCase()}`}` : why,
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
  if (t.kind === 'mallet') {
    const swapped = putDown(true);
    haveMallet = true;
    hungMallet.visible = false;
    heldMallet.visible = true;
    toast(`${swapped ? 'Squirt gun back in its box. ' : ''}Got the gong mallet. Go on, hit it. (${KEY.drop} to put it back)`, 3.5);
  } else if (t.kind === 'gong') {
    hitGong();
  } else if (t.kind === 'disco') {
    toggleDisco();
  } else if (t.kind === 'eggbox') {
    eggState = 'open';
    eggBox.userData.opening = true;
    toast("There's a kid's squirt gun in here. The tank is full of something green…", 4);
  } else if (t.kind === 'egggun') {
    const swapped = putDown(true);
    eggState = 'taken';
    eggGun.visible = false;
    gun.equip();
    document.body.classList.add('has-gun');
    toast(`${swapped ? 'Mallet back on its hook. ' : ''}Squirt gun loaded with liquid rat poison! ${KEY.squirt} to squirt; ${KEY.use} still grabs things. Three hits and Bill is done. (${KEY.drop} to put it back)`, 6);
  } else if (t.kind === 'snack') {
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

// Put whatever you're holding back where it lives: the mallet on its hook,
// the squirt gun in its box. Returns true if something was put down.
function putDown(quiet = false) {
  if (haveMallet) {
    haveMallet = false;
    heldMallet.visible = false;
    hungMallet.visible = true;
    if (!quiet) toast('You hang the mallet back by the gong.', 2.5);
    return true;
  }
  if (gun.held) {
    gun.held = false;
    gun.view.visible = false;
    document.body.classList.remove('has-gun');
    eggState = 'open';
    eggGun.visible = true;
    if (!quiet) toast('You put the squirt gun back in its box.', 2.5);
    return true;
  }
  return false;
}

function squirt() {
  if (!playing || over || !gun.held) return;
  if (gun.ammo <= 0) {
    if (!triggerHeld || toastTimer <= 0) toast('The squirt gun is empty.', 2);
    return;
  }
  if (gun.fire()) sfx?.playAt(scene, 'crinkle', camera.position.x, camera.position.y - 0.4, camera.position.z, 0.25);
  updateInventory();
}

function action(act) {
  if (act === 'use') use();
  else if (act === 'squirt') squirt();
  else if (act === 'drop') putDown();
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
  else if (e.code === 'Digit3') traps.cycleType('cage');
  else if (e.code === 'KeyQ') traps.cycleBait();
  else if (e.code === 'KeyE') use();
  else if (e.code === 'KeyF') toggleLight();
  else if (e.code === 'KeyR') squirt();
  else if (e.code === 'KeyG') putDown();
  else if (e.code === 'Space') {
    e.preventDefault();
    climb();
  }
  updateInventory();
});
// Mouse: with the squirt gun in hand, left-click (hold to keep spraying)
// squirts; E still picks things up. Otherwise left-click uses/places.
let triggerHeld = false;
renderer.domElement.addEventListener('mousedown', (e) => {
  if (!player.controls.isLocked) return;
  if (e.button === 0 && gun.held) {
    triggerHeld = true;
    squirt();
  } else if (e.button === 0) use();
  else if (e.button === 2) squirt();
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) triggerHeld = false;
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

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
  reel.play().catch(() => {});
  if (!started) {
    started = true;
    toast("It's after hours. Head up the stairs: Bill is in there somewhere. Listen, and check the planters.", 6);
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
  lastKill = { seconds: time, traps: traps.placed, method: trap.poison ? 'squirt' : 'trap' };
  showBoard($('lb-list'));
  if (trap.poison) {
    over = true;
    $('end-days').textContent = START_DAY + Math.floor(time / SECONDS_PER_DAY);
    $('end-time').textContent = fmt(time);
    $('end-traps').textContent = traps.placed;
    $('end-misses').textContent = traps.misses;
    $('end-line').textContent = `Bill is dead. Hosed down with rat poison from a kid's squirt gun in the ${where(trap.x, trap.z)}. You found the easter egg!`;
    $('end-best').textContent = '';
    setTimeout(() => {
      if (document.pointerLockElement) document.exitPointerLock();
      hud.hidden = true;
      touchLayer.hidden = true;
      menu.classList.add('hidden');
      $('end').hidden = false;
    }, 1800);
    return;
  }
  over = true;
  const days = START_DAY + Math.floor(time / SECONDS_PER_DAY);
  $('end-days').textContent = days;
  $('end-time').textContent = fmt(time);
  $('end-traps').textContent = traps.placed;
  $('end-misses').textContent = traps.misses;
  const spot = trap.y > 7 ? 'on top of the kitchen cabinets, right where he lived' : `in the ${where(trap.x, trap.z)}`;
  $('end-line').textContent = trap.type === 'cage'
    ? `Caught alive! Bill is sulking in a Havahart trap ${spot}. You drive him far, far away from Vagrants. The snacks are safe.`
    : `Bill is dead. ${TRAP_NAMES[trap.type]}, ${spot}. The snacks are safe.`;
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

// ---- leaderboard ----------------------------------------------------------
let lastKill = null;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
async function showBoard(list, highlight = null) {
  try {
    const rows = await topScores(10);
    list.innerHTML = rows.length
      ? rows.map((r) => `<li class="${highlight && r.name === highlight.name && Math.abs(r.seconds - highlight.seconds) < 0.2 ? 'me' : ''}">${esc(r.name)}${r.method === 'squirt' ? ' 🎯' : ''}<span>${fmt(r.seconds)}</span></li>`).join('')
      : '<li class="muted">No kills yet. Be the first.</li>';
  } catch {
    list.innerHTML = '<li class="muted">Leaderboard is offline right now.</li>';
  }
}
showBoard($('menu-list'));
try { $('lb-name').value = localStorage.getItem('killbill.name') || ''; } catch {}
$('lb-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!lastKill) return;
  const name = $('lb-name').value;
  $('lb-submit').disabled = true;
  $('lb-status').textContent = 'Saving…';
  try {
    await submitScore({ name, ...lastKill });
    try { localStorage.setItem('killbill.name', name.trim()); } catch {}
    $('lb-status').textContent = 'Saved! Here are the fastest kills:';
    $('lb-form').hidden = true;
    await showBoard($('lb-list'), { name: name.trim().replace(/\s+/g, ' ').slice(0, 20), seconds: Math.round(lastKill.seconds * 10) / 10 });
  } catch (err) {
    $('lb-status').textContent = err.message;
    $('lb-submit').disabled = false;
  }
});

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
  fx.resize(innerWidth, innerHeight);
});

// ---- frame loop -----------------------------------------------------------

const fx = setupFx(renderer, scene, camera, { night, flashlight, fills });
// Graphics quality: ?fx=on / ?fx=off override; otherwise the saved choice;
// otherwise High on computers and Low on phones/tablets.
let savedGfx = null;
try { savedGfx = localStorage.getItem('killbill.gfx'); } catch {}
const gfxHigh = params.get('fx') === 'on' ? true : params.get('fx') === 'off' ? false : savedGfx ? savedGfx === 'high' : !touch;
fx.setQuality(gfxHigh);
const gfxBtn = $('gfx');
const showGfx = () => (gfxBtn.textContent = `Graphics: ${fx.high ? 'High' : 'Low'}`);
showGfx();
gfxBtn.addEventListener('click', () => {
  fx.setQuality(!fx.high);
  try { localStorage.setItem('killbill.gfx', fx.high ? 'high' : 'low'); } catch {}
  showGfx();
});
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
      disco: disco.on,
    });
    snacks.update(dt);
    clues.update(time);
  }

  if (triggerHeld && gun.held && active) squirt();
  if (!gun.held) triggerHeld = false;

  // Gong swing + mallet swing
  gongVel += (-gongSwing * 9 - gongVel * 0.9) * dt;
  gongSwing += gongVel * dt;
  gongPivot.rotation.x = gongSwing * 0.25;
  malletSwing = Math.max(0, malletSwing - dt * 4);
  heldMallet.rotation.x = 0.5 - Math.sin(malletSwing * Math.PI) * 1.2;
  document.body.classList.toggle('has-tool', haveMallet || gun.held);

  // Easter egg: box flaps, poison droplets, hits on Bill
  animateEggBox(eggBox, dt);
  disco.update(dt);
  if (gun.held) {
    const target = ai.visible && ai.state !== 'caught' ? new THREE.Vector3(ai.pos.x, ai.pos.y + 0.28 * billScale(time), ai.pos.z) : null;
    if (gun.update(dt, target) && active) {
      gun.hits++;
      sfx?.playAt(scene, 'squeak', ai.pos.x, ai.pos.y + 0.3, ai.pos.z, 1);
      if (gun.hits >= HITS_TO_KILL) {
        ai.state = 'caught';
        ai.path = [];
        gameOver({ poison: true, x: ai.pos.x, y: ai.pos.y, z: ai.pos.z });
      } else {
        ai.slow = (ai.slow ?? 1) * 0.7; // the poison is slowing him down
        toast(`Direct hit! Bill is soaked in poison (${gun.hits}/${HITS_TO_KILL}). He's slowing down. After him!`, 3);
        ai.scare(worldNow());
      }
    }
  }

  // Bill's body
  ratMesh.visible = ai.visible;
  ratMesh.position.set(ai.pos.x, ai.pos.y, ai.pos.z);
  const size = billScale(time);
  ratMesh.scale.setScalar(liveCatch ? Math.min(size, 0.85) : size); // he still has to fit in the Havahart
  ratMesh.rotation.y = -ai.heading;
  const climbing = Math.abs(ai.pos.y - lastRatY) > dt * 0.5;
  lastRatY = ai.pos.y;
  const pose =
    ai.state === 'caught' ? (liveCatch ? 'idle' : 'caught') : ai.state === 'act' ? ai.goal.kind : ai.state === 'hide' ? 'idle' : climbing ? 'climb' : 'move';
  animateRat(ratMesh, dt, pose, ai.speedNow, lit);
  // Dirt flying out of the planter while he digs (only worth drawing nearby).
  if (pose === 'dig' && ratMesh.visible && ratMesh.userData.kicking && active && distTo(ai.pos.x, ai.pos.z) < 60) {
    dirtSpray.kick(dt, ai.pos, ai.heading, ai.goal.planter);
  }
  dirtSpray.update(dt, time);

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
      if (!player.onStool && nearStool()) prompt = prompt ? `${prompt}  ·  ${KEY.stool}: climb the stool` : `${KEY.stool}: climb the stool`;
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
  // Trial lighting pass: on in the Edit Suite (or everywhere with ?fx=on, never with ?fx=off).
  fx.render(overhead);
});

// Exposed for automated checks (Playwright).
window.__toggleDisco = toggleDisco; // test hook
window.__game = {
  player, level, scene, ai, traps, snacks, clues, grid, camera, gun, eggBox,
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
