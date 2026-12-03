# Push it, publish it, test it on your phones (online)

This is the path for testing on the **real published website**, with your phones anywhere (no shared
Wi-Fi, no PC running). For the full settings tables see `DEPLOY.md`. `TESTING.md` is only for
running everything on your own PC.

What runs where:

```
phones / projector / host  ──HTTPS──▶  Cloudflare Pages  (the website: zombie-ctf/)
          │
          └──────────── HTTPS + WebSocket ──▶  Render  (game server: zombie-ctf/backend/)
                                                  └──▶ MongoDB Atlas (tickets + live game state)
```

Already checked before you push (Dec 3):
- A full 12-player game (doors, all six rooms, outbreak, bites, votes, finale, ending) played against
  a **real MongoDB**: no save errors, and after a server restart the game came back exactly as it was.
- The production build talking to the server **from a different address** (like Pages → Render):
  registration, auto-join, live updates, rooms, images and audio all work. No console errors.
- Lint and build pass. The Linux build tools Cloudflare needs are in the lockfile.

---

## Step 0 · The MongoDB password (do this first, 5 min)
`zombie-ctf/backend/.env` with the real Atlas password is in git. Change the password in Atlas
(Database Access → your user → Edit Password) and use the **new** connection string only in
Render's settings (step 2). Untracking the file is in `DEPLOY.md`. The server reads Render's
setting first, so the old file can't override it.

## Step 1 · Push
```powershell
git push origin main
```

## Step 2 · Render (game server), first time only
Render → **New → Web Service** → your GitHub repo.

| Setting | Value |
|---|---|
| Branch | `main` |
| Root directory | `zombie-ctf/backend` |
| Build command | `npm install` |
| Start command | `npm start` |
| Instance type | Free |
| Env `MONGO_URI` | the new Atlas connection string. Add a database name before the `?`, e.g. `...mongodb.net/zombiectf?retryWrites=true&w=majority` |
| Env `HOST_KEY` | your own host password (not `chrysalis`) |

