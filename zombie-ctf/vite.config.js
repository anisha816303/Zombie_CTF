import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import process from 'node:process'

// `npm run dev`    → http://localhost:5173 (PC only)
// `npm run phone`  → https://<your-PC-IP>:5173 so phones on the same Wi-Fi can open it.
//                    HTTPS is required: phones only allow gyro/motion on secure pages.
// Both proxy the game server (backend on :5000, `npm run local` in backend/).
const backend = process.env.BACKEND || 'http://localhost:5000'
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'phone' ? [basicSsl()] : [])],
  server: {
    host: mode === 'phone' ? true : 'localhost',
    proxy: {
      '/api': { target: backend, changeOrigin: true },
      '/socket.io': { target: backend, ws: true, changeOrigin: true },
    },
  },
}))
