# Zombie CTF — project brief for Claude

Read this first. It records every decision made so far, so nobody has to re-explain the project.
Update it whenever a decision changes or a phase finishes.

## What this is

A live social game night in Bangalore: 2–3 hours, ₹499 entry, ~50 players at first (more later).
The feel of an escape room, but the puzzles force you to **talk to many strangers**, not just
your friends. Story: **Project Chrysalis** (Station 7-B, Dr. Evelyn Marsh, the ARC-7 inhibitor,
the Director's override at 01:47). Humans race to the antidote; zombies try to convert them.

The goal is to make friends. It must be genuinely fun, never awkward or uncomfortable.

The original story, rooms and puzzles were designed by a co-creator, the repo owner on GitHub.
**Respect her work.** Keep the story, the room names and the good later puzzles. The crude early
puzzles (colour matching etc.) may be replaced with better ones.

## Decisions (agreed — do not re-litigate)

### Tech stack
- **Keep** MongoDB Atlas (free M0) + Express/Socket.io backend on Render (free).
- **Move the frontend** from Vercel to **Cloudflare Pages**. Vercel's free plan is non-commercial
  and this is a paid event. Pages settings: root `zombie-ctf`, build `npm run build`,
  output `dist`, env var `VITE_API_URL=<render url>`.
- Render's free server sleeps after ~15 minutes idle. Wake it before the event (open the URL, or
  use a pinger). Live interactions go through socket.io memory; only important events
  (solved, infected, vote) are written to MongoDB.
- Everything must stay **free**.
- **Mobile-first.** Players only ever use phones.

### Game structure
- **Rounds.** Every player plays round 1, then round 2, and so on.
- **Same puzzle, different answer.** Everyone in round N gets the same puzzle and decoding method,
  but each group's answer differs (e.g. group 1 decodes {prism, sound, plants}, group 2 decodes
  {yellow, basin, microphone}). Shouting an answer doesn't help anyone. Explaining the *method*
  to another team is GOOD: that's socialising.
- **Groups are fixed within a round and reshuffled between rounds** so pairings change.
  For example, with players A–L: round 1 ABC/DEF/GHI/JKL, round 2 ADGJ/BEHK/CFIL. Maximise new
  pairings. Keep it simple to follow.
- **Must adapt to any headcount** (27, 31, 50, …). No puzzle may become impossible because a
  piece holder is missing, so group sizes flex.
- **No idle removal and no mid-puzzle regrouping.** Everyone is physically present; being idle
  on the server just means they're talking.
- **Keys unlock rooms.** A room's key is split into fragments (A, B, C…) handed to *different
  teams*. A room opens only once all its fragments are entered. Teams must talk to other teams.
  This also stops one team racing ahead and keeps any team from being left behind.
  Teams never compete against each other.
- **No physical props and no QR codes**, at least for the first events. Rooms are entered from the
  in-game map.
- **Tutorial room** is always available, before the game starts. It teaches gyro look-around,
  inspecting, moving between viewpoints, audio clues and key entry. (Built: see below.)
