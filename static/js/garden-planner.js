/* garden-planner.js: the finca's garden plan in 3D. Data: data/finca_garden.yaml, in #garden-data.
 * A month slider grows the crops and moves each bed through its rotation. Visitors can move, add and
 * replant beds; their version stays in localStorage and never leaves the browser. */
import * as T from "./vendor/three-kit.min.js";

const D = JSON.parse(document.getElementById("garden-data").textContent), G = D.groups, KEY = "finca-garden-v1";
const $ = id => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const copy = o => JSON.parse(JSON.stringify(o)), BED_H = 0.3, CYCLE = 4;
const plan = Object.fromEntries(D.gardens.map(g => [g.key, g]));

/* ---------- the visitor's version ---------- */
let mine = {};
try { mine = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
function valid(list) { // anything odd in storage falls back to our plan
  return Array.isArray(list) && list.length <= 30 && list.every(b => b && typeof b.id === "string" && [b.x, b.z, b.w, b.l].every(Number.isFinite) && Array.isArray(b.plan) && b.plan.length === 4 && b.plan.every(k => Object.hasOwn(G, k)));
}
const bedsOf = k => valid(mine[k]) ? mine[k] : plan[k].beds;
function edit(fn) {
  if (!valid(mine[at])) mine[at] = copy(plan[at].beds);
  fn(mine[at]);
  try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch {}
}

/* ---------- small helpers ---------- */
let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * rnd();
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
const mats = {}, mat = (c, o) => mats[c] || (mats[c] = new T.MeshStandardMaterial({ color: c, roughness: .85, ...o }));
const geo = {
  leaf: new T.SphereGeometry(1, 7, 5).scale(1, .22, .45).translate(.9, 0, 0), ball: new T.SphereGeometry(1, 10, 8), blob: new T.IcosahedronGeometry(1, 1),
  stem: new T.CylinderGeometry(.5, .6, 1, 6).translate(0, .5, 0), pole: new T.CylinderGeometry(1, 1, 1, 10), cone: new T.ConeGeometry(1, 1, 6).translate(0, .5, 0), box: new T.BoxGeometry(1, 1, 1),
  frond: new T.BoxGeometry(1, .02, .26, 6, 1, 1).translate(.5, 0, 0)
};
{ const p = geo.frond.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + .55 * x - .95 * x * x); p.setZ(i, p.getZ(i) * (1.15 - x)); } geo.frond.computeVertexNormals(); }
function texture(base, marks, n, size, rep) { // soil, grass and wood chips, drawn rather than downloaded
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"); x.fillStyle = base; x.fillRect(0, 0, 256, 256); seed = 99;
  for (let i = 0; i < n; i++) { x.fillStyle = marks[Math.floor(rnd() * marks.length)]; x.save(); x.translate(rnd() * 256, rnd() * 256); x.rotate(rnd() * 6.3); x.fillRect(0, 0, size * between(.5, 1.6), size * .4); x.restore(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = T.SRGBColorSpace; return t;
}
/* Collects parts and draws each shape and color once, however many there are. */
class Parts {
  constructor() { this.m = new Map(); this.o = new T.Object3D(); }
  add(g, color, p, s, r = [0, 0, 0], order = "YXZ") {
    const k = g.uuid + color; if (!this.m.has(k)) this.m.set(k, { g, color, list: [] });
    this.o.position.set(...p); this.o.rotation.set(r[0], r[1], r[2], order); this.o.scale.set(...s); this.o.updateMatrix(); this.m.get(k).list.push(this.o.matrix.clone());
  }
  build() {
    const out = new T.Group();
    for (const { g, color, list } of this.m.values()) { const im = new T.InstancedMesh(g, mat(color), list.length); list.forEach((x, i) => im.setMatrixAt(i, x)); im.castShadow = im.receiveShadow = true; im.raycast = () => {}; out.add(im); }
    return out;
  }
}
const rosette = (P, x, y, z, n, size, up, color) => { const a = rnd() * 6; for (let i = 0; i < n; i++) P.add(geo.leaf, color, [x, y, z], [size, size, size], [0, a + i * 6.283 / n, up * between(.7, 1.3)]); };

/* ---------- crops: g is growth, 0 just sown to 1 ready to pick ---------- */
const CROPS = {
  fruit: { gap: .5, rows: 2, draw(P, x, y, z, g) {
    const h = .15 + 1.15 * g; P.add(geo.pole, "#c9ae6c", [x + .05, y + .75, z], [.012, 1.5, .012]); P.add(geo.stem, "#4d8a35", [x, y, z], [.03, h, .03]);
    for (let k = .12; k < h; k += .2) rosette(P, x, y + k, z, 4, .07 + .07 * g, .25, k % .4 < .2 ? "#3f7d2e" : "#55963c");
    if (g > .6) for (let i = 0; i < 6; i++) P.add(geo.ball, g > .8 ? "#dd3a26" : "#9fb13c", [x + between(-.13, .13), y + h * between(.25, .8), z + between(-.13, .13)], [.042, .042, .042]);
  } },
  pepper: { gap: .46, rows: 2, draw(P, x, y, z, g) {
    const h = .1 + .5 * g; P.add(geo.stem, "#5a8a3c", [x, y, z], [.025, h, .025]);
    for (const k of [.45, .75, 1]) rosette(P, x, y + h * k, z, 5, .06 + .07 * g, .35, "#2f7336");
    if (g > .6) for (let i = 0; i < 4; i++) P.add(geo.cone, i % 2 ? "#f2b01e" : "#d8342a", [x + between(-.13, .13), y + h * between(.6, .9), z + between(-.13, .13)], [.032, .11, .032], [Math.PI, 0, 0]);
  } },
  squash: { gap: .85, rows: 1, draw(P, x, y, z, g) {
    for (let i = 0; i < 9; i++) { const a = i * .7, r = (.12 + .3 * g) * (i % 2 ? 1 : .65), h = .1 + .3 * g * (i % 2 ? .8 : 1.15); P.add(geo.stem, "#7ba653", [x, y, z], [.02, Math.hypot(r, h), .02], [0, -a, -Math.atan2(r, h)]); P.add(geo.ball, i % 3 ? "#4b8a3a" : "#5f9f49", [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r], [.06 + .13 * g, .025, .06 + .12 * g], [.15, a, .1]); }
    if (g > .55) { P.add(geo.ball, "#f6b820", [x + .1, y + .16, z + .12], [.06, .05, .06]); for (let i = 0; i < 2; i++) P.add(geo.ball, "#2f5e25", [x + between(-.25, .25), y + .05, z + (i ? .3 : -.3)], [.16, .04, .04], [0, rnd() * 6, 0]); }
  } },
  beans: { gap: .27, rows: 4, draw(P, x, y, z, g) {
    const h = .08 + .34 * g, c = g > .85 ? "#93a044" : "#4f9440"; P.add(geo.stem, "#6b9a48", [x, y, z], [.02, h, .02]); rosette(P, x, y + h * .6, z, 4, .04 + .06 * g, .3, c); rosette(P, x, y + h, z, 4, .04 + .05 * g, .4, c);
    if (g > .55) for (let i = 0; i < 3; i++) P.add(geo.ball, "#b8456d", [x + between(-.09, .09), y + h * .55, z + between(-.09, .09)], [.012, .06, .012], [.3, 0, .2]);
  } },
  leaves: { gap: .29, rows: 4, draw(P, x, y, z, g, i, row) {
    const kind = row % 4; // lettuce, kale, red lettuce, cilantro
    if (kind === 1) { P.add(geo.stem, "#7a9a6a", [x, y, z], [.03, .05 + .28 * g, .03]); rosette(P, x, y + .04 + .24 * g, z, 7, .05 + .08 * g, .75, "#3c6e5a"); }
    else if (kind === 3) for (let k = 0; k < 3; k++) P.add(geo.blob, "#56a840", [x + between(-.05, .05), y + .04 + .1 * g, z + between(-.05, .05)], [.03 + .05 * g, .04 + .08 * g, .03 + .05 * g]);
    else { const c = kind ? "#9a4250" : "#8fd05a"; rosette(P, x, y + .02, z, 7, .03 + .07 * g, .45, c); rosette(P, x, y + .04, z, 5, .02 + .05 * g, .95, c); }
  } },
  roots: { gap: .19, rows: 5, draw(P, x, y, z, g, i, row) {
    const beet = row % 2; for (let k = 0; k < 4; k++) P.add(geo.cone, beet ? "#7d3a4d" : "#5cab3f", [x, y, z], [beet ? .022 : .016, .08 + .26 * g, beet ? .022 : .016], [0, k * 1.6 + i, .32]);
    if (g > .5) P.add(geo.ball, beet ? "#7b1f43" : "#ee7a1f", [x, y + .005, z], beet ? [.045, .04, .045] : [.026, .03, .026]);
  } },
  ginger: { gap: .36, rows: 3, draw(P, x, y, z, g) {
    for (let k = 0; k < 3; k++) { const h = (.1 + .75 * g) * between(.75, 1.1), a = rnd() * 6, t = .18; P.add(geo.stem, "#7fae4c", [x, y, z], [.018, h, .018], [0, a, -t]); for (let q = .35; q <= 1; q += .2) P.add(geo.leaf, "#5fa043", [x + Math.cos(a) * Math.sin(t) * h * q, y + h * q, z - Math.sin(a) * Math.sin(t) * h * q], [.1 * (.4 + g), .05, .06], [0, a + (q * 10 % 2 < 1 ? 0 : 3.14), .55]); }
  } }
};

/* ---------- scene ---------- */
const stage = $("p-stage");
let at = "main", chosen = null, month = 3, moving = false, playing = false, r = null, scene, cam, ctl, ground, world, views = new Map(), sun;
const phase = () => { const m = Math.min(month, 15.999), c = Math.floor(m / CYCLE); return { c, g: Math.min(1, Math.max(0, (m / CYCLE - c) / .8)) }; };
const growth = (b, { c, g }) => { // a crop that keeps the bed for several cycles keeps growing
  let a = c, z = c; if (b.plan[c] === "ginger") { while (a && b.plan[a - 1] === "ginger") a--; while (z < 3 && b.plan[z + 1] === "ginger") z++; } return a === z ? g : Math.min(1, (c - a + g) / (z - a + 1));
};

function crops(b, ph) {
  const P = new Parts(), C = CROPS[b.plan[ph.c]], g = growth(b, ph), long = Math.max(b.w, b.l) - .3, short = Math.min(b.w, b.l) - .26, turn = b.l > b.w;
  seed = hash(b.id + b.plan[ph.c]);
  const n = Math.max(1, Math.floor(long / C.gap)), y = BED_H - .03;
  for (let row = 0; row < C.rows; row++) for (let i = 0; i < n; i++) {
    const u = (i + .5) / n * long - long / 2 + between(-.02, .02), v = C.rows === 1 ? 0 : (row + .5) / C.rows * short - short / 2;
    C.draw(P, turn ? v : u, y, turn ? u : v, Math.max(.03, g * between(.9, 1.08)), i, row);
  }
  return P.build();
}
function bedView(b) {
  const v = new T.Group(), P = new Parts();
  for (let k = 0; k < 3; k++) { const y = .05 + k * .1; for (const s of [-1, 1]) { P.add(geo.pole, k % 2 ? "#c79f55" : "#d3ad62", [0, y, s * b.l / 2], [.05, b.w + .16, .05], [0, 0, Math.PI / 2]); P.add(geo.pole, k % 2 ? "#d3ad62" : "#c79f55", [s * b.w / 2, y, 0], [.05, b.l + .1, .05], [Math.PI / 2, 0, 0]); } }
  const soil = new T.Mesh(geo.box, soilMat); soil.scale.set(b.w - .06, BED_H - .04, b.l - .06); soil.position.y = (BED_H - .04) / 2; soil.receiveShadow = true;
  const hit = new T.Mesh(new T.BoxGeometry(b.w + .2, .9, b.l + .2), hidden); hit.position.y = .45; hit.userData.id = b.id;
  const ring = new T.Mesh(new T.BoxGeometry(b.w + .44, .03, b.l + .44), ringMat); ring.position.y = .02; ring.visible = false;
  v.add(P.build(), soil, hit, ring); v.position.set(b.x, 0, b.z); v.userData = { hit, ring, crop: null, key: "" };
  return v;
}
function drop(o) { o.traverse(x => { if (x.isInstancedMesh) x.dispose(); }); o.removeFromParent(); }
function grow() {
  if (!r) return; const ph = phase();
  for (const b of bedsOf(at)) {
    const v = views.get(b.id), key = b.plan[ph.c] + Math.round(growth(b, ph) * 24); if (!v || v.userData.key === key) continue;
    if (v.userData.crop) drop(v.userData.crop); v.userData.crop = crops(b, ph); v.userData.key = key; v.add(v.userData.crop);
  }
}
let soilMat, hidden, ringMat;
function palm(P, x, z, h) { let px = x; for (let i = 0; i < 9; i++) { px = x + .05 * i * i * .12; P.add(geo.pole, i % 2 ? "#8d7a62" : "#9c8970", [px, (i + .5) * h / 9, z], [.13 - i * .006, h / 9, .13 - i * .006]); } for (let i = 0; i < 13; i++) P.add(geo.frond, i % 2 ? "#4f8f3a" : "#3f7c32", [px, h, z], [2.5, 2.2, 1.7], [0, i * .483, i % 3 * .16]); }
function plantain(P, x, z, h) { P.add(geo.stem, "#9aa552", [x, 0, z], [.26, h, .26]); const a = rnd() * 6; for (let i = 0; i < 8; i++) P.add(geo.frond, i % 2 ? "#6fb043" : "#5b9c3b", [x, h * .96, z], [1.7, 1.7, 2.1], [0, a + i * .785, .2 + .35 * (i % 2)]); }
function tree(P, x, z, s) { P.add(geo.stem, "#6e5840", [x, 0, z], [.3 * s, 1.7 * s, .3 * s]); for (let i = 0; i < 7; i++) P.add(geo.blob, ["#2f6233", "#3b7439", "#47823c"][i % 3], [x + between(-.9, .9) * s, between(1.8, 3) * s, z + between(-.9, .9) * s], [between(.8, 1.15) * s, between(.65, .95) * s, between(.8, 1.15) * s], [rnd(), rnd() * 6, 0]); }

function build() {
  const g = plan[at], [W, L] = g.ground; views.clear(); if (world) { drop(world); } world = new T.Group(); scene.add(world);
  const chips = new T.Mesh(new T.PlaneGeometry(W - 2.6, L - 2).rotateX(-Math.PI / 2), chipMat); chips.position.y = .012; chips.receiveShadow = true; world.add(chips);
  const P = new Parts(); seed = hash(at);
  if (at === "main") { for (let z = -L / 2; z < L / 2; z += .42) for (let k = 0; k < 3; k++) P.add(geo.blob, ["#3f7a35", "#4d8a3c", "#5f9c44"][Math.floor(rnd() * 3)], [W / 2 + .7 + between(-.3, .3), .35 + k * .5, z], [.55, .48, .48], [rnd(), rnd() * 6, 0]); for (let i = 0; i < 14; i++) P.add(geo.blob, i % 2 ? "#8b8d86" : "#9da097", [-W / 2 + between(-1.6, .3), .08, between(-L / 2, L / 2)], [between(.15, .5), between(.12, .32), between(.15, .45)], [rnd(), rnd() * 6, 0]); }
  const far = Math.max(W, L) / 2;
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + between(-.07, .07); tree(P, Math.cos(a) * (far + between(9, 13)), Math.sin(a) * (far + between(9, 13)), between(1.2, 2.1)); }
  [[-1, -.95, 0], [-1, -.35, 1], [-1, .3, 1], [-1, .85, 0], [-.35, -1, 1], [.5, -1, 0], [1, at === "main" ? -1.25 : -.5, 0]].forEach(([a, b, p]) => { const x = a * (W / 2 + 2.6), z = b * (L / 2 + 2); p ? plantain(P, x, z, between(1.8, 2.5)) : palm(P, x, z, between(4.2, 5.6)); });
  world.add(P.build());
  for (const b of bedsOf(at)) { const v = bedView(b); views.set(b.id, v); world.add(v); }
  const S = far + 3; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S }); sun.shadow.camera.updateProjectionMatrix();
  const d = far * (stage.clientWidth < 600 ? 2.5 : 1.75) + 1; ctl.target.set(0, .3, 0); cam.position.set(d * .62, d * .62, d * .78); ctl.maxDistance = far * 3.2; grow(); marks();
}
const marks = () => views.forEach((v, id) => { v.userData.ring.visible = id === chosen; });
let chipMat;
function start() {
  const msg = stage.querySelector(".stage-msg");
  try { r = new T.WebGLRenderer({ antialias: true }); } catch { r = null; msg.textContent = "This browser can't show 3D. The beds and their rotation are listed below."; return; }
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  scene = new T.Scene(); scene.background = new T.Color("#bcd8e4"); scene.fog = new T.Fog("#bcd8e4", 30, 85); cam = new T.PerspectiveCamera(42, 1, .1, 200);
  sun = new T.DirectionalLight("#fff0d2", 2.7); sun.position.set(-13, 21, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .04; sun.shadow.camera.far = 60; scene.add(sun, new T.HemisphereLight("#dcefff", "#65794a", 1.7));
  soilMat = new T.MeshStandardMaterial({ map: texture("#3d2a1e", ["#2c1d14", "#4d3728", "#5d4533"], 1400, 5, 1), roughness: 1 }); chipMat = new T.MeshStandardMaterial({ map: texture("#8d6443", ["#a87a53", "#6f4b31", "#c0936a", "#7c573a"], 2600, 13, 5), roughness: 1 });
  hidden = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }); ringMat = new T.MeshBasicMaterial({ color: "#ffe14d" });
  ground = new T.Mesh(new T.CircleGeometry(70, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: texture("#6a9a45", ["#5f8d3d", "#78a94f", "#547f37", "#82b258"], 3400, 7, 34), roughness: 1 })); ground.receiveShadow = true; scene.add(ground);
  msg.remove(); const el = r.domElement; stage.prepend(el); el.tabIndex = 0; el.setAttribute("role", "img"); el.setAttribute("aria-label", "3D view of the garden. Use the bed buttons below to choose a bed.");
  const tip = document.createElement("p"); tip.className = "stage-tip"; tip.id = "p-tip"; stage.append(tip);
  el.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true }); // leave the page free to scroll
  ctl = new T.OrbitControls(cam, el); ctl.enableDamping = !calm; ctl.minDistance = 3; ctl.maxPolarAngle = 1.45; ctl.enablePan = false; pointer(el);
  const size = () => { r.setSize(stage.clientWidth, stage.clientHeight, false); cam.aspect = stage.clientWidth / stage.clientHeight; cam.updateProjectionMatrix(); }; size(); new ResizeObserver(size).observe(stage);
  let seen = true, last = 0; new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(stage);
  r.setAnimationLoop(t => { const dt = Math.min(.1, (t - last) / 1000); last = t; if (playing) { setMonth(month + dt * .8); if (month >= 16) play(false); } if (seen) { ctl.update(); r.render(scene, cam); } });
  build();
}

