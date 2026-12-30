// UT Golf Club — White Longhorns · 18-Hole 3D LiDAR Caddie
(() => {
"use strict";

const DEFAULT_BAG = [
  { id: "DR",  short: "DR",     name: "Driver",           yds: 255, min: 200, max: 300, mL: 10, mR: 35, dy: 10,  apex: 31, cut: -6.5, teeOpt: true },
  { id: "3W",  short: "3W",     name: "3-wood",           yds: 235, min: 185, max: 275, mL: 10, mR: 30, dy: 9,   apex: 29, cut: -5.2, teeOpt: true },
  { id: "3H",  short: "3H",     name: "3 hybrid",         yds: 219, min: 175, max: 255, mL: 10, mR: 20, dy: 8,   apex: 27, cut: -4.0, teeOpt: true },
  { id: "4i",  short: "4i",     name: "4-iron",           yds: 206, min: 165, max: 240, mL: 8,  mR: 18, dy: 7.5, apex: 26, cut: -3.2, teeOpt: true },
  { id: "5i",  short: "5i",     name: "5-iron",           yds: 198, min: 160, max: 230, mL: 8,  mR: 15, dy: 7,   apex: 26, cut: -2.8, teeOpt: true },
  { id: "6i",  short: "6i",     name: "6-iron",           yds: 186, min: 150, max: 220, mL: 7,  mR: 14, dy: 6.5, apex: 27, cut: -2.4, teeOpt: true },
  { id: "7i",  short: "7i",     name: "7-iron",           yds: 165, min: 135, max: 200, mL: 7,  mR: 12, dy: 6,   apex: 28, cut: -2.0, teeOpt: true },
  { id: "8i",  short: "8i",     name: "8-iron",           yds: 153, min: 125, max: 185, mL: 6,  mR: 10, dy: 5.5, apex: 28, cut: -1.8, teeOpt: true },
  { id: "9i",  short: "9i",     name: "9-iron",           yds: 140, min: 110, max: 170, mL: 6,  mR: 9,  dy: 5,   apex: 29, cut: -1.6, teeOpt: false },
  { id: "PW",  short: "PW",     name: "PW",               yds: 127, min: 95,  max: 155, mL: 5,  mR: 8,  dy: 5,   apex: 29, cut: -1.5, teeOpt: false },
  { id: "GW",  short: "GW",     name: "GW",               yds: 104, min: 75,  max: 130, mL: 5,  mR: 7,  dy: 4.5, apex: 28, cut: -1.2, teeOpt: false },
  { id: "54",  short: "54°",    name: "54° wedge",        yds: 91,  min: 65,  max: 115, mL: 4,  mR: 5,  dy: 4,   apex: 27, cut: -1.0, teeOpt: false },
  { id: "58",  short: "58°",    name: "58° wedge",        yds: 79,  min: 55,  max: 100, mL: 4,  mR: 5,  dy: 3.5, apex: 25, cut: -0.8, teeOpt: false },
  { id: "54P", short: "54 10h", name: "54°, 10 o'clock",  yds: 56,  min: 35,  max: 75,  mL: 3,  mR: 4,  dy: 3,   apex: 19, cut: -0.5, teeOpt: false },
  { id: "58P", short: "58 10h", name: "58°, 10 o'clock",  yds: 52,  min: 30,  max: 70,  mL: 3,  mR: 4,  dy: 3,   apex: 18, cut: -0.4, teeOpt: false },
];

const DIR_LABELS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const degToCompass = d => DIR_LABELS[Math.round(((d % 360 + 360) % 360) / 45) % 8];

// Persistent State (Bag + Rapsodo Miss Windows + Round Scores)
let bag = DEFAULT_BAG.map(c => ({ ...c }));
try {
  const sb = JSON.parse(localStorage.getItem("utgc_bag_v2") || "null");
  if (sb && sb.clubs) {
    for (const c of bag) {
      const s = sb.clubs[c.id];
      if (!s) continue;
      if (typeof s.yds === "number") c.yds = s.yds;
      if (typeof s.mL === "number") c.mL = s.mL;
      if (typeof s.mR === "number") c.mR = s.mR;
      if (typeof s.dy === "number") c.dy = s.dy;
      if (typeof s.bias === "number") c.bias = s.bias;
      if (typeof s.cut === "number") c.cut = s.cut;
      if (typeof s.apex === "number") c.apex = s.apex;
      if (typeof s.nClean === "number") c.nClean = s.nClean;
      if (typeof s.nTossed === "number") c.nTossed = s.nTossed;
    }
  } else if (sb && sb.yds) {
    for (const c of bag) if (typeof sb.yds[c.id] === "number") c.yds = sb.yds[c.id];
  }
} catch {}
function saveBag() {
  try {
    const yds = {}, clubs = {};
    for (const c of bag) {
      yds[c.id] = c.yds;
      clubs[c.id] = { yds: c.yds, mL: c.mL, mR: c.mR, dy: c.dy, bias: c.bias, cut: c.cut, apex: c.apex, nClean: c.nClean, nTossed: c.nTossed };
    }
    localStorage.setItem("utgc_bag_v2", JSON.stringify({ yds, clubs }));
  } catch {}
}

// --- Rapsodo MLM / MLM2PRO CSV Ingestion & Bad-Shot Outlier Filter ---
let rapRawShots = []; // parsed shots awaiting preview/apply
let rapComputed = []; // per-club stats ready to apply
let savedRapShots = []; // persisted labeled shots { cid, dist, carry, side, apex, tossed }
try {
  const srs = JSON.parse(localStorage.getItem("utgc_rap_shots_v1") || "null");
  if (Array.isArray(srs)) savedRapShots = srs;
} catch {}
function saveRapShots() {
  try { localStorage.setItem("utgc_rap_shots_v1", JSON.stringify(savedRapShots.slice(0, 600))); } catch {}
}

// Club palette for My Bag Driving Range
const CLUB_COLORS = {
  DR: "#ff5a36", "3W": "#ff8826", "3H": "#ffba2e",
  "4i": "#e5e047", "5i": "#9ce04a", "6i": "#4ad97a", "7i": "#28d4b8",
  "8i": "#32b6f0", "9i": "#5892ff", PW: "#927aff", GW: "#c974ff",
  "54": "#f46fd4", "58": "#ff789c", "54P": "#f7a4c6", "58P": "#ffc0cb",
};
const CLUB_GROUP = id => (["DR","3W","3H"].includes(id) ? "long" : (["4i","5i","6i","7i","8i","9i"].includes(id) ? "mid" : "wedge"));
let rangeOpen = false, rangeTab = "disp", rangeGrp = "all", rangeSolo = null, rangeShowBad = true;

function parseCsvLine(line) {
  const out = []; let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (inQ && line[i+1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
    else if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function mapRapsodoClub(raw) {
  if (!raw) return null;
  const s = String(raw).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s === "dr" || s.includes("driver") || s === "1w" || s === "1wood") return "DR";
  if (s === "3w" || s.includes("3wood")) return "3W";
  if (s === "3h" || s.includes("3hyb") || s.includes("hybrid3") || s === "hyb3" || s === "hybrid") return "3H";
  if (s === "4i" || s.includes("4iron") || s === "i4") return "4i";
  if (s === "5i" || s.includes("5iron") || s === "i5") return "5i";
  if (s === "6i" || s.includes("6iron") || s === "i6") return "6i";
  if (s === "7i" || s.includes("7iron") || s === "i7") return "7i";
  if (s === "8i" || s.includes("8iron") || s === "i8") return "8i";
  if (s === "9i" || s.includes("9iron") || s === "i9") return "9i";
  if (s === "pw" || s.includes("pitch") || s === "46" || s === "48") return "PW";
  if (s === "gw" || s === "aw" || s.includes("gap") || s.includes("approach") || s === "50" || s === "52") return "GW";
  if (s.includes("54") || s === "sw" || s.includes("sand")) return s.includes("10") ? "54P" : "54";
  if (s.includes("58") || s.includes("60") || s === "lw" || s.includes("lob")) return s.includes("10") ? "58P" : "58";
  return null;
}

function parseSignedSide(raw) {
  if (raw === undefined || raw === null || raw === "") return NaN;
  const str = String(raw).trim().toUpperCase();
  const num = parseFloat(str.replace(/[^0-9.\-+]/g, ""));
  if (!Number.isFinite(num)) return NaN;
  if (str.includes("L") && !str.includes("R")) return -Math.abs(num);
  if (str.includes("R") && !str.includes("L")) return Math.abs(num);
  return num; // standard signed (- = Left, + = Right)
}

function parseRapsodoCSV(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];
  // Find header row (Rapsodo sometimes has 1-2 metadata lines before column headers!)
  let hdrIdx = 0;
  for (let i = 0; i < Math.min(8, lines.length); i++) {
    const low = lines[i].toLowerCase();
    if ((low.includes("club") || low.includes("carry")) && (low.includes("total") || low.includes("side") || low.includes("carry"))) {
      hdrIdx = i; break;
    }
  }
  const hdrs = parseCsvLine(lines[hdrIdx]).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const findCol = (...pats) => hdrs.findIndex(h => pats.some(p => h === p || h.includes(p)));

  const cClub  = findCol("clubtype", "clubname", "club");
  const cTotal = findCol("totaldistance", "totalyds", "total");
  const cCarry = findCol("carrydistance", "carryyds", "carry");
  const cSide  = findCol("sidetotal", "sidecarry", "carryside", "sidedistance", "offline", "lateral", "side");
  const cApex  = findCol("apex", "maxheight", "height");
  const cSmash = findCol("smashfactor", "smash");

  if (cClub < 0 || (cTotal < 0 && cCarry < 0)) return [];
  const shots = [];
  for (let i = hdrIdx + 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length <= cClub) continue;
    const cid = mapRapsodoClub(cols[cClub]);
    if (!cid) continue;
    const carry = cCarry >= 0 ? parseFloat(cols[cCarry]) : NaN;
    const total = cTotal >= 0 ? parseFloat(cols[cTotal]) : carry;
    const dist = Number.isFinite(total) && total > 5 ? total : carry;
    if (!Number.isFinite(dist) || dist < 15) continue;
    const side = cSide >= 0 ? parseSignedSide(cols[cSide]) : 0;
    const apex = cApex >= 0 ? parseFloat(cols[cApex]) : NaN;
    const smash = cSmash >= 0 ? parseFloat(cols[cSmash]) : NaN;
    shots.push({
      cid, dist,
      carry: Number.isFinite(carry) ? carry : dist,
      side: Number.isFinite(side) ? side : 0,
      apex: Number.isFinite(apex) ? apex : NaN,
      smash: Number.isFinite(smash) ? smash : NaN,
    });
  }
  return shots;
}

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function computeRapsodoStats(shots, mode = "std") {
  const byClub = {};
  for (const s of shots) {
    if (!byClub[s.cid]) byClub[s.cid] = [];
    byClub[s.cid].push(s);
  }
  // Outlier thresholds by filter mode
  const cfg = mode === "strict"
    ? { minDistFrac: 0.78, madK: 1.8, maxSideFrac: 0.24, qLo: 0.125, qHi: 0.875, minSmash: 1.16 }
    : mode === "loose"
      ? { minDistFrac: 0.52, madK: 3.0, maxSideFrac: 0.40, qLo: 0.08, qHi: 0.92, minSmash: 0.98 }
      : { minDistFrac: 0.66, madK: 2.2, maxSideFrac: 0.30, qLo: 0.10, qHi: 0.90, minSmash: 1.08 };

  const results = [];
  for (const c of bag) {
    const arr = byClub[c.id];
    if (!arr || arr.length < 2) continue;
    const dAll = arr.map(s => s.dist).sort((a,b) => a - b);
    // Use upper-60% median reference so a cluster of topped balls doesn't drag the baseline down!
    const refDist = quantile(dAll, 0.62);
    const sAll = arr.map(s => s.side).sort((a,b) => a - b);
    const refSide = quantile(sAll, 0.50);

    // Stage 1: Hard physical mishit filter (throws out tops, chunks, hosel shanks, low-smash skulls)
    const stage1 = arr.filter(s => {
      if (s.dist < refDist * cfg.minDistFrac) return false;
      if (s.dist > refDist * 1.28) return false;
      if (Math.abs(s.side) > Math.max(38, refDist * cfg.maxSideFrac)) return false;
      if (Number.isFinite(s.smash) && c.yds >= 135 && s.smash < cfg.minSmash) return false;
      return true;
    });
    const base = stage1.length >= 3 ? stage1 : arr;

    // Stage 2: Robust MAD (Median Absolute Deviation) trim in both distance & lateral direction
    const d1 = base.map(s => s.dist).sort((a,b) => a - b);
    const s1 = base.map(s => s.side).sort((a,b) => a - b);
    const medD = quantile(d1, 0.5), medS = quantile(s1, 0.5);
    const madD = Math.max(4.5, quantile(d1.map(v => Math.abs(v - medD)).sort((a,b)=>a-b), 0.5) * 1.4826);
    const madS = Math.max(4.0, quantile(s1.map(v => Math.abs(v - medS)).sort((a,b)=>a-b), 0.5) * 1.4826);

    const clean = base.filter(s => Math.abs(s.dist - medD) <= cfg.madK * madD && Math.abs(s.side - medS) <= cfg.madK * madS);
    const kept = clean.length >= 2 ? clean : base;
    const tossed = arr.length - kept.length;

    const kd = kept.map(s => s.dist).sort((a,b) => a - b);
    const kc = kept.map(s => s.carry).sort((a,b) => a - b);
    const ks = kept.map(s => s.side).sort((a,b) => a - b);

    const yds = Math.round(quantile(kd, 0.50));
    const carry = Math.round(quantile(kc, 0.50));
    const pLoS = quantile(ks, cfg.qLo);
    const pHiS = quantile(ks, cfg.qHi);
    // Miss window left & right relative to aim line (8 of 10 shots finish inside [mL left .. mR right])
    const mL = Math.max(2, Math.round(-Math.min(-2, pLoS)));
    const mR = Math.max(2, Math.round(Math.max(2, pHiS)));
    const dy = Math.max(3, Math.min(18, Math.round(0.5 * (quantile(kd, cfg.qHi) - quantile(kd, cfg.qLo)))));
    // Save bias (median clean lateral offset: + = right, - = left) for smart recommendations!
    const bias = Number(quantile(ks, 0.50).toFixed(1));
    const cut = Number(Math.max(-8, Math.min(8, -bias * 0.25)).toFixed(1));

    const apexVals = kept.map(s => s.apex).filter(Number.isFinite);
    const apex = apexVals.length ? Math.max(14, Math.min(42, Math.round(quantile(apexVals.sort((a,b)=>a-b), 0.5) * 0.85))) : c.apex;

    const keptSet = new Set(kept);
    const labeled = arr.map(s => ({ cid: s.cid, dist: Math.round(s.dist), carry: Math.round(s.carry), side: Number(s.side.toFixed(1)), apex: Number.isFinite(s.apex) ? Math.round(s.apex) : null, tossed: !keptSet.has(s) }));
    results.push({ id: c.id, short: c.short, name: c.name, yds, carry, mL, mR, dy, bias, cut, apex, nClean: kept.length, nTossed: tossed, total: arr.length, labeled });
  }
  return results;
}

function buildSmartBagRecs() {
  const recs = [];
  const cleanShots = savedRapShots.filter(s => !s.tossed);
  const badShots = savedRapShots.filter(s => s.tossed);

  if (rangeSolo) {
    const c = bag.find(x => x.id === rangeSolo);
    if (c) {
      const bias = typeof c.bias === "number" ? c.bias : Math.round(0.5 * (c.mR - c.mL));
      const aimTip = Math.abs(bias) >= 4
        ? (bias > 0 ? `Aim ${Math.round(bias)}y left of target (clean shots finish right).` : `Aim ${Math.round(-bias)}y right of target (clean shots pull left).`)
        : "Aim straight at target — centered dispersion.";
      const span = c.mL + c.mR;
      const spreadTip = span >= 34 ? "Wide right miss — save for open fairways." : (span <= 16 ? "Tight scoring club — attack flag side." : "Solid fairway/green dispersion.");
      recs.push(`💡 <strong style="color:#ffd66b;">${c.name}:</strong> ${aimTip} ${spreadTip}`);
      if (c.nTossed) recs.push(`<span style="color:#ff9c94;">Filtered ${c.nTossed} mishit${c.nTossed>1?"s":""} out of ${c.nClean+c.nTossed} Rapsodo swings.</span>`);
    }
  } else {
    // Bag-wide smart recommendations from clean strikes!
    const dr = bag.find(x => x.id === "DR"), h3 = bag.find(x => x.id === "3H");
    if (dr && h3) {
      const drSpan = dr.mL + dr.mR, h3Span = h3.mL + h3.mR;
      const drBias = typeof dr.bias === "number" ? dr.bias : Math.round(0.5*(dr.mR - dr.mL));
      if (drBias >= 6) recs.push(`🎯 <strong>Driver aim:</strong> Start ~${Math.round(drBias)}y left of center (${dr.mL}L–${dr.mR}R).`);
      if (drSpan > h3Span + 10) recs.push(`⛳ <strong>Tight tees:</strong> 3H is ${drSpan - h3Span}y tighter than DR (${h3Span}y vs ${drSpan}y spread) — auto-preferred on narrow holes.`);
    }
    // Check iron pull bias from clean Rapsodo strikes
    const ironShots = cleanShots.filter(s => CLUB_GROUP(s.cid) === "mid");
    if (ironShots.length >= 4) {
      const medIr = quantile(ironShots.map(s => s.side).sort((a,b)=>a-b), 0.5);
      if (medIr <= -3.5) recs.push(`🧭 <strong>Iron tendency:</strong> Clean irons average ${Math.abs(medIr).toFixed(1)}y left — favor right of left hazards.`);
      else if (medIr >= 4.0) recs.push(`🧭 <strong>Iron tendency:</strong> Clean irons average ${medIr.toFixed(1)}y right — aim slightly left of right trouble.`);
    }
    // Check bag gapping anomalies across main clubs
    const mainBag = bag.filter(c => c.id !== "54P" && c.id !== "58P");
    for (let i = 0; i < mainBag.length - 1; i++) {
      const gap = mainBag[i].yds - mainBag[i+1].yds;
      if (gap >= 24 && i > 0) { recs.push(`📏 <strong>Gap alert:</strong> ${gap}y jump between ${mainBag[i].short} (${mainBag[i].yds}y) &amp; ${mainBag[i+1].short} (${mainBag[i+1].yds}y).`); break; }
      if (gap <= 6 && gap >= 0) { recs.push(`📏 <strong>Overlap:</strong> ${mainBag[i].short} (${mainBag[i].yds}y) &amp; ${mainBag[i+1].short} (${mainBag[i+1].yds}y) only ${gap}y apart.`); break; }
    }
    if (badShots.length) {
      recs.push(`<span style="color:#9cf2be;">✓ Based on ${cleanShots.length} clean Rapsodo strikes (${badShots.length} tops/shanks thrown out).</span>`);
    }
  }
  return recs.join("<br>");
}

// Render Full-Screen My Bag Driving Range (Downrange Dispersion OR Side-Profile Flight Trajectories)
function drawBagRange() {
  const modal = document.getElementById("range-modal");
  modal.classList.toggle("show", rangeOpen);
  if (!rangeOpen) return;

  const rcv = document.getElementById("rng-cv");
  const wrap = rcv.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = wrap.clientWidth || 355, h = wrap.clientHeight || 420;
  if (rcv.width !== Math.floor(w * dpr) || rcv.height !== Math.floor(h * dpr)) {
    rcv.width = Math.floor(w * dpr); rcv.height = Math.floor(h * dpr);
  }
  const g = rcv.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);

  const visibleClubs = bag.filter(c => {
    if (c.id === "54P" || c.id === "58P") return rangeGrp === "wedge" || rangeSolo === c.id;
    if (rangeSolo) return c.id === rangeSolo;
    if (rangeGrp === "all") return true;
    return CLUB_GROUP(c.id) === rangeGrp;
  });
  const visSet = new Set(visibleClubs.map(c => c.id));
  const shotsVis = savedRapShots.filter(s => visSet.has(s.cid));
  const nClean = shotsVis.filter(s => !s.tossed).length, nBad = shotsVis.filter(s => s.tossed).length;
  document.getElementById("rng-stat-txt").textContent = savedRapShots.length
    ? `${nClean} clean · ${nBad} tossed`
    : "Card estimates (import CSV for strikes)";
  document.getElementById("rng-recs").innerHTML = buildSmartBagRecs();

  // Render club filter chips
  const chipsEl = document.getElementById("rng-chips");
  const grpClubs = bag.filter(c => (c.id !== "54P" && c.id !== "58P") || rangeGrp === "wedge");
  chipsEl.innerHTML = grpClubs.map(c => {
    const col = CLUB_COLORS[c.id] || "#ffd66b";
    const dim = rangeSolo && rangeSolo !== c.id;
    const active = rangeSolo === c.id;
    return `<button class="rc-chip${dim ? " dim" : ""}" data-rclub="${c.id}" style="${active ? `border-color:${col};background:rgba(255,255,255,0.16);` : ""}"><span class="rc-dot" style="background:${col};"></span>${c.short} ${c.yds}y</button>`;
  }).join("");
  chipsEl.querySelectorAll("[data-rclub]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.rclub;
    rangeSolo = rangeSolo === id ? null : id;
    drawBagRange();
  }));

  if (rangeTab === "disp") {
    // --- DOWNRANGE OVERHEAD DRIVING RANGE ---
    const maxYds = rangeGrp === "wedge" ? 165 : (rangeGrp === "mid" ? 245 : 300);
    const maxSide = rangeGrp === "wedge" ? 36 : 55;
    const padL = 34, padR = 12, padT = 18, padB = 30;
    const pw = w - padL - padR, ph = h - padT - padB;
    const sx = side => padL + pw * 0.5 + (side / maxSide) * (pw * 0.48);
    const sy = dist => padT + ph - (dist / maxYds) * ph;

    // Lush alternating mowed driving range turf stripes
    g.fillStyle = "#1c3c24"; g.fillRect(0, 0, w, h);
    const stripeStep = maxYds > 200 ? 25 : 20;
    for (let d = 0; d < maxYds; d += stripeStep) {
      const y1 = sy(Math.min(maxYds, d + stripeStep)), y0 = sy(d);
      g.fillStyle = (Math.floor(d / stripeStep) % 2 === 0) ? "#234a2c" : "#1d4026";
      g.fillRect(padL, y1, pw, y0 - y1);
    }

    // Distance rings & subtle L/R dispersion gridlines
    const stepD = maxYds > 200 ? 50 : 25;
    g.font = "700 10px -apple-system, sans-serif";
    g.textAlign = "right"; g.textBaseline = "middle";
    for (let d = stepD; d <= maxYds; d += stepD) {
      const y = sy(d);
      g.strokeStyle = "rgba(255,255,255,0.16)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(padL, y); g.lineTo(w - padR, y); g.stroke();
      g.fillStyle = "rgba(255,255,255,0.68)"; g.fillText(`${d}y`, padL - 5, y);
      // Little range target flag on centerline every 50y
      if (d % 50 === 0 && d < maxYds) {
        const cx = sx(0);
        g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(cx, y); g.lineTo(cx, y - 9); g.stroke();
        g.fillStyle = "#ffd66b";
        g.beginPath(); g.moveTo(cx, y - 9); g.lineTo(cx + 6, y - 6.5); g.lineTo(cx, y - 4); g.closePath(); g.fill();
      }
    }
    // L/R corridor lines (every 10y or 20y)
    const stepS = maxSide > 40 ? 20 : 10;
    g.textAlign = "center"; g.textBaseline = "top";
    for (let s = -stepS * 2; s <= stepS * 2; s += stepS) {
      const x = sx(s);
      if (x < padL || x > w - padR) continue;
      g.strokeStyle = s === 0 ? "rgba(255,255,255,0.38)" : "rgba(255,255,255,0.10)";
      g.setLineDash(s === 0 ? [5, 5] : []);
      g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ph); g.stroke();
      g.setLineDash([]);
      g.fillStyle = "rgba(255,255,255,0.58)";
      g.fillText(s === 0 ? "AIM" : (s < 0 ? `${Math.abs(s)}L` : `${s}R`), x, padT + ph + 6);
    }

    // Teeing mat at bottom center
    g.fillStyle = "#3a6e42"; g.strokeStyle = "#8ef2b8"; g.lineWidth = 1.4;
    g.fillRect(sx(0) - 16, sy(0) - 4, 32, 8); g.strokeRect(sx(0) - 16, sy(0) - 4, 32, 8);

    // Draw each club's 8-of-10 dispersion oval + label
    for (const c of visibleClubs) {
      const col = CLUB_COLORS[c.id] || "#ffd66b";
      const cxSide = 0.5 * (c.mR - c.mL);
      const rxPx = Math.max(4, (0.5 * (c.mL + c.mR) / maxSide) * (pw * 0.48));
      const ryPx = Math.max(4, (c.dy / maxYds) * ph);
      const ox = sx(cxSide), oy = sy(c.yds);
      g.save();
      g.beginPath(); g.ellipse(ox, oy, rxPx, ryPx, 0, 0, Math.PI * 2);
      g.fillStyle = col + "2c"; g.fill();
      g.strokeStyle = col; g.lineWidth = rangeSolo === c.id ? 2.4 : 1.5; g.stroke();
      // Center dot + club label
      g.beginPath(); g.arc(ox, oy, 2.5, 0, Math.PI * 2); g.fillStyle = col; g.fill();
      g.font = "800 10px -apple-system, sans-serif";
      g.textAlign = "left"; g.textBaseline = "middle";
      g.fillStyle = "#fff";
      const lx = Math.min(w - padR - 32, ox + rxPx + 4);
      g.fillText(c.short, lx, oy);
      g.restore();
    }

    // Plot individual Rapsodo strikes (clean glowing dots + optional red X for thrown-out shanks/tops!)
    for (const s of shotsVis) {
      if (s.tossed && !rangeShowBad) continue;
      const px = Math.max(padL + 3, Math.min(w - padR - 3, sx(s.side)));
      const py = Math.max(padT + 3, Math.min(padT + ph - 3, sy(s.dist)));
      if (s.tossed) {
        g.strokeStyle = "#ff4b42"; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(px-3.5, py-3.5); g.lineTo(px+3.5, py+3.5); g.moveTo(px+3.5, py-3.5); g.lineTo(px-3.5, py+3.5); g.stroke();
      } else {
        const col = CLUB_COLORS[s.cid] || "#fff";
        g.beginPath(); g.arc(px, py, rangeSolo ? 3.6 : 2.7, 0, Math.PI * 2);
        g.fillStyle = col; g.fill();
        g.strokeStyle = "#0e151a"; g.lineWidth = 0.8; g.stroke();
      }
    }

    // If soloing one club, show its crisp stat callout at top-left
    if (rangeSolo) {
      const c = bag.find(x => x.id === rangeSolo);
      if (c) {
        g.fillStyle = "rgba(12,20,28,0.88)"; g.fillRect(padL + 6, padT + 4, pw - 12, 24);
        g.font = "700 11px -apple-system, sans-serif"; g.fillStyle = "#ffd66b";
        g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText(`${c.name}: ${c.yds}y · Window ${c.mL}L–${c.mR}R (±${c.dy}y)`, padL + 12, padT + 16);
      }
    }
  } else {
    // --- SIDE-PROFILE FLIGHT TRAJECTORIES & APEX HEIGHTS ---
    const maxYds = rangeGrp === "wedge" ? 160 : (rangeGrp === "mid" ? 240 : 290);
    const maxFt = 130;
    const padL = 36, padR = 14, padT = 18, padB = 30;
    const pw = w - padL - padR, ph = h - padT - padB;
    const sx = d => padL + (d / maxYds) * pw;
    const sy = ft => padT + ph - (ft / maxFt) * ph;

    // Sky-to-turf gradient backdrop
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#12263c"); bg.addColorStop(0.75, "#234a6e"); bg.addColorStop(1, "#1e3e26");
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = "#265230"; g.fillRect(0, sy(0), w, h - sy(0));

    // Horizontal height lines (30, 60, 90, 120 ft)
    g.font = "700 10px -apple-system, sans-serif";
    g.textAlign = "right"; g.textBaseline = "middle";
    for (let ft = 30; ft <= 120; ft += 30) {
      const y = sy(ft);
      g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(padL, y); g.lineTo(w - padR, y); g.stroke();
      g.fillStyle = "rgba(255,255,255,0.62)"; g.fillText(`${ft} ft`, padL - 5, y);
    }
    // Vertical distance ticks every 50y
    const stepD = maxYds > 200 ? 50 : 25;
    g.textAlign = "center"; g.textBaseline = "top";
    for (let d = 0; d <= maxYds; d += stepD) {
      const x = sx(d);
      g.strokeStyle = "rgba(255,255,255,0.10)";
      g.beginPath(); g.moveTo(x, padT); g.lineTo(x, sy(0)); g.stroke();
      g.fillStyle = "rgba(255,255,255,0.65)"; g.fillText(`${d}y`, x, sy(0) + 6);
    }

    // Draw each club's smooth aerodynamic carry arc + rollout segment + apex height
    for (const c of visibleClubs) {
      const col = CLUB_COLORS[c.id] || "#ffd66b";
      const clubShots = savedRapShots.filter(s => s.cid === c.id && !s.tossed);
      const medCarry = clubShots.length ? Math.round(quantile(clubShots.map(s=>s.carry).sort((a,b)=>a-b), 0.5)) : Math.round(c.yds * (c.yds > 200 ? 0.94 : 0.97));
      const apexVals = clubShots.map(s => s.apex).filter(v => v && v > 15);
      const peakFt = apexVals.length ? Math.round(quantile(apexVals.sort((a,b)=>a-b), 0.5)) : Math.round(c.apex * 3.15);

      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const d = medCarry * t;
        // Realistic golf trajectory: steeper descent after apex (~62% of carry)
        const hFt = peakFt * Math.sin(Math.pow(t, 0.78) * Math.PI);
        const px = sx(d), py = sy(hFt);
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.strokeStyle = col; g.lineWidth = rangeSolo === c.id ? 2.8 : 1.7; g.stroke();

      // Rollout line from carry -> total
      if (c.yds > medCarry) {
        g.strokeStyle = col; g.setLineDash([3, 3]); g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(sx(medCarry), sy(0)); g.lineTo(sx(c.yds), sy(0)); g.stroke();
        g.setLineDash([]);
      }
      // Landing dot & club label at apex
      const ax = sx(medCarry * 0.58), ay = sy(peakFt);
      g.beginPath(); g.arc(sx(c.yds), sy(0), 2.8, 0, Math.PI * 2); g.fillStyle = col; g.fill();
      g.font = "800 9.5px -apple-system, sans-serif"; g.fillStyle = col;
      g.textAlign = "center"; g.textBaseline = "bottom";
      g.fillText(`${c.short}`, ax, ay - 3);
    }

    // Plot tossed low-trajectory tops/shanks as faint red low arcs if checked
    if (rangeShowBad) {
      for (const s of shotsVis) {
        if (!s.tossed) continue;
        const pk = s.apex && s.apex > 5 ? s.apex : 20;
        g.beginPath();
        for (let i = 0; i <= 20; i++) {
          const t = i / 20;
          const px = sx(s.carry * t), py = sy(pk * Math.sin(t * Math.PI));
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.strokeStyle = "rgba(255,75,66,0.45)"; g.setLineDash([3, 4]); g.lineWidth = 1.2; g.stroke();
        g.setLineDash([]);
      }
    }
  }
}

