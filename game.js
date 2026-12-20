// The Curling House v1.0.0 — 3D curling stone puzzle (Three.js 0.160.0).
// Frozen loch at dawn: granite stones, red/yellow handles, tartan and
// slate. The sim is pure in physics.js; this file renders it, animates
// precomputed trajectories and owns input, audio and screens. M4 binds
// the depth systems: sweeping re-simulates the running stone from the
// tap moment (the past trajectory is unchanged), frost patches are
// painted on the sheet, and stone weight is chosen before each stone.
// M5 is the PEAK presentation pass: authored ice/snow/sky detail,
// lantern glow, hut smoke, bunting, clack rings, a fading stone trail,
// counting-stone rings and a docked result card that leaves the house
// in view. No sim or balance change.
import * as THREE from 'three';
import * as P from './physics.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SAVE_KEY = 'curling-house-save-v1';
const SET_KEY = 'curling-house-settings-v1';

let save = { unlocked: 1, ranks: {}, best: {} };
try { save = { ...save, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { /* fresh */ }
if (params.get('unlock') === '1') save.unlocked = P.LEVELS.length;
let settings = { shake: 60, flash: false, sound: true, volume: 70 };
try { settings = { ...settings, ...JSON.parse(localStorage.getItem(SET_KEY) || '{}') }; } catch { /* fresh */ }
const persistSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };
const persistSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch { /* private mode */ } };

// Deterministic visual scatter (trees, snow) — never gameplay.
function lcg(seed) { return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }

// ---------- Renderer / scene ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true });
} catch {
  $('fatal').classList.remove('hidden');
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdcc0ac, 70, 200);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);

const hemi = new THREE.HemisphereLight(0xbfd4e8, 0x8a7a68, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc98f, 2.5);
sun.position.set(-26, 15, 46);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -12;
sun.shadow.camera.far = 130;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.target.position.set(0, 0, 13);
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x9fc0e0, 0.55);
rim.position.set(18, 10, -14);
scene.add(rim);

// Sky dome, repainted per rink: dawn peach, pine-hollow cold, floodlit night.
function makeSkyTexture(stops, glow, stars) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  for (const [at, col] of stops) grad.addColorStop(at, col);
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 512);
  if (glow) {
    const sunGlow = g.createRadialGradient(300, 400, 8, 300, 400, 190);
    sunGlow.addColorStop(0, glow[0]);
    sunGlow.addColorStop(0.25, glow[1]);
    sunGlow.addColorStop(1, glow[2]);
    g.fillStyle = sunGlow; g.fillRect(0, 0, 1024, 512);
  }
  // Dawn cloud bands: long soft ellipses catching the light.
  const crnd = lcg(913);
  for (let i = 0; i < 26; i++) {
    const cy = 120 + crnd() * 300, cx = crnd() * 1024, cw = 90 + crnd() * 260;
    const cg = g.createRadialGradient(cx, cy, 4, cx, cy, cw);
    const warm = cy > 300;
    cg.addColorStop(0, warm ? 'rgba(255,214,170,0.20)' : 'rgba(226,234,242,0.13)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(cx, cy); g.scale(1, 0.16); g.translate(-cx, -cy);
    g.fillStyle = cg; g.beginPath(); g.arc(cx, cy, cw, 0, Math.PI * 2); g.fill(); g.restore();
  }
  if (glow) { // low sun disc inside the glow
    g.fillStyle = 'rgba(255,246,220,0.95)';
    g.beginPath(); g.arc(300, 400, 17, 0, Math.PI * 2); g.fill();
  }
  const rnd = lcg(77);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 220; i++) {
    const y = rnd() * 260;
    g.globalAlpha = stars * (0.25 + rnd() * 0.6 * (1 - y / 280));
    g.fillRect(rnd() * 1024, y, 1.6, 1.6);
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const skyMesh = new THREE.Mesh(
  new THREE.SphereGeometry(190, 32, 18),
  new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }),
);
skyMesh.rotation.y = 0.85;
scene.add(skyMesh);

