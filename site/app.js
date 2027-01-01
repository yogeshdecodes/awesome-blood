"use strict";
// The list lives in the repo. The bundled copy is only used if GitHub can't be reached.
const LIVE = "https://raw.githubusercontent.com/yogeshdecodes/awesome-blood/main/data/site.json";
const SITE = "https://blood.yogeshdecodes.com/";
const RED = "#c4122f", DIMPLE = "#dc5267", GHOST = "#edd0d6", STAIN = "#5a2a9c", INK = "#2b0a12", SLIDE = "#f8e9ec", SOFT = "#754852";
const FONT = '"Bricolage Grotesque", system-ui, sans-serif';
const PAGE = 60;
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("en-US");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const cv = $("map"), cx = cv.getContext("2d");

let cells = [], cats = [], groups = [], bounds = {}, view = "drop";
let since = "", until = "", only = "";            // only: "", "new" or "gain", set by the two tiles
let shown = [], limit = PAGE, selected = null, hover = null, filtering = false;
let W = 0, H = 0, dpr = 1, cam = { k: 1, x: 0, y: 0 }, fit = { k: 1, x: 0, y: 0 };
let morph = null, mouse = null, visible = true, running = false;

function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- layout ---------- */
const BASE = 3, GAP = 0.9;
const radius = stars => Math.sqrt(BASE * BASE + stars * 0.3); // area grows evenly with stars

// Half-width of a unit drop (belly circle of radius 1 at 0,0, tip at y = -1.85).
const EDGE = (() => {
  const pts = [];
  for (let i = 0; i <= 200; i++) {
    const t = i / 200, u = 1 - t;
    pts.push([-(u * u * u + 3 * u * u * t) * 1.85 - 3 * u * t * t * 0.667, 3 * u * t * t + t * t * t]);
  }
  return pts;
})();
function halfWidth(y) {
  if (y >= 0) return y >= 1 ? -1 : Math.sqrt(1 - y * y);
  if (y <= -1.85) return -1;
  let a = 0, b = EDGE.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; EDGE[m][0] < y ? (a = m) : (b = m); }
  const p = EDGE[a], q = EDGE[b];
  return p[1] + (q[1] - p[1]) * ((y - p[0]) / (q[0] - p[0] || 1));
}
function inDrop(x, y, r, s) {
  if (Math.abs(x) + r > halfWidth(y / s) * s) return false;
  for (let a = 0; a < 8; a++) {
    const t = a * Math.PI / 4;
    if (Math.abs(x + r * Math.cos(t)) > halfWidth((y + r * Math.sin(t)) / s) * s) return false;
  }
  return true;
}

function layoutDrop() {
  const big = cells.filter(c => c.r >= 4.2), small = cells.filter(c => c.r < 4.2);
  const pitch = (2 * BASE + GAP) / 1.7;            // sunflower spacing for the small cells
  let s = Math.sqrt((small.length * Math.PI * pitch * pitch + big.reduce((a, c) => a + Math.PI * (c.r + 3) ** 2, 0)) / 4.0);
  let slots = [], placed = [];
  for (let attempt = 0; attempt < 14; attempt++) {
    const rand = rng(7);
    placed = [];
    for (const c of big) {
      let best = null, bestGap = -1e9;
      if (!placed.length) best = [0, 0];
      else for (let i = 0; i < 2500 && (i < 60 || !best); i++) {
        const x = (rand() * 2 - 1) * s, y = (rand() * 2.85 - 1.85) * s;
        if (!inDrop(x, y, c.r + 2, s)) continue;
        let gap = 1e9;
        for (const p of placed) gap = Math.min(gap, Math.hypot(x - p[1], y - p[2]) - p[0].r - c.r);
        if (gap > GAP + 1 && gap > bestGap) { bestGap = gap; best = [x, y]; }
      }
      if (!best) { placed = null; break; }
      placed.push([c, best[0], best[1]]);
    }
    if (!placed) { s *= 1.05; continue; }
    slots = [];
    for (let n = 0; ; n++) {
      const d = pitch * Math.sqrt(n), t = n * 2.399963229728653;
      if (d > s * 1.86) break;
      const x = d * Math.cos(t), y = d * Math.sin(t);
      if (!inDrop(x, y, BASE, s)) continue;
      let ok = true;
      for (const p of placed) { const dx = x - p[1], dy = y - p[2], m = p[0].r + BASE + GAP * 0.6; if (dx * dx + dy * dy < m * m) { ok = false; break; } }
      if (ok) slots.push([x, y]);
    }
    if (slots.length >= small.length && slots.length < small.length * 1.025) break;
    s *= Math.sqrt(1 + (small.length * 1.012 - slots.length) / (slots.length + big.length * 4));
  }
  for (const [c, x, y] of placed) c.drop = [x, y];
  const rand = rng(3);
  while (slots.length > small.length) slots.splice(Math.floor(rand() * slots.length), 1);
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  small.forEach((c, i) => { c.drop = slots[i] || [0, s]; });
  bounds.drop = { x0: -s, x1: s, y0: -1.85 * s, y1: s };
}

