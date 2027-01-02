/* telescope-weather.js: shows the shooting outlook in every .sky block.
 * The forecast and the scoring come from shooting-outlook.js (window.ShootingOutlook). */
(function () {
  var O = window.ShootingOutlook, KEEP = 30 * 60000;
  var WORD = { good: "Good", mixed: "Mixed", poor: "Poor" };
  var RISK = { cloud: "cloud", rain: "rain", wind: "wind", humidity: "damp air" };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function day(date, style) {
    return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", style === "long"
      ? { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" } : { weekday: "short", timeZone: "UTC" });
  }
  function clock(t, tz) { return new Date(t).toLocaleTimeString("en-US", { hour: "numeric", timeZone: tz }); }
  function pct(x) { return Math.round(x * 100) + "%"; }

  var loading = {};
  function load(sites) {
    var key = "sky2:" + sites.map(function (s) { return s.key; }).join(), old = null;
    try { old = JSON.parse(localStorage.getItem(key)); } catch (e) { /* storage is off */ }
    if (old && Date.now() - old.at < KEEP) return Promise.resolve(old.data);
    return loading[key] = loading[key] || O.outlook(sites).then(function (data) {
      try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data: data })); } catch (e) { /* storage is off */ }
      return data;
    });
  }

  function nowText(s) {
    var w = s.weather, sky = s.split ? "forecasts disagree" : s.open ? "good sky" : s.problem === "cloud" ? "too cloudy" : s.problem === "rain" ? "rain or snow" : s.problem === "wind" ? "too windy" : "too damp";
    var when = s.dark ? "Dark now" : s.sun > -0.8 ? "Daytime now" : "Twilight now";
    return { head: when + ", " + sky, rest: "Cloud " + (s.split ? Math.round(s.clouds[0]) + "% to " + Math.round(s.clouds[1]) : Math.round(w.cloud)) + "%, gusts " + Math.round(w.gust) + " km/h, humidity " + Math.round(w.humidity) + "%" };
  }

  function detail(box, night, tz) {
    box.textContent = "";
    box.appendChild(el("h4", "", "Night of " + day(night.date, "long")));
    var words = [pct(night.chance) + " likely over the dark hours."];
    words.push(night.best ? "Best from " + clock(night.best.start, tz) + " to " + clock(night.best.end, tz) + "." : "No stretch looks reliable.");
    if (night.problem) words.push("Main risk: " + RISK[night.problem] + ".");
    words.push("Moon " + pct(night.moonLit) + " lit" + (night.moonUp === 0 ? ", down all through the dark hours." : night.moonUp === 1 ? ", up all through the dark hours." : ", up for " + pct(night.moonUp) + " of the dark hours."));
    box.appendChild(el("p", "", words.join(" ")));
    var bars = el("ol", "sky-bars");
    night.hours.forEach(function (h) {
      var li = el("li"), say = clock(h.t, tz) + ": " + pct(h.chance) + " likely, about " + Math.round(h.cloud) + "% cloud";
      li.title = say;
      li.appendChild(el("span", "sky-sr", say));
      var tube = el("span", "sky-tube"), fill = el("span", "sky-fill");
      tube.setAttribute("aria-hidden", "true");
      fill.style.height = Math.max(2, h.chance * 100) + "%";
      tube.appendChild(fill); li.appendChild(tube);
      var lab = el("span", "sky-hour", clock(h.t, tz)); lab.setAttribute("aria-hidden", "true"); li.appendChild(lab);
      bars.appendChild(li);
    });
    box.appendChild(bars);
    box.appendChild(el("p", "sky-small", "Hours are local to the observatory. A full-height bar means 100% likely."));
  }

  function row(o, single) {
    var r = el("div", "sky-row"), head = el("div", "sky-head"), n = nowText(o.status);
    if (!single) { var h = el("h3"), a = el("a", "", o.site.name); a.href = "#" + o.site.key; h.appendChild(a); head.appendChild(h); }
    head.appendChild(el("p", "sky-now", n.head));
    head.appendChild(el("p", "sky-small", n.rest));
    r.appendChild(head);
    var cells = el("div", "sky-nights"), box = el("div", "sky-detail"); box.hidden = true;
    o.nights.forEach(function (night, i) {
      var g = O.grade(night.chance), b = el("button", "sky-night");
      b.type = "button";
      b.style.setProperty("--k", night.chance.toFixed(2));
      b.setAttribute("aria-expanded", "false");
      b.setAttribute("aria-label", o.site.name + ", night of " + day(night.date, "long") + ": " + pct(night.chance) + " likely, " + WORD[g].toLowerCase());
      b.appendChild(el("span", "", day(night.date)));
      b.appendChild(el("strong", "", pct(night.chance)));
      b.appendChild(el("span", "", WORD[g]));
      b.addEventListener("click", function () {
        var open = b.getAttribute("aria-expanded") !== "true";
        cells.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-expanded", "false"); });
        b.setAttribute("aria-expanded", String(open)); box.hidden = !open;
        if (open) detail(box, night, o.site.tz);
      });
      cells.appendChild(b);
      if (single && !i) { b.setAttribute("aria-expanded", "true"); box.hidden = false; detail(box, night, o.site.tz); }
    });
    r.appendChild(cells); r.appendChild(box);
    return r;
  }

  window.SkyOutlook = { load: load, detail: detail, now: nowText, clock: clock, pct: pct };

  document.querySelectorAll(".sky").forEach(function (sky) {
    var rows = sky.querySelector(".sky-rows"), sites = JSON.parse(sky.dataset.sites), single = !!sky.dataset.single;
    Promise.resolve(sites).then(load).then(function (data) { // errors while starting end up below too
      rows.textContent = "";
      data.forEach(function (o) { rows.appendChild(row(o, single)); });
    }).catch(function () {
      rows.textContent = "";
      rows.appendChild(el("p", "sky-wait", "The forecast can't be loaded right now. Try again in a few minutes."));
    });
  });
})();
