// Where the game server lives.
// - Production (Cloudflare Pages): set VITE_API_URL to the Render URL at build time.
// - Dev (`npm run dev` / `npm run phone`): leave it unset; Vite proxies /api and /socket.io
//   to the local backend on port 5000, so phones on your Wi-Fi work too.
const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? window.location.origin : "http://localhost:5000");

export default API_BASE_URL;
