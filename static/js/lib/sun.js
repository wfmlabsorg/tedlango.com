/* sun.js: where the Sun is, to about a tenth of a degree. Enough to draw day and night on a globe
 * and to say whether a place is dark. Low-precision formulas from the Astronomical Almanac. */
const RAD = Math.PI / 180;

/** The point on Earth with the Sun directly overhead at time `t` (ms since 1970): [lon, lat] in degrees. */
export function subsolar(t) {
  const n = t / 864e5 - 10957.5;                       // days since noon on 1 January 2000
  const g = (357.529 + 0.98560028 * n) * RAD;          // where the Earth is in its orbit
  const l = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)) / RAD;
  const lon = ra - (280.46061837 + 360.98564736629 * n); // less how far the Earth has turned
  return [((lon % 360) + 540) % 360 - 180, Math.asin(Math.sin(tilt) * Math.sin(l)) / RAD];
}

/** How high the Sun stands at a place, in degrees above the horizon (negative: below it). */
export function sunAltitude(lat, lon, t) {
  const [sLon, sLat] = subsolar(t);
  const cos = Math.sin(lat * RAD) * Math.sin(sLat * RAD) + Math.cos(lat * RAD) * Math.cos(sLat * RAD) * Math.cos((lon - sLon) * RAD);
  return 90 - Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
}

/** "day", "twilight" or "dark". Dark means the Sun is 18° down, when the faintest stars are out. */
export function skyState(lat, lon, t) {
  const h = sunAltitude(lat, lon, t);
  return h < -18 ? "dark" : h < -0.8 ? "twilight" : "day";
}