function layoutGroups() {
  groups = cats.map((name, i) => {
    const mine = cells.filter(c => c.cat === i);
    const pack = d3.packSiblings(mine.map(c => ({ r: c.r + 0.5, c })));
    const e = d3.packEnclose(pack);
    return { name, i, n: mine.length, pack, e, r: e.r + 15 };
  }).filter(g => g.n).sort((a, b) => b.r - a.r);
  d3.packSiblings(groups);
  const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
  for (const g of groups) {
    for (const p of g.pack) p.c.groups = [g.x + p.x - g.e.x, g.y + p.y - g.e.y];
    b.x0 = Math.min(b.x0, g.x - g.r); b.x1 = Math.max(b.x1, g.x + g.r);
    b.y0 = Math.min(b.y0, g.y - g.r); b.y1 = Math.max(b.y1, g.y + g.r);
  }
  bounds.groups = b;
}

/* ---------- drawing ---------- */
function circles(g, list, scale = 1) {
  g.beginPath();
  for (const c of list) { const r = c.r * scale * (c.grow ?? 1); if (r > 0) { g.moveTo(c.dx + r, c.dy); g.arc(c.dx, c.dy, r, 0, 6.2832); } }
  g.fill();
}

function paint(g, k, opts = {}) {
  const on = [], off = [];
  for (const c of cells) (filtering && !c.match ? off : on).push(c);
  g.fillStyle = GHOST; circles(g, off);
  g.fillStyle = RED; circles(g, on);
  g.fillStyle = DIMPLE; circles(g, on.filter(c => c.r * k >= 3.6), 0.42);
  // the largest cells carry names, so give them a clean face
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const c of on) {
    const px = c.r * k;
    if (px < 15) continue;
    g.font = `600 10px ${FONT}`;
    c.tw ||= g.measureText(c.name).width / 10;
    const size = Math.min(c.r * 0.5, c.r * 1.72 / c.tw);
    if (size * k < 8.5 || (c.grow ?? 1) < 0.9) continue;
    g.fillStyle = RED; g.beginPath(); g.arc(c.dx, c.dy, c.r * 0.5, 0, 6.2832); g.fill();
    g.fillStyle = "#fff"; g.font = `600 ${size}px ${FONT}`; g.fillText(c.name, c.dx, c.dy + size * 0.05);
  }
  for (const c of [hover, opts.focus ?? selected]) {
    if (!c) continue;
    const r = Math.max(c.r, 5 / k);
    if (c.r * k < 15) { // big cells keep their name and only get the ring
      g.fillStyle = SLIDE; g.beginPath(); g.arc(c.dx, c.dy, r + 8 / k, 0, 6.2832); g.fill();
      g.fillStyle = STAIN; g.beginPath(); g.arc(c.dx, c.dy, r, 0, 6.2832); g.fill();
    }
    g.strokeStyle = STAIN; g.lineWidth = 2.5 / k; g.beginPath(); g.arc(c.dx, c.dy, r + 5 / k, 0, 6.2832); g.stroke();
  }
}

