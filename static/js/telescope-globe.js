/* telescope-globe.js: a globe you can turn, showing where the telescopes are and which side
 * of the Earth is in darkness now. Uses d3-geo (vendor/) and globe-world.json.
 * <div class="tel-globe" data-sites='[{name,lat,lon,url?}]' [data-spin]><canvas></canvas></div> */
(function () {
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches, rad = Math.PI / 180;

  // Where the Sun is overhead at a given time, [lon, lat]
  function sun(t) {
    var n = t / 864e5 - 10957.5, g = (357.529 + 0.98560028 * n) * rad;
    var l = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
    var ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / rad;
    var lon = ra - (280.46061837 + 360.98564736629 * n);
    return [((lon % 360) + 540) % 360 - 180, Math.asin(Math.sin(e) * Math.sin(l)) / rad];
  }
  function sunHeight(lon, lat) {
    return 90 - d3.geoDistance([lon, lat], sun(Date.now())) / rad;
  }

  function clocks() {
    document.querySelectorAll(".tel-fact").forEach(function (el) {
      var h = sunHeight(+el.dataset.lon, +el.dataset.lat), out = el.querySelector(".tel-now");
      var time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: el.dataset.tz });
      var what = h < -18 ? "Fully dark there now" : h < -0.8 ? "Twilight there now" : "Daytime there now";
      out.textContent = what + ", " + time + " local time";
      out.classList.toggle("day", h >= -0.8);
      out.hidden = false;
    });
  }

  function globe(el, world) {
    var canvas = el.querySelector("canvas"), c = canvas.getContext("2d");
    var sites = JSON.parse(el.dataset.sites), list = Array.from(document.querySelectorAll(".tel-sites a"));
    var proj = d3.geoOrthographic().clipAngle(90).precision(0.4), path = d3.geoPath(proj, c);
    var grid = d3.geoGraticule10(), size = 0, scale = 1, hot = -1, anim = 0, spin = !!el.dataset.spin && !calm, visible = true;
    var turn = [-sites[0].lon, Math.max(-35, Math.min(35, -sites[0].lat))];

    function resize() {
      var s = canvas.clientWidth, d = Math.min(window.devicePixelRatio || 1, 2);
      if (!s) return;
      size = s; canvas.width = canvas.height = Math.round(s * d); c.setTransform(d, 0, 0, d, 0, 0); draw();
    }
    function shape(o) { c.beginPath(); path(o); }
    function front(s) { return d3.geoDistance([s.lon, s.lat], [-turn[0], -turn[1]]) < 1.52; }

    function draw() {
      if (!size) return;
      var m = size / 2, r = size * 0.43 * scale, g;
      proj.translate([m, m]).scale(r).rotate([turn[0], turn[1]]);
      c.clearRect(0, 0, size, size);
      g = c.createRadialGradient(m, m, r * 0.97, m, m, r * 1.13);
      g.addColorStop(0, "rgba(96,165,250,.42)"); g.addColorStop(1, "rgba(96,165,250,0)");
      c.fillStyle = g; c.fillRect(0, 0, size, size);
      g = c.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.1, m, m, r);
      g.addColorStop(0, "#1c4673"); g.addColorStop(1, "#0a1c36");
      shape({ type: "Sphere" }); c.fillStyle = g; c.fill();
      shape(grid); c.strokeStyle = "rgba(148,190,255,.11)"; c.lineWidth = 0.7; c.stroke();
      shape(world.land); c.fillStyle = "#57806b"; c.fill(); c.strokeStyle = "#8fb59c"; c.lineWidth = 0.7; c.stroke();
      shape(world.borders); c.strokeStyle = "rgba(10,28,54,.45)"; c.lineWidth = 0.7; c.stroke();
      var s = sun(Date.now()), dark = [s[0] + 180, -s[1]];
      [90, 84, 78, 72].forEach(function (a) { // sunset to full darkness, in steps
        shape(d3.geoCircle().center(dark).radius(a)()); c.fillStyle = "rgba(2,5,16,.2)"; c.fill();
      });
      if (sites.length === 2 && !el.dataset.spin) {
        shape({ type: "LineString", coordinates: [[sites[1].lon, sites[1].lat], [sites[0].lon, sites[0].lat]] });
        c.strokeStyle = "#fbbf24"; c.setLineDash([4, 4]); c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
      }
      sites.forEach(function (p, i) {
        if (!front(p)) return;
        var q = proj([p.lon, p.lat]), on = i === hot || (hot < 0 && !el.dataset.spin && i === 0), k = on ? 6.5 : 5;
        c.beginPath(); c.arc(q[0], q[1], k + 7, 0, 7); c.fillStyle = p.tint || "#fbbf24"; c.globalAlpha = on ? 0.35 : 0.18; c.fill(); c.globalAlpha = 1;
        c.beginPath(); c.arc(q[0], q[1], k, 0, 7); c.fillStyle = p.tint || "#fbbf24"; c.fill(); c.strokeStyle = "#1a1200"; c.lineWidth = 1.5; c.stroke();
        if (p.note && !on) { // its chance, on the side away from a close neighbor
          var side = sites.some(function (o) { if (o === p || !front(o)) return false; var z = proj([o.lon, o.lat]); return z[0] > q[0] && Math.hypot(z[0] - q[0], z[1] - q[1]) < 70; }) ? -1 : 1;
          c.font = "600 13px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif"; c.textBaseline = "middle"; c.textAlign = side > 0 ? "left" : "right";
          c.lineWidth = 3; c.strokeStyle = "rgba(8,12,22,.85)"; c.strokeText(p.note, q[0] + side * 15, q[1]); c.fillStyle = "#fff"; c.fillText(p.note, q[0] + side * 15, q[1]); c.textAlign = "left";
        }
        if (on) {
          c.font = "600 14px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
          var label = p.name + (p.note ? "  " + p.note : ""), w = c.measureText(label).width + 20, x = Math.max(4, Math.min(size - w - 4, q[0] - w / 2)), y = q[1] - 46;
          c.beginPath(); c.roundRect ? c.roundRect(x, y, w, 28, 6) : c.rect(x, y, w, 28);
          c.fillStyle = "rgba(8,12,22,.92)"; c.fill(); c.fillStyle = "#fff"; c.textBaseline = "middle"; c.fillText(label, x + 10, y + 14.5);
        }
      });
      if (hot >= 0) { // lets the page draw a line from the chosen dot
        var h = proj([sites[hot].lon, sites[hot].lat]);
        el.dispatchEvent(new CustomEvent("globe:spot", { detail: { x: h[0], y: h[1], front: front(sites[hot]) } }));
      }
    }

    function fly(i, zoom) {
      spin = false; hot = i; cancelAnimationFrame(anim);
      list.forEach(function (a, j) { a.classList.toggle("on", j === i); });
      var a = turn.slice(), z = scale, b = [-sites[i].lon, Math.max(-50, Math.min(50, -sites[i].lat * 0.8))], t0 = null;
      var dx = ((b[0] - a[0]) % 360 + 540) % 360 - 180;
      if (calm) { turn = b; scale = zoom; draw(); return; }
      (function step(t) {
        if (t0 === null && t) t0 = t;
        var k = t ? Math.min(1, (t - t0) / 1400) : 0, e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2;
        turn = [a[0] + dx * e, a[1] + (b[1] - a[1]) * e]; scale = z + (zoom - z) * e; draw();
        if (k < 1) anim = requestAnimationFrame(step);
      })(0);
    }

    function at(ev) {
      var b = canvas.getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top, best = -1, d = 24;
      sites.forEach(function (p, i) {
        if (!front(p)) return;
        var q = proj([p.lon, p.lat]), e = Math.hypot(q[0] - x, q[1] - y);
        if (e < d) { d = e; best = i; }
      });
      return best;
    }
    var from = null;
    canvas.addEventListener("pointerdown", function (ev) {
      from = { x: ev.clientX, y: ev.clientY, t: turn.slice(), moved: false }; spin = false; cancelAnimationFrame(anim);
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener("pointermove", function (ev) {
      if (!from) { if (ev.pointerType === "mouse") canvas.style.cursor = at(ev) >= 0 ? "pointer" : ""; return; }
      var dx = ev.clientX - from.x, dy = ev.clientY - from.y, k = 57.3 / (size * 0.43 * scale);
      if (Math.hypot(dx, dy) > 5) { from.moved = true; canvas.classList.add("turning"); }
      if (from.moved) { turn = [from.t[0] + dx * k, Math.max(-85, Math.min(85, from.t[1] - dy * k))]; draw(); }
    });
    function end(ev) {
      if (from && !from.moved && ev.type === "pointerup") {
        var i = at(ev);
        if (i >= 0) { fly(i, scale); el.dispatchEvent(new CustomEvent("globe:pick", { detail: i })); if (sites[i].url) location.hash = sites[i].url; }
      }
      from = null; canvas.classList.remove("turning");
    }
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    list.forEach(function (a, i) {
      a.addEventListener("pointerenter", function (ev) { if (ev.pointerType === "mouse") fly(i, 1); });
      a.addEventListener("focus", function () { fly(i, 1); });
    });
    document.querySelectorAll(".tel-fact").forEach(function (f, i) {
      var b = f.querySelector(".tel-turn");
      if (b) b.addEventListener("click", function () { fly(i, scale); if (innerWidth <= 800) canvas.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" }); });
    });

    // The Astronomy page colors the dots by weather and turns the globe to a chosen site.
    function tint(t) { sites.forEach(function (p, i) { p.tint = t[i].color; p.note = t[i].note; }); draw(); }
    el.addEventListener("globe:show", function (e) { fly(e.detail, 1); });
    el.addEventListener("globe:tint", function (e) { tint(e.detail); });

    el.dispatchEvent(new CustomEvent("globe:ready"));

    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(canvas);
    resize();
    setInterval(draw, 60000);
    if (el.dataset.spin) {
      var last = 0;
      requestAnimationFrame(function roll(t) {
        if (!spin) return;
        if (visible && t - last > 30) { turn[0] += Math.min(t - last, 60) * 0.004; last = t; draw(); }
        requestAnimationFrame(roll);
      });
    } else {
      if (!calm) turn = [turn[0] + 75, turn[1] * 0.3];
      fly(0, 1);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!window.d3) return;
    clocks(); setInterval(clocks, 30000);
    var els = document.querySelectorAll(".tel-globe");
    if (!els.length) return;
    fetch("/js/globe-world.json").then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (w) { els.forEach(function (el) { globe(el, w); }); })
      .catch(function () { els.forEach(function (el) { el.hidden = true; }); });
  });
})();
