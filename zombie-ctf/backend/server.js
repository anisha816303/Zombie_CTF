/*
  Zombie CTF backend: one live game, registrations, host controls.
  Env vars:
    MONGO_URI   MongoDB Atlas connection string (omit to use a local JSON file)
    (host password: stored hashed in the database, set with `node scripts/set-host-password.js`.
     HOST_KEY is only used locally with the file store, before a password is set.)
    PORT        set by Render automatically
  Local offline test:  npm run local   (forces the JSON file store, never touches Atlas)
*/
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const store = require("./game/store");
const engine = require("./game/engine");
const auth = require("./game/auth");

const app = express();
app.use(cors());
app.use(express.json({ limit: "64kb" }));

app.get("/", (req, res) => res.send("Zombie CTF server is awake."));
app.get("/api/health", (req, res) => res.json({ ok: true, phase: engine.S.phase, players: Object.keys(engine.S.players).length, store: store.mode() }));

// public registration (rate-limited per IP)
const hits = new Map();
app.post("/api/register", async (req, res) => {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0] || req.socket.remoteAddress;
  const list = (hits.get(ip) || []).filter((t) => Date.now() - t < 10 * 60000);
  const local = /^(::1|127\.|::ffff:127\.)/.test(ip || "");
  if (!local && list.length >= 60) return res.status(429).json({ error: "Too many registrations from this network. Try again later." });
  list.push(Date.now()); hits.set(ip, list);
  const r = await engine.register(req.body || {});
  if (r.error) return res.status(400).json(r);
  res.json(r);
});
app.get("/api/register/open", (req, res) => { const events = engine.publicEvents(); res.json({ open: events.length > 0, events }); });

// host login: password → 12-hour signed token (the password itself is never stored by the browser)
// the right-most X-Forwarded-For entry is the one Render's proxy added (earlier entries can be faked)
const ipOf = (req) => (req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean).pop() || req.socket.remoteAddress;
app.post("/api/host/login", async (req, res) => {
  const ip = ipOf(req);
  if (auth.limited(ip)) return res.status(429).json({ error: "Too many wrong attempts. Wait 15 minutes." });
  const r = await auth.checkPassword(req.body?.password);
  if (r.error) { if (r.error === "Wrong password") auth.noteFail(ip); return res.status(401).json({ error: r.error }); }
  res.json({ ok: true, token: await auth.issueToken(r.rec) });
});

// host REST (same actions as the host socket; handy for scripts)
app.post("/api/host", async (req, res) => {
  if (!(await auth.verifyToken(req.headers["x-host-token"]))) return res.status(401).json({ error: "Not logged in" });
  res.json(await engine.hostAct(req.body || {}));
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" }, pingInterval: 20000, pingTimeout: 25000 });

io.on("connection", (socket) => {
  socket.emit("hello", { serverNow: Date.now() });

  socket.on("join", ({ ticket } = {}, ack) => {
    const r = engine.join(ticket, socket.id);
    if (r.error) return ack?.(r);
    for (const sid of r.kick) if (sid !== socket.id) io.to(sid).emit("kicked", { message: "You opened the game on another device." });
    socket.data.pid = r.player.id;
    ack?.({ ok: true, player: r.player, serverNow: Date.now() });
  });

  socket.on("act", (msg, ack) => {
    if (!socket.data.pid) return ack?.({ error: "Join first" });
    try { ack?.(engine.act(socket.data.pid, msg)); } catch (e) { console.error(e); ack?.({ error: "Server error" }); }
  });

  // where each teammate is standing in the room and looking (not stored)
  socket.on("look", (msg) => {
    const pid = socket.data.pid;
    if (!pid || !msg) return;
    const t = engine.team(pid);
    if (!t) return;
    const out = { id: pid, yaw: +msg.yaw || 0, pitch: +msg.pitch || 0, node: typeof msg.node === "string" ? msg.node.slice(0, 24) : null };
    for (const m of t.members) if (m !== pid) engine.emitTo(m, "peerLook", out);
  });

  socket.on("screen", () => { socket.join("screen"); delete engine.lastSent.__screen; engine.changed(); });

  socket.on("host", async ({ token } = {}, ack) => {
    if (!(await auth.verifyToken(token))) return ack?.({ error: "Not logged in" });
    socket.data.host = true;
    socket.join("host");
    ack?.({ ok: true });
    engine.changed();
  });
  socket.on("hostAct", async (msg, ack) => {
    if (!socket.data.host) return ack?.({ error: "Not host" });
    try { ack?.(await engine.hostAct(msg)); } catch (e) { console.error(e); ack?.({ error: "Server error" }); }
  });

  socket.on("disconnect", () => { if (socket.data.pid) engine.disconnect(socket.data.pid, socket.id); });
});

(async () => {
  await store.init();
  await engine.init(io);
  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => console.log(`[server] listening on ${PORT}`));
})().catch((e) => { console.error(e); process.exit(1); });
