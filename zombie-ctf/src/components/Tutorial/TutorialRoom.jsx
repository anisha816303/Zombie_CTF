import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PanoramaViewer from "../Panorama/PanoramaViewer";
import { getControlMode, setControlMode, requestMotionPermission, motionSupported } from "../Panorama/motion";
import SettingsSheet from "../Settings/SettingsSheet";
import AudioLog from "./AudioLog";
import Keypad from "./Keypad";
import Manual from "./Manual";
import layout from "../../rooms/tutorial.layout.json";
import "./TutorialRoom.css";

/*
  Training room — teaches every mechanic the real game uses, with no server:
    1. look around (gyro)          → find the red beacon
    2. tap to inspect              → terminal gives fragment A
    3. search                      → locker gives fragment B
    4. move between viewpoints     → floor arrow to the door
    5. listen to a damaged audio log → fragment C
    6. enter a key from fragments  → door opens
*/

const KEY = { A: "1", B: "4", C: "7" };

const OBJECTIVES = {
  look: "Look around. Find the flashing red beacon.",
  inspect: "Glowing rings can be inspected. Tap the terminal.",
  explore: "Two more key fragments are hidden in this room. Search.",
  move: "Tap the yellow floor marker to walk to the door.",
  listen: "A recorder is blinking on the desk. Listen to it.",
  keypad: "You have all 3 fragments. Unlock the door keypad.",
};

const NODES = {
  entry: { ...layout.nodes.entry },
  door: { ...layout.nodes.door },
};
const P = layout.hotspots;

