#!/usr/bin/env bun
/**
 * places.ts — add to and check the Colombia places catalog (content/explorations/colombia/).
 *
 *   bun tools/places/places.ts add --name "Pizzería Antica" --city Envigado --department Antioquia \
 *        --category eat [--address "Calle 38 Sur #34-54"] [--neighborhood "La Paz"] \
 *        [--lat 6.16698 --lng -75.58308] [--photo a.jpg --photo b.jpg] [--description "…"]
 *   bun tools/places/places.ts check
 *   bun tools/places/places.ts list
 *
 * `add` writes a DRAFT page bundle; nothing is published until draft is set to false.
 * Without --lat/--lng it looks the place up on OpenStreetMap (Nominatim) and prints what
 * it matched so the pin can be confirmed. The first photo becomes the cover.
 * Vocabulary (categories, departments) lives in data/places.yaml.
 */
import { existsSync, mkdirSync, readdirSync, copyFileSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, extname, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "../..");
const SECTION = join(ROOT, "content/explorations/colombia");
const VOCAB = Bun.YAML.parse(readFileSync(join(ROOT, "data/places.yaml"), "utf8")) as {
  categories: { key: string; label: string }[];
  departments: string[];
};
const CATEGORIES = VOCAB.categories.map((c) => c.key);
// Mainland + San Andrés. A pin outside this box is almost certainly a typo or a bad geocode.
const BBOX = { minLat: -4.3, maxLat: 13.6, minLng: -82.0, maxLng: -66.8 };
const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export function slugify(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function inColombia(lat: number, lng: number): boolean {
  return lat >= BBOX.minLat && lat <= BBOX.maxLat && lng >= BBOX.minLng && lng <= BBOX.maxLng;
}

export function parseFrontMatter(text: string): Record<string, any> | null {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  return m ? (Bun.YAML.parse(m[1]) as Record<string, any>) : null;
}

/** Problems with one place entry; empty means it is fine. */
export function validate(fm: Record<string, any>, files: string[]): string[] {
  const out: string[] = [];
  for (const k of ["title", "category", "city", "department", "description"]) {
    if (!fm[k] || String(fm[k]).trim() === "") out.push(`missing ${k}`);
  }
  if (fm.category && !CATEGORIES.includes(fm.category)) out.push(`category "${fm.category}" is not in data/places.yaml`);
  if (fm.department && !VOCAB.departments.includes(fm.department)) out.push(`department "${fm.department}" is not in data/places.yaml`);
  const g = fm.geo;
  if (!g || typeof g.lat !== "number" || typeof g.lng !== "number") out.push("missing geo.lat / geo.lng (it will not appear on the map)");
  else if (!inColombia(g.lat, g.lng)) out.push(`geo ${g.lat}, ${g.lng} is outside Colombia`);
  const images = files.filter((f) => IMAGE_EXT.has(extname(f).toLowerCase()));
  if (!images.length) out.push("no photos");
  if (fm.cover && !files.includes(fm.cover)) out.push(`cover "${fm.cover}" is not in the folder`);
  if (!fm.cover && images.length) out.push("no cover set");
  // The coffee section selects pages site-wide by these keys; using them here would leak this place onto the coffee page.
  if (fm.map === true) out.push('do not set "map: true" (it would put this place on the coffee map)');
  if (fm.entry_type) out.push('do not set "entry_type" (it would list this place on the coffee page)');
  return out;
}

function entries(): { slug: string; dir: string; fm: Record<string, any> | null; files: string[] }[] {
  if (!existsSync(SECTION)) return [];
  return readdirSync(SECTION)
    .filter((d) => statSync(join(SECTION, d)).isDirectory())
    .map((slug) => {
      const dir = join(SECTION, slug);
      const idx = join(dir, "index.md");
      return { slug, dir, fm: existsSync(idx) ? parseFrontMatter(readFileSync(idx, "utf8")) : null, files: readdirSync(dir) };
    });
}

function args(argv: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) throw new Error(`unexpected argument: ${argv[i]}`);
    const k = argv[i].slice(2);
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) throw new Error(`--${k} needs a value`);
    (out[k] ??= []).push(v);
    i++;
  }
  return out;
}

async function geocode(q: string): Promise<{ lat: number; lng: number; match: string } | null> {
  const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=co&q=" + encodeURIComponent(q);
  const r = await fetch(url, { headers: { "User-Agent": "places-catalog/0.1" } });
  if (!r.ok) return null;
  const hit = ((await r.json()) as any[])[0];
  return hit ? { lat: Number(Number(hit.lat).toFixed(5)), lng: Number(Number(hit.lon).toFixed(5)), match: hit.display_name } : null;
}

