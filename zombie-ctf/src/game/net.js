// One socket per page. Players join with their ticket code (saved on the phone).
import { io } from "socket.io-client";
import { useEffect, useRef, useState, useCallback } from "react";
import API_BASE_URL from "../config";
import { play } from "./sfx";

let socket = null;
let clockOffset = 0; // serverNow - Date.now()

export function getSocket() {
  if (!socket) {
    socket = io(API_BASE_URL, { transports: ["websocket", "polling"], reconnectionDelayMax: 4000 });
    socket.on("hello", ({ serverNow }) => (clockOffset = serverNow - Date.now()));
    // Render's free tier sleeps after ~15 min without HTTP requests, and websocket traffic may not
    // count. Any open page sends a tiny HTTP request every 4 minutes so the server stays awake.
    setInterval(() => {
      if (!document.hidden) fetch(`${API_BASE_URL}/api/health`, { cache: "no-store" }).catch(() => {});
    }, 4 * 60000);
  }
  return socket;
}
export const serverNow = () => Date.now() + clockOffset;

const TICKET_KEY = "zctf.ticket";
export const savedTicket = () => { try { return localStorage.getItem(TICKET_KEY) || ""; } catch { return ""; } };
export const saveTicket = (t) => { try { t ? localStorage.setItem(TICKET_KEY, t) : localStorage.removeItem(TICKET_KEY); } catch { /* private mode */ } };

export function emitAck(ev, msg) {
  return new Promise((res) => {
    const s = getSocket();
    const timer = setTimeout(() => res({ error: "No response from the station server. Check your connection." }), 8000);
    s.emit(ev, msg, (r) => { clearTimeout(timer); res(r || {}); });
  });
}
export const act = async (msg) => {
  const r = await emitAck("act", msg);
  if ((msg.type === "answer" || msg.type === "door" || msg.type === "task") && !r?.ok) play("deny");
  return r;
};

// Operator dial changes: update the shared live ref and stream to the server (throttled).
let waveTimer = null, waveLast = 0;
export function pushWave(liveRef, wave) {
  liveRef.current.wave = wave;
  const t = Date.now();
  clearTimeout(waveTimer);
  if (t - waveLast > 90) { waveLast = t; act({ type: "wave", ...wave }); }
  else waveTimer = setTimeout(() => { waveLast = Date.now(); act({ type: "wave", ...liveRef.current.wave }); }, 110);
}

// Player connection: join, live state, pings, teammate looks, live wave.
export function usePlayer() {
  const [ticket, setTicket] = useState(savedTicket());
  const [state, setState] = useState(null);
  const [status, setStatus] = useState(ticket ? "joining" : "idle"); // idle | joining | in | error | kicked
  const [error, setError] = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const [ping, setPing] = useState(null);
  const [connected, setConnected] = useState(true);
  const peerLooks = useRef({});
  const live = useRef({ wave: null });
  const ticketRef = useRef(ticket);
  const retryRef = useRef(false);
  useEffect(() => { retryRef.current = status === "error" && (errorCode === "unpaid" || errorCode === "closed"); }, [status, errorCode]);
  useEffect(() => { ticketRef.current = ticket; }, [ticket]);

  useEffect(() => {
    const s = getSocket();
    const join = () => {
      const t = ticketRef.current;
      if (!t) return;
      s.emit("join", { ticket: t }, (r) => {
        if (r?.ok) { setStatus("in"); setError(null); setErrorCode(null); if (r.serverNow) clockOffset = r.serverNow - Date.now(); }
        else { setStatus("error"); setError(r?.message || "Could not join"); setErrorCode(r?.error || null); }
      });
    };
    const onState = (st) => { setState(st); if (st.room?.wave && !live.current.wave) live.current.wave = st.room.wave; };
    const onLive = (l) => Object.assign(live.current, l);
    const onPeer = (l) => (peerLooks.current[l.id] = l);
    const onPing = (p) => { setPing({ ...p, at: Date.now() }); navigator.vibrate?.([200, 100, 200, 100, 400]); play("ping"); };
    const onKicked = (k) => { setStatus("kicked"); setError(k.message); };
    const onConnect = () => { setConnected(true); join(); };
    const onDisconnect = () => setConnected(false);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("state", onState);
    s.on("live", onLive);
    s.on("peerLook", onPeer);
    s.on("pinged", onPing);
    s.on("kicked", onKicked);
    if (s.connected) join();
    // Waiting at the check-in desk: keep retrying so the phone opens the moment the ticket is marked paid.
    const retry = setInterval(() => { if (s.connected && retryRef.current) join(); }, 4000);
    return () => {
      clearInterval(retry);
      s.off("connect", onConnect); s.off("disconnect", onDisconnect); s.off("state", onState); s.off("live", onLive);
      s.off("peerLook", onPeer); s.off("pinged", onPing); s.off("kicked", onKicked);
    };
  }, [ticket]);

  const login = useCallback((t) => {
    const clean = String(t).toUpperCase().replace(/[^A-Z0-9]/g, "");
    saveTicket(clean);
    setStatus("joining");
    setTicket(clean);
    const s = getSocket();
    if (s.connected) s.emit("join", { ticket: clean }, (r) => {
      if (r?.ok) { setStatus("in"); setError(null); setErrorCode(null); } else { setStatus("error"); setError(r?.message || "Could not join"); setErrorCode(r?.error || null); }
    });
  }, []);
  const logout = useCallback(() => { saveTicket(""); setTicket(""); setState(null); setStatus("idle"); }, []);
  const rejoin = useCallback(() => { setStatus("joining"); const s = getSocket(); s.emit("join", { ticket: ticketRef.current }, (r) => setStatus(r?.ok ? "in" : "error")); }, []);

  return { ticket, state, status, error, errorCode, login, logout, rejoin, ping, clearPing: () => setPing(null), peerLooks, live, connected };
}

// Ticking clock for countdowns
export function useNow(ms = 500) {
  const [t, setT] = useState(serverNow());
  useEffect(() => { const i = setInterval(() => setT(serverNow()), ms); return () => clearInterval(i); }, [ms]);
  return t;
}

export function fmtLeft(ms) {
  if (ms == null) return "";
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Station clock: 23:12 at briefing, runs in real minutes, stops at 01:46 until the finale (01:47)
export function stationClock(clockStart, now, phase) {
  if (phase === "finale" || phase === "ended") return "01:47";
  if (!clockStart) return "23:12";
  const mins = Math.min(154, Math.floor((now - clockStart) / 60000));
  const total = 23 * 60 + 12 + mins;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
