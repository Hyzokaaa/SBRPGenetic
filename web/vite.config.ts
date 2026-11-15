import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// En desarrollo, /api se redirige a la API (python -m uvicorn api.main:app --port 8000)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': { target: 'http://localhost:8000', ws: true } } },
  // Tests del frontend (npm test): componentes con Testing Library sobre jsdom, con la API simulada
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
})
