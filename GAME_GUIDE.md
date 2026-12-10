# Zombie CTF: how the game works

A live social game for one room of strangers (built for ~50, works from about 8 up to 100+).
Two to three hours. Everyone plays on their own phone. The puzzles can only be solved by **talking**:
inside your team, and across teams.

---

## The story: Project Chrysalis

> STATION 7-B. 23:12, station time. You were hired this week. Tonight was meant to be your induction.
> Last night at 01:47, someone used Dr. Evelyn Marsh's clearance to shut down the ARC-7 cold storage.
> ARC-7 was the only thing holding the Chrysalis vector back. The station sealed itself.
> At 01:47 tonight the Director's override fires again. When it does, Station 7-B is sealed forever.
> One more thing. The vector incubates. Some of you may already carry it… and not know.

Each room uncovers a piece of the truth:

| Round | Room | What the players learn |
|---|---|---|
| 1 | Dr. Marsh's Lab | The last stable ARC-7 precursor is recovered. "The vector mutated faster than any model predicted." |
| 2 | Sector B · Decontamination | Sector B was *manufacturing* Chrysalis by the tonne. This was never an accident. |
| 3 | The Archives | Marsh's badge was cloned. The 01:47 shutdown came from the **Director's** terminal. |
| 4 | MedBay | ARC-7 works on early-stage infection. Stage two can come back. Stage three cannot. |
| 5 | Control Room | Every exit is wired to the Director's override, set to fire again at 01:47. |
| 6 | Server Core | The reversal code is entered and the breakers are thrown. Then comes the finale. |
| Finale | The 01:47 Reversal | Everyone in the room holds the breaker at once. |

A **station clock** runs on every screen from 23:12. The finale always lands on **01:47**.

---

## The shape of a night

```
Lobby → Briefing → Round 1 → Round 2 → Round 3 → OUTBREAK → Round 4 → vote → Round 5 → vote → Round 6 → vote → FINALE → Ending
```

### Joining (tickets)
1. Players register beforehand at **`/#register`** with a name and phone number, and get a **6-letter ticket** (like `EPW-GHQ`).
2. They pay at the door. The host taps **Mark paid** in the check-in tab.
3. The player opens the game link and types their ticket. If they're early, the phone waits and
   **opens by itself** the moment the desk marks them paid.
4. Walk-ins: the host types a name and gets an instantly activated ticket.
5. If a phone dies, the player logs in on any other phone with the same ticket and carries on.

While they wait in the lobby, players do the **Training Room** in two parts (no server needed):
1. **Practise in a room** (2 min): gyro look-around, tapping rings, moving between places, audio clues, keypads.
2. **How the night works** (4 min, also at `/#howto`): 16 screens, one idea each, a moving picture and one
   short line. It covers new teams every round, pinging for key fragments, the yellow 🔑, roles, big rooms,
   different answers per team, hints and countdowns, the Hive (turning, bites, sealed teams, guarding your
   code), the vote, and a HOLD practice. Three screens are hands-on (ping, vote, hold). No story twists.

### Rounds
Every round, every team plays **the same room with the same method, but a different answer**.
Shouting your answer across the room helps nobody. Explaining *how* you solved it helps everyone,
and that's encouraged.

**Teams are reshuffled every round** (about 4 per team) so that people meet as many new faces as
possible. The engine minimises repeat pairings. Any headcount works; team sizes flex.

Each round has two steps:

1. **The door (keys).** Your team's door code is 3 digits, split into fragments **A, B, C**. Each
   fragment is carried by **someone in a different team**. Your phone tells you their name and
   team. Find them and ask. **Ping** buzzes their phone so they raise a hand. You're also carrying
   fragments for other teams, so people will come looking for you. This is the main mixing moment.
2. **The room.** A 360° room you look around in by moving your phone (or swiping, in settings).
   Every room has **3–4 places** you can walk to (a main space plus side rooms such as Marsh's
   office or the morgue). Tap the yellow floor arrows, or the place buttons at the bottom. Clues
   are spread across the places, so teams split up and call things out to each other.
   **👥** lists the people in your team, their roles, and which place each one is standing in.
   Everyone has a **role**, and each role sees information nobody else does. The answer
   only comes out of putting it together, out loud.

Hints unlock at **5 and 9 minutes**. A round lasts 20 minutes (host can extend). When every team
is through, the game moves on by itself after 20 seconds, or the host can move it on.

---

## The six rooms

Each room shows a role card first. If a team has fewer people than roles, someone holds two roles.
Bots don't hold roles.

### 1 · Dr. Marsh's Lab: "load the three stable vials"
- 🎧 **Listener** plays Marsh's damaged recording (understandable after 2–3 listens). She names three elements, in order.
- 🧪 **Chemist** reads the batch index on the whiteboard: element → rack position (e.g. COBALT → D3).
- 🔬 **Lab Tech** reads the microprint digit under each vial.
- **Answer:** the three vial digits in Marsh's order (3 digits).

