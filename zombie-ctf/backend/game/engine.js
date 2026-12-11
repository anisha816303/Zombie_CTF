/*
  Zombie CTF game engine. ONE game at a time, all state in memory, snapshotted to the store.

  Phases:  lobby → briefing → round(1) → intermission → round(2) → … → round(6) → intermission → finale → ended
  In a round every human team goes:  keys (find your 3 door-key fragments, held by people in OTHER teams)
                                     → room (asymmetric puzzle in a 360° room, roles split the info)
                                     → [hold] (Server Core only: everyone holds the breaker)
                                     → solved  (a solved team is SEALED: the Hive can't bite it this round)
  Teams are fixed for a round and reshuffled between rounds to maximise new pairings.
  After round `outbreakAfter`, ~1 in 15 players secretly turn into zombies.

  The Hive: from the next round on, zombies leave the human teams and form HIVE teams that race
  through their own rooms (vents → biowaste → coldstore → …), as many as they can in a round:
     scent (learn a hunting human team's door code, or wait for the hatch to rust open)
     → room (their own puzzle) → fed (bites for the team) → next room.
  A bite marks a human whose team hasn't sealed yet. Marked humans turn when the round ends and
  hunt with the Hive from the next round. After each round the station votes: a zombie who turned
  that round is CURED (stage two can still come back); an older one is CONTAINED.
*/
const crypto = require("crypto");
const store = require("./store");
const content = require("./content");
const puzzles = require("./puzzles");
const { makeRng } = require("./rng");

const TICKET_CHARS = "ACDEFGHJKMNPQRTUVWXY34679";
const now = () => Date.now();

// The briefing is the opening film: every phone plays it on the server clock, starting lead seconds after
// the host presses start (time to tap "play" with sound up), then counts down to round 1 together.
const FILM_END_MS = (content.film.lead + content.film.seconds + 3) * 1000;
const BRIEF_COUNTDOWN_MS = 15000; // then "Round 1 starts in 15"
const DEFAULT_CONFIG = {
  teamSize: 4,
  outbreakAfter: 3,
  roundMinutes: 20,
  hintMinutes: [5, 9],
  voteSeconds: 60,
  finaleSeconds: 120,
  autoAdvance: true,
  botSpeed: 1,
  hiveDoorSeconds: 240,
  // no projector needed: phones show synced countdowns and the game moves on by itself (host NEXT still skips ahead)
  autoStart: true,
  breakSeconds: 45, // between rounds, after the vote result (or straight away when there's no vote)
  rounds: puzzles.order.slice(),
};

function freshState(keep = {}) {
  return {
    seed: crypto.randomBytes(4).readUInt32LE(0),
    phase: "lobby",
    round: 0,
    phaseStartedAt: now(),
    phaseEndsAt: null,
    clockStart: null,
    config: { ...DEFAULT_CONFIG, ...(keep.config || {}) },
    players: keep.players || {},
    teams: [],
    pairs: keep.pairs || {},
    solvedTotal: 0,
    possibleTotal: 0,
    penalty: 0,
    outbreakDone: false,
    outbreakRound: null,
    hive: { pending: [], solves: 0, roundSolves: 0 },
    vote: null,
    finale: null,
    result: null,
    allSolvedAt: null,
    history: [],
    log: [],
    registrationOpen: keep.registrationOpen ?? true,
    eventId: keep.eventId ?? null, // the event this game is running for (only its tickets can join)
    testMode: keep.testMode ?? false, // no event + testMode: any paid ticket joins. No event + no testMode: nothing running
  };
}

class Engine {
  constructor() {
    this.S = freshState();
    this.regs = {}; // ticket → registration
    this.sockets = {}; // pid → Set(socketId)
    this.io = null;
    this.lastSent = {};
    this.variantCache = {};
    this.flushTimer = null;
    this.saveTimer = null;
    this.events = {}; // id → event (host-created dates people sign up for)
  }

  async init(io) {
    this.io = io;
    for (const r of await store.loadRegistrations()) this.regs[r.ticket] = r;
    for (const e of await store.loadEvents()) this.events[e.id] = e;
    const saved = await store.loadState();
    if (saved && saved.players) {
      this.S = { ...freshState(), ...saved, config: { ...DEFAULT_CONFIG, ...(saved.config || {}) } };
      if (!this.S.hive) this.S.hive = { pending: [], solves: 0, roundSolves: 0 };
      console.log(`[engine] restored game: phase ${this.S.phase}, round ${this.S.round}, ${Object.keys(this.S.players).length} players`);
    }
    setInterval(() => this.tick(), 1000);
  }