function renderRapsodoPreview() {
  const mode = document.getElementById("rap-strict").value;
  rapComputed = computeRapsodoStats(rapRawShots, mode);
  const totIn = rapRawShots.length;
  const totClean = rapComputed.reduce((s, r) => s + r.nClean, 0);
  const totTossed = rapComputed.reduce((s, r) => s + r.nTossed, 0);
  document.getElementById("rap-summary").innerHTML =
    `<strong style="color:#6ee7a0;">${totClean} clean shots</strong> · <span style="color:#ff9c94;">${totTossed} bad shots tossed</span> (${totIn} total · ${rapComputed.length} clubs)`;
  const tbl = document.getElementById("rap-tbl");
  tbl.innerHTML = `<tr><th>Club</th><th>Yds</th><th>Miss L–R</th><th>±Depth</th><th>Kept</th></tr>` +
    rapComputed.map(r => `<tr><td><strong>${r.short}</strong></td><td style="color:#ffd66b;">${r.yds}y</td><td>${r.mL}L–${r.mR}R</td><td>±${r.dy}y</td><td style="color:#9cf2be;">${r.nClean}/${r.total}</td></tr>`).join("");
  document.getElementById("rap-preview").style.display = rapComputed.length ? "block" : "none";
}

function generateSampleRapsodoCSV() {
  // Realistic MLM2PRO session matching Tyler's profile (12.9 with iron pulls, Driver cuts, + 2 shanks & 2 topped Drivers!)
  return [
    "Club Type,Carry Distance,Total Distance,Side Carry,Apex,Smash Factor",
    "Driver,240,256,14.2 R,88,1.44","Driver,244,261,8.5 R,91,1.46","Driver,236,249,24.0 R,84,1.41",
    "Driver,242,258,4.1 L,90,1.45","Driver,238,252,19.5 R,86,1.42","Driver,247,264,11.0 R,92,1.47",
    "Driver,234,248,29.5 R,82,1.40","Driver,241,255,6.8 L,89,1.44","Driver,239,254,16.4 R,87,1.43",
    "Driver,92,118,38.0 R,18,0.88","Driver,104,129,44.2 R,22,0.92",
    "3 Hybrid,211,220,7.5 R,84,1.38","3 Hybrid,208,217,4.2 L,82,1.37","3 Hybrid,214,223,14.8 R,86,1.39",
    "3 Hybrid,206,215,9.1 L,80,1.36","3 Hybrid,212,221,11.2 R,85,1.38","3 Hybrid,209,218,6.4 R,83,1.37",
    "3 Hybrid,112,126,28.0 R,26,0.95",
    "7 Iron,162,167,5.2 L,88,1.33","7 Iron,158,163,8.4 L,85,1.31","7 Iron,165,170,4.5 R,90,1.34",
    "7 Iron,160,165,3.1 L,87,1.32","7 Iron,163,168,7.2 R,89,1.33","7 Iron,159,164,6.6 L,86,1.31",
    "7 Iron,48,54,42.0 R,19,0.74",
    "PW,122,126,3.8 L,92,1.24","PW,124,129,2.5 R,94,1.25","PW,119,123,6.1 L,90,1.23",
    "PW,121,126,4.8 R,91,1.24","PW,123,128,1.9 L,93,1.25","PW,55,61,39.0 R,24,0.78"
  ].join("\n");
}

let roundData = {}; // { [holeNum]: { score, putts, teeClub, fir, appClub, gir } }
try {
  const sr = JSON.parse(localStorage.getItem("utgc_round_v1") || "null");
  if (sr && typeof sr === "object") roundData = sr;
} catch {}
function saveRound() {
  try { localStorage.setItem("palmer_round_v1", JSON.stringify(roundData)); } catch {}
}

let roundHistory = []; // Array of saved rounds
try {
  const sh = JSON.parse(localStorage.getItem("utgc_history_v1") || "null");
  if (Array.isArray(sh)) roundHistory = sh;
} catch {}
function saveHistory() {
  try { localStorage.setItem("palmer_history_v1", JSON.stringify(roundHistory)); } catch {}
}

// Tee Box Selection (Black / Blue [default] / White / Gold)
const TEE_DEFS = {
  back:   { label: "Texas",  col: "#222", deltaPct: +0.14 },
  orange: { label: "Orange", col: "#bf5700", deltaPct: +0.07 },
  white:  { label: "White",  col: "#f5f5f5", deltaPct: 0.0 },
  fwd:    { label: "Fwd",    col: "#e3b330", deltaPct: -0.14 },
};
let activeTeeSet = "white";
try { const st = localStorage.getItem("utgc_tee_v1"); if (st && TEE_DEFS[st]) activeTeeSet = st; } catch {}

// Interactive Measure Point (Orbit/Plan tap) & Putt Break Reader (Green tap)
let measurePt = null; // [x, z]
let puttMode = false; // true = tap green drops ball to read break; false = tap green moves pin
let puttBall = null;  // [x, z]
let puttInfo = null;  // { distFt, dElevIn, playsFt, breakIn, breakSide, aimPt, curvePts }
let sunOpen = false;
let baseTeePt = null; // Default Blue tee from JSON
let baseCL = null;    // Default centerline from JSON
let activeTeeYds = 401;

// App State
let MANIFEST = [];
const holeCache = new Map();
let D = null; // Active hole JSON
let activeHoleNum = 1; // 1..27 (1..9 King, 10..18 General, 19..27 Deacon)
const ROTATIONS = {
  UT: { label: "UTGC 18", yds: "6,481y · Par 71", order: [1,2,3,4,5,6,7,8,9, 10,11,12,13,14,15,16,17,18] },
};
let activeRot = "UT";
const holeTeeChoice = {}; // per-hole selected tee club id

function rotOrder() { return ROTATIONS[activeRot].order; }
function holePosInRot(n) { const idx = rotOrder().indexOf(n); return idx >= 0 ? idx + 1 : null; }

let XMIN = -115, XMAX = 115, ZMIN = -220, ZMAX = 230, NX = 48, NZ = 94, MINFT = 680, MAXFT = 805, GMFT = 775;
let W_YD = 230, L_YD = 450;
let elevFt = new Float32Array(1), gElevFt = new Float32Array(1);
let GCX0 = 0, GCZ0 = -156, GR = 28, GN = 30;

let exag = 1.6;
let surfMode = "course";
let showPlan = true, showCont = true, showGreen = true, showTrees = true, showHouses = true, showLabels = true;
let autoSpin = false, tracerOn = false, tracerT = 0;
let activeMode = "orbit";
let pinMode = "mid"; // "front" | "mid" | "back" | "custom"
let customPin = null;
let caddieCollapsed = false;
try { caddieCollapsed = localStorage.getItem("utgc_cad_col") === "1"; } catch {}

// Wind State
const WIND = { mph: 0, gusts: 0, fromDeg: 180, live: false, status: "Checking UTGC weather…" };

// Live GPS State
const GPS = { active: false, demo: false, watchId: null, lat: null, lon: null, accM: null, x: 0, z: 0, onHole: false };

// Dynamic Shot Plan State
const PLAN = {
  isPar3: false, isPar5: false,
  teeClub: bag[2], layupClub: null, appClub: bag[9],
  teeYds: 219, land: [0, 0, 775], layup: null, pin: [0, -156, 775],
  landDiffFt: 0, layupYds: 0,
  remYds: 127, playsYds: 128, windAdj: 0, elevAdj: 0,
  gpsRaw: 0, gpsPlays: 0, gpsClub: null, gpsFront: 0, gpsMid: 0, gpsBack: 0,
};

// Offscreen Surface Texture (1152 x 2250 crisp illustrated Course 3D)
const TW = 1152, TH = 2250;
const texCv = document.createElement("canvas"); texCv.width = TW; texCv.height = TH;
const tctx = texCv.getContext("2d");
const shadeCv = document.createElement("canvas");
const sctx = shadeCv.getContext("2d");
const lidarCv = document.createElement("canvas");
const lctx = lidarCv.getContext("2d");

const grainCv = document.createElement("canvas"); grainCv.width = 128; grainCv.height = 128;
{
  const gc = grainCv.getContext("2d");
  const im = gc.createImageData(128, 128);
  let seed = 1337;
  for (let i = 0; i < im.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = 114 + (seed % 28);
    im.data[i] = v; im.data[i+1] = v; im.data[i+2] = v; im.data[i+3] = 28;
  }
  gc.putImageData(im, 0, 0);
}
const grainPat = tctx.createPattern(grainCv, "repeat");

// Terrain Mesh Arrays
const GX = 24, GZ = 46;
const cellX = new Float32Array(GX), cellZ = new Float32Array(GZ);
const cellU = new Float32Array(GX), cellV = new Float32Array(GZ);
const gridFt = new Float32Array(GX * GZ);

const VEC = { dropMaj: [], dropMin: [], rise: [], microMaj: [], microMin: [], greenRim: [], ovals: [], sight1: [], sight1b: [], sight2: [] };
let shot1Pts = [], shot1bPts = [], shot2Pts = [];

const appEl = document.getElementById("app");
const cv = document.getElementById("cv");
const ctx = cv.getContext("2d");

function b64Bytes(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sampleFt(x, z) {
  if (!D) return 750;
  if (Math.abs(x - GCX0) <= GR && Math.abs(z - GCZ0) <= GR) {
    const fx = ((x - (GCX0 - GR)) / (2 * GR)) * (GN - 1);
    const fz = ((z - (GCZ0 - GR)) / (2 * GR)) * (GN - 1);
    const ix = Math.max(0, Math.min(GN - 2, fx | 0));
    const iz = Math.max(0, Math.min(GN - 2, fz | 0));
    const dx = fx - ix, dz = fz - iz;
    return (gElevFt[iz*GN+ix]*(1-dx) + gElevFt[iz*GN+ix+1]*dx)*(1-dz) + (gElevFt[(iz+1)*GN+ix]*(1-dx) + gElevFt[(iz+1)*GN+ix+1]*dx)*dz;
  }
  const fx = ((x - XMIN) / W_YD) * (NX - 1);
  const fz = ((z - ZMIN) / L_YD) * (NZ - 1);
  const ix = Math.max(0, Math.min(NX - 2, fx | 0));
  const iz = Math.max(0, Math.min(NZ - 2, fz | 0));
  const dx = Math.max(0, Math.min(1, fx - ix)), dz = Math.max(0, Math.min(1, fz - iz));
  return (elevFt[iz*NX+ix]*(1-dx) + elevFt[iz*NX+ix+1]*dx)*(1-dz) + (elevFt[(iz+1)*NX+ix]*(1-dx) + elevFt[(iz+1)*NX+ix+1]*dx)*dz;
}

const ftToY = ft => (ft - MINFT) * (1 / 3) * exag;
const groundY = (x, z, lift = 0) => ftToY(sampleFt(x, z)) + lift;

function ydToTx(x, z) { return [((x - XMIN) / W_YD) * TW, ((z - ZMIN) / L_YD) * TH]; }

function traceSmoothPoly(c, poly) {
  if (!poly || poly.length < 3) return;
  const pts = poly.map(([x, z]) => ydToTx(x, z));
  const n = pts.length;
  c.beginPath();
  c.moveTo(0.5*(pts[n-1][0]+pts[0][0]), 0.5*(pts[n-1][1]+pts[0][1]));
  for (let i = 0; i < n; i++) {
    const nxt = pts[(i+1)%n];
    c.quadraticCurveTo(pts[i][0], pts[i][1], 0.5*(pts[i][0]+nxt[0]), 0.5*(pts[i][1]+nxt[1]));
  }
  c.closePath();
}
function tracePoly(c, poly) {
  if (!poly || poly.length < 3) return;
  c.beginPath();
  const [x0, y0] = ydToTx(poly[0][0], poly[0][1]);
  c.moveTo(x0, y0);
  for (let i = 1; i < poly.length; i++) {
    const [x, y] = ydToTx(poly[i][0], poly[i][1]);
    c.lineTo(x, y);
  }
  c.closePath();
}

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi)) inside = !inside;
  }
  return inside;
}

// Polyline sampling along hole dogleg centerline
function clLen(cl) {
  let s = 0;
  for (let i = 0; i < cl.length - 1; i++) s += Math.hypot(cl[i+1][0]-cl[i][0], cl[i+1][1]-cl[i][1]);
  return s;
}
function sampleCL(cl, dist) {
  if (dist <= 0) return cl[0];
  let acc = 0;
  for (let i = 0; i < cl.length - 1; i++) {
    const a = cl[i], b = cl[i+1];
    const seg = Math.hypot(b[0]-a[0], b[1]-a[1]);
    if (acc + seg >= dist && seg > 1e-6) {
      const t = (dist - acc) / seg;
      return [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t];
    }
    acc += seg;
  }
  return cl[cl.length - 1];
}

// Wind relative to a shot vector (dx, dz) in local hole coords (-Z = hole bearing)
function windForShot(dx, dz) {
  if (!D || WIND.mph < 0.5) return { head: 0, cross: 0 };
  // Shot heading relative to hole bearing: straight along -Z is 0 deg; +X is +90 deg
  const shotRelDeg = Math.atan2(dx, -dz) * 180 / Math.PI;
  const shotBrg = (D.geo.brg + shotRelDeg + 360) % 360;
  const relRad = (WIND.fromDeg - shotBrg) * Math.PI / 180;
  return {
    head: WIND.mph * Math.cos(relRad),   // + = headwind (plays longer), - = tailwind (plays shorter)
    cross: WIND.mph * Math.sin(relRad),  // + = from right -> pushes left
  };
}

function calcPlaysLike(fromPt, toPt) {
  const dx = toPt[0] - fromPt[0], dz = toPt[1] - fromPt[1];
  const raw = Math.hypot(dx, dz);
  const dElevFt = sampleFt(toPt[0], toPt[1]) - sampleFt(fromPt[0], fromPt[1]);
  const elevAdj = dElevFt / 3.0; // +1 yd per 3 ft uphill
  const w = windForShot(dx, dz);
  const windAdj = raw * (w.head > 0 ? w.head * 0.010 : w.head * 0.0055);
  return {
    raw: Math.round(raw),
    elevAdj: Math.round(elevAdj),
    windAdj: Math.round(windAdj),
    plays: Math.max(10, Math.round(raw + elevAdj + windAdj)),
    head: w.head,
    cross: w.cross,
  };
}

