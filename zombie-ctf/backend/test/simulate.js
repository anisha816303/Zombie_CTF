/*
  End-to-end simulation against a running server (use a local file-store server!):
    PORT=5055 HOST_KEY=test STORE_FILE=.data/sim.json node server.js --file-store
    node test/simulate.js http://localhost:5055 test     (last argument = host password)
  Registers 3 humans, pays 2, joins them, adds bots, then plays every round by reading the
  answers from the host view (the "cheat" view) and submitting them as players.
*/
const path = require("path");
const { io } = require(path.join(__dirname, "../../node_modules/socket.io-client"));
const URL = process.argv[2] || "http://localhost:5055";
const KEY = process.argv[3] || "test";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (p, body, headers = {}) => fetch(URL + p, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }).then((r) => r.json());
let TOKEN = null;
const host = (body) => post("/api/host", body, { "x-host-token": TOKEN });
const PH = "9" + String(Date.now()).slice(-7);
const assert = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } else console.log("  ok:", m); };

(async () => {
  // host login: wrong password refused, no token refused, right password gives a token
  const bad = await post("/api/host/login", { password: "definitely-wrong" });
  assert(bad.error, "wrong host password rejected");
  const anon = await post("/api/host", { type: "reset" });
  assert(anon.error, "host action without a token rejected");
  const login = await post("/api/host/login", { password: KEY });
  assert(login.token, "host login gives a token");
  TOKEN = login.token;
  const forged = await post("/api/host", { type: "reset" }, { "x-host-token": TOKEN.split(".")[0] + ".00" + TOKEN.split(".")[1].slice(2) });
  assert(forged.error, "forged token rejected");

  // events: one for today (phone required), one later (phone optional)
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const ev = await host({ type: "createEvent", title: "Sim night", date: today, phoneRequired: true });
  const ev2 = await host({ type: "createEvent", title: "Later night", date: "2099-01-03", phoneRequired: false });
  assert(ev.id && ev2.id, "events created");
  const pub = await fetch(URL + "/api/register/open").then((r) => r.json());
  assert(pub.events.some((e) => e.id === ev.id) && pub.events.some((e) => e.id === ev2.id), "events listed on the sign-up page");
  await host({ type: "setEvent", id: ev.id });
  const noEvent = await post("/api/register", { name: "NoDate", phone: PH + "09" });
  assert(noEvent.error, "registration without an event rejected");
  const noPhone = await post("/api/register", { name: "NoPhone", eventId: ev.id });
  assert(noPhone.error, "phone required for this event");
  const optional = await post("/api/register", { name: "Optional", eventId: ev2.id });
  assert(optional.ticket, "phone optional for the other event");
  await host({ type: "paid", ticket: optional.ticket, paid: true });
  await host({ type: "reset", keepPlayers: false });
  await host({ type: "removeBots" });
  const a = await post("/api/register", { name: "Asha", phone: "+91 " + PH + "01", eventId: ev.id });
  const b = await post("/api/register", { name: "Bilal", phone: PH + "02", eventId: ev.id });
  const c = await post("/api/register", { name: "Chen", phone: PH + "03", eventId: ev.id });
  assert(a.ticket && b.ticket && c.ticket, "registered 3 tickets");
  const dup = await post("/api/register", { name: "Dup", phone: PH + "01", eventId: ev.id });
  assert(dup.error, "duplicate phone rejected");
  await host({ type: "paid", ticket: a.ticket, paid: true });
  await host({ type: "paid", ticket: b.ticket, paid: true });

  const players = {};
  const connect = (ticket) => new Promise((res) => {
    const s = io(URL, { transports: ["websocket"] });
    const P = { s, state: null, pings: [] };
    s.on("state", (st) => (P.state = st));
    s.on("pinged", (p) => P.pings.push(p));
    s.on("connect", () => s.emit("join", { ticket }, (r) => { P.r = r; res(P); }));
  });
  const unpaid = await connect(c.ticket);
  assert(unpaid.r.error === "unpaid", "unpaid ticket refused");
  unpaid.s.close();
  const other = await connect(optional.ticket);
  assert(other.r.error === "otherEvent", "ticket for another event refused");
  other.s.close();
  await host({ type: "paid", ticket: c.ticket, paid: true });
  players.A = await connect(a.ticket);
  players.B = await connect(b.ticket);
  players.C = await connect(c.ticket);
  assert(players.A.r.ok && players.B.r.ok && players.C.r.ok, "paid tickets join");
  const ALL = [players.A, players.B, players.C];
  await host({ type: "addBots", n: 10 });
  await host({ type: "config", key: "botSpeed", value: 20 });
  await host({ type: "config", key: "autoAdvance", value: false });
  await host({ type: "config", key: "finaleSeconds", value: 15 });
  await host({ type: "config", key: "outbreakAfter", value: 99 }); // we start the outbreak by hand after round 3
  await sleep(400);
  assert(players.A.state.phase === "lobby", "lobby phase");
  const act = (P, msg) => new Promise((res) => P.s.emit("act", msg, res));
  const hostView = () => new Promise((res) => { const s = io(URL, { transports: ["websocket"] }); s.on("connect", () => s.emit("host", { token: TOKEN }, () => s.once("host", (v) => { s.close(); res(v); }))); });
  const answerFor = (ht, round) => {
    if (!ht.hive && round === 5) { const [f, a2, p] = ht.answer.split("/").map(Number); return { f, a: a2, p }; }
    return ht.answer;
  };

  await host({ type: "start" });
  await host({ type: "next" }); // round 1
  for (let round = 1; round <= 6; round++) {
    await sleep(500);
    const st = players.A.state;
    assert(st.phase === "round" && st.round === round, `round ${round} started (${st.roomTitle}), team ${st.team?.name} of ${st.team?.members.length}`);
    // zombies first: they race the humans
    const order = ALL.slice().sort((x, y) => (y.state.team?.hive ? 1 : 0) - (x.state.team?.hive ? 1 : 0));
    let hv = await hostView();
    for (const P of order) {
      await sleep(300);
      const t = P.state.team;
      const ht = hv.teams.find((x) => x.id === t.id);
      if (t.hive) {
        assert(!P.state.teams.some((x) => x.id === t.id), `${t.name} is hidden from the team list`);
        if (t.stage === "scent") {
          assert(t.scent, `hive scent target: ${t.scent?.team}`);
          const wrong = await act(P, { type: "door", code: "000" === ht.code ? "111" : "000" });
          assert(wrong.wrong, "wrong hatch code rejected");
          await sleep(3100);
          const ok = await act(P, { type: "door", code: ht.code });
          assert(ok.ok, `${t.name} broke in with the prey's door code`);
        }
      } else if (t.stage === "keys") {
        const wrong = await act(P, { type: "door", code: "000" === ht.code ? "111" : "000" });
        assert(wrong.wrong, "wrong door code rejected");
        await sleep(3100);
        const ok = await act(P, { type: "door", code: ht.code });
        assert(ok.ok, `door opened for ${t.name}`);
      }
    }
    await sleep(400);
    hv = await hostView();
    for (const P of order) {
      await sleep(400);
      const t = P.state.team;
      if (t.stage !== "room") continue;
      assert(P.state.room && P.state.room.panels, `${t.hive ? "HIVE " : ""}room ${P.state.roomId} has panels (${Object.keys(P.state.room.panels).length}) roles=${P.state.room.myRoles}`);
      const ht = hv.teams.find((x) => x.id === t.id);
      const r = await act(P, { type: "answer", answer: answerFor(ht, round) });
      assert(r.ok, `answer accepted for ${t.name}`);
      if (t.hive) {
        await sleep(300);
        assert(P.state.team.stage === "fed" && P.state.hive.bites > 0, `hive fed: ${P.state.hive.bites} bite(s), ${P.state.hive.targets.length} targets`);
        if (round === 4) {
          const bad = await act(P, { type: "bite", target: "NOPE" });
          assert(bad.error, "can't bite an unknown target");
          const target = P.state.hive.targets.find((x) => x.id === a.ticket);
          assert(target, "Asha is biteable (her team hasn't sealed)");
          const br = await act(P, { type: "bite", target: a.ticket });
          assert(br.ok, "B marked Asha");
        }
      }
    }
    if (round === 6) {
      await sleep(300);
      for (const P of ALL) if (P.state.team.stage === "hold") await act(P, { type: "hold", down: true });
      await sleep(4200);
      for (const P of ALL) if (!P.state.team.hive) assert(P.state.team.stage === "solved", "hold solved core");
    }
    if (round === 4) {
      await sleep(300);
      assert(players.A.state.me.status === "human", "Asha doesn't know yet");
      assert(players.A.state.hive === undefined, "Asha sees no hive panel");
    }
    await sleep(300);
    if (round === 4) await host({ type: "config", key: "botSpeed", value: 0.01 }); // bots vote late: the testers decide
    await host({ type: "next" }); // end round → intermission
    await sleep(500);
    assert(players.A.state.phase === "intermission", "intermission");
    if (round === 3) {
      const hv3 = await hostView();
      const bot = hv3.players.find((x) => x.bot);
      await host({ type: "infect", pid: b.ticket });
      await host({ type: "infect", pid: bot.id });
      await sleep(400);
      assert(players.B.state.me.status === "zombie" && players.B.state.hive, "Bilal infected, sees the Bio-monitor");
    }
    if (round === 4) {
      assert(players.A.state.me.status === "zombie", "Asha turned at round end");
      assert(players.A.state.notices.some((n) => n.kind === "bitten"), "Asha got the turned notice");
      assert(players.A.state.vote, "vote open");
      for (const P of [players.B, players.C]) assert((await act(P, { type: "vote", target: a.ticket })).ok, "vote cast for Asha");
      await host({ type: "next" }); // close vote
      await sleep(400);
      assert(players.A.state.vote.result?.cured, "vote result: " + players.A.state.vote.result?.text);
      assert(players.A.state.me.status === "human", "Asha cured: human again");
      await host({ type: "config", key: "botSpeed", value: 20 });
    } else if (players.A.state.vote) {
      const cand = players.A.state.vote.candidates[0];
      const vr = await act(players.A, { type: "vote", target: cand.id });
      assert(vr.ok, "vote cast");
      await host({ type: "next" }); // close vote
      await sleep(400);
      assert(players.A.state.vote.result, "vote result: " + players.A.state.vote.result.text);
    }
    await host({ type: "next" }); // next round or finale
  }
  await sleep(500);
  assert(players.A.state.phase === "finale", "finale started: need " + players.A.state.finale.required + "/" + players.A.state.finale.active);
  for (const P of [players.A, players.B]) await act(P, { type: "hold", down: true });
  for (let i = 0; i < 25 && players.A.state.phase !== "ended"; i++) await sleep(1000);
  assert(players.A.state.phase === "ended", "game ended: " + players.A.state.ended.result + " · zombies " + JSON.stringify(players.A.state.ended.zombies));
  for (const P of Object.values(players)) P.s.close();
  console.log("ALL GOOD");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
