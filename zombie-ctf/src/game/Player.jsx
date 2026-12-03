import React, { useEffect, useState } from "react";
import { usePlayer, act, useNow, fmtLeft, stationClock } from "./net";
import WakeNote from "./WakeNote";
import RoomScene from "./RoomScene";
import Keypad from "../components/Tutorial/Keypad";
import SettingsSheet from "../components/Settings/SettingsSheet";
import "../components/Tutorial/TutorialRoom.css";
import "./game.css";
import { play, ambience, soundOn, setSound } from "./sfx";

// Sound cues from state transitions (the phone hears what changed, never guesses).
function useSoundtrack(state) {
  const prev = React.useRef(null);
  const live = !!state && (state.phase === "round" || state.phase === "intermission" || state.phase === "finale");
  useEffect(() => { ambience(live); }, [live]);
  useEffect(() => () => ambience(false), []);
  useEffect(() => {
    if (!state) return;
    const p = prev.current;
    const cur = {
      phase: state.phase,
      stage: state.team?.stage,
      round: state.round,
      outbreak: !!state.outbreakNews,
      notice: state.notices?.[0]?.id,
      noticeKind: state.notices?.[0]?.kind,
      voteResult: !!state.vote?.result,
      result: state.ended?.result,
    };
    prev.current = cur;
    if (!p) return; // first state after (re)connect: stay quiet
    if (cur.notice && cur.notice !== p.notice && (cur.noticeKind === "infected" || cur.noticeKind === "bitten")) return play("infected");
    if (cur.phase === "ended" && p.phase !== "ended") return play(cur.result === "humans" ? "win" : "lose");
    if (cur.phase === "finale" && p.phase !== "finale") return play("finale");
    if (cur.outbreak && !p.outbreak) return play("outbreak");
    if (cur.voteResult && !p.voteResult) return play("scan");
    if (cur.phase === "round" && cur.round === p.round) {
      if (cur.stage !== p.stage && (cur.stage === "room" || cur.stage === "hold")) return play("door");
      if (cur.stage === "solved" && p.stage !== "solved") return play("solved");
    }
  });
}

export default function Player() {
  const P = usePlayer();
  const { state, status } = P;
  const [menu, setMenu] = useState(false);
  useSoundtrack(state);

  if (status === "idle" || (status === "error" && !state)) return <Join onJoin={P.login} error={P.error} waiting={P.errorCode === "unpaid"} initial={P.ticket} />;
  if (status === "kicked")
    return (
      <Shell>
        <div className="card">
          <h2>Signed in elsewhere</h2>
          <p>{P.error}</p>
          <button className="btn-primary" onClick={P.rejoin}>Use this phone instead</button>
        </div>
      </Shell>
    );
  if (!state) return <Shell><div className="card"><div className="pano-spinner" /><p className="muted">Connecting to Station 7-B…</p><WakeNote /></div></Shell>;

  let screen;
  const inRoom = state.phase === "round" && state.team && (state.team.stage === "room" || state.team.stage === "hold") && state.room;
  if (state.phase === "lobby") screen = <Lobby state={state} />;
  else if (state.phase === "briefing") screen = <Briefing state={state} />;
  else if (state.phase === "round" && !state.team) screen = <Shell><div className="card"><p>Joining the next team…</p></div></Shell>;
  else if (state.phase === "round" && state.team.stage === "keys") screen = <Keys state={state} />;
  else if (inRoom) screen = <RoomScene key={`${state.round}`} state={state} peerLooks={P.peerLooks} live={P.live} onMenu={() => setMenu(true)} />;
  else if (state.phase === "round") screen = <Solved state={state} />;
  else if (state.phase === "intermission") screen = <Intermission state={state} />;
  else if (state.phase === "finale") screen = <Finale state={state} />;
  else if (state.phase === "ended") screen = <Ended state={state} />;

  return (
    <>
      {screen}
      {!inRoom && <TopBar state={state} onMenu={() => setMenu(true)} />}
      {!P.connected && <div className="offline">Reconnecting…</div>}
      {P.ping && <PingToast ping={P.ping} onClose={P.clearPing} />}
      {state.notices?.[0] && <Notice n={state.notices[0]} />}
      {menu && <Menu state={state} onClose={() => setMenu(false)} onLogout={P.logout} />}
    </>
  );
}

function Shell({ children, className = "" }) {
  return <div className={`g-shell ${className}`}><div className="g-inner">{children}</div></div>;
}

