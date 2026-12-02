// Canvas painters for runtime "decals": per-team, per-role content drawn onto surfaces inside the
// 360° rooms (vial labels, UV writing, live ECG, wave displays...). Each painter draws one frame.
// Painters marked `animated` are redrawn ~20×/s.

const MONO = '"Share Tech Mono", "Courier New", monospace';
const HAND = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';

export const ANIMATED = new Set(["ecg", "noise", "wave", "locked", "uv"]);
export const ADDITIVE = new Set(["uv"]);

function fitText(ctx, text, maxW, size, font) {
  let s = size;
  ctx.font = `${s}px ${font}`;
  while (s > 8 && ctx.measureText(text).width > maxW) {
    s -= 1;
    ctx.font = `${s}px ${font}`;
  }
  return s;
}

function scanlines(ctx, w, h, a = 0.18) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
}

// ECG shapes per Chrysalis stage (0 clean, 1 exposed, 2 turning, 3 turned)
export function ecgValue(stage, t) {
  const beat = (x, period) => {
    const p = (x % period) / period;
    if (p < 0.04) return Math.sin((p / 0.04) * Math.PI) * 0.12; // P
    if (p > 0.1 && p < 0.12) return -0.15;
    if (p >= 0.12 && p < 0.15) return 1.0 - Math.abs(p - 0.135) * 60; // QRS spike
    if (p >= 0.15 && p < 0.17) return -0.25;
    if (p > 0.3 && p < 0.42) return Math.sin(((p - 0.3) / 0.12) * Math.PI) * 0.22; // T
    return 0;
  };
  if (stage === 0) return beat(t, 0.86);
  if (stage === 1) return beat(t, 0.4) * 0.85;
  if (stage === 2) {
    const k = Math.floor(t / 0.7);
    const off = (Math.sin(k * 12.9898) * 43758.5453) % 1;
    return beat(t + Math.abs(off) * 0.3, 0.7) + beat(t + 0.12, 0.7) * 0.7;
  }
  // turned: flat with noise, one huge spike every ~3s
  const p = t % 3.1;
  return (p > 1.5 && p < 1.58 ? Math.sin(((p - 1.5) / 0.08) * Math.PI) * 1.3 : 0) + (Math.random() - 0.5) * 0.03;
}

export function drawEcg(ctx, w, h, stage, time, color = "#4dff88", label) {
  ctx.fillStyle = "#020a06";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(77,255,136,0.12)";
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += w / 12) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += h / 6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  const span = 3.2; // seconds across the screen
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, h / 60);
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  const N = 720; // enough samples that every QRS spike lands at full height
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * w;
    const tt = time - span + (i / N) * span;
    const y = h * 0.6 - ecgValue(stage, tt) * h * 0.38;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (label) {
    ctx.fillStyle = color;
    ctx.font = `${Math.round(h / 9)}px ${MONO}`;
    ctx.fillText(label, w * 0.04, h * 0.14);
  }
  scanlines(ctx, w, h, 0.15);
}