### 2 · Sector B: "open the decon gate"
- 🔦 **UV Scout** sees the UV-ink purge order on the wall (four hazards, e.g. GAS ▸ BIO ▸ CHEM ▸ FIRE).
- 🔧 **Engineer** reads the number tag beside each of the six valves.
- 🩺 **Inspector** reads each valve's pressure gauge, a correction from −2 to +2.
- **Answer:** for each hazard in purge order, tag + correction, wrapping past 9 (4 digits).

### 3 · The Archives: "find the 01:47 override record"
- 💾 **Archivist** decrypts the access log: time, door code, badge, record number.
- 📇 **Clerk** has the staff roster (who owns which badge) and the door-code legend.
- 📝 **Analyst** has Marsh's note: *"Someone used MY clearance token at 01:47. The ARC-7 cold storage door."*
- **Answer:** the REC number of the one line with that time, that door and Marsh's badge. There are deliberate decoys, including the Director at the same door in the same minute.

### 4 · MedBay: "dose the four beds"
- 📈 **Monitor Tech** sees the live heartbeat on each bed's monitor and has to *describe* it ("racing", "stumbling double-spikes", "flat with one huge spike"…).
- ⚕️ **Medic** has the staging chart (heartbeat → stage → dose digit).
- 📋 **Orderly** has the night-rounds order (e.g. Bed 2 → 4 → 3 → 1).
- **Answer:** the four dose digits, in rounds order. The four beds always show four different stages.

### 5 · Control Room: "sync the carrier wave"
- 🎛️ **Operator** has the dials (frequency 1–6, amplitude 10–100%, phase 0–315°) but **can't see the target**.
- 👁️ **Observer** sees the target wave **and the Operator's wave live** on the main screen, and talks them onto it. The screen flashes **SYNC ✓** when it matches.
- 📐 **Calibrator** has the exact phase offset.
- **Answer:** the Operator taps **LOCK CARRIER** when everything matches.

### 6 · Server Core: "enter the reversal, throw the breakers"
- 🧭 **Navigator** has the bearing sequence (e.g. 180° → 000° → 225° → 270°). Everyone's screen shows a **compass**: the team turns together, physically.
- 📡 **Scanner** reads the digit on the bulkhead plate the team is facing.
- **Answer:** the four plate digits. Then **every human in the team presses and holds the breaker at the same time for 3 seconds**.

---

## Zombies: the Hive (from round 3 onwards)

Everyone starts human. After round 3 (host can change it), the scanners flag **anomalies**:
about **1 in 15 players** (at least 1) secretly become zombies. Their phone tells them privately.
The projector and every phone show only the *number* of anomalies, never names.

Infection only happens through the game, never by touch.

### The race
From the next round on, **zombies stop playing with the humans**. They form their own hidden
**Hive teams** (about 4 per team) and race through their own rooms while the humans play theirs:

| Hive room | Roles | Answer |
|---|---|---|
| 🐾 **The Vents**: a duct junction with six numbered shafts | **Tracker** smells which three shafts the humans crawled through, numbered 1-2-3 · **Crawler** reads each shaft's damper dial | the damper digits along the scent trail (3) |
| 🔥 **Bio-waste Incinerator** | **Manifest** has the burn order by drum colour · **Scanner** reads the scorched tag on each drum | the tags in burn order (4) |
| ❄️ **Cold Storage**: five cryo pods | **Watcher** reads each pod's temperature · **Engineer** reads each pod's ID | the IDs of the three warmest pods, warmest first (3) |

A Hive team works through the rooms in a loop, **as many as it can in a round**:

1. **The hatch.** The hatch into the next room is rusted shut. It opens with the **door code of a
   human team that's still hunting for fragments** (the phone names the team). Zombies go and
   eavesdrop, or ask innocent questions. Otherwise it rusts open by itself after 4 minutes.
2. **The room.** Same idea as the human rooms: roles, places, talking. One zombie alone holds every role.
3. **Fed.** Each cleared room earns the Hive team **bites** (one for every two active members, at
   least one). Then the next room opens 12 seconds later.

### Bites
- A bite **marks a human whose team hasn't cleared its room yet**. A team that clears its room is
  **sealed** for the rest of the round: the Hive can't reach any of them. So speed protects humans.
- Nobody notices anything during the round. **At the end of the round, everyone marked turns**,
  is told privately, and hunts with the Hive from the next round.
- Bites that aren't used fade at the end of the round.
- The projector shows **Hive activity** (hunts completed and how many survivors are marked), never who.
- Humans see a warning on their door screen: clear your room fast, don't say your code near strangers.

So the race decides the night: humans clearing rooms fast keep themselves human and make the
finale easier; a fast Hive grows, and fewer humans are left to hold.

### Scan votes (after each round, once the outbreak has happened)
- Everyone votes on their phone for who they think is infected. Votes can change until the timer ends (60 s).
  A good clue: who wasn't in any team this round?
