/* home-globe.js: the globe on the home page. Land is drawn as evenly spaced dots, lit by where the
 * Sun really is right now. Places from the site sit on it as markers; neighbours share one.
 * Without WebGL the page still works: the same places are listed as plain links below the globe. */
import * as T from "./vendor/three-kit.min.js";
import { cluster, evenPoints, toVector } from "./lib/geo.js";
import { skyState, subsolar } from "./lib/sun.js";

const RAD = Math.PI / 180, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = id => document.getElementById(id), stage = $("globe"), card = $("globe-card"), tip = $("globe-tip");
const data = JSON.parse($("globe-data").textContent), tint = Object.fromEntries(data.kinds.map(k => [k.key, k.color]));
const NOW = { day: "Daylight there now", twilight: "Twilight there now", dark: "Dark there now" };
const node = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/* ---------- a line of live text, which needs no 3D ---------- */
function live() {
  const sites = data.places.filter(p => p.sky), dark = sites.filter(p => skyState(p.lat, p.lon, Date.now()) === "dark").length;
  $("globe-live").textContent = dark ? `Right now it is fully dark at ${dark} of the ${sites.length} observatories I use.` : `Right now the Sun is up, or nearly, at all ${sites.length} observatories I use.`;
}
live(); setInterval(live, 60000);

/* ---------- shaders: everything is lit in the globe's own space, so turning it keeps the Sun honest ---------- */
const LAND = {
  vertex: `uniform vec3 sun; uniform float scale, grow; varying float lit, facing;
    void main() { vec3 n = normalize(position); lit = dot(n, sun);
      vec4 mv = modelViewMatrix * vec4(position, 1.); facing = dot(normalize(normalMatrix * n), normalize(-mv.xyz));
      gl_PointSize = scale * grow / -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragment: `varying float lit, facing;
    void main() { float d = length(gl_PointCoord - .5); if (d > .5) discard;
      float day = smoothstep(-.14, .2, lit), edge = 1. - abs(day * 2. - 1.);
      vec3 c = mix(vec3(.17, .3, .52), vec3(.66, .93, .8), day); c = mix(c, vec3(1., .66, .36), edge * .55);
      gl_FragColor = vec4(c, smoothstep(.02, .3, facing) * (1. - smoothstep(.32, .5, d)) * mix(.6, 1., day)); }`
};
const SEA = {
  vertex: `uniform vec3 sun; varying float lit, rim;
    void main() { lit = dot(normalize(position), sun); vec4 mv = modelViewMatrix * vec4(position, 1.);
      rim = 1. - max(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)), 0.); gl_Position = projectionMatrix * mv; }`,
  fragment: `varying float lit, rim;
    void main() { vec3 c = mix(vec3(.012, .022, .05), vec3(.03, .095, .2), smoothstep(-.25, .45, lit));
      gl_FragColor = vec4(c + vec3(.16, .4, .85) * pow(rim, 3.) * .6, 1.); }`
};
const AIR = {
  vertex: `varying float glow; void main() { glow = pow(clamp(-normalize(normalMatrix * normal).z / .5, 0., 1.), 2.4); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragment: `varying float glow; void main() { gl_FragColor = vec4(vec3(.25, .55, 1.) * glow, glow * .9); }`
};

/** Draws the land outlines flat, then keeps the evenly spaced points that fall on land. */
async function landPoints(url) {
  const world = await (await fetch(url)).json(), W = 1024, H = 512;
  const x = Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff"; x.beginPath();
  for (const polygon of world.land.coordinates) for (const ring of polygon) { ring.forEach(([lon, lat], i) => x[i ? "lineTo" : "moveTo"]((lon + 180) / 360 * W, (90 - lat) / 180 * H)); x.closePath(); }
  x.fill("evenodd");
  const px = x.getImageData(0, 0, W, H).data, out = [];
  for (const [lat, lon] of evenPoints(46000)) if (px[(Math.min(H - 1, Math.floor((90 - lat) / 180 * H)) * W + Math.min(W - 1, Math.floor((lon + 180) / 360 * W))) * 4] > 127) out.push(...toVector(lat, lon));
  return out;
}