function pickClubForYds(playsYds) {
  let best = bag[bag.length - 1], bestScore = 1e9;
  for (const c of bag) {
    const diff = c.yds - playsYds;
    const score = Math.abs(diff) + (diff > 3 ? 2.5 : 0);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  if (playsYds < 42) {
    return { id: "CHIP", short: "Pitch", name: "Pitch / 58°", yds: playsYds, mL: 3, mR: 3, dy: 2.8, apex: 14, cut: -0.3 };
  }
  return best;
}

function activePinXZ() {
  if (pinMode === "custom" && customPin) return customPin;
  return D.pts.pins[pinMode] || D.pts.pins.mid;
}

// Resolve real OSM tee pad for Black / Blue / White / Gold
function applyTeeBoxToHole() {
  if (!D || !baseTeePt || !baseCL) return;
  const [btx, btz] = baseTeePt;
  const [gcx, gcz] = D.pts.gc;
  const baseDist = clLen(baseCL);
  if (activeTeeSet === "white") {
    D.pts.tee = [...baseTeePt];
    D.cl = baseCL.map(p => [...p]);
    activeTeeYds = D.meta.yds;
    return;
  }
  const targetDist = baseDist * (1 + TEE_DEFS[activeTeeSet].deltaPct);
  // Find candidate OSM tee boxes in D.poly.tees aligned near the tee complex
  const v1 = baseCL[1] || [gcx, gcz];
  const tailLen = clLen(baseCL.slice(1));
  const dirX = v1[0] - btx, dirZ = v1[1] - btz, dl = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / dl, uz = dirZ / dl;
  let best = null, bestErr = 1e9;
  for (const tp of D.poly.tees) {
    if (!tp || tp.length < 3) continue;
    const cx = tp.reduce((s, p) => s + p[0], 0) / tp.length;
    const cz = tp.reduce((s, p) => s + p[1], 0) / tp.length;
    if (Math.hypot(cx - btx, cz - btz) > 95) continue;
    const lat = Math.abs((cx - btx)*(-uz) + (cz - btz)*ux);
    if (lat > 32) continue;
    const dG = Math.hypot(v1[0] - cx, v1[1] - cz) + tailLen;
    const err = Math.abs(dG - targetDist);
    if (err < bestErr) { bestErr = err; best = [cx, cz, dG]; }
  }
  let ntx, ntz;
  if (best && bestErr <= 22) {
    ntx = best[0]; ntz = best[1];
  } else {
    // Interpolate cleanly along tee line
    const shift = baseDist - targetDist; // + moves forward toward v1, - moves back
    ntx = btx + ux * shift;
    ntz = btz + uz * shift;
    ntx = Math.max(XMIN + 8, Math.min(XMAX - 8, ntx));
    ntz = Math.max(ZMIN + 8, Math.min(ZMAX - 8, ntz));
  }
  D.pts.tee = [Number(ntx.toFixed(1)), Number(ntz.toFixed(1)), Number(sampleFt(ntx, ntz).toFixed(1))];
  D.cl = [[D.pts.tee[0], D.pts.tee[1]], ...baseCL.slice(1)];
  activeTeeYds = Math.max(80, Math.round(D.meta.yds + (clLen(D.cl) - baseDist)));
}

// Compute real 1m LiDAR Putt Break & Aim Point from puttBall -> active pin
function computePuttRead() {
  if (!D || !puttBall) { puttInfo = null; return; }
  const [bx, bz] = puttBall, [px, pz] = PLAN.pin;
  const dx = px - bx, dz = pz - bz;
  const distYd = Math.hypot(dx, dz);
  if (distYd < 0.35) { puttInfo = null; return; }
  const distFt = distYd * 3.0;
  const bFt = sampleFt(bx, bz), pFt = sampleFt(px, pz);
  const dElevFt = pFt - bFt;
  const dElevIn = dElevFt * 12.0;
  // Standard green speed elevation play (~10.5 stimp): +1 ft per +1.5 in uphill, -1 ft per -1.2 in downhill
  const playsFt = Math.max(2, Math.round(distFt + (dElevIn >= 0 ? dElevIn * 0.65 : dElevIn * 0.85)));

  // Unit vector along putt (ux, uz) and right-hand normal (rx, rz) = (-uz, ux)
  const ux = dx / distYd, uz = dz / distYd;
  const rx = -uz, rz = ux;
  // Integrate cross-slope along putt (weighted heavier near cup where ball slows down!)
  let weightedCross = 0, wSum = 0;
  const N = 22;
  for (let i = 1; i <= N; i++) {
    const t = i / (N + 1);
    const sx = bx + dx * t, sz = bz + dz * t;
    // Cross gradient in ft per ft (positive = higher on RIGHT -> breaks LEFT -> aim RIGHT!)
    const gRight = (sampleFt(sx + rx * 1.2, sz + rz * 1.2) - sampleFt(sx - rx * 1.2, sz - rz * 1.2)) / 7.2;
    const w = 0.4 + 1.2 * t; // ball bends more as it slows down near cup
    weightedCross += gRight * w;
    wSum += w;
  }
  const avgCrossPct = (weightedCross / wSum) * 100.0; // % slope (+ = high right)
  // Break in inches calibrated for ~10.5 Stimp green (~0.42 in per % slope per ft of putt, scaled slightly for downhill)
  const speedBoost = dElevIn < -3 ? 1.22 : (dElevIn > 4 ? 0.85 : 1.0);
  const aimRightIn = avgCrossPct * distFt * 0.34 * speedBoost;
  const aimYd = aimRightIn / 36.0;
  const aimPt = [px + rx * aimYd, pz + rz * aimYd];

  // Build smooth quadratic break curve from ball -> control(aim-shifted mid) -> cup
  const ctrlX = 0.5*(bx + px) + rx * aimYd * 0.72;
  const ctrlZ = 0.5*(bz + pz) + rz * aimYd * 0.72;
  const curvePts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, it = 1 - t;
    const x = it*it*bx + 2*it*t*ctrlX + t*t*px;
    const z = it*it*bz + 2*it*t*ctrlZ + t*t*pz;
    curvePts.push([x, groundY(x, z, 0.25), z]);
  }
  const absIn = Math.round(Math.abs(aimRightIn));
  puttInfo = {
    distFt: Math.round(distFt),
    dElevIn: Math.round(dElevIn),
    playsFt,
    breakIn: absIn,
    breakSide: absIn <= 2 ? "Straight" : (aimRightIn > 0 ? `${absIn} in Right` : `${absIn} in Left`),
    aimPt,
    curvePts,
  };
}

function updateToolPill() {
  const pill = document.getElementById("tool-pill");
  const txt = document.getElementById("tool-txt");
  if (activeMode === "green" && puttInfo) {
    pill.className = "tool-pill show putt";
    const elTxt = puttInfo.dElevIn === 0 ? "flat" : (puttInfo.dElevIn > 0 ? `↑${puttInfo.dElevIn} in` : `↓${Math.abs(puttInfo.dElevIn)} in`);
    txt.innerHTML = `⚪ <strong>${puttInfo.distFt} ft</strong> · ${elTxt} (plays ${puttInfo.playsFt} ft) · <span style="color:#6ee7a0;">Aim ${puttInfo.breakSide}</span>`;
    return;
  }
  if ((activeMode === "orbit" || activeMode === "top") && measurePt) {
    const src = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : [D.pts.tee[0], D.pts.tee[1]];
    const toSpot = calcPlaysLike(src, measurePt);
    const toPin  = calcPlaysLike(measurePt, PLAN.pin);
    const club = pickClubForYds(toPin.plays);
    pill.className = "tool-pill show";
    txt.innerHTML = `⊕ <strong>${toSpot.raw}y</strong> (${toSpot.plays}y) → Leaves <strong>${toPin.raw}y</strong> (plays ${toPin.plays}y · <span style="color:#ffd66b;">${club.short}</span>)`;
    return;
  }
  pill.className = "tool-pill";
}

function recomputePlan() {
  if (!D) return;
  const par = D.meta.par;
  PLAN.isPar3 = par === 3;
  PLAN.isPar5 = par === 5;
  const teeId = holeTeeChoice[activeHoleNum] || D.meta.teeClub || "3H";
  const tc = bag.find(c => c.id === teeId) || bag[2];
  PLAN.teeClub = tc;

  const [tx, tz] = D.pts.tee;
  const [px, pz] = activePinXZ();
  const teeFt = sampleFt(tx, tz);
  const pinFt = sampleFt(px, pz);
  PLAN.pin = [px, pz, pinFt];

  const totalCL = clLen(D.cl);

  if (PLAN.isPar3) {
    const pl = calcPlaysLike([tx, tz], [px, pz]);
    PLAN.teeYds = pl.raw;
    PLAN.land = [px, pz, pinFt];
    PLAN.layup = null;
    PLAN.layupClub = null;
    PLAN.appClub = pickClubForYds(pl.plays);
    PLAN.landDiffFt = Math.round(pinFt - teeFt);
    PLAN.remYds = pl.raw;
    PLAN.playsYds = pl.plays;
    PLAN.windAdj = pl.windAdj;
    PLAN.elevAdj = pl.elevAdj;
  } else if (PLAN.isPar5) {
    const tDist = Math.max(130, Math.min(totalCL - 150, tc.yds));
    const [lx, lz] = sampleCL(D.cl, tDist);
    const lFt = sampleFt(lx, lz);
    PLAN.teeYds = Math.round(tDist);
    PLAN.land = [lx, lz, lFt];
    PLAN.landDiffFt = Math.round(lFt - teeFt);

    // Layup target along centerline leaving ~125y (or PDF layup yardage)
    const targetLayupDist = Math.min(totalCL - 95, Math.max(tDist + 70, D.meta.layupYds || (totalCL - 125)));
    const [ux, uz] = sampleCL(D.cl, targetLayupDist);
    const uFt = sampleFt(ux, uz);
    PLAN.layup = [ux, uz, uFt];
    const plLay = calcPlaysLike([lx, lz], [ux, uz]);
    PLAN.layupYds = plLay.raw;
    PLAN.layupClub = pickClubForYds(plLay.plays);

    // Approach from layup (or live GPS!) to pin
    const appFrom = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : [ux, uz];
    const plApp = calcPlaysLike(appFrom, [px, pz]);
    PLAN.remYds = plApp.raw;
    PLAN.playsYds = plApp.plays;
    PLAN.windAdj = plApp.windAdj;
    PLAN.elevAdj = plApp.elevAdj;
    PLAN.appClub = pickClubForYds(plApp.plays);
  } else {
    // Par 4
    const tDist = Math.max(120, Math.min(totalCL - 25, tc.yds));
    const [lx, lz] = sampleCL(D.cl, tDist);
    const lFt = sampleFt(lx, lz);
    PLAN.teeYds = Math.round(tDist);
    PLAN.land = [lx, lz, lFt];
    PLAN.landDiffFt = Math.round(lFt - teeFt);
    PLAN.layup = null;
    PLAN.layupClub = null;

    const appFrom = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : [lx, lz];
    const plApp = calcPlaysLike(appFrom, [px, pz]);
    PLAN.remYds = plApp.raw;
    PLAN.playsYds = plApp.plays;
    PLAN.windAdj = plApp.windAdj;
    PLAN.elevAdj = plApp.elevAdj;
    PLAN.appClub = pickClubForYds(plApp.plays);
  }

  // GPS Live Caddie calculations (From YOU -> Pin + F/M/B)
  if (GPS.active && GPS.onHole) {
    const pl = calcPlaysLike([GPS.x, GPS.z], [px, pz]);
    PLAN.gpsRaw = pl.raw;
    PLAN.gpsPlays = pl.plays;
    PLAN.gpsClub = pickClubForYds(pl.plays);
    PLAN.gpsFront = Math.round(Math.hypot(D.pts.pins.front[0]-GPS.x, D.pts.pins.front[1]-GPS.z));
    PLAN.gpsMid   = Math.round(Math.hypot(D.pts.pins.mid[0]-GPS.x,   D.pts.pins.mid[1]-GPS.z));
    PLAN.gpsBack  = Math.round(Math.hypot(D.pts.pins.back[0]-GPS.x,  D.pts.pins.back[1]-GPS.z));
  }
}

// Hillshade + LiDAR Topo Caches
function buildShadingCaches() {
  shadeCv.width = NX * 2; shadeCv.height = NZ * 2;
  lidarCv.width = NX * 2; lidarCv.height = NZ * 2;
  const sw = shadeCv.width, sh = shadeCv.height;
  const sImd = sctx.createImageData(sw, sh);
  const lImd = lctx.createImageData(sw, sh);
  const st = [0, 0.25, 0.50, 0.72, 0.88, 1.0];
  const cl = [[34,72,98],[58,122,106],[134,176,112],[226,214,162],[216,148,92],[188,86,52]];
  const span = Math.max(8, MAXFT - MINFT);

  for (let j = 0; j < sh; j++) {
    const z = ZMIN + (j / (sh - 1)) * L_YD;
    for (let i = 0; i < sw; i++) {
      const x = XMIN + (i / (sw - 1)) * W_YD;
      const e = sampleFt(x, z);
      const ex1 = sampleFt(x + 2.5, z) - sampleFt(x - 2.5, z);
      const ez1 = sampleFt(x, z + 2.5) - sampleFt(x, z - 2.5);
      const slope = Math.hypot(ex1, ez1) / 5.0;
      let nx = -ex1 * 0.22 * exag, ny = 1.0, nz = -ez1 * 0.22 * exag;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const ndl = Math.max(0, nx*(-0.62) + ny*0.72 + nz*0.30);
      const lit = 0.68 + 0.44 * ndl;

      const ht = Math.max(0, Math.min(1, (e - MINFT) / span));
      let r = 74 + ht * 32, g = 114 + ht * 32, b = 56 + ht * 16;
      if (slope > 0.72) {
        const sf = Math.min(0.65, (slope - 0.72) * 0.75);
        r = r*(1-sf) + 168*sf; g = g*(1-sf) + 154*sf; b = b*(1-sf) + 122*sf;
      }
      const idx = (j * sw + i) * 4;
      sImd.data[idx]   = Math.min(255, r * lit * (1 + (ndl - 0.5) * 0.1));
      sImd.data[idx+1] = Math.min(255, g * lit);
      sImd.data[idx+2] = Math.min(255, b * lit * (1 + (0.5 - ndl) * 0.12));
      sImd.data[idx+3] = 255;

      let k = 0; while (k < st.length - 2 && ht > st[k+1]) k++;
      const f = (ht - st[k]) / (st[k+1] - st[k]);
      lImd.data[idx]   = Math.min(255, (cl[k][0]+f*(cl[k+1][0]-cl[k][0])) * lit);
      lImd.data[idx+1] = Math.min(255, (cl[k][1]+f*(cl[k+1][1]-cl[k][1])) * lit);
      lImd.data[idx+2] = Math.min(255, (cl[k][2]+f*(cl[k+1][2]-cl[k][2])) * lit);
      lImd.data[idx+3] = 255;
    }
  }
  sctx.putImageData(sImd, 0, 0);
  lctx.putImageData(lImd, 0, 0);
}

function drawContoursTex(c, grid, gw, gh, x0, x1, z0, z1, levels, styleFn) {
  const cw = (x1 - x0) / (gw - 1), ch = (z1 - z0) / (gh - 1);
  for (const lvl of levels) {
    const st = styleFn(lvl);
    c.strokeStyle = st.col; c.lineWidth = st.w;
    c.beginPath();
    for (let j = 0; j < gh - 1; j++) {
      for (let i = 0; i < gw - 1; i++) {
        const v00 = grid[j*gw+i], v10 = grid[j*gw+i+1], v11 = grid[(j+1)*gw+i+1], v01 = grid[(j+1)*gw+i];
        const m = (v00>=lvl?1:0)|(v10>=lvl?2:0)|(v11>=lvl?4:0)|(v01>=lvl?8:0);
        if (m === 0 || m === 15) continue;
        const pts = [];
        const ip = (a, b) => (lvl - a) / (b - a || 1e-6);
        if ((m&1)!==((m&2)>>1)) pts.push([x0+(i+ip(v00,v10))*cw, z0+j*ch]);
        if (((m&2)>>1)!==((m&4)>>2)) pts.push([x0+(i+1)*cw, z0+(j+ip(v10,v11))*ch]);
        if (((m&4)>>2)!==((m&8)>>3)) pts.push([x0+(i+1-ip(v11,v01))*cw, z0+(j+1)*ch]);
        if (((m&8)>>3)!==(m&1)) pts.push([x0+i*cw, z0+(j+1-ip(v01,v00))*ch]);
        if (pts.length >= 2) {
          const [ax, ay] = ydToTx(pts[0][0], pts[0][1]), [bx, by] = ydToTx(pts[1][0], pts[1][1]);
          c.moveTo(ax, ay); c.lineTo(bx, by);
          if (pts.length === 4) {
            const [cx, cy] = ydToTx(pts[2][0], pts[2][1]), [dx, dy] = ydToTx(pts[3][0], pts[3][1]);
            c.moveTo(cx, cy); c.lineTo(dx, dy);
          }
        }
      }
    }
    c.stroke();
  }
}

function rebuildSurfaceTexture() {
  if (!D) return;
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = "high";
  const P = D.poly;

  if (surfMode === "course") {
    // 1. Hillshaded Hill Country terrain
    tctx.drawImage(shadeCv, 0, 0, TW, TH);

    // 2. Woodland floor shadow pools under satellite tree canopy
    for (let i = 0; i < D.trees.length; i++) {
      const [tx, tz, r] = D.trees[i];
      const [px, py] = ydToTx(tx, tz);
      const rp = (r / W_YD) * TW * 1.45;
      const g = tctx.createRadialGradient(px, py, rp*0.15, px, py, rp);
      g.addColorStop(0, "rgba(28, 48, 24, 0.52)");
      g.addColorStop(0.65, "rgba(38, 62, 30, 0.24)");
      g.addColorStop(1, "rgba(38, 62, 30, 0)");
      tctx.fillStyle = g;
      tctx.beginPath(); tctx.arc(px, py, rp, 0, Math.PI*2); tctx.fill();
    }

    // 3. Neighboring greens for authentic course context
    for (const og of P.otherGreens) {
      traceSmoothPoly(tctx, og);
      tctx.fillStyle = "rgba(84, 158, 74, 0.85)"; tctx.fill();
      tctx.strokeStyle = "rgba(58, 114, 52, 0.65)"; tctx.lineWidth = 3.5; tctx.stroke();
    }

    // 4. Striped Bermuda Fairways
    for (const fw of P.fairways) {
      tctx.save();
      traceSmoothPoly(tctx, fw);
      tctx.strokeStyle = "rgba(68,122,52,0.72)"; tctx.lineWidth = 12; tctx.stroke();
      tctx.clip();
      tctx.fillStyle = "#6dc056"; tctx.fillRect(0, 0, TW, TH);
      tctx.fillStyle = "#5eb049";
      const sp = 28;
      for (let y = -TW; y < TH + TW; y += sp * 2) {
        tctx.beginPath();
        tctx.moveTo(0, y); tctx.lineTo(TW, y - 110);
        tctx.lineTo(TW, y - 110 + sp); tctx.lineTo(0, y + sp);
        tctx.closePath(); tctx.fill();
      }
      tctx.restore();
    }

    // 5. Ponds & Creeks (Holes 5, 6, 7, 13, 18!)
    for (const crk of P.creeks) {
      tctx.save();
      tctx.lineCap = "round"; tctx.lineJoin = "round";
      tctx.beginPath();
      const [x0, y0] = ydToTx(crk[0][0], crk[0][1]);
      tctx.moveTo(x0, y0);
      for (let i = 1; i < crk.length; i++) { const [x, y] = ydToTx(crk[i][0], crk[i][1]); tctx.lineTo(x, y); }
      tctx.strokeStyle = "rgba(154,142,118,0.78)"; tctx.lineWidth = 18; tctx.stroke();
      tctx.strokeStyle = "#2b7fa6"; tctx.lineWidth = 11.5; tctx.stroke();
      tctx.strokeStyle = "rgba(140,224,250,0.48)"; tctx.lineWidth = 3.5; tctx.stroke();
      tctx.restore();
    }
    for (const wp of P.water) {
      tctx.save();
      traceSmoothPoly(tctx, wp);
      tctx.strokeStyle = "rgba(178,168,142,0.85)"; tctx.lineWidth = 10; tctx.stroke();
      const grad = tctx.createLinearGradient(0, 0, TW, TH);
      grad.addColorStop(0, "#24769c");
      grad.addColorStop(0.5, "#1a5c7e");
      grad.addColorStop(1, "#2a84ab");
      tctx.fillStyle = grad; tctx.fill();
      tctx.strokeStyle = "rgba(165,235,255,0.42)"; tctx.lineWidth = 3; tctx.stroke();
      tctx.restore();
    }

    // 6. Concrete Cart Paths & Roads
    function drawRibbon(lines, col, edgeCol, w) {
      for (const line of lines) {
        if (line.length < 2) continue;
        tctx.save();
        tctx.lineCap = "round"; tctx.lineJoin = "round";
        tctx.beginPath();
        const [x0, y0] = ydToTx(line[0][0], line[0][1]);
        tctx.moveTo(x0, y0);
        for (let i = 1; i < line.length; i++) { const [x, y] = ydToTx(line[i][0], line[i][1]); tctx.lineTo(x, y); }
        tctx.strokeStyle = edgeCol; tctx.lineWidth = w + 4.5; tctx.stroke();
        tctx.strokeStyle = col;     tctx.lineWidth = w;       tctx.stroke();
        tctx.restore();
      }
    }
    drawRibbon(P.roads, "#888f96", "rgba(218,214,202,0.72)", 22.0);
    drawRibbon(P.carts, "#ddd4be", "rgba(110,100,82,0.52)", 9.5);

    // 7. Tee Boxes
    for (const tp of P.tees) {
      tctx.save();
      tracePoly(tctx, tp);
      tctx.fillStyle = "#52ae49"; tctx.fill();
      tctx.strokeStyle = "rgba(232,255,220,0.8)"; tctx.lineWidth = 2.4; tctx.stroke();
      tctx.restore();
    }

    // 8. Sculpted Silica Sand Bunkers
    for (const bp of P.bunk) {
      tctx.save();
      traceSmoothPoly(tctx, bp);
      tctx.strokeStyle = "rgba(64, 92, 46, 0.72)"; tctx.lineWidth = 10; tctx.stroke();
      tctx.fillStyle = "#c9b892"; tctx.fill();
      tctx.clip();
      tctx.translate(6.0, 6.0);
      traceSmoothPoly(tctx, bp);
      tctx.fillStyle = "#f4ebd2"; tctx.fill();
      tctx.restore();
    }

    // 9. Tactile LiDAR hillshade + grass micro-grain
    tctx.save();
    tctx.globalCompositeOperation = "soft-light";
    tctx.globalAlpha = 0.50;
    tctx.drawImage(shadeCv, 0, 0, TW, TH);
    tctx.globalCompositeOperation = "source-over";
    tctx.globalAlpha = 1.0;
    tctx.fillStyle = grainPat;
    tctx.fillRect(0, 0, TW, TH);
    tctx.restore();
  } else {
    tctx.drawImage(lidarCv, 0, 0, TW, TH);
    for (const wp of P.water) { traceSmoothPoly(tctx, wp); tctx.fillStyle = "rgba(38,136,192,0.82)"; tctx.fill(); }
    for (const bp of P.bunk)  { traceSmoothPoly(tctx, bp); tctx.fillStyle = "rgba(246,238,214,0.72)"; tctx.fill(); }
  }

  // 10. Crisp 2-ft & 10-ft LiDAR Contours baked at 1152x2250
  if (showCont) {
    const lvls = [];
    for (let f = Math.ceil(MINFT/2)*2; f <= MAXFT; f += 2) lvls.push(f);
    drawContoursTex(tctx, elevFt, NX, NZ, XMIN, XMAX, ZMIN, ZMAX, lvls, l => ({
      col: l % 10 === 0 ? "rgba(255, 238, 178, 0.62)" : "rgba(255, 255, 255, 0.16)",
      w: l % 10 === 0 ? 2.4 : 1.1,
    }));
  }

  // 11. Green Collar + Smooth Height Heatmap
  const [gcx, gcz] = D.pts.gc;
  tctx.save();
  const collar = P.green.map(([x, z]) => [gcx + (x-gcx)*1.14, gcz + (z-gcz)*1.14]);
  traceSmoothPoly(tctx, collar);
  tctx.fillStyle = "rgba(68, 148, 62, 0.88)"; tctx.fill();
  tctx.restore();

  if (showGreen) {
    tctx.save();
    traceSmoothPoly(tctx, P.green);
    tctx.fillStyle = "#4cb349"; tctx.fill();
    tctx.clip();
    const gTmp = document.createElement("canvas"); gTmp.width = GN; gTmp.height = GN;
    const gc2 = gTmp.getContext("2d");
    const gd = gc2.createImageData(GN, GN);
    for (let i = 0; i < GN*GN; i++) {
      const rel = Math.max(-1, Math.min(1, (gElevFt[i] - GMFT) / 1.8));
      const r = rel < 0 ? 36 + (rel+1)*199 : 235 + rel*(198-235);
      const g = rel < 0 ? 98 + (rel+1)*126 : 224 + rel*(56-224);
      const b = rel < 0 ? 178 + (rel+1)*(-2) : 176 + rel*(38-176);
      gd.data[i*4]=r; gd.data[i*4+1]=g; gd.data[i*4+2]=b; gd.data[i*4+3]=192;
    }
    gc2.putImageData(gd, 0, 0);
    const [gx0, gy0] = ydToTx(GCX0-GR, GCZ0-GR), [gx1, gy1] = ydToTx(GCX0+GR, GCZ0+GR);
    tctx.drawImage(gTmp, gx0, gy0, gx1-gx0, gy1-gy0);
    tctx.restore();
  } else {
    traceSmoothPoly(tctx, P.green);
    tctx.fillStyle = "#52ba4f"; tctx.fill();
  }
}

