/* model-viewer.js: turns an STL model in the page. <div class="stage" data-stl="/models/x.stl" data-color="#a9733f"> */
import { Scene, PerspectiveCamera, WebGLRenderer, Color, HemisphereLight, DirectionalLight, Mesh, MeshStandardMaterial, CircleGeometry, EdgesGeometry, LineSegments, LineBasicMaterial, PCFSoftShadowMap, OrbitControls, STLLoader } from "./vendor/three-kit.min.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
document.querySelectorAll("[data-stl]").forEach(box => {
  const msg = box.querySelector(".stage-msg");
  let r;
  try { r = new WebGLRenderer({ antialias: true }); } catch { msg.textContent = "This browser can't show 3D. The pictures below tell the same story."; return; }
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(); scene.background = new Color("#dfe5dc");
  const cam = new PerspectiveCamera(32, 1, 10, 30000);
  new STLLoader().load(box.dataset.stl, g => {
    g.rotateX(-Math.PI / 2); g.computeBoundingBox();
    const b = g.boundingBox, h = b.max.y - b.min.y;
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.computeVertexNormals();
    const m = new Mesh(g, new MeshStandardMaterial({ color: box.dataset.color || "#a9733f", roughness: .75 })); m.castShadow = m.receiveShadow = true;
    const lines = new LineSegments(new EdgesGeometry(g, 30), new LineBasicMaterial({ color: "#4d3016", transparent: true, opacity: .45 }));
    const floor = new Mesh(new CircleGeometry(h * 2.2, 64).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: "#c98a63", roughness: 1 })); floor.receiveShadow = true;
    const sun = new DirectionalLight("#fff3dd", 2.6); sun.position.set(h * 1.1, h * 1.8, h * 1.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = 6;
    Object.assign(sun.shadow.camera, { left: -h, right: h, top: h * 1.3, bottom: -h, near: 10, far: h * 5 });
    scene.add(m, lines, floor, sun, new HemisphereLight("#ffffff", "#b59a80", 1.5));
    msg.remove(); box.prepend(r.domElement);
    r.domElement.setAttribute("role", "img"); r.domElement.setAttribute("aria-label", "3D model of the fruit cabinet. Drag to turn it.");
    const tip = document.createElement("p"); tip.className = "stage-tip"; tip.textContent = "Drag to turn, pinch or Ctrl + scroll to zoom"; box.append(tip);
    const c = new OrbitControls(cam, r.domElement);
    c.target.set(0, h * .48, 0); c.enablePan = false; c.minDistance = h * .9; c.maxDistance = h * 4; c.maxPolarAngle = 1.52; c.enableDamping = !calm; c.autoRotate = !calm; c.autoRotateSpeed = .8;
    c.addEventListener("start", () => { c.autoRotate = false; });
    r.domElement.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true }); // leave the page free to scroll
    const size = () => { const w = box.clientWidth, t = box.clientHeight; r.setSize(w, t, false); cam.aspect = w / t; cam.updateProjectionMatrix(); const d = h * (w < t ? 3.3 : 2.3); if (!size.done) { cam.position.set(d * .55, h * .95, d * .8); size.done = 1; } };
    size(); new ResizeObserver(size).observe(box);
    let seen = true; new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(box);
    r.setAnimationLoop(() => { if (seen) { c.update(); r.render(scene, cam); } });
    box.dataset.ready = "1";
  }, undefined, () => { msg.textContent = "The model didn't load. Refresh the page to try again."; });
});