function groupLabels(g, k, alpha) {
  if (alpha <= 0) return;
  g.globalAlpha = alpha; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  for (const gr of groups) {
    const px = Math.max(11, Math.min(17, gr.r * k * 0.17)) / k;
    g.font = `600 ${px}px ${FONT}`;
    const words = gr.name.replace(" and ", " & ").split(" "), lines = [""];
    for (const w of words) { const next = (lines.at(-1) + " " + w).trim(); if (lines.at(-1) && g.measureText(next).width > gr.r * 1.7) lines.push(w); else lines[lines.length - 1] = next; }
    if (gr.r * k < 26) continue;
    const y0 = gr.y + gr.r - 15 - lines.length * px * 0.35;
    lines.forEach((t, i) => {
      const y = y0 + i * px * 1.08;
      g.strokeStyle = SLIDE; g.lineWidth = px * 0.42; g.strokeText(t, gr.x, y);
      g.fillStyle = INK; g.fillText(t, gr.x, y);
    });
  }
  g.globalAlpha = 1;
}

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
function place(now) {
  let moving = false, m = 1;
  if (morph) { m = (now - morph.start) / morph.time; if (m >= 1) morph = null; else moving = true; }
  const beat = calm ? -1 : (now % 2600) / 2600;       // one slow pulse travels out from the centre
  const mx = mouse && (mouse.x - cam.x) / cam.k, my = mouse && (mouse.y - cam.y) / cam.k, reach = 46 / cam.k;
  const span = bounds.drop.x1 * 2.1;
  for (const c of cells) {
    const to = c[view];
    let x = to[0], y = to[1];
    c.grow = 1;
    if (moving) {
      const t = ease(Math.max(0, Math.min(1, m * 1.5 - c.lag * 0.5)));
      if (morph.intro) { c.grow = t; y -= (1 - t) * 60; }
      else { x = c.from[0] + (to[0] - c.from[0]) * t; y = c.from[1] + (to[1] - c.from[1]) * t; }
    }
    if (beat >= 0 && !moving) {
      const d = Math.hypot(x, y) || 1, w = d / span - beat * 1.6 + 0.1;
      if (w > -0.12 && w < 0.12) { const p = Math.cos(w / 0.12 * Math.PI / 2) * 3.2; x += x / d * p; y += y / d * p; }
    }
    if (mouse && !drag) {
      const dx = x - mx, dy = y - my, d = Math.hypot(dx, dy);
      if (d < reach && d > c.r && c.r < 20) { const p = (1 - d / reach) ** 2 * 11 / cam.k; x += dx / d * p; y += dy / d * p; }
    }
    c.dx = x; c.dy = y;
  }
  return moving;
}

function frame(now) {
  running = false;
  if (!visible || !cells.length) return;
  const moving = place(now);
  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.clearRect(0, 0, cv.width, cv.height);
  cx.setTransform(cam.k * dpr, 0, 0, cam.k * dpr, cam.x * dpr, cam.y * dpr);
  paint(cx, cam.k);
  if (view === "groups") groupLabels(cx, cam.k, moving ? Math.max(0, (now - morph.start) / morph.time * 3 - 2) : 1);
  if (!calm || moving) tick();
}
function tick() { if (!running) { running = true; requestAnimationFrame(frame); } }

function fitTo(b, w, h, pad) {
  const k = Math.min((w - pad.l - pad.r) / (b.x1 - b.x0), (h - pad.t - pad.b) / (b.y1 - b.y0));
  return { k, x: pad.l + (w - pad.l - pad.r) / 2 - k * (b.x0 + b.x1) / 2, y: pad.t + (h - pad.t - pad.b) / 2 - k * (b.y0 + b.y1) / 2 };
}
function resize(keep) {
  const r = cv.getBoundingClientRect();
  if (!r.width) return;
  dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (!bounds[view]) return;
  const small = W < 700;
  fit = fitTo(bounds[view], W, H, small ? { l: 12, r: 12, t: 108, b: 92 } : { l: 24, r: 24, t: 24, b: view === "groups" ? 84 : 36 });
  if (!keep) cam = { ...fit };
  tick();
}
function setView(v) {
  if (v === view) return;
  for (const c of cells) c.from = [c.dx, c.dy];
  view = v; mouse = null;
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === v));
  if (!calm) morph = { start: performance.now(), time: 1700 };
  resize(); writeUrl();
}

