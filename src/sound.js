// Sound made from filtered noise: the fall, the surf, the stream at your feet.
export function makeSound() {
  let c, on = false, g = {}, master;
  const start = () => { c = new (self.AudioContext || self.webkitAudioContext)(); master = c.createGain(); master.gain.value = 0; const lp = g.lid = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 16000; master.connect(lp); lp.connect(c.destination);
    const n = c.sampleRate * 5, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let p = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; p = .985 * p + .015 * w; d[i] = w * .35 + p * 4; } for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[n - 4000 + i] * (1 - i / 4000); }
    const voice = (type, f, q, rate) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const v = c.createGain(); v.gain.value = 0; const p = c.createStereoPanner(); s.connect(l); l.connect(v); v.connect(p); p.connect(master); s.start(0, Math.random() * 4); return { v, l, p }; };
    g.fall = voice('lowpass', 1100, .3, .8); g.sea = voice('lowpass', 620, .4, .62); g.hiss = voice('bandpass', 2600, .5, .9); g.run = voice('bandpass', 900, .9, 1.25); };
  return { toggle() { if (!c) try { start(); } catch { return false; } on = !on; c.resume(); master.gain.setTargetAtTime(on ? .8 : 0, c.currentTime, .4); return on; },
    set(s) { if (!on) return; const t = c.currentTime, to = (p, v) => p.setTargetAtTime(v, t, .18), near = Math.min(1, 26 / (s.fall + 10)); to(g.fall.v.gain, near * Math.min(1, s.flow) * .9); to(g.fall.l.frequency, 380 + 2600 * near); to(g.fall.p.pan, Math.max(-.7, Math.min(.7, s.side * .6)));
      const w = Math.sin(t * .72) * .5 + Math.sin(t * .47 + 1) * .3, k = Math.min(1, 40 / (s.sea + 28)) * (.3 + .7 * s.swell); to(g.sea.v.gain, k * (.30 + .22 * w)); to(g.hiss.v.gain, k * Math.max(0, w - .1) * .10); to(g.run.v.gain, Math.min(.16, s.stream * .09)); to(g.lid.frequency, s.under ? 320 : 16000); } };
}
