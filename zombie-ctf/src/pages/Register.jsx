import React, { useEffect, useState } from "react";
import API_BASE_URL from "../config";
import WakeNote from "../game/WakeNote";
import "../components/Tutorial/TutorialRoom.css";
import "../game/game.css";

// "2026-12-13" → "Sun, 13 Dec"
const fmtEventDate = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

// Public sign-up page. Not connected to the game: it only creates a ticket code for one event date.
// Payment happens offline at the door; the host activates the ticket in the check-in screen.
export default function Register() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [eventId, setEventId] = useState("");
  const [events, setEvents] = useState(null); // null = loading
  const [loadErr, setLoadErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(() => {
    try {
      const d = JSON.parse(localStorage.getItem("zctf.registered") || "null");
      // forget a ticket from an event that has already happened
      return d && (!d.event || d.event.date >= todayIST()) ? d : null;
    } catch { return null; }
  });

  const load = () => {

    fetch(`${API_BASE_URL}/api/register/open`).then((r) => r.json()).then((d) => {
      const list = d.events || [];
      setEvents(list);
      if (list.length === 1) setEventId(list[0].id);
    }).catch(() => setLoadErr(true));
  };
  useEffect(() => { load(); }, []);

  const ev = events?.find((e) => e.id === eventId);
  const phoneRequired = ev ? ev.phoneRequired : true;

  const submit = async (e) => {
    e.preventDefault();
    if (!eventId) return setErr("Please pick the date you're coming.");
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`${API_BASE_URL}/api/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, phone, eventId }) });
      const d = await r.json();
      if (!r.ok || d.error) throw new Error(d.error || "Something went wrong");
      setDone(d);
      try { localStorage.setItem("zctf.registered", JSON.stringify(d)); localStorage.setItem("zctf.ticket", d.ticket); } catch { /* ignore */ }
    } catch (e2) {
      setErr(e2.message === "Failed to fetch" ? "Can't reach the server. It may be waking up: try again in 30 seconds." : e2.message);
    }
    setBusy(false);
  };

  if (done)
    return (
      <div className="g-shell"><div className="g-inner">
        <div className="brand join" style={{ textAlign: "center" }}>
          <div className="brand-k">Station 7-B</div>
          <h1 style={{ fontSize: 34 }}>YOU'RE ON THE LIST</h1>
        </div>
        <div className="card" style={{ textAlign: "center" }}>
          {done.event && <div className="event-chip">{fmtEventDate(done.event.date)} · {done.event.title}</div>}
          <div className="kicker">Your ticket code</div>
          <div className="ticket-big">{done.ticket.slice(0, 3)}-{done.ticket.slice(3)}</div>
          <p><b>Screenshot this.</b> You'll need it to enter the game.</p>
          <p className="small muted">Pay at the door on the night. The check-in desk activates your code, then you type it into the game.</p>
        </div>
        <div className="card">
          <div className="kicker">On the night</div>
          <p className="small">1. Bring your phone, charged. Headphones not needed.</p>
          <p className="small">2. Pay at the check-in desk. They'll activate your code.</p>
          <p className="small">3. Open the game link and enter your code.</p>
          <p className="small">4. Come alone or with friends. You'll be split up anyway. That's the point.</p>
        </div>
        <button className="btn-ghost" onClick={() => { localStorage.removeItem("zctf.registered"); setDone(null); setName(""); setPhone(""); }}>Register someone else</button>
      </div></div>
    );

  return (
    <div className="g-shell"><div className="g-inner">
      <div className="brand join" style={{ textAlign: "center" }}>
        <div className="brand-k">Station 7-B · Bangalore</div>
        <h1>ZOMBIE CTF</h1>
        <div className="brand-s">Night shift registration</div>
      </div>
      <div className="card">
        <p className="story">A live game night for strangers. 2–3 hours of puzzles in 360° rooms on your phone, a secret outbreak, and one very bad 01:47.</p>
        <p className="small muted">Paid at the door. Bring your phone.</p>
      </div>
      {events === null ? (
        <div className="card">
          {loadErr
            ? <><p className="err">Can't reach the server. It may be waking up.</p><button className="btn-ghost" onClick={() => { setLoadErr(false); load(); }}>Try again</button></>
            : <><p className="small muted">Loading dates…</p><WakeNote after={4000} /></>}
        </div>
      ) : events.length ? (
        <form className="card" onSubmit={submit}>
          <label className="lbl">Which night are you coming?</label>
          <div className="event-pick">
            {events.map((e) => (
              <button type="button" key={e.id} className={`event-opt ${eventId === e.id ? "on" : ""}`} onClick={() => setEventId(e.id)}>
                <b>{fmtEventDate(e.date)}</b><span>{e.title}</span>
              </button>
            ))}
          </div>
          <label className="lbl">Your name (as you want others to see it)</label>
          <input className="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya S" maxLength={40} required />
          <label className="lbl">Phone (WhatsApp){phoneRequired ? "" : " · optional"}</label>
          <input className="search" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" inputMode="tel" autoComplete="tel" required={phoneRequired} />
          <button className="btn-primary" disabled={busy || !eventId} type="submit">{busy ? "Registering…" : eventId ? "Get my ticket code" : "Pick a night first"}</button>
          {busy && <WakeNote after={4000} />}
          {err && <p className="err">{err}</p>}
          <p className="muted small">We only use your number to contact you about this event.</p>
        </form>
      ) : (
        <div className="card"><p className="story">Registrations are closed right now. Watch for the next date!</p></div>
      )}
    </div></div>
  );
}
