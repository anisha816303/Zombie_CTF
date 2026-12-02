/*
  End-to-end simulation against a running server (use a local file-store server!):
    PORT=5055 HOST_KEY=test STORE_FILE=.data/sim.json node server.js --file-store
    node test/simulate.js http://localhost:5055 test
  Registers 3 humans, pays 2, joins them, adds bots, then plays every round by reading the
  answers from the host view (the "cheat" view) and submitting them as players.
*/
const path = require("path");
const { io } = require(path.join(__dirname, "../../node_modules/socket.io-client"));
const URL = process.argv[2] || "http://localhost:5055";
const KEY = process.argv[3] || "test";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (p, body, headers = {}) => fetch(URL + p, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }).then((r) => r.json());
const host = (body) => post("/api/host", body, { "x-host-key": KEY });
const PH = "9" + String(Date.now()).slice(-8);
const assert = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } else console.log("  ok:", m); };

(async () => {
  await host({ type: "reset", keepPlayers: false });
  await host({ type: "removeBots" });
  const a = await post("/api/register", { name: "Asha", phone: PH + "01" });
  const b = await post("/api/register", { name: "Bilal", phone: PH + "02" });
  const c = await post("/api/register", { name: "Chen", phone: PH + "03" });
  assert(a.ticket && b.ticket && c.ticket, "registered 3 tickets");
  const dup = await post("/api/register", { name: "Dup", phone: PH + "01" });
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
  players.A = await connect(a.ticket);
  players.B = await connect(b.ticket);
  assert(players.A.r.ok && players.B.r.ok, "paid tickets join");
  await host({ type: "addBots", n: 10 });
  await host({ type: "config", key: "botSpeed", value: 20 });
  await host({ type: "config", key: "autoAdvance", value: false });
  await host({ type: "config", key: "finaleSeconds", value: 15 });
  await sleep(400);
  assert(players.A.state.phase === "lobby", "lobby phase");
  const act = (P, msg) => new Promise((res) => P.s.emit("act", msg, res));
  const hostView = () => new Promise((res) => { const s = io(URL, { transports: ["websocket"] }); s.on("connect", () => s.emit("host", { key: KEY }, () => s.once("host", (v) => { s.close(); res(v); }))); });

  await host({ type: "start" });
  await host({ type: "next" }); // round 1
  for (let round = 1; round <= 6; round++) {
    await sleep(500);
    const st = players.A.state;
    assert(st.phase === "round" && st.round === round, `round ${round} started (${st.roomTitle}), team ${st.team?.name} of ${st.team?.members.length}`);
    const hv = await hostView();
    for (const P of [players.A, players.B]) {
      await sleep(400);
      const t = P.state.team;
      const ht = hv.teams.find((x) => x.id === t.id);
      if (t.stage === "keys") {
        const wrong = await act(P, { type: "door", code: "000" === ht.code ? "111" : "000" });
        assert(wrong.wrong, "wrong door code rejected");
        await sleep(3100);
        const ok = await act(P, { type: "door", code: ht.code });
        assert(ok.ok, `door opened for ${t.name}`);
      }
    }
    await sleep(400);
    const hv2 = await hostView();
    for (const P of [players.A, players.B]) {
      const t = P.state.team;
      await sleep(400);
      if (P.state.team.stage !== "room") continue;
      assert(P.state.room && P.state.room.panels, `room view has panels (${Object.keys(P.state.room.panels).length}) roles=${P.state.room.myRoles}`);
      const ht = hv2.teams.find((x) => x.id === t.id);
      let ans = ht.answer;
      if (round === 5) { const [f, a2, p] = ans.split("/").map(Number); ans = { f, a: a2, p }; }
      const r = await act(P, { type: "answer", answer: ans });
      assert(r.ok, `answer accepted for ${t.name}`);
    }
    if (round === 6) {
      await sleep(300);
      for (const P of [players.A, players.B]) if (P.state.team.stage === "hold") await act(P, { type: "hold", down: true });
      await sleep(4200);
      for (const P of [players.A, players.B]) assert(P.state.team.stage === "solved", "hold solved core");
    }
    await sleep(300);
    await host({ type: "next" }); // end round → intermission
    await sleep(500);
    assert(players.A.state.phase === "intermission", "intermission");
    if (round === 3) assert(players.A.state.outbreak, `outbreak happened, anomalies=${players.A.state.anomalies}`);
    if (players.A.state.vote) {
      const cand = players.A.state.vote.candidates[0];
      const vr = await act(players.A, { type: "vote", target: cand.id });
      assert(vr.ok, "vote cast");
      await host({ type: "next" }); // close vote
      await sleep(400);
      assert(players.A.state.vote.result, "vote result: " + players.A.state.vote.result.text);
    }
    for (const P of [players.A, players.B]) if (P.state.hive) console.log("  hive:", JSON.stringify(P.state.hive.task));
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
