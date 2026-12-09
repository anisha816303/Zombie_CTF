# Testing Zombie CTF on your PC and phones

> Testing on the published website instead? See `ONLINE_TEST.md`.

You can play a **complete game with 1–2 real phones plus bots**: no Render, no MongoDB, no internet.
Everything runs on your PC; phones on the same Wi-Fi connect to it.

> VS Code "Live Server" doesn't work: this is a Vite/React app and must run through Vite.

## One-time setup
Install **Node.js 22 LTS** (nodejs.org). Then, in PowerShell:

```powershell
cd D:\All_Folders\Debayan_Work\ZombieCTF\Zombie_CTF\zombie-ctf
```

```powershell
npm install
```

```powershell
npm install --prefix backend
```

## Start it (two terminals)

**Terminal 1: game server** (saves to `backend/.data/store.json`, never touches the real database):

```powershell
cd D:\All_Folders\Debayan_Work\ZombieCTF\Zombie_CTF\zombie-ctf\backend
```

```powershell
npm run local
```

The host password is `chrysalis` locally (set `HOST_KEY` to change it), until you set a real one with
`node scripts/set-host-password.js --file-store`. With MongoDB there is no default: see DEPLOY.md → “Host password”.

**Terminal 2: website.** Use `npm run phone` if you'll use phones (HTTPS, needed for gyro), or `npm run dev` for PC only:

```powershell
cd D:\All_Folders\Debayan_Work\ZombieCTF\Zombie_CTF\zombie-ctf
```

```powershell
npm run phone
```

It prints something like `Network: https://192.168.0.114:5173/`. The website proxies the game
server, so phones only need that one address.

On the phone: open the address, accept the "not private" warning (it's your own PC: Android:
Advanced → Proceed, iPhone: Show Details → visit this website). If Windows asks whether Node may
use the network, allow **Private networks**.

## Play a full game: 1 phone + PC + bots

| Window | Address |
|---|---|
| PC tab 1: host | `https://localhost:5173/#host` (password `chrysalis`) |
| PC tab 2: projector | `https://localhost:5173/#screen` |
| Phone (and a second phone, if you have one) | `https://<PC-IP>:5173/` |

1. **Register:** on the phone open `/#register`, enter a name and any 10-digit number. You get a ticket.
2. **Join:** open `/` on the phone and enter the ticket. It says *not activated yet* and waits.
3. **Check in:** host → Check-in → **Mark paid**. The phone opens by itself.
4. **Bots:** host → Game → **+8 bots** (bots fill teams, carry key fragments, solve their own rooms, vote, bite and hold).
5. **Faster zombies (optional):** host → Game → Settings → *Outbreak after round* = 1.
6. **▶ START BRIEFING**, then **▶ START ROUND 1**.
7. On the phone: find your fragment holders in the list, tap **Ping** (a bot reveals its digit after ~2 s), and enter the door code.
8. Read the role card → **Enter room** → look around, tap the glowing rings, solve. With bots, *you* hold every role.
9. Stuck or short on time? Host → Teams → **Force ▶**, or Game → **End round**.

### What to check
- [ ] Registration → ticket → "not activated" → Mark paid → phone opens by itself.
- [ ] Training Room (`/#tutorial`): gyro look-around, rings, audio log, keypad.
- [ ] Teams reshuffle every round. Door fragments come from other teams. Ping buzzes or reveals.
- [ ] Each room: role card, 360° view, 3–4 places to walk to (floor arrows or the place strip), 👥 people list with who is where, panels, hints at 5 and 9 min.
- [ ] Wrong answer → *Access denied* plus a short cooldown. Right answer → story reveal.
- [ ] Lab: play the damaged recording (sound on!). It should be clear after 2–3 listens.
- [ ] Control Room: move the dials, and the orange wave on the main display follows live. *SYNC ✓* when matched.
- [ ] Server Core: the compass follows your heading. Override code → hold the breaker for 3 s.
- [ ] Outbreak screen on phone and projector. As a zombie (host → Players → Infect yourself), next round you're on a HIVE team:
      hatch (enter a hunting human team's door code, or wait for it to rust open) → hive room → solve → bite picker → mark a human → next hive room.
- [ ] The marked human turns at round end (*you've turned* notice) and plays the next round on a hive team.
- [ ] Scan vote: someone who turned this round is cured; an older zombie is *CONTAINED*; a clean human costs +5% in the finale.
- [ ] Sound (phone volume up): door hiss + clunk on entry, a chime on solve, a buzz on a wrong code, a klaxon at the outbreak. ☰ → Sound turns it off.
- [ ] Finale: hold the big button. The projector counts `holding / needed`. Ending + the infected list.
- [ ] Kill the game server (Ctrl+C) mid-round and start it again: the game resumes where it was.
- [ ] Sign out and back in with the same ticket on another phone: same player, same team.

### Two real phones
Register two tickets. If you're on the **same team**, try the Lab together: one plays the
recording, the other reads the whiteboard. In the Control Room one turns the dials and the other
watches the screen. That's the real experience.

## Automated end-to-end test
A script plays an entire game against a separate local server (12 fake players: joins, wrong and
right codes, all six answers, holds, outbreak, votes, bites, finale):

```powershell
cd D:\All_Folders\Debayan_Work\ZombieCTF\Zombie_CTF\zombie-ctf\backend
```

```powershell
$env:PORT=5055; $env:HOST_KEY="test"; $env:STORE_FILE=".data/sim.json"; Start-Process node -ArgumentList "server.js","--file-store" -NoNewWindow
```

```powershell
node test/simulate.js http://localhost:5055 test
```

It ends with `ALL GOOD`. Stop that server afterwards (close the terminal, or stop the process
listening on port 5055).

## Reset local data
Stop the game server and delete `zombie-ctf/backend/.data/`. Or use host → Game → Reset.

## Lint and production build

```powershell
cd D:\All_Folders\Debayan_Work\ZombieCTF\Zombie_CTF\zombie-ctf
```

```powershell
npx eslint .
```

```powershell
npm run build
```
