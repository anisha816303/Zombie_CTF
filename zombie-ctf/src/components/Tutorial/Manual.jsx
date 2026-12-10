import React, { useCallback, useEffect, useRef, useState } from "react";
import "../../game/game.css";
import "./Manual.css";

/*
  "How the night works": the game's rules, taught with one idea per screen.
  Big moving pictures, a headline and one short line. Three screens are
  hands-on (ping for a digit, vote, hold) and must be tried before Next.
  No story twists: no names of culprits, no 01:47, no "reversal".
*/

const buzz = (p) => navigator.vibrate?.(p);

// ── visuals ─────────────────────────────────────────────────────────────

function Rounds() {
  return (
    <div className="mn-rounds">
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <div key={n} className="mn-room" style={{ animationDelay: `${n * 0.35}s` }}>
          <span className="mn-room-n">{n}</span>
          <span className="mn-room-i">🔒</span>
        </div>
      ))}
      <div className="mn-rounds-cap">≈ 20 min each</div>
    </div>
  );
}

const DOT_COLORS = ["#ff6b5a", "#58c7ff", "#ffd54a"];
function Shuffle() {
  const [s, setS] = useState(0);
  useEffect(() => { const t = setInterval(() => setS((x) => 1 - x), 2400); return () => clearInterval(t); }, []);
  const team = (i) => (s === 0 ? Math.floor(i / 4) : i % 3);
  const slot = (i) => (s === 0 ? i % 4 : Math.floor(i / 3) % 4);
  return (
    <div className="mn-shuffle">
      {[0, 1, 2].map((g) => (
        <div key={g} className="mn-cluster" style={{ left: `${g * 33.33}%`, borderColor: DOT_COLORS[g] }}>
          <span style={{ color: DOT_COLORS[g] }}>Team {g + 1}</span>
        </div>
      ))}
      {Array.from({ length: 12 }, (_, i) => {
        const g = team(i), k = slot(i);
        const x = g * 33.33 + 9 + (k % 2) * 13;
        const y = 34 + Math.floor(k / 2) * 30;
        return <span key={i} className="mn-dot" style={{ left: `${x}%`, top: `${y}%`, background: DOT_COLORS[Math.floor(i / 4)] }} />;
      })}
      <div className="mn-round-tag">{s === 0 ? "Round 1" : "Round 2"}</div>
    </div>
  );
}

const HOLDERS = [
  { k: "A", name: "Priya", team: "KESTREL", color: "#58c7ff", d: "4" },
  { k: "B", name: "Arjun", team: "ORCHID", color: "#ff7ad9", d: "7" },
  { k: "C", name: "Meera", team: "VOLT", color: "#ffd54a", d: "2" },
];
function Keys({ onDone }) {
  const [st, setSt] = useState({});
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const ping = (h) => {
    buzz(60);
    setSt((p) => ({ ...p, [h.k]: "buzz" }));
    timers.current.push(setTimeout(() => setSt((p) => {
      const n = { ...p, [h.k]: "got" };
      if (HOLDERS.every((x) => n[x.k] === "got")) { buzz([60, 80, 200]); onDone(); }
      return n;
    }), 1400));
  };
  const all = HOLDERS.every((x) => st[x.k] === "got");
  return (
    <div className="card mn-phone">
      <div className="kicker">The door is sealed. Your key is in 3 pieces.</div>
      {HOLDERS.map((h) => (
        <div key={h.k} className="frag-row">
          <span className="frag-letter">{h.k}</span>
          <div className="frag-info">
            <b>{h.name}</b>
            <span className="chip" style={{ background: h.color + "33", color: h.color }}>Team {h.team}</span>
          </div>
          {st[h.k] === "got" ? <span className="frag-digit mn-pop">{h.d}</span>
            : st[h.k] === "buzz" ? <span className="mn-buzz">📳 coming</span>
            : <button className="ping-btn mn-try" onClick={() => ping(h)}>Ping</button>}
        </div>
      ))}
      <div className={`mn-door ${all ? "open" : ""}`}>{all ? "🔓 4 · 7 · 2  DOOR OPEN" : "🔒 _ · _ · _"}</div>
    </div>
  );
}

