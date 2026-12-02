# How to test Zombie CTF on your PC and phone

## Why VS Code "Live Server" showed a blank screen

Live Server just hands the raw files to the browser. This app is written in React/JSX and has to
be translated by **Vite** before a browser can run it. So the blank screen wasn't the Render
server sleeping. Run it through Vite instead, as below.

## One-time setup

1. Install **Node.js** (LTS) from nodejs.org if `node -v` doesn't work in a terminal.
2. In a terminal:

```powershell
cd D:\All_Folders\Debayan_Work\ZombieCTF\Zombie_CTF\zombie-ctf
```

```powershell
npm install
```

## Test on your PC

```powershell
npm run dev
```

Open **http://localhost:5173/#tutorial** to go straight into the Training Room. Or open
http://localhost:5173 and tap **Training Room (no login)**.
On a PC there's no gyro, so it switches to drag-to-look automatically.

Stop the server with `Ctrl + C` in the terminal.

## Test on your phone (gyro!)

Phones only allow motion sensors on **secure (https)** pages, so use phone mode:

```powershell
npm run phone
```

1. Your phone must be on the **same Wi-Fi** as the PC.
2. The terminal prints a line like `Network: https://192.168.0.114:5173/`. Open that address on your
   phone **with `#tutorial` added at the end**, e.g. `https://192.168.0.114:5173/#tutorial`.
3. The phone will warn that the connection isn't private. That's expected (it's your own PC).
   - Android Chrome: **Advanced → Proceed**.
   - iPhone Safari: **Show Details → visit this website**.
4. If Windows asks whether Node.js may use the network, allow **Private networks**.
5. Tap **Enter**. On iPhone, allow **Motion & Orientation** when asked.
6. Hold the phone up and turn around.

If the page doesn't load on the phone, check the PC and phone are on the same Wi-Fi (not a guest
network), and that the Windows firewall allowed Node.

## What doesn't need the server

The **Training Room needs no server, login or database**. It runs entirely on the phone.

The rest of the game (login, rooms, zombies) needs the backend on Render (or run locally with
MongoDB). That part gets rebuilt next.

## Settings inside a room

Tap the ⚙ at the top right to:
- switch to **Swipe to look** (for anyone whose gyro doesn't work)
- **Recenter view**
- exit the room
