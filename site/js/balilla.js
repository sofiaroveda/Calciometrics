// The calcio balilla (table football) table on the Matches page, drawn in 3D with three.js.
// Everything is built here from simple shapes and the clubs' shirt colours: no model files, logos or crests.
//
//   const table = await createTable(stage, "Bologna", "Juventus");
//   await table.play(1, 2, (home, away) => ...);  // acts out a 1–2, calling back after each goal
//
// It only draws while something moves, and stops when it is off screen or the tab is hidden.

import { KITS } from "./teams.js";

const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// The table, in its own units: 12 long, 6.8 wide, like a real one
const HALF_L = 6, HALF_W = 3.4, GOAL = 1.05, WALL = 0.62, ROD_Y = 1.3;
// The eight rods from the home goal to the away goal: keeper, 2 defenders, 5 midfielders, 3 forwards each
const RODS = [["home", 1], ["home", 2], ["away", 3], ["home", 5], ["away", 5], ["home", 3], ["away", 2], ["away", 1]]
  .map(([side, men], i) => ({ side, men, x: -5.35 + (i * 10.7) / 7, gap: { 1: 0, 2: 2.3, 3: 1.75, 5: 1.12 }[men] }));

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Both kits; when they look alike (Bologna v Genoa) the away side wears white with its own trim. */
function kitsFor(home, away) {
  const plain = { pattern: "plain", base: "#9a9a9a", detail: "#d0d0d0" };
  const [h, a] = [KITS[home] ?? plain, KITS[away] ?? plain];
  const far = (x, y) => Math.hypot(...rgb(x).map((v, i) => v - rgb(y)[i])) > 70;
  if (far(h.base, a.base) || far(h.detail, a.detail)) return [h, a];
  return [h, { pattern: "trim", base: "#f4f4ef", detail: a.base }];
}

/** One side of a shirt as a picture, to wrap round a player. */
function shirtCanvas({ pattern, base, detail }) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
  box(0, 0, 128, 128, base);
  if (pattern === "stripes") [16, 56, 96].forEach((x) => box(x, 0, 18, 128, detail));
  if (pattern === "halves") box(64, 0, 64, 128, detail);
  if (pattern === "plain") box(0, 0, 128, 12, detail);
  if (pattern === "trim") { box(0, 0, 128, 14, detail); box(0, 114, 128, 14, detail); }
  if (pattern === "cross") { box(52, 0, 24, 128, detail); box(0, 44, 128, 24, detail); }
  if (pattern === "band") { box(0, 48, 128, 32, detail); box(0, 58, 128, 12, "#c8102e"); }
  return c;
}

/** The playing surface: green baize with the pitch lines. */
function pitchCanvas() {
  const c = document.createElement("canvas");
  c.width = 1200; c.height = 680;
  const g = c.getContext("2d");
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "#2f7a4d" : "#2b7147"; g.fillRect(i * 100, 0, 100, 680); }
  g.strokeStyle = "rgba(255,255,255,.82)"; g.fillStyle = g.strokeStyle; g.lineWidth = 6;
  g.strokeRect(14, 14, 1172, 652);
  g.beginPath(); g.moveTo(600, 14); g.lineTo(600, 666); g.stroke();
  g.beginPath(); g.arc(600, 340, 92, 0, 7); g.stroke();
  g.beginPath(); g.arc(600, 340, 9, 0, 7); g.fill();
  for (const x of [14, 1186]) {
    const d = x < 600 ? 1 : -1;
    g.strokeRect(x, 160, 165 * d, 360);
    g.strokeRect(x, 245, 62 * d, 190);
    g.beginPath(); g.arc(x + 118 * d, 340, 80, d > 0 ? -0.93 : Math.PI - 0.93, d > 0 ? 0.93 : Math.PI + 0.93); g.stroke();
  }
  return c;
}

/** Varnished wood for the cabinet: fine streaks along the grain. */
function woodCanvas() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#8a5529"; g.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${i % 3 ? "52,26,8" : "214,150,88"},${0.05 + ((i * 37) % 11) / 90})`;
    g.fillRect((i * 97) % 380, (i * 23) % 64, 130 + ((i * 53) % 260), 1 + (i % 2));
  }
  return c;
}