function Carry({ onDone }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(false);
  useEffect(() => { const t = setTimeout(() => { setToast(true); buzz(80); }, 1800); return () => clearTimeout(t); }, []);
  return (
    <div className="mn-carry-wrap">
      {toast && !open && (
        <div className="ping-toast mn-toast" style={{ borderColor: "#58c7ff" }}>
          <div className="kicker" style={{ color: "#58c7ff" }}>Team KESTREL is looking for you</div>
          <p className="small">Raise your hand so they can find you.</p>
        </div>
      )}
      <div className="mn-room-view">
        <span className="mn-room-view-l">inside your room</span>
        <button className={`mn-carry ${open ? "" : "mn-try"}`} onClick={() => { setOpen(true); onDone(); }}>🔑 8</button>
      </div>
      {open && (
        <div className="card carry mn-pop">
          <div className="kicker">You are carrying</div>
          <div className="carry-row">
            <span className="carry-digit" style={{ color: "#58c7ff" }}>8</span>
            <div>
              <div>Fragment B for team <b style={{ color: "#58c7ff" }}>KESTREL</b></div>
              <div className="muted small">Look for: Rahul, Sana, Imran</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Roles() {
  const roles = [
    { i: "🎧", r: "Listener", c: "hears the order" },
    { i: "🧪", r: "Chemist", c: "reads the chart" },
    { i: "🔬", r: "Lab Tech", c: "sees the digits" },
  ];
  return (
    <div className="mn-roles">
      {roles.map((x, n) => (
        <div key={x.r} className="mn-role" style={{ animationDelay: `${n * 0.5}s` }}>
          <span className="mn-role-i">{x.i}</span>
          <b>{x.r}</b>
          <span className="muted small">{x.c}</span>
        </div>
      ))}
      <div className="mn-merge">🗣 🗣 🗣</div>
      <div className="mn-answer">3 · 1 · 8</div>
    </div>
  );
}

function Places() {
  const ppl = [["Asha", "Lab Tech", "Office"], ["Kabir", "Listener", "Main lab"], ["You", "Chemist", "Main lab"], ["Zoya", "Lab Tech", "Cold room"]];
  return (
    <div className="mn-places">
      <svg viewBox="0 0 300 136" className="mn-map">
        <path d="M60 60 L150 30 M150 30 L240 60 M150 30 L150 100" stroke="#8fffd955" strokeWidth="2" strokeDasharray="4 5" fill="none" />
        {[[60, 60, "Office"], [150, 30, "Main lab"], [240, 60, "Cold room"], [150, 100, "Store"]].map(([x, y, l]) => (
          <g key={l}><circle cx={x} cy={y} r="13" fill="#0b1a16" stroke="#ffd54a" /><text x={x} y={y + 28} fill="#7fa79a" fontSize="11" textAnchor="middle">{l}</text></g>
        ))}
        <circle className="mn-walker" r="5" fill="#fff" />
      </svg>
      <div className="card mn-people">
        <div className="kicker">👥 Your team</div>
        {ppl.map(([n, r, p]) => <div key={n} className="mn-person"><b>{n}</b><span className="muted">{r}</span><span>📍 {p}</span></div>)}
      </div>
    </div>
  );
}

function Different() {
  return (
    <div className="mn-diff">
      <div className="mn-mini" style={{ borderColor: "#58c7ff" }}><span style={{ color: "#58c7ff" }}>KESTREL</span><b>3 1 8</b></div>
      <div className="mn-mini" style={{ borderColor: "#ff7ad9" }}><span style={{ color: "#ff7ad9" }}>ORCHID</span><b>5 0 2</b></div>
      <div className="mn-bubble bad">"It's 318!" <span>✗</span></div>
      <div className="mn-bubble good">"Match the sound to the chart…" <span>✓</span></div>
    </div>
  );
}

function Clock() {
  const [t, setT] = useState(45);
  useEffect(() => { const id = setInterval(() => setT((x) => (x <= 0 ? 45 : x - 1)), 110); return () => clearInterval(id); }, []);
  return (
    <div className="mn-clock">
      <div className="kicker">Next round in</div>
      {t > 0 ? <div className="count-big">0:{String(t).padStart(2, "0")}</div> : <div className="count-big mn-go">GO ▶</div>}
      <div className="mn-hints"><span>💡 hint at 5 min</span><span>💡 hint at 9 min</span></div>
    </div>
  );
}

function Crowd() {
  return (
    <div className="mn-crowd">
      <div className="mn-dots">{Array.from({ length: 15 }, (_, i) => <span key={i} className="mn-human">🙂</span>)}</div>
      <div className="mn-secret-phone">
        <div className="biohazard mn-bio">☣</div>
        <div className="mn-secret-t">You have turned.</div>
        <div className="muted small">only you see this</div>
      </div>
    </div>
  );
}

const HUNT = [
  { cap: "Humans solve their rooms. Zombies solve theirs." },
  { cap: "Team 1 clears its room: sealed, safe.", sealed: 1 },
  { cap: "The Hive clears a room: it earns a bite.", sealed: 1, hive: true },
  { cap: "The bite lands on a team still working.", sealed: 1, hive: true, bit: 3 },
];
function Hunt() {
  const [k, setK] = useState(0);
  useEffect(() => { const id = setInterval(() => setK((x) => (x + 1) % HUNT.length), 1900); return () => clearInterval(id); }, []);
  const h = HUNT[k];
  return (
    <div className="mn-hunt">
      <div className="mn-hunt-cols">
        <div className="mn-hunt-teams">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`mn-teambox ${h.sealed === n ? "sealed" : ""} ${h.bit === n ? "bitten" : ""}`}>
              <span>Team {n}</span>
              <i>{h.sealed === n ? "🛡 safe" : h.bit === n ? "☣ marked" : "working…"}</i>
            </div>
          ))}
        </div>
        <div className={`mn-hive ${h.hive ? "fed" : ""}`}>🧟<br />Hive<br /><small>{h.hive ? "+1 bite" : "hunting"}</small></div>
      </div>
      <div className="mn-hunt-cap" key={k}>{h.cap}</div>
    </div>
  );
}