// Precompute razor-sharp 3D vector overlays
function extractContoursVec(grid, gw, gh, x0, x1, z0, z1, levels) {
  const cw = (x1 - x0) / (gw - 1), ch = (z1 - z0) / (gh - 1);
  const out = [];
  for (const lvl of levels) {
    const segs = [];
    for (let j = 0; j < gh - 1; j++) {
      for (let i = 0; i < gw - 1; i++) {
        const v00 = grid[j*gw+i], v10 = grid[j*gw+i+1], v11 = grid[(j+1)*gw+i+1], v01 = grid[(j+1)*gw+i];
        const m = (v00>=lvl?1:0)|(v10>=lvl?2:0)|(v11>=lvl?4:0)|(v01>=lvl?8:0);
        if (m === 0 || m === 15) continue;
        const pts = [];
        const ip = (a, b) => (lvl - a) / (b - a || 1e-6);
        if ((m&1)!==((m&2)>>1)) pts.push([x0+(i+ip(v00,v10))*cw, z0+j*ch]);
        if (((m&2)>>1)!==((m&4)>>2)) pts.push([x0+(i+1)*cw, z0+(j+ip(v10,v11))*ch]);
        if (((m&4)>>2)!==((m&8)>>3)) pts.push([x0+(i+1-ip(v11,v01))*cw, z0+(j+1)*ch]);
        if (((m&8)>>3)!==(m&1)) pts.push([x0+i*cw, z0+(j+1-ip(v01,v00))*ch]);
        if (pts.length >= 2) {
          segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
          if (pts.length === 4) segs.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]);
        }
      }
    }
    out.push({ lvl, segs });
  }
  return out;
}

function buildVectorOverlays() {
  VEC.dropMaj = []; VEC.dropMin = []; VEC.rise = []; VEC.microMaj = []; VEC.microMin = []; VEC.greenRim = [];
  const gLvls = []; for (let r = -12; r <= 6; r++) if (r !== 0) gLvls.push(GMFT + r);
  for (const { lvl, segs } of extractContoursVec(gElevFt, GN, GN, GCX0-GR, GCX0+GR, GCZ0-GR, GCZ0+GR, gLvls)) {
    const rel = Math.round(lvl - GMFT);
    if (rel < 0) (Math.abs(rel) % 5 === 0 ? VEC.dropMaj : VEC.dropMin).push(...segs);
    else VEC.rise.push(...segs);
  }
  const mLvls = []; for (let m = -10; m <= 10; m++) mLvls.push(GMFT + m * 0.25);
  for (const { lvl, segs } of extractContoursVec(gElevFt, GN, GN, GCX0-GR, GCX0+GR, GCZ0-GR, GCZ0+GR, mLvls)) {
    const isFt = Math.abs(Math.round((lvl - GMFT) * 4)) % 4 === 0;
    (isFt ? VEC.microMaj : VEC.microMin).push(...segs);
  }
  const gp = D.poly.green, n = gp.length;
  for (let i = 0; i < n; i++) {
    const pPrev = gp[(i-1+n)%n], pCur = gp[i], pNext = gp[(i+1)%n];
    const ax = 0.5*(pPrev[0]+pCur[0]), az = 0.5*(pPrev[1]+pCur[1]);
    const bx = 0.5*(pCur[0]+pNext[0]), bz = 0.5*(pCur[1]+pNext[1]);
    for (let s = 0; s < 4; s++) {
      const t = s / 4, it = 1 - t;
      VEC.greenRim.push([it*it*ax + 2*it*t*pCur[0] + t*t*bx, it*it*az + 2*it*t*pCur[1] + t*t*bz]);
    }
  }
  rebuildPlanVectors();
}

function rebuildPlanVectors() {
  if (!D) return;
  const [tx, tz] = D.pts.tee, [lx, lz] = PLAN.land, [px, pz] = PLAN.pin;
  const tc = PLAN.teeClub, lc = PLAN.layupClub, ac = PLAN.appClub;

  function makeOval(cx, cz, ml, mr, dy, stroke, fill, shot) {
    const rx = 0.5*(ml+mr), sx = 0.5*(mr-ml), pts = [];
    for (let k = 0; k < 44; k++) {
      const th = (k / 44) * Math.PI * 2;
      pts.push([cx + sx + Math.cos(th)*rx, cz + Math.sin(th)*dy]);
    }
    return { pts, stroke, fill, cx: cx + sx, cz, shot };
  }

  VEC.ovals = [];
  if (PLAN.isPar3) {
    VEC.ovals.push(makeOval(px, pz, tc.mL, tc.mR, tc.dy, "rgba(255,116,32,0.96)", "rgba(255,116,32,0.18)", 1));
  } else {
    VEC.ovals.push(makeOval(lx, lz, tc.mL, tc.mR, tc.dy, "rgba(255,116,32,0.96)", "rgba(255,116,32,0.16)", 1));
    if (PLAN.isPar5 && PLAN.layup && lc) {
      VEC.ovals.push(makeOval(PLAN.layup[0], PLAN.layup[1], lc.mL, lc.mR, lc.dy, "rgba(56,182,255,0.95)", "rgba(56,182,255,0.16)", 1.5));
    }
    VEC.ovals.push(makeOval(px, pz, ac.mL, ac.mR, ac.dy, "rgba(255,214,107,0.96)", "rgba(255,214,107,0.20)", 2));
  }

  VEC.sight1 = []; VEC.sight1b = []; VEC.sight2 = [];
  function addDashed(dst, x0, z0, x1, z1, startD) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const step = 7.0;
    for (let d = startD; d < len - 2.0; d += step) {
      const t0 = d / len, t1 = Math.min(1, (d + 3.6) / len);
      dst.push([x0+(x1-x0)*t0, z0+(z1-z0)*t0, x0+(x1-x0)*t1, z0+(z1-z0)*t1]);
    }
  }
  if (PLAN.isPar3) {
    addDashed(VEC.sight1, tx, tz, px, pz, 12.0);
  } else if (PLAN.isPar5 && PLAN.layup) {
    addDashed(VEC.sight1,  tx, tz, lx, lz, 14.0);
    addDashed(VEC.sight1b, lx, lz, PLAN.layup[0], PLAN.layup[1], 4.0);
    const aFrom = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : PLAN.layup;
    addDashed(VEC.sight2,  aFrom[0], aFrom[1], px, pz, 4.0);
  } else {
    addDashed(VEC.sight1, tx, tz, lx, lz, 14.0);
    const aFrom = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : [lx, lz];
    addDashed(VEC.sight2, aFrom[0], aFrom[1], px, pz, 4.0);
  }
}

function makeArc(from, to, apexH, cutAmt, steps) {
  const y0 = groundY(from[0], from[1], 0.3), y1 = groundY(to[0], to[1], 0.28);
  const apex = Math.max(y0, y1) + apexH * (0.75 + 0.25 * exag);
  const dx = to[0] - from[0], dz = to[1] - from[1];
  const dl = Math.hypot(dx, dz) || 1;
  // Perpendicular right vector (-dz/dl, dx/dl)
  const rx = -dz / dl, rz = dx / dl;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = cutAmt * Math.sin(Math.PI * t) * (1 - 0.3 * t);
    const x = from[0] + dx*t + rx*c, z = from[1] + dz*t + rz*c;
    const yb = y0 + (y1 - y0)*t;
    pts.push([x, yb + Math.sin(Math.pow(t, 0.84)*Math.PI)*(apex - yb), z]);
  }
  return pts;
}

function rebuildShotArcs() {
  if (!D) return;
  const [tx, tz] = D.pts.tee, [lx, lz] = PLAN.land, [px, pz] = PLAN.pin;
  const tc = PLAN.teeClub, lc = PLAN.layupClub, ac = PLAN.appClub;
  shot1Pts = []; shot1bPts = []; shot2Pts = [];
  if (PLAN.isPar3) {
    shot1Pts = makeArc([tx, tz], [px, pz], tc.apex || 27, tc.cut || -2.0, 40);
  } else if (PLAN.isPar5 && PLAN.layup) {
    shot1Pts  = makeArc([tx, tz], [lx, lz], tc.apex || 30, tc.cut || -5.0, 44);
    shot1bPts = makeArc([lx, lz], PLAN.layup, lc ? lc.apex : 26, lc ? lc.cut : -2.0, 34);
    const aFrom = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : PLAN.layup;
    shot2Pts  = makeArc(aFrom, [px, pz], ac ? ac.apex : 28, ac ? ac.cut : -1.4, 34);
  } else {
    shot1Pts = makeArc([tx, tz], [lx, lz], tc.apex || 28, tc.cut || -4.0, 44);
    const aFrom = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : [lx, lz];
    shot2Pts = makeArc(aFrom, [px, pz], ac ? ac.apex : 28, ac ? ac.cut : -1.4, 36);
  }
}

// Camera
const cam = {
  yaw: -0.46, pitch: 0.58, dist: 480, tx: 0, ty: 24, tz: 8,
  tYaw: -0.46, tPitch: 0.58, tDist: 480, ttx: 0, tty: 24, ttz: 8,
};

function camFromEyeTarget(eye, tgt) {
  const dx = eye[0]-tgt[0], dy = eye[1]-tgt[1], dz = eye[2]-tgt[2];
  const dist = Math.hypot(dx, dy, dz) || 1;
  return { yaw: Math.atan2(dx, dz), pitch: Math.asin(Math.max(-0.98, Math.min(0.98, dy / dist))), dist, tx: tgt[0], ty: tgt[1], tz: tgt[2] };
}

function setPreset(mode, snap = false) {
  if (!D) return;
  if (mode === "approach" && PLAN.isPar3) mode = "tee";
  activeMode = mode;
  document.querySelectorAll(".cbtn[data-cam]").forEach(b => b.classList.toggle("active", b.dataset.cam === mode));
  document.getElementById("pin-bar").classList.toggle("show", mode === "green" || mode === "approach");
  document.getElementById("btn-putt-mode").style.display = mode === "green" ? "inline-block" : "none";
  if (mode !== "orbit" && mode !== "top") measurePt = null;
  if (mode !== "green") { puttBall = null; puttInfo = null; }
  updateCaddieCard();
  updateToolPill();

  const [tx, tz] = D.pts.tee, [lx, lz] = PLAN.land, [px, pz] = PLAN.pin, [gcx, gcz] = D.pts.gc;
  const yTee = groundY(tx, tz), yLand = groundY(lx, lz), yGc = groundY(gcx, gcz);
  const mob = (appEl.clientWidth || window.innerWidth) < 620;
  const spanScale = L_YD / 450;
  let p;
  if (mode === "orbit") {
    p = { yaw: mob ? -0.44 : -0.56, pitch: mob ? 0.60 : 0.54, dist: (mob ? 515 : 385) * Math.max(0.72, Math.min(1.32, spanScale)), tx: 0, ty: (yTee + yGc) * 0.45, tz: (tz + gcz) * 0.5 + 8 };
  } else if (mode === "tee") {
    // True 6 ft (2.0 yds) eye height standing right behind tee looking straight along Shot 1!
    const tgt = PLAN.isPar3 ? [px, yGc + 2.0, pz] : [lx, yLand + 2.5, lz];
    const dx = tx - tgt[0], dz = tz - tgt[2], dl = Math.hypot(dx, dz) || 1;
    p = camFromEyeTarget([tx + (dx/dl)*6.5, yTee + 2.0, tz + (dz/dl)*6.5], tgt);
  } else if (mode === "approach") {
    // True 6 ft (2.0 yds) eye height standing at GPS spot (if active) or Layup/Landing looking at Pin!
    const src = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : (PLAN.isPar5 && PLAN.layup ? PLAN.layup : [lx, lz]);
    const ySrc = groundY(src[0], src[1]);
    const dx = src[0] - px, dz = src[1] - pz, dl = Math.hypot(dx, dz) || 1;
    p = camFromEyeTarget([src[0] + (dx/dl)*6.5, ySrc + 2.0, src[1] + (dz/dl)*6.5], [px, yGc + 2.0, pz]);
  } else if (mode === "green") {
    if (!showGreen) { showGreen = true; document.getElementById("t-grn").checked = true; rebuildSurfaceTexture(); }
    p = { yaw: -0.48, pitch: 0.66, dist: mob ? 72 : 60, tx: gcx, ty: yGc, tz: gcz - 1 };
  } else if (mode === "top") {
    p = { yaw: 0.0, pitch: 1.48, dist: (mob ? 535 : 450) * Math.max(0.72, Math.min(1.34, spanScale)), tx: 0, ty: (yTee + yGc)*0.5, tz: (tz + gcz)*0.5 };
  }
  cam.tYaw = p.yaw; cam.tPitch = p.pitch; cam.tDist = p.dist;
  cam.ttx = p.tx; cam.tty = p.ty; cam.ttz = p.tz;
  if (snap) {
    cam.yaw = p.yaw; cam.pitch = p.pitch; cam.dist = p.dist;
    cam.tx = p.tx; cam.ty = p.ty; cam.tz = p.tz;
  }
}

let cEye = [0,0,0], cRx = 1, cRy = 0, cRz = 0, cUx = 0, cUy = 1, cUz = 0, cFx = 0, cFy = 0, cFz = -1;
let cFoc = 500, cW = 390, cH = 844;

function updateCamBasis(w, h) {
  cW = w; cH = h;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  cEye = [cam.tx + cam.dist * cp * Math.sin(cam.yaw), cam.ty + cam.dist * sp, cam.tz + cam.dist * cp * Math.cos(cam.yaw)];
  let fx = cam.tx - cEye[0], fy = cam.ty - cEye[1], fz = cam.tz - cEye[2];
  let fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  cFx = fx; cFy = fy; cFz = fz;
  let rx = -fz, rz = fx, rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  cRx = rx; cRy = 0; cRz = rz;
  cUx = -rz*fy; cUy = rz*fx - rx*fz; cUz = rx*fy;
  cFoc = (h * 0.5) / Math.tan((46 * Math.PI / 180) * 0.5);
}

function proj(x, y, z) {
  const dx = x - cEye[0], dy = y - cEye[1], dz = z - cEye[2];
  const pz = dx*cFx + dy*cFy + dz*cFz;
  if (pz <= 0.45) return null;
  const px = dx*cRx + dy*cRy + dz*cRz;
  const py = dx*cUx + dy*cUy + dz*cUz;
  const inv = cFoc / pz;
  return [cW * 0.5 + px * inv, cH * 0.5 - py * inv, pz];
}

// Inverse ray-plane hit at green elevation for tap-to-move pin / putt ball!
function screenToGreenXZ(sx, sy) {
  const nx = (sx - cW * 0.5) / cFoc;
  const ny = (cH * 0.5 - sy) / cFoc;
  const rdx = cFx + nx*cRx + ny*cUx;
  const rdy = cFy + nx*cRy + ny*cUy;
  const rdz = cFz + nx*cRz + ny*cUz;
  if (Math.abs(rdy) < 1e-4) return null;
  const targetY = groundY(D.pts.gc[0], D.pts.gc[1]);
  const t = (targetY - cEye[1]) / rdy;
  if (t <= 0) return null;
  return [cEye[0] + rdx*t, cEye[2] + rdz*t];
}

// Iterative ray-terrain intersection for Tap-to-Measure anywhere on the 3D hole!
function screenToTerrainXZ(sx, sy) {
  const nx = (sx - cW * 0.5) / cFoc;
  const ny = (cH * 0.5 - sy) / cFoc;
  const rdx = cFx + nx*cRx + ny*cUx;
  const rdy = cFy + nx*cRy + ny*cUy;
  const rdz = cFz + nx*cRz + ny*cUz;
  if (rdy >= -0.02) return null;
  const yHi = ftToY(MAXFT) + 4, yLo = ftToY(MINFT) - 4;
  let t0 = Math.max(2, (yHi - cEye[1]) / rdy);
  let t1 = Math.max(t0 + 1, (yLo - cEye[1]) / rdy);
  let prevH = 1;
  for (let i = 0; i <= 32; i++) {
    const t = t0 + (t1 - t0) * (i / 32);
    const rx = cEye[0] + rdx*t, ry = cEye[1] + rdy*t, rz = cEye[2] + rdz*t;
    if (rx < XMIN || rx > XMAX || rz < ZMIN || rz > ZMAX) continue;
    const h = ry - groundY(rx, rz);
    if (h <= 0 && prevH > 0) {
      // Refine 3 bisection steps
      let a = t - (t1 - t0)/32, b = t;
      for (let k = 0; k < 4; k++) {
        const m = 0.5*(a+b);
        const mx = cEye[0]+rdx*m, my = cEye[1]+rdy*m, mz = cEye[2]+rdz*m;
        if (my - groundY(mx, mz) > 0) a = m; else b = m;
      }
      const tm = 0.5*(a+b);
      return [Number((cEye[0]+rdx*tm).toFixed(1)), Number((cEye[2]+rdz*tm).toFixed(1))];
    }
    prevH = h;
  }
  return null;
}

function drawSeg3D(a, b) {
  const az = (a[0]-cEye[0])*cFx + (a[1]-cEye[1])*cFy + (a[2]-cEye[2])*cFz;
  const bz = (b[0]-cEye[0])*cFx + (b[1]-cEye[1])*cFy + (b[2]-cEye[2])*cFz;
  const near = 0.65;
  if (az < near && bz < near) return;
  let p1 = a, p2 = b;
  if (az < near) {
    const t = (near - az) / (bz - az);
    p1 = [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
  } else if (bz < near) {
    const t = (near - bz) / (az - bz);
    p2 = [b[0]+(a[0]-b[0])*t, b[1]+(a[1]-b[1])*t, b[2]+(a[2]-b[2])*t];
  }
  const s1 = proj(p1[0], p1[1], p1[2]), s2 = proj(p2[0], p2[1], p2[2]);
  if (!s1 || !s2) return;
  ctx.moveTo(s1[0], s1[1]); ctx.lineTo(s2[0], s2[1]);
}

function drawPoly3D(pts, fill, stroke, lw = 1) {
  const sp = [];
  for (let i = 0; i < pts.length; i++) {
    const p = proj(pts[i][0], pts[i][1], pts[i][2]);
    if (!p) return;
    sp.push(p);
  }
  ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1]);
  for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawTexturedTri(x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, u2, v2, dpr) {
  const area = (x1 - x0)*(y2 - y0) - (y1 - y0)*(x2 - x0);
  if (Math.abs(area) < 0.25) return;
  if (Math.max(x0,x1,x2) < -4 || Math.min(x0,x1,x2) > cW+4 || Math.max(y0,y1,y2) < -4 || Math.min(y0,y1,y2) > cH+4) return;
  const du1 = u1 - u0, dv1 = v1 - v0, du2 = u2 - u0, dv2 = v2 - v0;
  const det = du1 * dv2 - du2 * dv1;
  if (Math.abs(det) < 1e-6) return;
  const a = ((x1 - x0)*dv2 - (x2 - x0)*dv1) / det;
  const b = ((y1 - y0)*dv2 - (y2 - y0)*dv1) / det;
  const c = (du1*(x2 - x0) - du2*(x1 - x0)) / det;
  const d = (du1*(y2 - y0) - du2*(y1 - y0)) / det;
  const e = x0 - a*u0 - c*v0, f = y0 - b*u0 - d*v0;
  const cx = (x0+x1+x2)/3, cy = (y0+y1+y2)/3;
  const pad = (x, y) => { const dx = x-cx, dy = y-cy, l = Math.hypot(dx,dy)||1; return [x+(dx/l)*0.65, y+(dy/l)*0.65]; };
  const p0 = pad(x0,y0), p1 = pad(x1,y1), p2 = pad(x2,y2);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(p0[0],p0[1]); ctx.lineTo(p1[0],p1[1]); ctx.lineTo(p2[0],p2[1]); ctx.closePath();
  ctx.clip();
  ctx.setTransform(a*dpr, b*dpr, c*dpr, d*dpr, e*dpr, f*dpr);
  ctx.drawImage(texCv, 0, 0);
  ctx.restore();
}

function drawSingleObject(it) {
  if (it.kind === "tree") {
    const [x, z, r, hFt, isOak] = it.t;
    const hYd = hFt * (1/3) * (0.72 + 0.28 * exag);
    const pBase = proj(x, it.y, z), pMid = proj(x, it.y + hYd*0.44, z), pTop = proj(x, it.y + hYd, z);
    if (!pBase || !pMid || !pTop) return;
    const sc = cFoc / pMid[2];
    const radPx = Math.max(2.0, r * sc * 0.92);
    if (pMid[0] < -radPx*1.8 || pMid[0] > cW+radPx*1.8 || pBase[1] < -radPx*2.5 || pTop[1] > cH+radPx*2.5) return;

    ctx.beginPath();
    ctx.ellipse(pBase[0] + radPx*0.42, pBase[1] + radPx*0.14, radPx*0.95, radPx*0.44, 0, 0, Math.PI*2);
    ctx.fillStyle = "rgba(18,30,16,0.28)"; ctx.fill();

    ctx.strokeStyle = "#5c4532"; ctx.lineWidth = Math.max(1.3, radPx * 0.22);
    ctx.beginPath(); ctx.moveTo(pBase[0], pBase[1]); ctx.lineTo(pMid[0], pMid[1]); ctx.stroke();

    const shade = 0.86 + ((it.idx * 37) % 10) * 0.028;
    if (isOak) {
      const rY = Math.max(2.2, (pBase[1] - pTop[1]) * 0.36);
      ctx.beginPath(); ctx.ellipse(pMid[0]+radPx*0.14, pMid[1]-rY*0.10, radPx*0.96, rY*0.76, 0, 0, Math.PI*2);
      ctx.fillStyle = `rgb(${(34*shade)|0},${(66*shade)|0},${(32*shade)|0})`; ctx.fill();
      ctx.beginPath(); ctx.ellipse(pMid[0]-radPx*0.14, pMid[1]-rY*0.36, radPx*0.86, rY*0.72, 0, 0, Math.PI*2);
      ctx.fillStyle = `rgb(${(52*shade)|0},${(96*shade)|0},${(44*shade)|0})`; ctx.fill();
      ctx.beginPath(); ctx.ellipse(pMid[0]+radPx*0.24, pMid[1]-rY*0.50, radPx*0.56, rY*0.50, 0, 0, Math.PI*2);
      ctx.fillStyle = `rgb(${(66*shade)|0},${(110*shade)|0},${(50*shade)|0})`; ctx.fill();
      ctx.beginPath(); ctx.ellipse(pMid[0]-radPx*0.28, pMid[1]-rY*0.72, radPx*0.52, rY*0.44, 0, 0, Math.PI*2);
      ctx.fillStyle = `rgb(${(94*shade)|0},${(138*shade)|0},${(64*shade)|0})`; ctx.fill();
    } else {
      const lx = pMid[0]-radPx*0.64, rx2 = pMid[0]+radPx*0.64, by = pMid[1]+radPx*0.24;
      ctx.beginPath(); ctx.moveTo(pTop[0],pTop[1]); ctx.lineTo(lx,by); ctx.lineTo(pMid[0],by+radPx*0.08); ctx.closePath();
      ctx.fillStyle = `rgb(${(52*shade)|0},${(96*shade)|0},${(48*shade)|0})`; ctx.fill();
      ctx.beginPath(); ctx.moveTo(pTop[0],pTop[1]); ctx.lineTo(pMid[0],by+radPx*0.08); ctx.lineTo(rx2,by); ctx.closePath();
      ctx.fillStyle = `rgb(${(32*shade)|0},${(64*shade)|0},${(34*shade)|0})`; ctx.fill();
    }
  } else if (it.kind === "house") {
    const [hx, hz, w, d, hFt, rotDeg] = it.h;
    const rad = rotDeg * Math.PI / 180, cr = Math.cos(rad), sr = Math.sin(rad);
    const wH = hFt * (1/3) * 0.54 * (0.8 + 0.2 * exag), rH = hFt * (1/3) * 0.46 * (0.8 + 0.2 * exag);
    const hw = w*0.5, hd = d*0.5;
    const xf = (lx, ly, lz) => [hx + lx*cr - lz*sr, it.y + ly, hz + lx*sr + lz*cr];
    drawPoly3D([xf(-hw*1.08,0.1,-hd*1.08),xf(hw*1.18,0.1,-hd*1.08),xf(hw*1.18,0.1,hd*1.18),xf(-hw*1.08,0.1,hd*1.18)], "rgba(18,26,18,0.28)", null);
    const b0 = xf(-hw,-1.8,-hd), b1 = xf(hw,-1.8,-hd), b2 = xf(hw,-1.8,hd), b3 = xf(-hw,-1.8,hd);
    const t0 = xf(-hw,wH,-hd),   t1 = xf(hw,wH,-hd),   t2 = xf(hw,wH,hd),   t3 = xf(-hw,wH,hd);
    const r0 = xf(-hw*1.10,wH,-hd*1.10), r1 = xf(hw*1.10,wH,-hd*1.10), r2 = xf(hw*1.10,wH,hd*1.10), r3 = xf(-hw*1.10,wH,hd*1.10);
    const rl = Math.max(0, (hw - hd) * 0.72), rg0 = xf(-rl, wH + rH, 0), rg1 = xf(rl, wH + rH, 0);
    const faces = [
      { pts: [b0,b1,t1,t0], col: "#dfd2ba" }, { pts: [b1,b2,t2,t1], col: "#c4b49a" },
      { pts: [b2,b3,t3,t2], col: "#f1e6d2" }, { pts: [b3,b0,t0,t3], col: "#e8dcc6" },
      { pts: [r0,r1,rg1,rg0], col: "#ab5e3b" }, { pts: [r1,r2,rg1], col: "#8a482c" },
      { pts: [r2,r3,rg0,rg1], col: "#c8754e" }, { pts: [r3,r0,rg0], col: "#b86642" },
    ].map(f => {
      const cx = f.pts.reduce((s,p)=>s+p[0],0)/f.pts.length, cy = f.pts.reduce((s,p)=>s+p[1],0)/f.pts.length, cz = f.pts.reduce((s,p)=>s+p[2],0)/f.pts.length;
      return { ...f, fd: (cx-cEye[0])*cFx + (cy-cEye[1])*cFy + (cz-cEye[2])*cFz };
    }).sort((a,b) => b.fd - a.fd);
    for (const f of faces) drawPoly3D(f.pts, f.col, "rgba(50,34,22,0.28)", 0.75);
  } else if (it.kind === "teemrk") {
    const p = proj(it.x, it.y + 0.5, it.z); if (!p) return;
    const r = Math.max(2.5, Math.min(8, cFoc * 0.65 / p[2]));
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI*2);
    ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.strokeStyle = "#bf5700"; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (it.kind === "flag") {
    const p0 = proj(it.x, it.y, it.z), p1 = proj(it.x, it.y + 5.6, it.z);
    const p2 = proj(it.x + 2.8, it.y + 4.7, it.z), p3 = proj(it.x, it.y + 3.8, it.z);
    if (!p0 || !p1) return;
    ctx.beginPath(); ctx.arc(p0[0], p0[1], Math.max(2.2, Math.min(4.2, cFoc*0.26/p0[2])), 0, Math.PI*2);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(1.5, Math.min(3.0, cFoc * 0.16 / p0[2]));
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    if (p2 && p3) {
      ctx.fillStyle = "#cf5b00";
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.fill();
    }
  }
}

