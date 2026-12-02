import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// `npm run dev`    → http://localhost:5173 (PC only)
// `npm run phone`  → https://<your-PC-IP>:5173 so phones on the same Wi-Fi can open it.
//                    HTTPS is required: phones only allow gyro/motion on secure pages.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'phone' ? [basicSsl()] : [])],
  server: { host: mode === 'phone' ? true : 'localhost' },
}))