function Whisper() {
  return (
    <div className="mn-whisper">
      <div className="mn-bubble bad big">"Our code is 4 · 7 · 2!" <span>✗</span></div>
      <div className="mn-ear">👂🧟</div>
      <div className="mn-bubble good big">*whispers to own team* <span>✓</span></div>
    </div>
  );
}

function Bitten() {
  return (
    <div className="mn-bitten">
      <div className="mn-bitten-row"><span className="mn-step">During the round</span><span className="mn-step-v">🙂 nothing happens</span></div>
      <div className="mn-arrow">↓</div>
      <div className="mn-bitten-row red"><span className="mn-step">Round ends</span><span className="mn-step-v">☣ your phone tells you</span></div>
      <div className="mn-arrow">↓</div>
      <div className="mn-bitten-row"><span className="mn-step">Next round</span><span className="mn-step-v">🧟 play with the Hive</span></div>
    </div>
  );
}

const SUSPECTS = ["Rohan", "Asha", "Kabir", "Zoya", "Dev"];
function Vote({ onDone }) {
  const [pick, setPick] = useState(null);
  const [res, setRes] = useState(false);
  const t = useRef();
  useEffect(() => () => clearTimeout(t.current), []);
  const choose = (n) => {
    if (res) return;
    setPick(n); buzz(30);
    clearTimeout(t.current);
    t.current = setTimeout(() => { setRes(true); buzz([80, 60, 200]); onDone(); }, 1300);
  };
  return (
    <div className="mn-vote">
      {!res ? (
        <div className="card vote">
          <div className="kicker red">Scan vote · who is infected?</div>
          <div className="vote-list">
            {SUSPECTS.map((n) => (
              <button key={n} className={`vote-item ${pick === n ? "on" : ""} ${pick ? "" : "mn-try-soft"}`} onClick={() => choose(n)}>{n}{pick === n && <span className="met">scanning…</span>}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mn-outcomes mn-pop">
          <div className="kicker">{pick} gets scanned. It could be:</div>
          <div className="mn-out ok"><span>✚</span><div><b>Just turned</b><br /><span className="small">cured, human again</span></div></div>
          <div className="mn-out red"><span>⛓</span><div><b>Zombie for a while</b><br /><span className="small">contained, can't bite</span></div></div>
          <div className="mn-out dim"><span>🙂</span><div><b>Human all along</b><br /><span className="small">oops: the ending gets harder</span></div></div>
        </div>
      )}
    </div>
  );
}

function Hold({ onDone }) {
  const need = 6;
  const [me, setMe] = useState(false);
  const [view, setView] = useState({ holding: 0, prog: 0, won: false });
  const r = useRef({ me: false, others: 0, since: null, won: false });
  const press = (v) => { r.current.me = v; setMe(v); if (v) buzz(30); };
  useEffect(() => {
    const id = setInterval(() => {
      const c = r.current;
      if (c.won) return;
      c.others = c.me ? Math.min(need - 1, c.others + (Math.random() < 0.35 ? 1 : 0)) : Math.max(0, c.others - 1);
      const holding = (c.me ? 1 : 0) + c.others;
      const t = performance.now();
      if (holding >= need) { if (c.since == null) c.since = t; } else c.since = null;
      const prog = c.since != null ? Math.min(1, (t - c.since) / 3000) : 0;
      if (prog >= 1) { c.won = true; c.me = false; setMe(false); buzz([100, 80, 300]); onDone(); }
      setView({ holding, prog, won: c.won });
    }, 200);
    return () => clearInterval(id);
  }, [onDone]);
  const { holding, prog, won } = view;
  const full = holding >= need;
  return (
    <div className="mn-hold">
      {won ? (
        <div className="mn-won mn-pop">✓ Held together. That's it.</div>
      ) : (
        <>
          <button className={`hold-btn ${me ? "held" : ""}`}
            onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ } press(true); }}
            onPointerUp={() => press(false)} onPointerCancel={() => press(false)} onContextMenu={(e) => e.preventDefault()}>
            {me ? "HOLDING" : "HOLD"}
          </button>
          <div className="hold-count"><b>{holding}</b> / {need}</div>
          <div className="hold-bar"><span style={{ transform: `scaleX(${full ? prog : holding / need})` }} /></div>
          <p className="small muted">{full ? "Everyone's on. Keep holding…" : me ? "Others are joining…" : "Press and keep your thumb down."}</p>
        </>
      )}
    </div>
  );
}