/* ---------- pointer ---------- */
let drag = null;
const touches = new Map();
function cellAt(px, py) {
  const x = (px - cam.x) / cam.k, y = (py - cam.y) / cam.k;
  let best = null, bd = 9 / cam.k;
  for (const c of cells) { if (filtering && !c.match) continue; const d = Math.hypot(c.dx - x, c.dy - y) - c.r; if (d < bd) { bd = d; best = c; } }
  return best;
}
function zoomAt(px, py, f) {
  const k = Math.max(fit.k * 0.8, Math.min(fit.k * 24, cam.k * f)), q = k / cam.k;
  cam = { k, x: px - (px - cam.x) * q, y: py - (py - cam.y) * q };
  tick();
}
const at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cv.addEventListener("wheel", e => {
  if (innerWidth <= 860 && !e.ctrlKey) return;
  e.preventDefault(); const p = at(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
}, { passive: false });
cv.addEventListener("pointerdown", e => {
  const p = at(e); touches.set(e.pointerId, p); cv.setPointerCapture(e.pointerId);
  drag = { ...p, cx: cam.x, cy: cam.y, moved: false };
});
cv.addEventListener("pointermove", e => {
  const p = at(e);
  if (touches.has(e.pointerId)) {
    if (touches.size === 2) {
      const [a, b] = [...touches.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y);
      touches.set(e.pointerId, p);
      const [c, d] = [...touches.values()];
      zoomAt((c.x + d.x) / 2, (c.y + d.y) / 2, Math.hypot(c.x - d.x, c.y - d.y) / (d0 || 1));
      drag.moved = true; return;
    }
    touches.set(e.pointerId, p);
    if (Math.hypot(p.x - drag.x, p.y - drag.y) > 5) drag.moved = true;
    if (drag.moved) { cam.x = drag.cx + p.x - drag.x; cam.y = drag.cy + p.y - drag.y; cv.classList.add("drag"); tip(null); tick(); }
    return;
  }
  if (e.pointerType === "touch") return;
  mouse = p; hover = cellAt(p.x, p.y); cv.classList.toggle("hit", !!hover); tip(hover, p); tick();
});
function release(e, tap) {
  touches.delete(e.pointerId); cv.classList.remove("drag");
  if (tap && drag && !drag.moved) { const p = at(e), c = cellAt(p.x, p.y); if (c) open(c); }
  if (!touches.size) drag = null;
}
cv.addEventListener("pointerup", e => release(e, true));
cv.addEventListener("pointercancel", e => release(e, false));
cv.addEventListener("pointerleave", () => { mouse = hover = null; tip(null); tick(); });
function tip(c, p) {
  const t = $("tip");
  t.hidden = !c;
  if (!c) return;
  const b = document.createElement("b"); b.textContent = c.name;
  t.replaceChildren(b, `${c.stars ? fmt(c.stars) + (c.stars === 1 ? " star, " : " stars, ") : ""}${cats[c.cat]}${c.gain > 0 ? ` (+${fmt(c.gain)} since ${day(since)})` : ""}`);
  const r = t.getBoundingClientRect();
  t.style.transform = `translate(${Math.min(W - r.width - 8, p.x + 16)}px,${p.y + r.height + 24 > H ? p.y - r.height - 12 : p.y + 18}px)`;
}

/* ---------- list ---------- */
const slug = name => name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
const day = (iso, opts) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC", ...opts });
const isNew = c => c.created >= since && c.created !== "";
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; return n; };
function icon(cat) {
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), u = document.createElementNS(NS, "use");
  s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "icons.svg#" + slug(cats[cat])); s.append(u);
  return s;
}
function pulse() {
  const gained = cells.reduce((a, c) => a + Math.max(0, c.gain), 0), fresh = cells.filter(isNew).length;
  if (!gained) return;
  $("pulse-t").textContent = `${day(since)} to ${day(until)}`;
  $("t-new").firstChild.textContent = fmt(fresh); $("t-gain").firstChild.textContent = "+" + fmt(gained);
  const top = cells.filter(c => c.stars - c.gain < 500 && c.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 3);
  $("rise-list").replaceChildren(...top.map(c => {
    const li = document.createElement("li"), b = document.createElement("button"), bar = el("i", "", "");
    b.type = "button"; b.dataset.rank = c.rank; bar.style.width = c.gain / top[0].gain * 100 + "%";
    b.append(el("b", "", c.name), el("span", "up", `+${fmt(c.gain)} stars`), bar); li.append(b); return li;
  }));
  $("pulse").hidden = false;
}
function apply(reset = true) {
  const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean), cat = $("cat").value, demo = $("demo").checked;
  filtering = !!(words.length || cat !== "" || demo || only);
  for (const k of ["new", "gain"]) $("t-" + k).setAttribute("aria-pressed", String(only === k));
  $("rise").hidden = filtering;
  shown = [];
  for (const c of cells) {
    c.match = (cat === "" || c.cat === +cat) && (!demo || c.demo) && (!only || (only === "new" ? isNew(c) : c.gain > 0)) && words.every(w => c.hay.includes(w));
    if (c.match) shown.push(c);
  }
  const sort = $("sort").value, phrase = words.join(" ");
  if (sort === "gain") shown.sort((a, b) => b.gain - a.gain || a.rank - b.rank);
  else if (sort === "new") shown.sort((a, b) => b.created.localeCompare(a.created) || a.rank - b.rank);
  else if (sort === "name") shown.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === "random") shown = shown.map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  else if (phrase) { // an exact name or owner comes first, then most stars
    const score = c => (c.name.toLowerCase() === phrase || c.repo.toLowerCase().split("/").concat(c.repo.toLowerCase()).includes(phrase) ? 1 : 0);
    shown.sort((a, b) => score(b) - score(a) || a.rank - b.rank);
  }
  if (reset) limit = PAGE;
  renderList(); writeUrl(); tick();
}
function renderList() {
  const frag = document.createDocumentFragment();
  for (const c of shown.slice(0, limit)) {
    const li = document.createElement("li"), b = document.createElement("button"), t = el("span", "t", "");
    b.type = "button"; b.dataset.rank = c.rank;
    t.append(el("b", "", c.name)); 
    if (c.stars) { const s = el("span", "", ""); if (c.gain > 0) s.append(el("span", "up", `+${fmt(c.gain)} `)); s.append(`★ ${fmt(c.stars)}`); t.append(s); }
    const body = el("span", "", ""); body.append(t, el("span", "o", c.repo.split("/")[0]), el("span", "x", c.text));
    b.append(icon(c.cat), body);
    li.append(b); frag.append(li);
  }
  $("list").replaceChildren(frag);
  $("more").hidden = shown.length <= limit;
  $("empty").hidden = shown.length > 0;
  $("count").textContent = `${fmt(shown.length)} ${shown.length === 1 ? "project" : "projects"}`;
}
function clearFilters() { $("q").value = ""; $("cat").value = ""; $("demo").checked = false; only = ""; apply(); }