function start() {
  let r;
  try { r = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch {
    // No 3D here: drop the controls that need the globe and open the plain list of places instead.
    stage.classList.add("no-gl");
    document.getElementById("globe-kinds").hidden = true;
    document.querySelector(".hero-hint").hidden = true;
    const list = document.querySelector("details.places"); if (list) list.open = true;
    return;
  }
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const el = r.domElement, scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 200), globe = new T.Group(), marks = new T.Group();
  const sun = { value: new T.Vector3(1, 0, 0) }, scale = { value: 1 }, grow = { value: calm ? 1 : 0 };
  const placeSun = () => { const [lon, lat] = subsolar(Date.now()); sun.value.set(...toVector(lat, lon)); };
  placeSun(); setInterval(placeSun, 30000);

  const sea = new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.ShaderMaterial({ uniforms: { sun }, vertexShader: SEA.vertex, fragmentShader: SEA.fragment }));
  const air = new T.Mesh(new T.SphereGeometry(1.2, 64, 48), new T.ShaderMaterial({ vertexShader: AIR.vertex, fragmentShader: AIR.fragment, side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
  globe.add(sea, marks); scene.add(globe, air);
  landPoints(stage.dataset.world).then(points => {
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    const land = new T.Points(g, new T.ShaderMaterial({ uniforms: { sun, scale, grow }, vertexShader: LAND.vertex, fragmentShader: LAND.fragment, transparent: true, depthWrite: false }));
    land.scale.setScalar(1.003); globe.add(land); born = performance.now();
  }).catch(() => {}); // without land the markers still work
  { // a few faint stars that stay put while the globe turns
    const p = []; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 700; i++) { const v = toVector(Math.asin(rnd() * 2 - 1) / RAD, rnd() * 360); p.push(v[0] * 60, v[1] * 60, v[2] * 60 - 40); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    scene.add(new T.Points(g, new T.ShaderMaterial({ vertexShader: `void main() { gl_PointSize = 1.6 + fract(position.x * 7.) * 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.75, .85, 1.), (1. - smoothstep(.1, .5, d)) * .55); }`, transparent: true, depthWrite: false })));
  }

  /* ---------- view: yaw and pitch of the globe, and how far the camera stands back ---------- */
  let yaw = -(-72 + 90) * RAD, pitch = 12 * RAD, spinY = 0, spinP = 0, home = 5, zoom = 1, fly = null, drag = null, born = 0, seen = true, busy = 0;
  let kind = "all", groups = [], chosen = null, hover = null;
  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    r.setSize(w, h, false); cam.aspect = w / h;
    const wide = w / h > 1.25, half = Math.tan(cam.fov / 2 * RAD);
    home = 1.16 / ((wide ? .8 : .9) * half);                                  // the globe and its glow fill most of the height…
    const room = (wide ? .56 : .96) * home * half * cam.aspect; if (room < 1.16) home *= 1.16 / room; // …unless the width is tighter
    if (wide) cam.setViewOffset(w, h, -w * .2, 0, w, h); else cam.clearViewOffset();  // on a wide screen the globe sits to the right of the words
    cam.updateProjectionMatrix(); scale.value = .0125 * r.getPixelRatio() * h / (2 * half);
  }
  const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  function flyTo(lat, lon, closer) {
    const y = -(lon + 90) * RAD, p = Math.max(-1, Math.min(1, lat * RAD * .85)), dy = ((y - yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    if (calm) { yaw += dy; pitch = p; zoom = closer; return; }
    fly = { t: performance.now(), y0: yaw, dy, p0: pitch, dp: p - pitch, z0: zoom, dz: closer - zoom };
  }

  /* ---------- markers ---------- */
  const disc = new T.CircleGeometry(1, 28), ring = new T.RingGeometry(.86, 1, 40), out = new T.Vector3(0, 0, 1), v = new T.Vector3();
  function mark() {
    marks.clear(); chosen = hover = null;
    groups = cluster(data.places.filter(p => kind === "all" || p.kind === kind));
    groups.forEach((g, i) => {
      const kinds = new Set(g.places.map(p => p.kind)), c = kinds.size === 1 ? tint[g.places[0].kind] : "#ffffff", size = .017 + Math.log(g.places.length) * .006;
      g.n = new T.Vector3(...toVector(g.lat, g.lon)); g.at = i * .37 % 1;
      const part = (geo, opacity, k, lift) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c, transparent: true, opacity, depthWrite: false })); m.position.copy(g.n).multiplyScalar(lift); m.quaternion.setFromUnitVectors(out, g.n); m.scale.setScalar(size * k); marks.add(m); return m; };
      g.size = size; g.halo = part(disc, .22, 2, 1.006); g.dot = part(disc, 1, 1, 1.008); g.ring = part(ring, .5, 1.7, 1.007);
    });
  }
  function screen(g) { // where a marker is on the canvas, or null when it is round the back
    v.copy(g.n).applyQuaternion(globe.quaternion); if (v.z * cam.position.z < 1.08) return null; // past the edge as the camera sees it
    v.project(cam); return [(v.x + 1) / 2 * el.clientWidth, (1 - v.y) / 2 * el.clientHeight];
  }
  function under(ev) {
    const b = el.getBoundingClientRect(); let best = null, near = 26;
    for (const g of groups) { const s = screen(g); if (!s) continue; const d = Math.hypot(s[0] - (ev.clientX - b.left), s[1] - (ev.clientY - b.top)); if (d < near) { near = d; best = g; } }
    return best;
  }
  const named = g => g.places.length === 1 ? g.places[0].title : `${g.places.length} places`;

  /* ---------- the card for a chosen marker ---------- */
  function choose(g, moveFocus) {
    chosen = g; hover = null; tip.hidden = true;
    if (!g) { card.hidden = true; if (zoom !== 1) fly = calm ? (zoom = 1, null) : { t: performance.now(), y0: yaw, dy: 0, p0: pitch, dp: 0, z0: zoom, dz: 1 - zoom }; return; }
    flyTo(g.lat, g.lon, .9);
    const close = node("button", { type: "button", className: "globe-close", textContent: "×", onclick: () => { choose(null); stage.focus({ preventScroll: true }); } }); close.setAttribute("aria-label", "Close");
    card.replaceChildren(close,
      node("p", { className: "globe-where" }, g.places.length > 1 ? `${g.places.length} places · ` : "", g.places[0].where, node("span", { textContent: NOW[skyState(g.lat, g.lon, Date.now())] })),
      node("ul", {}, ...g.places.map(p => { const i = node("i"); i.style.background = tint[p.kind]; return node("li", {}, node("a", { href: p.url }, i, node("strong", { textContent: p.title }), node("span", { textContent: p.text || p.where }))); })));
    card.hidden = false; if (moveFocus) card.querySelector("a").focus({ preventScroll: true });
  }

  /* ---------- pointer and keys ---------- */
  el.addEventListener("pointerdown", ev => { if (!ev.isPrimary) return; drag = { x: ev.clientX, y: ev.clientY, moved: 0 }; fly = null; spinY = spinP = 0; el.setPointerCapture(ev.pointerId); stage.classList.add("held"); });
  el.addEventListener("pointermove", ev => {
    if (!drag) { if (ev.pointerType !== "mouse") return; const g = under(ev); hover = g; el.style.cursor = g ? "pointer" : ""; tip.hidden = !g; if (g) { const s = screen(g); tip.textContent = named(g); tip.style.transform = `translate(${s[0]}px, ${s[1]}px)`; } return; }
    const k = .0052 * zoom * 900 / Math.max(520, el.clientHeight), dx = (ev.clientX - drag.x) * k, dy = (ev.clientY - drag.y) * k;
    drag.moved += Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y); drag.x = ev.clientX; drag.y = ev.clientY;
    yaw += dx; pitch += dy; spinY = dx; spinP = dy; busy = performance.now();
  });
  const drop = ev => { if (!drag) return; const tap = drag.moved < 6 && ev.type === "pointerup"; drag = null; stage.classList.remove("held"); if (tap) { const g = under(ev); if (g || chosen) choose(g === chosen ? null : g); } };
  el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop);
  el.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; });
  stage.addEventListener("keydown", ev => {
    const step = { ArrowLeft: [.16, 0], ArrowRight: [-.16, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[ev.key];
    if (step && ev.target === stage) { ev.preventDefault(); fly = null; yaw += step[0]; pitch += step[1]; busy = performance.now(); }
    if (ev.key === "Escape" && chosen) { choose(null); stage.focus({ preventScroll: true }); }
  });
  $("globe-kinds").addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    kind = b.dataset.kind; for (const x of $("globe-kinds").children) x.setAttribute("aria-pressed", x === b);
    card.hidden = true; mark(); busy = performance.now();
    if (kind !== "all") choose(groups.reduce((a, g) => g.places.length > a.places.length ? g : a)); else choose(null); // go to where most of that kind are
  });

  /* ---------- each frame ---------- */
  let last = 0;
  function frame(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t; if (!seen) return;
    if (fly) { const k = Math.min(1, (t - fly.t) / 1300), e = ease(k); yaw = fly.y0 + fly.dy * e; pitch = fly.p0 + fly.dp * e; zoom = fly.z0 + fly.dz * e; if (k === 1) fly = null; }
    else if (!drag) { yaw += spinY; pitch += spinP; spinY *= .94; spinP *= .9; if (!calm && !chosen && !hover && t - busy > 2500) yaw += dt * .05; }
    pitch = Math.max(-1.25, Math.min(1.25, pitch));
    globe.rotation.set(pitch, yaw, 0); cam.position.z = home * zoom;
    if (born && grow.value < 1) grow.value = Math.min(1, ease((t - born) / 1400));
    for (const g of groups) {
      const on = g === chosen || g === hover, k = calm ? .45 : (t / 2600 + g.at) % 1;
      g.dot.scale.setScalar(g.size * (on ? 1.45 : 1)); g.halo.scale.setScalar(g.size * (on ? 3 : 2));
      g.ring.scale.setScalar(g.size * (1.5 + k * 2.6)); g.ring.material.opacity = .6 * (1 - k);
    }
    r.render(scene, cam);
  }

  stage.prepend(el); el.setAttribute("aria-hidden", "true");
  fit(); new ResizeObserver(fit).observe(stage); mark();
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(stage);
  r.setAnimationLoop(frame); stage.classList.add("ready");
}
start();