const q = (s: string) => JSON.stringify(s);

async function add(a: Record<string, string[]>) {
  const one = (k: string) => a[k]?.[0];
  const name = one("name"), city = one("city"), department = one("department"), category = one("category");
  if (!name || !city || !department || !category) throw new Error("add needs --name, --city, --department and --category");
  if (!CATEGORIES.includes(category)) throw new Error(`category must be one of: ${CATEGORIES.join(", ")}`);
  if (!VOCAB.departments.includes(department)) throw new Error(`department "${department}" is not in data/places.yaml`);
  const photos = a.photo ?? [];
  for (const p of photos) {
    if (!existsSync(p)) throw new Error(`photo not found: ${p}`);
    if (!IMAGE_EXT.has(extname(p).toLowerCase())) throw new Error(`not an image this site can process: ${p}`);
  }

  const slug = one("slug") ?? slugify(`${name} ${city}`);
  const dir = join(SECTION, slug);
  if (existsSync(dir)) throw new Error(`already exists: ${dir}`);

  let lat = one("lat") ? Number(one("lat")) : NaN;
  let lng = one("lng") ? Number(one("lng")) : NaN;
  let geoNote = "";
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    const tries = [`${name}, ${city}, Colombia`];
    if (one("address")) tries.push(`${one("address")}, ${city}, Colombia`);
    for (const t of tries) {
      const hit = await geocode(t);
      if (hit) { lat = hit.lat; lng = hit.lng; geoNote = `OpenStreetMap matched "${t}" to: ${hit.match}`; break; }
    }
    if (!geoNote) geoNote = "No OpenStreetMap match. Add geo.lat and geo.lng by hand.";
  }
  const hasGeo = !Number.isNaN(lat) && !Number.isNaN(lng);
  if (hasGeo && !inColombia(lat, lng)) throw new Error(`${lat}, ${lng} is outside Colombia`);

  mkdirSync(dir, { recursive: true });
  const names = photos.map((p, i) => {
    const n = `${i + 1}${extname(p).toLowerCase()}`;
    copyFileSync(p, join(dir, n));
    return n;
  });

  // Local date, not UTC: Hugo skips pages dated in the future.
  const today = new Date().toLocaleDateString("en-CA");
  const fm = [
    "---",
    `title: ${q(name)}`,
    `date: ${today}`,
    "draft: true",
    `category: ${q(category)}`,
    `city: ${q(city)}`,
    `department: ${q(department)}`,
    ...(one("neighborhood") ? [`neighborhood: ${q(one("neighborhood")!)}`] : []),
    ...(one("address") ? [`address: ${q(one("address")!)}`] : []),
    ...(hasGeo ? ["geo:", `  lat: ${lat}`, `  lng: ${lng}`] : []),
    ...(names.length ? [`cover: ${q(names[0])}`] : []),
    'price: ""',
    "good_to_know: []",
    "order: []",
    `tags: [${q(slugify(city))}]`,
    `description: ${q(one("description") ?? "")}`,
    "---",
    "",
    "",
  ].join("\n");
  writeFileSync(join(dir, "index.md"), fm);

  console.log(`Created draft: ${dir}`);
  console.log(`Photos copied: ${names.length}`);
  if (geoNote) console.log(geoNote);
  const problems = validate(parseFrontMatter(fm)!, readdirSync(dir));
  if (problems.length) console.log("Still to do:\n" + problems.map((p) => "  - " + p).join("\n"));
  console.log("Write the page text, then set draft: false.");
}

function check(): number {
  let bad = 0;
  const all = entries();
  for (const e of all) {
    const problems = e.fm ? validate(e.fm, e.files) : ["no index.md, or its front matter does not parse"];
    if (problems.length) { bad++; console.log(`✗ ${e.slug}\n` + problems.map((p) => "    " + p).join("\n")); }
    else console.log(`✓ ${e.slug}${e.fm!.draft ? " (draft)" : ""}`);
  }
  console.log(`${all.length} place(s), ${bad} with problems`);
  return bad ? 1 : 0;
}

function list() {
  for (const e of entries()) {
    const f = e.fm ?? {};
    console.log([f.department, f.city, f.category, f.title, f.draft ? "draft" : "live"].join(" | "));
  }
}

if (import.meta.main) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === "add") await add(args(rest));
    else if (cmd === "check") process.exit(check());
    else if (cmd === "list") list();
    else { console.log("usage: places.ts add|check|list   (see the header of this file)"); process.exit(2); }
  } catch (e) {
    console.error("Error: " + (e as Error).message);
    process.exit(1);
  }
}