function Rules() {
  const r = [["🗣", "Talk. No shouting."], ["🚶", "Walk. No running."], ["🔋", "Battery & brightness up"], ["🔊", "Sound on"], ["📱", "Phone died? Same ticket, any phone"], ["🙋", "Lost? Wave at a host"]];
  return <div className="mn-rules">{r.map(([i, t]) => <div key={t} className="mn-rule"><span>{i}</span><b>{t}</b></div>)}</div>;
}

function Ready() {
  return (
    <div className="mn-ready">
      <div className="mn-ready-i">✓</div>
      <ul className="learned">
        <li>New team every round</li>
        <li>Your key is with other teams: ping</li>
        <li>Your 🔑 digits help other teams</li>
        <li>Roles: say what you see</li>
        <li>Clear your room fast</li>
        <li>Vote after each round</li>
        <li>See HOLD? Hold.</li>
      </ul>
    </div>
  );
}

// ── the screens ─────────────────────────────────────────────────────────

const SLIDES = [
  { ch: "The night", title: "6 rounds. 6 rooms.", sub: "Your phone runs everything. No speeches.", V: Rounds },
  { ch: "Your team", title: "New team every round.", sub: "About 4 strangers. Your phone shows who. Find them and wave.", V: Shuffle },
  { ch: "The door", title: "Your key is in other teams' pockets.", sub: "Tap Ping. Their phone buzzes. Walk over, ask for the digit.", V: Keys, gate: "Ping all three" },
  { ch: "The door", title: "Strangers will come to you, too.", sub: "Your digits for other teams live behind the yellow 🔑.", V: Carry, gate: "Tap the 🔑" },
  { ch: "The room", title: "Nobody can solve it alone.", sub: "Each role sees a different clue. Say yours out loud.", V: Roles },
  { ch: "The room", title: "Rooms are big. Split up.", sub: "Walk to other places, call out what you find. 👥 shows who's where.", V: Places },
  { ch: "The room", title: "Shouting answers won't help.", sub: "Every team's answer is different. Done early? Teach the method.", V: Different },
  { ch: "The clock", title: "Your phone keeps time.", sub: "Stuck? Hints unlock. Between rounds, a countdown starts the next one.", V: Clock },
  { ch: "The Hive", title: "Partway through, some of you turn.", sub: "Only their own phone knows. Keep a straight face.", V: Crowd },
  { ch: "The Hive", title: "Clear your room fast.", sub: "Zombies race their own rooms. A cleared team is sealed safe.", V: Hunt },
  { ch: "The Hive", title: "Guard your door code.", sub: "The Hive listens for it. Share digits only with your own team.", V: Whisper },
  { ch: "The Hive", title: "Bitten? You find out later.", sub: "Joining the Hive is half the fun. Blend in.", V: Bitten },
  { ch: "The vote", title: "After each round: vote.", sub: "Most votes gets scanned. Try it.", V: Vote, gate: "Vote for someone" },
  { ch: "Together", title: "See HOLD? Hold.", sub: "Everyone at once, until it fills. Let go and it resets.", V: Hold, gate: "Hold it" },
  { ch: "House rules", title: "It's a park.", sub: "", V: Rules },
  { ch: "Ready", title: "You're ready.", sub: "Keep the game page open. It starts on every phone at once.", V: Ready },
];
const CHAPTERS = [...new Set(SLIDES.map((s) => s.ch))];