function TopBar({ state, onMenu }) {
  const now = useNow(1000);
  return (
    <div className="topbar">
      <span className="clock">⏱ {stationClock(state.clockStart, now, state.phase)}</span>
      <span className="who">{state.me.name}</span>
      {state.me.status === "contained" && <span className="quar" title="Scanned and quarantined. You still help your team, but your hold doesn't count in the finale.">QUARANTINED</span>}
      {state.outbreak && <span className="anoms">☣ {state.anomalies}</span>}
      <button className="menu-btn" onClick={onMenu} aria-label="Menu">☰</button>
    </div>
  );
}

// ── join ───────────────────────────────────────────────────────────────
function Join({ onJoin, error, waiting, initial }) {
  const [t, setT] = useState(initial || "");
  return (
    <Shell className="join">
      <div className="brand">
        <div className="brand-k">Station 7-B</div>
        <h1>ZOMBIE CTF</h1>
        <div className="brand-s">Project Chrysalis</div>
      </div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (t.trim()) onJoin(t); }}>
        <label className="lbl">Your ticket code</label>
        <input className="ticket-input" value={t} onChange={(e) => setT(e.target.value.toUpperCase())} placeholder="e.g. K7QH2M" autoCapitalize="characters" autoComplete="off" maxLength={9} />
        <button className="btn-primary" type="submit">Enter the station</button>
        {error && <p className="err">{error}</p>}
        {waiting && <p className="muted small pulse">Waiting for the desk… this opens by itself once you're checked in.</p>}
        <p className="muted small">You get your code when you register. It's activated at the check-in desk once you've paid.</p>
      </form>
      <a className="btn-ghost link-btn" href="#tutorial">▶ Training room (no ticket needed)</a>
    </Shell>
  );
}

// ── lobby / briefing ───────────────────────────────────────────────────
function Lobby({ state }) {
  return (
    <Shell>
      <div className="card">
        <div className="kicker">Checked in</div>
        <h2>Welcome, {state.me.name}.</h2>
        <p>The night shift starts soon. While you wait, learn the controls in the training room.</p>
        <a className="btn-primary link-btn" href="#tutorial">▶ Training room</a>
        <p className="muted small">Leave this page open after training. The game starts on everyone's phone at once.</p>
      </div>
      <div className="card">
        <div className="kicker">{state.playerCount} on the station</div>
        <div className="names">{state.lobby?.names.map((n) => <span key={n}>{n}</span>)}</div>
      </div>
    </Shell>
  );
}

function Briefing({ state }) {
  const [n, setN] = useState(1);
  useEffect(() => {
    if (n >= state.briefing.length) return;
    const t = setTimeout(() => setN(n + 1), 4200);
    return () => clearTimeout(t);
  }, [n, state.briefing.length]);
  return (
    <Shell className="briefing">
      <div className="kicker red">Incoming transmission</div>
      {state.briefing.slice(0, n).map((l, i) => <p key={i} className="brief-line">{l}</p>)}
      {n < state.briefing.length ? <button className="btn-ghost" onClick={() => setN(state.briefing.length)}>Skip</button> : <p className="muted">Look up at the big screen. Round 1 starts any moment.</p>}
    </Shell>
  );
}