/* ---------- detail ---------- */
let readmeFor = 0, scrolled = 0;
const README_CSS = "body{font:16px/1.55 system-ui,sans-serif;color:#2b0a12;margin:16px;overflow-wrap:anywhere}img,video{max-width:100%;height:auto}pre{overflow:auto;background:#f8e9ec;padding:12px;border-radius:6px;font-size:14px}code{font-size:.9em}table{display:block;overflow:auto;border-collapse:collapse}td,th{border:1px solid #e6cbd1;padding:5px 9px}a{color:#970c22}h1{font-size:24px}h2{font-size:20px}h3{font-size:17px}svg.octicon{display:none}";
function showReadme(repo, html, job) {
  const box = $("d-readme"), status = $("d-status"), failed = "Couldn't show the README here. Open the project on GitHub to read it.";
  const doc = new DOMParser().parseFromString(html, "text/html");
  const folder = (doc.querySelector("[data-path]")?.dataset.path || "").replace(/[^/]*$/, "");
  const raw = `https://raw.githubusercontent.com/${repo}/HEAD/`, viaGitHub = `https://github.com/${repo}/raw/HEAD/`;
  // A leading slash means the top of the repo.
  const file = src => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(src) ? src : src.startsWith("/") ? new URL("." + src, raw).href : new URL(src, raw + folder).href;
  for (const n of doc.querySelectorAll("[src]")) n.setAttribute("src", file(n.getAttribute("src")));
  for (const n of doc.querySelectorAll("[poster]")) n.setAttribute("poster", file(n.getAttribute("poster")));
  for (const n of doc.querySelectorAll("[srcset]")) n.setAttribute("srcset", n.getAttribute("srcset").split(/,\s+/).map(s => { const [u, ...size] = s.trim().split(/\s+/); return [file(u), ...size].join(" "); }).join(", "));
  for (const n of doc.querySelectorAll(".js-render-enrichment-loader")) n.remove(); // GitHub's diagram spinner needs its scripts
  // No scripts can run in this frame: the sandbox and the policy both forbid them, so README content can't touch this page.
  // A new frame each time, because changing srcdoc in place adds a step to the Back button.
  const f = document.createElement("iframe");
  f.title = "Project README"; f.setAttribute("sandbox", "allow-same-origin allow-popups allow-popups-to-escape-sandbox");
  f.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https:; media-src https:; style-src 'unsafe-inline'"><base href="https://github.com/${repo}/blob/HEAD/${folder}" target="_blank"><style>${README_CSS}</style>${doc.body.innerHTML}`;
  let wired = false;
  const wire = () => {
    const d = f.contentDocument;
    if (wired || job !== readmeFor || d?.URL !== "about:srcdoc" || d.readyState === "loading") return;
    wired = true;
    const retry = img => { // large files (Git LFS) and the odd failed request: ask GitHub itself, once
      if (img.dataset.again || !img.src.startsWith(raw)) return;
      img.dataset.again = "1"; img.src = viaGitHub + img.src.slice(raw.length);
    };
    d.addEventListener("error", e => { if (e.target.tagName === "IMG") retry(e.target); }, true);
    for (const img of d.images) if (img.complete && img.src && !img.naturalWidth) retry(img);
    d.addEventListener("click", e => { // links to a heading scroll here instead of opening GitHub
      const to = e.target.closest?.('a[href^="#"]')?.getAttribute("href").slice(1);
      if (to === undefined) return;
      let id = to; try { id = decodeURIComponent(to); } catch {}
      const target = d.getElementById("user-content-" + id) || d.getElementById(id);
      if (target) { e.preventDefault(); d.defaultView.scrollTo(0, target.getBoundingClientRect().top + d.defaultView.scrollY - 12); }
    });
    const empty = !d.body.innerText.trim() && !d.querySelector("img,video");
    box.hidden = empty; status.textContent = empty ? failed : "";
  };
  f.addEventListener("load", wire);
  box.hidden = false; box.replaceChildren(f);
  const poll = setInterval(() => { wire(); if (wired || job !== readmeFor) clearInterval(poll); }, 50);
  setTimeout(() => { clearInterval(poll); if (!wired && job === readmeFor) { box.hidden = true; status.textContent = failed; } }, 15000);
}
async function open(c, push = true) {
  if (!selected) scrolled = $("browse").scrollTop;
  selected = c;
  $("browse").hidden = true; $("detail").hidden = false; $("detail").scrollTop = 0;
  $("d-name").textContent = c.name; $("d-owner").textContent = c.repo; $("d-text").textContent = c.text;
  $("d-stars").textContent = fmt(c.stars); if (c.gain > 0) $("d-stars").prepend(el("span", "up", `+${fmt(c.gain)} since ${day(since)}`), "  ");
  $("d-made-row").hidden = !c.created; if (c.created) $("d-made").textContent = day(c.created, { year: "numeric" });
  $("d-icon").firstElementChild.setAttribute("href", "icons.svg#" + slug(cats[c.cat]));
  $("d-rank").textContent = `${fmt(c.rank)} of ${fmt(cells.length)}`;
  $("d-cat").textContent = cats[c.cat];
  $("d-repo").href = `https://github.com/${c.repo}`;
  $("d-demo").hidden = !c.demo; if (c.demo) $("d-demo").href = c.demo;
  if (push) { writeUrl(); $("d-name").focus({ preventScroll: true }); if (innerWidth <= 860) $("detail").scrollIntoView(); }
  tick();
  const box = $("d-readme"), status = $("d-status"), job = ++readmeFor;
  box.hidden = true; box.replaceChildren(); status.textContent = "Loading…";
  try {
    const r = await fetch(`https://api.github.com/repos/${c.repo}/readme`, { headers: { Accept: "application/vnd.github.html" } });
    if (job !== readmeFor) return;
    if (r.status === 404) { status.textContent = "This project has no README."; return; }
    if (!r.ok) throw new Error(r.status);
    const html = await r.text();
    if (job !== readmeFor) return;
    showReadme(c.repo, html, job);
  } catch {
    if (job === readmeFor) status.textContent = "Couldn't load the README here. Open the project on GitHub to read it.";
  }
}
function close() {
  if (!selected) return;
  const rank = selected.rank;
  selected = null; readmeFor++; $("d-readme").replaceChildren();
  $("detail").hidden = true; $("browse").hidden = false; $("browse").scrollTop = scrolled;
  $("list").querySelector(`[data-rank="${rank}"]`)?.focus({ preventScroll: true });
  writeUrl(); tick();
}

