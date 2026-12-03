import React, { useEffect, useRef, useState } from "react";
import { duck } from "../../game/sfx";

// Plays a (deliberately damaged) audio log with a live waveform.
// `fallback`: text shown if the file can't load (venue Wi-Fi), so a puzzle never dead-ends.
export default function AudioLog({ src, fallback }) {
  const audio = useRef(null);
  const canvas = useRef(null);
  const ctxRef = useRef(null);
  const analyser = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [plays, setPlays] = useState(0);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const a = audio.current;
    const onTime = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
    const onEnd = () => setPlaying(false);
    a.addEventListener("timeupdate", onTime);
    const onErr = () => { setBroken(true); setPlaying(false); };
    a.addEventListener("ended", onEnd);
    a.addEventListener("error", onErr);
    return () => {
      a.removeEventListener("error", onErr);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnd);
      a.pause();
      ctxRef.current?.close();
    };
  }, []);
  useEffect(() => { duck(playing); return () => duck(false); }, [playing]);

  useEffect(() => {
    if (!playing) return;
    const c = canvas.current;
    const g = c.getContext("2d");
    const data = new Uint8Array(64);
    let raf;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const w = (c.width = c.clientWidth * 2), h = (c.height = c.clientHeight * 2);
      g.clearRect(0, 0, w, h);
      analyser.current?.getByteFrequencyData(data);
      const n = 40, bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = (data[i + 2] || 0) / 255;
        const bh = Math.max(3, v * h * 0.95 * (0.7 + Math.random() * 0.3));
        g.fillStyle = `rgba(143,255,217,${0.35 + v * 0.65})`;
        g.fillRect(i * bw + bw * 0.2, (h - bh) / 2, bw * 0.6, bh);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const toggle = () => {
    const a = audio.current;
    if (!ctxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        const srcNode = ctx.createMediaElementSource(a);
        const an = ctx.createAnalyser();
        an.fftSize = 128;
        srcNode.connect(an);
        an.connect(ctx.destination);
        ctxRef.current = ctx;
        analyser.current = an;
      }
    }
    ctxRef.current?.resume();
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      if (a.ended || a.currentTime >= a.duration - 0.05) a.currentTime = 0;
      a.play().catch(() => {});
      setPlaying(true);
      setPlays((p) => p + 1);
    }
  };

  return (
    <div className="audio-log">
      <audio ref={audio} src={src} preload="auto" />
      <button className={`audio-btn ${playing ? "on" : ""}`} onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
        {playing ? "❚❚" : "▶"}
      </button>
      <div className="audio-wave">
        <canvas ref={canvas} />
        <div className="audio-progress" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="audio-plays">{plays > 0 ? `×${plays}` : ""}</div>
      {broken && (
        <div className="audio-broken">
          The recording won't load on this connection. Transcript recovered instead:
          {fallback ? <b> {fallback}</b> : " ask the host to check the station server."}
        </div>
      )}
    </div>
  );
}
