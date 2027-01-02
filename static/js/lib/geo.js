/* geo.js: points on a unit sphere. x runs through 0°N 0°E, y through the north pole, and
 * longitude turns toward -z, so east is to the right when you look down on the globe from +z. */
const RAD = Math.PI / 180;

export const toVector = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.sin(lat * RAD), -Math.cos(lat * RAD) * Math.sin(lon * RAD)];
export const toLatLon = ([x, y, z]) => [Math.asin(Math.max(-1, Math.min(1, y))) / RAD, Math.atan2(-z, x) / RAD];

/** The angle between two places, in degrees, as seen from the centre of the Earth. */
export function degreesApart(a, b) {
  const p = toVector(a.lat, a.lon), q = toVector(b.lat, b.lon);
  return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) / RAD;
}

/** Groups places that would sit on top of each other on a globe. Each place joins the nearest group
 *  whose middle is within `within` degrees, else starts its own. Returns [{lat, lon, places}]. */
export function cluster(places, within = 3) {
  const groups = [];
  for (const place of places) {
    let best = null, near = within;
    for (const g of groups) { const d = degreesApart(g, place); if (d <= near) { near = d; best = g; } }
    if (!best) { groups.push({ lat: place.lat, lon: place.lon, places: [place] }); continue; }
    best.places.push(place);
    const sum = best.places.map(p => toVector(p.lat, p.lon)).reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]]);
    const len = Math.hypot(...sum);
    [best.lat, best.lon] = toLatLon(sum.map(v => v / len));
  }
  return groups;
}

/** `count` points spread evenly over a sphere (a Fibonacci lattice), as [lat, lon] pairs. */
export function* evenPoints(count) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + 0.5) * 2 / count;
    yield [Math.asin(y) / RAD, (((i * golden) / RAD) % 360) - 180];
  }
}