/* ---------- choosing and moving beds ---------- */
function pointer(el) {
  const ray = new T.Raycaster(), p = new T.Vector2(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0), q = new T.Vector3(); let held = null, down = null;
  const aim = e => { const b = el.getBoundingClientRect(); p.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(p, cam); };
  const under = () => ray.intersectObjects([...views.values()].map(v => v.userData.hit), false)[0]?.object.userData.id ?? null;
  el.addEventListener("pointerdown", e => {
    if (!e.isPrimary) { held = null; ctl.enabled = true; return; }
    down = [e.clientX, e.clientY]; aim(e); const id = moving ? under() : null; if (!id) return;
    choose(id); const b = bedsOf(at).find(x => x.id === id); if (!ray.ray.intersectPlane(floor, q)) return; held = { id, dx: b.x - q.x, dz: b.z - q.z, x: b.x, z: b.z, moved: false }; ctl.enabled = false; el.setPointerCapture(e.pointerId);
  }, { capture: true });
  el.addEventListener("pointermove", e => { if (!held || !e.isPrimary) return; aim(e); if (!ray.ray.intersectPlane(floor, q)) return; [held.x, held.z] = inside(q.x + held.dx, q.z + held.dz); held.moved = true; views.get(held.id).position.set(held.x, 0, held.z); });
  const up = e => { if (!e.isPrimary) return; if (held) { const h = held; held = null; ctl.enabled = true; if (h.moved) { edit(l => Object.assign(l.find(b => b.id === h.id), { x: h.x, z: h.z })); panel(); } } else if (e.type === "pointerup" && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { aim(e); const id = under(); if (id) choose(id); } down = null; };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  el.addEventListener("keydown", e => { const s = { ArrowLeft: [-.25, 0], ArrowRight: [.25, 0], ArrowUp: [0, -.25], ArrowDown: [0, .25] }[e.key]; if (moving && chosen && s) { e.preventDefault(); nudge(...s); } });
}
const inside = (x, z) => { const [W, L] = plan[at].ground, c = (v, m) => Math.round(Math.max(-m, Math.min(m, v)) * 20) / 20; return [c(x, W / 2), c(z, L / 2)]; };
function nudge(dx, dz) { edit(l => { const b = l.find(b => b.id === chosen); [b.x, b.z] = inside(b.x + dx, b.z + dz); views.get(chosen)?.position.set(b.x, 0, b.z); }); panel(); }
function choose(id) { chosen = id; marks(); panel(); }

/* ---------- controls ---------- */
const node = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const dot = k => { const i = node("i"); i.style.background = G[k].color; return i; };
function panel() {
  const beds = bedsOf(at), { c } = phase(), list = $("p-beds"), box = $("p-bed"), b = beds.find(x => x.id === chosen), focus = document.activeElement?.dataset?.k;
  $("p-name").textContent = plan[at].name; $("p-note").textContent = plan[at].note;
  list.replaceChildren(...beds.map(x => { const e = node("button", { type: "button", onclick: () => choose(x.id) }, dot(x.plan[c]), x.id); e.setAttribute("aria-pressed", x.id === chosen); e.setAttribute("aria-label", `Bed ${x.id}: ${G[x.plan[c]].name}`); e.dataset.k = "bed" + x.id; return e; }));
  $("p-reset").disabled = !Object.keys(mine).length;
  if (!b) { box.replaceChildren(node("h2", { textContent: "Pick a bed" }), node("p", { className: "fin-note", textContent: "Click one in the garden or use the buttons to see what grows there now and what follows it." })); }
  else {
    const kids = [node("h2", { textContent: `Bed ${b.id}` }), node("ol", { className: "plan-rot" }, ...b.plan.map((k, i) => node("li", { className: i === c ? "on" : "" }, dot(k), node("span", { textContent: i === c ? "Now" : `Months ${i * 4 + 1}–${i * 4 + 4}` }), i || !b.now ? G[k].name : b.now)))];
    if (moving) {
      const sel = node("select", { onchange: e => { edit(l => { const x = l.find(x => x.id === b.id); x.plan[c] = e.target.value; if (!c) delete x.now; }); grow(); panel(); } }, ...Object.entries(G).map(([k, g]) => node("option", { value: k, textContent: g.name, selected: k === b.plan[c] }))); sel.setAttribute("aria-label", "Crop growing now"); sel.dataset.k = "crop";
      const btn = (t, f, k, l) => { const e = node("button", { type: "button", textContent: t, onclick: f }); e.dataset.k = k; if (l) e.setAttribute("aria-label", l); return e; };
      kids.push(node("div", { className: "plan-edit" }, sel, btn("Turn", () => { edit(l => { const x = l.find(x => x.id === b.id); [x.w, x.l] = [x.l, x.w]; }); redraw(b.id); panel(); }, "turn"), btn("←", () => nudge(-.25, 0), "l", "Move left"), btn("→", () => nudge(.25, 0), "r", "Move right"), btn("↑", () => nudge(0, -.25), "u", "Move back"), btn("↓", () => nudge(0, .25), "d", "Move forward"), btn("Remove", () => { edit(l => l.splice(l.findIndex(x => x.id === b.id), 1)); redraw(b.id); chosen = null; panel(); }, "x")));
    }
    box.replaceChildren(...kids);
  }
  if (focus) document.querySelector(`#planner [data-k="${focus}"]`)?.focus({ preventScroll: true });
}
function redraw(id) { if (!r) return; const old = views.get(id), b = bedsOf(at).find(x => x.id === id); if (old) { drop(old); views.delete(id); } if (b) { const v = bedView(b); views.set(id, v); world.add(v); grow(); } marks(); }
let shown = -1;
function setMonth(m) { month = Math.max(0, Math.min(16, m)); $("p-month").value = month; const { c } = phase(), t = `Month ${Math.min(16, Math.floor(month) + 1)}, cycle ${c + 1} of 4`; $("p-when").textContent = t; $("p-month").setAttribute("aria-valuetext", t); grow(); if (c !== shown) { shown = c; panel(); } }
function play(on) { playing = on; if (on && month >= 16) setMonth(0); $("p-play").textContent = on ? "Pause" : "Play"; }
const tips = () => { const t = $("p-tip"); if (t) t.textContent = moving ? "Drag a bed to move it. Drag the grass to look around." : "Drag to look around, tap a bed, pinch or Ctrl + scroll to zoom"; };
function setMoving(on) { moving = on; $("p-move").setAttribute("aria-pressed", on); $("p-move").textContent = on ? "Done moving" : "Move beds"; stage.classList.toggle("moving", on); tips(); panel(); }

D.gardens.forEach(g => { const b = node("button", { type: "button", textContent: g.name, onclick: () => { at = g.key; chosen = null; document.querySelectorAll("#p-gardens button").forEach(x => x.setAttribute("aria-pressed", x === b)); if (r) build(); panel(); } }); b.setAttribute("aria-pressed", g.key === at); $("p-gardens").append(b); });
$("p-play").onclick = () => play(!playing); $("p-month").oninput = e => { play(false); setMonth(+e.target.value); };
$("p-move").onclick = () => setMoving(!moving);
$("p-add").onclick = () => {
  const beds = bedsOf(at); if (beds.length >= 30) return; let n = 1; while (beds.some(b => b.id === "New " + n)) n++;
  const [W, L] = plan[at].ground; let spot = [0, 0]; // the first free place, else the middle
  search: for (let z = -L / 2 + .7; z <= L / 2 - .7; z += .35) for (let x = -W / 2 + 1.8; x <= W / 2 - 1.8; x += .5) if (beds.every(b => Math.abs(b.x - x) > (b.w + 3) / 2 + .4 || Math.abs(b.z - z) > (b.l + 1.2) / 2 + .4)) { spot = [x, z]; break search; }
  edit(l => l.push({ id: "New " + n, x: spot[0], z: spot[1], w: 3, l: 1.2, plan: ["leaves", "roots", "fruit", "beans"] })); chosen = "New " + n; redraw(chosen); setMoving(true);
};
$("p-reset").onclick = () => { if (!confirm("Go back to our plan? This clears the changes you made in all three gardens.")) return; mine = {}; try { localStorage.removeItem(KEY); } catch {} chosen = null; if (r) build(); setMoving(false); };
start(); tips(); setMonth(month); panel(); stage.dataset.ready = r ? "1" : "0";
