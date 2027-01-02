/* mission-control.js: the live parts of the Astronomy page. Weather comes from telescope-weather.js
 * (window.SkyOutlook), the sky maths from shooting-outlook.js, and the globe from telescope-globe.js. */
(function () {
  var O = window.ShootingOutlook, Sky = window.SkyOutlook, HIGH = 40;
  var bet = document.getElementById("mc-bet"), tonight = document.getElementById("mc-tonight"), globe = document.querySelector(".mc .tel-globe");
  var sites = JSON.parse(globe.dataset.sites), info = JSON.parse(document.getElementById("mc-data").textContent);
  var buttons = Array.from(document.querySelectorAll(".mc-site")), all = null;
  var chosen = -1, shown = -1, tint = null; // chosen: by the visitor; shown: on the page now

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function weekday(date, style) { return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: style || "long", timeZone: "UTC" }); }

  function clocks() {
    document.querySelectorAll(".mc-time").forEach(function (t) {
      t.textContent = new Date().toLocaleTimeString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: t.dataset.tz });
    });
  }

  function working(i) { return info.scopes.some(function (s) { return s.site === sites[i].key; }); }

  // The best night that starts within a day, or the best one later in the week if none is any good.
  function best() {
    var soon = null, later = null;
    all.forEach(function (o, i) {
      if (!working(i)) return; // every telescope there is offline
      o.nights.forEach(function (n) {
        if (!n.best) return;
        var near = n.best.start < Date.now() + 24 * O.HOUR, c = { i: i, site: o.site, night: n };
        if (near) { if (!soon || n.chance > soon.night.chance) soon = c; } else if (!later || n.chance > later.night.chance) later = c;
      });
    });
    return soon || later;
  }
  function showBet(b) {
    bet.textContent = "";
    if (!b) { bet.textContent = "No observatory has a good stretch of sky in the next seven nights."; return; }
    var n = b.night, here = Intl.DateTimeFormat().resolvedOptions().timeZone, s = all[b.i].status, now = n.best.start <= Date.now() && s.dark, live = now && s.open, unsure = now && s.split;
    bet.appendChild(el("strong", "", unsure ? "Check the camera: " + b.site.name : live ? "Good sky now: " + b.site.name : "Best bet: " + b.site.name));
    var t = unsure ? "Forecasts disagree about the cloud there now: " + Math.round(s.clouds[0]) + "% to " + Math.round(s.clouds[1]) + "%" : live ? "Should last until about " + Sky.clock(n.best.end, b.site.tz) + " there (" + Sky.clock(n.best.end, here) + " your time)"
      : weekday(n.date) + " night, " + Sky.clock(n.best.start, b.site.tz) + " to " + Sky.clock(n.best.end, b.site.tz) + " there (from " +
        new Date(n.best.start).toLocaleTimeString("en-US", { weekday: "short", hour: "numeric", timeZone: here }) + " your time)";
    bet.appendChild(el("span", "", t + ". " + Sky.pct(n.chance) + (unsure ? " likely over the rest of the night." : " likely.")));
    var roof = el("span", "mc-roof", "The forecast can miss cloud, and roofs can be closed. Check "), a = el("a", "", "iTelescope's Launchpad");
    a.href = "https://go.itelescope.net/"; a.target = "_blank"; a.rel = "noopener";
    roof.appendChild(a); roof.appendChild(document.createTextNode(" first.")); bet.appendChild(roof);
  }

  // Telescopes at this site whose view suits something this wide, closest fit first
  function fits(key, size) {
    return info.scopes.filter(function (s) { var k = size / s.fov[1]; return s.site === key && k >= 0.15 && k <= 1.1; })
      .sort(function (a, b) { return Math.abs(Math.log(size / a.fov[1] / 0.6)) - Math.abs(Math.log(size / b.fov[1] / 0.6)); }).slice(0, 3);
  }
  function targets(site, night) {
    return info.targets.map(function (t) {
      var up = [], top = 0;
      night.hours.forEach(function (h) {
        var a = O.altitude(t.ra, t.dec, h.t + O.HOUR / 2, site.lat, site.lon);
        if (a >= HIGH) up.push(h.t);
        top = Math.max(top, a);
      });
      return { t: t, up: up, top: top, scopes: fits(site.key, t.size) };
    }).filter(function (x) { return x.up.length > 1 && x.scopes.length; })
      .sort(function (a, b) { return Math.min(b.up.length, 4) - Math.min(a.up.length, 4) || b.top - a.top; });
  }
  function card(x, tz) {
    var c = el("div", "mc-target"), img;
    if (x.t.image) { img = el("img"); img.src = x.t.image; img.alt = "My photo of " + x.t.name; img.loading = "lazy"; c.appendChild(img); }
    else c.appendChild(el("span", "mc-todo", "Not in my gallery yet"));
    c.appendChild(el("strong", "", x.t.name));
    c.appendChild(el("span", "", (x.t.name.indexOf(x.t.label) < 0 ? x.t.label + ", " : "") + "up to " + Math.round(x.top) + "° high"));
    c.appendChild(el("span", "", "Best " + Sky.clock(x.up[0], tz) + " to " + Sky.clock(x.up[x.up.length - 1] + O.HOUR, tz)));
    var p = el("span", "mc-fits", "Fits ");
    x.scopes.forEach(function (s, i) { if (i) p.appendChild(document.createTextNode(", ")); var a = el("a", "", s.id); a.href = s.url; p.appendChild(a); });
    c.appendChild(p);
    return c;
  }

  function moon(box, night, south) {
    var mid = night.hours[night.hours.length >> 1].t, lit = O.moonLit(mid), growing = O.moonLit(mid + 12 * O.HOUR) > lit, next = null;
    for (var t = mid, step = 6 * O.HOUR; t < mid + 31 * 24 * O.HOUR; t += step) // next new moon: the first low point
      if (O.moonLit(t) < O.moonLit(t - step) && O.moonLit(t) <= O.moonLit(t + step)) { next = t; break; }
    var r = 40, x = r * (1 - 2 * lit), ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("aria-hidden", "true");
    var disc = document.createElementNS(ns, "circle"), glow = document.createElementNS(ns, "path");
    disc.setAttribute("cx", 50); disc.setAttribute("cy", 50); disc.setAttribute("r", r); disc.setAttribute("fill", "#262626");
    glow.setAttribute("d", "M50 10A40 40 0 0 1 50 90A" + Math.abs(x).toFixed(1) + " 40 0 0 " + (x > 0 ? 0 : 1) + " 50 10Z");
    glow.setAttribute("fill", "#e4dfcf");
    if (growing === south) glow.setAttribute("transform", "rotate(180 50 50)");
    svg.appendChild(disc); svg.appendChild(glow);
    box.textContent = ""; box.appendChild(svg);
    box.appendChild(el("strong", "", "Moon " + Sky.pct(lit) + " lit"));
    if (next) box.appendChild(el("span", "", "New moon around " + new Date(next).toLocaleDateString("en-US", { month: "long", day: "numeric" }) + ", when faint targets are easiest"));
  }

  // A line from the chosen dot on the globe to its row, drawn again whenever either one moves
  var board = document.querySelector(".mc-board"), line = board.querySelector(".mc-line"), canvas = globe.querySelector("canvas"), spot = null;
  function link() {
    var path = line.firstElementChild, b = buttons[shown], ok = b && tint && spot && spot.front && innerWidth > 800;
    line.style.display = ok ? "" : "none";
    if (!ok) return;
    var o = board.getBoundingClientRect(), g = canvas.getBoundingClientRect(), r = b.getBoundingClientRect();
    var x1 = g.left - o.left + spot.x + 15, y1 = g.top - o.top + spot.y, x2 = r.left - o.left, y2 = r.top - o.top + r.height / 2, w = x2 - x1;
    path.setAttribute("d", "M" + x1 + " " + y1 + "C" + (x1 + w * 0.9) + " " + y1 + " " + (x2 - w * 0.35) + " " + y2 + " " + x2 + " " + y2);
    path.setAttribute("stroke", tint[shown].color);
  }
  globe.addEventListener("globe:spot", function (e) { spot = e.detail; link(); });
  new ResizeObserver(link).observe(board);

  // The chosen row opens to show the sky there: the live camera, if the site has one, and the weather
  var open = document.querySelector(".mc-open");
  function look(i) {
    var o = all && all[i], n = o && o.nights[0], tz = sites[i].tz, cam = sites[i].camera, text = el("div");
    open.textContent = "";
    if (cam) {
      // iTelescope adds the time in two-minute steps to get the newest picture
      var url = cam + "?v=" + Math.floor(Date.now() / 120000), a = el("a", "mc-cam"), img = el("img");
      a.href = url; a.target = "_blank"; a.rel = "noopener";
      img.alt = "The whole sky over " + sites[i].name + " from the observatory's camera";
      img.onerror = function () { a.textContent = "Open the sky camera"; a.classList.add("off"); };
      img.src = url; a.appendChild(img); open.appendChild(a);
    }
    text.appendChild(el("strong", "", cam ? "The sky there now" : "The weather there now"));
    text.appendChild(el("p", "", o ? Sky.now(o.status).rest + "." : "The forecast isn't loaded."));
    if (o) text.appendChild(el("p", "", !n ? "No forecast for the coming nights." : n.best ? weekday(n.date) + " night looks best from " + Sky.clock(n.best.start, tz) + " to " + Sky.clock(n.best.end, tz) + "." : "No reliable stretch " + weekday(n.date) + " night."));
    if (cam) text.appendChild(el("p", "mc-credit", "Live camera: iTelescope.Net. Click it to enlarge."));
    open.appendChild(text);
    buttons[i].after(open); open.hidden = false;
  }

  function aim() { globe.dispatchEvent(new CustomEvent("globe:show", { detail: shown })); }
  function pick(i, turn) {
    shown = i;
    buttons.forEach(function (b, j) { b.setAttribute("aria-pressed", String(i === j)); });
    if (turn) aim();
    look(i); link();
    if (!all) return;
    var o = all[i], n = o.nights[0], box = tonight.querySelector(".mc-targets");
    if (!n) { tonight.hidden = true; return; }
    tonight.querySelector("h2").textContent = weekday(n.date) + " night in " + o.site.name;
    Sky.detail(tonight.querySelector(".sky-detail"), n, o.site.tz);
    moon(tonight.querySelector(".mc-moon"), n, o.site.lat < 0);
    box.textContent = "";
    var list = targets(o.site, n).slice(0, 8);
    list.forEach(function (x) { box.appendChild(card(x, o.site.tz)); });
    if (!list.length) box.appendChild(el("p", "", working(shown) ? "Nothing on my list is high enough and the right size for a telescope here that night." : "The telescopes here are offline."));
    tonight.hidden = false;
  }

  function show(data) {
    all = data;
    tint = [];
    data.forEach(function (o, i) {
      var s = o.status, k = s.split ? "wait" : !s.open ? "no" : s.dark ? "go" : "wait", b = buttons[i], n = o.nights[0];
      b.querySelector(".mc-dot").classList.add(k);
      b.querySelector(".mc-state").textContent = Sky.now(s).head + (working(i) ? "" : ". Telescopes offline");
      b.querySelector(".mc-odds").textContent = "";
      if (n) { b.querySelector(".mc-odds").appendChild(el("strong", "", Sky.pct(n.chance))); b.querySelector(".mc-odds").appendChild(el("span", "", weekday(n.date, "short") + " night")); }
      tint.push({ color: { go: "#22c55e", wait: "#fbbf24", no: "#9ca3af" }[k], note: n ? Sky.pct(n.chance) : "" });
    });
    globe.dispatchEvent(new CustomEvent("globe:tint", { detail: tint }));
    var b = best(); showBet(b); pick(chosen >= 0 ? chosen : b ? b.i : 0, true);
  }

  buttons.forEach(function (b, i) { b.addEventListener("click", function () { chosen = i; pick(i, true); }); });
  globe.addEventListener("globe:pick", function (e) { chosen = e.detail; pick(chosen, false); });
  // The world map can arrive after the forecast, so send the globe what it missed.
  globe.addEventListener("globe:ready", function () {
    if (tint) globe.dispatchEvent(new CustomEvent("globe:tint", { detail: tint }));
    if (shown >= 0) aim();
  });
  document.querySelectorAll(".obs-status").forEach(function (e) {
    var now = Date.now(), k = now < Date.parse(e.dataset.start) ? ["Scheduled", ""] : now < Date.parse(e.dataset.end) ? ["In its time slot now", "live"] : ["Awaiting data and processing", "wait"];
    e.textContent = k[0]; if (k[1]) e.classList.add(k[1]);
  });
  document.querySelectorAll(".mc time").forEach(function (t) {
    t.textContent = new Date(t.getAttribute("datetime")).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  });
  clocks(); setInterval(clocks, 15000);
  Promise.resolve(sites).then(function (s) { return Sky.load(s); }).then(show).catch(function () {
    if (!all) bet.textContent = "The forecast can't be loaded right now. Try again in a few minutes.";
  });
})();
