// Made from src/outlook.ts in the itelescope repo by `track publish`. Change it there.
(() => {
  // src/outlook.ts
  var HOUR = 3600000;
  var LIMITS = { cloud: 30, rain: 0.1, gust: 50, humidity: 90 };
  var DARK = -18;
  var MODELS = "ecmwf_ifs025,gfs025,icon_global";
  var RUNS = 122;
  var ICON = "icon_global";
  var NOW_MODELS = ["ecmwf_ifs025", "gfs_global", "icon_global", "jma_gsm"];
  var SPLIT = 25;
  var VARS = { cloud: "cloud_cover", rain: "precipitation", gust: "wind_gusts_10m", humidity: "relative_humidity_2m" };
  var rad = Math.PI / 180;
  function problem(w) {
    if (w.rain >= LIMITS.rain)
      return "rain";
    if (w.cloud > LIMITS.cloud)
      return "cloud";
    if (w.gust > LIMITS.gust)
      return "wind";
    return w.humidity > LIMITS.humidity ? "humidity" : null;
  }
  var where = (s) => `latitude=${s.map((x) => x.lat).join(",")}&longitude=${s.map((x) => x.lon).join(",")}`;
  var list = Object.values(VARS).join(",");
  var nowUrl = (s) => `https://api.open-meteo.com/v1/forecast?${where(s)}&current=${list}&timeformat=unixtime`;
  var cloudUrl = (s) => `https://api.open-meteo.com/v1/forecast?${where(s)}&hourly=${VARS.cloud}&models=${NOW_MODELS.join(",")}&forecast_hours=1&timeformat=unixtime`;
  var ensembleUrl = (s, pastDays = 0) => `https://ensemble-api.open-meteo.com/v1/ensemble?${where(s)}&hourly=${list}` + `&models=${MODELS}&forecast_days=9&temporal_resolution=hourly_3&timeformat=unixtime${pastDays ? `&past_days=${pastDays}` : ""}`;
  function height(ra, dec, d, lat, lon) {
    const h = (280.46061837 + 360.98564736629 * d + lon) * rad - ra;
    return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(h)) / rad;
  }
  var days = (t) => t / 86400000 - 10957.5;
  function equatorial(l, b) {
    const e = 23.439 * rad;
    return [
      Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)),
      Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l))
    ];
  }
  function sunLon(d) {
    const g = (357.529 + 0.98560028 * d) * rad;
    return (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  }
  function sunHeight(t, lat, lon) {
    const d = days(t), [ra, dec] = equatorial(sunLon(d), 0);
    return height(ra, dec, d, lat, lon);
  }
  function moonAt(d) {
    const L = 218.316 + 13.176396 * d, M = (134.963 + 13.064993 * d) * rad, F = (93.272 + 13.22935 * d) * rad;
    const D = (297.85 + 12.190749 * d) * rad, S = (357.529 + 0.98560028 * d) * rad;
    const l = L + 6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(S);
    return [l * rad, 5.128 * Math.sin(F) * rad];
  }
  function moonHeight(t, lat, lon) {
    const d = days(t), [ra, dec] = equatorial(...moonAt(d));
    return height(ra, dec, d, lat, lon);
  }
  var altitude = (ra, dec, t, lat, lon) => height(ra * rad, dec * rad, days(t), lat, lon);
  function moonLit(t) {
    const d = days(t), [l, b] = moonAt(d);
    return (1 - Math.cos(b) * Math.cos(l - sunLon(d))) / 2;
  }
  function status(current, models, site, now) {
    if (!models.length || models.some((v) => typeof v !== "number"))
      throw new Error(`cloud right now is incomplete for ${site.key}`);
    const c = models.toSorted((a, b) => a - b), low = c[0], high = c[c.length - 1];
    const weather = { cloud: (c[c.length - 1 >> 1] + c[c.length >> 1]) / 2, rain: current[VARS.rain], gust: current[VARS.gust], humidity: current[VARS.humidity] };
    if (Object.values(weather).some((v) => typeof v !== "number"))
      throw new Error(`current weather is incomplete for ${site.key}`);
    const sun = sunHeight(now, site.lat, site.lon), other = problem({ ...weather, cloud: 0 });
    const split = !other && low <= LIMITS.cloud && high > LIMITS.cloud && high - low >= SPLIT, p = split ? null : problem(weather);
    return { open: p === null && !split, dark: sun < DARK, problem: p, split, weather, clouds: [low, high], sun };
  }
  function members(hourly, key0) {
    const out = [];
    for (const key of Object.keys(hourly)) {
      if (!key.startsWith(VARS.cloud))
        continue;
      const tail = key.slice(VARS.cloud.length), m = {};
      for (const v of Object.keys(VARS))
        m[v] = hourly[VARS[v] + tail];
      const icon = tail.includes(ICON);
      if (icon && m.gust?.every((x) => x === null))
        m.gust = out.filter((r) => !r.icon)[out.filter((r) => r.icon).length % out.filter((r) => !r.icon).length]?.data.gust;
      if (!Object.values(m).every((s) => s?.some((x) => x !== null)))
        throw new Error(`incomplete forecast run for ${key0}: ${key}`);
      out.push({ data: m, icon, end: icon ? m.cloud.findLastIndex((x) => x !== null) : Infinity });
    }
    return out;
  }
  function nights(hourly, site, now, count = 7) {
    const times = hourly.time.map((t) => t * 1000), runs = members(hourly, site.key);
    if (!runs.length)
      throw new Error(`no usable forecast for ${site.key}`);
    const ends = new Set(runs.filter((r) => r.icon).map((r) => r.end));
    if (ends.size > 1 || [...ends].some((e) => times[e] < now + 120 * HOUR))
      throw new Error(`gap in the forecast for ${site.key}`);
    const steps = times.map((t, i) => {
      const bad = { rain: 0, cloud: 0, wind: 0, humidity: 0 }, clouds = [];
      let ok = 0;
      for (const { data: r, end } of runs) {
        if (i > end)
          continue;
        const w = { cloud: r.cloud[i], rain: r.rain[i], gust: r.gust[i], humidity: r.humidity[i] };
        if (Object.values(w).some((v) => v === null || v === undefined))
          return null;
        const p = problem(w);
        clouds.push(w.cloud);
        if (p)
          bad[p]++;
        else
          ok++;
      }
      clouds.sort((a, b) => a - b);
      return { t, chance: ok / clouds.length, cloud: clouds[clouds.length >> 1], bad };
    });
    const end = times.findLastIndex((_, i) => runs.some((r) => Object.values(r.data).some((s) => s[i] !== null && s[i] !== undefined)));
    if (end < 1 || steps.slice(0, end + 1).includes(null))
      throw new Error(`gap in the forecast for ${site.key}`);
    const found = new Map;
    for (let t = Math.floor(now / HOUR) * HOUR;t <= times[end] + 24 * HOUR; t += HOUR) {
      const mid = t + HOUR / 2;
      if (Math.max(sunHeight(t, site.lat, site.lon), sunHeight(t + HOUR, site.lat, site.lon)) >= DARK)
        continue;
      const date = new Date(mid + (site.lon / 15 - 12) * HOUR).toISOString().slice(0, 10);
      const night = found.get(date) ?? { hours: [], bad: { rain: 0, cloud: 0, wind: 0, humidity: 0 }, whole: true };
      found.set(date, night);
      const k = times.findIndex((x) => x > mid), a = steps[k - 1], b = steps[k];
      if (!a || !b) {
        night.whole = false;
        continue;
      }
      const f = (mid - a.t) / (b.t - a.t), mix = (x, y) => x + (y - x) * f;
      for (const p of Object.keys(night.bad))
        night.bad[p] += mix(a.bad[p], b.bad[p]);
      night.hours.push({ t, chance: mix(a.chance, b.chance), cloud: mix(a.cloud, b.cloud), moonUp: moonHeight(mid, site.lat, site.lon) > 0 });
    }
    return [...found].filter(([, n]) => n.whole && n.hours.length).slice(0, count).map(([date, { hours, bad }]) => {
      const chance = hours.reduce((s, h) => s + h.chance, 0) / hours.length;
      const top = Object.keys(bad).reduce((x, y) => bad[y] > bad[x] ? y : x);
      let best = null, from = -1;
      hours.forEach((h, i) => {
        if (h.chance < 0.6) {
          from = -1;
          return;
        }
        if (from < 0)
          from = i;
        if (!best || i - from + 1 > (best.end - best.start) / HOUR)
          best = { start: hours[from].t, end: h.t + HOUR };
      });
      return {
        date,
        chance,
        hours,
        best,
        problem: chance < 0.7 && bad[top] > 0 ? top : null,
        moonLit: moonLit(hours[hours.length >> 1].t),
        moonUp: hours.filter((h) => h.moonUp).length / hours.length
      };
    });
  }
  var grade = (chance) => chance >= 0.7 ? "good" : chance >= 0.4 ? "mixed" : "poor";
  async function get(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!r.ok)
      throw new Error(`weather service answered ${r.status}`);
    const j = await r.json();
    return Array.isArray(j) ? j : [j];
  }
  async function outlook(sites, now = Date.now()) {
    const [cur, cloud, ens] = await Promise.all([get(nowUrl(sites)), get(cloudUrl(sites)), get(ensembleUrl(sites))]);
    return sites.map((site, i) => {
      const got = Object.keys(ens[i].hourly).filter((k) => k.startsWith(VARS.cloud)).length;
      if (got !== RUNS)
        throw new Error(`expected ${RUNS} forecast runs for ${site.key}, got ${got}`);
      return { site, status: status(cur[i].current, NOW_MODELS.map((m) => cloud[i].hourly[`${VARS.cloud}_${m}`]?.[0]), site, now), nights: nights(ens[i].hourly, site, now) };
    });
  }

  // src/outlook-browser.ts
  Object.assign(globalThis, { ShootingOutlook: { altitude, grade, HOUR, moonLit, outlook } });
})();
