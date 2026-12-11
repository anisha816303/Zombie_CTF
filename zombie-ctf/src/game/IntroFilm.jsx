import React, { useEffect, useRef, useState } from "react";
import { serverNow } from "./net";

// The opening film (zombie-ctf/film/). Every phone plays it on the server clock, so the whole room hears the
// same line at the same moment: film time = (serverNow - phaseStartedAt) / 1000 - film.lead.
// A phone that taps late joins in mid-film; one that drifts is nudged back. "Watch again" plays it alone.

// eslint-disable-next-line react-refresh/only-export-components
export const FILM_SRC = "/intro/chrysalis.mp4";
let blobUrl = null;
let fetching = null;

// Download the whole film while people wait in the lobby, so 50 phones don't stream it at once on venue Wi-Fi.
// eslint-disable-next-line react-refresh/only-export-components
export function prefetchFilm(src = FILM_SRC) {
  if (blobUrl || fetching) return;
  fetching = fetch(src)
    .then((r) => (r.ok ? r.blob() : null))
    .then((b) => { if (b && b.size > 100000) blobUrl = URL.createObjectURL(b); })
    .catch(() => { fetching = null; });
}

// film: { src, poster, seconds, lead }; startedAt: when the briefing began (server ms); solo: play from 0, unsynced
export default function IntroFilm({ film, startedAt, solo = false, big = false, onExit }) {
  const vid = useRef(null);
  const soloStart = useRef(0);
  const [armed, setArmed] = useState(false); // the viewer tapped: sound is unlocked
  const [t, setT] = useState(() => filmTime());
  const [failed, setFailed] = useState(false);
  const src = useRef(blobUrl || film.src || FILM_SRC);

  function filmTime() {
    if (solo) return soloStart.current ? (Date.now() - soloStart.current) / 1000 : -1;
    return (serverNow() - startedAt) / 1000 - film.lead;
  }

  // keep the picture on the shared clock
  useEffect(() => {
    const tick = () => {
      const ft = filmTime();
      setT(ft);
      const v = vid.current;
      if (!v || !armed) return;
      if (ft < 0) { if (!v.paused) v.pause(); if (v.currentTime > 0.05) v.currentTime = 0; return; }
      if (ft >= film.seconds) { onExit?.("ended"); return; }
      const drift = v.currentTime - ft;
      if (v.paused || Math.abs(drift) > 0.45) {
        try { v.currentTime = ft; } catch { /* not seekable yet */ }
        if (v.paused) v.play().catch(() => setArmed(false));
        v.playbackRate = 1;
      } else {
        v.playbackRate = Math.abs(drift) > 0.08 ? (drift > 0 ? 0.96 : 1.04) : 1; // ease small drift away unheard
      }
    };
    tick();
    const i = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", tick); };
  }); // re-bind each render: cheap, and always sees the current state

  const arm = () => {
    const v = vid.current;
    if (!v) return;
    if (solo) soloStart.current = Date.now();
    v.muted = false;
    // play inside the tap so iOS unlocks sound for this element; the clock then pauses or seeks it
    v.play().then(() => {
      const ft = filmTime();
      if (ft < 0) { v.pause(); v.currentTime = 0; } else v.currentTime = ft;
    }).catch(() => {});
    setArmed(true);
  };

  // "Watch again" was itself a tap: start at once; if the browser refuses, the tick shows the tap overlay again
  useEffect(() => { if (solo) arm(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) {
    return (
      <div className="film film-fail">
        <p>The transmission didn't load on this phone.</p>
        <button className="btn-primary" onClick={() => onExit?.("failed")}>Read the briefing instead</button>
      </div>
    );
  }

  const waiting = t < 0;
  return (
    <div className={`film ${big ? "film-big" : ""}`}>
      <video ref={vid} src={src.current} poster={film.poster} playsInline preload="auto" muted={!armed}
        onError={() => setFailed(true)} onEnded={() => onExit?.("ended")} />
      {!armed && (
        <button className="film-tap" onClick={arm}>
          <span className="film-k">Incoming transmission</span>
          <span className="film-play">▶</span>
          <span className="film-go">{waiting ? "Tap to receive" : "Tap to join in"}</span>
          <span className="film-hint">{waiting ? `Starts on every phone in ${Math.ceil(-t)}` : "It's already playing on every phone"} · sound up</span>
        </button>
      )}
      {armed && waiting && <div className="film-wait"><span className="film-k">Transmission in</span><span className="film-n">{Math.ceil(-t)}</span><span className="film-hint">Sound up. Every phone plays it at once.</span></div>}
      {armed && !waiting && <button className="film-skip" onClick={() => onExit?.("skipped")}>Skip ›</button>}
    </div>
  );
}
