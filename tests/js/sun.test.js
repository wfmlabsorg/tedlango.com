import { expect, test } from "bun:test";
import { skyState, subsolar, sunAltitude } from "../../static/js/lib/sun.js";

const at = iso => Date.parse(iso);

test("the Sun is over the Tropic of Cancer at the June solstice", () => {
  expect(subsolar(at("2026-06-21T08:25Z"))[1]).toBeCloseTo(23.44, 1);
});
test("the Sun is over the equator at the March equinox", () => {
  expect(Math.abs(subsolar(at("2026-03-20T14:46Z"))[1])).toBeLessThan(0.1);
});
test("at noon in Greenwich the Sun is overhead near 0° longitude, shifted by the equation of time", () => {
  expect(Math.abs(subsolar(at("2026-04-15T12:00Z"))[0])).toBeLessThan(0.5);   // clock and Sun agree in mid-April
  expect(subsolar(at("2026-11-03T12:00Z"))[0]).toBeCloseTo(-4.1, 0);          // the Sun runs 16 minutes early
});
test("the Sun is straight up where it is overhead, and down on the far side", () => {
  const t = at("2027-01-02T18:00Z"), [lon, lat] = subsolar(t);
  expect(sunAltitude(lat, lon, t)).toBeCloseTo(90, 5);
  expect(sunAltitude(-lat, lon + 180, t)).toBeCloseTo(-90, 5);
});
test("Siding Spring is dark at local midnight and in daylight at local noon", () => {
  expect(skyState(-31.27, 149.06, at("2027-01-02T14:00Z"))).toBe("dark");
  expect(skyState(-31.27, 149.06, at("2027-01-02T02:00Z"))).toBe("day");
});