/** The ball: white with twelve black patches, one at each corner of an icosahedron. */
function ballCanvas() {
  const f = (1 + Math.sqrt(5)) / 2, n = Math.hypot(1, f), spots = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) spots.push([0, a, b], [a, b, 0], [b, 0, a]);
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const g = c.getContext("2d"), img = g.createImageData(256, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const t = ((y + 0.5) / 128) * Math.PI, p = ((x + 0.5) / 256) * 2 * Math.PI;
    const v = [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)];
    const near = Math.max(...spots.map((s) => (s[0] * v[0] + s[1] * v[1] + s[2] * v[2]) / n));
    img.data.set(near > 0.935 ? [24, 26, 28, 255] : [246, 246, 240, 255], (y * 256 + x) * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Builds the table inside `stage` (a sized element). Throws if 3D isn't available. */
export async function createTable(stage, home, away) {
  const T = await import(THREE_URL);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true"); // the score is written in text beside it
  stage.append(canvas);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 100);
  scene.add(new T.HemisphereLight("#eef6ff", "#23382b", 1.7));
  const lamp = new T.DirectionalLight("#fff1d6", 3.1); // the lamp over the table in the bar
  lamp.position.set(-4, 11, 5);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.radius = 4;
  lamp.shadow.bias = -0.0006;
  Object.assign(lamp.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 1, far: 24 });
  scene.add(lamp);

  const texture = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const paint = (color, roughness = 0.45, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const block = (w, h, d, material, parent, x, y, z) => mesh(new T.BoxGeometry(w, h, d), material, parent, x, y, z);

  /* ----- The cabinet ----- */
  const wood = new T.MeshStandardMaterial({ map: texture(woodCanvas()), roughness: 0.38 });
  const dark = paint("#0c1210", 0.9);
  const floor = mesh(new T.PlaneGeometry(HALF_L * 2, HALF_W * 2), new T.MeshStandardMaterial({ map: texture(pitchCanvas()), roughness: 0.85 }), scene);
  floor.rotation.x = -Math.PI / 2;
  block(HALF_L * 2 + 0.9, 0.5, HALF_W * 2 + 0.6, wood, scene, 0, -0.26, 0);
  for (const s of [-1, 1]) {
    block(HALF_L * 2 + 0.9, WALL, 0.3, wood, scene, 0, WALL / 2, s * (HALF_W + 0.15));
    const w = HALF_W - GOAL;
    for (const e of [-1, 1]) block(0.45, WALL, w, wood, scene, s * (HALF_L + 0.225), WALL / 2, e * (GOAL + w / 2));
    block(0.4, 0.02, GOAL * 2, dark, scene, s * (HALF_L + 0.2), 0.012, 0); // the goal mouth
    block(0.05, WALL, GOAL * 2, dark, scene, s * (HALF_L + 0.43), WALL / 2, 0);
  }

  /* ----- Players and rods ----- */
  const kits = kitsFor(home, away);
  const steel = paint("#d5dade", 0.22, 0.85), grip = paint("#17191b", 0.5), skin = paint("#d9a47c", 0.5), hair = paint("#2b1c14", 0.6);
  const looks = kits.map((kit) => {
    const [r, g, b] = rgb(kit.base);
    const shirt = new T.MeshStandardMaterial({ map: texture(shirtCanvas(kit)), roughness: 0.35 });
    // Dark shirts get light shorts and light shirts dark ones, so the figures read against the pitch
    return { shirt, sleeve: paint(kit.pattern === "trim" ? kit.detail : kit.base, 0.4), shorts: paint(r + g + b > 380 ? "#1b1e21" : "#f2f2ec", 0.45) };
  });
  const shape = {
    body: new T.BoxGeometry(0.3, 0.66, 0.6), arm: new T.BoxGeometry(0.22, 0.44, 0.13), shorts: new T.BoxGeometry(0.31, 0.26, 0.56),
    legs: new T.CylinderGeometry(0.17, 0.13, 0.42, 12), foot: new T.BoxGeometry(0.3, 0.24, 0.4),
    head: new T.SphereGeometry(0.21, 20, 16), hair: new T.SphereGeometry(0.222, 20, 10, 0, Math.PI * 2, 0, 1.25),
  };
  for (const rod of RODS) {
    const mine = rod.side === "home" ? 1 : -1; // home handles are on our side of the table, away handles opposite
    const look = looks[rod.side === "home" ? 0 : 1];
    const g = (rod.group = new T.Group());
    g.position.set(rod.x, ROD_Y, 0);
    scene.add(g);
    const bar = mesh(new T.CylinderGeometry(0.065, 0.065, 9.6, 12), steel, g, 0, 0, mine * 0.55);
    bar.rotation.x = Math.PI / 2;
    const handle = mesh(new T.CylinderGeometry(0.15, 0.17, 0.95, 16), grip, g, 0, 0, mine * 5.4);
    handle.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) block(0.2, ROD_Y - WALL + 0.12, 0.22, steel, scene, rod.x, (ROD_Y + WALL) / 2 - 0.02, s * (HALF_W + 0.15));
    // Each body part is drawn once for the whole rod, which keeps it light enough for phones
    const parts = [
      [shape.body, look.shirt, 0, 0, 0], [shape.arm, look.sleeve, 0, 0.09, -0.35], [shape.arm, look.sleeve, 0, 0.09, 0.35],
      [shape.shorts, look.shorts, 0, -0.44, 0], [shape.legs, skin, 0, -0.76, 0], [shape.foot, grip, 0.03, -1.08, 0],
      [shape.head, skin, 0, 0.54, 0], [shape.hair, hair, -0.015, 0.56, 0],
    ];
    for (const [geometry, material, x, y, z] of parts) {
      const row = new T.InstancedMesh(geometry, material, rod.men);
      row.castShadow = row.receiveShadow = true;
      for (let i = 0; i < rod.men; i++) {
        // Each side faces the other goal
        const at = new T.Matrix4().makeRotationY(mine > 0 ? 0 : Math.PI);
        at.setPosition(x * mine, y, z * mine + (i - (rod.men - 1) / 2) * rod.gap);
        row.setMatrixAt(i, at);
      }
      g.add(row);
    }
    rod.slide = 0; rod.angle = 0; rod.spin = null;
  }

  /* ----- The scoring beads along the far side, as on the real thing ----- */
  const beads = { home: [], away: [] };
  const beadBar = mesh(new T.CylinderGeometry(0.035, 0.035, 11.6, 8), steel, scene, 0, WALL + 0.28, -HALF_W - 0.55);
  beadBar.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) block(0.12, 0.5, 0.12, steel, scene, s * 5.8, WALL + 0.05, -HALF_W - 0.5);
  for (const [side, s, kit] of [["home", -1, kits[0]], ["away", 1, kits[1]]]) {
    const colour = [kit.base, kit.detail].sort((a, b) => Math.max(...rgb(b)) - Math.min(...rgb(b)) - (Math.max(...rgb(a)) - Math.min(...rgb(a))))[0];
    for (let i = 0; i < 6; i++) {
      const b = mesh(new T.SphereGeometry(0.15, 16, 12), paint(colour, 0.3), scene, 0, WALL + 0.28, -HALF_W - 0.55);
      b.userData = { parked: s * (5.5 - i * 0.31), scored: s * (0.35 + (5 - i) * 0.31) };
      b.position.x = b.userData.parked;
      beads[side].push(b);
    }
  }
  const score = { home: 0, away: 0 };

  const ball = mesh(new T.SphereGeometry(0.2, 32, 24), new T.MeshStandardMaterial({ map: texture(ballCanvas()), roughness: 0.4 }), scene, 0, 0.2, 0);

  /* ----- Camera: always far enough back to fit the whole table ----- */
  const view = { x: 0, target: 0 };
  // The outline of everything that must stay in the picture: the cabinet, and each rod's two ends
  const outline = [-1, 1].flatMap((x) => [-1, 1].map((z) => new T.Vector3(x * 6.45, -0.5, z * 3.7)))
    .concat(RODS.flatMap(({ x, side }) => { const m = side === "home" ? 1 : -1; return [new T.Vector3(x, ROD_Y, m * 6), new T.Vector3(x, ROD_Y + 0.8, m * -3.4)]; }));
  function aim() {
    const dir = new T.Vector3(-0.16 + view.x * 0.16, 0.92, 1).normalize();
    const look = new T.Vector3(0, 0.3, 0);
    let d = 20;
    for (let i = 0; i < 6; i++) {
      camera.position.copy(look).addScaledVector(dir, d);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      const seenAt = outline.map((c) => c.clone().project(camera));
      const [xs, ys] = [seenAt.map((c) => c.x), seenAt.map((c) => c.y)];
      const [l, r, b, t] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      // Centre it, then move closer or further until it just fits
      const half = d * Math.tan((camera.fov * Math.PI) / 360);
      const [right, up] = [new T.Vector3(), new T.Vector3()];
      camera.matrixWorld.extractBasis(right, up, new T.Vector3());
      look.addScaledVector(right, ((l + r) / 2) * half * camera.aspect).addScaledVector(up, ((b + t) / 2) * half);
      d *= Math.max((r - l) / 2, (t - b) / 2) / 0.97;
    }
    camera.position.copy(look).addScaledVector(dir, d);
    camera.lookAt(look);
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = stage;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, w < 500 ? 1.75 : 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    aim();
    wake();
  }

  /* ----- The loop: runs only while something moves and the table can be seen ----- */
  let frame = 0, last = 0, seen = true, busy = false;
  function wake() { if (!frame && seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  let step = null; // the current move of the ball: (seconds) => void

  function tick(now) {
    frame = 0;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    let moving = busy;
    step?.(dt);

    for (const rod of RODS) {
      // Slide so the nearest player lines up with the ball, as a person holding the rod would
      const room = HALF_W - 0.35 - ((rod.men - 1) / 2) * rod.gap;
      let want = 0;
      if (busy) {
        const spots = Array.from({ length: rod.men }, (_, i) => (i - (rod.men - 1) / 2) * rod.gap);
        const off = spots.map((z) => ball.position.z - z).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
        want = clamp(off, -room, room);
      }
      const move = (want - rod.slide) * Math.min(1, dt * (rod.men === 1 ? 3.2 : 8));
      rod.slide += move;
      if (rod.spin) {
        rod.spin.t += dt / rod.spin.time;
        const t = Math.min(rod.spin.t, 1);
        // Pull back a little, then whip through
        rod.angle = rod.spin.dir * (t < 0.25 ? -0.7 * (t / 0.25) : -0.7 + (rod.spin.turn + 0.7) * (1 - (1 - (t - 0.25) / 0.75) ** 3));
        if (t >= 1) { rod.spin = null; rod.angle = 0; }
        moving = true;
      }
      if (Math.abs(move) > 0.0005) moving = true;
      rod.group.position.z = rod.slide;
      rod.group.rotation.z = rod.angle;
    }
    for (const side of ["home", "away"]) beads[side].forEach((b, i) => {
      const x = 6 - i <= score[side] ? b.userData.scored : b.userData.parked;
      const d = (x - b.position.x) * Math.min(1, dt * 9);
      if (Math.abs(d) > 0.0005) moving = true;
      b.position.x += d;
    });
    const turn = (view.target - view.x) * Math.min(1, dt * 4);
    if (Math.abs(turn) > 0.0003) { view.x += turn; aim(); moving = true; }

    renderer.render(scene, camera);
    if (moving) wake();
  }

  /** Kick: the rod swings towards the goal it attacks. */
  function kick(rod, turn = Math.PI * 2, time = 0.5) {
    if (reduced) return;
    rod.spin = { t: 0, time, turn, dir: rod.side === "home" ? 1 : -1 };
    wake();
  }

  /** Rolls the ball to a point; settles when it arrives (or after a safety limit, if the page is hidden). */
  function roll(x, z, time, y = 0.2) {
    return new Promise((done) => {
      const from = ball.position.clone();
      let t = 0;
      const end = () => { clearTimeout(limit); step = null; ball.position.set(x, y, z); done(); };
      const limit = setTimeout(end, time * 1000 + 1500);
      step = (dt) => {
        const before = ball.position.clone();
        t = Math.min(1, t + dt / time);
        const e = 1 - (1 - t) ** 1.7;
        ball.position.set(from.x + (x - from.x) * e, from.y + (y - from.y) * t, from.z + (z - from.z) * e);
        const d = ball.position.clone().sub(before);
        ball.rotateOnWorldAxis(new T.Vector3(d.z, 0, -d.x).normalize(), Math.hypot(d.x, d.z) / 0.2);
        if (t >= 1) end();
      };
      wake();
    });
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const wide = (spread) => (Math.random() * 2 - 1) * spread;

  /** One attack: midfield to a forward, then a shot that goes in, or is stopped by the keeper. */
  async function attack(side, scores, pace) {
    const sign = side === "home" ? 1 : -1;
    const [mid, forward] = side === "home" ? [RODS[3], RODS[5]] : [RODS[4], RODS[2]];
    await roll(mid.x + sign * 0.3, wide(2.4), 0.34 * pace);
    kick(mid);
    await roll(forward.x + sign * 0.3, wide(2.2), 0.36 * pace);
    kick(forward);
    if (scores) {
      await roll(sign * (HALF_L + 0.22), wide(GOAL - 0.3), 0.26 * pace);
      return;
    }
    const keeper = side === "home" ? RODS[7] : RODS[0];
    await roll(keeper.x - sign * 0.35, wide(0.7), 0.3 * pace);
    kick(keeper);
    await roll(sign * 1.6, wide(2.4), 0.45 * pace);
  }

  /** Acts out a score, goals in a random order, calling `onGoal(home, away)` after each. */
  async function play(h, a, onGoal) {
    if (busy) return;
    score.home = score.away = 0;
    if (reduced) { show(h, a); onGoal(h, a); return; }
    busy = true;
    try {
      const goals = [...Array(h).fill("home"), ...Array(a).fill("away")];
      for (let i = goals.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [goals[i], goals[j]] = [goals[j], goals[i]]; }
      const pace = goals.length > 4 ? 0.65 : 1;
      if (goals.length < 2) await attack(Math.random() < 0.5 ? "home" : "away", false, pace);
      for (const side of goals) {
        await attack(side, true, pace);
        score[side]++;
        onGoal(score.home, score.away);
        await pause(260 * pace);
        ball.position.set(0, 0.2, 0);
      }
      await roll(0, 0, 0.3);
    } finally { busy = false; wake(); }
  }
  /** Sets the beads to a score without playing anything: the real result, after full time. */
  function show(h, a) { score.home = h; score.away = a; snap(); }
  /** With motion switched off, the beads jump straight to the score. */
  function snap() {
    for (const side of ["home", "away"]) beads[side].forEach((b, i) => { b.position.x = 6 - i <= score[side] ? b.userData.scored : b.userData.parked; });
    wake();
  }

  /* ----- Touching the table: press a rod to spin it, move the mouse to look round ----- */
  const ray = new T.Raycaster();
  canvas.addEventListener("click", (event) => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
    const at = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -1), new T.Vector3());
    if (!at) return;
    const rod = RODS.reduce((p, q) => (Math.abs(q.x - at.x) < Math.abs(p.x - at.x) ? q : p));
    kick(rod, Math.PI * 4, 0.9);
  });
  if (!reduced && matchMedia("(hover: hover)").matches) {
    stage.addEventListener("pointermove", (event) => {
      const box = stage.getBoundingClientRect();
      view.target = ((event.clientX - box.left) / box.width) * 2 - 1;
      wake();
    }, { passive: true });
    stage.addEventListener("pointerleave", () => { view.target = 0; wake(); });
  }

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(stage);
  document.addEventListener("visibilitychange", wake);
  resize();
  return { play, show, get busy() { return busy; } };
}
