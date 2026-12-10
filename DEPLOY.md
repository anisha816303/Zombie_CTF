# Deploying Zombie CTF (all free) and running event night

Three pieces:

| Piece | Where | Cost |
|---|---|---|
| Game server (Express + Socket.io) | **Render** web service, free | ₹0 |
| Database (registrations + live game state) | **MongoDB Atlas** M0 | ₹0 |
| Website (phones, host, projector, registration) | **Cloudflare Pages** | ₹0 |

Vercel's free plan is non-commercial, and this is a paid event, so the website moves to Cloudflare Pages.

---

## ⚠️ First: rotate the MongoDB password (5 minutes)

`zombie-ctf/backend/.env` with the **real Atlas password** is committed to git, so anyone who can
see the repo can read it. Do this before anything else:

1. MongoDB Atlas → **Database Access** → your user → **Edit** → **Edit Password** → generate a new one.
2. Build the new connection string (same as before, new password).
3. Put it **only** in Render's environment variables (below), never in a file in git.
4. Stop tracking the file and keep your local copy:
   ```powershell
   git rm --cached zombie-ctf/backend/.env
   ```
   Then add `.env` to `zombie-ctf/backend/.gitignore` and commit. (`--cached` keeps the file on
   your disk. Anyone pulling will lose their copy, so tell your co-creator first.)

---

## 1 · Game server on Render

Render dashboard → **New → Web Service** → connect the GitHub repo.

| Setting | Value |
|---|---|
| Branch | `main` |
| Root directory | `zombie-ctf/backend` |
| Runtime | Node |
| Build command | `npm install` |
| Start command | `npm start` |
| Instance type | Free |

**Environment variables:**

| Key | Value |
|---|---|
| `MONGO_URI` | your Atlas connection string (with the new password) |
| `NODE_VERSION` | `22` |

Deploy. Open `https://<your-service>.onrender.com/api/health`. You should see
`{"ok":true,"phase":"lobby",...,"store":"mongo"}`. If it says `"store":"file"`, `MONGO_URI` is missing.