function drawCutawayAndPlinth() {
  const botY = -10.5;
  const px0 = XMIN - 3.5, px1 = XMAX + 3.5, pz0 = ZMIN - 3.5, pz1 = ZMAX + 3.5;
  const plinthFaces = [
    { pts: [[px0,botY,pz0],[px1,botY,pz0],[px1,botY-4.8,pz0],[px0,botY-4.8,pz0]], col: "#1d2228", nz: -1 },
    { pts: [[px1,botY,pz1],[px0,botY,pz1],[px0,botY-4.8,pz1],[px1,botY-4.8,pz1]], col: "#262c34", nz: 1 },
    { pts: [[px0,botY,pz1],[px0,botY,pz0],[px0,botY-4.8,pz0],[px0,botY-4.8,pz1]], col: "#2d343d", nx: -1 },
    { pts: [[px1,botY,pz0],[px1,botY,pz1],[px1,botY-4.8,pz1],[px1,botY-4.8,pz0]], col: "#191e24", nx: 1 },
  ];
  for (const f of plinthFaces) {
    if ((f.nz && (f.nz > 0 ? cEye[2] > pz1 : cEye[2] < pz0)) || (f.nx && (f.nx > 0 ? cEye[0] > px1 : cEye[0] < px0))) {
      drawPoly3D(f.pts, f.col, "#c55a00", 1.3);
    }
  }
  function drawSkirtSide(getPt, count, c1, c2, c3) {
    for (let i = 0; i < count - 1; i++) {
      const a = getPt(i), b = getPt(i + 1);
      const t1a = [a[0], a[1]*0.86+botY*0.14, a[2]], t1b = [b[0], b[1]*0.86+botY*0.14, b[2]];
      const t2a = [a[0], a[1]*0.42+botY*0.58, a[2]], t2b = [b[0], b[1]*0.42+botY*0.58, b[2]];
      drawPoly3D([a,b,t1b,t1a], c1, c1, 0.5);
      drawPoly3D([t1a,t1b,t2b,t2a], c2, c2, 0.5);
      drawPoly3D([t2a,t2b,[b[0],botY,b[2]],[a[0],botY,a[2]]], c3, c3, 0.5);
    }
  }
  if (cEye[2] < ZMIN + 45) drawSkirtSide(i => [cellX[i], ftToY(gridFt[i]), ZMIN], GX, "#55683d", "#8d7e66", "#585043");
  if (cEye[2] > ZMAX - 45) drawSkirtSide(i => [cellX[GX-1-i], ftToY(gridFt[(GZ-1)*GX+(GX-1-i)]), ZMAX], GX, "#607645", "#a39278", "#655c4e");
  if (cEye[0] < XMIN + 45) drawSkirtSide(j => [XMIN, ftToY(gridFt[(GZ-1-j)*GX]), cellZ[GZ-1-j]], GZ, "#687f4b", "#b2a186", "#6f6556");
  if (cEye[0] > XMAX - 45) drawSkirtSide(j => [XMAX, ftToY(gridFt[j*GX+(GX-1)]), cellZ[j]], GZ, "#4d5e37", "#7d6f5a", "#4d463b");
}

function drawTexturedTerrainAndObjects(dpr) {
  const rowBins = Array.from({ length: GZ - 1 }, () => []);
  const zToRow = z => Math.max(0, Math.min(GZ - 2, Math.floor(((z - ZMIN) / L_YD) * (GZ - 1))));

  if (showTrees) {
    for (let i = 0; i < D.trees.length; i++) {
      const t = D.trees[i], y = groundY(t[0], t[1]);
      const d = (t[0]-cEye[0])*cFx + (y-cEye[1])*cFy + (t[1]-cEye[2])*cFz;
      if (d > 1.2) rowBins[zToRow(t[1])].push({ kind: "tree", d, t, y, idx: i });
    }
  }
  if (showHouses) {
    for (let i = 0; i < D.houses.length; i++) {
      const h = D.houses[i], y = groundY(h[0], h[1]);
      const d = (h[0]-cEye[0])*cFx + (y-cEye[1])*cFy + (h[1]-cEye[2])*cFz;
      if (d > 1.5) rowBins[zToRow(h[1])].push({ kind: "house", d, h, y });
    }
  }
  const [tx, tz] = D.pts.tee;
  for (const off of [-3.0, 3.0]) {
    const mx = tx + off, y = groundY(mx, tz);
    const d = (mx-cEye[0])*cFx + (y-cEye[1])*cFy + (tz-cEye[2])*cFz;
    if (d > 0.8) rowBins[zToRow(tz)].push({ kind: "teemrk", d, x: mx, y, z: tz });
  }

  const sx = new Float32Array(GX*GZ), sy = new Float32Array(GX*GZ), ok = new Uint8Array(GX*GZ);
  for (let j = 0; j < GZ; j++) {
    const vz = cellZ[j];
    for (let i = 0; i < GX; i++) {
      const idx = j*GX + i, p = proj(cellX[i], ftToY(gridFt[idx]), vz);
      if (p) { sx[idx] = p[0]; sy[idx] = p[1]; ok[idx] = 1; }
    }
  }

  const ci = Math.max(0, Math.min(GX - 2, Math.floor(((cEye[0] - XMIN) / W_YD) * (GX - 1))));
  const cj = Math.max(0, Math.min(GZ - 2, Math.floor(((cEye[2] - ZMIN) / L_YD) * (GZ - 1))));
  const iOrder = [], jOrder = [];
  for (let i = 0; i < ci; i++) iOrder.push(i);
  for (let i = GX - 2; i >= ci; i--) iOrder.push(i);
  for (let j = 0; j < cj; j++) jOrder.push(j);
  for (let j = GZ - 2; j >= cj; j--) jOrder.push(j);

  for (let jj = 0; jj < jOrder.length; jj++) {
    const j = jOrder[jj], v0 = cellV[j], v1 = cellV[j + 1];
    for (let ii = 0; ii < iOrder.length; ii++) {
      const i = iOrder[ii], a = j*GX+i, b = a+1, c = a+GX+1, d = a+GX;
      if (!(ok[a] && ok[b] && ok[c] && ok[d])) continue;
      const u0 = cellU[i], u1 = cellU[i + 1];
      drawTexturedTri(sx[a],sy[a], sx[b],sy[b], sx[c],sy[c], u0,v0, u1,v0, u1,v1, dpr);
      drawTexturedTri(sx[a],sy[a], sx[c],sy[c], sx[d],sy[d], u0,v0, u1,v1, u0,v1, dpr);
    }
    const bin = rowBins[j];
    if (bin.length) {
      bin.sort((a, b) => b.d - a.d);
      for (let k = 0; k < bin.length; k++) drawSingleObject(bin[k]);
    }
  }
}

function isOccluded(x, y, z) {
  const dx = x - cEye[0], dy = y - cEye[1], dz = z - cEye[2];
  if (Math.hypot(dx, dy, dz) < 4.5) return false;
  const steps = cam.pitch < 0.34 ? 12 : 5;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const rx = cEye[0]+dx*t, ry = cEye[1]+dy*t, rz = cEye[2]+dz*t;
    if (rx < XMIN || rx > XMAX || rz < ZMIN || rz > ZMAX) continue;
    if (groundY(rx, rz) > ry + 0.48) return true;
  }
  return false;
}

function strokeVecSegs(segs, col, lw, lift = 0.14) {
  if (!segs.length) return;
  ctx.beginPath();
  for (let i = 0; i < segs.length; i++) {
    const [x0, z0, x1, z1] = segs[i];
    const mx = 0.5*(x0+x1), mz = 0.5*(z0+z1);
    if (isOccluded(mx, groundY(mx, mz, lift), mz)) continue;
    drawSeg3D([x0, groundY(x0, z0, lift), z0], [x1, groundY(x1, z1, lift), z1]);
  }
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
}

function drawGroundVectors(tsSec) {
  const [gcx, gcz] = D.pts.gc;
  const gDist = Math.hypot(cEye[0]-gcx, cEye[1]-groundY(gcx,gcz), cEye[2]-gcz);
  ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";

  if (showGreen) {
    const isClose = gDist < 175;
    strokeVecSegs(VEC.dropMin, "rgba(255,68,56,0.86)", isClose ? 1.15 : 0.85, 0.15);
    strokeVecSegs(VEC.dropMaj, "rgba(255,58,46,0.96)", isClose ? 2.1 : 1.45, 0.16);
    strokeVecSegs(VEC.rise,    "rgba(78,232,140,0.72)", isClose ? 1.1 : 0.8, 0.15);
  }

  if (showGreen && gDist < 185 && cam.pitch > 0.20) {
    const gScr = [];
    for (let i = 0; i < VEC.greenRim.length; i++) {
      const [x, z] = VEC.greenRim[i], p = proj(x, groundY(x, z, 0.16), z);
      if (p) gScr.push(p);
    }
    if (gScr.length >= 12) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(gScr[0][0], gScr[0][1]);
      for (let i = 1; i < gScr.length; i++) ctx.lineTo(gScr[i][0], gScr[i][1]);
      ctx.closePath(); ctx.clip();
      strokeVecSegs(VEC.microMin, "rgba(255,255,255,0.28)", 0.75, 0.17);
      strokeVecSegs(VEC.microMaj, "rgba(255,255,255,0.68)", 1.25, 0.18);
      ctx.restore();
    }
  }

  // Green rim
  {
    const pts = VEC.greenRim;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i+1)%pts.length];
      const mx = 0.5*(a[0]+b[0]), mz = 0.5*(a[1]+b[1]);
      if (isOccluded(mx, groundY(mx, mz, 0.18), mz)) continue;
      drawSeg3D([a[0], groundY(a[0],a[1],0.18), a[1]], [b[0], groundY(b[0],b[1],0.18), b[1]]);
    }
    ctx.strokeStyle = showGreen ? "rgba(240,255,222,0.96)" : "rgba(224,255,198,0.85)";
    ctx.lineWidth = gDist < 140 ? 1.85 : 1.15;
    ctx.stroke();
  }

  // Shot Plan vectors (strictly isolated in Tee 6' and Approach 6'!)
  if (showPlan) {
    const showS1  = activeMode !== "approach";
    const showS1b = activeMode !== "tee" && activeMode !== "approach";
    const showS2  = activeMode !== "tee";
    const sw = cam.pitch < 0.28 ? 1.8 : 1.4;
    if (showS1)  strokeVecSegs(VEC.sight1,  "rgba(255,255,255,0.86)", sw, 0.16);
    if (showS1b) strokeVecSegs(VEC.sight1b, "rgba(140,218,255,0.82)", sw, 0.16);
    if (showS2)  strokeVecSegs(VEC.sight2,  "rgba(255,255,255,0.86)", sw, 0.16);

    for (const ov of VEC.ovals) {
      if (ov.shot === 1 && !showS1) continue;
      if (ov.shot === 1.5 && !showS1b) continue;
      if (ov.shot === 2 && !showS2) continue;
      const pts = ov.pts;
      if (cam.pitch > 0.26) {
        const sp = []; let vis = true;
        for (let i = 0; i < pts.length; i++) {
          const p = proj(pts[i][0], groundY(pts[i][0], pts[i][1], 0.16), pts[i][1]);
          if (!p) { vis = false; break; }
          sp.push(p);
        }
        if (vis && !isOccluded(ov.cx, groundY(ov.cx, ov.cz, 0.2), ov.cz)) {
          ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1]);
          for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1]);
          ctx.closePath(); ctx.fillStyle = ov.fill; ctx.fill();
        }
      }
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i+1)%pts.length];
        const mx = 0.5*(a[0]+b[0]), mz = 0.5*(a[1]+b[1]);
        if (isOccluded(mx, groundY(mx, mz, 0.18), mz)) continue;
        drawSeg3D([a[0], groundY(a[0],a[1],0.18), a[1]], [b[0], groundY(b[0],b[1],0.18), b[1]]);
      }
      ctx.strokeStyle = ov.stroke; ctx.lineWidth = gDist < 140 ? 2.1 : 1.6; ctx.stroke();
    }

    const dots = [];
    if (!PLAN.isPar3 && showS1) dots.push([PLAN.land[0], PLAN.land[1], "#ffffff"]);
    if (PLAN.isPar5 && PLAN.layup && showS1b) dots.push([PLAN.layup[0], PLAN.layup[1], "#38b6ff"]);
    if (showS2 || PLAN.isPar3) dots.push([PLAN.pin[0], PLAN.pin[1], "#ff6e1e"]);
    for (const [px, pz, col] of dots) {
      const py = groundY(px, pz, 0.22);
      if (isOccluded(px, py, pz)) continue;
      const p = proj(px, py, pz); if (!p) continue;
      const rad = Math.max(3.2, Math.min(5.6, cFoc * 0.42 / p[2]));
      ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, Math.PI*2);
      ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = col === "#ffffff" ? "#1a1e22" : "#ffffff";
      ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  // Pulsing Blue Live GPS Dot!
  if (GPS.active && GPS.onHole) {
    const gy = groundY(GPS.x, GPS.z, 0.35);
    const p = proj(GPS.x, gy, GPS.z);
    if (p) {
      const pulse = 7 + 8 * ((tsSec * 0.9) % 1.0);
      const alpha = 1 - ((tsSec * 0.9) % 1.0);
      ctx.beginPath(); ctx.arc(p[0], p[1], pulse, 0, Math.PI*2);
      ctx.fillStyle = `rgba(38,142,255,${(alpha*0.45).toFixed(2)})`; ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], 5.5, 0, Math.PI*2);
      ctx.fillStyle = "#1877f2"; ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.0; ctx.stroke();
    }
  }

  // Tap-to-Measure Carry & Layup Crosshair (Orbit / Plan)
  if ((activeMode === "orbit" || activeMode === "top") && measurePt) {
    const src = (GPS.active && GPS.onHole) ? [GPS.x, GPS.z] : [D.pts.tee[0], D.pts.tee[1]];
    const [mx, mz] = measurePt, [px, pz] = PLAN.pin;
    const my = groundY(mx, mz, 0.35);
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); drawSeg3D([src[0], groundY(src[0],src[1],0.3), src[1]], [mx, my, mz]);
    ctx.strokeStyle = "#38d0ff"; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.beginPath(); drawSeg3D([mx, my, mz], [px, groundY(px,pz,0.3), pz]);
    ctx.strokeStyle = "#ffd66b"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.setLineDash([]);
    const pm = proj(mx, my, mz);
    if (pm) {
      ctx.beginPath(); ctx.arc(pm[0], pm[1], 8.5, 0, Math.PI*2);
      ctx.strokeStyle = "#38d0ff"; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(pm[0], pm[1], 3.2, 0, Math.PI*2);
      ctx.fillStyle = "#ffffff"; ctx.fill();
    }
  }

  // Putt Break Reader Curve + Aim Line (Green View)
  if (activeMode === "green" && puttBall && puttInfo) {
    const [bx, bz] = puttBall, [ax, az] = puttInfo.aimPt;
    const by = groundY(bx, bz, 0.28), ay = groundY(ax, az, 0.28);
    // Dashed initial aim line to break apex/aim point
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); drawSeg3D([bx, by, bz], [ax, ay, az]);
    ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.setLineDash([]);
    // Aim target ring
    const pa = proj(ax, ay, az);
    if (pa) {
      ctx.beginPath(); ctx.arc(pa[0], pa[1], 4.8, 0, Math.PI*2);
      ctx.strokeStyle = "#ffd66b"; ctx.lineWidth = 1.8; ctx.stroke();
    }
    // Glowing breaking putt curve
    ctx.beginPath();
    for (let i = 0; i < puttInfo.curvePts.length - 1; i++) drawSeg3D(puttInfo.curvePts[i], puttInfo.curvePts[i+1]);
    ctx.strokeStyle = "rgba(96,245,156,0.38)"; ctx.lineWidth = 5.5; ctx.stroke();
    ctx.strokeStyle = "#66ff9e"; ctx.lineWidth = 2.4; ctx.stroke();
    // White golf ball at tapped spot
    const pb = proj(bx, by, bz);
    if (pb) {
      ctx.beginPath(); ctx.arc(pb[0], pb[1], 5.2, 0, Math.PI*2);
      ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.strokeStyle = "#141a20"; ctx.lineWidth = 1.6; ctx.stroke();
    }
  }
  ctx.restore();
}

function drawGreenFlow(tsSec) {
  if (!showGreen || cam.pitch < 0.22) return;
  const [gcx, gcz] = D.pts.gc;
  if (Math.hypot(cEye[0]-gcx, cEye[1]-groundY(gcx,gcz), cEye[2]-gcz) > 175) return;
  const gScr = [];
  for (const [x, z] of D.poly.green) {
    const p = proj(x, groundY(x, z, 0.24), z); if (!p) return;
    gScr.push(p);
  }
  ctx.save();
  ctx.beginPath(); ctx.moveTo(gScr[0][0], gScr[0][1]);
  for (let i = 1; i < gScr.length; i++) ctx.lineTo(gScr[i][0], gScr[i][1]);
  ctx.closePath(); ctx.clip();
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  for (let i = 0; i < D.arrows.length; i++) {
    const [ax, az, dx, dz, pct] = D.arrows[i];
    const y0 = groundY(ax, az, 0.28);
    const pA = proj(ax - dx*1.15, y0, az - dz*1.15), pB = proj(ax + dx*1.15, y0, az + dz*1.15);
    if (!pA || !pB) continue;
    const vx = pB[0]-pA[0], vy = pB[1]-pA[1], segLen = Math.hypot(vx, vy);
    if (segLen < 3.0) continue;
    const ang = Math.atan2(vy, vx), mx = 0.5*(pA[0]+pB[0]), my = 0.5*(pA[1]+pB[1]);

    // Toned-down severity-paced speed, frequency, and color (red = steepest!)
    let col, speed, beadCount, beadR;
    if (pct >= 3.5)      { col = "#ff2e2e"; speed = 0.48; beadCount = 4; beadR = 2.15; }
    else if (pct >= 2.5) { col = "#ff8c24"; speed = 0.30; beadCount = 3; beadR = 1.95; }
    else if (pct >= 1.5) { col = "#ffe047"; speed = 0.17; beadCount = 2; beadR = 1.75; }
    else                 { col = "#e8f8ef"; speed = 0.08; beadCount = 1; beadR = 1.55; }

    const chev = Math.max(2.3, Math.min(4.2, segLen * 0.22));
    ctx.strokeStyle = col; ctx.globalAlpha = 0.24; ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.moveTo(pA[0], pA[1]); ctx.lineTo(pB[0], pB[1]); ctx.stroke();
    ctx.globalAlpha = 1.0;

    ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
    ctx.strokeStyle = "rgba(10,16,20,0.42)"; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(-chev*0.6,-chev*0.68); ctx.lineTo(chev*0.42,0); ctx.lineTo(-chev*0.6,chev*0.68); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 1.35;
    ctx.beginPath(); ctx.moveTo(-chev*0.6,-chev*0.68); ctx.lineTo(chev*0.42,0); ctx.lineTo(-chev*0.6,chev*0.68); ctx.stroke();
    ctx.restore();

    for (let b = 0; b < beadCount; b++) {
      const phase = (tsSec * speed + i * 0.29 + b / beadCount) % 1.0;
      const bx = pA[0] + vx*phase, by = pA[1] + vy*phase;
      const tail = Math.max(0, phase - 0.14);
      const fade = Math.sin(phase * Math.PI);
      ctx.strokeStyle = col; ctx.globalAlpha = fade * 0.55; ctx.lineWidth = beadR * 1.1;
      ctx.beginPath(); ctx.moveTo(pA[0]+vx*tail, pA[1]+vy*tail); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx, by, beadR, 0, Math.PI*2);
      ctx.fillStyle = col; ctx.globalAlpha = fade * 0.96; ctx.fill();
      ctx.strokeStyle = "rgba(12,16,20,0.55)"; ctx.lineWidth = 0.7; ctx.stroke();
    }
    ctx.globalAlpha = 1.0;
  }
  ctx.restore();
}

function drawFlagstick() {
  const [fx, fz] = PLAN.pin;
  const fy = groundY(fx, fz);
  if (isOccluded(fx, fy + 2.5, fz)) return;
  drawSingleObject({ kind: "flag", x: fx, y: fy, z: fz });
}

