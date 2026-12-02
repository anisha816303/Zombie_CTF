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
- **Zombies:** everyone starts human. After a set number of rounds, one or a few become zombies
  (the count scales with headcount, roughly 1 per 15). The co-creator's original idea is the core:
  zombies complete their own tasks, and that makes the next human who finishes a clue get told
  they're infected. Infection only happens through the game, never physical contact. Exact rules
  are still TBD; propose them, don't assume.
- **Less reading.** Use visuals, audio clues (deliberately distorted "recovered" recordings that
  are understandable after 2–3 listens) and short HyperFrames videos for key plot points, only
  where it helps. Voice and image models are available locally via Pinokio.

### Visual direction (approved: the "visual test")
- Rooms are **360° panoramas rendered in Blender** (procedural scene scripts), viewed with the
  **phone gyro** like Street View inside a room. Tap glowing rings to inspect things, and tap
  yellow floor markers to move between viewpoints ("nodes").
- **Gyro is the default.** "Swipe to look" is a toggle hidden in the ⚙ settings sheet.
- Look: dark, grimy, emergency-red outbreak facility, with haze, blood, scattered papers and dead
  ceiling panels. **Not** clean or clinical.
- Gaussian splats and full-VR split screen were considered and rejected for now: splats are too
  heavy on venue Wi-Fi and mid-range phones, and VR cuts players off from each other.

## Workflow
- Work on branch **`deayan`**. Claude commits; **the user pushes manually** (`git push -u origin deayan`).
- The co-creator deploys the branch as a test build. Feedback comes back over Remote Control and
  gets fixed fast.
- Test without 15 people: build **bot players / a simulator** so 2 humans plus bots can play a
  full game.

## Status
- [x] Visual test: Training Room (`#tutorial`), with gyro, hotspots, two viewpoints, a damaged
      audio log and the keypad. Works with no server.
- [ ] **Next (overnight build):** all puzzles and rooms in the new style. Round/group engine
      (fixed per round, reshuffled, any headcount, per-group answers), key fragments across teams,
      zombie phase, host controls, bots for testing, Cloudflare-ready build.
- [ ] Endings (human and zombie), projector/host screen, cinematics.

## Known problems in the original code (fix during the rebuild)
- `zombie-ctf/backend/.env` with the **real MongoDB password is committed to git**. The owner
  must rotate the Atlas password, set it as a Render env var and untrack the file. Don't delete
  it without telling the user (pulling a delete removes her local copy).
- Groups are formed by join order (`index % n` on the client), so friends who register together
  end up grouped. Every group has the same answer.
- Several rooms check answers on the phone (Sector B and Server Core send the answer themselves;
  Sector B logs its code to the console).
- The infection timer runs on the victim's phone, so locking the phone dodges it. Each zombie
  vote can only happen once per game.
- No endings on either path. The README says 1 patient zero; the code picks 5.

## Code map
- `zombie-ctf/` is the Vite + React 19 frontend (three.js for 360° rooms).
  - `src/App.jsx` is the scene router. `#tutorial` opens the training room with no login.
  - `src/components/Panorama/` holds the reusable 360° viewer (`PanoramaViewer.jsx`) and the
    gyro/permission helpers (`motion.js`).
  - `src/components/Tutorial/` holds the training room, `AudioLog`, and a reusable `Keypad`.
  - `src/components/Settings/` holds the hidden settings sheet (gyro/swipe toggle, recenter).
  - `src/rooms/<room>.layout.json` holds node and hotspot positions, generated by Blender.
  - `public/rooms/<room>/` holds panorama JPGs (4096×2048) and audio.
  - The old 2D rooms (`Lab`, `SectorB`, `Archives`, `MedBay`, `ControlRoom`, `ServerCore`,
    `VentilationShafts`, `BioWaste`) are still there untouched.
- `zombie-ctf/backend/` is Express + Socket.io + Mongoose (`routes/auth.js`, `routes/puzzles.js`).
- `zombie-ctf/scenes/` holds the Blender scene scripts and audio generators.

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
5. Dev helper: in `npm run dev`, `window.__look("<hotspot label>")` points the camera at a hotspot.

### Audio clues
`scenes/make_tutorial_audio.ps1` uses Windows TTS (placeholder) and an ffmpeg damage chain
(band-pass, bitcrush, crackle, dropouts, wobble). Swap in Pinokio voices for the real game.

## Running and testing
See `TESTING.md`. Short version: `cd zombie-ctf && npm install && npm run dev` (PC), or
`npm run phone` (HTTPS on your Wi-Fi, needed for gyro on phones). VS Code "Live Server" does
**not** work: this is a Vite/React app and must be run through Vite.
