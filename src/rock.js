// The big rocks as you feel them: their true carved shape, so you can climb a leaning face, stand on a crown and swim through an
// arch. Each rock near you is laid out once in the world and sorted into boxes, 2 m a side; only the few triangles next to you are looked at.
const CELL = 2, LOOSE = { boulder: 1, slab: 1 };

export function makeRock({ spots, list, buf, far = 70 }) {
  const kinds = {}, all = [];
  for (const e of list) { if (LOOSE[e.k]) continue; const l = e.l[0], q = new Uint16Array(buf, l.p, l.n * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let R = 0; for (let i = 0; i < l.n; i++) { for (let k = 0; k < 3; k++) { const v = q[i * 3 + k] * l.s + l.o[k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } R = Math.max(R, Math.hypot(q[i * 3] * l.s + l.o[0], q[i * 3 + 2] * l.s + l.o[2])); }
    kinds[e.k] = { l, q, nrm: new Int8Array(buf, l.a, l.n * 4), ix: l.w ? new Uint32Array(buf, l.i, l.t * 3) : new Uint16Array(buf, l.i, l.t * 3), lo, hi, R }; }
  // a tilt above 1.5 is no tilt: it says how far the foot of a sea rock is drawn down to the bed
  for (const s of spots) { const K = kinds[s.k]; if (!K) continue; const foot = s.tx > 1.49 ? s.tx - .5 : 1, y0 = s.y + (K.lo[1] < 0 ? K.lo[1] * s.sy * foot : K.lo[1] * s.sy), R = K.R * s.s; all.push({ s, K, foot, lo: [s.x - R, y0, s.z - R], hi: [s.x + R, s.y + K.hi[1] * s.sy, s.z + R], g: null, seen: 0 }); }

  function lay(o) { // set the piece out where it stands
    const { K, s, foot } = o, { l, q, nrm, ix } = K, c = Math.cos(s.a), n = Math.sin(s.a), P = new Float32Array(l.n * 3), N = new Float32Array(l.n * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < l.n; i++) { const y0 = q[i * 3 + 1] * l.s + l.o[1], sy = y0 < 0 ? s.sy * foot : s.sy, x = (q[i * 3] * l.s + l.o[0]) * s.s, y = y0 * sy, z = (q[i * 3 + 2] * l.s + l.o[2]) * s.s, a = nrm[i * 4] / s.s, b = nrm[i * 4 + 1] / sy, d = nrm[i * 4 + 2] / s.s, m = Math.hypot(a, b, d) || 1;
      P[i * 3] = s.x + x * c + z * n; P[i * 3 + 1] = s.y + y; P[i * 3 + 2] = s.z - x * n + z * c; N[i * 3] = (a * c + d * n) / m; N[i * 3 + 1] = b / m; N[i * 3 + 2] = (-a * n + d * c) / m; for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
    const D = [0, 1, 2].map(k => Math.floor((hi[k] - lo[k]) / CELL) + 1), T = l.t, at = new Uint32Array(D[0] * D[1] * D[2] + 1), box = (t, f) => { const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, d = ix[t * 3 + 2] * 3, r = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 3; k++) { r[k] = Math.floor((Math.min(P[a + k], P[b + k], P[d + k]) - lo[k]) / CELL); r[k + 3] = Math.floor((Math.max(P[a + k], P[b + k], P[d + k]) - lo[k]) / CELL); } for (let y = r[1]; y <= r[4]; y++) for (let z = r[2]; z <= r[5]; z++) for (let x = r[0]; x <= r[3]; x++) f((y * D[2] + z) * D[0] + x); };
    for (let t = 0; t < T; t++) box(t, c => at[c + 1]++); for (let i = 1; i < at.length; i++) at[i] += at[i - 1]; const it = new Uint32Array(at[at.length - 1]), fill = at.slice(); for (let t = 0; t < T; t++) box(t, c => { it[fill[c]++] = t; });
    o.g = { P, N, ix, lo, D, at, it, mark: new Uint32Array(T) }; }

  let near = [], beat = 0, stamp = 1; const gap = (o, x, z) => Math.hypot(Math.max(o.lo[0] - x, 0, x - o.hi[0]), Math.max(o.lo[2] - z, 0, z - o.hi[2]));
  // call once a frame: gets the rocks round a place ready, at most one a frame unless you are right beside it
  function warm(x, z) { beat++; const l = []; for (const o of all) { const d = gap(o, x, z); if (d < far) { o.d = d; l.push(o); o.seen = beat; } } l.sort((a, b) => a.d - b.d); let n = 0; for (const o of l) if (!o.g && (o.d < 12 || !n)) { lay(o); n++; } near = l.filter(o => o.g); if (beat % 120 === 0) for (const o of all) if (o.g && beat - o.seen > 900) o.g = null; }

  // the nearest point of a triangle: Ericson's way, by the regions round it. Leaves the three weights in W
  const W = [0, 0, 0];
  function foot(P, a, b, c, x, y, z) { const ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az, px = x - ax, py = y - ay, pz = z - az, d1 = ux * px + uy * py + uz * pz, d2 = vx * px + vy * py + vz * pz; let v, w;
    if (d1 <= 0 && d2 <= 0) v = w = 0; else { const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv;
      if (d3 >= 0 && d4 <= d3) { v = 1; w = 0; } else { const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); w = 0; } else if (d6 >= 0 && d5 <= d6) { v = 0; w = 1; } else { const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { v = 0; w = d2 / (d2 - d6); } else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; } else { const k = 1 / (va + vb + vc); v = vb * k; w = vc * k; } } } } }
    W[0] = 1 - v - w; W[1] = v; W[2] = w; const dx = px - ux * v - vx * w, dy = py - uy * v - vy * w, dz = pz - uz * v - vz * w; return dx * dx + dy * dy + dz * dz; }
  // the nearest rock within r: how far (below nothing when inside), which way is out, and which rock
  function touch(p, r, soft) {
    let best = r * r, hit = null, ba = 0, bb = 0, bc = 0, w0 = 0, w1 = 0, w2 = 0; const [x, y, z] = p;
    for (const o of near) { if (soft && o.s.k === 'ring' || x < o.lo[0] - r || x > o.hi[0] + r || y < o.lo[1] - r || y > o.hi[1] + r || z < o.lo[2] - r || z > o.hi[2] + r) continue; const { P, ix, lo, D, at, it, mark } = o.g, q = ++stamp, c0 = k => Math.max(0, Math.floor((p[k] - r - lo[k]) / CELL)), c1 = k => Math.min(D[k] - 1, Math.floor((p[k] + r - lo[k]) / CELL)), x0 = c0(0), x1 = c1(0), z0 = c0(2), z1 = c1(2);
      for (let j = c0(1), j1 = c1(1); j <= j1; j++) for (let k = z0; k <= z1; k++) for (let i = x0; i <= x1; i++) { const c = (j * D[2] + k) * D[0] + i; for (let e = at[c]; e < at[c + 1]; e++) { const t = it[e]; if (mark[t] === q) continue; mark[t] = q; const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, d = ix[t * 3 + 2] * 3, f = foot(P, a, b, d, x, y, z); if (f < best) { best = f; hit = o; ba = a; bb = b; bc = d; [w0, w1, w2] = W; } } } }
    if (!hit) return null; const { P, N } = hit.g, s = [0, 1, 2].map(k => N[ba + k] * w0 + N[bb + k] * w1 + N[bc + k] * w2), e = [0, 1, 2].map(k => p[k] - P[ba + k] * w0 - P[bb + k] * w1 - P[bc + k] * w2), d = Math.sqrt(best), side = e[0] * s[0] + e[1] * s[1] + e[2] * s[2] < 0 ? -1 : 1, sl = Math.hypot(...s) || 1;
    return { d: d * side, n: d > .02 ? e.map(v => v / d * side) : s.map(v => v / sl), s: s.map(v => v / sl), rock: hit.s }; }
  // how far along a line the first rock stands, or the whole length. The eye passes through the thin hoops: soft
  function ray(o, v, L, soft) {
    let best = L; for (const r of near) { if (soft && r.s.k === 'ring') continue; let t0 = 0, t1 = best; for (let k = 0; k < 3 && t0 <= t1; k++) { if (Math.abs(v[k]) < 1e-7) { if (o[k] < r.lo[k] || o[k] > r.hi[k]) t1 = -1; continue; } let a = (r.lo[k] - o[k]) / v[k], b = (r.hi[k] - o[k]) / v[k]; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); } if (t0 > t1) continue;
      const { P, ix, lo, D, at, it, mark } = r.g, q = ++stamp, c = [0, 1, 2].map(k => Math.min(D[k] - 1, Math.max(0, Math.floor((o[k] + v[k] * (t0 + 1e-4) - lo[k]) / CELL)))), st = v.map(Math.sign), next = [0, 1, 2].map(k => st[k] ? (lo[k] + (c[k] + (st[k] > 0 ? 1 : 0)) * CELL - o[k]) / v[k] : 1e9), dt = v.map(q => q ? CELL / Math.abs(q) : 1e9);
      for (let n = 0; n < 200; n++) { const w = (c[1] * D[2] + c[2]) * D[0] + c[0]; for (let e = at[w]; e < at[w + 1]; e++) { const t = it[e]; if (mark[t] === q) continue; mark[t] = q; const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, d = ix[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[d] - P[a], wy = P[d + 1] - P[a + 1], wz = P[d + 2] - P[a + 2], hx = v[1] * wz - v[2] * wy, hy = v[2] * wx - v[0] * wz, hz = v[0] * wy - v[1] * wx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-9) continue; const sx = o[0] - P[a], sy = o[1] - P[a + 1], sz = o[2] - P[a + 2], f = 1 / det, u = (sx * hx + sy * hy + sz * hz) * f; if (u < 0 || u > 1) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, g = (v[0] * qx + v[1] * qy + v[2] * qz) * f; if (g < 0 || u + g > 1) continue; const T = (wx * qx + wy * qy + wz * qz) * f; if (T > 0 && T < best) best = T; }
        const k = next[0] < next[1] ? next[0] < next[2] ? 0 : 2 : next[1] < next[2] ? 1 : 2; if (next[k] > Math.min(t1, best)) break; c[k] += st[k]; if (c[k] < 0 || c[k] >= D[k]) break; next[k] += dt[k]; } }
    return best; }
  return { warm, touch, ray, all, get near() { return near; } };
}