/* ---------- url ---------- */
let ready = false;
function link() {
  const u = new URLSearchParams();
  if (selected) u.set("p", selected.repo);
  else {
    if ($("q").value.trim()) u.set("q", $("q").value.trim());
    if ($("cat").value !== "") u.set("c", cats[+$("cat").value]);
    if ($("demo").checked) u.set("demo", "1");
    if (only) u.set("show", only);
  }
  if (view !== "drop") u.set("view", view);
  const s = u.toString().replaceAll("%2F", "/");
  return s ? "?" + s : "";
}
function writeUrl() { if (ready) history.replaceState(null, "", location.pathname + link()); }

/* ---------- share ---------- */
function drawCard() {
  const card = $("card"), g = card.getContext("2d"), w = 1200, h = 675, c = selected;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = SLIDE; g.fillRect(0, 0, w, h);
  const f = fitTo(bounds[view], w, h, { l: 560, r: 30, t: 24, b: 24 });
  const keepHover = hover, keepFilter = filtering; hover = null; if (c) filtering = false;
  for (const x of cells) { [x.dx, x.dy] = x[view]; x.grow = 1; }
  g.setTransform(f.k, 0, 0, f.k, f.x, f.y);
  paint(g, f.k);
  if (view === "groups") groupLabels(g, f.k, 1);
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (c) { // line from the name to its cell
    const x = f.x + c.dx * f.k, y = f.y + c.dy * f.k;
    g.strokeStyle = STAIN; g.lineWidth = 2.5; g.beginPath(); g.moveTo(60, 372); g.lineTo(500, 372); g.lineTo(x - c.r * f.k - 7, y); g.stroke();
  }
  hover = keepHover; filtering = keepFilter;
  g.textAlign = "left"; g.textBaseline = "alphabetic";
  const text = (t, x, y, size, weight, color, max) => {
    g.fillStyle = color;
    do g.font = `${weight} ${size}px ${FONT}`; while (max && g.measureText(t).width > max && (size -= 2) > 14);
    g.fillText(t, x, y);
  };
  if (c) {
    text(c.name, 60, 346, 84, 800, INK, 450);
    text(`Cell ${fmt(c.rank)} of ${fmt(cells.length)}`, 60, 424, 36, 600, STAIN, 440);
    text("in the drop of everything built with Blood", 60, 462, 24, 400, SOFT);
  } else {
    text("Blood Count", 60, 300, 84, 800, INK, 470);
    const q = $("q").value.trim(), cat = $("cat").value;
    const what = filtering ? [q && `“${q}”`, cat !== "" && cats[+cat], $("demo").checked && "with a demo", only === "new" && `new since ${day(since)}`, only === "gain" && `gaining stars since ${day(since)}`].filter(Boolean).join(", ") : "";
    text(`${fmt(shown.length)} projects built with Blood`, 60, 358, 32, 600, RED, 470);
    text(what || "One cell each", 60, 400, 26, 400, SOFT, 470);
  }
  text("blood.yogeshdecodes.com", 60, 622, 26, 600, INK);
}
function share() {
  drawCard();
  const c = selected, url = SITE + link();
  const text = c ? `${c.name} is cell ${fmt(c.rank)} of ${fmt(cells.length)} in the Blood drop 🩸\n\nFind yours:`
    : filtering ? `${fmt(shown.length)} projects built with Blood 🩸\n\nEvery cell is one:` : `${fmt(cells.length)} projects built with Blood, in one drop 🩸\n\nEvery cell is a project:`;
  $("s-x").href = "https://x.com/intent/post?" + new URLSearchParams({ text, url });
  $("s-msg").textContent = ""; $("dlg-t").textContent = c ? `Share ${c.name}` : "Share this view";
  $("dlg").showModal(); tick();
}
const blob = () => new Promise(r => $("card").toBlob(r, "image/png"));
const say = t => { $("s-msg").textContent = t; };

