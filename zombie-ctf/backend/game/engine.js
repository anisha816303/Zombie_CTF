/*
  Zombie CTF game engine. ONE game at a time, all state in memory, snapshotted to the store.

  Phases:  lobby → briefing → round(1) → intermission → round(2) → … → round(6) → intermission → finale → ended
  In a round every team goes:  keys (find your 3 door-key fragments, held by people in OTHER teams)
                               → room (asymmetric puzzle in a 360° room, roles split the info)
                               → [hold] (Server Core only: everyone holds the breaker)
                               → solved
  Teams are fixed for a round and reshuffled between rounds to maximise new pairings.
  After round `outbreakAfter`, ~1 in 15 players secretly turn into zombies.
*/
const crypto = require("crypto");
const store = require("./store");
const content = require("./content");
const puzzles = require("./puzzles");
const { makeRng } = require("./rng");

const TICKET_CHARS = "ACDEFGHJKMNPQRTUVWXY34679";
const now = () => Date.now();

const DEFAULT_CONFIG = {
  teamSize: 4,
  outbreakAfter: 3,
  roundMinutes: 20,
  hintMinutes: [5, 9],
  voteSeconds: 60,
  finaleSeconds: 120,
  autoAdvance: true,
  botSpeed: 1,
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
    zombie: { tasks: {}, bites: {}, pending: [] },
    vote: null,
    finale: null,
    result: null,
    allSolvedAt: null,
    history: [],
    log: [],
    registrationOpen: keep.registrationOpen ?? true,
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
    this.hostKey = process.env.HOST_KEY || "chrysalis";
  }

  async init(io) {
    this.io = io;
    for (const r of await store.loadRegistrations()) this.regs[r.ticket] = r;
    const saved = await store.loadState();
    if (saved && saved.players) {
      this.S = { ...freshState(), ...saved, config: { ...DEFAULT_CONFIG, ...(saved.config || {}) } };
      console.log(`[engine] restored game: phase ${this.S.phase}, round ${this.S.round}, ${Object.keys(this.S.players).length} players`);
    }
    setInterval(() => this.tick(), 1000);
    if (!process.env.HOST_KEY) console.warn("[engine] HOST_KEY not set, using the default. Set HOST_KEY on Render before the event!");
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
  variant(team) {
    const key = `${this.S.seed}|${this.S.round}|${team.idx}`;
    if (!this.variantCache[key]) this.variantCache[key] = this.puzzle().generate(makeRng(key));
    return this.variantCache[key];
  }
  name(pid) { return this.S.players[pid]?.name || "?"; }
  humans(t) { return t.members.filter((m) => !this.S.players[m]?.bot); }
  activePlayers() { return Object.values(this.S.players).filter((p) => p.status !== "contained" && this.connected(p.id)); }
  zombies() { return Object.values(this.S.players).filter((p) => p.status === "zombie"); }
  // Hive hunger: only so many bites can land per round, so the infection grows steadily instead of doubling.
  biteBudget() { return Math.max(1, Math.ceil(Object.values(this.S.players).filter((p) => p.status === "human").length * 0.1)); }
  bitesLeft() { return Math.max(0, this.biteBudget() - (this.S.zombie.marked || 0)); }

  // ── registrations / check-in ─────────────────────────────────────────
  newTicket() {
    let t;
    do { t = Array.from({ length: 6 }, () => TICKET_CHARS[crypto.randomInt(TICKET_CHARS.length)]).join(""); } while (this.regs[t]);
    return t;
  }
  normTicket(t) { return String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  async register({ name, phone }, { walkIn = false, paid = false } = {}) {
    name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 40);
    phone = String(phone || "").replace(/[^0-9+]/g, "").slice(0, 15);
    if (name.length < 2) return { error: "Please enter your name." };
    if (!walkIn && phone.replace(/\D/g, "").length < 10) return { error: "Please enter a valid phone number." };
    if (!walkIn && !this.S.registrationOpen) return { error: "Registrations are closed." };
    if (phone && Object.values(this.regs).some((r) => r.phone === phone)) return { error: "This number is already registered. Ask at the check-in desk for your ticket." };
    const r = { ticket: this.newTicket(), name, phone, paid, paidAt: paid ? new Date() : null, walkIn, createdAt: new Date() };
    this.regs[r.ticket] = r;
    await store.saveRegistration(r);
    this.changed();
    return { ticket: r.ticket, name: r.name };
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
    const pz = this.puzzle();
    const humans = makeRng(`${this.S.seed}|roles|${this.S.round}|${team.idx}`).shuffle(this.humans(team));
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
    if (!this.S.teams.length) return;
    const t = this.S.teams.slice().sort((a, b) => a.members.length - b.members.length)[0];
    t.members.push(pid);
    if (!this.S.players[pid].bot) {
      const pz = this.puzzle();
      const counts = pz.roles.map((r) => ({ id: r.id, n: Object.values(t.roles).filter((rs) => rs.includes(r.id)).length }));
      counts.sort((a, b) => a.n - b.n);
      t.roles[pid] = [counts[0].id];
    }
  }

  // ── phases ───────────────────────────────────────────────────────────
  start() {
    if (this.S.phase !== "lobby") return { error: "Game already started" };
    this.S.phase = "briefing";
    this.S.phaseStartedAt = now();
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
    const groups = this.formTeams(ids);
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
    // key fragments: each held by someone in a DIFFERENT team, spread across teams and people
    const load = {};
    for (const t of S.teams) {
      const usedTeams = new Set();
      t.keys = ["A", "B", "C"].map((label, i) => {
        let pool = ids.filter((p) => !t.members.includes(p));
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
    // zombie hunger tasks
    S.zombie.tasks = {};
    S.zombie.bites = {};
    S.zombie.marked = 0;
    if (S.outbreakDone) for (const z of this.zombies()) this.assignTask(z.id);
    S.possibleTotal += S.teams.length;
    this.log(`Round ${n}: ${this.puzzle().title} · ${S.teams.length} teams`, "phase");
    this.changed();
    return { ok: true };
  }

  assignTask(zid) {
    const S = this.S;
    const own = this.team(zid);
    const others = S.teams.filter((t) => t !== own);
    const rng = makeRng(`${S.seed}|task|${S.round}|${zid}`);
    const fragChoices = [];
    for (const t of others) for (const k of t.keys) if (k.holder && k.holder !== zid && !S.players[k.holder]?.bot) fragChoices.push({ t, k });
    if (fragChoices.length && rng.next() < 0.5) {
      const { t, k } = rng.pick(fragChoices);
      S.zombie.tasks[zid] = { type: "frag", text: `Find out which digit ${this.name(k.holder)} is carrying (a key fragment for team ${t.name}).`, answer: k.digit, done: false };
    } else {
      const t = others.length ? rng.pick(others) : own;
      S.zombie.tasks[zid] = { type: "door", text: `Learn team ${t.name}'s 3-digit door code. They'll be saying it out loud.`, answer: t.code, done: false };
    }
  }

  endRound() {
    const S = this.S;
    if (S.phase !== "round") return { error: "Not in a round" };
    this.applyBites(null);
    S.history.push({ round: S.round, room: this.puzzle().id, solved: S.teams.filter((t) => t.stage === "solved").length, teams: S.teams.length });
    S.phase = "intermission";
    S.phaseStartedAt = now();
    S.phaseEndsAt = null;
    for (const t of S.teams) { t.live.holding = {}; t.live.holdStart = null; }
    if (S.round >= S.config.outbreakAfter && !S.outbreakDone) { S.outbreakRound = S.round; this.outbreak(); }
    else if (S.outbreakDone && S.round > (S.outbreakRound || S.config.outbreakAfter)) this.openVote();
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
    if (this.S.phase === "round" && this.S.outbreakDone) this.assignTask(pid);
  }

  applyBites(team) {
    const S = this.S;
    S.zombie.pending = S.zombie.pending.filter((b) => {
      if (team && !team.members.includes(b.target)) return true;
      const by = S.players[b.by];
      if (S.players[b.target]?.status === "human" && by && by.status === "zombie") {
        this.infect(b.target, "bite");
        this.log(`${this.name(b.target)} was bitten by ${this.name(b.by)}`, "zombie");
      }
      return false;
    });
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
      if (p && p.status === "zombie") {
        p.status = "contained";
        result = { pid, name: p.name, votes, infected: true, text: `${p.name} is INFECTED. Quarantined: they can no longer bite.` };
        this.log(`Vote: ${p.name} quarantined (infected)`, "vote");
      } else {
        S.penalty += 0.05;
        result = { pid, name: p ? p.name : "?", votes, infected: false, text: `${p ? p.name : "They"} is CLEAN. The scan wasted precious ARC-7.` };
        this.log(`Vote: ${p ? p.name : pid} scanned clean`, "vote");
      }
    }
    result.top = sorted.slice(0, 5).map(([pid, n]) => ({ name: this.name(pid), votes: n }));
    S.vote.result = result;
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
    const keep = { config: this.S.config, registrationOpen: this.S.registrationOpen };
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
        if (S.phase !== "round" || !t || t.stage !== "keys") return { error: "The door isn't waiting for a code" };
        if (t.doorWrongUntil > now()) return { error: "Keypad locked for a moment…" };
        if (String(msg.code) !== t.code) { t.doorWrongUntil = now() + 3000; this.changed(); return { ok: false, wrong: true }; }
        t.stage = "room"; t.enteredAt = now();
        const sp = S.config.botSpeed || 1;
        t.bot.roomAt = now() + (60 + Math.random() * 120) * 1000 / sp;
        this.log(`${t.name} unlocked their door (${p.name})`, "team");
        this.applyBites(t);
        this.changed();
        return { ok: true };
      }
      case "answer": {
        if (S.phase !== "round" || !t || t.stage !== "room") return { error: "Nothing to answer right now" };
        if (t.wrongUntil > now()) return { error: "Terminal cooling down…", wait: t.wrongUntil - now() };
        t.attempts++;
        const pz = this.puzzle();
        if (!pz.check(this.variant(t), msg.answer)) { t.wrongUntil = now() + 4000; this.changed(); return { ok: false, wrong: true }; }
        if (pz.hold) { t.stage = "hold"; this.log(`${t.name} entered the reversal code`, "team"); }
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
          this.emitTo(key.holder, "pinged", { from: p.name, team: t.name, color: t.color, label: key.label });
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
      case "task": {
        const task = S.zombie.tasks[pid];
        if (p.status !== "zombie" || !task || task.done) return { error: "No task" };
        if (String(msg.answer).trim() !== String(task.answer)) return { ok: false, wrong: true };
        task.done = true;
        S.zombie.bites[pid] = (S.zombie.bites[pid] || 0) + 1;
        this.log(`${p.name} (zombie) completed a hunger task`, "zombie");
        this.changed();
        return { ok: true };
      }
      case "bite": {
        if (p.status !== "zombie" || !(S.zombie.bites[pid] > 0)) return { error: "You have no bite ready" };
        const target = S.players[msg.target];
        if (!target || target.id === pid) return { error: "Pick someone" };
        if (this.bitesLeft() <= 0) return { error: "The hive is sated this round. Your bite fades; feed again next round." };
        S.zombie.bites[pid]--;
        S.zombie.marked = (S.zombie.marked || 0) + 1;
        S.zombie.pending.push({ by: pid, target: target.id, at: now() });
        this.log(`${p.name} marked ${target.name} for a bite`, "zombie");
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
    this.applyBites(t);
    if (this.S.teams.every((x) => x.stage === "solved")) this.S.allSolvedAt = now();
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
        if (!hasHumans) {
          if (t.stage === "keys" && tnow > t.bot.keysAt) { t.stage = "room"; t.enteredAt = tnow; t.bot.roomAt = tnow + (60 + Math.random() * 120) * 1000 / (S.config.botSpeed || 1); dirty = true; }
          else if ((t.stage === "room" || t.stage === "hold") && t.bot.roomAt && tnow > t.bot.roomAt) { this.solve(t); dirty = true; }
        }
        if (t.stage === "hold") {
          this.checkHold(t);
          if (t.live.holdStart && tnow - t.live.holdStart >= 3000) { this.solve(t); dirty = true; }
        }
      }
      // bot zombies: do their task + bite a random human after a while
      for (const z of this.zombies()) {
        if (!z.bot) continue;
        const task = S.zombie.tasks[z.id];
        if (task && !task.done && tnow - S.phaseStartedAt > 90000 / (S.config.botSpeed || 1)) {
          task.done = true;
          const humans = Object.values(S.players).filter((p) => p.status === "human" && p.id !== z.id);
          if (humans.length && Math.random() < 0.5 && this.bitesLeft() > 0) { S.zombie.marked = (S.zombie.marked || 0) + 1; S.zombie.pending.push({ by: z.id, target: humans[Math.floor(Math.random() * humans.length)].id, at: tnow }); this.log(`${z.name} (bot zombie) marked a bite`, "zombie"); }
          dirty = true;
        }
      }
      if (tnow > S.phaseEndsAt) { this.endRound(); return; }
      if (S.config.autoAdvance && S.allSolvedAt && tnow - S.allSolvedAt > 20000) { this.endRound(); return; }
    }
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
      // progress toward the full ARC-7 batch: rooms cleared vs every room still to be played
      cure: (() => {
        const left = Math.max(0, S.config.rounds.length - S.round) * Math.max(1, S.teams.length);
        const total = S.possibleTotal + left;
        return total ? Math.round((S.solvedTotal / total) * 100) : 0;
      })(),
    };
  }

  teamsProgress() {
    return this.S.teams.map((t) => ({ id: t.id, name: t.name, color: t.color, stage: t.stage, size: t.members.length, solvedAt: t.solvedAt }));
  }

  playerView(pid) {
    const S = this.S;
    const p = S.players[pid];
    const v = { ...this.base(), me: { id: pid, name: p.name, status: p.status, patientZero: !!p.patientZero }, notices: p.notices || [] };
    if (S.phase === "lobby") v.lobby = { names: Object.values(S.players).filter((x) => !x.bot).map((x) => x.name).slice(-60) };
    if (S.phase === "briefing") v.briefing = content.briefing;
    if (S.phase === "round" || S.phase === "intermission") {
      const t = this.team(pid);
      v.teams = this.teamsProgress();
      if (t) {
        const pz = this.puzzle();
        v.team = {
          id: t.id, name: t.name, color: t.color, stage: t.stage,
          members: t.members.map((m) => ({ id: m, name: this.name(m), bot: !!S.players[m]?.bot, online: this.connected(m), roles: (t.roles[m] || []).map((r) => pz.roles.find((x) => x.id === r)) })),
          keys: t.keys.map((k) => {
            const ht = this.team(k.holder);
            return { label: k.label, holderId: k.holder, holder: k.holder ? this.name(k.holder) : "—", holderTeam: ht?.name, holderColor: ht?.color, holderBot: !!S.players[k.holder]?.bot, digit: k.revealed || t.stage !== "keys" ? k.digit : null };
          }),
          code: t.stage !== "keys" ? t.code : null,
          doorWrongUntil: t.doorWrongUntil,
        };
        v.carrying = [];
        for (const ot of S.teams) for (const k of ot.keys) if (k.holder === pid) v.carrying.push({ label: k.label, digit: k.digit, team: ot.name, color: ot.color, members: ot.members.map((m) => this.name(m)), done: ot.stage !== "keys" });
        if (S.phase === "round" && t.stage !== "keys") {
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
        if (t.stage === "solved" || S.phase === "intermission") v.reveal = pz.reveal;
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
    if (p.status === "zombie" && S.outbreakDone) {
      const task = S.zombie.tasks[pid];
      v.hive = {
        pack: this.zombies().filter((z) => z.id !== pid).map((z) => z.name),
        task: task ? { text: task.text, done: task.done, type: task.type } : null,
        bites: S.zombie.bites[pid] || 0,
        hiveLeft: this.bitesLeft(), hiveBudget: this.biteBudget(),
        pending: S.zombie.pending.filter((b) => b.by === pid).map((b) => this.name(b.target)),
        targets: Object.values(S.players).filter((c) => c.status === "human" && c.id !== pid).map((c) => ({ id: c.id, name: c.name })),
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
    if (S.phase === "briefing") v.briefing = content.briefing;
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
      registrations: Object.values(this.regs).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
      players: Object.values(S.players).map((p) => ({ id: p.id, name: p.name, bot: p.bot, status: p.status, zero: !!p.patientZero, online: this.connected(p.id), team: this.team(p.id)?.name })),
      teams: S.teams.map((t) => ({
        id: t.id, name: t.name, color: t.color, stage: t.stage, code: t.code, attempts: t.attempts,
        answer: pz && S.phase === "round" ? this.variant(t).answer : null,
        members: t.members.map((m) => `${this.name(m)}${(t.roles[m] || []).length ? " [" + t.roles[m].join(",") + "]" : ""}`),
        keys: t.keys.map((k) => `${k.label}=${k.digit} ← ${k.holder ? this.name(k.holder) : "—"}`),
        enteredAt: t.enteredAt, solvedAt: t.solvedAt,
      })),
      zombie: { tasks: Object.entries(S.zombie.tasks).map(([id, t]) => ({ name: this.name(id), ...t })), pending: S.zombie.pending.map((b) => `${this.name(b.by)} → ${this.name(b.target)}`) },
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
      case "forceSolve": { const t = this.teamById(msg.teamId); if (!t || S.phase !== "round") return { error: "No team" }; if (t.stage === "keys") { t.stage = "room"; t.enteredAt = now(); } else this.solve(t, "host"); this.changed(); return { ok: true }; }
      case "hint": { const t = this.teamById(msg.teamId); if (!t) return { error: "No team" }; t.hintsGiven = Math.min(2, t.hintsGiven + 1); this.changed(); return { ok: true }; }
      case "extend": if (S.phaseEndsAt) { S.phaseEndsAt += (+msg.minutes || 2) * 60000; if (S.vote && !S.vote.result) S.vote.endsAt += (+msg.minutes || 1) * 60000; this.changed(); } return { ok: true };
      case "infect": this.infect(msg.pid, S.outbreakDone ? "bite" : "zero"); if (!S.outbreakDone) { S.outbreakDone = true; S.outbreakRound = S.round; } this.changed(); return { ok: true };
      case "cure": { const p = S.players[msg.pid]; if (p) { p.status = "human"; p.patientZero = false; } this.changed(); return { ok: true }; }
      case "config": {
        const allowed = ["teamSize", "outbreakAfter", "roundMinutes", "voteSeconds", "finaleSeconds", "autoAdvance", "botSpeed"];
        if (!allowed.includes(msg.key)) return { error: "Unknown setting" };
        S.config[msg.key] = typeof DEFAULT_CONFIG[msg.key] === "boolean" ? !!msg.value : Number(msg.value);
        this.changed(); return { ok: true };
      }
      case "reset": return this.reset(msg.keepPlayers !== false);
      case "registrationOpen": S.registrationOpen = !!msg.value; this.changed(); return { ok: true };
      case "paid": return this.setPaid(msg.ticket, msg.paid);
      case "walkin": return this.register({ name: msg.name, phone: msg.phone }, { walkIn: true, paid: true });
      case "deleteReg": return this.deleteReg(msg.ticket);
      default: return { error: "Unknown host action" };
    }
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo)); }

module.exports = new Engine();
