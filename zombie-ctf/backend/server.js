/*
  Zombie CTF backend: one live game, registrations, host controls.
  Env vars:
    MONGO_URI   MongoDB Atlas connection string (omit to use a local JSON file)
    HOST_KEY    password for the host dashboard (default "chrysalis": CHANGE IT on Render)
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
app.get("/api/register/open", (req, res) => res.json({ open: engine.S.registrationOpen }));

// host REST (same actions as the host socket; handy for scripts)
app.post("/api/host", async (req, res) => {
  if (req.headers["x-host-key"] !== engine.hostKey) return res.status(401).json({ error: "Wrong host key" });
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

  socket.on("host", ({ key } = {}, ack) => {
    if (key !== engine.hostKey) return ack?.({ error: "Wrong host key" });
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