// ── keys phase ─────────────────────────────────────────────────────────
function Keys({ state }) {
  const t = state.team;
  const [pinged, setPinged] = useState({});
  const now = useNow(500);
  const locked = t.doorWrongUntil > now;
  return (
    <Shell>
      <div className="round-head" style={{ borderColor: t.color }}>
        <div className="kicker">Round {state.round} of {state.totalRounds} · {fmtLeft(state.phaseEndsAt - now)}</div>
        <h2>{state.roomTitle}</h2>
        <p className="muted">{state.roomIntro}</p>
      </div>
      <div className="card team-card" style={{ borderColor: t.color }}>
        <div className="kicker" style={{ color: t.color }}>Your team: {t.name}</div>
        <div className="names">{t.members.map((m) => <span key={m.id} className={m.id === state.me.id ? "me" : ""}>{m.name}</span>)}</div>
        <p className="muted small">Find each other. Wave. Stand together.</p>
      </div>
      <div className="card">
        <div className="kicker">The door is sealed. Your key is in 3 pieces.</div>
        <p className="small">Each piece is held by someone in another team. Find them, ask for it.</p>
        {t.keys.map((k) => (
          <div key={k.label} className="frag-row">
            <span className="frag-letter">{k.label}</span>
            <div className="frag-info">
              <b>{k.holder}</b>
              {k.holderTeam && <span className="chip" style={{ background: k.holderColor + "33", color: k.holderColor }}>Team {k.holderTeam}</span>}
            </div>
            {k.digit != null ? <span className="frag-digit">{k.digit}</span> : (
              <button className="ping-btn" disabled={pinged[k.label] && now - pinged[k.label] < 15000}
                onClick={() => { act({ type: "ping", label: k.label }); setPinged({ ...pinged, [k.label]: now }); }}>
                {pinged[k.label] && now - pinged[k.label] < 15000 ? (k.holderBot ? "radioing…" : "pinged ✓") : "Ping"}
              </button>
            )}
          </div>
        ))}
        <p className="muted small">"Ping" buzzes their phone so they raise a hand.</p>
      </div>
      {state.carrying?.length > 0 && (
        <div className="card carry">
          <div className="kicker">You are carrying</div>
          {state.carrying.map((c) => (
            <div key={c.team + c.label} className={`carry-row ${c.done ? "done" : ""}`}>
              <span className="carry-digit" style={{ color: c.color }}>{c.digit}</span>
              <div>
                <b>Fragment {c.label} for team <span style={{ color: c.color }}>{c.team}</span></b>
                <div className="muted small">{c.done ? "They got in. Thanks!" : `Look for: ${c.members.join(", ")}`}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <Keypad length={3} title={`Team ${t.name} · door`} hint={locked ? "Keypad locked…" : "Fragments A, B, C in order"}
          onSubmit={async (code) => { const r = await act({ type: "door", code }); return !!r.ok; }} />
      </div>
    </Shell>
  );
}

// ── solved / intermission ──────────────────────────────────────────────
function TeamsBoard({ teams }) {
  return (
    <div className="teams-board">
      {teams?.map((t) => (
        <span key={t.id} className={`tchip st-${t.stage}`} style={{ borderColor: t.color, color: t.color }}>
          {t.name} {t.stage === "solved" ? "✓" : t.stage === "keys" ? "🔑" : "…"}
        </span>
      ))}
    </div>
  );
}

function Solved({ state }) {
  const left = state.teams.filter((t) => t.stage !== "solved");
  return (
    <Shell>
      <div className="card ok-card">
        <div className="kicker ok">Room cleared · {state.roomTitle}</div>
        <p className="story">{state.reveal}</p>
      </div>
      <div className="card">
        <div className="kicker">{left.length ? `${left.length} team${left.length > 1 ? "s" : ""} still working` : "Every team is through!"}</div>
        <TeamsBoard teams={state.teams} />
        {left.length === 0 && <p className="small muted pulse">Station debrief in a few seconds. Look up at the big screen.</p>}
        {left.length > 0 && <p className="small">Go help them. Teach the <b>method</b>: their answer is different from yours, so shouting yours won't work. Their door keys might be in your pocket too.</p>}
      </div>
      {state.carrying?.some((c) => !c.done) && (
        <div className="card carry">
          <div className="kicker">Still carrying</div>
          {state.carrying.filter((c) => !c.done).map((c) => <p key={c.team} className="small">Fragment {c.label} = <b>{c.digit}</b> for team <b style={{ color: c.color }}>{c.team}</b> ({c.members.join(", ")})</p>)}
        </div>
      )}
    </Shell>
  );
}

function Intermission({ state }) {
  const now = useNow(500);
  const v = state.vote;
  const [q, setQ] = useState("");
  return (
    <Shell>
      {state.outbreakNews ? (
        <div className="card outbreak">
          <div className="kicker red">☣ {state.outbreakNews.title}</div>
          <p className="story">{state.outbreakNews.text}</p>
          <p className="small">Anomalies detected: <b>{state.anomalies}</b>. From now on, vote between rounds to quarantine suspects.</p>
        </div>
      ) : (
        <div className="card">
          <div className="kicker">Round {state.round} complete</div>
          <p className="story">{state.reveal}</p>
        </div>
      )}
      {v && !v.result && (
        <div className="card vote">
          <div className="kicker red">Quarantine vote · {fmtLeft(v.endsAt - now)}</div>
          <p className="small">Who's infected? The most-voted person gets scanned. Infected: quarantined, can't bite. Clean: you waste ARC-7.</p>
          <input className="search" placeholder="Search names…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="vote-list">
            {v.candidates.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.met - a.met).map((c) => (
              <button key={c.id} className={`vote-item ${v.myVote === c.id ? "on" : ""}`} onClick={() => act({ type: "vote", target: v.myVote === c.id ? null : c.id })}>
                {c.name}{c.met && <span className="met">teamed</span>}
              </button>
            ))}
          </div>
          <p className="muted small">{v.count} votes in. Change your mind any time before the timer ends.</p>
        </div>
      )}
      {v?.result && (
        <div className={`card ${v.result.infected ? "outbreak" : ""}`}>
          <div className="kicker">Scan result</div>
          <p className="story">{v.result.text}</p>
        </div>
      )}
      <div className="card">
        <div className="kicker">Next</div>
        <p>{state.nextRoom}</p>
        <p className="muted small">New teams next round. Wait for the host.</p>
      </div>
    </Shell>
  );
}

// ── finale + ending ────────────────────────────────────────────────────
function Finale({ state }) {
  const f = state.finale;
  const now = useNow(200);
  const down = (v) => act({ type: "hold", down: v });
  return (
    <Shell className="finale">
      <div className="kicker red">01:47 · The reversal · {fmtLeft(state.phaseEndsAt - now)}</div>
      <h2>Every survivor: hold the breaker.</h2>
      <p className="small">ARC-7 synthesis {Math.round(f.rate * 100)}%. The override needs <b>{f.required}</b> of {f.active} survivors holding at the same time for 3 seconds.{f.allHands ? " The hive is everywhere: every real survivor has to hold." : ""}</p>
      <button className={`hold-btn giant ${f.me ? "held" : ""}`}
        onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ } down(true); }}
        onPointerUp={() => down(false)} onPointerCancel={() => down(false)} onContextMenu={(e) => e.preventDefault()}>
        {f.me ? "HOLDING" : "HOLD"}
      </button>
      <div className="hold-count"><b>{f.holding}</b> / {f.required}</div>
      <div className="hold-bar"><span style={{ transform: `scaleX(${Math.min(1, f.holding / f.required)})` }} /></div>
      {f.okSince && <p className="ok big">STABILISING… keep holding!</p>}
      <p className="muted small">Not everyone holding counts. You know why.</p>
    </Shell>
  );
}

function Ended({ state }) {
  const e = state.ended;
  const meZ = state.me.status !== "human";
  return (
    <Shell className={e.result === "humans" ? "end-h" : "end-z"}>
      <div className="kicker">{e.result === "humans" ? "Humans win" : "The Hive wins"}</div>
      <h1 className="end-title">{e.title}</h1>
      <p className="story">{e.text}</p>
      <div className="card">
        <div className="kicker">You were</div>
        <h2>{meZ ? (state.me.patientZero ? "☣ Patient zero" : "☣ Infected") : "Human"}</h2>
      </div>
      <div className="card">
        <div className="kicker">The infected</div>
        {e.zombies.length ? e.zombies.map((z) => <p key={z.name}>{z.zero ? "☣☣ " : "☣ "}{z.name}{z.zero ? " · patient zero" : ""}{z.contained ? " · quarantined" : ""}</p>) : <p>Nobody turned. Lucky.</p>}
        <p className="muted small">{e.humans} humans survived · {e.solved}/{e.possible} rooms cleared across all teams.</p>
      </div>
      <p className="muted">Thanks for playing. Now go find the people you met tonight.</p>
    </Shell>
  );
}

// ── overlays ───────────────────────────────────────────────────────────
function PingToast({ ping, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 12000); return () => clearTimeout(t); }, [ping, onClose]);
  return (
    <div className="ping-toast" style={{ borderColor: ping.color }} onClick={onClose}>
      <div className="kicker" style={{ color: ping.color }}>Team {ping.team} is looking for you</div>
      <p><b>{ping.from}</b> needs fragment <b>{ping.label}</b>. Raise your hand! 🙋</p>
    </div>
  );
}

