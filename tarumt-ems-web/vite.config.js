import process from 'node:process'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Laravel API. The browser never calls it directly: every /api,
// /sanctum and /images request goes to this dev server, which forwards it.
// That keeps the app and the API on ONE origin, so the session cookie and
// Sanctum's CSRF cookie work the same on localhost and on a phone.
const API_TARGET = process.env.EMS_API_TARGET || 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `npm run dev:lan` — reachable from a phone on the same Wi-Fi, over
  // HTTPS, because phone browsers only allow the camera (QR scanner) on a
  // secure page. The certificate is self-signed: the phone shows a warning
  // once, which is expected for a local demo.
  const lan = mode === 'lan'

  return {
    plugins: [react(), ...(lan ? [basicSsl()] : [])],
    server: {
      host: lan ? true : undefined,
      proxy: {
        '/api': { target: API_TARGET, changeOrigin: true },
        '/sanctum': { target: API_TARGET, changeOrigin: true },
        '/images': { target: API_TARGET, changeOrigin: true },
      },
    },
  }
})
