import React, { useEffect, useState } from "react";
import { getSocket, emitAck, useNow, fmtLeft } from "../game/net";
import "../components/Tutorial/TutorialRoom.css";
import "../game/game.css";
import "./host.css";
import API_BASE_URL from "../config";
import WakeNote from "../game/WakeNote";

const TOKEN = "zctf.hostToken";
// the old version kept the plain host key in the browser: wipe it
try { localStorage.removeItem("zctf.hostKey"); } catch { /* ignore */ }

export default function Host() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [err, setErr] = useState(null);
  const [v, setV] = useState(null);
  const [tab, setTab] = useState("checkin");
  const [toast, setToast] = useState(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);

  useEffect(() => {
    const s = getSocket();
    const onHost = (d) => setV(d);
    const hello = () => {
      const t = localStorage.getItem(TOKEN);
      if (t) s.emit("host", { token: t }, (r) => { if (r?.ok) setAuthed(true); else { localStorage.removeItem(TOKEN); setAuthed(false); } });
    };
    s.on("host", onHost);
    s.on("connect", hello);
    if (s.connected) hello();
    return () => { s.off("host", onHost); s.off("connect", hello); };
  }, []);

  const login = async (e) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`${API_BASE_URL}/api/host/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
      const d = await r.json();
      if (!d.token) throw new Error(d.error || "Login failed");
      const a = await emitAck("host", { token: d.token });
      if (!a.ok) throw new Error(a.error || "Login failed");
      localStorage.setItem(TOKEN, d.token);
      setPassword(""); setAuthed(true);
    } catch (e2) {
      setErr(e2.message === "Failed to fetch" ? "Can't reach the server. It may be waking up: try again in 30 seconds." : e2.message);
    }
    setBusy(false);
  };
  const logout = () => { localStorage.removeItem(TOKEN); setAuthed(false); setV(null); window.location.reload(); };
  const H = async (msg) => {
    let r = await emitAck("hostAct", msg);
    if (r.error === "Not host" && localStorage.getItem(TOKEN)) {
      // socket reconnected without host rights (server restart, network blip): re-auth and retry once
      const a = await emitAck("host", { token: localStorage.getItem(TOKEN) });
      if (a.ok) r = await emitAck("hostAct", msg);
      else { localStorage.removeItem(TOKEN); setAuthed(false); setErr("Your login expired. Log in again."); return a; }
    }
    if (r.error) setToast("⚠ " + r.error);
    else if (msg.type === "walkin" && r.ticket) setToast(`Walk-in ticket: ${r.ticket}`);
    return r;
  };

  if (!authed)
    return (
      <div className="g-shell"><div className="g-inner">
        <h1>Host console</h1>
        <form className="card" onSubmit={login}>
          <label className="lbl">Host password</label>
          <input className="search" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn-primary" disabled={busy || !password}>{busy ? "Checking…" : "Unlock"}</button>
          {busy && <WakeNote after={4000} />}
          {err && <p className="err">{err}</p>}
        </form>
      </div></div>
    );
  if (!v) return <div className="g-shell"><div className="g-inner"><p>Loading…</p></div></div>;

  return (
    <div className="host">
      <header className="host-head">
        <b>HOST</b>
        <span>{v.phase.toUpperCase()}{v.round ? ` · R${v.round} ${v.roomTitle || ""}` : ""}</span>
        <span>{v.players.filter((p) => p.online).length}/{v.players.length} online</span>
        {v.outbreak && <span className="red">☣ {v.anomalies}</span>}
        <span className="muted">{v.store}</span>
        <button className="link" onClick={logout}>log out</button>
      </header>
      <nav className="host-tabs">
        {["events", "checkin", "game", "teams", "players", "log"].map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
      {toast && <div className="host-toast" onClick={() => setToast(null)}>{toast}</div>}
      <main className="host-main">
        <ModeBar v={v} H={H} goEvents={() => setTab("events")} />
        {tab === "events" && <Events v={v} H={H} />}
        {tab === "checkin" && <CheckIn v={v} H={H} goEvents={() => setTab("events")} />}
        {tab === "game" && <Game v={v} H={H} />}
        {tab === "teams" && <Teams v={v} H={H} />}
        {tab === "players" && <Players v={v} H={H} />}
        {tab === "log" && <Log v={v} />}
      </main>
    </div>
  );
}

function CheckIn({ v, H, goEvents }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(null);
  const [wName, setWName] = useState("");
  const [wPhone, setWPhone] = useState("");
  const norm = q.toLowerCase().replace(/[^a-z0-9]/g, "");
  const list = v.registrations.filter((r) => !norm || r.name.toLowerCase().replace(/[^a-z0-9]/g, "").includes(norm) || (r.phone || "").includes(norm) || r.ticket.toLowerCase().includes(norm));
  const paid = v.registrations.filter((r) => r.paid).length;
  const cur = v.events.find((e) => e.id === v.eventId);
  return (
    <div>
      <div className="row">
        <input className="search" placeholder="Search name / phone / ticket" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {cur
        ? <div className="event-chip">Tonight: {cur.label}</div>
        : !v.testMode && <p className="muted small"><button className="link" onClick={goEvents}>Pick tonight's event →</button></p>}
      <p className="muted small">{v.registrations.length} registered · {paid} paid{list.length > 80 ? ` · showing 80 of ${list.length}, search to narrow` : ""}</p>
      {shown && (
        <div className="big-ticket" onClick={() => setShown(null)}>
          <div>{shown.name}</div>
          <div className="code">{shown.ticket.slice(0, 3)}-{shown.ticket.slice(3)}</div>
          <div className="muted small">Show this to the player. Tap to close.</div>
        </div>
      )}
      <div className="reg-list">
        {list.slice(0, 80).map((r) => (
          <div key={r.ticket} className={`reg ${r.paid ? "paid" : ""}`}>
            <div className="reg-main" onClick={() => setShown(r)}>
              <b>{r.name}</b> {r.walkIn && <span className="tag">walk-in</span>}
              <div className="muted small">{r.phone || "—"} · <span className="mono">{r.ticket}</span></div>
            </div>
            <button className={r.paid ? "btn-paid" : "btn-unpaid"} onClick={async () => { const res = await H({ type: "paid", ticket: r.ticket, paid: !r.paid }); if (res.ok && !r.paid) setShown(r); }}>
              {r.paid ? "PAID ✓" : "Mark paid"}
            </button>
          </div>
        ))}
      </div>
      <form className="card" onSubmit={async (e) => { e.preventDefault(); const r = await H({ type: "walkin", name: wName, phone: wPhone }); if (r.ticket) { setShown({ name: wName, ticket: r.ticket }); setWName(""); setWPhone(""); } }}>
        <div className="kicker">Walk-in (paid now)</div>
        <input className="search" placeholder="Name" value={wName} onChange={(e) => setWName(e.target.value)} required />
        <input className="search" placeholder="Phone (optional)" value={wPhone} onChange={(e) => setWPhone(e.target.value)} />
        <button className="btn-primary">Create paid ticket</button>
      </form>
    </div>
  );
}

// What is running: nothing (nobody can join), test mode (any paid ticket joins) or one event. Always a way out.
function ModeBar({ v, H, goEvents }) {
  const cur = v.events.find((e) => e.id === v.eventId);
  const stop = () => {
    const msg = cur
      ? `End "${cur.label}"?\n\nThis empties the game (everyone in it is removed). Registrations are kept: press Run tonight to open it again.`
      : `End test mode?\n\nThis empties the game and deletes the ${v.registrations.length} test ticket(s). Nothing will be running afterwards.`;
    if (window.confirm(msg)) H({ type: "stopGame" });
  };
  if (cur) return (
    <div className="mode-bar live">
      <span>● <b>RUNNING</b> · {cur.label}</span>
      <button className="btn-ghost" onClick={stop}>End event</button>
    </div>
  );
  if (v.testMode) return (
    <div className="mode-bar test">
      <span>🧪 <b>TEST MODE</b> · any paid ticket can join</span>
      <button className="btn-primary" onClick={stop}>End test mode</button>
    </div>
  );
  return (
    <div className="mode-bar off">
      <span>○ <b>NOTHING RUNNING</b> · phones can't join yet</span>
      <span className="mode-acts">
        <button className="btn-ghost" onClick={goEvents}>Run an event…</button>
        <button className="btn-ghost" onClick={() => H({ type: "setEvent", id: null })}>🧪 Start test mode</button>
      </span>
    </div>
  );
}

// Events: the dates people sign up for. "Run tonight" points the game at one event (fresh game, only its tickets).
function Events({ v, H }) {
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("Game night");
  const [phoneReq, setPhoneReq] = useState(true);
  const [list, setList] = useState(null); // { ev, regs }
  const busyGame = v.phase !== "lobby" && v.phase !== "ended";

  const create = async (e) => {
    e.preventDefault();
    const r = await H({ type: "createEvent", date, title, phoneRequired: phoneReq });
    if (r.ok) { setDate(""); setTitle("Game night"); }
  };
  const run = (ev) => {
    const msg = ev
      ? `Run "${ev.label}" now?\n\nThis starts a FRESH game: everyone currently in the game is removed, and only tickets for this event can join.`
      : "Switch to test mode (no event)? This starts a fresh game and any paid ticket can join.";
    if (window.confirm(busyGame ? `A game is in progress!\n\n${msg}` : msg)) H({ type: "setEvent", id: ev ? ev.id : null });
  };
  const del = (ev) => {
    if (!ev.registered) { if (window.confirm(`Delete "${ev.label}"?`)) H({ type: "deleteEvent", id: ev.id }); return; }
    const typed = window.prompt(`"${ev.label}" has ${ev.registered} registrations (${ev.paid} paid).\n\nDeleting it also deletes all their tickets. This cannot be undone.\n\nType DELETE to confirm.`);
    if (typed && typed.trim().toUpperCase() === "DELETE") H({ type: "deleteEvent", id: ev.id, force: true });
  };
  const show = async (ev) => { const r = await H({ type: "eventRegs", id: ev.id }); if (r.ok) setList({ ev, regs: r.registrations }); };
  const csv = (ev, regs) => {
    const esc = (x) => `"${String(x ?? "").replace(/"/g, '""')}"`;
    const rows = [["Name", "Phone", "Ticket", "Paid", "Walk-in", "Registered"], ...regs.map((r) => [r.name, r.phone, r.ticket, r.paid ? "yes" : "no", r.walkIn ? "yes" : "", new Date(r.createdAt).toLocaleString("en-IN")])];
    const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `zombie-ctf-${ev.date}-${ev.title.replace(/[^a-z0-9]+/gi, "-")}.csv`;
    a.click();
  };

  return (
    <div>
      <form className="card" onSubmit={create}>
        <div className="kicker">New event</div>
        <label className="lbl">Date</label>
        <input className="search" type="date" value={date} min={v.today} onChange={(e) => setDate(e.target.value)} required />
        <label className="lbl">Name (shown on the sign-up page)</label>
        <input className="search" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
        <label className="set-row"><span>Phone number required</span><input type="checkbox" checked={phoneReq} onChange={(e) => setPhoneReq(e.target.checked)} /></label>
        <button className="btn-primary" disabled={!date}>Add event</button>
      </form>

      {!v.events.length && <p className="muted small">No events yet. Add one above and it appears on the sign-up page straight away.</p>}
      {v.events.map((ev) => {
        const past = ev.date < v.today;
        return (
          <div key={ev.id} className={`ev-row ${ev.id === v.eventId ? "current" : ""}`}>
            <div>
              <b>{ev.label}</b>
              {ev.id === v.eventId && <span className="ev-badge live">RUNNING TONIGHT</span>}
              {ev.listed ? <span className="ev-badge live">on sign-up page</span> : <span className="ev-badge off">{past ? "past" : "sign-ups closed"}</span>}
            </div>
            <div className="muted small">{ev.registered} registered · {ev.paid} paid · phone {ev.phoneRequired ? "required" : "optional"}</div>
            <div className="ev-actions">
              {ev.id !== v.eventId && <button className="btn-primary" onClick={() => run(ev)}>▶ Run tonight</button>}
              {!past && <button className="btn-ghost" onClick={() => H({ type: "updateEvent", id: ev.id, open: !ev.open })}>{ev.open ? "Close sign-ups" : "Open sign-ups"}</button>}
              <button className="btn-ghost" onClick={() => H({ type: "updateEvent", id: ev.id, phoneRequired: !ev.phoneRequired })}>Phone: make {ev.phoneRequired ? "optional" : "required"}</button>
              <button className="btn-ghost" onClick={() => show(ev)}>List / CSV</button>
              <button className="btn-ghost danger" onClick={() => del(ev)}>Delete</button>
            </div>
          </div>
        );
      })}
      {!v.testMode && <p className="small"><button className="btn-ghost" onClick={() => run(null)}>🧪 Start test mode</button></p>}

      {list && (
        <div className="card">
          <div className="kicker">{list.ev.label} · {list.regs.length} people</div>
          <button className="btn-ghost" onClick={() => csv(list.ev, list.regs)}>⬇ Download CSV</button>
          <button className="link" onClick={() => setList(null)}>close</button>
          {list.regs.map((r) => <div key={r.ticket} className="small">{r.paid ? "✓" : "·"} {r.name} · {r.phone || "—"} · <span className="mono">{r.ticket}</span></div>)}
        </div>
      )}
    </div>
  );
}