export default function TutorialRoom({ onExit, startManual = false }) {
  const viewer = useRef(null);
  const [phase, setPhase] = useState(startManual ? "manual" : "intro"); // intro | play | done | manual
  const [step, setStep] = useState("look");
  const [nodeId, setNodeId] = useState("entry");
  const [frags, setFrags] = useState({ A: null, B: null, C: null });
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusId, setFocusId] = useState(null);
  const [lookProgress, setLookProgress] = useState(0);
  const toastTimer = useRef(null);

  const showToast = useCallback((text, ms = 2600) => {
    clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);

  const buzz = (p = 40) => navigator.vibrate?.(p);

  const gotFragment = (k) => {
    const next = { ...frags, [k]: KEY[k] };
    setFrags(next);
    buzz([40, 60, 40]);
    // advance the objective once the right fragments are in hand
    if (step === "explore" && next.A && next.B) setTimeout(() => setStep("move"), 900);
    if (step === "listen" && next.A && next.B && next.C) setStep("keypad");
  };

  // "look" step: hold the beacon in view for ~0.8 s
  useEffect(() => {
    if (phase !== "play" || step !== "look") return;
    if (focusId !== "beacon") return;
    const t0 = performance.now();
    let raf;
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / 800);
      setLookProgress(k);
      if (k >= 1) {
        buzz(60);
        showToast("Nice. That's how you look around.");
        setStep("inspect");
      } else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [focusId, step, phase, showToast]);

  const start = async () => {
    if (getControlMode() === "gyro") {
      const ok = await requestMotionPermission();
      if (!ok) {
        setControlMode("touch");
        showToast(motionSupported() ? "Motion access denied. Swipe to look around." : "No motion sensor here. Swipe to look around.", 3500);
      } else {
        // permission granted but some devices (laptops) never send readings
        setTimeout(() => {
          if (getControlMode() === "gyro" && !viewer.current?.hasGyro()) {
            setControlMode("touch");
            showToast("No motion sensor detected. Swipe to look around.", 3500);
          }
        }, 2000);
      }
    }
    setPhase("play");
  };

  const hotspots = useMemo(() => {
    const at = (s) => ["look", "inspect", "explore", "move", "listen", "keypad"].indexOf(step) >= ["look", "inspect", "explore", "move", "listen", "keypad"].indexOf(s);
    const list = [];
    if (nodeId === "entry") {
      list.push({
        id: "beacon",
        position: P.beacon.position,
        kind: step === "look" ? "focus" : "inspect",
        label: "Emergency beacon",
        onTap: () => step !== "look" && setSheet({ type: "beacon" }),
      });
      if (at("inspect")) list.push({ id: "terminal", position: P.terminal.position, label: "Terminal", onTap: () => setSheet({ type: "terminal" }) });
      if (at("explore")) {
        list.push({ id: "coldunit", position: P.coldunit.position, label: "ARC-7 storage", onTap: () => setSheet({ type: "coldunit" }) });
        list.push({ id: "locker", position: P.locker.position, label: "Locker 04", onTap: () => setSheet({ type: "locker" }) });
      }
      if (at("move"))
        list.push({
          id: "nav-door",
          kind: "nav",
          position: [NODES.door.position[0], 0.15, NODES.door.position[2]],
          label: "Walk to door",
          onTap: () => {
            setNodeId("door");
            if (step === "move") setStep("listen");
          },
        });
    } else {
      list.push({ id: "terminal", position: P.terminal.position, label: "Terminal", onTap: () => setSheet({ type: "terminal" }) });
      list.push({ id: "recorder", position: P.recorder.position, label: "Audio recorder", onTap: () => setSheet({ type: "recorder" }) });
      list.push({ id: "keypad", position: P.keypad.position, label: "Door keypad", onTap: () => setSheet({ type: "keypad" }) });
      list.push({
        id: "nav-entry",
        kind: "nav",
        position: [NODES.entry.position[0], 0.15, NODES.entry.position[2]],
        label: "Walk back",
        onTap: () => setNodeId("entry"),
      });
    }
    return list;
  }, [nodeId, step]);

  const fragCount = Object.values(frags).filter(Boolean).length;

  // dev-only: window.__look("Locker 04") points the camera at a hotspot (for testing on PC)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__look = (label) => {
      const hs = hotspots.find((h) => h.label === label || h.id === label);
      if (hs) viewer.current?.lookAt(hs.position);
      return !!hs;
    };
  }, [hotspots]);

  // ── sheets (the "inspect" pop-ups) ────────────────────────────────
  const renderSheet = () => {
    if (!sheet) return null;
    const close = () => setSheet(null);
    let body = null;
    switch (sheet.type) {
      case "beacon":
        body = (
          <>
            <div className="sheet-kicker">Emergency beacon</div>
            <p className="sheet-big">Active since 03:00.</p>
            <p>Wing C sealed. Nobody in, nobody out.</p>
          </>
        );
        break;
      case "terminal":
        body = (
          <>
            <div className="sheet-kicker">Terminal · Dr. E. Marsh</div>
            <div className="terminal-log">
              <div><span>01:47</span> DIRECTOR OVERRIDE USED</div>
              <div><span>01:47</span> ARC-7 COLD STORAGE → OFFLINE</div>
              <div><span>03:00</span> AIRBORNE AGENT · WING C</div>
            </div>
            {!frags.A ? (
              <FragmentReveal k="A" v={KEY.A} onTake={() => { gotFragment("A"); if (step === "inspect") setStep("explore"); close(); }} />
            ) : (
              <p className="muted">You already took fragment A.</p>
            )}
          </>
        );
        break;
      case "coldunit":
        body = (
          <>
            <div className="sheet-kicker">ARC-7 cold storage</div>
            <p className="sheet-big">3 vials are missing.</p>
            <p>Not every object holds a fragment. Some just tell the story. Keep looking.</p>
          </>
        );
        break;
      case "locker":
        body = (
          <>
            <div className="sheet-kicker">Locker 04 · R. Iyer</div>
            <p>A torn note is taped inside the door:</p>
            <div className="paper-note">"if they seal the bay, the door code starts 1-4…"</div>
            {!frags.B ? (
              <FragmentReveal k="B" v={KEY.B} onTake={() => { gotFragment("B"); close(); }} />
            ) : (
              <p className="muted">You already took fragment B.</p>
            )}
          </>
        );
        break;
      case "recorder":
        body = (
          <>
            <div className="sheet-kicker">Audio log · damaged</div>
            <p>The recording is corrupted. Listen closely. You can replay it.</p>
            <AudioLog src="/rooms/tutorial/marsh_log.mp3" />
            {!frags.C ? (
              <AnswerBox
                question="What is the LAST digit of the door code?"
                accept={["7", "seven"]}
                onCorrect={() => { gotFragment("C"); showToast("Fragment C recovered."); close(); }}
              />
            ) : (
              <p className="muted">You already recovered fragment C.</p>
            )}
          </>
        );
        break;
      case "keypad":
        body =
          fragCount < 3 ? (
            <>
              <div className="sheet-kicker">Door keypad</div>
              <p className="sheet-big">Key incomplete · {fragCount}/3</p>
              <p>Find every fragment first. In the real game, other teams hold the pieces you're missing.</p>
            </>
          ) : (
            <Keypad
              length={3}
              hint={`A · B · C  →  ${frags.A} · ${frags.B} · ${frags.C}`}
              onSubmit={(code) => {
                if (code === KEY.A + KEY.B + KEY.C) {
                  buzz([60, 80, 60, 80, 200]);
                  close();
                  setTimeout(() => setPhase("done"), 600);
                  return true;
                }
                buzz(200);
                return false;
              }}
            />
          );
        break;
      default:
        break;
    }
    return (
      <div className="sheet-backdrop" onClick={close}>
        <div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-grab" />
          {body}
          <button className="sheet-close" onClick={close}>Close</button>
        </div>
      </div>
    );
  };

  return (
    <div className="tut-root">
      <PanoramaViewer
        ref={viewer}
        nodes={NODES}
        nodeId={nodeId}
        hotspots={phase === "play" ? hotspots : []}
        onFocus={setFocusId}
        tint={phase === "intro" || phase === "manual" ? 0.35 : 0}
      />

      {phase === "play" && (
        <>
          <div className="hud-top">
            <div className="objective">
              <span className="obj-kicker">Objective</span>
              <span className="obj-text">{OBJECTIVES[step]}</span>
              {step === "look" && <span className="obj-bar" style={{ transform: `scaleX(${focusId === "beacon" ? lookProgress : 0})` }} />}
            </div>
            <button className="gear" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
            </button>
          </div>

          <div className="hud-bottom">
            {["A", "B", "C"].map((k) => (
              <div key={k} className={`frag-slot ${frags[k] ? "filled" : ""}`}>
                <span className="frag-k">{k}</span>
                <span className="frag-v">{frags[k] || "?"}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {toast && <div className="toast">{toast}</div>}

      {phase === "intro" && (
        <div className="tut-intro">
          <div className="intro-card">
            <div className="intro-kicker">Station 7-B · Induction</div>
            <h1>Training Room</h1>
            <div className="phone-anim" aria-hidden="true">
              <div className="phone-body" />
            </div>
            <p>Hold your phone up like a window.<br />Turn your body to look around.</p>
            <button className="btn-primary" onClick={start}>1 · Practise in a room <span className="intro-min">2 min</span></button>
            <button className="btn-primary alt" onClick={() => setPhase("manual")}>2 · How the night works <span className="intro-min">4 min</span></button>
            <p className="muted small intro-note">Do both before the game starts.</p>
            <button className="btn-ghost" onClick={onExit}>Back</button>
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="tut-intro done">
          <div className="intro-card">
            <div className="intro-kicker ok">Door unlocked</div>
            <h1>Training complete</h1>
            <ul className="learned">
              <li>Look around by moving your phone</li>
              <li>Tap glowing rings to inspect</li>
              <li>Tap floor markers to move</li>
              <li>Listen closely to damaged logs</li>
              <li>Combine fragments into a key</li>
            </ul>
            <p className="real-game">
              Now learn how the night actually plays: teams, keys, zombies, votes.
            </p>
            <button className="btn-primary" onClick={() => setPhase("manual")}>
              Next: How the night works ▶
            </button>
            <button className="btn-ghost" onClick={() => { setFrags({ A: null, B: null, C: null }); setStep("look"); setNodeId("entry"); setPhase("intro"); }}>
              Replay the room
            </button>
            <button className="btn-ghost" onClick={onExit}>Exit</button>
          </div>
        </div>
      )}

      {renderSheet()}

      {phase === "manual" && (
        <Manual
          onExit={onExit}
          onReplayRoom={() => { setFrags({ A: null, B: null, C: null }); setStep("look"); setNodeId("entry"); setPhase("intro"); }}
        />
      )}

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onRecenter={() => viewer.current?.recenter()}
        onExit={onExit}
      />
    </div>
  );
}

function FragmentReveal({ k, v, onTake }) {
  return (
    <div className="frag-reveal">
      <div className="frag-reveal-label">Key fragment {k}</div>
      <div className="frag-reveal-value">{v}</div>
      <button className="btn-primary" onClick={onTake}>Take fragment</button>
    </div>
  );
}

function AnswerBox({ question, accept, onCorrect }) {
  const [val, setVal] = useState("");
  const [err, setErr] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const v = val.trim().toLowerCase();
    if (!v) return setErr("Type what you heard first.");
    if (accept.includes(v)) onCorrect();
    else {
      setErr("That's not it. Listen again.");
      navigator.vibrate?.(150);
    }
  };
  return (
    <form className="answer-box" onSubmit={submit}>
      <label>{question}</label>
      <div className="answer-row">
        <input value={val} onChange={(e) => { setVal(e.target.value); setErr(""); }} inputMode="text" autoComplete="off" placeholder="…" />
        <button type="submit" className="btn-primary small">Submit</button>
      </div>
      {err && <div className="answer-err">{err}</div>}
    </form>
  );
}