function drawShotArcs(dt) {
  if (!showPlan) return;
  const showS1  = activeMode !== "approach";
  const showS1b = activeMode !== "tee" && activeMode !== "approach";
  const showS2  = activeMode !== "tee";
  function strokeCurve(pts, col, glow, w) {
    if (pts.length < 2) return;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < pts.length - 1; i++) drawSeg3D(pts[i], pts[i+1]);
    ctx.strokeStyle = glow; ctx.lineWidth = w + 3.0; ctx.stroke();
    ctx.strokeStyle = col;  ctx.lineWidth = w;       ctx.stroke();
  }
  if (showS1)  strokeCurve(shot1Pts,  "#ff7422", "rgba(255,116,34,0.34)", 2.6);
  if (showS1b) strokeCurve(shot1bPts, "#38b6ff", "rgba(56,182,255,0.32)", 2.3);
  if (showS2)  strokeCurve(shot2Pts,  "#ffd66b", "rgba(255,214,107,0.34)", 2.2);

  if (tracerOn) {
    tracerT += dt;
    let bp = null;
    const sampleArc = (pts, frac) => pts[Math.min(pts.length-1, Math.max(0, Math.floor(frac*(pts.length-1))))];
    if (activeMode === "tee" || PLAN.isPar3) {
      if (tracerT <= 2.2) bp = sampleArc(shot1Pts, tracerT / 2.2);
      else { tracerOn = false; document.getElementById("btn-trace").classList.remove("active"); }
    } else if (activeMode === "approach") {
      if (tracerT <= 2.0) bp = sampleArc(shot2Pts, tracerT / 2.0);
      else { tracerOn = false; document.getElementById("btn-trace").classList.remove("active"); }
    } else if (PLAN.isPar5 && shot1bPts.length) {
      if (tracerT <= 2.1) bp = sampleArc(shot1Pts, tracerT / 2.1);
      else if (tracerT <= 4.0) bp = sampleArc(shot1bPts, (tracerT - 2.1) / 1.9);
      else if (tracerT <= 5.9) bp = sampleArc(shot2Pts, (tracerT - 4.0) / 1.9);
      else { tracerOn = false; document.getElementById("btn-trace").classList.remove("active"); }
    } else {
      if (tracerT <= 2.2) bp = sampleArc(shot1Pts, tracerT / 2.2);
      else if (tracerT <= 2.6) bp = shot1Pts[shot1Pts.length-1];
      else if (tracerT <= 4.6) bp = sampleArc(shot2Pts, (tracerT - 2.6) / 2.0);
      else { tracerOn = false; document.getElementById("btn-trace").classList.remove("active"); }
    }
    if (bp) {
      const p = proj(bp[0], bp[1], bp[2]);
      if (p) {
        ctx.beginPath(); ctx.arc(p[0], p[1], 8.5, 0, Math.PI*2); ctx.fillStyle = "rgba(255,180,60,0.42)"; ctx.fill();
        ctx.beginPath(); ctx.arc(p[0], p[1], 4.6, 0, Math.PI*2); ctx.fillStyle = "#ffffff"; ctx.fill();
      }
    }
  }
}

// Floating 3D Labels
const lblRoot = document.getElementById("labels");
const labelSpecs = [
  { id: "tee", cls: "tee", grp: "plan", lift: 5.5 },
  { id: "s1",  cls: "s1",  grp: "plan", lift: 8.5 },
  { id: "s1b", cls: "s1b", grp: "plan", lift: 8.5 },
  { id: "s2",  cls: "s2",  grp: "plan", lift: 8.5 },
  { id: "gps", cls: "gps", grp: "gps",  lift: 5.5 },
  { id: "hi",  cls: "hi",  grp: "green", lift: 2.5, near: 120 },
  { id: "lo",  cls: "lo",  grp: "green", lift: 2.4, near: 120 },
];
const labelMap = {};
for (const d of labelSpecs) {
  const el = document.createElement("div");
  el.className = `lbl ${d.cls}`;
  lblRoot.appendChild(el);
  labelMap[d.id] = { ...d, x: 0, z: 0, show: true, el };
}

function updateLabels() {
  if (!D) return;
  const placed = [];
  for (const id of Object.keys(labelMap)) {
    const c = labelMap[id];
    if (!c.show) { c.el.style.opacity = "0"; continue; }
    let modeOk = true;
    if (activeMode === "tee") modeOk = (id === "s1");
    else if (activeMode === "approach") modeOk = (id === "s2");
    else if (id === "gps") modeOk = GPS.active && GPS.onHole;

    const grpOk = (c.grp === "plan" && showPlan) || (c.grp === "green" && showGreen) || (c.grp === "gps" && GPS.active && GPS.onHole);
    const wy = groundY(c.x, c.z, c.lift);
    const dist = Math.hypot(cEye[0]-c.x, cEye[1]-wy, cEye[2]-c.z);
    const vis = showLabels && modeOk && grpOk && (!c.near || activeMode === "green" || dist < c.near) && dist > 12;
    if (!vis) { c.el.style.opacity = "0"; continue; }
    const p = proj(c.x, wy, c.z);
    if (!p) { c.el.style.opacity = "0"; continue; }
    let sx = p[0], sy = p[1];
    const bw = Math.max(66, c.el.offsetWidth || 96), bh = Math.max(22, c.el.offsetHeight || 24);
    sx = Math.max(bw * 0.5 + 8, Math.min(cW - bw * 0.5 - 8, sx));
    for (let it = 0; it < 4; it++) {
      let hit = false;
      for (const pl of placed) {
        if (Math.abs(sx - pl.sx) < (bw + pl.bw)*0.52 && Math.abs(sy - pl.sy) < (bh + pl.bh)*0.58) { sy -= bh + 4; hit = true; }
      }
      if (!hit) break;
    }
    placed.push({ sx, sy, bw, bh });
    c.el.style.left = `${sx}px`; c.el.style.top = `${sy}px`; c.el.style.opacity = "1";
  }
}

