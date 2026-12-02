import React, { useEffect, useRef, useState } from "react";
import AudioLog from "../components/Tutorial/AudioLog";
import Keypad from "../components/Tutorial/Keypad";
import { drawEcg, drawWave } from "./decals";
import { act, useNow, pushWave } from "./net";

// Renders the sheet content for a tapped hotspot. `room` is the player's room view from the server.
export default function Panel({ panel, room, live, onSolved }) {
  if (!panel) return null;
  switch (panel.kind) {
    case "text":
      return (
        <div>
          <div className="sheet-kicker">{panel.title || panel.label}</div>
          <p className={panel.big ? "panel-big" : "sheet-text"} style={{ whiteSpace: "pre-line" }}>{panel.text}</p>
        </div>
      );
    case "note":
      return (
        <div>
          <div className="sheet-kicker">{panel.label}</div>
          <div className="paper-note" style={{ whiteSpace: "pre-line", textAlign: "left" }}>{panel.text}</div>
        </div>
      );
    case "locked":
      return (
        <div>
          <div className="sheet-kicker">{panel.label}</div>
          <p className="sheet-text">{panel.text}</p>
          <div className="who-box">
            <span className="who-k">Who can read this</span>
            <span className="who-role">{panel.roleName}</span>
            <span className="who-names">{panel.who?.length ? panel.who.join(", ") : "nobody in your team: ask the host"}</span>
          </div>
          <p className="muted">Go talk to them. That's the whole point.</p>
        </div>
      );
    case "table":
      return (
        <div>
          <div className="sheet-kicker">{panel.title}</div>
          <table className="data-table">
            {panel.head && <thead><tr>{panel.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>}
            <tbody>{panel.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
          {panel.extra && (
            <>
              <div className="sheet-kicker" style={{ marginTop: 14 }}>{panel.extraTitle}</div>
              <table className="data-table"><tbody>{panel.extra.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
            </>
          )}
        </div>
      );
    case "grid":
      return (
        <div>
          <div className="sheet-kicker">{panel.title}</div>
          <table className="data-table grid-table">
            <thead><tr><th />{panel.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {panel.rows.map((r, ri) => (
                <tr key={r}><th>{r}</th>{panel.cols.map((c, ci) => <td key={c} className="grid-cell">{panel.cells[ri * panel.cols.length + ci]}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "audio":
      return (
        <div>
          <div className="sheet-kicker">{panel.label} · damaged</div>
          <p className="sheet-text">{panel.text}</p>
          <AudioLog src={panel.src} fallback={panel.fallback} />
        </div>
      );
    case "keypad":
      return <AnswerKeypad panel={panel} room={room} onSolved={onSolved} />;
    case "ecg":
      return (
        <div>
          <div className="sheet-kicker">{panel.title}</div>
          <LiveCanvas draw={(g, w, h, t) => drawEcg(g, w, h, panel.stage, t)} />
          <p className="muted">Describe it to the Medic: fast? slow? doubled? flat?</p>
        </div>
      );
    case "chart":
      return (
        <div>
          <div className="sheet-kicker">Chrysalis staging chart</div>
          {panel.items.map((it) => (
            <div key={it.stage} className="chart-row">
              <LiveCanvas small draw={(g, w, h, t) => drawEcg(g, w, h, it.stage, t, "#ff6b5a")} />
              <div><b>{it.name}</b><br /><span className="muted">{it.desc}</span><br /><span className="dose">DOSE {it.digit}</span></div>
            </div>
          ))}
        </div>
      );
    case "wave":
      return (
        <div>
          <div className="sheet-kicker">{panel.title}</div>
          <LiveCanvas tall draw={(g, w, h, t) => drawWave(g, w, h, panel.target, live.current.wave, t)} />
          <p className="muted">Cyan is the target. Orange is the Operator's wave, live. Talk them onto it.</p>
        </div>
      );
    case "dials":
      return <Dials live={live} room={room} onSolved={onSolved} />;
    case "hold":
      return <BreakerHold room={room} />;
    default:
      return <p className="sheet-text">{panel.text || "Nothing useful here."}</p>;
  }
}

function LiveCanvas({ draw, small, tall }) {
  const ref = useRef(null);
  const drawRef = useRef(draw);
  useEffect(() => { drawRef.current = draw; });
  useEffect(() => {
    const c = ref.current;
    const g = c.getContext("2d");
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      drawRef.current(g, c.width, c.height, performance.now() / 1000);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} width={small ? 260 : 640} height={small ? 110 : tall ? 360 : 240} className={`live-canvas ${small ? "small" : ""}`} />;
}

function AnswerKeypad({ panel, room, onSolved }) {
  const now = useNow(300);
  const cooling = room?.wrongUntil && room.wrongUntil > now;
  return (
    <div>
      <p className="sheet-text">{panel.text}</p>
      <Keypad
        length={panel.length}
        title={panel.title}
        hint={cooling ? `Cooling down… ${Math.ceil((room.wrongUntil - now) / 1000)}s` : null}
        onSubmit={async (code) => {
          const r = await act({ type: "answer", answer: code });
          if (r.ok) setTimeout(() => onSolved?.(), 900);
          return !!r.ok;
        }}
      />
    </div>
  );
}

const FREQS = [1, 2, 3, 4, 5, 6];
function Dials({ live, room, onSolved }) {
  const [w, setW] = useState(room.wave || { f: 1, a: 50, p: 0 });
  const [msg, setMsg] = useState(null);
  const set = (k, v) => {
    const nw = { ...w, [k]: v };
    setW(nw);
    pushWave(live, nw);
  };
  const lock = async () => {
    const r = await act({ type: "answer", answer: w });
    if (r.ok) { setMsg("CARRIER LOCKED"); setTimeout(() => onSolved?.(), 900); }
    else setMsg(r.error || "Not in sync. The field rejects it.");
  };
  return (
    <div className="dials">
      <div className="sheet-kicker">Carrier dials · you can't see the target</div>
      <label>Frequency <b>{w.f}</b></label>
      <div className="seg">{FREQS.map((f) => <button key={f} className={w.f === f ? "on" : ""} onClick={() => set("f", f)}>{f}</button>)}</div>
      <label>Amplitude <b>{w.a}%</b></label>
      <input type="range" min="10" max="100" step="10" value={w.a} onChange={(e) => set("a", +e.target.value)} />
      <label>Phase <b>{w.p}°</b></label>
      <input type="range" min="0" max="315" step="45" value={w.p} onChange={(e) => set("p", +e.target.value)} />
      <button className="btn-primary" onClick={lock}>LOCK CARRIER</button>
      {msg && <p className="muted" style={{ textAlign: "center" }}>{msg}</p>}
    </div>
  );
}

function BreakerHold({ room }) {
  const now = useNow(100);
  const hold = room?.hold;
  const down = (v) => act({ type: "hold", down: v });
  if (!hold) return <p className="sheet-text">The breaker is locked until the reversal code is entered on the override console.</p>;
  const prog = hold.since ? Math.min(1, (now - hold.since) / 3000) : 0;
  return (
    <div className="breaker">
      <div className="sheet-kicker">Master breaker · all hands</div>
      <p className="sheet-text">Everyone in your team presses and holds at the same time. Count down out loud: 3, 2, 1…</p>
      <button
        className={`hold-btn ${hold.me ? "held" : ""}`}
        onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ } down(true); }}
        onPointerUp={() => down(false)}
        onPointerCancel={() => down(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {hold.me ? "HOLDING…" : "PRESS & HOLD"}
      </button>
      <div className="hold-bar"><span style={{ transform: `scaleX(${prog})` }} /></div>
      <p className="muted">Holding: {hold.holding.length ? hold.holding.join(", ") : "nobody"} · needed: {hold.need.join(", ")}</p>
    </div>
  );
}
