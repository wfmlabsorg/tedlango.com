import { expect, test } from "bun:test";
import { cluster, degreesApart, evenPoints, toLatLon, toVector } from "../../static/js/lib/geo.js";

test("a place survives the trip to a vector and back", () => {
  for (const [lat, lon] of [[6.2, -75.6], [-31.27, 149.06], [56.1, 8.5], [0, 179.5]]) {
    const [a, b] = toLatLon(toVector(lat, lon));
    expect(a).toBeCloseTo(lat, 9); expect(b).toBeCloseTo(lon, 9);
  }
});
test("a quarter of the way round the world is 90 degrees", () => {
  expect(degreesApart({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo(90, 9);
  expect(degreesApart({ lat: 0, lon: 170 }, { lat: 0, lon: -170 })).toBeCloseTo(20, 9);
});
test("neighbours share a marker and far places keep their own", () => {
  const groups = cluster([{ id: "medellin", lat: 6.2, lon: -75.6 }, { id: "tokyo", lat: 35.7, lon: 139.7 }, { id: "envigado", lat: 6.17, lon: -75.58 }]);
  expect(groups.map(g => g.places.map(p => p.id))).toEqual([["medellin", "envigado"], ["tokyo"]]);
  expect(groups[0].lat).toBeCloseTo(6.185, 2);
});
test("a group sits in the middle of its places, even across the date line", () => {
  const [g] = cluster([{ lat: 0, lon: 179 }, { lat: 0, lon: -179 }]);
  expect(Math.abs(g.lon)).toBeCloseTo(180, 6);
});
test("every place lands in exactly one group", () => {
  const places = [...evenPoints(300)].map(([lat, lon]) => ({ lat, lon }));
  expect(cluster(places, 10).reduce((n, g) => n + g.places.length, 0)).toBe(300);
});
test("even points cover both hemispheres evenly", () => {
  const points = [...evenPoints(2000)], north = points.filter(p => p[0] > 0).length;
  expect(north).toBe(1000);
  expect(points.every(([lat, lon]) => Math.abs(lat) <= 90 && lon >= -180 && lon < 180)).toBe(true);
});
