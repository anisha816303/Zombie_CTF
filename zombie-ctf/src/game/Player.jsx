import React, { useEffect, useState } from "react";
import { usePlayer, act, useNow, fmtLeft, stationClock } from "./net";
import WakeNote from "./WakeNote";
import RoomScene from "./RoomScene";
import Keypad from "../components/Tutorial/Keypad";
import SettingsSheet from "../components/Settings/SettingsSheet";
import "../components/Tutorial/TutorialRoom.css";
import "./game.css";
import { play, ambience, soundOn, setSound } from "./sfx";
import IntroFilm, { prefetchFilm } from "./IntroFilm";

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
    if (cur.notice && cur.notice !== p.notice && cur.noticeKind === "cured") return play("win");
    if (cur.phase === "ended" && p.phase !== "ended") return play(cur.result === "humans" ? "win" : "lose");
    if (cur.phase === "finale" && p.phase !== "finale") return play("finale");
    if (cur.outbreak && !p.outbreak) return play("outbreak");
    if (cur.voteResult && !p.voteResult) return play("scan");
    if (cur.phase === "round" && cur.round === p.round) {
      if (cur.stage !== p.stage && (cur.stage === "room" || cur.stage === "hold")) return play("door");
      if ((cur.stage === "solved" || cur.stage === "fed") && p.stage !== cur.stage) return play("solved");
    }
  });
}

export default function Player() {
  const P = usePlayer();
  const { state, status } = P;
  const [menu, setMenu] = useState(false);
  useSoundtrack(state);

  if (status === "idle" || (status === "error" && !state)) return <Join onJoin={P.login} error={P.error} waiting={P.errorCode === "unpaid" || P.errorCode === "closed"} initial={P.ticket} />;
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
  else if (state.phase === "round" && state.team.stage === "scent") screen = <HiveDoor state={state} />;
  else if (state.phase === "round" && state.team.stage === "fed") screen = <HiveFed state={state} />;
  else if (inRoom) screen = <RoomScene key={`${state.round}|${state.roomId}|${state.team?.solves || 0}`} state={state} peerLooks={P.peerLooks} live={P.live} onMenu={() => setMenu(true)} />;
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
      {state.me.status === "contained" && <span className="quar" title="Scanned and contained. You still help your hive team, but you can't bite and your hold doesn't count in the finale.">CONTAINED</span>}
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
        {waiting && <p className="muted small pulse">This opens by itself as soon as you can come in.</p>}
        <p className="muted small">You get your code when you register. It's activated at the check-in desk once you've paid.</p>
      </form>
      <a className="btn-ghost link-btn" href="#tutorial">▶ Training room (no ticket needed)</a>
      <a className="btn-ghost link-btn" href="#register">Register</a>
    </Shell>
  );
}

// ── lobby / briefing ───────────────────────────────────────────────────
function Lobby({ state }) {
  useEffect(() => prefetchFilm(), []);
  return (
    <Shell>
      <div className="card">
        <div className="kicker">Checked in</div>
        <h2>Welcome, {state.me.name}.</h2>
        <p>The night shift starts soon. While you wait, do the training: how to move, then how the night works.</p>
        <a className="btn-primary link-btn" href="#tutorial">▶ Training room</a>
        <a className="btn-ghost link-btn" href="#howto">▶ How the night works (4 min)</a>
        <p className="muted small">Come back to this page after training. The game starts on everyone's phone at once.</p>
      </div>
      <div className="card">
        <div className="kicker">{state.playerCount} on the station</div>
        <div className="names">{state.lobby?.names.map((n) => <span key={n}>{n}</span>)}</div>
      </div>
    </Shell>
  );
}