function buildProfileSVG() {
  if (!D) return;
  const svg = document.getElementById("prof-svg");
  const totalL = clLen(D.cl);
  const N = 56, pts = [];
  for (let i = 0; i <= N; i++) {
    const d = (i / N) * totalL;
    const [x, z] = sampleCL(D.cl, d);
    pts.push([d, sampleFt(x, z)]);
  }
  const mn = Math.min(...pts.map(p => p[1])) - 2, mx = Math.max(...pts.map(p => p[1])) + 3;
  const W = 220, H = 42;
  const sx = d => (d / Math.max(1, totalL)) * W;
  const sy = f => H - 5 - ((f - mn) / Math.max(1, mx - mn)) * (H - 10);
  const poly = pts.map(p => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
  const xL = sx(PLAN.isPar3 ? totalL : PLAN.teeYds);
  const yL = sy(PLAN.land[2]);
  const xG = sx(totalL);
  svg.innerHTML = `
    <polygon points="0,${H} ${poly} ${W},${H}" fill="rgba(242,108,29,0.32)"/>
    <polyline points="${poly}" fill="none" stroke="#ffd66b" stroke-width="2" stroke-linejoin="round"/>
    ${!PLAN.isPar3 ? `<circle cx="${xL}" cy="${yL}" r="3" fill="#ff6e1e" stroke="#fff" stroke-width="1"/>` : ""}
    <circle cx="${xG}" cy="${sy(D.pts.gc[2])}" r="3" fill="#5ae38c" stroke="#fff" stroke-width="1"/>
    <text x="3" y="10" fill="#ffffffbb" font-size="9" font-weight="700">TEE</text>
    ${!PLAN.isPar3 ? `<text x="${Math.max(24, Math.min(W-52, xL-12))}" y="10" fill="#ff9457" font-size="9" font-weight="700">${PLAN.teeYds}y</text>` : ""}
    <text x="${W-22}" y="10" fill="#6ee7a0" font-size="9" font-weight="700">GRN</text>
  `;
}

// UI Sync
function syncPlanUI() {
  if (!D) return;
  const m = D.meta, tc = PLAN.teeClub, lc = PLAN.layupClub, ac = PLAN.appClub;
  const sign = PLAN.landDiffFt >= 0 ? "+" : "";

  // Top hole bar
  const pos = holePosInRot(m.n);
  const teeLbl = TEE_DEFS[activeTeeSet].label;
  document.getElementById("h-dot").className = `hdot ${m.tag}`;
  document.getElementById("h-title").textContent = `Hole ${m.n}`;
  document.getElementById("h-sub").textContent = `Par ${m.par} · ${activeTeeYds}y · ${teeLbl}`;
  document.getElementById("fab-plan").textContent = `Hole ${m.n} Plan`;
  document.getElementById("btn-cam-app").style.display = PLAN.isPar3 ? "none" : "inline-block";

  // Upper-left Tee Club circle
  document.getElementById("cf-club").textContent = tc.short;
  document.getElementById("cf-yds").textContent = `${tc.yds}y`;

  // Floating 3D labels
  labelMap.tee.x = D.pts.tee[0]; labelMap.tee.z = D.pts.tee[1] + 5;
  labelMap.tee.show = true;
  labelMap.tee.el.innerHTML = `${teeLbl} Tee · ${activeTeeYds}y <span class="s">${Math.round(D.pts.tee[2])} ft</span>`;

  if (PLAN.isPar3) {
    labelMap.s1.x = PLAN.pin[0] + 12; labelMap.s1.z = PLAN.pin[1];
    labelMap.s1.show = true;
    labelMap.s1.el.innerHTML = `${tc.short} · ${PLAN.remYds}y <span class="s">plays ${PLAN.playsYds}</span>`;
    labelMap.s1b.show = false;
    labelMap.s2.show = false;
  } else {
    labelMap.s1.x = PLAN.land[0] + 14; labelMap.s1.z = PLAN.land[1];
    labelMap.s1.show = true;
    labelMap.s1.el.innerHTML = `${tc.name} · ${PLAN.teeYds}y <span class="s">(${sign}${PLAN.landDiffFt} ft)</span>`;

    if (PLAN.isPar5 && PLAN.layup && lc) {
      labelMap.s1b.x = PLAN.layup[0] + 14; labelMap.s1b.z = PLAN.layup[1];
      labelMap.s1b.show = true;
      labelMap.s1b.el.innerHTML = `Layup ${lc.short} · ${PLAN.layupYds}y`;
    } else {
      labelMap.s1b.show = false;
    }

    labelMap.s2.x = PLAN.pin[0] + 13; labelMap.s2.z = PLAN.pin[1] - 2;
    labelMap.s2.show = true;
    labelMap.s2.el.innerHTML = `${ac.short} · ${PLAN.remYds}y <span class="s">plays ${PLAN.playsYds}</span>`;
  }

  labelMap.hi.x = D.pts.hi[0]; labelMap.hi.z = D.pts.hi[1]; labelMap.hi.show = true; labelMap.hi.el.textContent = "HIGH";
  labelMap.lo.x = D.pts.lo[0]; labelMap.lo.z = D.pts.lo[1]; labelMap.lo.show = true; labelMap.lo.el.textContent = "LOW";

  if (GPS.active && GPS.onHole) {
    labelMap.gps.x = GPS.x; labelMap.gps.z = GPS.z; labelMap.gps.show = true;
    labelMap.gps.el.innerHTML = `You · ${PLAN.gpsRaw}y <span class="s">→ ${PLAN.gpsClub.short}</span>`;
  } else {
    labelMap.gps.show = false;
  }

  // Elevation Dock
  document.getElementById("dock-tee").textContent = `${Math.round(D.pts.tee[2])} ft`;
  document.getElementById("dock-k2").textContent = PLAN.isPar3 ? "To Green" : "Landing";
  const dl = document.getElementById("dock-land");
  dl.textContent = `${sign}${PLAN.landDiffFt} ft`;
  dl.className = "v " + (PLAN.landDiffFt >= 0 ? "up" : "dn");
  document.getElementById("dock-k3").textContent = PLAN.isPar3 ? "Plays" : "Leave";
  document.getElementById("dock-leave").textContent = PLAN.isPar3 ? `${PLAN.playsYds}y` : `${PLAN.remYds}y`;
  document.getElementById("dock-grn").textContent = m.tilt.split(",")[1]?.trim() || m.tilt;

  // Plan Sheet (exact PDF data + live club adjustments)
  document.getElementById("plan-kicker").textContent = `Hole ${m.n} · Par ${m.par} · ${activeTeeYds} yds · HCP ${m.hcp}`;
  document.getElementById("plan-headline").textContent = m.headline;
  document.getElementById("plan-tee-txt").textContent = m.teeTxt;
  document.getElementById("plan-layup-wrap").style.display = m.layupTxt ? "block" : "none";
  if (m.layupTxt) document.getElementById("plan-layup-txt").textContent = m.layupTxt;
  document.getElementById("plan-app-wrap").style.display = m.appTxt ? "block" : "none";
  if (m.appTxt) document.getElementById("plan-app-txt").textContent = `${m.appTxt} (${PLAN.remYds}y, plays ${PLAN.playsYds})`;
  document.getElementById("plan-avoid-txt").textContent = m.avoid;
  document.getElementById("plan-bail-txt").textContent = m.bailout;

  const ban = document.getElementById("plan-banner");
  if (m.tag === "scoring") {
    ban.style.display = "block"; ban.style.borderLeft = "3px solid #227a44";
    ban.style.background = "rgba(34,122,68,0.12)"; ban.style.color = "#16542e";
    ban.textContent = "Scoring hole · play for the flag side";
  } else if (m.tag === "danger") {
    ban.style.display = "block"; ban.style.borderLeft = "3px solid #c4372d";
    ban.style.background = "rgba(196,55,45,0.12)"; ban.style.color = "#8c221b";
    ban.textContent = "Danger hole · take your medicine";
  } else {
    ban.style.display = "none";
  }
  document.getElementById("plan-gdim").textContent = `THE GREEN · ${m.gDeep} YDS DEEP · ${m.gWide} WIDE`;
  document.getElementById("plan-gtilt").textContent = m.tilt;
  document.getElementById("plan-gleave").textContent = m.leaveIt;
  document.getElementById("plan-grun").textContent = m.runoffs;
  document.getElementById("plan-gpins").textContent = m.pins;

  // Club Popover preview
  document.getElementById("sel-club-name").textContent = tc.id === m.teeClub ? `${tc.name} (game plan)` : tc.name;
  document.getElementById("sel-club-yds").textContent = `${tc.yds} yds`;
  const rng = document.getElementById("sel-yds-rng");
  rng.min = tc.min; rng.max = tc.max; rng.value = tc.yds;
  document.getElementById("plan-preview").innerHTML = PLAN.isPar3
    ? `Pin <strong style="color:#fff;">${PLAN.remYds}y</strong> (plays ${PLAN.playsYds}) · Suggested: <strong style="color:#ffd66b;">${PLAN.appClub.name}</strong>`
    : `Leaves <strong style="color:#fff;">${PLAN.remYds}y</strong> (plays ${PLAN.playsYds}) → <strong style="color:#ffd66b;">${ac.name}</strong> · Miss ${tc.mL}L–${tc.mR}R`;
  document.querySelectorAll(".clb-pill").forEach(b => {
    const c = bag.find(x => x.id === b.dataset.cid);
    b.classList.toggle("active", b.dataset.cid === tc.id);
    if (c) b.querySelector(".cp-y").textContent = `${c.yds}y`;
  });

  // Wind UI
  const wHole = windForShot(0, -1);
  const arrowRot = (WIND.fromDeg + 180 - D.geo.brg + 360) % 360;
  document.getElementById("w-arrow").style.transform = `rotate(${arrowRot.toFixed(0)}deg)`;
  document.getElementById("w-txt").textContent = WIND.mph < 1 ? "Calm" : `${Math.round(WIND.mph)} ${degToCompass(WIND.fromDeg)}`;
  document.getElementById("w-spd-lbl").textContent = `${Math.round(WIND.mph)} mph` + (WIND.gusts > WIND.mph + 2 ? ` (G${Math.round(WIND.gusts)})` : "");
  document.getElementById("w-spd-rng").value = Math.round(WIND.mph);
  document.getElementById("wind-src").textContent = WIND.status;
  const hTxt = Math.abs(wHole.head) < 1.5 ? "Calm along hole" : (wHole.head > 0 ? `${Math.round(wHole.head)} mph INTO (plays longer)` : `${Math.round(-wHole.head)} mph HELPING (plays shorter)`);
  const cTxt = Math.abs(wHole.cross) < 1.5 ? "" : (wHole.cross > 0 ? ` · ${Math.round(wHole.cross)} mph R→L` : ` · ${Math.round(-wHole.cross)} mph L→R`);
  document.getElementById("wind-effect").innerHTML = `<strong>Hole ${m.n} (${Math.round(D.geo.brg)}°):</strong> ${hTxt}${cTxt}<br><span style="color:#ffd66b;">Approach wind effect: ${PLAN.windAdj >= 0 ? "+" : ""}${PLAN.windAdj}y · Elev: ${PLAN.elevAdj >= 0 ? "+" : ""}${PLAN.elevAdj}y</span>`;

  // Live Collapsible Caddie Call Card + Sun HUD + Tool Pill
  updateCaddieCard();
  updateSunHUD();
  updateToolPill();

  // Round score badge in top bar (follows active 18-hole rotation!)
  const ord = rotOrder();
  const played = ord.filter(k => roundData[k]?.score);
  const badge = document.getElementById("h-tot-badge");
  if (played.length) {
    const tot = played.reduce((s, k) => s + roundData[k].score, 0);
    const parSum = played.reduce((s, k) => s + (MANIFEST[k-1]?.par || 4), 0);
    const diff = tot - parSum;
    badge.style.display = "inline-block";
    badge.textContent = `${tot} (${diff === 0 ? "E" : (diff > 0 ? "+" + diff : diff)})`;
  } else {
    badge.style.display = "none";
  }
}

function updateCaddieCard() {
  const card = document.getElementById("caddie-card");
  if (!D) { card.classList.remove("show"); return; }
  const isGps = GPS.active && GPS.onHole && PLAN.gpsClub;
  const show = isGps || activeMode === "approach" || activeMode === "tee";
  card.classList.toggle("show", show);
  if (!show) return;

  card.classList.toggle("gps-mode", !!isGps);
  card.classList.toggle("collapsed", caddieCollapsed);
  document.getElementById("cad-chev").textContent = caddieCollapsed ? "▾" : "▴";

  const m = D.meta, tc = PLAN.teeClub, ac = PLAN.appClub;
  const isAppShot = activeMode === "approach" || PLAN.isPar3 || !!isGps;

  // Compute shot-specific wind guidance
  const fromPt = isGps ? [GPS.x, GPS.z] : (activeMode === "tee" ? D.pts.tee : (PLAN.isPar5 && PLAN.layup ? PLAN.layup : PLAN.land));
  const toPt = isAppShot ? PLAN.pin : PLAN.land;
  const pl = calcPlaysLike(fromPt, toPt);
  let windTip = "";
  if (Math.abs(pl.head) >= 4) {
    windTip = pl.head > 0
      ? `${Math.round(pl.head)} mph into (+${Math.max(1, pl.windAdj)}y) — take enough club and swing smooth.`
      : `${Math.round(-pl.head)} mph helping (${pl.windAdj}y) — ball releases more; land it short of the pin.`;
  }
  if (Math.abs(pl.cross) >= 5) {
    const dir = pl.cross > 0 ? "R→L (start right)" : "L→R (start left)";
    windTip += (windTip ? " " : "") + `${Math.round(Math.abs(pl.cross))} mph ${dir}.`;
  }

  let badge = "Caddie", main = "", body = "";
  const chips = [];

  if (isAppShot) {
    const club = isGps ? PLAN.gpsClub : (PLAN.isPar3 ? PLAN.appClub : ac);
    const rawY = isGps ? PLAN.gpsRaw : PLAN.remYds;
    const playsY = isGps ? PLAN.gpsPlays : PLAN.playsYds;
    badge = isGps ? "◎ GPS Caddie" : (PLAN.isPar3 ? "Par 3 Call" : "Approach Call");
    main = `${club.name} · ${rawY}y (plays ${playsY}y)`;

    const pinAdvice = pinMode === "back"
      ? (m.avoid.toLowerCase().includes("long")
          ? "Back pin: play a few yards short — never fly it over the back."
          : `Back pin: ${m.pins}.`)
      : pinMode === "front"
        ? "Front pin: carry the front edge and keep it below the hole."
        : `Leave it: ${m.leaveIt}.`;

    const posture = m.tag === "scoring"
      ? "Scoring hole — play for the flag side."
      : m.tag === "danger"
        ? "Danger hole — center of green, take your medicine."
        : "";

    const baseLine = (PLAN.isPar3 ? m.teeTxt : (m.appTxt || m.headline));
    const gpsRow = isGps ? `<div style="color:#8cd0ff;font-weight:700;margin-bottom:4px;">F ${PLAN.gpsFront}y · M ${PLAN.gpsMid}y · B ${PLAN.gpsBack}y ${GPS.demo ? "(Test Spot)" : ""}</div>` : "";
    const biasTip = (typeof club.bias === "number" && Math.abs(club.bias) >= 3.5)
      ? `<span class="cad-chip" style="background:rgba(146,122,255,0.28);color:#d8ccff;">📊 Rapsodo ${club.short}: aim ${Math.round(Math.abs(club.bias))}y ${club.bias > 0 ? "L" : "R"} (${club.mL}L–${club.mR}R)</span>`
      : "";
    body = `${gpsRow}<div><strong>${baseLine}</strong> Green tilts <strong>${m.tilt.toLowerCase()}</strong>. ${pinAdvice} ${posture}</div>`;
    if (biasTip) chips.push(biasTip);
    if (windTip) chips.push(`<span class="cad-chip wind">🌬 ${windTip}</span>`);
    chips.push(`<span class="cad-chip avoid">✕ Avoid: ${m.avoid}</span>`);
    chips.push(`<span class="cad-chip bail">✓ Bailout: ${m.bailout}</span>`);
  } else {
    // Tee 6' on Par 4 / Par 5
    const sign = PLAN.landDiffFt >= 0 ? "+" : "";
    badge = "Tee Call";
    main = `${tc.name} · ${PLAN.teeYds}y (${sign}${PLAN.landDiffFt} ft) → leaves ${PLAN.remYds}y`;
    const missTxt = `Miss window ${tc.mL}L–${tc.mR}R.`;
    const layTxt = PLAN.isPar5 && m.layupTxt ? ` Next: ${m.layupTxt}` : ` Sets up ${ac.name} (${PLAN.remYds}y, plays ${PLAN.playsYds}y).`;
    body = `<div><strong>${m.teeTxt}</strong> ${missTxt}${layTxt}</div>`;
    if (typeof tc.bias === "number" && Math.abs(tc.bias) >= 4) {
      chips.push(`<span class="cad-chip" style="background:rgba(146,122,255,0.28);color:#d8ccff;">📊 Rapsodo ${tc.short}: aim ${Math.round(Math.abs(tc.bias))}y ${tc.bias > 0 ? "L" : "R"} (${tc.nClean} clean)</span>`);
    }
    if (windTip) chips.push(`<span class="cad-chip wind">🌬 ${windTip}</span>`);
    chips.push(`<span class="cad-chip avoid">✕ ${m.avoid}</span>`);
    if (m.tag === "scoring") chips.push(`<span class="cad-chip bail">✓ Scoring hole</span>`);
    else if (m.tag === "danger") chips.push(`<span class="cad-chip avoid">! Danger hole</span>`);
  }

  document.getElementById("cad-badge").textContent = badge;
  document.getElementById("cad-main").textContent = main;
  document.getElementById("caddie-body").innerHTML = `${body}<div class="cad-meta">${chips.join("")}</div>`;
}

function updateSunHUD() {
  const el = document.getElementById("sun-hud");
  el.classList.toggle("show", sunOpen);
  if (!sunOpen || !D) return;
  const m = D.meta, pos = holePosInRot(m.n), teeLbl = TEE_DEFS[activeTeeSet].label;
  document.getElementById("sun-hole").textContent = `Hole ${m.n}`;
  document.getElementById("sun-sub").textContent = `Par ${m.par} · ${teeLbl} · ${activeTeeYds}y`;

  const isGps = GPS.active && GPS.onHole && PLAN.gpsClub;
  const src = isGps ? [GPS.x, GPS.z] : (PLAN.isPar3 ? [D.pts.tee[0], D.pts.tee[1]] : (PLAN.isPar5 && PLAN.layup ? PLAN.layup : PLAN.land));
  const pl = calcPlaysLike(src, PLAN.pin);
  const club = isGps ? PLAN.gpsClub : PLAN.appClub;
  const fY = Math.round(Math.hypot(D.pts.pins.front[0]-src[0], D.pts.pins.front[1]-src[1]));
  const mY = Math.round(Math.hypot(D.pts.pins.mid[0]-src[0],   D.pts.pins.mid[1]-src[1]));
  const bY = Math.round(Math.hypot(D.pts.pins.back[0]-src[0],  D.pts.pins.back[1]-src[1]));

  document.getElementById("sun-src-lbl").textContent =
    (isGps ? "◎ GPS SPOT → " : (PLAN.isPar3 ? "TEE → " : "APPROACH → ")) + `${pinMode.toUpperCase()} PIN`;
  document.getElementById("sun-raw").textContent = pl.raw;
  document.getElementById("sun-plays").textContent = `PLAYS ${pl.plays} · ${club.name.toUpperCase()}`;
  document.getElementById("sun-f").textContent = fY;
  document.getElementById("sun-m").textContent = mY;
  document.getElementById("sun-b").textContent = bY;
  document.querySelectorAll("[data-sunpin]").forEach(b => b.classList.toggle("active", b.dataset.sunpin === pinMode));

  const wTxt = WIND.mph < 1 ? "Calm" : `${Math.round(WIND.mph)} mph ${degToCompass(WIND.fromDeg)} (${pl.windAdj >= 0 ? "+" : ""}${pl.windAdj}y)`;
  const eTxt = `${pl.elevAdj >= 0 ? "+" : ""}${pl.elevAdj}y elev`;
  document.getElementById("sun-info").innerHTML =
    `<div style="color:#8cd0ff;">🌬 ${wTxt} · ${eTxt}</div>` +
    `<div style="color:#ff9c94;margin-top:4px;">✕ Avoid: ${m.avoid}</div>` +
    `<div style="color:#7df2a8;margin-top:2px;">✓ Bailout: ${m.bailout}</div>`;
}

function applyPlanChange(snapCam = false) {
  recomputePlan();
  if (puttBall) computePuttRead();
  rebuildPlanVectors();
  rebuildShotArcs();
  buildProfileSVG();
  syncPlanUI();
  if (activeMode === "approach" || activeMode === "tee") setPreset(activeMode, snapCam);
}

// Live Wind Fetch (Open-Meteo UT Golf Club exact coordinates)
async function fetchLiveWind() {
  WIND.status = "Fetching UTGC wind…";
  syncPlanUI();
  try {
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=30.3585&longitude=-97.8920&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=mph");
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    if (j.current && typeof j.current.wind_speed_10m === "number") {
      WIND.mph = j.current.wind_speed_10m;
      WIND.gusts = j.current.wind_gusts_10m || WIND.mph;
      WIND.fromDeg = j.current.wind_direction_10m || 180;
      WIND.live = true;
      WIND.status = `Live UTGC · ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
      updateWindDirButtons();
      applyPlanChange(false);
      return;
    }
    throw new Error("No wind field");
  } catch {
    WIND.live = false;
    WIND.status = "Offline / manual dial";
    syncPlanUI();
  }
}

function updateWindDirButtons() {
  const nearest = Math.round(((WIND.fromDeg % 360 + 360) % 360) / 45) * 45 % 360;
  document.querySelectorAll(".dbtn").forEach(b => b.classList.toggle("active", Number(b.dataset.deg) === nearest));
}

// Live GPS Tracking & Auto-Hole Detection
function llToHoleXZ(lat, lon, geo) {
  const e = (lon - geo.lon0) * geo.ydLon;
  const n = (lat - geo.lat0) * geo.ydLat;
  const rad = geo.brg * Math.PI / 180, cb = Math.cos(rad), sb = Math.sin(rad);
  return [e * cb - n * sb, -(e * sb + n * cb)];
}

function onGpsPosition(lat, lon, accM = 5) {
  GPS.lat = lat; GPS.lon = lon; GPS.accM = accM;
  // Find nearest hole if on UTGC property
  if (MANIFEST.length && !GPS.demo) {
    let bestH = activeHoleNum, bestD = 1e9;
    for (const mh of MANIFEST) {
      const mLat = 0.5 * (mh.teeLL[0] + mh.greenLL[0]), mLon = 0.5 * (mh.teeLL[1] + mh.greenLL[1]);
      const d = Math.hypot((lat - mLat) * 121229, (lon - mLon) * 104900);
      if (d < bestD) { bestD = d; bestH = mh.n; }
    }
    if (bestD < 320 && bestH !== activeHoleNum) {
      loadHole(bestH);
      return;
    }
  }
  if (!D) return;
  const [x, z] = llToHoleXZ(lat, lon, D.geo);
  GPS.x = x; GPS.z = z;
  GPS.onHole = (x >= XMIN - 20 && x <= XMAX + 20 && z >= ZMIN - 20 && z <= ZMAX + 20);
  document.getElementById("gps-status").textContent = GPS.onHole
    ? (GPS.demo ? "Test GPS spot active on fairway." : `Locked (±${Math.round(accM * 1.09)} yds) on Hole ${activeHoleNum}.`)
    : "GPS active — currently away from UT Golf Club.";
  applyPlanChange(false);
}

function toggleLiveGPS() {
  if (GPS.active && !GPS.demo) {
    if (GPS.watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(GPS.watchId);
    GPS.active = false; GPS.watchId = null; GPS.onHole = false;
    document.getElementById("btn-gps").classList.remove("on-gps");
    document.getElementById("gps-txt").textContent = "GPS";
    document.getElementById("btn-gps-toggle").textContent = "◎ Start Live GPS";
    document.getElementById("gps-status").textContent = "GPS stopped.";
    applyPlanChange(false);
    return;
  }
  if (!navigator.geolocation) {
    document.getElementById("gps-status").textContent = "Geolocation unavailable — try Test Spot.";
    return;
  }
  GPS.demo = false; GPS.active = true;
  document.getElementById("btn-gps").classList.add("on-gps");
  document.getElementById("gps-txt").textContent = "GPS On";
  document.getElementById("btn-gps-toggle").textContent = "■ Stop Live GPS";
  document.getElementById("gps-status").textContent = "Acquiring satellite lock…";
  GPS.watchId = navigator.geolocation.watchPosition(
    pos => onGpsPosition(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
    err => { document.getElementById("gps-status").textContent = `GPS error: ${err.message}`; },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 12000 }
  );
}

function toggleDemoGPS() {
  if (GPS.active && GPS.demo) {
    GPS.active = false; GPS.demo = false; GPS.onHole = false;
    document.getElementById("btn-gps").classList.remove("on-gps");
    document.getElementById("gps-txt").textContent = "GPS";
    document.getElementById("gps-status").textContent = "Test spot cleared.";
    applyPlanChange(false);
    return;
  }
  if (!D) return;
  if (GPS.watchId !== null && navigator.geolocation) { navigator.geolocation.clearWatch(GPS.watchId); GPS.watchId = null; }
  GPS.active = true; GPS.demo = true;
  const spot = PLAN.isPar3 ? [D.pts.tee[0], D.pts.tee[1]] : (PLAN.isPar5 && PLAN.layup ? [PLAN.layup[0] + 6, PLAN.layup[1] + 10] : [PLAN.land[0] + 8, PLAN.land[1] + 6]);
  GPS.x = spot[0]; GPS.z = spot[1]; GPS.onHole = true;
  document.getElementById("btn-gps").classList.add("on-gps");
  document.getElementById("gps-txt").textContent = "GPS Test";
  document.getElementById("gps-status").textContent = "Test GPS spot placed on fairway — tap Approach 6'!";
  applyPlanChange(false);
}

// GHIN-Style Score & Stats Entry
const MISS_OPTS = [
  { v: "hit",   lbl: "Hit",   cls: "hit"  },
  { v: "left",  lbl: "Left",  cls: "miss" },
  { v: "right", lbl: "Right", cls: "miss" },
  { v: "short", lbl: "Short", cls: "miss" },
  { v: "long",  lbl: "Long",  cls: "miss" },
];

function getHoleEntry(n) {
  if (!roundData[n]) {
    const mh = MANIFEST[n - 1] || { par: 4, teeClub: "DR", appClub: "PW" };
    roundData[n] = {
      score: null, putts: null,
      teeClub: holeTeeChoice[n] || mh.teeClub || "DR", fir: null,
      appClub: (n === activeHoleNum && PLAN.appClub) ? PLAN.appClub.id : (mh.appClub || "PW"), gir: null,
    };
  }
  return roundData[n];
}

function renderScoreEntry() {
  if (!D) return;
  const n = activeHoleNum, par = D.meta.par;
  const ent = getHoleEntry(n);
  document.getElementById("sc-title").textContent = `Hole ${n} · Par ${par} · Score & Stats`;
  document.getElementById("sc-par").textContent = par;
  const vs = ent.score ? (ent.score - par === 0 ? "Par" : (ent.score - par > 0 ? `+${ent.score - par}` : `${ent.score - par}`)) : "";
  document.getElementById("sc-vs-par").textContent = vs;

  // Score pills
  const sp = document.getElementById("sc-score-pills"); sp.innerHTML = "";
  const scores = [];
  for (let s = Math.max(1, par - 2); s <= par + 4; s++) scores.push(s);
  for (const s of scores) {
    const b = document.createElement("button");
    b.className = "gpill" + (ent.score === s ? " active" : "");
    b.textContent = s === par + 4 ? `${s}+` : String(s);
    b.addEventListener("click", () => { ent.score = s; saveRound(); renderScoreEntry(); syncPlanUI(); renderHoleGrid(); });
    sp.appendChild(b);
  }

  // Putts pills
  const pp = document.getElementById("sc-putts-pills"); pp.innerHTML = "";
  for (let p = 0; p <= 4; p++) {
    const b = document.createElement("button");
    b.className = "gpill" + (ent.putts === p ? " active" : "");
    b.textContent = p === 4 ? "4+" : String(p);
    b.addEventListener("click", () => { ent.putts = p; saveRound(); renderScoreEntry(); });
    pp.appendChild(b);
  }

  // Club selects
  const fillClubSel = (selEl, curVal, onChg) => {
    selEl.innerHTML = bag.map(c => `<option value="${c.id}" ${c.id === curVal ? "selected" : ""}>${c.name}</option>`).join("");
    selEl.onchange = () => { onChg(selEl.value); saveRound(); };
  };
  document.getElementById("sc-tee-lbl").textContent = par === 3 ? "Tee Shot (GIR)" : "Tee Shot (FIR)";
  fillClubSel(document.getElementById("sc-tee-club"), ent.teeClub, v => { ent.teeClub = v; });

  const fp = document.getElementById("sc-fir-pills"); fp.innerHTML = "";
  for (const o of MISS_OPTS) {
    const cur = par === 3 ? ent.gir : ent.fir;
    const b = document.createElement("button");
    b.className = `gpill ${o.cls}` + (cur === o.v ? " active" : "");
    b.textContent = o.lbl;
    b.addEventListener("click", () => {
      if (par === 3) ent.gir = o.v; else ent.fir = o.v;
      saveRound(); renderScoreEntry();
    });
    fp.appendChild(b);
  }

  // Approach section (hidden on Par 3 where tee shot IS GIR)
  const appSec = document.getElementById("sc-app-sec");
  appSec.style.display = par === 3 ? "none" : "block";
  if (par !== 3) {
    fillClubSel(document.getElementById("sc-app-club"), ent.appClub, v => { ent.appClub = v; });
    const gp = document.getElementById("sc-gir-pills"); gp.innerHTML = "";
    for (const o of MISS_OPTS) {
      const b = document.createElement("button");
      b.className = `gpill ${o.cls}` + (ent.gir === o.v ? " active" : "");
      b.textContent = o.lbl;
      b.addEventListener("click", () => { ent.gir = o.v; saveRound(); renderScoreEntry(); });
      gp.appendChild(b);
    }
  }
}

function renderRoundCard() {
  let totS = 0, totP = 0, totPutts = 0, firH = 0, firT = 0, girH = 0, girT = 0, holesDone = 0;
  const missByClub = {};
  const addMiss = (clubId, res) => {
    if (!clubId || !res) return;
    if (!missByClub[clubId]) missByClub[clubId] = { hit:0, left:0, right:0, short:0, long:0, tot:0 };
    missByClub[clubId][res]++; missByClub[clubId].tot++;
  };

  let rowsHtml = "<tr><th>Hole</th><th>Par</th><th>Scr</th><th>Put</th><th>Tee</th><th>App</th></tr>";
  const ord = rotOrder();
  for (let idx = 0; idx < ord.length; idx++) {
    const mh = MANIFEST[ord[idx] - 1];
    if (!mh) continue;
    const e = roundData[mh.n];
    const has = e && e.score;
    if (has) {
      holesDone++; totS += e.score; totP += mh.par;
      if (e.putts !== null && e.putts !== undefined) totPutts += e.putts;
    }
    if (e && mh.par > 3 && e.fir) { firT++; if (e.fir === "hit") firH++; addMiss(e.teeClub, e.fir); }
    if (e && e.gir) { girT++; if (e.gir === "hit") girH++; addMiss(mh.par === 3 ? e.teeClub : e.appClub, e.gir); }
    const fmt = v => !v ? "–" : (v === "hit" ? "✓" : v[0].toUpperCase());
    const cName = id => (bag.find(x => x.id === id)?.short || id || "");
    const teeStr = e && (mh.par === 3 ? e.gir : e.fir) ? `${cName(e.teeClub)} ${fmt(mh.par === 3 ? e.gir : e.fir)}` : "–";
    const appStr = mh.par === 3 ? "–" : (e && e.gir ? `${cName(e.appClub)} ${fmt(e.gir)}` : "–");
    rowsHtml += `<tr style="cursor:pointer;" data-jump="${mh.n}"><td><strong>${mh.n}</strong></td><td>${mh.par}</td><td style="color:${has ? (e.score <= mh.par ? "#6ee7a0" : "#ffd66b") : "#777"};font-weight:700;">${has ? e.score : "–"}</td><td>${e?.putts ?? "–"}</td><td>${teeStr}</td><td>${appStr}</td></tr>`;
  }
  document.getElementById("sc-tbl").innerHTML = rowsHtml;
  document.querySelectorAll("#sc-tbl tr[data-jump]").forEach(tr => tr.addEventListener("click", () => {
    loadHole(Number(tr.dataset.jump));
    document.querySelector('[data-sctab="entry"]').click();
  }));

  const diff = totS - totP;
  const pace = holesDone ? Math.round((totS / holesDone) * 18) : "–";
  document.getElementById("sc-summary-bar").innerHTML = `
    <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">SCORE (${holesDone}/18)</div><strong style="font-size:13px;color:#ffd66b;">${holesDone ? `${totS} (${diff>=0?"+"+diff:diff})` : "–"}</strong></div>
    <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">FIR</div><strong style="font-size:13px;color:#6ee7a0;">${firT ? `${firH}/${firT}` : "–"}</strong></div>
    <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">GIR</div><strong style="font-size:13px;color:#6ee7a0;">${girT ? `${girH}/${girT}` : "–"}</strong></div>
    <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">PUTTS · PACE</div><strong style="font-size:12px;">${totPutts} · ${pace}</strong></div>
  `;

  const keys = Object.keys(missByClub).sort((a,b) => missByClub[b].tot - missByClub[a].tot).slice(0, 6);
  document.getElementById("sc-club-stats").innerHTML = keys.length
    ? `<strong>Club Misses (Target 83):</strong><br>` + keys.map(k => {
        const s = missByClub[k], cn = bag.find(x=>x.id===k)?.short || k;
        return `${cn}: ${s.hit}/${s.tot} hit (L:${s.left} R:${s.right} Sh:${s.short} Lg:${s.long})`;
      }).join(" · ")
    : "Log holes to see club-by-club Left/Right/Short/Long tendencies.";
}

function renderRoundHistory() {
  const sumEl = document.getElementById("hist-summary");
  const trEl  = document.getElementById("hist-club-trends");
  const lstEl = document.getElementById("hist-list");

  // Aggregate across saved rounds + current round for club miss trends
  const allRounds = [...roundHistory];
  const curKeys = Object.keys(roundData).filter(k => roundData[k]?.score);
  const clubAgg = {};
  const addC = (id, res) => {
    if (!id || !res) return;
    if (!clubAgg[id]) clubAgg[id] = { hit:0, left:0, right:0, short:0, long:0, tot:0 };
    clubAgg[id][res]++; clubAgg[id].tot++;
  };
  const scanData = rd => {
    for (const k of Object.keys(rd || {})) {
      const e = rd[k], mh = MANIFEST[Number(k)-1]; if (!e || !mh) continue;
      if (mh.par > 3 && e.fir) addC(e.teeClub, e.fir);
      if (e.gir) addC(mh.par === 3 ? e.teeClub : e.appClub, e.gir);
    }
  };
  for (const r of allRounds) scanData(r.data);
  scanData(roundData);

  if (allRounds.length) {
    const full18 = allRounds.filter(r => r.holes >= 18);
    const avgS = full18.length ? (full18.reduce((s, r) => s + r.score, 0) / full18.length).toFixed(1) : (allRounds.reduce((s, r) => s + r.score, 0) / allRounds.length).toFixed(1);
    const best = Math.min(...(full18.length ? full18 : allRounds).map(r => r.score));
    const firP = Math.round(100 * allRounds.reduce((s,r)=>s+r.firH,0) / Math.max(1, allRounds.reduce((s,r)=>s+r.firT,0)));
    const girP = Math.round(100 * allRounds.reduce((s,r)=>s+r.girH,0) / Math.max(1, allRounds.reduce((s,r)=>s+r.girT,0)));
    sumEl.innerHTML = `
      <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">ROUNDS</div><strong style="font-size:13px;">${allRounds.length}</strong></div>
      <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">AVG / BEST</div><strong style="font-size:12px;color:#ffd66b;">${avgS} / ${best}</strong></div>
      <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">FIR %</div><strong style="font-size:13px;color:#6ee7a0;">${firP}%</strong></div>
      <div class="g-sec" style="margin:0;padding:5px;"><div style="font-size:9px;color:#aaa;">GIR %</div><strong style="font-size:13px;color:#6ee7a0;">${girP}%</strong></div>
    `;
  } else {
    sumEl.innerHTML = `<div style="grid-column:1/-1;font-size:11px;color:#aaa;padding:4px;">Save completed rounds on the Round Card tab to build your trend history.</div>`;
  }

  const cids = Object.keys(clubAgg).sort((a,b) => clubAgg[b].tot - clubAgg[a].tot).slice(0, 7);
  trEl.innerHTML = cids.length
    ? `<strong style="color:#ffd66b;">All-Time Club Trends (${allRounds.length + (curKeys.length ? 1 : 0)} rds):</strong><br>` + cids.map(id => {
        const s = clubAgg[id], pct = Math.round((s.hit / s.tot) * 100);
        const cn = bag.find(x => x.id === id)?.short || id;
        return `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:3px;"><span><strong>${cn}</strong> (${s.tot})</span><span style="color:#6ee7a0;font-weight:700;">${pct}% hit</span><span style="opacity:.78;">L:${s.left} R:${s.right} Sh:${s.short} Lg:${s.long}</span></div>`;
      }).join("")
    : "Log tee & approach shots to chart your real Left / Right / Short / Long pattern by club.";

  lstEl.innerHTML = allRounds.length
    ? allRounds.map((r, i) => `
      <div class="g-sec" style="margin:0;padding:6px 8px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:11.5px;font-weight:800;">${r.date} · ${r.rot} (${r.tee})</div>
          <div style="font-size:10.5px;color:rgba(255,255,255,0.72);">${r.holes}h · FIR ${r.firH}/${r.firT} · GIR ${r.girH}/${r.girT} · ${r.putts} putts</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <strong style="font-size:14px;color:${r.score<=83?"#6ee7a0":"#ffd66b"};">${r.score}</strong>
          <button class="sbtn" data-delhist="${i}" style="padding:2px 6px;font-size:11px;">×</button>
        </div>
      </div>`).join("")
    : "";
  lstEl.querySelectorAll("[data-delhist]").forEach(b => b.addEventListener("click", () => {
    roundHistory.splice(Number(b.dataset.delhist), 1); saveHistory(); renderRoundHistory();
  }));
}

// 18-Hole Grid Sheet
function renderHoleGrid() {
  const g = document.getElementById("hgrid"); g.innerHTML = "";
  document.querySelectorAll("#tee-seg button").forEach(b => b.classList.toggle("active", b.dataset.tee === activeTeeSet));
  for (const mh of MANIFEST) {
    const e = roundData[mh.n];
    const b = document.createElement("button");
    b.className = `hcard ${mh.tag}` + (mh.n === activeHoleNum ? " active" : "");
    const scStr = e?.score ? `<span style="color:${e.score<=mh.par?"#6ee7a0":"#ffd66b"};">${e.score}</span>` : `<span style="opacity:.6;">P${mh.par}</span>`;
    b.innerHTML = `<div class="hc-top"><span>#${mh.n}</span>${scStr}</div><div class="hc-sub">${mh.yds}y · ${mh.teeClub}</div>`;
    b.addEventListener("click", () => { closeAllSheets(); loadHole(mh.n); });
    g.appendChild(b);
  }
}

// Club Picker & Full Bag Editor
function renderClubPicker() {
  const grid = document.getElementById("club-grid"); grid.innerHTML = "";
  const curId = holeTeeChoice[activeHoleNum] || D?.meta.teeClub || "3H";
  const opts = PLAN.isPar3 ? bag.slice(0, 12) : bag.filter(x => x.teeOpt);
  for (const c of opts) {
    const btn = document.createElement("button");
    btn.className = "clb-pill" + (c.id === curId ? " active" : "");
    btn.dataset.cid = c.id;
    btn.innerHTML = `<span class="cp-n">${c.short}</span><span class="cp-y">${c.yds}y</span>`;
    btn.addEventListener("click", () => {
      holeTeeChoice[activeHoleNum] = c.id;
      applyPlanChange(false);
    });
    grid.appendChild(btn);
  }
  const ed = document.getElementById("bag-editor"); ed.innerHTML = "";
  for (const c of bag) {
    const row = document.createElement("div"); row.className = "bag-row";
    row.innerHTML = `<span>${c.name}</span><input type="range" min="${c.min}" max="${c.max}" step="1" value="${c.yds}" /><strong style="text-align:right;color:#ffd66b;">${c.yds}y</strong>`;
    const inp = row.querySelector("input"), val = row.querySelector("strong");
    inp.addEventListener("input", () => { c.yds = parseInt(inp.value, 10); val.textContent = `${c.yds}y`; saveBag(); applyPlanChange(false); });
    ed.appendChild(row);
  }
}

// Load any hole 1..27 cleanly
async function loadHole(n) {
  n = Math.max(1, Math.min(18, n));
  activeHoleNum = n;
  pinMode = "mid"; customPin = null;
  document.querySelectorAll(".pbtn").forEach(b => b.classList.toggle("active", b.dataset.pin === "mid"));
  if (GPS.demo) { GPS.active = false; GPS.demo = false; GPS.onHole = false; document.getElementById("btn-gps").classList.remove("on-gps"); document.getElementById("gps-txt").textContent = "GPS"; }

  let data = holeCache.get(n);
  if (!data) {
    const resp = await fetch(`holes/h${String(n).padStart(2, "0")}.json`);
    data = await resp.json();
    holeCache.set(n, data);
  }
  D = data;
  baseTeePt = [...D.pts.tee];
  baseCL = D.cl.map(p => [...p]);
  measurePt = null; puttBall = null; puttInfo = null;
  [XMIN, XMAX, ZMIN, ZMAX, NX, NZ, MINFT, MAXFT, GMFT] = D.b;
  W_YD = XMAX - XMIN; L_YD = ZMAX - ZMIN;

  const demRaw = b64Bytes(D.dem);
  elevFt = new Float32Array(NX * NZ);
  for (let i = 0; i < elevFt.length; i++) elevFt[i] = MINFT + (demRaw[i] / 255) * (MAXFT - MINFT);

  let gB64;
  [GCX0, GCZ0, GR, GN, gB64] = D.gdem;
  const gRaw = b64Bytes(gB64);
  gElevFt = new Float32Array(GN * GN);
  for (let i = 0; i < gElevFt.length; i++) gElevFt[i] = GMFT - 16 + (gRaw[i] / 255) * 28;

  applyTeeBoxToHole();

  for (let i = 0; i < GX; i++) { cellX[i] = XMIN + (i/(GX-1))*W_YD; cellU[i] = (i/(GX-1))*TW; }
  for (let j = 0; j < GZ; j++) { cellZ[j] = ZMIN + (j/(GZ-1))*L_YD; cellV[j] = (j/(GZ-1))*TH; }
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) gridFt[j*GX + i] = sampleFt(cellX[i], cellZ[j]);

  if (GPS.active && !GPS.demo && GPS.lat !== null) {
    const [gx, gz] = llToHoleXZ(GPS.lat, GPS.lon, D.geo);
    GPS.x = gx; GPS.z = gz;
    GPS.onHole = (gx >= XMIN - 20 && gx <= XMAX + 20 && gz >= ZMIN - 20 && gz <= ZMAX + 20);
  }

  recomputePlan();
  buildShadingCaches();
  buildVectorOverlays();
  rebuildSurfaceTexture();
  rebuildShotArcs();
  buildProfileSVG();
  renderClubPicker();
  syncPlanUI();
  renderScoreEntry();
  renderHoleGrid();
  setPreset("orbit", true);
}

// Sheet Management
const ALL_SHEETS = ["holes-sheet", "club-sheet", "wind-sheet", "plan-sheet", "score-sheet", "layers-sheet"];
function closeAllSheets(exceptId = null) {
  for (const id of ALL_SHEETS) if (id !== exceptId) document.getElementById(id).classList.add("hidden");
  document.getElementById("club-fab").classList.toggle("open", exceptId === "club-sheet" && !document.getElementById("club-sheet").classList.contains("hidden"));
}
function toggleSheet(id) {
  const el = document.getElementById(id);
  const opening = el.classList.contains("hidden");
  closeAllSheets(opening ? id : null);
  el.classList.toggle("hidden", !opening);
  document.getElementById("club-fab").classList.toggle("open", id === "club-sheet" && opening);
  if (id === "score-sheet" && opening) { renderScoreEntry(); renderRoundCard(); }
  if (id === "holes-sheet" && opening) renderHoleGrid();
}

// Pointer / Touch Orbit + Tap-to-Move Pin on Green!
const pointers = new Map();
let lastPinch = 0, lastMid = null, dragButton = 0, downPos = null, movedPx = 0;

cv.addEventListener("pointerdown", e => {
  cv.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragButton = e.button;
  autoSpin = false;
  if (pointers.size === 1) { downPos = [e.clientX, e.clientY]; movedPx = 0; }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    lastPinch = Math.hypot(a.x - b.x, a.y - b.y);
    lastMid = [(a.x + b.x)/2, (a.y + b.y)/2];
  }
});