/* ---------- start ---------- */
$("q").addEventListener("input", () => apply());
for (const id of ["cat", "sort", "demo"]) $(id).addEventListener("change", () => apply());
for (const k of ["new", "gain"]) $("t-" + k).addEventListener("click", () => { only = only === k ? "" : k; $("sort").value = only === "gain" ? "gain" : "stars"; apply(); });
$("rise-list").addEventListener("click", e => { const b = e.target.closest("button"); if (b) open(cells[b.dataset.rank - 1]); });
$("list").addEventListener("click", e => { const b = e.target.closest("button"); if (b) open(cells[b.dataset.rank - 1]); });
$("list").addEventListener("pointerover", e => { const b = e.target.closest("button"); hover = b ? cells[b.dataset.rank - 1] : null; tick(); });
$("list").addEventListener("pointerleave", () => { hover = null; tick(); });
$("more").addEventListener("click", () => { const n = limit; limit += PAGE; renderList(); $("list").children[n]?.firstChild.focus(); });
$("clear").addEventListener("click", clearFilters);
$("back").addEventListener("click", close);
$("d-cat").addEventListener("click", () => { const c = selected.cat; close(); clearFilters(); $("cat").value = c; apply(); $("browse").scrollTop = 0; });
$("share").addEventListener("click", share);
$("d-share").addEventListener("click", share);
$("s-close").addEventListener("click", () => $("dlg").close());
$("s-copy").addEventListener("click", async () => {
  try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob() })]); say("Image copied."); }
  catch { say("Your browser blocked copying. Use Download instead."); }
});
$("s-link").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(SITE + link()); say("Link copied."); } catch { say("Your browser blocked copying."); }
});
$("s-save").addEventListener("click", async () => {
  const a = document.createElement("a"); a.href = URL.createObjectURL(await blob()); a.download = "blood-count.png"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
for (const b of document.querySelectorAll("[data-view]")) b.addEventListener("click", () => setView(b.dataset.view));
$("zin").addEventListener("click", () => zoomAt(W / 2, H / 2, 1.6));
$("zout").addEventListener("click", () => zoomAt(W / 2, H / 2, 1 / 1.6));
$("zfit").addEventListener("click", () => { cam = { ...fit }; tick(); });
addEventListener("keydown", e => {
  if (e.key === "/" && !/INPUT|SELECT/.test(document.activeElement.tagName) && !$("dlg").open) { e.preventDefault(); close(); $("q").focus(); }
  if (e.key === "Escape" && selected && !$("dlg").open) close();
});
new ResizeObserver(() => resize()).observe(cv);
new IntersectionObserver(es => { visible = es.at(-1).isIntersecting; if (visible) tick(); }).observe(cv);

async function load() {
  const get = async (u, ms) => { const r = await fetch(u, { cache: "no-cache", signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  try { return await get(LIVE, 8000); } catch { return get("data.json", 30000); }
}
(async () => {
  let data;
  try { data = await load(); } catch { $("intro").textContent = "The list didn't load. Refresh the page to try again."; return; }
  cats = data.categories; since = data.since || ""; until = data.date;
  const rand = rng(1);
  cells = data.projects.map(([repo, name, text, stars, cat, demo, gain = 0, created = ""], i) => ({
    repo, name, text, stars, cat, gain, created, demo: /^https:\/\//.test(demo) ? demo : "", rank: i + 1, r: radius(stars), lag: rand(), match: true,
    hay: `${repo} ${name} ${text} ${cats[cat]}`.toLowerCase(),
  }));
  layoutDrop(); layoutGroups();
  for (const c of cells) { [c.dx, c.dy] = c.drop; }
  const counts = cats.map((n, i) => [n, i, cells.filter(c => c.cat === i).length]);
  $("cat").append(...counts.map(([n, i, k]) => new Option(`${n} (${fmt(k)})`, i)));
  $("intro").textContent = `${fmt(cells.length)} projects built with Blood. Every cell is one of them.`;
  const u = new URLSearchParams(location.search), v = u.get("view"), ci = cats.indexOf(u.get("c"));
  $("q").value = u.get("q") || ""; if (ci >= 0) $("cat").value = ci; $("demo").checked = u.get("demo") === "1";
  if (since) pulse();
  if (since && ["new", "gain"].includes(u.get("show"))) { only = u.get("show"); if (only === "gain") $("sort").value = "gain"; }
  if (v === "groups") { view = v; for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === v)); }
  if (!calm) morph = { start: performance.now(), time: 1800, intro: true };
  apply(); resize();
  const p = (u.get("p") || "").toLowerCase(), hit = p && cells.find(c => c.repo.toLowerCase() === p);
  if (hit) open(hit, false);
  ready = true;
  document.fonts?.ready.then(() => { for (const c of cells) c.tw = 0; tick(); });
})();