export function drawWave(ctx, w, h, target, live, time) {
  ctx.fillStyle = "#01060c";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(90,180,255,0.18)";
  ctx.lineWidth = 1;
  ctx.font = `${Math.round(h / 22)}px ${MONO}`;
  ctx.fillStyle = "rgba(120,200,255,0.55)";
  for (let k = 0; k <= 10; k++) {
    const y = h / 2 - (k / 10) * (h * 0.42);
    const y2 = h / 2 + (k / 10) * (h * 0.42);
    // the line the target peaks on is brighter, so the Observer can call out an exact number
    const onPeak = target && target.a === k * 10;
    ctx.strokeStyle = onPeak ? "rgba(54,227,255,0.55)" : k % 5 === 0 ? "rgba(90,180,255,0.3)" : "rgba(90,180,255,0.14)";
    ctx.beginPath(); ctx.moveTo(w * 0.06, y); ctx.lineTo(w, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.06, y2); ctx.lineTo(w, y2); ctx.stroke();
    ctx.fillStyle = onPeak ? "#9ff3ff" : "rgba(120,200,255,0.55)";
    if (k) ctx.fillText(`${k * 10}`, 4, y + 6);
  }
  const plot = (wv, color, width) => {
    if (!wv) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    for (let i = 0; i <= 300; i++) {
      const x = w * 0.06 + (i / 300) * w * 0.94;
      const ph = (wv.p * Math.PI) / 180;
      const y = h / 2 - Math.sin((i / 300) * Math.PI * 2 * wv.f + ph) * (wv.a / 100) * h * 0.42;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  };
  plot(target, "#36e3ff", Math.max(3, h / 70));
  if (live) plot(live, "rgba(255,150,40,0.95)", Math.max(2, h / 110));
  const synced = live && target && live.f === target.f && live.a === target.a && live.p === target.p;
  ctx.fillStyle = synced ? "#5dff9a" : (Math.floor(time * 2) % 2 ? "#ff5a3c" : "#7a2014");
  ctx.font = `${Math.round(h / 14)}px ${MONO}`;
  ctx.fillText(synced ? "SYNC ✓ · LOCK IT" : "OUT OF PHASE", w * 0.08, h * 0.1);
  scanlines(ctx, w, h, 0.12);
}

function drawGauge(ctx, w, h, value) {
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.46;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#e9e6d8";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#222";
  ctx.lineWidth = r * 0.04;
  ctx.stroke();
  const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
  // red/green arcs
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = "#c62a1a"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, a0, a0 + (a1 - a0) * 0.2); ctx.stroke();
  ctx.strokeStyle = "#2d8f3e"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, a0 + (a1 - a0) * 0.4, a0 + (a1 - a0) * 0.6); ctx.stroke();
  ctx.strokeStyle = "#c62a1a"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, a0 + (a1 - a0) * 0.8, a1); ctx.stroke();
  ctx.fillStyle = "#111";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${Math.round(r * 0.26)}px ${MONO}`;
  for (let k = -2; k <= 2; k++) {
    const a = a0 + ((k + 2) / 4) * (a1 - a0);
    ctx.fillText(k > 0 ? `+${k}` : `${k}`, cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52);
  }
  if (value == null) {
    // fogged glass: unreadable for non-inspectors
    ctx.fillStyle = "rgba(160,160,150,0.85)";
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#555";
    ctx.font = `${Math.round(r * 0.2)}px ${MONO}`;
    ctx.fillText("FOGGED", cx, cy);
  } else {
    const a = a0 + ((value + 2) / 4) * (a1 - a0);
    ctx.strokeStyle = "#b3120a";
    ctx.lineWidth = r * 0.07;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); ctx.stroke();
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2); ctx.fill();
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

export function drawStatic(ctx, w, h, text) {
  const img = ctx.createImageData(Math.ceil(w / 4), Math.ceil(h / 4));
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 90;
    img.data[i] = v; img.data[i + 1] = v * 1.05; img.data[i + 2] = v * 1.1; img.data[i + 3] = 255;
  }
  const tmp = drawStatic._c || (drawStatic._c = document.createElement("canvas"));
  tmp.width = img.width; tmp.height = img.height;
  tmp.getContext("2d").putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0, w, h);
  if (text) {
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, h * 0.4, w, h * 0.2);
    ctx.fillStyle = "#9fd";
    ctx.textAlign = "center";
    fitText(ctx, text, w * 0.9, h * 0.1, MONO);
    ctx.fillText(text, w / 2, h * 0.53);
    ctx.textAlign = "left";
  }
}

export function drawDecal(ctx, w, h, d, time, live) {
  switch (d.kind) {
    case "label": {
      ctx.clearRect(0, 0, w, h);
      if (!d.text) return;
      ctx.fillStyle = "rgba(10,10,10,0.92)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold ${Math.round(h * (d.big ? 0.8 : 0.85))}px ${MONO}`;
      ctx.fillText(d.text, w / 2, h * 0.55);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      return;
    }
    case "smudge": {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(40,50,90,0.22)";
      ctx.lineCap = "round";
      for (let i = 0; i < 14; i++) {
        ctx.lineWidth = h * (0.02 + ((i * 37) % 7) * 0.006);
        const y = h * (0.12 + (i / 14) * 0.8);
        ctx.beginPath();
        ctx.moveTo(w * 0.08, y);
        ctx.bezierCurveTo(w * 0.3, y - h * 0.06, w * 0.6, y + h * 0.06, w * (0.5 + ((i * 13) % 5) * 0.09), y);
        ctx.stroke();
      }
      return;
    }
    case "board": {
      ctx.clearRect(0, 0, w, h);
      const cols = d.columns || 1;
      const lines = d.lines || [];
      const perCol = Math.ceil(lines.length / cols);
      const pad = w * 0.04;
      const titleH = d.title ? h * 0.13 : 0;
      if (d.dark) {
        // pinned paper cards on cork
        ctx.fillStyle = "rgba(235,230,215,0.96)";
        ctx.fillRect(pad * 0.5, pad * 0.5, w - pad, h - pad);
      }
      const ink = d.dark ? "#111" : d.hand ? "#7a1010" : "#13246b";
      ctx.fillStyle = ink;
      const font = d.hand ? HAND : MONO;
      if (d.title) {
        ctx.font = `bold ${Math.round(titleH * 0.6)}px ${font}`;
        ctx.fillText(d.title, pad, titleH * 0.8);
      }
      const lh = (h - titleH - pad) / Math.max(perCol, 1);
      const size = Math.min(lh * 0.72, h * 0.12);
      for (let c = 0; c < cols; c++) {
        for (let i = 0; i < perCol; i++) {
          const line = lines[c * perCol + i];
          if (line == null) continue;
          ctx.font = `${Math.round(size)}px ${font}`;
          fitText(ctx, line, w / cols - pad * 1.5, size, font);
          ctx.fillText(line, pad + (c * w) / cols, titleH + lh * (i + 0.8));
        }
      }
      return;
    }
    case "uv": {
      ctx.clearRect(0, 0, w, h);
      const flick = 0.85 + Math.sin(time * 7) * 0.05 + Math.random() * 0.05;
      ctx.textAlign = "center";
      ctx.shadowColor = "#b26bff";
      ctx.shadowBlur = h * 0.05;
      const lines = d.lines || [];
      lines.forEach((ln, i) => {
        const size = i === 1 ? h * 0.2 : h * 0.1;
        ctx.font = `bold ${Math.round(size)}px ${HAND}`;
        fitText(ctx, ln, w * 0.92, size, HAND);
        ctx.fillStyle = `rgba(${i === 1 ? "215,170,255" : "180,120,255"},${flick})`;
        ctx.fillText(ln, w / 2, h * (0.25 + i * 0.3));
      });
      ctx.shadowBlur = 0;
      ctx.textAlign = "left";
      return;
    }
    case "gauge":
      return drawGauge(ctx, w, h, d.value);
    case "screen": {
      ctx.fillStyle = "#021108";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#62ff9b";
      ctx.shadowColor = "#62ff9b";
      ctx.shadowBlur = 6;
      const lines = d.lines || [];
      const titleH = h * (d.big ? 0.2 : 0.11);
      ctx.font = `${Math.round(titleH * 0.7)}px ${MONO}`;
      ctx.fillText(d.title || "", w * 0.04, titleH * 0.85);
      const lh = (h - titleH * 1.3) / Math.max(lines.length, d.big ? 2 : 9);
      lines.forEach((ln, i) => {
        const s = fitText(ctx, ln, w * 0.92, lh * 0.75, MONO);
        ctx.font = `${s}px ${MONO}`;
        ctx.fillText(ln, w * 0.04, titleH * 1.3 + lh * (i + 0.75));
      });
      ctx.shadowBlur = 0;
      scanlines(ctx, w, h, 0.2);
      return;
    }
    case "locked": {
      ctx.fillStyle = "#0b0203";
      ctx.fillRect(0, 0, w, h);
      const on = Math.floor(time * 1.5) % 2 === 0;
      ctx.fillStyle = on ? "#ff3b2e" : "#6a120d";
      ctx.textAlign = "center";
      ctx.font = `bold ${Math.round(h * 0.16)}px ${MONO}`;
      fitText(ctx, "ENCRYPTED", w * 0.9, h * 0.16, MONO);
      ctx.fillText("ENCRYPTED", w / 2, h * 0.45);
      const sub = `${(d.role || "").toUpperCase()} ACCESS ONLY`;
      fitText(ctx, sub, w * 0.9, h * 0.09, MONO);
      ctx.fillText(sub, w / 2, h * 0.65);
      ctx.textAlign = "left";
      scanlines(ctx, w, h, 0.25);
      return;
    }
    case "noise":
      return drawStatic(ctx, w, h, d.text);
    case "ecg":
      return drawEcg(ctx, w, h, d.stage, time, "#4dff88", `BED ${d.bed}`);
    case "chart": {
      ctx.fillStyle = "#f2efe6";
      ctx.fillRect(0, 0, w, h);
      const items = d.items || [];
      const rowH = h / items.length;
      items.forEach((it, i) => {
        const y0 = i * rowH;
        ctx.strokeStyle = "#999";
        ctx.lineWidth = 1;
        ctx.strokeRect(w * 0.02, y0 + 2, w * 0.96, rowH - 4);
        ctx.strokeStyle = "#a01010";
        ctx.lineWidth = Math.max(2, rowH / 30);
        ctx.beginPath();
        for (let k = 0; k <= 120; k++) {
          const x = w * 0.04 + (k / 120) * w * 0.48;
          const y = y0 + rowH * 0.62 - ecgValue(it.stage, 1 + (k / 120) * 3.1 + (it.stage === 3 ? 0.5 : 0)) * rowH * 0.32;
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = "#111";
        ctx.font = `bold ${Math.round(rowH * 0.24)}px ${MONO}`;
        ctx.fillText(it.name, w * 0.56, y0 + rowH * 0.42);
        ctx.font = `bold ${Math.round(rowH * 0.3)}px ${MONO}`;
        ctx.fillText(`DOSE ${it.digit}`, w * 0.56, y0 + rowH * 0.82);
      });
      return;
    }
    case "wave":
      return drawWave(ctx, w, h, d.target, live?.wave, time);
    default:
      ctx.clearRect(0, 0, w, h);
  }
}
