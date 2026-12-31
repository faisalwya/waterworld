// Keeps an even beat on fast screens. A screen that refreshes 120 times a second asks for a picture every 8 ms. If the machine sometimes
// needs 10, pictures come after 8, 16, 8, 16 ms, which looks choppy although the average is high. Then every second one is left out, on
// purpose, and they come an even 16 ms apart. draw(t) says whether this one is to be drawn.
export function makeBeat() {
  const N = 120, gaps = new Float32Array(N), b = { half: false, odd: false, last: 0, n: 0, bad: 0, screen: 0,
    draw(t) {
      const gap = t - b.last; b.last = t; if (gap > 0 && gap < 200) { gaps[b.n++] = gap; if (b.n === N) b.judge(); }
      if (!b.half) return true; b.odd = gap > b.screen * 1.6 ? false : !b.odd; return !b.odd; // after a long gap this one is already due
    },
    judge() { b.n = 0; const s = Float32Array.from(gaps).sort(), lo = s[N * .1 | 0]; let late = 0; for (const g of s) if (g > lo * 1.6) late++; if (b.half) return; if (lo < 11.5 && late > N * .1) { if (++b.bad > 1) { b.half = true; b.screen = lo; } } else b.bad = 0; } };
  return b;
}