// ---------- Ice sheet (painted canvas texture) ----------
const ICE = { xHalf: 3.76, zMin: -3, zMax: 29, px: 68 };
function paintIce() {
  const w = Math.round(ICE.xHalf * 2 * ICE.px);
  const h = Math.round((ICE.zMax - ICE.zMin) * ICE.px);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const X = (x) => (x + ICE.xHalf) * ICE.px;
  const Z = (z) => (z - ICE.zMin) * ICE.px;
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#c9dde9'); grad.addColorStop(0.55, '#bcd4e4'); grad.addColorStop(1, '#d3e4ec');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const rnd = lcg(1234);
  // Pebbled ice speckle + skate streaks along the sheet.
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(150,180,198,0.16)';
    g.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.10})`;
    g.lineWidth = 1 + rnd() * 2;
    const x = rnd() * w, z = rnd() * h, len = 60 + rnd() * 260;
    g.beginPath(); g.moveTo(x, z); g.lineTo(x + (rnd() - 0.5) * 14, z + len); g.stroke();
  }
  // Deep-water patches under the ice + hairline cracks + broom arcs.
  for (let i = 0; i < 46; i++) {
    const x = rnd() * w, z = rnd() * h, r = 30 + rnd() * 130;
    const pg = g.createRadialGradient(x, z, 4, x, z, r);
    pg.addColorStop(0, rnd() < 0.5 ? 'rgba(96,138,172,0.20)' : 'rgba(226,240,246,0.20)');
    pg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = pg; g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(240,248,252,0.5)';
  for (let i = 0; i < 34; i++) {
    let x = rnd() * w, z = rnd() * h;
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(x, z);
    for (let j = 0; j < 5; j++) { x += (rnd() - 0.5) * 46; z += (rnd() - 0.5) * 46; g.lineTo(x, z); }
    g.stroke();
  }
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.07})`;
    g.lineWidth = 5 + rnd() * 7;
    g.beginPath();
    g.arc(rnd() * w, rnd() * h, 26 + rnd() * 70, rnd() * Math.PI, rnd() * Math.PI + 1.2);
    g.stroke();
  }
  // Sheet edges + centre line.
  g.fillStyle = 'rgba(70,100,120,0.55)';
  g.fillRect(X(-P.SHEET_HALF) - 2, 0, 4, h);
  g.fillRect(X(P.SHEET_HALF) - 2, 0, 4, h);
  g.fillStyle = 'rgba(90,120,140,0.35)';
  g.fillRect(X(0) - 1.5, 0, 3, h);
  // House rings: blue 12ft, white 8ft, red 4ft, button.
  const ring = (r, fill) => {
    g.fillStyle = fill;
    g.beginPath(); g.arc(X(0), Z(P.TEE), r * ICE.px, 0, Math.PI * 2); g.fill();
  };
  ring(P.HOUSE_R, '#2e5f9e');
  ring(1.22, '#eef3f4');
  ring(0.61, '#b23a36');
  ring(0.15, '#eef3f4');
  // Paint wear: speckle back over the rings so they sit IN the ice.
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * P.HOUSE_R;
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(120,150,170,0.14)';
    g.fillRect(X(Math.cos(a) * rr), Z(P.TEE + Math.sin(a) * rr), 2, 2);
  }
  g.strokeStyle = 'rgba(40,60,80,0.35)'; g.lineWidth = 2;
  g.beginPath(); g.arc(X(0), Z(P.TEE), P.HOUSE_R * ICE.px, 0, Math.PI * 2); g.stroke();
  // Tee line, hog line, back line.
  g.fillStyle = 'rgba(60,90,115,0.8)';
  g.fillRect(X(-P.SHEET_HALF), Z(P.TEE) - 2, P.SHEET_HALF * 2 * ICE.px, 4);
  g.fillStyle = '#b23a36';
  g.fillRect(X(-P.SHEET_HALF), Z(P.HOG_Z) - 3, P.SHEET_HALF * 2 * ICE.px, 6);
  g.fillRect(X(-P.SHEET_HALF), Z(P.BACK_Z) - 3, P.SHEET_HALF * 2 * ICE.px, 6);
  // Hack marks.
  g.fillStyle = '#3c4c58';
  g.fillRect(X(-0.22), Z(0) - 4, 0.16 * ICE.px, 8);
  g.fillRect(X(0.06), Z(0) - 4, 0.16 * ICE.px, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
{
  const ice = new THREE.Mesh(
    new THREE.PlaneGeometry(ICE.xHalf * 2, ICE.zMax - ICE.zMin),
    new THREE.MeshStandardMaterial({ map: paintIce(), roughness: 0.3, metalness: 0.04 }),
  );
  ice.rotation.x = -Math.PI / 2;
  ice.position.z = (ICE.zMin + ICE.zMax) / 2;
  ice.receiveShadow = true;
  scene.add(ice);
  // Frozen loch around the sheet: wind-packed snow with sparkle.
  const snowC = document.createElement('canvas'); snowC.width = snowC.height = 512;
  const sg = snowC.getContext('2d');
  sg.fillStyle = '#e9eff2'; sg.fillRect(0, 0, 512, 512);
  const srnd = lcg(4711);
  for (let i = 0; i < 90; i++) {
    const x = srnd() * 512, y = srnd() * 512, r = 24 + srnd() * 90;
    const pg = sg.createRadialGradient(x, y, 3, x, y, r);
    pg.addColorStop(0, srnd() < 0.5 ? 'rgba(196,212,224,0.28)' : 'rgba(255,255,255,0.32)');
    pg.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = pg; sg.beginPath(); sg.arc(x, y, r, 0, Math.PI * 2); sg.fill();
  }
  for (let i = 0; i < 2600; i++) {
    sg.fillStyle = srnd() < 0.6 ? 'rgba(255,255,255,0.75)' : 'rgba(168,188,204,0.5)';
    sg.fillRect(srnd() * 512, srnd() * 512, 1.6, 1.6);
  }
  const snowTex = new THREE.CanvasTexture(snowC);
  snowTex.colorSpace = THREE.SRGBColorSpace;
  snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping;
  snowTex.repeat.set(16, 16);
  const loch = new THREE.Mesh(
    new THREE.CircleGeometry(150, 48),
    new THREE.MeshStandardMaterial({ map: snowTex, roughness: 0.82 }),
  );
  loch.rotation.x = -Math.PI / 2;
  loch.position.set(0, -0.06, 18);
  loch.receiveShadow = true;
  scene.add(loch);
}

// Wood texture for boards + hut.
function woodTexture(base, dark) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  const rnd = lcg(55);
  for (let y = 0; y < 256; y += 32) {
    g.fillStyle = dark; g.fillRect(0, y, 256, 3);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(40,26,16,${0.08 + rnd() * 0.16})`;
      g.lineWidth = 1;
      const yy = y + 4 + rnd() * 26;
      g.beginPath(); g.moveTo(0, yy);
      g.bezierCurveTo(80, yy + (rnd() - 0.5) * 5, 170, yy + (rnd() - 0.5) * 5, 256, yy);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
const boardMat = new THREE.MeshStandardMaterial({ map: woodTexture('#6e5138', '#4c3624'), roughness: 0.9 });
boardMat.map.repeat.set(10, 1);
const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f5f6, roughness: 0.95 });
{
  // Side boards + snow banks.
  for (const side of [-1, 1]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 29), boardMat);
    board.position.set(side * 2.95, 0.21, 12.5);
    board.castShadow = board.receiveShadow = true;
    scene.add(board);
    const rnd = lcg(side > 0 ? 9 : 10);
    for (let i = 0; i < 26; i++) {
      const bank = new THREE.Mesh(new THREE.SphereGeometry(0.55 + rnd() * 0.75, 10, 8), snowMat);
      bank.scale.y = 0.42;
      bank.position.set(side * (3.45 + rnd() * 0.5), 0.02, -2 + i * 1.18 + rnd() * 0.5);
      bank.receiveShadow = true;
      scene.add(bank);
    }
  }
  // Pale top rail, posts, and club bunting strung along both boards.
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.85 });
  const flagMats = [0x8f2723, 0x274434, 0xe8b64c, 0x2e5f9e].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide }));
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 29), railMat);
    rail.position.set(side * 2.95, 0.46, 12.5);
    rail.castShadow = true;
    scene.add(rail);
    for (let i = 0; i < 10; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), railMat);
      post.position.set(side * 3.12, 0.47, -1 + i * 3.1);
      scene.add(post);
    }
    const frnd = lcg(side > 0 ? 31 : 32);
    const flagShape = new THREE.Shape();
    flagShape.moveTo(-0.13, 0); flagShape.lineTo(0.13, 0); flagShape.lineTo(0, -0.3);
    flagShape.closePath();
    const flagGeo = new THREE.ShapeGeometry(flagShape);
    for (let i = 0; i < 46; i++) {
      const z = -0.6 + i * 0.62;
      const sag = Math.sin((i % 5) / 5 * Math.PI) * 0.12;
      const flag = new THREE.Mesh(flagGeo, flagMats[i % 4]);
      flag.position.set(side * 3.12, 0.92 - sag, z);
      flag.rotation.y = Math.PI / 2 + (frnd() - 0.5) * 0.35;
      flag.rotation.z = (frnd() - 0.5) * 0.18;
      scene.add(flag);
    }
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.42, 0.18), boardMat);
  back.position.set(0, 0.21, 25.6);
  back.castShadow = back.receiveShadow = true;
  scene.add(back);
}

// Soft radial glow sprite (lanterns, floodlights, windows).
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.38)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
function glowSprite(color, scale, opacity) {
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  spr.scale.setScalar(scale);
  return spr;
}

// Pine forest, mountains, warming hut, lanterns.
let lanternLight = null;
const pineHollow = new THREE.Group(); // denser, closer pines (rinks 2-3)
const floodlights = new THREE.Group(); // night rink only
const floodSpots = [];
{
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 1 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x24483a, roughness: 0.95, flatShading: true });
  const pineMat2 = new THREE.MeshStandardMaterial({ color: 0x2e5a44, roughness: 0.95, flatShading: true });
  const rnd = lcg(2026);
  const tree = (x, z, s) => {
    const grp = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.13 * s, 0.9 * s, 7), trunkMat);
    trunk.position.y = 0.45 * s;
    grp.add(trunk);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry((1.05 - i * 0.27) * s, 1.5 * s, 9),
        i % 2 ? pineMat2 : pineMat,
      );
      cone.position.y = (1.15 + i * 0.78) * s;
      cone.castShadow = true;
      grp.add(cone);
      if (i > 0) { // snow dusting on the upper tiers only, tucked in
        const cap = new THREE.Mesh(new THREE.ConeGeometry((0.42 - i * 0.11) * s, 0.42 * s, 9), snowMat);
        cap.position.y = (1.66 + i * 0.78) * s;
        grp.add(cap);
      }
    }
    grp.position.set(x, 0, z);
    grp.rotation.y = rnd() * Math.PI;
    scene.add(grp);
  };
  for (let i = 0; i < 64; i++) {
    const side = i % 2 ? 1 : -1;
    tree(side * (9.5 + rnd() * 17), -8 + rnd() * 52, 1.0 + rnd() * 1.3);
  }
  for (let i = 0; i < 16; i++) tree(-22 + rnd() * 44, 38 + rnd() * 16, 1.3 + rnd() * 1.4);
  // Pine Hollow: a second, closer wall of pines crowds the sheet.
  const hollowTree = (x, z, s) => {
    const before = scene.children.length;
    tree(x, z, s);
    const grp = scene.children[scene.children.length - 1];
    if (scene.children.length > before) { scene.remove(grp); pineHollow.add(grp); }
  };
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? 1 : -1;
    hollowTree(side * (6.2 + rnd() * 3.2), -6 + rnd() * 44, 1.15 + rnd() * 1.25);
  }
  pineHollow.visible = false;
  scene.add(pineHollow);

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7b8b9c, roughness: 1, flatShading: true });
  const peaks = [[-46, 105, 34, 30], [-10, 122, 48, 38], [30, 112, 38, 31], [64, 96, 30, 23], [-72, 88, 28, 20]];
  for (const [x, z, r, h] of peaks) {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 11), rockMat);
    peak.position.set(x, h / 2 - 1, z);
    peak.rotation.y = rnd() * Math.PI;
    scene.add(peak);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.38, h * 0.38, 11), snowMat);
    cap.position.set(x, h - h * 0.19 - 1, z);
    cap.rotation.y = peak.rotation.y;
    scene.add(cap);
    const shoulder = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.55, 9),
      new THREE.MeshStandardMaterial({ color: 0x67798c, roughness: 1, flatShading: true }));
    shoulder.position.set(x + r * 0.55, h * 0.27 - 1, z - 4);
    shoulder.rotation.y = rnd() * Math.PI;
    scene.add(shoulder);
  }

  // Warming hut with lit windows, right of the house.
  const hut = new THREE.Group();
  const hutMat = new THREE.MeshStandardMaterial({ map: woodTexture('#5d4630', '#3e2d1e'), roughness: 0.95 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.5, 3.4), hutMat);
  walls.position.y = 1.25;
  walls.castShadow = walls.receiveShadow = true;
  hut.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.7, 4),
    new THREE.MeshStandardMaterial({ color: 0x3d4a54, roughness: 0.9, flatShading: true }));
  roof.position.y = 3.35; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.78);
  roof.castShadow = true;
  hut.add(roof);
  const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(3.35, 1.55, 4), snowMat);
  roofSnow.position.y = 3.48; roofSnow.rotation.y = Math.PI / 4; roofSnow.scale.set(1, 1, 0.78);
  hut.add(roofSnow);
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffc36b, emissive: 0xffa63e, emissiveIntensity: 1.6, roughness: 0.4,
  });
  for (const wx of [-1.35, 0, 1.35]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.85), winMat);
    win.position.set(wx, 1.45, -1.72);
    win.rotation.y = Math.PI;
    hut.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.99, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x2e2018, roughness: 1 }));
    frame.position.set(wx, 1.45, -1.70);
    hut.add(frame);
    win.position.z = -1.74;
  }
  const muntinMat = new THREE.MeshStandardMaterial({ color: 0x2e2018, roughness: 1 });
  for (const wx of [-1.35, 0, 1.35]) {
    const mv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 0.03), muntinMat);
    mv.position.set(wx, 1.45, -1.76); hut.add(mv);
    const mh = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.03), muntinMat);
    mh.position.set(wx, 1.45, -1.76); hut.add(mh);
    const sillSnow = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.16), snowMat);
    sillSnow.position.set(wx, 0.96, -1.74); hut.add(sillSnow);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.7, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x274434, roughness: 0.85 }));
  door.position.set(2.32, 0.92, -0.6); door.rotation.y = Math.PI / 2; hut.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xb98a2e, metalness: 0.6, roughness: 0.35 }));
  knob.position.set(2.38, 0.92, -0.28); hut.add(knob);
  // Woodpile + barrels against the wall; icicles under the eaves.
  const logMat = new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 1 });
  const logEnd = new THREE.MeshStandardMaterial({ color: 0xc9a877, roughness: 1 });
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 9),
        [logMat, logEnd, logEnd]);
      log.rotation.z = Math.PI / 2;
      log.position.set(-2.85, 0.13 + row * 0.21, -0.9 + i * 0.24 + row * 0.1);
      log.castShadow = true;
      hut.add(log);
    }
  }
  for (const bx of [-1.9, -1.35]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.66, 12), logMat);
    barrel.position.set(bx, 0.33, -2.05); barrel.castShadow = true; hut.add(barrel);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.018, 6, 20), muntinMat);
    hoop.rotation.x = Math.PI / 2; hoop.position.set(bx, 0.5, -2.05); hut.add(hoop);
    const barrelSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 12), snowMat);
    barrelSnow.position.set(bx, 0.69, -2.05); hut.add(barrelSnow);
  }
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xcfe4f2, roughness: 0.25, transparent: true, opacity: 0.85 });
  const irnd = lcg(64);
  for (let i = 0; i < 14; i++) {
    const len = 0.18 + irnd() * 0.3;
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.03, len, 6), iceMat);
    ic.rotation.x = Math.PI;
    ic.position.set(-2.1 + i * 0.32, 2.42 - len / 2, -1.78);
    hut.add(ic);
  }
  const hutGlow = glowSprite(0xffb45e, 3.4, 0.32);
  hutGlow.position.set(0, 1.5, -2.1);
  hut.add(hutGlow);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x6b5a52, roughness: 1 }));
  chimney.position.set(1.5, 3.9, 0.5);
  hut.add(chimney);
  hut.position.set(8.6, 0, 23.5);
  window.__chimney = new THREE.Vector3(1.5, 4.5, 0.5)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.5).add(hut.position);
  hut.rotation.y = -0.5;
  scene.add(hut);

  // Lanterns along the boards.
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2c3438, roughness: 0.7, metalness: 0.4 });
  const globeMat = new THREE.MeshStandardMaterial({
    color: 0xffd9a0, emissive: 0xffb45e, emissiveIntensity: 2.0, roughness: 0.3,
  });
  window.__lanterns = [];
  for (const [x, z] of [[-4.2, 3], [4.2, 9], [-4.2, 15], [4.2, 21], [-4.2, 25]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.3, 8), postMat);
    post.position.set(x, 1.15, z);
    post.castShadow = true;
    scene.add(post);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), globeMat);
    globe.position.set(x, 2.45, z);
    scene.add(globe);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 8), postMat);
    cap.position.set(x, 2.68, z);
    scene.add(cap);
    const glow = glowSprite(0xffb45e, 1.5, 0.5);
    glow.position.set(x, 2.45, z);
    scene.add(glow);
    window.__lanterns.push(globe);
  }
  lanternLight = new THREE.PointLight(0xffb45e, 14, 16, 1.8);
  lanternLight.position.set(4.2, 2.5, 21);
  scene.add(lanternLight);

  // Floodlight masts for the night rink: twin heads, cold pools of light.
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x232b30, roughness: 0.6, metalness: 0.5 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff, emissive: 0xdceaff, emissiveIntensity: 2.6, roughness: 0.3,
  });
  for (const [x, z, tx, tz] of [[-6.4, 6, 0, 10], [6.4, 17, 0, 19.5], [-6.4, 26, 0, 20.5]]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6.4, 8), mastMat);
    mast.position.set(x, 3.2, z);
    mast.castShadow = true;
    floodlights.add(mast);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.12), mastMat);
    bar.position.set(x, 6.45, z);
    bar.rotation.y = Math.atan2(tx - x, tz - z);
    floodlights.add(bar);
    for (const off of [-0.38, 0, 0.38]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.14), headMat);
      head.position.set(x + Math.cos(bar.rotation.y) * off, 6.32, z - Math.sin(bar.rotation.y) * off);
      head.rotation.y = bar.rotation.y;
      head.rotation.x = 0.5;
      floodlights.add(head);
    }
    const fglow = glowSprite(0xdceaff, 3.2, 0.55);
    fglow.position.set(x, 6.35, z);
    floodlights.add(fglow);
    const coneLen = Math.hypot(tx - x, 6.4, tz - z);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(4.6, coneLen, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xcfe0f4, transparent: true, opacity: 0.028,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
    cone.position.set((x + tx) / 2, 3.2, (z + tz) / 2);
    cone.lookAt(tx, 0, tz);
    cone.rotateX(-Math.PI / 2);
    floodlights.add(cone);
    const spot = new THREE.SpotLight(0xe8f1ff, 260, 42, 0.62, 0.55, 1.6);
    spot.position.set(x, 6.4, z);
    spot.target.position.set(tx, 0, tz);
    floodlights.add(spot, spot.target);
    floodSpots.push(spot);
  }
  floodlights.visible = false;
  scene.add(floodlights);
}


// ---------- Rinks: one sheet, three lights ----------
// Ends I-IV The Dawn Loch, V-VIII Pine Hollow, IX-XII Night Floodlit.
// Relighting is world-visible progression: sky, fog, key light, tree
// density, lantern/floodlight pools all change with the rink.
const RINKS = {
  'The Dawn Loch': {
    sky: () => makeSkyTexture(
      [[0, '#2b4560'], [0.42, '#8ba0b4'], [0.68, '#e3b48e'], [0.82, '#f7cf9d'], [1, '#f3d9b8']],
      ['rgba(255,240,205,0.95)', 'rgba(255,205,140,0.55)', 'rgba(255,205,140,0)'], 0.7),
    fog: [0xdcc0ac, 70, 200], hemi: [0xbfd4e8, 0x8a7a68, 0.85],
    sun: [0xffc98f, 2.5, -26, 15, 46], rim: [0x9fc0e0, 0.55],
    exposure: 1.12, lantern: 14, pines: false, floods: false, globe: 2.0,
  },
  'Pine Hollow': {
    sky: () => makeSkyTexture(
      [[0, '#1d3247'], [0.45, '#5d7d94'], [0.72, '#a8b8b4'], [0.88, '#d9c9a8'], [1, '#e6d7b8']],
      ['rgba(255,226,180,0.7)', 'rgba(240,200,150,0.35)', 'rgba(240,200,150,0)'], 0.9),
    fog: [0xaebfb8, 46, 150], hemi: [0xa8c4d8, 0x5d6a58, 0.7],
    sun: [0xffd9a8, 2.0, -20, 20, 30], rim: [0x86a8c4, 0.5],
    exposure: 1.05, lantern: 20, pines: true, floods: false, globe: 2.3,
  },
  'Night Floodlit': {
    sky: () => makeSkyTexture(
      [[0, '#060d1a'], [0.5, '#10233c'], [0.78, '#1d3550'], [0.92, '#2c4258'], [1, '#36485a']],
      null, 1.6),
    fog: [0x14222f, 40, 140], hemi: [0x5d7ba0, 0x2c3438, 0.42],
    sun: [0xaec8e8, 0.55, 14, 26, -8], rim: [0x7d9cc0, 0.35],
    exposure: 1.08, lantern: 30, pines: true, floods: true, globe: 2.8,
  },
};
const rinkSkyCache = {};
let currentRink = null;
function applyRink(district) {
  if (district === currentRink) return;
  currentRink = district;
  const rink = RINKS[district] || RINKS['The Dawn Loch'];
  if (!rinkSkyCache[district]) rinkSkyCache[district] = rink.sky();
  skyMesh.material.map = rinkSkyCache[district];
  skyMesh.material.needsUpdate = true;
  scene.fog.color.setHex(rink.fog[0]);
  scene.fog.near = rink.fog[1];
  scene.fog.far = rink.fog[2];
  hemi.color.setHex(rink.hemi[0]);
  hemi.groundColor.setHex(rink.hemi[1]);
  hemi.intensity = rink.hemi[2];
  sun.color.setHex(rink.sun[0]);
  sun.intensity = rink.sun[1];
  sun.position.set(rink.sun[2], rink.sun[3], rink.sun[4]);
  rim.color.setHex(rink.rim[0]);
  rim.intensity = rink.rim[1];
  renderer.toneMappingExposure = rink.exposure;
  if (lanternLight) lanternLight.intensity = rink.lantern;
  pineHollow.visible = rink.pines;
  floodlights.visible = rink.floods;
  for (const globe of window.__lanterns || []) globe.material.emissiveIntensity = rink.globe;
}

// ---------- Stones ----------
const graniteTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#7d868b'; g.fillRect(0, 0, 256, 128);
  const rnd = lcg(31);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = ['rgba(40,46,50,0.5)', 'rgba(210,218,222,0.45)', 'rgba(120,130,136,0.6)'][i % 3];
    g.fillRect(rnd() * 256, rnd() * 128, 1.8, 1.8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
})();
const graniteMat = new THREE.MeshStandardMaterial({ map: graniteTex, bumpMap: graniteTex, bumpScale: 0.6, roughness: 0.34, metalness: 0.05 });
const handleMats = {
  red: new THREE.MeshStandardMaterial({ color: 0xb3312f, roughness: 0.35 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe3a81c, roughness: 0.35 }),
};
// Stone-weight cue: handle tint + stature. Light is pale rose and
// slight, heavy is oxblood with a brass band and stands taller — the
// choice is readable from the hack before the stone is thrown.
const WEIGHT_LOOK = {
  light: { handle: 0xd96a5e, band: 0xc9cfd2, scaleY: 0.82, grip: 0.9 },
  standard: { handle: 0xb3312f, band: 0x4c565c, scaleY: 1, grip: 1 },
  heavy: { handle: 0x6e1f22, band: 0xb98a2e, scaleY: 1.22, grip: 1.12 },
};
function weightKeyOf(s) {
  if (s.weight) return s.weight;
  if (s.mass && s.mass < 0.9) return 'light';
  if (s.mass && s.mass > 1.1) return 'heavy';
  return 'standard';
}
function makeStone(team, weightKey = 'standard') {
  const look = team === 'red' ? WEIGHT_LOOK[weightKey] : null;
  const grp = new THREE.Group();
  const profile = [];
  profile.push(new THREE.Vector2(0.001, 0.012));
  profile.push(new THREE.Vector2(0.115, 0.012));
  profile.push(new THREE.Vector2(0.175, 0.045));
  profile.push(new THREE.Vector2(P.STONE_R, 0.085));
  profile.push(new THREE.Vector2(0.175, 0.125));
  profile.push(new THREE.Vector2(0.13, 0.152));
  profile.push(new THREE.Vector2(0.001, 0.158));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), graniteMat);
  body.castShadow = body.receiveShadow = true;
  grp.add(body);
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.188, 0.012, 8, 40),
    new THREE.MeshStandardMaterial({ color: look ? look.band : 0x4c565c, roughness: 0.3, metalness: 0.3 }),
  );
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.085;
  grp.add(band);
  const handleMat = look
    ? new THREE.MeshStandardMaterial({ color: look.handle, roughness: 0.35 })
    : handleMats[team];
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.05, 12), handleMat);
  neck.position.y = 0.175;
  grp.add(neck);
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.024, 10, 24, Math.PI), handleMat);
  grip.position.y = 0.19;
  grip.castShadow = true;
  grp.add(grip);
  // Team inset ring on the crown + soft contact shadow grounding it.
  const inset = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.011, 8, 28), handleMat);
  inset.rotation.x = Math.PI / 2;
  inset.position.y = 0.156;
  grp.add(inset);
  const contact = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24),
    new THREE.MeshBasicMaterial({ color: 0x1c2c38, transparent: true, opacity: 0.3, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.008;
  grp.add(contact);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), handleMat);
  knob.position.y = 0.205;
  grp.add(knob);
  if (look) { grp.scale.y = look.scaleY; grip.scale.setScalar(look.grip); }
  grp.userData.key = team + ':' + (team === 'red' ? weightKey : 'standard');
  return grp;
}
const stoneMeshes = new Map();
function syncStones(stones) {
  const seen = new Set();
  for (const s of stones) {
    seen.add(s.id);
    let mesh = stoneMeshes.get(s.id);
    const key = s.team + ':' + (s.team === 'red' ? weightKeyOf(s) : 'standard');
    if (mesh && mesh.userData.key !== key) {
      scene.remove(mesh);
      stoneMeshes.delete(s.id);
      mesh = null;
    }
    if (!mesh) {
      mesh = makeStone(s.team, weightKeyOf(s));
      stoneMeshes.set(s.id, mesh);
      scene.add(mesh);
    }
    mesh.visible = !s.out;
    mesh.position.set(s.x, 0, s.z);
  }
  for (const [id, mesh] of stoneMeshes) {
    if (!seen.has(id)) { scene.remove(mesh); stoneMeshes.delete(id); }
  }
}

// Aim arrow: short line only — never a trajectory oracle.
const aimArrow = new THREE.Group();
const aimMat = new THREE.MeshBasicMaterial({
  color: 0xd23b34, transparent: true, opacity: 0.92, depthWrite: false,
});
{
  // Flat chevrons lying on the ice — readable in perspective, and the
  // dotted arc bends with the chosen turn. Line + turn only: the
  // length is capped far short of the house, never an oracle.
  const chevShape = new THREE.Shape();
  chevShape.moveTo(-0.24, 0.12); chevShape.lineTo(0, -0.16); chevShape.lineTo(0.24, 0.12);
  chevShape.lineTo(0.24, 0.3); chevShape.lineTo(0, 0.02); chevShape.lineTo(-0.24, 0.3);
  chevShape.closePath();
  for (let i = 0; i < 4; i++) {
    const chev = new THREE.Mesh(new THREE.ShapeGeometry(chevShape), aimMat);
    chev.rotation.x = -Math.PI / 2;
    chev.name = 'chev' + i;
    aimArrow.add(chev);
  }
  const dotGeo = new THREE.CircleGeometry(0.07, 12);
  for (let i = 0; i < 5; i++) {
    const dot = new THREE.Mesh(dotGeo, aimMat);
    dot.rotation.x = -Math.PI / 2;
    dot.name = 'dot' + i;
    aimArrow.add(dot);
  }
  aimArrow.position.y = 0.03;
  scene.add(aimArrow);
}
function updateAimArrow(shot, visible) {
  aimArrow.visible = visible;
  if (!visible) return;
  const len = 1.15 + shot.power * 0.04;
  for (let i = 0; i < 4; i++) {
    const chev = aimArrow.getObjectByName('chev' + i);
    const t = (i + 1) / 4;
    chev.position.set(shot.spin * 0.26 * t * t, 0, 0.42 + len * t);
    chev.rotation.z = shot.spin * 0.3 * t;
    const sc = 0.8 + t * 0.55;
    chev.scale.set(sc, sc, 1);
  }
  for (let i = 0; i < 5; i++) {
    const dot = aimArrow.getObjectByName('dot' + i);
    const t = 1 + (i + 1) * 0.14;
    dot.position.set(shot.spin * 0.26 * t * t, 0, 0.42 + len * t);
    dot.scale.setScalar(1 - i * 0.14);
  }
  aimArrow.rotation.y = P.shotAngle(shot.aim);
  aimArrow.position.set(0, 0.03, 0);
}

// Frost patches: rough blue-white that bites. Painted discs with a
// crystalline speckle and a ragged rim, rebuilt per end from the
// level data — what you see is exactly the friction zone in the sim.
const frostGroup = new THREE.Group();
scene.add(frostGroup);
const frostTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const rnd = lcg(808);
  const grad = g.createRadialGradient(128, 128, 30, 128, 128, 128);
  grad.addColorStop(0, 'rgba(66,112,158,0.97)');
  grad.addColorStop(0.7, 'rgba(84,130,174,0.95)');
  grad.addColorStop(0.9, 'rgba(120,164,200,0.7)');
  grad.addColorStop(1, 'rgba(140,178,208,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 900; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 118;
    const x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr;
    g.strokeStyle = rnd() < 0.45 ? 'rgba(90,125,155,0.65)' : 'rgba(255,255,255,0.95)';
    g.lineWidth = 1 + rnd() * 1.6;
    const len = 3 + rnd() * 8, ang = rnd() * Math.PI;
    g.beginPath();
    g.moveTo(x - Math.cos(ang) * len, y - Math.sin(ang) * len);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  g.strokeStyle = 'rgba(30,62,96,0.95)';
  g.lineWidth = 7;
  g.setLineDash([14, 9]);
  g.beginPath(); g.arc(128, 128, 116, 0, Math.PI * 2); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();
// Unlit on purpose: frost is a painted rule zone and must read at
// dawn and under floodlight glare alike.
const frostMat = new THREE.MeshBasicMaterial({
  map: frostTex, transparent: true, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2,
});
let frostCount = 0;
function syncFrost(level) {
  while (frostGroup.children.length) {
    const child = frostGroup.children.pop();
    frostGroup.remove(child);
    child.geometry.dispose();
  }
  frostCount = level.frost.length;
  for (const f of level.frost) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(f.r, 36), frostMat);
    disc.rotation.x = -Math.PI / 2;
    disc.rotation.z = (f.x * 7 + f.z * 3) % Math.PI;
    disc.position.set(f.x, 0.02, f.z);
    disc.receiveShadow = true;
    frostGroup.add(disc);
  }
}

// The broom: appears ahead of the running stone while sweeping,
// scrubbing side to side over a polished sheen. Authored for this
// sheet — ash handle, tartan-bound brush head.
const broom = new THREE.Group();
{
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.026, 1.7, 8),
    new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.8 }),
  );
  handle.position.set(0, 0.62, -0.42);
  handle.rotation.x = 0.62;
  handle.castShadow = true;
  broom.add(handle);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.07, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x274434, roughness: 0.7 }),
  );
  head.position.y = 0.09;
  head.castShadow = true;
  broom.add(head);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.63, 0.025, 0.17),
    new THREE.MeshStandardMaterial({ color: 0x8f2723, roughness: 0.7 }),
  );
  stripe.position.y = 0.135;
  broom.add(stripe);
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const bristle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.13), bristleMat);
    bristle.position.set(-0.27 + i * 0.0675, 0.035, 0);
    broom.add(bristle);
  }
  broom.scale.setScalar(1.65);
  broom.visible = false;
  scene.add(broom);
}
const sheen = new THREE.Mesh(
  new THREE.CircleGeometry(0.55, 28),
  new THREE.MeshBasicMaterial({
    color: 0xdff2ff, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }),
);
sheen.rotation.x = -Math.PI / 2;
sheen.position.y = 0.02;
sheen.visible = false;
scene.add(sheen);

// Ice-spray particles (pooled points).
const PARTICLES = 420;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PARTICLES * 3);
const pVel = new Float32Array(PARTICLES * 3);
const pLife = new Float32Array(PARTICLES);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
  color: 0xffffff, size: 0.055, transparent: true, opacity: 0.85, depthWrite: false,
}));
points.frustumCulled = false;
scene.add(points);
let pCursor = 0;
const sprayRnd = lcg(999);
function spray(x, z, count, spread = 1) {
  for (let i = 0; i < count; i++) {
    const k = pCursor; pCursor = (pCursor + 1) % PARTICLES;
    pPos[k * 3] = x; pPos[k * 3 + 1] = 0.06; pPos[k * 3 + 2] = z;
    pVel[k * 3] = (sprayRnd() - 0.5) * 1.4 * spread;
    pVel[k * 3 + 1] = 0.7 + sprayRnd() * 1.5 * spread;
    pVel[k * 3 + 2] = (sprayRnd() - 0.5) * 1.4 * spread;
    pLife[k] = 0.45 + sprayRnd() * 0.4;
  }
}
function stepParticles(dt) {
  for (let k = 0; k < PARTICLES; k++) {
    if (pLife[k] <= 0) { pPos[k * 3 + 1] = -5; continue; }
    pLife[k] -= dt;
    pVel[k * 3 + 1] -= 5.5 * dt;
    pPos[k * 3] += pVel[k * 3] * dt;
    pPos[k * 3 + 1] = Math.max(0.02, pPos[k * 3 + 1] + pVel[k * 3 + 1] * dt);
    pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
  }
  pGeo.attributes.position.needsUpdate = true;
}

// Impact/settle rings: pooled flat rings that expand and fade.
const rings = [];
for (let i = 0; i < 10; i++) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40),
    new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  ring.visible = false;
  scene.add(ring);
  rings.push({ mesh: ring, t: 1, dur: 0.5, max: 1 });
}
let ringCursor = 0;
function pulseRing(x, z, color, max = 0.9, dur = 0.55) {
  const r = rings[ringCursor]; ringCursor = (ringCursor + 1) % rings.length;
  r.mesh.position.set(x, 0.035, z);
  r.mesh.material.color.setHex(color);
  r.t = 0; r.dur = dur; r.max = max;
  r.mesh.visible = true;
}
function stepRings(dt) {
  for (const r of rings) {
    if (r.t >= r.dur) { r.mesh.visible = false; continue; }
    r.t += dt;
    const k = Math.min(1, r.t / r.dur);
    const ease = 1 - (1 - k) * (1 - k);
    r.mesh.scale.setScalar(0.18 + ease * r.max);
    r.mesh.material.opacity = (1 - k) * 0.75;
  }
}

// Fading trail behind the running stone: aftermath only, drawn from
// where the stone has actually been — it can never preview the line.
const TRAIL = 90;
const trailPos = new Float32Array(TRAIL * 3);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({
  color: 0xeaf4fa, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false,
}));
trail.frustumCulled = false;
trail.visible = false;
scene.add(trail);
let trailHead = 0;
function trailPush(x, z) {
  trailPos[trailHead * 3] = x;
  trailPos[trailHead * 3 + 1] = 0.03;
  trailPos[trailHead * 3 + 2] = z;
  trailHead = (trailHead + 1) % TRAIL;
  trailGeo.attributes.position.needsUpdate = true;
}
function trailClear() {
  for (let i = 0; i < TRAIL; i++) trailPos[i * 3 + 1] = -5;
  trailHead = 0;
  trailGeo.attributes.position.needsUpdate = true;
}
trailClear();

// Counting-stone rings: gold under every red stone that counts,
// slate under the best yellow — the score reads off the ice itself.
const countRings = new THREE.Group();
scene.add(countRings);
function syncCountRings(stones) {
  while (countRings.children.length) {
    const child = countRings.children.pop();
    countRings.remove(child);
  }
  const inHouse = stones.filter((st) => !st.out
    && Math.hypot(st.x, st.z - P.TEE) <= P.HOUSE_R + P.STONE_R);
  const yellows = inHouse.filter((st) => st.team === 'yellow')
    .sort((a, b) => Math.hypot(a.x, a.z - P.TEE) - Math.hypot(b.x, b.z - P.TEE));
  const reds = inHouse.filter((st) => st.team === 'red')
    .sort((a, b) => Math.hypot(a.x, a.z - P.TEE) - Math.hypot(b.x, b.z - P.TEE));
  const bestY = yellows.length ? Math.hypot(yellows[0].x, yellows[0].z - P.TEE) : Infinity;
  const bestR = reds.length ? Math.hypot(reds[0].x, reds[0].z - P.TEE) : Infinity;
  const add = (st, color) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.32, 36),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide,
      }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(st.x, 0.028, st.z);
    countRings.add(ring);
  };
  if (bestR < bestY) for (const st of reds) {
    if (Math.hypot(st.x, st.z - P.TEE) < bestY) add(st, 0xe8b64c);
  } else if (yellows.length) add(yellows[0], 0x8fa6ae);
}

// Gentle snowfall over the loch (still air, dawn light).
const SNOW = 700;
const snowPos = new Float32Array(SNOW * 3);
const snowRnd = lcg(20261220);
for (let i = 0; i < SNOW; i++) {
  snowPos[i * 3] = (snowRnd() - 0.5) * 46;
  snowPos[i * 3 + 1] = snowRnd() * 16;
  snowPos[i * 3 + 2] = -8 + snowRnd() * 46;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowfall = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  color: 0xffffff, size: 0.07, transparent: true, opacity: 0.65, depthWrite: false,
}));
snowfall.frustumCulled = false;
scene.add(snowfall);
function stepSnow(dt) {
  for (let i = 0; i < SNOW; i++) {
    snowPos[i * 3 + 1] -= dt * (0.55 + (i % 7) * 0.09);
    snowPos[i * 3] += Math.sin(elapsed * 0.9 + i) * dt * 0.35;
    if (snowPos[i * 3 + 1] < 0) snowPos[i * 3 + 1] = 15 + (i % 5);
  }
  snowGeo.attributes.position.needsUpdate = true;
}

// Chimney smoke: soft sprites rising and drifting off the hut.
const smokePuffs = [];
for (let i = 0; i < 14; i++) {
  const puff = glowSprite(0xd8dee2, 1, 0.16);
  puff.material.blending = THREE.NormalBlending;
  scene.add(puff);
  smokePuffs.push(puff);
}
function stepSmoke() {
  const base = window.__chimney;
  if (!base) return;
  smokePuffs.forEach((puff, i) => {
    const k = ((elapsed * 0.14) + i / smokePuffs.length) % 1;
    puff.position.set(
      base.x + k * 2.6 + Math.sin(elapsed * 0.7 + i * 2.1) * 0.22,
      base.y + k * 3.4,
      base.z + k * 0.9);
    puff.scale.setScalar(0.55 + k * 2.1);
    puff.material.opacity = 0.17 * Math.sin(k * Math.PI);
  });
}

// ---------- Audio (WebAudio, all synthesized) ----------
let audio = null;
function ensureAudio() {
  if (audio) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return audio; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  master.gain.value = settings.sound ? settings.volume / 100 : 0;
  master.connect(ctx.destination);
  // Slide rumble: looped filtered noise, gain follows stone speed.
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  const rnd = lcg(4242);
  for (let i = 0; i < data.length; i++) data[i] = rnd() * 2 - 1;
  const slideSrc = ctx.createBufferSource();
  slideSrc.buffer = noiseBuf; slideSrc.loop = true;
  const slideFilter = ctx.createBiquadFilter();
  slideFilter.type = 'lowpass'; slideFilter.frequency.value = 420;
  const slideGain = ctx.createGain(); slideGain.gain.value = 0;
  slideSrc.connect(slideFilter).connect(slideGain).connect(master);
  slideSrc.start();
  audio = { ctx, master, slideGain, slideFilter, noiseBuf };
  return audio;
}
function tone(freq, dur, type = 'sine', gain = 0.18, when = 0) {
  if (!settings.sound) return;
  const { ctx, master } = ensureAudio();
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const t0 = ctx.currentTime + when;
  osc.type = type; osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
const sfx = {
  tick: () => tone(880, 0.05, 'triangle', 0.06),
  deny: () => { tone(160, 0.16, 'square', 0.07); tone(120, 0.2, 'square', 0.06, 0.05); },
  release: () => tone(320, 0.18, 'triangle', 0.1),
  clack: (force) => {
    if (!settings.sound) return;
    const { ctx, master, noiseBuf } = ensureAudio();
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = 1900 + force * 500; bp.Q.value = 6;
    const g = ctx.createGain();
    const v = Math.min(0.5, 0.12 + force * 0.16);
    g.gain.setValueAtTime(v, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    src.connect(bp).connect(g).connect(master);
    src.start(); src.stop(ctx.currentTime + 0.16);
    tone(1250 + force * 300, 0.09, 'sine', v * 0.35);
  },
  sweep: () => {
    if (!settings.sound) return;
    const { ctx, master, noiseBuf } = ensureAudio();
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(700, ctx.currentTime);
    bp.frequency.exponentialRampToValueAtTime(2100, ctx.currentTime + 0.32);
    bp.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.7);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.0001, ctx.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.14);
    gn.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.75);
    src.connect(bp).connect(gn).connect(master);
    src.start(); src.stop(ctx.currentTime + 0.8);
  },
  chime: () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.5, 'sine', 0.14, i * 0.11)); },
  low: () => { tone(392, 0.4, 'sine', 0.12); tone(330, 0.55, 'sine', 0.12, 0.14); },
};
function setSlideSound(speed) {
  if (!audio) return;
  const target = settings.sound ? Math.min(0.16, speed * 0.028) : 0;
  audio.slideGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
  audio.slideFilter.frequency.setTargetAtTime(260 + speed * 90, audio.ctx.currentTime, 0.1);
}

// ---------- Game state / screens ----------
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
let screen = 'menu'; // menu | playing | complete
let overlay = null;  // how | settings | pause
let end = P.createEnd(0);
let anim = null;     // { result, t, eventsFired }
let toastTimer = 0;
let trauma = 0;
let camPos = new THREE.Vector3(-7.5, 5.6, P.TEE - 10);
let camLook = new THREE.Vector3(2.2, 0.3, P.TEE);
let elapsed = 0;

function weightName(power) {
  if (power < 15) return 'Guard';
  if (power < 20) return 'Draw';
  if (power < 23) return 'Button';
  if (power < 27) return 'Firm';
  return 'Takeout';
}
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}
function refreshHUD() {
  const level = P.LEVELS[end.levelIndex];
  $('plaque-end').textContent = `End ${ROMAN[end.levelIndex]} · ${level.name}`;
  $('plaque-sub').innerHTML = `Count <b id="plaque-target">${level.target}</b> · ${level.district}`;
  $('hint').textContent = level.hint;
  const pips = $('plaque-stones');
  pips.innerHTML = '';
  for (let i = 0; i < P.STONES_PER_END; i++) {
    const pip = document.createElement('span');
    pip.className = 'stone-pip' + (i < end.thrown ? ' spent' : '');
    pips.appendChild(pip);
  }
  const score = P.scoreStones(end.stones);
  $('score-red').textContent = score.red;
  $('score-yellow').textContent = score.yellow;
  const deg = (end.shot.aim * P.AIM_STEP_DEG).toFixed(1);
  $('aim-read').textContent = `${end.shot.aim > 0 ? '+' : ''}${deg}°`;
  $('power-read').textContent = `${end.shot.power} · ${weightName(end.shot.power)}`;
  $('curl-toggle').innerHTML = end.shot.spin > 0
    ? '<svg class="ctl-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2-4.9M19 3v5h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg> In-turn'
    : '<svg class="ctl-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2-4.9M5 3v5h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg> Out-turn';
  $('release').disabled = end.phase !== 'aim';
  const staminaPips = $('plaque-stamina-pips');
  staminaPips.innerHTML = '';
  for (let i = 0; i < P.SWEEP_STAMINA; i++) {
    const pip = document.createElement('span');
    pip.className = 'broom-pip' + (i < end.stamina ? '' : ' spent');
    staminaPips.appendChild(pip);
  }
  const weightBtn = $('weight-toggle');
  weightBtn.textContent = P.STONE_WEIGHTS[end.weight].label.replace(' stone', '') + ' stone';
  weightBtn.className = 'ctl-btn wide weight-' + end.weight;
  weightBtn.title = P.STONE_WEIGHTS[end.weight].note + ' (W to change)';
  $('sweep').disabled = !(screen === 'playing' && end.phase === 'sliding' && end.stamina > 0);
  $('chip-sweep').textContent = `Brooms ×${end.stamina} — S while sliding`;
  $('chip-frost').textContent = frostCount
    ? `Frost ×${frostCount} — blue-white patches bite`
    : 'No frost on this sheet';
  $('chip-weight').textContent = `${P.STONE_WEIGHTS[end.weight].label} — ${P.STONE_WEIGHTS[end.weight].note}`;
  updateAimArrow(end.shot, screen === 'playing' && end.phase === 'aim' && !overlay);
}
function showScreen(name) {
  screen = name;
  $('menu').classList.toggle('hidden', name !== 'menu');
  $('hud').classList.toggle('hidden', name === 'menu');
  $('complete').classList.toggle('hidden', name !== 'complete');
  if (name === 'menu') { applyRink('The Dawn Loch'); buildEndCards(); }
  refreshHUD();
}
function showOverlay(name) {
  overlay = name;
  $('how').classList.toggle('hidden', name !== 'how');
  $('settings').classList.toggle('hidden', name !== 'settings');
  $('pause').classList.toggle('hidden', name !== 'pause');
  refreshHUD();
}
function houseIcon() {
  return `<svg class="house-icon" width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
    <circle cx="23" cy="23" r="21" fill="#2e5f9e"/><circle cx="23" cy="23" r="13.5" fill="#eef3f4"/>
    <circle cx="23" cy="23" r="6.8" fill="#b23a36"/><circle cx="23" cy="23" r="1.8" fill="#eef3f4"/></svg>`;
}
function buildEndCards() {
  const nextIdx = P.LEVELS.findIndex((_, i) => i + 1 <= save.unlocked && !save.ranks[i]);
  const cont = $('btn-continue');
  if (nextIdx >= 0) {
    cont.textContent = (save.unlocked > 1 || save.ranks[0] ? 'Continue — ' : 'Play — ')
      + `End ${ROMAN[nextIdx]} · ${P.LEVELS[nextIdx].name}`;
    cont.classList.remove('hidden');
    cont.onclick = () => { ensureAudio(); sfx.tick(); startEnd(nextIdx); };
  } else {
    cont.textContent = 'Play again — End I · First Ice';
    cont.classList.remove('hidden');
    cont.onclick = () => { ensureAudio(); sfx.tick(); startEnd(0); };
  }
  const wrap = $('end-cards');
  wrap.innerHTML = '';
  let lastDistrict = null;
  P.LEVELS.forEach((level, i) => {
    if (level.district !== lastDistrict) {
      lastDistrict = level.district;
      const head = document.createElement('div');
      head.className = 'rink-head rink-' + level.district.split(' ')[0].toLowerCase()
        + (level.district.startsWith('Night') ? ' rink-night' : level.district.startsWith('Pine') ? ' rink-pine' : ' rink-dawn');
      head.textContent = level.district;
      wrap.appendChild(head);
    }
    const btn = document.createElement('button');
    btn.className = 'end-card';
    const locked = i + 1 > save.unlocked;
    btn.disabled = locked;
    const rank = save.ranks[i];
    btn.innerHTML = `${houseIcon()}
      <span><span class="end-name">${ROMAN[i]} · ${level.name}</span><br>
      <span class="end-meta">${locked ? 'Locked — take the previous end'
        : `count ${level.target} · ${level.opp.length} yellow`}</span></span>
      ${rank ? `<span class="end-rank">${rank}</span>` : ''}`;
    btn.addEventListener('click', () => { ensureAudio(); sfx.tick(); startEnd(i); });
    wrap.appendChild(btn);
  });
}
function startEnd(i) {
  end = P.createEnd(i);
  applyRink(P.LEVELS[i].district);
  syncFrost(P.LEVELS[i]);
  anim = null;
  broom.visible = false;
  sheen.visible = false;
  trail.visible = false;
  trailClear();
  syncCountRings(end.stones);
  camPos.set(0, 7.3, -9.4);
  camLook.set(0, 0.1, 6.4);
  syncStones([...end.stones, { id: 'r0', team: 'red', x: 0, z: 0, out: false, weight: end.weight }]);
  showOverlay(null);
  showScreen('playing');
}
function deny(msg) { toast(msg); sfx.deny(); }
function adjustAim(d) {
  if (screen !== 'playing' || overlay) return;
  if (end.phase !== 'aim') return deny('A stone is still running — let it settle.');
  end.shot = P.clampShot({ ...end.shot, aim: end.shot.aim + d });
  sfx.tick(); refreshHUD();
}
function adjustPower(d) {
  if (screen !== 'playing' || overlay) return;
  if (end.phase !== 'aim') return deny('A stone is still running — let it settle.');
  end.shot = P.clampShot({ ...end.shot, power: end.shot.power + d });
  sfx.tick(); refreshHUD();
}
function toggleCurl() {
  if (screen !== 'playing' || overlay) return;
  if (end.phase !== 'aim') return deny('The turn is set once the stone is away.');
  end.shot = { ...end.shot, spin: -end.shot.spin };
  sfx.tick(); refreshHUD();
}
const WEIGHT_ORDER = ['light', 'standard', 'heavy'];
function cycleWeight() {
  if (screen !== 'playing' || overlay) return;
  if (end.phase !== 'aim') return deny('The stone is chosen before the release — this one is away.');
  end.weight = WEIGHT_ORDER[(WEIGHT_ORDER.indexOf(end.weight) + 1) % WEIGHT_ORDER.length];
  syncStones([...end.stones, {
    id: 'r' + end.thrown, team: 'red', x: 0, z: 0, out: false, weight: end.weight,
  }]);
  tone(240 + WEIGHT_ORDER.indexOf(end.weight) * 90, 0.09, 'triangle', 0.09);
  toast(`${P.STONE_WEIGHTS[end.weight].label} — ${P.STONE_WEIGHTS[end.weight].note}.`);
  refreshHUD();
}
function release() {
  if (screen !== 'playing' || overlay) return;
  const denial = P.releaseDenial(end);
  if (denial) return deny(denial);
  ensureAudio();
  const level = P.LEVELS[end.levelIndex];
  const result = P.simulateShot(end.stones, end.shot,
    { weight: end.weight, frost: level.frost, sweepTimes: [] });
  end.phase = 'sliding';
  anim = {
    result, t: 0, fired: 0,
    baseStones: end.stones, shot: { ...end.shot }, weight: end.weight,
    sweepTimes: [], sweepingUntil: -Infinity,
  };
  sfx.release();
  spray(0, 0, 16, 1.1);
  pulseRing(0, 0, 0xf2d492, 0.85, 0.5);
  trailClear();
  trail.visible = true;
  refreshHUD();
}
// Sweeping binds live: a tap spends stamina and re-simulates the
// running stone with the sweep starting now. The trajectory before
// the tap is identical, so the stone never jumps — it only runs
// farther and straighter from here.
function sweep() {
  if (screen !== 'playing' || overlay) return;
  const denial = P.sweepDenial(end, anim ? anim.t : 0, anim ? anim.sweepingUntil : -Infinity);
  if (denial) return deny(denial);
  if (!anim || anim.t >= anim.result.duration - 0.2) {
    return deny('The stone has settled — sweeping now changes nothing.');
  }
  ensureAudio();
  end.stamina -= 1;
  anim.sweepTimes.push(anim.t);
  anim.sweepingUntil = anim.t + P.SWEEP_TIME;
  anim.result = P.simulateShot(anim.baseStones, anim.shot, {
    weight: anim.weight,
    frost: P.LEVELS[end.levelIndex].frost,
    sweepTimes: anim.sweepTimes,
  });
  anim.fired = anim.result.events.filter((e) => e.t <= anim.t).length;
  sfx.sweep();
  refreshHUD();
}
function finishSlide() {
  const { result } = anim;
  anim = null;
  broom.visible = false;
  sheen.visible = false;
  setSlideSound(0);
  end.stones = result.stones;
  end.thrown += 1;
  syncStones(end.stones);
  syncCountRings(end.stones);
  const settled = result.stones[result.stones.length - 1];
  if (settled && !settled.out) pulseRing(settled.x, settled.z, 0xe8b64c, 0.7, 0.7);
  if (end.thrown >= P.STONES_PER_END) {
    end.phase = 'done';
    completeEnd(result.score);
  } else {
    end.phase = 'aim';
    end.shot = { ...P.DEFAULT_SHOT };
    syncStones([...end.stones, {
      id: 'r' + end.thrown, team: 'red', x: 0, z: 0, out: false, weight: end.weight,
    }]);
    const score = result.score;
    toast(score.red > 0
      ? `Counting ${score.red} for red — ${P.STONES_PER_END - end.thrown} stone(s) to come.`
      : score.yellow > 0
        ? `Yellow counts ${score.yellow}. ${P.STONES_PER_END - end.thrown} stone(s) to answer.`
        : 'Blank so far — the house is open.');
  }
  refreshHUD();
}
function completeEnd(score) {
  const level = P.LEVELS[end.levelIndex];
  const won = score.red >= level.target;
  const rank = P.rankFor(score.red, level.target, end.stones);
  if (won) {
    sfx.chime();
    // Ceremony: gold sparkles over the house, counting rings already lit.
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        spray((i - 2) * 0.55, P.TEE + (i % 2 ? 0.5 : -0.4), 22, 1.5);
        pulseRing((i - 2) * 0.55, P.TEE, 0xe8b64c, 1.1, 0.8);
      }, i * 160);
    }
    const order = { B: 1, A: 2, S: 3 };
    if (!save.ranks[end.levelIndex] || order[rank] > order[save.ranks[end.levelIndex]]) {
      save.ranks[end.levelIndex] = rank;
    }
    save.best[end.levelIndex] = Math.max(save.best[end.levelIndex] || 0, score.red);
    save.unlocked = Math.max(save.unlocked, Math.min(P.LEVELS.length, end.levelIndex + 2));
    persistSave();
  } else {
    sfx.low();
  }
  $('complete-title').textContent = won
    ? (end.levelIndex + 1 >= P.LEVELS.length ? 'The house is yours' : 'End taken')
    : 'End lost';
  $('complete-text').textContent = won
    ? `Red counts ${score.red} against a target of ${level.target} on ${level.name}. Rank ${rank}.`
    : score.yellow > 0
      ? `Yellow counts ${score.yellow}; red needed ${level.target}. The guard, the weight, the curl — throw it again.`
      : score.red > 0
        ? `Red counts ${score.red}, short of the ${level.target} needed. One more true stone — throw it again.`
        : `A blank end; red needed ${level.target}. Throw it again.`;
  const stamp = $('complete-stamp');
  stamp.textContent = rank || '';
  stamp.classList.toggle('hidden', !won);
  $('complete-next').classList.toggle('hidden', !(won && end.levelIndex + 1 < P.LEVELS.length));
  setTimeout(() => { if (screen === 'playing') showScreen('complete'); }, 650);
  refreshHUD();
}

// ---------- Input ----------
$('aim-left').addEventListener('click', () => adjustAim(-1));
$('aim-right').addEventListener('click', () => adjustAim(1));
$('power-down').addEventListener('click', () => adjustPower(-1));
$('power-up').addEventListener('click', () => adjustPower(1));
$('curl-toggle').addEventListener('click', toggleCurl);
$('release').addEventListener('click', release);
$('weight-toggle').addEventListener('click', cycleWeight);
$('sweep').addEventListener('click', sweep);
$('btn-restart').addEventListener('click', () => startEnd(end.levelIndex));
$('btn-menu').addEventListener('click', () => { showOverlay(null); showScreen('menu'); });
$('btn-pause').addEventListener('click', () => { end.paused = true; showOverlay('pause'); });
$('btn-how').addEventListener('click', () => showOverlay('how'));
$('how-close').addEventListener('click', () => showOverlay(null));
$('btn-settings').addEventListener('click', () => showOverlay('settings'));
$('settings-close').addEventListener('click', () => showOverlay(null));
$('pause-resume').addEventListener('click', () => { end.paused = false; showOverlay(null); });
$('pause-restart').addEventListener('click', () => { end.paused = false; startEnd(end.levelIndex); });
$('pause-menu').addEventListener('click', () => { end.paused = false; showOverlay(null); showScreen('menu'); });
$('complete-next').addEventListener('click', () => startEnd(end.levelIndex + 1));
$('complete-replay').addEventListener('click', () => startEnd(end.levelIndex));
$('complete-menu').addEventListener('click', () => showScreen('menu'));

function syncSettingsUI() {
  $('set-shake').value = settings.shake;
  $('set-shake-val').textContent = settings.shake + '%';
  $('set-flash').checked = settings.flash;
  $('set-sound').checked = settings.sound;
  $('set-volume').value = settings.volume;
  $('set-volume-val').textContent = settings.volume + '%';
  if (audio) audio.master.gain.value = settings.sound ? settings.volume / 100 : 0;
}
$('set-shake').addEventListener('input', (e) => { settings.shake = +e.target.value; persistSettings(); syncSettingsUI(); });
$('set-flash').addEventListener('change', (e) => { settings.flash = e.target.checked; persistSettings(); syncSettingsUI(); });
$('set-sound').addEventListener('change', (e) => { settings.sound = e.target.checked; persistSettings(); syncSettingsUI(); });
$('set-volume').addEventListener('input', (e) => { settings.volume = +e.target.value; persistSettings(); syncSettingsUI(); });

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key;
  if (k === 'ArrowLeft') { adjustAim(-1); e.preventDefault(); }
  else if (k === 'ArrowRight') { adjustAim(1); e.preventDefault(); }
  else if (k === 'ArrowUp') { adjustPower(1); e.preventDefault(); }
  else if (k === 'ArrowDown') { adjustPower(-1); e.preventDefault(); }
  else if (k === 'c' || k === 'C') toggleCurl();
  else if (k === ' ') { release(); e.preventDefault(); }
  else if (k === 'r' || k === 'R') { if (screen !== 'menu') startEnd(end.levelIndex); }
  else if (k === 'p' || k === 'P' || k === 'Escape') {
    if (overlay === 'pause') { end.paused = false; showOverlay(null); }
    else if (overlay) showOverlay(null);
    else if (screen === 'playing') { end.paused = true; showOverlay('pause'); }
  } else if (k === 'm' || k === 'M') {
    settings.sound = !settings.sound; persistSettings(); syncSettingsUI();
    toast(settings.sound ? 'Sound on.' : 'Muted.');
  } else if (k === 's' || k === 'S') {
    sweep();
  } else if (k === 'w' || k === 'W') {
    cycleWeight();
  }
});
addEventListener('pointerdown', () => ensureAudio(), { once: true });

// ---------- Camera + main loop ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const desiredPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
function updateCamera(dt) {
  if (screen === 'menu') {
    const a = elapsed * 0.07;
    desiredPos.set(-7.5 + Math.sin(a) * 3.5, 5.6 + Math.sin(elapsed * 0.13) * 0.6, P.TEE - 12.5 + Math.cos(a) * 2.5);
    desiredLook.set(2.2, 0.3, P.TEE);
  } else if (anim) {
    const frame = anim.result.frames[Math.min(
      anim.result.frames.length - 1, Math.floor(anim.t / P.DT))];
    const shooter = frame.stones[frame.stones.length - 1];
    desiredPos.set(shooter.x * 0.55, 3.1, Math.max(-4.6, shooter.z - 6.4));
    desiredLook.set(shooter.x * 0.8, 0.25, shooter.z + 5.5);
  } else if (end.phase === 'done' || screen === 'complete') {
    desiredPos.set(5.4, 5.6, P.TEE - 9.4);
    desiredLook.set(-0.9, 0.2, P.TEE);
  } else {
    desiredPos.set(0, 7.3, -9.4);
    desiredLook.set(end.shot.aim * 0.12, 0.1, 6.4);
  }
  const k = 1 - Math.exp(-dt * (anim ? 3.2 : 2.0));
  camPos.lerp(desiredPos, k);
  camLook.lerp(desiredLook, k);
  trauma = Math.max(0, trauma - dt * 1.6);
  const shakeAmp = (settings.shake / 100) * trauma * trauma * 0.16;
  camera.position.set(
    camPos.x + (Math.sin(elapsed * 47) * shakeAmp),
    camPos.y + (Math.cos(elapsed * 39) * shakeAmp),
    camPos.z,
  );
  camera.lookAt(camLook);
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = (now - last) / 1000;
  const dt = Math.min(0.05, rawDt);
  last = now;
  if (!end.paused) {
    elapsed += dt;
    if (anim) {
      anim.t += Math.min(0.3, rawDt) * 1.3; // brisker than real ice; real-time even at low FPS
      const { result } = anim;
      const idx = Math.min(result.frames.length - 1, Math.floor(anim.t / P.DT));
      const frame = result.frames[idx];
      syncStones(frame.stones);
      const prev = result.frames[Math.max(0, idx - 3)];
      const shooter = frame.stones[frame.stones.length - 1];
      const prevShooter = prev.stones[prev.stones.length - 1];
      const speed = Math.hypot(shooter.x - prevShooter.x, shooter.z - prevShooter.z) / (3 * P.DT);
      setSlideSound(shooter.out ? 0 : speed);
      if (speed > 1.6 && !shooter.out) spray(shooter.x, shooter.z, 2, speed / 5);
      if (!shooter.out) trailPush(shooter.x, shooter.z);
      const sweeping = anim.t < anim.sweepingUntil && !shooter.out;
      broom.visible = sweeping;
      sheen.visible = sweeping;
      if (sweeping) {
        broom.position.set(
          shooter.x + Math.sin(elapsed * 17) * 0.3, 0, shooter.z + 0.62);
        broom.rotation.y = Math.sin(elapsed * 17) * 0.22;
        sheen.position.set(shooter.x, 0.02, shooter.z + 0.45);
        sheen.scale.set(1, 1.9, 1);
        spray(shooter.x, shooter.z + 0.55, 3, 0.8);
        if ((anim.t * 60 | 0) % 12 === 0) refreshHUD();
      }
      const spinDir = result.shot.spin;
      const mesh = stoneMeshes.get(shooter.id);
      if (mesh) mesh.rotation.y -= spinDir * dt * (0.4 + speed * 0.22);
      while (anim.fired < result.events.length && result.events[anim.fired].t <= anim.t) {
        const ev = result.events[anim.fired++];
        if (ev.type === 'clack') {
          sfx.clack(ev.force);
          spray(ev.x, ev.z, Math.round(14 + ev.force * 20), 1.4);
          pulseRing(ev.x, ev.z, 0xffffff, 0.55 + ev.force * 0.35, 0.45);
          trauma = Math.min(0.65, trauma + ev.force * 0.16);
        } else if (ev.type === 'out') {
          toast('Through the back — that stone is gone.');
        } else if (ev.type === 'hog') {
          toast('Short of the hog line — taken off. More weight.');
        }
      }
      if (anim.t >= result.duration + 0.25) finishSlide();
    }
    stepParticles(dt);
    stepRings(dt);
    stepSnow(dt);
    stepSmoke();
    aimMat.opacity = 0.78 + Math.sin(elapsed * 4.2) * 0.18;
    // Lantern flicker (suppressed under reduce-flashing).
    if (!settings.flash) {
      const flicker = 1.85 + Math.sin(elapsed * 9.3) * 0.12 + Math.sin(elapsed * 23.7) * 0.06;
      for (const globe of window.__lanterns) globe.material.emissiveIntensity = flicker;
    }
  }
  updateCamera(dt);
  renderer.render(scene, camera);
}

// ---------- Boot + test hook ----------
syncSettingsUI();
const startLevel = params.get('level');
if (startLevel !== null && P.LEVELS[+startLevel - 1]) {
  startEnd(+startLevel - 1);
} else {
  end = P.createEnd(0);
  syncFrost(P.LEVELS[0]);
  syncStones([...end.stones, { id: 'r0', team: 'red', x: 0, z: 0, out: false, weight: end.weight }]);
  showScreen('menu');
}
requestAnimationFrame(loop);

window.__curling = {
  version: P.VERSION,
  state: () => ({
    screen, overlay,
    levelIndex: end.levelIndex,
    phase: end.phase,
    paused: end.paused,
    thrown: end.thrown,
    shot: { ...end.shot },
    weight: end.weight,
    drawCalls: renderer.info.render.calls,
    stamina: end.stamina,
    frost: frostCount,
    sweeping: !!(anim && anim.t < anim.sweepingUntil),
    stones: end.stones.map((s) => ({ ...s })),
    score: P.scoreStones(end.stones),
    settings: { ...settings },
    unlocked: save.unlocked,
  }),
  startEnd: (i) => startEnd(i),
  setShot: (shot) => { end.shot = P.clampShot({ ...end.shot, ...shot }); refreshHUD(); },
  release: () => release(),
  adjustAim, adjustPower, toggleCurl, sweep, cycleWeight,
  setWeight: (w) => { if (P.STONE_WEIGHTS[w]) { end.weight = w; refreshHUD(); } },
  showOverlay: (name) => showOverlay(name),
  levels: P.LEVELS,
};