const NEXT_LABEL = { lobby: "▶ Start the opening film", briefing: "▶ Start round 1", round: "■ End round now", finale: "■ End finale" };

function Game({ v, H }) {
  const now = useNow(1000);
  let nextLabel = NEXT_LABEL[v.phase];
  if (v.phase === "intermission") nextLabel = v.vote && !v.vote.result ? "■ Close vote now" : v.round < v.totalRounds ? `▶ Start round ${v.round + 1}` : "▶ Start FINALE";
  const c = v.config;
  return (
    <div>
      <div className="card">
        <div className="kicker">Phase</div>
        <h2>{v.phase}{v.round ? ` · round ${v.round}/${v.totalRounds}` : ""}</h2>
        {v.phaseEndsAt && <p>Time left: <b>{fmtLeft(v.phaseEndsAt - now)}</b></p>}
        {v.vote && !v.vote.result && <p>Vote: {Object.keys(v.vote.votes).length} votes · {fmtLeft(v.vote.endsAt - now)}</p>}
        {v.vote?.result && <p>Vote result: {v.vote.result.text}</p>}
        {v.finale && <p>Finale: {v.finale.holding}/{v.finale.required} holding (of {v.finale.active})</p>}
        {v.result && <p>Result: <b>{v.result}</b></p>}
        <p className="muted small">Cure progress {v.solvedTotal}/{v.possibleTotal} rooms · scan penalty {Math.round(v.penalty * 100)}%</p>
        {nextLabel && <button className="btn-primary" onClick={() => H({ type: "next" })}>{nextLabel}</button>}
        <div className="row">
          {v.phaseEndsAt && <button className="btn-ghost" onClick={() => H({ type: "extend", minutes: 2 })}>+2 min</button>}
          <a className="btn-ghost link-btn" href="#screen" target="_blank" rel="noreferrer">Open projector screen</a>
        </div>
      </div>
      <div className="card">
        <div className="kicker">Bots (testing)</div>
        <p className="small muted">Bots fill teams, carry key fragments (they reveal them when pinged), solve their own rooms, vote and hold.</p>
        <div className="row">
          {[3, 8, 20].map((n) => <button key={n} className="btn-ghost" onClick={() => H({ type: "addBots", n })}>+{n} bots</button>)}
          <button className="btn-ghost" onClick={() => H({ type: "removeBots" })}>Remove bots</button>
        </div>
      </div>
      <div className="card">
        <div className="kicker">Settings</div>
        <Setting key={`teamSize-${c.teamSize}`} label="Team size" k="teamSize" v={c.teamSize} H={H} />
        <Setting key={`outbreakAfter-${c.outbreakAfter}`} label="Outbreak after round" k="outbreakAfter" v={c.outbreakAfter} H={H} />
        <Setting key={`roundMinutes-${c.roundMinutes}`} label="Round minutes" k="roundMinutes" v={c.roundMinutes} H={H} />
        <Setting key={`voteSeconds-${c.voteSeconds}`} label="Vote seconds" k="voteSeconds" v={c.voteSeconds} H={H} />
        <Setting key={`finaleSeconds-${c.finaleSeconds}`} label="Finale seconds" k="finaleSeconds" v={c.finaleSeconds} H={H} />
        <Setting key={`hiveDoorSeconds-${c.hiveDoorSeconds}`} label="Hive hatch auto-opens after (s)" k="hiveDoorSeconds" v={c.hiveDoorSeconds} H={H} />
        <Setting key={`botSpeed-${c.botSpeed}`} label="Bot speed ×" k="botSpeed" v={c.botSpeed} H={H} />
        <label className="set-row"><span>Phones run the show: auto-start round 1 after the opening film, and the next round after each break (no projector needed)</span><input type="checkbox" checked={c.autoStart} onChange={(e) => H({ type: "config", key: "autoStart", value: e.target.checked })} /></label>
        <Setting key={`breakSeconds-${c.breakSeconds}`} label="Break between rounds (s)" k="breakSeconds" v={c.breakSeconds} H={H} />
        <label className="set-row"><span>Auto-end round 20s after all teams solve</span><input type="checkbox" checked={c.autoAdvance} onChange={(e) => H({ type: "config", key: "autoAdvance", value: e.target.checked })} /></label>
      </div>
      <div className="card danger-zone">
        <div className="kicker red">Danger</div>
        <button className="btn-ghost" onClick={() => confirm("Reset the game to the lobby? Players stay joined; all progress is lost.") && H({ type: "reset", keepPlayers: true })}>Reset game (keep players)</button>
        <button className="btn-ghost" onClick={() => confirm("Reset and remove ALL joined players? (Registrations stay.)") && H({ type: "reset", keepPlayers: false })}>Reset game + clear players</button>
      </div>
    </div>
  );
}

