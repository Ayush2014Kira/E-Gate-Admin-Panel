import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Served under a path so it can sit next to the VMS app on the same domain.
// Default /eGate-admin/; set VITE_BASE in .env to change it (e.g. /admin/).
const basePath = (value) => `/${String(value || '/eGate-admin/').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/')

export default defineConfig(({ command, mode }) => ({
  plugins: [react()],
  base: basePath(loadEnv(mode, process.cwd(), '').VITE_BASE),
  // Fixed port (VMS is 5174, OEMup's frontend 5173); strictPort: fail instead of moving silently
  server: { port: 5175, strictPort: true },
  // Production builds drop console.log / debug calls (console.warn / error stay)
  esbuild: command === 'build' ? { pure: ['console.log', 'console.debug', 'console.info'], drop: ['debugger'] } : {},
}))