In Atlas → **Network Access**, allow `0.0.0.0/0` (Render's free IPs change).

### Host password (do this once, then whenever you want to change it)
The host console password is stored in the database **only as a salted scrypt hash**. It is not in the
code, not on Render, and not in the website, so nobody can find it in the browser's developer tools.
Until you set it, nobody can open `/#host` on the real server (there is no default password).

On your own computer (the script is gitignored, so it only exists on the machine where it was made:
`zombie-ctf/backend/scripts/set-host-password.js`):

```powershell
cd zombie-ctf/backend
node scripts/set-host-password.js
```

It reads `MONGO_URI` from `backend/.env`, asks for the password twice (typing shows `*`), and saves the
hash to Atlas. It takes effect at once: no redeploy needed, and anyone logged in is logged out.
Use at least 10 characters (three random words is good). Logins last 12 hours; 8 wrong tries from one
network locks it for 15 minutes. You no longer need a `HOST_KEY` env var on Render (delete it).

### Render's free server sleeps
It sleeps after ~15 minutes with no traffic, and the first request then takes ~30–60 s.

- **Before doors open:** open `/api/health` yourself 10 minutes early.
- Open game pages (phones, host, projector) now ping the server every 4 minutes, so it stays awake during a game.
- **Also good:** a free pinger such as cron-job.org or UptimeRobot hitting `/api/health` every 10 minutes
  on event day. Live games keep it awake anyway (phones stay connected).
- If it restarts mid-game, nothing is lost. The whole game state is saved to MongoDB within a second
  of every change and reloads on start. Phones reconnect by themselves.

---

## 2 · Website on Cloudflare Pages

Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pick the repo.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Framework preset | None (or Vite) |
| Root directory | `zombie-ctf` |
| Build command | `npm run build` |
| Build output directory | `dist` |

**Environment variables** (Settings → Variables, for Production *and* Preview):

| Key | Value |
|---|---|
| `VITE_API_URL` | `https://<your-service>.onrender.com` (no trailing slash) |
| `NODE_VERSION` | `22` |

Node 22 comes from `zombie-ctf/.node-version`. No redirects file is needed: every page is a `#` link on the same URL.

You get `https://<project>.pages.dev`. A custom domain is optional and free if you own one.

### The links
| Link | Who | What |
|---|---|---|
| `https://<site>/#register` | public: share on Instagram/WhatsApp | Sign up, get a ticket |
| `https://<site>/` | players on the night | Type ticket, play |
| `https://<site>/#tutorial` | anyone, anytime | Training Room (no server needed) |
| `https://<site>/#howto` | anyone, anytime | "How the night works" rules walkthrough (no server needed; send it with the ticket) |
| `https://<site>/#host` | you | Check-in, game control, answers |
| `https://<site>/#screen` | projector / TV | Public big screen |

Gyro needs HTTPS. Pages gives you that automatically.

---

## 3 · Event-night checklist

**The day before**
- [ ] Cloudflare and Render both deployed from the latest `main`.
- [ ] `/api/health` shows `"store":"mongo"`.
- [ ] Open `/#host`, log in with the host password, open **Events**: tonight's event exists and shows the registrations.
- [ ] **Events → ▶ Run tonight** on tonight's event. Check-in now shows only tonight's people, and only their tickets can join.
- [ ] Dry run: in the Game tab press **+8 bots**, start, play a round on your phone, then **Reset game + clear players**.
- [ ] Settings: team size 4, outbreak after round 3, round 20 min, vote 60 s, finale 120 s.

**At the venue (45 min before)**
- [ ] Venue Wi-Fi works on a phone. Have a mobile hotspot as backup.
- [ ] Wake Render: open `/api/health`.
- [ ] Laptop or second phone on `/#host`. **No projector needed:** every phone shows the briefing, countdowns, votes and the ending.
  (If a TV is available, `/#screen` is a nice extra, not a requirement.)
- [ ] Put the game link on a printed card or send it in the WhatsApp group.

**Doors**
- [ ] Check-in tab: search the name/phone/ticket → **Mark paid** → the ticket shows big, show it to them.
- [ ] Walk-ins: name → **Create paid ticket**.
- [ ] Tell everyone: "Open the link, enter your ticket, then do the Training Room: both parts." (Even better: send `/#howto` on WhatsApp the day before.)

**Game**
- [ ] **▶ START BRIEFING** when most are in. Late arrivals can still join: mid-round they're added to the smallest team (with a role), otherwise they're in from the next round.
- [ ] With **Phones run the show** on (Game tab, on by default): after the briefing every phone counts down and round 1 starts by itself;
      between rounds there's a 45 s break countdown (after the vote result). **NEXT** still skips ahead, **+2 min** holds everyone longer.
- [ ] Teams tab: **Give hint** or **Force ▶** for stuck teams.
- [ ] Tell people: "If someone asks for your key digit, tap the yellow 🔑 in your room (or ☰). It stays until their door opens."
- [ ] After the game: Events → **Close sign-ups** on tonight's event (past dates leave the sign-up page by themselves) and **List / CSV** to download the phone numbers.

---

## Events (dates people sign up for)
- **Events tab → New event**: pick the date, a name ("Pilot night"), and whether a phone number is required.
  It appears on `/#register` straight away; people pick the night they're coming.
- An event leaves the sign-up page when you **Close sign-ups** or when its date has passed.
- **▶ Run tonight** points the game at one event: a completely fresh game, Check-in shows only that event's
  people, and tickets for other dates are refused at the door ("this ticket is for Sat 3 Jan").
- **Test mode** (no event selected): any paid ticket can join. Handy for test games; walk-ins then belong to no event.
- Old registrations are never mixed in: each event keeps its own list (Events → **List / CSV**).
- An event with registrations can't be deleted (close it instead), so no sign-up list is ever lost.

## Running a second session the same night
**Reset game + clear players** (registrations stay). Mark the new batch paid as they arrive.
Tickets from the first session still work if those people play again.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Phone says "No response from the station server" | Render is asleep or restarting. Wait 30–60 s, it reconnects itself. |
| "Your ticket isn't activated yet" | Mark it paid in Check-in. The phone opens by itself within ~4 s. |
| Someone's phone died | They log in on any phone with the same ticket. The old session is replaced. |
| A team is stuck at the door because a fragment holder left | Teams tab → **Force ▶** (skips the door). |
| A team is stuck in a room | **Give hint**, then **Force ▶** (marks it solved). |
| The audio clue won't play (bad Wi-Fi) | The Listener's panel shows a recovered transcript automatically. |
| Gyro doesn't move the view | ☰ → Controls → switch to swipe. iPhone: they must tap "Enter room" so iOS can ask for motion permission. |
| The projector shows "Connecting…" | Check the Pages env var `VITE_API_URL` and redeploy if you changed it. |