function Setting({ label, k, v, H }) {
  const [val, setVal] = useState(v);
  return (
    <label className="set-row">
      <span>{label}</span>
      <input type="number" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => String(val) !== String(v) && H({ type: "config", key: k, value: val })} />
    </label>
  );
}

function Teams({ v, H }) {
  const now = useNow(1000);
  if (!v.teams.length) return <p className="muted">Teams are formed when a round starts.</p>;
  return (
    <div className="teams-grid">
      {v.teams.map((t) => (
        <div key={t.id} className="card team-host" style={{ borderColor: t.color }}>
          <div className="row between"><b style={{ color: t.color }}>{t.hive ? "☣ " : ""}{t.name}</b><span className={`st st-${t.stage}`}>{t.stage}</span></div>
          {t.hive && <p className="small red">{t.room} · hunts {t.solves} · bites ready {t.bites}</p>}
          <p className="small">{t.hive ? "Hatch (prey's code)" : "Door"} <span className="mono">{t.code}</span>{t.answer && <> · Answer <span className="mono">{t.answer}</span></>} · tries {t.attempts}</p>
          {t.enteredAt && !t.solvedAt && <p className="small muted">in room {fmtLeft(now - t.enteredAt)}</p>}
          <p className="small">{t.members.join(" · ")}</p>
          <p className="small muted">{t.keys.join(" · ")}</p>
          <div className="row">
            <button className="btn-ghost" onClick={() => H({ type: "hint", teamId: t.id })}>Give hint</button>
            <button className="btn-ghost" onClick={() => confirm(`Push ${t.name} forward one stage?`) && H({ type: "forceSolve", teamId: t.id })}>Force ▶</button>
          </div>
        </div>
      ))}
      {v.outbreak && (
        <div className="card">
          <div className="kicker red">Hive</div>
          <p className="small">Hunts completed: {v.zombie.solves}</p>
          <p className="small">Marked this round (turn at round end): {v.zombie.pending.length ? v.zombie.pending.join(", ") : "nobody yet"}</p>
        </div>
      )}
    </div>
  );
}

