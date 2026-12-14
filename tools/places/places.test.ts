import { expect, test } from "bun:test";
import { slugify, inColombia, parseFrontMatter, validate } from "./places";

const good = {
  title: "Pizzería Antica", category: "eat", city: "Envigado", department: "Antioquia",
  description: "Pizza.", geo: { lat: 6.16698, lng: -75.58308 }, cover: "1.jpg",
};

test("slugify strips accents and punctuation", () => {
  expect(slugify("Pizzería Antica Envigado")).toBe("pizzeria-antica-envigado");
  expect(slugify("  Café #1 — Jardín ")).toBe("cafe-1-jardin");
});

test("inColombia accepts Envigado and San Andrés, rejects Miami", () => {
  expect(inColombia(6.167, -75.583)).toBe(true);
  expect(inColombia(12.58, -81.7)).toBe(true);
  expect(inColombia(25.76, -80.19)).toBe(false);
});

test("a complete entry has no problems", () => {
  expect(validate(good, ["index.md", "1.jpg"])).toEqual([]);
});

test("validate reports unknown vocabulary, bad pins and missing cover file", () => {
  const p = validate({ ...good, category: "food", department: "Antioqia", geo: { lat: 25.7, lng: -80.2 }, cover: "x.jpg" }, ["index.md", "1.jpg"]);
  expect(p.some((s) => s.includes('category "food"'))).toBe(true);
  expect(p.some((s) => s.includes('department "Antioqia"'))).toBe(true);
  expect(p.some((s) => s.includes("outside Colombia"))).toBe(true);
  expect(p.some((s) => s.includes('cover "x.jpg"'))).toBe(true);
});

test("validate refuses the keys the coffee section selects on", () => {
  const p = validate({ ...good, map: true, entry_type: "place" }, ["index.md", "1.jpg"]);
  expect(p.filter((s) => s.startsWith("do not set")).length).toBe(2);
});

test("parseFrontMatter reads YAML between the fences", () => {
  expect(parseFrontMatter('---\ntitle: "A"\ngeo:\n  lat: 1.5\n---\nbody')).toEqual({ title: "A", geo: { lat: 1.5 } });
  expect(parseFrontMatter("no front matter")).toBeNull();
});
