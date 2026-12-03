import React, { useEffect, useState } from "react";
import { getSocket, emitAck, useNow, fmtLeft } from "../game/net";
import "../components/Tutorial/TutorialRoom.css";
import "../game/game.css";
import "./host.css";

const KEY = "zctf.hostKey";

export default function Host() {
  const [key, setKey] = useState(() => localStorage.getItem(KEY) || "");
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
      const k = localStorage.getItem(KEY);
      if (k) s.emit("host", { key: k }, (r) => { if (r?.ok) setAuthed(true); else setErr(r?.error); });
    };
    s.on("host", onHost);
    s.on("connect", hello);
    if (s.connected) hello();
    return () => { s.off("host", onHost); s.off("connect", hello); };
  }, []);

  const login = async (e) => {
    e.preventDefault();
    const r = await emitAck("host", { key });
    if (r.ok) { localStorage.setItem(KEY, key); setAuthed(true); setErr(null); } else setErr(r.error);
  };
  const H = async (msg) => {
    let r = await emitAck("hostAct", msg);
    if (r.error === "Not host" && localStorage.getItem(KEY)) {
      // socket reconnected without host rights (server restart, network blip): re-auth and retry once
      const a = await emitAck("host", { key: localStorage.getItem(KEY) });
      if (a.ok) r = await emitAck("hostAct", msg);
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
          <label className="lbl">Host key</label>
          <input className="search" type="password" value={key} onChange={(e) => setKey(e.target.value)} />
          <button className="btn-primary">Unlock</button>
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
      </header>
      <nav className="host-tabs">
        {["checkin", "game", "teams", "players", "log"].map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
      {toast && <div className="host-toast" onClick={() => setToast(null)}>{toast}</div>}
      <main className="host-main">
        {tab === "checkin" && <CheckIn v={v} H={H} />}
        {tab === "game" && <Game v={v} H={H} />}
        {tab === "teams" && <Teams v={v} H={H} />}
        {tab === "players" && <Players v={v} H={H} />}
        {tab === "log" && <Log v={v} />}
      </main>
    </div>
  );
}

function CheckIn({ v, H }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(null);
  const [wName, setWName] = useState("");
  const [wPhone, setWPhone] = useState("");
  const norm = q.toLowerCase().replace(/[^a-z0-9]/g, "");
  const list = v.registrations.filter((r) => !norm || r.name.toLowerCase().replace(/[^a-z0-9]/g, "").includes(norm) || (r.phone || "").includes(norm) || r.ticket.toLowerCase().includes(norm));
  const paid = v.registrations.filter((r) => r.paid).length;
  return (
    <div>
      <div className="row">
        <input className="search" placeholder="Search name / phone / ticket" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <p className="muted small">{v.registrations.length} registered · {paid} paid · registrations {v.registrationOpen ? "OPEN" : "CLOSED"}{" "}
        <button className="link" onClick={() => H({ type: "registrationOpen", value: !v.registrationOpen })}>{v.registrationOpen ? "close" : "open"}</button></p>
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

const NEXT_LABEL = { lobby: "▶ Start briefing", briefing: "▶ Start round 1", round: "■ End round now", finale: "■ End finale" };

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