  // ── helpers ──────────────────────────────────────────────────────────
  log(text, kind = "info") {
    this.S.log.unshift({ t: now(), text, kind });
    this.S.log.length = Math.min(this.S.log.length, 200);
  }
  changed() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => store.saveState(this.S).catch((e) => console.error("[store] save failed", e.message)), 800);
    if (!this.flushTimer) this.flushTimer = setTimeout(() => { this.flushTimer = null; this.flush(); }, 120);
  }
  connected(pid) {
    const p = this.S.players[pid];
    return !!p && (p.bot || (this.sockets[pid] && this.sockets[pid].size > 0));
  }
  team(pid) { return this.S.teams.find((t) => t.members.includes(pid)); }
  teamById(id) { return this.S.teams.find((t) => t.id === id); }
  puzzle() { return puzzles.byId[this.S.config.rounds[this.S.round - 1]]; }
  // human teams all play this round's room; hive teams play their own chain of rooms
  puzzleOf(team) { return team.hive ? puzzles.byId[team.puzzleId] : this.puzzle(); }
  variant(team) {
    const key = team.hive ? `${this.S.seed}|${this.S.round}|hive${team.idx}|${team.puzzleId}|${team.lap}` : `${this.S.seed}|${this.S.round}|${team.idx}`;
    if (!this.variantCache[key]) this.variantCache[key] = this.puzzleOf(team).generate(makeRng(key));
    return this.variantCache[key];
  }
  humanTeams() { return this.S.teams.filter((t) => !t.hive); }
  hiveTeams() { return this.S.teams.filter((t) => t.hive); }
  isHiveSide(p) { return p && (p.status === "zombie" || p.status === "contained"); }
  name(pid) { return this.S.players[pid]?.name || "?"; }
  humans(t) { return t.members.filter((m) => !this.S.players[m]?.bot); }
  activePlayers() { return Object.values(this.S.players).filter((p) => p.status !== "contained" && this.connected(p.id)); }
  zombies() { return Object.values(this.S.players).filter((p) => p.status === "zombie"); }
  // humans the Hive may still bite this round: in a human team that hasn't sealed, not already marked
  biteTargets() {
    const marked = new Set(this.S.hive.pending.map((b) => b.target));
    const out = [];
    for (const t of this.humanTeams()) {
      if (t.stage === "solved") continue;
      for (const m of t.members) if (this.S.players[m]?.status === "human" && !marked.has(m)) out.push({ id: m, name: this.name(m), team: t.name, color: t.color });
    }
    return out;
  }

  // ── registrations / check-in ─────────────────────────────────────────
  newTicket() {
    let t;
    do { t = Array.from({ length: 6 }, () => TICKET_CHARS[crypto.randomInt(TICKET_CHARS.length)]).join(""); } while (this.regs[t]);
    return t;
  }
  normTicket(t) { return String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  // ── events (dates people sign up for) ──────────────────────────────
  // Dates are "YYYY-MM-DD" in India time. An event shows on the sign-up page while it is open and not in the past.
  todayIST() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); }
  publicEvents() {
    const today = this.todayIST();
    return Object.values(this.events)
      .filter((e) => e.open && e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => ({ id: e.id, title: e.title, date: e.date, phoneRequired: !!e.phoneRequired }));
  }
  async saveEvent(input, id) {
    const e = id ? this.events[id] : { id: crypto.randomBytes(4).toString("hex"), open: true, phoneRequired: true, createdAt: new Date() };
    if (!e) return { error: "No such event" };
    if (input.title !== undefined) e.title = String(input.title || "").trim().slice(0, 60);
    if (input.date !== undefined) e.date = String(input.date || "");
    if (input.phoneRequired !== undefined) e.phoneRequired = !!input.phoneRequired;
    if (input.open !== undefined) e.open = !!input.open;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) return { error: "Pick a date." };
    if (!e.title) e.title = "Game night";
    this.events[e.id] = e;
    await store.saveEvent(e);
    this.changed();
    return { ok: true, id: e.id };
  }
  // force: also delete everyone's ticket for it (the host typed DELETE)
  async deleteEvent(id, force = false) {
    if (!this.events[id]) return { error: "No such event" };
    const regs = Object.values(this.regs).filter((r) => r.eventId === id);
    if (regs.length && !force) return { error: `${regs.length} people registered for this event.` };
    for (const r of regs) { delete this.regs[r.ticket]; await store.deleteRegistration(r.ticket); }
    delete this.events[id];
    await store.deleteEvent(id);
    if (this.S.eventId === id) { this.S.eventId = null; this.S.testMode = false; this.reset(false); }
    this.changed();
    return { ok: true };
  }
  // Switch the game to another event: a completely fresh game with nobody in it.
  setEvent(id) {
    if (id && !this.events[id]) return { error: "No such event" };
    this.S.eventId = id || null;
    this.S.testMode = !id;
    this.reset(false);
    this.log(`Now running: ${id ? this.eventLabel(this.events[id]) : "no event (test mode)"}`, "phase");
    return { ok: true };
  }
  // Stop whatever is running (an event or test mode): an empty game nobody can join. Test mode's tickets are deleted;
  // an event's registrations are untouched (Run tonight again to carry on with it).
  async stopGame() {
    const wasTest = !this.S.eventId && this.S.testMode;
    const was = this.S.eventId ? this.eventLabel(this.events[this.S.eventId]) : wasTest ? "test mode" : null;
    if (!was) return { error: "Nothing is running" };
    let deleted = 0;
    if (wasTest) {
      const test = Object.values(this.regs).filter((r) => !r.eventId);
      for (const r of test) { delete this.regs[r.ticket]; await store.deleteRegistration(r.ticket); }
      deleted = test.length;
    }
    this.S.eventId = null;
    this.S.testMode = false;
    this.reset(false);
    this.log(`Stopped ${was}${wasTest ? ` (${deleted} test tickets deleted)` : ""}. Nothing is running.`, "phase");
    return { ok: true, deleted };
  }
  running() { return !!(this.S.eventId || this.S.testMode); }
  eventLabel(e) {
    if (!e) return "unknown event";
    const d = new Date(e.date + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    return `${e.title} · ${d}`;
  }
  regsFor(eventId) {
    return Object.values(this.regs).filter((r) => (r.eventId || null) === (eventId || null)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  // Indian mobile numbers: accepts +91 / 0 prefixes, spaces and dashes; stores the plain 10 digits.
  normPhone(raw) {
    let d = String(raw || "").replace(/\D/g, "");
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    return d;
  }

  async register({ name, phone, eventId }, { walkIn = false, paid = false } = {}) {
    name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 40);
    phone = this.normPhone(phone);
    if (name.length < 2) return { error: "Please enter your name." };
    let ev;
    if (walkIn) {
      if (!this.running()) return { error: "Nothing is running. Run an event or start test mode first." };
      eventId = this.S.eventId;
      ev = eventId ? this.events[eventId] : null;
    } else {
      ev = this.events[eventId];
      if (!ev || !this.publicEvents().some((e) => e.id === eventId)) return { error: "Please pick an event date. (Registrations for that date may have closed.)" };
    }
    const needPhone = !walkIn && ev?.phoneRequired;
    if (needPhone && !phone) return { error: "Please enter your phone number." };
    if (phone && !/^[6-9]\d{9}$/.test(phone)) return { error: "That doesn't look like a 10-digit mobile number." };
    if (phone) {
      const dup = Object.values(this.regs).find((r) => r.phone === phone && (r.eventId || null) === (eventId || null));
      if (dup) return { error: "This number is already registered for this event. Ask at the check-in desk for your ticket." };
    }
    const r = { ticket: this.newTicket(), name, phone, eventId: eventId || null, paid, paidAt: paid ? new Date() : null, walkIn, createdAt: new Date() };
    this.regs[r.ticket] = r;
    await store.saveRegistration(r);
    this.changed();
    return { ticket: r.ticket, name: r.name, event: ev ? { title: ev.title, date: ev.date } : null };
  }
  async setPaid(ticket, paid) {
    const r = this.regs[this.normTicket(ticket)];
    if (!r) return { error: "No such ticket" };
    r.paid = !!paid; r.paidAt = paid ? new Date() : null;
    await store.saveRegistration(r);
    this.changed();
    return { ok: true, ticket: r.ticket };
  }
  async deleteReg(ticket) {
    const t = this.normTicket(ticket);
    delete this.regs[t];
    await store.deleteRegistration(t);
    this.changed();
    return { ok: true };
  }

  // ── joining ──────────────────────────────────────────────────────────
  join(ticket, socketId) {
    const t = this.normTicket(ticket);
    const r = this.regs[t];
    if (!r) return { error: "unknown", message: "We can't find that ticket code. Check it, or ask at the check-in desk." };
    if (!r.paid) return { error: "unpaid", message: "Your ticket isn't activated yet. Show it at the check-in desk." };
    let p = this.S.players[t];
    if (!p && !this.running()) return { error: "closed", message: "No game is running right now. Wait for the host to open tonight's game, then try again." };
    if (!p && this.S.eventId && r.eventId !== this.S.eventId) {
      const ev = this.events[r.eventId];
      return { error: "otherEvent", message: ev ? `This ticket is for ${this.eventLabel(ev)}, not tonight's game. Ask at the check-in desk.` : "This ticket isn't for tonight's game. Ask at the check-in desk." };
    }
    if (!p) {
      p = this.S.players[t] = { id: t, name: this.uniqueName(r.name), bot: false, joinedAt: now(), status: "human", notices: [] };
      this.log(`${p.name} joined`);
      if (this.S.phase === "round") this.lateJoin(t);
    }
    const prev = this.sockets[t] ? [...this.sockets[t]] : [];
    this.sockets[t] = new Set([socketId]);
    delete this.lastSent[t];
    this.changed();
    return { ok: true, player: { id: t, name: p.name }, kick: prev };
  }
  uniqueName(name) {
    const taken = new Set(Object.values(this.S.players).map((p) => p.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`)) return `${name} ${i}`;
  }
  disconnect(pid, socketId) {
    this.sockets[pid]?.delete(socketId);
    const t = this.team(pid);
    if (t?.live?.holding?.[pid]) { delete t.live.holding[pid]; t.live.holdStart = null; }
    if (this.S.finale?.holding?.[pid]) delete this.S.finale.holding[pid];
    this.changed();
  }
  addBots(n) {
    const used = new Set(Object.values(this.S.players).map((p) => p.name));
    for (let i = 0; i < n; i++) {
      const base = content.botNames.find((b) => !used.has(`${b} (bot)`)) || `Bot ${i}`;
      const name = `${base} (bot)`; used.add(name);
      const id = "BOT" + crypto.randomBytes(3).toString("hex").toUpperCase();
      this.S.players[id] = { id, name, bot: true, joinedAt: now(), status: "human", notices: [] };
      if (this.S.phase === "round") this.lateJoin(id);
    }
    this.log(`${n} bots added`);
    this.changed();
  }
  removeBots() {
    for (const p of Object.values(this.S.players)) if (p.bot) this.removePlayer(p.id);
    this.log("bots removed");
    this.changed();
  }
  removePlayer(pid) {
    delete this.S.players[pid];
    for (const t of this.S.teams) {
      t.members = t.members.filter((m) => m !== pid);
      delete t.roles[pid];
      for (const k of t.keys) if (k.holder === pid) { k.holder = null; k.revealed = true; }
    }
  }

  // ── team formation ───────────────────────────────────────────────────
  pairKey(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }
  formTeams(ids) {
    const n = ids.length;
    if (!n) return [];
    const k = Math.max(1, Math.round(n / this.S.config.teamSize));
    const cap = Math.ceil(n / k);
    const rng = makeRng(`${this.S.seed}|teams|${this.S.round}`);
    let best = null, bestCost = Infinity;
    for (let iter = 0; iter < 80; iter++) {
      const order = rng.shuffle(ids);
      const groups = Array.from({ length: k }, () => []);
      for (const id of order) {
        let bi = -1, bc = Infinity;
        for (let g = 0; g < k; g++) {
          if (groups[g].length >= cap) continue;
          let c = groups[g].reduce((s, m) => s + (this.S.pairs[this.pairKey(id, m)] || 0) * 10, 0);
          c += groups[g].length * 0.5; // keep sizes even
          const isBot = this.S.players[id].bot;
          c += groups[g].filter((m) => this.S.players[m].bot === isBot).length * 0.1; // spread humans
          if (c < bc) { bc = c; bi = g; }
        }
        groups[bi].push(id);
      }
      const cost = groups.reduce((s, g) => s + g.reduce((s2, a, i) => s2 + g.slice(i + 1).reduce((s3, b) => s3 + (this.S.pairs[this.pairKey(a, b)] || 0), 0), 0), 0);
      if (cost < bestCost) { bestCost = cost; best = groups; }
      if (cost === 0) break;
    }
    return best.filter((g) => g.length);
  }

  assignRoles(team) {
    const pz = this.puzzleOf(team);
    const humans = makeRng(`${this.S.seed}|roles|${this.S.round}|${team.id}|${team.lap || 0}`).shuffle(this.humans(team));
    team.roles = {};
    if (!humans.length) return;
    const R = pz.roles.length;
    for (let i = 0; i < Math.max(R, humans.length); i++) {
      const pid = humans[i % humans.length];
      const role = pz.roles[i % R].id;
      team.roles[pid] = team.roles[pid] || [];
      if (!team.roles[pid].includes(role)) team.roles[pid].push(role);
    }
  }

  lateJoin(pid) {
    const pool = this.humanTeams();
    if (!pool.length) return;
    const t = pool.slice().sort((a, b) => a.members.length - b.members.length)[0];
    t.members.push(pid);
    if (!this.S.players[pid].bot) {
      const pz = this.puzzleOf(t);
      const counts = pz.roles.map((r) => ({ id: r.id, n: Object.values(t.roles).filter((rs) => rs.includes(r.id)).length }));
      counts.sort((a, b) => a.n - b.n);
      t.roles[pid] = [counts[0].id];
    }
  }

  // ── phases ───────────────────────────────────────────────────────────
  start() {
    if (this.S.phase !== "lobby") return { error: "Game already started" };
    if (!this.running()) return { error: "Nothing is running. Run an event or start test mode first." };
    this.S.phase = "briefing";
    this.S.phaseStartedAt = now();
    // every phone plays the film on the same clock, then counts down to round 1 together
    this.S.phaseEndsAt = this.S.config.autoStart ? now() + FILM_END_MS + BRIEF_COUNTDOWN_MS : null;
    this.S.clockStart = now();
    this.log("Briefing started", "phase");
    this.changed();
    return { ok: true };
  }

  next() {
    const S = this.S;
    if (S.phase === "lobby") return this.start();
    if (S.phase === "briefing") return this.startRound(1);
    if (S.phase === "round") return this.endRound();
    if (S.phase === "intermission") {
      if (S.vote && !S.vote.result) return this.closeVote();
      if (S.round < S.config.rounds.length) return this.startRound(S.round + 1);
      return this.startFinale();
    }
    if (S.phase === "finale") return this.endGame(S.finale && S.finale.success ? "humans" : "zombies");
    return { error: "Nothing to advance" };
  }

  startRound(n) {
    const S = this.S;
    const ids = Object.keys(S.players);
    if (!ids.length) return { error: "No players have joined yet" };
    S.round = n;
    S.phase = "round";
    S.phaseStartedAt = now();
    S.phaseEndsAt = now() + S.config.roundMinutes * 60000;
    S.allSolvedAt = null;
    S.vote = null;
    // humans form the round's teams; the Hive (zombies + contained) forms its own hidden teams
    const hiveIds = S.outbreakDone ? ids.filter((id) => this.isHiveSide(S.players[id])) : [];
    const humanIds = ids.filter((id) => !hiveIds.includes(id));
    const groups = this.formTeams(humanIds);
    const rng = makeRng(`${S.seed}|keys|${n}`);
    S.teams = groups.map((members, idx) => {
      const [name, color] = content.teams[idx % content.teams.length];
      return {
        id: `r${n}t${idx}`, idx, name: idx >= content.teams.length ? `${name}-${Math.floor(idx / content.teams.length) + 1}` : name, color,
        members, code: rng.digits(3), keys: [], stage: "keys", enteredAt: null, solvedAt: null,
        roles: {}, hintsGiven: 0, wrongUntil: 0, doorWrongUntil: 0, attempts: 0,
        live: { wave: { f: 1, a: 50, p: 0 }, holding: {}, holdStart: null },
        bot: { keysAt: 0, roomAt: 0 },
      };
    });
    // pair history (for reshuffling next round)
    for (const t of S.teams) for (let i = 0; i < t.members.length; i++) for (let j = i + 1; j < t.members.length; j++) {
      const k = this.pairKey(t.members[i], t.members[j]); S.pairs[k] = (S.pairs[k] || 0) + 1;
    }
    // key fragments: each held by a human in a DIFFERENT team, spread across teams and people
    const load = {};
    const holders = S.teams.flatMap((t) => t.members);
    for (const t of S.teams) {
      const usedTeams = new Set();
      t.keys = ["A", "B", "C"].map((label, i) => {
        let pool = holders.filter((p) => !t.members.includes(p));
        if (!pool.length) pool = t.members.slice();
        pool = rng.shuffle(pool).sort((a, b) => {
          const ta = this.team(a)?.id, tb = this.team(b)?.id;
          return ((usedTeams.has(ta) ? 1 : 0) - (usedTeams.has(tb) ? 1 : 0)) || ((load[a] || 0) - (load[b] || 0));
        });
        const holder = pool[0];
        load[holder] = (load[holder] || 0) + 1;
        usedTeams.add(this.team(holder)?.id);
        return { label, digit: t.code[i], holder, revealed: false };
      });
      this.assignRoles(t);
      const sp = S.config.botSpeed || 1;
      t.bot.keysAt = now() + (20 + Math.random() * 50) * 1000 / sp;
    }
    S.possibleTotal += S.teams.length;
    // the Hive
    S.hive.pending = [];
    S.hive.roundSolves = 0;
    if (hiveIds.length) {
      const k = Math.max(1, Math.round(hiveIds.length / S.config.teamSize));
      const order = makeRng(`${S.seed}|hiveteams|${n}`).shuffle(hiveIds);
      const hg = Array.from({ length: k }, () => []);
      order.forEach((id, i) => hg[i % k].push(id));
      hg.filter((g) => g.length).forEach((members, idx) => {
        const t = {
          id: `r${n}h${idx}`, idx, hive: true, name: `HIVE-${String.fromCharCode(65 + idx)}`, color: "#8bc34a",
          members, keys: [], stage: "scent", enteredAt: null, solvedAt: null, solves: 0, bites: 0, lap: 0,
          puzzleId: puzzles.hive[(n + idx) % puzzles.hive.length],
          roles: {}, hintsGiven: 0, wrongUntil: 0, doorWrongUntil: 0, attempts: 0,
          live: { wave: { f: 1, a: 50, p: 0 }, holding: {}, holdStart: null },
          bot: { keysAt: 0, roomAt: 0 },
        };
        S.teams.push(t);
        this.openHiveDoor(t);
      });
    }
    this.log(`Round ${n}: ${this.puzzle().title} · ${groups.length} teams${hiveIds.length ? ` · ${this.hiveTeams().length} hive` : ""}`, "phase");
    this.changed();
    return { ok: true };
  }

  // A hive team stands at the hatch of its next room. It opens with the door code of a human team
  // that's still hunting for fragments (zombies eavesdrop), or rusts open after hiveDoorSeconds.
  openHiveDoor(t) {
    const S = this.S;
    const hunting = this.humanTeams().filter((h) => h.stage === "keys");
    const rng = makeRng(`${S.seed}|scent|${S.round}|${t.id}|${t.lap}`);
    const prey = hunting.length ? rng.pick(hunting) : null;
    t.stage = "scent";
    t.scent = prey ? { teamId: prey.id } : null;
    t.doorOpensAt = now() + (prey ? S.config.hiveDoorSeconds * 1000 : 0);
    t.enteredAt = null;
    t.hintsGiven = 0;
    this.assignRoles(t);
    const sp = S.config.botSpeed || 1;
    t.bot.keysAt = now() + (20 + Math.random() * 50) * 1000 / sp;
    t.bot.roomAt = 0;
    if (!prey) this.enterRoom(t);
  }
  enterRoom(t) {
    t.stage = "room"; t.enteredAt = now();
    t.bot.roomAt = now() + (60 + Math.random() * 120) * 1000 / (this.S.config.botSpeed || 1);
  }
  hiveFed(t, by) {
    const S = this.S;
    const active = t.members.filter((m) => S.players[m]?.status === "zombie").length;
    const gain = Math.max(active ? 1 : 0, Math.ceil(active / 2));
    t.stage = "fed"; t.solvedAt = now(); t.solves++; t.bites += gain;
    t.nextAt = now() + 12000;
    S.hive.solves++; S.hive.roundSolves++;
    this.log(`${t.name} cleared ${this.puzzleOf(t).title}${by ? ` (${by})` : ""}: +${gain} bite${gain === 1 ? "" : "s"}`, "zombie");
    // all-bot hive teams bite at once
    if (!this.humans(t).length) this.botBites(t);
  }
  botBites(t) {
    while (t.bites > 0) {
      const targets = this.biteTargets();
      if (!targets.length) break;
      const v = targets[Math.floor(Math.random() * targets.length)];
      t.bites--;
      const by = t.members.find((m) => this.S.players[m]?.status === "zombie") || t.members[0];
      this.S.hive.pending.push({ by, target: v.id, at: now() });
      this.log(`${t.name} marked ${v.name}`, "zombie");
    }
  }
  nextHiveRoom(t) {
    const i = puzzles.hive.indexOf(t.puzzleId);
    t.puzzleId = puzzles.hive[(i + 1) % puzzles.hive.length];
    t.lap++;
    this.openHiveDoor(t);
  }

  endRound() {
    const S = this.S;
    if (S.phase !== "round") return { error: "Not in a round" };
    const turned = this.applyBites();
    S.history.push({ round: S.round, room: this.puzzle().id, solved: this.humanTeams().filter((t) => t.stage === "solved").length, teams: this.humanTeams().length, hive: S.hive.roundSolves, turned });
    S.phase = "intermission";
    S.phaseStartedAt = now();
    S.phaseEndsAt = null;
    for (const t of S.teams) { t.live.holding = {}; t.live.holdStart = null; }
    if (S.round >= S.config.outbreakAfter && !S.outbreakDone) { S.outbreakRound = S.round; this.outbreak(); }
    else if (S.outbreakDone && S.round > (S.outbreakRound || S.config.outbreakAfter)) this.openVote();
    // no vote this time: the break countdown starts now (longer after the outbreak news, there's a lot to take in)
    if (!(S.vote && !S.vote.result) && S.config.autoStart) S.phaseEndsAt = now() + S.config.breakSeconds * 1000 * (S.outbreakRound === S.round ? 1.5 : 1);
    this.log(`Round ${S.round} over`, "phase");
    this.changed();
    return { ok: true };
  }

  outbreak() {
    const S = this.S;
    const pool = Object.values(S.players).filter((p) => p.status === "human");
    const count = Math.max(1, Math.round(pool.length / 15));
    const rng = makeRng(`${S.seed}|outbreak`);
    const chosen = rng.shuffle(pool).slice(0, count);
    for (const p of chosen) this.infect(p.id, "zero");
    S.outbreakDone = true;
    S.outbreakAt = now();
    this.log(`OUTBREAK: ${chosen.map((p) => p.name).join(", ")} turned`, "zombie");
  }

  infect(pid, how = "bite") {
    const p = this.S.players[pid];
    if (!p || p.status !== "human") return;
    p.status = "zombie";
    p.infectedRound = this.S.round;
    p.patientZero = how === "zero";
    p.notices = p.notices || [];
    p.notices.push({ id: crypto.randomBytes(3).toString("hex"), kind: how === "zero" ? "infected" : "bitten", text: how === "zero" ? content.zombieWelcome : content.bittenText });
  }

  // round over: everyone the Hive marked turns now (bites from a zombie who got contained still land)
  applyBites() {
    const S = this.S;
    let n = 0;
    for (const b of S.hive.pending) {
      if (S.players[b.target]?.status === "human") {
        this.infect(b.target, "bite");
        n++;
        this.log(`${this.name(b.target)} turned (marked by ${this.name(b.by)})`, "zombie");
      }
    }
    S.hive.pending = [];
    return n;
  }

  openVote() {
    this.S.vote = { endsAt: now() + this.S.config.voteSeconds * 1000, votes: {}, result: null };
    for (const p of Object.values(this.S.players)) if (p.bot) p.botVoteAt = now() + (3 + Math.random() * 15) * 1000 / (this.S.config.botSpeed || 1);
  }

  closeVote() {
    const S = this.S;
    if (!S.vote || S.vote.result) return { error: "No open vote" };
    const tally = {};
    for (const t of Object.values(S.vote.votes)) tally[t] = (tally[t] || 0) + 1;
    const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    const voters = Object.keys(S.vote.votes).length;
    const need = Math.max(2, Math.ceil(voters * 0.15));
    let result;
    if (!sorted.length || sorted[0][1] < need || (sorted[1] && sorted[1][1] === sorted[0][1])) {
      result = { none: true, text: "No clear majority. Nobody is scanned this time." };
    } else {
      const [pid, votes] = sorted[0];
      const p = S.players[pid];
      if (p && p.status === "zombie" && p.infectedRound === S.round) {
        // turned this very round: the vector hasn't settled yet, ARC-7 brings them back
        p.status = "human"; p.patientZero = false; p.infectedRound = null;
        p.notices = (p.notices || []).filter((x) => x.kind !== "bitten");
        p.notices.push({ id: crypto.randomBytes(3).toString("hex"), kind: "cured", text: content.curedText });
        result = { pid, name: p.name, votes, infected: true, cured: true, text: `${p.name} was INFECTED, but caught early. ARC-7 brings them back: they're human again.` };
        this.log(`Vote: ${p.name} cured (fresh infection)`, "vote");
      } else if (p && p.status === "zombie") {
        p.status = "contained";
        result = { pid, name: p.name, votes, infected: true, text: `${p.name} is INFECTED. Contained: no more bites, and their hand won't count at 01:47.` };
        this.log(`Vote: ${p.name} contained (infected)`, "vote");
      } else {
        S.penalty += 0.05;
        result = { pid, name: p ? p.name : "?", votes, infected: false, text: `${p ? p.name : "They"} is CLEAN. The scan wasted precious ARC-7.` };
        this.log(`Vote: ${p ? p.name : pid} scanned clean`, "vote");
      }
    }
    result.top = sorted.slice(0, 5).map(([pid, n]) => ({ name: this.name(pid), votes: n }));
    S.vote.result = result;
    if (S.phase === "intermission" && S.config.autoStart) S.phaseEndsAt = now() + S.config.breakSeconds * 1000;
    this.changed();
    return { ok: true };
  }

  finaleNumbers() {
    const S = this.S;
    const rate = S.possibleTotal ? S.solvedTotal / S.possibleTotal : 0;
    const frac = Math.min(0.95, Math.max(0.5, 0.75 - 0.25 * rate + S.penalty));
    const active = this.activePlayers();
    // never more than the humans actually standing: if the hive is big, every last survivor must hold
    const humans = active.filter((p) => p.status === "human").length;
    const required = Math.max(1, Math.min(humans, Math.ceil(frac * active.length)));
    return { rate, frac, active: active.length, required, allHands: humans > 0 && required === humans };
  }

  startFinale() {
    const S = this.S;
    S.phase = "finale";
    S.phaseStartedAt = now();
    S.phaseEndsAt = now() + S.config.finaleSeconds * 1000;
    S.vote = null;
    S.finale = { holding: {}, okSince: null, success: false };
    for (const p of Object.values(S.players)) if (p.bot) p.botHoldAt = now() + (4 + Math.random() * 12) * 1000 / (S.config.botSpeed || 1);
    this.log("FINALE: the 01:47 reversal", "phase");
    this.changed();
    return { ok: true };
  }

  endGame(result) {
    const S = this.S;
    S.phase = "ended";
    S.phaseStartedAt = now();
    S.phaseEndsAt = null;
    S.result = result;
    this.log(`GAME OVER: ${result === "humans" ? "humans win" : "zombies win"}`, "phase");
    this.changed();
    return { ok: true };
  }

  reset(keepPlayers = true) {
    const keep = { config: this.S.config, registrationOpen: this.S.registrationOpen, eventId: this.S.eventId, testMode: this.S.testMode };
    if (keepPlayers) {
      keep.players = {};
      for (const [id, p] of Object.entries(this.S.players)) keep.players[id] = { id, name: p.name, bot: p.bot, joinedAt: p.joinedAt, status: "human", notices: [] };
    }
    this.S = freshState(keep);
    this.variantCache = {};
    this.lastSent = {};
    this.log("Game reset", "phase");
    this.changed();
    return { ok: true };
  }

  // ── player actions ───────────────────────────────────────────────────
  act(pid, msg = {}) {
    const S = this.S;
    const p = S.players[pid];
    if (!p) return { error: "Not in the game" };
    const t = this.team(pid);
    switch (msg.type) {
      case "door": {
        if (S.phase === "round" && t?.hive && t.stage === "scent") {
          if (t.doorWrongUntil > now()) return { error: "The hatch is jammed for a moment…" };
          const prey = t.scent && this.teamById(t.scent.teamId);
          if (!prey || String(msg.code) !== prey.code) { t.doorWrongUntil = now() + 3000; this.changed(); return { ok: false, wrong: true }; }
          this.enterRoom(t);
          this.log(`${t.name} broke in with ${prey.name}'s code (${p.name})`, "zombie");
          this.changed();
          return { ok: true };
        }
        if (S.phase !== "round" || !t || t.stage !== "keys") return { error: "The door isn't waiting for a code" };
        if (t.doorWrongUntil > now()) return { error: "Keypad locked for a moment…" };
        if (String(msg.code) !== t.code) { t.doorWrongUntil = now() + 3000; this.changed(); return { ok: false, wrong: true }; }
        this.enterRoom(t);
        this.log(`${t.name} unlocked their door (${p.name})`, "team");
        this.changed();
        return { ok: true };
      }
      case "answer": {
        if (S.phase !== "round" || !t || t.stage !== "room") return { error: "Nothing to answer right now" };
        if (t.wrongUntil > now()) return { error: "Terminal cooling down…", wait: t.wrongUntil - now() };
        t.attempts++;
        const pz = this.puzzleOf(t);
        if (!pz.check(this.variant(t), msg.answer)) { t.wrongUntil = now() + 4000; this.changed(); return { ok: false, wrong: true }; }
        if (t.hive) this.hiveFed(t, p.name);
        else if (pz.hold) { t.stage = "hold"; this.log(`${t.name} entered the reversal code`, "team"); }
        else this.solve(t, p.name);
        this.changed();
        return { ok: true };
      }
      case "hold": {
        if (S.phase === "finale") {
          if (msg.down) S.finale.holding[pid] = now(); else delete S.finale.holding[pid];
          this.changed();
          return { ok: true };
        }
        if (!t || t.stage !== "hold") return { error: "Not now" };
        if (msg.down) t.live.holding[pid] = now(); else { delete t.live.holding[pid]; t.live.holdStart = null; }
        this.checkHold(t);
        this.changed();
        return { ok: true };
      }
      case "wave": {
        if (!t || t.stage !== "room") return { error: "Not now" };
        const w = { f: clamp(+msg.f, 1, 6), a: clamp(+msg.a, 10, 100), p: ((+msg.p % 360) + 360) % 360 };
        t.live.wave = w;
        for (const m of t.members) this.emitTo(m, "live", { wave: w });
        return { ok: true };
      }
      case "ping": {
        if (!t) return { error: "No team" };
        const key = t.keys.find((k) => k.label === msg.label);
        if (!key || !key.holder) return { error: "No such fragment" };
        const holder = S.players[key.holder];
        if (holder?.bot) {
          setTimeout(() => { key.revealed = true; this.changed(); }, 2500);
        } else {
          this.emitTo(key.holder, "pinged", { from: p.name, team: t.name, color: t.color, label: key.label, digit: key.digit });
        }
        return { ok: true };
      }
      case "vote": {
        if (!S.vote || S.vote.result) return { error: "Voting is closed" };
        if (msg.target === pid) return { error: "You can't vote for yourself" };
        if (msg.target && !S.players[msg.target]) return { error: "Unknown player" };
        if (msg.target) S.vote.votes[pid] = msg.target; else delete S.vote.votes[pid];
        this.changed();
        return { ok: true };
      }
      case "bite": {
        if (S.phase !== "round" || !t?.hive || p.status !== "zombie") return { error: "Only a hunting zombie can bite" };
        if (!(t.bites > 0)) return { error: "Your hive has no bite ready. Clear a room to feed." };
        const target = this.biteTargets().find((x) => x.id === msg.target);
        if (!target) return { error: "You can't reach them: their team has sealed its room, or someone already marked them." };
        t.bites--;
        S.hive.pending.push({ by: pid, target: target.id, at: now() });
        this.log(`${p.name} marked ${target.name}`, "zombie");
        this.changed();
        return { ok: true };
      }
      case "ack": {
        p.notices = (p.notices || []).filter((n) => n.id !== msg.id);
        this.changed();
        return { ok: true };
      }
      default:
        return { error: "Unknown action" };
    }
  }

  solve(t, by) {
    t.stage = "solved";
    t.solvedAt = now();
    this.S.solvedTotal++;
    this.log(`${t.name} solved ${this.puzzle().title}${by ? ` (${by})` : ""}`, "team");
    if (this.humanTeams().every((x) => x.stage === "solved")) this.S.allSolvedAt = now();
  }

  checkHold(t) {
    const need = this.humans(t).filter((m) => this.connected(m));
    const all = need.length === 0 || need.every((m) => t.live.holding[m]);
    if (all && !t.live.holdStart) t.live.holdStart = now();
    if (!all) t.live.holdStart = null;
  }

  // ── timers + bots ────────────────────────────────────────────────────
  tick() {
    const S = this.S;
    const tnow = now();
    let dirty = false;
    if (S.phase === "round") {
      for (const t of S.teams) {
        const hasHumans = this.humans(t).length > 0;
        if (t.hive) {
          if (t.stage === "scent" && (tnow > t.doorOpensAt || (!hasHumans && tnow > t.bot.keysAt))) { this.enterRoom(t); dirty = true; }
          else if (t.stage === "room" && !hasHumans && tnow > t.bot.roomAt) { this.hiveFed(t); dirty = true; }
          else if (t.stage === "fed" && tnow > t.nextAt) {
            if (!hasHumans) this.botBites(t);
            this.nextHiveRoom(t); dirty = true;
          }
          continue;
        }
        if (!hasHumans) {
          if (t.stage === "keys" && tnow > t.bot.keysAt) { this.enterRoom(t); dirty = true; }
          else if ((t.stage === "room" || t.stage === "hold") && t.bot.roomAt && tnow > t.bot.roomAt) { this.solve(t); dirty = true; }
        }
        if (t.stage === "hold") {
          this.checkHold(t);
          if (t.live.holdStart && tnow - t.live.holdStart >= 3000) { this.solve(t); dirty = true; }
        }
      }
      if (tnow > S.phaseEndsAt) { this.endRound(); return; }
      if (S.config.autoAdvance && S.allSolvedAt && tnow - S.allSolvedAt > 20000) { this.endRound(); return; }
    }
    // auto-advance (no projector): briefing → round 1, and the break between rounds → next round / finale
    if (S.config.autoStart && S.phaseEndsAt && tnow > S.phaseEndsAt && (S.phase === "briefing" || (S.phase === "intermission" && !(S.vote && !S.vote.result)))) { this.next(); return; }
    if (S.phase === "intermission" && S.vote && !S.vote.result) {
      for (const p of Object.values(S.players)) {
        if (p.bot && p.botVoteAt && tnow > p.botVoteAt && !S.vote.votes[p.id]) {
          const cands = Object.values(S.players).filter((c) => c.id !== p.id && c.status !== "contained");
          // bots have a hunch: 40% chance they vote a real zombie
          const zs = cands.filter((c) => c.status === "zombie");
          const humans = cands.filter((c) => c.status === "human");
          const pool = p.status === "zombie" ? humans : cands; // zombie bots never vote out their own pack
          const pick = p.status !== "zombie" && zs.length && Math.random() < 0.4 ? zs[Math.floor(Math.random() * zs.length)] : pool[Math.floor(Math.random() * pool.length)];
          if (pick) { S.vote.votes[p.id] = pick.id; dirty = true; }
        }
      }
      if (tnow > S.vote.endsAt) { this.closeVote(); return; }
    }
    if (S.phase === "finale") {
      for (const p of Object.values(S.players)) if (p.bot && p.status === "human" && p.botHoldAt && tnow > p.botHoldAt && !S.finale.holding[p.id]) { S.finale.holding[p.id] = tnow; dirty = true; }
      const { required } = this.finaleNumbers();
      const holdingHumans = Object.keys(S.finale.holding).filter((id) => S.players[id]?.status === "human" && this.connected(id)).length;
      if (holdingHumans >= required) {
        if (!S.finale.okSince) { S.finale.okSince = tnow; dirty = true; }
        if (tnow - S.finale.okSince >= 3000) { S.finale.success = true; this.endGame("humans"); return; }
      } else if (S.finale.okSince) { S.finale.okSince = null; dirty = true; }
      if (tnow > S.phaseEndsAt) { this.endGame("zombies"); return; }
    }
    if (dirty) this.changed();
    // timers on screens tick client-side; still push once every 5s to keep everyone in sync
    if (tnow % 5000 < 1000) this.changed();
  }

  // ── views ────────────────────────────────────────────────────────────
  emitTo(pid, ev, data) {
    if (!this.io || !this.sockets[pid]) return;
    for (const sid of this.sockets[pid]) this.io.to(sid).emit(ev, data);
  }

  flush() {
    if (!this.io) return;
    for (const pid of Object.keys(this.sockets)) {
      if (!this.sockets[pid]?.size || !this.S.players[pid]) continue;
      const v = JSON.stringify(this.playerView(pid));
      if (this.lastSent[pid] === v) continue;
      this.lastSent[pid] = v;
      this.emitTo(pid, "state", JSON.parse(v));
    }
    const sv = JSON.stringify(this.screenView());
    if (sv !== this.lastSent.__screen) { this.lastSent.__screen = sv; this.io.to("screen").emit("screen", JSON.parse(sv)); }
    this.io.to("host").emit("host", this.hostView());
  }

  base() {
    const S = this.S;
    return {
      phase: S.phase, round: S.round, totalRounds: S.config.rounds.length,
      roomId: S.round ? S.config.rounds[S.round - 1] : null,
      roomTitle: S.round ? this.puzzle()?.title : null,
      phaseStartedAt: S.phaseStartedAt, phaseEndsAt: S.phaseEndsAt, clockStart: S.clockStart,
      outbreak: S.outbreakDone, anomalies: S.outbreakDone ? this.zombies().length : 0,
      contained: Object.values(S.players).filter((p) => p.status === "contained").length,
      playerCount: Object.keys(S.players).length,
      // what everyone can see of the Hive: how many hunts it finished (never who)
      hiveActivity: S.outbreakDone ? { solves: S.hive.solves, roundSolves: S.hive.roundSolves, marked: S.hive.pending.length } : null,
      // progress toward the full ARC-7 batch: rooms cleared vs every room still to be played
      cure: (() => {
        const left = Math.max(0, S.config.rounds.length - S.round) * Math.max(1, this.humanTeams().length);
        const total = S.possibleTotal + left;
        return total ? Math.round((S.solvedTotal / total) * 100) : 0;
      })(),
    };
  }

  teamsProgress() {
    return this.humanTeams().map((t) => ({ id: t.id, name: t.name, color: t.color, stage: t.stage, size: t.members.length, solvedAt: t.solvedAt }));
  }

  playerView(pid) {
    const S = this.S;
    const p = S.players[pid];
    const v = { ...this.base(), me: { id: pid, name: p.name, status: p.status, patientZero: !!p.patientZero }, notices: p.notices || [] };
    if (S.phase === "lobby") v.lobby = { names: Object.values(S.players).filter((x) => !x.bot).map((x) => x.name).slice(-60) };
    if (S.phase === "briefing") { v.briefing = content.briefing; v.film = content.film; }
    if (S.phase === "round" || S.phase === "intermission") {
      const t = this.team(pid);
      v.teams = this.teamsProgress();
      if (t) {
        const pz = this.puzzleOf(t);
        if (t.hive) { v.roomId = pz.id; v.roomTitle = pz.title; }
        v.team = {
          id: t.id, name: t.name, color: t.color, stage: t.stage, hive: !!t.hive,
          members: t.members.map((m) => ({ id: m, name: this.name(m), bot: !!S.players[m]?.bot, online: this.connected(m), roles: (t.roles[m] || []).map((r) => pz.roles.find((x) => x.id === r)) })),
          keys: t.keys.map((k) => {
            const ht = this.team(k.holder);
            return { label: k.label, holderId: k.holder, holder: k.holder ? this.name(k.holder) : "—", holderTeam: ht?.name, holderColor: ht?.color, holderBot: !!S.players[k.holder]?.bot, digit: k.revealed || t.stage !== "keys" ? k.digit : null };
          }),
          code: t.stage !== "keys" && !t.hive ? t.code : null,
          doorWrongUntil: t.doorWrongUntil,
        };
        if (t.hive) {
          const prey = t.scent && this.teamById(t.scent.teamId);
          Object.assign(v.team, {
            scent: prey ? { team: prey.name, color: prey.color, size: prey.members.length, stage: prey.stage } : null,
            doorOpensAt: t.doorOpensAt, solves: t.solves, nextAt: t.stage === "fed" ? t.nextAt : null,
            roomTitle: pz.title,
          });
        }
        v.carrying = [];
        for (const ot of S.teams) for (const k of ot.keys) if (k.holder === pid) v.carrying.push({ label: k.label, digit: k.digit, team: ot.name, color: ot.color, members: ot.members.map((m) => this.name(m)), done: ot.stage !== "keys" });
        if (S.phase === "round" && (t.stage === "room" || t.stage === "hold")) {
          const myRoles = t.roles[pid] || [];
          const view = pz.view(this.variant(t), myRoles);
          for (const [, panel] of Object.entries(view.panels)) {
            if (panel.kind === "locked") {
              const want = [panel.role, panel.also].filter(Boolean);
              panel.roleName = want.map((r) => pz.roles.find((x) => x.id === r)?.name).join(" / ");
              panel.who = t.members.filter((m) => (t.roles[m] || []).some((r) => want.includes(r))).map((m) => this.name(m));
            }
          }
          const hintsAvail = Math.max(t.hintsGiven, S.config.hintMinutes.filter((mn) => t.enteredAt && now() - t.enteredAt >= mn * 60000).length);
          v.room = {
            id: pz.id, title: pz.title, intro: pz.intro, objective: pz.objective,
            roles: pz.roles, myRoles, decals: view.decals, panels: view.panels, answer: view.answer,
            compass: !!view.compass, navInfo: view.navInfo || null,
            hints: pz.hints.slice(0, hintsAvail), nextHintAt: t.enteredAt && hintsAvail < pz.hints.length ? t.enteredAt + (S.config.hintMinutes[hintsAvail] || 99) * 60000 : null,
            wrongUntil: t.wrongUntil, wave: t.live.wave,
            hold: t.stage === "hold" ? { holding: Object.keys(t.live.holding).map((m) => this.name(m)), need: this.humans(t).filter((m) => this.connected(m)).map((m) => this.name(m)), since: t.live.holdStart, me: !!t.live.holding[pid] } : null,
          };
        }
        if (t.stage === "solved" || t.stage === "fed" || S.phase === "intermission") v.reveal = pz.reveal;
        v.roomIntro = pz.intro;
      }
    }
    if (S.phase === "intermission") {
      v.reveal = this.puzzle()?.reveal;
      if (S.outbreakDone && S.round === (S.outbreakRound || S.config.outbreakAfter)) v.outbreakNews = content.outbreak;
      if (S.vote) v.vote = {
        endsAt: S.vote.endsAt, myVote: S.vote.votes[pid] || null, count: Object.keys(S.vote.votes).length,
        candidates: Object.values(S.players).filter((c) => c.id !== pid && c.status !== "contained").map((c) => ({ id: c.id, name: c.name, met: !!S.pairs[this.pairKey(pid, c.id)] })),
        result: S.vote.result,
      };
      v.nextRoom = S.round < S.config.rounds.length ? puzzles.byId[S.config.rounds[S.round]].title : "THE 01:47 REVERSAL";
    }
    if (this.isHiveSide(p) && S.outbreakDone) {
      const t = this.team(pid);
      const hiveIds = Object.values(S.players).filter((z) => this.isHiveSide(z)).map((z) => z.id);
      v.hive = {
        contained: p.status === "contained",
        pack: hiveIds.filter((id) => id !== pid).map((id) => ({ name: this.name(id), contained: S.players[id].status === "contained" })),
        inHive: !!t?.hive,
        bites: t?.hive ? t.bites : 0,
        marked: S.hive.pending.filter((b) => t?.members.includes(b.by)).map((b) => this.name(b.target)),
        targets: t?.hive && t.bites > 0 && p.status === "zombie" ? this.biteTargets() : [],
        solves: S.hive.solves,
        intro: content.hiveIntro,
      };
    }
    if (S.phase === "finale") v.finale = this.finaleView(pid);
    if (S.phase === "ended") v.ended = this.endedView();
    return v;
  }

  finaleView(pid) {
    const S = this.S;
    const n = this.finaleNumbers();
    const holding = Object.keys(S.finale.holding).filter((id) => S.players[id]?.status === "human" && this.connected(id)).length;
    return { ...n, holding, okSince: S.finale.okSince, me: pid ? !!S.finale.holding[pid] : undefined };
  }

  endedView() {
    const S = this.S;
    const ps = Object.values(S.players);
    const content_ = content.ending[S.result] || content.ending.zombies;
    return {
      result: S.result, title: content_.title, text: content_.text,
      zombies: ps.filter((p) => p.status !== "human").map((p) => ({ name: p.name, zero: !!p.patientZero, contained: p.status === "contained" })),
      humans: ps.filter((p) => p.status === "human").length,
      solved: S.solvedTotal, possible: S.possibleTotal,
      history: S.history,
    };
  }

  screenView() {
    const S = this.S;
    const v = { ...this.base(), teams: this.teamsProgress() };
    if (S.phase === "lobby") v.lobby = { names: Object.values(S.players).filter((x) => !x.bot).map((x) => x.name) };
    if (S.phase === "briefing") { v.briefing = content.briefing; v.film = content.film; }
    if (S.phase === "round") v.intro = this.puzzle().intro;
    if (S.phase === "intermission") {
      v.reveal = this.puzzle()?.reveal;
      if (S.outbreakDone && S.round === (S.outbreakRound || S.config.outbreakAfter)) v.outbreakNews = content.outbreak;
      if (S.vote) v.vote = { endsAt: S.vote.endsAt, count: Object.keys(S.vote.votes).length, result: S.vote.result };
      v.nextRoom = S.round < S.config.rounds.length ? puzzles.byId[S.config.rounds[S.round]].title : "THE 01:47 REVERSAL";
    }
    if (S.phase === "finale") v.finale = this.finaleView();
    if (S.phase === "ended") v.ended = this.endedView();
    v.feed = S.log.filter((l) => l.kind === "team" || l.kind === "phase").slice(0, 6).map((l) => l.text);
    if (S.phase === "round" && S.outbreakDone && S.hive.roundSolves) v.feed.unshift(`Hive activity: ${S.hive.roundSolves} hunt${S.hive.roundSolves === 1 ? "" : "s"} completed this round`);
    return v;
  }

  hostView() {
    const S = this.S;
    const pz = S.round ? this.puzzle() : null;
    return {
      ...this.base(),
      config: S.config,
      registrationOpen: S.registrationOpen,
      store: store.mode(),
      registrations: this.regsFor(S.eventId),
      eventId: S.eventId,
      testMode: !S.eventId && !!S.testMode,
      events: Object.values(this.events).sort((a, b) => b.date.localeCompare(a.date)).map((e) => {
        const rs = this.regsFor(e.id);
        return { ...e, label: this.eventLabel(e), registered: rs.length, paid: rs.filter((r) => r.paid).length, listed: this.publicEvents().some((x) => x.id === e.id) };
      }),
      today: this.todayIST(),
      players: Object.values(S.players).map((p) => ({ id: p.id, name: p.name, bot: p.bot, status: p.status, zero: !!p.patientZero, online: this.connected(p.id), team: this.team(p.id)?.name })),
      teams: S.teams.map((t) => ({
        id: t.id, name: t.name, color: t.color, stage: t.stage, code: t.hive ? (t.scent ? this.teamById(t.scent.teamId)?.code : "—") : t.code, attempts: t.attempts,
        hive: !!t.hive, room: this.puzzleOf(t)?.title, solves: t.solves, bites: t.bites,
        answer: pz && S.phase === "round" && (t.stage === "room" || t.stage === "hold") ? this.variant(t).answer : null,
        members: t.members.map((m) => `${this.name(m)}${(t.roles[m] || []).length ? " [" + t.roles[m].join(",") + "]" : ""}`),
        keys: t.keys.map((k) => `${k.label}=${k.digit} ← ${k.holder ? this.name(k.holder) : "—"}`),
        enteredAt: t.enteredAt, solvedAt: t.solvedAt,
      })),
      zombie: { solves: S.hive.solves, pending: S.hive.pending.map((b) => `${this.name(b.by)} → ${this.name(b.target)}`) },
      vote: S.vote, finale: S.phase === "finale" ? this.finaleView() : null, result: S.result,
      penalty: S.penalty, solvedTotal: S.solvedTotal, possibleTotal: S.possibleTotal,
      log: S.log.slice(0, 80),
    };
  }

  // ── host actions ─────────────────────────────────────────────────────
  async hostAct(msg = {}) {
    const S = this.S;
    switch (msg.type) {
      case "start": return this.start();
      case "next": return this.next();
      case "endRound": return this.endRound();
      case "finale": return this.startFinale();
      case "addBots": this.addBots(Math.min(60, Math.max(1, +msg.n || 5))); return { ok: true };
      case "removeBots": this.removeBots(); return { ok: true };
      case "kick": this.removePlayer(msg.pid); this.changed(); return { ok: true };
      case "forceSolve": {
        const t = this.teamById(msg.teamId);
        if (!t || S.phase !== "round") return { error: "No team" };
        if (t.stage === "keys" || t.stage === "scent") this.enterRoom(t);
        else if (t.hive && t.stage === "room") this.hiveFed(t, "host");
        else if (!t.hive && t.stage !== "solved") this.solve(t, "host");
        this.changed(); return { ok: true };
      }
      case "hint": { const t = this.teamById(msg.teamId); if (!t) return { error: "No team" }; t.hintsGiven = Math.min(2, t.hintsGiven + 1); this.changed(); return { ok: true }; }
      case "extend": if (S.phaseEndsAt) { S.phaseEndsAt += (+msg.minutes || 2) * 60000; if (S.vote && !S.vote.result) S.vote.endsAt += (+msg.minutes || 1) * 60000; this.changed(); } return { ok: true };
      case "infect": this.infect(msg.pid, S.outbreakDone ? "bite" : "zero"); if (!S.outbreakDone) { S.outbreakDone = true; S.outbreakRound = S.round; } this.changed(); return { ok: true };
      case "cure": { const p = S.players[msg.pid]; if (p) { p.status = "human"; p.patientZero = false; } this.changed(); return { ok: true }; }
      case "config": {
        const allowed = ["teamSize", "outbreakAfter", "roundMinutes", "voteSeconds", "finaleSeconds", "autoAdvance", "botSpeed", "hiveDoorSeconds", "autoStart", "breakSeconds"];
        if (!allowed.includes(msg.key)) return { error: "Unknown setting" };
        S.config[msg.key] = typeof DEFAULT_CONFIG[msg.key] === "boolean" ? !!msg.value : Number(msg.value);
        // switching auto-start mid-break starts or stops the phones' countdown
        if (msg.key === "autoStart" && (S.phase === "briefing" || (S.phase === "intermission" && !(S.vote && !S.vote.result)))) {
          S.phaseEndsAt = S.config.autoStart ? (S.phase === "briefing" ? Math.max(now(), S.phaseStartedAt + FILM_END_MS) + BRIEF_COUNTDOWN_MS : now() + S.config.breakSeconds * 1000) : null;
        }
        this.changed(); return { ok: true };
      }
      case "reset": return this.reset(msg.keepPlayers !== false);
      case "registrationOpen": S.registrationOpen = !!msg.value; this.changed(); return { ok: true };
      case "paid": return this.setPaid(msg.ticket, msg.paid);
      case "walkin": return this.register({ name: msg.name, phone: msg.phone }, { walkIn: true, paid: true });
      case "createEvent": return this.saveEvent(msg);
      case "updateEvent": return this.saveEvent(msg, msg.id);
      case "deleteEvent": return this.deleteEvent(msg.id, msg.force === true);
      case "stopGame": return this.stopGame();
      case "setEvent": return this.setEvent(msg.id);
      case "eventRegs": return { ok: true, registrations: this.regsFor(msg.id) };
      case "deleteReg": return this.deleteReg(msg.ticket);
      default: return { error: "Unknown host action" };
    }
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo)); }

module.exports = new Engine();
