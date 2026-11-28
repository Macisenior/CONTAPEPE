import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { offlineShell } from './offline.js'

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/CONTAPEPE/' : '/',
  plugins: [react(), offlineShell()],
}))