cv.addEventListener("pointermove", e => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  movedPx += Math.hypot(dx, dy);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    if (dragButton === 2 || e.shiftKey) {
      const ps = cam.tDist * 0.0014, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      cam.ttx -= (dx * cy + dy * sy) * ps; cam.ttz -= (-dx * sy + dy * cy) * ps;
    } else {
      cam.tYaw -= dx * 0.0068;
      cam.tPitch = Math.max(-0.18, Math.min(1.52, cam.tPitch + dy * 0.0058));
    }
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mid = [(a.x + b.x)/2, (a.y + b.y)/2];
    if (lastPinch > 0) cam.tDist = Math.max(14, Math.min(760, cam.tDist * (lastPinch / Math.max(10, d))));
    if (lastMid) {
      const mdx = mid[0] - lastMid[0], mdy = mid[1] - lastMid[1];
      const ps = cam.tDist * 0.0014, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      cam.ttx -= (mdx * cy + mdy * sy) * ps; cam.ttz -= (-mdx * sy + mdy * cy) * ps;
    }
    lastPinch = d; lastMid = mid;
  }
});

function endPtr(e) {
  const wasTap = pointers.size === 1 && movedPx < 8 && downPos;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) { lastPinch = 0; lastMid = null; }
  if (wasTap && D) {
    const rect = cv.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (activeMode === "green") {
      const hit = screenToGreenXZ(sx, sy);
      if (hit && pointInPoly(hit[0], hit[1], D.poly.green)) {
        if (puttMode) {
          puttBall = [Number(hit[0].toFixed(1)), Number(hit[1].toFixed(1))];
          computePuttRead();
          updateToolPill();
        } else {
          pinMode = "custom";
          customPin = [Number(hit[0].toFixed(1)), Number(hit[1].toFixed(1))];
          document.querySelectorAll(".pbtn[data-pin]").forEach(b => b.classList.remove("active"));
          applyPlanChange(false);
        }
      }
    } else if (activeMode === "orbit" || activeMode === "top") {
      const hit = screenToTerrainXZ(sx, sy);
      if (hit) {
        measurePt = hit;
        updateToolPill();
      }
    }
  }
}
cv.addEventListener("pointerup", endPtr);
cv.addEventListener("pointercancel", endPtr);
cv.addEventListener("contextmenu", e => e.preventDefault());
cv.addEventListener("wheel", e => {
  e.preventDefault();
  cam.tDist = Math.max(14, Math.min(760, cam.tDist * (1 + Math.sign(e.deltaY) * 0.11)));
}, { passive: false });

// Main Render Loop
let lastTs = performance.now();
function render(ts) {
  requestAnimationFrame(render);
  if (!D) return;
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = appEl.clientWidth || window.innerWidth || 390;
  const h = appEl.clientHeight || window.innerHeight || 844;
  const rw = Math.floor(w * dpr), rh = Math.floor(h * dpr);
  if (cv.width !== rw || cv.height !== rh) { cv.width = rw; cv.height = rh; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (autoSpin) cam.tYaw += dt * 0.24;
  const k = 1 - Math.exp(-8.5 * dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k; cam.pitch += (cam.tPitch - cam.pitch) * k; cam.dist += (cam.tDist - cam.dist) * k;
  cam.tx += (cam.ttx - cam.tx) * k; cam.ty += (cam.tty - cam.ty) * k; cam.tz += (cam.ttz - cam.tz) * k;

  updateCamBasis(w, h);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (cam.pitch < 0.22) {
    grad.addColorStop(0.0, "#245c96"); grad.addColorStop(0.42, "#7ab4de");
    grad.addColorStop(0.68, "#ede5d4"); grad.addColorStop(1.0, "#314232");
  } else {
    grad.addColorStop(0.0, "#152a40"); grad.addColorStop(0.50, "#234260"); grad.addColorStop(1.0, "#0f1822");
  }
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

  if (cam.pitch < 0.24) {
    ctx.fillStyle = "rgba(255,252,245,0.24)";
    const cx1 = ((w * 0.22 - cam.yaw * 130) % (w + 180) + (w + 180)) % (w + 180) - 60;
    const cx2 = ((w * 0.75 - cam.yaw * 105) % (w + 180) + (w + 180)) % (w + 180) - 60;
    for (const [cx, cy, rw2, rh2] of [[cx1,h*0.20,68,15],[cx1+38,h*0.18,48,12],[cx2,h*0.28,84,17],[cx2-34,h*0.26,46,11]]) {
      ctx.beginPath(); ctx.ellipse(cx, cy, rw2, rh2, 0, 0, Math.PI*2); ctx.fill();
    }
  }

  drawCutawayAndPlinth();
  drawTexturedTerrainAndObjects(dpr);
  drawGroundVectors(ts * 0.001);
  drawGreenFlow(ts * 0.001);
  drawFlagstick();
  drawShotArcs(dt);
  updateLabels();
}

// Wire All Controls
function stepHole(delta) {
  const ord = rotOrder();
  const idx = ord.indexOf(activeHoleNum);
  if (idx >= 0) loadHole(ord[(idx + delta + ord.length) % ord.length]);
  else loadHole(((activeHoleNum - 1 + delta + 27) % 27) + 1);
}
document.getElementById("btn-prev").addEventListener("click", () => stepHole(-1));
document.getElementById("btn-next").addEventListener("click", () => stepHole(1));
document.getElementById("btn-hpick").addEventListener("click", () => toggleSheet("holes-sheet"));
document.getElementById("close-holes").addEventListener("click", () => closeAllSheets());
document.querySelectorAll("#rot-seg button").forEach(b => b.addEventListener("click", () => {
  activeRot = b.dataset.rot;
  try { localStorage.setItem("palmer_rot_v1", activeRot); } catch {}
  renderHoleGrid();
  if (!rotOrder().includes(activeHoleNum)) loadHole(rotOrder()[0]);
  else syncPlanUI();
}));
document.querySelectorAll("#tee-seg button").forEach(b => b.addEventListener("click", () => {
  activeTeeSet = b.dataset.tee;
  try { localStorage.setItem("palmer_tee_v1", activeTeeSet); } catch {}
  applyTeeBoxToHole();
  renderHoleGrid();
  applyPlanChange(false);
}));

// Putt Break Mode toggle & Tool Pill Clear
document.getElementById("btn-putt-mode").addEventListener("click", e => {
  puttMode = !puttMode;
  e.currentTarget.classList.toggle("active", puttMode);
  if (!puttMode) { puttBall = null; puttInfo = null; updateToolPill(); }
});
document.getElementById("tool-clear").addEventListener("click", () => {
  measurePt = null; puttBall = null; puttInfo = null; updateToolPill();
});

// Bright-Sun Quick Yardage HUD
document.getElementById("btn-sun").addEventListener("click", () => { closeAllSheets(); sunOpen = true; updateSunHUD(); });
document.getElementById("sun-close").addEventListener("click", () => { sunOpen = false; updateSunHUD(); });
document.getElementById("sun-prev").addEventListener("click", () => stepHole(-1));
document.getElementById("sun-next").addEventListener("click", () => stepHole(1));
document.getElementById("sun-score").addEventListener("click", () => { sunOpen = false; updateSunHUD(); toggleSheet("score-sheet"); });
document.querySelectorAll("[data-sunpin]").forEach(b => b.addEventListener("click", () => {
  pinMode = b.dataset.sunpin; customPin = null;
  document.querySelectorAll(".pbtn[data-pin]").forEach(x => x.classList.toggle("active", x.dataset.pin === pinMode));
  applyPlanChange(false);
}));

document.querySelectorAll(".cbtn[data-cam]").forEach(b => b.addEventListener("click", () => { closeAllSheets(); setPreset(b.dataset.cam); }));
document.getElementById("btn-trace").addEventListener("click", e => {
  tracerOn = true; tracerT = 0; e.currentTarget.classList.add("active");
  if (!showPlan) { showPlan = true; document.getElementById("t-plan").checked = true; }
  if (activeMode === "green" || activeMode === "top") setPreset("tee");
});

document.getElementById("club-fab").addEventListener("click", () => toggleSheet("club-sheet"));
document.getElementById("close-club").addEventListener("click", () => closeAllSheets());
document.getElementById("sel-yds-rng").addEventListener("input", e => {
  const tc = PLAN.teeClub; tc.yds = parseInt(e.target.value, 10); saveBag(); renderClubPicker(); applyPlanChange(false);
});
document.getElementById("yds-minus").addEventListener("click", () => {
  const tc = PLAN.teeClub; tc.yds = Math.max(tc.min, tc.yds - 5); saveBag(); renderClubPicker(); applyPlanChange(false);
});
document.getElementById("yds-plus").addEventListener("click", () => {
  const tc = PLAN.teeClub; tc.yds = Math.min(tc.max, tc.yds + 5); saveBag(); renderClubPicker(); applyPlanChange(false);
});
document.getElementById("toggle-bag").addEventListener("click", e => {
  const ed = document.getElementById("bag-editor"), show = ed.style.display === "none";
  ed.style.display = show ? "block" : "none";
  e.currentTarget.textContent = show ? "▴ Hide Full Bag" : "▾ Customize Full Bag (15 clubs)";
});
document.getElementById("reset-bag").addEventListener("click", () => {
  bag = DEFAULT_BAG.map(c => ({ ...c })); delete holeTeeChoice[activeHoleNum]; savedRapShots = [];
  saveBag(); saveRapShots(); renderClubPicker(); applyPlanChange(false);
  document.getElementById("rap-preview").style.display = "none";
  document.getElementById("rap-summary").textContent = "Reset to yardage card defaults. Import Rapsodo CSV anytime.";
});

// My Bag Driving Range Visualizer bindings
document.getElementById("open-range").addEventListener("click", () => {
  closeAllSheets(); rangeOpen = true; drawBagRange();
});
document.getElementById("rng-close").addEventListener("click", () => {
  rangeOpen = false; drawBagRange();
});
document.querySelectorAll("[data-rtab]").forEach(b => b.addEventListener("click", () => {
  rangeTab = b.dataset.rtab;
  document.querySelectorAll("[data-rtab]").forEach(x => x.classList.toggle("active", x === b));
  drawBagRange();
}));
document.querySelectorAll("[data-rgrp]").forEach(b => b.addEventListener("click", () => {
  rangeGrp = b.dataset.rgrp; rangeSolo = null;
  document.querySelectorAll("[data-rgrp]").forEach(x => x.classList.toggle("active", x === b));
  drawBagRange();
}));
document.getElementById("rng-show-bad").addEventListener("change", e => {
  rangeShowBad = e.target.checked; drawBagRange();
});
document.getElementById("rap-file-rng").addEventListener("change", async e => {
  const files = [...(e.target.files || [])];
  if (!files.length) return;
  let all = [];
  for (const f of files) all = all.concat(parseRapsodoCSV(await f.text()));
  e.target.value = "";
  if (!all.length) return;
  rapRawShots = all;
  rapComputed = computeRapsodoStats(rapRawShots, document.getElementById("rap-strict").value);
  applyComputedRapsodo();
  drawBagRange();
});

function applyComputedRapsodo() {
  if (!rapComputed.length) return;
  const newLabeled = [];
  for (const r of rapComputed) {
    const c = bag.find(x => x.id === r.id);
    if (!c) continue;
    c.yds = Math.max(c.min, Math.min(c.max, r.yds));
    c.mL = r.mL; c.mR = r.mR; c.dy = r.dy; c.bias = r.bias; c.cut = r.cut; c.apex = r.apex;
    c.nClean = r.nClean; c.nTossed = r.nTossed;
    if (r.labeled) newLabeled.push(...r.labeled);
  }
  savedRapShots = newLabeled;
  saveBag(); saveRapShots();
  renderClubPicker();
  applyPlanChange(false);
  document.getElementById("rap-preview").style.display = "none";
  document.getElementById("rap-summary").innerHTML =
    `<strong style="color:#6ee7a0;">Applied ${rapComputed.length} clubs from Rapsodo!</strong> All 3D ovals &amp; Driving Range updated.`;
}

// Rapsodo CSV File Upload + Demo + Apply handlers
document.getElementById("rap-file").addEventListener("change", async e => {
  const files = [...(e.target.files || [])];
  if (!files.length) return;
  let all = [];
  for (const f of files) {
    const txt = await f.text();
    all = all.concat(parseRapsodoCSV(txt));
  }
  e.target.value = "";
  if (!all.length) {
    document.getElementById("rap-summary").innerHTML = `<span style="color:#ff9c94;">No Rapsodo shots recognized. Make sure CSV has Club, Carry/Total, and Side columns.</span>`;
    document.getElementById("rap-preview").style.display = "none";
    return;
  }
  rapRawShots = all;
  renderRapsodoPreview();
});
document.getElementById("btn-rap-sample").addEventListener("click", () => {
  rapRawShots = parseRapsodoCSV(generateSampleRapsodoCSV());
  renderRapsodoPreview();
});
document.getElementById("rap-strict").addEventListener("change", () => {
  if (rapRawShots.length) renderRapsodoPreview();
});
document.getElementById("rap-cancel").addEventListener("click", () => {
  document.getElementById("rap-preview").style.display = "none";
});
document.getElementById("rap-apply").addEventListener("click", applyComputedRapsodo);

document.getElementById("btn-wind").addEventListener("click", () => toggleSheet("wind-sheet"));
document.getElementById("close-wind").addEventListener("click", () => closeAllSheets());
document.getElementById("btn-wind-live").addEventListener("click", fetchLiveWind);
document.getElementById("w-spd-rng").addEventListener("input", e => {
  WIND.mph = parseInt(e.target.value, 10); WIND.gusts = WIND.mph; WIND.live = false; WIND.status = "Manual wind";
  applyPlanChange(false);
});
document.querySelectorAll(".dbtn").forEach(b => b.addEventListener("click", () => {
  WIND.fromDeg = Number(b.dataset.deg); WIND.live = false; WIND.status = "Manual wind";
  updateWindDirButtons(); applyPlanChange(false);
}));
document.getElementById("btn-gps").addEventListener("click", () => toggleSheet("wind-sheet"));
document.getElementById("btn-gps-toggle").addEventListener("click", toggleLiveGPS);
document.getElementById("btn-gps-demo").addEventListener("click", toggleDemoGPS);

document.querySelectorAll(".pbtn[data-pin]").forEach(b => b.addEventListener("click", () => {
  pinMode = b.dataset.pin; customPin = null;
  document.querySelectorAll(".pbtn[data-pin]").forEach(x => x.classList.toggle("active", x === b));
  applyPlanChange(false);
}));

document.getElementById("fab-plan").addEventListener("click", () => toggleSheet("plan-sheet"));
document.getElementById("close-plan").addEventListener("click", () => closeAllSheets());
document.getElementById("fab-score").addEventListener("click", () => toggleSheet("score-sheet"));
document.getElementById("close-score").addEventListener("click", () => closeAllSheets());
document.getElementById("fab-layers").addEventListener("click", () => toggleSheet("layers-sheet"));
document.getElementById("close-layers").addEventListener("click", () => closeAllSheets());
document.getElementById("caddie-toggle").addEventListener("click", () => {
  caddieCollapsed = !caddieCollapsed;
  try { localStorage.setItem("utgc_cad_col", caddieCollapsed ? "1" : "0"); } catch {}
  updateCaddieCard();
});

document.querySelectorAll("[data-sctab]").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll("[data-sctab]").forEach(x => x.classList.toggle("active", x === b));
  const tab = b.dataset.sctab;
  document.getElementById("sc-entry-pane").style.display = tab === "entry" ? "block" : "none";
  document.getElementById("sc-card-pane").style.display  = tab === "card"  ? "block" : "none";
  document.getElementById("sc-hist-pane").style.display  = tab === "hist"  ? "block" : "none";
  if (tab === "card") renderRoundCard();
  if (tab === "hist") renderRoundHistory();
}));
document.getElementById("sc-save-hist").addEventListener("click", () => {
  const ord = rotOrder();
  const played = ord.filter(k => roundData[k]?.score);
  if (!played.length) return;
  let score = 0, par = 0, putts = 0, firH = 0, firT = 0, girH = 0, girT = 0;
  const snap = {};
  for (const k of played) {
    const e = roundData[k], mh = MANIFEST[k - 1];
    score += e.score; par += mh.par; putts += e.putts || 0;
    if (mh.par > 3 && e.fir) { firT++; if (e.fir === "hit") firH++; }
    if (e.gir) { girT++; if (e.gir === "hit") girH++; }
    snap[k] = { ...e };
  }
  roundHistory.unshift({
    date: new Date().toLocaleDateString([], { month: "short", day: "numeric" }),
    rot: ROTATIONS[activeRot].label,
    tee: TEE_DEFS[activeTeeSet].label,
    holes: played.length, score, par, putts, firH, firT, girH, girT, data: snap,
  });
  saveHistory();
  const btn = document.getElementById("sc-save-hist"); btn.textContent = "Saved ✓";
  setTimeout(() => { btn.textContent = "Save Round"; }, 1400);
});
document.getElementById("sc-clear-hole").addEventListener("click", () => {
  delete roundData[activeHoleNum]; saveRound(); renderScoreEntry(); syncPlanUI(); renderHoleGrid();
});
document.getElementById("sc-save-next").addEventListener("click", () => {
  saveRound(); closeAllSheets();
  const ord = rotOrder();
  const idx = ord.indexOf(activeHoleNum);
  if (idx >= 0 && idx < ord.length - 1) loadHole(ord[idx + 1]);
  else toggleSheet("score-sheet");
});
document.getElementById("sc-new-round").addEventListener("click", () => {
  if (confirm("Start a fresh round? Current scores will be cleared.")) {
    roundData = {}; saveRound(); renderScoreEntry(); renderRoundCard(); syncPlanUI(); renderHoleGrid();
  }
});
document.getElementById("sc-copy").addEventListener("click", () => {
  const lines = [`UT Golf Club (${TEE_DEFS[activeTeeSet].label} Tees) Round:`];
  let tot = 0, parT = 0;
  for (const id of rotOrder()) {
    const mh = MANIFEST[id - 1]; if (!mh) continue;
    const e = roundData[mh.n]; if (!e?.score) continue;
    tot += e.score; parT += mh.par;
    lines.push(`H${mh.n} (P${mh.par}): ${e.score} | Putts:${e.putts??"-"} | Tee:${e.teeClub} ${e.fir||e.gir||"-"} | App:${mh.par===3?"-":(e.appClub+" "+(e.gir||"-"))}`);
  }
  lines.push(`TOTAL: ${tot} (${tot-parT>=0?"+":""}${tot-parT})`);
  navigator.clipboard?.writeText(lines.join("\n"));
  const btn = document.getElementById("sc-copy"); btn.textContent = "Copied!";
  setTimeout(() => { btn.textContent = "Copy for GHIN"; }, 1400);
});

document.querySelectorAll("[data-surf]").forEach(b => b.addEventListener("click", () => {
  surfMode = b.dataset.surf;
  document.querySelectorAll("[data-surf]").forEach(x => x.classList.toggle("active", x === b));
  rebuildSurfaceTexture();
}));
document.getElementById("exag-rng").addEventListener("input", e => {
  exag = parseFloat(e.target.value);
  document.getElementById("exag-txt").textContent = `${exag.toFixed(1)}×`;
  buildShadingCaches(); rebuildSurfaceTexture(); rebuildShotArcs();
});
document.getElementById("t-plan").addEventListener("change", e => { showPlan = e.target.checked; });
document.getElementById("t-cont").addEventListener("change", e => { showCont = e.target.checked; rebuildSurfaceTexture(); });
document.getElementById("t-grn").addEventListener("change", e => { showGreen = e.target.checked; rebuildSurfaceTexture(); });
document.getElementById("t-tree").addEventListener("change", e => { showTrees = e.target.checked; });
document.getElementById("t-house").addEventListener("change", e => { showHouses = e.target.checked; });
document.getElementById("t-lbl").addEventListener("change", e => { showLabels = e.target.checked; });

// Register offline PWA Service Worker
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

// Boot
async function boot() {
  const resp = await fetch("holes/manifest.json");
  MANIFEST = await resp.json();
  await loadHole(1);
  requestAnimationFrame(render);
  fetchLiveWind();
  setInterval(fetchLiveWind, 10 * 60 * 1000);
}
boot();

window.__utgc = {
  loadHole, setPreset, toggleSheet, toggleDemoGPS,
  setCaddieCollapsed: v => { caddieCollapsed = !!v; updateCaddieCard(); },
  setWind: (mph, deg) => { WIND.mph = mph; WIND.fromDeg = deg; WIND.status = "Test wind"; updateWindDirButtons(); applyPlanChange(false); },
  setTeeClub: id => { holeTeeChoice[activeHoleNum] = id; applyPlanChange(true); },
  setTeeSet: s => { activeTeeSet = s; applyTeeBoxToHole(); applyPlanChange(false); },
  setMeasure: (x, z) => { measurePt = [x, z]; updateToolPill(); },
  setPuttBall: (x, z) => { puttMode = true; puttBall = [x, z]; computePuttRead(); updateToolPill(); },
  setSun: v => { sunOpen = !!v; updateSunHUD(); },
  runRapsodoDemo: () => {
    toggleSheet("club-sheet");
    rapRawShots = parseRapsodoCSV(generateSampleRapsodoCSV());
    renderRapsodoPreview();
    return rapComputed;
  },
  applyRapsodoDemo: () => {
    applyComputedRapsodo();
  },
  openRange: (tab = "disp") => {
    closeAllSheets(); rangeOpen = true; rangeTab = tab;
    document.querySelectorAll("[data-rtab]").forEach(x => x.classList.toggle("active", x.dataset.rtab === tab));
    drawBagRange();
  },
};
})();