- The most-voted person is **scanned**, but only if they got at least max(2, 15% of voters).
  - **Turned this very round →** caught early: ARC-7 **cures** them and they're human again
    (Marsh's note: "stage two can still come back").
  - **Infected for longer →** **contained**. They keep helping their Hive team solve rooms, but they
    earn no bites and their hold won't count in the finale.
  - **Clean →** wasted ARC-7. The finale needs **5% more** people holding.
- No clear majority means nobody is scanned.
- In the finale **a zombie's hold doesn't count**. They're told: "Pretend anyway."

---

## The finale: the 01:47 Reversal

Every phone turns into one giant **HOLD** button. The projector shows `holding / needed`.

- **Needed** = (75% − 25% × the fraction of rooms solved all night + 5% per clean scan) of everyone
  still active, clamped between 50% and 95%. It's **never more than the number of humans
  actually left**: if the hive has grown huge, every last survivor must hold.
- Only **humans'** holds count, so the count can be lower than the number of people pressing.
- Hold the threshold together for **3 seconds** within 2 minutes → **Humans win.**
  Otherwise → **The Hive wins.**

Solving more rooms all night makes the finale easier, and keeps more people human. Wrongly scanning humans makes it harder.

### Endings
- **Humans:** "OVERRIDE REVERSED". ARC-7 floods the vents and the infected wake up as themselves. You walk out into a grey Bangalore dawn, together.
- **Hive:** "STATION 7-B IS SEALED". The Hive takes the comms and broadcasts a calm, friendly ALL CLEAR. Rescue teams are already on their way down.

Then the projector reveals **everyone who was infected** (☣☣ marks patient zero).

---

## Running it: the host's script

You need: a laptop or phone for the **host console** (`/#host`) and good Wi-Fi. A TV or projector
showing **`/#screen`** is optional: every phone shows the briefing in sync, a shared "Round 1 starts in"
countdown, the break countdown between rounds, the votes and the ending, and rounds start by themselves
(Game tab → **Phones run the show**).

| Moment | What you do | What you say (suggested) |
|---|---|---|
| Doors open | Check-in tab: search, **Mark paid**, show them their ticket | "Open the link, type your ticket, then do both parts of the Training Room while we wait." |
| Everyone's in | Game tab → **▶ START BRIEFING** | "Read along on your phones." Round 1 starts by itself after the countdown. |
| Round 1 | **▶ START ROUND 1** | "Your door's key is in someone else's pocket. Go find them." |
| During rounds | Watch the Teams tab. **Give hint** or **Force ▶** a team that's stuck | Walk around. Push people towards the method, not the answer. |
| After round 3 | Outbreak screen appears by itself | "The scanners found something. Some of you are not who you were an hour ago." |
| Rounds 4–6 | The Hive plays its own rooms; the projector shows Hive activity | "Something is moving in the vents. Clear your room and you're sealed in." |
| Votes | The vote runs for 60 s, then **NEXT** shows the result | Read the scan result out dramatically. |
| After round 6 | **NEXT** → Finale | Count down from 3 out loud. Everyone presses together. |
| Ending | Projector shows the result and the infected | Applause for patient zero. Then food, music, talking. |

Host tools: **+2 min**, **End round**, per-team **Give hint** and **Force** (skip the door or solve
the room), **Infect / Cure / Kick** (Players tab), settings (team size, outbreak round, round
length, vote and finale seconds), bots for testing, and **Reset** (back to the lobby keeping joined players, or also clearing joined
players; registrations and tickets are always kept).

The Teams tab shows every team's door code, answer and fragment holders, so you can always rescue a team.
Hive teams are listed there too (☣, with their room, hunts and bites ready, and the prey's code that opens their hatch).
Settings also has **Hive hatch auto-opens after (s)** (default 240).

---

## Design rules (why it's built this way)
- **Nobody can solve alone, and no team can race ahead**: door fragments live in other teams.
- **Same puzzle, different answers**: helping others means teaching, not copying.
- **Reshuffled teams every round**: you'll have worked closely with 12–16 different people by the end.
- **Fixed teams within a round**: no mid-puzzle shuffles, no idle kicks. If someone's quiet on the server, they're talking.
- **No props, no QR codes**: just phones, a projector and people.
- **Reading kept short**: the puzzles are visual (rooms, monitors, waves, compass) and audio (damaged recordings).
- **Sound**: station ambience and stingers (door, solve, wrong code, outbreak klaxon, infection heartbeat, scan, finale, endings) are generated live in the browser, with no files. The hum ducks while a voice log plays. ☰ → Sound toggles it.
- **Never awkward**: zombies are social deduction, not confrontation; contained players keep playing with their Hive team, and fresh infections can be cured.
- **Rooms you can walk around**: every room is rendered in Blender as several 360° viewpoints, and each viewpoint only shows the clues you could actually see from there. The zombies in the rooms are posed CC0 human figures (Blender Studio's Human Base Meshes), rigged and dressed in the scene scripts.
