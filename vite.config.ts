import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  build: {
    // Disable source maps in production to avoid exposing internal source code
    sourcemap: mode !== 'production',
    // Strip console.* and debugger statements in production builds (Vite 8 / Rolldown)
    rolldownOptions:
      mode === 'production'
        ? {
            output: {
              minify: {
                compress: {
                  dropConsole: true,
                  dropDebugger: true,
                },
              },
            },
          }
        : undefined,
  },
}))
