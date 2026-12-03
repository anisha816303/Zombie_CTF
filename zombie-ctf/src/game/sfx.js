// Procedural sound design (Web Audio, no files): station ambience + short stingers for game events.
// Phones only allow audio after a tap, so unlock() runs on the first pointerdown anywhere.
let ac = null;
let master = null;
let amb = null;
let enabled = localStorage.getItem("zctf.sound") !== "off";

function ctx() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = enabled ? 0.8 : 0;
  master.connect(ac.destination);
  return ac;
}

export function unlock() {
  const c = ctx();
  if (c && c.state === "suspended") c.resume().catch(() => {});
}
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", unlock, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!ac) return;
    if (document.hidden) ac.suspend().catch(() => {});
    else ac.resume().catch(() => {});
  });
}

export const soundOn = () => enabled;
export function setSound(on) {
  enabled = on;
  localStorage.setItem("zctf.sound", on ? "on" : "off");
  if (master) master.gain.setTargetAtTime(on ? 0.8 : 0, ac.currentTime, 0.05);
  if (on) unlock();
}

let noiseBuf = null;
function noise() {
  if (noiseBuf) return noiseBuf;
  const len = ac.sampleRate * 2;
  noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

// one enveloped tone
function tone(freq, t0, dur, { type = "sine", vol = 0.2, attack = 0.005, glide = null, dest = master } = {}) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(dest);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function hiss(t0, dur, { vol = 0.15, freq = 1200, q = 0.8, type = "bandpass", sweep = null } = {}) {
  const s = ac.createBufferSource();
  s.buffer = noise();
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t0, Math.random());
  s.stop(t0 + dur + 0.05);
}

const SFX = {
  tap(t) { tone(1800, t, 0.04, { type: "square", vol: 0.04 }); },
  // keypad / door accepted: two rising beeps, a pneumatic hiss, a heavy clunk
  door(t) {
    tone(880, t, 0.09, { type: "square", vol: 0.07 });
    tone(1320, t + 0.1, 0.12, { type: "square", vol: 0.07 });
    hiss(t + 0.25, 0.9, { vol: 0.18, freq: 3000, sweep: 500, q: 0.6 });
    tone(70, t + 1.0, 0.35, { type: "sine", vol: 0.35, glide: 40 });
  },
  // wrong code: low double buzz
  deny(t) {
    tone(140, t, 0.16, { type: "sawtooth", vol: 0.12 });
    tone(140, t + 0.22, 0.22, { type: "sawtooth", vol: 0.12 });
  },
  // room solved: a clean major arpeggio, the only "bright" sound in the game
  solved(t) {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.11, 0.9 - i * 0.1, { type: "triangle", vol: 0.12 }));
    hiss(t, 1.2, { vol: 0.05, freq: 6000, q: 0.5, type: "highpass" });
  },
  // a fragment-holder ping
  ping(t) { [0, 0.18].forEach((d) => tone(1560, t + d, 0.12, { type: "sine", vol: 0.12 })); },
  // outbreak: wailing klaxon, three sweeps
  outbreak(t) {
    for (let i = 0; i < 3; i++) {
      tone(420, t + i * 0.9, 0.85, { type: "sawtooth", vol: 0.1, glide: 760, attack: 0.05 });
      tone(210, t + i * 0.9, 0.85, { type: "square", vol: 0.05, glide: 380, attack: 0.05 });
    }
  },
  // infected: slow heartbeat that drags
  infected(t) {
    [0, 0.28, 1.2, 1.5, 2.6, 2.95].forEach((d, i) => tone(i % 2 ? 48 : 62, t + d, 0.25, { vol: 0.5, glide: 35 }));
    hiss(t, 3.4, { vol: 0.04, freq: 300, q: 2, sweep: 120 });
  },
  // vote opens / scan result
  scan(t) {
    tone(300, t, 1.2, { type: "sine", vol: 0.1, glide: 1800, attack: 0.2 });
    tone(1800, t + 1.2, 0.15, { type: "square", vol: 0.06 });
  },
  // finale: deep pulse
  finale(t) {
    for (let i = 0; i < 4; i++) tone(55, t + i * 0.6, 0.5, { type: "sine", vol: 0.45, glide: 45 });
    tone(110, t + 2.4, 2.0, { type: "sawtooth", vol: 0.06, glide: 220, attack: 0.6 });
  },
  win(t) {
    [392, 523, 659, 784].forEach((f, i) => tone(f, t + i * 0.18, 2.4, { type: "triangle", vol: 0.1, attack: 0.08 }));
    [196, 262].forEach((f) => tone(f, t + 0.7, 2.6, { type: "sine", vol: 0.12, attack: 0.4 }));
  },
  lose(t) {
    [220, 207, 196, 147].forEach((f, i) => tone(f, t + i * 0.45, 1.6, { type: "sawtooth", vol: 0.06, attack: 0.1 }));
    tone(55, t, 3.2, { vol: 0.3, attack: 0.5 });
  },
};

export function play(name) {
  if (!enabled) return;
  const c = ctx();
  if (!c || c.state !== "running" || !SFX[name]) return;
  SFX[name](c.currentTime + 0.02);
}

// Station ambience: a low ventilation rumble, a 50 Hz electrical hum, and the odd distant clank.
export function ambience(on) {
  const c = ctx();
  if (!c) return;
  if (on && !amb) {
    const out = c.createGain();
    out.gain.value = 0.0001;
    out.connect(master);
    const s = c.createBufferSource();
    s.buffer = noise();
    s.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 220;
    const ng = c.createGain();
    ng.gain.value = 0.35;
    s.connect(lp).connect(ng).connect(out);
    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = 0.07;
    lfoG.gain.value = 90;
    lfo.connect(lfoG).connect(lp.frequency);
    const hum = c.createOscillator();
    hum.frequency.value = 50;
    const hg = c.createGain();
    hg.gain.value = 0.05;
    hum.connect(hg).connect(out);
    const hum2 = c.createOscillator();
    hum2.frequency.value = 100;
    const hg2 = c.createGain();
    hg2.gain.value = 0.02;
    hum2.connect(hg2).connect(out);
    [s, lfo, hum, hum2].forEach((n) => n.start());
    out.gain.setTargetAtTime(0.5, c.currentTime, 1.5);
    const clank = () => {
      if (!amb) return;
      if (enabled && c.state === "running") {
        const t = c.currentTime;
        const f = 90 + Math.random() * 160;
        tone(f, t, 0.6, { type: "triangle", vol: 0.05, glide: f * 0.6, dest: out });
        tone(f * 2.7, t, 0.3, { type: "sine", vol: 0.02, dest: out });
      }
      amb.timer = setTimeout(clank, 7000 + Math.random() * 14000);
    };
    amb = { out, nodes: [s, lfo, hum, hum2], timer: setTimeout(clank, 5000) };
  } else if (!on && amb) {
    const a = amb;
    amb = null;
    clearTimeout(a.timer);
    a.out.gain.setTargetAtTime(0.0001, c.currentTime, 0.6);
    setTimeout(() => { a.nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }); a.out.disconnect(); }, 3000);
  }
}

// Quiet the ambience while a voice log plays, so it never masks a clue.
export function duck(on) {
  if (amb && ac) amb.out.gain.setTargetAtTime(on ? 0.06 : 0.5, ac.currentTime, 0.3);
}