function Notice({ n }) {
  return (
    <div className="notice-backdrop">
      <div className="notice">
        <div className="kicker red">{n.kind === "bitten" ? "You've been bitten" : "You are infected"}</div>
        <div className="biohazard">☣</div>
        <p>{n.text}</p>
        <p className="small">Your goal now: stop the humans reaching 01:47 with enough hands on the breaker. Complete hunger tasks in the ☰ menu (“Bio-monitor”) to earn bites.</p>
        <button className="btn-primary" onClick={() => act({ type: "ack", id: n.id })}>I understand. Hide this.</button>
      </div>
    </div>
  );
}

function SoundToggle() {
  const [on, setOn] = useState(soundOn());
  return <button onClick={() => { setSound(!on); setOn(!on); }}>{on ? "🔊 Sound: on" : "🔇 Sound: off"}</button>;
}

function Menu({ state, onClose, onLogout }) {
  const [view, setView] = useState(null);
  const [settings, setSettings] = useState(false);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet tut-root-like" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        {!view && (
          <div className="menu-list">
            <div className="sheet-kicker">{state.me.name}</div>
            <button onClick={() => setView("bio")}>🫀 Bio-monitor</button>
            <button onClick={() => setView("radio")}>📻 Station radio (story so far)</button>
            <button onClick={() => setSettings(true)}>⚙ Controls (swipe / gyro)</button>
            <SoundToggle />
            <a href="#tutorial">▶ Training room</a>
            <button className="danger" onClick={() => { if (confirm("Leave the game on this phone? You can rejoin with your ticket code.")) onLogout(); }}>Sign out</button>
          </div>
        )}
        {view === "bio" && (state.hive ? <Hive hive={state.hive} /> : (
          <div>
            <div className="sheet-kicker">Bio-monitor</div>
            <p className="panel-big">Vitals nominal.</p>
            <p className="sheet-text">No trace of the Chrysalis vector in your blood. Yet.</p>
          </div>
        ))}
        {view === "radio" && <Radio state={state} />}
        <button className="sheet-close" onClick={view ? () => setView(null) : onClose}>{view ? "Back" : "Close"}</button>
      </div>
      {settings && <SettingsSheet open onClose={() => setSettings(false)} />}
    </div>
  );
}

