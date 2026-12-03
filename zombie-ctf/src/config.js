// Where the game server lives.
// - Production (Cloudflare Pages): set VITE_API_URL to the Render URL at build time.
// - Dev (`npm run dev` / `npm run phone`): leave it unset; Vite proxies /api and /socket.io
//   to the local backend on port 5000, so phones on your Wi-Fi work too.
const fromEnv = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, ""); // tolerate a trailing slash
const API_BASE_URL = fromEnv || (import.meta.env.DEV ? window.location.origin : "http://localhost:5000");
// A production build without VITE_API_URL can't reach the server (it would try the visitor's own PC).
export const MISCONFIGURED = !fromEnv && !import.meta.env.DEV && window.location.hostname !== "localhost";

export default API_BASE_URL;
