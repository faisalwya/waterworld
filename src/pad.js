// A game controller: PlayStation, Xbox or anything the browser lays out the same way. Read once a frame.
const NAMES = { ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options'], xb: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'] };

export function makePad({ used, start }) {
  const p = { on: false, near: false, x: 0, y: 0, lx: 0, ly: 0, jump: 0, dive: 0, boost: 0, surf: 0, gather: 0, toss: 0, geyser: 0, up: 0, fast: 0, hit: {}, held: {}, blocked: false, names: NAMES.ps };
  let was = [], tick = 0, at = null, quiet = 0;
  // the sticks rest a little off centre, and small pushes should stay small
  const round = (x, y, soft) => { const l = Math.hypot(x, y), q = Math.min(1, Math.max(0, (l - .14) / .80)); return l < .14 ? [0, 0] : [x / l * q ** soft, y / l * q ** soft]; };
  const clear = () => { p.x = p.y = p.lx = p.ly = p.jump = p.dive = p.boost = p.surf = p.gather = p.toss = p.geyser = p.up = p.fast = 0; p.hit = {}; p.held = {}; };
  p.read = dt => {
    let list = []; try { list = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { p.blocked = true; } // a page inside a page may be refused
    const all = list.filter(g => g && g.connected && g.axes.length >= 4 && g.buttons.length >= 10); p.near = all.length > 0; if (!all.length) { clear(); p.on = false; was = []; at = null; return; }
    const g = all.find(g => g.buttons.some(b => b.pressed)) || all.find(g => g.index === at) || all[0]; if (g.index !== at) was = []; at = g.index; const b = i => g.buttons[i]?.value || (g.buttons[i]?.pressed ? 1 : 0), now = g.buttons.map((q, i) => q.pressed || b(i) > .35);
    [p.x, p.y] = round(g.axes[0], g.axes[1], 1.15); [p.lx, p.ly] = round(g.axes[2], g.axes[3], 1.7); p.hit = {}; p.held = {}; now.forEach((v, i) => { if (v && was.length && !was[i]) p.hit[i] = true; if (v) p.held[i] = true; }); if (!was.length) now.forEach((v, i) => { if (v) p.hit[i] = true; }); was = now;
    p.jump = now[0] ? 1 : 0; p.dive = now[7] ? 1 : 0; p.boost = now[6] ? 1 : 0; p.surf = now[4] ? 1 : 0; p.gather = now[2] ? 1 : 0; p.toss = now[5] ? 1 : 0; p.geyser = now[3] ? 1 : 0; p.up = b(7) - b(6); p.fast = now[0] ? 1 : 0;
    if (now.some(Boolean) || p.x || p.y || p.lx || p.ly) { used(); if (!p.on) { p.on = true; p.names = /xbox|xinput|045e|microsoft/i.test(g.id) ? NAMES.xb : NAMES.ps; start(); } }
    tick += dt; quiet -= dt;
  };
  // a tremble in the hands: a deep one and a light one. Not every browser can
  p.shake = (deep, light, ms) => { if (!p.on || quiet > 0 || Math.max(deep, light) < .04) return; quiet = .07; try { [...navigator.getGamepads()].find(g => g?.index === at)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, deep), weakMagnitude: Math.min(1, light) })?.catch?.(() => {}); } catch { /* it only goes without */ } };
  // the settings by controller: left and right go from one to the next, up and down move a slider, and the lower button presses
  let next = 0; p.menu = (dock, dt) => { const l = [...dock.querySelectorAll('button,input')].filter(e => e.offsetParent), h = p.held; let i = l.indexOf(document.activeElement); if (!l.length) return; next -= dt; const way = (h[15] ? 1 : 0) - (h[14] ? 1 : 0), slide = (h[12] ? 1 : 0) - (h[13] ? 1 : 0), first = p.hit[12] || p.hit[13] || p.hit[14] || p.hit[15];
    if (i < 0) { l[i = 0].focus({ focusVisible: true }); } if ((way || slide) && (first || next <= 0)) { next = first ? .35 : .09; const e = l[i]; if (way) l[(i + way + l.length) % l.length].focus({ focusVisible: true }); else if (e.type === 'range') { e.value = +e.value + slide * (e.max - e.min) / 24; e.dispatchEvent(new Event('input', { bubbles: true })); } }
    if (p.hit[0]) l[i].type !== 'range' && l[i].click(); };
  return p;
}
