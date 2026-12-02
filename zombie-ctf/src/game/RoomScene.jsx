import React, { useMemo, useRef, useState, useCallback } from "react";
import PanoramaViewer from "../components/Panorama/PanoramaViewer";
import { requestMotionPermission, setControlMode, getControlMode } from "../components/Panorama/motion";
import Panel from "./Panels";
import { getSocket, useNow, fmtLeft } from "./net";
import { getLayout } from "./layouts";


// show the role card once per room, even across reloads (but the "Enter room" tap is still needed for motion permission on iOS)
const seenIntro = {
  has: (k) => { try { return sessionStorage.getItem("zctf.intro") === k; } catch { return false; } },
  add: (k) => { try { sessionStorage.setItem("zctf.intro", k); } catch { /* private mode */ } },
};

export default function RoomScene({ state, peerLooks, live, onMenu }) {
  const room = state.room;
  const team = state.team;
  const layout = getLayout(room.id);
  const now = useNow(1000);
  const viewer = useRef(null);
  const introKey = `${state.round}|${room.id}`;
  const [intro, setIntro] = useState(seenIntro.has(introKey) ? "resume" : "full");
  const [open, setOpen] = useState(null);
  const [showHints, setShowHints] = useState(false);
  const [bearing, setBearing] = useState(0);
  const lastLook = useRef({ t: 0, yaw: 99, pitch: 99 });

  const me = state.me.id;
  const myRoleObjs = room.roles.filter((r) => room.myRoles.includes(r.id));

  const hotspots = useMemo(() => {
    if (!layout) return [];
    return Object.entries(room.panels)
      .filter(([id]) => layout.hotspots[id])
      .map(([id, p]) => ({
        id,
        position: layout.hotspots[id].position,
        label: p.label + (p.kind === "locked" ? " 🔒" : ""),
        kind: "inspect",
        onTap: () => setOpen(id),
      }));
  }, [layout, room.panels]);

  const avatars = useMemo(() => {
    if (!layout?.spots) return [];
    const others = team.members.filter((m) => m.id !== me);
    // spots are pre-chosen in Blender to avoid sight lines to clues; fill comfortable mid-distance ones first
    const spots = [...layout.spots].sort((a, b) => Math.abs(Math.hypot(a[0], a[2]) - 2.7) - Math.abs(Math.hypot(b[0], b[2]) - 2.7));
    return others.map((m, i) => ({ id: m.id, name: m.name.replace(" (bot)", ""), color: team.color, spot: spots[i % spots.length] }));
  }, [layout, team.members, team.color, me]);

  const onLook = useCallback(({ yaw, pitch, bearing: b }) => {
    setBearing(Math.round(b));
    const L = lastLook.current;
    const t = performance.now();
    if (t - L.t > 350 && (Math.abs(yaw - L.yaw) > 0.05 || Math.abs(pitch - L.pitch) > 0.05)) {
      lastLook.current = { t, yaw, pitch };
      getSocket().emit("look", { yaw, pitch });
    }
  }, []);

  const enter = async () => {
    seenIntro.add(introKey);
    const ok = await requestMotionPermission();
    if (!ok && getControlMode() === "gyro") setControlMode("touch");
    setIntro(false);
    setTimeout(() => { if (getControlMode() === "gyro" && viewer.current && !viewer.current.hasGyro()) setControlMode("touch"); }, 2000);
  };

  if (!layout) return <div className="center-msg">Room {room.id} is missing its layout file.</div>;
  const nextHintIn = room.nextHintAt ? room.nextHintAt - now : null;
  const answerHs = room.answer?.hotspot;

  return (
    <div className="tut-root room-root">
      <PanoramaViewer
        ref={viewer}
        nodes={layout.nodes}
        nodeId="main"
        hotspots={intro ? [] : hotspots}
        anchors={layout.anchors}
        decals={room.decals}
        live={live}
        avatars={avatars}
        peerLooks={peerLooks}
        onLook={onLook}
        startYaw={layout.startYaw}
        tint={state.me.status === "zombie" ? 0.08 : 0}
      />

      {!intro && (
        <>
          <div className="room-top">
          <div className="hud-top">
            <div className="objective" style={{ borderColor: team.color + "66" }}>
              <span className="obj-kicker" style={{ color: team.color }}>Team {team.name} · Round {state.round} · {fmtLeft(state.phaseEndsAt - now)}</span>
              <span className="obj-text">{team.stage === "hold" ? "Everyone: hold the MASTER BREAKER together!" : room.objective}</span>
            </div>
            <button className="gear" aria-label="Menu" onClick={onMenu}>☰</button>
          </div>
          {room.compass && (
            <div className="compass">
              <div className="compass-deg">{String(bearing).padStart(3, "0")}°</div>
              <div className="compass-tape">
                {Array.from({ length: 17 }).map((_, i) => {
                  const d = Math.round(bearing / 45) * 45 + (i - 8) * 45;
                  const norm = ((d % 360) + 360) % 360;
                  const lbl = { 0: "N", 90: "E", 180: "S", 270: "W" }[norm] ?? String(norm).padStart(3, "0");
                  return <span key={i} className={lbl.length === 1 ? "card" : ""} style={{ left: `calc(50% + ${(d - bearing) * 2.2}px)` }}>{lbl}</span>;
                })}
              </div>
            </div>
          )}
          {room.navInfo && <div className="nav-strip">🧭 {room.navInfo.join("  →  ")}</div>}
          </div>
          <div className="hud-bottom room-bottom">
            <button className="role-chip" onClick={() => setIntro(true)}>
              {myRoleObjs.map((r) => r.icon).join("")} {myRoleObjs.map((r) => r.name).join(" + ") || "Support"}
            </button>
            {answerHs && (
              <button className="role-chip go" onClick={() => setOpen(answerHs)}>⌨ {room.panels[answerHs]?.label}</button>
            )}
            <button className="role-chip" onClick={() => setShowHints(true)}>
              💡 {room.hints.length ? `Hints (${room.hints.length})` : nextHintIn > 0 ? `Hint in ${fmtLeft(nextHintIn)}` : "Hints"}
            </button>
          </div>
        </>
      )}

      {intro === "resume" && (
        <div className="tut-intro resume">
          <div className="intro-card">
            <div className="intro-kicker" style={{ color: team.color }}>Round {state.round} · {room.title}</div>
            <p>Reconnected. Your team is still in here.</p>
            <button className="btn-primary" onClick={enter}>Back into the room</button>
          </div>
        </div>
      )}
      {intro === "full" && (
        <div className="tut-intro">
          <div className="intro-card role-card">
            <div className="intro-kicker" style={{ color: team.color }}>Round {state.round} · {room.title}</div>
            <p className="room-intro">{room.intro}</p>
            <div className="your-role">
              <div className="role-icons">{myRoleObjs.map((r) => r.icon).join(" ")}</div>
              <div>
                <div className="role-k">Your role</div>
                <div className="role-n">{myRoleObjs.map((r) => r.name).join(" + ") || "Support: help everyone"}</div>
              </div>
            </div>
            {myRoleObjs.map((r) => <p key={r.id} className="role-blurb">{r.blurb}</p>)}
            <div className="team-roles">
              {team.members.filter((m) => m.id !== me).map((m) => (
                <div key={m.id} className="tm">
                  <span>{m.name}</span>
                  <span className="muted">{m.roles?.length ? m.roles.map((r) => `${r.icon} ${r.name}`).join(", ") : m.bot ? "bot" : "support"}</span>
                </div>
              ))}
            </div>
            <p className="muted small">Your info is useless alone. Find your teammates' info by talking. Tap glowing rings to inspect.</p>
            <button className="btn-primary" onClick={enter}>Enter room</button>
          </div>
        </div>
      )}

      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <Panel id={open} panel={room.panels[open]} room={room} live={live} onSolved={() => setOpen(null)} />
            <button className="sheet-close" onClick={() => setOpen(null)}>Close</button>
          </div>
        </div>
      )}

      {showHints && (
        <div className="sheet-backdrop" onClick={() => setShowHints(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <div className="sheet-kicker">Hints</div>
            {room.hints.length ? room.hints.map((h, i) => <p key={i} className="sheet-text">{i + 1}. {h}</p>) : <p className="sheet-text">No hints yet. The first unlocks {nextHintIn > 0 ? `in ${fmtLeft(nextHintIn)}` : "soon"}.</p>}
            {room.hints.length > 0 && room.hints.length < 2 && nextHintIn > 0 && <p className="muted">Next hint in {fmtLeft(nextHintIn)}.</p>}
            <p className="muted">Stuck? Ask another team how they did it. Explaining the method is allowed; your answer is different anyway.</p>
            <button className="sheet-close" onClick={() => setShowHints(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