function Hive({ hive }) {
  const [ans, setAns] = useState("");
  const [msg, setMsg] = useState(null);
  const [target, setTarget] = useState("");
  return (
    <div className="hive">
      <div className="sheet-kicker red">☣ The Hive</div>
      <p className="small">Pack: {hive.pack.length ? hive.pack.join(", ") : "you're alone. For now."}</p>
      {hive.hiveBudget != null && <p className="small muted">Hive hunger this round: {hive.hiveLeft} of {hive.hiveBudget} bite{hive.hiveBudget > 1 ? "s" : ""} left for the whole pack. First come, first fed.</p>}
      {hive.task && !hive.task.done && (
        <form onSubmit={async (e) => { e.preventDefault(); const r = await act({ type: "task", answer: ans }); setMsg(r.ok ? "Fed. You have a bite." : "Wrong. Listen harder."); setAns(""); }}>
          <div className="sheet-kicker">Hunger task</div>
          <p className="sheet-text">{hive.task.text}</p>
          <div className="answer-row">
            <input inputMode="numeric" value={ans} onChange={(e) => setAns(e.target.value.replace(/\D/g, ""))} placeholder={hive.task.type === "door" ? "3 digits" : "1 digit"} />
            <button className="btn-primary small" type="submit">Feed</button>
          </div>
        </form>
      )}
      {hive.task?.done && <p className="ok">Hunger task done this round.</p>}
      {!hive.task && <p className="muted">Your hunger task arrives with the next round.</p>}
      {hive.bites > 0 && (
        <div>
          <div className="sheet-kicker">Bite ready</div>
          <p className="small">Choose a victim. They turn the next time their team gets something right, so nobody knows it was you.</p>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Pick a human…</option>
            {hive.targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button className="btn-primary" disabled={!target || hive.hiveLeft === 0} onClick={async () => { const r = await act({ type: "bite", target }); setMsg(r.ok ? "Marked. Wait for it…" : r.error); setTarget(""); }}>Bite</button>
        </div>
      )}
      {hive.pending.length > 0 && <p className="muted small">Marked: {hive.pending.join(", ")}</p>}
      {msg && <p className="ok">{msg}</p>}
      <p className="muted small">In the finale your hold does nothing. Pretend anyway.</p>
    </div>
  );
}

const RADIO = {
  1: "Marsh's lab: the ARC-7 precursor survived. “The vector mutated faster than any model predicted.”",
  2: "Sector B was producing Chrysalis in scaled quantities. Someone was manufacturing it.",
  3: "Marsh's token was cloned. The override came from the Director's terminal.",
  4: "ARC-7 works on early-stage infection. Stage three cannot come back.",
  5: "Every exit is wired to the Director's override. 01:47 tonight.",
  6: "Core 7 reversal code entered. Only the breakers remain.",
};
function Radio({ state }) {
  const done = state.phase === "intermission" || state.phase === "finale" || state.phase === "ended" ? state.round : Math.max(0, state.round - 1);
  return (
    <div>
      <div className="sheet-kicker">Station radio</div>
      {Array.from({ length: done }).map((_, i) => <p key={i} className="sheet-text">• {RADIO[i + 1]}</p>)}
      {!done && <p className="sheet-text">Static. Nothing recovered yet.</p>}
    </div>
  );
}
