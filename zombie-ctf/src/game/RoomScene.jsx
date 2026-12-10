import React, { useMemo, useRef, useState, useCallback, useEffect } from "react";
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
  const [open, setOpen] = useState(team.stage === "hold" && room.panels.breaker ? "breaker" : null);
  const [showHints, setShowHints] = useState(false);
  const [bearing, setBearing] = useState(0);
  const [showPeople, setShowPeople] = useState(false);
  const [showCarry, setShowCarry] = useState(false);
  const owed = (state.carrying || []).filter((c) => !c.done);
  const lastLook = useRef({ t: 0, yaw: 99, pitch: 99 });
  const nodeIds = layout ? Object.keys(layout.nodes) : [];
  const [nodeId, setNodeId] = useState(layout ? (layout.start && layout.nodes[layout.start] ? layout.start : nodeIds[0]) : null);
  const node = layout?.nodes[nodeId];
  const nodeRef = useRef(nodeId);

  const me = state.me.id;
  const myRoleObjs = room.roles.filter((r) => room.myRoles.includes(r.id));

  // Each viewpoint only shows what can actually be seen from there (worked out in Blender).
  const hotspots = useMemo(() => {
    if (!layout || !node) return [];
    const see = node.see?.hotspots;
    const inspect = Object.entries(room.panels)
      .filter(([id]) => layout.hotspots[id] && (!see || see.includes(id)))
      .map(([id, p]) => ({
        id,
        position: layout.hotspots[id].position,
        label: p.label + (p.kind === "locked" ? " 🔒" : ""),
        kind: "inspect",
        onTap: () => setOpen(id),
      }));
    const nav = (node.links || []).filter((l) => layout.nodes[l]).map((l) => {
      const [x, , z] = layout.nodes[l].position;
      return { id: `go_${l}`, position: [x, 0.12, z], label: layout.nodes[l].label || l, kind: "nav", onTap: () => setNodeId(l) };
    });
    return [...inspect, ...nav];
  }, [layout, node, room.panels]);

  const decals = useMemo(() => {
    const see = node?.see?.anchors;
    return see ? (room.decals || []).filter((d) => see.includes(d.anchor)) : room.decals;
  }, [node, room.decals]);

  const onLook = useCallback(({ yaw, pitch, bearing: b }) => {
    setBearing(Math.round(b));
    const L = lastLook.current;
    const t = performance.now();
    if (t - L.t > 350 && (Math.abs(yaw - L.yaw) > 0.05 || Math.abs(pitch - L.pitch) > 0.05)) {
      lastLook.current = { t, yaw, pitch };
      getSocket().emit("look", { yaw, pitch, node: nodeRef.current });
    }
  }, []);
  // tell the team at once when you walk somewhere else
  useEffect(() => {
    nodeRef.current = nodeId;
    const L = lastLook.current;
    getSocket().emit("look", { yaw: L.yaw === 99 ? 0 : L.yaw, pitch: L.pitch === 99 ? 0 : L.pitch, node: nodeId });
  }, [nodeId]);

  // entering the hold stage pops the breaker open (adjust state on prop change, no effect needed)
  const [seenStage, setSeenStage] = useState(team.stage);
  if (team.stage !== seenStage) {
    setSeenStage(team.stage);
    if (team.stage === "hold" && room.panels.breaker) setOpen("breaker");
  }

  // dev-only: window.__look("Staging chart") aims at a visible hotspot, window.__go("pharmacy") walks there
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__look = (label) => {
      const hs = hotspots.find((h) => h.label.replace(" 🔒", "") === label || h.id === label);
      if (hs) viewer.current?.lookAt(hs.position);
      return !!hs;
    };
    window.__go = (id) => (layout?.nodes[id] ? (setNodeId(id), true) : false);
  }, [hotspots, layout]);

  const placeOf = (id) => peerLooks?.current?.[id]?.node;
  const others = team.members.filter((m) => m.id !== me);
  const placeLabel = (id) => layout?.nodes[id]?.label || id;

  const enter = async () => {
    seenIntro.add(introKey);
    const ok = await requestMotionPermission();
    if (!ok && getControlMode() === "gyro") setControlMode("touch");
    setIntro(false);
    setTimeout(() => { if (getControlMode() === "gyro" && viewer.current && !viewer.current.hasGyro()) setControlMode("touch"); }, 2000);
  };

  if (!layout) return <div className="center-msg">Room {room.id} is missing its layout file.</div>;
  const nextHintIn = room.nextHintAt ? room.nextHintAt - now : null;
  // Server Core: once the code is in, the shortcut opens the breaker everyone must hold
  const answerHs = team.stage === "hold" && room.panels.breaker ? "breaker" : room.answer?.hotspot;

  return (
    <div className="tut-root room-root">
      <PanoramaViewer
        ref={viewer}
        nodes={layout.nodes}
        nodeId={nodeId}
        hotspots={intro ? [] : hotspots}
        anchors={layout.anchors}
        decals={decals}
        live={live}
        onLook={onLook}
        startYaw={layout.startYaw}
        tint={state.me.status === "zombie" ? 0.08 : 0}
      />

      {!intro && (
        <>
          <div className="room-top">
          <div className="hud-top">
            <div className="objective" style={{ borderColor: team.color + "66" }}>
              <span className="obj-kicker" style={{ color: team.color }}>{team.hive ? `${team.name} · ${room.title}` : `Team ${team.name} · Round ${state.round}`} · {fmtLeft(state.phaseEndsAt - now)}</span>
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
            {nodeIds.length > 1 && (
              <div className="places" role="tablist" aria-label="Places in this room">
                {nodeIds.map((id) => {
                  const here = others.filter((m) => placeOf(m.id) === id).length;
                  return (
                    <button key={id} role="tab" aria-selected={id === nodeId} className={`place${id === nodeId ? " on" : ""}`} onClick={() => setNodeId(id)}>
                      {placeLabel(id)}{here > 0 && <span className="place-n" style={{ background: team.color }}>{here}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="chip-row">
            {owed.length > 0 && (
              <button className="role-chip carry-chip" onClick={() => setShowCarry(true)} aria-label="Key digits you carry for other teams">
                🔑 {owed.map((c) => c.digit).join(" ")}
              </button>
            )}
            <button className="role-chip" onClick={() => setIntro(true)}>
              {myRoleObjs.map((r) => r.icon).join("")} {myRoleObjs.map((r) => r.name).join(" + ") || "Support"}
            </button>
            {answerHs && (
              <button className="role-chip go" onClick={() => setOpen(answerHs)}>⌨ {room.panels[answerHs]?.label}</button>
            )}
            <button className="role-chip" onClick={() => setShowPeople(true)} aria-label="People in this room">👥 {team.members.length}</button>
            <button className="role-chip" onClick={() => setShowHints(true)}>
              💡 {room.hints.length ? `Hints (${room.hints.length})` : nextHintIn > 0 ? `Hint in ${fmtLeft(nextHintIn)}` : "Hints"}
            </button>
            </div>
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
            <p className="muted small">Your info is useless alone. Find your teammates' info by talking. Tap glowing rings to inspect{nodeIds.length > 1 ? `. ${nodeIds.length} places in here: walk with the yellow floor arrows or the place buttons` : ""}.</p>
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

      {showCarry && (
        <div className="sheet-backdrop" onClick={() => setShowCarry(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <div className="sheet-kicker">Other teams need these from you</div>
            {owed.map((c) => (
              <div key={c.team + c.label} className="carry-row">
                <span className="carry-digit" style={{ color: c.color }}>{c.digit}</span>
                <div>
                  <b>Fragment {c.label} for team <span style={{ color: c.color }}>{c.team}</span></b>
                  <div className="muted small">Look for: {c.members.join(", ")}</div>
                </div>
              </div>
            ))}
            <p className="muted small">This stays here until they're through their door. If someone asks for your number, tap 🔑.</p>
            <button className="btn-ghost" onClick={() => setShowCarry(false)}>Close</button>
          </div>
        </div>
      )}
      {showPeople && (
        <div className="sheet-backdrop" onClick={() => setShowPeople(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <div className="sheet-kicker" style={{ color: team.color }}>{team.hive ? team.name : `Team ${team.name}`} · in this room</div>
            <div className="people">
              {team.members.map((m) => {
                const where = m.id === me ? nodeId : placeOf(m.id);
                return (
                  <div key={m.id} className={`person${m.online ? "" : " off"}`}>
                    <span className="person-dot" style={{ background: m.online ? team.color : "#555" }} />
                    <span className="person-name">{m.name}{m.id === me ? " (you)" : ""}</span>
                    <span className="person-role">{m.roles?.length ? m.roles.map((r) => `${r.icon} ${r.name}`).join(", ") : m.bot ? "bot" : "support"}</span>
                    <span className="person-where">{where ? `📍 ${placeLabel(where)}` : m.online ? "" : "offline"}</span>
                  </div>
                );
              })}
            </div>
            <button className="sheet-close" onClick={() => setShowPeople(false)}>Close</button>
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