function Briefing({ state }) {
  // the opening film plays on every phone on the server clock; after it, the shared countdown to round 1
  const now = useNow(500);
  const film = state.film;
  const [out, setOut] = useState(null); // why this phone left the film: "ended" | "skipped" | "failed"
  const [solo, setSolo] = useState(false); // "Watch again": from the start, on this phone only
  const [read, setRead] = useState(false);
  const filmOver = !film || (now - state.phaseStartedAt) / 1000 - film.lead >= film.seconds;
  const left = state.phaseEndsAt ? Math.max(0, Math.ceil((state.phaseEndsAt - now) / 1000)) : null;
  if (film && (solo || (!out && !filmOver)))
    return <IntroFilm key={solo ? "solo" : "live"} film={film} startedAt={state.phaseStartedAt} solo={solo} onExit={(why) => { setSolo(false); setOut(why); if (why === "failed") setRead(true); }} />;
  return (
    <Shell className="briefing">
      <div className="kicker red">Transmission ended</div>
      {left != null ? (
        <div className="countdown">
          <div className="kicker">Round 1 starts in</div>
          <div className="count-big">{left}</div>
          <p className="small muted">Phone unlocked, sound up. Your team appears here when the timer hits zero.</p>
        </div>
      ) : <p className="muted pulse">Round 1 starts when the host says go.</p>}
      {film && out !== "failed" && <button className="btn-ghost" onClick={() => setSolo(true)}>▶ Watch the transmission again</button>}
      <button className="btn-ghost" onClick={() => setRead(!read)}>{read ? "Hide the briefing" : "Read the briefing"}</button>
      {read && state.briefing.map((l, i) => <p key={i} className="brief-line">{l}</p>)}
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
      {state.outbreak && (
        <div className="card hive-warn">
          <div className="kicker red">☣ The Hive is hunting{state.hiveActivity?.roundSolves ? ` · ${state.hiveActivity.roundSolves} hunt${state.hiveActivity.roundSolves > 1 ? "s" : ""} done this round` : ""}</div>
          <p className="small">Every room the Hive clears lets it mark someone whose team is still out here. Get through your room fast: a cleared room seals your team for the round. Don't say your door code where strangers can hear.</p>
        </div>
      )}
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
        {state.outbreak && <p className="small ok">🛡 Your team is sealed in: the Hive can't reach any of you for the rest of this round.</p>}
      </div>
      <div className="card">
        <div className="kicker">{left.length ? `${left.length} team${left.length > 1 ? "s" : ""} still working` : "Every team is through!"}</div>
        <TeamsBoard teams={state.teams} />
        {left.length === 0 && <p className="small muted pulse">Every team is through. The debrief opens on your phone in a few seconds.</p>}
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
          <p className="small">Anomalies detected: <b>{state.anomalies}</b>. From next round they hunt in the vents, in their own rooms, racing you. After every round you vote to scan one suspect.</p>
        </div>
      ) : (
        <div className="card">
          <div className="kicker">Round {state.round} complete</div>
          <p className="story">{state.reveal}</p>
        </div>
      )}
      {v && !v.result && (
        <div className="card vote">
          <div className="kicker red">Scan vote · {fmtLeft(v.endsAt - now)}</div>
          <p className="small">Who's infected? Who wasn't in any team? The most-voted person gets scanned. Turned this round: ARC-7 cures them. Infected longer: contained, no more bites. Clean: you waste ARC-7.</p>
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
        {state.phaseEndsAt
          ? <><div className="count-big small-count">{fmtLeft(state.phaseEndsAt - now)}</div><p className="muted small">until the next round starts on every phone. New teams, new strangers.</p></>
          : v && !v.result
            ? <p className="muted small">The next round starts after the vote. New teams next round.</p>
            : <p className="muted small">New teams next round. It starts when the host says go.</p>}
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
        {e.zombies.length ? e.zombies.map((z) => <p key={z.name}>{z.zero ? "☣☣ " : "☣ "}{z.name}{z.zero ? " · patient zero" : ""}{z.contained ? " · contained" : ""}</p>) : <p>Nobody turned. Lucky.</p>}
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
      {ping.digit != null && <p>Your digit for them: <span className="carry-digit" style={{ color: ping.color }}>{ping.digit}</span></p>}
    </div>
  );
}

function Notice({ n }) {
  return (
    <div className="notice-backdrop">
      <div className="notice">
        <div className={`kicker ${n.kind === "cured" ? "ok" : "red"}`}>{n.kind === "cured" ? "Cured" : n.kind === "bitten" ? "You've turned" : "You are infected"}</div>
        <div className="biohazard">{n.kind === "cured" ? "✚" : "☣"}</div>
        <p>{n.text}</p>
        {n.kind !== "cured" && <p className="small">Your goal now: stop the humans reaching 01:47 with enough hands on the breaker. Clear Hive rooms with your pack to earn bites. Don't get voted out.</p>}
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
            {state.carrying?.some((c) => !c.done) && (
              <div className="menu-carry">🔑 You carry: {state.carrying.filter((c) => !c.done).map((c) => <span key={c.team + c.label}><b style={{ color: c.color }}>{c.digit}</b> for {c.team} </span>)}</div>
            )}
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
  return (
    <div className="hive">
      <div className="sheet-kicker red">☣ The Hive</div>
      {hive.contained ? (
        <p className="sheet-text">You've been CONTAINED. You can still help your pack solve rooms, but you can't bite, and your hold won't count at 01:47.</p>
      ) : !hive.inHive ? (
        <p className="sheet-text">The vector is still settling. Keep playing with your team for now: next round you join the Hive.</p>
      ) : (
        <p className="sheet-text">{hive.intro}</p>
      )}
      <p className="small">Pack: {hive.pack.length ? hive.pack.map((z) => z.name + (z.contained ? " (contained)" : "")).join(", ") : "you're alone. For now."}</p>
      <p className="small muted">Hunts completed by the whole Hive: {hive.solves}</p>
      <BitePicker hive={hive} />
      <p className="muted small">In the finale your hold does nothing. Pretend anyway.</p>
    </div>
  );
}

// Bites are shared by the hive team. Targets: humans whose team hasn't cleared its room yet.
function BitePicker({ hive }) {
  const [msg, setMsg] = useState(null);
  const byTeam = {};
  for (const t of hive.targets || []) (byTeam[t.team] = byTeam[t.team] || { color: t.color, list: [] }).list.push(t);
  return (
    <div className="bite-box">
      {hive.bites > 0 && !hive.contained && (
        <>
          <div className="sheet-kicker red">{hive.bites} bite{hive.bites > 1 ? "s" : ""} ready</div>
          {hive.targets.length ? (
            <>
              <p className="small">Mark a human. They turn when the round ends, and nobody knows who did it. Teams that already cleared their room are out of reach.</p>
              {Object.entries(byTeam).map(([team, g]) => (
                <div key={team} className="bite-team">
                  <span className="chip" style={{ background: g.color + "33", color: g.color }}>{team}</span>
                  {g.list.map((t) => (
                    <button key={t.id} className="vote-item" onClick={async () => { const r = await act({ type: "bite", target: t.id }); setMsg(r.ok ? `${t.name} is marked. Wait for the round to end…` : r.error); }}>{t.name}</button>
                  ))}
                </div>
              ))}
            </>
          ) : <p className="small muted">Nobody left to reach: every team has sealed its room. Bites fade when the round ends.</p>}
        </>
      )}
      {hive.marked?.length > 0 && <p className="muted small">Marked by your pack: {hive.marked.join(", ")}</p>}
      {msg && <p className="ok">{msg}</p>}
    </div>
  );
}

// ── hive rounds ────────────────────────────────────────────────────────
function HiveDoor({ state }) {
  const t = state.team;
  const now = useNow(500);
  const locked = t.doorWrongUntil > now;
  return (
    <Shell className="hive-shell">
      <div className="round-head" style={{ borderColor: "#8bc34a" }}>
        <div className="kicker red">☣ {t.name} · hunt {t.solves + 1} · round ends in {fmtLeft(state.phaseEndsAt - now)}</div>
        <h2>{t.roomTitle}</h2>
        <p className="muted">{state.roomIntro}</p>
      </div>
      <div className="card team-card" style={{ borderColor: "#8bc34a" }}>
        <div className="kicker" style={{ color: "#8bc34a" }}>Your pack</div>
        <div className="names">{t.members.map((m) => <span key={m.id} className={m.id === state.me.id ? "me" : ""}>{m.name}</span>)}</div>
        <p className="muted small">Find each other quietly. The humans can't see this team.</p>
      </div>
      <div className="card">
        <div className="kicker">The hatch is rusted shut</div>
        {t.scent ? (
          <p className="small">Team <b style={{ color: t.scent.color }}>{t.scent.team}</b> ({t.scent.size} people) is out hunting for key fragments. Their door code opens this hatch too. Get close and listen{t.scent.stage !== "keys" ? ": they already said it, someone might remember" : ""}.</p>
        ) : <p className="small">No scent to follow.</p>}
        <p className="muted small">Or wait: it rusts open in <b>{fmtLeft(t.doorOpensAt - now)}</b>.</p>
        <Keypad length={3} title="Maintenance hatch" hint={locked ? "Jammed…" : `${t.scent?.team || "Their"} door code`}
          onSubmit={async (code) => { const r = await act({ type: "door", code }); return !!r.ok; }} />
      </div>
      {state.hive && <div className="card hive"><BitePicker hive={state.hive} /></div>}
    </Shell>
  );
}

function HiveFed({ state }) {
  const t = state.team;
  const now = useNow(500);
  return (
    <Shell className="hive-shell">
      <div className="card outbreak">
        <div className="kicker red">☣ Hunt complete · {t.roomTitle}</div>
        <p className="story">{state.reveal}</p>
        {t.nextAt && <p className="small muted">The next room opens in {fmtLeft(t.nextAt - now)}.</p>}
      </div>
      {state.hive && <div className="card hive"><BitePicker hive={state.hive} /></div>}
      <div className="card">
        <div className="kicker">The race</div>
        <TeamsBoard teams={state.teams} />
        <p className="small muted">✓ teams are sealed for this round. Bite the others before they get through.</p>
      </div>
    </Shell>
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