function Players({ v, H }) {
  return (
    <div className="reg-list">
      {v.players.map((p) => (
        <div key={p.id} className={`reg ${p.status !== "human" ? "z" : ""}`}>
          <div className="reg-main">
            <b>{p.name}</b> {p.online ? "🟢" : "⚫"} {p.status !== "human" && <span className="tag red">{p.status}{p.zero ? " · zero" : ""}</span>}
            <div className="muted small">{p.team || "no team"} · <span className="mono">{p.id}</span></div>
          </div>
          {p.status === "human"
            ? <button className="btn-ghost" onClick={() => confirm(`Secretly infect ${p.name}?`) && H({ type: "infect", pid: p.id })}>Infect</button>
            : <button className="btn-ghost" onClick={() => H({ type: "cure", pid: p.id })}>Cure</button>}
          <button className="btn-ghost" onClick={() => confirm(`Remove ${p.name} from the game?`) && H({ type: "kick", pid: p.id })}>✕</button>
        </div>
      ))}
    </div>
  );
}

function Log({ v }) {
  return (
    <div className="log">
      {v.log.map((l, i) => <div key={i} className={`log-${l.kind}`}><span className="muted">{new Date(l.t).toLocaleTimeString()}</span> {l.text}</div>)}
    </div>
  );
}