- **Zombies:** everyone starts human. After round 3 (configurable), max(1, round(n/15)) become
  zombies. **Zombies team only with zombies** (HIVE-A, HIVE-B…, hidden from humans) and race through
  their own hive rooms (`vents`, `biowaste`, `coldstore`, looping), separate from the human rounds.
  Each hive room opens with a **hatch**: enter the door code of a human team that is still hunting
  key fragments (the co-creator's "learn another team's door code", kept), or wait for it to rust
  open (`hiveDoorSeconds`, default 240). Each hive solve earns max(1, ceil(activeZombies/2)) **bites**.
  A bite marks a human in a team that hasn't cleared its room yet; clearing your room seals your team.
  Marked humans learn they've **turned at round end** and join a hive team next round, so nobody
  knows who bit. More human solves = more humans left for the hold; more hive solves = more infected.
  **Votes** after every round once the outbreak has happened: the plurality (at least max(2, 15% of
  voters)) is scanned. Someone who turned *this round* is **cured**; an older zombie is **contained**
  (can't bite, hold doesn't count); a clean human means +5% needed in the finale.
- **Finale (01:47 reversal):** every phone becomes a HOLD button. Needed = clamp(0.75 - 0.25*solveRate
  + penalty, 0.5, 0.95) * active players, **capped at the number of active humans** (always winnable).
  Only humans' holds count. Hold for 3 s within 2 min: humans win, else the Hive wins.
- **One game at a time** (no "rooms"/lobbies). **Entry by ticket:** a separate `/#register` page
  issues a 6-letter ticket; payment is offline; the host marks it paid in `/#host`; the phone
  auto-joins once paid. Walk-ins get instant paid tickets. A new device with the same ticket takes over.
- **Host login:** the password is set with the gitignored `backend/scripts/set-host-password.js` and stored
  in the DB as a salted scrypt hash (`Secret` collection, `_id: hostPassword`). `/api/host/login` returns a
  12-hour HMAC token (signed with the hash, so a password change logs everyone out). No default with Mongo;
  the file store falls back to `HOST_KEY`/`chrysalis` for local tests. Never put the password in the frontend.
- **Events:** the host creates events (date, name, phone required or optional) in the Events tab; open,
  not-past events show on `/#register`, where people pick their night. Each ticket has an `eventId`.
  **Run tonight** (`setEvent`) starts a fresh game for that event; Check-in lists only its people and other
  events' tickets can't join. Three states, shown in a bar on every host tab: **nothing running** (phones can't join; they wait and
  join by themselves once a game opens), **test mode** (no event, any paid ticket joins) and **an event running**. "End test mode"
  deletes the test (no-event) tickets and empties the game; "End event" empties the game but keeps registrations. Both lead to
  nothing running. Any event can be deleted; one with registrations needs DELETE typed and deletes their tickets too.
  "Run tonight" never touches registrations.
- **No projector needed** (none at the pilot): phones reveal the briefing on the server clock, then a shared
  "Round 1 starts in" countdown; between rounds a break countdown (`breakSeconds`, after the vote result).
  `autoStart` (host: "Phones run the show") makes the game advance by itself; host NEXT / +2 min still work.
  `/#screen` is an optional extra.
- **Opening film** (`public/intro/chrysalis.mp4`, 95 s, 720×1280, about 11 MB) replaces the text briefing.
  "Start the opening film" begins it on every phone on the server clock (`content.film`: `lead` 8 s before it rolls,
  then a 3 s buffer). Phones tap once to unlock sound, join mid-film in sync, can Skip, Watch again or Read the briefing.
  Story: a hijacked corporate induction tape → Marsh's recording over the rooms → the code split between strangers → 01:47.
- **Key digits you carry stay visible all round:** a yellow 🔑 chip in the room HUD (tap for who needs it),
  in the ☰ menu and on the solved screen, until that team is through its door. Pings include the digit.
- **Rooms are big, with 3–4 places** (nodes) to walk between: floor arrows or the place strip.
  **No in-room avatars** (they took space): a 👥 people sheet lists the team, roles and who is where.
  The dressing zombies in the renders are CC0 (Blender Studio Human Base Meshes, rigged and posed in
  `station.py`; set `ZCTF_BODY_FILE` to the bundle .blend on another machine).
- **Less reading.** Use visuals, audio clues (deliberately distorted "recovered" recordings that
  are understandable after 2–3 listens) and short HyperFrames videos for key plot points, only
  where it helps. Voice and image models are available locally via Pinokio.

### Visual direction (approved: the "visual test")
- Rooms are **360° panoramas rendered in Blender** (procedural scene scripts), viewed with the
  **phone gyro** like Street View inside a room. Tap glowing rings to inspect things, and tap
  floor arrows to move between places ("nodes").
- **Gyro is the default.** "Swipe to look" is a toggle hidden in the ⚙ settings sheet.
- Look: dark, grimy, emergency-red outbreak facility, with haze, blood, scattered papers and dead
  ceiling panels. **Not** clean or clinical.
- Gaussian splats and full-VR split screen were considered and rejected for now: splats are too
  heavy on venue Wi-Fi and mid-range phones, and VR cuts players off from each other.

## Workflow
- Work directly on **`main`** (changed from `deayan`). Claude commits; **the user pushes manually**.
- The co-creator deploys the branch as a test build. Feedback comes back over Remote Control and
  gets fixed fast.
- Test without 15 people: build **bot players / a simulator** so 2 humans plus bots can play a
  full game.

## Status
- [x] Visual test: Training Room (`#tutorial`).
- [x] Rules walkthrough "How the night works" (`#howto`, also after the training room): `Manual.jsx`, one idea per
      screen, hands-on ping / vote / hold. Teaches every mechanic, no story twists (no Director, no 01:47, no "reversal").
- [x] Full game (Dec 2026 overnight build): six Blender-rendered 360° rooms with role-based
      puzzles, round/team engine, key fragments, zombies/hive/votes, finale, both endings,
      registration + ticket check-in, host console, projector screen, bots, simulator, Kokoro voice
      audio logs. Verified end to end in the browser and with `backend/test/simulate.js`.
- [x] Big-room upgrade (3 Dec 2026, after the first online test): 3–4 places per room, people
      sheet instead of avatars, CC0 zombie dressing, the zombie hive race with three hive rooms,
      cure/contain votes. Verified in the browser and with the simulator.
      See `GAME_GUIDE.md` (how it plays), `DEPLOY.md` (Render + Cloudflare + event night), `ONLINE_TEST.md` (push + test on phones online), `TESTING.md` (local).
- [x] Opening film (11 Dec 2026): HyperFrames edit of Blender camera shots, Qwen3-TTS voices (Marsh + announcer,
      normalised to -16 LUFS), a synthesized dread score (`scenes/make_film_music.py`; only the induction-tape jingle is cheerful), MMAudio effects. Tested in the browser (sync, rejoin, skip, replay) and with the simulator.
- [ ] Not yet: real-phone playtest with a group (and of the hive race), including the film's sound on iPhone; more cinematics for later plot points; richer sound design (sampled ambience; procedural ambience + stingers exist in `src/game/sfx.js`).

## Known problems
- **Still open:** `zombie-ctf/backend/.env` with the **real MongoDB password is committed to git**.
  The owner must rotate the Atlas password, set it as a Render env var and untrack the file
  (`git rm --cached`). Don't delete it without telling the user. Steps are in `DEPLOY.md`.
- Fixed by the rebuild: grouping by join order, client-side answer checks, phone-side infection
  timer, one-shot votes, missing endings. All answers are checked on the server; phones never
  receive another role's data or any answer.

## Code map
- `zombie-ctf/` is the Vite + React 19 frontend (three.js for the 360° rooms). Pages are lazy-loaded.
  - `src/App.jsx`: router. `/` game, `#register`, `#host`, `#screen`, `#tutorial`.
  - `src/game/`: the player app.
    - `Player.jsx`: join, lobby, briefing, keys/door, solved, intermission (outbreak, vote), finale, ending, menu,
      Hive panel, hive hatch (`HiveDoor`), hive fed screen (`HiveFed`) and `BitePicker`.
    - `RoomScene.jsx`: one 360° room: role card, HUD, compass, places strip, people sheet, panels, hints.
    - `Panels.jsx`: hotspot sheets (text, locked "who can read this", tables, audio, keypad, ECG, waves, dials, breaker).
    - `decals.js`: runtime canvas textures drawn onto room surfaces (per-team and per-role content).
    - `net.js`: socket, `usePlayer`, clock helpers. `layouts.js`.
  - `src/pages/`: `Register.jsx`, `Host.jsx` (check-in, game, teams, players, log), `Screen.jsx` (projector).
  - `src/components/Panorama/PanoramaViewer.jsx`: 360° viewer (gyro/swipe, hotspots, decals, look sync).
  - `src/components/Tutorial/`: training room, `Manual.jsx` (rules walkthrough), `AudioLog` (with transcript fallback), `Keypad`.
  - `src/rooms/<room>.layout.json`: nodes (with what each can `see` and its `links`), hotspots, decal anchors (written by Blender).
  - `public/rooms/<room>/<node>.jpg`: one panorama per place. `public/audio/`: damaged voice logs. `.node-version` pins Node 22 for Pages.
  - `legacy/`: the original 2D game, untouched, excluded from lint and the build.
- `zombie-ctf/backend/`: Express + Socket.io (CommonJS).
  - `server.js`: REST (`/api/health`, `/api/register`, `/api/host`) + socket events (join, act, look, screen, host).
  - `game/engine.js`: the single game: phases, teams, keys, roles, bots, zombies, votes, finale, views (player/screen/host).
  - `game/puzzles/*.js`: one file per room: roles, `generate(rng)` per-team answers, `view(v, roles)`, `check`.
    `index.js` lists the six human rooms (`order`) and the three hive rooms (`hive`; files set `hive: true`).
  - `game/content.js`: briefing, outbreak, endings, team names. `game/store.js`: Mongo, or file (`--file-store`, `STORE_FILE`).
  - `test/simulate.js`: full-game end-to-end test.
- `zombie-ctf/scenes/`: Blender scene scripts (`station.py` kit + one per room, `render_all.sh`) and audio generators.

### Making or changing a 360° room
1. Write `scenes/<room>.py`, using `scenes/tutorial_room.py` as the template. It builds geometry
   with procedural materials, registers `hotspot(id, loc)` points and `NODES`, then renders one
   equirect per node.
2. Preview: `"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scenes/<room>.py -- --preview`
   (about 15 seconds, RTX 5070 Ti). Full: drop `--preview` (about 2 minutes per node at
   4096×2048, 384 samples).
3. Convert: `ffmpeg -i scenes/out/<room>_<node>.png -q:v 3 public/rooms/<room>/<node>.jpg`
4. Coordinates: Blender is Z-up and three.js is Y-up, so three = (x, z, −y). Cameras face Blender
   +X, which is the centre of the equirect and matches three.js. The layout JSON is written
   already converted.
5. Dev helpers: in `npm run dev`, `window.__look("<hotspot label>")` points the camera at a hotspot
   visible from the current place, and `window.__go("<node>")` walks there.
6. `anchor(..., only=["node"])` / hotspots are shown only where the node can see them (`_visibility`).
   Keep light panels away from node zeniths (they blow out as white bands).

### Rendering rooms
`bash scenes/render_all.sh [--preview] [rooms...]` renders and converts with a bloom pass (the ffmpeg
filter must start with `format=gbrp`, or the image turns purple). `--layout-only` rewrites just the
layout JSON (fast). A full render of all nine rooms (33 places) takes about 1.5–2 hours.

### Opening film
`zombie-ctf/film/` is the HyperFrames project (`index.html` + `compositions/`, `SPEC.md`, `STORYLINES.md`).
Shots: `blender -b -P scenes/film_shots.py -- <shot>` → `scenes/out/film/make_shots.sh` → `film/assets/shots/`.
Voices: `scenes/make_film_voice.py` (Pinokio Qwen3-TTS venv). Effects: `scenes/make_film_sfx.py` (MMAudio).
Shots, music, effects and renders are gitignored (regenerable). Render with the HyperFrames CLI to `film/renders/`, then
encode 720×1280 with loudnorm I=-15 into `public/intro/chrysalis.mp4` (+ poster `chrysalis.jpg`).
`src/game/IntroFilm.jsx` plays it in sync; the player and screen views get `v.film` during the briefing.

### Reusable A3 poster
`marketing/poster/`: A3 PDF (exact size and with 3 mm bleed) + PNG. It carries no date, place or price on purpose, so one print run
serves every event; the QR is `https://deayanevents.pages.dev`, so **keep that address alive**. Art: `scenes/poster.py`
(Blender, needs `POSTER_FONT`), then `marketing/poster/make_poster.py` grades it, adds vector type + QR and scan-tests the result.

### Audio clues
Game logs: `scenes/make_audio_kokoro.py` (run with Pinokio's Kokoro Python, offline, voice `bf_emma`)
writes clean WAVs, then `scenes/make_audio.ps1` damages them into `public/audio/`. The lab element
sets must match `AUDIO_SETS` in `backend/game/puzzles/lab.js`. Dropouts are kept away from the key
words. The tutorial log still uses `scenes/make_tutorial_audio.ps1` (Windows TTS).

## Running and testing
See `TESTING.md`. Short version: `npm run local` in `zombie-ctf/backend` (file store, host key
`chrysalis`), then `npm run dev` or `npm run phone` in `zombie-ctf` (Vite proxies `/api` and
`/socket.io` to :5000, so phones need only the one address). Never test against the real Atlas DB.
Never run two local servers on the same store file (use `STORE_FILE` for the second).