Atlas → **Network Access** → add `0.0.0.0/0` (Render's IP changes).

**Check:** open `https://<your-service>.onrender.com/api/health`. It must say `"store":"mongo"`.
- `"store":"file"` means `MONGO_URI` isn't set: games would be lost on every restart.
- The page never loads and the Render log says `MongoServerError`/`bad auth`/`timed out`: wrong password, or step 0's Network Access is missing.

Later pushes redeploy by themselves.

## Step 3 · Cloudflare Pages (website), first time only
Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** → your repo.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Root directory | `zombie-ctf` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Env `VITE_API_URL` | `https://<your-service>.onrender.com` |

Node 22 is picked up from `zombie-ctf/.node-version`. **`VITE_API_URL` is baked in at build time**:
if you add or change it later, press **Retry deployment** / redeploy. If you forget it, the site
itself says so in red ("built without the game server address").

Later pushes redeploy by themselves.

## Step 4 · Smoke test (2 minutes, from any phone)
1. `https://<site>.pages.dev/#tutorial`: the Training Room. Allow motion, look around by moving the phone, tap a ring, play the audio.
2. `https://<site>.pages.dev/#host`: log in with your `HOST_KEY`. If it hangs, Render is waking up (up to a minute the first time).
3. `https://<site>.pages.dev/#screen` on a laptop or TV: the projector screen.

Optional, **only before any real people register** (it resets the game and leaves ~12 fake
registrations you can delete in Check-in):
```powershell
cd zombie-ctf\backend
```
```powershell
node test/simulate.js https://<your-service>.onrender.com <your HOST_KEY>
```
It should end with `ALL GOOD`.

---

## Step 5 · Remote playtest: you + co-creator + bots

**Host (one of you, laptop or phone):** `/#host`
1. Game tab → **Reset game + clear players** (start clean).
2. Settings: *Outbreak after round* = **1** (zombies sooner), *Round minutes* = 10.

**Each tester's phone:**
1. Open `/#register`, enter a name and any 10-digit number → you get a ticket (e.g. `HT4-YMV`).
2. Open `/` → it remembers the ticket and says *not activated yet*.
3. Host → Check-in → **Mark paid** → the phone opens by itself within ~4 s.
4. Play the Training Room while waiting.

**Host:** Game → **+8 bots** (more players means teams with keys spread across teams) →
**▶ Start briefing** → **▶ Start round 1**.

**Playing remotely:** in a real event you walk up to people. Remotely:
- Bot fragment holders: tap **Ping** next to their name; a bot shows its digit after ~2 s.
- A fragment held by the *other* tester: tell each other on a call or WhatsApp. That's the real mechanic.
- If you're both on the **same team**, split the roles: one plays the Lab recording, the other reads the board, and so on. That's the best test of the real experience.
- With bots, a human usually holds every role in their team, so you can solve rooms alone too.
- Stuck? Host → Teams → **Give hint**, or **Force ▶** (skips the door / solves the room).

**What to check on the phones**
- [ ] Ticket flow: register → *not activated* → Mark paid → opens by itself.
- [ ] Gyro look-around in rooms (iPhone: tap *Enter room* so it can ask for motion permission). ☰ → Controls → swipe if gyro misbehaves.
- [ ] Walk between the 3–4 places in a room (floor arrows or the place strip). 👥 shows who is where.
- [ ] Sound (volume up): door hiss + clunk, a chime on solve, a buzz on a wrong code, a klaxon at the outbreak. ☰ → Sound toggles it.
- [ ] Lab recording: clear after 2–3 listens.
- [ ] Control Room: dials move the wave on the main screen live; *SYNC ✓* when matched.
- [ ] Server Core: the compass follows your real heading. Hold the breaker together.
- [ ] Outbreak: one of you might be told privately they're infected. Next round they're on a HIVE team: hatch (another team's door code) →
      hive room → solve → pick someone to bite. (Host → Players → **Infect** to force it on a tester.)
- [ ] The bitten tester learns they've turned only when the round ends, then joins the hive.
- [ ] Vote → scan result; the finale HOLD button; the ending on phone and projector.
- [ ] Lock the phone for a minute mid-round, unlock: it reconnects and you're where you were.
- [ ] Open the game with the same ticket on a second phone: it takes over, the first says *signed in elsewhere*.

**Faster run-through:** Game → **■ End round now** jumps to the next round; the same big button then moves past
briefing/votes. A full six rounds at 10 minutes is about 75 minutes.

**Afterwards:** Game → **Reset game + clear players**. Registrations stay until you delete them in Check-in.

---

## If something's wrong

| What you see | Why / fix |
|---|---|
| Spinner + "The station server is waking up" | Render's free server was asleep. Wait up to a minute. Open pages keep it awake after that. |
| Red "built without the game server address" | `VITE_API_URL` missing on Pages. Add it, then redeploy. |
| `/api/health` shows `"store":"file"` | `MONGO_URI` isn't set on Render. |
| Render deploy fails or keeps restarting | Open Render → Logs. Mongo auth/timeout errors: check the password and Atlas Network Access `0.0.0.0/0`. |
| "Your ticket isn't activated yet" never clears | Mark it paid in Host → Check-in (the phone retries every 4 s). |
| Gyro does nothing | Must be the HTTPS Pages URL (it is). iPhone: tap *Enter room*. Or ☰ → Controls → swipe. |
| No sound | Phone on silent (iPhone's switch mutes web audio), or ☰ → Sound is off. |
| The site shows an old version | Pages is still building. Check the Pages dashboard, then hard refresh. |
| Host buttons do nothing | Log in again on `/#host` (wrong key = refused). |

Send feedback as you play (what you tapped, what you expected, a screenshot), and it gets fixed and pushed again.