export default function Manual({ onExit, onReplayRoom }) {
  const [i, setI] = useState(0);
  const [done, setDone] = useState({});
  const sw = useRef(null);
  const s = SLIDES[i];
  const ok = !s.gate || done[i];
  const last = i === SLIDES.length - 1;
  const go = (d) => setI((x) => Math.max(0, Math.min(SLIDES.length - 1, x + d)));
  const markDone = useCallback(() => setDone((p) => (p[i] ? p : { ...p, [i]: true })), [i]);

  useEffect(() => { if (last) try { localStorage.setItem("zctf.manualDone", "1"); } catch { /* private mode */ } }, [last]);

  const onDown = (e) => { if (e.target.closest("button")) return; sw.current = { x: e.clientX, y: e.clientY }; };
  const onUp = (e) => {
    const a = sw.current; sw.current = null;
    if (!a) return;
    const dx = e.clientX - a.x, dy = e.clientY - a.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0 && ok) go(1); if (dx > 0) go(-1); }
  };
  const V = s.V;
  const ci = CHAPTERS.indexOf(s.ch);

  return (
    <div className="mn-root" onPointerDown={onDown} onPointerUp={onUp}>
      <div className="mn-top">
        <div className="mn-chapters">
          {CHAPTERS.map((c, k) => <span key={c} className={k < ci ? "past" : k === ci ? "now" : ""} />)}
        </div>
        <div className="mn-top-row">
          <span className="kicker">{s.ch}</span>
          <button className="mn-x" onClick={onExit} aria-label="Close">✕</button>
        </div>
      </div>

      <div className="mn-stage" key={i}>
        <div className="mn-visual"><V onDone={markDone} /></div>
        <h2 className="mn-title">{s.title}</h2>
        {s.sub && <p className="mn-sub">{s.sub}</p>}
      </div>

      <div className="mn-nav">
        <button className="mn-back" onClick={() => go(-1)} disabled={i === 0}>‹</button>
        {last ? (
          <div className="mn-end">
            <button className="btn-primary" onClick={onExit}>Back to the game</button>
            <button className="btn-ghost" onClick={onReplayRoom}>Practise the room again</button>
          </div>
        ) : (
          <button className={`btn-primary mn-next ${ok ? "" : "locked"}`} onClick={() => ok && go(1)}>
            {ok ? "Next" : `↑ ${s.gate}`}
          </button>
        )}
      </div>
    </div>
  );
}
